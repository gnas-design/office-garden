# Self-hosting

Office Garden runs entirely on **Convex** and **Cloudflare** free plans. You deploy three backend pieces and one static frontend.

| Piece | Folder | Where it runs | Needed for |
| --- | --- | --- | --- |
| Database, auth, functions, cron | `convex/` | Convex | Login, board, chat, scores, game state |
| Realtime relay | `relay/` | Cloudflare Worker + Durable Object | Live positions, PvP duels, arena spectating, snake tables, photobooth flash (optional but recommended) |
| Pet / Farm / Karaoke backend | `pet-worker/` | Cloudflare Worker + D1 + cron | Pet Garden, Happy Farm, merit wallet, karaoke library, weekly top-3 |
| Frontend | `dist/` (from `npm run build`) | Cloudflare static hosting | The app itself |

If you skip the relay, the app still works through Convex with reduced realtime features. If you skip the pet-worker, pets, farm and karaoke are unavailable.

**Fastest path:** `npm run setup`. It asks before each step, generates the shared secrets locally and hands them straight to Convex and Cloudflare without printing them, creates the D1 database, fills `pet-worker/wrangler.jsonc` and `relay/wrangler.jsonc` from their `wrangler.example.jsonc`, writes `.env.local`, and finally runs `npm run deploy:web`. `npm run setup -- --print` only prints the steps. The sections below are the same steps done by hand.

Throughout this page, `<...>` means a value you choose. Secrets are listed by **name only**; never commit their values.

## 0. Prerequisites

- Node.js 21.7+, Git, a Convex account, a Cloudflare account (both free).
- `npm install` in the repo root, and in `relay/` and `pet-worker/` (they have their own `package.json`, with `wrangler` as dev dependency).
- `npx wrangler login` once, approve in the browser.

## 1. Team configuration

Copy `team.config.example.json` to `team.config.json` and edit it. This file is bundled into the Convex deployment, so changing it requires redeploying Convex.

| Field | Meaning |
| --- | --- |
| `defaultRole` | Role for people who match no rule |
| `members[].match` | Email, user id, full name or display name from your task tool (case and accent insensitive) |
| `members[].name` | Character name in the office. Set once and do not change later (avatars, positions and chat history are keyed by it). A member with `name` is always present, even with no tasks |
| `members[].role` | `hop`, `gm`, `pm`, `ba`, `pdm`, `designer`, `em`, `dev`, `qc`; for departments without a task tool: `hr`, `hrm`, `mkt`, `mktm`; `ignore` hides a bot |
| `members[].office` | `HN` or `SG` by default: sets the floor color under the desk. To rename or add sites, edit `OFFICES` in `src/data.js` |
| `statusMap` | Map your custom statuses to `todo`, `in_progress`, `review`, `done` |
| `maxTasks`, `includeDone` | How many tasks are shown (default 60), and whether finished ones are included |
| `admins` | List of emails that are admins (approve password resets, remove photos, open the admin settings page). Example: `admin@example.com` |
| `allowedDomains` | Self-registration domains. Leave `[]` to disable; add people to `members` instead |

Example member lines:

```json
{ "match": "analyst@example.com", "role": "ba" },
{ "match": "someone@example.com", "name": "Display Name", "role": "hr", "office": "HN" }
```

Roles `hr`, `hrm`, `mkt`, `mktm` have no tasks and sit in their own area. Run `npm run check` locally to see unmapped people.

## 2. Convex

```bash
npx convex dev            # first run: log in, create a project, writes .env.local with CONVEX_URL
npx convex deploy -y      # deploy to the production deployment
```

Set environment variables with `npx convex env set [--prod] NAME value`:

| Name | Required | Purpose |
| --- | --- | --- |
| `LINEAR_API_KEY` | if using Linear | Personal API key; synced every 30 minutes by a Convex cron |
| `LINEAR_TEAM_KEY`, `LINEAR_EXCLUDE_TEAMS`, `LINEAR_STATE_TYPES`, `LINEAR_DAYS` | optional | Filters for the sync |
| `INVITE_CODE` | **strongly recommended** (`npm run setup` generates one) | Every first password (sign-up) must include this code. Without it, anyone who knows an email listed in `team.config.json` could claim that account before its owner |
| `RELAY_HMAC` | if using the relay | Shared secret to sign relay tickets; must equal the relay Worker secret of the same name |
| `RELAY_AUD` | if using the relay | Audience string, for example `relay-prod`; must equal the relay var |
| `PET_HMAC` | if using the pet-worker | Shared secret to sign pet tokens; must equal the Worker secret |
| `PET_AUD` | if using the pet-worker | Audience string, for example `pet-prod`; must equal the Worker var |
| `TOP3_SECRET` | if using weekly top-3 | Shared with the pet-worker |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `APP_URL` | optional | Email for activation / reset links. Disabled by default; password reset goes through an admin |
| `GYM_BOSS_MAX`, `GYM_BOSS_MAX2`, `GYM_BOSS_OFF`, `CO_ELO_OFF`, `DEN_BOARD`, `THAY_THANKS_OFF` | optional | Tuning switches (gym boss, board-game Elo, shrine boards) |

Note: the Convex cron only syncs **Linear**. Jira and custom sources are read only by the local server (`server/sources/`); the deployed app has no Convex-side adapter for them yet.

Useful commands: `npx convex run --prod sync:run` (sync now), `npx convex run --prod auth:resetUser '{"email":"person@example.com"}'` (delete an account and its sessions).

## 3. Relay (Cloudflare Worker + Durable Object)

