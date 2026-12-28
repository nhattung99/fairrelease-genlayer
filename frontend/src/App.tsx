import { CreateEscrowForm } from './components/CreateEscrowForm'
import type { CreateInput } from './components/CreateEscrowForm'
import { EscrowDetail } from './components/EscrowDetail'
import { EscrowList } from './components/EscrowList'
import { Footer, Header, Hero, SetupNotice } from './components/Chrome'
import { TxBanner } from './components/TxBanner'
import { useFairRelease } from './hooks/useFairRelease'
import { useWallet } from './hooks/useWallet'
import { CONTRACT_ADDRESS } from './lib/genlayer'

export default function App() {
  const wallet = useWallet()
  const ready = CONTRACT_ADDRESS !== null && wallet.account !== null && wallet.onStudionet
  const app = useFairRelease(wallet.account, ready)

  const selected = app.escrows.find((e) => e.id === app.selectedId) ?? app.escrows[0] ?? null
  const busy = app.tx.phase === 'signing' || app.tx.phase === 'consensus'

  const disabledReason = !CONTRACT_ADDRESS
    ? 'Contract not configured yet.'
    : !wallet.account
      ? 'Connect your wallet first.'
      : !wallet.onStudionet
        ? 'Switch to GenLayer studionet first.'
        : busy
          ? 'Another transaction is in progress.'
          : null

  const create = async (input: CreateInput) => {
    const ok = await app.run({
      escrowId: 'new',
      label: 'Create escrow',
      functionName: 'create_escrow',
      args: [input.seller, input.terms, input.listingUrl, input.policyUrl],
      value: input.amount,
    })
    if (ok) app.setSelectedId(null)
    return ok
  }

  return (
    <div className="min-h-dvh">
      <Header wallet={wallet} />
      <Hero />

      <main className="mx-auto max-w-6xl space-y-4 px-4 pb-6">
        <SetupNotice wallet={wallet} />
        {wallet.error && (
          <p className="rounded-2xl border border-coral/25 bg-coral-soft p-4 text-sm text-coral" role="alert">{wallet.error}</p>
        )}
        <TxBanner tx={app.tx} onDismiss={app.dismissTx} />

        <div className="grid items-start gap-5 lg:grid-cols-[400px_1fr]">
          <div className="space-y-5">
            <CreateEscrowForm
              account={wallet.account}
              disabled={disabledReason !== null}
              disabledReason={disabledReason}
              onCreate={create}
            />
          </div>

          <div className="space-y-5">
            <EscrowList
              escrows={app.escrows}
              account={wallet.account}
              selectedId={selected?.id ?? null}
              loading={app.loading}
              error={app.loadError}
              onSelect={app.setSelectedId}
              onRefresh={() => void app.refresh()}
            />
            {selected && wallet.account && (
              <EscrowDetail
                key={selected.id}
                escrow={selected}
                account={wallet.account}
                busy={busy || !wallet.onStudionet}
                history={app.history}
                onRun={app.run}
              />
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  )
}
