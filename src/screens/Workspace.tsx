/**
 * The unlocked workspace shell.
 *
 * Owns module selection and app-wide actions. Feature modules own their
 * browsing and editing state; all data shown here is already decrypted.
 */
import { useRef, useState } from 'react'
import { Loader2, Menu, Plus, RefreshCw, Search } from 'lucide-react'
import { toast } from 'sonner'
import { useVaultStore } from '@/state/vaultStore'
import { useShortcuts } from '@/state/useShortcuts'
import { useTheme } from '@/state/useTheme'
import { hasOpenOverlay, isMacPlatform } from '@/lib/shortcuts'
import { SyncError, readRemoteSyncKdf, runSync } from '@/sync/syncEngine'
import { changeMasterPassword, WrongPasswordError } from '@/storage/vaultService'
import { isSyncConfigured } from '@/sync/types'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { VaultModule } from '@/components/vault/VaultModule'
import { Sidebar, type SidebarProps } from '@/components/shell/Sidebar'
import type { ModuleView } from '@/components/shell/moduleView'
import { SyncPanel } from '@/components/sync/SyncPanel'
import { SyncPasswordDialog } from '@/components/sync/SyncPasswordDialog'
import { SettingsPanel } from '@/components/settings/SettingsPanel'
import { TemplateManager } from '@/components/templates/TemplateManager'
import { NotesModule } from '@/components/notes/NotesModule'
import { CommandPalette, type PaletteActionId } from '@/components/shell/CommandPalette'
import { ShortcutHelpDialog } from '@/components/shell/ShortcutHelpDialog'
import { ALL_NOTES_FOLDER_ID, resolveSelectedFolderId } from '@/storage/noteFolders'

