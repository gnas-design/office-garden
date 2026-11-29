// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// CSS riêng của Top 3 tuần các game: huy hiệu `.title-top1` trên thẻ tên / trong cửa sổ 🏆 (bảng ở src/css/xephang.css.js).
// Chèn một lần khi src/top3.js nạp (injectCss). Huy hiệu (thiết kế, đã duyệt bản 2); keyframes đổi tiền tố t1-.
export default `
/* Phong cách "lung linh huyền ảo" dùng chung mọi danh hiệu: nền chuyển màu mềm, quầng sáng thở, vệt sáng lướt, cực quang trôi, 3 lấp lánh chữ thập; MỖI GAME MỘT TÔNG (--fire / --fire2 / --bg / --ink).
   Chỉ animate transform / opacity (compositor, không paint lại theo khung), DOM giữ nguyên (.p .f .t .em .sp) để thẻ gym dùng chung; .f (ngọn lửa cũ) ẩn. Lá vàng thêm 7 lá .lf rơi chéo theo gió. */
.title-top1 { --s: 12px; --fire: #fb7185; --fire2: #fbbf24; --bg: #7f1d1d; --ink: #fde68a; position: relative; display: inline-flex; align-items: center; gap: .4em; font: 900 var(--s)/1 Inter, system-ui, sans-serif; letter-spacing: .04em; text-transform: uppercase; padding: .32em .78em .4em; border-radius: 999px; white-space: nowrap;
  background: radial-gradient(ellipse 60% 140% at 50% 120%, color-mix(in srgb, var(--fire) 38%, transparent), transparent 70%), linear-gradient(105deg, color-mix(in srgb, var(--bg) 62%, #000) 0%, color-mix(in srgb, var(--fire) 24%, color-mix(in srgb, var(--bg) 70%, #000)) 48%, color-mix(in srgb, var(--bg) 62%, #000) 100%);
  border: 1px solid color-mix(in srgb, var(--fire) 70%, #fff); box-shadow: 0 0 .5em color-mix(in srgb, var(--fire) 45%, transparent), inset 0 0 .9em color-mix(in srgb, var(--fire2) 22%, transparent); animation: t1-bob 3.6s ease-in-out infinite; }
.title-top1::before { content: ""; position: absolute; inset: -1px; border-radius: inherit; pointer-events: none; z-index: -1; box-shadow: 0 0 .9em .1em var(--fire), 0 0 2em color-mix(in srgb, var(--fire2) 55%, transparent); opacity: .35; animation: t1-halo 3.2s ease-in-out infinite alternate; }
.title-top1 .t { position: relative; display: inline-block; z-index: 2; }
.title-top1 .sh, .title-top1 .sh2 { position: absolute; left: 0; top: 0; color: transparent; pointer-events: none; }
.title-top1 .sh { text-shadow: 0 0 2px #000, 0 0 2px #000, 0 0 3px #000, 0 0 8px var(--fire), 0 0 16px color-mix(in srgb, var(--fire) 60%, transparent); }
.title-top1 .sh2 { text-shadow: 0 0 9px var(--fire2), 0 0 20px color-mix(in srgb, var(--fire2) 60%, transparent), 0 0 30px color-mix(in srgb, var(--fire) 40%, transparent); opacity: 0; animation: t1-glow 3.2s ease-in-out infinite; }
.title-top1 .g { position: relative; display: inline-block; padding: .3em 0 .1em; margin: -.3em 0 -.1em; /* chừa chỗ dấu tiếng Việt, không thì background-clip cắt mất */ color: transparent; -webkit-text-fill-color: transparent;
  background: linear-gradient(180deg, #fff 0%, color-mix(in srgb, var(--ink) 55%, #fff) 45%, var(--ink) 100%); -webkit-background-clip: text; background-clip: text; }
.title-top1 .p { position: relative; flex: none; font-size: 1.3em; line-height: 1; height: 1em; display: flex; align-items: center; justify-content: center; z-index: 3; filter: drop-shadow(0 1px 1px rgba(0, 0, 0, .5)) drop-shadow(0 0 4px color-mix(in srgb, var(--fire) 70%, transparent)); animation: t1-ico 3.6s ease-in-out infinite; }
.title-top1 .p.l { margin-left: -.35em; } .title-top1 .p.r { margin-right: -.35em; animation-delay: -1.8s; }
.title-top1 .f { display: none; }
/* .em = lớp phủ cắt theo viền pill: vệt sáng lướt (::before) + cực quang hai đốm màu trôi chậm (::after) */
.title-top1 .em { position: absolute; inset: 0; border-radius: inherit; overflow: hidden; pointer-events: none; z-index: 4; }
.title-top1 .em::before { content: ""; position: absolute; top: -30%; bottom: -30%; left: 0; width: 34%; background: linear-gradient(100deg, transparent, rgba(255, 255, 255, .5), transparent); transform: translateX(-130%) skewX(-18deg); animation: t1-sweep 4.2s ease-in-out infinite; }
.title-top1 .em::after { content: ""; position: absolute; inset: -60% -20%; background: radial-gradient(circle at 25% 50%, color-mix(in srgb, var(--fire) 55%, transparent) 0, transparent 28%), radial-gradient(circle at 75% 50%, color-mix(in srgb, var(--fire2) 45%, transparent) 0, transparent 28%); opacity: .55; mix-blend-mode: screen; animation: t1-aur 7s ease-in-out infinite alternate; }
/* 3 lấp lánh chữ thập, nhấp nháy lệch pha */
.title-top1 .sp { position: absolute; width: 7px; height: 7px; margin: -3px 0 0 -3px; pointer-events: none; z-index: 5; opacity: 0; background: linear-gradient(#fff, #fff) 50% 50% / 100% 1px no-repeat, linear-gradient(#fff, #fff) 50% 50% / 1px 100% no-repeat; filter: drop-shadow(0 0 2px var(--fire2)); animation: t1-tw 2.8s ease-in-out infinite; }
.title-top1 .sp:nth-last-of-type(3) { left: 14%; top: 22%; animation-delay: -.3s; } .title-top1 .sp:nth-last-of-type(2) { left: 56%; top: 84%; animation-delay: -1.5s; } .title-top1 .sp:nth-last-of-type(1) { left: 88%; top: 18%; animation-delay: -2.3s; }
@keyframes t1-bob { 0%, 100% { transform: translateY(-.6px); } 50% { transform: translateY(.9px); } }
@keyframes t1-halo { from { opacity: .2; } to { opacity: .6; } }
@keyframes t1-glow { 0%, 100% { opacity: 0; } 50% { opacity: .9; } }
@keyframes t1-ico { 0%, 100% { transform: translateY(0) rotate(-4deg) scale(1); } 50% { transform: translateY(-1px) rotate(4deg) scale(1.1); } }
@keyframes t1-sweep { 0%, 12% { transform: translateX(-130%) skewX(-18deg); } 55%, 100% { transform: translateX(420%) skewX(-18deg); } }
@keyframes t1-aur { from { transform: translateX(-9%) rotate(-5deg); } to { transform: translateX(9%) rotate(5deg); } }
@keyframes t1-tw { 0%, 55%, 100% { opacity: 0; transform: scale(.2) rotate(0); } 75% { opacity: 1; transform: scale(1) rotate(45deg); } }
.title-top1.static, .title-top1.static *, .title-top1.static::before, .title-top1.static *::before, .title-top1.static *::after { animation: none !important; } .title-top1.static .sh2 { opacity: .45; } .title-top1.static .sp { display: none; } .title-top1.static::before { opacity: .4; } .title-top1.static .em::before { display: none; }
@media (prefers-reduced-motion: reduce) { .title-top1, .title-top1 *, .title-top1::before, .title-top1 *::before, .title-top1 *::after { animation: none !important; } .title-top1 .sh2 { opacity: .45; } .title-top1 .sp, .title-top1 .em::before { display: none; } .title-top1 .lf { opacity: 0; } .title-top1 .lf:nth-of-type(-n+2) { opacity: .9; } }
/* Màu theo game; lớp có tiền tố t1- (lớp trần .snake / .fight trùng khung game ở styles.css). Cùng ngôn ngữ, mỗi game một tông */
.title-top1.t1-fight { --fire: #fb7185; --fire2: #fbbf24; --bg: #7f1d1d; --ink: #fecdd3; } /* Võ đài: hồng ngọc đỏ → vàng */
.title-top1.t1-gem { --fire: #e879f9; --fire2: #67e8f9; --bg: #4c1d95; --ink: #f5d0fe; } /* Splendor: tím kim cương → xanh băng */
.title-top1.t1-snake { --fire: #4ade80; --fire2: #5eead4; --bg: #14532d; --ink: #bbf7d0; } /* Rắn: lục bảo → ngọc lam */
.title-top1.t1-photo { --fire: #f472b6; --fire2: #fcd34d; --bg: #831843; --ink: #fde68a; } /* Xí Xọn: hồng đào → nắng vàng */
.title-top1.t1-gym { --fire: #38bdf8; --fire2: #22d3ee; --bg: #0c4a6e; --ink: #bae6fd; } /* Gym: xanh điện → cyan */
.title-top1.t1-bat { --fire: #a78bfa; --fire2: #f0abfc; --bg: #3b0764; --ink: #ddd6fe; } /* Bát xướng: tím chuông → hồng sương */
.title-top1.t1-kara { --fire: #e879f9; --fire2: #22d3ee; --bg: #4a044e; --ink: #f5d0fe; } /* 🚿🎤 Ca Sĩ Phòng Tắm: hồng neon sân khấu → xanh nước */
.title-top1.t1-loto { --fire: #fb923c; --fire2: #fde047; --bg: #7c2d12; --ink: #fed7aa; } /* Lô tô: cam bóng → vàng chanh */
.title-top1.t1-covua { --fire: #818cf8; --fire2: #fde68a; --bg: #1e1b4b; --ink: #e0e7ff; } /* ♛ Napoleon (cờ vua): chàm hoàng gia → vàng vương miện */
.title-top1.t1-cotuong { --fire: #ef4444; --fire2: #fbbf24; --bg: #450a0a; --ink: #fee2e2; } /* 🐘 Tôn Tử (cờ tướng): đỏ quân tướng → vàng đồng */
.title-top1.t1-cocaro { --fire: #2dd4bf; --fire2: #e0f2fe; --bg: #134e4a; --ink: #ccfbf1; } /* 🪶 Gia Cát Lượng (caro): ngọc lam quạt lông → trắng mây */
.title-top1.t1-gymfit { --fire: #f472b6; --fire2: #fb923c; --bg: #831843; --ink: #fbcfe8; } /* danh hiệu streak Gym (src/gym/card.js) */
/* Lá vàng 🍂 Kim Diệp Hữu Duyên: nền vàng kim ánh sáng ấm + lá rơi liên tục theo gió (trôi chéo sang phải, fade in / out) */
.title-top1.t1-leaf { --fire: #f5b60a; --fire2: #fff1a8; --bg: #6b4306; --ink: #fff3c4; border-color: #ffe08a; padding-inline: .95em;
  background: radial-gradient(ellipse 70% 150% at 50% 130%, rgba(255, 226, 120, .6), transparent 72%), linear-gradient(105deg, #6e4707 0%, #b98310 38%, #e3b23c 52%, #b98310 66%, #6e4707 100%); box-shadow: 0 0 .7em rgba(245, 182, 10, .6), 0 0 1.6em rgba(255, 214, 90, .35), inset 0 0 .9em rgba(255, 241, 168, .35); }
.title-top1 .lf { position: absolute; top: -.7em; left: var(--x); width: var(--z); height: var(--z); margin-left: calc(var(--z) / -2); pointer-events: none; z-index: 1; opacity: 0; animation: t1-lf var(--t) cubic-bezier(.4, .1, .6, .9) infinite var(--d); }
.title-top1 .lf::before { content: ""; position: absolute; inset: 0; border-radius: 0 100% 0 100%; background: linear-gradient(45deg, transparent 45%, rgba(122, 72, 0, .55) 47% 53%, transparent 55%), linear-gradient(135deg, var(--l1, #fff8c8) 0%, var(--l2, #ffd43b) 45%, var(--l3, #d88f06) 100%); box-shadow: 0 0 .5em var(--lg, rgba(255, 205, 70, .85)), 0 0 0 .5px rgba(110, 60, 0, .6); transform: rotate(-30deg); animation: t1-sway calc(var(--t) / 2.6) ease-in-out infinite alternate var(--d); }
/* lá xen kẽ màu hổ phách cho nổi trên nền vàng */
.title-top1 .lf:nth-of-type(even) { --l1: #ffd9a0; --l2: #ff9d2e; --l3: #c2410c; --lg: rgba(255, 150, 40, .8); } .title-top1 .lf:nth-of-type(3n) { --l1: #fffbe0; --l2: #fff08a; --l3: #f0b400; }
@keyframes t1-lf { 0% { transform: translate(0, 0); opacity: 0; } 16% { opacity: 1; } 78% { opacity: .95; } 100% { transform: translate(var(--dx), var(--dy)); opacity: 0; } }
@keyframes t1-sway { from { transform: rotate(-30deg) scaleX(1); } to { transform: rotate(45deg) scaleX(.68); } }
.title-top1.static .lf { animation: none !important; opacity: 0; } .title-top1.static .lf:nth-of-type(-n+2) { opacity: .9; transform: translateY(.5em); } /* tĩnh: 2 lá nằm yên bên mép */
/* Thẻ tên: khối riêng trong dòng, ngay trên thẻ tên (dưới huy hiệu Chiến thần dọn phân, huy hiệu đó nằm tuyệt đối phía trên); mọi danh hiệu xếp chồng dọc (không gộp +n); .dense (≥ 5) giãn hẹp lại */
.tagtop + .nametag { width: max-content; margin-inline: auto; } /* khung thẻ tên là block: không để thẻ tên giãn theo huy hiệu rộng */
.tagtop.dense { gap: 1px; margin-bottom: 2px; } .tagtop { display: flex; flex-direction: column; align-items: center; gap: 3px; width: max-content; margin: 0 auto 3px; padding: 0 4px; }
/* cụm nhãn gọn: dòng sát nhau, tối đa 2 danh hiệu + chip "+N" (main.js capTitles) */
.tagtop, .tagtop.dense, .taggym { gap: 1px; margin-bottom: 1px; }
.t3-more { font: 800 9px/1 Inter, system-ui, sans-serif; color: #c7cdda; background: rgba(15, 23, 42, .88); border: 1px solid rgba(255, 255, 255, .2); padding: 2px 6px; border-radius: 999px; cursor: help; }
/* Cửa sổ 🏆 Xếp hạng (bảng tuần, Bảng Game cũ): CSS ở src/css/xephang.css.js (chunk src/xephang.js) */
`;
