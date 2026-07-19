import type { RegisterBank } from '../machine/machineModel'

export const IDENT_RE = /^[A-Za-z_][A-Za-z0-9_]*$/

/** Parse a number literal; null when the token is not a number. */
export function parseNumber(token: string): number | null {
  let match = /^(\d+)$/.exec(token)
  if (match?.[1] !== undefined) return Number.parseInt(match[1], 10)
  match = /^0[xX]([0-9a-fA-F]+)$/.exec(token)
  if (match?.[1] !== undefined) return Number.parseInt(match[1], 16)
  match = /^\$([0-9a-fA-F]+)$/.exec(token)
  if (match?.[1] !== undefined) return Number.parseInt(match[1], 16)
  match = /^0[bB]([01]+)$/.exec(token)
  if (match?.[1] !== undefined) return Number.parseInt(match[1], 2)
  return null
}

/** All assembly-visible register names of a bank (single register: bare name). */
export function registerNames(bank: RegisterBank): string[] {
  if (bank.count === 1) return [bank.name]
  return Array.from({ length: bank.count }, (_, i) => `${bank.name}${i}`)
}

/**
 * Match a token as a register of `bank`; returns the register index or null.
 * Case-insensitive.
 */
export function matchRegister(
  token: string,
  bank: RegisterBank,
): number | null {
  const t = token.toLowerCase()
  const name = bank.name.toLowerCase()
  if (bank.count === 1) return t === name ? 0 : null
  if (!t.startsWith(name)) return null
  const rest = t.slice(name.length)
  if (!/^\d+$/.test(rest)) return null
  const index = Number.parseInt(rest, 10)
  return index < bank.count ? index : null
}
