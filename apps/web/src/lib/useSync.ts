import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from './api'
import { toast } from '../components/Toast'

const SAVE_DELAY = 700

type SyncedItem = {
  id: string
  updatedAt?: string
}

function readCache<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

function writeCache<T>(key: string, items: T[]) {
  try {
    localStorage.setItem(key, JSON.stringify(items))
  } catch {
    // storage unavailable
  }
}

/**
 * D1-backed collection with a localStorage cache. `resource` maps to the
 * worker routes: /api/<resource>. Optimistic writes are pushed in the
 * background; edits are debounced per item.
 */
export function useSyncedCollection<T extends SyncedItem>(resource: string, cacheKey: string) {
  const [items, setItems] = useState<T[]>(() => readCache<T>(cacheKey))
  const [ready, setReady] = useState(false)
  const pending = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; item: T }>())
  const dirty = useRef(false)

  useEffect(() => {
    writeCache(cacheKey, items)
  }, [cacheKey, items])

  useEffect(() => {
    let cancelled = false

    api<{ items: T[] }>(`/api/${resource}`)
      .then(async ({ items: server }) => {
        if (cancelled) return
        // The user already changed something while we were fetching.
        if (dirty.current) {
          setReady(true)
          return
        }

        const local = readCache<T>(cacheKey)
        const serverById = new Map(server.map((item) => [item.id, item]))
        const merged = new Map(serverById)

        for (const item of local) {
          const existing = merged.get(item.id)
          if (!existing || (item.updatedAt ?? '') > (existing.updatedAt ?? '')) merged.set(item.id, item)
        }
        setItems([...merged.values()])

        // Heal anything the server has never seen (first sync, offline captures)
        // and push local versions that are newer.
        for (const item of local) {
          const onServer = serverById.get(item.id)
          if (!onServer) {
            void api(`/api/${resource}`, { method: 'POST', body: JSON.stringify(item) }).catch(() => undefined)
          } else if ((item.updatedAt ?? '') > (onServer.updatedAt ?? '')) {
            queueSave(item)
          }
        }

        setReady(true)
      })
      .catch(() => setReady(true))

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resource, cacheKey])

  // Send anything still debounced when the page unmounts.
  useEffect(() => {
    const saves = pending.current
    return () => {
      for (const { timer, item } of saves.values()) {
        clearTimeout(timer)
        void api(`/api/${resource}/${item.id}`, {
          method: 'PUT',
          body: JSON.stringify(item),
          keepalive: true,
        }).catch(() => undefined)
      }
      saves.clear()
    }
  }, [resource])

  function reportIfUnexpected(error: unknown) {
    // Signed out: the auth guard handles it.
    if (error instanceof ApiError && error.status === 401) return
    toast({
      title: 'Couldn’t sync',
      description: 'Your changes are saved on this device and will retry.',
      variant: 'error',
    })
  }

  async function pushItem(item: T) {
    try {
      await api(`/api/${resource}/${item.id}`, { method: 'PUT', body: JSON.stringify(item) })
    } catch (error) {
      // The row never reached the server (offline create, older cache): upload it.
      if (error instanceof ApiError && error.status === 404) {
        try {
          await api(`/api/${resource}`, { method: 'POST', body: JSON.stringify(item) })
        } catch (retryError) {
          reportIfUnexpected(retryError)
        }
      } else {
        reportIfUnexpected(error)
      }
    }
  }

  function queueSave(item: T) {
    const existing = pending.current.get(item.id)
    if (existing) clearTimeout(existing.timer)

    const timer = setTimeout(() => {
      pending.current.delete(item.id)
      void pushItem(item)
    }, SAVE_DELAY)

    pending.current.set(item.id, { timer, item })
  }

  function create(item: T) {
    dirty.current = true
    setItems((prev) => [item, ...prev])
    void api(`/api/${resource}`, { method: 'POST', body: JSON.stringify(item) }).catch(reportIfUnexpected)
  }

  function update(id: string, patch: Partial<T>) {
    const current = items.find((item) => item.id === id)
    if (!current) return
    dirty.current = true
    const next = { ...current, ...patch, updatedAt: new Date().toISOString() } as T
    setItems((prev) => prev.map((item) => (item.id === id ? next : item)))
    queueSave(next)
  }

  function remove(id: string) {
    dirty.current = true
    const existing = pending.current.get(id)
    if (existing) {
      clearTimeout(existing.timer)
      pending.current.delete(id)
    }
    setItems((prev) => prev.filter((item) => item.id !== id))
    void api(`/api/${resource}/${id}`, { method: 'DELETE' }).catch(reportIfUnexpected)
  }

  return { items, ready, create, update, remove }
}
