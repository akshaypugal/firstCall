import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The build goes straight into Flask's static folder. Flask serves it behind login, so
// the app shell and every script are protected like any other page.
export default defineConfig({
  base: '/static/mf/',
  plugins: [react()],
  build: {
    outDir: '../src/gtm_studio/static/mf',
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/app.js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: (info) => (info.name?.endsWith('.css') ? 'assets/app.css' : 'assets/[name]-[hash][extname]'),
        manualChunks: {
          react: ['react', 'react-dom', 'react-dom/client', 'react-router-dom', 'framer-motion'],
          three: ['three', '@react-three/fiber'],
          charts: ['recharts'],
          flow: ['@xyflow/react'],
        },
      },
    },
  },
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:8765', '/health': 'http://127.0.0.1:8765' } },
  test: { environment: 'node' },
})
