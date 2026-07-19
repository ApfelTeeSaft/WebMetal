import { describe, expect, it } from 'vitest'

import vectorsJson from '../../../conformance/microop-vectors.json'
import { runVector, vectorFileSchema } from './conformance'

const file = vectorFileSchema.parse(vectorsJson)

describe('conformance vector file', () => {
  it('has unique vector names', () => {
    const names = file.vectors.map((v) => v.name)
    expect(new Set(names).size).toBe(names.length)
  })
})

describe('reference executor conformance', () => {
  for (const vector of file.vectors) {
    it(vector.name, () => {
      const result = runVector(vector, file.defaultModel)
      expect(result.problems, result.problems.join('; ')).toEqual([])
    })
  }
})
