import {it,expect} from 'vitest';
import {nearFieldDiagnosticHorizon as diagnostic} from './nearFieldAudit';
import {computeHorizon} from '../lib/horizon';
import {POLAR_FRAME,type HeightSource} from '../lib/terrain';
const source:HeightSource={terrains:[{radiusM:1737400,frame:POLAR_FRAME,levels:[{size:2,xMin:-100000,xMax:100000,yMin:-100000,yMax:100000,pixel:100000,h:new Float32Array(4)}]}],global:null};
it('matches actual production distance policy at20m exactly',()=>{
 for(const observerHeightM of [0,2]){
  const o={observerHeightM,azStepDeg:90,maxRangeKm:1};const a=diagnostic(source,-90,0,{...o,minimumDistanceM:20}),b=computeHorizon(source,-90,0,o);
  expect(a).toEqual(b);
 }
});
it('added subpixel rays cannot lower a fixed-height skyline',()=>{
 const o={observerHeightM:0,azStepDeg:90,maxRangeKm:1};const a=diagnostic(source,-90,0,{...o,minimumDistanceM:5}),b=diagnostic(source,-90,0,{...o,minimumDistanceM:20});
 for(let i=0;i<4;i++){expect(a.elevDeg[i]).toBeGreaterThanOrEqual(b.elevDeg[i]);expect(a.distKm[i]).toBeCloseTo(.005,7)}
});
it('removing only20m ray cannot raise skyline and preserves farther grid',()=>{
 const o={observerHeightM:0,azStepDeg:90,maxRangeKm:1};const a=diagnostic(source,-90,0,{...o,minimumDistanceM:40}),b=diagnostic(source,-90,0,{...o,minimumDistanceM:20});
 for(let i=0;i<4;i++){expect(a.elevDeg[i]).toBeLessThanOrEqual(b.elevDeg[i]);expect(a.distKm[i]).toBeCloseTo(.04,7)}
});
it('eye-height change follows explicit spherical ray geometry',()=>{
 const r=1737400,o={observerHeightM:2,azStepDeg:90,maxRangeKm:1};const a=diagnostic(source,-90,0,{...o,minimumDistanceM:10}),b=diagnostic(source,-90,0,{...o,observerHeightM:0,minimumDistanceM:10});
 for(let i=0;i<4;i++){
  expect(a.elevDeg[i]).toBeLessThan(b.elevDeg[i]);const d=a.distKm[i]*1000,angle=d/r;
  expect(a.elevDeg[i]).toBeCloseTo(Math.atan2(r*Math.cos(angle)-r-2,r*Math.sin(angle))*180/Math.PI,6);
 }
});
it('rejects unknown diagnostic controls and negative heights',()=>{
 expect(()=>diagnostic(source,-90,0,{minimumDistanceM:3})).toThrow();
 expect(()=>diagnostic(source,-90,0,{observerHeightM:-1})).toThrow();
});
