import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ImagePlus,
  Loader2,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react'
import { Badge } from '../common/Badge'
import { Button } from '../common/Button'
import { useAuth } from '../../contexts/authContext'
import {
  executeConfirmedAction,
  fetchAIConversationDetail,
  fileToDataUrl,
  sendAIChatStream,
} from '../../services/aiService'
import { validateImageFile } from '../../utils/validation'

const AUTH_SUGGESTIONS = [
  'What did I report as lost or found?',
  'Check for potential matches on my items',
  'What is the status of my claims?',
  'Help me report a lost black wallet',
]

const GUEST_SUGGESTIONS = [
  'How does BACK2YOU verify ownership safely?',
  'Search public reports for electronics',
  'How do I report a found item on campus?',
  'What details should stay private when reporting?',
]

function MarkdownMessage({ content }) {
  return (
    <div className="space-y-2 text-sm leading-relaxed wrap-break-word [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5 [&_code]:rounded [&_code]:bg-surface-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-xs [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-surface-muted [&_pre]:p-3 [&_strong]:font-semibold">
      <ReactMarkdown
        components={{
          a: ({ href, children }) => {
            if (href && href.startsWith('/')) {
              return (
                <Link
                  to={href}
                  className="font-semibold text-primary-text underline hover:opacity-80"
                >
                  {children}
                </Link>
              )
            }
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-primary-text underline hover:opacity-80"
              >
                {children}
              </a>
            )
          },
        }}
      >
        {content || ''}
      </ReactMarkdown>
    </div>
  )
}

