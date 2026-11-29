// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ♟ Cờ vua · Am Học Hành: luật chuẩn (nhập thành, bắt tốt qua đường, phong cấp), chiếu hết / hết nước / lặp 3 lần /
// không đủ quân; không dùng luật 50 nước. Bàn 0x88 (ô = hàng * 16 + cột, hàng 0 = hàng 1 của trắng). Quân = bên * 8 + loại (1 tốt … 6 vua).
// Máy: alpha-beta (ai.js) + điểm quân + bảng vị trí gọn. Vẽ: SVG nhìn từ trên xuống, phe mình ở dưới (cầm đen thì lật bàn).
import { searchGen, runSliced, LEVEL, MATE } from './ai.js';

const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
const ND = [31, 33, 14, 18, -31, -33, -14, -18], KD = [1, -1, 16, -16, 15, 17, -15, -17], BD = [15, 17, -15, -17], RD = [1, -1, 16, -16];
const VAL = [0, 100, 320, 330, 500, 900, 0];
const LET = ' PNBRQK';
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const CR = new Array(128).fill(15); CR[0] = 13; CR[7] = 14; CR[4] = 12; CR[112] = 7; CR[119] = 11; CR[116] = 3; // ô đi / đến làm mất quyền nhập thành (1 K, 2 Q, 4 k, 8 q)
export const sqName = (s) => 'abcdefgh'[s & 7] + ((s >> 4) + 1);

export function fromFen(fen) {
  const [pos, turn, cs, ep] = fen.split(' '), b = new Array(128).fill(0), k = [0, 0];
  pos.split('/').forEach((row, i) => { let f = 0; for (const ch of row) { if (/\d/.test(ch)) { f += +ch; continue; } const t = 'pnbrqk'.indexOf(ch.toLowerCase()) + 1, side = ch === ch.toLowerCase() ? 1 : 0, sq = (7 - i) * 16 + f; b[sq] = side * 8 + t; if (t === K) k[side] = sq; f++; } });
  let castle = 0; for (const ch of cs || '') castle |= { K: 1, Q: 2, k: 4, q: 8 }[ch] || 0;
  const s = { b, turn: turn === 'b' ? 1 : 0, castle, ep: ep && ep !== '-' ? (+ep[1] - 1) * 16 + ep.charCodeAt(0) - 97 : -1, k, st: [], hist: [], keys: [], over: null, check: false };
  s.keys.push(key(s)); return s;
}
const key = (s) => { let o = ''; for (let i = 0; i < 120; i++) if (!(i & 0x88)) o += String.fromCharCode(48 + s.b[i]); return o + s.turn + s.castle + s.ep; };

export function attacked(s, sq, by) {
  const b = s.b, pd = by ? 16 : -16; // tốt của `by` đứng ở sq - hướng đi của nó ± 1
  for (const d of [pd - 1, pd + 1]) { const f = sq + d; if (!(f & 0x88) && b[f] === by * 8 + P) return true; }
  for (const d of ND) { const f = sq + d; if (!(f & 0x88) && b[f] === by * 8 + N) return true; }
  for (const d of KD) { const f = sq + d; if (!(f & 0x88) && b[f] === by * 8 + K) return true; }
  for (const d of BD) for (let f = sq + d; !(f & 0x88); f += d) { const p = b[f]; if (p) { if (p === by * 8 + B || p === by * 8 + Q) return true; break; } }
  for (const d of RD) for (let f = sq + d; !(f & 0x88); f += d) { const p = b[f]; if (p) { if (p === by * 8 + R || p === by * 8 + Q) return true; break; } }
  return false;
}
export const inCheck = (s, side = s.turn) => attacked(s, s.k[side], side ^ 1);

