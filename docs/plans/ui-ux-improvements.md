# Plan: UI/UX improvements

## Goal
Make Sandiman faster and more consistent to use day to day, in four phases:
polish, a visual refine, favourites/recents/undo, then a command palette and
keyboard shortcuts. Zero-knowledge stays exactly as it is.

## Non-goals
- No new brand, palette or layout. The blue shadcn style stays.
- No changes to sync, crypto or storage layout, apart from one optional
  `favorite` field on items.
- Recents never touch disk or GitHub.
- Note bodies aren't searchable in the palette.
- No component-test setup (jsdom/testing-library). The new logic is tested as
  pure modules.

## Decisions made
| Topic | Decision |
|---|---|
| Duplicate actions | "Add item/note" and "Sync now" live only in the header. The sidebar keeps navigation, a sync status line, Sync settings, Settings and Lock |
| Empty detail pane | "Select an item" placeholder on desktop, plus clearer empty states for no items, no search results, no favourites and no recents |
| Confirms | Item and note delete happen immediately and show an Undo toast for about 8s. Folder delete (no restore exists) keeps its confirm Dialog. No "tombstone" wording anywhere |
| Tags view | Toggle chips with counts. Selecting several shows items that have all of them. Kept separate from text search. Tags in item detail are clickable |
| Type scale | Stays large. `text-sm` drops to about 0.9375rem, so it differs from `text-base` (1rem) |
| Favourites | `favorite?: boolean` on `VaultItem`, synced, last-write-wins (it bumps `updatedAt`). A Favourites view in the sidebar, a star in the list row and detail header, and favourites ranked first in the palette |
| Recents | Session memory only, cleared on lock. Opening an item, copying a field or opening its website counts as a use. Shown in a Recent view in the sidebar and at the top of the palette. Up to 10 |
| Palette | `cmdk`. Ctrl/Cmd+K, or a search button in the header on mobile. Searches item titles, subtitles and tags, note titles, folders, and actions (Add item/note, Sync, Lock, Settings, Templates, Theme). It never matches masked values |
| Shortcuts | `/` search, `↑↓`/`j k` move, `Enter` open, `Esc` back/close, `C` copy password, `U` copy username, `N` new, `E` edit, `L` lock, `Delete` delete (with undo), `?` help overlay. Ignored while typing in an input, textarea, contenteditable or the Milkdown editor |
| Delivery | One commit/PR per phase |

## Steps

### Phase 1: Polish and consistency (done 2026-12-07)
1. [x] **`src/screens/Workspace.tsx`**: the header is the only place for Add and
   Sync now.
2. [x] **`src/components/shell/Sidebar.tsx`**:
   - Remove the Add button.
   - Replace the "Last sync" text with a compact status line (synced time /
     not configured / syncing) next to the Sync settings entry.
3. [x] **`src/components/vault/VaultModule.tsx`**:
   - Show a "Select an item" placeholder when nothing is selected on desktop.
   - Replace the `DeleteConfirm` Sheet with an immediate delete and an Undo
     toast, using `restoreItem`.
4. [x] **`src/components/notes/NotesModule.tsx`**: the same immediate delete and
   Undo toast through `restoreNote`.
5. [x] **Tags view**:
   - New pure module (for example `src/storage/tags.ts`):
     `collectTagCounts(items)` and `filterByTags(items, selected)` with
     match-all.
   - New `TagFilterBar` component with toggle chips and counts, replacing the
     inline input and buttons in `VaultModule`.
   - Tag badges in `ItemDetail.tsx` switch to the Tags view with that tag
     selected (a new callback prop).
6. [x] **`src/components/vault/EmptyState.tsx`**: variants for no items, no matches,
   no tags selected, no favourites and no recents.
7. [x] **Undo safety**: dismiss open Undo toasts on lock, so Undo can never run
   against a locked store. Use one shared `showUndoToast(label, onUndo)` helper.

Phase 1 notes (changes from the original plan):
- The tags helper lives in `src/storage/tags.ts` and the undo helper in
  `src/components/undoToast.ts`.
- With no tag selected, the Tags view shows every item (the filter is off),
  so there is no separate "no tags selected" empty state. The empty state for
  a filter with no matches is "No items have all of these tags".
- The favourites and recents empty states move to Phase 3, along with those
  views.

