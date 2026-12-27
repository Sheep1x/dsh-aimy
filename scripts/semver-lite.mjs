/**
 * 极简 SemVer range 判定（含 prerelease）。
 *
 * 为什么要手写而不是用 semver 包：
 *   `semver` 只是 dsh-aimy 的**传递依赖**（经 esbuild/typescript 链路），
 *   不是自己声明的依赖。检查脚本要在「刚 clone、还没装依赖」时也能跑，
 *   所以不能把它当构建期依赖来 require。
 *
 * 覆盖面（按本仓库实际会写到的形状）：
 *   - 比较符 `>=` `<=` `>` `<` `=`
 *   - 通配 `*` / `x`
 *   - 空格连接的多个条件（与）
 *   - `||` 连接的多段（或）
 *   - prerelease 参与比较（`0.3.0-rc.4` 会被当成 0.3.0 的一个更小版本，
 *     与 DSH 自己 `semver.satisfies(..., { includePrerelease: true })` 的口径一致）
 *
 * 不支持的写法（会返回 false，宁可判「不满足」也不要误放行）：
 *   `^`、`~`、`1.x`、范围区间、hyphen range。
 *   ——本仓库的 `engines.dsh` 一律写成 `>=a <b`，用不到这些。
 */

/** 解析成可比较的结构；用于宽松比较时 pre 逐段比较。 */
export function parseVersion(value) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/.exec(String(value).trim());
  if (!m) return undefined;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    pre: m[4] ?? null,
  };
}

/** 三值比较：-1 / 0 / 1。 */
export function compareVersions(a, b) {
  if (a.major !== b.major) return a.major < b.major ? -1 : 1;
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1;
  if (a.patch !== b.patch) return a.patch < b.patch ? -1 : 1;
  if (a.pre === b.pre) return 0;
  if (a.pre === null) return 1; // 正式版高于同号 prerelease
  if (b.pre === null) return -1;
  const left = a.pre.split('.');
  const right = b.pre.split('.');
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const x = left[i];
    const y = right[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const nx = /^\d+$/.test(x);
    const ny = /^\d+$/.test(y);
    if (nx && ny) {
      if (Number(x) !== Number(y)) return Number(x) < Number(y) ? -1 : 1;
      continue;
    }
    if (nx !== ny) return nx ? -1 : 1; // 数字标识符低于字母标识符
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/** 单个条件（不含 `||`）。 */
function satisfiesOne(target, token) {
  if (token === '*' || token === 'x' || token === '') return true;
  const m = /^(>=|<=|>|<|=)?(.+)$/.exec(token);
  if (!m) return false;
  const op = m[1] ?? '=';
  const bound = parseVersion(m[2]);
  if (!bound) return false;
  const c = compareVersions(target, bound);
  switch (op) {
    case '>=':
      return c >= 0;
    case '<=':
      return c <= 0;
    case '>':
      return c > 0;
    case '<':
      return c < 0;
    default:
      return c === 0;
  }
}

/**
 * @param {string} version 目标版本，如 `0.3.0-rc.4`
 * @param {string} range   range，如 `>=0.2.1-rc.2 <0.5.0-0`
 * @returns {boolean}
 */
export function satisfiesRange(version, range) {
  const target = parseVersion(version);
  if (!target) return false;
  if (typeof range !== 'string' || range.trim() === '') return false;
  return range
    .split('||')
    .some((branch) => branch.trim().split(/\s+/).filter(Boolean).every((token) => satisfiesOne(target, token)));
}
