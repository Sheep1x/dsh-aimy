/**
 * 读「本机正在运行的 DSH 安装面」——桌面版是 resources/app.asar，npm/CLI 版是普通目录。
 *
 * 为什么要读安装面，而不是读仓库的 devDependency：
 *   插件的版本适配之所以每次都要人工做，是因为**只有宿主知道自己跑的是哪一版**。
 *   devDependency 里那份 @earendil-works/pi-ai 迟早和宿主内那份不同步，
 *   一旦不同步，容量快照与「宿主 API 还在不在」的判断全部失真。
 *   所以所有离线检查（容量表生成、宿主 API 漂移检查）都从这里取真值。
 *
 * 寻址约定：**所有相对路径都相对运行时根目录**（也就是含
 * `@deepseek-ai/dsh-desktop-runtime` 那个 package.json 的目录）。
 *   - 桌面版：asar 内的 `dsh/` 子目录 → 对外表现为 `node_modules/...`
 *   - 目录版：<root>/node_modules/...
 * 这样同一套探测代码对两种安装形态都成立。
 */
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** 运行时根的 package.json 里的 name。 */
const RUNTIME_NAME = '@deepseek-ai/dsh-desktop-runtime';

/** asar 内运行时所在的子目录。 */
const ASAR_RUNTIME_PREFIX = 'dsh';

/**
 * 解析 asar 头部，返回文件树与数据区起点。
 * 只读 16 字节头 + 头部 JSON，不把整个包读进内存（桌面版 asar 有 240MB+）。
 */
function readAsarIndex(asarPath) {
  const fd = openSync(asarPath, 'r');
  try {
    const head = Buffer.alloc(16);
    readSync(fd, head, 0, 16, 0);
    const headerSize = head.readUInt32LE(12);
    const dataBase = 8 + head.readUInt32LE(4);
    const raw = Buffer.alloc(headerSize);
    readSync(fd, raw, 0, headerSize, 16);
    const text = raw.toString('utf8');
    const at = text.indexOf('{');
    if (at < 0) throw new Error('asar 头部不是 JSON：' + asarPath);
    return { fd, tree: JSON.parse(text.slice(at).replace(/\u0000+$/u, '')), dataBase };
  } catch (error) {
    closeSync(fd);
    throw error;
  }
}

/** 在 asar 文件树里按路径取节点。 */
function asarNode(tree, path) {
  let node = tree;
  for (const segment of path.split('/')) {
    if (!segment) continue;
    node = node?.files?.[segment];
    if (!node) return undefined;
  }
  return node;
}

/** 深度遍历 asar 树，收集叶子路径。 */
function walkAsar(tree, prefix = '') {
  const out = [];
  const stack = [[tree, prefix]];
  while (stack.length > 0) {
    const [node, path] = stack.pop();
    if (node.files) {
      for (const [name, child] of Object.entries(node.files)) {
        stack.push([child, path ? path + '/' + name : name]);
      }
    } else if (path) {
      out.push(path);
    }
  }
  return out;
}

