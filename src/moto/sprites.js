// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Sprite pixel-art vẽ bằng code lúc nạp (không ảnh ngoài): xe + người lái nhìn từ sau, cây dừa, cột đèn, biển, nhà, đá, nón, thùng.
const mk = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  return c;
};
const R = (g, color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); const f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };

// Xe + người lái nhìn từ sau, 32×30 điểm. lean: −2..2 (nghiêng người), pose: 'ride' | 'duck'
export function riderSprite(color = '#22c55e', lean = 0, helmet = '#f8fafc', paint = null, gloves = '#111827') {
  paint = paint || color;
  return mk(32, 30, (g) => {
    const L = lean * 1.5;
    R(g, '#0b0b0f', 13, 18, 6, 12);              // lốp sau
    R(g, '#22252e', 14, 19, 4, 10);
    R(g, '#4b5563', 15, 20, 2, 7);               // bánh sau (vành)
    R(g, shade(paint, 0.7), 11 + L * 0.3, 15, 10, 5); // chắn bùn / thân xe (màu sơn xe)
    R(g, paint, 12 + L * 0.3, 14, 8, 4);
    R(g, '#ef4444', 14 + L * 0.3, 17, 4, 2);     // đèn hậu
    R(g, '#9ca3af', 9 + L * 0.2, 22, 2, 3);      // ống xả trái
    R(g, '#9ca3af', 21 + L * 0.2, 22, 2, 3);
    // người lái: thân, tay, mũ
    const bx = 16 + L;
    R(g, shade(color, 0.55), bx - 5, 7, 10, 9);  // áo
    R(g, color, bx - 4, 7, 8, 7);
    R(g, '#1e293b', bx - 4, 15, 3, 5);           // chân
    R(g, '#1e293b', bx + 1, 15, 3, 5);
    R(g, shade(color, 0.8), bx - 8, 8, 4, 3);    // tay
    R(g, shade(color, 0.8), bx + 4, 8, 4, 3);
    R(g, gloves, bx - 9, 10, 3, 3);              // găng
    R(g, gloves, bx + 6, 10, 3, 3);
    R(g, helmet, bx - 3, 1, 6, 6);               // mũ
    R(g, '#cbd5e1', bx - 3, 5, 6, 2);
    R(g, helmet === '#111827' ? '#475569' : color, bx - 1, 1, 2, 4); // sọc mũ
  });
}
// Người ngã: nằm dài (xe nằm riêng, người lăn riêng)
export const bikeLying = (color = '#22c55e') => mk(32, 16, (g) => {
  R(g, '#0b0b0f', 2, 6, 5, 8); R(g, '#0b0b0f', 25, 6, 5, 8);
  R(g, shade(color, 0.7), 6, 6, 20, 6); R(g, color, 8, 5, 16, 4); R(g, '#9ca3af', 24, 11, 6, 2); R(g, '#ef4444', 5, 8, 2, 2);
});
export const riderTumble = (color = '#22c55e', helmet = '#f8fafc', gloves = '#111827') => mk(16, 20, (g) => {
  R(g, helmet, 5, 0, 6, 6); R(g, color, 4, 6, 8, 8); R(g, '#1e293b', 4, 14, 3, 6); R(g, '#1e293b', 9, 14, 3, 6); R(g, shade(color, 0.8), 1, 6, 3, 3); R(g, shade(color, 0.8), 12, 6, 3, 3);
});

