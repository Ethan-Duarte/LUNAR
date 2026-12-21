// @vitest-environment happy-dom
import { afterEach, it, expect, vi } from 'vitest'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { useLolaSurface } from './useLolaSurface'
import { heightAt, POLAR_FRAME } from '../lib/terrain'

const manifest = {
  format:'lunar-lola-v1', ppd:[32,256], size:256, gutter:1, scale:.5, radius:1737400,
  encoding:'int16-le', frame:'Mean Earth/Polar Axis of DE421', origin:'0E,90N',
  registration:'pixel centres. eastward columns and southward rows',
}
const segments:[number,number] = [384,192]
const dem = {width:36,height:18,h:new Float32Array(36*18).fill(50)}
const polar = {
  radiusM:1737400,frame:POLAR_FRAME,
  levels:[{size:2,pixel:300000,xMin:-300000,yMin:-300000,xMax:300000,yMax:300000,h:new Float32Array(4)}],
}
function useDisplay({lat,lon}:{lat:number;lon:number}) {
  return useLolaSurface({lat,lon},dem,segments,false,polar,[])
}
afterEach(()=>{
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState(null,'','/')
  delete window.lunarArchive
})
it('retains the prior complete level on partial loss, and never alters the bundled DEM',async()=>{
  window.history.replaceState(null,'','/?lola=1')
  vi.stubGlobal('fetch',vi.fn(async (url:string)=>{
    if(url.endsWith('.json')) return Response.json(manifest)
    if(url.includes('/256/0/90.bin')) return new Response('',{status:404})
    return new Response(new Int16Array(258**2).fill(url.startsWith('./lola/32/')?124:987).buffer)
  }))
  const hook=renderHook(useDisplay,{initialProps:{lat:0,lon:0}})
  await waitFor(()=>expect(hook.result.current?.state).toBe('fallback'), {timeout:4000})
  expect(hook.result.current?.ppd).toBe(32)
  expect(heightAt(hook.result.current!.tile!,0,0)).toBe(62)
  expect(dem.h.every(v=>v===50)).toBe(true)
  hook.rerender({lat:-89.44,lon:-137})
  expect(hook.result.current?.state).toBe('regional')
  expect(hook.result.current?.tile).toBeUndefined()
})
it('aborts obsolete requests and removes the old tile before moving between observers',async()=>{
  window.history.replaceState(null,'','/?lola=1')
  let pending:AbortSignal|undefined
  vi.stubGlobal('fetch',vi.fn(async (url:string, options:RequestInit)=>{
    if(url.endsWith('.json')) return Response.json(manifest)
    if(url.includes('/256/0/90.bin')){
      pending=options.signal!
      return new Promise<Response>((_,reject)=>pending!.addEventListener('abort',()=>reject(Error('cancelled'))))
    }
    return new Response(new Int16Array(258**2).fill(url.startsWith('./lola/32/')?120:978).buffer)
  }))
  const hook=renderHook(useDisplay,{initialProps:{lat:0,lon:0}})
  await waitFor(()=>expect(hook.result.current?.ppd).toBe(32),{timeout:4000})
  expect(pending?.aborted).toBe(false)
  hook.rerender({lat:0,lon:33})
  expect(pending?.aborted).toBe(true)
  expect(hook.result.current?.tile).toBeUndefined()
  await waitFor(()=>expect(hook.result.current?.state).toBe('ready'),{timeout:4000})
  expect(hook.result.current?.ppd).toBe(256)
  expect(heightAt(hook.result.current!.tile!,0,33)).toBe(489)
})
