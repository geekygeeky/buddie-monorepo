import { useCallback, useEffect, useRef, useState } from 'react'

const VANISH_DURATION = 340

/**
 * Plays a short dissolve animation before calling `onRemove`, so deleted
 * items disappear like a snapped message instead of popping out of the list.
 * Respects `prefers-reduced-motion` by removing immediately.
 */
export function useVanish(onRemove: (id: string) => void) {
  const [vanishing, setVanishing] = useState<Record<string, true>>({})
  const removeRef = useRef(onRemove)
  removeRef.current = onRemove
  const timers = useRef<Record<string, number>>({})

  useEffect(() => {
    const pending = timers.current
    return () => {
      Object.values(pending).forEach((id) => window.clearTimeout(id))
      timers.current = {}
    }
  }, [])

  const isVanishing = useCallback(
    (id: string) => Boolean(vanishing[id]),
    [vanishing],
  )

  const vanish = useCallback((id: string) => {
    if (timers.current[id]) return
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      removeRef.current(id)
      return
    }
    setVanishing((prev) => ({ ...prev, [id]: true }))
    timers.current[id] = window.setTimeout(() => {
      delete timers.current[id]
      removeRef.current(id)
      setVanishing((prev) => {
        const next = { ...prev }
        delete next[id]
        return next
      })
    }, VANISH_DURATION)
  }, [])

  return { isVanishing, vanish }
}
