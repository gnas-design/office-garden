// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đo số câu và số dòng D1 đọc / ghi của GET /garden và POST /act trên D1 local (getPlatformProxy, như test/api.test.mjs).
// So hai bản Worker: node scripts/measure-garden-reads.mjs [thư mục src, mặc định ../src]
// Bản cũ: mkdir -p .old && git archive <commit> pet-worker/src | tar -x -C .old --strip-components=1 && node scripts/measure-garden-reads.mjs .old/src
// Dựng 19 pet (giống prod 27/10): 10 con nhận nuôi chưa ai chăm, 9 con đã chăm; đo ở 4 thời điểm (trước / sau mốc 24 giờ, sau 5 ngày).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { getPlatformProxy } from 'wrangler';

const srcDir = path.resolve(process.argv[2] || new URL('../src', import.meta.url).pathname);
const worker = (await import(pathToFileURL(path.join(srcDir, 'index.js')))).default;
const { sign } = await import(pathToFileURL(path.join(srcDir, 'token.js')));
const { dayStart } = await import(pathToFileURL(path.join(srcDir, 'time.js')));
const SECRET = 'measure-secret-0123456789abcdef', HOUR = 3_600_000;
const at = (day, hh = 0, mm = 0) => dayStart(day) + hh * HOUR + mm * 60_000; // 2026-11-02 là thứ Hai

