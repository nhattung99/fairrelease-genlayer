import { Inbox, RefreshCw } from 'lucide-react'
import { formatGen, sameAddress } from '../lib/format'
import type { Escrow, EscrowStatus } from '../lib/types'

const STATUS_STYLE: Record<EscrowStatus, { label: string; cls: string }> = {
  FUNDED: { label: 'Funded', cls: 'bg-steel-soft text-steel' },
  SHIPPED: { label: 'Shipped', cls: 'bg-steel-soft text-steel' },
  DISPUTED: { label: 'In dispute', cls: 'bg-amber-soft text-amber' },
  ESCALATED: { label: 'Jury unsure', cls: 'bg-amber-soft text-amber' },
  RELEASED: { label: 'Released to seller', cls: 'bg-mint-soft text-mint' },
  REFUNDED: { label: 'Refunded to buyer', cls: 'bg-coral-soft text-coral' },
  SPLIT: { label: 'Split 50/50', cls: 'bg-steel-soft text-steel' },
}

export function StatusBadge({ status }: { status: EscrowStatus }) {
  const s = STATUS_STYLE[status]
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${s.cls}`}>{s.label}</span>
}

export function EscrowList({
  escrows,
  account,
  selectedId,
  loading,
  error,
  onSelect,
  onRefresh,
}: {
  escrows: Escrow[]
  account: string | null
  selectedId: string | null
  loading: boolean
  error: string | null
  onSelect: (id: string) => void
  onRefresh: () => void
}) {
  return (
    <section className="card p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Your escrows</h2>
        <button className="btn-ghost min-h-[36px] px-3 text-xs" onClick={onRefresh} disabled={loading || !account}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {error && <p className="mt-3 rounded-xl bg-coral-soft p-3 text-xs text-coral">Could not load escrows: {error}</p>}

      {escrows.length === 0 ? (
        <div className="mt-4 flex flex-col items-center rounded-2xl border border-dashed border-line px-4 py-8 text-center">
          <Inbox size={22} className="text-ink-muted" />
          <p className="mt-2 text-sm font-medium">{!account ? 'Connect a wallet to see your escrows' : loading ? 'Loading escrows from the contract' : 'No escrows yet'}</p>
          <p className="mt-1 text-xs text-ink-muted">Escrows where you are the buyer or the seller appear here.</p>
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {escrows.map((e) => {
            const role = sameAddress(account, e.buyer) ? 'Buyer' : 'Seller'
            const active = e.id === selectedId
            return (
              <li key={e.id}>
                <button
                  onClick={() => onSelect(e.id)}
                  className={`w-full rounded-2xl border p-3.5 text-left transition ${active ? 'border-ink bg-white' : 'border-line bg-white/60 hover:border-ink-muted'}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="mono text-xs text-ink-muted">#{e.id} · You are the {role.toLowerCase()}</span>
                    <StatusBadge status={e.status} />
                  </div>
                  <p className="mono mt-1.5 text-lg font-semibold">{formatGen(e.amount)} GEN</p>
                  <p className="mt-0.5 line-clamp-1 text-sm text-ink-soft">{e.terms}</p>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
