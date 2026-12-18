/** Diagnostic binary scan. Bracket width is timing resolution, not physical accuracy. */
export interface TransitionBracket { leftMs:number; rightMs:number; before:boolean; after:boolean }
export function scanTransitions(evaluate:(timeMs:number)=>boolean, options:{startMs:number;endMs:number;stepMs:number;toleranceMs:number;phaseMs?:number;maxEvaluations?:number}) {
 const {startMs,endMs,stepMs,toleranceMs}=options,phaseMs=options.phaseMs??0,maxEvaluations=options.maxEvaluations??200000;
 if(![startMs,endMs,stepMs,toleranceMs,phaseMs].every(Number.isFinite)||endMs<=startMs||stepMs<=0||toleranceMs<=0||phaseMs<0||phaseMs>=stepMs||!Number.isSafeInteger(maxEvaluations)||maxEvaluations<2)throw Error('Invalid transition scan configuration');
 let evaluations=0;
 const state=(t:number)=>{if(evaluations>=maxEvaluations)throw Error('Transition scan evaluation budget exceeded');evaluations++;const value=evaluate(t);if(typeof value!=='boolean')throw Error('Transition predicate must return a boolean');return value};
 const initial=state(startMs),brackets:TransitionBracket[]=[];
 let left=startMs,before=initial,scanIntervals=0;
 const first=startMs+(phaseMs===0?stepMs:phaseMs);
 for(let index=0;left<endMs;index++){
  const right=Math.min(endMs,first+index*stepMs);
  if(!Number.isFinite(right)||right<=left)throw Error('Transition scan cannot advance at this time precision');
  const after=state(right);scanIntervals++;
  if(before!==after){
   let lo=left,hi=right;
   while(hi-lo>toleranceMs){
    const mid=lo+(hi-lo)/2;if(mid<=lo||mid>=hi)throw Error('Transition refinement cannot meet requested time precision');
    if(state(mid)===before)lo=mid;else hi=mid;
   }
   brackets.push({leftMs:lo,rightMs:hi,before,after});
  }
  left=right;before=after;
 }
 return {schema:'lunar-transition-scan-1',startMs,endMs,stepMs,phaseMs,toleranceMs,initial,final:before,scanIntervals,evaluations,brackets,
  completeness:'not-established' as const,
  limits:'Only opposite sampled endpoint states trigger refinement. Multiple crossings, short events and gaps within a scan interval can be missed. Narrow brackets do not validate the model or input data.'};
}
