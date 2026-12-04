<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->
## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## FootyScores project

- This app generates expected match responses and configurable endpoint paths for Paris 2024 football. `example.json` defines the response body, not an actual API URL; do not treat the default endpoint template as an official API contract.
- Keep the generated response compatible with `example.json`. Document and test any change to the mapping, endpoint template, or assumptions in `README.md`.
- The official schedule and match-detail feeds are defined in `src/lib/feeds.ts`. Validate feed shapes with `src/lib/schema.ts`, and report missing or inconsistent data rather than inventing values.
- Preserve deterministic ordering: matches by kickoff instant and then source code; goals by period, minute and feed sequence; players by feed order. Do not mix live and snapshot data within one dataset.
- `data/corrections.json` contains explicitly sourced corrections to incomplete official feeds. Keep their provenance and warnings visible; do not silently alter or remove corrections.
- Preserve the current `men` and `women` endpoint values unless the contract is explicitly changed. Duplicate endpoints and match-loading failures must remain visible and block export or comparison.

## Validation

- Use Node.js 22.12 or newer. Run `npm test` and `npm run typecheck` for relevant code changes; use `npm run build` for changes affecting the application build.
- For feed or mapping changes, run `npm run verify` against `data/snapshot/`. Expect 58 matches: 32 men's and 26 women's. Investigate errors, duplicate endpoints and warnings; a successful exit does not mean there are no warnings.
- `npm run snapshot` downloads and writes official feed files; do not refresh or overwrite the snapshot unless needed for the task. If the official site blocks scripted requests, use the browser import procedure documented in `README.md`.
- Tests use fixtures. Snapshot verification checks completeness and internal consistency, not every field's correctness; spot-check actual matches when changing mapping logic, including shoot-outs and own goals.
