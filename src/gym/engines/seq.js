// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ máy S "dãy phím + nhịp" kiểu Audition: bơi (thiết kế gym: 4 kiểu bơi, 8 dạng, quay đầu đạp tường, Finish Move).
// Dùng lại được cho boxing sau này: ô = dãy phím (KEYS) + Space đúng phách chốt; chỉ cần đổi bảng STYLE / cách index.js diễn.
// Mỗi ÔNHỊP: phách 0 hiện dãy mũi tên ← ↑ → ↓, gõ đúng thứ tự rồi Space ĐÚNG PHÁCH CHỐT (phách `bar`), nghỉ `rest` phách.
// Chấm: lệch ≤ ¼ phách = HOÀN HẢO, ≤ ½ phách = TỐT, còn lại MISS. Combo = chuỗi Hoàn hảo liền nhau (đạp tường Hoàn hảo).
// BẤM SAI ĐƯỢC BẤM LẠI: sai phím (kể cả bấm theo hình ở ô đỏ) thì nút rung đỏ 0,2 s, cả dãy về xanh, gõ lại từ đầu trong thời gian ô, không tính miss
// Space khi chưa xong dãy: bỏ qua. MISS chỉ 3 kiểu (index.js diễn): 'cramp' chuột rút (qua vạch mà chưa xong dãy), 'kick' hụt chân (Space lệch > ½ phách),
// 'tread' đứng nước (xong dãy mà không Space). Áp dụng cả ô quay đầu và Finish.
// Fail: `missMax` MISS (mặc định 4) hoặc 2 chuột rút. Sao: 0 miss ★★★, 1 ★★, 2+ ★ (nước rút: theo thời gian); Finish Perfect / thắng bóng ma +1 (tối đa ★★★).
// Ô QUAY ĐẦU (còn ≤ 2,5 m tới vách, hoặc hết đoạn ở dạng hỗn hợp): 4 phách, dãy riêng của kiểu quay; MISS ô này không tính vào fail, chỉ mất thưởng.
// FINISH (sau nhịp cuối): ô 6 phách, CHỈ 2 PHÍM — phím 1 thường, phím 2 ĐỎ bấm NGƯỢC chiều; miss không trừ gì.
// BỘ PHÍM ("khó hơn"): mỗi nhịp bốc một bộ trong kho 100 bộ tĩnh src/gym/swimKeys.js theo MỨC 1–5 (mức ≈ 1 + 4 × tiến độ lượt ± 0,5
// nấc thân hình cộng thêm tới +0,5): đầu lượt 0–1 ô ĐỎ, giữa 1–2, cuối 2–3 (trần 3). Ô ĐỎ ở nhịp thường cũng bấm NGƯỢC; dãy có ≥ 2 ô đỏ thêm 1 phách (trừ Nước rút: giữ giờ ★★★).
// Ếch ưu tiên bộ cặp (p), Bướm bộ cụm 3 (t); không lặp đúng bộ vừa ra.
// Thời gian: e.t cộng dồn; lưới phách gốc g0. Có nhạc (o.clock() → giây theo phách 0 của bài) thì g0 = e.t − clock mỗi khung nên chấm đúng nhạc thật.
// Bơi dọc làn tính ở đây (e.x, e.dir trong o.lane {x0, x1, x}); index.js chỉ vẽ. 0 relay, 0 Convex.
// Dạng Boss chung nhảy Audition (gym, st/bossDance.js): q.noLane = đứng tại chỗ (không làn, không ô quay đầu, e.drive null để lõi không đổi dáng)
// q.noFail = không thua giữa chừng (MISS chỉ mất nhịp đó, lượt luôn chạy hết tới FINISH).
import { clamp, JC, mmss, clear, text } from './kit.js';
import { SWIM_KEYS } from '../swimKeys.js';

