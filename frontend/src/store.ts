/** LUNAR state implementation. Public types remain compatible with existing UI
 * and project files. Mutations are implemented here independently of old store logic. */
import {useMemo} from 'react'
import {create} from 'zustand'
import {DEFAULT_ASSUMPTIONS,type Assumptions} from './lib/assumptions'
import {PRESETS,type FinderCriteria} from './lib/finder'
import type {Criteria} from './lib/windows'

// The observable store stays flat for selectors and serialized projects. Keep
// the contracts separate so camera and study clocks need not share internals.
type Change<T> = (value: T) => void
type Action = () => void
type TimeBounds = [fromMs: number, throughMs: number]
type Tour = {guide: string, step: number}

interface Playback {
  timeRange: TimeBounds | null
  setTimeRange: Change<TimeBounds>
  tMs: number // milliseconds since the UTC epoch
  setTime: Change<number>
  playing: boolean
  setPlaying: Change<boolean>
  rate: number
  setRate: Change<number>
  windowStart: number
  setWindowStart: Change<number>
}

export type Mode = 'explore' | 'plan'
export type SheetState = 'peek' | 'half' | 'full'
export type PanelTab = 'find' | 'sites'

interface Workspace {
  mode: Mode
  setMode: Change<Mode>
  sheet: SheetState
  setSheet: Change<SheetState>
  tab: PanelTab
  setTab: Change<PanelTab>
  compareFigures: boolean
  setCompareFigures: Change<boolean>
  assumeOpen: boolean
  setAssumeOpen: Change<boolean>
  welcome: boolean
  setWelcome: Change<boolean>
  tour: Tour | null
  setTour: Change<Tour | null>
  help: boolean
  setHelp: Change<boolean>
  helpSeq: number
}

type Location = {lat: number, lon: number, hM: number}
export interface Pin extends Location {
  slot: number
  label: string
  id: number
}

export interface Replaced {
  at: number
  added: number[]
  removed: Pin[]
}

interface SiteSelection {
  pins: Pin[]
  addPin: Change<Location & {label?: string}>
  removePin: Change<number>
  activePin: number | null
  setActivePin: Change<number | null>
  replaced: Replaced | null
  dismissReplace: Action
  undoReplace: Action
  pinMission: Record<number, string>
  linkMission: (pinId: number, missionId: string) => void
  fromFinder: Record<number, true>
  markFromFinder: Change<number>
  baselines: Record<number, number>
  setBaseline: (pinId: number, timeMs: number | null) => void
}

interface Study extends Assumptions {
  preset: string
  applyPreset: Change<string>
  finder: FinderCriteria
  setFinder: Change<Partial<FinderCriteria>>
  setAssumptions: Change<Partial<Criteria> & {observerM?: number}>
  resetAssumptions: Action
}

export type ViewRequest =
  | {kind: 'globe', lat?: number, lon?: number}
  | {kind: 'pole'}
  | ({kind: 'approach'} & Location)
  | ({kind: 'site'} & Location)
// Each command carries a sequence number so an older flight can be superseded.
export type ViewGoal = ViewRequest & {seq: number}

interface Navigation {
  goTo: Change<ViewRequest>
  view: ViewGoal
  moving: boolean
  setMoving: Change<boolean>
  arrivedSeq: number
  setArrived: Change<number>
  landingFocus: number | null
  focusLanding: Change<number | null>
}

type SkyDisc = {az: number, el: number, radius: number}
export interface ShowcaseSky {
  pinId: number
  earth: SkyDisc
  sun: SkyDisc & {up: boolean}
  azStepDeg: number
  horizon: Float32Array
}

type StartPhase = 'request' | 'flight'
export type ShowcasePhase = StartPhase | 'approach' | 'ground' | 'leaving'
interface MissionVisit {
  showcase: string | null
  showcaseHome: ViewRequest | null
  showcasePhase: ShowcasePhase | null
  showcaseSeq: number
}

