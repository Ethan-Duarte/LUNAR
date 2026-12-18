import { expect, it } from 'vitest'
import { useStore } from './store'

it('clamps the viewing clock on changing bounds and on direct edits', () => {
  const saved = useStore.getState()
  const start = Date.UTC(2026, 0, 1)
  const end = Date.UTC(2026, 0, 2)
  try {
    useStore.setState({ tMs: start - 42, timeRange: null })
    saved.setTimeRange([start, end])
    expect(useStore.getState().tMs).toEqual(start)
    for (const [value, expected] of [
      [end + 1, end], [start - 1, start], [end, end], [start, start], [start + 1, start + 1],
    ]) {
      saved.setTime(value)
      expect(useStore.getState().tMs).toEqual(expected)
    }
    saved.setTimeRange([start, start])
    expect(useStore.getState().tMs).toEqual(start)
  } finally {
    useStore.setState(saved)
  }
})

it('restores displaced observations through Undo without losing coordinates',()=>{
 useStore.setState({pins:[],activePin:null,replaced:null})
 for(let i=0;i<3;i++)useStore.getState().addPin({lat:-80-i,lon:i,hM:i,label:'Original '+i})
 const original=useStore.getState().pins.map(p=>({...p}))
 useStore.getState().addPin({lat:0,lon:100,hM:5,label:'New'})
 expect(useStore.getState().pins).toHaveLength(3)
 useStore.getState().undoReplace()
 expect(useStore.getState().pins).toEqual(original)
})
