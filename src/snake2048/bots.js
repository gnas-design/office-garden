// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// "Bộ não" bot Rắn 2048 (cấp 1–10). Mọi bot cùng tốc độ / luật tăng tốc / tốc độ lái như người chơi; chỉ khác tầm nhìn, phản ứng, né, săn mồi,
// gộp có chủ đích, cắt đầu, tăng tốc và lao tới khối của rắn vừa chết (bảng tham số ở data.js: brain()).
import { config, R, SPEED, BOOST_MUL, sizeOf, brain, HUNT_REACT_L3 } from './data.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => (Number.isFinite(a) ? a - 2 * Math.PI * Math.round(a / (2 * Math.PI)) : 0); // không vòng lặp: góc cực lớn (1e300 − 2π === 1e300) từng treo tab
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const CAND = [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.5, -2.5, Math.PI]; // hướng ứng viên so với hướng hiện tại

// Mối nguy theo hướng φ: đi thẳng `T` giây, kiểm viền, thân rắn khác, đầu rắn lớn hơn / bằng. Trả mức nguy 0..1000 (0 = an toàn).
function danger(world, s, ang, T, speed) {
  const myR = sizeOf(s.blocks[0].v) / 2, mv = Math.cos(ang), mw = Math.sin(ang);
  for (let k = 1; k <= 5; k++) {
    const t = (T * k) / 5, px = s.x + mv * speed * t, py = s.y + mw * speed * t;
    if (Math.hypot(px, py) + myR > R - 0.6) return 1000 - k * 10;
    for (const o of world.snakes) {
      if (o === s || !o.alive) continue;
      for (let j = 1; j < o.blocks.length; j++) { const b = o.blocks[j]; if (dist(px, py, b.x, b.y) < myR + sizeOf(b.v) / 2 + 0.35) return 900 - k * 10; }
      if (o.blocks[0].v >= s.blocks[0].v) { // đầu rắn to hơn: dự đoán nó đi thẳng
        const hx = o.x + Math.cos(o.angle) * SPEED * t, hy = o.y + Math.sin(o.angle) * SPEED * t;
        if (dist(px, py, hx, hy) < myR + sizeOf(o.blocks[0].v) / 2 + 0.6) return 700 - k * 10;
      }
    }
  }
  return 0;
}

