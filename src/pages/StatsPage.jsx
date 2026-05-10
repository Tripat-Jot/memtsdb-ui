import { useOutletContext } from 'react-router-dom'
import { useCallback, useState } from 'react'

function statsNotAvailable(res) {
  return res.status === 404 || res.status === 405 || res.status === 501
}

function parseJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function pickNumericValue(p) {
  if (p == null || typeof p !== 'object') return NaN
  const v = p.value ?? p.v ?? p.val ?? p.pointValue
  if (typeof v === 'number') return v
  if (typeof v === 'string') return Number(v)
  return NaN
}

function deriveStats(items) {
  const nums = []
  for (const p of items) {
    const n = pickNumericValue(p)
    if (typeof n === 'number' && !Number.isNaN(n)) nums.push(n)
  }
  const count = nums.length
  if (count === 0) {
    return { count: 0, min: null, max: null, avg: null }
  }
  let min = nums[0]
  let max = nums[0]
  let sum = 0
  for (const n of nums) {
    if (n < min) min = n
    if (n > max) max = n
    sum += n
  }
  return { count, min, max, avg: sum / count }
}

async function fetchQueryItems(loggedFetch, metric, sizeLimit = 10000) {
  const endSec = Math.floor(Date.now() / 1000)
  const startSec = endSec - 24 * 60 * 60
  const params = new URLSearchParams()
  params.set('metric', metric)
  params.set('start', String(startSec))
  params.set('end', String(endSec))
  params.set('page', '0')
  params.set('size', String(sizeLimit))

  const res = await loggedFetch(`/api/v1/query?${params.toString()}`)
  const text = await res.text()
  const data = parseJson(text)
  const items = Array.isArray(data?.items)
    ? data.items
    : Array.isArray(data)
      ? data
      : []
  const capped = items.length >= sizeLimit
  return { res, items, capped, queryErrorText: res.ok ? null : text.slice(0, 280) }
}

