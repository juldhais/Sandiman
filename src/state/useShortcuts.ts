/**
 * Registers keyboard shortcuts on the window for as long as the caller is
 * mounted. Bindings are read through a ref, so callers can pass a fresh array
 * every render without re-subscribing.
 */
import { useEffect, useRef } from 'react'
import { hasOpenOverlay, isTypingTarget, matchesBinding, type KeyBinding } from '@/lib/shortcuts'

export interface Shortcut extends KeyBinding {
  handler: (event: KeyboardEvent) => void
  /** Fire even while a text field has focus (Mod+K only). */
  allowWhileTyping?: boolean
  /** Fire even while a dialog or menu is open. */
  allowInOverlay?: boolean
}

export function useShortcuts(shortcuts: readonly Shortcut[], enabled = true): void {
  const latest = useRef(shortcuts)
  useEffect(() => {
    latest.current = shortcuts
  })

  useEffect(() => {
    if (!enabled) return
    function onKeyDown(event: KeyboardEvent): void {
      if (event.defaultPrevented || event.isComposing || event.repeat) return
      const typing = isTypingTarget(event.target)
      for (const shortcut of latest.current) {
        if (!matchesBinding(event, shortcut)) continue
        if (typing && !shortcut.allowWhileTyping) continue
        if (!shortcut.allowInOverlay && hasOpenOverlay()) continue
        event.preventDefault()
        shortcut.handler(event)
        return
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [enabled])
}
