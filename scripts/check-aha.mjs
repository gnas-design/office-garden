// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm Aha trợ lý bước 1: node scripts/check-aha.mjs [-v] (không ghi file, không cần Convex / mạng)
// 1) Bộ não kịch bản src/aha/brain.js: ≥ 40 câu hỏi (luật), 20 câu đùa, 4 chip đều trả lời đúng nhóm, câu lạ ra "chưa học" + Góp ý,
//    câu hỏi mẫu không dấu / có dấu khớp đúng luật, không đùa về người thật, không hỏi / nhận mật khẩu.
// 2) Chunk: src/aha/ nạp lười (không nằm trong gói tải ngay), ≤ 15 KB gzip tính cả chunk dùng chung nó kéo theo (trừ phần đã tải ngay);
//    0 Convex / relay / fetch trong src/aha/. Từ 03/11: chunk Aha ≤ 12 KB (brain.js tách chunk con lười ≤ 7 KB).
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RULES, JOKES, CHIPS, answer, norm, greetLine, UNKNOWN } from '../src/aha/brain.js';
import { createTurn, TURN_MS, mmss } from '../src/aha/turn.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const verbose = process.argv.includes('-v');
let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log(`${c ? '✓' : '✗'} ${m}`); };

// ---- 1. Bộ não ----
ok(RULES.length >= 40, `Số câu hỏi kịch bản: ${RULES.length} (≥ 40)`);
ok(JOKES.length === 20, `Câu đùa: ${JOKES.length} (= 20)`);
ok(new Set(RULES.map((r) => r.id)).size === RULES.length, 'id luật không trùng');
ok(RULES.every((r) => r.k.every((k) => k === norm(k))), 'mọi từ khoá đã ở dạng bỏ dấu / chữ thường');
const ctx = { name: 'Test', tasks: [{ id: 'CTO-1', title: 'A', status: 'in_progress' }, { id: 'CTO-2', title: 'B', status: 'review' }] };
const want = { 'Task của tôi': 'task', 'Cách dùng app': 'howto', 'Văn phòng có gì vui?': 'fun', 'Kể chuyện vui': 'joke' };
for (const [label, q] of CHIPS) ok(answer(q, ctx).id === want[label], `chip "${label}" → ${answer(q, ctx).id}`);
const cases = [['quen mat khau', 'login'], ['Quên mật khẩu rồi', 'login'], ['làm sao để ngồi ghế', 'sit'], ['vườn pet ở đâu', 'pet'], ['đua xe', 'racer'], ['chúng ta đi đâu', 'unknown'],
  ['hôm nay mấy giờ', 'time'], ['tôi muốn góp ý', 'feedback'], ['bạn là ai', 'who'], ['có task nào review không', 'review'], ['photobooth', 'booth'], ['zoom camera', 'camera'], ['xyz qwe', 'unknown']];
for (const [q, id] of cases) { const a = answer(q, ctx).id; ok(a === id, `"${q}" → ${a}${a === id ? '' : ` (mong ${id})`}`); }
const unk = answer('asdf ghjk', ctx); ok(unk.t === UNKNOWN && unk.fb, 'câu lạ: "chưa học" + nút Góp ý');
ok(answer('task cua toi', ctx).t.includes('2 task') && answer('task cua toi', { tasks: [] }).t.includes('không có task'), 'trả lời task đếm đúng (có / không có task)');
ok(greetLine(true).includes('Em là Aha'), 'câu chào đầu ngày là câu giới thiệu');
const allText = [...RULES.map((r) => (typeof r.t === 'string' ? r.t : r.t(ctx))), ...JOKES].join('\n');
ok(!/(?<![\p{L}])(Huyền|Quân)(?![\p{L}])/u.test(allText), 'không nhắc tên người thật (ngoài "SangLN")');
ok(!/(nhập|gõ|gửi) (cho em )?mật khẩu/i.test(allText), 'không xin mật khẩu');
ok(JOKES.every((j) => j.length <= 120), 'câu đùa ≤ 120 ký tự');

