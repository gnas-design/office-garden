// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ máy XE ĐẠP FLAPPY (thiết kế gym; thay mọi bản xe đạp trước): CLICK CHUỘT / Space hoặc ← → luân phiên, mỗi nhịp đúng = xe vút lên (vỗ cánh)
// bấm trùng phím = hụt bàn đạp (không lên, ô đỏ); ngừng đạp = rơi; chạm đường không chết (lăn chậm); chạm trần bật xuống.
// Chướng ngại = cột chồng đĩa tạ trên + dưới, khe giữa: qua khe +1, sát giữa khe ±15 % = PERFECT +2, ly 🧋 trong khe +3. Đụng cột: −1 ❤️, bất tử 1,5 s.
// 3 tim (Khóc ra máu: 1), qua 15 cột = đạt; sao = số tim còn. Khó dần theo chặng 5 cột: khe 230 → 210 → 190, tốc 200 → 230 → 260, chặng 2 khe nhấp nhô,
// chặng 3 cột dày hơn + có cặp cột sát nhau; nấc thân hình / Khó: khe −5 % mỗi nấc (o.hard). Toạ độ "thiết kế" cao 720 (mặt đường 680), canvas tự co.
// o.teach (onboarding): khe rất rộng (420), không mất tim; o.auto: tự đạp giữ xe ở giữa khe (xem mẫu). e.done = số cột đã qua. o.fx: fly / ko / perfect.
import { clamp, JC, clear, text } from './kit.js';

