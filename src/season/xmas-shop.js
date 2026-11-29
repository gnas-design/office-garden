// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎄 Cửa hàng Noel = tab của trang Phòng thay đồ #/thay-do (src/thay-do.js, mockup noel/03).
// Chunk lười, chỉ nạp khi mở trang. Tab chỉ hiện trong mùa: Worker trả me.xmShop (giờ máy chủ); local không Worker thì theo xm-time.js (?xmnow=).
// Ví 🪷 + kho từ Worker pet (GET /garden → me.balance / me.items), mua POST /shop {op:'buy', item:'xm-<id>'} (Worker kiểm giá / mùa / trùng / ví).
// Mặc / Cởi = đổi NHÁP avatar.outfit của trang (trang lưu people:saveAvatar MỘT lần khi rời). Mua xong không tự mặc. Mặc thử = chỉ đổi khung xem trước.
import * as THREE from 'three';
import { createCharacter, animateCharacter } from '../world.js';
import { OUTFITS_XM, XM_TABS, dress } from './xmas-outfits.js';
import { XM_AVATAR, XM_SEASON } from '../../pet-worker/src/shop.js';
import { xmSeason, xmFake, xmPhase, xmNow, xmOpenAt, xmLiked, xmSetLiked } from './xm-time.js';
import { duoOf } from './xm-doi.js';
import { genderDefaults } from '../avatar.js';

const ITEMS = Object.keys(XM_AVATAR).map((id, i) => ({ id, no: i + 1, price: XM_AVATAR[id].price, ...OUTFITS_XM[id], lim: XM_AVATAR[id].cap || null })).filter((x) => x.name);
const GL = { f: 'Nữ', m: 'Nam', u: 'Chung' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const rnd = (n = 16) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* chế độ riêng tư */ } return null; };
const fmt = (n) => Number(n || 0).toLocaleString('vi-VN');
const ERR = { 'het-mua': 'Cửa hàng Noel đã đóng', 'het-hang': 'Bộ này vừa hết hàng · chờ chợ nhượng lại nhé', 'da-co': 'Bạn đã có bộ này rồi', money: 'Chưa đủ 🪷 để mua', busy: 'Đang bận, thử lại sau chút nhé', net: 'Mất mạng rồi, thử lại nhé', off: 'Cửa hàng chưa nối Worker', bad: 'Món này không bán' };
// 👤 Lọc theo dáng nhân vật (thiết kế 8d): nam thấy Chung + Nam, nữ thấy Chung + Nữ; công tắc xm-xemhet hiện thêm bộ khác dáng (mờ, mặc thử được, không mua được).
const gKey = (d) => (d?.gender === 'female' ? 'f' : 'm');
const flipG = (k) => (k === 'f' ? 'm' : 'f');
const gName = (k) => (k === 'f' ? 'nữ' : 'nam');
const seeAll = () => ls('xm-xemhet') === '1';
const sameG = (x, k) => x.g === 'u' || x.g === k;
const tabsFor = (k) => XM_TABS.map(([t, n]) => [t, t === 'party' && k === 'm' ? '🎉 Tiệc' : n]);
/** Ảnh nhỏ: bộ hợp dáng vẽ theo dáng nháp; bộ khác dáng (chỉ khi bật công tắc) vẽ theo dáng ngược lại. Đổi dáng thì vẽ lại. */
function thumbMgr(def, role, getDraft, onThumbs) {
  let k = null, stops = [], runs = {}, started = {};
  const emit = () => onThumbs({ ...(runs.own || {}), ...(runs.other || {}) });
  const run = (name, avatar, ids) => { if (started[name]) return; started[name] = 1; stops.push(makeThumbs(def, role, avatar, ids, (t) => { runs[name] = t; emit(); })); };
  return {
    sync() {
      const d = getDraft(), g = gKey(d);
      if (g !== k) { stops.forEach((f) => f()); stops = []; runs = {}; started = {}; k = g; }
      run('own', d, ITEMS.filter((x) => sameG(x, g)).map((x) => x.id));
      if (seeAll()) run('other', { ...d, gender: g === 'f' ? 'male' : 'female' }, ITEMS.filter((x) => !sameG(x, g)).map((x) => x.id));
    },
    stop() { stops.forEach((f) => f()); stops = []; },
  };
}
const TO = XM_SEASON.to.split('-').reverse().join('/'); // '31/12'
// 💞 Đồ đôi (thiết kế 8e): nhãn "Có bản đôi" + khi mặc thử, bóng mờ người kia (dáng ngược, mặc bộ đôi) đứng cạnh trong khung xem trước.
const mateName = (id) => { const m = duoOf(id); return m && OUTFITS_XM[m] ? `${OUTFITS_XM[m].emoji} ${OUTFITS_XM[m].name}` : ''; };
const pairTag = (id) => (duoOf(id) ? `💞 Có bản đôi: ${mateName(id)}` : '');
function ghostOf(id, def, role) {
  const mate = duoOf(id), o = mate && OUTFITS_XM[mate]; if (!o) return null;
  try {
    const gender = o.g === 'f' ? 'female' : 'male', av = { ...genderDefaults(gender), outfit: 'none' };
    const c = createCharacter({ ...def, id: 'xm-ghost', name: 'Bạn đôi' }, role, { seated: false, avatar: av }); dress(c, mate, av);
    c.root.traverse((x) => { if (!x.material) return; const mk = (m) => { const n = m.clone(); n.transparent = true; n.opacity = Math.min(n.opacity ?? 1, 0.4); n.depthWrite = false; return n; }; x.material = Array.isArray(x.material) ? x.material.map(mk) : mk(x.material); });
    return c;
  } catch (e) { console.warn('[xmas] bóng đôi', e?.message || e); return null; }
}

