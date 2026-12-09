import { lazy, Suspense } from 'react'
import { MotionConfig } from 'framer-motion'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ThemeProvider } from './hooks/useTheme'
import { AuthProvider } from './contexts/AuthContext.jsx'
import { ProtectedRoute } from './components/auth/ProtectedRoute'
import { PageLayout } from './components/layout/PageLayout'
import { LoadingState } from './components/common/LoadingState'
import { Home } from './pages/Home'

const Explore = lazy(() => import('./pages/Explore').then((m) => ({ default: m.Explore })))
const ItemDetails = lazy(() =>
  import('./pages/ItemDetails').then((m) => ({ default: m.ItemDetails })),
)
const ReportItem = lazy(() =>
  import('./pages/ReportItem').then((m) => ({ default: m.ReportItem })),
)
const Login = lazy(() => import('./pages/Login').then((m) => ({ default: m.Login })))
const Signup = lazy(() => import('./pages/Signup').then((m) => ({ default: m.Signup })))
const AIAssistant = lazy(() =>
  import('./pages/AIAssistant').then((m) => ({ default: m.AIAssistant })),
)
const Dashboard = lazy(() =>
  import('./pages/Dashboard').then((m) => ({ default: m.Dashboard })),
)
const Claims = lazy(() => import('./pages/Claims').then((m) => ({ default: m.Claims })))
const Messages = lazy(() =>
  import('./pages/Messages').then((m) => ({ default: m.Messages })),
)
const PlaceholderPage = lazy(() =>
  import('./pages/PlaceholderPage').then((m) => ({ default: m.PlaceholderPage })),
)
const NotFound = lazy(() =>
  import('./pages/NotFound').then((m) => ({ default: m.NotFound })),
)

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <MotionConfig reducedMotion="user">
          <BrowserRouter>
            <PageLayout>
              <Suspense
                fallback={
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
                    <LoadingState count={3} />
                  </div>
                }
              >
                <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/explore" element={<Explore />} />
                <Route path="/item/:id" element={<ItemDetails />} />
                <Route path="/report" element={<ReportItem />} />
                <Route path="/login" element={<Login />} />
                <Route path="/signup" element={<Signup />} />
                <Route path="/assistant" element={<AIAssistant />} />
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <Dashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/claims"
                  element={
                    <ProtectedRoute>
                      <Claims />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/messages"
                  element={
                    <ProtectedRoute>
                      <Messages />
                    </ProtectedRoute>
                  }
                />
              <Route
                path="/accessibility"
                element={
                  <PlaceholderPage
                    title="Accessibility Statement (Placeholder)"
                    badgeText="Placeholder policy page"
                    description="BACK2YOU is designed with WCAG 2.2 AA principles in mind: keyboard-accessible navigation, visible focus indicators, semantic landmarks, sufficient colour contrast, and reduced-motion support. Full formal accessibility documentation will be published before production launch."
                  />
                }
              />
              <Route
                path="/privacy"
                element={
                  <PlaceholderPage
                    title="Privacy & Safety Guidelines (Placeholder)"
                    badgeText="Placeholder policy page"
                    description="BACK2YOU separates public item listings from private ownership verification details and scopes messaging to active claims. This is a placeholder page for the frontend prototype; no legal policy is finalized here."
                  />
                }
              />
              <Route path="*" element={<NotFound />} />
            </Routes>
              </Suspense>
            </PageLayout>
          </BrowserRouter>
        </MotionConfig>
      </AuthProvider>
    </ThemeProvider>
  )
}