export function makeSprites() {
  const S = {};
  S.palm = mk(40, 72, (g) => {
    R(g, '#7c4a1e', 18, 28, 4, 44); R(g, '#5b3510', 20, 30, 2, 42);
    for (let i = 0; i < 6; i++) R(g, '#7c4a1e', 17 + (i % 2) * 2, 34 + i * 7, 5, 1);
    const frond = (dx, dy, w, len, col) => { for (let k = 0; k < len; k++) R(g, col, 20 + dx * k * 0.9, 26 + dy * k * 0.8 + (k * k) * 0.035, w, 2); };
    for (const [dx, dy] of [[-1, -0.3], [1, -0.3], [-1.2, 0.4], [1.2, 0.4], [-0.5, -0.9], [0.5, -0.9], [0, -1]]) frond(dx, dy, 3, 16, '#15803d');
    for (const [dx, dy] of [[-1, -0.3], [1, -0.3], [-0.5, -0.9], [0.5, -0.9]]) frond(dx, dy, 2, 11, '#22c55e');
    R(g, '#a16207', 18, 27, 3, 3); R(g, '#a16207', 22, 28, 3, 3);
  });
  S.lamp = mk(14, 70, (g) => { R(g, '#374151', 6, 8, 3, 62); R(g, '#374151', 2, 6, 11, 3); R(g, '#fde68a', 1, 8, 4, 3); R(g, '#1f2937', 4, 66, 7, 4); });
  const signKinds = [['#f43f5e', 'QUÁN'], ['#0ea5e9', 'BIỂN'], ['#f59e0b', 'XĂNG']];
  S.sign = signKinds.map(([col, txt]) => mk(60, 56, (g) => {
    R(g, '#374151', 8, 20, 4, 36); R(g, '#374151', 48, 20, 4, 36);
    R(g, '#111827', 2, 2, 56, 24); R(g, col, 4, 4, 52, 20);
    R(g, 'rgba(255,255,255,0.9)', 8, 8, 44, 3); R(g, 'rgba(255,255,255,0.55)', 8, 14, 30, 3);
    g.fillStyle = '#fff'; g.font = 'bold 8px sans-serif'; g.textAlign = 'right'; g.fillText(txt, 54, 21);
  }));
  S.house = mk(90, 70, (g) => {
    R(g, '#fef3c7', 4, 24, 82, 46); R(g, '#fde68a', 4, 24, 82, 6);
    R(g, '#b45309', 0, 14, 90, 12); R(g, '#92400e', 8, 8, 74, 8);
    R(g, '#7dd3fc', 12, 36, 16, 14); R(g, '#7dd3fc', 62, 36, 16, 14); R(g, '#78350f', 38, 42, 16, 28); R(g, '#fff', 12, 43, 16, 2);
  });
  S.hut = mk(70, 56, (g) => {
    R(g, '#d6b15a', 8, 28, 54, 28); R(g, '#a16207', 0, 16, 70, 4);
    for (let i = 0; i < 10; i++) R(g, '#ca8a04', 4 + i * 6, 18 - (i % 2), 5, 12 + (i % 3));
    R(g, '#78350f', 28, 36, 14, 20);
  });
  S.bush = mk(36, 24, (g) => { R(g, '#166534', 2, 8, 32, 16); R(g, '#15803d', 6, 2, 24, 12); R(g, '#22c55e', 10, 4, 8, 4); R(g, '#f43f5e', 22, 12, 3, 3); R(g, '#facc15', 12, 14, 3, 3); });
  S.rock = mk(40, 28, (g) => { R(g, '#6b7280', 3, 10, 34, 18); R(g, '#9ca3af', 8, 4, 22, 12); R(g, '#d1d5db', 12, 4, 8, 4); R(g, '#4b5563', 20, 18, 16, 10); });
  S.cone = mk(20, 26, (g) => { R(g, '#f97316', 8, 2, 4, 4); R(g, '#f97316', 6, 6, 8, 6); R(g, '#fff', 6, 8, 8, 2); R(g, '#f97316', 4, 12, 12, 8); R(g, '#fff', 4, 15, 12, 2); R(g, '#1f2937', 1, 20, 18, 5); });
  S.barrel = mk(24, 30, (g) => { R(g, '#991b1b', 3, 2, 18, 26); R(g, '#dc2626', 5, 2, 14, 26); R(g, '#fde047', 3, 8, 18, 3); R(g, '#fde047', 3, 18, 18, 3); R(g, '#7f1d1d', 3, 0, 18, 3); R(g, '#7f1d1d', 3, 27, 18, 3); });
  S.knocked = mk(26, 12, (g) => { R(g, 'rgba(0,0,0,0.25)', 0, 8, 26, 4); R(g, '#f97316', 3, 3, 20, 6); });
  S.finish = mk(200, 60, (g) => { // cổng đích
    R(g, '#e5e7eb', 4, 0, 8, 60); R(g, '#e5e7eb', 188, 0, 8, 60); R(g, '#111827', 0, 0, 200, 22);
    for (let x = 0; x < 200; x += 10) for (let y = 0; y < 20; y += 10) R(g, ((x / 10 + y / 10) % 2) ? '#fff' : '#111827', x, y + 1, 10, 10);
    g.fillStyle = '#facc15'; g.font = 'bold 12px sans-serif'; g.textAlign = 'center'; g.fillText('ĐÍCH', 100, 36);
  });
  S.pine = [0, 1].map((v) => mk(34, 76, (g) => {
    R(g, '#5b3a1a', 15, 56, 4, 20);
    const tiers = v ? [[3, 56, 28, 14], [6, 40, 22, 18], [9, 24, 16, 18], [12, 8, 10, 18]] : [[2, 58, 30, 12], [5, 44, 24, 16], [8, 30, 18, 16], [11, 16, 12, 16], [13, 4, 8, 14]];
    tiers.forEach(([x, y, w, h], i) => { R(g, i % 2 ? '#14532d' : '#166534', x + (28 - w) / 2 - 3 + 3, y, w + 6, h); R(g, '#22c55e', x + 5, y, Math.max(2, w - 4), 2); });
    R(g, '#f8fafc', 12, 4, 10, 3);
  }));
  S.building = [['#1e293b', '#fde68a'], ['#312e81', '#7dd3fc'], ['#3f2a2a', '#fbbf24']].map(([wall, lit], v) => mk(80, 150 - v * 18, (g, w, h) => {
    R(g, wall, 4, 6, 72, h - 6); R(g, '#0f172a', 2, 2, 76, 6);
    for (let y = 14; y < h - 14; y += 12) for (let x = 10; x < 68; x += 12) R(g, ((x * 7 + y * 3 + v) % 5 < 3) ? lit : '#0b1020', x, y, 7, 7);
    R(g, '#0b1020', 34, h - 12, 12, 12);
  }));
  S.neon = [['#f43f5e', 'QUÁN'], ['#22d3ee', 'BAR'], ['#a3e635', 'GAME']].map(([col, txt]) => mk(56, 60, (g) => {
    R(g, '#1f2937', 26, 28, 4, 32); R(g, '#0b1020', 2, 2, 52, 28); R(g, col, 4, 4, 48, 24); R(g, 'rgba(255,255,255,0.35)', 6, 6, 44, 4);
    g.fillStyle = '#fff'; g.font = 'bold 12px sans-serif'; g.textAlign = 'center'; g.fillText(txt, 28, 24);
  }));
  S.signpost = mk(18, 56, (g) => { R(g, '#6b7280', 8, 12, 3, 44); R(g, '#f8fafc', 1, 2, 16, 14); R(g, '#dc2626', 3, 4, 12, 10); R(g, '#f8fafc', 5, 8, 8, 2); });
  S.cliff = [0, 1].map((v) => mk(120, 90, (g) => {
    g.fillStyle = '#5b6168'; g.beginPath(); g.moveTo(0, 90); g.lineTo(8, 40 + v * 12); g.lineTo(30, 14 + v * 10); g.lineTo(52, 30); g.lineTo(78, 6 + v * 14); g.lineTo(104, 36); g.lineTo(120, 90); g.fill();
    g.fillStyle = '#7b828a'; g.beginPath(); g.moveTo(30, 14 + v * 10); g.lineTo(52, 30); g.lineTo(46, 90); g.lineTo(24, 90); g.fill();
    R(g, '#2f5d3a', 20, 10 + v * 8, 14, 5); R(g, '#e5e7eb', 74, 6 + v * 14, 10, 4);
  }));
  // Biển chevron báo trước cua: [rẽ trái vàng, rẽ phải vàng, rẽ trái đỏ, rẽ phải đỏ]
  S.chev = [[-1, '#facc15', '#111827'], [1, '#facc15', '#111827'], [-1, '#ef4444', '#ffffff'], [1, '#ef4444', '#ffffff']].map(([dir, bg, fg]) => mk(34, 44, (g) => {
    R(g, '#6b7280', 15, 20, 4, 24); R(g, '#111827', 2, 2, 30, 24); R(g, bg, 4, 4, 26, 20);
    g.fillStyle = fg; for (const ox of [0, 8]) { g.beginPath(); const cx = 17 - dir * 4 + dir * ox - dir * 4; g.moveTo(cx - dir * 5, 7); g.lineTo(cx + dir * 4, 14); g.lineTo(cx - dir * 5, 21); g.lineTo(cx - dir * 5 + dir * 4, 21); g.lineTo(cx + dir * 4 - dir * 0, 14); g.lineTo(cx - dir * 5 + dir * 4, 7); g.closePath(); g.fill(); }
  }));
  S.rider = {};
  return S;
}

