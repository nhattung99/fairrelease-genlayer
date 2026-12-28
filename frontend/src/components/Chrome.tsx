import { AlertTriangle, ExternalLink, Loader2, ShieldCheck, Wallet } from 'lucide-react'
import {
  CONTRACT_ADDRESS,
  CONTRACT_ADDRESS_INVALID,
  EXPLORER_URL,
  STUDIONET_CHAIN_ID,
  addressUrl,
} from '../lib/genlayer'
import { shortAddress } from '../lib/format'
import type { WalletState } from '../hooks/useWallet'

export function Header({ wallet }: { wallet: WalletState }) {
  return (
    <header className="sticky top-0 z-20 border-b border-line/70 bg-canvas/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-white">
            <ShieldCheck size={19} strokeWidth={2} />
          </span>
          <span className="font-display text-lg font-semibold tracking-tight">FairRelease</span>
          <span className="ml-1 hidden rounded-full border border-line bg-white px-2.5 py-0.5 text-[11px] font-medium text-ink-soft sm:inline">
            GenLayer studionet
          </span>
        </div>

        {wallet.account ? (
          <div className="flex items-center gap-2">
            {!wallet.onStudionet && (
              <button className="btn-danger min-h-[40px] px-3 text-xs" onClick={() => void wallet.switchNetwork()}>
                <AlertTriangle size={14} /> Switch to studionet
              </button>
            )}
            <a
              href={addressUrl(wallet.account)}
              target="_blank"
              rel="noopener noreferrer"
              className="mono inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-line bg-white px-3 text-xs font-medium"
            >
              <span className={`h-2 w-2 rounded-full ${wallet.onStudionet ? 'bg-mint' : 'bg-coral'}`} />
              {shortAddress(wallet.account)}
            </a>
          </div>
        ) : (
          <button className="btn-primary min-h-[40px]" disabled={wallet.connecting} onClick={() => void wallet.connect()}>
            {wallet.connecting ? <Loader2 size={16} className="animate-spin" /> : <Wallet size={16} />}
            {wallet.connecting ? 'Connecting' : 'Connect wallet'}
          </button>
        )}
      </div>
    </header>
  )
}

export function Hero() {
  const steps = [
    ['Lock', 'The buyer locks GEN in the escrow contract.'],
    ['Ship', 'The seller ships and posts a tracking link.'],
    ['Release or dispute', 'The buyer confirms, or either side opens a dispute.'],
    ['AI jury', 'Validators read the listing, tracking page and policy, then vote.'],
  ]
  return (
    <section className="mx-auto max-w-6xl px-4 pb-6 pt-10 sm:pt-14">
      <p className="label">Commerce escrow on GenLayer</p>
      <h1 className="max-w-3xl text-4xl font-bold leading-[1.05] sm:text-5xl">
        Pay strangers safely. Let an AI jury settle the disagreements.
      </h1>
      <p className="mt-4 max-w-2xl text-base text-ink-soft">
        FairRelease holds the payment in an Intelligent Contract. If buyer and seller disagree, GenLayer validators read
        the evidence on the web themselves, reason about it and reach consensus on who gets the money. No platform
        employee and no private server decides.
      </p>
      <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map(([title, body], i) => (
          <li key={title} className="rounded-2xl border border-line bg-white/60 p-4">
            <span className="mono text-xs font-medium text-ink-muted">0{i + 1}</span>
            <p className="mt-1 font-display text-base font-semibold">{title}</p>
            <p className="mt-1 text-sm text-ink-soft">{body}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

export function SetupNotice({ wallet }: { wallet: WalletState }) {
  if (!CONTRACT_ADDRESS) {
    return (
      <Notice tone="amber" title={CONTRACT_ADDRESS_INVALID ? 'Contract address looks invalid' : 'Contract not configured yet'}>
        {CONTRACT_ADDRESS_INVALID
          ? 'VITE_CONTRACT_ADDRESS is set but is not a valid 0x address. Fix it in frontend/.env and restart the dev server.'
          : 'This app is not connected to a FairRelease contract yet. Deploy contracts/fair_release.py in GenLayer Studio, then set VITE_CONTRACT_ADDRESS in frontend/.env and restart the dev server.'}
      </Notice>
    )
  }
  if (!wallet.hasWallet) {
    return (
      <Notice tone="amber" title="No wallet detected">
        Install MetaMask in this browser to create and manage escrows.
      </Notice>
    )
  }
  if (!wallet.account) {
    return (
      <Notice tone="steel" title="Connect your wallet to begin">
        Connecting adds GenLayer studionet (chain {STUDIONET_CHAIN_ID}, GEN) to MetaMask if it is missing. Your wallet
        must already hold GEN on studionet. Fund it from the Accounts panel in GenLayer Studio.
      </Notice>
    )
  }
  if (!wallet.onStudionet) {
    return (
      <Notice tone="amber" title="Wrong network">
        Switch MetaMask to GenLayer studionet to continue.
      </Notice>
    )
  }
  return null
}

export function Notice({
  tone,
  title,
  children,
}: {
  tone: 'amber' | 'steel' | 'coral'
  title: string
  children: React.ReactNode
}) {
  const palette = {
    amber: 'border-amber/25 bg-amber-soft text-amber',
    steel: 'border-steel/20 bg-steel-soft text-steel',
    coral: 'border-coral/25 bg-coral-soft text-coral',
  }[tone]
  return (
    <div className={`rounded-2xl border p-4 ${palette}`} role="status">
      <p className="text-sm font-semibold">{title}</p>
      <p className="mt-1 text-sm text-ink-soft">{children}</p>
    </div>
  )
}

export function Footer() {
  return (
    <footer className="mx-auto max-w-6xl px-4 pb-12 pt-6 text-xs text-ink-muted">
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
        <span>Deployed to GenLayer studionet via GenLayer Studio.</span>
        <span className="flex items-center gap-4">
          {CONTRACT_ADDRESS && (
            <a className="mono inline-flex items-center gap-1 hover:text-ink" href={addressUrl(CONTRACT_ADDRESS)} target="_blank" rel="noopener noreferrer">
              Contract {shortAddress(CONTRACT_ADDRESS)} <ExternalLink size={12} />
            </a>
          )}
          <a className="inline-flex items-center gap-1 hover:text-ink" href={EXPLORER_URL} target="_blank" rel="noopener noreferrer">
            Explorer <ExternalLink size={12} />
          </a>
        </span>
      </div>
    </footer>
  )
}
