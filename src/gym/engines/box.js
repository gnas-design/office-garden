// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ máy Boxing v2 (thiết kế gym): nốt rơi trên xuống 5 làn: ← jab · ↑ cross · → hook · ↓ uppercut · Space (tím) né (nốt ngắn) / đỡ (nốt dài).
// Nốt đến theo CỤM có tên ("1-2", "1-2-3", "2-3-2", "1-2-↑"…); trọn cụm = COMBO, mỗi 4 cụm trọn lên 1 cấp (tối đa 5: cụm dài hơn, BPM +4),
// cụm hỏng tụt 1 cấp; 3 cụm trượt hẳn liền (≤ nửa số nốt) là choáng (fail). Cuối mỗi dạng có Finisher 6 đòn, 1 nốt đỏ bấm NGƯỢC chiều.
// 6 dạng (quests.js box, xoay sốNgày mod 6): basic / hook / counter / speed / ghost / boss. Không DOM, không three: script kiểm Node chạy thẳng.
import { J, JT, JC, starsOf, clear, text } from './kit.js';

export const MOVE = { left: 'jab', up: 'cross', right: 'hook', down: 'upper' };
export const LANES = ['left', 'up', 'right', 'down', 'space'];
export const OPP = { left: 'right', right: 'left', up: 'down', down: 'up' };
const SYM = { left: '1', up: '2', right: '3', down: '↑' }, KEYOF = { 1: 'left', 2: 'up', 3: 'right', '↑': 'down' };
// Kho cụm theo độ dài. basic: chỉ jab / cross (dạng 1).
const POOL = {
  basic: { 2: ['1-2'], 3: ['1-1-2', '1-2-2'], 4: ['1-2-1-2', '1-1-2-2'] },
  full: { 2: ['1-2', '2-3', '3-↑'], 3: ['1-2-3', '1-1-2', '2-3-2', '1-2-↑'], 4: ['1-2-3-2', '1-2-3-↑', '1-1-2-3', '2-3-2-↑'] },
};
const LEN = [0, [2], [2, 3], [3], [3, 4], [4]]; // cấp 1..5 → độ dài cụm
export const FALL = 1.6, WIN = 0.25, GAP = 2; // giây nốt rơi hết làn; cửa sổ chấm ±0,25 s; nghỉ 2 phách giữa hai cụm
const FIN = '1-2-3-↑-3-2'; // Finisher 6 đòn
// Hoạt ảnh v3 có lực: thời gian lấy đà ở 120 BPM (nhanh hơn thì nén theo tỉ lệ) để pha lấy đà bắt đầu đúng lúc nốt còn cách vạch chừng đó
// bấm đúng thì trúng ngay khung va chạm. Biến thể: A tại chỗ · B bước tới (đòn đầu cụm) · C nặng (Perfect hoặc cấp combo ≥ 3).
export const WINDUP = { jab: 0.06, cross: 0.1, hook: 0.11, upper: 0.12 };
const variantOf = (n, j, level) => (j === 2 || level >= 3 ? 'C' : n.c && n.c.notes[0] === n ? 'B' : 'A');
export const parseCombo = (name) => name.split('-').map((s) => KEYOF[s]);

