// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Worker Vườn Pet + ví Công Đức, luật.
// Mọi số do Worker tính theo giờ máy chủ; máy khách chỉ gửi ý định. Mỗi request ghi tối đa MỘT db.batch; mọi UPDATE
// players / pets kèm `ver = ?` và câu chặn txn_guard: hàng bị người khác đổi giữa chừng thì cả batch quay lui, đọc lại, tính lại.
import { verifyUser, verify, sign } from './token.js';
import { HOUR, DAY, vnDay, isoWeek, addWorkHours, workHours, addDays, weekday } from './time.js';
import { SPECIES, MAX_PETS, BREEDS, SWAP_WAIT_MS, WILD_HOURS, advance, derive, simulateOffers, hasFlies, mood, xpNeed, choosePlot, cleanName, favFood, R, poopTimes, muaFrom, muaDrops } from './rules.js';
import { applyActs } from './act.js';
import { isTester } from './testers.js';
import { HW_SHOP, SHOP, SLOTS, AU_COLORS, hwOpen, xmOpen, itemOpen } from './shop.js';
import { TOP3, TOP3_CRON, top3Settle, top3Backfill, top3Last, top3GymOnly, resetTop3Cache, top3Mine, top3Keep, setCleanerSource } from './top3.js';
import { parseWeek, weekWrite } from './week.js';
import { parseVisit, visitWrite, visitPurge } from './visit.js';
import { karaSearch, karaSong, karaPlay, karaTop, karaHot, karaRecent, karaLib, karaRate, karaPurge, isKErr } from './karaoke.js';
import { EGG_SEASON, BIP, LEAVE_SHOW_MS, HATCH_MS, WARM_MS, PLAY_COOLDOWN_MS, PLAY_REDUCE_MS, eggState, viewEgg } from './egg.js';
import { BIKES, GEAR, UPGRADE_COST, UPGRADE_MAX, STAT_KEYS } from '../../src/moto/data.js';
import { statueStmts, cleanerStreak, restPay, restUntil, statuesView, resetStatueCache } from './statue.js'; // 🏆 tượng vàng ×7 + tạm gác xẻng (migration 0017)
import { questGet, questClaim, questSnap, isQErr } from './quest.js'; // 📋 nhiệm vụ hằng ngày: GET /quest, POST /quest/claim (+200 🪷 khi đủ 7/7)
import { farmReady, dungStmts, dungOn } from './farmDung.js';
import { wishList, wishPost, wishDel, wishAdminList, wishAdminDel } from './wish.js'; // 🎐 Bảng Nguyện Vọng Thiên Cảnh Đài (kv 'wish:*', không migration)
import { adminGift, adminNotice, noticeFor } from './gift.js'; // 🎁 quà 🪷 admin cho cả đội + 📣 thông báo một lần (kv 'notice', kèm GET /quest)
import { SNOW_ROUTES } from './snow.js'; // ⛄ Ném Tuyết: GET /snow/me, POST /snow/freeze (vé relay ký, +🪷), POST /admin/snow-cfg (backend 8e) // 🌾 dọn phân pet ⇒ phân pet Nông Trại (cùng batch /act)

const J = (s, d) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };
const GUARD = 'INSERT INTO txn_guard(ok) SELECT 0 WHERE changes() = 0';
class Http extends Error { constructor(status, code, extra) { super(code); this.status = status; this.code = code; this.extra = extra; } }
const fail = (status, code, extra) => { throw new Http(status, code, extra); };
const isConflict = (e) => /CHECK constraint failed: ok = 1/.test(String(e?.message || e));
// Xung đột: đọc lại, tính lại. Số lần thử giữ tổng truy vấn mỗi request ≤ 50 (hạn D1 gói Free): /act ~23 câu mỗi lần → 2 lần; nơi khác ≤ ~14 → 3 lần.
const TRIES = 3, ACT_TRIES = 2, backoff = () => new Promise((r) => setTimeout(r, 15 + Math.random() * 60));
const plotClash = (e) => /UNIQUE constraint failed: players.plot/.test(String(e?.message || e)); // hai người cùng được chọn một ô: thử lại
const rid = (n = 12) => { const a = crypto.getRandomValues(new Uint8Array(n)); return [...a].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join(''); };
const nowOf = (env) => (env.PET_AUD === 'pet-dev' && Number(env.PET_FAKE_NOW) > 0 ? Number(env.PET_FAKE_NOW) : Date.now());
const okStr = (s, a, b) => typeof s === 'string' && s.length >= a && s.length <= b;

// ---------- Đọc hàng ----------
const PLAYER_COLS = ['name', 'plot', 'plot_at', 'plot_lost', 'pet_id', 'balance', 'imported', 'streak', 'streak_best', 'streak_day', 'freeze', 'swap_after', 'seen_at', 'left_at', 'day', 'daily', 'week', 'help_week', 'clean_total'];
const PET_COLS = ['owner', 'owner_name', 'name', 'name_lc', 'renames', 'plot', 'level', 'xp', 'no', 'sach', 'vui', 'than', 'poop', 'poop_acc', 'poop_age', 'upd_at', 'care_at', 'care_day', 'status', 'board_at', 'prio_until', 'prev_owner', 'abandoned', 'offer_to', 'offer_until', 'sulk_until', 'last_stroke', 'look', 'owners_hist', 'day', 'daily', 'poops'];
const freshPlayerDaily = (aids = []) => ({ coin: 0, xpCare: 0, xpGame: 0, feedR: 0, cleanR: 0, strokeR: 0, g1: 0, g2: 0, gCoin: 0, gXp: 0, help: [], helpCoin: 0, strokeO: [], careO: [], cOwn: [0, 0], cHelp: [0, 0], race: 0, raceCoin: 0, raceAt: 0, rl: [0, 0], flushAt: 0, aids });
function playerRow(r, now) {
  if (!r) return null;
  const today = vnDay(now), week = isoWeek(today), p = { ...r, daily: J(r.daily, {}), help_week: J(r.help_week, {}) };
  if (p.day !== today) { p.daily = { ...freshPlayerDaily(p.daily.aids || []), flushAt: p.daily.flushAt || 0, playAt: p.daily.playAt || 0, ahaAt: p.daily.ahaAt || 0 }; p.day = today; } // sang ngày: bộ đếm về 0, giữ mã flush + mốc flush + mốc ghi chơi tự do (50 s)
  else p.daily = { ...freshPlayerDaily(), ...p.daily };
  if (p.week !== week) { p.help_week = {}; p.week = week; }
  return p;
}
function petRow(r, now) {
  if (!r) return null;
  const today = vnDay(now), p = { ...r, daily: J(r.daily, {}), look: J(r.look, {}), owners_hist: J(r.owners_hist, []), poops: J(r.poops, null) };
  const keep = {}; for (const k of ['drinkAt', 'grazeAt']) if (p.daily[k]) keep[k] = p.daily[k]; // mốc 🥛 / 🌿 giữ qua ngày (thanh tụt theo giờ thật, không về 0 lúc 00:00)
  p.daily = p.day === today ? { fed: 0, other: 0, vuiO: 0, helpedBy: [], helpers: [], tap: 0, snack: 0, ...p.daily } : { fed: 0, other: 0, vuiO: 0, helpedBy: [], helpers: [], tap: 0, snack: 0, ...keep }; // tap / snack: chơi tự do cả ngày, chung mọi người
  p.day = today;
  return p;
}
const getPlayer = async (db, email, now) => playerRow(await db.prepare('SELECT * FROM players WHERE email = ?').bind(email).first(), now);
const getPet = async (db, id, now) => petRow(await db.prepare('SELECT * FROM pets WHERE id = ?').bind(id).first(), now);

