// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Cửa hàng "Đua xe": 3 tab (Xe, Đồ, Nâng cấp). Xe và Đồ chỉ hiện đồ của hạng hiện tại và hạng kế (đồ hạng kế là bóng tối có ổ khoá); Nâng cấp hiện các xe đã có.
// Phần logic (mua, mặc, nâng cấp) thuần số liệu trên `data` (cùng cấu trúc save.js); shopHtml dựng HTML bảng.
import { SHOP_TABS, BIKES, GEAR, GEAR_SLOTS, STAT_KEYS, STAT_LABEL, UPGRADE_COST, UPGRADE_MAX, DEFAULT_LOOK, TIERS, CURRENCY } from './data.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const bikeById = (id) => BIKES.find((b) => b.id === id) || BIKES[0];
const gearById = (id) => GEAR.find((g) => g.id === id);

// ---- Trạng thái trên data ----
export const ownsBike = (data, id) => id === 'cub' || (data.owned?.bike || []).includes(id);
export const ownsGear = (data, id) => (gearById(id)?.price === 0) || (data.owned?.gear || []).includes(id);
export const equippedBike = (data) => (ownsBike(data, data.equipped?.bike) ? data.equipped.bike : 'cub');
export const equippedGear = (data, slot) => { const id = data.equipped?.[slot]; return id && gearById(id)?.slot === slot && ownsGear(data, id) ? id : DEFAULT_LOOK[slot]; };
export const upgradeLevel = (data, bikeId, stat) => Math.max(0, Math.min(UPGRADE_MAX, data.upgrades?.[bikeId]?.[stat] | 0));
export function effectiveStats(data, bikeId = equippedBike(data)) {
  const b = bikeById(bikeId), out = {};
  for (const k of STAT_KEYS) out[k] = b.stats[k] + upgradeLevel(data, b.id, k);
  return out;
}
// Màu đồ đang mặc (cho sprite) và giáp của mũ.
export function lookOf(data) {
  const col = (slot) => gearById(equippedGear(data, slot)).color;
  return { helmet: col('helmet'), jacket: col('jacket'), gloves: col('gloves'), paint: col('paint') };
}
export const armorOf = (data) => gearById(equippedGear(data, 'helmet'))?.armor || 0;

// ---- Danh sách món ----
export function items(tab) {
  if (tab === 'bike') return BIKES.map((b) => ({ ...b, tab }));
  if (tab === 'gear') return GEAR.map((g) => ({ ...g, tab, pips: [] })).sort((a, b) => GEAR_SLOTS.findIndex((s) => s.id === a.slot) - GEAR_SLOTS.findIndex((s) => s.id === b.slot) || a.tier - b.tier || a.price - b.price);
  return [];
}
// Đồ hiện ra: hạng người chơi và hạng kế (khoá); xa hơn chưa hiện. Tab Nâng cấp: mọi xe đã có.
export function visibleItems(tab, tier, data = null) {
  if (tab === 'upgrade') return BIKES.filter((b) => (data ? ownsBike(data, b.id) : b.id === 'cub')).map((b) => ({ ...b, tab, locked: false }));
  return items(tab).filter((i) => i.tier <= tier + 1).map((i) => ({ ...i, locked: i.tier > tier }));
}

const owned = (data, item) => (item.tab === 'bike' ? ownsBike(data, item.id) : ownsGear(data, item.id));
export function canBuy(data, item) {
  if (item.locked || item.tier > data.tier) return 'Chưa mở';
  if (owned(data, item)) return 'Đã có';
  if (data.xu < item.price) return `Không đủ ${CURRENCY}`;
  return null;
}
// Mua xe / đồ (sở hữu vĩnh viễn, mua xong tự dùng / mặc). Trả lý do thất bại hoặc null.
export function buy(data, item) {
  const why = canBuy(data, item);
  if (why) return why;
  data.xu -= item.price;
  data.owned = { ...data.owned };
  if (item.tab === 'bike') {
    data.owned.bike = [...(data.owned.bike || []), item.id];
    data.equipped = { ...data.equipped, bike: item.id };
  } else {
    data.owned.gear = [...(data.owned.gear || []), item.id];
    data.equipped = { ...data.equipped, [item.slot]: item.id };
  }
  return null;
}
// Dùng xe / mặc đồ đã có.
export function equip(data, tab, id) {
  if (tab === 'bike') { if (!ownsBike(data, id)) return false; data.equipped = { ...data.equipped, bike: id }; return true; }
  const g = gearById(id);
  if (!g || !ownsGear(data, id)) return false;
  data.equipped = { ...data.equipped, [g.slot]: id };
  return true;
}
// Nâng cấp một chỉ số của xe đã có (tối đa +2 vạch: 800, rồi 1600). Trả lý do thất bại hoặc null.
export function upgrade(data, bikeId, stat) {
  if (!ownsBike(data, bikeId) || !STAT_KEYS.includes(stat)) return 'Chưa có xe';
  const lv = upgradeLevel(data, bikeId, stat);
  if (lv >= UPGRADE_MAX) return 'Đã tối đa';
  const cost = UPGRADE_COST[lv];
  if (data.xu < cost) return `Không đủ ${CURRENCY}`;
  data.xu -= cost;
  data.upgrades = { ...data.upgrades, [bikeId]: { ...(data.upgrades?.[bikeId] || {}), [stat]: lv + 1 } };
  return null;
}

