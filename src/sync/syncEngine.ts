/**
 * GitHub sync engine. The repository stores one encrypted vault payload plus
 * independent encrypted note files; the PAT never participates in encryption.
 *
 * Updates use the file's Git blob SHA as an optimistic concurrency condition.
 * If another device commits between our read and write, GitHub rejects the
 * stale SHA and the user can retry to merge the new remote version.
 */
import { decryptRecord, decryptVault, encryptRecord, encryptVault, parseEnvelope } from '@/crypto/aes'
import { createKdfParams, deriveKey } from '@/crypto/kdf'
import type { Envelope } from '@/crypto/envelope'
import { noteFoldersSchema, noteSchema, safeParseVaultPayload } from '@/storage/schema'
import { toSyncPayload, type VaultNote, type VaultNoteFolder, type VaultPayload } from '@/storage/types'
import { createGitHubHandle, type GitHubHandle, type RemoteFile } from './github'
import { ConfigError, normaliseConfig } from './githubConfig'
import { mergeNoteFolders, mergeNotes, mergePayloads } from './merge'
import { recoverNoteFolderId, validateFolderTree } from '@/storage/noteFolders'
import {
  EMPTY_SYNC_OUTCOME,
  isSyncConfigured,
  missingSyncFields,
  type GitHubSyncConfig,
  type SyncOutcome,
} from './types'

const MAX_SYNC_FILE_BYTES = 70 * 1024 * 1024

export type SyncFailureKind =
  | 'not-configured'
  | 'bad-credential'
  | 'network'
  | 'auth'
  | 'sync-key-mismatch'
  | 'wrong-master-password'
  | 'corrupt-remote'
  | 'conflict'
  | 'branch-not-found'
  | 'file-too-large'
  | 'in-progress'
  | 'unknown'

export class SyncError extends Error {
  readonly kind: SyncFailureKind

  constructor(kind: SyncFailureKind, message: string) {
    super(message)
    this.name = 'SyncError'
    this.kind = kind
  }
}

/** Encrypts a payload for GitHub using the same password-derived sync key. */
export async function sealForSync(
  payload: VaultPayload,
  masterPassword: string,
  existingKdf?: Envelope['kdf'],
): Promise<Envelope> {
  const kdf = existingKdf ?? createKdfParams()
  const key = await deriveSyncKey(masterPassword, kdf)
  return encryptVault(toSyncPayload(payload), key, kdf)
}

/** Re-encrypts an existing GitHub vault when the local master password changes. */
export async function rotateSyncPassword(
  configInput: GitHubSyncConfig,
  currentPassword: string,
  newPassword: string,
  targetKdf: Envelope['kdf'] = createKdfParams(),
): Promise<boolean> {
  if (!isSyncConfigured(configInput)) return false

  let config: GitHubSyncConfig
  let handle: GitHubHandle
  try {
    config = normaliseConfig(configInput)
    handle = await makeHandle(config)
  } catch (cause) {
    throw classify(cause)
  }

  let status
  try {
    status = await handle.checkRepository()
  } catch (cause) {
    throw classify(cause)
  }
  if (!status.branchExists) {
    throw new SyncError('branch-not-found', 'The configured GitHub branch does not exist.')
  }
  if (!status.canPush) {
    throw new SyncError('auth', 'This token can read the repository but cannot write its contents.')
  }

  // One derivation per distinct KDF descriptor and password, shared by the
  // main file, every note file, and the folder manifest. Deriving per file
  // would cost a full PBKDF2 run (about a second) for each note.
  const currentKeys = passwordKeyResolver(currentPassword)
  const newKeys = passwordKeyResolver(newPassword)

  let file: RemoteFile | null
  let remotePayload: VaultPayload
  try {
    file = await handle.getFile()
    if (!file) return false
    const envelope = parseEnvelope(file.content)
    // A previous attempt that wrote the main file has finished rotating
    // GitHub, so the new password is accepted too. This keeps a retry after a
    // failed local re-key from being locked out of its own GitHub copy.
    const decrypted = await decryptWithFallback(
      (key) => decryptVault(envelope, key),
      envelope.kdf,
      currentKeys,
      newKeys,
    )
    const parsed = safeParseVaultPayload(decrypted.value)
    if (!parsed) throw new SyncError('corrupt-remote', 'The GitHub vault file is not a valid encrypted payload.')
    remotePayload = parsed
  } catch (cause) {
    throw classifyRemote(cause)
  }

  // Keep the remote payload intact: local edits made since the last sync will
  // still merge normally, while every copy in this file becomes readable by
  // the new password.
  const newKey = await newKeys(targetKdf)
  const rotated = await encryptVault(toSyncPayload(remotePayload), newKey, targetKdf)
  const content = JSON.stringify(rotated)
  ensureSize(content)
  try {
    await rotateRemoteNotes(handle, currentKeys, newKeys, rotated.kdf)
    await rotateRemoteFolders(handle, currentKeys, newKeys, rotated.kdf)
    // Write the main vault last: it is the password-rotation commit point. If
    // a note/folder write fails, the main file still authenticates with the
    // old password and a retry can use the new password as the fallback.
    await handle.putFile(content, file.sha)
  } catch (cause) {
    throw classifyRemote(cause)
  }
  clearSyncSessionKey()
  return true
}

