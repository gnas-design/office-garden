-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Copyright (c) 2026 SangLN
-- 🏆 Tượng vàng "Chiến thần dọn phân ×7" + tạm gác xẻng; điều kiện.
-- statues: MỖI EMAIL MỘT TƯỢNG (đạt ×7 lần nữa: cập nhật last / days / times, không thêm tượng). avatar = bản sao JSON ≤ 1 KB máy chủ tự lấy từ Convex
-- (NULL khi chưa lấy được, lần đọc vườn sau điền bù). Ghi cùng batch với dòng sổ 'title' ngày thứ 7 (UNIQUE ledger(kind, ref) chống trùng).
CREATE TABLE IF NOT EXISTS statues (
  email      TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  seq        INTEGER NOT NULL,          -- thứ tự xây (chỗ đặt ở máy khách)
  at         INTEGER NOT NULL,          -- lần đầu đạt ×7 (ms, lúc chốt)
  last       INTEGER NOT NULL,          -- lần đạt ×7 gần nhất (ms)
  from_day   TEXT NOT NULL,             -- ngày đầu chuỗi gần nhất (YYYY-MM-DD giờ VN)
  days       INTEGER NOT NULL,          -- chuỗi dài nhất
  times      INTEGER NOT NULL DEFAULT 1,
  avatar     TEXT,
  avatar_try INTEGER                    -- lần thử lấy avatar gần nhất (ms), giãn 10 phút khi Convex lỗi
);
-- rests: hạn tạm gác xẻng, khoá (email, ngày đạt ×7). +200 🪷 / ngày là dòng ledger kind 'rest' ref '<email>:<ngày VN>' (UNIQUE), tối đa 7 dòng / lần.
CREATE TABLE IF NOT EXISTS rests (
  email TEXT NOT NULL,
  day   TEXT NOT NULL,                  -- ngày đạt ×7 (= ngày chiến thần thứ 7)
  at    INTEGER NOT NULL,               -- lúc chốt (ms): ngày bắt đầu trả +200
  until INTEGER NOT NULL,               -- 21:00 thứ Năm tuần sau (ms)
  PRIMARY KEY (email, day)
);
