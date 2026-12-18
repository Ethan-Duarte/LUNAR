// Bind a recorded geometry receipt to its parent study/selected facility before display.
import {prepareSkylineEvidence} from './skylineEvidence';
import {studyTimeGrid} from './studyTime';
import type {HeightReport} from './heightInspector';
export function skylineView(report:HeightReport,id:string){
 try{
  const facility=report.facilities.find(f=>f.id===id&&f.role==='power');
  const profile=report.profiles.find(p=>p.id===id);
  if(!facility||!profile?.skylineEvidence)throw Error('Recorded skyline unavailable; reevaluate this array');
  const view=prepareSkylineEvidence(profile.skylineEvidence),r=view.receipt;
  if(r.site.lat!==facility.lat||r.site.lon!==facility.lon||r.site.observerHeightM!==facility.mast)throw Error('Recorded skyline site or height differs from selected array');
  if(r.azimuthStepDeg!==report.azimuthStepDeg)throw Error('Recorded skyline angular sampling differs from parent study');
  const grid=studyTimeGrid(report.start,report.settings.days,report.settings.stepMinutes);
  for(const key of Object.keys(grid) as (keyof typeof grid)[])
   if(r.timeGrid[key]!==grid[key]||(report.timeGrid as typeof grid|undefined)?.[key]!==grid[key])throw Error('Recorded skyline time grid differs from parent study');
  if(profile.terrainSun.length!==grid.intervalCount||profile.sun.length!==grid.intervalCount)throw Error('Recorded illumination samples missing or incomplete');
  if(![...profile.terrainSun,...profile.sun].every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error('Recorded illumination fractions invalid');
  return {status:'ready' as const,view,facility,profile};
 }catch(error){return {status:'unavailable' as const,reason:error instanceof Error?error.message:'Invalid recorded skyline'}}
}