/**
 * Returns the KDF descriptor (salt included) that the GitHub copy was encrypted
 * under, after checking that `password` opens it. The GitHub copy is the shared
 * salt authority: a device that joins with a different salt re-keys its local
 * vault to this descriptor instead of rewriting GitHub, so every device converges
 * on one salt. Returns null when GitHub has no vault yet.
 */
export async function readRemoteSyncKdf(
  configInput: GitHubSyncConfig,
  password: string,
): Promise<Envelope['kdf'] | null> {
  let handle: GitHubHandle
  try {
    handle = await makeHandle(normaliseConfig(configInput))
  } catch (cause) {
    throw classify(cause)
  }

  try {
    const file = await handle.getFile()
    if (!file) return null
    const envelope = parseEnvelope(file.content)
    const key = await deriveSyncKey(password, envelope.kdf)
    const parsed = safeParseVaultPayload(await decryptVault(envelope, key))
    if (!parsed) throw new SyncError('corrupt-remote', 'The GitHub vault file is not a valid encrypted payload.')
    return envelope.kdf
  } catch (cause) {
    throw classifyRemote(cause)
  }
}

let sessionSyncKey: { kdf: Envelope['kdf']; key: CryptoKey } | null = null

/** Drops the non-extractable sync key whenever the local vault is locked. */
export function clearSyncSessionKey(): void {
  sessionSyncKey = null
}

/** Makes the already-unlocked vault key available to sync without retaining its password. */
export function setSyncSessionKey(kdf: Envelope['kdf'], key: CryptoKey): void {
  sessionSyncKey = { kdf, key }
}

/** Whether this unlocked session can run background sync without a password. */
export function hasSyncSessionKey(): boolean {
  return sessionSyncKey !== null
}

async function deriveSyncKey(masterPassword: string, kdf: Envelope['kdf']): Promise<CryptoKey> {
  const { key } = await deriveKey(masterPassword, kdf)
  return key
}

/** Resolves the decryption key for a KDF descriptor. */
type KeyResolver = (kdf: Envelope['kdf']) => Promise<CryptoKey>

function kdfId(kdf: Envelope['kdf']): string {
  return `${kdf.name}:${kdf.iterations}:${kdf.salt}`
}

/**
 * Derives keys from one password, memoised per KDF descriptor for the life of
 * the resolver. Keyed by descriptor only, so the password is not copied into
 * any map key.
 */
function passwordKeyResolver(password: string): KeyResolver {
  const cache = new Map<string, Promise<CryptoKey>>()
  return (kdf) => {
    const id = kdfId(kdf)
    let pending = cache.get(id)
    if (!pending) {
      pending = deriveSyncKey(password, kdf)
      cache.set(id, pending)
      pending.catch(() => cache.delete(id))
    }
    return pending
  }
}

function isWrongPassword(cause: unknown): boolean {
  return cause instanceof Error && 'reason' in cause &&
    (cause as Error & { reason?: string }).reason === 'wrong-password'
}

/** Decrypts with the primary key, retrying with the fallback on a wrong password. */
async function decryptWithFallback<T>(
  decrypt: (key: CryptoKey) => Promise<T>,
  kdf: Envelope['kdf'],
  primary: KeyResolver,
  fallback?: KeyResolver,
): Promise<{ value: T; usedFallback: boolean }> {
  try {
    return { value: await decrypt(await primary(kdf)), usedFallback: false }
  } catch (cause) {
    if (!fallback || !isWrongPassword(cause)) throw cause
    return { value: await decrypt(await fallback(kdf)), usedFallback: true }
  }
}