// ---------- Câu ghi ----------
const ser = (row, cols) => cols.map((c) => (row[c] !== null && typeof row[c] === 'object' ? JSON.stringify(row[c]) : row[c] ?? null));
function updPlayer(db, p) {
  return [db.prepare(`UPDATE players SET ${PLAYER_COLS.map((c) => `${c} = ?`).join(', ')}, ver = ver + 1 WHERE email = ? AND ver = ?`).bind(...ser(p, PLAYER_COLS), p.email, p.ver), db.prepare(GUARD)];
}
function updPet(db, p) {
  return [db.prepare(`UPDATE pets SET ${PET_COLS.map((c) => `${c} = ?`).join(', ')}, ver = ver + 1 WHERE id = ? AND ver = ?`).bind(...ser(p, PET_COLS), p.id, p.ver), db.prepare(GUARD)];
}
const delPet = (db, p) => [db.prepare('DELETE FROM pets WHERE id = ? AND ver = ?').bind(p.id, p.ver), db.prepare(GUARD)];
const ledger = (db, email, kind, amount, ref, now, note = null) => db.prepare('INSERT INTO ledger (email, kind, amount, ref, day, at, note) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(email, kind, amount, ref, vnDay(now), now, note);
const flag = (db, f, now) => db.prepare('INSERT INTO flags (email, kind, data, at) VALUES (?, ?, ?, ?)').bind(f.email, f.kind, JSON.stringify(f.data ?? null), now);
const bump = (db) => db.prepare(`UPDATE kv SET v = json_set(v, '$.garden', json_extract(v, '$.garden') + 1) WHERE k = 'ver'`);
const badge = (db, email, kind, data, now) => db.prepare('INSERT INTO badges (email, kind, data, at) VALUES (?, ?, ?, ?)').bind(email, kind, JSON.stringify(data), now);

// ---------- Phiên bản, lịch nghỉ, roster (cache trong isolate, đọc lại khi kv 'ver' đổi) ----------
let HOL = { ver: -1, map: new Map() };
async function context(db, now = Date.now()) {
  // Một câu đọc cả 'ver' và trạng thái trứng mùa (src/egg.js): không thêm truy vấn cho /garden.
  const kv = new Map((await db.prepare(`SELECT k, v FROM kv WHERE k IN ('ver', ?)`).bind(EGG_SEASON.key).all()).results.map((r) => [r.k, r.v]));
  const ver = J(kv.get('ver'), { garden: 0, holiday: 0 }), egg = J(kv.get(EGG_SEASON.key), null);
  if (HOL.ver !== ver.holiday) {
    const { results } = await db.prepare('SELECT day, "from" AS f FROM holidays').all();
    HOL = { ver: ver.holiday, map: new Map(results.map((r) => [r.day, r.f])) };
  }
  // Event Mưa phân 29/10 (rules.js MUA): từ 16:00 tới 2 ngày sau, advance() thả cục event theo hol.mua; id pet tạo trước 16:00 đọc 1 lần / isolate.
  // v trả máy khách cộng thêm số cục đã rơi: 10 lần rơi đổi v nên /garden?v= không trả same cũ (BUG-016 với phân sinh theo giờ).
  const from = muaFrom();
  if (now >= from && now < from + 2 * DAY) {
    if (!MUA_IDS) MUA_IDS = muaDrops((await db.prepare('SELECT id FROM pets WHERE created_at < ? ORDER BY id').bind(from).all()).results.map((r) => r.id));
    HOL.map.mua = MUA_IDS;
    return { ver: { ...ver, garden: ver.garden + MUA_IDS.filter((d) => d.at <= now).length }, hol: HOL.map, egg };
  }
  return { ver, hol: HOL.map, egg };
}
let MUA_IDS = null;
// Tổng 🪷 hốt phân hôm nay của ?1 (ngày VN ?3 khi nhúng trong câu sổ dọn chung; POOP_TODAY_SQL dùng ?2): trần R.poopDay.
const POOP_SUM = `SELECT SUM(amount) FROM ledger WHERE day = ?3 AND kind IN ('clean_own', 'clean_help', 'pile') AND email = ?1`;
const POOP_TODAY_SQL = `SELECT COALESCE(SUM(amount), 0) AS s FROM ledger WHERE day = ?2 AND kind IN ('clean_own', 'clean_help', 'pile') AND email = ?1`;
const SAME_SLOT_MS = 30 * 60_000;
async function roster(db) { const r = J((await db.prepare(`SELECT v FROM kv WHERE k = 'roster'`).first())?.v, null); return r ? { ...r, set: new Set(r.emails) } : null; }

// Người chơi: tạo hàng lần đầu (không cần guard: INSERT OR IGNORE).
async function ensurePlayer(db, user, now) {
  let me = await getPlayer(db, user.email, now);
  if (!me) {
    await db.prepare('INSERT OR IGNORE INTO players (email, name, seen_at, created_at) VALUES (?, ?, ?, ?)').bind(user.email, user.name, now, now).run();
    me = await getPlayer(db, user.email, now);
  }
  me.name = user.name;
  return me;
}

// Pet trên bảng + hàng chờ -> người đang giữ lượt nhận từng pet, tính tới now.
async function offers(db, now, hol, petsAll) {
  const pets = (petsAll || (await db.prepare('SELECT * FROM pets').all()).results.map((r) => petRow(r, now))).filter((p) => p.status !== 'leaving' || now < p.board_at + LEAVE_SHOW_MS); // pet chia tay: hiện LEAVE_SHOW_MS rồi coi như đã rời (cron xoá)
  const board = [];
  for (const p of pets) { if (p.plot === BIP.plot || p.status === 'leaving') continue; /* 🦇 Píp không lên bảng: bỏ bê thì về trứng ở ô 21 (settleNest) */ const d = derive(p, now, hol); if (d.board) board.push({ id: p.id, prio_until: d.prio_until, offer_to: p.offer_to, offer_until: p.offer_until }); }
  const { results: queue } = await db.prepare('SELECT email, joined_at FROM adopt_queue ORDER BY joined_at').all();
  const sim = simulateOffers(board, queue, now, hol);
  return { byPet: new Map(sim.pets.map((p) => [p.id, p])), queue: sim.queue, queue0: queue, pets };
}
// Chốt TOÀN BỘ kết quả mô phỏng hàng chờ cùng lúc (trạng thái bảng + lượt của mọi pet trên bảng + thứ tự hàng chờ), để lần
// mô phỏng sau bắt đầu từ đúng chỗ này (chốt lẻ một pet sẽ làm lệch các pet khác). skip: pet đang được ghi bằng câu khác.
function materialize(db, sim, now, hol, skip = null) {
  const out = [];
  for (const p of sim.pets) {
    const o = sim.byPet.get(p.id);
    if (!o || p.id === skip) continue;
    const d = derive(p, now, hol);
    if (p.status === 'board' && p.offer_to === (o.offer_to ?? null) && p.offer_until === (o.offer_until ?? null)) continue;
    out.push(db.prepare(`UPDATE pets SET status = 'board', board_at = ?, prio_until = ?, prev_owner = COALESCE(prev_owner, owner), offer_to = ?, offer_until = ?, ver = ver + 1 WHERE id = ? AND ver = ?`)
      .bind(d.board_at, d.prio_until, o.offer_to ?? null, o.offer_until ?? null, p.id, p.ver), db.prepare(GUARD));
  }
  const old = new Map(sim.queue0.map((q) => [q.email, q.joined_at]));
  for (const q of sim.queue) if (old.get(q.email) !== q.joined_at) out.push(db.prepare('UPDATE adopt_queue SET joined_at = ? WHERE email = ? AND joined_at = ?').bind(q.joined_at, q.email, old.get(q.email)));
  return out;
}

// Chốt trạng thái bảng (đã tính lười) vào hàng pet trước khi ghi.
function settleBoard(p, d, off) {
  if (d.board && p.status !== 'board') { p.status = 'board'; p.board_at = d.board_at; p.prio_until = d.prio_until; p.prev_owner = p.owner; }
  if (off) { p.offer_to = off.offer_to ?? null; p.offer_until = off.offer_until ?? null; }
}
const unboard = (p) => { p.status = 'ok'; p.board_at = p.prio_until = p.prev_owner = p.offer_to = p.offer_until = null; p.abandoned = 0; };

// ---------- Hiển thị ----------
// Không trả email chủ pet cho người khác: chỉ tên hiển thị (ownerName); `mine` cho client biết pet của mình, `offerHolder` ('me' | 'other') thay email người giữ lượt.
const isMine = (me, p) => !p.abandoned && me.pet_id === p.id; // 🦇 Píp cũng nằm ở players.pet_id (pet duy nhất của chủ, chủ sản phẩm đổi luật 30/10)
function viewPet(p, me, now, hol, off) {
  const a = advance(p, now, hol), d = derive(a, now, hol), r = (v) => Math.round(v * 10) / 10, own = isMine(me, a);
  return {
    id: a.id, name: a.name, species: a.species, breed: a.breed, ownerName: a.owner_name, plot: a.plot, mine: own,
    level: a.level, xp: a.xp, xpNeed: xpNeed(a.level), no: r(a.no), sach: r(a.sach), vui: r(a.vui), than: r(a.than), poop: a.poop, poopT: poopTimes(a), stroke: a.last_stroke || 0, /* ✨ Lông mượt: mốc lượt chải gần nhất, client tự tính tụt −6 / giờ */ drink: a.daily?.drinkAt || 0, graze: a.daily?.grazeAt || 0, /* 🥛 / 🌿 mốc lần cuối, client tính thanh theo R.drink / R.graze */ flies: hasFlies(a), mood: mood(a),
    leaving: a.status === 'leaving', leaveAt: a.status === 'leaving' ? a.board_at : null, // nhặt trứng Píp: pet cũ đang chia tay (client diễn ~15 s)
    k: d.k, angry: d.angry, warn: d.warn, board: a.status !== 'leaving' && d.board, fast: d.fast, boardAt: d.board_at, prioUntil: d.prio_until, open: d.open, abandoned: !!a.abandoned,
    helped: a.daily?.helpers || [],
    play: { fav: favFood(a.id, vnDay(now)), vui: Math.min(R.play.vuiMax, Math.floor(((a.daily?.tap || 0) * R.play.tapNum) / R.play.tapDen)), snack: a.daily?.snack || 0, candy: a.daily?.candy || 0 }, /* candy: túi kẹo Halloween hôm nay (≤ 2) */ /* chơi tự do hôm nay: món ưa thích, Vui đã cộng (trần 20), số snack đã tính (3) */
    offerHolder: off?.offer_to ? (off.offer_to === me.email ? 'me' : 'other') : null, offerUntil: off?.offer_until ?? null, sulkUntil: own ? a.sulk_until : null, look: a.look,
    firstCareLeft: own && d.firstDue !== null ? Math.round(workHours(now, d.firstDue, hol) * 10) / 10 : null, // giờ tính còn lại trước luật 24 giờ
    firstDue: own && d.firstDue !== null ? d.firstDue : null, // hạn chót luật 24 giờ (ms): client ghi giờ đồng hồ
    feedAt: own && d.firstDue !== null && a.no >= 99.5 ? addWorkHours(now, (a.no - 99.5) / (SPECIES[a.species]?.no ?? 2), hol) : null, // lúc No < 99,5 (cho ăn được), giờ thực: No chỉ giảm trong giờ tính
  };
}
function viewMe(me, user, items, now) {
  const d = me.daily;
  return {
    email: me.email, name: me.name, member: user.member, admin: user.admin, plot: me.plot, plotLost: !!me.plot_lost, petId: me.pet_id, balance: me.balance,
    streak: me.streak, streakBest: me.streak_best, streakDay: me.streak_day, freeze: me.freeze, swapAfter: me.swap_after, imported: !!me.imported,
    left: { feed: d.feedR ? 0 : 1, clean: R.clean.max - d.cleanR, stroke: R.stroke.max - d.strokeR, strokeOther: R.strokeOther.max - d.strokeO.length, help: R.help.owners - d.help.length, coin: R.coinDay - d.coin },
    items, // [{ item, qty, slot }]: món hw đội đầu có slot 'head'
    hwShop: hwOpen(now), // cửa hàng Halloween đang mở (giá / món ở client từ shop.js; QA: cờ thay bảng cho nhẹ trả lời same)
    xmShop: xmOpen(now), // cửa hàng Noel (20 bộ trang phục 'xm-…') đang mở
  };
}
// Số suất còn lại bộ Noel giới hạn + bản số của mình (kv 'xm-ban:<item>:<n>' = email). Cache 30 s trong isolate (huỷ khi có người mua qua isolate này).
let stockCache = null;
const xmStock = async (db, now) => {
  if (stockCache && now - stockCache.at < 30_000) return stockCache.v;
  const { results } = await db.prepare("SELECT item, COUNT(*) AS c FROM items WHERE item LIKE 'xm-%' AND qty > 0 GROUP BY item").all();
  const sold = new Map(results.map((r) => [r.item, r.c])), v = {};
  for (const [id, x] of Object.entries(SHOP)) if (x.cap) v[id] = Math.max(0, x.cap - (sold.get(id) || 0));
  stockCache = { at: now, v }; return v;
};
const xmBan = async (db, email, its) => {
  if (!its.some((x) => x.qty > 0 && SHOP[x.item]?.cap)) return {};
  const { results } = await db.prepare("SELECT k FROM kv WHERE k >= 'xm-ban:' AND k < 'xm-ban;' AND v = ?").bind(email).all();
  return Object.fromEntries(results.map((r) => r.k.split(':')).filter(([, id]) => SHOP[id]?.cap).map(([, id, no]) => [id, Number(no)]));
};
const items = async (db, email) => (await db.prepare('SELECT item, qty, slot FROM items WHERE email = ?').bind(email).all()).results;

// ---------- Endpoint ----------
// 🏆 Mục 21: danh sách tượng (chỉ đọc, cache 60 s) + hạn tạm gác / +200 🪷 hôm nay của chính mình (trả bù ngày chưa mở). Lỗi (chưa có bảng 0017…): bỏ, vườn vẫn chạy.
async function statueView(env, me, now) {
  try {
    const statues = await statuesView(env, now), r = await restPay(env.DB, me.email, now);
    if (r.paid) me.balance += r.paid; // ví thật đã cộng bằng SQL cùng batch với dòng sổ
    return { statues, ban: r.ban, restPaid: r.restPaid };
  } catch (e) { console.error('[statue] /garden', String(e?.message || e)); return { statues: [], ban: null, restPaid: null }; }
}
async function garden(req, env, user, now) {
  const db = env.DB, url = new URL(req.url), { ver, hol, egg: egg0 } = await context(db, now);
  const me = await ensurePlayer(db, user, now);
  let egg = await settleHatch(db, egg0, now); // trứng đủ 10 phút: tạo pet Píp ô 21 (một batch, một lần)
  if (egg !== egg0) ver.garden++;
 // Lần vào gần nhất: ghi tối đa 1 lần / ngày; xoá cờ "ô đã nhường" sau khi đã báo.
  if (vnDay(me.seen_at) !== vnDay(now) || me.plot_lost) await db.prepare('UPDATE players SET seen_at = ?, plot_lost = 0, ver = ver + 1 WHERE email = ?').bind(now, me.email).run();
 // Roster mới hơn: lưu, người rời team đánh dấu left_at, pet của họ lên bảng ngay không có ưu tiên.
  const rh = req.headers.get('X-Pet-Roster');
  let ros = await roster(db);
  if (rh) {
    const r = await verify('r1.', rh, [env.PET_HMAC, env.PET_HMAC_OLD], Math.floor(now / 1000));
    if (r && r.aud === env.PET_AUD && Array.isArray(r.emails) && Number.isInteger(r.iat) && (!ros || r.iat > ros.iat)) {
      const emails = [...new Set(r.emails.filter((e) => typeof e === 'string').map((e) => e.toLowerCase()))].sort();
      if (ros && ros.emails.join(',') === emails.join(',')) { /* P2: danh sách y hệt (chỉ iat mới mỗi lần tải trang): không ghi, không bump */ }
      else if (await applyRoster(db, emails, r.iat, now, hol)) ros = { emails, iat: r.iat, set: new Set(emails) };
    }
  }
  const its = await items(db, me.email);
  const xmx = xmOpen(now) ? { stock: await xmStock(db, now) } : {}; // Noel giới hạn: số suất còn (khi mở bán, cache 30 s). Bản số (`ban`) chỉ ở bản đầy đủ, KHÔNG ở nhánh same (không bao giờ đổi, tránh quét kv mỗi 15 s)
  const lao = { cleaners: await cleaners(db, 'today', me, now), titles: await allTitles(db, now), ...(await statueView(env, me, now)) }; // bảng Lao công hôm nay + danh hiệu Chiến thần dọn phân hôm qua (cache 60 s / theo ngày) + titles.games (top 1 tuần)
 // BUG-016: phân sinh lười theo giờ không bump ver.garden, nên tab mở lâu được `same` mãi và không thấy cục mới. v trả máy khách cộng mốc 30 phút
  // (cả hai đều tăng dần nên tổng cũng tăng): mỗi tab lấy bản đầy đủ tối đa 1 lần / 30 phút khi không ai ghi, không thêm câu ghi D1.
  const gv = ver.garden + Math.floor(now / SAME_SLOT_MS);
  if (url.searchParams.get('v') === String(gv)) return { same: true, now, v: gv, me: { ...viewMe(me, user, its, now), ...xmx }, egg: viewEgg(egg, me, now, hol), ...lao };
  const off = await offers(db, now, hol);
  const bipId = egg?.pet;
  egg = await settleNest(db, egg, off, now, hol); // Píp bị bỏ bê (lẽ ra lên bảng): rời vườn, ô 21 thành trứng 'nest'
  if (egg?.state === 'nest' && bipId && me.pet_id === bipId) me.pet_id = null; // hàng players đã gỡ trong cùng batch
  const pos = [...off.queue].sort((a, b) => a.joined_at - b.joined_at).findIndex((x) => x.email === me.email);
  const myOffer = [...off.byPet.values()].find((p) => p.offer_to === me.email);
  return {
    now, v: gv, me: { ...viewMe(me, user, its, now), ...xmx, ban: await xmBan(db, me.email, its) }, pets: off.pets.map((p) => viewPet(p, me, now, hol, off.byPet.get(p.id))),
    queue: { pos: pos < 0 ? null : pos + 1, size: off.queue.length, offer: myOffer ? { pet: myOffer.id, until: myOffer.offer_until } : null },
    rosterVer: ros ? await sha(ros.emails.join(',')) : null, ...lao, caredToday: off.pets.filter((p) => p.plot !== BIP.plot && p.care_day === vnDay(now)).length,
    egg: viewEgg(egg, me, now, hol),
  };
}

// ---------- 🥚 Trứng mùa → 🦇 Píp (src/egg.js) ----------
// kv `egg:hw2026` = { n (đếm phiên bản, so khớp khi ghi), state: incubating | hatched | nest, by (email), byName, claimAt, hatchAt, pet, had: [email] }.
// Mọi câu ghi kv kèm `json_extract(v, '$.n') = n cũ` + guard: hai request cùng đổi thì một bên lùi cả batch.
const eggPut = (db, raw, next) => [db.prepare(`UPDATE kv SET v = ? WHERE k = ? AND json_extract(v, '$.n') = ?`).bind(JSON.stringify(next), EGG_SEASON.key, raw.n), db.prepare(GUARD)];
const eggRead = async (db) => J((await db.prepare('SELECT v FROM kv WHERE k = ?').bind(EGG_SEASON.key).first())?.v, null);
// Nở (tính lười ở GET /garden, POST /egg/claim): pet species 'bat' breed 'bip' ô 21, chủ = người nhặt, chỉ số như pet mới, mốc giờ = hatchAt
// (luật 24 giờ / bỏ bê tính từ lúc nở). id = raw.pet cấp sẵn lúc nhặt (players.pet_id đã trỏ tới). Ghi: INSERT pets + UPDATE kv + bump = 3 dòng (+ chỉ mục).
async function settleHatch(db, raw, now) {
  if (raw?.state !== 'incubating' || now < raw.hatchAt) return raw;
  const taken = new Set((await db.prepare("SELECT name_lc FROM pets WHERE name_lc LIKE 'píp%'").all()).results.map((r) => r.name_lc));
  let name = BIP.name;
  for (let i = 2; taken.has(name.toLowerCase()) && i < 99; i++) name = `${BIP.name} ${i}`;
  const [id, ins] = newPet(db, { email: raw.by, name: raw.byName }, BIP.species, BIP.breed, name, BIP.plot, raw.hatchAt, raw.pet); // id cấp lúc nhặt = players.pet_id của chủ
  const next = { ...raw, n: raw.n + 1, state: 'hatched', pet: id };
  try { await db.batch([ins, ...eggPut(db, raw, next), bump(db)]); return next; } catch (e) {
    if (isConflict(e) || /UNIQUE constraint failed/.test(String(e?.message))) return eggRead(db); // request khác vừa cho nở
    throw e;
  }
}
// Píp lẽ ra lên bảng Đợi chủ (luật 24 giờ từ lúc nở / bỏ bê 5 ngày làm việc) thì THAY VÀO ĐÓ rời vườn và ô 21 thành trứng 'nest' (người chưa từng có Píp mùa này nhận).
// Ghi: DELETE pets + UPDATE players.pet_id = NULL + UPDATE kv + bump = 4 dòng. off.pets bỏ Píp để view không còn pet này.
async function settleNest(db, raw, off, now, hol) {
  if (raw?.state !== 'hatched') return raw;
  const i = off.pets.findIndex((p) => p.id === raw.pet);
  const bip = i >= 0 ? off.pets[i] : null;
  if (bip && !derive(bip, now, hol).board) return raw;
  const next = { ...raw, n: raw.n + 1, state: 'nest', by: null, byName: null, pet: null, claimAt: null, hatchAt: null, warm: [], warmN: 0, lastPlayAt: null, plays: 0, lostAt: now };
  try {
    await db.batch([...(bip ? delPet(db, bip) : []), db.prepare('UPDATE players SET pet_id = NULL, ver = ver + 1 WHERE pet_id = ?').bind(raw.pet), ...eggPut(db, raw, next), bump(db)]);
    if (bip) off.pets.splice(i, 1);
    return next;
  } catch (e) { if (isConflict(e)) return raw; throw e; } // có người vừa ghi (vd vừa cho Píp ăn): lần mở vườn sau xét lại
}
// POST /egg/claim { aid, replace?, x?, z? }: nhặt trứng (wild: ngoài bản đồ; nest: ở hang ô 21). Người đầu thắng: wild = INSERT kv (khoá chính, chỉ một
// INSERT thành công), nest = UPDATE kv khớp n + guard. Không tốn 🪷. x, z chỉ kiểm kiểu: Worker không có bản đồ nên KHÔNG kiểm khoảng cách (game vui).
// chủ sản phẩm đổi luật 30/10: Píp là pet DUY NHẤT của chủ. Nhặt xong trứng nằm ở ô 21 (incubating), players.pet_id = id Píp cấp sẵn (pet chưa có hàng tới lúc nở)
// ô thường của người nhặt trống ngay (plot = NULL), rời hàng chờ. Đang có pet thì bắt buộc replace: true (thiếu → 409 co-pet { pet: tên }): pet cũ chia tay
// status 'leaving', board_at = mốc rời (= now), vẫn trả trong /garden LEAVE_SHOW_MS với cờ leaving để mọi máy diễn, không chiếm ô / trần 20
// KHÔNG lên bảng (kể cả khi đang trên bảng); huy hiệu 'raised' như đổi pet, swap_after = now + 7 ngày; kho đồ / ví / đồ đội giữ; cron xoá hàng sau đó.
// ledger kind 'egg' amount 0 ref 'egg:hw2026:<email>' (UNIQUE kind, ref): chặn nhặt 2 lần / mùa ở mức DB. Tất cả cùng một batch.
async function eggClaim(body, env, user, now) {
  const db = env.DB;
  if (!user.member) fail(403, 'member');
  if (isTester(user.email)) fail(409, 'test'); // tài khoản test không nhặt trứng thật (chỉ một quả)
  if (!okStr(body?.aid, 8, 64)) fail(400, 'bad');
  for (const k of ['x', 'z']) if (body[k] !== undefined && !Number.isFinite(body[k])) fail(400, 'bad');
  for (let attempt = 0; attempt < TRIES; attempt++) {
    if (attempt) await backoff();
    const { hol, egg: raw0 } = await context(db, now);
    const me = await ensurePlayer(db, user, now);
    const raw = await settleHatch(db, raw0, now), state = eggState(raw, now, hol);
    if ((state === 'incubating' || state === 'hatched') && raw.by === me.email) return { now, dup: true, egg: viewEgg(raw, me, now, hol) }; // gửi lại sau lỗi mạng
    if (state === 'off' || state === 'gone') fail(409, 'het-mua');
    if (state === 'soon') fail(409, 'chua');
    if (state === 'incubating' || state === 'hatched') fail(409, 'het', { by: raw.byName });
    if (raw?.had?.includes(me.email)) fail(409, 'da-co'); // mỗi người tối đa 1 Píp / mùa
    const old = me.pet_id ? await getPet(db, me.pet_id, now) : null;
    if (old && !body.replace) fail(409, 'co-pet', { pet: old.name });
    const id = rid(), next = { n: (raw?.n || 0) + 1, state: 'incubating', by: me.email, byName: me.name, claimAt: now, hatchAt: now + HATCH_MS, warm: [], warmN: 0, pet: id, had: [...(raw?.had || []), me.email].slice(-200) };
    const stmts = state === 'wild' ? [db.prepare('INSERT INTO kv (k, v) VALUES (?, ?)').bind(EGG_SEASON.key, JSON.stringify(next))] : [db.prepare(`UPDATE kv SET v = ? WHERE k = ? AND json_extract(v, '$.n') = ? AND json_extract(v, '$.state') = 'nest'`).bind(JSON.stringify(next), EGG_SEASON.key, raw.n), db.prepare(GUARD)];
    let farewell = null;
    if (old) {
      Object.assign(old, { status: 'leaving', board_at: now, prio_until: null, prev_owner: null, offer_to: null, offer_until: null });
      stmts.push(...updPet(db, old), badge(db, me.email, 'raised', { name: old.name, species: old.species, breed: old.breed, level: old.level }, now));
      farewell = { petId: old.id, name: old.name, species: old.species, breed: old.breed, plot: old.plot, leaveAt: now };
      me.swap_after = Math.max(me.swap_after || 0, now + SWAP_WAIT_MS);
    }
    me.pet_id = id; me.plot = null; me.plot_at = null;
    stmts.push(ledger(db, me.email, 'egg', 0, `${EGG_SEASON.key}:${me.email}`, now, 'Nhặt trứng Píp'));
    stmts.push(...updPlayer(db, me), db.prepare('DELETE FROM adopt_queue WHERE email = ?').bind(me.email), bump(db));
    try { await db.batch(stmts); return { now, ok: true, egg: viewEgg(next, me, now, hol), farewell }; } catch (e) {
      if (/UNIQUE constraint failed: ledger/.test(String(e?.message))) fail(409, 'da-co');
      const lost = isConflict(e) || /UNIQUE constraint failed: kv/.test(String(e?.message));
      if (lost && attempt < TRIES - 1) continue; // đọc lại: người kia đã nhặt → 409 het kèm tên
      if (lost) fail(409, 'busy');
      throw e;
    }
  }
}
// POST /egg/warm { aid }: mọi người đăng nhập (kể cả chủ) sưởi trứng đang ấp, nở sớm WARM_MS; mỗi người 1 lần / ngày VN cho quả trứng này.
// Một batch: ledger kind 'egg_warm' amount 0 ref 'egg:hw2026:<ngày VN>:<email>' (UNIQUE: chặn lặp, gửi lại → 409 da-suoi) + UPDATE kv khớp n + guard + bump.
// hatchAt không xuống dưới now (chạm thì nở ở lần đọc kế). kv giữ 60 lượt gần nhất { e, name, day } + warmN tổng (view trả tên, không email).
async function eggWarm(body, env, user, now) {
  const db = env.DB;
  if (!okStr(body?.aid, 8, 64)) fail(400, 'bad');
  for (let attempt = 0; attempt < TRIES; attempt++) {
    if (attempt) await backoff();
    const { hol, egg: raw0 } = await context(db, now);
    const raw = await settleHatch(db, raw0, now), today = vnDay(now), email = user.email.toLowerCase();
    if (eggState(raw, now, hol) !== 'incubating') fail(409, 'khong-ap');
    if ((raw.warm || []).some((x) => x.e === email && x.day === today)) fail(409, 'da-suoi');
    const next = { ...raw, n: raw.n + 1, hatchAt: Math.max(now, raw.hatchAt - WARM_MS), warm: [...(raw.warm || []), { e: email, name: user.name, day: today }].slice(-60), warmN: (raw.warmN || 0) + 1 };
    try {
      await db.batch([ledger(db, email, 'egg_warm', 0, `${EGG_SEASON.key}:${today}:${email}`, now, 'Sưởi trứng Píp'), ...eggPut(db, raw, next), bump(db)]);
      return { now, ok: true, egg: viewEgg(next, { email }, now, hol) };
    } catch (e) {
      if (/UNIQUE constraint failed: ledger/.test(String(e?.message))) fail(409, 'da-suoi');
      if (isConflict(e) && attempt < TRIES - 1) continue; // người khác vừa hỗ trợ / nhặt: đọc lại
      if (isConflict(e)) fail(409, 'busy');
      throw e;
    }
  }
}
// POST /egg/play { aid }: chỉ CHỦ trứng đang ấp chơi với trứng, hatchAt −PLAY_REDUCE_MS (không dưới now → nở ở lần đọc kế)
// cách lần trước ≥ PLAY_COOLDOWN_MS (409 cho + next). lastPlayAt lưu trong kv egg. Ghi: UPDATE kv khớp n + guard (không ledger, không bump:
// /garden trả egg cả khi same); cooldown 1 giờ nên ≤ 24 lần ghi / ngày.
async function eggPlay(body, env, user, now) {
  const db = env.DB;
  if (!okStr(body?.aid, 8, 64)) fail(400, 'bad');
  for (let attempt = 0; attempt < TRIES; attempt++) {
    if (attempt) await backoff();
    const { hol, egg: raw0 } = await context(db, now);
    const raw = await settleHatch(db, raw0, now), email = user.email.toLowerCase();
    if (eggState(raw, now, hol) !== 'incubating') fail(409, 'khong-ap');
    if (raw.by !== email) fail(403, 'not-mine');
    const next0 = (raw.lastPlayAt || 0) + PLAY_COOLDOWN_MS;
    if (now < next0) fail(409, 'cho', { next: next0 });
    const next = { ...raw, n: raw.n + 1, hatchAt: Math.max(now, raw.hatchAt - PLAY_REDUCE_MS), lastPlayAt: now, plays: (raw.plays || 0) + 1 };
    try { await db.batch(eggPut(db, raw, next)); return { now, ok: true, egg: viewEgg(next, { email }, now, hol) }; } catch (e) {
      if (isConflict(e) && attempt < TRIES - 1) continue; // có người vừa sưởi: đọc lại
      if (isConflict(e)) fail(409, 'busy');
      throw e;
    }
  }
}
async function sha(s) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16); }

