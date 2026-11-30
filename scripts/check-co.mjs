// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm bàn chơi đảo am, brief dev: node scripts/check-co.mjs [-v] (không mạng, không Convex)
// 1) Cờ vua: perft (thế đầu 1–3 = 20 / 400 / 8.902; Kiwipete 2 = 2.039; thế 4 = 9.467), nhập thành, bắt tốt qua đường, phong cấp, chiếu hết, hết nước,
//    lặp 3 lần, không đủ quân, ký hiệu SAN, đi lại (undo) trả đúng thế.
// 2) Cờ tướng: perft 1–3 = 44 / 1.920 / 79.666, lộ mặt tướng, mã cản chân, tượng cản mắt / không qua sông, pháo cần ngòi, hết nước = thua, ký hiệu Việt.
// 3) Caro 5: thắng 5 ô ngang / dọc / chéo / chéo ngược, 6 ô vẫn thắng, 4 ô chưa thắng, luật chặn 2 đầu, đầy bàn hoà; máy thắng ngay / chặn 4.
// 4) Máy: mọi mức chọn nước hợp lệ, mỗi nước ≤ 1,5 s, thấy chiếu hết 1 nước; hoà / chịu thua (luật nhận hoà).
// 5) Chunk: src/den/co/ nạp lười (không trong gói tải ngay, không trong chunk cảnh đền trừ table.js), mỗi trò ≤ 15 KB gzip, tổng ≤ 60 KB gzip;
//    relay chỉ gửi trong net.js, Convex chỉ trong rank.js (0 fetch / onUpdate); chữ động qua textContent; không có code bị chú thích // nuốt; tam giác 4 bàn (nếu có three).
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { readFileSync, readdirSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(s, c, next) { if (/sfx\\.js$|inject\\.js$/.test(s)) return { url: 'data:text/javascript,' + encodeURIComponent('export const sfx={on:false,play(){},toggle(){}};export const kit={audio:()=>null};export function injectCss(){}'), shortCircuit: true }; return next(s, c); }`));
const verbose = process.argv.includes('-v');
let bad = 0;
const ok = (cond, msg) => { if (!cond) bad++; if (!cond || verbose) console.log(`${cond ? '✓' : '✗'} ${msg}`); };
const D = path.join(ROOT, 'src/den/co');
const { runSync, searchGen, LEVEL, now } = await import(path.join(D, 'ai.js'));

// ---------- 1) Cờ vua ----------
const V = await import(path.join(D, 'vua.js')), VG = V.default;
{
  const pf = (fen, d) => V.perft(V.fromFen(fen), d);
  ok([1, 2, 3].map((d) => pf(V.START, d)).join() === '20,400,8902', 'cờ vua perft thế đầu 1–3 = 20 / 400 / 8.902');
  const KIWI = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
  ok(pf(KIWI, 1) === 48 && pf(KIWI, 2) === 2039, 'perft Kiwipete 1–2 = 48 / 2.039 (nhập thành, bắt tốt qua đường, phong cấp)');
  ok(pf('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3) === 9467 && pf('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 3) === 2812, 'perft thế 4 (3) = 9.467, thế 3 (3) = 2.812');
  const s = V.fromFen(KIWI), L = V.legal(s), san = (m) => V.san(s, m, L);
  ok(L.some((m) => san(m) === 'O-O') && L.some((m) => san(m) === 'O-O-O'), 'nhập thành hai cánh (O-O, O-O-O)');
  const e = V.fromFen('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1'), ep = V.legal(e).find((m) => m.fl & 1);
  ok(ep && V.san(e, ep) === 'exd6' && (V.make(e, ep), !e.b[0x43] && e.b[0x53] === 1), 'bắt tốt qua đường exd6 (tốt đen d5 bị bỏ khỏi bàn)');
  const pr = V.legal(V.fromFen('8/4P3/8/8/8/8/k7/4K3 w - - 0 1')).filter((m) => m.pr);
  ok(pr.length === 4 && V.san(V.fromFen('8/4P3/8/8/8/8/k7/4K3 w - - 0 1'), pr.find((m) => m.pr === 5)) === 'e8=Q', 'phong cấp 4 lựa chọn (Hậu / Xe / Tượng / Mã), SAN e8=Q');
  const g = VG.init(); for (const [f, t] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4']]) VG.play(g, { f: sq(f), t: sq(t) });
  const r = VG.play(g, { f: sq('d8'), t: sq('h4') });
  ok(r?.text === 'Qh4#' && g.over?.w === 1 && g.over.why === 'Chiếu hết', 'chiếu hết (nước ngốc): Qh4#, đen thắng');
  const st = V.fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'); ok(V.legal(st).length === 0 && !V.inCheck(st), 'hết nước khi không bị chiếu (pat) = 0 nước, không chiếu');
  const g2 = VG.init(); for (let i = 0; i < 2; i++) for (const [f, t] of [['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8']]) VG.play(g2, { f: sq(f), t: sq(t) });
  ok(g2.over?.w === -1 && /Lặp thế 3/.test(g2.over.why), 'lặp thế 3 lần = hoà');
  const g3 = VG.init(); Object.assign(g3, V.fromFen('8/8/4k3/8/8/3NK3/8/8 w - - 0 1')); VG.play(g3, { f: sq('d3'), t: sq('f4') });
  ok(g3.over?.w === -1 && /không đủ quân/i.test(g3.over.why), 'vua + mã vs vua = không đủ quân (hoà)');
  const g4 = VG.init(), k0 = g4.keys[0]; for (const [f, t] of [['e2', 'e4'], ['d7', 'd5'], ['e4', 'd5'], ['g8', 'f6']]) VG.play(g4, { f: sq(f), t: sq(t) }); for (let i = 0; i < 4; i++) VG.undo(g4);
  ok(g4.hist.length === 0 && g4.keys.length === 1 && g4.keys[0] === k0 && V.perft(g4, 2) === 400, 'đi lại 4 nước (có ăn quân) trả đúng thế đầu');
  ok(['e4', 'Nf3'].join() === [V.san(V.fromFen(V.START), { f: sq('e2'), t: sq('e4'), p: 1, c: 0, pr: 0, fl: 4 }), V.san(V.fromFen(V.START), { f: sq('g1'), t: sq('f3'), p: 2, c: 0, pr: 0, fl: 0 })].join(), 'SAN kiểu quốc tế: e4, Nf3');
}
function sq(n) { return (+n[1] - 1) * 16 + n.charCodeAt(0) - 97; }

// ---------- 2) Cờ tướng ----------
const T = await import(path.join(D, 'tuong.js')), TG = T.default;
{
  ok([1, 2, 3].map((d) => T.perft(T.start(), d)).join() === '44,1920,79666', 'cờ tướng perft 1–3 = 44 / 1.920 / 79.666');
  const at = (f, r) => r * 9 + f, empty = (pieces, turn = 0) => { const s = T.start(); s.b.fill(0); s.turn = turn; for (const [f, r, p] of pieces) { s.b[at(f, r)] = p; if ((p & 7) === 1) s.k[p >> 3] = at(f, r); } return s; };
  // lộ mặt tướng: xe đỏ đứng giữa hai tướng trên cột 5 không được rời cột
  const fg = empty([[4, 0, 1], [4, 9, 9], [4, 4, 5]]);
  ok(!T.legal(fg).some((m) => m.f === at(4, 4) && m.t % 9 !== 4) && T.legal(fg).some((m) => m.f === at(4, 4) && m.t === at(4, 6)), 'lộ mặt tướng: xe chắn giữa hai tướng không được rời cột (đi dọc được)');
  const fg2 = empty([[4, 0, 1], [3, 9, 9]]); ok(!T.legal(fg2).some((m) => m.t === at(3, 0)), 'tướng không được bước sang cột có tướng địch nhìn thẳng');
  const ho = empty([[3, 0, 1], [5, 9, 9], [4, 4, 4], [4, 5, 15]]); const hm = T.legal(ho).filter((m) => m.f === at(4, 4)).map((m) => m.t);
  ok(!hm.includes(at(3, 6)) && !hm.includes(at(5, 6)) && hm.includes(at(2, 5)) && hm.length === 6, 'mã bị cản chân (quân ở ô kề phía trước chặn 2 nước nhảy lên)');
  const el = empty([[3, 0, 1], [5, 9, 9], [2, 4, 3], [3, 3, 7]]); const em = T.legal(el).filter((m) => m.f === at(2, 4)).map((m) => m.t);
  ok(!em.includes(at(0, 6)) && !em.includes(at(4, 6)) && !em.includes(at(4, 2)) && em.includes(at(0, 2)), 'tượng không qua sông, bị cản mắt');
  const ca = empty([[3, 0, 1], [5, 9, 9], [0, 0, 6], [0, 3, 7], [0, 6, 13], [0, 7, 15]]); const cm = T.legal(ca).filter((m) => m.f === at(0, 0)).map((m) => m.t);
  ok(cm.includes(at(0, 6)) && !cm.includes(at(0, 7)) && !cm.includes(at(0, 3)) && cm.includes(at(0, 2)), 'pháo ăn phải có đúng một ngòi, đi thường không nhảy');
  const mate = empty([[4, 9, 9], [3, 0, 1], [0, 9, 5], [8, 8, 5]], 1); // tướng đen bị hai xe kẹp hàng 9 / 8
  const g = TG.init(); Object.assign(g, mate, { keys: ['x'], hist: [] }); g.turn = 1; const L = T.legal(g);
  ok(L.length === 0 && T.inCheck(g), 'chiếu bí: tướng đen hết nước, bị chiếu');
  const stale = empty([[3, 9, 9], [4, 0, 1], [8, 8, 5]], 1); // tướng đen (3,9): sang (4,9) lộ mặt tướng, xuống (3,8) bị xe hàng 8 khống chế
  ok(T.legal(stale).length === 0 && !T.inCheck(stale), 'hết nước khi không bị chiếu (cờ tướng vẫn tính thua)');
  { const s0 = TG.init(); Object.assign(s0, empty([[3, 9, 9], [4, 0, 1], [8, 7, 5]]), { keys: ['a'], hist: [] });
    TG.play(s0, { f: at(8, 7), t: at(8, 8) }); ok(s0.over?.w === 0 && /Hết nước/.test(s0.over.why), 'ván: đen hết nước sau nước của đỏ → đỏ thắng'); }
  const s = T.start(), mv = (f, t) => T.legal(s).find((m) => m.f === f && m.t === t);
  ok(T.vn(s, mv(at(7, 2), at(4, 2))) === 'Pháo 2 bình 5' && T.vn(s, mv(at(1, 0), at(2, 2))) === 'Mã 8 tiến 7' && T.vn(s, mv(at(0, 0), at(0, 2))) === 'Xe 9 tiến 2', 'ký hiệu Việt (đỏ): Pháo 2 bình 5, Mã 8 tiến 7, Xe 9 tiến 2');
  T.make(s, mv(at(7, 2), at(4, 2))); ok(T.vn(s, T.legal(s).find((m) => m.f === at(1, 9) && m.t === at(2, 7))) === 'Mã 2 tiến 3' && T.vn(s, T.legal(s).find((m) => m.f === at(4, 6) && m.t === at(4, 5))) === 'Tốt 5 tiến 1', 'ký hiệu Việt (đen): Mã 2 tiến 3, Tốt 5 tiến 1');
  const g5 = TG.init(), k0 = g5.keys[0]; TG.play(g5, { f: at(7, 2), t: at(7, 9) }); TG.play(g5, { f: at(0, 9), t: at(0, 8) }); TG.undo(g5); TG.undo(g5);
  ok(g5.keys[0] === k0 && g5.keys.length === 1 && T.perft(g5, 1) === 44, 'đi lại (có pháo ăn mã) trả đúng thế đầu');
}

// ---------- 3) Caro ----------
const C = await import(path.join(D, 'caro.js')), CG = C.default;
{
  const N = C.NB, id = (x, y) => y * N + x;
  const line = (dx, dy, n, x0 = 3, y0 = 5, o = {}) => { const s = C.init(o); for (let k = 0; k < n; k++) { s.b[id(x0 + dx * k, y0 + dy * k)] = 1; } const last = id(x0 + dx * (n - 1), y0 + dy * (n - 1)); return C.winLine(s, last); };
  ok(line(1, 0, 5) && line(0, 1, 5) && line(1, 1, 5) && line(1, -1, 5, 3, 9), 'caro: thắng 5 ô ngang / dọc / chéo / chéo ngược');
  ok(line(1, 0, 6) && !line(1, 0, 4) && !line(1, 1, 4), '6 ô liền vẫn thắng; 4 ô chưa thắng');
  { const s = C.init({ block2: true }); for (let k = 0; k < 5; k++) s.b[id(4 + k, 7)] = 1; s.b[id(3, 7)] = 2; s.b[id(9, 7)] = 2; const s2 = C.init({ block2: false }); s2.b = s.b.slice();
    ok(!C.winLine(s, id(8, 7)) && C.winLine(s2, id(8, 7)), 'luật chặn 2 đầu: 5 ô bị chặn hai đầu không thắng (tắt chặn thì thắng)'); }
  { const s = C.init(); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) s.b[id(x, y)] = (((x >> 1) + y) % 2) + 1; s.b[id(N - 1, N - 1)] = 0; s.hist = new Array(N * N - 1).fill({ m: { i: 0 }, side: 0 }); s.turn = ((((N - 1) >> 1) + N - 1) % 2);
    const r = C.play(s, { i: id(N - 1, N - 1) }); ok(r && s.over?.w === -1, `đầy bàn ${N} × ${N} không ai đủ 5 = hoà (nước thứ ${N * N})`); }
  const s = CG.init(); for (const [x, y, v] of [[5, 5, 1], [6, 5, 1], [7, 5, 1], [8, 5, 1], [5, 6, 2], [6, 6, 2], [7, 6, 2]]) s.b[id(x, y)] = v; s.turn = 0;
  ok(['de', 'vua', 'kho'].every((lv) => { const m = C.best(s, lv, () => 0.99); return m.i === id(4, 5) || m.i === id(9, 5); }), 'máy (mọi mức) đi nước thắng ngay khi có 4');
  s.turn = 1; s.b[id(8, 6)] = 0; s.b[id(4, 6)] = 0;
  const s3 = C.init(); for (const [x, y] of [[5, 5], [6, 5], [7, 5], [8, 5]]) s3.b[id(x, y)] = 1; s3.b[id(2, 2)] = 2; s3.turn = 1;
  ok(['de', 'vua', 'kho'].every((lv) => { const m = C.best(s3, lv, () => 0.99); return m.i === id(4, 5) || m.i === id(9, 5); }), 'máy (mọi mức) chặn 4 của người chơi');
  // Bàn lớn 25 × 25 + chặn 2 đầu bật sẵn + bàn 15 của máy bản cũ
  { const d = C.init(), o = C.init({ n: 15 }), bad = C.init({ n: 99 });
    ok(C.NB === 25 && C.OLD === 15 && JSON.stringify(C.SIZES) === '[25,15]' && d.n === 25 && d.b.length === 625 && o.n === 15 && o.b.length === 225 && bad.n === 25, 'cỡ bàn: mặc định 25 × 25 (hằng NB), init({ n: 15 }) cho ván bản cũ, cỡ lạ về 25');
    ok(d.block2 === true && C.BLOCK2 === true && CG.block2 === true && C.init({ block2: false }).block2 === false && C.init({ block2: 0 }).block2 === false, 'luật chặn 2 đầu bật sẵn; lời mời b2 = 0 (bản cũ / người tắt) thì tắt');
    ok(C.cname(0) === 'a25' && C.cname(624) === 'y1' && C.cname(24) === 'y25' && C.cname(600) === 'a1' && C.cname(0, 15) === 'a15' && C.cname(224, 15) === 'o1', 'ghi ô: cột a–y, hàng 1–25 từ dưới lên (bàn 15: a–o, 1–15)');
    ok(!C.play(C.init(), { i: 625 }) && !C.play(C.init(), { i: -1 }) && !C.play(C.init(), { i: 1.5 }) && !C.play(C.init({ n: 15 }), { i: 225 }) && C.play(C.init(), { i: 624 }) && C.play(C.init({ n: 15 }), { i: 224 }), 'nước ngoài bàn / không nguyên trả null (⇒ lệch ván), ô cuối mỗi cỡ hợp lệ');
    const W = (cells, o = {}, opp = []) => { const s = C.init(o); const n = s.n; for (const [x, y] of opp) s.b[y * n + x] = 2; let r = null; cells.forEach(([x, y], k) => { s.b[y * n + x] = 1; if (k === cells.length - 1) r = C.winLine(s, y * n + x); }); return r; };
    const seq = (x0, y0, dx, dy, k = 5) => Array.from({ length: k }, (_, j) => [x0 + dx * j, y0 + dy * j]);
    ok(W(seq(20, 24, 1, 0)) && W(seq(24, 0, 0, 1)) && W(seq(0, 0, 1, 1)) && W(seq(20, 4, 1, -1)) && W(seq(0, 24, 1, -1)) && W(seq(20, 20, 1, 1)) && W(seq(0, 20, 0, 1)), 'bàn 25: thắng ngang / dọc / chéo / chéo ngược sát mép và góc (luật chặn bật sẵn)');
    ok(W(seq(20, 24, 1, 0), {}, [[19, 24]]) && W(seq(0, 0, 1, 1), {}, [[5, 5]]) && !W(seq(10, 10, 1, 0), {}, [[9, 10], [15, 10]]) && W(seq(10, 10, 1, 0), { block2: false }, [[9, 10], [15, 10]]) && W(seq(10, 10, 1, 0, 6), {}, [[9, 10], [16, 10]]) === null,
      'chặn 2 đầu ở bàn 25: mép bàn không tính là chặn (mép + 1 quân chặn vẫn thắng), chặn đủ 2 đầu không thắng (cả dãy 6), tắt chặn thì thắng');
    ok(W([[22, 3], [23, 3], [24, 3], [0, 4], [1, 4]]) === null && W([[12, 3], [13, 3], [14, 3], [0, 4], [1, 4]], { n: 15 }) === null && W(seq(10, 10, 0, 1), { n: 15 }) && W(seq(10, 14, 1, 0), { n: 15 }) && W(seq(14, 0, -1, 1), { n: 15 }),
      'không nối vòng qua mép phải sang hàng dưới (bàn 25 và 15); bàn 15 vẫn thắng sát mép / góc');
    const sv = CG.svg(C.init(), {}), sv15 = CG.svg(C.init({ n: 15 }), {});
    ok(sv.w === 810 && (sv.g.match(/data-id=/g) || []).length === 625 && /data-id="624"/.test(sv.g) && />y<\/text>/.test(sv.g) && />25<\/text>/.test(sv.g) && (sv.g.match(/<path /g) || []).length === 1 && sv15.w === 550 && (sv15.g.match(/data-id=/g) || []).length === 225,
      `vẽ bàn 25: 625 ô bấm, toạ độ a–y / 1–25, lưới 1 path, khung ${sv.w} px (ô 30, bàn 15 giữ ${sv15.w} px)`); }
  const g = CG.init(); CG.play(g, { i: 112 }); CG.play(g, { i: 113 }); CG.undo(g); ok(g.hist.length === 1 && g.b[113] === 0 && g.turn === 1 && !CG.play(g, { i: 112 }), 'đi lại caro; không đánh vào ô đã có quân');
}

// ---------- 4) Máy chơi ----------
{
  const timeMove = (G, s, lv) => { const t0 = now(); const m = runSync(searchGen(G, s, LEVEL[lv])); return [m, now() - t0]; };
  let worst = 0, legalAll = true;
  const mid = V.fromFen('r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P4/2PBPN2/PP1N1PPP/R1BQ1RK1 w - - 0 9');
  for (const lv of ['de', 'vua', 'kho']) for (const s of [V.fromFen(V.START), mid]) { const [m, dt] = timeMove(VG.G, s, lv); worst = Math.max(worst, dt); if (!V.legal(s).some((x) => x.f === m.f && x.t === m.t)) legalAll = false; }
  ok(legalAll && worst <= 1600, `cờ vua: máy Dễ / Vừa / Khó chọn nước hợp lệ, nước chậm nhất ${worst.toFixed(0)} ms (≤ 1,5 s + lề)`);
  const m1 = runSync(searchGen(VG.G, V.fromFen('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'), LEVEL.vua)); ok(m1 && V.sqName(m1.t) === 'a8', 'cờ vua: máy Vừa thấy chiếu hết 1 nước (Ra8#)');
  worst = 0; legalAll = true; const ts = T.start(); T.make(ts, T.legal(ts).find((m) => T.vn(ts, m) === 'Pháo 2 bình 5'));
  for (const lv of ['de', 'vua', 'kho']) for (const s of [T.start(), ts]) { const [m, dt] = timeMove(TG.G, s, lv); worst = Math.max(worst, dt); if (!T.legal(s).some((x) => x.f === m.f && x.t === m.t)) legalAll = false; }
  ok(legalAll && worst <= 1600, `cờ tướng: máy Dễ / Vừa / Khó chọn nước hợp lệ, nước chậm nhất ${worst.toFixed(0)} ms (≤ 1,5 s + lề)`);
  const free = T.start(); free.b.fill(0); const at = (f, r) => r * 9 + f; for (const [f, r, p] of [[3, 0, 1], [5, 9, 9], [4, 5, 5], [4, 8, 13]]) free.b[at(f, r)] = p; free.k = [at(3, 0), at(5, 9)]; free.turn = 1; // xe đỏ treo trước xe đen
  const m2 = runSync(searchGen(TG.G, free, LEVEL.vua)); ok(m2 && m2.t === at(4, 5), 'cờ tướng: máy Vừa ăn xe treo');
  let caroWorst = 0, caroOk = true; for (const lv of ['de', 'vua', 'kho']) { const s = C.init(); for (let k = 0; k < 40 && !s.over; k++) { const t0 = now(), m = C.best(s, lv); caroWorst = Math.max(caroWorst, now() - t0); if (!m || s.b[m.i]) caroOk = false; C.play(s, m); } }
  ok(caroOk && caroWorst < 200, `caro: máy chọn ô trống, chậm nhất ${caroWorst.toFixed(1)} ms`);
  { // Bàn 25: máy đánh với máy tới hết ván (mọi cặp mức, 2 luật, + bàn 15), không treo / không ngoại lệ / không nước sai; đo thời gian nghĩ
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const T = { de: [], vua: [], kho: [] }; let games = 0, ended = 0, err = '', plies = 0, maxPly = 0;
    for (const [a, b] of [['de', 'de'], ['vua', 'vua'], ['kho', 'kho'], ['de', 'kho'], ['kho', 'vua'], ['vua', 'de']]) for (const o of [{}, { block2: false }, { n: 15 }]) for (let r = 0; r < 2; r++) {
      try { const s = C.init(o); games++;
        while (!s.over && s.hist.length < s.n * s.n) { const lv = s.turn ? b : a, t0 = now(), m = C.best(s, lv, rnd); T[lv].push(now() - t0); if (!m || !C.play(s, m)) { err = `${a}/${b} nước sai ở ply ${s.hist.length}`; break; } }
        if (s.over) ended++; plies += s.hist.length; maxPly = Math.max(maxPly, s.hist.length);
      } catch (e) { err = String(e); } }
    const st = (l) => { const v = l.slice().sort((x, y) => x - y); return { p50: v[v.length >> 1] || 0, max: v[v.length - 1] || 0 }; };
    const sd = st(T.de), sv = st(T.vua), sk = st(T.kho);
    ok(!err && ended === games && sk.max < 60 && sv.max < 30, `caro 25 × 25: ${games} ván máy–máy đều kết thúc (TB ${(plies / games).toFixed(0)} nước, dài nhất ${maxPly}), nghĩ trung vị / chậm nhất: Dễ ${sd.p50.toFixed(1)} / ${sd.max.toFixed(1)} ms · Vừa ${sv.p50.toFixed(1)} / ${sv.max.toFixed(1)} ms · Khó ${sk.p50.toFixed(1)} / ${sk.max.toFixed(1)} ms${err ? ' · ' + err : ''}`);
    // bàn đầy quân: máy vẫn chọn ô trống nhanh (ô ứng viên chỉ quanh quân đã có, không quét bàn trống)
    const full = C.init(); for (let i = 0; i < 625; i++) full.b[i] = ((((i % 25) >> 1) + ((i / 25) | 0)) % 2) + 1; for (const i of [0, 312, 624]) full.b[i] = 0; full.turn = 0;
    let fw = 0, fok = true; for (const lv of ['de', 'vua', 'kho']) { const t0 = now(), m = C.best(full, lv); fw = Math.max(fw, now() - t0); if (!m || full.b[m.i]) fok = false; }
    ok(fok && fw < 60, `caro 25: gần đầy bàn (622 quân) máy vẫn chọn ô trống, chậm nhất ${fw.toFixed(1)} ms`); }
  ok(!VG.drawOk(VG.init(), 1) && (() => { const s = VG.init(); s.hist = Array(20).fill({}); return VG.drawOk(s, 1); })() && (() => { const s = VG.init(); Object.assign(s, V.fromFen('4k3/8/8/8/8/8/8/3QK3 b - - 0 1')); return !VG.drawOk(s, 0); })(), 'cờ vua: máy từ chối hoà trước nước 20, nhận khi cân bằng từ nước 20, từ chối khi hơn Hậu');
  const P = readFileSync(path.join(D, 'play.js'), 'utf8');
  ok(/S\.over = \{ w: bot\(\), why: 'Bạn chịu thua' \}/.test(P) && /M\.drawOk\(S, bot\(\)\)/.test(P) && /Rời bàn giữa ván\?/.test(P) && /if \(e\.key === 'Escape'\)/.test(P) && /stopImmediatePropagation/.test(P), 'màn chơi: chịu thua = máy thắng, xin hoà theo luật nhận hoà, Esc giữa ván hỏi xác nhận, phím không lọt ra ngoài');
  ok(/while \(S\.hist\.length\) \{ const side = S\.hist\[S\.hist\.length - 1\]\.side; M\.undo\(S\); if \(side === V\.me\) break; \}/.test(P), 'đi lại: lùi tới hết nước gần nhất của mình (nước máy + nước mình)');
}

// ---------- 5) Chunk + quy tắc ----------
const OUT = path.join(ROOT, '.co-chunks-out');
const r = await build({ absWorkingDir: ROOT, entryPoints: ['src/main.js'], bundle: true, splitting: true, format: 'esm', target: 'es2022', minify: true, external: ['three', 'three/addons/*'], outdir: OUT, write: false, metafile: true, entryNames: 'app-[hash]', chunkNames: '[name]-[hash]', legalComments: 'none',
  plugins: [{ name: 'cfg', setup(b) { b.onLoad({ filter: /[\\/]src[\\/]config\.js$/ }, () => ({ contents: 'export const CONVEX_URL="x";export const RELAY_URL="";export const PET_URL="";', loader: 'js' })); } }] });
const rel = (f) => path.relative(OUT, path.resolve(ROOT, f)).split(path.sep).join('/');
const bytes = Object.fromEntries(r.outputFiles.map((f) => [path.relative(OUT, f.path).split(path.sep).join('/'), f.contents]));
const outs = Object.fromEntries(Object.entries(r.metafile.outputs).map(([k, v]) => [rel(k), v]));
const gz = (f) => gzipSync(bytes[f], { level: 9 }).length, kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const closure = (f, set = new Set()) => { if (set.has(f)) return set; set.add(f); for (const im of outs[f].imports) if (im.kind === 'import-statement' && !im.external) closure(rel(im.path), set); return set; };
const entry = Object.keys(outs).find((f) => outs[f].entryPoint === 'src/main.js'), initial = closure(entry);
const of = (src) => Object.keys(outs).find((f) => outs[f].entryPoint === src);
const denSet = closure(of('src/den/index.js'));
const lazy = (src) => { const f = of(src); return f ? [...closure(f)].filter((x) => !initial.has(x) && !denSet.has(x) && x.endsWith('.js')).reduce((a, x) => a + gz(x), 0) : -1; };
const coFiles = Object.keys(outs).filter((f) => f.endsWith('.js') && Object.keys(outs[f].inputs).some((i) => i.startsWith('src/den/co/') && !i.endsWith('table.js')));
const sz = { play: lazy('src/den/co/play.js'), vua: lazy('src/den/co/vua.js'), tuong: lazy('src/den/co/tuong.js'), caro: lazy('src/den/co/caro.js') };
const games = (g) => { const f = of(`src/den/co/${g}.js`); return [...closure(f)].filter((x) => !closure(of('src/den/co/play.js')).has(x) || x === f).filter((x) => !initial.has(x)).reduce((a, x) => a + gz(x), 0); };
const totalCo = coFiles.filter((f) => !initial.has(f)).reduce((a, f) => a + gz(f), 0);
ok(Object.values(sz).every((v) => v > 0), 'mỗi file src/den/co/{play,vua,tuong,caro}.js là chunk riêng nạp lười');
ok(['vua', 'tuong', 'caro'].every((g) => games(g) <= 15 * 1024), `mỗi trò ≤ 15 KB gzip (gồm ai.js dùng chung): cờ vua ${kb(games('vua'))}, cờ tướng ${kb(games('tuong'))}, caro ${kb(games('caro'))}`);
ok(!readdirSync(D).includes('oaq.js') && !/oaq/.test(readdirSync(D).map((f) => readFileSync(path.join(D, f), 'utf8')).join('')), 'không còn Ô ăn quan (Am Bình An để chỗ "góc Thầy xem", )');
ok(sz.play <= 20 * 1024, `khung màn chơi play.js (+ net.js chơi với người, rank.js Elo, coelo.js) ${kb(sz.play)} gzip ≤ 20 KB`);
ok(totalCo > 0 && totalCo <= 35 * 1024, `tổng src/den/co/ (trừ table.js trong chunk cảnh) ${kb(totalCo)} gzip ≤ 35 KB (ngân sách )`);
ok(![...initial].some((f) => Object.keys(outs[f].inputs).some((i) => i.startsWith('src/den/co/'))), 'không file src/den/co/ nào trong gói tải ngay');
ok(![...denSet].some((f) => Object.keys(outs[f].inputs).some((i) => i.startsWith('src/den/co/') && !i.endsWith('table.js'))), 'chunk cảnh đền chỉ kèm table.js (luật / máy / màn chơi nạp khi ngồi vào bàn)');
const tableB = [...denSet].reduce((a, f) => a + (outs[f].inputs['src/den/co/table.js']?.bytesInOutput || 0), 0);
ok(tableB > 0 && tableB < 9 * 1024, `table.js trong chunk cảnh đền ${kb(tableB)} thô (< 9 KB)`);
const SRC = readdirSync(D).filter((f) => f.endsWith('.js')).map((f) => [f, readFileSync(path.join(D, f), 'utf8')]);
{ const code = (f) => (SRC.find(([n]) => n === f)?.[1] || '').replace(/\/\/.*$/gm, '');
  ok(SRC.every(([, s]) => !/fetch\(|WebSocket|onUpdate|sendPosition|PET_URL/.test(s.replace(/\/\/.*$/gm, ''))), 'src/den/co/: 0 fetch / WebSocket / onUpdate (Convex chỉ client.query / mutation)');
  ok(SRC.every(([f, s]) => f === 'rank.js' || !/client\.(query|mutation)|'co:(top|botResult|pvpResult|pvpClaim)'/.test(s.replace(/\/\/.*$/gm, ''))) && /client\.query\('co:top'/.test(code('rank.js')) && !/onUpdate/.test(code('rank.js')), 'Convex chỉ gọi trong rank.js (co:top bằng client.query, không onUpdate)');
  ok(SRC.every(([f, s]) => ['net.js', 'play.js', 'table.js', 'sanh.js'].includes(f) || !/relay/.test(s.replace(/\/\/.*$/gm, ''))) && /relay\?\.send\(m\)/.test(code('net.js')) && ['play.js', 'sanh.js', 'table.js'].every((f) => !/relay\.send|relay\?\.send/.test(code(f))), 'relay chỉ gửi trong net.js (play.js / table.js / sanh.js chỉ chuyển tay đối tượng relay, đọc relay.people)');
  // Sảnh Caro (vận hành): không kiểu tin mới, tb chung 'caro', act ≤ 12 ký tự a–z / ':', tên gán textContent
  const SA = code('sanh.js'), acts = [...new Set([...(code('play.js') + SA + readFileSync(path.join(ROOT, 'src/main.js'), 'utf8')).matchAll(/'(caro:[a-z]+)'/g)].map((m) => m[1]))];
  ok(acts.length === 3 && acts.every((a) => /^[a-z:]{1,12}$/.test(a)) && ['caro:wait', 'caro:play', 'caro:in'].every((a) => acts.includes(a)), `act Sảnh Caro hợp ACT_RE của relay: ${acts.join(', ')}`);
  ok(/coWatch\(relay, 'caro', on\)/.test(SA) && !/innerHTML/.test(SA) && !/caro:\$\{/.test(SA + code('net.js')), "Sảnh: watch 'co:caro' chung (không tb riêng mỗi bàn), không innerHTML (tên gán textContent)");
  const S = await import(path.join(D, 'sanh.js')), pp = new Map([['A', { act: 'caro:wait' }], ['B', { act: 'caro:play' }], ['C', { act: 'caro:in' }], ['D', { act: 'free' }], ['Me', { act: 'caro:wait' }]]);
  ok(/if \(closed \|\| game \|\| document\.querySelector\('\.xh-back'\)\) return;/.test(SA), 'Sảnh: Esc khi 🏆 Xếp hạng đang mở chỉ đóng Xếp hạng (lớp trên cùng), lần sau mới đóng sảnh ()');
  const t = S.listTables(pp, 'Me'); ok(t.wait.join() === 'A' && t.play.join() === 'B', 'Sảnh: liệt kê theo chủ bàn (chờ / đang chơi), bỏ khách caro:in, act khác và chính mình');
  const l = (x) => S.locks({ people: pp, ...x });
  ok(!S.locks({ people: null }).pvp && !l({ budget: 0.95 }).pvp && l({ budget: 0.86 }).pvp && !l({ budget: 0.86 }).create && !l({ budget: 0.86 }).join && !l({ tables: 10 }).create && l({ tables: 10 }).join && !l({ sinceAct: 1500 }).create && l({ sinceAct: 2500 }).create && S.MAX_TABLES === 10,
    'Sảnh khoá: relay không có / ≥ 95 % chỉ chơi máy; ≥ 85 % khoá tạo / vào bàn; 10 bàn thì khoá tạo; tạo / huỷ cách nhau ≥ 2 s'); }
ok(SRC.every(([, s]) => (s.match(/localStorage\.(get|set)Item\(([^)]*)\)/g) || []).every((x) => /KEY/.test(x))) && /const KEY = 'den-co'/.test(readFileSync(path.join(D, 'play.js'), 'utf8')) && /const KEY = 'den-co'/.test(readFileSync(path.join(D, 'rank.js'), 'utf8')), "localStorage chỉ khoá 'den-co' (thống kê thắng / thua) + 'den-co:claim' (ván chờ xin xử thắng)");
{ const P = readFileSync(path.join(D, 'play.js'), 'utf8'); const inner = P.match(/\.innerHTML = [^;]*/g) || [];
  ok(inner.length === 2 && inner.every((x) => !/o\.name|M\.bot|\.text\b|rules/.test(x)) && /\$\('\.me \.nm'\)\.textContent = myName/.test(P) && /li\.textContent = hh\.text/.test(P), 'màn chơi: tên người chơi / sổ nước / luật gán bằng textContent (innerHTML chỉ cho khung cố định và SVG số)');
  const Tb = readFileSync(path.join(D, 'table.js'), 'utf8'); ok(/tagEl\.textContent = txt/.test(Tb) && !/innerHTML/.test(Tb), 'nhãn bàn 3D gán bằng textContent'); }
{ const eaten = []; for (const [f, t] of SRC) t.split('\n').forEach((l, i) => { const k = l.indexOf(' // '); if (k < 0 || /['"`]/.test(l.slice(0, k).replace(/'[^']*'|"[^"]*"|`[^`]*`/g, ''))) return; const tail = l.slice(k + 4); if ((/\b(const|let|var)\s+[\w{[]+\s*=/.test(tail) || /\bfor \((const|let)\b/.test(tail) || /(^|[;:)]\s)(if \(|return\b|await\b)/.test(tail)) && /[;{]\s*$|\)\s*;/.test(tail)) eaten.push(`${f}:${i + 1}`); });
  ok(eaten.length === 0, `không có code bị chú thích // cùng dòng nuốt mất${eaten.length ? ': ' + eaten.join(', ') : ''}`); }
{ const den = readFileSync(path.join(ROOT, 'src/den/index.js'), 'utf8'), main = readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  ok(/if \(GAME\[I\.k\] === THAY_ID\) thayCorner\(I, a, Lo\.tea\); else if \(GAME\[I\.k\] === 'loto'\) lotoCorner\(I, a, Lo\.tea\); else coBoard\(I, a, Lo\.tea\);/.test(den) && /const GAME = \{ \.\.\.CO_GAME, ba: THAY_ID, cv: 'loto' \}/.test(den) && /if \(T2\) coBoard\(I, a, T2, CO_GAME2\[I\.k\]\)/.test(den) && /mountCoBoard\(\{/.test(den) && !/placeOnIsland|BÀN CỜ ĐẢO AM/.test(den) && /const coHint = [^\n]*coTables\.map\(\(c\) => c\.hint\(\)\)/.test(den) && /\[thay, loto, \.\.\.bangs, la\]\.map\(\(c\) => c\?\.hint\(\)\)/.test(den), 'src/den/index.js: decorAm dựng bàn cờ tại góc trà Lo.tea (Học Hành cờ vua, Tình Duyên caro) + bàn cờ tướng thứ hai ở Học Hành (ben2), Am Bình An góc Thầy xem, Am Công Việc bảng Lô tô sắp mở + gợi ý Space (bàn cờ trước bảng lịch)');
  { const Tb = await import(path.join(D, 'table.js')); ok(JSON.stringify(Tb.GAME) === '{"hh":"vua","vv":"caro"}' && JSON.stringify(Tb.GAME2) === '{"hh":"tuong"}' && Tb.KINDS.every((k) => Tb.ISLAND[k] && Tb.DIMS[k]) && /boards\.every\(\(b\) => b\.dist === dist \|\| b\.dist\(\) >= d\)/.test(readFileSync(path.join(D, 'table.js'), 'utf8')), 'cờ tướng dời sang Am Học Hành cùng cờ vua (GAME2.hh = tuong); hai bàn cùng đảo: Space / gợi ý chỉ thuộc bàn gần nhất'); }
  { const { teaSeats } = await import(path.join(ROOT, 'src/den/spots.js')), { seatSpots, DIMS } = await import(path.join(D, 'table.js')), T = { x: -50.3, z: 51.2, rot: -3 * Math.PI / 4 };
    ok(Object.keys(DIMS).every((k) => { const a = teaSeats(T, ...DIMS[k]).seats, b = seatSpots(T.x, T.z, T.rot, k); return a.length === 3 && a.every(([x, z], i) => Math.hypot(x - b[i][0], z - b[i][1]) < 1e-9) && b[2][2] && !b[0][2]; }), '3 chỗ ngồi bàn cờ (table.js seatSpots) trùng teaSeats của spots.js cả 4 trò; chỗ thứ 3 là chỗ xem'); }
  ok(/sit: \(seat\) => \{ if \(!me\) return false; if \(!seat\) \{ if \(me\.sitting\?\.co\)/.test(main) && /lockWalk: \(on\) => \{ walkLocked = on; keys\.clear\(\); \}, openCaro: \(\) => openCaroLobby\(\),\n[^\n]*\n\s+seatWho: \(seat\) =>/.test(main), 'main.js: ngồi / đứng bàn cờ như ghế đá (1 tin vị trí), màn chơi khoá đi lại, seatWho (tên người ngồi ghế, 0 tin)'); }
// Chỉ đường + dễ thấy bàn (UX): 0 tam giác, chỉ DOM / CSS2D
{ const den = readFileSync(path.join(ROOT, 'src/den/index.js'), 'utf8'), main = readFileSync(path.join(ROOT, 'src/main.js'), 'utf8'), html = readFileSync(path.join(ROOT, 'index.html'), 'utf8'), Tb = await import(path.join(D, 'table.js'));
  ok(Tb.NEAR === 3 && Tb.SEE === 15, 'vùng Space bàn cờ 3 m, nhãn bàn hiện trong 15 m');
  ok(/bàn đang có người chơi/.test(readFileSync(path.join(D, 'table.js'), 'utf8')), 'hai ghế chơi đều có người: gợi ý "bàn đang có người chơi" (không im lặng)');
  ok(/tagEl\.textContent = AM_TAG\[I\.k\]/.test(den) && /hh: '📚 Học Hành ♟🀄'/.test(den) && /cv: '💼 Công Việc 🎱'/.test(den), 'nhãn am từ xa rút gọn (05/11): "📚 Học Hành ♟🀄", "💼 Công Việc 🎱" (cỡ 8 px, lớp den-tag-am)');
  ok(/am\.bo\.visible = am\.near && !coNear\(\)/.test(den), 'bong bóng am ẩn khi đang ở vùng Space bàn cờ (không che bàn)');
  ok(/geo\.bridges\.map\(\(br\) =>/.test(den) && /qua cầu này/.test(den) && /<= 12/.test(den) && /className = 'den-sign'/.test(den), '4 biển chỉ đường CSS2D ở đầu cầu đảo chính, hiện ≤ 12 m');
  ok(/localStorage\.getItem\('den-chao'\)/.test(den) && /🧭 Dẫn tôi tới bàn cờ/.test(den) && /c\.go\(\)/.test(den) && /'❔ Thiên Cảnh'/.test(den) && /Chào mừng lên Thiên Cảnh Đài/.test(den), 'thẻ chào Thiên Cảnh Đài 1 lần (den-chao) + Dẫn tôi tới bàn cờ + nút ❔ Thiên Cảnh');
  ok(['meCoVua', 'meCoTuong', 'meCaro'].every((id) => html.includes(`id="${id}"`)) && /\['meCoVua', 'vua', 'hh'\], \['meCoTuong', 'tuong', 'hh'\]/.test(main) && /game === 'tuong' \? ben2\(I, Lo\) : Lo\.tea/.test(main) && /teaSeats\(T\)\.seats\[0\]/.test(main) && />❌⭕ Caro online</.test(html) && /\$\('#meCaro'\)\.onclick = \(\) => openCaroLobby\(\)/.test(main), 'menu Game: cờ vua / tướng đi tới bàn; ❌⭕ Caro online mở Sảnh Caro tại chỗ');
  ok(/lobby: game === 'caro' \? \(\) => o\.openCaro\?\.\(\) : null/.test(den) && /if \(o\.lobby\) return o\.lobby\(\)/.test(readFileSync(path.join(D, 'table.js'), 'utf8')), 'bàn caro Am Tình Duyên: Space / bấm bàn mở Sảnh Caro (không ngồi ghế)');
  ok(/if \(!me\.act\?\.startsWith\('caro:'\)\) return; me\.act = null;/.test(main), 'rời Sảnh / bàn chỉ xoá act caro (không xoá act quest bơi / Aha)'); }
// tam giác 4 bàn (cần three; bỏ qua nếu không có)
try {
  const THREE = await import('three'), { buildTable, KINDS } = await import(path.join(D, 'table.js'));
  let tris = 0; const count = (g) => { const n = g.index ? g.index.count : g.attributes.position.count; tris += n / 3; };
  for (const kind of KINDS) buildTable(THREE, { put: count, lit: count }, 0, 0, 0, -3 * Math.PI / 4, '#16a34a', kind);
  ok(tris <= 2400, `3 bàn 3D: ${tris} tam giác (mặt bàn cờ + quân + bàn, đôn, khay trà, đèn giấy), +0 draw call (gộp vào lưới cảnh)`);
} catch (e) { if (verbose) console.log(`· bỏ qua đếm tam giác (không nạp được three: ${e.code || e.message})`); }
console.log(bad ? `✗ ${bad} mục sai` : `✓ Bàn cờ các am: tất cả đạt (play ${kb(sz.play)}, cờ vua ${kb(games('vua'))}, cờ tướng ${kb(games('tuong'))}, caro ${kb(games('caro'))}, tổng ${kb(totalCo)} gzip)`);
process.exit(bad ? 1 : 0);