function pseudo(s) {
  const b = s.b, me = s.turn, out = [];
  const add = (f, t, fl = 0) => { const p = b[f], c = fl & 1 ? (me ^ 1) * 8 + P : b[t];
    if ((p & 7) === P && (t >> 4) === (me ? 0 : 7)) for (const pr of [Q, R, B, N]) out.push({ f, t, p, c, pr, fl }); else out.push({ f, t, p, c, pr: 0, fl }); };
  for (let sq = 0; sq < 120; sq++) {
    if (sq & 0x88) { sq += 7; continue; }
    const p = b[sq]; if (!p || p >> 3 !== me) continue;
    const t = p & 7;
    if (t === P) {
      const d = me ? -16 : 16, to = sq + d;
      if (!(to & 0x88) && !b[to]) { add(sq, to); if ((sq >> 4) === (me ? 6 : 1) && !b[to + d]) add(sq, to + d, 4); }
      for (const c of [d - 1, d + 1]) { const x = sq + c; if (x & 0x88) continue; if (b[x] && b[x] >> 3 !== me) add(sq, x); else if (x === s.ep) add(sq, x, 1); }
    } else if (t === N || t === K) {
      for (const d of t === N ? ND : KD) { const x = sq + d; if (!(x & 0x88) && (!b[x] || b[x] >> 3 !== me)) add(sq, x); }
      if (t === K) {
        const o = me * 112, op = me ^ 1;
        if (s.castle & (me ? 4 : 1) && sq === o + 4 && !b[o + 5] && !b[o + 6] && b[o + 7] === me * 8 + R && !attacked(s, o + 4, op) && !attacked(s, o + 5, op) && !attacked(s, o + 6, op)) add(sq, o + 6, 2);
        if (s.castle & (me ? 8 : 2) && sq === o + 4 && !b[o + 3] && !b[o + 2] && !b[o + 1] && b[o] === me * 8 + R && !attacked(s, o + 4, op) && !attacked(s, o + 3, op) && !attacked(s, o + 2, op)) add(sq, o + 2, 2);
      }
    } else {
      for (const d of t === B ? BD : t === R ? RD : KD) for (let x = sq + d; !(x & 0x88); x += d) { if (b[x]) { if (b[x] >> 3 !== me) add(sq, x); break; } add(sq, x); }
    }
  }
  return out;
}
export function make(s, m) {
  const b = s.b, me = s.turn;
  s.st.push([s.castle, s.ep]);
  b[m.t] = m.pr ? me * 8 + m.pr : m.p; b[m.f] = 0;
  if (m.fl & 1) b[m.t + (me ? 16 : -16)] = 0;
  if (m.fl & 2) { if (m.t > m.f) { b[m.f + 1] = b[m.f + 3]; b[m.f + 3] = 0; } else { b[m.f - 1] = b[m.f - 4]; b[m.f - 4] = 0; } }
  if ((m.p & 7) === K) s.k[me] = m.t;
  s.castle &= CR[m.f] & CR[m.t];
  s.ep = m.fl & 4 ? (m.f + m.t) >> 1 : -1;
  s.turn ^= 1;
}
export function unmake(s, m) {
  const b = s.b; s.turn ^= 1; const me = s.turn;
  [s.castle, s.ep] = s.st.pop();
  b[m.f] = m.p; b[m.t] = m.fl & 1 ? 0 : m.c;
  if (m.fl & 1) b[m.t + (me ? 16 : -16)] = m.c;
  if (m.fl & 2) { if (m.t > m.f) { b[m.f + 3] = b[m.f + 1]; b[m.f + 1] = 0; } else { b[m.f - 4] = b[m.f - 1]; b[m.f - 1] = 0; } }
  if ((m.p & 7) === K) s.k[me] = m.f;
}
export function legal(s) { const me = s.turn, out = []; for (const m of pseudo(s)) { make(s, m); if (!attacked(s, s.k[me], me ^ 1)) out.push(m); unmake(s, m); } return out; }
export function perft(s, d) { if (!d) return 1; let n = 0; for (const m of legal(s)) { make(s, m); n += perft(s, d - 1); unmake(s, m); } return n; }

