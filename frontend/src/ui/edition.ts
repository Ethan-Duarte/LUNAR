/** Only a build-time HTTPS origin can be a destination. No URL overrides. */
export function fullViewer(raw: string | undefined, here: string) {
  if (!raw?.trim()) return ''
  try {
    const url = new URL(raw.trim())
    if (url.protocol !== 'https:' || url.origin === here || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash || url.port ||
        !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(url.hostname)) return ''
    return url.origin
  } catch { return '' }
}
