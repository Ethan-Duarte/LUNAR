import {useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {Vector3} from 'three'
import {viewFocus,type Focus} from './roaming'

export function FollowCamera({onFocus}:{onFocus:(f:Focus|null)=>void}){
  const look=useRef(new Vector3())
  useFrame(({camera,controls})=>{
    const ctl=controls as {enabled?:boolean;target?:Vector3}|null
    if(ctl?.enabled===false)return // do not stream the flight path
    camera.getWorldDirection(look.current)
    onFocus(viewFocus(camera.position,look.current,ctl?.target))
  })
  return null
}