export function AssistantPanel({
  conversationId,
  onConversationChange,
  compact = false,
  className = '',
}) {
  const { user, profile, isAuthenticated } = useAuth()
  const fileInputId = useId()
  const fileInputRef = useRef(null)
  const endRef = useRef(null)
  const abortRef = useRef(null)

  const [messages, setMessages] = useState([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [inputText, setInputText] = useState('')
  const [imageFile, setImageFile] = useState(null)
  const [imagePreviewUrl, setImagePreviewUrl] = useState('')
  const [imageError, setImageError] = useState('')
  const [sending, setSending] = useState(false)
  const [chatError, setChatError] = useState('')
  const [lastFailedPayload, setLastFailedPayload] = useState(null)
  const [copiedId, setCopiedId] = useState(null)
  const [actionStates, setActionStates] = useState({})

  const displayName =
    profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'there'

  // Load persisted messages when switching to an existing conversation
  useEffect(() => {
    let cancelled = false
    if (!isAuthenticated || !conversationId) {
      if (!conversationId) {
        setMessages([])
      }
      setLoadingHistory(false)
      return undefined
    }

    setLoadingHistory(true)
    setChatError('')
    fetchAIConversationDetail(conversationId)
      .then((data) => {
        if (cancelled) return
        setMessages(
          (data.messages || []).map((m) => ({
            id: m.id,
            role: m.role,
            text: m.text,
            hasImage: Boolean(m.hasImage),
            toolsUsed: m.toolsUsed || [],
            pendingActions: m.pendingActions || [],
          })),
        )
      })
      .catch((err) => {
        if (!cancelled) {
          setChatError(err?.message || 'Could not load conversation history.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false)
      })

    return () => {
      cancelled = true
    }
  }, [conversationId, isAuthenticated])

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    endRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' })
  }, [messages, sending])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  function handleSelectImage(event) {
    const file = event.target.files?.[0]
    if (!file) return
    const validationErr = validateImageFile(file)
    if (validationErr) {
      setImageError(validationErr)
      event.target.value = ''
      return
    }
    setImageError('')
    setImageFile(file)
    fileToDataUrl(file)
      .then((dataUrl) => setImagePreviewUrl(dataUrl))
      .catch(() => setImageError('Could not read selected image.'))
  }

  function clearSelectedImage() {
    setImageFile(null)
    setImagePreviewUrl('')
    setImageError('')
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  async function submitPrompt(promptText, attachedDataUrl = imagePreviewUrl) {
    const trimmed = promptText.trim()
    if (!trimmed || sending) return

    setChatError('')
    setLastFailedPayload(null)
    setSending(true)

    const userMsgId = `local-user-${Date.now()}`
    const assistantMsgId = `local-ai-${Date.now() + 1}`

    const guestHistory = !isAuthenticated
      ? messages.slice(-8).map((m) => ({ role: m.role, text: m.text }))
      : []

    setMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        role: 'user',
        text: trimmed,
        imagePreview: attachedDataUrl || '',
        hasImage: Boolean(attachedDataUrl),
      },
      {
        id: assistantMsgId,
        role: 'assistant',
        text: '',
        streaming: true,
        toolsUsed: [],
        pendingActions: [],
      },
    ])

    setInputText('')
    clearSelectedImage()

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const result = await sendAIChatStream({
        message: trimmed,
        conversationId,
        guestHistory,
        imageDataUrl: attachedDataUrl || null,
        signal: controller.signal,
        onChunk: (chunkText) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, text: `${m.text}${chunkText}` } : m,
            ),
          )
        },
      })

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                text: result.reply,
                streaming: false,
                toolsUsed: result.toolsUsed || [],
                pendingActions: result.pendingActions || [],
              }
            : m,
        ),
      )

      if (result.conversationId && result.conversationId !== conversationId) {
        onConversationChange?.(result.conversationId)
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== assistantMsgId))
      const msg = err?.message || 'Unable to reach the AI assistant right now.'
      setChatError(msg)
      setLastFailedPayload({ text: trimmed, imageDataUrl: attachedDataUrl || '' })
    } finally {
      setSending(false)
    }
  }

  async function handleActionDecision(actionId, decision) {
    setActionStates((prev) => ({
      ...prev,
      [actionId]: { status: 'loading', message: '' },
    }))
    try {
      const res = await executeConfirmedAction({
        actionId,
        decision,
        conversationId,
      })
      const nextStatus = decision === 'confirm' ? 'executed' : 'cancelled'
      const feedbackMsg =
        res?.result?.message || res?.message || 'Action completed.'
      setActionStates((prev) => ({
        ...prev,
        [actionId]: {
          status: nextStatus,
          message: feedbackMsg,
          url: res?.result?.url || null,
        },
      }))
      setMessages((prev) => [
        ...prev,
        {
          id: `action-res-${Date.now()}`,
          role: 'assistant',
          text: res?.result?.url
            ? `${feedbackMsg} [View item](${res.result.url})`
            : feedbackMsg,
          toolsUsed: [],
          pendingActions: [],
        },
      ])
    } catch (err) {
      setActionStates((prev) => ({
        ...prev,
        [actionId]: {
          status: 'error',
          message: err?.message || 'Failed to process confirmation.',
        },
      }))
    }
  }

  function handleCopy(id, text) {
    navigator.clipboard?.writeText(text)
    setCopiedId(id)
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800)
  }

  function handleFormSubmit(event) {
    event.preventDefault()
    submitPrompt(inputText)
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      submitPrompt(inputText)
    }
  }

  const suggestions = isAuthenticated ? AUTH_SUGGESTIONS : GUEST_SUGGESTIONS

  return (
    <div className={`flex flex-col h-full min-h-0 ${className}`.trim()}>
      {/* Guest mode banner */}
      {!isAuthenticated ? (
        <div className="px-4 py-2.5 border-b border-border bg-surface-muted/60 flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
          <span>
            Guest mode: ask general questions or search public items. Sign in for
            personal reports &amp; saved history.
          </span>
          <Link
            to="/login"
            className="font-semibold text-primary-text hover:underline shrink-0"
          >
            Sign in
          </Link>
        </div>
      ) : null}

      {/* Message Stream */}
      <div
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label="AI conversation messages"
        className="flex-1 overflow-y-auto p-4 space-y-4"
      >
        {loadingHistory ? (
          <div role="status" className="space-y-3 animate-pulse py-4">
            <span className="sr-only">Loading conversation...</span>
            <div className="h-12 w-2/3 rounded-2xl bg-surface-muted" />
            <div className="h-16 w-4/5 rounded-2xl bg-surface-muted ml-auto" />
          </div>
        ) : messages.length === 0 ? (
          <div className="py-4 sm:py-6 space-y-5">
            <div className="space-y-2 text-center max-w-md mx-auto">
              <div className="w-11 h-11 rounded-xl bg-primary-soft text-primary-text flex items-center justify-center mx-auto">
                <Sparkles className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="text-lg font-bold text-text">
                {isAuthenticated
                  ? `Hi ${displayName}, how can I help?`
                  : 'BACK2YOU AI Assistant'}
              </h2>
              <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                Ask about lost or found belongings, upload an item photo for
                description extraction, or check your claims and candidate matches.
              </p>
            </div>

            <div
              className={`grid gap-2 ${
                compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
              }`}
            >
              {suggestions.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => submitPrompt(prompt)}
                  className="text-left rounded-xl border border-border bg-bg hover:border-primary hover:bg-primary-soft/30 px-3.5 py-2.5 text-xs sm:text-sm text-text transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user'
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3 ${
                    isUser
                      ? 'bg-primary text-white rounded-br-sm text-sm'
                      : 'bg-surface-muted/80 text-text border border-border rounded-bl-sm'
                  }`}
                >
                  {msg.imagePreview ? (
                    <img
                      src={msg.imagePreview}
                      alt="Uploaded item attachment"
                      className="mb-2 max-h-40 rounded-lg border border-white/20 object-contain"
                    />
                  ) : msg.hasImage && isUser ? (
                    <p className="text-[11px] opacity-85 mb-1">[Image attached]</p>
                  ) : null}

                  {isUser ? (
                    <p className="whitespace-pre-wrap wrap-break-word">{msg.text}</p>
                  ) : msg.streaming && !msg.text ? (
                    <div role="status" className="flex items-center gap-2 text-xs text-text-muted py-1">
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Thinking...</span>
                    </div>
                  ) : (
                    <MarkdownMessage content={msg.text} />
                  )}

                  {/* Pending Action Confirmation Cards */}
                  {!isUser && msg.pendingActions?.length > 0 ? (
                    <div className="mt-3 space-y-2.5">
                      {msg.pendingActions.map((action) => {
                        const state = actionStates[action.actionId] || {
                          status: action.status || 'pending',
                        }
                        const isDone =
                          state.status === 'executed' || state.status === 'cancelled'
                        const isLoading = state.status === 'loading'

                        return (
                          <div
                            key={action.actionId}
                            className="rounded-xl border border-primary/30 bg-surface p-3.5 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-text flex items-center gap-1.5">
                                <ShieldAlert
                                  className="w-4 h-4 text-primary-text shrink-0"
                                  aria-hidden="true"
                                />
                                {action.title}
                              </span>
                              <Badge
                                tone={
                                  state.status === 'executed'
                                    ? 'success'
                                    : state.status === 'cancelled'
                                      ? 'neutral'
                                      : 'warning'
                                }
                              >
                                {state.status}
                              </Badge>
                            </div>
                            <p className="text-xs text-text-muted">{action.summary}</p>

                            {state.message ? (
                              <p
                                className={`text-xs font-medium ${
                                  state.status === 'error'
                                    ? 'text-danger'
                                    : 'text-success'
                                }`}
                              >
                                {state.message}
                              </p>
                            ) : null}

                            {!isDone ? (
                              <div className="flex flex-wrap gap-2 pt-1">
                                <Button
                                  size="sm"
                                  variant="primary"
                                  disabled={isLoading}
                                  onClick={() =>
                                    handleActionDecision(action.actionId, 'confirm')
                                  }
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  {isLoading ? 'Executing...' : 'Confirm & Save'}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={isLoading}
                                  onClick={() =>
                                    handleActionDecision(action.actionId, 'cancel')
                                  }
                                >
                                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                                  Cancel
                                </Button>
                              </div>
                            ) : null}
                          </div>
                        )
                      })}
                    </div>
                  ) : null}
                </div>

                {!isUser && msg.text && !msg.streaming ? (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 px-1">
                    <button
                      type="button"
                      onClick={() => handleCopy(msg.id, msg.text)}
                      className="inline-flex items-center gap-1.5 min-h-10 px-2 rounded-md text-xs text-text-subtle hover:text-text hover:bg-surface-muted cursor-pointer"
                      aria-label="Copy response"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="w-3 h-3 text-success" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : null}
              </div>
            )
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Error & Retry Bar */}
      {chatError ? (
        <div
          role="alert"
          className="mx-4 mb-2 rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-xs text-danger flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{chatError}</span>
          </div>
          {lastFailedPayload ? (
            <button
              type="button"
              onClick={() =>
                submitPrompt(lastFailedPayload.text, lastFailedPayload.imageDataUrl)
              }
              className="inline-flex items-center gap-1 font-semibold underline shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
              Retry
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Composer */}
      <form
        onSubmit={handleFormSubmit}
        className="p-3 sm:p-4 border-t border-border bg-bg/60 space-y-2"
      >
        {imageError ? (
          <p role="alert" className="text-xs text-danger">
            {imageError}
          </p>
        ) : null}

        {imageFile ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              {imagePreviewUrl ? (
                <img
                  src={imagePreviewUrl}
                  alt={imageFile.name}
                  className="w-8 h-8 rounded object-cover border border-border"
                />
              ) : null}
              <span className="truncate text-text font-medium">{imageFile.name}</span>
            </div>
            <button
              type="button"
              onClick={clearSelectedImage}
              aria-label="Remove attached image"
              className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-text-subtle hover:text-danger hover:bg-surface-muted cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        <div className="flex items-end gap-2">
          <input
            ref={fileInputRef}
            id={fileInputId}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleSelectImage}
            className="sr-only"
          />
          <button
            type="button"
            disabled={sending}
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach item image"
            title="Attach item image (JPEG, PNG, WebP)"
            className="inline-flex items-center justify-center w-11 h-11 rounded-lg border border-border-strong bg-surface text-text-muted hover:text-text hover:bg-surface-muted transition-colors shrink-0 cursor-pointer disabled:opacity-50"
          >
            <ImagePlus className="w-4 h-4" aria-hidden="true" />
          </button>

          <label htmlFor={`${fileInputId}-prompt`} className="sr-only">
            Ask BACK2YOU AI Assistant
          </label>
          <textarea
            id={`${fileInputId}-prompt`}
            rows={1}
            maxLength={2000}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            readOnly={sending}
            aria-busy={sending}
            placeholder="Ask about items, matches, claims, or attach a photo..."
            className="flex-1 min-h-11 max-h-28 resize-none rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-text placeholder:text-text-subtle read-only:opacity-70"
          />

          {sending ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => abortRef.current?.abort()}
              aria-label="Stop generating response"
              title="Stop generating response"
              className="shrink-0"
            >
              <Square className="w-4 h-4 fill-current" aria-hidden="true" />
            </Button>
          ) : (
            <Button
              type="submit"
              variant="primary"
              disabled={!inputText.trim()}
              aria-label="Send message"
              className="shrink-0"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      </form>
    </div>
  )
}
