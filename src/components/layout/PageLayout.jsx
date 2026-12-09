import { Navbar } from './Navbar'
import { Footer } from './Footer'
import { FloatingAssistant } from '../ai/FloatingAssistant'

export function PageLayout({ children }) {
  return (
    <div className="min-h-dvh flex flex-col bg-bg text-text">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <Navbar />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <Footer />
      <FloatingAssistant />
    </div>
  )
}