// Bộ xe nhiều màu: cache theo (màu áo, nghiêng, mũ, sơn, găng) để không tạo canvas mỗi khung.
const cache = new Map();
export function rider(color, lean = 0, helmet, paint, gloves) {
  const k = `${color}|${lean}|${helmet || ''}|${paint || ''}|${gloves || ''}`;
  let c = cache.get(k);
  if (!c) { c = riderSprite(color, lean, helmet, paint, gloves); cache.set(k, c); }
  return c;
}
const lyingCache = new Map();
export function lying(paint, jacket, helmet, gloves) {
  const k = `${paint}|${jacket}|${helmet || ''}|${gloves || ''}`;
  let c = lyingCache.get(k);
  if (!c) { c = { bike: bikeLying(paint), rider: riderTumble(jacket, helmet, gloves) }; lyingCache.set(k, c); }
  return c;
}
// Xe hơi nhìn từ sau (xe cộ thường ở Phố đêm), cache theo màu.
const carCache = new Map();
export function car(color) {
  let c = carCache.get(color);
  if (!c) c = mk(46, 30, (g) => {
    R(g, '#0b0b0f', 3, 24, 8, 6); R(g, '#0b0b0f', 35, 24, 8, 6);
    R(g, shade(color, 0.7), 2, 12, 42, 14); R(g, color, 4, 10, 38, 12); R(g, '#1e293b', 9, 3, 28, 10); R(g, '#7dd3fc', 11, 5, 24, 6); R(g, 'rgba(255,255,255,0.35)', 12, 5, 8, 2);
    R(g, '#ef4444', 4, 18, 8, 4); R(g, '#ef4444', 34, 18, 8, 4); R(g, '#f8fafc', 18, 20, 10, 4);
  });
  carCache.set(color, c);
  return c;
}
// Xe không người lái nhìn từ sau (lúc dựng xe lên), cache theo màu sơn.
const bikeCache = new Map();
export function bikeOnly(paint) {
  let c = bikeCache.get(paint);
  if (!c) c = mk(32, 30, (g) => {
    R(g, '#0b0b0f', 13, 18, 6, 12); R(g, '#22252e', 14, 19, 4, 10); R(g, '#4b5563', 15, 20, 2, 7);
    R(g, shade(paint, 0.7), 11, 15, 10, 5); R(g, paint, 12, 14, 8, 4); R(g, '#ef4444', 14, 17, 4, 2);
    R(g, '#9ca3af', 9, 22, 2, 3); R(g, '#9ca3af', 21, 22, 2, 3);
    R(g, '#374151', 7, 10, 18, 2); R(g, '#111827', 5, 9, 3, 4); R(g, '#111827', 24, 9, 3, 4); R(g, '#e5e7eb', 14, 11, 4, 3); // ghi đông, gương
  });
  bikeCache.set(paint, c);
  return c;
}
export function clearSpriteCache() { cache.clear(); lyingCache.clear(); carCache.clear(); bikeCache.clear(); }
