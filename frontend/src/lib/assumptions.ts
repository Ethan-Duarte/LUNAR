/** LUNAR screening conventions. These thresholds express user choices, not link budgets. */
import {DEFAULT_CRITERIA,type Criteria} from './windows'
export interface Assumptions {criteria:Criteria;observerM:number}
export type SunRule='any'|'half'|'all'
export const DEFAULT_OBSERVER_M=2
export const DEFAULT_ASSUMPTIONS:Assumptions={criteria:DEFAULT_CRITERIA,observerM:DEFAULT_OBSERVER_M}
const sunlightPercent = new Intl.NumberFormat('en-US', {
  style: 'percent', maximumSignificantDigits: 15,
})

function visibilityRule(fraction: number) {
  return `at least ${sunlightPercent.format(fraction)} of the solar disc is visible after terrain and eclipse losses`
}

function sunPreset(id: SunRule, minSunFrac: number) {
  return {id, minSunFrac, label: sunlightPercent.format(minSunFrac), text: visibilityRule(minSunFrac)}
}

export const SUN_RULES = [
  sunPreset('any', 0.001),
  sunPreset('half', 0.5),
  sunPreset('all', 0.999),
] as const
export const EARTH_MASKS:readonly number[]=[0,2,5,10],OBSERVER_HEIGHTS:readonly number[]=[2,5,10]
export function sunRuleOf(criteria:Criteria):SunRule{
 let selected=0;for(let i=1;i<SUN_RULES.length;i++)if(Math.abs(SUN_RULES[i].minSunFrac-criteria.minSunFrac)<Math.abs(SUN_RULES[selected].minSunFrac-criteria.minSunFrac))selected=i
 return SUN_RULES[selected].id
}
export function sunRuleText(criteria: Criteria): string {
  // A study may have a custom threshold between the UI presets.
  return visibilityRule(criteria.minSunFrac)
}
export function earthRuleText(criteria: Criteria, degree = '°'): string {
  return `Earth's centre clears the terrain horizon by at least ${criteria.earthMaskDeg}${degree}`
}
export function assumptionsText(settings: Assumptions, degree = '°'): string {
  return `Sunlit means ${sunRuleText(settings.criteria)}. The Earth mask passes when ${earthRuleText(settings.criteria, degree)}. The panel and antenna are ${settings.observerM} m above the ground.`
}
export function isDefaultAssumptions(settings:Assumptions):boolean{return settings.observerM===DEFAULT_OBSERVER_M&&Object.entries(DEFAULT_CRITERIA).every(([key,value])=>settings.criteria[key as keyof Criteria]===value)}
export function horizonKey(lat:number,lon:number,patch:string,global:boolean,height:number):string{return [lat,lon,patch||'-',Number(global),height].join(',')}