async function applyRoster(db, emails, iat, now, hol) {
  const set = new Set(emails), stmts = [db.prepare(`INSERT INTO kv (k, v) VALUES ('roster', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`).bind(JSON.stringify({ emails, iat }))];
  const { results } = await db.prepare('SELECT * FROM players').all();
  for (const r of results) {
    const gone = !set.has(r.email);
    if (gone && !r.left_at) stmts.push(db.prepare('UPDATE players SET left_at = ?, ver = ver + 1 WHERE email = ?').bind(now, r.email));
    if (!gone && r.left_at) stmts.push(db.prepare('UPDATE players SET left_at = NULL, ver = ver + 1 WHERE email = ?').bind(r.email));
  }
  const pets = (await db.prepare('SELECT * FROM pets').all()).results.map((r) => petRow(r, now));
  for (const p of pets) if (!set.has(p.owner) && p.status === 'ok' && p.plot !== BIP.plot) { // Píp: không lên bảng (bỏ bê thì về trứng) // lên bảng ngay, không có hạn ưu tiên
    Object.assign(p, advance(p, now, hol)); p.status = 'board'; p.board_at = now; p.prio_until = now; p.prev_owner = p.owner;
    stmts.push(...updPet(db, p));
  }
  stmts.push(bump(db));
  try { await db.batch(stmts); return true; } catch (e) { if (!isConflict(e)) throw e; return false; } // xung đột: lần mở vườn sau làm lại
}

