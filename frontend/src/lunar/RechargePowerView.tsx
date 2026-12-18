import {useEffect,useMemo,useState} from 'react';
import {GenerationChart} from './GenerationChart';
import {RechargeEvidence} from './RechargeEvidence';
import {PowerChart,type PowerChartReport,type EpisodeHighlight} from './PowerChart';
import {EpisodeBudgetEvidence} from './EpisodeBudgetEvidence';
import {rechargeEpisodeBudget} from './rechargeEpisodeBudget';
import {episodeBudgetReceipt} from './episodeBudgetReceipt';
import {exportFile} from './science';
import {rechargeReport} from './rechargeReport';
export function RechargePowerView({report,onInspect,advanced=false}:{report:PowerChartReport;onInspect?:(time:number)=>void;advanced?:boolean}){
 const evidence=useMemo(()=>rechargeReport(report),[report]);
 const [selection,setSelection]=useState<{report:PowerChartReport;index:number}|null>(null);
 useEffect(()=>setSelection(null),[report]);
 const compatible=evidence&&evidence.status!=='unavailable'&&evidence.diagnostic.status==='computed'&&report.result.generation.length===evidence.study.intervalCount;
 const index=selection?.report===report?selection.index:null;
 const budget=useMemo(()=>index===null?null:rechargeEpisodeBudget(report,index),[report,index]);
 let highlight:EpisodeHighlight|undefined;
 if(compatible&&index!==null){const episode=evidence.diagnostic.episodes[index];if(episode)highlight={index,...episode,startUtc:new Date(evidence.study.startMs+episode.startStateIndex*evidence.study.stepMs).toISOString(),endUtc:new Date(evidence.study.startMs+episode.endStateIndex*evidence.study.stepMs).toISOString()};}
 return <>
  <RechargeEvidence report={report} onInspect={onInspect} onSelectEpisode={compatible?i=>setSelection({report,index:i}):undefined} selectedEpisode={highlight?.index??null}/>
  {highlight&&<button onClick={()=>setSelection(null)}>Clear recharge highlight</button>}
  <PowerChart report={report} highlight={highlight}/>
  <GenerationChart report={report} highlight={highlight}/>
  {highlight&&budget&&<>
   <EpisodeBudgetEvidence budget={budget} episodeIndex={highlight.index} advanced={advanced}/>
   <button onClick={()=>exportFile(`lunar-episode-${highlight.index+1}-accounting.json`,JSON.stringify(episodeBudgetReceipt(report,highlight.index),null,2))}>Download selected episode accounting ↓</button>
   <p className="v1-note">Unrounded accounting and recorded study declarations; not a full replay bundle.</p>
  </>}
  {evidence&&evidence.status!=='unavailable'&&evidence.diagnostic.status==='computed'&&!compatible&&<p>Recharge highlight unavailable: chart intervals conflict with the recorded study grid.</p>}
 </>;
}
