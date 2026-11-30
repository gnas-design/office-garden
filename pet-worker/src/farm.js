// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🌾 Nông Trại Vui Vẻ, đợt 1; gameflow.
// Điều kiện bảo mật, thiết kế 9.5 và vận hành ghi tại chỗ.
// index.js chỉ import() lười file này khi đường dẫn bắt đầu bằng /farm/ (hoặc /admin/farm-event) và ở cron 00:00.
// Luật tất định dùng chung máy khách: src/farm/rules.js. Máy khách chỉ gửi ý định (luống, cây, món + số lượng); giá, ★, ngày, điểm do Worker tính.
// Mỗi POST ghi tối đa MỘT db.batch; mọi UPDATE farm_users / farm_plots / players kèm `ver = ?` + GUARD: bị ghi chen thì cả batch lùi, đọc lại, tính lại.
// 🪷 chỉ ở ví Công Đức (players.balance + ledger), mỗi request có 🪷 đúng MỘT dòng sổ; không có ví thứ hai (bỏ farm_users.coins).
import { HOUR, DAY, vnDay, addWorkHours } from './time.js';
import { isTester } from './testers.js';
import * as F from '../../src/farm/rules.js';
import { openAt } from './farmDung.js'; // giờ mở đợt để chung với hốt phân
export { openAt };

const R = F.R;
const GUARD = 'INSERT INTO txn_guard(ok) SELECT 0 WHERE changes() = 0';
const J = (s, d) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };
export class FarmErr extends Error { constructor(status, code, extra) { super(code); this.status = status; this.code = code; this.extra = extra; this.farm = true; } }
const fail = (status, code, extra) => { throw new FarmErr(status, code, extra); };
const isConflict = (e) => /CHECK constraint failed: ok = 1/.test(String(e?.message || e));
const isUnique = (e, t) => new RegExp(`UNIQUE constraint failed: ${t}`).test(String(e?.message || e));
const okAid = (s) => typeof s === 'string' && s.length >= 8 && s.length <= 64;
const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const TRIES = 2; // mỗi lần thử ≈ 6 câu đọc + ≤ 22 câu ghi: 2 lần vẫn dưới 50 truy vấn / lần gọi (D1 Free)
const backoff = () => new Promise((r) => setTimeout(r, 15 + Math.random() * 60));
const PLOTS_OPEN = 12; // đợt 1: 2 làng × 6 ruộng = 12 suất (1–6 Làng Giếng Đình, 7–12 Làng Bờ Tre; thiết kế chỉnh hình v1)
const POST_DAY_MAX = 2000; // trần POST / ngày / email cho /farm/*: bỏ trần 400 cho người chơi thật; giữ 2.000 chỉ để chặn spam đốt hạn mức ghi D1 Free (không phải trần 🪷)

// ---------- Cấu hình env (kẹp, sai thì mặc định) ----------
const clampNum = (v, a, b, d) => { const n = Number(v); return Number.isFinite(n) && n >= a && n <= b ? n : d; };
export const sellMult = (env) => clampNum(env?.FARM_SELL_MULT, 0.2, 3, 1); // bảo mật 9.5 số 7: kẹp 0,2–3
export const sellDayMax = (env) => clampNum(env?.FARM_SELL_DAY_MAX, 0, 100_000, 500); // van an toàn 500 🪷 / người / ngày
// 🧹 Dọn dẹp giùm: van tắt hẳn + trần / người / ngày (0 = không giới hạn, mặc định).
const cleanOff = (env) => String(env?.FARM_CLEAN_OFF || '') === '1';
export const poopSellDayMax = (env) => clampNum(env?.FARM_POOP_SELL_DAY_MAX, 0, 10_000, R.poopSellDay); // van bán phân / người / ngày
export const cleanDayMax = (env) => clampNum(env?.FARM_CLEAN_DAY_MAX, 0, 10_000, 0);
export const pickDayMax = (env) => clampNum(env?.FARM_PICK_DAY_MAX, 0, 10_000, 0); // van hái giùm: số luống / người / ngày (0 = không giới hạn, mặc định)
// 💧🐛 Tưới / bắt sâu giùm +1 🪷 mỗi lần (thiết kế qua-len-cap): van khẩn cấp số 🪷 / người / ngày từ hai việc này (0 = không giới hạn, mặc định).
// Vượt van thì vẫn giúp được, chỉ 0 🪷 (không ghi sổ, không cộng ví).
export const aidDayMax = (env) => clampNum(env?.FARM_AID_DAY_MAX, 0, 10_000, 0);
const shopOff = (env) => String(env?.FARM_SHOP_OFF || '') === '1'; // tắt chợ / tiệm khi có lỗi
// Giờ mở đợt: openAt ở farmDung.js (sai định dạng ⇒ đóng).
// trước giờ mở chỉ người thử prod được vào: admin, hoặc FARM_EARLY (phân cách dấu phẩy, mặc định 'SangLN').
// mục có '@' khớp email đầy đủ (không phân biệt hoa thường), còn lại khớp tên đăng nhập CHÍNH XÁC (phân biệt hoa thường), không khớp một phần.
export const earlyOk = (env, u) => !!u?.admin || String(env?.FARM_EARLY ?? 'SangLN').split(',').map((s) => s.trim()).filter(Boolean)
  .some((x) => (x.includes('@') ? x.toLowerCase() === String(u?.email || '').toLowerCase() : x === String(u?.name || '')));
const closedFor = (env, u, now) => openAt(env) > now && !earlyOk(env, u);

// ---------- Event admin (kv 'farm-event', cache 60 s trong isolate, vận hành: không thêm truy vấn mỗi request) ----------
let EVT = { at: -1e15, v: null };
async function eventOf(db, now) {
  if (now - EVT.at > 60_000) EVT = { at: now, v: J((await db.prepare("SELECT v FROM kv WHERE k = 'farm-event'").first())?.v, null) };
  return EVT.v && EVT.v.until > now ? EVT.v : null;
}

// ---------- Đọc hàng ----------
function freshHelps(h0, today) {
  const h = h0 || {};
  // water: các ruộng đã tưới giùm hôm nay (không trùng, ≤ 12; nhiệm vụ #23 đọc độ dài) · waterN / bugs: số lần tưới / bắt sâu giùm · aidLotus: 🪷 từ hai việc đó (van FARM_AID_DAY_MAX)
  if (h.day === today) return { pts: 0, posts: 0, sell: 0, picks: 0, cleans: 0, poopSell: 0, water: [], waterN: 0, bugs: 0, aidLotus: 0, aids: [], ...h };
  return { day: today, pts: 0, posts: 0, sell: 0, picks: 0, cleans: 0, poopSell: 0, water: [], waterN: 0, bugs: 0, aidLotus: 0, aids: (h.aids || []).slice(-20) };
}
const userRow = (r, now) => (r ? { ...r, helps: freshHelps(J(r.helps, {}), vnDay(now)) } : null);
const getUser = async (db, email, now) => userRow(await db.prepare('SELECT * FROM farm_users WHERE email = ?').bind(email).first(), now);
async function ensureUser(db, user, now) {
  let u = await getUser(db, user.email, now);
  if (!u) { await db.prepare('INSERT OR IGNORE INTO farm_users (email, name, seen_at, created_at) VALUES (?, ?, ?, ?)').bind(user.email, user.name, now, now).run(); u = await getUser(db, user.email, now); }
  u.name = user.name;
  return u;
}
function plotRow(r, cells) {
  if (!r) return null;
  let beds = J(r.beds, []);
  if (!Array.isArray(beds) || beds.length !== R.cells) beds = Array.from({ length: R.cells }, () => F.emptyBed(0));
  if (cells != null) beds = beds.map((b, i) => (F.isOpen(cells, i) && !b.o ? { ...b, o: 1 } : b));
  if (r.plot != null) beds = beds.map((b, i) => ({ ...b, pc: 0, sd: (r.plot - 1) * R.cells + i })); // sd: khoá hash sâu của luống; pc: 0 = bỏ pet Vui ≥ 40 tự bắt sâu, xoá cờ cũ đã lưu
  return { ...r, beds, meta: J(r.meta, {}) };
}
const plotOf = async (db, email, cells) => plotRow(await db.prepare('SELECT * FROM farm_plots WHERE email = ?').bind(email).first(), cells);
const plotAt = async (db, n) => plotRow(await db.prepare('SELECT * FROM farm_plots WHERE plot = ?').bind(n).first());
const invOf = async (db, email) => new Map((await db.prepare('SELECT item, n FROM farm_inv WHERE email = ?').bind(email).all()).results.map((r) => [r.item, r.n]));
const walletOf = (db, email) => db.prepare('SELECT balance, ver FROM players WHERE email = ?').bind(email).first();
// Người chưa có dòng players (chưa vào Vườn Pet): tạo dòng ví 0 🪷 (INSERT OR IGNORE, như GET /garden), không báo lỗi.
async function ensureWallet(db, user, now) {
  let w = await walletOf(db, user.email);
  if (!w) { await db.prepare('INSERT OR IGNORE INTO players (email, name, seen_at, created_at) VALUES (?, ?, ?, ?)').bind(user.email, user.name, now, now).run(); w = await walletOf(db, user.email); }
  return w;
}

// ---------- Câu ghi ----------
const U_COLS = ['name', 'xp', 'lv', 'cells', 'gift', 'helps', 'robot_from', 'robot_until', 'robot_calc_at', 'seen_at', 'read_at', 'plot_moved_at'];
const ser = (v) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : v ?? null);
const updUser = (db, u) => [db.prepare(`UPDATE farm_users SET ${U_COLS.map((c) => `${c} = ?`).join(', ')}, ver = ver + 1 WHERE email = ? AND ver = ?`).bind(...U_COLS.map((c) => ser(u[c])), u.email, u.ver), db.prepare(GUARD)];
// Tóm tắt công khai cho GET /farm/map: ghi cùng batch mỗi lần ruộng đổi. Luống gọn: chỉ trường cần để vẽ (bỏ d, fed).
function summaryOf(P, owner, now) {
  if (!P.email || !owner) return {};
  const rob = owner.robot_until > now ? [owner.robot_from, owner.robot_until] : null;
  return { n: owner.name, lv: owner.lv, cells: owner.cells, rob, hold: P.hold_until || null, beds: P.beds.map(F.compactBed) };
}
const updPlot = (db, P, owner, now) => [db.prepare('UPDATE farm_plots SET email = ?, claimed_at = ?, hold_until = ?, beds = ?, meta = ?, summary = ?, ver = ver + 1 WHERE plot = ? AND ver = ?')
  .bind(P.email, P.claimed_at, P.hold_until, JSON.stringify(P.beds), JSON.stringify(P.meta || {}), JSON.stringify(summaryOf(P, owner, now)), P.plot, P.ver), db.prepare(GUARD)];
