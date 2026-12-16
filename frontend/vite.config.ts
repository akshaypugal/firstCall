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
        // React and the router must share one chunk, or a lazy page can load a second copy of the
        // router context (a blank screen: "Cannot destructure property 'basename'").
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined
          if (/node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|framer-motion|motion-dom|motion-utils)[\\/]/.test(id)) return 'react'
          if (/node_modules[\\/](three|@react-three)[\\/]/.test(id)) return 'three'
          if (/node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor)[\\/]/.test(id)) return 'charts'
          if (/node_modules[\\/](@xyflow)[\\/]/.test(id)) return 'flow'
          return undefined
        },
      },
    },
  },
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:8765', '/health': 'http://127.0.0.1:8765' } },
})
