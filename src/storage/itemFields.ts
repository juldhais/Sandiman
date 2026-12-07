/**
 * Field-level rules for presenting items outside their detail view: list
 * subtitles, search indexes and copy shortcuts.
 *
 * The secret test lives here so every surface that shows or indexes item text
 * agrees on what must never appear outside a deliberate reveal or copy.
 */
import { resolveFields, type ResolvedField } from './templateEngine'
import type { FieldDef, VaultItem, VaultTemplate } from './types'

/**
 * True for fields whose value must never be shown in lists or indexed for
 * search: masked fields, free-form notes, and anything labelled as a password
 * even if a custom template typed it as plain text.
 */
export function isSensitiveField(def: Pick<FieldDef, 'id' | 'label' | 'type'>): boolean {
  return (
    def.type === 'masked' ||
    def.type === 'note' ||
    def.id.toLowerCase() === 'password' ||
    def.label.toLowerCase() === 'password'
  )
}

/** Short secondary line: the first non-empty, non-sensitive field value. */
export function itemSubtitle(item: VaultItem, template: VaultTemplate | null): string {
  const fields = resolveFields(item, template).filter(
    (field) => field.value.trim() && !isSensitiveField(field.def),
  )
  const preferred =
    fields.find((field) => field.id === 'username') ??
    fields.find((field) => field.id === 'cardNumber') ??
    fields[0]
  return preferred?.value.trim() ?? ''
}

export interface CopyTarget {
  label: string
  value: string
  /** Secrets go through the auto-clearing clipboard path. */
  secret: boolean
}

const USERNAME_LABEL = /^(user ?name|e-?mail|login|account)$/i

function populated(item: VaultItem, template: VaultTemplate | null): ResolvedField[] {
  return resolveFields(item, template).filter((field) => field.value.trim().length > 0)
}

/**
 * The field a copy shortcut should copy.
 *
 * - `password`: a field with id or label "password", else the item's first
 *   masked field (an API token, a licence key).
 * - `username`: a field with id "username", else one labelled like a login
 *   name. Never a sensitive field.
 */
export function findCopyTarget(
  item: VaultItem,
  template: VaultTemplate | null,
  kind: 'password' | 'username',
): CopyTarget | null {
  const fields = populated(item, template)
  const field =
    kind === 'password'
      ? (fields.find(
          (candidate) =>
            candidate.def.type === 'masked' &&
            (candidate.id.toLowerCase() === 'password' || candidate.def.label.toLowerCase() === 'password'),
        ) ?? fields.find((candidate) => candidate.def.type === 'masked'))
      : (fields.find((candidate) => candidate.id === 'username' && !isSensitiveField(candidate.def)) ??
        fields.find((candidate) => USERNAME_LABEL.test(candidate.def.label.trim()) && !isSensitiveField(candidate.def)))
  if (!field) return null
  return { label: field.def.label, value: field.value, secret: field.def.type === 'masked' }
}

/**
 * Item-list search: a case-insensitive substring match on the title, tags and
 * non-sensitive field values.
 *
 * Hidden values (masked fields, note fields, password-labelled fields and the
 * item's notes) are deliberately not searched. They stay hidden until revealed
 * in the detail view, and matching on them would let anyone at the screen
 * confirm a guessed password by watching which item the list narrows to.
 */
export function matchesItemQuery(item: VaultItem, template: VaultTemplate | null, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (needle.length === 0) return true

  if (item.title.toLowerCase().includes(needle)) return true
  if (item.tags.some((tag) => tag.toLowerCase().includes(needle))) return true
  return resolveFields(item, template).some(
    (field) => !isSensitiveField(field.def) && field.value.toLowerCase().includes(needle),
  )
}