const ledger = (db, email, kind, amount, ref, now, note = null) => db.prepare('INSERT INTO ledger (email, kind, amount, ref, day, at, note) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(email, kind, amount, ref, vnDay(now), now, note);
const pay = (db, email, w, amount) => [db.prepare('UPDATE players SET balance = balance + ?, ver = ver + 1 WHERE email = ? AND ver = ?').bind(amount, email, w.ver), db.prepare(GUARD)];
const logRow = (db, now, email, act, crop, n, lotus, other) => db.prepare('INSERT INTO farm_log (at, email, "do", crop, n, lotus, other) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(now, email, act, crop ?? null, n | 0, lotus | 0, other == null ? null : JSON.stringify(other));

// Một lần ghi: gom thay đổi kho (theo email), điểm (theo email + kỳ), rồi xuất câu.
function newTx() { return { inv: new Map(), sc: new Map() }; }
const invAdd = (T, email, item, d) => { if (!d) return; let m = T.inv.get(email); if (!m) T.inv.set(email, (m = new Map())); m.set(item, (m.get(item) || 0) + d); };
const invHave = (T, inv, email, item) => (inv.get(item) || 0) + (T.inv.get(email)?.get(item) || 0);
function invStmts(db, T) {
  const out = [];
  for (const [email, m] of T.inv) for (const [item, d] of m) {
    // trừ kho bằng `n >= ?` + GUARD cùng batch: hai tab bán / gieo cùng lúc thì một bên lùi cả batch (không bán lặp, không âm kho).
    if (d < 0) out.push(db.prepare('UPDATE farm_inv SET n = n - ? WHERE email = ? AND item = ? AND n >= ?').bind(-d, email, item, -d), db.prepare(GUARD));
    else if (d > 0) out.push(db.prepare('INSERT INTO farm_inv (email, item, n) VALUES (?, ?, ?) ON CONFLICT(email, item) DO UPDATE SET n = n + excluded.n').bind(email, item, d));
  }
  return out;
}
function scoreStmts(db, T) {
  return [...T.sc.values()].map((s) => db.prepare('INSERT INTO farm_score (email, period, pts, harvests, stars3) VALUES (?, ?, ?, ?, ?) ON CONFLICT(email, period) DO UPDATE SET pts = pts + excluded.pts, harvests = harvests + excluded.harvests, stars3 = stars3 + excluded.stars3')
    .bind(s.email, s.period, s.pts, s.n, s.s3));
}
// Cộng điểm (= XP) cho u, trần R.dayCap (1.500) điểm thu / ngày (vượt vẫn thu, chỉ không cộng điểm). Kỳ tuần / mùa theo lúc thu `at`.
function award(T, u, pts, at, { harvest = 1, s3 = 0 } = {}, ev = null) {
  const room = Math.max(0, R.dayCap - u.helps.pts), got = Math.max(0, Math.min(pts, room));
  u.helps.pts += got;
  u.xp += Math.round(got * (ev?.xp || 1)); u.lv = F.levelOf(u.xp).lv;
  for (const period of [F.weekKey(at), F.seasonKey(at)]) {
    const k = `${u.email}|${period}`, s = T.sc.get(k) || { email: u.email, period, pts: 0, n: 0, s3: 0 };
    s.pts += got; s.n += harvest; s.s3 += s3; T.sc.set(k, s);
  }
  if (got) RANK.clear();
  return got;
}
// Quả hiếm từ không khí: quay bằng số ngẫu nhiên của Worker lúc ghi, đúng một lần cho mỗi lần thu (khoá theo ver ruộng: batch lùi thì kết quả bỏ).
const rareRoll = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 2 ** 32 < F.RARE.cavang.p; };
// 🌟 Hạt Công Đức ra thêm (thiết kế 3.3): quay crypto đúng lúc thu (dù ai thu), mỗi lần thử batch quay lại, chỉ bản commit có hiệu lực. Test tiêm RNG qua _test.setMeritRoll.
let meritRoll = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 2 ** 32 < F.MERIT_EXTRA_P; };
// ledger UNIQUE(kind, ref): chủ thu (act) và bạn hái (visit) cùng kind farm_merit + ref ⇒ chặn race hai đường.: ref KHÔNG chứa email chủ
// (GET /wallet trả cả ref cho người hái); <ruộng>:<luống>:<mốc gieo> vẫn duy nhất (mỗi lứa một mốc gieo).
const meritRef = (plot, i, b) => `${plot}:${i}:${b.p}`;
const PICK_BEDS_MAX = 6; // tối đa 6 luống / lần hái giùm (máy gửi 1 luống / lần), giữ số câu ghi mỗi batch thấp
const MERIT_PICK_MAX = 4; // mỗi Cây Công Đức thêm 3 câu ghi; tối đa 4 cây / lần hái (dưới trần 50 truy vấn / lần gọi D1 Free), quá thì 409 cả request
// Cộng ví chủ không khoá ver (Vườn Pet đổi ví liên tục) + GUARD dòng players phải có (không ghi sổ khống).
const payNoVer = (db, email, amount) => [db.prepare('UPDATE players SET balance = balance + ?, ver = ver + 1 WHERE email = ?').bind(amount, email), db.prepare(GUARD)];
const robWin = (u) => (u?.robot_from && u?.robot_until ? [u.robot_from, u.robot_until] : null);

// ---------- 🤖 Rô-bốt: mô phỏng lười từ robot_calc_at tới min(now, robot_until) (bảo mật 9.5 số 5: mốc ghi cùng batch, không chạy hai lần) ----------
function robotRun(T, P, owner, inv, now, ev) {
  const rob = robWin(owner);
  if (!rob || !P) return null;
  const from = Math.max(owner.robot_calc_at || rob[0], rob[0]), to = Math.min(now, rob[1]);
  if (!(to > from)) return null;
  const rep = { harvest: 0, pts: 0, rare: 0, items: {}, water: 0, bug: 0, fert: 0, poop: 0 };
  // Win KHÔNG gieo (bỏ gieo lại). Win đi tuần mỗi giờ (mốc from, from + 1 giờ, …, to) và làm đúng việc người chơi làm, cùng hàm luật
  // thu luống chín (như cũ) · 🐛 bắt sâu khi đang lớn, chỉ khi sâu đã nở ≥ 15 phút (t ≥ gb + F.BIN_AID_DELAY, F.catchPest)
  // 💧 tưới luống đang lớn khi đất đã khô ≥ 15 phút (t ≥ w + F.BIN_AID_DELAY; F.boostOf 'water' + ẩm 18 giờ, y như /farm/act 'water')
  // · 💩 bón luống đang lớn chưa bón vụ này (fed = 0; F.boostOf 'fert') và bón lót đất đã cày nghỉ xong (s = 3), mỗi lần đúng R.fertCost phân, lấy 'fert' trước rồi 'poop';
  // kho không đủ R.fertCost thì không bón (y như /farm/act 'fert': cùng boostOf, giờ chờ fa, fed, bón lót). Không mua hạt / phân, không cày (tốn 🪷), không cộng 🪷.
  // 15 phút đầu sau khi sâu nở / đất khô để chủ / bạn bè làm (bạn bè +1 🪷); Win đi tuần mỗi giờ nhưng dừng thêm đúng mốc + 15 phút (mốc = max(mốc + 15 phút, from), như thu).
  const fertTake = () => {
    const a1 = invHave(T, inv, owner.email, 'fert'), a2 = invHave(T, inv, owner.email, 'poop');
    if (a1 + a2 < R.fertCost) return false;
    const k1 = Math.min(a1, R.fertCost); if (k1) invAdd(T, owner.email, 'fert', -k1); if (R.fertCost - k1) invAdd(T, owner.email, 'poop', -(R.fertCost - k1));
    rep.fert++; rep.poop += R.fertCost; return true;
  };
  P.beds = P.beds.map((b0) => {
    if (!b0.o || (!b0.c && b0.s !== 3) || F.isMerit(b0.c)) return b0; // Win không đụng Cây Công Đức (không thu, không bắt sâu)
    let b = b0, t = from; const D = F.BIN_AID_DELAY;
    for (let guard = 0; guard < 400; guard++) {
      if (!b.c) { // luống trống: chỉ bón lót đất đã cày (s = 3) khi hết giờ nghỉ
        if (b.s !== 3) break;
        const at = Math.max(t, b.ru);
        if (at > to) break;
        if (fertTake()) b = { ...b, s: 0, ru: 0, f: at + R.fertMs };
        break;
      }
      b = F.settle(b, t, rob);
      if (b.x) break;
      if (b.r != null) { // chín: thu sau F.BIN_HARVEST_DELAY kể từ mốc chín (15 phút đầu để bạn bè thu hộ); chín trước khi rô-bốt tới thì thu lúc bắt đầu tính
        const ht = Math.max(b.r + F.BIN_HARVEST_DELAY, from);
        if (ht > to) break; // chưa đủ 15 phút: để lần tính sau (robot_calc_at = to, lần sau from ≥ to vẫn tính lại mốc này)
        const hv = F.harvestOf(b, ht, true);
        if (hv.keep <= 0) break;
        const crop = b.c;
        invAdd(T, owner.email, `c:${crop}`, hv.q); rep.items[crop] = (rep.items[crop] || 0) + hv.q;
        rep.pts += award(T, owner, hv.pts, ht, { s3: hv.stars.n === 3 ? 1 : 0 }, ev); rep.harvest++;
        if (rareRoll()) { invAdd(T, owner.email, 'c:cavang', 10); rep.rare++; }
        b = F.afterHarvest(b, ht);
        if (!b.c) break; // không gieo lại
        t = Math.max(ht, t); continue; // dâu tây còn lứa: chăm tiếp
      }
      // đang lớn: chăm tại t
      if (b.gb && t >= b.gb + D) { const cp = F.catchPest(b, t, rob); if (cp) { b = cp; rep.bug++; } }
      if (t >= b.w + D) { const bo = F.boostOf(b, t, 'water', rob); b = { ...bo.b, w: Math.max(bo.b.w, t + R.wetMs) }; rep.water++; }
      if (!b.fed && b.r == null) { const fb = F.boostOf(b, t, 'fert', rob); if (!fb.wait && fertTake()) b = { ...fb.b, f: t + R.fertMs, fed: fb.b.r == null ? fb.b.fed + 1 : fb.b.fed }; }
      if (t >= to) { b = F.settle(b, to, rob); if (b.r != null && b.r <= to) continue; break; }
      let nx = Math.min(t + HOUR, to); // lượt tuần kế; dừng sớm hơn đúng mốc khô + 15 phút / sâu nở + 15 phút
      if (b.w + D > t) nx = Math.min(nx, b.w + D);
      if (b.gb && b.gb + D > t) nx = Math.min(nx, b.gb + D);
      else if (!b.gb) { let s = F.settle(b, nx, rob); if (s.r != null) s = F.settle(b, Math.max(t, s.r - 1), rob); if (s.gb && s.gb + D > t && s.gb + D < nx) nx = s.gb + D; } // chín trước nx thì settle xoá gb: xem sâu ngay trước mốc chín
      t = nx;
    }
    return b;
  });
  owner.robot_calc_at = to;
  return rep;
}
// Win có làm gì không (để quyết định có ghi hay không).
const robotDid = (rep) => !!(rep && (rep.harvest || rep.water || rep.bug || rep.fert));

