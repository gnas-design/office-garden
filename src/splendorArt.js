// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Minh hoạ SVG kiểu hoạt hình dễ thương cho Splendor (không dùng ảnh ngoài).
// - cardArt(bonus, tier): nhân vật chibi cầm viên đá: cấp I thợ mỏ, cấp II thương nhân đi thuyền, cấp III thợ kim hoàn hoàng gia.
// - nobleArt(id): chân dung quý tộc chibi, mỗi quý tộc một kiểu mũ / tóc / màu áo.
import { COLOR_INFO } from './splendorData.js';

const SKINS = ['#f5d3b5', '#e8b98a', '#d9a477', '#c99468', '#a5714e'];
const HAIRS = ['#1a1a1a', '#5a3825', '#c28e4e', '#e6c27a', '#9ca3af', '#b23a48'];
const seeded = (n) => { let x = (n * 9301 + 49297) % 233280; return () => (x = (x * 9301 + 49297) % 233280) / 233280; };

// Viên đá cắt theo màu (toạ độ quanh gốc 0,0, bán kính ~10).
const GEM = { // trắng / đen tam giác ngược chiều, xanh / lục / đỏ tròn khác vân (cùng hình với chip CSS .gem trong styles.css)
  w: '<polygon points="0,-11 10,9 -10,9"/><path d="M-4 -1 L0 7 L4 -1" class="ln"/>',
  b: '<circle r="10"/><circle r="5" class="ln"/>',
  g: '<circle r="10"/><path d="M-5 -3 L5 -3 M-5 3 L5 3" class="ln"/>',
  r: '<circle r="10"/><path d="M-5 0 L5 0 M0 -5 L0 5" class="ln"/>',
  k: '<polygon points="0,11 10,-9 -10,-9"/><path d="M-4 1 L0 -7 L4 1" class="ln"/>',
};
// Viền viên đá đổi theo màu: kim cương (sáng) cần viền tối, onyx (tối) cần viền sáng, nếu không hai màu này chìm vào tranh.
const GEM_EDGE = { w: '#223047', b: 'rgba(255,255,255,0.85)', g: 'rgba(255,255,255,0.85)', r: 'rgba(255,255,255,0.85)', k: '#e2e8f0' };
const GEM_LINE = { w: 'rgba(34,48,71,0.6)', k: 'rgba(226,232,240,0.6)' };
const gemAt = (c, x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})" class="gm" style="--g:${COLOR_INFO[c].hex};--s:${GEM_EDGE[c]};--l:${GEM_LINE[c] ?? 'rgba(255,255,255,0.7)'}">${GEM[c]}<ellipse cx="-3" cy="-4" rx="2.5" ry="1.4" class="sh"/></g>`;