/** 目录版的递归列文件（相对 root）。 */
function walkDir(root, prefix = '') {
  const out = [];
  const base = prefix ? join(root, prefix) : root;
  let entries;
  try {
    entries = readdirSync(base, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const rel = prefix ? prefix + '/' + entry.name : entry.name;
    if (entry.isDirectory()) out.push(...walkDir(root, rel));
    else out.push(rel);
  }
  return out;
}

/**
 * 打开一个安装面。
 *
 * @param {object} options
 * @param {'asar'|'dir'} options.kind
 * @param {string} options.path asar 文件路径，或运行时根目录
 */
function openInstall({ kind, path }) {
  if (kind === 'asar') {
    const { fd, tree, dataBase } = readAsarIndex(path);
    const root = asarNode(tree, ASAR_RUNTIME_PREFIX);
    if (!root) {
      closeSync(fd);
      throw new Error('asar 里没有 ' + ASAR_RUNTIME_PREFIX + '/ 运行时目录：' + path);
    }
    let all = null;
    return {
      kind,
      path,
      /** 读一个相对运行时根的路径。 */
      read(rel) {
        const node = asarNode(root, rel);
        if (!node || node.offset === undefined) return undefined;
        const start = dataBase + Number(node.offset);
        const buf = Buffer.alloc(node.size);
        readSync(fd, buf, 0, node.size, start);
        return buf;
      },
      exists(rel) {
        const node = asarNode(root, rel);
        return Boolean(node) && node.offset !== undefined;
      },
      list(prefix) {
        all ??= walkAsar(root);
        return prefix ? all.filter((p) => p.startsWith(prefix)) : all.slice();
      },
      close() {
        closeSync(fd);
      },
    };
  }

  // 目录版：path 是运行时根
  return {
    kind,
    path,
    read(rel) {
      const full = join(path, rel);
      return existsSync(full) && statSync(full).isFile() ? readFileSync(full) : undefined;
    },
    exists(rel) {
      const full = join(path, rel);
      return existsSync(full) && statSync(full).isFile();
    },
    list(prefix) {
      const all = walkDir(path);
      return prefix ? all.filter((p) => p.startsWith(prefix)) : all;
    },
    close() {},
  };
}

/** 产品目录名（安装目录这一层的名字）。 */
const PRODUCT_DIRS = ['DeepSeek Harness', 'deepseek-harness'];

/** 列出候选安装位置。 */
function candidates() {
  const found = [];
  const push = (kind, path) => found.push({ kind, path });

  // 1. 进程本身就跑在宿主里（插件在宿主内被 require 时最准）
  const exe = typeof process.execPath === 'string' ? process.execPath : '';
  if (exe) {
    const dir = exe.replace(/[\\/][^\\/]+$/, '');
    push('asar', join(dir, 'resources', 'app.asar'));
    push('dir', join(dir, 'resources', 'app'));
  }
  const resources = typeof process.resourcesPath === 'string' ? process.resourcesPath : '';
  if (resources) {
    push('asar', join(resources, 'app.asar'));
    push('dir', join(resources, 'app'));
  }

  // 2. 显式环境变量（测试与 CI 用）
  const envRoot = process.env.DSH_HOST_ROOT;
  if (envRoot) {
    push('asar', envRoot);
    push('asar', join(envRoot, 'resources', 'app.asar'));
    push('dir', envRoot);
    push('dir', join(envRoot, 'resources', 'app'));
  }

  // 3. 各盘符的标准安装位置
  //    只探 C..Z 三档，共 ~78 次 existsSync，代价可忽略；
  //    不依赖 %ProgramFiles%（它只会指向系统盘，而用户可以装到 D:）。
  const localAppData = process.env.LOCALAPPDATA || '';
  for (let code = 67; code <= 90; code += 1) {
    const drive = String.fromCharCode(code) + ':';
    if (!existsSync(drive + '/')) continue;
    for (const base of [drive + '/Program Files', drive + '/Program Files (x86)']) {
      for (const product of PRODUCT_DIRS) {
        push('asar', join(base, product, 'resources', 'app.asar'));
      }
    }
  }
  if (localAppData) {
    for (const product of PRODUCT_DIRS) {
      push('asar', join(localAppData, 'Programs', product, 'resources', 'app.asar'));
      push('asar', join(localAppData, product, 'resources', 'app.asar'));
    }
  }

  return found;
}

/**
 * 找到本机正在运行的宿主安装面。
 *
 * @param {object} [options]
 * @param {string} [options.host] 显式指定：app.asar 路径，或运行时根目录，或含 resources/app.asar 的安装目录
 * @returns {{kind:'asar'|'dir',path:string,version:string,read:Function,exists:Function,list:Function,close:Function}}
 */
export function findHost({ host } = {}) {
  if (host) {
    const tries = [
      () => ({ kind: /** @type {'asar'|'dir'} */ ('asar'), path: host }),
      () => ({ kind: /** @type {'asar'|'dir'} */ ('asar'), path: join(host, 'resources', 'app.asar') }),
      () => ({ kind: /** @type {'asar'|'dir'} */ ('dir'), path: host }),
      () => ({ kind: /** @type {'asar'|'dir'} */ ('dir'), path: join(host, 'resources', 'app') }),
    ];
    for (const attempt of tries) {
      const spec = attempt();
      if (!existsSync(spec.path)) continue;
      try {
        const install = openInstall(spec);
        const manifest = readJson(install, 'package.json');
        if (manifest?.name === RUNTIME_NAME) return withVersion(install, manifest.version);
        install.close();
      } catch {
        // 试下一个形态
      }
    }
    throw new Error('指定的宿主里找不到 ' + RUNTIME_NAME + '：' + host);
  }

  for (const spec of candidates()) {
    if (!existsSync(spec.path)) continue;
    try {
      const install = openInstall(spec);
      const manifest = readJson(install, 'package.json');
      if (manifest?.name === RUNTIME_NAME) return withVersion(install, manifest.version);
      install.close();
    } catch {
      // 继续找
    }
  }
  throw new Error('找不到本机运行的 DSH 安装面（可用 --host <app.asar 或运行时目录> 指定）');
}

function withVersion(install, version) {
  install.version = typeof version === 'string' ? version : '0.0.0';
  return install;
}

/** 读 JSON；文件不存在或不是 JSON 时返回 undefined。 */
export function readJson(install, rel) {
  const buf = install.read(rel);
  if (!buf) return undefined;
  try {
    return JSON.parse(buf.toString('utf8'));
  } catch {
    return undefined;
  }
}

/** 读文本；文件不存在时返回 undefined。 */
export function readText(install, rel) {
  const buf = install.read(rel);
  return buf ? buf.toString('utf8') : undefined;
}

/**
 * 某个包在安装面里的相对根（不含结尾斜杠）。
 * @returns {string|undefined}
 */
export function packageRoot(install, pkgName) {
  const rel = 'node_modules/' + pkgName;
  return install.exists(rel + '/package.json') ? rel : undefined;
}

/** 一步读包清单。 */
export function packageManifest(install, pkgName) {
  return readJson(install, 'node_modules/' + pkgName + '/package.json');
}
