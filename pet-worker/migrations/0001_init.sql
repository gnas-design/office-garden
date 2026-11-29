-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Copyright (c) 2026 SangLN
-- Vườn Pet + ví Công Đức, bản đầu; luật.
-- Bộ đếm trong ngày nằm trong cột JSON `daily` cùng hàng (không có bảng nhật ký). Mọi UPDATE players / pets đi kèm
-- điều kiện `ver = ?` + câu chặn txn_guard (khoá lạc quan).

-- Người chơi: ai đã mở vườn hoặc có ví (kể cả chỉ chơi Đua xe). Ví nằm ngay trên hàng này.
CREATE TABLE players (
  email        TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  plot         INTEGER UNIQUE,             -- 1..20; NULL khi chưa có / đã bị thu hồi ô ()
  plot_at      INTEGER,                    -- ms: lúc được cấp ô (hoà thì thu hồi ô tạo sớm hơn, )
  plot_lost    INTEGER NOT NULL DEFAULT 0, -- 1: ô vừa bị thu hồi, lần vào sau hiện thông báo ()
  pet_id       TEXT,
  balance      INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
  imported     INTEGER NOT NULL DEFAULT 0, -- đã nhập tiền cũ moto-save ()
  streak       INTEGER NOT NULL DEFAULT 0,
  streak_best  INTEGER NOT NULL DEFAULT 0,
  streak_day   TEXT,
  freeze       INTEGER NOT NULL DEFAULT 0 CHECK (freeze BETWEEN 0 AND 2),
  swap_after   INTEGER,                    -- ms: được đổi pet / nhận pet khác từ lúc này ()
  seen_at      INTEGER NOT NULL,           -- ms: lần vào vườn gần nhất, ghi tối đa 1 lần / ngày ()
  left_at      INTEGER,                    -- ms: lúc thấy rời team qua roster ()
  day          TEXT,
  daily        TEXT NOT NULL DEFAULT '{}',
  week         TEXT,
  help_week    TEXT NOT NULL DEFAULT '{}',
  ver          INTEGER NOT NULL DEFAULT 0,
  created_at   INTEGER NOT NULL
);

-- Pet đang ở vườn (đang nuôi hoặc trên bảng). Pet rời vườn (đổi pet, về với thiên nhiên) bị xoá, để lại huy hiệu.
CREATE TABLE pets (
  id          TEXT PRIMARY KEY,
  owner       TEXT NOT NULL,
  owner_name  TEXT NOT NULL,
  species     TEXT NOT NULL CHECK (species IN ('cat','dog','goose','pig')),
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
  board_at    INTEGER,                     -- lúc lên bảng
  prio_until  INTEGER,                     -- hết ưu tiên chủ cũ = lúc mở nhận (= board_at khi chủ rời team, )
  prev_owner  TEXT,
  abandoned   INTEGER NOT NULL DEFAULT 0,  -- chủ cũ đã từ bỏ khi pet đang trên bảng ()
  offer_to    TEXT,                        -- người đầu hàng chờ đang giữ lượt nhận pet này ()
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
CREATE INDEX pets_owner ON pets(owner);

-- Sổ giao dịch chỉ thêm. (kind, ref) duy nhất chống ghi trùng; mỗi thay đổi ví một dòng.
CREATE TABLE ledger (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  email   TEXT NOT NULL,
  kind    TEXT NOT NULL,
  amount  INTEGER NOT NULL,
  ref     TEXT NOT NULL,
  day     TEXT NOT NULL,
  at      INTEGER NOT NULL,
  note    TEXT,
  UNIQUE (kind, ref)
);
CREATE INDEX ledger_email_id ON ledger(email, id DESC);
CREATE INDEX ledger_day_kind ON ledger(day, kind);

CREATE TABLE items (email TEXT NOT NULL, item TEXT NOT NULL, qty INTEGER NOT NULL DEFAULT 1 CHECK (qty >= 0), slot TEXT, PRIMARY KEY (email, item));

CREATE TABLE badges (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}', at INTEGER NOT NULL);
CREATE INDEX badges_email ON badges(email);

-- Hàng chờ nhận nuôi: thứ tự theo joined_at; xuống cuối hàng = joined_at mới.
CREATE TABLE adopt_queue (email TEXT PRIMARY KEY, joined_at INTEGER NOT NULL);
CREATE INDEX adopt_queue_joined ON adopt_queue(joined_at);

-- Ngày nghỉ: chỉ không tính kể từ mốc `from`.
CREATE TABLE holidays (day TEXT PRIMARY KEY, "from" INTEGER NOT NULL, note TEXT, by TEXT NOT NULL, at INTEGER NOT NULL);

CREATE TABLE flags (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL, kind TEXT NOT NULL, data TEXT, at INTEGER NOT NULL);
CREATE INDEX flags_at ON flags(at);

CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
INSERT INTO kv VALUES ('ver', '{"garden":0,"holiday":0}');

CREATE TABLE txn_guard (ok INTEGER NOT NULL CHECK (ok = 1));
