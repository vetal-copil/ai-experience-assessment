<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# FootyScores QA reference builder

Builds expected API responses and endpoint paths for the 58 football matches of Paris 2024
(32 men, 26 women). QA tests compare these against the FootyScores API, so correctness and
repeatability matter more than features. Details and assumptions are in `README.md`.

## Commands

- `npm run dev`: app on http://localhost:3000
- `npm test`, `npm run typecheck`, `npm run build`: run all three before finishing a change
- `npm run snapshot`: download the official feeds into `data/snapshot/` (needs network)
- `npm run verify`: check the snapshot for completeness, failures and duplicates
- `npm run mock-api`: fake tested API on port 4000, built from the snapshot

## Layout

- `src/lib/schema.ts`: zod schemas for the feeds and the corrections file
- `src/lib/normalize.ts`: which schedule entries are matches, and their order
- `src/lib/expected.ts`: mapping from a match feed to the `example.json` structure
- `src/lib/endpoint.ts`: endpoint template and export format
- `src/lib/compare.ts`: JSON diff used by `/api/compare`
- `src/app/`: UI and API routes
- `tests/`: Vitest, with hand-written fixtures

## Rules

- `example.json` defines the response structure. Do not add, rename or remove keys.
- Output must be deterministic: no timestamps or random values in the export; keep the
  documented ordering.
- Keep kickoff times in the venue's offset. Do not convert them to another time zone.
- Never drop a match or a goal silently. Report it as skipped, an error or a warning.
- Do not edit `data/snapshot/` by hand. Data from outside the official feeds goes only in
  `data/corrections.json`, with a source URL.
- Do not guess feed field names or codes. Check them in a real feed.
- Tests must not use the network.
- Keep the origin allow-list in `/api/compare`; it prevents SSRF.
- When a behaviour or assumption changes, update `README.md` and the tests.
- Do not upgrade dependencies unless asked.
