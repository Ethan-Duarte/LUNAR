// @vitest-environment happy-dom
import {it,expect,afterEach,vi} from 'vitest';
import {cleanup,render,screen,fireEvent} from '@testing-library/react';
import {readFileSync} from 'node:fs';
import {SkylineInspector} from './SkylineInspector';
const load=()=>JSON.parse(readFileSync('../development/evidence/run42/partial-worker-report.json','utf8'));
afterEach(cleanup);
it('scrubs actual partial-disc geometry and emits exact recorded UTC and selected array',()=>{
 const r=load(),before=JSON.stringify(r),onInspect=vi.fn();render(<SkylineInspector report={r} id="solar" onInspect={onInspect}/>);
 fireEvent.change(screen.getByLabelText('Recorded Sun sample'),{target:{value:'64'}});
 expect(screen.getByText(/2027-05-14T10:40:00.000Z/)).toBeTruthy();expect(screen.getByText(new RegExp('Terrain-visible solar disc: '+(r.profiles[1].terrainSun[64]*100).toFixed(2)+'%'))).toBeTruthy();
 expect(screen.getByRole('img').getAttribute('aria-label')).toContain('azimuth and elevation');
 fireEvent.click(screen.getByText('View this recorded time at array'));expect(onInspect).toHaveBeenCalledWith(r.start+64*600000,'solar');expect(JSON.stringify(r)).toBe(before);
});
it('resets sample to first on array or report change and keeps jump disabled without callback',()=>{
 const r=load(),{rerender}=render(<SkylineInspector report={r} id="solar"/>);fireEvent.change(screen.getByLabelText('Recorded Sun sample'),{target:{value:'100'}});
 expect((screen.getByText('View this recorded time at array') as HTMLButtonElement).disabled).toBe(true);
 r.facilities[0].role='power';rerender(<SkylineInspector report={r} id="hab"/>);expect((screen.getByLabelText('Recorded Sun sample') as HTMLInputElement).value).toBe('0');
 rerender(<SkylineInspector report={load()} id="solar"/>);expect((screen.getByLabelText('Recorded Sun sample') as HTMLInputElement).value).toBe('0');
});
it('explains legacy/mismatched records and blocks replay/record fraction disagreement',()=>{
 const r=load(),{rerender}=render(<SkylineInspector report={r} id="missing"/>);expect(screen.getByText(/reevaluate this array/)).toBeTruthy();expect(screen.queryByRole('slider')).toBeNull();
 r.profiles[1].terrainSun[0]=1;rerender(<SkylineInspector report={r} id="solar" onInspect={vi.fn()}/>);expect(screen.getByRole('alert').textContent).toContain('differs');expect((screen.getByText('View this recorded time at array') as HTMLButtonElement).disabled).toBe(true);
});
it('wraps the azimuth seam without corrupt SVG values and bounds near-zenith drawing work',()=>{
 const r=load();r.profiles[1].skylineEvidence.sunAzimuthDeg[0]=0;
 const {container,rerender}=render(<SkylineInspector report={r} id="solar"/>);expect(screen.getByText('-1.00°')).toBeTruthy();expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
 const high=load();high.profiles[1].skylineEvidence.sunElevationDeg[0]=90;rerender(<SkylineInspector report={high} id="solar"/>);expect(screen.getByText(/near-zenith/)).toBeTruthy();expect(screen.getByRole('slider')).toBeTruthy();
});
