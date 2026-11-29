// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🀄 Cờ tướng · Am Học Hành (dời 05/11, trước ở Am Công Việc): luật chuẩn, kể cả "lộ mặt tướng" (hai tướng không được nhìn thẳng nhau).
// Hết nước đi = thua; lặp thế 3 lần = hoà (không xét luật đuổi dai). Sổ nước theo ký hiệu Việt: "Pháo 2 bình 5", "Mã 8 tiến 7".
// Bàn 9 × 10, ô = hàng * 9 + cột, hàng 0 = hàng cuối bên Đỏ (dưới). Quân = bên * 8 + loại (1 tướng, 2 sĩ, 3 tượng, 4 mã, 5 xe, 6 pháo, 7 tốt).
import { searchGen, runSliced, LEVEL, MATE } from './ai.js';

const KG = 1, AD = 2, EL = 3, HO = 4, CH = 5, CA = 6, PA = 7;
const VAL = [0, 0, 200, 200, 400, 900, 450, 100];
const HAN = [['', '帥', '仕', '相', '傌', '俥', '炮', '兵'], ['', '將', '士', '象', '馬', '車', '砲', '卒']];
const NAME = ['', 'Tướng', 'Sĩ', 'Tượng', 'Mã', 'Xe', 'Pháo', 'Binh'];
const at = (f, r) => (f < 0 || f > 8 || r < 0 || r > 9 ? -1 : r * 9 + f);
const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]], DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const palace = (f, r, side) => f >= 3 && f <= 5 && (side ? r >= 7 : r <= 2);
const own = (r, side) => (side ? r >= 5 : r <= 4); // nửa bàn của bên mình (chưa qua sông)

export function start() {
  const b = new Array(90).fill(0), back = [CH, HO, EL, AD, KG, AD, EL, HO, CH];
  back.forEach((t, f) => { b[at(f, 0)] = t; b[at(f, 9)] = 8 + t; });
  for (const f of [1, 7]) { b[at(f, 2)] = CA; b[at(f, 7)] = 8 + CA; }
  for (const f of [0, 2, 4, 6, 8]) { b[at(f, 3)] = PA; b[at(f, 6)] = 8 + PA; }
  const s = { b, turn: 0, k: [at(4, 0), at(4, 9)], hist: [], keys: [], over: null, check: false };
  s.keys.push(key(s)); return s;
}
const key = (s) => String.fromCharCode(...s.b.map((x) => 48 + x)) + s.turn;

// Ô sq (thường là tướng) có bị bên `by` ăn được không, gồm cả lộ mặt tướng
export function attacked(s, sq, by) {
  const b = s.b, f0 = sq % 9, r0 = (sq / 9) | 0;
  for (const [df, dr] of ORTH) {
    let scr = false;
    for (let f = f0 + df, r = r0 + dr; ; f += df, r += dr) {
      const x = at(f, r); if (x < 0) break; const p = b[x]; if (!p) continue;
      if (!scr) { if (p === by * 8 + CH || (p === by * 8 + KG && df === 0)) return true; scr = true; }
      else { if (p === by * 8 + CA) return true; break; }
    }
  }
  // tốt: đứng ngay sau ô (theo hướng tiến của nó), hoặc ngay cạnh ô khi đã qua sông
  if (b[at(f0, r0 - (by ? -1 : 1))] === by * 8 + PA) return true;
  if (!own(r0, by)) for (const df of [-1, 1]) if (b[at(f0 + df, r0)] === by * 8 + PA) return true;
  for (const [df, dr] of [[1, 2], [-1, 2], [1, -2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]]) { // mã đứng ở sq - (df, dr), chân mã cạnh mã theo cạnh dài
    const hf = f0 - df, hr = r0 - dr, h = at(hf, hr); if (h < 0 || b[h] !== by * 8 + HO) continue;
    const leg = Math.abs(dr) === 2 ? at(hf, hr + Math.sign(dr)) : at(hf + Math.sign(df), hr);
    if (!b[leg]) return true;
  }
  return false;
}
export const inCheck = (s, side = s.turn) => attacked(s, s.k[side], side ^ 1);

