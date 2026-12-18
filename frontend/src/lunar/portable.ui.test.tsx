// @vitest-environment happy-dom
import { afterEach, it, expect, vi } from "vitest"
import { cleanup, render, screen, fireEvent } from "@testing-library/react"
import { mapPoint, pixelsToSite, nightOutline } from "../scene/flatCoordinates"
import { limitingSamples, sampleIndex } from "./studySamples"
import { Tracks } from "./Tracks"
import { useStore } from "../store"
import { readAsset } from "../lib/assets"
import type { HeightReport } from "./heightInspector"
import type { Horizon } from "../lib/horizon"

const original = useStore.getState()
afterEach(()=>{vi.restoreAllMocks(); cleanup(); useStore.setState(original); delete window.lunarArchive})
it("round trips north-up image coordinates and treats the map seam as a meridian",()=>{
 for(const [lat,lon] of [[0,0],[-89.4399, -137.1476],[90,32.74],[-42,179.99]]){
   const {x,y}=mapPoint(lat,lon)
   const p=pixelsToSite(x/360,y/180)
   expect(p.lat).toBeCloseTo(lat,8)
   expect(p.lon).toBeCloseTo(lon,8)
 }
 expect(mapPoint(0,180)).toEqual(mapPoint(0,-180))
})
it("places the night boundary through points perpendicular to a synthetic Sun",()=>{
 for(const sun of [[1,0,0.1],[-0.64,0.23,-0.58]] as [number,number,number][]){
   const points=nightOutline(sun).split(" ")
   expect(points[0]).toBe(sun[2]>0?"0,180":"0,0")
   for (const pair of points.slice(1,-1)){
     const [x,y]=pair.split(",").map(Number)
     const a=(x-180)*Math.PI/180, b=(90-y)*Math.PI/180
     const incidence=Math.cos(b)*(Math.cos(a)*sun[0]+Math.sin(a)*sun[1])+Math.sin(b)*sun[2]
     expect(Math.abs(incidence)).toBeLessThan(.00002)
   }
 }
})
it("uses actual bracketing distances through north and flags missing terrain",()=>{
 const h={azStepDeg:90,distKm:Float32Array.of(0,15,7,9)} as Horizon
 expect(limitingSamples(h,-.01)).toEqual([{az:270,range:9},{az:0,range:null}])
 expect(limitingSamples(h,360)).toEqual([{az:0,range:null}])
 expect(limitingSamples(h,90)).toEqual([{az:90,range:15}])
})
it("keeps the right study edge exclusive",()=>{
 expect(sampleIndex(99,100,60,2)).toBeNull()
 expect(sampleIndex(100,100,60,2)).toBe(0)
 expect(sampleIndex(219,100,60,2)).toBe(1)
 expect(sampleIndex(220,100,60,2)).toBeNull()
})
it("seeks the same UTC instant, pauses, preserves the study, and shows interval-end state of charge",()=>{
 const start=Date.UTC(2026,10,14)
 useStore.setState({tMs:start-100,playing:true,timeRange:[start-100,start+10000000],windowStart:start})
 const report={start,settings:{stepMinutes:60,batteryKWh:100},result:{
   generation:[2,0],power:{socKWh:[7,9,8]},contact:[false,true]
 }} as unknown as HeightReport
 const view=render(<Tracks report={report} close={()=>{}}/>)
 expect(screen.getAllByText("—")).toHaveLength(3)
 fireEvent.click(screen.getByText("Go to start"))
 expect(screen.getByText("9.00 kWh")).toBeTruthy()
 expect(screen.getByText("Outage")).toBeTruthy()
 fireEvent.change(screen.getByLabelText("Generation time"),{target:{value:"60"}})
 expect(useStore.getState()).toMatchObject({playing:false,tMs:start+3600000,windowStart:start})
 expect(screen.getByText("8.00 kWh")).toBeTruthy()
 expect(screen.getByText("Contact")).toBeTruthy()
 view.rerender(<Tracks report={null} close={()=>{}}/>)
 expect(screen.queryByText("Contact")).toBeNull()
})
it("does not silently use the network when the portable catalog is incomplete",async()=>{
 window.lunarArchive={parts:{},textures:{}}
 await expect(readAsset("./data/unavailable.bin")).rejects.toThrow("Missing offline asset")
})
it("deduplicates simultaneous reads, returns separate bodies and releases the script tag",async()=>{
 window.lunarArchive={parts:{"test.bin":"./payload.js"},textures:{}}
 // happy-dom blocks all script downloads. Capture the append and drive its load event.
 const tags:HTMLScriptElement[]=[]
 vi.spyOn(document.head,"appendChild").mockImplementation(el=>{
   tags.push(el as HTMLScriptElement)
   return el
 })
 const a=readAsset("./test.bin"),b=readAsset("test.bin")
 expect(tags).toHaveLength(1)
 const removed=vi.spyOn(tags[0],"remove")
 Object.assign(tags[0],{payload:btoa("shared")})
 tags[0].dispatchEvent(new Event("load"))
 expect(await (await a).text()).toBe("shared")
 expect(await (await b).text()).toBe("shared")
 expect(removed).toHaveBeenCalledOnce()
})
