// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ✨ Lông mượt: thanh bền của pet, không ghi thêm.
// = 100 − 6 × số giờ thật kể từ lượt chải thành công gần nhất (Worker `last_stroke` → payload pet `stroke`; ai chải cũng tính), kẹp 0..100.
// Lượt chải thành công của mình: đặt mốc = bây giờ ngay (lạc quan) + localStorage['pet-sheen'][petId] để tải lại không mất khi chưa đồng bộ.
// Mốc ở máy chỉ là tạm: bị bỏ khi Worker đã trả kết quả lượt chải đó (clearSheen) hoặc quá LOCAL_MS, sau đó chỉ theo Worker.
// ("chải 1 lần thôi, khi nào chỉ số hạ xuống bao nhiêu thì mới cho chải lại"): chỉ cho chải khi Lông mượt < BRUSH_AGAIN_BELOW.
const KEY = 'pet-sheen', DROP_PER_H = 6, LOCAL_MS = 30 * 60_000; // 30 phút = trần thử lại lô của store (RETRY_GIVEUP_MS)
export const BRUSH_AGAIN_BELOW = 60; // mốc vùng "còn mượt" sẵn có; 100 → 60 mất ≈ 6 giờ 40 phút thật
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
export function sheenOf(d, now) {
  const w = Number(d?.stroke) || 0, l = Number(read()[d?.id]) || 0;
  const t = l > w && now - l < LOCAL_MS ? l : w; // mốc máy chỉ dùng khi mới hơn Worker và chưa quá 30 phút
  return t ? Math.max(0, Math.min(100, 100 - (DROP_PER_H * (now - t)) / 3_600_000)) : 0;
}
export function markSheen(id, now) {
  try { const m = read(); m[id] = now; const keys = Object.keys(m); if (keys.length > 20) delete m[keys[0]]; localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* riêng tư */ }
}
/** Worker đã trả kết quả lượt chải của pet này (ok hay bị từ chối): bỏ mốc ở máy, từ giờ theo `stroke` của Worker. */
export function clearSheen(id) {
  try { const m = read(); if (!(id in m)) return; delete m[id]; localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* riêng tư */ }
}
/** Còn bao lâu (ms) mới được chải lại: 0 = chải được (Lông mượt < BRUSH_AGAIN_BELOW). */
export function brushWaitMs(d, now) {
  const v = sheenOf(d, now);
  return v < BRUSH_AGAIN_BELOW ? 0 : Math.ceil(((v - BRUSH_AGAIN_BELOW) / DROP_PER_H) * 3_600_000) + 1000;
}
// 🥛 Nước / 🌿 Cỏ ("làm nước"): mốc lần cuối do Worker giữ (payload pet `drink` / `graze`, ai cho cũng tính), thanh = 100 − dropH × giờ thật
// chỉ cho lại khi thanh < again (chủ sản phẩm chốt 60). Khớp R.drink / R.graze ở pet-worker/src/rules.js (Worker cũng từ chối 'full'). dropH là đề xuất.
export const FILL = { drink: { key: 'drink', dropH: 10, again: 60 }, graze: { key: 'graze', dropH: 6, again: 60 } };
export const fillOf = (at, now, dropH) => (at ? Math.max(0, Math.min(100, 100 - (dropH * (now - at)) / 3_600_000)) : 0);
/** Còn bao lâu (ms) mới cho uống / ăn cỏ lại: 0 = được. */
export function fillWaitMs(c, d, now) {
  const v = fillOf(Number(d?.[c.key]) || 0, now, c.dropH);
  return v < c.again ? 0 : Math.ceil(((v - c.again) / c.dropH) * 3_600_000) + 1000;
}
/** vùng: ≥ 60 'shiny' (chữ "còn mượt ≈ h giờ" = giờ tới mốc 60) · 30–59 'tangle' "hơi rối" · < 30 'mess' "rối bù" */
export function sheenZone(v) {
  if (v >= 60) { const h = Math.max(0, Math.round((v - 60) / DROP_PER_H)); return { k: 'shiny', text: h ? `còn mượt ≈ ${h} giờ` : 'sắp hơi rối', color: '#fde68a' }; }
  return v >= 30 ? { k: 'tangle', text: 'hơi rối', color: '#94a3b8' } : { k: 'mess', text: 'rối bù', color: '#fb923c' };
}
