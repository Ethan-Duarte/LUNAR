import type { terrainInputIdentity } from './terrainIdentity';
import './terrainEvidence.css';

type Identity = Awaited<ReturnType<typeof terrainInputIdentity>>;
export interface TerrainEvidenceReport { terrainInputIdentity?: unknown }
export type FingerprintSummary = { state: 'computed' | 'unknown'; schema: string | null; hash: string | null; reason: string };
const schemas = new Set(['lunar-runtime-height-source-1', 'lunar-python-terrain-stack-1','lunar-world-256-1','lunar-world-64-1']);
function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
export function fingerprintSummary(value: unknown): FingerprintSummary {
  const v = record(value), schema = typeof v?.schema === 'string' ? v.schema : null;
  if (schema && schemas.has(schema) && v?.status === 'computed' && typeof v.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(v.sha256))
    return { state: 'computed', schema, hash: v.sha256.toLowerCase(), reason: 'Runtime fingerprint recorded' };
  return { state: 'unknown', schema, hash: null, reason: typeof v?.reason === 'string' ? v.reason : 'No supported runtime fingerprint recorded' };
}
export function compareFingerprints(left: unknown, right: unknown) {
  const a = fingerprintSummary(left), b = fingerprintSummary(right);
  if (a.state !== 'computed' || b.state !== 'computed') return 'Unknown';
  if (a.schema !== b.schema) return 'Incomparable protocols';
  return a.hash === b.hash ? 'Runtime fingerprints match' : 'Runtime fingerprints differ';
}
function counts(values: unknown) {
  const v = record(values), keys = ['elementCount', 'finiteCount', 'nanCount', 'infinityCount'] as const;
  if (!v || !keys.every(k => Number.isSafeInteger(v[k]) && Number(v[k]) >= 0)) return 'Array counts unavailable';
  if (Number(v.finiteCount) + Number(v.nanCount) + Number(v.infinityCount) !== v.elementCount) return 'Array counts unavailable';
  return `${Number(v.finiteCount).toLocaleString('en-US')} finite / ${Number(v.elementCount).toLocaleString('en-US')} values; ${v.nanCount} NaN; ${v.infinityCount} infinite`;
}
function browserManifest(value: unknown): Extract<Identity, { status: 'computed' }>['manifest'] | null {
  const v = record(value), m = record(v?.manifest);
  // Reports originate from the worker, but legacy/imported metadata must fail closed.
  if (fingerprintSummary(value).state !== 'computed' || v?.schema !== 'lunar-runtime-height-source-1' || !m || m.schema !== v.schema || !Array.isArray(m.terrains)) return null;
  const finite = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  const dim = (v: unknown) => Number.isSafeInteger(v) && Number(v) >= 2;
  const axis = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every(finite);
  for (const t of m.terrains) {
    const r = record(t), frame = record(r?.frame);
    if (!r || !finite(r.radiusM) || Number(r.radiusM) <= 0 || !frame || ![frame.ax,frame.ay,frame.up].every(axis) || !Array.isArray(r.levels)) return null;
    for (const l of r.levels) {
      const q = record(l);
      if (!q || !dim(q.size) || !['pixelM','xMinM','xMaxM','yMinM','yMaxM'].every(k => finite(q[k])) || Number(q.pixelM) <= 0 || Number(q.xMinM) >= Number(q.xMaxM) || Number(q.yMinM) >= Number(q.yMaxM)) return null;
    }
  }
  if (m.global !== null) {
    const g = record(m.global); if (!g || !dim(g.width) || !dim(g.height)) return null;
  }
  return m as Extract<Identity, { status: 'computed' }>['manifest'];
}

/** Read-only report evidence. Never recomputes terrain, metrics or a validation verdict. */
export function TerrainEvidence({ report, baseline }: { report: TerrainEvidenceReport; baseline?: TerrainEvidenceReport | null }) {
  const value = report.terrainInputIdentity, identity = fingerprintSummary(value), manifest = browserManifest(value);
  if(identity.schema==='lunar-world-256-1'||identity.schema==='lunar-world-64-1')return <details className="v1-detail terrain-evidence">
    <summary>Terrain input evidence</summary>
    <p>NASA PDS · LRO LOLA {identity.schema==='lunar-world-64-1'?'LDEM_64 V3.1 · 64':'LDEM_256 V4.0 · 256'} px/° · east-positive Mean Earth/Polar Axis of DE421. Heights reference a 1,737,400 m sphere. The last half-cell tapers to its pole ring mean.</p>
    <p>SHA-256 of the verified terrain index</p><code>{identity.hash}</code>
    <p>Sampling uses bilinear interpolation. A verified file can still contain interpolated terrain and measurement error.</p>
    {baseline&&<p>Baseline · {compareFingerprints(baseline.terrainInputIdentity,value)}</p>}
  </details>
  return <details className="v1-detail terrain-evidence">
    <summary>Terrain input evidence</summary>
    <p>Inputs recorded for this calculation. A fingerprint identifies a representation; it does not certify terrain accuracy.</p>
    <dl>
      <dt>Runtime identity</dt><dd>{identity.reason}</dd>
      <dt>Protocol</dt><dd><code>{identity.schema ?? 'Unknown'}</code></dd>
      <dt>SHA-256</dt><dd><code>{identity.hash ?? 'Unavailable'}</code></dd>
      <dt>Original source-file identity</dt><dd>Not established by this report</dd>
      <dt>Terrain lunar reference frame</dt><dd>Not established by this report; local projection axes do not verify an absolute lunar frame</dd>
      <dt>Ray coverage and terrain uncertainty</dt><dd>Not established by this fingerprint; finite array counts are not ray coverage or accuracy</dd>
    </dl>
    {baseline && <p className="terrain-evidence-comparison">Baseline: {compareFingerprints(baseline.terrainInputIdentity, value)}. Matching fingerprints alone do not establish compatible studies.</p>}
    {manifest ? <>
      <p>Decoded Float32 inputs. Terrain order is first to last; levels are sampled last to first, followed by the global fallback.</p>
      {manifest.terrains.map((terrain, i) => <section key={i} aria-label={`Terrain input ${i + 1}`}>
        <h3>Terrain input {i + 1}</h3>
        <p>Reference radius: {terrain.radiusM.toLocaleString('en-US')} m.</p>
        {terrain.levels.map((level, j) => <div className="terrain-evidence-grid" key={j}>
          <strong>Level {j + 1}: {level.size} × {level.size} · {level.pixelM} m grid spacing</strong>
          <p>{counts(level.values)}</p>
          <p>Local bounds (m): x [{level.xMinM}, {level.xMaxM}]; y [{level.yMinM}, {level.yMaxM}]</p>
        </div>)}
        <details><summary>Local projection axes</summary><p>ax: {terrain.frame.ax.join(', ')}<br/>ay: {terrain.frame.ay.join(', ')}<br/>up: {terrain.frame.up.join(', ')}</p></details>
      </section>)}
      <h3>Global fallback</h3>
      {manifest.global ? <p>{manifest.global.width} × {manifest.global.height} equirectangular grid. {counts(manifest.global.values)}</p> : <p>No global fallback supplied.</p>}
    </> : <p>Grid details unavailable for this report format. Inspect the exported report for its native metadata.</p>}
    <p className="v1-note">Grid spacing is not effective terrain resolution. Numerical agreement and independent scientific validation are separate checks.</p>
  </details>;
}
