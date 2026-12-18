import type { Vec3 } from "../lib/geo"

export function pixelsToSite(x:number,y:number) {
  return { lat:90-180*y, lon:360*x-180 }
}

export function mapPoint(lat:number,lon:number) {
  return { x:((lon+180)%360+360)%360, y:90-lat }
}

// The day/night line uses a sphere and a point Sun. This is an orientation
// cue only. Terrain and partial-disc calculations remain in useSiteAnalysis.
export function nightOutline(sun:Vec3) {
  const north=sun[2]>=0
  const edge=north?180:0
  const points=[`0,${edge}`]
  for(let x=0;x<=360;x++) {
    const a=(x-180)*Math.PI/180
    const parallel=sun[0]*Math.cos(a)+sun[1]*Math.sin(a)
    const latitude=Math.atan2(-parallel,Math.abs(sun[2]))*180/Math.PI*(north?1:-1)
    points.push(x+","+(90-latitude).toFixed(3))
  }
  points.push(`360,${edge}`)
  return points.join(" ")
}
