-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Copyright (c) 2026 SangLN
-- Bảng "🧹 Lao công Vườn Pet" (thiết kế 6.4; vận hành duyệt ngân sách D1 28/10)
-- một dòng / người / ngày (upsert cùng lô clean), tổng ở players.clean_total. Đọc: SUM theo khoảng ngày (≤ ~200 dòng), cache 60 s ở Worker.
CREATE TABLE IF NOT EXISTS clean_stats (
  day TEXT NOT NULL,
  email TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, email)
);
ALTER TABLE players ADD COLUMN clean_total INTEGER NOT NULL DEFAULT 0;
-- Mốc giờ từng cục phân còn trên sân (JSON mảng ms, ≤ 12): ị khắp sân, dọn đúng cục đã bấm (thiết kế 6.6). Không thêm dòng ghi (ghi cùng hàng pets).
ALTER TABLE pets ADD COLUMN poops TEXT;
