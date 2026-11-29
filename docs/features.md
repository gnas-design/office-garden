# Features

Everything Office Garden does, grouped by area. Numbers are the defaults in the code at the time of writing; the code is the reference.

Common controls: **WASD / arrow keys** walk, **Shift** runs, **click the floor** to path-find, **Space** sits down or interacts with the nearest object, **/** opens chat. Chat and a few keys are desktop-only; the app is PC-first.

## Office and tasks

### 3D office and task board
![Office overview](img/office-overview.png)

An isometric office built by three.js. The layout stretches to fit your teams, roles and offices (two sites, with a different floor color each). Each member is a character working to their role: typing, standing at the Kanban board, patrolling, holding a coffee. Extra areas: a cafe corner, Game Room, smoking-style balcony with a vending machine, gym and swimming pool, and an HR / Marketing row for departments without a task tool. Overloaded people show a flame.

### Task wires
![Task wires](img/task-wires.png)

Click a task and wires light up between everyone who worked on it (creator, assignees, people who changed its status). Click a person for their profile and desk card. Tasks come from Linear (synced every 30 minutes), Jira or a custom API; there is also a Kanban view.

### Characters, avatar creator and wardrobe
Every user designs their own character: gender, hair, hat, body shape, height, outfit. The "Wardrobe" page also hosts shops for seasonal outfits and pet auras (see below). Looks sync to everyone.

### Walking and sitting
Walk freely, run with Shift (long paths auto-run), path-finding around furniture, collisions, sit on chairs, sofas and bean bags. People whose app has been closed or offline for 2 minutes are shown back at their desk. You can also follow another person (👣).

### Social: chat, emotes, pats, hugs, kisses
Chat with `/`; an emote wheel; hover another person to open the heart menu: **Pat** (by rank: only same rank or above can pat down, 20 s cooldown), **Hug** (the other person must hug back or reject, 15 s to answer), **Stolen kiss** (20 s cooldown).

### Photobooth
A booth with studio flash, countdown sound and a shutter. Photos go on a wall (the 12 newest) and in a scrollable album. Beauty filters (blush, smooth skin, brightness) and ready-made stickers (emoji and drawn SVG stickers; extra frames and stickers in the Christmas season). Browse with left/right keys. Admins can remove any photo, and a warning shows when storage is nearly full.

### Assistant robot
A flying assistant robot ("Aha") that one person at a time can borrow for 5 minutes: it reminds you of tasks, answers from a keyword list and collects feedback saved on your device. Zero Convex cost.

## Games

Games run on the player's machine; only results are saved (once per game).

### Office Snake (Rắn Công Sở, `snake2048`)
Snake with 2048-style merging. A round table with 8 seats: play with bots or with up to 6 real players over the relay. Leaderboard. When the relay budget is tight the table switches to a saving mode (fewer real players, slower tick).

### Fight Arena (Võ đài)
A fighting game with 6 martial styles. Climb a ladder of 18 bots chosen by the server according to your Elo, or duel real players over the relay with a waiting room, spectating and up to 4 matches at once. Elo starts at 900 (vs bots) / 1000 (vs people), K = 32. Real sound effects, music and an English announcer.

### Splendor
The board game for 2 to 4 players with Elo (start 1000, K = 32). Play alone against 1 to 3 server bots; others can ask to join. 30 seconds per turn (a bot plays for you on timeout); three missed turns and you leave the table. House rules differ slightly from the original: you may also take 1 or 2 tokens of different colors. Nobles visit automatically, at most one per turn.

### Racing (under maintenance)
The code contains a pseudo-3D motorbike race against bots (`src/moto/`) and a classic `racer` mode (1 player, or 2 on one keyboard), but both are switched off: the TV shows a maintenance sign. Set `RACE_MAINTENANCE = false` in `src/racer.js` to try them.

### Board games at the shrines (Thiên Cảnh Đài)
Three tables across the floating island: **chess**, **caro** (5 in a row, 25 x 25 board, both ends blocked, with an online lobby for several parallel tables), **xiangqi** (Chinese chess), plus **bingo (lô tô)** at another shrine. Press Space within 3 m to sit; play bots or people over the relay (clock 10 min + 5 s per move, 5 min + 3 s for caro; a 60 s disconnect is a loss). Elo for the competitive games, one combined ranking board.

### Karaoke VIP
![Game Room with the Karaoke VIP room and the arena](img/game-room.png)

A karaoke room with a stage, 4 mics and 26 sofa seats. Pick songs from a library of about 290 songs or search YouTube (limited per day). Pitch scoring gives a "fun score"; you earn a score when you finish at least 80 % of the song. Six dance routines with background music, and a weekly "Bathroom Singer" title for the top score.

## Fitness

### Gym and personal trainers
![Gym and pool](img/gym.png)

A gym area with training stations that run quick minigames (treadmill runner, barbell stack, rowing zig-zag, squat balls, rhythm kicks), a personal trainer character, mirrors that really reflect, and body-shape options.

### Weekly boss
A shared boss that takes 4,000 hits appears every Tuesday and Friday; everyone fights it by playing a rhythm dance (about 40 plays take it down). Badges for most damage, final blow and 100+ hits.

### Swimming pool
A pool area with diving boards.

## Pets and farm

### Pet Garden
![Pet Garden](img/pet-garden.png)

A garden west of the office, 32 x 40 m with ponds, a stream and a bridge that people can swim in. Up to 20 plots, one pet per person, 5 species x 3 variants. Eggs hatch into pets (seasonal eggs too). A wallet of **Merit points (Công Đức)** earns from cleaning pet poop: solo 1 point per 4 piles for your pet, 1 per 3 for others, group cleaning pays more. Pet auras (5 tiers, one free) are sold in the Wardrobe. State lives in a Cloudflare Worker + D1, not in Convex.

### Happy Farm (Nông Trại Vui Vẻ)
![Happy Farm](img/farm.png)

Two villages of six 7 x 7 m fields next to the pet garden, one field per person (6 plots free; extras cost merit points, growing 1.8x each). Crops take 2 to 16 hours, need watering, speed up with watering and fertilizer, wither if left. Harvest on time for stars; neighbors can harvest and water for you for a reward. A village market buys and sells produce and pet manure, a Merit Tree and level-up gifts reward progress (up to level 50). A helper robot **Win** can be hired for 12 hours (120 merit points): it waters, fertilizes, catches pests and harvests ripe plots after a 15-minute delay, so friends still get the first chance to help.

## Daily life

### Daily quests
Seven tasks a day, the same for everyone (play a game, check in at the gym, help on the farm…); finishing all 7 gives 200 merit points.

### Thiên Cảnh Đài (floating shrine island)
![Thiên Cảnh Đài](img/shrine-island.png)

Reached by stone escalators: draw a daily fortune stick (one shared "family board" of today's draws), the Bodhi leaf of the day, a fortune teller (numerology and astrology, with a thank-you book), singing bowls (sound bath sessions), a lunar calendar and a wish board. The board games above live here too.

### New-area guide
When a new area opens, a one-time card offers to walk you there.

## Ranking and community

### Weekly titles, top 3, rankings, honors
Every Thursday evening the system settles weekly top-3 for the games and awards titles (for example the weekly karaoke title and a 💩 "pet-cleaning champion" badge), with merit-point rewards (+150 / +90 / +50). Each person picks at most 2 titles to wear. Elo tables for all competitive games in one place.

### Seasons
Seasonal content with its own timing: a Christmas season (14 Nov to 31 Dec) with 25 outfits, an office music set and paired outfits for couples; a Christmas office decoration (snow, tree, snowmen) and an office snowball fight with merit rewards; a Halloween season was removed afterwards, except items people already own and the bat pet Píp. Seasonal code is lazy-loaded and removable.

### Updates panel
A "What's new" panel reads a static `updates.json` with three tabs (New / Improved / Coming soon) and shows a one-time toast when there is something new.

### Admin settings page
A Settings button visible only to admins: login lock schedule by day and time, locked groups, exempt people, lock-screen text, a log of the last 20 saves, team-wide merit gifts with a notice, snowball-fight settings and the wish cards. Takes effect immediately, no redeploy.

## Performance

### Low-end machine mode
Heavy parts are lazy-loaded chunks (arena, karaoke, seasons, gym). Meshes are merged to cut draw calls; the scene is paused behind a full-screen game; hidden tabs idle; music and sound effects can be muted separately. Triangle and draw-call budgets per area are tracked (see [cost.md](cost.md)).
