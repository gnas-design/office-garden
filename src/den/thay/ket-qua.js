// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🔮 Thầy xem v2: tính lá số + dựng nội dung 2 cột theo cụm (thiết kế thay-xem, ảnh 52 / 57; mockup thayxem2.html?s=3|8). Hàm thuần, không DOM
// (check-thay chạy thẳng). Nội dung: so-chi-tiet.js (thần số học), sao-chi-tiet.js (chiêm tinh). Không có "Lá của ngày" (chỉ ở đền chính).
// Người (p): { ten?, d, m, y, h? (giờ địa phương, số thập phân), noi?, lat?, lon?, tz? } — chỉ ở máy này (localStorage), không gửi đi đâu.
import * as X from './thayxem.js';
import * as T from './loi.js';
import * as S from './so-chi-tiet.js';
import * as A from './sao-chi-tiet.js';
import { esc } from '../card.js';

const pad = (n) => String(n).padStart(2, '0');
const sumY = (y) => String(y).split('').reduce((a, c) => a + +c, 0);
export const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const personKey = (p) => [X.plain(p.ten || ''), p.d, p.m, p.y, p.h ?? '', p.lat ?? '', p.lon ?? ''].join('|');
const ky = (k) => `${X.SIGN[k].ky}︎`; // ︎: ký hiệu cung không thành emoji
const li = (a) => `<ul>${a.map((x) => `<li>${x}</li>`).join('')}</ul>`;
const NT_IC = { Lửa: '🔥', Đất: '⛰️', Khí: '💨', Nước: '💧' };
const NT_C = { Lửa: '#f97316', Đất: '#a16207', Khí: '#38bdf8', Nước: '#6366f1' };
export const PL = { thuy: ['☿', 'Sao Thuỷ', 'cách nghĩ, nói, học', A.SAO_THUY], kim: ['♀', 'Sao Kim', 'cách yêu, gu, điều trân trọng', A.SAO_KIM], hoa: ['♂', 'Sao Hoả', 'động lực, cách hành động', A.SAO_HOA], moc: ['♃', 'Sao Mộc', 'lộc, chỗ con dễ lớn lên', A.SAO_MOC], tho: ['♄', 'Sao Thổ', 'bài học, kỷ luật', A.SAO_THO] };

// Giờ chuẩn lúc sinh: người nhập tz (nước ngoài) thì dùng, không thì theo Việt Nam (miền Nam 1959 → 13/06/1975 là UTC+8).
export const tzOf = (p) => (Number.isFinite(p.tz) ? p.tz : X.tzVN(p.y, p.m, p.d, Number.isFinite(p.lat) ? p.lat : 21));

