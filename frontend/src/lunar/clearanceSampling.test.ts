import { expect, it } from 'vitest';
import { R_KM } from '../lib/geo';
import { readPatchIndex, readPatch } from '../lib/testData';
import { assessLinks, DEFAULT_ENGINEERING, evaluateDesign, type FacilityProfile } from './engineering';
import { clearanceLabel } from './heightInspector';
import { distanceKm, lineOfSight, primaryHabitat, type Facility } from './network';

const a: Facility = {id:'a', name:'Habitat A', role:'habitat', lat:0, lon:0, mast:2};
const b: Facility = {...a, id:'z', name:'Habitat Z', lon:.05};
const panel: Facility = {...a, id:'panel', name:'Solar', role:'power', lon:.01, areaM2:10};
const grid = (m=0) => ({terrains:[], global:{width:8,height:4,h:new Float32Array(32).fill(m)}});
const flat = grid();
const settings = {...DEFAULT_ENGINEERING, solarFlux:1000, efficiency:1, derate:1,
  stepMinutes:60, cableLossPerKm:.1, requireEarth:false};
const profile = (f: Facility): FacilityProfile => ({id:f.id, sun:[1], terrainSun:[1],
  eclipse:[1], sunEl:[90], earth:[f.id==='relay'], slope:0, terrain:'test'});

it('bounds spacing, retains the coarser minimum and approaches the analytic spherical chord',()=>{
  const r = lineOfSight(a,b,flat);
  const midpoint = (R_KM*1000+a.mast)*Math.cos(distanceKm(a,b)/(2*R_KM))-R_KM*1000;
  expect(r.sampling!.stepM).toBeLessThanOrEqual(2);
  expect(r.sampling!.coarseStepM).toBeLessThanOrEqual(20);
  expect(r.sampling!.refinedMinM).toBeLessThanOrEqual(r.sampling!.coarseMinM!);
  expect(r.minClearanceM).toBeCloseTo(midpoint,6);
  expect(lineOfSight(b,a,flat)).toEqual(r);
});

it('does not turn a missing short interval into a clear path',()=>{
  const source = (_lat:number, lon:number)=>lon>0 && lon<.0002 ? {terrains:[],global:null} : flat;
  const r = lineOfSight(a,b,source);
  expect(r.status).toBe('unknown');
  expect(r.sampling?.coarseMinM).toBeGreaterThan(0);
  expect(r.sampling?.refinedMinM).toBeNull();
  expect(r.sampling?.issue).toBe('missing-terrain');
});

it('prevents a disputed corridor from connecting a relay even if its RF margin is positive',()=>{
  const ridge = grid(4);
  const relay: Facility = {...b,id:'relay',role:'relay'};
  const source = (_lat:number, lon:number)=>lon>0 && lon<.0002 ? ridge : flat;
  const link = {a:a.id,b:relay.id,km:distanceKm(a,relay),rfMarginDb:40,...lineOfSight(a,relay,source)};
  expect(link.sampling?.issue).toBe('sign-change');
  const r = evaluateDesign([a,relay], [profile(a),profile(relay)], [link], settings, false);
  expect(r.contact).toEqual([false]);
  const clear = {...link,...lineOfSight(a,relay,flat)};
  expect(evaluateDesign([a,relay],[profile(a),profile(relay)],[clear],settings,false).contact).toEqual([true]);
});

it('detects a 290 m Connecting Ridge reversal and recovers after a mast change',()=>{
  const source = {terrains:[readPatch(readPatchIndex()!,'connecting-ridge')],global:null};
  const hab = {...a,lat:-89.4399,lon:222.8524};
  const solar = {...panel,lat:-89.44309842583218,lon:-136.22295185191155};
  const layout = [hab,solar], profiles = layout.map(profile);
  const links = assessLinks(layout,source,settings);
  expect(links[0].status).toBe('unknown');
  expect(links[0].minClearanceM).toBeNull();
  expect(links[0].sampling?.coarseMinM).toBeCloseTo(.05263281,6);
  expect(links[0].sampling?.refinedMinM).toBeCloseTo(-.17704703,6);
  expect(clearanceLabel(links[0])).toContain('Excluded from routing');
  expect(evaluateDesign(layout,profiles,links,settings,false).generation).toEqual([0]);
  const raised = [hab,{...solar,mast:5}];
  const recheck = assessLinks(raised,source,settings);
  expect(recheck[0].status).toBe('clear');
  expect(recheck[0].minClearanceM).toBeCloseTo(.77354528,6);
  expect(evaluateDesign(raised,profiles,recheck,settings,false).electricalConnected).toBe(true);
});

it('keeps cable losses and connection status fixed under permutations, without mutating the editor',()=>{
  for (const layout of [[a,b,panel],[b,a,panel],[panel,b,a]]) {
    const before = JSON.stringify(layout);
    const result = evaluateDesign(layout, layout.map(profile), assessLinks(layout,flat,settings),settings,false);
    expect(result.electricalConnected).toBe(true);
    expect(result.networkModel.cableRootId).toBe('a');
    expect(primaryHabitat(layout)).toBe(a);
    expect(result.power.generatedKWh).toBeCloseTo(10*(1-.1*distanceKm(a,panel)),10);
    expect(JSON.stringify(layout)).toBe(before);
  }
  expect(primaryHabitat([{...a,id:'  z '},{...b,id:'b'}])?.id).toBe('b');
});
