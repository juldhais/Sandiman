import { describe, expect, it } from 'vitest'
import { createBuiltinTemplates } from '@/storage/builtins'
import { findCopyTarget, isSensitiveField, itemSubtitle, matchesItemQuery } from '@/storage/itemFields'
import type { VaultItem, VaultTemplate } from '@/storage/types'

const templates = createBuiltinTemplates()
const login = templates.find((template) => template.fields.some((field) => field.id === 'username')) as VaultTemplate
const apiKey = templates.find((template) => template.fields.some((field) => field.id === 'token')) as VaultTemplate

function item(values: Record<string, string>, templateId: string | null, extra: Partial<VaultItem> = {}): VaultItem {
  return {
    id: 'item',
    templateId,
    title: 'Item',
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

describe('isSensitiveField', () => {
  it('flags masked, note and password-labelled fields', () => {
    expect(isSensitiveField({ id: 'x', label: 'PIN', type: 'masked' })).toBe(true)
    expect(isSensitiveField({ id: 'x', label: 'Notes', type: 'note' })).toBe(true)
    expect(isSensitiveField({ id: 'secret', label: 'Password', type: 'text' })).toBe(true)
    expect(isSensitiveField({ id: 'username', label: 'Username', type: 'text' })).toBe(false)
  })
})

describe('itemSubtitle', () => {
  it('prefers the username and never shows the password', () => {
    const entry = item({ username: 'alice', password: 'hunter2', url: 'example.com' }, login.id)
    expect(itemSubtitle(entry, login)).toBe('alice')
  })

  it('skips a custom field labelled Password even when typed as text', () => {
    const entry = item({}, null, {
      customFields: [
        { id: 'c1', label: 'Password', type: 'text', required: false, copyable: true, value: 'hunter2' },
        { id: 'c2', label: 'Host', type: 'text', required: false, copyable: true, value: 'db.local' },
      ],
    })
    expect(itemSubtitle(entry, null)).toBe('db.local')
  })
})

describe('findCopyTarget', () => {
  it('finds the password as a secret and the username as plain text', () => {
    const entry = item({ username: 'alice', password: 'hunter2' }, login.id)
    expect(findCopyTarget(entry, login, 'password')).toEqual({ label: 'Password', value: 'hunter2', secret: true })
    expect(findCopyTarget(entry, login, 'username')).toEqual({ label: 'Username', value: 'alice', secret: false })
  })

  it('falls back to the first masked field for the password shortcut', () => {
    const entry = item({ token: 'tok_123', account: 'svc' }, apiKey.id)
    expect(findCopyTarget(entry, apiKey, 'password')?.value).toBe('tok_123')
  })

  it('returns null when the field is missing or empty', () => {
    const entry = item({ username: '', password: 'hunter2' }, login.id)
    expect(findCopyTarget(entry, login, 'username')).toBeNull()
    expect(findCopyTarget(item({}, null), null, 'password')).toBeNull()
  })

  it('matches a custom login-name label', () => {
    const entry = item({}, null, {
      customFields: [{ id: 'c1', label: 'Email', type: 'text', required: false, copyable: true, value: 'a@b.c' }],
    })
    expect(findCopyTarget(entry, null, 'username')?.value).toBe('a@b.c')
  })
})

describe('matchesItemQuery', () => {
  const entry = item({ username: 'alice', password: 'hunter2', url: 'example.com' }, login.id, {
    title: 'GitHub',
    tags: ['work'],
    notes: 'recovery code 7741',
    customFields: [
      { id: 'c1', label: 'PIN', type: 'masked', required: false, copyable: true, value: '0042' },
      { id: 'c2', label: 'Password', type: 'text', required: false, copyable: true, value: 'plain-secret' },
      { id: 'c3', label: 'Region', type: 'text', required: false, copyable: false, value: 'eu-west' },
    ],
  })

  it('matches title, tags and visible field values, ignoring case', () => {
    expect(matchesItemQuery(entry, login, 'github')).toBe(true)
    expect(matchesItemQuery(entry, login, 'WORK')).toBe(true)
    expect(matchesItemQuery(entry, login, 'alice')).toBe(true)
    expect(matchesItemQuery(entry, login, 'example')).toBe(true)
    expect(matchesItemQuery(entry, login, 'eu-west')).toBe(true)
  })

  it('never matches hidden values', () => {
    for (const hidden of ['hunter2', '0042', 'plain-secret', '7741']) {
      expect(matchesItemQuery(entry, login, hidden)).toBe(false)
    }
  })

  it('matches everything for a blank query', () => {
    expect(matchesItemQuery(entry, login, '   ')).toBe(true)
  })
})