async function getSyncKey(kdf: Envelope['kdf']): Promise<CryptoKey> {
  if (sessionSyncKey && sameKdf(sessionSyncKey.kdf, kdf)) return sessionSyncKey.key
  throw new SyncError(
    'sync-key-mismatch',
    'This GitHub copy uses a different sync key than the unlocked vault. Change the master password to migrate the older GitHub copy, then sync again.',
  )
}

function cacheSyncKey(kdf: Envelope['kdf'], key: CryptoKey): void {
  sessionSyncKey = { kdf, key }
}

function sameKdf(left: Envelope['kdf'], right: Envelope['kdf']): boolean {
  return left.name === right.name && left.iterations === right.iterations && left.salt === right.salt
}

async function makeHandle(config: GitHubSyncConfig): Promise<GitHubHandle> {
  try {
    return createGitHubHandle(config)
  } catch (cause) {
    if (cause instanceof ConfigError) throw new SyncError('not-configured', cause.message)
    throw cause
  }
}

function noteFilePath(id: string): string {
  return `notes/${id}.json`
}

function noteIdFromPath(path: string): string {
  const match = /^notes\/([0-9a-f-]{36})\.json$/i.exec(path)
  if (!match) throw new SyncError('corrupt-remote', 'GitHub contains an invalid note filename.')
  return match[1]!
}

async function noteEnvelope(
  note: VaultNote,
  key: CryptoKey,
  kdf: Envelope['kdf'],
): Promise<Envelope> {
  const ciphertext = await encryptRecord(note, key, `note:${note.id}`)
  return { v: ciphertext.v, kdf, iv: ciphertext.iv, data: ciphertext.data }
}

async function foldersEnvelope(
  folders: readonly VaultNoteFolder[],
  key: CryptoKey,
  kdf: Envelope['kdf'],
): Promise<Envelope> {
  const ciphertext = await encryptRecord(folders, key, 'note-folders')
  return { v: ciphertext.v, kdf, iv: ciphertext.iv, data: ciphertext.data }
}

interface RemoteFoldersRecord {
  file: RemoteFile
  folders: VaultNoteFolder[]
  kdf: Envelope['kdf']
  needsRekey: boolean
}

async function readRemoteFolders(
  handle: GitHubHandle,
  primary: KeyResolver = getSyncKey,
  fallback?: KeyResolver,
): Promise<RemoteFoldersRecord | null> {
  const file = await handle.getNoteFoldersFile()
  if (!file) return null
  const envelope = parseEnvelope(file.content)
  const { value, usedFallback: needsRekey } = await decryptWithFallback<unknown>(
    (key) => decryptRecord({ v: envelope.v, iv: envelope.iv, data: envelope.data }, key, 'note-folders'),
    envelope.kdf,
    primary,
    fallback,
  )
  const parsed = noteFoldersSchema.safeParse(value)
  if (!parsed.success) throw new SyncError('corrupt-remote', 'The encrypted GitHub note-folder manifest is invalid.')
  try {
    validateFolderTree(parsed.data)
  } catch {
    throw new SyncError('corrupt-remote', 'The GitHub note-folder manifest has an invalid hierarchy.')
  }
  return { file, folders: parsed.data, kdf: envelope.kdf, needsRekey }
}

async function syncRemoteFolders(
  handle: GitHubHandle,
  localFolders: readonly VaultNoteFolder[],
  targetKdf: Envelope['kdf'],
  targetKey: CryptoKey,
): Promise<{ folders: VaultNoteFolder[]; counts: { sent: number; received: number } }> {
  try {
    validateFolderTree(localFolders)
  } catch (cause) {
    throw new SyncError('conflict', cause instanceof Error ? cause.message : 'The local folder tree is invalid.')
  }
  const remote = await readRemoteFolders(handle)
  const merged = mergeNoteFolders(localFolders, remote?.folders ?? [])
  try {
    validateFolderTree(merged.value)
  } catch {
    throw new SyncError('conflict', 'Folder changes from another device conflict with this folder tree. Review the folders and retry sync.')
  }

  const changed = remote
    ? remote.needsRekey || !sameKdf(remote.kdf, targetKdf) ||
      JSON.stringify(remote.folders) !== JSON.stringify(merged.value)
    : merged.value.length > 0
  if (changed) {
    const envelope = await foldersEnvelope(merged.value, targetKey, targetKdf)
    const content = JSON.stringify(envelope)
    ensureSize(content)
    await handle.putNoteFoldersFile(content, remote?.file.sha ?? null)
  }

  return {
    folders: merged.value,
    counts: { sent: merged.counts.sent, received: merged.counts.received },
  }
}

