import { describe, expect, it } from 'vitest'

import { matchRegister, parseNumber, registerNames } from './syntax'

describe('parseNumber', () => {
  it('parses decimal, hex (0x and $), and binary', () => {
    expect(parseNumber('42')).toBe(42)
    expect(parseNumber('0x2A')).toBe(42)
    expect(parseNumber('0X2a')).toBe(42)
    expect(parseNumber('$2A')).toBe(42)
    expect(parseNumber('0b101010')).toBe(42)
  })

  it('rejects non-numbers', () => {
    expect(parseNumber('')).toBeNull()
    expect(parseNumber('x2A')).toBeNull()
    expect(parseNumber('12abc')).toBeNull()
    expect(parseNumber('-5')).toBeNull()
    expect(parseNumber('0b102')).toBeNull()
    expect(parseNumber('label')).toBeNull()
  })
})

describe('registerNames / matchRegister', () => {
  const rBank = { name: 'R', width: 8, count: 4 }
  const acc = { name: 'ACC', width: 8, count: 1 }

  it('names indexed banks R0..Rn and single registers by bare name', () => {
    expect(registerNames(rBank)).toEqual(['R0', 'R1', 'R2', 'R3'])
    expect(registerNames(acc)).toEqual(['ACC'])
  })

  it('matches case-insensitively and validates the index range', () => {
    expect(matchRegister('R2', rBank)).toBe(2)
    expect(matchRegister('r0', rBank)).toBe(0)
    expect(matchRegister('R4', rBank)).toBeNull()
    expect(matchRegister('R', rBank)).toBeNull()
    expect(matchRegister('Rx', rBank)).toBeNull()
    expect(matchRegister('acc', acc)).toBe(0)
    expect(matchRegister('ACC0', acc)).toBeNull()
  })
})
