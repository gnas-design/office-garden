// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// CSS riêng của fight (tách khỏi styles.css 29/10: chèn một lần khi module nạp (injectCss), trước khi dựng DOM.
// Sửa kiểu của fight ở đây, không thêm vào styles.css (build cảnh báo CSS tải ngay > 45 KB).
export default `
.fight-hud { position: fixed; top: 80px; left: 50%; transform: translateX(-50%); width: min(900px, calc(100vw - 32px)); z-index: 31; pointer-events: none; display: grid; grid-template-columns: 1fr 64px 1fr; align-items: start; gap: 10px; font-weight: 800; }
.fh-side { display: flex; flex-direction: column; gap: 4px; }
.fh-side.r { align-items: flex-end; }
.fh-name { font-size: 13px; text-shadow: 0 1px 2px #000; }
.fh-hp { position: relative; width: 100%; height: 18px; border-radius: 4px; background: rgba(0, 0, 0, 0.6); border: 2px solid #fde68a; overflow: hidden; }
.fh-hp > i, .fh-hp > b { position: absolute; top: 0; bottom: 0; left: 0; }
.fh-side.r .fh-hp > i, .fh-side.r .fh-hp > b { left: auto; right: 0; }
.fh-hp > i { background: #dc2626; transition: width 0.6s ease 0.25s; }
.fh-hp > b { background: linear-gradient(#fef08a, #facc15 60%, #eab308); }
.fh-meter { width: 100%; height: 10px; border-radius: 3px; background: rgba(0, 0, 0, 0.6); border: 1px solid #60a5fa; overflow: hidden; position: relative; box-sizing: border-box; }
.fh-meter::after { content: ''; position: absolute; inset: 0; z-index: 1; pointer-events: none; background: linear-gradient(90deg, transparent calc(33.333% - 1px), rgba(15, 23, 42, 0.95) calc(33.333% - 1px) calc(33.333% + 1px), transparent calc(33.333% + 1px) calc(66.667% - 1px), rgba(15, 23, 42, 0.95) calc(66.667% - 1px) calc(66.667% + 1px), transparent calc(66.667% + 1px)); }
.fh-side.r .fh-meter > b { left: auto; right: 0; }
.fh-meter > b { position: absolute; top: 0; bottom: 0; left: 0; background: linear-gradient(90deg, #38bdf8, #a78bfa); }
.fh-side.full .fh-meter { box-shadow: 0 0 10px #a78bfa; border-color: #c4b5fd; }
.fh-side.full .fh-meter > b { animation: pulse 0.6s ease-in-out infinite alternate; }
.fh-meter.flash { animation: shake-x 0.3s; }
.fh-pips { display: flex; gap: 4px; }
.fh-pips span { width: 12px; height: 12px; border-radius: 50%; border: 2px solid #fde68a; background: transparent; }
.fh-pips span.on { background: #facc15; }
.fh-timer { text-align: center; font-size: 30px; line-height: 1; padding-top: 10px; color: #fff; text-shadow: 0 2px 4px #000; font-variant-numeric: tabular-nums; }
.fh-timer.low { color: #f87171; }
.fh-mid { display: flex; flex-direction: column; align-items: center; }
.fh-wc { text-align: center; font-size: 12px; color: #e2e8f0; text-shadow: 0 1px 2px #000; min-height: 14px; }
.fight-panel.spec .fight-pad { display: none; }
.fh-combo { position: absolute; top: 70px; font-size: 22px; color: #fb923c; text-shadow: 0 2px 4px #000; opacity: 0; transition: opacity 0.2s; font-style: italic; }
.fh-combo.l { left: 0; }
.fh-combo.r { right: 0; }
.fh-combo.on { opacity: 1; }
.fh-side.me .fh-hp { border-color: #22c55e; box-shadow: 0 0 8px rgba(34, 197, 94, .6); }
.fh-side.me .fh-name { color: #86efac; }
.fh-side.foe .fh-hp { border-color: #ef4444; box-shadow: 0 0 8px rgba(239, 68, 68, .5); }
.fh-side.foe .fh-name { color: #fca5a5; }
.fh-combo.me { color: #4ade80; }
.fh-combo.foe { color: #f87171; }
.fh-combo.pop { animation: fh-combo-pop .28s ease-out; }
.fight-msg { grid-column: 1 / -1; text-align: center; font-size: 64px; letter-spacing: 0.08em; color: #fde68a; text-shadow: 0 0 18px rgba(249, 115, 22, 0.8), 0 3px 0 #7c2d12; margin-top: 90px; line-height: 1; opacity: 0; transform: scale(0.6); }
.fight-msg.pop { animation: msgpop 0.35s cubic-bezier(0.2, 1.6, 0.4, 1) forwards; }
.fight-msg.ko { font-size: 110px; color: #fca5a5; text-shadow: 0 0 30px rgba(220, 38, 38, 0.9), 0 4px 0 #450a0a; }
.fight-msg.fight { color: #fff; }
.fight-msg.win { color: #86efac; text-shadow: 0 0 18px rgba(34, 197, 94, 0.8), 0 3px 0 #14532d; font-size: 48px; }
.fight-msg.lose { color: #cbd5e1; text-shadow: 0 0 18px rgba(0, 0, 0, 0.8), 0 3px 0 #0f172a; font-size: 48px; }
.fight-msg .fm-btns { display: flex; gap: 12px; justify-content: center; margin-top: 18px; letter-spacing: 0.02em; }
.fight-msg .fm-btns button { pointer-events: auto; font: inherit; font-size: 16px; font-weight: 800; padding: 10px 18px; border-radius: 12px; border: 2px solid #fde68a; background: rgba(11, 16, 32, 0.92); color: #fff; text-shadow: none; cursor: pointer; }
.fight-msg .fm-btns button:hover { background: #1f2937; }
.fight-msg .fm-btns button[data-act="again"] { border-color: #4ade80; background: #14532d; }
.fight-msg .fm-btns kbd { font: inherit; font-size: 11px; padding: 1px 6px; border-radius: 4px; background: rgba(255, 255, 255, 0.18); margin-left: 6px; }
.fight-dmg.lv { font-size: 18px; color: #fdba74; }
.fight-msg small { display: block; font-size: 14px; letter-spacing: 0.02em; margin-top: 12px; color: #e2e8f0; text-shadow: 0 1px 2px #000; }
.fh-stun { width: 45%; height: 5px; border-radius: 3px; background: rgba(0, 0, 0, 0.6); border: 1px solid #fb923c; overflow: hidden; position: relative; }
.fh-stun > b { position: absolute; top: 0; bottom: 0; left: 0; background: linear-gradient(90deg, #fbbf24, #f97316); }
.fh-side.r .fh-stun > b { left: auto; right: 0; }
.fh-side.dizzy .fh-stun { box-shadow: 0 0 8px #f97316; }
.fh-side.dizzy .fh-stun > b { animation: pulse 0.4s ease-in-out infinite alternate; }
.fh-gd { visibility: hidden; width: 45%; height: 4px; margin-top: 2px; border-radius: 2px; background: rgba(0, 0, 0, 0.6); overflow: hidden; position: relative; }
.fh-gd > b { position: absolute; top: 0; bottom: 0; left: 0; background: #3b82f6; }
.fh-side.r .fh-gd > b { left: auto; right: 0; }
.fh-side.gdshow .fh-gd { visibility: visible; }
.fh-side.gdlow .fh-gd { border: 1px solid #ef4444; }
.fh-side.gdlow .fh-gd > b { background: #ef4444; animation: pulse 0.3s ease-in-out infinite alternate; }
.fh-skill { font-size: 12px; font-weight: 700; color: #fde68a; }
.fight-stars { font-size: 22px; animation: starspin 0.8s linear infinite; text-shadow: 0 0 6px #fde68a; }
.fight-hint { font-size: 17px; font-weight: 900; letter-spacing: 0.04em; padding: 3px 10px; border-radius: 8px; color: #fff; white-space: nowrap; animation: fight-hint-blink 0.25s steps(2, jump-none) infinite alternate; pointer-events: none; }
.fight-you { font-size: 13px; font-weight: 900; letter-spacing: .06em; padding: 2px 9px; border-radius: 8px; color: #fff; white-space: nowrap; pointer-events: none; background: rgba(34, 197, 94, .92); border: 2px solid #bbf7d0; box-shadow: 0 0 12px 2px rgba(74, 222, 128, .8); animation: fight-you-bob .5s ease-in-out infinite alternate; }
.fight-hint.break { background: rgba(37, 99, 235, 0.9); box-shadow: 0 0 12px 2px #60a5fa; }
.fight-hint.counter { background: rgba(234, 88, 12, 0.92); box-shadow: 0 0 12px 2px #fb923c; }
.fight-dmg.chain { font-size: 24px; color: #fde68a; letter-spacing: 0.06em; text-shadow: 0 2px 0 #b45309, 0 0 14px rgba(251, 191, 36, 0.9); }
.fight-dmg.heal { font-size: 22px; color: #86efac; text-shadow: 0 2px 0 #14532d, 0 0 10px rgba(34, 197, 94, 0.8); }
.pad-btn.c-teal { --pc: #14b8a6; }
.pad-mid { flex-direction: row; flex-wrap: nowrap; gap: 4px 10px; justify-content: center; }
.fight-pick { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 33; width: min(860px, calc(100vw - 32px)); padding: 16px; display: grid; gap: 12px; max-height: calc(100vh - 32px); overflow: auto; }
.fp-title { font-size: 18px; font-weight: 800; text-align: center; }
.fp-title small { display: block; font-size: 12px; font-weight: 500; color: var(--muted); margin-top: 4px; }
.fp-title kbd { font: inherit; font-size: 11px; padding: 1px 5px; border-radius: 4px; background: rgba(255, 255, 255, 0.15); }
.fp-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.fp-card { position: relative; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 14px 10px 12px; border-radius: 12px; border: 1px solid var(--border); background: linear-gradient(#1f2937, #111827); color: inherit; cursor: pointer; text-align: center; transition: transform 0.12s, border-color 0.12s; }
.fp-card:hover { transform: translateY(-3px); border-color: #fbbf24; }
.fp-card.on { border-color: #f59e0b; box-shadow: 0 0 10px rgba(245, 158, 11, 0.35); }
.fp-card kbd { position: absolute; top: 6px; left: 8px; font: inherit; font-size: 10px; padding: 1px 5px; border-radius: 4px; background: rgba(255, 255, 255, 0.12); color: var(--muted); }
.fp-card b { font-size: 34px; line-height: 1; }
.fp-card span { font-weight: 800; font-size: 14px; }
.fp-card small { font-size: 11px; color: var(--muted); line-height: 1.35; }
.fp-tip { min-height: 18px; margin-top: -4px; text-align: center; font-size: 12.5px; font-weight: 700; color: #fde68a; opacity: 0; transition: opacity 0.12s; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fp-tip.on { opacity: 1; }
@media (max-width: 640px) { .fp-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }.fp-card { padding: 12px 8px 10px; } }
body.in-fight #sideToggle { display: none; }
.fight-top { flex: 1; min-width: 0; display: flex; flex-wrap: nowrap; gap: 4px 6px; overflow: hidden; font-size: 11px; align-items: center; color: var(--muted); white-space: nowrap; }
.fight-top .fight-rank { flex: none; padding: 2px 8px; font-size: 11px; } /* mở cửa sổ 🏆 Xếp hạng chung (bảng nhúng gỡ 06/11) */
.fight-snd { padding: 2px 6px; font-size: 13px; flex: none; }
.fight-panel .fight-leave { padding: 3px 8px; font-size: 12px; flex: none; white-space: nowrap; }
.fp-info { position: relative; align-self: flex-end; }
.fp-i { height: 22px; padding: 0 10px; border-radius: 11px; border: 1px solid var(--border); background: transparent; color: var(--muted); font-size: 13px; cursor: pointer; }
.fp-credit { display: none; position: absolute; right: 0; bottom: calc(100% + 6px); width: 300px; padding: 8px 10px; border-radius: 8px; background: rgba(15, 23, 42, 0.95); border: 1px solid var(--border); font-size: 11px; color: var(--muted); }
.fp-info:hover .fp-credit, .fp-info.open .fp-credit { display: block; }
.fp-credit { width: 340px; line-height: 1.45; }
.fp-credit b { color: #fde68a; font-size: 12.5px; }
.fp-keys { border-collapse: collapse; margin: 4px 0 6px; }
.fp-keys td { padding: 1px 8px 1px 0; vertical-align: top; }
.fp-keys td:first-child { color: #fbbf24; font-weight: 800; white-space: nowrap; }
.fp-ac { margin-top: 6px; padding-top: 5px; border-top: 1px solid var(--border); opacity: 0.8; }
.fh-lbl { display: flex; gap: 8px; height: 0; overflow: hidden; opacity: 0; font-size: 10px; line-height: 12px; color: rgba(255, 255, 255, 0.7); transition: opacity 0.6s, height 0.2s; pointer-events: none; }
.fh-lbl i { font-style: normal; }
.fh-side.r .fh-lbl { justify-content: flex-end; }
.fight-hud.showlbl .fh-lbl { height: 12px; opacity: 1; }
.pad-btn small { display: block; width: 100%; margin-top: -6px; text-align: center; font-size: 9.5px; line-height: 1.1; color: rgba(255, 255, 255, 0.5); white-space: normal; }
.pad-btn[data-k="special"].ready span { color: #d8b4fe; font-weight: 800; }
@media (max-width: 640px) { .fight-panel .fight-top { display: none; }.fight-panel .fight-snd:first-of-type { margin-left: auto; } }
.fight-pad { display: grid; grid-template-columns: auto auto 1fr; align-items: center; gap: 12px; padding: 5px 8px; border-radius: 12px; background: linear-gradient(#111827, #0b0f1a); border: 2px solid #374151; box-shadow: inset 0 2px 8px rgba(0, 0, 0, 0.6); }
@media (pointer: fine) { .fight-pad { grid-template-columns: auto 1fr; gap: 8px; padding: 3px 8px; }.fight-pad .pad-joy { display: none; }.fight-pad .pad-grid { grid-template-columns: repeat(5, 44px); gap: 4px; }.fight-pad .pad-gap { display: none; }.fight-pad .pad-btn { width: 44px; gap: 3px; }.fight-pad .pad-btn[data-k="skill"] { width: 52px; }.fight-pad .pad-btn b { width: 30px; height: 30px; font-size: 12px; }.fight-pad .pad-btn.c-white b { width: 26px; height: 26px; font-size: 11px; }.fight-pad .pad-btn span { font-size: 9.5px; } }
.pad-joy { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 6px; margin: -6px; cursor: grab; touch-action: none; -webkit-user-select: none; user-select: none; }
.joy-base { width: 56px; height: 56px; border-radius: 50%; background: radial-gradient(circle at 50% 40%, #4b5563, #1f2937 70%); border: 3px solid #0b0f1a; box-shadow: inset 0 0 10px #000, 0 2px 0 #374151; position: relative; }
.joy-stick { position: absolute; left: 50%; bottom: 50%; width: 8px; height: 32px; margin-left: -4px; background: linear-gradient(90deg, #9ca3af, #4b5563); border-radius: 5px; transform-origin: 50% 100%; transition: transform 0.08s; }
.joy-ball { position: absolute; top: -13px; left: 50%; width: 22px; height: 22px; margin-left: -11px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #fecaca, #dc2626 55%, #7f1d1d); box-shadow: 0 3px 6px rgba(0, 0, 0, 0.6); }
.pad-mid { display: flex; align-items: center; }
.pad-grid { display: grid; grid-template-columns: repeat(3, 66px); gap: 4px 6px; justify-content: end; }
.pad-btn { display: flex; flex-direction: column; align-items: center; gap: 8px; width: 66px; padding: 0; background: transparent; border: 0; color: var(--muted); font-size: 10px; cursor: pointer; -webkit-user-select: none; user-select: none; touch-action: none; }
.pad-btn b { width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center; font-size: 13px; font-weight: 900; color: #fff; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6); background: radial-gradient(circle at 35% 30%, #fff8, var(--pc) 45%, color-mix(in srgb, var(--pc) 55%, #000)); box-shadow: 0 5px 0 color-mix(in srgb, var(--pc) 40%, #000), 0 7px 10px rgba(0, 0, 0, 0.6), inset 0 -3px 6px rgba(0, 0, 0, 0.3); transition: transform 0.05s, box-shadow 0.05s; }
.pad-btn.down b, .pad-btn:active b { transform: translateY(4px); box-shadow: 0 1px 0 color-mix(in srgb, var(--pc) 40%, #000), 0 2px 4px rgba(0, 0, 0, 0.6), inset 0 -2px 4px rgba(0, 0, 0, 0.3); filter: brightness(1.35); }
.pad-btn span { width: 100%; text-align: center; font-size: 11px; line-height: 1.15; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pad-btn[data-k="skill"] { width: 72px; }
.fp-credit a { color: inherit; }
.pad-btn.c-red { --pc: #ef4444; }
.pad-btn.c-yellow { --pc: #eab308; }
.pad-btn.c-green { --pc: #22c55e; }
.pad-btn.c-orange { --pc: #f97316; }
.pad-btn.c-purple { --pc: #a855f7; }
.pad-btn.c-white { --pc: #94a3b8; }
.pad-btn b { position: relative; overflow: hidden; }
.pad-btn.cool b::after { content: ''; position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(rgba(0, 0, 0, 0.72) var(--cd, 0%), transparent 0); }
.pad-btn.off b { filter: grayscale(1) brightness(0.62); }
.pad-btn.off span { opacity: 0.6; }
.pad-btn.ready b { box-shadow: 0 5px 0 color-mix(in srgb, var(--pc) 40%, #000), 0 0 16px 5px color-mix(in srgb, var(--pc) 80%, #fff), inset 0 -3px 6px rgba(0, 0, 0, 0.3); animation: pad-ready 0.8s ease-in-out infinite alternate; }
.pad-btn.ready span { color: #5eead4; font-weight: 800; }
.pad-btn.hint b { outline: 3px solid #60a5fa; outline-offset: 2px; animation: pad-ready 0.25s ease-in-out infinite alternate; }
.pad-btn.ready.down b { animation: none; }
.pad-btn .pb-ic { font-style: normal; font-size: 15px; line-height: 1; margin-top: -6px; }
.pad-btn .pb-key { position: absolute; left: 50%; bottom: 3px; transform: translateX(-50%); z-index: 1; font-style: normal; font-size: 10px; font-weight: 900; line-height: 1; padding: 1px 4px; border-radius: 4px; background: rgba(0, 0, 0, 0.55); color: #fff; }
.pad-btn.cool span { color: #fbbf24; font-variant-numeric: tabular-nums; }
.pad-btn.nope { animation: shake-x 0.25s; }
.pad-btn.c-white b { width: 32px; height: 32px; font-size: 12px; }
.pad-btn.c-white { width: 48px; }
@media (max-width: 640px) { .pad-btn small { display: none; }.fight-pad { gap: 10px; }.pad-grid { gap: 6px 8px; grid-template-columns: repeat(3, auto); }.pad-btn, .pad-btn.c-white, .pad-btn[data-k="skill"] { width: auto; }.pad-btn b { width: 34px; height: 34px; font-size: 12px; }.pad-btn span { display: none; } }
.fight-dmg { font-weight: 900; font-size: 20px; color: #fde68a; text-shadow: 0 2px 0 #7c2d12, 0 0 8px rgba(0, 0, 0, 0.6); opacity: 0; white-space: nowrap; }
.fight-dmg.big { font-size: 30px; color: #fb923c; }
.fight-dmg.blk { font-size: 15px; color: #94a3b8; }
.fight-dmg.go { animation: dmgrise 0.8s ease-out forwards; }
.fight-flash { position: fixed; inset: 0; background: #fff; opacity: 0; pointer-events: none; z-index: 32; }
.fight-flash.go { animation: flashfade 0.22s ease-out; }
.fight-flash.super.go { background: #fde68a; animation-duration: 0.45s; }
.fight-super { position: fixed; inset: 0; z-index: 29; pointer-events: none; opacity: 0; transition: opacity 0.2s; }
.fight-super.on { opacity: 1; }
.fight-super .fs-dim { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 42%, rgba(0, 0, 0, 0) 22%, rgba(0, 0, 0, 0.78) 72%); }
.fight-super .fs-card { position: absolute; left: 0; right: 0; top: 30%; text-align: center; padding: 10px 0 12px; transform: skewY(-4deg); background: linear-gradient(90deg, transparent, rgba(220, 38, 38, 0.92) 18%, rgba(249, 115, 22, 0.95) 50%, rgba(220, 38, 38, 0.92) 82%, transparent); transition: opacity 0.3s; }
.fight-super.bot .fs-card { background: linear-gradient(90deg, transparent, rgba(76, 29, 149, 0.92) 18%, rgba(124, 58, 237, 0.95) 50%, rgba(76, 29, 149, 0.92) 82%, transparent); }
.fight-super.clash .fs-card { background: linear-gradient(90deg, transparent, rgba(220, 38, 38, 0.92) 15%, rgba(249, 115, 22, 0.95) 40%, rgba(124, 58, 237, 0.95) 60%, rgba(76, 29, 149, 0.92) 85%, transparent); }
.fight-super.on .fs-card { animation: fsSlide 0.45s cubic-bezier(0.2, 1.4, 0.4, 1) both; }
.fight-super.combo .fs-card { opacity: 0; }
.fight-super .fs-card small { display: block; font-size: 12px; font-weight: 800; letter-spacing: 0.22em; color: #fde68a; }
.fight-super .fs-card b { display: block; font-size: clamp(26px, 5vw, 48px); font-weight: 900; letter-spacing: 0.1em; color: #fff; text-shadow: 0 3px 0 #7f1d1d, 0 0 18px rgba(253, 230, 138, 0.9); }
.fight-flash.ko.go { background: #fecaca; animation-duration: 0.5s; }
.fight-flash.ichi.go { background: #fff; animation: ichiveil 0.6s linear; }
.fight-flash.slash.go { background: linear-gradient(transparent 47%, #fff 49.5%, #fff 50.5%, transparent 53%); animation-duration: 0.35s; }
.fight-dmg.kanji { font: 900 54px/1 'Hiragino Mincho ProN', 'Yu Mincho', 'Songti SC', serif; color: #f8fafc; text-shadow: 0 0 2px #000, 3px 3px 0 #111827, 0 0 16px rgba(255, 255, 255, 0.7); }
.fight-cine { position: fixed; inset: 0; z-index: 60; pointer-events: none; }
.fight-cine.on { pointer-events: auto; cursor: pointer; }
.fight-cine .fc-bar { position: absolute; left: 0; right: 0; height: 12vh; background: #000; transition: transform 0.35s ease-out; }
.fight-cine .fc-bar.t { top: 0; transform: translateY(-100%); }
.fight-cine .fc-bar.b { bottom: 0; transform: translateY(100%); }
.fight-cine.on .fc-bar { transform: none; }
.fight-cine .fc-cap { position: absolute; left: 50%; bottom: 3.5vh; transform: translate(-50%, 20px); opacity: 0; color: #fde68a; font: 900 clamp(18px, 3.4vw, 34px)/1 system-ui, sans-serif; letter-spacing: 0.18em; text-shadow: 0 0 12px #f97316, 0 2px 0 #7f1d1d; white-space: nowrap; transition: opacity 0.4s 0.25s, transform 0.4s 0.25s; }
.fight-cine.on .fc-cap { opacity: 1; transform: translate(-50%, 0); }
.fight-cine .fc-skip { position: absolute; right: 16px; top: 3vh; color: rgba(255, 255, 255, 0.65); font: 600 12px system-ui, sans-serif; opacity: 0; transition: opacity 0.3s; }
.fight-cine.on.skip .fc-skip { opacity: 1; }
.fight-cine .fc-cap { text-shadow: 0 0 12px var(--fcc, #f97316), 0 2px 0 #7f1d1d; }
.fight-cine.k-white .fc-cap { color: #fff; font-size: clamp(26px, 5vw, 52px); letter-spacing: 0.3em; }
.fight-cine.k-ink .fc-cap { color: #f8fafc; font: italic 700 clamp(22px, 4.2vw, 44px)/1 'Brush Script MT', 'Snell Roundhand', 'Times New Roman', serif; letter-spacing: 0.08em; text-shadow: 0 0 2px #000, 3px 3px 0 #0f172a, 0 0 18px var(--fcc, #f97316); }
.fight-cine .fc-bird { position: absolute; top: 30vh; left: -20vw; font-size: clamp(60px, 12vw, 140px); font-style: normal; opacity: 0; filter: drop-shadow(0 0 18px #f97316) drop-shadow(0 0 40px #fbbf24); pointer-events: none; }
.fight-cine.k-replay.on::before { content: '● REPLAY'; position: absolute; left: 22px; top: calc(12vh + 14px); color: #fff; font: 800 18px/1 system-ui, sans-serif; letter-spacing: 0.12em; padding: 4px 10px; border: 2px solid #ef4444; background: rgba(0, 0, 0, 0.45); animation: fcrec 1s steps(2) infinite; }
.fight-cine.k-replay .fc-cap { color: #fff; }
.fight-cine.k-phoenix.on .fc-bird { animation: fcbird 1.6s 0.4s ease-in-out forwards; }
.fight-dmg.count { font-size: 64px; color: #fff; font-weight: 900; text-shadow: 0 3px 0 #0f172a, 0 0 18px rgba(255, 255, 255, 0.8); }
.fight-hud.cine, .fight-panel.cine { opacity: 0; pointer-events: none; transition: opacity 0.25s; }
.fight-invite { position: fixed; top: 64px; left: 50%; transform: translateX(-50%); z-index: 70; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: center; max-width: calc(100vw - 32px); padding: 10px 14px; border-radius: 12px; background: rgba(17, 24, 39, 0.96); border: 1px solid #f59e0b; box-shadow: 0 8px 28px rgba(0, 0, 0, 0.5), 0 0 18px rgba(245, 158, 11, 0.35); color: #fff; font-weight: 700; animation: invite-in 0.25s ease-out; }
.fight-invite b { color: #fde68a; }
.fight-invite.info { top: 118px; border-color: #4b5563; box-shadow: 0 8px 28px rgba(0, 0, 0, 0.5); font-weight: 600; }
.fight-invite button { padding: 6px 12px; border-radius: 8px; border: 0; background: #f59e0b; color: #111827; font-weight: 800; cursor: pointer; }
.fight-invite button.ghost { background: transparent; color: #e5e7eb; border: 1px solid #4b5563; }
.fight-invite kbd { font-size: 10px; padding: 0 4px; border-radius: 3px; background: rgba(0, 0, 0, 0.25); }
.fight-choose { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 70; display: flex; flex-direction: column; gap: 8px; min-width: 260px; max-width: calc(100vw - 32px); padding: 16px; }
.fight-choose .fc-title { font-weight: 800; font-size: 16px; text-align: center; margin-bottom: 4px; }
.fight-choose button { padding: 10px 14px; border-radius: 10px; font-weight: 700; cursor: pointer; border: 1px solid #374151; background: #1f2937; color: #f9fafb; text-align: left; }
.fight-choose button:hover { border-color: #f59e0b; }
.fight-choose button[data-n] { background: linear-gradient(90deg, #b45309, #f59e0b); border-color: #f59e0b; color: #111827; }
.fight-choose button.ghost { background: transparent; color: #9ca3af; text-align: center; }
.fight-new { position: fixed; top: 120px; right: 18px; z-index: 40; padding: 8px 14px; border-radius: 10px; background: rgba(15, 23, 42, 0.88); border: 1px solid #fbbf24; color: #fde68a; font: 700 14px/1.2 system-ui, sans-serif; opacity: 0; transform: translateX(16px); transition: opacity 0.25s, transform 0.25s; pointer-events: none; }
.fight-new.on { opacity: 1; transform: none; }
.fight-tip { position: fixed; left: 50%; top: 27vh; z-index: 40; transform: translateX(-50%); color: rgba(255, 255, 255, 0.72); font: 600 15px/1.2 system-ui, sans-serif; letter-spacing: 0.04em; text-shadow: 0 1px 3px #000; opacity: 0; transition: opacity 0.4s; pointer-events: none; }
.fight-tip.on { opacity: 1; }
.fp-book { margin-left: 8px; padding: 0 6px; border: 1px solid var(--border); border-radius: 6px; background: transparent; font-size: 15px; cursor: pointer; vertical-align: middle; }
.fight-book { position: absolute; inset: 12px; z-index: 3; display: flex; flex-direction: column; gap: 8px; padding: 12px; border-radius: 12px; background: rgba(15, 23, 42, 0.97); border: 1px solid var(--border); overflow: auto; }
.fight-book .fb-tabs { display: flex; gap: 6px; }
.fight-book .fb-tabs button { font-size: 20px; padding: 4px 8px; border-radius: 8px; border: 1px solid var(--border); background: transparent; cursor: pointer; }
.fight-book .fb-tabs button.on { border-color: #f59e0b; background: rgba(245, 158, 11, 0.15); }
.fight-book .fb-x { margin-left: auto; font-size: 14px !important; }
.fight-book .fb-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 14px; }
.fight-book .fb-row { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.fight-book .fb-row kbd { min-width: 58px; text-align: center; font: inherit; font-size: 11px; padding: 2px 6px; border-radius: 4px; background: rgba(255, 255, 255, 0.12); color: var(--muted); }
.fp-elo { text-align: center; color: var(--muted); font-size: 13px; margin-bottom: 6px; }
.fp-elo b { color: #fbbf24; }
.fight-lobby { width: min(480px, calc(100vw - 32px)); }
.fl-wait { display: flex; align-items: center; gap: 10px; justify-content: center; text-align: center; color: var(--muted); font-size: 13px; }
.fl-dot { flex: none; width: 10px; height: 10px; border-radius: 50%; background: #f59e0b; animation: fl-pulse 1s ease-in-out infinite alternate; }
.fl-seen { min-height: 16px; text-align: center; font-size: 12px; color: var(--muted); }
.fl-ready { display: flex; justify-content: center; gap: 24px; font-weight: 800; font-size: 15px; }
.fl-ready span { color: var(--muted); }
.fl-ready span.ok { color: #4ade80; }
.fight-lobby .fm-btns { display: flex; justify-content: center; gap: 10px; }
.fight-lobby .fm-btns button { padding: 8px 14px; border-radius: 10px; font-weight: 800; cursor: pointer; border: 1px solid #374151; background: #1f2937; color: #f9fafb; }
.fight-lobby .fm-btns button[data-r] { background: linear-gradient(#16a34a, #15803d); border-color: #22c55e; }
.fm-elo { font-size: 15px; font-weight: 700; letter-spacing: 0; margin-top: 4px; color: #e5e7eb; text-shadow: 0 1px 2px #000; }
.fm-elo i { font-style: normal; font-weight: 900; }
.fm-elo i.up { color: #4ade80; }
.fm-elo i.down { color: #f87171; }
.fight-choose button small { display: block; font-size: 11px; font-weight: 500; color: #9ca3af; margin-top: 2px; }
.fight-choose button[disabled] { opacity: 0.5; cursor: not-allowed; }
.fight-board { width: min(480px, calc(100vw - 32px)); }
.fight-board .fb-list { display: flex; flex-direction: column; gap: 4px; max-height: 40vh; overflow-y: auto; }
.fight-board .fb-row { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto 40px 72px; align-items: center; gap: 8px; padding: 5px 8px; border-radius: 8px; background: rgba(255, 255, 255, 0.04); font-size: 13px; }
.fight-board .fb-row b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fight-board .fb-info { color: #9ca3af; font-size: 12px; white-space: nowrap; }
.fight-board .fb-row button { padding: 5px 8px; text-align: center; font-size: 12px; }
.fight-board .fb-row.done { opacity: 0.5; }
.fight-board .fb-note { color: #9ca3af; font-size: 12px; text-align: center; }
.fight-board .fb-full { color: #fca5a5; }
.fight-board .fb-acts { display: flex; flex-wrap: wrap; gap: 6px; border-top: 1px solid #374151; padding-top: 10px; }
.fight-board .fb-acts button { flex: 1; text-align: center; padding: 10px 6px; white-space: nowrap; }
.fight-hud.lobby .fh-side.r, .fight-hud.lobby .fh-timer { visibility: hidden; }
@keyframes shake-x { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
@keyframes fh-combo-pop { 40% { transform: scale(1.3) translateY(-3px); } }
@keyframes msgpop { to { opacity: 1; transform: scale(1); } }
@keyframes fight-you-bob { to { transform: translateY(-4px); } }
@keyframes fight-hint-blink { from { opacity: 1; } to { opacity: 0.35; } }
@keyframes starspin { from { transform: rotate(0deg) translateX(10px) rotate(0deg); } to { transform: rotate(360deg) translateX(10px) rotate(-360deg); } }
@keyframes pad-ready { from { transform: scale(1); } to { transform: scale(1.1); } }
@keyframes dmgrise { 0% { opacity: 1; transform: translateY(0) scale(1.4); } 30% { transform: translateY(-14px) scale(1); } 100% { opacity: 0; transform: translateY(-46px) scale(0.9); } }
@keyframes fsSlide { from { transform: skewY(-4deg) translateX(-110%); } to { transform: skewY(-4deg) translateX(0); } }
@keyframes ichiveil { 0%, 85% { opacity: 0.2; } 100% { opacity: 0; } }
@keyframes flashfade { 0% { opacity: 0.55; } 100% { opacity: 0; } }
@keyframes fcrec { 50% { color: #ef4444; } }
@keyframes fcbird { 0% { left: -20vw; top: 42vh; opacity: 0; transform: scale(0.8) rotate(-10deg); } 20% { opacity: 0.95; } 80% { opacity: 0.95; } 100% { left: 110vw; top: 18vh; opacity: 0; transform: scale(1.3) rotate(8deg); } }
@keyframes invite-in { from { opacity: 0; transform: translate(-50%, -10px); } to { opacity: 1; transform: translate(-50%, 0); } }
@keyframes fl-pulse { from { opacity: 0.3; transform: scale(0.8); } to { opacity: 1; transform: scale(1.2); } }
`;
