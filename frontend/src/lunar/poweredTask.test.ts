import {readFileSync} from 'node:fs';
import {expect, it} from 'vitest';
import {DEFAULT_ENGINEERING, simulatePower} from './engineering';
import {studyTimeGrid} from './studyTime';
import {findNextStart, previewTask, type TaskStudy} from './poweredTask';

const task = {startIndex:17, durationMinutes:60, extraW:100};
function day(batteryKWh = 1, reserveSoc = .2): TaskStudy {
  const settings = {...DEFAULT_ENGINEERING, days:1, stepMinutes:60, loadKW:.2, initialSoc:1,
    requireEarth:false, chargeEfficiency:1, dischargeEfficiency:1, batteryKWh, reserveSoc};
  const generation = Array.from({length:24},(_,i)=>i>=17 && i<21 ? 0 : .3);
  const start = Date.parse('2026-12-18T00:00:00Z');
  return {schema:'lunar-engineering-1',model:'1.7-preview',start,settings,timeGrid:studyTimeGrid(start,1,60),
    result:{electricalConnected:true, generation, loadKW:.2, contact:generation.map(()=>true),
      power:simulatePower(generation,.2,1,settings)}};
}

function run(report = day(), change: Partial<Parameters<typeof previewTask>[1]> = {}) {
  const p = previewTask(report,{...task,...change});
  if (p.status !== 'computed') throw Error(p.reason);
  return p;
}

it('replays every 5-minute interval on a real connected study without editing the report',()=>{
  const record = JSON.parse(readFileSync('../development/evidence/run14/alternate-window/report-5min.json','utf8'));
  const before = JSON.stringify(record);
  const p = run(record,{extraW:0});
  expect(p.grid.intervalCount).toBe(8640);
  expect(p.trial.socKWh).toEqual(record.result.power.socKWh);
  expect(p.trial.unmetKW).toEqual(record.result.power.unmetKW);
  expect(p.trial).toEqual(p.baseline);
  expect(p.firstNewBreach).toBeNull();
  const trial = run(record,{extraW:10000,durationMinutes:1440});
  expect(trial.trial.loadKWh - p.baseline.loadKWh).toBeCloseTo(240,8);
  expect(trial.trial.unmetKWh).toBeGreaterThan(p.baseline.unmetKWh);
  expect(JSON.stringify(record)).toEqual(before);
});

it('distinguishes curtailed energy from a 21:00 reserve breach after task completion',()=>{
  const early = run(day(),{startIndex:16}), late = run();
  const wh = (kWh:number) => Math.round(kWh*1000);
  expect(wh(early.trial.socKWh[17])).toBe(1000);
  expect(wh(early.trial.minSoc)).toBe(200);
  expect(wh(early.trial.finalKWh)).toBe(500);
  expect(early.firstNewBreach).toBeNull();
  expect(wh(late.trial.socKWh[18])).toBe(700);
  expect(wh(late.trial.minSoc)).toBe(100);
  expect(wh(late.trial.finalKWh)).toBe(400);
  expect(late.firstNewBreach).toBe(21);
  expect(late.recoveryIndex).toBe(21);
  expect(late.taskReserveGaps).toBe(0);
  expect(late.trial.unmetKWh + early.trial.unmetKWh).toBe(0);
  expect(late.baselineFailures).toEqual([]);
});

it('marks existing failures and additional low states during a delayed recovery',()=>{
  const p = run(day(1,.35),{startIndex:20});
  expect(p.baselineFailures).toEqual([20,21]);
  expect(p.firstNewBreach).toBe(23);
  expect(p.trial.socKWh[22]).toBeLessThan(.35);
  expect(p.trial.socKWh[23]).toBeLessThan(.35);
  expect(p.baseline.socKWh[23]).toBeGreaterThan(.35);
});

it('retains base load, facility demand, charge and discharge losses and follows the later deficit',()=>{
  const r = day();
  Object.assign(r.settings,{chargeEfficiency:.8,dischargeEfficiency:.8,loadKW:.15});
  r.result.power = simulatePower(r.result.generation,.2,1,r.settings);
  const p = run(r,{extraW:500});
  expect(p.loadKW).toBe(.2);
  expect(p.trial.socKWh[18]).toBeCloseTo(.125);
  expect(p.trial.socKWh[22]).toBeCloseTo(.08);
  expect(p.addedUnmetKWh).toBeCloseTo(.5);
  expect(p.trial.initialKWh+p.trial.generatedKWh+p.trial.unmetKWh).toBeCloseTo(
    p.trial.finalKWh+p.trial.loadKWh+p.trial.chargeLossKWh+p.trial.dischargeLossKWh+p.trial.curtailedKWh,10);
  expect(p.taskPowerGaps).toBe(0);
});

it('handles zero storage without inferring reserve failure or hiding unmet load',()=>{
  const p = run(day(0));
  expect(p.baselineFailures).toEqual([17,18,19,20]);
  expect(p.firstNewBreach).toBeNull();
  expect(p.taskPowerGaps).toBe(1);
  expect(p.addedUnmetKWh).toBeCloseTo(.1);
});

