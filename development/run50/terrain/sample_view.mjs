// Run through crosscheck.py with Node 24 and installed frontend dependencies.
// Resolve the frontend's extensionless imports without making a second copy.
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'

registerHooks({resolve(specifier, context, next) {
  if (/^\.\.?\//.test(specifier) && !specifier.endsWith('.ts') && context.parentURL?.endsWith('.ts')) {
    return next(specifier+'.ts',context)
  }
  return next(specifier, context)
}})
const {lolaReader, tileCoord, tileMetres} = await import('../../../frontend/src/scene/lolaTiles.ts')
const {displayGrid} = await import('../../../frontend/src/scene/lolaSurface.ts')
const {heightAt} = await import('../../../frontend/src/lib/terrain.ts')
const {root, coordinates} = JSON.parse(readFileSync(0, 'utf8'))
const http = globalThis.fetch
globalThis.fetch = (path,opts)=>http(new URL(path,root),opts)
const signal = new AbortController().signal
const reader = lolaReader()
const samples = []
for (const ppd of await reader.open(signal)) {
  const keys = new Set(coordinates.map(([lat,lon])=>tileCoord(lat,lon,ppd).key))
  const tiles = await reader.read(keys, signal)
  for (const [lat,lon] of coordinates) {
    const metres = tileMetres(tiles,lat,lon,ppd)
    if (!Number.isFinite(metres)) throw Error('Invalid elevation')
    samples.push({lat,lon,ppd,metres})
  }
}
const grid = displayGrid(0,0,{width:180,height:90,h:new Float32Array(180*90)},[384,192])
const tiles = await reader.read(grid.keys(256),signal)
const centre = heightAt(grid.terrain(256,tiles),0,0)
console.log(JSON.stringify({samples,centre,tiles:[...tiles.keys()].sort()}))
