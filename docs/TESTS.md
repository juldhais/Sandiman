# Testing standard

## Stack
- Framework: Vitest (`environment: 'node'`, config in `vitest.config.ts`).
- Tests are colocated with their module as `src/**/*.test.ts`.

## Levels
| Level | Covers | Location | Command |
|---|---|---|---|
| Unit | Pure logic: crypto round-trips, merge semantics, expiry parsing, generation, schemas, tags, item fields, palette index, shortcut matching, recents | `src/**/*.test.ts` | `npm test` |
| Integration | Storage lifecycle and sync engine against `fake-indexeddb`, GitHub transport with mocked Octokit, component markup via `renderToStaticMarkup` | `src/storage/vaultService.test.ts`, `src/sync/github.test.ts`, `src/sync/syncEngine.test.ts`, `src/components/*.test.ts` | `npm test` |
| E2E | Critical flows in a real browser (unlock, items, notes, sync, palette, shortcuts) | none automated | manual browser checks: `/xtestweb` |

## Rules
- New logic gets unit tests. Keep logic in pure modules so it can be tested without a DOM.
- Every bug fix adds a test that fails before the fix.
- Test behaviour through public interfaces, not implementation details.
- Tests are deterministic and isolated: no shared state, real network, unseeded randomness or wall-clock dependence.
- Mock only at system boundaries (GitHub/Octokit, clock, clipboard). Storage
  tests use `fake-indexeddb`: import `fake-indexeddb/auto` in any test touching `storage/db`.
- The KDF runs in a Web Worker, which Node lacks. Derive keys inline with
  `crypto.subtle` using the *same* parameters as `kdf.worker.ts`, or the test
  does not exercise the real derivation (see `src/crypto/aes.test.ts`).
- Security rules get explicit tests (e.g. secrets never indexed or searched).
- Never skip, disable or weaken a test to get green. Fix the code, or ask.

## Test data
- Build fixtures inline in each test file; built-in templates come from
  `createBuiltinTemplates()` in `src/storage/builtins.ts`. No production data or real secrets.

## Running
- All: `npm test`
- Watch: `npm run test:watch`
- Single file: `npx vitest run src/storage/tags.test.ts`
- Coverage: no coverage tool installed. Target: TODO(user).

## Done means
- `npm run typecheck`, `npm test` and `npm run build` pass, and were actually
  run. Browser-observable changes are also checked in the dev server. Report anything not run.
