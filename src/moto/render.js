// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Vẽ đường giả 3D (các lát đường chiếu phối cảnh, vẽ từ xa tới gần), cảnh nền cuộn, sprite và HUD lên canvas 960×540.
import { SEG, ROAD_W, MAX_SPEED, PHYS, COMBAT } from './data.js';
import { rankOf, racePct, kmh, riderOffset, fallPhases } from './sim.js';
import { makeSprites, rider, lying, car, bikeOnly } from './sprites.js';
import { mulberry } from './track.js';

export const W = 960, H = 540;
const FOV = 100, CAM_H = 1000, CAM_DEPTH = 1 / Math.tan((FOV / 2) * Math.PI / 180), DRAW = 190, PLAYER_Z = CAM_H * CAM_DEPTH;
const HORIZON = H / 2;
// Chủ đề cảnh theo đường: trời, nền xa, màu mặt đất / bên trái (biển hoặc vách núi) / đường / sọc mép / sương.
const THEMES = {
  coast: { sky: ['#2f6fe0', '#79c1ee', '#d6ebf7'], sun: true, clouds: true, far: '#7d8fc4', near: '#4f8a74', ground: ['#ecd790', '#e0c97f'], left: ['#2c8fcf', '#2685c4'], leftW: 1.9, horizon: '#2c8fcf', road: ['#5d6166', '#54585d'], rumble: ['#f1f5f9', '#dc2626'], lane: '#f8fafc', fog: '#cfe3f3', fogK: 4.2 },
  night: { sky: ['#04060f', '#0b1030', '#1d2b63'], moon: true, stars: true, far: '#101a3e', near: '#18235a', city: true, ground: ['#232a3d', '#1d2334'], left: null, leftW: 1.5, horizon: '#1d2b63', road: ['#2e323d', '#292d38'], rumble: ['#fde68a', '#1f2937'], lane: '#fde68a', fog: '#1b2556', fogK: 3.4, night: true },
  pass: { sky: ['#8ea6b8', '#c1d0db', '#e6edf1'], clouds: true, far: '#7a8b99', near: '#506a5a', ground: ['#6e8f61', '#668556'], left: ['#5f646b', '#575c63'], leftW: 1.35, horizon: '#cfdbe3', road: ['#686c72', '#60646a'], rumble: ['#e5e7eb', '#9ca3af'], lane: '#f1f5f9', fog: '#dde6ec', fogK: 8.5 },
};
// Bề rộng thế giới của từng loại vật (đơn vị đường) để vẽ to nhỏ theo xa gần.
const SIZE = { chev: 0.4, pine: 0.75, building: 2.4, neon: 0.8, signpost: 0.22, cliff: 2.6, palm: 0.62, lamp: 0.16, sign: 0.62, house: 1.5, hut: 1.1, bush: 0.45, rock: 0.45, cone: 0.24, barrel: 0.27, knocked: 0.28, finish: 2.3 };
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function project(p, camX, camY, camZ) {
  p.camera.x = (p.world.x || 0) - camX; p.camera.y = (p.world.y || 0) - camY; p.camera.z = p.world.z - camZ;
  p.screen.scale = CAM_DEPTH / p.camera.z;
  p.screen.x = Math.round(W / 2 + p.screen.scale * p.camera.x * W / 2);
  p.screen.y = Math.round(H / 2 - p.screen.scale * p.camera.y * H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * W / 2);
}
const poly = (g, x1, y1, x2, y2, x3, y3, x4, y4, color) => { g.fillStyle = color; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo(x3, y3); g.lineTo(x4, y4); g.closePath(); g.fill(); };

