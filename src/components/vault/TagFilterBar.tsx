/** Toggle chips that filter the Tags view to items carrying every selected tag. */
import { useState } from 'react'
import { Check, X } from 'lucide-react'
import type { TagCount } from '@/storage/tags'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/cn'

export function TagFilterBar({
  tags,
  selected,
  onToggle,
  onClear,
}: {
  tags: readonly TagCount[]
  selected: readonly string[]
  onToggle: (tag: string) => void
  onClear: () => void
}) {
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  // Selected tags stay visible while the chip list is narrowed, so the user can
  // always see and undo what is filtering the list.
  const visible = tags.filter(
    ({ tag }) => !needle || tag.toLowerCase().includes(needle) || selected.includes(tag),
  )

  return (
    <div className="space-y-2 border-b p-3">
      {tags.length > 8 ? (
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find a tag"
          aria-label="Find a tag"
          type="search"
        />
      ) : null}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by tag">
        {tags.length === 0 ? (
          <span className="text-muted-foreground text-xs">No tags yet. Add tags when editing an item.</span>
        ) : visible.length === 0 ? (
          <span className="text-muted-foreground text-xs">No tags match.</span>
        ) : (
          visible.map(({ tag, count }) => {
            const active = selected.includes(tag)
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={active}
                onClick={() => onToggle(tag)}
                className={cn(
                  'focus-visible:ring-ring inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs transition-colors focus-visible:ring-2 focus-visible:outline-none',
                  active
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background hover:bg-accent',
                )}
              >
                {active ? <Check className="size-3" /> : null}
                {tag}
                <span className={cn('font-mono-numbers', active ? 'opacity-80' : 'text-muted-foreground')}>{count}</span>
              </button>
            )
          })
        )}
      </div>
      {selected.length > 0 ? (
        <div className="text-muted-foreground flex items-center justify-between text-xs">
          <span>
            Showing items tagged {selected.length === 1 ? `“${selected[0]}”` : `with all ${selected.length} tags`}
          </span>
          <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={onClear}>
            <X className="size-3" />Clear
          </Button>
        </div>
      ) : null}
    </div>
  )
}
