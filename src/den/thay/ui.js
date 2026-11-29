// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🔮 Màn Thầy xem v2 ở Am Bình An, brief dev; storyboard ảnh 51, kết quả 52 / 57, ảnh lưu 53
// xem cho ai 54, lá hiếm / hết lượt 55, cảm ơn 56; mockup thayxem2.html). Chunk lười: nạp khi Space ở bàn thầy (goc.js); camera zoom do goc.js lo.
// Luồng: (lần đầu) form → thầy xào 12 lá → lật 6 lá thần số + 6 lá chiêm tinh (0,35 s / lá, Space lật nhanh; lá hiếm 1/20 chỉ là hiệu ứng) → màn 2 cột cuộn theo cụm.
// 3 lượt xem / ngày (cho mình, người khác, độ hợp đều tính; lật lại kết quả đã xem trong ngày không tốn lượt); hết lượt thầy ngủ gật.
// Không có "Lá của ngày" (chỉ ở đền chính) và không có tab "Hôm nay". Không có dòng miễn trừ ở form / kết quả / ảnh; nút ❔ Căn cứ mỗi cột.
// RIÊNG TƯ: thông tin chỉ ở localStorage máy này: 'den-thay' (mình) = { d, m, y, ten?, h?, noi?, lat?, lon?, tz? }, 'den-thay-nguoi' (≤ 2 người đã lưu),
// 'den-thay-luot' (lượt hôm nay), 'den-thay-hiem' (ngày gặp lá hiếm), 'den-thay-nhac'. Lá số KHÔNG gửi đi đâu; chỉ phần 🙏 Cảm ơn thầy gọi Convex (cam-on.js, lời người dùng tự gõ).
import * as X from './thayxem.js';
import * as T from './loi.js';
import * as L from '../lich/lich.js';
import * as K from './ket-qua.js';
import { injectCss } from '../../css/inject.js';
import { esc } from '../card.js';
import { vnDate } from '../book.js';
import { createNhac } from './nhac.js';
import { sfx } from '../../sfx.js';
import { loadWall, peek } from './cam-on.js'; // hộp cảm ơn (cam-on-ui.js) nạp lười khi bấm 🙏

export const THAY_KEY = 'den-thay', NGUOI_KEY = 'den-thay-nguoi', LUOT_KEY = 'den-thay-luot', HIEM_KEY = 'den-thay-hiem', LUOT_MAX = 3, NGUOI_MAX = 2;
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* ẩn danh: chỉ trong lần này */ } }, del: (k) => { try { localStorage.removeItem(k); } catch { /* ẩn danh */ } } };
const json = (k, d) => { try { return JSON.parse(ls.get(k) || 'null') ?? d; } catch { return d; } };
const valid = (o) => !!o && [o.d, o.m, o.y].every(Number.isInteger) && o.y > 1800;
export const loadInfo = () => { const o = json(THAY_KEY, null); return valid(o) ? o : null; };
export const saveInfo = (o) => ls.set(THAY_KEY, JSON.stringify(o));
export const clearInfo = () => ls.del(THAY_KEY);
export const loadOthers = () => json(NGUOI_KEY, []).filter(valid).slice(0, NGUOI_MAX);
export const saveOthers = (a) => ls.set(NGUOI_KEY, JSON.stringify(a.slice(0, NGUOI_MAX)));
export const todayYMD = () => { const [y, m, d] = vnDate().split('-').map(Number); return { d, m, y }; };
// Lượt: { d: 'YYYY-MM-DD', k: [khoá đã xem hôm nay] }. use(key): đã xem → true (không tốn); còn lượt → ghi + true; hết → false.
export function turns() { const t = json(LUOT_KEY, null), d = vnDate(); return t && t.d === d && Array.isArray(t.k) ? t : { d, k: [] }; }
export const turnsLeft = () => Math.max(0, LUOT_MAX - turns().k.length);
export function useTurn(key) { const t = turns(); if (t.k.includes(key)) return true; if (t.k.length >= LUOT_MAX) return false; t.k.push(key); ls.set(LUOT_KEY, JSON.stringify(t)); return true; }
const seen = (key) => turns().k.includes(key);
const markRare = () => { const a = json(HIEM_KEY, []), d = vnDate(); if (!a.includes(d)) ls.set(HIEM_KEY, JSON.stringify([...a, d].slice(-30))); };

const pad = (n) => String(n).padStart(2, '0');
const NOI = Object.keys(X.NOI_SINH);
// Ô form (chuỗi) → người hoặc null nếu ngày sinh sai. Giờ tuỳ chọn ("không nhớ giờ" = bỏ). Nơi sinh: tên trong NOI_SINH, hoặc nước ngoài với vĩ độ / kinh độ / múi giờ.
export function parseForm({ d, m, y, ho = '', ten = '', hh = '', mm = '', khongGio = false, noi = '', lat = '', lon = '', tz = '' }) {
  const D = +d, M = +m, Y = +y, now = new Date().getFullYear();
  if (![D, M, Y].every(Number.isInteger) || Y < 1900 || Y > now || M < 1 || M > 12 || D < 1) return null;
  const dt = new Date(Date.UTC(Y, M - 1, D)); if (dt.getUTCDate() !== D || dt.getUTCMonth() !== M - 1) return null;
  const o = { d: D, m: M, y: Y }, t = `${ho} ${ten}`.trim().replace(/\s+/g, ' ').slice(0, 60); if (t && X.plain(t)) o.ten = t;
  if (!khongGio && String(hh).trim() !== '') { const H = +hh, Mi = String(mm).trim() === '' ? 0 : +mm; if (Number.isInteger(H) && H >= 0 && H < 24 && Number.isInteger(Mi) && Mi >= 0 && Mi < 60) o.h = H + Mi / 60; }
  if (noi && noi in X.NOI_SINH) {
    o.noi = noi; const c = X.NOI_SINH[noi];
    if (c) [o.lat, o.lon] = c;
    else { const a = +String(lat).replace(',', '.'), b = +String(lon).replace(',', '.'), z = +String(tz).replace(',', '.');
      if (String(lat).trim() !== '' && String(lon).trim() !== '' && Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 66 && Math.abs(b) <= 180) { o.lat = Math.round(a * 10) / 10; o.lon = Math.round(b * 10) / 10; }
      if (String(tz).trim() !== '' && Number.isFinite(z) && Math.abs(z) <= 14) o.tz = z; }
  }
  return o;
}
const splitName = (t = '') => { const a = String(t).trim().split(/\s+/); return a.length > 1 ? [a[0], a.slice(1).join(' ')] : ['', a[0] || '']; };
export const chiOf = (o) => { const ch = L.tuoiOf(o.d, o.m, o.y), ly = L.lunar(o.d, o.m, o.y).y; return `${L.namCanChi(ly)} ${L.GIAP[ch]}`; };
export const derive = (o) => { const c = X.chart(o); return `→ tuổi ${chiOf(o)} · ${c.sunCusp ? `giáp ranh ${X.SIGN[c.sunCusp[0]].ten} / ${X.SIGN[c.sunCusp[1]].ten}` : `cung ${X.SIGN[c.sun].ten} ${X.SIGN[c.sun].ky}︎`}`; };
const label = (o, isMe) => (o?.ten ? o.ten : isMe ? 'Con' : `${pad(o.d)}/${pad(o.m)}/${o.y}`);

