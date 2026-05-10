import { useOutletContext } from 'react-router-dom'
import { useCallback, useState } from 'react'

function parseHeaderLines(text) {
  const headers = {}
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const colon = trimmed.indexOf(':')
    if (colon === -1) continue
    const name = trimmed.slice(0, colon).trim()
    const value = trimmed.slice(colon + 1).trim()
    if (name) headers[name] = value
  }
  return headers
}

function hasContentType(headers) {
  return Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')
}

export default function RawPage() {
  const { loggedFetch } = useOutletContext()

  const [method, setMethod] = useState('GET')
  const [path, setPath] = useState('/api/v1/metrics')
  const [body, setBody] = useState('')
  const [extraHeaders, setExtraHeaders] = useState('')
  const [pending, setPending] = useState(false)

  const onSubmit = useCallback(
    async (e) => {
      e.preventDefault()
      const route = path.trim() ? path.trim() : '/api/v1/metrics'
      const normalizedPath = route.startsWith('/') ? route : `/${route}`

      const headers = parseHeaderLines(extraHeaders)
      const bodyTrim = body.trim()
      const methodUpper = method.toUpperCase()
      const mayHaveBody =
        bodyTrim.length > 0 && methodUpper !== 'GET'

      if (mayHaveBody && !hasContentType(headers)) {
        headers['Content-Type'] = 'application/json'
      }

      /** @type {RequestInit} */
      const init = {
        method: methodUpper,
        headers,
      }
      if (mayHaveBody) {
        init.body = bodyTrim
      }

      setPending(true)
      try {
        await loggedFetch(normalizedPath, init)
      } catch {
        /* Response Log records failure via http.js */
      } finally {
        setPending(false)
      }
    },
    [body, extraHeaders, loggedFetch, method, path],
  )

  return (
    <div className="cp-page cp-raw">
      <h2 className="cp-section-title">Raw</h2>
      <form className="cp-form" onSubmit={onSubmit}>
        <label className="cp-field">
          <span className="cp-label">Method</span>
          <select
            className="cp-input cp-select"
            value={method}
            onChange={(e) => setMethod(e.target.value)}
          >
            <option value="GET">GET</option>
            <option value="POST">POST</option>
            <option value="PUT">PUT</option>
            <option value="DELETE">DELETE</option>
          </select>
        </label>

        <label className="cp-field">
          <span className="cp-label">Path (appended to base URL)</span>
          <input
            className="cp-input"
            value={path}
            onChange={(e) => setPath(e.target.value)}
            spellCheck={false}
            placeholder="/api/v1/metrics"
          />
        </label>

        <label className="cp-field">
          <span className="cp-label">Body (JSON, optional)</span>
          <textarea
            className="cp-input cp-textarea cp-textarea-md"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            spellCheck={false}
            rows={8}
            placeholder='{"key":"value"}'
          />
        </label>

        <label className="cp-field">
          <span className="cp-label">Extra headers (one per line, Key: Value)</span>
          <textarea
            className="cp-input cp-textarea cp-textarea-sm"
            value={extraHeaders}
            onChange={(e) => setExtraHeaders(e.target.value)}
            spellCheck={false}
            rows={5}
            placeholder="X-Custom: foo"
          />
        </label>

        <button type="submit" className="cp-btn cp-btn-primary" disabled={pending}>
          <span className="cp-play" aria-hidden />
          {pending ? 'Sending…' : 'Send'}
        </button>
      </form>
    </div>
  )
}
