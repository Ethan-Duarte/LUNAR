import {useState} from 'react';
import type {ComparableReport} from './BaseComparison';
import {readiness} from './readinessModel';
import {studyTimeGrid} from './studyTime';
import {taskWindowRuns} from './taskWindowModel';
import {OperatingChanges} from './OperatingChanges';

function windowSamples(report: ComparableReport, requireContact: boolean): boolean[] | null {
  let grid: ReturnType<typeof studyTimeGrid>;
  try {
    grid = studyTimeGrid(report.start, report.settings.days, report.settings.stepMinutes);
  } catch {
    return null;
  }
  const recorded = report.timeGrid as Record<string, unknown> | undefined;
  const {power, contact, dsnContact} = report.result;
  if (!recorded || Object.entries(grid).some(([key, value]) => recorded[key] !== value) ||
      power.unmetKW.length !== grid.intervalCount || power.socKWh.length !== grid.batteryStateCount ||
      !Array.from(power.unmetKW).every(Number.isFinite) || !Array.from(power.socKWh).every(Number.isFinite) ||
      (requireContact && (contact.length !== grid.intervalCount || !Array.from(contact).every(value => typeof value === 'boolean'))) ||
      (report.settings.requireDsn && (dsnContact?.length !== grid.intervalCount || !Array.from(dsnContact).every(value => typeof value === 'boolean')))) {
    return null;
  }
  return readiness(report.result, report.settings).joint
    .map((pass, i) => pass && (!requireContact || contact[i] === true));
}

export function TaskWindowComparison({baseline, current, differences, onInspect}: {
  baseline: ComparableReport;
  current: ComparableReport;
  differences: string[];
  onInspect?: (time: number) => void;
}) {
  const [duration, setDuration] = useState('60');
  const [taskContact, setTaskContact] = useState(false);
  const mismatches = differences.filter(difference => difference !== 'setting: batteryKWh');
  if (mismatches.length) {
    return <p>Task window comparison requires matching study settings. Differing inputs: {mismatches.join(', ')}.</p>;
  }

  const requireContact = baseline.settings.requireEarth || taskContact;
  const before = windowSamples(baseline, requireContact);
  const after = windowSamples(current, requireContact);
  if (!before || !after) {
    return <p>Task window comparison needs a complete recorded time grid and required power and contact samples in both reports.</p>;
  }

  const durations = (mask: boolean[]) => taskWindowRuns(mask, [], false)
    .map(run => (run.end - run.start) * current.settings.stepMinutes);
  const beforeDurations = durations(before);
  const afterDurations = durations(after);
  const minutes = Number(duration);
  const validDuration = Number.isFinite(minutes) && minutes >= 1;
  const longest = (runs: number[]) => runs.reduce((max, run) => Math.max(max, run), 0);
  const count = (runs: number[]) => runs.filter(run => run >= minutes).length;

  return <details className="v1-detail">
    <summary>Compare task windows</summary>
    <p>Compare uninterrupted sampled windows under each design’s evaluated load and reserve. Runs touching a study boundary may continue outside it.</p>
    {baseline.settings.batteryKWh !== current.settings.batteryKWh &&
      <p>Battery capacity: {baseline.settings.batteryKWh} kWh baseline, {current.settings.batteryKWh} kWh current.</p>}
    <label>Comparison task duration (minutes) <input type="number" min="1" step="any" value={duration}
      onChange={event => setDuration(event.currentTarget.value)}/></label>
    {!baseline.settings.requireEarth &&
      <div><label><input type="checkbox" checked={taskContact}
        onChange={event => setTaskContact(event.currentTarget.checked)}/> Require Earth contact in both designs</label></div>}
    {!validDuration && <p role="status">Enter a comparison duration of at least one minute.</p>}
    <table className="v1-table" aria-label="Sampled task window comparison">
      <thead><tr><th>Task metric</th><th>Baseline</th><th>Current</th></tr></thead>
      <tbody>
        <tr><th scope="row">Longest observed window</th><td>{longest(beforeDurations)} min</td><td>{longest(afterDurations)} min</td></tr>
        {validDuration && <tr><th scope="row">Windows that fit the task</th><td>{count(beforeDurations)}</td><td>{count(afterDurations)}</td></tr>}
      </tbody>
    </table>
    <OperatingChanges baseline={before} current={after} start={current.start}
      stepMinutes={current.settings.stepMinutes} onInspect={onInspect}
      screenReports={{baseline, current, requireContact}}/>
  </details>;
}
