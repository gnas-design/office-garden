// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// CSS bố cục điện thoại / máy tính bảng của TRANG Splendor riêng (7.16.
// Chỉ splendorPage.js nạp (chunk lười của route #splendor) nên không phình styles.css. Mọi quy tắc gắn lớp bố cục trên <html> do
// splendorPage.js đặt theo cỡ cửa sổ: spl-tl (900–1279), spl-tp (600–899 dọc), spl-pp (điện thoại dọc), spl-pl (điện thoại ngang,
// cao < 600), spl-b = pp/tp/pl (khối người chơi gọn), spl-m = pp/pl (thẻ gọn). ≥ 1280: không lớp nào, bố cục prod giữ nguyên.
const R = 'html.spl-page-on';
const A = `${R}:is(.spl-tl, .spl-b)`; // mọi bậc < 1280
const B = `${R}.spl-b body .spl.spl-play`; // bàn đang chơi / vừa hết ván ở bố cục gọn
const P = `${R}.spl-b:not(.spl-pl) body .spl.spl-play`; // bố cục gọn dọc (điện thoại dọc, bảng dọc): thanh hành động ở đáy
export default `
${P} { --acth: 80px; }
${A}, ${A} body { overscroll-behavior: none; }
${A} body .spl { inset: 0; left: 0; right: 0; top: 0; bottom: auto; height: var(--apph, 100dvh); border-radius: 0; border: 0; box-sizing: border-box;
  padding: max(8px, env(safe-area-inset-top)) max(8px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left));
  touch-action: manipulation; -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; }
${A} body .spl:not(.spl-play) { overflow-y: auto; }
${A} .spl-head { padding-right: 52px; }
${A} .spl-page-away { inset: 0; border-radius: 0; }
/* Chat bàn: nút 💬 góc phải trên (chấm vàng khi có tin mới), mở thành ngăn kéo phải; bám visualViewport để bàn phím ảo không che ô gõ */
${A} .spl-page-chat { top: calc(var(--vvt, 0px) + max(8px, env(safe-area-inset-top))); right: max(8px, env(safe-area-inset-right)); left: auto; bottom: auto;
  width: min(360px, 88vw); height: calc(var(--vvh, 100dvh) - max(8px, env(safe-area-inset-top)) - max(8px, env(safe-area-inset-bottom))); z-index: 70;
  box-shadow: -18px 0 50px rgba(0, 0, 0, 0.55); background: #0f1628; }
${A} .spl-page-chat.collapsed { width: 44px; height: 44px; border-radius: 12px; box-shadow: none; overflow: visible; }
${A} .spl-page-chat.collapsed > :not(.spc-head) { display: none; }
${A} .spl-page-chat.collapsed .spc-head { padding: 0; height: 44px; justify-content: center; border: 0; }
${A} .spc-toggle { cursor: pointer; position: relative; min-height: 40px; }
${A} .spl-page-chat.collapsed .spc-toggle span { font-size: 0; }
${A} .spl-page-chat.collapsed .spc-toggle span::before { content: '💬'; font-size: 19px; }
${A} .spl-page-chat.collapsed .spc-dot { position: absolute; top: 2px; right: -4px; box-shadow: 0 0 0 2px #0f1628; }
${A} .spc-input { font-size: 16px; } /* < 16 px thì Safari iOS tự phóng trang khi gõ */
${A} .spc-send { min-width: 44px; min-height: 44px; }

/* Máy tính bảng ngang / laptop nhỏ (spl-tl): bố cục rộng như cũ, chỉ nút đủ to cho ngón tay và bảng kết quả nổi */
${R}.spl-tl .spl :is(.spl-head, .spl-actcol) :is(button.ghost, button.primary) { min-height: 44px; }
${R}.spl-tl .spl :is(.disc-coin, .disc-undo) { min-width: 44px; min-height: 44px; }
${R}.spl-tl .spl .spl-disc-coins { gap: 4px; } ${R}.spl-tl .spl .spl-disc-btns { flex-wrap: wrap; gap: 4px; } ${R}.spl-tl .spl .spl-disc-btns > button { flex: 1 1 40%; padding: 0 6px; margin: 0; } ${R}.spl-tl .spl .spl-disc-msg { font-size: 12px; }
${R}.spl-tl .spl .spl-actcol:has(.spl-action.over) { position: fixed; z-index: 60; left: 50%; transform: translateX(-50%); bottom: 16px; width: min(520px, 92vw); max-height: 80dvh; padding: 10px; border-radius: 16px; background: #121a2e; border: 1px solid rgba(250, 204, 21, 0.35); box-shadow: 0 -16px 50px rgba(0, 0, 0, 0.6); }

/* ===== Bố cục gọn (spl-b) khi đang chơi: mọi phần tử của bàn thành ô của MỘT lưới trên .spl ===== */
${B} { display: grid; gap: 5px; overflow: hidden; --pad: 5px;
  padding: max(5px, env(safe-area-inset-top)) max(5px, env(safe-area-inset-right)) max(5px, env(safe-area-inset-bottom)) max(5px, env(safe-area-inset-left));
  grid-template-columns: minmax(0, 1fr); grid-template-rows: 44px auto minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr) auto auto auto;
  grid-template-areas: "head" "nob" "t3" "t2" "t1" "pl" "bank" "act"; }
${B} :is(.spl-body, .spl-left, .spl-board, .spl-side) { display: contents; }
${B} .spl-log { display: none; }
${B} .spl-player > * { zoom: 1; }
/* Đầu: ⋯ (menu: âm thanh, toàn màn, về văn phòng, rời bàn) + dòng trạng thái; mở menu thì đầu thành bảng nổi (ô lưới giữ chiều cao) */
${B} .spl-head { grid-area: head; min-width: 0; flex-wrap: nowrap; gap: 6px; align-items: center; }
${B} .spl-head > :is(h2, .spl-audio, [data-act]:not(.spl-more)) { display: none; }
${B} .spl-head .spl-status { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 12.5px; }
${B} .spl-head .spl-more { width: 44px; min-height: 44px; padding: 0; font-size: 18px; flex: none; }
${B} .spl-head.open { position: fixed; z-index: 65; top: max(8px, env(safe-area-inset-top)); left: max(8px, env(safe-area-inset-left)); right: 60px; flex-wrap: wrap; padding: 10px;
  border-radius: 14px; background: #0f1628; border: 1px solid rgba(250, 204, 21, 0.3); box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6); }
${B} .spl-head.open > :is(.spl-audio, [data-act]) { display: flex; }
${B} .spl-head.open > [data-act]:not(.spl-more) { flex: 1 1 40%; min-height: 44px; justify-content: center; align-items: center; }
${B} .spl-head.open .spl-audio { flex: 1 1 100%; flex-wrap: wrap; gap: 6px; }
${B} .spl-head.open .spl-audio :is(button, input) { min-height: 44px; } ${B} .spl-head.open .spl-aud { display: flex; align-items: center; gap: 6px; flex: 1 1 100%; } ${B} .spl-head.open .spl-aud input { flex: 1; }
${B} .spl-head.open .spl-status { white-space: normal; }
/* Quý tộc: một hàng mỏng ngoài nỉ */
${B} > .spl-body .nobles, ${B} .nobles { grid-area: nob; display: flex; justify-content: center; min-width: 0; }
${B} .nobles-in { display: flex; flex-wrap: nowrap; gap: 4px; justify-content: center; min-width: 0; }
${B} .noble { --nf: 30px; min-width: 0; flex: 0 1 auto; padding: 3px 6px; gap: 2px 4px; display: grid; grid-template-columns: var(--nf) auto; align-items: center; justify-items: center; border-radius: 9px; }
${B} .noble::after { display: none; }
${B} .noble-face { width: var(--nf); height: var(--nf); grid-area: 1 / 1; }
${B} .noble-crown { display: none; }
${B} .noble > b { grid-area: 1 / 2; width: 17px; height: 17px; font-size: 10.5px; border-width: 1px; }
${B} .noble-req { grid-area: 2 / 1 / 3 / 3; padding: 1px 2px; gap: 1px; }
${B} .noble-req .gem { min-width: 18px; height: 18px; font-size: 11px; }
/* 3 hàng bài trên nỉ; mỗi hàng là container để thẻ co theo cả bề ngang lẫn chiều cao (liên tục, không nhảy bậc) */
${B} .tier { min-height: 0; min-width: 0; display: flex; align-items: center; justify-content: center; gap: var(--cg); container-type: size;
  --cg: 6px; --dw: 34px; --ar: 1.37; --cmax: 132px; padding: 3px 6px; background: radial-gradient(ellipse at 50% 30%, #1f5f3b, #113d26 75%), #0d2e1c; }
${B} .spl-board > .tier:nth-child(2) { grid-area: t3; border-radius: 12px 12px 0 0; }
${B} .spl-board > .tier:nth-child(3) { grid-area: t2; }
/* 3 hàng bài liền một tấm nỉ: lưới không có khe dọc, khe giữa các phần khác bằng margin */
${B} { row-gap: 0; } ${B} .spl-head, ${B} .nobles { margin-bottom: 5px; } ${B} :is(.spl-players, .bankrow, .spl-actcol) { margin-top: 5px; }
${B} .spl-board > .tier:nth-child(4) { grid-area: t1; border-radius: 0 0 12px 12px; }
${B} .tier > .card, ${B} .tier > .deck {
  --cw: min(calc((100cqw - var(--dw) - 4 * var(--cg)) / 4), calc(100cqh / var(--ar)), var(--cmax));
  flex: 0 0 auto; width: var(--cw); height: calc(var(--cw) * var(--ar)); aspect-ratio: auto; min-width: 0; }
${B} .tier > .deck { width: var(--dw); flex-basis: var(--dw); border-radius: 8px; padding: 0; gap: 2px; border-width: 2px; }
${B} .tier > .deck i { font-size: 14px; } ${B} .tier > .deck span { font-size: 10px; }
${B} .card.sel:hover, ${B} .deck.sel:hover { transform: none; }
${B} .card.on { transform: translateY(-3px); }
/* Thẻ gọn ở điện thoại (spl-m): không tranh, rộng:cao 1:1,15, bo 7 px; dải bonus trên (điểm + viên đá), giá chip tối đa 2 hàng */
${R}.spl-m body .spl.spl-play .tier { --ar: 1.15; --cg: 4px; --dw: 28px; --cmax: 104px; padding-left: 4px; padding-right: 4px; }
${B} .card.mob { border-radius: 7px; border-width: 2px; background: #f1f5f9; box-shadow: 0 3px 8px rgba(0, 0, 0, 0.45); container-type: inline-size; }
${B} .card.mob .mt { display: flex; align-items: center; justify-content: space-between; height: 30%; min-height: 18px; padding: 0 4px 0 5px;
  background: linear-gradient(180deg, color-mix(in srgb, var(--g) 88%, #fff), color-mix(in srgb, var(--g) 70%, #fff)); }
${B} .card.mob.c-w .mt { background: linear-gradient(180deg, #dce8f8, #a8c0de); } ${B} .card.mob.c-k .mt { background: linear-gradient(180deg, #2c3243, #14171f); }
${B} .card.mob .mt .pts { font-size: clamp(13px, 24cqw, 20px); font-weight: 900; color: #fff; line-height: 1;
  text-shadow: -1.2px -1.2px 0 #0b1020, 1.2px -1.2px 0 #0b1020, -1.2px 1.2px 0 #0b1020, 1.2px 1.2px 0 #0b1020; }
${B} .card.mob .mt .gem { min-width: 0; width: clamp(13px, 22cqw, 18px); height: clamp(13px, 22cqw, 18px); padding: 0; margin: 0; }
${B} .card.mob .mp { flex: 1; display: flex; flex-wrap: wrap; align-content: center; justify-content: center; gap: 2px 1px; padding: 2px; }
${B} .card.mob .mp .gem { min-width: clamp(12px, 23cqw, 19px); height: clamp(12px, 23cqw, 19px); font-size: clamp(10px, 15cqw, 12.5px); margin: 0; padding: 0; font-weight: 900; }
${B} .card.mob .mp .gem.b { --edge: #0b2f63; } ${B} .card.mob .mp .gem.g { --edge: #065f46; } ${B} .card.mob .mp .gem.r { --edge: #7f1d1d; }
${B} .card.mob .mp .gem::before { inset: -1.1px; }
${B} .card.mob .mk { position: absolute; right: 3px; bottom: 1px; font-style: normal; font-size: 8px; font-weight: 800; color: #94a3b8; }
${B} .card.mob.can { border-color: #1d4ed8; }
/* Người chơi: mỗi người một block, lưới 2×2, block của mình luôn cuối (góc phải dưới, sát ngón cái) */
${B} .spl-players { grid-area: pl; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px; min-width: 0; }
${B} .spl-player.spl-pb { order: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; padding: 5px 6px 6px; border-radius: 11px; min-width: 0; font-size: 12px; animation: none; }
${B} .spl-player.spl-pb.me { order: 9; background: rgba(37, 99, 235, 0.2); border-color: rgba(96, 165, 250, 0.45); }
${B} .spl-player.spl-pb.turn { border-color: #4ade80; box-shadow: 0 0 0 1px #4ade80, 0 0 12px rgba(74, 222, 128, 0.3); }
${B} .pb-h { display: flex; align-items: center; gap: 4px; min-width: 0; }
${B} .pb-h .spl-av { width: 20px; height: 20px; font-size: 8.5px; flex: none; }
${B} .pb-n { flex: 1; min-width: 0; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #f1f5f9; }
${B} .pb-nb { font-style: normal; font-size: 10.5px; font-weight: 800; color: #fde68a; flex: none; }
${B} .pb-h .pts { font-size: 18px; font-weight: 900; color: #facc15; line-height: 1; flex: none; margin: 0; }
${B} .pb-h .spl-res { display: flex; flex-direction: row; align-items: center; gap: 2px; margin: 0; flex: none; grid-area: auto; }
${B} .pb-h .spl-res-cards { min-width: 0; gap: 2px; }
${B} .pb-h .spl-res .card.small { zoom: 0.13; } ${B} .spl-pb.me .pb-h .spl-res .card.small { zoom: 0.21; } ${B} .pb-slot { width: 13px; height: 18px; border-radius: 2px; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.18); }
${B} .spl-pb.me .pb-slot { width: 21px; height: 29px; border-radius: 3px; }
${B} .pb-g { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 1px; margin: 0; }
${B} .pb-c { display: flex; flex-direction: column-reverse; align-items: center; justify-content: flex-end; gap: 2px; }
${B} .pb-c .gem { min-width: 16px; width: 16px; height: 16px; font-size: 10px; margin: 0; padding: 0; }
${B} .pb-c .gem.bonus { --shape: inset(0 round 4px); --edge: var(--g); width: 17px; min-width: 17px; height: 17px; border-radius: 0; background: none; color: #f8fafc; font-size: 10.5px; --ny: 0; }
${B} .pb-c .gem.bonus > .gsh { background: color-mix(in srgb, var(--g) 30%, #0b1020); }
${B} .pb-c .gem.bonus .gn { text-shadow: none; }
${B} .pb-c .z { font-style: normal; color: #334155; height: 16px; line-height: 16px; font-size: 12px; }
/* Kho đá + đồng hồ lượt NGAY cạnh ("cho xuống gần chỗ lựa tài nguyên"): dải sát thanh hành động */
${B} .bankrow { grid-area: bank; display: flex; align-items: center; gap: 2px; padding: 3px 6px; margin: 0; border-radius: 12px; background: rgba(37, 99, 235, 0.14);
  border: 1px solid rgba(96, 165, 250, 0.3); flex-wrap: nowrap; min-width: 0; }
${B} .bankrow .bank { flex: 1 1 0; min-width: 0; min-height: 44px; display: grid; place-items: center; padding: 0; border-radius: 10px; }
${B} .bankrow .bank .gem { --ts: clamp(32px, 9.2vw, 44px); min-width: var(--ts); width: var(--ts); height: var(--ts); font-size: calc(var(--ts) * 0.4); }
${B} .bankrow .bank-label { display: none; }
${B} .spl-clock { flex: none; display: flex; align-items: center; gap: 4px; margin-right: 4px; }
${B} .spl-clock .spl-timer, ${B} .spl-clock .spl-timer.mine { width: 44px; height: 44px; margin: 0; }
${B} .spl-clock .spl-timer .spl-timer-n { font-size: 17px; }
${B} .spl-tlbl { display: grid; font-size: 10.5px; line-height: 1.2; color: #cbd5e1; max-width: 64px; min-width: 0; }
${B} .spl-tlbl b { font-weight: 800; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } ${B} .spl-tlbl i { font-style: normal; color: #94a3b8; }
${B} .spl-clock.mine .spl-tlbl { color: #4ade80; }
/* Thanh hành động / khay: luôn ở đáy, nút ≥ 44 px */
${B} .spl-actcol { grid-area: act; position: static; background: none; box-shadow: none; display: grid; gap: 4px; max-height: 46dvh; overflow-y: auto; min-width: 0; }
${B} .spl-action { min-height: 52px; padding: 6px 8px; gap: 6px; font-size: 12.5px; line-height: 1.3; }
${B} .spl-action > button { min-height: 44px; padding: 0 14px; font-size: 14px; flex: 1 1 auto; }
${B} .spl-action > button.primary { flex-grow: 2; }
${B} .spl-pay { display: inline-flex; align-items: center; gap: 2px; color: #4ade80; font-weight: 800; }
${B} .spl-pay .gem { min-width: 18px; height: 18px; font-size: 10.5px; margin: 0; }
${B} .spl-disc-coins { display: flex; flex-wrap: wrap; gap: 6px; }
${B} .spl-disc-coins .disc-coin { min-width: 48px; min-height: 48px; }
${B} .spl-disc-coins .disc-undo { min-width: 44px; min-height: 44px; position: relative; } ${B} .spl-disc-coins .disc-undo::after { content: ''; position: absolute; inset: -8px; } /* vùng chạm ≥ 44 px dù nút nhỏ */
${B} .spl-disc-btns { display: flex; gap: 6px; width: 100%; } ${B} .spl-disc-btns > button { flex: 1; min-height: 44px; }
/* Dọc (pp / tp): thanh hành động CAO CỐ ĐỊNH (người chơi 22/11 "bấm bị giật, bấm trật"): trước đây chọn đá / thẻ làm thanh từ 1 dòng
   thành 2 dòng (53 → 108 px ở 390×664), 3 hàng bài co lại và kho đá / khối người chơi nhảy lên ~50 px ngay giữa hai lần chạm. Giờ luôn
   2 tầng: dòng chữ (một dòng, cắt …) + hàng nút; khay trả đá thừa / bảng kết quả / hỏi vào bàn vẫn tự cao. Báo lỗi ngắn nổi giữa màn. */
${P} .spl-actcol { min-height: var(--acth); align-content: end; }
${P} .spl-action:not(.over):not(.spl-disc) { box-sizing: border-box; height: var(--acth); min-height: 0; flex-wrap: wrap; align-content: center; justify-content: center; row-gap: 4px; overflow: hidden; }
${P} .spl-action:not(.over):not(.spl-disc):has(> button)::after { content: ''; order: 1; flex: 0 0 100%; height: 0; }
${P} .spl-action:not(.over):not(.spl-disc) > button { order: 2; }
${P} .spl-action:not(.over):not(.spl-disc):has(> button) > :not(button) { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 20px; }
${P} .spl-acttxt { flex: 0 1 auto; }
${P} .spl-actcol > .spl-toast { position: fixed; z-index: 66; left: 50%; top: 40%; transform: translate(-50%, -50%); max-width: 86vw; padding: 8px 14px; border-radius: 10px;
  background: #2a1214; border: 1px solid rgba(248, 113, 113, 0.5); box-shadow: 0 10px 30px rgba(0, 0, 0, 0.55); font-size: 13px; text-align: center; pointer-events: none; }
/* Hết ván: bảng kết quả nổi giữa đáy, bàn vẫn thấy phía sau */
${R}:is(.spl-tl, .spl-b) body:has(.spl-action.over) :is(.gem.fly, .spl-flycard) { display: none; } /* hết ván: đá / thẻ bay không đè bảng kết quả */
${B} .spl-actcol:has(.spl-action.over) { position: fixed; z-index: 60; left: max(8px, env(safe-area-inset-left)); right: max(8px, env(safe-area-inset-right)); bottom: max(8px, env(safe-area-inset-bottom));
  max-height: calc(var(--apph, 100dvh) - 16px - env(safe-area-inset-top) - env(safe-area-inset-bottom)); box-sizing: border-box; padding: 10px; border-radius: 16px; background: #121a2e; border: 1px solid rgba(250, 204, 21, 0.35); box-shadow: 0 -16px 50px rgba(0, 0, 0, 0.6); }
${B} .spl-action.over .spl-ask > button { min-height: 44px; }
/* Chạm giữ: thẻ to giữa màn */
html.spl-page-on .spl-preview.big { left: 50%; top: 45%; transform: translate(-50%, -50%) scale(1.5); z-index: 80; }
/* Chạm lá giữ của mình = ghim bản to (pin): không bắt chạm (chạm xuyên xuống lá / bàn bên dưới: chạm lại lá để đóng, chạm đúp lá vẫn mua dù
   bản to che lá ở màn thấp); nằm dưới ngăn chat (70) và menu ⋯ (65) để mở chat khi đang ghim không bị che */
html.spl-page-on .spl-preview.big.pin { z-index: 55; }
${R}.spl-pl .spl-preview.big { top: 50%; transform: translate(-50%, -50%) scale(1.1); } /* ngang thấp: bản to vừa chiều cao màn */
${B} .pb-h .spl-res .card.back > .bk { font-size: 84px; } ${B} .pb-h .spl-res .card.back[data-tier] { border-width: 8px; }

/* ===== Bảng dọc (spl-tp): như điện thoại nhưng to hơn, thẻ có tranh ===== */
${R}.spl-tp body .spl.spl-play { gap: 8px; }
${R}.spl-tp body .spl.spl-play .tier { --cg: 8px; --dw: 44px; --cmax: 132px; }
${R}.spl-tp body .spl.spl-play .noble { --nf: 40px; } ${R}.spl-tp body .spl.spl-play .noble-req .gem { min-width: 22px; height: 22px; font-size: 13px; }
${R}.spl-tp body .spl.spl-play .spl-player.spl-pb { padding: 8px 10px; gap: 6px; }
${R}.spl-tp body .spl.spl-play .pb-n { font-size: 14px; } ${R}.spl-tp body .spl.spl-play .pb-h .pts { font-size: 22px; } ${R}.spl-tp body .spl.spl-play .pb-h .spl-av { width: 26px; height: 26px; font-size: 10px; }
${R}.spl-tp body .spl.spl-play .pb-c .gem { width: 23px; min-width: 23px; height: 23px; font-size: 13px; }
${R}.spl-tp body .spl.spl-play .pb-c .gem.bonus { width: 25px; min-width: 25px; height: 25px; font-size: 14px; }
${R}.spl-tp body .spl.spl-play .bankrow .bank .gem { --ts: 52px; }
${R}.spl-tp body .spl.spl-play .spl-clock .spl-timer { width: 54px; height: 54px; } ${R}.spl-tp body .spl.spl-play .spl-tlbl { font-size: 12px; max-width: 80px; }

/* Đang phải trả đá thừa: kho đá không dùng tới, nhường chỗ cho khay trả */
${B}:has(.spl-disc) .bankrow .bank { display: none; }
${B}:has(.spl-disc) .bankrow { justify-content: center; }
${B}:has(.spl-disc) .spl-clock { flex-direction: row !important; width: auto !important; }
${B}:has(.spl-disc) .spl-tlbl i { display: block !important; }
${B} .spl-disc-coins .disc.on { flex-grow: 1.8; }
${B} .spl-disc-coins .disc-coin { background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 10px; display: grid; place-items: center; }
/* ===== Điện thoại dọc (spl-pp): quý tộc mini (chân dung trên, yêu cầu một hàng dưới) để 5 lá vừa ===== */
${R}.spl-pp body .spl.spl-play .noble { --nf: 18px; grid-template-columns: auto; padding: 2px 3px 3px; gap: 1px; border-radius: 8px; }
${R}.spl-pp body .spl.spl-play .noble > b { display: none; }
${R}.spl-pp body .spl.spl-play .spl-clock { flex-direction: column; gap: 1px; width: 52px; margin-right: 2px; }
${R}.spl-pp body .spl.spl-play .spl-clock .spl-timer { width: 38px; height: 38px; } ${R}.spl-pp body .spl.spl-play .spl-clock .spl-timer .spl-timer-n { font-size: 15px; }
${R}.spl-pp body .spl.spl-play .spl-tlbl { max-width: 52px; font-size: 9.5px; text-align: center; } ${R}.spl-pp body .spl.spl-play .spl-tlbl i { display: none; }
${R}.spl-pp body .spl.spl-play .bankrow .bank[data-gem="gold"] { flex: 0 0 30px; } ${R}.spl-pp body .spl.spl-play .bankrow .bank[data-gem="gold"] .gem { --ts: 28px; }
${R}.spl-pp body .spl.spl-play .spl-disc-msg { font-size: 12px; }
${R}.spl-pp body .spl.spl-play .spl-disc-coins { flex-wrap: nowrap; gap: 3px; width: 100%; }
${R}.spl-pp body .spl.spl-play .spl-disc-coins .disc { flex: 1 1 0; display: flex; min-width: 0; }
${R}.spl-pp body .spl.spl-play .spl-disc-coins .disc-coin { min-width: 0; flex: 1; width: 100%; }
${R}.spl-pp body .spl.spl-play .spl-disc-coins .disc-undo { min-width: 30px; }
${R}.spl-pp body .spl.spl-play .noble-req { grid-area: 2 / 1; } ${R}.spl-pp body .spl.spl-play .noble-req .gem { min-width: 13px; height: 13px; font-size: 8.5px; }

/* ===== Điện thoại ngang (spl-pl): trái = đầu + 4 block xếp dọc, giữa = quý tộc + 3 hàng bài, phải = đồng hồ + kho đá + nút ===== */
${R}.spl-pl body .spl.spl-play { grid-template-columns: clamp(186px, 25vw, 236px) minmax(0, 1fr) clamp(136px, 18vw, 160px);
  grid-template-rows: auto minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr); grid-template-areas: "head nob bank" "pl t3 bank" "pl t2 act" "pl t1 act"; }
${R}.spl-pl body .spl.spl-play .spl-head { padding-right: 48px; }
/* ngang: nút 💬 về cuối dòng đầu của cột trái (góc phải trên là đồng hồ + kho đá) */
${R}.spl-pl .spl-page-chat.collapsed { right: auto; left: calc(max(5px, env(safe-area-inset-left)) + clamp(186px, 25vw, 236px) - 44px); top: max(5px, env(safe-area-inset-top)); }
${R}.spl-pl body .spl.spl-play .noble { --nf: 20px; grid-template-columns: var(--nf) auto; padding: 2px 4px; } ${R}.spl-pl body .spl.spl-play .noble > b { display: none; }
${R}.spl-pl body .spl.spl-play .noble-req { grid-area: 1 / 2; } ${R}.spl-pl body .spl.spl-play .noble-req .gem { min-width: 14px; height: 14px; font-size: 9px; }
${R}.spl-pl body .spl.spl-play .spl-players { grid-template-columns: minmax(0, 1fr); align-content: start; gap: 4px; overflow: hidden; }
${R}.spl-pl body .spl.spl-play .spl-player.spl-pb { padding: 3px 6px 4px; gap: 2px; }
${R}.spl-pl body .spl.spl-play .pb-c { flex-direction: row-reverse; gap: 1px; justify-content: center; }
${R}.spl-pl body .spl.spl-play .pb-c .gem { width: 15px; min-width: 15px; height: 15px; font-size: 9.5px; } ${R}.spl-pl body .spl.spl-play .pb-c .gem.bonus { width: 15px; min-width: 15px; height: 15px; }
${R}.spl-pl body .spl.spl-play .pb-h .pts { font-size: 15px; } ${R}.spl-pl body .spl.spl-play .pb-h .spl-av { width: 17px; height: 17px; }
${R}.spl-pl body .spl.spl-play .bankrow { flex-wrap: wrap; align-content: center; justify-content: center; padding: 3px; gap: 0 2px; overflow: hidden; min-height: 0; }
${R}.spl-pl body .spl.spl-play .spl-clock { flex: 1 1 100%; flex-direction: row; justify-content: center; margin: 0; gap: 4px; }
${R}.spl-pl body .spl.spl-play .spl-clock .spl-timer, ${R}.spl-pl body .spl.spl-play .spl-clock .spl-timer.mine { width: 34px; height: 34px; } ${R}.spl-pl body .spl.spl-play .spl-clock .spl-timer .spl-timer-n { font-size: 14px; }
${R}.spl-pl body .spl.spl-play .spl-tlbl { font-size: 10px; line-height: 1.15; }
${R}.spl-pl body .spl.spl-play .bankrow .bank { flex: 0 0 calc(33.3% - 2px); min-height: 44px; }
${R}.spl-pl body .spl.spl-play .bankrow .bank .gem { --ts: 32px; }
${R}.spl-pl body .spl.spl-play .spl-action { flex-direction: column; flex-wrap: nowrap; align-items: center; text-align: center; font-size: 11.5px; padding: 5px; gap: 4px; }
${R}.spl-pl body .spl.spl-play .spl-action > button { align-self: stretch; }
${R}.spl-pl body .spl.spl-play .spl-actcol { max-height: none; }
${R}.spl-pl body .spl.spl-play .spl-acttxt { display: none; }
${R}.spl-pl body .spl.spl-play .spl-action > [data-act="clear"] { flex: 0 0 44px; font-size: 0; } ${R}.spl-pl body .spl.spl-play .spl-action > [data-act="clear"]::before { content: '✕'; font-size: 16px; }
${R}.spl-pl body .spl.spl-play .spl-action > [data-act="reserve"] { font-size: 12.5px; }
${R}.spl-pl body .spl.spl-play .spl-disc-coins { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; width: 100%; } ${R}.spl-pl body .spl.spl-play .spl-disc-coins .disc { display: flex; position: relative; min-width: 0; } ${R}.spl-pl body .spl.spl-play .spl-disc-coins .disc-undo { position: absolute; right: -3px; bottom: -3px; min-width: 24px !important; min-height: 24px; padding: 0; font-size: 11px; z-index: 1; } ${R}.spl-pl body .spl.spl-play .spl-disc-coins .disc-undo::after { inset: -10px; } ${R}.spl-pl body .spl.spl-play .spl-disc-coins .disc-coin { min-width: 0; flex: 1; min-height: 44px; } 
${R}.spl-pl body .spl.spl-play .spl-disc-msg { display: none; } ${R}.spl-pl body .spl.spl-play .spl-disc-btns { flex-direction: column; }
${R}.spl-pl body .spl.spl-play .spl-action > button { flex: none; padding: 0 6px; }
${R}.spl-pl body .spl.spl-play:has(.spl-disc) .bankrow { grid-row: 1; } ${R}.spl-pl body .spl.spl-play:has(.spl-disc) .spl-actcol { grid-row: 2 / -1; }
${R}.spl-pl body .spl.spl-play .spl-disc-btns { flex-direction: row; flex-wrap: wrap; } ${R}.spl-pl body .spl.spl-play .spl-disc-btns > button { flex: 1 1 40%; padding: 0 4px; font-size: 12px; }
@media (max-height: 300px) {
  ${R}.spl-pl body .spl.spl-play .spl-action { flex-direction: row; flex-wrap: wrap; justify-content: center; }
  ${R}.spl-pl body .spl.spl-play .spl-action > button { flex: 1 1 40%; order: 2; } ${R}.spl-pl body .spl.spl-play .spl-action > button.primary { flex-basis: calc(100% - 50px); order: 0; } ${R}.spl-pl body .spl.spl-play .spl-action > [data-act="clear"] { order: 1; }
  ${R}.spl-pl body .spl.spl-play .spl-disc-coins { grid-template-columns: repeat(3, 1fr); } ${R}.spl-pl body .spl.spl-play .spl-pay { display: none; }
  ${R}.spl-pl body .spl.spl-play .bankrow .bank { min-height: 36px; } ${R}.spl-pl body .spl.spl-play .bankrow .bank .gem { --ts: 28px; }
  ${R}.spl-pl body .spl.spl-play .spl-clock .spl-timer, ${R}.spl-pl body .spl.spl-play .spl-clock .spl-timer.mine { width: 30px; height: 30px; } ${R}.spl-pl body .spl.spl-play .spl-tlbl i { display: none; }
  ${R}.spl-pl body .spl.spl-play .spl-tlbl br { display: none; }
}
`;
