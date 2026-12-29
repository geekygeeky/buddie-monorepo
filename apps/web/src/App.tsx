import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './app/AppLayout'
import { RequireAuth } from './lib/auth'
import { ToastProvider } from './components/Toast'

// Every route is split into its own chunk so a cold launch only downloads the
// screen the user is actually opening. Eagerly importing all pages (and the
// marketing landing page) put a lot of JS on the critical path before the
// splash could clear. Notes is the heaviest (TipTap), so it stays lazy too.
const Landing = lazy(() => import('./pages/Landing'))
const Login = lazy(() => import('./pages/Login'))
const Features = lazy(() => import('./pages/Features'))
const Changelog = lazy(() => import('./pages/Changelog'))
const MyDay = lazy(() => import('./app/pages/MyDay'))
const Tasks = lazy(() => import('./app/pages/Tasks'))
const Inbox = lazy(() => import('./app/pages/Inbox'))
const Notes = lazy(() => import('./app/pages/Notes'))
const CalendarPage = lazy(() => import('./app/pages/Calendar'))
const People = lazy(() => import('./app/pages/People'))
const Insights = lazy(() => import('./app/pages/Insights'))
const Settings = lazy(() => import('./app/pages/Settings'))
const Credits = lazy(() => import('./app/pages/Credits'))
const Billing = lazy(() => import('./app/pages/Billing'))
const Data = lazy(() => import('./app/pages/Data'))
const Privacy = lazy(() => import('./app/pages/Privacy'))

function RouteFallback() {
  return <div className="py-16 text-center text-sm text-muted">Loading.</div>
}

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<RouteFallback />}>{children}</Suspense>
}

export default function App() {
  return (
    <>
      <Routes>
        <Route
          path="/"
          element={
            <Lazy>
              <Landing />
            </Lazy>
          }
        />
        <Route
          path="/login"
          element={
            <Lazy>
              <Login />
            </Lazy>
          }
        />
        <Route
          path="/features"
          element={
            <Lazy>
              <Features />
            </Lazy>
          }
        />
        <Route
          path="/changelog"
          element={
            <Lazy>
              <Changelog />
            </Lazy>
          }
        />
        <Route
          path="/app"
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route
            index
            element={
              <Lazy>
                <MyDay />
              </Lazy>
            }
          />
          <Route
            path="tasks"
            element={
              <Lazy>
                <Tasks />
              </Lazy>
            }
          />
          <Route
            path="inbox"
            element={
              <Lazy>
                <Inbox />
              </Lazy>
            }
          />
          <Route
            path="notes"
            element={
              <Lazy>
                <Notes />
              </Lazy>
            }
          />
          <Route
            path="calendar"
            element={
              <Lazy>
                <CalendarPage />
              </Lazy>
            }
          />
          <Route
            path="people"
            element={
              <Lazy>
                <People />
              </Lazy>
            }
          />
          <Route
            path="insights"
            element={
              <Lazy>
                <Insights />
              </Lazy>
            }
          />
          <Route
            path="credits"
            element={
              <Lazy>
                <Credits />
              </Lazy>
            }
          />
          <Route
            path="billing"
            element={
              <Lazy>
                <Billing />
              </Lazy>
            }
          />
          <Route
            path="data"
            element={
              <Lazy>
                <Data />
              </Lazy>
            }
          />
          <Route
            path="privacy"
            element={
              <Lazy>
                <Privacy />
              </Lazy>
            }
          />
          <Route
            path="settings"
            element={
              <Lazy>
                <Settings />
              </Lazy>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ToastProvider />
    </>
  )
}