// ---- 1b. Lượt mượn (turn.js: một Aha cho cả văn phòng, 5 phút / người) ----
{
  const P = (o) => new Map(Object.entries(o).map(([n, act]) => [n, act === undefined ? {} : { act }]));
  let A = createTurn('An');
  ok(A.sync(P({ Binh: 'aha', Cuc: undefined }), 1000) === 'Binh', 'vào muộn: ảnh chụp ready có act aha → biết Bình đang mượn');
  ok(A.sync(P({ Binh: 'run:hop', Cuc: undefined }), 2000) === 'Binh' && A.sync(P({ Binh: undefined }), 3000) === 'Binh', 'gym ghi đè / xoá act: KHÔNG coi là đã trả');
  ok(mmss(A.left(61_000)) === '4:00', `đồng hồ còn lại theo lúc máy mình thấy (${mmss(A.left(61_000))})`);
  ok(A.sync(P({ Binh: 'aha:off' }), 4000) === null, 'aha:off → Aha rảnh');
  A.sync(P({ Binh: 'aha' }), 5000); ok(A.sync(P({}), 6000) === null, 'người mượn rời phòng (mất khỏi bảng relay) → rảnh');
  A.sync(P({ Binh: 'aha' }), 10_000); ok(A.sync(P({ Binh: 'aha' }), 10_000 + TURN_MS) === null, 'đủ 5 phút từ lúc thấy aha → rảnh (dù chưa thấy aha:off)');
  ok(A.sync(P({ Binh: 'aha' }), 20_000 + TURN_MS) === null, 'hết giờ rồi: act aha cũ còn trong bảng không mở lại lượt');
  A.sync(P({ Binh: undefined }), 21_000 + TURN_MS); ok(A.sync(P({ Binh: 'aha' }), 22_000 + TURN_MS) === 'Binh', '…thấy act khác rồi aha mới thì là lượt mới');
  // Giành cùng lúc (≤ 3 s): xếp theo tên, mọi máy ra cùng kết quả; người đang giữ thắng người tới sau.
  A = createTurn('Binh'); const B = createTurn('An'), C = createTurn('Cuc');
  A.take(0); A.sync(P({ An: 'aha' }), 400); B.take(100); B.sync(P({ Binh: 'aha' }), 350); C.sync(P({ Binh: 'aha' }), 200); C.sync(P({ Binh: 'aha', An: 'aha' }), 450);
  ok(A.holder === 'An' && B.holder === 'An' && C.holder === 'An', `giành cùng lúc: cả 3 máy chọn An (Bình ${A.holder}, An ${B.holder}, Cúc ${C.holder})`);
  const D = createTurn('Dung'); D.sync(P({ Cuc: 'aha' }), 0); ok(D.sync(P({ Cuc: 'aha', An: 'aha' }), 8000) === 'Cuc', 'người đang giữ thắng người giành sau 8 s');
  ok(D.sync(P({ Cuc: 'aha:off', An: 'aha:off' }), 9000) === null, 'người thua gửi aha:off → không nhận nhầm lượt');
  const E = createTurn('Em'); E.take(0); E.sync(P({ Binh: 'aha' }), 10); ok(E.sync(null, 20) === 'Em', 'mất relay: chỉ còn lượt của mình (client thuần)');
  ok(E.drop('Em', 30) === null, 'trả Aha sớm → rảnh');
}

