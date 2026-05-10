import { useCallback, useState } from 'react'

function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

const MAX_ENTRIES = 200

/**
 * @typedef {{
 *   method: string;
 *   url: string;
 *   status: number | null;
 *   latencyMs: number | null;
 *   ok?: boolean;
 *   error?: string;
 *   responseBody: string;
 * }} ResponseLogEntryInput
 */

export function useResponseLog() {
  const [entries, setEntries] = useState([])

  const appendEntry = useCallback((/** @type {ResponseLogEntryInput} */ entry) => {
    setEntries((prev) => {
      const row = { id: newId(), ts: Date.now(), ...entry }
      return [row, ...prev].slice(0, MAX_ENTRIES)
    })
  }, [])

  const clearLog = useCallback(() => {
    setEntries([])
  }, [])

  return { entries, appendEntry, clearLog }
}
