// Offline integration with retained production-worker traces; no new sky/terrain claim.
import {it,expect} from 'vitest';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {simulatePower} from './engineering';
import {rechargeEpisodes} from './rechargeEpisodes';
import {studyEvidence} from './studyEvidence';
it('diagnoses eight saved worker battery traces without changing or reinterpreting their simulation',()=>{
 const rows=[];
 for(const window of ['', 'alternate-window/'])for(const minutes of [5,10,20,60]){
  const path=resolve(process.cwd(),`../development/evidence/run14/${window}report-${minutes}min.json`),r=JSON.parse(readFileSync(path,'utf8')),before=JSON.stringify(r);
  const p=r.result.power,dt=minutes/60;
  expect(simulatePower(r.result.generation,r.result.loadKW,dt,r.settings)).toEqual(p);
  const diagnostic=rechargeEpisodes({socKWh:p.socKWh,unmetKW:p.unmetKW,capacityKWh:r.settings.batteryKWh,stepHours:dt});
  expect(diagnostic.status).toBe('computed');expect(diagnostic.totalUnmetKWh).toBeCloseTo(p.unmetKWh,9);
  expect(diagnostic.episodes.reduce((sum,e)=>sum+e.unmetKWh,0)).toBeCloseTo(p.unmetKWh,9);
  for(const e of diagnostic.episodes){expect(e.endStateIndex).toBeLessThanOrEqual(p.unmetKW.length);if(!e.rightCensored)expect(Math.abs(p.socKWh[e.endStateIndex]-r.settings.batteryKWh)).toBeLessThanOrEqual(diagnostic.fullToleranceKWh)}
  expect(JSON.stringify(r)).toBe(before);
  rows.push({window:window?'May14–Jun13 2027':'Nov14–Dec14 2026',stepMinutes:minutes,report:studyEvidence(r),powerSummary:{generatedKWh:p.generatedKWh,unmetKWh:p.unmetKWh,finalKWh:p.finalKWh,minSoc:p.minSoc},diagnostic});
 }
 if(process.env.LUNAR_RECHARGE_OUT){
  const out=resolve(process.env.LUNAR_RECHARGE_OUT);mkdirSync(out,{recursive:true});
  const examples=[[0,1.5,0,2.5],[0,2,0,2]].map(g=>{const p=simulatePower(g,1,1,{batteryKWh:2,initialSoc:1,chargeEfficiency:1,dischargeEfficiency:1});return {generationKW:g,loadKW:1,stepHours:1,capacityKWh:2,power:p,diagnostic:rechargeEpisodes({socKWh:p.socKWh,unmetKW:p.unmetKW,capacityKWh:2,stepHours:1})}});
  writeFileSync(resolve(out,'recharge-summary.json'),JSON.stringify({schema:'lunar-recharge-experiment-1',rows,analyticalExamples:examples,limits:['Read-only diagnostic of saved clamped finite-window traces, not formalEESD or sizing','No interpolation of recharge times or correction for unobserved events','Exact power replay checks software consistency, not independent physical validation','Existing terrain/frame/holdout/projection gaps remain']},null,2)+'\n');
 }
 expect(rows).toHaveLength(8);
});
