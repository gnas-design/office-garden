// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ máy Boxing v5 "MỘT HÀNG PHÍM" (thiết kế gym, đã duyệt mockup 40–42 ngày 01/11; thay luật v4; file giữ tên box4.js).
// Một vòng = MỘT dãy ô trên một hàng: ô đầu luôn là W A S D (bước tới bao) → H jab · J móc · K đá (0–2 ô ĐÈ dài 2 / 3 nhịp = đòn mạnh)
// + có thể có ô W A S D ở giữa (bao văng ngược đúng lúc ô đó sáng: bấm là né; chậm quá 1 nhịp thì bị bao đẩy lùi, ô đỏ, gõ lại) → SPACE luôn là ô cuối = đòn kết.
// Chấm mỗi ô: PERFECT nếu bấm trong 0,6 s từ lúc ô sáng, chậm hơn là GREAT (không MISS vì chậm). Sai phím: ô đỏ rung 0,2 s, gõ lại đúng ô đó (không mất dãy),
// mỗi lần sai trừ điểm + hệ số về ×1. Ô đè: đè cho xanh chạy hết ô rồi thả = đòn mạnh; thả sớm = ô đỏ (tính một lần sai), đè lại.
// Hệ số ×1 → ×2 (+0,1 mỗi PERFECT liên tiếp). Vòng ĐẠT khi sai ≤ 2. Lượt 10 vòng, đạt ≥ 7 / 10. Không còn "choáng", không pha di chuyển / né riêng.
// Độ dài dãy (kể cả ô bước và SPACE): vòng 1–3: 4 ô (1 đè) · vòng 4–7: 5–6 ô (1–2 đè, có né) · vòng 8–10: 7–8 ô (2 đè, có né). Boss: bao có máu, hết máu = K.O.
// Mạng (20.4): MỘT act mỗi vòng khi đánh xong dãy: `box:c:<ô giữa>` (bỏ ô bước đầu + SPACE cuối vì luôn có), chữ thường: h j k đòn thường, y u i đòn mạnh
// (đè) tương ứng, w a s d né; ≤ 6 ô giữa nên ≤ 12 ký tự đúng luật relay /^[a-z:]{1,12}$/ (relay không đổi). Dãy vòng sau luôn khác vòng trước.
// o.onb / o.teach / o.auto: không gửi act. o.teach (onboarding "Thử"): vòng ngắn H J K━━━ SPACE, không giờ (né không bị đẩy). o.auto (xem mẫu): A H J K━━ SPACE tự bấm.
// q.shared (Boss chung góc Yoga): máu chung ở máy chủ, bộ máy chỉ đếm e.dmg = số cú lượt này (ô đúng 1, ô đè 2, SPACE kết 3; ô sai 0), gửi một lần cuối lượt (src/gym/boss.js).
// Không DOM, không three: script kiểm Node chạy thẳng (scripts/check-gym-box4.mjs). Phần vẽ hàng ô ở st/box.js (DOM riêng của trạm).
// Chấm theo LÚC BẤM; hoạt ảnh (chậm, xếp hàng) và tiếng "bụp" / bao văng do trạm chạy lúc clip tới va chạm, không ảnh hưởng chấm.
import { MOVE, ACT_RE, encode, decode } from '../boxAct.js';
export { MOVE, ACT_RE, encode, decode };
export const LETTERS = ['w', 'a', 's', 'd', 'h', 'j', 'k'];
export const STEP = ['w', 'a', 's', 'd'], HIT = ['h', 'j', 'k'];
export const PERF_T = 0.6, HOLD_T = { 2: 0.5, 3: 0.9 }, REST = 1.4;
const DEMO = [['a'], ['h'], ['j'], ['k', 2], ['space']], TRY = [['h'], ['j'], ['k', 3], ['space']];

