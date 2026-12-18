import {describe,it,expect} from 'vitest';
import {illuminationMetrics} from './illuminationMetrics';
import {discVisibleFraction,computeHorizon,type Horizon} from '../lib/horizon';
import {POLAR_FRAME,type HeightSource} from '../lib/terrain';
const H=3600000;
describe('sampled illumination metric definitions',()=>{
 it('separates constant half disc from full light for half the time',()=>{
  const a=illuminationMetrics([.5,.5],[H,H]),b=illuminationMetrics([1,0],[H,H]);
  expect(a.meanVisibleDiscFraction).toBe(.5);expect(b.meanVisibleDiscFraction).toBe(.5);
  expect(a.anySunTimeFraction).toBe(1);expect(b.anySunTimeFraction).toBe(.5);
  expect(a.longestSampledDarkHours).toBe(0);expect(a.longestDarkBoundaryCensored).toBe(false);
  expect(b.longestSampledDarkHours).toBe(1);expect(b.longestDarkBoundaryCensored).toBe(true);
 });
 it('weights a shortened final interval and joins internal shadow',()=>{
  const m=illuminationMetrics([1,0,0,.5],[H,H,H,H/2]);
  expect(m.meanVisibleDiscFraction).toBeCloseTo(1.25/3.5,14);
  expect(m.anySunTimeFraction).toBeCloseTo(1.5/3.5,14);
  expect(m.longestSampledDarkHours).toBe(2);expect(m.longestDarkBoundaryCensored).toBe(false);
 });
 it('labels a tied boundary run as censored and all-dark whole-window duration',()=>{
  expect(illuminationMetrics([0,1,0,1],[H,H,H,H]).longestDarkBoundaryCensored).toBe(true);
  expect(illuminationMetrics([0,0],[H,H/2])).toMatchObject({durationHours:1.5,longestSampledDarkHours:1.5,longestDarkBoundaryCensored:true});
 });
 it('records a strict numerical any-Sun epsilon without a half-disc power threshold',()=>{
  expect(illuminationMetrics([1e-12,2e-12],[H,H]).anySunTimeFraction).toBe(.5);
  expect(illuminationMetrics([1e-12,2e-12],[H,H],0).anySunTimeFraction).toBe(1);
 });
 it('rejects empty, misaligned, nonfinite, out of range and nonpositive inputs',()=>{
  for(const [f,d] of [[[],[]],[[1],[H,H]],[[NaN],[H]],[[1.1],[H]],[[-.1],[H]],[[1],[0]],[[1],[Infinity]]])expect(()=>illuminationMetrics(f,d)).toThrow();
  expect(()=>illuminationMetrics([1],[H],NaN)).toThrow();expect(()=>illuminationMetrics([1],[H],1)).toThrow();
 });
});
describe('analytically controlled height/obstruction checks',()=>{
 it('increasing eye height lowers a spherical zero-height horizon',()=>{
  const radiusM=1737400,source:HeightSource={terrains:[{radiusM,frame:POLAR_FRAME,levels:[{size:2,xMin:-100000,xMax:100000,yMin:-100000,yMax:100000,pixel:100000,h:new Float32Array(4)}]}],global:null};
  // At the south pole, all rays within this small range sample the flat raster.
  const zero=computeHorizon(source,-90,0,{observerHeightM:0,azStepDeg:90,maxRangeKm:1});
  const raised=computeHorizon(source,-90,0,{observerHeightM:2,azStepDeg:90,maxRangeKm:1});
  for(let i=0;i<4;i++){
   expect(Number.isFinite(zero.elevDeg[i])).toBe(true);expect(raised.elevDeg[i]).toBeLessThan(zero.elevDeg[i]);
   const d=raised.distKm[i]*1000,angle=d/radiusM;
   expect(raised.elevDeg[i]).toBeCloseTo(Math.atan2(radiusM*Math.cos(angle)-radiusM-2,radiusM*Math.sin(angle))*180/Math.PI,6);
  }
 });
 it('flat skyline through disc centre yields half-disc and a raised observer gains light',()=>{
  const make=(h:number):Horizon=>({lat:0,lon:0,observerHeightM:h,azStepDeg:90,elevDeg:new Float32Array(4).fill(-Math.atan2(h,1000)*180/Math.PI),distKm:new Float32Array(4).fill(1)});
  const surface=discVisibleFraction(make(0),90,0,.266),raised=discVisibleFraction(make(2),90,0,.266);
  expect(surface).toBeCloseTo(.5,12);expect(raised).toBeGreaterThan(surface);
  expect(illuminationMetrics([surface],[H]).anySunTimeFraction).toBe(1);
 });
});
