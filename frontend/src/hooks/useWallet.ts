import { useCallback, useEffect, useState } from 'react'
import { STUDIONET_CHAIN_ID_HEX, ensureStudionet, errorMessage, getProvider } from '../lib/genlayer'

export interface WalletState {
  hasWallet: boolean
  account: string | null
  onStudionet: boolean
  connecting: boolean
  error: string | null
  connect: () => Promise<void>
  switchNetwork: () => Promise<void>
}

export function useWallet(): WalletState {
  const [account, setAccount] = useState<string | null>(null)
  const [chainId, setChainId] = useState<string | null>(null)
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const provider = getProvider()

  // Restore an already-authorised session without prompting.
  useEffect(() => {
    const eth = getProvider()
    if (!eth) return
    let cancelled = false
    void (async () => {
      try {
        const accounts = (await eth.request({ method: 'eth_accounts' })) as string[]
        const id = (await eth.request({ method: 'eth_chainId' })) as string
        if (cancelled) return
        setAccount(accounts[0] ?? null)
        setChainId(id)
      } catch {
        /* no session to restore */
      }
    })()

    const onAccounts = (accounts: unknown) => {
      const list = Array.isArray(accounts) ? (accounts as string[]) : []
      setAccount(list[0] ?? null)
    }
    const onChain = (id: unknown) => setChainId(typeof id === 'string' ? id : null)
    eth.on?.('accountsChanged', onAccounts)
    eth.on?.('chainChanged', onChain)
    return () => {
      cancelled = true
      eth.removeListener?.('accountsChanged', onAccounts)
      eth.removeListener?.('chainChanged', onChain)
    }
  }, [])

  const switchNetwork = useCallback(async () => {
    const eth = getProvider()
    if (!eth) return
    setError(null)
    try {
      await ensureStudionet(eth)
      setChainId((await eth.request({ method: 'eth_chainId' })) as string)
    } catch (e) {
      setError(errorMessage(e))
    }
  }, [])

  const connect = useCallback(async () => {
    const eth = getProvider()
    if (!eth) {
      setError('No browser wallet found. Install MetaMask to continue.')
      return
    }
    setConnecting(true)
    setError(null)
    try {
      const accounts = (await eth.request({ method: 'eth_requestAccounts' })) as string[]
      setAccount(accounts[0] ?? null)
      await ensureStudionet(eth)
      setChainId((await eth.request({ method: 'eth_chainId' })) as string)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setConnecting(false)
    }
  }, [])

  return {
    hasWallet: provider !== null,
    account,
    onStudionet: chainId !== null && chainId.toLowerCase() === STUDIONET_CHAIN_ID_HEX.toLowerCase(),
    connecting,
    error,
    connect,
    switchNetwork,
  }
}
