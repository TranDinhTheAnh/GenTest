import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  base: process.env.GITHUB_ACTIONS === 'true' ? '/GenTest/' : '/',
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:3001',
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/')
          if (!normalized.includes('/node_modules/')) return undefined
          if (
            normalized.includes('/node_modules/three/') ||
            normalized.includes('/node_modules/@react-three/')
          ) {
            return 'three'
          }
          if (
            normalized.includes('/node_modules/monaco-editor/') ||
            normalized.includes('/node_modules/@monaco-editor/')
          ) {
            return 'monaco'
          }
          if (normalized.includes('/node_modules/recharts/')) {
            return 'charts'
          }
          if (
            normalized.includes('/node_modules/react-markdown/') ||
            normalized.includes('/node_modules/remark-gfm/') ||
            normalized.includes('/node_modules/remark-math/') ||
            normalized.includes('/node_modules/rehype-katex/') ||
            normalized.includes('/node_modules/katex/')
          ) {
            return 'markdown'
          }
          return undefined
        },
      },
    },
  },
})
