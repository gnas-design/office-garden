// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Test luật thuần (time.js, rules.js) theo tiêu chí nghiệm thu Chạy: npm test (node --test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vnDay, dayStart, workHours, addWorkHours, isoWeek, workDaysBetween, HOUR } from '../src/time.js';
import { applyActs } from '../src/act.js';
import { advance, derive, simulateOffers, addXp, xpNeed, evalStreak, choosePlot, mood, hasFlies, needOf, splitPts, levelGift, R } from '../src/rules.js';

// 2026-11-02 là thứ Hai.
const at = (day, hh = 0, mm = 0) => dayStart(day) + hh * HOUR + mm * 60_000;
const pet = (t, extra = {}) => ({ id: 'p1', species: 'cat', no: 100, sach: 100, vui: 100, than: 50, poop: 0, poop_acc: 0, poop_age: 0, upd_at: t, care_at: t, care_day: vnDay(t), status: 'ok', ...extra });

test('ngày VN và tuần ISO', () => {
  assert.equal(vnDay(Date.parse('2026-11-01T17:00:00Z')), '2026-11-02'); // 00:00 giờ VN thứ Hai
  assert.equal(vnDay(Date.parse('2026-11-01T16:59:59Z')), '2026-11-01');
  assert.equal(isoWeek('2026-11-02'), '2026-W45');
  assert.equal(isoWeek('2026-11-08'), '2026-W45'); // Chủ nhật cùng tuần
  assert.equal(isoWeek('2027-01-01'), '2026-W53');
});

test('giờ tính bỏ cuối tuần và ngày nghỉ từ mốc from', () => {
  assert.equal(workHours(at('2026-11-02', 9), at('2026-11-03', 9)), 24);
  assert.equal(workHours(at('2026-11-06', 17), at('2026-11-09', 9)), 16); // T6 17:00 → T2 09:00
  const hol = new Map([['2026-11-03', at('2026-11-03', 12)]]); // nghỉ đột xuất nhập lúc 12:00 thứ Ba
  assert.equal(workHours(at('2026-11-03', 0), at('2026-11-04', 0), hol), 12);
  assert.equal(addWorkHours(at('2026-11-05', 9), 24), at('2026-11-06', 9));
  assert.equal(addWorkHours(at('2026-11-06', 9), 24), at('2026-11-09', 9)); // qua cuối tuần
  assert.equal(workDaysBetween('2026-11-06', '2026-11-09'), 1);
});

test('bốn thanh và phân', () => {
  const p = pet(at('2026-11-02', 9));
  const a = advance(p, at('2026-11-03', 9));
  assert.equal(Math.round(a.no), 52);
  assert.ok(Math.abs(a.vui - 52.75) < 1e-6); // mèo −1,5/giờ × 24; từ cục thứ 3 (10h30, 2 cục / giờ) có ruồi: thêm −0,5 × 22,5
  assert.equal(a.poop, 16); // 9h–17h: 16 cục (2 / giờ, chủ sản phẩm sửa lần 4), trần 16
  assert.ok(hasFlies(a));
  const b = advance(pet(at('2026-11-06', 17)), at('2026-11-09', 9));
  assert.equal(Math.round(b.no), 68);
  const c = advance(pet(at('2026-11-02', 0)), at('2026-11-05', 16));
  assert.equal(c.poop, 16);
  const d = advance(c, at('2026-11-06', 16));
  assert.equal(d.poop, 16); // đầy thì dừng
  // Thân chỉ giảm sau 48 giờ tính kể từ lần chăm có hiệu lực cuối
  const e = advance(pet(at('2026-11-02', 0)), at('2026-11-04', 0));
  assert.equal(e.than, 50);
  const f = advance(pet(at('2026-11-02', 0)), at('2026-11-04', 10));
  assert.equal(Math.round(f.than), 40);
  // tính lười theo từng chặng ra cùng số với một lần
  const g = advance(advance(pet(at('2026-11-02', 9)), at('2026-11-02', 20)), at('2026-11-03', 9));
  assert.ok(Math.abs(g.no - a.no) < 1e-6 && Math.abs(g.sach - a.sach) < 1e-6 && g.poop === a.poop);
  assert.equal(mood({ no: 65, sach: 65, vui: 65 }), 'vui');
  assert.equal(mood({ no: 25, sach: 25, vui: 25 }), 'urru');
});

