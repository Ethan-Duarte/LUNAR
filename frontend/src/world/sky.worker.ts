import {World} from './reader'
import {trace} from './trace'
self.onmessage=async e=>{
  const {base,lat,lon,mast}=e.data
  try{
    const result=await trace(new World(base),lat,lon,mast,progress=>self.postMessage({progress}))
    self.postMessage({result})
  }catch(e){
    self.postMessage({error:e instanceof Error?e.message:'LOLA trace failed.'})
  }
}
