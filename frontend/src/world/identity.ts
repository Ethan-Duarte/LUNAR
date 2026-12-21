// Compile the same profile into the viewer, terrain worker, planner and skyline worker.
export const GITHUB_EDITION = import.meta.env?.MODE === 'github'
export const PPD: 64 | 256 = GITHUB_EDITION ? 64 : 256
export const PRODUCT = 'LDEM_' + PPD
export const PRODUCT_VERSION = PRODUCT + (GITHUB_EDITION ? ' V3.1' : ' V4.0')
export const COLS = 360 * PPD / 512
export const ROWS = Math.ceil(180 * PPD / 512)
export const PAGES_PINS = {
  native: '6cffea719dd9804d050e410cfd3ad51699c4fd1b857e88aaa31de5aad47da4a0',
  display: {sha256: 'f837dcb36ade73c95d51f1a8c73068b8047b7f72791602f8e5b59b7b8cd062d8', bytes: 7213},
}
export const INDEX_SHA = GITHUB_EDITION ? PAGES_PINS.native : '4ae3bbe867cf34e1aac803484e8aa5c329d0d17bbc5af23f5e47910ac34fef10'
