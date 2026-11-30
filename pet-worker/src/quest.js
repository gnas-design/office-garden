// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 📋 Nhiệm vụ hằng ngày.
// - GET /quest: bộ 7 việc hôm nay (src/quest/pick.js, cùng hàm với máy khách) + tiến độ các việc W đọc từ D1 (chỉ đọc, ≤ 5 câu). Việc C máy khách tự hỏi
//   Convex `quest:mine` khi mở bảng; Worker không gọi Convex ở GET.
// - POST /quest/claim: Worker tự tính lại bộ 7 việc + kiểm việc W ở D1 + gọi Convex HTTP action POST /quest/check (máy chủ với máy chủ, khoá TOP3_SECRET,
//   chỉ trả danh sách id đã xong của email + ngày) cho việc C. Đủ 7/7 thì MỘT db.batch: dòng sổ `quest` +200 (ref `dq:<ngày>:<email>`, UNIQUE (kind, ref)
//   ⇒ không nhận hai lần) + cộng ví + câu chặn trần 200 / người / ngày. Quên bấm là mất: không có cộng tự động, không cron.
// Email / tên chỉ từ token; ngày do Worker tính (vnDay). Máy khách không gửi số nào.
import { vnDay, addDays, dayStart } from './time.js';
import { R } from './rules.js';
import { questsOf, personal, BY_ID, REWARD, COUNT } from '../../src/quest/pick.js';

const GUARD = 'INSERT INTO txn_guard(ok) SELECT 0 WHERE changes() = 0';
const J = (s, d) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };
class QErr extends Error { constructor(status, code, extra) { super(code); this.status = status; this.code = code; this.extra = extra; } }
export const isQErr = (e) => e instanceof QErr;
const qfail = (status, code, extra) => { throw new QErr(status, code, extra); };
const refOf = (day, email) => `dq:${day}:${email}`;
const safe = (p) => p.catch((e) => { console.error('[quest] đọc lỗi', String(e?.message || e)); return null; }); // bảng chưa có (Worker lên trước migration) ⇒ coi như 0

// Số đếm W từ các hàng D1 của một người trong ngày `day` (hàm thuần). have: { id: số } (đối tượng thường để lưu JSON được).
export function wFrom({ pl, fu, pdN, beds, ka }, day) {
  const d = pl && pl.day === day ? J(pl.daily, {}) : {};
  const h0 = fu ? J(fu.helps, {}) : {}, h = h0.day === day ? h0 : {};
  const cHelp = Array.isArray(d.cHelp) ? d.cHelp : [0, 0], poop = Number(pdN) || 0;
  const arr = (x) => (Array.isArray(x) ? x : []), helped = (Number(cHelp[1]) || 0) * R.cleanHelp.per + (Number(cHelp[0]) || 0);
  // #18 Chăm pet hàng xóm (CS-20261114-08): số pet người khác đã chăm hôm nay = hợp của careO (cho ăn / dọn / vuốt / chơi, act.js) và strokeO (vuốt, có từ trước);
  // lấy max với daily.help (chủ đã cho ăn giùm) và dọn giùm (#17 > 0) để lượt làm trước khi Worker có careO vẫn tính. Không cộng hai lần cùng pet.
  const careN = Math.max(new Set([...arr(d.careO), ...arr(d.strokeO)]).size, arr(d.help).length, helped > 0 ? 1 : 0);
  const crops = new Set((beds ? J(beds, []) : []).filter((b) => b && b.c && !b.x).map((b) => b.c));
  const have = {
    11: (Number(ka) || 0) >= 90 ? 1 : 0,
    13: d.feedR ? 1 : 0,
    14: Number(d.strokeR) || 0,
    15: poop, 16: poop,
    17: helped, // cục dọn giùm = 🪷 đã nhận × 4 + phần dư (sát trần 150 🪷 thì đếm thiếu, chấp nhận)
    18: careN,
    21: crops.size,
    22: (Number(h.sell) || 0) + (Number(h.poopSell) || 0) > 0 ? 1 : 0,
    23: Array.isArray(h.water) ? h.water.length : 0,
    24: Number(h.picks) || 0,
  };
  return { have, hasFarm: beds != null, hasPet: !!pl?.pet_id };
}
const karaMax = (db, email, day) => safe(db.prepare('SELECT MAX(score) AS s FROM karaoke_plays WHERE day = ? AND email = ?').bind(day, email).first()).then((r) => r?.s ?? 0);