// POST /act: một flush hành động chăm sóc trên một pet.
async function act(body, env, user, now) {
  const db = env.DB;
  if (!okStr(body?.aid, 8, 64) || !Array.isArray(body.acts) || !body.acts.length || body.acts.length > 20) fail(400, 'bad');
  if (!body.acts.every((a) => a && typeof a === 'object')) fail(400, 'bad');
  const petId = body.acts[0].pet;
  let prev = 0;
  for (const a of body.acts) {
    if (a?.pet !== petId || !okStr(a.t, 1, 10) || !Number.isInteger(a.dt) || a.dt < prev || a.dt > 120_000) fail(400, 'bad');
    prev = a.dt;
  }
  if (body.acts.some((a) => a.t === 'clean' || a.t === 'pile') && (await restUntil(db, user.email, now).catch(() => 0))) { // 🏆: đang tạm gác xẻng thì không nhận dọn (kể cả dọn chung)
    body.acts = body.acts.filter((a) => a.t !== 'clean' && a.t !== 'pile');
    if (!body.acts.length) fail(403, 'rest');
  }
  for (let attempt = 0; attempt < ACT_TRIES; attempt++) {
    if (attempt) await backoff();
    const { hol } = await context(db, now);
    const me = await ensurePlayer(db, user, now);
    if (me.daily.aids.includes(body.aid)) return { dup: true, now };
    let target = await getPet(db, petId, now);
    if (!target || target.status === 'leaving') fail(404, 'pet');
    target = { ...advance(target, now, hol), daily: target.daily };
    if (target.plot === BIP.plot && derive(target, now, hol).board) fail(409, 'bip-gone'); // Píp bị bỏ bê: lần mở vườn kế chuyển về trứng (settleNest)
    let own = me.pet_id && me.pet_id !== petId ? await getPet(db, me.pet_id, now) : null;
    if (own) own = { ...advance(own, now, hol), daily: own.daily };
    const owner = target.owner === me.email ? me : await getPlayer(db, target.owner, now);
    if (!owner) fail(500, 'owner');
 // Bảng: chủ cũ lấy lại bằng một lần cho ăn trong hạn ưu tiên, hoặc sau hạn khi không ai đang giữ lượt.
    const d = derive(target, now, hol);
    let off = null, queued = 0;
    if (d.board && d.open) { const sim = await offers(db, now, hol); off = sim.byPet.get(target.id); queued = sim.queue.length; }
    settleBoard(target, d); // lượt hàng chờ chỉ chốt cùng cả mô phỏng (materialize), không chốt lẻ một pet
 // Chủ cũ lấy lại bằng cho ăn: trong hạn ưu tiên; sau hạn chỉ khi hàng chờ trống.
    const canReclaim = d.board && !target.abandoned && (!d.open || (!off?.offer_to && !queued));
    const snap = (row, cols) => JSON.stringify(ser(row, cols)), ownerS = owner !== me && snap(owner, PLAYER_COLS), ownS = own && snap(own, PET_COLS);
 // trần hốt phân 150 🪷 / người / ngày: chỉ lô có 'clean' mới đọc tổng sổ hôm nay (1 câu, chỉ mục ledger_day_kind).
    const poopToday = body.acts.some((a) => a?.t === 'clean') ? ((await db.prepare(POOP_TODAY_SQL).bind(me.email, vnDay(now)).first())?.s || 0) : 0;
    const res = applyActs({ me, owner, target, own, acts: body.acts, now, hol, onBoard: d.board, canReclaim, poopToday });
    if (res.cleaned) me.clean_total = (me.clean_total || 0) + res.cleaned;
    if (res.pileShares?.[me.email]) me.clean_total = (me.clean_total || 0) + res.pileShares[me.email]; // dọn chung: điểm Lao công của mình ghi cùng updPlayer
 // P1: không hành động nào được nhận (rate, full, help…) thì không ghi gì (spam /act từng ghi đủ batch + bump mọi lần).
    if (!res.results.some((r) => r.ok)) return { now, results: res.results, streak: null, gifts: [], pet: viewPet(target, me, now, hol, off), own: own && viewPet(own, me, now, hol), me: viewMe(me, user, await items(db, me.email), now) };
    if (res.reclaimed) unboard(target);
    me.daily.aids = [...me.daily.aids, body.aid].slice(-20);
    for (const g of res.gifts) me.balance += g.amount; // quà lên cấp: ngoài trần chăm 200
    const stmts = [...updPlayer(db, me)];
    if (owner !== me && snap(owner, PLAYER_COLS) !== ownerS) stmts.push(...updPlayer(db, owner)); // chỉ ghi hàng chủ / pet của mình khi thật sự đổi (chơi tự do pet người khác: 2 hàng thay vì 4)
    stmts.push(...updPet(db, target));
    if (own && snap(own, PET_COLS) !== ownS) stmts.push(...updPet(db, own));
    if (res.cleaned) { // bảng Lao công: một dòng đếm theo ngày + tổng ở hàng người chơi (me.clean_total đã cộng, ghi cùng updPlayer)
      stmts.push(db.prepare('INSERT INTO clean_stats (day, email, n, at) VALUES (?, ?, ?, ?) ON CONFLICT(day, email) DO UPDATE SET n = n + excluded.n, at = excluded.at').bind(vnDay(now), me.email, res.cleaned, now)); // at: hoà thì ai đạt trước thắng (0005)
      cleanCache.clear();
    }
 // Công Đức dọn lẻ: mỗi kind một dòng khi > 0, cùng batch; ví đã cộng ở me.balance (updPlayer). Đếm dư ở act.js (me.daily.cOwn / cHelp).
    // Đặt TRƯỚC câu sổ dọn chung để trần hốt phân 150 (SQL bên dưới) thấy cả phần dọn lẻ của chính lô này.
    if (res.cleanCoins.own) stmts.push(ledger(db, me.email, 'clean_own', res.cleanCoins.own, `${body.aid}:${me.email}`, now, 'Dọn phân pet mình'));
    if (res.cleanCoins.help) stmts.push(ledger(db, me.email, 'clean_help', res.cleanCoins.help, `${body.aid}:${me.email}`, now, 'Dọn phân giúp'));
    if (res.pileShares) { // dọn chung xong: điểm bảng Lao công từng người (không 🪷, không ledger; vận hành chốt). Người khác: cộng clean_total + bump ver (lượt ghi cũ của họ thử lại).
      for (const [email, pts] of Object.entries(res.pileShares)) {
        if (!pts) continue;
        stmts.push(db.prepare('INSERT INTO clean_stats (day, email, n, at) VALUES (?, ?, ?, ?) ON CONFLICT(day, email) DO UPDATE SET n = n + excluded.n, at = excluded.at').bind(vnDay(now), email, pts, now));
        if (email !== me.email) stmts.push(db.prepare('UPDATE players SET clean_total = clean_total + ?, ver = ver + 1 WHERE email = ?').bind(pts, email));
      }
 // Công Đức dọn chung (bảo mật: ledger kind 'pile' UNIQUE (kind, ref) theo đống + email, cùng batch).: không trần
      // (bỏ trần 30 / người / ngày, không vào trần 300). Ghi sổ trước, rồi cộng ví đúng bằng dòng sổ vừa ghi (at = now); trùng ref thì không ghi, không cộng.
      for (const [email, c] of Object.entries(res.pileCoins || {})) {
        if (!c) continue;
        const ref = `${res.pileRef}:${email}`, day = vnDay(now);
 // kẹp trần hốt phân R.poopDay / người / ngày bằng SQL theo tổng sổ hôm nay của TỪNG người (clean_own + clean_help + pile), cùng lần ghi; hết trần ⇒ không dòng, không cộng.
        stmts.push(db.prepare(`INSERT OR IGNORE INTO ledger (email, kind, amount, ref, day, at, note) SELECT ?1, 'pile', g, ?2, ?3, ?4, 'Dọn chung' FROM (SELECT MIN(?5, ?6 - COALESCE((${POOP_SUM}), 0)) AS g) WHERE g > 0`).bind(email, ref, day, now, c, R.poopDay));
        stmts.push(db.prepare(`UPDATE players SET balance = balance + (SELECT amount FROM ledger WHERE kind = 'pile' AND ref = ?1 AND at = ?2), ver = ver + 1 WHERE email = ?3 AND EXISTS (SELECT 1 FROM ledger WHERE kind = 'pile' AND ref = ?1 AND at = ?2)`).bind(ref, now, email));
      }
      cleanCache.clear();
    }
    { const cuc = (res.cleaned || 0) + (res.pileShares?.[me.email] || 0); // 🌾 Nông Trại: 1 cục dọn = 1 phân pet, ≤ 10 cục / ngày; +2 câu cùng batch; chỉ khi env FARM_DUNG = '1' (wrangler vars) và bảng farm_* đã có
      if (cuc > 0 && dungOn(env, now) && (await farmReady(db, now))) stmts.push(...dungStmts(db, me.email, cuc, vnDay(now))); }
    for (const [email, n] of res.coins) if (n) stmts.push(ledger(db, email, 'pet', n, `${body.aid}:${email}`, now));
    for (const g of res.gifts) stmts.push(ledger(db, g.email, 'level', g.amount, `${g.petId}:${g.level}`, now));
    if (res.flags.length) stmts.push(flag(db, { email: me.email, kind: 'flush', data: res.flags.slice(0, 20) }, now)); // cờ của cả flush gộp một dòng
    stmts.push(bump(db));
    try {
      await db.batch(stmts);
    } catch (e) {
      if (isConflict(e) && attempt < ACT_TRIES - 1) continue;
      if (isConflict(e)) fail(409, 'busy');
      throw e;
    }
    if (res.pileCoins) { // Công Đức dọn chung của mình (không trần từ 10/11): đọc lại dòng sổ vừa ghi, cộng vào bản me trả về (ví thật đã cộng bằng SQL)
      const got = (await db.prepare("SELECT amount FROM ledger WHERE kind = 'pile' AND ref = ? AND at = ?").bind(`${res.pileRef}:${me.email}`, now).first())?.amount || 0;
      const r = res.results.find((x) => x.cleared); if (r) r.coin = got; me.balance += got;
    }
    return { now, results: res.results, streak: res.streak, gifts: res.gifts, pet: viewPet(target, me, now, hol, off), own: own && viewPet(own, me, now, hol), me: viewMe(me, user, await items(db, me.email), now) };
  }
}

// Người cần ô: giữ ô đang có, không thì ô trống nhỏ nhất, không thì thu hồi ô của người không có pet.
async function plotFor(db, me, now, stmts) {
  if (me.plot) return me.plot;
  const ros = await roster(db);
  const { results } = await db.prepare('SELECT * FROM players WHERE plot IS NOT NULL').all();
  const petPlots = new Set((await db.prepare("SELECT plot FROM pets WHERE status <> 'leaving'").all()).results.map((r) => r.plot)); // ô của pet đang chia tay coi như trống
  const pick = choosePlot(results, me.email, now, ros?.set, petPlots);
  if (!pick) fail(409, 'full'); // vườn coi như đầy: vào hàng chờ
  if (pick.take) {
    const t = results.find((x) => x.email === pick.take);
    stmts.push(db.prepare('UPDATE players SET plot = NULL, plot_at = NULL, plot_lost = 1, ver = ver + 1 WHERE email = ? AND ver = ?').bind(t.email, t.ver), db.prepare(GUARD));
  }
  me.plot = pick.plot; me.plot_at = now;
  return pick.plot;
}

