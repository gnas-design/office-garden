# How Office Garden stays free

Office Garden was built to run a whole team on **free plans only**: Convex Free and Cloudflare Free. That is a design constraint, not a coincidence. Cost was optimized continuously while the app grew: every game and feature is reviewed against a budget before it is written, and when a measurement showed waste it was fixed. The numbers below come from measurements on the original internal deployment (a team of about 30 people). Free-plan limits change; check the providers' current pricing pages for your own account.

## Summary

| Service | Free plan limit | What Office Garden uses | How it stays inside |
| --- | --- | --- | --- |
| Convex | see Convex pricing (the internal team had about 6 M function calls and 6 GB I/O per month, which is Free plus a referral bonus; the base Free plan is lower) | Auth, board, chat, scores, a few game tables. After tuning, 2 to 5 MB of I/O per day | At most one write per game or action; sparse cached reads; no real-time state in Convex; sync every 30 min |
| Cloudflare Durable Object (relay) | 100,000 requests per day, reset 00:00 UTC | Typical day 4,500 to 5,500 requests (internal measurement); worst day 91,735 before budgeting was added | Measured: 1 uploaded WebSocket message = 1 request. Per-game message budgets, send-on-change, one array message per room, self-throttling at 70 / 85 / 95 % |
| Cloudflare Workers (pet-worker) | 100,000 requests per day, shared across all your Workers | Pet Garden, Farm, Karaoke, top-3 | Client-side play with batched actions, cached reads, per-user rate limits |
| Cloudflare D1 | free daily row reads and writes (see Cloudflare pricing) | Pet Garden, Farm, Karaoke library; the farm was budgeted at about 3,500 to 4,500 writes per day before launch | Compact schema, one batch per action, one midnight cron, old rows removed |
| Frontend hosting (Cloudflare Workers static assets) | static asset requests are free | About 163 KB of app JS (brotli) plus lazy chunks | Hashed filenames, 1-year immutable cache, code splitting |

The internal deployment for about 30 people has run on these free plans; Convex stayed on the Free plan.

## Convex: write rarely, read sparsely

Rules every new feature must follow:

1. **Run on the player's machine.** Games compute locally.
2. **Write to Convex at most once per game or action** (for example, one score when a game ends).
3. **No real-time state in Convex.** Positions, duels, snake tables go through the relay; if you need a table or function for live state, you must justify it and estimate daily I/O in the design.
4. **Sparse reads with caching.** Clients keep a version-stamped copy of the board in the browser and ask only for a small meta record; they re-subscribe in batches instead of per message.
5. **Data is saved from day one.** New games record minutes, plays and scores on the server immediately so rankings and titles can be added later without a migration.

What tuning bought us (measured on production):

| Item | Before | After |
| --- | --- | --- |
| Single bad query on 22 Oct (`people:list`) | 1,360 MB in a day, 151,710 calls | removed; Convex then used 2 to 5 MB per day |
| Board read when nothing changed | about 175 KB | under 1 KB (stored in the browser by version) |
| Chat read per message | about 52 KB | about 4 KB (cleanup about 1 in 20 sends, later 1 in 50; read only recent messages) |
| Chat re-subscription cost | about 6.6 KB per read | about 1 KB (about 85 % less I/O) |
| Linear sync interval | 5 min | 30 min |

(Measured on the original internal deployment.)

## Relay: count every message

On Cloudflare Free a Durable Object gets **100,000 requests per day**. We measured on 27 Oct that each WebSocket message sent *to* the relay counts as **1 request** (the pricing page says 20:1, reality differed), plus one per connection. Messages sent *down* are free. So the whole team has about 100,000 uploaded messages a day, roughly 28 per second if all of them were in one hour.

Every real-time feature declares a **message budget per second** (average and peak, per person and per room) before implementation, and follows these rules:

- Send only when something changes. Standing still sends **0** messages.
- Send **one array message** for the whole room, not one per player.
- Idle for more than **3 minutes**: the client leaves the room automatically.
- Tests use a fake or dev relay; no extra Durable Objects without review.
- Writes to Durable Object storage are batched (every 10 s or 200 messages), at most about 9,000 rows a day.

**Self-throttling** (`src/budget.js`, counted by the relay itself, reported in steps of 5 %):

| Daily usage | Behavior |
| --- | --- |
| below 70 % | Normal |
| from 70 % | Games send less often (for example arena host state 1/15 s to 1/10 s, positions 250 ms to 500 ms, snake table tick 3 Hz to 2 Hz) and a "saving" chip appears |
| from 80 % | No new multiplayer Snake tables; running ones finish and then play with bots |
| from 85 % | No new arena duels or tables (running duels continue); running Snake tables switch to bots right away |
| from 95 % | The client disconnects from the relay until the next UTC day; the app falls back to Convex with sparse position updates (about once per 5 s, reading others every 15 s) |

Snake has an hourly plan on top: each hour gets a share of the day's remaining budget (reserve 15 % for walking and arena), and the table drops into an economy mode (1 tick per second, at most 4 real players) when its share is used. Reconnects after a reset are jittered by up to 5 minutes so the office does not reconnect at once.

Observed effect: normal days 4,500 to 5,500 requests; the one day before budgets existed reached 91,735.

## D1 and Workers: Pet Garden, Farm, Karaoke

- Pet and farm state live in D1 behind one Worker, **not** in Convex and **not** on the relay.
- Actions are sent as a batch and applied as one D1 `batch`; reads are cached; heavy lists are capped (for example the karaoke library scans at most about 2,000 rows per open, with a documented fallback to a smaller scan or full-text search if reads grow).
- One daily cron (midnight Vietnam time, 17:00 UTC) closes daily boards, rotates queues and clears old flags; one weekly cron settles top-3.
- Rate limits protect free quotas: karaoke YouTube search is capped per day for the whole system and per user, with results cached in D1 for 7 days.
- Watch usage in the Convex and Cloudflare dashboards. The relay also reports its own daily count at `/budget` (set the `BUDGET_KEY` secret to protect it). Back up D1 with `npx wrangler d1 export` (plain SQL).

## Frontend and 3D budgets

| Technique | Number |
| --- | --- |
| Built with esbuild: minified, one app bundle, hashed names, 1-year `immutable` cache | JS went from 24 files / 1,079 KB to 1 file / 426 KB on one day; later about 163 KB brotli |
| Heavy features are lazy chunks (arena, karaoke, gym, seasons, updates panel) | Moving the arena out cut the initial JS from about 503 KB to about 383 KB |
| Transferred size on first load (compressed) | about 622 KB |
| Reload with cache | about 2.4 KB (just the HTML and a revalidation) |
| Static meshes merged and vertex-colored | extra rooms add **+0** draw calls |
| Triangle budgets per area | Pet garden at most 18,000 triangles; Karaoke room about 4,850 triangles and +5 draw calls |
| Mirror cost | gym mirrors from 334 to about 231 draw calls and 270 k to 191 k triangles |
| Behind a full-screen game | the 3D scene stops rendering (it used to cost 30 to 80 ms per frame on weak machines) |
| New deploy detection | the app checks every 3 minutes and asks the tab to reload |

## Checklist for contributors

Before adding a feature, answer in the design:

- Where does it run? (default: the player's machine)
- Convex writes per action? (default: at most 1)
- Relay messages per second, average and peak, per person and per room? Is it zero when idle?
- D1 reads and writes per day?
- Added JS (KB), triangles and draw calls?