// ---- Cảnh nền theo chủ đề: trời, mặt trời / trăng / sao, nền xa (cuộn chậm), mây hoặc nhà cao tầng ----
function makeBackdrop(T) {
  const sky = document.createElement('canvas'); sky.width = W; sky.height = H;
  const g = sky.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, HORIZON);
  gr.addColorStop(0, T.sky[0]); gr.addColorStop(0.55, T.sky[1]); gr.addColorStop(1, T.sky[2]);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const rnd = mulberry(11);
  if (T.stars) { g.fillStyle = '#e2e8f0'; for (let i = 0; i < 90; i++) g.fillRect(rnd() * W, rnd() * (HORIZON - 40), rnd() < 0.2 ? 2 : 1, rnd() < 0.2 ? 2 : 1); }
  if (T.sun || T.moon) {
    const cx = W * (T.moon ? 0.78 : 0.72), cy = HORIZON - (T.moon ? 150 : 110), R_ = T.moon ? 150 : 120;
    const sun = g.createRadialGradient(cx, cy, 6, cx, cy, R_);
    sun.addColorStop(0, T.moon ? 'rgba(226,232,240,1)' : 'rgba(255,248,214,1)'); sun.addColorStop(0.25, T.moon ? 'rgba(148,163,184,0.5)' : 'rgba(255,236,170,0.75)'); sun.addColorStop(1, 'rgba(255,236,170,0)');
    g.fillStyle = sun; g.fillRect(0, 0, W, H);
    if (T.moon) { g.fillStyle = '#e2e8f0'; g.beginPath(); g.arc(cx, cy, 22, 0, Math.PI * 2); g.fill(); g.fillStyle = '#cbd5e1'; g.beginPath(); g.arc(cx - 6, cy + 4, 5, 0, Math.PI * 2); g.fill(); }
  }
  const layer = (h, color, rough, seed, city) => {
    const c = document.createElement('canvas'); c.width = W * 2; c.height = h; const x = c.getContext('2d'); const r = mulberry(seed);
    x.fillStyle = color;
    if (city) { // nhà cao tầng xa: các khối có cửa sổ sáng
      for (let i = 0; i < W * 2; i += 0) { const bw = 26 + Math.round(r() * 40), bh = h * (0.3 + r() * 0.65); x.fillStyle = color; x.fillRect(i, h - bh, bw, bh); x.fillStyle = 'rgba(253,230,138,0.7)'; for (let yy = h - bh + 6; yy < h - 4; yy += 9) for (let xx = i + 4; xx < i + bw - 4; xx += 8) if (r() < 0.35) x.fillRect(xx, yy, 3, 4); i += bw + 2; }
      return c;
    }
    x.beginPath(); x.moveTo(0, h);
    let y = h * 0.6, v = 0;
    for (let i = 0; i <= W * 2; i += 8) { v += (r() - 0.5) * rough; v *= 0.92; y = clamp(h * 0.55 + v + Math.sin(i / 160) * h * 0.14 + Math.sin(i / 53) * h * 0.04, 4, h); x.lineTo(i, y); }
    x.lineTo(W * 2, h); x.closePath(); x.fill();
    return c;
  };
  const mount = layer(T.city ? 170 : 150, T.far, 26, 5, T.city), hills = layer(T.city ? 110 : 90, T.near, 14, 9, T.city);
  const clouds = document.createElement('canvas'); clouds.width = W * 2; clouds.height = 170; const cg = clouds.getContext('2d');
  if (T.clouds) { cg.fillStyle = 'rgba(255,255,255,0.85)'; for (let i = 0; i < 9; i++) { const cx = rnd() * W * 2, cy = 20 + rnd() * 110, w = 70 + rnd() * 90; for (let k = 0; k < 4; k++) { cg.beginPath(); cg.ellipse(cx + k * w * 0.28, cy + (k % 2) * 6, w * 0.3, w * 0.12, 0, 0, Math.PI * 2); cg.fill(); } } }
  return { sky, mount, hills, clouds };
}
function scrollDraw(g, c, x, y) { const w = c.width / 2; const o = ((x % w) + w) % w; g.drawImage(c, o, 0, W, c.height, 0, y, W, c.height); }

