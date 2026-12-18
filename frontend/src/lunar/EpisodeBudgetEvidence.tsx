import type {rechargeEpisodeBudget} from './rechargeEpisodeBudget';
import './episodeBudgetEvidence.css';
type Budget=ReturnType<typeof rechargeEpisodeBudget>;
export const budgetEnergy=(value:number)=>`${value!==0&&Math.abs(value)<.01?value.toExponential(3):value.toFixed(2)} kWh`;
export function EpisodeBudgetEvidence({budget,episodeIndex,advanced=false}:{budget:Budget;episodeIndex:number;advanced?:boolean}){
 return <section className="episode-budget-evidence" aria-label="Selected episode energy budget">
  <h3>Selected episode energy budget</h3>
  {budget.status==='unavailable'?<p>Episode {episodeIndex+1} budget unavailable: {budget.reason}. The chart highlight remains a recorded span.</p>:<>
   <p>Episode {episodeIndex+1} · {budget.startUtc} → {budget.endUtc}</p>
   <dl><dt>Delivered solar energy</dt><dd>{budgetEnergy(budget.energy.deliveredSolarKWh)}</dd>
    <dt>Modeled demand</dt><dd>{budgetEnergy(budget.energy.demandKWh)}</dd>
    <dt>Unmet demand</dt><dd><strong>{budgetEnergy(budget.energy.unmetKWh)}</strong></dd>
    <dt>Initial → final stored energy</dt><dd>{budgetEnergy(budget.energy.initialStoredKWh)} → {budgetEnergy(budget.energy.finalStoredKWh)}</dd>
    <dt>Storage change</dt><dd>{budgetEnergy(budget.energy.storageChangeKWh)}</dd>
   </dl>
   {budget.energy.unmetKWh>0?<p className="v1-alert">This episode contains modeled unmet demand. Ending recharged does not remove an earlier shortfall.</p>:<p>No modeled unmet energy within these intervals. This alone does not establish mission feasibility.</p>}
   <p>{budget.leftCensored?'Start censored: earlier charge history is unknown. ':''}{budget.rightCensored?'End censored: later recharge history is unknown. ':''}Energy covers recorded intervals; storage uses their boundary states.</p>
   {advanced&&<details className="v1-detail"><summary>Episode accounting details</summary>
    <dl><dt>Served demand</dt><dd>{budgetEnergy(budget.energy.servedDemandKWh)}</dd>
     <dt>Solar minus served demand and storage change</dt><dd>{budgetEnergy(budget.energy.solarMinusServedAndStorageKWh)}</dd>
     <dt>Recorded total load</dt><dd>{budget.totalRecordedLoadKW} kW, including facility additions</dd>
    </dl>
    <p>The residual groups loss and curtailment accounting; individual components are not apportioned from report-wide totals. Small signed roundoff values are retained.</p>
    <p>Intervals [{budget.interval.startIndex}, {budget.interval.endExclusiveIndex}); storage states {budget.states.initialIndex} → {budget.states.finalIndex}. Full recorded SOC and unmet-demand arrays replay exactly under the supported model. Displayed energies are rounded.</p>
   </details>}
  </>}
  <p className="v1-note">Shown energies are rounded. Recorded-model accounting, not independent scientific validation, EESD or a battery capacity recommendation.</p>
 </section>;
}
