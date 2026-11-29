// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ✨ Cửa hàng Aura pet = tab của trang Phòng thay đồ #/thay-do (src/thay-do.js, mockup aura/04). Bán QUANH NĂM, chunk lười (chỉ nạp khi mở trang).
// Trái: 5 bậc (Miễn phí / Đã có / giá / 🔒 cần bậc trước) + 6 màu.: aura mặc định TẮT, ① Mầm = món 'au:mam' giá 0, bấm "Nhận miễn phí" (nhận xong tự đeo nếu pet chưa đeo gì). Giữa: khung xem trước chung, pet của mình (chưa có pet: mèo Ngầu mẫu) đeo aura đang chọn (aura.js bản 1 pet).
// Phải: tên, câu vui, ✓ hiệu ứng, ví 🪷; Mua (POST /shop buy, Worker kiểm giá / thứ tự 'thu-tu' / ví), Mặc thử (chỉ khung xem trước), Đeo / Tháo (wear / unwear slot 'aura', màu 'color' 0–5).
// Mua bậc ② trở lên xong KHÔNG tự đeo. Đeo bậc lần đầu: pháo sáng 2 s ở khung xem trước (chỉ máy mình). Đổi màu khi đang đeo aura: gọi wear lại (miễn phí). Tháo = không aura. 0 Convex, 0 relay.
// 🦇 Píp (ô 21, design): cùng bảng 5 bậc, cùng món 'au:*' của chủ; có cả pet thường lẫn Píp thì 2 chip chọn pet. Píp: hiệu ứng "Đêm tím" theo bậc (PIP_FX), màu tím riêng (không ô màu), xem trước mô hình Píp thật (season/bip-model.js).
import * as THREE from 'three';
import { AU_ITEMS } from '../../pet-worker/src/shop.js';
import { AURA_TIERS, AURA_COLORS, tierOf, colorOf, createAura } from './aura.js';
const PIP_PLOT = 21, PIP_COLOR = '#7c4dff'; // 🦇 Píp (ô 21): cùng 5 bậc, màu tím đêm riêng (SPECIAL_AURA.bip trong season/bip-model.js), không đổi màu

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const rnd = (n = 16) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* chế độ riêng tư */ } return null; };
const fmt = (n) => Number(n || 0).toLocaleString('vi-VN');
const ERR = { 'thu-tu': 'Phải có bậc ngay dưới trước đã', money: 'Chưa đủ 🪷 để mua', 'da-co': 'Bạn đã có bậc này rồi', 'chua-co': 'Bạn chưa có bậc này', 'dac-biet': 'Máy chủ chưa cập nhật aura cho Píp, thử lại sau nhé',
  busy: 'Đang bận, thử lại sau chút nhé', net: 'Mất mạng rồi, thử lại nhé', off: 'Cửa hàng chưa nối Worker', board: 'Pet đang chờ chủ mới' };
const TIERS = AURA_TIERS.slice(1);
const priceOf = (k) => AU_ITEMS[AURA_TIERS[k].id]?.price || 0;
const isPip = (p) => p?.plot === PIP_PLOT;
// 🦇 Píp: mỗi bậc mở thêm một phần "Đêm tím" (bip-model.js PIP_PARTS); bậc ⑤ = đủ như trước 05/11.
const PIP_FX = [null,
  { fx: ['Quầng tím đêm sáng, nhấp nhẹ'], desc: 'Quầng tím đêm sáng lên, ai nhìn cũng biết Píp đây rồi.' },
  { fx: ['+ 10 sao tím lấp lánh quanh Píp'], desc: 'Sao tím lấp lánh bay quanh Píp.' },
  { fx: ['+ Trăng khuyết sau lưng'], desc: 'Trăng khuyết mọc sau lưng, Píp thành con dơi của đêm.' },
  { fx: ['+ Vệt sương tím khi bay', '+ Gợn và cột sương ở hang'], desc: 'Bay đâu để lại vệt sương tím; đậu hang thì gợn sương lan ra.' },
  { fx: ['+ 3 dơi con bay quanh', '= "Đêm tím" đầy đủ'], desc: 'Đêm tím đầy đủ: trăng, sao, sương và ba dơi con bay quanh Píp.' },
];

