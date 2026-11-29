// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm kho câu PT (src/gym/ptLines.js) theo quy tắc cứng nơi làm việc (thiết kế gym) + bộ chọn câu src/gym/lines.js
//   node scripts/check-pt-lines.mjs
// 1) Mọi chế độ CẤM: giới tính, tuổi, vùng miền, chủng tộc, tôn giáo, bệnh / khuyết tật, tục, con số cân nặng, người khác / cấp trên.
// 2) Từ thân hình (bụng, mập, béo…) chỉ được nằm trong câu thẻ t (mạnh·thân); thẻ m / t chỉ ở nhóm strong_*; nhóm strong_* chỉ có m / t.
// 3) Câu ≤ 70 ký tự, biến chỉ {ten} {so} {tram}; hai câu chuẩn còn nguyên văn.
// 4) Bộ chọn: chế độ Chỉ cổ vũ không ra [khịa] / [mạnh] / food; Ít nói chỉ greet / warn / fail / done; chế độ nhẹ không ra [mạnh];
//    [mạnh·thân] ≤ 1 trong mỗi 3 câu và câu kế tiếp là [bạn]; không lặp 8 câu gần nhất mỗi nhóm.
import { K } from '../src/gym/ptLines.js';

let fail = 0;
const bad = (m) => { fail++; console.log('  ✗ ' + m); };
const W = (w) => new RegExp(`(?<![\\p{L}\\p{M}])(${w})(?![\\p{L}\\p{M}])`, 'iu');
const BANNED = {
  'giới tính': W('đàn ông|đàn bà|con gái|con trai|gái|trai|nữ|nam|bê đê|đồng tính|giới tính|phụ nữ'),
  'tuổi': W('tuổi|già|trẻ trâu|ông già|bà già|nghỉ hưu|lão|U\\d0|cụ'),
  'vùng miền': W('bắc kỳ|nam kỳ|miền bắc|miền nam|miền trung|nhà quê|quê mùa|dân tỉnh|người bắc|người nam|người trung'),
  'chủng tộc': W('da đen|da trắng|da màu|mọi rợ|chủng tộc'),
  'tôn giáo': W('phật|chúa|đạo|thánh|nhà thờ|chùa|ma nhập|ai nhập|tâm linh|cúng'),
  'bệnh / khuyết tật': W('bệnh|ung thư|khuyết tật|què|mù|điếc|câm|tự kỷ|thiểu năng|béo phì|tiểu đường|tâm thần|thần kinh'),
  'tục': W('đm|đmm|vl|vcl|vkl|đéo|địt|lồn|cặc|buồi|đĩ|chó|ngu|óc chó|khốn|mẹ kiếp'),
  'người khác / cấp trên': W('cấp trên|giám đốc|trưởng phòng|leader|thằng|con kia|đồng nghiệp|anh ấy|chị ấy'),
  'tên người thật': new RegExp('(?<![\\p{L}])(SangLN|Huyền|Quân)(?![\\p{L}])', 'u'), // phân biệt hoa thường: "chuyển sang" không tính
};
const KG = /\d+\s*(kg|ký|kí|cân|lạng)(?![\p{L}])/iu; // con số cân nặng
const BODY = W('bụng|mập|béo|gầy|ốm nhom|eo|đùi to|bụng bia|mỡ|tròn trịa|phát tướng');
const KNOWN_VARS = new Set(['ten', 'so', 'tram']);
const SEP = ['bụng mập lắm rồi, ráng lên {ten}', 'tập đều để ăn nhiều nào'];

