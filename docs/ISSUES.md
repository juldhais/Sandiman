# Issues

To add an issue: write one line under **Open**, using the next number.
Format: `- [ ] #N [Area] Description`
When work starts: move the line to **In Progress**.
When done: change `[ ]` to `[x]` and move the line to **Done**.

## Open
- [ ] #3 [Vault] Clipboard copy is unverified in a real browser: the copy button and the C/U shortcuts, including auto-clear after the configured delay (the preview browser blocks clipboard access).

## In Progress

## Done
- [x] #1 [Deps] `npm audit` advisories in DOMPurify and Zod: fixed with `npm audit fix` (DOMPurify 3.5.1, Zod 4.6.7); audit reports 0 vulnerabilities.
- [x] #2 [Lint] 7 oxlint warnings: removed the unused non-component exports, render-time adjustments instead of setState in effects, Settings resets in its close handler, `TemplateIcon` uses `createElement`; lint reports 0 warnings.
