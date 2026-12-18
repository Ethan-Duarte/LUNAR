import { useMemo } from "react"
import { hasComm, isSunlit, type Criteria, type ObservationSummary, type Series } from "../lib/windows"
import { runs } from "./useSiteAnalysis"
import { useStore } from "../store"
import { discPercent, sunLimit, duration } from "./observationFormat"
import "./observationMetrics.css"

export function ObservationMetrics({summary: s, criteria, stepMs}: {
  summary: ObservationSummary
  criteria: Criteria
  stepMs: number
}) {
  const limit = sunLimit(criteria.minSunFrac)
  const rows = [
    ["Sun ≥ " + limit, s.sunShare, s.longestSunH, s.longestSunTouchesBoundary],
    ["Sun < " + limit, s.belowThresholdShare, s.longestBelowThresholdH, s.longestBelowThresholdTouchesBoundary],
    ["Full darkness", s.fullDarkShare, s.longestFullDarkH, s.longestFullDarkTouchesBoundary],
    ["Any Earth", s.anyEarthShare, s.longestAnyEarthH, s.longestAnyEarthTouchesBoundary],
    ["Centre ≥ " + criteria.earthMaskDeg + "°", s.commShare, s.longestCommH, s.longestCommTouchesBoundary],
  ] as const
  return <section className="observation-metrics" aria-label="Sampled observation summary">
    <table className="v1-table">
      <thead><tr><th>Condition</th><th>Time share</th><th>Longest run</th></tr></thead>
      <tbody>{rows.map(([label, share, longest, boundary]) => <tr key={label}>
        <th scope="row">{label}</th><td>{discPercent(share)}</td>
        <td>{duration(longest, boundary)}</td>
      </tr>)}</tbody>
    </table>
    <p>Mean visible solar disc <strong>{discPercent(s.meanVisibleDiscFraction)}</strong>
      {" · "}{s.durationH / 24} days at {stepMs / 60000} min</p>
    <p>Full darkness requires zero visible Sun. A partly visible disc can fall below the threshold.</p>
    <p>Any Earth counts even a sliver. The centre must clear the selected margin. Neither guarantees radio contact.</p>
    {rows.some(row => row[3]) && <p>* A longest run touches a study boundary and may extend beyond it.</p>}
  </section>
}

export function Availability({series, criteria, intervalCount}: {
  series: Series
  criteria: Criteria
  intervalCount: number
}) {
  const bands = useMemo(() => [
    {body: "Sun", color: "#b5acd6", spans: runs(intervalCount, i => isSunlit(series, i, criteria))},
    {body: "Centre", color: "#91b9dc", spans: runs(intervalCount, i => hasComm(series, i, criteria))},
  ], [series, criteria, intervalCount])
  const period = intervalCount * series.stepMs
  return <div className="v1-bands">
    {bands.map(({body, color, spans}) => <div key={body}>
      <small>{body}</small>
      <svg viewBox={`0 0 ${intervalCount} 14`} preserveAspectRatio="none" role="img"
        aria-label={`${body} availability over ${period / 86400000} days`}
        onClick={e => {
          const r = e.currentTarget.getBoundingClientRect()
          if (!(r.width > 0)) return
          const position = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))
          useStore.getState().setPlaying(false)
          useStore.getState().setTime(series.t0Ms + position * period)
        }}>
        <rect width={intervalCount} height="14" fill="#091219"/>
        {spans.map(([start, end]) => <rect key={start} x={start} width={end - start} height="14" fill={color}/>)}
      </svg>
    </div>)}
    <small>Bands mark time meeting each threshold. Click to move the viewing clock without changing study dates.</small>
  </div>
}