interface MissionViewer extends MissionVisit {
  startShowcase: (missionId: string, phase: StartPhase) => void
  setShowcase: Change<Partial<MissionVisit>>
  closeShowcase: Action
  showcaseUp: boolean
  showcaseSky: ShowcaseSky | null
  setShowcaseSky: Change<ShowcaseSky | null>
  afterShowcase: Action | null
  whenShowcaseClosed: Change<Action>
}

export type Quality = 'low' | 'medium' | 'high'
type MapOverlay = 'elevation' | 'slope' | 'sunavg' | 'earthavg' | 'psr'
export type LayerMode = 'natural' | 'finder' | MapOverlay
export interface Detail {
  globe: [width: number, height: number]
  grid: number
  halfFine: boolean
  growth: number
  steps: number
  dpr: number
}

interface Rendering {
  layer: LayerMode
  setLayer: Change<LayerMode>
  quality: Quality
  setQuality: Change<Quality>
  shadowFill: number
  setShadowFill: Change<number>
}

type State = Playback & Workspace & SiteSelection & Study & Navigation & MissionViewer & Rendering

export const DETAIL:Record<Quality,Detail>={
 low:{dpr:1,steps:48,growth:1.2,grid:384,globe:[384,192],halfFine:true},
 medium:{dpr:1.5,steps:80,growth:1.125,grid:512,globe:[768,384],halfFine:false},
 high:{dpr:2,steps:120,growth:1.08,grid:768,globe:[1024,512],halfFine:false}}
