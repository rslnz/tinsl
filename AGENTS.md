# AGENTS.md

## Principles

- **tinsl** is a stateless stream overlay: no accounts, no authentication, no server-side user storage.
- Keep changes small and avoid speculative abstractions or extra dependencies (YAGNI).
- Put all `web` <-> `worker` contracts and types in `shared/`; never duplicate them.
- Keep `web/src/widget/` isolated: never import from `web/src/dashboard/`.
- Keep `web/src/renderer/` pure and parameter-driven (shared by dashboard preview and OBS), with a transparent background and no dashboard markup or styles.

## Workflow

- Run the workspace check, typecheck, and build scripts after changes.
- Write code, comments, and short, plain Conventional Commits (`feat(web): add preview`, `fix(worker): check cors`) in English; no wordy messages or filler.
- Never commit secrets, tokens, or `.dev.vars`. Never log user tokens in `worker/`.
- Never run `git push` or deploy unless explicitly asked.

## Code

- **TypeScript**: never use `any` (use `unknown` + narrowing); type module boundaries explicitly.
- **Formatting & rhythm**: separate logical blocks with blank lines; prefer early returns (guard clauses) over deep nesting.
- **Decomposition**: keep functions small and single-purpose (~30–40 lines) and files focused (~300–400 lines); extract helpers instead of growing walls of code.
- **Naming**: use short, direct domain names; avoid filler suffixes (`Manager`, `Processor`, `Handler`, `Helper`, `Utils`).
- **Comments**: explain *why* (invariants, browser quirks, constraints), never *what* the code does; no redundant JSDoc or commented-out code.
- **Exports & files**: prefer named exports over `default` (unless required by tooling/lazy loading); use `kebab-case` for filenames.
- **Dashboard (`web/src/dashboard/`)**: functional React components; CSS Modules + CSS variables only (no Tailwind or UI kits).
- **Renderer (`web/src/renderer/`)**: clean up all `requestAnimationFrame`, timers, listeners, and sockets on unmount/dispose.
- **Worker (`worker/src/`)**: strictly typed `Env`, explicit CORS allowlist from config/env (no wildcard with credentials), validate all external inputs, handle WebSocket/SSE disconnects cleanly.
- **Tests**: test only deterministic logic (parsing, validation, encoding, state transitions, worker routing/CORS, pure math); write one concise test per distinct behavior/branch (no redundant edge-case permutations for the same condition); skip visual/canvas/animation/snapshot tests and avoid over-mocking.
