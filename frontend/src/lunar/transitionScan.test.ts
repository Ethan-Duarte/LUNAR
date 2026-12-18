import {it,expect} from 'vitest';
import {scanTransitions} from './transitionScan';
it('scans the same exact window with a phase-shifted interior grid',()=>{
 const seen:number[]=[];const r=scanTransitions(t=>{seen.push(t);return false},{startMs:0,endMs:10,stepMs:5,phaseMs:2,toleranceMs:.1});
 expect(seen).toEqual([0,2,7,10]);expect(r.brackets).toEqual([]);expect(r.initial).toBe(false);expect(r.final).toBe(false);expect(r.completeness).toBe('not-established');
});
it('narrows actual predicate transitions and preserves endpoint polarity',()=>{
 const r=scanTransitions(t=>t>=4.2&&t<6.2,{startMs:0,endMs:10,stepMs:1,toleranceMs:.001});
 expect(r.brackets).toHaveLength(2);
 for(const [i,t] of [4.2,6.2].entries()){
  const b=r.brackets[i];expect(b.leftMs).toBeLessThanOrEqual(t);expect(b.rightMs).toBeGreaterThanOrEqual(t);expect(b.rightMs-b.leftMs).toBeLessThanOrEqual(.001);expect(b.before).toBe(i===1);expect(b.after).toBe(i===0);
 }
});
it('explicitly demonstrates a missed event despite a tight refinement tolerance',()=>{
 const predicate=(t:number)=>t>=4.2&&t<6.2;
 const r=scanTransitions(predicate,{startMs:0,endMs:10,stepMs:4,toleranceMs:.000001});
 expect(r.brackets).toEqual([]);expect(r.completeness).toBe('not-established');
 expect(scanTransitions(predicate,{startMs:0,endMs:10,stepMs:1,toleranceMs:.1}).brackets).toHaveLength(2);
});
it('handles an exact scan endpoint transition and a shortened last interval',()=>{
 const r=scanTransitions(t=>t>=5,{startMs:0,endMs:11,stepMs:5,toleranceMs:.1});
 expect(r.brackets).toHaveLength(1);expect(r.brackets[0].rightMs).toBe(5);expect(r.final).toBe(true);expect(r.scanIntervals).toBe(3);
});
it('rejects invalid configuration, nonboolean predicates, failed evaluations and exhausted budgets',()=>{
 const o={startMs:0,endMs:10,stepMs:1,toleranceMs:.1};
 for(const bad of [{stepMs:0},{phaseMs:1},{toleranceMs:NaN},{endMs:0},{maxEvaluations:1}])expect(()=>scanTransitions(()=>true,{...o,...bad})).toThrow();
 expect(()=>scanTransitions(()=>undefined as unknown as boolean,o)).toThrow(/boolean/);
 expect(()=>scanTransitions(()=>{throw Error('missing sky')},o)).toThrow('missing sky');
 expect(()=>scanTransitions(()=>false,{...o,maxEvaluations:2})).toThrow(/budget/);
});
it('fails rather than hanging when floating-point time cannot advance',()=>{
 expect(()=>scanTransitions(()=>false,{startMs:1e16,endMs:1e16+10,stepMs:.1,toleranceMs:.01})).toThrow(/precision/);
});
