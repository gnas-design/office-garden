// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🔮 Thầy xem (Am Bình An): thần số học Pythagoras + chiêm tinh phương Tây, chạy hoàn toàn ở máy; chép từ mockups/den/lich/thayxem.js, kiểm scripts/check-thay.mjs.
// Thông tin người dùng (ngày sinh, tên, giờ sinh) chỉ nằm trong localStorage, không gửi Convex / relay.
// Lời giải tổng hợp từ nhiều nguồn (so-chi-tiet.js / sao-chi-tiet.js: NGUON, QUY_TAC, DU_KIEN), giọng "thầy" hiền, không phán xui.

// ---------- Thần số học ----------
const MASTER = new Set([11, 22, 33]);
const sumDigits = (n) => String(n).split('').reduce((s, c) => s + +c, 0);
export function reduce(n, keepMaster = true) { while (n > 9 && !(keepMaster && MASTER.has(n))) n = sumDigits(n); return n; }
// Bảng Pythagoras: A J S = 1, B K T = 2, … I R = 9
export const letterVal = (c) => ((c.charCodeAt(0) - 65) % 9) + 1;
// Bỏ dấu tiếng Việt: NFD rồi xoá dấu, đ → d, chỉ giữ A–Z
export const plain = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
const VOW = new Set(['A', 'E', 'I', 'O', 'U']);
// Y là nguyên âm khi hai bên không có nguyên âm (Vy, Thy, My → nguyên âm; Kiên, Uyên → phụ âm)
const isVowel = (w, i) => VOW.has(w[i]) || (w[i] === 'Y' && !VOW.has(w[i - 1] || '') && !VOW.has(w[i + 1] || ''));
// Số chủ đạo: rút gọn ngày, tháng, năm riêng (giữ 11 / 22 / 33), cộng lại, rút gọn (giữ 11 / 22 / 33)
export const lifePath = (d, m, y) => reduce(reduce(d) + reduce(m) + reduce(sumDigits(y)));
// Số tên: cộng giá trị MỌI chữ được chọn của cả họ tên rồi mới rút gọn (giữ 11 / 22 / 33). Chốt 04/11 theo đa số trang thần số học (Việt + Anh); bản đầu rút gọn từng từ rồi cộng.
const nameNum = (name, pick) => reduce(plain(name).split(' ').filter(Boolean).reduce((s, w) => s + [...w].reduce((t, c, i) => t + (pick(w, i) ? letterVal(c) : 0), 0), 0));
export const expression = (name) => nameNum(name, () => true); // tất cả chữ
export const soulUrge = (name) => nameNum(name, isVowel); // nguyên âm
export const personality = (name) => nameNum(name, (w, i) => !isVowel(w, i)); // phụ âm
export const birthday = (d) => reduce(d);
// Năm / tháng / ngày cá nhân (rút về 1–9): năm = ngày sinh + tháng sinh + năm hiện tại; tháng = năm cá nhân + tháng; ngày = tháng cá nhân + ngày
export const personalYear = (d, m, Y) => reduce(reduce(d) + reduce(m) + reduce(sumDigits(Y)), false);
export const personalMonth = (py, M) => reduce(py + M, false);
export const personalDay = (pm, D) => reduce(pm + reduce(D, false), false);

// ---------- Thiên văn: kinh độ Mặt Trời / Mặt Trăng (Schlyter, sai số ~0,1° cho Trăng) ----------
const R = Math.PI / 180, rev = (x) => ((x % 360) + 360) % 360;
export const dayNum = (y, m, D, utH = 0) => 367 * y - Math.floor(7 * (y + Math.floor((m + 9) / 12)) / 4) + Math.floor(275 * m / 9) + D - 730530 + utH / 24;
function sunLon(d) { const w = 282.9404 + 4.70935e-5 * d, e = 0.016709 - 1.151e-9 * d, M = rev(356.047 + 0.9856002585 * d), E = M + (e / R) * Math.sin(M * R) * (1 + e * Math.cos(M * R));
  const xv = Math.cos(E * R) - e, yv = Math.sqrt(1 - e * e) * Math.sin(E * R); return { lon: rev(Math.atan2(yv, xv) / R + w), M, L: rev(M + w) }; }
