# Architecture

```
 Browser (static frontend, three.js, plain ES modules, bundled with esbuild)
   |
   |-- HTTPS/WebSocket --> Convex    : login, board, chat, scores, game tables, photos
   |                                   cron: sync from Linear every 30 min
   |-- WebSocket --------> Relay     : Cloudflare Worker + Durable Object "Room"
   |                                   live positions, PvP duels, spectating, snake tables,
   |                                   photobooth flash, board games; counts its own budget
   |-- HTTPS ------------> Pet worker: Cloudflare Worker + D1 (+ cron)
                                       pets, eggs, merit wallet, farm, karaoke, weekly top-3

 Tokens: the browser asks Convex for a short-lived signed ticket (HMAC) for the relay and
 for the pet worker; each Worker verifies it with a shared secret.

 Local mode (npm start): browser --> server/index.js --> Linear / Jira / custom API
                         (no login, no multiplayer, a fake client replaces Convex)
```

Two modes are chosen at build time by `CONVEX_URL` in `src/config.js`: with a URL the app uses Convex; empty means local mode. `RELAY_URL` and `PET_URL` enable the relay and the pet worker; without them the app degrades gracefully (Convex-only realtime, no pets).

## Main folders

| Path | What is inside |
| --- | --- |
| `index.html`, `styles.css`, `src/css/` | UI shell and styles |
| `src/main.js` | Scene, office layout, UI, interaction |
| `src/world.js`, `src/batch.js` | Characters, furniture, animation; mesh merging |
| `src/api.js`, `src/local.js`, `src/config.js` | Bridge to server / Convex, fake local client, build-time config |
| `src/relay.js`, `src/budget.js` | Relay client; 70 / 85 / 95 % budget levels |
| `src/avatar.js`, `src/thay-do.js` | Avatar creator and Wardrobe page |
| `src/photobooth.js`, `src/follow.js`, `src/quest/`, `src/top3.js`, `src/xephang.js` | Photobooth, follow a person, daily quests, weekly top 3 and rankings |
| `src/snake2048/`, `src/moto/`, `src/fight*.js`, `src/splendor*.js`, `src/racer.js` | Games |
| `src/den/` | Floating island with the board games, fortune teller, bowls, bodhi tree |
| `src/karaoke/`, `src/gym/`, `src/pet/`, `src/farm/` | Karaoke VIP, gym, Pet Garden, Happy Farm |
| `src/season/` | Seasonal content (Christmas outfits, music, paired outfits) |
| `src/aha/`, `src/admin-settings.js`, `src/updates.js` | Assistant robot, admin settings, updates panel (lazy chunks) |
| `convex/` | Schema, auth, board, sync, crons, chat, people, scores, fight, photos, splendor (+ bots), board games (`co`), shrine (`den`, `thay`), gym, quests, settings, top 3, relay / pet tickets (`relayAuth`, `petAuth`), http. `voice.js` is unused (voice was removed from the client) |
| `relay/` | Cloudflare Worker + Durable Object (`src/index.js`, `src/ticket.js`) |
| `pet-worker/` | Cloudflare Worker, D1 migrations (`migrations/`), tests (`test/`) |
| `server/` | Local server, task source adapters (`sources/`), normalization |
| `scripts/` | `build.js` (esbuild bundle to `dist/` + `_headers`), `setup.mjs` (guided deploy), `demo/` (static demo), `test-all.mjs` (`npm test`), simulations and checks |
| `wrangler.jsonc` | Frontend on Cloudflare Workers static assets |
| `team.config.json` | People, roles, offices, admins (bundled into Convex) |
| `docs/` | This documentation |
