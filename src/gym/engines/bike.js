// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ máy xe đạp (thiết kế gym): ← → luân phiên = 1 vòng đạp, bấm một phím hai lần liền là "hụt bàn đạp"; đồng hồ nhịp đạp.
// cadence (đạp đều) · climb (Leo đèo / Đua đồi: gió ngược làm nhịp tụt nhanh hơn, sang số đúng = qua đỉnh, pháo giấy) · ghost (đua bóng ma 1 km).
// Sự kiện o.fx: wind (gió ngược bắt đầu), peak (qua đỉnh).
// "không hiểu trái / phải / Space làm gì": làn 360 × 120 (st/bike.js lane) gồm dòng giải thích đời thường, 2 bàn đạp ← → (bàn sáng = bấm
// phím đó, bấm đúng thì sáng sang bên kia, sai chớp đỏ), đồng hồ vòng/phút nằm ngang có dải xanh + câu "kim dưới / trong / trên vùng xanh", dòng đỉnh dốc /
// gió / phản hồi. Không còn thước dọc; nút SANG SỐ xám tới khi cần (đỉnh dốc) mới sáng + nhấp nháy (keyDim / nextKey).
import { clamp, JC, starsOf, mmss, clear, text, bar } from './kit.js';

export const WIND = [[30, 38], [58, 66]]; // giây có gió ngược (dạng climb)
export function make(q, o) {
  const hard = o.hard || 1, m = q.mode, e = { t: 0, res: null, drive: { speed: 0.3 } }, say = (s, c) => o.say?.(s, c), fx = (k, v) => o.fx?.(k, v);
  const end = (ok, why, r = 1, pass = 0.7) => { if (!e.res) e.res = { ok, stars: ok ? starsOf(r, pass) : 0, why }; };
  let fb = null, last = null, lastAt = -9, rpm = 0, tin = 0, tall = 0, d = 0, gd = 0, shifts = 0, heavyTo = -1, windOn = false;
  const signs = m === 'climb' ? [20, 45, 70].map((at) => ({ at, s: 0 })) : [];
  const W = 10 / hard, DUR = q.sec;
  const wind = () => m === 'climb' && WIND.some(([a, b]) => e.t >= a && e.t < b);
  const center = () => (m === 'climb' ? 70 + (20 * e.t) / DUR + (e.t < heavyTo ? 10 : 0) : 80);
  e.down = (k) => {
    if (k === 'space') { const s = signs.find((x) => !x.s && e.t >= x.at - 0.3 && e.t <= x.at + 1.5); if (s) { s.s = 1; shifts++; say('Sang số! Qua đỉnh 🎉', JC[2]); o.sfx?.('hit'); fx('peak'); } return; }
    if (k !== 'left' && k !== 'right') return;
    if (k === last) { fb = { ok: false, at: e.t }; say('Hụt bàn đạp', JC[0]); o.sfx?.('miss'); return; }
    fb = { ok: true, at: e.t };
    const dt = e.t - lastAt; last = k; lastAt = e.t;
    if (dt < 2) rpm = rpm * 0.55 + Math.min(160, 60 / dt) * 0.45;
  };
  e.up = () => {};
  e.step = (dt) => {
    e.t += dt;
    const w = wind(); if (w !== windOn) { windOn = w; if (w) { fx('wind'); say('GIÓ NGƯỢC! Đạp mạnh lên', '#93c5fd'); } }
    const gap = e.t - lastAt, raw = gap > 60 / Math.max(rpm, 1) ? Math.min(rpm, 60 / gap) : rpm, shown = raw * (w ? 0.88 : 1); e.rpm = shown;
    if (gap > (w ? 0.9 : 1.5)) rpm *= Math.pow(w ? 0.25 : 0.4, dt); // gió ngược: thanh tụt nhanh hơn
    e.drive.speed = 0.2 + shown / 45; e.drive.stand = w || (m === 'climb' && center() > 82); // đứng đạp khi lên dốc (hoạt ảnh: dev 2)
    for (const s of signs) if (!s.s && e.t > s.at + 1.5) { s.s = -1; heavyTo = e.t + 10; say('Sang số trễ: nặng hơn!', JC[0]); }
    if (m === 'ghost') {
      d += (shown / 90) * 20 * dt; gd += (1000 / (58 / hard)) * dt;
      if (d >= 1000) return end(true, `Về trước bóng ma · ${mmss(e.t)}`, clamp((1000 - gd) / 150 + 0.7), 0.7);
      if (gd >= 1000 || e.t > 75) return end(false, `Bóng ma về trước · còn ${Math.round(1000 - d)} m`);
      return;
    }
    if (e.t > 3) { tall += dt; if (Math.abs(shown - center()) <= W) tin += dt; }
    if (e.t >= DUR) { const r = tall ? tin / tall : 0, need = m === 'climb' ? 0.65 : 0.7; end(r >= need && (m !== 'climb' || shifts >= 2), `Trong dải ${Math.round(r * 100)} %${m === 'climb' ? ` · sang số ${shifts}/3` : ''}`, r, need); }
  };
  const sign = () => signs.find((x) => !x.s && e.t > x.at - 4), shiftNow = () => { const x = sign(); return !!x && e.t >= x.at - 0.3; };
  e.lane = (g, w, h) => {
    clear(g, w, h); g.fillStyle = windOn ? 'rgba(30,58,138,.85)' : 'rgba(15,23,42,.85)'; g.fillRect(0, 0, w, h);
    text(g, 'Đạp xe = bấm ← → xen kẽ, như hai chân đạp', w / 2, 11, 12, '#fff', 'center', 900);
    // Hai bàn đạp: bàn sáng vàng = phím cần bấm; vừa bấm sai (trùng phím) thì bàn đó chớp đỏ.
    const nx = last === 'left' ? 'right' : 'left', bad = fb && !fb.ok && e.t - fb.at < 0.4;
    [['left', '←', 'TRÁI', 8], ['right', '→', 'PHẢI', 64]].forEach(([k, a, t, x]) => {
      const on = k === nx, red = bad && k === last;
      g.fillStyle = red ? '#dc2626' : on ? '#f59e0b' : '#1e293b'; g.fillRect(x, 24, 50, 50);
      g.strokeStyle = on ? '#fde047' : '#475569'; g.lineWidth = on ? 3 : 1; g.strokeRect(x + 0.5, 24.5, 49, 49);
      text(g, a, x + 25, 42, 22, on || red ? '#0f172a' : '#94a3b8', 'center', 900); text(g, on ? 'BẤM' : t, x + 25, 64, 11, on || red ? '#0f172a' : '#64748b', 'center', 900);
    });
    // Đồng hồ vòng/phút nằm ngang 0–140: dải xanh = vùng cần giữ, vạch trắng = kim.
    const X = 128, BW = w - X - 10, r = e.rpm || 0, c = m === 'ghost' ? 0 : center(), px = (v) => X + BW * clamp(v / 140);
    text(g, `${Math.round(r)} vòng/phút`, X, 30, 15, '#f8fafc', 'left', 900);
    if (m !== 'ghost') text(g, `xanh ${Math.round(c - W)}–${Math.round(c + W)}`, w - 10, 30, 11, '#86efac', 'right', 800);
    g.fillStyle = '#334155'; g.fillRect(X, 42, BW, 12); if (m !== 'ghost') { g.fillStyle = 'rgba(34,197,94,.75)'; g.fillRect(px(c - W), 42, px(c + W) - px(c - W), 12); }
    g.fillStyle = '#fff'; g.fillRect(px(r) - 2, 38, 4, 20);
    const lo = r < c - W, hi = r > c + W && m !== 'ghost';
    text(g, m === 'ghost' ? (r < 80 ? 'Bấm nhanh hơn = xe chạy nhanh hơn' : 'Nhanh lắm, giữ nhịp!') : r < 5 ? 'Bắt đầu: bấm phím đang sáng' : lo ? 'Kim dưới vùng xanh → bấm NHANH hơn' : hi ? 'Kim vượt vùng xanh → bấm CHẬM lại' : 'Kim trong vùng xanh ✓ giữ nhịp này',
      X, 68, 12, lo || r < 5 ? '#fbbf24' : hi ? '#fca5a5' : '#86efac', 'left', 800);
    if (m === 'ghost') { for (const [y, p, s2, col] of [[94, d, '🚴', '#38bdf8'], [112, gd, '👻', '#a78bfa']]) { bar(g, 30, y, w - 50, 5, p / 1000, col); text(g, s2, 30 + (w - 50) * clamp(p / 1000), y - 6, 13); } return; }
    // Dòng dưới: đỉnh dốc (sang số) > gió ngược > phản hồi bấm.
    const sg = sign(), now = shiftNow();
    if (sg) text(g, now ? '⚙️ TỚI ĐỈNH DỐC: BẤM SPACE để sang số!' : `⛰ Đỉnh dốc sau ${Math.ceil(sg.at - e.t)} s · chuẩn bị Space`, w / 2, 98, 13, now ? (Math.floor(e.t * 5) % 2 ? '#fde047' : '#f59e0b') : '#cbd5e1', 'center', 900);
    else if (windOn) text(g, '💨 Gió ngược: kim tụt nhanh, bấm nhanh hơn', w / 2, 98, 12, '#93c5fd', 'center', 800);
    else if (fb && e.t - fb.at < 0.5) text(g, fb.ok ? '✓ Đúng chân' : '✗ Trùng phím: bấm phím kia', w / 2, 98, 13, fb.ok ? '#86efac' : '#f87171', 'center', 900);
    else if (m === 'climb') text(g, 'Space chỉ dùng khi tới đỉnh dốc (sang số)', w / 2, 98, 11, '#64748b', 'center', 700);
  };
  e.stat = () => (m === 'ghost' ? { big: `${Math.round(d)} m`, label: '/ 1 km', sub: `${q.name} · bóng ma ${Math.round(gd)} m` } : { big: `${Math.round(tall ? (tin / tall) * 100 : 0)} %`, label: 'TRONG DẢI', sub: `${q.name} · ${mmss(DUR - e.t)}${m === 'climb' ? ` · số ${shifts}/3` : ''}` });
  e.cue = () => ({ c: center() / (wind() ? 0.88 : 1), w: W, sign: signs.find((x) => !x.s)?.at });
  e.nextKey = () => (shiftNow() ? 'space' : last === 'left' ? 'right' : 'left');
  e.dimKeys = () => (m === 'climb' ? [['space', !shiftNow()]] : []); // SANG SỐ xám tới lúc cần
  e.gkeys = [['left', 'CHÂN TRÁI', 'khi bàn ← sáng', '←'], ['right', 'CHÂN PHẢI', 'khi bàn → sáng', '→'], ...(m === 'climb' ? [['space', 'SANG SỐ', 'chỉ ở đỉnh dốc', '␣']] : [])];
  e.howto = { goal: m === 'ghost' ? 'Bấm ← rồi → luân phiên thật đều để đạp. Về tới 1 km trước bóng ma 👻.' : `Như đạp xe thật: bấm ← rồi → rồi ← … xen kẽ (bàn đạp nào sáng thì bấm phím đó). Bấm càng nhanh, kim đồng hồ càng sang phải; giữ kim trong vùng XANH đến hết ${DUR} giây.${m === 'climb' ? ' Khi chữ "TỚI ĐỈNH DỐC" nhấp nháy thì bấm Space một lần để sang số.' : ''}`, keys: e.gkeys, demo: 'alt' };
  e.goal = () => (m === 'ghost' ? { text: `Bạn ${Math.round(d)} m · bóng ma ${Math.round(gd)} m / 1000 m`, p: d / 1000 } : { text: `Còn ${Math.ceil(DUR - e.t)} s · trong vùng xanh ${Math.round(tall ? (tin / tall) * 100 : 0)} % (cần ${m === 'climb' ? 65 : 70} %)${m === 'climb' ? ` · sang số ${shifts}/3` : ''}`, p: e.t / DUR });
  e.tip = () => {
    const s = signs.find((x) => !x.s && e.t > x.at - 3); if (s) return e.t >= s.at - 0.3 ? ['SANG SỐ: bấm Space!', '#fde047'] : [`Sắp tới đỉnh dốc: chuẩn bị Space`, '#fcd34d'];
    const r = e.rpm || 0, c = m === 'ghost' ? 95 : center();
    if (r < 5) return [`Bấm ${last === 'left' ? '→' : '←'} (phím đang sáng)`, '#fbbf24'];
    const wTxt = windOn ? ' (gió ngược)' : '';
    return r < c - W ? [`ĐẠP NHANH HƠN!${wTxt}`, '#fbbf24'] : r > c + W && m !== 'ghost' ? ['CHẬM LẠI một chút', '#fca5a5'] : ['Tốt! đều nhịp này', '#86efac'];
  };
  e.hint = []; // làn đã giải thích (01/11), không thêm dòng chú thích dưới
  return e;
}
