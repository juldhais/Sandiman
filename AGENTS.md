# Sandiman

A zero-knowledge password manager that runs entirely in the browser (Vite, React
19, TypeScript). No backend, no account. The zero-knowledge property is the
product: changes that weaken it are not acceptable, whatever they make easier.

# Principles
1. Do not assume. Ask if unclear.
2. Touch only files in scope.
3. Keep code simple and minimal. Follow the nearest existing code; reuse before adding.
4. Never claim a build or test passed unless it was run.
5. Never log secrets or persist the master key, sync password, or storage
   account key in plaintext. Make no third-party requests at runtime.

# Workflow
1. Read the docs below that apply, then the code next to the change.
2. Make the smallest change that satisfies the request.
3. Validate with the commands in `docs/CODE.md` and the rules in `docs/TESTS.md`.
4. Update `docs/STATUS.md` when a tracked area changes state.
5. Do not commit unless asked. Never commit secrets.

# References
- `docs/CODE.md`: code standard, structure, layer rules, validation
- `docs/TESTS.md`: testing standard, levels, commands
- `docs/DESIGN.md`: UI design standard
- `docs/STATUS.md`: development progress
- `docs/ISSUES.md`: issue tracker (open and done issues)
- `docs/storage.md`: IndexedDB schema, encryption layout, write rules
- `docs/sync.md`: GitHub sync layout, auth, concurrency
- `docs/features.md`: product features and behaviour
- `docs/plans/`: implementation plans (`/xplan`, `/xstart`)
