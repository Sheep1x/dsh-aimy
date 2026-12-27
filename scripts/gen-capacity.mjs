#!/usr/bin/env node
/**
 * 生成「官方容量快照」——优先从**本机正在运行的 DSH 安装面**读 pi-ai 的模型目录，
 * 读不到才回落到仓库 devDependency 里那份 pi-ai。
 *
 * 为什么快照而不是运行时读：
 *   插件跑在 DSH 宿主里，profile 的 node_modules 顶层没有 @earendil-works/pi-ai
 *   （它是 @deepseek-ai/dsh-llm-pi-ai 的依赖）。动态 import 会解析失败，整体退化成
 *   「所有模型都用兜底值」——那样「官方更大就用官方」这条根本不生效。直接打包又是
 *   5.5MB。所以构建期抽一张最小表，随 lib/ 一起提交。
 *
 * 为什么从安装面读而不是从 devDependency 读（这次改动的核心）：
 *   「宿主升了 pi-ai → 快照就过期 → 又要人工适配」这个循环的根因是取数来源错了。
 *   宿主内那份 pi-ai 才是运行时真正生效的目录；devDependency 只是我们仓库里装的那份，
 *   迟早不同步。改成优先读安装面之后，宿主升级后重跑一次本脚本即可自动对齐，
 *   不需要再判断「这次升版要不要动容量表」。
 *
 * 收敛规则（同 id 在不同官方 provider 下可能给出不同值）：
 *   1. 取众数（出现最多的那组 [contextWindow, maxTokens]）
 *   2. 票数相同时取较小值 —— 宁可早压缩，也不要撞墙
 *   3. 只收录 contextWindow 与 maxTokens 都为正整数的条目
 *
 * 扁平别名：中转站给的 id 通常不带厂商前缀（`hy4-preview`），而官方目录里有些
 * 模型只以 `tencent/hy4-preview` 形式存在。没有同名扁平键时，按同一套收敛规则
 * 把所有同扁平名的带前缀条目合并成一条 —— 否则裸 id 查不到，直接退回兜底值，
 * 「官方更大就用官方」就失效了。
 *
 * 刷新时机：升级 DSH 之后跑 `npm run gen:capacity`，再 `npm run build`。
 *   `npm run check:host` 会告诉你安装面版本与快照来源是否已经对不上。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findHost, readJson } from './host-surface.mjs';

const repo = dirname(dirname(fileURLToPath(import.meta.url)));
const CATALOG_DIR = 'node_modules/@earendil-works/pi-ai/dist/providers/data/';

/** id → 各 provider 给出的 [contextWindow, maxTokens] 候选 */
const candidates = new Map();

function collect(model) {
  const ctx = model?.contextWindow;
  const max = model?.maxTokens;
  if (!Number.isInteger(ctx) || ctx <= 0) return;
  if (!Number.isInteger(max) || max <= 0) return;
  const id = model?.id;
  if (typeof id !== 'string' || id.length === 0) return;
  const list = candidates.get(id) ?? [];
  list.push([ctx, max]);
  candidates.set(id, list);
}

/**
 * 路线 A：从宿主安装面的 pi-ai 目录数据读。
 *
 * 桌面版 asar 里 44 个 data JSON，每个形状是
 *   { <api>: { "<type>:<id>": { id, name, contextWindow, maxTokens, ... } } }
 * 这条路线**不需要能 require 到 pi-ai**，只需要能读文件 —— 所以 asar 形态也成立。
 */
function collectFromHost() {
  let host;
  try {
    host = findHost();
  } catch {
    return undefined;
  }
  try {
    const manifest = readJson(host, 'node_modules/@earendil-works/pi-ai/package.json');
    const files = host.list(CATALOG_DIR).filter((rel) => rel.endsWith('.json') && !rel.includes('/.'));
    if (files.length === 0) return undefined;
    for (const rel of files) {
      const data = readJson(host, rel);
      if (!data) continue;
      for (const bucket of Object.values(data)) {
        if (!bucket || typeof bucket !== 'object') continue;
        for (const model of Object.values(bucket)) collect(model);
      }
    }
    if (candidates.size === 0) return undefined;
    return { source: 'host', version: manifest?.version ?? 'unknown', detail: host.path };
  } finally {
    host.close();
  }
}

