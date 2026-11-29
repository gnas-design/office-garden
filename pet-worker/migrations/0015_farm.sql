-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Copyright (c) 2026 SangLN
-- 🌾 Nông Trại Vui Vẻ đợt 1; bảo mật; vận hành.
-- Số 0015: 0014 đã giữ cho Đại Chiến C9. Chỉ THÊM bảng; không đụng bảng pet / players / ledger.
-- Không có cột tiền: 🪷 nằm ở ví Công Đức (players.balance + ledger). Mọi UPDATE farm_users / farm_plots kèm `ver = ?` + câu GUARD (txn_guard).

-- Người chơi nông trại. cells: bitmask 16 ô của lưới 4 × 4 đã mở (mặc định 6 ô 3 × 2 góc trước = 119), đi theo người.
-- helps: JSON đếm trong ngày VN { day, pts (điểm thu đã tính, trần 1.500), posts (POST /farm/* trần 400), sell (🪷 đã bán, van FARM_SELL_DAY_MAX),
--        picks (lượt hái giùm), water (ruộng đã tưới hộ), aids (mã yêu cầu gần nhất), helpDay (ngày đổi công tắc Nhận giúp) }.
-- robot_from / robot_until: khoảng thuê rô-bốt; robot_calc_at: rô-bốt đã làm tới đâu (bảo mật 9.5 số 5: không chạy hai lần).
CREATE TABLE farm_users (
  email         TEXT PRIMARY KEY,
  name          TEXT NOT NULL DEFAULT '',
  xp            INTEGER NOT NULL DEFAULT 0,
  lv            INTEGER NOT NULL DEFAULT 1,
  cells         INTEGER NOT NULL DEFAULT 119,
  gift          INTEGER NOT NULL DEFAULT 0,
  helps         TEXT NOT NULL DEFAULT '{}',
  robot_from    INTEGER,
  robot_until   INTEGER,
  robot_calc_at INTEGER,
  seen_at       INTEGER NOT NULL DEFAULT 0,
  read_at       INTEGER NOT NULL DEFAULT 0,
  plot_moved_at INTEGER,
  ver           INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL
);

-- Ruộng. beds: JSON 16 luống (src/farm/rules.js), summary: JSON tóm tắt công khai (tên chủ, cấp, ô mở, công tắc, rô-bốt) cho GET /farm/map.
-- Cả hai ghi lại trong CÙNG batch mỗi lần ruộng đổi (vận hành: /farm/map chỉ đọc 1 dòng mỗi ruộng, không bảng luống riêng).
-- meta: JSON đếm trong ngày của ruộng { day, wateredBy, picks, pickBy }. hold_until: giữ chỗ chưa gieo (48 giờ làm việc), NULL khi đã gieo.
CREATE TABLE farm_plots (
  plot        INTEGER PRIMARY KEY,
  email       TEXT UNIQUE,
  wave        INTEGER NOT NULL DEFAULT 1,
  claimed_at  INTEGER,
  hold_until  INTEGER,
  beds        TEXT NOT NULL DEFAULT '[]',
  meta        TEXT NOT NULL DEFAULT '{}',
  summary     TEXT NOT NULL DEFAULT '{}',
  ver         INTEGER NOT NULL DEFAULT 0
);
-- Đợt 1: 2 làng × 6 ruộng = 12 suất: 1–6 Làng Giếng Đình (bắc quảng trường giếng), 7–12 Làng Bờ Tre (nam). Thiết kế chỉnh hình v1
INSERT INTO farm_plots (plot, wave) VALUES (1, 1), (2, 1), (3, 1), (4, 1), (5, 1), (6, 1), (7, 1), (8, 1), (9, 1), (10, 1), (11, 1), (12, 1);

-- Kho: 's:<cây>' hạt, 'c:<cây>' nông sản (đơn vị lạng, 10 = 1 kg), 'fert' phân chuồng, 'pd:<ngày>' số cục phân pet đã dọn trong ngày (đổi 4 cục = 1 phân).
CREATE TABLE farm_inv (email TEXT NOT NULL, item TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0 CHECK (n >= 0), PRIMARY KEY (email, item));

-- Điểm theo kỳ: 'w<ngày chốt thứ Năm>' (tuần) và 's<năm>-<mùa>' (mùa); cộng dồn trong cùng batch lúc thu.
CREATE TABLE farm_score (email TEXT NOT NULL, period TEXT NOT NULL, pts INTEGER NOT NULL DEFAULT 0, harvests INTEGER NOT NULL DEFAULT 0, stars3 INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (email, period));
CREATE INDEX farm_score_period ON farm_score(period, pts DESC);

-- Hàng chờ khi hết ruộng trống.
CREATE TABLE farm_queue (email TEXT PRIMARY KEY, at INTEGER NOT NULL);

-- Nhật ký (lưu từ ngày đầu, luật): lotus = 🪷 vào / ra của hành động (chỉ thống kê, số dư thật ở ledger). Xoá > 180 ngày ở cron 00:00.
CREATE TABLE farm_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, email TEXT NOT NULL, "do" TEXT NOT NULL, crop TEXT, n INTEGER NOT NULL DEFAULT 0, lotus INTEGER NOT NULL DEFAULT 0, other TEXT);
CREATE INDEX farm_log_at ON farm_log(at);

-- Hộp tin: tưới hộ / thu hoạch hộ / dọn giùm (chỉ thông báo, không trả lời). Xoá > 14 ngày ở cron 00:00.
CREATE TABLE farm_inbox (id INTEGER PRIMARY KEY AUTOINCREMENT, to_email TEXT NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, from_email TEXT NOT NULL, from_name TEXT NOT NULL DEFAULT '', crop TEXT, n INTEGER NOT NULL DEFAULT 0, pts INTEGER NOT NULL DEFAULT 0, line INTEGER);
CREATE INDEX farm_inbox_to ON farm_inbox(to_email, at);
CREATE INDEX farm_inbox_from ON farm_inbox(from_email, at);