export function Workspace() {
  const notes = useVaultStore((state) => state.notes)
  const noteFolders = useVaultStore((state) => state.noteFolders)
  const templates = useVaultStore((state) => state.templates)
  const settings = useVaultStore((state) => state.settings)
  const syncConfig = useVaultStore((state) => state.sync.config)
  const lock = useVaultStore((state) => state.lock)
  const applyMergedPayload = useVaultStore((state) => state.applyMergedPayload)
  const updateSettings = useVaultStore((state) => state.updateSettings)

  const [view, setView] = useState<ModuleView>({ module: 'vault', view: { kind: 'all' } })
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null)
  const [noteCreateRequested, setNoteCreateRequested] = useState(false)
  const [itemCreateRequest, setItemCreateRequest] = useState<
    { token: number; templateId: string | null } | null
  >(null)
  const createToken = useRef(0)
  const [itemSelectRequest, setItemSelectRequest] = useState<{ token: number; itemId: string } | null>(null)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const { resolved: resolvedTheme, setTheme } = useTheme()
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const [syncOpen, setSyncOpen] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [syncPasswordOpen, setSyncPasswordOpen] = useState(false)
  const [lastSyncMessage, setLastSyncMessage] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  const activeView: ModuleView = view.module === 'notes'
    ? {
        module: 'notes',
        folderId: resolveSelectedFolderId(view.folderId, noteFolders, notes),
      }
    : view

  function openCreate(templateId: string | null): void {
    setItemCreateRequest({ token: ++createToken.current, templateId })
    setMobileNavOpen(false)
  }

  function openCreateNote(): void {
    setView((current) => ({
      module: 'notes',
      folderId: current.module === 'notes' ? current.folderId : ALL_NOTES_FOLDER_ID,
    }))
    setNoteCreateRequested(true)
  }

  function currentTitle(): string {
    if (view.module === 'notes') return 'Notes'
    const vaultView = view.view
    switch (vaultView.kind) {
      case 'all': return 'All items'
      case 'favorites': return 'Favourites'
      case 'recent': return 'Recent'
      case 'expiring': return 'Expiring'
      case 'tags': return 'Tags'
      case 'template':
        return vaultView.id === ''
          ? 'No template'
          : (templates.find((template) => template.id === vaultView.id && !template.deleted)?.name ?? 'Template')
    }
  }

  function handleViewChange(next: ModuleView): void {
    if (next.module === 'notes') {
      if (view.module !== 'notes' || next.folderId !== view.folderId) setSelectedNoteId(null)
    } else {
      setNoteCreateRequested(false)
    }
    setView(next)
    setMobileNavOpen(false)
  }

  function handleAddItem(): void {
    const templateId = view.module === 'vault' && view.view.kind === 'template' && view.view.id
      ? view.view.id
      : null
    openCreate(templateId)
  }

  function openItemFromPalette(itemId: string): void {
    // Switch to All items first so the item is guaranteed to be in scope.
    handleViewChange({ module: 'vault', view: { kind: 'all' } })
    setItemSelectRequest({ token: ++createToken.current, itemId })
  }

  function openNoteFromPalette(noteId: string): void {
    setNoteCreateRequested(false)
    setView({ module: 'notes', folderId: ALL_NOTES_FOLDER_ID })
    setSelectedNoteId(noteId)
  }

  function runPaletteAction(action: PaletteActionId): void {
    switch (action) {
      case 'add-item': return openCreate(null)
      case 'add-note': return openCreateNote()
      case 'sync-now': return void handleSyncNow()
      case 'sync-settings': return setSyncOpen(true)
      case 'settings': return setSettingsOpen(true)
      case 'templates': return setTemplatesOpen(true)
      case 'toggle-theme': return setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')
      case 'shortcuts': return setHelpOpen(true)
      case 'lock': return lock()
    }
  }

  function focusSearch(): void {
    // Both list modules mark their search box; only the visible one exists.
    const input = document.querySelector<HTMLInputElement>('input[data-search-input]')
    input?.focus()
    input?.select()
  }

  useShortcuts([
    {
      key: 'k',
      mod: true,
      allowWhileTyping: true,
      allowInOverlay: true,
      handler: () => {
        if (paletteOpen) setPaletteOpen(false)
        else if (!hasOpenOverlay()) setPaletteOpen(true)
      },
    },
    { key: '/', handler: focusSearch },
    { key: 'n', handler: () => (view.module === 'notes' ? openCreateNote() : handleAddItem()) },
    { key: 'l', handler: lock },
    { key: '?', handler: () => setHelpOpen(true) },
  ])

  async function handleSyncNow(): Promise<boolean> {
    if (syncing || !isSyncConfigured(syncConfig)) return false
    setSyncing(true)
    try {
      const result = await runSync({
        config: syncConfig,
        payload: useVaultStore.getState().syncPayload(),
      })

      await applyMergedPayload({
        ...result.mergedPayload,
        notes: result.mergedNotes,
        noteFolders: result.mergedFolders,
        sync: { config: syncConfig },
      })
      // Locked while the sync ran: the result was discarded, so say nothing.
      if (useVaultStore.getState().screen !== 'vault') return false
      await updateSettings({ lastSyncAt: result.outcome.completedAt })

      const { outcome, initialUpload } = result
      const summary = initialUpload
        ? `First sync complete. The encrypted vault, ${outcome.notesSent} note file(s), and ${outcome.foldersSent} folder(s) were synced to GitHub.`
        : outcome.itemsReceived > 0 || outcome.templatesReceived > 0 || outcome.notesReceived > 0 || outcome.foldersReceived > 0
          ? `Pulled ${outcome.itemsReceived} item(s), ${outcome.notesReceived} note(s), and ${outcome.foldersReceived} folder(s); kept ${outcome.itemsSent + outcome.notesSent + outcome.foldersSent} local change(s).`
          : outcome.direction === 'push'
            ? `Encrypted vault, ${outcome.notesSent} note change(s), and ${outcome.foldersSent} folder change(s) committed to GitHub.`
            : 'Everything is already up to date.'

      setLastSyncMessage(summary)
      toast.success(initialUpload ? 'Vault uploaded' : 'Sync complete', { description: summary })
      return true
    } catch (cause) {
      if (cause instanceof SyncError && cause.kind === 'sync-key-mismatch') {
        setSyncPasswordOpen(true)
        return false
      }
      const message = cause instanceof SyncError ? cause.message : 'The sync could not be completed'
      setLastSyncMessage(message)
      toast.error('Sync failed', { description: message })
      return false
    } finally {
      setSyncing(false)
    }
  }

  async function handleSyncPasswordSubmit(password: string): Promise<void> {
    const remoteKdf = await readRemoteSyncKdf(syncConfig, password)
    if (remoteKdf) {
      // Re-key this vault to the GitHub salt with the same password. The session
      // key then no longer matches the stored envelope, so lock and let the user
      // unlock again before syncing.
      try {
        await changeMasterPassword(password, password, remoteKdf)
      } catch (cause) {
        // The password opens GitHub but not this vault: the two are on
        // different passwords, typically after an interrupted password change.
        if (cause instanceof WrongPasswordError) {
          throw new Error(
            'That password opens the GitHub copy but not this vault. If you recently changed the master password, finish it in Settings by changing it again from the old password to the new one.',
          )
        }
        throw cause
      }
    }
    setSyncPasswordOpen(false)
    lock()
    toast.success('Vault matched to the GitHub copy', {
      description: 'Unlock the vault again, then sync.',
    })
  }

  const sidebarProps: SidebarProps = {
    view: activeView,
    onViewChange: handleViewChange,
    onOpenTemplates: () => {
      setTemplatesOpen(true)
      setMobileNavOpen(false)
    },
    onOpenSettings: () => {
      setSettingsOpen(true)
      setMobileNavOpen(false)
    },
    onOpenSync: () => {
      setSyncOpen(true)
      setMobileNavOpen(false)
    },
    onLock: lock,
    lastSyncAt: settings.lastSyncAt,
    syncing,
    syncConfigured: isSyncConfigured(syncConfig),
  }

  return (
    <div className="flex h-dvh overflow-hidden">
      <div className="hidden w-64 shrink-0 md:block">
        <Sidebar {...sidebarProps} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-3">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation"
          >
            <Menu />
          </Button>

          <h1 className="flex-1 truncate text-base font-semibold">{currentTitle()}</h1>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setPaletteOpen(true)}
            aria-label="Search everything"
            aria-keyshortcuts={isMacPlatform() ? 'Meta+K' : 'Control+K'}
            className="text-muted-foreground"
          >
            <Search />
            <span className="hidden lg:inline">Search</span>
            <kbd className="bg-muted hidden rounded border px-1 font-mono text-[0.7rem] lg:inline">
              {isMacPlatform() ? '⌘K' : 'Ctrl K'}
            </kbd>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleSyncNow()}
            disabled={!isSyncConfigured(syncConfig) || syncing}
            aria-label="Sync now"
          >
            {syncing ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            <span className="hidden sm:inline">Sync now</span>
          </Button>

          {view.module === 'notes' ? (
            <Button size="sm" onClick={openCreateNote}>
              <Plus />
              <span className="hidden sm:inline">Add note</span>
            </Button>
          ) : (
            <Button size="sm" onClick={handleAddItem}>
              <Plus />
              <span className="hidden sm:inline">Add item</span>
            </Button>
          )}
        </header>

        {view.module === 'notes' ? (
          <div className="min-h-0 flex-1">
            <NotesModule
              selectedId={selectedNoteId}
              onSelect={setSelectedNoteId}
              folderId={activeView.module === 'notes' ? activeView.folderId : ALL_NOTES_FOLDER_ID}
              onSelectFolder={(folderId) => {
                setSelectedNoteId(null)
                setView({ module: 'notes', folderId })
              }}
              createRequested={noteCreateRequested}
              onCreateHandled={() => setNoteCreateRequested(false)}
            />
          </div>
        ) : (
          <VaultModule
            view={view.module === 'vault' ? view.view : { kind: 'all' }}
            onViewChange={(next) => handleViewChange({ module: 'vault', view: next })}
            selectRequest={itemSelectRequest}
            onSelectHandled={() => setItemSelectRequest(null)}
            createRequest={itemCreateRequest}
            onCreateHandled={() => setItemCreateRequest(null)}
          />
        )}
      </div>

      {/* Mobile navigation */}
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent side="left" className="w-72 p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>Navigation</SheetTitle>
            <SheetDescription>Vault categories and settings</SheetDescription>
          </SheetHeader>
          <Sidebar {...sidebarProps} />
        </SheetContent>
      </Sheet>

      <TemplateManager open={templatesOpen} onOpenChange={setTemplatesOpen} />
      <SyncPanel
        open={syncOpen}
        onOpenChange={setSyncOpen}
        onSync={handleSyncNow}
        syncing={syncing}
        lastRun={lastSyncMessage}
      />
      <SyncPasswordDialog
        open={syncPasswordOpen}
        onOpenChange={setSyncPasswordOpen}
        onSubmit={handleSyncPasswordSubmit}
      />
      <SettingsPanel open={settingsOpen} onOpenChange={setSettingsOpen} />
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        onSelectItem={openItemFromPalette}
        onSelectNote={openNoteFromPalette}
        onSelectFolder={(folderId) => handleViewChange({ module: 'notes', folderId })}
        onAction={runPaletteAction}
      />
      <ShortcutHelpDialog open={helpOpen} onOpenChange={setHelpOpen} />
    </div>
  )
}