// Đọc mọi số đếm W của một người HÔM NAY (5 câu đọc song song). Trả { have, hasFarm, hasPet }.
export async function wCounts(db, email, day) {
  const [pl, fu, pd, fp, ka] = await Promise.all([
    safe(db.prepare('SELECT day, daily, pet_id FROM players WHERE email = ?').bind(email).first()),
    safe(db.prepare('SELECT helps FROM farm_users WHERE email = ?').bind(email).first()),
    safe(db.prepare('SELECT n FROM farm_inv WHERE email = ? AND item = ?').bind(email, `pd:${day}`).first()),
    safe(db.prepare('SELECT beds FROM farm_plots WHERE email = ?').bind(email).first()),
    karaMax(db, email, day),
  ]);
  return wFrom({ pl, fu, pdN: pd?.n, beds: fp ? fp.beds : null, ka }, day);
}

// ---------- Nhận bù hôm qua tới 12:00 (cách C) ----------
// Bộ đếm W của hôm qua KHÔNG còn đọc được sau 00:00: players.daily và farm_users.helps về 0 ở lần ghi đầu ngày mới, cron 00:00 xoá `pd:<hôm qua>`.
// Nên cron 00:00 (index.js daily, chạy TRƯỚC khi xoá pd) chụp số W của hôm qua của mọi người vào MỘT dòng kv `qw:<hôm qua>` (bảng kv có sẵn, không migration),
// dọn dòng `qw:` cũ hơn. Karaoke đọc thẳng `karaoke_plays.day` (không mất). Ai ghi trong vài giây giữa 00:00 và lúc cron chạy thì có thể mất số hôm qua (chấp nhận).
export const GRACE_H = 12;
export const graceOpen = (now) => new Date(now + 7 * 3_600_000).getUTCHours() < GRACE_H;
export async function questSnap(db, day) {
  const [pls, fus, pds, fps] = await Promise.all([
    db.prepare('SELECT email, day, daily, pet_id FROM players').all(), // ~vài chục hàng: cần cả pet_id của người hôm qua chỉ làm Nông Trại
    safe(db.prepare('SELECT email, helps FROM farm_users').all()),
    safe(db.prepare('SELECT email, n FROM farm_inv WHERE item = ?').bind(`pd:${day}`).all()),
    safe(db.prepare('SELECT email, beds FROM farm_plots WHERE email IS NOT NULL').all()),
  ]);
  const by = new Map(), get = (e) => { let x = by.get(e); if (!x) by.set(e, (x = {})); return x; };
  const pets = new Set(pls.results.filter((r) => r.pet_id).map((r) => r.email));
  for (const r of pls.results) if (r.day === day) get(r.email).pl = r;
  for (const r of fus?.results || []) if (J(r.helps, {}).day === day) get(r.email).fu = r;
  for (const r of pds?.results || []) get(r.email).pdN = r.n;
  for (const r of fps?.results || []) if (by.has(r.email)) by.get(r.email).beds = r.beds;
  const snap = {};
  for (const [email, x] of by) { const w = wFrom(x, day); delete w.have[11]; snap[email] = { h: w.have, f: w.hasFarm ? 1 : 0, p: pets.has(email) ? 1 : 0 }; }
  await db.batch([
    db.prepare('INSERT OR IGNORE INTO kv (k, v) VALUES (?, ?)').bind(`qw:${day}`, JSON.stringify(snap)), // chạy lại cùng đêm: giữ bản chụp đầu (số chưa bị về 0)
    db.prepare("DELETE FROM kv WHERE k >= 'qw:' AND k < ?").bind(`qw:${day}`),
  ]);
  return Object.keys(snap).length;
}
// Số W hôm qua của một người: bản chụp cron + karaoke đọc thẳng. Không có trong bản chụp ⇒ null.
async function wPrev(db, email, day) {
  const row = await safe(db.prepare('SELECT v FROM kv WHERE k = ?').bind(`qw:${day}`).first()), x = row ? J(row.v, {})[email] : null;
  if (!x) return null;
  return { have: { ...x.h, 11: (Number(await karaMax(db, email, day)) || 0) >= 90 ? 1 : 0 }, hasFarm: !!x.f, hasPet: !!x.p };
}

