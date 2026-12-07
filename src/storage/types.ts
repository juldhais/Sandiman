import type { GitHubSyncConfig } from '@/sync/types'

/**
 * Core vault domain model.
 *
 * The vault is template-driven: a template declares a list of field
 * definitions, and an item holds one value per field, keyed by field id.
 * Keying by id rather than by label is what lets a template be edited without
 * invalidating existing items.
 */

/** Input controls a field can render as. */
export const FIELD_TYPES = [
  'text',
  'masked',
  'number',
  'date',
  'cardExpiry',
  'expiryDate',
  'boolean',
  'url',
  'note',
] as const

export type FieldType = (typeof FIELD_TYPES)[number]

/**
 * A single field definition.
 *
 * The same type describes both template fields and an item's ad-hoc custom
 * fields; the difference is only where the definition lives.
 */
export interface FieldDef {
  id: string
  label: string
  type: FieldType
  required: boolean
  /** Renders a click-to-copy button next to the value. */
  copyable: boolean
  /** Legacy saved templates may still carry this pre-type expiry marker. */
  expiry?: boolean
  placeholder?: string
  defaultValue?: string
}

/**
 * An ad-hoc field attached to one item only.
 *
 * Values are stored inline rather than in the item's `values` map so that
 * orphaned custom fields are easy to enumerate on the item detail view.
 */
export interface CustomField extends FieldDef {
  value: string
}

/**
 * Templates are syncable too, so deleting one has to propagate between devices.
 * They are not filtered out of the store the way deleted items are: a
 * template-less item still renders its values, so a stale template reference is
 * harmless.
 */
export interface VaultTemplate {
  id: string
  name: string
  /** Name of a lucide-react icon, e.g. `KeyRound`. */
  icon: string
  /** Built-in templates cannot be deleted, only duplicated. */
  builtIn: boolean
  fields: FieldDef[]
  createdAt: number
  updatedAt: number
  /** Soft delete, so template deletions propagate through sync. */
  deleted: boolean
}

/** Sync bookkeeping shared with the merge engine. */
export interface Syncable {
  id: string
  createdAt: number
  updatedAt: number
  /**
   * Soft delete. Required for merge: with only `updatedAt`, a delete on device A
   * would be resurrected by a stale copy of the item on device B.
   */
  deleted: boolean
}

export interface VaultItem extends Syncable {
  /** Null once the backing template has been removed. */
  templateId: string | null
  /** Static display title; separate from template fields and never reordered or deleted. */
  title: string
  /** Field id to value, covering both template fields and template-less items. */
  values: Record<string, string>
  customFields: CustomField[]
  /** Per-item display order; omitted ids follow their natural template order. */
  fieldOrder?: string[]
  /** Template fields explicitly removed from this item. */
  hiddenFieldIds?: string[]
  tags: string[]
  notes: string
  /**
   * Starred by the user. Synced like any other edit (last write wins), so
   * starring bumps `updatedAt`. Omitted on items that were never starred.
   */
  favorite?: boolean
}

/** A standalone Markdown note, stored separately from ordinary vault items. */
export interface VaultNote extends Syncable {
  title: string
  markdown: string
  /** Null means Unfiled. Folder names never appear in note file paths. */
  folderId?: string | null
}

/** A folder in the nested standalone-note tree. */
export interface VaultNoteFolder extends Syncable {
  name: string
  parentId: string | null
}

export interface VaultSettings {
  /** Seconds before a copied secret is overwritten in the clipboard. */
  clipboardClearSeconds: number
  /** Minutes of inactivity before the vault re-locks. Zero disables. */
  autoLockMinutes: number
  /** Also lock when the window loses focus. */
  lockOnBlur: boolean
  /** Lead time for the expiry dashboard, in days. */
  expiryWarningDays: number
  lastSyncAt: number | null
  /**
   * Epoch millis of the last user edit to these settings. Sync picks the
   * settings blob by this, not by the payload's `updatedAt`, which every sync
   * stamps with the current time and so cannot say which device changed a
   * setting last. Absent in older vaults, where it reads as 0.
   */
  settingsUpdatedAt?: number
}

export const DEFAULT_SETTINGS: VaultSettings = {
  clipboardClearSeconds: 30,
  autoLockMinutes: 5,
  lockOnBlur: false,
  expiryWarningDays: 30,
  lastSyncAt: null,
  settingsUpdatedAt: 0,
}

/**
 * GitHub destination settings, held inside the master-key-encrypted payload.
 * These are local-only and stripped before anything is uploaded.
 */
export interface StoredSyncSettings {
  config: GitHubSyncConfig
}

/** Decrypted local vault body; standalone notes are omitted from the vault file sent to GitHub. */
export interface VaultPayload {
  version: number
  items: VaultItem[]
  /** Local encrypted record collection; notes sync as individual GitHub files. */
  notes?: VaultNote[]
  /** Local encrypted folder tree; syncs in its own encrypted manifest. */
  noteFolders?: VaultNoteFolder[]
  templates: VaultTemplate[]
  settings: VaultSettings
  updatedAt: number
  /** Local-only; stripped before sync. */
  sync?: StoredSyncSettings
  /** Encrypted integrity check for the number of separately stored items. */
  localItemCount?: number
  /** Encrypted integrity check for the separately stored local notes. */
  localNoteCount?: number
}

/** Payload version, bumped when the item/template shape changes incompatibly. */
export const VAULT_PAYLOAD_VERSION = 1

/**
 * Projects the vault body onto the subset stored in the shared vault file.
 *
 * GitHub credentials, standalone notes, and sync-only bookkeeping are excluded
 * from the main vault file.
 */
export function toSyncPayload(
  payload: VaultPayload,
): Omit<VaultPayload, 'sync' | 'notes' | 'noteFolders' | 'localItemCount' | 'localNoteCount'> {
  const {
    sync: _sync,
    localItemCount: _localItemCount,
    localNoteCount: _localNoteCount,
    notes: _notes,
    noteFolders: _noteFolders,
    ...shared
  } = payload
  return { ...shared, settings: { ...shared.settings, lastSyncAt: null } }
}
