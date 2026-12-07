import { describe, expect, it } from 'vitest'
import { randomInt, randomShuffle } from '@/crypto/secureRandom'

describe('randomInt', () => {
  it('stays in range for ranges wider than one byte', () => {
    // A one-byte rejection limit is 0 above 256, which used to loop forever.
    for (const max of [257, 1000, 70_000, 2 ** 32]) {
      for (let i = 0; i < 200; i += 1) {
        const value = randomInt(max)
        expect(Number.isInteger(value)).toBe(true)
        expect(value).toBeGreaterThanOrEqual(0)
        expect(value).toBeLessThan(max)
      }
    }
  })

  it('rejects ranges beyond 32 bits', () => {
    expect(() => randomInt(2 ** 32 + 1)).toThrow(RangeError)
  })

  it('shuffles collections longer than 256 entries', () => {
    const items = Array.from({ length: 600 }, (_, index) => index)
    expect(randomShuffle(items).sort((a, b) => a - b)).toEqual(items)
  })
})
