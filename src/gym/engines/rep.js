// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ máy rep (tạ thân trên + chân, thiết kế gym): GIỮ Space đúng nhịp "Lên" để đẩy tới vạch, NHẢ đúng nhịp "Xuống".
// Chế độ: rep (cổ điển / tempo đổi / tạ đơn ← → / drop set / khoá gối / đá đùi), hold2 (giữ đỉnh + gồng: bấm Space liên tục giữ kim trong vùng xanh),
// jump (Squat nhảy: giữ = khuỵu, nhả đúng phách = bật). o.golden: rep cuối hiệp cuối "kẹt" giữa chừng, bấm Space 10 lần / 3 s = REP VÀNG (+1 sao),
// không qua cũng không fail. Sự kiện o.fx: plate / unplate (đĩa tạ theo hiệp), goldStart, golden, jump. Không DOM: script kiểm Node chạy thẳng.
// o.teach (bản mẫu onboarding 17.2 trước khi giá squat chuyển sang thanh một dải rồi minigame; giữ để dùng cho máy đạp chân / đá đùi; chỉ dạng rep đè-giữ-thả bằng Space): game ĐỨNG CHỜ: đè lúc nào cũng được (nhịp Lên / Xuống tính từ lúc đè)
// không tự 'Trượt' khi chưa đè, không 'Giữ lâu quá' khi giữ quá nhịp Xuống; nhả khi chưa tới vạch / trước khi hết giữ thì hỏng (onboarding nhắc rồi làm lại).
// e.teachSt() = { st: 'wait' | 'up' | 'hold' | 'down', n (giây đang giữ, 1…hold), hold }; e.reps để onboarding đọc kết quả rep.
import { clamp, J, JT, JC, starsOf, clear, vGauge, ring, dots, text, bar } from './kit.js';

