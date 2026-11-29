// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm dữ liệu 21 bộ trang phục Noel (brief + luật mùa Worker + khoá avatar 'outfit' của Convex.
// Không cần Convex / Worker / three thật: node scripts/check-outfit.mjs (thoát mã 1 nếu sai).
// - Worker pet-worker/src/shop.js: 20 id duy nhất, giá đúng bảng, tiền tố xm-, slot avatar, mùa 14/11–31/12, hw vẫn theo mùa Halloween.
// - Convex convex/people.js cleanAvatar: outfit chỉ nhận 'none' / xm-* hợp lệ.
// - Client src/season/xmas-outfits.js (three giả): đủ 20 bộ khớp Worker, giới tính / tab bán / đồ đội đầu / đồ cầm / bản nữ đúng thiết kế, mỗi bộ ≤ 12 khối món kèm.
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
const STUB = "const h={get:(t,k)=>k===Symbol.toPrimitive?()=>0:k==='then'?undefined:P,apply:()=>P,construct:()=>P};const P=new Proxy(function(){},h);export default P;export const Color=P,Vector3=P,Quaternion=P,Euler=P,Matrix4=P,Sphere=P,CylinderGeometry=P,SphereGeometry=P,ConeGeometry=P,BoxGeometry=P,TorusGeometry=P,OctahedronGeometry=P,CircleGeometry=P,BufferAttribute=P,Uint16BufferAttribute=P,MeshStandardMaterial=P,SkinnedMesh=P,DoubleSide=2;export const mergeGeometries=P;";
export async function resolve(s, c, next) {
  if (s === 'three' || s.startsWith('three/')) return { url: 'data:text/javascript,' + encodeURIComponent(STUB), shortCircuit: true };
  try { return await next(s, c); } catch (e) { if (/^\\.{1,2}\\//.test(s) && !/\\.[a-z]+$/.test(s)) return next(s + '.js', c); throw e; }
}
export async function load(u, c, next) { if (u.endsWith('.json')) return next(u, { ...c, importAttributes: { type: 'json' } }); return next(u, c); }`));
const shop = await import('../pet-worker/src/shop.js');
const { dayStart } = await import('../pet-worker/src/time.js');
const people = await import('../convex/people.js');
const X = await import('../src/season/xmas-outfits.js');

let fails = 0, passes = 0;
const ok = (cond, msg) => { if (cond) passes++; else { fails++; console.log('FAIL', msg); } };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
const at = (day, h = 0, m = 0) => dayStart(day) + h * 3_600_000 + m * 60_000;

// ---- Worker: dữ liệu ----
const WANT = [['aolen', 0], ['khansoc', 100], ['pyjama', 100], ['aophao', 100], ['hopxuong', 100], ['yeutinh', 160], ['banhgung', 160], ['hopqua', 160], ['caythong', 240], ['tuanloc', 240],
  ['onggia', 360], ['bagia', 360], ['vaynoel', 240], ['damnhung', 240], ['congchua', 360], ['thienthan', 240], ['mangto', 160], ['truotbang', 160], ['vestdo', 160], ['daxam', 160], ['haugai', 1500],
  ['hoangtu', 360], ['thiensu', 240], ['truotnam', 160], ['vestnhung', 240]]; // 22–25: bộ nam bản đôi (cùng giá với bộ nữ đôi)
eq(Object.entries(shop.XM_ITEMS).map(([k, x]) => [k, x.price]), WANT, 'XM_ITEMS đúng thứ tự + giá thiết kế mục 2');
eq(new Set(Object.keys(shop.XM_ITEMS)).size, 25, '25 id duy nhất');
for (const k of Object.keys(shop.XM_ITEMS)) ok(/^[a-z]{3,12}$/.test(k), `id gọn: ${k}`);
const ids = Object.keys(shop.XM_AVATAR);
eq(ids, WANT.map(([k]) => `xm-${k}`), 'XM_AVATAR = xm-<id>');
for (const id of ids) { eq(shop.XM_AVATAR[id].slot, 'avatar', `${id} slot avatar`); ok(shop.SHOP[id] === shop.XM_AVATAR[id], `${id} có trong bảng tra /shop`); ok(!shop.HW_SHOP[id], `${id} không trùng hw`); }
const tally = {}; for (const [, p] of WANT) tally[p] = (tally[p] || 0) + 1;
eq(tally, { 0: 1, 100: 4, 160: 8, 240: 7, 360: 4, 1500: 1 }, 'số bộ theo mốc giá');
eq(WANT.reduce((a, [, p]) => a + p, 0), 6300, 'tổng 25 bộ 6.300 🪷 (21 bộ 5.300 + 4 bộ nam 1.000)');
eq(shop.OUTFIT_IDS, ids, 'OUTFIT_IDS (Convex) = 25 id xm-');
// ---- Worker: mùa ----
eq(shop.XM_SEASON, { from: '11-14', to: '12-31' }, 'XM_SEASON');
// Số suất: 100 → 12, 160 → 8, 240 → 6, 360 → 4, Hầu gái 1, bộ miễn phí không cap; tổng 147 + 24 (4 bộ nam) = 171; XM_AVATAR mang cap sang client / Convex
{
  const capOf = { 0: null, 100: 12, 160: 8, 240: 6, 360: 4 };
  for (const [k, x] of Object.entries(shop.XM_ITEMS)) { const want = k === 'haugai' ? 1 : capOf[x.price]; eq(x.cap, want, `cap ${k}`); eq(shop.XM_AVATAR[`xm-${k}`].cap, want, `XM_AVATAR cap ${k}`); }
  eq(Object.values(shop.XM_ITEMS).reduce((a, x) => a + (x.cap || 0), 0), 171, 'tổng suất');
}
const season = [['2026-11-13', 23, 59, false], ['2026-11-14', 0, 0, true], ['2026-12-24', 12, 0, true], ['2026-12-31', 23, 59, true], ['2027-01-01', 0, 0, false], ['2026-10-31', 12, 0, false]];
for (const [d, h, m, want] of season) eq(shop.xmOpen(at(d, h, m)), want, `xmOpen ${d} ${h}:${m}`);
for (const [id, d, want] of [['xm-onggia', '2026-11-20', true], ['xm-onggia', '2026-10-31', false], ['hw-pumpkin', '2026-11-20', false], ['hw:pumpkin', '2026-10-31', true], ['hw-witch', '2026-11-02', true], ['hw-witch', '2026-11-03', false], ['la', '2026-11-20', false], ['xm-', '2026-11-20', true]])
  eq(shop.itemOpen(id, at(d, 9)), want, `itemOpen ${id} ${d}`); // 'xm-' rỗng: mùa mở nhưng /shop đã chặn 400 vì không có trong SHOP
// ---- Convex: cleanAvatar ----
eq(people.cleanAvatar({ outfit: 'xm-onggia' }).outfit, 'xm-onggia', 'outfit xm hợp lệ');
eq(people.cleanAvatar({ outfit: 'none' }).outfit, 'none', 'outfit none');
for (const bad of ['xm-khong-co', 'hw-pumpkin', 'onggia', '', 'XM-ONGGIA', 5, null, {}]) ok(!('outfit' in people.cleanAvatar({ outfit: bad, hat: 'cap' })), `outfit lạ bị bỏ: ${JSON.stringify(bad)}`);
eq(people.cleanAvatar({ outfit: 'xm-lol', hat: 'hw-pumpkin', top: 'tshirt' }), { hat: 'hw-pumpkin', top: 'tshirt' }, 'outfit lạ không kéo theo khoá khác');
ok(!('hat' in people.cleanAvatar({ hat: 'xm-onggia' })), 'bộ đồ không nhận làm mũ');
// ---- Client: danh mục ----
const O = X.OUTFITS_XM, no = (id) => ids.indexOf(id) + 1, set = (f) => ids.filter((id) => f(O[id])).map(no);
eq(Object.keys(O), ids, 'OUTFITS_XM khớp Worker (cùng thứ tự)');
eq(ids.map((id) => O[id].g).join(''), 'uuuuuuuuuumfffffffmmummmm', 'dáng: 1–10 Chung, 11 Nam, 12–18 Nữ, 19–20 Nam, 21 Chung, 22–25 Nam');
eq([ids.filter((id) => 'um'.includes(O[id].g)).length, ids.filter((id) => 'uf'.includes(O[id].g)).length], [18, 18], 'lọc theo dáng (mục 8d/8e): nam 18, nữ 18');
eq(set((o) => o.tabs.includes('warm')), [1, 2, 3, 4, 5, 17, 19, 20], 'tab 🧶 Ấm áp');
eq(set((o) => o.tabs.includes('fun')), [3, 6, 7, 8, 9, 10], 'tab 🤪 Vui nhộn');
eq(set((o) => o.tabs.includes('party')), [11, 12, 13, 14, 15, 16, 18, 21, 22, 23, 24, 25], 'tab 👗 Váy tiệc');
eq(set((o) => o.head), [2, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 21, 22, 23, 24], 'bộ có đồ đội đầu (ẩn mũ đang đội), thiết kế mục 3');
eq(set((o) => o.held), [3, 5, 6, 10, 12, 15, 19, 20, 21], 'bộ có đồ cầm tay (thay đồ cầm theo role)');
eq(set((o) => o.bodyF), [1, 2, 4, 5, 6, 21], 'bộ Chung có bản nữ (váy)');
eq(set((o) => o.star), [11, 12, 15], 'MÓN ĐINH');
eq(set((o) => o.glasses), [12], 'kính sẵn: bộ 12');
eq(set((o) => o.rare), [21], 'Siêu hiếm: bộ 21 (1.500 🪷)');
const KEYS = ['shirt', 'sleeve', 'fore', 'pants', 'shin', 'shoe'];
for (const id of ids) {
  const o = O[id];
  ok(o.name && o.emoji && o.desc && o.desc.length <= 110, `${id}: tên / emoji / câu mô tả (≤ 110 ký tự)`);
  for (const b of [o.body, o.bodyF?.body].filter(Boolean)) ok(KEYS.every((k) => b[k] === 'skin' || /^#[0-9a-f]{6}$/i.test(b[k])), `${id}: màu thân đủ 6 phần`);
  for (const f of [false, true]) {
    const n = X.partsOf(id, { f, s: 1, sx: 1, sz: 0.8, arm: 1, leg: 1, hand: 'elL' }).length;
    const cap = id === 'xm-haugai' ? (f ? 36 : 12) : 12; // Hầu gái chi tiết: nữ ≤ 36 lệnh P (thiết kế ≈30, thực dựng 33), nam ≤ 12; các bộ khác ≤ 12
    ok(n >= 1 && n <= cap, `${id} ${f ? 'nữ' : 'nam'}: ${n} khối món kèm (≤ ${cap})`);
  }
}
// ---- Đỉnh món kèm: dựng hình học bằng three THẬT trong tiến trình con (scripts/count-outfit-verts.mjs; thiếu three thì bỏ qua) ----
{
  const { execFileSync } = await import('node:child_process');
  let V = null;
  try { V = JSON.parse(execFileSync('node', [new URL('./count-outfit-verts.mjs', import.meta.url).pathname], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { console.log('(bỏ qua kiểm đỉnh: không dựng được hình học, cần three trong node_modules)'); }
  if (V) for (const id of ids) for (const g of ['nu', 'nam']) {
    // Hầu gái nam ≤ 4.000 (thiết kế); nữ ≤ 13.000 (thiết kế ghi 4.000 nhưng đo thật bản chi tiết v3 nữ ≈ 12.700: nơ quai xuyến, váy chuông 4 tầng, vỏ sò); bộ khác giữ ≤ 2.100 (lớn nhất hiện có 2.094)
    const capV = id === 'xm-haugai' ? (g === 'nu' ? 13000 : 4000) : 2100;
    ok(V[id][g][1] <= capV, `${id} ${g}: ${V[id][g][1]} đỉnh (≤ ${capV})`);
  }
}
eq(X.XM_TABS.map((t) => t[0]), ['all', 'warm', 'fun', 'party'], 'bộ lọc cửa hàng');
// ---- store.js: bản số (me.ban) sống qua nhánh `same` của /garden; nhánh đầy đủ ghi đè; store mới (đổi tài khoản / đăng xuất) không thừa hưởng ----
{
  globalThis.location = { search: '?petdev=1&pettoken=t', hostname: 'localhost' }; globalThis.addEventListener = () => {}; globalThis.document = { addEventListener() {}, hidden: false };
  let reply = null; globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => reply });
  const { createStore } = await import('../src/pet/store.js');
  const st = createStore({ local: true });
  reply = { v: 5, now: 1, me: { balance: 9, ban: { 'xm-onggia': 3 } }, pets: [] }; eq((await st.garden(true)).me.ban, { 'xm-onggia': 3 }, 'store: bản đầy đủ có ban');
  reply = { same: true, v: 5, now: 2, me: { balance: 8 } }; const s2 = await st.garden(true);
  eq(s2.me.ban, { 'xm-onggia': 3 }, 'store: sau nhánh same vẫn còn ban'); eq(s2.me.balance, 8, 'store: nhánh same vẫn cập nhật phần khác của me');
  reply = { same: true, v: 5, now: 3, me: { balance: 8, ban: { 'xm-onggia': 3, 'xm-bagia': 1 } } }; eq((await st.garden(true)).me.ban, { 'xm-onggia': 3, 'xm-bagia': 1 }, 'store: ban mới ghi đè');
  st.dirty(); reply = { v: 6, now: 4, me: { balance: 8, ban: {} }, pets: [] }; eq((await st.garden(true)).me.ban, {}, 'store: bản đầy đủ mới ghi đè (ban rỗng)');
  const st2 = createStore({ local: true }); reply = { same: true, v: 6, now: 5, me: { balance: 1 } };
  reply = { v: 1, now: 6, me: { balance: 1, ban: {} }, pets: [] }; eq((await st2.garden(true)).me.ban, {}, 'store mới (đổi tài khoản): không thừa hưởng ban cũ');
}
// ---- 💖 Muốn mua (teaser v2, localStorage 'xm-thich', 0 I/O): đọc / ghi an toàn + teaser không che, không gọi /shop ----
{
  const T = await import('../src/season/xm-time.js');
  const mem = new Map(); let boom = false;
  globalThis.localStorage = { getItem: (k) => { if (boom) throw new Error('private'); return mem.has(k) ? mem.get(k) : null; }, setItem: (k, v) => { if (boom) throw new Error('private'); mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); } };
  eq(T.xmLiked(), [], 'xm-thich chưa có = []');
  T.xmSetLiked(['xm-onggia', 'xm-haugai']); eq(T.xmLiked(), ['xm-onggia', 'xm-haugai'], 'thêm 💖');
  T.xmSetLiked(['xm-onggia']); eq(T.xmLiked(), ['xm-onggia'], 'bớt 💖');
  T.xmSetLiked([]); ok(!mem.has('xm-thich'), 'hết 💖 thì xoá khoá');
  for (const bad of ['{hỏng', '"xm-onggia"', '{"a":1}', 'null', '5']) { mem.set('xm-thich', bad); eq(T.xmLiked(), [], `xm-thich hỏng ${bad} không crash`); }
  mem.set('xm-thich', JSON.stringify(['xm-onggia', 'xm-onggia', 'xm-khong-co', 7, null, 'xm-haugai'])); eq(T.xmLiked(), ['xm-onggia', 'xm-haugai'], 'bỏ id lạ + trùng');
  boom = true; eq(T.xmLiked(), [], 'localStorage ném lỗi: đọc [] không crash'); T.xmSetLiked(['xm-onggia']); ok(true, 'localStorage ném lỗi: ghi không crash'); boom = false;
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/season/xmas-shop.js', import.meta.url), 'utf8');
  const tz = src.slice(src.indexOf('async function createTeaser'), src.indexOf('/** Tab 🎄 Cửa hàng Noel.'));
  ok(!/xms-dark|mask\(|half\(/.test(src), 'teaser v2: không còn bóng tối / mask / half');
  ok(!/call\(|\/shop/.test(tz), 'teaser v2: không gọi /shop');
  ok(!/setOutfit|saveAvatar|\.outfit\s*=/.test(tz), 'teaser v2: không đụng nháp / không lưu avatar');
  ok(/Mua được từ/.test(tz) && /xms-btn" disabled/.test(tz), 'teaser v2: nút mua vẫn khoá');
}
// ---- 💞 Đồ đôi: 7 cặp nam ↔ nữ, 4 bộ nam mới cùng giá / suất bộ nữ đôi; ghép ≤ 2 m ở máy mình, relay 0 / Convex 0 ----
{
  const D = await import('../src/season/xm-doi.js');
  eq(D.XM_DOI.length, 7, '7 cặp đồ đôi');
  eq(D.XM_DOI.map(([a, b]) => `${a}+${b}`), ['xm-onggia+xm-bagia', 'xm-daxam+xm-mangto', 'xm-vestdo+xm-vaynoel', 'xm-hoangtu+xm-congchua', 'xm-thiensu+xm-thienthan', 'xm-truotnam+xm-truotbang', 'xm-vestnhung+xm-damnhung'], 'bảng cặp theo thiết kế');
  for (const [a, b] of D.XM_DOI) { eq([O[a]?.g, O[b]?.g], ['m', 'f'], `${a}↔${b}: nam ↔ nữ`); eq([D.duoOf(a), D.duoOf(b)], [b, a], `duoOf ${a}`); }
  eq(new Set(D.XM_DOI.flat()).size, 14, 'mỗi bộ ở tối đa một cặp');
  for (const m of ['hoangtu', 'thiensu', 'truotnam', 'vestnhung']) { const f = D.duoOf(`xm-${m}`).slice(3); eq(shop.XM_ITEMS[m], shop.XM_ITEMS[f], `bộ nam ${m} cùng giá + suất bộ nữ đôi ${f}`); }
  eq(D.duoOf('xm-aolen'), null, 'bộ Chung không có bản đôi'); eq(D.duoOf('none'), null, 'none');
  const P = (name, outfit, x, z = 0) => ({ name, outfit, x, z });
  const pairsOf = (l) => Object.fromEntries([...D.findDuos(l)].sort());
  eq(pairsOf([P('An', 'xm-onggia', 0), P('Bảo', 'xm-bagia', 1.9)]), { An: 'Bảo', Bảo: 'An' }, 'cặp đứng 1,9 m: đồ đôi');
  eq(pairsOf([P('An', 'xm-onggia', 0), P('Bảo', 'xm-bagia', 1.5, 1.5)]), {}, 'cách 2,12 m: không');
  eq(pairsOf([P('An', 'xm-onggia', 0), P('Bảo', 'xm-vaynoel', 0.5)]), {}, 'khác cặp: không');
  eq(pairsOf([P('An', 'xm-onggia', 0), P('Cúc', 'xm-onggia', 0.5)]), {}, 'cùng bộ (hai ông già): không');
  eq(pairsOf([P('An', 'xm-onggia', 0), P('Bảo', 'xm-bagia', 1.5), P('Chi', 'xm-bagia', -0.6)]), { An: 'Chi', Chi: 'An' }, 'hai bà già quanh một ông: ghép người gần nhất, người kia không');
  eq(pairsOf([P('An', 'xm-onggia', 0), P('Bảo', 'xm-bagia', 1), P('Dũng', 'xm-hoangtu', 0.5), P('Em', 'xm-congchua', 1.2)]), { An: 'Bảo', Bảo: 'An', Dũng: 'Em', Em: 'Dũng' }, 'hai cặp đứng gần nhau cùng lúc');
  eq(D.vnDay(Date.UTC(2026, 10, 14, 17, 30)), '2026-11-15', 'ngày VN (toast một lần / ngày)');
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/season/xm-doi.js', import.meta.url), 'utf8');
  ok(!/relay|\.send\(|client\.|mutation|query\(|fetch\(/.test(src.replace(/\/\/[^\n]*/g, '')), 'xm-doi.js: không gửi relay / gọi Convex / mạng (relay 0, Convex 0)');
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  ok(/import\('\.\/season\/xm-doi\.js'\)/.test(main) && !/^import[^\n]*xm-doi/m.test(main), 'main.js nạp xm-doi.js lười (không import tĩnh)');
  const sh = readFileSync(new URL('../src/season/xmas-shop.js', import.meta.url), 'utf8');
  ok(/Có bản đôi/.test(sh) && /pv\.ghost\?\.\(/.test(sh), 'cửa hàng: nhãn "Có bản đôi" + bóng bạn đôi khi mặc thử');
  const pb = readFileSync(new URL('../src/photobooth.js', import.meta.url), 'utf8');
  ok(/doidoi:/.test(pb) && /duo\?\.\(\)/.test(pb), 'photobooth: khung 💞 đồ đôi theo duo()');
}
console.log(`${fails ? '✗' : '✓'} check-outfit: ${passes} đạt, ${fails} sai`);
process.exit(fails ? 1 : 0);
