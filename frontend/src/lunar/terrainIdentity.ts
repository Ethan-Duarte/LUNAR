import type { HeightSource, Level } from '../lib/terrain';

const SCHEMA = 'lunar-runtime-height-source-1';
const CHUNK_BYTES = 1024 * 1024;

async function sha256(data: ArrayBuffer) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}
function jsonBytes(value: unknown): ArrayBuffer {
  return new TextEncoder().encode(JSON.stringify(value)).buffer as ArrayBuffer;
}
function finite(values: number[]) {
  if (!values.every(Number.isFinite)) throw Error('Non-finite terrain registration');
}
function dimension(value: number) {
  if (!Number.isSafeInteger(value) || value < 2) throw Error('Invalid terrain grid dimensions');
}

/** Fingerprint decoded values, not PNG bytes. NaN payloads canonicalise to qNaN. */
async function heights(h: Float32Array, expected: number) {
  if (!(h instanceof Float32Array) || h.length !== expected) throw Error('Terrain array/grid size mismatch');
  if (typeof SharedArrayBuffer !== 'undefined' && h.buffer instanceof SharedArrayBuffer)
    throw Error('Shared mutable terrain cannot be fingerprinted consistently');
  let finiteCount = 0, nanCount = 0, infinityCount = 0;
  const chunkSha256: string[] = [];
  for (let first = 0; first < h.length; first += CHUNK_BYTES / 4) {
    const count = Math.min(CHUNK_BYTES / 4, h.length - first);
    const data = new ArrayBuffer(count * 4), view = new DataView(data);
    for (let i = 0; i < count; i++) {
      const value = h[first + i];
      if (Number.isNaN(value)) { view.setUint32(i * 4, 0x7fc00000, true); nanCount++; }
      else { view.setFloat32(i * 4, value, true); if (Number.isFinite(value)) finiteCount++; else infinityCount++; }
    }
    chunkSha256.push(await sha256(data));
  }
  return { encoding: 'float32-le; canonical NaN 0x7fc00000; signed zero/infinities preserved',
    chunkBytes: CHUNK_BYTES, elementCount: h.length, finiteCount, nanCount, infinityCount, chunkSha256 };
}

async function levelRecord(level: Level) {
  dimension(level.size);
  finite([level.pixel, level.xMin, level.xMax, level.yMin, level.yMax]);
  if (level.pixel <= 0 || level.xMin >= level.xMax || level.yMin >= level.yMax)
    throw Error('Invalid terrain grid registration');
  return { size: level.size, pixelM: level.pixel, xMinM: level.xMin, xMaxM: level.xMax,
    yMinM: level.yMin, yMaxM: level.yMax, values: await heights(level.h, level.size * level.size) };
}

/** Report-only identity. Never caches mutable arrays or modifies physical inputs. */
export async function terrainInputIdentity(source: HeightSource) {
  try {
    if (!globalThis.crypto?.subtle) throw Error('Web Crypto unavailable; terrain identity unknown');
    const terrains = [];
    for (const terrain of source.terrains) {
      finite([terrain.radiusM]);
      if (terrain.radiusM <= 0) throw Error('Invalid terrain reference radius');
      const axes = [terrain.frame.ax, terrain.frame.ay, terrain.frame.up];
      if (axes.some(axis => axis.length !== 3)) throw Error('Invalid terrain projection axes');
      axes.forEach(axis => finite(axis));
      const frame = { ax: [...terrain.frame.ax], ay: [...terrain.frame.ay], up: [...terrain.frame.up] };
      const levels = [];
      for (const level of terrain.levels) levels.push(await levelRecord(level));
      terrains.push({ radiusM: terrain.radiusM, frame, levels });
    }
    const g = source.global;
    let global = null;
    if (g) {
      dimension(g.width); dimension(g.height);
      global = { width: g.width, height: g.height, values: await heights(g.h, g.width * g.height) };
    }
    const manifest = { schema: SCHEMA,
      scope: 'decoded runtime height inputs and registration; not original-file identity or scientific validation',
      samplingPolicy: 'terrains first-to-last; levels last-to-first; bilinear finite fallback; global equirectangular north-first pixel centres, longitude wraps',
      terrains, global };
    return { schema: SCHEMA, status: 'computed' as const, sha256: await sha256(jsonBytes(manifest)), manifest };
  } catch (error) {
    // Missing digest capability must not replace heights, weaken hashing or cancel an analysis.
    return { schema: SCHEMA, status: 'unavailable' as const, sha256: null,
      reason: error instanceof Error ? error.message : 'Terrain identity could not be computed' };
  }
}
