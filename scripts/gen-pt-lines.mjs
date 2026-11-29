// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Sinh src/gym/ptLines.js từ kho câu PT, thiết kế giữ. Chạy lại mỗi khi kho câu đổi
//   node scripts/gen-pt-lines.mjs [đường dẫn kho .md]
// Mỗi nhóm là một chuỗi, câu cách nhau '\n', ký tự cuối mỗi câu là mã sắc thái: n nghiêm · k khịa · b bạn · m mạnh · t mạnh·thân.
// DROP: câu bị loại khi rà quy tắc cứng nơi làm việc (dev 2, 31/10): ghi lý do để thiết kế / BA biết.
// Sau khi sinh, chạy scripts/check-pt-lines.mjs (quét từ cấm + ràng buộc chế độ mạnh).
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const src = process.argv[2] || '';
const DROP = {
  'Về rồi hả? Anh tưởng em xin nghỉ hưu luôn chứ.': 'nhắc tuổi (nghỉ hưu)',
  'Ủa {ten} hôm nay ai nhập vậy? Perfect liền tù tì!': 'ám chỉ tâm linh (ai nhập), tránh tôn giáo',
};
const TAG = { 'nghiêm': 'n', 'khịa': 'k', 'bạn': 'b', 'mạnh': 'm', 'mạnh·thân': 't' };
const md = readFileSync(src, 'utf8').split('\n');
const out = {}, dropped = [];
let g = null;
for (const raw of md) {
  const h = raw.match(/^## ([a-z_0-9]+) ·/);
  if (h) { g = h[1]; continue; }
  if (/^## /.test(raw)) { g = null; continue; }
  if (!g) continue;
  if (g === 'strong_consent') { // câu hỏi + 3 câu đáp: (Chịu) / (Nhẹ thôi) / (Chỉ cổ vũ)
    const a = raw.match(/^- \((Chịu|Nhẹ thôi|Chỉ cổ vũ)\) (.+?) \[bạn\]\s*$/), q = raw.match(/^- (.+?) \[hỏi\]\s*$/);
    if (q) out.consent_q = [q[1] + 'b'];
    if (a) (out.consent ||= [])[{ 'Chịu': 0, 'Nhẹ thôi': 1, 'Chỉ cổ vũ': 2 }[a[1]]] = a[2] + 'b';
    continue;
  }
  const m = raw.match(/^- (.+?) \[([^\]]+)\]\s*$/);
  if (!m) continue;
  const t = TAG[m[2]]; if (!t) throw new Error(`thẻ lạ "${m[2]}" ở nhóm ${g}: ${raw}`);
  if (DROP[m[1]]) { dropped.push(`${g}: ${m[1]} (${DROP[m[1]]})`); continue; }
  (out[g] ||= []).push(m[1] + t);
}
const body = Object.entries(out).map(([k, v]) => `  ${k}: ${JSON.stringify(v.join('\n'))},`).join('\n');
const n = Object.entries(out).filter(([k]) => !k.startsWith('consent')).reduce((s, [, v]) => s + v.length, 0);
const js = `// SINH TỰ ĐỘNG bởi scripts/gen-pt-lines.mjs từ: đừng sửa tay, sửa kho .md rồi chạy lại.
// Kho câu PT Bảo Sáu Múi (${n} câu, chunk lười, nạp khi vào gym). Ký tự cuối mỗi câu: n nghiêm · k khịa · b bạn · m mạnh · t mạnh·thân.
export const K = {
${body}
};
`;
writeFileSync('src/gym/ptLines.js', js);
console.log(`ptLines.js: ${n} câu, ${Object.keys(out).length} nhóm, ${Buffer.byteLength(js)} B thô, ${gzipSync(js).length} B gzip`);
if (dropped.length) console.log('Loại:\n  ' + dropped.join('\n  '));
