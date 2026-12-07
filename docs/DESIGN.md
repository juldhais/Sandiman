# UI design standard

Applies to the whole app (`src/components/`, `src/screens/`).

## Principles
- Password manager: typing-heavy, fast to find and copy, keyboard-friendly. Clarity over decoration.
- Secrets stay hidden until revealed per field; never show or search them in lists (`docs/CODE.md`).
- Reuse shared primitives in `src/components/ui/` before building new ones.
- Use theme tokens only (`src/index.css`). No hard-coded colours or one-off styles.

## Foundation
- Stack: React 19, Tailwind v4, Radix/shadcn-style primitives, cmdk (command palette), sonner (toasts), Milkdown (notes).
- Colour: OKLCH tokens in `src/index.css` (`--primary` blue, `--success`, `--warning`, `--destructive`, sidebar tokens). Muted text keeps ≥5:1 contrast on selected rows.
- Type: Geist (UI) and Geist Mono (revealed secrets, code), bundled. Scale is enlarged:
  `text-sm` 0.9375rem for labels/metadata, `text-base` 1rem for values and body.
- Icons: lucide-react.
- Themes: light and dark via the `.dark` class (`state/useTheme.ts`, stored in localStorage).
- Responsive: single column below `md` (sheet navigation, full-screen detail);
  sidebar + list + detail from `md`. Check 375px wide.
- Language: English (UI uses "Favourites"). Dates via `toLocaleString()`.

## Page patterns
| Pattern | Building blocks |
|---|---|
| Workspace shell | `Sidebar` (nav, sync status, settings, lock) + `h-14` header (title, Search, Sync now, Add) |
| List + detail | `ItemList` / notes list (search row `h-14`, rows with selected accent bar) + `ItemDetail` / `DetailPlaceholder` |
| Filter view | `TagFilterBar` toggle chips with counts |
| Form / editor | `Dialog` with `ItemForm`; side panels use `Sheet` (settings, sync, templates) |
| Quick actions | `CommandPalette` (Ctrl/Cmd+K), `ShortcutHelpDialog` (`?`) |

Reference implementation: `src/components/vault/VaultModule.tsx`.

## Interaction
- Item and note deletes are immediate with an Undo toast (`components/undoToast.ts`);
  deletes that cannot be undone (folders) confirm in a `Dialog`.
- Every data view handles empty and error states (`components/vault/EmptyState.tsx`).
- Visible labels, keyboard support, visible focus. Shortcuts never fire while
  typing or while a dialog or menu is open (`lib/shortcuts.ts`).
- Copy feedback via toast; never echo the copied value.
