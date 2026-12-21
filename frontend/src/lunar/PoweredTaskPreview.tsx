import {memo, useMemo, useState} from 'react';
import {findNextStart, previewTask, type StartSuggestion, type TaskPreview, type TaskStudy} from './poweredTask';
import './poweredTask.css';

const utc = (ms: number) => new Date(ms).toISOString().replace('T', ' ').replace(/(:00)?\.000Z$/, '') + ' UTC';
const fmt = (v: number) => v > 1e-10 && v < 0.0005 ? '<0.0005' : v.toFixed(3);
const contactText = (rule: TaskPreview['earth'], n: number) => rule.gaps === null
  ? 'unknown' : rule.gaps ? rule.gaps + ' of ' + n + ' intervals missing' : 'continuous in samples';

const ChargeTrace = memo(function ChargeTrace({p, capacity}: {p: TaskPreview; capacity: number}) {
  const n = p.grid.intervalCount;
  const x = (i: number) => i * 300 / n;
  const y = (kWh: number) => 96 - kWh / (capacity || 1) * 90;
  const line = (values: number[]) => values.map((kWh,i) => x(i).toFixed(3) + ',' + y(kWh).toFixed(3)).join(' ');
  const start = x(p.startIndex), width = Math.max(1, x(p.count));
  return <div className="pt-plot">
    <div className="pt-key">
      <span>Baseline</span><span>With task</span><span>Reserve</span><span>Task</span>
    </div>
    <svg role="img" aria-label="Stored energy across the full study. Shading marks the task. Ticks below mark existing power or reserve failures."
      viewBox="0 0 300 105" preserveAspectRatio="none">
      <rect x={Math.min(start,300-width)} y="1" width={width} height="98" fill="var(--lavender)" opacity=".33"/>
      <path d={'M'+start+' 0v99'} stroke="var(--lavender)" strokeWidth="1.3"/>
      <path d={'M'+start+' 8l-4 -8h8Z'} fill="var(--lavender)"/>
      {[6,51,96].map(v => <path key={v} d={'M0 '+v+'h300'} stroke="var(--line)"/>)}
      <path d={'M0 '+y(p.reserveKWh)+'h300'} stroke="var(--subtle)" strokeDasharray="2 3"/>
      <polyline points={line(p.trial.socKWh)} stroke="var(--mint)" strokeWidth="2.3" fill="none"/>
      <polyline points={line(p.baseline.socKWh)} stroke="var(--blue)" strokeWidth="1.6" strokeDasharray="5 3" fill="none"/>
      <path stroke="#dca0ac" strokeWidth="1.5" d={p.baselineFailures.map(i=>'M'+x(i)+' 102H'+x(i+1)).join(' ')}/>
      {p.firstNewBreach !== null && <circle cx={x(p.firstNewBreach)} cy={y(p.trial.socKWh[p.firstNewBreach])} r="3.5" fill="#dca0ac"/>}
    </svg>
    <div className="pt-scale"><span>{utc(p.grid.startMs)}</span><span>{utc(p.grid.endExclusiveMs)}</span></div>
  </div>;
});

function Outcome({p, capacity, onInspect}: {p: TaskPreview; capacity: number; onInspect: (ms: number) => void}) {
  const time = (i: number) => p.grid.startMs + p.grid.stepMs * i;
  const stamp = (i: number) => utc(time(i));
  const rows = [
    ['Task end', p.baseline.socKWh[p.end], p.trial.socKWh[p.end]],
    ['Study low', Math.min(...p.baseline.socKWh), Math.min(...p.trial.socKWh)],
    ['Study end', p.baseline.finalKWh, p.trial.finalKWh],
    ['Unmet load', p.baseline.unmetKWh, p.trial.unmetKWh],
  ] as const;
  const {firstNewBreach: breach, baselineFailures, earth, dsn} = p;
  const contactIssue = (earth.required && earth.gaps !== 0) || (dsn.required && dsn.gaps !== 0);
  return <>
    <p className="v1-note">Ends {stamp(p.end)} exclusive · {fmt(p.extraKWh)} kWh extra on a {fmt(p.loadKW)} kW base load.</p>
    <div aria-live="polite">
      <p className={breach !== null || p.addedUnmetKWh > 1e-8 ? 'pt-alert' : ''}>
        {breach === null ? 'No extra below-reserve states in this study.' :
          'First extra below-reserve state at ' + stamp(breach) + (breach > p.end ? ' · after task.' : '.')}
        {' '}Added unmet demand {fmt(p.addedUnmetKWh)} kWh.
      </p>
      {(p.taskPowerGaps > 0 || p.taskReserveGaps > 0) && <p className="pt-alert">
        During task · {p.taskPowerGaps} intervals with unmet load · {p.taskReserveGaps} below reserve.</p>}
    </div>
    <ChargeTrace p={p} capacity={capacity}/>
    <p className="v1-note">Battery 0–{capacity} kWh · reserve {fmt(p.reserveKWh)} kWh.
      {' '}{baselineFailures.length ? 'Rose ticks mark '+baselineFailures.length+' baseline intervals with unmet load or low reserve, starting '+stamp(baselineFailures[0])+'.' : 'No baseline intervals with unmet load or low reserve.'}
      {breach !== null && ' Dot marks the first new low state.'}</p>
    <table className="v1-table" aria-label="Task energy comparison">
      <thead><tr><th>Energy (kWh)</th><th>Baseline</th><th>With task</th></tr></thead>
      <tbody>{rows.map(([label,a,b]) => <tr key={label}><th scope="row">{label}</th><td>{fmt(a)}</td><td>{fmt(b)}</td></tr>)}</tbody>
    </table>
    <p className={p.recoveryIndex === null ? 'pt-alert' : 'v1-note'}>
      {p.recoveryIndex === null ? 'Truncated follow-up · '+(p.zeroIndex === null
        ? 'no zero-generation interval recorded after the task.' : 'generation has not resumed by study end.')
        : 'After the task, zero solar generation at the bus from '+stamp(p.zeroIndex!)+' until '+stamp(p.recoveryIndex)+'.'}
    </p>
    <p className={contactIssue ? 'pt-alert' : 'v1-note'}>
      Task contact · Earth {earth.required ? 'required' : 'optional'}, {contactText(earth,p.count)}.
      {' '}DSN {dsn.required ? 'required' : 'optional'}, {contactText(dsn,p.count)}.
      {contactIssue && ' Continuous required contact is unconfirmed.'}
    </p>
    <div className="pt-actions">
      <button type="button" onClick={()=>onInspect(time(p.startIndex))}>Inspect task start</button>
      {breach !== null && <button type="button" onClick={()=>onInspect(time(breach-1))}>Inspect interval ending in breach</button>}
    </div>
  </>;
}

