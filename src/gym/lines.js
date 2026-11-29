// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ chọn câu của PT Bảo Sáu Múi (thiết kế gym). Kho câu nằm ở chunk lười ptLines.js (sinh từ
// nạp khi vào gym; chưa nạp xong thì chỉ có vài câu hệ thống (SYS). KHÔNG AI, không mạng: chữ chỉ hiện ở máy chính người tập.
// 4 chế độ (lưu máy 'gym-pt-mode'): strong Cà khịa mạnh · light Cà khịa nhẹ (mặc định) · cheer Chỉ cổ vũ · quiet Ít nói.
// Luật chọn: không lặp 8 câu gần nhất mỗi nhóm; câu [mạnh·thân] (thẻ t) ≤ 1 trong mỗi 3 câu đã nói và câu kế tiếp phải là [bạn];
// sắc thái theo thứ (thứ Hai nghiêm, thứ Sáu bạn thân, Leg Day khó tính). Lịch sử chỉ ghi khi câu THỰC SỰ hiện (commit, coach.say gọi).
// Tương thích index.js cũ: L.<nhóm> là mốc để pick(L.x, vars) chọn; L.tip[loại][dạng], L.warn[sự kiện], L.fail[sự kiện] trả thẳng chuỗi.
let K = null, loading = null;
const parsed = {};
export const useLines = (k) => { K = k; for (const g in parsed) delete parsed[g]; };
export const loadLines = () => K ? Promise.resolve(K) : (loading ||= import('./ptLines.js').then((m) => (useLines(m.K), K)).catch(() => { loading = null; return null; }));
export const linesReady = () => !!K;

export const MODES = [['strong', 'Cà khịa mạnh 😎'], ['light', 'Cà khịa nhẹ'], ['cheer', 'Chỉ cổ vũ'], ['quiet', 'Ít nói']];
const MKEY = 'gym-pt-mode';
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* riêng tư */ } return null; };
export const getMode = () => { const m = ls(MKEY); return MODES.some(([k]) => k === m) ? m : 'light'; };
export const setMode = (m) => { if (MODES.some(([k]) => k === m)) ls(MKEY, m); };
export const modeAsked = () => !!ls(MKEY);

let name = 'em', day = { dow: -1, legDay: false, track: 'b', hour: 12, comeback: 0 };
export const setName = (n) => { name = String(n || 'em').slice(0, 24); };
export const setDay = (d) => { day = { ...day, ...d }; };

const QUIET_OK = new Set(['greet', 'warn', 'fail', 'done', 'energy100']); // Ít nói: chào, sắp fail, fail, hết bài
const STRONG = { lazy: ['strong_lazy', 0.7], lazy_tease: ['strong_lazy', 0.7], fail: ['strong_fail', 0.5], comeback: ['strong_comeback', 0.6], idle: ['strong_idle', 0.6],
  perfect: ['strong_good', 0.35], combo: ['strong_good', 0.35], done: ['strong_good', 0.35], energy100: ['strong_good', 0.5], streak: ['strong_good', 0.3] };
const rows = (g) => parsed[g] ||= (K?.[g] ? K[g].split('\n').map((s) => ({ s: s.slice(0, -1), t: s.slice(-1) })) : []);
const recent = {}, hist = []; // recent[nhóm] = 8 câu gần nhất; hist = thẻ của các câu đã nói (mới nhất cuối)
const meta = new Map(); // chữ đã chọn → { g, s, t } chờ commit

// Câu "theo giờ / thứ" chỉ hợp ngữ cảnh: lọc bằng từ khoá trong câu.
function timeFits(s) {
  const h = day.hour, d = day.dow;
  if (/Sáng sớm|Trời còn tối/.test(s)) return h < 9;
  if (/Sáng cuối tuần/.test(s)) return h < 11 && (d === 0 || d === 6);
  if (/[Tt]rưa/.test(s)) return h >= 11 && h < 14;
  if (/Muộn rồi|Tối muộn/.test(s)) return h >= 19;
  if (/Sắp hết ngày/.test(s)) return h >= 17;
  if (/Thứ Hai/.test(s)) return d === 1;
  if (/Thứ Sáu/.test(s)) return d === 5;
  if (/[Cc]uối tuần/.test(s)) return d === 0 || d === 6;
  return true;
}
const weight = (t) => (day.dow === 1 && t === 'n' ? 3 : day.dow === 5 && t === 'b' ? 3 : day.legDay && (t === 'n' || t === 'k') ? 2 : 1);

