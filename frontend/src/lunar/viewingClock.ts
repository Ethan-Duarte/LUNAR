import {useStore} from '../store';

/** Inspect a recorded UTC boundary without changing the study, site or camera.
 * Unknown coverage must not be treated as unlimited coverage. No clamped jumps.
 */
export function inspectRecordedTime(time: number): string | null {
 const bounds=useStore.getState().timeRange;
 if(!Number.isFinite(time)||Math.abs(time)>8.64e15)return 'Recorded boundary time is invalid; inspect the exported evidence.';
 if(!bounds||bounds.length!==2||!bounds.every(Number.isFinite)||bounds[0]>bounds[1])
  return 'Viewer time coverage is unavailable; inspect the exported evidence.';
 if(time<bounds[0]||time>bounds[1])return 'Recorded boundary is outside the viewer time range; inspect the exported evidence.';
 useStore.setState({tMs:time,playing:false});
 return null;
}
