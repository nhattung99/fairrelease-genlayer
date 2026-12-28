export type EscrowStatus =
  | 'FUNDED'
  | 'SHIPPED'
  | 'DISPUTED'
  | 'ESCALATED'
  | 'RELEASED'
  | 'REFUNDED'
  | 'SPLIT'

export type Verdict = 'RELEASE' | 'REFUND' | 'PARTIAL' | 'ESCALATE' | ''

export interface Escrow {
  id: string
  buyer: string
  seller: string
  /** Amount in the smallest GEN unit (18 decimals), as a decimal string. */
  amount: bigint
  terms: string
  listingUrl: string
  policyUrl: string
  trackingUrl: string
  evidenceNote: string
  claim: string
  disputedBy: string
  status: EscrowStatus
  resolution: string
  juryLeaning: string
  verdict: Verdict
  confidence: number
  reason: string
  rounds: number
  resubmitted: boolean
  paidToSeller: bigint
  paidToBuyer: bigint
}

export const CLOSED_STATUSES: EscrowStatus[] = ['RELEASED', 'REFUNDED', 'SPLIT']

export interface TxRecord {
  escrowId: string
  label: string
  hash: string
  at: number
}

export type TxPhase = 'idle' | 'signing' | 'consensus' | 'done' | 'error'

export interface TxState {
  phase: TxPhase
  label: string
  hash?: string
  message?: string
  startedAt?: number
  kind?: 'adjudicate' | 'write'
}
