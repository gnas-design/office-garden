// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm 📅 "Hôm nay của bạn" + 4 bảng lịch tháng, brief dev: node scripts/check-lich.mjs [-v]
// 1) Bộ tính thuần src/den/lich/lich.js: Tết 2024 / 2025 / 2026 đúng ngày, 01/01/2000 Mậu Ngọ, tuổi theo năm âm (sinh trước Tết), mỗi tháng 11/2026 → 10/2027
//    mỗi bảng có ≥ 1 ngày Tốt trở lên, thẻ Hôm nay xác định theo người + ngày, sao 1–5, giờ đẹp trong Thìn → Dậu, xem chung (không tuổi) chạy.
// 2) Giao diện src/den/lich/ui.js render được (DOM giả): thẻ Hôm nay (bước chân, 4 mảng, nên / kiêng, dải quẻ, nút khoá Ngày mai), hộp chọn tuổi,
//    màn lịch 4 bảng (ngày âm, mức, tab xem chéo, nút nhắc, dòng "tham khảo"); khoá localStorage den-tuoi / den-nhac; nhắc hôm đó hiện 1 lần (nhac.js).
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const verbose = process.argv.includes('-v');
let bad = 0;
const ok = (cond, msg) => { if (!cond) bad++; if (!cond || verbose) console.log(`${cond ? '✓' : '✗'} ${msg}`); };
const tryOk = (fn, msg) => { try { fn(); ok(true, msg); } catch (e) { ok(false, `${msg}: ${e.message}`); } };

const L = await import(path.join(ROOT, 'src/den/lich/lich.js'));
tryOk(() => { for (const [d, m, y] of [[10, 2, 2024], [29, 1, 2025], [17, 2, 2026]]) { const r = L.lunar(d, m, y); assert.ok(r.d === 1 && r.m === 1 && r.y === y, `${d}/${m}/${y} → ${JSON.stringify(r)}`); } }, 'mùng 1 Tết 2024 / 2025 / 2026: 10/02, 29/01, 17/02');
tryOk(() => { const r = L.lunar(9, 2, 2024); assert.ok(r.m === 12 && r.y === 2023 && r.d >= 29, JSON.stringify(r)); }, 'ngày trước Tết 2024 vẫn thuộc tháng Chạp năm 2023');
tryOk(() => assert.equal(L.day(1, 1, 2000).canChi, 'Mậu Ngọ'), '01/01/2000 là ngày Mậu Ngọ');
tryOk(() => { assert.equal(L.day(9, 11, 2026).L.d, 1); assert.equal(L.day(9, 11, 2026).L.m, 10); }, '09/11/2026 là mùng 1 tháng 10 âm');
tryOk(() => { assert.equal(L.tuoiOf(5, 10, 1990), 6); assert.equal(L.tuoiOf(20, 1, 1990), 5); assert.equal(L.namCanChi(1990), 'Canh Ngọ'); }, 'tuổi: 05/10/1990 Ngọ; 20/01/1990 (trước Tết 27/01) Tỵ; 1990 = Canh Ngọ');
{ const miss = []; for (let i = 0; i < 12; i++) { const m = ((10 + i) % 12) + 1, y = 2026 + (10 + i >= 12 ? 1 : 0); for (const v of Object.keys(L.VIEC)) { const t = L.thang(v, m, y); if (!t.some((x) => x.lv >= 2)) miss.push(`${v} ${m}/${y}`); } }
  ok(miss.length === 0, `11/2026 → 10/2027: mỗi bảng mỗi tháng có ≥ 1 ngày Tốt trở lên${miss.length ? ': thiếu ' + miss.join(', ') : ''}`); }
{ const t = L.thang('toc', 11, 2026), c = [0, 0, 0, 0]; for (const x of t) c[x.lv]++; ok(t.length === 30 && c[3] >= 1 && c[0] >= 1, `tháng 11/2026 cắt tóc: ${c[3]} Rất tốt, ${c[2]} Tốt, ${c[1]} thường, ${c[0]} tránh`); }
tryOk(() => { const D = L.day(4, 11, 2026), a = L.homNay(D, 6, 'a@x', 'th'), b = L.homNay(D, 6, 'a@x', 'th'), g = L.homNay(D, null, 'a@x', null);
  assert.deepEqual(a, b); assert.ok(a.sao >= 1 && a.sao <= 5 && a.area.length === 4 && a.area.every((x) => x.sao >= 1 && x.sao <= 5)); assert.ok(['trái', 'phải'].includes(a.chan));
  assert.ok(a.gioTot.length >= 1 && a.gioTot.every((s) => /^(Thìn|Tỵ|Ngọ|Mùi|Thân|Dậu) /.test(s))); assert.equal(g.q.ten, ''); }, 'thẻ Hôm nay: xác định theo người + ngày, sao 1–5, 4 mảng, bước chân trái / phải, giờ đẹp Thìn → Dậu, xem chung chạy');
tryOk(() => { let lo = 9; for (let k = 0; k < 400; k++) { const D = L.day(1 + (k % 28), 1 + (k % 12), 2026 + (k % 3)); for (let c = 0; c < 12; c++) lo = Math.min(lo, L.homNay(D, c, 'u' + k, 'ha').sao); } assert.ok(lo >= 1); }, 'ngày xấu nhất vẫn ≥ 1 sao');

