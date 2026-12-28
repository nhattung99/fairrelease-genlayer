import { useState } from 'react'
import { AlertOctagon, CheckCheck, ExternalLink, Gavel, Truck } from 'lucide-react'
import { StatusBadge } from './EscrowList'
import { VerdictPanel } from './VerdictPanel'
import { addressUrl, txUrl } from '../lib/genlayer'
import { formatGen, hostOf, sameAddress, shortAddress } from '../lib/format'
import { CLOSED_STATUSES } from '../lib/types'
import type { Escrow, TxRecord } from '../lib/types'
import type { RunOptions } from '../hooks/useFairRelease'

const isUrl = (v: string) => /^https?:\/\/\S+$/i.test(v.trim())

function LinkRow({ label, url }: { label: string; url: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <span className="text-sm text-ink-muted">{label}</span>
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-center gap-1 text-sm font-medium hover:underline">
          <span className="truncate">{hostOf(url)}</span> <ExternalLink size={12} className="shrink-0" />
        </a>
      ) : (
        <span className="text-sm text-ink-muted">Not provided</span>
      )}
    </div>
  )
}

function Party({ label, address, you }: { label: string; address: string; you: boolean }) {
  return (
    <div className="rounded-xl bg-canvas/70 p-3">
      <p className="label !mb-0.5">{label}{you ? ' (you)' : ''}</p>
      <a href={addressUrl(address)} target="_blank" rel="noopener noreferrer" className="mono text-sm hover:underline">{shortAddress(address)}</a>
    </div>
  )
}

