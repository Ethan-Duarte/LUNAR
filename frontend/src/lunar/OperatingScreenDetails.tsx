import type {ComparableReport} from './BaseComparison';
import {readiness} from './readinessModel';

/** Account for overlapping selected-screen failures within an exclusive interval. */
export function summarizeOperatingScreens(report: ComparableReport, start: number, end: number, requireContact: boolean) {
  const {result, settings} = report;
  const {unmetKW, socKWh} = result.power;
  const n = unmetKW.length;
  const earthSelected = requireContact || settings.requireEarth;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= end || end > n ||
      socKWh.length !== n + 1 || !Array.from(unmetKW).every(Number.isFinite) ||
      !Array.from(socKWh).every(Number.isFinite) || typeof result.electricalConnected !== 'boolean' ||
      (earthSelected && (result.contact.length !== n || !Array.from(result.contact).every(value => typeof value === 'boolean'))) ||
      (settings.requireDsn && (result.dsnContact?.length !== n || !Array.from(result.dsnContact).every(value => typeof value === 'boolean')))) {
    return {status: 'unavailable' as const};
  }
  const states = readiness(result, settings);
  const screens = [
    {label: 'Demand supplied', selected: true, pass: states.supplied},
    {label: 'Battery reserve', selected: true, pass: states.storage},
    {label: 'Electrical network', selected: true, pass: Array<boolean>(n).fill(result.electricalConnected)},
    {label: settings.rfEnabled ? 'Earth contact including RF screen' : 'Modeled Earth contact', selected: earthSelected, pass: states.contact},
    {label: settings.rfEnabled ? 'DSN contact including RF screen' : 'Modeled DSN contact', selected: !!settings.requireDsn, pass: result.dsnContact ?? []},
  ];
  let readyCount = 0;
  for (let i = start; i < end; i++) {
    if (screens.every(screen => !screen.selected || screen.pass[i])) readyCount++;
  }
  return {
    status: 'computed' as const,
    durationMinutes: (end - start) * settings.stepMinutes,
    readyMinutes: readyCount * settings.stepMinutes,
    rows: screens.map(screen => ({label: screen.label, selected: screen.selected,
      failedMinutes: screen.selected
        ? screen.pass.slice(start, end).filter(pass => !pass).length * settings.stepMinutes : null})),
  };
}

export function OperatingScreenDetails({baseline, current, start, end, requireContact}: {
  baseline: ComparableReport;
  current: ComparableReport;
  start: number;
  end: number;
  requireContact: boolean;
}) {
  const before = summarizeOperatingScreens(baseline, start, end, requireContact);
  const after = summarizeOperatingScreens(current, start, end, requireContact);
  if (before.status !== 'computed' || after.status !== 'computed') {
    return <p>Selected-screen details need complete recorded power and required contact samples.</p>;
  }
  const minutes = (value: number | null) => value === null ? 'Not selected' : `${value} min`;
  return <details>
    <summary>Explain selected screens</summary>
    <p>Minutes each screen failed within this {before.durationMinutes}-minute interval. Several screens can fail at the same time.</p>
    <table className="v1-table" aria-label="Selected screen failures">
      <thead><tr><th>Screen</th><th>Baseline</th><th>Current</th></tr></thead>
      <tbody>{before.rows.map((row, i) => <tr key={row.label}>
        <th scope="row">{row.label}</th><td>{minutes(row.failedMinutes)}</td><td>{minutes(after.rows[i].failedMinutes)}</td>
      </tr>)}
        <tr><th scope="row">Meets all selected screens</th><td>{before.readyMinutes} min</td><td>{after.readyMinutes} min</td></tr>
      </tbody>
    </table>
    <p>Counts describe the recorded model screens. The contact result combines the evaluated network and any selected RF screen.</p>
  </details>;
}
