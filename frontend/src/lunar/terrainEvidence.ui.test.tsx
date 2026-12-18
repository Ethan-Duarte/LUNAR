// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { TerrainEvidence, fingerprintSummary, compareFingerprints } from './TerrainEvidence';
const report = JSON.parse(readFileSync(resolve(process.cwd(), '../development/evidence/run10/browser-worker-report.json'), 'utf8'));
afterEach(cleanup);
it('renders actual worker input metadata without changing the report or certifying coverage', () => {
  const before = JSON.stringify(report);
  const { container } = render(<TerrainEvidence report={report}/>);
  const details = container.querySelector('details')!;
  expect(details.open).toBe(false);
  fireEvent.click(screen.getByText('Terrain input evidence'));
  expect(screen.getByText(report.terrainInputIdentity.sha256)).toBeTruthy();
  expect(screen.getAllByText(/grid spacing/).length).toBeGreaterThan(0);
  expect(screen.getByText(/5760 × 2880/)).toBeTruthy();
  expect(screen.getByText(/finite array counts are not ray coverage/)).toBeTruthy();
  expect(screen.getByText(/local projection axes do not verify/)).toBeTruthy();
  expect(JSON.stringify(report)).toBe(before);
});
it('keeps legacy reports unknown and changes the view when report props change', () => {
  const { rerender } = render(<TerrainEvidence report={{}}/>);
  expect(screen.getByText('No supported runtime fingerprint recorded')).toBeTruthy();
  expect(screen.getByText('Unavailable')).toBeTruthy();
  rerender(<TerrainEvidence report={report} baseline={report}/>);
  expect(screen.getByText(/Baseline: Runtime fingerprints match/)).toBeTruthy();
  rerender(<TerrainEvidence report={{ terrainInputIdentity: {schema:'lunar-runtime-height-source-1',status:'unavailable',sha256:null,reason:'Web Crypto unavailable'} }}/ >);
  expect(screen.getByText('Web Crypto unavailable')).toBeTruthy();
  expect(screen.queryByText(report.terrainInputIdentity.sha256)).toBeNull();
});
it('distinguishes unavailable, changed and incompatible fingerprints', () => {
  const a=report.terrainInputIdentity;
  expect(compareFingerprints(a,{...a,sha256:'0'.repeat(64)})).toBe('Runtime fingerprints differ');
  expect(compareFingerprints(a,{...a,schema:'lunar-python-terrain-stack-1'})).toBe('Incomparable protocols');
  for (const bad of [null,{}, {...a,sha256:'bad'}, {...a,status:'unavailable'}, {...a,schema:'future-protocol'}]) {
    expect(fingerprintSummary(bad).state).toBe('unknown');
    expect(compareFingerprints(a,bad)).toBe('Unknown');
  }
});
it('does not crash or show untrusted grid metadata for malformed or foreign manifests', () => {
  for (const manifest of [{}, {...report.terrainInputIdentity.manifest,terrains:[null]}, {...report.terrainInputIdentity.manifest,global:[]}]) {
    const { unmount }=render(<TerrainEvidence report={{terrainInputIdentity:{...report.terrainInputIdentity,manifest}}}/>);
    expect(screen.getByText(/Grid details unavailable/)).toBeTruthy();unmount();
  }
  render(<TerrainEvidence report={{terrainInputIdentity:{...report.terrainInputIdentity,schema:'lunar-python-terrain-stack-1'}}} baseline={report}/>);
  expect(screen.getByText(/Baseline: Incomparable protocols/)).toBeTruthy();
});
it('reports missing global fallback and rejects inconsistent counts without inventing percentages', () => {
  const r=structuredClone(report);r.terrainInputIdentity.manifest.global=null;
  r.terrainInputIdentity.manifest.terrains[0].levels[0].values.finiteCount=-1;
  render(<TerrainEvidence report={r}/>);
  expect(screen.getByText('No global fallback supplied.')).toBeTruthy();
  expect(screen.getByText('Array counts unavailable')).toBeTruthy();
});
