// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ máy máy chèo (thiết kế gym): giữ Space = kéo (≥ 0,6 s mới "ăn nước"), nhả = trượt về; vòng nhịp báo lúc kéo.
// stroke (nhịp đều / thuyền rồng: trống to dần, 5 nhát đúng liền = "THUYỀN LƯỚT!") · rowrace (đua bóng ma 500 m). Sự kiện o.fx: glide.
// Làn 360 × 120 (st/row.js lane): dòng hướng dẫn · vòng nhịp + 3 ô ① KÉO → ② THẢ → ③ TRƯỢT VỀ (đếm ngược) · ✓ / ✗ nhát vừa rồi · chấm các nhát.
import { clamp, J, JT, JC, starsOf, mmss, clear, vGauge, ring, text, bar } from './kit.js';

export function make(q, o) {
  const hard = o.hard || 1, e = { t: 0, res: null, hold: false, drive: { speed: 1, w: 2.2 } };
  const end = (ok, why, r = 1, pass = 0.7) => { if (!e.res) e.res = { ok, stars: ok ? starsOf(r, pass) : 0, why }; };
  const say = (s, c) => o.say?.(s, c), fx = (k, v) => o.fx?.(k, v);
  const bg = (g, w, h) => { clear(g, w, h); g.fillStyle = 'rgba(15,23,42,.85)'; g.fillRect(0, 0, w, h); };
  // "gồng max rồi thả ra rồi làm gì nữa?": làn chèo vẽ rõ VÒNG MỘT NHÁT = 3 ô ① KÉO (giữ Space) → ② THẢ (vùng xanh) → ③ TRƯỢT VỀ (đếm ngược tới
  // nhát sau). ph = 0 / 1 / 2 (ô sáng), sub = dòng trạng thái dưới ô, res = { ok, s, at } kết quả nhát vừa rồi (chớp ✓ / ✗ 1 s). Dòng hướng dẫn cố định trên cùng.
  const LINE = 'GIỮ Space để KÉO · THẢ để trượt về';
  const PH = [['1 · KÉO', 'giữ Space', '#f59e0b'], ['2 · THẢ', 'ở vùng xanh', '#22c55e'], ['3 · TRƯỢT VỀ', 'chờ nhát sau', '#38bdf8']];
  const phases = (g, x, y, w, ph, blink) => {
    const cw = (w - 8) / 3;
    PH.forEach(([t, sub, c], i) => {
      const on = i === ph, cx = x + i * (cw + 4);
      g.fillStyle = on ? (blink && Math.floor(e.t * 4) % 2 ? '#334155' : c) : '#1e293b'; g.fillRect(cx, y, cw, 30);
      g.strokeStyle = on ? '#fff' : '#475569'; g.lineWidth = on ? 2 : 1; g.strokeRect(cx + 0.5, y + 0.5, cw - 1, 29);
      text(g, t, cx + cw / 2, y + 10, 12, on ? '#0f172a' : '#94a3b8', 'center', 900); text(g, sub, cx + cw / 2, y + 23, 10, on ? '#0f172a' : '#64748b', 'center', 700);
      if (i < 2) text(g, '›', cx + cw + 2, y + 15, 12, '#64748b');
    });
  };
  const result = (g, w, y, res) => { if (res && e.t - res.at < 1) text(g, `${res.ok ? '✓' : '✗'} ${res.s}`, w - 10, y, 13, res.ok ? '#86efac' : '#f87171', 'right', 900); };
  const sec = (x) => `${Math.max(0, x).toFixed(1).replace('.', ',')} s`;

  if (q.mode === 'stroke') {
    const beats = []; let at = 2.5;
    for (let i = 0; i < q.n; i++) { beats.push({ t: at, s: 0, i }); at += q.drum ? (2.6 - (1.0 * i) / (q.n - 1)) / hard : 3 / hard; }
    let cur = null, good = 0, run = 0, pull = 0, k = 0, streak = 0, res = null;
    const close = (bt, ok, why) => {
      bt.s = ok ? 1 : -1; cur = null; res = { ok, s: ok ? (why || 'Đúng nhịp!') : why || 'Lệch nhịp', at: e.t };
      if (ok) { good++; run = 0; o.sfx?.(q.drum ? (bt.i >= q.n / 2 ? 'drum2' : 'drum') : 'hit'); if (++streak % 5 === 0) { fx('glide'); e.glideAt = e.t; say('THUYỀN LƯỚT! 🌊', '#38bdf8'); } }
      else { run++; streak = 0; o.sfx?.('miss'); say(why || 'Lệch nhịp', JC[0]); }
      if (q.capsize && run === q.capsize - 1) o.warn?.('capsize'); if (q.capsize && run >= q.capsize) end(false, '5 nhát lệch liền: lật thuyền!');
    };
    const next = () => beats.find((x) => !x.s);
    e.down = (key) => { if (key !== 'space' || cur) return; const bt = next(); if (!bt || e.t < bt.t - 0.6) return; e.hold = true; cur = { bt, pe: e.t - bt.t, at: e.t }; };
    e.up = (key) => { if (key !== 'space' || !cur) return; e.hold = false; const d = e.t - cur.at, j = J(cur.pe); if (d < 0.6) return close(cur.bt, false, 'Kéo ngắn quá!'); say(JT[j], JC[j]); close(cur.bt, j > 0, j > 0 ? JT[j] : 'Đè lệch nhịp'); };
    e.step = (dt) => {
      e.t += dt; const bt = next();
      if (!bt) return end(good >= q.need, `${good}/${q.n} nhát đúng`, good / q.n, q.need / q.n);
      if (cur) { pull = e.t - cur.at; k = Math.min(1, k + dt / 0.7); if (pull > 2.2) close(cur.bt, false, 'Kéo lâu quá!'); } else { pull = 0; k = Math.max(0, k - dt / 1.3); if (e.t > bt.t + 0.45) close(bt, false, 'Lỡ nhịp'); }
      if (q.drum && Math.abs(bt.t - e.t) < dt) o.sfx?.(bt.i >= q.n / 2 ? 'drum2' : 'drum'); // trống to dần nửa sau
      e.drive.phase = k;
    };
    // Thước kéo dài 2,2 s (quá là "Kéo lâu quá"): xám 0–0,6 s kéo tiếp · XANH 0,6–1,6 s thả được · đỏ 1,6–2,2 s sắp hỏng.
    e.gauge = (g, w, h) => { clear(g, w, h); vGauge(g, w, h, Math.min(1, pull / 2.2), [[0.6 / 2.2, 1.6 / 2.2, 'rgba(34,197,94,.55)'], [1.6 / 2.2, 1, 'rgba(239,68,68,.45)']], true); };
    // Pha hiện tại: 0 KÉO (chờ / đè), 1 THẢ (đang giữ đủ 0,6 s), 2 TRƯỢT VỀ (vừa thả, chờ nhát sau). wait = giây tới nhịp sau.
    const phase = () => { const bt = next(); if (cur) return pull >= 0.6 ? 1 : 0; if (!bt) return 2; const u = bt.t - e.t; return u <= 0.6 || !res ? 0 : 2; };
    e.lane = (g, w, h) => {
      bg(g, w, h); text(g, LINE, w / 2, 11, 12, '#fff', 'center', 900);
      const bt = cur?.bt || next(), u = bt ? bt.t - e.t : 0, ph = phase();
      if (bt) { g.save(); g.beginPath(); g.rect(0, 22, 60, 72); g.clip(); ring(g, 32, 56, 18, u, cur ? 'KÉO' : q.drum ? '🥁' : u <= 0.6 ? 'ĐÈ' : sec(u).replace(' s', '')); g.restore(); } // vòng vàng thu vào (cắt trong ô trái)
      phases(g, 64, 30, w - 72, ph, ph === 0 && !cur && u <= 0.35);
      const sub = cur ? (pull < 0.6 ? `Giữ tiếp… ${sec(pull)} / 0,6 s` : pull < 1.6 ? 'Đủ lực: THẢ Space ngay!' : 'THẢ NGAY! sắp kéo lâu quá') : !bt ? '' : u <= 0.6 ? 'Vòng vàng chạm vòng xám = ĐÈ Space' : res ? `Trượt về… nhát sau ${sec(u)}` : `Chuẩn bị · nhát đầu sau ${sec(u)}`;
      text(g, sub, 64, 76, 12, cur ? (pull < 0.6 ? '#fbbf24' : '#86efac') : u <= 0.6 ? '#fde047' : '#cbd5e1', 'left', 800);
      if (e.glideAt && e.t - e.glideAt < 1.2) text(g, 'THUYỀN LƯỚT! 🌊', w - 10, 76, 13, '#38bdf8', 'right', 900); else result(g, w, 76, res);
      const n = beats.length, gap = Math.min(14, (w - 24) / n); beats.forEach((x, i) => { g.fillStyle = x.s > 0 ? '#22c55e' : x.s < 0 ? '#ef4444' : x === bt ? '#fde047' : '#475569'; g.beginPath(); g.arc(12 + i * gap + gap / 2, h - 12, Math.min(5, gap * 0.38), 0, 7); g.fill(); });
      if (streak % 5) text(g, `liền ${streak % 5}/5 → lướt`, w - 10, h - 26, 10, '#7dd3fc', 'right', 700);
    };
    e.beat = () => { const bt = cur?.bt || next(); return bt ? { u: 1 - (bt.t - e.t) / 1.5 } : null; };
    e.stat = () => ({ big: `${good}/${q.n}`, label: 'NHÁT ĐÚNG', sub: `${q.name} · cần ${q.need}${q.capsize ? ` · lệch liền ${run}/5` : ''}` });
    e.cue = () => { const bt = cur?.bt || next(); return bt && { t: bt.t, holding: !!cur }; };
    e.gkeys = [['space', 'ĐÈ SPACE', 'giữ = kéo · nhả = trượt về']];
    e.howto = { goal: `Mỗi nhát 3 bước: ① vòng vàng chạm vòng xám → ĐÈ Space (kéo) · ② giữ tới khi kim vào vùng XANH (≥ 0,6 s) → THẢ · ③ thuyền trượt về, đếm ngược tới nhát sau rồi lặp lại. Cần ${q.need}/${q.n} nhát đúng.`, keys: e.gkeys, demo: 'ring' };
    e.goal = () => ({ text: `Nhát đúng ${good}/${q.n} (cần ${q.need})`, p: beats.filter((x) => x.s).length / q.n });
    e.tip = () => { const bt = cur?.bt || next(); if (!bt) return null; if (cur) return pull < 0.6 ? ['1 · Giữ… kéo tiếp!', '#fbbf24'] : pull < 1.6 ? ['2 · THẢ được rồi!', '#86efac'] : ['THẢ NGAY!', '#f87171']; const u = bt.t - e.t; return u < 0.35 ? ['ĐÈ SPACE!', '#fde047'] : u <= 0.6 ? ['Sắp tới nhịp…', '#fde047'] : [`3 · Trượt về · nhát sau ${sec(u)}`, '#7dd3fc']; };
    e.nextKey = () => { const bt = next(); return cur || (bt && bt.t - e.t < 0.35) ? 'space' : null; };
    e.hint = [['Space', q.drum ? 'giữ đúng tiếng trống = kéo' : 'giữ đúng nhịp = kéo, nhả = trượt về']];
    return e;
  }

  // rowrace: đua bóng ma 500 m; kéo đủ dài (≥ 0,6 s) mới tiến xa, trượt về nên ≥ 1,5 lần thời gian kéo.
  const GHOST = 500 / (120 / hard), CAP = 150;
  let d = 0, vel = 0, gd = 0, pAt = 0, rAt = -9, lastPull = 0.8, k = 0, streak = 0, res = null;
  e.down = (key) => { if (key !== 'space' || e.hold) return; e.hold = true; pAt = e.t; };
  e.up = (key) => {
    if (key !== 'space' || !e.hold) return; e.hold = false;
    const pull = e.t - pAt, rec = pAt - rAt, f = rec >= lastPull * 1.5 ? 1 : 0.5, good = pull >= 0.6 && f === 1;
    const gain = pull >= 0.6 ? (9 + 4 * clamp((pull - 0.6) / 0.6)) * f : 1.5;
    vel += gain; rAt = e.t; lastPull = pull;
    if (good && ++streak % 5 === 0) { fx('glide'); e.glideAt = e.t; vel += 6; } else if (!good) streak = 0;
    const s = pull < 0.6 ? 'Kéo vội!' : f < 1 ? 'Trượt về chậm thôi' : streak % 5 === 0 ? 'THUYỀN LƯỚT! 🌊' : 'Ăn nước!'; res = { ok: good, s, at: e.t };
    say(s, good ? JC[1] : JC[0]); o.sfx?.(pull >= 0.6 ? 'hit' : 'miss');
  };
  e.step = (dt) => {
    e.t += dt; const mv = vel * Math.min(1, dt * 1.6); d += mv; vel -= mv; gd = GHOST * e.t;
    k = e.hold ? Math.min(1, k + dt / 0.7) : Math.max(0, k - dt / 1.3); e.drive.phase = k;
    if (d >= 500) return end(true, `Về trước bóng ma · ${mmss(e.t)}`, clamp((gd ? 500 / gd : 1) * 0.9), 0.5);
    if (gd >= 500 || e.t > CAP) return end(false, `Bóng ma về trước · bạn còn ${Math.round(500 - d)} m`);
  };
  // Thước 0–1,2 s (kéo quá 1,2 s không thêm lực): XANH 0,6–1,2 s = thả được.
  e.gauge = (g, w, h) => { clear(g, w, h); vGauge(g, w, h, e.hold ? Math.min(1, (e.t - pAt) / 1.2) : 0, [[0.5, 1, 'rgba(34,197,94,.55)']], true); };
  const recLeft = () => lastPull * 1.5 - (e.t - rAt); // còn bao lâu nữa mới nên kéo nhát sau (trượt về ≥ 1,5 lần lúc kéo)
  e.lane = (g, w, h) => {
    bg(g, w, h); text(g, LINE, w / 2, 11, 12, '#fff', 'center', 900);
    for (const [y, p, s, c] of [[34, d, '🚣', '#38bdf8'], [56, gd, '👻', '#a78bfa']]) { bar(g, 16, y, w - 40, 6, p / 500, c); text(g, s, 16 + (w - 40) * clamp(p / 500), y - 7, 16); }
    const pl = e.t - pAt, rl = recLeft(), ph = e.hold ? (pl >= 0.6 ? 1 : 0) : rl > 0 ? 2 : 0;
    phases(g, 8, 68, w - 16, ph, ph === 0 && !e.hold);
    const sub = e.hold ? (pl < 0.6 ? `Giữ tiếp… ${sec(pl)} / 0,6 s` : 'Đủ lực: THẢ Space!') : rl > 0 ? `Trượt về… kéo tiếp sau ${sec(rl)}` : 'ĐÈ Space để kéo nhát mới';
    text(g, sub, 10, h - 10, 12, e.hold ? (pl < 0.6 ? '#fbbf24' : '#86efac') : rl > 0 ? '#7dd3fc' : '#fde047', 'left', 800);
    if (e.glideAt && e.t - e.glideAt < 1) text(g, '🌊 LƯỚT!', w - 10, h - 10, 13, '#38bdf8', 'right', 900); else result(g, w, h - 10, res);
  };
  e.stat = () => ({ big: `${Math.round(d)} m`, label: '/ 500 m', sub: `${q.name} · bóng ma ${Math.round(gd)} m` });
  e.gkeys = [['space', 'ĐÈ SPACE', 'giữ ≥ 0,6 s = kéo']];
  e.howto = { goal: 'Mỗi nhát 3 bước: ① ĐÈ Space (kéo) · ② giữ tới vùng XANH (≥ 0,6 s) → THẢ · ③ trượt về, chờ đếm ngược (gấp rưỡi lúc kéo) rồi kéo tiếp. Về 500 m trước bóng ma 👻.', keys: e.gkeys, demo: 'ring' };
  e.goal = () => ({ text: `Bạn ${Math.round(d)} m · bóng ma ${Math.round(gd)} m / 500 m`, p: d / 500 });
  e.tip = () => (e.hold ? (e.t - pAt < 0.6 ? ['1 · Giữ… kéo tiếp!', '#fbbf24'] : ['2 · THẢ để trượt về', '#86efac']) : recLeft() > 0 ? [`3 · Trượt về · ${sec(recLeft())}`, '#7dd3fc'] : ['ĐÈ SPACE kéo!', '#fde047']);
  e.nextKey = () => (e.hold || recLeft() <= 0 ? 'space' : null);
  e.hint = [['Space', 'giữ ≥ 0,6 s = kéo, nhả = trượt về']];
  return e;
}