// ---- 2. Chunk + không mạng ----
const AHA = path.join(ROOT, 'src/aha');
const srcAll = readdirSync(AHA).filter((f) => f.endsWith('.js')).map((f) => readFileSync(path.join(AHA, f), 'utf8')).join('\n');
ok(!/\b(fetch|WebSocket|convex|session\.client|relay)\b|\.send\(/i.test(srcAll.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')), 'src/aha/: 0 Convex / fetch / relay.send (chỉ act aha qua tin pos sẵn có, net.sendPos)');
ok(/\|aha\|aha:off[|)]/.test(readFileSync(path.join(ROOT, 'src/main.js'), 'utf8')) && 'aha:off'.match(/^[a-z:]{1,12}$/), 'ACT_OK có aha / aha:off, khớp ACT_RE relay [a-z:]{1,12}');
const r = await build({
  absWorkingDir: ROOT, entryPoints: ['src/main.js'], bundle: true, splitting: true, format: 'esm', target: 'es2022', minify: true,
  external: ['three', 'three/addons/*'], outdir: path.join(ROOT, '.aha-chunks-out'), write: false, metafile: true, entryNames: 'app-[hash]', chunkNames: '[name]-[hash]', legalComments: 'none',
  plugins: [{ name: 'cfg', setup(b) { b.onLoad({ filter: /[\\/]src[\\/]config\.js$/ }, () => ({ contents: 'export const CONVEX_URL="x";export const RELAY_URL="";export const PET_URL="";', loader: 'js' })); } }],
});
const OUT = path.join(ROOT, '.aha-chunks-out'), rel = (f) => path.relative(OUT, path.resolve(ROOT, f)).split(path.sep).join('/');
const bytes = Object.fromEntries(r.outputFiles.map((f) => [path.relative(OUT, f.path).split(path.sep).join('/'), f.contents]));
const outs = Object.fromEntries(Object.entries(r.metafile.outputs).map(([k, v]) => [rel(k), v]));
const gz = (f) => gzipSync(bytes[f], { level: 9 }).length, kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const closure = (f, set = new Set()) => { if (set.has(f)) return set; set.add(f); for (const im of outs[f].imports) if (im.kind === 'import-statement' && !im.external) closure(rel(im.path), set); return set; };
const entry = Object.keys(outs).find((f) => outs[f].entryPoint === 'src/main.js'), initial = closure(entry);
const ahaOut = Object.keys(outs).find((f) => outs[f].entryPoint === 'src/aha/index.js');
ok(!!ahaOut, 'src/aha/index.js là chunk riêng (import() lười)');
if (ahaOut) {
  ok(![...initial].some((f) => Object.keys(outs[f].inputs).some((i) => i.startsWith('src/aha/'))), 'gói tải ngay không chứa src/aha/');
  const set = [...closure(ahaOut)].filter((f) => !initial.has(f) && f.endsWith('.js')), size = set.reduce((a, f) => a + gz(f), 0);
  ok(size <= 12 * 1024, `chunk Aha (nạp sau 10 s) ${kb(size)} gzip = ${size} B (mục tiêu ≤ 12 KB, trần 15 KB)`);
  const bOut = Object.keys(outs).find((f) => outs[f].entryPoint === 'src/aha/brain.js');
  ok(!!bOut && !set.includes(bOut) && ![...initial].includes(bOut), 'brain.js là chunk con nạp lười (mở hộp chat / sắp chào), không nằm trong chunk Aha');
  if (bOut) { const bs = [...closure(bOut)].filter((f) => !initial.has(f) && !set.includes(f)).reduce((a, f) => a + gz(f), 0); ok(bs <= 7 * 1024, `chunk con brain ${kb(bs)} gzip (trần 7 KB); tổng khi đã chat ${kb(size + bs)}`); }
  if (verbose) for (const f of set) console.log(`    ${f} ${kb(gz(f))}: ${Object.entries(outs[f].inputs).map(([k, v]) => `${k} ${(v.bytesInOutput / 1024).toFixed(1)}`).join(', ')}`);
  console.log(`  JS tải ngay: ${kb([...initial].filter((f) => f.endsWith('.js')).reduce((a, f) => a + gz(f), 0))} gzip`);
}
process.exit(bad ? 1 : 0);