async function syncRemoteFoldersSafely(
  ...args: Parameters<typeof syncRemoteFolders>
): ReturnType<typeof syncRemoteFolders> {
  try {
    return await syncRemoteFolders(...args)
  } catch (cause) {
    throw classifyRemote(cause)
  }
}

async function rotateRemoteFolders(
  handle: GitHubHandle,
  currentKeys: KeyResolver,
  newKeys: KeyResolver,
  newKdf: Envelope['kdf'],
): Promise<void> {
  const remote = await readRemoteFolders(handle, currentKeys, newKeys)
  if (!remote) return
  const newKey = await newKeys(newKdf)
  const envelope = await foldersEnvelope(remote.folders, newKey, newKdf)
  await handle.putNoteFoldersFile(JSON.stringify(envelope), remote.file.sha)
}

interface RemoteNoteRecord {
  note: VaultNote
  path: string
  sha: string
  kdf: Envelope['kdf']
  needsRekey: boolean
}

async function readRemoteNotes(
  handle: GitHubHandle,
  primary: KeyResolver = getSyncKey,
  fallback?: KeyResolver,
): Promise<RemoteNoteRecord[]> {
  const files = await handle.listNoteFiles()
  const notes = await Promise.all(files.map(async ({ path }) => {
    const id = noteIdFromPath(path)
    const file = await handle.getNoteFile(path)
    if (!file) return null
    const envelope = parseEnvelope(file.content)
    const { value, usedFallback: needsRekey } = await decryptWithFallback<unknown>(
      (key) => decryptRecord({ v: envelope.v, iv: envelope.iv, data: envelope.data }, key, `note:${id}`),
      envelope.kdf,
      primary,
      fallback,
    )
    const parsed = noteSchema.safeParse(value)
    if (!parsed.success || parsed.data.id !== id) {
      throw new SyncError('corrupt-remote', `The encrypted note at "${path}" is invalid.`)
    }
    return { note: parsed.data as VaultNote, path, sha: file.sha, kdf: envelope.kdf, needsRekey }
  }))
  return notes.filter((record): record is RemoteNoteRecord => record !== null)
}

async function syncRemoteNotes(
  handle: GitHubHandle,
  localNotes: readonly VaultNote[],
  folders: readonly VaultNoteFolder[],
  targetKdf: Envelope['kdf'],
  targetKey: CryptoKey,
): Promise<{ notes: VaultNote[]; counts: { sent: number; received: number } }> {
  const remoteRecords = await readRemoteNotes(handle)
  const normalizeNote = (note: VaultNote): VaultNote => {
    const folderId = recoverNoteFolderId(note.folderId, folders)
    return folderId === (note.folderId ?? null)
      ? note
      : { ...note, folderId, updatedAt: Math.max(Date.now(), note.updatedAt + 1) }
  }
  const normalizedLocalNotes = localNotes.map(normalizeNote)
  const normalizedRemoteNotes = remoteRecords.map((record) => normalizeNote(record.note))
  const merged = mergeNotes(normalizedLocalNotes, normalizedRemoteNotes)
  const remoteById = new Map(remoteRecords.map((record) => [record.note.id, record]))
  // Tombstoned note files stay in GitHub: the merge never drops a tombstone,
  // because removing it would let a stale third device re-upload the note.

  for (const note of merged.value) {
    const remote = remoteById.get(note.id)
    if (
      remote && !remote.needsRekey && sameKdf(remote.kdf, targetKdf) &&
      JSON.stringify(remote.note) === JSON.stringify(note)
    ) continue

    const envelope = await noteEnvelope(note, targetKey, targetKdf)
    const content = JSON.stringify(envelope)
    ensureSize(content)
    await handle.putNoteFile(noteFilePath(note.id), content, remote?.sha ?? null)
  }

  return {
    notes: merged.value,
    counts: { sent: merged.counts.sent, received: merged.counts.received },
  }
}

