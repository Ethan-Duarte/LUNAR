/** The globe is a triangulated, displaced THREE.SphereGeometry. Its CPU DEM
 * value at an arbitrary point is not necessarily its drawn height. Match
 * the outer rim of the local surface to the triangles the viewer sees. */
import { DataUtils, Ray, Vector3 } from 'three'
import { latLonOf, R_KM, type Vec3 } from '../lib/geo'
import { globalHeightAt, type GlobalDem } from '../lib/globalDem'

// Shading uploads a north-flipped half-float texture in kilometres.
// Preserve its per-texel rounding before filtering, without changing
// the full-precision input used by scientific calculations.
function displacedHeight(map:GlobalDem, lat:number, lon:number) {
  const x = (lon/360+.5)*map.width-.5
  const y = Math.min(map.height-1,Math.max(0,(.5-lat/180)*map.height-.5))
  const i = Math.floor(x), j = Math.min(map.height-2,Math.floor(y))
  const read = (col:number,row:number) => {
    const h = map.h[map.width*row+(col+map.width)%map.width]
    return DataUtils.fromHalfFloat(DataUtils.toHalfFloat(.001*h))
  }
  const across = (row:number) => read(i,row)*(1-(x-i))+read(i+1,row)*(x-i)
  return 1000*(across(j)*(1-(y-j))+across(j+1)*(y-j))
}

export function globeJoin(global: GlobalDem, [width,height]: [number,number]) {
  const cache = new Map<number, Vector3>()
  const ray = new Ray(), hit = new Vector3()
  const radius = R_KM * 1000
  function vertex(x: number, y: number) {
    const key = y * (width+1) + x
    const known = cache.get(key)
    if (known) return known
    const theta = Math.PI*y/height, phi = Math.PI*2*x/width
    const ring = y===height ? 0 : Math.sin(theta)
    const d: Vec3 = [-ring*Math.cos(phi), Math.cos(theta), ring*Math.sin(phi)]
    const {lat,lon} = latLonOf(d)
    const v = new Vector3(...d).multiplyScalar(radius + displacedHeight(global,lat,lon))
    cache.set(key,v)
    return v
  }

  return (direction: Vec3) => {
    const [x,y,z] = direction
    const phi = Math.atan2(z,-x) / (2*Math.PI)
    const column = Math.floor((phi-Math.floor(phi))*width)%width
    const row = Math.min(height-1,Math.floor(Math.acos(Math.min(1,Math.max(-1,y)))*height/Math.PI))
    ray.direction.set(x,y,z)
    // Lines of constant theta are polygonal in the mesh. Check either
    // neighboring strip as well at the boundary of the angular cell.
    for (const r of [row,row-1,row+1]) {
      if (r<0 || r>=height) continue
      const a=vertex(column+1,r), b=vertex(column,r)
      const c=vertex(column,r+1), d=vertex(column+1,r+1)
      if (ray.intersectTriangle(a,b,d,false,hit) || ray.intersectTriangle(b,c,d,false,hit)) {
        return hit.length()-radius
      }
    }
    const ll=latLonOf(direction)
    return globalHeightAt(global,ll.lat,ll.lon)
  }
}
