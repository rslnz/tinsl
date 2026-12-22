# AGENTS.md

## Principles

- **tinsl** is a stateless stream overlay: no accounts, no authentication, no server-side user storage.
- Keep changes small and avoid speculative abstractions or extra dependencies (YAGNI).
- Put widget types, geometry, codecs, and live update contracts in `src/shared/`.
- Keep `src/widget/` isolated: never import from `src/dashboard/`.
- Keep `src/renderer/` pure and parameter-driven (shared by dashboard preview and OBS), with a transparent background and no dashboard markup or styles.

## Decoration data

- Bump `DECORATION_VERSION` for persisted or exchanged schema changes, including added, renamed or removed fields and changes to types, units, ranges, defaults or meaning. Keep transport versions and edit revisions independent.
- Support every released version. Validate against its original schema, migrate losslessly in steps and save the current format on the next successful write. Treat compatible unmarked data as v1.
- Never overwrite unsupported data or silently drop settings. If conversion needs a decision, preserve the original and show a distinct warning naming the affected settings and the recovery action.
- Test old fixtures, migration, round trips and rejection of newer versions across local storage, backups, OBS and rendered widgets.

## Product & UX

- Design the full user flow, including discovery, repeated actions, cancellation, and recovery.
- Minimize steps for common tasks. Keep advanced controls accessible.
- Make every editing operation available without the canvas.
- Keep selection, editing mode, and project data independent.
- Preserve established behavior and design decisions outside the requested scope.

## UI

- Inspect existing patterns first. Reuse components and design tokens.
- Make identical interactions look and behave consistently across the application.
- Avoid redundant controls, text, decoration, and interaction steps.
- Prevent layout shifts on hover, focus, selection, and state changes.
- Align mixed-size inline text with `align-items: baseline`; override shared component styles via CSS variables or higher-specificity scoped selectors, not same-specificity classes.

## Workflow

- Run the check, typecheck, and build scripts after changes.
- Write code, comments, and short, plain Conventional Commits (`feat(web): add preview`, `fix(worker): check cors`) in English; no wordy messages or filler.
- Never commit secrets, tokens, or `.dev.vars`.
- Never run `git push` or deploy unless explicitly asked.

## Verification

- Check every occurrence of the affected pattern.
- Verify all visual, CSS, and interactive changes in the running browser (inspecting the rendered result), including related states and edge cases.
- When a bug repro or UX complaint is ambiguous (or a first fix misses), ask for the exact steps instead of making speculative edits.
- Report unverified behavior explicitly.

## Code

- **TypeScript**: never use `any` (use `unknown` + narrowing); type module boundaries explicitly.
- **Formatting & rhythm**: separate logical blocks with blank lines; prefer early returns (guard clauses) over deep nesting.
- **Decomposition**: keep functions small and single-purpose (~30–40 lines) and files focused (~300–400 lines); extract helpers instead of growing walls of code.
- **Naming**: use short, direct domain names; avoid filler suffixes (`Manager`, `Processor`, `Handler`, `Helper`, `Utils`).
- **Comments**: explain *why* (invariants, browser quirks, constraints), never *what* the code does; no redundant JSDoc or commented-out code.
- **Exports & files**: prefer named exports over `default` (unless required by tooling/lazy loading); use `kebab-case` for filenames.
- **Dashboard (`src/dashboard/`)**: functional React components; CSS Modules + CSS variables only (no Tailwind or UI kits).
- **Renderer (`src/renderer/`)**: clean up all `requestAnimationFrame`, timers, listeners, and sockets on unmount/dispose.
- **Tests**: test only deterministic logic (parsing, validation, encoding, state transitions, pure math); write one concise test per distinct behavior/branch (no redundant edge-case permutations for the same condition); skip visual/canvas/animation/snapshot tests and avoid over-mocking.
