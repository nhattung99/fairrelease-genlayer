import { useEffect, useState } from 'react'
import { CheckCircle2, ExternalLink, Loader2, X, XCircle } from 'lucide-react'
import { txUrl } from '../lib/genlayer'
import { formatElapsed } from '../lib/format'
import type { TxState } from '../lib/types'

export function TxBanner({ tx, onDismiss }: { tx: TxState; onDismiss: () => void }) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (tx.phase !== 'consensus') return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [tx.phase])

  if (tx.phase === 'idle') return null

  const isJury = tx.kind === 'adjudicate'
  const elapsed = tx.startedAt ? formatElapsed(now - tx.startedAt) : '0:00'

  let icon = <Loader2 size={20} className="animate-spin" />
  let title = ''
  let body = ''
  let tone = 'border-steel/20 bg-steel-soft text-steel'

  if (tx.phase === 'signing') {
    title = `${tx.label}: waiting for your signature`
    body = 'Estimating the network fee, then MetaMask will ask you to confirm. Nothing is sent until you approve.'
  } else if (tx.phase === 'consensus') {
    title = isJury ? 'The AI jury is deliberating' : `${tx.label}: waiting for validator consensus`
    body = isJury
      ? 'Validators are reading the evidence and voting. Each one fetches the pages and reasons independently, so this can take a few minutes.'
      : 'Validators are processing and agreeing on your transaction.'
  } else if (tx.phase === 'done') {
    icon = <CheckCircle2 size={20} />
    title = `${tx.label}: confirmed`
    body = isJury ? 'The jury has reached consensus. The verdict is shown below, read from the contract.' : 'The contract state has been refreshed.'
    tone = 'border-mint/25 bg-mint-soft text-mint'
  } else {
    icon = <XCircle size={20} />
    title = `${tx.label}: did not complete`
    body = tx.message ?? 'The transaction failed.'
    tone = 'border-coral/25 bg-coral-soft text-coral'
  }

  return (
    <div className={`rounded-2xl border p-4 ${tone}`} role="status" aria-live="polite">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 shrink-0">{icon}</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{title}</p>
          <p className="mt-0.5 text-sm text-ink-soft">{body}</p>
          {tx.phase === 'consensus' && (
            <div className="mt-3">
              <div className="shimmer h-1.5 w-full rounded-full" />
              <p className="mono mt-2 text-xs text-ink-muted">Elapsed {elapsed}</p>
            </div>
          )}
          {tx.hash && (
            <a
              href={txUrl(tx.hash)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold underline-offset-2 hover:underline"
            >
              View transaction in explorer <ExternalLink size={12} />
            </a>
          )}
        </div>
        {(tx.phase === 'done' || tx.phase === 'error') && (
          <button className="rounded-lg p-1.5 text-ink-muted hover:bg-white/60" onClick={onDismiss} aria-label="Dismiss">
            <X size={16} />
          </button>
        )}
      </div>
    </div>
  )
}