// Câu INSERT một pet mới cấp 1 (nhận nuôi lần đầu, đổi pet). Maine Coon có sẵn hoa đỏ cài đầu.
function newPet(db, me, species, breed, name, plot, now, id0) {
  const id = id0 || rid(), look = { fur: 'default', wear: breed === 'mainecoon' ? { head: 'hoa-do' } : {} };
  return [id, db.prepare(`INSERT INTO pets (id, owner, owner_name, species, breed, name, name_lc, plot, no, sach, vui, than, upd_at, care_at, care_day, look, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 100, 100, 100, 0, ?, ?, ?, ?, ?)`).bind(id, me.email, me.name, species, breed, name, name.toLowerCase(), plot, now, now, vnDay(now), JSON.stringify(look), now)];
}
const petInput = (body) => { // 5 loài × 3 kiểu (rules.BREEDS)
  if (typeof body?.species !== 'string' || !Object.hasOwn(BREEDS, body.species) || !BREEDS[body.species].includes(body.breed)) fail(400, 'bad');
  const name = cleanName(body.name);
  if (!name) fail(400, 'name');
  return { species: body.species, breed: body.breed, name };
};

async function adopt(body, env, user, now) {
  const db = env.DB;
  if (!user.member) fail(403, 'member');
  if (!okStr(body?.aid, 8, 64)) fail(400, 'bad');
  const { species, breed, name } = petInput(body);
  for (let attempt = 0; attempt < TRIES; attempt++) {
    if (attempt) await backoff();
    const me = await ensurePlayer(db, user, now);
    if (me.pet_id) fail(409, 'has-pet');
    const { n } = await db.prepare(`SELECT count(*) AS n FROM pets WHERE plot <> ${BIP.plot} AND status <> 'leaving'`).first(); // Píp ô 21 và pet đang chia tay ngoài trần 20
    if (n >= MAX_PETS) fail(409, 'full');
    const stmts = [];
    const plot = await plotFor(db, me, now, stmts);
    const [id, ins] = newPet(db, me, species, breed, name, plot, now);
    stmts.push(ins);
    stmts.push(db.prepare(`INSERT INTO txn_guard(ok) SELECT 0 WHERE (SELECT count(*) FROM pets WHERE plot <> ${BIP.plot} AND status <> 'leaving') > ${MAX_PETS}`)); // trần 20 pet
    me.pet_id = id;
    stmts.push(...updPlayer(db, me), db.prepare('DELETE FROM adopt_queue WHERE email = ?').bind(me.email), bump(db));
    try { await db.batch(stmts); return { now, petId: id, plot }; } catch (e) {
      if (/UNIQUE constraint failed: pets.name_lc/.test(String(e?.message))) fail(409, 'name-taken');
      if ((isConflict(e) || plotClash(e)) && attempt < TRIES - 1) continue;
      if (isConflict(e) || plotClash(e)) fail(409, 'busy');
      throw e;
    }
  }
}

// Nhận pet trên bảng. Chủ cũ lấy lại bằng cho ăn ở /act.
async function adoptBoard(body, env, user, now) {
  const db = env.DB;
  if (!user.member) fail(403, 'member');
  if (!okStr(body?.aid, 8, 64) || !okStr(body.pet, 4, 40)) fail(400, 'bad');
  for (let attempt = 0; attempt < TRIES; attempt++) {
    if (attempt) await backoff();
    const { hol } = await context(db, now);
    const me = await ensurePlayer(db, user, now);
    if (me.pet_id) fail(409, 'has-pet');
    if (me.swap_after > now) fail(409, 'wait');
    let p = await getPet(db, body.pet, now);
    if (!p) fail(404, 'pet');
    if (p.plot === BIP.plot || p.status === 'leaving') fail(409, 'not-board'); // Píp không lên bảng; pet chia tay không nhận được
    const d = derive(p, now, hol);
    if (!d.board) fail(409, 'not-board');
    if (!d.open) fail(409, 'prio');
    if (p.owner === me.email) fail(409, 'own'); // chủ cũ lấy lại bằng cho ăn; đã từ bỏ thì không nhận lại
    const sim = await offers(db, now, hol), off = sim.byPet.get(p.id);
    if (off?.offer_to && off.offer_to !== me.email) fail(409, 'offer');
    const old = await getPlayer(db, p.owner, now);
    const stmts = [];
    const plot = await plotFor(db, me, now, stmts);
    p = { ...advance(p, now, hol), daily: { fed: 0, other: 0, vuiO: 0, helpedBy: [] } };
 // giữ tên / loài / giống / cấp / XP / màu lông; Thân 0; ba thanh 60; bộ đếm bỏ bê về 0; đồ mặc của chủ cũ trả về; khoá của chủ cũ xoá.
    p.owners_hist = [...p.owners_hist, { email: p.owner, name: p.owner_name, until: now }];
    Object.assign(p, { owner: me.email, owner_name: me.name, plot, than: 0, no: 60, sach: 60, vui: 60, care_at: now, care_day: vnDay(now), renames: 0, sulk_until: null, last_stroke: null, look: { ...p.look, wear: {} } });
    unboard(p);
    stmts.push(...updPet(db, p));
    if (old) {
      if (old.pet_id === p.id) { old.pet_id = null; old.swap_after = Math.max(old.swap_after || 0, now + SWAP_WAIT_MS); } // (đã tự từ bỏ thì không chờ thêm)
      if (old.left_at) { old.plot = null; old.plot_at = null; } // ô người rời team giải phóng ngay
      stmts.push(...updPlayer(db, old));
    }
    me.pet_id = p.id;
    stmts.push(...updPlayer(db, me), ...materialize(db, sim, now, hol, p.id), db.prepare('DELETE FROM adopt_queue WHERE email = ?').bind(me.email), bump(db));
    try { await db.batch(stmts); return { now, petId: p.id, plot }; } catch (e) {
      if ((isConflict(e) || plotClash(e)) && attempt < TRIES - 1) continue;
      if (isConflict(e) || plotClash(e)) fail(409, 'taken'); // người khác vừa nhận trước
      throw e;
    }
  }
}

async function queue(body, env, user, now) {
  const db = env.DB, me = await ensurePlayer(db, user, now), join = !!body?.join;
  if (join) { if (!user.member) fail(403, 'member'); if (me.pet_id) fail(409, 'has-pet'); }
  const inQ = !!(await db.prepare('SELECT 1 FROM adopt_queue WHERE email = ?').bind(me.email).first());
  if (inQ === join) return { now, ok: true }; // không đổi gì: không ghi, không bump (P1)
 // P1b: vào / rời hàng chờ tối đa 1 lần / 10 s và 20 lần / ngày mỗi người (đếm trong daily, ghi cùng batch).
  const qn = me.daily.qn || 0;
  if (now - (me.daily.qAt || 0) < 10_000 || qn >= 20) fail(429, 'rate');
  me.daily = { ...me.daily, qn: qn + 1, qAt: now };
  const change = join ? db.prepare('INSERT OR IGNORE INTO adopt_queue (email, joined_at) VALUES (?, ?)').bind(me.email, now) : db.prepare('DELETE FROM adopt_queue WHERE email = ?').bind(me.email);
  try { await db.batch([change, bump(db), ...updPlayer(db, me)]); } catch (e) { if (isConflict(e)) fail(409, 'busy'); throw e; }
  return { now, ok: true };
}

async function rename(body, env, user, now) {
  const db = env.DB, name = cleanName(body?.name);
  if (!okStr(body?.aid, 8, 64) || !name) fail(400, 'name');
  for (let attempt = 0; attempt < TRIES; attempt++) {
    if (attempt) await backoff();
    const me = await ensurePlayer(db, user, now);
    const p = me.pet_id && (await getPet(db, me.pet_id, now));
    if (!p) fail(409, 'no-pet');
    const cost = p.renames >= 1 ? 100 : 0; // lần đầu miễn phí
    if (me.balance < cost) fail(409, 'money');
    me.balance -= cost; p.name = name; p.name_lc = name.toLowerCase(); p.renames++;
    const stmts = [...updPlayer(db, me), ...updPet(db, p), bump(db)];
    if (cost) stmts.push(ledger(db, me.email, 'buy', -cost, body.aid, now, JSON.stringify({ item: 'rename' })));
    try { await db.batch(stmts); return { now, ok: true, cost }; } catch (e) {
      if (/UNIQUE constraint failed: pets.name_lc/.test(String(e?.message))) fail(409, 'name-taken');
      if (isConflict(e) && attempt < TRIES - 1) continue;
      if (isConflict(e)) fail(409, 'busy');
      throw e;
    }
  }
}

// Đổi pet hai bước: lần 1 trả mã xác nhận s1 (2 phút, gắn email + pet), lần 2 mới làm và nhận luôn pet mới cấp 1
// (loài / kiểu / tên gửi kèm lần 2) trong ô cũ, cùng một batch: số pet trong vườn không đổi.
async function swap(body, env, user, now) {
  const db = env.DB, me = await ensurePlayer(db, user, now);
  if (!me.pet_id) fail(409, 'no-pet');
  if (me.swap_after > now) fail(409, 'wait');
  if (!body?.confirm) return { now, confirm: await sign('s1.', { e: me.email, pet: me.pet_id, aud: env.PET_AUD, exp: Math.floor(now / 1000) + 120 }, env.PET_HMAC) };
  const c = await verify('s1.', body.confirm, [env.PET_HMAC, env.PET_HMAC_OLD], Math.floor(now / 1000));
  if (!c || c.e !== me.email || c.pet !== me.pet_id || c.aud !== env.PET_AUD) fail(400, 'confirm');
  const { species, breed, name } = petInput(body);
  const { hol } = await context(db, now);
  const p = await getPet(db, me.pet_id, now);
  if (!p && (await eggRead(db))?.pet === me.pet_id) fail(409, 'trung'); // đang ấp trứng Píp
  const stmts = [];
  if (p) {
    const d = derive(p, now, hol);
    if (d.board) { // đang trên bảng: chủ cũ từ bỏ, pet ở lại bảng cho người khác, mở nhận ngay
      settleBoard(p, d); p.abandoned = 1; p.prio_until = Math.min(p.prio_until, now); p.plot = 0; // ra bảng trước cổng, ô của chủ cũ để cho pet mới
      stmts.push(...updPet(db, p));
    } else {
      stmts.push(...delPet(db, p), badge(db, me.email, 'raised', { name: p.name, species: p.species, breed: p.breed, level: p.level }, now));
    }
  }
  const plot = me.plot || (await plotFor(db, me, now, stmts));
  const [id, ins] = newPet(db, me, species, breed, name, plot, now);
  stmts.push(ins);
  me.pet_id = id; me.swap_after = now + SWAP_WAIT_MS;
  stmts.push(...updPlayer(db, me), bump(db));
  try { await db.batch(stmts); } catch (e) {
    if (/UNIQUE constraint failed: pets.name_lc/.test(String(e?.message))) fail(409, 'name-taken');
    if (isConflict(e) || plotClash(e)) fail(409, 'busy');
    throw e;
  }
  return { now, ok: true, petId: id, plot };
}

// Đua xe (/race) và nhập tiền cũ (/import) đã GỠ 12/11 (hotfix bảo mật: số 🪷 do máy khách gửi lên). Hai route trả 410 ở đầu fetch, không đọc body / D1.

// Bảng giá phía máy chủ (không tin giá máy khách). B1: thẻ đóng băng + đồ Đua xe.
function priceOf(item, me, its) {
  const has = (id) => its.some((x) => x.item === id && x.qty > 0);
  if (item === 'freeze') return me.freeze >= 2 ? null : { price: 300 };
  const [kind, id, stat] = item.split(':');
  if (kind === 'bike') { const b = BIKES.find((x) => x.id === id); return b && b.price > 0 && !has(item) ? { price: b.price, item } : null; }
  if (kind === 'gear') { const g = GEAR.find((x) => x.id === id); return g && g.price > 0 && !has(item) ? { price: g.price, item } : null; }
  if (kind === 'up') {
    const b = BIKES.find((x) => x.id === id);
    if (!b || !STAT_KEYS.includes(stat) || (b.price > 0 && !has(`bike:${id}`))) return null;
    const n = its.find((x) => x.item === item)?.qty || 0;
    return n < UPGRADE_MAX ? { price: UPGRADE_COST[n], item, add: true } : null;
  }
  return null;
}
async function buy(body, env, user, now) {
  const db = env.DB;
  if (!okStr(body?.aid, 8, 64) || !okStr(body.item, 3, 60)) fail(400, 'bad');
  for (let attempt = 0; attempt < TRIES; attempt++) {
    if (attempt) await backoff();
    const me = await ensurePlayer(db, user, now), its = await items(db, me.email);
    const pr = priceOf(body.item, me, its);
    if (!pr) fail(409, 'item');
    if (me.balance < pr.price) fail(409, 'money');
    me.balance -= pr.price;
    if (body.item === 'freeze') me.freeze++;
    const stmts = [...updPlayer(db, me), ledger(db, me.email, 'buy', -pr.price, body.aid, now, JSON.stringify({ item: body.item }))];
    if (pr.item) stmts.push(db.prepare('INSERT INTO items (email, item, qty) VALUES (?, ?, 1) ON CONFLICT(email, item) DO UPDATE SET qty = qty + 1').bind(me.email, pr.item));
    try { await db.batch(stmts); return { now, ok: true, balance: me.balance, items: await items(db, me.email) }; } catch (e) {
      if (/UNIQUE constraint failed: ledger/.test(String(e?.message))) return { now, dup: true };
      if (isConflict(e) && attempt < TRIES - 1) continue;
      if (isConflict(e)) fail(409, 'busy');
      throw e;
    }
  }
}

