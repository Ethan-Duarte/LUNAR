import {it,expect} from 'vitest';
import {lineOfSight,type Facility} from './network';
import {assessLinks,evaluateDesign,DEFAULT_ENGINEERING,type FacilityProfile} from './engineering';
import {readPatchIndex,readPatch,readPolarTerrain,readCurrentGlobalDem} from '../lib/testData';
const origin:Facility={id:'h',name:'Habitat',role:'habitat',lat:-89.4399,lon:222.8524,mast:0};
const flat={terrains:[],global:{width:8,height:4,h:new Float32Array(32)}};
it.each([0,2])('classifies exactly coincident finite endpoints at %sm without interior samples',height=>{
 const a={...origin,mast:height},b={...a,id:'p',role:'power' as const};
 expect(lineOfSight(a,b,flat)).toMatchObject({status:'clear',pathKind:'coincident',minClearanceM:null,samples:0});
 expect(lineOfSight(b,a,flat)).toEqual(lineOfSight(a,b,flat));
});
it('reproduces the actual prepared-terrain ground-level edge case',()=>{
 const idx=readPatchIndex()!,crest=idx.patches.find(p=>p.kind==='crest20')!;
 const source={terrains:[readPatch(idx,crest.id),readPolarTerrain()],global:readCurrentGlobalDem()};
 expect(lineOfSight(origin,{...origin,id:'p'},source)).toMatchObject({status:'clear',pathKind:'coincident',samples:0,minClearanceM:null});
});
it('does not infer local connectivity when endpoint terrain is missing or mast is invalid',()=>{
 const b={...origin,id:'p'};
 expect(lineOfSight(origin,b,{terrains:[],global:null}).status).toBe('unknown');
 for(const mast of [NaN,Infinity,-.1])expect(lineOfSight({...origin,mast},{...b,mast},flat).status).toBe('unknown');
});
it('retains a strictly blocked nonzero ground-level chord without a clearance tolerance',()=>{
 const a={...origin,lat:0,lon:0},b={...a,id:'p',lon:1e-5};
 const result=lineOfSight(a,b,flat);
 expect(result.status).toBe('blocked');expect(result.samples).toBeGreaterThan(0);
 expect(result.minClearanceM!).toBeLessThan(0);expect(Math.abs(result.minClearanceM!)).toBeLessThan(1e-5);
});
it('keeps distinct co-located heights as a sampled vertical segment',()=>{
 const result=lineOfSight({...origin,mast:0},{...origin,id:'p',mast:2},flat);
 expect(result.status).toBe('clear');expect(result.samples).toBe(1);expect(result.minClearanceM).toBeCloseTo(1,7);
});
it('propagates local geometry to electrical generation without certifying RF or Earth access',()=>{
 const a={...origin,id:'p',role:'power' as const,areaM2:10};
 const settings={...DEFAULT_ENGINEERING,rfEnabled:false,requireEarth:false,stepMinutes:60,loadKW:1,efficiency:1,derate:1,solarFlux:1000,cableLossPerKm:0};
 const profiles:FacilityProfile[]=[origin,a].map(f=>({id:f.id,sun:[1,1],terrainSun:[1,1],eclipse:[1,1],earth:[false,false],sunEl:[90,90],slope:0,terrain:'analytic flat fixture'}));
 const links=assessLinks([origin,a],flat,settings),result=evaluateDesign([origin,a],profiles,links,settings,false);
 expect(links[0]).toMatchObject({status:'clear',minClearanceM:null,km:0,pathKind:'coincident'});
 expect(result.electricalConnected).toBe(true);expect(result.power.generatedKWh).toBeCloseTo(20,10);expect(result.contactShare).toBe(0);
});