const px = await getPlatformProxy({ configPath: new URL('../wrangler.jsonc', import.meta.url).pathname, persist: false });
const raw = px.env.DB;
let stats = { q: 0, read: 0, write: 0 };
const track = (r) => { stats.q++; stats.read += r?.meta?.rows_read || 0; stats.write += r?.meta?.rows_written || 0; return r; };
const wrapStmt = (st) => new Proxy(st, { get(t, k) {
  if (k === 'bind') return (...a) => wrapStmt(t.bind(...a));
  if (k === 'all' || k === 'run') return async (...a) => track(await t[k](...a));
  if (k === 'first') return async (...a) => { const r = await t.all(...a); track(r); return r.results?.[0] ?? null; };
  const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
} });
const DB = new Proxy(raw, { get(t, k) {
  if (k === 'prepare') return (s) => wrapStmt(t.prepare(s));
  if (k === 'batch') return async (list) => { const rs = await t.batch(list.map((x) => x.__target || x)); rs.forEach(track); return rs; };
  const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
} });
const env = { DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173' };
for (const f of ['0001_init.sql', '0002_species.sql', '0004_clean_stats.sql', '0005_clean_at.sql']) {
  const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
  for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await raw.prepare(s).run();
}
const call = async (email, method, p, body) => {
  const iat = Math.floor(Number(env.PET_FAKE_NOW) / 1000);
  const t = await sign('v1.', { e: email, n: email.split('@')[0], m: 1, a: 0, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request(`https://pet.test${p}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
  return res.json();
};
env.PET_FAKE_NOW = String(at('2026-11-02', 9));
const BR = [['cat', 'mainecoon'], ['cat', 'fold'], ['cat', 'sphynx'], ['dog', 'phuquoc'], ['dog', 'corgi'], ['dog', 'pug']];
let aid = 0;
for (let i = 0; i < 19; i++) {
  const [species, breed] = BR[i % BR.length];
  await call(`u${i}@x.vn`, 'POST', '/adopt', { aid: `aid-${++aid}-xxxxxxxx`, species, breed, name: `Pet${i}` });
}
env.PET_FAKE_NOW = String(at('2026-11-02', 15)); // 9 con được chủ vuốt ve (tương tác), 10 con không ai chăm
for (let i = 0; i < 9; i++) {
  const g = await call(`u${i}@x.vn`, 'GET', '/garden'); const id = g.pets.find((x) => x.mine)?.id;
  await call(`u${i}@x.vn`, 'POST', '/act', { aid: `aid-${++aid}-xxxxxxxx`, acts: [{ t: 'stroke', pet: id, dt: 0, ms: 6000, hit: 12, miss: 1 }] });
}
const out = [];
for (const [label, t] of [['T2 16:00 (trước 24 giờ)', at('2026-11-02', 16)], ['T3 10:00 (qua mốc 24 giờ)', at('2026-11-03', 10)], ['T3 10:05 (đọc lại)', at('2026-11-03', 10, 5)], ['T2 tuần sau 10:00 (qua 5 ngày)', at('2026-11-09', 10)]]) {
  env.PET_FAKE_NOW = String(t);
  stats = { q: 0, read: 0, write: 0 }; const g = await call('u18@x.vn', 'GET', '/garden');
  out.push({ label, garden: { ...stats }, board: g.pets.filter((x) => x.board).length });
}
// ---- Chơi tự do `act:'play'`: số dòng ghi mỗi lô, và tệ nhất một người spam cả ngày ----
// Ngày mới, mọi pet coi như đã được chăm (không lên bảng), Vui 50. u0 gửi một lô play mỗi 50 s từ 8:00 tới 20:00 (864 lô),
// lần lượt qua 19 pet (pet của mình kèm 3 snack ở lô đầu), mỗi lô 24 chạm (nhiều hơn mức kẹp, máy chủ tự kẹp).
const play = { perLo: {}, spam: null };
{
  const day = '2026-11-16', T0 = at(day, 8);
  env.PET_FAKE_NOW = String(T0);
  await raw.prepare(`UPDATE pets SET status = 'ok', board_at = NULL, prio_until = NULL, prev_owner = NULL, offer_to = NULL, offer_until = NULL, care_at = ?, care_day = ?, upd_at = ?, vui = 50, ver = ver + 1`).bind(T0, day, T0).run();
  const g = await call('u0@x.vn', 'GET', '/garden'), petIds = g.pets.map((x) => x.id), mine = g.pets.find((x) => x.mine)?.id;
  const lo = async (email, pet, t, acts) => { env.PET_FAKE_NOW = String(t); stats = { q: 0, read: 0, write: 0 }; const r = await call(email, 'POST', '/act', { aid: `aid-${++aid}-xxxxxxxx`, acts: acts.map((a) => ({ t: 'play', pet, dt: 0, ...a })) }); return { ...stats, ok: !!r.results?.[0]?.ok, why: r.results?.[0]?.why }; };
  play.perLo.mine = await lo('u0@x.vn', mine, T0 + 60_000, [{ taps: 12, snacks: 1 }]);
  play.perLo.other = await lo('u1@x.vn', mine, T0 + 61_000, [{ taps: 12 }]);
  play.perLo.wait = await lo('u1@x.vn', mine, T0 + 70_000, [{ taps: 12 }]);
  let rows = 0, writes = 0, n = 0, i = 0;
  for (let t = T0 + 180_000; t < at(day, 20); t += 50_000, n++) {
    const pet = petIds[i++ % petIds.length], r = await lo('u0@x.vn', pet, t, [{ taps: 24, ...(pet === mine ? { snacks: 3 } : {}) }]);
    rows += r.write; if (r.ok) writes++;
  }
  play.perLo.capped = await lo('u0@x.vn', mine, at(day, 20, 30), [{ taps: 12 }]);
  play.spam = { lo: n, loCoGhi: writes, dongGhi: rows };
}
// ---- Dọn lẻ `act:'clean'` (Công Đức dọn lẻ): số dòng ghi mỗi lô. Ngày mới 8:00 mọi pet sạch phân, 11:00 mỗi pet ~6 cục < 3 giờ.
// own4: chủ dọn 4 cục pet mình (bản mới: +1 🪷 → thêm 1 dòng ledger clean_own); own1: chủ dọn 1 cục (chưa đủ 4: không thêm dòng);
// help3: người khác dọn 3 cục (bản mới: +1 🪷 → thêm 1 dòng ledger clean_help); help1: người khác dọn 1 cục.
const clean = {};
{
  const day = '2026-11-23', T0 = at(day, 8);
  await raw.prepare(`UPDATE pets SET status = 'ok', board_at = NULL, prio_until = NULL, prev_owner = NULL, offer_to = NULL, offer_until = NULL, care_at = ?, care_day = ?, upd_at = ?, poop = 0, poop_acc = 0, poop_age = 0, poops = NULL, ver = ver + 1`).bind(T0, day, T0).run();
  env.PET_FAKE_NOW = String(at(day, 11));
  const g = await call('u2@x.vn', 'GET', '/garden'), p2 = g.pets.find((x) => x.mine), p3 = g.pets.find((x) => x.owner === 'u3' || x.ownerName === 'u3') || g.pets.find((x) => !x.mine && x.poop >= 4);
  const lo = async (email, pet, n, t) => { env.PET_FAKE_NOW = String(t); stats = { q: 0, read: 0, write: 0 }; const r = await call(email, 'POST', '/act', { aid: `aid-${++aid}-xxxxxxxx`, acts: [{ t: 'clean', pet, dt: 0, n }] }); return { ...stats, ok: !!r.results?.[0]?.ok, n: r.results?.[0]?.n, coin: r.results?.[0]?.coin || 0 }; };
  clean.poop = { mine: p2.poop, other: p3.poop };
  clean.own4 = await lo('u2@x.vn', p2.id, 4, at(day, 11, 1));
  clean.help3 = await lo('u2@x.vn', p3.id, 3, at(day, 11, 2));
  clean.own1 = await lo('u4@x.vn', g.pets.find((x) => x.ownerName === 'u4')?.id || p3.id, 1, at(day, 11, 3));
  clean.help1 = await lo('u5@x.vn', p3.id, 1, at(day, 11, 4));
}
console.log(JSON.stringify({ src: path.relative(process.cwd(), srcDir), out, play, clean }, null, 1));
await px.dispose();
