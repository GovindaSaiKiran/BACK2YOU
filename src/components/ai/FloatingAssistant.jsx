import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Maximize2, MessageSquarePlus, Sparkles, X } from 'lucide-react'
import { AssistantPanel } from './AssistantPanel'

export function FloatingAssistant() {
  const location = useLocation()
  const [isOpen, setIsOpen] = useState(false)
  const [conversationId, setConversationId] = useState(null)

  useEffect(() => {
    if (!isOpen) return undefined
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setIsOpen(false)
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen])

  // Hide floating widget on the dedicated full-screen assistant route
  if (location.pathname === '/assistant') {
    return null
  }

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40">
      {isOpen ? (
        <section
          aria-label="BACK2YOU AI Assistant"
          className="w-[calc(100vw-2rem)] sm:w-[420px] h-[min(78dvh,600px)] rounded-2xl border border-border bg-surface shadow-lg flex flex-col overflow-hidden"
        >
          <header className="px-4 py-3 border-b border-border bg-surface flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-text truncate">
                  BACK2YOU AI
                </h2>
                <p className="text-[11px] text-text-subtle truncate">
                  Lost &amp; Found Assistant
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setConversationId(null)}
                aria-label="New conversation"
                title="New conversation"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-text-muted hover:text-text hover:bg-surface-muted transition-colors cursor-pointer"
              >
                <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
              </button>
              <Link
                to={
                  conversationId
                    ? `/assistant?c=${encodeURIComponent(conversationId)}`
                    : '/assistant'
                }
                onClick={() => setIsOpen(false)}
                aria-label="Open full-screen assistant"
                title="Open full-screen assistant"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-text-muted hover:text-text hover:bg-surface-muted transition-colors"
              >
                <Maximize2 className="w-4 h-4" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close AI assistant"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-text-muted hover:text-text hover:bg-surface-muted transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          <AssistantPanel
            compact
            conversationId={conversationId}
            onConversationChange={setConversationId}
            className="flex-1 min-h-0"
          />
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open BACK2YOU AI Assistant"
          className="inline-flex items-center gap-2.5 px-4 h-12 rounded-full bg-primary text-white font-semibold text-sm shadow-lg hover:bg-primary-hover transition-colors cursor-pointer"
        >
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          <span>Ask AI</span>
        </button>
      )}
    </div>
  )
}
