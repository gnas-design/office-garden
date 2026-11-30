// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm hình cây Nông Trại 3 trạng thái (src/farm/cropviz.js, không cần trình duyệt
// 1) mọi loại trong CROPS có họ hình + hình trái, chín có trái đúng màu crop.col; 2) mầm / đang lớn / chín / héo / sâu / thối / chết đều có hình,
// đang lớn chưa có trái, từ 50 % có hoa / nụ (máy yếu thì không), thối trái nâu #6b4a2a; 3) số khối mỗi luống ≤ sức chứa lưới (cropmesh.js CAP);
// 4) 29 loại chín ra 29 hình khác nhau, cây cao (tall) cao hơn; 5) cỡ gzip phần mã mới (≤ 8 KB).
// Chạy: node scripts/check-farm-cropviz.mjs
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { CROPS } from '../src/farm/rules.js';
import { FAM, FRUIT, partsOf, visOf, tintOf, K, SAG } from '../src/farm/cropviz.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0; const ok = (c, msg) => { if (!c) bad++; if (!c || process.env.V) console.log(`${c ? '✓' : '✗'} ${msg}`); return c; };
const ids = Object.keys(CROPS), FAMS = new Set(['leafy', 'head', 'root', 'bush', 'vine', 'stalk', 'tree', 'special']);
const cap = (low) => JSON.parse(readFileSync(path.join(ROOT, 'src/farm/cropmesh.js'), 'utf8').match(/const CAP = low \? (\[[\d, ]+\]) : (\[[\d, ]+\])/).slice(1)[low ? 0 : 1]);
const ST = { seed: { st: 'seed', pct: 0.05 }, sprout: { st: 'sprout', pct: 0.2 }, grow0: { st: 'grow', pct: 0.45 }, grow1: { st: 'grow', pct: 0.8 }, ripe: { st: 'ripe' }, wilt: { st: 'wilt' }, mush: { st: 'mush' }, dead: { st: 'dead' } };
const FLOWER = (id) => ['tree', 'bush', 'vine'].includes(FAM[id]) ? !['nhan', 'hong', 'hatde'].includes(id) : ['cucvang', 'thanhlong', 'dua', 'chanhday'].includes(id);
const top = (ps) => Math.max(...ps.map((t) => t.p[1] + (t.m === 1 ? Math.max(0, t.s[1] * Math.cos(t.e[2])) : Math.max(...t.s)))) * K; // que: gốc + chiều dài theo hướng nghiêng; khối khác: tâm + bán kính lớn nhất
let maxPer = [[0, 0, 0], [0, 0, 0]];

