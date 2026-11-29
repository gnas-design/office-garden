// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎁 Danh sách người nhận quà tính từ team.config.json (đối chiếu với kết quả "Xem thử" / dryRun của POST /admin/gift). Không gọi mạng.
// Dùng: node pet-worker/scripts/gift-list.mjs [email loại trừ ...]   (mặc định loại trừ theo src/gift-preset.js)
// Quy tắc giống convex/petAuth.js rosterEmails(): rule có name, role ≠ ignore, match có '@'. In kèm cờ đang khoá đăng nhập (chỉ để biết, vẫn nhận).
import { readFileSync } from 'node:fs';
import { GIFT_PRESET } from '../../src/gift-preset.js';
const cfg = JSON.parse(readFileSync(new URL('../../team.config.json', import.meta.url), 'utf8'));
const ex = new Set((process.argv.slice(2).length ? process.argv.slice(2) : GIFT_PRESET.exclude).map((e) => e.toLowerCase()));
const admins = new Set((cfg.admins || []).map((e) => e.toLowerCase()));
const blocked = (r) => !admins.has(r.match.toLowerCase()) && (r.blocked === true || (r.blocked !== false && ((cfg.blockedOffices || []).includes(r.office) || (cfg.blockedRoles || []).includes(r.role))));
const rows = (cfg.members || []).filter((r) => r.role !== 'ignore' && r.name && String(r.match).includes('@')).map((r) => ({ ...r, email: r.match.trim().toLowerCase() })).sort((a, b) => (a.email < b.email ? -1 : 1));
const get = rows.filter((r) => !ex.has(r.email)), out = rows.filter((r) => ex.has(r.email));
const unknown = [...ex].filter((e) => !rows.some((r) => r.email === e));
for (const r of get) console.log(`  nhận  ${r.email.padEnd(36)} ${r.name}${blocked(r) ? '  (đang khoá đăng nhập theo config)' : ''}${admins.has(r.email) ? '  (admin)' : ''}`);
for (const r of out) console.log(`  LOẠI  ${r.email.padEnd(36)} ${r.name}`);
if (unknown.length) console.log(`  !! email loại trừ không có trong config: ${unknown.join(', ')}`);
console.log(`Tổng: ${rows.length} thành viên, nhận ${get.length}, loại ${out.length}, tổng ${(get.length * GIFT_PRESET.amount).toLocaleString('vi-VN')} 🪷 (${GIFT_PRESET.amount} / người).`);
