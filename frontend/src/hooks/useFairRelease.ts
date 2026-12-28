import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CONTRACT_ADDRESS,
  errorMessage,
  fetchEscrowsFor,
  loadTxHistory,
  saveTxRecord,
  writeAndWait,
} from '../lib/genlayer'
import type { Escrow, TxRecord, TxState } from '../lib/types'

const IDLE: TxState = { phase: 'idle', label: '' }

export interface RunOptions {
  escrowId: string
  label: string
  functionName: string
  args: (string | number | bigint)[]
  value?: bigint
  kind?: 'adjudicate' | 'write'
}

export function useFairRelease(account: string | null, enabled: boolean) {
  const [escrows, setEscrows] = useState<Escrow[]>([])
  const [refreshing, setRefreshing] = useState(false)
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const [, bumpHistory] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tx, setTx] = useState<TxState>(IDLE)
  const busy = useRef(false)

  const refresh = useCallback(async () => {
    if (!account || !CONTRACT_ADDRESS) return
    setRefreshing(true)
    try {
      const list = await fetchEscrowsFor(account)
      setEscrows(list)
      setLoadError(null)
    } catch (e) {
      setLoadError(errorMessage(e))
    } finally {
      setLoadedFor(account)
      setRefreshing(false)
    }
  }, [account])

  // Small localStorage read; re-evaluated on every render and after each saved record.
  const history: TxRecord[] = account ? loadTxHistory(account) : []
  const loading = refreshing || (enabled && account !== null && loadedFor !== account)

  // Load on connect, then poll gently so the other party's actions show up.
  useEffect(() => {
    if (!account || !enabled) return
    const abort = new AbortController()
    const load = async () => {
      try {
        const list = await fetchEscrowsFor(account)
        if (abort.signal.aborted) return
        setEscrows(list)
        setLoadError(null)
      } catch (e) {
        if (!abort.signal.aborted) setLoadError(errorMessage(e))
      } finally {
        if (!abort.signal.aborted) setLoadedFor(account)
      }
    }
    void load()
    const timer = window.setInterval(() => {
      if (!busy.current) void load()
    }, 20000)
    return () => {
      abort.abort()
      window.clearInterval(timer)
    }
  }, [account, enabled])

  const run = useCallback(
    async (opts: RunOptions): Promise<boolean> => {
      if (!account || busy.current) return false
      busy.current = true
      const kind = opts.kind ?? 'write'
      const startedAt = Date.now()
      setTx({ phase: 'signing', label: opts.label, startedAt, kind })
      try {
        const hash = await writeAndWait({
          account,
          functionName: opts.functionName,
          args: opts.args,
          value: opts.value,
          onSigned: (h) => {
            setTx({ phase: 'consensus', label: opts.label, hash: h, startedAt: Date.now(), kind })
            saveTxRecord(account, { escrowId: opts.escrowId, label: opts.label, hash: h, at: Date.now() })
            bumpHistory((v) => v + 1)
          },
        })
        setTx({ phase: 'done', label: opts.label, hash, kind })
        await refresh()
        return true
      } catch (e) {
        setTx((prev) => ({ phase: 'error', label: opts.label, hash: prev.hash, message: errorMessage(e), kind }))
        await refresh()
        return false
      } finally {
        busy.current = false
      }
    },
    [account, refresh],
  )

  const dismissTx = useCallback(() => setTx(IDLE), [])

  return { escrows, loading, loadError, selectedId, setSelectedId, tx, history, refresh, run, dismissTx }
}