async function syncRemoteNotesSafely(
  ...args: Parameters<typeof syncRemoteNotes>
): ReturnType<typeof syncRemoteNotes> {
  try {
    return await syncRemoteNotes(...args)
  } catch (cause) {
    throw classifyRemote(cause)
  }
}

async function rotateRemoteNotes(
  handle: GitHubHandle,
  currentKeys: KeyResolver,
  newKeys: KeyResolver,
  newKdf: Envelope['kdf'],
): Promise<void> {
  const newKey = await newKeys(newKdf)
  const records = await readRemoteNotes(handle, currentKeys, newKeys)
  for (const record of records) {
    const envelope = await noteEnvelope(record.note, newKey, newKdf)
    await handle.putNoteFile(record.path, JSON.stringify(envelope), record.sha)
  }
  cacheSyncKey(newKdf, newKey)
}

function errorStatus(cause: unknown): number | undefined {
  if (typeof cause !== 'object' || cause === null) return undefined
  const record = cause as { status?: unknown; statusCode?: unknown }
  if (typeof record.status === 'number') return record.status
  if (typeof record.statusCode === 'number') return record.statusCode
  return undefined
}

function classify(cause: unknown): SyncError {
  if (cause instanceof SyncError) return cause
  const status = errorStatus(cause)
  if (status === 401) {
    return new SyncError('auth', 'GitHub rejected the personal access token. Check that it is valid and not expired.')
  }
  if (status === 403) {
    return new SyncError(
      'auth',
      'GitHub denied access. Check the token’s repository selection and Contents read/write permission, and any rate limit.',
    )
  }
  if (status === 404) {
    return new SyncError(
      'bad-credential',
      'GitHub could not find this repository or branch, or the token cannot access it.',
    )
  }
  if (status === 409 || status === 422) {
    return new SyncError('conflict', 'The GitHub file changed during sync. Retry to merge the latest version.')
  }
  if (status === 413 || status === 415) {
    return new SyncError('file-too-large', 'GitHub rejected the encrypted vault file because it is too large.')
  }
  if (/network|failed to fetch|ENOTFOUND|ECONNREFUSED|timeout/i.test(
    cause instanceof Error ? cause.message : String(cause),
  )) {
    return new SyncError('network', 'Could not reach GitHub. Check your connection.')
  }
  return new SyncError('unknown', 'GitHub sync failed. Check the repository settings and try again.')
}

function classifyRemote(cause: unknown): SyncError {
  if (cause instanceof SyncError) return cause
  if (cause instanceof Error && cause.name === 'DecryptError') {
    const reason = (cause as Error & { reason?: string }).reason
    if (reason === 'wrong-password') {
      return new SyncError(
        'wrong-master-password',
        'The master password is incorrect, or this repository belongs to a different vault.',
      )
    }
    return new SyncError('corrupt-remote', 'Encrypted data in GitHub is damaged or unsupported.')
  }
  return classify(cause)
}

function ensureSize(content: string): void {
  const bytes = new TextEncoder().encode(content).byteLength
  if (bytes > MAX_SYNC_FILE_BYTES) {
    throw new SyncError(
      'file-too-large',
      'An encrypted GitHub sync file exceeds the 70 MiB safety limit. Reduce its size or use another sync provider.',
    )
  }
}

function sameShareablePayload(left: VaultPayload, right: VaultPayload): boolean {
  // updatedAt is local sync bookkeeping, not a content change. Ignoring it
  // prevents an otherwise identical periodic sync from creating empty commits.
  const stable = (value: unknown): string => {
    if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
    if (typeof value === 'object' && value !== null) {
      const record = value as Record<string, unknown>
      return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${stable(record[key])}`).join(',')}}`
    }
    return JSON.stringify(value)
  }
  return stable({
    version: left.version,
    items: left.items,
    templates: left.templates,
    settings: left.settings,
  }) === stable({
    version: right.version,
    items: right.items,
    templates: right.templates,
    settings: right.settings,
  })
}

export interface SyncRunInput {
  config: GitHubSyncConfig
  payload: VaultPayload
}

