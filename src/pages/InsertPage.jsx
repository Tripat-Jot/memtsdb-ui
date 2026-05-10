import { useOutletContext } from 'react-router-dom'
import { useCallback, useState } from 'react'

function emptyTagRow() {
  return { key: '', value: '' }
}

export default function InsertPage() {
  const { loggedFetch } = useOutletContext()

  const [metric, setMetric] = useState('')
  const [valueStr, setValueStr] = useState('')
  const [timestampLocal, setTimestampLocal] = useState('')
  const [tags, setTags] = useState([emptyTagRow()])
  const [pending, setPending] = useState(false)
  const [feedback, setFeedback] = useState(null)

  const addTagRow = useCallback(() => {
    setTags((prev) => [...prev, emptyTagRow()])
  }, [])

  const removeTagRow = useCallback((index) => {
    setTags((prev) =>
      prev.length <= 1 ? [emptyTagRow()] : prev.filter((_, i) => i !== index),
    )
  }, [])

  const updateTagRow = useCallback((index, field, v) => {
    setTags((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: v } : row)),
    )
  }, [])

  const onSubmit = useCallback(
    async (e) => {
      e.preventDefault()
      setFeedback(null)

      const m = metric.trim()
      if (!m) {
        setFeedback({ type: 'error', message: 'Metric name is required.' })
        return
      }

      const valueNum = Number(valueStr)
      if (valueStr.trim() === '' || Number.isNaN(valueNum)) {
        setFeedback({ type: 'error', message: 'Value is required and must be a number.' })
        return
      }

      const tagsObj = {}
      for (const row of tags) {
        const k = row.key.trim()
        if (k) tagsObj[k] = row.value
      }

      const timestampSec =
        timestampLocal.trim() === ''
          ? Math.floor(Date.now() / 1000)
          : Math.floor(new Date(timestampLocal).getTime() / 1000)

      const payload = {
        metric: m,
        timestamp: timestampSec,
        value: valueNum,
        tags: tagsObj,
      }

      setPending(true)
      try {
        const res = await loggedFetch('/api/v1/metrics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        if (res.ok) {
          setFeedback({ type: 'success', message: 'Point inserted successfully.' })
        } else {
          let detail = `HTTP ${res.status}`
          try {
            const t = await res.clone().text()
            if (t) detail = t.slice(0, 280)
          } catch {
            /* ignore */
          }
          setFeedback({ type: 'error', message: detail })
        }
      } catch {
        setFeedback({
          type: 'error',
          message: 'Request failed. See Response Log for details.',
        })
      } finally {
        setPending(false)
      }
    },
    [loggedFetch, metric, valueStr, tags, timestampLocal],
  )

  return (
    <div className="cp-page">
      <h2 className="cp-section-title">Insert data point</h2>
      <form className="cp-form" onSubmit={onSubmit}>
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

        <label className="cp-field">
          <span className="cp-label">
            Value <span className="cp-req">*</span>
          </span>
          <input
            className="cp-input"
            type="text"
            inputMode="decimal"
            value={valueStr}
            onChange={(e) => setValueStr(e.target.value)}
            placeholder="e.g. 72.5"
          />
        </label>

        <label className="cp-field">
          <span className="cp-label">Timestamp</span>
          <input
            className="cp-input"
            type="datetime-local"
            value={timestampLocal}
            onChange={(e) => setTimestampLocal(e.target.value)}
          />
          <span className="cp-hint">Leave blank to use current time (epoch seconds).</span>
        </label>

        <div className="cp-field">
          <span className="cp-label">Tags (key-value)</span>
          <div className="cp-tag-rows">
            {tags.map((row, i) => (
              <div key={i} className="cp-tag-row">
                <input
                  className="cp-input"
                  placeholder="key"
                  value={row.key}
                  onChange={(e) => updateTagRow(i, 'key', e.target.value)}
                  autoComplete="off"
                />
                <input
                  className="cp-input"
                  placeholder="value"
                  value={row.value}
                  onChange={(e) => updateTagRow(i, 'value', e.target.value)}
                  autoComplete="off"
                />
                <button
                  type="button"
                  className="cp-icon-btn"
                  onClick={() => removeTagRow(i)}
                  aria-label="Remove tag row"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="cp-link-btn" onClick={addTagRow}>
            + Add tag
          </button>
        </div>

        {feedback ? (
          <p
            className={
              feedback.type === 'success' ? 'cp-inline-success' : 'cp-inline-error'
            }
            role="status"
          >
            {feedback.message}
          </p>
        ) : null}

        <button type="submit" className="cp-btn cp-btn-primary" disabled={pending}>
          <span className="cp-play" aria-hidden />
          {pending ? 'Inserting…' : 'Insert'}
        </button>
      </form>
    </div>
  )
}
