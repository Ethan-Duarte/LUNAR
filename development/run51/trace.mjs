// Run with Node 24, a prepared pack and the list of cases supplied in check.py.
import {readFile} from 'node:fs/promises'
import {World} from '../../frontend/src/world/reader.ts'
import {trace} from '../../frontend/src/world/trace.ts'
import path from 'node:path'
let bytes=0,files=0
const root=process.argv[2]
globalThis.fetch=async url=>{
  const data=await readFile(path.join(root,url))
  bytes+=data.byteLength;files++
  return new Response(data)
}
for(const [lat,lon,mast] of JSON.parse(process.argv[3])){
  bytes=0;files=0
  const grid=await trace(new World(''),lat,lon,mast)
  console.log(JSON.stringify({...grid,bytes,files}))
}