// Tính toàn bộ lá số. N = hôm nay { d, m, y }.
export function reading(p, N) {
  const lp = X.lifePath(p.d, p.m, p.y), hasName = !!(p.ten && X.plain(p.ten));
  const ex = hasName ? X.expression(p.ten) : null, su = hasName ? X.soulUrge(p.ten) : null, pe = hasName ? X.personality(p.ten) : null;
  const py = X.personalYear(p.d, p.m, N.y), pm = X.personalMonth(py, N.m), pd = X.personalDay(pm, N.d);
  const so = { lp, bd: p.d, ex, su, pe, ma: hasName ? X.maturity(lp, ex) : null, pn: X.pinnacles(p.d, p.m, p.y, lp), kar: X.karmic(p.d, p.m, p.y, p.ten), g: X.grid(p.d, p.m, p.y), py, pm, pd,
    how: [X.reduce(p.d), X.reduce(p.m), X.reduce(sumY(p.y))] };
  // Chiêm tinh: lonAt / chart nhận giờ theo UTC+7, nên đổi giờ địa phương (tz) sang "giờ +7"
  const tz = tzOf(p), hasH = Number.isFinite(p.h), h7 = hasH ? p.h - tz + 7 : null, ch = X.chart({ d: p.d, m: p.m, y: p.y, h: h7 });
  const hasPlace = Number.isFinite(p.lat) && Number.isFinite(p.lon), an = hasH && hasPlace ? X.angles(p.y, p.m, p.d, p.h, p.lat, p.lon, tz) : null;
  const pl = X.planets(p.y, p.m, p.d, hasH ? p.h : 12, tz), pl0 = hasH ? null : X.planets(p.y, p.m, p.d, 0, tz), pl1 = hasH ? null : X.planets(p.y, p.m, p.d, 24, tz);
  const plSign = {}; for (const k of Object.keys(PL)) { const s = X.signOf(pl[k]); plSign[k] = { s, lon: pl[k], maybe: pl0 && X.signOf(pl0[k]) !== X.signOf(pl1[k]) ? [X.signOf(pl0[k]), X.signOf(pl1[k])] : null }; }
  const sunLon = X.lonAt(p.y, p.m, p.d, h7 ?? 12);
  const asc = an ? X.signOf(an.asc) : null, el = { Lửa: 0, Đất: 0, Khí: 0, Nước: 0 }, md = { 'Khởi xướng': 0, 'Kiên định': 0, 'Linh hoạt': 0 };
  for (const k of [ch.sun, ch.moon, ...(asc != null ? [asc] : []), ...Object.values(plSign).map((v) => v.s)]) { el[X.SIGN[k].nt]++; md[X.SIGN[k].tc]++; }
  const now = X.lonAt(N.y, N.m, N.d, 12), mk = X.signOf(now.moon);
  const sao = { sun: ch.sun, cusp: ch.sunCusp, moon: ch.moon, moonMaybe: ch.moonMaybe, asc, an, tz, hasH, hasPlace, pl: plSign, sunLon: sunLon.sun, moonLon: sunLon.moon, el, md,
    today: { mk, sk: X.signOf(now.sun), ph: X.phaseOf(now.sun, now.moon) } };
  return { p, N, so, sao, hasName, chi: null };
}

