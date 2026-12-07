/**
 * Command palette search.
 *
 * The palette filters with this module rather than cmdk's built-in matcher so
 * that ranking is testable and, above all, so the searchable text is built in
 * one place: item entries index the title, the non-sensitive subtitle, tags and
 * template name only. Masked values, notes fields and anything labelled as a
 * password are never indexed, so typing part of a secret finds nothing.
 */
import { itemSubtitle } from '@/storage/itemFields'
import type { VaultItem, VaultNote, VaultNoteFolder, VaultTemplate } from '@/storage/types'

interface EntryBase {
  /** Unique across the whole index; used as the cmdk item value. */
  key: string
  title: string
  /** Lower-cased text the query is matched against. */
  searchText: string
}

export interface ItemEntry extends EntryBase {
  kind: 'item'
  id: string
  subtitle: string
  icon: string
  favorite: boolean
  /** 0 for the most recently used item, null when not used this session. */
  recentRank: number | null
}

export interface NoteEntry extends EntryBase {
  kind: 'note'
  id: string
  folderPath: string
}

export interface FolderEntry extends EntryBase {
  kind: 'folder'
  id: string
}

export interface ActionEntry<A extends string = string> extends EntryBase {
  kind: 'action'
  id: A
}

export type PaletteEntry<A extends string = string> = ItemEntry | NoteEntry | FolderEntry | ActionEntry<A>

export interface PaletteAction<A extends string = string> {
  id: A
  title: string
  keywords?: readonly string[]
}

export interface PaletteIndex<A extends string = string> {
  items: ItemEntry[]
  notes: NoteEntry[]
  folders: FolderEntry[]
  actions: ActionEntry<A>[]
}

function folderPath(folderId: string | null, byId: ReadonlyMap<string, VaultNoteFolder>): string {
  const parts: string[] = []
  const seen = new Set<string>()
  let current = folderId ? byId.get(folderId) : undefined
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    parts.unshift(current.name)
    current = current.parentId ? byId.get(current.parentId) : undefined
  }
  return parts.join(' / ')
}

function text(...parts: readonly string[]): string {
  return parts.filter(Boolean).join(' ').toLowerCase()
}

export function buildPaletteIndex<A extends string>({
  items,
  templates,
  notes,
  folders,
  recentItemIds,
  actions,
}: {
  items: readonly VaultItem[]
  templates: readonly VaultTemplate[]
  notes: readonly VaultNote[]
  folders: readonly VaultNoteFolder[]
  recentItemIds: readonly string[]
  actions: readonly PaletteAction<A>[]
}): PaletteIndex<A> {
  const templateById = new Map(templates.filter((template) => !template.deleted).map((template) => [template.id, template]))
  const folderById = new Map(folders.map((folder) => [folder.id, folder]))
  const recentRank = new Map(recentItemIds.map((id, index) => [id, index]))

  return {
    items: items.map((item) => {
      const template = item.templateId ? (templateById.get(item.templateId) ?? null) : null
      const subtitle = itemSubtitle(item, template)
      const title = item.title || 'Untitled'
      return {
        kind: 'item',
        key: `item:${item.id}`,
        id: item.id,
        title,
        subtitle,
        icon: template?.icon ?? 'Square',
        favorite: item.favorite === true,
        recentRank: recentRank.get(item.id) ?? null,
        searchText: text(title, subtitle, template?.name ?? '', ...item.tags),
      }
    }),
    notes: notes.map((note) => {
      const path = folderPath(note.folderId ?? null, folderById)
      const title = note.title || 'Untitled'
      return {
        kind: 'note',
        key: `note:${note.id}`,
        id: note.id,
        title,
        folderPath: path,
        searchText: text(title, path),
      }
    }),
    folders: folders.map((folder) => {
      const path = folderPath(folder.id, folderById)
      return { kind: 'folder', key: `folder:${folder.id}`, id: folder.id, title: path, searchText: text(path) }
    }),
    actions: actions.map((action) => ({
      kind: 'action',
      key: `action:${action.id}`,
      id: action.id,
      title: action.title,
      searchText: text(action.title, ...(action.keywords ?? [])),
    })),
  }
}

/**
 * Relevance of an entry for a non-empty query; 0 means no match. Every word of
 * the query must appear somewhere in the entry's searchable text. Title
 * matches rank above other matches, and favourites and recent items get a
 * small boost so they win ties.
 */
export function scoreEntry(entry: PaletteEntry, query: string): number {
  const needle = query.trim().toLowerCase()
  const words = needle.split(/\s+/).filter(Boolean)
  if (words.length === 0) return 0
  if (!words.every((word) => entry.searchText.includes(word))) return 0

  const title = entry.title.toLowerCase()
  let score = title.startsWith(needle) ? 4 : title.includes(needle) ? 3 : words.every((word) => title.includes(word)) ? 2 : 1
  if (entry.kind === 'item') {
    if (entry.favorite) score += 0.5
    if (entry.recentRank !== null) score += 0.4 - entry.recentRank * 0.02
  }
  return score
}

export interface PaletteResults<A extends string = string> {
  favorites: ItemEntry[]
  recent: ItemEntry[]
  items: ItemEntry[]
  notes: NoteEntry[]
  folders: FolderEntry[]
  actions: ActionEntry<A>[]
}

const LIMITS = { items: 25, notes: 12, folders: 6 }

function ranked<T extends PaletteEntry>(entries: readonly T[], query: string, limit?: number): T[] {
  const scored = entries
    .map((entry) => ({ entry, score: scoreEntry(entry, query) }))
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score || left.entry.title.localeCompare(right.entry.title))
    .map(({ entry }) => entry)
  return limit === undefined ? scored : scored.slice(0, limit)
}

/**
 * Groups shown for a query. With no query the palette offers favourites,
 * recent items and actions rather than dumping every record; once the user
 * types, every kind is searched and favourites/recents rank within Items, so
 * no item appears twice.
 */
export function searchPalette<A extends string>(index: PaletteIndex<A>, query: string): PaletteResults<A> {
  if (query.trim().length === 0) {
    const byTitle = (left: ItemEntry, right: ItemEntry) => left.title.localeCompare(right.title)
    return {
      favorites: index.items.filter((entry) => entry.favorite).sort(byTitle),
      recent: index.items
        .filter((entry) => entry.recentRank !== null && !entry.favorite)
        .sort((left, right) => (left.recentRank ?? 0) - (right.recentRank ?? 0)),
      items: [],
      notes: [],
      folders: [],
      actions: index.actions,
    }
  }
  return {
    favorites: [],
    recent: [],
    items: ranked(index.items, query, LIMITS.items),
    notes: ranked(index.notes, query, LIMITS.notes),
    folders: ranked(index.folders, query, LIMITS.folders),
    actions: ranked(index.actions, query),
  }
}
