/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const heavyDeps = ['lucide-react', 'framer-motion', 'react', 'react-dom', 'react-router-dom']

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { chunkSizeWarningLimit: 1200 },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    testTimeout: 60000,
    hookTimeout: 60000,
    // Pre-bundle big UI libraries so the jsdom render tests start quickly.
    deps: { optimizer: { client: { enabled: true, include: heavyDeps }, ssr: { enabled: true, include: heavyDeps } } },
  },
})