// ---------- 12 lá bài (6 thần số + 6 chiêm tinh) + câu thầy nói khi lật ----------
const pickT = (arr, seed) => arr[seed % arr.length];
const fill = (s, c) => s.replace('{c}', c);
export function cards(R, seedStr) {
  const { so, sao } = R, h = (i) => hash(`${seedStr}|${i}`), base = (n) => (n > 9 ? n : n), nm = (k, n, i) => (n == null ? 'Lá này cần họ tên khai sinh, con cho thầy sau nhé.' : `${pickT(T.LAT_LA[k], h(i))} ${pickT(T.LAT_SO[base(n)] || T.LAT_SO[X.reduce(n, false)], h(i + 50))}`);
  const SN = (k) => X.SIGN[k].ten, firstSentence = (t) => (String(t).match(/^[^.!?]*[.!?]/) || [t])[0];
  const moonTxt = sao.moonMaybe ? `${SN(sao.moonMaybe[0])} / ${SN(sao.moonMaybe[1])}` : SN(sao.moon);
  return [
    { side: 'so', sec: 'so-nguoi', big: so.lp, lb: 'CHỦ ĐẠO', say: pickT(T.LAT_SO[so.lp], h(0)), gold: true },
    { side: 'so', sec: 'so-nguoi', big: X.reduce(so.bd), lb: 'NGÀY SINH', say: nm('ngay', X.reduce(so.bd), 1) },
    { side: 'so', sec: 'so-trong', big: so.su ?? '?', lb: 'LINH HỒN', say: nm('linh', so.su, 2) },
    { side: 'so', sec: 'so-trong', big: so.ex ?? '?', lb: 'BIỂU ĐẠT', say: nm('bieu', so.ex, 3) },
    { side: 'so', sec: 'so-trong', big: so.pe ?? '?', lb: 'NHÂN CÁCH', say: nm('nhan', so.pe, 4) },
    { side: 'so', sec: 'so-van', big: so.py, lb: 'NĂM CÁ NHÂN', say: nm('nam', so.py, 5) },
    { side: 'sao', sec: 'sao-ba', big: sao.cusp ? '☯' : ky(sao.sun), lb: 'MẶT TRỜI', say: pickT(T.LAT_CUNG[sao.sun], h(6)) },
    { side: 'sao', sec: 'sao-ba', big: sao.moonMaybe ? '?' : ky(sao.moon), lb: 'MẶT TRĂNG', say: fill(pickT(T.LAT_TRANG, h(7)), moonTxt) },
    { side: 'sao', sec: 'sao-ba', big: sao.asc != null ? ky(sao.asc) : '?', lb: 'CUNG MỌC', say: sao.asc != null ? fill(pickT(T.LAT_MOC, h(8)), SN(sao.asc)) : `Lá Cung Mọc cần ${sao.hasH ? 'nơi sinh' : 'giờ sinh'}, con nhớ thì cho thầy nhé.` },
    { side: 'sao', sec: 'sao-yeu', big: '♀', lb: 'SAO KIM', say: `Sao Kim ở ${SN(sao.pl.kim.s)}: ${firstSentence(A.SAO_KIM[sao.pl.kim.s])}` },
    { side: 'sao', sec: 'sao-yeu', big: '♂', lb: 'SAO HOẢ', say: `Sao Hoả ở ${SN(sao.pl.hoa.s)}: ${firstSentence(A.SAO_HOA[sao.pl.hoa.s])}` },
    { side: 'sao', sec: 'sao-nay', big: X.PHASE[sao.today.ph.k].split(' ')[0], lb: 'TRỜI HÔM NAY', say: T.PHA_LOI[sao.today.ph.k] },
  ];
}
// Câu của thầy cho ảnh lưu: câu lật lá chủ đạo + câu đầu lời khuyên số chủ đạo
export const quoteOf = (R, seedStr) => `${cards(R, seedStr)[0].say} ${(String(S.SO_CHI_TIET[R.so.lp].loiKhuyen).match(/^[^.!?]*[.!?]/) || [''])[0]}`.trim();
// Lá hiếm: 1/20 mỗi lượt xem (theo người + ngày, nên lật lại cùng kết quả). Chỉ là hiệu ứng, không đổi gì.
export const isRare = (seedStr) => hash(`hiem|${seedStr}`) % 20 === 0;

// ---------- Cột trái: Thần số học, 4 cụm ----------
export const SO_NAV = [['so-nguoi', '🧭 Con người'], ['so-trong', '💗 Bên trong'], ['so-tai', '💎 Tài năng'], ['so-van', '🗻 Hành trình']];
export const SAO_NAV = [['sao-ba', '☀ Bộ ba'], ['sao-ban', '◎ Bản đồ sao'], ['sao-yeu', '💞 Yêu, nói, làm'], ['sao-nay', '🌌 Hôm nay']];
const cl = (id, title, body) => `<section class="cl" data-sec="${id}"><div class="ch">${title}</div><div class="cb">${body}</div></section>`;
const num = (n) => `<span class="num">${n}</span>`;
const sub = (t) => `<div class="sm2">${t}</div>`;
const askName = '<div class="ask">Cho thầy họ tên khai sinh để xem phần này (bấm ✏️ Sửa).</div>';