// POST /shop: cửa hàng mùa + ✨ aura pet (src/shop.js; Halloween brief, Noel 03/11, aura 03/11; bảo mật). { op: 'buy' | 'wear' | 'unwear' | 'candy', item?, pet?, slot?, color?, aid }.
// Aura 'au:…' bán quanh năm; món có need phải có món đó trước ('thu-tu'); wear slot 'aura' nhận color 0–5 (look.wear.auraC).
// 🦇 Píp (species bat, ô 21) đeo aura như pet thường từ 05/11 (chủ sản phẩm: mua theo bậc, design) nhưng KHÔNG nhận màu (tím đêm riêng): auraC luôn bỏ.
// Mỗi thao tác tối đa một db.batch; trừ ví qua updPlayer (ver = ? + guard), ledger kind 'shop' ref '<email>:<aid>' (UNIQUE: gửi lại → dup).
// Món người ('hw-…' / 'xm-…', slot 'avatar') chỉ có op 'buy'. buy kiểm mùa theo tiền tố id (hw → hwOpen, xm → xmOpen), candy theo hwOpen (giờ VN máy chủ);
// wear / unwear được cả ngoài mùa; đội lại đúng món / tháo khi đang trần: không ghi.
async function shop(body, env, user, now) {
  const db = env.DB, op = body?.op, it = typeof body?.item === 'string' && Object.hasOwn(SHOP, body.item) ? SHOP[body.item] : null, K = HW_SHOP['hw:candy'];
  if (!okStr(body?.aid, 8, 64) || !['buy', 'wear', 'unwear', 'candy'].includes(op)) fail(400, 'bad');
  if (op === 'buy' && !it?.slot) fail(400, 'bad'); // món ngoài danh sách (kẹo mua bằng op 'candy')
  if (op === 'wear' && !SLOTS.includes(it?.slot)) fail(400, 'bad'); // món người ('avatar') không đội cho pet ở Worker
  if (op !== 'buy' && !okStr(body.pet, 1, 40)) fail(400, 'bad');
  if (op === 'unwear' && body.slot !== undefined && !SLOTS.includes(body.slot)) fail(400, 'bad');
  if ((op === 'buy' && !itemOpen(body.item, now)) || (op === 'candy' && !hwOpen(now))) fail(409, 'het-mua'); // mỗi mùa một cờ: hết Halloween không chặn Noel
  for (let attempt = 0; attempt < TRIES; attempt++) {
    if (attempt) await backoff();
    const me = await ensurePlayer(db, user, now), ref = `${me.email}:${body.aid}`;
    // Bị chặn sau khi đã làm (gửi lại cùng aid): trả dup thay vì lỗi.
    const no = async (code) => ((await db.prepare("SELECT 1 FROM ledger WHERE kind = 'shop' AND ref = ?").bind(ref).first()) ? { now, dup: true } : fail(409, code));
    const minePet = async () => {
      const p = await getPet(db, body.pet, now);
      if (!p) fail(404, 'pet');
      if (!isMine(me, p) || p.owner !== me.email) fail(403, 'not-mine');
      return p;
    };
    let stmts, out;
    if (op === 'buy') {
      const its = await items(db, me.email);
      if (its.some((x) => x.item === body.item && x.qty > 0)) return no('da-co'); // mua một lần
      if (it.need && !its.some((x) => x.item === it.need && x.qty > 0)) return no('thu-tu'); // ✨ aura: phải có bậc ngay dưới (mua lần lượt 2 → 3 → 4 → 5)
      // Bộ giới hạn (it.cap, Noel 04/11): hết suất → het-hang TRƯỚC khi trừ ví. n = số bản đã bán; người mua nhận bản số n + 1.
      const n = it.cap ? Number((await db.prepare('SELECT COUNT(*) AS c FROM items WHERE item = ? AND qty > 0').bind(body.item).first())?.c) || 0 : 0;
      if (it.cap && n >= it.cap) return no('het-hang');
      if (me.balance < it.price) return no('money');
      me.balance -= it.price;
      const put = db.prepare('INSERT INTO items (email, item, qty, slot) VALUES (?, ?, 1, ?)').bind(me.email, body.item, it.slot);
      // Giá 0 (nón phù thủy): chỉ ghi kho, không đụng ví / sổ (không sổ rác); lấy lại → da-co (khoá chính items)
      stmts = it.price ? [...updPlayer(db, me), ledger(db, me.email, 'shop', -it.price, ref, now, JSON.stringify({ item: body.item })), put] : [put];
      if (it.cap) { // bản số: kv 'xm-ban:<item>:<n+1>' = email (khoá chính kv: hai người tranh cùng số thì một batch fail cả batch) + chốt đếm lại ngay trong batch
        stmts.push(db.prepare('INSERT INTO kv (k, v) VALUES (?, ?)').bind(`xm-ban:${body.item}:${n + 1}`, me.email));
        stmts.push(db.prepare(`INSERT INTO txn_guard(ok) SELECT 0 WHERE (SELECT COUNT(*) FROM items WHERE item = ? AND qty > 0) > ?`).bind(body.item, it.cap));
      }
      out = { now, ok: true, balance: me.balance, items: [...its, { item: body.item, qty: 1, slot: it.slot }] };
      if (it.cap) { out.ban = n + 1; out.stock = { [body.item]: it.cap - n - 1 }; }
    } else if (op === 'candy') {
      const { hol } = await context(db, now);
      let p = await minePet();
      p = { ...advance(p, now, hol), daily: p.daily };
      if (derive(p, now, hol).board) fail(409, 'board');
      if ((p.daily.candy || 0) >= K.perDay) return no('cap'); // 2 túi / pet / ngày VN (pets.daily, sang ngày về 0)
      if (me.balance < K.price) return no('money');
      me.balance -= K.price; p.daily.candy = (p.daily.candy || 0) + 1; p.vui = Math.min(100, p.vui + K.vui); // không care(), không đụng snack
      stmts = [...updPlayer(db, me), ...updPet(db, p), ledger(db, me.email, 'shop', -K.price, ref, now, JSON.stringify({ item: 'hw:candy', pet: p.id })), bump(db)];
      out = { now, ok: true, balance: me.balance, vui: Math.round(p.vui * 10) / 10, left: K.perDay - p.daily.candy };
    } else {
      const p = await minePet(), slot = op === 'wear' ? it.slot : body.slot || 'head', want = op === 'wear' ? body.item : null;
      if (want && !(await items(db, me.email)).some((x) => x.item === want && x.qty > 0 && x.slot === slot)) fail(409, 'chua-co');
      const wear = { ...(p.look?.wear || {}) };
      // ✨ aura: màu auraC số nguyên 0–5 (ngoài khoảng / thiếu = bỏ, client dùng màu theo kiểu pet); tháo aura bỏ luôn màu. Cùng món + cùng màu: không ghi.
      const col = slot === 'aura' && want && p.species !== 'bat' && Number.isInteger(body.color) && body.color >= 0 && body.color < AU_COLORS ? body.color : null;
      if ((wear[slot] ?? null) === want && (slot !== 'aura' || !want || (wear.auraC ?? null) === col)) return { now, ok: true, unchanged: true, look: p.look };
      if (want) wear[slot] = want; else delete wear[slot];
      if (slot === 'aura') { if (col !== null) wear.auraC = col; else delete wear.auraC; }
      const look = { ...p.look, wear };
      stmts = [db.prepare('UPDATE pets SET look = ?, ver = ver + 1 WHERE id = ? AND ver = ?').bind(JSON.stringify(look), p.id, p.ver), db.prepare(GUARD), bump(db)]; // bump: người khác thấy mũ ở lần /garden kế
      out = { now, ok: true, look };
    }
    try { await db.batch(stmts); if (it?.cap) stockCache = null; return out; } catch (e) {
      const m = String(e?.message || e);
      if (/UNIQUE constraint failed: ledger/.test(m)) return { now, dup: true };
      if (/UNIQUE constraint failed: items/.test(m)) fail(409, 'da-co'); // hai lần mua khác aid chạy song song
      if ((op === 'buy' && /UNIQUE constraint failed: kv/.test(m)) && attempt < TRIES - 1) { stockCache = null; continue; } // trùng bản số: đọc lại n (hết suất thì het-hang)
      if (op === 'buy' && /UNIQUE constraint failed: kv/.test(m)) fail(409, 'busy');
      if (isConflict(e) && attempt < TRIES - 1) continue;
      if (isConflict(e)) fail(409, 'busy');
      throw e;
    }
  }
}

async function wallet(req, env, user, now) {
  const before = Number(new URL(req.url).searchParams.get('before')) || 2 ** 53;
  const { results } = await env.DB.prepare("SELECT id, kind, amount, ref, at, note FROM ledger WHERE email = ? AND id < ? AND kind <> 'snow_tk' ORDER BY id DESC LIMIT 30").bind(user.email, before).all(); // snow_tk: dòng 0 🪷 chống dùng lại vé ném tuyết, không hiện
  return { now, rows: results };
}

// ---------- Admin ----------
async function adminHoliday(body, env, user, now) {
  if (!user.admin) fail(403, 'admin');
  const db = env.DB, day = String(body?.day || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < vnDay(now)) fail(400, 'day'); // chỉ hôm nay trở đi
  const bumpHol = db.prepare(`UPDATE kv SET v = json_set(v, '$.holiday', json_extract(v, '$.holiday') + 1, '$.garden', json_extract(v, '$.garden') + 1) WHERE k = 'ver'`);
  if (body.remove) {
    const row = await db.prepare('SELECT "from" AS f FROM holidays WHERE day = ?').bind(day).first();
    if (row && row.f <= now) fail(409, 'started'); // ngày nghỉ đã bắt đầu thì không gỡ (gỡ sẽ làm đổi số đã qua)
    await db.batch([db.prepare('DELETE FROM holidays WHERE day = ?').bind(day), bumpHol]);
  } else {
    const from = Math.max(now, Date.parse(`${day}T00:00:00Z`) - 7 * HOUR);
    await db.batch([db.prepare('INSERT OR IGNORE INTO holidays (day, "from", note, by, at) VALUES (?, ?, ?, ?, ?)').bind(day, from, String(body.note || '').slice(0, 80), user.email, now), bumpHol]);
  }
  return { now, ok: true };
}
async function adminAdjust(body, env, user, now) {
  if (!user.admin) fail(403, 'admin');
  const db = env.DB;
  if (!okStr(body?.aid, 8, 64) || !okStr(body.email, 3, 120) || !Number.isInteger(body.amount) || !body.amount || !okStr(body.reason, 3, 200)) fail(400, 'bad');
  const p = await getPlayer(db, body.email.toLowerCase(), now);
  if (!p) fail(404, 'player');
  p.balance += body.amount;
  if (p.balance < 0) fail(409, 'money');
  try { await db.batch([...updPlayer(db, p), ledger(db, p.email, 'adjust', body.amount, body.aid, now, JSON.stringify({ reason: body.reason, by: user.email }))]); } catch (e) { if (isConflict(e)) fail(409, 'busy'); throw e; }
  return { now, ok: true, balance: p.balance };
}
async function adminStats(env, user, now) {
  if (!user.admin) fail(403, 'admin');
  const db = env.DB, { hol } = await context(db, now), day = vnDay(now);
  const { results: money } = await db.prepare('SELECT kind, sum(amount) AS total, count(*) AS n FROM ledger WHERE day = ? GROUP BY kind').bind(day).all();
  const pets = (await db.prepare('SELECT * FROM pets').all()).results.map((r) => derive(advance(petRow(r, now), now, hol), now, hol));
  const { results: flags } = await db.prepare('SELECT email, kind, data, at FROM flags ORDER BY id DESC LIMIT 50').all();
  return { now, money, pets: { total: pets.length, angry: pets.filter((d) => d.angry && !d.board).length, board: pets.filter((d) => d.board).length }, flags };
}

