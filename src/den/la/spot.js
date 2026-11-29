// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🍃 Đống lá dưới cây bồ đề ở Chính Đài: điểm Space / bấm nhặt "Lá của ngày".
// Cây + đống lá là mesh gộp trong cảnh đền (index.js, 22 lá ≈ +56 tam giác, +0 lệnh vẽ tĩnh; vệt sáng +1 lệnh vẽ); file này chỉ lo vùng bấm, nhãn DOM (0 tam giác), gợi ý Space. Nhỏ, nằm trong chunk cảnh đền;
// chữ lá + thẻ + sổ + ảnh ở chunk lười src/den/la/ui.js (nạp khi tới gần ≤ 8 m hoặc bấm). 0 mạng.
import { vnDate } from '../book.js';
import { readSo } from './so.js';

export const NEAR = 1.4; // đứng ≤ 1,4 m quanh đống lá thì Space nhặt (chuông đồng đã gỡ 04/11, không còn vùng Space nào gần)
export const SHOW = 9; // nhãn "🍃 Lá hôm nay" hiện trong 9 m
// o: { THREE, root, MY, PILE {x, z}, actionHits, CSS2DObject, pos(), idle(), walkTo(x, z, rot, open), key(), open(), preload() → Promise<module ui.js> }
export function mountLa(o) {
  const { THREE, PILE, MY } = o, fx = PILE.x + 0.5, fz = PILE.z + 0.9, face = Math.atan2(PILE.x - fx, PILE.z - fz);
  const tagEl = document.createElement('div'), tag = new o.CSS2DObject(tagEl); tagEl.className = 'den-tag den-la-tag'; tag.position.set(PILE.x - 0.3, MY + 2.3, PILE.z - 0.3); tag.visible = false; o.root.add(tag);
  const near = () => { const p = o.pos(); return !!p && Math.hypot(p.x - PILE.x, p.z - PILE.z) <= NEAR && Math.abs(p.y - MY) < 0.5; };
  const got = () => { const s = readSo(o.key()); return s.cuoi === vnDate() ? s : null; };
  const go = () => { if (!o.idle()) return; if (near()) o.open(); else o.walkTo(fx, fz, face, () => o.open()); };
  const hit = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 1.6), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(PILE.x, MY + 0.45, PILE.z);
  hit.userData.action = go; hit.userData.title = 'Lá Bồ Đề: nhặt lá của ngày'; o.root.add(hit); o.actionHits.push(hit);
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.key !== ' ' || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (near() && o.idle()) { e.preventDefault(); o.open(); }
  });
  let chung = null, chungDay = '';
  const loadChung = () => { const d = vnDate(); if (chungDay === d) return; chungDay = d; o.preload().then((m) => { if (chungDay === d) chung = m.laChung(d); }).catch(() => {}); };
  return {
    x: PILE.x, z: PILE.z, near, go,
    // gợi ý dưới màn hình: dòng 1 hành động, dòng 2 lá chung cả đền (sau khi chunk chữ đã nạp)
    hint: () => (near() ? `${got() ? 'Space 🍃 Xem lại lá hôm nay' : 'Space 🍃 Nhặt lá của ngày'}${chung ? `\n${chung.icon} ${chung.chung}` : ''}` : null),
    update() {
      const p = o.pos(), d = p && Math.abs(p.y - MY) < 1.5 ? Math.hypot(p.x - PILE.x, p.z - PILE.z) : 99, v = d <= SHOW;
      if (d <= 8) loadChung(); // tới gần thì nạp chunk chữ (một lần mỗi ngày) để gợi ý có dòng lá chung
      if (tag.visible !== v) tag.visible = v;
      if (!v) return;
      const s = got(), txt = s ? `🍃 ${s.ten || 'Lá hôm nay'} ✓` : '🍃 Lá hôm nay';
      if (tagEl.textContent !== txt) tagEl.textContent = txt;
      tagEl.classList.toggle('new', !s);
    },
  };
}