function Editor({report,onInspect}: {report: TaskStudy; onInspect: (time: number)=>void}) {
  const [watts,setWatts] = useState('100'), [minutes,setMinutes] = useState('60');
  const [index,setIndex] = useState(0), [earth,setEarth] = useState(false), [dsn,setDsn] = useState(false);
  const {settings: s} = report, step = s.stepMinutes;
  const n = report.result.generation.length;
  const [proposal,setProposal] = useState<{source: ReturnType<typeof previewTask>; result: StartSuggestion}>();
  const task = useMemo(()=>({
    startIndex:index, extraW:watts === '' ? NaN : Number(watts), durationMinutes:Number(minutes),
    requireEarth: earth, requireDsn: dsn,
  }),[index,watts,minutes,earth,dsn]);
  const p = useMemo(()=>previewTask(report,task),[report,task]);
  const suggestion = proposal?.source === p ? proposal.result : undefined;
  if (!report.result.electricalConnected)
    return <p>Connect the habitat and all electrical facilities, then evaluate the base again.</p>;
  const start = utc(report.start + index*step*60_000);
  return <>
    <p className="v1-note">Try one extra load. Replay continues to study end without changing your design or export. Use whole {step}-minute intervals.</p>
    <div className="pt-inputs">
      <label>Extra power (W)<input type="number" min="0" step="any" value={watts} onChange={e=>setWatts(e.currentTarget.value)}/></label>
      <label>Duration (min)<input type="number" min={step} max={step*n} step={step} value={minutes} onChange={e=>setMinutes(e.currentTarget.value)}/></label>
    </div>
    <div>Task start · {start}</div>
    <div className="pt-start">
      <button type="button" aria-label="Earlier by one task interval" disabled={index===0} onClick={()=>setIndex(index-1)}>−</button>
      <input type="range" aria-label="Task start" min="0" max={n-1} step="1" value={index}
        aria-valuetext={start} onChange={e=>setIndex(Number(e.currentTarget.value))}/>
      <button type="button" aria-label="Later by one task interval" disabled={index===n-1} onClick={()=>setIndex(index+1)}>+</button>
    </div>
    <label><input type="checkbox" checked={s.requireEarth||earth} disabled={s.requireEarth}
      onChange={e=>setEarth(e.currentTarget.checked)}/> Require continuous Earth contact</label>
    <label><input type="checkbox" checked={s.requireDsn||dsn} disabled={s.requireDsn}
      onChange={e=>setDsn(e.currentTarget.checked)}/> Require continuous DSN geometry</label>
    {p.status === 'computed' && <div className="pt-next">
      <button type="button" onClick={()=>setProposal({source:p,result:findNextStart(report,task)})}>Find next start</button>
      <p className="v1-note">Checks later starts for task contact and uninterrupted supply above or at reserve through study end. Requires a solar gap and return after the task, with charge back to baseline by study end.</p>
      {suggestion?.status === 'none' && <p role="status">{suggestion.reason}</p>}
      {suggestion?.status === 'found' && <div role="status">
        <p>Next start · {utc(report.start+suggestion.preview.startIndex*step*60_000)}.
          {' '}Charge at completion {fmt(suggestion.preview.trial.socKWh[suggestion.preview.end])} kWh.
          {' '}Lowest from start {fmt(Math.min(...suggestion.preview.trial.socKWh.slice(suggestion.preview.startIndex)))} kWh.
          {p.baselineFailures.length > 0 && ' Earlier baseline failures remain.'}</p>
        <button type="button" onClick={()=>setIndex(suggestion.preview.startIndex)}>Use proposed start</button>
      </div>}
    </div>}
    {p.status === 'computed' ? <Outcome p={p} capacity={s.batteryKWh} onInspect={onInspect}/> :
      <p role="status" className="pt-alert">{p.reason}</p>}
    <p className="v1-note">Task rules check each sampled interval. Study contact requirements stay active. Gaps do not interrupt demand. DSN geometry does not guarantee service. Zero solar generation at the bus can have several causes, including terrain shadow and eclipse.</p>
  </>;
}

export function PoweredTaskPreview(props: {report: TaskStudy; onInspect: (time: number)=>void}) {
  const [visited,setVisited] = useState(false);
  return <details className="v1-detail powered-task" onToggle={e=>{if(e.currentTarget.open) setVisited(true)}}>
    <summary>Preview a powered task</summary>
    {visited && <Editor {...props}/>}
  </details>;
}
