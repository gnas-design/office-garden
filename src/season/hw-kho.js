// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎒 Kho đồ = tab của trang Phòng thay đồ #/thay-do (src/thay-do.js). Tab 🎄 Trang phục: trang phục Noel đã mua ('xm-<id>'), Mặc / Cởi đổi NHÁP avatar.outfit, hết mùa vẫn mặc được. Thay Cửa hàng Halloween (halloween-shop.js, gỡ 02/11/2026, chủ sản phẩm "gỡ luôn")
// KHÔNG bán, không ví, không kẹo; chỉ liệt kê đồ Halloween người dùng ĐÃ MUA để đội / tháo tiếp. Chunk lười, main.js chỉ nạp khi máy có cờ localStorage 'hw-owned'.
// Kho lấy từ Worker pet (GET /garden → me.items). Mũ người: đổi NHÁP avatar của trang (trang lưu people:saveAvatar MỘT lần khi rời).
// Đồ pet ('hw:<id>'): đội / tháo qua POST /shop {op:'wear'|'unwear'} (Worker vẫn cho sau mùa; chỉ 'buy' / 'candy' bị chặn 'het-mua').
// 🦇 Píp (ô 21) đội được mọi nón pet: có cả pet thường lẫn Píp thì tab 🐾 Pet có 2 chip chọn pet.
// Đội / tháo nón Píp còn ghi NHÁP avatar.petHat ('none' / 'hw:<id>') để trang lưu cùng MỘT people:saveAvatar khi rời: máy khác thấy nón khi Píp bay theo chủ ngoài vườn.
import * as THREE from 'three';
import { resolveAvatar } from '../avatar.js';
import { HATS, wearPet } from './halloween-hats.js';
import { HW_AVATAR, HW_PET, XM_AVATAR } from '../../pet-worker/src/shop.js'; // file thuần (chỉ import time.js), esbuild gói vào chunk này
import { OUTFITS_XM } from './xmas-outfits.js'; // 🎄 trang phục Noel đã mua (tab Trang phục)

// Tên / emoji / mô hình lấy từ bảng HATS (halloween-hats.js); id theo Worker (HW_AVATAR 'hw-<id>', HW_PET 'hw:<id>').
const ITEMS = Object.keys(HW_AVATAR).map((id) => ({ id, icon: HATS[id]?.emoji || '🎁', name: HATS[id]?.name || id, desc: HATS[id]?.desc || '' }));
const PET_ITEMS = Object.entries(HW_PET).filter(([, x]) => !x.food).map(([id]) => { const k = 'hw-' + id.slice(3), h = HATS[k];
  return { id, key: k, icon: h?.emoji || '🎁', name: h?.name || id, desc: h?.desc || '' }; });
const XM_ITEMS = Object.keys(XM_AVATAR).map((id) => ({ id, icon: OUTFITS_XM[id]?.emoji || '🎄', name: OUTFITS_XM[id]?.name || id, desc: OUTFITS_XM[id]?.desc || '', xm: true }));
const NORMAL_HATS = ['none', 'headphones', 'cap', 'beanie', 'beret'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const rnd = (n = 16) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* chế độ riêng tư */ } return null; };
const ERR = { busy: 'Đang bận, thử lại sau chút nhé', net: 'Mất mạng rồi, thử lại nhé', off: 'Kho chưa nối Worker', board: 'Pet đang chờ chủ mới, chưa đội đồ được' };