// ---------- Hiển thị ----------
async function inboxOf(db, email, now) {
  const since = now - 14 * DAY;
  const inbox = (await db.prepare('SELECT id, at, kind, from_name, crop, n, q, beds, pts, line FROM farm_inbox WHERE to_email = ? AND at > ? ORDER BY at DESC LIMIT 20').bind(email, since).all()).results;
  return { inbox }; // chủ ruộng chỉ nhận thông báo, không trả lời
}
function viewMe(u, P, inv, w, now, ev, env) {
  const L = F.levelOf(u.xp), today = vnDay(now), pd = inv.get(`pd:${today}`) || 0;
  return {
    now, season: F.seasonOf(now), seasonKey: F.seasonKey(now), seasonEnd: F.seasonEnd(now), weekClose: F.weekClose(now),
    me: { name: u.name, xp: u.xp, lv: L.lv, into: L.into, need: L.need, max: !!L.max, lvg: (u.lvg || 0) >>> 0, cells: u.cells, gift: !!u.gift,
      robot: robWin(u) && u.robot_until > now ? { from: u.robot_from, until: u.robot_until } : null, readAt: u.read_at, movedAt: u.plot_moved_at,
      today: { pts: u.helps.pts, cap: R.dayCap, sell: u.helps.sell, sellMax: sellDayMax(env), picks: u.helps.picks, water: u.helps.water.length, waterN: u.helps.waterN || 0, bugs: u.helps.bugs || 0, aidLotus: u.helps.aidLotus || 0, aidMax: aidDayMax(env), posts: u.helps.posts, dung: Math.min(R.dungDay, Math.floor(pd / R.dungPer)), dungRaw: pd, poopSell: u.helps.poopSell || 0, poopSellMax: poopSellDayMax(env) } },
    plot: P ? { plot: P.plot, hold: P.hold_until || null, beds: P.beds, wateredBy: P.meta?.day === today ? P.meta.wateredBy || null : null } : null,
    inv: Object.fromEntries([...inv].filter(([k, n]) => n > 0 && !k.startsWith('pd:'))),
    balance: w?.balance ?? 0, wallet: !!w,
    event: ev ? { name: ev.name || '', xp: ev.xp || 1, cell: ev.cell || 0, sell: ev.sell || 1, until: ev.until } : null,
    cfg: { cell: F.cellCfg(env), sellMult: sellMult(env), shopOff: shopOff(env), open: openAt(env) },
  };
}

// ---------- Trần POST / ngày: đếm trong isolate (chặn nhanh) + đếm trong farm_users.helps.posts (đúng cả khi nhiều isolate) ----------
const postDay = new Map();
function overDay(email, now) {
  const day = vnDay(now); let r = postDay.get(email);
  if (!r || r.day !== day) postDay.set(email, (r = { day, n: 0 }));
  if (postDay.size > 2000) postDay.clear();
  return ++r.n > POST_DAY_MAX;
}
const tooMany = () => fail(429, 'het-luot-ngay', { msg: 'Hôm nay làm ruộng đủ rồi, mai tiếp nhé' });
// Ghi chung: aid chống gửi lại + trần ngày + mốc vào gần nhất.
function touch(u, aid, now) {
  if (u.helps.posts >= POST_DAY_MAX) tooMany();
  u.helps.posts++; u.seen_at = now;
  if (aid) u.helps.aids = [...u.helps.aids, aid].slice(-20);
}

// Chạy fn với thử lại khi bị ghi chen (ver / GUARD). fn trả { stmts, out } hoặc giá trị trả thẳng (không ghi).
async function run(db, fn, map = null) {
  for (let attempt = 0; attempt < TRIES; attempt++) {
    if (attempt) await backoff();
    const r = await fn(attempt);
    if (!r?.stmts) return r;
    try { await db.batch(r.stmts); RANK_MAP.at = 0; return typeof r.out === 'function' ? await r.out() : r.out; } catch (e) {
      const m = map?.(e); if (m !== undefined) return typeof m === 'function' ? await m() : m;
      if (isConflict(e) && attempt < TRIES - 1) continue;
      if (isConflict(e)) fail(409, 'busy');
      throw e;
    }
  }
}

// 💩 Kho phân chung của Chợ làng: bảng farm_stock (0016); chưa có bảng thì coi như 0.
async function stockPoop(db) { try { return (await db.prepare("SELECT n FROM farm_stock WHERE item = 'poop'").first())?.n || 0; } catch { return 0; } }

// ---------- GET /farm/me ----------
async function me(env, user, now) {
  const db = env.DB, ev = await eventOf(db, now);
  let u = await ensureUser(db, user, now), P = await plotOf(db, u.email, u.cells);
  // Rô-bốt đang làm mà lần tính cuối đã cũ > 30 phút: ghi một lần để "Trong lúc bạn vắng" và bảng điểm đúng (≤ 2 lần / giờ / người, chỉ khi thuê).
  if (P && u.robot_until && Math.min(now, u.robot_until) - (u.robot_calc_at || u.robot_from) > 30 * 60_000) {
    await run(db, async (attempt) => {
      if (attempt) { u = await ensureUser(db, user, now); P = await plotOf(db, u.email, u.cells); }
      const inv = await invOf(db, u.email), T = newTx(), rep = robotRun(T, P, u, inv, now, ev);
      if (!rep) return null;
      return { stmts: [...updUser(db, u), ...updPlot(db, P, u, now), ...invStmts(db, T), ...scoreStmts(db, T), logRow(db, now, u.email, 'robot', null, rep.harvest, 0, { pts: rep.pts, water: rep.water, bug: rep.bug, fert: rep.fert, poop: rep.poop })], out: null };
    }).catch((e) => { if (!(e instanceof FarmErr)) throw e; });
    u = await getUser(db, u.email, now); u.name = user.name; P = await plotOf(db, u.email, u.cells);
  }
  const [inv, w] = await Promise.all([invOf(db, u.email), walletOf(db, u.email)]);
  const out = { ...viewMe(u, P, inv, w, now, ev, env), ...(await inboxOf(db, u.email, now)), stock: { poop: await stockPoop(db) } }; // kho phân chung của Chợ làng
  if (!P) { // chưa có ruộng: vị trí hàng chờ
    const q = (await db.prepare('SELECT email FROM farm_queue ORDER BY at').all()).results.map((r) => r.email);
    out.queue = { size: q.length, pos: q.indexOf(u.email) + 1 || null };
  }
  out.tester = isTester(u.email);
  return out;
}

// ---------- GET /farm/map (1 dòng tóm tắt / ruộng, cache MAP_CACHE_MS trong isolate) ----------
// thử 3 s (khớp FARM_MAP_REFRESH_MS ở src/farm/index.js); trước 60 s. Đổi theo kết quả vận hành đo hạn mức D1 (mỗi lần hết cache = 2 câu đọc).
const MAP_CACHE_MS = 3_000;
let RANK_MAP = { at: 0, rows: null, queue: 0 };
async function map(env, user, now) {
  const db = env.DB;
  if (!RANK_MAP.rows || now - RANK_MAP.at > MAP_CACHE_MS) {
    const rows = (await db.prepare('SELECT plot, wave, email, hold_until, summary FROM farm_plots WHERE plot <= ? ORDER BY plot').bind(PLOTS_OPEN).all()).results;
    const q = await db.prepare('SELECT COUNT(*) AS c FROM farm_queue').first();
    RANK_MAP = { at: now, rows, queue: q?.c || 0 };
  }
  const meEmail = user.email;
  return {
    now, queue: RANK_MAP.queue, open: openAt(env),
    plots: RANK_MAP.rows.map((r) => {
      const s = J(r.summary, {}), held = !!(r.email && r.hold_until && r.hold_until > now);
      const expired = !!(r.email && r.hold_until && r.hold_until <= now); // giữ chỗ quá 48 giờ làm việc chưa gieo: ai cũng nhận được (tính lười)
      return { plot: r.plot, wave: r.wave, free: !r.email || expired, held, mine: r.email === meEmail, ...s };
    }),
  };
}