function pseudo(s) {
  const b = s.b, me = s.turn, out = [];
  const add = (f, t) => { if (t >= 0 && (!b[t] || b[t] >> 3 !== me)) out.push({ f, t, p: b[f], c: b[t] }); };
  for (let sq = 0; sq < 90; sq++) {
    const p = b[sq]; if (!p || p >> 3 !== me) continue;
    const t = p & 7, f0 = sq % 9, r0 = (sq / 9) | 0;
    if (t === KG) for (const [df, dr] of ORTH) { if (palace(f0 + df, r0 + dr, me)) add(sq, at(f0 + df, r0 + dr)); }
    else if (t === AD) for (const [df, dr] of DIAG) { if (palace(f0 + df, r0 + dr, me)) add(sq, at(f0 + df, r0 + dr)); }
    else if (t === EL) for (const [df, dr] of DIAG) { const x = at(f0 + 2 * df, r0 + 2 * dr); if (x >= 0 && own(r0 + 2 * dr, me) && !b[at(f0 + df, r0 + dr)]) add(sq, x); }
    else if (t === HO) for (const [df, dr] of ORTH) { const leg = at(f0 + df, r0 + dr); if (leg < 0 || b[leg]) continue;
      for (const k of [-1, 1]) add(sq, at(f0 + 2 * df + (df ? 0 : k), r0 + 2 * dr + (dr ? 0 : k))); }
    else if (t === CH || t === CA) for (const [df, dr] of ORTH) {
      let scr = false;
      for (let f = f0 + df, r = r0 + dr; ; f += df, r += dr) { const x = at(f, r); if (x < 0) break;
        if (!scr) { if (!b[x]) { out.push({ f: sq, t: x, p, c: 0 }); continue; } if (t === CH) { add(sq, x); break; } scr = true; }
        else if (b[x]) { if (b[x] >> 3 !== me) add(sq, x); break; } }
    }
    else if (t === PA) { const d = me ? -1 : 1; add(sq, at(f0, r0 + d)); if (!own(r0, me)) { add(sq, at(f0 - 1, r0)); add(sq, at(f0 + 1, r0)); } }
  }
  return out;
}
export function make(s, m) { s.b[m.t] = m.p; s.b[m.f] = 0; if ((m.p & 7) === KG) s.k[s.turn] = m.t; s.turn ^= 1; }
export function unmake(s, m) { s.turn ^= 1; s.b[m.f] = m.p; s.b[m.t] = m.c; if ((m.p & 7) === KG) s.k[s.turn] = m.f; }
export function legal(s) { const me = s.turn, out = []; for (const m of pseudo(s)) { make(s, m); if (!attacked(s, s.k[me], me ^ 1)) out.push(m); unmake(s, m); } return out; }
export function perft(s, d) { if (!d) return 1; let n = 0; for (const m of legal(s)) { make(s, m); n += perft(s, d - 1); unmake(s, m); } return n; }

// Ký hiệu Việt: cột đánh số 1–9 từ phải sang trái theo góc nhìn của bên đi; tiến / thoái / bình; quân đi thẳng ghi số bước, quân đi chéo ghi cột đến
const col = (f, side) => (side ? f + 1 : 9 - f);
export function vn(s, m) {
  const side = m.p >> 3, t = m.p & 7, f0 = m.f % 9, r0 = (m.f / 9) | 0, f1 = m.t % 9, r1 = (m.t / 9) | 0;
  const name = t === PA && side ? 'Tốt' : NAME[t];
  const twins = []; for (let r = 0; r < 10; r++) if (r !== r0 && s.b[at(f0, r)] === m.p) twins.push(r);
  const fwd = (r) => (side ? -r : r);
  const who = twins.length ? `${name} ${twins.every((r) => fwd(r) < fwd(r0)) ? 'trước' : twins.every((r) => fwd(r) > fwd(r0)) ? 'sau' : 'giữa'}` : `${name} ${col(f0, side)}`;
  if (r0 === r1) return `${who} bình ${col(f1, side)}`;
  const dir = fwd(r1 - r0) > 0 ? 'tiến' : 'thoái';
  return `${who} ${dir} ${t === KG || t === CH || t === CA || t === PA ? Math.abs(r1 - r0) : col(f1, side)}`;
}