// ---- HTML ----
const pips = (n, up = 0, max = 5) => `<span class="pips">${'●'.repeat(n)}<b>${'●'.repeat(up)}</b><i>${'●'.repeat(Math.max(0, max - n - up))}</i></span>`;
export function shopHtml(data, tab) {
  const tierName = (t) => TIERS[Math.min(TIERS.length, t) - 1].name;
  const list = visibleItems(tab, data.tier, data);
  let lastSlot = null;
  const statRows = (it, upgradable) => STAT_KEYS.map((k) => {
    const lv = upgradeLevel(data, it.id, k), nx = lv < UPGRADE_MAX ? UPGRADE_COST[lv] : 0;
    return `<div class="stat"><span>${STAT_LABEL[k]}</span>${pips(it.stats[k], lv, 7)}${upgradable ? (nx ? `<button class="up" data-act="up:${it.id}:${k}" ${data.xu < nx ? 'disabled' : ''}>+${nx}</button>` : '<em>tối đa</em>') : ''}</div>`;
  }).join('');
  const cards = list.length ? list.map((it) => {
    const head = it.tab === 'gear' && it.slot !== lastSlot ? (lastSlot = it.slot, `<div class="shop-slot">${GEAR_SLOTS.find((s) => s.id === it.slot).icon} ${GEAR_SLOTS.find((s) => s.id === it.slot).label}</div>`) : '';
    if (it.locked) return `${head}<div class="shop-card locked"><div class="ic">${it.icon}</div><div class="nm">???</div><div class="lk">🔒 Mở ở hạng ${esc(tierName(it.tier))}</div></div>`;
    if (tab === 'upgrade') {
      const eq = equippedBike(data) === it.id;
      return `<div class="shop-card bike ${eq ? 'eq' : ''}"><div class="ic">${it.icon}</div><div class="nm">${esc(it.name)}${eq ? ' ✓' : ''}</div><div class="st">${statRows(it, true)}</div></div>`;
    }
    if (it.tab === 'bike') {
      const own = ownsBike(data, it.id), eq = equippedBike(data) === it.id, why = own ? null : canBuy(data, it);
      const btn = own ? (eq ? '<button class="ghost on" disabled>✓ Đang dùng</button>' : `<button data-act="equip:bike:${it.id}">Dùng xe</button>`) : `<button data-act="buy:bike:${it.id}" ${why ? 'disabled' : ''}>${why || `Mua ${it.price} ${CURRENCY}`}</button>`;
      return `${head}<div class="shop-card bike ${eq ? 'eq' : ''}"><div class="ic">${it.icon}</div><div class="nm">${esc(it.name)}</div><div class="lk">${esc(it.note)}</div><div class="st">${statRows(it, false)}</div><div class="pr">${own ? 'Đã có' : `${it.price} ${CURRENCY}`}</div><div class="bt">${btn}</div></div>`;
    }
    const own = ownsGear(data, it.id), eq = equippedGear(data, it.slot) === it.id, why = own ? null : canBuy(data, it);
    const btn = own ? (eq ? '<button class="ghost on" disabled>✓ Đang mặc</button>' : `<button data-act="equip:gear:${it.id}">Mặc</button>`) : `<button data-act="buy:gear:${it.id}" ${why ? 'disabled' : ''}>${why || `Mua ${it.price} ${CURRENCY}`}</button>`;
    return `${head}<div class="shop-card ${eq ? 'eq' : ''}"><div class="ic" style="color:${it.color};text-shadow:0 0 0 ${it.color}"><span class="sw" style="background:${it.color}"></span>${it.icon}</div><div class="nm">${esc(it.name)}</div>${it.note ? `<div class="lk">${esc(it.note)}</div>` : ''}<div class="pr">${it.price ? `${it.price} ${CURRENCY}` : 'Có sẵn'}</div><div class="bt">${btn}</div></div>`;
  }).join('') : `<div class="shop-empty">Chưa có xe nào để nâng cấp.</div>`;
  const tabs = SHOP_TABS.map((t) => `<button class="tab ${t.id === tab ? 'on' : ''}" data-act="tab:${t.id}">${t.icon} ${t.label}</button>`).join('');
  const sub = tab === 'bike' ? 'mua xe, đổi xe' : tab === 'upgrade' ? 'nâng cấp từng chỉ số (tối đa +2 vạch)' : 'đồ chỉ để đẹp, riêng mũ fullface giảm 10 % máu mất';
  return `<h1 style="font-size:26px">CỬA HÀNG</h1><div class="sub">${CURRENCY} của bạn: <b style="color:#fde68a">${data.xu}</b> · hạng ${esc(tierName(data.tier))} · ${sub}</div>
    <div class="shop-tabs">${tabs}</div><div class="shop-grid">${cards}</div><div class="row"><button class="ghost" data-act="menu">← Về menu (Esc)</button></div>`;
}