export const TEMPO = { slow: { per: 4.0, top: 1.6, hold: 0.6, name: 'CHẬM 3-1-3', col: '#a78bfa' }, norm: { per: 2, top: 0.7, hold: 0, name: 'THƯỜNG', col: '#facc15' }, fast: { per: 1.45, top: 0.45, hold: 0, name: 'NHANH', col: '#f87171' } };
const GOLD_N = 10, GOLD_S = 3;
export function make(q, o) {
  const hard = o.hard || 1, mode = q.mode || 'rep', say = (s, c) => o.say?.(s, c), fx = (k, v) => o.fx?.(k, v);
  const teach = !!o.teach && mode === 'rep' && !q.side;
  const e = { t: 0, res: null, hold: false, drive: { phase: 0, w: 1.6, side: null, strain: 0 }, plates: q.drop ? 3 : 1, golden: null, shake: 0 };
  let seed = 3 + q.sets.length; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const end = (ok, why, r = 1, pass = 0.7) => { if (!e.res) e.res = { ok, stars: ok ? Math.min(3, starsOf(r, pass) + (e.golden === 'ok' ? 1 : 0)) : 0, why }; };
  // Lịch rep dựng sẵn: mỗi rep có nhịp "Lên" (t0) và "Xuống" (td); nghỉ 8 s giữa hai hiệp (drop set: 2,5 s "tháo đĩa").
  const reps = []; let at = 2.5;
  q.sets.forEach((n, si) => {
    const tp = q.tempo ? TEMPO[q.tempo[si]] : null;
    const per = (tp?.per ?? q.per[si] ?? q.per[0]) / hard, top = tp?.top ?? q.top[si] ?? q.top[0], hold = tp ? tp.hold : q.hold || 0;
    for (let j = 0; j < n; j++) {
      const t0 = at + j * per, td = mode === 'jump' ? t0 + 0.9 / hard : t0 + top + (hold || (q.lock ? 0.15 : 0.3));
      reps.push({ i: reps.length, si, j, t0, td, top, hold, tempo: q.tempo?.[si], side: q.side ? (j % 2 ? 'right' : 'left') : null, s: 0 });
    }
    at += n * per + (q.rest ? (q.rest[si] ?? 0) : 8);
  });
  if (o.golden) reps.at(-1).gold = true;
  const tol = q.tol || 1; // cửa sổ chấm (chân: 1,3 = rộng hơn 30 %)
  let b = 0, cur = null, missRun = 0, wrongRun = 0, good = 0, red = 0, needUp = false, ignoreUp = false, stam = 1, gold = null, si = -1, h2 = null;
  const LBL = mode === 'jump' ? ['Xuống', 'Bật'] : q.side ? (q.dumb ? ['Đẩy', 'Hạ'] : ['Đá', 'Hạ']) : q.lock ? ['Đẩy', 'Về'] : ['Lên', 'Xuống'];
  const next = () => reps.find((r) => !r.s);
  const lastOfSet = (r) => !reps.some((x) => x.si === r.si && x.j > r.j);
  const close = (r, ok, why) => {
    r.s = ok ? 1 : -1; cur = null; h2 = null; e.drive.strain = 0;
    if (ok) { good++; missRun = 0; o.sfx?.('hit'); o.sfx?.('puff'); } else { missRun++; o.sfx?.('miss'); if (why) say(why, JC[0]); }
    if (lastOfSet(r)) o.sfx?.('clang'); // đặt tạ về giá: tiếng sắt "keng"
    if (missRun === 2) o.warn?.(q.lock ? 'lock' : q.side && !q.dumb ? 'cramp' : 'drop');
    if (missRun >= 3) { if (!q.side || q.dumb) o.ev?.('drop'); end(false, q.lock ? 'HLV bấm dừng: 3 rep trượt liền' : q.side && !q.dumb ? '3 rep trượt liền' : '3 rep trượt liền: rớt tạ!'); }
  };
  // Rep vàng: tạ kẹt giữa chừng, bấm Space (hoặc ← →) 10 lần trong 3 s.
  const goldStart = (r) => { gold = { r, at: e.t, n: 0 }; e.golden = 'on'; fx('goldStart'); say('GỒNG! Bấm Space liên tục!', '#fde047'); };
  const goldEnd = (okG) => {
    const r = gold.r; gold = null; e.golden = okG ? 'ok' : 'miss'; ignoreUp = true; e.hold = false;
    if (okG) { fx('golden'); o.sfx?.('golden'); say('REP VÀNG ✨', '#fde047'); b = 0.86; } else say('Cố lắm rồi! (không tính lỗi)', '#cbd5e1');
    close(r, true);
  };
  e.down = (k) => {
    if (gold) { if (k === 'space' || k === 'left' || k === 'right') { gold.n++; o.sfx?.('tick'); if (gold.n >= GOLD_N) goldEnd(true); } return; }
    if (mode === 'hold2') {
      if (k !== 'space') return;
      if (h2?.phase === 'top') { h2.nv += (0.5 - h2.nv) * 0.75; o.sfx?.('tick'); return; }
      if (h2) return;
      const r = next(); if (!r || e.t < r.t0 - 0.45) return;
      h2 = { r, pe: e.t - r.t0, phase: 'up', nv: 0.5, dir: 1, green: 0, all: 0, topAt: 0 }; e.hold = true; return;
    }
    if (needUp || cur) return;
    const r = next(); if (!r || (!teach && e.t < r.t0 - 0.45 * tol)) return;
    if (q.side) {
      if (k !== 'left' && k !== 'right') return;
      if (k !== r.side) { if (wrongRun === 1) o.warn?.('cramp'); if (++wrongRun >= 3) { o.ev?.('cramp'); end(false, q.dumb ? 'Nhầm tay 3 lần liền!' : 'Bấm nhầm bên 3 lần liền: chuột rút!'); } close(r, false, q.dumb ? 'Nhầm tay!' : 'Nhầm bên!'); needUp = true; return; }
      wrongRun = 0;
    } else if (k !== 'space') return;
    if (teach) { r.t0 = e.t; r.td = e.t + r.top + (r.hold || 0.3); } // dạy: nhịp tính từ lúc đè
    e.hold = true; cur = { r, pe: e.t - r.t0, reached: false, at: e.t }; red = 0; stam = 1; e.drive.side = r.side;
  };
  e.up = (k) => {
    if (gold || mode === 'hold2') return;
    if (ignoreUp) { ignoreUp = false; return; }
    if (needUp && (k === 'space' || k === 'left' || k === 'right')) { needUp = false; e.hold = false; return; }
    if (!cur || (q.side ? k !== cur.r.side : k !== 'space')) return;
    e.hold = false;
    const { r, pe, reached } = cur;
    if (mode === 'jump') {
      const j = J(e.t - r.td, tol);
      if (e.t - cur.at < 0.35) return close(r, false, 'Chưa khuỵu đủ!');
      if (j > 0) { e.jumpAt = e.t; fx('jump'); }
      say(JT[j], JC[j]); return close(r, j > 0);
    }
    const re = e.t - r.td, j = Math.min(J(pe, tol), J(re, tol));
    if (!reached) return close(r, false, 'Chưa tới vạch!');
    if (r.hold && re < -0.25) return close(r, false, 'Nhả sớm!');
    if (teach) { say(JT[2], JC[2]); return close(r, true); } // dạy: tới vạch + giữ đủ là đúng
    say(JT[j], JC[j]); close(r, j > 0);
  };
  e.step = (dt) => {
    e.t += dt;
    if (gold) { // kẹt giữa chừng: thanh rung mạnh
      e.shake = 1; e.drive.strain = 1; b = 0.5 + Math.sin(e.t * 40) * 0.015; e.drive.phase = b;
      if (e.t - gold.at > GOLD_S) goldEnd(false);
      return;
    }
    const r = next();
    if (!r) return end(good >= q.need, `${good}/${reps.length} rep đúng${e.golden === 'ok' ? ' · REP VÀNG ✨' : ''}`, good / reps.length, q.need / reps.length);
    if (r.si !== si) { // sang hiệp mới: gắn thêm đĩa (drop set: tháo bớt)
      si = r.si;
      if (q.drop) { e.plates = 3 - si; if (si) { fx('unplate', si); say('PT tháo đĩa, đẩy tiếp!', '#fbbf24'); } } else { e.plates = si + 1; if (si) fx('plate', si); }
    }
    e.shake = Math.max(0, e.shake - dt * 2);
    if (mode === 'hold2') {
      if (h2) {
        if (h2.phase === 'up') {
          b = Math.min(0.86, b + (0.8 / h2.r.top) * dt);
          if (h2.r.gold && b >= 0.5) { goldStart(h2.r); return; }
          if (b >= 0.8) { h2.phase = 'top'; h2.topAt = e.t; }
        } else {
          const el = e.t - h2.topAt, d = h2.nv - 0.5;
          if (!d) h2.dir = rnd() < 0.5 ? -1 : 1;
          h2.nv = clamp(h2.nv + ((d ? Math.sign(d) : h2.dir) * (0.12 + el * 0.12) + Math.sin(e.t * 9 + h2.r.i) * 0.15) * dt); // kim trôi ra xa dần (rung mạnh dần)
          h2.all += dt; if (Math.abs(h2.nv - 0.5) <= 0.17) h2.green += dt;
          e.shake = 0.3 + el / 2; e.drive.strain = Math.min(1, 0.4 + el / 2);
          if (el >= h2.r.hold) {
            const rr = h2.green / h2.all, j = J(h2.pe, tol), okR = j > 0 && rr >= 0.6;
            if (okR) say(JT[Math.min(j, rr >= 0.85 ? 2 : 1)], JC[Math.min(j, rr >= 0.85 ? 2 : 1)]);
            close(h2.r, okR, j ? 'Run tay: ra khỏi vùng xanh!' : 'Lệch nhịp Lên');
          }
        }
      } else { b = Math.max(0, b - 1.6 * dt); if (e.t > r.t0 + 0.45) close(r, false, 'Trượt'); }
      e.drive.phase = b; return;
    }
    if (cur) {
      const rate = mode === 'jump' ? 1.8 : 0.8 / cur.r.top;
      b = Math.min(q.lock ? 1 : 0.86, b + (b < 0.8 ? rate : q.lock ? 0.5 : 0.1) * dt);
      if (cur.r.gold && b >= 0.5) { goldStart(cur.r); return; }
      if (b >= 0.8) cur.reached = true;
      if (cur.r.hold && b >= 0.8) stam = Math.max(0, stam - dt / (cur.r.hold + 0.6));
      e.drive.strain = Math.min(1, (e.t - cur.at) / 2.5); if (e.t - cur.at > 1.2) e.shake = Math.max(e.shake, (e.t - cur.at - 1.2) / 2);
      if (q.lock) { red = b >= 0.92 ? red + dt : 0; if (red > 0.5) { needUp = true; say('Khoá gối!', JC[0]); close(cur.r, false); return; } }
      if (!teach && e.t > cur.r.td + (q.lock ? 0.9 : 0.45) * tol) { needUp = true; close(cur.r, false, mode === 'jump' ? 'Lỡ phách bật!' : 'Giữ lâu quá!'); }
    } else {
      b = Math.max(0, b - (mode === 'jump' ? 3 : 1.6) * dt);
      if (teach) r.t0 = r.td = e.t + 9; // dạy: nhịp chờ người chơi
      else if (e.t > r.t0 + (mode === 'jump' ? 0.6 : 0.45) * tol) close(r, false, 'Trượt');
    }
    e.drive.phase = mode === 'jump' ? 1 - b : b;
  };
  // Thước dọc 22 × 120 cạnh hông (bám nhân vật): vạch xanh = tới đỉnh; khoá gối có vùng đỏ.
  e.gauge = (g, w, h) => { clear(g, w, h); vGauge(g, w, h, gold ? 0.5 : b, mode === 'jump' ? [[0.8, 1, 'rgba(34,197,94,.6)']] : [[0.8, 0.88, 'rgba(34,197,94,.6)'], ...(q.lock ? [[0.92, 1, 'rgba(239,68,68,.55)']] : [])], true); };
  // Dải dưới chân (canvas w × h): vòng nhịp + chấm rep của hiệp; rep vàng / giữ đỉnh có thanh riêng.
  e.lane = (g, w, h) => {
    clear(g, w, h); g.fillStyle = 'rgba(15,23,42,.85)'; g.fillRect(0, 0, w, h);
    if (gold) {
      text(g, `GỒNG! ${gold.n}/${GOLD_N}`, w / 2, 24, 22, '#fde047', 'center', 900);
      bar(g, 30, 46, w - 60, 10, 1 - (e.t - gold.at) / GOLD_S, '#f59e0b'); bar(g, 30, 62, w - 60, 8, gold.n / GOLD_N, '#fde047');
      text(g, 'Bấm Space thật nhanh · PT: "Lên! Lên! LÊN!"', w / 2, h - 10, 11, '#fef3c7'); return;
    }
    const r = cur?.r || h2?.r || next(); if (!r) return;
    const tp = r.tempo ? TEMPO[r.tempo] : null, up = !cur && !h2, u = up ? r.t0 - e.t : r.td - e.t;
    const nx = reps.find((x) => x.si === r.si + 1), warnNext = nx && lastOfSet(r) && nx.tempo !== r.tempo ? TEMPO[nx.tempo] : null; // đổi màu báo trước 1 rep
    ring(g, 46, 40, 24, u, up ? LBL[0].toUpperCase() : LBL[1].toUpperCase(), warnNext ? warnNext.col : tp ? tp.col : up ? '#facc15' : '#38bdf8');
    if (tp) text(g, tp.name, 46, 76, 10, tp.col, 'center', 900);
    if (r.side) { text(g, '◀', 100, 30, 22, r.side === 'left' ? '#facc15' : '#334155'); text(g, '▶', 132, 30, 22, r.side === 'right' ? '#facc15' : '#334155'); }
    if (h2?.phase === 'top') { // kim giữ thăng bằng
      const x0 = 110, ww = w - 130; g.fillStyle = '#334155'; g.fillRect(x0, 54, ww, 12); g.fillStyle = 'rgba(34,197,94,.7)'; g.fillRect(x0 + ww * 0.33, 54, ww * 0.34, 12);
      g.fillStyle = '#fff'; g.fillRect(x0 + ww * h2.nv - 2, 50, 4, 20); text(g, 'GỒNG! bấm Space giữ kim trong xanh', x0 + ww / 2, 42, 11, '#fbbf24');
    } else if (r.hold && cur?.reached) { text(g, 'GIỮ!', 130, 62, 13, '#fbbf24'); bar(g, 150, 59, 80, 6, stam, '#f59e0b'); }
    const set = reps.filter((x) => x.si === r.si), x0 = r.side ? 160 : 110;
    dots(g, x0, 20, set.slice(0, 12).map((x) => x.s), set.indexOf(r)); if (set.length > 12) dots(g, x0, 36, set.slice(12).map((x) => x.s), set.indexOf(r) - 12);
    if (r.gold) text(g, '✨ rep vàng', w - 8, 12, 11, '#fde047', 'right', 800);
    if (e.t < r.t0 - 2) text(g, q.drop ? 'PT tháo đĩa…' : warnNext ? `Hiệp tới: ${warnNext.name}` : 'Nghỉ giữa hiệp…', w / 2, h - 10, 12, '#94a3b8');
  };
  e.beat = () => { if (gold) return null; const r = cur?.r || h2?.r || next(); if (!r) return null; const T = cur || h2 ? r.td : r.t0; return { u: 1 - (T - e.t) / 1.5 }; };
  e.stat = () => { const r = next() || reps.at(-1); return { big: `${good}/${reps.length}`, label: 'REP ĐÚNG', sub: `${q.name} · hiệp ${r.si + 1}/${q.sets.length} · rep ${r.j + 1}/${q.sets[r.si]}${q.lock || q.side ? ` · trượt liền ${missRun}/3` : ''}` }; };
  e.cue = () => {
    if (gold) return { golden: true, n: gold.n };
    if (h2?.phase === 'top') return { mash: true, nv: h2.nv };
    const r = cur?.r || h2?.r || next(); return r && { id: r.i, t0: r.t0, td: r.td, side: r.side, holding: !!cur || !!h2, tap: mode === 'hold2' };
  };
  e.gkeys = mode === 'jump' ? [['space', 'ĐÈ SPACE', 'khuỵu xuống · nhả = bật']] : mode === 'hold2' ? [['space', 'BẤM SPACE', 'đúng nhịp Lên · ở đỉnh bấm liên tục']]
    : q.side ? [['left', q.dumb ? 'GIỮ TAY TRÁI' : 'GIỮ CHÂN TRÁI', '', '←'], ['right', q.dumb ? 'GIỮ TAY PHẢI' : 'GIỮ CHÂN PHẢI', '', '→']] : [['space', 'ĐÈ SPACE', `giữ = ${LBL[0].toLowerCase()} · nhả = ${LBL[1].toLowerCase()}`]];
  e.nextKey = () => (q.side ? (cur?.r || next())?.side : null);
  e.reps = reps;
  e.teachSt = () => { if (!cur) return { st: 'wait' }; const r = cur.r, h = r.hold || 0.3; if (!cur.reached) return { st: 'up', hold: h }; const left = r.td - e.t; return left > 0 ? { st: 'hold', n: Math.min(Math.ceil(h), Math.floor(h - left) + 1), hold: h } : { st: 'down', hold: h }; };
  e.howto = { goal: mode === 'jump' ? 'Khi vòng vàng thu vào: đè Space để khuỵu xuống, khi vòng xanh thu vào thì nhả Space để bật nhảy.' : mode === 'hold2' ? 'Bấm Space đúng lúc vòng vàng thu vào để đẩy tạ lên. Ở trên đỉnh, bấm Space liên tục giữ kim trong vùng xanh.'
    : `Khi vòng VÀNG thu vào trùng vòng xám: ${q.side ? 'giữ phím ← hoặc → theo đèn' : 'đè Space'} để ${LBL[0].toLowerCase()}; khi vòng XANH thu vào: nhả ra. Cần ${q.need}/${reps.length} rep đúng.`, keys: e.gkeys, demo: 'ring' };
  e.goal = () => ({ text: `Rep đúng ${good}/${reps.length} (cần ${q.need})`, p: reps.filter((r) => r.s).length / reps.length });
  e.tip = () => {
    if (gold) return ['GỒNG! bấm Space thật nhanh!', '#fde047'];
    if (h2?.phase === 'top') return Math.abs(h2.nv - 0.5) > 0.17 ? ['BẤM SPACE liên tục!', '#fbbf24'] : ['Giữ trong xanh, tốt!', '#86efac'];
    const r = cur?.r || h2?.r || next(); if (!r) return null;
    const key = r.side ? (r.side === 'left' ? 'GIỮ ←' : 'GIỮ →') : 'ĐÈ SPACE';
    if (!cur && !h2) { const u = r.t0 - e.t; return u > 2 ? ['Nghỉ… chờ vòng vàng', '#cbd5e1'] : u < 0.3 ? [`${key}!`, '#fde047'] : [`Chuẩn bị ${key}…`, '#fcd34d']; }
    if (mode === 'hold2') return ['Đang đẩy lên…', '#fbbf24'];
    const u = r.td - e.t; return !cur.reached ? ['Giữ… đẩy tới vạch xanh', '#fbbf24'] : u < 0.25 ? ['NHẢ!', '#38bdf8'] : ['Giữ… chờ vòng xanh', '#93c5fd'];
  };
  e.hint = mode === 'jump' ? [['Space', 'giữ = khuỵu, nhả đúng phách = bật']] : mode === 'hold2' ? [['Space', 'bấm đúng nhịp "Lên"'], ['Space', 'ở đỉnh bấm liên tục để gồng']]
    : q.side ? (q.dumb ? [['←', 'giữ = tay trái'], ['→', 'tay phải'], ['', 'theo đèn']] : [['←', 'giữ = chân trái'], ['→', 'chân phải']]) : [['Space', `giữ đúng nhịp "${LBL[0]}", nhả đúng nhịp "${LBL[1]}"`]];
  return e;
}
