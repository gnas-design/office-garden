// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎁 Bảng Quà lên cấp, mockup qua-len-cap/40, 40b, 40c. Chunk lười: src/farm/index.js import khi bấm cụm "Cấp + thanh XP".
// Con đường đất nằm ngang 10 mốc (Cấp 5 … 50), tô xanh tới cấp hiện tại; mỗi mốc một thẻ: Đã nhận / Nhận / Khoá (phần thưởng vẫn hiện rõ).
// Bấm "Nhận" → POST /farm/lvgift { lv } (máy chủ kiểm XP + bit lvg, cộng hạt s:cd<lv> trong một batch); không có 🪷 trực tiếp.
import * as F from './rules.js';
import { el, num, openCard, toast } from './ui.js';

const CSS = `
.nt-card.nt-lvg{display:flex;flex-direction:column;height:min(640px,calc(100vh - 80px));max-height:none;overflow:hidden}
.nt-lvg>.nt-body{flex:1;min-height:0;display:flex;flex-direction:column;padding:0}
.nt-lvg .lg-top{display:flex;align-items:center;gap:12px;padding:10px 20px 6px;font-size:15px;font-weight:700;color:var(--ink2)}.nt-lvg .lg-top b{color:var(--ink)}.nt-lvg .lg-top .w{color:#b45309;font-weight:800}
.nt-lvg .lg-bar{flex:1;height:12px;border:2px solid var(--br);border-radius:999px;background:#fff;overflow:hidden}.nt-lvg .lg-bar u{display:block;height:100%;background:linear-gradient(#9be06a,#5fb53a)}
.nt-lvg .lg-road{flex:1;min-height:0;overflow-x:auto;overflow-y:hidden;scroll-behavior:smooth;padding:14px 20px 0}
.nt-lvg .lg-track{position:relative;display:flex;gap:18px;width:max-content;height:100%;min-height:380px;padding-bottom:58px;box-sizing:border-box}
.nt-lvg .lg-path{position:absolute;left:-20px;right:-20px;bottom:18px;height:26px;background:#e4c896;border-top:3px dashed #c8a46a;border-bottom:3px dashed #c8a46a}.nt-lvg .lg-path u{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(#9be06a,#5fb53a)}
.nt-lvg .lg-me{position:absolute;bottom:46px;transform:translateX(-50%);background:#5fb53a;color:#fff;border:2px solid #3f8f3a;border-radius:999px;padding:2px 9px 0;font-size:12px;font-weight:800;white-space:nowrap;z-index:2}
.nt-lvg .lg-dot{position:absolute;bottom:22px;width:18px;height:18px;margin-left:-9px;border-radius:50%;background:#fff;border:3px solid #8a8a8a;z-index:1}.nt-lvg .lg-dot.ok{border-color:#3f8f3a;background:#9be06a}.nt-lvg .lg-dot.go{border-color:#b98a00;background:#ffd23f}
.nt-lvg .lg-c{position:relative;flex:0 0 172px;display:flex;flex-direction:column;align-items:center;gap:6px;background:#fff;border:3px solid var(--br);border-radius:18px;box-shadow:0 5px 0 var(--br);padding:14px 10px 12px;text-align:center}
.nt-lvg .lg-c.done{opacity:.6}.nt-lvg .lg-c.lock{background:#f3efe6;border-color:#b7a88e;box-shadow:0 5px 0 #b7a88e}
.nt-lvg .lg-c.go{border-color:#e0a800;box-shadow:0 0 0 4px #ffe680,0 0 22px #ffd84a,0 5px 0 #b98a00;background:#fffdf0}
.nt-lvg .lg-c.big{flex-basis:196px}
.nt-lvg .lg-lv{background:var(--green);color:#fff;border:2.5px solid var(--dgreen);border-radius:999px;padding:4px 14px 0;font-size:16px;font-weight:800}.nt-lvg .lg-c.lock .lg-lv{background:#a89e8a;border-color:#8a8070}
.nt-lvg .lg-chest{position:relative;width:96px;height:76px}.nt-lvg .lg-c.big .lg-chest{width:116px;height:92px}.nt-lvg .lg-chest svg{width:100%;height:100%}
.nt-lvg .lg-c.go .lg-chest{animation:lgShake 1.6s ease-in-out infinite}@keyframes lgShake{0%,72%,100%{transform:none}78%{transform:rotate(-5deg)}86%{transform:rotate(5deg)}93%{transform:rotate(-2deg)}}
.nt-lvg .lg-chest .lk{position:absolute;right:2px;top:4px;font-size:22px}.nt-lvg .lg-chest .ck{position:absolute;right:-2px;top:-4px;width:26px;height:26px;border-radius:50%;background:#3f8f3a;color:#fff;font-size:15px;line-height:26px;border:2px solid #fff}
.nt-lvg .lg-rw{font-size:15px;font-weight:800;color:var(--ink)}.nt-lvg .lg-seed{width:20px;height:20px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#fff6b0,#f2c230 60%,#c99500);box-shadow:0 0 8px #ffd84a}
.nt-lvg .lg-pay{font-size:12px;font-weight:700;color:var(--ink2);line-height:1.2}.nt-lvg .lg-pay b{display:block;font-size:22px;color:#b98a00}
.nt-lvg .lg-btn{margin-top:auto;width:100%;border:3px solid #b98a00;border-radius:14px;background:linear-gradient(#ffe36a,#ffc93f);font:800 18px "Baloo 2",Inter,sans-serif;color:var(--ink);padding:8px 0 4px;cursor:pointer;box-shadow:0 4px 0 #b98a00}
.nt-lvg .lg-btn[disabled]{background:#f1ede4;border-color:#d4cbb8;box-shadow:none;color:#9a917e;font-size:14px;cursor:default}
.nt-lvg .lg-foot{flex:none;display:flex;align-items:center;gap:10px;border-top:3px dashed #e6cfa6;padding:10px 20px 12px;font-size:14px;font-weight:700;color:var(--ink2)}.nt-lvg .lg-foot b{color:var(--ink)}
.nt-lvg .lg-foot button{margin-left:auto;border:2.5px solid #9cc7f0;background:#e9f3ff;color:#2f6fa8;border-radius:999px;font:800 14px "Baloo 2",Inter,sans-serif;padding:6px 14px 3px;cursor:pointer}
.nt-lvg .lg-foot .w2,.nt-lvg .lg-foot .k2{display:none}.nt-lvg .lg-foot .sd{display:flex;align-items:center;gap:10px}.nt-lvg .lg-foot .sd b{white-space:nowrap}
.nt-lvg .lg-fly{position:fixed;z-index:70;pointer-events:none;width:22px;height:22px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#fff6b0,#f2c230 60%,#c99500);box-shadow:0 0 12px #ffd84a;transition:transform .8s cubic-bezier(.3,-.3,.6,1),opacity .8s}
/* 📱 Điện thoại dọc (CS-20261115-02, ảnh iPhone): khung cao tới dưới hàng nút khu (phủ HUD, cụm Cấp đã nằm trong khung), cuộn được trong 100dvh; rương xếp một hàng CUỘN NGANG có scroll-snap (mỗi lần dừng đúng giữa một thẻ, không cắt thẻ)
   đầu khung: dòng chữ + thanh XP trọn bề ngang (không còn vạch "|" lạc); chân khung 2 hàng: "N rương đang chờ nhận" / "N hạt" + nút "Mở bảng hạt ›" hình chữ nhật bo góc cao 44. Cùng điều kiện với khối màn dọc ở src/farm/ui.js. */
@media (max-width:600px) and (orientation:portrait){
.nt-card.nt-lvg{height:auto;left:16px!important;left:max(16px,env(safe-area-inset-left,0px))!important;right:16px!important;right:max(16px,env(safe-area-inset-right,0px))!important;bottom:12px!important;bottom:max(12px,env(safe-area-inset-bottom,0px))!important;max-height:calc(100vh - 124px)!important;max-height:calc(100dvh - 124px)!important}
.nt-lvg>.nt-body{flex:1 1 auto}
.nt-lvg .lg-top{flex-wrap:wrap;gap:6px 10px;padding:8px 14px 2px;font-size:14px;line-height:1.25}.nt-lvg .lg-top>span:first-child{flex:1 1 100%;min-width:0}.nt-lvg .lg-top .w{display:none}.nt-lvg .lg-bar{flex:1 1 100%;min-width:0;height:12px}
.nt-lvg .lg-road{flex:1 1 auto;overflow-y:auto;padding:10px 0 0;scroll-snap-type:x mandatory;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;scrollbar-width:none}.nt-lvg .lg-road::-webkit-scrollbar{display:none}
.nt-lvg .lg-track{height:auto;min-height:0;gap:14px;padding:4px calc(50vw - 95px) 54px}
.nt-lvg .lg-c{flex:0 0 152px;scroll-snap-align:center;gap:4px;padding:10px 8px 10px;border-radius:16px}.nt-lvg .lg-c.big{flex-basis:168px}
.nt-lvg .lg-lv{font-size:15px;padding:3px 12px 0}.nt-lvg .lg-chest,.nt-lvg .lg-c.big .lg-chest{width:84px;height:66px}.nt-lvg .lg-rw{font-size:14px}.nt-lvg .lg-pay{font-size:12px}.nt-lvg .lg-pay b{font-size:20px}
.nt-lvg .lg-btn{min-height:44px;font-size:17px;padding:7px 0 3px}.nt-lvg .lg-btn[disabled]{font-size:13px}
.nt-lvg .lg-path{bottom:14px;height:22px}.nt-lvg .lg-dot{bottom:16px}.nt-lvg .lg-me{bottom:38px;font-size:11px}
.nt-lvg .lg-foot{flex-wrap:wrap;align-items:center;gap:6px 10px;padding:8px 14px 10px}
.nt-lvg .lg-foot .w2{display:block;flex:1 1 100%;font-size:14px;font-weight:800;color:#b45309}
.nt-lvg .lg-foot .sd{display:block;flex:1 1 0;min-width:0;font-size:13px;line-height:1.25}.nt-lvg .lg-foot .k1{display:none}.nt-lvg .lg-foot .k2{display:inline}.nt-lvg .lg-foot .sd b{font-size:15px}.nt-lvg .lg-foot .nt{display:block;font-size:12px;font-weight:600;color:var(--ink2)}
.nt-lvg .lg-foot button{flex:none;margin-left:0;min-width:132px;height:44px;padding:0 14px;border-radius:14px;white-space:nowrap;font-size:15px;box-sizing:border-box}
}
`;
const chest = (open) => `<svg viewBox="0 0 100 80"><rect x="10" y="${open ? 36 : 32}" width="80" height="40" rx="6" fill="#a86a36" stroke="#5a3418" stroke-width="3"/>${open
  ? '<path d="M10 36 L18 8 L82 8 L90 36 Z" fill="#c4874c" stroke="#5a3418" stroke-width="3"/><circle cx="38" cy="30" r="5" fill="#ffd23f"/><circle cx="56" cy="28" r="4" fill="#ffd23f"/>'
  : '<path d="M10 34 Q50 4 90 34 Z" fill="#c4874c" stroke="#5a3418" stroke-width="3"/><rect x="34" y="14" width="8" height="22" fill="#ffd23f"/><rect x="58" y="14" width="8" height="22" fill="#ffd23f"/>'}<rect x="10" y="${open ? 48 : 44}" width="80" height="6" fill="#ffd23f"/><rect x="43" y="${open ? 42 : 38}" width="14" height="14" rx="3" fill="#ffd23f" stroke="#5a3418" stroke-width="2"/></svg>`;
