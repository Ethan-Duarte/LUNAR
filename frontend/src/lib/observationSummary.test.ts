import { describe, expect, it } from "vitest"
import { hasComm, isSunlit, summarise, summariseObservation, type Series, DEFAULT_CRITERIA } from "./windows"
import { changeAhead } from "../ui/useSiteAnalysis"

function samples(sun: number[], clearance?: number[]): Series {
  const data = () => new Float32Array(sun.length)
  return {
    t0Ms: 0, stepMs: 1200000, count: sun.length, sunFrac: Float32Array.from(sun),
    sunEl: data(), sunAz: data(), earthEl: data(), earthAz: data(), earthFrac: data(),
    earthClear: clearance ? Float32Array.from(clearance) : data(),
  }
}

describe("Observe duration accounting on an endpoint-inclusive grid", () => {
  it.each([0, 1])("holds 4,320 samples for 60 days when every disc fraction is %i", light => {
    const series = samples(Array(4321).fill(light))
    const summary = summariseObservation(series)
    expect(summary).toMatchObject({
      intervalCount: 4320, durationH: 1440,
      sunShare: light, bothShare: light, commShare: 1,
      fullDarkShare: 1 - light, belowThresholdShare: 1 - light,
      longestSunH: light * 1440, longestSunTouchesBoundary: !!light,
      longestBelowThresholdH: (1 - light) * 1440,
      longestFullDarkH: (1 - light) * 1440, longestFullDarkTouchesBoundary: !light,
      longestCommH: 1440, longestCommTouchesBoundary: true,
      longestNoCommH: 0, longestNoCommTouchesBoundary: false,
    })
    expect(summary).not.toHaveProperty("longestDarkH")
    expect(series.count).toBe(4321)
  })

  it("retains changes at the final instant for the clock only", () => {
    const series = samples([0, 0, 1], [-1, -1, 0])
    series.sunEl[2] = 23
    expect(summariseObservation(series)).toMatchObject({
      sunShare: 0, commShare: 0, bothShare: 0, meanVisibleDiscFraction: 0,
      longestNoCommH: 2 / 3, longestNoCommTouchesBoundary: true, maxSunEl: 0,
    })
    for (const test of [isSunlit, hasComm]) {
      expect(changeAhead(series, null, 0, false, (s, i) => test(s, i, DEFAULT_CRITERIA)).inHours).toBe(2 / 3)
    }
    // Existing WAC and Python references pass interval starts, so count all three.
    expect(summarise(series)).toMatchObject({sunShare: 1 / 3, commShare: 1 / 3, maxSunEl: 23})
  })

  it("separates zero light, subthreshold partial light and equality at the limit", () => {
    const series = samples([1, .25, 0, .5, 0], [2, 2, -1, 1, -1])
    const s = summariseObservation(series, {minSunFrac: .5, earthMaskDeg: 2})
    expect(s).toMatchObject({
      meanVisibleDiscFraction: .4375, sunShare: .5, belowThresholdShare: .5, fullDarkShare: .25,
      commShare: .5, bothShare: .25, longestBelowThresholdH: 2 / 3, longestFullDarkH: 1 / 3,
      longestFullDarkTouchesBoundary: false, longestBelowThresholdTouchesBoundary: false,
    })
    for (const minSunFrac of [0, .001, .25, .999, 1]) {
      const changed = summariseObservation(series, {minSunFrac, earthMaskDeg: 2})
      expect(changed.fullDarkShare).toBe(s.fullDarkShare)
      expect(changed.meanVisibleDiscFraction).toBe(s.meanVisibleDiscFraction)
      expect(changed.longestFullDarkH).toBe(s.longestFullDarkH)
      expect(changed.belowThresholdShare).toBe([1,.25,0,.5].filter(x => x < minSunFrac).length / 4)
    }
  })

  it("flags tied edge runs and clears the flag for a longer interior run", () => {
    expect(summariseObservation(samples([1,0,1,0,1])).longestFullDarkTouchesBoundary).toBe(true)
    expect(summariseObservation(samples([0,1,0,0,1,0])).longestFullDarkTouchesBoundary).toBe(false)
    expect(summariseObservation(samples([1e-10,0])).fullDarkShare).toBe(0)
  })

  it("rejects empty or invalid durations and missing data", () => {
    expect(() => summariseObservation(samples([1]))).toThrow(/interval/)
    for (const stepMs of [0, -1, NaN, Infinity])
      expect(() => summariseObservation({...samples([1,1]), stepMs})).toThrow(/interval/)
    for (const f of [-1, 1.1, NaN, Infinity])
      expect(() => summariseObservation(samples([f, 1]))).toThrow(/interval 0/)
    expect(() => summariseObservation(samples([1, 0, 1], [1]))).toThrow(/interval 1/)
  })
})

describe("Earth disc and centre are separate criteria",()=>{
  it("counts slivers independent of the station mask and ignores the display endpoint",()=>{
    const s=samples([1,1,1,1,0],[-.2,0,2,-3,4])
    s.earthFrac.set([.01,.5,1,0,1])
    const a=summariseObservation(s)
    expect(a).toMatchObject({anyEarthShare:.75,commShare:.5,bothShare:.5,longestAnyEarthH:1,
      longestAnyEarthTouchesBoundary:true})
    const b=summariseObservation(s,{minSunFrac:.5,earthMaskDeg:2})
    expect(b).toMatchObject({anyEarthShare:.75,commShare:.25,bothShare:.25})
    expect(summarise(s)).not.toHaveProperty("anyEarthShare")
  })
  it("applies the frozen limb cutoff and rejects corrupt data",()=>{
    const s=samples([1,1,1,1])
    s.earthFrac.set([0,1e-13,1e-11,NaN])
    expect(summariseObservation(s).anyEarthShare).toBe(1/3)
    for (const v of [NaN,Infinity,-1,1.1]){
      s.earthFrac[0]=v
      expect(()=>summariseObservation(s)).toThrow(/Earth fraction/)
    }
  })
})
