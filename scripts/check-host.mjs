#!/usr/bin/env node
/**
 * 宿主漂移检查 —— 回答一个问题：**这个插件在当前这台机器上还能跑吗？**
 *
 * 为什么需要它：
 *   dsh-aimy 每次 DSH 跨版本都要人工读 upgrade-guide 才知道该不该改。
 *   其实绝大多数升级是「声明过时」（engines.dsh 上界把能跑的版本挡在外面），
 *   只有少数是「宿主 API 真的变了」。前者一行字就能修，后者才要动代码。
 *   这个脚本把两者分开：它直接对着**本机正在运行的安装面**验一遍插件依赖的
 *   每一个面（服务名、方法名、插槽名、pi-ai 目录、兼容闸门），
 *   全部在 → 说明只需要放宽声明；有缺失 → 打印出到底哪一个面不见了。
 *
 * 用法：
 *   npm run check:host                 # 用自动发现的安装面
 *   npm run check:host -- --host <路径> # 指定 app.asar 或运行时根目录
 *   npm run check:host -- --json        # 机器可读输出
 *
 * 退出码：0 = 全部通过（可能有警告），1 = 有硬失败。
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findHost, readJson, readText } from './host-surface.mjs';
import { satisfiesRange } from './semver-lite.mjs';

const repo = dirname(dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const argOf = (name) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
};
const asJson = args.includes('--json');

const results = [];
function record(kind, area, name, ok, detail) {
  results.push({ kind, area, name, ok, detail });
}

/** 插件依赖的宿主服务（`ctx.get(name)` / `ctx.inject([name])`）。 */
const SERVICES = [
  { name: 'llm', required: true },
  { name: 'settings', required: true },
  { name: 'credentials', required: true },
  { name: 'webServer', required: true },
  { name: 'agentDefaultModel', required: false },
  { name: 'petApi7340', required: false, external: true },
];

/** 插件依赖的服务方法。 */
const METHODS = [
  { service: 'llm', names: ['listProviders', 'listModels', 'registerConfigurableProviders', 'listConfigurableProviders', 'resolveModelInfo'] },
  { service: 'settings', names: ['describe', 'update', 'mutate'] },
  { service: 'credentials', names: ['resolve'] },
];

/** 插件注册的客户端插槽名。 */
const SLOTS = ['main', 'sidebar.panellist', 'conversation.composer.dock'];

/** 读宿主里某个包的主入口源码。 */
function packageSource(host, pkg) {
  for (const rel of [`node_modules/${pkg}/lib/index.js`, `node_modules/${pkg}/lib/client.js`]) {
    const text = readText(host, rel);
    if (text) return { rel, text };
  }
  return undefined;
}

