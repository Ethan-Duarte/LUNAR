import type { Horizon } from "../lib/horizon"

const azimuth = (v:number) => ((v % 360) + 360) % 360
export function limitingSamples(h:Horizon, bearing:number) {
  const u = azimuth(bearing) / h.azStepDeg
  return [...new Set([Math.floor(u),Math.ceil(u)].map(i=>i%h.distKm.length))].map(i=>({
    az: i*h.azStepDeg, range: h.distKm[i] > 0 ? h.distKm[i] : null
  }))
}

export function sampleIndex(time: number, start: number, step: number, count: number) {
  const index = Math.floor((time - start) / step)
  return index >= 0 && index < count ? index : null
}
