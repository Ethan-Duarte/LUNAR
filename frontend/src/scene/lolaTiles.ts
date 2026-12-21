/** Display-only LDEM browser. A tile includes a one-sample gutter on each side.
 * Segments of a level never replace the visible field independently. */
export const RADIUS_M = 1737400
const SIDE = 256, STRIDE = SIDE + 2, CACHE_LIMIT = 64, REQUEST_LIMIT = 48
const LEVELS = [32, 64, 128, 256]
type TileSet = Map<string, Int16Array>
interface Manifest {
  ppd: number[]
  tiles?: Record<string, string>
}

export function parseManifest(raw: unknown): Manifest {
  const m = raw as Record<string, unknown>
  if (!m || m.format !== 'lunar-lola-v1' || m.size !== SIDE || m.gutter !== 1 ||
    m.scale !== .5 || m.radius !== RADIUS_M || m.encoding !== 'int16-le' ||
    m.frame !== 'Mean Earth/Polar Axis of DE421' || m.origin !== '0E,90N' ||
    m.registration !== 'pixel centres. eastward columns and southward rows' ||
    !Array.isArray(m.ppd) || !m.ppd.length ||
    m.ppd.some(p => !LEVELS.includes(p)) ||
    ('tiles' in m && (!m.tiles || Array.isArray(m.tiles) || typeof m.tiles !== 'object'))) {
    throw Error('Incompatible LOLA manifest')
  }
  const levels = new Set(m.ppd)
  return {ppd: LEVELS.filter(p => levels.has(p)), tiles: m.tiles as Manifest['tiles']}
}

// East-positive longitudes with the first sample half a pixel east of 0°.
// At a tile boundary interpolate with that tile's gutter, including the wrap.
export function tileCoord(lat: number, lon: number, ppd: number) {
  const e = (lon - 360 * Math.floor(lon / 360)) * ppd
  const s = Math.max(0, Math.min(180 * ppd - .5, (90 - lat) * ppd))
  const x = Math.min(360 * ppd / SIDE - 1, Math.floor(e / SIDE))
  const y = Math.floor(s / SIDE)
  return {key: ppd+'/'+x+'/'+y, i: e - x*SIDE + .5, j: Math.max(.5, s) - y*SIDE + .5}
}

export function tileMetres(tiles: TileSet, lat: number, lon: number, ppd: number) {
  const {key, i, j} = tileCoord(lat, lon, ppd)
  const tile = tiles.get(key)
  if (!tile) throw Error('Incomplete LOLA level')
  const left = Math.floor(i), top = Math.floor(j), dx = i-left, dy = j-top
  const start = top*STRIDE+left
  const a = tile[start]*(1-dx)+tile[start+1]*dx
  const b = tile[start+STRIDE]*(1-dx)+tile[start+STRIDE+1]*dx
  return .5 * (a*(1-dy)+b*dy)
}

async function decode(bytes: ArrayBuffer, expected?: string) {
  if (bytes.byteLength !== STRIDE**2 * 2) throw Error('Wrong LOLA tile length')
  if (expected) {
    if (!globalThis.crypto?.subtle) throw Error('Use localhost or HTTPS to check tile hashes')
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    const hash = Array.from(digest, v => v.toString(16).padStart(2,'0')).join('')
    if (hash !== expected.toLowerCase()) throw Error('LOLA checksum failed')
  }
  const data = new DataView(bytes), tile = new Int16Array(STRIDE**2)
  for (let i=0; i<tile.length; i++) tile[i] = data.getInt16(i*2, true)
  return tile
}

async function request<T>(path: string, signal: AbortSignal, parse: (r: Response) => Promise<T>) {
  const controller = new AbortController()
  const abort = () => controller.abort()
  if (signal.aborted) abort()
  signal.addEventListener('abort', abort)
  const timeout = setTimeout(abort, 15_000)
  try {
    const r = await fetch('./lola/'+path, {
      signal: controller.signal, mode: 'same-origin', redirect: 'error', cache: 'no-cache',
    })
    if (!r.ok) throw Error('LOLA unavailable (' + r.status + ')')
    return await parse(r)
  } catch (error) {
    if (controller.signal.aborted && !signal.aborted) throw Error('LOLA request timed out')
    throw error
  } finally {
    clearTimeout(timeout)
    signal.removeEventListener('abort', abort)
  }
}

/** Per viewer cache. Reload the page if the locally served DEM changes. */
export function lolaReader(local?:(path:string)=>Promise<Response>) {
  async function load<T>(path:string,signal:AbortSignal,parse:(r:Response)=>Promise<T>) {
    if (!local) return request(path,signal,parse)
    const response=await local(path)
    if(signal.aborted) throw Error('Cancelled')
    if(!response.ok) throw Error('Offline terrain example is missing')
    return parse(response)
  }
  const cache: TileSet = new Map()
  let manifest: Manifest | undefined

  async function open(signal: AbortSignal) {
    if (!manifest) manifest = parseManifest(await load('manifest.json', signal, r => r.json()))
    return manifest.ppd
  }

  async function read(keys: Set<string>, signal: AbortSignal) {
    if (!manifest) throw Error('Missing LOLA manifest')
    if (keys.size > REQUEST_LIMIT) throw Error('Polar tile limit')
    const index = manifest.tiles
    const queue = [...keys]
    if (index && queue.some(k => !/^[a-f0-9]{64}$/i.test(index[k] ?? ''))) {
      throw Error('Outside exported LOLA coverage')
    }
    const result: TileSet = new Map()
    const group = new AbortController()
    const stop = () => group.abort()
    signal.addEventListener('abort', stop)
    async function worker() {
      while (queue.length) {
        if (signal.aborted || group.signal.aborted) throw Error('Cancelled')
        const key = queue.pop()!
        const tile = cache.get(key) ??
          await decode(await load(key+'.bin', group.signal, r => r.arrayBuffer()), index?.[key])
        cache.delete(key)
        cache.set(key, tile)
        if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!)
        result.set(key, tile)
      }
    }
    try {
      await Promise.all(Array.from({length: Math.min(4,queue.length)}, worker))
      return result
    } finally {
      stop()
      signal.removeEventListener('abort', stop)
    }
  }
  return {open, read}
}
