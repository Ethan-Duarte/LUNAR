import {useMemo, useState} from 'react';
import {taskWindowRuns} from './taskWindowModel';

const DISPLAY_LIMIT = 8;

export function TaskWindows({joint, contact, contactRequired, start, stepMinutes, onInspect}: {
  joint: readonly boolean[];
  contact: readonly boolean[];
  contactRequired: boolean;
  start: number;
  stepMinutes: number;
  onInspect: (time: number) => void;
}) {
  const [duration, setDuration] = useState('60');
  const [taskContact, setTaskContact] = useState(false);
  const requireContact = contactRequired || taskContact;
  const minutes = Number(duration);
  const validDuration = Number.isFinite(minutes) && minutes >= 1;
  const step = stepMinutes * 60_000;
  const utc = (index: number) => new Date(start + index * step).toISOString();
  const runs = useMemo(
    () => taskWindowRuns(joint, contact, requireContact),
    [joint, contact, requireContact],
  );
  const fits = validDuration ? runs.filter(run => (run.end - run.start) * stepMinutes >= minutes) : [];

  return <details className="v1-detail">
    <summary>Find task windows</summary>
    <p>Find uninterrupted sampled intervals that meet the study’s joint screen and fit your task. The task uses the evaluated base load.</p>
    <label>Task duration (minutes) <input type="number" min="1" step="any" value={duration}
      onChange={event => setDuration(event.currentTarget.value)}/></label>
    {contactRequired
      ? <p>The study already requires Earth contact.</p>
      : <label style={{display: 'block'}}><input type="checkbox" checked={taskContact}
          onChange={event => setTaskContact(event.currentTarget.checked)}/> Require modeled Earth contact for this task</label>}
    <p className="v1-note">Sampled windows use {stepMinutes}-minute intervals, with an exclusive end. Actual transition times may differ. Inspect uses the viewer’s time range and locates the habitat when present.</p>
    {!validDuration && <p role="status">Enter a task duration of at least one minute.</p>}
    {validDuration && <p role="status">{fits.length === 0
      ? 'No sampled window fits this task.'
      : `${fits.length} eligible ${fits.length === 1 ? 'window' : 'windows'}${fits.length > DISPLAY_LIMIT ? ` (first ${DISPLAY_LIMIT} shown)` : ''}.`}</p>}
    {fits.length > 0 && <ol>{fits.slice(0, DISPLAY_LIMIT).map(run =>
      <li key={run.start}>
        <strong>{(run.end - run.start) * stepMinutes} min</strong>
        <div><time dateTime={utc(run.start)}>{utc(run.start).slice(0, 16).replace('T', ' ')}</time>
          {' to '}<time dateTime={utc(run.end)}>{utc(run.end).slice(0, 16).replace('T', ' ')}</time> UTC</div>
        <button type="button" onClick={() => onInspect(start + run.start * step)}>Inspect window start</button>
      </li>)}</ol>}
  </details>;
}