it('evaluates every required contact interval independently without pausing the task',()=>{
  const r = day();
  r.settings.requireEarth = true;
  r.result.contact[18] = false;
  const p = run(r,{requireEarth:false, requireDsn:true, durationMinutes:120});
  expect(p.earth).toEqual({required:true,gaps:1});
  expect(p.dsn).toEqual({required:true,gaps:null});
  const before = p.trial;
  r.result.dsnContact = r.result.contact.slice();
  r.result.dsnContact[17] = false;
  r.settings.requireDsn = true;
  const q = run(r,{durationMinutes:120});
  expect(q.dsn).toEqual({required:true,gaps:2});
  expect(q.trial).toEqual(before);
  expect(run(r).earth.gaps).toBe(0); // exclusive end
});

it('flags incomplete follow-up for daylight-only, end-of-record and unfinished outages',()=>{
  expect(run(day(),{startIndex:21}).zeroIndex).toBeNull();
  expect(run(day(),{startIndex:23}).recoveryIndex).toBeNull();
  const r = day();
  r.result.generation.fill(0,21);
  r.result.power = simulatePower(r.result.generation,.2,1,r.settings);
  expect(run(r).recoveryIndex).toBeNull();
  expect(run(r).zeroIndex).toBe(18);
});

it('rejects off-grid, oversized and invalid tasks, stale reports and disconnected electrical layouts',()=>{
  for (const change of [{startIndex:-1},{startIndex:1.5},{startIndex:24},{durationMinutes:10},{durationMinutes:0},
    {durationMinutes:480},{extraW:-3},{extraW:NaN},{extraW:Infinity}]) {
    expect(previewTask(day(),{...task,...change}).status).toBe('unavailable');
  }
  for (const mutate of [(r:TaskStudy)=>r.result.electricalConnected=false, (r:TaskStudy)=>r.timeGrid=null,
    (r:TaskStudy)=>r.result.power.socKWh[0]=.3,(r:TaskStudy)=>r.result.power.unmetKW[23]=.4]) {
    const r = day();
    mutate(r);
    expect(previewTask(r,task).status).toBe('unavailable');
  }
  expect(()=>simulatePower([1],.2,1,DEFAULT_ENGINEERING,{startIndex:0,endExclusiveIndex:2,powerKW:.3})).toThrow();
});

function twoOutages() {
  const r = day();
  r.result.generation.fill(0,2,6);
  r.result.power = simulatePower(r.result.generation,.2,1,r.settings);
  return r;
}

it('moves a task from a failing first outage to 06:00 and recovers before the second outage',()=>{
  const r = twoOutages();
  const proposed = {...task,startIndex:2};
  const now = run(r,proposed);
  expect(now.firstNewBreach).toBe(6);
  const q = findNextStart(r,proposed);
  if (q.status !== 'found') throw Error(q.reason);
  expect(q.preview.startIndex).toBe(6);
  expect(q.preview.trial.socKWh[7]).toBeCloseTo(.2);
  expect(q.preview.trial.finalKWh).toBeCloseTo(.5);
  expect(q.preview.firstNewBreach).toBeNull();
  expect(q.preview.recoveryIndex).toBe(21);
  expect(q.preview.trial.unmetKWh).toBe(0);
});

it('obeys the contact locks and refuses incomplete follow-up or incomplete battery recovery',()=>{
  const r = twoOutages();
  r.settings.requireEarth = true;
  r.result.contact.fill(false,6,9);
  const proposed = {...task,startIndex:2,requireEarth:false};
  const q = findNextStart(r,proposed);
  if (q.status !== 'found') throw Error(q.reason);
  expect(q.preview.startIndex).toBe(9);
  expect(findNextStart(r,{...proposed,requireDsn:true}).status).toBe('none');
  expect(findNextStart(r,{...proposed,startIndex:20}).status).toBe('none');
  expect(findNextStart(day(2),{...proposed,startIndex:15,extraW:200}).status).toBe('none');
});

it('agrees with exhaustive forward replay across 72 short synthetic scheduling searches',()=>{
  let seed = 717;
  const rand = () => ((seed = (seed*1664525 + 1013904223)>>>0) / 2**32);
  let found = 0;
  for (let k = 0; k<72; k++) {
    const r = day(.2+2*rand(),.3*rand());
    Object.assign(r.settings,{initialSoc:rand(),chargeEfficiency:.75+.25*rand(),dischargeEfficiency:.8+.2*rand()});
    r.result.generation = Array.from({length:24},()=>rand()<.25 ? 0 : .8*rand());
    r.result.contact = r.result.contact.map(()=>rand()<.85);
    r.result.power = simulatePower(r.result.generation,.2,1,r.settings);
    const request = {...task,startIndex:Math.floor(6*rand()),durationMinutes:60*(1+Math.floor(4*rand())),
      extraW:400*rand(),requireEarth:rand()<.5};
    let reference:number|null = null;
    for (let i=request.startIndex+1; i+request.durationMinutes/60<=24; i++) {
      const p = run(r,{...request,startIndex:i});
      if (p.recoveryIndex !== null && (!p.earth.required || p.earth.gaps===0) &&
          p.trial.finalKWh >= p.baseline.finalKWh-1e-8 &&
          p.trial.socKWh.slice(i).every(v=>v>=p.reserveKWh-1e-8) &&
          p.trial.unmetKW.slice(i).every(v=>v<=1e-10)) { reference=i; break; }
    }
    const q = findNextStart(r,request);
    if (reference !== null) found++;
    expect(q.status === 'found'? q.preview.startIndex : null).toBe(reference);
  }
  expect(found).toBeGreaterThan(0);
  expect(found).toBeLessThan(72);
});
