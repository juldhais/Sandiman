/** Empty and zero-result states for the item list. */
import { History, Inbox, Plus, SearchX, Star, Tags, Vault } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * Why the list is empty, from most to least fundamental: an empty vault wins
 * over a search with no matches, which wins over a tag filter, which wins over
 * a view (such as Expiring, Favourites or Recent) that simply has nothing in
 * it.
 */
export type EmptyStateKind = 'vault' | 'search' | 'tags' | 'scope' | 'favorites' | 'recent'

const COPY: Record<EmptyStateKind, { title: string; body: string }> = {
  vault: {
    title: 'Your vault is empty',
    body: 'Add your first login, card, or other item to get started.',
  },
  search: {
    title: 'No matches',
    body: 'Nothing here matches that search. Try fewer or different words.',
  },
  tags: {
    title: 'No items have all of these tags',
    body: 'Deselect a tag to widen the filter.',
  },
  scope: {
    title: 'Nothing here',
    body: 'No items belong to this view yet.',
  },
  favorites: {
    title: 'No favourites yet',
    body: 'Star an item to keep it here for quick access.',
  },
  recent: {
    title: 'Nothing used yet',
    body: 'Items you open or copy from appear here until you lock the vault.',
  },
}

const ICONS = {
  vault: Vault,
  search: SearchX,
  tags: Tags,
  scope: Inbox,
  favorites: Star,
  recent: History,
} satisfies Record<EmptyStateKind, unknown>

export function EmptyState({
  kind,
  onAdd,
}: {
  kind: EmptyStateKind
  onAdd?: () => void
}) {
  const Icon = ICONS[kind]
  const copy = COPY[kind]

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <Icon className="text-muted-foreground size-8" />
      <div className="space-y-1">
        <p className="text-sm font-medium">{copy.title}</p>
        <p className="text-muted-foreground text-sm">{copy.body}</p>
      </div>
      {kind === 'vault' && onAdd ? (
        <Button size="sm" onClick={onAdd}>
          <Plus />
          Add an item
        </Button>
      ) : null}
    </div>
  )
}

/** Desktop placeholder for the detail pane when no item is selected. */
export function DetailPlaceholder({ itemCount }: { itemCount: number }) {
  return (
    <div className="text-muted-foreground hidden h-full flex-col items-center justify-center gap-2 p-8 text-center md:flex">
      <Inbox className="size-8" />
      <p className="text-sm font-medium">Select an item</p>
      <p className="text-sm">
        {itemCount === 0
          ? 'Items you add will appear in the list.'
          : 'Choose an item from the list to see its details.'}
      </p>
    </div>
  )
}
