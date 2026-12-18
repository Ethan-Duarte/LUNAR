// @vitest-environment happy-dom
import {readFileSync} from 'node:fs';
import {cleanup, render, screen, within} from '@testing-library/react';
import {afterEach, expect, it} from 'vitest';
import {BaseComparison, type ComparableReport} from './BaseComparison';
import {summarizeOperatingScreens} from './OperatingScreenDetails';
afterEach(cleanup);
const fixture = (): ComparableReport => JSON.parse(readFileSync('../development/evidence/run14/alternate-window/report-5min.json', 'utf8'));
function supported() {
  const report = fixture();
  report.settings.requireEarth = false;
  report.settings.requireDsn = false;
  report.result.electricalConnected = true;
  report.result.power.unmetKW.fill(0);
  report.result.power.socKWh.fill(report.settings.batteryKWh);
  report.result.contact.fill(true);
  return report;
}
it('counts simultaneous failures independently and the union once', () => {
  const report = supported();
  report.result.power.unmetKW.fill(1,0,2);
  report.result.power.socKWh.fill(0,2,4);
  report.result.contact.fill(false,2,4);
  const summary = summarizeOperatingScreens(report,0,4,true);
  expect(summary.status).toBe('computed');
  if (summary.status !== 'computed') return;
  expect(summary.durationMinutes).toBe(20);
  expect(summary.readyMinutes).toBe(0);
  expect(summary.rows.map(row => row.failedMinutes)).toEqual([10,10,0,10,null]);
  const optional = summarizeOperatingScreens(report,0,4,false);
  expect(optional.status === 'computed' && optional.readyMinutes).toBe(5);
});
it('uses the existing supply and reserve tolerance at each ending battery state', () => {
  const report = supported(), threshold = report.settings.batteryKWh * report.settings.reserveSoc;
  report.result.power.unmetKW[0] = 1e-6;
  report.result.power.unmetKW[1] = 1e-6 + 1e-9;
  report.result.power.socKWh[1] = threshold;
  report.result.power.socKWh[2] = threshold - 1e-7;
  const summary = summarizeOperatingScreens(report,0,2,false);
  expect(summary.status === 'computed' && summary.readyMinutes).toBe(5);
  expect(summary.status === 'computed' && summary.rows.slice(0,2).map(row => row.failedMinutes)).toEqual([5,5]);
});
it('enforces study contact criteria and records a disconnected electrical network', () => {
  const report = supported();
  report.settings.requireEarth = true;
  report.settings.requireDsn = true;
  report.result.contact[0] = false;
  report.result.dsnContact = Array(report.result.contact.length).fill(true);
  report.result.dsnContact[1] = false;
  report.result.electricalConnected = false;
  const summary = summarizeOperatingScreens(report,0,2,false);
  expect(summary.status === 'computed' && summary.rows.map(row => row.failedMinutes)).toEqual([0,0,10,5,5]);
  expect(summary.status === 'computed' && summary.readyMinutes).toBe(0);
});
it('declines missing required evidence and invalid index ranges', () => {
  const report = supported();
  report.settings.requireDsn = true; delete report.result.dsnContact;
  expect(summarizeOperatingScreens(report,0,2,false).status).toBe('unavailable');
  report.settings.requireDsn = false;
  expect(summarizeOperatingScreens(report,0,0,false).status).toBe('unavailable');
  expect(summarizeOperatingScreens(report,-1,2,false).status).toBe('unavailable');
  delete report.result.power.unmetKW[0];
  expect(summarizeOperatingScreens(report,0,2,false).status).toBe('unavailable');
});
it('reproduces selected-screen accounting on the unchanged retained May study', () => {
  const report = fixture();
  const summary = summarizeOperatingScreens(report,0,report.result.power.unmetKW.length,false);
  expect(summary.status === 'computed' && summary.readyMinutes).toBe(37695);
  expect(summary.status === 'computed' && summary.rows.map(row => row.failedMinutes)).toEqual([2770,5505,0,null,null]);
});
it('renders both designs screen by screen through the normal baseline workflow', () => {
  const baseline = supported(), current = structuredClone(baseline);
  current.result.power.unmetKW.fill(1,0,4);
  render(<BaseComparison baseline={baseline} current={current} onClear={() => {}}/>);
  screen.getByText('Compare task windows').closest('details')!.open = true;
  screen.getByText('Explain selected screens').closest('details')!.open = true;
  const table = screen.getByRole('table',{name:'Selected screen failures'});
  const row = within(table).getByText('Demand supplied').closest('tr')!;
  expect(within(row).getAllByRole('cell').map(cell => cell.textContent)).toEqual(['0 min','20 min']);
  const earthRow = within(table).getByText('Modeled Earth contact').closest('tr')!;
  expect(within(earthRow).getAllByRole('cell').map(cell => cell.textContent)).toEqual(['Not selected','Not selected']);
  expect(screen.getByText(/Several screens can fail at the same time/)).toBeTruthy();
});
