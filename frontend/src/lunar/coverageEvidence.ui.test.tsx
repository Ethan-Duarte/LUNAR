// @vitest-environment happy-dom
import {it,expect,afterEach} from 'vitest';
import {render,screen,cleanup} from '@testing-library/react';
import {readFileSync} from 'node:fs';
import {CoverageEvidence,coverageSummary} from './CoverageEvidence';
import {ephemerisCoverage} from './ephemerisCoverage';
const real=()=>JSON.parse(readFileSync('../development/evidence/run21/browser-worker-report.json','utf8'));
afterEach(cleanup);
it('shows actual evaluated worker dates collapsed, read-only and without changing its export',()=>{
 const report=real(),before=JSON.stringify(report);const {container}=render(<CoverageEvidence report={report}/>);
 expect(container.querySelector('details')!.open).toBe(false);
 expect(screen.getByText('2024-01-01 00:00:00 UTC')).toBeTruthy();expect(screen.getByText('2035-11-01 00:00:00 UTC')).toBeTruthy();
 expect(screen.getByText('105,193 records, 3600 seconds apart')).toBeTruthy();expect(screen.getByText(/3 days after table start; 61 days before table end/)).toBeTruthy();
 expect(screen.getByText(/do not verify the original SPICE kernels/)).toBeTruthy();expect(container.querySelector('button')).toBeNull();expect(JSON.stringify(report)).toBe(before);
});
it('keeps legacy, missing and explicitly unavailable receipts unknown with no live fallback',()=>{
 for(const report of [null,{}, {...real(),ephemerisCoverage:undefined}, {ephemerisCoverage:{schema:'legacy'}}, {ephemerisCoverage:ephemerisCoverage(null)}]){
  const v=render(<CoverageEvidence report={report}/>);expect(screen.getByText(/Coverage unavailable:/)).toBeTruthy();expect(v.container.querySelector('time')).toBeNull();v.unmount();
 }
});
it('rejects conflicting declarations and dates without crashing or showing stale coverage',()=>{
 const changes=[(r:any)=>r.rawTable.startUtc='wrong',(r:any)=>r.viewerClock.interval.endMs++, (r:any)=>r.metadata.sampleCount++, (r:any)=>r.metadata.stepSeconds=Infinity,(r:any)=>r.rawTable.endMs=NaN,(r:any)=>r.viewerMarginsMs.beforeRawEnd=-1,(r:any)=>r.viewerClock.status='empty',(r:any)=>r.viewerClock.interval.endpoints='exclusive'];
 for(const change of changes){const report=real();change(report.ephemerisCoverage);expect(coverageSummary(report).status).toBe('unavailable');}
});
it('distinguishes an empty viewer interval from valid raw table dates',()=>{
 const report={ephemerisCoverage:ephemerisCoverage({t0Ms:0,stepS:3600,count:2})};render(<CoverageEvidence report={report}/>);
 expect(screen.getByText('Empty under the recorded viewer margins.')).toBeTruthy();expect(screen.getByText('1970-01-01 01:00:00 UTC')).toBeTruthy();
});
it('honours the recorded margin policy instead of recomputing from current viewer defaults',()=>{
 const report=real(),r=report.ephemerisCoverage;r.viewerMarginsMs.afterRawStart=86400000;r.viewerClock.interval.startMs=r.rawTable.startMs+86400000;r.viewerClock.interval.startUtc=new Date(r.viewerClock.interval.startMs).toISOString();
 render(<CoverageEvidence report={report}/>);expect(screen.getByText('2024-01-02 00:00:00 UTC')).toBeTruthy();expect(screen.getByText(/1 day after table start/)).toBeTruthy();
});
it('replaces old coverage when the evaluated report is replaced',()=>{
 const v=render(<CoverageEvidence report={real()}/>);v.rerender(<CoverageEvidence report={{}}/>);expect(v.container.querySelector('time')).toBeNull();expect(screen.getByText(/Coverage unavailable:/)).toBeTruthy();
});
