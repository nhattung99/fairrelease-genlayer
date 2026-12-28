const DECIMALS = 18
const ONE = 10n ** BigInt(DECIMALS)

/** Parse a decimal GEN amount such as "1.25" into its smallest unit. Returns null when invalid. */
export function parseGen(input: string): bigint | null {
  const text = input.trim()
  if (!/^\d+(\.\d{0,18})?$/.test(text)) return null
  const [whole, frac = ''] = text.split('.')
  const value = BigInt(whole) * ONE + BigInt(frac.padEnd(DECIMALS, '0') || '0')
  return value > 0n ? value : null
}

/** Format a smallest-unit amount as GEN with up to `maxFraction` digits, trimming zeros. */
export function formatGen(value: bigint, maxFraction = 4): string {
  const whole = value / ONE
  const frac = (value % ONE).toString().padStart(DECIMALS, '0').slice(0, maxFraction)
  const trimmed = frac.replace(/0+$/, '')
  const wholeText = whole.toLocaleString('en-US')
  return trimmed ? `${wholeText}.${trimmed}` : wholeText
}

export function shortAddress(address: string): string {
  if (address.length < 12) return address
  return `${address.slice(0, 6)}...${address.slice(-4)}`
}

export function sameAddress(a: string | null | undefined, b: string | null | undefined): boolean {
  return !!a && !!b && a.toLowerCase() === b.toLowerCase()
}

export function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}
