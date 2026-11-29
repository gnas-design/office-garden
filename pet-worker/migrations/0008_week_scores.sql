-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Copyright (c) 2026 SangLN
-- Điểm tuần các game mới (danh hiệu top 1 tuần, KHÔNG thưởng 🪷
-- vận hành duyệt ngân sách. Chỉ THÊM bảng, không sửa bảng cũ.
-- Một dòng mỗi (email, game, ngày VN); game ∈ leaf | bat | que | loto (Gym đọc từ Convex lúc chốt, không ghi ở đây).
-- v: leaf / bat / que = 1 (đã nhặt lá / đã nghe trọn một bản bát / quẻ Thượng trong ngày); loto = số lần kinh trong ngày (≤ 20, cách nhau ≥ 60 s).
-- at: lần ghi gần nhất (ms). name: tên hiển thị lấy từ token (không từ body). Dòng cũ hơn 35 ngày xoá trong batch chốt thứ Năm (không cron mới).
CREATE TABLE week_scores (
  email TEXT NOT NULL,
  game  TEXT NOT NULL,
  day   TEXT NOT NULL,
  v     INTEGER NOT NULL,
  name  TEXT,
  at    INTEGER NOT NULL,
  PRIMARY KEY (email, game, day)
);
CREATE INDEX week_scores_day ON week_scores (day);