const CSS = `.xms-hd h1{margin:0;font-size:19px;font-weight:900;letter-spacing:-.3px;color:#fff1e6}.xms-hd p{margin:3px 0 0;font-size:12px;color:#a79bc0}
.xms-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 8px}
.xms-tab{padding:4px 11px;border-radius:999px;font-size:12px;font-weight:800;border:1px solid rgba(250,204,21,.25);color:#d6cde6;background:rgba(255,255,255,.03)}
.xms-tab.on{color:#1a0b2e;background:#facc15;border-color:#facc15}
.xms-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:138px;gap:8px;align-content:start;padding:2px}
.xms-it{position:relative;border-radius:12px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.1);padding:4px 6px 6px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:1px;color:inherit;overflow:hidden}
.xms-it .th{width:100%;height:78px;display:flex;align-items:center;justify-content:center;font-size:36px}.xms-it .th img{max-width:100%;max-height:100%;filter:drop-shadow(0 4px 8px rgba(0,0,0,.6))}
.xms-it .nm{font-size:11.5px;font-weight:700;line-height:1.15}
.xms-pill{margin-top:auto;align-self:flex-start;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:800;white-space:nowrap;background:rgba(250,204,21,.16);color:#fde68a;border:1px solid rgba(250,204,21,.45)}
.xms-pill.own{background:rgba(34,197,94,.14);color:#86efac;border-color:rgba(34,197,94,.45)}.xms-pill.worn{background:rgba(236,72,153,.18);color:#fbcfe8;border-color:rgba(236,72,153,.6)}
.xms-it.offg{opacity:.55;border-style:dashed}.xms-gtag{position:absolute;right:5px;top:3px;font-size:9.5px;font-weight:800;color:#c4b5fd;background:rgba(0,0,0,.45);padding:0 5px;border-radius:999px;z-index:1}.xms-xh{margin-top:8px;width:100%;padding:6px 10px;border-radius:10px;font-size:12px;font-weight:800;color:#d6cde6;background:rgba(255,255,255,.04);border:1px dashed rgba(255,255,255,.25)}.xms-xh.on{color:#fde68a;border-color:rgba(250,204,21,.6);background:rgba(250,204,21,.1)}
.xms-it.poor{opacity:.6}.xms-it.sel{border-color:#facc15;background:rgba(250,204,21,.08);box-shadow:0 0 0 1px #facc15 inset}
.xms-star{position:absolute;right:5px;top:4px;font-size:12px}
.xms-rare{position:absolute;left:0;top:6px;padding:1px 7px 1px 5px;border-radius:0 999px 999px 0;font-size:9.5px;font-weight:900;background:linear-gradient(90deg,#a855f7,#ec4899);color:#fff;box-shadow:0 2px 6px rgba(0,0,0,.5);z-index:1}
.xms-it.rare{border-color:rgba(236,72,153,.55);box-shadow:0 0 14px rgba(168,85,247,.25)}
.xms-info{flex:1;display:flex;flex-direction:column;gap:6px;min-height:0}
.xms-tag{font-size:12px;font-weight:900;color:#fde68a;letter-spacing:.04em}
.xms-info h2{margin:0;font-size:20px;font-weight:900;color:#fff1e6;line-height:1.25}
.xms-price{font-size:14px;font-weight:800;color:#fde68a}.xms-price span{color:#a79bc0;font-weight:700}
.xms-desc{margin:4px 0 0;font-size:13px;color:#e2e8f0;font-style:italic;line-height:1.5}
.xms-sub{font-size:12px;color:#a79bc0;line-height:1.45}
.xms-bot{margin-top:auto;display:flex;flex-direction:column;gap:8px}
.xms-btn{height:48px;padding:0 16px;border-radius:12px;border:0;font-weight:900;font-size:15px;color:#1a0b2e;background:linear-gradient(180deg,#fbbf24,#f59e0b);box-shadow:0 8px 22px rgba(245,158,11,.3)}
.xms-btn.wear{color:#fff;background:linear-gradient(180deg,#ef4444,#b91c1c);box-shadow:0 8px 22px rgba(185,28,28,.35)}
.xms-btn[disabled]{background:transparent;border:1px solid rgba(139,147,167,.35);color:#8b93a7;opacity:.75;box-shadow:none;cursor:default}
.xms-btn2{height:42px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.04);font-weight:800;font-size:14px}
.xms-pill.warn{background:rgba(249,115,22,.2);color:#fdba74;border-color:rgba(249,115,22,.6)}.xms-pill.out{background:rgba(239,68,68,.22);color:#fca5a5;border-color:rgba(239,68,68,.6)}.xms-it.out{opacity:.6}
.xms-lim{padding:9px 10px;border-radius:12px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);text-align:center}.xms-lim small{display:block;font-size:10.5px;font-weight:800;color:#a79bc0;letter-spacing:.05em}.xms-lim b{display:block;font-size:22px;font-weight:900;color:#fff;margin:1px 0}.xms-lim b i{font-style:normal;color:#fbcfe8}.xms-lim b i.warn{color:#fdba74}.xms-lim b i.out{color:#fca5a5}
.xms-bar{height:6px;border-radius:999px;background:rgba(255,255,255,.12);overflow:hidden;margin:4px 0}.xms-bar span{display:block;height:100%;background:linear-gradient(90deg,#f59e0b,#ef4444)}.xms-lim em{font-style:normal;font-size:11px;color:#c9bfe0;line-height:1.4}.xms-lim em b{display:inline;font-size:11px;color:#fde68a;margin:0}
.xms-note{font-size:11px;color:#8b93a7;line-height:1.35;min-height:15px}
.xms-msg{color:#cbd5e1;font-size:14px;line-height:1.5;margin-top:8px}
.xms-it.lock{cursor:pointer}.xms-heart{position:absolute;right:5px;top:3px;font-size:13px}.xms-liked{position:absolute;left:6px;bottom:30px;font-size:9.5px;font-weight:800;color:#fbcfe8}
.xms-duo{display:flex;gap:8px}.xms-duo button{flex:1}.xms-btn2.on{background:#fbcfe8;color:#831843;border-color:#fbcfe8}
.xms-pr{position:absolute;left:5px;top:3px;font-size:12px;z-index:1}.xms-pair{font-size:12px;font-weight:800;color:#fbcfe8}.xms-pill.lk{background:rgba(255,255,255,.06);color:#d6cde6;border-color:rgba(255,255,255,.22)}
.xms-cd{padding:10px;border-radius:12px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);text-align:center}.xms-cd small{display:block;font-size:11px;font-weight:800;color:#a79bc0;letter-spacing:.06em}.xms-cd b{display:block;font-size:30px;font-weight:900;color:#fff;font-variant-numeric:tabular-nums;margin:2px 0}
.td-tabs button[data-t="xmas"]{border-color:#facc15}.td-tabs button[data-t="xmas"].on{background:#b91c1c;color:#fff;border-color:#facc15}`;