test('nhịp ị theo giờ đồng hồ VN (sửa lần 3 + 4 ngày 29/10, lần 5 ngày 14/11)', () => {
  assert.equal(advance(pet(at('2026-11-06', 17)), at('2026-11-09', 9)).poop, 16); // T6 17h → T2 9h: kẹp trần POOP_MAX 16
  // Lần 5: phân đều mọi giờ, kể cả T7 CN và ngoài giờ = 2 cục / giờ như giờ làm
  assert.equal(advance(pet(at('2026-11-07', 0)), at('2026-11-07', 3)).poop, 6); // thứ Bảy 0h–3h: 3 giờ × 2 = 6
  assert.equal(advance(pet(at('2026-11-02', 18)), at('2026-11-02', 21)).poop, 6); // thứ Hai 18h–21h (ngoài giờ): 3 × 2 = 6
  const p = pet(at('2026-11-02', 9)); // thứ Hai
  assert.equal(advance(p, at('2026-11-02', 10, 30)).poop, 3); // 8h–17h 2 cục / giờ, cách 30 phút (lệch 0–60 phút theo id)
  assert.equal(advance(p, at('2026-11-02', 12)).poop, 6);
  const n = advance(p, at('2026-11-02', 22, 30)); assert.equal(n.poop, 16); // đầy trần 16 lúc ~17h
  const w = advance(pet(at('2026-11-07', 0)), at('2026-11-09', 0)); assert.equal(w.poop, 16); // cuối tuần 48 giờ × 2 = 96, kẹp 16
  const hol = new Map([['2026-11-03', at('2026-11-03', 0)]]);
  assert.equal(advance(pet(at('2026-11-03', 8)), at('2026-11-03', 11), hol).poop, 6); // ngày nghỉ: cũng 2 cục / giờ (3 × 2)
  // tính nhiều chặng ra cùng số, cả khi dừng giữa một giờ
  const one = advance(p, at('2026-11-04', 3, 17));
  let k = p; for (const [d, h, m] of [['2026-11-02', 9, 41], ['2026-11-02', 13, 5], ['2026-11-02', 19, 59], ['2026-11-03', 8, 2], ['2026-11-04', 3, 17]]) k = advance(k, at(d, h, m));
  assert.equal(k.poop, one.poop); assert.ok(Math.abs(k.poop_acc - one.poop_acc) < 1e-9 && Math.abs(k.sach - one.sach) < 1e-6);
  // dọn hết rồi ị tiếp theo nhịp; hàng cũ (poop_acc là giờ tính 0–8) đổi về tỉ lệ, không đẻ thêm cục
  const c = advance({ ...advance(p, at('2026-11-02', 12)), poop: 0 }, at('2026-11-02', 14)); assert.equal(c.poop, 4);
  assert.equal(advance(pet(at('2026-11-02', 9), { poop_acc: 5 }), at('2026-11-02', 9, 1)).poop, 0);
});

test('bỏ bê, giận dỗi, lên bảng', () => {
  const p = pet(at('2026-11-02', 10)); // chăm lần cuối thứ Hai
  assert.equal(derive(p, at('2026-11-04', 9)).k, 2);
  assert.ok(derive(p, at('2026-11-05', 9)).angry);
  assert.ok(derive(p, at('2026-11-06', 9)).warn);
  assert.ok(!derive(p, at('2026-11-09', 23, 59)).board); // ngày thứ 5 (thứ Hai kế) chưa hết
  const d = derive(p, at('2026-11-10', 0, 1));
  assert.ok(d.board);
  assert.equal(d.board_at, at('2026-11-10'));
  assert.equal(d.prio_until, at('2026-11-13')); // 3 ngày làm việc ưu tiên
  assert.ok(!d.open);
  assert.ok(derive(p, at('2026-11-13', 0, 1)).open);
});

test('lượt hàng chờ (ví dụ)', () => {
  const X = { id: 'x', prio_until: at('2026-11-05', 9), offer_to: null, offer_until: null }; // lên bảng T2 09:00, mở nhận T5 09:00
  const q = [{ email: 'p1', joined_at: 1 }, { email: 'p2', joined_at: 2 }];
  assert.equal(simulateOffers([X], q, at('2026-11-05', 8)).pets[0].offer_to, null); // chưa mở
  let s = simulateOffers([X], q, at('2026-11-05', 10));
  assert.equal(s.pets[0].offer_to, 'p1');
  assert.equal(s.pets[0].offer_until, at('2026-11-06', 9));
  s = simulateOffers([X], q, at('2026-11-06', 10));
  assert.equal(s.pets[0].offer_to, 'p2');
  assert.equal(s.pets[0].offer_until, at('2026-11-09', 9)); // T7, CN không đếm
  assert.equal(s.queue.find((x) => x.email === 'p1').joined_at, at('2026-11-06', 9)); // P1 xuống cuối hàng
  // hai pet mở nhận cùng lúc: mỗi pet một người đầu hàng khác nhau
  const Y = { id: 'y', prio_until: at('2026-11-05', 11), offer_to: null, offer_until: null };
  s = simulateOffers([X, Y], q, at('2026-11-05', 12));
  assert.deepEqual(s.pets.map((p) => p.offer_to), ['p1', 'p2']);
});

