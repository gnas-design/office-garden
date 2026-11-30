// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎤 Màn Karaoke: chọn bài → đếm ngược → hát (video YouTube + điểm trực tiếp) → kết quả
//. Chunk lười, nạp khi bấm mic / 🎤 Hát.
// - Tìm 2 bước (theo tên bài hoặc ca sĩ; dòng kết quả có 🎤 ca sĩ do Worker đoán từ tiêu đề): kho của app trước (GET /karaoke/lib, không tốn lượt), "🔎 Tìm thêm trên YouTube" (GET /karaoke/search, Worker giữ khoá) chỉ khi bấm / Enter mà kho trống.
// - Phát: chỉ IFrame API với videoId đã qua regex, host youtube-nocookie; link dán chỉ tách vid (watch?v= / youtu.be / shorts / embed), không bao giờ đặt src từ URL.
//   Script YouTube chỉ tải khi mở màn này. iframe không có allow="microphone" (và Permissions-Policy: microphone=(self) ở dist/_headers).
// - Chữ (tên video / kênh / tên người) in bằng textContent; ảnh nhỏ dựng từ vid (i.ytimg.com/vi/<vid>/mqdefault.jpg).
// - Mic: chỉ getUserMedia khi bấm trong màn này (Thử mic / Cho phép / Hát bài này); không MediaRecorder; đóng / Esc / lỗi / pagehide / rời phòng ⇒ track.stop() + AudioContext.close().
// - Ghi điểm: POST /karaoke một lần khi hát ≥ 80 % bài (Worker kiểm lại mọi thứ); bài vào kho bằng POST /karaoke/song { vid } lúc bắt đầu phát (1 lần / bài / người / ngày).
import { injectCss } from '../css/inject.js';
import CSS from '../css/karaoke.css.js';
import { createScorer, stars, PARTS, RANKS, nextGoal, review } from './score.js';
import { GOI_Y } from './goiY.js';
injectCss('karaoke', CSS);