function moonLon(d) {
  const N = 125.1228 - 0.0529538083 * d, i = 5.1454, w = 318.0634 + 0.1643573223 * d, a = 60.2666, e = 0.0549, M = rev(115.3654 + 13.0649929509 * d);
  let E = M + (e / R) * Math.sin(M * R) * (1 + e * Math.cos(M * R)); for (let k = 0; k < 5; k++) E = E - (E - (e / R) * Math.sin(E * R) - M) / (1 - e * Math.cos(E * R));
  const xv = a * (Math.cos(E * R) - e), yv = a * Math.sqrt(1 - e * e) * Math.sin(E * R), v = Math.atan2(yv, xv) / R, r = Math.hypot(xv, yv);
  const xh = r * (Math.cos(N * R) * Math.cos((v + w) * R) - Math.sin(N * R) * Math.sin((v + w) * R) * Math.cos(i * R)), yh = r * (Math.sin(N * R) * Math.cos((v + w) * R) + Math.cos(N * R) * Math.sin((v + w) * R) * Math.cos(i * R));
  let lon = Math.atan2(yh, xh) / R;
  const S = sunLon(d), Lm = rev(N + w + M), Dd = Lm - S.L, F = Lm - N, Ms = S.M, Mm = M, s = (x) => Math.sin(x * R);
  lon += -1.274 * s(Mm - 2 * Dd) + 0.658 * s(2 * Dd) - 0.186 * s(Ms) - 0.059 * s(2 * Mm - 2 * Dd) - 0.057 * s(Mm - 2 * Dd + Ms) + 0.053 * s(Mm + 2 * Dd) + 0.046 * s(2 * Dd - Ms) + 0.041 * s(Mm - Ms) - 0.035 * s(Dd) - 0.031 * s(Mm + Ms) - 0.015 * s(2 * F - 2 * Dd) + 0.011 * s(Mm - 4 * Dd);
  return rev(lon);
}
export const lonAt = (y, m, D, hVN = 12) => { const d = dayNum(y, m, D, hVN - 7); return { sun: sunLon(d).lon, moon: moonLon(d) }; };
export const signOf = (lon) => Math.floor(rev(lon) / 30);
// Pha trăng theo góc lệch Trăng − Mặt Trời (8 pha, mỗi pha 45°, lệch nửa pha để "trăng tròn" quanh 180°)
export const phaseOf = (sun, moon) => { const el = rev(moon - sun); return { el, k: Math.floor(rev(el + 22.5) / 45), lit: Math.round((1 - Math.cos(el * R)) * 50) }; };

// Cung Mặt Trời / Mặt Trăng lúc sinh. Không có giờ sinh: tính lúc 0h và 24h; nếu khác cung thì báo "giáp ranh"
export function chart({ d, m, y, h = null }) {
  const at = (hh) => lonAt(y, m, d, hh), a = at(h ?? 0), b = at(h ?? 24), mid = at(h ?? 12);
  const sun = signOf(mid.sun), moonA = signOf(a.moon), moonB = signOf(b.moon), sunA = signOf(a.sun), sunB = signOf(b.sun);
  return { sun, sunCusp: h == null && sunA !== sunB ? [sunA, sunB] : null, moon: h == null ? signOf(mid.moon) : moonA, moonMaybe: h == null && moonA !== moonB ? [moonA, moonB] : null };
}

// ---------- Dữ liệu cung ----------
export const SIGN = [
  ['Bạch Dương', '♈', 'Aries', '21/3–19/4', 'Lửa', 'Khởi xướng', 'Sao Hoả'], ['Kim Ngưu', '♉', 'Taurus', '20/4–20/5', 'Đất', 'Kiên định', 'Sao Kim'],
  ['Song Tử', '♊', 'Gemini', '21/5–21/6', 'Khí', 'Linh hoạt', 'Sao Thuỷ'], ['Cự Giải', '♋', 'Cancer', '22/6–22/7', 'Nước', 'Khởi xướng', 'Mặt Trăng'],
  ['Sư Tử', '♌', 'Leo', '23/7–22/8', 'Lửa', 'Kiên định', 'Mặt Trời'], ['Xử Nữ', '♍', 'Virgo', '23/8–22/9', 'Đất', 'Linh hoạt', 'Sao Thuỷ'],
  ['Thiên Bình', '♎', 'Libra', '23/9–22/10', 'Khí', 'Khởi xướng', 'Sao Kim'], ['Bọ Cạp', '♏', 'Scorpio', '23/10–21/11', 'Nước', 'Kiên định', 'Sao Hoả · Diêm Vương'],
  ['Nhân Mã', '♐', 'Sagittarius', '22/11–21/12', 'Lửa', 'Linh hoạt', 'Sao Mộc'], ['Ma Kết', '♑', 'Capricorn', '22/12–19/1', 'Đất', 'Khởi xướng', 'Sao Thổ'],
  ['Bảo Bình', '♒', 'Aquarius', '20/1–18/2', 'Khí', 'Kiên định', 'Sao Thổ · Thiên Vương'], ['Song Ngư', '♓', 'Pisces', '19/2–20/3', 'Nước', 'Linh hoạt', 'Sao Mộc · Hải Vương'],
].map(([ten, ky, en, ngay, nt, tc, hanh]) => ({ ten, ky, en, ngay, nt, tc, hanh }));
export const PHASE = ['🌑 Trăng non', '🌒 Trăng lưỡi liềm đầu tháng', '🌓 Bán nguyệt đầu tháng', '🌔 Trăng gần tròn', '🌕 Trăng tròn', '🌖 Trăng khuyết dần', '🌗 Bán nguyệt cuối tháng', '🌘 Trăng lưỡi liềm cuối tháng'];

