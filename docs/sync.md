# GitHub sync

Optional manual or interval sync stores the encrypted main payload, per-note
files, and an encrypted note-folder manifest in a user-controlled repository.

- **Storage layout:** `vault.json` (main payload), `notes/<id>.*` (one encrypted
  file per note), and `notes/folders.json` (encrypted folder manifest). GitHub
  paths contain only random IDs, never folder names. All files exclude the local
  PAT configuration.
- **Auth:** Octokit authenticates with a fine-grained PAT. The PAT is stored only
  inside the locally encrypted vault and is never uploaded.
- **Concurrency:** Updates use GitHub SHAs for optimistic concurrency and
  per-record merge semantics (items, notes, folders). See
  [storage.md](storage.md) for the local side.
- **Tombstones:** Deleted items, notes, folders, and templates keep their
  tombstones forever, even once every device has seen them, and tombstoned note
  files stay in `notes/`. Dropping a tombstone would let a device that last
  synced before the delete push the record back.
- **Settings:** Settings follow whichever device edited them last, by
  `settings.settingsUpdatedAt`. The payload's `updatedAt` is stamped at every
  sync, so it cannot decide this.
- **Runs:** One sync at a time; a second trigger fails with `in-progress`. The
  result is merged again with the live state before it is adopted, so edits made
  during a sync survive, and it is discarded if the vault was locked meanwhile.
- **Password change:** GitHub is re-encrypted first and the local vault second.
  Rotation also accepts a GitHub copy already on the new password, so retrying
  an interrupted change finishes it.
- **Privacy guidance:** Recommend private repositories. Commit history retains
  older encrypted copies.
- **Bookkeeping:** The local last-sync timestamp is not part of the payload, so
  periodic sync does not create commits solely for bookkeeping.

Code lives in `src/sync/` (transport, config validation, merge, sync) with
settings UI in `src/components/sync/`.
