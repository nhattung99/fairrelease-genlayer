import { Gavel, HelpCircle, Scale } from 'lucide-react'
import { formatGen } from '../lib/format'
import type { Escrow } from '../lib/types'

const COPY: Record<string, { title: string; tone: string; summary: string }> = {
  RELEASE: { title: 'Release to seller', tone: 'border-mint/25 bg-mint-soft', summary: 'The jury found the goods matched the listing and arrived as agreed.' },
  REFUND: { title: 'Refund to buyer', tone: 'border-coral/25 bg-coral-soft', summary: 'The jury found the goods did not match the listing or did not arrive.' },
  PARTIAL: { title: 'Split 50/50', tone: 'border-steel/25 bg-steel-soft', summary: 'The jury found a partial problem, so the funds are split equally.' },
  ESCALATE: { title: 'Jury unsure: funds stay locked', tone: 'border-amber/25 bg-amber-soft', summary: 'Confidence was below 60, so nothing was paid out.' },
}

export function VerdictPanel({ escrow }: { escrow: Escrow }) {
  if (escrow.rounds === 0 || !escrow.verdict) return null
  const copy = COPY[escrow.verdict]
  const escalated = escrow.verdict === 'ESCALATE'
  const fallback = escrow.resolution === 'AI_FALLBACK_PARTIAL'
  const Icon = escalated ? HelpCircle : escrow.verdict === 'PARTIAL' ? Scale : Gavel
  const barColor = escrow.confidence >= 60 ? 'bg-ink' : 'bg-amber'

  return (
    <div className={`rounded-2xl border p-5 ${copy.tone}`}>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/80"><Icon size={20} /></span>
        <div>
          <p className="label !mb-0.5">AI jury verdict (round {escrow.rounds})</p>
          <h3 className="text-xl font-semibold">{copy.title}</h3>
          <p className="mt-0.5 text-sm text-ink-soft">{fallback ? 'The jury stayed unsure after a second look, so the funds were split to avoid locking them forever.' : copy.summary}</p>
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-baseline justify-between">
          <span className="label !mb-0">Confidence</span>
          <span className="mono text-sm font-semibold">{escrow.confidence}%</span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/80">
          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.min(100, escrow.confidence)}%` }} />
        </div>
      </div>

      <div className="mt-4 rounded-xl bg-white/75 p-3.5">
        <p className="label !mb-1">Reason from the jury</p>
        <p className="text-sm text-ink">{escrow.reason}</p>
      </div>

      {escrow.status !== 'DISPUTED' && escrow.status !== 'ESCALATED' && (
        <dl className="mono mt-4 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl bg-white/75 p-3"><dt className="label !mb-0.5">Paid to seller</dt><dd className="font-semibold">{formatGen(escrow.paidToSeller)} GEN</dd></div>
          <div className="rounded-xl bg-white/75 p-3"><dt className="label !mb-0.5">Paid to buyer</dt><dd className="font-semibold">{formatGen(escrow.paidToBuyer)} GEN</dd></div>
        </dl>
      )}
      {escalated && escrow.juryLeaning && (
        <p className="mt-3 text-xs text-ink-soft">The jury was leaning towards {escrow.juryLeaning.toLowerCase()}, but not strongly enough to move money. The seller may add new evidence once, then the jury runs again.</p>
      )}
    </div>
  )
}