const CSS = `.au-hd h1{margin:0;font-size:19px;font-weight:900;color:#fdf2f8}.au-hd p{margin:3px 0 10px;font-size:12px;color:#a79bc0;line-height:1.4}
.au-list{display:flex;flex-direction:column;gap:8px}
.au-row{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);color:inherit;text-align:left;font:inherit;cursor:pointer}
.au-row.sel{border-color:#f472b6;background:rgba(244,114,182,.12);box-shadow:0 0 0 1px #f472b6 inset}
.au-row .dot{width:30px;height:30px;border-radius:50%;flex:none}.au-row .tx{flex:1;min-width:0}.au-row b{display:block;font-size:13.5px;color:#fdf2f8}.au-row small{font-size:11.5px;color:#a79bc0}
.au-tag{font-size:12px;font-weight:800;white-space:nowrap;color:#fbbf24}.au-tag.ok{color:#86efac}.au-tag.lock{color:#94a3b8}.au-tag.on{color:#f9a8d4}
.au-sw{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}.au-sec{margin:14px 0 2px;font-size:13px;font-weight:800;color:#fdf2f8}
.au-c{width:46px;text-align:center;font-size:10.5px;font-weight:700;color:#cbd5e1;background:none;border:0;padding:0;cursor:pointer}.au-c i{display:block;width:30px;height:30px;margin:0 auto 3px;border-radius:50%;border:3px solid rgba(255,255,255,.85)}.au-c.on i{border-color:#fdf2f8;box-shadow:0 0 0 2px #f472b6}
.au-info{flex:1;display:flex;flex-direction:column;gap:6px;min-height:0}.au-sub{font-size:12px;color:#f9a8d4;font-weight:700}
.au-info h2{margin:2px 0 0;font-size:20px;font-weight:900;color:#fdf2f8}.au-desc{margin:4px 0;font-size:13px;color:#cbd5e1;font-style:italic;line-height:1.5}
.au-fx{margin:0;padding:0;list-style:none;font-size:12.5px;color:#e2e8f0;line-height:1.7}
.au-bot{margin-top:auto;display:flex;flex-direction:column;gap:8px}
.au-btn{height:46px;padding:0 16px;border-radius:12px;border:0;font-weight:900;font-size:15px;color:#1a0b2e;background:linear-gradient(180deg,#fbbf24,#f59e0b);cursor:pointer}
.au-btn.alt{background:transparent;border:1px solid rgba(244,114,182,.6);color:#fdf2f8;font-size:13.5px;height:40px}
.au-btn[disabled]{background:transparent;border:1px solid rgba(139,147,167,.35);color:#8b93a7;opacity:.7;cursor:default}
.au-note{font-size:11px;color:#8b93a7;line-height:1.35;min-height:15px}
.au-pets{display:flex;gap:6px;margin:0 0 8px}.au-pets[hidden],.au-col[hidden]{display:none}
.au-pet{padding:5px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.04);color:#e2e8f0;font:inherit;font-size:12.5px;font-weight:800;cursor:pointer}.au-pet.on{border-color:#f472b6;background:rgba(244,114,182,.14);color:#fdf2f8}`;

