-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Copyright (c) 2026 SangLN
-- Người đạt > 2 danh hiệu tuần chọn 2 danh hiệu muốn đeo (src/titlecap.js, src/top3.js top3Keep / top3Final).
-- period = ngày chốt kỳ (thứ Năm, YYYY-MM-DD giờ VN); keep = JSON mảng 2 game đã chuẩn hoá theo thứ tự mặc định; at = lần đổi cuối (ms); n = số lần ghi trong kỳ (trần 20).
-- Ghi đè theo PK (đổi ý tới hạn thứ Sáu 10:00); chốt cuối chỉ đọc dòng at < hạn. Vài dòng / tuần.
CREATE TABLE IF NOT EXISTS title_keep (
  period TEXT NOT NULL,
  email TEXT NOT NULL,
  keep TEXT NOT NULL,
  at INTEGER NOT NULL,
  n INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (period, email)
);