export function soHtml(R) {
  const { p, so, N } = R, D = S.SO_CHI_TIET[so.lp], k = so.kar;
  const nguoi = `<div class="kv">${num(so.lp)}<div><b>Số chủ đạo · ${D.ten}</b> <i>${D.tukhoa.join(' · ')}</i>${sub(`Ngày ${p.d} → ${so.how[0]} · tháng ${p.m} → ${so.how[1]} · năm ${p.y} → ${so.how[2]} · cộng → ${so.lp}`)}</div></div>
    <p>${D.tongQuan}</p><b>Điểm mạnh</b>${li(D.diemManh)}<b>Cần lưu ý</b>${li(D.canLuuY)}<b>Công việc</b>: ${D.congViec.moTa}${D.congViec.nghe ? li(D.congViec.nghe) : ''}
    <p><b>Tình cảm</b>: ${D.tinhCam}</p><p><b>Làm việc nhóm</b>: ${D.lamViecNhom}</p><p class="tip">💡 <b>Lời khuyên</b>: ${D.loiKhuyen}</p>
    <div class="kv">${num(p.d)}<div><b>Số ngày sinh ${p.d}</b>${sub(`rút gọn → ${X.reduce(p.d)}`)}</div></div><p>${S.NGAY_SINH[p.d]}</p>
    ${k.length ? `<div class="kv">${num('⚖')}<div><b>Nợ nghiệp</b>${sub(k.map(([w, n]) => `${w}: ${n}`).join(' · '))}</div></div>${k.map(([, n]) => `<p>${S.NO_NGHIEP[n]}</p>`).join('')}` : ''}`;
  const trong = R.hasName ? `<div class="kv">${num(so.su)}<div><b>Số linh hồn</b> ${sub('nguyên âm của họ tên: điều con thật sự muốn')}</div></div><p>${S.LINH_HON[so.su]}</p>
    <div class="kv">${num(so.pe)}<div><b>Số nhân cách</b> ${sub('phụ âm: người khác thấy con thế nào')}</div></div><p>${S.NHAN_CACH[so.pe]}</p>
    <div class="kv">${num(so.ex)}<div><b>Số biểu đạt</b> ${sub('cả họ tên: con làm gì thì toả sáng')}</div></div><p>${S.BIEU_DAT[so.ex]}</p>
    ${sub(`Tên tính: ${esc(X.plain(p.ten))}`)}` : askName;
  const c = so.g.c, cell = (n) => `<span class="${c[n] ? '' : 'e'}">${c[n] ? String(n).repeat(Math.min(c[n], 4)).split('').join(' ') : n}</span>`;
  const tai = `<div class="g3w"><div class="g3">${[3, 6, 9, 2, 5, 8, 1, 4, 7].map(cell).join('')}</div><div>${so.g.co.length ? so.g.co.map((a) => `✓ <b>${S.MUI_TEN[a].ten}</b> (${a.split('').join('-')})`).join('<br>') : 'Chưa có mũi tên đủ 3 số.'}${so.g.trong.length ? '<br>' + so.g.trong.map((a) => `○ <b>${S.MUI_TEN[a].ten} trống</b> (${a.split('').join('-')})`).join('<br>') : ''}</div></div>
    ${so.g.co.map((a) => `<p><b>${S.MUI_TEN[a].ten}</b>: ${S.MUI_TEN[a].co}</p>`).join('')}${so.g.trong.map((a) => `<p><b>${S.MUI_TEN[a].ten} (trống)</b>: ${S.MUI_TEN[a].trong}</p>`).join('')}
    <b>Từng ô trong biểu đồ</b><ul>${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<li>${S.SO_O[n][c[n] === 0 ? 'thieu' : c[n] === 1 ? 'mot' : 'nhieu']}</li>`).join('')}</ul>
    ${R.hasName ? `<div class="kv">${num(so.ma)}<div><b>Số trưởng thành</b>${sub(`chủ đạo ${so.lp} + biểu đạt ${so.ex}`)}</div></div><p>${S.TRUONG_THANH[so.ma]}</p>` : askName}`;
  const age = N.y - p.y, pn = so.pn;
  const van = `<b>⛰ 4 đỉnh cao cuộc đời</b>${pn.dinh.map((d, i) => { const [a, b] = pn.tuoi[i], on = age >= a && (b == null || age <= b); return `<div class="kv${on ? ' on' : ''}">${num(d)}<div><b>Đỉnh ${i + 1} · ${a}–${b ?? '…'} tuổi</b>${on ? ' <i>(con đang ở đây)</i>' : ''}<p>${S.DINH_CAO[d]}</p></div></div>`; }).join('')}
    <b>🧗 4 thử thách</b>${pn.thu.map((t, i) => `<div class="kv">${num(t)}<div><b>Thử thách ${i + 1}</b><p>${S.THU_THACH[t]}</p></div></div>`).join('')}
    <b>📆 Thời vận</b><div class="kv">${num(so.py)}<div><b>Năm cá nhân ${N.y} · ${S.NAM_CA_NHAN[so.py].chuDe}</b><p>${S.NAM_CA_NHAN[so.py].loi}</p>Nên${li(S.NAM_CA_NHAN[so.py].nen)}Tránh${li(S.NAM_CA_NHAN[so.py].tranh)}</div></div>
    <div class="kv">${num(so.pm)}<div><b>Tháng cá nhân (tháng ${N.m})</b><p>${S.THANG_CA_NHAN[so.pm]}</p></div></div>
    <div class="kv">${num(so.pd)}<div><b>Ngày cá nhân hôm nay (${N.d}/${N.m})</b><p>${S.NGAY_CA_NHAN[so.pd]}</p></div></div>`;
  return cl('so-nguoi', '🧭 Con người con · cốt lõi', nguoi) + cl('so-trong', '💗 Bên trong và bên ngoài', trong) + cl('so-tai', '💎 Tài năng · biểu đồ ngày sinh', tai) + cl('so-van', '🗻 Hành trình + 📆 Thời vận', van);
}

// Vòng 12 cung (SVG): 0° Bạch Dương ở trên, các hành tinh + AC ở vòng trong
export function wheelSvg(R, size = 200) {
  const { sao } = R, r = size / 2 - 4, rad = (d) => ((d - 90) * Math.PI) / 180, P = (d, rr) => [Math.cos(rad(d)) * rr, Math.sin(rad(d)) * rr].map((v) => v.toFixed(1));
  let s = `<svg class="wheel" width="${size}" height="${size}" viewBox="${-size / 2} ${-size / 2} ${size} ${size}"><circle r="${r}" fill="#1e1b4b"/><circle r="${r * 0.74}" fill="#2e1065"/><circle r="${r * 0.45}" fill="#1e1b4b"/>`;
  for (let i = 0; i < 12; i++) { const [x1, y1] = P(i * 30, r * 0.74), [x2, y2] = P(i * 30, r), [tx, ty] = P(i * 30 + 15, r * 0.87); s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#fde68a" stroke-opacity=".5"/><text x="${tx}" y="${(+ty + 4).toFixed(1)}" font-size="${r * 0.13}" text-anchor="middle" fill="#fde68a">${ky(i)}</text>`; }
  const pts = [['☉', sao.sunLon, '#fbbf24'], ...(sao.hasH ? [['☽', sao.moonLon, '#e9d5ff']] : []), ...Object.entries(PL).map(([k, [g]]) => [g, sao.pl[k].lon, { thuy: '#93c5fd', kim: '#f9a8d4', hoa: '#f87171', moc: '#fcd34d', tho: '#cbd5e1' }[k]]), ...(sao.an ? [['AC', sao.an.asc, '#86efac'], ['MC', sao.an.mc, '#5eead4']] : [])];
  pts.sort((a, b) => a[1] - b[1]); let last = -99, lane = 0;
  for (const [g, d, c] of pts) { lane = d - last < 9 ? (lane + 1) % 2 : 0; last = d; const [x, y] = P(d, r * (0.6 - lane * 0.1)); s += `<circle cx="${x}" cy="${y}" r="${r * 0.085}" fill="${c}"/><text x="${x}" y="${(+y + r * 0.04).toFixed(1)}" font-size="${g.length > 1 ? r * 0.07 : r * 0.11}" font-weight="900" text-anchor="middle" fill="#1e1b4b">${g}</text>`; }
  return s + '</svg>';
}