const CSS = `.hwk-hd h1{margin:0;font-size:19px;font-weight:900;letter-spacing:-.3px;color:#fdf2f8}
.hwk-hd p{margin:3px 0 0;font-size:12px;color:#a79bc0}
.hwk-tabs{display:flex;gap:8px;margin:10px 0 8px}
.hwk-tab{padding:5px 14px;border-radius:999px;font-size:12.5px;font-weight:800;border:1px solid rgba(139,147,167,.3);color:#a79bc0;background:rgba(255,255,255,.03);opacity:.7}
.hwk-tab.on{opacity:1;color:#fdf2f8;border-color:#f472b6;background:rgba(244,114,182,.18)}
.hwk-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:150px;gap:10px;align-content:start;padding:2px}
.hwk-it{position:relative;border-radius:12px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.1);padding:6px 8px 8px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:2px;color:inherit;overflow:hidden}
.hwk-it .th{width:100%;height:84px;display:flex;align-items:center;justify-content:center;font-size:42px}.hwk-it .th img{max-width:100%;max-height:100%;filter:drop-shadow(0 4px 8px rgba(0,0,0,.6))}
.hwk-it .nm{font-size:12.5px;font-weight:700;line-height:1.2}
.hwk-pill{margin-top:auto;align-self:flex-start;padding:2px 9px;border-radius:999px;font-size:11.5px;font-weight:800;white-space:nowrap;background:rgba(34,197,94,.14);color:#86efac;border:1px solid rgba(34,197,94,.45)}
.hwk-pill.worn{background:rgba(236,72,153,.18);color:#fbcfe8;border-color:rgba(236,72,153,.6)}
.hwk-it.worn{border-color:#ec4899}.hwk-it.sel{border-color:#f472b6;background:rgba(244,114,182,.1);box-shadow:0 0 0 1px #f472b6 inset}
.hwk-info{flex:1;display:flex;flex-direction:column;gap:6px;min-height:0}
.hwk-info h2{margin:2px 0 0;font-size:18px;font-weight:900;color:#fdf2f8;line-height:1.25}.hwk-sub{font-size:12px;color:#f9a8d4;font-weight:700}
.hwk-desc{margin:6px 0 0;font-size:13px;color:#cbd5e1;font-style:italic;line-height:1.5}
.hwk-bot{margin-top:auto;display:flex;flex-direction:column;gap:10px}
.hwk-btn{height:48px;padding:0 16px;border-radius:12px;border:0;font-weight:900;font-size:15px;color:#fff;background:linear-gradient(180deg,#f472b6,#ec4899)}
.hwk-btn[disabled]{background:transparent;border:1px solid rgba(139,147,167,.35);color:#8b93a7;opacity:.6;cursor:default}
.hwk-note{font-size:11px;color:#8b93a7;line-height:1.35;min-height:15px}
.hwk-msg{color:#cbd5e1;font-size:14px;line-height:1.5;margin-top:8px}
.hwk-pets{display:flex;gap:6px;margin:0 0 8px}.hwk-pets[hidden]{display:none}
.hwk-pet{padding:4px 12px;border-radius:999px;font-size:12px;font-weight:800;border:1px solid rgba(139,147,167,.3);color:#a79bc0;background:rgba(255,255,255,.03)}
.hwk-it.off{opacity:.6}.hwk-off{font-size:10.5px;color:#fda4af;line-height:1.2}
.hwk-pet.on{color:#ede9fe;border-color:#8b5cf6;background:rgba(124,77,255,.22)}`;

/** Tab 🎒 Kho đồ (src/thay-do.js). opts: { session, def, getStore(), getDraft(), setHat(hat), pv, toast(text, err), onChange() }.
 * Trả Promise<{ items, owns(id), mount(left, right, itemId), unmount(), key(), dispose() }> (cùng giao diện Cửa hàng cũ để thay-do.js giữ nguyên). */
