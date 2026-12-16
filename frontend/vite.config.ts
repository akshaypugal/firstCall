import { readFile } from 'node:fs/promises'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

const BASE = '/static/mf/'
const BACKEND = 'http://127.0.0.1:8765'

/**
 * Dev server only (npm run dev). Flask normally serves the page and puts the CSRF token in it, so here
 * we ask Flask for its page with the visitor's cookie: signed out goes to /login, signed in gets the token.
 */
function flaskPage(): Plugin {
  return {
    name: 'flask-page',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = (req.url ?? '').split('?')[0]
        if (path === '/') { res.writeHead(302, { Location: BASE }).end(); return }
        if (path !== BASE) { next(); return }
        try {
          const page = await fetch(`${BACKEND}/`, { headers: { cookie: req.headers.cookie ?? '' }, redirect: 'manual' })
          if (page.status !== 200) { res.writeHead(302, { Location: '/login' }).end(); return }
          const meta = (await page.text()).match(/<meta name="csrf" content="[^"]*">/)?.[0] ?? ''
          const html = (await readFile(new URL('./index.html', import.meta.url), 'utf-8')).replace('</head>', `${meta}</head>`)
          res.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' }).end(await server.transformIndexHtml(BASE, html))
        } catch {
          res.writeHead(502, { 'Content-Type': 'text/plain' }).end('The back end is not running. Start it with: python scripts/dev.py')
        }
      })
    },
  }
}

// Keep the browser's Host header: Flask refuses a POST whose Origin and Host differ.
const proxy = Object.fromEntries(['/api', '/health', '/login', '/logout', '/classic'].map((p) => [p, { target: BACKEND, changeOrigin: false }]))

// The build goes straight into Flask's static folder. Flask serves it behind login, so
// the app shell and every script are protected like any other page.
export default defineConfig({
  base: BASE,
  plugins: [react(), flaskPage()],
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
  server: { port: 5173, proxy },
})
