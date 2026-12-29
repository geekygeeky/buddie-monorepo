import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // Routes are lazy-loaded chunks, so first render can take longer under
    // parallel test load. Give async assertions some headroom.
    testTimeout: 15000,
  },
})