export const KEYS = ['left', 'up', 'right', 'down'];
const ARROW = { left: '←', up: '↑', right: '→', down: '↓' }, OPP = { left: 'right', right: 'left', up: 'down', down: 'up' };
export const PERF = 0.25, GOOD = 0.5, CRAMP_MAX = 2, TURN_AT = 2.5, V0 = 0.8;
// Kiểu bơi: dãy (len = khoảng độ dài lọc kho, gen = mẫu ưu tiên trong kho: pair → bộ cặp, triple → bộ cụm 3), ô / nghỉ, hệ số lướt, kiểu quay đầu mặc định, icon.
// Kiểu khác nhau ở BPM / độ dài ô / mẫu / ngửa gõ phải sang trái. Dãy 8–9 phím được thêm 1 phách cho ô.
export const STYLE = {
  free: { len: [6, 9], bar: 8, rest: 2, v: 1, turn: 'flip', icon: '🏊', name: 'Tự do' },
  frog: { len: [6, 9], bar: 8, rest: 3, v: 0.8, turn: 'touch', icon: '🐸', name: 'Ếch', gen: 'pair' },
  back: { len: [6, 9], bar: 8, rest: 2, v: 0.95, turn: 'flip', icon: '🙃', name: 'Ngửa', rev: 1 },
  fly: { len: [6, 9], bar: 6, rest: 1, v: 1.2, turn: 'touch', icon: '🦋', name: 'Bướm', gen: 'triple' },
};
export const TURN_SEQ = { flip: ['down', 'down', 'up'], touch: ['left', 'right'], dolphin: ['up', 'up', 'up'], deep: ['down', 'down', 'down'] };
const TURN_NAME = { flip: 'Lộn nhào', touch: 'Chạm tay', dolphin: 'Lướt cá heo', deep: 'Lặn sâu' };
export const TURN_DUR = 1.3, COUGH_DUR = 1.5, MISS_BEATS = 4;
// Kho bộ phím: "<mức><p|t|><lurd, HOA = đỏ>" → { lv, kind, seq, reds }.
const KC = { l: 'left', u: 'up', r: 'right', d: 'down' };
export const BANK = SWIM_KEYS.split(',').map((w) => { const lv = +w[0], kind = /[pt]/.test(w[1]) ? w[1] : '', ks = w.slice(kind ? 2 : 1); return { lv, kind, seq: [...ks].map((c) => KC[c.toLowerCase()]), reds: [...ks].flatMap((c, i) => (c >= 'A' && c <= 'Z' ? [i] : [])) }; });
export const levelAt = (p, hard = 1, r = 0.5) => Math.max(1, Math.min(5, Math.round(1 + 4 * p + (r - 0.5) + Math.min(0.5, (hard - 1) * 2.5)))); // p = tiến độ lượt 0..1

