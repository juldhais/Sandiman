/**
 * Copies a field value with the same feedback everywhere (copy buttons and the
 * C/U shortcuts).
 *
 * Secrets go through the auto-clearing clipboard path; non-secrets such as
 * usernames are copied plainly, because overwriting a user's clipboard to
 * clear "alice@example.com" would be pure friction.
 */
import { toast } from 'sonner'
import { copyPlain, copyWithAutoClear } from '@/lib/clipboard'

export async function copyValue({
  value,
  secret,
  label,
  clearAfterSeconds,
}: {
  value: string
  secret: boolean
  label: string
  clearAfterSeconds: number
}): Promise<boolean> {
  const result = secret
    ? await copyWithAutoClear(value, clearAfterSeconds)
    : { ok: await copyPlain(value), willAutoClear: false, error: undefined }

  if (!result.ok) {
    toast.error('Could not copy', { description: result.error })
    return false
  }

  // Deliberately does not echo the value: toasts can be captured by screen
  // recorders and notification history.
  toast.success(`${label} copied`, {
    description: result.willAutoClear ? `Clipboard clears in ${clearAfterSeconds}s` : undefined,
  })
  return true
}
