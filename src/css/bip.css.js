// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// CSS riêng của 🥚 trứng / 🦇 Píp (chunk mùa src/season/bip.js), theo mockup. Chèn một lần qua injectCss.
export default `
.bip-chip{position:fixed;left:50%;top:58px;transform:translateX(-50%);z-index:40;background:rgba(15,23,42,.88);color:#e8ecf5;border:1.5px solid #a855f7;padding:6px 14px;border-radius:999px;font:700 13px Inter,system-ui,sans-serif;box-shadow:0 0 18px rgba(168,85,247,.45);pointer-events:none}
.bip-pop{font:800 15px Inter,system-ui,sans-serif;color:#e9d5ff;text-shadow:0 0 8px #a855f7,0 1px 2px #000;pointer-events:none;animation:bipPop 1.1s ease-out forwards}@keyframes bipPop{from{transform:translateY(0);opacity:1}to{transform:translateY(-34px);opacity:0}}
.bip-t{position:fixed;left:50%;top:120px;transform:translateX(-50%);z-index:85;background:#0f172a;color:#e8ecf5;border:2px solid #a855f7;padding:10px 16px;border-radius:14px;font:700 14px/1.35 Inter,system-ui,sans-serif;box-shadow:0 0 0 4px rgba(168,85,247,.18),0 10px 24px rgba(0,0,0,.5);max-width:min(520px,90vw);text-align:center}
.bip-tag{background:#0f172a;color:#e8ecf5;border:1.5px solid #a855f7;padding:4px 11px;border-radius:9px;font:800 12px Inter,system-ui,sans-serif;white-space:nowrap;box-shadow:0 0 12px rgba(168,85,247,.5)}
.bip-tag b{background:linear-gradient(90deg,#c4b5fd,#fff);-webkit-background-clip:text;background-clip:text;color:transparent}
.bip-warm{position:fixed;z-index:41;transform:translate(-50%,-100%);background:linear-gradient(90deg,#f97316,#a855f7);color:#fff;border:1.2px solid #fbbf24;padding:7px 14px;border-radius:10px;font:800 13px Inter,system-ui,sans-serif;cursor:pointer;box-shadow:0 0 16px rgba(249,115,22,.55);white-space:nowrap;text-align:center}
.bip-warm kbd{font:inherit;font-size:10px;padding:1px 5px;border-radius:4px;background:rgba(255,255,255,.2);margin-left:4px}
.bip-warm.pick{background:linear-gradient(180deg,#a855f7,#7e22ce);border-color:#c4b5fd;box-shadow:0 0 16px rgba(168,85,247,.6)}
.bip-warm.done{background:rgba(51,65,85,.92);border-color:rgba(148,163,184,.45);color:#cbd5e1;box-shadow:none;cursor:default}
.bip-warm small{display:block;font-size:11px;font-weight:700;color:#fdba74;margin-top:2px}
.bip-bub{background:#fff;color:#1f2937;padding:6px 12px;border-radius:12px;font:700 13px Inter,system-ui,sans-serif;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.3)}
.bip-card{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:90;width:min(420px,calc(100vw - 24px));box-sizing:border-box;background:linear-gradient(180deg,#1b1333,#120c26);color:#e8ecf5;border-radius:16px;border:1.5px solid #a855f7;box-shadow:0 0 0 5px rgba(168,85,247,.16),0 0 32px rgba(168,85,247,.35),0 18px 40px rgba(0,0,0,.6);padding:16px 18px;font:13.5px/19px Inter,system-ui,sans-serif}
.bip-card h3{margin:0 0 6px;font-size:19px;font-weight:800}.bip-card h3 b{background:linear-gradient(90deg,#c4b5fd,#fff);-webkit-background-clip:text;background-clip:text;color:transparent}
.bip-card small{color:#c4b5fd;font-weight:700}.bip-card p{margin:6px 0}.bip-card p.who{font-size:11.5px;line-height:15px;color:#8b93a7}
.bip-card .x{position:absolute;right:10px;top:8px;border:0;background:none;font-size:20px;cursor:pointer;color:#8b93a7}
.bip-card.wide{width:min(560px,calc(100vw - 24px))}.bip-view{position:relative;margin:8px 0;border-radius:12px;overflow:hidden;background:radial-gradient(ellipse at 50% 80%,#3b2a6b,#120c26 70%)}.bip-view canvas{display:block;width:100%;height:auto}.bip-view .bip-bub{position:absolute;left:50%;top:10px;transform:translateX(-50%);max-width:92%;white-space:normal;text-align:center}
.bip-info{display:flex;gap:14px;align-items:center}.bip-info .bip-view{flex:0 0 200px;margin:0}.bip-info p b{color:#f9a8d4}
.bip-t.big{font-size:15px;padding:14px 22px}.bip-t.big b{font-size:17px}.bip-t button{margin-top:8px;border:0;border-radius:10px;padding:7px 14px;background:linear-gradient(180deg,#a855f7,#7e22ce);color:#fff;font:800 13px Inter,system-ui,sans-serif;cursor:pointer}
.bip-card .bt{display:flex;gap:10px;margin-top:12px}
.bip-card button.go{flex:1.6;border:0;border-radius:12px;padding:11px 10px;background:linear-gradient(180deg,#a855f7,#7e22ce);color:#fff;font:800 14px Inter,system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 18px rgba(168,85,247,.45)}
.bip-card button.no{flex:1;background:transparent;color:#c7cdda;border:1px solid rgba(255,255,255,.22);box-shadow:none}.bip-card button[disabled]{cursor:default;opacity:.8}
`;
