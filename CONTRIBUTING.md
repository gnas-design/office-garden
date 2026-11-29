# Contributing to Office Garden

Thanks for helping. Short version:

1. **Open an issue first** for anything larger than a small fix, so we can agree on scope.
2. Fork, branch, keep one topic per pull request.
3. Run `npm test` (pet worker with a local D1, relay, and the pure checks in `scripts/`; first `npm --prefix pet-worker install`). `npm run check` verifies your task source; `scripts/check-*.mjs` and `scripts/sim-*.mjs` cover individual games.
4. **Respect the free-tier budgets.** New features run on the player's machine, write to Convex at most once per action, and declare a relay message budget (messages per second when active, zero when idle). See [docs/cost.md](docs/cost.md).
5. Keep the docs in step with behavior: update the matching spec or doc in the same pull request.
6. No real names, emails, secrets or production URLs in code, tests or docs. Use placeholders such as `admin@example.com`.
7. By contributing you agree your work is licensed under AGPL-3.0.

Keep the UI desktop-first, add sound only with a mute path, and lazy-load anything heavy.
