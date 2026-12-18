/** LUNAR sampled visibility and event kernel. The analytic eclipse overlap
 * function is the retained original LUNAR addition; sampling/statistics are replaced. */
import {skyAt,type Ephem,type Sky} from './ephem'
import {discVisibleFraction,horizonAt,type Horizon} from './horizon'
export interface Series {
  t0Ms: number;
  stepMs: number;
  count: number;
  sunEl: Float32Array;
  sunAz: Float32Array;

  sunFrac: Float32Array;
  earthEl: Float32Array;
  earthAz: Float32Array;

  earthFrac: Float32Array;

  earthClear: Float32Array;

  eclipseVisible?: Float32Array;
  terrainSunFrac?: Float32Array;
}
export interface Criteria {

  minSunFrac: number;

  earthMaskDeg: number;
}
export interface Summary {

  sunShare: number;
  commShare: number;
  bothShare: number;
  longestSunH: number;
  /** Legacy label for below-threshold duration. See ObservationSummary for darkness. */
  longestDarkH: number;
  longestCommH: number;
  longestNoCommH: number;
  maxSunEl: number;
}
export interface NextChange {

  now: boolean;

  inHours: number | null;
}
export function uncoveredDisc(
  sunRadius: number,
  earthRadius: number,
  separation: number,
): number {
  if (
    ![sunRadius, earthRadius, separation].every(Number.isFinite) ||
    sunRadius <= 0 ||
    earthRadius < 0 ||
    separation < 0
  )
    throw Error("Invalid occultation geometry");
  const r = sunRadius,
    R = earthRadius,
    d = separation;
  if (d >= r + R) return 1;
  if (d <= Math.abs(R - r)) return R >= r ? 0 : 1 - (R * R) / (r * r);
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  const overlap =
    r * r * Math.acos(clamp((d * d + r * r - R * R) / (2 * d * r))) +
    R * R * Math.acos(clamp((d * d + R * R - r * r) / (2 * d * R))) -
    0.5 *
      Math.sqrt(
        Math.max(0, (-d + r + R) * (d + r - R) * (d - r + R) * (d + r + R)),
      );
  return Math.max(0, Math.min(1, 1 - overlap / (Math.PI * r * r)));
}
export function eclipseFactor(sky: Sky): number {
  const r = Math.PI / 180;
  const c =
    Math.sin(sky.sun.el * r) * Math.sin(sky.earth.el * r) +
    Math.cos(sky.sun.el * r) *
      Math.cos(sky.earth.el * r) *
      Math.cos((sky.sun.az - sky.earth.az) * r);
  return uncoveredDisc(
    sky.sun.radius,
    sky.earth.radius,
    Math.acos(Math.max(-1, Math.min(1, c))) / r,
  );
}


export const DEFAULT_CRITERIA:Criteria={minSunFrac:.5,earthMaskDeg:0}
export function isSunlit(series:Series,index:number,criteria:Criteria){return series.sunFrac[index]>=criteria.minSunFrac}
/** Any visible part of the sampled Earth disc, matching holdout.audit.test.ts.
 * This numerical cutoff is independent of the user-selected centre margin. */
export const ANY_EARTH_EPS = 1e-12
export function hasEarthDisc(fraction:number){return fraction > ANY_EARTH_EPS}
export function hasComm(series:Series,index:number,criteria:Criteria){return series.earthClear[index]>=criteria.earthMaskDeg}
export function computeSeries(ephemeris:Ephem,horizon:Horizon,elevationM:number,start:number,end:number,step:number):Series{
 if(!Number.isFinite(step)||step<=0)throw Error('Time step must be positive')
 const count=Math.max(0,Math.floor((end-start)/step)+1)
 const fields=['sunEl','sunAz','sunFrac','earthEl','earthAz','earthFrac','earthClear','terrainSunFrac','eclipseVisible'] as const
 const series={t0Ms:start,stepMs:step,count,...Object.fromEntries(fields.map(field=>[field,new Float32Array(count)]))} as Series
 for(let sample=0;sample<count;sample++){
  const sky=skyAt(ephemeris,start+sample*step,horizon.lat,horizon.lon,elevationM+horizon.observerHeightM)
  for(const body of ['sun','earth'] as const){
   const position=sky[body],fraction=discVisibleFraction(horizon,position.az,position.el,position.radius)
   series[body==='sun'?'sunEl':'earthEl'][sample]=position.el;series[body==='sun'?'sunAz':'earthAz'][sample]=position.az
   if(body==='earth'){series.earthFrac[sample]=fraction;series.earthClear[sample]=position.el-horizonAt(horizon,position.az)}
   else{series.terrainSunFrac![sample]=fraction;series.eclipseVisible![sample]=eclipseFactor(sky);series.sunFrac[sample]=series.terrainSunFrac![sample]*series.eclipseVisible![sample]}
  }
 }return series
}
/** Observe holds each sample until the next one. The final instant is
 * available to the viewing clock, but contributes no time to [start, end). */
export interface ObservationSummary extends Omit<Summary, 'longestDarkH'> {
  intervalCount: number
  durationH: number
  meanVisibleDiscFraction: number
  belowThresholdShare: number
  fullDarkShare: number
  anyEarthShare: number
  longestAnyEarthH: number
  longestAnyEarthTouchesBoundary: boolean
  longestBelowThresholdH: number
  longestFullDarkH: number
  longestSunTouchesBoundary: boolean
  longestBelowThresholdTouchesBoundary: boolean
  longestFullDarkTouchesBoundary: boolean
  longestCommTouchesBoundary: boolean
  longestNoCommTouchesBoundary: boolean
}

