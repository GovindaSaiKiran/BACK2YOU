import { CheckCircle2, ShieldAlert, X } from 'lucide-react'
import { Badge } from '../common/Badge'
import { Button } from '../common/Button'

/**
 * Confirmation card rendered inline inside an assistant message for any
 * state-changing backend action requiring explicit user approval.
 */
export function PendingActionCard({ action, state, onDecision }) {
  const status = state?.status || action.status || 'pending'
  const isDone = status === 'executed' || status === 'cancelled'
  const isLoading = status === 'loading'

  const badgeTone =
    status === 'executed'
      ? 'success'
      : status === 'cancelled'
        ? 'neutral'
        : 'warning'

  return (
    <div className="rounded-xl border border-primary/30 bg-surface p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-text flex items-center gap-1.5">
          <ShieldAlert className="w-4 h-4 text-primary-text shrink-0" aria-hidden="true" />
          {action.title}
        </span>
        <Badge tone={badgeTone}>{status}</Badge>
      </div>

      <p className="text-xs text-text-muted">{action.summary}</p>

      {state?.message ? (
        <p
          className={`text-xs font-medium ${
            status === 'error' ? 'text-danger' : 'text-success'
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
            onClick={() => onDecision(action.actionId, 'confirm')}
          >
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            {isLoading ? 'Executing...' : 'Confirm & Save'}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={isLoading}
            onClick={() => onDecision(action.actionId, 'cancel')}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            Cancel
          </Button>
        </div>
      ) : null}
    </div>
  )
}
