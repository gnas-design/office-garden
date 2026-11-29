// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm chat bàn Splendor (src/splendorChat.js): tin bàn nhận ra đúng bằng tiền tố, chat văn phòng bỏ qua, tin thường không bị lọc nhầm.
// Chạy: node scripts/check-splendor-chat.mjs (thoát 1 nếu sai).
import { readFileSync } from 'node:fs';
import { TABLE_PREFIX, isTableMsg, advanceAfter } from '../src/splendorChat.js';
let fails = 0;
const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
ok(isTableMsg({ text: `${TABLE_PREFIX}chào cả bàn` }), 'tin có tiền tố là tin bàn');
ok(!isTableMsg({ text: 'chào văn phòng' }), 'tin thường không phải tin bàn');
ok(!isTableMsg({ text: '💎 Splendor ai chơi không' }), 'chỉ emoji 💎 (không có ›) không bị lọc khỏi chat văn phòng');
ok(!isTableMsg({ text: null }) && !isTableMsg(null), 'dữ liệu lạ không văng lỗi');
ok(TABLE_PREFIX.length <= 4 && 200 - TABLE_PREFIX.length >= 190, `tiền tố ngắn, còn ${200 - TABLE_PREFIX.length} ký tự cho nội dung`);
const list = [{ text: 'a' }, { text: `${TABLE_PREFIX}b` }, { text: 'c', kind: 'emoji' }];
ok(list.filter((m) => !isTableMsg(m)).length === 2 && list.filter(isTableMsg).length === 1, 'tách đúng tin văn phòng / tin bàn');
// danh sách toàn tin bàn (văn phòng lọc bỏ hết) vẫn dời mốc `after`, để lần sau chỉ đọc tin mới chứ không đọc lại 40 tin.
const tableOnly = Array.from({ length: 10 }, (_, i) => ({ id: `t${i}`, text: `${TABLE_PREFIX}m${i}`, t: 1000 + i }));
ok(tableOnly.filter((m) => !isTableMsg(m)).length === 0 && advanceAfter(tableOnly, 500, 8) === 1009, 'toàn tin bàn: mốc vẫn dời tới tin cuối');
ok(advanceAfter([{ t: 7 }], 0, 8) === 7, 'lần đầu (chưa có mốc): lấy tin cuối');
ok(advanceAfter([{ t: 7 }, { t: 9 }], 5, 8) === null, 'ít hơn 8 tin sau mốc: giữ đăng ký hiện tại');
ok(advanceAfter([], 5, 8) === null && advanceAfter([{ text: 'x' }], 0, 8) === null, 'rỗng / server cũ không có t: giữ mốc');
// Thứ tự trong chat.js: dời mốc trước lệnh bỏ qua danh sách không có tin văn phòng mới.
const src = readFileSync(new URL('../src/chat.js', import.meta.url), 'utf8');
ok(src.indexOf('advanceAfter(list') > 0 && src.indexOf('advanceAfter(list') < src.indexOf('if (loadedAt && !fresh.length) return;'), 'chat.js dời mốc trước return sớm');
console.log(fails ? `\n${fails} FAIL` : '\nPASS hết');
process.exit(fails ? 1 : 0);