// ---------- GET /farm/rank?k=week|season (đọc farm_score, cache 5 phút) ----------
const RANK = new Map();
async function rank(env, user, now, k) {
  if (k !== 'week' && k !== 'season') fail(400, 'bad');
  const db = env.DB, period = k === 'week' ? F.weekKey(now) : F.seasonKey(now);
  let c = RANK.get(period);
  if (!c || now - c.at > 300_000) {
    const rows = (await db.prepare('SELECT s.email, s.pts, s.harvests, s.stars3, u.name, u.lv FROM farm_score s LEFT JOIN farm_users u ON u.email = s.email WHERE s.period = ? AND s.harvests > 0 ORDER BY s.pts DESC LIMIT 100').bind(period).all()).results
      .filter((r) => !isTester(r.email));
    c = { at: now, rows }; RANK.set(period, c);
  }
  const i = c.rows.findIndex((r) => r.email === user.email), mine = i >= 0 ? c.rows[i] : null;
  return {
    now, k, period, closeAt: k === 'week' ? F.weekClose(now) : F.seasonEnd(now),
    top: c.rows.slice(0, 50).map((r, j) => ({ rank: j + 1, name: r.name || r.email.split('@')[0], lv: r.lv || 1, pts: r.pts, n: r.harvests, s3: r.stars3, me: r.email === user.email })),
    me: mine ? { rank: i + 1, pts: mine.pts, above: i > 0 ? { name: c.rows[i - 1].name || c.rows[i - 1].email.split('@')[0], gap: c.rows[i - 1].pts - mine.pts + 1 } : null, lead: i === 0 && c.rows[1] ? mine.pts - c.rows[1].pts : null } : null,
  };
}

// ---------- POST /farm/claim { aid, plot } ----------
async function claim(env, user, now, b) {
  const db = env.DB;
  if (!okAid(b?.aid) || !int(b.plot, 1, PLOTS_OPEN)) fail(400, 'bad');
  if (isTester(user.email)) fail(409, 'test'); // tài khoản thử không chiếm ruộng thật (Xóm Thử làm sau)
  if (!user.member) fail(403, 'member');
  await ensureWallet(db, user, now);
  return run(db, async () => {
    const u = await ensureUser(db, user, now);
    if (u.helps.aids.includes(b.aid)) return { now, dup: true };
    if (await plotOf(db, u.email)) fail(409, 'da-co-ruong');
    if (u.plot_moved_at && now < u.plot_moved_at + R.leaveWaitMs) fail(409, 'cho-7-ngay', { until: u.plot_moved_at + R.leaveWaitMs });
    const P = await plotAt(db, b.plot);
    if (!P) fail(404, 'plot');
    if (P.email) { // đã có người: nhận lại được khi giữ chỗ quá hạn chưa gieo, hoặc chủ bỏ hoang 45 ngày (tính lúc nhận, không cron)
      const held = P.hold_until && P.hold_until <= now && !P.beds.some((x) => x.c);
      const owner = held ? null : await getUser(db, P.email, now);
      if (!held && !(owner && owner.seen_at < now - R.abandonMs)) fail(409, 'co-chu');
    }
    touch(u, b.aid, now);
    const T = newTx();
    if (!u.gift) { for (const [item, n] of Object.entries(R.gift)) invAdd(T, u.email, item, n); u.gift = 1; } // quà khởi nghiệp một lần (đồ, không 🪷)
    Object.assign(P, { email: u.email, claimed_at: now, hold_until: addWorkHours(now, R.holdWorkH), meta: {}, beds: Array.from({ length: R.cells }, (_, i) => F.emptyBed(F.isOpen(u.cells, i))) });
    const stmts = [...updPlot(db, P, u, now), ...updUser(db, u), ...invStmts(db, T), db.prepare('DELETE FROM farm_queue WHERE email = ?').bind(u.email), logRow(db, now, u.email, 'claim', null, P.plot, 0)];
    return { stmts, out: async () => ({ ok: true, plot: P.plot, gift: u.gift ? R.gift : null, ...(await me(env, user, now)) }) };
  }, (e) => (isUnique(e, 'farm_plots.email') ? fail(409, 'da-co-ruong') : undefined));
}

// ---------- POST /farm/leave { aid, confirm: true } ----------
async function leave(env, user, now, b) {
  const db = env.DB;
  if (!okAid(b?.aid) || b.confirm !== true) fail(400, 'bad');
  return run(db, async () => {
    const u = await ensureUser(db, user, now), P = await plotOf(db, u.email);
    if (!P) fail(409, 'chua-co-ruong');
    touch(u, b.aid, now); u.plot_moved_at = now;
    Object.assign(P, { email: null, claimed_at: null, hold_until: null, beds: [], meta: {} });
    return { stmts: [...updPlot(db, P, null, now), ...updUser(db, u), logRow(db, now, u.email, 'leave', null, P.plot, 0)], out: async () => ({ ok: true, ...(await me(env, user, now)) }) };
  });
}

// ---------- POST /farm/queue { join } ----------
async function queue(env, user, now, b) {
  const db = env.DB;
  if (b?.join) {
    if (isTester(user.email)) fail(409, 'test');
    if (await plotOf(db, user.email)) fail(409, 'da-co-ruong');
    const free = await db.prepare('SELECT COUNT(*) AS c FROM farm_plots WHERE plot <= ? AND (email IS NULL OR (hold_until IS NOT NULL AND hold_until <= ?))').bind(PLOTS_OPEN, now).first();
    if (free?.c > 0) fail(409, 'con-ruong');
    await db.prepare('INSERT OR IGNORE INTO farm_queue (email, at) VALUES (?, ?)').bind(user.email, now).run();
  } else await db.prepare('DELETE FROM farm_queue WHERE email = ?').bind(user.email).run();
  RANK_MAP.at = 0;
  const q = (await db.prepare('SELECT email FROM farm_queue ORDER BY at').all()).results.map((r) => r.email);
  return { now, ok: true, queue: { size: q.length, pos: q.indexOf(user.email) + 1 || null } };
}

