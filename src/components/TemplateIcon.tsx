/**
 * Icon wrapper for template-driven rows.
 *
 * Templates store an icon name, so the component is resolved at render time
 * through the registry, which falls back to a neutral square for unknown names.
 */
import { createElement } from 'react'
import { resolveIcon } from '@/components/icon-registry'

export function TemplateIcon({
  icon,
  className,
}: {
  icon: string
  className?: string
}) {
  // createElement instead of a local `const Icon = ...` binding: registry
  // entries are stable module-level components, so nothing is created per render.
  return createElement(resolveIcon(icon), { className, 'aria-hidden': true })
}