/** Item browsing and editing for the Vault module. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { collectExpiries, type ExpiryEntry } from '@/storage/expiry'
import { collectTagCounts, filterByTags } from '@/storage/tags'
import { resolveRecent } from '@/state/recents'
import type { VaultItem, VaultTemplate } from '@/storage/types'
import { useVaultStore } from '@/state/vaultStore'
import { useShortcuts } from '@/state/useShortcuts'
import { findCopyTarget } from '@/storage/itemFields'
import { toast } from 'sonner'
import type { VaultView } from '@/components/shell/moduleView'
import { copyValue } from '@/components/copyValue'
import { showUndoToast } from '@/components/undoToast'
import { DetailPlaceholder } from '@/components/vault/EmptyState'
import { ItemDetail } from '@/components/vault/ItemDetail'
import { TagFilterBar } from '@/components/vault/TagFilterBar'
import { ItemForm } from '@/components/vault/ItemForm'
import { ItemList } from '@/components/vault/ItemList'
import { ExpiryDashboard } from '@/components/vault/ExpiryDashboard'

export function VaultModule({
  view,
  onViewChange,
  createRequest,
  onCreateHandled,
  selectRequest,
  onSelectHandled,
}: {
  view: VaultView
  onViewChange: (view: VaultView) => void
  createRequest: { token: number; templateId: string | null } | null
  onCreateHandled: () => void
  /** Opens an item chosen elsewhere (the command palette). */
  selectRequest: { token: number; itemId: string } | null
  onSelectHandled: () => void
}) {
  const items = useVaultStore((state) => state.items)
  const templates = useVaultStore((state) => state.templates)
  const settings = useVaultStore((state) => state.settings)
  const deleteItem = useVaultStore((state) => state.deleteItem)
  const restoreItem = useVaultStore((state) => state.restoreItem)
  const toggleFavorite = useVaultStore((state) => state.toggleFavorite)
  const markItemUsed = useVaultStore((state) => state.markItemUsed)
  const recentItemIds = useVaultStore((state) => state.recentItemIds)
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [formState, setFormState] = useState<
    { open: false } | { open: true; item: VaultItem | null; templateId: string | null }
  >({ open: false })
  const handledCreateToken = useRef<number | null>(null)
  const handledSelectToken = useRef<number | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const liveTemplates = useMemo(() => templates.filter((template) => !template.deleted), [templates])
  const templateById = useMemo(
    () => new Map(liveTemplates.map((template) => [template.id, template])),
    [liveTemplates],
  )
  const expiry = useMemo(
    () => collectExpiries(items, templates, settings.expiryWarningDays),
    [items, templates, settings.expiryWarningDays],
  )
  const expiriesByItem = useMemo(() => {
    const map = new Map<string, ExpiryEntry[]>()
    for (const entry of expiry.entries) {
      const existing = map.get(entry.itemId)
      if (existing) existing.push(entry)
      else map.set(entry.itemId, [entry])
    }
    return map
  }, [expiry])

  const tagCounts = useMemo(() => collectTagCounts(items), [items])
  // A selected tag can disappear (last item untagged or deleted); ignore it
  // rather than filtering on a tag nobody can see or deselect.
  const activeTags = useMemo(
    () => selectedTags.filter((tag) => tagCounts.some((entry) => entry.tag === tag)),
    [selectedTags, tagCounts],
  )

  const scopedItems = useMemo(() => {
    switch (view.kind) {
      case 'template':
        return view.id === '' ? items.filter((item) => !item.templateId) : items.filter((item) => item.templateId === view.id)
      case 'expiring':
        return items.filter((item) => (expiriesByItem.get(item.id)?.length ?? 0) > 0)
      case 'favorites':
        return items.filter((item) => item.favorite)
      case 'recent':
        return resolveRecent(recentItemIds, items)
      case 'tags':
        return filterByTags(items, activeTags)
      case 'all':
      default:
        return items
    }
  }, [view, items, expiriesByItem, activeTags, recentItemIds])
  const selected = useMemo(() => items.find((item) => item.id === selectedId) ?? null, [items, selectedId])

  // Drop a selection that left the current scope (view change, delete, tag
  // filter). Adjusted during render rather than in an effect, so no frame
  // renders the detail of an item that is no longer listed.
  if (selectedId && !scopedItems.some((item) => item.id === selectedId)) setSelectedId(null)

  useEffect(() => {
    if (!createRequest || handledCreateToken.current === createRequest.token) return
    handledCreateToken.current = createRequest.token
    setFormState({ open: true, item: null, templateId: createRequest.templateId })
    onCreateHandled()
  }, [createRequest, onCreateHandled])

  function selectItem(id: string): void {
    setSelectedId(id)
    // Opening from the Recent view does not count as a new use: it would
    // reorder the list under the user's cursor. Copying still counts.
    if (view.kind !== 'recent') markItemUsed(id)
  }

  useEffect(() => {
    if (!selectRequest || handledSelectToken.current === selectRequest.token) return
    handledSelectToken.current = selectRequest.token
    selectItem(selectRequest.itemId)
    onSelectHandled()
  })

  // Keyboard navigation uses real DOM focus on the row buttons (roving focus)
  // rather than a separate highlight, so Enter opens the row natively and
  // screen readers announce the focused item.
  function rowButtons(): HTMLElement[] {
    return Array.from(listRef.current?.querySelectorAll<HTMLElement>('[data-item-row]') ?? [])
  }

  function focusedRowId(): string | null {
    const active = document.activeElement
    if (!(active instanceof HTMLElement) || !listRef.current?.contains(active)) return null
    return active.closest<HTMLElement>('[data-item-row]')?.dataset.itemRow ?? null
  }

  function moveFocus(step: 1 | -1): void {
    const rows = rowButtons()
    if (rows.length === 0) return
    const current = focusedRowId() ?? selectedId
    const index = rows.findIndex((row) => row.dataset.itemRow === current)
    const next = index === -1 ? (step === 1 ? 0 : rows.length - 1) : Math.min(rows.length - 1, Math.max(0, index + step))
    rows[next].focus()
  }

  /** The item a shortcut acts on: the focused row, else the open item. */
  function shortcutTarget(): VaultItem | null {
    const id = focusedRowId() ?? selectedId
    return id ? (items.find((item) => item.id === id) ?? null) : null
  }

  async function copyFromTarget(kind: 'password' | 'username'): Promise<void> {
    const item = shortcutTarget()
    if (!item) return
    const template = item.templateId ? (templateById.get(item.templateId) ?? null) : null
    const target = findCopyTarget(item, template, kind)
    if (!target) {
      toast.info(kind === 'password' ? 'This item has no password' : 'This item has no username')
      return
    }
    const copied = await copyValue({
      value: target.value,
      secret: target.secret,
      label: target.label,
      clearAfterSeconds: settings.clipboardClearSeconds,
    })
    if (copied) markItemUsed(item.id)
  }

  function withTarget(action: (item: VaultItem) => void): () => void {
    return () => {
      const item = shortcutTarget()
      if (item) action(item)
    }
  }

  useShortcuts(
    view.kind === 'expiring'
      ? []
      : [
          { key: 'ArrowDown', handler: () => moveFocus(1) },
          { key: 'j', handler: () => moveFocus(1) },
          { key: 'ArrowUp', handler: () => moveFocus(-1) },
          { key: 'k', handler: () => moveFocus(-1) },
          {
            key: 'Escape',
            handler: () => {
              if (!selectedId) return
              const id = selectedId
              setSelectedId(null)
              // Return focus to the row so arrow keys continue from there.
              requestAnimationFrame(() => rowButtons().find((row) => row.dataset.itemRow === id)?.focus())
            },
          },
          { key: 'c', handler: () => void copyFromTarget('password') },
          { key: 'u', handler: () => void copyFromTarget('username') },
          { key: 'e', handler: withTarget(openEdit) },
          { key: 'Delete', handler: withTarget((item) => removeItem(item.id)) },
          { key: 'Backspace', mod: true, handler: withTarget((item) => removeItem(item.id)) },
        ],
  )

  function toggleTag(tag: string): void {
    setSelectedTags((current) =>
      current.includes(tag) ? current.filter((entry) => entry !== tag) : [...current, tag],
    )
  }

  function showTag(tag: string): void {
    setSelectedTags([tag])
    onViewChange({ kind: 'tags' })
  }

  function removeItem(id: string): void {
    const item = items.find((candidate) => candidate.id === id)
    if (!item) return
    if (selectedId === id) setSelectedId(null)
    void deleteItem(id)
    showUndoToast({
      title: `Deleted “${item.title || 'Untitled'}”`,
      description: 'It will also be removed from your other devices at the next sync.',
      onUndo: () => restoreItem(id),
    })
  }

  function openEdit(item: VaultItem): void {
    setFormState({ open: true, item, templateId: item.templateId })
  }

  const editTemplate: VaultTemplate | null =
    formState.open && formState.templateId ? (templateById.get(formState.templateId) ?? null) : null

  return (
    <>
      <div className="grid min-h-0 flex-1 md:grid-cols-[22rem_1fr]">
        <div className="flex min-h-0 flex-col border-r">
          {view.kind === 'tags' ? (
            <TagFilterBar
              tags={tagCounts}
              selected={activeTags}
              onToggle={toggleTag}
              onClear={() => setSelectedTags([])}
            />
          ) : null}
          <div ref={listRef} className="min-h-0 flex-1">
            <ItemList
              items={scopedItems}
              templates={liveTemplates}
              selectedId={selectedId}
              onSelect={selectItem}
              onEdit={(id) => {
                const item = items.find((candidate) => candidate.id === id)
                if (item) openEdit(item)
              }}
              onDelete={removeItem}
              search={search}
              onSearchChange={setSearch}
              expiriesByItem={expiriesByItem}
              vaultIsEmpty={items.length === 0}
              tagFilterActive={view.kind === 'tags' && activeTags.length > 0}
              scopeEmptyKind={view.kind === 'favorites' ? 'favorites' : view.kind === 'recent' ? 'recent' : 'scope'}
              preserveOrder={view.kind === 'recent'}
              onToggleFavorite={(id) => void toggleFavorite(id)}
              onAdd={() => setFormState({ open: true, item: null, templateId: null })}
            />
          </div>
        </div>

        <div
          className={
            view.kind === 'expiring'
              ? 'min-h-0'
              : selected
                ? 'bg-background fixed inset-0 z-40 h-dvh min-h-0 md:static md:z-auto md:h-full'
                // On mobile an empty detail column would still take a grid row
                // and squeeze the list, so it only exists from md up.
                : 'hidden min-h-0 md:block'
          }
        >
          {view.kind === 'expiring' ? (
            <ExpiryDashboard summary={expiry} onSelectItem={selectItem} />
          ) : selected ? (
            <ItemDetail
              key={`${selected.id}:${selected.updatedAt}`}
              item={selected}
              template={selected.templateId ? (templateById.get(selected.templateId) ?? null) : null}
              expiries={expiriesByItem.get(selected.id) ?? []}
              onBack={() => setSelectedId(null)}
              onEdit={() => openEdit(selected)}
              onDelete={() => removeItem(selected.id)}
              onTagClick={showTag}
              onToggleFavorite={() => void toggleFavorite(selected.id)}
              onUsed={() => markItemUsed(selected.id)}
            />
          ) : (
            <DetailPlaceholder itemCount={items.length} />
          )}
        </div>
      </div>

      <ItemForm
        key={formState.open ? (formState.item?.id ?? `new-${formState.templateId ?? 'default'}`) : 'closed'}
        open={formState.open}
        onOpenChange={(open) => { if (!open) setFormState({ open: false }) }}
        item={formState.open ? formState.item : null}
        template={editTemplate}
        templates={liveTemplates}
      />
    </>
  )
}
