/** Executed geometry receipt for shadow explanation; no alternate physical model.
 * Motivation: Gläser et al., DOI10.1016/j.pss.2017.07.006, horizon/disc method.
 */
import {horizonAt,discVisibleFraction,type Horizon} from '../lib/horizon';
import type {studyTimeGrid} from './studyTime';
export interface SkylineEvidence {
 schema:'lunar-recorded-skyline-1';
 site:{lat:number;lon:number;observerHeightM:number;groundHeightM:number};
 timeGrid:ReturnType<typeof studyTimeGrid>;
 azimuthStepDeg:number;elevationDeg:number[];rangeKm:number[];
 sunAzimuthDeg:number[];sunElevationDeg:number[];sunRadiusDeg:number[];
 angleConvention:string;heightConvention:string;scope:string;rangeZeroMeaning:string;
}
function finite(values:ArrayLike<number>,length:number,label:string){
 if(values.length!==length||!Array.from(values).every(Number.isFinite))throw Error('Invalid recorded '+label);
}
export function recordSkyline(h:Horizon,groundHeightM:number,timeGrid:ReturnType<typeof studyTimeGrid>,sun:{az:number[];el:number[];radius:number[]}):SkylineEvidence {
 const n=h.elevDeg.length,count=timeGrid.intervalCount;
 if(!Number.isFinite(h.azStepDeg)||h.azStepDeg<=0||n<2||Math.abs(n*h.azStepDeg-360)>1e-8)throw Error('Skyline must span a complete regular azimuth cycle');
 if(![h.lat,h.lon,h.observerHeightM,groundHeightM].every(Number.isFinite)||Math.abs(h.lat)>90||h.observerHeightM<0)throw Error('Invalid recorded site');
 if(!Number.isInteger(count)||count<1||count>17280||![300000,600000,1200000,3600000].includes(timeGrid.stepMs)||timeGrid.sampling!=='left-endpoint constant over each interval'||timeGrid.batteryStateCount!==count+1||!Number.isFinite(timeGrid.startMs)||timeGrid.endExclusiveMs!==timeGrid.startMs+count*timeGrid.stepMs||timeGrid.lastSampleMs!==timeGrid.endExclusiveMs-timeGrid.stepMs)throw Error('Invalid recorded time grid');
 finite(h.elevDeg,n,'skyline elevations');finite(h.distKm,n,'skyline ranges');
 finite(sun.az,count,'Sun azimuths');finite(sun.el,count,'Sun elevations');finite(sun.radius,count,'Sun radii');
 if(Array.from(h.distKm).some(x=>x<0)||sun.radius.some(x=>x<=0||x>=90)||sun.el.some(x=>Math.abs(x)>90))throw Error('Invalid recorded physical range');
 return {schema:'lunar-recorded-skyline-1',site:{lat:h.lat,lon:h.lon,observerHeightM:h.observerHeightM,groundHeightM},timeGrid:{...timeGrid},azimuthStepDeg:h.azStepDeg,elevationDeg:Array.from(h.elevDeg),rangeKm:Array.from(h.distKm),sunAzimuthDeg:[...sun.az],sunElevationDeg:[...sun.el],sunRadiusDeg:[...sun.radius],angleConvention:'Degrees; spherical local ENU; azimuth north=0, east=90; elevation above radial tangent plane. Source frame declarations belong to parent report.',heightConvention:'Observer metres above sampled ground; ground metres in parent terrain model datum; skyline ranges in kilometres.',scope:'Executed sampled geometry; use parent report for terrain/ephemeris identity. No source, coverage or scientific certification.',rangeZeroMeaning:'Zero is the existing fallback/no sampled terrain range; it is not a surveyed obstacle at zero distance.'};
}
/** Validate/copy once per report, then inspect individual samples without O(N) copying per scrub. */
export function prepareSkylineEvidence(receipt:SkylineEvidence){
 if(receipt.schema!=='lunar-recorded-skyline-1')throw Error('Unsupported skyline receipt');
 finite(receipt.elevationDeg,receipt.elevationDeg.length,'skyline elevations');
 finite(receipt.rangeKm,receipt.elevationDeg.length,'skyline ranges');
 const h:Horizon={lat:receipt.site.lat,lon:receipt.site.lon,observerHeightM:receipt.site.observerHeightM,azStepDeg:receipt.azimuthStepDeg,elevDeg:new Float32Array(receipt.elevationDeg),distKm:new Float32Array(receipt.rangeKm)};
 const valid=recordSkyline(h,receipt.site.groundHeightM,receipt.timeGrid,{az:receipt.sunAzimuthDeg,el:receipt.sunElevationDeg,radius:receipt.sunRadiusDeg});
 return {receipt:valid, horizonAt:(az:number)=>horizonAt(h,az), sample(index:number){
  if(!Number.isInteger(index)||index<0||index>=valid.timeGrid.intervalCount)throw Error('Sample lies outside the recorded grid');
  const az=valid.sunAzimuthDeg[index],el=valid.sunElevationDeg[index],radius=valid.sunRadiusDeg[index];
  return {sampleIndex:index,timeMs:valid.timeGrid.startMs+index*valid.timeGrid.stepMs,sunAzimuthDeg:az,sunElevationDeg:el,sunRadiusDeg:radius,centreSkylineElevationDeg:horizonAt(h,az),terrainVisibleDiscFraction:discVisibleFraction(h,az,el,radius),method:'production discVisibleFraction;15strips; full-disc azimuth extent, not centre-only classification' as const};
 }};
}
export function inspectSkylineSample(receipt:SkylineEvidence,index:number){return prepareSkylineEvidence(receipt).sample(index)}
