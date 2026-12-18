import { afterEach, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import type { HeightSource } from '../lib/terrain';
import { terrainInputIdentity } from './terrainIdentity';

function source(): HeightSource {
  return { terrains: [{ id: 'label', radiusM: 1737400,
    frame: { ax: [0, 1, 0], ay: [1, 0, 0], up: [0, 0, -1] },
    levels: [{ size: 2, pixel: 1, xMin: -1, xMax: 1, yMin: -1, yMax: 1,
      h: new Float32Array([1, 2, 3, NaN]) }] }],
    global: { width: 2, height: 2, h: new Float32Array([4, 5, 6, 7]) } };
}
afterEach(() => vi.unstubAllGlobals());

it('fingerprints cloned runtime inputs deterministically without mutating them', async () => {
  const s = source(), copy = structuredClone(s), a = await terrainInputIdentity(s);
  expect(a.status).toBe('computed');
  expect(a.sha256).toBe((await terrainInputIdentity(copy)).sha256);
  expect(s).toEqual(copy);
  if (a.status !== 'computed') throw Error(a.reason);
  expect(a.sha256).toBe(createHash('sha256').update(JSON.stringify(a.manifest)).digest('hex'));
  const bytes = Buffer.alloc(16);
  [1, 2, 3].forEach((value, index) => bytes.writeFloatLE(value, index * 4));
  bytes.writeUInt32LE(0x7fc00000, 12);
  expect(a.manifest.terrains[0].levels[0].values.chunkSha256[0])
    .toBe(createHash('sha256').update(bytes).digest('hex'));
});

it.each(['height', 'origin', 'pixel', 'radius', 'frame', 'global-height', 'global-grid', 'fallback'])(
  'detects changed %s even when labels stay the same', async change => {
    const a = source();
    if (change === 'global-grid') a.global = { width: 2, height: 4, h: new Float32Array(8) };
    const b = structuredClone(a), t = b.terrains[0];
    if (change === 'height') t.levels[0].h[0] += .5;
    if (change === 'origin') t.levels[0].xMin -= .5;
    if (change === 'pixel') t.levels[0].pixel = 2;
    if (change === 'radius') t.radiusM += 1;
    if (change === 'frame') t.frame.ax = [0, -1, 0];
    if (change === 'global-height') b.global!.h[3] += .5;
    if (change === 'global-grid') { b.global!.width = 4; b.global!.height = 2; }
    if (change === 'fallback') b.global = null;
    const left = await terrainInputIdentity(a), right = await terrainInputIdentity(b);
    expect(right.status).toBe('computed'); expect(right.sha256).not.toBe(left.sha256);
  });

it('preserves terrain and level precedence and rechecks mutable input on each call', async () => {
  const a = source(), second = structuredClone(a.terrains[0]); second.levels[0].h[0] = 20;
  a.terrains.push(second);
  const before = await terrainInputIdentity(a);
  a.terrains.reverse(); expect((await terrainInputIdentity(a)).sha256).not.toBe(before.sha256);
  const b = source(), coarse = structuredClone(b.terrains[0].levels[0]); coarse.pixel = 3;
  b.terrains[0].levels.push(coarse);
  const old = await terrainInputIdentity(b);
  b.terrains[0].levels.reverse(); expect((await terrainInputIdentity(b)).sha256).not.toBe(old.sha256);
});

it('ignores display-only labels but includes only the actual typed-array view', async () => {
  const a = source(), b = structuredClone(a);
  b.terrains[0].id = 'renamed'; b.terrains[0].render = false; b.terrains[0].kind = 'different-label';
  const padded = new Float32Array([999, 1, 2, 3, NaN, -999]);
  b.terrains[0].levels[0].h = new Float32Array(padded.buffer, 4, 4);
  expect((await terrainInputIdentity(a)).sha256).toBe((await terrainInputIdentity(b)).sha256);
});

it('canonicalises NaN payloads while retaining signed zero as declared by the protocol', async () => {
  const a = source(), b = structuredClone(a);
  new Uint32Array(a.terrains[0].levels[0].h.buffer)[3] = 0x7fc00001;
  new Uint32Array(b.terrains[0].levels[0].h.buffer)[3] = 0xffc00123;
  expect((await terrainInputIdentity(a)).sha256).toBe((await terrainInputIdentity(b)).sha256);
  a.global!.h[0] = 0; b.global!.h[0] = -0;
  expect((await terrainInputIdentity(a)).sha256).not.toBe((await terrainInputIdentity(b)).sha256);
});

it('includes the final partial chunk and reports finite/missing values', async () => {
  const s: HeightSource = { terrains: [], global: { width: 2, height: 131073, h: new Float32Array(262146) } };
  const a = await terrainInputIdentity(s);
  if (a.status !== 'computed') throw Error(a.reason);
  expect(a.manifest.global!.values.chunkSha256.length).toBe(2);
  expect(a.manifest.global!.values.finiteCount).toBe(262146);
  s.global!.h[s.global!.h.length - 1] = NaN;
  const b = await terrainInputIdentity(s);
  if (b.status !== 'computed') throw Error(b.reason);
  expect(b.sha256).not.toBe(a.sha256); expect(b.manifest.global!.values.nanCount).toBe(1);
});

it.each(['missing-crypto', 'rejected-digest', 'bad-array', 'bad-registration', 'shared-array'])(
  'reports unknown identity for %s without cancelling the calculation', async failure => {
    const s = source();
    if (failure === 'missing-crypto') vi.stubGlobal('crypto', undefined);
    if (failure === 'rejected-digest') vi.stubGlobal('crypto', { subtle: { digest: async () => { throw Error('digest unavailable'); } } });
    if (failure === 'bad-array') s.terrains[0].levels[0].h = new Float32Array(3);
    if (failure === 'bad-registration') s.terrains[0].levels[0].pixel = NaN;
    if (failure === 'shared-array') s.terrains[0].levels[0].h = new Float32Array(new SharedArrayBuffer(16));
    const report = await terrainInputIdentity(s);
    expect(report.status).toBe('unavailable'); expect(report.sha256).toBeNull();
  });
