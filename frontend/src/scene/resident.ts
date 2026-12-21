/** Assign stable, bounded array layers. Reserve the whole incoming footprint
 * before recycling anything, even if its first page is new and the last old. */
export class Slots {
 readonly locations=new Map<number,number>()
 depth=0
 place(keys:number[],limit:number,minimum:number){
  const protect=new Set(keys)
  if(protect.size!==keys.length||keys.length>limit||limit>255)throw Error('Invalid atlas footprint')
  if(this.depth>limit){this.locations.clear();this.depth=0}
  if(keys.length>this.depth){
   this.depth=Math.min(limit,Math.max(minimum,Math.ceil(keys.length*1.25/8)*8))
  }
  const old=this.locations.keys()
  return keys.map(key=>{
   let slot=this.locations.get(key)
   if(slot!==undefined)this.locations.delete(key)
   else if(this.locations.size<this.depth)slot=this.locations.size
   else{
    let out=old.next().value!
    while(protect.has(out))out=old.next().value!
    slot=this.locations.get(out)!
    this.locations.delete(out)
   }
   this.locations.set(key,slot)
   return slot
  })
 }
}
