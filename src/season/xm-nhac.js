// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎄 Nhạc nền Noel trong văn phòng ("nhạc nền noel nhẹ nhẹ trong office khi ngày 14 mở đồ"). Chunk lười: main.js chỉ
// import khi ngày (VN) nằm trong mùa XM_SEASON; ở đây kiểm lại bằng xmSeason() (QA local ?xmnow=YYYY-MM-DD). 0 Convex / relay / Worker.
// Phát qua kênh nhạc chung của src/sfx.js (music.addTrack('xm')): một kênh, nên nhạc game (Splendor 'epic', Võ đài 'fight') tự thay
// bài, máy hát Café bật thì dừng nhạc game. Thêm: đang chơi game / bàn cờ / buổi bát xướng / lô tô (busy), máy hát đang phát, nhạc
// game khác đang phát, tab ẩn → nhường (dừng mềm); hết lý do → tự phát lại bài kế (xáo, không lặp liền kề).
// Nút nhạc (🎵 / 🔇, icon gọn) ở GÓC PHẢI thanh trên (cuối .topbar .tools; trước là nút 🎄 Nhạc Noel trên mebar): bật mặc định, nhớ localStorage 'xm-nhac-nen' ('off' = tắt; khác khoá 'xm-nhac' của nút 🔔
// nhắc mở cửa hàng). Tôn trọng 🎵 chung (office-garden-music): 🎵 tắt thì không phát; bấm bật 🎄 khi 🎵 đang tắt thì bật lại 🎵.
// Trình duyệt chặn tự phát: chỉ bắt đầu sau lần bấm / gõ đầu tiên trên trang.
import { music } from '../sfx.js';
import { xmSeason } from './xm-time.js';
import { SONGS, songBars, totalBars, playBar, makeFx, shuffler } from './xm-nhac-bai.js';

const KEY = 'xm-nhac-nen', GAP = 3.5; // giây lặng giữa hai bài
const ls = (v) => { try { if (v === undefined) return localStorage.getItem(KEY); localStorage.setItem(KEY, v); } catch { /* chế độ riêng tư */ } return null; };
// Máy yếu: ít lõi / ít RAM → bỏ lớp phụ (đôi lệch, hoạ âm, chuông lấp lánh, hộp nhạc rải).
const lite = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 || /[?&]xmlite\b/.test(location.search);

export function startNoelMusic({ busy = () => false, jukebox = () => false, host = document.querySelector('.topbar .tools') } = {}) {
  if (!xmSeason()) return null; // ngoài mùa (đồng hồ máy; local theo ?xmnow): không làm gì
  const next = shuffler(SONGS);
  let song = null, sBar = 0, gap = false, fx = null, fxBus = null, armed = false, poll = 0;
  const want = () => ls() !== 'off';
  // Bài 'xm' trên kênh nhạc chung: mỗi lần pump gọi schedule → một ô nhịp của bài hiện tại; hết bài → khoảng lặng → bài kế.
  music.addTrack('xm', {
    bar: 2,
    schedule(t, n, level, bus) {
      if (!bus) return 1;
      if (fxBus !== bus) { fx?.dispose(); fx = makeFx(bus.context, bus); fxBus = bus; }
      if (!song || gap) { if (gap) { gap = false; } song = next(); sBar = 0; label(); }
      const sec = playBar(bus.context, fx.input, song, sBar++, t, lite);
      if (sBar >= totalBars(song)) { gap = true; return sec + GAP; }
      return sec;
    },
    stop() { const f = fx; fx = null; fxBus = null; song = null; setTimeout(() => f?.dispose(), 3000); }, // lần sau phát lại: bài mới
  });
  // Nút ở thanh trên (tạo ở đây: ngoài mùa không có nút). Icon gọn, tên đầy đủ nằm ở title / aria-label.
  const btn = Object.assign(document.createElement('button'), { id: 'meXmMusic', type: 'button', className: 'ghost xm-music' });
  const label = () => {
    const on = want() && music.enabled, playing = music.track === 'xm';
    btn.textContent = on ? '🎵' : '🔇'; btn.setAttribute('aria-label', on ? 'Nhạc Noel · đang bật' : 'Nhạc Noel · tắt');
    btn.classList.toggle('off', !on);
    btn.title = !on ? (want() ? 'Nhạc nền đang tắt (🎵 chung). Bấm để bật nhạc Noel' : 'Bấm để bật nhạc nền Giáng sinh nhẹ trong văn phòng')
      : playing && song ? `Đang phát: ${song.name} · ${song.mood}. Bấm để tắt` : !armed ? 'Nhạc Noel phát sau lần bấm / gõ phím đầu tiên trên trang. Bấm để tắt'
      : 'Nhạc Noel tạm nhường (đang chơi game, máy hát Café hoặc nhạc game đang phát). Bấm để tắt';
  };
  btn.addEventListener('click', () => {
    if (want() && music.enabled) { ls('off'); music.stop('xm'); }
    else { ls('on'); if (!music.enabled) music.toggle(); armed = true; tick(); }
    label(); btn.blur();
  });
  if (host) host.appendChild(btn); else { btn.style.cssText = 'position:fixed;right:12px;top:12px;z-index:5'; document.body.appendChild(btn); } // cuối hàng nút phải; thiếu thanh trên thì nổi góc phải
  const blocked = () => !want() || !music.enabled || document.hidden || busy() || jukebox() || (music.playing && music.track !== 'xm');
  function tick() {
    if (!armed) return;
    if (!xmSeason()) { music.stop('xm'); return; } // hết mùa giữa phiên (để qua đêm 31/12)
    if (blocked()) { if (music.track === 'xm') music.stop('xm'); }
    else if (!music.playing) music.start('xm');
    label();
  }
  // Chỉ bắt đầu sau tương tác đầu tiên (tránh cảnh báo autoplay); đã tương tác trước khi chunk nạp thì bắt đầu luôn.
  const arm = () => { if (armed) return; armed = true; removeEventListener('pointerdown', arm, true); removeEventListener('keydown', arm, true); setTimeout(tick, 400); };
  if (navigator.userActivation?.hasBeenActive) arm();
  else { addEventListener('pointerdown', arm, { capture: true, passive: true }); addEventListener('keydown', arm, { capture: true, passive: true }); }
  poll = setInterval(tick, 1000);
  document.addEventListener('visibilitychange', tick);
  label();
  const api = { get song() { return song; }, get playing() { return music.track === 'xm'; }, get on() { return want(); }, lite, songs: SONGS, songBars, tick, btn,
    stop() { clearInterval(poll); music.stop('xm'); btn.remove(); } };
  if (/^(localhost|127\.)/.test(location.hostname)) window.__xmNhac = api; // QA local
  return api;
}
