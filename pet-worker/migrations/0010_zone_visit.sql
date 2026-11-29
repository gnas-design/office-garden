-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Copyright (c) 2026 SangLN
-- Lượt ghé khu mới; src/visit.js. Chỉ THÊM bảng, không sửa bảng cũ, không chỉ mục phụ.
-- Một dòng mỗi (ngày VN, khu, email); via = card | chip | self (lần đầu trong ngày). Dòng cũ hơn 90 ngày xoá trong cron 00:00 VN (không cron mới).
CREATE TABLE zone_visit (day TEXT NOT NULL, zone TEXT NOT NULL, email TEXT NOT NULL, via TEXT NOT NULL, PRIMARY KEY(day, zone, email));
