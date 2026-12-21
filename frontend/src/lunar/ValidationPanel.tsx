import {useState} from 'react'
import data from './run50.json'
import {exportFile} from './science'
import './validation.css'

const signed=(x:number)=>(x>0?'+':'')+x.toFixed(4)
const pct=(x:number)=>(100*x).toFixed(1)+'%'
const label=(s:string)=>s.slice(0,10)+' · '+s.slice(11,19)+' UTC'

export function ValidationPanel({locate}:{locate:()=>void}){
  const [index,select]=useState(4)
  const [pixel,setPixel]=useState(12)
  const frame=data.frames[index]
  const row=Math.floor(pixel/5)-2, col=pixel%5-2
  const brightness=frame.raw[pixel]
  const majority=frame.votes[pixel]>=5
  const center=frame.raw[12]
  const holdout=data.november
  const classification=frame.contrastClass[pixel]
  const cutoff=data.cutoff
  function patch(model:boolean){
    const values=model?frame.visible:frame.raw
    const title=model?'Visible Sun':'WAC brightness'
    return <section>
      <h4>{title}</h4>
      <div className="vc-patch" role="group" aria-label={title}>
        {values.map((v,i)=>{
          const value=model?pct(v):v.toFixed(6)
          const light=model?v:Math.max(0,Math.min(1,Math.asinh(v/cutoff)/Math.asinh(32)))
          return <button type="button" key={i} onClick={()=>setPixel(i)}
            aria-pressed={i===pixel} title={value} aria-label={title+', row '+(3098+Math.floor(i/5))+', column '+(3010+i%5)+', '+value}
            style={{backgroundColor:'color-mix(in srgb, '+(model?'#b8e7e8':'#c7c9fe')+' '+light*100+'%, #1a2536)'}}>
            {i===12&&<span aria-hidden>+</span>}</button>
        })}
      </div>
      <small>{model?'0 to 100% · disc area':'Raw value · asinh stretch'}</small>
    </section>
  }
  return <div className="checks">
    <p className="lunar-eyebrow">REFERENCE CHECKS / 50</p>
    <h3>Can we see Earth?</h3>
    <p>We compared any visible part of Earth with the <a href="https://pgda.gsfc.nasa.gov/products/69" target="_blank" rel="noreferrer">NASA polar map ↗</a> over 163,048 hourly samples per site. Two sets of map cells test how well the result transfers.</p>
    <table>
      <thead><tr><th>Terrain · eye height</th><th>Original 185</th><th>New 192</th></tr></thead>
      <tbody>{data.rows.map(r=><tr key={r.label}><th>{r.label}</th>
        {[r.frozen,r.additional].map((s,i)=><td key={i}>{s.rms.toFixed(4)} / {signed(s.bias)}<small>{s.pass?'Within limits':'Outside limits'}</small></td>)}
      </tr>)}</tbody>
    </table>
    <small>RMS error / signed bias in percentage points. Limits are 3 and ±1. Positive bias means LUNAR predicts more visibility.</small>
    <p>At 2 m the 60 m terrain improves both sets. Only the surface control meets both limits on both sets. The map label leaves receiver height unspecified. Keep the actual mast height for planning.</p>
    <details><summary>What the comparison isolates</summary>
      <p>These rows use the full source grids. The portable cross-check uses a 60 m inner crop with the Atlas far field. In the original run, cells 10 and 147 accounted for 56.6% of squared error. Their nearby horizons are sensitive to terrain sampling. No sites were removed.</p>
      <p>At two Connecting Ridge sites, switching between the tested JPL directions changed zero of 5,760 classifications on a shared horizon. A visible limb, an exposed centre and a link to a particular antenna answer different questions.</p>
    </details>
    <h3>Shackleton 2 · shadow edge</h3>
    <label className="vc-date">LROC sequence midpoint
      <select value={index} onChange={e=>select(Number(e.target.value))}>
        {['original','near','january'].map((g,i)=><optgroup label={['Original dates','Adjacent sequences','January controls'][i]} key={g}>
        {data.frames.map((f,j)=>f.group===g?<option value={j} key={j}>{label(f.utc)}</option>:null)}</optgroup>)}
      </select></label>
    <div className="vc-fields">{patch(false)}{patch(true)}
      <section aria-live="polite">
        <h4>Row {3100+row} · column {3012+col}</h4>
        <div className="vc-value">{brightness.toFixed(6)}</div>
        <small>{brightness>=cutoff?'Above':'Below'} the camera cutoff</small>
        <div className="vc-local">Local contrast · {classification===-1?'ambiguous':classification?'bright-like':'shadow-like'}</div>
        <div className="vc-value">{pct(frame.visible[pixel])}</div>
        <small>Mean direct Sun · {frame.votes[pixel]} of 9 samples see at least half the disc</small>
        <b>{(brightness>=cutoff)===majority?'Classifications agree':'Classifications differ'}</b>
      </section>
    </div>
    <p><small>Choose any square in either 500 m window. The cross marks Shackleton 2. Each pixel spans 100 m. {frame.source} · {frame.filterNm} nm · {frame.agreement}/25 classifications agree.</small></p>
    <p>The centre reads {center.toFixed(6)}. Its right neighbor reads {frame.raw[13].toFixed(6)}. {frame.darkBright} of {frame.darkNeighbors} other fully shadowed pixels exceed the fixed brightness cutoff of {cutoff.toFixed(6)}.</p>
    <details><summary>Local contrast · six November checks</summary>
      <p>The local contrast rule agrees with the sunlight model on {holdout.correct}/{holdout.kept} classified pixels. The fixed cutoff agrees on {holdout.oldKept}/{holdout.kept} of those same pixels. The rule leaves {holdout.n-holdout.kept}/{holdout.n} ambiguous. The original cutoff agrees on {holdout.old}/{holdout.n} across all six scenes.</p>
      <p>We scale brightness between the 10th and 90th percentiles of each patch. Scores up to 0.05 look shadowed, scores from 0.25 look bright. Intermediate scores and low-contrast scenes stay ambiguous. These are image diagnostics. They cannot confirm power or change the modeled sunlight.</p>
    </details>
    <details><summary>Why a bright pixel can disagree</summary>
      <p>On May 15, 21 and 22 the centre is only 8–20% as bright as its right neighbor. A denser 400-point check found no direct Sun at the centre footprint at the start, midpoint or end of those sequences. A one-column shift worsened brightness ranking in all three groups. The map stays at the labelled coordinates.</p>
      <p>The two panels have different scales. A brightness cutoff is a proxy for sunlight. The <a href="https://data.lroc.im-ldi.com/lroc/view_rdr/WAC_POLE_ILL_TWI_SOUTH" target="_blank" rel="noreferrer">LROC illumination product ↗</a> also uses spatial filters. <a href="https://data.lroc.im-ldi.com/lroc/view_rdr/WAC_POLE_MOVIE_SOUTH" target="_blank" rel="noreferrer">Source frames ↗</a></p>
    </details>
    <div className="lunar-actions"><button className="btn" onClick={locate}>Locate Shackleton 2 at viewer time</button>
      <button className="btn" onClick={()=>exportFile('LUNAR-reference-checks.json',JSON.stringify(data,null,2))}>Save check data</button></div>
    <small>The viewer keeps its own clock. These 2010 frames are archived observations.</small>
  </div>
}
