/**
 * Keyboard shortcut matching.
 *
 * Shortcuts are single keys (plus Mod+K), so they must stay out of the way of
 * typing: anything focused that accepts text, including the Milkdown note
 * editor, swallows them. Plain-letter bindings also refuse Ctrl/Cmd/Alt so
 * that native combinations such as Ctrl+C keep working.
 */

/** The subset of KeyboardEvent the matcher reads, so it can be unit tested. */
export interface KeyLike {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  shiftKey: boolean
}

export interface KeyBinding {
  /** `event.key`, compared case-insensitively for single characters. */
  key: string
  /** Ctrl on Windows/Linux, Cmd on macOS. */
  mod?: boolean
}

const LETTER = /^[a-z]$/i

export function matchesBinding(event: KeyLike, binding: KeyBinding): boolean {
  if (event.altKey) return false
  const modPressed = event.ctrlKey || event.metaKey
  if (modPressed !== (binding.mod === true)) return false

  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
  const wanted = binding.key.length === 1 ? binding.key.toLowerCase() : binding.key
  if (key !== wanted) return false

  // Shift changes what a symbol key produces ("?" is Shift+/ on many
  // layouts), so only letters and named keys insist on Shift being up.
  if (LETTER.test(wanted) || wanted.length > 1) return !event.shiftKey
  return true
}

interface ElementLike {
  tagName?: string
  type?: string
  isContentEditable?: boolean
  closest?: (selector: string) => unknown
}

const NON_TEXT_INPUTS = new Set(['button', 'checkbox', 'radio', 'range', 'color', 'file', 'submit', 'reset', 'image'])

/** True when keys typed now belong to a text field rather than to shortcuts. */
export function isTypingTarget(target: unknown): boolean {
  if (!target || typeof target !== 'object') return false
  const element = target as ElementLike
  const tag = element.tagName?.toUpperCase()
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (tag === 'INPUT') return !NON_TEXT_INPUTS.has((element.type ?? 'text').toLowerCase())
  if (element.isContentEditable) return true
  return Boolean(element.closest?.('[contenteditable=""], [contenteditable="true"], .milkdown'))
}

export interface ShortcutHelp {
  keys: readonly string[]
  description: string
}

/** Shown by the `?` help dialog; "Mod" renders as Ctrl or ⌘. */
export const SHORTCUT_HELP: readonly { section: string; shortcuts: readonly ShortcutHelp[] }[] = [
  {
    section: 'Anywhere',
    shortcuts: [
      { keys: ['Mod', 'K'], description: 'Open the command palette' },
      { keys: ['/'], description: 'Focus search' },
      { keys: ['N'], description: 'New item, or new note in Notes' },
      { keys: ['L'], description: 'Lock the vault' },
      { keys: ['?'], description: 'Show keyboard shortcuts' },
    ],
  },
  {
    section: 'Item list',
    shortcuts: [
      { keys: ['↑', '↓'], description: 'Move through items (also K / J)' },
      { keys: ['Enter'], description: 'Open the focused item' },
      { keys: ['Esc'], description: 'Close the item' },
      { keys: ['C'], description: 'Copy password (clears per your clipboard setting)' },
      { keys: ['U'], description: 'Copy username' },
      { keys: ['E'], description: 'Edit item' },
      { keys: ['Delete'], description: 'Delete item (with undo)' },
      { keys: ['Mod', 'Backspace'], description: 'Delete item on keyboards without Delete' },
    ],
  },
]

export function isMacPlatform(): boolean {
  return typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent)
}

/**
 * True while a modal surface (dialog, sheet, menu, select list) is open. Those
 * own the keyboard, so global shortcuts stand down rather than acting on the
 * page behind them.
 */
export function hasOpenOverlay(): boolean {
  if (typeof document === 'undefined') return false
  return document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]') !== null
}
