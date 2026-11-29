// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 📅 Lịch vui Đảo Đền; chép từ mockups/den/lich/lich.js, kiểm bằng scripts/check-lich.mjs: âm lịch, can chi, trực, hoàng đạo, chấm ngày cho 4 bảng lịch
// và thẻ "Hôm nay của bạn". Chạy hoàn toàn ở máy, không mạng. Âm lịch theo công thức thiên văn (Meeus) như thuật toán âm lịch Việt Nam công khai
// của Hồ Ngọc Đức, múi giờ +7. Luật chấm ngày là luật "cho vui" của Đảo Đền, dựa trên trực / hoàng đạo / ngày kỵ dân gian, KHÔNG phải sách cụ thể nào.
const INT = Math.floor, PI = Math.PI, TZ = 7;
export const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
export const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
export const GIAP = ['🐭', '🐮', '🐯', '🐱', '🐲', '🐍', '🐴', '🐐', '🐵', '🐔', '🐶', '🐷'];
export const TRUC = ['Kiến', 'Trừ', 'Mãn', 'Bình', 'Định', 'Chấp', 'Phá', 'Nguy', 'Thành', 'Thu', 'Khai', 'Bế'];
export const THAN = ['Thanh Long', 'Minh Đường', 'Thiên Hình', 'Chu Tước', 'Kim Quỹ', 'Bảo Quang', 'Bạch Hổ', 'Ngọc Đường', 'Thiên Lao', 'Huyền Vũ', 'Tư Mệnh', 'Câu Trận'];
const HD = new Set([0, 1, 4, 5, 7, 10]); // 6 thần hoàng đạo

