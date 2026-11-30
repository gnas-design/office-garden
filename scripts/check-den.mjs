// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm ☁️ Đảo Đền An Lành, brief dev: node scripts/check-den.mjs [-v] (không ghi file, không cần Convex / mạng)
// 0) convex/den.js (bảng Quẻ cả nhà, 6 điều kiện vận hành 11.8) chạy bằng ctx giả: công tắc DEN_BOARD ở dòng đầu (0 đọc khi tắt, kể cả token sai),
//    den:draw số nguyên 1–100, cùng ngày không ghi, không trả email; den:today đọc by_game_email eq('game','que') + take(200), lệch ngày ≤ 1, không trả email.
// 1 Quẻ Quan Âm (src/den/que.js): đủ 100 quẻ, số 1–100 duy nhất, đủ trường (tích Hán + Việt, 4 câu thơ Hán 7 chữ + 4 câu phiên âm, nghĩa, 6 việc)
// bậc Thượng 31 / Trung 49 / Hạ 20; khớp file nếu có; quẻ là hàm thuần của (email | id, ngày VN)
// gọi lại ra đúng quẻ, không trùng quẻ hôm trước, phân bố gần đều; thẻ lá xăm (src/den/card.js) render được cả 100 quẻ
// hoá giải quẻ Hạ lưu / đọc đúng; lắc xăm (src/den/lac.js) 6 lần bấm ra que, giữ phím không tính, không tự lắc, gieo lại bỏ nhịp lắc.
// 2 Hình học đi lại (src/den/height.js): khu to ra (khu 75 × 73 m, đảo chính 44 × 42, 4 đảo am Ø 14 m), độ cao đảo / cầu / thang, mép đảo là vật cản
//    các mặt đi không chồng nhau, cầu không xuyên đảo khác, chân thang giữ nguyên, đường A* lên đảo đi làn lên và xuống đi làn xuống, thang chở đúng chiều,
// bấm chuột trúng mặt đảo. Toạ độ đồ (src/den/spots.js, / 17): cây mai ngoài quạt đông nam vòng sáng, góc trà 4 am trên mặt đi.
// 4 Ngân sách cảnh (scripts/count-den-tris.mjs, three THẬT r160 trong node_modules, đúng bản CDN prod; thiếu hoặc khác bản thì bỏ qua): khu tĩnh ≤ 64.500 tam giác (vận hành nâng một lần 05/11 cho bàn lô tô, lần cuối; trước 64.000), ≤ 21 lệnh vẽ (đợt 2, đo trình duyệt r160).: đếm node bằng r160 ≈ trình duyệt (63.922 so với 63.919); ngưỡng cũ 62.000 / 61.000 là số đếm bằng three r180 (thấp hơn r160 ≈ 2.220 tam giác do hình học đổi giữa hai bản) nên bỏ, mọi số đo dùng r160.
// CÁCH ĐO TRẦN: trần trình duyệt (khu tĩnh 64.000 / 21; tổng khu tự sinh khi đứng trong khu, không tính người chơi thật, 90.000 / 32) đo bằng renderer.info.render (triangles / calls, lượt vẽ chính một khung, KHÔNG gồm lượt bóng đổ). Đếm lệnh WebGL thô (hook drawElements, như QA) gồm cả lượt bóng nên cao hơn ≈ 6–13 % (vd. buổi bát xướng 100.252 / 34 so với 88.635 / 32): không so trực tiếp với trần. File này chỉ kiểm bản đếm node (≤ 62.000 / 21).
// 3) Chunk: src/den/index.js ≤ 60 KB gzip, Thầy xem ≤ 80 KB gzip (chunk riêng), src/den/que.js ≤ 110 KB thô và ≤ 35 KB gzip, gate.js ≤ 4 KB gzip, gói tải ngay tăng ≤ 12 KB gzip so với khi không có đền
//    (ước, không tính chung); không có onUpdate('den:…') / relay / D1 / fetch trong src/den/.
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { register } from 'node:module';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
register('data:text/javascript,' + encodeURIComponent(`
const STUB = "export class Vector3{constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z}clone(){return new Vector3(this.x,this.y,this.z)}multiplyScalar(k){this.x*=k;this.y*=k;this.z*=k;return this}add(v){this.x+=v.x;this.y+=v.y;this.z+=v.z;return this}}export class Box3{};";
export async function resolve(s, c, next) { if (s === 'three') return { url: 'data:text/javascript,' + encodeURIComponent(STUB), shortCircuit: true };
  try { return await next(s, c); } catch (e) { if (/^\\.{1,2}\\//.test(s) && !/\\.[a-z]+$/.test(s)) return next(s + '.js', c); throw e; } }
export async function load(u, c, next) { if (u.endsWith('.json')) return next(u, { ...c, importAttributes: { type: 'json' } }); return next(u, c); }`));
const verbose = process.argv.includes('-v');
let bad = 0;
const ok = (cond, msg) => { if (!cond) bad++; if (!cond || verbose) console.log(`${cond ? '✓' : '✗'} ${msg}`); };