/** Ảnh thẻ: dựng nhân vật mình mặc từng bộ (MỘT renderer tạm), chụp PNG; làm dần vài bộ mỗi nhịp cho khỏi giật. Trả hàm huỷ. */
export function makeThumbs(def, role, avatar, ids, done) {
  let r = null, alive = true, i = 0;
  const out = {};
  try {
    const W0 = 220, H0 = 170;
    r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1); r.setSize(W0, H0, false); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(22, W0 / H0, 0.1, 50);
    sc.add(new THREE.HemisphereLight(0xffffff, 0x6b5a8a, 1.4)); const kl = new THREE.DirectionalLight(0xfff4e0, 2); kl.position.set(2, 4, 3); sc.add(kl);
    cam.position.set(1.3, 1.25, 5.6); cam.lookAt(0, 1.08, 0);
    const step = () => {
      if (!alive) return;
      for (let n = 0; n < 3 && i < ids.length; n++, i++) {
        const id = ids[i], av = { ...avatar, outfit: 'none' };
        const c = createCharacter(def, role, { seated: false, avatar: av }); dress(c, id, av); animateCharacter(c, 'walker', 0.3, false);
        sc.add(c.root); r.render(sc, cam); out[id] = r.domElement.toDataURL('image/png'); sc.remove(c.root);
        c.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      }
      done({ ...out });
      if (i < ids.length) setTimeout(step, 16); else { r.dispose(); r = null; }
    };
    setTimeout(step, 30);
  } catch (e) { console.warn('[xmas] thumbnail', e?.message || e); r?.dispose(); }
  return () => { alive = false; r?.dispose(); r = null; };
}

