import {readFileSync} from 'node:fs'
import {PNG} from 'pngjs'
import {it,expect} from 'vitest'
import {mapSample} from './RegionalEarth'

it('maps coordinates to the native Find preview cell and its eight neighbours',()=>{
  const root=new URL('../../public/data/',import.meta.url)
  const read=(path:string)=>JSON.parse(readFileSync(new URL(path,root),'utf8'))
  const terrain=read('terrain/sp_meta.json'), info=terrain.levels[0]
  const layer=read('layers/layers.json').layers.find((s:{id:string})=>s.id==='earth_avg')
  expect(info).toMatchObject({...layer.extent,size:layer.size,pixel_m:layer.pixel_m})
  const png=PNG.sync.read(readFileSync(new URL('layers/earth_avg.png',root)))
  const values=new Uint8Array(png.width*png.height)
  for(let i=0;i<values.length;i++)values[i]=png.data[4*i]
  const g={...info,values,radius:terrain.radius_m}
  const loc=[-88.27521915620785,19.744457377265828] as const
  expect(mapSample(g,...loc)).toEqual({centre:.276,min:.188,max:.372,count:9})
  const same=mapSample(g,-88.96241754047779,-7.836518135354495)
  expect(same).toEqual({centre:.192,min:.004,max:.492,count:9})
  expect(mapSample(g,-88.96241754047779,360-7.836518135354495)).toEqual(same)
  expect(mapSample(g,-80,0)).toBeNull()
  values[858*g.size+1084]=255
  expect(mapSample(g,...loc)?.count).toBe(8)
  values[858*g.size+1083]=255
  expect(mapSample(g,...loc)).toBeNull()
})