// ---------- v2: Cung Mọc, Thiên Đỉnh, 5 hành tinh, thần số mở rộng (thiết kế thay-xem) ----------
// Giờ sao Greenwich (Meeus, Astronomical Algorithms, công thức 12.4), độ
export const gmst = (jdUT) => { const T = (jdUT - 2451545) / 36525; return rev(280.46061837 + 360.98564736629 * (jdUT - 2451545) + 0.000387933 * T * T - (T * T * T) / 38710000); };
export const jdOf = (y, m, D, utH) => dayNum(y, m, D, utH) + 2451543.5; // dayNum của Schlyter: 0 = 31/12/1999 0h UT
const obl = (d) => 23.4393 - 3.563e-7 * d;
// Cung Mọc = điểm hoàng đạo mọc ở chân trời đông: λ = atan2(cos θ, −(sin θ cos ε + tan φ sin ε)), θ = giờ sao địa phương (Meeus ch. 14, Wikipedia "Ascendant")
export function angles(y, m, D, hLocal, lat, lon, tz = 7) {
  const ut = hLocal - tz, d = dayNum(y, m, D, ut), th = rev(gmst(jdOf(y, m, D, ut)) + lon), e = obl(d) * R, t = th * R, f = lat * R;
  const asc = rev(Math.atan2(Math.cos(t), -(Math.sin(t) * Math.cos(e) + Math.tan(f) * Math.sin(e))) / R);
  const mc = rev(Math.atan2(Math.sin(t), Math.cos(t) * Math.cos(e)) / R);
  return { asc, mc, lst: th };
}
// Hành tinh (Schlyter, phần tử quỹ đạo theo d): N, i, w, a, e, M
const EL = {
  thuy: (d) => [48.3313 + 3.24587e-5 * d, 7.0047 + 5e-8 * d, 29.1241 + 1.01444e-5 * d, 0.387098, 0.205635 + 5.59e-10 * d, 168.6562 + 4.0923344368 * d],
  kim: (d) => [76.6799 + 2.4659e-5 * d, 3.3946 + 2.75e-8 * d, 54.891 + 1.38374e-5 * d, 0.72333, 0.006773 - 1.302e-9 * d, 48.0052 + 1.6021302244 * d],
  hoa: (d) => [49.5574 + 2.11081e-5 * d, 1.8497 - 1.78e-8 * d, 286.5016 + 2.92961e-5 * d, 1.523688, 0.093405 + 2.516e-9 * d, 18.6021 + 0.5240207766 * d],
  moc: (d) => [100.4542 + 2.76854e-5 * d, 1.303 - 1.557e-7 * d, 273.8777 + 1.64505e-5 * d, 5.20256, 0.048498 + 4.469e-9 * d, 19.895 + 0.0830853001 * d],
  tho: (d) => [113.6634 + 2.3898e-5 * d, 2.4886 - 1.081e-7 * d, 339.3939 + 2.97661e-5 * d, 9.55475, 0.055546 - 9.499e-9 * d, 316.967 + 0.0334442282 * d],
};
function helio([N, i, w, a, e, M0]) { const M = rev(M0); let E = M + (e / R) * Math.sin(M * R) * (1 + e * Math.cos(M * R)); for (let k = 0; k < 8; k++) E -= (E - (e / R) * Math.sin(E * R) - M) / (1 - e * Math.cos(E * R));
  const xv = a * (Math.cos(E * R) - e), yv = a * Math.sqrt(1 - e * e) * Math.sin(E * R), v = Math.atan2(yv, xv) / R, r = Math.hypot(xv, yv);
  return [r * (Math.cos(N * R) * Math.cos((v + w) * R) - Math.sin(N * R) * Math.sin((v + w) * R) * Math.cos(i * R)), r * (Math.sin(N * R) * Math.cos((v + w) * R) + Math.cos(N * R) * Math.sin((v + w) * R) * Math.cos(i * R)), M]; }
