import { useMemo, useState } from "react"
import type { SiteAnalysis } from "../ui/useSiteAnalysis"
import type { HeightReport } from "./heightInspector"
import { useStore } from "../store"
import { inspectRecordedTime } from "./viewingClock"
import { discPercent } from "../ui/observationFormat"
import "./tracks.css"

interface Signal {
  name: string
  color: string
  values: ArrayLike<number | boolean>
  start: number
  step: number
  count: number
  peak: number
  unit: "%" | "kW" | "kWh" | "link" | "mask"
}

const utc = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace("T", " ")
const axisTime = (ms: number) => utc(ms)

import { sampleIndex } from "./studySamples"

function observerSignals(s: SiteAnalysis["series"], mask: number): Signal[] {
  const grid = {start: s.t0Ms, step: s.stepMs, count: s.count - 1, peak: 1}
  const rows: Signal[] = [
    {...grid, name: "Sun visible", color: "var(--lavender)", values: s.sunFrac, unit: "%"},
    {...grid, name: "Earth disc", color: "var(--mint)", values: s.earthFrac, unit: "%"},
    {...grid, name: "Earth mask", color: "var(--blue)", values: Array.from(s.earthClear, v => v >= mask), unit: "mask"},
  ]
  if (s.eclipseVisible) rows.push({...grid, name: "Eclipse loss", color: "var(--rose)", values: Array.from(s.eclipseVisible, v => 1 - v), unit: "%"})
  return rows
}

function baseSignals(report: HeightReport): Signal[] {
  const {result, settings, start} = report
  const grid = {start, step: settings.stepMinutes * 60000, count: result.generation.length}
  return [
    {...grid, name: "Generation", color: "var(--mint)", values: result.generation, peak: result.generation.reduce((a,b) => Math.max(a,b), 0), unit: "kW"},
    {...grid, name: "Battery end", color: "var(--lavender)", values: result.power.socKWh.slice(1), peak: settings.batteryKWh, unit: "kWh"},
    {...grid, name: "Earth link", color: "var(--blue)", values: result.contact, peak: 1, unit: "link"},
  ]
}

function valueAt(signal: Signal, time: number) {
  const i = sampleIndex(time, signal.start, signal.step, signal.count)
  if (i == null) return "—"
  const v = Number(signal.values[i])
  if (signal.unit === "mask") return v ? "Clear" : "Blocked"
  if (signal.unit === "link") return v ? "Contact" : "Outage"
  return signal.unit === "%" ? discPercent(v) : v.toFixed(2) + " " + signal.unit
}

// A sample is held for its own interval. Do not draw a line across missing coverage.
function seriesPath(row: Signal, start: number, end: number) {
  const x = (t: number) => (1000 * (t - start) / (end - start)).toFixed(3)
  let path = ""
  let last = -1
  let right = ""
  for (let i = 0; i < row.count; i++) {
    const t = row.start + row.step * i
    if (t >= end) break
    if (t + row.step <= start) continue
    const y = row.peak > 0 ? 20 - 19 * Number(row.values[i]) / row.peak : 20
    const left = x(Math.max(start, t))
    if (!path) path = "M" + left + " 20"
    if (last !== y) path += "H" + left + "V" + y.toFixed(3)
    last = y
    right = x(Math.min(end, t + row.step))
  }
  return path ? path + "H" + right + "V20Z" : ""
}

export function Tracks({site, report, close}: {
  site?: SiteAnalysis
  report: HeightReport | null
  close: () => void
}) {
  const time = useStore(s => s.tMs)
  const mask = useStore(s => s.criteria.earthMaskDeg)
  const [error, setError] = useState("")
  const series = site?.series
  const start = report?.start ?? series?.t0Ms ?? 0
  const end = report ? start + report.result.generation.length * report.settings.stepMinutes * 60000
    : series ? start + (series.count - 1) * series.stepMs : start
  const rows = useMemo(() => {
    const signals = [...(series ? observerSignals(series, mask) : []), ...(report ? baseSignals(report) : [])]
    return signals.map(row => ({...row, path: seriesPath(row, start, end)}))
  }, [series, report, mask, start, end])
  const inside = time >= start && time < end
  function seek(value: number) {
    setError(inspectRecordedTime(Math.min(end - 1, Math.max(start, value))) ?? "")
  }
  return <section className="track-panel" aria-label="Study tracks">
    <div className="track-title">
      <strong>{site?.pin.label ?? "Study tracks"}</strong>
      <time>{utc(time)} UTC</time>
      <button onClick={close} aria-label="Close tracks">×</button>
    </div>
    {!rows.length ? <p>Choose an observer or evaluate a base to see its history.</p> : <>
      <div className="track-axis"><span>{axisTime(start)}</span><span>{axisTime(end)} UTC</span></div>
      {rows.map(row => <div className="track-row" key={row.name}>
        <span>{row.name}</span>
        <div className="track-data">
          <svg viewBox="0 0 1000 20" preserveAspectRatio="none" aria-hidden="true">
            <path d={row.path} fill={row.color}/>
          </svg>
          {inside && <i style={{left:(time-start)/(end-start)*100+"%"}}/>}
          <input type="range" aria-label={row.name + " time"} aria-valuetext={inside ? utc(time)+" UTC" : "Outside track period"}
            min={0} max={Math.max(0,(end-start)/60000-1)} step={1}
            value={Math.max(0,Math.min((end-start)/60000-1,Math.floor((time-start)/60000)))}
            onChange={event=>seek(start + Number(event.target.value)*60000)}/>
        </div>
        <output>{inside ? valueAt(row, time) : "—"}</output>
      </div>)}
      <div className="track-foot">
        {site && <span>Disc visibility · {series!.stepMs/60000} min · Earth centre mask {mask}°</span>}
        {report ? <span>Base · {report.settings.stepMinutes} min · battery at interval end</span>
          : <span>Evaluate a base to add power and contact.</span>}
        {!inside && <button onClick={()=>seek(start)}>Go to start</button>}
      </div>
    </>}
    {error && <p role="alert">{error}</p>}
  </section>
}