test('XP, cấp, streak', () => {
  assert.equal(xpNeed(1), 150);
  assert.equal(xpNeed(14), 475);
  let total = 0; for (let l = 1; l < 15; l++) total += xpNeed(l);
  assert.equal(total, 4375);
  const p = { id: 'p', level: 14, xp: 0 };
  assert.deepEqual(addXp(p, 500), [15]);
  assert.deepEqual(addXp(p, 1000), []); // cấp tối đa: XP dư tích lại
  assert.equal(p.level, 15);
  for (const lv of [2, 7, 15]) assert.equal(levelGift('p', lv), 50); // quà lên cấp cố định 50 🪷
  assert.equal(R.coinDay, 200); assert.equal(R.poopDay, 150); assert.equal(R.cleanOwn.per, 4); assert.equal(R.cleanHelp.per, 4);
  const o = { streak: 6, streak_best: 6, streak_day: '2026-11-02', freeze: 0 };
  assert.deepEqual(evalStreak(o, at('2026-11-03', 9)), { bonus: 70 }); // 10 × 7 = 70 (trần 70)
  assert.deepEqual(evalStreak({ streak: 2, streak_best: 2, streak_day: '2026-11-02', freeze: 0 }, at('2026-11-03', 9)), { bonus: 30 }); // 10 × 3
  assert.deepEqual(evalStreak({ streak: 20, streak_best: 20, streak_day: '2026-11-02', freeze: 0 }, at('2026-11-03', 9)), { bonus: 70 }); // tối đa 70
  assert.equal(o.freeze, 1); // đủ 7 ngày streak
  assert.equal(evalStreak(o, at('2026-11-03', 10)), null); // cùng ngày
  assert.equal(evalStreak({ ...o }, at('2026-11-07', 10)), null); // thứ Bảy không tăng streak
  const lost = { ...o }; evalStreak(lost, at('2026-11-05', 9)); // lỡ thứ Tư, có 1 thẻ
  assert.equal(lost.streak, 8); assert.equal(lost.freeze, 0);
  const reset = { streak: 5, streak_best: 5, streak_day: '2026-11-02', freeze: 0 }; evalStreak(reset, at('2026-11-05', 9));
  assert.equal(reset.streak, 1);
});

test('thu hồi ô (ví dụ)', () => {
  const now = at('2026-11-20', 9), day = 86_400_000;
  const ps = [];
  for (let i = 1; i <= 17; i++) ps.push({ email: `u${i}`, plot: i, pet_id: `p${i}`, seen_at: now, plot_at: i });
  ps.push({ email: 'A', plot: 18, pet_id: null, seen_at: now - 2 * day, left_at: now - 5 * day, plot_at: 18 });
  ps.push({ email: 'B', plot: 19, pet_id: null, seen_at: now - 40 * day, plot_at: 19 });
  ps.push({ email: 'C', plot: 20, pet_id: null, seen_at: now - 3 * day, plot_at: 20 });
  assert.deepEqual(choosePlot(ps, 'D', now), { plot: 18, take: 'A' });
  ps[17].plot = null;
  assert.deepEqual(choosePlot([...ps, { email: 'D', plot: 18, pet_id: 'pd', seen_at: now }], 'E', now), { plot: 19, take: 'B' });
  const full = ps.map((x) => (x.email === 'B' ? { ...x, pet_id: 'pe' } : x));
  assert.equal(choosePlot([...full, { email: 'D', plot: 18, pet_id: 'pd', seen_at: now }], 'F', now), null); // C được bảo vệ (vào trong 14 ngày)
});

test('luật 24 giờ sau nhận nuôi: mốc đúng 24 giờ tính, mở nhận ngay', () => {
  const t0 = at('2026-11-02', 9), p = pet(t0, { created_at: t0, owners_hist: [] }); // thứ Hai 09:00
  assert.ok(!derive(p, at('2026-11-03', 8, 59)).board);
  assert.equal(derive(p, at('2026-11-03', 8, 59)).firstDue, at('2026-11-03', 9));
  const d = derive(p, at('2026-11-03', 9));
  assert.ok(d.board && d.open && d.fast);
  assert.equal(d.board_at, at('2026-11-03', 9));
  assert.equal(d.prio_until, at('2026-11-03', 9));
});

