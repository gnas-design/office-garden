# Office Garden

**Your task board, as a living 3D office.**

### [▶ Play the live demo](https://gnas-design.github.io/office-garden/)

*Runs right in your browser: no sign-up, sample data.*

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue)](LICENSE) [![Live demo](https://img.shields.io/badge/live_demo-GitHub_Pages-2ea44f)](https://gnas-design.github.io/office-garden/) [![Runs on Convex + Cloudflare free tier](https://img.shields.io/badge/runs_on-Convex_%2B_Cloudflare_free_tier-f38020)](docs/getting-started.md)

Office Garden turns a task board (Linear, Jira, or any custom API) into a small isometric 3D office. Every teammate is a character sitting at a desk, working according to their role. Click a task and glowing wires connect everyone who ever touched it. Log in, walk around, chat, take photobooth pictures, raise a pet, grow a farm, sing karaoke, or challenge a coworker to a game.

[![Feature tour, click to watch the 3:52 video](docs/img/tour.gif)](https://github.com/gnas-design/office-garden/releases/download/v1.0.0/office-garden-feature-tour.mp4)

🎬 **[Watch the 3:52 feature tour](https://github.com/gnas-design/office-garden/releases/download/v1.0.0/office-garden-feature-tour.mp4)** · [chapters](https://github.com/gnas-design/office-garden/releases/tag/v1.0.0)

![Office overview](docs/img/office-overview.png)
![Task wires between people](docs/img/task-wires.png)
![Game Room](docs/img/game-room.png)

> Tiếng Việt: [README.vi.md](README.vi.md)

## Who it's for

**A virtual office for startups of 6 to 20 people.**

At that size everyone should know everyone, but remote days, split offices and back-to-back tickets quietly turn teammates into avatars in a chat list. Office Garden gives the team one small, warm place to *be* together: see who is working on what, walk over to a desk, say hi, and play.

It is built around one goal: **give people a reason to come back every day.**

- 🌱 **Daily rhythm:** daily quests, a fortune stick of the day, a pet that misses you, crops that ripen while you work.
- 🎮 **Quick games with coworkers:** a 2-minute snake run at lunch, a Fight Arena rematch, a round of Splendor or chess.
- 🏆 **Small wins that show:** merit points, weekly titles and rankings everyone can see.
- 💬 **Real interaction, not another dashboard:** chat bubbles, emotes, hugs, karaoke nights and a photobooth wall of team memories.

No meetings, no tracking, no pressure. Just a place the team actually wants to open.

## Try it in one minute

Just want a look? Open the [live demo](https://gnas-design.github.io/office-garden/). To run it yourself you need Node.js 21.7 or newer. No account, no API key.

```bash
git clone https://github.com/gnas-design/office-garden.git
cd office-garden
npm install
npm run demo        # builds a static demo into demo-dist/ and serves it on http://127.0.0.1:5300
```

The demo runs entirely in your browser with sample data (made-up names): you walk the office, open tasks and wires, play the single-player games, and even raise a pet and grow a farm, because the real Pet / Farm Worker code runs in the page with SQLite (WebAssembly) in place of D1. Multiplayer, Karaoke (YouTube) and the shared photo album need a real deployment. See [docs/getting-started.md](docs/getting-started.md).

## Features at a glance

- 3D office that resizes itself to your teams, roles and offices
- Task board with wires linking the people who worked on a task, Kanban view, per-person desk profile
- Characters with an avatar creator and a wardrobe, walking, sitting, emotes, hugs, pats, stolen kisses
- Chat, plus Photobooth with a photo wall
- Games: Office Snake (snake2048), Fight Arena, Splendor, chess, xiangqi, caro, bingo (lô tô), a Christmas snowball fight (racing is in the code but under maintenance)
- Karaoke VIP room, gym with a weekly boss, swimming pool
- Pet Garden (pets, eggs, cleaning, merit points) and Happy Farm (crops, market, harvest, helper robot Win)
- Daily quests, weekly titles, top-3 rankings, seasonal events, an in-app updates panel, an admin page for team-wide merit gifts
- Low-end machine friendly: lazy-loaded chunks, draw-call and triangle budgets

Full list with controls and rules: [docs/features.md](docs/features.md).

## Runs on free tiers

Office Garden needs only **Convex** and **Cloudflare**, both on their free plans. The internal deployment it comes from runs a team of about 30 people on those free plans.

Cost is a design constraint, and the app has been optimized for it continuously, feature by feature, with measurements on the live deployment: Convex is written at most once per game or action, real-time state never touches Convex, the Cloudflare relay counts its own requests and slows itself down before it can hit the free limit, and the frontend is a static, hash-named, one-year-cached bundle. Details and numbers: [docs/cost.md](docs/cost.md).

## Self-hosting

In short: `npm run setup` walks you through it (or `npm run setup -- --print` just prints the steps): create a Convex project and deploy `convex/`; deploy `relay/` and `pet-worker/` (with a D1 database) as Cloudflare Workers; then `npm run deploy:web` builds the frontend and publishes `dist/` on Cloudflare Workers static assets. Step by step: [docs/self-hosting.md](docs/self-hosting.md). Architecture overview: [docs/architecture.md](docs/architecture.md).

## Documentation

| Doc | What is inside |
| --- | --- |
| [Getting started](docs/getting-started.md) | Requirements, clone, run the demo |
| [Self-hosting](docs/self-hosting.md) | Convex, Cloudflare, secrets, team config, admin, task sources |
| [Features](docs/features.md) | Everything the app does |
| [How Office Garden stays free](docs/cost.md) | Free-tier budgets and optimizations |
| [Architecture](docs/architecture.md) | Components and folders |
| [Contributing](CONTRIBUTING.md), [Security](SECURITY.md) | How to help, how to report issues |

## License

AGPL-3.0-or-later. See `LICENSE` and `NOTICE` (third-party libraries, sounds and music). If you run a modified Office Garden as a network service, you must offer its source to your users.

<sub>Created by SangLN</sub>