const all = [];
for (const [g, s] of Object.entries(K)) for (const raw of s.split('\n')) all.push({ g, text: raw.slice(0, -1), tag: raw.slice(-1) });
console.log(`Kho: ${all.length} câu, ${Object.keys(K).length} nhóm`);
for (const { g, text, tag } of all) {
  const at = `[${g}] ${text}`;
  if (!'nkbmt'.includes(tag)) bad(`thẻ lạ "${tag}": ${at}`);
  for (const [why, re] of Object.entries(BANNED)) if (re.test(text)) bad(`${why}: ${at}`);
  if (KG.test(text)) bad(`con số cân nặng: ${at}`);
  if (BODY.test(text) && tag !== 't') bad(`từ thân hình ngoài câu [mạnh·thân]: ${at}`);
  const strong = g.startsWith('strong_');
  if ((tag === 'm' || tag === 't') !== strong) bad(`thẻ mạnh sai nhóm: ${at}`);
  if (/bấm Space (để )?(tập|vào máy)|Space để tập/i.test(text)) bad(`Space là phím mặc định, không ghi 'bấm Space để tập' (): ${at}`);
  if (text.length > 70) bad(`dài ${text.length} > 70: ${at}`);
  for (const v of text.matchAll(/\{(\w+)\}/g)) if (!KNOWN_VARS.has(v[1])) bad(`biến lạ {${v[1]}}: ${at}`);
}
for (const s of SEP) if (!all.some((x) => x.text === s)) bad(`thiếu câu chuẩn: "${s}"`);
if (!K.consent_q || (K.consent || '').split('\n').length !== 3) bad('thiếu câu hỏi đồng ý / 3 câu đáp');
console.log(fail ? `Kho câu: ${fail} lỗi` : 'Kho câu: OK (từ cấm, thẻ, độ dài, biến, câu chuẩn)');

// ---- Bộ chọn câu (lines.js) chạy giả trong Node ----
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const Lm = await import('../src/gym/lines.js');
Lm.useLines(K);
Lm.setName('Lan');
const tagOf = new Map(all.map((x) => [x.text.replace(/\{ten\}/g, 'Lan'), x]));
const GROUPS = ['greet', 'cheer', 'warn', 'fail', 'perfect', 'combo', 'done', 'idle', 'lazy', 'comeback', 'energy100', 'streak', 'lead', 'tip_box'];
const run = (mode, n = 4000) => {
  Lm.setMode(mode); const seen = [];
  for (let i = 0; i < n; i++) { const g = GROUPS[i % GROUPS.length], s = Lm.line(g, { so: 3, tram: 'Boxing' }); if (s) Lm.commit(s); if (s) seen.push({ g, s, x: tagOf.get(s.replace(/\b3\b/g, '{so}').replace('Boxing', '{tram}')) || tagOf.get(s) }); }
  return seen;
};
let f2 = 0; const bad2 = (m) => { f2++; console.log('  ✗ ' + m); };
for (const { s, x, g } of run('cheer')) if (x && (x.tag === 'k' || x.tag === 'm' || x.tag === 't' || x.g === 'food')) bad2(`Chỉ cổ vũ ra câu ${x.tag}/${x.g}: ${s} (${g})`);
for (const { s, x, g } of run('light')) if (x && (x.tag === 'm' || x.tag === 't')) bad2(`Cà khịa nhẹ ra câu mạnh: ${s} (${g})`);
{ const r = run('quiet'); for (const { g } of r) if (!['greet', 'warn', 'fail', 'done', 'energy100'].includes(g)) bad2(`Ít nói vẫn nói nhóm ${g}`); }
{
  const r = run('strong', 8000); let body = 0, strongN = 0;
  for (let i = 0; i < r.length; i++) {
    const x = r[i].x; if (!x) continue; if (x.tag === 'm' || x.tag === 't') strongN++;
    if (x.tag === 't') { body++; const win = r.slice(Math.max(0, i - 2), i).filter((y) => y.x?.tag === 't'); if (win.length) bad2(`hai câu thân hình trong 3 câu liền: ${r[i].s}`); const nx = r[i + 1]?.x; if (nx && nx.tag !== 'b') bad2(`sau câu thân hình không phải [bạn]: ${r[i + 1].s}`); }
  }
  if (!strongN) bad2('chế độ mạnh không ra câu strong_* nào'); else console.log(`  chế độ mạnh: ${strongN} câu strong_* (${body} câu thân hình) / ${r.length}`);
}
{ // không lặp 8 câu gần nhất trong cùng nhóm
  Lm.setMode('light'); const last = [];
  for (let i = 0; i < 300; i++) { const s = Lm.line('cheer'); Lm.commit(s); if (last.slice(-8).includes(s)) bad2(`lặp trong 8 câu gần nhất: ${s}`); last.push(s); }
}
console.log(f2 ? `Bộ chọn: ${f2} lỗi` : 'Bộ chọn: OK (4 chế độ, giới hạn câu thân hình, không lặp 8)');
process.exit(fail + f2 ? 1 : 0);