const VID_RE = /^[A-Za-z0-9_-]{11}$/, YT_ERR_BAD = [100, 101, 150], MAX_PAUSE = 2, SAVE_AT = 0.8, LS_MINE = 'kara-mine';
const ago = (ms) => { const m = Math.floor(ms / 60_000); return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.floor(m / 60)} giờ trước` : `${Math.floor(m / 1440)} ngày trước`; };
const vnDay = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const mmss = (s) => (s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '–:––');
const ls = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ẩn danh */ } } };
// Tách videoId từ link dán (K7): chỉ youtube.com/watch?v=, youtu.be/, /shorts/, /embed/ hoặc chính 11 ký tự; còn lại null.
export function parseVid(s) {
  s = String(s || '').trim();
  if (VID_RE.test(s)) return s;
  let u; try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
  const h = u.hostname.replace(/^(www|m|music)\./, '');
  let v = null;
  if (h === 'youtu.be') v = u.pathname.split('/')[1];
  else if (h === 'youtube.com' || h === 'youtube-nocookie.com') { const p = u.pathname.split('/'); v = p[1] === 'watch' ? u.searchParams.get('v') : ['shorts', 'embed', 'live'].includes(p[1]) ? p[2] : null; }
  return v && VID_RE.test(v) ? v : null;
}
// Tạo phần tử, chữ chỉ qua textContent (K8).
function E(tag, cls, text, kids) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (kids) e.append(...kids.filter(Boolean)); return e; }
const thumb = (vid, sec) => { const d = E('div', 'ka-th'); if (VID_RE.test(vid || '')) { const i = new Image(); i.loading = 'lazy'; i.alt = ''; i.src = `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`; d.append(i); } if (sec) d.append(E('i', null, mmss(sec))); return d; };

let ytP = null;
function ytApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  return (ytP ||= new Promise((res, rej) => {
    const prev = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { try { prev?.(); } catch { /* bỏ */ } res(window.YT); };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true; s.onerror = () => { ytP = null; rej(new Error('yt')); }; document.head.appendChild(s);
  }));
}

let cur = null; // màn đang mở (một lúc một màn)
let weekCache = { at: 0, v: null };
export const closeKaraoke = () => cur?.close();

export function openKaraoke(o) {
  if (cur) return cur;
  ytApi().catch(() => {}); // tải script YouTube ngay khi mở màn (không tải lúc vào app)
  let store = null, view = 'pick', tab = 'find', sel = null, list = [], listCap = '', note = '', left = null, mic = null, meterRaf = 0, floor = [], player = null, closed = false;
  const storeP = (o.session ? import('../pet/store.js').then(({ sharedStore }) => { const s = sharedStore(o.session); store = s?.on ? s : null; }).catch(() => {}) : Promise.resolve());
  const api = async (m, p, b) => { await storeP; if (!store) throw Object.assign(new Error('off'), { code: 'off' }); return store.call(m, p, b); };

  // ---------- Khung ----------
  const back = E('div', 'ka-back'), win = E('div', 'ka-win'); back.append(win);
  const head = E('div', 'ka-head'), body = E('div', 'ka-body'), foot = E('div', 'ka-foot');
  const title = E('h2', null, '🎤 Karaoke'), sub = E('span', 'sub', 'điểm tuần = tổng 5 bài cao nhất');
  const closeB = E('button', 'ka-b', '✕ Đóng (Esc)'); closeB.onclick = () => close();
  head.append(E('span', 'ka-chip', `🎙️ ${o.where || 'Karaoke'}`), title, sub, E('span', 'sp'), closeB);
  const meter = E('div', 'ka-meter', null, [E('i')]), micB = E('button', 'ka-b', '🎙️ Thử mic'), weekEl = E('span', null, '');
  micB.onclick = () => micOn();
  foot.append(E('span', null, '🎙️ Mic'), meter, micB, E('span', null, '🎧 Đeo tai nghe để mic không thu tiếng nhạc'), E('span', 'sp'), weekEl);
  win.append(head, body, foot);
  document.body.append(back);
  back.addEventListener('mousedown', (e) => { if (e.target === back && view === 'pick') close(); });
  const onKey = (e) => { if (e.key !== 'Escape') return; e.stopPropagation(); if (view === 'sing') askStop(); else close(); };
  addEventListener('keydown', onKey, true);
  back.addEventListener('keydown', (e) => e.stopPropagation()); // gõ trong màn (ô tìm: 0 / + / − / W A S D) không tới phím tắt của cảnh 3D
  const onHide = () => close();
  addEventListener('pagehide', onHide);

  // ---------- Mic (K9) ----------
  async function micOn() {
    if (mic) return true;
    if (!navigator.mediaDevices?.getUserMedia) { micB.textContent = '🎙️ Máy không có mic'; return false; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
      if (closed) { stream.getTracks().forEach((t) => t.stop()); return false; }
      const ac = new (window.AudioContext || window.webkitAudioContext)(), an = ac.createAnalyser(), raw = ac.createAnalyser(); an.fftSize = raw.fftSize = 2048;
      const src = ac.createMediaStreamSource(stream), hp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(); // lọc băng thông ~200–3 500 Hz (bớt ù / gió / xì) trước khi chấm; `raw` giữ tín hiệu gốc chỉ để thấy đỉnh vỡ mic
      hp.type = 'highpass'; hp.frequency.value = 200; lp.type = 'lowpass'; lp.frequency.value = 3500;
      src.connect(hp); hp.connect(lp); lp.connect(an); src.connect(raw);
      mic = { stream, ac, an, raw, buf: new Float32Array(2048), rbuf: new Float32Array(2048) }; micB.textContent = '🎙️ Mic đang bật'; micB.disabled = true;
      meterLoop(); return true;
    } catch { micB.textContent = '🎙️ Cho phép micro để hát nhé'; micB.disabled = false; return false; }
  }
  function micOff() { if (!mic) return; mic.stream.getTracks().forEach((t) => t.stop()); mic.ac.close().catch(() => {}); mic = null; cancelAnimationFrame(meterRaf); }
  const rmsNow = () => { mic.an.getFloatTimeDomainData(mic.buf); let s = 0; for (const v of mic.buf) s += v * v; return Math.sqrt(s / mic.buf.length); };
  function meterLoop() {
    if (!mic || closed) return;
    const r = rmsNow(); meter.firstChild.style.width = `${Math.min(100, r * 600)}%`;
    if (view !== 'sing') { floor.push(r); if (floor.length > 120) floor.shift(); }
    meterRaf = requestAnimationFrame(meterLoop);
  }
  const threshold = () => { const a = [...floor].sort((x, y) => x - y), q = a.length ? a[Math.floor(a.length * 0.2)] : 0.004; return Math.max(0.012, q * 2.5); };

  // ---------- Điểm tuần (chân màn) ----------
  async function loadWeek(force) {
    try {
      if (force || !weekCache.v || Date.now() - weekCache.at > 5 * 60_000) weekCache = { at: Date.now(), v: await api('GET', '/karaoke/top?range=week') };
      const m = weekCache.v?.me; weekEl.replaceChildren(...(m ? ['Điểm tuần của bạn: ', E('b', null, String(m.pts)), ` · hạng ${m.rank}`] : ['Chưa có điểm tuần này']));
    } catch { weekEl.textContent = store ? '' : 'Bản xem thử: điểm không lưu'; }
  }

  // ---------- Chọn bài ----------
  const tabs = E('div', 'ka-tabs'), q = E('input', 'ka-in'), linkB = E('button', 'ka-b warn', '🔗 Dán link YouTube'), listEl = E('div', 'ka-list'), side = E('div', 'ka-side');
  q.placeholder = 'Gõ tên bài hoặc ca sĩ (không dấu cũng được), Enter để tìm'; q.maxLength = 120;
  for (const [k, t] of [['find', '🔎 Tìm bài'], ['hot', '🔥 Team đang hát'], ['mine', '⭐ Bài của tôi'], ['recent', '🕘 Vừa hát']]) { const b = E('button', null, t); b.dataset.k = k; b.onclick = () => setTab(k); tabs.append(b); }
  let deb = 0, seq = 0, linkMode = false;
  q.addEventListener('input', () => { clearTimeout(deb); if (linkMode) return; deb = setTimeout(() => searchLib(false), 600); });
  q.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; clearTimeout(deb); if (linkMode) addLink(); else searchLib(true); });
  linkB.onclick = () => { linkMode = !linkMode; linkB.textContent = linkMode ? '↩ Tìm theo tên' : '🔗 Dán link YouTube'; q.value = ''; q.placeholder = linkMode ? 'Dán link YouTube (youtube.com/watch?v=… hoặc youtu.be/…) rồi Enter' : 'Gõ tên bài hoặc ca sĩ (không dấu cũng được), Enter để tìm'; q.focus(); };
  function pickView() {
    view = 'pick'; title.textContent = '🎤 Karaoke'; sub.textContent = 'điểm tuần = tổng 5 bài cao nhất';
    body.replaceChildren(tabs, E('div', 'ka-row', null, [q, linkB]), E('div', 'ka-main', null, [listEl, side]));
    setTab(tab); setTimeout(() => q.focus(), 30);
  }
  function setTab(k) {
    tab = k; for (const b of tabs.children) b.classList.toggle('on', b.dataset.k === k);
    if (k === 'find') { if (!list.length && !q.value) showHint(); else renderList(); }
    else if (k === 'hot') loadHot();
    else if (k === 'recent') loadRecent();
    else { list = ls.get(LS_MINE, []).filter((s) => VID_RE.test(s?.vid)).map((s) => ({ ...s, src: 'mine' })); listCap = `⭐ Bài bạn đã hát · ${list.length} bài`; note = list.length ? '' : 'Chưa hát bài nào trên máy này.'; renderList(); }
  }
  function showHint() { list = []; listCap = ''; note = 'Gõ tên bài hoặc tên ca sĩ để tìm trong kho của app (miễn phí). Không có thì bấm "Tìm thêm trên YouTube".'; renderList(); }
  async function searchLib(enter) {
    const text = q.value.trim(); if (text.length < 2) { showHint(); return; }
    const my = ++seq; tab = 'find'; for (const b of tabs.children) b.classList.toggle('on', b.dataset.k === 'find');
    let items = [];
    try { items = (await api('GET', `/karaoke/lib?q=${encodeURIComponent(text)}`)).items || []; }
    catch (e) { if (my !== seq) return; if (e.code === 'off') { list = []; listCap = ''; note = 'Bản xem thử chưa nối máy chủ: dán link YouTube để hát thử (điểm không lưu).'; renderList(); return; } }
    if (my !== seq) return;
    list = items.map((s) => ({ ...s, src: 'lib' })); listCap = `📚 Có sẵn trong app · ${list.length} bài`; note = '';
    renderList();
    if (enter && !items.length) searchYt();
  }
  async function searchYt() {
    const text = q.value.trim(); if (text.length < 2) return;
    const my = ++seq; note = 'Đang tìm trên YouTube…'; renderList();
    try { const r = await api('GET', `/karaoke/search?q=${encodeURIComponent(text)}`); if (my !== seq) return; left = r.left; list = (r.items || []).map((s) => ({ ...s, src: 'yt' })); listCap = `🔎 Từ YouTube · ${list.length} bài`; note = !list.length ? 'YouTube không có bản karaoke nhúng được cho câu này, thử câu khác hoặc dán link.' : r.nokara ? 'Không thấy bản karaoke cho câu này: đây là vài bản gần nhất (có thể còn giọng ca sĩ). Thử thêm tên ca sĩ hoặc dán link.' : ''; }
    catch (e) { if (my !== seq) return; note = e.code === 'quota' ? 'Hôm nay hết lượt tìm, dán link YouTube hoặc chọn bài team đang hát nhé.' : e.code === 'off' ? 'Bản xem thử chưa nối máy chủ: dán link YouTube để hát thử.' : e.code === 'rate' ? 'Tìm nhanh quá, chờ một chút nhé.' : 'Chưa tìm YouTube được lúc này, dán link YouTube nhé.'; }
    renderList();
  }
  async function addLink() {
    const vid = parseVid(q.value); if (!vid) { note = 'Link chưa đúng, cần link video YouTube (youtube.com/watch?v=… hoặc youtu.be/…).'; renderList(); return; }
    note = 'Đang kiểm video…'; renderList();
    try { const r = await api('POST', '/karaoke/song', { vid }); markAdded(vid); list = [{ ...r.song, src: 'link' }]; listCap = '🔗 Link đã dán'; note = ''; select(list[0]); }
    catch (e) {
      if (e.code === 'off') { list = [{ vid, title: 'Video YouTube', channel: 'link đã dán', sec: 0, src: 'link' }]; listCap = '🔗 Link đã dán (bản xem thử)'; note = ''; select(list[0]); return; }
      note = e.code === 'embed' ? 'Video này không cho phát trong app, hoặc ngắn hơn 1 phút / dài hơn 15 phút. Chọn bản karaoke khác nhé.' : e.code === 'quota' ? 'Hôm nay hết lượt tra link mới, chọn bài có sẵn trong app nhé.' : e.code === 'hidden' ? 'Bài này đã bị ẩn.' : 'Chưa kiểm được video, thử lại nhé.';
    }
    renderList();
  }
  async function loadHot() {
    const my = ++seq; list = []; listCap = '🔥 Team đang hát · 7 ngày qua'; note = 'Đang tải…'; renderList();
    let items = []; try { items = (await api('GET', '/karaoke/hot')).items || []; } catch { /* bản xem thử / lỗi: hiện gợi ý */ }
    if (my !== seq || tab !== 'hot') return;
    if (items.length) { list = items.map((s) => ({ ...s, src: 'hot' })); note = ''; renderList(); return; }
    list = []; note = ''; renderList();
    listEl.append(E('div', 'ka-cap', 'Gợi ý mở hàng (bấm để tìm)'), ...GOI_Y.map((g) => { const it = E('div', 'ka-it', null, [thumb(null, 0), E('div', 'tx', null, [E('div', 't', g.title), E('div', 'c', g.by)])]); it.onclick = () => { if (linkMode) linkB.click(); q.value = g.q; searchLib(true); }; return it; }));
  }
  // 🕘 Vừa hát: 20 lượt lưu điểm gần nhất cả team (GET /karaoke/recent, Worker cache 30 s). Dòng: ai · bài · điểm (★ + "N phút trước" nhỏ).
  async function loadRecent() {
    const my = ++seq; list = []; listCap = '🕘 Vừa hát · 20 lượt gần nhất của team'; note = 'Đang tải…'; renderList();
    let r = null; try { r = await api('GET', '/karaoke/recent'); } catch { /* bản xem thử / lỗi */ }
    if (my !== seq || tab !== 'recent') return;
    const t = r?.now || Date.now(); list = (r?.items || []).filter((s) => VID_RE.test(s?.vid)).map((s) => ({ ...s, src: 'recent', ago: ago(t - s.at) }));
    note = list.length ? '' : r ? 'Chưa ai lưu điểm bài nào. Hát hết từ 80 % bài là vào đây.' : 'Chưa tải được danh sách (bản xem thử chưa nối máy chủ?).'; renderList();
  }
  function recentRow(s) {
    const it = E('div', 'ka-it', null, [thumb(s.vid, 0), E('div', 'tx', null, [E('div', 't', null, [E('b', null, s.name), ` · ${s.title}`]), E('div', 'c', [s.singer ? `🎤 ${s.singer}` : '', s.ago].filter(Boolean).join(' · '))]),
      E('div', 'me', '★'.repeat(stars(s.score)) || '☆', [E('b', null, String(s.score))])]);
    it.onclick = () => select({ vid: s.vid, title: s.title, channel: s.channel, singer: s.singer, src: 'recent' }); return it;
  }
  function renderList() {
    listEl.replaceChildren();
    if (listCap) listEl.append(E('div', 'ka-cap', listCap));
    for (const s of list) {
      if (s.src === 'recent') { listEl.append(recentRow(s)); continue; }
      const rec = s.rec ? `🏆 ${s.rec.name} ${s.rec.score}` : '';
      const tags = [s.plays ? E('span', 'ka-tag', `hát ${s.plays} lần`) : null, s.kara === false ? E('span', 'ka-tag', 'không ghi karaoke') : null].filter(Boolean); // kara: false = YouTube không có chữ karaoke / beat
      const it = E('div', `ka-it${sel?.vid === s.vid ? ' on' : ''}`, null, [thumb(s.vid, s.sec), E('div', 'tx', null, [E('div', 't', s.title, tags.length ? tags : null), E('div', 'c', [s.singer ? `🎤 ${s.singer}` : '', s.channel, rec].filter(Boolean).join(' · '))]),
        E('div', 'me', 'Bạn', [E('b', null, s.mine != null ? String(s.mine) : s.best != null ? String(s.best) : '–')])]);
      it.onclick = () => select(s); listEl.append(it);
    }
    if (note) listEl.append(E('div', `ka-note${/hết lượt|chưa|không/i.test(note) ? ' ka-err' : ''}`, note));
    if (tab === 'find' && !linkMode && q.value.trim().length >= 2 && list.every((s) => s.src !== 'yt')) {
      const more = E('div', 'ka-more', '🔎 Không thấy bản ưng ý? Tìm thêm trên YouTube', [left != null ? E('small', null, `hôm nay bạn còn ${left} lượt`) : null]); more.onclick = () => searchYt(); listEl.append(more);
    }
    if (tab === 'find') listEl.append(E('div', 'ka-note', 'Gõ không dấu cũng được. Bài nào bạn hát từ YouTube sẽ được lưu vào kho, lần sau ai tìm cũng ra ngay.'));
    renderSide();
  }
  async function select(s) {
    sel = s; for (const it of listEl.querySelectorAll('.ka-it')) it.classList.remove('on'); renderList(); renderSide();
    if (!store || !s.vid) return;
    try { const r = await api('GET', `/karaoke/top?range=song&song=${s.vid}`); if (sel !== s) return; s.board = r; renderSide(); } catch { /* chưa có trong kho */ }
  }
  function renderSide() {
    side.replaceChildren();
    if (!sel) { side.append(E('div', 'ka-note', 'Chọn một bài bên trái để xem kỷ lục và hát.'), E('div', 'ka-note', 'Mỗi bài xếp theo video: hai người hát cùng một video thì cùng một bảng.')); return; }
    const s = sel, b = s.board, mine = b?.me?.score ?? s.mine ?? s.best, rec = b?.top?.[0] || s.rec;
    const pv = E('div', 'ka-pv'); const im = new Image(); im.alt = ''; im.src = `https://i.ytimg.com/vi/${s.vid}/hqdefault.jpg`; pv.append(im);
    const go = E('button', 'ka-b go', '🎤 Hát bài này'); go.onclick = () => sing(s);
    side.append(pv, E('h3', null, s.title), E('div', 'ka-note', [s.singer ? `🎤 ${s.singer}` : '', s.channel, s.sec ? mmss(s.sec) : '', s.plays ? `hát ${s.plays} lần` : ''].filter(Boolean).join(' · ')),
      E('div', 'ka-stats', null, [E('div', null, 'Điểm cao nhất của bạn', [E('b', null, mine != null ? String(mine) : '–')]), E('div', null, 'Kỷ lục bài', [E('b', null, rec ? String(rec.score) : '–')]), E('div', null, 'Hạng bạn', [E('b', null, b?.me ? `#${b.me.rank}` : '–')])]),
      b?.top?.length ? E('div', 'ka-note', b.top.slice(0, 3).map((r, i) => `${['🥇', '🥈', '🥉'][i]} ${r.name} ${r.score}`).join('   ')) : '', go);
  }
  const markAdded = (vid) => { const f = ls.get('kara-song', {}); f[vid] = vnDay(); for (const k of Object.keys(f)) if (f[k] !== vnDay()) delete f[k]; ls.set('kara-song', f); };
  const addedToday = (vid) => ls.get('kara-song', {})[vid] === vnDay();

  // ---------- Hát ----------
  let detP = null; // pitchy (McLeod): nạp lười lần đầu vào màn hát; lỗi mạng / chunk thì chấm bằng tự tương quan dự phòng trong score.js
  const loadDet = () => (detP ||= import('./vendor/pitchy.js').then((m) => m.PitchDetector.forFloat32Array(2048)).catch(() => null));
  let sc = null, timer = 0, playing = false, started = false, pauses = 0, maxT = 0, dur = 0, live = null, added = null, cdTimer = 0, goodRun = 0, praiseAt = -99, trace = [], ask = null;
  async function sing(s) {
    if (!(await micOn())) { renderSide(); side.append(E('div', 'ka-note ka-err', 'Cần cho phép micro để chấm điểm. Bấm "Cho phép" trên thanh địa chỉ trình duyệt rồi thử lại.')); return; }
    view = 'sing'; sel = s; pauses = 0; maxT = 0; dur = s.sec || 0; started = false; playing = false; added = null; trace = []; goodRun = 0; praiseAt = -99;
    title.textContent = `🎤 ${s.title}`; sub.textContent = s.channel || '';
    const yt = E('div', 'ka-yt'), holder = E('div'), cd = E('div', 'ka-cd', 'Đang tải…'); yt.append(holder, cd);
    const prog = E('div', 'ka-prog', null, [E('i')]), clock = E('span', null, '0:00 / –:––'), vol = E('input'); vol.type = 'range'; vol.min = '0'; vol.max = '100'; vol.value = '70';
    const pauseB = E('button', 'ka-b', '⏸ Tạm dừng'), stopB = E('button', 'ka-b', '⏹ Dừng');
    const ring = E('div', 'ka-ring'); ring.innerHTML = '<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.9" fill="none" stroke="#2c2045" stroke-width="3"/><circle class="v" cx="18" cy="18" r="15.9" fill="none" stroke="#e879f9" stroke-width="3" stroke-linecap="round" stroke-dasharray="0 100"/></svg>'; ring.append(E('b', null, '0'));
    const bar = (label, color) => { const l = E('span', null, label), i = E('i'); i.style.background = color; return { el: E('div', 'ka-bar', null, [l, E('div', null, null, [i])]), l, i }; };
    const b1 = bar('🎙️ Cất giọng', '#22c55e'), b2 = bar('🎯 Giữ nốt', '#a855f7'), b3 = bar('🔊 Giọng trong', '#38bdf8');
    const pc = E('canvas', 'ka-pitch'); pc.width = 480; pc.height = 64;
    live = { yt, cd, prog, clock, ring, b1, b2, b3, pc, pauseB };
    body.replaceChildren(E('div', 'ka-sing', null, [E('div', 'ka-vid', null, [yt, E('div', 'ka-ctl', null, [E('span', null, '⏱'), clock, prog, E('span', null, '🔊 Nhạc'), vol, pauseB, stopB])]),
      E('div', 'ka-live', null, [ring, b1.el, b2.el, b3.el, pc, E('div', 'ka-note', 'Hát hết từ 80 % bài mới lưu điểm · ⏸ tối đa 2 lần, thời gian dừng không tính · Esc: hỏi dừng')])]));
    pauseB.onclick = () => { if (!player) return; if (playing) { if (pauses >= MAX_PAUSE) return; pauses++; player.pauseVideo(); pauseB.textContent = '▶ Hát tiếp'; } else if (started) { player.playVideo(); pauseB.textContent = pauses >= MAX_PAUSE ? '⏸ Hết lượt dừng' : '⏸ Tạm dừng'; } };
    stopB.onclick = () => finish(false);
    vol.oninput = () => player?.setVolume?.(Number(vol.value));
    sc = createScorer(mic.ac.sampleRate, await loadDet()); if (closed || view !== 'sing') return;
    let YT; try { YT = await ytApi(); } catch { cd.textContent = ''; cd.append(E('small', null, 'Không tải được trình phát YouTube. Kiểm tra mạng rồi thử lại.')); return; }
    if (closed || view !== 'sing') return;
    player = new YT.Player(holder, { host: 'https://www.youtube-nocookie.com', videoId: s.vid, width: '100%', height: '100%',
      playerVars: { controls: 0, disablekb: 1, fs: 0, rel: 0, modestbranding: 1, playsinline: 1, iv_load_policy: 3, origin: location.origin },
      events: { onReady, onStateChange, onError } });
    try { const f = player.getIframe?.(); if (f) f.setAttribute('allow', (f.getAttribute('allow') || '').split(';').map((x) => x.trim()).filter((x) => x && !/^(microphone|camera)/.test(x)).join('; ')); } catch { /* bỏ */ } // K7: không bao giờ trao mic cho iframe
    function onReady() {
      player.setVolume(Number(vol.value)); if (!dur) dur = player.getDuration?.() || 0;
      let n = 3; cd.replaceChildren(String(n), E('small', null, 'Sẵn sàng… hít một hơi 🎤'));
      cdTimer = setInterval(() => { n--; if (n > 0) { cd.firstChild.textContent = String(n); return; } clearInterval(cdTimer); cd.remove(); player.playVideo(); }, 1000);
    }
  }
  function onStateChange(e) {
    const S = window.YT?.PlayerState || { PLAYING: 1, PAUSED: 2, ENDED: 0, BUFFERING: 3 };
    if (e.data === S.PLAYING) {
      playing = true;
      if (!started) { started = true; o.onSing?.(true); const d = player.getDuration?.(); if (d > 0 && !sel.sec) dur = d; if (store && !addedToday(sel.vid)) added = api('POST', '/karaoke/song', { vid: sel.vid }).then((r) => { markAdded(sel.vid); if (r?.song?.sec) { sel.sec = r.song.sec; } return r; }).catch(() => null); }
      clearInterval(timer); timer = setInterval(frame, 50);
    } else if (e.data === S.ENDED) finish(true);
    else { playing = false; clearInterval(timer); }
  }
  function onError(e) {
    const code = e?.data, bad = YT_ERR_BAD.includes(code);
    if (bad && store && sel?.vid) api('POST', '/karaoke/song', { vid: sel.vid, broken: true }).catch(() => {});
    const s = sel; stopPlayer(); o.onSing?.(false);
    pickView(); note = bad ? 'Bài này không cho phát trong app, chọn bản karaoke khác nhé.' : 'Không phát được video này, chọn bài khác nhé.'; sel = s; renderList();
  }
  const thr = () => threshold();
  function frame() {
    if (!mic || !playing) return;
    mic.an.getFloatTimeDomainData(mic.buf); mic.raw.getFloatTimeDomainData(mic.rbuf);
    let pkRaw = 0; for (let i = 0; i < 2048; i++) { const v = mic.rbuf[i], a = v < 0 ? -v : v; if (a > pkRaw) pkRaw = a; }
    const f = sc.frame(mic.buf, thr(), pkRaw), t = player?.getCurrentTime?.() || 0; if (t > maxT) maxT = t;
    meter.firstChild.style.width = `${Math.min(100, f.rms * 600)}%`;
    trace.push(f.real && f.semi != null ? { s: f.semi, j: f.jump } : null); if (trace.length > 160) trace.shift();
    goodRun = f.real && !f.jump ? goodRun + 0.05 : f.on ? 0 : goodRun; const now = performance.now() / 1000;
    if (goodRun >= 10 && now - praiseAt > 20) { praiseAt = now; goodRun = 0; const p = E('div', 'ka-praise', ['🔥 Phiêu quá!', '🎶 Đúng nhịp!', '✨ Giọng ổn áp!'][Math.floor(Math.random() * 3)]); live.yt.append(p); setTimeout(() => p.remove(), 2100); }
    if (sc.st.total % 5 === 0) paintLive(t);
  }
  function paintLive(t) {
    const d = dur || player?.getDuration?.() || 0, r = sc.result(d ? t / d : 0);
    live.clock.textContent = `${mmss(t)} / ${mmss(d)}`; live.prog.firstChild.style.width = `${d ? Math.min(100, (t / d) * 100) : 0}%`;
    live.ring.querySelector('.v').setAttribute('stroke-dasharray', `${r.score} 100`); live.ring.querySelector('b').textContent = String(r.score);
    live.b1.l.textContent = `🎙️ Cất giọng · ${Math.round(r.cov * 100)} %`; live.b1.i.style.width = `${(r.parts[0] / PARTS[0]) * 100}%`;
    live.b2.l.textContent = `🎯 Giữ nốt · ${r.parts[1] >= 22 ? 'vững' : r.parts[1] >= 12 ? 'khá' : 'chênh'}`; live.b2.i.style.width = `${(r.parts[1] / PARTS[1]) * 100}%`;
    live.b3.l.textContent = `🔊 Giọng trong · ${r.parts[2] >= 10 ? 'trong' : 'còn đục'}`; live.b3.i.style.width = `${(r.parts[2] / PARTS[2]) * 100}%`;
    const g = live.pc.getContext('2d'), W = live.pc.width, Hh = live.pc.height; g.clearRect(0, 0, W, Hh); g.lineWidth = 2;
    const pts = trace.map((p, i) => p && [(i / 160) * W, Hh - ((p.s - 40) / 40) * Hh, p.j]);
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; if (!a || !b) continue; g.strokeStyle = b[2] ? '#f59e0b' : '#22c55e'; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
  }
  function askStop() {
    if (ask) { ask.remove(); ask = null; return; }
    const yes = E('button', 'ka-b warn', '⏹ Dừng'), no = E('button', 'ka-b', 'Hát tiếp');
    ask = E('div', 'ka-ask', 'Dừng bài này?', [yes, no]); yes.onclick = () => { ask?.remove(); ask = null; finish(false); }; no.onclick = () => { ask.remove(); ask = null; };
    live?.yt.append(ask);
  }
  function stopPlayer() { clearInterval(timer); clearInterval(cdTimer); playing = false; try { player?.destroy?.(); } catch { /* bỏ */ } player = null; }
  async function finish(ended) {
    if (view !== 'sing') return;
    const d = dur || player?.getDuration?.() || 0, s = sel, progress = ended ? 1 : d ? Math.min(1, maxT / d) : 0;
    stopPlayer(); if (started) o.onSing?.(false);
    const r = sc.result(progress), secSong = Math.round(s.sec || d), secSung = Math.min(secSong, Math.round(progress * secSong));
    // Số đo ẩn: bật bằng ?kdebug=1 hoặc localStorage.kdebug = '1'; chỉ in console ở máy này, không gửi đi đâu.
    try { if (/[?&]kdebug=1\b/.test(location.search) || localStorage.getItem('kdebug') === '1') { console.info('🎤 kdebug', s.title, r.score, r.parts.join('/')); console.table(r.dbg); window.__kdebug = r.dbg; } } catch { /* ẩn danh */ }
    view = 'result';
    let saved = null, why = '';
    if (progress < SAVE_AT) why = 'Chưa hết bài, điểm không lưu.';
    else if (!store) why = 'Bản xem thử: điểm không lưu.';
    else if (secSong < 60 || secSong > 900) why = 'Bài ngắn hơn 1 phút hoặc dài hơn 15 phút: không lưu điểm.';
    else {
      await added;
      try { saved = await api('POST', '/karaoke', { song: s.vid, sec_song: secSong, sec_sung: Math.max(secSung, Math.ceil(secSong * SAVE_AT)), score: r.score, parts: r.parts }); if (!saved.saved) why = 'Không lưu được: hát dồn chưa đủ 1 phút từ bài trước, quá 30 bài hôm nay, hoặc bài chưa vào kho.'; else { o.onSaved?.(); loadWeek(true); } }
      catch { why = 'Không lưu được điểm (mất mạng?).'; }
    }
    // Bài của tôi (máy này): điểm cao nhất mỗi bài
    const mine = ls.get(LS_MINE, []).filter((x) => x?.vid !== s.vid), prevBest = ls.get(LS_MINE, []).find((x) => x?.vid === s.vid)?.best;
    if (progress >= SAVE_AT) { mine.unshift({ vid: s.vid, title: s.title, channel: s.channel, sec: s.sec || secSong, best: Math.max(r.score, prevBest ?? 0), at: Date.now() }); ls.set(LS_MINE, mine.slice(0, 30)); }
    resultView(s, r, saved, why);
  }
  function resultView(s, r, saved, why) {
    title.textContent = '🎤 Kết quả'; sub.textContent = '';
    const card = E('div', 'ka-card');
    // Bố cục ("điểm final to nằm giữa, các phân tích nằm dưới") + thiết kế thiết kế 3c: tên bài nhỏ → vòng điểm RẤT TO giữa → sao + danh xưng →
    // dòng mục tiêu → lưới 2 × 2 phân tích → huy hiệu hạng / điểm tuần + dòng lưu → nút. Không có ô mẹo (chủ sản phẩm: "bỏ cái lần sau đi").
    const n = stars(r.score), rv = review(r), goal = nextGoal(r.score);
    const ring = E('div', 'ka-sring'); ring.innerHTML = '<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.9" fill="none" stroke="#2a2545" stroke-width="2.6"/><circle class="v" cx="18" cy="18" r="15.9" fill="none" stroke="#e879f9" stroke-width="2.6" stroke-linecap="round"/></svg>';
    ring.querySelector('.v').setAttribute('stroke-dasharray', `${r.score} 100`); ring.append(E('div', 'in', null, [E('b', null, String(r.score)), E('small', null, '/ 100 điểm')]));
    const st = E('span', 'ka-st', '★'.repeat(n), [E('i', null, '★'.repeat(5 - n))]);
    const ICON = ['🎙️', '🎯', '🔊', '🏁'], NAME = ['Cất giọng', 'Giữ nốt', 'Giọng trong', 'Hát trọn bài'],
      ASK = ['Bạn hát được bao nhiêu phần của bài', 'Giọng có đứng vững trên từng nốt không', 'Mic nghe rõ giọng, ít ồn, không hét vỡ', 'Bạn ở lại tới cuối bài không'];
    const cells = r.parts.map((v, i) => {
      const c = rv.cells[i], on = c.na ? 0 : Math.round(c.pct * 10), bar = E('div', 'ka-seg', null, Array.from({ length: 10 }, (_, k) => E('span', k < on ? 'on' : null)));
      const flag = i === rv.best ? E('em', 'g', '↑ mạnh nhất') : i === rv.weak ? E('em', 'w', '↓ yếu nhất') : null;
      return E('div', `ka-pt${i === rv.best ? ' best' : i === rv.weak ? ' weak' : ''}`, null, [
        E('div', 'r1', null, [E('span', 'ic', ICON[i]), E('span', 'nm', NAME[i]), flag, E('span', `tag t${c.lv}`, c.grade)]),
        E('div', 'q', ASK[i]), bar, E('div', 'r3', null, [E('span', null, r.why[i]), E('b', null, String(v), [E('small', null, ` / ${PARTS[i]}`)])])]);
    });
    card.append(E('div', 'ka-song', `🎤 ${s.title}`), ring, E('div', 'ka-verd', null, [st, E('span', null, RANKS[n])]),
      E('div', 'ka-next', null, goal.length > 1 ? [goal[0], E('b', null, goal[1]), goal[2]] : [goal[0]]), E('div', 'ka-parts', null, cells));
    const chips = E('div', 'ka-chips');
    if (saved?.saved) { if (saved.songRank) chips.append(E('span', null, `🏅 Hạng ${saved.songRank} bài này`)); if (saved.week) chips.append(E('span', null, `📅 Điểm tuần của bạn: ${saved.week.pts} · hạng ${saved.week.rank}`)); }
    card.append(chips, E('div', 'ka-saved', null, saved?.saved ? [E('b', null, '✓ Đã lưu điểm'), ' · cả team thấy lượt hát này ở thẻ 🕘 Vừa hát và bảng 🏆'] : [E('b', 'no', why || 'Điểm không lưu.')]));
    if (saved?.saved && (saved.record || saved.pb)) { card.append(E('div', 'ka-rec', saved.record ? '🏆 Kỷ lục mới!' : '🏆 Kỷ lục cá nhân!')); for (let i = 0; i < 28; i++) { const c = E('i', 'ka-conf'); c.style.left = `${Math.random() * 100}%`; c.style.background = ['#f472b6', '#facc15', '#22d3ee', '#a78bfa'][i % 4]; c.style.animationDelay = `${Math.random() * 0.6}s`; card.append(c); } }
    const again = E('button', 'ka-b go', '🔁 Hát lại'), other = E('button', 'ka-b', '🎵 Bài khác'), rank = E('button', 'ka-b', '🏆 Xem bảng'), cl = E('button', 'ka-b', '✕ Đóng');
    again.onclick = () => sing(s); other.onclick = () => pickView(); rank.onclick = () => { close(); o.openRank?.('karaoke'); }; cl.onclick = () => close();
    card.append(E('div', 'ka-row ka-acts', null, [again, other, rank, cl]));
    body.replaceChildren(E('div', 'ka-res', null, [card]));
  }

  function close() {
    if (closed) return; closed = true;
    clearTimeout(deb); stopPlayer(); if (started && view === 'sing') o.onSing?.(false); micOff();
    removeEventListener('keydown', onKey, true); removeEventListener('pagehide', onHide);
    back.remove(); cur = null; o.onClose?.();
  }
  pickView(); loadWeek();
  cur = { close };
  return cur;
}