### Phase 2: Visual refine (done 2026-12-07)
1. [x] **`src/index.css`**:
   - Set `--text-sm` to about 0.9375rem and adjust line-heights.
   - Check muted-foreground contrast (aim for WCAG AA) in light and dark.
   - Use a consistent radius and spacing rhythm.
2. [x] **Hierarchy pass** on Sidebar, ItemList, ItemDetail, the Workspace header and
   NotesModule:
   - Section labels: weight and letter-spacing
   - Row heights and the selected state
   - Detail field label/value spacing
   - Header title prominence
3. [x] **Unlock and Onboarding**: align spacing and type with the new scale only. No
   flow changes.
4. [x] Check both themes and the mobile breakpoints (sheet nav, full-screen detail).

Phase 2 notes:
- `--text-sm` is 0.9375rem. Muted text is oklch 0.50 (light) and 0.71 (dark),
  which gives at least 5:1 contrast on selected (accent) rows in both themes.
- The workspace header, sidebar brand block and list search rows are all
  `h-14`, so their borders line up. The active module heading is marked by
  colour only; just the selected entry gets a fill. Selected list rows get a
  primary accent bar.
- Item detail values use `text-base`, a step above their labels.
- Unlock's title matches Onboarding (`text-2xl`).
- Found and fixed while testing: on mobile, the empty detail column took a
  grid row and squeezed the item list. It now exists only from `md` up.

### Phase 3: Favourites and recents (done 2026-12-07)
1. [x] **Schema and types**:
   - `src/storage/types.ts`: `favorite?: boolean` on `VaultItem`.
   - `src/storage/schema.ts`: `favorite: z.boolean().catch(false).optional()`.
   - The merge needs no change (whole-record last-write-wins).
   - Add a schema test for missing and invalid values.
2. [x] **`src/state/vaultStore.ts`**:
   - `toggleFavorite(id)` goes through the usual `touchItem` and persist path.
   - `recentItemIds: string[]` held in memory, with `markItemUsed(id)`.
   - `lock()` clears it.
   - Never persisted, never in `syncPayload()`.
3. [x] **Pure helper `src/state/recents.ts`**: `pushRecent(list, id, max = 10)`,
   with tests for dedupe, ordering, the cap, and dropping deleted IDs.
4. [x] **Views**:
   - Extend `VaultView` (`src/components/shell/moduleView.ts`) with
     `{ kind: 'favorites' }` and `{ kind: 'recent' }`.
   - Handle both in `VaultModule` scoping, `Workspace.currentTitle` and the
     Sidebar nav.
5. [x] **UI**:
   - A star toggle in the `ItemList` row and the `ItemDetail` header.
   - `ItemDetail` open, `CopyButton` copy and `openWebsite` call
     `markItemUsed`. `CopyButton` gets an optional `onCopied` callback so it
     stays generic.
6. [x] **Docs**: update `docs/features.md` (favourites, recents, undo), and
   `docs/storage.md`/`docs/sync.md` if they list item fields.

Phase 3 notes:
- `resolveRecent` in `src/state/recents.ts` maps recent ids to live items and
  skips deleted ones; the Recent view keeps recency order (`preserveOrder` on
  `ItemList`).
- Opening an item from the Recent view does not count as a use, so the list
  doesn't reorder under the cursor. Copying still counts.
- Unstarred rows show their star only on hover or focus. The row menu also has
  "Add to favourites" for touch screens.
- Starring bumps `updatedAt`, which remounts the detail view and hides any
  revealed fields, the same as after an edit.
- Undo (step 6 in the original numbering) was delivered in Phase 1.

### Phase 4: Command palette and shortcuts (done 2026-12-07)
1. [x] `npm i cmdk`, plus a shadcn-style `src/components/ui/command.tsx` wrapper on
   top of the existing Radix Dialog.
2. [x] **Pure module `src/components/shell/paletteIndex.ts`**:
   - Builds entries from items (title, safe subtitle using the same rule as
     `subtitleFor`, which moves to a shared pure helper, plus tags), note
     titles, folders and actions.
   - Ranks favourites and recents first.
   - Unit tests, including "masked/password values are never indexed".
3. [x] **`src/components/shell/CommandPalette.tsx`**: selecting an entry navigates
   or selects the item or note, or runs the action. Mounted in `Workspace`,
   with a search icon button in the header on mobile.