interface ReadRemoteResult {
  file: RemoteFile
  envelope: Envelope
  payload: VaultPayload
}

export interface SyncRunResult {
  outcome: SyncOutcome
  /** The merged payload, ready to be adopted and persisted locally. */
  mergedPayload: ReturnType<typeof toSyncPayload>
  /** Notes merged from the independent `notes/` GitHub files. */
  mergedNotes: VaultNote[]
  /** Folder tree merged from the encrypted folder manifest. */
  mergedFolders: VaultNoteFolder[]
  /** The encrypted envelope uploaded or already present remotely. */
  uploaded: Envelope
  /** True when this was the first sync and created the remote file. */
  initialUpload: boolean
}

function prepareOutcome(
  payload: VaultPayload,
  itemCounts: { sent: number; received: number },
  templateCounts: { sent: number; received: number },
  noteCounts: { sent: number; received: number },
  folderCounts: { sent: number; received: number },
  remoteWasNewer: boolean,
): SyncOutcome {
  const sent = itemCounts.sent > 0 || templateCounts.sent > 0 || noteCounts.sent > 0 || folderCounts.sent > 0
  const received = itemCounts.received > 0 || templateCounts.received > 0 || noteCounts.received > 0 || folderCounts.received > 0 || remoteWasNewer
  return {
    ...EMPTY_SYNC_OUTCOME,
    direction: sent && received ? 'push-and-pull' : sent ? 'push' : received ? 'pull' : 'none',
    itemsAfterMerge: payload.items.filter((item) => !item.deleted).length,
    itemsReceived: itemCounts.received,
    itemsSent: itemCounts.sent,
    templatesReceived: templateCounts.received,
    templatesSent: templateCounts.sent,
    notesReceived: noteCounts.received,
    notesSent: noteCounts.sent,
    foldersReceived: folderCounts.received,
    foldersSent: folderCounts.sent,
    remoteWasNewer,
    completedAt: Date.now(),
  }
}

let activeSync: Promise<SyncRunResult> | null = null

/**
 * Performs a merge then creates a GitHub commit only when shared data changed.
 *
 * Only one sync runs at a time across manual and background triggers: two
 * overlapping runs would race on the same files and SHAs.
 */
export async function runSync(input: SyncRunInput): Promise<SyncRunResult> {
  if (activeSync) throw new SyncError('in-progress', 'A sync is already running.')
  const run = runSyncOnce(input)
  activeSync = run
  try {
    return await run
  } finally {
    activeSync = null
  }
}

