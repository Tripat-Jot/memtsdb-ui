import { useOutletContext } from 'react-router-dom'
import { useCallback, useState } from 'react'

function listNotAvailable(res) {
  return res.status === 404 || res.status === 405 || res.status === 501
}

export default function HealthPage() {
  const { loggedFetch } = useOutletContext()

  const [healthMsg, setHealthMsg] = useState(null)
  const [healthPending, setHealthPending] = useState(false)

  const [listMsg, setListMsg] = useState(null)
  const [listPending, setListPending] = useState(false)

  const [pingMs, setPingMs] = useState(null)
  const [pingErr, setPingErr] = useState(null)
  const [pingPending, setPingPending] = useState(false)

  const runHealthCheck = useCallback(
    async (e) => {
      e.preventDefault()
      setHealthMsg(null)
      setHealthPending(true)
      try {
        const res = await loggedFetch('/api/v1/health')
        if (res.ok) {
          setHealthMsg({ type: 'ok', text: 'Server responded OK.' })
        } else {
          setHealthMsg({
            type: 'err',
            text: `Health check returned HTTP ${res.status}.`,
          })
        }
      } catch {
        setHealthMsg({
          type: 'err',
          text: 'Request failed. See Response Log.',
        })
      } finally {
        setHealthPending(false)
      }
    },
    [loggedFetch],
  )

  const runListMetrics = useCallback(
    async (e) => {
      e.preventDefault()
      setListMsg(null)
      setListPending(true)
      try {
        const res = await loggedFetch('/api/v1/metrics')
        if (listNotAvailable(res)) {
          setListMsg({ type: 'na', text: 'not available' })
          return
        }
        if (!res.ok) {
          const t = await res.clone().text().catch(() => '')
          setListMsg({
            type: 'err',
            text: t?.slice(0, 200) || `HTTP ${res.status}`,
          })
          return
        }
        const text = await res.text()
        let summary = 'Received response.'
        try {
          const data = JSON.parse(text)
          if (Array.isArray(data)) {
            summary = `${data.length} metric(s) returned.`
          } else if (data && typeof data === 'object' && Array.isArray(data.metrics)) {
            summary = `${data.metrics.length} metric(s) returned.`
          } else if (data && typeof data === 'object' && typeof data.total === 'number') {
            summary = `Total: ${data.total}.`
          }
        } catch {
          /* keep generic */
        }
        setListMsg({ type: 'ok', text: summary })
      } catch {
        setListMsg({ type: 'na', text: 'not available' })
      } finally {
        setListPending(false)
      }
    },
    [loggedFetch],
  )

  const runPing = useCallback(
    async (e) => {
      e.preventDefault()
      setPingMs(null)
      setPingErr(null)
      setPingPending(true)
      try {
        const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now()
        const res = await loggedFetch('/api/v1/health')
        const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now()
        const ms = Math.round(t1 - t0)
        if (res.ok) {
          setPingMs(ms)
        } else {
          setPingErr(`HTTP ${res.status} (${ms} ms)`)
        }
      } catch {
        setPingErr('Request failed. See Response Log.')
      } finally {
        setPingPending(false)
      }
    },
    [loggedFetch],
  )

  return (
    <div className="cp-page cp-health">
      <h2 className="cp-section-title">Health &amp; diagnostics</h2>
      <p className="cp-hint cp-health-lead">
        Check if the server is alive, measure latency, and inspect available metrics.
      </p>

      <div className="cp-health-actions">
        <form onSubmit={runHealthCheck}>
          {healthMsg ? (
            <p
              className={
                healthMsg.type === 'ok' ? 'cp-inline-success' : 'cp-inline-error'
              }
              role="status"
            >
              {healthMsg.text}
            </p>
          ) : null}
          <button
            type="submit"
            className="cp-btn cp-btn-primary"
            disabled={healthPending}
          >
            <span className="cp-play" aria-hidden />
            {healthPending ? 'Checking…' : 'Health check'}
          </button>
        </form>

        <form onSubmit={runListMetrics}>
          {listMsg ? (
            <p
              className={
                listMsg.type === 'ok'
                  ? 'cp-inline-success'
                  : listMsg.type === 'na'
                    ? 'cp-inline-warning-strong'
                    : 'cp-inline-error'
              }
              role="status"
            >
              {listMsg.text}
            </p>
          ) : null}
          <button
            type="submit"
            className="cp-btn cp-btn-outline"
            disabled={listPending}
          >
            <span className="cp-play" aria-hidden />
            {listPending ? 'Loading…' : 'List all metrics'}
          </button>
        </form>

        <form onSubmit={runPing}>
          {pingMs != null ? (
            <p className="cp-inline-success" role="status">
              Latency: <strong>{pingMs} ms</strong>
            </p>
          ) : null}
          {pingErr ? <p className="cp-inline-error">{pingErr}</p> : null}
          <button
            type="submit"
            className="cp-btn cp-btn-outline"
            disabled={pingPending}
          >
            <span className="cp-play" aria-hidden />
            {pingPending ? 'Pinging…' : 'Ping (latency)'}
          </button>
        </form>
      </div>
    </div>
  )
}
