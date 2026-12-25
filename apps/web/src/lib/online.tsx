import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

type OnlineContextValue = {
  online: boolean
}

const OnlineContext = createContext<OnlineContextValue>({ online: true })

export function OnlineProvider({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))

  useEffect(() => {
    function handleOnline() {
      setOnline(true)
    }
    function handleOffline() {
      setOnline(false)
    }
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  return <OnlineContext.Provider value={{ online }}>{children}</OnlineContext.Provider>
}

export function useOnline(): boolean {
  return useContext(OnlineContext).online
}