export function jd(d, m, y) { const a = INT((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3; return d + INT((153 * mm + 2) / 5) + 365 * yy + INT(yy / 4) - INT(yy / 100) + INT(yy / 400) - 32045; }
function newMoon(k) {
  const T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = PI / 180, s = Math.sin;
  let J = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3 + 0.00033 * s((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3, Mp = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3, F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C = (0.1734 - 0.000393 * T) * s(M * dr) + 0.0021 * s(2 * dr * M) - 0.4068 * s(Mp * dr) + 0.0161 * s(dr * 2 * Mp) - 0.0004 * s(dr * 3 * Mp) + 0.0104 * s(dr * 2 * F) - 0.0051 * s(dr * (M + Mp)) - 0.0074 * s(dr * (M - Mp)) + 0.0004 * s(dr * (2 * F + M)) - 0.0004 * s(dr * (2 * F - M)) - 0.0006 * s(dr * (2 * F + Mp)) + 0.0010 * s(dr * (2 * F - Mp)) + 0.0005 * s(dr * (2 * Mp + M));
  const dt = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3 : -0.000278 + 0.000265 * T + 0.000262 * T2;
  return INT(J + C - dt + 0.5 + TZ / 24);
}
export function sunDeg(jdn) { // kinh độ mặt trời (độ) lúc 0h giờ VN
  const T = (jdn - 2451545.5 - TZ / 24) / 36525, T2 = T * T, dr = PI / 180, M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2, L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  const DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M) + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  return (((L0 + DL) % 360) + 360) % 360;
}
const sunSeg = (j) => INT(sunDeg(j) / 30);
function month11(y) { const k = INT((jd(31, 12, y) - 2415021) / 29.530588853); let nm = newMoon(k); if (sunSeg(nm) >= 9) nm = newMoon(k - 1); return nm; }
function leapOff(a11) { const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5); let last, i = 1, arc = sunSeg(newMoon(k + i)); do { last = arc; i++; arc = sunSeg(newMoon(k + i)); } while (arc !== last && i < 14); return i - 1; }
export function lunar(d, m, y) {
  const dn = jd(d, m, y), k = INT((dn - 2415021.076998695) / 29.530588853); let ms = newMoon(k + 1); if (ms > dn) ms = newMoon(k);
  let a11 = month11(y), b11 = a11, ly; if (a11 >= ms) { ly = y; a11 = month11(y - 1); } else { ly = y + 1; b11 = month11(y + 1); }
  const ld = dn - ms + 1, diff = INT((ms - a11) / 29); let leap = 0, lm = diff + 11;
  if (b11 - a11 > 365) { const lo = leapOff(a11); if (diff >= lo) { lm = diff + 10; if (diff === lo) leap = 1; } }
  if (lm > 12) lm -= 12; if (lm >= 11 && diff < 4) ly -= 1;
  return { d: ld, m: lm, y: ly, leap };
}
// Thông tin một ngày dương lịch
export function day(d, m, y) {
  const j = jd(d, m, y), L = lunar(d, m, y), can = (j + 9) % 10, chi = (j + 1) % 12;
  const mChi = (2 + INT(((sunDeg(j) - 315 + 360) % 360) / 30)) % 12; // tháng tiết khí: Lập xuân (315°) mở tháng Dần
  const truc = (chi - mChi + 12) % 12;
  const tlStart = [8, 10, 0, 2, 4, 6][mChi % 6]; // Thanh Long khởi: Dần/Thân → Tý, Mão/Dậu → Dần, Thìn/Tuất → Thìn, Tỵ/Hợi → Ngọ, Ngọ/Tý → Thân, Mùi/Sửu → Tuất
  const than = (chi - tlStart + 12) % 12, hd = HD.has(than);
  const hStart = [8, 10, 0, 2, 4, 6][chi % 6]; // giờ hoàng đạo: cùng quy tắc, khởi theo chi ngày
  const gioHD = []; for (let h = 0; h < 12; h++) if (HD.has((h - hStart + 12) % 12)) gioHD.push(h);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return { d, m, y, wd, L, can, chi, canChi: `${CAN[can]} ${CHI[chi]}`, truc, trucTen: TRUC[truc], than, thanTen: THAN[than], hd, gioHD,
    tamNuong: [3, 7, 13, 18, 22, 27].includes(L.d), nguyetKy: [5, 14, 23].includes(L.d) };
}
export const gioTen = (h) => `${CHI[h]} (${String((h * 2 + 23) % 24).padStart(2, '0')}–${String((h * 2 + 1) % 24).padStart(2, '0')}h)`;

// ---------- 4 bảng lịch ----------
// điểm theo trực (Kiến..Bế) + hoàng đạo 1 (hắc đạo 0), ngày kỵ trừ thêm. Tổng ≥ 3 Rất tốt, 2 Tốt, 0..1 Thường, < 0 Nên tránh.
export const VIEC = {
  toc: { ic: '💇', ten: 'Cắt tóc', am: 'ba', truc: [0, 2, 1, 0, 1, 0, -2, -1, 2, 0, 1, -1], ky: { tamNuong: -1 },
    vi: { 1: 'Trực Trừ: trừ bỏ cái cũ, hợp cắt tóc, tỉa gọn', 2: 'Trực Mãn: đầy đặn, tóc mới lên form đẹp', 8: 'Trực Thành: việc thành, kiểu mới dễ ưng', 10: 'Trực Khai: mở ra cái mới, hợp đổi kiểu', 4: 'Trực Định: ổn định, giữ nếp tóc', 6: 'Trực Phá: dễ hỏng việc, kiểu tóc dễ "toang"', 7: 'Trực Nguy: nên giữ nguyên, đừng thử kiểu lạ', 11: 'Trực Bế: đóng lại, để hôm khác' } },
  nail: { ic: '💅', ten: 'Làm nail', am: 'vv', truc: [0, 2, 2, 1, 0, 1, -2, -1, 1, 0, 1, -1], ky: { tamNuong: -1 },
    vi: { 1: 'Trực Trừ: cắt sửa móng cũ rất hợp', 2: 'Trực Mãn: màu lên tươi, bền', 3: 'Trực Bình: êm ả, làm gì cũng ổn', 5: 'Trực Chấp: giữ lâu, sơn bền màu', 8: 'Trực Thành: mẫu mới dễ thành công', 10: 'Trực Khai: thử mẫu mới thoải mái', 6: 'Trực Phá: dễ sứt, dễ lem', 7: 'Trực Nguy: cẩn thận khi cắt da', 11: 'Trực Bế: để hôm khác cho đẹp hơn' } },
  ky: { ic: '🤝', ten: 'Ký kết · gặp khách · phỏng vấn', am: 'cv', truc: [1, 0, 1, 0, 1, 0, -2, -1, 2, 0, 2, -2], ky: { tamNuong: -1, nguyetKy: -1 },
    vi: { 8: 'Trực Thành: việc dễ chốt, hợp ký hợp đồng', 10: 'Trực Khai: khai trương, mở việc mới', 0: 'Trực Kiến: khởi đầu, gặp khách mới', 2: 'Trực Mãn: đầy đủ, hợp thu tiền, chốt đơn', 4: 'Trực Định: bàn bạc dễ đồng thuận', 6: 'Trực Phá: dễ đổ vỡ, chưa nên ký', 7: 'Trực Nguy: rủi ro, đọc kỹ hợp đồng', 11: 'Trực Bế: việc dễ tắc, hẹn hôm khác' } },
  hoc: { ic: '📝', ten: 'Thi cử · thuyết trình · học mới', am: 'hh', truc: [1, 0, 0, 1, 1, 0, -2, -1, 2, 0, 2, -1], ky: { tamNuong: -1 },
    vi: { 8: 'Trực Thành: dễ đạt kết quả, hợp đi thi', 10: 'Trực Khai: mở mang, hợp bắt đầu khoá học', 0: 'Trực Kiến: khởi đầu thuận', 3: 'Trực Bình: bình tĩnh, làm bài chắc', 4: 'Trực Định: tập trung tốt', 6: 'Trực Phá: dễ quên bài, ôn kỹ', 7: 'Trực Nguy: hồi hộp, chuẩn bị thêm', 11: 'Trực Bế: đầu óc khó mở, nghỉ ngơi' } },
};
export const MUC = [{ k: 'xau', ten: 'Nên tránh', ic: '⚠️', c: '#9ca3af' }, { k: 'thuong', ten: 'Bình thường', ic: '·', c: '#e7e5e4' }, { k: 'tot', ten: 'Tốt', ic: '✅', c: '#86efac' }, { k: 'rat', ten: 'Rất tốt', ic: '🌟', c: '#fbbf24' }];
export function cham(viec, D) {
  const v = VIEC[viec]; let s = v.truc[D.truc] + (D.hd ? 1 : 0);
  for (const [f, p] of Object.entries(v.ky)) if (D[f]) s += p;
  const lv = s >= 3 ? 3 : s >= 2 ? 2 : s >= 0 ? 1 : 0; // trực tốt (+2) + hoàng đạo = Rất tốt
  const why = [v.vi[D.truc] || `Trực ${D.trucTen}: bình thường`, D.hd ? `Ngày hoàng đạo (${D.thanTen}) ✨` : `Ngày hắc đạo (${D.thanTen})`];
  if (D.tamNuong && v.ky.tamNuong) why.push('Ngày Tam nương: dân gian kiêng việc lớn');
  if (D.nguyetKy && v.ky.nguyetKy) why.push('Ngày Nguyệt kỵ (5, 14, 23 âm): kiêng đi xa, ký lớn');
  return { lv, s, why };
}
export function thang(viec, m, y) { const n = new Date(Date.UTC(y, m, 0)).getUTCDate(), out = []; for (let d = 1; d <= n; d++) { const D = day(d, m, y); out.push({ D, ...cham(viec, D) }); } return out; }

// ---------- Thẻ "Hôm nay của bạn" ----------
const LUC_HOP = [[0, 1], [2, 11], [3, 10], [4, 9], [5, 8], [6, 7]], LUC_HAI = [[0, 7], [1, 6], [2, 5], [3, 4], [8, 11], [9, 10]], TAM_HOP = [[8, 0, 4], [2, 6, 10], [5, 9, 1], [11, 3, 7]];
export function quanHe(a, b) { // chi ngày a vs chi tuổi b
  const has = (L) => L.some((p) => p.includes(a) && p.includes(b) && a !== b);
  if (a === b) return { k: 'trung', ten: 'cùng tuổi ngày', d: 0.5 };
  if (has(LUC_HOP)) return { k: 'luchop', ten: 'Lục hợp', d: 2 };
  if (has(TAM_HOP)) return { k: 'tamhop', ten: 'Tam hợp', d: 1.5 };
  if ((a - b + 12) % 12 === 6) return { k: 'xung', ten: 'Lục xung', d: -2 };
  if (has(LUC_HAI)) return { k: 'hai', ten: 'Lục hại', d: -1 };
  return { k: 'binh', ten: 'bình hoà', d: 0 };
}
const HY = ['Đông Bắc', 'Tây Bắc', 'Tây Nam', 'Chính Nam', 'Đông Nam', 'Đông Bắc', 'Tây Bắc', 'Tây Nam', 'Chính Nam', 'Đông Nam'];
const TAI = ['Đông Nam', 'Đông Nam', 'Chính Đông', 'Chính Đông', 'Chính Bắc', 'Chính Nam', 'Tây Nam', 'Tây Nam', 'Chính Tây', 'Tây Bắc'];
const HANH = ['Mộc', 'Mộc', 'Hoả', 'Hoả', 'Thổ', 'Thổ', 'Kim', 'Kim', 'Thuỷ', 'Thuỷ'];
const MAU = { Mộc: ['xanh dương', 'đen', '#2563eb'], Hoả: ['xanh lá', 'xanh ngọc', '#16a34a'], Thổ: ['đỏ', 'hồng', '#e11d48'], Kim: ['vàng', 'nâu đất', '#ca8a04'], Thuỷ: ['trắng', 'bạc', '#e5e7eb'] }; // màu của hành sinh ra hành ngày
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
export const LV = ['Hơi trầm', 'Bình thường', 'Khá', 'Tốt', 'Rất tốt'];
export function homNay(D, tuoiChi, who, queBac) {
  const q = tuoiChi == null ? { k: 'an', ten: '', d: 0 } : quanHe(D.chi, tuoiChi);
  const base = 3 + q.d * 0.6 + (D.hd ? 0.5 : -0.3) + ({ tt: 1, th: 0.6, tr: 0, ha: -0.6 }[queBac] ?? 0);
  const key = `${who}|${D.y}-${D.m}-${D.d}`, h = hash(key);
  const sao = Math.max(1, Math.min(5, Math.round(base)));
  const area = ['cv', 'tien', 'tinh', 'sk'].map((a, i) => ({ a, sao: Math.max(1, Math.min(5, Math.round(base + (((h >>> (i * 4)) & 7) - 3.5) * 0.4))) }));
  const chan = ((D.can + (tuoiChi ?? h % 12)) % 2) ? 'phải' : 'trái';
  const gioTot = D.gioHD.filter((x) => x >= 4 && x <= 9).map(gioTen); // giờ hoàng đạo trong giờ hành chính (Thìn..Dậu)
  const hanh = HANH[D.can];
  return { sao, area, q, chan, gioTot, huongHy: HY[D.can], huongTai: TAI[D.can], mau: MAU[hanh], hanh, so: [1 + (h % 9), 1 + ((h >>> 5) % 9)].join(' · ') };
}
export const NEN = [ // theo trực: [nên, kiêng]
  ['khởi đầu việc mới, gặp gỡ', 'động thổ, sửa nhà'], ['dọn dẹp, cắt tóc, đi khám', 'khai trương, cưới hỏi'], ['thu tiền, mua sắm, liên hoan', 'kiện cáo, tranh luận'],
  ['giao lưu, sửa sang góc làm việc', 'mở việc lớn'], ['họp bàn, chốt kế hoạch', 'đi xa'], ['lập kế hoạch, sửa chữa', 'chuyển nhà, đổi chỗ ngồi'],
  ['dọn bỏ đồ cũ, xoá mail rác', 'ký kết, khai trương'], ['làm việc quen tay', 'mạo hiểm, leo cao'], ['ký kết, khai trương, nhập học', 'cãi nhau'],
  ['thu nợ, nhập kho, tổng kết', 'khởi công, đi xa'], ['khai trương, xuất hành, học mới', 'dọn bỏ đồ cũ'], ['nghỉ ngơi, tổng kết', 'mở việc mới, đi xa']];
export const LOI = { // lời theo mảng × số sao (1..5), thiết kế viết
  cv: ['Chậm mà chắc, đừng hứa hạn gấp hôm nay.', 'Dễ bị chen việc, ghi ra giấy cho chắc.', 'Bình thường, làm xong việc chính là đẹp.', 'Làm đâu chắc đó, sếp dễ gật.', 'Việc trôi như có thần trợ, mạnh dạn đề xuất ý mới.'],
  tien: ['Giữ ví chặt, tránh cho vay.', 'Bớt chốt đơn online hôm nay.', 'Tiền vào tiền ra đều đều.', 'Chi tiêu hợp lý, mua món nhỏ vui vẻ.', 'Có lộc nhỏ bất ngờ, trà sữa có người mời.'],
  tinh: ['Ưu tiên lắng nghe hơn tranh luận.', 'Dễ hiểu lầm vì một câu đùa, nói chậm lại.', 'Êm đềm, không sóng gió.', 'Nhắn một câu hỏi thăm, được đáp lại ấm áp.', 'Nói gì cũng dễ thương, hợp rủ đi ăn.'],
  sk: ['Nghỉ mắt khỏi màn hình nhiều hơn.', 'Hơi uể oải, ngủ sớm hôm nay.', 'Ổn, đứng dậy vươn vai mỗi giờ.', 'Khoẻ, nhớ uống đủ nước.', 'Tràn năng lượng, lên gym phá kỷ lục.'] };
export const MANG = { cv: '💼 Công việc', tien: '💰 Tiền bạc', tinh: '💗 Tình cảm', sk: '🍃 Sức khoẻ' };
export const namCanChi = (y) => `${CAN[(y + 6) % 10]} ${CHI[(y + 8) % 12]}`;
export const namChi = (y) => (((y + 8) % 12) + 12) % 12; // chi của năm (âm lịch): 1990 → 6 Ngọ
// Tuổi con giáp theo ngày sinh dương lịch: lấy năm ÂM lịch của ngày sinh (sinh trước Tết thì tính năm trước)
export const tuoiOf = (d, m, y) => namChi(lunar(d, m, y).y);
export const THU = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
