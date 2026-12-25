import { useEffect, useState } from 'react'

const OFFLINE_KEY = 'buddie.offline.enabled'

export function readOfflineEnabled(): boolean {
  try {
    const raw = localStorage.getItem(OFFLINE_KEY)
    if (raw === null) return true // default on for PWA
    return raw === 'true'
  } catch {
    return true
  }
}

export function writeOfflineEnabled(value: boolean) {
  try {
    localStorage.setItem(OFFLINE_KEY, String(value))
  } catch {
    // ignore
  }
}

export function useOfflineEnabled() {
  const [enabled, setEnabled] = useState<boolean>(() => readOfflineEnabled())

  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key === OFFLINE_KEY) setEnabled(readOfflineEnabled())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  function update(value: boolean) {
    writeOfflineEnabled(value)
    setEnabled(value)
  }

  return [enabled, update] as const
}