function candidates(g, mode, vars, needFriend) {
  const blockBody = hist.slice(-2).includes('t');
  return rows(g).filter((r) => {
    if (mode === 'cheer' && (r.t === 'k' || r.t === 'm' || r.t === 't')) return false;
    if (mode !== 'strong' && (r.t === 'm' || r.t === 't')) return false;
    if (r.t === 't' && blockBody) return false;
    if (needFriend && r.t !== 'b') return false;
    if (g === 'time' && !timeFits(r.s)) return false;
    for (const v of r.s.matchAll(/\{(\w+)\}/g)) if (v[1] !== 'ten' && vars[v[1]] == null) return false; // thiếu biến thì bỏ câu đó
    return !(recent[g] || []).includes(r.s);
  });
}
// Chọn một câu của nhóm g theo chế độ; '' nếu chế độ không cho nói nhóm này.
export function line(g, vars = {}) {
  const mode = getMode();
  if (g === 'lazy') g = 'lazy_tease';
  if (mode === 'quiet' && !QUIET_OK.has(g)) return '';
  if (g === 'food' && mode === 'cheer') return '';
  const needFriend = hist[hist.length - 1] === 't';
  let use = g;
  if (g === 'greet' && day.comeback >= 3) { g = use = 'comeback'; vars = { ...vars, so: vars.so ?? day.comeback }; } // quay lại sau ≥ 3 ngày nghỉ
  if (mode === 'strong' && STRONG[g] && Math.random() < STRONG[g][1]) use = STRONG[g][0];
  else if (mode !== 'cheer' && mode !== 'quiet' && (g === 'done' || g === 'cheer') && Math.random() < 0.12) use = 'food';
  else if (mode !== 'quiet' && g === 'cheer' && Math.random() < 0.1) use = Math.random() < 0.5 ? 'office' : `track_${{ m: 'm', b: 's', d: 'd' }[day.track] || 's'}`;
  else if (mode !== 'quiet' && g === 'greet' && Math.random() < 0.3) use = 'time';
  let c = candidates(use, mode, vars, needFriend);
  if (!c.length && use !== g) c = candidates(use = g, mode, vars, needFriend);
  if (!c.length && needFriend) c = candidates(use = 'cheer', mode, vars, true).length ? candidates('cheer', mode, vars, true) : candidates(use = g, mode, vars, false);
  if (!c.length) { recent[use] = []; c = candidates(use, mode, vars, needFriend); } // hết câu mới: xoá nhớ nhóm này
  if (!c.length) return '';
  let sum = 0; for (const r of c) sum += weight(r.t);
  let x = Math.random() * sum, r = c[0];
  for (const it of c) { x -= weight(it.t); if (x <= 0) { r = it; break; } }
  const out = fill(r.s, vars);
  if (meta.size > 40) meta.clear();
  meta.set(out, { g: use, s: r.s, t: r.t });
  return out;
}
// Câu thứ i của nhóm (hỏi đồng ý / 3 câu đáp): không qua chế độ.
export const lineIdx = (g, i, vars = {}) => fill(rows(g)[i]?.s, vars);
// Câu vừa hiện thật: ghi nhớ (không lặp 8 câu / nhóm, luật câu thân hình). Câu hệ thống không có meta thì tính là [bạn].
export function commit(text) {
  const m = meta.get(text); meta.delete(text);
  if (m) { const r = (recent[m.g] ||= []); r.push(m.s); if (r.length > 8) r.shift(); }
  hist.push(m ? m.t : 'b'); if (hist.length > 6) hist.shift();
}
const fill = (s, v) => String(s || '').replace(/\{(\w+)\}/g, (_, k) => (k === 'ten' ? v.ten ?? name : v[k] ?? ''));

