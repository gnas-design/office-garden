-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Copyright (c) 2026 SangLN
-- 🎤 Karaoke VIP; src/karaoke.js.
-- Chỉ THÊM bảng, không sửa bảng cũ (chạy sau 0010 đã có trên prod).
-- karaoke_plays: một dòng mỗi bài hát hết (≥ 80 % bài). email / name từ token; day (ngày VN) / period (ngày chốt thứ Năm của kỳ) do Worker tính;
-- song = videoId 11 ký tự; title / channel chép từ kho lúc ghi (không từ máy khách); parts = JSON [phủ giọng ≤40, cao độ ≤30, to đều ≤15, hết bài ≤15].
CREATE TABLE karaoke_plays (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  name TEXT,
  day TEXT NOT NULL,
  period TEXT NOT NULL,
  song TEXT NOT NULL,
  title TEXT,
  channel TEXT,
  sec_song INTEGER NOT NULL,
  sec_sung INTEGER NOT NULL,
  score INTEGER NOT NULL,
  parts TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX karaoke_plays_pe ON karaoke_plays (period, email);
CREATE INDEX karaoke_plays_ss ON karaoke_plays (song, score);
CREATE INDEX karaoke_plays_day ON karaoke_plays (day);
-- Kho bài: chỉ Worker ghi, tên / kênh / thời lượng lấy từ YouTube Data API (videos.list). norm = tên + kênh viết thường, bỏ dấu (tìm LIKE).
-- broken_by = JSON mảng email đã báo bài hỏng (mỗi người 1 lần, ≥ 2 người thì ẩn khỏi kho); hidden = 1 khi admin ẩn.
CREATE TABLE karaoke_songs (
  vid TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  channel TEXT,
  sec INTEGER NOT NULL,
  norm TEXT NOT NULL,
  plays INTEGER NOT NULL DEFAULT 0,
  last_at INTEGER,
  added_by TEXT,
  added_at INTEGER NOT NULL,
  broken_by TEXT NOT NULL DEFAULT '[]',
  hidden INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX karaoke_songs_plays ON karaoke_songs (plays);
-- Bộ đếm + cache tìm YouTube (bền, dùng chung mọi isolate / colo; KHÔNG dùng Cache API): k = 's:<câu đã chuẩn hoá>' (v = JSON kết quả, giữ 7 ngày,
-- cũng là danh sách vid hợp lệ đã qua videos.list), 'st:<ngày PT>' / 'sv:<ngày VN>:<email>' lượt tìm, 'ut:<ngày PT>' / 'uv:<ngày VN>:<email>' lượt tra 1 đơn vị,
-- 'qf:<ngày PT>' cờ Google báo hết hạn mức. Dòng cũ hơn 8 ngày xoá trong cron 00:00 VN.
CREATE TABLE karaoke_q (
  k TEXT PRIMARY KEY,
  n INTEGER NOT NULL DEFAULT 0,
  v TEXT,
  at INTEGER NOT NULL
);