/** Tab ✨ Aura pet (src/thay-do.js). opts: { session, getStore(), pv, toast(text, err) } → Promise<{ mount(left, right), unmount(), key(), dispose() }>. */
export async function createAuraShop({ session, getStore, pv, toast }) {
  if (!document.getElementById('css-au')) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'css-au', textContent: CSS }));
  let els = null, store = null, dev = false, alive = true, busy = false, loaded = false, failMsg = '';
  let owned = new Set(), balance = 0, pet = null, pets = [], sel = 1, color = null, gen = 0, fx = null;
  const wear = () => pet?.look?.wear || {};
  const wornTier = () => tierOf(wear());
  const kind = () => pet?.kind || 'ngau';
  const curColor = () => color ?? colorOf(wear(), kind());
  const pip = () => isPip(pet);
  const tierFx = (k) => (pip() ? PIP_FX[k] : AURA_TIERS[k]);
  const dotColor = () => (pip() ? PIP_COLOR : AURA_COLORS[curColor()].c);
  const has = (k) => owned.has(AURA_TIERS[k]?.id);

  async function load() {
    if (dev) { owned = new Set(JSON.parse(ls('au-dev-items') || '[]')); balance = Number(ls('au-dev-bal') ?? 2000); // local không Worker: kho giả (máy này) để thử giao diện, có cả 🦇 Píp
      pets = [{ id: 'dev', name: 'Mochi', breed: 'xx', kind: 'cute', plot: 1, look: { wear: JSON.parse(ls('au-dev-wear') || '{}') } }, { id: 'dev-pip', name: 'Píp', plot: PIP_PLOT, look: { wear: JSON.parse(ls('au-dev-wear-pip') || '{}') } }];
      pet = pets.find((x) => x.id === pet?.id) || pets[0]; return; }
    const g = await store.garden(true), m = g?.me || {};
    balance = m.balance || 0;
    owned = new Set((Array.isArray(m.items) ? m.items : []).filter((x) => x && x.qty > 0 && Object.hasOwn(AU_ITEMS, x.item)).map((x) => x.item));
    const mine = (g?.pets || []).filter((x) => x.mine && !x.leaving), p = mine.find((x) => x.plot <= 20) || null, b = mine.find(isPip) || null; // [pet thường, 🦇 Píp ô 21] (Píp mua theo bậc)
    let n = null; if (p) { const { STYLES } = await import('../pet-cat.js'); const k = Object.keys(STYLES).find((s) => STYLES[s].breed === p.breed); n = { ...p, style: k, kind: STYLES[k]?.kind || 'ngau' }; }
    pets = [n, b && { ...b, name: b.name || 'Píp' }].filter(Boolean);
    pet = pets.find((x) => x.id === pet?.id) || pets[0] || null;
  }
  async function act(body) {
    if (dev) { // giả Worker (luật như pet-worker/src/index.js)
      const it = AU_ITEMS[body.item];
      if (body.op === 'buy') { if (owned.has(body.item)) throw { code: 'da-co' }; if (it.need && !owned.has(it.need)) throw { code: 'thu-tu' }; if (balance < it.price) throw { code: 'money' }; owned.add(body.item); balance -= it.price; ls('au-dev-items', JSON.stringify([...owned])); ls('au-dev-bal', String(balance)); return; }
      const w = { ...wear() }; if (body.op === 'wear') { w.aura = body.item; if (Number.isInteger(body.color)) w.auraC = body.color; else delete w.auraC; } else { delete w.aura; delete w.auraC; }
      pet = { ...pet, look: { ...pet.look, wear: w } }; pets = pets.map((x) => (x.id === pet.id ? pet : x)); ls(pip() ? 'au-dev-wear-pip' : 'au-dev-wear', JSON.stringify(w)); return;
    }
    const r = await store.call('POST', '/shop', { aid: rnd(), ...body }); store.dirty?.();
    if (typeof r?.balance === 'number') balance = r.balance;
    if (Array.isArray(r?.items)) owned = new Set(r.items.filter((x) => x.qty > 0 && Object.hasOwn(AU_ITEMS, x.item)).map((x) => x.item));
    if (r?.look && pet) { pet = { ...pet, look: r.look }; pets = pets.map((x) => (x.id === pet.id ? pet : x)); }
  }
  function setPet(id) { const p = pets.find((x) => x.id === id); if (!p || p === pet || busy) return; pet = p; color = null; sel = TIERS.find((T) => !has(T.k))?.k || wornTier() || 1; setPreview(); render(); }

  // ---- Xem trước: pet của mình (hoặc mèo Ngầu mẫu) + aura bản 1 pet, xoay theo khung chung ----
  function setPreview() {
    if (!els) return;
    const g = ++gen;
    if (pip()) { // 🦇 Píp: mô hình thật + "Đêm tím" theo bậc đang xem (setBipAura), lướt nhẹ để thấy vệt sương từ ④
      fx = null;
      import('../season/bip-model.js').then(({ makeBip, animBip, setBipAura }) => {
        if (g !== gen || !alive || !els) return;
        const b = makeBip(), box = new THREE.Group(); box.add(b); b.position.y = 0.8;
        pv.obj(box, [0, 1.2, 4.6], [0, 0.8, 0], () => b.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) o.geometry?.dispose(); }), (t, dt) => { setBipAura(b, sel); b.position.x = Math.sin(t * 0.9) * 0.35; animBip(b, t, dt, sel >= 4); });
      }).catch((e) => console.warn('[aura] xem trước Píp', e?.message || e));
      return;
    }
    import('../pet-cat.js').then(({ createCat }) => {
      if (g !== gen || !alive || !els) return;
      const cat = createCat({ style: pet?.style || 'ngau', lod: 'full' }), box = new THREE.Group(); box.add(cat.root);
      const a = createAura({ root: box, cap: 1 }), list = [{ x: 0, z: 0, tier: sel, ci: curColor(), seed: 1 }];
      fx = a;
      pv.obj(box, [0, 1.75, 4.3], [0, 0.55, 0], () => { a.dispose(); cat.dispose?.(); if (fx === a) fx = null; }, (t, dt) => { list[0].tier = sel; list[0].ci = curColor(); cat.update?.(t, dt); a.update(t, list, 17); });
    }).catch((e) => console.warn('[aura] xem trước', e?.message || e));
  }

  function render() {
    if (!els) return;
    const { listEl, swEl, btn, alt, noteEl, subEl, nameEl, descEl, fxEl, msgEl } = els;
    msgEl.hidden = !failMsg; msgEl.textContent = failMsg;
    const w = wornTier(), cc = dotColor();
    if (els.petsEl) { els.petsEl.hidden = pets.length < 2; els.petsEl.innerHTML = pets.map((p) => `<button class="au-pet ${p.id === pet?.id ? 'on' : ''}" data-pet="${esc(p.id)}">${isPip(p) ? '🦇' : '🐱'} ${esc(p.name)}</button>`).join(''); }
    els.colWrap.hidden = pip();
    listEl.innerHTML = TIERS.map((T) => { const k = T.k, lock = !has(k) && !has(k - 1);
      const tag = k === w ? ['on', '● Đang đeo'] : has(k) ? ['ok', 'Đã có'] : k === 1 ? ['', '🎁 Miễn phí'] : lock ? ['lock', `🔒 cần ${AURA_TIERS[k - 1].name}`] : ['', `${fmt(priceOf(k))} 🪷`];
      return `<button class="au-row ${k === sel ? 'sel' : ''}" data-k="${k}"><span class="dot" style="background:radial-gradient(circle,${cc} 0 ${28 + k * 8}%,transparent 72%)${T.gold ? ';box-shadow:0 0 0 2px #f5b841' : ''}"></span><span class="tx"><b>${k}. ${T.name}</b><small>${esc(tierFx(k).fx[0])}</small></span><span class="au-tag ${tag[0]}">${tag[1]}</span></button>`; }).join('');
    swEl.innerHTML = AURA_COLORS.map((c, i) => `<button class="au-c ${i === curColor() ? 'on' : ''}" data-c="${i}" title="${c.name}"><i style="background:${c.c}"></i>${c.name}</button>`).join('');
    const T = AURA_TIERS[sel], price = priceOf(sel), lock = !has(sel) && !has(sel - 1), short = price - balance;
    const F = tierFx(sel);
    subEl.textContent = pet ? `${pip() ? '🦇' : '🐾'} ${pet.name} · ví ${fmt(balance)} 🪷` : `Chưa có pet · ví ${fmt(balance)} 🪷`;
    nameEl.textContent = `${T.n} ${T.name}${pip() ? ' · Píp' : ''}`; descEl.textContent = `“${F.desc}”`;
    fxEl.innerHTML = [...F.fx, pip() ? 'Màu tím đêm riêng của Píp' : 'Mọi người trong vườn đều thấy', 'Máy yếu tự giảm hiệu ứng'].map((x, i) => `<li>${i < F.fx.length ? '✓' : '·'} ${esc(x)}</li>`).join('');
    let label = '', dis = !loaded || busy, note = dev ? 'Chế độ thử (kho giả, máy này)' : '';
    if (!has(sel) && sel === 1) { label = '🎁 Nhận miễn phí'; note = 'Miễn phí, nhận một lần là của bạn mãi mãi · mọi người trong vườn thấy aura của bé'; }
    else if (!has(sel)) { label = lock ? `🔒 ${sel === 2 ? 'Nhận' : 'Mua'} ${AURA_TIERS[sel - 1].name} trước` : `Mua · ${fmt(price)} 🪷`; dis ||= lock || short > 0; if (!lock && short > 0) note = `Còn thiếu ${fmt(short)} 🪷`; else if (!lock) note = 'Mua một lần, của bạn mãi mãi (đổi pet vẫn giữ) · mua xong bấm Đeo'; }
    else if (sel === w) { label = 'Tháo aura'; dis ||= !pet; note = pip() ? 'Tháo thì Píp chỉ còn quầng tím nhỏ' : 'Đổi màu bên trái: miễn phí, lưu ngay · tháo thì bé không còn aura'; }
    else { label = pet ? `Đeo cho ${pet.name}` : 'Đeo'; dis ||= !pet; if (!pet) note = 'Bạn chưa nuôi pet · đeo khi có pet'; }
    btn.textContent = label + ' (Space)'; btn.disabled = dis; alt.hidden = has(sel); noteEl.textContent = note;
  }
  function select(k) { if (k === sel) return; sel = k; render(); }
  function pickColor(i) {
    if (busy || pip() || i === curColor()) return; color = i; render();
    const k = wornTier(); if (k < 1 || !pet || sel !== k) return; // đang đeo aura và đang xem bậc đó: lưu màu luôn
    busy = true; act({ op: 'wear', pet: pet.id, item: AURA_TIERS[k].id, color: i }).then(() => toast(`Đổi màu ${AURA_COLORS[i].name} · cả vườn thấy ở lần tải kế`)).catch((e) => toast(ERR[e?.code] || 'Không đổi được màu, thử lại nhé', true)).finally(() => { busy = false; render(); });
  }
  async function press() {
    if (!els || busy || !loaded) return;
    const k = sel, id = AURA_TIERS[k].id;
    busy = true; render();
    try {
      if (!has(k) && k === 1) { // ① Mầm: nhận miễn phí (giá 0), pet chưa đeo aura thì đeo luôn cho bé
        await act({ op: 'buy', item: id }).catch((e) => { if (e?.code !== 'da-co') throw e; }); owned.add(id); // da-co / dup (bấm lại / mạng chập): coi như đã có, không báo lỗi
        if (pet && !wornTier()) { await act({ op: 'wear', pet: pet.id, item: id, ...(color != null && !pip() ? { color } : {}) }); if (!ls('au-first-1')) { ls('au-first-1', '1'); fx?.burst(); } toast(`Đã nhận ① Mầm ✨ · ${pet.name} đang đeo, cả vườn thấy ở lần tải kế`); }
        else toast('Đã nhận ① Mầm ✨ · bấm Đeo để đeo cho bé');
      }
      else if (!has(k)) { await act({ op: 'buy', item: id }); toast(`Đã mua ${AURA_TIERS[k].n} ${AURA_TIERS[k].name} ✨ · bấm Đeo để đeo cho bé`); }
      else if (!pet) return;
      else if (k === wornTier()) { await act({ op: 'unwear', pet: pet.id, slot: 'aura' }); color = null; toast(`${pet.name} đã tháo aura`); }
      else {
        await act({ op: 'wear', pet: pet.id, item: id, ...(color != null && !pip() ? { color } : {}) });
        if (!ls(`au-first-${k}`)) { ls(`au-first-${k}`, '1'); fx?.burst(); } // lần đầu đeo bậc này: pháo sáng 2 s (chỉ máy mình)
        toast(`${pet.name} đeo ${AURA_TIERS[k].n} ${AURA_TIERS[k].name} ✨`);
      }
    } catch (e) { toast(ERR[e?.code] || 'Không làm được, thử lại nhé', true); } finally { busy = false; render(); }
  }

  try {
    store = await getStore();
    dev = !store.on && !!session?.local;
    if (!store.on && !dev) failMsg = 'Cửa hàng chưa nối Worker, thử lại sau nhé.';
    else { await load(); loaded = true; sel = TIERS.find((T) => !has(T.k))?.k || wornTier(); } // mở ở bậc kế cần mua (đủ bộ: bậc đang đeo)
  } catch (e) { failMsg = 'Không tải được cửa hàng Aura, thử mở lại sau nhé.'; console.warn('[aura]', e?.code || e?.message || e); }

  return {
    mount(left, right) {
      left.innerHTML = `<div class="au-hd"><h1>✨ Aura cho pet · bán quanh năm</h1><p>① Mầm nhận miễn phí · mua một lần, của bạn mãi mãi (đổi pet vẫn giữ) · mua lần lượt từng bậc · đổi màu miễn phí</p></div>
<div class="au-pets" hidden></div><div class="au-list"></div><div class="au-col"><div class="au-sec">🎨 Màu aura</div><div class="au-sw"></div><div class="au-note" style="margin-top:6px">Màu lưu khi bé đang đeo aura; chưa chọn thì theo kiểu pet.</div></div>`;
      right.innerHTML = `<div class="au-info"><div class="au-sub"></div><h2></h2><p class="au-desc"></p><ul class="au-fx"></ul><div class="au-note au-msg" hidden></div>
<div class="au-bot"><button class="au-btn" disabled>…</button><button class="au-btn alt">✨ Mặc thử (không mất tiền)</button><span class="au-note"></span></div></div>`;
      const q = (s) => left.querySelector(s) || right.querySelector(s);
      els = { listEl: q('.au-list'), swEl: q('.au-sw'), btn: q('.au-btn'), alt: q('.au-btn.alt'), noteEl: q('.au-bot .au-note'), subEl: q('.au-sub'), nameEl: q('.au-info h2'), descEl: q('.au-desc'), fxEl: q('.au-fx'), msgEl: q('.au-msg'), petsEl: q('.au-pets'), colWrap: q('.au-col') };
      els.petsEl.addEventListener('click', (e) => { const b = e.target.closest('[data-pet]'); if (b) setPet(b.dataset.pet); });
      els.listEl.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) select(Number(b.dataset.k)); });
      els.swEl.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) pickColor(Number(b.dataset.c)); });
      els.btn.addEventListener('click', press);
      els.alt.addEventListener('click', () => { fx?.burst(); toast(`Đang mặc thử ${AURA_TIERS[sel].n} ${AURA_TIERS[sel].name} ở khung xem trước`); });
      setPreview(); render();
    },
    unmount() { els = null; gen++; },
    key: press,
    dispose() { alive = false; els = null; gen++; },
  };
}
