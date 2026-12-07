/** The `?` overlay listing every keyboard shortcut. */
import { Fragment } from 'react'
import { isMacPlatform, SHORTCUT_HELP } from '@/lib/shortcuts'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export function ShortcutHelpDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const mod = isMacPlatform() ? '⌘' : 'Ctrl'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>Shortcuts are ignored while you type in a field or the note editor.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {SHORTCUT_HELP.map(({ section, shortcuts }) => (
            <section key={section} className="space-y-1.5">
              <h3 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">{section}</h3>
              <dl className="divide-y rounded-md border">
                {shortcuts.map(({ keys, description }) => (
                  <div key={description} className="flex items-center justify-between gap-4 px-3 py-2">
                    <dt className="text-sm">{description}</dt>
                    <dd className="flex shrink-0 items-center gap-1">
                      {keys.map((key, index) => (
                        <Fragment key={key}>
                          {index > 0 && keys[0] !== '↑' ? <span className="text-muted-foreground text-xs">+</span> : null}
                          <kbd className="bg-muted text-muted-foreground min-w-6 rounded border px-1.5 py-0.5 text-center font-mono text-xs">
                            {key === 'Mod' ? mod : key}
                          </kbd>
                        </Fragment>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
