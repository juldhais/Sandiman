/**
 * Ctrl/Cmd+K command palette: jump to items, notes and folders, or run an app
 * action. Matching and ranking live in `paletteIndex.ts` (cmdk's own filter is
 * off), which is also where the rule against indexing secrets is enforced.
 */
import { useMemo, useState } from 'react'
import {
  FileText,
  Folder,
  Keyboard,
  Layers,
  Lock,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Star,
  StickyNote,
  UploadCloud,
} from 'lucide-react'
import { useVaultStore } from '@/state/vaultStore'
import { isSyncConfigured } from '@/sync/types'
import { TemplateIcon } from '@/components/TemplateIcon'
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from '@/components/ui/command'
import { buildPaletteIndex, searchPalette, type ItemEntry, type PaletteAction } from './paletteIndex'

export type PaletteActionId =
  | 'add-item'
  | 'add-note'
  | 'sync-now'
  | 'sync-settings'
  | 'settings'
  | 'templates'
  | 'toggle-theme'
  | 'shortcuts'
  | 'lock'

const ACTION_ICONS: Record<PaletteActionId, React.ComponentType<{ className?: string }>> = {
  'add-item': Plus,
  'add-note': StickyNote,
  'sync-now': RefreshCw,
  'sync-settings': UploadCloud,
  settings: Settings,
  templates: Layers,
  'toggle-theme': Moon,
  shortcuts: Keyboard,
  lock: Lock,
}

const ACTION_SHORTCUTS: Partial<Record<PaletteActionId, string>> = {
  'add-item': 'N',
  shortcuts: '?',
  lock: 'L',
}

export function CommandPalette({
  open,
  onOpenChange,
  onSelectItem,
  onSelectNote,
  onSelectFolder,
  onAction,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelectItem: (id: string) => void
  onSelectNote: (id: string) => void
  onSelectFolder: (id: string) => void
  onAction: (id: PaletteActionId) => void
}) {
  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Command palette"
      description="Search items, notes and folders, or run an action."
    >
      {/* Mounted only while open so the query resets and nothing is indexed in the background. */}
      {open ? (
        <PaletteBody
          onSelectItem={onSelectItem}
          onSelectNote={onSelectNote}
          onSelectFolder={onSelectFolder}
          onAction={onAction}
          close={() => onOpenChange(false)}
        />
      ) : null}
    </CommandDialog>
  )
}

function PaletteBody({
  onSelectItem,
  onSelectNote,
  onSelectFolder,
  onAction,
  close,
}: {
  onSelectItem: (id: string) => void
  onSelectNote: (id: string) => void
  onSelectFolder: (id: string) => void
  onAction: (id: PaletteActionId) => void
  close: () => void
}) {
  const items = useVaultStore((state) => state.items)
  const templates = useVaultStore((state) => state.templates)
  const notes = useVaultStore((state) => state.notes)
  const folders = useVaultStore((state) => state.noteFolders)
  const recentItemIds = useVaultStore((state) => state.recentItemIds)
  const syncConfig = useVaultStore((state) => state.sync.config)
  const [query, setQuery] = useState('')

  const actions = useMemo<PaletteAction<PaletteActionId>[]>(() => {
    const list: PaletteAction<PaletteActionId>[] = [
      { id: 'add-item', title: 'Add item', keywords: ['new', 'create', 'login', 'password'] },
      { id: 'add-note', title: 'Add note', keywords: ['new', 'create', 'markdown'] },
    ]
    if (isSyncConfigured(syncConfig)) list.push({ id: 'sync-now', title: 'Sync now', keywords: ['github', 'push', 'pull'] })
    list.push(
      { id: 'sync-settings', title: 'Sync settings', keywords: ['github', 'token', 'repository'] },
      { id: 'settings', title: 'Settings', keywords: ['preferences', 'auto-lock', 'clipboard', 'password'] },
      { id: 'templates', title: 'Manage templates', keywords: ['fields', 'types'] },
      { id: 'toggle-theme', title: 'Toggle light/dark theme', keywords: ['theme', 'dark', 'light', 'appearance'] },
      { id: 'shortcuts', title: 'Keyboard shortcuts', keywords: ['help', 'keys', 'hotkeys'] },
      { id: 'lock', title: 'Lock vault', keywords: ['sign out', 'logout', 'close'] },
    )
    return list
  }, [syncConfig])

  const index = useMemo(
    () => buildPaletteIndex({ items, templates, notes, folders, recentItemIds, actions }),
    [items, templates, notes, folders, recentItemIds, actions],
  )
  const results = useMemo(() => searchPalette(index, query), [index, query])

  function run(effect: () => void): void {
    close()
    effect()
  }

  const itemRow = (entry: ItemEntry) => (
    <CommandItem key={entry.key} value={entry.key} onSelect={() => run(() => onSelectItem(entry.id))}>
      <TemplateIcon icon={entry.icon} className="size-4" />
      <span className="min-w-0 flex-1">
        <span className="block truncate">{entry.title}</span>
        {entry.subtitle ? <span className="text-muted-foreground block truncate text-xs">{entry.subtitle}</span> : null}
      </span>
      {entry.favorite ? <Star className="text-warning size-3.5 fill-current" aria-label="Favourite" /> : null}
    </CommandItem>
  )

  return (
    <Command shouldFilter={false} loop>
      <CommandInput value={query} onValueChange={setQuery} placeholder="Search items, notes, folders and actions…" />
      <CommandList>
        <CommandEmpty>No results. Passwords and other hidden values are never searched.</CommandEmpty>
        {results.favorites.length > 0 ? <CommandGroup heading="Favourites">{results.favorites.map(itemRow)}</CommandGroup> : null}
        {results.recent.length > 0 ? <CommandGroup heading="Recent">{results.recent.map(itemRow)}</CommandGroup> : null}
        {results.items.length > 0 ? <CommandGroup heading="Items">{results.items.map(itemRow)}</CommandGroup> : null}
        {results.notes.length > 0 ? (
          <CommandGroup heading="Notes">
            {results.notes.map((entry) => (
              <CommandItem key={entry.key} value={entry.key} onSelect={() => run(() => onSelectNote(entry.id))}>
                <FileText />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{entry.title}</span>
                  <span className="text-muted-foreground block truncate text-xs">{entry.folderPath || 'Unfiled'}</span>
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}
        {results.folders.length > 0 ? (
          <CommandGroup heading="Folders">
            {results.folders.map((entry) => (
              <CommandItem key={entry.key} value={entry.key} onSelect={() => run(() => onSelectFolder(entry.id))}>
                <Folder />
                <span className="truncate">{entry.title}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}
        {results.actions.length > 0 ? (
          <CommandGroup heading="Actions">
            {results.actions.map((entry) => {
              const Icon = ACTION_ICONS[entry.id]
              return (
                <CommandItem key={entry.key} value={entry.key} onSelect={() => run(() => onAction(entry.id))}>
                  <Icon />
                  <span className="truncate">{entry.title}</span>
                  {ACTION_SHORTCUTS[entry.id] ? <CommandShortcut>{ACTION_SHORTCUTS[entry.id]}</CommandShortcut> : null}
                </CommandItem>
              )
            })}
          </CommandGroup>
        ) : null}
      </CommandList>
    </Command>
  )
}
