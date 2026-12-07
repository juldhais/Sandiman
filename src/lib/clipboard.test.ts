import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearPendingSecret, copyWithAutoClear, hasPendingClear } from '@/lib/clipboard'

let clipboardText = ''

beforeEach(() => {
  vi.useFakeTimers()
  clipboardText = ''
  vi.stubGlobal('navigator', {
    clipboard: {
      writeText: vi.fn(async (text: string) => {
        clipboardText = text
      }),
    },
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('clearPendingSecret', () => {
  it('clears a copied secret immediately instead of leaving it behind', async () => {
    await copyWithAutoClear('hunter2', 30)
    expect(clipboardText).toBe('hunter2')

    clearPendingSecret()
    await vi.runAllTimersAsync()

    expect(clipboardText).toBe('')
    expect(hasPendingClear()).toBe(false)
  })

  it('leaves the clipboard alone when no secret is pending', async () => {
    clipboardText = 'something the user copied elsewhere'
    clearPendingSecret()
    await vi.runAllTimersAsync()
    expect(clipboardText).toBe('something the user copied elsewhere')
  })
})