test('luật 24 giờ: cuối tuần và ngày nghỉ không tính giờ', () => {
  const t0 = at('2026-11-06', 12), p = pet(t0, { created_at: t0 }); // thứ Sáu 12:00: còn 12 giờ thứ Sáu, đủ 24 lúc thứ Hai 12:00
  assert.ok(!derive(p, at('2026-11-09', 11, 59)).board);
  assert.ok(derive(p, at('2026-11-09', 12)).board);
  const hol = new Map([['2026-11-09', at('2026-11-09', 0)]]); // thứ Hai nghỉ cả ngày: đủ 24 lúc thứ Ba 12:00
  assert.ok(!derive(p, at('2026-11-10', 11, 59), hol).board);
  assert.ok(derive(p, at('2026-11-10', 12), hol).board);
});

test('luật 24 giờ: chủ hoặc người giúp chăm một lần thì hết áp dụng', () => {
  const t0 = at('2026-11-02', 9), p = pet(t0, { created_at: t0, care_at: t0 + 60_000, care_day: '2026-11-02' });
  const d = derive(p, at('2026-11-04', 9));
  assert.ok(!d.board);
  assert.equal(d.firstDue, null);
});

test('luật 24 giờ: pet nhận lại từ bảng tính từ lần đổi chủ cuối (owners_hist)', () => {
  const t0 = at('2026-11-02', 9), t1 = at('2026-11-04', 10);
  const p = pet(t1, { created_at: t0, owners_hist: JSON.stringify([{ email: 'a@x', name: 'A', until: t1 }]) });
  assert.ok(!derive(p, at('2026-11-05', 9, 59)).board);
  assert.ok(derive(p, at('2026-11-05', 10)).board);
});

test('luật 24 giờ: pet có trước luật được ân hạn từ 00:00 28/10/2026', () => {
  const t0 = at('2026-10-27', 9), p = pet(t0, { created_at: t0 }); // nhận nuôi trước luật, chưa ai chăm
  assert.ok(!derive(p, at('2026-10-28', 23, 59)).board);
  assert.ok(derive(p, at('2026-10-29', 0)).board); // đủ 24 giờ tính sau 00:00 thứ Tư 28/10
});

test('luật 24 giờ: pet không có created_at (dữ liệu cũ trong test) thì bỏ qua', () => {
  const t0 = at('2026-11-02', 9);
  assert.equal(derive(pet(t0), at('2026-11-04', 9)).firstDue, null);
});

test('nhịp ị: 20 pet không ị cùng lúc (lần 5: nhịp đều 2 cục / giờ nên mốc lệch theo id hết tác dụng; pet khác nhau ở poop_acc tích từ trước)', () => {
  // Lần 4 dựa vào offsetMaxMin (tốc độ đổi lúc 8h). Lần 5 (14/11) tốc độ không đổi theo giờ nên pet cùng mốc + cùng poop_acc sẽ ị cùng lúc;
  // pet thật có poop_acc khác nhau (nhận nuôi / ị lúc khác nhau) nên vẫn trải đều trong nửa giờ.
  const mins = new Set();
  for (let i = 0; i < 20; i++) { const x = advance(pet(at('2026-11-02', 8), { id: `pet${i}`, poop_acc: (i * 7 % 20) / 20 }), at('2026-11-02', 10)); mins.add(Math.round(((x.poops[0] / 60_000) % 30))); }
  assert.ok(mins.size >= 8, `chỉ ${mins.size} mốc phút khác nhau`); // trải đều trong nửa giờ
});

