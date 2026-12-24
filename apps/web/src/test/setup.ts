// jsdom is missing a few browser APIs the app touches.
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// The Notes route is lazy-loaded; give dynamic imports room on slow machines.
configure({ asyncUtilTimeout: 5000 })

// Without Vitest globals, Testing Library cannot auto-register cleanup.
afterEach(() => {
  cleanup()
  document.body.style.overflow = ''
})

if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
}

if (!window.scrollTo) {
  window.scrollTo = () => {}
}
