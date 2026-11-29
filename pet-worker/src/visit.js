// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đo lượt ghé khu mới.
// POST /visit { zone, via } → tối đa MỘT câu D1 (INSERT OR IGNORE bảng zone_visit, khoá chính (day, zone, email) ⇒ 1 dòng / người / khu / ngày).
// Email chỉ từ token, ngày do Worker tính (vnDay), zone phải nằm trong ZONES cố định (khớp src/khuMoi.js, test kiểm), via ∈ VIA; sai → 400.
// Ngoài cửa sổ đo [from, from + measureDays) → 200 bỏ qua, 0 ghi. Tài khoản test → 200 bỏ qua (không làm lệch số đo). Dòng > KEEP_DAYS ngày xoá ở cron 00:00.
import { vnDay, addDays } from './time.js';
import { isTester } from './testers.js';

// Khu mới đang đo. Thêm khu: thêm một dòng ở đây VÀ ở src/khuMoi.js (cùng key / from / measureDays).
export const ZONES = { 'thien-canh': { from: '2026-11-10', measureDays: 30 } };
export const VIA = ['card', 'chip', 'self'];
export const KEEP_DAYS = 90;

export function parseVisit(b) {
  const zone = b?.zone, via = b?.via;
  if (typeof zone !== 'string' || !Object.hasOwn(ZONES, zone)) return null;
  if (typeof via !== 'string' || !VIA.includes(via)) return null;
  return { zone, via };
}
export const measuring = (zone, day) => { const z = ZONES[zone]; return !!z && day >= z.from && day < addDays(z.from, z.measureDays); };

export async function visitWrite(db, user, p, now) {
  const day = vnDay(now);
  if (!measuring(p.zone, day) || isTester(user.email)) return { ok: true, counted: false };
  const r = await db.prepare('INSERT OR IGNORE INTO zone_visit (day, zone, email, via) VALUES (?, ?, ?, ?)').bind(day, p.zone, user.email, p.via).run();
  return { ok: true, counted: (r.meta?.changes || 0) > 0 };
}
// Câu dọn cho cron hằng ngày (index.js daily, try/catch riêng).
export const visitPurge = (db, now) => db.prepare('DELETE FROM zone_visit WHERE day < ?').bind(addDays(vnDay(now), -KEEP_DAYS));
