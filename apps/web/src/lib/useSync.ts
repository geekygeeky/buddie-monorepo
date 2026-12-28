import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from './api'
import { toast } from '../components/Toast'

const SAVE_DELAY = 700

/**
 * Ask every mounted synced collection to reconcile with the server again.
 * Used after a bulk import, so imported rows appear without a full reload.
 */
export const RESYNC_EVENT = 'buddie:resync'

export function resyncCollections() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(RESYNC_EVENT))
}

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

function readStringSet(key: string): string[] {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : []
  } catch {
    return []
  }
}

function writeStringSet(key: string, ids: string[]) {
  try {
    if (ids.length === 0) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(ids))
  } catch {
    // storage unavailable
  }
}

function addToSet(key: string, id: string) {
  const ids = readStringSet(key)
  if (!ids.includes(id)) {
    ids.push(id)
    writeStringSet(key, ids)
  }
}

function removeFromSet(key: string, id: string) {
  const ids = readStringSet(key)
  if (ids.includes(id)) writeStringSet(key, ids.filter((v) => v !== id))
}

/**
 * D1-backed collection with a localStorage cache. `resource` maps to the
 * worker routes: /api/<resource>. Optimistic writes are pushed in the
 * background; edits are debounced per item.
 */
export function useSyncedCollection<T extends SyncedItem>(resource: string, cacheKey: string) {
  const tombstonesKey = `${cacheKey}.deleted`
  const pendingCreatesKey = `${cacheKey}.pendingCreates`
  const knownKey = `${cacheKey}.known`
  const [items, setItems] = useState<T[]>(() => {
    const cached = readCache<T>(cacheKey)
    const deleted = new Set(readStringSet(tombstonesKey))
    return deleted.size > 0 ? cached.filter((item) => !deleted.has(item.id)) : cached
  })
  const [ready, setReady] = useState(false)
  const pending = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; item: T }>())
  const dirty = useRef(false)
  const itemsRef = useRef(items)
  itemsRef.current = items

  useEffect(() => {
    writeCache(cacheKey, items)
  }, [cacheKey, items])

  useEffect(() => {
    let cancelled = false

    async function sync() {
      // Flush pending deletes first so they don't get resurrected by the merge.
      const tombstones = readStringSet(tombstonesKey)
      if (tombstones.length > 0) {
        const remaining: string[] = []
        for (const id of tombstones) {
          try {
            await api(`/api/${resource}/${id}`, { method: 'DELETE' })
          } catch (error) {
            // 404 means it's already gone on the server - tombstone can be cleared.
            if (!(error instanceof ApiError && error.status === 404)) {
              remaining.push(id)
            }
          }
        }
        if (!cancelled) writeStringSet(tombstonesKey, remaining)
      }

      const { items: server } = await api<{ items: T[] }>(`/api/${resource}`)
      if (cancelled) return

      const deleted = new Set(readStringSet(tombstonesKey))
      const pendingCreates = new Set(readStringSet(pendingCreatesKey))
      const hadKnown = localStorage.getItem(knownKey) !== null
      const known = new Set(readStringSet(knownKey))
      // Migration: if we've never tracked known IDs, this device has never
      // reconciled with the server. Seed from the local cache and treat those
      // items as pending creates so they get uploaded instead of dropped
      // (we can't tell them apart from remotely deleted rows yet).
      if (!hadKnown) {
        for (const item of readCache<T>(cacheKey)) {
          known.add(item.id)
          pendingCreates.add(item.id)
        }
        writeStringSet(pendingCreatesKey, [...pendingCreates])
      }
      // Mark everything currently on server as known-synced.
      for (const item of server) known.add(item.id)
      writeStringSet(knownKey, [...known])

      const local = readCache<T>(cacheKey).filter((item) => !deleted.has(item.id))
      const serverFiltered = server.filter((item) => !deleted.has(item.id))
      const serverById = new Map(serverFiltered.map((item) => [item.id, item]))
      const merged = new Map(serverById)

      for (const item of local) {
        const existing = merged.get(item.id)
        if (!existing) {
          // Only keep local-only items that were created locally and not yet synced.
          // Items missing from server but previously known were deleted on another device.
          if (pendingCreates.has(item.id)) merged.set(item.id, item)
        } else if ((item.updatedAt ?? '') > (existing.updatedAt ?? '')) {
          merged.set(item.id, item)
        }
      }
      const mergedItems = [...merged.values()]
      // If user made local changes while we were fetching, don't clobber them;
      // just finish flushing pending creates/deletes below.
      if (!dirty.current) {
        setItems(mergedItems)
        // Write immediately so a quick refresh doesn't see stale cache.
        writeCache(cacheKey, mergedItems)
      }

      // Push local-only items that were created offline, and push newer local edits.
      for (const item of local) {
        const onServer = serverById.get(item.id)
        if (!onServer) {
          // Only pending local creates are uploaded when missing from server.
          // Anything else missing from server was deleted remotely (or is stale) and must not be resurrected.
          if (pendingCreates.has(item.id)) {
            void api(`/api/${resource}`, { method: 'POST', body: JSON.stringify(item) })
              .then(() => {
                removeFromSet(pendingCreatesKey, item.id)
                addToSet(knownKey, item.id)
              })
              .catch(() => undefined)
          }
        } else {
          // Confirmed on server - no longer a pending create.
          if (pendingCreates.has(item.id)) removeFromSet(pendingCreatesKey, item.id)
          addToSet(knownKey, item.id)
          if ((item.updatedAt ?? '') > (onServer.updatedAt ?? '')) {
            queueSave(item)
          }
        }
      }

      if (!cancelled) setReady(true)
    }

    function runSync() {
      void sync().catch(() => {
        // Offline or failed: still hide any tombstoned items from local cache.
        const deleted = new Set(readStringSet(tombstonesKey))
        if (deleted.size > 0) {
          setItems((prev) => {
            const next = prev.filter((item) => !deleted.has(item.id))
            if (next.length !== prev.length) writeCache(cacheKey, next)
            return next.length !== prev.length ? next : prev
          })
        }
        if (!cancelled) setReady(true)
      })
    }

    runSync()
    // When connection returns, flush pending deletes/creates and reconcile.
    window.addEventListener('online', runSync)
    // A bulk import (or any external change) can ask collections to re-pull.
    window.addEventListener(RESYNC_EVENT, runSync)
    return () => {
      cancelled = true
      window.removeEventListener('online', runSync)
      window.removeEventListener(RESYNC_EVENT, runSync)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resource, cacheKey, tombstonesKey, pendingCreatesKey, knownKey])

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
    // Offline/network errors: changes are cached locally and will sync later.
    if (typeof navigator !== 'undefined' && !navigator.onLine) return
    if (error instanceof TypeError) return
    toast({
      title: "Couldn't sync",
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
          removeFromSet(pendingCreatesKey, item.id)
          addToSet(knownKey, item.id)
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
    addToSet(pendingCreatesKey, item.id)
    setItems((prev) => {
      const next = [item, ...prev]
      writeCache(cacheKey, next)
      return next
    })
    void api(`/api/${resource}`, { method: 'POST', body: JSON.stringify(item) })
      .then(() => {
        removeFromSet(pendingCreatesKey, item.id)
        addToSet(knownKey, item.id)
      })
      .catch(reportIfUnexpected)
  }

  function update(id: string, patch: Partial<T>) {
    const current = itemsRef.current.find((item) => item.id === id)
    if (!current) return
    dirty.current = true
    const next = { ...current, ...patch, updatedAt: new Date().toISOString() } as T
    setItems((prev) => {
      const out = prev.map((item) => (item.id === id ? next : item))
      writeCache(cacheKey, out)
      return out
    })
    queueSave(next)
  }

  function remove(id: string) {
    dirty.current = true
    const existing = pending.current.get(id)
    if (existing) {
      clearTimeout(existing.timer)
      pending.current.delete(id)
    }

    // Record tombstone before the network call so a refresh/offline doesn't resurrect the item.
    addToSet(tombstonesKey, id)
    removeFromSet(pendingCreatesKey, id)

    setItems((prev) => {
      const out = prev.filter((item) => item.id !== id)
      // Write immediately so a quick refresh doesn't resurrect from stale cache.
      writeCache(cacheKey, out)
      return out
    })
    void api(`/api/${resource}/${id}`, { method: 'DELETE' })
      .then(() => {
        removeFromSet(tombstonesKey, id)
        removeFromSet(knownKey, id)
      })
      .catch((error) => {
        // Already gone on the server - clear the tombstone.
        if (error instanceof ApiError && error.status === 404) {
          removeFromSet(tombstonesKey, id)
          removeFromSet(knownKey, id)
          return
        }
        reportIfUnexpected(error)
      })
  }

  return { items, ready, create, update, remove }
}
