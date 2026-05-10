import { useOutletContext } from 'react-router-dom'
import { useCallback, useState } from 'react'

const SAMPLE_POINTS = `[
  {
    "metric": "cpu.usage",
    "value": 45.2,
    "tags": { "host": "server-01" }
  },
  {
    "metric": "memory.used",
    "value": 1024,
    "tags": { "host": "server-01", "region": "us-east" }
  }
]`

function notSupportedStatus(status) {
  return status === 405 || status === 501
}

function normalizePoint(raw, index) {
  if (raw == null || typeof raw !== 'object') {
    return {
      ok: false,
      error: `Item ${index}: expected an object.`,
    }
  }

  const metric = typeof raw.metric === 'string' ? raw.metric.trim() : ''
  if (!metric) {
    return { ok: false, error: `Item ${index}: metric is required.` }
  }

  const value = raw.value
  const num =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number(value)
        : NaN
  if (Number.isNaN(num)) {
    return { ok: false, error: `Item ${index}: value must be a number.` }
  }

  let timestamp = raw.timestamp
  if (timestamp === undefined || timestamp === null || timestamp === '') {
    timestamp = Math.floor(Date.now() / 1000)
  } else {
    const t = Number(timestamp)
    if (Number.isNaN(t)) {
      return { ok: false, error: `Item ${index}: timestamp must be numeric.` }
    }
    timestamp = t
  }

  let tags = raw.tags
  if (tags === undefined || tags === null) {
    tags = {}
  } else if (typeof tags !== 'object' || Array.isArray(tags)) {
    return { ok: false, error: `Item ${index}: tags must be an object.` }
  }

  return {
    ok: true,
    payload: { metric, timestamp, value: num, tags },
  }
}

export default function BatchPage() {
  const { loggedFetch } = useOutletContext()

  const [jsonText, setJsonText] = useState(SAMPLE_POINTS)
  const [batchPending, setBatchPending] = useState(false)
  const [parseError, setParseError] = useState(null)
  const [batchSummary, setBatchSummary] = useState(null)

  const [deleteMetric, setDeleteMetric] = useState('')
  const [deletePending, setDeletePending] = useState(false)
  const [deleteMessage, setDeleteMessage] = useState(null)

  const runBatchInsert = useCallback(
    async (e) => {
      e.preventDefault()
      setParseError(null)
      setBatchSummary(null)

      let parsed
      try {
        parsed = JSON.parse(jsonText)
      } catch (err) {
        setParseError(err instanceof Error ? err.message : 'Invalid JSON.')
        return
      }

      if (!Array.isArray(parsed)) {
        setParseError('JSON must be an array of point objects.')
        return
      }

      if (parsed.length === 0) {
        setParseError('Array is empty.')
        return
      }

      let success = 0
      let fail = 0

      setBatchPending(true)
      try {
        for (let i = 0; i < parsed.length; i++) {
          const normalized = normalizePoint(parsed[i], i + 1)
          if (!normalized.ok) {
            fail += 1
            continue
          }

          try {
            const res = await loggedFetch('/api/v1/metrics', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(normalized.payload),
            })
            if (res.ok) success += 1
            else fail += 1
          } catch {
            fail += 1
          }
        }

        setBatchSummary({ success, fail })
      } finally {
        setBatchPending(false)
      }
    },
    [jsonText, loggedFetch],
  )

  const runDelete = useCallback(
    async (e) => {
      e.preventDefault()
      setDeleteMessage(null)

      const m = deleteMetric.trim()
      if (!m) {
        setDeleteMessage({ type: 'error', text: 'Metric name is required.' })
        return
      }

      setDeletePending(true)
      try {
        const path = `/api/v1/metrics/${encodeURIComponent(m)}`
        const res = await loggedFetch(path, { method: 'DELETE' })

        if (res.ok) {
          setDeleteMessage({ type: 'success', text: `Deleted metric “${m}”.` })
          return
        }

        if (notSupportedStatus(res.status)) {
          setDeleteMessage({ type: 'warn', text: 'Not supported yet' })
          return
        }

        let detail = `HTTP ${res.status}`
        try {
          const t = await res.clone().text()
          if (t) detail = t.slice(0, 200)
        } catch {
          /* ignore */
        }
        setDeleteMessage({ type: 'error', text: detail })
      } catch {
        setDeleteMessage({
          type: 'warn',
          text: 'Not supported yet',
        })
      } finally {
        setDeletePending(false)
      }
    },
    [deleteMetric, loggedFetch],
  )

  return (
    <div className="cp-page cp-batch">
      <section className="cp-query-section">
        <h2 className="cp-section-title">Batch insert</h2>
        <form className="cp-form" onSubmit={runBatchInsert}>
          <label className="cp-field">
            <span className="cp-label">JSON array of points</span>
            <textarea
              className="cp-input cp-textarea"
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              spellCheck={false}
              rows={14}
              aria-label="JSON array of points"
            />
          </label>

          {parseError ? <p className="cp-inline-error">{parseError}</p> : null}

          {batchSummary ? (
            <p className="cp-batch-summary" role="status">
              Insert finished: <strong>{batchSummary.success}</strong> succeeded,{' '}
              <strong>{batchSummary.fail}</strong> failed.
            </p>
          ) : null}

          <button
            type="submit"
            className="cp-btn cp-btn-primary"
            disabled={batchPending}
          >
            <span className="cp-play" aria-hidden />
            {batchPending ? 'Inserting…' : 'Batch insert'}
          </button>
        </form>
      </section>

      <section className="cp-query-section">
        <h2 className="cp-section-title">Delete metric</h2>
        <p className="cp-inline-warning">
          Metric deletion may not be supported by this API yet. If the request fails, you will see
          “Not supported yet”.
        </p>
        <form className="cp-form" onSubmit={runDelete}>
          <label className="cp-field">
            <span className="cp-label">Metric name</span>
            <input
              className="cp-input"
              value={deleteMetric}
              onChange={(e) => setDeleteMetric(e.target.value)}
              placeholder="e.g. cpu.usage"
              autoComplete="off"
            />
          </label>

          {deleteMessage ? (
            <p
              className={
                deleteMessage.type === 'success'
                  ? 'cp-inline-success'
                  : deleteMessage.type === 'warn'
                    ? 'cp-inline-warning-strong'
                    : 'cp-inline-error'
              }
              role="status"
            >
              {deleteMessage.text}
            </p>
          ) : null}

          <button
            type="submit"
            className="cp-btn cp-btn-danger"
            disabled={deletePending}
          >
            <span className="cp-play" aria-hidden />
            {deletePending ? 'Deleting…' : 'Delete'}
          </button>
        </form>
      </section>
    </div>
  )
}