function evaluate(s) {
  let sc = 0;
  for (let i = 0; i < 90; i++) {
    const p = s.b[i]; if (!p) continue;
    const t = p & 7, side = p >> 3, f = i % 9, r = (i / 9) | 0, rr = side ? 9 - r : r, cf = 4 - Math.abs(4 - f);
    let v = VAL[t];
    if (t === PA) v += rr >= 5 ? 90 + (rr < 9 ? cf * 8 + (rr - 5) * 10 : 0) : 0;
    else if (t === HO) v += cf * 6 + (rr > 2 ? 10 : 0);
    else if (t === CA) v += f === 4 && rr <= 3 ? 12 : 0;
    else if (t === CH) v += (rr > 0 ? 10 : 0) + cf * 2;
    sc += side === s.turn ? v : -v;
  }
  return sc;
}
const G = {
  clone: (s) => ({ ...s, b: s.b.slice(), k: s.k.slice(), hist: [], keys: [] }),
  moves: legal, make, unmake, evaluate,
  noMoves: (s, ply) => -MATE + ply, // cờ tướng: hết nước = thua (cả khi không bị chiếu)
  order: (s, list) => list.sort((x, y) => (y.c ? VAL[y.c & 7] * 10 - VAL[y.p & 7] + 1 : 0) - (x.c ? VAL[x.c & 7] * 10 - VAL[x.p & 7] + 1 : 0)),
};

function status(s) {
  const list = legal(s); s.check = inCheck(s);
  const k = s.keys[s.keys.length - 1];
  s.over = !list.length ? { w: s.turn ^ 1, why: s.check ? 'Chiếu bí' : 'Hết nước đi' } : s.keys.filter((x) => x === k).length >= 3 ? { w: -1, why: 'Lặp thế 3 lần (hoà)' } : null;
  return list;
}
function init() { const s = start(); status(s); return s; }
function play(s, m) {
  const mv = legal(s).find((x) => x.f === m.f && x.t === m.t); if (!mv) return null;
  const text = vn(s, mv), side = s.turn; make(s, mv); s.keys.push(key(s)); s.hist.push({ m: mv, side, text }); status(s);
  return { text, snd: s.check ? 'chk' : mv.c ? 'cap' : 'tap' };
}
function undo(s) { const h = s.hist.pop(); if (!h) return; unmake(s, h.m); s.keys.pop(); status(s); }

