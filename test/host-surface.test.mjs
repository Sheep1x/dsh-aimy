// 宿主漂移检查的脚本级单测：range 判定 + 安装面寻址。
//
// 这一组用例防的是「检查脚本本身失效」——它一旦静默通过，
// 就会把「宿主 API 已经变了」误报成「一切正常」，比不检查更危险。
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { satisfiesRange, parseVersion, compareVersions } = await import('../scripts/semver-lite.mjs');
const { findHost, packageManifest } = await import('../scripts/host-surface.mjs');

describe('semver-lite', () => {
  it('解析带 prerelease 的版本', () => {
    assert.deepEqual(parseVersion('0.3.0-rc.4'), { major: 0, minor: 3, patch: 0, pre: 'rc.4' });
    assert.equal(parseVersion('nope'), undefined);
  });

  it('正式版高于同号 prerelease', () => {
    assert.equal(compareVersions(parseVersion('0.3.0'), parseVersion('0.3.0-rc.4')), 1);
    assert.equal(compareVersions(parseVersion('0.3.0-rc.4'), parseVersion('0.3.0-rc.1')), 1);
    assert.equal(compareVersions(parseVersion('0.3.0-rc.4'), parseVersion('0.3.0-rc.4')), 0);
  });

  it('数字标识符低于字母标识符', () => {
    assert.equal(compareVersions(parseVersion('0.3.0-1'), parseVersion('0.3.0-alpha')), -1);
  });

  it('与 DSH 的 includePrerelease 口径一致', () => {
    const range = '>=0.2.1-rc.2 <1.0.0-0';
    for (const v of ['0.2.0', '0.2.1-rc.1']) assert.equal(satisfiesRange(v, range), false, v);
    for (const v of ['0.2.1-rc.2', '0.2.2-rc.5', '0.3.0-alpha.1', '0.3.0-rc.4', '0.3.9', '0.9.0']) {
      assert.equal(satisfiesRange(v, range), true, v);
    }
    assert.equal(satisfiesRange('1.0.0-0', range), false);
    assert.equal(satisfiesRange('1.0.0', range), false);
  });

  it('支持 || 分支与通配', () => {
    const range = '<0.3.0 || >=0.3.0-rc.1 <0.4.0-0';
    assert.equal(satisfiesRange('0.2.9', range), true);
    assert.equal(satisfiesRange('0.3.0-rc.1', range), true);
    assert.equal(satisfiesRange('0.4.0', range), false);
    assert.equal(satisfiesRange('1.2.3', '*'), true);
  });

  it('无法解析的 range 一律判不满足（宁可误报也不要误放行）', () => {
    assert.equal(satisfiesRange('0.3.0', '^0.2.0'), false);
    assert.equal(satisfiesRange('0.3.0', ''), false);
  });
});

describe('host-surface 安装面寻址', () => {
  /** 造一个假的「目录版安装面」：<root>/package.json 是运行时清单。 */
  function fakeInstall(root, version, extra = {}) {
    writeFileSync(
      join(root, 'package.json'),
      JSON.stringify({ name: '@deepseek-ai/dsh-desktop-runtime', version }),
      'utf8',
    );
    for (const [rel, body] of Object.entries(extra)) {
      const full = join(root, rel);
      mkdirSync(join(full, '..'), { recursive: true });
      writeFileSync(full, body, 'utf8');
    }
    return root;
  }

  it('把运行时目录当 --host 时能认出目录版安装', () => {
    const root = fakeInstall(mkdtempSync(join(tmpdir(), 'dsh-install-')), '9.9.9');
    const host = findHost({ host: root });
    try {
      assert.equal(host.kind, 'dir');
      assert.equal(host.version, '9.9.9');
    } finally {
      host.close();
    }
  });

  it('能读到包清单，缺失的包返回 undefined', () => {
    const root = fakeInstall(mkdtempSync(join(tmpdir(), 'dsh-install-')), '1.2.3', {
      'node_modules/@earendil-works/pi-ai/package.json': JSON.stringify({ name: '@earendil-works/pi-ai', version: '1.9.0' }),
    });
    const host = findHost({ host: root });
    try {
      assert.equal(packageManifest(host, '@earendil-works/pi-ai')?.version, '1.9.0');
      assert.equal(packageManifest(host, '@deepseek-ai/dsh-llm'), undefined);
    } finally {
      host.close();
    }
  });

  it('不是运行时根就报错，而不是悄悄返回一个空安装面', () => {
    const empty = mkdtempSync(join(tmpdir(), 'dsh-notinstall-'));
    assert.throws(() => findHost({ host: empty }), /dsh-desktop-runtime/);
  });
});
