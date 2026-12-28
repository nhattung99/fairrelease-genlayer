import { useState } from 'react'
import { Lock } from 'lucide-react'
import { parseGen } from '../lib/format'

export interface CreateInput {
  seller: string
  terms: string
  listingUrl: string
  policyUrl: string
  amount: bigint
}

const isUrl = (v: string) => /^https?:\/\/\S+$/i.test(v.trim())

export function CreateEscrowForm({
  account,
  disabled,
  disabledReason,
  onCreate,
}: {
  account: string | null
  disabled: boolean
  disabledReason: string | null
  onCreate: (input: CreateInput) => Promise<boolean>
}) {
  const [seller, setSeller] = useState('')
  const [amount, setAmount] = useState('')
  const [terms, setTerms] = useState('')
  const [listingUrl, setListingUrl] = useState('')
  const [policyUrl, setPolicyUrl] = useState('')
  const [touched, setTouched] = useState(false)

  const parsed = parseGen(amount)
  const errors: string[] = []
  if (!/^0x[0-9a-fA-F]{40}$/.test(seller.trim())) errors.push('Enter the seller wallet address (0x followed by 40 hex characters).')
  else if (account && seller.trim().toLowerCase() === account.toLowerCase()) errors.push('You cannot be both buyer and seller.')
  if (!parsed) errors.push('Enter an amount of GEN greater than zero.')
  if (terms.trim().length < 5) errors.push('Describe what was agreed so the jury can judge it.')
  if (!isUrl(listingUrl)) errors.push('The listing URL must start with http:// or https://.')
  if (policyUrl.trim() !== '' && !isUrl(policyUrl)) errors.push('The policy URL must start with http:// or https://.')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (errors.length > 0 || !parsed || disabled) return
    const ok = await onCreate({
      seller: seller.trim(),
      terms: terms.trim(),
      listingUrl: listingUrl.trim(),
      policyUrl: policyUrl.trim(),
      amount: parsed,
    })
    if (ok) {
      setSeller('')
      setAmount('')
      setTerms('')
      setListingUrl('')
      setPolicyUrl('')
      setTouched(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="card p-6" noValidate>
      <h2 className="text-xl font-semibold">New escrow</h2>
      <p className="mt-1 text-sm text-ink-soft">You are the buyer. Your GEN stays locked in the contract until the deal settles.</p>

      <div className="mt-5 space-y-4">
        <div>
          <label className="label" htmlFor="amount">Amount (GEN)</label>
          <input id="amount" className="field mono text-lg" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="seller">Seller address</label>
          <input id="seller" className="field mono" placeholder="0x..." value={seller} onChange={(e) => setSeller(e.target.value)} autoComplete="off" spellCheck={false} />
        </div>
        <div>
          <label className="label" htmlFor="terms">What was agreed</label>
          <textarea id="terms" className="field min-h-[84px] resize-y" placeholder="e.g. Sealed 2021 mechanical keyboard, delivered within 7 days, matching the listing photos." value={terms} onChange={(e) => setTerms(e.target.value)} maxLength={1000} />
        </div>
        <div>
          <label className="label" htmlFor="listing">Listing URL</label>
          <input id="listing" className="field" placeholder="https://..." value={listingUrl} onChange={(e) => setListingUrl(e.target.value)} spellCheck={false} />
        </div>
        <div>
          <label className="label" htmlFor="policy">Policy URL (optional)</label>
          <input id="policy" className="field" placeholder="Return or marketplace policy page" value={policyUrl} onChange={(e) => setPolicyUrl(e.target.value)} spellCheck={false} />
          <p className="mt-1.5 text-xs text-ink-muted">The jury reads this page, so use a public page without a login.</p>
        </div>
      </div>

      {touched && errors.length > 0 && (
        <ul className="mt-4 space-y-1 rounded-xl bg-coral-soft p-3 text-xs text-coral" role="alert">
          {errors.map((m) => (<li key={m}>{m}</li>))}
        </ul>
      )}

      <button type="submit" className="btn-primary mt-5 w-full" disabled={disabled}>
        <Lock size={16} /> Lock {parsed ? `${amount.trim()} GEN` : 'funds'} in escrow
      </button>
      {disabledReason && <p className="mt-2 text-center text-xs text-ink-muted">{disabledReason}</p>}
    </form>
  )
}