// Nhân vật chibi: đầu to, mắt to, má hồng. Trả về các mảnh để ghép mũ / phụ kiện.
function chibi({ x, y, skin, hair, shirt, hat = '', extra = '', scale = 1, face = 'smile' }) {
  const mouth = face === 'smile' ? `<path d="M-4 9 Q0 13 4 9" class="ln2"/>` : face === 'open' ? `<ellipse cy="10" rx="3" ry="2.2" fill="#7f1d1d"/>` : `<path d="M-3 10 L3 10" class="ln2"/>`;
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <path d="M-14 22 Q-16 44 -10 46 L10 46 Q16 44 14 22 Q0 16 -14 22Z" fill="${shirt}"/>
    <ellipse cy="46" rx="13" ry="3" fill="rgba(0,0,0,0.12)"/>
    <circle r="17" fill="${skin}"/>
    <path d="M-17 -2 Q-17 -19 0 -19 Q17 -19 17 -2 Q10 -9 0 -8 Q-10 -9 -17 -2Z" fill="${hair}"/>
    <circle cx="-6" cy="2" r="2.6" fill="#1f2330"/><circle cx="6" cy="2" r="2.6" fill="#1f2330"/>
    <circle cx="-5" cy="1" r="0.9" fill="#fff"/><circle cx="7" cy="1" r="0.9" fill="#fff"/>
    <circle cx="-10" cy="7" r="2.6" fill="rgba(244,114,182,0.45)"/><circle cx="10" cy="7" r="2.6" fill="rgba(244,114,182,0.45)"/>
    ${mouth}${hat}${extra}</g>`;
}

const HATS = {
  helmet: (c) => `<path d="M-18 -4 Q-18 -22 0 -22 Q18 -22 18 -4 Z" fill="${c}"/><rect x="-19" y="-6" width="38" height="4" rx="2" fill="${c}"/><circle cy="-13" r="3.5" fill="#fde68a" stroke="#f59e0b"/>`,
  sailor: (c) => `<path d="M-16 -8 Q0 -16 16 -8 L18 -3 L-18 -3 Z" fill="${c}"/><rect x="-18" y="-4" width="36" height="3" fill="#1e3a8a"/><circle cy="-12" r="2" fill="#fff"/>`,
  crown: (c) => `<path d="M-14 -8 L-14 -22 L-7 -14 L0 -24 L7 -14 L14 -22 L14 -8 Z" fill="${c}" stroke="#b45309"/><circle cx="-7" cy="-9" r="2" fill="#ef4444"/><circle cx="7" cy="-9" r="2" fill="#3b82f6"/><circle cy="-9" r="2" fill="#22c55e"/>`,
  tiara: (c) => `<path d="M-12 -10 L-8 -18 L-3 -11 L0 -20 L3 -11 L8 -18 L12 -10 Z" fill="${c}"/><circle cy="-17" r="2" fill="#f472b6"/>`,
  beret: (c) => `<ellipse cx="2" cy="-14" rx="17" ry="7" fill="${c}"/><circle cx="1" cy="-20" r="2" fill="${c}"/>`,
  turban: (c) => `<path d="M-17 -6 Q-17 -24 0 -24 Q17 -24 17 -6 Z" fill="${c}"/><path d="M-17 -8 Q0 -2 17 -8" class="ln2"/><circle cy="-16" r="3" fill="#fde68a"/>`,
  mitre: (c) => `<path d="M-10 -8 L0 -30 L10 -8 Z" fill="${c}" stroke="#b45309"/><path d="M0 -28 L0 -8 M-6 -18 L6 -18" class="ln2"/>`,
  topHat: (c) => `<rect x="-11" y="-30" width="22" height="22" rx="2" fill="${c}"/><rect x="-16" y="-10" width="32" height="4" rx="2" fill="${c}"/><rect x="-11" y="-14" width="22" height="3" fill="#ef4444"/>`,
  hennin: (c) => `<path d="M-6 -8 L2 -34 L10 -8 Z" fill="${c}"/><path d="M2 -34 Q14 -30 18 -16" fill="none" stroke="#fff" stroke-width="1.5"/>`,
  wreath: () => `<path d="M-15 -8 Q0 -14 15 -8" fill="none" stroke="#22c55e" stroke-width="4" stroke-linecap="round"/><circle cx="-8" cy="-11" r="2" fill="#4ade80"/><circle cx="8" cy="-11" r="2" fill="#4ade80"/>`,
};
const EXTRAS = {
  ruff: `<ellipse cy="17" rx="16" ry="4" fill="#fff" stroke="#e2e8f0"/>`,
  beard: `<path d="M-9 8 Q0 22 9 8 Q0 14 -9 8Z" fill="#9ca3af"/>`,
  mustache: `<path d="M-7 8 Q-3 5 0 8 Q3 5 7 8 Q3 10 0 8 Q-3 10 -7 8Z" fill="#5a3825"/>`,
  glasses: `<circle cx="-6" cy="2" r="4.5" fill="none" stroke="#1f2330" stroke-width="1.2"/><circle cx="6" cy="2" r="4.5" fill="none" stroke="#1f2330" stroke-width="1.2"/>`,
  necklace: `<path d="M-8 20 Q0 28 8 20" fill="none" stroke="#fde68a" stroke-width="1.6"/><circle cy="27" r="2.5" fill="#ef4444"/>`,
  scepter: `<rect x="16" y="2" width="2.5" height="40" fill="#fde68a"/><circle cx="17" cy="0" r="4" fill="#f472b6" stroke="#fde68a"/>`,
  fan: `<path d="M-30 30 L-18 16 L-14 32 Z" fill="#f9a8d4" stroke="#be185d"/>`,
};

export const STYLE = `
  .gm { fill: var(--g); stroke: var(--s, rgba(255,255,255,0.85)); stroke-width: 1.2; }
  .gm .ln { fill: none; stroke: var(--l, rgba(255,255,255,0.7)); stroke-width: 0.9; }
  .gm .sh { fill: rgba(255,255,255,0.8); stroke: none; }
  .ln2 { fill: none; stroke: #1f2330; stroke-width: 1.4; stroke-linecap: round; }
  .w1 { fill: none; stroke: rgba(255,255,255,0.7); stroke-width: 2; stroke-linecap: round; }`;

// ---- Thẻ phát triển ----
export function cardArt(bonus, tier) {
  const g = COLOR_INFO[bonus].hex;
  let scene = '', body;
  if (tier === 1) {
    // Thợ mỏ trong hang: mũ bảo hộ có đèn, cuốc, đá lấp lánh trên vách.
    scene = `<rect width="100" height="100" fill="#3f2a1e"/><path d="M0 100 L0 40 Q20 10 50 22 Q80 8 100 40 L100 100 Z" fill="#5b3d2a"/>
      <path d="M0 100 L0 70 Q50 55 100 70 L100 100 Z" fill="#7c5236"/>
      ${gemAt(bonus, 18, 46, 0.6)}${gemAt(bonus, 84, 38, 0.5)}${gemAt(bonus, 70, 62, 0.45)}
      <path d="M72 92 L88 76 M86 74 l6 4 l-4 6" class="ln2" stroke="#9ca3af" stroke-width="3"/>`;
    body = chibi({ x: 46, y: 50, skin: SKINS[1], hair: '#5a3825', shirt: '#b45309', hat: HATS.helmet('#facc15'), scale: 0.95, extra: gemAt(bonus, 22, 30, 0.9) });
  } else if (tier === 2) {
    // Thương nhân trên thuyền buôn, sóng biển, rương đá.
    scene = `<rect width="100" height="100" fill="#bae6fd"/><circle cx="78" cy="18" r="9" fill="#fde68a"/>
      <path d="M0 100 L0 70 Q25 62 50 70 Q75 78 100 70 L100 100 Z" fill="#38bdf8"/><path d="M0 100 L0 84 Q25 76 50 84 Q75 92 100 84 L100 100 Z" fill="#0ea5e9"/>
      <path d="M14 76 Q50 94 86 76 L80 92 L20 92 Z" fill="#92400e"/><rect x="48" y="30" width="3" height="48" fill="#78350f"/><path d="M51 32 L80 52 L51 56 Z" fill="#fff"/>
      <rect x="60" y="64" width="18" height="12" rx="2" fill="#78350f"/>${gemAt(bonus, 69, 62, 0.5)}`;
    body = chibi({ x: 36, y: 44, skin: SKINS[2], hair: '#1a1a1a', shirt: '#1e3a8a', hat: HATS.sailor('#fff'), scale: 0.85, extra: gemAt(bonus, -20, 28, 0.9) });
  } else {
    // Kim hoàn hoàng gia: rèm nhung, bệ đá, vương miện.
    scene = `<rect width="100" height="100" fill="#4c1d95"/><path d="M0 0 Q14 50 0 100 L22 100 Q30 50 22 0Z" fill="#7c3aed"/><path d="M100 0 Q86 50 100 100 L78 100 Q70 50 78 0Z" fill="#7c3aed"/>
      <rect x="28" y="74" width="44" height="26" rx="3" fill="#d6cfc4"/><rect x="32" y="70" width="36" height="6" rx="2" fill="#fde68a"/>
      ${gemAt(bonus, 50, 62, 1.1)}<path d="M40 54 L60 54 M50 44 L50 46" class="w1"/>`;
    body = chibi({ x: 50, y: 40, skin: SKINS[0], hair: '#c28e4e', shirt: '#be123c', hat: HATS.crown('#fde68a'), scale: 0.78, extra: EXTRAS.ruff + EXTRAS.necklace });
    body = `<g transform="translate(0 -14)">${body}</g>`;
  }
  return `<svg viewBox="0 0 100 100" class="art" style="--g:${g}"><style>${STYLE}</style>${scene}${body}</svg>`;
}

// ---- Quý tộc ----
const NOBLE_LOOKS = [
  { hat: 'crown', hc: '#fde68a', shirt: '#be123c', extra: ['ruff', 'beard'], bg: '#fecaca' },
  { hat: 'tiara', hc: '#fde68a', shirt: '#db2777', extra: ['necklace'], bg: '#fbcfe8', hair: 3 },
  { hat: 'turban', hc: '#0ea5e9', shirt: '#0369a1', extra: ['mustache'], bg: '#bae6fd', skin: 3 },
  { hat: 'mitre', hc: '#fff', shirt: '#7c3aed', extra: ['glasses'], bg: '#ddd6fe', hair: 4 },
  { hat: 'topHat', hc: '#1f2330', shirt: '#111827', extra: ['mustache', 'glasses'], bg: '#e5e7eb' },
  { hat: 'hennin', hc: '#f472b6', shirt: '#9d174d', extra: ['necklace'], bg: '#fce7f3', hair: 2 },
  { hat: 'beret', hc: '#16a34a', shirt: '#166534', extra: ['beard'], bg: '#bbf7d0', hair: 1 },
  { hat: 'wreath', hc: '', shirt: '#f59e0b', extra: ['fan'], bg: '#fef3c7', hair: 3, skin: 1 },
  { hat: 'crown', hc: '#e5e7eb', shirt: '#1d4ed8', extra: ['scepter'], bg: '#dbeafe', hair: 5, skin: 2 },
  { hat: 'tiara', hc: '#a78bfa', shirt: '#4c1d95', extra: ['ruff', 'glasses'], bg: '#ede9fe', hair: 0, skin: 4 },
];
export function nobleArt(id) {
  const look = NOBLE_LOOKS[(id - 300) % NOBLE_LOOKS.length];
  const rnd = seeded(id);
  const skin = SKINS[look.skin ?? Math.floor(rnd() * SKINS.length)];
  const hair = HAIRS[look.hair ?? Math.floor(rnd() * HAIRS.length)];
  const body = chibi({ x: 50, y: 48, skin, hair, shirt: look.shirt, hat: HATS[look.hat](look.hc), extra: look.extra.map((e) => EXTRAS[e]).join(''), scale: 1.05 });
  // Khung tròn vàng dát hai lớp (gradient riêng từng quý tộc để id không trùng khi nhiều SVG nằm chung trang).
  const g = `ng${id}`;
  return `<svg viewBox="0 0 100 100" class="noble-art"><style>${STYLE}</style><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffbeb"/><stop offset="0.35" stop-color="#fbbf24"/><stop offset="0.7" stop-color="#b45309"/><stop offset="1" stop-color="#fde68a"/></linearGradient></defs><circle cx="50" cy="50" r="46" fill="${look.bg}"/>${body}<circle cx="50" cy="50" r="46" fill="none" stroke="url(#${g})" stroke-width="5"/><circle cx="50" cy="50" r="42.5" fill="none" stroke="#78350f" stroke-opacity="0.45" stroke-width="1"/></svg>`;
}
