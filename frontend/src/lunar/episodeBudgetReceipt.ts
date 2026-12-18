import {rechargeEpisodeBudget} from './rechargeEpisodeBudget';
import {studyEvidence} from './studyEvidence';
/** Detached evaluated-report summary. No live-store reads or implied replay completeness. */
export function episodeBudgetReceipt(report:unknown,episodeIndex:number){
 return {
  schema:'lunar-episode-budget-receipt-1',
  scope:'Selected recorded episode accounting summary; not a replay bundle or independent scientific validation',
  selection:{episodeIndex:Number.isSafeInteger(episodeIndex)&&episodeIndex>=0?episodeIndex:null,indexConvention:'zero-based episode index'},
  units:{energy:'kWh',power:'kW',time:'UTC ISO date-time; recorded grid uses UTC Unix milliseconds, not SPICE ET/TDB'},
  budget:rechargeEpisodeBudget(report,episodeIndex),
  studyEvidence:studyEvidence(report),
  limits:[
   'Values retain calculation precision; display rounding is not applied',
   'Recorded declarations are copied, not independently verified; missing fields remain unknown',
   'No generation/SOC/unmet series, terrain bytes, ephemeris bytes or SPICE kernels are embedded; this summary cannot independently reproduce the study',
   'Exact trace replay admission is software consistency under the supported electrical model, not scientific validation, EESD or a battery sizing recommendation',
  ],
 };
}
