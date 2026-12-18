import {useMemo} from 'react';
import {rechargeReport} from './rechargeReport';
import './rechargeEvidence.css';
const hours=(h:number)=>{const m=Math.round(h*60);return `${Math.floor(m/60)} h ${m%60} min`};
const utc=(t:number)=>new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC';
export function RechargeEvidence({report,onInspect,onSelectEpisode,selectedEpisode}:{report:unknown;onInspect?:(time:number)=>void;onSelectEpisode?:(index:number)=>void;selectedEpisode?:number|null}){
 const evidence=useMemo(()=>rechargeReport(report),[report]);
 return <details className="v1-detail recharge-evidence">
  <summary>Storage recharge episodes</summary>
  {onInspect&&<p>Inspect moves the viewing clock and pauses playback when covered. The study period, site and camera stay unchanged. These are recorded sample boundaries, not refined event times.</p>}
  {onSelectEpisode&&<p>Highlight an episode on the battery chart without moving the viewing clock.</p>}
  <p>Periods from leaving recorded full charge to regaining it. Partial recovery stays in the same episode. Recorded boundary spans are not darkness duration or battery endurance.</p>
  {!evidence||evidence.status==='unavailable'?<p>Recharge evidence unavailable. {evidence&&'reason' in evidence?evidence.reason:'No evaluated report.'} Recalculate with compatible recorded metadata.</p>:<>
   <p>Recorded capacity: {evidence.diagnostic.capacityKWh.toFixed(2)} kWh. Unmet demand: {evidence.diagnostic.totalUnmetKWh.toFixed(2)} kWh.</p>
   {evidence.diagnostic.status==='not-applicable'?<p>{evidence.diagnostic.reason}</p>:<>
    <p>{evidence.diagnostic.episodes.length} recorded recharge {evidence.diagnostic.episodes.length===1?'episode':'episodes'}.</p>
    {!evidence.diagnostic.episodes.length&&<p>All recorded boundaries remain within the full-charge tolerance. This alone does not establish mission feasibility.</p>}
    {evidence.diagnostic.episodes.slice(0,12).map((episode,i)=><section key={i} aria-label={`Recharge episode ${i+1}`}>
     <h3>Episode {i+1}</h3>
     {onSelectEpisode&&<button aria-pressed={selectedEpisode===i} onClick={()=>onSelectEpisode(i)}>Highlight episode {i+1} on battery chart</button>}
     <p>Recorded boundaries: {utc(evidence.study.startMs+episode.startStateIndex*evidence.study.stepMs)} → {utc(evidence.study.startMs+episode.endStateIndex*evidence.study.stepMs)}</p>
     {onInspect&&<p><button onClick={()=>onInspect(evidence.study.startMs+episode.startStateIndex*evidence.study.stepMs)} aria-label={`Inspect episode ${i+1} recorded start`}>Inspect recorded start</button>{' '}<button onClick={()=>onInspect(evidence.study.startMs+episode.endStateIndex*evidence.study.stepMs)} aria-label={`Inspect episode ${i+1} recorded end`}>Inspect recorded end</button></p>}
     <p>Observed boundary span: <strong>{hours(episode.observedSpanHours)}</strong></p>
     <p>Minimum stored: {episode.minimumStoredKWh.toFixed(2)} kWh. Capped storage deficit: {episode.maxObservedDeficitKWh.toFixed(2)} kWh.</p>
     <p>Unmet demand: {episode.unmetKWh.toFixed(2)} kWh. {episode.partialRecoverySegmentCount} partial recovery segments.</p>
     <p>{episode.leftCensored?'Start censored: earlier charge history is unknown.':'Starts at a recorded full-charge boundary.'} {episode.rightCensored?'End censored: full recharge was not recorded before the study ended.':'Ends at a recorded full-charge boundary.'}</p>
    </section>)}
    {evidence.diagnostic.episodes.length>12&&<p>First 12 episodes shown; all episodes are included in the complete project export.</p>}
   </>}
   <p className="v1-note">Full-charge tolerance: {evidence.diagnostic.fullToleranceKWh} kWh. Deficit stops at capacity; energy unserved after empty is reported separately. This is a finite recorded trace, not a capacity recommendation or formal EESD result.</p>
  </>}
 </details>;
}