test('tên pet: lọc ký tự điều khiển / bidi / zero-width, dấu xếp chồng (BUG-002)', async () => {
  const { cleanName } = await import('../src/rules.js');
  assert.equal(cleanName('  Mít   Ướt '), 'Mít Ướt');
  assert.equal(cleanName('Tiến Đạt'.normalize('NFD')), 'Tiến Đạt'); // NFD → NFC, không mất dấu tiếng Việt
  assert.equal(cleanName('a\u200bb\u202ec\ufeff\u2066d'), 'abcd'); // zero-width, bidi, BOM
  assert.equal(cleanName('\u200b\u200b'), null);
  assert.equal(cleanName('Z\u0337\u0321\u0322a'), 'Z\u0337a'); // dấu chung tối đa 1 sau mỗi chữ (Zalgo)
  assert.equal(cleanName('\u0e56\u06e3\u06dcHo\u00e0ng'), '\u0e56Ho\u00e0ng'); // dấu Ả Rập chồng lên chữ Thái: bỏ
  assert.equal(cleanName('ที่รัก'), 'ที่รัก'); // tiếng Thái: nguyên âm + thanh
  assert.equal(cleanName('🏴\u{e0067}\u{e0062}\u{e0065}\u{e006e}\u{e0067}\u{e007f} Anh'), '🏴\u{e0067}\u{e0062}\u{e0065}\u{e006e}\u{e0067}\u{e007f} Anh'); // cờ dạng tag
  assert.equal(cleanName('1️⃣ Một'), '1️⃣ Một');
  assert.equal(cleanName('👩🏽\u200d💻 Code'), '👩🏽\u200d💻 Code'); // màu da trước ZWJ (bảo mật)
  assert.equal(cleanName('🧑🏿\u200d⚕️ Bác sĩ'), '🧑🏿\u200d⚕️ Bác sĩ');
  assert.equal(cleanName('Mướp\ufe0f'), 'Mướp'); // FE0F / tag sau chữ thường: bỏ (không lách luật trùng tên)
  assert.equal(cleanName('Mướp\u{e0067}\u{e007f}'), 'Mướp');
  assert.equal(cleanName('A\u20e3'), 'A');
  assert.equal(cleanName('🏳️\u200d🌈 Cầu vồng'), '🏳️\u200d🌈 Cầu vồng'); // giữ FE0F trước ZWJ (bảo mật)
  { const t0 = performance.now(); cleanName('🏽'.repeat(4000) + '\u200d'.repeat(8000)); assert.ok(performance.now() - t0 < 50, 'thân 16 KB độc phải nhanh'); } // Worker trần CPU 10 ms
  assert.equal(cleanName('🐱\u200d👤 Ninja'), '🐱\u200d👤 Ninja'); // giữ ZWJ emoji ghép
  assert.equal(cleanName('❤️ Tim'), '❤️ Tim'); // giữ FE0F
  assert.equal(cleanName('x'.repeat(21)), null);
  for (const t of ['\u200d\u200d', '\u3164', '\u115f\u1160', '\uffa0', '\u2800\u2800', '...']) assert.equal(cleanName(t), null); // trông như rỗng (bảo mật)
  assert.equal(cleanName('\u200dMướp\u200d'), 'Mướp'); // ZWJ đầu / cuối bỏ
  assert.equal(cleanName('A\u3164B'), 'AB');
});

test('dọn chung: tuổi cục → số người, chia điểm Lao công', () => {
  assert.equal(needOf(2.9 * HOUR), 0); assert.equal(needOf(3 * HOUR), 2); assert.equal(needOf(8 * HOUR), 2); assert.equal(needOf(8.1 * HOUR), 3);
  assert.deepEqual(splitPts({ a: 120, b: 60, c: 20 }, 10), { a: 6, b: 3, c: 1 }); // ví dụ
  assert.deepEqual(splitPts({ a: 30, b: 15 }, 5), { a: 4, b: 1 }); // 3,3 / 1,7 → 3 / 1, dư 1 cho người nhiều nhất
  assert.deepEqual(splitPts({ a: 30, b: 15, c: 5 }, 12), { a: 8, b: 3, c: 1 }); // Công Đức 👥 3: 7,2 / 3,6 / 1,2 → 7 / 3 / 1, dư 1 cho người nhiều nhất
  assert.deepEqual(splitPts({ a: 100, b: 1, c: 1 }, 5), { a: 3, b: 1, c: 1 }); // mỗi người có cú ≥ 1 điểm, dư cho người nhiều nhất
});

test('dọn lẻ chỉ xoá cục < 3 giờ; cục ≥ 3 giờ để dọn chung', () => {
  const now = at('2026-11-02', 15), H = HOUR;
  const daily = () => ({ coin: 0, help: [], helpCoin: 0, cleanR: 0, aids: [] });
  const me = { email: 'tu@x.vn', name: 'tu', pet_id: 'x', daily: daily(), help_week: {}, balance: 0, streak: 0 };
  const owner = { email: 'lan@x.vn', name: 'lan', daily: daily(), help_week: {}, balance: 0 };
  const ts = [now - 9 * H, now - 4 * H, now - 2 * H, now - 1 * H];
  const target = { ...pet(now - 10 * H), id: 'p9', owner: 'lan@x.vn', poop: 4, poops: [...ts], daily: { helpedBy: [] } };
  const res = applyActs({ me, owner, target, own: null, acts: [{ t: 'clean', pet: 'p9', dt: 0, ts }], now, hol: undefined, onBoard: false, canReclaim: false });
  assert.equal(res.results[0].ok, true); assert.equal(res.results[0].n, 2); assert.deepEqual(target.poops, ts.slice(0, 2)); assert.equal(res.cleaned, 2);
});