ok(ids.length === 29, `CROPS có ${ids.length} loại (thiết kế 29)`);
const sig = new Set();
for (const id of ids) {
  const c = CROPS[id];
  ok(FAMS.has(FAM[id]), `${id}: họ hình ${FAM[id]}`);
  ok(!!FRUIT[id], `${id}: hình trái ${FRUIT[id]}`);
  for (const low of [false, true]) {
    const P = {};
    for (const [n, s] of Object.entries(ST)) {
      const ps = partsOf(id, visOf(s), low); P[n] = ps;
      ok(ps.length > 0 && ps.every((t) => [0, 1, 2].includes(t.m) && t.p.every(Number.isFinite) && t.s.every((v) => v > 0) && /^#[0-9a-f]{6}$/i.test(t.c)), `${id}${low ? ' (máy yếu)' : ''} ${n}: ${ps.length} khối hợp lệ`);
      for (let m = 0; m < 3; m++) maxPer[low ? 1 : 0][m] = Math.max(maxPer[low ? 1 : 0][m], ps.filter((t) => t.m === m).length);
    }
    const fr = (ps) => ps.filter((t) => t.r === 'f');
    ok(fr(P.ripe).some((t) => t.c === c.col), `${id}${low ? ' (máy yếu)' : ''}: chín có trái màu ${c.col}`);
    ok(!fr(P.grow0).length && !fr(P.grow1).length && !fr(P.sprout).length, `${id}${low ? ' (máy yếu)' : ''}: mầm / đang lớn chưa có trái`);
    ok(!P.grow0.some((t) => t.r === 'h'), `${id}: dưới 50 % chưa có hoa`);
    ok(P.grow1.some((t) => t.r === 'h') === (FLOWER(id) && !low), `${id}${low ? ' (máy yếu)' : ''}: từ 50 % ${FLOWER(id) && !low ? 'có' : 'không'} hoa / nụ`);
    // độ tươi (do-tuoi): dập trái thâm + xẹp + đốm nâu; hư = trái rụng dưới đất (gd), màu xám nâu; héo / dập / hư khác nhau và khác tươi
    const spots = (ps) => ps.filter((t) => t.r === 'k' && t.c === '#5e3a1c').length, gd = (ps) => ps.filter((t) => t.gd).length;
    ok(fr(P.mush).length > 0 && fr(P.mush).every((t) => tintOf('mush', t.r, t.c) !== t.c && tintOf('mush', t.r, t.c) !== tintOf('wilt', t.r, t.c)), `${id}${low ? ' (máy yếu)' : ''}: dập trái thâm (khác héo)`);
    ok(spots(P.mush) >= (low ? 2 : 4) && spots(P.mush) <= 9 && !spots(P.wilt) && !spots(P.ripe), `${id}${low ? ' (máy yếu)' : ''}: dập có ${spots(P.mush)} đốm nâu, tươi / héo không có`);
    ok(fr(P.mush).every((t, j) => t.s[1] < fr(P.wilt)[j].s[1] + 1e-9), `${id}${low ? ' (máy yếu)' : ''}: dập trái xẹp`);
    ok(gd(P.dead) === (low ? 2 : 3) && !gd(P.mush), `${id}${low ? ' (máy yếu)' : ''}: hư có ${gd(P.dead)} trái thối rụng dưới đất`);
    ok(P.dead.filter((t) => t.r === 'l' || t.r === 'f').every((t) => tintOf('dead', t.r, t.c) !== tintOf('mush', t.r, t.c)), `${id}: hư xám nâu (khác dập)`);
    ok(P.wilt.filter((t) => t.r === 'l').every((t) => tintOf('wilt', t.r, t.c) !== t.c), `${id}: héo lá đổi màu`);
    ok(top(P.sprout) < 0.4 && top(P.seed) <= top(P.sprout), `${id}: mầm thấp (${top(P.sprout).toFixed(2)} m)`);
    if (!low) {
      ok(top(P.ripe) >= top(P.grow0) - 1e-9, `${id}: chín ≥ đang lớn (${top(P.grow0).toFixed(2)} → ${top(P.ripe).toFixed(2)} m)`);
      ok(top(P.ripe) <= (c.tall ? 2 : 1.25), `${id}: chín cao ${top(P.ripe).toFixed(2)} m (trần ${c.tall ? 2 : 1.25})`);
      sig.add(P.ripe.map((t) => `${t.m}${t.c}${t.s.map((v) => v.toFixed(1))}${t.p.map((v) => v.toFixed(0))}`).join(';'));
    }
  }
  ok(partsOf(id, visOf(ST.ripe), true).length < partsOf(id, visOf(ST.ripe), false).length || partsOf(id, visOf(ST.ripe), false).length <= 4, `${id}: máy yếu ít khối hơn`);
}
ok(tintOf('dry', 'l', '#7cc65a') !== '#7cc65a' && tintOf('dry', 's', '#5a8a2a') !== '#5a8a2a' && tintOf('dry', 'f', '#e8604a') === '#e8604a', 'đất khô: lá / thân nhạt, trái giữ màu (kho-am)');
ok(tintOf('spot', 'l', '#7cc65a') !== '#7cc65a' && tintOf('spot', 'f', '#e8604a') === '#e8604a', 'có sâu: lá lốm đốm (kho-am)');
ok(SAG.length === 4 && SAG.every(([a, h], i) => !i || (a > SAG[i - 1][0] && h < SAG[i - 1][1])) && SAG[3][1] < 0.5, `dáng theo độ tươi: nghiêng / lùn tăng dần tươi → héo → dập → hư (hư cao ${SAG[3][1]})`);
ok(sig.size === 29, `29 loại chín ra ${sig.size} hình khác nhau`);
for (const low of [false, true]) ok(maxPer[low ? 1 : 0].every((v, i) => v <= cap(low)[i]), `${low ? 'máy yếu' : 'thường'}: khối / luống tối đa [lá, thân, trái] = [${maxPer[low ? 1 : 0]}] ≤ CAP [${cap(low)}]`);
const vis = ids.flatMap((id) => [visOf(ST.ripe), visOf(ST.grow1)].map((v) => partsOf(id, v).length)), avg = vis.reduce((a, v) => a + v, 0) / vis.length;
ok(avg * 192 < 6000, `12 ruộng × 16 luống kín cây: ~${Math.round(avg * 192)} khối (trung bình ${avg.toFixed(1)} / luống)`);
ok(partsOf('khongco', visOf(ST.ripe)).length === 1, 'loại lạ (dữ liệu mới hơn app): bụi tròn');

const r = await build({ absWorkingDir: ROOT, stdin: { contents: "export * from './src/farm/cropviz.js'; export * from './src/farm/cropmesh.js';", resolveDir: ROOT, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['three', './rules.js'], logLevel: 'silent',
  plugins: [{ name: 'ext', setup(b) { b.onResolve({ filter: /rules\.js$/ }, (a) => ({ path: a.path, external: true })); } }] });
const code = r.outputFiles[0].contents, gz = gzipSync(code, { level: 9 }).length;
ok(gz <= 8 * 1024, `mã hình cây mới: ${(code.length / 1024).toFixed(1)} KB thô / ${(gz / 1024).toFixed(1)} KB gzip (trần +8 KB)`);
console.log(bad ? `✗ ${bad} lỗi` : `✓ check-farm-cropviz: 29 loại × ${Object.keys(ST).length} trạng thái × 2 mức máy đều đạt (khối tối đa thường [${maxPer[0]}], máy yếu [${maxPer[1]}]; trung bình ${avg.toFixed(1)} khối / luống; ${(gz / 1024).toFixed(1)} KB gzip)`);
process.exit(bad ? 1 : 0);
