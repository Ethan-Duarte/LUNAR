import {PPD} from '../world/identity'
import {publicBase, World} from '../world/reader'
import { readAsset } from '../lib/assets'
import { useEffect, useMemo, useState } from 'react'
import type { GlobalDem } from '../lib/globalDem'
import type { Terrain } from '../lib/terrain'
import { lolaReader } from './lolaTiles'
import { canInsert, displayGrid } from './lolaSurface'

interface Site {lat:number; lon:number}
interface View {
  state:'loading'|'ready'|'fallback'|'regional'
  tile?:Terrain
  ppd?:number
  message:string
}

export function localEnabled(location:Pick<Location,'protocol'|'search'|'hostname'>, portable:boolean) {
  const loopback = ['127.0.0.1','localhost','[::1]'].includes(location.hostname)
  return (!portable || loopback) && ['http:', 'https:'].includes(location.protocol) &&
    new URLSearchParams(location.search).get('lola')==='1'
}

/** Samples only activate at their exact saved centres. No implied neighboring coverage. */
export function exampleGrid(lat:number,lon:number){
  if(lat!==10) return ''
  return lon===0?'data/ldem-examples/east/':Math.abs(lon)===180?'data/ldem-examples/far/':''
}

export function useLolaSurface(
  site: Site|undefined, global:GlobalDem|null, segments:[number,number],
  regional:boolean, polar:Terrain|null, charts:Terrain[],
): View|null {
  const live = localEnabled(window.location, !!window.lunarArchive)
  const endpoint=publicBase()
  const world=useMemo(()=>endpoint?new World(endpoint):null,[endpoint])
  const folder = !world && !live && site ? exampleGrid(site.lat,site.lon) : ''
  const enabled = !!world || live || !!folder
  const reader = useMemo(() => lolaReader(folder ? path=>readAsset('./'+folder+path):undefined),[folder])
  const [loaded, setLoaded] = useState<{key:string; view:View}|null>(null)
  const blocked = !!site && (regional || !polar || !canInsert(site.lat,site.lon,[polar,...charts]))
  const lat = site?.lat, lon = site?.lon
  const key = enabled && site && !blocked && global ? [lat,lon,...segments].join('/') : ''

  useEffect(() => {
    if (!key || !global || lat===undefined || lon===undefined) return
    const request = new AbortController(), signal=request.signal
    function show(view:View) {
      if (!signal.aborted) setLoaded({key,view})
    }
    async function stream(dem:GlobalDem, latitude:number, longitude:number) {
      let best:Pick<View,'tile'|'ppd'> = {}
      try {
        if(world)await world.open(signal)
        const levels = world ? [PPD] : await reader.open(signal)
        if (signal.aborted) return
        const grid = displayGrid(latitude,longitude,dem,segments)
        let fault = ''
        for (const ppd of levels) {
          if (signal.aborted) return
          const keys = grid.keys(ppd)
          show({...best, state:'loading',message:'Loading '+ppd+' px/° · '+keys.size+' tiles'})
          try {
            const tiles = world ? await world.surface(keys,signal) : await reader.read(keys,signal)
            if (signal.aborted) return
            best = {tile:grid.terrain(ppd,tiles),ppd}
          } catch (err) {
            if (signal.aborted) return
            fault = err instanceof Error ? err.message : 'LOLA could not load'
            if (fault==='Polar tile limit') break
          }
        }
        if (signal.aborted) return
        const complete = best.ppd===levels.at(-1)
        show({...best, state:complete?'ready':'fallback',
          message:complete ? (world?'Verified global grid':folder?'Saved example':'') : fault || 'Incomplete LOLA coverage'})
      } catch (err) {
        show({...best,state:'fallback',message:err instanceof Error ? err.message : 'LOLA unavailable'})
      }
    }
    // Coalesce rapid point changes. Cleanup also cancels in-flight HTTP.
    const delay = setTimeout(() => void stream(global,lat,lon), 100)
    return () => {clearTimeout(delay);request.abort()}
  },[key,lat,lon,segments,global,reader,folder,world])

  if (!site || !enabled) return null
  if (blocked) return {state:'regional',message:'Bundled regional terrain takes priority'}
  if (!global) return {state:'fallback',message:'Global DEM unavailable'}
  if (loaded?.key!==key) return {state:'loading',message:world?'Opening global LOLA':'Opening local LOLA'}
  return loaded.view
}
