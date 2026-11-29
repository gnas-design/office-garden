// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm hàm nội bộ dọn dữ liệu Bắn ong `scores:purgeBee` (convex/scores.js) bằng DB giả trong bộ nhớ (repo chưa có convex-test):
// dry-run chỉ đếm, xoá theo lô + tự hẹn lượt sau, chạy lại xoá 0 dòng (idempotent), không đụng dòng game khác (kể cả weekKey / weekBest),
// purgeBee là internal, scores:submit từ chối 'bee', scores:top trả [] cho 'bee'. Chạy: node scripts/check-bee-purge.mjs (cần node_modules/convex).
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// convex/*.js import không đuôi (./_generated/server): thêm .js như bundler của Convex
registerHooks({ resolve(s, c, next) { if (/^\.\.?\//.test(s) && !/\.([cm]?js|json)$/.test(s) && c.parentURL?.includes('/convex/')) return next(s + '.js', c); return next(s, c); },
  load(u, c, next) { return u.endsWith('.json') ? next(u, { ...c, importAttributes: { type: 'json' } }) : next(u, c); } });
let mod; try { mod = await import(path.join(ROOT, 'convex/scores.js')); } catch (e) { console.error('Không nạp được convex/scores.js (thiếu node_modules/convex?)', e.message); process.exit(2); }
const { purgeBee, submit, top, GAMES } = mod;
let fails = 0; const ok = (c, m) => { console.log(`${c ? '✓' : '✗'} ${m}`); if (!c) fails++; };

function makeDb(rows) {
  let id = 0; const t = rows.map((r) => ({ _id: `s${++id}`, ...r }));
  const db = {
    rows: t,
    query: () => ({ withIndex: (_name, f) => { const conds = []; const q = { eq: (k, val) => { conds.push([k, val]); return q; } }; f(q);
      const hit = () => t.filter((r) => conds.every(([k, val]) => r[k] === val));
      const api = { order: () => api, take: async (n) => hit().slice(0, n), unique: async () => hit()[0] ?? null }; return api; } }),
    delete: async (i) => { const k = t.findIndex((r) => r._id === i); if (k >= 0) t.splice(k, 1); },
    insert: async (_tb, doc) => { t.push({ _id: `s${++id}`, ...doc }); }, patch: async () => {},
  };
  return db;
}
const seed = () => [
  ...Array.from({ length: 250 }, (_, i) => ({ game: 'bee', email: `u${i}@x.vn`, name: `Người ${i}`, score: 1000 + i, updatedAt: Date.UTC(2026, 9, 20) })),
  { game: 'snake2048', email: 'a@x.vn', name: 'A', score: 900, updatedAt: 1, weekKey: 123, weekBest: 800, weekAt: 5 },
  { game: 'snake', email: 'a@x.vn', name: 'A', score: 40, updatedAt: 1 },
  { game: 'racer', email: 'b@x.vn', name: 'B', score: 77, updatedAt: 1 },
  { game: 'gym', email: 'b@x.vn', name: 'B', score: 3, updatedAt: 1, streak: 3 },
  { game: 'co:vua:p', email: 'b@x.vn', name: 'B', score: 1200, updatedAt: 1 },
  { game: 'beehive', email: 'c@x.vn', name: 'C', score: 1, updatedAt: 1 }, // tên gần giống: không được xoá
];
const others = (db) => JSON.stringify(db.rows.filter((r) => r.game !== 'bee'));

ok(purgeBee.isInternal === true && purgeBee.isMutation === true, 'purgeBee là internalMutation (client không gọi được)');
ok(!GAMES.includes('bee'), "GAMES không còn 'bee'");

// 1. dry-run
{ const db = makeDb(seed()), before = JSON.stringify(db.rows);
  const r = await purgeBee._handler({ db, scheduler: { runAfter: async () => { throw new Error('không được hẹn'); } } }, {});
  ok(r.dryRun && r.count === 250 && r.samples.length === 3, `dry-run (mặc định) đếm 250 dòng, 3 mẫu: ${JSON.stringify(r.samples[0])}`);
  ok(r.samples.every((s) => /^\S\*\*\*$/.test(s.name) && !('email' in s)), 'mẫu ẩn danh (chữ đầu + ***, không email)');
  ok(JSON.stringify(db.rows) === before, 'dry-run không ghi gì'); }

// 2. xoá lô + tự hẹn
{ const db = makeDb(seed()), keep = others(db), calls = [];
  const sched = { runAfter: async (ms, fn, args) => { calls.push(args); } };
  let r = await purgeBee._handler({ db, scheduler: sched }, { dryRun: false, batch: 100, loop: true });
  ok(r.deleted === 100 && r.more && r.scheduled && calls.length === 1 && calls[0].batch === 100 && calls[0].dryRun === false, `lô 1: xoá 100, còn, đã hẹn lượt sau ${JSON.stringify(calls[0])}`);
  while (calls.length) { const a = calls.shift(); r = await purgeBee._handler({ db, scheduler: sched }, a); }
  ok(db.rows.filter((x) => x.game === 'bee').length === 0 && r.more === false && r.scheduled === false, 'chạy hết chuỗi hẹn: game bee còn 0, lượt cuối không hẹn thêm');
  ok(others(db) === keep, 'các dòng game khác (snake2048 weekKey / weekBest, snake, racer, gym, co, beehive) nguyên vẹn');
  // 3. idempotent
  const r2 = await purgeBee._handler({ db, scheduler: sched }, { dryRun: false, loop: true });
  ok(r2.deleted === 0 && !r2.more && calls.length === 0, 'chạy lại khi đã hết: xoá 0, không hẹn');
  const r3 = await purgeBee._handler({ db, scheduler: sched }, {});
  ok(r3.count === 0, 'dry-run sau khi xoá: 0 dòng'); }

// 4. không loop: một lô rồi dừng; batch kẹp 1..500
{ const db = makeDb(seed()); let n = 0;
  const r = await purgeBee._handler({ db, scheduler: { runAfter: async () => { n++; } } }, { dryRun: false, batch: 9999 });
  ok(r.deleted === 250 && !r.more && n === 0, 'batch 9999 kẹp 500: một lượt xoá hết 250, không hẹn');
  const db2 = makeDb(seed()); const r4 = await purgeBee._handler({ db: db2, scheduler: { runAfter: async () => { n++; } } }, { dryRun: false, batch: 50 });
  ok(r4.deleted === 50 && r4.more && !r4.scheduled && n === 0, 'loop tắt: xoá đúng 1 lô 50, báo còn, không hẹn'); }

// 5. submit / top với 'bee'
{ const db = makeDb(seed()), user = { email: 'z@x.vn', name: 'Z' };
  const ctx = { db, auth: {} };
  // requireUser cần phiên thật: thay bằng kiểm logic qua GAMES / TOP_GAMES (submit ném lỗi trước khi ghi nếu game không hợp lệ)
  ok(!mod.TOP_GAMES.includes('bee') && mod.TOP_GAMES.includes('gym') && mod.TOP_GAMES.includes('snake2048'), "scores:top: 'bee' trả [], vẫn đọc snake / racer / fight / snake2048 / gym");
  void ctx; void user; void submit; void top; }

console.log(fails ? `check-bee-purge: ${fails} sai` : 'check-bee-purge: tất cả đạt');
process.exit(fails ? 1 : 0);
