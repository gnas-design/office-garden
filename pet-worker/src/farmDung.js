// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🌾 Dọn phân pet ⇒ 💩 phân pet cho Nông Trại: mỗi cục dọn = +1 phân pet (món 'poop', bán được), tối đa 10 cục / ngày VN.
// Chạy TRONG batch POST /act sẵn có của Vườn Pet (+2 câu, không thêm request, không đổi luật 🪷 hốt phân, không đụng bảng pet).
// Đếm cục trong farm_inv 'pd:<ngày>' (cron 00:00 xoá ngày cũ, farm.js farmDaily); câu thứ hai cộng phần phân mới đạt được vào 'fert'
// = min(10, mới ÷ 4) − min(10, cũ ÷ 4), đọc lại dòng đếm vừa cộng trong cùng batch (chia nguyên SQLite).
// Bật bằng env FARM_DUNG = '1' (wrangler.jsonc vars): tắt thì /act y như cũ (0 câu thêm). Bật mà bảng farm_* chưa có (Worker lên trước migration 0015):
// bỏ qua, kiểm 1 lần / 10 phút / isolate.
// Giờ mở đợt Nông Trại (FARM_OPEN_AT, secret): số ms hoặc ISO đầy đủ; trống = mở ngay; sai định dạng ⇒ coi như ĐÓNG.
// Để ở đây (gói chính đã nạp sẵn) vì hốt phân trong /act cũng theo giờ mở; farm.js dùng lại.
const CLOSED = 8.64e15, ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
export const openAt = (env) => {
  const v = String(env?.FARM_OPEN_AT ?? '').trim(); if (!v) return 0;
  const t = /^\d{1,16}$/.test(v) ? Number(v) : ISO.test(v) ? Date.parse(v) : NaN;
  return Number.isFinite(t) && t >= 0 ? t : CLOSED;
};
// Hốt phân ⇒ phân chuồng chỉ chạy khi bật FARM_DUNG VÀ đã tới giờ mở (12:00 tự bật cùng lúc mở public, không cần deploy lại).
export const dungOn = (env, now) => env?.FARM_DUNG === '1' && openAt(env) <= now;
const DUNG_PER = 1, DUNG_DAY = 10;
let READY = { at: -1e15, v: false };
export async function farmReady(db, now) {
  if (now - READY.at > 600_000) { READY = { at: now, v: !!(await db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'farm_inv'").first()) }; }
  return READY.v;
}
export function dungStmts(db, email, n, day) {
  const k = `pd:${day}`;
  return [
    db.prepare('INSERT INTO farm_inv (email, item, n) VALUES (?, ?, ?) ON CONFLICT(email, item) DO UPDATE SET n = n + excluded.n').bind(email, k, n),
    // Số D1 gắn vào câu có thể thành REAL: CAST về số nguyên trước khi chia / lấy MIN (DUNG_PER = 1: mỗi cục 1 phân, kẹp trần ngày).
    db.prepare(`INSERT INTO farm_inv (email, item, n) SELECT ?1, 'poop', MIN(${DUNG_DAY}, CAST((SELECT n FROM farm_inv WHERE email = ?1 AND item = ?2) AS INTEGER) / ${DUNG_PER})
      - MIN(${DUNG_DAY}, CAST((SELECT n FROM farm_inv WHERE email = ?1 AND item = ?2) - ?3 AS INTEGER) / ${DUNG_PER}) WHERE 1
      ON CONFLICT(email, item) DO UPDATE SET n = n + excluded.n`).bind(email, k, n),
  ];
}
