-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Copyright (c) 2026 SangLN
-- Nhật ký kéo Elo về cơ bản cho người không chơi trong kỳ top 3 ("ghi đè về cơ bản"; vận hành duyệt).
-- Elo nằm ở Convex (fightStats.pvpElo, splendorStats.elo); Worker ghi lại ai bị kéo, Elo cũ, để khôi phục (convex top3:undoReset).
-- day = ngày chốt (thứ Năm, giờ VN); UNIQUE (game, email, day): chạy lại / chạy bù không ghi đôi.
CREATE TABLE elo_resets (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  game  TEXT NOT NULL,
  name  TEXT,
  old   INTEGER NOT NULL,
  new   INTEGER NOT NULL,
  day   TEXT NOT NULL,
  at    INTEGER NOT NULL,
  UNIQUE (game, email, day)
);