/**
 * 路线 B（回落）：从仓库 devDependency 里那份 pi-ai 读，走它自己的 JS 目录接口。
 * pi-ai 的 exports 没有暴露 ./package.json，只能按安装位置直接读版本号。
 */
async function collectFromDevDependency() {
  const catalog = await import('@earendil-works/pi-ai/providers/all');
  for (const provider of catalog.builtinProviders()) {
    for (const model of catalog.getAllBuiltinModels(provider.id)) collect(model);
  }
  const manifest = JSON.parse(
    readFileSync(join(repo, 'node_modules', '@earendil-works', 'pi-ai', 'package.json'), 'utf8'),
  );
  return {
    source: 'devDependency',
    version: manifest.version,
    detail: 'node_modules/@earendil-works/pi-ai',
  };
}

const picked = collectFromHost() ?? (await collectFromDevDependency());

/** 众数；票数相同取较小（按 contextWindow 再按 maxTokens 比较）。 */
function collapse(values) {
  const tally = new Map();
  for (const [ctx, max] of values) {
    const key = ctx + '/' + max;
    tally.set(key, (tally.get(key) ?? 0) + 1);
  }
  let bestKey;
  let bestVotes = -1;
  for (const [key, votes] of tally) {
    if (votes > bestVotes) {
      bestKey = key;
      bestVotes = votes;
      continue;
    }
    if (votes === bestVotes) {
      const [ctx, max] = key.split('/').map(Number);
      const [bestCtx, bestMax] = bestKey.split('/').map(Number);
      if (ctx < bestCtx || (ctx === bestCtx && max < bestMax)) bestKey = key;
    }
  }
  return bestKey.split('/').map(Number);
}

const table = {};
for (const id of [...candidates.keys()].sort()) {
  table[id] = collapse(candidates.get(id));
}

// 扁平别名：中转站给的 id 通常不带厂商前缀（`hy4-preview`），而官方目录里
// 有些模型只以 `tencent/hy4-preview` 这种形式存在。没有扁平键时按同一套
// 收敛规则补一条 —— 否则「官方更大就用官方」在裸 id 上直接失效，退回兜底。
const aliasSources = new Map();
for (const [id, list] of candidates) {
  if (!id.includes('/')) continue;
  const base = id.split('/').pop();
  if (!base || Object.hasOwn(table, base)) continue;
  const bucket = aliasSources.get(base) ?? [];
  bucket.push(...list);
  aliasSources.set(base, bucket);
}
for (const [base, list] of [...aliasSources].sort(([a], [b]) => (a < b ? -1 : 1))) {
  table[base] = collapse(list);
}

const sourceLine =
  picked.source === 'host'
    ? `来源：宿主安装面 ${picked.detail} 内的 @earendil-works/pi-ai@${picked.version}`
    : `来源：devDependency @earendil-works/pi-ai@${picked.version}（未能读到宿主安装面）`;

const body = JSON.stringify(table);
const out = `/**
 * 官方容量快照（自动生成，请勿手改）。
 *
 * 生成命令：npm run gen:capacity
 * ${sourceLine}
 * 生成日期：${new Date().toISOString().slice(0, 10)}
 * 模型数：${Object.keys(table).length}
 *
 * 每项为 [contextWindow, maxTokens]，已按「众数，票数相同取较小」收敛。
 * 带厂商前缀的条目一律收录；同一扁平名若不存在裸键，额外补一条合并别名
 * （中转站给的 id 通常不带前缀，没有别名就查不到）。
 * 这只是**参考值**：插件优先采用中转站 /v1/models 自己声明的容量，
 * 站点没说时才回落到这里，最后才是插件兜底值。
 */
export const OFFICIAL_CAPACITY: Record<string, readonly [number, number]> = ${body};
`;

writeFileSync(join(repo, 'src', 'shared', 'capacity-table.ts'), out, 'utf8');
console.log(
  '已生成 src/shared/capacity-table.ts：' +
    Object.keys(table).length +
    ' 个模型，' +
    body.length +
    ' 字节（来源 ' +
    picked.source +
    '，pi-ai ' +
    picked.version +
    '）',
);
