// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// CSS riêng của photobooth (tách khỏi styles.css 29/10: chèn một lần khi module nạp (injectCss), trước khi dựng DOM.
// Sửa kiểu của photobooth ở đây, không thêm vào styles.css (build cảnh báo CSS tải ngay > 45 KB).
export default `
.pb-card { width: min(94vw, 560px); max-height: 96vh; overflow: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
.pb-head { display: flex; align-items: center; gap: 10px; }
.pb-head b { font-size: 15px; }
.pb-head .pb-close { margin-left: auto; padding: 4px 9px; border-radius: 8px; }
.pb-head .pb-top3 { padding: 4px 10px; border-radius: 8px; font-size: 12px; white-space: nowrap; }
.pb-bezel { flex-shrink: 0; display: grid; place-items: center; padding: 12px; border-radius: 16px; background: #fff; transition: background 0.15s; }
.pb-stage { flex-shrink: 0; position: relative; width: min(100%, calc(var(--sh, 50vh) * 4 / 3)); aspect-ratio: 4 / 3; border-radius: 8px; overflow: hidden; background: #0b1020; display: grid; place-items: center; }
.pb-video { width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }
.pb-canvas { position: absolute; inset: 0; margin: auto; max-width: 100%; max-height: 100%; }
.pb-ov { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.pb-ov-frame { opacity: 0.92; }
.pb-ov-top { pointer-events: auto; touch-action: none; }
.pb-ov[hidden] { display: none; }
.pb-stk-items { display: flex; gap: 3px; flex-basis: 100%; }
.pb-stkb { width: 34px; height: 34px; padding: 0; display: grid; place-items: center; border-radius: 8px; border: 1px solid var(--border); background: rgba(255, 255, 255, 0.05); font-size: 19px; line-height: 1; cursor: pointer; }
.pb-stkb:hover { border-color: #f472b6; background: rgba(244, 114, 182, 0.18); }
.pb-stkb img { width: 28px; height: 24px; object-fit: contain; }
.pb-stkb.on { position: relative; border-color: #f472b6; background: rgba(244, 114, 182, 0.28); box-shadow: 0 0 0 1px #f472b6 inset; }
.pb-stkb.on[data-n]:not([data-n=""])::after { content: attr(data-n); position: absolute; right: -4px; top: -5px; min-width: 14px; height: 14px; padding: 0 3px; border-radius: 7px; background: #ec4899; color: #fff; font-size: 10px; line-height: 14px; font-weight: 700; }
.pb-stkb:has(img) { background: #f1f5f9; }
.pb-stk-hint { flex-basis: 100%; padding-left: 47px; font-size: 11px; }
.pb-count { position: absolute; inset: 0; display: grid; place-items: center; font-size: 96px; font-weight: 900; color: #fff; text-shadow: 0 4px 24px rgba(0, 0, 0, 0.6); }
.pb-count[hidden] { display: none; }
.pb-flash { position: absolute; inset: 0; background: #fff; opacity: 0; pointer-events: none; transition: opacity 0.3s; }
.pb-flash.on { opacity: 0.95; transition: none; }
.pb-msg { text-align: center; font-size: 12px; padding: 5px 10px; border-radius: 8px; background: rgba(251, 191, 36, 0.16); color: #fde68a; }
.pb-msg:empty { display: none; }
.pb-stage.pb-res .pb-canvas { inset: 4% 0; width: auto; height: 92%; max-width: 100%; max-height: 92%; }
.pb-opts { display: grid; gap: 8px; }
.pb-opts, .pb-row, .pb-stk { min-width: 0; }
.pb-sec { display: grid; gap: 8px; min-width: 0; }
.pb-sh { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.pb-sh b { font-size: 13px; }
.pb-sum { max-width: 70%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 2px 9px; border-radius: 999px; font-size: 10.5px; color: #fbcfe8; border: 1px solid rgba(244, 114, 182, 0.6); background: rgba(236, 72, 153, 0.16); }
.pb-rf .lbl { grid-column: 1 / -1; }
.pb-chip { position: relative; }
.pb-chip.pb-none { color: #cbd5e1; }
.pb-chip.pb-none.on:not(.pb-fr):not(.pb-fl)::before { content: '✓ '; }
.pb-chip.pb-none.on .pb-x { display: none; }
.pb-row-lay { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.pb-chip.pb-lay-card { display: grid; grid-template-columns: auto 1fr; grid-template-rows: 1fr 1fr; align-items: end; column-gap: 8px; padding: 6px 8px; border-radius: 12px; cursor: pointer; text-align: left; }
.pb-lay-card .pb-thumb { grid-row: 1 / 3; }
.pb-lay-card small { align-self: start; }
.pb-lay-card b { font-size: 11.5px; }
.pb-lay-card small { font-size: 10px; color: var(--muted); }
.pb-thumb { width: 48px; height: 60px; display: block; color: #64748b; }
.pb-lay-card.on { border-color: #ec4899; background: rgba(236, 72, 153, 0.18); }
.pb-lay-card.on .pb-thumb { color: #ec4899; }
.pb-lay-card.on::after, .pb-fr.on::after, .pb-fl.on::after { content: '✓'; position: absolute; top: -6px; right: -6px; width: 17px; height: 17px; border-radius: 50%; background: #ec4899; color: #fff; font-size: 11px; line-height: 17px; text-align: center; font-weight: 800; }
.pb-chip.pb-fr, .pb-chip.pb-fl { flex-direction: column; gap: 3px; padding: 5px 4px; border-radius: 12px; cursor: pointer; }
.pb-fr span, .pb-fl span { font-size: 10.5px; line-height: 1.15; text-align: center; }
.pb-fthumb { width: 56px; height: 56px; border-radius: 8px; display: block; background: #fff; }
.pb-cthumb { width: 40px; height: 40px; border-radius: 50%; display: block; border: 1px solid rgba(255, 255, 255, 0.4); }
.pb-row.pb-rf { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.pb-fr.on, .pb-fl.on { border-color: #ec4899; background: rgba(236, 72, 153, 0.18); }
.pb-redo { display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 11px; }
.pb-redo[hidden] { display: none; }
.pb-redo-i { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
.pb-redo-b { position: relative; width: 72px; height: 54px; padding: 0; border-radius: 8px; overflow: hidden; border: 2px solid var(--border); cursor: pointer; background: #0b1020; }
.pb-redo-b canvas { width: 100%; height: 100%; display: block; }
.pb-redo-b i { position: absolute; left: 3px; top: 3px; min-width: 15px; height: 15px; border-radius: 8px; background: rgba(0, 0, 0, 0.6); color: #fff; font-style: normal; font-size: 10px; line-height: 15px; font-weight: 800; text-align: center; }
.pb-redo-b u { position: absolute; inset: 0; display: grid; place-items: center; text-decoration: none; font-size: 10px; font-weight: 800; color: #fff; background: rgba(236, 72, 153, 0.7); opacity: 0; transition: opacity 0.12s; }
.pb-redo-b:hover { border-color: #ec4899; }
.pb-redo-b:hover u { opacity: 1; }
.pb-sumline { flex-basis: 100%; text-align: center; font-size: 11px; }
.pb:not(.gallery) .pb-card { height: min(700px, 92vh); max-height: none; overflow: hidden; }
.pb:not(.gallery) .pb-card { width: min(96vw, 1060px); display: grid; grid-template: auto minmax(0, 1fr) / 360px minmax(0, 1fr); gap: 0 18px; position: relative; --sh: calc(min(700px, 92vh) - 236px); }
.pb:not(.gallery) .pb-head { grid-column: 1; flex-wrap: wrap; gap: 0 10px; }
.pb:not(.gallery) .pb-head .pb-close { position: absolute; top: 12px; right: 12px; z-index: 2; margin: 0; }
.pb:not(.gallery) .pb-head .pb-top3 { position: absolute; top: 12px; right: 52px; z-index: 2; }
.pb-opts { grid-column: 1; grid-row: 2; align-content: start; gap: 16px; min-height: 0; overflow-y: auto; overflow-x: hidden; padding: 2px 8px 8px 0; }
.pb-main { grid-column: 2; grid-row: 1 / 3; display: flex; flex-direction: column; gap: 10px; min-height: 0; padding-top: 34px; }
.pb-view { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10px; overflow-y: auto; padding-right: 2px; }
.pb-view > * { flex-shrink: 0; }
.pb-view:has(> .pb-redo:not([hidden])) { --sh: calc(min(700px, 92vh) - 318px); }
.pb-stage.pb-res { width: auto; height: var(--sh); max-width: 100%; aspect-ratio: var(--ar); }
@media (max-width: 1023px) { .pb:not(.gallery) .pb-card { display: flex; flex-direction: column; gap: 10px; --sh: 38vh; }.pb:not(.gallery) .pb-head .pb-close { position: static; margin-left: auto; }.pb:not(.gallery) .pb-head .pb-top3 { position: static; order: 1; margin-left: auto; }.pb:not(.gallery) .pb-head .pb-close { order: 2; margin-left: 0; }.pb-main { display: contents; }.pb-view, .pb-opts { overflow-y: auto; }.pb-opts { order: 2; flex: 1 1 0; }.pb-actions { order: 3; }.pb-view { order: 1; flex: 0 1 auto; max-height: 55%; } }
.pb-map { display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 4px; }
.pb-map-svg { flex: none; display: flex; }
.pb-map-t { flex: 1; font-size: 12px; color: var(--muted); }
.pb-map-now { animation: pb-map-pulse 1s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
.pb-tag { flex: none; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; background: rgba(255, 255, 255, 0.08); border: 1px solid var(--border); color: var(--text); cursor: pointer; }
.pb.busy .pb-tag { opacity: .5; pointer-events: none; }
.pb-bezel { position: relative; }
.pb-bezel[data-f="film"]::before, .pb-bezel[data-f="film"]::after { content: ''; position: absolute; top: 6px; bottom: 6px; width: 6px; background: repeating-linear-gradient(180deg, #f5f5f4 0 10px, transparent 10px 20px); }
.pb-bezel[data-f="film"]::before { left: 3px; }
.pb-bezel[data-f="film"]::after { right: 3px; }
.pb-today { position: absolute; top: -7px; left: -4px; z-index: 1; padding: 1px 5px; border-radius: 999px; font-size: 9px; font-weight: 800; line-height: 1.3; white-space: nowrap; background: #f97316; color: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.4); }
.pb-fr em { font-size: 9px; font-style: normal; color: var(--muted); margin-top: -2px; }
.pb-bubble { position: absolute; bottom: calc(100% + 5px); left: 50%; transform: translateX(-50%); z-index: 3; white-space: nowrap; padding: 3px 9px; border-radius: 999px; background: #ec4899; color: #fff; font-size: 11px; font-weight: 700; pointer-events: none; }
.pb-beauty { display: grid; gap: 6px; }
.pb-sl { display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; align-items: center; font-size: 12px; }
.pb-sl input { grid-column: 1 / -1; }
.pb-sl input { width: 100%; accent-color: #ec4899; margin: 0; }
.pb-sl-v { font-size: 11px; color: var(--muted); }
.pb-beauty .pb-none { justify-self: start; }
.pb-stk-items { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); padding: 7px 4px 4px 2px; }
.pb-stkb { width: auto; height: 38px; }
.pb-stk-bar { flex-basis: 100%; display: flex; align-items: center; gap: 8px; justify-content: space-between; }
.pb-stk-bar .pb-stk-hint { flex: 1; padding-left: 0; }
.pb-clear2[hidden] { display: none; }
.pb-row { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
.pb-row .lbl { width: 42px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); }
.pb-chip { display: inline-flex; align-items: center; gap: 5px; min-height: 30px; padding: 5px 10px; border-radius: 999px; font-size: 12px; border: 1px solid var(--border); background: rgba(255, 255, 255, 0.04); }
.pb-chip i { width: 14px; height: 14px; border-radius: 50%; border: 1px solid rgba(255, 255, 255, 0.5); display: inline-block; }
.pb-chip.on { border-color: #f472b6; background: rgba(244, 114, 182, 0.18); color: #fbcfe8; }
.pb.busy .pb-opts { opacity: 0.4; pointer-events: none; }
.pb-progress { position: absolute; top: 8px; left: 50%; translate: -50% 0; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 800; background: rgba(0, 0, 0, 0.55); color: #fff; }
.pb-progress[hidden] { display: none; }
.pb-actions { flex-shrink: 0; display: flex; gap: 4px 8px; justify-content: center; flex-wrap: wrap; }
.pb-actions .primary { flex: 1 1 140px; }
.pb-shoot { flex-basis: 100% !important; height: 56px; font-size: 20px !important; box-shadow: 0 6px 20px rgba(236, 72, 153, 0.4); }
.pb-actions .primary { padding: 8px 16px; border: 0; border-radius: 999px; background: linear-gradient(180deg, #f9a8d4, #ec4899); color: #3b0a24; font-weight: 800; font-size: 13px; }
.pb-actions .primary:disabled { opacity: 0.5; cursor: not-allowed; }
.pb-nocam { position: absolute; inset: 0; z-index: 5; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 16px; text-align: center; background: rgba(11, 16, 32, 0.94); color: #fff; }
.pb-nocam b { font-size: 18px; }
.pb-nocam span { font-size: 13px; line-height: 1.4; color: #cbd5e1; }
.pb-nocam[hidden] { display: none; }
.pb-nocam .pb-retry { margin-top: 4px; min-width: 120px; height: 36px; padding: 0 20px; border: 0; border-radius: 999px; background: #ec4899; color: #fff; font: 700 14px Inter, system-ui, sans-serif; cursor: pointer; box-shadow: 0 4px 14px rgba(236, 72, 153, .35); }
.pb-nocam .pb-retry:hover { filter: brightness(1.08); }
.pb-actions .ghost { padding: 7px 12px; border-radius: 999px; }
.pb-warn { padding: 6px 10px; border-radius: 8px; font-size: 12px; text-align: center; background: rgba(251, 191, 36, 0.16); color: #fde68a; }
.pb-warn[hidden] { display: none; }
.pb-usage { position: fixed; left: 50%; top: 64px; translate: -50% 0; z-index: 44; display: flex; align-items: center; gap: 10px; max-width: min(92vw, 520px); padding: 8px 12px; font-size: 12px; }
.pb-usage[hidden] { display: none; }
.pb-usage .ghost { padding: 3px 8px; }
.gallery .pb-card { width: min(92vw, 1400px); height: 88vh; max-height: 88vh; overflow: hidden; }
.gl-body { position: relative; flex: 1; min-height: 0; }
.gallery .pb-head .gl-all { margin-left: auto; padding: 4px 10px; border-radius: 8px; }
.gallery .pb-head .gl-all[hidden] { display: none; }
.gallery .pb-head .gl-all:not([hidden]) + .pb-close { margin-left: 0; }
.al-grid { position: absolute; inset: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); grid-auto-rows: max-content; gap: 8px; overflow: auto; align-content: start; }
.al-grid[hidden] { display: none; }
.al-item { position: relative; display: block; padding: 0; aspect-ratio: 1; border-radius: 10px; overflow: hidden; border: 1px solid var(--border); background: #1f2330; cursor: zoom-in; }
.al-item img { width: 100%; height: 100%; object-fit: cover; display: block; transition: scale 0.2s; }
.al-item:hover img { scale: 1.04; }
.al-item span { position: absolute; left: 0; right: 0; bottom: 0; padding: 14px 8px 5px; font-size: 11px; color: #fff; text-align: left; background: linear-gradient(transparent, rgba(0, 0, 0, 0.7)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; opacity: 0; transition: opacity 0.15s; }
.al-item:hover span { opacity: 1; }
.al-empty { grid-column: 1 / -1; display: grid; justify-items: center; gap: 10px; padding: 60px 0; }
.al-empty span { font-size: 56px; opacity: .4; }
.al-empty button { padding: 8px 20px; border: 0; border-radius: 999px; background: linear-gradient(180deg, #f9a8d4, #ec4899); color: #3b0a24; font-weight: 800; }
.pb-album { justify-self: start; padding: 5px 10px; border-radius: 8px; }
.al-end { grid-column: 1 / -1; height: 1px; }
.gl-one { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 10px; background: rgba(11, 16, 32, 0.96); border-radius: 10px; }
.gl-one[hidden] { display: none; }
.gl-img { width: calc(100% - 130px); height: 100%; object-fit: contain; filter: drop-shadow(0 10px 24px rgba(0, 0, 0, 0.55)); user-select: none; touch-action: pan-y; cursor: grab; }
.gl-one { background: #0b1020; }
.gl-nav { flex: none; width: 52px; height: 52px; border-radius: 50%; border: 1px solid var(--border); background: rgba(255, 255, 255, 0.08); color: #fff; font-size: 30px; line-height: 1; cursor: pointer; }
.gl-nav:hover:not(:disabled) { background: rgba(244, 114, 182, 0.3); border-color: #f472b6; }
.gl-nav:disabled { opacity: 0.25; cursor: default; }
.gl-bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 13px; }
.gl-bar[hidden] { display: none; }
.gl-bar .gl-pos { margin-left: auto; font-variant-numeric: tabular-nums; }
.gl-bar .ghost { padding: 6px 12px; border-radius: 999px; }
@keyframes pb-map-pulse { 50% { transform: scale(1.12); opacity: .8; } }
.pb-tgt { flex-basis: 100%; display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding-top: 6px; }
.pb-tgt[hidden] { display: none; }
.pb-tgt .pb-chip { min-height: 26px; min-width: 30px; justify-content: center; padding: 3px 9px; }
.pb-tgt-n { min-width: 15px; height: 15px; border-radius: 8px; background: #ec4899; color: #fff; font-style: normal; font-size: 10px; line-height: 15px; font-weight: 800; text-align: center; }
.pb-redo-b.sel { border-color: #ec4899; box-shadow: 0 0 0 2px rgba(236, 72, 153, 0.35); }
.gallery .pb-head .gl-filt { display: inline-flex; margin-left: auto; border: 1px solid var(--border); border-radius: 999px; padding: 2px; }
.gallery .pb-head .gl-filt[hidden] { display: none; }
.gallery .pb-head .gl-filt button { padding: 3px 12px; border-radius: 999px; font-size: 12px; border: 0; }
.gallery .pb-head .gl-filt button.on { background: rgba(244, 114, 182, 0.2); color: #fbcfe8; }
.gallery .pb-head .gl-filt:not([hidden]) ~ .pb-close { margin-left: 0; }
.al-mine .al-other { display: none; }
.al-empty[hidden] { display: none; }
`;
