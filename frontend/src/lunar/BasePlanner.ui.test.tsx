// @vitest-environment happy-dom
import { afterEach, it, expect, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import * as science from "./science";
import { BasePlanner } from "./BasePlanner";
import type { SiteAnalysis } from "../ui/useSiteAnalysis";
vi.mock("./dsn",async original=>({...await original<any>(),loadDsn:async()=>{throw Error("DSN unavailable in synthetic UI fixture")}}));
const onLocate = vi.fn(),
  source = {
    terrains: [],
    global: { width: 8, height: 4, h: new Float32Array(32) },
  };
const sourceOf = () => source;
const props = {
  active: { pin: { lat: 0, lon: 0 } } as SiteAnalysis,
  ready: true,
  sourceOf,
  ephem: null,
  windowStart: Date.parse("2026-11-14T00:00:00Z"),
  advanced: true,
  onLocate,
};
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.clearAllMocks();
});
it("lets a user add, rename and edit an array without leaving Base", () => {
  render(<BasePlanner {...props} />);
  fireEvent.change(screen.getByLabelText("New component"), {
    target: { value: "power" },
  });
  fireEvent.click(screen.getByText("Use selected observer"));
  expect(screen.getByLabelText("Array area (m²)")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Name"), {
    target: { value: "East array" },
  });
  expect(screen.getByRole("button", { name: /East array ·/ })).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Array area (m²)"), {
    target: { value: "42" },
  });
  expect(
    (screen.getByLabelText("Array area (m²)") as HTMLInputElement).value,
  ).toBe("42");
  fireEvent.click(screen.getByText("Inspect terrain ↗"));
  expect(onLocate).toHaveBeenCalledWith(0, 0, "East array");
  expect(screen.getByText("Base planner")).toBeTruthy();
});
it("recovers facilities and settings after remount instead of silently dropping the layout", () => {
  const first = render(<BasePlanner {...props} />);
  fireEvent.click(screen.getByText("Use selected observer"));
  fireEvent.change(screen.getByLabelText("Base demand (kW)"), {
    target: { value: "3.5" },
  });
  first.unmount();
  render(<BasePlanner {...props} />);
  expect(screen.getByRole("button", { name: /habitat 1 ·/ })).toBeTruthy();
  expect(
    (screen.getByLabelText("Base demand (kW)") as HTMLInputElement).value,
  ).toBe("3.5");
});
it("removes a facility and preserves complete project export controls", () => {
  render(<BasePlanner {...props} />);
  fireEvent.click(screen.getByText("Use selected observer"));
  fireEvent.click(screen.getByText("Remove"));
  expect(screen.queryByRole("button", { name: /habitat 1 ·/ })).toBeNull();
  expect(screen.getByText("Save complete base project ↓")).toBeTruthy();
});
it("restores saved alternative settings instead of retaining changed demand", () => {
  render(<BasePlanner {...props} />);
  fireEvent.click(screen.getByText("Use selected observer"));
  fireEvent.change(screen.getByLabelText("Base demand (kW)"), {
    target: { value: "2" },
  });
  fireEvent.click(screen.getByText("Keep alternative"));
  fireEvent.change(screen.getByLabelText("Base demand (kW)"), {
    target: { value: "8" },
  });
  fireEvent.click(screen.getByText("Restore complete scenario"));
  expect(
    (screen.getByLabelText("Base demand (kW)") as HTMLInputElement).value,
  ).toBe("2");
});