function intervalCounter() {
  return {count: 0, run: 0, longest: 0, touchesBoundary: false}
}

function countInterval(counter: ReturnType<typeof intervalCounter>, state: boolean, i: number, count: number) {
  if (!state) {
    counter.run = 0
    return
  }
  counter.count++
  counter.run++
  // Flag a tie if ANY longest sampled run meets a boundary.
  const touches = counter.run === i + 1 || i === count - 1
  if (counter.run > counter.longest) {
    counter.longest = counter.run
    counter.touchesBoundary = touches
  } else if (counter.run === counter.longest && touches) {
    counter.touchesBoundary = true
  }
}

function intervalSummary(series: Series, criteria: Criteria, n: number): ObservationSummary {
  const durationMs = n * series.stepMs
  if (!Number.isSafeInteger(n) || n < 1 || !Number.isFinite(durationMs) || durationMs <= 0)
    throw Error('Expected at least one complete, positive-duration interval')
  if (!Number.isFinite(criteria.minSunFrac) || criteria.minSunFrac < 0 ||
      criteria.minSunFrac > 1 || !Number.isFinite(criteria.earthMaskDeg))
    throw Error('Invalid observation criteria')

  const sun = intervalCounter(), below = intervalCounter(), dark = intervalCounter()
  const anyEarth = intervalCounter()
  const earth = intervalCounter(), blocked = intervalCounter()
  let both = 0, disc = 0, highest = -90
  for (let i = 0; i < n; i++) {
    const fraction = series.sunFrac[i]
    const earthFraction = series.earthFrac?.[i]
    if (!Number.isFinite(earthFraction) || earthFraction < 0 || earthFraction > 1)
      throw Error('Invalid Earth fraction at interval ' + i)
    if (!Number.isFinite(fraction) || fraction < 0 || fraction > 1 ||
        !Number.isFinite(series.sunEl[i]) || !Number.isFinite(series.earthClear[i]))
      throw Error('Invalid observation sample at interval ' + i)
    const lit = isSunlit(series, i, criteria), visible = hasComm(series, i, criteria)
    countInterval(sun, lit, i, n)
    countInterval(below, !lit, i, n)
    countInterval(dark, fraction === 0, i, n)
    countInterval(anyEarth, hasEarthDisc(earthFraction), i, n)
    countInterval(earth, visible, i, n)
    countInterval(blocked, !visible, i, n)
    both += Number(lit && visible)
    disc += fraction
    highest = Math.max(highest, series.sunEl[i])
  }
  const hours = series.stepMs / 3600000
  return {
    intervalCount: n, durationH: durationMs / 3600000,
    sunShare: sun.count / n, belowThresholdShare: below.count / n,
    fullDarkShare: dark.count / n, meanVisibleDiscFraction: disc / n,
    anyEarthShare: anyEarth.count / n, longestAnyEarthH: anyEarth.longest * hours,
    longestAnyEarthTouchesBoundary: anyEarth.touchesBoundary,
    commShare: earth.count / n, bothShare: both / n, maxSunEl: highest,
    longestSunH: sun.longest * hours, longestSunTouchesBoundary: sun.touchesBoundary,
    longestBelowThresholdH: below.longest * hours, longestBelowThresholdTouchesBoundary: below.touchesBoundary,
    longestFullDarkH: dark.longest * hours, longestFullDarkTouchesBoundary: dark.touchesBoundary,
    longestCommH: earth.longest * hours, longestCommTouchesBoundary: earth.touchesBoundary,
    longestNoCommH: blocked.longest * hours, longestNoCommTouchesBoundary: blocked.touchesBoundary,
  }
}

/** Requires an evenly spaced grid INCLUDING the end of the study. */
export function summariseObservation(series: Series, criteria: Criteria = DEFAULT_CRITERIA): ObservationSummary {
  return intervalSummary(series, criteria, series.count - 1)
}

/** Existing baseline and WAC callers supply interval starts ONLY, no final endpoint.
 * Retain the original sample count and output schema for those controls. */
export function summarise(series: Series, criteria: Criteria = DEFAULT_CRITERIA): Summary {
  const {sunShare, commShare, bothShare, longestSunH, longestBelowThresholdH,
    longestCommH, longestNoCommH, maxSunEl} = intervalSummary(series, criteria, series.count)
  return {sunShare, commShare, bothShare, longestSunH, longestDarkH: longestBelowThresholdH,
    longestCommH, longestNoCommH, maxSunEl}
}
export function changeAfter(series:Series,utc:number,state:boolean,test:(index:number)=>boolean):NextChange{
 const first=Math.max(0,Math.floor((utc-series.t0Ms)/series.stepMs)+1)
 for(let i=first;i<series.count;i++)if(test(i)!==state)return {now:state,inHours:(series.t0Ms+i*series.stepMs-utc)/3600000}
 return {now:state,inHours:null}
}
export function nextChange(series:Series,utc:number,test:(index:number)=>boolean):NextChange{
 const index=Math.min(series.count-1,Math.max(0,Math.round((utc-series.t0Ms)/series.stepMs))),state=test(index)
 for(let i=index+1;i<series.count;i++)if(test(i)!==state)return {now:state,inHours:(i-index)*series.stepMs/3600000}
 return {now:state,inHours:null}

}
