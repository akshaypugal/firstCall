import { Suspense, lazy } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { AnalysisProvider } from './components/analysis'
import { Layout } from './components/Layout'
import { SessionProvider } from './components/session'
import { ToastProvider } from './components/toast'
import { Skeleton } from './components/ui'

const Overview = lazy(() => import('./pages/Overview'))
const Discover = lazy(() => import('./pages/Discover'))
const Signals = lazy(() => import('./pages/Signals'))
const Buyers = lazy(() => import('./pages/Buyers'))
const Arena = lazy(() => import('./pages/Arena'))
const Committee = lazy(() => import('./pages/Committee'))
const Pipeline = lazy(() => import('./pages/Pipeline'))
const Campaigns = lazy(() => import('./pages/Campaigns'))
const Audience = lazy(() => import('./pages/Audience'))
const Reports = lazy(() => import('./pages/Reports'))
const Settings = lazy(() => import('./pages/Settings'))
const NotFound = lazy(() => import('./pages/NotFound'))

const PageFallback = () => (
  <div className="space-y-4" aria-busy="true"><Skeleton className="h-8 w-64" /><div className="grid gap-4 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div><Skeleton className="h-72" /></div>
)

export function App() {
  return (
    <HashRouter>
      <ToastProvider>
        <SessionProvider>
          <AnalysisProvider>
            <Routes>
              <Route element={<Layout />}>
                {([
                  ['/', Overview], ['/discover', Discover], ['/signals', Signals], ['/buyers', Buyers], ['/buyers/:id', Buyers],
                  ['/arena', Arena], ['/arena/:id', Arena], ['/committee', Committee], ['/committee/:id', Committee],
                  ['/pipeline', Pipeline], ['/campaigns', Campaigns], ['/campaigns/:id', Campaigns], ['/audience', Audience], ['/reports', Reports], ['/settings', Settings], ['*', NotFound],
                ] as const).map(([path, Page]) => (
                  <Route key={path} path={path} element={<Suspense fallback={<PageFallback />}><Page /></Suspense>} />
                ))}
              </Route>
            </Routes>
          </AnalysisProvider>
        </SessionProvider>
      </ToastProvider>
    </HashRouter>
  )
}
