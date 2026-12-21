import {BufferAttribute,BufferGeometry} from 'three'
import type {Terrain} from '../lib/terrain'

/** Regular samples, with a narrow skirt beyond the last sample. Keep the
 * shadow texture at native spacing, even on machines using a sparser mesh. */
export function movingMesh(terrain:Terrain,grid:number){
  const l=terrain.levels[0],edge=(l.size-1)/2,frame=terrain.frame,R=terrain.radiusM*.001
  const d=Math.min(l.size-1,grid),n=d+3,position=new Float32Array(n*n*3),xy=new Float32Array(n*n*2)
  const indices=new Uint32Array((n-1)**2*6)
  const offsets=Array.from({length:n},(_,i)=>Math.round((l.size-1)*Math.max(0,Math.min(1,(i-1)/d))))
  for(let row=0,k=0,j=0;row<n;row++){
    const y=(edge-offsets[row])*l.pixel*.001
    for(let col=0;col<n;col++,k++){
      const x=(offsets[col]-edge)*l.pixel*.001
      const h=l.h[offsets[row]*l.size+offsets[col]]*.001
      const r=x*x+y*y,q=4*R*R,skirt=row===0||row===n-1||col===0||col===n-1
      const radius=(R+h-(skirt?6:0))/(q+r)
      for(let i=0;i<3;i++)position[3*k+i]=radius*(4*R*(x*frame.ax[i]+y*frame.ay[i])+(q-r)*frame.up[i])
      xy[k*2]=x;xy[k*2+1]=y
      if(row<n-1&&col<n-1){
        indices[j++]=k;indices[j++]=k+n;indices[j++]=k+1
        indices[j++]=k+1;indices[j++]=k+n;indices[j++]=k+n+1
      }
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new BufferAttribute(position,3))
  g.setAttribute('aXY',new BufferAttribute(xy,2))
  g.setIndex(new BufferAttribute(indices,1))
  return g
}
