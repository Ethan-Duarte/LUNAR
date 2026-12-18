export function failureIntervals(values:readonly (number|boolean)[],failed:(v:number|boolean)=>boolean){const rows:{start:number;end:number}[]=[];let begin=-1;for(let i=0;i<=values.length;i++){if(i<values.length&&failed(values[i])){if(begin<0)begin=i}else if(begin>=0){rows.push({start:begin,end:i});begin=-1}}return rows}

/** Maximal contiguous sampled intervals using the evaluated task criteria. */
export function taskWindowRuns(joint: readonly boolean[], contact: readonly boolean[], requireContact: boolean) {
  return failureIntervals(joint.map((pass, i) => pass && (!requireContact || contact[i] === true)), Boolean);
}