export function formHtml(info, { me = true } = {}) {
  const v = info || {}, [ho, ten] = splitName(v.ten), hasH = v.h != null, hh = hasH ? pad(Math.floor(v.h)) : '', mm = hasH ? pad(Math.round((v.h % 1) * 60)) : '';
  const khac = v.noi === X.NOI_KHAC;
  return `<div class="tf"><h2>🔮 ${me ? 'Con cho thầy xin thông tin' : 'Thông tin người con muốn xem'}</h2><div class="sub">Càng đủ thầy xem càng kỹ: giờ + nơi sinh để tính Cung Mọc và bản đồ sao. ${me ? 'Lần sau thầy nhớ, không phải nhập lại.' : 'Thầy lưu tối đa 2 người trên máy con, sửa / xoá được.'}</div>
  <div class="f"><div>✍️ Họ</div><div class="fr"><input name="ho" class="w2" maxlength="20" placeholder="Nguyễn" value="${esc(ho)}"><span>Tên đệm + tên</span><input name="ten" class="w3" maxlength="40" placeholder="Minh An" value="${esc(ten)}"></div>
  <div></div><div class="sm pl">${v.ten ? `Thầy tự bỏ dấu: ${esc(X.plain(v.ten))}` : 'Họ tên khai sinh, thầy tự bỏ dấu. Không muốn thì để trống, thầy xem theo ngày sinh.'}</div>
  <div>📅 Ngày sinh <span class="sm">(dương lịch)</span></div><div class="fr"><input name="d" inputmode="numeric" maxlength="2" placeholder="ngày" value="${v.d ? pad(v.d) : ''}"><input name="m" inputmode="numeric" maxlength="2" placeholder="tháng" value="${v.m ? pad(v.m) : ''}"><input name="y" class="y" inputmode="numeric" maxlength="4" placeholder="năm" value="${v.y || ''}"><span class="sm dv">${valid(v) ? esc(derive(v)) : ''}</span></div>
  <div>⏰ Giờ sinh</div><div class="fr"><input name="hh" inputmode="numeric" maxlength="2" placeholder="giờ" value="${hh}">:<input name="mm" inputmode="numeric" maxlength="2" placeholder="phút" value="${mm}"><label class="ck"><input type="checkbox" name="kg" ${info && !hasH ? 'checked' : ''}> không nhớ giờ</label></div>
  <div>📍 Nơi sinh</div><div class="fr"><select name="noi"><option value="">(chưa chọn)</option>${NOI.map((n) => `<option ${n === v.noi ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
  <div class="kh" ${khac ? '' : 'hidden'}>🌐 Toạ độ</div><div class="fr kh" ${khac ? '' : 'hidden'}><input name="lat" class="w2" placeholder="vĩ độ (Bắc +)" value="${khac && v.lat != null ? v.lat : ''}"><input name="lon" class="w2" placeholder="kinh độ (Đông +)" value="${khac && v.lon != null ? v.lon : ''}"><input name="tz" class="w1" placeholder="UTC ±" value="${khac && v.tz != null ? v.tz : ''}"></div></div>
  <div class="priv">🔒 Chỉ lưu trên máy này (trình duyệt), không gửi lên máy chủ, không ai khác xem được · 🗑 xoá được bất cứ lúc nào.</div><div class="err"></div>
  <div class="row"><button class="p go">🔮 Xin thầy lật bài</button>${info ? `<button class="del">🗑 Xoá thông tin</button>` : ''}${!me || loadInfo() ? '<button class="back">↩ Quay lại</button>' : ''}</div></div>`;
}

// Bong bóng thầy
const say = (bub, text) => { bub.textContent = text; bub.classList.remove('pop'); void bub.offsetWidth; bub.classList.add('pop'); };

// ctx: { key, toast, sound, session(), isAdmin(), myName(), goBat(), onWall(w), bow(), nod() } · onClose(thanked)
export function openThay(ctx, { onClose } = {}) {
  injectCss('thay', CSS);
  const ov = document.createElement('div'); ov.className = 'thay-ov';
  ov.innerHTML = `<div class="top"><button class="chip who">🔮 Xem cho: <b></b> ▾</button><span class="chip luot"></span><button class="chip nh"></button><button class="chip ed">✏️ Sửa</button><button class="chip x" title="Đóng (Esc)">✕</button></div>
  <div class="pane l"><div class="hd">🔢 Thần số học<button class="cc" data-cc="so">❔ Căn cứ</button></div><div class="nav2"></div><div class="bd"></div></div>
  <div class="mid"><div class="bub"></div><div class="tav">🧙‍♂️</div><div class="ball"></div><div class="tdeck"></div><div class="center"></div></div>
  <div class="pane r"><div class="hd">✨ Chiêm tinh<button class="cc" data-cc="sao">❔ Căn cứ</button></div><div class="nav2"></div><div class="bd"></div></div>
  <div class="bot"><button class="bt other">👥 Xem cho người khác</button><button class="bt save">📸 Lưu ảnh</button><button class="bt again">🔁 Lật lại</button><button class="bt p thanks">🙏 Cảm ơn thầy (Esc)</button></div>`;
  document.body.appendChild(ov);
  const $ = (s) => ov.querySelector(s), bub = $('.bub'), deck = $('.tdeck'), center = $('.center'), PL = $('.pane.l'), PR = $('.pane.r');
  const N = todayYMD(), nhac = createNhac();
  let st = 'form', cur = null, closed = false, timers = [], flipping = null, R = null, thx = null, formFor = null, picked = null;
  // cur: { who: 'me' | 0 | 1, p } — người đang xem
  const later = (fn, ms) => { const t = setTimeout(() => { timers = timers.filter((x) => x !== t); if (!closed) fn(); }, ms); timers.push(t); return t; };
  const stopTimers = () => { for (const t of timers) clearTimeout(t); timers = []; };
  const setMode = (m) => { st = m; ov.dataset.st = m; };
  const drawTop = () => {
    $('.who b').textContent = cur ? (cur.who === 'me' ? `Con · ${label(cur.p, true)}` : label(cur.p)) : '…';
    $('.luot').textContent = `🍵 Lượt hôm nay ${LUOT_MAX - turnsLeft()}/${LUOT_MAX}`;
    $('.nh').textContent = `🎵 nhạc bát nhỏ · ${nhac.on && sfx.on ? '🔊' : '🔇'}`; $('.nh').title = sfx.on ? 'Bật / tắt nhạc bát nhỏ' : 'Âm thanh chung đang tắt (nút 🔊 của app)';
    const w = peek(); $('.thanks').textContent = w?.mine?.today ? '🙏 Đã cảm ơn hôm nay' : '🙏 Cảm ơn thầy (Esc)';
  };
  const meNow = () => loadInfo();
  const personOf = (who) => (who === 'me' ? meNow() : loadOthers()[who]);
  const seedOf = (p) => `${K.personKey(p)}|${vnDate()}`;

  // ---------- Form ----------
  function showForm(who) { // who: 'me' | 0 | 1 | 'new'
    stopTimers(); setMode('form'); formFor = who; deck.textContent = ''; ov.classList.remove('done');
    const info = who === 'new' ? null : personOf(who);
    center.innerHTML = `<div class="card-box">${formHtml(info, { me: who === 'me' })}</div>`;
    say(bub, who === 'me' ? T.CHAO[Math.floor(Math.random() * T.CHAO.length)] : pickOne(T.CHAO_KHACH));
    const f = (n) => center.querySelector(`[name="${n}"]`), dv = center.querySelector('.dv'), pl = center.querySelector('.pl');
    const live = () => { const p = parseForm({ d: f('d').value, m: f('m').value, y: f('y').value }); dv.textContent = p ? derive(p) : ''; };
    for (const n of ['d', 'm', 'y']) f(n).addEventListener('input', live);
    const nm = () => { const p = X.plain(`${f('ho').value} ${f('ten').value}`); pl.textContent = p ? `Thầy tự bỏ dấu: ${p}` : 'Họ tên khai sinh, thầy tự bỏ dấu. Không muốn thì để trống, thầy xem theo ngày sinh.'; };
    f('ho').addEventListener('input', nm); f('ten').addEventListener('input', nm);
    f('kg').addEventListener('change', () => { if (f('kg').checked) { f('hh').value = ''; f('mm').value = ''; } });
    for (const n of ['hh', 'mm']) f(n).addEventListener('input', () => { if (f(n).value) f('kg').checked = false; });
    f('noi').addEventListener('change', () => { for (const k of center.querySelectorAll('.kh')) k.hidden = f('noi').value !== X.NOI_KHAC; });
    later(() => { if (!f('d').value) f(f('ho').value || who !== 'me' ? 'd' : 'ho').focus(); }, 60);
    drawTop();
  }
  function submitForm() {
    const f = (n) => center.querySelector(`[name="${n}"]`);
    const p = parseForm({ ho: f('ho').value, ten: f('ten').value, d: f('d').value, m: f('m').value, y: f('y').value, hh: f('hh').value, mm: f('mm').value, khongGio: f('kg').checked, noi: f('noi').value, lat: f('lat').value, lon: f('lon').value, tz: f('tz').value });
    if (!p) { center.querySelector('.err').textContent = 'Ngày sinh chưa đúng, con xem lại giúp thầy nhé (ngày / tháng / năm dương lịch).'; return; }
    if (p.noi === X.NOI_KHAC && p.lat == null) { center.querySelector('.err').textContent = 'Nơi sinh nước ngoài: con nhập vĩ độ và kinh độ (số thập phân) giúp thầy, hoặc bỏ chọn nơi sinh.'; return; }
    let who = formFor;
    if (who === 'me') saveInfo(p);
    else { const a = loadOthers(); if (who === 'new') { if (a.length >= NGUOI_MAX) { center.querySelector('.err').textContent = 'Thầy chỉ lưu 2 người. Con xoá bớt một người đã lưu nhé.'; return; } a.push(p); who = a.length - 1; } else a[who] = p; saveOthers(a); }
    startReading(who);
  }

  // ---------- Chọn người (👥) ----------
  function showPick() {
    stopTimers(); setMode('pick'); deck.textContent = ''; ov.classList.remove('done'); picked = cur?.who ?? 'me';
    const me = meNow(), os = loadOthers();
    const item = (who, p, ic) => `<div class="pk ${picked === who ? 'on' : ''}" data-pk="${who}"><b>${ic} ${who === 'me' ? 'Cho con' : esc(label(p))}</b> ${who === 'me' ? '' : '<span class="sm">đã lưu</span>'}<br><span class="sm">${p ? `${esc(p.ten || 'chưa có tên')} · ${pad(p.d)}/${pad(p.m)}/${p.y}` : 'chưa có thông tin'}</span>
      ${who === 'me' ? '' : `<div class="pkb"><button data-ed="${who}">✏️ Sửa</button><button data-rm="${who}">🗑 Xoá</button></div>`}</div>`;
    const other = picked !== 'me' && os[picked];
    center.innerHTML = `<div class="card-box pick"><h2>👥 Thầy xem cho ai?</h2><div class="pks">${item('me', me, '🙋')}${os.map((p, i) => item(i, p, '💞')).join('')}${os.length < NGUOI_MAX ? '<div class="pk add" data-pk="new"><b>➕ Người khác</b><br><span class="sm">nhập họ tên, ngày giờ, nơi sinh</span></div>' : ''}</div>
      <div class="q">Muốn xem gì?</div><div class="row"><button class="p view">🔮 Xem lá số người này</button>${other && me ? `<button class="hopb">💞 Xem độ hợp: con ✕ ${esc(label(other))}</button>` : ''}</div>
      <div class="priv">🔒 Thông tin người khác chỉ lưu trên máy con (tối đa ${NGUOI_MAX} người), sửa / xoá được. Không so với đồng nghiệp trong app.</div>
      <div class="sm">🍵 Mỗi ngày thầy xem <b>${LUOT_MAX} lượt</b> (cho con hay cho ai cũng tính) · lật lại kết quả đã xem: không tốn lượt · còn ${turnsLeft()} lượt</div></div>`;
    say(bub, pickOne(T.CHAO_KHACH)); drawTop();
  }

  // ---------- Hết lượt ----------
  function showTired() {
    stopTimers(); setMode('met'); deck.textContent = ''; ov.classList.remove('done');
    center.innerHTML = '<div class="card-box met"><div class="zz">💤 🍵</div><div class="row c"><button class="p review">📜 Xem lại lá số đã xem</button><button class="bat">🥣 Sang nghe bát xướng</button></div><div class="sm c">Lượt mới lúc 0 giờ. Lật lại kết quả đã xem hôm nay vẫn được.</div></div>';
    say(bub, pickOne(T.MET)); ctx.nod?.(); drawTop();
  }

  // ---------- Xem: tiêu lượt → xào → lật ----------
  function startReading(who) {
    const p = personOf(who); if (!p) { showForm(who); return; }
    const key = `xem|${K.personKey(p)}`;
    if (!useTurn(key)) { cur = { who, p }; showTired(); return; }
    cur = { who, p }; R = K.reading(p, N); fillPanes(); flipAll(false);
  }
  function startHop(who) {
    const me = meNow(), o = loadOthers()[who]; if (!me || !o) return;
    const key = `hop|${K.personKey(me)}|${K.personKey(o)}`;
    if (!useTurn(key)) { showTired(); return; }
    stopTimers(); setMode('hop'); deck.textContent = ''; ov.classList.remove('done');
    const Ra = K.reading(me, N), Rb = K.reading(o, N), h = K.hop(Ra, Rb, `${key}|${vnDate()}`);
    center.innerHTML = `<div class="card-box hop">${K.hopHtml(Ra, Rb, h)}<div class="row"><button class="p" data-view="${who}">🔮 Xem lá số ${esc(label(o))}</button><button data-view="me">↩ Về lá số của con</button></div></div>`;
    say(bub, h.say); ctx.sound?.play('stick'); drawTop();
  }
  function fillPanes() {
    for (const [P, side, nav, html] of [[PL, 'so', K.SO_NAV, K.soHtml(R)], [PR, 'sao', K.SAO_NAV, K.saoHtml(R)]]) {
      P.querySelector('.bd').innerHTML = html; P.querySelector('.bd').scrollTop = 0;
      P.querySelector('.nav2').innerHTML = nav.map(([id, t], i) => `<button data-go="${id}" class="${i ? '' : 'on'}">${t}</button>`).join('');
      P.querySelector('.hd').firstChild.textContent = side === 'so' ? '🔢 Thần số học ' : '✨ Chiêm tinh ';
    }
    drawTop();
  }
  // Lật 12 lá (again: lật lại, không xào lâu). Space giữa chừng: lật nhanh hết.
  function flipAll(again) {
    stopTimers(); setMode('flip'); center.textContent = ''; ov.classList.remove('done'); deck.className = 'tdeck';
    const seed = seedOf(cur.p), cs = K.cards(R, seed), rare = K.isRare(seed);
    deck.innerHTML = cs.map((c, i) => `<div class="cd ${c.side}" data-i="${i}" data-sec="${c.sec}" style="--i:${i};--a:${Math.abs(i - 5.5)};--k:${i < 6 ? i : i - 6}"><div class="in"><div class="bk"></div><div class="fc ${c.side}${c.gold ? ' g' : ''}"><div class="n">${esc(String(c.big))}</div><div class="lb">${c.lb}</div></div></div></div>`).join('');
    const nodes = [...deck.children];
    say(bub, again ? 'Thầy lật lại cho con xem nhé…' : 'Để thầy xào bài, con tĩnh tâm nhé…'); ctx.sound?.play('whoosh');
    let i = 0, fast = false;
    const step = () => {
      if (i === 6 && rare && !fast) { rareFx(); i++; later(step, 2100); return; }
      const j = i > 6 && rare ? i - 1 : i;
      if (j >= cs.length) { finish(); return; }
      nodes[j].classList.add('up'); if (!fast) { say(bub, cs[j].say); ctx.sound?.play('knock'); }
      i++; later(step, fast ? 40 : 800);
    };
    flipping = { fast() { if (fast) return; fast = true; stopTimers(); later(step, 10); } };
    later(() => { deck.classList.add('fan'); later(step, again ? 300 : 1200); }, again ? 200 : 900);
    function finish() {
      flipping = null; deck.classList.add('set'); ov.classList.add('done'); setMode('kq');
      const D = R.so, Sg = X.SIGN[R.sao.sun].ten;
      later(() => say(bub, `Số chủ đạo ${D.lp}, Mặt Trời ${Sg}${R.sao.asc != null ? `, Cung Mọc ${X.SIGN[R.sao.asc].ten}` : ''}. ${pickOne(T.LAT_SO[D.lp])} Con đọc kỹ hai bên nhé.`), 300);
      ctx.sound?.play('stick'); drawTop();
    }
  }
  function rareFx() {
    markRare(); const g = document.createElement('div'); g.className = 'rare';
    g.innerHTML = `<div class="rc"><div class="s">⭐</div><b>SAO CHIẾU MỆNH</b><span>lá hiếm · 1/20</span></div>${Array.from({ length: 26 }, (_, i) => `<i style="--a:${(i * 137) % 360}deg;--d:${120 + (i % 7) * 22}px;--s:${10 + (i % 4) * 5}px">✦</i>`).join('')}`;
    deck.appendChild(g); say(bub, pickOne(T.LAT_HIEM));
    for (const [k, ms] of [[0, 0], [1, 260], [2, 520]]) later(() => ctx.sound?.play(k === 2 ? 'bell' : 'stick'), ms + 700);
    later(() => g.remove(), 2000);
  }
  const pickOne = (a) => a[Math.floor(Math.random() * a.length)];

  // ---------- Cuộn cột theo cụm ----------
  const goSec = (id) => { const P = id.startsWith('so') ? PL : PR, s = P.querySelector(`[data-sec="${id}"]`); if (!s) return; P.querySelector('.bd').scrollTo({ top: s.offsetTop - 4, behavior: 'smooth' }); s.classList.remove('flash'); void s.offsetWidth; s.classList.add('flash'); };
  for (const P of [PL, PR]) P.querySelector('.bd').addEventListener('scroll', (e) => { const bd = e.currentTarget, secs = [...bd.querySelectorAll('[data-sec]')]; let on = secs[0]; for (const s of secs) if (s.offsetTop - bd.scrollTop <= 40) on = s; for (const b of P.querySelectorAll('.nav2 button')) b.classList.toggle('on', b.dataset.go === on?.dataset.sec); }, { passive: true });

  // ---------- Cảm ơn ----------
  function openThx() {
    if (thx) return; stopTimers(); flipping = null; thx = { close: () => {} }; // chặn bấm lặp trong lúc nạp
    import('./cam-on-ui.js').then(({ openThanks, CSS: THX_CSS }) => {
      if (closed) return; injectCss('thay-thx', THX_CSS);
      thx = openThanks(ov, { session: ctx.session?.(), myName: ctx.myName?.(), toast: ctx.toast, sound: ctx.sound, say: (t) => say(bub, t),
        onClose: (thanked) => { thx = null; close(thanked); } });
      ctx.bow?.(); loadWall(ctx.session?.()).then((w) => { if (w) ctx.onWall?.(w); drawTop(); });
    }).catch((e) => { console.warn('[thay] cảm ơn', e); thx = null; close(true); });
  }

  function close(thanked = false) {
    if (closed) return; closed = true; stopTimers(); nhac.stop(); removeEventListener('keydown', onKey, true); ov.classList.add('out'); setTimeout(() => ov.remove(), 260); onClose?.(thanked);
  }
  function onKey(e) {
    if (closed) return;
    e.stopImmediatePropagation(); // không tới đi lại / gieo quẻ / bàn cờ / chat; gõ chữ trong ô vẫn chạy
    const inField = e.target.closest?.('input, textarea, select');
    if (e.key === 'Escape') { e.preventDefault(); if (thx) { thx.close(); return; } close(false); return; }
    if (e.key === 'Enter' && st === 'form' && inField && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); submitForm(); return; }
    if (e.key === ' ' && !inField && flipping) { e.preventDefault(); flipping.fast(); }
  }
  addEventListener('keydown', onKey, true);
  ov.addEventListener('click', (e) => {
    const b = e.target.closest('button, .pk, .cd'); if (!b || thx) return;
    const C = b.classList;
    if (C.contains('x')) return close(false);
    if (C.contains('thanks')) return openThx();
    if (C.contains('nh')) { nhac.toggle(); drawTop(); return; }
    if (C.contains('ed')) return cur ? showForm(cur.who) : null;
    if (C.contains('who') || C.contains('other')) return showPick();
    if (C.contains('again')) { if (R && cur) flipAll(true); return; }
    if (C.contains('save')) { if (!R || !cur) return; const isMe = cur.who === 'me';
      import('./anh.js').then((m) => m.saveImage(R, { name: label(cur.p, isMe), chi: chiOf(cur.p), quote: K.quoteOf(R, seedOf(cur.p)), other: !isMe, rare: K.isRare(seedOf(cur.p)) }))
        .then((ok) => ctx.toast?.(ok ? '📸 Đã lưu ảnh lá số (không có ngày giờ / nơi sinh)' : '⚠️ Máy không lưu được ảnh')).catch(() => ctx.toast?.('⚠️ Máy không lưu được ảnh')); return; }
    if (b.dataset.cc) { const P = b.dataset.cc === 'so' ? PL : PR, bd = P.querySelector('.bd'), c = bd.querySelector('.cancu'); if (c) c.remove(); else { bd.insertAdjacentHTML('afterbegin', K.canCuHtml(b.dataset.cc)); bd.scrollTop = 0; } return; }
    if (b.dataset.go) return goSec(b.dataset.go);
    if (C.contains('cd')) { if (st === 'kq') goSec(b.dataset.sec); return; }
    if (C.contains('go')) return submitForm();
    if (C.contains('back')) return cur && seen(`xem|${K.personKey(cur.p)}`) ? (fillPanes(), flipAll(true)) : showPick();
    if (C.contains('del')) { if (formFor === 'me') { clearInfo(); ctx.toast?.('🗑 Đã xoá thông tin Thầy xem trên máy này'); cur = null; showForm('me'); } else if (Number.isInteger(formFor)) { const a = loadOthers(); a.splice(formFor, 1); saveOthers(a); showPick(); } return; }
    if (b.dataset.pk != null) { const v = b.dataset.pk; if (v === 'new') return showForm('new'); picked = v === 'me' ? 'me' : +v; for (const x of center.querySelectorAll('.pk')) x.classList.toggle('on', x === b); showPickActions(); return; }
    if (b.dataset.ed != null) { e.stopPropagation(); return showForm(+b.dataset.ed); }
    if (b.dataset.rm != null) { const a = loadOthers(), i = +b.dataset.rm; a.splice(i, 1); saveOthers(a); if (cur && cur.who === i) cur = null; return showPick(); }
    if (C.contains('view')) return picked === 'me' && !meNow() ? showForm('me') : startReading(picked);
    if (C.contains('hopb')) return startHop(picked);
    if (b.dataset.view != null) return startReading(b.dataset.view === 'me' ? 'me' : +b.dataset.view);
    if (C.contains('review')) { const k = turns().k.find((x) => x.startsWith('xem|')), all = [['me', meNow()], ...loadOthers().map((p, i) => [i, p])], hit = all.find(([, p]) => p && k === `xem|${K.personKey(p)}`); if (hit) startReading(hit[0]); else ctx.toast?.('Hôm nay con chưa xem lá số nào'); return; }
    if (C.contains('bat')) { close(false); setTimeout(() => ctx.goBat?.(), 300); }
  });
  function showPickActions() { // vẽ lại hàng nút theo người đang chọn (độ hợp chỉ khi chọn người đã lưu + có thông tin của con)
    const me = meNow(), o = picked !== 'me' ? loadOthers()[picked] : null, row = center.querySelector('.pick .row');
    row.innerHTML = `<button class="p view">🔮 Xem lá số người này</button>${o && me ? `<button class="hopb">💞 Xem độ hợp: con ✕ ${esc(label(o))}</button>` : ''}`;
  }

  // Mở: có thông tin thì vào thẳng xào bài (lần đầu trong ngày tốn 1 lượt), chưa có thì form
  loadWall(ctx.session?.()).then((w) => { if (w) ctx.onWall?.(w); if (!closed) drawTop(); });
  if (meNow()) startReading('me'); else showForm('me');
  return { close, get state() { return st; }, get nhac() { return nhac; }, flipFast: () => flipping?.fast(), get reading() { return R; } };
}

const CSS = `.thay-ov{position:fixed;inset:0;z-index:80;font:600 14px/1.45 Inter,system-ui,sans-serif;color:#ede9fe;background:radial-gradient(ellipse at 50% 55%,#3b1d7aee 0%,#140f33f2 55%,#07051afa 100%);animation:den-fade .35s;overflow:hidden}
.thay-ov.out{opacity:0;transition:opacity .25s}.thay-ov [hidden]{display:none!important}
.thay-ov:before{content:"";position:absolute;inset:0;background-image:radial-gradient(#fff 1px,transparent 1.4px),radial-gradient(#c4b5fd 1px,transparent 1.4px);background-size:70px 70px,110px 110px;background-position:10px 20px,40px 60px;opacity:.3;pointer-events:none}
.thay-ov button{font:900 14px Inter,system-ui,sans-serif;cursor:pointer}
.thay-ov .top{position:absolute;left:16px;right:16px;top:10px;display:flex;align-items:center;gap:8px;z-index:3}
.thay-ov .chip{background:#000a;border:1px solid #fff3;border-radius:12px;padding:6px 12px;font-weight:800;font-size:14px;color:#ede9fe}.thay-ov .chip.nh{margin-left:auto}.thay-ov .chip.x{width:34px;padding:6px 0}.thay-ov .chip{white-space:nowrap;flex:none}.thay-ov .chip.who{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}.thay-ov .chip.luot{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
.thay-ov .pane{position:absolute;top:58px;bottom:70px;width:clamp(320px,27vw,450px);background:#fffaf0f5;color:#2e1065;border-radius:18px;box-shadow:0 10px 40px #000a;display:flex;flex-direction:column;opacity:0;transform:translateY(10px);transition:opacity .5s,transform .5s;pointer-events:none}
.thay-ov.done .pane{opacity:1;transform:none;pointer-events:auto}.thay-ov .pane.l{left:16px;border:3px solid #fbbf24}.thay-ov .pane.r{right:16px;border:3px solid #a78bfa}
.thay-ov .pane .hd{padding:9px 14px;font-weight:900;font-size:17px;border-bottom:1.5px solid #ede9fe;display:flex;gap:8px;align-items:center;border-radius:15px 15px 0 0}.thay-ov .pane.l .hd{background:#fef3c7}.thay-ov .pane.r .hd{background:#ede9fe}
.thay-ov .pane .cc{margin-left:auto;font-size:12px;border-radius:9px;padding:3px 9px;border:1.5px solid #ddd6fe;background:#fff;color:#4c1d95}
.thay-ov .nav2{display:flex;gap:4px;padding:6px 10px;border-bottom:1.5px solid #ede9fe;flex-wrap:wrap}.thay-ov .nav2 button{font-size:11.5px;border-radius:8px;padding:3px 8px;background:#f5ead6;border:0;color:#2e1065}.thay-ov .nav2 button.on{background:#7c2d12;color:#fff}
.thay-ov .pane.r .nav2 button{background:#ede9fe}.thay-ov .pane.r .nav2 button.on{background:#5b21b6;color:#fff}
.thay-ov .bd{padding:10px 12px 30px;overflow:auto;flex:1;font-size:13.5px;line-height:1.55;overscroll-behavior:contain}
.thay-ov .cl{border-radius:14px;margin-bottom:12px;overflow:hidden;border:1.5px solid #f1e3c8;scroll-margin-top:4px}.thay-ov .cl.flash{animation:thay-fl 1.2s}@keyframes thay-fl{30%{box-shadow:0 0 0 4px #fbbf24}}
.thay-ov .cl .ch{padding:7px 10px;font-weight:900;font-size:14.5px}.thay-ov .cl .cb{padding:8px 11px;background:#fff}.thay-ov .pane.l .ch{background:#fef3c7;color:#7c2d12}.thay-ov .pane.r .ch{background:#ede9fe;color:#5b21b6}.thay-ov .pane.r .cl{border-color:#ddd6fe}
.thay-ov .cb p{margin:4px 0 8px}.thay-ov .cb ul{margin:2px 0 8px;padding-left:20px}.thay-ov .cb i{opacity:.75}.thay-ov .tip{background:#fffbeb;border-radius:10px;padding:6px 9px}
.thay-ov .kv{display:grid;grid-template-columns:auto 1fr;gap:4px 9px;align-items:start;margin:6px 0 2px}.thay-ov .kv.on{background:#fef9c3;border-radius:10px;padding:4px}
.thay-ov .num{display:inline-grid;place-items:center;min-width:32px;height:32px;border-radius:9px;background:#fbbf24;color:#3b0764;font-weight:900;font-size:16px;padding:0 5px}.thay-ov .pane.r .num{background:#c4b5fd}
.thay-ov .sm2{font-size:11.5px;font-weight:600;opacity:.65}.thay-ov .ask{background:#f5f3ff;border:1.5px dashed #a78bfa;border-radius:10px;padding:7px 10px;font-weight:700}
.thay-ov .g3w{display:flex;gap:12px;align-items:center;font-size:12.5px}.thay-ov .g3{display:grid;grid-template-columns:repeat(3,44px);gap:4px;flex:none}.thay-ov .g3 span{height:38px;border-radius:7px;background:#fef3c7;display:grid;place-items:center;font-weight:900;font-size:12.5px}.thay-ov .g3 span.e{background:#f5f5f4;color:#a8a29e}
.thay-ov .ntbar{height:auto;background:none;overflow:visible;border-radius:0;display:grid;grid-template-columns:76px minmax(60px,180px) 22px;align-items:center;gap:8px;font-size:12.5px;font-weight:800;margin:3px 0}.thay-ov .ntbar .nl{white-space:nowrap}.thay-ov .ntbar .tr{display:block;height:10px;border-radius:5px;background:#ede9fe;box-shadow:inset 0 0 0 1px #ddd6fe;overflow:hidden}.thay-ov .ntbar i{display:block;height:100%;border-radius:5px}.thay-ov .ntbar b{text-align:right}
.thay-ov .wh{display:flex;justify-content:center;margin:4px 0}.thay-ov .cusp{background:#fef3c7;border-radius:10px;padding:7px 10px;margin-bottom:6px;font-size:13px}
.thay-ov .sky{display:flex;gap:12px;align-items:center;background:linear-gradient(90deg,#1e1b4b,#4c1d95);color:#ede9fe;border-radius:14px;padding:9px 13px}.thay-ov .sky .mo{font-size:38px}.thay-ov .sky b{color:#fde68a}
.thay-ov .cancu{background:#f5f3ff;border:2px solid #ddd6fe;border-radius:14px;padding:9px 12px;margin-bottom:12px;font-size:12.5px;line-height:1.5}.thay-ov .cancu ul{padding-left:18px;margin:2px 0 8px}
.thay-ov .mid{container-type:inline-size;position:absolute;left:calc(clamp(320px,27vw,450px) + 32px);right:calc(clamp(320px,27vw,450px) + 32px);top:58px;bottom:70px}
.thay-ov:not(.done) .mid{left:16px;right:16px}
.thay-ov .bub{position:absolute;left:50%;top:6px;transform:translateX(-50%);background:#fffbeb;color:#422006;border-radius:16px;padding:9px 14px;font-weight:800;font-size:14.5px;width:max-content;max-width:min(440px,100%);text-align:center;box-shadow:0 6px 20px #0008;z-index:2}
.thay-ov .bub.pop{animation:thay-pop .3s}@keyframes thay-pop{from{transform:translateX(-50%) scale(.92);opacity:.4}}
.thay-ov .tav{position:absolute;left:50%;top:96px;transform:translateX(-50%);font-size:84px;filter:drop-shadow(0 0 30px #a78bfa);transition:filter .5s}
.thay-ov[data-st=met] .tav{filter:grayscale(.3) drop-shadow(0 0 16px #a78bfa);animation:thay-nod 3s ease-in-out infinite}@keyframes thay-nod{50%{transform:translateX(-50%) rotate(8deg) translateY(4px)}}
.thay-ov .ball{position:absolute;left:50%;top:205px;transform:translateX(-50%);width:96px;height:96px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#f5f3ff,#a78bfa 45%,#4c1d95 80%);box-shadow:0 0 50px #a78bfa;animation:thay-br 3s ease-in-out infinite}
@keyframes thay-br{50%{box-shadow:0 0 80px #c4b5fd}}.thay-ov[data-st=met] .ball{opacity:.45;animation:none}.thay-ov[data-st=form] .tav,.thay-ov[data-st=form] .ball,.thay-ov[data-st=pick] .tav,.thay-ov[data-st=pick] .ball,.thay-ov[data-st=hop] .tav,.thay-ov[data-st=hop] .ball{display:none}
.thay-ov .tdeck{position:absolute;left:0;right:0;top:320px;height:240px;--st:min(68px,max(22px,calc((100cqw - 190px) / 10)))} /* tên lớp riêng (không .deck / .av): styles.css có .deck của Splendor (108 px, nền sọc) và .av avatar 30 px tròn, đè lên Thầy xem 05/11. --st: khoảng cách lá khi đã bày, giãn theo bề rộng giữa (lá rời nhau, đọc được nhãn khi đủ chỗ) */
.thay-ov .cd{position:absolute;left:50%;top:40px;width:64px;height:98px;margin-left:-32px;perspective:600px;transition:transform .6s cubic-bezier(.3,.8,.3,1);cursor:pointer;transform:translate(0,0) rotate(0)}
.thay-ov .tdeck.fan .cd{transform:translateX(calc((var(--i) - 5.5) * 36px)) translateY(calc(var(--a) * 4px)) rotate(calc((var(--i) - 5.5) * 5deg))}
.thay-ov .tdeck.set .cd.so{transform:translateX(calc(-50px - (5 - var(--k)) * var(--st))) translateY(calc((var(--k) - 2.5) * (var(--k) - 2.5) * 2px)) rotate(calc((var(--k) - 2.5) * 4deg))}
.thay-ov .tdeck.set .cd.sao{transform:translateX(calc(50px + var(--k) * var(--st))) translateY(calc((var(--k) - 2.5) * (var(--k) - 2.5) * 2px)) rotate(calc((var(--k) - 2.5) * 4deg))}
.thay-ov .tdeck.set .cd:hover{z-index:5;translate:0 -14px}
.thay-ov .cd .in{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .35s}.thay-ov .cd.up .in{transform:rotateY(180deg)}
.thay-ov .cd .bk,.thay-ov .cd .fc{position:absolute;inset:0;border-radius:9px;border:2px solid #fbbf24;box-shadow:0 6px 14px #0009;backface-visibility:hidden}
.thay-ov .cd .bk{background:radial-gradient(circle,#fde68a 0 6%,transparent 7%),repeating-conic-gradient(from 0deg,#312e81 0 15deg,#1e1b4b 15deg 30deg)}.thay-ov .cd .bk:after{content:"✦";position:absolute;inset:0;display:grid;place-items:center;color:#fde68a;font-size:22px}
.thay-ov .cd .fc{transform:rotateY(180deg);background:linear-gradient(160deg,#fffbeb,#fde68a);color:#3b0764;display:flex;flex-direction:column;justify-content:center;align-items:center;font-weight:900}.thay-ov .cd .fc.sao{background:linear-gradient(160deg,#ede9fe,#c4b5fd)}
.thay-ov .cd .fc.g{box-shadow:0 0 22px #fde68a,0 6px 14px #0009}.thay-ov .cd .n{font-size:30px;line-height:1.05}.thay-ov .cd .lb{font-size:8.5px;margin-top:4px;text-align:center}
.thay-ov .rare{position:absolute;left:50%;top:-40px;width:0;height:0;z-index:4}.thay-ov .rare .rc{position:absolute;left:-85px;top:0;width:170px;height:250px;border-radius:16px;background:linear-gradient(160deg,#fff7d6,#fbbf24 50%,#b45309);border:4px solid #fff;box-shadow:0 0 60px #fde68a,0 0 120px #f59e0b;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#451a03;animation:thay-shake .3s 3,thay-in .4s}
.thay-ov .rare .rc .s{font-size:64px}.thay-ov .rare .rc b{letter-spacing:1px}.thay-ov .rare .rc span{font-size:12px;font-weight:800}
@keyframes thay-shake{25%{transform:rotate(-5deg)}75%{transform:rotate(5deg)}}@keyframes thay-in{from{transform:scale(.4);opacity:0}}
.thay-ov .rare i{position:absolute;left:0;top:125px;font-style:normal;color:#fde68a;font-size:var(--s);animation:thay-burst 1.4s ease-out .9s both}@keyframes thay-burst{from{transform:rotate(var(--a)) translateX(0);opacity:1}to{transform:rotate(var(--a)) translateX(var(--d));opacity:0}}
.thay-ov .center{position:absolute;left:50%;top:60px;transform:translateX(-50%);width:min(760px,100%);max-height:calc(100% - 60px);overflow:auto;z-index:3}
.thay-ov .card-box{background:#fffaf0;color:#2e1065;border-radius:22px;padding:16px 20px;border:4px solid #7c3aed;box-shadow:0 20px 60px #000c}.thay-ov .card-box h2{margin:0;font-size:22px;color:#6d28d9}.thay-ov .card-box .sub{font-size:13px;font-weight:700;opacity:.75;margin-top:2px}
.thay-ov .card-box button{border-radius:12px;padding:8px 14px;border:2px solid #ddd6fe;background:#fff;color:#4c1d95;white-space:nowrap}.thay-ov .card-box button.p{background:#7c3aed;border-color:#7c3aed;color:#fff}
.thay-ov .sm{font-size:12.5px;font-weight:600;opacity:.72}.thay-ov .c{text-align:center;justify-content:center}
.thay-ov .f{display:grid;grid-template-columns:150px 1fr;gap:10px 14px;margin-top:12px;align-items:center;font-weight:800;font-size:14.5px}.thay-ov .fr{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.thay-ov input,.thay-ov select{background:#fff;border:2px solid #ddd6fe;border-radius:11px;padding:8px 10px;font:700 15px Inter,system-ui,sans-serif;color:#1e1b4b;width:66px}.thay-ov input.y{width:86px}.thay-ov input.w1{width:76px}.thay-ov input.w2{width:130px}.thay-ov input.w3{width:200px}.thay-ov select{width:300px}
.thay-ov .ck{display:flex;gap:5px;align-items:center;font-size:13px;font-weight:700}.thay-ov .ck input{width:auto}
.thay-ov .priv{margin-top:12px;background:#ecfdf5;border:2px dashed #34d399;border-radius:12px;padding:8px 12px;font-weight:700;font-size:13px;color:#065f46}.thay-ov .err{color:#be123c;font-weight:800;min-height:18px;margin-top:6px}
.thay-ov .row{display:flex;gap:10px;align-items:center;margin-top:12px;flex-wrap:wrap}
.thay-ov .pks{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px}.thay-ov .pk{border:2px solid #ddd6fe;border-radius:14px;padding:10px;cursor:pointer}.thay-ov .pk.on{border:3px solid #7c3aed;background:#f5f3ff}.thay-ov .pk.add{border-style:dashed;border-color:#a78bfa;color:#6d28d9}
.thay-ov .pkb{display:flex;gap:6px;margin-top:6px}.thay-ov .pkb button{font-size:12px;padding:3px 8px}.thay-ov .q{margin-top:14px;font-weight:900}
.thay-ov .met{text-align:center;margin-top:220px}.thay-ov .zz{font-size:40px}
.thay-ov .hop .hopn{font-size:56px;font-weight:900;color:#be185d;text-align:center;line-height:1}.thay-ov .hop .cl{border:0;margin:0}.thay-ov .hop .cl .ch{font-size:18px;color:#be185d}
.thay-ov .bot{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);display:flex;gap:10px;z-index:3}.thay-ov .bt{background:#fffaf0;color:#3b0764;border-radius:12px;padding:8px 14px;border:0;white-space:nowrap}.thay-ov .bt.p{background:#7c3aed;color:#fff}
.thay-ov:not(.done) .bot .save,.thay-ov:not(.done) .bot .again{display:none}
@media (max-width:1100px){.thay-ov .pane{width:300px}.thay-ov .mid{left:324px;right:324px}.thay-ov .bot{flex-wrap:wrap;justify-content:center;width:90%}}`;