export function saoHtml(R) {
  const { p, sao } = R, SN = (k) => X.SIGN[k].ten, Tr = A.MAT_TROI[sao.sun], Mo = A.MAT_TRANG[sao.moon], Ac = sao.asc != null ? A.CUNG_MOC[sao.asc] : null;
  const timeNote = sao.hasH ? `${pad(Math.floor(p.h))}:${pad(Math.round((p.h % 1) * 60))} (UTC+${sao.tz})` : 'chưa có giờ sinh: tính lúc 12 giờ trưa';
  const cusp = sao.cusp ? `<div class="cusp">☯ Con sinh ngày <b>giáp ranh ${SN(sao.cusp[0])} / ${SN(sao.cusp[1])}</b>: Mặt Trời đổi cung trong ngày đó. Cho thầy giờ sinh để chắc; tạm xem ${SN(sao.sun)} (lúc 12 giờ trưa).</div>` : '';
  const ba = `${cusp}<div class="kv">${num(ky(sao.sun))}<div><b>Mặt Trời ${SN(sao.sun)}</b>: con là ai${sub(`${X.SIGN[sao.sun].ngay} · ${NT_IC[X.SIGN[sao.sun].nt]} ${X.SIGN[sao.sun].nt} · ${X.SIGN[sao.sun].tc} · 🪐 ${X.SIGN[sao.sun].hanh}`)}</div></div>
    <div class="kv">${num(sao.moonMaybe ? '?' : ky(sao.moon))}<div><b>Mặt Trăng ${sao.moonMaybe ? `${SN(sao.moonMaybe[0])} hoặc ${SN(sao.moonMaybe[1])}` : SN(sao.moon)}</b>: con cảm thấy gì${sub(sao.moonMaybe ? 'Trăng đổi cung trong ngày con sinh: cho thầy giờ sinh để chắc' : sao.hasH ? 'có giờ sinh, tính khá đúng' : 'chưa có giờ sinh, tính lúc 12 giờ trưa')}</div></div>
    <div class="kv">${num(sao.asc != null ? ky(sao.asc) : '?')}<div><b>Cung Mọc${sao.asc != null ? ` ${SN(sao.asc)}` : ''}</b>: người ta thấy gì${sub(sao.asc != null ? `${sao.an.asc.toFixed(1)}° · Thiên Đỉnh (MC) ${SN(X.signOf(sao.an.mc))}` : sao.hasH ? 'cần nơi sinh (bấm ✏️ Sửa)' : 'cần giờ sinh + nơi sinh (bấm ✏️ Sửa)')}</div></div>
    <p class="sm2">${A.BO_BA}</p>
    <b>☀ Mặt Trời ${SN(sao.sun)}</b><p>${Tr.tongQuan}</p><b>Điểm mạnh</b>${li(Tr.diemManh)}<b>Cần lưu ý</b>${li(Tr.canLuuY)}<p><b>Công việc</b>: ${Tr.congViec}</p>${Tr.ngheGoiY ? li(Tr.ngheGoiY) : ''}
    <p><b>Tình yêu</b>: ${Tr.tinhYeu}</p><p><b>Bạn bè</b>: ${Tr.banBe}</p><p class="tip">💡 <b>Lời khuyên</b>: ${Tr.loiKhuyen}</p>
    <b>☾ Mặt Trăng ${sao.moonMaybe ? SN(sao.moonMaybe[0]) + ' (hoặc ' + SN(sao.moonMaybe[1]) + ')' : SN(sao.moon)}</b><p>${Mo.camXuc}</p><p><b>Khi buồn</b>: ${Mo.canGi}</p><p class="tip">💡 ${Mo.loiKhuyen}</p>
    ${Ac ? `<b>↑ Cung Mọc ${SN(sao.asc)}</b><p>${Ac.anTuong}</p><p>${Ac.phongCach}</p><p class="tip">💡 ${Ac.loiKhuyen}</p>` : ''}`;
  const top = Object.entries(sao.el).sort((a, b) => b[1] - a[1]), lack = top.filter(([, v]) => v === 0), mtop = Object.entries(sao.md).sort((a, b) => b[1] - a[1]);
  const tot = top.reduce((a, [, v]) => a + v, 0) || 1;
  const ban = `<div class="wh">${wheelSvg(R, 210)}</div>${sub(`${timeNote}${p.noi ? ` · ${esc(p.noi)}` : ''} · nhà theo cung trọn (whole sign)`)}
    <b>Cân bằng nguyên tố</b>${top.map(([k, v]) => `<div class="ntbar"><span class="nl">${NT_IC[k]} ${k}</span><span class="tr"><i style="width:${Math.round((v / tot) * 100)}%;background:${NT_C[k]}"></i></span><b>${v}</b></div>`).join('')}
    <p><b>Trội ${top[0][0]}</b>: ${A.NGUYEN_TO[top[0][0]].troi}</p>${lack.map(([k]) => `<p><b>Thiếu ${k}</b>: ${A.NGUYEN_TO[k].thieu}</p>`).join('')}
    <p><b>Trội ${mtop[0][0]}</b>: ${A.TINH_CHAT[mtop[0][0]].troi}</p>${mtop.filter(([, v]) => v === 0).map(([k]) => `<p><b>Ít ${k}</b>: ${A.TINH_CHAT[k].thieu}</p>`).join('')}`;
  const yeu = Object.entries(PL).map(([k, [g, ten, y, tb]]) => { const v = sao.pl[k]; return `<div class="kv">${num(g)}<div><b>${ten} ở ${SN(v.s)}</b> ${ky(v.s)}${sub(`${y}${v.maybe ? ` · đổi cung trong ngày sinh (${SN(v.maybe[0])} / ${SN(v.maybe[1])}), cho thầy giờ sinh để chắc` : ''}`)}<p>${tb[v.s]}</p></div></div>`; }).join('');
  const td = sao.today, ph = X.PHASE[td.ph.k];
  const nay = `<div class="sky"><div class="mo">${ph.split(' ')[0]}</div><div><b>Bầu trời hôm nay ${R.N.d}/${R.N.m}</b><br>Mặt Trăng ở <b>${ky(td.mk)} ${SN(td.mk)}</b> · ${ph.slice(ph.indexOf(' ') + 1)} (sáng ${td.ph.lit}%) · Mặt Trời ở ${SN(td.sk)}</div></div>
    <p>🌟 ${T.TRANG_NAY[td.mk]}</p><p>🌙 ${T.PHA_LOI[td.ph.k]}</p>`;
  return cl('sao-ba', '☀ Bộ ba của con', ba) + cl('sao-ban', '◎ Bản đồ sao + nguyên tố', ban) + cl('sao-yeu', '💞 Yêu, nói, làm, lộc, bài học', yeu) + cl('sao-nay', '🌌 Bầu trời hôm nay', nay);
}

