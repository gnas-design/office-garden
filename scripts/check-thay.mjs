// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm 🔮 Thầy xem v2, brief dev; Cảm ơn thầy: +
// node scripts/check-thay.mjs [-v]  (không mạng, DOM giả tối thiểu)
// 1) Bộ tính src/den/thay/thayxem.js (từ mockups/den/lich/thayxem.test.mjs, đạt hết): Meeus Trăng / Mặt Trời / giờ sao 12.a / Sao Kim 33.a, Cung Mọc nằm đúng chân trời đông,
//    pha trăng, 12 cung, số chủ đạo 11 / 33, bỏ dấu, Y, linh hồn + nhân cách = biểu đạt, đỉnh cao / thử thách / mũi tên, giờ chuẩn miền Nam 1959–1975 (UTC+8), 63 tỉnh thành.
// 2 Lời thầy loi.js + 2 bộ nội dung so-chi-tiet.js / sao-chi-tiet.js: đủ mục, không câu doạ, không còn dòng "chỉ để vui, tham khảo".
// 3) ket-qua.js: 3 người mẫu (có giờ + nơi sinh / không giờ / sinh miền Nam 1970 → UTC+8) render đủ 2 cột × 4 cụm, 12 lá, không undefined / NaN; độ hợp; ❔ Căn cứ.
// 4) ui.js (hàm thuần): form v2 (họ / tên đệm + tên / giờ / "không nhớ giờ" / 63 nơi sinh + nước ngoài), 3 lượt / ngày, ≤ 2 người đã lưu; chỉ localStorage.
// 5) Convex convex/thay.js (ctx giả) theo 14 điều bảo mật: công tắc trước requireUser, token, làm sạch lời (XSS, U+202E, ZWJ × 5000, Zalgo, 3.000 ký tự), emo lạ,
//    1 lần / ngày + sửa ≤ 3 cách ≥ 10 s, hide chỉ admin, ẩn lọc ở máy chủ, không trả email, take(200), adminRemove xoá dòng.
// 6) Client sổ cảm ơn: chỉ textContent (không innerHTML), không onUpdate, lá số không gửi đi đâu.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { register } from 'node:module';
// convex/*.js import './_generated/server' (không đuôi .js) và 'convex/values': thêm đuôi .js cho đường dẫn tương đối (như check-den)
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { try { return await next(s, c); } catch (e) { if (/^\\.{1,2}\\//.test(s) && !/\\.[a-z]+$/.test(s)) return next(s + '.js', c); throw e; } }
export async function load(u, c, next) { if (u.endsWith('.json')) return next(u, { ...c, importAttributes: { type: 'json' } }); return next(u, c); }`));
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const verbose = process.argv.includes('-v');
let bad = 0;
const ok = (cond, msg) => { if (!cond) bad++; if (!cond || verbose) console.log(`${cond ? '✓' : '✗'} ${msg}`); };
const tryOk = (fn, msg) => { try { fn(); ok(true, msg); } catch (e) { ok(false, `${msg}: ${e.message}`); } };
const src = (f) => readFileSync(path.join(ROOT, f), 'utf8');
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

// ---------- 1) Bộ tính ----------
const X = await import(path.join(ROOT, 'src/den/thay/thayxem.js'));
const near = (a, b, tol, msg) => assert.ok(Math.abs(((a - b + 540) % 360) - 180) <= tol, `${msg}: ${a} vs ${b}`);
tryOk(() => { near(X.lonAt(1992, 4, 12, 7).moon, 133.1627, 0.3, 'Trăng Meeus 47.a'); near(X.lonAt(1992, 10, 13, 7).sun, 199.906, 0.05, 'Mặt Trời Meeus 25.a'); }, 'Meeus: Trăng 12/04/1992 ≈ 133,16°, Mặt Trời 13/10/1992 ≈ 199,91°');
tryOk(() => { assert.equal(X.phaseOf(...Object.values(X.lonAt(2026, 11, 9, 12))).k, 0); assert.equal(X.phaseOf(...Object.values(X.lonAt(2026, 11, 24, 12))).k, 4); }, 'pha trăng: trăng non 09/11/2026, trăng tròn 24/11/2026');
tryOk(() => { for (const [d, m, s] of [[1, 4, 0], [5, 5, 1], [5, 6, 2], [5, 7, 3], [5, 8, 4], [5, 9, 5], [5, 10, 6], [5, 11, 7], [5, 12, 8], [5, 1, 9], [5, 2, 10], [5, 3, 11]]) assert.equal(X.chart({ d, m, y: 1995 }).sun, s, `cung ${d}/${m}`); }, '12 cung Mặt Trời theo mốc ngày');
tryOk(() => { assert.equal(X.lifePath(29, 11, 1987), 11); assert.equal(X.lifePath(22, 6, 1949), 33); assert.equal(X.lifePath(5, 10, 1990), 7); }, 'số chủ đạo: 29/11/1987 → 11, 22/6/1949 → 33, 5/10/1990 → 7');
tryOk(() => assert.equal(X.plain('Nguyễn Thị Thuỷ Đào'), 'NGUYEN THI THUY DAO'), 'bỏ dấu tiếng Việt, Đ → D');
tryOk(() => { for (const n of ['Nguyễn Minh An', 'Trần Thị Thuý Vy', 'Lê Hoàng Long', 'Phạm Huy Uyên']) assert.equal(X.reduce(X.soulUrge(n) + X.personality(n), false), X.reduce(X.expression(n), false), n); }, 'linh hồn + nhân cách = biểu đạt (rút gọn), cả tên có Y');
tryOk(() => assert.deepEqual([X.expression('Nguyễn Văn An'), X.soulUrge('Nguyễn Văn An'), X.personality('Nguyễn Văn An')], [3, 1, 11]), 'Nguyễn Văn An: 3 / 1 / 11 (cộng cả họ tên rồi rút gọn)');
tryOk(() => { assert.equal(X.soulUrge('Vy'), 7); assert.equal(X.soulUrge('Huy'), 3); }, 'Y: "Vy" nguyên âm, "Huy" phụ âm');
tryOk(() => assert.equal(X.personalYear(5, 10, 2026), 7), 'năm cá nhân 5/10 năm 2026 = 7');
tryOk(() => { let y = 1980; while (y < 2006 && !X.chart({ d: 23, m: 9, y }).sunCusp) y++; assert.ok(y < 2006); assert.equal(X.chart({ d: 23, m: 9, y: 1990, h: 23.5 }).sunCusp, null); }, 'ngày giáp ranh 23/9 không giờ: báo giáp ranh; có giờ thì không');
tryOk(() => assert.ok(Math.abs(X.gmst(2446895.5) - 197.693195) < 0.001), 'giờ sao Greenwich khớp Meeus 12.a (± 0,001°)');
tryOk(() => near(X.planets(1992, 12, 20, 7).kim, 313.081, 0.1, 'Sao Kim Meeus 33.a'), 'Sao Kim 20/12/1992 khớp Meeus 33.a (± 0,1°)');
tryOk(() => { const R = Math.PI / 180; for (const [y, m, D, h, lat, lon] of [[1990, 10, 5, 8.5, 21, 105.8], [1985, 3, 1, 22, 10.8, 106.7], [2000, 6, 15, 14, 16.1, 108.2], [1975, 1, 20, 3, 21, 105.8]]) {
  const A = X.angles(y, m, D, h, lat, lon), e = 23.44 * R, l = A.asc * R, ra = Math.atan2(Math.sin(l) * Math.cos(e), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l)), H = A.lst * R - ra;
  assert.ok(Math.abs(Math.asin(Math.sin(lat * R) * Math.sin(dec) + Math.cos(lat * R) * Math.cos(dec) * Math.cos(H)) / R) < 0.05 && Math.sin(H) < 0, `Cung Mọc ${y}-${m}-${D}`); } }, 'Cung Mọc: điểm mọc nằm đúng chân trời đông (độ cao ≈ 0°) ở 4 lá số mẫu');
tryOk(() => { assert.deepEqual(X.pinnacles(5, 10, 1990, 7).dinh, [6, 6, 3, 2]); assert.deepEqual(X.pinnacles(5, 10, 1990, 7).thu, [4, 4, 0, 0]); assert.deepEqual(X.grid(5, 10, 1990).co, ['159']); }, '4 đỉnh cao, 4 thử thách, mũi tên 1-5-9 (05/10/1990)');
tryOk(() => { assert.equal(X.tzVN(1970, 5, 1, 10.8), 8); assert.equal(X.tzVN(1970, 5, 1, 21), 7); assert.equal(X.tzVN(1976, 1, 1, 10.8), 7); assert.equal(X.tzVN(1958, 12, 31, 10.8), 7); }, 'giờ chuẩn: miền Nam 1959 → 13/06/1975 UTC+8, còn lại +7');
{ const ks = Object.keys(X.NOI_SINH), bad63 = ks.filter((k) => X.NOI_SINH[k] && !(X.NOI_SINH[k][0] > 8 && X.NOI_SINH[k][0] < 23.5 && X.NOI_SINH[k][1] > 102 && X.NOI_SINH[k][1] < 110));
  ok(ks.length === 64 && ks.filter((k) => X.NOI_SINH[k]).length === 63 && X.NOI_SINH[X.NOI_KHAC] === null && bad63.length === 0, `nơi sinh: 63 tỉnh thành (toạ độ trong Việt Nam) + "nước ngoài / khác"${bad63.length ? ': lỗi ' + bad63.join(', ') : ''}`); }

// ---------- 2) Lời thầy + nội dung ----------
const T = await import(path.join(ROOT, 'src/den/thay/loi.js'));
const S = await import(path.join(ROOT, 'src/den/thay/so-chi-tiet.js'));
const A = await import(path.join(ROOT, 'src/den/thay/sao-chi-tiet.js'));
const NUMS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 22, 33];
ok(NUMS.every((n) => T.LAT_SO[n]?.length >= 3) && T.LAT_CUNG.length === 12 && T.LAT_CUNG.every((r) => r.length >= 2) && ['ngay', 'linh', 'bieu', 'nhan', 'nam'].every((k) => T.LAT_LA[k]?.length) && T.LAT_TRANG.length && T.LAT_MOC.length && T.LAT_HIEM.length && T.MET.length && T.CHAO_KHACH.length && ['cao', 'vua', 'thap'].every((k) => T.HOP[k]?.length), 'loi.js v2: LAT_SO 12 × 3, LAT_CUNG 12 × 2, LAT_LA / TRANG / MOC / HIEM, MET, CHAO_KHACH, HOP');
ok(NUMS.every((n) => S.SO_CHI_TIET[n]?.tongQuan && S.SO_CHI_TIET[n].diemManh?.length && S.SO_CHI_TIET[n].loiKhuyen) && Array.from({ length: 31 }, (_, i) => S.NGAY_SINH[i + 1]).every(Boolean)
  && [S.LINH_HON, S.BIEU_DAT, S.NHAN_CACH, S.TRUONG_THANH, S.DINH_CAO].every((o) => NUMS.every((n) => typeof o[n] === 'string')) && [0, 1, 2, 3, 4, 5, 6, 7, 8].every((n) => S.THU_THACH[n]) && [13, 14, 16, 19].every((n) => S.NO_NGHIEP[n])
  && Object.keys(S.MUI_TEN).length === 8 && [1, 2, 3, 4, 5, 6, 7, 8, 9].every((n) => S.SO_O[n]?.thieu && S.SO_O[n].mot && S.SO_O[n].nhieu && S.NAM_CA_NHAN[n]?.chuDe && S.THANG_CA_NHAN[n] && S.NGAY_CA_NHAN[n]), 'thần số học: 12 số chủ đạo đủ mục, 31 ngày sinh, linh hồn / biểu đạt / nhân cách / trưởng thành / đỉnh cao × 12, thử thách 0–8, nợ nghiệp 4, 8 mũi tên, 9 ô, năm / tháng / ngày cá nhân');
ok([A.MAT_TROI, A.MAT_TRANG, A.CUNG_MOC, A.SAO_THUY, A.SAO_KIM, A.SAO_HOA, A.SAO_MOC, A.SAO_THO].every((a) => a.length === 12 && a.every(Boolean)) && Object.keys(A.NGUYEN_TO).length === 4 && Object.keys(A.TINH_CHAT).length === 3 && Object.keys(A.HOP_NGUYEN_TO).length === 10, 'chiêm tinh: Mặt Trời / Trăng / Mọc / Thuỷ / Kim / Hoả / Mộc / Thổ × 12, nguyên tố, tính chất, 10 cặp hợp');
ok(S.NGUON.filter((n) => n.docDuoc).length >= 20 && A.NGUON.filter((n) => n.docDuoc).length >= 20 && S.QUY_TAC.length >= 8 && A.DU_KIEN.length >= 8, `nguồn đọc trọn trang: thần số ${S.NGUON.filter((n) => n.docDuoc).length}, chiêm tinh ${A.NGUON.filter((n) => n.docDuoc).length}; QUY_TAC / DU_KIEN cho ❔ Căn cứ`);
{ const txt = JSON.stringify([T, S.SO_CHI_TIET, S.NGAY_SINH, S.LINH_HON, S.THU_THACH, S.NO_NGHIEP, A.MAT_TROI, A.MAT_TRANG, A.CUNG_MOC, A.SAO_KIM, A.SAO_HOA, A.SAO_THO]).toLowerCase(), scary = ['xui', 'tai hoạ', 'tai họa', 'chết', 'tai nạn', 'phá sản'].filter((w) => txt.includes(w)); ok(scary.length === 0, `lời thầy / nội dung không có chữ doạ${scary.length ? ': ' + scary.join(', ') : ''}`); }
{ const all = ['src/den/thay/ui.js', 'src/den/thay/ket-qua.js', 'src/den/thay/anh.js', 'src/den/thay/loi.js', 'src/den/thay/so-chi-tiet.js', 'src/den/thay/sao-chi-tiet.js', 'src/den/thay/cam-on-ui.js'].map(src).join('\n');
  ok(!/tham khảo|để vui/i.test(all), 'không còn dòng "chỉ để vui, tham khảo" ở form / kết quả / ảnh lưu / nội dung ()'); }

// ---------- 3) ket-qua.js ----------
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.location = { hostname: 'x', search: '' };
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {}; globalThis.window ??= globalThis; globalThis.document ??= { hidden: false, addEventListener() {}, createElement: () => ({ style: {} }) };
const K = await import(path.join(ROOT, 'src/den/thay/ket-qua.js'));
const N = { d: 4, m: 11, y: 2026 };
const MAU = [['có giờ + nơi sinh', { ten: 'Nguyễn Minh An', d: 5, m: 10, y: 1990, h: 8.5, noi: 'Hà Nội', lat: 21, lon: 105.8 }], ['không giờ, không tên', { d: 23, m: 9, y: 1990 }], ['miền Nam 1970', { ten: 'Trần Thị Thuý Vy', d: 1, m: 5, y: 1970, h: 22, noi: 'TP. Hồ Chí Minh', lat: 10.8, lon: 106.7 }]];
for (const [t, p] of MAU) {
  const R = K.reading(p, N), h = K.soHtml(R) + K.saoHtml(R), cs = K.cards(R, 'seed');
  ok(!/undefined|NaN|\bnull\b|\[object/.test(h) && K.SO_NAV.every(([id]) => h.includes(`data-sec="${id}"`)) && K.SAO_NAV.every(([id]) => h.includes(`data-sec="${id}"`)) && cs.length === 12 && cs.every((c) => c.say && c.lb && c.big != null) && cs.filter((c) => c.side === 'so').length === 6,
    `${t}: 2 cột × 4 cụm, 12 lá (6 + 6) có câu thầy, không undefined / NaN (${(h.length / 1024).toFixed(0)} KB chữ)`);
}
{ const R = K.reading(MAU[0][1], N); ok(R.so.lp === 7 && R.sao.sun === 6 && R.sao.moon === 0 && R.sao.asc === 7 && R.sao.tz === 7, 'mẫu Nguyễn Minh An 05/10/1990 08:30 Hà Nội: chủ đạo 7, Mặt Trời Thiên Bình, Trăng Bạch Dương, Cung Mọc Bọ Cạp (khớp ảnh 57)'); }
{ const R = K.reading(MAU[1][1], N), h = K.saoHtml(R) + K.soHtml(R); ok(R.sao.asc == null && /cần giờ sinh/.test(h) && /Cho thầy họ tên khai sinh/.test(h) && (R.sao.cusp ? /giáp ranh/.test(h) : true), 'không giờ, không tên: Cung Mọc "cần giờ sinh", số tên "cho thầy họ tên", giáp ranh nếu có'); }
{ const R = K.reading(MAU[2][1], N); ok(R.sao.tz === 8 && /UTC\+8/.test(K.saoHtml(R)), 'sinh TP.HCM 1970: giờ chuẩn UTC+8 (ghi trong bản đồ sao)'); }
{ const R = K.reading({ ...MAU[0][1], h: 8.5, tz: 8 }, N), R7 = K.reading(MAU[0][1], N); ok(Math.abs(R.sao.an.asc - R7.sao.an.asc) > 5, 'đổi múi giờ (UTC+8 so với +7) làm Cung Mọc đổi đúng chiều (≈ 15°)'); }
{ const a = K.reading(MAU[0][1], N), b = K.reading({ ten: 'Trần Ngọc Lan', d: 14, m: 2, y: 1992 }, N), h = K.hop(a, b, 's'); ok(h.pct >= 40 && h.pct <= 96 && h.say && !/undefined|NaN/.test(K.hopHtml(a, b, h)), `độ hợp con ✕ Lan: ${h.pct}% (${h.ea} ✕ ${h.eb}), có lời thầy`); }
{ const c1 = K.canCuHtml('so'), c2 = K.canCuHtml('sao'); ok(/Quy tắc/.test(c1) && /Meeus/.test(c2) && /numerologist/i.test(c1) && /Cafe Astrology/.test(c2), '❔ Căn cứ: cách tính + quy tắc khi nguồn lệch + nguồn đã đọc, mỗi cột'); }
{ let n = 0; for (let i = 0; i < 2000; i++) if (K.isRare(`p${i}|2026-11-04`)) n++; ok(n > 60 && n < 140, `lá hiếm ≈ 1/20 (${n}/2000)`); }
{ const h = K.soHtml(K.reading({ ten: '<img src=x onerror=alert(1)>', d: 1, m: 1, y: 2000 }, N)); ok(!/<img/.test(h), 'tên người xem đi qua esc (không chèn thẻ)'); }

// ---------- 4) ui.js (hàm thuần) ----------
const U = await import(path.join(ROOT, 'src/den/thay/ui.js'));
{ const h = U.formHtml(null); ok(/🔒/.test(h) && /không gửi/.test(h) && /name="ho"/.test(h) && /name="ten"/.test(h) && /không nhớ giờ/.test(h) && /<select name="noi"/.test(h) && (h.match(/<option/g) || []).length === 65 && /Xin thầy lật bài/.test(h), 'form v2: họ / tên đệm + tên / ngày / giờ:phút + "không nhớ giờ" / 63 nơi sinh + nước ngoài, dòng riêng tư 🔒'); }
ok(U.parseForm({ d: '31', m: '2', y: '1990' }) === null && U.parseForm({ d: '29', m: '2', y: '2000' })?.d === 29, 'kiểm ngày sinh: 31/2 sai, 29/2/2000 đúng');
{ const p = U.parseForm({ ho: 'Nguyễn', ten: ' Minh  An ', d: '5', m: '10', y: '1990', hh: '8', mm: '30', noi: 'Hà Nội' }); ok(p.ten === 'Nguyễn Minh An' && p.h === 8.5 && p.lat === 21 && p.lon === 105.8, 'họ + tên ghép, giờ 8:30 → 8,5, Hà Nội → toạ độ'); }
ok(U.parseForm({ d: '5', m: '10', y: '1990', hh: '8', khongGio: true }).h === undefined, '"không nhớ giờ": bỏ giờ');
{ const p = U.parseForm({ d: '5', m: '10', y: '1990', noi: X.NOI_KHAC, lat: '48,85', lon: '2.35', tz: '1' }); ok(p.lat === 48.9 && p.lon === 2.4 && p.tz === 1, 'nước ngoài: vĩ / kinh độ (làm tròn 0,1°) + múi giờ'); }
{ store.clear(); U.saveInfo({ d: 5, m: 10, y: 1990, ten: 'An' }); ok(JSON.parse(store.get('den-thay')).y === 1990 && U.loadInfo().ten === 'An', "lưu localStorage['den-thay']"); U.clearInfo(); ok(!store.has('den-thay') && U.loadInfo() === null, 'xoá thông tin: hết khoá'); }
{ store.clear(); ok(U.useTurn('a') && U.useTurn('b') && U.useTurn('a') && U.useTurn('c') && !U.useTurn('d') && U.useTurn('b') && U.turnsLeft() === 0, '3 lượt / ngày: xem lại người đã xem không tốn lượt, lượt 4 bị chặn'); }
{ store.clear(); U.saveOthers([{ d: 1, m: 1, y: 2000 }, { d: 2, m: 2, y: 2001 }, { d: 3, m: 3, y: 2002 }]); ok(U.loadOthers().length === 2, 'người đã lưu: tối đa 2'); }
{ const s = noComments(src('src/den/thay/ui.js')) + noComments(src('src/den/thay/ket-qua.js')) + noComments(src('src/den/thay/anh.js')) + noComments(src('src/den/thay/thayxem.js')) + noComments(src('src/den/thay/nhac.js'));
  ok(!/fetch\(|WebSocket|relay|sendBeacon|XMLHttpRequest|client\.(query|mutation)/.test(s), 'lá số: 0 fetch / relay / Convex trong màn xem, ket-qua, ảnh lưu, nhạc (chỉ cam-on.js gọi Convex cho lời cảm ơn)');
  ok(!/Lá của ngày|laNgay|'nay', '📅/.test(s), 'Thầy xem không có "Lá của ngày" / tab Hôm nay (chỉ ở đền chính)');
  ok(/nhac\.stop\(\)/.test(s) && /gain: GAIN/.test(s) && /GAIN = 0\.12/.test(s), 'nhạc bát nhỏ master 0,12, tắt khi đóng màn'); }

// ---------- 5) Convex convex/thay.js (ctx giả) ----------
const C = await import(path.join(ROOT, 'convex/thay.js'));
const TX = await import(path.join(ROOT, 'convex/lib/thaytext.js'));
const { vnDay } = await import(path.join(ROOT, 'convex/lib/gymcore.js'));
const ADMIN = JSON.parse(src('team.config.json')).admins[0];
const mkCtx = () => {
  const Tb = { sessions: [{ _id: 's1', token: 'tkA', email: 'qa-a@example.com', name: 'QA A', expiresAt: Date.now() + 864e6 }, { _id: 's2', token: 'tkB', email: 'qa-b@example.com', name: 'QA B', expiresAt: Date.now() + 864e6 }, { _id: 's3', token: 'tkAd', email: ADMIN, name: 'chủ sản phẩm', expiresAt: Date.now() + 864e6 }], thayThanks: [], settings: [], settingsText: [] };
  const st = { reads: 0, writes: 0, take: null, collect: 0 }; let n = 0;
  const q = (t) => { const mk = (eqs) => { const rows = () => { st.reads++; return Tb[t].filter((r) => eqs.every(([k, v]) => r[k] === v)); };
    return { unique: async () => { const r = rows(); if (r.length > 1) throw new Error('unique: nhiều dòng'); return r[0] ?? null; }, first: async () => rows()[0] ?? null, take: async (k) => { st.take = k; return rows().slice(0, k); }, collect: async () => { st.collect++; return rows(); } }; };
    return { withIndex: (_n, f) => { const eqs = []; const b = { eq: (k, v) => { eqs.push([k, v]); return b; } }; f(b); return mk(eqs); }, ...mk([]) }; };
  const db = { query: q, get: async (id) => { st.reads++; return Tb.thayThanks.find((r) => r._id === id) ?? null; },
    insert: async (t, doc) => { st.writes++; const _id = `${t}${++n}`; Tb[t].push({ _id, ...doc }); return _id; },
    patch: async (id, doc) => { st.writes++; for (const k of Object.keys(Tb)) { const r = Tb[k].find((x) => x._id === id); if (r) Object.assign(r, doc); } },
    delete: async (id) => { st.writes++; for (const k of Object.keys(Tb)) Tb[k] = Tb[k].filter((x) => x._id !== id); } };
  return { ctx: { db }, st, Tb };
};
const throws = async (f) => { try { await f(); return false; } catch { return true; } };
const today = vnDay(Date.now());
// làm sạch lời (hàm thuần)
{ const c = TX.cleanText;
  ok(c('<img src=x onerror=alert(1)>') === '<img src=x onerror=alert(1)>', 'làm sạch: <img onerror> giữ nguyên chữ (client hiện bằng textContent)');
  ok(c('a‮b‭c⁦d⁩e؜f‎g') === 'abcdefg', 'làm sạch: bỏ ký tự đảo chiều U+202E / 202D / 2066–2069 / 061C / 200E');
  ok(c('x' + '‍'.repeat(5000)) === null, 'làm sạch: ZWJ × 5000 (> 2.000 ký tự) bị từ chối trước mọi xử lý');
  ok(c('x' + '‍'.repeat(1500) + 'y') === 'xy', 'làm sạch: ZWJ / zero-width (Cf) bị bỏ');
  ok(c('Z' + '̀́̂̃̄̅̆'.repeat(5) + 'a') === 'Z̀́̂a', 'làm sạch: Zalgo, tối đa 3 dấu kết hợp mỗi ký tự gốc');
  ok(Array.from(c('🙏'.repeat(200))).length === 120 && c('a'.repeat(500)).length === 120, 'làm sạch: cắt 120 code point (không cắt đôi emoji)');
  ok(c('dòng 1\n\n\tdòng 2  ') === 'dòng 1 dòng 2' && c('  ') === '' && c(5) === null && c('x'.repeat(2001)) === null, 'làm sạch: xuống dòng / tab → 1 dấu cách, trim; không phải chuỗi / > 2.000 ký tự: từ chối');
  ok(c('Café') === 'Café', 'làm sạch: NFC'); }
// công tắc trước requireUser
{ const { ctx, st } = mkCtx(); process.env.THAY_THANKS_OFF = '1';
  const rs = [await C.thankHandler(ctx, { token: 'x', emo: '🙏' }), await C.wallHandler(ctx, { token: 'x', day: today }), await C.clearHandler(ctx, { token: 'x' }), await C.hideHandler(ctx, { token: 'x', id: 'z', hidden: true })];
  ok(rs.every((r) => r.off === true) && st.reads === 0 && st.writes === 0, 'THAY_THANKS_OFF=1: cả 4 hàm trả { off: true }, 0 đọc / 0 ghi (kể cả không token)');
  process.env.THAY_THANKS_OFF = 'off'; ok(!C.thayOff(), 'THAY_THANKS_OFF=off nghĩa là bật lại'); delete process.env.THAY_THANKS_OFF; }
// không token / token sai
{ const { ctx, st } = mkCtx(); ok(await throws(() => C.wallHandler(ctx, { token: '', day: today })) && await throws(() => C.thankHandler(ctx, { token: 'sai', emo: '🙏', text: 'x' })) && await throws(() => C.hideHandler(ctx, { token: undefined, id: 'z', hidden: true })) && await throws(() => C.clearHandler(ctx, { token: 'sai' })) && st.writes === 0, 'không token / token sai: cả 4 hàm (kể cả wall) bị từ chối, 0 ghi'); }
// emo lạ, day lệch, lời quá dài
{ const { ctx, st } = mkCtx(); let n = 0; for (const emo of ['🔥', '', '🙏🙏', '<b>', null, 1]) if (await throws(() => C.thankHandler(ctx, { token: 'tkA', emo, text: '' }))) n++;
  ok(n === 6 && st.writes === 0, 'emo ngoài 6 biểu tượng: bị từ chối, 0 ghi');
  ok(await throws(() => C.wallHandler(ctx, { token: 'tkA', day: today + 5 })) && await throws(() => C.wallHandler(ctx, { token: 'tkA', day: 1.5 })) && !(await throws(() => C.wallHandler(ctx, { token: 'tkA', day: today - 1 }))), 'wall: day lệch 5 / không nguyên bị từ chối, lệch 1 được');
  ok(await throws(() => C.thankHandler(ctx, { token: 'tkA', emo: '🙏', text: 'x'.repeat(3000) })) && st.writes === 0, 'lời 3.000 ký tự: bị từ chối'); }
// 1 lần / ngày + sửa ≤ 3, cách ≥ 10 s; trả số người; không trả email
{ const { ctx, st, Tb } = mkCtx(); const real = Date.now; let now = real(); Date.now = () => now;
  try {
    const b1 = await C.thankHandler(ctx, { token: 'tkB', emo: '🍵', text: 'Cảm ơn thầy' });
    const a1 = await C.thankHandler(ctx, { token: 'tkA', emo: '💗', text: 'Thầy nói đúng quá <img src=x onerror=alert(1)>‮' });
    ok(b1.people === 1 && !b1.edit && a1.people === 2 && a1.times === 2 && !a1.edit && a1.first && Tb.thayThanks.length === 2 && Tb.thayThanks[1].text === 'Thầy nói đúng quá <img src=x onerror=alert(1)>', 'cảm ơn lần đầu: tạo 1 dòng, trả "người thứ N", lời đã làm sạch ở máy chủ');
    ok(await throws(() => C.thankHandler(ctx, { token: 'tkA', emo: '✨', text: 'sửa' })), 'sửa < 10 s sau lần trước: bị chặn');
    let eds = 0; for (let i = 0; i < 3; i++) { now += 11_000; const r = await C.thankHandler(ctx, { token: 'tkA', emo: '✨', text: `sửa ${i}` }); if (r.edit && r.n === 1) eds++; }
    now += 11_000; const blocked = await throws(() => C.thankHandler(ctx, { token: 'tkA', emo: '🙏', text: 'lần 5' }));
    now += 11_000; const clr = await throws(() => C.clearHandler(ctx, { token: 'tkA' }));
    ok(eds === 3 && blocked && clr && Tb.thayThanks.filter((r) => r.email === 'qa-a@example.com').length === 1 && Tb.thayThanks.find((r) => r.email === 'qa-a@example.com').n === 1, 'lần 2–4 cùng ngày là sửa (không cộng n), lần 5 bị chặn, xoá lời cũng tính là sửa');
    const w = await C.wallHandler(ctx, { token: 'tkB', day: today }), js = JSON.stringify(w);
    ok(w.people === 2 && w.times === 2 && w.today === 2 && w.emo['✨'] === 1 && w.emo['🍵'] === 1 && w.list.length === 2 && w.list[0].name === 'QA A' && w.list.find((r) => r.name === 'QA B').mine && !/@|email/.test(js) && typeof w.list[0].at === 'number', 'wall: số người / lượt / hôm nay / đếm emoji, mới nhất trước, mine do máy chủ tính, KHÔNG có "@" / email, trả `at`');
    ok(st.take === 200 && st.collect === 0, 'đọc sổ có trần take(200), không .collect()');
    // ngày mới: cảm ơn tiếp → n + 1, ed về 0
    now += 864e5; const a2 = await C.thankHandler(ctx, { token: 'tkA', emo: '🙏', text: '' });
    ok(!a2.edit && a2.n === 2 && a2.times === 3 && Tb.thayThanks.length === 2, 'ngày mới: ghi đè dòng của mình (n = 2, mỗi người MỘT dòng)');
  } finally { Date.now = real; } }
// hide: chỉ admin, ẩn lọc ở máy chủ, ẩn dính
{ const { ctx, st, Tb } = mkCtx(); await C.thankHandler(ctx, { token: 'tkA', emo: '😂', text: 'lời A' }); await C.thankHandler(ctx, { token: 'tkB', emo: '🙏', text: 'lời B' });
  const id = Tb.thayThanks.find((r) => r.email === 'qa-a@example.com')._id, w0 = st.writes;
  ok(await throws(() => C.hideHandler(ctx, { token: 'tkB', id, hidden: true })) && st.writes === w0, 'tài khoản thường gọi hide: lỗi, 0 ghi');
  ok(await throws(() => C.hideHandler(ctx, { token: 'tkAd', id: 'khong-co', hidden: true })), 'hide dòng không có: lỗi');
  const r = await C.hideHandler(ctx, { token: 'tkAd', id, hidden: true });
  const wb = await C.wallHandler(ctx, { token: 'tkB', day: today }), wa = await C.wallHandler(ctx, { token: 'tkA', day: today }), wd = await C.wallHandler(ctx, { token: 'tkAd', day: today });
  ok(r.ok && wb.people === 2 && !wb.list.some((x) => x.text === 'lời A') && wa.list.find((x) => x.mine)?.hidden === true && wa.mine.hidden && wd.admin && wd.list.find((x) => x.text === 'lời A')?.hidden && !wb.admin, 'admin ẩn: B không nhận lời A (vẫn tính số người), A thấy lời mình "đang ẩn", admin thấy để bấm Hiện');
  const real = Date.now; Date.now = () => real() + 864e5; try { await C.thankHandler(ctx, { token: 'tkA', emo: '🙏', text: 'lời mới' }); } finally { Date.now = real; }
  ok(Tb.thayThanks.find((r2) => r2._id === id).hidden === true, 'ẩn dính: A viết lời ngày mới vẫn ẩn'); }
// auth:adminRemove xoá dòng sổ
{ const a = src('convex/auth.js'), i = a.indexOf('export const adminRemove'), body = a.slice(i, a.indexOf('});', i)); ok(/query\('thayThanks'\)\.withIndex\('by_email'/.test(body) && /ctx\.db\.delete\(thanks\._id\)/.test(body), 'auth:adminRemove xoá dòng thayThanks theo by_email'); }
{ const sch = src('convex/schema.js'); ok(/thayThanks: defineTable\(\{[\s\S]*?\}\)\.index\('by_email', \['email'\]\),/.test(sch), 'schema: bảng mới thayThanks, 1 index by_email'); }
{ const s = src('convex/thay.js'); ok(['thankHandler', 'clearHandler', 'hideHandler', 'wallHandler'].every((f) => { const b = s.slice(s.indexOf(`export async function ${f}`)); return /^[^\n]*\n\s*if \(thayOff\(\)\) return \{ off: true \};\n\s*const user = await requireUser/.test(b); }), 'thứ tự mỗi hàm: công tắc → requireUser (dòng đầu)');
  ok(/hide = mutation\(\{ args: \{ token: v\.string\(\), id: v\.id\('thayThanks'\), hidden: v\.boolean\(\) \}/.test(s) && /isAdmin\(user\.email\)\) throw[\s\S]*?ctx\.db\.get\(id\)/.test(s), 'hide: id là v.id(thayThanks), hidden v.boolean(), isAdmin kiểm trước khi đọc dòng'); }

// ---------- 6) Client sổ cảm ơn ----------
{ const cu = noComments(src('src/den/thay/cam-on-ui.js')), ca = noComments(src('src/den/thay/cam-on.js')), goc = noComments(src('src/den/thay/goc.js'));
  ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(cu) && /textContent/.test(cu), 'hộp cảm ơn + sổ: chỉ textContent (không innerHTML)');
  ok(!/onUpdate|useQuery|watchQuery/.test(ca + cu) && /client\.query\('thay:wall'/.test(ca) && /TTL = 5 \* 60 \* 1000/.test(ca), 'sổ: client.query một lần + cache 5 phút, không onUpdate');
  ok(/signEl\.textContent = `🙏 \$\{signN\} người cảm ơn thầy`/.test(goc) && !/signEl\.innerHTML/.test(goc), 'biển "🙏 N người cảm ơn thầy" trên đầu thầy: textContent');
  ok(/ta\.value = '';/.test(cu) && !/ta\.value = (?!'')/.test(cu), 'ô lời nhắn trống mặc định, không điền lá số'); }

console.log(bad ? `✗ ${bad} mục sai` : '✓ Thầy xem v2: tất cả đạt');
process.exit(bad ? 1 : 0);