export async function createShop({ session, def, role, getStore, getDraft, setHat: setDraftHat, setOutfit, setPetHat, pv, toast, onChange }) {
  if (!document.getElementById('css-hwk')) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'css-hwk', textContent: CSS }));
  let els = null, thumbs = null, xmThumbs = {}, stopXm = null, owned = new Set(), ban = {}, loaded = false, busy = false, sel = 0, previewHat = null, failMsg = '';
  let store = null, devMode = false, alive = true, tab = 'human', pet = null, petKind = null, pets = [];
  const isPip = (p) => p?.plot === 21;
  const hat = () => getDraft().hat;
  const list = () => (tab === 'pet' ? PET_ITEMS : tab === 'xm' ? XM_ITEMS : ITEMS).filter((i) => owned.has(i.id));
  const wornId = () => (tab === 'pet' ? pet?.look?.wear?.head ?? null : tab === 'xm' ? (getDraft().outfit || null) : ITEMS.some((i) => i.id === hat()) ? hat() : null);
  const cur = () => list()[sel] || null;
  // Bộ Noel khác dáng nhân vật đang chỉnh (g: 'u' chung, 'f' nữ, 'm' nam; thiết kế trang-phuc-noel): vẫn nằm trong kho nhưng không mặc được
  const gk = () => (getDraft()?.gender === 'female' ? 'f' : 'm');
  const offG = (x) => { const g = x?.xm && OUTFITS_XM[x.id]?.g; return !!g && g !== 'u' && g !== gk(); };
  const gName = (x) => (OUTFITS_XM[x.id]?.g === 'f' ? 'nữ' : 'nam');

  // ---- Kho ----
  const readItems = (arr) => new Set((Array.isArray(arr) ? arr : []).filter((x) => x && x.qty > 0 && (HW_AVATAR[x.item] || HW_PET[x.item] || XM_AVATAR[x.item])).map((x) => x.item));
  async function load() {
    if (devMode) { owned = new Set([...JSON.parse(ls('hw-shop-dev-items') || '[]'), ...JSON.parse(ls('xm-shop-dev-items') || '[]')]); return; } // chạy local không Worker: kho giả để thử giao diện
    const g = await store.garden(true), m = g?.me || {};
    owned = readItems(m.items); if (m.ban) ban = m.ban; // bản số bộ Noel giới hạn { 'xm-onggia': 3 }
    const mine = (g?.pets || []).filter((p) => p.mine && !p.leaving); // pet đang chia tay: không đội đồ pet
    pets = [mine.find((p) => !isPip(p)), mine.find(isPip)].filter(Boolean); // [pet thường, 🦇 Píp ô 21]
    pet = pets.find((p) => p.id === pet?.id) || pets[0] || null;
    ls('hw-owned', owned.size ? '1' : null); // hết đồ thì lần sau không nạp chunk này nữa
  }
  async function petAct(op, it) {
    const r = await store.call('POST', '/shop', { op, pet: pet.id, aid: rnd(), ...(op === 'wear' ? { item: it.id } : {}) });
    store?.dirty?.();
    if (r?.look) { pet = { ...pet, look: r.look }; pets = pets.map((p) => (p.id === pet.id ? pet : p)); }
    if (isPip(pet)) setPetHat?.(pet.look?.wear?.head || 'none'); // nón Píp: nháp avatar.petHat, trang lưu khi rời
  }
  function wear(id) { if (NORMAL_HATS.includes(hat())) ls('hw-hat-prev', hat()); setDraftHat(id); }
  function unwear() { const prev = ls('hw-hat-prev'); setDraftHat(NORMAL_HATS.includes(prev) ? prev : resolveAvatar(def, {}).hat); }

  // ---- Giao diện ----
  function render() {
    if (!els) return;
    const { gridEl, btn, noteEl, subEl, nameEl, descEl, msgEl, left } = els;
    left.querySelectorAll('.hwk-tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    els.petsEl.hidden = tab !== 'pet' || pets.length < 2;
    els.petsEl.innerHTML = pets.map((p) => `<button class="hwk-pet ${p.id === pet?.id ? 'on' : ''}" data-pet="${esc(p.id)}">${isPip(p) ? '🦇' : '🐱'} ${esc(isPip(p) ? p.name || 'Píp' : p.name)}</button>`).join('');
    const items = list(), it = cur();
    const msg = failMsg || (loaded && !items.length ? (tab === 'pet' ? 'Chưa có đồ pet nào trong kho.' : tab === 'xm' ? 'Chưa có trang phục Noel nào. Mua ở tab 🎄 Cửa hàng Noel (trong mùa).' : 'Chưa có mũ nào trong kho.') : '');
    msgEl.hidden = !msg; msgEl.textContent = msg; gridEl.style.display = msg ? 'none' : '';
    const keep = left.scrollTop;
    gridEl.innerHTML = items.map((x, i) => { const worn = wornId() === x.id, th = x.xm ? xmThumbs[x.id] : thumbs?.[x.key || x.id], off = offG(x);
      return `<button class="hwk-it ${worn ? 'worn' : ''} ${off ? 'off' : ''} ${i === sel ? 'sel' : ''}" data-i="${i}"><div class="th">${th ? `<img alt="" src="${th}">` : x.icon}</div><div class="nm">${esc(x.name)}${x.xm && XM_AVATAR[x.id]?.cap && ban[x.id] ? ` <small>· bản #${ban[x.id]}/${XM_AVATAR[x.id].cap}</small>` : ''}</div><span class="hwk-pill ${worn ? 'worn' : ''}">${worn ? (x.xm ? 'Đang mặc 🎄' : 'Đang đội 👑') : off ? `Chỉ dáng ${gName(x)}` : '✓ Của bạn'}</span>${off ? `<small class="hwk-off">chỉ mặc được với dáng ${gName(x)}</small>` : ''}</button>`; }).join('');
    left.scrollTop = keep;
    const noPet = tab === 'pet' && !pet;
    subEl.textContent = it ? (tab === 'pet' ? `Đồ đội đầu cho ${isPip(pet) ? '🦇 ' : ''}${pet?.name || 'pet'} · Halloween` : tab === 'xm' ? 'Trang phục cả người · Noel' : 'Đồ đội đầu · Halloween') : '';
    nameEl.textContent = it ? `${it.icon} ${it.name}${it.xm && XM_AVATAR[it.id]?.cap && ban[it.id] ? ` · bản #${ban[it.id]}/${XM_AVATAR[it.id].cap}` : ''}` : '🎒 Kho đồ'; descEl.textContent = it?.desc ? `“${it.desc}”` : '';
    const off = offG(it); btn.hidden = !it; btn.disabled = !loaded || busy || noPet || (off && wornId() !== it.id); // đang mặc nhầm dáng (đổi dáng sau) vẫn cho Cởi
    btn.textContent = tab === 'xm' ? (it && wornId() === it.id ? 'Cởi (Space)' : 'Mặc (Space)') : it && wornId() === it.id ? 'Tháo (Space)' : 'Đội (Space)';
    noteEl.textContent = noPet ? 'Bạn chưa nuôi pet ở Vườn Pet' : off ? `Bộ này chỉ mặc được với dáng ${gName(it)}: đổi dáng ở tab 👤 Nhân vật` : devMode ? 'Chế độ thử (kho giả, máy này)' : '';
  }
  function select(i) { sel = i; previewHat = cur()?.id ?? wornId(); setPreview(); render(); }
  function setPet(id) { const p = pets.find((x) => x.id === id); if (!p || p === pet || busy) return; pet = p; petKind = null; sel = Math.max(0, list().findIndex((i) => i.id === wornId())); previewHat = cur()?.id ?? wornId(); setPreview(); render(); }
  function setTab(t) { if (t === tab || busy) return; tab = t; sel = Math.max(0, list().findIndex((i) => i.id === wornId())); previewHat = cur()?.id ?? wornId(); setPreview(); render(); }

  // ---- Ảnh thẻ: render mô hình từng món đã có MỘT lần ra PNG (renderer tạm, bỏ ngay) ----
  function makeThumbs() {
    const out = {}; let r = null;
    try {
      const W = 272, H = 168;
      r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
      r.setPixelRatio(1); r.setSize(W, H, false); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
      const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 50);
      sc.add(new THREE.HemisphereLight(0xffffff, 0x6b5a8a, 1.4));
      const kl = new THREE.DirectionalLight(0xffe4c4, 2.2); kl.position.set(2, 4, 3); sc.add(kl);
      const keys = new Set([...ITEMS, ...PET_ITEMS].filter((i) => owned.has(i.id)).map((i) => i.key || i.id));
      for (const k of keys) {
        if (!HATS[k]) continue;
        const g = new THREE.Group(); HATS[k].build(g); g.rotation.y = -0.5; g.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(g), size = bb.getSize(new THREE.Vector3()), mid = bb.getCenter(new THREE.Vector3());
        g.position.sub(mid); sc.add(g);
        const d = Math.max(size.y, size.x / (W / H), size.z / (W / H)) * 2.4;
        cam.position.set(0, d * 0.18, d); cam.lookAt(0, 0, 0);
        r.render(sc, cam); out[k] = r.domElement.toDataURL('image/png');
        sc.remove(g); disposeChar(g);
      }
    } catch (e) { console.warn('[kho] thumbnail', e?.message || e); } // không có ảnh thì thẻ hiện emoji
    r?.dispose();
    return out;
  }

  // ---- Xem trên khung chung của trang (nhân vật mình / pet của mình) ----
  let petMod = null, petGen = 0;
  function setPreview() {
    if (!els) return;
    pv.chip(null);
    const h = previewHat;
    if (tab === 'xm') { petGen++; const x = XM_ITEMS.find((i) => i.id === h); pv.char({ ...getDraft(), ...(offG(x) ? { gender: gk() === 'f' ? 'male' : 'female' } : {}), outfit: h || getDraft().outfit || 'none' }); return; } // cả người; bộ khác dáng: xem tạm đổi dáng
    if (tab !== 'pet') { petGen++; pv.char({ ...getDraft(), hat: h ?? hat() }, 'head'); return; }
    if (!pet) return;
    const gen = ++petGen;
    if (isPip(pet)) { // 🦇 Píp: mô hình thật (bip-model.js) + nón cùng hàm wearPet loài 'bat'
      import('./bip-model.js').then(({ makeBip, animBip, setBipAura, bipTier }) => {
        if (gen !== petGen || !alive || !els) return;
        const b = makeBip(), key = typeof h === 'string' && h.startsWith('hw:') ? 'hw-' + h.slice(3) : null;
        setBipAura(b, bipTier(pet.look?.wear)); // aura Píp theo bậc đang đeo
        animBip(b, 1.35, 0, false); b.updateMatrixWorld(true);
        if (key && HATS[key]) wearPet(b.userData.sock, 'bat', key);
        const bb = new THREE.Box3().setFromObject(b.userData.body), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3()), d = Math.max(sz.length() * 1.7, sz.x * 4.4); // khung theo thân + cánh (bỏ trăng / dơi con); Píp rộng ngang nên lùi theo sải cánh
        b.position.set(-c.x, -c.y + 0.5, -c.z);
        pv.obj(b, [0, 0.5 + d * 0.12, d], [0, 0.5, 0], () => b.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) o.geometry?.dispose(); }));
      }).catch((e) => console.warn('[kho] píp', e?.message || e));
      return;
    }
    (petMod ||= import('../pet-cat.js')).then(({ createCat, STYLES }) => {
      if (gen !== petGen || !alive || !els) return;
      petKind ||= Object.keys(STYLES).find((k) => STYLES[k].breed === pet.breed) || null; if (!petKind) return;
      const cat = createCat({ style: petKind, lod: 'full' }), sp = STYLES[petKind].species;
      const sock = cat.root.getObjectByName('socket:head'), key = typeof h === 'string' && h.startsWith('hw:') ? 'hw-' + h.slice(3) : null;
      if (sock && key && HATS[key]) wearPet(sock, sp, key); // cùng hàm với Vườn Pet
      cat.root.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(cat.root), c = bb.getCenter(new THREE.Vector3()), r = bb.getSize(new THREE.Vector3()).length() / 2;
      cat.root.position.set(-c.x, 0, -c.z);
      pv.obj(cat.root, [0, c.y + r * 0.9, r * 3.4], [0, c.y, 0], () => cat.dispose?.());
    }).catch((e) => console.warn('[kho] pet', e?.message || e));
  }
  function disposeChar(root) { const g = new Set(), m = new Set(); root.traverse((o) => { if (o.geometry) g.add(o.geometry); if (o.material) for (const x of [].concat(o.material)) m.add(x); }); g.forEach((x) => x.dispose()); m.forEach((x) => x.dispose()); }

  async function press() { // nút chính (bấm / Space): đội / tháo
    const it = cur();
    if (!els || !it || busy || !loaded) return;
    const worn = wornId() === it.id;
    if (offG(it) && !worn) return; // sai dáng: không mặc
    if (tab === 'pet') {
      if (!pet) return;
      busy = true; render();
      try { await petAct(worn ? 'unwear' : 'wear', it); previewHat = wornId(); setPreview(); toast(worn ? `${pet.name} đã tháo ${it.name}` : `${pet.name} đội ${it.name} ${it.icon}`); }
      catch (err) { toast(ERR[err?.code] || 'Không làm được, thử lại nhé', true); }
      busy = false; render(); return;
    }
    if (tab === 'xm') { setOutfit?.(worn ? 'none' : it.id); previewHat = worn ? null : it.id; toast(worn ? `Đã cởi ${it.name} · tự lưu khi rời phòng` : `Bạn mặc ${it.name} ${it.icon} · tự lưu khi rời phòng`); setPreview(); render(); return; }
    if (worn) { unwear(); previewHat = hat(); toast(`Đã tháo ${it.name} · tự lưu khi rời phòng`); }
    else { wear(it.id); previewHat = it.id; toast(`Bạn đội ${it.name} ${it.icon} · tự lưu khi rời phòng`); }
    setPreview(); render();
  }

  // ---- Khởi động: nạp kho (trang chờ xong mới hiện lưới) ----
  try {
    store = await getStore();
    devMode = !store.on && !!session?.local;
    if (!store.on && !devMode) failMsg = 'Kho chưa nối Worker, thử lại sau nhé.';
    else { await load(); loaded = true; }
  } catch (e) { failMsg = 'Không tải được kho đồ, thử mở lại sau nhé.'; console.warn('[kho]', e?.code || e?.message || e); }
  onChange?.();

  return {
    items: ITEMS,
    owns: (id) => owned.has(id),
    mount(left, right) {
      left.innerHTML = `<div class="hwk-hd"><h1>🎒 Kho đồ</h1><p>Đồ bạn đã có · đội / mặc / tháo bất cứ lúc nào</p></div>
<div class="hwk-tabs"><button class="hwk-tab" data-tab="human">👤 Người</button><button class="hwk-tab" data-tab="xm">🎄 Trang phục</button><button class="hwk-tab" data-tab="pet">🐾 Pet</button></div><div class="hwk-pets" hidden></div><div class="hwk-list"></div><div class="hwk-msg" hidden></div>`;
      right.innerHTML = `<div class="hwk-info"><h2></h2><div class="hwk-sub"></div><p class="hwk-desc"></p><div class="hwk-bot"><button class="hwk-btn" disabled>…</button><span class="hwk-note"></span></div></div>`;
      const q = (s) => left.querySelector(s) || right.querySelector(s);
      els = { left, petsEl: q('.hwk-pets'), gridEl: q('.hwk-list'), btn: q('.hwk-btn'), noteEl: q('.hwk-note'), subEl: q('.hwk-sub'), nameEl: q('.hwk-info h2'), descEl: q('.hwk-desc'), msgEl: q('.hwk-msg') };
      els.gridEl.addEventListener('click', (e) => { const c = e.target.closest('[data-i]'); if (c) select(Number(c.dataset.i)); });
      left.querySelector('.hwk-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
      els.petsEl.addEventListener('click', (e) => { const b = e.target.closest('[data-pet]'); if (b) setPet(b.dataset.pet); });
      els.btn.addEventListener('click', press);
      if (tab === 'human' && !ITEMS.some((i) => owned.has(i.id)) && XM_ITEMS.some((i) => owned.has(i.id))) tab = 'xm'; // chỉ có đồ Noel: mở thẳng tab Trang phục
      sel = Math.max(0, list().findIndex((x) => x.id === wornId())); previewHat = cur()?.id ?? wornId();
      setPreview(); render();
      const xmOwned = XM_ITEMS.filter((i) => owned.has(i.id)).map((i) => i.id);
      if (!stopXm && xmOwned.length) import('./xmas-shop.js').then((m) => { if (alive) stopXm = m.makeThumbs(def, role || { color: '#64748b', label: '' }, getDraft(), xmOwned, (t) => { xmThumbs = t; render(); }); }).catch(() => {});
      if (!thumbs && owned.size) setTimeout(() => { if (alive && !thumbs) { thumbs = makeThumbs(); render(); } }, 30);
    },
    unmount() { els = null; petGen++; },
    key: press,
    dispose() { alive = false; els = null; petGen++; stopXm?.(); },
  };
}
