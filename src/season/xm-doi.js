// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 💞 Đồ đôi Noel (mockup noel/11-do-doi-noel.png).
// 7 cặp (nam ↔ nữ). Hai người mặc hai bộ của cùng một cặp, đứng cách nhau ≤ 2 m → chip "💞 Đồ đôi" + tim bay trên đầu mỗi người;
// lần đầu ghép đôi trong ngày: toast; photobooth lúc này có khung viền tim.
// Tính ở MÁY mỗi người: trang phục người khác = avatar.outfit đã có trong hồ sơ (people), vị trí = vị trí relay sẵn có. Relay 0 tin, Convex 0 câu.
// Chunk nhỏ, chỉ nạp khi trong văn phòng có người mặc trang phục Noel (main.js). Bảng cặp dùng chung với cửa hàng (xmas-shop.js: nhãn "Có bản đôi").
export const XM_DOI = [
  ['xm-onggia', 'xm-bagia'], ['xm-daxam', 'xm-mangto'], ['xm-vestdo', 'xm-vaynoel'], ['xm-hoangtu', 'xm-congchua'],
  ['xm-thiensu', 'xm-thienthan'], ['xm-truotnam', 'xm-truotbang'], ['xm-vestnhung', 'xm-damnhung'],
];
const MATE = new Map(XM_DOI.flatMap(([a, b]) => [[a, b], [b, a]]));
/** Bộ đôi của id (hoặc null). */
export const duoOf = (id) => MATE.get(id) || null;
export const DUO_R = 2; // m
/** Ghép đôi từ danh sách { name, outfit, x, z }: mỗi người ghép với bạn đôi gần nhất ≤ r (ưu tiên cặp gần nhất trước). Trả Map name → name. */
export function findDuos(list, r = DUO_R) {
  const cand = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (!a.outfit || duoOf(a.outfit) !== b.outfit) continue;
    const d = Math.hypot(a.x - b.x, a.z - b.z);
    if (d <= r) cand.push([d, a.name, b.name]);
  }
  cand.sort((p, q) => p[0] - q[0]);
  const out = new Map();
  for (const [, a, b] of cand) if (!out.has(a) && !out.has(b)) { out.set(a, b); out.set(b, a); }
  return out;
}
/** Ngày giờ VN 'YYYY-MM-DD' (toast một lần / ngày). */
export const vnDay = (ms = Date.now()) => new Date(ms + 7 * 36e5).toISOString().slice(0, 10);

const CSS = `.xmduo{pointer-events:none;position:relative;transform:translateY(-4px)}
.xmduo b{display:inline-block;padding:1px 8px;border-radius:999px;font:800 11px Inter,system-ui,sans-serif;color:#fff;background:linear-gradient(90deg,#ec4899,#db2777);box-shadow:0 2px 8px rgba(0,0,0,.35);white-space:nowrap}
.xmduo i{position:absolute;left:50%;bottom:6px;font-style:normal;font-size:13px;opacity:0;animation:xmduo-h 10s ease-out infinite}
.xmduo i:nth-of-type(2){margin-left:-22px;animation-delay:.6s;font-size:11px}.xmduo i:nth-of-type(3){margin-left:14px;animation-delay:1.2s;font-size:10px}
@keyframes xmduo-h{0%{opacity:0;transform:translate(-50%,0) scale(.6)}6%{opacity:1}34%{opacity:0;transform:translate(-50%,-46px) scale(1.1)}100%{opacity:0}}
.tags-far .xmduo{display:none}`;

/** Gắn vào văn phòng. o: { members, me(), isOnline(m), CSS2DObject, dirty(), toast(text) }. Trả { update(dt), partner() → tên bạn đôi của mình | null }. */
export function mountDuo({ members, me, isOnline, CSS2DObject, dirty, toast }) {
  if (!document.getElementById('css-xmduo')) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'css-xmduo', textContent: CSS }));
  let acc = 1, pairs = new Map();
  const chips = new Map(); // member → CSS2DObject
  const chipOf = (m) => {
    let o = chips.get(m);
    if (!o) {
      const el = document.createElement('div'); el.className = 'xmduo'; el.innerHTML = '<b>💞 Đồ đôi</b><i>💗</i><i>💕</i><i>💗</i>';
      o = new CSS2DObject(el); chips.set(m, o);
    }
    if (o.parent !== m.ch.root) m.ch.root.add(o); // đổi avatar (rebuildCharacter) dời nhãn CSS2D sang thân mới; phòng khi sót
    o.position.set(0, (m.tag?.position.y ?? m.ch.headTop + 0.3) + 0.32, 0);
    return o;
  };
  // Người được tính: đang online, đang mặc ĐÚNG bộ Noel (đã dressed, không đang mặc đồ tập: c.outfit null), không bơi.
  const wearing = (m) => { const id = m.avatar?.outfit; return typeof id === 'string' && MATE.has(id) && m.ch?.xm === id && m.ch.outfit == null && !m.swimming && isOnline(m) ? id : null; };
  function scan() {
    const list = [];
    for (const m of members) { const id = wearing(m); if (id) list.push({ name: m.def.name, outfit: id, x: m.ch.root.position.x, z: m.ch.root.position.z, m }); }
    const next = list.length > 1 ? findDuos(list) : new Map();
    let changed = next.size !== pairs.size;
    for (const m of members) {
      const on = next.has(m.def.name), o = chips.get(m);
      if (on) { const c = chipOf(m); if (!c.visible) { c.visible = true; changed = true; } } else if (o?.visible) { o.visible = false; changed = true; }
    }
    const mine = me()?.def.name, was = pairs.get(mine), now = next.get(mine);
    pairs = next;
    if (changed) dirty?.();
    if (now && now !== was) {
      try { if (localStorage.getItem('xm-doi-day') !== vnDay()) { localStorage.setItem('xm-doi-day', vnDay()); toast?.(`💞 Bạn và ${now.split(' ').slice(-1)[0]} đang mặc đồ đôi!`); } } catch { /* chế độ riêng tư */ }
    }
  }
  return {
    update(dt) { acc += dt; if (acc < 0.5) return; acc = 0; scan(); }, // 2 lần / giây, ≤ 30 người: rẻ
    partner: () => pairs.get(me()?.def.name) || null,
  };
}
