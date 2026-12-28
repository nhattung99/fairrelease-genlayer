import { createClient } from 'genlayer-js'
import { studionet } from 'genlayer-js/chains'
import type { Escrow, EscrowStatus, TxRecord, Verdict } from './types'

// ---------------------------------------------------------------------------
// Network + contract configuration. Everything is public; there are no keys.
// ---------------------------------------------------------------------------

type HexAddress = `0x${string}`
type TxHash = Parameters<ReturnType<typeof makeClient>['waitForTransactionReceipt']>[0]['hash']

const rawAddress = (import.meta.env.VITE_CONTRACT_ADDRESS ?? '').trim()

export const CONTRACT_ADDRESS: HexAddress | null = /^0x[0-9a-fA-F]{40}$/.test(rawAddress)
  ? (rawAddress as HexAddress)
  : null

export const CONTRACT_ADDRESS_INVALID = rawAddress !== '' && CONTRACT_ADDRESS === null

export const STUDIONET_CHAIN_ID = studionet.id
export const STUDIONET_CHAIN_ID_HEX = `0x${studionet.id.toString(16)}`
export const STUDIONET_RPC_URL = 'https://studio.genlayer.com/api'
export const EXPLORER_URL = 'https://genlayer-explorer.vercel.app'

export function txUrl(hash: string): string {
  return `${EXPLORER_URL}/tx/${hash}`
}

export function addressUrl(address: string): string {
  return `${EXPLORER_URL}/address/${address}`
}

// ---------------------------------------------------------------------------
// MetaMask (EIP-1193) helpers
// ---------------------------------------------------------------------------

export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>
  on?: (event: string, handler: (...args: unknown[]) => void) => void
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void
}

declare global {
  interface Window {
    ethereum?: Eip1193Provider
  }
}

export function getProvider(): Eip1193Provider | null {
  return typeof window !== 'undefined' && window.ethereum ? window.ethereum : null
}

function errorCode(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code: unknown }).code
    return typeof code === 'number' ? code : undefined
  }
  return undefined
}

/** Switch MetaMask to GenLayer studionet, adding the network first when it is unknown. */
export async function ensureStudionet(provider: Eip1193Provider): Promise<void> {
  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: STUDIONET_CHAIN_ID_HEX }],
    })
  } catch (error) {
    // 4902: chain not added yet. Some wallets report it as -32603.
    if (errorCode(error) === 4902 || errorCode(error) === -32603) {
      await provider.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: STUDIONET_CHAIN_ID_HEX,
            chainName: 'GenLayer Studio Network',
            nativeCurrency: { name: 'GEN Token', symbol: 'GEN', decimals: 18 },
            rpcUrls: [STUDIONET_RPC_URL],
            blockExplorerUrls: [EXPLORER_URL],
          },
        ],
      })
      return
    }
    throw error
  }
}

export function errorMessage(error: unknown): string {
  if (errorCode(error) === 4001) return 'You rejected the request in your wallet.'
  if (error instanceof Error && error.message) {
    const first = error.message.split('\n')[0]
    return first.length > 240 ? `${first.slice(0, 240)}...` : first
  }
  if (typeof error === 'string') return error
  return 'Something went wrong. Please try again.'
}

// ---------------------------------------------------------------------------
// genlayer-js client. MetaMask signs; the account is the connected address.
// ---------------------------------------------------------------------------

export function makeClient(userAddress?: string) {
  return createClient({
    chain: studionet,
    account: userAddress ? (userAddress as HexAddress) : undefined,
  })
}

// ---------------------------------------------------------------------------
// Decoding contract views into typed objects
// ---------------------------------------------------------------------------

function asRecord(value: unknown): Record<string, unknown> {
  if (value instanceof Map) return Object.fromEntries(value.entries() as Iterable<[string, unknown]>)
  if (typeof value === 'object' && value !== null) return value as Record<string, unknown>
  return {}
}

function asText(value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'bigint') return value.toString()
  return ''
}

function asBig(value: unknown): bigint {
  try {
    if (typeof value === 'bigint') return value
    if (typeof value === 'number') return BigInt(Math.trunc(value))
    if (typeof value === 'string' && /^\d+$/.test(value)) return BigInt(value)
  } catch {
    /* fall through */
  }
  return 0n
}

function asInt(value: unknown): number {
  return Number(asBig(value))
}

const STATUSES: EscrowStatus[] = ['FUNDED', 'SHIPPED', 'DISPUTED', 'ESCALATED', 'RELEASED', 'REFUNDED', 'SPLIT']
const VERDICTS: Verdict[] = ['RELEASE', 'REFUND', 'PARTIAL', 'ESCALATE', '']