// ---------- 2) Giao diện (DOM giả) ----------
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.location = { hostname: 'x', search: '' };
const U = await import(path.join(ROOT, 'src/den/lich/ui.js'));
const Q = await import(path.join(ROOT, 'src/den/que.js'));
const D = L.day(4, 11, 2026);
{ const h = U.todayHtml({ D, tuoi: 6, who: 'a@x', qq: Q.queOf(1), Q, mode: 'que' }); ok(/HÔM NAY CỦA BẠN/.test(h) && /Bước chân/.test(h) && /Công việc/.test(h) && /Nên/.test(h) && /Kiêng/.test(h) && /Mở lá xăm/.test(h) && /Ngày mai thế nào/.test(h) && /Đổi tuổi/.test(h) && /tham khảo/.test(h) && !/undefined|NaN/.test(h), 'thẻ Hôm nay: bước chân, 4 mảng, nên / kiêng, dải quẻ + Mở lá xăm, Ngày mai 🔒, Đổi tuổi, "tham khảo"'); }
{ const ha = Q.QUE.find((q) => Q.BAC[q.bac].xau), h = U.todayHtml({ D, tuoi: null, who: 'a@x', qq: ha, Q, mode: 'que' }); ok(/Hoá giải/.test(h) && /xem chung/.test(h), 'quẻ Hạ: dải có 🔔 Hoá giải; không tuổi: chip "xem chung"'); }
{ const h = U.todayHtml({ D, tuoi: 6, who: 'a@x', qq: null, Q: null, mode: 'thay', extra: '🔢 Ngày cá nhân 4' }); ok(/Ngày cá nhân 4/.test(h) && /Chưa gieo quẻ/.test(h) && !/Đổi tuổi/.test(h), 'thẻ Hôm nay trong màn Thầy: dòng ngày cá nhân, chưa gieo thì nhắc lên đền, không nút Đổi tuổi'); }
{ const h = U.tuoiHtml(6); ok((h.match(/data-chi=/g) || []).length === 12 && /Bỏ qua, xem chung/.test(h) && /năm sinh/.test(h) && /trên máy/.test(h), 'hộp chọn tuổi: 12 con giáp, gõ năm sinh, Bỏ qua xem chung, dòng lưu trên máy'); }
for (const v of Object.keys(L.VIEC)) { const h = U.calHtml({ viec: v, m: 11, y: 2026, today: { d: 4, m: 11, y: 2026 }, sel: null });
  ok((h.match(/class="c lv/g) || []).length === 30 && /Nhắc tôi hôm đó/.test(h) && /Vì sao/.test(h) && (h.match(/data-tab=/g) || []).length === 4 && /tham khảo/.test(h) && /Hôm nay/.test(h) && !/undefined|NaN/.test(h), `lịch ${L.VIEC[v].ten}: 30 ô, chi tiết Vì sao, nút nhắc, 4 tab, "tham khảo"`); }
{ const h = U.calHtml({ viec: 'toc', m: 11, y: 2026, today: { d: 4, m: 11, y: 2026 }, sel: null }); ok(/>1\/10</.test(h) && /Đẹp nhất tới cuối tháng/.test(h), 'lịch: mùng 1 ghi "1/10" (đỏ), chip "Đẹp nhất tới cuối tháng"'); }
U.saveTuoi(4); ok(store.get('den-tuoi') === '4' && U.tuoiNow().chi === 4, "den-tuoi lưu chi 0–11 (không lưu năm)");
store.set('den-thay', JSON.stringify({ d: 5, m: 10, y: 1990 })); ok(U.tuoiNow().chi === 6 && U.tuoiNow().src === 'sinh', 'có ngày sinh ở Thầy xem: tuổi suy từ năm âm, ưu tiên hơn den-tuoi');
store.delete('den-thay'); U.saveTuoi(-1); ok(U.tuoiNow().chi === null && U.tuoiNow().asked, 'Bỏ qua, xem chung: không xét tuổi, không hỏi lại');
U.toggleNhac('2026-11-17', 'toc', 3); ok(U.hasNhac('2026-11-17', 'toc') && JSON.parse(store.get('den-nhac')).length === 1, "nhắc: lưu localStorage['den-nhac']"); U.toggleNhac('2026-11-17', 'toc', 3); ok(!U.hasNhac('2026-11-17', 'toc'), 'bấm lại thì bỏ nhắc');
{ const N = await import(path.join(ROOT, 'src/den/lich/nhac.js')); U.toggleNhac('2026-11-17', 'toc', 3); U.toggleNhac('2026-11-01', 'nail', 2);
  const a = N.dueNhac('2026-11-17'), b = N.dueNhac('2026-11-17'); ok(a.length === 1 && a[0].v === 'toc' && b.length === 0, 'nhắc hôm đó: hiện 1 lần (lần sau không hiện lại)');
  ok(!JSON.parse(store.get('den-nhac')).some((r) => r.d === '2026-11-01'), 'nhắc ngày đã qua tự dọn'); }
console.log(bad ? `✗ ${bad} mục sai` : '✓ Lịch Thiên Cảnh Đài: tất cả đạt');
process.exit(bad ? 1 : 0);
