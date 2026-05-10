import { useCallback, useEffect, useState } from 'react'

const STORAGE_KEY = 'memtsdb-base-url'

function normalizeUrl(raw) {
  const s = String(raw ?? '').trim()
  if (!s) return ''
  try {
    const u = new URL(s.includes('://') ? s : `https://${s}`)
    return u.origin + u.pathname.replace(/\/$/, '')
  } catch {
    return s.replace(/\/$/, '')
  }
}

export function useBaseUrl() {
  const envDefault =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
      ? String(import.meta.env.VITE_API_BASE_URL).trim()
      : ''

  const [baseUrl, setBaseUrlState] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) return normalizeUrl(stored)
    } catch {
      /* ignore */
    }
    return normalizeUrl(envDefault)
  })

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, baseUrl)
    } catch {
      /* ignore */
    }
  }, [baseUrl])

  const setBaseUrl = useCallback((next) => {
    setBaseUrlState(normalizeUrl(next))
  }, [])

  return { baseUrl, setBaseUrl }
}