export function normalizeEscrow(raw: unknown): Escrow {
  const r = asRecord(raw)
  const status = asText(r.status) as EscrowStatus
  const verdict = asText(r.verdict) as Verdict
  return {
    id: asText(r.id),
    buyer: asText(r.buyer),
    seller: asText(r.seller),
    amount: asBig(r.amount),
    terms: asText(r.terms),
    listingUrl: asText(r.listing_url),
    policyUrl: asText(r.policy_url),
    trackingUrl: asText(r.tracking_url),
    evidenceNote: asText(r.evidence_note),
    claim: asText(r.claim),
    disputedBy: asText(r.disputed_by),
    status: STATUSES.includes(status) ? status : 'FUNDED',
    resolution: asText(r.resolution),
    juryLeaning: asText(r.jury_leaning),
    verdict: VERDICTS.includes(verdict) ? verdict : '',
    confidence: asInt(r.confidence),
    reason: asText(r.reason),
    rounds: asInt(r.rounds),
    resubmitted: r.resubmitted === true,
    paidToSeller: asBig(r.paid_to_seller),
    paidToBuyer: asBig(r.paid_to_buyer),
  }
}

export async function fetchEscrowsFor(address: string): Promise<Escrow[]> {
  if (!CONTRACT_ADDRESS) return []
  const client = makeClient()
  const result: unknown = await client.readContract({
    address: CONTRACT_ADDRESS,
    functionName: 'list_escrows_for',
    args: [address],
    jsonSafeReturn: true,
  })
  const list = Array.isArray(result) ? (result as unknown[]) : []
  return list.map(normalizeEscrow)
}

// ---------------------------------------------------------------------------
// Writes: sign with MetaMask, then wait for validator consensus
// ---------------------------------------------------------------------------

export interface WriteRequest {
  account: string
  functionName: string
  args: (string | number | bigint)[]
  value?: bigint
  onSigned?: (hash: string) => void
}

const ACCEPTED_RESULTS = ['AGREE', 'MAJORITY_AGREE']

function collectErrorStrings(node: unknown, out: string[], depth = 0): void {
  if (depth > 6 || out.length > 5) return
  if (Array.isArray(node)) {
    for (const item of node) collectErrorStrings(item, out, depth + 1)
  } else if (typeof node === 'object' && node !== null) {
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      if (typeof value === 'string' && ['stderr', 'payload', 'error', 'message'].includes(key) && value.trim()) {
        out.push(value.trim())
      } else {
        collectErrorStrings(value, out, depth + 1)
      }
    }
  }
}

function contractErrorText(receipt: unknown): string {
  const found: string[] = []
  const leader = (receipt as { consensus_data?: { leader_receipt?: unknown } } | null)?.consensus_data?.leader_receipt
  collectErrorStrings(leader, found)
  const text = found.find((s) => s.length < 400) ?? ''
  return text.replace(/^.*UserError[:(]?\s*/s, '').slice(0, 240)
}

export async function writeAndWait(request: WriteRequest): Promise<string> {
  if (!CONTRACT_ADDRESS) throw new Error('The FairRelease contract is not configured yet.')
  const client = makeClient(request.account)

  // studionet requires explicit fees on every write. The SDK simulates the call and
  // returns {distribution, feeValue} (plus message allocations), so nothing is hardcoded.
  // Every write in this app goes through this function, so none can skip the estimate.
  const fees = await client.estimateTransactionFeesForWrite({
    address: CONTRACT_ADDRESS,
    functionName: request.functionName,
    args: request.args,
    value: request.value ?? 0n,
  })

  const sent: unknown = await client.writeContract({
    address: CONTRACT_ADDRESS,
    functionName: request.functionName,
    args: request.args,
    value: request.value ?? 0n,
    fees: {
      distribution: fees.distribution,
      feeValue: fees.feeValue,
      messageAllocations: fees.messageAllocations,
    },
  })
  if (typeof sent !== 'string') throw new Error('The wallet did not return a transaction hash.')
  request.onSigned?.(sent)

  // Wait for validators to reach a decision (can take several minutes for adjudication).
  const receipt = await client.waitForTransactionReceipt({
    hash: sent as TxHash,
    waitUntil: 'decided',
    interval: 4000,
    retries: 180,
  })

  const execution = receipt.txExecutionResultName
  if (execution === 'FINISHED_WITH_ERROR') {
    const detail = contractErrorText(receipt)
    throw new Error(detail ? `The contract rejected this action: ${detail}` : 'The contract rejected this action. Refresh and check the escrow status.')
  }
  const result = receipt.resultName
  if (result && !ACCEPTED_RESULTS.includes(result)) {
    throw new Error(`Validators did not reach agreement (${result.toLowerCase().replace(/_/g, ' ')}). Try again in a moment.`)
  }
  return sent
}

// ---------------------------------------------------------------------------
// Local transaction history (hashes the user's own wallet produced)
// ---------------------------------------------------------------------------

const storageKey = (address: string) => `fairrelease:tx:${STUDIONET_CHAIN_ID}:${(CONTRACT_ADDRESS ?? '').toLowerCase()}:${address.toLowerCase()}`

export function loadTxHistory(address: string): TxRecord[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey(address)) ?? '[]')
    return Array.isArray(parsed) ? (parsed as TxRecord[]) : []
  } catch {
    return []
  }
}

export function saveTxRecord(address: string, record: TxRecord): TxRecord[] {
  const next = [record, ...loadTxHistory(address).filter((r) => r.hash !== record.hash)].slice(0, 100)
  try {
    localStorage.setItem(storageKey(address), JSON.stringify(next))
  } catch {
    /* storage may be unavailable; history is a convenience only */
  }
  return next
}
