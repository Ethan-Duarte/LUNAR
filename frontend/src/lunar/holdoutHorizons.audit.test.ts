// Diagnostic export only. Does not alter the fixed 185-point acceptance report.
import { it, expect } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { readPolarTerrain, readCurrentGlobalDem, readPatchIndex, readPatch } from '../lib/testData';
import { computeHorizon } from '../lib/horizon';
import { patchesCovering, sourceHeight } from '../lib/terrain';
import { upVector } from '../lib/geo';
it.skipIf(process.env.LUNAR_HORIZON_DIAGNOSTIC !== '1')('exports unchanged production skylines at the two fixed outliers', () => {
  const qa = new URL('../../../qa/', import.meta.url);
  const points = JSON.parse(readFileSync(new URL('../engine/reports/validation_v091/maps.json', qa), 'utf8')).points;
  const polar = readPolarTerrain(), global = readCurrentGlobalDem(), index = readPatchIndex()!;
  const rows = [10, 147].map(id => {
    const p = points.find((p: any) => p.index === id);
    const patches = patchesCovering(index, p.lat, p.lon).map(p => readPatch(index, p.id));
    const source = { terrains: [...patches, polar], global };
    const h = computeHorizon(source, p.lat, p.lon, { observerHeightM: 2, azStepDeg: .5, maxRangeKm: 300 });
    return { index: id, lat: p.lat, lon: p.lon, observerHeightM: 2,
      groundM: sourceHeight(source, ...upVector(p.lat, p.lon)), azStepDeg: h.azStepDeg,
      horizonDeg: Array.from(h.elevDeg), distanceKm: Array.from(h.distKm), patches: patches.map(p => p.id) };
  });
  expect(rows.every(r => r.horizonDeg.length === 720 && r.horizonDeg.every(Number.isFinite))).toBe(true);
  writeFileSync(new URL('holdout_horizons.json', qa), JSON.stringify({ kind: 'Production diagnostic skylines, not a new acceptance run', rows }, null, 2));
}, 120000);
