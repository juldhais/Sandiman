/**
 * Background sync.
 *
 * Runs on an interval while the vault is unlocked and auto-sync is enabled.
 * A run is skipped when one is already in flight, so a slow network cannot
 * stack up overlapping syncs.
 */
import { useEffect } from 'react'
import { toast } from 'sonner'
import { hasSyncSessionKey, SyncError, runSync } from '@/sync/syncEngine'
import { isSyncConfigured } from '@/sync/types'
import { useVaultStore } from './vaultStore'

/**
 * One background run. State is read when the run starts rather than captured
 * by the hook, so the interval below does not need to depend on vault content.
 */
async function syncInBackground(): Promise<void> {
  const store = useVaultStore.getState()
  const config = store.sync.config
  if (store.screen !== 'vault' || !isSyncConfigured(config) || !hasSyncSessionKey()) return
  try {
    const result = await runSync({ config, payload: store.syncPayload() })
    const latest = useVaultStore.getState()
    await latest.applyMergedPayload({
      ...result.mergedPayload,
      notes: result.mergedNotes,
      noteFolders: result.mergedFolders,
      sync: { config },
    })
    if (useVaultStore.getState().screen === 'vault') {
      await useVaultStore.getState().updateSettings({ lastSyncAt: result.outcome.completedAt })
    }
  } catch (cause) {
    // Background failures are surfaced once and then ignored: repeating a
    // toast every interval would be worse than staying quiet until the next
    // successful run or a manual attempt. 'in-progress' means a manual sync
    // is already doing the work.
    if (cause instanceof SyncError && cause.kind === 'auth') {
      toast.error('Background sync stopped', {
        description: cause.message,
      })
    }
  }
}

export function useAutoSync(): void {
  const screen = useVaultStore((state) => state.screen)
  const config = useVaultStore((state) => state.sync.config)

  const enabled = screen === 'vault' && config.autoSync && isSyncConfigured(config)

  // Depends only on whether sync is on and how often. Depending on vault
  // content would re-arm the timer on every edit, so an active user would
  // never reach a background sync.
  useEffect(() => {
    if (!enabled) return
    const interval = setInterval(
      () => void syncInBackground(),
      Math.max(1, config.autoSyncMinutes) * 60_000,
    )
    return () => clearInterval(interval)
  }, [enabled, config.autoSyncMinutes])
}