export function createRenderer() {
  const S = makeSprites();
  const backs = {};
  const backdrop = (id) => backs[id] || (backs[id] = makeBackdrop(THEMES[id] || THEMES.coast));
  const view = { bgX: 0, lean: 0, shake: 0, shakeT: 0, t: 0, ids: new Map(), pos: new Map(), floaters: [], aim: null, hpShow: new Map(), flash: new Map(), edge: null, fx: [] };

  function bgDraw(g, T, id) {
    const back = backdrop(id);
    g.drawImage(back.sky, 0, 0);
    scrollDraw(g, back.clouds, view.bgX * 0.12, 6);
    scrollDraw(g, back.mount, view.bgX * 0.35, HORIZON - 148);
    scrollDraw(g, back.hills, view.bgX * 0.7, HORIZON - 86);
    g.fillStyle = T.horizon; g.fillRect(0, HORIZON, W, H - HORIZON); // biển / mây thung lũng / nền phố tới chân trời, đường vẽ chồng lên
  }

  function spriteAt(g, img, cx, by, destW, clipY, alpha = 1, hs = 1) {
    if (destW < 2) return;
    const destH = destW * img.height / img.width * hs, top = by - destH;
    const over = Math.max(0, by - clipY);
    if (over >= destH) return;
    if (cx + destW / 2 < 0 || cx - destW / 2 > W) return;
    if (alpha !== 1) g.globalAlpha = alpha;
    const srcH = img.height * (1 - over / destH);
    g.drawImage(img, 0, 0, img.width, srcH, Math.round(cx - destW / 2), Math.round(top), Math.round(destW), Math.round(destH - over));
    if (alpha !== 1) g.globalAlpha = 1;
  }

  // Đòn đánh / vũ khí vẽ chồng lên người lái (w = bề rộng xe trên màn hình, sy = chân xe).
  // Đòn đang vung vẽ chồng lên người lái. Bot ra dấu (tele): giơ tay / co chân + dấu ! đỏ; sau đó vung ra, để lại vệt mờ.
  function fighterFx(g, r, sx, sy, w) {
    const h = w * 0.94, a = r.atk;
    const rect = (x, y, rw, rh, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(rw)), Math.max(1, Math.round(rh))); };
    if (!a) return;
    const d = a.dir, tele = a.tele || 0;
    if (a.t < tele) { // ra dấu: kéo tay / chân về phía sau, rung nhẹ
      const k = a.t / tele, jit = Math.sin(view.t * 50) * w * 0.02;
      if (a.type === 'punch') rect(sx - d * w * 0.32 + jit, sy - h * 0.86 - k * w * 0.1, w * 0.15, w * 0.13, '#fca5a5');
      else rect(sx - d * w * 0.2 + jit - (d > 0 ? w * 0.3 : 0), sy - h * 0.34 - k * w * 0.06, w * 0.3, w * 0.11, '#fca5a5');
      return;
    }
    const wind = a.wind - tele, t = a.t - tele, swing = t < wind ? t / wind : 1 - Math.min(1, (t - wind) / Math.max(0.01, a.total - a.wind)) * 0.6;
    const reach = a.type === 'punch' ? 0.35 + 0.5 * swing : 0.15 + 0.7 * swing;
    const fx = sx + d * w * reach, fy = a.type === 'punch' ? sy - h * 0.58 : sy - h * 0.2;
    g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = Math.max(2, w * 0.05); g.beginPath(); g.moveTo(sx + d * w * 0.2, fy); g.lineTo(fx, fy); g.stroke(); // vệt tay / chân
    if (a.type === 'punch') rect(fx - w * 0.08, fy, w * 0.16, w * 0.13, '#fde68a');
    else rect(fx - (d < 0 ? w * 0.3 : 0), fy, w * 0.3, w * 0.12, '#1e293b');
  }

  // Chuỗi té: người văng + lăn (0–0,5 s; bị hạ thì nằm thêm), đứng dậy phủi người, chạy tới xe, dựng xe, nhảy lên và rồ ga (xem sim.js riderOffset).
  function drawFall(g, r, sx, sy, scale, clipY, w) {
    const age = r.fallAge, side = r.fallDir || 1, off = riderOffset(r), ph = fallPhases(r);
    const lk = r.look, paint = lk?.paint || r.color, jacket = lk?.jacket || r.color, lw = lying(paint, jacket, lk?.helmet, lk?.gloves);
    const camZe = CAM_DEPTH / scale, sc2 = CAM_DEPTH / Math.max(CAM_DEPTH * 1.5, camZe + off.dz);       // người ở phía trước xe: nhỏ hơn và gần chân trời hơn
    const rx = sx + off.dx * ROAD_W * scale * W / 2, ry = sy + (sc2 - scale) * CAM_H * H / 2, rw = PHYS.bikeW * 1.15 * ROAD_W * sc2 * W / 2;
    // ---- xe ----
    if (age < ph.T2) { // đổ nghiêng trượt về trước, toé lửa chỗ chân chống chạm đường, rồi dừng
      spriteAt(g, lw.bike, sx, sy, w * 1.15, clipY);
      if (age < 0.9 && r.speed > 300) { g.fillStyle = '#fde047'; for (let k = 0; k < 7; k++) g.fillRect(sx + (Math.random() - 0.5) * w * 0.9, sy - Math.random() * w * 0.18, Math.max(2, w * 0.03), Math.max(2, w * 0.03)); }
    } else if (age < ph.T3) { // dựng xe lên: cúi, nhấc tay lái, xe xoay về thẳng
      const u = (age - ph.T2) / (ph.T3 - ph.T2);
      spriteAt(g, bikeOnly(paint), sx, sy, w, clipY, 1, 0.35 + 0.65 * u);
    } else { // lên xe: người ngồi lại, rồ ga (rung nhẹ, khói xả), xe nháy sáng
      const shake = Math.sin(view.t * 70) * w * 0.012, blink = Math.floor(view.t * 14) % 2 === 0;
      spriteAt(g, rider(jacket, 0, lk?.helmet, paint, lk?.gloves), sx + shake, sy, w, clipY, blink ? 0.55 : 1);
      g.fillStyle = 'rgba(203,213,225,0.5)'; for (let k = 0; k < 3; k++) { const t = ((view.t * 3 + k / 3) % 1); g.beginPath(); g.arc(sx + (k - 1) * w * 0.18, sy - w * 0.08 - t * w * 0.25, w * (0.04 + t * 0.05), 0, Math.PI * 2); g.fill(); }
    }
    // ---- người ----
    const dw = rw * 0.55, img = lw.rider, dh = dw * img.height / img.width, draw = (x, y, ang = 0, sy2 = 1) => { g.save(); g.translate(x, y); g.rotate(ang); g.drawImage(img, -dw / 2, -dh * sy2 + (sy2 < 1 ? 0 : dh / 2), dw, dh * sy2); g.restore(); };
    if (off.pose === 'roll') draw(rx, ry - rw * 0.2 - Math.abs(Math.sin(age * 9)) * rw * 0.25 * (1 - off.u), age * 22 * side);
    else if (off.pose === 'lie') draw(rx, ry - rw * 0.12, side * Math.PI / 2);
    else if (off.pose === 'stand') draw(rx, ry - dh * 0.15, Math.sin(view.t * 18) * 0.06, 1); // phủi người
    else if (off.pose === 'run') draw(rx, ry - dh * 0.15 - Math.abs(Math.sin(age * 24)) * rw * 0.14, 0, 1);
    else if (off.pose === 'lift') draw(sx + side * w * 0.5, sy - dh * 0.1, 0, 0.82);
    else if (off.pose === 'mount' && off.u < 0.45) { const k = off.u / 0.45; draw(sx + side * w * 0.5 * (1 - k), sy - dh * 0.1 - Math.sin(Math.PI * k) * w * 0.7, 0, 1); } // nhảy lên xe
  }

  // Một xe (bot hoặc người) tại chỗ đã chiếu: x, y, scale. Ngã / bị hạ thì vẽ xe nằm + người lăn.
  function drawRacer(g, r, sx, sy, scale, clipY, lean) {
    const w = PHYS.bikeW * 1.15 * ROAD_W * scale * W / 2;
    view.pos.set(r.id, { x: sx, y: sy - w * 1.25, w, gy: sy });
    const aim = view.aim;
    if (r.fallT <= 0 && aim && !r.isPlayer && clipY > sy - 4) { // vòng nhắm dưới bánh: vàng = đối thủ gần nhất trong tầm (đòn đánh về phía này), mờ = sắp vào tầm (≤ 6 m)
      const on = aim.id === r.id, soon = !on && aim.soon.includes(r.id);
      if (on || soon) {
        const pulse = on ? 1 + Math.sin(view.t * 9) * 0.06 : 1;
        g.save(); g.lineWidth = on ? Math.max(2, w * 0.06) : Math.max(1.5, w * 0.035);
        g.strokeStyle = on ? 'rgba(250,204,21,0.95)' : 'rgba(250,204,21,0.32)'; g.fillStyle = on ? 'rgba(250,204,21,0.22)' : 'rgba(250,204,21,0.07)';
        g.beginPath(); g.ellipse(sx, sy - w * 0.06, w * 0.78 * pulse, w * 0.22 * pulse, 0, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
      }
    }
    if (r.fallT > 0) { drawFall(g, r, sx, sy, scale, clipY, w); return; }
    const blink = r.invT > 0 && Math.floor(view.t * 14) % 2 === 0;
    const lk = r.look;
    spriteAt(g, rider(lk?.jacket || r.color, lean, lk?.helmet, lk?.paint, lk?.gloves), sx, sy, w, clipY, blink ? 0.4 : 1);
    const fl = view.flash.get(r.id), fa = fl != null ? 1 - (view.t - fl) / 0.14 : 0; // chớp trắng khi trúng đòn
    if (fa > 0) spriteAt(g, rider('#ffffff', lean, '#ffffff', '#ffffff', '#ffffff'), sx, sy, w, clipY, 0.85 * fa);
    if (clipY > sy - 4) fighterFx(g, r, sx, sy, w);
    const until = view.hpShow.get(r.id); // thanh máu nhỏ trên đầu đối thủ vừa bị đánh (2 s)
    if (until != null && until > view.t && !r.isPlayer) {
      const bw = Math.max(26, Math.min(64, w * 0.9)), bx = sx - bw / 2, by = sy - w * 1.38, f = clamp(r.hp / COMBAT.hp, 0, 1);
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(bx - 1, by - 1, bw + 2, 7);
      g.fillStyle = f > 0.5 ? '#4ade80' : f > 0.25 ? '#fbbf24' : '#f87171'; g.fillRect(bx, by, bw * f, 5);
    }
    if (r.atk && r.atk.tele && r.atk.t < r.atk.tele && !r.isPlayer && w > 12) { // bot sắp đánh: dấu ! đỏ trên đầu
      const rr = clamp(w * 0.17, 9, 18);
      g.fillStyle = '#ef4444'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(sx, sy - w * 1.5, rr, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `900 ${Math.round(rr * 1.4)}px Inter, system-ui, sans-serif`; g.fillText('!', sx, sy - w * 1.5 + rr * 0.5);
    }
  }

  function render(g, race, player) {
    const track = race.track, segs = track.segs;
    g.imageSmoothingEnabled = false;
    view.pos.clear();
    const T = THEMES[race.track.id] || THEMES.coast;
    g.save();
    if (view.shakeT > 0) g.translate((Math.random() - 0.5) * view.shake, (Math.random() - 0.5) * view.shake);
    bgDraw(g, T, race.track.id);
    // Camera: lúc té bám theo NGƯỜI LÁI (lùi nhẹ, hạ thấp), tới khi chạy tới xe thì trượt về sau xe
    let fw = 0, fdz = 0, fdx = 0;
    if (player.fallT > 0) {
      const off = riderOffset(player), ph = fallPhases(player);
      fw = player.fallAge < ph.T2 ? 1 : Math.max(0, 1 - (player.fallAge - ph.T2) / (ph.T3 + 0.2 - ph.T2));
      fdz = off.dz * 0.8 * fw; fdx = off.dx * 0.6 * fw;
    }
    const camH = CAM_H * (1 - 0.18 * fw);
    const pos = Math.max(0, player.z + fdz - fw * 0.4 * SEG - PLAYER_Z), baseIdx = Math.floor(pos / SEG), base = segs[baseIdx], basePct = (pos % SEG) / SEG;
    const pSeg = segs[Math.floor((pos + PLAYER_Z) / SEG)] || base, pPct = ((pos + PLAYER_Z) % SEG) / SEG;
    const playerY = lerp(pSeg.p1.world.y, pSeg.p2.world.y, pPct);
    const camX = (player.x + fdx) * ROAD_W;
    let maxy = H, x = 0, dx = -(base.curve * basePct);
    const n1 = Math.min(DRAW, segs.length - baseIdx);
    for (let n = 0; n < n1; n++) {
      const s = segs[baseIdx + n];
      project(s.p1, camX - x, playerY + camH, pos); project(s.p2, camX - x - dx, playerY + camH, pos);
      x += dx; dx += s.curve;
      s.clip = maxy;
      if (s.p1.camera.z <= CAM_DEPTH || s.p2.screen.y >= s.p1.screen.y || s.p2.screen.y >= maxy) { s.hidden = true; continue; }
      s.hidden = false;
      const p1 = s.p1.screen, p2 = s.p2.screen, d = s.dark ? 1 : 0;
      const w1 = p1.w * s.wd, w2 = p2.w * s.wd2, r1 = w1 / 6, r2 = w2 / 6; // đoạn hẹp: mặt đường còn 70 %
      g.fillStyle = T.ground[d]; g.fillRect(0, p2.y, W, p1.y - p2.y);
      if (T.left && (s.sea || s.cliff)) poly(g, 0, p1.y, p1.x - w1 * T.leftW, p1.y, p2.x - w2 * T.leftW, p2.y, 0, p2.y, T.left[d]); // biển (hoặc vách núi) bên trái, chừa dải đệm
      poly(g, p1.x - w1 - r1, p1.y, p1.x - w1, p1.y, p2.x - w2, p2.y, p2.x - w2 - r2, p2.y, T.rumble[d]);
      poly(g, p1.x + w1 + r1, p1.y, p1.x + w1, p1.y, p2.x + w2, p2.y, p2.x + w2 + r2, p2.y, T.rumble[d]);
      poly(g, p1.x - w1, p1.y, p1.x + w1, p1.y, p2.x + w2, p2.y, p2.x - w2, p2.y, s.finish ? '#f8fafc' : T.road[d]);
      if (s.rail && T.left) { // rào chắn vực: dải thép sáng cao ~6 % bề rộng, sọc theo lát
        const xa1 = p1.x - w1 * 1.22, xa2 = p2.x - w2 * 1.22, h1 = w1 * 0.07, h2 = w2 * 0.07;
        g.fillStyle = s.dark ? '#9ca3af' : '#e5e7eb'; g.beginPath(); g.moveTo(xa1, p1.y); g.lineTo(xa1, p1.y - h1); g.lineTo(xa2, p2.y - h2); g.lineTo(xa2, p2.y); g.closePath(); g.fill();
      }
      if (s.finish) { // ô vuông đen trắng ngang đường
        for (let k = 0; k < 10; k++) if ((k + s.index) % 2) {
          const a = -1 + k * 0.2, b = a + 0.2;
          poly(g, p1.x + w1 * a, p1.y, p1.x + w1 * b, p1.y, p2.x + w2 * b, p2.y, p2.x + w2 * a, p2.y, '#111827');
        }
      } else if (!s.dark) {
        const l1 = w1 / 32, l2 = w2 / 32, lx1 = p1.x - w1 + w1 * 2 / 3, lx2 = p2.x - w2 + w2 * 2 / 3;
        for (let k = 0; k < 2; k++) poly(g, lx1 + k * w1 * 2 / 3 - l1 / 2, p1.y, lx1 + k * w1 * 2 / 3 + l1 / 2, p1.y, lx2 + k * w2 * 2 / 3 + l2 / 2, p2.y, lx2 + k * w2 * 2 / 3 - l2 / 2, p2.y, T.lane);
      }
      const fog = 1 - 1 / Math.exp((n / DRAW) * (n / DRAW) * T.fogK);
      if (fog > 0.01) { g.globalAlpha = fog; g.fillStyle = T.fog; g.fillRect(0, p2.y, W, p1.y - p2.y); g.globalAlpha = 1; }
      maxy = p1.y;
    }
    // ---- sprite (xa → gần): vật bên đường + tay đua ----
    const byIdx = new Map();
    for (const r of race.racers) if (r !== player || player.fallT > 0) { const i = Math.floor(r.z / SEG); if (i > baseIdx && i < baseIdx + n1) { (byIdx.get(i) || byIdx.set(i, []).get(i)).push(r); } }
    const trafficAt = new Map();
    for (const c of race.traffic || []) { const i = Math.floor(c.z / SEG); if (i > baseIdx && i < baseIdx + n1) (trafficAt.get(i) || trafficAt.set(i, []).get(i)).push(c); }
    for (let n = n1 - 1; n >= 0; n--) {
      const s = segs[baseIdx + n];
      if (s.hidden) continue;
      const sc = s.p1.screen.scale, sx0 = s.p1.screen.x, sy0 = s.p1.screen.y, fog = 1 - 1 / Math.exp((n / DRAW) * (n / DRAW) * T.fogK);
      for (const p of s.props) {
        let img = S[p.kind];
        if (p.knocked) img = S.knocked;
        else if (Array.isArray(img)) img = img[(p.variant | 0) % img.length]; // dừa / biển / thông / nhà / neon / vách có nhiều dạng
        spriteAt(g, img, sx0 + sc * p.off * ROAD_W * W / 2, sy0, SIZE[p.knocked ? 'knocked' : p.kind] * ROAD_W * sc * W / 2, s.clip, 1 - fog * 0.7);
        if (T.night && !p.knocked && (p.kind === 'lamp' || p.kind === 'neon') && sc * ROAD_W * W / 2 * 0.2 > 2) { // đèn đường / neon phát sáng
          const gx = sx0 + sc * p.off * ROAD_W * W / 2, gr = sc * ROAD_W * W / 2 * (p.kind === 'lamp' ? 0.34 : 0.4), gy = sy0 - sc * ROAD_W * W / 2 * (p.kind === 'lamp' ? 0.7 : 0.55);
          const rg = g.createRadialGradient(gx, gy, 0, gx, gy, gr), al = (p.kind === 'lamp' ? 0.42 : 0.32) * (1 - fog); // quầng sáng mềm
          rg.addColorStop(0, p.kind === 'lamp' ? `rgba(253,224,71,${al})` : `rgba(244,63,94,${al})`); rg.addColorStop(1, 'rgba(0,0,0,0)');
          g.globalCompositeOperation = 'lighter'; g.fillStyle = rg; g.fillRect(gx - gr, gy - gr, gr * 2, gr * 2); g.globalCompositeOperation = 'source-over';
        }
      }
      if (s.finish && s.index === Math.floor(track.finishZ / SEG)) spriteAt(g, S.finish, sx0, sy0, SIZE.finish * ROAD_W * sc * W / 2, s.clip);
      const tl = trafficAt.get(baseIdx + n);
      if (tl) for (const c of tl) { // xe cộ thường (Phố đêm): xe hơi nhìn từ sau, đèn hậu đỏ
        const pct = (c.z % SEG) / SEG, csc = lerp(s.p1.screen.scale, s.p2.screen.scale, pct), cx = lerp(s.p1.screen.x, s.p2.screen.x, pct) + csc * c.x * ROAD_W * W / 2, cy = lerp(s.p1.screen.y, s.p2.screen.y, pct);
        const cw = c.w * 1.25 * ROAD_W * csc * W / 2;
        spriteAt(g, car(c.color), cx, cy, cw, s.clip, 1 - fog * 0.6);
        if (T.night && cw > 3) { g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(239,68,68,0.35)'; g.beginPath(); g.arc(cx - cw * 0.34, cy - cw * 0.3, cw * 0.28, 0, Math.PI * 2); g.arc(cx + cw * 0.34, cy - cw * 0.3, cw * 0.28, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = 'source-over'; }
      }
      const cars = byIdx.get(baseIdx + n);
      if (cars) for (const r of cars) {
        const pct = (r.z % SEG) / SEG;
        const csc = lerp(s.p1.screen.scale, s.p2.screen.scale, pct), cx = lerp(s.p1.screen.x, s.p2.screen.x, pct) + csc * r.x * ROAD_W * W / 2, cy = lerp(s.p1.screen.y, s.p2.screen.y, pct);
        const v = view.ids.get(r.id) || { px: r.x, lean: 0 };
        v.lean = clamp(Math.round((r.x - v.px) * 90), -2, 2); v.px = r.x; view.ids.set(r.id, v);
        drawRacer(g, r, cx, cy, csc, s.clip, v.lean);
        if (n < 40 && r.fallT <= 0 && !r.isPlayer) { g.font = '700 11px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(0,0,0,0.55)'; const lw = g.measureText(r.name).width + 8; const ty = cy - (PHYS.bikeW * 1.15 * ROAD_W * csc * W / 2) * 1.1 - 6; g.fillRect(cx - lw / 2, ty - 11, lw, 14); g.fillStyle = '#fff'; g.fillText(r.name, cx, ty); }
      }
    }
    // ---- người chơi: cố định giữa màn, đặt trên mặt đường ----
    const py = HORIZON - (CAM_DEPTH / PLAYER_Z) * lerp(pSeg.p1.camera.y, pSeg.p2.camera.y, pPct) * H / 2;
    const bob = player.speed > 0 && player.fallT <= 0 ? Math.sin(view.t * 38) * (player.speed / MAX_SPEED) * 1.6 : 0;
    const want = player.fallT > 0 ? 0 : clamp(view.steer || 0, -2, 2);
    view.lean += (want - view.lean) * 0.25;
    if (player.fallT <= 0) drawRacer(g, player, W / 2, py + bob, CAM_DEPTH / PLAYER_Z, H + 100, Math.round(view.lean)); // đang té: xe và người vẽ trong vòng lặp sprite theo vị trí thật
    const am = view.aim, pp = view.pos.get(player.id);
    if (am && am.id >= 0 && pp && player.fallT <= 0) { // mũi tên chỉ phía có đối thủ để đánh
      const ax = pp.x + am.dir * pp.w * 0.85, ay = pp.gy - pp.w * 0.45, sz = clamp(pp.w * 0.16, 10, 22);
      g.fillStyle = 'rgba(250,204,21,0.95)'; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 2; g.beginPath();
      g.moveTo(ax + am.dir * sz, ay); g.lineTo(ax - am.dir * sz * 0.6, ay - sz); g.lineTo(ax - am.dir * sz * 0.6, ay + sz); g.closePath(); g.fill(); g.stroke();
    }
    if (T.night) { // ban đêm: tối dần ra rìa, sáng quanh đèn pha xe
      const lg = g.createRadialGradient(W / 2, H * 0.78, 40, W / 2, H * 0.78, 520); lg.addColorStop(0, 'rgba(0,0,18,0)'); lg.addColorStop(0.55, 'rgba(0,0,18,0.18)'); lg.addColorStop(1, 'rgba(0,0,18,0.55)');
      g.fillStyle = lg; g.fillRect(0, 0, W, H);
    }
    // chữ nổi (sát thương, HẠ!...)
    for (const f of view.floaters) {
      const age = view.t - f.t0, pos = view.pos.get(f.id);
      if (!pos || age > f.life) continue;
      g.globalAlpha = Math.min(1, (f.life - age) * 2); g.fillStyle = f.color; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 4; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.font = `900 ${f.size || 22}px Inter, system-ui, sans-serif`;
      const fy = pos.y - age * 36; g.strokeText(f.text, pos.x, fy); g.fillText(f.text, pos.x, fy); g.globalAlpha = 1;
    }
    view.floaters = view.floaters.filter((f) => view.t - f.t0 <= f.life);
    for (const f of view.fx) { // tia lửa hình sao tại chỗ đối thủ bị đánh
      const age = view.t - f.t0, pos = view.pos.get(f.id);
      if (!pos || age > 0.35) continue;
      const k = age / 0.35, R0 = pos.w * (0.25 + 0.7 * k), cx = pos.x, cy = pos.y + pos.w * 0.35;
      g.globalAlpha = 1 - k; g.strokeStyle = f.kind === 'kick' ? '#fdba74' : '#fef08a'; g.lineWidth = Math.max(2, pos.w * 0.05); g.beginPath();
      for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4 + 0.4; g.moveTo(cx + Math.cos(an) * R0 * 0.45, cy + Math.sin(an) * R0 * 0.45); g.lineTo(cx + Math.cos(an) * R0, cy + Math.sin(an) * R0); }
      g.stroke(); g.globalAlpha = 1;
    }
    view.fx = view.fx.filter((f) => view.t - f.t0 <= 0.35);
    if (view.edge && view.t - view.edge.t0 < 0.4) { // mép màn hình phía bị đánh loé đỏ
      const k = 1 - (view.t - view.edge.t0) / 0.4, x0 = view.edge.side < 0 ? 0 : W, lg = g.createLinearGradient(x0, 0, x0 + (view.edge.side < 0 ? 1 : -1) * 150, 0);
      lg.addColorStop(0, `rgba(239,68,68,${0.7 * k})`); lg.addColorStop(1, 'rgba(239,68,68,0)'); g.fillStyle = lg; g.fillRect(view.edge.side < 0 ? 0 : W - 150, 0, 150, H);
    }
    // đường gió khi chạy nhanh
    const sp = player.speed / MAX_SPEED;
    if (sp > 0.55 && player.fallT <= 0) {
      g.strokeStyle = `rgba(255,255,255,${(sp - 0.5) * 0.35})`; g.lineWidth = 2; g.beginPath();
      for (let i = 0; i < 14; i++) { const a = (i * 71 + Math.floor(view.t * 30) * 37) % W, b = HORIZON + 40 + ((i * 53 + Math.floor(view.t * 30) * 19) % (H - HORIZON - 40)); const len = 20 + sp * 60; g.moveTo(a, b); g.lineTo(a + (a - W / 2) * 0.12, b + len * 0.5); }
      g.stroke();
    }
    g.restore();
  }

  // ---- HUD ----
  function hud(g, race, player, info = {}) {
    g.textBaseline = 'alphabetic';
    const panel = (x, y, w, h) => { g.fillStyle = 'rgba(8,12,24,0.62)'; g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill(); };
    // tốc độ
    panel(18, H - 98, 170, 80);
    g.fillStyle = '#fff'; g.textAlign = 'right'; g.font = '800 46px "Courier New", monospace'; g.fillText(String(kmh(player)).padStart(3, '0'), 128, H - 46);
    g.font = '600 13px Inter, system-ui, sans-serif'; g.fillStyle = '#94a3b8'; g.textAlign = 'left'; g.fillText('km/h', 134, H - 48);
    const sp = player.speed / MAX_SPEED;
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(30, H - 34, 146, 8);
    g.fillStyle = sp > 0.85 ? '#f87171' : sp > 0.6 ? '#fbbf24' : '#4ade80'; g.fillRect(30, H - 34, 146 * Math.min(1, sp), 8);
    // máu người lái (dưới đồng hồ) + hai ô đánh J / K (sáng khi có đối thủ trong tầm, vòng hồi chiêu chạy quanh viền)
    panel(18, H - 130, 170, 28);
    const hpf = clamp(player.hp / COMBAT.hp, 0, 1);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(52, H - 121, 126, 10);
    g.fillStyle = hpf > 0.5 ? '#4ade80' : hpf > 0.25 ? '#fbbf24' : '#f87171'; g.fillRect(52, H - 121, 126 * hpf, 10);
    g.fillStyle = '#e2e8f0'; g.textAlign = 'left'; g.font = '700 11px Inter, system-ui, sans-serif'; g.fillText('MÁU', 28, H - 112);
    const aimH = view.aim || { punch: false, kick: false };
    const slot = (x, key, emoji, cdv, cdmax, lit) => {
      const ready = cdv <= 0, cx = x + 33, cy = H - 55;
      g.fillStyle = lit && ready ? 'rgba(250,204,21,0.25)' : 'rgba(8,12,24,0.66)'; g.beginPath(); g.roundRect(x, H - 88, 66, 66, 14); g.fill();
      if (!ready) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 40, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (cdv / cdmax)); g.closePath(); g.save(); g.beginPath(); g.roundRect(x, H - 88, 66, 66, 14); g.clip(); g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 40, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (cdv / cdmax)); g.closePath(); g.fill(); g.restore(); }
      g.strokeStyle = !ready ? 'rgba(255,255,255,0.2)' : lit ? '#facc15' : 'rgba(255,255,255,0.3)'; g.lineWidth = lit && ready ? 3.5 : 2; g.beginPath(); g.roundRect(x, H - 88, 66, 66, 14); g.stroke();
      if (!ready) { g.strokeStyle = '#94a3b8'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 36, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - cdv / cdmax)); g.stroke(); } // vòng hồi chiêu chạy quanh ô
      g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = '26px sans-serif'; g.globalAlpha = lit || !ready ? 1 : 0.55; g.fillText(emoji, cx, cy + 9); g.globalAlpha = 1;
      g.fillStyle = lit && ready ? '#fde68a' : '#cbd5e1'; g.font = '800 12px Inter, system-ui, sans-serif'; g.textAlign = 'left'; g.fillText(key, x + 7, H - 73);
    };
    slot(W - 160, 'J', '👊', player.cd?.punch ?? 0, COMBAT.punch.cd, aimH.punch);
    slot(W - 86, 'K', '🦶', player.cd?.kick ?? 0, COMBAT.kick.cd, aimH.kick);
    // hạng + thời gian
    const rank = rankOf(race, player);
    panel(18, 18, 130, 64);
    g.fillStyle = '#facc15'; g.textAlign = 'left'; g.font = '800 40px Inter, system-ui, sans-serif'; g.fillText(String(rank), 32, 62);
    g.fillStyle = '#e2e8f0'; g.font = '700 18px Inter, system-ui, sans-serif'; g.fillText(`/ ${race.racers.length}`, 62 + (rank > 9 ? 12 : 0), 62);
    g.fillStyle = '#94a3b8'; g.font = '600 11px Inter, system-ui, sans-serif'; g.fillText('HẠNG', 32, 32);
    const tm = race.phase === 'go' || race.playerDone ? (player.finishT ?? race.t) : 0;
    panel(W / 2 - 62, 18, 124, 36);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 22px "Courier New", monospace'; g.fillText(fmtTime(tm), W / 2, 44);
    // tiến độ: thanh ngang có chấm từng xe
    panel(W - 280, 18, 262, 44);
    const bx = W - 262, bw = 226, by = 46;
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(bx, by - 2, bw, 4);
    g.fillStyle = '#f8fafc'; g.fillRect(bx + bw - 2, by - 8, 3, 16);
    for (const r of race.racers) { if (r === player) continue; g.fillStyle = r.color; g.beginPath(); g.arc(bx + bw * racePct(race, r), by, 4, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.arc(bx + bw * racePct(race, player), by, 6, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#94a3b8'; g.textAlign = 'left'; g.font = '600 11px Inter, system-ui, sans-serif'; g.fillText(`ĐƯỜNG ${info.trackName || ''}`, bx, 32);
    // đếm ngược / thông báo
    g.textAlign = 'center';
    if (race.phase === 'count') {
      const n = Math.ceil(race.countT);
      const frac = race.countT - Math.floor(race.countT);
      g.fillStyle = `rgba(255,255,255,${0.4 + frac * 0.6})`; g.font = `900 ${110 + frac * 40}px Inter, system-ui, sans-serif`; g.fillText(String(Math.max(1, n)), W / 2, H / 2 - 20);
    } else if (info.goT > 0) {
      g.fillStyle = `rgba(74,222,128,${Math.min(1, info.goT * 1.2)})`; g.font = '900 120px Inter, system-ui, sans-serif'; g.fillText('XUẤT PHÁT!', W / 2, H / 2 - 20);
    }
    if (player.fallT > 0) {
      const total = player.ko ? COMBAT.koT : PHYS.fallSec;
      g.fillStyle = '#fca5a5'; g.font = '800 54px Inter, system-ui, sans-serif'; g.fillText(player.ko ? 'BỊ HẠ!' : 'NGÃ XE!', W / 2, H / 2 - 40);
      g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(W / 2 - 100, H / 2 - 22, 200, 8); g.fillStyle = '#fca5a5'; g.fillRect(W / 2 - 100, H / 2 - 22, 200 * (1 - player.fallT / total), 8);
      g.fillStyle = '#e2e8f0'; g.font = '600 15px Inter, system-ui, sans-serif'; g.fillText(player.ko ? 'đang gượng dậy…' : 'đang dựng lại xe…', W / 2, H / 2 + 8);
    }
    if (info.toast && info.toastT > 0) { g.globalAlpha = Math.min(1, info.toastT * 2); g.fillStyle = '#fde68a'; g.font = '800 26px Inter, system-ui, sans-serif'; g.fillText(info.toast, W / 2, 110); g.globalAlpha = 1; }
    if (race.playerDone) { g.fillStyle = '#facc15'; g.font = '900 72px Inter, system-ui, sans-serif'; g.fillText('VỀ ĐÍCH!', W / 2, H / 2 - 20); }
  }

  return { render, hud, view, S };
}

export function fmtTime(sec) {
  if (sec == null || !Number.isFinite(sec)) return '--:--.-';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}