// ❔ Căn cứ: cách tính + quy tắc chọn khi nguồn lệch + nguồn đã đọc (chỉ dòng docDuoc)
export function canCuHtml(side) {
  const M = side === 'so' ? S : A, rules = side === 'so' ? S.QUY_TAC : A.DU_KIEN;
  const how = side === 'so'
    ? 'Bảng chữ Pythagoras A J S = 1 … I R = 9; tên bỏ dấu (Đ → D). Số chủ đạo rút gọn riêng ngày, tháng, năm rồi cộng, giữ 11 / 22 / 33.'
    : 'Hoàng đạo nhiệt đới (tropical). Mặt Trời, Mặt Trăng, Thuỷ, Kim, Hoả, Mộc, Thổ tính theo công thức thiên văn của Paul Schlyter (kiểm với ví dụ sách Meeus, Astronomical Algorithms: Trăng 47.a, Mặt Trời 25.a, Sao Kim 33.a); Cung Mọc / Thiên Đỉnh theo giờ sao Greenwich (Meeus 12.4) + vĩ độ nơi sinh (Meeus ch. 14). Giờ chuẩn lịch sử: miền Nam 1959 → 13/06/1975 dùng UTC+8. Nơi sinh: toạ độ tỉnh lỵ 63 tỉnh thành (0,1°).';
  const doTin = Object.entries(M.DO_TIN).map(([k, v]) => `<li><b>${k}</b>: ${v}</li>`).join('');
  const src = M.NGUON.filter((n) => n.docDuoc).map((n) => `<li>${esc(n.ten)} <span class="sm2">· ${esc(n.dungCho || '')}</span></li>`).join('');
  return `<div class="cancu"><b>❔ Căn cứ · ${side === 'so' ? 'Thần số học' : 'Chiêm tinh'}</b><p>${how}</p><b>Quy tắc khi các nguồn lệch nhau</b>${li(rules)}<b>Số nguồn đối chiếu từng bảng</b><ul>${doTin}</ul><b>Nguồn đã đọc</b><ul>${src}</ul></div>`;
}