// ---------- 1) Quẻ ----------
const Q = await import(path.join(ROOT, 'src/den/que.js'));
const { QUE, BAC, BAC_ORDER, VIEC, queNo, queOf, fnv1a } = Q;
const N = QUE.length;
ok(N === 100, `100 quẻ (có ${N})`);
ok(new Set(QUE.map((q) => q.no)).size === N && QUE.every((q, i) => q.no === i + 1), 'số quẻ 1–100 duy nhất, đúng thứ tự');
const F = ['han', 'ten', 'nghia', ...VIEC.map(([f]) => f)];
ok(VIEC.map(([f]) => f).join() === 'gd,cd,hh,td,dx,sk', '6 ô việc: gia đạo / công danh / học hành / tình duyên / đi xa / sức khoẻ');
const badF = QUE.filter((q) => !(F.every((f) => typeof q[f] === 'string' && q[f].trim().length > 1) && BAC[q.bac] && q.th.length === 4 && q.th.every((t) => /^[㐀-鿿豈-﫿]{7}$/u.test(t)) && q.hv.length === 4 && q.hv.every((t) => t.split(' ').length === 7)));
ok(badF.length === 0, `mỗi quẻ đủ trường (tích Hán + Việt, 4 câu thơ Hán 7 chữ, 4 câu phiên âm 7 tiếng, nghĩa, 6 việc, bậc)${badF.length ? ': lỗi quẻ ' + badF.map((q) => q.no).join(', ') : ''}`);
const nb = (b) => QUE.filter((q) => q.bac === b).length;
ok(nb('th') === 31 && nb('tr') === 49 && nb('ha') === 20 && nb('tt') === 0 && nb('hh') === 0, `bậc Thượng 31 / Trung 49 / Hạ 20 (có ${nb('th')} / ${nb('tr')} / ${nb('ha')}, Thượng Thượng ${nb('tt')}, Hạ Hạ ${nb('hh')})`);
ok(BAC_ORDER.join() === 'th,tr,ha', `bảng Quẻ cả nhà đếm 3 ô theo bậc có trong dữ liệu (${BAC_ORDER.join(' / ')})`);
ok(BAC.ha.xau && BAC.hh.xau && !BAC.th.xau && !BAC.tr.xau, 'Hạ / Hạ Hạ là quẻ xấu (viền xám xanh)');
{ const J = path.join(ROOT, '..', '..', '..', ''), J2 = path.join(ROOT, '');
  const src = [J2, J].find((f) => { try { readFileSync(f); return true; } catch { return false; } });
  if (src) { const A = JSON.parse(readFileSync(src, 'utf8')), BK = { 'Thượng Thượng': 'tt', 'Thượng': 'th', 'Trung': 'tr', 'Hạ': 'ha', 'Hạ Hạ': 'hh' }, K = { gd: 'giadao', cd: 'congdanh', hh: 'hochanh', td: 'tinhduyen', dx: 'dixa', sk: 'suckhoe' };
    const diff = A.filter((a, i) => { const q = QUE[i]; return !q || a.no !== q.no || BK[a.bac.replace(/\s*\(.*$/, '').trim()] !== q.bac || a.tich !== `${q.han} · ${q.ten}` || a.tho_han.join('|') !== q.th.join('|') || a.tho_hv.join('|') !== q.hv.join('|') || a.nghia !== q.nghia || Object.entries(K).some(([f, k]) => a.giai[k] !== q[f]); });
    ok(A.length === N && diff.length === 0, `que.js khớp file thiết kế ${path.relative(ROOT, src)} (bậc đứng trước khi hai nguồn lệch)${diff.length ? ': lệch quẻ ' + diff.map((a) => a.no).join(', ') : ''}`); }
  else if (verbose) console.log('· bỏ qua so với file JSON của thiết kế (không có trong checkout này)'); }
ok(fnv1a('a') === 0xe40c292c && fnv1a('') === 0x811c9dc5, 'fnv1a 32 bit chuẩn');
const day = (k) => new Date(Date.parse('2026-11-03T00:00:00Z') + k * 86_400_000).toISOString().slice(0, 10);
const KEYS = ['admin@example.com', 'huyen@example.com', 'id:admin', 'a@b.c', 'x'];
let stable = true, noRepeat = true; const hist = new Array(N + 1).fill(0);
for (const k of KEYS) { let prev = 0; for (let d = 0; d < 400; d++) { const n = queNo(k, day(d)); if (n !== queNo(k.toUpperCase(), day(d)) || n !== queNo(` ${k} `, day(d))) stable = false; if (n === prev) noRepeat = false; prev = n; hist[n]++; if (!(Number.isInteger(n) && n >= 1 && n <= N)) stable = false; } }
ok(stable, 'quẻ là hàm thuần: cùng (email thường hoá, ngày) luôn ra cùng số 1–100');
ok(noRepeat, 'không ra cùng quẻ hai ngày liền (5 người × 400 ngày)');
ok(Math.min(...hist.slice(1)) >= 5 && Math.max(...hist.slice(1)) <= 45, `phân bố gần đều (min ${Math.min(...hist.slice(1))}, max ${Math.max(...hist.slice(1))} / 2000, trung bình 20)`);
{ const k = 'admin@example.com', d = day(0), h = fnv1a(`${k}|${d}|den1`) % 100, y = queNo(k, day(-1)), want = (h + 1 === y ? (h + 37) % 100 : h) + 1;
  ok(queNo(k, d) === want, `công thức bốc: fnv1a(email|ngày|den1) % 100 + 1, trùng hôm qua thì (h + 37) % 100 (admin@ ${d}: quẻ ${queNo(k, d)})`); }
ok(queOf(1).ten === 'Chung Ly thành đạo' && queOf(100)?.no === 100 && queOf(101) === null && queOf(0) === null && queOf('8') === null, 'tra số quẻ đúng (1 Chung Ly thành đạo, 100 có, 0 / 101 / "8" không)');
// thẻ quẻ lá xăm: render thử cả 100 quẻ (thay openCard, cùng hàm cardHtml), không ném lỗi, đủ phần; quẻ Hạ của mình có ô hoá giải + nút "Vái 3 lần"
{ const { cardHtml, cardClass, cardStyle, esc, hanNum, themeOf } = await import(path.join(ROOT, 'src/den/card.js')); let errs = [];
  for (let no = 1; no <= N; no++) { const q = queOf(no), xau = !!BAC[q.bac].xau, T = themeOf(q.bac); try {
    for (const o of [{}, { again: true }, { readOnly: true, who: 'A <b>&"' }, { giai: 0 }, { giai: 2 }, { giai: 3 }]) { const h = cardHtml(q, Q, o), own = xau && o.giai != null, solved = own && o.giai >= 3;
      if (!h.includes(`Quẻ ${no} / 100`) || !h.includes(`第${hanNum(no)}籤`) || !q.th.every((l) => h.includes(esc(l))) || !q.hv.every((l) => h.includes(esc(l))) || !h.includes(esc(q.nghia)) || !VIEC.every(([f]) => h.includes(esc(q[f]))) || !h.includes(`<b lang="zh-Hant">${T.z}</b>`)
        || own !== h.includes('class="giai"') || (own && !solved) !== h.includes('🙏 Vái 3 lần') || solved !== h.includes('已解') || (xau && !own) !== h.includes('Chỉ để vui, tham khảo')
        || (own && (h.match(/<i class="f">/g) || []).length !== Math.min(3, o.giai)) || xau !== cardClass(q, Q).includes('xau') || solved !== cardClass(q, Q, o).includes('solved') || !cardStyle(q).includes(T.band) || /<b>&/.test(h) || h.includes('undefined')) errs.push(no); } } catch (e) { errs.push(`${no} (${e.message})`); } }
  ok(errs.length === 0, `thẻ lá xăm render được cả 100 quẻ (gieo, gieo lại, xem của người khác, hoá giải 0 / 2 / 3 tiếng; thơ Hán dọc, 第…籤, dấu 上中下, chữ qua esc)${errs.length ? ': lỗi ' + [...new Set(errs)].join(', ') : ''}`);
  ok([1, 7, 10, 11, 20, 21, 99, 100].map(hanNum).join(',') === '一,七,十,十一,二十,二十一,九十九,一百', 'số chữ Hán: 1 一, 10 十, 11 十一, 20 二十, 99 九十九, 100 一百');
  ok(themeOf('th').z === '上' && themeOf('tt').z === '上' && themeOf('tr').z === '中' && themeOf('ha').band === '#312e81' && themeOf('hh').z === '下', 'màu / dấu theo bậc: Thượng đỏ 上, Trung 中, Hạ chàm 下');
  const csrc = readFileSync(path.join(ROOT, 'src/den/card.js'), 'utf8'), line = csrc.split('\n').find((l) => l.includes('const b = Q.BAC[qq.bac]')) || '';
  ok(line && line.indexOf('const b = Q.BAC[qq.bac]') < (line.indexOf('//') < 0 ? Infinity : line.indexOf('//')), 'card.js: `const b = Q.BAC[qq.bac]` là code thật (không nằm sau //)'); }
// hoá giải vui: localStorage 'den-giai' { key|ngày|số quẻ: 0..3 }, tối đa 3, đọc lại đúng, xoá mục cũ > 30 ngày, tab ẩn danh (localStorage ném lỗi) vẫn đếm trong phiên
{ const store = {}; globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const C = await import(path.join(ROOT, 'src/den/card.js') + '?giai'), K = 'qa@x.vn', D = '2026-11-03';
  store['den-giai'] = JSON.stringify({ [`${K}|2026-09-01|5`]: 3, [`${K}|2026-10-20|9`]: 2 });
  const seq = [C.addGiai(K, D, 7), C.addGiai(K, D, 7), C.addGiai(K, D, 7), C.addGiai(K, D, 7)], g = JSON.parse(store['den-giai']);
  ok(seq.join() === '1,2,3,3' && C.giaiOf(K, D, 7) === 3 && g[`${K}|${D}|7`] === 3, 'vái đếm 1 → 2 → 3, lần thứ 4 không quá 3, đọc lại = 3 (tải lại trang vẫn nhớ)');
  ok(C.giaiOf(K, D, 8) === 0 && C.giaiOf(K, '2026-11-04', 7) === 0 && C.giaiOf('khac@x.vn', D, 7) === 0, 'hoá giải theo đúng người + ngày + số quẻ (quẻ khác / ngày khác / người khác = 0)');
  ok(!(`${K}|2026-09-01|5` in g) && g[`${K}|2026-10-20|9`] === 2, 'xoá mục cũ hơn 30 ngày, giữ mục trong 30 ngày');
  store['den-giai'] = '{hỏng'; ok(C.giaiOf(K, D, 1) === 0 && C.addGiai(K, D, 1) === 1, 'localStorage hỏng JSON: không lỗi, đếm lại từ 0');
  globalThis.localStorage = { getItem: () => { throw new Error('private'); }, setItem: () => { throw new Error('private'); } };
  ok(C.addGiai(K, D, 2) === 1 && C.addGiai(K, D, 2) === 2 && C.giaiOf(K, D, 2) === 2, 'tab ẩn danh (localStorage ném lỗi): vẫn đếm trong phiên');
  delete globalThis.localStorage; }
// lắc xăm (storyboard 17): máy trạng thái 4 nhịp; mỗi lần BẤM = 1 nhịp, 6 nhịp ra que, giữ phím (repeat) không tính, không tự lắc, đứng yên 3 s nhắc; gieo lại bỏ nhịp lắc
{ const { LAC_T, lacNew, lacPress, lacTick } = await import(path.join(ROOT, 'src/den/lac.js'));
  const run = (S, t0, t1, ev = []) => { for (let t = t0; t <= t1 + 1e-9; t += 1 / 60) ev.push(...lacTick(S, t)); return ev; };
  let S = lacNew(0), ev = run(S, 0, 0.35);
  ok(S.ph === 'shake' && ev.includes('shake'), 'nhịp 1: ống hiện lên 0,3 s rồi vào nhịp lắc');
  for (let i = 0; i < 5; i++) lacPress(S, 0.5 + i * 0.2);
  ev = run(S, 1.4, 2.4);
  ok(S.ph === 'shake' && S.beats === 5 && !ev.includes('out'), '5 lần Space: chưa ra que');
  ok(lacPress(S, 2.5, true) === null && lacPress(S, 2.55, true) === null && S.beats === 5, 'giữ phím (e.repeat) không tính nhịp');
  ok(lacPress(S, 2.6) === 'beat' && S.beats === 6 && S.ph === 'tail', 'lần Space thứ 6: đủ 6 hạt sen');
  ev = run(S, 2.6, 2.6 + LAC_T.TAIL + 0.05);
  ok(S.ph === 'out' && ev.includes('out'), 'sau nhịp 6: que vọt ra (nhịp 3)');
  ev = run(S, 2.9, 2.9 + LAC_T.OUT + 0.05);
  ok(S.ph === 'open' && ev.includes('open'), 'que vọt ra 0,6 s rồi mở lá xăm (nhịp 4)');
  ok(lacPress(S, 4) === null && S.beats === 6, 'sau khi ra que: bấm thêm không tính');
  S = lacNew(0); ev = run(S, 0, 10);
  ok(S.ph === 'shake' && S.beats === 0 && !ev.includes('out') && ev.filter((e) => e === 'nudge').length === 1, 'không bấm gì 10 s: không tự lắc, chỉ nhắc một lần');
  S = lacNew(0); ev = run(S, 0, 3.2);
  const n1 = ev.includes('nudge'); ev = run(S, 3.2, 3.4);
  ok(!n1 && ev.includes('nudge') && S.nudge, 'đứng yên 3 s (từ lúc vào nhịp lắc) thì nhắc "Bấm Space để lắc"');
  lacPress(S, 3.5);
  ok(!S.nudge && S.beats === 1, 'bấm lại thì tắt nhắc, tính 1 nhịp');
  ev = run(S, 3.5, 6.4);
  ok(!ev.includes('nudge'), 'nhắc tính lại 3 s từ nhịp gần nhất');
  ev = run(S, 6.4, 6.6);
  ok(ev.includes('nudge'), '… rồi nhắc lại sau 3 s');
  S = lacNew(0);
  ok(lacPress(S, 0.1) === 'beat' && S.ph === 'shake' && S.beats === 1, 'bấm (chuột vào ống / Space) khi ống còn đang hiện lên: vẫn tính 1 nhịp');
  S = lacNew(0, true);
  ok(lacPress(S, 0.1) === null, 'gieo lại trong ngày: bấm không tính');
  ev = run(S, 0, 0.35);
  ok(S.ph === 'out' && ev.includes('out') && !ev.includes('shake') && S.beats === 0, 'gieo lại trong ngày: bỏ nhịp lắc, que vọt ra ngay sau 0,3 s');
  const lsrc = readFileSync(path.join(ROOT, 'src/den/lac.js'), 'utf8');
  ok(/press\(e\.repeat\)/.test(lsrc) && /\.lx-stage'\)\.addEventListener\('pointerdown'/.test(lsrc) && !/setInterval/.test(lsrc), 'lac.js: phím Space chuyển e.repeat vào lacPress; bấm chuột vào ống = 1 nhịp; không hẹn giờ tự lắc');
  const den = readFileSync(path.join(ROOT, 'src/den/index.js'), 'utf8'), main = readFileSync(path.join(ROOT, 'src/main.js'), 'utf8'), world = readFileSync(path.join(ROOT, 'src/world.js'), 'utf8');
  ok(/pose: 'quy'/.test(den) && /case 'quy':/.test(world) && /kneel: \(seat\) =>[^\n]*sitOn\(me, seat\); sendPosition\(true\)/.test(main) && !/ACT_OK[^\n]*quy/.test(main), "quỳ lắc: chỗ ngồi pose 'quy' + cờ ngồi sẵn có (1 tin lúc quỳ, 1 lúc đứng), ACT_OK / relay không đổi");
  ok(/if \(!again\) kneeling = /.test(den), 'gieo lại trong ngày: không quỳ (không gửi thêm tin vị trí)'); }
{ const den = readFileSync(path.join(ROOT, 'src/den/index.js'), 'utf8'), m = den.match(/const AM = (\{.*\});/);
  const AMo = m && Function(`return ${m[1]}`)(); const pairs = AMo && Object.values(AMo).map((a) => [a.t, a.f]);
  ok(pairs && JSON.stringify(pairs) === JSON.stringify([['🌌 Am Bình An · Thầy xem', 'gd'], ['📚 Am Học Hành', 'hh'], ['💼 Am Công Việc', 'cd'], ['💗 Am Tình Duyên', 'td']]) && QUE.every((q) => pairs.every(([, f]) => q[f])), '4 am đọc đúng ô: Bình An → gia đạo, Học Hành → học hành, Công Việc → công danh, Tình Duyên → tình duyên (đủ cả 100 quẻ)'); }

// Chuông: không chuông nào tự kêu; chuông đồng đã GỠ hẳn ("chuông đâu có tác dụng gì"), hoá giải quẻ Hạ bằng nút "Vái 3 lần" trong thẻ
{ const den = readFileSync(path.join(ROOT, 'src/den/index.js'), 'utf8'), snd = readFileSync(path.join(ROOT, 'src/den/sound.js'), 'utf8'), sp = readFileSync(path.join(ROOT, 'src/den/spots.js'), 'utf8'), card = readFileSync(path.join(ROOT, 'src/den/card.js'), 'utf8'), lui = readFileSync(path.join(ROOT, 'src/den/lich/ui.js'), 'utf8');
  ok(!/chime/.test(snd) && !/sound\.play\('chime'\)/.test(den), 'không còn chuông gió tự kêu (am / nền đảo)');
  ok(!/BELL|nearBell|ringBell|goBell|bellTag|den-bellbub|Space: gõ chuông|Chuông đồng/.test(den + sp + card + lui), 'không còn chuông đồng (mesh, vùng bấm, Space, gợi ý, bong bóng)');
  ok(/const vai = async \(\) =>/.test(den) && /ok\.classList\.contains\('vai'\) \? vai : closeOverlay/.test(den) && /vai: \(\) => vai\(\)/.test(den) && /ctx\.vai\(\)/.test(lui) && /GIAI_MAX; i\+\+/.test(den) && /addGia/.test(den) && !/ra chuông/i.test(card), 'hoá giải quẻ Hạ: nút "Vái 3 lần" (thẻ + thẻ Hôm nay) vái 3 lần cách 0,9 s, mỗi lần addGiai, không cần đi tới chuông'); }

// ---------- 0) convex/den.js ----------
{
  const { drawHandler, todayHandler } = await import(path.join(ROOT, 'convex/den.js'));
  const { vnDay } = await import(path.join(ROOT, 'convex/lib/gymcore.js'));
  const mkCtx = () => {
    const T = { sessions: [{ _id: 's1', token: 'tk', email: 'qa-den@example.com', name: 'QA Đền', expiresAt: Date.now() + 864e5 }], scores: [{ _id: 'g1', game: 'gym', email: 'qa-den@example.com', name: 'QA Đền', score: 3, updatedAt: 1 }], settings: [], settingsText: [] };
    const st = { reads: 0, writes: 0, idx: [], take: null }; let n = 0;
    const db = {
      query: (t) => ({ withIndex: (name, f) => { const eqs = []; const q = { eq: (k, v) => { eqs.push([k, v]); return q; } }; f(q); st.idx.push([t, name, eqs.map((e) => e[0]).join(',')]);
        const rows = () => { st.reads++; return T[t].filter((r) => eqs.every(([k, v]) => r[k] === v)); };
        return { unique: async () => rows()[0] ?? null, take: async (k) => { st.take = k; return rows().slice(0, k); } }; } }),
      insert: async (t, doc) => { st.writes++; const _id = `${t}${++n}`; T[t].push({ _id, ...doc }); return _id; },
      patch: async (id, doc) => { st.writes++; for (const k of Object.keys(T)) { const r = T[k].find((x) => x._id === id); if (r) Object.assign(r, doc); } },
    };
    return { ctx: { db }, st, T };
  };
  const throws = async (f) => { try { await f(); return false; } catch { return true; } };
  const today = vnDay(Date.now());
  { const { ctx, st } = mkCtx(); const r1 = await drawHandler(ctx, { token: 'tk', no: 8 }), w1 = st.writes, r2 = await drawHandler(ctx, { token: 'tk', no: 8 });
    ok(r1.ok && !r1.same && w1 === 1 && r2.same && st.writes === 1, 'den:draw gieo 2 lần cùng ngày: chỉ 1 ghi (lần 2 trả same, không patch)');
    ok(!JSON.stringify([r1, r2]).includes('@'), 'den:draw không trả email');
    const list = await todayHandler(ctx, { token: 'tk', day: today });
    ok(Array.isArray(list) && list.length === 1 && list[0].no === 8 && list[0].name === 'QA Đền' && !('email' in list[0]) && !JSON.stringify(list).includes('@'), 'den:today trả [{ name, no }] hôm nay, không có email, không lẫn dòng game khác');
    ok(st.idx.filter(([t]) => t === 'scores').every(([, i]) => i === 'by_game_email') && st.idx.some(([t, i, k]) => t === 'scores' && k === 'game') && st.take === 200, "den:today đọc qua by_game_email eq('game', 'que') + take(200)");
    ok(await throws(() => todayHandler(ctx, { token: 'tk', day: today + 2 })) && await throws(() => todayHandler(ctx, { token: 'tk', day: today - 2 })) && !(await throws(() => todayHandler(ctx, { token: 'tk', day: today - 1 }))), 'den:today: ngày lệch > 1 bị từ chối, lệch 1 nhận');
    ok((await todayHandler(ctx, { token: 'tk', day: today - 1 })).length === 0, 'den:today ngày hôm qua: bảng trống (lọc theo ngày)'); }
  { const { ctx, st } = mkCtx(); let bad2 = 0; for (const no of [0, 101, 1.5, -3, NaN, '8', 100.5]) if (!(await throws(() => drawHandler(ctx, { token: 'tk', no })))) bad2++; ok(bad2 === 0 && st.writes === 0, 'den:draw: số quẻ phải là số nguyên 1–100 (0, 101, 1.5 bị từ chối)'); }
  { const { ctx, st } = mkCtx(); const r = await drawHandler(ctx, { token: 'tk', no: 100 }); const l = await todayHandler(ctx, { token: 'tk', day: today }); ok(r.ok && st.writes === 1 && l[0]?.no === 100, 'den:draw nhận quẻ 100 (DEN_MAX = 100, để thay bộ quẻ 100 chỉ cần vá client)'); }
  { const src2 = readFileSync(path.join(ROOT, 'src/den/index.js'), 'utf8'); ok(!/(\/ |<= |> |% )36\b/.test(src2), 'thẻ quẻ không cứng 36 (đếm theo bậc từ dữ liệu quẻ client, "/ QUE.length")'); }
  { const { ctx, st } = mkCtx(); ok(await throws(() => drawHandler(ctx, { token: 'sai', no: 3 })) && await throws(() => todayHandler(ctx, { token: 'sai', day: today })) && st.writes === 0, 'token sai: từ chối (requireUser)'); }
  { const { ctx, st, T } = mkCtx(); T.scores.push({ _id: 'q0', game: 'que', email: 'qa-den@example.com', name: 'QA Đền', score: 5, day: today - 1, updatedAt: 1 });
    const r = await drawHandler(ctx, { token: 'tk', no: 12 }); ok(r.ok && st.writes === 1 && T.scores.filter((x) => x.game === 'que').length === 1 && T.scores.find((x) => x._id === 'q0').score === 12 && T.scores.find((x) => x._id === 'q0').day === today, 'dòng ngày cũ: patch đè (mỗi người một dòng, không phình bảng)'); }
  { const { ctx, st } = mkCtx(); process.env.DEN_BOARD = 'off'; const a = await drawHandler(ctx, { token: 'sai', no: 99 }), b = await todayHandler(ctx, { token: 'sai', day: 0 }); delete process.env.DEN_BOARD;
    ok(a.off && a.ok === false && b.off && st.reads === 0 && st.writes === 0 && st.idx.length === 0, 'DEN_BOARD=off: cả hai hàm trả off ở dòng đầu (trước requireUser), 0 đọc 0 ghi'); }
  const src = readFileSync(path.join(ROOT, 'convex/den.js'), 'utf8');
  ok(/drawHandler\(ctx, \{ token, no \}\) \{\n\s+if \(boardOff\(\)\)/.test(src) && /todayHandler\(ctx, \{ token, day \}\) \{\n\s+if \(boardOff\(\)\)/.test(src), 'mã nguồn: kiểm DEN_BOARD là dòng đầu của cả hai hàm');
  // Đền không đổi schema; nhánh khác chỉ được THÊM (vd. cờ đảo am 04/11: scores thêm trường optional + bảng coMatches): diff so với main không có dòng bị xoá / sửa
  let schemaSame = true; try { schemaSame = !execSync('git diff -U0 main -- convex/schema.js', { cwd: ROOT }).toString().split('\n').some((l) => l.startsWith('-') && !l.startsWith('---')); } catch { schemaSame = false; }
  ok(!/defineTable/.test(src) && schemaSame, 'đền không đổi schema (convex/schema.js so với main chỉ có dòng thêm; dùng lại scores game "que")');
  const idx = readFileSync(path.join(ROOT, 'src/den/index.js'), 'utf8');
  ok(!existsSync(path.join(ROOT, 'src/den/board.js')) && !/\.\/board\.js|den:today|den:draw/.test(idx), 'bảng Quẻ cả nhà gỡ 04/11: không còn src/den/board.js, index.js không gọi den:today / den:draw (hàm Convex giữ)');
}

// ---------- 2) Hình học ----------
const { denGeo, DEN_SPEED } = await import(path.join(ROOT, 'src/den/height.js'));
const G = { x0: -54.05, x1: -22.05, z0: 0.4, z1: 40.4 }; // bố cục mẫu (team.config mẫu)
const g = denGeo(G), V = (x, z) => ({ x, z, clone() { return { ...this }; } });
ok(g.box.z0 === G.z1 + 0.3 && Math.abs(g.box.z1 - (G.z1 + 73.3)) < 1e-9 && Math.abs(g.box.x0 - (G.x1 - 75)) < 1e-9 && g.box.x1 === G.x1, 'layout.den sát nam vườn: x garden.x1 − 75 → garden.x1 (nới tây 43 m), z garden.z1 + 0,3 → + 73,3 (mục 16.1)');
{ const want = { main: [-30, 35, 22, 21], ba: [-64, 40, 7.2, 6.8], hh: [-52, 62, 7.2, 6.8], cv: [-13, 63, 7.2, 6.8], vv: [-63, 14, 7.2, 6.8] };
  ok(g.isl.every((o) => { const w = want[o.k]; return w && Math.abs(o.x - G.x1 - w[0]) < 1e-9 && Math.abs(o.z - G.z1 - w[1]) < 1e-9 && o.rx === w[2] && o.rz === w[3]; }), 'toạ độ đảo theo bảng 16.1: chính (−30, 35) 22 × 21; Bình An (−64, 40), Học Hành (−52, 62), Công Việc (−13, 63), Tình Duyên (−63, 14) 7,2 × 6,8'); }
const H = Object.fromEntries(g.isl.map((o) => [o.k, o.y]));
ok(H.main === 10.5 && H.ba === 12.2 && H.cv === 9.4 && H.hh === 8.8 && H.vv === 7.4, 'độ cao đảo 10,5 / 12,2 / 9,4 / 8,8 / 7,4');
ok(g.isl.every((o) => o.x - o.rx > g.box.x0 + 0.5 && o.x + o.rx < G.x1 && o.z - o.rz > g.box.z0 && o.z + o.rz < g.box.z1), 'đảo nằm trong khu (không lấn Gym / Vườn Pet / ra ngoài khu)');
{ const segIn = (br, o) => { for (let u = 0; u <= 1; u += 0.02) { const x = br.ax + (br.bx - br.ax) * u, z = br.az + (br.bz - br.az) * u; if (((x - o.x) / (o.rx + 1)) ** 2 + ((z - o.z) / (o.rz + 1)) ** 2 < 1) return true; } return false; };
  ok(g.bridges.every((br) => g.isl.every((o) => o === g.main || o === br.o || !segIn(br, o))), 'cầu treo không đi xuyên đảo am khác');
  const L = g.bridges.map((b) => b.len).sort((a, b) => a - b); ok([5.6, 6.2, 7.5, 11.3].every((v, i) => Math.abs(L[i] - v) < 0.3), `cầu dài 5,6 / 6,2 / 7,5 / 11,3 m (có ${L.map((v) => v.toFixed(1)).join(' / ')})`);
  ok(Math.abs((g.up.pts[0][0] + g.dn.pts[0][0]) / 2 - (G.x1 - 2.4)) < 0.01 && Math.abs((g.up.pts[0][1] + g.dn.pts[0][1]) / 2 - (G.z1 + 2)) < 0.01, 'chân thang giữ nguyên (cổng góc vườn, garden.x1 − 2,4; garden.z1 + 2)');
  const hx = (g.at(g.up, g.up.sB)[0] + g.at(g.dn, g.dn.sB)[0]) / 2 - G.x1, hz = (g.at(g.up, g.up.sB)[1] + g.at(g.dn, g.dn.sB)[1]) / 2 - G.z1;
  ok(Math.hypot(hx + 12.9, hz - 22.1) < 1.2, `đầu thang dời tới mép đông bắc đảo mới ≈ (−12,9; 22,1) (có ${hx.toFixed(1)}; ${hz.toFixed(1)})`);
  ok(g.fenceBlocks()[0][0] <= g.box.x0 - 1 && g.fenceBlocks()[0][3] === g.box.z0, 'dải rào nam vườn chạy tới hết khu mới phía tây (trừ khe cổng)'); }
ok(g.denY(g.main.x, g.main.z) === 10.5 && g.denOn(g.main.x, g.main.z).k === 'isl', 'giữa đảo chính: y 10,5');
ok(g.blocked(g.main.x + g.main.rx - 0.2, g.main.z, 0.35, false) && g.blocked(g.main.x, g.main.z + g.main.rz + 2, 0.35, false), 'mép đảo / biển mây là vật cản');
ok(!g.blocked(g.main.x + 3, g.main.z, 0.35, true), 'mặt đảo đi được (lưới A*)');
for (const br of g.bridges) { const mx = (br.ax + br.bx) / 2, mz = (br.az + br.bz) / 2, on = g.denOn(mx, mz);
  ok(on?.k === 'br' && Math.abs(on.y - ((br.ay + br.by) / 2 - 0.45)) < 0.02 && !g.blocked(mx, mz, 0.35, true) && g.blocked(mx + br.uz * 1.2, mz - br.ux * 1.2, 0.35, false), `cầu treo ${br.o.k}: giữa cầu võng 0,45 m, đi được, ra mép cầu là vật cản (dài ${br.len.toFixed(1)} m)`); }
// Pet bay (Píp) / Aha trợ lý theo độ cao chủ: baseY = y mặt đi dưới chân chủ ở các điểm lấy mẫu (chân thang, giữa thang, đảo chính, cầu treo, đảo am), 0 ngoài khu; không rớt về 0 trên đảo
{ const smp = [['bãi chân thang', g.pad.x0 + 2, g.pad.z0 + 2, 0], ['giữa làn lên', ...g.at(g.up, g.up.sB / 2), null], ['giữa làn xuống', ...g.at(g.dn, g.dn.sB / 2), null], ['đảo chính', g.main.x, g.main.z, 10.5],
    ...g.isl.slice(1).map((o) => [`đảo am ${o.k}`, o.x, o.z, o.y]), ...g.bridges.map((br) => [`cầu treo ${br.o.k}`, (br.ax + br.bx) / 2, (br.az + br.bz) / 2, null]), ['ngoài khu (vườn)', G.x0 + 10, G.z0 + 10, 0], ['biển mây', g.main.x, g.box.z1 - 0.5, 0]];
  for (const [n, x, z, want] of smp) { const y = g.baseY(x, z); ok(want == null ? y > 0.5 && Math.abs(y - g.denY(x, z)) < 1e-9 : Math.abs(y - want) < 1e-9, `baseY ${n}: ${y.toFixed(2)} (pet / Aha cao hơn chủ một chút, không rớt về 0)`); }
  ok(g.baseY(g.at(g.up, g.up.sB * 0.8)[0], g.at(g.up, g.up.sB * 0.8)[1]) > g.baseY(g.at(g.up, g.up.sB * 0.2)[0], g.at(g.up, g.up.sB * 0.2)[1]), 'baseY tăng dần dọc thang lên (pet / Aha lên theo phiến)');
  const bs = readFileSync(path.join(ROOT, 'src/season/bip.js'), 'utf8'), ah = readFileSync(path.join(ROOT, 'src/aha/index.js'), 'utf8'), mn = readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  ok(/host\.baseY\(r\.position\.x, r\.position\.z\)/.test(bs) && /head = base \+/.test(bs), 'bip.js: độ cao Píp = baseY chủ + headTop + 0,15');
  ok(/baseY\(hx, hz\)/.test(ah) && /baseH \+ flyY/.test(ah) && /\.y = baseH \+ 0\.025|position\.y = baseH/.test(ah), 'aha/index.js: Aha mượn bay y = baseY chủ + 1,3 m, bóng theo');
  ok(/baseY: \(x, z\) => DEN\.baseY\(x, z\)/.test(mn) && (mn.match(/DEN\.baseY/g) || []).length >= 2, 'main.js: truyền DEN.baseY cho Píp và Aha'); }
ok(g.up.dir === 1 && g.dn.dir === -1 && Math.abs(g.up.pts[0][0] - g.dn.pts[0][0] - 2.2) < 0.05, 'thang 2 làn cách tâm 2,2 m (làn lên phía đông, thẳng khe cổng)');
ok(g.up.pts.every(([x]) => x < G.x1 - 0.2) && g.dn.pts.every(([x]) => x < G.x1 - 0.2), 'thang không lấn sang Gym');
const m = g.at(g.up, g.up.sB / 2), onm = g.denOn(...m);
ok(onm.k === 'up' && Math.abs(onm.y - (0.08 + (10.5 - 0.08) / 2)) < 0.05 && g.blocked(...m, 0.35, true) && !g.blocked(...m, 0.35, false), 'giữa làn lên: y ≈ 5,3 m; đi phím được, lưới A* chặn (A* đi theo làn qua route)');
{ const [x, z] = g.at(g.up, 5), p = g.proj(g.up, x, z), cx = x + p.tz * 1.1, cz = z - p.tx * 1.1; ok(g.blocked(cx, cz, 0.35, false), 'vách giữa 2 làn là vật cản (không bước sang làn ngược)'); }
// Thang cuốn = phiến chạy, người đứng yên: neo vào phiến dưới chân, vị trí chỉ là hàm của giờ chung, tới đích tự bước xuống
{ const { createNav } = await import(path.join(ROOT, 'src/nav.js')); const T = await import('three');
  const nav = createNav({ x0: G.x0 - 1, x1: G.x1 + 5, z0: G.z0 - 1, z1: g.box.z1 + 1 }); nav.addMask(g.blocked);
  ok(DEN_SPEED === 1.7 && g.up.v === 1.7 && g.dn.v < 1.7, `phiến làn lên 1,7 m/s, làn xuống ${g.dn.v.toFixed(2)} m/s (trước 0,95 / 0,75 / 1,2; sB lên ${g.up.sB.toFixed(1)} m, xuống ${g.dn.sB.toFixed(1)} m)`);
  const T0 = 1_762_160_000; // giờ chung (giây, Date.now()/1000), số lớn như thật: không quấn giờ
  for (const ln of [g.up, g.dn]) {
    const s1 = ln.dir > 0 ? 6 : ln.sB - 6, [x, z] = g.at(ln, s1), a = g.board(x, z, T0);
    ok(a && a.ln === ln && Math.abs(a.s0 - s1) < 0.05, `làn ${ln.name}: bước vào vùng phiến thì neo (board)`);
    // neo vào một phiến: chênh s với phiến gần nhất và lệch ngang không đổi qua 180 khung (3 s)
    let i0 = 0, best = 1e9; for (let i = 0; i < 46; i++) { const d = Math.abs(g.slabS(ln, i, T0) - s1); if (d < best) { best = d; i0 = i; } }
    const rel0 = g.ridePos(a, T0).s - g.slabS(ln, i0, T0); let drift = 0, lat = 0;
    for (let f = 1; f <= 180; f++) { const t = T0 + f / 60, rp = g.ridePos(a, t); drift = Math.max(drift, Math.abs(rp.s - g.slabS(ln, i0, t) - rel0)); lat = Math.max(lat, Math.abs(g.proj(ln, rp.x, rp.z).d - a.d)); }
    ok(drift < 1e-6 && lat < 0.02, `làn ${ln.name}: đứng cố định trên phiến ${i0} (lệch dọc ${drift.toExponential(1)} m, lệch ngang ${lat.toFixed(3)} m qua 180 khung)`);
    const b2 = g.board(x, z, T0), same = [1, 7.3, 15].every((dt) => { const p = g.ridePos(a, T0 + dt), q = g.ridePos(b2, T0 + dt); return p.x === q.x && p.z === q.z; });
    ok(same, `làn ${ln.name}: hai máy cùng tin lên phiến → cùng chỗ đứng theo giờ chung (0 tin thêm)`);
    // trọn chuyến: vào vùng phiến từ chân / đỉnh, chở tới đích, tự bước xuống (nav thật, ≤ 2 s), không kẹt
    const sIn = ln.dir > 0 ? 0.5 : ln.sB - 0.55, [ix, iz] = g.at(ln, sIn), A = g.board(ix, iz, T0);
    let t = T0, rp; for (;;) { t += 1 / 60; rp = g.ridePos(A, t); if (rp.done || t - T0 > 60) break; }
    const ride = t - T0; let p = new T.Vector3(rp.x, 0, rp.z), off = 0;
    for (; off < 2; off += 1 / 60) { const d = g.offDir(p.x, p.z); if (!d) break; p = nav.slide(p, new T.Vector3(p.x + d[0] * 3.6 / 60, 0, p.z + d[1] * 3.6 / 60)); }
    const end = g.denOn(p.x, p.z), want = ln.dir > 0 ? end?.k === 'isl' && end.o.k === 'main' : end?.k === 'pad' || (end == null && !g.blocked(p.x, p.z, 0.3, false));
    ok(A && ride > 13 && ride < 16 && off < 2 && want && !g.board(p.x, p.z, t), `làn ${ln.name}: chở ${ride.toFixed(1)} s (1,7 m/s, : ≈ 14,6 s) + bước xuống ${off.toFixed(2)} s → ${ln.dir > 0 ? 'đảo chính' : 'bãi chân thang'}, không neo lại`);
  }
  ok(g.board(g.main.x, g.main.z, T0) === null && g.board(G.x0 + 5, G.z0 + 5, T0) === null && g.board(...g.at(g.up, 0.2), T0) === null && g.board(...g.at(g.up, g.up.sB + 0.5), T0) === null, 'ngoài vùng phiến (đảo, vườn, 2 đầu thang): không neo'); }
// main.js: đang neo thì return trước phần phím / lệnh đi (phím không đẩy), dáng đứng, người khác neo theo tin lên phiến
{ const M = readFileSync(path.join(ROOT, 'src/main.js'), 'utf8'), um = M.slice(M.indexOf('function updateMe('), M.indexOf('function updateMe(') + 6000);
  const iA = um.indexOf('if (me.denAnchor) {'), iK = um.indexOf('if (ix || iz) {');
  ok(iA > 0 && iK > iA && /if \(me\.denAnchor\) \{[\s\S]*?return false; \/\/ đứng yên/.test(um), 'updateMe: đang neo thì đặt vị trí theo phiến và return false trước phần phím / A* (phím không cộng tốc độ, không dáng đi)');
  ok(!/DEN\.carry|slideRide/.test(M), 'không còn chở cộng dồn phím (DEN.carry / slideRide)');
  ok(/\(walking && !m\.denRide\)/.test(M) && /if \(m !== me\) m\.denRide = !!m\.denAnchor/.test(M) && /me\.denRide = !!me\.denAnchor/.test(M), 'dáng đứng khi neo (mình và người khác), không dựa vào vận tốc đo được');
  ok(/function denRemote\(/.test(M) && /const dr = denRemote\(m, dt\); if \(dr != null\) return dr;/.test(M), 'người khác: neo theo tin lên phiến + giờ chung (denRemote), không ngoại suy vận tốc'); }
// đường đi
const fakePath = (a, b) => [b.clone()];
const garden = V(G.x1 - 6, G.z1 - 6), temple = V(g.main.x + 4.7, g.main.z);
const r1 = g.route(garden, temple, fakePath), r2 = g.route(temple, garden, fakePath);
const lanesOf = (r) => new Set(r.map((p) => g.denOn(p.x, p.z)?.k).filter((k) => k === 'up' || k === 'dn'));
ok(r1 && lanesOf(r1).has('up') && !lanesOf(r1).has('dn'), 'A* vườn → đền: đi làn lên');
ok(r2 && lanesOf(r2).has('dn') && !lanesOf(r2).has('up'), 'A* đền → vườn: đi làn xuống');
ok(g.route(V(g.main.x, g.main.z), V(g.main.x + 3, g.main.z), fakePath) === null, 'cùng tầng: A* thường');
{ const [x, z] = g.at(g.up, 7), r = g.route(V(x, z), garden, fakePath); ok(r && lanesOf(r).has('dn'), 'đang trên làn lên mà bấm về vườn: đi hết làn lên rồi xuống làn xuống'); }
// không chồng mặt đi (2D): mỗi điểm thuộc tối đa một loại mặt, trừ chỗ nối (cầu ↔ đảo, làn ↔ đảo / bãi chân thang)
let overlap = 0;
for (let x = g.box.x0; x <= g.box.x1; x += 0.25) for (let z = g.box.z0; z <= g.box.z1; z += 0.25) {
  const n = [];
  for (const o of g.isl) if (((x - o.x) / (o.rx - 0.5)) ** 2 + ((z - o.z) / (o.rz - 0.5)) ** 2 <= 1) n.push(o.k);
  for (const l of g.lanes) { const p = g.proj(l, x, z); if (p && !p.end && Math.abs(p.d) <= l.hw + 0.4) n.push('ln'); }
  const isl = n.filter((k) => k !== 'ln');
  if (isl.length > 1 || (n.includes('ln') && isl.length && isl[0] !== 'main')) overlap++; // thang chỉ được nối vào đảo chính
}
ok(overlap === 0, `mặt đi không chồng nhau (${overlap} điểm chồng)`);
// toạ độ đồ (src/den/spots.js): không che người quỳ lắc xăm, không chặn cầu / lối / đầu thang, góc trà 4 am trên mặt đi
{ const { mainSpots, amLayout, teaSeats, inKneelFan } = await import(path.join(ROOT, 'src/den/spots.js')); const S = mainSpots(g.main), MX = g.main.x, MZ = g.main.z;
  ok(Math.abs(S.TX - (MX - 10.5)) < 1e-9 && Math.abs(S.RING.x - (MX - 3.3)) < 1e-9 && Math.abs(S.TABLE.x - (MX - 4.5)) < 1e-9, 'cụm đền dời tây 8 m: đền MX − 10,5, vòng sáng MX − 3,3, bàn quẻ MX − 4,5');
  ok(!('BOARD' in S) && Math.abs(S.MAI[0] - (MX - 0.4)) < 1e-9 && Math.abs(S.MAI[1] - (MZ - 5.4)) < 1e-9, 'bảng Quẻ cả nhà đã gỡ (không còn S.BOARD), cây mai dời (MX − 0,4; MZ − 5,4) (mục 16.2)');
  // vật cao > 0,8 m không nằm trong quạt 90° đông nam bán kính 4 m quanh vòng sáng (4 đèn đá sân cao 1,1 m giữ chỗ cũ, thiết kế đã tính thấp hơn tia nhìn)
  const tall = [['mai', ...S.MAI], ['đào', ...S.DAO], ['cây bồ đề', S.BAN.x, S.BAN.z], ...S.PINES.map((p) => ['thông', ...p]), ...S.BLOOMS.map((b) => ['cây hoa', b[0], b[1]])];
  const inFan = tall.filter(([, x, z]) => inKneelFan(S.RING, x, z) || Math.hypot(x - S.RING.x, z - S.RING.z) < 1.4);
  ok(inFan.length === 0, `không vật cao nào trong quạt đông nam 4 m của vòng sáng (người quỳ lắc xăm thấy cả người)${inFan.length ? ': ' + inFan.map((t) => t[0]).join(', ') : ''}`);
  ok(inKneelFan(S.RING, S.RING.x + 0.1, S.RING.z + 2.9) && inKneelFan(S.RING, S.RING.x + 2.9, S.RING.z + 2.4) && !inKneelFan(S.RING, S.RING.x - 2, S.RING.z), 'quạt kiểm đúng: chỗ cũ (tương đối vòng sáng) của bảng quẻ và cây mai nằm trong quạt, phía tây thì không');
  const onMain = (x, z, m = 0) => ((x - MX) / (g.main.rx - 0.5 - m)) ** 2 + ((z - MZ) / (g.main.rz - 0.5 - m)) ** 2 <= 1;
  ok(S.PATH.length === 15 && S.PATH.every(([x, z]) => onMain(x, z)) && Math.hypot(S.PATH[0][0] - g.at(g.up, g.up.L)[0], S.PATH[0][1] - g.at(g.up, g.up.L)[1]) < 3.5, 'lối đá 15 phiến trên mặt đảo, bắt đầu ngay đầu thang');
  const segD = (px, pz, ax, az, bx, bz) => { const sx = bx - ax, sz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * sx + (pz - az) * sz) / (sx * sx + sz * sz))); return Math.hypot(px - ax - sx * t, pz - az - sz * t); };
  const trees = [...S.PINES, ...S.BLOOMS.map((b) => [b[0], b[1]]), S.MAI, S.DAO, [S.BAN.x, S.BAN.z]];
  const nearBr = trees.filter(([x, z]) => g.bridges.some((br) => segD(x, z, br.ax - br.ux * 1.5, br.az - br.uz * 1.5, br.ax, br.az) < 2.2) || [g.up, g.dn].some((ln) => Math.hypot(x - g.at(ln, ln.L)[0], z - g.at(ln, ln.L)[1]) < 3) || !onMain(x, z, 0.5));
  ok(nearBr.length === 0, `cây trên đảo chính không chặn đầu cầu / đầu thang, không sát mép (${trees.length} cây)${nearBr.length ? ': ' + nearBr.map((p) => p.map((v) => v.toFixed(1)).join(';')).join(' | ') : ''}`);
  const am = g.isl.slice(1).map((I) => { const L = amLayout(I, g.main), T = teaSeats(L.tea), inIsl = (x, z, m) => ((x - I.x) / (I.rx - 0.5 - m)) ** 2 + ((z - I.z) / (I.rz - 0.5 - m)) ** 2 <= 1;
    const br = g.bridges.find((b) => b.o === I), dPath = Math.min(...L.path.map(([x, z]) => Math.hypot(x - L.tea.x, z - L.tea.z)));
    return { k: I.k, ok: T.seats.length === 3 && T.seats.every(([x, z]) => inIsl(x, z, 0.35) && Math.max(Math.abs(x - I.x), Math.abs(z - I.z)) > 1.6 + 0.35) && inIsl(L.tea.x, L.tea.z, 1.2) && dPath > 2 && segD(L.tea.x, L.tea.z, br.bx, br.bz, br.bx + br.ux * 1.2, br.bz + br.uz * 1.2) > 2.5 && Math.cos(L.tea.a) + Math.sin(L.tea.a) > -0.5 && Math.abs(L.tea.rot + 3 * Math.PI / 4) < 1e-9 && L.path.every(([x, z]) => inIsl(x, z, 0)) };
  });
  // 📅 MỘT bảng lịch tháng ở Chính Đài (gộp từ 4 am; spots.js bangSpot(M)): trên mặt đảo chính, chỗ đọc cũng trên đảo, cách lối đá / sàn bát xướng (Ø 7 m + vùng Space 2,2) /
  // vòng quỳ lắc xăm / cây bồ đề + đống lá / bàn quẻ / đèn đá / ghế đá / cây / hồ / đầu cầu / đầu thang, mặt quay về camera (ry = π/4); 4 am không còn bảng (chỉ 1 bảng được dựng)
  const { bangSpot, mainSpots: mSp } = await import(path.join(ROOT, 'src/den/spots.js'));
  { const S = mSp(g.main), B = bangSpot(g.main), MX = g.main.x, MZ = g.main.z, onM = (x, z, m) => ((x - MX) / (g.main.rx - 0.5 - m)) ** 2 + ((z - MZ) / (g.main.rz - 0.5 - m)) ** 2 <= 1;
    const d = (x, z) => Math.hypot(B.x - x, B.z - z), dPath = Math.min(...S.PATH.map(([x, z]) => d(x, z))), dBat = d(MX + 10, MZ + 1.5), dRing = d(S.RING.x, S.RING.z), dBan = d(S.BAN.x, S.BAN.z), dPile = d(S.PILE.x, S.PILE.z), dTab = d(S.TABLE.x, S.TABLE.z);
    const dLan = Math.min(...S.LANTERNS.map(([x, z]) => d(x, z))), dBen = Math.min(...S.BENCHES.map(([x, z]) => d(x, z))), dTree = Math.min(...[...S.PINES, ...S.BLOOMS.map((b) => [b[0], b[1]]), S.MAI, S.DAO].map(([x, z]) => d(x, z))), dPond = d(S.POND.x, S.POND.z) - S.POND.rx;
    const dBr = Math.min(...g.bridges.map((br) => segD(B.x, B.z, br.ax - br.ux * 1.5, br.az - br.uz * 1.5, br.ax, br.az))), dUp = Math.min(...[g.up, g.dn].map((ln) => Math.hypot(B.x - g.at(ln, ln.L)[0], B.z - g.at(ln, ln.L)[1])));
    const dTem = Math.max(Math.abs(B.x - S.TX) - 4.1, Math.abs(B.z - MZ) - 6.6), shadowOnRing = dRing < 8; // bóng bảng cao 3,1 m dài ≈ 4 m về tây bắc: vòng quỳ cách ≥ 8 m thì không che
    ok(onM(B.x, B.z, 1.2) && onM(...B.front, 0.4) && Math.abs(B.ry - Math.PI / 4) < 1e-9 && dPath >= 5 && dBat >= 3.5 + 2.2 + 1.3 && !shadowOnRing && dBan >= 6 && dPile >= 6 && dTab >= 5 && dLan >= 2.5 && dBen >= 3 && dTree >= 2.5 && dPond >= 3 && dBr >= 4 && dUp >= 8 && dTem >= 2,
      `bảng lịch DUY NHẤT ở Chính Đài (${B.x.toFixed(1)}; ${B.z.toFixed(1)}): trên đảo, chỗ đọc trên đảo, cách lối đá ${dPath.toFixed(1)} m, sàn bát xướng ${dBat.toFixed(1)} m (≥ 7,2), vòng quỳ ${dRing.toFixed(1)} m (≥ 8, không che người quỳ), cây bồ đề ${dBan.toFixed(1)} m, đống lá ${dPile.toFixed(1)} m, bàn quẻ ${dTab.toFixed(1)} m, đèn đá ${dLan.toFixed(1)} m, ghế đá ${dBen.toFixed(1)} m, cây ${dTree.toFixed(1)} m, hồ ${dPond.toFixed(1)} m, đầu cầu ${dBr.toFixed(1)} m, đầu thang ${dUp.toFixed(1)} m, nền đền ${dTem.toFixed(1)} m, mặt quay về camera`); }
  { const sp = readFileSync(path.join(ROOT, 'src/den/spots.js'), 'utf8'), bg = readFileSync(path.join(ROOT, 'src/den/lich/bang.js'), 'utf8'), ix = readFileSync(path.join(ROOT, 'src/den/index.js'), 'utf8');
    ok((ix.match(/mountBang\(/g) || []).length === 1 && !/bangs\.push\(mountBang\([^\n]*\bI, Lo\b/.test(ix) && !/BANG\b|BANG\[/.test(bg) && !/export function bangSpot\(I,/.test(sp) && /export function bangSpot\(M\)/.test(sp) && /drawBangFace/.test(bg) && /CanvasTexture/.test(bg),
      'mã: chỉ một lần dựng bảng lịch (ở Chính Đài), 4 am không gọi mountBang, mặt bảng là một tấm canvas có chữ "LỊCH" + lưới + 4 biểu tượng'); }
  // đợt 2 gộp: góc thầy không chồng sàn bát xướng (tâm (MX + 10; MZ + 1,5), Ø 7 m, vùng Space trên sàn) và không gần cô Thanh Âm (bảng lịch đã dời ra Chính Đài, kiểm ở khối bảng lịch trên)
  { const bz = [g.main.x + 10, g.main.z + 1.5], T = amLayout(g.isl.find((I) => I.k === 'ba'), g.main).tea, d = Math.hypot(T.x - bz[0], T.z - bz[1]);
    ok(d > 3.5 + 2.2 + 3, `góc thầy cách sàn bát xướng ${d.toFixed(1)} m (> sàn 3,5 + vùng Space 2,2 + 3 m; khác đảo nên không chồng vùng Space, thầy và cô không chồng nhau)`); }
  // ♟ 🀄 bàn thứ hai Am Học Hành (dời cờ tướng sang cùng đảo cờ vua; spots.js ben2): trên mặt đi, ngoài nền am, cách lối đá / đầu cầu, cách bàn cờ vua ≥ 3,8 m
  // cách đồ trang trí Học Hành (giá sách, cây quế, bia, án thư) ≥ 2 m; ghế không chồng ghế bàn cờ vua
  { const { ben2 } = await import(path.join(ROOT, 'src/den/spots.js')), I = g.isl.find((q) => q.k === 'hh'), Lo = amLayout(I, g.main), T2 = ben2(I, Lo), S2 = teaSeats(T2).seats, S1 = teaSeats(Lo.tea).seats, br = g.bridges.find((b) => b.o === I);
    const inIsl = (x, z, m) => ((x - I.x) / (I.rx - 0.5 - m)) ** 2 + ((z - I.z) / (I.rz - 0.5 - m)) ** 2 <= 1, Pd = (r, d) => { const t = Lo.back + (d - 2.25) * 0.7; return [I.x + Math.cos(t) * r * Lo.sx, I.z + Math.sin(t) * r * Lo.sz]; };
    const deco = [Pd(3.4, 2.2), Pd(3.8, 1.2), Pd(3.6, 3.2), Pd(2.6, -1.0)], dVua = Math.hypot(T2.x - Lo.tea.x, T2.z - Lo.tea.z), dPath = Math.min(...Lo.path.map(([x, z]) => Math.min(...[[T2.x, T2.z], ...S2].map(([p, q]) => Math.hypot(x - p, z - q)))));
    const good = S2.every(([x, z]) => inIsl(x, z, 0.35) && Math.max(Math.abs(x - I.x), Math.abs(z - I.z)) > 1.6 + 0.35) && inIsl(T2.x, T2.z, 1.2) && dPath > 1.8 && segD(T2.x, T2.z, br.bx, br.bz, br.bx + br.ux * 1.2, br.bz + br.uz * 1.2) > 2.5
      && dVua >= 3.8 && deco.every(([x, z]) => Math.hypot(x - T2.x, z - T2.z) >= 2) && S2.every(([x, z]) => S1.every(([p, q]) => Math.hypot(x - p, z - q) > 1.4)) && Math.abs(T2.rot + 3 * Math.PI / 4) < 1e-9;
    ok(good, `bàn cờ tướng Am Học Hành (ben2): trên đảo, cách bàn cờ vua ${dVua.toFixed(1)} m, cách lối đá ${dPath.toFixed(1)} m, không chặn đầu cầu / đồ trang trí`); }
  ok(am.every((a) => a.ok), `góc trà 4 am: 3 bồ đoàn trên mặt đi, ngoài nền am, cách lối đá > 2 m, không chặn đầu cầu, phía camera nhìn thấy, bàn xoay −3π/4 (chỗ bàn cờ mục 18)${am.some((a) => !a.ok) ? ': lỗi ' + am.filter((a) => !a.ok).map((a) => a.k).join(', ') : ''}`); }
// bấm chuột (tia camera game từ đông nam)
{ const o = { x: g.main.x + 60, y: 70.5, z: g.main.z + 60 }, d = { x: -0.577, y: -0.577, z: -0.577 }, p = g.pick({ origin: o, direction: d }); ok(p && Math.abs(p.y - 10.5) < 0.01 && Math.hypot(p.x - g.main.x, p.z - g.main.z) < 1, 'bấm chuột trúng mặt đảo chính (y 10,5)'); }

// ---------- 2b 🍃 Lá Bồ Đề; src/den/la/ ----------
{ const { mainSpots } = await import(path.join(ROOT, 'src/den/spots.js')), S = mainSpots(g.main), MX = g.main.x, MZ = g.main.z;
  ok(Math.abs(S.BAN.x - (MX + 1.5)) < 1e-9 && Math.abs(S.BAN.z - (MZ - 11.5)) < 1e-9 && Math.abs(S.PILE.x - (S.BAN.x + 1.95)) < 1e-9 && Math.abs(S.PILE.z - (S.BAN.z + 1.95)) < 1e-9 && S.BENCHES[0][0] === MX + 5.6 && S.BENCHES[0][1] === MZ - 9, 'cây bồ đề v2 R(1,5; −11,5), đống lá = cây + (1,95; 1,95), ghế đá R(5,6; −9,0)');
  const onMain = (x, z, m = 0) => ((x - MX) / (g.main.rx - 0.5 - m)) ** 2 + ((z - MZ) / (g.main.rz - 0.5 - m)) ** 2 <= 1;
  ok(onMain(S.PILE.x, S.PILE.z, 0.5) && onMain(S.BAN.x, S.BAN.z, 2.2), 'cây (kể cả bệ Ø 4,2 m) và đống lá nằm trong mặt đảo chính, không sát mép');
  ok(!('BELL' in S), 'chuông đồng đã gỡ (không còn S.BELL), đống lá là điểm Space duy nhất ở đông bắc sân');
  ok(Math.hypot(S.PILE.x - S.BAN.x, S.PILE.z - S.BAN.z) > 2.1 + 0.4, 'đống lá ngoài mép bệ / vòng chặn nav của cây (đứng nhặt được)');
  const segD = (px, pz, ax, az, bx, bz) => { const sx = bx - ax, sz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * sx + (pz - az) * sz) / (sx * sx + sz * sz))); return Math.hypot(px - ax - sx * t, pz - az - sz * t); };
  ok(S.PATH.every(([x, z]) => Math.hypot(x - S.BAN.x, z - S.BAN.z) > 3.2), 'cây bồ đề không chặn lối đá');
  ok(g.bridges.every((br) => segD(S.BAN.x, S.BAN.z, br.ax - br.ux * 1.5, br.az - br.uz * 1.5, br.ax, br.az) > 4) && [g.up, g.dn].every((ln) => Math.hypot(S.BAN.x - g.at(ln, ln.L)[0], S.BAN.z - g.at(ln, ln.L)[1]) > 5), 'cây bồ đề cách đầu cầu / đầu thang > 4 m (không chặn)');
  ok(S.BENCHES.every(([bx, bz]) => Math.hypot(bx - S.BAN.x, bz - S.BAN.z) > 2.2), 'ghế đá không nằm trong bệ cây'); }
{ const LB = await import(path.join(ROOT, 'src/den/la/la-bo-de.js')), { LA_THUONG, LA_HIEM, LA_QUY, CHU_DE, VIEC: VI, MAU, MAU_QUY, laCuaNgay, laChung, ghiSo, TONG_LA } = LB;
  const all = [...LA_THUONG, ...LA_HIEM, ...LA_QUY];
  ok(LA_THUONG.length === 36 && LA_HIEM.length === 8 && LA_QUY.length === 4 && TONG_LA === 48 && all.length === 48, '48 lá: 36 thường + 8 hiếm + 4 quý');
  ok(new Set(all.map((l) => l[1])).size === 48 && all.every((l) => /^Lá /.test(l[1])), 'tên lá không trùng nhau (48 tên khác nhau)');
  ok(all.every((l) => typeof l[2] === 'string' && l[2].trim().length > 10 && CHU_DE[l[0]]) && LA_QUY.every((l) => typeof l[3] === 'string' && l[3].trim().length > 5), 'mỗi lá có câu riêng không rỗng + chủ đề hợp lệ; lá quý có việc riêng');
  ok(Object.keys(CHU_DE).length === 6 && Object.values(VI).length === 6 && Object.values(VI).every((a) => a.length === 4 && a.every((v) => v.trim().length > 5)) && Object.values(CHU_DE).every((c) => c.chung && c.icon && c.ten), '6 chủ đề × 4 việc nhỏ = 24 việc, mỗi chủ đề có tên, icon, 1 dòng lá chung');
  ok(MAU.length === 8 && [...MAU, MAU_QUY].every((m) => /^#[0-9a-f]{6}$/i.test(m.la) && /^#[0-9a-f]{6}$/i.test(m.nen) && /^#[0-9a-f]{6}$/i.test(m.chu) && m.ten) && MAU_QUY.ten === 'Vàng kim', '8 màu của ngày + màu vàng kim cho lá quý, đủ la / nen / chu');
  const txt = JSON.stringify([LA_THUONG, LA_HIEM, LA_QUY, VI, CHU_DE]);
  ok(!/chỉ để vui|tham khảo/i.test(txt), 'chữ lá không có dòng "chỉ để vui / tham khảo"');
  const nguoi = Array.from({ length: 30 }, (_, i) => `nguoi${i}@example.com`), cnt = { thuong: 0, hiem: 0, quy: 0 }; let stableL = true, rongL = false; const seen = new Set();
  for (const k of nguoi) for (let d = 0; d < 365; d++) { const ngay = day(d), a = laCuaNgay(k, ngay), b = laCuaNgay(k, ngay); cnt[a.hiem]++; seen.add(a.ten);
    if (JSON.stringify(a) !== JSON.stringify(b)) stableL = false; if (!a.ten || !a.cau || !a.viec || !a.mau?.la || !a.chung?.chung || a.ngay !== ngay) rongL = true; }
  const T = 30 * 365;
  ok(stableL, 'laCuaNgay là hàm thuần: cùng (người, ngày) luôn ra đúng một lá');
  ok(!rongL, 'mọi lá rút ra đủ tên, câu, việc nhỏ, màu, lá chung (30 người × 365 ngày)');
  ok(Math.abs(cnt.thuong / T - 0.8) < 0.025 && Math.abs(cnt.hiem / T - 0.17) < 0.02 && Math.abs(cnt.quy / T - 0.03) < 0.012, `tỉ lệ thường / hiếm / quý ≈ 80 / 17 / 3 % (đo ${(cnt.thuong / T * 100).toFixed(1)} / ${(cnt.hiem / T * 100).toFixed(1)} / ${(cnt.quy / T * 100).toFixed(1)})`);
  ok(seen.size === 48, `đủ 48 lá đều có người rút ra (có ${seen.size})`);
  let dup = 0; for (const k of nguoi.slice(0, 10)) { const names = []; for (let d = 0; d < 36; d++) { const a = laCuaNgay(k, day(d)); if (a.hiem === 'thuong') names.push(a.ten); } if (new Set(names).size !== names.length) dup++; }
  ok(dup === 0, 'một người: 36 ngày liền không gặp lại tên lá thường (xoay vòng theo ngày)');
  ok(laCuaNgay('a@x', day(0)).ten !== undefined && laChung(day(0)).chung === laChung(day(0)).chung && laChung(day(0)).cd in CHU_DE, 'lá chung cả đền theo ngày, ai cũng giống');
  const q = [...Array(5000)].map((_, i) => laCuaNgay(`q${i}`, day(i % 50))).filter((a) => a.hiem === 'quy');
  ok(q.length > 0 && q.every((a) => a.mau === MAU_QUY && LA_QUY.some((l) => l[1] === a.ten && l[3] === a.viec)), 'lá quý luôn vàng kim và dùng việc riêng của lá');
  // sổ lá: nhặt lại cùng ngày không đổi, liền ngày +1, bỏ ngày về 1 (không phạt), danh sách không trùng
  { const l1 = laCuaNgay('s', '2026-11-05'), s1 = ghiSo(null, l1, '2026-11-04'), s1b = ghiSo(s1, l1, '2026-11-04'), l2 = laCuaNgay('s', '2026-11-06'), s2 = ghiSo(s1, l2, '2026-11-05'), l4 = laCuaNgay('s', '2026-11-09'), s4 = ghiSo(s2, l4, '2026-11-08');
    ok(s1.chuoi === 1 && s1b === s1 && s2.chuoi === 2 && s4.chuoi === 1 && s4.cuoi === '2026-11-09' && new Set(s4.da).size === s4.da.length && s4.da.includes(l1.ten), 'ghiSo: nhặt lại không đổi; liền ngày chuỗi +1; bỏ ngày chuỗi về 1; không trùng tên'); }
  // sổ trên máy (so.js) + nhặt (ui.js nhat) với localStorage giả; textContent / không mạng
  { const store = {}; globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
    const U = await import(path.join(ROOT, 'src/den/la/ui.js') + '?la'), So = await import(path.join(ROOT, 'src/den/la/so.js')), { vnDate } = await import(path.join(ROOT, 'src/den/book.js')), nay = vnDate();
    const a = U.nhat('a@x.vn'), b = U.nhat('a@x.vn'), c = U.nhat('b@x.vn');
    ok(a.moi && !b.moi && a.la.ten === b.la.ten && a.so.chuoi === 1 && b.so.chuoi === 1 && So.readSo('a@x.vn').cuoi === nay && So.readSo('a@x.vn').ten === a.la.ten && So.readSo('a@x.vn').da.length === 1, 'nhặt lá: lần đầu ghi sổ, nhặt lại cùng ngày ra đúng lá cũ, sổ không đổi');
    ok(c.moi && So.readSo('b@x.vn').da.length === 1 && So.readSo('a@x.vn').da.length === 1, 'sổ lưu theo từng người (khoá whoKey)');
    So.writeSo('a@x.vn', { ...So.readSo('a@x.vn'), tick: { [nay]: 1 } }); ok(So.readSo('a@x.vn').tick[nay] === 1 && JSON.parse(store['den-la'])['a@x.vn'].tick[nay] === 1, 'tick việc nhỏ ghi so.tick[ngày] = 1, đọc lại đúng');
    store['den-la'] = '{hỏng'; ok(So.readSo('zz').cuoi === '' && So.readSo('zz').da.length === 0, 'localStorage hỏng JSON: không lỗi, sổ trống');
    globalThis.localStorage = { getItem: () => { throw new Error('private'); }, setItem: () => { throw new Error('private'); } };
    ok(U.nhat('p@x.vn').moi && !U.nhat('p@x.vn').moi && So.readSo('p@x.vn').cuoi === nay, 'tab ẩn danh (localStorage ném lỗi): vẫn nhặt, sổ giữ trong phiên');
    delete globalThis.localStorage;
    ok(U.TAT_CA.length === 48 && U.TAT_CA.filter((x) => x[3] === 'hiem').length === 8 && U.TAT_CA.filter((x) => x[3] === 'quy').length === 4, 'sổ lá: lưới 48 ô (36 thường / 8 hiếm / 4 quý)'); }
  const la = ['ui.js', 'spot.js', 'so.js'].map((f) => [f, readFileSync(path.join(ROOT, 'src/den/la', f), 'utf8')]), codeOnly = (t) => t.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  ok(la.every(([, t]) => !/\.innerHTML\s*=|outerHTML|document\.write/.test(codeOnly(t))) && /const svgBox[^\n]*insertAdjacentHTML\('beforeend', svg\)/.test(la[0][1]), 'lá: chữ vào DOM bằng textContent (chỉ SVG lá sinh từ hằng đi qua insertAdjacentHTML; ô trong thẻ Hôm nay dùng esc)');
  ok(la.every(([, t]) => !/chỉ để vui/i.test(t)) && /a\.download = `la-bo-de-\$\{la\.ngay\}\.png`/.test(la[0][1]) && /toBlob/.test(la[0][1]) && !/ten: \(?la\.ten/.test(la[0][1].split('export function luuAnh')[1].split('\n')[1]), 'ảnh chia sẻ tải về la-bo-de-YYYY-MM-DD.png, vẽ canvas trên máy; tên người chỉ khi bấm "hiện tên tôi"');
  const veSrc = readFileSync(path.join(ROOT, 'src/den/la/la-ve.js'), 'utf8'), W = (veSrc.match(/const W = (\d+), H = (\d+)/) || []);
  ok(W[1] === '1080' && W[2] === '1920' && !/email|whoKey|@/.test(veSrc.replace(/\/\/.*$/gm, '')), 'ảnh chia sẻ 1080 × 1920, không in email / khoá người');
  ok(/PILE/.test(readFileSync(path.join(ROOT, 'src/den/index.js'), 'utf8')) && /mountLa\(\{[^\n]*open: openLa/.test(readFileSync(path.join(ROOT, 'src/den/index.js'), 'utf8')) && /NEAR = 1\.4/.test(la[1][1]), 'đống lá: Space ≤ 1,4 m / bấm đống lá mở thẻ lá (mountLa nối openLa)'); }

// ---------- 3) Chunk + quy tắc mạng ----------
const OUT = path.join(ROOT, '.den-chunks-out');
const r = await build({ absWorkingDir: ROOT, entryPoints: ['src/main.js'], bundle: true, splitting: true, format: 'esm', target: 'es2022', minify: true, external: ['three', 'three/addons/*'], outdir: OUT, write: false, metafile: true, entryNames: 'app-[hash]', chunkNames: '[name]-[hash]', legalComments: 'none',
  plugins: [{ name: 'cfg', setup(b) { b.onLoad({ filter: /[\\/]src[\\/]config\.js$/ }, () => ({ contents: 'export const CONVEX_URL="x";export const RELAY_URL="";export const PET_URL="";', loader: 'js' })); } }] });
const rel = (f) => path.relative(OUT, path.resolve(ROOT, f)).split(path.sep).join('/');
const bytes = Object.fromEntries(r.outputFiles.map((f) => [path.relative(OUT, f.path).split(path.sep).join('/'), f.contents]));
const outs = Object.fromEntries(Object.entries(r.metafile.outputs).map(([k, v]) => [rel(k), v]));
const gz = (f) => gzipSync(bytes[f], { level: 9 }).length, kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const closure = (f, set = new Set()) => { if (set.has(f)) return set; set.add(f); for (const im of outs[f].imports) if (im.kind === 'import-statement' && !im.external) closure(rel(im.path), set); return set; };
const entry = Object.keys(outs).find((f) => outs[f].entryPoint === 'src/main.js'), initial = closure(entry);
const of = (src) => Object.keys(outs).find((f) => outs[f].entryPoint === src);
const lazy = (src) => { const f = of(src); return f ? [...closure(f)].filter((x) => !initial.has(x) && x.endsWith('.js')).reduce((a, x) => a + gz(x), 0) : -1; };
const sizes = { index: lazy('src/den/index.js'), que: lazy('src/den/que.js'), gate: lazy('src/den/gate.js') };
// 📅 chunk lười lịch / Hôm nay: phần thêm so với chunk cảnh đền ≤ 30 KB gzip
// 🔮 Thầy xem v2 (thay-xem, brief 21): chunk lười riêng (ui + bộ tính + lời + 2 bộ nội dung + lich.js + API cảm ơn). Thiết kế ước ≈ 55 KB (đo nội dung bằng UTF-8)
// esbuild xuất tiếng Việt dạng \\uXXXX nên 2 bộ nội dung ≈ 45 KB gzip, cả chunk ≈ 73 KB → trần 80 KB gzip. Chỉ nạp khi Space ở bàn thầy; không chứa que.js;
// ảnh lưu (anh.js) và hộp cảm ơn (cam-on-ui.js) nạp riêng khi bấm
{ const set = (src) => { const f = of(src); return f ? [...closure(f)].filter((x) => !initial.has(x) && x.endsWith('.js')) : []; }, den0 = new Set(set('src/den/index.js'));
  const lt = new Set(set('src/den/lich/ui.js').filter((x) => !den0.has(x))); sizes.lich = [...lt].reduce((a, x) => a + gz(x), 0);
  ok(of('src/den/lich/ui.js') && sizes.lich > 0 && sizes.lich <= 30 * 1024, `chunk lịch / Hôm nay (lich/ui.js + lich.js) ${kb(sizes.lich)} gzip ≤ 30 KB, nạp lười`);
  const lat = new Set(set('src/den/la/ui.js').filter((x) => !den0.has(x))); sizes.la = [...lat].reduce((a, x) => a + gz(x), 0);
  ok(of('src/den/la/ui.js') && sizes.la > 0 && sizes.la <= 20 * 1024 && ![...den0].some((f) => outs[f].inputs['src/den/la/la-bo-de.js'] || outs[f].inputs['src/den/la/la-ve.js']), `chunk Lá Bồ Đề (la/ui.js + chữ 48 lá + hình lá) ${kb(sizes.la)} gzip ≤ 20 KB, nạp lười, chữ lá không nằm trong chunk cảnh đền`);
  const tt = new Set(set('src/den/thay/ui.js').filter((x) => !den0.has(x))); sizes.thay = [...tt].reduce((a, x) => a + gz(x), 0);
  ok(of('src/den/thay/ui.js') && sizes.thay > 0 && sizes.thay <= 80 * 1024, `chunk Thầy xem v2 (ui + bộ tính + lời + nội dung + lich.js + API cảm ơn) ${kb(sizes.thay)} gzip ≤ 80 KB, nạp lười`);
  const cu = of('src/den/thay/cam-on-ui.js'); ok(!!cu && !tt.has(cu), `hộp cảm ơn (cam-on-ui.js) là chunk lười riêng ${cu ? kb(gz(cu)) : ''}`);
  ok(![...tt].some((f) => outs[f].inputs['src/den/que.js'] || outs[f].inputs['src/den/lich/ui.js']), 'chunk Thầy xem không kéo que.js / lich/ui.js');
  const an = of('src/den/thay/anh.js'); ok(!!an && !tt.has(an), `ảnh lưu (anh.js) là chunk lười riêng ${an ? kb(gz(an)) : ''}`);
  ok(![...initial].some((f) => ['src/den/lich/ui.js', 'src/den/lich/lich.js', 'src/den/thay/ui.js', 'src/den/thay/thayxem.js', 'src/den/thay/loi.js', 'src/den/thay/so-chi-tiet.js', 'src/den/thay/sao-chi-tiet.js', 'src/den/thay/cam-on.js'].some((k) => outs[f].inputs[k])), 'lịch / Thầy xem không nằm trong gói tải ngay');
  ok(!den0.has(of('src/den/thay/ui.js')) && ![...den0].some((f) => outs[f].inputs['src/den/thay/so-chi-tiet.js'] || outs[f].inputs['src/den/thay/cam-on.js']), 'nội dung + sổ cảm ơn không nằm trong chunk cảnh đền'); }
ok(sizes.index > 0 && sizes.index <= 60 * 1024, `chunk src/den/index.js (+ css, âm thanh) ${kb(sizes.index)} gzip ≤ 60 KB`);
const queRaw = (() => { const f = of('src/den/que.js'); return f ? [...closure(f)].filter((x) => !initial.has(x) && x.endsWith('.js')).reduce((a, x) => a + bytes[x].length, 0) : -1; })();
ok(sizes.que > 0 && sizes.que <= 35 * 1024 && queRaw > 0 && queRaw <= 110 * 1024, `chunk src/den/que.js ${kb(queRaw)} thô ≤ 110 KB, ${kb(sizes.que)} gzip ≤ 35 KB`);
ok(sizes.gate > 0 && sizes.gate <= 4 * 1024, `chunk src/den/gate.js ${kb(sizes.gate)} gzip ≤ 4 KB`);
ok(![...initial].some((f) => outs[f].inputs['src/den/index.js'] || outs[f].inputs['src/den/que.js'] || outs[f].inputs['src/den/gate.js']), 'cảnh / quẻ / cổng không nằm trong gói tải ngay');
const inInit = [...initial].reduce((a, f) => a + (outs[f].inputs['src/den/height.js']?.bytesInOutput || 0) + (outs[f].inputs['src/den/book.js']?.bytesInOutput || 0), 0);
ok(inInit < 9 * 1024, `height.js + book.js trong gói tải ngay ${kb(inInit)} (thô, < 9 KB)`);
const SRC = readdirSync(path.join(ROOT, 'src/den'), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => [f, readFileSync(path.join(ROOT, 'src/den', f), 'utf8')]); // gồm src/den/co/ (bàn cờ đảo am)
ok(SRC.every(([, s]) => !/onUpdate\(\s*['"`]den:/.test(s)), "không có onUpdate('den:…') (bảng Quẻ cả nhà chỉ client.query một lần)");
ok(SRC.every(([, s]) => !/relay\.send|PET_URL|fetch\(|WebSocket/.test(s)), 'src/den/: 0 relay, 0 Worker / D1, 0 fetch');
// Đổi tên 04/11: chữ người dùng thấy là "Thiên Cảnh Đài" / "Chính Đài" / "4 am", không còn "Đảo Đền", "đảo am", "đảo chính", "4 đảo" ngoài chú thích
{ const code = (t) => t.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).map((l) => { const k = l.indexOf(' // '); return k >= 0 && (l.slice(0, k).match(/['"`]/g) || []).length % 2 === 0 ? l.slice(0, k) : l; }).join('\n');
  const bad2 = [...SRC.map(([f, s]) => [`src/den/${f}`, s]), ['src/main.js', readFileSync(path.join(ROOT, 'src/main.js'), 'utf8')], ['index.html', readFileSync(path.join(ROOT, 'index.html'), 'utf8')]].filter(([, s]) => /Đảo Đền|Đảo đền|đảo am|đảo chính|4 đảo|Đền An Lành →/.test(code(s))).map(([f]) => f);
  ok(bad2.length === 0, `không còn chữ "Đảo Đền / đảo am / đảo chính / 4 đảo" trong chuỗi hiển thị${bad2.length ? ': ' + bad2.join(', ') : ''}`); }
ok(!/onUpdate\(\s*['"`]den:/.test(readFileSync(path.join(ROOT, 'src/main.js'), 'utf8')), "main.js không onUpdate('den:…')");
// chú thích `//` chèn giữa dòng nuốt mất code phía sau (openCard mất `const b = BAC[qq.bac]`, yard.js mất vòng khóm tre). Dò mọi file nhánh đền đụng tới.
{ const files = [...SRC.map(([f, t]) => [`src/den/${f}`, t]), ...['src/pet/yard.js', 'src/pet/garden.js', 'src/nav.js', 'src/main.js', 'src/css/den.css.js', 'convex/den.js'].map((f) => [f, readFileSync(path.join(ROOT, f), 'utf8')])];
  const eaten = []; for (const [f, t] of files) t.split('\n').forEach((l, i) => { const k = l.indexOf(' // '); if (k < 0 || /['"`]/.test(l.slice(0, k).replace(/'[^']*'|"[^"]*"|`[^`]*`/g, '')) ) return; const tail = l.slice(k + 4); if ((/\b(const|let|var)\s+[\w{[]+\s*=/.test(tail) || /\bfor \((const|let)\b/.test(tail) || /(^|[;:)]\s)(if \(|return\b|await\b)/.test(tail)) && /[;{]\s*$|\)\s*;/.test(tail)) eaten.push(`${f}:${i + 1}`); });
  ok(eaten.length === 0, `không có code bị chú thích // cùng dòng nuốt mất${eaten.length ? ': ' + eaten.join(', ') : ''}`);
  const yard = readFileSync(path.join(ROOT, 'src/pet/yard.js'), 'utf8'); ok(/G\.z1 - 7\.4\]\]\) for \(let k = 0; k < 6; k\+\+\)/.test(yard), 'yard.js: vòng khóm tre còn nguyên (không bị chú thích nuốt)'); }
// ---------- 4) Ngân sách cảnh: tam giác / lệnh vẽ (three thật, tiến trình con) ----------
let B = null; try { B = JSON.parse(execSync(`node ${JSON.stringify(path.join(ROOT, 'scripts/count-den-tris.mjs'))}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { console.log('(bỏ qua đếm tam giác: cần three trong node_modules, vd. symlink tạm node_modules/three)'); }
if (B && B.rev !== '160') { console.log(`(bỏ qua đếm tam giác: node_modules/three là r${B.rev}, cần r160 như CDN prod; r180 đếm thấp hơn ≈ 2.220)`); B = null; }
if (B) { ok(B.full.staticTris <= 64500 && B.full.draws <= 21, `cảnh đền khu tĩnh ${B.full.staticTris} tam giác ≤ 64.500 đếm node r160 (vận hành nâng MỘT lần 05/11 cho bàn lô tô, lần cuối; trước 64.000 đợt 2 04/11), ${B.full.draws} lệnh vẽ ≤ 21 (mây ${B.full.clouds}, sương ${B.full.haze} tấm)`);
  // 🌌 Am Bình An kiểu thiên hà (thiết kế thay-xem): tổng tam giác (tĩnh + thiên hà) GIẢM ≥ 700 so với trước thiên hà (61.700 r180 = 63.920 r160), thiên hà ≤ 7 lệnh vẽ (Points / Line tính), cầu thạch anh không chặn lối
  ok(B.full.tris <= 64500 && B.full.gDraws >= 1 && B.full.gDraws <= 7 && B.full.draws + B.full.gDraws <= 28, `thiên hà: tổng ${B.full.tris} tam giác ≤ 64.500 r160 (trần nâng một lần 05/11 cho bàn lô tô; 63.200 trước cây bồ đề v2 +≈ 860; thiên hà ${B.full.gTris}), ${B.full.gDraws} lệnh vẽ ≤ 7 (khu ${B.full.draws} + ${B.full.gDraws} ≤ 28 khi am trong khung)`);
  ok(B.weak.gDraws >= 1 && B.weak.gDraws <= 4 && B.weak.gTris < B.full.gTris, `thiên hà máy yếu: ${B.weak.gDraws} lệnh vẽ ≤ 4, ${B.weak.gTris} tam giác (bỏ vòm + tinh vân, hành tinh đứng yên)`);
  ok(B.full.galClear != null && B.full.galClear >= 1.2, `thạch anh tím cách đầu lối cầu / bàn / 3 chỗ / thầy ≥ 1,2 m (đo ${B.full.galClear} m)`);
  ok(B.weak.tris < B.full.tris && B.weak.draws <= B.full.draws && B.weak.haze === 40, `máy yếu: ${B.weak.tris} tam giác, ${B.weak.draws} lệnh vẽ (20 cụm mây đứng yên, 40 tấm sương, bỏ bụi hoa)`);
  ok(B.full.seats === 0 && B.full.thaySeats === 1 && B.full.thay && B.full.coSeats === 9 && B.full.amTables === 4 && B.full.bangs === 1, `Am Bình An: góc Thầy xem (1 bồ đoàn khách, thầy nướng vào cảnh); 3 bàn cờ × 3 chỗ (2 chơi + 1 xem) = ${B.full.coSeats}; 4 chỗ bàn (amTables); MỘT bảng lịch ở Chính Đài (${B.full.bangs})`); }
{ const src = readFileSync(path.join(ROOT, 'src/den/thay/thienha.js'), 'utf8'), den = readFileSync(path.join(ROOT, 'src/den/index.js'), 'utf8');
  ok(!/TextureLoader|fetch\(|https?:\/\/|new Image|ShaderMaterial|onBeforeCompile/.test(src.replace(/\/\/.*$/gm, '')), 'thiên hà: không tải texture ngoài, không shader tuỳ biến (canvas + hình học, vật liệu MeshBasic)');
  ok(/intersectsSphere\(sph\)/.test(src) && /gal\?\.update\(t, dt, frustum\)/.test(den) && /g\.visible = false;/.test(src), 'thiên hà: chỉ vẽ + chạy khi am trong khung hình (cull cầu bao), mặc định ẩn');
  ok(/if \(!weak\) \{\s*const sky/.test(src) && /if \(!weak\) \{\s*const nt/.test(src) && /if \(weak\) return;/.test(src), 'thiên hà: máy yếu bỏ vòm + tinh vân, hành tinh đứng yên');
  ok((src.match(/♈♉♊♋♌♍♎♏♐♑♒♓/g) || []).length === 1 && /ch \+ '\\uFE0E'/.test(src), '12 cung hoàng đạo ♈…♓ kèm U+FE0E (ép dạng chữ, không thành emoji Win / Mac)');
  ok(/'#7c3aed', t: '🌌 Am Bình An · Thầy xem', f: 'gd', roof: '#312e81'/.test(den) && /I\.k === 'ba' \? '#4b4a78'/.test(den), 'Am Bình An: màu am tím #7c3aed, mái chàm #312e81, cỏ tím than, nhãn "🌌 Am Bình An · Thầy xem"'); }
console.log(bad ? `✗ ${bad} mục sai` : `✓ Thiên Cảnh Đài: tất cả đạt (index ${kb(sizes.index)}, que ${kb(sizes.que)}, gate ${kb(sizes.gate)}, lịch ${kb(sizes.lich)}, thầy ${kb(sizes.thay)} gzip${B ? `, ${B.full.tris} tam giác / ${B.full.draws} lệnh vẽ` : ''})`);
process.exit(bad ? 1 : 0);