```bash
cd relay
npm install
cp wrangler.example.jsonc wrangler.jsonc   # fill CONVEX_SITE_URL, ALLOWED_ORIGINS
npm run deploy             # wrangler deploy
npx wrangler secret put RELAY_HMAC
npx wrangler secret put SNOW_SECRET        # optional: snowball rewards, same value as the pet worker
```

`wrangler.example.jsonc` declares a Durable Object class `Room` with SQLite storage (required on the free plan). Vars in the file: `CONVEX_SITE_URL` (your Convex HTTP actions URL, ending in `.convex.site`), `ALLOWED_ORIGINS` (your frontend origin), `RELAY_AUD`, `LEGACY_AUTH`, `MIN_PROTO`. Optional secret: `BUDGET_KEY` (protects the `/budget` usage endpoint). Optional var: `DAY_LIMIT` (defaults to 100000).

Then give the frontend the relay URL as `RELAY_URL=wss://<worker>.<subdomain>.workers.dev` at build time. If unset, the app runs through Convex.

## 4. Pet worker (Cloudflare Worker + D1 + cron)

```bash
cd pet-worker
npm install
cp wrangler.example.jsonc wrangler.jsonc
npx wrangler d1 create office-garden-pet          # copy the database_id into wrangler.jsonc
npm run migrate                              # wrangler d1 migrations apply DB --remote
npm run deploy                               # wrangler deploy
npx wrangler secret put PET_HMAC
npx wrangler secret put TOP3_SECRET
npx wrangler secret put SNOW_SECRET          # optional, same value as the relay
npx wrangler secret put YT_KEY               # optional: YouTube search for Karaoke
```

In `wrangler.jsonc` replace the placeholder database id and vars: `PET_AUD`, `CONVEX_SITE_URL`, `ALLOWED_ORIGINS`, `FARM_DUNG` (optional tuning: `FARM_SELL_MULT`, `FARM_SELL_DAY_MAX`). Two cron triggers are declared: daily at 17:00 UTC (midnight Vietnam time: close the daily boards, rotate queues, clean old flags) and Thursday 14:00 UTC (weekly top-3 settlement). Change them to your time zone. When rotating `PET_HMAC`, put the old value in `PET_HMAC_OLD` temporarily. Tests: `npm test` inside `pet-worker/`.

Give the frontend the Worker URL as `PET_URL=https://<worker>.<subdomain>.workers.dev`.

## 5. Frontend on Cloudflare (static)

Put the three URLs in `.env.local` (or pass them as environment variables):

```bash
CONVEX_URL=https://<your-deployment>.convex.cloud
RELAY_URL=wss://office-garden-relay.<subdomain>.workers.dev
PET_URL=https://office-garden-pet.<subdomain>.workers.dev
```

Then:

```bash
npm run deploy:web        # npm run build, then npx wrangler@4 deploy (uses wrangler.jsonc at the repo root)
```

The build bundles and minifies with esbuild into `dist/` with hashed asset names. The root `wrangler.jsonc` publishes `dist/` as Workers static assets (Worker name `office-garden`). The build also writes `dist/_headers`, which Cloudflare applies: `Cache-Control: public, max-age=31536000, immutable` for `/assets/*`, `public, max-age=86400` for `/sounds/*`, and `Permissions-Policy: microphone=(self), camera=(self)` for every page (photobooth, karaoke). Prefer Pages? `npm run build && npx wrangler pages deploy dist --project-name office-garden` uses the same `_headers`. Add the final web address to `ALLOWED_ORIGINS` of both Workers and to `APP_URL` on Convex.

## 6. First login and admin

1. Put your own email in `admins` in `team.config.json` and as a member, then redeploy Convex. `npm run setup` asks for this email (no default).
2. Set `INVITE_CODE` on Convex (`npm run setup` generates a random one, sets it like the HMAC secrets and prints it **once**; write it down).
3. **Right after the deploy**, open the site, enter the admin email and the invite code, and create the admin password (at least 8 characters, stored as a scrypt hash, 30-day session). Do this before you share the link.
4. Give the invite code to your teammates privately; each one creates a password the same way. Change it later with `npx convex env set INVITE_CODE <new code> --prod`.
5. Forgot password: "Ask admin to reset", the admin approves in the app. **Only approve a reset after confirming directly with that person** (in person or by a call), never because of a chat message or email alone.
6. The admin sees a **Settings** button in the top bar: team-wide merit gifts with a one-time notice, and an About section. The snowball fight runs with its built-in defaults, and each author can take down their own wish card from the wish board.

## 7. Task data sources

| `DATA_SOURCE` | Where it runs | Variables |
| --- | --- | --- |
| `sample` | local | none |
| `linear` | local and Convex cron | `LINEAR_API_KEY` and filters |
| `jira` | local only | `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN`, `JIRA_JQL` |
| `custom` | local only | `CUSTOM_API_URL`, optional `CUSTOM_API_TOKEN` |

Custom API contract: `GET CUSTOM_API_URL` returns `{ "members": [{ "id", "name", "email", "role" }], "tasks": [{ "id", "title", "status", "priority", "desc", "assignee", "history": [{ "m", "act", "date" }] }] }`. `status` is `todo | in_progress | review | done`, `priority` is `high | medium | low`, `date` is ISO or `dd/mm`. Task history (the wires) is built from the creator, assignee changes and status changers.

## 8. Checking usage

Use the Convex dashboard (function calls, database I/O) and the Cloudflare dashboard (Workers requests, Durable Object requests, D1 rows). The relay reports its own daily message count at `/budget` (protect it with the `BUDGET_KEY` secret) and slows the app down by itself at 70 / 85 / 95 %. See [cost.md](cost.md).
