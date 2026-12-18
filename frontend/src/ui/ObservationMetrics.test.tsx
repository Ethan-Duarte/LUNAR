// Use node so testData.ts resolves the application raster fixtures as file: URLs.
// Supply a DOM for React only, without remapping source URLs to an HTTP server.
import { expect, it, afterEach, beforeEach, vi } from "vitest"
import { Window } from "happy-dom"
import { act, cleanup, fireEvent, render, renderHook } from "@testing-library/react"
import { resolve } from "node:path"
import { readFileSync, writeFileSync } from "node:fs"
import { DEFAULT_CRITERIA, summariseObservation, type Series } from "../lib/windows"
import { readEphem, readPolarTerrain, readCurrentGlobalDem, readPatch, readPatchIndex } from "../lib/testData"
import { patchesCovering } from "../lib/terrain"
import { useStore } from "../store"
import { useSiteAnalysis } from "./useSiteAnalysis"
import { Availability, ObservationMetrics } from "./ObservationMetrics"
import { discPercent } from "./observationFormat"

beforeEach(() => {
  const window = new Window()
  vi.stubGlobal("window", window)
  vi.stubGlobal("document", window.document)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  useStore.setState(useStore.getInitialState())
})

it("shows two distinct longest runs, draws each lit interval once and omits the endpoint", () => {
  const series = {
    count: 5, stepMs: 1200000, t0Ms: 0, sunFrac: Float32Array.of(0,.25,.5,1,0),
    sunEl: new Float32Array(5), earthFrac: Float32Array.of(.5,.001,0,.2,1), earthClear: Float32Array.of(0,-2,-2,-2,0),
  } as Series
  const summary = summariseObservation(series)
  const {container, getByText} = render(<>
    <ObservationMetrics summary={summary} criteria={DEFAULT_CRITERIA} stepMs={series.stepMs}/>
    <Availability series={series} criteria={DEFAULT_CRITERIA} intervalCount={summary.intervalCount}/>
  </>)
  expect(getByText("Sun < 50%").parentElement?.textContent).toContain("40 min*")
  expect(getByText("Full darkness").parentElement?.textContent).toContain("20 min*")
  expect(getByText("Any Earth").parentElement?.textContent).toContain("75.0%")
  expect(getByText("Centre ≥ 0°").parentElement?.textContent).toContain("25.0%")
  expect(getByText(/study boundary/)).toBeTruthy()
  const [sun, earth] = container.querySelectorAll("svg")
  expect(sun.getAttribute("viewBox")).toBe("0 0 4 14")
  expect(sun.querySelector("rect[x]")?.getAttribute("x")).toBe("2")
  expect(sun.querySelector("rect[x]")?.getAttribute("width")).toBe("2")
  expect(earth.querySelectorAll("rect[x]")).toHaveLength(1)
  expect(earth.querySelector("rect[x]")?.getAttribute("width")).toBe("1")
  const end = summary.intervalCount * series.stepMs
  useStore.setState({windowStart: 0, tMs: 0, playing: true, timeRange: [0, end]})
  vi.spyOn(sun, "getBoundingClientRect").mockReturnValue({left: 100, width: 500} as DOMRect)
  fireEvent.click(sun, {clientX: 350})
  expect(useStore.getState()).toMatchObject({windowStart: 0, tMs: end / 2, playing: false})
  fireEvent.click(sun, {clientX: 600})
  expect(useStore.getState()).toMatchObject({windowStart: 0, tMs: end})
  expect(discPercent(1 / 4320)).toBe("<0.1%")
  expect(discPercent(4319 / 4320)).toBe(">99.9%")
})

it("replays the two Run 46 windows in the Observe hook against preserved left-sample controls", () => {
  const fixture = JSON.parse(readFileSync(resolve("../development/run46/shadows/window.json"), "utf8"))
  const pin = {id: 1, slot: 0, label: "Connecting Ridge", lat: fixture.lat, lon: fixture.lon, hM: fixture.groundM}
  const ephem = readEphem(), polar = readPolarTerrain(), global = readCurrentGlobalDem(), index = readPatchIndex()!
  const patches = patchesCovering(index, pin.lat, pin.lon).map(p => readPatch(index, p.id))
  const receipt = []
  for (const window of fixture.windows) {
    const start = Date.parse(window.startUTC)
    useStore.setState({windowStart: start, tMs: start, observerM: fixture.assumptions.observerM})
    const {result, unmount} = renderHook(() => useSiteAnalysis(pin, ephem, polar, patches, global))
    for (const expected of window.halfOpen) {
      const criteria = {...fixture.assumptions.criteria, minSunFrac: expected.minSunFrac}
      act(() => useStore.setState({criteria}))
      const {series, summary} = result.current!
      expect(series.count).toBe(4321)
      expect(summary.intervalCount).toBe(4320)
      expect(summary.durationH).toBe(1440)
      expect(summary.sunShare * 100).toBeCloseTo(expected.litPct, 9)
      expect(summary.belowThresholdShare * 100).toBeCloseTo(expected.belowThresholdPct, 9)
      expect(summary.longestBelowThresholdH).toBeCloseTo(expected.longestBelowThresholdH, 9)
      expect(summary.longestSunH).toBeCloseTo(expected.longestAboveThresholdH, 9)
      expect(summary.meanVisibleDiscFraction * 100).toBeCloseTo(window.halfOpenMeanDiscPct, 9)
      expect(summary.fullDarkShare * 100).toBeCloseTo(window.halfOpenFullDarkPct, 9)
      const intervals = Array.from(series.sunFrac.slice(0,-1))
      const zeroRuns = intervals.map(x => x === 0 ? "0" : "1").join("").split("1")
      expect(summary.longestFullDarkH).toBeCloseTo(Math.max(...zeroRuns.map(s => s.length)) / 3, 9)
      receipt.push({startUTC: window.startUTC, endExclusiveUTC: window.endUTC, criteria,
        stepMs: series.stepMs, instantCount: series.count, summary})
    }
    unmount()
  }
  if (process.env.LUNAR_TIME_REPORT) {
    writeFileSync(resolve(process.env.LUNAR_TIME_REPORT), JSON.stringify({
      pin, observerM: fixture.assumptions.observerM, cases: receipt,
    }, null, 2) + "\n")
  }
}, 60000)
