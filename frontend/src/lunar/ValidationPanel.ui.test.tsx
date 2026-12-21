// @vitest-environment happy-dom
import {afterEach,expect,it,vi} from 'vitest'
import {cleanup,render,fireEvent,screen} from '@testing-library/react'
import {ValidationPanel} from './ValidationPanel'
import controls from './run50.json'
import {validateProfile} from '../ui/gridProfile'
import {exampleGrid} from '../scene/useLolaSurface'
import {readFileSync} from 'node:fs'

afterEach(cleanup)

it('retains the locked Earth gates, including the failure on new terrain at mast height',()=>{
  for(const row of controls.rows)for(const group of [row.frozen,row.additional]){
    expect(group.pass).toBe(group.rms<=3&&Math.abs(group.bias)<=1)
  }
  expect(controls.rows[1].additional.pass).toBe(false)
  expect(controls.frames).toHaveLength(19)
  for(const f of controls.frames){
    expect(f.votes.filter((v,i)=>(v>=5)===(f.raw[i]>=controls.cutoff))).toHaveLength(f.agreement)
  }
})
it('keeps the camera and modeled footprint linked across dates',()=>{
  const locate=vi.fn()
  render(<ValidationPanel locate={locate}/>)
  expect(screen.getByText('Local contrast · shadow-like')).toBeTruthy()
  fireEvent.change(screen.getByRole('combobox'),{target:{value:'1'}})
  expect(screen.getByText('Local contrast · ambiguous')).toBeTruthy()
  const right=screen.getByRole('button',{name:/WAC brightness, row 3100, column 3013,/})
  fireEvent.click(right)
  expect(screen.getByRole('button',{name:/Visible Sun, row 3100, column 3013,/}).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(screen.getByText(/Locate Shackleton/))
  expect(locate).toHaveBeenCalledOnce()
})
it('requires the exact saved profile and observer and rejects broken horizons',()=>{
  for(const lon of [0,-180]){
    const path=exampleGrid(10,lon)
    const example=JSON.parse(readFileSync('public/'+path+'point.json','utf8'))
    expect(validateProfile(example,10,lon,2).hM).toBe(example.hM)
    expect(()=>validateProfile(example,10,lon,3)).toThrow()
    expect(()=>validateProfile(example,11,lon,2)).toThrow()
    expect(()=>validateProfile({...example,distKm:[.01]},10,lon,2)).toThrow()
  }
  expect(exampleGrid(10.01,0)).toBe('')
})
