---
name: code-review
description: >-
  Self-review and cleanup pass for tinsl code. Use before finishing non-trivial
  changes or when asked to review, simplify, or refactor code.
---

# Code Review Checklist

Review changed files against these rules and fix violations directly:

1. **No walls of code**: logical blocks separated by blank lines; early returns instead of nested `if/else`; no overly long expressions.
2. **Decomposition**: split functions over ~40 lines or doing multiple jobs; split files over ~400 lines along clear boundaries.
3. **Naming**: replace vague or enterprise-bloated names (`Manager`, `Processor`, `Handler`, `Helper`, `Utils`, `Data`) with direct domain names.
4. **Comments**: delete comments that restate the code, redundant JSDoc, and commented-out code; keep only non-obvious *why* comments.
5. **Boundaries**:
   - Widget types, geometry, codecs, and live update contracts live in `src/shared/`.
   - `src/widget/` has zero imports from `src/dashboard/`.
   - `src/renderer/` has no dashboard markup/styles and cleans up all `rAF`, timers, listeners, and sockets.
6. **Type & runtime safety**: zero `any`, validated external inputs, no logged tokens or secrets.
7. **Tests**: cover deterministic logic only, one test per distinct behavior/branch; remove redundant edge-case permutations, snapshots, visual/canvas tests, and heavy mocks.
8. **Verify**: run `npm run check`, `npm run typecheck`, and `npm run build`.
