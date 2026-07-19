import type { BitField } from './isaModel'

/** Largest value a field can hold. */
export function fieldMaxValue(field: BitField): number {
  return field.width >= 32 ? 0xffffffff : (1 << field.width) - 1
}

/** Do two bit fields overlap (same word, intersecting ranges)? */
export function fieldsOverlap(a: BitField, b: BitField): boolean {
  return (
    a.word === b.word &&
    a.offset < b.offset + b.width &&
    b.offset < a.offset + a.width
  )
}

/** Does the field fit entirely inside a word of `wordWidth` bits? */
export function fieldFitsWord(field: BitField, wordWidth: number): boolean {
  return field.offset + field.width <= wordWidth
}

/**
 * Write `value` into `field` of an instruction's words (returns a copy).
 * Throws RangeError if the value does not fit the field or the field's word
 * is out of range.
 */
export function packField(
  words: readonly number[],
  field: BitField,
  value: number,
): number[] {
  if (value < 0 || value > fieldMaxValue(field)) {
    throw new RangeError(
      `value ${value} does not fit in a ${field.width}-bit field`,
    )
  }
  if (field.word >= words.length) {
    throw new RangeError(`field word ${field.word} outside the instruction`)
  }
  const result = [...words]
  const mask = fieldMaxValue(field)
  const current = result[field.word] ?? 0
  result[field.word] =
    ((current & ~(mask << field.offset)) | (value << field.offset)) >>> 0
  return result
}

/** Read `field` from an instruction's words. */
export function extractField(
  words: readonly number[],
  field: BitField,
): number {
  const word = words[field.word]
  if (word === undefined) {
    throw new RangeError(`field word ${field.word} outside the instruction`)
  }
  return (word >>> field.offset) & fieldMaxValue(field)
}