// ---------- POST /farm/act { aid, acts: [{ do, i, c? }], buy? } ----------
// do: plant | water | harvest | fert | clear | plow | bug. buy: thiếu hạt / phân thì mua luôn bằng 🪷 trong CÙNG request ("Gieo lại hết"):
// mọi khoản (hạt, phân, cày bừa) gộp MỘT dòng sổ farm_buy ref '<email>:<aid>'.
const DOS = new Set(['plant', 'water', 'harvest', 'fert', 'clear', 'plow', 'bug']);
async function act(env, user, now, b) {
  const db = env.DB;
  if (!okAid(b?.aid) || !Array.isArray(b.acts) || !b.acts.length || b.acts.length > 32) fail(400, 'bad');
  for (const a of b.acts) if (!a || !DOS.has(a.do) || !int(a.i, 0, R.cells - 1) || (a.do === 'plant' && !Object.hasOwn(F.CROPS, a.c) && !F.isMerit(a.c))) fail(400, 'bad');
  const ev = await eventOf(db, now);
  return run(db, async () => {
    const u = await ensureUser(db, user, now), P = await plotOf(db, u.email, u.cells);
    if (!P) fail(409, 'chua-co-ruong');
    if (u.helps.aids.includes(b.aid)) return { now, dup: true, ...(await me(env, user, now)) };
    const [inv, w0] = await Promise.all([invOf(db, u.email), walletOf(db, u.email)]);
    const T = newTx(), robot = robotRun(T, P, u, inv, now, ev), rob = robWin(u), results = [], harvests = [];
    let cost = 0, merit = 0; const bought = {}, merits = []; // merit: 🪷 chủ thu Cây Công Đức (gộp với tiền mua trong MỘT pay)
    const take = (item, price) => { // lấy 1 món từ kho, thiếu thì mua (nếu cho phép)
      if (invHave(T, inv, u.email, item) > 0) { invAdd(T, u.email, item, -1); return true; }
      if (!b.buy) return false;
      cost += price; bought[item] = (bought[item] || 0) + 1; return true;
    };
    for (const a of b.acts) {
      const i = a.i, bed = P.beds[i], res = { i, do: a.do, ok: false };
      results.push(res);
      if (!bed.o) { res.why = 'khoa'; continue; }
      const M = bed.c ? F.MERIT[bed.c] : null;
      if (M && ['water', 'fert', 'clear', 'plow'].includes(a.do)) { res.why = 'cay-cong-duc'; continue; } // Cây Công Đức không tưới / bón / nhổ
      if (a.do === 'plant' && F.isMerit(a.c)) { // hạt công đức CHỈ gieo từ kho (không đi take(... buy)), mọi mùa
        if (bed.c) { res.why = 'co-cay'; continue; }
        if (bed.s === 2) { res.why = 'phai-cay'; continue; }
        if (bed.s === 3) { res.why = now < bed.ru ? 'dat-nghi' : 'can-bon-lot'; continue; }
        if (invHave(T, inv, u.email, `s:${a.c}`) < 1) { res.why = 'het-hat'; continue; }
        invAdd(T, u.email, `s:${a.c}`, -1); // trừ kho `n >= ?` + GUARD trong invStmts
        P.beds[i] = F.plantBed(bed, a.c, now); P.hold_until = null; res.ok = true; continue;
      }
      if (M && a.do === 'harvest') { // 🌟 chủ thu: 100 % 🪷 vào ví, 0 XP / điểm / nông sản; hạt thêm 5 % về kho chủ
        const x = F.meritStage(bed, now);
        if (x.r == null) { res.why = 'chua-chin'; continue; }
        const extra = meritRoll(); if (extra) invAdd(T, u.email, `s:${x.c}`, 1);
        merit += M.pay; merits.push({ ref: meritRef(P.plot, i, x), pay: M.pay, c: x.c });
        harvests.push({ i, c: x.c, q: 0, pts: 0, raw: 0, keep: 1, merit: M.pay, extra });
        P.beds[i] = F.afterHarvest(x, now); res.ok = true; continue;
      }
      if (a.do === 'plant') {
        if (bed.c) { res.why = 'co-cay'; continue; }
        if (bed.s === 2) { res.why = 'phai-cay'; continue; }
        if (bed.s === 3) { res.why = now < bed.ru ? 'dat-nghi' : 'can-bon-lot'; continue; }
        if (!F.cropInSeason(a.c, now)) { res.why = 'trai-mua'; continue; }
        if (!take(`s:${a.c}`, F.CROPS[a.c].seed)) { res.why = 'het-hat'; continue; }
        P.beds[i] = F.plantBed(bed, a.c, now); P.hold_until = null; res.ok = true;
      } else if (a.do === 'water') {
        const bo = F.boostOf(bed, now, 'water', rob); P.beds[i] = { ...bo.b, w: Math.max(bo.b.w, now + R.wetMs) }; res.ok = true; // luôn giữ ẩm 18 giờ; cây đang lớn + hết giờ chờ thì −10 phút
        if (bo.boosted) res.boost = R.boostMin; else if (bo.wait) res.wait = bo.wait;
      } else if (a.do === 'harvest') {
        const x = F.settle(bed, now, rob);
        if (x.x) { res.why = 'chet'; continue; }
        if (!x.c || x.r == null) { res.why = 'chua-chin'; continue; }
        const hv = F.harvestOf(x, now);
        if (hv.keep <= 0) { res.why = 'chet'; continue; }
        invAdd(T, u.email, `c:${x.c}`, hv.q);
        const got = award(T, u, hv.pts, now, { s3: hv.stars.n === 3 ? 1 : 0 }, ev), rare = rareRoll();
        if (rare) invAdd(T, u.email, 'c:cavang', 10);
        harvests.push({ i, c: x.c, q: hv.q, pts: got, raw: hv.pts, keep: hv.keep, stars: hv.stars, lua: x.k + 1, rare });
        P.beds[i] = F.afterHarvest(x, now); res.ok = true;
      } else if (a.do === 'fert') {
        if (bed.s === 2) { res.why = 'phai-cay'; continue; }
        if (bed.s === 3 && now < bed.ru) { res.why = 'dat-nghi'; continue; }
        const fb = bed.c && bed.s !== 3 ? F.boostOf(bed, now, 'fert', rob) : null;
        if (fb?.wait) { res.why = 'cho-bon'; res.wait = fb.wait; continue; } // bón 1 lần / giờ / luống: đang chờ thì không trừ phân
        { const a1 = invHave(T, inv, u.email, 'fert'), a2 = invHave(T, inv, u.email, 'poop'); // bón = 3 phân pet (kể cả bón lót), lấy 'fert' (không bán được) trước; không tự mua
          if (a1 + a2 < R.fertCost) { res.why = 'het-phan'; continue; }
          const k1 = Math.min(a1, R.fertCost); if (k1) invAdd(T, u.email, 'fert', -k1); if (R.fertCost - k1) invAdd(T, u.email, 'poop', -(R.fertCost - k1)); }
        if (bed.s === 3) { P.beds[i] = { ...bed, s: 0, ru: 0, f: now + R.fertMs }; res.ok = true; res.lot = true; continue; } // bón lót sau cày bừa
        const x = fb ? fb.b : F.settle(bed, now, rob); P.beds[i] = { ...x, f: now + R.fertMs, fed: x.c && x.r == null ? x.fed + 1 : x.fed }; res.ok = true; // bón: −10 phút nếu cây đang lớn (★ 'có bón' giữ)
        if (fb?.boosted) res.boost = R.boostMin;
      } else if (a.do === 'clear') {
        const x = F.settle(bed, now, rob);
        if (!x.c) { res.why = 'trong'; continue; }
        const dead = F.isDead(x, now); // héo trái mùa hoặc HƯ (từ 12 giờ sau chín)
        P.beds[i] = dead ? { ...F.emptyBed(1), s: 2, w: x.w } : { ...F.emptyBed(1), w: x.w, f: x.f }; res.ok = true; res.dead = dead; // cây chết: đất chai, phải cày bừa
      } else if (a.do === 'plow') {
        if (bed.s !== 2 || bed.c) { res.why = 'khong-chai'; continue; }
        cost += R.plowCost; bought.plow = (bought.plow || 0) + 1;
        P.beds[i] = { ...bed, s: 3, ru: now + R.restDeadMs }; res.ok = true; // đất chai chỉ có sau cây hư: cuốc lại đất nghỉ 2 giờ
      } else if (a.do === 'bug') {
        const cp = F.catchPest(bed, now, rob); // 🐛 sâu khi đang lớn: bắt miễn phí, về tốc độ thường
        if (cp) { P.beds[i] = cp; res.ok = true; res.pest = true; continue; }
        res.why = 'khong-sau'; // bỏ sâu sau chín (giai đoạn 12–18 giờ cũ), sâu chỉ còn khi cây đang lớn
      }
    }
    if (!results.some((r) => r.ok) && !robotDid(robot)) return { now, results, ...(await me(env, user, now)) }; // không có gì để ghi
    touch(u, b.aid, now); u.read_at = now;
    const stmts = [...updUser(db, u), ...updPlot(db, P, u, now), ...invStmts(db, T), ...scoreStmts(db, T)];
    if (cost > 0 || merit > 0) { // tiền mua + 🪷 Cây Công Đức gộp MỘT pay (một câu ví có ver); mỗi cây một dòng sổ farm_merit (ref theo luống, UNIQUE)
      const w = w0 || (await ensureWallet(db, user, now));
      if (w.balance + merit < cost) fail(409, 'money', { need: cost, have: w.balance });
      if (cost > 0) stmts.push(ledger(db, u.email, 'farm_buy', -cost, `${u.email}:${b.aid}`, now, JSON.stringify(bought)));
      for (const m of merits) stmts.push(ledger(db, u.email, 'farm_merit', m.pay, m.ref, now, JSON.stringify({ c: m.c })));
      if (merit - cost) stmts.push(...pay(db, u.email, w, merit - cost));
    }
    const pts = harvests.reduce((s, h) => s + h.pts, 0);
    stmts.push(logRow(db, now, u.email, 'act', harvests[0]?.c, results.filter((r) => r.ok).length, merit - cost, { acts: [...new Set(b.acts.map((a) => a.do))], pts, robot: robot?.harvest || 0 }));
    return { stmts, out: async () => ({ ok: true, results, harvests, robot, cost, merit, ...(await me(env, user, now)) }) };
  }, (e) => (isUnique(e, 'ledger') ? async () => ({ now, dup: true, ...(await me(env, user, now)) }) : undefined));
}

// ---------- POST /farm/expand { aid, cell } (bảo mật 9.5 số 1–2) ----------
async function expand(env, user, now, b) {
  const db = env.DB;
  if (!okAid(b?.aid) || !int(b.cell, 0, R.cells - 1)) fail(400, 'bad');
  const ev = await eventOf(db, now);
  const w0 = await ensureWallet(db, user, now);
  return run(db, async (attempt) => {
    const u = await ensureUser(db, user, now), P = await plotOf(db, u.email, u.cells), w = attempt ? await walletOf(db, u.email) : w0;
    if (!P) fail(409, 'chua-co-ruong');
    if (F.isOpen(u.cells, b.cell)) return { now, dup: true, ...(await me(env, user, now)) }; // đã mở (gửi lại / 2 tab)
    const n = F.popcount(u.cells) + 1; // ô kế tiếp do máy chủ đếm: ô thứ n (7…16)
    if (n > R.cells) fail(409, 'het-o');
    const price = F.cellPrice(n, F.cellCfg(env), ev?.cell); // giá máy chủ tính, env kẹp
    if (w.balance < price) fail(409, 'money', { need: price, have: w.balance });
    touch(u, b.aid, now);
    u.cells = (u.cells | (1 << b.cell)) >>> 0;
    P.beds[b.cell] = F.emptyBed(1); // ô mới đã cày sẵn
    // trừ ví + ghi sổ + đánh dấu ô trong MỘT batch có ver + GUARD; ref '<email>:cell<n>' UNIQUE: bấm 2 lần / 2 tab không trừ 2 lần.
    const stmts = [ledger(db, u.email, 'farm_expand', -price, `${u.email}:cell${n}`, now, JSON.stringify({ cell: b.cell, n })), ...pay(db, u.email, w, -price), ...updUser(db, u), ...updPlot(db, P, u, now), logRow(db, now, u.email, 'expand', null, n, -price, { cell: b.cell })];
    return { stmts, out: async () => ({ ok: true, n, price, ...(await me(env, user, now)) }) };
  }, (e) => (isUnique(e, 'ledger') ? async () => ({ now, dup: true, ...(await me(env, user, now)) }) : undefined));
}

