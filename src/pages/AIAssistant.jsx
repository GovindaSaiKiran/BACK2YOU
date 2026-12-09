import { useEffect, useId, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  History,
  MessageSquarePlus,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { AssistantPanel } from '../components/ai/AssistantPanel'
import { Badge } from '../components/common/Badge'
import { Button } from '../components/common/Button'
import { useAuth } from '../contexts/authContext'
import {
  deleteAIConversation,
  subscribeToUserAIConversations,
} from '../services/aiService'

export function AIAssistant() {
  const historyId = useId()
  const { user, isAuthenticated } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const initialConv = searchParams.get('c') || null

  const [conversationId, setConversationId] = useState(initialConv)
  const [conversations, setConversations] = useState([])
  const [deletingId, setDeletingId] = useState(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyError, setHistoryError] = useState('')

  useEffect(() => {
    if (!isAuthenticated || !user?.uid) {
      return undefined
    }

    const unsubscribe = subscribeToUserAIConversations(
      user.uid,
      (list) => {
        setConversations(list)
        setHistoryError('')
      },
      (err) => {
        setHistoryError(err?.message || 'Unable to load conversation list.')
      },
    )
    return () => unsubscribe()
  }, [isAuthenticated, user?.uid])

  function handleSelectConversation(id) {
    setConversationId(id)
    setHistoryOpen(false)
    if (id) {
      setSearchParams({ c: id }, { replace: true })
    } else {
      setSearchParams({}, { replace: true })
    }
  }

  async function handleDeleteConversation(event, id) {
    event.stopPropagation()
    setDeletingId(id)
    setHistoryError('')
    try {
      await deleteAIConversation(id)
      if (conversationId === id) {
        handleSelectConversation(null)
      }
    } catch (err) {
      setHistoryError(err?.message || 'Failed to delete conversation.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      <div className="rounded-2xl border border-border bg-surface shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12 h-[calc(100dvh-10rem)] min-h-[540px]">
        {/* History Sidebar */}
        <aside
          id={historyId}
          aria-label="AI conversation history"
          className={`lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-border bg-bg/60 flex flex-col min-h-0 ${
            historyOpen ? 'block' : 'hidden lg:flex'
          }`}
        >
          <div className="p-4 border-b border-border flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-text flex items-center gap-2">
              <History className="w-4 h-4 text-primary-text" aria-hidden="true" />
              Conversations
            </h2>
            <Button
              size="sm"
              variant="primary"
              onClick={() => handleSelectConversation(null)}
            >
              <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
              New
            </Button>
          </div>

          {historyError ? (
            <p role="alert" className="p-3 text-xs text-danger">
              {historyError}
            </p>
          ) : null}

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {!isAuthenticated ? (
              <p className="p-3 text-xs text-text-muted leading-relaxed">
                Sign in to persist and manage your personal AI conversation history.
              </p>
            ) : conversations.length === 0 ? (
              <p className="p-3 text-xs text-text-muted">
                No saved AI conversations yet. Ask a question to start one.
              </p>
            ) : (
              conversations.map((conv) => {
                const isSelected = conv.id === conversationId
                return (
                  <div
                    key={conv.id}
                    className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 transition-colors ${
                      isSelected
                        ? 'bg-primary-soft text-primary-text font-semibold'
                        : 'hover:bg-surface-muted text-text'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectConversation(conv.id)}
                      className="flex-1 text-left min-w-0 cursor-pointer"
                    >
                      <p className="text-xs sm:text-sm truncate">
                        {conv.title || 'Untitled conversation'}
                      </p>
                      {conv.lastMessageText ? (
                        <p className="text-[11px] text-text-subtle truncate font-normal">
                          {conv.lastMessageText}
                        </p>
                      ) : null}
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === conv.id}
                      onClick={(e) => handleDeleteConversation(e, conv.id)}
                      aria-label={`Delete conversation ${conv.title || ''}`}
                      className="w-10 h-10 inline-flex items-center justify-center rounded-md text-text-subtle hover:text-danger hover:bg-surface cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </aside>

        {/* Main Chat Workspace */}
        <section className="lg:col-span-8 xl:col-span-9 flex flex-col min-h-0 bg-surface">
          <div className="px-4 sm:px-6 py-3.5 border-b border-border flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-primary-soft text-primary-text flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold text-text truncate">
                  BACK2YOU Personal AI Assistant
                </h1>
                <p className="text-xs text-text-muted truncate">
                  Context-aware guidance, item matching, photo analysis &amp; confirmed
                  actions
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Badge tone="secondary" className="hidden sm:inline-flex">
                Smart Assistant
              </Badge>
              <Button
                variant="outline"
                size="sm"
                className="lg:hidden"
                aria-expanded={historyOpen}
                aria-controls={historyId}
                onClick={() => setHistoryOpen((prev) => !prev)}
              >
                <History className="w-4 h-4" aria-hidden="true" />
                History
              </Button>
            </div>
          </div>

          <AssistantPanel
            conversationId={conversationId}
            onConversationChange={handleSelectConversation}
            className="flex-1 min-h-0"
          />
        </section>
      </div>
    </div>
  )
}
