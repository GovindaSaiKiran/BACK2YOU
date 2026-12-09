import { Link } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import { Check, Copy, Loader2 } from 'lucide-react'
import { PendingActionCard } from './PendingActionCard'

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

/**
 * Renders a single user or assistant message bubble, optional attached image,
 * pending confirmation cards, and an accessible copy action.
 */
export function MessageBubble({
  message,
  actionStates,
  copiedId,
  onCopy,
  onActionDecision,
}) {
  const isUser = message.role === 'user'

  return (
    <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
      <div
        className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3 ${
          isUser
            ? 'bg-primary text-white rounded-br-sm text-sm'
            : 'bg-surface-muted/80 text-text border border-border rounded-bl-sm'
        }`}
      >
        {message.imagePreview ? (
          <img
            src={message.imagePreview}
            alt="Uploaded item attachment"
            className="mb-2 max-h-40 rounded-lg border border-white/20 object-contain"
          />
        ) : message.hasImage && isUser ? (
          <p className="text-[11px] opacity-85 mb-1">[Image attached]</p>
        ) : null}

        {isUser ? (
          <p className="whitespace-pre-wrap wrap-break-word">{message.text}</p>
        ) : message.streaming && !message.text ? (
          <div role="status" className="flex items-center gap-2 text-xs text-text-muted py-1">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>Thinking...</span>
          </div>
        ) : (
          <MarkdownMessage content={message.text} />
        )}

        {!isUser && message.pendingActions?.length > 0 ? (
          <div className="mt-3 space-y-2.5">
            {message.pendingActions.map((action) => (
              <PendingActionCard
                key={action.actionId}
                action={action}
                state={actionStates[action.actionId]}
                onDecision={onActionDecision}
              />
            ))}
          </div>
        ) : null}
      </div>

      {!isUser && message.text && !message.streaming ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-2 px-1">
          <button
            type="button"
            onClick={() => onCopy(message.id, message.text)}
            className="inline-flex items-center gap-1.5 min-h-11 px-2.5 rounded-md text-xs text-text-subtle hover:text-text hover:bg-surface-muted cursor-pointer"
            aria-label="Copy response"
          >
            {copiedId === message.id ? (
              <>
                <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      ) : null}
    </div>
  )
}
