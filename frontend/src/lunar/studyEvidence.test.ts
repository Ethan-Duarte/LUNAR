import { it, expect } from 'vitest';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {studyEvidence} from './studyEvidence';
const report=()=>JSON.parse(readFileSync(resolve(process.cwd(),'../development/evidence/run10/browser-worker-report.json'),'utf8'));
it('copies exact context from a real evaluated report and survives JSON export',()=>{
  const r=report(),before=JSON.stringify(r),e=studyEvidence(r)!;
  expect(e.study.startMs).toBe(r.start);expect(e.study.timeGrid).toEqual(r.timeGrid);
  expect(e.settings).toEqual(r.settings);expect(e.criteria).toEqual(r.criteria);
  expect(e.facilities!.map(f=>f.inputs)).toEqual(r.facilities);
  expect(e.modelAssumptions).toEqual(r.modelAssumptions);expect(e.provenance).toEqual(r.provenance);
  expect(e.runtimeTerrainIdentity!.sha256).toBe(r.terrainInputIdentity.sha256);
  expect(e.missingFields).toEqual(['ephemerisCoverage']);expect(e.ephemerisCoverage).toBeNull();expect(JSON.parse(JSON.stringify(e))).toEqual(e);
  expect(JSON.stringify(r)).toBe(before);
});
it('detaches nested result and baseline context from later report mutations',()=>{
  const r=report(),baseline=studyEvidence(r)!,current=studyEvidence(r)!;
  r.facilities[0].mast=80;r.settings.days=30;r.modelAssumptions.ephemeris.frameFromMetadata='changed';r.timeGrid.endExclusiveMs=0;
  expect(baseline.facilities![0].inputs!.mast).toBe(2);expect(baseline.settings!.days).toBe(2);
  expect(baseline).toEqual(current);
  current.facilities![0].inputs!.mast=40;expect(baseline.facilities![0].inputs!.mast).toBe(2);
});
it('keeps legacy time grids and absent provenance unknown without reconstructing them',()=>{
  const e=studyEvidence({schema:'legacy',start:0,settings:{days:2,stepMinutes:10},facilities:[{id:'a',lat:-89,lon:222,mast:2}]})!;
  expect(e.units).toBeNull();expect(e.missingFields).toContain('supported browser report schema');
  expect(e.study.startMs).toBe(0);expect(e.study.timeGrid).toBeNull();expect(e.provenance).toBeNull();
  expect(e.missingFields).toContain('timeGrid');expect(e.ephemerisCoverage).toBeNull();expect(e.missingFields).toContain('ephemerisCoverage');expect(e.runtimeTerrainIdentity).toBeNull();
  expect(e.facilities![0].groundElevationM).toBeNull();
});
it('preserves unnormalised declarations, exact endpoints and unavailable hash status',()=>{
 const r=report();r.facilities[0].lon=-137.1476;r.terrainInputIdentity={schema:'lunar-runtime-height-source-1',status:'unavailable',sha256:null,reason:'Web Crypto unavailable'};
 const e=studyEvidence(r)!;expect(e.facilities![0].inputs!.lon).toBe(-137.1476);expect(e.study.timeGrid!.endExclusiveMs).toBe(r.timeGrid.endExclusiveMs);
 expect(e.runtimeTerrainIdentity).toMatchObject({status:'unavailable',sha256:null,reason:'Web Crypto unavailable'});
 expect(e.units!.time).toContain('not SPICE ET/TDB');
});
it('does not manufacture context from absent reports or malformed facilities',()=>{
 for (const r of [null,undefined,[],'report'])expect(studyEvidence(r)).toBeNull();
 const e=studyEvidence({start:NaN,facilities:[null,{lat:'0',lon:0,mast:2}]})!;
 expect(e.study.startMs).toBeNull();expect(e.missingFields).toContain('start');expect(e.missingFields).toContain('facility coordinates or mast height');
 expect(e.facilities!.every(f=>f.inputs===null)).toBe(true);
});

it('copies recorded coverage without reinterpreting baseline dates using live metadata',()=>{
 const r=report();r.ephemerisCoverage={schema:'lunar-ephemeris-coverage-1',status:'computed-from-metadata',rawTable:{startMs:0,endMs:100},viewerClock:{status:'empty',interval:null}};
 const e=studyEvidence(r)!;expect(e.ephemerisCoverage).toEqual(r.ephemerisCoverage);expect(e.missingFields).toEqual([]);
 r.ephemerisCoverage.rawTable.endMs=900;expect((e.ephemerisCoverage!.rawTable as any).endMs).toBe(100);
 expect(JSON.parse(JSON.stringify(e)).ephemerisCoverage).toEqual(e.ephemerisCoverage);
});

const measured = () => JSON.parse(readFileSync(resolve(process.cwd(), '../development/evidence/run42/partial-worker-report.json'), 'utf8'));
it('exports ground elevation for each matched real worker profile, including non-power roles', () => {
  const r = measured(), before = JSON.stringify(r);
  expect(studyEvidence(r)!.facilities!.map(f => f.groundElevationM)).toEqual([1958.6042843316782, 1958.6042843316782]);
  expect(JSON.stringify(r)).toBe(before);
  r.profiles.reverse();
  r.profiles[0].skylineEvidence.site.groundHeightM = 0;
  r.profiles[1].skylineEvidence.site.groundHeightM = -18;
  expect(studyEvidence(r)!.facilities!.map(f => f.groundElevationM)).toEqual([-18, 0]);
});
it.each(['id','duplicate profile','duplicate facility','site','height','grid','step','schema','value'])('leaves %s mismatch unknown', field => {
  const r = measured(), p = r.profiles[0], s = p.skylineEvidence;
  if (field === 'id') p.id = 'other';
  if (field === 'duplicate profile') r.profiles.push(p);
  if (field === 'duplicate facility') r.facilities.push(r.facilities[0]);
  if (field === 'site') s.site.lon += 1;
  if (field === 'height') s.site.observerHeightM += 1;
  if (field === 'grid') s.timeGrid.startMs += 1;
  if (field === 'step') s.azimuthStepDeg *= 2;
  if (field === 'schema') s.schema = 'unknown';
  if (field === 'value') s.site.groundHeightM = NaN;
  expect(studyEvidence(r)!.facilities![0].groundElevationM).toBeNull();
  expect(studyEvidence(r)!.facilities![1].groundElevationM).toBe(1958.6042843316782);
});
