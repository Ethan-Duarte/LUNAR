// The portable edition loads sibling scripts on demand. A script assigns the
// encoded asset to its own element, so concurrent requests cannot cross-talk.
interface Archive {
  parts: Record<string, string>
  textures: Record<string, string>
}
declare global {
  interface Window { lunarArchive?: Archive }
}

const pending = new Map<string, Promise<Blob>>()
const keyOf = (path: string) => path.replace(/^\.\//, '')

function unpack(key: string, part: string) {
  const script: HTMLScriptElement & { payload?: string } = document.createElement('script')
  script.src = part
  const result = new Promise<Blob>((resolve, reject) => {
    const fail = () => reject(new Error('Cannot open ' + key + '. Extract the entire LUNAR folder first.'))
    script.onerror = fail
    script.onload = () => {
      if (!script.payload) return fail()
      try {
        const binary = atob(script.payload)
        const bytes = new Uint8Array(binary.length)
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
        const type = key.endsWith('.png') ? 'image/png' : key.endsWith('.json') ? 'application/json' : 'application/octet-stream'
        resolve(new Blob([bytes], { type }))
      } catch (error) {
        reject(error)
      }
    }
    document.head.appendChild(script)
  })
  return result.finally(() => {
    pending.delete(key)
    script.remove()
  })
}

export async function readAsset(path: string): Promise<Response> {
  const archive = typeof window !== 'undefined' && window.lunarArchive
  if (!archive) return fetch(path)
  const key = keyOf(path)
  const texture = archive.textures[key]
  if (texture) return fetch(texture)
  const part = archive.parts[key]
  if (!part) throw Error('Missing offline asset: ' + key)
  if (!pending.has(key)) pending.set(key, unpack(key, part))
  return new Response(await pending.get(key))
}

export function textureUrl(path: string) {
  return window.lunarArchive?.textures[keyOf(path)] ?? path
}