// Không đủ quân chiếu hết: chỉ còn vua, vua + 1 mã / tượng, hoặc mỗi bên 1 tượng cùng màu ô
function noMaterial(s) {
  const minor = [];
  for (let i = 0; i < 120; i++) { if (i & 0x88) continue; const t = s.b[i] & 7; if (!t || t === K) continue; if (t === N || t === B) minor.push([t, ((i >> 4) + (i & 7)) & 1, s.b[i] >> 3]); else return false; }
  return minor.length <= 1 || (minor.length === 2 && minor[0][0] === B && minor[1][0] === B && minor[0][1] === minor[1][1] && minor[0][2] !== minor[1][2]);
}
export function san(s, m, list = legal(s)) {
  let o;
  if (m.fl & 2) o = m.t > m.f ? 'O-O' : 'O-O-O';
  else {
    const t = m.p & 7, cap = m.c || m.fl & 1;
    if (t === P) o = (cap ? 'abcdefgh'[m.f & 7] + 'x' : '') + sqName(m.t) + (m.pr ? '=' + LET[m.pr] : '');
    else {
      const twins = list.filter((x) => x.p === m.p && x.t === m.t && x.f !== m.f);
      let dis = ''; if (twins.length) dis = twins.every((x) => (x.f & 7) !== (m.f & 7)) ? 'abcdefgh'[m.f & 7] : twins.every((x) => x.f >> 4 !== m.f >> 4) ? String((m.f >> 4) + 1) : sqName(m.f);
      o = LET[t] + dis + (cap ? 'x' : '') + sqName(m.t);
    }
  }
  make(s, m); const chk = inCheck(s), mate = chk && !legal(s).length; unmake(s, m);
  return o + (mate ? '#' : chk ? '+' : '');
}

// ---------- đánh giá (điểm theo bên đang đi) ----------
function evaluate(s) {
  let sc = 0, queens = 0; const b = s.b;
  for (let i = 0; i < 120; i++) if (!(i & 0x88) && (b[i] & 7) === Q) queens++;
  for (let i = 0; i < 120; i++) {
    if (i & 0x88) { i += 7; continue; }
    const p = b[i]; if (!p) continue;
    const t = p & 7, side = p >> 3, f = i & 7, r = side ? 7 - (i >> 4) : i >> 4, cd = 7 - Math.abs(3.5 - f) - Math.abs(3.5 - (i >> 4)); // cd: gần tâm 0..6
    let v = VAL[t];
    if (t === P) v += r * 9 + (f === 3 || f === 4 ? (r >= 3 ? 12 : 0) : 0) - (r === 1 && (f === 3 || f === 4) ? 6 : 0);
    else if (t === N) v += cd * 5 - (r === 0 ? 8 : 0);
    else if (t === B) v += cd * 3 - (r === 0 ? 8 : 0);
    else if (t === R) v += r === 6 ? 18 : 0;
    else if (t === Q) v += cd;
    else if (t === K) v += queens ? (r === 0 ? 14 : -r * 12) + (f === 6 || f === 1 || f === 2 ? 10 : 0) : cd * 6;
    sc += side === s.turn ? v : -v;
  }
  return sc;
}
const G = {
  clone: (s) => ({ ...s, b: s.b.slice(), k: s.k.slice(), st: [], hist: [], keys: [] }),
  moves: legal, make, unmake, evaluate,
  noMoves: (s, ply) => (inCheck(s) ? -MATE + ply : 0),
  order: (s, list) => list.sort((x, y) => (y.c ? VAL[y.c & 7] * 10 - VAL[y.p & 7] : 0) + (y.pr ? 800 : 0) - ((x.c ? VAL[x.c & 7] * 10 - VAL[x.p & 7] : 0) + (x.pr ? 800 : 0))),
};

