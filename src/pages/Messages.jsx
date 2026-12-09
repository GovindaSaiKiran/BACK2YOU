import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertCircle, Lock, MessageSquare, Send, ShieldCheck } from 'lucide-react'
import { Badge } from '../components/common/Badge'
import { Button } from '../components/common/Button'
import { EmptyState } from '../components/common/EmptyState'
import { useAuth } from '../contexts/authContext'
import { formatTimestamp } from '../services/dashboardService'
import {
  sendConversationMessage,
  subscribeToConversationMessages,
  subscribeToUserConversations,
} from '../services/messageService'

export function Messages() {
  const { user, profile } = useAuth()
  const uid = user?.uid || null
  const [searchParams] = useSearchParams()
  const requestedClaim = searchParams.get('claim')
  const requestedConversation = searchParams.get('conversation')

  const displayName =
    profile?.displayName || user?.displayName || user?.email || 'Member'

  const [convState, setConvState] = useState({
    uid: null,
    list: [],
    error: '',
  })
  const [selectedId, setSelectedId] = useState(null)
  const [msgState, setMsgState] = useState({
    conversationId: null,
    list: [],
    error: '',
  })

  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')

  const messagesEndRef = useRef(null)

  const loadingConversations = Boolean(uid) && convState.uid !== uid
  const conversations = uid && convState.uid === uid ? convState.list : []
  const conversationsError = uid && convState.uid === uid ? convState.error : ''

  useEffect(() => {
    if (!uid) return undefined

    const unsubscribe = subscribeToUserConversations(
      uid,
      (list) => {
        setConvState({ uid, list, error: '' })
      },
      (err) => {
        setConvState({
          uid,
          list: [],
          error: err?.message || 'Unable to load your conversations.',
        })
      },
    )

    return () => unsubscribe()
  }, [uid])

  // Determine the effective selected conversation
  const requestedMatch = conversations.find(
    (c) =>
      (requestedConversation && c.id === requestedConversation) ||
      (requestedClaim && c.claimId === requestedClaim),
  )
  const effectiveSelectedId =
    (selectedId && conversations.some((c) => c.id === selectedId)
      ? selectedId
      : null) ||
    requestedMatch?.id ||
    conversations[0]?.id ||
    null

  const activeConversation =
    conversations.find((c) => c.id === effectiveSelectedId) || null
  const activeConversationId = activeConversation?.id || null

  const loadingMessages =
    Boolean(activeConversationId) &&
    msgState.conversationId !== activeConversationId
  const messages =
    activeConversationId && msgState.conversationId === activeConversationId
      ? msgState.list
      : []
  const messagesError =
    activeConversationId && msgState.conversationId === activeConversationId
      ? msgState.error
      : ''

  useEffect(() => {
    if (!activeConversationId) return undefined

    const unsubscribe = subscribeToConversationMessages(
      activeConversationId,
      (msgs) => {
        setMsgState({
          conversationId: activeConversationId,
          list: msgs,
          error: '',
        })
      },
      (err) => {
        setMsgState({
          conversationId: activeConversationId,
          list: [],
          error: err?.message || 'Unable to load messages.',
        })
      },
    )

    return () => unsubscribe()
  }, [activeConversationId])

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    messagesEndRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' })
  }, [messages.length, activeConversationId])

  function getOtherPartyName(conv) {
    if (!conv) return 'Claim Participant'
    const otherUid = conv.participantUids?.find((uid) => uid !== user?.uid)
    return (
      (otherUid && conv.participantNames?.[otherUid]) ||
      conv.participantAlias ||
      'Claim Participant'
    )
  }

  async function handleSendMessage(event) {
    event.preventDefault()
    const trimmed = draft.trim()
    if (!trimmed || !activeConversation || !user?.uid || sending) return

    setSending(true)
    setSendError('')
    try {
      await sendConversationMessage(activeConversation.id, {
        senderUid: user.uid,
        senderName: displayName,
        text: trimmed,
      })
      setDraft('')
    } catch (err) {
      setSendError(err?.message || 'Failed to send message. Please try again.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <Badge tone="primary" icon={Lock}>
            Claim-linked messaging
          </Badge>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text">
            Messages
          </h1>
          <p className="text-sm text-text-muted max-w-2xl">
            Conversations are strictly scoped to authorized claim participants so
            personal contact details remain private.
          </p>
        </div>

        <Button to="/claims" variant="outline" size="sm">
          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          View claims
        </Button>
      </div>

      {conversationsError ? (
        <div
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{conversationsError}</span>
        </div>
      ) : null}

      {loadingConversations ? (
        <div
          role="status"
          aria-live="polite"
          className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-border bg-surface shadow-sm overflow-hidden min-h-128 animate-pulse"
        >
          <span className="sr-only">Loading conversations...</span>
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-border p-4 space-y-3">
            <div className="h-5 w-36 rounded bg-surface-muted" />
            <div className="h-16 w-full rounded-xl bg-surface-muted" />
            <div className="h-16 w-full rounded-xl bg-surface-muted" />
          </div>
          <div className="lg:col-span-8 p-6 space-y-4">
            <div className="h-6 w-48 rounded bg-surface-muted" />
            <div className="h-48 w-full rounded-xl bg-surface-muted" />
          </div>
        </div>
      ) : conversations.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No claim conversations yet"
          description="Messages open automatically once you submit or receive an ownership claim on a reported item."
          action={
            <Button to="/explore" variant="primary">
              Explore items
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-border bg-surface shadow-sm overflow-hidden min-h-128">
          {/* Conversation List */}
          <aside
            aria-label="Claim conversations"
            className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-border bg-bg/50"
          >
            <div className="p-4 border-b border-border">
              <h2 className="text-sm font-bold text-text">Active Claim Threads</h2>
            </div>

            <ul className="divide-y divide-border">
              {conversations.map((conv) => {
                const isSelected = conv.id === activeConversation?.id
                const otherName = getOtherPartyName(conv)
                return (
                  <li key={conv.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(conv.id)
                        setSendError('')
                      }}
                      aria-current={isSelected ? 'true' : undefined}
                      className={`w-full text-left p-4 transition-colors cursor-pointer space-y-1.5 ${
                        isSelected
                          ? 'bg-primary-soft/60 border-l-4 border-l-primary'
                          : 'hover:bg-surface-muted'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-text truncate">
                          {otherName}
                        </span>
                        <span className="text-[11px] font-semibold text-primary-text shrink-0">
                          {conv.status || 'Pending verification'}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-text-muted truncate">
                        {conv.itemTitle}
                      </p>
                      {conv.lastMessageText ? (
                        <p className="text-xs text-text-subtle truncate">
                          {conv.lastMessageText}
                        </p>
                      ) : (
                        <p className="text-xs text-text-subtle italic">
                          No messages yet
                        </p>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </aside>

          {/* Chat Thread */}
          <section
            aria-label="Message thread"
            className="lg:col-span-8 flex flex-col justify-between bg-surface"
          >
            {activeConversation ? (
              <>
                <div className="p-4 sm:p-5 border-b border-border flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-text">
                      {getOtherPartyName(activeConversation)}
                    </h2>
                    <p className="text-xs text-text-muted">
                      {activeConversation.itemTitle}
                    </p>
                  </div>
                  <Badge tone="secondary">
                    {activeConversation.status || 'Pending verification'}
                  </Badge>
                </div>

                <div
                  role="log"
                  aria-live="polite"
                  aria-relevant="additions"
                  aria-label="Claim messages"
                  className="flex-1 p-4 sm:p-6 space-y-4 overflow-y-auto max-h-96"
                >
                  {messagesError ? (
                    <div
                      role="alert"
                      className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger flex items-center gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{messagesError}</span>
                    </div>
                  ) : loadingMessages ? (
                    <div role="status" className="space-y-3 animate-pulse">
                      <span className="sr-only">Loading messages...</span>
                      <div className="h-12 w-2/3 rounded-2xl bg-surface-muted" />
                      <div className="h-12 w-1/2 rounded-2xl bg-surface-muted ml-auto" />
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="py-8 text-center text-sm text-text-muted">
                      No messages yet. Start the conversation to coordinate
                      verification or safe campus handoff.
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isMe = msg.senderUid === user?.uid
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${
                            isMe ? 'items-end' : 'items-start'
                          }`}
                        >
                          <div
                            className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                              isMe
                                ? 'bg-primary text-white rounded-br-sm'
                                : 'bg-surface-muted text-text rounded-bl-sm border border-border'
                            }`}
                          >
                            <p className="whitespace-pre-wrap wrap-break-word">
                              {msg.text}
                            </p>
                          </div>
                          <span className="mt-1 text-[11px] text-text-subtle px-1">
                            {isMe ? 'You' : msg.senderName || 'Participant'} &middot;{' '}
                            {formatTimestamp(msg.createdAt)}
                          </span>
                        </div>
                      )
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <form
                  onSubmit={handleSendMessage}
                  className="p-4 border-t border-border bg-bg/50 space-y-2"
                >
                  {sendError ? (
                    <p role="alert" className="text-xs text-danger">
                      {sendError}
                    </p>
                  ) : null}
                  <div className="flex items-center gap-2">
                    <label htmlFor="message-input" className="sr-only">
                      Write a message
                    </label>
                    <input
                      id="message-input"
                      type="text"
                      value={draft}
                      maxLength={2000}
                      disabled={sending}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Coordinate verification details or safe campus handoff..."
                      className="flex-1 min-h-11 rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-sm text-text placeholder:text-text-subtle disabled:opacity-60"
                    />
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={!draft.trim() || sending}
                    >
                      <Send className="w-4 h-4" aria-hidden="true" />
                      <span className="hidden sm:inline">
                        {sending ? 'Sending...' : 'Send'}
                      </span>
                    </Button>
                  </div>
                </form>
              </>
            ) : (
              <div className="p-8 flex items-center justify-center h-full">
                <EmptyState
                  icon={MessageSquare}
                  title="Select a conversation"
                  description="Choose a claim-linked thread from the left to view messages."
                />
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
