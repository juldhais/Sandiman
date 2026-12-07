import { describe, expect, it } from 'vitest'
import { createBuiltinTemplates } from '@/storage/builtins'
import type { VaultItem, VaultNote, VaultNoteFolder, VaultTemplate } from '@/storage/types'
import { buildPaletteIndex, scoreEntry, searchPalette } from '@/components/shell/paletteIndex'

const templates = createBuiltinTemplates()
const login = templates.find((template) => template.fields.some((field) => field.id === 'username')) as VaultTemplate

function item(id: string, title: string, values: Record<string, string>, extra: Partial<VaultItem> = {}): VaultItem {
  return {
    id,
    templateId: login.id,
    title,
    values,
    customFields: [],
    tags: [],
    notes: '',
    createdAt: 0,
    updatedAt: 0,
    deleted: false,
    ...extra,
  }
}

const items = [
  item('gh', 'GitHub', { username: 'alice', password: 'hunter2-secret' }, { tags: ['work'] }),
  item('bank', 'Bank', { username: 'alice.b', password: 'p4ss' }, { favorite: true, notes: 'vault-pin 9911' }),
  item('mail', 'Email', { username: 'a@mail' }),
  item('git', 'Gitea', { username: 'admin' }, {
    customFields: [{ id: 'c1', label: 'Password', type: 'text', required: false, copyable: true, value: 'plain-but-secret' }],
  }),
]
const folders: VaultNoteFolder[] = [
  { id: 'f1', name: 'Projects', parentId: null, createdAt: 0, updatedAt: 0, deleted: false },
  { id: 'f2', name: 'Sandiman', parentId: 'f1', createdAt: 0, updatedAt: 0, deleted: false },
]
const notes: VaultNote[] = [
  { id: 'n1', title: 'Roadmap', markdown: 'body mentions hunter2', folderId: 'f2', createdAt: 0, updatedAt: 0, deleted: false },
]

const index = buildPaletteIndex({
  items,
  templates,
  notes,
  folders,
  recentItemIds: ['mail', 'gh'],
  actions: [
    { id: 'lock', title: 'Lock vault', keywords: ['sign out'] },
    { id: 'add-item', title: 'Add item' },
  ],
})

describe('palette index', () => {
  it('never indexes masked values, password-labelled fields, item notes or note bodies', () => {
    for (const secret of ['hunter2', 'p4ss', 'plain-but-secret', '9911']) {
      const results = searchPalette(index, secret)
      expect(results.items).toEqual([])
      expect(results.notes).toEqual([])
      const everything = [...index.items, ...index.notes, ...index.folders, ...index.actions]
      expect(everything.some((entry) => entry.searchText.includes(secret))).toBe(false)
    }
  })

  it('indexes title, safe subtitle, tags and template name', () => {
    expect(searchPalette(index, 'work').items.map((entry) => entry.id)).toEqual(['gh'])
    expect(searchPalette(index, 'alice.b').items.map((entry) => entry.id)).toEqual(['bank'])
    expect(searchPalette(index, login.name).items.length).toBe(items.length)
  })

  it('shows favourites, recents and actions for an empty query, without duplicates', () => {
    const results = searchPalette(index, '  ')
    expect(results.favorites.map((entry) => entry.id)).toEqual(['bank'])
    expect(results.recent.map((entry) => entry.id)).toEqual(['mail', 'gh'])
    expect(results.items).toEqual([])
    expect(results.actions.map((entry) => entry.id)).toEqual(['lock', 'add-item'])
  })

  it('ranks title prefix matches first and requires every word', () => {
    expect(searchPalette(index, 'git').items.map((entry) => entry.id)).toEqual(['gh', 'git'])
    expect(searchPalette(index, 'git work').items.map((entry) => entry.id)).toEqual(['gh'])
  })

  it('searches note titles, folder paths and action keywords', () => {
    expect(searchPalette(index, 'roadmap').notes.map((entry) => entry.id)).toEqual(['n1'])
    expect(searchPalette(index, 'projects sandiman').folders.map((entry) => entry.title)).toEqual(['Projects / Sandiman'])
    expect(searchPalette(index, 'sign out').actions.map((entry) => entry.id)).toEqual(['lock'])
  })

  it('boosts favourites and recent items on ties', () => {
    const fav = index.items.find((entry) => entry.id === 'bank')!
    const plain = { ...fav, favorite: false, recentRank: null }
    expect(scoreEntry(fav, 'alice')).toBeGreaterThan(scoreEntry(plain, 'alice'))
  })
})