export default function StatsPage() {
  const { loggedFetch } = useOutletContext()

  const [globalPending, setGlobalPending] = useState(false)
  const [globalMsg, setGlobalMsg] = useState(null)
  const [globalBody, setGlobalBody] = useState(null)

  const [metricName, setMetricName] = useState('')
  const [metricPending, setMetricPending] = useState(false)
  const [metricResult, setMetricResult] = useState(null)

  const fetchGlobalStats = useCallback(
    async (e) => {
      e.preventDefault()
      setGlobalMsg(null)
      setGlobalBody(null)
      setGlobalPending(true)
      try {
        const res = await loggedFetch('/api/v1/stats')
        if (statsNotAvailable(res)) {
          setGlobalMsg({ type: 'na', text: 'not available' })
          return
        }
        if (!res.ok) {
          const t = await res.clone().text().catch(() => '')
          setGlobalMsg({
            type: 'err',
            text: t?.slice(0, 240) || `HTTP ${res.status}`,
          })
          return
        }
        const text = await res.text()
        const parsed = parseJson(text)
        setGlobalBody(
          parsed != null ? JSON.stringify(parsed, null, 2) : text,
        )
        setGlobalMsg({ type: 'ok', text: 'Loaded database stats.' })
      } catch {
        setGlobalMsg({ type: 'na', text: 'not available' })
      } finally {
        setGlobalPending(false)
      }
    },
    [loggedFetch],
  )

  const fetchMetricStats = useCallback(
    async (e) => {
      e.preventDefault()
      setMetricResult(null)

      const m = metricName.trim()
      if (!m) {
        setMetricResult({
          kind: 'error',
          message: 'Metric name is required.',
        })
        return
      }

      setMetricPending(true)
      try {
        const path = `/api/v1/stats/${encodeURIComponent(m)}`
        const res = await loggedFetch(path)

        if (res.ok) {
          const text = await res.text()
          const parsed = parseJson(text)
          setMetricResult({
            kind: 'api',
            metric: m,
            raw: parsed != null ? JSON.stringify(parsed, null, 2) : text,
          })
          return
        }

        if (statsNotAvailable(res)) {
          const { res: qRes, items, capped, queryErrorText } = await fetchQueryItems(
            loggedFetch,
            m,
          )
          if (!qRes.ok && items.length === 0) {
            setMetricResult({
              kind: 'error',
              message:
                queryErrorText ||
                `Could not load points for derived stats (HTTP ${qRes.status}).`,
            })
            return
          }
          const derived = deriveStats(items)
          setMetricResult({
            kind: 'derived',
            metric: m,
            derived,
            truncated: capped,
            queriedPoints: items.length,
          })
          return
        }

        const t = await res.clone().text().catch(() => '')
        setMetricResult({
          kind: 'error',
          message: t?.slice(0, 240) || `HTTP ${res.status}`,
        })
      } catch {
        try {
          const { res: qRes, items, capped, queryErrorText } = await fetchQueryItems(
            loggedFetch,
            m,
          )
          if (!qRes.ok && items.length === 0) {
            setMetricResult({
              kind: 'error',
              message:
                queryErrorText ||
                `Could not load points for derived stats (HTTP ${qRes.status}).`,
            })
            return
          }
          const derived = deriveStats(items)
          setMetricResult({
            kind: 'derived',
            metric: m,
            derived,
            truncated: capped,
            queriedPoints: items.length,
          })
        } catch {
          setMetricResult({
            kind: 'error',
            message: 'Request failed. See Response Log.',
          })
        }
      } finally {
        setMetricPending(false)
      }
    },
    [loggedFetch, metricName],
  )

  return (
    <div className="cp-page cp-stats">
      <section className="cp-query-section">
        <h2 className="cp-section-title">Database stats</h2>
        <form className="cp-form" onSubmit={fetchGlobalStats}>
          {globalMsg ? (
            <p
              className={
                globalMsg.type === 'ok'
                  ? 'cp-inline-success'
                  : globalMsg.type === 'na'
                    ? 'cp-inline-warning-strong'
                    : 'cp-inline-error'
              }
              role="status"
            >
              {globalMsg.text}
            </p>
          ) : null}
          {globalBody ? (
            <pre className="cp-stats-pre">{globalBody}</pre>
          ) : null}
          <button
            type="submit"
            className="cp-btn cp-btn-orange"
            disabled={globalPending}
          >
            <span className="cp-play" aria-hidden />
            {globalPending ? 'Loading…' : 'Fetch stats'}
          </button>
        </form>
      </section>

      <section className="cp-query-section">
        <h2 className="cp-section-title">Metric stats</h2>
        <form className="cp-form" onSubmit={fetchMetricStats}>
          <label className="cp-field">
            <span className="cp-label">Metric name</span>
            <input
              className="cp-input"
              value={metricName}
              onChange={(e) => setMetricName(e.target.value)}
              placeholder="e.g. cpu.usage"
              autoComplete="off"
            />
          </label>

          {metricResult?.kind === 'error' ? (
            <p className="cp-inline-error">{metricResult.message}</p>
          ) : null}

          {metricResult?.kind === 'api' ? (
            <pre className="cp-stats-pre">{metricResult.raw}</pre>
          ) : null}

          {metricResult?.kind === 'derived' ? (
            <div className="cp-derived-stats">
              <p className="cp-hint">
                No dedicated metric-stats response from the API; computed from the last 24 hours of
                query data
                {metricResult.truncated ? ' (results may be capped).' : '.'}
              </p>
              <dl className="cp-derived-grid">
                <dt>Metric</dt>
                <dd>{metricResult.metric}</dd>
                <dt>Count</dt>
                <dd>{metricResult.derived.count}</dd>
                <dt>Min</dt>
                <dd>
                  {metricResult.derived.min != null
                    ? String(metricResult.derived.min)
                    : '—'}
                </dd>
                <dt>Max</dt>
                <dd>
                  {metricResult.derived.max != null
                    ? String(metricResult.derived.max)
                    : '—'}
                </dd>
                <dt>Avg</dt>
                <dd>
                  {metricResult.derived.avg != null
                    ? String(
                        Number(metricResult.derived.avg.toPrecision(15)),
                      )
                    : '—'}
                </dd>
              </dl>
            </div>
          ) : null}

          <button
            type="submit"
            className="cp-btn cp-btn-outline"
            disabled={metricPending}
          >
            <span className="cp-play" aria-hidden />
            {metricPending ? 'Loading…' : 'Metric stats'}
          </button>
        </form>
      </section>
    </div>
  )
}