export function EscrowDetail({
  escrow,
  account,
  busy,
  history,
  onRun,
}: {
  escrow: Escrow
  account: string
  busy: boolean
  history: TxRecord[]
  onRun: (opts: RunOptions) => Promise<boolean>
}) {
  const isBuyer = sameAddress(account, escrow.buyer)
  const isSeller = sameAddress(account, escrow.seller)
  const closed = CLOSED_STATUSES.includes(escrow.status)
  const [claim, setClaim] = useState('')
  const [trackingUrl, setTrackingUrl] = useState('')
  const [note, setNote] = useState('')

  const inDispute = escrow.status === 'DISPUTED' || escrow.status === 'ESCALATED'
  const canDispute = !closed && !inDispute && (isBuyer || isSeller)
  const canSubmitEvidence = isSeller && !closed && !(escrow.status === 'ESCALATED' && escrow.resubmitted)
  const needsResubmission = escrow.status === 'ESCALATED' && !escrow.resubmitted
  const canAdjudicate = (isBuyer || isSeller) && (escrow.status === 'DISPUTED' || (escrow.status === 'ESCALATED' && escrow.resubmitted))
  const myHistory = history.filter((h) => h.escrowId === escrow.id)

  const evidenceValid = isUrl(trackingUrl)
  const claimValid = claim.trim().length >= 5

  const run = (opts: Omit<RunOptions, 'escrowId'>) => onRun({ ...opts, escrowId: escrow.id })

  return (
    <section className="card space-y-5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="mono text-xs text-ink-muted">Escrow #{escrow.id}</p>
          <p className="mono mt-1 text-3xl font-bold tracking-tight">{formatGen(escrow.amount, 6)} <span className="text-lg text-ink-muted">GEN</span></p>
        </div>
        <StatusBadge status={escrow.status} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Party label="Buyer" address={escrow.buyer} you={isBuyer} />
        <Party label="Seller" address={escrow.seller} you={isSeller} />
      </div>

      <div>
        <p className="label">Agreed terms</p>
        <p className="text-sm text-ink-soft">{escrow.terms}</p>
        <div className="mt-2 divide-y divide-line rounded-xl border border-line px-3.5">
          <LinkRow label="Listing" url={escrow.listingUrl} />
          <LinkRow label="Policy" url={escrow.policyUrl} />
          <LinkRow label="Seller evidence" url={escrow.trackingUrl} />
        </div>
        {escrow.evidenceNote && <p className="mt-2 text-sm text-ink-soft"><span className="font-semibold text-ink">Seller note:</span> {escrow.evidenceNote}</p>}
        {escrow.claim && <p className="mt-2 text-sm text-ink-soft"><span className="font-semibold text-ink">Dispute from the {escrow.disputedBy}:</span> {escrow.claim}</p>}
      </div>

      <VerdictPanel escrow={escrow} />

      {needsResubmission && isSeller && (
        <div className="rounded-xl bg-amber-soft p-3.5 text-sm text-amber">The jury was unsure. You have one chance to resubmit stronger evidence before the jury runs again.</div>
      )}
      {needsResubmission && !isSeller && (
        <div className="rounded-xl bg-amber-soft p-3.5 text-sm text-amber">Waiting for the seller to resubmit evidence. The jury can run again once they do.</div>
      )}

      {!closed && (
        <div className="space-y-5 border-t border-line pt-5">
          {canSubmitEvidence && (
            <div>
              <p className="label">{escrow.trackingUrl ? (needsResubmission ? 'Resubmit evidence (one time)' : 'Update shipping evidence') : 'Submit shipping evidence'}</p>
              <div className="space-y-2.5">
                <input className="field" placeholder="Tracking or delivery proof URL (https://...)" value={trackingUrl} onChange={(e) => setTrackingUrl(e.target.value)} spellCheck={false} />
                <input className="field" placeholder="Note for the jury (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
                <button className="btn-ghost w-full sm:w-auto" disabled={busy || !evidenceValid}
                  onClick={() => void run({ label: 'Submit evidence', functionName: 'submit_evidence', args: [escrow.id, trackingUrl.trim(), note.trim()] }).then((ok) => { if (ok) { setTrackingUrl(''); setNote('') } })}>
                  <Truck size={16} /> Submit evidence
                </button>
              </div>
            </div>
          )}

          {isBuyer && (
            <div>
              <button className="btn-primary w-full sm:w-auto" disabled={busy}
                onClick={() => void run({ label: 'Confirm receipt', functionName: 'confirm_receipt', args: [escrow.id] })}>
                <CheckCheck size={16} /> Confirm receipt and release {formatGen(escrow.amount)} GEN
              </button>
              <p className="mt-1.5 text-xs text-ink-muted">Only confirm once the goods arrived as described. This pays the seller immediately and cannot be undone.</p>
            </div>
          )}

          {canDispute && (
            <div>
              <p className="label">Open a dispute</p>
              <textarea className="field min-h-[72px] resize-y" placeholder="What went wrong? Be specific so the jury can check it against the evidence." value={claim} onChange={(e) => setClaim(e.target.value)} maxLength={1000} />
              <button className="btn-danger mt-2.5 w-full sm:w-auto" disabled={busy || !claimValid}
                onClick={() => void run({ label: 'Open dispute', functionName: 'open_dispute', args: [escrow.id, claim.trim()] }).then((ok) => { if (ok) setClaim('') })}>
                <AlertOctagon size={16} /> Open dispute
              </button>
            </div>
          )}

          {canAdjudicate && (
            <div className="rounded-2xl bg-ink p-5 text-white">
              <p className="font-display text-lg font-semibold">Ask the AI jury to decide</p>
              <p className="mt-1 text-sm text-white/70">Validators independently read the listing, the seller's evidence and the policy page, then vote. Only the verdict has to match between them.</p>
              <button className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-ink transition hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-50"
                disabled={busy}
                onClick={() => void run({ label: 'AI jury adjudication', functionName: 'adjudicate', args: [escrow.id], kind: 'adjudicate' })}>
                <Gavel size={16} /> Run adjudication
              </button>
            </div>
          )}
        </div>
      )}

      {myHistory.length > 0 && (
        <div className="border-t border-line pt-4">
          <p className="label">Your transactions on this escrow</p>
          <ul className="space-y-1.5">
            {myHistory.slice(0, 8).map((h) => (
              <li key={h.hash} className="flex items-center justify-between gap-3 text-sm">
                <span>{h.label}</span>
                <a href={txUrl(h.hash)} target="_blank" rel="noopener noreferrer" className="mono inline-flex items-center gap-1 text-xs text-steel hover:underline">
                  {h.hash.slice(0, 10)}... <ExternalLink size={11} />
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
