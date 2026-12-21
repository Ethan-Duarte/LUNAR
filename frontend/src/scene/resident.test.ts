import {expect,it} from 'vitest'
import {Slots} from './resident'
import {displayMetres,TerrainBank,type Delta} from './displayReader'
import {nearby,type View} from './viewport'
import {planWac} from './wac'
import {R_KM,upVector} from '../lib/geo'
import {Vector3} from 'three'

const pose=(lat:number,lon:number,height=58):View=>{
 const d=new Vector3(...upVector(lat,lon)),e=new Vector3(...upVector(0,lon+90))
 return {eye:d.clone().multiplyScalar(R_KM+height).toArray(),forward:d.clone().negate().toArray(),right:e.toArray(),up:d.cross(e).toArray(),
  width:854,height:502,tx:.62,ty:.364,quality:'medium',cache:false}
}
it('reserves every visible layer before recycling the oldest non-visible layer',()=>{
 const s=new Slots()
 expect(s.place([5,6,7],3,3)).toEqual([0,1,2])
 expect(s.place([10,5,6],3,3)).toEqual([2,0,1])
 expect(s.place([9,6],3,3)).toEqual([2,1])
 expect(s.place([6,5],3,3)).toEqual([1,0])
 expect(()=>s.place([7,7],3,3)).toThrow()
})
it('keeps layers unique under alternating capacities and levels',()=>{
 const s=new Slots()
 for(let k=0;k<900;k++){
  const n=k%23+1
  const keys=Array.from({length:n},(_,i)=>(k+i*7)%79)
  const slots=s.place(keys,k%2?32:26,8)
  expect(new Set(slots).size).toBe(n)
  expect(new Set(s.locations.values()).size).toBe(s.locations.size)
  expect(Math.max(...slots)).toBeLessThan(s.depth)
 }
})
function packet(keys:number[],fresh:number[]):Delta{
 const table=new Uint8Array(180*90*4)
 const dn=new Int16Array(514*514*fresh.length)
 fresh.forEach((k,i)=>dn.fill(k*2,i*514*514,(i+1)*514*514))
 keys.forEach((_,i)=>table.set([i+1,1,i,45],4*(180*45+i)))
 return {keys,fresh,north:undefined,polar:false,ppd:256,required:keys.length,count:keys.length,dn,table,poles:[0,0],bands:[]}
}
it('reads the identical CPU height after a layer remap, and rejects a stale response',()=>{
 const bank=new TerrainBank()
 const a=bank.commit(packet([51,13],[51,13]),false)
 const b=bank.commit(packet([13,81],[81]),false)
 expect(displayMetres(a,-1,1)).toBe(51)
 expect(displayMetres(a,-1,3)).toBe(13)
 expect(displayMetres(b,-1,1)).toBe(13)
 expect(displayMetres(b,-1,3)).toBe(81)
 expect(b.rows[b.layers[0]]).toBe(a.rows[a.layers[1]])
 expect(()=>bank.commit(packet([934],[]),true)).toThrow('Stale')
 bank.slots.depth=250
 expect(displayMetres(bank.commit(packet([81,13],[]),false),-1,1)).toBe(81)
})
it('reuses the mesh close to the anchor but responds to a larger move, resize or cache toggle',()=>{
 const a=pose(8.5,31.4)
 expect(nearby(a,pose(8.5,31.48))).toBe(true)
 for(const v of [pose(8.5,32.2),pose(8.5,31.4,80),{...a,cache:true},{...a,width:855}])expect(nearby(a,v)).toBe(false)
})
it('covers Tranquillitatis and all four sides of the zero meridian / equator join',()=>{
 expect(planWac(pose(8.5,31.4))).toContain(485)
 expect(planWac(pose(0,0))).toEqual(expect.arrayContaining([540,599,600,659]))
 for(const lat of [-90,-78,70,90])expect(planWac(pose(lat,0))).toEqual([])
 expect(planWac(pose(0,0,2500))).toEqual([])
})
it('retains Tranquillitatis photography through a multi-tile excursion without growing the atlas',()=>{
 const slots=new Slots(),start=planWac(pose(8.5,31.4))
 for(const lon of [31.4,33.35,36.28])slots.place(planWac(pose(8.5,lon)),12,12)
 expect(start.length).toBeGreaterThan(0)
 for(const k of start)expect(slots.locations.has(k)).toBe(true)
})