/** 🔒 Teaser v2 "sắp mở 14/11" (thiết kế): 21 bộ đủ màu + tên + mô tả, mặc thử trong khung giữa (chỉ pv.char, không đụng nháp, không lưu); nút mua khoá; 💖 Muốn mua (localStorage xm-thich). KHÔNG gọi /shop (chỉ đọc ví qua /garden đã có). 0 ghi. */
async function createTeaser({ getStore, getDraft, pv, toast, def, role }) {
  const def0 = { def, role };
  const OPEN = XM_SEASON.from.split('-').reverse().join('/'); // '14/11'
  let els = null, thumbs = {}, tab = 'all', sel = 0, balance = null, alive = true, timer = 0, liked = xmLiked();
  const tm = thumbMgr(def0.def, def0.role, getDraft, (t) => { thumbs = t; if (alive) render(); });
  const gk = () => gKey(getDraft());
  const vis = () => ITEMS.filter((x) => seeAll() || sameG(x, gk()));
  const offG = (x) => !sameG(x, gk());
  const t0 = performance.now(), base = xmNow(), nowMs = () => base + (performance.now() - t0), openAt = xmOpenAt(base);
  const list = () => (tab === 'all' ? vis() : vis().filter((x) => x.tabs.includes(tab)));
  const cur = () => list()[sel] || null;
  const pvOf = (it) => ({ ...getDraft(), ...(offG(it) ? { gender: gk() === 'f' ? 'male' : 'female' } : {}), outfit: it.id });
  try { const store = await getStore(); if (store.on) { const g = await store.garden(true); balance = Number(g?.me?.balance) || 0; } } catch { balance = null; } // ví chỉ để hiện; lỗi thì ẩn
  const remind = () => ls('xm-nhac') === '1';
  const tick = () => {
    if (!els) return;
    const ms = openAt - nowMs();
    if (ms <= 0) { els.cdEl.innerHTML = '<small>CỬA HÀNG NOEL</small><b>Đã mở bán!</b><small>Thoát ra rồi vào lại phòng để mua</small>'; return; }
    const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), p = (n) => String(n).padStart(2, '0');
    els.cdEl.innerHTML = `<small>MỞ BÁN SAU</small><b>${d ? `${d} ngày ` : ''}${p(Math.floor(s / 3600) % 24)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}</b><small>${OPEN} · 00:00 giờ VN</small>`;
  };
  function render() {
    if (!els) return;
    const { left, gridEl, tagEl, nameEl, priceEl, descEl, bellEl, likeEl, xhEl } = els, items = list(), it = cur();
    left.querySelectorAll('.xms-tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    left.querySelector('[data-tab="all"]').textContent = `Tất cả ${vis().length}`;
    xhEl.classList.toggle('on', seeAll()); xhEl.textContent = `👀 Xem cả bộ dáng ${gName(flipG(gk()))} (${ITEMS.filter(offG).length})`;
    const keep = left.scrollTop;
    gridEl.innerHTML = items.map((x, i) => { const free = !x.price, th = thumbs[x.id];
      return `<button class="xms-it lock ${free ? 'free' : ''} ${x.rare ? 'rare' : ''} ${offG(x) ? 'offg' : ''} ${i === sel ? 'sel' : ''}" data-i="${i}">${offG(x) ? `<span class="xms-gtag">Dáng ${gName(x.g)}</span>` : ''}${liked.includes(x.id) ? '<span class="xms-heart">💖</span>' : ''}${x.rare ? '<span class="xms-rare">💎 Siêu hiếm</span>' : duoOf(x.id) ? '<span class="xms-pr" title="Có bản đôi">💞</span>' : ''}<div class="th">${th ? `<img alt="" src="${th}">` : '❔'}</div><div class="nm">${esc(x.name)}</div>${free ? `<span class="xms-pill own">Miễn phí · nhận ${OPEN}</span>` : `<span class="xms-pill lk">🔒 ${x.price} 🪷${x.lim ? ` · ${x.lim} bộ` : ''}</span>`}</button>`; }).join('');
    left.scrollTop = keep;
    if (!it) return;
    const free = !it.price;
    tagEl.textContent = `${it.rare ? '💎 SIÊU HIẾM · ' : it.star ? '⭐ MÓN ĐINH · ' : ''}${GL[it.g].toUpperCase()}`;
    nameEl.textContent = `${it.emoji} ${it.name}`;
    priceEl.innerHTML = `${it.price ? `giá mở bán: ${it.price} 🪷${it.lim ? ` · cả công ty chỉ ${it.lim} bộ` : ''}` : 'Miễn phí'}${balance != null ? ` <span>· ví ${fmt(balance)} 🪷</span>` : ''}`;
    descEl.textContent = `“${it.desc}”`; els.pairEl.textContent = pairTag(it.id); els.pairEl.hidden = !duoOf(it.id);
    likeEl.textContent = liked.includes(it.id) ? '💖 Đã chọn' : '💖 Muốn mua'; likeEl.classList.toggle('on', liked.includes(it.id));
    bellEl.textContent = remind() ? '🔔 Đã bật nhắc · bấm để tắt' : '🔔 Nhắc tôi khi mở';
  }
  function select(i) {
    sel = i; const it = cur();
    if (it) { pv.char(pvOf(it)); pv.ghost?.(ghostOf(it.id, def, role)); pv.jump?.(); } // mặc thử: chỉ khung xem trước, không đụng nháp, không lưu; 💞 bóng bạn đôi đứng cạnh
    pv.chip(`👀 Đang ngắm · mở bán ${OPEN} · xoay để xem kỹ`);
    render();
  }
  return {
    locked: true, openDay: OPEN,
    owns: () => false,
    mount(left, right) {
      left.innerHTML = `<div class="xms-hd"><h1>🎄 Cửa hàng Noel · <span style="color:#fbcfe8">sắp mở</span></h1><p>${ITEMS.length} bộ Giáng sinh · mở bán ${OPEN} 00:00 tới hết ${TO}</p></div>
<div class="xms-tabs">${tabsFor(gk()).map(([k, t]) => `<button class="xms-tab" data-tab="${k}">${t}</button>`).join('')}</div><div class="xms-list"></div><button class="xms-xh"></button><div class="xms-note" style="margin-top:8px">Có 1 bộ 💎 siêu hiếm · 💖 = bạn muốn mua.</div>`;
      right.innerHTML = `<div class="xms-info"><div class="xms-tag"></div><h2></h2><div class="xms-pair" hidden></div><div class="xms-price"></div><p class="xms-desc"></p><div class="xms-cd"></div>
<div class="xms-bot"><button class="xms-btn" disabled>🔒 Mua được từ ${OPEN}</button><div class="xms-duo"><button class="xms-btn2 xms-like"></button><button class="xms-btn2 xms-bell"></button></div><span class="xms-note">Ngắm thoải mái, chọn ô nào nhân vật mặc thử ô đó (chỉ xem, không lưu). Để dành 🪷 tới ${OPEN} nhé.</span></div></div>`;
      const q = (sl) => left.querySelector(sl) || right.querySelector(sl);
      els = { left, gridEl: q('.xms-list'), tagEl: q('.xms-tag'), nameEl: q('.xms-info h2'), priceEl: q('.xms-price'), descEl: q('.xms-desc'), cdEl: q('.xms-cd'), bellEl: q('.xms-bell'), likeEl: q('.xms-like'), xhEl: q('.xms-xh'), pairEl: q('.xms-pair') };
      els.xhEl.addEventListener('click', () => { ls('xm-xemhet', seeAll() ? null : '1'); tm.sync(); select(0); });
      els.gridEl.addEventListener('click', (e) => { const c = e.target.closest('[data-i]'); if (c) select(Number(c.dataset.i)); });
      left.querySelector('.xms-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b && b.dataset.tab !== tab) { tab = b.dataset.tab; select(0); } });
      els.likeEl.addEventListener('click', () => { const it = cur(); if (!it) return; liked = liked.includes(it.id) ? liked.filter((x) => x !== it.id) : [...liked, it.id]; xmSetLiked(liked); render(); });
      els.bellEl.addEventListener('click', () => { if (remind()) { ls('xm-nhac', null); toast('Đã tắt nhắc'); } else { ls('xm-nhac', '1'); toast(`🔔 Sẽ nhắc bạn khi cửa hàng mở ${OPEN} (lần mở app đầu tiên)`); } render(); });
      tick(); clearInterval(timer); timer = setInterval(tick, 1000);
      select(0);
      tm.sync(); // đổi dáng ở tab Nhân vật: vẽ lại ảnh theo dáng mới
    },
    unmount() { clearInterval(timer); els = null; },
    key() {},
    dispose() { alive = false; clearInterval(timer); els = null; tm.stop(); },
  };
}

/** Tab 🎄 Cửa hàng Noel. opts: { session, def, role, getStore(), getDraft(), setOutfit(id|'none'), pv, toast(text, err), onChange() }.
 * Trả Promise<null (ngoài mùa) | { owns(id), mount(left, right), unmount(), key(), dispose(), locked? (teaser trước 14/11, openDay) }>. */
export async function createXmas({ session, def, role, getStore, getDraft, setOutfit, pv, toast, onChange }) {
  if (!document.getElementById('css-xms')) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'css-xms', textContent: CSS }));
  let els = null, thumbs = {}, owned = new Set(), stock = {}, ban = {}, loadAt = 0, balance = 0, loaded = false, busy = false, sel = 0, tab = 'all', failMsg = '', store = null, devMode = false, alive = true;
  const worn = () => getDraft().outfit;
  const tm = thumbMgr(def, role, getDraft, (t) => { thumbs = t; if (alive) render(); });
  const gk = () => gKey(getDraft());
  const vis = () => ITEMS.filter((x) => seeAll() || sameG(x, gk()));
  const offG = (x) => !sameG(x, gk());
  const pvOf = (id) => { const it = ITEMS.find((x) => x.id === id); return it && offG(it) ? { gender: gk() === 'f' ? 'male' : 'female' } : {}; };
  const liked = xmLiked(); // 💖 từ teaser: xếp lên đầu lưới (sort ổn định; chưa có 💖 thì giữ thứ tự cũ)
  const byHeart = (a) => (liked.includes(a.id) ? 0 : 1);
  const list = () => { const l = tab === 'all' ? vis() : vis().filter((x) => x.tabs.includes(tab)); return liked.length ? [...l].sort((a, b) => byHeart(a) - byHeart(b)) : l; };
  const cur = () => list()[sel] || null;

  const readItems = (arr) => new Set((Array.isArray(arr) ? arr : []).filter((x) => x && x.qty > 0 && XM_AVATAR[x.item]).map((x) => x.item));
  // Chạy local không Worker: suất giả để thử giao diện (một số bộ gần hết, Hầu gái hết hàng); mua giả trừ thêm một suất.
  const devStock = () => { stock = {}; ban = {}; ITEMS.forEach((x, i) => { if (!x.lim) return; const taken = (i * 5 + 3) % (x.lim + 1) + (owned.has(x.id) ? 1 : 0); stock[x.id] = Math.max(0, x.lim - taken); if (owned.has(x.id)) ban[x.id] = Math.min(x.lim, taken); }); };
  const left = (x) => (x.lim && stock[x.id] != null ? stock[x.id] : null); // số suất còn; null = không giới hạn / chưa biết
  async function load() {
    loadAt = Date.now();
    if (devMode) { balance = Number(ls('xm-shop-dev-bal') ?? 500); owned = new Set(JSON.parse(ls('xm-shop-dev-items') || '[]')); devStock(); return true; }
    const g = await store.garden(true), m = g?.me || {};
    balance = Number(m.balance) || 0; owned = readItems(m.items); stock = m.stock || {}; if (m.ban) ban = m.ban; // same không có ban: giữ bản đã có
    if (owned.size) ls('hw-owned', '1'); // Kho đồ (hw-kho.js) nạp ở lần mở sau
    return !!m.xmShop;
  }
  async function buy(it) {
    if (devMode) {
      if (!xmSeason()) throw Object.assign(new Error('het-mua'), { code: 'het-mua' });
      if (owned.has(it.id)) throw Object.assign(new Error('da-co'), { code: 'da-co' });
      if (it.lim && left(it) === 0) throw Object.assign(new Error('het-hang'), { code: 'het-hang' });
      if (balance < it.price) throw Object.assign(new Error('money'), { code: 'money' });
      balance -= it.price; owned.add(it.id); devStock(); ls('xm-shop-dev-bal', String(balance)); ls('xm-shop-dev-items', JSON.stringify([...owned])); return;
    }
    const r = await store.call('POST', '/shop', { op: 'buy', item: it.id, aid: rnd() });
    store.dirty?.();
    if (!r?.dup && r?.balance != null && Array.isArray(r.items)) { balance = Number(r.balance) || 0; owned = readItems(r.items); if (r.stock) Object.assign(stock, r.stock); if (r.ban) ban[it.id] = r.ban; } else await load();
    ls('hw-owned', '1');
  }

  // ---- Giao diện ----
  const state = (it) => (offG(it) ? 'dang' : worn() === it.id ? 'worn' : owned.has(it.id) ? 'own' : left(it) === 0 ? 'out' : balance < it.price ? 'poor' : 'price');
  function render() {
    if (!els) return;
    const { left: leftEl, gridEl, msgEl, tagEl, nameEl, priceEl, descEl, subEl, btn, btn2, noteEl, limEl } = els;
    leftEl.querySelectorAll('.xms-tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    const items = list(), it = cur(), { xhEl } = els;
    leftEl.querySelector('[data-tab="all"]').textContent = `Tất cả ${vis().length}`;
    xhEl.classList.toggle('on', seeAll()); xhEl.textContent = `👀 Xem cả bộ dáng ${gName(flipG(gk()))} (${ITEMS.filter(offG).length})`;
    msgEl.hidden = !failMsg; msgEl.textContent = failMsg; gridEl.style.display = failMsg ? 'none' : '';
    const keep = leftEl.scrollTop;
    gridEl.innerHTML = items.map((x, i) => { const st = state(x), th = thumbs[x.id], lf = left(x), lim = lf == null ? '' : ` · còn ${lf}/${x.lim}`;
      const pill = st === 'dang' ? `<span class="xms-pill out">Dáng ${gName(x.g)}</span>` : st === 'worn' ? '<span class="xms-pill worn">Đang mặc</span>' : st === 'own' ? '<span class="xms-pill own">Đã có</span>' : st === 'out' ? '<span class="xms-pill out">Hết hàng</span>' : !x.price ? '<span class="xms-pill own">Miễn phí · không giới hạn</span>' : `<span class="xms-pill ${lf != null && lf <= 2 ? 'warn' : ''}">${x.price} 🪷${lim}</span>`;
      return `<button class="xms-it ${x.rare ? 'rare' : ''} ${st === 'dang' ? 'offg' : ''} ${st === 'out' ? 'out' : ''} ${st === 'poor' ? 'poor' : ''} ${i === sel ? 'sel' : ''}" data-i="${i}">${x.rare ? '<span class="xms-rare">💎 Siêu hiếm</span>' : x.star ? '<span class="xms-star">⭐</span>' : ''}${duoOf(x.id) ? '<span class="xms-pr" title="Có bản đôi">💞</span>' : ''}<div class="th">${th ? `<img alt="" src="${th}">` : x.emoji}</div><div class="nm">${esc(x.name)}</div>${liked.includes(x.id) && st !== 'own' && st !== 'worn' ? '<span class="xms-liked">💖 Bạn đã chọn</span>' : ''}${pill}</button>`; }).join('');
    leftEl.scrollTop = keep;
    if (!it) { btn.hidden = btn2.hidden = true; return; }
    const st = state(it);
    tagEl.textContent = `${it.rare ? '💎 SIÊU HIẾM · ' : it.star ? '⭐ MÓN ĐINH · ' : ''}${GL[it.g].toUpperCase()}`;
    nameEl.textContent = `${it.emoji} ${it.name}`;
    priceEl.innerHTML = `${it.price ? `${it.price} 🪷` : 'Miễn phí'} <span>· ví ${loaded ? fmt(balance) : '…'} 🪷</span>`;
    descEl.textContent = `“${it.desc}”`; els.pairEl.textContent = pairTag(it.id); els.pairEl.hidden = !duoOf(it.id);
    const lf = left(it), mine = ban[it.id];
    limEl.hidden = !it.lim;
    if (it.lim) limEl.innerHTML = `<small>BẢN GIỚI HẠN · CẢ CÔNG TY CHỈ CÓ</small><b>${it.lim} bộ${lf != null ? ` · <i class="${lf === 0 ? 'out' : lf <= 2 ? 'warn' : ''}">${lf === 0 ? 'hết hàng' : `còn ${lf}`}</i>` : ''}</b>${lf != null ? `<div class="xms-bar"><span style="width:${Math.round((100 * lf) / it.lim)}%"></span></div>` : ''}<em>${mine ? `Bạn có <b>bản số #${mine}/${it.lim}</b>` : lf === 0 ? 'Hết hàng · chờ chợ nhượng lại' : `Mua xong bạn nhận <b>bản số #${lf != null ? it.lim - lf + 1 : '?'}/${it.lim}</b> · hết thì chờ chợ nhượng lại`}</em>`;
    subEl.textContent = [it.head && 'Có kèm đồ đội đầu: đang mặc thì mũ đang đội tạm ẩn.', it.g === 'u' && 'Bộ Chung: nhân vật nữ mặc váy, nam mặc quần.', 'Vào gym / hồ bơi / võ đài tự thay đồ tập như cũ, ra là mặc lại.'].filter(Boolean).join(' ');
    btn.hidden = btn2.hidden = false;
    btn.classList.toggle('wear', st === 'own' || st === 'worn');
    btn.disabled = !loaded || busy || st === 'poor' || st === 'out' || st === 'dang';
    btn.textContent = st === 'dang' ? (owned.has(it.id) ? `Chỉ mặc được với dáng ${gName(it.g)}` : `Bộ dáng ${gName(it.g)}: đổi dáng nhân vật ở 👤 Nhân vật để mua`) : st === 'worn' ? 'Cởi (Space)' : st === 'own' ? 'Mặc (Space)' : st === 'out' ? 'Hết hàng · 🏪 chờ chợ nhượng lại' : st === 'poor' ? `Còn thiếu ${fmt(it.price - balance)} 🪷` : it.price ? `Mua · ${it.price} 🪷${lf != null ? ` · còn ${lf}/${it.lim}` : ''}` : 'Lấy · 0 🪷';
    btn2.textContent = 'Mặc thử (không mất tiền)';
    noteEl.textContent = devMode ? 'Chế độ thử (ví + kho giả, máy này)' : 'Mua xong bấm Mặc (hoặc vào 🎒 Kho đồ). Không hoàn tiền.';
  }
  function preview(id) { pv.char({ ...getDraft(), ...pvOf(id), outfit: id || getDraft().outfit || 'none' }); pv.ghost?.(id ? ghostOf(id, def, role) : null); pv.chip(id && id !== worn() ? (duoOf(id) ? `👀 Đang thử · 💞 bên cạnh là bản đôi` : '👀 Đang thử') : null); }
  function select(i) { sel = i; preview(cur()?.id); render(); if (loaded && !busy && Date.now() - loadAt > 30_000) load().then(render).catch(() => {}); } // suất còn: đọc lại tối đa 30 s / lần
  function setTab(t) { if (t === tab) return; tab = t; sel = Math.max(0, list().findIndex((x) => x.id === cur()?.id)); select(sel); }

  async function press() {
    const it = cur(); if (!els || !it || busy || !loaded) return;
    const st = state(it);
    if (st === 'dang') return;
    if (st === 'worn') { setOutfit('none'); preview(null); toast(`Đã cởi ${it.name} · tự lưu khi rời phòng`); render(); return; }
    if (st === 'own') { setOutfit(it.id); preview(it.id); pv.jump(); toast(`Bạn mặc ${it.name} ${it.emoji} · tự lưu khi rời phòng`); render(); return; }
    if (st === 'poor' || st === 'out' || st === 'dang') return;
    busy = true; render();
    try { await buy(it); if (it.lim && left(it) === 0) toast('🎉 Bạn mua được bộ cuối cùng!'); else toast(it.price ? `Đã mua ${it.name} · còn ${fmt(balance)} 🪷 · bấm Mặc để mặc` : `Đã lấy ${it.name} · bấm Mặc để mặc`); pv.jump(); }
    catch (err) { toast(ERR[err?.code] || 'Không mua được, thử lại nhé', true); if (err?.code === 'het-hang') { stock[it.id] = 0; load().catch(() => {}).then(() => render()); } if (err?.code === 'het-mua') failMsg = 'Cửa hàng Noel đã đóng. Bộ đã mua vẫn ở 🎒 Kho đồ.'; }
    busy = false; render(); onChange?.();
  }

  // ---- Khởi động: kiểm mùa + nạp ví / kho ----
  if (xmPhase() === 'teaser') return createTeaser({ getStore, getDraft, pv, toast, def, role });
  try {
    store = await getStore();
    devMode = !store.on && !!session?.local;
    if (!store.on && !devMode) return null;
    if (!xmSeason()) return null; // đồng hồ máy (thay-do.js đã lọc; local theo ?xmnow): ngoài mùa không gọi Worker
    const open = await load();
    if (!open && !devMode && !xmFake()) return null; // Worker (giờ máy chủ) nói ngoài mùa: không có tab
    loaded = true;
  } catch (e) { console.warn('[xmas]', e?.code || e?.message || e); if (!xmSeason()) return null; failMsg = 'Không tải được cửa hàng, thử mở lại sau nhé.'; }

  return {
    owns: (id) => owned.has(id),
    mount(left, right) {
      left.innerHTML = `<div class="xms-hd"><h1>🎄 Cửa hàng Noel · tới hết ${TO}</h1><p>Giáng sinh văn phòng · mỗi bộ mua một lần, giữ mãi</p></div>
<div class="xms-tabs">${tabsFor(gk()).map(([k, t]) => `<button class="xms-tab" data-tab="${k}">${t}</button>`).join('')}</div><div class="xms-list"></div><button class="xms-xh"></button><div class="xms-msg" hidden></div>`;
      right.innerHTML = `<div class="xms-info"><div class="xms-tag"></div><h2></h2><div class="xms-pair" hidden></div><div class="xms-price"></div><p class="xms-desc"></p><div class="xms-lim" hidden></div><div class="xms-sub"></div>
<div class="xms-bot"><button class="xms-btn">…</button><button class="xms-btn2"></button><span class="xms-note"></span></div></div>`;
      const q = (s) => left.querySelector(s) || right.querySelector(s);
      els = { left, gridEl: q('.xms-list'), msgEl: q('.xms-msg'), tagEl: q('.xms-tag'), nameEl: q('.xms-info h2'), priceEl: q('.xms-price'), descEl: q('.xms-desc'), subEl: q('.xms-sub'), btn: q('.xms-btn'), btn2: q('.xms-btn2'), noteEl: q('.xms-note'), limEl: q('.xms-lim'), xhEl: q('.xms-xh'), pairEl: q('.xms-pair') };
      els.xhEl.addEventListener('click', () => { ls('xm-xemhet', seeAll() ? null : '1'); tm.sync(); sel = 0; select(0); });
      els.gridEl.addEventListener('click', (e) => { const c = e.target.closest('[data-i]'); if (c) select(Number(c.dataset.i)); });
      left.querySelector('.xms-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
      els.btn.addEventListener('click', press);
      els.btn2.addEventListener('click', () => { const it = cur(); if (it) { preview(it.id); pv.jump(); } });
      sel = Math.max(0, list().findIndex((x) => x.id === worn()));
      select(sel);
      tm.sync(); // đổi dáng ở tab Nhân vật: vẽ lại ảnh theo dáng mới
    },
    unmount() { els = null; },
    key: press,
    dispose() { alive = false; els = null; tm.stop(); },
  };
}
