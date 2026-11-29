// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm cờ Thiên Cảnh Đài chơi với người + Elo (đề xuất vận hành, UX thiết kế): node scripts/check-co-net.mjs [-v]
// Không mạng, không Convex thật: 1) Elo thuần (convex/lib/coelo.js) · 2) hàm Convex co:* với ctx giả (đối chiếu hai bên, trần, xin xử thắng 10 phút, CO_ELO_OFF)
// 3) relay thật (relay/src/index.js, Durable Object giả): kênh co chỉ chuyển trong cùng bàn, trần tốc độ / cỡ / số người nhận · 4) net.js: 2 máy + người xem qua relay giả,
// đồng hồ giả (mời chéo, nước đi, lệch ván, xin hoà, chịu thua, hết giờ, rớt mạng 60 s, emoji, xem giữa ván, đếm tin / ván).
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({ resolve(s, c, next) {
  if (s === 'cloudflare:workers') return { url: 'data:text/javascript,' + encodeURIComponent('export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }'), shortCircuit: true };
  try { return next(s, c); } catch (e) { if (/^\.{1,2}\//.test(s) && !/\.[a-z]+$/.test(s)) return next(s + '.js', c); throw e; }
}, load(u, c, next) { return u.endsWith('.json') ? next(u, { ...c, importAttributes: { type: 'json' } }) : next(u, c); } });
const verbose = process.argv.includes('-v');
let bad = 0;
const ok = (cond, msg) => { if (!cond) bad++; if (!cond || verbose) console.log(`${cond ? '✓' : '✗'} ${msg}`); };
const throws = async (f) => { try { await f(); return false; } catch { return true; } };

// ---------- 1) Elo thuần ----------
const E = await import(path.join(ROOT, 'convex/lib/coelo.js'));
{
  const a = E.eloStep(null, 1000, 1, 100);
  ok(a.score === 1016 && a.g === 1 && a.w === 1 && a.dd === 16 && E.START === 1000, 'Elo khởi đầu 1000; thắng người ngang điểm ván đầu: +16 (K 32)');
  const d = E.eloStep(null, 1000, 0.5, 100); ok(d.delta === 0 && d.dr === 1, 'hoà ngang điểm: ±0, đếm hoà');
  const k10 = E.eloStep({ score: 1000, g: 9, day: 100, dd: 0 }, 1000, 1, 100), k20 = E.eloStep({ score: 1000, g: 10, day: 100, dd: 0 }, 1000, 1, 100);
  ok(k10.delta === 16 && k20.delta === 10, 'K = 32 trong 10 ván đầu (ván thứ 10: +16), từ ván 11 K = 20 (+10)');
  const cap = E.eloStep({ score: 1000, g: 3, day: 100, dd: 140 }, 1400, 1, 100); ok(Math.abs(cap.delta - 32 * (1 - E.expect(1000, 1400))) < 1e-9 && cap.dd > 150 && !('capped' in cap), 'không còn trần ±150 / ngày (): đã +140 vẫn cộng đủ +29');
  const nd = E.eloStep({ score: 1000, g: 3, day: 99, dd: 150 }, 1000, 1, 100); ok(nd.delta === 16 && nd.dd === 16, 'sang ngày mới: Elo đổi trong ngày (chỉ để hiện) về 0');
  const lo = E.eloStep({ score: 1000, g: 3, day: 100, dd: -145 }, 600, 0, 100); ok(Math.abs(lo.delta + 32 * E.expect(1000, 600)) < 1e-9 && lo.dd < -150, 'thua cũng trừ đủ, không kẹp −150');
  ok(!('DAY_CAP' in E) && !('PAIR_MAX' in E) && !('BOT_DAY_MAX' in E), 'coelo: không còn hằng trần DAY_CAP / PAIR_MAX / BOT_DAY_MAX');
  ok(Math.abs(E.lotoX(1000, 1000, 2) - 16) < 1e-9 && Math.abs(E.lotoX(1000, 1000, 5) - 4) < 1e-9 && E.lotoX(900, 1100, 3) < E.lotoX(1100, 900, 3), 'lô tô: x = 32 · E(thua, thắng) / (n − 1): 2 người ngang điểm ±16, 5 người ±4 mỗi cặp; thua người mạnh hơn mất ít hơn');
  ok(E.short('vua', 19) && !E.short('vua', 20) && E.short('caro', 11) && !E.short('caro', 12), 'ván ngắn không tính: dưới 10 nước mỗi bên (caro dưới 6)');
  ok(E.BOT_ELO.de === 800 && E.BOT_ELO.vua === 1100 && E.BOT_ELO.kho === 1400, 'Elo máy Dễ 800 / Vừa 1100 / Khó 1400');
  ok(E.pairOk('w', 'l') && E.pairOk('d', 'd') && !E.pairOk('w', 'w') && !E.pairOk('d', 'l'), 'đối chiếu hai bên: thắng / thua hoặc cả hai hoà');
}

// ---------- 2) Convex co:* (ctx giả) ----------
const C = await import(path.join(ROOT, 'convex/co.js'));
const { vnDay } = await import(path.join(ROOT, 'convex/lib/gymcore.js'));
function mkCtx() {
  const T = { sessions: [], users: [], scores: [], coMatches: [], settings: [], settingsText: [] }, st = { reads: 0, writes: 0 }; let n = 0;
  for (const [tk, email, name] of [['ta', 'a@x.vn', 'Sang'], ['tb', 'b@x.vn', 'Kim'], ['tc', 'c@x.vn', 'Minh']]) { T.sessions.push({ _id: `s${tk}`, token: tk, email, name, expiresAt: Date.now() + 864e5 }); T.users.push({ _id: `u${tk}`, email, name, nameKey: name.toLowerCase() }); }
  const db = {
    query: (t) => ({ withIndex: (_i, f) => { const conds = []; const q = { eq: (k, v) => { conds.push((r) => r[k] === v); return q; }, gt: (k, v) => { conds.push((r) => r[k] > v); return q; } }; f?.(q);
      let desc = false; const rows = () => { st.reads++; const l = T[t].filter((r) => conds.every((c) => c(r))); return desc ? l.slice().reverse() : l; };
      const api = { order: (o) => { desc = o === 'desc'; return api; }, unique: async () => rows()[0] ?? null, first: async () => rows()[0] ?? null, take: async (k) => rows().slice(0, k) };
      return api; } }),
    insert: async (t, doc) => { st.writes++; const _id = `${t}${++n}`; T[t].push({ _id, _creationTime: n, ...doc }); return _id; },
    patch: async (id, doc) => { st.writes++; for (const k of Object.keys(T)) { const r = T[k].find((x) => x._id === id); if (r) Object.assign(r, doc); } },
  };
  return { ctx: { db }, T, st };
}
const realNow = Date.now; let fakeNow = realNow();
Date.now = () => fakeNow;
const adv = (ms) => { fakeNow += ms; };
{
  const { ctx, T, st } = mkCtx(), base = { token: 'ta', game: 'vua', lv: 'vua', res: 'w', n: 40, ms: 120_000, clean: true };
  const r = await C.botResultHandler(ctx, base);
  ok(r.delta === 20 && r.elo === 1020 && st.writes === 1 && T.scores[0].game === 'co:vua:m' && T.scores[0].md === 1 && T.scores[0].g === 1, `máy Vừa (1100) thắng ván đầu: +${r.delta} (32 × 0,64), 1 dòng scores co:vua:m, ghi 1 lần`);
  ok(await throws(() => C.botResultHandler(ctx, base)), 'báo ván máy dồn < 20 s: từ chối');
  adv(25_000); const w0 = st.writes;
  const u1 = await C.botResultHandler(ctx, { ...base, clean: false }), u2 = await C.botResultHandler(ctx, { ...base, n: 15 });
  ok(u1.unrated === 'undo' && u2.unrated === 'short' && st.writes === w0, 'ván có đi lại / gợi ý hoặc ván ngắn: không tính, 0 ghi');
  ok(await throws(() => C.botResultHandler(ctx, { ...base, ms: 1000 })) && await throws(() => C.botResultHandler(ctx, { ...base, lv: 'sieu' })) && await throws(() => C.botResultHandler(ctx, { ...base, game: 'oaq' })), 'thời lượng / mức máy / trò sai: từ chối');
  T.scores[0].md = 20; T.scores[0].day = vnDay(fakeNow); const w1 = st.writes, cap = await C.botResultHandler(ctx, base);
  ok(Number.isFinite(cap.delta) && cap.delta !== 0 && !cap.unrated && st.writes === w1 + 1 && T.scores[0].md === 21, 'ván máy thứ 21 trong ngày vẫn tính Elo (bỏ trần 20 ván / ngày, ), ghi 1 lần');
  ok(await throws(() => C.botResultHandler(ctx, { ...base, token: 'sai' })), 'token sai: từ chối (requireUser)');
}
{
  const { ctx, T } = mkCtx(), A = { token: 'ta', mid: 'abc123', game: 'tuong', opp: 'Kim', res: 'w', n: 41, why: 'mate', ms: 300_000 }, B = { ...A, token: 'tb', opp: 'Sang', res: 'l' };
  const r1 = await C.pvpResultHandler(ctx, A); adv(1000); const r2 = await C.pvpResultHandler(ctx, B);
  const ra = T.scores.find((x) => x.email === 'a@x.vn'), rb = T.scores.find((x) => x.email === 'b@x.vn');
  ok(r1.pending && r2.delta === -16 && r2.elo === 984 && ra.score === 1016 && rb.score === 984 && ra.game === 'co:tuong:p' && T.coMatches[0].res === 'w' && !T.coMatches[0].pending, 'người: hai bên cùng báo khớp → Elo cả hai (1016 / 984), dòng co:tuong:p');
  const again = await C.pvpResultHandler(ctx, A); ok(again.delta === 16 && again.elo === 1016, 'người báo trước gọi lại cùng mid: nhận kết quả đã tính, không ghi thêm');
  adv(20_000); await C.pvpResultHandler(ctx, { ...A, mid: 'dis001' }); adv(1000); const dz = await C.pvpResultHandler(ctx, { ...B, mid: 'dis001', res: 'w' });
  ok(dz.disputed && T.coMatches.find((m) => m.mid === 'dis001').disputed, 'hai bên cùng nhận thắng: bỏ ván (disputed), không đổi Elo');
  adv(20_000); await C.pvpResultHandler(ctx, { ...A, mid: 'drw001', res: 'd' }); adv(1000); const dr = await C.pvpResultHandler(ctx, { ...B, mid: 'drw001', res: 'd' }); ok(Number.isFinite(dr.delta) && T.scores.find((x) => x.email === 'b@x.vn').dr === 1, 'hai bên cùng báo hoà: tính hoà');
  adv(20_000); await C.pvpResultHandler(ctx, { ...A, mid: 'cap001' }); adv(1000); await C.pvpResultHandler(ctx, { ...B, mid: 'cap001' });
  adv(20_000); await C.pvpResultHandler(ctx, { ...A, mid: 'cap002' }); adv(1000); const c4 = await C.pvpResultHandler(ctx, { ...B, mid: 'cap002' });
  ok(!c4.capped && Number.isFinite(c4.delta) && c4.delta !== 0 && !T.coMatches.find((m) => m.mid === 'cap002').capped, 'ván thứ 4 của một cặp trong 24 giờ vẫn tính Elo (bỏ trần cặp 3 ván, )');
  adv(20_000); const sh = await C.pvpResultHandler(ctx, { ...A, mid: 'sho001', n: 12 }); ok(sh.unrated === 'short', 'ván người ngắn: không tính, không ghi dòng chờ');
  await C.pvpResultHandler(ctx, { ...A, mid: 'gap001' }); ok(await throws(() => C.pvpResultHandler(ctx, { ...A, mid: 'gap002' })), 'báo ván người dồn < 15 s: từ chối');
  ok(await throws(() => C.pvpResultHandler(ctx, { ...A, mid: 'x' })) && await throws(() => C.pvpResultHandler(ctx, { ...A, mid: 'opp001', opp: 'Sang' })) && await throws(() => C.pvpResultHandler(ctx, { ...A, mid: 'why001', why: 'hack' })), 'mã ván / đối thủ là chính mình / lý do lạ: từ chối');
}
{
  const { ctx, T } = mkCtx(), A = { token: 'ta', mid: 'clm001', game: 'caro', opp: 'Kim', res: 'w', n: 30, why: 'leave', ms: 200_000 };
  await C.pvpResultHandler(ctx, A); adv(5 * 60_000);
  const early = await C.pvpClaimHandler(ctx, { token: 'ta', mid: 'clm001' }); ok(early.wait > 0 && !T.scores.length, 'xin xử thắng trước 10 phút: chờ, không ghi');
  adv(5 * 60_000 + 1000); const cl = await C.pvpClaimHandler(ctx, { token: 'ta', mid: 'clm001' });
  ok(cl.claimed && cl.delta === 16 && T.scores.find((x) => x.email === 'a@x.vn')?.score === 1016 && !T.scores.some((x) => x.email === 'b@x.vn') && T.coMatches[0].claimed && T.coMatches[0].db === 0, 'sau 10 phút đối thủ không báo: xử thắng, CHỈ cộng người xin; người vắng không đổi Elo / không thêm ván ()');
  { const { ctx: c2, T: T2 } = mkCtx(); for (let i = 0; i < 4; i++) { adv(20_000); await C.pvpResultHandler(c2, { ...A, mid: `cap${i}xx`, opp: ['Kim', 'Minh', 'Kim', 'Minh'][i] }); } adv(11 * 60_000); let okN = 0, thr = false; for (let i = 0; i < 4; i++) { try { const r = await C.pvpClaimHandler(c2, { token: 'ta', mid: `cap${i}xx` }); if (r.claimed) okN++; } catch { thr = true; } }
    ok(okN === 3 && thr && T2.scores.filter((x) => x.email !== 'a@x.vn').length === 0, 'xin xử thắng tối đa 3 lần / 24 giờ; người vắng không bị trừ ở lần nào'); }
  adv(20_000); await C.pvpResultHandler(ctx, { ...A, mid: 'clm002', why: 'mate' }); adv(11 * 60_000); ok(await throws(() => C.pvpClaimHandler(ctx, { token: 'ta', mid: 'clm002' })), 'ván thắng vì chiếu hết (đối thủ phải tự báo): không xin xử thắng được');
  adv(20_000); await C.pvpResultHandler(ctx, { ...A, mid: 'clm003', res: 'l' }); adv(11 * 60_000); ok(await throws(() => C.pvpClaimHandler(ctx, { token: 'ta', mid: 'clm003' })), 'ván mình báo thua: không xin xử thắng');
  ok(await throws(() => C.pvpClaimHandler(ctx, { token: 'tb', mid: 'clm002' })), 'xin xử thắng ván không phải của mình: từ chối');
}
{
  const { ctx, T } = mkCtx();
  T.scores.push({ _id: 'x1', game: 'co:vua:p', email: 'a@x.vn', name: 'Sang', score: 1100, g: 3, w: 2, dr: 0, updatedAt: 1 }, { _id: 'x2', game: 'co:vua:p', email: 'b@x.vn', name: 'Kim', score: 1200, g: 1, w: 1, updatedAt: 1 }, { _id: 'x3', game: 'co:vua:m', email: 'c@x.vn', name: 'Minh', score: 900, g: 0, updatedAt: 1 }, { _id: 'x4', game: 'que', email: 'a@x.vn', name: 'Sang', score: 7, updatedAt: 1 });
  T.scores.sort((a, b) => a.score - b.score);
  const t = await C.topHandler(ctx, { token: 'ta' });
  ok(Object.keys(t.lists).length === 7 && 'loto:p' in t.lists && t.lists['vua:p'][0].name === 'Kim' && t.lists['vua:p'].length === 2 && !t.lists['vua:m'].length && t.me['vua:p'].elo === 1100 && !JSON.stringify(t).includes('@'), 'co:top: 1 truy vấn trả 7 bảng top 10 (3 trò × người / máy + lô tô) (bỏ người chưa có ván) + Elo của mình, không lộ email');
}
// ---------- 2b không giới hạn số ván: một cặp 50 ván, một người 100 ván máy liền; Elo đổi đúng, I/O mỗi ván cố định ----------
{
  const { ctx, T, st } = mkCtx(); let elo = { a: 1000, b: 1000 }, gOld = { a: 0, b: 0 }, okAll = true; const per = [];
  for (let i = 0; i < 50; i++) {
    const aWin = i % 3 !== 2, r0 = st.reads, w0 = st.writes; adv(20_000);
    await C.pvpResultHandler(ctx, { token: 'ta', mid: `pr${String(i).padStart(4, '0')}`, game: 'vua', opp: 'Kim', res: aWin ? 'w' : 'l', n: 40, why: 'mate', ms: 300_000 }); adv(1000);
    const r = await C.pvpResultHandler(ctx, { token: 'tb', mid: `pr${String(i).padStart(4, '0')}`, game: 'vua', opp: 'Sang', res: aWin ? 'l' : 'w', n: 40, why: 'mate', ms: 300_000 });
    const kA = gOld.a < 10 ? 32 : 20, kB = gOld.b < 10 ? 32 : 20, eA = E.expect(elo.a, elo.b), dA = kA * ((aWin ? 1 : 0) - eA), dB = kB * ((aWin ? 0 : 1) - (1 - eA));
    elo = { a: elo.a + dA, b: elo.b + dB }; gOld = { a: gOld.a + 1, b: gOld.b + 1 };
    if (Math.round(dB) !== r.delta || r.capped) okAll = false; per.push([st.reads - r0, st.writes - w0]);
  }
  const ra = T.scores.find((x) => x.email === 'a@x.vn' && x.game === 'co:vua:p'), rb = T.scores.find((x) => x.email === 'b@x.vn' && x.game === 'co:vua:p');
  ok(okAll && ra.g === 50 && rb.g === 50 && Math.abs(ra.score - elo.a) < 1e-6 && Math.abs(rb.score - elo.b) < 1e-6, `một cặp đánh 50 ván cờ vua liền: cả 50 ván tính Elo, đúng công thức (Sang ${Math.round(ra.score)}, Kim ${Math.round(rb.score)})`);
  ok(per.every(([r, w]) => r === per[0][0] && w === per[0][1]) && per[0][1] === 4, `I/O mỗi ván người cố định (${per[0][0]} lần đọc, ${per[0][1]} lần ghi), không tăng theo số ván đã chơi`);
  const { ctx: c2, T: T2, st: s2 } = mkCtx(); let e2 = 1000, g2 = 0, ok2 = true; const io = [];
  for (let i = 0; i < 100; i++) { adv(21_000); const r0 = s2.reads, w0 = s2.writes, res = i % 2 ? 'w' : 'l'; const r = await C.botResultHandler(c2, { token: 'tc', game: 'caro', lv: 'kho', res, n: 30, ms: 200_000, clean: true });
    const d = (g2 < 10 ? 32 : 20) * (E.RES[res] - E.expect(e2, 1400)); e2 += d; g2++; if (Math.round(d) !== r.delta) ok2 = false; io.push([s2.reads - r0, s2.writes - w0]); }
  ok(ok2 && T2.scores[0].g === 100 && Math.abs(T2.scores[0].score - e2) < 1e-6 && io.every(([r, w]) => r === 3 && w === 1), `một người 100 ván máy liền trong ngày: cả 100 ván tính Elo (Elo ${Math.round(e2)}), mỗi ván 3 đọc (phiên + settings khoá đăng nhập + điểm) + 1 ghi`);
  adv(21_000); ok(await throws(() => C.botResultHandler(c2, { token: 'tc', game: 'caro', lv: 'kho', res: 'w', n: 30, ms: 200_000, clean: true }).then(() => C.botResultHandler(c2, { token: 'tc', game: 'caro', lv: 'kho', res: 'w', n: 30, ms: 200_000, clean: true }))), 'vẫn chặn báo dồn < 20 s (chống đốt hạn mức)');
  adv(20_000); await C.pvpResultHandler(ctx, { token: 'ta', mid: 'tab001', game: 'vua', opp: 'Kim', res: 'w', n: 40, why: 'mate', ms: 300_000 });
  const tab2 = await C.pvpResultHandler(ctx, { token: 'ta', mid: 'tab001', game: 'vua', opp: 'Kim', res: 'w', n: 40, why: 'mate', ms: 300_000 }); ok(tab2.pending && T.coMatches.filter((m) => m.mid === 'tab001').length === 1, 'hai tab cùng tên báo cùng ván: tab thứ hai nhận lại dòng chờ, không tự khớp với chính mình, không ghi thêm');
}
// ---------- 2c) 🎱 lô tô: co:lotoResult (người thua báo, máy chủ kiểm kinh bằng rules.js) ----------
{
  const L = await import(path.join(ROOT, 'src/den/loto/rules.js'));
  const sd = 123457, seq = L.drawSeq(sd), row = L.ticket(sd, 'Sang', 0)[0].filter(Boolean), k = Math.max(...row.map((n) => seq.indexOf(n) + 1));
  const { ctx, T, st } = mkCtx(), ps = ['Sang', 'Kim', 'Minh'], base = { sd, w: 'Sang', v: 0, r: 0, k, ps };
  ok(L.isKinh(sd, 'Sang', 0, 0, k) && !L.isKinh(sd, 'Sang', 0, 0, k - 1), `ván thử: Sang kinh vé 1 hàng 1 ở số thứ ${k}`);
  const w0 = st.writes, r1 = await C.lotoResultHandler(ctx, { token: 'tb', ...base });
  const sA = T.scores.find((x) => x.email === 'a@x.vn' && x.game === 'co:loto:p'), sB = T.scores.find((x) => x.email === 'b@x.vn');
  ok(r1.delta === -8 && r1.elo === 992 && r1.dw === 8 && sA.score === 1008 && sA.g === 1 && sA.w === 1 && sB.score === 992 && sB.g === 1 && st.writes - w0 === 3, 'người thua 1 (Kim) báo: Kim −8, Sang (kinh) +8 (3 người: 32 · 0,5 / 2), 3 lần ghi');
  adv(1000); const r2 = await C.lotoResultHandler(ctx, { token: 'tc', ...base });
  ok(r2.delta < 0 && sA.g === 1 && sA.w === 1 && sA.score > 1015 && T.coMatches.filter((m) => m.mid === `lt${sd.toString(36)}`).length === 2, 'người thua 2 (Minh) báo: Sang cộng tiếp nhưng vẫn tính 1 ván / 1 thắng; mỗi người thua 1 dòng coMatches');
  const sum = T.scores.filter((x) => x.game === 'co:loto:p').reduce((a, x) => a + x.score - 1000, 0); ok(Math.abs(sum) < 1e-9, 'tổng Elo đổi của cả bàn = 0');
  const w1 = st.writes, again = await C.lotoResultHandler(ctx, { token: 'tb', ...base }); ok(again.delta === -8 && st.writes === w1, 'báo lại cùng ván: trả kết quả cũ, 0 ghi (hai tab cùng tên cũng vậy)');
  ok(await throws(() => C.lotoResultHandler(ctx, { token: 'ta', ...base })), 'người kinh tự báo: từ chối (Elo người kinh chỉ đến từ người thua xác nhận)');
  adv(30_000); const fake = await C.lotoResultHandler(ctx, { token: 'tb', ...base, sd: sd + 1 }); ok(fake.unrated === 'kinh' && !T.coMatches.some((m) => m.mid === `lt${(sd + 1).toString(36)}`), 'vé / hàng không kinh thật: không tính, không ghi');
  ok(await throws(() => C.lotoResultHandler(ctx, { token: 'tb', ...base, sd: 999, ps: ['Sang', 'Minh'] })) && await throws(() => C.lotoResultHandler(ctx, { token: 'tb', ...base, ps: ['Sang', 'Kim', 'Kim'] })) && await throws(() => C.lotoResultHandler(ctx, { token: 'tb', ...base, k: 3 })), 'mình không có trong ván / tên trùng / k < 5: từ chối');
  const { ctx: c3 } = mkCtx(); await C.lotoResultHandler(c3, { token: 'tb', ...base }); const sd2 = 777001, s2 = L.drawSeq(sd2), row2 = L.ticket(sd2, 'Sang', 1)[2].filter(Boolean), k2 = Math.max(...row2.map((n) => s2.indexOf(n) + 1));
  ok(await throws(() => C.lotoResultHandler(c3, { token: 'tb', sd: sd2, w: 'Sang', v: 1, r: 2, k: k2, ps })), 'báo ván lô tô kế tiếp dồn < 25 s: từ chối');
  const who = await C.lotoResultHandler(c3, { token: 'tc', sd: 31337, w: 'Ma', v: 0, r: 0, k: 90, ps: ['Ma', 'Minh'] }); ok(who.unrated === 'kinh' || who.unrated === 'who', 'người kinh không có tài khoản / vé sai: không tính');
}
{
  const { ctx, st } = mkCtx(); process.env.CO_ELO_OFF = '1';
  const rs = [await C.botResultHandler(ctx, { token: 'sai' }), await C.pvpResultHandler(ctx, { token: 'sai' }), await C.pvpClaimHandler(ctx, { token: 'sai' }), await C.topHandler(ctx, { token: 'sai' }), await C.lotoResultHandler(ctx, { token: 'sai' })];
  delete process.env.CO_ELO_OFF;
  ok(rs.every((r) => r.off) && st.reads === 0 && st.writes === 0, 'CO_ELO_OFF=1: cả 5 hàm (gồm lô tô) trả { off } ngay, 0 đọc 0 ghi (trước requireUser)');
  const src = readFileSync(path.join(ROOT, 'convex/co.js'), 'utf8');
  ok(['botResultHandler', 'pvpResultHandler', 'pvpClaimHandler', 'topHandler', 'lotoResultHandler'].every((h) => new RegExp(`${h}\\(ctx, [^)]*\\) \\{\\n\\s+if \\(eloOff\\(\\)\\) return \\{ off: true \\};\\n\\s+const user = await requireUser`).test(src)), 'mã nguồn: kiểm CO_ELO_OFF là dòng đầu, rồi mới requireUser (email / tên từ phiên)');
  const sch = readFileSync(path.join(ROOT, 'convex/schema.js'), 'utf8');
  ok(/coMatches: defineTable\(/.test(sch) && /\.index\('by_mid', \['mid'\]\)\.index\('by_a', \['a', 'at'\]\)/.test(sch) && /g: v\.optional\(v\.number\(\)\), \/\/ số ván đã tính Elo/.test(sch), 'schema: bảng mới coMatches (by_mid, by_a) + scores thêm trường optional');
}
Date.now = realNow;

// ---------- 3) relay thật: kênh co ----------
{
  globalThis.WebSocketPair = class { constructor() { return { 0: {}, 1: {} }; } };
  globalThis.WebSocketRequestResponsePair = class {};
  const { Room } = await import(path.join(ROOT, 'relay/src/index.js'));
  const src = readFileSync(path.join(ROOT, 'relay/src/index.js'), 'utf8');
  const sockets = [], store = new Map();
  const ctx = { getWebSockets: () => sockets, acceptWebSocket: (w) => sockets.push(w), setWebSocketAutoResponse() {}, blockConcurrencyWhile: (f) => f(), storage: { get: async (k) => store.get(k), put: async (k, v) => store.set(k, v) } };
  const room = new Room(ctx, {}); await new Promise((r) => setTimeout(r, 0));
  const mk = (name) => { const w = { name, got: [], att: null, readyState: 1, send(t) { this.got.push(JSON.parse(t)); }, close() {}, serializeAttachment(a) { this.att = a; }, deserializeAttachment() { return this.att; } }; sockets.push(w); room.save(w, { ok: true, name, pos: null, at: 0, watch: [] }); return w; };
  const a = mk('Sang'), b = mk('Kim'), w = mk('Minh'), x = mk('Hoa'), b2 = mk('Kim');
  const say = async (ws, m) => room.webSocketMessage(ws, JSON.stringify(m));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await say(a, { t: 'watch', table: 'co:tuong', on: true }); await say(b, { t: 'watch', table: 'co:tuong', on: true }); await say(w, { t: 'watch', table: 'co:tuong', on: true }); await say(x, { t: 'watch', table: 'co:vua', on: true });
  await say(a, { t: 'co', tb: 'tuong', k: 'mv', to: ['Kim', 'Minh', 'Hoa'], d: { mid: 'm1', m: 'ab', c: 1, n: 1 } });
  ok(b.got.at(-1)?.t === 'co' && b.got.at(-1).from === 'Sang' && b.got.at(-1).k === 'mv' && w.got.length === 1 && !x.got.length && !b2.got.length, 'relay co: chuyển tới tên trong `to` đang watch cùng bàn (đối thủ + người xem), không tới bàn khác / tab chưa vào bàn, kèm from theo phiên');
  await say(a, { t: 'co', tb: 'tuong', k: 'mv', to: ['Kim'], d: { mid: 'm1', n: 2 } }); ok(b.got.length === 1, 'relay co: mỗi tên ≤ 1 tin / 0,3 s (tin dồn bị bỏ)');
  await wait(320); await say(a, { t: 'co', tb: 'tuong', k: 'hack', to: ['Kim'], d: {} }); await say(a, { t: 'co', tb: 'tuong', k: 'mv', to: ['Kim'], d: { s: 'x'.repeat(1100) } }); await say(a, { t: 'co', tb: 'tuong', k: 'mv', to: ['Kim', 'Minh', 'Hoa', 'Lan'], d: {} }); await say(a, { t: 'co', tb: 'tuong', k: 'mv', to: ['Sang'], d: {} }); await say(a, { t: 'co', tb: 'tuong', k: 'mv', to: ['Kim'] });
  ok(b.got.length === 1, 'relay co: bỏ loại tin lạ, d > 1 KB, > 3 người nhận, gửi cho chính mình, thiếu d');
  await say(x, { t: 'co', tb: 'tuong', k: 'mv', to: ['Kim'], d: {} }); ok(b.got.length === 1, 'relay co: người gửi phải đang watch đúng bàn');
  await say(w, { t: 'watch', table: 'co:vua', on: true }); await wait(320); await say(a, { t: 'co', tb: 'tuong', k: 'emo', to: ['Minh'], d: { e: 1 } }); ok(w.got.length === 1 && room.state(w).watch.filter((t) => t.startsWith('co:')).length === 1, 'mỗi kết nối tối đa 1 kênh co (watch bàn mới thì bỏ bàn cũ)');
  ok(/const FEATURES = \[[^\]]*'co'/.test(src) && /\['\{"t":"co"', 'co'\]/.test(src) && (room.use.by?.co || 0) >= 8, `relay: FEATURES có 'co', /budget đếm by.co (${room.use.by?.co})`);
}

// ---------- 4) net.js: 2 máy + người xem qua relay giả ----------
const N = await import(path.join(ROOT, 'src/den/co/net.js'));
const GM = { vua: (await import(path.join(ROOT, 'src/den/co/vua.js'))).default, tuong: (await import(path.join(ROOT, 'src/den/co/tuong.js'))).default, caro: (await import(path.join(ROOT, 'src/den/co/caro.js'))).default };
function world(game, { lat = 40 } = {}) {
  const W = { t: 1_000_000, timers: [], q: [], sent: [], seats: {} };
  W.setT = (f, ms) => { const id = { at: W.t + Math.max(0, ms), f }; W.timers.push(id); return id; };
  W.clrT = (id) => { W.timers = W.timers.filter((x) => x !== id); };
  W.run = (ms) => { const end = W.t + ms; for (;;) { const due = [...W.timers.map((x) => ({ ...x, tm: x })), ...W.q.map((x) => ({ at: x.at, msg: x }))].filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!due) break; W.t = Math.max(W.t, due.at);
    if (due.tm) { W.timers = W.timers.filter((x) => x !== due.tm); due.tm.f(); } else { W.q = W.q.filter((x) => x !== due.msg); for (const fn of due.msg.to.ls) fn(due.msg.m); } } W.t = end; };
  const lastAt = new Map(), watch = new Map();
  W.client = (name, opt = {}) => {
    const ls = [], ev = [];
    const relay = { connected: true, has: (f) => f === 'co', onMessage: (fn) => { ls.push(fn); return () => {}; },
      send(m) { if (m.t === 'watch') { watch.set(name, m.on ? m.table : null); return true; }
        W.sent.push({ from: name, ...m });
        if (W.t - (lastAt.get(name) ?? -1e9) < 300) { W.dropped = (W.dropped || 0) + 1; return true; } lastAt.set(name, W.t); // như relay thật: tin dồn bị bỏ
        for (const [n, c] of W.cl) if (m.to.includes(n) && watch.get(n) === `co:${m.tb}` && n !== name) W.q.push({ at: W.t + lat, to: c, m: { t: 'co', tb: m.tb, k: m.k, from: name, d: m.d } });
        return true; } };
    const c = { ls, ev, name };
    c.net = N.createNet({ relay, M: opt.M || GM[game], game, me: name, now: () => W.t, setTimer: W.setT, clearTimer: W.clrT, on: (e, d) => ev.push([e, d]), oppAt: () => W.seats[opt.opp] === true ? opt.opp : null, watcherAt: () => opt.watcher?.(), watch: !!opt.watch, myElo: () => 1000, ...(opt.lobby ? { present: (n) => !W.gone?.has(n), ...opt.lobby } : {}) });
    if (opt.lobby) watch.set(name, `co:${game}`); // sảnh giữ watch 'co:caro' (net ở chế độ sảnh không tự bật)
    const tk = () => { c.net.tick(); W.setT(tk, 250); }; W.setT(tk, 250); // nhịp 4 lần / giây như màn chơi
    W.cl.set(name, c); return c;
  };
  W.cl = new Map();
  return W;
}
const evs = (c, k) => c.ev.filter((e) => e[0] === k);
{ // ván cờ vua: mời → vào chơi → 4 nước (chiếu hết nhanh) → hai bên cùng thấy thua / thắng; đếm tin; người xem nhận nước
  const W = world('vua'); W.seats = { Sang: true, Kim: true, Minh: true };
  let watcher = null;
  const A = W.client('Sang', { opp: 'Kim', watcher: () => watcher }), B = W.client('Kim', { opp: 'Sang', watcher: () => watcher });
  A.net.invitePlay('Kim', false); W.run(100);
  ok(evs(B, 'invite').length === 1 && B.net.invite.side === 0, 'mời: bên kia thấy thẻ mời, người mời "đi sau" thì người được mời cầm trắng (phe 0)');
  B.net.accept(); W.run(100);
  ok(A.net.playing && B.net.playing && A.net.game.side === 1 && B.net.game.side === 0 && A.net.game.mid === B.net.game.mid && A.net.game.oppElo === 1000, 'vào chơi: hai máy cùng ván (cùng mid), phe đúng, biết Elo đối thủ');
  const S = (sq) => (+sq[1] - 1) * 16 + sq.charCodeAt(0) - 97;
  const W2 = watcher; void W2;
  ok(!A.net.move({ f: S('e7'), t: S('e5') }), 'không phải lượt mình: không đi được');
  B.net.move({ f: S('f2'), t: S('f3') }); W.run(400);
  watcher = 'Minh'; const X = W.client('Minh', { watch: true }); X.net.spectate(['Kim', 'Sang']); W.run(800);
  ok(X.net.game?.spect && X.net.game.S.hist.length === 1 && X.net.game.names[0] === 'Kim', 'người xem vào giữa ván: xin bản ván, người cầm phe 0 trả, dựng đúng thế');
  A.net.move({ f: S('e7'), t: S('e5') }); W.run(400); B.net.move({ f: S('g2'), t: S('g4') }); W.run(400); A.net.move({ f: S('d8'), t: S('h4') }); W.run(400);
  ok(A.net.game.over?.w === 1 && B.net.game.over?.w === 1 && X.net.game.over?.w === 1 && A.net.result().res === 'w' && B.net.result().res === 'l' && A.net.result().n === 4 && A.net.result().why === 'mate', 'chiếu hết Qh4#: cả hai máy + người xem cùng kết thúc, kết quả khớp (để báo Convex)');
  const mvMsgs = W.sent.filter((m) => m.k === 'mv'); ok(mvMsgs.length === 4 && mvMsgs.every((m) => Number.isFinite(m.d.c) && m.d.n >= 1 && JSON.stringify(m.d).length < 80) && mvMsgs.slice(1).every((m) => m.to.includes('Minh')), `mỗi nước 1 tin (kèm thời gian còn lại, số nước), người xem nằm trong to (không thêm tin); tin nước ≤ ${Math.max(...mvMsgs.map((m) => JSON.stringify(m.d).length))} ký tự`);
  ok(W.sent.filter((m) => m.from !== 'Minh').length === 7 && !W.dropped, `cả ván 4 nước: ${W.sent.length} tin (mời 1 + vào 1 + bản ván cho người xem 1 + 4 nước; người xem 1), 0 heartbeat, 0 tin bị relay bỏ`);
}
{ // mời chéo: cả hai bấm "Chơi với người" cùng lúc → theo mid nhỏ hơn, bắt đầu ngay
  const W = world('caro'); W.seats = { Sang: true, Kim: true };
  const A = W.client('Sang', { opp: 'Kim' }), B = W.client('Kim', { opp: 'Sang' });
  A.net.invitePlay('Kim', true); B.net.invitePlay('Sang', true); W.run(1000);
  ok(A.net.playing && B.net.playing && A.net.game.mid === B.net.game.mid && A.net.game.side !== B.net.game.side, 'hai bên cùng mời (chéo nhau): tự bắt đầu một ván, phe khác nhau');
  const g = A.net.game, [p0, p1] = g.side === 0 ? [A, B] : [B, A];
  for (let k = 0; k < 4; k++) { p0.net.move({ i: 100 + k }); W.run(400); p1.net.move({ i: 130 + k }); W.run(400); }
  p0.net.move({ i: 104 }); W.run(400);
  ok(p0.net.game.over?.w === 0 && p1.net.game.over?.w === 0 && p0.net.result().why === 'mate' && W.sent.filter((m) => m.k === 'mv').length === 9, 'caro 5 ô liền: hai máy cùng kết thúc (9 nước = 9 tin)');
}
{ // xin hoà / từ chối / đồng ý; giới hạn 1 lần / 10 nước; emoji 1 / 3 s
  const W = world('tuong'); W.seats = { Sang: true, Kim: true };
  const A = W.client('Sang', { opp: 'Kim' }), B = W.client('Kim', { opp: 'Sang' });
  A.net.invitePlay('Kim', true); W.run(100); B.net.accept(); W.run(100);
  ok(A.net.offerDraw() && !A.net.offerDraw(), 'xin hoà: tối đa 1 lần / 10 nước');
  W.run(400); ok(evs(B, 'draw').length === 1, 'bên kia thấy toast xin hoà');
  W.run(21_000); ok(B.net.game.drawFrom === null && W.sent.some((m) => m.k === 'dno' && m.d.exp === 1), 'không trả lời 20 s: tự từ chối (dno kèm exp)');
  ok(evs(B, 'drawGone').length >= 1 && evs(B, 'note').some((e) => /hết hạn/.test(e[1])), 'hết 20 s: máy được xin phát drawGone (gỡ hộp) + "Lời xin hoà đã hết hạn" ()');
  W.run(400); ok(evs(A, 'drawNo').length === 1 && evs(A, 'note').some((e) => /không trả lời: từ chối hoà/.test(e[1])), 'bên xin hoà thấy "Kim không trả lời: từ chối hoà"');
  { const n0 = evs(B, 'note').length, dra0 = W.sent.filter((m) => m.k === 'dra').length; const r = B.net.answerDraw(true);
    ok(r === false && !B.net.game.over && W.sent.filter((m) => m.k === 'dra').length === dra0 && evs(B, 'note').slice(n0).some((e) => /hết hạn/.test(e[1])), 'bấm Đồng ý khi đã hết hạn: không hoà, báo "Lời xin hoà đã hết hạn" (không im lặng)'); }
  ok(A.net.emote(0) && !A.net.emote(1), 'emoji: 1 / 3 s'); W.run(400); ok(evs(B, 'emo').length === 1 && evs(B, 'emo')[0][1].e === '👍', 'emoji tới máy bên kia');
  for (let i = 0; i < 10; i++) { const c = A.net.game.S.turn === A.net.game.side ? A : B, m = GM.tuong.G ? null : null; void m; const L = c.net.game.S, mv = (await import(path.join(ROOT, 'src/den/co/tuong.js'))).legal(L)[0]; c.net.move(mv); W.run(400); }
  ok(A.net.offerDraw(), 'sau 10 nước được xin hoà lại'); W.run(400); B.net.answerDraw(true); W.run(400);
  ok(A.net.game.over?.w === -1 && B.net.game.over?.w === -1 && A.net.result().res === 'd' && A.net.result().why === 'draw', 'đồng ý hoà: hai bên cùng hoà');
}
{ // chịu thua; hết giờ; rớt mạng 60 s; lệch ván
  const mkGame = (game) => { const W = world(game); W.seats = { Sang: true, Kim: true }; const A = W.client('Sang', { opp: 'Kim' }), B = W.client('Kim', { opp: 'Sang' }); A.net.invitePlay('Kim', true); W.run(100); B.net.accept(); W.run(100); return { W, A, B }; };
  { const { W, A, B } = mkGame('vua'); B.net.resign(); W.run(400); ok(A.net.game.over?.w === 0 && B.net.game.over?.w === 0 && A.net.result().why === 'res' && B.net.result().res === 'l', 'chịu thua: hai bên cùng kết thúc, người chịu thua thua'); }
  { const { W, A, B } = mkGame('caro'); // A (phe 0) không đi: đồng hồ 5 phút
    W.run(299_000); ok(!A.net.game.over, 'chưa hết 5 phút: ván còn'); W.run(1500);
    ok(A.net.game.over?.w === 1 && A.net.result().why === 'time' && B.net.game.over?.w === 1, 'hết giờ (caro 5 phút): người hết giờ thua, máy bên kia nhận tin to'); }
  { const { W, A, B } = mkGame('tuong'); A.net.move({ f: 1, t: 20 }); W.run(400);
    ok(B.net.clockOf(0) === 600_000 - 0 + 5000 - 0 || Math.abs(B.net.clockOf(0) - 605_000) < 2000, `cộng 5 s / nước: đồng hồ người vừa đi ≈ 10:05 (${Math.round(B.net.clockOf(0) / 1000)} s)`);
    W.seats.Kim = false; W.run(30_000); ok(evs(A, 'away').length === 1 && !A.net.game.over && A.net.awayLeft() <= 30_500, 'đối thủ rời ghế / rớt mạng: hiện đếm 60 s, đồng hồ đối thủ vẫn chạy');
    W.run(31_000); ok(A.net.game.over?.w === 0 && A.net.result().why === 'leave', 'quá 60 s chưa về: người ở lại thắng (rời bàn)'); }
  { const { W, A, B } = mkGame('tuong'); // B vẫn online nhưng máy A tưởng B vắng (vd. cờ ngồi trễ): tin bye away tới B → B huỷ ván, không tự nhận thua
    W.seats.Kim = false; W.run(61_000); ok(A.net.game.over?.code === 'leave' && B.net.game.over?.code === 'abort' && B.net.result() === null, 'bye "away" tới máy còn online: huỷ ván (không báo Elo), không tự nhận thua ()'); }
  { const { W, A, B } = mkGame('vua'); W.run(400); // A (phe 0, đang tới lượt) còn ~10 phút: B sửa client gửi "bạn hết giờ"
    A.net.onMsg({ t: 'co', tb: 'vua', k: 'to', from: 'Kim', d: { mid: A.net.game.mid, s: 0 } }); A.net.onMsg({ t: 'co', tb: 'vua', k: 'to', from: 'Hoa', d: { mid: A.net.game.mid, s: 1 } });
    ok(!A.net.game.over, 'tin "bạn hết giờ" giả (đồng hồ máy mình còn giờ) hoặc từ người ngoài ván: bỏ qua ()');
    W.run(596_000); A.net.onMsg({ t: 'co', tb: 'vua', k: 'to', from: 'Kim', d: { mid: A.net.game.mid, s: 0 } }); ok(A.net.game.over?.code === 'time' && A.net.game.over.w === 1, 'tin hết giờ khi đồng hồ máy mình cũng ≤ 5 s: nhận'); }
  { const { W, A, B } = mkGame('vua'); W.run(400); B.net.onMsg({ t: 'co', tb: 'vua', k: 'to', from: 'Sang', d: { mid: B.net.game.mid, s: 0 } }); ok(B.net.game.over?.w === 1 && B.net.game.over.code === 'time', 'người chơi tự báo mình hết giờ: nhận'); void A; }
  { const { W, A, B } = mkGame('tuong'); B.onMsg = null; B.net.onMsg({ t: 'co', tb: 'tuong', k: 'mv', from: 'Sang', d: { mid: B.net.game.mid, m: N.encMove('tuong', { f: 0, t: 89 }), c: 1, n: 1 } }); W.run(400);
    ok(B.net.game.over?.code === 'abort' && B.net.result() === null && A.net.game.over?.code === 'abort', 'nước không hợp lệ từ máy kia: lệch ván, huỷ ván ở cả hai máy, không báo Elo'); }
  { const { W, A, B } = mkGame('vua'); A.net.leave(); W.run(400); ok(B.net.game.over?.w === 1 && B.net.result().res === 'w' && B.net.result().why === 'res', 'rời bàn giữa ván = chịu thua'); }
  { const { W, A, B } = mkGame('vua'); W.run(400); const A2 = W.client('Sang', { opp: 'Kim' }); A2.net.invitePlay('Kim', true); W.run(400); void A; ok(B.net.game.over?.w === 1 && B.net.result().why === 'leave', 'đối thủ tải lại trang rồi mời ván mới khi ván cũ đang chạy: ván cũ tính đối thủ rời bàn'); }
}
{ // Sảnh Caro (vận hành): 2 bàn song song cùng tb 'caro', khách tự vào (chủ nhận ngay, chủ quyết phe / luật), bàn đầy trả no
  // người xem ≤ 2 (chủ trả st bất kể phe, gửi kèm khách 1 tin), người xem thứ 3 bị báo đầy, người xem thôi xem (bye see), tin không lẫn giữa 2 ván
  const W = world('caro'), open = { Sang: true, Hoa: true };
  const host = (n) => W.client(n, { lobby: { lobby: true, host: () => true, open: () => open[n] } }), guest = (n, extra = {}) => W.client(n, { lobby: { lobby: true, host: () => false, open: () => false, ...extra } });
  const A = host('Sang'), B = guest('Kim'), C = host('Hoa'), D = guest('Minh'), E = guest('Lan');
  for (const h of [A, C]) h.ev.push = function (e) { Array.prototype.push.call(this, e); if (e[0] === 'invite' && open[h.name]) { open[h.name] = false; h.net.accept({ s: 1, b2: true }); } }; // như play.js: chủ chờ thì tự nhận, chủ chọn đi sau + chặn 2 đầu
  B.net.invitePlay('Sang', false, false); D.net.invitePlay('Hoa', false, false); W.run(100); E.net.invitePlay('Sang', false, false); W.run(1000);
  ok(A.net.playing && B.net.playing && C.net.playing && D.net.playing && A.net.game.mid !== C.net.game.mid && A.net.game.side === 1 && B.net.game.side === 0 && B.net.game.b2 && B.net.game.S.block2 !== undefined, 'sảnh: 2 bàn song song cùng tb caro, khách vào thì chủ tự nhận; phe / luật chặn 2 đầu theo chủ (gửi kèm yes)');
  ok(!E.net.ask && evs(E, 'full').length === 1 && W.sent.some((m) => m.from === 'Sang' && m.k === 'no' && m.d.full === 1), 'người thứ 2 vào bàn đã có người: chủ tự trả no (full), khách thấy "Bàn của Sang đã có người"');
  const X = W.client('Ánh', { watch: true, lobby: { lobby: true, watchHost: 'Sang' } }); X.net.spectate(['Sang']); W.run(800);
  ok(X.net.game?.spect && X.net.game.names.join() === 'Kim,Sang' && A.net.watchers.join() === 'Ánh' && B.net.watchers.join() === 'Ánh', 'người xem: sync tới chủ (chủ đang cầm phe 1 vẫn trả st), st đi 1 tin tới cả người xem + khách để khách thêm người xem vào to');
  B.net.move({ i: 112 }); W.run(400); A.net.move({ i: 113 }); W.run(400); D.net.move({ i: 50 }); W.run(400);
  ok(X.net.game.S.hist.length === 2 && C.net.game.S.hist.length === 1 && A.net.game.S.hist.length === 2 && W.sent.filter((m) => m.k === 'mv' && ['Kim', 'Sang'].includes(m.from)).every((m) => m.to.includes('Ánh') && !m.to.includes('Minh')), 'nước bàn 1 tới người xem bàn 1, không lẫn sang bàn 2 (tin chỉ tới đúng tên trong to)');
  const Y = W.client('Tu', { watch: true, lobby: { lobby: true, watchHost: 'Sang' } }); Y.net.spectate(['Sang']); W.run(500);
  const Z = W.client('Ha', { watch: true, lobby: { lobby: true, watchHost: 'Sang' } }); Z.net.spectate(['Sang']); W.run(500);
  ok(A.net.watchers.length === 2 && evs(Z, 'full').length === 1 && !Z.net.game, 'mỗi bàn ≤ 2 người xem: người thứ 3 nhận "Bàn đủ người xem"');
  X.net.leave(); W.run(500); ok(A.net.watchers.join() === 'Tu' && B.net.watchers.join() === 'Tu', 'người xem thôi xem: 1 tin bye (see) tới hai người chơi, bỏ khỏi to');
  ok(W.sent.every((m) => m.t === 'co' && m.tb === 'caro') && /if \(!o\.lobby\) coWatch\(relay, tb, true\)/.test(readFileSync(path.join(ROOT, 'src/den/co/net.js'), 'utf8')), 'sảnh: mọi tin tb chung "caro" (relay CO_RE không nhận tb riêng), net ở chế độ sảnh không tự bật / tắt watch (sảnh giữ)');
  { const V = W.client('Ngoc', { watch: true, lobby: { lobby: true, watchHost: 'Sang' } }); V.net.spectate(['Sang']); V.net.leave(); W.run(800); const h0 = A.net.watchers.join(); B.net.move({ i: 140 }); W.run(400); A.net.move({ i: 141 }); W.run(400);
    ok(h0 === 'Tu' && B.net.watchers.join() === 'Tu', 'người xem bỏ đi trước khi nhận st: 1 tin bye (see) tới chủ, không chiếm chỗ; khách cập nhật theo danh sách chủ gửi kèm nước đi ()'); }
  { W.gone = new Set(['Tu']); A.net.tick(); B.net.tick(); B.net.move({ i: 142 }); W.run(400);
    ok(A.net.watchers.length === 0 && B.net.watchers.length === 0 && !W.sent.at(-1).to.includes('Tu'), 'người xem tắt tab / rớt mạng (không bye): rời relay.people thì bị bỏ khỏi to ()'); W.gone = null; }
  B.net.resign(); W.run(400); const G0 = W.sent.length; W.client('Nhàn', { lobby: { lobby: true, host: () => false, open: () => false } }).net.invitePlay('Sang', false, false); W.run(500);
  ok(A.net.game.over && W.sent.slice(G0).some((m) => m.from === 'Sang' && m.k === 'no'), 'chủ vừa hết ván (bàn không còn chờ): ask của người lạ bị trả no, chỉ đối thủ cũ được mời đấu lại');
  B.net.rematch(false); W.run(500); ok(evs(A, 'invite').length >= 2 || A.net.invite?.from === 'Kim', 'đối thủ cũ mời đấu lại: chủ thấy lời mời');
}
{ // Caro 25 × 25 (10/11) + tương thích máy bản cũ (15 × 15, không gửi `n`, chặn 2 đầu tắt sẵn): cỡ bàn theo bắt tay, không lệch ván
  const CA = GM.caro, OLDM = { ...CA, sizes: undefined, block2: undefined, init: (o = {}) => CA.init({ block2: !!o.block2, n: 15 }) }; // net.js với M không có sizes = giao thức bản cũ (không gửi / không đọc n)
  const pair = (oa, ob, lobby) => { const W = world('caro'); W.seats = { Sang: true, Kim: true }; const A = W.client('Sang', { opp: 'Kim', M: oa }), B = W.client('Kim', { opp: 'Sang', M: ob }); return { W, A, B }; };
  const win5 = (W, A, B, cells0, cells1) => { const [p0, p1] = A.net.game.side === 0 ? [A, B] : [B, A]; for (let k = 0; k < 5; k++) { p0.net.move({ i: cells0[k] }); W.run(400); if (k < 4) { p1.net.move({ i: cells1[k] }); W.run(400); } } return p0.net.game.over?.w === 0 && p1.net.game.over?.w === 0 && p0.net.game.over.code === 'mate'; };
  { const { W, A, B } = pair(CA, CA); A.net.invitePlay('Kim', true, true); W.run(100); const ask = W.sent.find((m) => m.k === 'ask');
    ok(ask.d.n === 25 && ask.d.b2 === 1 && B.net.invite.n === 25, 'bản mới mời bản mới: lời mời kèm n = 25 + b2 = 1 (chặn 2 đầu bật sẵn ở play.js)');
    B.net.accept(); W.run(100); const yes = W.sent.find((m) => m.k === 'yes');
    ok(yes.d.n === 25 && A.net.game.S.n === 25 && B.net.game.S.n === 25 && A.net.game.S.block2 && B.net.game.S.block2 && !evs(A, 'note').length, 'hai máy mới: ván 25 × 25, cùng luật chặn 2 đầu, không báo bản cũ');
    ok(win5(W, A, B, [620, 621, 622, 623, 624], [0, 1, 2, 3]), 'bàn 25: thắng ở hàng cuối sát góc (ô 620–624) qua relay, hai máy cùng kết thúc');
    const mv = W.sent.filter((m) => m.k === 'mv'); ok(mv.length === 9 && Math.max(...mv.map((m) => JSON.stringify(m.d).length)) < 60 && N.decMove('caro', N.encMove('caro', { i: 624 })).i === 624, `tin nước bàn 25 vẫn 1 ký tự / ô, ≤ ${Math.max(...mv.map((m) => JSON.stringify(m.d).length))} ký tự, 1 tin / nước (không thêm tin)`); }
  { const { W, A, B } = pair(CA, OLDM); A.net.invitePlay('Kim', true, true); W.run(100); B.net.accept(); W.run(100);
    ok(A.net.game.S.n === 15 && B.net.game.S.n === 15 && A.net.game.S.block2 && B.net.game.S.block2 && evs(A, 'note').some((e) => /bản cũ: ván này bàn 15 × 15/.test(e[1])), 'máy mới mời máy cũ: máy cũ trả yes không có n ⇒ cả hai chơi 15 × 15 (luật theo lời mời), máy mới báo "đang dùng bản cũ… tải lại trang"');
    ok(win5(W, A, B, [220, 221, 222, 223, 224], [0, 1, 2, 3]), 'ván máy mới–máy cũ 15 × 15 đánh tới hết (thắng góc dưới phải), không lệch ván'); }
  { const { W, A, B } = pair(CA, OLDM); B.net.invitePlay('Sang', true, false); W.run(100);
    ok(A.net.invite.n === 15 && !A.net.invite.b2, 'máy cũ mời máy mới: lời mời không có n ⇒ 15 × 15, b2 = 0 ⇒ không chặn (theo lời mời, không theo mặc định máy mới)');
    A.net.accept(); W.run(100); ok(A.net.game.S.n === 15 && B.net.game.S.n === 15 && !A.net.game.S.block2 && !B.net.game.S.block2, 'máy mới nhận lời mời máy cũ: ván 15 × 15, tắt chặn 2 đầu như máy cũ');
    ok(win5(W, A, B, [112, 113, 114, 115, 116], [0, 1, 2, 3]), 'ván máy cũ mời máy mới đánh tới hết, không lệch'); }
  { const { W, A, B } = pair(CA, OLDM); A.net.invitePlay('Kim', true, true); B.net.invitePlay('Sang', true, false); W.run(1000);
    ok(A.net.playing && B.net.playing && A.net.game.S.n === 15 && B.net.game.S.n === 15 && A.net.game.S.block2 === B.net.game.S.block2, 'mời chéo máy mới / máy cũ: cùng ván 15 × 15, cùng luật'); }
  { const W = world('caro'), open = { Sang: true }; const A = W.client('Sang', { lobby: { lobby: true, host: () => true, open: () => open.Sang } }), B = W.client('Kim', { M: OLDM, lobby: { lobby: true, host: () => false, open: () => false } });
    A.ev.push = function (e) { Array.prototype.push.call(this, e); if (e[0] === 'invite' && open.Sang) { open.Sang = false; A.net.accept({ s: 1, b2: true }); } };
    B.net.invitePlay('Sang', false, false); W.run(1000); ok(A.net.game.S.n === 15 && B.net.game.S.n === 15 && A.net.game.S.block2 && B.net.game.S.block2, 'sảnh: chủ bàn máy mới + khách máy cũ: 15 × 15, luật chặn theo chủ (gửi kèm yes)'); }
  { const W = world('caro'), open = { Sang: true }; const A = W.client('Sang', { M: OLDM, lobby: { lobby: true, host: () => true, open: () => open.Sang } }), B = W.client('Kim', { lobby: { lobby: true, host: () => false, open: () => false } });
    A.ev.push = function (e) { Array.prototype.push.call(this, e); if (e[0] === 'invite' && open.Sang) { open.Sang = false; A.net.accept({ s: 1, b2: false }); } };
    B.net.invitePlay('Sang', false, true); W.run(1000); ok(A.net.game.S.n === 15 && B.net.game.S.n === 15 && !A.net.game.S.block2 && !B.net.game.S.block2, 'sảnh: chủ bàn máy cũ + khách máy mới: 15 × 15, luật theo chủ (tắt chặn)'); }
  { const { W, A, B } = pair(CA, CA); B.net.onMsg({ t: 'co', tb: 'caro', k: 'ask', from: 'Sang', d: { mid: 'zz1', g: 'caro', s: 0, b2: 1, v: 1, n: 31 } }); W.run(400);
    ok(!B.net.invite && W.sent.some((m) => m.k === 'no' && m.d.ver === 1), 'lời mời cỡ bàn lạ (bản mới hơn): trả no ver, không vào ván');
    A.net.invitePlay('Kim', true, true); W.run(50); A.net.onMsg({ t: 'co', tb: 'caro', k: 'no', from: 'Kim', d: { mid: A.net.ask.mid, ver: 1 } });
    ok(!A.net.ask && evs(A, 'note').some((e) => /tải lại trang/.test(e[1])), 'nhận no ver: báo "cần tải lại trang để chơi bản mới"');
    W.run(1000); A.net.invitePlay('Kim', true, true); W.run(50); A.net.onMsg({ t: 'co', tb: 'caro', k: 'yes', from: 'Kim', d: { mid: A.net.ask.mid, n: 31 } });
    ok(!A.net.game || A.net.game.over, 'yes với cỡ bàn lạ: không vào ván, gửi bye desync cho bên kia huỷ'); }
  { const { W, A, B } = pair(CA, CA); let watcher = null; A.net.invitePlay('Kim', true, true); W.run(100); B.net.accept(); W.run(100); A.net.move({ i: 624 }); W.run(400);
    const X = W.client('Minh', { watch: true }); watcher = 'Minh'; void watcher; X.net.spectate(['Sang', 'Kim']); W.run(800);
    ok(X.net.game?.spect && X.net.game.S.n === 25 && X.net.game.S.b[624] === 1, 'người xem ván 25: bản ván kèm n = 25, dựng đúng ô 624');
    const Y = W.client('Lan', { watch: true }); Y.net.onMsg({ t: 'co', tb: 'caro', k: 'st', from: 'Sang', d: { mid: 'old1', names: ['Sang', 'Kim'], b2: 0, clk: [1, 1], mv: N.encMove('caro', { i: 224 }) } });
    ok(Y.net.game?.S.n === 15 && Y.net.game.S.b[224] === 1, 'người xem máy mới xem ván của hai máy cũ (bản ván không có n): dựng bàn 15 × 15'); }
  ok(/block2 = !!M\.block2/.test(readFileSync(path.join(ROOT, 'src/den/co/play.js'), 'utf8')) && CA.block2 === true && !GM.vua.block2 && !GM.tuong.block2, 'màn chơi: luật chặn 2 đầu bật sẵn ở ván máy / lời mời / bàn sảnh (chỉ caro)');
}
{ // mã hoá nước: đủ cho 300 nước cờ vua trong 1 KB, phong cấp giữ đúng
  const enc = N.encMove('vua', { f: 0x64, t: 0x74, pr: 4 }), dec = N.decMove('vua', enc);
  ok(enc.length === 2 && dec.f === 0x64 && dec.t === 0x74 && dec.pr === 4 && N.decMove('caro', N.encMove('caro', { i: 224 })).i === 224 && N.decMove('tuong', N.encMove('tuong', { f: 89, t: 0 })).t === 0 && JSON.stringify(enc).length === 4, 'mã hoá nước 2 ký tự (caro 1), phong cấp Xe giữ đúng, JSON không phải thoát ký tự');
}
console.log(bad ? `✗ ${bad} mục sai` : '✓ Cờ chơi với người + Elo: tất cả đạt');
process.exit(bad ? 1 : 0);