export const HIT_X = 0.5, HIT_Y = 0.55; // hitbox khoan dung: nửa rộng = BR·0,5 (trước 0,8), cạnh chạm khe = BR·0,55 (trước 0,75) — nhỏ hơn hình xe vẽ
export const H0 = 720, GROUND = 680, FLAP = -460, GRAV = 1500, BX = 300, BR = 34, PW = 92, SPACING = 820; // 820: 15 cột ≈ 50 s ở tốc chặng
export const STAGE = [{ gap: 230, sp: 200, bob: 0, pw: PW }, { gap: 210, sp: 230, bob: 40, pw: PW }, { gap: 190, sp: 260, bob: 50, pw: PW * 1.3, pairs: true }];
// Cột thứ i (0..): { x, gc (tâm khe), gap, pw, bob, cup }. rnd() → [0, 1). Khe luôn nằm trọn giữa trần 60 và mặt đường − 40.
export function makePipe(i, x, rnd, { hard = 1, teach = false, blood = false } = {}) {
  const S = STAGE[Math.min(2, Math.floor(i / 5))], k = 2 - hard; // hard = 1 + 0,05 × nấc → khe −5 % mỗi nấc
  const gap = teach ? 420 : Math.max(150, S.gap * clamp(k, 0.75, 1) * (blood ? 0.7 : 1)), lo = 60 + gap / 2 + S.bob, hi = GROUND - 40 - gap / 2 - S.bob;
  return { i, x, gc: lo + (hi - lo) * rnd(), gap, pw: S.pw, bob: teach ? 0 : S.bob, ph: rnd() * 6, cup: !teach && rnd() < 0.35, got: false, s: 0 };
}
export function make(q, o) {
  const hard = o.hard || 1, teach = !!o.teach, auto = !!o.auto, blood = !!q.blood, total = q.pipes || 15, say = (s, c) => o.say?.(s, c);
  let seed = 17 + total + (o.seed ?? 0); const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const e = { t: 0, res: null, done: 0, score: 0, cups: 0, hearts: teach ? 3 : blood ? 1 : 3, y: GROUND - BR, vy: 0, last: null, miss: 0, combo: 0, pipes: [], hitAt: -9, missAt: -9, flapAt: -9, perfAt: -9, onGround: true, drive: { speed: 0.3, stand: false }, scroll: 0 };
  let made = 0, autoAt = 0;
  const add = (x) => { const gapX = made > 0 && STAGE[Math.min(2, Math.floor(made / 5))].pairs && rnd() < 0.4 ? SPACING * 0.55 : SPACING; e.pipes.push(makePipe(made++, x + (made > 1 ? gapX - SPACING : 0), rnd, { hard, teach, blood })); };
  for (let i = 0; i < Math.min(3, total); i++) add(BX + 520 + i * SPACING);
  const end = (ok, why) => { if (!e.res) e.res = { ok, stars: ok ? Math.max(1, Math.min(3, e.hearts)) : 0, why }; };
  const gcAt = (p) => p.gc + (p.bob ? Math.sin(e.t * 1.6 + p.ph) * p.bob : 0);
  e.down = (k) => {
    if (e.res || (k !== 'left' && k !== 'right' && k !== 'space')) return;
    if (k === 'space') return e.press(); // Space = như click chuột: vỗ lên, không cần luân phiên
    if (k === e.last) { e.miss++; e.missAt = e.t; o.sfx?.('miss'); if (blood) e.vy = Math.max(e.vy, 300); return; } // hụt bàn đạp: không lên (Khóc ra máu: rơi mạnh)
    e.last = k; e.vy = FLAP; e.flapAt = e.t; o.sfx?.('tick');
    if (e.onGround) { e.onGround = false; o.fx?.('fly'); }
  };
  // Click chuột trái vào sân chơi (st/bike.js nối) hoặc Space = vỗ lên như một nhịp đạp, không luân phiên, không bao giờ hụt; phím ← → cũ vẫn chạy song song. 0 tin relay thêm (fly / ko giữ nguyên).
  e.press = () => {
    if (e.res || auto || !e.t) return false; // chưa chạy bước nào (màn Cách chơi / đếm ngược, bộ máy chưa step) hoặc đã xong: bỏ qua, xe còn nằm trên đường
    e.last = null; e.vy = FLAP; e.flapAt = e.t; o.sfx?.('tick');
    if (e.onGround) { e.onGround = false; o.fx?.('fly'); }
    return true;
  };
  e.up = () => {};
  e.step = (dt) => {
    if (e.res) return;
    e.t += dt;
    const nx = e.pipes.find((p) => !p.s), S = STAGE[Math.min(2, Math.floor((nx?.i ?? 0) / 5))];
    if (auto && e.t >= autoAt) { // xem mẫu / bot: nhắm tâm khe lúc cột tới xe (đoán trước nhấp nhô), đạp khi xe sắp rơi dưới tâm
      const p = e.pipes.find((x) => x.x + x.pw / 2 + BR > BX), ta = p ? Math.max(0, (p.x - BX) / S.sp) : 0, gc = p ? p.gc + (p.bob ? Math.sin((e.t + Math.min(ta, 0.6)) * 1.6 + p.ph) * p.bob : 0) : GROUND - 200;
      if ((e.vy > 0 || e.onGround) && e.y > gc + 25) { e.down(e.last === 'left' ? 'right' : 'left'); autoAt = e.t + 0.12; } // vỗ ở dưới tâm 25 px → dao động khoảng tâm −45 … +35
    }
    e.vy += GRAV * dt; e.y += e.vy * dt;
    if (e.y < BR) { e.y = BR; e.vy = 160; } // trần: bật xuống
    if (e.y >= GROUND - BR) { e.y = GROUND - BR; e.vy = 0; e.onGround = true; } // mặt đường: lăn chậm, không chết
    const sp = (teach ? 150 : S.sp) * (e.onGround ? 0.45 : 1); e.scroll += sp * dt;
    for (const p of e.pipes) p.x -= sp * dt;
    for (const p of e.pipes) {
      const gc = gcAt(p), inX = Math.abs(p.x - BX) < p.pw / 2 + BR * HIT_X;
      if (inX && teach && Math.abs(e.y - gc) > p.gap / 2 - BR * HIT_Y) { p.x += 520; e.tmsg = 'Click chuột hoặc Space để bay vào khe'; e.tmsgAt = e.t; continue; } // dạy: lùi cột lại, không mất tim
      if (inX && !teach && e.t - e.hitAt > 1.5 && Math.abs(e.y - gc) > p.gap / 2 - BR * HIT_Y) { // đụng cột
        e.hitAt = e.t; e.hearts--; e.combo = 0; o.sfx?.('miss'); o.fx?.('ko'); say('💫 Đụng cột!', JC[0]);
        if (e.hearts <= 0) return end(false, `Hết tim · qua ${e.done}/${total} cột`);
      }
      if (p.cup && !p.got && Math.abs(p.x - BX) < 30 && Math.abs(e.y - gc) < 46) { p.got = true; e.cups++; e.score += 3; o.sfx?.('hit'); }
      if (!p.s && p.x < BX - p.pw / 2) {
        p.s = 1; e.done++; const perf = Math.abs(e.y - gc) <= p.gap * 0.15; e.score += perf ? 2 : 1; e.combo++;
        if (perf) { e.perfAt = e.t; say('PERFECT +2', JC[2]); o.fx?.('perfect'); } else say('+1', JC[1]);
        if (e.done >= total) return end(true, `Qua ${total}/${total} cột · còn ${e.hearts} ❤️ · ${e.score} điểm`);
      }
    }
    e.pipes = e.pipes.filter((p) => p.x > -200);
    while (made < total && (e.pipes.length < 3 || e.pipes[e.pipes.length - 1].x < BX + 520 + SPACING)) add((e.pipes[e.pipes.length - 1]?.x ?? BX) + SPACING);
    const fr = e.t - e.flapAt < 0.5; e.drive.speed = fr ? 1.9 : e.onGround ? 0.6 : 0.3; e.drive.stand = fr && e.t - e.flapAt < 0.25;
  };
  e.nextKey = () => (e.last === 'left' ? 'right' : 'left');
  e.teachSt = () => ({ st: 'fly', key: e.nextKey(), kl: e.nextKey() === 'left' ? '←' : '→', msg: e.t - (e.tmsgAt ?? -9) < 2 ? e.tmsg : null, done: e.done });
  e.cue = () => ({ y: e.y, vy: e.vy, next: e.pipes.find((p) => !p.s) && { ...e.pipes.find((p) => !p.s), gcNow: gcAt(e.pipes.find((p) => !p.s)) }, last: e.last, hearts: e.hearts });
  // Sân chơi trong cụm HUD (canvas w × h, co từ thiết kế cao 720): trời + phố cuộn, cột đĩa tạ, xe, tim + ly, số cột, hai ô ← →. Không chữ nhắc.
  e.lane = (g, w, h) => {
    const k = h / H0, W0 = w / k; clear(g, w, h); g.save(); g.scale(k, k);
    const sky = g.createLinearGradient(0, 0, 0, GROUND); sky.addColorStop(0, '#7dd3fc'); sky.addColorStop(1, '#fde68a'); g.fillStyle = sky; g.fillRect(0, 0, W0, H0);
    g.fillStyle = '#cbd5e1'; for (let i = -1; i < W0 / 150 + 2; i++) { const x = i * 150 - (e.scroll * 0.3) % 150, bh = 180 + ((i * 97 + Math.floor(e.scroll * 0.3 / 150) * 37) % 5) * 40; g.fillRect(x, GROUND - bh, 120, bh); } // phố cuộn chậm
    g.fillStyle = '#78716c'; g.fillRect(0, GROUND, W0, H0 - GROUND);
    for (const p of e.pipes) { // cột chồng đĩa tạ
      const gc = gcAt(p), x0 = p.x - p.pw / 2, top = gc - p.gap / 2, bot = gc + p.gap / 2;
      for (let y = top - 28; y > -28; y -= 28) disc(g, x0, y, p.pw); for (let y = bot; y < GROUND; y += 28) disc(g, x0, y, p.pw);
      if (p.cup && !p.got) { g.font = '44px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🧋', p.x, gc); }
    }
    const blink = e.t - e.hitAt < 1.5 && Math.floor(e.t * 10) % 2; if (!blink) bike(g, BX, e.y, e.t - e.flapAt < 0.3, e.t - e.missAt < 0.3, e.scroll);
    g.restore();
    text(g, '❤️'.repeat(Math.max(0, e.hearts)) + '🤍'.repeat(Math.max(0, (teach ? 3 : blood ? 1 : 3) - e.hearts)) + `  🧋 ${e.cups}`, 10, 16, 15, '#0f172a', 'left', 900);
    g.fillStyle = 'rgba(15,23,42,.85)'; g.beginPath(); g.roundRect(w / 2 - 26, h - 34, 52, 28, 8); g.fill(); text(g, String(e.done), w / 2, h - 20, 18, '#fff', 'center', 900);
    const nk = e.nextKey(), red = e.t - e.missAt < 0.3;
    [['left', '←', 8], ['right', '→', 44]].forEach(([kk, a, x]) => { const on = kk === nk; g.fillStyle = red && kk !== nk ? '#dc2626' : on ? '#f8fafc' : 'rgba(15,23,42,.85)'; g.beginPath(); g.roundRect(x, h - 38, 32, 32, 7); g.fill(); g.strokeStyle = on ? '#facc15' : '#475569'; g.lineWidth = 2; g.stroke(); text(g, a, x + 16, h - 22, 18, on ? '#0f172a' : '#94a3b8', 'center', 900); });
    if (e.t - e.perfAt < 0.8) text(g, 'PERFECT +2', w / 2, 44 - (e.t - e.perfAt) * 20, 20, '#f59e0b', 'center', 900);
  };
  e.stat = () => ({ big: String(e.score), label: 'ĐIỂM', sub: `${q.name} · cột ${e.done}/${total}` });
  e.goal = () => ({ text: `Qua cột ${e.done}/${total} · ${'❤️'.repeat(Math.max(0, e.hearts))}`, p: e.done / total });
  e.howto = { goal: `Click chuột (hoặc Space, hoặc ← → luân phiên) để đạp, mỗi nhịp xe vút lên; ngừng đạp là rơi. Bay qua khe giữa các cột đĩa tạ, qua ${total} cột là đạt. Đụng cột mất 1 tim (3 tim).`, keys: [['space', 'CLICK', 'hoặc Space'], ['left', '←', ''], ['right', '→', '']] };
  e.hint = [];
  return e;
}
function disc(g, x, y, w) { g.fillStyle = '#334155'; g.beginPath(); g.roundRect(x, y, w, 26, 6); g.fill(); g.fillStyle = '#475569'; g.fillRect(x + 10, y + 11, w - 20, 4); }
function bike(g, x, y, flap, miss, sc) { // xe đạp + người (2D, đơn giản): bánh xoay theo quãng đường, bàn đạp đỏ khi hụt
  g.save(); g.translate(x, y); g.scale(0.8, 0.8); g.rotate(flap ? -0.15 : 0.12); g.lineWidth = 7; g.strokeStyle = '#111827';
  for (const wx of [-38, 38]) { g.beginPath(); g.arc(wx, 14, 26, 0, 7); g.stroke(); g.save(); g.translate(wx, 14); g.rotate(sc / 26); g.strokeStyle = '#94a3b8'; g.lineWidth = 3; g.beginPath(); g.moveTo(-20, 0); g.lineTo(20, 0); g.stroke(); g.restore(); }
  g.strokeStyle = '#f97316'; g.lineWidth = 6; g.beginPath(); g.moveTo(-38, 14); g.lineTo(-6, 14); g.lineTo(26, -10); g.lineTo(38, 14); g.moveTo(-6, 14); g.lineTo(-14, -14); g.lineTo(26, -10); g.stroke();
  g.fillStyle = miss ? '#ef4444' : '#111827'; g.beginPath(); g.arc(-6, 14, 7, 0, 7); g.fill();
  g.strokeStyle = '#ef4444'; g.lineWidth = 12; g.beginPath(); g.moveTo(-14, -18); g.lineTo(-6, -58); g.stroke(); // thân
  g.strokeStyle = '#2563eb'; g.lineWidth = 8; g.beginPath(); g.moveTo(-14, -18); g.lineTo(-2, 0); g.lineTo(-6, 14); g.stroke(); // chân
  g.strokeStyle = '#fbbf24'; g.lineWidth = 6; g.beginPath(); g.moveTo(-8, -48); g.lineTo(24, -14); g.stroke(); // tay
  g.fillStyle = '#fcd34d'; g.beginPath(); g.arc(-4, -72, 13, 0, 7); g.fill(); g.fillStyle = '#22c55e'; g.beginPath(); g.arc(-4, -76, 13, Math.PI, 0); g.fill();
  g.restore();
}
