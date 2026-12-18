/** Distinct diagnostic conditions; no battery, network or mission verdict inferred. */
export function availabilityPredicates(input:{terrainSunFraction:number;effectiveSunFraction:number;deliveredSolarKW:number;demandKW:number}) {
 const {terrainSunFraction,effectiveSunFraction,deliveredSolarKW,demandKW}=input;
 if(![terrainSunFraction,effectiveSunFraction,deliveredSolarKW,demandKW].every(Number.isFinite)||terrainSunFraction<0||terrainSunFraction>1||effectiveSunFraction<0||effectiveSunFraction>1||deliveredSolarKW<0||demandKW<0||effectiveSunFraction>terrainSunFraction)throw Error('Invalid availability diagnostic inputs');
 return {
  anyTerrainSun:terrainSunFraction>1e-12,
  halfTerrainSun:terrainSunFraction>=.5,
  halfEffectiveSun:effectiveSunFraction>=.5,
  directSolarMeetsDemand:deliveredSolarKW>=demandKW,
  solarSurplusKW:deliveredSolarKW-demandKW,
  limits:'Direct solar compares instantaneous delivered generation with demand only; does not include stored energy, charging limits, reserve or sustained feasibility. Half-disc is a visibility threshold, not an electrical threshold.',
 };
}
