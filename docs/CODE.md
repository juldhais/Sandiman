# Code standard

## Scope
- In scope: `src/`, `docs/`, `public/`, root config (`vite.config.ts`,
  `vitest.config.ts`, `tsconfig*.json`, `.oxlintrc.json`, `package.json`).
- Ignore `dist/`, `node_modules/`, `.github/` and `scripts/` (deployment) unless asked.

## Structure
```
src/
  App.tsx, main.tsx     Entry points; screen selection, no URL router
  assets/               Logo, hero and icon images
  crypto/               PBKDF2 Web Worker, AES-GCM, envelope, secure randomness
  storage/              Domain types, templates, expiry, tags, item fields, schemas, IndexedDB
  generator/            Password generation and strength estimation
  sync/                 GitHub Octokit transport, config validation, merge, sync
  state/                Zustand vault store, auto-lock, auto-sync, theme, recents, shortcuts hook
  lib/                  Class names, clipboard, ids, shortcut matching
  components/ui/        Shared Radix/shadcn-style primitives (incl. cmdk Command)
  components/shell/     Workspace sidebar, command palette, shortcut help
  components/vault/     VaultModule, item list/detail/form, tag filter, expiry dashboard
  components/notes/     NotesModule, folder tree/dialog, Milkdown Markdown editor
  components/templates/ Template management and field builder
  components/sync/      GitHub sync settings and controls
  components/settings/  Vault and application preferences
  screens/              Onboarding, Unlock, Workspace
public/                 PWA manifest, icons, service worker (sw.js)
```

## Rules
- The zero-knowledge model is the source of truth; never weaken it to simplify a layer.
- Layers: `crypto` ← `storage` ← `sync`/`state` → `components` → `screens`. A
  lower layer must not import from a higher one. Runtime imports are acyclic.
- Two allowed exceptions, both type-only: `crypto/aes.ts` imports `VaultPayload`
  from `storage/types`; `storage/types.ts` and `storage/schema.ts` import
  `GitHubSyncConfig` from `sync/types` (a leaf). Do not deepen these edges; move
  a shared type down to the layer that owns it.
- Domain rules live in pure modules (`storage/`, `crypto/`, `generator/`,
  `sync/`, and pure helpers in `state/`, `lib/`). Components render and
  orchestrate; they do not duplicate rules.
- Validate decrypted or external data with the Zod schemas at module
  boundaries. TypeScript types are not runtime validation.
- Hidden values (masked fields, note fields, password-labelled fields, item
  notes) are never shown in lists or searched: use `isSensitiveField` /
  `matchesItemQuery` in `storage/itemFields.ts`.
- Storage and sync formats: follow `docs/storage.md` and `docs/sync.md`.
- Avoid new dependencies or server-only APIs without a clear need.

## Conventions
- **TypeScript**: `strict`, `noUnusedLocals`, `noUnusedParameters`.
  `verbatimModuleSyntax`: type-only imports use `import type`.
  `erasableSyntaxOnly`: no enums, no parameter properties; use plain types or `as const`.
- **Imports**: use the `@/*` alias (maps to `src/*`, set in `vite.config.ts`,
  `vitest.config.ts` and `tsconfig.app.json`). Relative imports only within a module.
- **Naming**: camelCase functions/variables, PascalCase components/types, component files `PascalCase.tsx`.
- **UI text**: written for the user; explains consequences, especially for
  destructive or irreversible actions. Never use internal terms such as "tombstone".
- **Comments**: explain *why*, especially where a choice looks wrong. Several
  decisions are load-bearing; the comment is what stops someone "fixing" them.

## Validation
- Typecheck: `npm run typecheck` (`tsc -b`)
- Build: `npm run build` (`tsc -b && vite build`)
- Lint: `npm run lint` (oxlint; 7 known warnings, see `docs/ISSUES.md`)
- Dev server: `npm run dev` (port 5173)
- Tests: see `docs/TESTS.md`
- Run typecheck, tests and build before declaring work done.

## Security
- Never commit secrets, tokens or connection strings. The GitHub PAT lives only
  inside the encrypted vault; the Azure deploy token is a GitHub Actions secret
  or the `SWA_CLI_DEPLOYMENT_TOKEN` environment variable (`scripts/deploy-swa.ps1`).
- Never log secrets. Never persist the master key, sync password, or storage
  account key in plaintext; `meta` in IndexedDB holds bookkeeping only.
- Make no third-party requests at runtime. Fonts and other assets are bundled
  (Geist and Geist Mono via `@fontsource-variable/*`, imported in `main.tsx`),
  never loaded from a CDN.