// ---------- vẽ (mockup co.html?s=1) ----------
const SZ = 54, OX = 46, OY = 44, W = OX * 2 + SZ * 8, H = OY * 2 + SZ * 9;
function svg(s, V) {
  const fl = V.me === 1, X = (sq) => OX + (fl ? 8 - (sq % 9) : sq % 9) * SZ, Y = (sq) => OY + (fl ? (sq / 9) | 0 : 9 - ((sq / 9) | 0)) * SZ;
  const xi = (i) => OX + i * SZ, yj = (j) => OY + j * SZ, ln = (a, b2, c, d) => `<line x1="${a}" y1="${b2}" x2="${c}" y2="${d}" stroke="#5b3a1e" stroke-width="2"/>`;
  let g = `<rect width="${W}" height="${H}" rx="22" fill="#7c4a21"/><rect x="10" y="10" width="${W - 20}" height="${H - 20}" rx="14" fill="#e2b57a"/>`;
  for (let j = 0; j < 10; j++) g += ln(xi(0), yj(j), xi(8), yj(j));
  for (let i = 0; i < 9; i++) g += i === 0 || i === 8 ? ln(xi(i), yj(0), xi(i), yj(9)) : ln(xi(i), yj(0), xi(i), yj(4)) + ln(xi(i), yj(5), xi(i), yj(9));
  for (const [a, b2] of [[0, 2], [7, 9]]) g += ln(xi(3), yj(a), xi(5), yj(b2)) + ln(xi(5), yj(a), xi(3), yj(b2));
  g += `<rect x="${xi(0) - 6}" y="${yj(0) - 6}" width="${SZ * 8 + 12}" height="${SZ * 9 + 12}" fill="none" stroke="#5b3a1e" stroke-width="3"/>`;
  g += `<text x="${xi(2)}" y="${yj(4.5) + 11}" text-anchor="middle" font-size="30" fill="#5b3a1e" class="co-han" pointer-events="none">楚 河</text><text x="${xi(6)}" y="${yj(4.5) + 11}" text-anchor="middle" font-size="30" fill="#5b3a1e" class="co-han" pointer-events="none">漢 界</text>`;
  for (let i = 0; i < 90; i++) g += `<rect data-id="${i}" x="${X(i) - SZ / 2}" y="${Y(i) - SZ / 2}" width="${SZ}" height="${SZ}" fill="transparent"/>`;
  const last = s.hist[s.hist.length - 1]?.m, sel = V.sel ?? -1, tg = sel >= 0 ? legal(s).filter((m) => m.f === sel) : [];
  const box = (sq, c, op) => `<rect x="${X(sq) - 25}" y="${Y(sq) - 25}" width="50" height="50" rx="8" fill="${c}" fill-opacity="${op}" pointer-events="none"/>`;
  if (last) g += box(last.f, '#fde047', 0.35) + box(last.t, '#fde047', 0.55);
  if (V.hint) g += box(V.hint.f, '#38bdf8', 0.45) + box(V.hint.t, '#38bdf8', 0.6);
  if (s.check) g += `<circle class="co-chk" cx="${X(s.k[s.turn])}" cy="${Y(s.k[s.turn])}" r="29" fill="#dc2626" pointer-events="none"/>`;
  for (let i = 0; i < 90; i++) { const p = s.b[i]; if (!p) continue; const red = !(p >> 3), an = V.anim && last && i === last.t;
    g += `<g class="co-pz${an ? " co-sl" : ""}"${an ? ` style="--dx:${X(last.f) - X(i)}px;--dy:${Y(last.f) - Y(i)}px"` : ''} pointer-events="none"><circle cx="${X(i)}" cy="${Y(i)}" r="23" fill="#f8e7c3" stroke="${i === sel ? '#facc15' : '#8a5a2b'}" stroke-width="${i === sel ? 4 : 2}"/><circle cx="${X(i)}" cy="${Y(i)}" r="18" fill="none" stroke="${red ? '#b91c1c' : '#1c1917'}" stroke-width="1.6"/><text x="${X(i)}" y="${Y(i) + 9}" text-anchor="middle" font-size="25" font-weight="700" fill="${red ? '#b91c1c' : '#1c1917'}" class="co-han">${HAN[p >> 3][p & 7]}</text></g>`; }
  for (const m of tg) g += m.c ? `<circle cx="${X(m.t)}" cy="${Y(m.t)}" r="26" fill="none" stroke="#dc2626" stroke-width="4" pointer-events="none"/>` : `<circle cx="${X(m.t)}" cy="${Y(m.t)}" r="9" fill="#16a34a" fill-opacity=".85" stroke="#fff" stroke-width="2" pointer-events="none"/>`;
  return { w: W, h: H, g };
}
function click(s, V, id) {
  const sq = +id;
  if (V.sel != null) { const m = legal(s).find((x) => x.f === V.sel && x.t === sq); if (m) { V.sel = null; return m; } }
  const p = s.b[sq]; V.sel = p && p >> 3 === s.turn && V.sel !== sq && legal(s).some((m) => m.f === sq) ? sq : null;
  return null;
}
const capText = (s, side) => s.hist.filter((h) => h.side === side && h.m.c).map((h) => HAN[side ^ 1][h.m.c & 7]).join('');

export default {
  id: 'tuong', title: 'Cờ tướng', bot: 'Kỳ Vương', botAv: '🧙', sides: ['Quân đỏ', 'Quân đen'], first: ['đi trước', 'đi sau'],
  init, play, undo, svg, click, capText, legal, G,
  think: (s, lv, cancelled) => runSliced(searchGen(G, s, LEVEL[lv] || LEVEL.vua), cancelled),
  hint: (s, cancelled) => runSliced(searchGen(G, s, { depth: 2, ms: 900 }), cancelled),
  drawOk: (s, bot) => { const v = evaluate(s); return (s.turn === bot ? v : -v) < 60 && s.hist.length >= 20; },
  tip: (s, V) => (V.sel != null ? 'Chấm xanh là nước đi được · vòng đỏ là ăn quân · chuột phải bỏ chọn' : 'Bấm quân để chọn → chấm xanh là nước đi được → bấm chấm để đi · chuột phải bỏ chọn'),
  rules: 'Luật chuẩn: Tướng, Sĩ trong cung; Tượng không qua sông, bị cản mắt; Mã bị cản chân; Pháo ăn phải có ngòi; Binh qua sông được đi ngang. Hai tướng không được đối mặt trên một cột trống. Chiếu bí hoặc hết nước đi là thua; lặp thế 3 lần là hoà.',
};
