/**
 * Undo toast for soft deletes.
 *
 * Items and notes are deleted straight away and the toast offers to restore
 * them. Open undo toasts are dismissed when the vault locks: lock wipes the
 * decrypted state, so an Undo pressed afterwards would have nothing to restore
 * and no key to persist with.
 */
import { toast } from 'sonner'
import { useVaultStore } from '@/state/vaultStore'

const UNDO_WINDOW_MS = 8000

const openToasts = new Set<string | number>()
let lockListenerAttached = false

function attachLockListener(): void {
  if (lockListenerAttached) return
  lockListenerAttached = true
  useVaultStore.subscribe((state, previous) => {
    if (previous.screen === 'vault' && state.screen !== 'vault') {
      for (const id of openToasts) toast.dismiss(id)
      openToasts.clear()
    }
  })
}

export function showUndoToast({
  title,
  description,
  onUndo,
}: {
  title: string
  description?: string
  onUndo: () => Promise<void>
}): void {
  attachLockListener()
  const id: string | number = toast(title, {
    description,
    duration: UNDO_WINDOW_MS,
    action: {
      label: 'Undo',
      onClick: () => {
        openToasts.delete(id)
        // Belt and braces alongside the lock listener.
        if (useVaultStore.getState().screen !== 'vault') return
        onUndo().catch(() => {
          toast.error('Could not undo', { description: 'The deletion could not be reversed.' })
        })
      },
    },
    onDismiss: () => openToasts.delete(id),
    onAutoClose: () => openToasts.delete(id),
  })
  openToasts.add(id)
}
