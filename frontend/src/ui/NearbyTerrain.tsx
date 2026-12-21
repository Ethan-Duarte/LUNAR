import { RegionalEarth } from './RegionalEarth'
import { useMemo, useState } from "react"
import { computeHorizon } from "../lib/horizon"
import { computeSeries, summariseObservation, type Criteria, type Series } from "../lib/windows"
import type { HeightSource } from "../lib/terrain"
import type { SiteAnalysis } from "./useSiteAnalysis"
import { discPercent } from "./observationFormat"

/** A separate sensitivity run. Never feed this profile into the saved or active study. */
export function nearSeries(geometry: Pick<SiteAnalysis,"horizon"|"ephem"|"hM">,
                           source: HeightSource, grid: Pick<Series,"t0Ms"|"count"|"stepMs">) {
  const {horizon, ephem, hM} = geometry
  const fine = computeHorizon(source,horizon.lat,horizon.lon,{
    observerHeightM:horizon.observerHeightM, azStepDeg:horizon.azStepDeg, refineNear:true,
  })
  const end = grid.t0Ms + (grid.count-1)*grid.stepMs
  return computeSeries(ephem,fine,hM,grid.t0Ms,end,grid.stepMs)
}

export function NearbyTerrain({site,sourceOf,criteria}: {
  site:SiteAnalysis
  sourceOf:(lat:number,lon:number)=>HeightSource
  criteria:Criteria
}) {
  const [open,setOpen] = useState(false)
  const {horizon,ephem,hM,series,summary} = site
  const other = useMemo(()=>open
    ? nearSeries({horizon,ephem,hM},sourceOf(horizon.lat,horizon.lon),series)
    : null,[open,horizon,ephem,hM,sourceOf,series])
  const fine = useMemo(()=>other ? summariseObservation(other,criteria) : null,[other,criteria])
  const rows = fine && [
    ["Sun ≥ limit",summary.sunShare,fine.sunShare],
    ["Full darkness",summary.fullDarkShare,fine.fullDarkShare],
    ["Any Earth",summary.anyEarthShare,fine.anyEarthShare],
    ["Centre ≥ "+criteria.earthMaskDeg+"°",summary.commShare,fine.commShare],
  ] as const
  return <details className="v1-detail" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>Check nearby terrain</summary>
    {rows && <section className="observation-metrics" aria-label="Nearby terrain sensitivity">
      <p>Same map, height and dates. The second pass checks every 2 m along each ray for the first 2 km. Map resolution stays the same.</p>
      <table className="v1-table">
        <thead><tr><th>Time share</th><th>20 m step</th><th>2 m step</th></tr></thead>
        <tbody>{rows.map(([label,standard,dense])=>
          <tr key={label}><th scope="row">{label}</th><td>{discPercent(standard)}</td><td>{discPercent(dense)}</td></tr>)}</tbody>
      </table>
      <p>{rows.some(([,a,b])=>a!==b)
        ? "Sampling changes at least one interval. Small differences may round away."
        : "Both spacings give the same shares here."} The main study and exports keep the 20 m step.</p>
      <RegionalEarth lat={horizon.lat} lon={horizon.lon} height={horizon.observerHeightM} source={sourceOf(horizon.lat,horizon.lon)} />
    </section>}
  </details>
}
