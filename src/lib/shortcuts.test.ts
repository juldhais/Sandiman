import { describe, expect, it } from 'vitest'
import { isTypingTarget, matchesBinding, type KeyLike } from '@/lib/shortcuts'

function key(value: string, modifiers: Partial<KeyLike> = {}): KeyLike {
  return { key: value, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...modifiers }
}

describe('matchesBinding', () => {
  it('matches plain letters case-insensitively, without modifiers', () => {
    expect(matchesBinding(key('c'), { key: 'c' })).toBe(true)
    expect(matchesBinding(key('C', { shiftKey: true }), { key: 'c' })).toBe(false)
    expect(matchesBinding(key('c', { ctrlKey: true }), { key: 'c' })).toBe(false)
    expect(matchesBinding(key('c', { metaKey: true }), { key: 'c' })).toBe(false)
    expect(matchesBinding(key('c', { altKey: true }), { key: 'c' })).toBe(false)
  })

  it('treats Ctrl and Cmd alike for Mod bindings', () => {
    expect(matchesBinding(key('k', { ctrlKey: true }), { key: 'k', mod: true })).toBe(true)
    expect(matchesBinding(key('k', { metaKey: true }), { key: 'k', mod: true })).toBe(true)
    expect(matchesBinding(key('k'), { key: 'k', mod: true })).toBe(false)
  })

  it('lets symbol keys through regardless of Shift', () => {
    expect(matchesBinding(key('?', { shiftKey: true }), { key: '?' })).toBe(true)
    expect(matchesBinding(key('/'), { key: '/' })).toBe(true)
  })

  it('matches named keys exactly and refuses Shift with them', () => {
    expect(matchesBinding(key('ArrowDown'), { key: 'ArrowDown' })).toBe(true)
    expect(matchesBinding(key('ArrowDown', { shiftKey: true }), { key: 'ArrowDown' })).toBe(false)
    expect(matchesBinding(key('Backspace', { metaKey: true }), { key: 'Backspace', mod: true })).toBe(true)
  })
})

describe('isTypingTarget', () => {
  it('treats text inputs, textareas and selects as typing', () => {
    expect(isTypingTarget({ tagName: 'INPUT', type: 'search' })).toBe(true)
    expect(isTypingTarget({ tagName: 'input' })).toBe(true)
    expect(isTypingTarget({ tagName: 'TEXTAREA' })).toBe(true)
    expect(isTypingTarget({ tagName: 'SELECT' })).toBe(true)
  })

  it('does not treat buttons or checkboxes as typing', () => {
    expect(isTypingTarget({ tagName: 'INPUT', type: 'checkbox' })).toBe(false)
    expect(isTypingTarget({ tagName: 'BUTTON', closest: () => null })).toBe(false)
    expect(isTypingTarget(null)).toBe(false)
  })

  it('treats contenteditable and the Milkdown editor as typing', () => {
    expect(isTypingTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true)
    expect(isTypingTarget({ tagName: 'P', closest: (selector: string) => (selector.includes('.milkdown') ? {} : null) })).toBe(true)
  })
})
