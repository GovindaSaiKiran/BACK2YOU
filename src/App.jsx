import { MotionConfig } from 'framer-motion'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ThemeProvider } from './hooks/useTheme'
import { AuthProvider } from './contexts/AuthContext'
import { ProtectedRoute } from './components/auth/ProtectedRoute'
import { PageLayout } from './components/layout/PageLayout'
import { Home } from './pages/Home'
import { Explore } from './pages/Explore'
import { ItemDetails } from './pages/ItemDetails'
import { ReportItem } from './pages/ReportItem'
import { Login } from './pages/Login'
import { Signup } from './pages/Signup'
import { Dashboard } from './pages/Dashboard'
import { Claims } from './pages/Claims'
import { Messages } from './pages/Messages'
import { AIAssistant } from './pages/AIAssistant'
import { PlaceholderPage } from './pages/PlaceholderPage'
import { NotFound } from './pages/NotFound'

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <MotionConfig reducedMotion="user">
          <BrowserRouter>
            <PageLayout>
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
            </PageLayout>
          </BrowserRouter>
        </MotionConfig>
      </AuthProvider>
    </ThemeProvider>
  )
}
