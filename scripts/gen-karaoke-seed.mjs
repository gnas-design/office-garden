// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Sinh migration nạp sẵn kho bài karaoke Việt (Karaoke VIP, bảng karaoke_songs) từ các file JSON trong data/.
// Chạy: node scripts/gen-karaoke-seed.mjs   (thêm --check: chỉ kiểm các file SQL khớp JSON, không ghi)
// norm tính đúng như pet-worker/src/karaoke.js: fold(`${title} ${channel}`).slice(0, 200) (bỏ dấu, a–z 0–9 và dấu cách).
//
// CÁCH THÊM MỘT ĐỢT BÀI MỚI ("cứ dần dần"):
//  1. Tìm bài (YouTube, bản beat / lời chạy chữ, nhúng được qua oEmbed, 2–8 phút, kênh karaoke ổn định, không trùng đợt cũ);
//     lấy videoId, tên, kênh (oEmbed title / author_name), thời lượng giây (lengthSeconds trang watch).
//  2. Tạo data/karaoke-seed-<tên>.json = mảng [{ vid, title, channel, sec, genre }] (genre chỉ để tài liệu, không vào SQL).
//  3. Thêm một dòng vào BATCHES bên dưới: { json: 'data/karaoke-seed-<tên>.json', sql: 'NNNN_karaoke_seed_<tên>.sql' } với NNNN = số migration kế tiếp.
//  4. node scripts/gen-karaoke-seed.mjs → sinh file SQL (INSERT OR IGNORE: bài đã có trong kho giữ nguyên, chạy lại an toàn).
//  5. Commit cả JSON lẫn SQL; vận hành chạy migration (npm run migrate:prod) sau migration cũ. Vid trùng giữa các đợt vô hại (OR IGNORE) nhưng nên tránh.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BATCHES = [
  { json: 'data/karaoke-seed.json', sql: '0012_karaoke_seed.sql', note: 'đợt 1: kinh điển mọi thế hệ (bolero, ballad, pop, rap, nhạc trẻ, xuân, tiệc)' },
  { json: 'data/karaoke-seed-hit.json', sql: '0013_karaoke_seed_hit.sql', note: 'đợt 2: bài hot ~08–11/2026 (BXH / trending, Anh Trai Say Hi, nhạc phim, TikTok, rap Việt, ballad mới)' },
];
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const AT = 1762646400000; // added_at cố định (09/11/2026 00:00 UTC) để file sinh ra ổn định
const VID_RE = /^[A-Za-z0-9_-]{11}$/;
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

const allSeen = new Set();
let bad = 0;
for (const B of BATCHES) {
const songs = JSON.parse(fs.readFileSync(path.join(root, B.json), 'utf8'));
const seen = new Set();
const rows = songs.map((s) => {
  if (!VID_RE.test(s.vid)) throw new Error('vid sai: ' + s.vid);
  if (seen.has(s.vid)) throw new Error('vid trùng trong đợt: ' + s.vid);
  if (allSeen.has(s.vid)) console.warn('vid trùng đợt trước (vô hại, OR IGNORE):', s.vid);
  seen.add(s.vid); allSeen.add(s.vid);
  if (!(s.sec >= 60 && s.sec <= 900)) throw new Error('sec ngoài 60–900: ' + s.vid);
  const title = String(s.title).replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  const channel = String(s.channel || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  const norm = fold(`${title} ${channel}`).slice(0, 200);
  return `(${q(s.vid)}, ${q(title)}, ${q(channel)}, ${s.sec | 0}, ${q(norm)}, 0, NULL, 'seed', ${AT}, '[]', 0)`;
});
const sql = `-- 🎤 Karaoke VIP: nạp sẵn ${rows.length} bài karaoke Việt vào karaoke_songs, ${B.note} (sinh bởi scripts/gen-karaoke-seed.mjs từ ${B.json}; ĐỪNG sửa tay).
-- Chạy sau 0011_karaoke.sql (và các đợt seed trước). INSERT OR IGNORE: bài đã có trong kho (người dùng thêm trước) giữ nguyên. plays = 0, hidden = 0, added_by = 'seed'.
-- Bài hỏng về sau: cơ chế báo hỏng (broken_by ≥ 2 người) hoặc admin ẩn (hidden) xử lý, không cần migration mới.
INSERT OR IGNORE INTO karaoke_songs (vid, title, channel, sec, norm, plays, last_at, added_by, added_at, broken_by, hidden) VALUES
${rows.join(',\n')};
`;
const out = path.join(root, 'pet-worker/migrations', B.sql);
if (process.argv.includes('--check')) {
  if (fs.readFileSync(out, 'utf8') !== sql) { console.error(B.sql + ' lệch ' + B.json); bad++; } else console.log('khớp', B.sql, rows.length);
} else { fs.writeFileSync(out, sql); console.log('ghi', rows.length, 'bài →', path.relative(root, out)); }
}
if (bad) process.exit(1);