// ---------- Cron 00:00 giờ VN ----------
// D1 gói Free: tối đa 50 truy vấn mỗi lần gọi Worker, nên mỗi đêm ghi tối đa khoảng 40 câu; phần còn lại để đêm sau
// (dữ liệu vẫn đúng nhờ tính lười, cron chỉ chốt lại).
export async function daily(env, now = nowOf(env)) {
  const db = env.DB;
  try { await questSnap(db, addDays(vnDay(now), -1)); } catch (e) { console.warn('[quest] chụp W hôm qua', String(e?.message || e)); } // 📋 TRƯỚC mọi thứ (farmDaily xoá pd hôm qua); lỗi không chặn phần dưới
  const { hol } = await context(db, now);
  const sim = await offers(db, now, hol);
  const stmts = [];
  let alive = sim.pets.filter((p) => p.plot !== BIP.plot && p.status !== 'leaving').length; // Píp ô 21 ngoài trần 20
  for (const p0 of sim.pets) { // về với thiên nhiên khi vườn đầy hoặc có người chờ
    if (stmts.length > 30) break;
    const p = advance(p0, now, hol), d = derive(p, now, hol);
    if (!d.board || !d.wild || !(alive >= MAX_PETS || sim.queue.length)) continue;
    alive--; sim.byPet.delete(p.id);
    stmts.push(...delPet(db, p), badge(db, p.owner, 'wild', { name: p.name, species: p.species, breed: p.breed, level: p.level }, now));
    stmts.push(db.prepare('UPDATE players SET pet_id = NULL, ver = ver + 1 WHERE email = ? AND pet_id = ?').bind(p.owner, p.id));
    stmts.push(db.prepare('UPDATE players SET plot = NULL, plot_at = NULL, ver = ver + 1 WHERE email = ? AND left_at IS NOT NULL').bind(p.owner));
  }
  const m = materialize(db, sim, now, hol);
  if (stmts.length + m.length <= 45) stmts.push(...m); // 45 (trước 46): chừa 1 truy vấn cho câu dọn zone_visit, tổng mỗi lần cron giữ như cũ. Chốt cả cụm hoặc không chốt (chốt lẻ làm lệch mô phỏng)
  stmts.push(db.prepare("DELETE FROM pets WHERE status = 'leaving' AND board_at < ?").bind(now - LEAVE_SHOW_MS)); // pet cũ của chủ Píp đã chia tay xong (huy hiệu ghi lúc nhặt)
  stmts.push(db.prepare('DELETE FROM flags WHERE at < ?').bind(now - 90 * DAY), bump(db));
  try { await db.batch(stmts); } catch (e) { if (!isConflict(e)) throw e; } // có người vừa ghi: để đêm sau
  try { await visitPurge(db, now).run(); } catch (e) { console.warn('[visit] purge', e); } // lượt ghé khu mới > 90 ngày (src/visit.js); lỗi không ảnh hưởng phần trên
  try { await karaPurge(db, now).run(); } catch (e) { console.warn('[karaoke] purge', String(e?.message || e)); } // cache tìm / bộ đếm lượt YouTube > 8 ngày (src/karaoke.js)
  try { if (await farmReady(db, now)) await (await import('./farm.js')).farmDaily(db, now); } catch (e) { console.warn('[farm] purge', String(e?.message || e)); } // 🌾 nhật ký > 180 ngày, hộp tin > 14 ngày, đếm phân ngày cũ
}

// ---------- Định tuyến ----------
// ---------- Bảng "🧹 Lao công Vườn Pet" + danh hiệu tuần (thiết kế 6.4, 6.7) ----------
// Đếm từ clean_stats (một dòng / người / ngày) và players.clean_total; không ghi gì khi đọc. Cache trong isolate: hôm nay 60 s, tuần / tổng
// 5 phút, danh hiệu tuần trước theo tuần (đổi tuần mới đọc lại). Hoà điểm: xếp theo tên.
const cleanCache = new Map(), TITLE_CLEANER = { label: '⚔️ Chiến thần dọn phân', color: '#fb923c' } /* chữ "phân" thay icon 💩 (nhỏ khó thấy) */, TITLE_REWARD = 50, TITLE_RUNNER = [30, 20]; /* top ngày 50 / 30 / 20 (trước 30 / 15 / 10), ngoài trần hốt phân 150 */ // TITLE_RUNNER: top 2 / top 3 hôm qua. thiết kế 6.7: đỏ cam (vàng để dành 👑 đang dẫn đầu hôm nay). TITLE_REWARD: Công Đức cho Chiến thần mỗi ngày
const mondayOf = (day) => addDays(day, -((weekday(day) + 6) % 7));
async function cleanRows(db, key, ttl, now, q) {
  const c = cleanCache.get(key);
  if (c && now - c.at < ttl) return c.rows;
  const rows = (await q()).results.map((r) => ({ email: r.email, name: r.name || r.email.split('@')[0], n: r.n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  cleanCache.set(key, { at: now, rows });
  return rows;
}
const sumSince = (db, from, to) => () => db.prepare('SELECT c.email, p.name, SUM(c.n) AS n FROM clean_stats c LEFT JOIN players p ON p.email = c.email WHERE c.day >= ? AND c.day <= ? GROUP BY c.email').bind(from, to).all();
async function cleaners(db, range, me, now) {
  const today = vnDay(now), mon = mondayOf(today);
  let rows = range === 'all'
    ? await cleanRows(db, 'all', 300_000, now, () => db.prepare('SELECT email, name, clean_total AS n FROM players WHERE clean_total > 0 ORDER BY clean_total DESC LIMIT 200').all())
    : range === 'week' ? await cleanRows(db, `w:${mon}`, 300_000, now, sumSince(db, mon, today))
    : await cleanRows(db, `d:${today}`, 60_000, now, sumSince(db, today, today));
  rows = rows.filter((r) => !isTester(r.email)); // tài khoản test không lên bảng
  const i = rows.findIndex((r) => r.email === me.email);
  return { range, top: rows.slice(0, 5).map(({ name, n }) => ({ name, n })), me: i >= 0 ? { rank: i + 1, n: rows[i].n } : null, total: rows.reduce((s, r) => s + r.n, 0) };
}
async function titles(db, now) { // "Chiến thần dọn phân" (thay "Lao công của tuần"; vận hành duyệt): top 1 NGÀY HÔM TRƯỚC, chốt 00:00 giờ VN.
  // Đọc ~30 dòng clean_stats của hôm qua; hoà số đống thì `at` nhỏ hơn (đạt trước) thắng, `at` NULL (dữ liệu cũ) xếp sau, rồi theo tên.
  // Trao LƯỜI ở lần đọc đầu ngày (không cron): MỘT batch ledger (kind 'title', ref = ngày, UNIQUE chống trùng) → cộng ví → badges 'chien-than';
  // ledger trùng (isolate khác trao rồi) thì cả batch lùi, không ghi badge. ×n = số ngày LIÊN TIẾP làm top 1 kết thúc ở hôm qua (statue.js cleanerStreak, cùng nguồn clean_stats với tượng ×7). Cache theo ngày trong isolate.
  const prev = addDays(vnDay(now), -1), key = `t:${prev}`, c = cleanCache.get(key);
  if (c && now - c.at < 24 * 3_600_000) return c.v;
  const rows = (await db.prepare('SELECT c.email, p.name, c.n, c.at FROM clean_stats c LEFT JOIN players p ON p.email = c.email WHERE c.day = ? AND c.n > 0').bind(prev).all()).results
    .filter((r) => !isTester(r.email)) // tài khoản test không nhận danh hiệu / thưởng
    .map((r) => ({ ...r, name: r.name || r.email.split('@')[0] }))
    .sort((x, y) => y.n - x.n || (x.at ?? Infinity) - (y.at ?? Infinity) || x.name.localeCompare(y.name));
  const w = rows[0];
  let v = {}, ttlAt = now; // ttlAt: mốc cache (lỗi D1 khi trao thì cache ngắn 60 s để thử lại, vườn vẫn chạy)
  if (w) {
    let days = 0, reward = 0;
    try { // chỉ UNIQUE là "đã trao"; lỗi D1 khác không được làm GET /garden, /garden/summary trả 500 cả ngày
      if (!(await db.prepare("SELECT 1 FROM ledger WHERE kind = 'title' AND ref = ?").bind(prev).first())) {
        try {
 // Top 2 / 3: cùng batch, ledger 'title' ref `${ngày}:2` / `:3` (dòng top 1 ref = ngày vẫn là khoá chống trùng cả batch), không badge.
          const runners = rows.slice(1, 3).flatMap((x, i) => [db.prepare("INSERT INTO ledger (email, kind, amount, ref, day, at, note) SELECT ?, 'title', ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM players WHERE email = ?1)").bind(x.email, TITLE_RUNNER[i], `${prev}:${i + 2}`, vnDay(now), now, `Top ${i + 2} dọn phân`), // chỉ ghi sổ khi có hàng người chơi (ví cộng cùng lúc)
            db.prepare('UPDATE players SET balance = balance + ?, ver = ver + 1 WHERE email = ?').bind(TITLE_RUNNER[i], x.email)]);
          const st = await statueStmts(db, w, prev, now, isTester).catch((e) => { console.error('[statue] chuỗi ×7', String(e?.message || e)); return []; }); // 🏆 ngày thứ 7 liên tiếp: tượng + hạn tạm gác cùng batch
          await db.batch([ledger(db, w.email, 'title', TITLE_REWARD, prev, now, 'Chiến thần dọn phân'), ...st,
            db.prepare('UPDATE players SET balance = balance + ?, ver = ver + 1 WHERE email = ?').bind(TITLE_REWARD, w.email),
            db.prepare("INSERT INTO badges (email, kind, data, at) VALUES (?, 'chien-than', ?, ?)").bind(w.email, JSON.stringify({ day: prev, n: w.n }), now), ...runners]);
          resetStatueCache();
        } catch (e) { if (!/UNIQUE constraint failed: ledger/.test(String(e?.message))) throw e; } // isolate khác vừa trao
      }
      days = await cleanerStreak(db, w.email, prev, isTester); // ×N = CHUỖI NGÀY LIỀN NHAU tới hôm qua (CS-20261115-03), không phải tổng số lần
      reward = TITLE_REWARD;
    } catch (e) { console.error('[titles] trao Chiến thần lỗi, thử lại sau 60 s', String(e?.message || e)); ttlAt = now - 24 * 3_600_000 + 60_000; } // batch đã lùi nguyên: không mất / thừa tiền
    v = { cleaner: { name: w.name, n: w.n, days: days || 1, reward, day: prev, week: isoWeek(prev), ...TITLE_CLEANER } }; // top 2 / 3 không trả về đây (titles là danh hiệu trên thẻ tên, main.js setTitles duyệt mọi khoá); họ thấy trong sổ ví // week: giữ cho client cũ lúc chuyển bản
  }
  cleanCache.set(key, { at: ttlAt, v });
  return v;
}
// Danh hiệu trên thẻ tên: Chiến thần dọn phân (khoá cleaner, theo ngày) + `games` = [{ game, name, label, color, day, until }] top 1 tuần (kv
// 'top3:last', cache isolate 60 s). `games` là mảng (không có .name) nên client cũ (setTitles lọc t?.name) bỏ qua, không vỡ.
async function allTitles(db, now) {
  const t = { ...(await titles(db, now)) };
  let games = [];
  try {
    const v = await top3Last(db, now); games = v.titles;
 // Tối đa 2 danh hiệu trên thẻ tên (src/titlecap.js): 💩 hôm nay của người đạt > 2 mà không chọn đeo ⇒ chuyển người dọn nhiều kế tiếp (đang < 2), hoặc ẩn. Cùng ngày mới áp.
    const o = v.cleaner;
    if (o && t.cleaner && o.day === t.cleaner.day && (o.none || o.name !== t.cleaner.name)) { if (o.none) delete t.cleaner; else t.cleaner = { ...t.cleaner, name: o.name, n: o.n, days: 1, reward: 0, moved: true }; }
  } catch (e) { console.error('[top3] đọc kv lỗi', String(e?.message || e)); }
  return { ...t, games };
}
// Bảng 💩 hôm qua kèm email cho luật tối đa 2 danh hiệu (top3.js applyNow; KHÔNG trao gì, không trả máy khách). Cùng câu / cùng cách xếp với titles(), cache theo ngày.
async function cleanerRank(db, now) {
  const prev = addDays(vnDay(now), -1), key = `r:${prev}`, c = cleanCache.get(key);
  const ttl = (now + 7 * 3_600_000) % 86_400_000 < 30 * 60_000 ? 5 * 60_000 : 24 * 3_600_000; // 30 phút đầu ngày (lượt dọn sát 00:00 còn ghi) cache 5 phút để các isolate thống nhất nhanh
  if (c && now - c.at < ttl) return c.v;
  const list = (await db.prepare('SELECT c.email, p.name, c.n, c.at FROM clean_stats c LEFT JOIN players p ON p.email = c.email WHERE c.day = ? AND c.n > 0').bind(prev).all()).results
    .filter((r) => !isTester(r.email)).map((r) => ({ ...r, name: r.name || r.email.split('@')[0] }))
    .sort((x, y) => y.n - x.n || (x.at ?? Infinity) - (y.at ?? Infinity) || x.name.localeCompare(y.name)).slice(0, 11).map(({ email, name, n }) => ({ email, name, n }));
  const v = { day: prev, list };
  cleanCache.set(key, { at: now, v });
  return v;
}
setCleanerSource(cleanerRank);
async function cleanersRoute(req, env, user, now) {
  const range = new URL(req.url).searchParams.get('range');
  if (!['today', 'week', 'all'].includes(range)) fail(400, 'bad');
  const me = await ensurePlayer(env.DB, user, now);
  return cleaners(env.DB, range, me, now);
}

// ---------- GET /garden/summary (d6 FOMO 20 ô): đọc nhẹ cho người chưa vào vườn (thanh 🐾, bảng cổng). Không tạo hàng người chơi; chỉ ghi khi là lần đọc đầu ngày trao Chiến thần (titles(), ≤ 3 dòng / ngày).
// Phần chung cache 60 s trong isolate: { total, used, free, queueLen, caredToday, residents (email theo thứ tự nhận pet hiện tại), queue (email) }.
// Phần riêng: myQueuePos, hasPet, resident #k (số thứ tự cư dân theo lúc nhận pet hiện tại), offer.
let SUMMARY = { at: 0, v: null };
async function summary(env, user, now) {
  const db = env.DB, today = vnDay(now);
  if (!SUMMARY.v || now - SUMMARY.at > 60_000) {
    const all = (await db.prepare("SELECT owner, plot, created_at, care_day, status, abandoned, offer_to, offer_until FROM pets WHERE status <> 'leaving'").all()).results;
    const pets = all.filter((p) => p.plot !== BIP.plot); // 🦇 Píp ô 21 ngoài 20 ô (used / free), nhưng chủ Píp vẫn là cư dân
    const queue = (await db.prepare('SELECT email FROM adopt_queue ORDER BY joined_at').all()).results.map((r) => r.email);
    const live = all.filter((p) => p.status === 'ok' && !p.abandoned).sort((a, b) => a.created_at - b.created_at);
    SUMMARY = { at: now, v: { total: MAX_PETS, used: pets.length, free: Math.max(0, MAX_PETS - pets.length), queueLen: queue.length, caredToday: pets.filter((p) => p.care_day === today).length,
      residents: live.map((p) => p.owner), queue, offers: pets.filter((p) => p.offer_to && p.offer_until > now).map((p) => ({ to: p.offer_to, until: p.offer_until })) } };
  }
  const v = SUMMARY.v, me = user.email.toLowerCase(), qi = v.queue.indexOf(me), ri = v.residents.indexOf(me), off = v.offers.find((o) => o.to === me);
  return { now, titles: await allTitles(db, now), total: v.total, free: v.free, queueLen: v.queueLen, caredToday: v.caredToday, myQueuePos: qi < 0 ? null : qi + 1, hasPet: ri >= 0, resident: ri < 0 ? null : ri + 1, offer: off ? { until: off.until } : null };
}

const ROUTES = {
  'GET /garden': (req, env, u, now) => garden(req, env, u, now),
  'GET /garden/cleaners': (req, env, u, now) => cleanersRoute(req, env, u, now),
  'GET /garden/summary': (req, env, u, now) => summary(env, u, now),
  'GET /wallet': (req, env, u, now) => wallet(req, env, u, now),
  'POST /act': (req, env, u, now, b) => act(b, env, u, now),
  'POST /adopt': (req, env, u, now, b) => adopt(b, env, u, now),
  'POST /adopt-board': (req, env, u, now, b) => adoptBoard(b, env, u, now),
  'POST /queue': (req, env, u, now, b) => queue(b, env, u, now),
  'POST /rename': (req, env, u, now, b) => rename(b, env, u, now),
  'POST /swap': (req, env, u, now, b) => swap(b, env, u, now),
  'POST /buy': (req, env, u, now, b) => buy(b, env, u, now),
  'POST /shop': (req, env, u, now, b) => shop(b, env, u, now),
  'POST /egg/claim': (req, env, u, now, b) => eggClaim(b, env, u, now),
  'POST /egg/warm': (req, env, u, now, b) => eggWarm(b, env, u, now),
  'POST /egg/play': (req, env, u, now, b) => eggPlay(b, env, u, now),
  'POST /admin/holiday': (req, env, u, now, b) => adminHoliday(b, env, u, now),
  'POST /admin/adjust': (req, env, u, now, b) => adminAdjust(b, env, u, now),
  'POST /admin/gift': (req, env, u, now, b) => adminGift(env, u, now, b), // 🎁 quà cả đội (dryRun mặc định
  'POST /admin/notice': (req, env, u, now, b) => adminNotice(env, u, now, b),
  'GET /admin/stats': (req, env, u, now) => adminStats(env, u, now),
  'GET /top3': async (req, env, u, now) => { const v = await top3Last(env.DB, now); return { now, ...v, mine: await top3Mine(env.DB, u.email, now) }; }, // { now, last, titles, extra, pending: { games, until, final } | null, mine (G1: chỉ phần của người gọi) }
  'POST /week/keep': async (req, env, u, now, b) => { const r = await top3Keep(env.DB, u.email, b, now); if (r.err) fail(...r.err); return r; }, // chọn 2 danh hiệu muốn đeo (titlecap.js; vận hành 7, G3–G6)
 // Điểm tuần game mới (src/week.js): game cố định, số kẹp, sai → 400; email / tên chỉ từ token; 1 đọc + 1 ghi (lá trúng: 1 batch ghi lá + sổ 'week' + ví).
  // Lượt ghé khu mới (src/visit.js): zone trong danh sách cố định, via card | chip | self, sai → 400; email từ token, ngày Worker tính; MỘT câu INSERT OR IGNORE.
  'POST /visit': (req, env, u, now, b) => { const p = parseVisit(b); if (!p) fail(400, 'bad'); if (!u.member) fail(403, 'member'); return visitWrite(env.DB, u, p, now); },
 // 🎤 Karaoke (src/karaoke.js): GET có trần riêng theo email (karaRate), cache tìm + bộ đếm lượt YouTube trong D1 karaoke_q.
  'GET /karaoke/search': (req, env, u, now) => karaSearch(env, u, new URL(req.url).searchParams.get('q'), now),
  'GET /karaoke/lib': (req, env, u, now) => karaLib(env, u, new URL(req.url).searchParams.get('q'), now),
  'GET /karaoke/hot': (req, env, u, now) => karaHot(env, u, now),
  'GET /karaoke/recent': (req, env, u, now) => karaRecent(env, u, now),
  'GET /karaoke/top': (req, env, u, now) => karaTop(env, u, new URL(req.url).searchParams, now),
  'POST /karaoke/song': (req, env, u, now, b) => karaSong(env, u, b, now),
  'POST /karaoke': (req, env, u, now, b) => karaPlay(env, u, b, now),
  // 📋 Nhiệm vụ hằng ngày (src/quest.js): GET chỉ đọc D1 (≤ 5 câu); nhận thưởng: kiểm lại 7/7 (D1 + Convex /quest/check) rồi MỘT batch sổ 'quest' + ví.
  'GET /quest': async (req, env, u, now) => { if (!u.member) fail(403, 'member'); const [q, notice] = await Promise.all([questGet(env, u, now), noticeFor(env, u, now, new URL(req.url).searchParams.get('nseen')).catch(() => null)]); return notice ? { ...q, notice } : q; }, // 📣 thông báo (src/gift.js): không thêm nhịp hỏi
  'POST /quest/claim': (req, env, u, now, b) => { if (!u.member) fail(403, 'member'); return questClaim(env, u, now, b); },
  'POST /week': (req, env, u, now, b) => { const p = parseWeek(b); if (!p) fail(400, 'bad'); return weekWrite(env.DB, u, p, now, env.TOP3_SECRET).then((r) => { if (r.gold) resetTop3Cache(); return r; }); },
  'POST /admin/week-settle': (req, env, u, now, b) => { if (!u.admin) fail(403, 'admin'); if (b?.only !== 'gym') fail(400, 'bad'); return top3GymOnly(env, now); }, // trao riêng danh hiệu Gym kỳ vừa chốt + 🪷 (idempotent)
  'POST /admin/top3-settle': (req, env, u, now, b) => { if (!u.admin) fail(403, 'admin'); return b?.backfill ? top3Backfill(env, now, true) : top3Settle(env, now); }, // chạy bù / chạy lại kỳ vừa chốt (idempotent)
  // 🎐 Bảng Nguyện Vọng (src/wish.js): thẻ trong kv, không email trong thẻ; email người viết chỉ admin xem.
  'GET /wishes': (req, env, u, now) => wishList(env, u, new URL(req.url), now),
  'POST /wish': (req, env, u, now, b) => wishPost(env, u, b, now),
  'POST /wish-del': (req, env, u, now, b) => wishDel(env, u, b), // chủ thẻ tự gỡ (hoặc admin)
  'GET /admin/wishes': (req, env, u) => wishAdminList(env, u),
  'POST /admin/wish-del': (req, env, u, now, b) => wishAdminDel(env, u, b),
  ...SNOW_ROUTES,
};

function cors(req, env) {
  const origin = req.headers.get('Origin') || '', allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim());
  return allowed.includes(origin) ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Pet-Roster', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } : {};
}
// Trần request ghi (POST) mỗi email, trong isolate (P1): ~30 / phút là dư cho người thật (gom hành động 30 s), spam thì 429 trước khi đọc / ghi D1.
const POST_PER_MIN = 30, postAt = new Map();
function overRate(email, now) {
  let r = postAt.get(email);
  if (!r || now - r.t >= 60_000) postAt.set(email, (r = { t: now, n: 0 }));
  if (postAt.size > 2000) postAt.clear();
  return ++r.n > POST_PER_MIN;
}
const GONE = new Set(['/race', '/import']); // đã gỡ: máy khách tự khai số 🪷
const json = (obj, status, h) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...h } });

