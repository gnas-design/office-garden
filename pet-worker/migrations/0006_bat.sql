-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Copyright (c) 2026 SangLN
-- 🦇 Bíp, pet mùa Halloween 2026 (src/egg.js). SQLite không sửa được CHECK nên
-- dựng lại bảng pets như 0002 (giữ nguyên dữ liệu, gồm cột poops của 0004): species thêm 'bat'; status thêm 'leaving' (pet cũ đang chia tay
-- khi chủ nhặt trứng, mốc rời = board_at). Cột plot không có CHECK: ô 21 ghi được sẵn. Trạng thái trứng ở kv 'egg:hw2026' (không thêm bảng).
-- vận hành: sao lưu D1 (wrangler d1 export) trước khi chạy.
CREATE TABLE pets_new (
  id          TEXT PRIMARY KEY,
  owner       TEXT NOT NULL,
  owner_name  TEXT NOT NULL,
  species     TEXT NOT NULL CHECK (species IN ('cat','dog','goose','pig','snake','bat')),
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
  status      TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok','board','leaving')),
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
  created_at  INTEGER NOT NULL,
  poops       TEXT
);
INSERT INTO pets_new SELECT id, owner, owner_name, species, breed, name, name_lc, renames, plot, level, xp, no, sach, vui, than, poop, poop_acc, poop_age,
  upd_at, care_at, care_day, status, board_at, prio_until, prev_owner, abandoned, offer_to, offer_until, sulk_until, last_stroke, look, owners_hist, day, daily, ver, created_at, poops FROM pets;
DROP TABLE pets;
ALTER TABLE pets_new RENAME TO pets;
CREATE INDEX pets_owner ON pets(owner);