// ---- Câu hệ thống (luôn có, kể cả trước khi chunk kho câu nạp xong) ----
export const SYS = {
  busy: ['{tram}: máy bận hết rồi, chờ xíu nha {ten}'],
  next: ['Còn {so} trạm là giữ streak. Qua {tram} không?', 'Trạm tiếp: {tram} nha!', 'Đi {tram} tiếp không {ten}?'],
  quiet: ['Ok, anh im 10 phút 🤐'], off: ['Hẹn mai nha {ten}! 💪'], home: ['Anh về góc PT nha, cần thì ghé!'],
  warn: { drop: 'Còn 1 trượt nữa là rớt tạ đó!', lock: 'Cẩn thận khoá gối, nhả sớm chút!', cramp: 'Nhìn kỹ đèn trái / phải nha!', capsize: 'Lệch nữa là lật thuyền đó!',
    stun: 'Trúng bao nữa là choáng, nhớ né!', gasp: 'Nhớ thở nha, quên nữa là hụt hơi!', swim: 'Hụt nữa là phải bám phao đó!', wall: 'Sắp chạm vách, chuẩn bị quay đầu!' },
  fail: { drop: 'Anh đỡ rồi! Nghỉ chút rồi đẩy tiếp nha 💪', trip: 'Không sao, đứng dậy nào! Đừng vượt đỏ nha', cramp: 'Xoa đùi chút nè, lần sau nhìn đèn nha',
    stun: 'Choáng hả? Hít sâu, lần sau né sớm hơn', gasp: 'Bám phao nghỉ chút, 3 sải thở 1 lần nha', flop: 'Nhả hết phím trước khi chạm nước nha',
    sink: 'Bám phao nghỉ chút! Đọc kỹ dãy rồi mới Space nha', swimcramp: 'Duỗi chân, xoa bắp chân rồi bơi lại nha', capsize: 'Lật thuyền rồi! Kéo theo tiếng trống nha',
    lock: 'Đừng duỗi thẳng gối nha!' },
};
const sys = (k, v) => { const a = SYS[k]; return fill(Array.isArray(a) ? a[Math.floor(Math.random() * a.length)] : a, v); };
const norm = (v = {}) => ({ ...v, tram: v.tram ?? v.name, so: v.so ?? v.n ?? v.left });

// ---- Tương thích lời gọi cũ của index.js (robot HLV) ----
const ALIAS = { greet: 'greet', legGreet: 'legday', guide: 'lead', cheer: 'cheer', combo: 'combo', pass: 'done', p60: 'streak', p100: 'energy100', done: 'done' };
const mark = (k) => ({ k });
export const L = {
  ...Object.fromEntries(Object.keys(ALIAS).map((k) => [k, mark(k)])),
  busy: mark('busy'), next: mark('next'), quiet: mark('quiet'), off: mark('off'), dock: mark('home'),
  tip: new Proxy({}, { get: (_, type) => new Proxy({}, { get: () => line(`tip_${type}`) }) }),
  warn: new Proxy({}, { get: (_, ev) => (SYS.warn[ev] && Math.random() < 0.5 ? SYS.warn[ev] : line('warn') || SYS.warn[ev] || '') }),
  fail: new Proxy({}, { get: (_, ev) => (SYS.fail[ev] && Math.random() < 0.4 && getMode() !== 'strong' ? SYS.fail[ev] : line('fail') || SYS.fail[ev] || 'Không sao, nghỉ chút rồi làm lại nha 💪') }),
};
export function pick(list, vars = {}) {
  const v = norm(vars);
  if (list && list.k) {
    const k = list.k;
    if (SYS[k]) return sys(k, v);
    const s = line(ALIAS[k] || k, v);
    return k === 'pass' && s && v.stars ? `${s} ${v.stars}` : s;
  }
  const s = Array.isArray(list) ? list[Math.floor(Math.random() * list.length)] : list;
  return fill(s, v);
}
