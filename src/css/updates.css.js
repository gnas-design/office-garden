// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// CSS riêng của updates (tách khỏi styles.css 29/10: chèn một lần khi module nạp (injectCss), trước khi dựng DOM.
// Sửa kiểu của updates ở đây, không thêm vào styles.css (build cảnh báo CSS tải ngay > 45 KB).
export default `
.upddot { position: absolute; top: -5px; right: -5px; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 999px; background: #ef4444; color: #fff; font: 800 10px/16px Inter, system-ui, sans-serif; box-shadow: 0 0 0 2px #0b1020; }
.upd-panel { position: fixed; top: 80px; bottom: 72px; right: 64px; z-index: 70; width: 400px; display: flex; flex-direction: column; padding: 14px 14px 10px; animation: upd-in .2s ease-out; }
.upd-head { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 10px; }
.upd-head b { display: block; font-size: 15px; }
.upd-head small { color: var(--muted); font-size: 12px; }
.upd-x { border: 0; background: none; font-size: 16px; cursor: pointer; color: var(--muted); }
.upd-tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; padding: 3px; margin-bottom: 10px; border: 1px solid var(--border); border-radius: 10px; background: rgba(255,255,255,.03); }
.upd-tab { position: relative; border: 0; background: transparent; color: var(--muted); border-radius: 8px; padding: 6px 2px; font: 600 12px Inter, system-ui, sans-serif; white-space: nowrap; cursor: pointer; }
.upd-tab.on { background: rgba(255,255,255,.12); color: var(--text); }
.upd-tab i { font-style: normal; display: inline-block; min-width: 14px; height: 14px; line-height: 14px; margin-left: 5px; background: #ef4444; color: #fff; border-radius: 999px; padding: 0 4px; font-size: 10px; font-weight: 800; vertical-align: 1px; }
.upd-img { margin: -9px -11px 8px; aspect-ratio: 16 / 9; background: #1e293b; border-radius: 8px 8px 0 0; overflow: hidden; }
.upd-img img { width: 100%; height: 100%; object-fit: cover; display: block; }
.upd-card.soon { opacity: .7; border-left: 3px dashed #94a3b8; background: rgba(255,255,255,.02); }
.upd-card.soon .upd-img img { opacity: .7; }
.upd-soonnote { color: var(--muted); font-size: 12px; margin: 0 0 2px; }
.upd-list { overflow-y: auto; display: flex; flex-direction: column; gap: 8px; padding-right: 2px; }
.upd-card { border: 1px solid var(--border); border-left: 3px solid transparent; border-radius: 10px; padding: 9px 11px; background: rgba(255,255,255,.04); }
.upd-card.fresh { border-left-color: #f5d26b; background: rgba(245,210,107,.06); }
.upd-card h4 { margin: 4px 0 2px; font-size: 14px; }
.upd-card p, .upd-card ul { margin: 0; font-size: 12.5px; line-height: 1.45; color: color-mix(in srgb, var(--text) 85%, transparent); }
.upd-card ul { margin-top: 2px; padding: 0; list-style: none; }
.upd-card li + li { margin-top: 3px; }
.upd-meta { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--muted); flex-wrap: wrap; }
.upd-ic { font-size: 14px; }
.upd-tag { color: var(--c); background: color-mix(in srgb, var(--c) 15%, transparent); border-radius: 999px; padding: 1px 7px; font-weight: 700; font-size: 11px; }
.upd-unseen { color: #3b2f06; background: #f5d26b; border-radius: 999px; padding: 1px 7px; font-weight: 700; font-size: 11px; }
.upd-day { margin-left: auto; }
.upd-go { margin-top: 7px; border: 1px solid var(--border); background: rgba(255,255,255,.06); color: var(--text); border-radius: 8px; padding: 4px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
.upd-go:hover { background: rgba(255,255,255,.12); }
.upd-end, .upd-empty { color: var(--muted); font-size: 12px; text-align: center; padding: 10px 0 4px; margin: 0; }
.upd-toast { position: fixed; left: 50%; bottom: 84px; transform: translateX(-50%); z-index: 80; border: 1px solid rgba(245,210,107,.5); background: var(--panel-solid); color: var(--text); padding: 10px 18px; border-radius: 12px; font: 700 14px Inter, system-ui, sans-serif; box-shadow: 0 10px 30px rgba(0,0,0,.35); cursor: pointer; }
@keyframes upd-in { from { transform: translateX(24px); opacity: 0; } to { transform: none; opacity: 1; } }
`;
