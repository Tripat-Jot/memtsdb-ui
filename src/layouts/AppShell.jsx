import { NavLink, Outlet } from 'react-router-dom'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createLoggedFetch } from '../api/http.js'
import { useBaseUrl } from '../state/useBaseUrl.js'
import { useResponseLog } from '../state/useResponseLog.js'

const tabs = [
  { to: '/insert', label: 'Insert' },
  { to: '/query', label: 'Query' },
  { to: '/batch', label: 'Batch' },
  { to: '/health', label: 'Health' },
  { to: '/stats', label: 'Stats' },
  { to: '/raw', label: 'Raw' },
]

export default function AppShell() {
  const { baseUrl, setBaseUrl } = useBaseUrl()
  const { entries, appendEntry, clearLog } = useResponseLog()
  const [online, setOnline] = useState(false)

  const loggedFetch = useMemo(
    () =>
      createLoggedFetch({
        getBaseUrl: () => baseUrl,
        appendEntry,
      }),
    [baseUrl, appendEntry],
  )

  const pollRef = useRef(null)
  useEffect(() => {
    const poll = async () => {
      const root = baseUrl.replace(/\/$/, '')
      if (!root) {
        setOnline(false)
        return
      }
      try {
        const res = await fetch(`${root}/api/v1/health`, {
          method: 'GET',
          cache: 'no-store',
        })
        setOnline(res.ok)
      } catch {
        setOnline(false)
      }
    }
    poll()
    pollRef.current = window.setInterval(poll, 5000)
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current)
    }
  }, [baseUrl])

  return (
    <div className="cp-shell">
      <header className="cp-header">
        <div className="cp-brand">
          <span className="cp-brand-accent">MemTSDB</span> Control Panel
        </div>
        <div className="cp-base">
          <label className="cp-base-label" htmlFor="base-url-input">
            Base URL
          </label>
          <input
            id="base-url-input"
            className="cp-input cp-base-input"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            spellCheck={false}
          />
        </div>
        <div className={`cp-status ${online ? 'cp-status-on' : 'cp-status-off'}`}>
          <span className="cp-status-dot" aria-hidden />
          {online ? 'Online' : 'Offline'}
        </div>
      </header>

      <div className="cp-body">
        <aside className="cp-sidebar">
          <nav className="cp-tabs" aria-label="Primary">
            {tabs.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  isActive ? 'cp-tab cp-tab-active' : 'cp-tab'
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="cp-sidebar-scroll">
            <Outlet context={{ loggedFetch }} />
          </div>
        </aside>

        <main className="cp-log-panel">
          <div className="cp-log-header">
            <h2 className="cp-log-title">Response log</h2>
            <div className="cp-log-actions">
              <span className="cp-muted">{entries.length} requests</span>
              <button type="button" className="cp-text-btn" onClick={clearLog}>
                Clear
              </button>
            </div>
          </div>
          <div className="cp-log-body">
            {entries.length === 0 ? (
              <div className="cp-log-empty">
                <span className="cp-lightning" aria-hidden />
                <p>Send a request to see the response here</p>
              </div>
            ) : (
              <ul className="cp-log-list">
                {entries.map((e) => (
                  <li key={e.id} className="cp-log-entry">
                    <div className="cp-log-line">
                      <span className="cp-log-method">{e.method}</span>
                      <span className="cp-log-url">{e.url}</span>
                    </div>
                    <div className="cp-log-meta">
                      {e.status != null ? (
                        <span
                          className={
                            e.ok ? 'cp-pill cp-pill-ok' : 'cp-pill cp-pill-bad'
                          }
                        >
                          {e.status}
                        </span>
                      ) : (
                        <span className="cp-pill cp-pill-bad">ERR</span>
                      )}
                      {e.latencyMs != null ? (
                        <span className="cp-muted">{e.latencyMs} ms</span>
                      ) : null}
                      {e.error ? (
                        <span className="cp-inline-error cp-log-err">{e.error}</span>
                      ) : null}
                    </div>
                    {e.responseBody ? (
                      <pre className="cp-log-pre">{e.responseBody}</pre>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
