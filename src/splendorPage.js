// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Trang Splendor riêng (route #splendor = chơi, #splendor-xem = xem; 7.15). main.js rẽ nhánh sớm tới đây nên KHÔNG dựng văn phòng
// 3D, relay, pet, farm, thanh dưới: chỉ đăng nhập (token đã lưu), bàn Splendor (src/splendor.js chế độ page) bên trái và chat riêng của bàn
// (src/splendorChat.js) bên phải. Màn "Đang vào bàn…" (#splBoot trong index.html) hiện từ khung đầu, mờ dần khi splendor:get có dữ liệu.
import * as THREE from 'three';
import { loadSessionLite, TOKEN_STORAGE_KEY } from './api.js';
import { createSplendor } from './splendor.js';
import { createTableChat } from './splendorChat.js';
import { injectCss } from './css/inject.js';
import CSS_MOBILE from './css/splendorMobile.css.js';

// Bậc bố cục theo cỡ cửa sổ (7.16): '' = ≥ 1280 (bố cục prod, không đổi), tl = 900–1279, tp = bảng dọc 600–899, pp = điện thoại dọc
// pl = điện thoại ngang (cao < 600). splendor.js đọc lớp trên <html> để vẽ khối người chơi gọn / thẻ gọn.
export const layMode = (w = innerWidth, h = innerHeight) => (w >= 1280 ? '' : h < 600 && w > h ? 'pl' : w < 600 ? 'pp' : w < 900 ? 'tp' : 'tl');

// Về văn phòng từ màn phụ (đăng xuất): đặt cờ spl-back như nút chính (splendor.goOffice) để văn phòng không tự chuyển lại.
const goOfficeBack = () => { try { sessionStorage.setItem('spl-back', '1'); } catch { /* riêng tư */ } location.href = `${location.pathname}${location.search}`; };

