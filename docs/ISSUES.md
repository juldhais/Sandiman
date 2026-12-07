# Issues

To add an issue: write one line under **Open**, using the next number.
Format: `- [ ] #N [Area] Description`
When work starts: move the line to **In Progress**.
When done: change `[ ]` to `[x]` and move the line to **Done**.

## Open
- [ ] #1 [Deps] `npm audit` reports 2 high-severity advisories: DOMPurify (SAFE_FOR_TEMPLATES bypass) and Zod <4.6.6 (memory exhaustion on oversized collections). `npm audit fix` is available.
- [ ] #2 [Lint] 7 oxlint warnings: `set-state-in-effect` in `VaultModule.tsx`, `SettingsPanel.tsx`, `PasswordInput.tsx`; `only-export-components` in `ExpiryDashboard.tsx`, `ui/button.tsx`, `ui/badge.tsx`; `static-components` in `TemplateIcon.tsx`.
- [ ] #3 [Vault] Clipboard copy is unverified in a real browser: the copy button and the C/U shortcuts, including auto-clear after the configured delay (the preview browser blocks clipboard access).

## In Progress

## Done
