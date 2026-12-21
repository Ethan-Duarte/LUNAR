// @vitest-environment happy-dom
import {readFileSync} from 'node:fs';
import {afterEach, expect, it, vi} from 'vitest';
import {cleanup, render, fireEvent, screen} from '@testing-library/react';
import {PoweredTaskPreview} from './PoweredTaskPreview';

afterEach(cleanup);
const record = () => JSON.parse(readFileSync('../development/evidence/run14/alternate-window/report-5min.json','utf8'));

async function expand() {
  const panel = screen.getByText('Preview a powered task').closest('details')!;
  panel.open = true;
  fireEvent(panel,new Event('toggle'));
}

it('slides the trial on a real report, rejects bad durations and dispatches only explicit viewer jumps',async()=>{
  const report = record(), onInspect = vi.fn(), before = JSON.stringify(report);
  render(<PoweredTaskPreview report={report} onInspect={onInspect}/>);
  await expand();
  const watts = await screen.findByLabelText('Extra power (W)');
  const duration = screen.getByLabelText('Duration (min)'), slider = screen.getByLabelText('Task start');
  const chart = screen.getByRole('img',{name:/Stored energy/});
  expect(chart.querySelectorAll('polyline')).toHaveLength(2);
  fireEvent.change(watts,{target:{value:'0'}});
  const lines = chart.querySelectorAll('polyline');
  expect(lines[0].getAttribute('points')).toEqual(lines[1].getAttribute('points'));
  fireEvent.change(watts,{target:{value:'50000'}});
  fireEvent.change(duration,{target:{value:'11'}});
  expect(screen.getByText(/positive multiple of 5 minutes/)).toBeTruthy();
  expect(screen.queryByRole('img')).toBeNull();
  fireEvent.change(duration,{target:{value:'240'}});
  fireEvent.change(slider,{target:{value:'8639'}});
  expect(screen.getByText(/earlier start or shorter duration/)).toBeTruthy();
  fireEvent.change(slider,{target:{value:'5'}});
  expect(screen.getByText(/First extra below-reserve state/)).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Require continuous DSN geometry'));
  expect(screen.getByText(/DSN required, unknown/)).toBeTruthy();
  expect(onInspect).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Inspect task start'}));
  expect(onInspect).toHaveBeenCalledWith(report.start + 5*300000);
  expect(JSON.stringify(report)).toBe(before);
});

it('withholds trial controls when the design has no connected generation',async()=>{
  const report = record();
  report.result.electricalConnected = false;
  render(<PoweredTaskPreview report={report} onInspect={vi.fn()}/>);
  await expand();
  expect(await screen.findByText(/Connect the habitat/)).toBeTruthy();
  expect(screen.queryByLabelText('Task start')).toBeNull();
});

it('offers a later start without editing the selection until explicitly adopted',async()=>{
  const report = record(), before = JSON.stringify(report), onInspect = vi.fn();
  render(<PoweredTaskPreview report={report} onInspect={onInspect}/>);
  await expand();
  const find = await screen.findByRole('button',{name:'Find next start'});
  const slider = screen.getByLabelText('Task start') as HTMLInputElement;
  fireEvent.click(find);
  expect(slider.value).toBe('0');
  expect(screen.getByText(/Next start ·/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Extra power (W)'),{target:{value:'300'}});
  expect(screen.queryByText(/Next start ·/)).toBeNull();
  fireEvent.click(find);
  fireEvent.click(screen.getByRole('button',{name:'Use proposed start'}));
  expect(Number(slider.value)).toBeGreaterThan(2122);
  expect(screen.queryByText(/Next start ·/)).toBeNull();
  expect(onInspect).not.toHaveBeenCalled();
  expect(JSON.stringify(report)).toBe(before);
});
