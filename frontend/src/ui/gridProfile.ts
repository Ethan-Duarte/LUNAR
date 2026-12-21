export interface GridResult {
  product:string; lat:number; lon:number; observerHeightM:number; radiusM:number
  hM:number; azStepDeg:number; elevDeg:number[]; distKm:number[]; maxRangeKm:number
  polarCapSamples:number; source:{verification:string}
}
export function validateProfile(profile:GridResult,lat:number,lon:number,mast:number,product='LDEM_256') {
  const valid = (row:number[],lo:number,hi:number) => Array.isArray(row) &&
    row.length===720 && row.every(x=>Number.isFinite(x) && x>=lo && x<=hi)
  if(profile?.product!==product || profile.radiusM!==1737400 ||
    profile.lat!==lat || profile.lon!==lon || profile.observerHeightM!==mast ||
    !Number.isFinite(profile.hM) || profile.azStepDeg!==.5 || profile.maxRangeKm!==300 ||
    !valid(profile.elevDeg,-90,90) || !valid(profile.distKm,.02,300) || !profile.source?.verification)
    throw Error('The response did not match this site, sampling grid and mast.')
  return profile
}
