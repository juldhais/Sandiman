import { describe, expect, it } from 'vitest'
import { collectTagCounts, filterByTags } from '@/storage/tags'
import type { VaultItem } from '@/storage/types'

function item(id: string, tags: string[]): VaultItem {
  return {
    id,
    templateId: null,
    title: id,
    values: {},
    customFields: [],
    tags,
    notes: '',
    createdAt: 0,
    updatedAt: 0,
    deleted: false,
  }
}

const items = [
  item('a', ['work', 'email']),
  item('b', ['work']),
  item('c', ['Banking', 'email']),
  item('d', []),
]

describe('collectTagCounts', () => {
  it('counts items per tag and sorts by name, ignoring case', () => {
    expect(collectTagCounts(items)).toEqual([
      { tag: 'Banking', count: 1 },
      { tag: 'email', count: 2 },
      { tag: 'work', count: 2 },
    ])
  })

  it('counts a tag repeated on one item once', () => {
    expect(collectTagCounts([item('x', ['work', 'work'])])).toEqual([{ tag: 'work', count: 1 }])
  })

  it('returns nothing for untagged items', () => {
    expect(collectTagCounts([item('x', [])])).toEqual([])
  })
})

describe('filterByTags', () => {
  it('passes every item when no tag is selected', () => {
    expect(filterByTags(items, []).map((entry) => entry.id)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('keeps items with the selected tag', () => {
    expect(filterByTags(items, ['work']).map((entry) => entry.id)).toEqual(['a', 'b'])
  })

  it('requires every selected tag', () => {
    expect(filterByTags(items, ['work', 'email']).map((entry) => entry.id)).toEqual(['a'])
  })

  it('returns nothing when no item has all selected tags', () => {
    expect(filterByTags(items, ['Banking', 'work'])).toEqual([])
  })
})