// 💞 Độ hợp hai người: nguyên tố cung Mặt Trời (HOP_NGUYEN_TO) ± số chủ đạo cùng nhóm (1-5-7 · 2-4-8 · 3-6-9) — nói chung, vui, không phán
const NHOM = (n) => [[1, 5, 7], [2, 4, 8], [3, 6, 9]].findIndex((g) => g.includes(X.reduce(n, false)));
export function hop(Ra, Rb, seedStr) {
  const ea = X.SIGN[Ra.sao.sun].nt, eb = X.SIGN[Rb.sao.sun].nt, H = A.HOP_NGUYEN_TO[`${ea}-${eb}`] || A.HOP_NGUYEN_TO[`${eb}-${ea}`];
  const same = NHOM(Ra.so.lp) === NHOM(Rb.so.lp), pct = Math.max(40, Math.min(96, H.diem + (Ra.so.lp === Rb.so.lp ? 6 : same ? 4 : -3)));
  const lv = pct >= 80 ? 'cao' : pct >= 65 ? 'vua' : 'thap';
  return { pct, say: pickT(T.HOP[lv], hash(seedStr)), loi: H.loi, ea, eb, same };
}
export function hopHtml(Ra, Rb, h) {
  const n = (R) => esc(R.p.ten || `${pad(R.p.d)}/${pad(R.p.m)}/${R.p.y}`), SN = (k) => X.SIGN[k].ten;
  return cl('hop', `💞 Độ hợp: ${n(Ra)} ✕ ${n(Rb)}`, `<div class="hopn">${h.pct}%</div><p class="tip">"${h.say}"</p>
    <div class="kv">${num(`${Ra.so.lp}✕${Rb.so.lp}`)}<div><b>Số chủ đạo ${Ra.so.lp} ✕ ${Rb.so.lp}</b>${sub(h.same ? 'cùng nhóm số (1-5-7 · 2-4-8 · 3-6-9): dễ hiểu nhịp nhau' : 'khác nhóm số: học được ở nhau nhiều')}</div></div>
    <div class="kv">${num(`${NT_IC[h.ea]}${NT_IC[h.eb]}`)}<div><b>${SN(Ra.sao.sun)} ✕ ${SN(Rb.sao.sun)}</b>${sub(`${h.ea} ✕ ${h.eb}`)}</div></div><p>${h.loi}</p>
    <p class="sm2">Thầy chỉ nói chung theo số chủ đạo và nguyên tố cung Mặt Trời; thương nhau là ở cách hai con đối xử với nhau.</p>`);
}
