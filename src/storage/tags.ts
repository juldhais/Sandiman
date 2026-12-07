/** Tag rules for vault items: counting and match-all filtering. */
import type { VaultItem } from './types'

export interface TagCount {
  tag: string
  count: number
}

/** Every tag in use with the number of items carrying it, sorted by name. */
export function collectTagCounts(items: readonly VaultItem[]): TagCount[] {
  const counts = new Map<string, number>()
  for (const item of items) {
    // An item listing the same tag twice still counts once.
    for (const tag of new Set(item.tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  return Array.from(counts, ([tag, count]) => ({ tag, count })).sort((left, right) =>
    left.tag.localeCompare(right.tag, undefined, { sensitivity: 'base' }),
  )
}

/**
 * Items carrying every selected tag. With nothing selected the filter is off
 * and every item passes, so the Tags view starts as the full list.
 */
export function filterByTags<T extends Pick<VaultItem, 'tags'>>(
  items: readonly T[],
  selected: readonly string[],
): T[] {
  if (selected.length === 0) return [...items]
  return items.filter((item) => selected.every((tag) => item.tags.includes(tag)))
}
