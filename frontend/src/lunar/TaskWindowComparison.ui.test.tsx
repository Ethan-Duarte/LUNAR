// @vitest-environment happy-dom
import {readFileSync} from 'node:fs';
import {cleanup, fireEvent, render, screen, within} from '@testing-library/react';
import {afterEach, expect, it} from 'vitest';
import {BaseComparison, type ComparableReport} from './BaseComparison';

const fixture = (): ComparableReport => JSON.parse(readFileSync(
  '../development/evidence/run14/alternate-window/report-5min.json', 'utf8',
));
afterEach(cleanup);

it('compares two layouts on the retained May study grid with known outages', () => {
  const baseline = fixture();
  const current = structuredClone(baseline);
  for (const [report, spans] of [[baseline, [[0, 12], [20, 27]]], [current, [[0, 18], [20, 32]]]] as const) {
    report.result.electricalConnected = true;
    report.result.power.socKWh.fill(report.settings.batteryKWh);
    report.result.power.unmetKW.fill(1);
    report.result.contact.fill(false);
    for (const [start, end] of spans) {
      report.result.power.unmetKW.fill(0, start, end);
      report.result.contact.fill(true, start, end - 1);
    }
  }
  current.settings.batteryKWh *= 2;
  current.result.power.socKWh.fill(current.settings.batteryKWh);
  render(<BaseComparison baseline={baseline} current={current} onClear={() => {}}/>);
  const panel = screen.getByText('Compare task windows').closest('details')!;
  panel.open = true;
  const cells = (label: string) => within(within(panel).getByText(label).closest('tr')!)
    .getAllByRole('cell').map(cell => cell.textContent);
  expect(cells('Longest observed window')).toEqual(['60 min', '90 min']);
  expect(cells('Windows that fit the task')).toEqual(['1', '2']);
  fireEvent.click(within(panel).getByLabelText('Require Earth contact in both designs'));
  expect(cells('Windows that fit the task')).toEqual(['0', '1']);
  fireEvent.change(within(panel).getByLabelText(/Comparison task duration/), {target: {value: '85'}});
  expect(cells('Windows that fit the task')).toEqual(['0', '1']);
});

it('shows a reason for different cadence or incomplete recorded evidence', () => {
  const baseline = fixture();
  const current = structuredClone(baseline);
  current.settings.stepMinutes = 10;
  const view = render(<BaseComparison baseline={baseline} current={current} onClear={() => {}}/>);
  expect(screen.getByText(/Task window comparison requires.*stepMinutes/)).toBeTruthy();
  current.settings.stepMinutes = baseline.settings.stepMinutes;
  delete current.timeGrid;
  view.rerender(<BaseComparison baseline={baseline} current={current} onClear={() => {}}/>);
  expect(screen.getByText(/Task window comparison needs a complete recorded time grid/)).toBeTruthy();
  expect(screen.queryByText('Compare task windows')).toBeNull();
});

it('reproduces the same task metrics for two copies of the saved May evaluation', () => {
  const baseline = fixture();
  render(<BaseComparison baseline={baseline} current={structuredClone(baseline)} onClear={() => {}}/>);
  const panel = screen.getByText('Compare task windows').closest('details')!;
  panel.open = true;
  const cells = (label: string) => within(within(panel).getByText(label).closest('tr')!)
    .getAllByRole('cell').map(cell => cell.textContent);
  expect(cells('Longest observed window')).toEqual(['32590 min', '32590 min']);
  expect(cells('Windows that fit the task')).toEqual(['2', '2']);
});