// ---------- POST /farm/shop { aid, op: 'buy' | 'sell', items: [{ item, n }] } (Chợ làng; bảo mật 9.5 số 7, C5, T4, T5) ----------
async function shop(env, user, now, b) {
  const db = env.DB, op = b?.op;
  if (!okAid(b?.aid) || !['buy', 'sell'].includes(op) || !Array.isArray(b.items) || !b.items.length || b.items.length > 40) fail(400, 'bad');
  if (shopOff(env)) fail(503, 'cho-dong'); // FARM_SHOP_OFF=1
  const lines = new Map();
  for (const x of b.items) {
    if (!x || typeof x.item !== 'string' || !int(x.n, 1, op === 'buy' ? 99 : 100_000)) fail(400, 'bad');
    lines.set(x.item, (lines.get(x.item) || 0) + x.n);
  }
  if (op === 'buy' && [...lines.values()].some((n) => n > 99)) fail(400, 'bad'); // giỏ mua: tối đa 99 mỗi món sau khi gộp dòng trùng
  for (const item of lines.keys()) {
    // Mục 17: mua 'fert' = phân pet từ kho chung (vào món 'fert', không bán lại được); bán chỉ 'poop' (phân tự dọn) + nông sản.
    if (op === 'buy' && !(item === 'fert' || (item.startsWith('s:') && Object.hasOwn(F.CROPS, item.slice(2))))) fail(400, 'bad');
    if (op === 'sell' && !(item === 'poop' || (item.startsWith('c:') && F.SELLABLE.has(item.slice(2))))) fail(400, 'bad'); // danh sách trắng
  }
  const ev = await eventOf(db, now);
  const w0 = await ensureWallet(db, user, now);
  return run(db, async (attempt) => {
    const u = await ensureUser(db, user, now), w = attempt ? await walletOf(db, u.email) : w0, ref = `${u.email}:${b.aid}`;
    if (u.helps.aids.includes(b.aid)) return { now, dup: true, ...(await me(env, user, now)) };
    const T = newTx(), inv = await invOf(db, u.email), extra = [];
    let amount = 0, poopAmt = 0, poopN = 0;
    if (op === 'buy') {
      for (const [item, n] of lines) {
        if (item === 'fert') { poopN = n; continue; }
        if (!F.cropInSeason(item.slice(2), now)) fail(409, 'trai-mua', { item });
        amount += F.CROPS[item.slice(2)].seed * n; invAdd(T, u.email, item, n);
      }
      if (poopN) { // P2: kho chung, giá máy chủ tính, trừ kho có điều kiện + GUARD cùng batch
        const left = await stockPoop(db);
        if (left < poopN) fail(409, 'het-hang-cho', { left });
        poopAmt = poopN * R.poopBuyPrice; invAdd(T, u.email, 'fert', poopN);
        extra.push(db.prepare("UPDATE farm_stock SET n = n - ? WHERE item = 'poop' AND n >= ?").bind(poopN, poopN), db.prepare(GUARD));
      }
      if (w.balance < amount + poopAmt) fail(409, 'money', { need: amount + poopAmt, have: w.balance });
    } else {
      let tenths = 0, crops = 0; // giá theo phần (10 trái), kho tính trái (lạng = trái): cộng cả giỏ rồi mới làm tròn xuống (một dòng sổ cho cả giỏ)
      for (const [item, n] of lines) {
        if (item === 'poop') { poopN = n - (n % R.poopSellPer); continue; } // P1: 4 phân = 1 🪷 (trước 3), phần dư giữ lại trong kho
        if ((inv.get(item) || 0) < n) fail(409, 'het-hang', { item });
        tenths += F.itemSellPrice(item.slice(2)) * n; invAdd(T, u.email, item, -n); crops++;
      }
      if (crops) {
        amount = Math.floor((tenths * sellMult(env) * Math.min(2, Math.max(1, ev?.sell || 1))) / 10);
        if (amount < 1) fail(409, 'it-qua');
        const left = sellDayMax(env) - u.helps.sell; // van ngày (đếm trong farm_users.helps.sell, ngày VN)
        if (amount > left) fail(409, 'cho-het-tien', { left: Math.max(0, left), msg: 'Hôm nay chợ hết tiền rồi, mai bán tiếp' });
        u.helps.sell += amount;
      }
      if (lines.has('poop')) {
        if (poopN < R.poopSellPer) fail(409, 'it-phan', { per: R.poopSellPer });
        if ((inv.get('poop') || 0) < poopN) fail(409, 'het-hang', { item: 'poop' });
        const left = poopSellDayMax(env) - (u.helps.poopSell || 0); // P1: van 100 phân / người / ngày, ghi cùng ver (updUser)
        if (poopN > left) fail(409, 'het-luot-ban-phan', { left: Math.max(0, left) });
        u.helps.poopSell = (u.helps.poopSell || 0) + poopN;
        poopAmt = poopN / R.poopSellPer; invAdd(T, u.email, 'poop', -poopN); // trừ kho n >= ? + GUARD trong invStmts
        extra.push(db.prepare("INSERT INTO farm_stock (item, n) VALUES ('poop', ?) ON CONFLICT(item) DO UPDATE SET n = n + excluded.n").bind(poopN)); // cộng kho chung cùng batch
      }
    }
    touch(u, b.aid, now);
    const sign = op === 'buy' ? -1 : 1, total = sign * (amount + poopAmt), stmts = [];
    // ref '<email>:<aid>' chỉ chặn gửi lại; chống bán lặp là câu trừ kho `n >= ?` + GUARD (invStmts) cùng batch với dòng sổ.
    const cropLines = Object.fromEntries([...lines].filter(([k]) => k !== 'poop' && k !== 'fert'));
    if (amount || Object.keys(cropLines).length) stmts.push(ledger(db, u.email, op === 'buy' ? 'farm_buy' : 'farm_sell', sign * amount, ref, now, JSON.stringify(cropLines)));
    if (poopN) stmts.push(ledger(db, u.email, op === 'buy' ? 'farm_poop_buy' : 'farm_poop_sell', sign * poopAmt, ref, now, JSON.stringify({ n: poopN }))); // sổ riêng
    stmts.push(...pay(db, u.email, w, total), ...updUser(db, u), ...invStmts(db, T), ...extra, logRow(db, now, u.email, op, null, [...lines.values()].reduce((s, n) => s + n, 0), total, poopN ? { poop: poopN } : undefined));
    return { stmts, out: async () => ({ ok: true, op, amount: amount + poopAmt, poop: poopN, ...(await me(env, user, now)) }) };
  }, (e) => (isUnique(e, 'ledger') ? async () => ({ now, dup: true, ...(await me(env, user, now)) }) : undefined));
}

// ---------- POST /farm/robot { aid, hours: 12 } (bảo mật 9.5 số 5: chỉ thuê 12 giờ = 120 🪷, yêu cầu cũ { days } trả 400 bad) ----------
async function robot(env, user, now, b) {
  const db = env.DB;
  if (!okAid(b?.aid) || b.days !== undefined || !int(b.hours, R.robotHours, R.robotHours)) fail(400, 'bad');
  const ev = await eventOf(db, now), w0 = await ensureWallet(db, user, now);
  return run(db, async (attempt) => {
    const u = await ensureUser(db, user, now), P = await plotOf(db, u.email, u.cells), w = attempt ? await walletOf(db, u.email) : w0;
    if (!P) fail(409, 'chua-co-ruong');
    if (u.helps.aids.includes(b.aid)) return { now, dup: true, ...(await me(env, user, now)) };
    const inv = await invOf(db, u.email), T = newTx(), rep = robotRun(T, P, u, inv, now, ev); // tính xong phần cũ trước khi đổi khoảng thuê
    const left = Math.max(0, (u.robot_until || 0) - now), add = R.robotHours * HOUR;
    if (left + add > R.robotMaxMs) fail(409, 'tran-3-ngay', { left }); // tối đa 3 ngày còn lại
    const price = R.robotPrice;
    if (w.balance < price) fail(409, 'money', { need: price, have: w.balance });
    touch(u, b.aid, now);
    if (left > 0) u.robot_until += add; else { u.robot_from = now; u.robot_until = now + add; u.robot_calc_at = now; }
    const stmts = [ledger(db, u.email, 'farm_robot', -price, `${u.email}:${b.aid}`, now, JSON.stringify({ hours: R.robotHours })), ...pay(db, u.email, w, -price), ...updUser(db, u), ...updPlot(db, P, u, now), ...invStmts(db, T), ...scoreStmts(db, T), logRow(db, now, u.email, 'robot_rent', null, R.robotHours, -price, { robot: rep?.harvest || 0 })];
    return { stmts, out: async () => ({ ok: true, price, ...(await me(env, user, now)) }) };
  }, (e) => (isUnique(e, 'ledger') ? async () => ({ now, dup: true, ...(await me(env, user, now)) }) : undefined));
}

// ---------- POST /farm/help: ĐÃ BỎ (bảo mật): mọi ruộng mặc định được tưới hộ / thu hoạch hộ; đường cũ trả 410 ----------
async function help() { fail(410, 'bo'); }

// 💧🐛 Sổ +1 🪷 tưới / bắt sâu giùm (thiết kế qua-len-cap 8.1): kind 'farm_aid', ref UNIQUE '<ruộng>:<luống đầu tiên>:<mốc gieo p>:<mốc khô w | mốc sâu gb>:<water | bug>'.
// Mốc khô / sâu đổi sau khi giúp (tưới: w = now + 18 giờ; bắt: gb = 0, sâu mới có mốc mới) nên cùng một lần khô / sâu chỉ được thưởng một lần, lần sau thì ref khác.
// INSERT OR IGNORE + GUARD liền sau: ref đã có ⇒ GUARD lùi cả batch (không tưới, không cộng ví), run() đọc lại và trả lỗi đúng. Không chứa email (GET /wallet trả ref).
const aidRef = (plot, i, x, mark, kind) => `${plot}:${i}:${x.p}:${mark}:${kind}`;
const aidLedger = (db, email, ref, now, note) => [db.prepare("INSERT OR IGNORE INTO ledger (email, kind, amount, ref, day, at, note) VALUES (?, 'farm_aid', 1, ?, ?, ?, ?)").bind(email, ref, vnDay(now), now, note), db.prepare(GUARD)];