export function make(q, o, rnd = Math.random) {
  const hard = o.hard || 1, N = q.n || 16, missMax = q.missMax || 4, legs = q.legs || [{ style: q.style || 'free', bpm: q.bpm || 124 }];
  const lane = o.lane || { x0: 0.9, x1: 23.1, x: 0.9 }, L = lane.x1 - lane.x0;
  const drive = { speed: 0.6 };
  const e = { t: 0, res: null, v: 0, x: lane.x, dir: lane.x - lane.x0 < lane.x1 - lane.x ? 1 : -1, drive: q.noLane ? null : drive, anim: null, cell: null, leg: 0,
    done: 0, perfect: 0, good: 0, misses: 0, cramps: 0, combo: 0, best: 0, wallPerf: 0, fin: null, dist: 0, trace: [0], legs, q };
  const say = (s, c) => o.say?.(s, c);
  let g0 = 0, B = 60 / legs[0].bpm, legDone = 0, burst = 0, push = 0, next = 0, startT = null, synced = false, holdAt = -1, warned = false;
  const st = () => STYLE[legs[e.leg % legs.length].style] || STYLE.free;
  e.style = () => legs[e.leg % legs.length].style;
  const snap = (t) => g0 + Math.ceil((t - g0) / B - 1e-6) * B;
  const wallDist = () => (e.dir > 0 ? lane.x1 - e.x : e.x - lane.x0);
  const BAR = () => q.sbar || st().bar, REST = () => q.srest || st().rest, cellDur = () => (BAR() + REST()) * B;
  const pick = () => KEYS[Math.floor(rnd() * 4)];
  let lastSet = null;
  // Bốc một bộ trong kho theo mức của nhịp (tiến độ e.done / N), đúng độ dài dạng (q.len / kiểu), ưu tiên mẫu của kiểu bơi (Ếch cặp, Bướm cụm 3).
  function pickSet() {
    const s0 = st(), [lo, hi] = q.len || s0.len, lv = levelAt(e.done / Math.max(1, N - 1), hard, rnd()), want = s0.gen === 'pair' ? 'p' : s0.gen === 'triple' ? 't' : '';
    let list = BANK.filter((b) => b.lv === lv && b.seq.length >= lo && b.seq.length <= hi && b !== lastSet);
    if (!list.length) list = BANK.filter((b) => b.lv === lv && b !== lastSet);
    const pref = list.filter((b) => b.kind === want);
    const pool = pref.length && rnd() < 0.7 ? pref : list, set = pool[Math.floor(rnd() * pool.length)] || BANK[0];
    lastSet = set; return set;
  }
  const legEnd = () => legs.length > 1 && legDone >= (legs[e.leg % legs.length].n || 4);
  // Ô kế là gì: quyết lúc mở ô (vị trí lúc đó), robot báo trước 1 phách (peek).
  const kindAt = (at) => (e.done >= N ? (q.finish === false ? null : 'finish') : legEnd() || (!q.noLane && legs.length === 1 && wallDist() - e.v * Math.max(0, at - e.t) <= TURN_AT) ? 'turn' : 'swim');
  function schedule(at) { next = at; e.cell = null; e.pending = true; e.called = false; }
  function open() {
    const kind = kindAt(e.t), s0 = st();
    if (!kind) return end();
    if (kind === 'finish') say('FINISH!', '#facc15');
    if (kind === 'swim') { const b = pickSet(), seq = b.seq.slice(); e.cell = { kind, seq, reds: b.reds.slice(), lv: b.lv, bar: BAR() + (seq.length >= 8 ? 1 : 0) + (b.reds.length >= 2 && !q.sprint ? 1 : 0), rest: REST() }; } // dãy dài / ≥ 2 ô đỏ (trừ nước rút tính giờ): thêm 1 phách
    else if (kind === 'turn') { e.turnsSeen = (e.turnsSeen || 0) + 1; const tk = legEnd() ? (q.joinTurn || STYLE[legs[(e.leg + 1) % legs.length].style].turn) : q.turn || s0.turn; e.cell = { kind, tk, seq: TURN_SEQ[tk].slice(), reds: [], bar: 4, rest: 1 }; }
    else { const seq = [pick(), pick()]; e.cell = { kind, seq, reds: [1], bar: 6, rest: 0 }; } // Finish 2 phím: thường + ĐỎ (ngược)
    Object.assign(e.cell, { at: next, target: next + e.cell.bar * B, pos: 0 });
    e.pending = null; holdAt = -1;
    if (startT == null) startT = e.t;
  }
  const isRed = (c, i) => !!c.reds?.includes(i);
  const want = (c, i) => (isRed(c, i) ? OPP[c.seq[i]] : c.seq[i]);
  function end(fail) {
    if (e.res) return;
    const time = e.t - (startT ?? 0);
    if (fail) { e.res = { ok: false, stars: 0, why: fail }; return; }
    const sw = e.swimTime ?? time; e.swimTime = sw; // nước rút: chấm thời gian tới hết nhịp cuối (không tính ô Finish)
    let stars = q.sprint ? (sw <= 47 ? 3 : sw <= 54 ? 2 : 1) /* ô 6 phách, dãy 6–9 (31/10) */ : e.misses === 0 ? 3 : e.misses === 1 ? 2 : 1;
    if (e.fin === 'perfect') stars++;
    e.ghostWin = !!(o.ghost && time < o.ghost.time); if (e.ghostWin) stars++;
    e.score = Math.round((100 * e.done + 50 * e.perfect + 150 * e.wallPerf) * (e.fin === 'perfect' ? 2 : e.fin === 'good' ? 1.5 : 1));
    e.time = time; e.maxScore = (150 * N + 150 * (e.turnsSeen || 0)) * (q.finish === false ? 1 : 2); e.ratio = e.score / e.maxScore;
    e.res = { ok: true, stars: Math.min(3, stars), why: `Điểm ${e.score} · Hoàn hảo ${e.perfect} · Tốt ${e.good} · Miss ${e.misses} · ${mmss(time)}${o.ghost ? (e.ghostWin ? ' · thắng bóng ma 👻' : ' · thua bóng ma') : ''}` };
  }
  const anim = (kind, sub, dur, extra) => { e.anim = { kind, sub, at: e.t, dur, ...extra }; };
  function miss(kind, msg) {
    const c = e.cell; e.cell = null; e.combo = 0;
    o.judge?.('miss', 0);
    if (c.kind === 'turn') { say(`${msg} · sặc nước`, JC[0]); o.sfx?.('miss'); return doTurn(c, 'miss'); }
    if (c.kind === 'finish') { say('Finish trượt · về đích', JC[0]); o.sfx?.('miss'); return end(); }
    e.misses++; if (kind === 'cramp') e.cramps++; burst = 0;
    anim('miss', kind, MISS_BEATS * B); say(msg, JC[0]); o.sfx?.('miss');
    if (!q.noFail && e.cramps >= CRAMP_MAX) { o.ev?.('swimcramp'); return end(`Chuột rút ${e.cramps} lần: bám phao nghỉ`); }
    if (!q.noFail && e.misses >= missMax) { o.ev?.('sink'); return end(`Hụt ${e.misses} nhịp: bám phao nghỉ`); }
    if (!q.noFail && !warned && (e.misses === missMax - 1 || e.cramps === CRAMP_MAX - 1)) { warned = true; o.warn?.('swim'); }
    if (q.noFail) { e.done++; if (e.done >= N) e.swimTime = e.t - startT; } // không thua giữa chừng: nhịp MISS vẫn tính là đã qua, lượt luôn đủ N nhịp rồi FINISH
    legDone++; schedule(snap(e.t + MISS_BEATS * B));
  }
  function doTurn(c, r) {
    const join = legEnd(), dur = r === 'miss' ? TURN_DUR + COUGH_DUR : TURN_DUR;
    anim('turn', c.tk, dur, { r, glide: c.tk === 'touch' && e.style() === 'fly' });
    push = r === 'perfect' ? 3 + 1.5 : r === 'good' ? 1.5 : 0.4; // m đạp tường lướt thêm (Hoàn hảo +3 m dưới nước)
    if (r === 'perfect') { e.wallPerf++; e.combo++; e.best = Math.max(e.best, e.combo); say(`Đạp tường Hoàn hảo!${e.combo > 1 ? ` COMBO x${e.combo}` : ''}`, JC[2]); o.judge?.('wall', e.combo); o.sfx?.('hit'); }
    else if (r === 'good') { say(`${TURN_NAME[c.tk]} · Tốt`, JC[1]); o.judge?.('good', e.combo); o.sfx?.('hit'); }
    e.turning = { join, flipAt: e.t + dur * 0.45 }; if (join) legDone = 0; // đoạn kế bắt đầu đếm lại
    schedule(snap(e.t + dur * 0.6 + (join ? 2 * B : 0))); // ô kế mở lúc đang đạp tường lướt ra (sau khi đổi hướng)
  }
  function hit(c, err) {
    const perf = Math.abs(err) <= PERF; e.cell = null;
    if (c.kind === 'turn') return doTurn(c, perf ? 'perfect' : 'good');
    if (c.kind === 'finish') { e.fin = perf ? 'perfect' : 'good'; anim('finish', e.fin, 1.4); say(perf ? 'PERFECT FINISH!' : 'FINISH · Tốt!', JC[perf ? 2 : 1]); o.judge?.(perf ? 'finp' : 'fing', e.combo); o.sfx?.('finish'); e.finEnd = e.t + 1.4; return; }
    e.done++; legDone++; burst = 1; drive.speed = 2.1; if (e.done >= N) e.swimTime = e.t - startT;
    if (perf) { e.perfect++; e.combo++; e.best = Math.max(e.best, e.combo); } else { e.good++; e.combo = 0; }
    say(perf ? (e.combo > 1 ? `HOÀN HẢO · COMBO x${e.combo}` : 'HOÀN HẢO!') : 'TỐT!', JC[perf ? 2 : 1]); o.judge?.(perf ? 'perfect' : 'good', e.combo); o.sfx?.('hit');
    schedule(snap(e.t + (c.rest - err) * B));
  }
  e.down = (k) => {
    const c = e.cell; if (e.res || !c) return;
    if (k === 'space') {
      if (c.pos < c.seq.length) return; // chưa xong dãy: bỏ qua
      if (c.kind === 'turn' && c.tk === 'deep') { if (holdAt < 0) holdAt = e.t; return; } // lặn sâu: giữ Space 1 phách, chấm lúc NHẢ
      const err = (e.t - c.target) / B;
      return Math.abs(err) > GOOD ? miss('kick', err < 0 ? 'Sớm nhịp: hụt chân!' : 'Trễ nhịp: hụt chân!') : hit(c, err);
    }
    if (!KEYS.includes(k) || c.pos >= c.seq.length) return;
    if (k !== want(c, c.pos)) { c.wrong = { i: c.pos, at: e.t }; c.pos = 0; c.redAt = {}; say(isRed(c, c.wrong.i) ? 'Ô đỏ bấm NGƯỢC! Gõ lại' : 'Sai phím · gõ lại', '#f87171'); o.sfx?.('tick'); return; } // về xanh, gõ lại từ đầu
    if (isRed(c, c.pos)) (c.redAt ||= {})[c.pos] = e.t; // ô đỏ bấm đúng: lật thành mũi tên thật (0,15 s)
    c.pos++;
  };
  e.up = (k) => {
    const c = e.cell; if (k !== 'space' || !c || holdAt < 0) return;
    const held = (e.t - holdAt) / B, err = (e.t - c.target) / B; holdAt = -1;
    if (held < 0.75 || Math.abs(err) > GOOD) return miss('kick', held < 0.75 ? 'Giữ Space chưa đủ 1 phách' : 'Nhả lệch nhịp: hụt chân!');
    hit(c, err);
  };
  function setLeg(i) { e.leg = i; legDone = 0; B = 60 / legs[i % legs.length].bpm; synced = false; o.music?.(legs[i % legs.length].bpm); g0 = e.t; }
  e.bpm = () => Math.round(60 / B);
  e.liveScore = () => 100 * e.done + 50 * e.perfect + 150 * e.wallPerf;
  e.elapsed = () => (startT == null ? 0 : e.t - startT); // giây từ ô đầu (bóng ma)
  setLeg(0); schedule(snap(e.t + 2 * B));
  e.step = (dt) => {
    e.t += dt;
    const c0 = o.clock?.(); if (c0 != null) { if (!synced) { synced = true; if (!e.cell) next = (g0 = e.t - c0) + Math.ceil((next - g0) / B - 1e-6) * B; } g0 = e.t - c0; }
    if (e.anim && e.t - e.anim.at > e.anim.dur) e.anim = null;
    if (e.turning && e.t >= e.turning.flipAt) { e.dir = -e.dir; if (e.turning.join) setLeg(e.leg + 1), next = snap(e.t + 2 * B); e.turning = null; }
    burst = Math.max(0, burst - dt * 0.7);
    // Lướt: nền × kiểu × (nhịp đúng lướt thêm); dạng hỗn hợp chỉnh để mỗi đoạn vừa một chiều hồ; dừng khi miss / đang quay; sát vách thì chờ ô quay đầu.
    const s0 = st(), legV = legs.length > 1 ? Math.max(0.5, (wallDist() - 0.4) / Math.max(1, ((legs[e.leg % legs.length].n || 4) - legDone + 0.5) * cellDur())) : V0 * (q.v || 1) * s0.v;
    const stop = (e.anim && e.anim.kind !== 'finish' && !(e.anim.kind === 'turn' && e.t - e.anim.at > e.anim.dur * 0.45)) || e.res;
    const wantV = stop ? 0 : legV * (1 + 0.9 * burst) + push;
    push = Math.max(0, push - dt * 2.2);
    e.v += (wantV - e.v) * Math.min(1, dt * 4);
    if (!q.noLane && !(e.anim?.kind === 'turn' && e.t - e.anim.at < e.anim.dur * 0.45)) { const step = Math.min(e.v * dt, Math.max(0, wallDist() - 0.3)); e.x += e.dir * step; e.dist += step; }
    if (Math.floor(e.t - (startT ?? e.t)) >= e.trace.length && startT != null) e.trace.push(Math.round(e.dist * 10) / 10); // 1 mẫu / giây cho bóng ma
    drive.speed += ((stop ? 0.25 : 0.9 + 1.2 * burst) * (s0 === STYLE.frog ? 0.8 : 1) - drive.speed) * Math.min(1, dt * 5);
    if (e.res) return;
    if (e.finEnd && e.t >= e.finEnd) return end();
    if (!e.cell && e.pending && !e.called && e.t >= next - B && !e.turning) { e.called = true; const k = kindAt(next); if (k === 'turn' || k === 'finish') o.coach?.(k === 'turn' ? 'wall' : 'finish'); e.peek = k; }
    if (!e.cell && e.pending && e.t >= next - 1e-6) open();
    const c = e.cell;
    if (c && e.t > c.target + GOOD * B && holdAt < 0) { if (c.pos >= c.seq.length) miss('tread', 'Quên Space: đứng nước!'); else miss('cramp', 'Hết nhịp: chuột rút!'); }
  };
  // ---- HUD ----
  e.drawL = (g, w, h) => {
    clear(g, w, h);
    if (legs.length > 1) legs.slice(0, 4).forEach((l, i) => { g.globalAlpha = i === e.leg % legs.length ? 1 : 0.35; text(g, STYLE[l.style].icon, w / 2 + (i - 1.5) * 16, 16, 14); g.globalAlpha = 1; });
    else text(g, st().icon, w / 2, 18, 22);
    text(g, `${e.done}/${N}`, w / 2, 48, 18, '#f8fafc', 'center', 800);
    for (let i = 0; i < missMax; i++) { g.fillStyle = i < e.misses ? '#ef4444' : '#334155'; g.beginPath(); g.arc(w / 2 + (i - (missMax - 1) / 2) * 12, 74, 4.5, 0, 7); g.fill(); }
    text(g, e.combo > 1 ? `COMBO x${e.combo}` : `${e.bpm()} BPM`, w / 2, 96, 10, e.combo > 1 ? '#facc15' : '#64748b');
  };
  e.drawM = (g, w, h) => {
    clear(g, w, h);
    const c = e.cell, bx = 12, bw = w - 24, by = h - 22;
    if (!c) { text(g, e.anim ? { kick: '💦 Hụt chân…', cramp: '😖 Chuột rút…', tread: '🙋 Đứng nước…', flip: '🔄 Lộn nhào', touch: '✋ Chạm tay quay', dolphin: '🐬 Lướt cá heo', deep: '🫧 Lặn sâu', perfect: '🏆 PERFECT FINISH!', good: '👋 Về đích' }[e.anim.sub] || '' : e.peek === 'turn' ? 'Sắp QUAY ĐẦU…' : e.peek === 'finish' ? 'FINISH!' : `${st().icon} ${st().name}…`, w / 2, 30, 17, e.anim?.kind === 'miss' ? '#f87171' : '#cbd5e1', 'center', 800); return; }
    const span = c.bar + 0.6, px = (u) => bx + (u / span) * bw, u = (e.t - c.at) / B;
    g.fillStyle = '#1e293b'; g.fillRect(bx, by, bw, 8);
    g.fillStyle = 'rgba(34,197,94,.55)'; g.fillRect(px(c.bar - GOOD), by - 3, px(c.bar + GOOD) - px(c.bar - GOOD), 14);
    g.fillStyle = 'rgba(250,204,21,.9)'; g.fillRect(px(c.bar - PERF), by - 3, px(c.bar + PERF) - px(c.bar - PERF), 14);
    for (let i = 0; i <= c.bar; i++) { g.fillStyle = u >= i ? '#e2e8f0' : '#475569'; g.fillRect(px(i) - 1, by - 2, 2, 12); }
    g.fillStyle = '#f8fafc'; g.beginPath(); g.arc(px(clamp(u, 0, span)), by + 4, 5, 0, 7); g.fill();
    const n = c.seq.length, box = Math.min(32, (w - 16) / (n + 1.8) - 3), gap = 3, tot = n * (box + gap) + box * 1.8, x0 = (w - tot) / 2, y = 16;
    const fade = q.fade && c.kind === 'swim' && u > q.fade, rev = st().rev && c.kind === 'swim';
    if (c.kind === 'swim' && c.reds?.length) text(g, 'ô đỏ bấm NGƯỢC', w / 2, 7, 10, '#fca5a5', 'center', 800);
    if (c.kind !== 'swim') text(g, c.kind === 'turn' ? `QUAY ĐẦU · ${TURN_NAME[c.tk]}${c.tk === 'deep' ? ' (giữ Space 1 phách)' : ''}` : 'FINISH! ô đỏ bấm NGƯỢC', w / 2, 7, 10, c.kind === 'turn' ? '#2dd4bf' : '#facc15', 'center', 800);
    c.seq.forEach((k, i) => {
      const done = i < c.pos, cur = i === c.pos, red = isRed(c, i), X = x0 + (rev ? n - 1 - i : i) * (box + gap);
      g.fillStyle = done ? '#16a34a' : red ? '#dc2626' : cur ? '#1e3a8a' : '#1e293b'; g.fillRect(X, y, box, box);
      g.strokeStyle = c.kind === 'turn' ? '#2dd4bf' : cur ? '#facc15' : '#475569'; g.lineWidth = cur || c.kind === 'turn' ? 2 : 1; g.strokeRect(X + 0.5, y + 0.5, box - 1, box - 1);
      if (done && red) { const p = clamp((e.t - (c.redAt?.[i] ?? e.t)) / 0.15); g.save(); g.translate(X + box / 2, y + box / 2 + 1); g.rotate(Math.PI * (1 - p)); text(g, ARROW[OPP[k]], 0, 0, box * 0.6, '#dcfce7', 'center', 800); g.restore(); }
      else if (done || !fade) text(g, ARROW[k], X + box / 2, y + box / 2 + 1, box * 0.6, done ? '#dcfce7' : '#f8fafc', 'center', 800);
    });
    const sx = x0 + n * (box + gap), ready = c.pos >= n;
    g.fillStyle = ready ? '#facc15' : '#1e293b'; g.fillRect(sx, y, box * 1.8, box);
    text(g, 'SPACE', sx + box * 0.9, y + box / 2 + 1, 9, ready ? '#111827' : '#64748b', 'center', 800);
  };
  e.stat = () => ({ big: `${e.done}/${N}`, sub: `${st().icon} ${st().name} · Hoàn hảo ${e.perfect} · Tốt ${e.good} · miss ${e.misses}/${missMax} · ${mmss(e.t - (startT ?? e.t))}` });
  e.cue = () => ({ cell: e.cell, beat: B, pending: e.pending, want: e.cell && (e.cell.seq.map((_, i) => want(e.cell, i))) });
  e.hint = [['← ↑ → ↓', st().rev ? 'gõ từ PHẢI sang trái' : 'bấm đúng dãy'], ['Space', 'chốt đúng vạch vàng']];
  return e;
}
