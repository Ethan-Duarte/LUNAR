import {useState} from 'react';
import type {ComparableReport} from './BaseComparison';
import {OperatingScreenDetails} from './OperatingScreenDetails';

type Kind = 'gained' | 'lost' | 'shared' | 'neither';
export function operatingChanges(baseline: readonly boolean[], current: readonly boolean[]) {
  if (!baseline.length || baseline.length !== current.length ||
      !Array.from(baseline).every(value => typeof value === 'boolean') ||
      !Array.from(current).every(value => typeof value === 'boolean')) {
    throw Error('Operating changes require complete masks on the same grid');
  }
  const counts = {gained: 0, lost: 0, shared: 0, neither: 0};
  const runs: {start: number; end: number; kind: Kind}[] = [];
  for (let i = 0; i < baseline.length; i++) {
    const kind: Kind = current[i] ? (baseline[i] ? 'shared' : 'gained') : (baseline[i] ? 'lost' : 'neither');
    counts[kind]++;
    const previous = runs[runs.length - 1];
    if (previous?.kind === kind) previous.end = i + 1;
    else runs.push({start: i, end: i + 1, kind});
  }
  return {counts, runs};
}

const labels = {gained: 'Gained in current', lost: 'Lost from baseline', shared: 'Usable in both', neither: 'Unavailable in both'};
const PAGE_SIZE = 8;
export function OperatingChanges({baseline, current, start, stepMinutes, onInspect, screenReports}: {
  baseline: readonly boolean[];
  current: readonly boolean[];
  start: number;
  stepMinutes: number;
  onInspect?: (time: number) => void;
  screenReports?: {baseline: ComparableReport; current: ComparableReport; requireContact: boolean};
}) {
  const [filter, setFilter] = useState<'all' | 'gained' | 'lost'>('all');
  const [page, setPage] = useState(0);
  const data = operatingChanges(baseline, current);
  const changes = data.runs.filter(run => (run.kind === 'gained' || run.kind === 'lost') &&
    (filter === 'all' || run.kind === filter));
  const lastPage = Math.max(0, Math.ceil(changes.length / PAGE_SIZE) - 1);
  const shownPage = Math.min(page, lastPage);
  const utc = (i: number) => new Date(start + i * stepMinutes * 60000).toISOString();
  return <section aria-label="Operating time changes">
    <h3>When operating time changes</h3>
    <p>Usable time under the selected contact screen and each design’s evaluated load and reserve. Task duration filters the counts above.</p>
    <dl>{(Object.keys(labels) as Kind[]).map(kind => <div key={kind}>
      <dt>{labels[kind]}</dt><dd>{data.counts[kind] * stepMinutes} min</dd>
    </div>)}</dl>
    <label>Show operating changes <select value={filter} onChange={event => {
      setFilter(event.currentTarget.value as typeof filter); setPage(0);
    }}><option value="all">Gained and lost</option><option value="gained">Gained only</option><option value="lost">Lost only</option></select></label>
    <p>UTC intervals use an exclusive end. Sampling can miss shorter transitions.</p>
    {changes.length === 0 ? <p>No {filter === 'all' ? 'gained or lost' : filter} sampled intervals.</p> : <>
      <p>{changes.length} changed intervals. Showing {shownPage * PAGE_SIZE + 1}–{Math.min((shownPage + 1) * PAGE_SIZE, changes.length)}.</p>
      <ol start={shownPage * PAGE_SIZE + 1}>{changes.slice(shownPage * PAGE_SIZE, (shownPage + 1) * PAGE_SIZE).map(run => <li key={run.start}>
        <strong>{labels[run.kind]} · {(run.end - run.start) * stepMinutes} min</strong>
        <div style={{overflowWrap: 'anywhere'}}><time dateTime={utc(run.start)}>{utc(run.start).slice(0, 16).replace('T', ' ')}</time>
          {' to '}<time dateTime={utc(run.end)}>{utc(run.end).slice(0, 16).replace('T', ' ')}</time> UTC</div>
        {(run.start === 0 || run.end === baseline.length) && <div>Touches study boundary.</div>}
        {screenReports && <OperatingScreenDetails baseline={screenReports.baseline} current={screenReports.current}
          requireContact={screenReports.requireContact} start={run.start} end={run.end}/>}
        {onInspect && <button type="button" onClick={() => onInspect(start + run.start * stepMinutes * 60000)}>Inspect change start</button>}
      </li>)}</ol>
      {lastPage > 0 && <div><button type="button" disabled={shownPage === 0} onClick={() => setPage(shownPage - 1)}>Earlier changes</button>
        <button type="button" disabled={shownPage === lastPage} onClick={() => setPage(shownPage + 1)}>Later changes</button></div>}
    </>}
  </section>;
}