export function planets(y, m, D, hLocal, tz = 7) {
  const d = dayNum(y, m, D, hLocal - tz), S = sunLon(d), rs = (() => { const e = 0.016709, E = S.M + (e / R) * Math.sin(S.M * R) * (1 + e * Math.cos(S.M * R)); return Math.hypot(Math.cos(E * R) - e, Math.sqrt(1 - e * e) * Math.sin(E * R)); })();
  const xs = rs * Math.cos(S.lon * R), ys = rs * Math.sin(S.lon * R), out = {};
  const Mj = rev(EL.moc(d)[5]), Ms = rev(EL.tho(d)[5]);
  for (const k of Object.keys(EL)) { const [xh, yh] = helio(EL[k](d)); let lon = rev(Math.atan2(yh + ys, xh + xs) / R);
    if (k === 'moc') lon += -0.332 * Math.sin((2 * Mj - 5 * Ms - 67.6) * R) - 0.056 * Math.sin((2 * Mj - 2 * Ms + 21) * R) + 0.042 * Math.sin((3 * Mj - 5 * Ms + 21) * R) - 0.036 * Math.sin((Mj - 2 * Ms) * R) + 0.022 * Math.cos((Mj - Ms) * R) + 0.023 * Math.sin((2 * Mj - 3 * Ms + 52) * R) - 0.016 * Math.sin((Mj - 5 * Ms - 69) * R);
    if (k === 'tho') lon += 0.812 * Math.sin((2 * Mj - 5 * Ms - 67.6) * R) - 0.229 * Math.cos((2 * Mj - 4 * Ms - 2) * R) + 0.119 * Math.sin((Mj - 2 * Ms - 3) * R) + 0.046 * Math.sin((2 * Mj - 6 * Ms - 69) * R) + 0.014 * Math.sin((Mj - 3 * Ms + 32) * R);
    out[k] = rev(lon); }
  return out;
}
// Toạ độ nơi sinh: 63 tỉnh thành (trước sáp nhập 2025, theo nơi sinh trên giấy tờ), toạ độ tỉnh lỵ làm tròn 0,1°. Cung Mọc đổi ~1 cung mỗi 2 giờ; sai 0,1° chỉ lệch < 0,2°.
// 'Nước ngoài / khác' = null: người dùng nhập vĩ độ, kinh độ, múi giờ.
export const NOI_SINH = { 'Hà Nội': [21.0, 105.8], 'TP. Hồ Chí Minh': [10.8, 106.7], 'Hải Phòng': [20.9, 106.7], 'Đà Nẵng': [16.1, 108.2], 'Cần Thơ': [10.0, 105.8], 'An Giang (Long Xuyên)': [10.4, 105.4], 'Bà Rịa – Vũng Tàu': [10.4, 107.1], 'Bạc Liêu': [9.3, 105.7], 'Bắc Giang': [21.3, 106.2], 'Bắc Kạn': [22.1, 105.8], 'Bắc Ninh': [21.2, 106.1], 'Bến Tre': [10.2, 106.4], 'Bình Dương (Thủ Dầu Một)': [11.0, 106.7], 'Bình Định (Quy Nhơn)': [13.8, 109.2], 'Bình Phước (Đồng Xoài)': [11.5, 106.9], 'Bình Thuận (Phan Thiết)': [10.9, 108.1], 'Cà Mau': [9.2, 105.2], 'Cao Bằng': [22.7, 106.3], 'Đắk Lắk (Buôn Ma Thuột)': [12.7, 108.0], 'Đắk Nông (Gia Nghĩa)': [12.0, 107.7], 'Điện Biên': [21.4, 103.0], 'Đồng Nai (Biên Hoà)': [10.9, 106.8], 'Đồng Tháp (Cao Lãnh)': [10.5, 105.6], 'Gia Lai (Pleiku)': [14.0, 108.0], 'Hà Giang': [22.8, 105.0], 'Hà Nam (Phủ Lý)': [20.5, 105.9], 'Hà Tĩnh': [18.3, 105.9], 'Hải Dương': [20.9, 106.3], 'Hậu Giang (Vị Thanh)': [9.8, 105.5], 'Hoà Bình': [20.8, 105.3], 'Hưng Yên': [20.6, 106.1], 'Khánh Hoà (Nha Trang)': [12.2, 109.2], 'Kiên Giang (Rạch Giá)': [10.0, 105.1], 'Kon Tum': [14.4, 108.0], 'Lai Châu': [22.4, 103.5], 'Lâm Đồng (Đà Lạt)': [11.9, 108.4], 'Lạng Sơn': [21.9, 106.8], 'Lào Cai': [22.5, 104.0], 'Long An (Tân An)': [10.5, 106.4], 'Nam Định': [20.4, 106.2], 'Nghệ An (Vinh)': [18.7, 105.7], 'Ninh Bình': [20.3, 106.0], 'Ninh Thuận (Phan Rang)': [11.6, 109.0], 'Phú Thọ (Việt Trì)': [21.3, 105.4], 'Phú Yên (Tuy Hoà)': [13.1, 109.3], 'Quảng Bình (Đồng Hới)': [17.5, 106.6], 'Quảng Nam (Tam Kỳ)': [15.6, 108.5], 'Quảng Ngãi': [15.1, 108.8], 'Quảng Ninh (Hạ Long)': [21.0, 107.1], 'Quảng Trị (Đông Hà)': [16.8, 107.1], 'Sóc Trăng': [9.6, 106.0], 'Sơn La': [21.3, 103.9], 'Tây Ninh': [11.3, 106.1], 'Thái Bình': [20.4, 106.3], 'Thái Nguyên': [21.6, 105.8], 'Thanh Hoá': [19.8, 105.8], 'Thừa Thiên Huế (Huế)': [16.5, 107.6], 'Tiền Giang (Mỹ Tho)': [10.4, 106.4], 'Trà Vinh': [9.9, 106.3], 'Tuyên Quang': [21.8, 105.2], 'Vĩnh Long': [10.3, 106.0], 'Vĩnh Phúc (Vĩnh Yên)': [21.3, 105.6], 'Yên Bái': [21.7, 104.9], 'Nước ngoài / khác (nhập toạ độ)': null };
export const NOI_KHAC = 'Nước ngoài / khác (nhập toạ độ)';
// Giờ chuẩn lúc sinh: miền Nam 1959-01-01 → 1975-06-13 dùng UTC+8 (Wikipedia "Time in Vietnam"); còn lại +7
export const tzVN = (y, m, D, lat) => (lat < 17 && (y > 1959 || (y === 1959 && m >= 1)) && (y < 1975 || (y === 1975 && (m < 6 || (m === 6 && D < 13)))) ? 8 : 7);
// Thần số mở rộng
export const maturity = (lp, ex) => reduce(lp + ex);
export function pinnacles(d, m, y, lp) { const D = reduce(d, false), M = reduce(m, false), Y = reduce(sumDigits(y), false), p1 = reduce(M + D), p2 = reduce(D + Y), p3 = reduce(p1 + p2), p4 = reduce(M + Y), end1 = 36 - reduce(lp, false);
  return { dinh: [p1, p2, p3, p4], tuoi: [[0, end1], [end1 + 1, end1 + 9], [end1 + 10, end1 + 18], [end1 + 19, null]], thu: [Math.abs(M - D), Math.abs(D - Y), Math.abs(Math.abs(M - D) - Math.abs(D - Y)), Math.abs(M - Y)] }; }
export function karmic(d, m, y, name) { const out = []; const pre = (n) => { let x = n; while (x > 19 && !MASTER.has(x)) x = sumDigits(x); return x; };
  const lpPre = reduce(d) + reduce(m) + reduce(sumDigits(y)); if ([13, 14, 16, 19].includes(pre(lpPre))) out.push(['chủ đạo', pre(lpPre)]); if ([13, 14, 16, 19].includes(d)) out.push(['ngày sinh', d]); return out; }
export function grid(d, m, y) { const c = Array(10).fill(0); for (const ch of `${d}${m}${y}`) if (ch !== '0') c[+ch]++; const has = (s) => [...s].every((k) => c[+k] > 0), none = (s) => [...s].every((k) => c[+k] === 0);
  const AR = ['123', '456', '789', '147', '258', '369', '159', '357']; return { c, co: AR.filter(has), trong: AR.filter(none) }; }
