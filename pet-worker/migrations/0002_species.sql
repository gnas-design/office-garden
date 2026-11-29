-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Copyright (c) 2026 SangLN
-- Mở đủ 5 loài (thêm rắn): bảng pets có CHECK species chỉ 4 loài; SQLite không sửa được CHECK nên dựng lại bảng.
-- Bảng nhỏ (≤ 20 hàng). Chạy một lần sau 0001; dữ liệu giữ nguyên.
CREATE TABLE pets_new (
  id          TEXT PRIMARY KEY,
  owner       TEXT NOT NULL,
  owner_name  TEXT NOT NULL,
  species     TEXT NOT NULL CHECK (species IN ('cat','dog','goose','pig','snake')),
  breed       TEXT NOT NULL,
  name        TEXT NOT NULL,
  name_lc     TEXT NOT NULL UNIQUE,
  renames     INTEGER NOT NULL DEFAULT 0,
  plot        INTEGER NOT NULL,
  level       INTEGER NOT NULL DEFAULT 1,
  xp          INTEGER NOT NULL DEFAULT 0,
  no REAL NOT NULL, sach REAL NOT NULL, vui REAL NOT NULL, than REAL NOT NULL,
  poop INTEGER NOT NULL DEFAULT 0, poop_acc REAL NOT NULL DEFAULT 0, poop_age REAL NOT NULL DEFAULT 0,
  upd_at      INTEGER NOT NULL,
  care_at     INTEGER NOT NULL,
  care_day    TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok','board')),
  board_at    INTEGER,
  prio_until  INTEGER,
  prev_owner  TEXT,
  abandoned   INTEGER NOT NULL DEFAULT 0,
  offer_to    TEXT,
  offer_until INTEGER,
  sulk_until  INTEGER,
  last_stroke INTEGER,
  look        TEXT NOT NULL DEFAULT '{}',
  owners_hist TEXT NOT NULL DEFAULT '[]',
  day         TEXT,
  daily       TEXT NOT NULL DEFAULT '{}',
  ver         INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL
);
INSERT INTO pets_new SELECT id, owner, owner_name, species, breed, name, name_lc, renames, plot, level, xp, no, sach, vui, than, poop, poop_acc, poop_age,
  upd_at, care_at, care_day, status, board_at, prio_until, prev_owner, abandoned, offer_to, offer_until, sulk_until, last_stroke, look, owners_hist, day, daily, ver, created_at FROM pets;
DROP TABLE pets;
ALTER TABLE pets_new RENAME TO pets;
CREATE INDEX pets_owner ON pets(owner);