export default {
  async fetch(req, env) {
    const h = cors(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: h['Access-Control-Allow-Origin'] ? 204 : 403, headers: h });
    const url = new URL(req.url), farm = url.pathname.startsWith('/farm/') || url.pathname === '/admin/farm-event'; // 🌾 Nông Trại: src/farm.js nạp lười
    const route = farm ? (rq, en, u, now, b) => import('./farm.js').then((m) => m.handle(rq, en, u, now, b)) : ROUTES[`${req.method} ${url.pathname}`];
    if (url.pathname === '/health') return new Response('ok');
    if (GONE.has(url.pathname)) return json({ error: 'gone' }, 410, h); // hotfix 12/11: trước khi đọc body / token / D1
    if (!route) return json({ error: 'not-found' }, 404, h);
    const now = nowOf(env);
    try {
      let body = null, tok = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
      if (req.method === 'POST') {
        const text = await req.text();
        if (text.length > 16_384) fail(413, 'big');
        body = J(text, null);
        // Lúc rời trang máy khách gửi "simple request" (text/plain, token trong body, không preflight) để chắc tới nơi.
        if (!tok && body && typeof body.token === 'string') tok = body.token;
      }
      const user = await verifyUser(tok, env, Math.floor(now / 1000));
      if (!user) fail(401, 'auth');
      if (req.method === 'POST' && overRate(user.email, now)) fail(429, 'rate'); // P1: trần ghi mỗi email
      if (req.method === 'GET' && url.pathname.startsWith('/karaoke/') && karaRate(user.email, now)) fail(429, 'rate'); // trần GET karaoke mỗi email
      return json(await route(req, env, user, now, body ?? {}), 200, h);
    } catch (e) {
      if (e instanceof Http) return json({ error: e.code, ...e.extra }, e.status, h);
      if (isKErr(e)) return json({ error: e.code }, e.status, h);
      if (isQErr(e)) return json({ error: e.code, ...e.extra }, e.status, h);
      if (e?.farm) return json({ error: e.code, ...e.extra }, e.status, h); // FarmErr (src/farm.js)
      if (e?.wish) return json({ error: e.code, ...e.extra }, e.status, h); // WishErr (src/wish.js)
      if (e?.gift) return json({ error: e.code, ...e.extra }, e.status, h); // GiftErr (src/gift.js)
      if (e?.snow) return json({ error: e.code, ...e.extra }, e.status, h); // SnowErr (src/snow.js)
      console.error(e);
      return json({ error: 'server' }, 500, h);
    }
  },
  // Hai cron: '0 17 * * *' (00:00 VN, daily) và TOP3_CRON '0 14 * * THU' (thứ Năm 21:00 VN, chốt top 3 tuần). Phân biệt bằng event.cron.
 // (06/11) Bỏ cron thứ Sáu (chủ sản phẩm bỏ lưới 12:00 danh hiệu); cron trao bù '30 * 5-8 11 *' đã xong.
  // TOP3.backfill.cron (chốt bù 30/10, đã gỡ khỏi wrangler) còn nhánh nhưng không có trong wrangler.
  async scheduled(ev, env, ctx) { const top3 = ev?.cron === TOP3_CRON ? top3Settle : ev?.cron === TOP3.backfill.cron ? top3Backfill : null; ctx.waitUntil(top3 ? top3(env, nowOf(env)).then((r) => console.log('[top3]', JSON.stringify({ day: r.day, skipped: r.skipped, paid: r.paid?.length, gym: r.gym?.skipped || r.gym?.length || r.gym?.gym?.length, gymError: r.gymError, co: r.co?.skipped || (r.co?.co && Object.keys(r.co.co)), coError: r.coError, newWallet: r.newWallet?.length, resets: r.resets?.length, resetError: r.resetError, week: r.week && Object.keys(r.week.games || {}), weekError: r.weekError, pending: r.pending, pendingError: r.pendingError, finalAt: r.finalAt }))) : daily(env)); },
};
