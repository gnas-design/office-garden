// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ✨ Khu mới: khai báo MỘT chỗ + đo lượt ghé.
// Gói chính chỉ giữ phần nhỏ này: danh sách khu, cờ localStorage, kiểm inside() mỗi 0,5 s, gửi POST /visit (≤ 1 lần / khu / ngày / máy).
// Thẻ "Có khu mới", chip, vệt mũi tên, mũi tên mép màn hình, viên MỚI + cột sáng ở chunk lười src/khuMoiGuide.js (main.js chỉ nạp khi khuPending() có khu).
// Thêm khu: thêm một dòng ở KHU_MOI VÀ ở ZONES của pet-worker/src/visit.js (cùng key / from / measureDays; test pet-worker kiểm khớp).
// from: ngày lên prod (vận hành sửa nếu phát hành ngày khác); days: số ngày dẫn đường; measureDays: số ngày đo lượt ghé (≥ days).
// geo = DEN (src/den/height.js). target / beacon / sign: toạ độ thế giới; inside: đã tới khu (đứng trên đảo / cầu, không tính bãi chân thang).
// known: khoá localStorage cũ cho biết người này đã từng lên khu (khỏi mời lại); seen: khoá thẻ mời cũ cần tắt khi đã thấy thẻ mới.
export const KHU_MOI = [
  { key: 'thien-canh', icon: '⛩', name: 'Thiên Cảnh Đài', blurb: 'Đảo mây: chùa, cây Bồ Đề, cờ, lô tô, bát xướng.', how: 'qua Vườn Pet, lên thang cuốn',
    from: '2026-11-10', days: 7, measureDays: 30, thumb: 'updates/khu-thien-canh.webp', known: ['den-chao'], seen: ['den-moi'],
    target: (g) => { const [x, z] = g.at(g.up, g.up.L - 0.3), dx = g.main.x - x, dz = g.main.z - z, d = Math.hypot(dx, dz); return [x + (dx / d) * 3, z + (dz / d) * 3]; },
    beacon: (g) => [g.gate.x, g.gate.z], sign: (g) => [g.gate.x + 1.15, 2.05, g.gate.z - 2.75],
    inside: (g, x, z) => g.region(x, z) === 'hi' },
];
const DAY = 86_400_000;
const L = typeof location !== 'undefined' && /^(localhost|127\.)/.test(location.hostname) ? new URLSearchParams(location.search).get('khunow') : null; // chỉ localhost: ?khunow=YYYY-MM-DD giả ngày để xem thử
export const vnDay = (ms) => (ms == null && L) || new Date((ms ?? Date.now()) + 7 * 3600e3).toISOString().slice(0, 10);
const plus = (d, n) => vnDay(Date.parse(`${d}T00:00:00+07:00`) + n * DAY);
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* ẩn danh */ } } };
const mem = {};
export const visited = (k) => !!(mem[`khu-moi:${k.key}`] || ls.get(`khu-moi:${k.key}`) || k.known?.some((x) => ls.get(x)));
export const guiding = (k, d = vnDay()) => d >= k.from && d < plus(k.from, k.days);
const measuring = (k, d) => d >= k.from && d < plus(k.from, k.measureDays);
// Khu còn dẫn đường cho người này (trong 7 ngày, chưa ghé).
export const khuPending = (d = vnDay()) => KHU_MOI.filter((k) => guiding(k, d) && !visited(k));

// via theo lối dẫn gần nhất (thẻ / chip); không có thì 'self' (tự tìm tới). Chunk dẫn đường gọi setVia.
const via = {}, arrive = [];
export const setVia = (key, v) => { via[key] = v; };
export const onKhuArrive = (fn) => arrive.push(fn);
let at = 0;
// main.js gọi mỗi khung: t (giây), pos (vị trí mình hoặc null), geo (DEN), post(body) gửi Worker (lỗi tự bỏ).
export function khuTick(t, pos, geo, post) {
  if (t < at || !pos) return; at = t + 0.5;
  const d = vnDay();
  for (const k of KHU_MOI) {
    if (!measuring(k, d) && !guiding(k, d)) continue;
    const day = `khu-ghe:${k.key}`;
    if (mem[day] === d || !k.inside(geo, pos.x, pos.z)) continue;
    const first = !(mem[`khu-moi:${k.key}`] || ls.get(`khu-moi:${k.key}`)); // chỉ cờ của mình (den-chao có thể vừa đặt cùng lúc khi chạm Chính Đài)
    mem[`khu-moi:${k.key}`] = 1; ls.set(`khu-moi:${k.key}`, '1');
    if (first) for (const fn of arrive) try { fn(k); } catch { /* bỏ */ }
    mem[day] = d; if (ls.get(day) === d) continue;
    ls.set(day, d); // cờ ngày TRƯỚC khi gửi; lỗi (404 Worker cũ / 500 / mất mạng) bỏ qua, không thử lại
    if (measuring(k, d)) post({ zone: k.key, via: via[k.key] || 'self' });
  }
}