// ---------- ván (dùng chung với khung màn chơi play.js) ----------
const same = (a, b) => a && b && a.f === b.f && a.t === b.t && a.pr === b.pr;
function status(s) {
  const list = legal(s); s.check = inCheck(s);
  const k = s.keys[s.keys.length - 1], rep = s.keys.filter((x) => x === k).length;
  s.over = !list.length ? (s.check ? { w: s.turn ^ 1, why: 'Chiếu hết' } : { w: -1, why: 'Hết nước đi (hoà)' })
    : rep >= 3 ? { w: -1, why: 'Lặp thế 3 lần (hoà)' } : noMaterial(s) ? { w: -1, why: 'Không đủ quân chiếu hết (hoà)' } : null;
  return list;
}
function init() { const s = fromFen(START); status(s); return s; }
function play(s, m) {
  const list = legal(s), mv = list.find((x) => same(x, m)) || list.find((x) => x.f === m.f && x.t === m.t && (!x.pr || x.pr === Q));
  if (!mv) return null;
  const text = san(s, mv, list), side = s.turn; make(s, mv); s.keys.push(key(s)); s.hist.push({ m: mv, side, text }); status(s);
  return { text, snd: s.check ? 'chk' : mv.c ? 'cap' : 'tap' };
}
function undo(s) { const h = s.hist.pop(); if (!h) return; unmake(s, h.m); s.keys.pop(); status(s); }
const think = (s, lv, cancelled) => runSliced(searchGen(G, s, LEVEL[lv] || LEVEL.vua), cancelled);
const drawOk = (s, bot) => { const v = evaluate(s); return (s.turn === bot ? v : -v) < 60 && s.hist.length >= 20; };

