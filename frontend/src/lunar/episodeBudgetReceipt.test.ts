import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {episodeBudgetReceipt} from './episodeBudgetReceipt';
import {rechargeEpisodeBudget} from './rechargeEpisodeBudget';
import {DEFAULT_ENGINEERING,simulatePower} from './engineering';
import {studyTimeGrid} from './studyTime';
import {studyEvidence} from './studyEvidence';
const may=()=>JSON.parse(readFileSync('../development/evidence/run14/alternate-window/report-5min.json','utf8'));
it('exports raw selected May values, explicit units and evaluated context through JSON',()=>{
 const r=may(),before=JSON.stringify(r),receipt=episodeBudgetReceipt(r,0),json=JSON.parse(JSON.stringify(receipt));
 expect(json).toEqual(receipt);expect(json.budget).toEqual(rechargeEpisodeBudget(r,0));expect(json.studyEvidence).toEqual(studyEvidence(r));
 expect(json.budget.energy.unmetKWh).toBe(44.08450349835114);expect(json.budget.energy.unmetKWh).not.toBe(44.08);
 expect(json.budget.interval).toMatchObject({startIndex:0,endExclusiveIndex:2519});expect(json.budget.endUtc).toBe('2027-05-22T17:55:00.000Z');
 expect(json.scope).toContain('not a replay bundle');expect(json.units.energy).toBe('kWh');expect(json.units.time).toContain('not SPICE ET/TDB');
 expect(json).not.toHaveProperty('result');expect(json.limits.join(' ')).toContain('No generation/SOC/unmet series');expect(JSON.stringify(r)).toBe(before);
 if(process.env.LUNAR_EPISODE_RECEIPT_EXPORT)writeFileSync(process.env.LUNAR_EPISODE_RECEIPT_EXPORT,JSON.stringify(json,null,2)+'\n');
});
it('detaches receipt and input in both directions and preserves missing context',()=>{
 const r=may(),a=episodeBudgetReceipt(r,0),b=episodeBudgetReceipt(r,0);
 r.facilities[0].mast=999;r.settings.days=999;r.timeGrid.endExclusiveMs=0;
 expect(a).toEqual(b);a.studyEvidence!.settings!.days=42;a.budget.status==='computed'&&(a.budget.energy.unmetKWh=0);
 expect(b.studyEvidence!.settings!.days).not.toBe(42);expect(b.budget.status==='computed'&&b.budget.energy.unmetKWh).toBe(44.08450349835114);
 expect(b.studyEvidence!.missingFields).toContain('ephemerisCoverage');expect(b.studyEvidence!.ephemerisCoverage).toBeNull();
});
it('retains unavailable reasons rather than inventing an accounting result',()=>{
 const r=may();delete r.result.loadKW;
 const e=episodeBudgetReceipt(r,0);expect(e.budget.status).toBe('unavailable');expect(e.budget).toEqual(rechargeEpisodeBudget(r,0));expect(e.budget).not.toHaveProperty('energy');expect(e.studyEvidence!.settings).toEqual(r.settings);
 r.model='unsupported';expect(episodeBudgetReceipt(r,0).budget.status).toBe('unavailable');
});
it('keeps invalid indices JSON-safe and absent reports unknown',()=>{
 for(const i of [NaN,Infinity,-1,1.5]){const e=episodeBudgetReceipt(null,i);expect(e.selection.episodeIndex).toBeNull();expect(e.budget.status).toBe('unavailable');expect(e.studyEvidence).toBeNull();expect(JSON.parse(JSON.stringify(e))).toEqual(e);}
 const r=may();expect(episodeBudgetReceipt(r,9999).budget.status).toBe('unavailable');
});
it('preserves censored boundaries and exact selected episode identity',()=>{
 const r=may();for(let i=0;i<3;i++){const e=episodeBudgetReceipt(r,i);expect(e.selection.episodeIndex).toBe(i);expect(e.budget).toEqual(rechargeEpisodeBudget(r,i));}
 const start=Date.parse('2027-05-14T00:00:00Z'),settings={...DEFAULT_ENGINEERING,days:1,stepMinutes:60,batteryKWh:2,initialSoc:.5,chargeEfficiency:1,dischargeEfficiency:1},generation=Array(24).fill(1);
 const e=episodeBudgetReceipt({schema:'lunar-engineering-1',model:'1.7-preview',start,settings,timeGrid:studyTimeGrid(start,1,60),result:{generation,loadKW:1,power:simulatePower(generation,1,1,settings)}},0);
 expect(e.budget.status).toBe('computed');expect(e.budget.status==='computed'&&e.budget.leftCensored).toBe(true);expect(e.budget.status==='computed'&&e.budget.rightCensored).toBe(true);
});