export function think(world, s, dt) {
  const ai = s.ai, b = brain(s.level), rnd = world.rnd;
  ai.next -= dt; ai.boostT = Math.max(0, ai.boostT - dt);
  if (ai.next > 0) return { angle: ai.desired, boost: ai.boost || ai.boostT > 0 };
  const react = s.hunting && (world.hunt?.level || 0) >= 3 ? Math.max(0.12, b.react - HUNT_REACT_L3) : b.react; // mức 3: bot săn phản xạ nhanh thêm 0,03 s (kẹp ≥ 0,12)
  ai.next = (react + (s.handicap?.react || 0)) * (0.85 + rnd() * 0.3); // handicap: proxy "người yếu hơn bot" cho sim đo độ khó (scripts/sim-snake2048-hunt.mjs)
  const hv = s.blocks[0].v, head = { x: s.x, y: s.y };
  let psi = null, boost = false, bestScore = 0;
  // ---- mồi: khối tự do ăn được trong tầm nhìn ----
  const cand = [];
  for (const f of world.free) {
    if (f.v > hv * config.eatMul) continue;
    const d = dist(s.x, s.y, f.x, f.y);
    if (d > b.vision || Math.hypot(f.x, f.y) > R - 2) continue;
    cand.push({ f, d });
  }
  if (cand.length) {
    if (b.hunt < 0.15 && rnd() < 0.7) { const c = cand[Math.floor(rnd() * cand.length)]; psi = Math.atan2(c.f.y - s.y, c.f.x - s.x); bestScore = 1; } // cấp 1: gần như ngẫu nhiên
    else {
      const scored = [];
      for (const c of cand) {
        let sc = (Math.pow(c.f.v, 0.5 + 0.5 * b.hunt) / (c.d + 3)) * (0.6 + b.hunt * 0.4) * (b.hunt < 0.5 ? 0.5 + rnd() : 1);
        if (config.merge && b.merge > 0 && s.blocks.some((x) => x.v === c.f.v)) sc *= 1 + 2.2 * b.merge; // (chỉ khi bật luật gộp) ăn vào là gộp
        else if (c.f.v > hv) sc *= 1 + 0.8 * b.hunt;  // ăn khối lớn hơn đầu (≤ 2×) để đầu lớn lên
        if (c.f.shard) sc *= 1 + b.scramble;                 // khối của rắn vừa chết
        scored.push({ c, sc });
      }
      scored.sort((p, q) => q.sc - p.sc);
      for (const { c, sc } of scored.slice(0, 6)) { // bot thông minh tránh mồi nằm sát thân rắn khác (dễ đâm)
        let near = 99;
        for (const o of world.snakes) if (o !== s && o.alive) for (let j = 0; j < o.blocks.length; j++) near = Math.min(near, dist(c.f.x, c.f.y, o.blocks[j].x, o.blocks[j].y));
        const k = sc * (near < 3.5 ? 1 - b.hunt * 0.85 * (1 - near / 3.5) : 1);
        if (k > bestScore) { bestScore = k; psi = Math.atan2(c.f.y - s.y, c.f.x - s.x); }
      }
    }
  }
  // ---- cắt đầu: chặn ngang trước đầu rắn có đầu ≤ đầu mình ----
  let cutTarget = null;
  if (b.cut > 0) for (const o of world.snakes) {
    if (o === s || !o.alive || o.blocks[0].v > hv) continue;
    const d = dist(s.x, s.y, o.x, o.y);
    if (d > b.vision || d < 4.5) continue;
    const lead = clamp(d * 0.7, 3, 14), tx = o.x + Math.cos(o.angle) * lead, ty = o.y + Math.sin(o.angle) * lead;
    if (Math.hypot(tx, ty) > R - 3) continue;
    const mine = dist(s.x, s.y, tx, ty) / (SPEED * (s.energy > 0.6 ? BOOST_MUL : 1)), theirs = lead / SPEED; // chỉ chặn khi tới điểm chặn trước đối thủ
    if (mine > theirs * 0.7 || Math.abs(wrap(Math.atan2(ty - s.y, tx - s.x) - s.angle)) > 2.2) continue;
    const sc = b.cut * (2 + Math.sqrt(o.blocks.reduce((m, x) => m + x.v, 0)) * 0.2) / (d + 3) * 6;
    if (sc > bestScore) { bestScore = sc; psi = Math.atan2(ty - s.y, tx - s.x); cutTarget = { o, d }; }
  }
  // ---- săn người dẫn đầu (chủ trận giao `s.hunting`): thấy mục tiêu trong tầm nhìn thì ưu tiên chạy cắt ngang trước đầu nó thay vì đi lượm số ----
  const tg = s.hunting && world.hunt?.targetId ? world.snakes.find((o) => o.id === world.hunt.targetId && o.alive) : null;
  let hunting = false, huntD = 99;
  if (tg && tg !== s) {
    const d = dist(s.x, s.y, tg.x, tg.y);
    if (d < b.vision && d > 3.5) {
      const lead = clamp(d * 0.7, 3, 14), ca = Math.cos(tg.angle), sa = Math.sin(tg.angle);
      let tx = tg.x + ca * lead, ty = tg.y + sa * lead;
      if (s.huntRole === 'flank' && s.huntSide) { // vây nhẹ (mức 3): chạy song song chặn MỘT bên của mục tiêu, ngang tầm đầu hơi nhích lên trước; bên kia để trống
        const side = s.huntSide, off = 4 + sizeOf(tg.blocks[0]?.v || 2);
        tx = tg.x + ca * lead * 0.4 - sa * side * off; ty = tg.y + sa * lead * 0.4 + ca * side * off;
      }
      if (Math.hypot(tx, ty) < R - 3) { psi = Math.atan2(ty - s.y, tx - s.x); bestScore = 98; hunting = true; huntD = d; }
    }
  }
  // ---- chạy trốn: đầu to hơn đang áp sát ----
  let flee = null;
  for (const o of world.snakes) {
    if (o === s || !o.alive || o.blocks[0].v <= hv) continue;
    if (hunting && o === tg) continue; // đang săn chính nó: không chạy trốn nó (né va chạm vẫn do danger() lo)
    const d = dist(s.x, s.y, o.x, o.y);
    if (d < 5 + b.avoid * 5) { flee = { o, d }; break; }
  }
  if (flee) { psi = Math.atan2(s.y - flee.o.y, s.x - flee.o.x); bestScore = 99; }
  // ---- lang thang ----
  if (psi == null) { ai.wander += (rnd() - 0.5) * 0.9; psi = Math.hypot(s.x, s.y) > R - 14 ? Math.atan2(-s.y, -s.x) : ai.wander; }
  else ai.wander = psi;
  // ---- chọn hướng: gần hướng mong muốn nhất mà không va (nhìn trước theo `avoid`) ----
  const speed = SPEED * (s.boosting ? BOOST_MUL : 1), T = Math.max(0.25, b.avoid);
  let bestAng = s.angle, best = -1e9;
  const wantRel = wrap(psi - s.angle);
  for (const c of CAND) {
    const ang = s.angle + c, dg = danger(world, s, ang, T, speed);
    const align = Math.cos(wrap(ang - psi)), score = align - dg * 0.01 - Math.abs(c) * 0.04;
    if (score > best) { best = score; bestAng = ang; }
  }
  // chính hướng mong muốn (không bị làm tròn theo ứng viên) nếu an toàn
  const direct = danger(world, s, psi, T, speed);
  if (direct === 0 && Math.abs(wantRel) > 0.01) bestAng = psi;
  const slip = Math.max(b.slip, s.hunting ? 0.05 : 0, s.handicap?.slip || 0); // bot săn vẫn có 5 % lần lỡ tay
  if (direct > 0 && slip && rnd() < slip) { ai.next += 0.35; return { angle: ai.desired, boost: ai.boost || ai.boostT > 0 }; } // lỡ tay (5 % lần phải né): quay chậm, giữ hướng cũ
  ai.desired = wrap(bestAng);
  // ---- tăng tốc ----
  const risky = danger(world, s, ai.desired, T, speed * BOOST_MUL) > 0;
  if (b.smartBoost > 0 && s.energy > 0.6 && !risky) {
    if (cutTarget && cutTarget.d < b.vision * 0.7 && rnd() < b.smartBoost) boost = true;
    if (flee && rnd() < b.smartBoost) boost = true;
  }
  if (hunting && s.energy > 0.6 && !risky && huntD < b.vision * 0.8 && rnd() < 0.6) boost = true; // bot săn tăng tốc để cắt đầu
  if (b.wasteBoost && s.energy > 1.8 && rnd() < b.wasteBoost) ai.boostT = 0.8; // cấp thấp: tăng tốc phí
  ai.boost = boost;
  return { angle: ai.desired, boost: boost || ai.boostT > 0 };
}
