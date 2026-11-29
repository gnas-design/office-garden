// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Chọn 2 danh hiệu tuần muốn đeo ("chỉ có thể tối đa 2 danh hiệu 1 tuần"
// ảnh mockups/danh-hieu/02-chon-giu-2.png). Chunk lười: src/top3.js checkMine (lúc mở app) / cửa sổ 🏆 (nút Chọn ngay · Đổi lựa chọn) nạp khi cần.
// - openChoose(data): người đạt ≥ 3 danh hiệu (tính cả 💩 / 🍂) chọn 2 cái muốn ĐEO. rút gọn: MỘT popup, hiện MỘT lần (localStorage
//   tiêu đề, một dòng, thẻ (2 thẻ đầu chọn sẵn; chọn thẻ thứ 3 thì bỏ thẻ chọn lâu nhất), nút Xác nhận (POST /week/keep: trao tiếp ngay, MỘT lần).
// popup BẮT BUỘC (không ✕, Esc / bấm nền không đóng), hiện mỗi lần mở app tới khi xác nhận (không hạn; chưa xác nhận thì đang đeo 2 mặc định, danh hiệu dư chưa trao).
// - openGot(data): người xếp kế được trao danh hiệu (sau chốt cuối 10:00 thứ Sáu) thấy thẻ chúc mừng nêu tên người đã đủ 2 (Worker trả `by`, không email).
// Chữ: không dùng "nhường", "từ bỏ", "bỏ lại", "thừa".
import { injectCss } from './css/inject.js';
import { GAMES, esc, ddmm, saveKeep } from './top3.js';
import { FIRE_TITLE } from './titleFire.js';
import { chot } from './top3time.js';

injectCss('chon2', `
.c2-back { position: fixed; inset: 0; z-index: 96; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(6, 9, 20, .62); }
.c2-win { width: min(720px, 100%); max-height: calc(100vh - 32px); overflow: auto; background: #141829; color: #e8ebf5; border: 2px solid #f4a018; border-radius: 18px; padding: 20px 24px; box-shadow: 0 20px 60px rgba(0,0,0,.5); font-size: 14px; }
.c2-win h2 { margin: 0 0 6px; font-size: 22px; font-weight: 900; display: flex; align-items: center; gap: 8px; } .c2-win h2 b { color: #ffd36a; }
.c2-win h2 .cl { all: unset; cursor: pointer; margin-left: auto; font-size: 18px; color: #9aa3bd; padding: 2px 8px; border-radius: 8px; } .c2-win h2 .cl:hover { background: #232944; color: #fff; }
.c2-win p { margin: 0 0 14px; color: #c3c9dd; line-height: 1.5; } .c2-win p b { color: #fff; }
.c2-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; margin-bottom: 12px; }
.c2-card { all: unset; box-sizing: border-box; position: relative; cursor: pointer; padding: 12px 14px; min-height: 92px; border: 2px solid #3a4160; border-radius: 12px; background: #1a1f35; }
.c2-card:hover { border-color: #6b7391; } .c2-card:focus-visible { outline: 2px solid #f4a018; outline-offset: 2px; }
.c2-card .i { font-size: 22px; } .c2-card .n { display: block; margin-top: 4px; font-weight: 900; color: #ffd36a; font-size: 15px; } .c2-card .s { display: block; font-size: 12px; color: #9aa3bd; }
.c2-card .k { position: absolute; right: 10px; top: 10px; width: 20px; height: 20px; border-radius: 50%; border: 2px solid #6b7391; display: grid; place-items: center; font-size: 12px; font-weight: 900; }
.c2-card.on { border-color: #f4a018; background: #2a1d08; } .c2-card.on .k { background: #f4a018; border-color: #f4a018; color: #1d1200; }
.c2-card:not(.on) { opacity: .62; } .c2-card .x { display: none; margin-top: 6px; font-size: 11.5px; font-style: italic; color: #8a93ad; } .c2-card:not(.on) .x { display: block; }
.c2-lotus { padding: 8px 12px; border: 1px solid #2f6b43; background: #10261a; border-radius: 10px; color: #b7f0c8; margin-bottom: 14px; }
.c2-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; } .c2-row .sp { flex: 1; }
.c2-row button { all: unset; cursor: pointer; padding: 10px 18px; border-radius: 10px; font-weight: 900; background: #2e3557; } .c2-row button:hover { filter: brightness(1.15); }
.c2-row button.go { background: #f4a018; color: #1d1200; } .c2-row button[disabled] { opacity: .5; cursor: default; }
.c2-row small { color: #8a93ad; font-size: 12px; line-height: 1.5; text-align: right; }
.c2-got { position: fixed; z-index: 96; right: 24px; bottom: 90px; width: min(420px, calc(100vw - 32px)); background: #fff; color: #1b1f2e; border-radius: 16px; padding: 18px 20px; box-shadow: 0 16px 50px rgba(0,0,0,.45); font-size: 14px; }
.c2-got h3 { margin: 0 0 6px; font-size: 19px; font-weight: 900; } .c2-got p { margin: 0 0 8px; line-height: 1.5; color: #39405a; }
.c2-got .c2-row button { background: #e8ebf5; } .c2-got .c2-row button.go { background: #f4a018; }
`);