export function make(q, o) {
  const hard = o.hard || 1, mode = q.mode || 'basic', say = (s, c) => o.say?.(s, c), fx = (k, v) => o.fx?.(k, v);
  let seed = 9 + (q.seed ?? 0) + (o.seed ?? 0); const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const e = { t: 0, res: null, score: 0, combo: 0, maxCombo: 0, level: q.level || 1, hp: mode === 'boss' ? 1 : null, ghost: null, ko: false, notes: [], clusters: [], drive: { punch: 0, move: null }, bag: null, stagger: 0 };
  const HP = mode === 'boss' ? 480 * (o.bossMul || 1) : 0;
  let hp = HP, bpmBonus = 0, streak = 0, dryRun = 0, cIdx = 0, at = 2.4, finAdded = false, done = false, finC = null;
  let hits = 0, perfect = 0, good = 0, total = 0, cOk = 0, cTot = 0, counterOk = 0, counterTot = 0, pAt = -9, side = 1, holding = null;
  const bpmNow = (t) => {
    const base = mode === 'speed' ? Math.min(136, q.bpm + 2 * Math.floor(Math.max(0, t - 2.4) / (60 / q.bpm) / 8)) : q.bpm;
    return (base + bpmBonus) * hard;
  };
  e.bpm = () => Math.round(bpmNow(e.t));
  const pool = POOL[mode === 'basic' ? 'basic' : 'full'];
  const want = q.clusters || 12, counters = q.counter || 0, dodges = q.dodge || 0;
  // Né / đỡ rải đều sau các cụm (dạng counter: 8 lần, 5 né + 3 đỡ; dạng khác: vài né).
  const counterAt = new Set(), blockAt = new Set();
  const nC = counters || dodges;
  for (let i = 0; i < nC; i++) { const k = Math.min(want - 1, Math.floor(((i + 0.6) * want) / nC)); counterAt.add(k); if (counters && i % 3 === 2) blockAt.add(k); }
  // Dựng cụm kế tiếp (khi đầu làn còn < FALL + 1,5 s): độ dài theo cấp lúc dựng.
  function addCluster(fin = false) {
    const beat = 60 / bpmNow(at), lens = LEN[e.level];
    const name = fin ? FIN : (() => { const L = lens[Math.floor(rnd() * lens.length)], list = pool[L]; return list[Math.floor(rnd() * list.length)]; })();
    const keys = parseCombo(name), c = { i: cIdx, name, fin, notes: [], t0: 0, t1: 0, ok: 0, miss: 0, closed: false };
    if (fin) at += 0.3; // Finisher: chậm lại 0,3 s
    const step = fin ? beat * 0.75 : beat / 2, red = fin ? 2 + Math.floor(rnd() * 3) : -1;
    keys.forEach((k, j) => {
      const n = { t: at + j * step, lane: red === j ? OPP[k] : k, need: k, red: red === j, fin, c, s: 0 };
      c.notes.push(n); e.notes.push(n);
    });
    c.t0 = c.notes[0].t; c.t1 = c.notes.at(-1).t; e.clusters.push(c); cTot++;
    at = c.t1 + beat * GAP;
    if (!fin && counterAt.has(cIdx)) { // bao đánh trả sau cụm: né (ngắn) hoặc đỡ (dài)
      const blk = blockAt.has(cIdx), n = { t: at - beat * 0.6, lane: 'space', need: 'space', dodge: !blk, block: blk, len: blk ? beat * 1.5 : 0, s: 0, counter: !!counters };
      e.notes.push(n); if (blk) at += beat * 1.5;
      if (n.counter) counterTot++;
    }
    cIdx++;
    return c;
  }
  const end = (ok, why, r = 1, pass = q.pass || 0.75, bonus = 0) => { if (!e.res) e.res = { ok, stars: ok ? Math.min(3, starsOf(r, pass) + bonus) : 0, why }; };
  function judgeNote(n, j) {
    n.s = j > 0 ? 1 : -1; n.j = j; n.hitAt = e.t;
    if (j > 0) {
      hits++; if (j === 2) perfect++; else good++;
      e.combo++; e.maxCombo = Math.max(e.maxCombo, e.combo);
      e.score += (j === 2 ? 300 : 120) * (1 + Math.min(5, Math.floor(e.combo / 10)) * 0.1);
      say(JT[j], JC[j]); o.sfx?.('punch', { j, combo: e.combo, k: MOVE[n.need] });
      fx('move', { k: MOVE[n.need], variant: variantOf(n, j, e.level), result: j === 2 ? 'perfect' : 'good', combo: e.combo, level: e.level });
      if (n.c) { n.c.ok++; if (j === 2) n.c.perf = (n.c.perf || 0) + 1; }
    } else {
      e.combo = 0; say('Trượt', JC[0]); if (n.c) n.c.miss++;
      fx('move', { k: MOVE[n.need], result: 'none' }); // không bấm: pha lấy đà tự thu về (huỷ clip)
    }
    if (n.c && n.c.ok + n.c.miss === n.c.notes.length) closeCluster(n.c);
  }
  function closeCluster(c) {
    c.closed = true;
    const full = c.ok === c.notes.length, dry = c.ok * 2 <= c.notes.length;
    if (full) {
      cOk++; e.score += 100 * c.notes.length; dryRun = 0;
      say(c.fin ? 'K.O.!' : `COMBO ${c.name}!`, '#fde047'); fx(c.fin ? 'ko' : 'combo', c.name);
      // Đòn kết: SIÊU CÚ ĐẤM khi Finisher Perfect cả cụm hoặc Boss (≤ 15 % máu); còn lại Thượng cú bật nhảy.
      if (c.fin) { e.koKind = c.perf === c.notes.length || mode === 'boss' ? 'super' : 'jump'; e.koAt = e.t; fx('move', { k: e.koKind, result: 'ko', boss: mode === 'boss' }); }
      e.bag = { k: c.fin ? 'ko' : c.notes.length >= 4 ? 'big' : MOVE[c.notes.at(-1).need], at: e.t, n: c.notes.length };
      if (mode === 'boss') { hp = Math.max(0, hp - (c.fin ? 60 : c.notes.length * 4)); if (c.fin) hp = 0; }
      if (c.fin) { e.ko = true; e.score += 1000; }
      if (++streak % 4 === 0 && e.level < 5) { e.level++; bpmBonus += 4; fx('level', e.level); say(`LÊN CẤP ${e.level}!`, '#a5f3fc'); if (e.level >= 3) fx('move', { k: 'double', result: 'ok', level: e.level }); } // Móc đôi: đầu mỗi cấp mới từ 3
    } else {
      streak = 0;
      if (e.level > 1) { e.level--; bpmBonus = Math.max(0, bpmBonus - 4); fx('level', e.level); }
      if (dry) { dryRun++; if (dryRun === 2) o.warn?.('stun'); if (dryRun >= 3) { o.ev?.('stun'); fx('stun'); end(false, 'Choáng! 3 cụm trượt liền'); } } else dryRun = 0;
    }
    e.hp = HP ? hp / HP : null;
  }
  e.down = (k) => {
    if (e.res) return;
    if (k === 'space') {
      const n = e.notes.find((x) => !x.s && x.need === 'space' && Math.abs(x.t - e.t) <= WIN);
      e.drive.move = { k: n?.block ? 'block' : 'dodge', at: e.t };
      if (!n) return;
      const j = J(e.t - n.t);
      if (n.dodge) { n.s = 1; if (n.counter) counterOk++; e.combo++; e.score += 200; say('Né!', JC[2]); o.sfx?.('hit'); fx('dodge'); fx('move', { k: 'dodge', result: 'ok' }); }
      else { holding = { n, j }; say('Đỡ!', '#c4b5fd'); fx('move', { k: 'block', result: 'hold', hold: n.len * 1000 }); }
      return;
    }
    if (!MOVE[k]) return;
    pAt = e.t; side = k === 'left' ? 1 : k === 'right' ? -1 : -side;
    e.drive.move = { k: MOVE[k], at: e.t };
    if (e.t < e.stagger) return; // đang lảo đảo 0,5 s: đấm hụt
    let best = null;
    for (const n of e.notes) { if (n.s || n.need !== k) continue; const d = Math.abs(n.t - e.t); if (d <= WIN && (!best || d < Math.abs(best.t - e.t))) best = n; }
    if (!best) { o.sfx?.('whoosh'); fx('move', { k: MOVE[k], variant: 'A', result: 'miss' }); return; } // hụt: vung quá đà, tiếng "vút", bao không động
    e.bag = e.bag && e.t - e.bag.at < 0.25 ? e.bag : { k: MOVE[k], at: e.t, n: 1 };
    judgeNote(best, J(e.t - best.t));
  };
  e.up = (k) => {
    if (k !== 'space' || !holding) return;
    const { n } = holding; holding = null;
    if (e.t >= n.t + n.len - 0.15) { n.s = 1; if (n.counter) counterOk++; e.combo++; e.score += 250; say('Đỡ chắc!', JC[2]); o.sfx?.('hit'); fx('block'); fx('move', { k: 'block', result: 'ok' }); }
    else { n.s = -1; hurt('Buông sớm!'); }
  };
  function hurt(why) { e.combo = 0; e.stagger = e.t + 0.5; e.drive.move = { k: 'stagger', at: e.t }; e.bag = { k: 'back', at: e.t, n: 1 }; say(why, JC[0]); o.sfx?.('miss'); fx('stagger'); fx('move', { k: 'stagger', result: 'hit' }); }
  e.step = (dt) => {
    if (e.res) return;
    e.t += dt;
    // Dựng trước nốt cho đủ tầm nhìn.
    while (!done && at < e.t + FALL + 1.5) {
      if (mode === 'boss') { // Finisher khi boss còn ≤ 15 % máu; hỏng thì đánh tiếp rồi có Finisher mới
        if (finC && !finC.closed) break;
        if (finC && !e.ko) finC = null;
        if (e.ko) break;
        if (!finC && hp / HP <= 0.15) finC = addCluster(true); else addCluster();
      }
      else if (cIdx < want) addCluster();
      else if (!finAdded) { finAdded = true; addCluster(true); }
      else { done = true; }
    }
    for (const n of e.notes) {
      if (n.s) continue;
      if (n.need === 'space') {
        if (holding?.n === n) { if (e.t >= n.t + n.len) { holding = null; n.s = 1; if (n.counter) counterOk++; e.combo++; e.score += 250; say('Đỡ chắc!', JC[2]); o.sfx?.('hit'); fx('block'); } continue; }
        if (e.t > n.t + WIN) { n.s = -1; hurt(n.block ? 'Không đỡ: trúng đòn!' : 'Trúng bao! 💥'); }
        continue;
      }
      if (e.t > n.t + WIN) judgeNote(n, 0);
    }
    const u = Math.max(0, 1 - (e.t - pAt) / 0.22); e.drive.punch = side * Math.sin(u * Math.PI);
    // Nốt sắp tới trong cửa sổ lấy đà: hoạt ảnh (dev 2) bắt đầu lấy đà từ e.drive.cue để bấm đúng là đúng khung va chạm.
    const sc = 120 / bpmNow(e.t); let cue = null;
    for (const n of e.notes) { if (n.s || n.need === 'space') continue; const w = WINDUP[MOVE[n.need]] * sc; if (n.t - e.t <= w + 0.02 && n.t - e.t > -WIN) { cue = n; break; } if (n.t - e.t > 0.5) break; }
    e.drive.cue = cue ? { k: MOVE[cue.need], hitAt: cue.t, windup: WINDUP[MOVE[cue.need]] * sc, variant: variantOf(cue, 0, e.level), id: cue } : null;
    total = e.notes.filter((n) => n.need !== 'space' && n.s).length;
    if (o.ghost) e.ghost = Math.round(o.ghost.score * Math.min(1, e.t / Math.max(1, o.ghost.dur)));
    if (e.res) return;
    const r = total ? hits / total : 0, pct = Math.round(r * 100);
    if (mode === 'boss') {
      if (hp <= 0 && (!e.koAt || e.t > e.koAt + 1.6)) return end(true, `Hạ boss! ${pct} % nốt Tốt / Hoàn hảo`, Math.max(r, 0.9), 0.5);
      if (e.t >= (q.sec || 90)) { const ok = hp / HP <= 0.3; return end(ok, `Hết giờ · boss còn ${Math.round((hp / HP) * 100)} % máu`, r, 0.5); }
      return;
    }
    const last = e.notes.at(-1);
    if (done && last && e.notes.every((n) => n.s) && e.t > last.t + (last.len || 0) + (e.ko ? 1.6 : 0.6)) { // K.O.: chờ đòn kết diễn xong (~1,4 s)
      const need = q.pass || 0.75, cOkN = counters ? counterOk >= Math.ceil(counterTot * 0.75) : true;
      const beatGhost = mode === 'ghost' && o.ghost && e.score > o.ghost.score;
      end(r >= need && cOkN, `${pct} % nốt Tốt / Hoàn hảo${counters ? ` · né / đỡ ${counterOk}/${counterTot}` : ''}${e.ko ? ' · K.O.!' : ''}${beatGhost ? ' · thắng bóng ma 👻' : ''}`, r, need, beatGhost ? 1 : 0);
    }
  };
  e.stats = () => ({ perfect, good, miss: total - hits, ratio: total ? hits / total : 0, clusters: cOk, of: cTot, counter: counterOk, counterTot, maxCombo: e.maxCombo });
  // Làn nốt (canvas w × h): 5 làn, vạch cam ở đáy; cụm viền vàng nét đứt + tên; Finisher viền đỏ; né = viên tím "NÉ", đỡ = thanh tím dài "ĐỠ".
  e.lane = (g, w, h) => {
    clear(g, w, h); const lw = w / 5, Y = h - 22, sp = Y / FALL, yOf = (t) => Y - (t - e.t) * sp;
    g.fillStyle = 'rgba(15,23,42,.88)'; g.fillRect(0, 0, w, h);
    for (let i = 1; i < 5; i++) { g.fillStyle = '#334155'; g.fillRect(i * lw, 0, 1, h); }
    g.fillStyle = '#f97316'; g.fillRect(0, Y - 1, w, 3);
    const ARR = { left: '←', up: '↑', right: '→', down: '↓' };
    for (const c of e.clusters) {
      if (c.closed && e.t - c.t1 > 0.3) continue;
      const yTop = yOf(c.t1) - 15, yBot = yOf(c.t0) + 15; if (yBot < 0 || yTop > h) continue;
      g.save(); g.setLineDash([5, 4]); g.strokeStyle = c.fin ? '#ef4444' : '#facc15'; g.lineWidth = 2; g.strokeRect(3, Math.max(1, yTop), w - 6, Math.min(h - 2, yBot) - Math.max(1, yTop)); g.restore();
      text(g, c.fin ? 'FINISHER!' : `COMBO ${c.name}`, 8, Math.max(9, yTop - 8), 11, c.fin ? '#fca5a5' : '#fde047', 'left', 900);
    }
    for (const n of e.notes) {
      if (n.s > 0 && !n.block && !(n.hitAt != null && e.t - n.hitAt < 0.35)) continue; // nốt trúng: xanh lá mờ dần 0,35 s
      const y = n.s > 0 && !n.block ? Y : yOf(n.t); if (y < -20 || y > h + 20) continue;
      const i = LANES.indexOf(n.lane), cx = i * lw + lw / 2;
      if (n.need === 'space') {
        const y2 = n.block ? yOf(n.t + n.len) : y; g.fillStyle = n.s < 0 ? '#4c1d95' : '#8b5cf6';
        rr(g, cx - 20, y2 - 12, 40, y - y2 + 24, 10); g.fill(); text(g, n.block ? 'ĐỠ' : 'NÉ', cx, y, 11, '#fff', 'center', 900); continue;
      }
      const fade = n.s > 0 ? 1 - (e.t - n.hitAt) / 0.35 : 1; g.globalAlpha = Math.max(0, fade);
      g.fillStyle = n.s > 0 ? '#22c55e' : n.s < 0 ? '#7f1d1d' : n.red ? '#dc2626' : '#3b82f6';
      rr(g, cx - 20 * (n.s > 0 ? 1 + 0.15 * (1 - fade) : 1), y - 13, 40 * (n.s > 0 ? 1 + 0.15 * (1 - fade) : 1), 26, 13); g.fill(); g.globalAlpha = 1;
      if (n.fin || n.red) { g.strokeStyle = n.red ? '#fff' : '#ef4444'; g.lineWidth = 2; g.stroke(); }
      text(g, ARR[n.lane], cx, y + 1, 16, '#0f172a', 'center', 900);
    }
    if (e.t < e.stagger) text(g, 'LẢO ĐẢO…', w / 2, h / 2, 16, '#fca5a5', 'center', 900);
  };
  e.stat = () => ({ big: Math.round(e.score).toLocaleString('en-US'), label: 'ĐIỂM', sub: `${q.name} · ${e.bpm()} BPM · cấp ${e.level}` });
  e.beat = () => { const b = 60 / bpmNow(e.t); return { u: (e.t / b) % 1 }; };
  e.cue = () => ({ notes: e.notes.filter((x) => !x.s), stagger: e.stagger });
  e.howto = { goal: `Nốt rơi từ trên xuống. Bấm đúng phím khi nốt chạm VẠCH CAM. Nốt tím: Space để né (giữ nếu nốt dài). Cần ${Math.round((q.pass || 0.75) * 100)} % nốt trúng.`, keys: [['left', 'JAB', '', '←'], ['up', 'CROSS', '', '↑'], ['right', 'HOOK', '', '→'], ['down', 'UPPER', '', '↓'], ['space', 'NÉ / ĐỠ', '', '␣']], demo: 'notes' };
  e.goal = () => { const tt = e.notes.filter((n) => n.need !== 'space' && n.s).length; return { text: mode === 'boss' ? `Boss còn ${Math.round((e.hp ?? 1) * 100)} % máu · còn ${Math.max(0, Math.ceil((q.sec || 90) - e.t))} s` : `Trúng ${tt ? Math.round((hits / tt) * 100) : 0} % (cần ${Math.round((q.pass || 0.75) * 100)} %) · cấp ${e.level}`, p: mode === 'boss' ? 1 - (e.hp ?? 1) : Math.min(1, cIdx / Math.max(1, want + 1)) }; };
  e.hint = [['←', 'Jab'], ['↑', 'Cross'], ['→', 'Hook'], ['↓', 'Upper'], ['Space', 'Né / Đỡ']];
  e.keys = ['left', 'up', 'right', 'down', 'space'];
  return e;
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, Math.min(r, h / 2)) : g.rect(x, y, w, h); }
