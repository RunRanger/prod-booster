import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const root = resolve(import.meta.dirname, 'client')

// Jeder Bereich ist eine eigene HTML-Seite mit eigenem Einstieg und lädt nur seine Dateien.
export default defineConfig({
  root,
  base: './',
  appType: 'mpa',
  envDir: import.meta.dirname,
  plugins: [react()],
  build: {
    outDir: resolve(import.meta.dirname, 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        start: resolve(root, 'index.html'),
        planung: resolve(root, 'planung/index.html'),
        mobil: resolve(root, 'mobil/index.html'),
        info: resolve(root, 'info/index.html'),
      },
    },
  },
})
