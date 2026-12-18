// Matched-input diagnostic. No change to production terrain or acceptance points.
import { it, expect } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { readPolarTerrain } from '../lib/testData';
import { computeHorizon } from '../lib/horizon';
import { frameProject, sourceHeight, type Terrain } from '../lib/terrain';
import { upVector } from '../lib/geo';
it.skipIf(process.env.LUNAR_MATCHED_HORIZON !== '1')('exports matched 10 km production-terrain skylines and compact input tiles', () => {
  const qa = new URL('../../../qa/', import.meta.url);
  const points = JSON.parse(readFileSync(new URL('../engine/reports/validation_v091/maps.json', qa), 'utf8')).points;
  const terrain = readPolarTerrain(), original = terrain.levels.at(-1)!;
  const rows = [10,147].map(index => {
    const site = points.find((p: any) => p.index === index);
    const xy = frameProject(terrain.frame, ...upVector(site.lat,site.lon), terrain.radiusM)!;
    const col = Math.floor((xy[0]-original.xMin)/original.pixel);
    const row = Math.floor((original.yMax-xy[1])/original.pixel);
    const size = 512, left = col-size/2, top = row-size/2;
    expect(left >= 0 && top >= 0 && left+size <= original.size && top+size <= original.size).toBe(true);
    const values = new Float32Array(size*size);
    for(let y=0;y<size;y++) values.set(original.h.subarray((top+y)*original.size+left,(top+y)*original.size+left+size),y*size);
    expect(values.every(Number.isFinite)).toBe(true);
    const level = { size, pixel: original.pixel, xMin: original.xMin+left*original.pixel,
      xMax: original.xMin+(left+size)*original.pixel, yMax: original.yMax-top*original.pixel,
      yMin: original.yMax-(top+size)*original.pixel, h: values };
    const crop: Terrain = { radiusM: terrain.radiusM, frame: terrain.frame, levels: [level] };
    const options = { observerHeightM: 2, azStepDeg: .5, maxRangeKm: 10 };
    const full = computeHorizon(terrain,site.lat,site.lon,options);
    const result = computeHorizon(crop,site.lat,site.lon,options);
    expect(Array.from(result.elevDeg)).toEqual(Array.from(full.elevDeg));
    expect(Array.from(result.distKm)).toEqual(Array.from(full.distKm));
    return { index,lat:site.lat,lon:site.lon, observerHeightM:2,
      groundM:sourceHeight({terrains:[crop],global:null},...upVector(site.lat,site.lon)),
      tile:{ size,pixelM:level.pixel,centreXYM:[(level.xMin+level.xMax)/2,(level.yMin+level.yMax)/2],
        heightM:Array.from(values),sourceWindow:{left,top,size}},
      horizonDeg:Array.from(result.elevDeg),distanceKm:Array.from(result.distKm) };
  });
  const distancesM = Array.from({length:500},(_,i)=>(i+1)*20);
  const path = new URL('../../public/data/terrain/sp_dem_L1.png', import.meta.url);
  writeFileSync(new URL('matched_horizon.json',qa),JSON.stringify({
    kind:'Matched production input, 10 km near-field diagnostic only',
    sourcePngSha256:createHash('sha256').update(readFileSync(path)).digest('hex'),
    radiusM:terrain.radiusM,azStepDeg:.5,distancesM,rows,
    limits:['A near-field code comparison, not a full 300 km horizon or external terrain validation.',
      'Cropped and complete production-terrain results agree exactly at these sites.']
  }));
},120000);
