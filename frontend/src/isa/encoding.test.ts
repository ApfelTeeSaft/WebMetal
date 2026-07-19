import { describe, expect, it } from 'vitest'

import {
  extractField,
  fieldFitsWord,
  fieldMaxValue,
  fieldsOverlap,
  packField,
} from './encoding'

describe('fieldMaxValue', () => {
  it('computes the max for widths incl. 32', () => {
    expect(fieldMaxValue({ word: 0, offset: 0, width: 1 })).toBe(1)
    expect(fieldMaxValue({ word: 0, offset: 0, width: 8 })).toBe(255)
    expect(fieldMaxValue({ word: 0, offset: 0, width: 32 })).toBe(0xffffffff)
  })
})

describe('fieldsOverlap', () => {
  it('detects overlaps within a word only', () => {
    const a = { word: 0, offset: 0, width: 4 }
    expect(fieldsOverlap(a, { word: 0, offset: 3, width: 2 })).toBe(true)
    expect(fieldsOverlap(a, { word: 0, offset: 4, width: 4 })).toBe(false)
    expect(fieldsOverlap(a, { word: 1, offset: 0, width: 4 })).toBe(false)
  })
})

describe('fieldFitsWord', () => {
  it('checks offset + width against the word width', () => {
    expect(fieldFitsWord({ word: 0, offset: 4, width: 4 }, 8)).toBe(true)
    expect(fieldFitsWord({ word: 0, offset: 5, width: 4 }, 8)).toBe(false)
  })
})

describe('packField / extractField', () => {
  it('round-trips values in nibble fields', () => {
    let words = [0, 0]
    words = packField(words, { word: 0, offset: 0, width: 8 }, 0x21)
    words = packField(words, { word: 1, offset: 4, width: 4 }, 0x3)
    words = packField(words, { word: 1, offset: 0, width: 4 }, 0x5)
    expect(words).toEqual([0x21, 0x35])
    expect(extractField(words, { word: 1, offset: 4, width: 4 })).toBe(3)
    expect(extractField(words, { word: 1, offset: 0, width: 4 })).toBe(5)
  })

  it('overwrites only the field bits', () => {
    const words = packField([0xff], { word: 0, offset: 2, width: 3 }, 0)
    expect(words).toEqual([0b11100011])
  })

  it('does not mutate its input', () => {
    const original = [0]
    packField(original, { word: 0, offset: 0, width: 4 }, 7)
    expect(original).toEqual([0])
  })

  it('rejects values that do not fit', () => {
    expect(() => packField([0], { word: 0, offset: 0, width: 4 }, 16)).toThrow(
      RangeError,
    )
    expect(() => packField([0], { word: 0, offset: 0, width: 4 }, -1)).toThrow(
      RangeError,
    )
  })

  it('rejects out-of-instruction words', () => {
    expect(() => packField([0], { word: 1, offset: 0, width: 4 }, 1)).toThrow(
      RangeError,
    )
    expect(() => extractField([0], { word: 2, offset: 0, width: 4 })).toThrow(
      RangeError,
    )
  })
})