// Hỏi Convex các việc C đã xong (POST /quest/check, khoá TOP3_SECRET). Trả Set id; lỗi ⇒ ném 503 (không cộng khi chưa kiểm được).
export async function cDone(env, email, day) {
  if (!env.CONVEX_SITE_URL || !env.TOP3_SECRET) qfail(503, 'convex');
  let res;
  try { res = await fetch(`${env.CONVEX_SITE_URL.replace(/\/+$/, '')}/quest/check`, { method: 'POST', headers: { Authorization: `Bearer ${env.TOP3_SECRET}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, day }), signal: AbortSignal.timeout(8000) }); }
  catch { qfail(503, 'convex'); }
  if (!res.ok) qfail(503, 'convex');
  const r = await res.json().catch(() => null);
  if (!r || r.day !== day || !Array.isArray(r.done)) qfail(503, 'convex');
  return new Set(r.done.filter((x) => Number.isInteger(x) && BY_ID.get(x)?.src === 'C'));
}

const claimedOf = async (db, email, day) => !!(await db.prepare("SELECT 1 AS x FROM ledger WHERE kind = 'quest' AND ref = ?").bind(refOf(day, email)).first());
function rows(day, w) {
  return personal(questsOf(day), w.hasFarm).map(({ id, sub }) => {
    const q = BY_ID.get(id), have = q.src === 'W' ? Math.min(q.need, Number(w.have[id]) || 0) : null;
    return { id, sub, src: q.src, need: q.need, have, done: q.src === 'W' ? have >= q.need : null }; // việc C: done = null (máy khách hỏi Convex quest:mine)
  });
}

// GET /quest. prev: bộ hôm qua khi còn trước 12:00 VN và có bản chụp của người này (để nút nhận bù), không thì null.
export async function questGet(env, user, now) {
  const db = env.DB, day = vnDay(now), w = await wCounts(db, user.email, day);
  let prev = null;
  if (graceOpen(now)) {
    const yd = addDays(day, -1), wp = await wPrev(db, user.email, yd);
    if (wp) prev = { day: yd, list: rows(yd, wp), claimed: await claimedOf(db, user.email, yd), until: dayStart(day) + GRACE_H * 3_600_000 };
  }
  return { day, now, reward: REWARD, list: rows(day, w), claimed: await claimedOf(db, user.email, day), eligible: w.hasPet || w.hasFarm, hasFarm: w.hasFarm, prev };
}

// POST /quest/claim { day? }: mặc định hôm nay; `day` = hôm qua chỉ nhận được trước 12:00 VN hôm nay (sau đó 409 het-han). Không nhận số nào khác từ máy khách.
export async function questClaim(env, user, now, b = {}) {
  const db = env.DB, today = vnDay(now), yd = addDays(today, -1);
  const day = b?.day == null || b.day === today ? today : b.day === yd ? yd : null;
  if (!day) qfail(400, 'bad');
  if (day === yd && !graceOpen(now)) qfail(409, 'het-han');
  if (await claimedOf(db, user.email, day)) qfail(409, 'da-nhan');
  const w = day === today ? await wCounts(db, user.email, day) : await wPrev(db, user.email, day);
  if (!w) qfail(409, 'chua-du', { left: [] }); // hôm qua không có số (không chụp được / không làm gì)
  const list = rows(day, w);
  if (list.length !== COUNT) qfail(500, 'server');
  if (!w.hasPet && !w.hasFarm) qfail(409, 'chua-mo', { msg: 'Có pet hoặc ruộng mới nhận được' }); // như chip (eligible)
  // việc W (D1) kiểm trước; còn thiếu thì trả ngay, KHÔNG gọi Convex (bấm nhận khi chưa đủ không tốn hạn mức Convex).
  const leftW = list.filter((r) => r.src === 'W' && !r.done);
  if (leftW.length) qfail(409, 'chua-du', { left: leftW.map((r) => r.id), list });
  const needC = list.filter((r) => r.src === 'C');
  if (needC.length) { const c = await cDone(env, user.email, day); for (const r of needC) r.done = c.has(r.id); }
  const left = list.filter((r) => !r.done);
  if (left.length) qfail(409, 'chua-du', { left: left.map((r) => r.id), list });
  // MỘT batch: tạo hàng ví nếu chưa có (người chỉ chơi Nông Trại) · dòng sổ (UNIQUE ⇒ nhận lần hai thì cả batch quay lui) · cộng ví · chặn trần ngày.
  try {
    await db.batch([
      db.prepare('INSERT OR IGNORE INTO players (email, name, seen_at, created_at) VALUES (?, ?, ?, ?)').bind(user.email, user.name, now, now),
      db.prepare('INSERT INTO ledger (email, kind, amount, ref, day, at, note) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(user.email, 'quest', REWARD, refOf(day, user.email), day, now, JSON.stringify(list.map((r) => r.id))),
      db.prepare('UPDATE players SET balance = balance + ?, ver = ver + 1 WHERE email = ?').bind(REWARD, user.email), db.prepare(GUARD),
      db.prepare("INSERT INTO txn_guard(ok) SELECT 0 WHERE (SELECT COALESCE(SUM(amount), 0) FROM ledger WHERE email = ? AND kind = 'quest' AND day = ?) > ?").bind(user.email, day, REWARD),
    ]);
  } catch (e) {
    if (/UNIQUE constraint failed: ledger/.test(String(e?.message || e))) qfail(409, 'da-nhan');
    if (/CHECK constraint failed: ok = 1/.test(String(e?.message || e))) qfail(409, 'da-nhan');
    throw e;
  }
  const bal = await db.prepare('SELECT balance FROM players WHERE email = ?').bind(user.email).first();
  return { ok: true, day, amount: REWARD, balance: bal?.balance ?? null };
}
