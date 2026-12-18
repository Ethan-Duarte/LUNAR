import { readFileSync } from "node:fs"
import { expect, it } from "vitest"
import { readCurrentGlobalDem, readPolarTerrain } from "./testData"
import { computeHorizon, discVisibleFraction } from "./horizon"
import { sourceHeight } from "./terrain"
import { skyAt, type Ephem } from "./ephem"
import { upVector } from "./geo"
import { hasEarthDisc } from "./windows"

// Separate Python reconstruction of the original and augmented distance grids.
// No local patches intersect these three sites. The full holdout also tests patches.
it("retains every original bearing maximum and agrees with independent near-ray counts",()=>{
  const raw=readFileSync(new URL("../../../qa/holdout_ephem.bin",import.meta.url))
  const data=new Float32Array(raw.buffer,raw.byteOffset,raw.byteLength/4)
  const ephem:Ephem={ t0Ms:Date.UTC(2024,0,1),stepS:3600,count:data.length/8,data,kernels:[] }
  expect(ephem.count).toBe(163048)
  const source={terrains:[readPolarTerrain()],global:readCurrentGlobalDem()}
  const pts=JSON.parse(readFileSync(new URL("../../../engine/reports/validation_v091/maps.json",import.meta.url),"utf8")).points
  for (const [id,height,base,extra] of [
    [10,2,46524,46102], [147,2,46297,44988], [115,0,70845,33834],
  ]) {
    const {lat,lon}=pts.find((p:{index:number})=>p.index===id)
    const elevation=sourceHeight(source,...upVector(lat,lon))+height
    const opts={observerHeightM:height,azStepDeg:.5,maxRangeKm:300}
    const original=computeHorizon(source,lat,lon,opts)
    const dense=computeHorizon(source,lat,lon,{...opts,refineNear:true})
    expect(dense.elevDeg.every((v,i)=>v>=original.elevDeg[i])).toBe(true)
    let standard=0, check=0
    for(let i=0;i<ephem.count;i++){
      const {az,el,radius}=skyAt(ephem,ephem.t0Ms+i*3600000,lat,lon,elevation).earth
      if(hasEarthDisc(discVisibleFraction(original,az,el,radius)))standard++
      if(hasEarthDisc(discVisibleFraction(dense,az,el,radius)))check++
    }
    expect([standard,check]).toEqual([base,extra])
  }
},60000)
