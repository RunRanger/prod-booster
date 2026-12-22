import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Query } from './api.ts'
import { supabase } from './supabase.ts'

type Listener = () => void

const refreshers = new Set<Listener>()
let started = false

/** Eine Verbindung pro Seite meldet jede Änderung, egal von welchem Gerät. */
function start() {
  if (started) return
  started = true

  let timer: ReturnType<typeof setTimeout> | undefined
  // Mehrere Änderungen kurz hintereinander lösen nur ein Neuladen aus.
  const refreshAll = () => {
    clearTimeout(timer)
    timer = setTimeout(() => refreshers.forEach((refresh) => refresh()), 100)
  }

  supabase
    .channel('changes')
    .on('postgres_changes', { event: '*', schema: 'public' }, refreshAll)
    .subscribe((status) => {
      // Nach einem Verbindungsabbruch können Änderungen fehlen.
      if (status === 'SUBSCRIBED') refreshAll()
    })

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshAll()
  })
  window.addEventListener('online', refreshAll)
  setInterval(refreshAll, 60_000)
}

interface Status {
  offline: boolean
  message: string | null
}
let status: Status = { offline: false, message: null }
const statusListeners = new Set<Listener>()
let messageTimer: ReturnType<typeof setTimeout> | undefined

function setStatus(changes: Partial<Status>) {
  status = { ...status, ...changes }
  statusListeners.forEach((listener) => listener())
}

export function useStatus(): Status {
  return useSyncExternalStore(
    (listener) => {
      statusListeners.add(listener)
      return () => statusListeners.delete(listener)
    },
    () => status,
  )
}

/** Führt eine Änderung aus und meldet einen Fehlschlag. */
export async function attempt(action: () => Promise<unknown>): Promise<boolean> {
  try {
    await action()
    return true
  } catch (error) {
    console.error(error)
    clearTimeout(messageTimer)
    setStatus({ message: 'Das wurde nicht gespeichert. Prüfe die Verbindung und versuche es noch einmal.' })
    messageTimer = setTimeout(() => setStatus({ message: null }), 6000)
    return false
  }
}

/** Lädt Daten, hält sie aktuell und zeigt eigene Änderungen sofort an. */
export function useLive<T>(query: Query<T>) {
  const { key } = query
  const [entry, setEntry] = useState<{ key: string; data: T } | null>(null)
  // Noch nicht gespeicherte Änderungen liegen über den Daten und verschwinden bei einem Fehlschlag.
  const [pending, setPending] = useState<((data: T) => T)[]>([])
  const load = useRef(query.load)
  const run = useRef(0)
  const saving = useRef(0)

  const refresh = useCallback(async () => {
    // Während des Speicherns wäre die Antwort veraltet; danach wird ohnehin neu geladen.
    if (saving.current) return
    const current = ++run.current
    try {
      const data = await load.current()
      if (current !== run.current) return
      setEntry({ key, data })
      if (status.offline) setStatus({ offline: false })
    } catch (error) {
      if (current !== run.current) return
      console.error(error)
      setStatus({ offline: true })
    }
  }, [key])

  useEffect(() => {
    load.current = query.load
    start()
    refreshers.add(refresh)
    void refresh()
    return () => {
      refreshers.delete(refresh)
      run.current++
    }
    // `key` beschreibt die Abfrage vollständig.
  }, [refresh])

  const mutate = useCallback(
    async (update: (data: T) => T, action: () => Promise<unknown>) => {
      run.current++
      saving.current++
      setPending((all) => [...all, update])
      const ok = await attempt(action)
      saving.current--
      if (ok) setEntry((e) => e && (e.key === key ? { ...e, data: update(e.data) } : e))
      setPending((all) => all.filter((u) => u !== update))
      void refresh()
      return ok
    },
    [key, refresh],
  )

  const data = entry?.key === key ? pending.reduce((d, update) => update(d), entry.data) : undefined
  return { data, mutate, refresh }
}

/** Aktuelle Zeit, alle 10 Sekunden erneuert. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const update = () => setNow(new Date())
    const timer = setInterval(update, 10_000)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return now
}

/** Ersetzt den Eintrag mit dieser Id. */
export const patch = <T extends { id: number }>(id: number, changes: Partial<T>) => (rows: T[]) =>
  rows.map((row) => (row.id === id ? { ...row, ...changes } : row))
