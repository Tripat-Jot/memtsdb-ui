import { useOutletContext } from 'react-router-dom'
import { useCallback, useMemo, useState } from 'react'

function emptyTagFilter() {
  return { key: '', value: '' }
}

function datetimeLocalToEpochSeconds(value) {
  if (!value || !String(value).trim()) return null
  return Math.floor(new Date(value).getTime() / 1000)
}

function defaultRange15Min() {
  const end = Math.floor(Date.now() / 1000)
  const start = end - 15 * 60
  return { start, end }
}

function pickTimestampMs(point) {
  if (point == null) return 0
  const raw =
    point.timestampMs ??
    point.timestamp ??
    point.epochMs ??
    point.timeMs ??
    point.epochSecond ??
    point.epochSeconds ??
    point.ts ??
    point.t
  if (raw == null) return 0
  const n = Number(raw)
  if (Number.isNaN(n)) return 0
  if (n < 1e11) return n * 1000
  return n
}

function formatTs(ms) {
  if (!ms) return '—'
  try {
    return new Date(ms).toISOString()
  } catch {
    return String(ms)
  }
}

function parseQueryPayload(text) {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export default function QueryPage() {
  const { loggedFetch } = useOutletContext()

  const [metric, setMetric] = useState('')
  const [startLocal, setStartLocal] = useState('')
  const [endLocal, setEndLocal] = useState('')
  const [aggregation, setAggregation] = useState('none')
  const [tagFilters, setTagFilters] = useState([emptyTagFilter()])
  const [limitStr, setLimitStr] = useState('100')

  const [rangeLoading, setRangeLoading] = useState(false)
  const [rangeError, setRangeError] = useState(null)
  const [rangeRows, setRangeRows] = useState([])
  const [rangeCount, setRangeCount] = useState(null)

  const [latestMetric, setLatestMetric] = useState('')
  const [latestLoading, setLatestLoading] = useState(false)
  const [latestError, setLatestError] = useState(null)
  const [latestPoint, setLatestPoint] = useState(null)

  const addFilterRow = useCallback(() => {
    setTagFilters((prev) => [...prev, emptyTagFilter()])
  }, [])

  const removeFilterRow = useCallback((index) => {
    setTagFilters((prev) =>
      prev.length <= 1 ? [emptyTagFilter()] : prev.filter((_, i) => i !== index),
    )
  }, [])

  const updateFilterRow = useCallback((index, field, v) => {
    setTagFilters((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: v } : row)),
    )
  }, [])

  const limitNum = useMemo(() => {
    const n = Number(limitStr)
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 100
  }, [limitStr])

  const runRangeQuery = useCallback(
    async (e) => {
      e.preventDefault()
      setRangeError(null)
      setRangeRows([])
      setRangeCount(null)

      const m = metric.trim()
      if (!m) {
        setRangeError('Metric name is required.')
        return
      }

      let startSec = datetimeLocalToEpochSeconds(startLocal)
      let endSec = datetimeLocalToEpochSeconds(endLocal)
      if (startSec == null || endSec == null) {
        const d = defaultRange15Min()
        startSec = d.start
        endSec = d.end
      }

      const params = new URLSearchParams()
      params.set('metric', m)
      params.set('start', String(startSec))
      params.set('end', String(endSec))
      params.set('page', '0')
      params.set('size', String(limitNum))

      const tagObj = {}
      for (const row of tagFilters) {
        const k = row.key.trim()
        if (k) tagObj[k] = row.value
      }
      if (Object.keys(tagObj).length > 0) {
        params.set('tags', JSON.stringify(tagObj))
      }

      const qs = params.toString()
      setRangeLoading(true)
      try {
        const res = await loggedFetch(`/api/v1/query?${qs}`)
        const text = await res.text()
        const data = parseQueryPayload(text)

        const items = Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data)
            ? data
            : []

        const total =
          data?.page?.totalMatched ??
          data?.meta?.totalMatched ??
          items.length

        setRangeRows(items)
        setRangeCount(typeof total === 'number' ? total : items.length)
        if (!res.ok) {
          setRangeError(text?.slice(0, 240) || `HTTP ${res.status}`)
        }
      } catch {
        setRangeError('Request failed. See Response Log.')
      } finally {
        setRangeLoading(false)
      }
    },
    [loggedFetch, metric, startLocal, endLocal, limitNum, tagFilters],
  )

  const runLatest = useCallback(
    async (e) => {
      e.preventDefault()
      setLatestError(null)
      setLatestPoint(null)

      const m = latestMetric.trim()
      if (!m) {
        setLatestError('Metric name is required.')
        return
      }

      const endSec = Math.floor(Date.now() / 1000)
      const startSec = endSec - 24 * 60 * 60

      const params = new URLSearchParams()
      params.set('metric', m)
      params.set('start', String(startSec))
      params.set('end', String(endSec))
      params.set('page', '0')
      params.set('size', '10000')

      const qs = params.toString()
      setLatestLoading(true)
      try {
        const res = await loggedFetch(`/api/v1/query?${qs}`)
        const text = await res.text()
        const data = parseQueryPayload(text)
        const items = Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data)
            ? data
            : []

        if (!res.ok) {
          setLatestError(text?.slice(0, 240) || `HTTP ${res.status}`)
          return
        }

        let best = null
        let bestTs = -Infinity
        for (const p of items) {
          const ts = pickTimestampMs(p)
          if (ts >= bestTs) {
            bestTs = ts
            best = p
          }
        }

        setLatestPoint(best)
        if (!best) {
          setLatestError('No points in the last 24 hours.')
        }
      } catch {
        setLatestError('Request failed. See Response Log.')
      } finally {
        setLatestLoading(false)
      }
    },
    [latestMetric, loggedFetch],
  )

  return (
    <div className="cp-page cp-query">
      <section className="cp-query-section">
        <h2 className="cp-section-title">Query time range</h2>
        <form className="cp-form" onSubmit={runRangeQuery}>
          <label className="cp-field">
            <span className="cp-label">
              Metric name <span className="cp-req">*</span>
            </span>
            <input
              className="cp-input"
              value={metric}
              onChange={(e) => setMetric(e.target.value)}
              placeholder="e.g. cpu.usage"
              autoComplete="off"
            />
          </label>

          <div className="cp-field-row">
            <label className="cp-field">
              <span className="cp-label">Start time</span>
              <input
                className="cp-input"
                type="datetime-local"
                value={startLocal}
                onChange={(e) => setStartLocal(e.target.value)}
              />
            </label>
            <label className="cp-field">
              <span className="cp-label">End time</span>
              <input
                className="cp-input"
                type="datetime-local"
                value={endLocal}
                onChange={(e) => setEndLocal(e.target.value)}
              />
            </label>
          </div>
          <p className="cp-hint">
            If start/end are empty, the last 15 minutes are used (epoch seconds).
          </p>

          <label className="cp-field">
            <span className="cp-label">Aggregation</span>
            <select
              className="cp-input cp-select"
              value={aggregation}
              onChange={(e) => setAggregation(e.target.value)}
            >
              <option value="none">None (raw)</option>
              <option value="avg">Average (UI only — not sent)</option>
              <option value="max">Max (UI only — not sent)</option>
            </select>
          </label>

          <div className="cp-field">
            <span className="cp-label">Filter tags</span>
            <div className="cp-tag-rows">
              {tagFilters.map((row, i) => (
                <div key={i} className="cp-tag-row">
                  <input
                    className="cp-input"
                    placeholder="key"
                    value={row.key}
                    onChange={(e) => updateFilterRow(i, 'key', e.target.value)}
                  />
                  <input
                    className="cp-input"
                    placeholder="value"
                    value={row.value}
                    onChange={(e) => updateFilterRow(i, 'value', e.target.value)}
                  />
                  <button
                    type="button"
                    className="cp-icon-btn"
                    onClick={() => removeFilterRow(i)}
                    aria-label="Remove filter row"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <button type="button" className="cp-link-btn" onClick={addFilterRow}>
              + Add tag filter
            </button>
          </div>

          <label className="cp-field">
            <span className="cp-label">Limit (size)</span>
            <input
              className="cp-input"
              type="number"
              min={1}
              value={limitStr}
              onChange={(e) => setLimitStr(e.target.value)}
              placeholder="100"
            />
          </label>

          {rangeError ? <p className="cp-inline-error">{rangeError}</p> : null}

          <button type="submit" className="cp-btn cp-btn-query" disabled={rangeLoading}>
            <span className="cp-play" aria-hidden />
            {rangeLoading ? 'Querying…' : 'Query'}
          </button>
        </form>

        <div className="cp-results">
          <div className="cp-results-meta">
            <strong>Count:</strong>{' '}
            {rangeCount != null ? rangeCount : rangeRows.length ? rangeRows.length : '—'}
          </div>
          {rangeRows.length > 0 ? (
            <div className="cp-table-wrap">
              <table className="cp-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Value</th>
                    <th>Tags</th>
                  </tr>
                </thead>
                <tbody>
                  {rangeRows.map((row, i) => {
                    const ms = pickTimestampMs(row)
                    const val =
                      row.value ?? row.v ?? row.val ?? row.pointValue ?? '—'
                    const tagCell =
                      row.tags != null
                        ? typeof row.tags === 'object'
                          ? JSON.stringify(row.tags)
                          : String(row.tags)
                        : '—'
                    return (
                      <tr key={i}>
                        <td>{formatTs(ms)}</td>
                        <td>{typeof val === 'number' ? val : String(val)}</td>
                        <td className="cp-table-tags">{tagCell}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </section>

      <section className="cp-query-section">
        <h2 className="cp-section-title">Latest value</h2>
        <form className="cp-form" onSubmit={runLatest}>
          <label className="cp-field">
            <span className="cp-label">Metric name</span>
            <input
              className="cp-input"
              value={latestMetric}
              onChange={(e) => setLatestMetric(e.target.value)}
              placeholder="e.g. cpu.usage"
              autoComplete="off"
            />
          </label>

          {latestError ? <p className="cp-inline-error">{latestError}</p> : null}

          {latestPoint ? (
            <div className="cp-latest-card">
              <div>
                <span className="cp-muted">Time </span>
                <code>{formatTs(pickTimestampMs(latestPoint))}</code>
              </div>
              <div>
                <span className="cp-muted">Value </span>
                <code>
                  {String(
                    latestPoint.value ??
                      latestPoint.v ??
                      latestPoint.val ??
                      '—',
                  )}
                </code>
              </div>
              <div>
                <span className="cp-muted">Tags </span>
                <code className="cp-table-tags">
                  {latestPoint.tags != null
                    ? JSON.stringify(latestPoint.tags)
                    : '—'}
                </code>
              </div>
            </div>
          ) : null}

          <button
            type="submit"
            className="cp-btn cp-btn-outline"
            disabled={latestLoading}
          >
            <span className="cp-play" aria-hidden />
            {latestLoading ? 'Loading…' : 'GET LATEST'}
          </button>
        </form>
      </section>
    </div>
  )
}
