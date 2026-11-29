-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Copyright (c) 2026 SangLN
-- 🎁 Quà lên cấp Nông Trại (0019: 0018 là farm_inbox.q của nhánh hái giùm) C1.
-- farm_users.lvg: bitmask 10 mốc quà đã nhận (bit 0 = Cấp 5 … bit 9 = Cấp 50). Chỉ POST /farm/lvgift ghi cột này
-- (UPDATE có điều kiện `(lvg & bit) = 0 AND xp >= mốc` + GUARD cùng batch cộng kho); KHÔNG nằm trong U_COLS của updUser.
-- Hạt Công Đức nằm trong farm_inv (item 's:cd5' … 's:cd50'), sổ ví dùng ledger sẵn có (kind farm_merit / farm_merit_help): không bảng mới.
ALTER TABLE farm_users ADD COLUMN lvg INTEGER NOT NULL DEFAULT 0;