// "ting-ting" nhẹ (theo công tắc âm thanh của app, như tiếng "bụp" của Nông Trại).
function ting() {
  try { if (localStorage.getItem('office-garden-sfx') === 'off') return; } catch { /* */ }
  try { const A = ting.ctx ||= new AudioContext(); for (const [f, d] of [[1568, 0], [2093, 0.12]]) { const o = A.createOscillator(), g = A.createGain(), t = A.currentTime + d; o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22); o.connect(g).connect(A.destination); o.start(t); o.stop(t + 0.24); } } catch { /* */ }
}

export function openLvGift({ me, post, after, seeds }) {
  if (!document.querySelector('style[data-lvg]')) { const st = document.createElement('style'); st.dataset.lvg = '1'; st.textContent = CSS; document.head.appendChild(st); }
  const { root, body } = openCard({ title: '🎁 Quà lên cấp', sub: 'Mỗi 5 cấp một Hạt Công Đức · hạt mốc N thu N × 100 🪷', tone: 'y', mid: true });
  root.classList.add('nt-lvg');
  let busy = false, first = true;
  const paint = () => {
    const d = me(); if (!d || !root.isConnected) return;
    const M = d.me, xp = M.xp || 0, lvg = (M.lvg || 0) >>> 0, ready = F.lvGiftsReady(xp, lvg), next = F.LV_GIFTS.find((N) => xp < F.lvXp(N));
    const have = Object.keys(F.MERIT).reduce((s, id) => s + (d.inv?.[`s:${id}`] || 0), 0);
    const top = M.max ? `<b>Cấp ${F.LV_MAX}</b> · tối đa` : next ? `<b>Cấp ${M.lv}</b> · còn <b>${num(F.lvXp(next) - xp)} XP</b> tới Cấp ${next}` : `<b>Cấp ${M.lv}</b>`;
    const prog = next ? Math.max(0, Math.min(1, (xp - F.lvXp(next - 5)) / (F.lvXp(next) - F.lvXp(next - 5)))) : 1;
    const cards = F.LV_GIFTS.map((N) => {
      const done = !!(lvg & F.lvBit(N)), go = !done && xp >= F.lvXp(N), n = F.lvGiftN(N), pay = N * F.MERIT_PAY;
      const btn = done ? '<button class="lg-btn" disabled>✓ Đã nhận</button>' : go ? `<button class="lg-btn" data-lv="${N}">Nhận</button>` : `<button class="lg-btn" disabled>🔒 Còn ${num(F.lvXp(N) - xp)} XP</button>`;
      return `<div class="lg-c ${done ? 'done' : go ? 'go' : 'lock'}${N === F.LV_MAX ? ' big' : ''}" data-c="${N}"><span class="lg-lv">Cấp ${N}</span><div class="lg-chest">${chest(done)}${done ? '<span class="ck">✓</span>' : go ? '' : '<span class="lk">🔒</span>'}</div>
        <div class="lg-rw">+${n} Hạt Công Đức</div><i class="lg-seed"></i><div class="lg-pay">trồng 12 giờ, thu${n > 1 ? ' mỗi cây' : ''}<b>${num(pay)} 🪷</b></div>${btn}</div>`;
    }).join('');
    const keep = body.querySelector('.lg-road')?.scrollLeft || 0; // vẽ lại (sau khi nhận) giữ chỗ cuộn
    body.innerHTML = `<div class="lg-top"><span>${top}</span>${ready.length ? `<span class="w">🎁 ${ready.length} rương đang chờ nhận</span>` : ''}<span class="lg-bar"><u style="width:${Math.round(prog * 100)}%"></u></span></div>
      <div class="lg-road"><div class="lg-track">${cards}<div class="lg-path"><u></u></div></div></div>
      <div class="lg-foot">${ready.length ? `<span class="w2">🎁 ${ready.length} rương đang chờ nhận</span>` : ''}<span class="sd"><span class="k1">🌱 Hạt Công Đức trong kho:</span><span class="k2">🌱 Trong kho:</span> <b>${have} hạt</b><span class="nt"> · gieo như hạt thường, không bán, không tặng</span></span><button data-a="seeds">Mở bảng hạt ›</button></div>`;
    // Đường đất: tô xanh tới vị trí cấp hiện tại (nội suy giữa hai cột mốc), chấm dưới mỗi thẻ, nhãn "Bạn · Cấp N".
    const track = body.querySelector('.lg-track'), cs = [...track.querySelectorAll('.lg-c')], cx = (c) => c.offsetLeft + c.offsetWidth / 2, fill = track.querySelector('.lg-path u');
    let xPos = cx(cs[0]) * Math.min(1, xp / F.lvXp(5));
    F.LV_GIFTS.forEach((N, k) => { if (xp >= F.lvXp(N)) xPos = k + 1 < cs.length ? cx(cs[k]) + (cx(cs[k + 1]) - cx(cs[k])) * Math.min(1, (xp - F.lvXp(N)) / (F.lvXp(F.LV_GIFTS[k + 1]) - F.lvXp(N))) : cx(cs[k]); });
    fill.style.width = `${xPos + 20}px`;
    cs.forEach((c, k) => { const N = F.LV_GIFTS[k], dot = el('i', `lg-dot${lvg & F.lvBit(N) ? ' ok' : xp >= F.lvXp(N) ? ' go' : ''}`); dot.style.left = `${cx(c)}px`; track.appendChild(dot); });
    const tag = el('span', 'lg-me', M.max ? `Bạn · Cấp ${F.LV_MAX}` : `Bạn · Cấp ${M.lv}`); tag.style.left = `${xPos}px`; track.appendChild(tag);
    if (first) { first = false; const road = body.querySelector('.lg-road'), tgt = cs.find((c) => !c.classList.contains('done')) || cs[cs.length - 1]; road.style.scrollBehavior = 'auto'; road.scrollLeft = Math.max(0, tgt.offsetLeft - (matchMedia('(max-width:600px) and (orientation:portrait)').matches ? (road.clientWidth - tgt.offsetWidth) / 2 : 40)); road.style.scrollBehavior = ''; } else { const road = body.querySelector('.lg-road'); road.style.scrollBehavior = 'auto'; road.scrollLeft = keep; road.style.scrollBehavior = ''; } // mở bảng: cuộn tới mốc gần nhất chưa nhận
    body.querySelector('[data-a=seeds]').onclick = () => seeds();
    body.querySelectorAll('[data-lv]').forEach((b) => { b.onclick = async () => {
      if (busy) return; busy = true; b.disabled = true;
      const lv = Number(b.dataset.lv), card = b.closest('.lg-c'), r0 = card.querySelector('.lg-chest').getBoundingClientRect();
      const r = await post('/farm/lvgift', { lv });
      busy = false;
      if (!r?.ok) { paint(); return; }
      ting();
      card.querySelector('.lg-chest').innerHTML = chest(true); // rương bật nắp
      const foot = body.querySelector('.lg-foot b')?.getBoundingClientRect();
      for (let j = 0; j < r.seeds; j++) { const f = el('i', 'lg-fly'); f.style.left = `${r0.left + r0.width / 2 - 11}px`; f.style.top = `${r0.top + 10}px`; document.body.appendChild(f); setTimeout(() => { if (foot) f.style.transform = `translate(${foot.left - r0.left - r0.width / 2 + 11}px,${foot.top - r0.top - 10}px)`; f.style.opacity = '0.2'; }, 30 + j * 160); setTimeout(() => f.remove(), 950 + j * 160); } // hạt bay vào kho
      toast(`🌱 +${r.seeds} Hạt Công Đức · ${num(lv * F.MERIT_PAY)} 🪷 khi chín`, null, true);
      after?.(); setTimeout(paint, 700);
    }; });
  };
  paint();
  return { paint };
}
