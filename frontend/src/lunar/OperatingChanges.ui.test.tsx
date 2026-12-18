// @vitest-environment happy-dom
import {readFileSync} from 'node:fs';
import {cleanup, fireEvent, render, screen, within} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {OperatingChanges, operatingChanges} from './OperatingChanges';
import {BaseComparison, type ComparableReport} from './BaseComparison';
afterEach(cleanup);
const fixture = (): ComparableReport => JSON.parse(readFileSync('../development/evidence/run14/alternate-window/report-5min.json', 'utf8'));

it('resolves an analytical overlap into exact half-open intervals', () => {
  const data = operatingChanges([true,true,true,false,false,false], [false,true,true,true,true,false]);
  expect(data.runs).toEqual([
    {start:0,end:1,kind:'lost'}, {start:1,end:3,kind:'shared'},
    {start:3,end:5,kind:'gained'}, {start:5,end:6,kind:'neither'},
  ]);
  expect(data.counts).toEqual({gained:2,lost:1,shared:2,neither:1});
});
it('conserves all intervals and reverses gains and losses on swap', () => {
  const a = Array.from({length:17280}, (_, i) => i % 19 < 10);
  const b = Array.from({length:17280}, (_, i) => i % 23 < 8);
  const forward = operatingChanges(a,b), reverse = operatingChanges(b,a);
  expect(forward.counts.gained).toBe(reverse.counts.lost);
  expect(forward.counts.lost).toBe(reverse.counts.gained);
  expect(Object.values(forward.counts).reduce((sum,value) => sum+value, 0)).toBe(a.length);
  expect(forward.counts.gained-forward.counts.lost).toBe(b.filter(Boolean).length-a.filter(Boolean).length);
  const oneLoss = a.slice(); oneLoss[0] = !a[0];
  expect(operatingChanges(a,oneLoss).runs[0]).toEqual({start:0,end:1,kind:'lost'});
  expect(() => operatingChanges(Array(2),[true,true])).toThrow(/complete masks/);
});
it('pages exact changes and sends the selected UTC to inspection', () => {
  const start = Date.parse('2026-05-01T00:00:00Z'), inspect = vi.fn();
  render(<OperatingChanges baseline={Array<boolean>(20).fill(false)} current={Array.from({length:20}, (_, i) => i%2===0)} start={start} stepMinutes={5} onInspect={inspect}/>);
  expect(screen.getAllByRole('listitem')).toHaveLength(8);
  fireEvent.click(screen.getByRole('button',{name:'Later changes'}));
  expect(screen.getAllByRole('listitem')).toHaveLength(2);
  fireEvent.click(screen.getAllByRole('button',{name:'Inspect change start'})[0]);
  expect(inspect).toHaveBeenCalledWith(start+80*60000);
  fireEvent.change(screen.getByLabelText('Show operating changes'),{target:{value:'lost'}});
  expect(screen.getByText('No lost sampled intervals.')).toBeTruthy();
});
it('reproduces identical-layout accounting on the retained May study', () => {
  const baseline = fixture();
  render(<BaseComparison baseline={baseline} current={structuredClone(baseline)} onClear={() => {}}/>);
  const panel = screen.getByRole('region',{name:'Operating time changes'});
  expect(within(panel).getByText('Usable in both').nextElementSibling?.textContent).toBe('37695 min');
  expect(within(panel).getByText('Unavailable in both').nextElementSibling?.textContent).toBe('5505 min');
  expect(within(panel).getByText('No gained or lost sampled intervals.')).toBeTruthy();
});
it('uses contact filtering in both designs and forwards inspection through BaseComparison', () => {
  const baseline = fixture(), current = structuredClone(baseline), inspect = vi.fn();
  for (const report of [baseline,current]) {
    report.result.electricalConnected = true;
    report.result.power.socKWh.fill(report.settings.batteryKWh);
    report.result.power.unmetKW.fill(1); report.result.contact.fill(false);
  }
  baseline.result.power.unmetKW.fill(0,0,12);
  current.result.power.unmetKW.fill(0,6,18); current.result.contact.fill(true,6,12);
  render(<BaseComparison baseline={baseline} current={current} onClear={() => {}} onInspect={inspect}/>);
  const panel = screen.getByRole('region',{name:'Operating time changes'});
  expect(within(panel).getByText('Gained in current').nextElementSibling?.textContent).toBe('30 min');
  expect(within(panel).getByText('Lost from baseline').nextElementSibling?.textContent).toBe('30 min');
  fireEvent.click(within(panel).getAllByRole('button',{name:'Inspect change start'})[1]);
  expect(inspect).toHaveBeenCalledWith(baseline.start+60*60000);
  fireEvent.click(screen.getByLabelText('Require Earth contact in both designs'));
  expect(within(panel).getByText('Lost from baseline').nextElementSibling?.textContent).toBe('0 min');
});
it('declines comparison when a recorded power trace has a missing element', () => {
  const baseline = fixture(), current = structuredClone(baseline);
  delete current.result.power.unmetKW[10];
  render(<BaseComparison baseline={baseline} current={current} onClear={() => {}}/>);
  expect(screen.queryByRole('region',{name:'Operating time changes'})).toBeNull();
  expect(screen.getByText(/needs a complete recorded time grid/)).toBeTruthy();
});
