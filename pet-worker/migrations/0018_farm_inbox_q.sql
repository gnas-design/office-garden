-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Copyright (c) 2026 SangLN
-- 🧺 Hái giùm = hái trộm nông sản thật.
-- farm_inbox kind 'pick' từ nay: n = phần nông sản NGƯỜI HÁI lấy (lạng), q = sản lượng cả các luống (lạng; chủ còn q − n), beds = số luống,
-- gộp MỘT dòng mỗi loại cây mỗi lần hái. Dòng cũ (≤ 14 ngày) có q NULL: n = cả luống về kho chủ, máy khách in kiểu cũ.
-- Phải chạy TRƯỚC khi deploy Worker mới (GET /farm/me đọc hai cột này).
ALTER TABLE farm_inbox ADD COLUMN q INTEGER;
ALTER TABLE farm_inbox ADD COLUMN beds INTEGER;