// ---------- POST /farm/visit { aid, plot, do: 'water' | 'bug' | 'pick' | 'clean', beds?, line? } (bảo mật 9.5 số 6; dọn giùm) ----------
async function visit(env, user, now, b) {
  const db = env.DB;
  if (!okAid(b?.aid) || !int(b.plot, 1, PLOTS_OPEN) || !['water', 'bug', 'pick', 'clean'].includes(b.do)) fail(400, 'bad');
  if (b.do === 'clean' && !int(b.bed, 0, R.cells - 1)) fail(400, 'bad'); // dọn giùm: đúng 1 luống / lần
  if (b.do === 'clean' && cleanOff(env)) fail(409, 'tat-don');
  if (b.do === 'pick' && (!Array.isArray(b.beds) || !b.beds.length || b.beds.length > PICK_BEDS_MAX || !b.beds.every((i) => int(i, 0, R.cells - 1)) || new Set(b.beds).size !== b.beds.length || (b.line != null && !int(b.line, 0, F.LINES.length - 1)))) fail(400, 'bad');
  if (!user.member) fail(403, 'member'); // người ngoài team không tưới hộ / hái giùm (không kiếm 🪷)
  if (isTester(user.email)) fail(409, 'test'); // tài khoản thử cũng vậy
  const ev = await eventOf(db, now), today = vnDay(now);
  const w0 = await ensureWallet(db, user, now); // pick cũng cần ví người hái (Cây Công Đức trả 🪷)
  return run(db, async (attempt) => {
    const u = await ensureUser(db, user, now), P = await plotAt(db, b.plot);
    if (!P?.email) fail(404, 'trong');
    if (P.email === u.email) fail(409, 'ruong-minh');
    if (u.helps.aids.includes(b.aid)) return { now, dup: true };
    const O = await getUser(db, P.email, now);
    if (!O) fail(404, 'trong');
    if ((b.do === 'pick' || b.do === 'clean' || b.do === 'bug') && !(await plotOf(db, u.email))) fail(409, 'chua-co-ruong'); // (nên): người thu hộ phải có ruộng. Bỏ công tắc Nhận giúp: mọi ruộng được giúp
    P.beds = plotRow({ beds: JSON.stringify(P.beds) }, O.cells).beds;
    P.meta = P.meta.day === today ? { picks: 0, pickBy: {}, ...P.meta } : { day: today, wateredBy: null, picks: 0, pickBy: {} };
    const T = newTx(), oInv = O.robot_until ? await invOf(db, O.email) : new Map(), rep = robotRun(T, P, O, oInv, now, ev), rob = robWin(O);
    const stmts = [], out = { ok: true };
    // (lỗi "Luống vừa được thu hoặc chưa chín" lặp lại): Win của chủ thu LƯỜI, bản đồ (summary) chỉ đổi khi có ghi. Lần thu hộ / tưới / dọn
    // mà hỏng sau khi Win vừa làm việc thì vẫn ghi phần của Win (cùng câu như GET /farm/me), để bản đồ hết hiện "Đã chín" cho luống Win đã thu.
    // Câu được bind ngay bây giờ (trước khi hành động sửa P / T / O).
    const robStmts = robotDid(rep) ? [...updUser(db, O), ...updPlot(db, P, O, now), ...invStmts(db, T), ...scoreStmts(db, T), logRow(db, now, O.email, 'robot', null, rep.harvest, 0, { pts: rep.pts, water: rep.water, bug: rep.bug, fert: rep.fert, poop: rep.poop })] : null;
    try {
    if (b.do === 'water' || b.do === 'bug') {
      // (qua-len-cap): bỏ khoá 1 người / ruộng / ngày (wateredBy), bỏ ≤ 5 ruộng / ngày. Máy chủ tự tính luống khô / có sâu; +1 🪷 mỗi lần nếu có ≥ 1 luống đủ điều kiện.
      const water = b.do === 'water'; let n = 0, boosted = 0, merit = false, first = null;
      P.beds = P.beds.map((x0, i) => {
        if (!x0.o || !x0.c) return x0;
        if (water) {
          if (F.isMerit(x0.c)) return x0; // Cây Công Đức không cần nước: không tính khô, không tưới giùm
          const x = F.settle(x0, now, rob);
          if (x.x || x.r != null || now < x.w || F.winWet(x, now, rob).wet) return x; // chỉ luống đang lớn mà khô thật (Win thuê: 15 phút đầu sau khô vẫn tưới giùm được)
          // tưới giùm cũng −10 phút như chủ tưới, dùng chung đồng hồ chờ tưới của luống (wa): vừa được tưới trong 1 giờ thì chỉ giữ ẩm.
          const bo = F.boostOf(x, now, 'water', rob); if (bo.boosted) boosted++;
          if (!first) first = aidRef(b.plot, i, x, x.w, 'water');
          n++; return { ...bo.b, w: now + R.wetMs };
        }
        const x = F.settle(x0, now, rob); // 🐛 sâu khi đang lớn (cả Cây Công Đức, nhánh meritStage); dùng chung F.catchPest như chủ / rô-bốt
        const cp = F.catchPest(x0, now, rob); if (!cp) return x;
        if (!first) first = aidRef(b.plot, i, x, x.gb, 'bug');
        if (F.isMerit(x0.c)) merit = true;
        n++; return cp;
      });
      if (!n) fail(409, attempt ? 'vua-co-nguoi-giup' : water ? 'khong-kho' : 'khong-sau'); // lần thử lại (bị ghi chen) mà hết luống khô / sâu: người khác vừa giúp
      touch(u, b.aid, now);
      if (water) { u.helps.waterN = (u.helps.waterN || 0) + 1; if (!u.helps.water.includes(b.plot)) u.helps.water = [...u.helps.water, b.plot]; P.meta.wateredBy = u.name; } // wateredBy: người tưới gần nhất (chỉ hiển thị)
      else u.helps.bugs = (u.helps.bugs || 0) + 1;
      const max = aidDayMax(env), lotus = max && (u.helps.aidLotus || 0) >= max ? 0 : 1; // van khẩn cấp: vượt thì vẫn giúp, 0 🪷
      if (lotus) {
        u.helps.aidLotus = (u.helps.aidLotus || 0) + 1;
        const w = attempt ? await walletOf(db, u.email) : w0;
        stmts.push(...aidLedger(db, u.email, first, now, water ? 'Tưới giùm' : 'Bắt sâu giùm'), ...pay(db, u.email, w, 1));
      }
      stmts.push(db.prepare('INSERT INTO farm_inbox (to_email, at, kind, from_email, from_name, crop, n) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(O.email, now, b.do, u.email, u.name, merit ? 'cd' : null, n));
      Object.assign(out, water ? { watered: n, boosted, boost: boosted ? R.boostMin : 0, lotus } : { bugs: n, merit, lotus }); // boosted: số luống được −10 phút
    } else if (b.do === 'clean') {
      // D3: chỉ luống chết thật (máy chủ tính `F.isDead`: héo trái mùa, hoặc HƯ từ 12 giờ sau chín). D1: mỗi luống chết trả một lần, ref '<ruộng>:<luống>:<mốc gieo>' UNIQUE theo kind.
      const max = cleanDayMax(env); if (max && u.helps.cleans >= max) fail(409, 'het-luot');
      const i = b.bed, x0 = P.beds[i];
      if (!x0?.o || !x0.c) fail(409, 'vua-co-nguoi-don');
      if (F.isMerit(x0.c)) fail(409, 'chua-hu'); // Cây Công Đức không bao giờ hư, không dọn giùm // luống đã trống (thường là người khác vừa dọn: ghi chen thì lần thử lại rơi vào đây)
      const x = F.settle(x0, now, rob), dead = F.isDead(x, now);
      if (!dead) fail(409, 'chua-hu');
      touch(u, b.aid, now); u.helps.cleans = (u.helps.cleans || 0) + 1;
      P.beds[i] = { ...F.emptyBed(1), s: 2, w: x.w }; // như chủ tự dọn cây chết: đất chai, phải cày bừa + bón lót
      const ref = `${b.plot}:${i}:${x.p}`, w = attempt ? await walletOf(db, u.email) : w0;
      stmts.push(ledger(db, u.email, 'farm_clean', 1, ref, now, 'Dọn dẹp giùm'), ...pay(db, u.email, w, 1));
      // D2: trừ chủ có điều kiện, không khoá ver ví chủ (Vườn Pet đổi ví liên tục): còn ≥ 1 🪷 mới trừ và mới ghi dòng phí.
      stmts.push(db.prepare('UPDATE players SET balance = balance - 1, ver = ver + 1 WHERE email = ? AND balance >= 1').bind(O.email),
        db.prepare("INSERT INTO ledger (email, kind, amount, ref, day, at, note) SELECT ?, 'farm_clean_fee', -1, ?, ?, ?, ? WHERE changes() = 1").bind(O.email, ref, vnDay(now), now, `Dọn giùm: ${u.name}`),
        db.prepare("INSERT INTO farm_inbox (to_email, at, kind, from_email, from_name, crop, n) SELECT ?, ?, 'clean', ?, ?, ?, (SELECT COUNT(*) FROM ledger WHERE kind = 'farm_clean_fee' AND ref = ?)").bind(O.email, now, u.email, u.name, x.c, ref));
      Object.assign(out, { cleaned: i, crop: x.c, lotus: 1 });
    } else {
      const by = P.meta.pickBy[u.email] || 0;
      // bỏ trần theo ruộng; bỏ luôn trần 20 luống / người / ngày (chỉ còn trần điểm R.dayCap + trần POST / ngày chống spam). helps.picks, meta.picks / pickBy giữ làm số thống kê.
      const pmax = pickDayMax(env); if (pmax && u.helps.picks + b.beds.length > pmax) fail(409, 'het-luot', { max: pmax, picks: u.helps.picks }); // van FARM_PICK_DAY_MAX
      const got = [], box = new Map(); let mineLotus = 0, ownLotus = 0; // box: gộp hộp tin chủ mỗi loại cây MỘT dòng mỗi lần hái; Cây Công Đức đi dòng 'merit' riêng
      const nMerit = b.beds.filter((i) => F.isMerit(P.beds[i]?.c)).length;
      if (nMerit > MERIT_PICK_MAX) fail(409, 'nhieu-cay-cong-duc', { max: MERIT_PICK_MAX }); // không ghi gì, máy hái lại từng phần
      for (const i of b.beds) {
        const x = F.settle(P.beds[i], now, rob), age = F.ageOf(x, now);
        if (!P.beds[i].o || !x.c || x.r == null || x.x) fail(409, 'chua-chin', { i });
        const M = F.MERIT[x.c];
        if (M) { // rẽ nhánh Cây Công Đức TRƯỚC khi tính nông sản (kho không bao giờ có c:cd*). Người hái 20 %, chủ 80 %, bằng 🪷 vào ví; 0 điểm.
          const mine = F.meritPick(M.pay), theirs = M.pay - mine, ref = meritRef(P.plot, i, x), extra = meritRoll();
          if (extra) invAdd(T, O.email, `s:${x.c}`, 1); // hạt thêm luôn về kho chủ
          mineLotus += mine; ownLotus += theirs;
          stmts.push(ledger(db, O.email, 'farm_merit', theirs, ref, now, JSON.stringify({ c: x.c, by: u.name })), ledger(db, u.email, 'farm_merit_help', mine, ref, now, JSON.stringify({ c: x.c, plot: P.plot })));
          stmts.push(db.prepare('INSERT INTO farm_inbox (to_email, at, kind, from_email, from_name, crop, n, pts, line) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(O.email, now, 'merit', u.email, u.name, x.c, theirs, 0, b.line ?? 0));
          got.push({ i, c: x.c, q: 0, pts: 0, owner: 0, me: 0, merit: M.pay, mine, theirs, extra });
          P.beds[i] = F.afterHarvest(x, now); continue;
        }
        const hv = F.harvestOf(x, now);
        if (hv.keep <= 0) fail(409, 'chet', { i });
        const mine = Math.round(hv.pts * F.pickShareOf(age)), theirs = hv.pts - mine; // thu hộ được ngay khi chín; còn tươi (0–4 giờ): chủ 80 % / người thu hộ 20 %; héo / dập (4–12 giờ): 90 / 10 trên phần còn lại; hư (từ 12 giờ) keep 0 → 409 chet (thiết kế 6b)
        // (hái giùm = hái trộm nông sản thật): nông sản chia như điểm; người hái round(q × tỉ lệ) trái (lạng = trái), chủ q − phần đó (tổng luôn = q, không sinh lạng).
        const sp = F.pickSplit(hv.q, age);
        invAdd(T, u.email, `c:${x.c}`, sp.mine); invAdd(T, O.email, `c:${x.c}`, sp.own);
        const oGot = award(T, O, theirs, now, { s3: 0 }, ev), myGot = award(T, u, mine, now, { harvest: 0 }, ev);
        const rare = rareRoll(); if (rare) invAdd(T, O.email, 'c:cavang', 10); // quả hiếm vẫn về chủ 100 %
        got.push({ i, c: x.c, q: hv.q, mine: sp.mine, pts: hv.pts, owner: oGot, me: myGot, rare });
        const g = box.get(x.c) || { beds: 0, n: 0, q: 0, pts: 0 }; box.set(x.c, { beds: g.beds + 1, n: g.n + sp.mine, q: g.q + hv.q, pts: g.pts + oGot });
        P.beds[i] = F.afterHarvest(x, now);
      }
      // farm_inbox 'pick': n = phần người hái lấy (trái; lạng = trái), q = sản lượng cả các luống (chủ còn q − n), beds = số luống. Dòng cũ q NULL: n = cả luống về kho chủ.
      for (const [c, g] of box) stmts.push(db.prepare('INSERT INTO farm_inbox (to_email, at, kind, from_email, from_name, crop, n, q, beds, pts, line) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(O.email, now, 'pick', u.email, u.name, c, g.n, g.q, g.beds, g.pts, b.line ?? 0));
      if (mineLotus) { const w = attempt ? await walletOf(db, u.email) : w0; stmts.push(...pay(db, u.email, w, mineLotus)); } // gộp 🪷 người hái MỘT lần cộng ví (có ver)
      if (ownLotus) stmts.push(db.prepare('INSERT OR IGNORE INTO players (email, name, seen_at, created_at) VALUES (?, ?, ?, ?)').bind(O.email, O.name || O.email.split('@')[0], now, now), // chủ chưa có dòng ví thì tạo (0 🪷) trước, không để GUARD trượt mãi (busy)
        ...payNoVer(db, O.email, ownLotus)); // ví chủ: một UPDATE không khoá ver
      touch(u, b.aid, now); u.helps.picks += b.beds.length;
      P.meta.picks += b.beds.length; P.meta.pickBy = { ...P.meta.pickBy, [u.email]: by + b.beds.length };
      Object.assign(out, { picked: got, line: b.line ?? 0, lotus: mineLotus });
    }
    stmts.unshift(...updUser(db, u), ...updUser(db, O), ...updPlot(db, P, O, now));
    stmts.push(...invStmts(db, T), ...scoreStmts(db, T), logRow(db, now, u.email, `visit_${b.do}`, null, b.do === 'water' ? out.watered : b.do === 'bug' ? out.bugs : b.do === 'clean' ? 1 : out.picked.length, out.lotus || 0, { plot: b.plot, robot: rep?.harvest || 0 }));
    return { stmts, out: { now, ...out, ...(await map(env, user, now)) } };
    } catch (e) {
      if (!robStmts || !(e instanceof FarmErr)) throw e;
      const err = b.do === 'pick' && e.code === 'chua-chin' && rep.harvest ? new FarmErr(409, 'bin-da-thu', e.extra) : e;
      return { stmts: robStmts, out: () => { throw err; } }; // ghi phần Win rồi mới trả lỗi
    }
  }, (e) => (isUnique(e, 'ledger') ? fail(409, b.do === 'clean' ? 'vua-co-nguoi-don' : b.do === 'pick' ? 'chua-chin' : 'vua-co-nguoi-giup') : undefined));
}

// ---------- POST /farm/lvgift { lv } (thiết kế qua-len-cap 1.3 / 4 C1, (a)) ----------
// Mốc Cấp 5, 10, …, 50: +1 Hạt Công Đức s:cd<lv> (mốc 50: +2). Email từ token, chỉ member, không tài khoản thử, phải có dòng farm_users.
// MỘT batch: UPDATE lvg có điều kiện (bit chưa bật, xp ≥ mốc) → GUARD liền sau → cộng kho → log. Không đụng U_COLS / updUser (act / visit không ghi đè bit).
async function lvgift(env, user, now, b) {
  const db = env.DB, lv = b?.lv;
  if (!Number.isInteger(lv) || !F.LV_GIFTS.includes(lv)) fail(400, 'bad');
  if (!user.member) fail(403, 'member');
  if (isTester(user.email)) fail(409, 'test');
  const bit = F.lvBit(lv), need = F.lvXp(lv), n = F.lvGiftN(lv);
  return run(db, async () => {
    const u = await getUser(db, user.email, now);
    if (!u) fail(409, 'chua-co-ruong');
    if ((u.lvg || 0) & bit) fail(409, 'da-nhan');
    if (u.xp < need) fail(409, 'chua-du-cap', { need, xp: u.xp });
    const T = newTx(); invAdd(T, u.email, `s:cd${lv}`, n);
    const stmts = [db.prepare('UPDATE farm_users SET lvg = lvg | ?, ver = ver + 1 WHERE email = ? AND (lvg & ?) = 0 AND xp >= ?').bind(bit, u.email, bit, need), db.prepare(GUARD),
      ...invStmts(db, T), logRow(db, now, u.email, 'lvgift', `cd${lv}`, n, 0, { lv })];
    return { stmts, out: async () => ({ ok: true, lv, seeds: n, item: `s:cd${lv}`, ...(await me(env, user, now)) }) };
  });
}

// ---------- POST /admin/farm-event { name, xp, cell, sell, hours } | { off: true } (bảo mật 9.5 số 4) ----------
async function adminEvent(env, user, now, b) {
  if (!user.admin) fail(403, 'admin');
  const db = env.DB;
  if (b?.off === true) { await db.prepare("DELETE FROM kv WHERE k = 'farm-event'").run(); EVT = { at: now, v: null }; return { now, ok: true, event: null }; }
  if (!int(b?.hours, 1, 7 * 24)) fail(400, 'bad'); // bắt buộc giờ hết, ≤ 7 ngày
  const num = (v, a, z, d) => (v == null ? d : Number.isFinite(v) ? Math.min(z, Math.max(a, v)) : fail(400, 'bad'));
  const v = { name: String(b.name || '').slice(0, 60), xp: num(b.xp, 1, 3, 1), cell: num(b.cell, 0, 0.5, 0), sell: num(b.sell, 1, 2, 1), until: now + b.hours * HOUR, by: user.email, at: now }; // kẹp: XP ≤ ×3, giảm giá ô ≤ 50 %, bán chợ ≤ ×2
  await db.prepare("INSERT INTO kv (k, v) VALUES ('farm-event', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(v)).run();
  EVT = { at: now, v };
  return { now, ok: true, event: v };
}

// ---------- Cron 00:00 VN: dọn nhật ký > 180 ngày, hộp tin > 14 ngày, bộ đếm phân pet ngày cũ ----------
export async function farmDaily(db, now) {
  await db.batch([
    db.prepare('DELETE FROM farm_log WHERE at < ?').bind(now - 180 * DAY),
    db.prepare('DELETE FROM farm_inbox WHERE at < ?').bind(now - 14 * DAY),
    db.prepare("DELETE FROM farm_inv WHERE item >= 'pd:' AND item < ?").bind(`pd:${vnDay(now)}`),
  ]);
}

// ---------- Định tuyến ----------
const POSTS = { '/farm/claim': claim, '/farm/leave': leave, '/farm/queue': queue, '/farm/act': act, '/farm/expand': expand, '/farm/shop': shop, '/farm/robot': robot, '/farm/help': help, '/farm/visit': visit, '/farm/lvgift': lvgift, '/admin/farm-event': adminEvent };
export async function handle(req, env, user, now, body) {
  const url = new URL(req.url), p = url.pathname;
  // GET /farm/open: giờ mở + mình có được vào sớm không (không D1); app dùng để ẩn / hiện 🌾.
  if (req.method === 'GET' && p === '/farm/open') return { now, open: openAt(env), early: earlyOk(env, user) };
  // Cổng giờ mở: trước FARM_OPEN_AT (secret / var, đổi không cần deploy) mọi POST /farm/* và GET /farm/me, /farm/rank từ chối người ngoài danh sách thử
  // (409 chua-mo + at); GET /farm/map vẫn đọc (vẽ ruộng), /admin/farm-event chỉ admin.
  if (p !== '/farm/map' && p !== '/admin/farm-event' && closedFor(env, user, now)) fail(409, 'chua-mo', { at: openAt(env) });
  if (req.method === 'GET') {
    if (p === '/farm/me') return me(env, user, now);
    if (p === '/farm/map') return map(env, user, now);
    if (p === '/farm/rank') return rank(env, user, now, url.searchParams.get('k'));
    fail(404, 'not-found');
  }
  const fn = req.method === 'POST' && POSTS[p];
  if (!fn) fail(404, 'not-found');
  if (p !== '/admin/farm-event' && overDay(user.email, now)) tooMany(); // trần POST_DAY_MAX (2.000) / ngày / email (isolate); farm_users.helps.posts kiểm tiếp trong touch
  return fn(env, user, now, body || {});
}
export const _test = { robotRun, newTx, robotDid, setMeritRoll: (fn) => { meritRoll = fn; }, reset: () => { EVT = { at: -1e15, v: null }; RANK_MAP = { at: 0, rows: null, queue: 0 }; RANK.clear(); postDay.clear(); } };
