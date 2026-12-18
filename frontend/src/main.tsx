import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { DefaultLoadingManager } from 'three'
import { textureUrl } from './lib/assets'
if (window.lunarArchive) DefaultLoadingManager.setURLModifier(textureUrl)
import App from './App.tsx'
import {InterfaceBoundary} from './lunar/InterfaceBoundary'

// A detached index file should preserve the packager's recovery instructions.
if (!document.querySelector("script[data-lunar-archive]") || window.lunarArchive)
  createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <InterfaceBoundary label="Interface"><App /></InterfaceBoundary>
  </StrictMode>,
)
