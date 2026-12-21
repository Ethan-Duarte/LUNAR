import {useEffect, useRef} from 'react'
import {fullViewer} from './edition'
import './migration.css'

export function Migration() {
  const dialog = useRef<HTMLDialogElement>(null)
  const full = fullViewer(import.meta.env.VITE_LUNAR_FULL_URL, location.origin)
  const key = 'lunar:pages:57:' + (full || 'local')
  useEffect(() => {
    const el = dialog.current!
    try { if (sessionStorage.getItem(key)) return } catch { /* storage is optional */ }
    if (!el.open) el.showModal()
  }, [key])
  function dismiss() {
    try { sessionStorage.setItem(key, 'seen') } catch { /* still allow dismissal */ }
    dialog.current?.close()
  }
  return <>
    <button type="button" className="edition-trigger" aria-haspopup="dialog"
      aria-label="GitHub edition and terrain resolution" onClick={() => dialog.current?.showModal()}>
      <span className="edition-wide">GitHub · </span>64 px/°
    </button>
    <dialog ref={dialog} className="edition-dialog" aria-labelledby="edition-title"
      aria-describedby="edition-copy" onCancel={e=>{e.preventDefault(); dismiss()}}
      onKeyDown={e=>e.stopPropagation()}>
      <div className="edition-id"><span className="brand-orbit" aria-hidden="true"/> LUNAR <span>/</span> GitHub Pages</div>
      <button type="button" className="edition-close" aria-label="Dismiss notice" onClick={dismiss}>×</button>
      <h2 id="edition-title">{full ? 'LUNAR has moved' : 'Explore LUNAR at reduced resolution'}</h2>
      <div id="edition-copy">
        {full && <p>The full-resolution viewer now lives at <a className="edition-address" href={full} rel="noopener noreferrer" onClick={dismiss}>{new URL(full).host}</a>.</p>}
        <p>GitHub Pages can’t fit the full lunar terrain dataset. You can still use the same tools here with a coarser global LOLA grid.</p>
        <p className="edition-scale">Global terrain here uses 64 pixels per degree instead of 256. Small ridges can disappear, changing predicted shadows and Earth visibility.</p>
      </div>
      <div className="edition-actions">
        <button type="button" className={full ? '' : 'primary'} onClick={dismiss}>{full ? 'Stay on GitHub' : 'Continue to LUNAR'}</button>
        {full && <a className="primary" href={full} rel="noopener noreferrer" onClick={dismiss}>
          Open full resolution
        </a>}
      </div>
    </dialog>
  </>
}
