/** Diagnostic sampled illumination metrics, never an electrical-power estimate.
 * Motivation: Gläser et al., DOI10.1016/j.pss.2017.07.006, sections2–3.
 * Samples represent left-constant half-open intervals of explicit duration.
 */
export interface IlluminationMetrics {
  meanVisibleDiscFraction:number;
  anySunTimeFraction:number;
  longestSampledDarkHours:number;
  longestDarkBoundaryCensored:boolean;
  durationHours:number;
  sampleCount:number;
  anySunEpsilon:number;
  method:'duration-weighted left-constant sampled intervals; no event refinement';
}
export function illuminationMetrics(fractions:ArrayLike<number>,durationMs:ArrayLike<number>,anySunEpsilon=1e-12):IlluminationMetrics {
  if(!fractions.length||fractions.length!==durationMs.length)throw Error('Illumination samples and durations must be nonempty and aligned');
  if(!Number.isFinite(anySunEpsilon)||anySunEpsilon<0||anySunEpsilon>=1)throw Error('Invalid any-Sun numerical epsilon');
  let duration=0,disc=0,lit=0,run=0,longest=0,runStart=-1,censored=false;
  for(let i=0;i<fractions.length;i++){
    const f=fractions[i],dt=durationMs[i];
    if(!Number.isFinite(f)||f<0||f>1||!Number.isFinite(dt)||dt<=0)throw Error('Invalid illumination fraction or interval duration');
    duration+=dt;disc+=f*dt;
    if(f>anySunEpsilon){lit+=dt;run=0;runStart=-1}
    else {
      if(runStart<0)runStart=i;
      run+=dt;const boundary=runStart===0||i===fractions.length-1;
      if(run>longest){longest=run;censored=boundary}
      else if(run===longest)censored=censored||boundary;
    }
  }
  if(!Number.isFinite(duration)||!Number.isFinite(disc))throw Error('Illumination integral overflow');
  return {meanVisibleDiscFraction:disc/duration,anySunTimeFraction:lit/duration,
    longestSampledDarkHours:longest/3600000,longestDarkBoundaryCensored:censored,
    durationHours:duration/3600000,sampleCount:fractions.length,anySunEpsilon,
    method:'duration-weighted left-constant sampled intervals; no event refinement'};
}
