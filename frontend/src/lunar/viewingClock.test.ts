// @vitest-environment happy-dom
import {it,expect,afterEach} from 'vitest';
import {useStore} from '../store';
import {inspectRecordedTime} from './viewingClock';
const original=useStore.getState();
afterEach(()=>useStore.setState(original,true));
it('jumps inclusively at both coverage endpoints and changes only time and playback',()=>{
 for(const time of [10,15,20]){
  useStore.setState({timeRange:[10,20],tMs:12,playing:true,windowStart:7});
  const before=useStore.getState();expect(inspectRecordedTime(time)).toBeNull();
  expect(useStore.getState()).toEqual({...before,tMs:time,playing:false});
 }
});
it('rejects unknown, invalid or reversed coverage without mutating any state',()=>{
 for(const timeRange of [null,[NaN,20],[10,Infinity],[20,10],[]]){
  useStore.setState({timeRange:timeRange as [number,number]|null,playing:true});
  const before=useStore.getState();expect(inspectRecordedTime(15)).toMatch(/coverage is unavailable/);
  expect(useStore.getState()).toBe(before);
 }
});
it('rejects out-of-range and invalid timestamps without clamping or pausing',()=>{
 useStore.setState({timeRange:[10,20],tMs:15,playing:true});
 for(const time of [9,21,NaN,Infinity,-Infinity,8.64e15+1]){
  const before=useStore.getState();expect(inspectRecordedTime(time)).toBeTruthy();
  expect(useStore.getState()).toBe(before);
 }
});
