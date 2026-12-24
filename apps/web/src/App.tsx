import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Landing from './pages/Landing'
import Login from './pages/Login'
import AppLayout from './app/AppLayout'
import MyDay from './app/pages/MyDay'
import Tasks from './app/pages/Tasks'
import Inbox from './app/pages/Inbox'
import CalendarPage from './app/pages/Calendar'
import People from './app/pages/People'
import Insights from './app/pages/Insights'
import Settings from './app/pages/Settings'
import { RequireAuth } from './lib/auth'
import { ToastProvider } from './components/Toast'

// The rich-text editor (TipTap) is heavy; load it only when Notes is opened.
const Notes = lazy(() => import('./app/pages/Notes'))

function NotesFallback() {
  return <div className="py-16 text-center text-sm text-muted">Loading notes…</div>
}

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route
          path="/app"
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route index element={<MyDay />} />
          <Route path="tasks" element={<Tasks />} />
          <Route path="inbox" element={<Inbox />} />
          <Route
            path="notes"
            element={
              <Suspense fallback={<NotesFallback />}>
                <Notes />
              </Suspense>
            }
          />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="people" element={<People />} />
          <Route path="insights" element={<Insights />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ToastProvider />
    </>
  )
}
