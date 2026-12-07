/**
 * Recently used vault items.
 *
 * Recents are session memory only: they live in the store, are cleared on
 * lock, and are never written to IndexedDB or the sync payload. Recording a
 * "use" on the item itself would bump `updatedAt` and turn every copied
 * password into a sync commit.
 */

export const MAX_RECENT_ITEMS = 10

/** Moves `id` to the front, dropping any earlier entry and trimming to `max`. */
export function pushRecent(list: readonly string[], id: string, max = MAX_RECENT_ITEMS): string[] {
  return [id, ...list.filter((entry) => entry !== id)].slice(0, Math.max(0, max))
}

/**
 * Resolves recent ids to live items in most-recent-first order, skipping ids
 * whose item has since been deleted.
 */
export function resolveRecent<T extends { id: string }>(ids: readonly string[], items: readonly T[]): T[] {
  const byId = new Map(items.map((item) => [item.id, item]))
  return ids.flatMap((id) => {
    const item = byId.get(id)
    return item ? [item] : []
  })
}
