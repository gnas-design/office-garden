-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Copyright (c) 2026 SangLN
-- "Chiến thần diệt phân" (vận hành duyệt): hoà số đống thì ai ĐẠT TRƯỚC thắng.
-- `at` = ms lần dọn cuối trong ngày, ghi trong chính câu upsert clean_stats sẵn có (0 dòng ghi thêm); n chỉ tăng nên `at` cuối = lúc đạt số cuối.
-- Dữ liệu cũ `at` NULL: xếp sau khi hoà.
ALTER TABLE clean_stats ADD COLUMN at INTEGER;
