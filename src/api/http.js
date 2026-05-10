/**
 * @param {{ getBaseUrl: () => string; appendEntry: (e: Record<string, unknown>) => void }} opts
 */
export function createLoggedFetch({ getBaseUrl, appendEntry }) {
  /**
   * @param {string} pathOrUrl - Absolute URL or path appended to base (paths should start with `/`)
   * @param {RequestInit} [init]
   */
  return async function loggedFetch(pathOrUrl, init = {}) {
    const base = getBaseUrl().replace(/\/$/, '')
    let url = pathOrUrl
    if (!/^https?:\/\//i.test(pathOrUrl)) {
      const path = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`
      url = `${base}${path}`
    }

    const method = (init.method || 'GET').toUpperCase()
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now()

    try {
      const res = await fetch(url, init)
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now()
      const latencyMs = Math.round(t1 - t0)
      let text = ''
      try {
        text = await res.clone().text()
      } catch {
        text = ''
      }

      appendEntry({
        method,
        url,
        status: res.status,
        latencyMs,
        ok: res.ok,
        responseBody: formatBodyPreview(text),
      })

      return res
    } catch (err) {
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now()
      const latencyMs = Math.round(t1 - t0)
      const message = err instanceof Error ? err.message : String(err)

      appendEntry({
        method,
        url,
        status: null,
        latencyMs,
        ok: false,
        error: message,
        responseBody: '',
      })

      throw err
    }
  }
}

function formatBodyPreview(text, max = 48_000) {
  if (!text) return ''
  if (text.length <= max) return text
  return `${text.slice(0, max)}\n… [truncated ${text.length - max} chars]`
}
