# Getting started

This page gets Office Garden running on your machine with sample data. For a real deployment for your team, continue with [self-hosting.md](self-hosting.md).

## Requirements

- Node.js **21.7 or newer** (`node --version`). The local server and the demo have no runtime dependencies besides what `npm install` fetches.
- A modern browser with WebGL (Chrome, Edge, Firefox, Safari).
- Git.

## Run the demo

```bash
git clone https://github.com/gnas-design/office-garden.git
cd office-garden
npm install
npm run demo          # builds demo-dist/ and serves it on http://127.0.0.1:5300 (next free port up to 5320; PORT=… to choose)
```

`npm run demo` copies the source into `.demo-build/`, swaps the network parts for in-browser versions (sample board data, the Pet / Farm Worker running on SQLite WebAssembly instead of D1), and bundles it with esbuild. Nothing in your checkout changes. Pet and farm progress is kept in the browser's localStorage (key `office-garden-demo-db-v1`; delete it to reseed). It needs internet access for three.js (cdn.jsdelivr.net), sql.js (cdnjs) and Google Fonts. Stop it with Ctrl+C. `npm run demo:build` only builds.

Run the tests (checked on a clean clone):

```bash
npm --prefix pet-worker install   # wrangler, for the local D1 used by the pet worker tests
npm --prefix relay install
npm test                          # pet worker, relay and the pure checks in scripts/
```

npm 11 may print `allow-scripts` warnings about skipped install scripts (esbuild); they are harmless here. Checks that need three.js are skipped unless you `npm i -D three@0.160.0`.

Run the source directly, without a build:

```bash
npm start             # node server/index.js on http://127.0.0.1:5173 (HOST=0.0.0.0 to open it to your network)
npm run dev           # same, but restarts when server files change
```

What you get in local mode (`npm start`):

- Sample team and tasks (no Linear/Jira account needed).
- You are signed in automatically as a default character. Add `?as=<name>` to the URL to become another character, or `?guest` to only look around.
- Walking (WASD / arrow keys, hold Shift to run, click the floor to path-find), sitting, single-player games and the Fight Arena against bots.
- No multiplayer, no login, nothing is saved to a server. Multiplayer and shared chat need a deployment ([self-hosting.md](self-hosting.md)); pets and the farm work in `npm run demo`.

## Connect your own task source (optional, local)

```bash
cp .env.example .env     # then edit .env
npm run check            # tests the connection and tells you who is not mapped to a role
```

Set `DATA_SOURCE` to `linear`, `jira` or `custom` and fill in the matching variables from `.env.example`. Map people to roles in `team.config.json` (start from `team.config.example.json`). Editing `.env` or `team.config.json` does not require a server restart; the local server caches data for 60 seconds. See [self-hosting.md](self-hosting.md) for the format.

## Other commands

| Command | What it does |
| --- | --- |
| `npm start` | Local server on port 5173 (`PORT` env var changes it) |
| `npm run dev` | Local server with restart on change |
| `npm run check` | Verifies your task source and team mapping |
| `npm run build` | Builds the static frontend into `dist/` (needs `CONVEX_URL`, see self-hosting) |
| `npm run convex:dev` | Pushes Convex functions to a dev deployment and watches |
| `npm run convex:deploy` | Pushes Convex functions to production |
| `npm run demo` / `npm run demo:build` | Static demo with sample data (build + serve / build only) |
| `npm test` | Pet worker tests (local D1), relay tests and the pure checks in `scripts/` |
| `npm run setup` | Guided setup for Convex + Cloudflare (`npm run setup -- --print` only prints the steps) |
| `npm run deploy:web` | Builds `dist/` and publishes it on Cloudflare Workers static assets |

## Common problems

- **`SyntaxError` or `Unexpected token` on start**: Node is older than 21.7. Upgrade Node.
- **Port 5173 already in use**: stop the other process or run `PORT=5180 npm start`.
- **Blank page or WebGL error**: enable hardware acceleration in the browser; try another browser.
- **Everyone shows as the default role**: names/emails in `team.config.json` do not match your task source. Run `npm run check` and fix the `match` fields.
- **`npm run build` says `CONVEX_URL` is missing**: set it as an environment variable or run `npx convex dev` once to create `.env.local`.
- **Page is slow on an old laptop**: close other tabs; the app lowers its work when the tab is hidden and has an economy mode for music and effects.
