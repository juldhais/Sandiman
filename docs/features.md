# Features

- **Local encrypted vault:** Create/unlock a vault with a master password.
  PBKDF2-HMAC-SHA256 runs in a Web Worker and derives a non-extractable key;
  AES-GCM encrypts a local header and each item separately before IndexedDB
  writes. There is no backend, account, or password recovery service.
- **Items and templates:** Built-in and user-managed templates support typed
  fields, custom fields, tags, notes, and soft deletion/restoration. Items can be
  searched locally (title, tags and visible field values; masked fields,
  password-labelled fields and item notes are never searched) and have their
  fields reordered. Template edits preserve
  values for removed fields as orphans rather than discarding them.
- **Browsing:** Favourites (a starred flag on the item, synced like any edit),
  Recent (items opened or copied from this session; held in memory only and
  cleared on lock, so it never reaches disk or GitHub), Expiring, and a Tags view
  whose chips filter to items carrying every selected tag.
- **Command palette:** Ctrl/Cmd+K (or the header Search button) jumps to items,
  note titles and folders, and runs actions such as add, sync, lock and theme.
  It searches item titles, the non-sensitive list subtitle, tags and template
  names only; masked values, password-labelled fields, item notes and note
  bodies are never indexed (`components/shell/paletteIndex.ts`).
- **Keyboard shortcuts:** ignored while typing in a field or the note editor
  and while a dialog or menu is open. `?` shows them in the app.

  | Keys | Action |
  |---|---|
  | Ctrl/Cmd+K | Command palette |
  | `/` | Focus search |
  | `N` | New item (new note in Notes) |
  | `L` | Lock |
  | `?` | Shortcut help |
  | `↑`/`↓`, `K`/`J` | Move through the item list (Enter opens) |
  | `Esc` | Close the open item |
  | `C` / `U` | Copy password (auto-clears) / username |
  | `E` | Edit item |
  | `Delete`, Ctrl/Cmd+Backspace | Delete item (with undo) |
- **Delete with undo:** Deleting an item or note takes effect immediately and
  shows an Undo toast for about eight seconds. Locking dismisses the toast.
  Folder deletes ask for confirmation instead, because they cannot be restored.
- **Standalone Markdown notes:** Notes have nested folders, are stored as
  individually encrypted local records, use a Milkdown Markdown editor with
  autosave, and sync one encrypted file per note. Folder names and hierarchy are
  encrypted in the local header and a separate GitHub manifest; GitHub paths
  contain only random IDs, never folder names.
- **Secret utilities:** Generate passwords with configurable character sets and
  estimate strength. Masked values can be revealed per field and copied with a
  configurable clipboard-clear delay.
- **Expiry tracking:** `Card Expiry (MM/YY)` and `Expiry Date (DD/MM/YYYY)` field
  types are tracked automatically. Ordinary date fields are not expiries; old
  saved templates with the retired expiry marker remain supported.
- **Locking and preferences:** Configure idle auto-lock, lock-on-blur, theme,
  clipboard clearing, and expiry warnings.
- **GitHub sync:** Optional manual or interval sync. See [sync.md](sync.md).