export const SITE_COLORS=['#91b9dc','#b5acd6','#91c8b5']
export const coarsePointer=()=>typeof matchMedia!=='undefined'&&matchMedia('(pointer: coarse)').matches
export function rememberIntroSeen(){}
export function assumptionsOf(state:{criteria:Criteria;observerM:number}):Assumptions{return {criteria:state.criteria,observerM:state.observerM}}
function quality():Quality{try{const saved=localStorage.getItem('lunar-v1.quality');if(saved==='low'||saved==='medium'||saved==='high')return saved}catch{}return coarsePointer()?'low':'high'}
function persist(key:string,value:string){try{localStorage.setItem(key,value)}catch{}}
let serial=1
export const useStore=create<State>((set,get)=>{
 const field=<K extends keyof State>(key:K,value:State[K])=>set({[key]:value} as Pick<State,K>)
 const limit=(time:number)=>{const range=get().timeRange;return range?Math.max(range[0],Math.min(range[1],time)):time}
 return {
  shadowFill:.0015,setShadowFill:v=>field('shadowFill',v),tMs:Date.now(),playing:false,moving:false,setMoving:v=>field('moving',v),compareFigures:false,setCompareFigures:v=>field('compareFigures',v),rate:21600,layer:'natural',quality:quality(),
  setQuality:v=>{persist('lunar-v1.quality',v);field('quality',v)},finder:{...PRESETS[0].criteria},preset:PRESETS[0].id,
  setFinder:changes=>set({finder:{...get().finder,...changes},preset:'custom'}),applyPreset:id=>{const preset=PRESETS.find(p=>p.id===id);if(preset)set({finder:{...preset.criteria},preset:id})},
  windowStart:Math.floor(Date.now()/3600000)*3600000-172800000,setWindowStart:v=>field('windowStart',v),pins:[],activePin:null,view:{kind:'pole',seq:0},
  goTo:request=>field('view',{...request,seq:get().view.seq+1} as ViewGoal),arrivedSeq:0,setArrived:v=>field('arrivedSeq',v),timeRange:null,
  setTimeRange:range=>set({timeRange:range,tMs:Math.max(range[0],Math.min(range[1],get().tMs))}),setTime:v=>field('tMs',limit(v)),setPlaying:v=>field('playing',v),setRate:v=>field('rate',v),setLayer:v=>field('layer',v),
  addPin:input=>{
   const state=get(),retained=state.pins.slice(-2),used=new Set(retained.map(p=>p.slot)),slot=[0,1,2].find(i=>!used.has(i))??0,id=serial++
   const pin:Pin={...input,id,slot,label:input.label??'Point '+String.fromCharCode(65+slot)},removed=state.pins.filter(p=>!retained.includes(p)),now=Date.now()
   let replaced:Replaced|null=null
   const previous=state.replaced&&now-state.replaced.at<250?state.replaced:null
   if(removed.length||previous){
    const inserted=new Set(previous?.added??[]),evicted=new Set(removed.map(p=>p.id))
    const old=[...(previous?.removed??[]),...removed.filter(p=>!inserted.has(p.id))]
    if(old.length)replaced={removed:old,added:[...(previous?.added??[]).filter(i=>!evicted.has(i)),id],at:now}
   }
   set({pins:[...retained,pin],activePin:id,replaced})
  },
  removePin:id=>{const state=get(),removed=state.pins.find(p=>p.id===id),pins=state.pins.filter(p=>p.id!==id);set({pins,activePin:state.activePin===id?pins.at(-1)?.id??null:state.activePin,replaced:removed&&!state.replaced?.added.includes(id)?{removed:[removed],added:[],at:Date.now()}:null})},
  setActivePin:v=>field('activePin',v),sheet:'peek',setSheet:v=>field('sheet',v),tab:'sites',setTab:v=>field('tab',v),fromFinder:{},markFromFinder:id=>field('fromFinder',{...get().fromFinder,[id]:true}),landingFocus:null,focusLanding:v=>field('landingFocus',v),replaced:null,
  undoReplace:()=>{const state=get(),change=state.replaced;if(!change)return;const exclude=new Set([...change.added,...change.removed.map(p=>p.id)]),pins=[...change.removed,...state.pins.filter(p=>!exclude.has(p.id))].slice(-3);set({pins,activePin:pins.at(-1)?.id??null,replaced:null})},dismissReplace:()=>field('replaced',null),baselines:{},
  setBaseline:(id,time)=>{const values={...get().baselines};if(time===null)delete values[id];else values[id]=time;field('baselines',values)},
  showcase:null,showcasePhase:null,showcaseSeq:0,showcaseHome:null,showcaseUp:false,
  startShowcase:(id,phase)=>set({showcase:id,showcasePhase:phase,showcaseSeq:get().view.seq,tab:'sites'}),
  setShowcase:changes=>set({...changes,...(changes.showcasePhase==='ground'?{showcaseUp:true}:changes.showcasePhase===null?{showcaseUp:false}:{})}),
  closeShowcase:()=>{const phase=get().showcasePhase;if(phase==='ground'||phase==='approach')field('showcasePhase','leaving');else if(phase!=='leaving')set({showcase:null,showcasePhase:null,showcaseUp:false})},
  afterShowcase:null,whenShowcaseClosed:action=>{const state=get(),open=['ground','approach','leaving'].includes(state.showcasePhase??'');if(!open&&!state.afterShowcase){action();return}field('afterShowcase',action);if(open)get().closeShowcase()},
  pinMission:{},linkMission:(id,mission)=>field('pinMission',{...get().pinMission,[id]:mission}),showcaseSky:null,setShowcaseSky:v=>field('showcaseSky',v),criteria:{...DEFAULT_ASSUMPTIONS.criteria},observerM:DEFAULT_ASSUMPTIONS.observerM,
  setAssumptions:changes=>{const {observerM,...criteria}=changes;set({criteria:{...get().criteria,...criteria},observerM:observerM??get().observerM})},resetAssumptions:()=>set({criteria:{...DEFAULT_ASSUMPTIONS.criteria},observerM:DEFAULT_ASSUMPTIONS.observerM}),assumeOpen:false,setAssumeOpen:v=>field('assumeOpen',v),
  help:false,tour:null,welcome:false,setWelcome:v=>field('welcome',v),mode:'explore',setMode:mode=>{persist('lunar-v1.mode',mode);set({mode,layer:mode==='explore'&&['elevation','slope'].includes(get().layer)?'natural':get().layer})},setTour:v=>field('tour',v),helpSeq:0,setHelp:help=>set({help,helpSeq:get().helpSeq+Number(help)})
 }
})
export function useAssumptions():Assumptions{const criteria=useStore(s=>s.criteria),observerM=useStore(s=>s.observerM);return useMemo(()=>({criteria,observerM}),[criteria,observerM])}
