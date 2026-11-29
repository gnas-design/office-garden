-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Copyright (c) 2026 SangLN
-- 💩 Kinh tế phân pet: kho chung của Chợ làng = tổng phân người chơi đã bán vào trừ phần đã bán ra.
-- Không đổi farm_inv: 'fert' cũ (phân chuồng / quà / mua) giữ nguyên số, nay là phân pet KHÔNG bán được (1:1); phân tự dọn ở Vườn Pet vào món 'poop' (bán được).
CREATE TABLE IF NOT EXISTS farm_stock (item TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0 CHECK (n >= 0));
INSERT OR IGNORE INTO farm_stock (item, n) VALUES ('poop', 0);
