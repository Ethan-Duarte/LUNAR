import {readFileSync} from 'node:fs'
import {expect,it} from 'vitest'
import {readCurrentGlobalDem,readPolarTerrain} from './testData'
import {nativeCell,loadNative,referenceAt,nativeHistory,nativeRange,signedDelta} from './nativeEarth'
import {spUnproject} from './geo'

it('handles wrap, both cap edges, negative deltas and invalid coordinates',()=>{
  expect(nativeCell(-86,-5)).toEqual(nativeCell(-86,355))
  expect(nativeCell(-90,0)?.row).toEqual(2529)
  expect(nativeCell(-85,90)).not.toBeNull()
  expect(nativeCell(-84.999,90)).toBeNull()
  expect(nativeCell(-91,0)).toBeNull()
  expect(nativeCell(-89,NaN)).toBeNull()
  const values=new Uint8Array([5,254,0,255,0,255,128,127])
  expect([0,1,2,3].map(i=>signedDelta(values,2,i))).toEqual([5,-2,-32768,32767])
})

it('verifies compressed data before decoding',async()=>{
  await expect(loadNative(async()=>new ArrayBuffer(72))).rejects.toThrow('verification')
})

it('replays the shipped binary data against independent real-sky and terrain calculations',async()=>{
  const data=await loadNative(async name=>{
    const file=new URL('../../public/data/terrain/earth60-'+name+'.bin',import.meta.url)
    return Uint8Array.from(readFileSync(file)).buffer
  })
  const source={terrains:[readPolarTerrain()],global:readCurrentGlobalDem()}
  // Keep the default four cases self-contained in a Git checkout. The optional
  // 377-site replay uses the larger validation checkpoint.
  const rows=process.env.LUNAR_EARTH60_ALL==='1'
    ? JSON.parse(readFileSync(new URL('../../../development/run50/earth/stack.json',import.meta.url),'utf8')).rows
    : [
        [10,1708,2823,.05568,0,1984], [115,2840,4558,.34780,57901,59602],
        [147,2009,2457,.06004,34848,45437], [203,1507,2927,.06844,24246,48240]
      ].map(([index,r,c,reference,surface,raised])=>({index,pixel:[r,c],reference,
        browser:{'0m_20m':{hours:surface},'2m_20m':{hours:raised}}}))
  let count=0
  for(const row of rows){
    const [r,c]=row.pixel
    const {lat,lon}=spUnproject((c-2528.5)*60,(2528.5-r)*60,1737400)
    const cell=nativeCell(lat,lon)!
    expect([cell.row,cell.col]).toEqual([r,c])
    expect(referenceAt(cell,data)).toBeCloseTo(row.reference,12)
    const [low,high]=nativeRange(cell,data)
    expect(low).toBeLessThanOrEqual(referenceAt(cell,data))
    expect(high).toBeGreaterThanOrEqual(referenceAt(cell,data))
    for(const height of [2,0]){
      const {visible:hours,near}=nativeHistory(cell,height,data,source)
      if(process.env.LUNAR_EARTH60_ALL==='1')expect(near).toBe(row.browser[height+'m_20m'].near_hours)
      expect(hours,'site '+row.index+', '+height+' m').toBe(row.browser[height+'m_20m'].hours)
      count++
    }
    if(count%100===0)console.log('Verified',count,'site-height histories')
  }
  expect(count).toBe(process.env.LUNAR_EARTH60_ALL==='1'?754:8)
},900000)
