import { describe, expect, it } from 'vitest'
import { MAX_RECENT_ITEMS, pushRecent, resolveRecent } from '@/state/recents'

describe('pushRecent', () => {
  it('puts the newest id first', () => {
    expect(pushRecent(['a', 'b'], 'c')).toEqual(['c', 'a', 'b'])
  })

  it('moves an existing id to the front instead of duplicating it', () => {
    expect(pushRecent(['a', 'b', 'c'], 'c')).toEqual(['c', 'a', 'b'])
  })

  it('caps the list', () => {
    const full = Array.from({ length: MAX_RECENT_ITEMS }, (_, index) => `id-${index}`)
    const next = pushRecent(full, 'new')
    expect(next).toHaveLength(MAX_RECENT_ITEMS)
    expect(next[0]).toBe('new')
    expect(next).not.toContain(`id-${MAX_RECENT_ITEMS - 1}`)
  })

  it('does not change the input list', () => {
    const list = ['a']
    pushRecent(list, 'b')
    expect(list).toEqual(['a'])
  })
})

describe('resolveRecent', () => {
  it('keeps recent order and drops deleted items', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    expect(resolveRecent(['c', 'gone', 'a'], items).map((item) => item.id)).toEqual(['c', 'a'])
  })
})