export async function bootSplendorPage() {
  const mode = location.hash === '#splendor-xem' ? 'watch' : 'play';
  const bootEl = document.getElementById('splBoot');
  const msg = (text, isErr = false) => { if (!bootEl) return; bootEl.querySelector('.spl-boot-msg').textContent = text; bootEl.classList.toggle('err', isErr); bootEl.classList.remove('out'); };
  // Dọn phần HTML của văn phòng (main.js không chạy tiếp nên không ai dùng tới): trang nhẹ, không chồng phím / bố cục.
  for (const el of [...document.body.children]) if (el !== bootEl && el.tagName !== 'SCRIPT') el.remove();
  document.title = 'Splendor · Office';
  window.__bootAlive = true; // màn lỗi 25 s của index.html không bật

  const res = await loadSessionLite();
  if (!res.session) { msg(res.error || 'Không vào được bàn.', true); return; }
  const { client, token, me } = res.session;
  if (!me) { msg('Chưa có nhân vật để ngồi bàn.', true); return; }

  // Bố cục: bàn bên trái (chiếm phần lớn), chat bàn cột phải 300 px; hẹp thì chat thu thành thanh dưới.
  document.documentElement.classList.add('spl-page-on');
  injectCss('splendor-mobile', CSS_MOBILE);
  // Điện thoại: vẽ tới mép (tai thỏ / vạch home lo bằng env(safe-area-inset-*)), bàn phím ảo co trang (Chrome Android). Chỉ trang này, văn phòng giữ meta cũ.
  document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content');
  let lay = null;
  const root = document.documentElement;
  const applyLay = () => {
    const m = layMode();
    if (m === lay) return false;
    lay = m;
    root.classList.remove('spl-tl', 'spl-tp', 'spl-pp', 'spl-pl', 'spl-b', 'spl-m');
    if (m) root.classList.add(`spl-${m}`);
    if (m === 'pp' || m === 'tp' || m === 'pl') root.classList.add('spl-b');
    if (m === 'pp' || m === 'pl') root.classList.add('spl-m');
    return true;
  };
  applyLay();
  // Chiều cao thật (thanh Safari / Chrome, bàn phím): --apph = khung bàn (không đổi khi đang gõ chat để bàn không nhảy), --vvh / --vvt = vùng nhìn thấy cho ngăn kéo chat.
  const vv = globalThis.visualViewport;
  const typing = () => !!document.activeElement?.matches?.('.spl-page-chat :is(input, textarea)'); // chỉ ô gõ; nút 💬 giữ focus không tính (xoay máy bàn vỡ)
  const syncVh = () => {
    const h = Math.round(vv?.height || innerHeight);
    root.style.setProperty('--vvh', `${h}px`); root.style.setProperty('--vvt', `${Math.round(vv?.offsetTop || 0)}px`);
    if (!typing()) root.style.setProperty('--apph', `${Math.round(innerHeight)}px`);
  };
  syncVh();
  vv?.addEventListener('resize', syncVh); vv?.addEventListener('scroll', syncVh);
  const chatEl = document.createElement('aside');
  chatEl.className = 'spl-page-chat';
  if (lay) chatEl.classList.add('collapsed'); // < 1280: chat là nút 💬 + ngăn kéo
  document.body.appendChild(chatEl);
  const chat = createTableChat({ client, token, me, mount: chatEl });

  const table = new THREE.Group(); // bàn "ảo": splendor.js cần table để đặt nhãn / tính ghế, không có cảnh nào vẽ nó
  const spl = createSplendor({ client, token, me, table, lockWalk() {}, teleport() {}, page: mode });
  // Ngăn kéo chat đang mở ở bố cục hẹp: chạm ra ngoài thì đóng (chạm đó không tính là bấm bàn).
  document.addEventListener('click', (e) => {
    if (!lay || chatEl.classList.contains('collapsed') || chatEl.contains(e.target)) return;
    e.stopImmediatePropagation(); e.preventDefault(); chatEl.querySelector('.spc-toggle')?.click();
  }, true);
  // Đóng ngăn kéo thì bỏ focus khỏi nút 💬 / ô gõ (không giữ trạng thái "đang gõ", bàn phím ảo cụp).
  chatEl.addEventListener('click', () => setTimeout(() => { if (chatEl.classList.contains('collapsed') && chatEl.contains(document.activeElement)) { document.activeElement.blur(); syncVh(); } }));

  // Màn nhẹ khi không ở bàn (đã rời / bàn trống / chưa có ghế): không tải 3D, chỉ hai nút.
  const away = document.createElement('div');
  away.className = 'spl-page-away';
  away.hidden = true;
  away.innerHTML = '<div class="spl-page-away-card"><div class="t"></div><div class="s"></div><div class="b"><button type="button" class="primary" data-go="office">🏢 Về văn phòng</button><button type="button" class="ghost" data-go="join">💎 Vào bàn</button></div></div>';
  document.body.appendChild(away);
  away.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]')?.dataset.go;
    if (go === 'office') spl.goOffice();
    else if (go === 'join') { away.hidden = true; if (mode === 'watch') spl.watch(); else spl.join(); }
  });
  let everActive = false, shown = false;
  const t0 = performance.now();
  const reveal = () => { if (shown) return; shown = true; bootEl?.classList.add('out'); setTimeout(() => bootEl?.remove(), 320); };
  // Nhịp của trang: splendor.update (đồng hồ lượt, nhạc, đếm ngược) 5 lần / giây; màn chờ chuyển sang bàn khi có dữ liệu.
  // Ô người chơi to theo chiều cao còn dư ("phần dư bên dưới nhiều, cho mấy ô của user to hơn"): đo khung người chơi ở cỡ gốc
  // rồi đặt hệ số --pscale (0,75 → 1,3) trên bảng, giới hạn theo cả chiều cao cột (chừa ≥ 140 px cho nhật ký) lẫn chiều rộng cột.
  // Chỉ tính lại khi số người / cỡ cửa sổ / trạng thái bàn đổi (mỗi lần vẽ bảng chỉ so khoá, không đo lại).
  // Bàn game phóng theo chỗ trống (cột người chơi thu còn 3/4 thì bàn phải dùng hết bề ngang nhả ra): bố cục rộng (khung trái ≥ 905 px
  // thẻ 108 px, cột hành động, cột token) phóng cả bàn bằng zoom --bz tới khi chạm bề ngang (905 px gốc) hoặc chiều cao (quý tộc + 3 hàng thẻ 148 px), trần 1,6.
  // Khung hẹp hơn 905 px: không phóng (thẻ tự co theo bề ngang, cột hành động dưới token).
  function fitBoard(ov) {
    const left = ov.querySelector('.spl-left'), nb = ov.querySelector('.spl-board > .nobles');
    ov.style.setProperty('--bz', '1');
    if (!left || !nb || innerWidth <= 900 || root.classList.contains('spl-b') || left.clientWidth < 905) return;
    const needH = nb.offsetHeight + 3 * 148 + 3 * 10 + 28; // hàng quý tộc + 3 hàng thẻ + khe 10 px + đệm bàn 14 px × 2
    const z = Math.floor(Math.min(1.6, left.clientWidth / 905, left.clientHeight / needH) * 20) / 20;
    if (z > 1) ov.style.setProperty('--bz', String(z));
  }
  let fitKey = '';
  function fitPlayers(force = false) {
    const ov = document.querySelector('.spl'), side = ov?.querySelector('.spl-side');
    const ps = side ? [...side.querySelectorAll('.spl-player')] : [];
    if (!ov || !ps.length) return;
    if (root.classList.contains('spl-b')) { ov.style.setProperty('--pscale', '1'); ov.style.setProperty('--bz', '1'); return; } // bố cục gọn: không phóng
    // Khoá: số người, cỡ cửa sổ, trạng thái + số đá / thẻ giữ / bonus từng người (túi đầy hơn thì hàng có thể xuống dòng).
    const d = spl.game.doc, sig = (d?.players || []).map((p) => `${Object.values(p.tokens || {}).filter(Boolean).length}.${p.reserved?.length}.${Object.values(p.bonus || {}).filter(Boolean).length}`).join(',');
    const key = `${ps.length}|${innerWidth}x${innerHeight}|${d?.status}|${sig}`;
    if (!force && key === fitKey && ov.style.getPropertyValue('--pscale')) return;
    fitKey = key;
    fitBoard(ov);
    const set = (v) => ov.style.setProperty('--pscale', String(v));
    set(1);
    const gap = 8, logMin = 140, SC_MIN = 0.75, SC_MAX = 1.3; // cột người chơi 3/4 bản cũ (bề ngang, trần phóng 1,7 → 1,3), ô nhỏ nhất 0,75 cỡ gốc
    const avail = side.clientHeight - logMin - gap * (ps.length + 1);
    const natH = Math.max(...ps.map((p) => p.offsetHeight));
    // Phóng theo chiều cao còn dư; hàng Túi / Bonus được xuống dòng nên to lên không tràn ngang. Còn tràn (cột cuộn / ô rộng hơn khung) thì lùi 0,05 / lần.
    let sc = Math.floor(Math.max(SC_MIN, Math.min(SC_MAX, avail / ps.length / natH)) * 20) / 20;
    set(sc);
    const logEl = side.querySelector('.spl-log');
    const over = () => side.scrollHeight > side.clientHeight + 1 || (logEl && logEl.offsetHeight < logMin - 1) || ps.some((p) => { const r = p.getBoundingClientRect(); return [...p.querySelectorAll('.gem, .card, b, .pts, .lbl')].some((c) => c.getBoundingClientRect().right > r.right - 2); });
    for (let i = 0; i < 20 && sc > SC_MIN && over(); i++) { sc = Math.round((sc - 0.05) * 100) / 100; set(sc); }
  }
  new MutationObserver(() => requestAnimationFrame(() => fitPlayers())).observe(document.body, { childList: true }); // bảng mở / đóng
  let fitObs = null;
  addEventListener('resize', () => requestAnimationFrame(() => { syncVh(); if (applyLay()) { if (lay) chatEl.classList.add('collapsed'); spl.relayout(); } fitPlayers(true); }));
  document.addEventListener('fullscreenchange', () => setTimeout(() => { syncVh(); spl.relayout(); }, 120));
  const tick = setInterval(() => {
    const ov = document.querySelector('.spl');
    if (ov && fitObs?.el !== ov) { fitObs?.disconnect(); fitObs = new MutationObserver(() => fitPlayers()); fitObs.observe(ov, { childList: true }); fitObs.el = ov; fitPlayers(true); }
    spl.update(0.2, true, false);
    const g = spl.game;
    if (g.active) { everActive = true; away.hidden = true; reveal(); return; }
    // Chưa / không ở bàn: sau khi đã có câu trả lời (doc hoặc hết 2,5 s chờ) thì hiện màn nhẹ thay vì treo màn chờ.
    if (!g.doc && performance.now() - t0 < 2500) return;
    reveal();
    if (!away.hidden) return;
    const gone = !g.doc;
    away.querySelector('.t').textContent = everActive || g.watchStopped ? (mode === 'watch' ? 'Đã thôi xem bàn' : 'Đã rời bàn') : gone ? 'Bàn Splendor đang trống' : mode === 'watch' ? 'Không mở được bàn để xem' : 'Bạn chưa có ghế ở bàn này';
    away.querySelector('.s').textContent = gone ? 'Về văn phòng để mở bàn mới với đồng nghiệp hoặc bot.' : 'Bạn có thể vào lại bàn hoặc về văn phòng.';
    const jb = away.querySelector('[data-go="join"]'); jb.hidden = gone; jb.textContent = mode === 'watch' ? '👀 Xem bàn' : '💎 Vào bàn';
    away.hidden = false;
  }, 200);
  // Phím: Space / Esc của bàn như ở văn phòng (ô chat tự chặn phím của nó).
  addEventListener('keydown', (e) => { if (e.target?.closest?.('input, textarea')) return; if (spl.onKey(e)) e.preventDefault(); });
  // Tab khác đăng xuất (xoá token đã lưu): trang này báo và chỉ còn nút về văn phòng.
  addEventListener('storage', (e) => {
    if (e.key !== TOKEN_STORAGE_KEY || e.newValue) return;
    clearInterval(tick); spl.dispose(); chat.destroy(); // dừng hẳn: nhạc, nhịp tim, đăng ký splendor:get / label, chat
    document.body.querySelectorAll('.spl, .spl-page-chat, .spl-page-away').forEach((el) => el.remove());
    const b = document.createElement('div');
    b.className = 'spl-page-away full'; // chat đã gỡ: màn phủ cả cửa sổ, không chừa cột 324 px
    b.innerHTML = `<div class="spl-page-away-card"><div class="t">Bạn đã đăng xuất</div><div class="s">Phiên đăng nhập trên máy này vừa kết thúc.</div><div class="b"><button type="button" class="primary">🏢 Về văn phòng</button></div></div>`;
    b.querySelector('button').onclick = goOfficeBack;
    document.body.appendChild(b);
  });
}