export function make(q, o) {
  const hard = o.hard || 1, teach = !!o.teach, auto = !!o.auto, net = !o.onb && !teach && !auto, mode = q.mode || 'basic';
  const say = (s, c) => o.say?.(s, c), sfx = (n, a) => o.sfx?.(n, a), fx = (v) => o.fx?.('move', v);
  const R = teach || auto ? 1 : q.rounds || 10, need = teach || auto ? 1 : q.need4 || Math.ceil(R * 0.7);
  let seed = 31 + (q.seed ?? 0) + (o.seed ?? 0); const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const pool = mode === 'basic' ? ['h', 'j', 'h', 'k'] : mode === 'hook' ? ['h', 'j', 'j', 'k'] : HIT;
  const HP = mode === 'boss' ? 100 * (o.bossMul || 1) : 0;
  const e = { t: 0, res: null, score: 0, combo: 0, maxCombo: 0, mult: 1, i: 0, done: 0, row: null, idx: 0, phase: 'play', hist: [], hp: HP ? 1 : null, ghost: null, ko: false, dmg: 0,
    holding: null, fill: 0, drive: { punch: 0 }, letters: LETTERS, autoKey: null, rounds: R, onbKind: teach ? 'try' : auto ? 'demo' : null, off: [0, 0], offAt: -9, offFrom: [0, 0] };
  let passed = 0, perfect = 0, great = 0, wrongs = 0, pStreak = 0, hp = HP, lastAct = '', autoAt = 0, restUntil = 0, endAt = 0;
  const bpm = () => (mode === 'speed' ? Math.min(124, 100 + 2.5 * e.i) : 100) * hard;
  const beat = () => 60 / bpm();
  e.bpm = () => Math.round(bpm());
  const cell = (k, beats = 0) => ({ k, hold: beats ? HOLD_T[beats] / hard : 0, beats, s: 0, err: -9, t0: 0, dodge: false, hurt: false });
  function genRow() {
    if (teach) return TRY.map(([k, b]) => cell(k, b));
    if (auto) return DEMO.map(([k, b]) => cell(k, b));
    const i = e.i, n = i < 3 ? 4 : i < 7 ? 5 + (rnd() < 0.5 ? 1 : 0) : 7 + (rnd() < 0.5 ? 1 : 0);
    const holds = i < 3 ? 1 : i < 7 ? 1 + (rnd() < 0.5 ? 1 : 0) : 2, dodges = i < 3 ? 0 : 1 + (mode === 'counter' && n >= 6 ? 1 : 0);
    for (let tries = 0; tries < 16; tries++) {
      const mid = Array.from({ length: n - 2 }, () => cell(pick(pool)));
      for (let d = 0, guard = 0; d < dodges && guard < 20; guard++) { const p = 1 + Math.floor(rnd() * (mid.length - 1)); if (!mid[p].dodge && !mid[p - 1].dodge) { mid[p] = cell(pick(STEP)); mid[p].dodge = true; d++; } }
      const hits = mid.filter((c) => !c.dodge);
      for (let h = 0; h < Math.min(holds, hits.length); h++) { const c = hits.splice(Math.floor(rnd() * hits.length), 1)[0], b = i >= 3 && rnd() < 0.4 ? 3 : 2; c.hold = HOLD_T[b] / hard; c.beats = b; }
      const row = [cell(pick(STEP)), ...mid, cell('space')];
      if (encode(row.slice(1, -1)) !== lastAct) return row;
    }
    return [cell('w'), cell('h'), cell(lastAct.endsWith('j') ? 'k' : 'j', 2), cell('space')];
  }
  function newRow() { e.row = genRow(); e.idx = 0; e.wr = 0; e.phase = 'play'; light(); }
  function light() {
    const c = e.row[e.idx]; if (!c) return; c.t0 = e.t; autoAt = e.t;
    if (c.dodge) fx({ ev: 'dodgeCue', k: c.k }); // bao lao tới báo trước 1 nhịp
  }
  const cur = () => e.row?.[e.idx];
  const slide = (k) => { const d = { w: [0, 0.22], s: [0, -0.22], a: [0.3, 0], d: [-0.3, 0] }[k]; e.offFrom = e.posOff(); e.off = [Math.max(-0.45, Math.min(0.45, e.off[0] + d[0])), Math.max(-0.3, Math.min(0.35, e.off[1] + d[1]))]; e.offAt = e.t; };
  // Vị trí dời (toạ độ thân: +x trái, +z trước) đang trượt 0,4 s.
  e.posOff = () => { const u = Math.min(1, Math.max(0, (e.t - e.offAt) / 0.4)), /* kẹp 0..1: offAt có thể ở tương lai (về chỗ sau 0,6 s) — không kẹp thì nội suy vọt ngược ra sau ~3 m (lỗi "nhảy lùi" 01/11) */ k = u * u * (3 - 2 * u); return [e.offFrom[0] + (e.off[0] - e.offFrom[0]) * k, e.offFrom[1] + (e.off[1] - e.offFrom[1]) * k]; };
  e.sliding = () => e.t >= e.offAt && e.t - e.offAt < 0.4;
  function wrong(c, why) {
    c.err = e.t; e.wr++; wrongs++; e.combo = 0; pStreak = 0; e.mult = 1; e.score = Math.max(0, e.score - 50);
    sfx('whoosh'); fx({ ev: 'wrong', k: MOVE[c.k] || 'jab' }); say('miss'); if (why) e.tmsg = why;
  }
  function judge(c) { const p = teach || auto || (c.pressAt ?? e.t) - c.t0 <= PERF_T / hard; /* ô đè: tính lúc bắt đầu đè */ if (p) { perfect++; pStreak++; e.mult = Math.min(2, Math.round((1 + 0.1 * pStreak) * 10) / 10); say('perfect'); } else { great++; pStreak = 0; say('GREAT!', '#86efac'); } return p; }
  function ok(c, strong = false) {
    c.s = 1; const p = judge(c); e.combo++; e.maxCombo = Math.max(e.maxCombo, e.combo);
    if (q.shared && net) e.dmg += c.k === 'space' ? 3 : strong ? 2 : 1;
    e.score += (p ? 100 : 60) * e.mult + (strong ? 150 * e.mult : 0);
    if (c.k === 'space') return finishRow(p);
    if (STEP.includes(c.k)) { if (c.dodge) { fx({ ev: 'dodge', k: c.k }); sfx('hit'); } else { slide(c.k); fx({ ev: 'step', k: c.k }); } }
    else { fx({ ev: 'hit', k: MOVE[c.k], strong, perf: p }); if (HP) { hp = Math.max(0, hp - (strong ? 5 : 2)); e.hp = hp / HP; } }
    e.idx++; light();
  }
  function finishRow(p) {
    const good = e.wr <= 2, last = e.i + 1 >= R; e.hist.push(good ? 'ok' : 'bad');
    if (good) passed++;
    if (HP) { hp = Math.max(0, hp - (good ? 6 : 2)); e.hp = hp / HP; }
    const superKo = (HP && hp <= 0) || (!HP && last && good && !teach && !auto);
    fx({ ev: 'fin', perf: p, super: superKo, good });
    if (net) { const act = encode(e.row.slice(1, -1)); lastAct = act; fx({ ev: 'act', act }); }
    if (superKo) { e.ko = true; o.fx?.('ko'); } else if (good) o.fx?.('combo', e.row.length);
    // lượt chọn PT nói giữa vòng: index.js nghe sự kiện 'combo' (vòng đạt)
    e.phase = HP && hp <= 0 ? 'end' : 'rest'; restUntil = e.t + (e.ko ? 1.8 : REST); endAt = restUntil;
    e.offFrom = e.posOff(); e.off = [0, 0]; e.offAt = e.t + 0.6; // về chỗ đứng trong lúc nghỉ
  }
  function endRun() {
    if (e.res) return;
    const bonus = mode === 'ghost' && o.ghost && e.score > o.ghost.score ? 1 : 0, okk = (HP && e.ko) || passed >= need;
    const why = `${HP && e.ko ? 'Hạ boss! ' : ''}${passed}/${R} vòng đạt (cần ${need}) · PERFECT ${perfect} · GREAT ${great} · sai ${wrongs}${bonus ? ' · thắng bóng ma 👻' : ''}`;
    const r = (perfect) / Math.max(1, perfect + great + wrongs);
    e.res = { ok: okk, stars: okk ? Math.min(3, 1 + (r >= 0.7 ? 1 : 0) + (r >= 0.9 ? 1 : 0) + bonus) : 0, why };
  }

  e.down = (k) => {
    if (e.res || e.phase !== 'play' || e.holding) return;
    const c = cur(); if (!c) return;
    if (!LETTERS.includes(k) && k !== 'space') return;
    if (k !== c.k) return wrong(c, `Ô này là ${c.k === 'space' ? 'SPACE' : c.k.toUpperCase()}`);
    if (c.hold) { c.pressAt ??= e.t; e.holding = { c, at: e.t }; e.fill = 0; fx({ ev: 'charge', k: MOVE[c.k] }); return; }
    ok(c);
  };
  e.up = (k) => {
    const h = e.holding; if (!h || h.c.k !== k || e.res) return;
    e.holding = null; const f = (e.t - h.at) / h.c.hold; e.fill = 0;
    if (f >= 1) return ok(h.c, true);
    wrong(h.c, 'Đè tới khi xanh chạy hết ô'); fx({ ev: 'charge', k: null });
  };

  function autoStep() {
    const c = cur(); e.autoKey = c?.k || null; if (!c || e.phase !== 'play') return;
    if (e.holding) { if (e.t - e.holding.at >= c.hold * 1.05) e.up(c.k); return; }
    if (e.t - autoAt > 0.75) { autoAt = e.t; e.down(c.k); if (!c.hold) e.up(c.k); }
  }
  e.step = (dt) => {
    if (e.res) return;
    if (!e.row) newRow();
    e.t += dt;
    if (auto) autoStep();
    else e.autoKey = cur()?.k || null; // onboarding "Thử": 👆 chỉ ô tới lượt
    const c = cur();
    if (e.holding) { e.fill = Math.min(1, (e.t - e.holding.at) / e.holding.c.hold); if (e.t - e.holding.at > e.holding.c.hold + 0.8) { const h = e.holding; e.holding = null; e.fill = 0; ok(h.c, true); } }
    if (e.phase === 'play' && c?.dodge && !c.hurt && !teach && !auto && e.t - c.t0 > 2 * beat()) { // chậm quá 1 nhịp sau khi bao chạm: bị đẩy lùi, ô đỏ, gõ lại
      c.hurt = true; c.err = e.t; e.wr++; wrongs++; e.combo = 0; pStreak = 0; e.mult = 1; say('miss'); sfx('miss'); fx({ ev: 'hurt' });
      e.offFrom = e.posOff(); e.off = [e.off[0], Math.max(-0.3, e.off[1] - 0.12)]; e.offAt = e.t;
    }
    if (e.phase === 'rest' && e.t >= restUntil) { e.done++; e.i++; if (e.i >= R) { if (!teach && !auto) endRun(); else e.phase = 'over'; } else newRow(); }
    else if (e.phase === 'end' && e.t >= endAt) { e.done++; endRun(); }
    if (o.ghost) e.ghost = Math.round(o.ghost.score * Math.min(1, e.t / Math.max(1, o.ghost.dur)));
  };
  // Onboarding: tiến độ (runOnb dùng e.done) + câu nhắc (chỉ dùng cho kiểm thử, màn chơi không có chữ).
  e.teachSt = () => ({ st: e.phase === 'play' ? (cur()?.hold ? (e.holding ? 'hold' : 'strong') : cur()?.k || 'done') : 'done', msg: e.tmsg || null, done: e.done });
  e.nextKey = () => null; e.tip = () => null; e.beat = () => null;
  e.stats = () => ({ perfect, great, good: great, miss: wrongs, pass: passed, wrongs, rounds: R, ratio: perfect / Math.max(1, perfect + great + wrongs), maxCombo: e.maxCombo });
  e.stat = () => ({ big: Math.round(e.score).toLocaleString('en-US'), label: 'ĐIỂM', sub: `${q.name} · vòng ${Math.min(R, e.i + 1)}/${R}` });
  e.goal = () => ({ text: `Vòng ${Math.min(R, e.i + 1)}/${R} · đạt ${passed} (cần ${need})`, p: e.done / R });
  e.cue = () => ({ phase: e.phase, row: e.row, idx: e.idx, cur: cur(), holding: e.holding, beat: beat(), wr: e.wr }); // bot kiểm thử + vẽ
  e.howto = { goal: 'Gõ lần lượt các ô sáng; ô dài thì đè tới khi xanh chạy hết; SPACE cuối là đòn kết.', keys: [] };
  e.hint = [];
  return e;
}