// ---------- vẽ ----------
const S = 64, O = 30, W = O * 2 + S * 8;
const GL = ['', '♟', '♞', '♝', '♜', '♛', '♚'];
function svg(s, V) {
  const fl = V.me === 1, X = (sq) => O + (fl ? 7 - (sq & 7) : sq & 7) * S, Y = (sq) => O + (fl ? sq >> 4 : 7 - (sq >> 4)) * S;
  let g = `<rect width="${W}" height="${W}" rx="20" fill="#7c4a21"/><rect x="10" y="10" width="${W - 20}" height="${W - 20}" rx="12" fill="#e2b57a"/>`;
  const last = s.hist[s.hist.length - 1]?.m, hm = V.hint, sel = V.sel ?? -1, tg = sel >= 0 ? legal(s).filter((m) => m.f === sel) : [];
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { const sq = r * 16 + f; g += `<rect data-id="${sq}" x="${X(sq)}" y="${Y(sq)}" width="${S}" height="${S}" fill="${(f + r) % 2 ? '#f6e3c1' : '#a9744a'}"/>`; }
  for (let i = 0; i < 8; i++) { const fq = fl ? 7 - i : i, rq = fl ? 7 - i : i, f0 = fl ? 7 : 0, light = (a, b2) => (a + b2) % 2 === 1; // chữ cột / hàng màu ngược với ô dưới nó
    g += `<text x="${O + i * S + S - 6}" y="${O + 8 * S - 6}" font-size="11" font-weight="800" text-anchor="end" fill="${light(fq, f0) ? '#a9744a' : '#f6e3c1'}" pointer-events="none">${'abcdefgh'[fq]}</text>`;
    g += `<text x="${O + 4}" y="${O + (7 - i) * S + 14}" font-size="11" font-weight="800" fill="${light(f0, rq) ? '#a9744a' : '#f6e3c1'}" pointer-events="none">${rq + 1}</text>`; }
  const mark = (sq, c, op) => `<rect x="${X(sq)}" y="${Y(sq)}" width="${S}" height="${S}" fill="${c}" fill-opacity="${op}" pointer-events="none"/>`;
  if (last) g += mark(last.f, '#fde047', 0.45) + mark(last.t, '#fde047', 0.55);
  if (hm) g += mark(hm.f, '#38bdf8', 0.45) + mark(hm.t, '#38bdf8', 0.55);
  if (sel >= 0) g += mark(sel, '#16a34a', 0.45);
  if (s.check) g += `<rect class="co-chk" x="${X(s.k[s.turn])}" y="${Y(s.k[s.turn])}" width="${S}" height="${S}" fill="#dc2626" pointer-events="none"/>`;
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { const sq = r * 16 + f, p = s.b[sq]; if (!p) continue; const w = !(p >> 3), an = V.anim && last && sq === last.t;
    g += `<text class="co-pz${an ? " co-sl" : ""}"${an ? ` style="--dx:${X(last.f) - X(sq)}px;--dy:${Y(last.f) - Y(sq)}px"` : ''} x="${X(sq) + S / 2}" y="${Y(sq) + S / 2 + 18}" text-anchor="middle" font-size="54" fill="${w ? '#fffdf5' : '#1c1917'}" stroke="${w ? '#3f2a16' : '#000'}" stroke-width="${w ? 1.8 : 0.6}" pointer-events="none">${GL[p & 7]}</text>`; }
  for (const m of tg) g += m.c ? `<circle cx="${X(m.t) + S / 2}" cy="${Y(m.t) + S / 2}" r="28" fill="none" stroke="#dc2626" stroke-width="5" stroke-opacity=".85" pointer-events="none"/>` : `<circle cx="${X(m.t) + S / 2}" cy="${Y(m.t) + S / 2}" r="10" fill="#16a34a" fill-opacity=".85" stroke="#fff" stroke-width="2" pointer-events="none"/>`;
  if (V.promo) { const x0 = W / 2 - 2 * S, y0 = W / 2 - S / 2; g += `<rect x="${x0 - 10}" y="${y0 - 34}" width="${4 * S + 20}" height="${S + 44}" rx="14" fill="#fffaf0" stroke="#2563eb" stroke-width="3"/><text x="${W / 2}" y="${y0 - 12}" text-anchor="middle" font-size="14" font-weight="800" fill="#431407">Phong cấp thành…</text>`;
    [Q, R, B, N].forEach((t, i) => { g += `<g data-id="pr${t}" style="cursor:pointer"><rect data-id="pr${t}" x="${x0 + i * S + 3}" y="${y0}" width="${S - 6}" height="${S - 6}" rx="10" fill="#f6e3c1"/><text x="${x0 + i * S + S / 2}" y="${y0 + S / 2 + 16}" text-anchor="middle" font-size="46" fill="${s.turn ? '#1c1917' : '#fffdf5'}" stroke="#3f2a16" stroke-width="1.5" pointer-events="none">${GL[t]}</text></g>`; }); }
  return { w: W, h: W, g };
}
function click(s, V, id) {
  if (V.promo) { const t = +String(id).replace('pr', ''); const m = /^pr/.test(id) ? V.promo.find((x) => x.pr === t) : null; V.promo = null; V.sel = null; return m || null; }
  const sq = +id, p = s.b[sq];
  if (V.sel != null) {
    const ms = legal(s).filter((m) => m.f === V.sel && m.t === sq);
    if (ms.length > 1) { V.promo = ms; return null; }
    if (ms.length) { V.sel = null; return ms[0]; }
  }
  V.sel = p && p >> 3 === s.turn && legal(s).some((m) => m.f === sq) ? (V.sel === sq ? null : sq) : null;
  return null;
}
function capText(s, side) { const out = []; for (const h of s.hist) if (h.side === side && h.m.c) out.push(GL[h.m.c & 7]); return out.join(''); }

export default {
  id: 'vua', title: 'Cờ vua', bot: 'Giáo sư Cú', botAv: '🦉', sides: ['Quân trắng', 'Quân đen'], first: ['đi trước', 'đi sau'],
  init, play, undo, think, drawOk, svg, click, capText, legal, G,
  hint: (s, cancelled) => runSliced(searchGen(G, s, { depth: 2, ms: 900 }), cancelled),
  tip: (s, V) => (V.promo ? 'Chọn quân phong cấp (mặc định Hậu)' : V.sel != null ? `${sqName(V.sel)} đang chọn · chấm xanh = đi được · vòng đỏ = ăn quân · chuột phải bỏ chọn` : 'Bấm quân để chọn → bấm ô để đi · nhập thành: bấm vua rồi bấm ô g1 / c1'),
  rules: 'Luật chuẩn: nhập thành, bắt tốt qua đường, phong cấp (chọn Hậu / Xe / Tượng / Mã). Chiếu hết là thắng. Hết nước đi khi không bị chiếu, lặp thế 3 lần hoặc không đủ quân chiếu hết là hoà. Không dùng luật 50 nước.',
};