4. [x] **Pure module `src/lib/shortcuts.ts`**:
   - `isTypingTarget(event)`, which counts input, textarea, select,
     `[contenteditable]` and `.milkdown` as typing targets.
   - `matchShortcut(event, map)`, which handles Mod for Ctrl or Cmd.
   - Tests for both.
5. [x] **`src/state/useShortcuts.ts` hook** in `Workspace`:
   - Global keys: K, ?, N, L, /.
   - Vault-list keys (↑↓ j k Enter Esc C U E Delete) handled through callbacks
     that `VaultModule`/`ItemList` register.
   - `C`/`U` reuse the clipboard path with `clipboardClearSeconds`, and copying
     the password counts as secret.
   - A toast confirms each copy without showing the value.
6. [x] **List focus**: the `ItemList` keyboard cursor scrolls into view and sets
   `aria-activedescendant` or roving focus.
7. [x] **`ShortcutHelpDialog`**, opened with `?` and from the palette.
8. [x] **Docs**: `docs/features.md` gets a shortcut table. `docs/architecture.md`
   gets a mention if new folders appear.

Phase 4 notes:
- The palette turns off cmdk's own filter and uses `searchPalette` for
  matching and ranking. With an empty query it shows Favourites, Recent and
  Actions; once you type, it searches Items, Notes, Folders and Actions, so no
  item appears twice.
- The subtitle rule moved to `src/storage/itemFields.ts` (`itemSubtitle`,
  `isSensitiveField`), along with `findCopyTarget` for the C/U keys. The
  clipboard and toast logic moved from `CopyButton` to
  `src/components/copyValue.ts`.
- List navigation moves real DOM focus between rows instead of tracking a
  separate highlight. Enter opens a row natively, screen readers announce the
  focused item, and C/U/E/Delete act on the focused row, or on the open item
  if no row is focused.
- The `useShortcuts` hook skips shortcuts while a dialog, sheet, menu or
  select list is open (`hasOpenOverlay`). Mod+K still closes the palette.
- The header Search button shows on every screen size (with a "Ctrl K" hint
  from `lg`), not just mobile, so the palette is easy to find.
- Delete also works with Mod+Backspace, for Mac keyboards without a Delete
  key.
- Follow-up done the same day: the item-list search no longer matches hidden
  values (masked fields, password-labelled fields, item notes). It now uses
  `matchesItemQuery` in `src/storage/itemFields.ts`, with tests.

## Validation
- After each phase: `npm run typecheck`, `npm test`, `npm run build`,
  `npm run lint`.
- New unit tests: tag filter, recents, palette index (including the
  masked-value exclusion), shortcut matching and typing-target detection, and
  schema `favorite`.
- Manual or browser checks (`/xtestweb` or the preview), desktop and mobile,
  light and dark:
  - P1: no duplicate Add/Sync. Placeholder shows with nothing selected.
    Deleting an item or note and pressing Undo brings it back. Locking during
    the toast leaves nothing broken. Tag chips filter with match-all.
  - P2: sm and base text visibly differ, and no layout overflows at 375px.
  - P3: the star survives reload and syncs to a second browser profile.
    Recents fill on open/copy and empty after lock and unlock. Nothing new
    appears in IndexedDB `meta` or in GitHub files except `favorite` inside
    the encrypted item.
  - P4: Ctrl/Cmd+K finds items and notes, and searching for part of a password
    returns nothing. Shortcuts don't fire while typing in inputs or the note
    editor. C copies the password, and the clipboard clears after the
    configured delay.

## Risks and open items
- **Undo replaces confirm**: a stray `Delete` keypress deletes at once. Undo
  plus the typing-target guard should cover it. Watch for feedback.
- **Undo after a sync**: if an auto-sync pushes the delete marker before Undo,
  the restore bumps `updatedAt` and wins on the next sync. That's acceptable,
  but it makes an extra commit.
- **Single-key shortcuts** can clash with screen-reader quick-nav keys. The `?`
  help sheet documents them, and making them configurable can come later.
- **`cmdk`** is a new dependency. Check the bundle size and that it makes no
  network or telemetry calls.
- **`text-sm` change** affects every component. Phase 2 needs a full visual
  sweep.
- **Open:** whether the favourite toggle should also appear in `ItemForm`. The
  default is no: star only.

## Suggested model and effort
- **Phases 1–2:** Sonnet / medium. Routine component and CSS work.
- **Phases 3–4:** Opus / high. They touch the synced item schema and global key
  handling, and need care around secrets (palette indexing, clipboard).