const num = (v) => Number(v || 0).toLocaleString('vi-VN');
// Số nhỏ dưới tên danh hiệu (đơn vị theo game; khớp weekNum ở src/xephang.js).
export function valText(g, v) {
  if (v == null) return '';
  if (g === 'snake2048') return `${num(v)} điểm`;
  if (g === 'photobooth') return `${num(v)} ảnh`;
  if (g === 'gym') return `${num(v)} điểm thể lực`;
  if (g === 'bat') return `${num(v)} phút`;
  if (g === 'loto') return `${num(v)} lần kinh`;
  if (g === 'karaoke') return `${num(v)} điểm karaoke`;
  if (g === 'cleaner') return `${num(v)} đống`;
  return `Elo ${num(v)}`;
}
// 💩 không có trong GAMES (thẻ tên vẽ riêng ở main.js): thêm cho popup / thẻ chúc mừng.
const G = (g) => (g === 'cleaner' ? { icon: '💩', name: FIRE_TITLE, head: 'Lao công Vườn Pet' } : GAMES[g] || { icon: '', name: g, head: '' });
const label = (g) => `${G(g).icon} ${G(g).name}`;
function toast(text) { const e = document.createElement('div'); e.className = 'petoffer'; e.textContent = text; document.body.appendChild(e); setTimeout(() => e.remove(), 6000); }

