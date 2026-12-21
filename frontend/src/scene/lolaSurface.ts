/** Local, display-only projected surface. Keep all sampling inside scene/.
 * Neither analysis, base placement, nor project files use these heights. */
import { latLonOf, upVector } from '../lib/geo'
import type { GlobalDem } from '../lib/globalDem'
import { frameDirection, frameProject, patchFrame, type Terrain } from '../lib/terrain'
import { globeJoin } from './globeJoin'
import { RADIUS_M, tileCoord, tileMetres } from './lolaTiles'

export const LOCAL_KIND = 'lola-display'
const SIZE = 257, PIXEL = 120, HALF = SIZE * PIXEL / 2
export const INNER = 8_000, OUTER = 13_000

/** The outer fit is visual only. Give the polar atlas and local charts
 * precedence and keep enough clearance for the entire projected square. */
export function canInsert(lat:number, lon:number, existing:Terrain[]) {
  if (existing.length>=5) return false // see LunarGlobe cut capacity
  return !existing.some(t => {
    const xy = frameProject(t.frame,...upVector(lat,lon),t.radiusM)
    if (!xy) return false
    // Stereographic scale = 2/(1+dot) < 1.7 in this projection branch.
    const reach = HALF * Math.SQRT2 * 1.7
    const region = t.levels[0]
    return Math.abs(xy[0]) <= region.xMax + reach && Math.abs(xy[1]) <= region.yMax + reach
  })
}

/** Reproject each cell once per observer, then populate complete levels.
 * The camera, marker, mesh, pick ray and local shader use the same field. */
export function displayGrid(latitude:number, longitude:number, global:GlobalDem, segments:[number,number]) {
  const frame = patchFrame(latitude, longitude)
  const join = globeJoin(global,segments)
  const n = SIZE*SIZE
  const lat = new Float64Array(n), lon = new Float64Array(n)
  const weight = new Float32Array(n), rim = new Float32Array(n)
  for (let k=0; k<n; k++) {
    const x = (k%SIZE+.5)*PIXEL-HALF, y = HALF-(Math.floor(k/SIZE)+.5)*PIXEL
    const direction = frameDirection(frame,x,y,RADIUS_M)
    const coords = latLonOf(direction)
    lat[k] = coords.lat
    lon[k] = coords.lon
    const t = Math.max(0,Math.min(1,(Math.max(Math.abs(x),Math.abs(y))-INNER)/(OUTER-INNER)))
    weight[k] = t*t*(3-2*t)
    if (t>0) rim[k] = join(direction)
  }
  function keys(ppd:number) {
    const needed = new Set<string>()
    for (let k=0; k<n; k++) {
      if (weight[k] < 1) needed.add(tileCoord(lat[k],lon[k],ppd).key)
    }
    return needed
  }
  function terrain(ppd:number, tiles:Map<string,Int16Array>):Terrain {
    const h = new Float32Array(n)
    for (let k=0; k<n; k++) {
      h[k] = weight[k]===1 ? rim[k] :
        tileMetres(tiles,lat[k],lon[k],ppd)*(1-weight[k]) + rim[k]*weight[k]
      if (!Number.isFinite(h[k])) throw Error('Invalid terrain sample')
    }
    return {
      id: LOCAL_KIND, kind: LOCAL_KIND, radiusM: RADIUS_M, frame,
      levels:[{size:SIZE, pixel:PIXEL, xMin:-HALF, xMax:HALF, yMin:-HALF, yMax:HALF, h}],
    }
  }
  return {keys, terrain}
}