it("undoes and redoes facility placement without reloading the workspace", () => {
  render(<BasePlanner {...props} />);
  fireEvent.click(screen.getByText("Use selected observer"));
  fireEvent.click(screen.getByText("Undo facility edit"));
  expect(screen.queryByRole("button", { name: /habitat 1 ·/ })).toBeNull();
  fireEvent.click(screen.getByText("Redo"));
  expect(screen.getByRole("button", { name: /habitat 1 ·/ })).toBeTruthy();
});
it('walks through explicit placement and restores the previous draft',()=>{
 render(<BasePlanner {...props}/>);
 fireEvent.click(screen.getByText('Use selected observer'));
 fireEvent.change(screen.getByLabelText('Name'),{target:{value:'My original habitat'}});
 fireEvent.click(screen.getByText('Start guided Base lesson'));
 expect(screen.queryByRole('button',{name:/My original habitat ·/})).toBeNull();
 fireEvent.click(screen.getByText('Next step'));
 expect((screen.getByText('Next step') as HTMLButtonElement).disabled).toBe(true);
 fireEvent.click(screen.getByText('Use selected observer'));
 fireEvent.click(screen.getByText('Next step'));
 expect((screen.getByLabelText('New component') as HTMLSelectElement).value).toBe('power');
 fireEvent.click(screen.getByText('Use selected observer'));
 fireEvent.click(screen.getByText('Next step'));
 expect(screen.getByText('Evaluate and read the answer')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Return to my design'}));
 expect(screen.getByRole('button',{name:/My original habitat ·/})).toBeTruthy();
})
it('inspects by default and adds only once after selecting Add component',()=>{
 render(<BasePlanner {...props}/>);
 const map=screen.getByRole('img',{name:/Measured elevation base map/});
 vi.spyOn(map,'getBoundingClientRect').mockReturnValue({left:0,top:0,width:320,height:320,right:320,bottom:320,x:0,y:0,toJSON:()=>({})});
 fireEvent.click(map,{clientX:160,clientY:160});
 expect(screen.queryByRole('button',{name:/habitat 1 ·/})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Add component',exact:true}));
 fireEvent.click(map,{clientX:160,clientY:160});
 expect(screen.getByRole('button',{name:/habitat 1 ·/})).toBeTruthy();
 fireEvent.click(map,{clientX:180,clientY:180});
 expect(screen.queryByRole('button',{name:/habitat 2 ·/})).toBeNull();
})
it('renders guidance in the viewer host and collapses the explanation',()=>{
 const host=document.createElement('div');document.body.appendChild(host);const view=render(<BasePlanner {...props} guideHost={host}/>);
 fireEvent.click(screen.getByText('Start guided Base lesson'));
 expect(host.querySelector('[aria-label="Guided Base lesson"]')).toBeTruthy();expect(view.container.querySelector('[aria-label="Guided Base lesson"]')).toBeNull();
 fireEvent.click(screen.getByText('Collapse'));expect(screen.queryByText(/We will place a habitat and array/)).toBeNull();
 fireEvent.click(screen.getByText('Expand'));expect(screen.getByText(/We will place a habitat and array/)).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Return to my design'}));expect(host.children.length).toBe(0);host.remove();
})
it('retains an evaluated baseline through a layout edit and compares the next report',async()=>{
 const {act,waitFor}=await import('@testing-library/react');const {DEFAULT_ENGINEERING}=await import('./engineering');
 const report={terrainInputIdentity:{schema:'lunar-runtime-height-source-1',status:'computed',sha256:'a'.repeat(64)},schema:'lunar-base-report',model:'test',start:props.windowStart,settings:{...DEFAULT_ENGINEERING},criteria:{earthMaskDeg:0},facilities:[],profiles:[],links:[],result:{feasible:true,failures:[],electricalConnected:true,disconnectedIds:[],power:{socKWh:[100,99],unmetKW:[0],generatedKWh:10,loadKWh:1,unmetKWh:0,curtailedKWh:0,chargeLossKWh:0,dischargeLossKWh:0,initialKWh:100,finalKWh:99,minSoc:.99,longestShortfallHours:0},requiredBatteryKWh:1,withoutEclipseMinimumBatteryKWh:1,eclipseLostGenerationKWh:0,eclipseExtraUnmetKWh:0,eclipseEvents:[],contact:[true],contactShare:1,longestContactLossHours:0,generation:[1],loadKW:1,totalArrayM2:20,totalLinkKm:0},arrayScale:null,azimuthStepDeg:.5,horizonRadiusKm:300};
 let instance:any;class FakeWorker{onmessage:any;constructor(){instance=this}terminate(){}postMessage(){}}
 vi.stubGlobal('Worker',FakeWorker);
 render(<BasePlanner {...props} ephem={{t0Ms:0,stepS:3600,count:2,data:new Float32Array(16),kernels:[]}}/>);
 fireEvent.click(screen.getByText('Use selected observer'));
 fireEvent.click(screen.getByRole('button',{name:'Evaluate design'}));
 act(()=>instance.onmessage({data:{done:true,report}}));
 expect(screen.getByText('Terrain input evidence')).toBeTruthy();
 expect(screen.getByText('Storage recharge episodes')).toBeTruthy();
 expect(screen.getByText('a'.repeat(64))).toBeTruthy();
 fireEvent.click(screen.getByText('Keep current result as comparison baseline'));
 fireEvent.change(screen.getByLabelText('Name'),{target:{value:'Changed layout'}});
 await waitFor(()=>expect(screen.getByText('Evaluate the changed design to fill the Current column.')).toBeTruthy());
 expect(screen.queryByText('Terrain input evidence')).toBeNull();
 expect(screen.queryByText('Storage recharge episodes')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Evaluate design'}));
 act(()=>instance.onmessage({data:{done:true,report:{...report,result:{...report.result,power:{...report.result.power,generatedKWh:20}}}}}));
 expect(screen.getByText(/Baseline: Runtime fingerprints match/)).toBeTruthy();
 expect(screen.getByText('20.00 kWh')).toBeTruthy();expect(screen.getByText('10.00 kWh')).toBeTruthy();
 const save=vi.spyOn(science,'exportFile').mockImplementation(()=>{});
 fireEvent.click(screen.getByText('Save complete base project ↓'));
 const saved=JSON.parse(String(save.mock.calls.at(-1)![1]));
 expect(saved.studyEvidence.current.study.startMs).toBe(report.start);
 expect(saved.studyEvidence.baseline.runtimeTerrainIdentity.sha256).toBe('a'.repeat(64));
 expect(saved.studyEvidence.current.settings).toEqual(report.settings);
 expect(saved.rechargeEvidence.current.status).toBe('unavailable'); // legacy synthetic report has no time grid
 expect(saved.rechargeEvidence.baseline.status).toBe('unavailable');
 fireEvent.change(screen.getByLabelText('Base demand (kW)'),{target:{value:'3.5'}});
 await waitFor(()=>expect(screen.queryByText('Terrain input evidence')).toBeNull());
 fireEvent.click(screen.getByText('Save complete base project ↓'));
 const edited=JSON.parse(String(save.mock.calls.at(-1)![1]));
 expect(edited.settings.loadKW).toBe(3.5);expect(edited.studyEvidence.current).toBeNull();
 expect(edited.studyEvidence.baseline.settings.loadKW).toBe(report.settings.loadKW);
 expect(edited.comparisonBaseline).toEqual(saved.comparisonBaseline);
 expect(edited.rechargeEvidence.current).toBeNull();expect(edited.rechargeEvidence.baseline).toEqual(saved.rechargeEvidence.baseline);
 save.mockRestore();vi.unstubAllGlobals();
})
it('loads the long power demonstration with explicit low initial charge and relaxed siting gates',()=>{
 render(<BasePlanner {...props}/>);fireEvent.click(screen.getByText('Load 30-day power case'));
 expect((screen.getByLabelText('Duration (days)') as HTMLInputElement).value).toBe('30');expect((screen.getByLabelText('Initial state of charge') as HTMLInputElement).value).toBe('0.2');expect((screen.getByLabelText('Modeled battery capacity (kWh)') as HTMLInputElement).value).toBe('250');expect(screen.getByRole('button',{name:/Month array ·/})).toBeTruthy();expect(onLocate).toHaveBeenCalledWith(-89.4399,222.8524,'Connecting Ridge month case');
})
it('removes a component directly from its row and restores it with Undo',()=>{
 render(<BasePlanner {...props}/>);fireEvent.click(screen.getByText('Use selected observer'));fireEvent.click(screen.getByRole('button',{name:'Remove habitat 1'}));expect(screen.queryByRole('button',{name:/habitat 1 ·/})).toBeNull();fireEvent.click(screen.getByText('Undo facility edit'));expect(screen.getByRole('button',{name:/habitat 1 ·/})).toBeTruthy();
})

it('inspects real recharge boundaries through the shared clock without changing project or camera',async()=>{
 const {act}=await import('@testing-library/react');const {readFileSync}=await import('node:fs');
 const {useStore}=await import('../store');const report=JSON.parse(readFileSync('../development/evidence/run14/alternate-window/report-5min.json','utf8'));
 const original=useStore.getState();let instance:any;
 class FakeWorker{onmessage:any;constructor(){instance=this}terminate(){}postMessage(){}}
 vi.stubGlobal('Worker',FakeWorker);const save=vi.spyOn(science,'exportFile').mockImplementation(()=>{});
 try{
  localStorage.setItem('lunar.base.v1.1',JSON.stringify({facilities:report.facilities,settings:report.settings}));
  render(<BasePlanner {...props} ephem={{t0Ms:0,stepS:3600,count:2,data:new Float32Array(16),kernels:[]}}/>);
  fireEvent.click(screen.getByRole('button',{name:'Evaluate design'}));
  act(()=>instance.onmessage({data:{done:true,report}}));
  fireEvent.click(screen.getByText('Keep current result as comparison baseline'));
  fireEvent.click(screen.getByText('Save complete base project ↓'));const project=save.mock.calls.at(-1)![1];
  act(()=>useStore.setState({timeRange:[report.start,report.timeGrid.endExclusiveMs],playing:true}));
  const before=useStore.getState();onLocate.mockClear();
  const panel=screen.getByText('Storage recharge episodes').closest('details')!;panel.open=true;
  const beforeHighlight=useStore.getState();fireEvent.click(screen.getByRole('button',{name:'Highlight episode 1 on battery chart'}));
  expect(Number(screen.getByTestId('recharge-episode-highlight').getAttribute('width'))).toBeCloseTo(2519/8640*600,10);
  expect(screen.getByTestId('generation-episode-highlight').getAttribute('width')).toBe(screen.getByTestId('recharge-episode-highlight').getAttribute('width'));
  expect(screen.getByRole('img',{name:'Delivered solar generation and total demand in kW over recorded intervals'})).toBeTruthy();
  expect(screen.getByRole('region',{name:'Selected episode energy budget'}).textContent).toContain('44.08 kWh');expect(screen.getByText('Episode accounting details')).toBeTruthy();
  expect(useStore.getState()).toBe(beforeHighlight);expect(onLocate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Download selected episode accounting ↓'));
  const receipt=JSON.parse(String(save.mock.calls.at(-1)![1]));
  expect(receipt.schema).toBe('lunar-episode-budget-receipt-1');expect(receipt.budget.energy.unmetKWh).toBeCloseTo(44.08450349835114,12);
  expect(receipt.studyEvidence.settings).toEqual(report.settings);expect(receipt.studyEvidence.facilities.map((f:any)=>f.inputs)).toEqual(report.facilities);
  expect(useStore.getState()).toBe(beforeHighlight);expect(onLocate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Save complete base project ↓'));expect(save.mock.calls.at(-1)![1]).toEqual(project);
  fireEvent.click(screen.getByText('Clear recharge highlight'));expect(screen.queryByRole('region',{name:'Selected episode energy budget'})).toBeNull();

  fireEvent.click(screen.getByRole('button',{name:'Inspect episode 1 recorded end'}));
  const end=report.start+projectTimeIndex(project)*report.timeGrid.stepMs;
  expect(useStore.getState()).toEqual({...before,tMs:end,playing:false});expect(onLocate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Save complete base project ↓'));expect(save.mock.calls.at(-1)![1]).toEqual(project);
  act(()=>useStore.setState({timeRange:null,playing:true}));const uncovered=useStore.getState();
  fireEvent.click(screen.getByRole('button',{name:'Inspect episode 1 recorded start'}));
  expect(useStore.getState()).toBe(uncovered);expect(screen.getByText(/Viewer time coverage is unavailable/)).toBeTruthy();
 }finally{save.mockRestore();vi.unstubAllGlobals();useStore.setState(original,true)}
});
function projectTimeIndex(project:unknown){return JSON.parse(String(project)).rechargeEvidence.current.diagnostic.episodes[0].endStateIndex}

it.each(['joint failures','blackout intervals','task windows'])('guards %s inspection while preserving study and exported evidence',async(kind)=>{
 const {act,within,waitFor}=await import('@testing-library/react');
 const {readFileSync}=await import('node:fs');const {useStore}=await import('../store');
 const {readiness}=await import('./Readiness');const {failureIntervals}=await import('./BaseComparison');
 const report=JSON.parse(readFileSync('../development/evidence/run14/alternate-window/report-5min.json','utf8'));
 const original=useStore.getState();let instance:any;
 class FakeWorker{onmessage:any;constructor(){instance=this}terminate(){}postMessage(){}}
 vi.stubGlobal('Worker',FakeWorker);const save=vi.spyOn(science,'exportFile').mockImplementation(()=>{});
 try{
  localStorage.setItem('lunar.base.v1.1',JSON.stringify({facilities:report.facilities,settings:report.settings}));
  render(<BasePlanner {...props} ephem={{t0Ms:0,stepS:3600,count:2,data:new Float32Array(16),kernels:[]}}/>);
  fireEvent.click(screen.getByRole('button',{name:'Evaluate design'}));
  act(()=>instance.onmessage({data:{done:true,report}}));
  fireEvent.click(screen.getByText('Keep current result as comparison baseline'));
  fireEvent.click(screen.getByText('Save complete base project ↓'));const project=save.mock.calls.at(-1)![1];
  const flags=kind==='blackout intervals'?report.result.power.unmetKW:readiness(report.result,report.settings).joint;
  const events=failureIntervals(flags,kind==='blackout intervals'?v=>Number(v)>1e-6:kind==='task windows'?v=>!!v:v=>!v);
  const event=kind==='task windows'?events.find(e=>(e.end-e.start)*report.settings.stepMinutes>=60):events[0];
  expect(event).toBeTruthy();const time=report.start+event!.start*report.timeGrid.stepMs;
  const panelTitle=kind==='task windows'?'Find task windows':'Inspect '+kind;
  const panel=screen.getByText(panelTitle).closest('details')!;panel.open=true;
  const jump=within(panel).getAllByRole('button')[0];onLocate.mockClear();
  for(const bounds of [null,[time+1,report.timeGrid.endExclusiveMs]] as const){
   act(()=>useStore.setState({timeRange:bounds as [number,number]|null,tMs:report.start,playing:true}));
   const before=useStore.getState();fireEvent.click(jump);
   expect(useStore.getState()).toBe(before);expect(onLocate).not.toHaveBeenCalled();
  }
  expect(screen.getByText(/outside the viewer time range/)).toBeTruthy();
  act(()=>useStore.setState({timeRange:[report.start,report.timeGrid.endExclusiveMs],playing:true}));
  const before=useStore.getState();fireEvent.click(jump);
  expect(useStore.getState()).toEqual({...before,tMs:time,playing:false});
  const h=report.facilities.find((f:any)=>f.role==='habitat');
  expect(onLocate).toHaveBeenCalledExactlyOnceWith(h.lat,h.lon,h.name);
  expect(screen.getByText(/Viewing sampled interval:/)).toBeTruthy();
  fireEvent.click(screen.getByText('Save complete base project ↓'));expect(save.mock.calls.at(-1)![1]).toEqual(project);
  fireEvent.change(screen.getByLabelText('Base demand (kW)'),{target:{value:'3.5'}});
  await waitFor(()=>expect(screen.queryByText(panelTitle)).toBeNull());
 }finally{save.mockRestore();vi.unstubAllGlobals();useStore.setState(original,true)}
});

it('shows recorded coverage only in Advanced results and preserves project evidence through mode changes',async()=>{
 const {act,waitFor}=await import('@testing-library/react');const {readFileSync}=await import('node:fs');const {useStore}=await import('../store');
 const report=JSON.parse(readFileSync('../development/evidence/run21/browser-worker-report.json','utf8'));let instance:any;
 class FakeWorker{onmessage:any;constructor(){instance=this}terminate(){}postMessage(){}}
 vi.stubGlobal('Worker',FakeWorker);const save=vi.spyOn(science,'exportFile').mockImplementation(()=>{});
 try{
  localStorage.setItem('lunar.base.v1.1',JSON.stringify({facilities:report.facilities,settings:report.settings}));
  const view=render(<BasePlanner {...props} ephem={{t0Ms:0,stepS:3600,count:2,data:new Float32Array(16),kernels:[]}}/>);
  expect(screen.queryByText('Recorded time coverage')).toBeNull();fireEvent.click(screen.getByRole('button',{name:'Evaluate design'}));
  const state=useStore.getState();onLocate.mockClear();act(()=>instance.onmessage({data:{done:true,report}}));
  expect(screen.getByText('Recorded time coverage')).toBeTruthy();expect(screen.getByText('2035-11-01 00:00:00 UTC')).toBeTruthy();
  fireEvent.click(screen.getByText('Keep current result as comparison baseline'));fireEvent.click(screen.getByText('Save complete base project ↓'));const before=save.mock.calls.at(-1)![1];
  view.rerender(<BasePlanner {...props} advanced={false} ephem={{t0Ms:0,stepS:3600,count:2,data:new Float32Array(16),kernels:[]}}/>);
  expect(screen.queryByText('Recorded time coverage')).toBeNull();fireEvent.click(screen.getByText('Save complete base project ↓'));expect(save.mock.calls.at(-1)![1]).toEqual(before);
  view.rerender(<BasePlanner {...props} ephem={{t0Ms:0,stepS:3600,count:2,data:new Float32Array(16),kernels:[]}}/>);
  expect(screen.getByText('Recorded time coverage')).toBeTruthy();expect(useStore.getState()).toBe(state);expect(onLocate).not.toHaveBeenCalled();
  const exported=JSON.parse(String(before));expect(exported.studyEvidence.current.ephemerisCoverage).toEqual(report.ephemerisCoverage);expect(exported.studyEvidence.baseline.ephemerisCoverage).toEqual(report.ephemerisCoverage);
  fireEvent.change(screen.getByLabelText('Base demand (kW)'),{target:{value:'3.5'}});await waitFor(()=>expect(screen.queryByText('Recorded time coverage')).toBeNull());
 }finally{save.mockRestore();vi.unstubAllGlobals()}
});
it('carries a real height-only pair through baseline, array edit and reevaluation into the inspector',async()=>{
 const {readFileSync}=await import('node:fs');const {act,waitFor,within}=await import('@testing-library/react');
 const baseline=JSON.parse(readFileSync('../development/evidence/run38/height-0m-report.json','utf8')),current=JSON.parse(readFileSync('../development/evidence/run38/height-2m-report.json','utf8'));
 let instance:any;class FakeWorker{onmessage:any;constructor(){instance=this}terminate(){}postMessage(){}}
 vi.stubGlobal('Worker',FakeWorker);
 try{
  localStorage.setItem('lunar.base.v1.1',JSON.stringify({facilities:baseline.facilities,settings:baseline.settings}));
  render(<BasePlanner {...props} windowStart={baseline.start} ephem={{t0Ms:0,stepS:3600,count:2,data:new Float32Array(16),kernels:[]}}/>);
  fireEvent.click(screen.getByRole('button',{name:'Evaluate design'}));act(()=>instance.onmessage({data:{done:true,report:baseline}}));
  expect(screen.getByText('Array height and obstruction inspector')).toBeTruthy();
  fireEvent.click(screen.getByText('Keep current result as comparison baseline'));
  fireEvent.click(screen.getByRole('button',{name:/Solar · 0 m/}));
  fireEvent.change(screen.getByLabelText('Panel / antenna height (m)'),{target:{value:'2'}});
  await waitFor(()=>expect(screen.queryByText('Array height and obstruction inspector')).toBeNull());
  fireEvent.click(screen.getByRole('button',{name:'Evaluate design'}));act(()=>instance.onmessage({data:{done:true,report:current}}));
  const panel=screen.getByText('Array height and obstruction inspector').closest('details')!;
  expect(within(panel).getByRole('status').textContent).toContain('only the selected array height differs');
  expect(within(panel).getByText('Whole-layout delivered solar')).toBeTruthy();
 }finally{vi.unstubAllGlobals()}
});
it('scrubs recorded skyline then guards a selected-array viewing jump without changing the study/export',async()=>{
 const {act,within}=await import('@testing-library/react');const {readFileSync}=await import('node:fs');const {useStore}=await import('../store');
 const report=JSON.parse(readFileSync('../development/evidence/run42/partial-worker-report.json','utf8')),original=useStore.getState();let instance:any;
 class FakeWorker{onmessage:any;constructor(){instance=this}terminate(){}postMessage(){}}
 vi.stubGlobal('Worker',FakeWorker);const save=vi.spyOn(science,'exportFile').mockImplementation(()=>{});
 try{
  localStorage.setItem('lunar.base.v1.1',JSON.stringify({facilities:report.facilities,settings:report.settings}));
  render(<BasePlanner {...props} windowStart={report.start} ephem={{t0Ms:0,stepS:3600,count:2,data:new Float32Array(16),kernels:[]}}/>);
  fireEvent.click(screen.getByRole('button',{name:'Evaluate design'}));act(()=>instance.onmessage({data:{done:true,report}}));
  const panel=screen.getByText('Array height and obstruction inspector').closest('details')!;panel.open=true;
  fireEvent.click(screen.getByText('Save complete base project ↓'));const exported=save.mock.calls.at(-1)![1];
  const beforeScrub=useStore.getState();fireEvent.change(within(panel).getByLabelText('Recorded Sun sample'),{target:{value:'64'}});expect(useStore.getState()).toBe(beforeScrub);
  act(()=>useStore.setState({timeRange:[report.start,report.timeGrid.endExclusiveMs],playing:true}));const beforeJump=useStore.getState();onLocate.mockClear();
  fireEvent.click(within(panel).getByText('View this recorded time at array'));
  expect(useStore.getState()).toEqual({...beforeJump,tMs:report.start+64*600000,playing:false});expect(onLocate).toHaveBeenCalledWith(report.facilities[1].lat,report.facilities[1].lon,report.facilities[1].name);
  fireEvent.click(screen.getByText('Save complete base project ↓'));expect(save.mock.calls.at(-1)![1]).toBe(exported);
  for(const timeRange of [null,[report.start-1000,report.start-1]]){
   act(()=>useStore.setState({timeRange:timeRange as any,playing:true}));const before=useStore.getState();onLocate.mockClear();fireEvent.click(within(panel).getByText('View this recorded time at array'));expect(useStore.getState()).toBe(before);expect(onLocate).not.toHaveBeenCalled();
  }
 }finally{save.mockRestore();vi.unstubAllGlobals();useStore.setState(original,true)}
});