let openEl = null;
// Tắt popup trong phiên này (Để sau / lỗi 3 lần): lần mở app sau hỏi lại. src/top3.js checkMine đọc cùng khoá.
const sessOff = (period) => { try { sessionStorage.setItem(`chon2-off:${period}`, '1'); } catch { /* riêng tư */ } };
export function openChoose(data) {
  const c = data?.mine?.choose;
  if (!c || openEl) return;
  const max = (c.def || []).length || 2, pick = [...(c.keep || c.def || [])];
  let fails = 0; // lỗi mạng / 5xx lần 2 ⇒ hiện "Để sau"; lần 3 ⇒ thôi hỏi trong phiên (không kẹt người chơi)
  const back = document.createElement('div'); back.className = 'c2-back'; openEl = back;
  const close = () => { back.remove(); openEl = null; removeEventListener('keydown', onKey, true); };
  const onKey = (e) => { if (!openEl) return; e.stopImmediatePropagation(); if (e.key === 'Escape') e.preventDefault(); }; // bắt buộc: phím không đóng, không lọt xuống game
  const draw = () => {
    back.innerHTML = `<div class="c2-win" role="dialog" aria-modal="true" aria-label="Chọn 2 danh hiệu muốn đeo">
      <h2>🏆 Tuần này bạn đạt <b>${c.games.length} danh hiệu</b></h2>
      <p>Mỗi người đeo tối đa ${max}. Chọn ${max} danh hiệu bạn muốn đeo:</p>
      <div class="c2-cards">${c.games.map(({ game, val }) => `<button type="button" class="c2-card${pick.includes(game) ? ' on' : ''}" data-g="${esc(game)}" aria-pressed="${pick.includes(game)}">
        <span class="k">${pick.includes(game) ? '✓' : ''}</span><span class="i">${esc(G(game).icon)}</span><span class="n">${esc(G(game).name)}</span>
        <span class="s">${esc(G(game).head)}${val != null ? ` · ${esc(valText(game, val))}` : ''}</span></button>`).join('')}</div>
      <div class="c2-row"><button type="button" class="go"${pick.length === max ? '' : ' disabled'}>Xác nhận</button>${fails >= 2 ? '<button type="button" class="later">Để sau</button>' : ''}</div></div>`;
  };
  draw();
  back.addEventListener('click', async (e) => {
    const card = e.target.closest('.c2-card');
    if (card) { const g = card.dataset.g, i = pick.indexOf(g); if (i >= 0) pick.splice(i, 1); else { pick.push(g); if (pick.length > max) pick.shift(); } draw(); return; }
    if (e.target.closest('.later')) { sessOff(c.period); close(); return; } // lần mở app sau hỏi lại
    const go = e.target.closest('.go');
    if (!go || pick.length !== max) return;
    go.disabled = true;
    try {
      const r = await saveKeep(c.period, pick);
      toast(`Đã đeo ${(r?.keep || pick).map(label).join(' · ')}`);
      close();
    } catch (err) {
      const code = String(err?.code || err?.message || ''), st = Number(err?.status) || 0;
      if (st >= 400 && st < 500) { // 409 da-chon / 403 not-chooser (💩 đổi người, bạn còn ≤ 2) / 400 period (vừa sang kỳ mới)… ⇒ đóng, đọc lại /top3 bỏ bản lưu
        const kept = (err?.data?.keep || []).map(label).join(' · ');
        toast(code === 'da-chon' && kept ? `Bạn đã chọn trước đó: ${kept}` : 'Danh hiệu tuần của bạn vừa được cập nhật.');
        close(); import('./top3.js').then((t) => t.loadPrev(true)).catch(() => {});
        return;
      }
      fails++; // lỗi mạng / 5xx
      if (fails >= 3) { sessOff(c.period); toast('Chưa lưu được lựa chọn. Bạn đang đeo 2 danh hiệu mặc định, lần sau mở app sẽ hỏi lại.'); close(); return; }
      toast('Chưa lưu được lựa chọn, thử lại sau nhé.'); draw();
    }
  });
  addEventListener('keydown', onKey, true);
  document.body.appendChild(back);
}

export function openGot(data) {
  const got = data?.mine?.got;
  if (!got?.length || document.querySelector('.c2-got')) return;
  const { next } = chot(Date.now()), g = got[0];
  const why = g.by?.length === 1 ? `Vì <b>${esc(g.by[0])}</b> đã đủ 2 danh hiệu tuần` : 'Vì các bạn xếp trên đã đủ 2 danh hiệu tuần';
  const more = got.slice(1).map((x) => esc(label(x.game))).join(' · ');
  const el = document.createElement('div'); el.className = 'c2-got'; el.setAttribute('role', 'dialog');
  el.innerHTML = `<h3>🎉 Chúc mừng! Danh hiệu ${esc(label(g.game))} tuần này thuộc về bạn</h3>
    <p>${why}, danh hiệu ${esc(G(g.game).head)} được trao cho người xếp kế tiếp: chính là bạn (hạng ${esc(g.rank)}${g.val != null ? ` · ${esc(valText(g.game, g.val))}` : ''}). Chúc bạn đeo vui!</p>
    ${more ? `<p>Bạn cũng được trao: ${more}.</p>` : ''}<p>Đeo trên thẻ tên tới thứ Năm ${ddmm(next)} 21:00.</p>
    <div class="c2-row"><button type="button" class="go">Xem 🏆 Xếp hạng</button><button type="button" class="x">Đóng</button></div>`;
  el.addEventListener('click', (e) => {
    if (e.target.closest('.go')) { el.remove(); import('./xephang.js').then((m) => m.openRank('titles')).catch(() => {}); }
    else if (e.target.closest('.x')) el.remove();
  });
  document.body.appendChild(el);
}