async function runSyncOnce(input: SyncRunInput): Promise<SyncRunResult> {
  const { payload } = input
  if (!isSyncConfigured(input.config)) {
    throw new SyncError('not-configured', `Sync is missing: ${missingSyncFields(input.config).join(', ')}`)
  }

  let config: GitHubSyncConfig
  let handle: GitHubHandle
  try {
    config = normaliseConfig(input.config)
    handle = await makeHandle(config)
  } catch (cause) {
    throw classify(cause)
  }

  let status
  try {
    status = await handle.checkRepository()
  } catch (cause) {
    throw classify(cause)
  }
  if (!status.branchExists) {
    throw new SyncError(
      'branch-not-found',
      config.branch
        ? `The branch “${config.branch}” does not exist in this repository.`
        : 'This repository has no default branch yet. Add an initial commit before syncing.',
    )
  }
  if (!status.canPush) {
    throw new SyncError('auth', 'This token can read the repository but cannot write its contents.')
  }

  let remote: ReadRemoteResult | null
  try {
    const file = await handle.getFile()
    if (!file) {
      remote = null
    } else {
      const envelope = parseEnvelope(file.content)
      const key = await getSyncKey(envelope.kdf)
      const decrypted = await decryptVault(envelope, key)
      const parsed = safeParseVaultPayload(decrypted)
      if (!parsed) throw new SyncError('corrupt-remote', 'The GitHub vault file is not a valid encrypted payload.')
      cacheSyncKey(envelope.kdf, key)
      remote = { file, envelope, payload: parsed }
    }
  } catch (cause) {
    throw classifyRemote(cause)
  }

  if (!remote) {
    const kdf = sessionSyncKey?.kdf ?? createKdfParams()
    const key = await getSyncKey(kdf)
    const uploaded = await encryptVault(toSyncPayload(payload), key, kdf)
    const content = JSON.stringify(uploaded)
    ensureSize(content)
    try {
      await handle.putFile(content, null)
    } catch (cause) {
      throw classify(cause)
    }
    cacheSyncKey(kdf, key)
    const folderSync = await syncRemoteFoldersSafely(
      handle,
      payload.noteFolders ?? [],
      kdf,
      key,
    )
    const noteSync = await syncRemoteNotesSafely(
      handle,
      payload.notes ?? [],
      folderSync.folders,
      kdf,
      key,
    )
    return {
      outcome: {
        ...EMPTY_SYNC_OUTCOME,
        direction: noteSync.counts.received > 0 || folderSync.counts.received > 0 ? 'push-and-pull' : 'push',
        itemsSent: payload.items.filter((item) => !item.deleted).length,
        templatesSent: payload.templates.filter((template) => !template.deleted).length,
        notesSent: noteSync.counts.sent,
        notesReceived: noteSync.counts.received,
        foldersSent: folderSync.counts.sent,
        foldersReceived: folderSync.counts.received,
        completedAt: Date.now(),
      },
      mergedPayload: toSyncPayload(payload),
      mergedNotes: noteSync.notes,
      mergedFolders: folderSync.folders,
      uploaded,
      initialUpload: true,
    }
  }

  const merged = mergePayloads(toSyncPayload(payload) as VaultPayload, remote.payload)
  const changed = !sameShareablePayload(merged.payload as VaultPayload, remote.payload)
  let uploaded = remote.envelope
  if (changed) {
    const key = await getSyncKey(remote.envelope.kdf)
    uploaded = await encryptVault(toSyncPayload({ ...merged.payload, sync: payload.sync }), key, remote.envelope.kdf)
    const content = JSON.stringify(uploaded)
    ensureSize(content)
    try {
      await handle.putFile(content, remote.file.sha)
    } catch (cause) {
      throw classify(cause)
    }
    cacheSyncKey(remote.envelope.kdf, key)
  }

  const syncKdf = uploaded.kdf
  const syncKey = await getSyncKey(syncKdf)
  const folderSync = await syncRemoteFoldersSafely(
    handle,
    payload.noteFolders ?? [],
    syncKdf,
    syncKey,
  )
  const noteSync = await syncRemoteNotesSafely(
    handle,
    payload.notes ?? [],
    folderSync.folders,
    syncKdf,
    syncKey,
  )
  cacheSyncKey(syncKdf, syncKey)

  return {
    outcome: prepareOutcome(
      merged.payload as VaultPayload,
      merged.itemCounts,
      merged.templateCounts,
      noteSync.counts,
      folderSync.counts,
      merged.remoteWasNewer,
    ),
    mergedPayload: merged.payload,
    mergedNotes: noteSync.notes,
    mergedFolders: folderSync.folders,
    uploaded,
    initialUpload: false,
  }
}

/** Checks token and repository access without requiring the vault password. */
export async function verifySyncCredentials(
  input: GitHubSyncConfig,
): Promise<{ ok: true; summary: string } | { ok: false; reason: SyncFailureKind; summary: string }> {
  if (!isSyncConfigured(input)) {
    return {
      ok: false,
      reason: 'not-configured',
      summary: `Missing: ${missingSyncFields(input).join(', ')}`,
    }
  }
  try {
    const config = normaliseConfig(input)
    const handle = await makeHandle(config)
    const status = await handle.checkRepository()
    if (!status.branchExists) {
      return {
        ok: false,
        reason: 'branch-not-found',
        summary: `Branch “${config.branch}” was not found in ${config.owner}/${config.repo}.`,
      }
    }
    if (!status.canPush) {
      return {
        ok: false,
        reason: 'auth',
        summary: 'This token can read the repository but cannot write its contents.',
      }
    }
    const file = await handle.getFile()
    if (!file) {
      return {
        ok: true,
        summary: `Connected to ${config.owner}/${config.repo}; the first sync will create ${config.path}.`,
      }
    }
    parseEnvelope(file.content)
    return {
      ok: true,
      summary: `Connected to ${config.owner}/${config.repo}; the encrypted vault file exists.`,
    }
  } catch (cause) {
    const error = classify(cause)
    return { ok: false, reason: error.kind, summary: error.message }
  }
}