/** 扫全部 @deepseek-ai/* 的 JS，抽出「服务名 → 所在文件」与「插槽名 → kind」。 */
function scanHost(host) {
  const files = host.list('node_modules/@deepseek-ai/').filter((rel) => rel.endsWith('.js'));
  const services = new Map();
  const slots = new Map();
  const methodOwners = new Map();

  // super(ctx, "name") / super(ownerContext, "name") / super(scope, `name`)
  const serviceRe = /super\(\s*[A-Za-z_$][\w$]*\s*,\s*["'`]([\w.]+)["'`]/g;
  // "slot.name":{kind:`list` …} / main:{kind:`keyed` …}
  const slotRe = /["'`]([a-z][\w.]*\.[\w.]+|main)["'`]\s*:\s*\{\s*kind\s*:\s*["'`](\w+)["'`]/g;

  for (const rel of files) {
    const buf = host.read(rel);
    if (!buf) continue;
    const text = buf.toString('utf8');
    for (const m of text.matchAll(serviceRe)) {
      if (!services.has(m[1])) services.set(m[1], rel);
    }
    for (const m of text.matchAll(slotRe)) {
      if (!slots.has(m[1])) slots.set(m[1], { kind: m[2], file: rel });
    }
    for (const m of text.matchAll(/^\s*(?:async\s+)?([a-zA-Z_$][\w$]*)\s*\(/gm)) {
      const key = m[1];
      if (!methodOwners.has(key)) methodOwners.set(key, rel);
    }
  }
  return { services, slots, methodOwners, fileCount: files.length };
}

function main() {
  let host;
  try {
    host = findHost({ host: argOf('--host') });
  } catch (error) {
    record('fail', 'install', '找到宿主安装面', false, error.message);
    return finish(undefined);
  }

  try {
    record('ok', 'install', '宿主安装面', true, `${host.path}（${host.kind}）`);
    record('ok', 'install', 'DSH 运行时版本', true, host.version);
    for (const pkg of ['@deepseek-ai/dsh-llm-pi-ai', '@deepseek-ai/dsh-llm', '@earendil-works/pi-ai']) {
      const manifest = readJson(host, `node_modules/${pkg}/package.json`);
      record(
        manifest ? 'ok' : 'fail',
        'install',
        pkg,
        Boolean(manifest),
        manifest ? manifest.version : '安装面里没有这个包',
      );
    }

    // ── 兼容闸门：engines.dsh 是否覆盖本机版本 ────────────────────────────
    const pkgJson = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'));
    const range = pkgJson?.engines?.dsh;
    if (typeof range !== 'string') {
      record('fail', 'gate', 'engines.dsh 已声明', false, 'package.json 里没有 engines.dsh');
    } else {
      // 不引 semver 依赖（它只是传递依赖，不该拿来当构建期依赖）
      const ok = satisfiesRange(host.version, range);
      record(ok ? 'ok' : 'fail', 'gate', 'engines.dsh 覆盖本机版本', ok, `${range} vs ${host.version}`);
    }

    const scan = scanHost(host);

    // ── 服务名 ────────────────────────────────────────────────────────────
    for (const service of SERVICES) {
      const found = scan.services.get(service.name);
      if (found) {
        record('ok', 'service', `ctx.get('${service.name}')`, true, found);
        continue;
      }
      // 本插件自己 provide 的、或别的插件提供的，宿主里本来就没有
      const kind = service.required ? 'fail' : 'warn';
      record(kind, 'service', `ctx.get('${service.name}')`, false, service.external ? '由对端插件提供（dsh-pet）' : '宿主里找不到这个服务名');
    }

    // ── 服务方法 ──────────────────────────────────────────────────────────
    for (const { service, names } of METHODS) {
      const source = guessPackageSource(host, service);
      for (const name of names) {
        const present = source ? source.text.includes(name) : scan.methodOwners.has(name);
        record(
          present ? 'ok' : 'fail',
          'method',
          `${service}.${name}()`,
          present,
          source ? source.rel : scan.methodOwners.get(name) ?? '未找到',
        );
      }
    }

    // ── 插槽 ──────────────────────────────────────────────────────────────
    for (const slot of SLOTS) {
      const found = scan.slots.get(slot);
      record(found ? 'ok' : 'fail', 'slot', slot, Boolean(found), found ? `${found.kind} @ ${found.file}` : '宿主里没有这个插槽');
    }

    // ── pi-ai 目录（容量快照的来源）───────────────────────────────────────
    const dataDir = 'node_modules/@earendil-works/pi-ai/dist/providers/data/';
    const dataFiles = host.list(dataDir).filter((rel) => rel.endsWith('.json') && !rel.includes('/.'));
    record(dataFiles.length > 0 ? 'ok' : 'warn', 'catalog', 'pi-ai 目录数据', dataFiles.length > 0, `${dataFiles.length} 个 JSON`);

    const snapshot = readSnapshot();
    const snapshotVersion = /pi-ai@([\w.\-]+)/.exec(snapshot)?.[1];
    const hostPiAi = readJson(host, 'node_modules/@earendil-works/pi-ai/package.json')?.version;
    if (snapshotVersion && hostPiAi) {
      const same = snapshotVersion === hostPiAi;
      record(
        same ? 'ok' : 'warn',
        'catalog',
        '容量快照与宿主 pi-ai 同版本',
        same,
        same ? `pi-ai ${hostPiAi}` : `快照 ${snapshotVersion} ≠ 宿主 ${hostPiAi}，跑 npm run gen:capacity 重新生成`,
      );
    }

    // ── 客户端 React 版本（浏览器构建要 external，不能自带副本）────────────
    const layout = packageSource(host, '@deepseek-ai/dsh-client-ui-react');
    record(
      layout ? 'ok' : 'warn',
      'client',
      '宿主提供 dsh-client-ui-react',
      Boolean(layout),
      layout?.rel ?? '未找到（宿主可能改了客户端 UI 包名）',
    );
  } finally {
    host.close();
  }
  return finish(host?.version);
}

function readSnapshot() {
  try {
    return readFileSync(join(repo, 'src', 'shared', 'capacity-table.ts'), 'utf8');
  } catch {
    return '';
  }
}

/** 猜某个服务由哪个包提供（按包名约定 + 全量扫描兜底）。 */
function guessPackageSource(host, service) {
  const guesses = {
    llm: '@deepseek-ai/dsh-llm',
    settings: '@deepseek-ai/dsh-settings',
    credentials: '@deepseek-ai/dsh-credentials',
    webServer: '@deepseek-ai/dsh-host-webserver',
    agentDefaultModel: '@deepseek-ai/dsh-agent-default-model',
  };
  const pkg = guesses[service];
  if (!pkg) return undefined;
  return packageSource(host, pkg);
}

function finish(hostVersion) {
  const fails = results.filter((r) => r.kind === 'fail');
  const warns = results.filter((r) => r.kind === 'warn');
  if (asJson) {
    process.stdout.write(JSON.stringify({ hostVersion, ok: fails.length === 0, results }, null, 2) + '\n');
  } else {
    const mark = (r) => (r.kind === 'ok' ? '  ok  ' : r.kind === 'warn' ? ' warn ' : ' FAIL ');
    const areaWidth = Math.max(...results.map((r) => r.area.length));
    for (const r of results) {
      console.log(`${mark(r)} ${r.area.padEnd(areaWidth)}  ${r.name}${r.detail ? ' — ' + r.detail : ''}`);
    }
    console.log('');
    if (fails.length === 0) {
      console.log(`宿主 ${hostVersion ?? '?'}：插件依赖的面全部在位（${warns.length} 条警告）。`);
      if (warns.length > 0) console.log('警告不影响运行，按提示刷新即可。');
    } else {
      console.log(`宿主 ${hostVersion ?? '?'}：${fails.length} 个面不见了，需要按 upgrade-guide 改代码：`);
      for (const f of fails) console.log(`  · ${f.area} / ${f.name} — ${f.detail}`);
    }
  }
  process.exitCode = fails.length === 0 ? 0 : 1;
}

main();
