// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🌾 Nông Trại: CSS + DOM nhỏ (HUD, thẻ, toast) theo (chỉnh hình v1)
// font "Baloo 2", màu kem #fff7e6, viền nâu #8a5a2b dày 3 px, bo 16–20 px, bóng "nổi" 0 6px 0. Font tải từ Google Fonts khi chunk nạp (index.html đã nối sẵn fonts.googleapis.com).
if (!document.querySelector('link[data-baloo]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Baloo+2:wght@500;600;700;800&display=swap'; l.dataset.baloo = '1'; document.head.appendChild(l); }
const css = document.createElement('style');
css.textContent = `
.nt-hud,.nt-bar,.nt-card,.nt-seeds,.nt-tip,.nt-toast,.nt-side,.nt-float,.nt-fly,.nt-legend{--ink:#4a2e1a;--ink2:#7a5536;--br:#8a5a2b;--cream:#fff7e6;--green:#6fbf4a;--dgreen:#3f8f3a;--yel:#ffd23f;font-family:"Baloo 2",Inter,system-ui,sans-serif}
.nt-hud{position:fixed;left:14px;top:134px;z-index:31;height:54px;background:var(--cream);border:3px solid var(--br);border-radius:18px;box-shadow:0 6px 0 var(--br),0 12px 24px rgba(0,0,0,.18);padding:4px 14px 0 12px;display:flex;align-items:center;gap:10px;white-space:nowrap;font-size:18px;font-weight:800;line-height:1;color:var(--ink)}
.nt-hud .coin{font-size:23px;display:flex;align-items:center;gap:5px}.nt-hud .coin em{font-style:normal;font-size:22px;margin-top:-5px}
.nt-hud .sep{width:3px;height:24px;border-radius:2px;background:#e6cfa6;margin-top:-5px}
.nt-hud .lv{background:var(--green);color:#fff;border:2.5px solid var(--dgreen);border-radius:999px;padding:5px 11px 1px;font-size:16px;margin-top:-5px}
.nt-hud .xp{width:120px;height:14px;border:2.5px solid var(--br);border-radius:999px;background:#fff;overflow:hidden;margin-top:-5px}.nt-hud .xp u{display:block;height:100%;background:linear-gradient(#9be06a,#5fb53a)}
.nt-hud small{font-size:13px;font-weight:600;color:var(--ink2)}.nt-hud .ss{font-size:17px}
.nt-hud button{border:2.5px solid var(--br);background:#fff;border-radius:999px;width:34px;height:34px;font-size:17px;cursor:pointer;margin-top:-5px;padding:0;line-height:30px}
.nt-bar{position:fixed;left:50%;bottom:70px;transform:translateX(-50%);z-index:31;display:flex;align-items:flex-end;gap:14px;color:var(--ink)}
.nt-bar[hidden]{display:none}.nt-bar .tb{display:flex;gap:12px;background:var(--cream);border:3px solid var(--br);border-radius:18px;box-shadow:0 6px 0 var(--br),0 12px 26px rgba(0,0,0,.22);padding:12px 12px 8px}
.nt-bar .sl{position:relative;width:64px;height:64px;border:3px solid var(--br);border-radius:16px;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:inset 0 -4px 0 #f1e3c6;cursor:pointer;padding:0;font:inherit;color:inherit;transition:transform .12s}
.nt-bar .sl svg{display:block;margin-top:-10px;width:32px;height:32px}
.nt-bar .sl b{position:absolute;left:-10px;right:-10px;bottom:2px;text-align:center;font-size:11px;font-weight:800;line-height:1;white-space:nowrap}
.nt-bar .sl kbd{position:absolute;left:-8px;top:-9px;width:22px;height:22px;border-radius:50%;background:var(--br);color:#fff;font:800 13px/24px "Baloo 2",Inter,sans-serif;text-align:center}
.nt-bar .sl .n{position:absolute;right:-8px;top:-9px;font-style:normal;background:#fff;border:2px solid var(--br);border-radius:999px;padding:2px 5px 0;font-size:11px;font-weight:800;line-height:1.1;color:#2563eb}
.nt-bar .sl.on{transform:translateY(-10px);border-color:#f0a800;background:#fff8d6;box-shadow:inset 0 -4px 0 #ffe9a0,0 0 0 4px var(--yel),0 10px 0 rgba(138,90,43,.35)}.nt-bar .sl.on kbd{background:#f0a800}
.nt-bar .bigs{display:flex;gap:10px}
.nt-bar .bb{height:66px;border:3px solid var(--br);border-radius:18px;box-shadow:0 6px 0 var(--br);padding:6px 18px 0 14px;display:flex;align-items:center;gap:6px;font:800 21px "Baloo 2",Inter,sans-serif;white-space:nowrap;line-height:1;margin-bottom:8px;cursor:pointer;color:var(--ink)}
.nt-bar .bb em{font-style:normal;font-size:25px;margin-top:-6px}.nt-bar .bb:active{transform:translateY(3px);box-shadow:0 3px 0 var(--br)}
.nt-bar .bb.blue{background:linear-gradient(#8fd4f5,#5ab4e6);color:#fff;text-shadow:0 2px 0 #2f7fb0}.nt-bar .bb.yel{background:linear-gradient(#ffe36a,#ffc93f)}.nt-bar .bb.grn{background:linear-gradient(#a6e27a,#6fbf4a);color:#fff;text-shadow:0 2px 0 #3f8f3a;font-size:16px;padding:6px 12px 0 10px}
.nt-seeds{position:fixed;left:50%;bottom:170px;transform:translateX(-50%);z-index:32;background:var(--cream);border:3px solid var(--br);border-radius:18px;padding:10px;display:flex;gap:8px;flex-wrap:wrap;max-width:min(660px,94vw);box-shadow:0 6px 0 var(--br),0 12px 26px rgba(0,0,0,.22);font-size:14px;font-weight:700;color:var(--ink)}
.nt-seed{border:2.5px solid #e7d3ac;border-radius:12px;background:#fff;padding:5px 10px 2px;cursor:pointer;font:inherit;color:inherit;text-align:left}.nt-seed.on{border-color:var(--green);background:#ecfccb}.nt-seed small{display:block;color:var(--ink2);font-weight:600;font-size:12px}
.nt-card{position:fixed;right:18px;top:50%;transform:translateY(-50%);z-index:60;width:min(420px,calc(100vw - 24px));max-height:min(600px,calc(100vh - 120px));overflow:auto;background:var(--cream);border:3px solid var(--br);border-radius:22px;box-shadow:0 8px 0 var(--br),0 24px 56px rgba(40,24,10,.4);font-size:15px;line-height:1.35;font-weight:600;color:var(--ink)}
.nt-card.mid{right:auto;left:50%;transform:translate(-50%,-50%);width:min(760px,calc(100vw - 24px))}
.nt-card.pop{right:auto;transform:none;width:310px;border-radius:18px}.nt-card.pop header{font-size:17px;padding:8px 46px 6px 14px;border-radius:15px 15px 0 0}.nt-card.pop .x{width:30px;height:30px;top:6px;right:8px;font-size:14px;line-height:22px}.nt-card.pop .nt-body{padding:6px 12px 10px}.nt-card.pop .nt-row{font-size:14px;font-weight:700}.nt-card.pop .nt-row b{color:#1d6db0}
.nt-hud button.home{width:auto;height:34px;padding:3px 12px 0;background:linear-gradient(#ffe36a,#ffc93f);font:800 16px "Baloo 2",Inter,sans-serif;white-space:nowrap}
.nt-near{position:fixed;z-index:45;pointer-events:none;transform:translate(-50%,-100%);white-space:nowrap;font:800 15px "Baloo 2",Inter,sans-serif;color:#4a2e1a;background:#fff7e6;border:3px solid #8a5a2b;border-radius:999px;box-shadow:0 4px 0 #8a5a2b;padding:4px 14px 1px}.nt-near.g{background:#d9f7c4;border-color:#3f8f3a;box-shadow:0 4px 0 #3f8f3a}.nt-near[hidden]{display:none}
.nt-card.pop header.c{font-size:19px;padding:8px 46px 6px 14px}.nt-card.pop header.c small{font-size:12px}
.nt-card.pop.bed{width:300px}.nt-card.pop.bed header{font-size:19px}.nt-card.pop.bed .nt-body{display:flex;flex-direction:column;gap:9px;padding:10px 12px 14px}
.nt-act{display:flex;align-items:center;gap:10px;border:3px solid var(--br);border-radius:18px;padding:6px 12px 4px 7px;cursor:pointer;text-align:left;font-family:inherit;box-shadow:0 4px 0 var(--br);color:#fff;text-shadow:0 1px 0 rgba(0,0,0,.25)}
.nt-act em{font-style:normal;width:36px;height:36px;border-radius:50%;background:#fff;border:2.5px solid var(--br);display:flex;align-items:center;justify-content:center;font-size:19px;flex:none;text-shadow:none}
.nt-act span{font-size:12px;font-weight:700;line-height:1.15}.nt-act b{display:block;font-size:18px;font-weight:800}
.nt-act.r{background:linear-gradient(#ff9a8a,#e8563f)}.nt-float.long{font-size:17px;white-space:nowrap;background:#f0ffe4;border:2.5px solid #3f8f3a;border-radius:999px;padding:4px 14px 1px;box-shadow:0 3px 0 #3f8f3a;text-shadow:none;animation-name:ntLong;animation-timing-function:linear}@keyframes ntLong{0%{opacity:0;transform:translate(-50%,-30%)}12%{opacity:1;transform:translate(-50%,-80%)}80%{opacity:1;transform:translate(-50%,-110%)}100%{opacity:0;transform:translate(-50%,-140%)}}
.nt-act.g{background:linear-gradient(#8fdc5f,#5fb53a)}.nt-act.b{background:linear-gradient(#8fd4f5,#3b9be8)}.nt-act.y{background:linear-gradient(#ffe36a,#ffc93f);color:var(--ink);text-shadow:none}.nt-act.o{background:linear-gradient(#ffd08a,#ff9f3a)}.nt-act.w{background:linear-gradient(#f4ecdc,#ddcfb4);color:var(--ink);text-shadow:none}
.nt-act[disabled]{background:#f2ece0;color:#a8977c;text-shadow:none;border-color:#d8c8a8;box-shadow:0 3px 0 #d8c8a8;cursor:default}.nt-act[disabled] em{filter:grayscale(1);opacity:.6;border-color:#d8c8a8}
.nt-help{display:flex;align-items:center;justify-content:space-between;width:100%;height:44px;border:3px solid var(--br);border-radius:999px;padding:3px 8px 0 16px;margin:4px 0 6px;font:800 16px "Baloo 2",Inter,sans-serif;cursor:pointer;box-shadow:0 4px 0 var(--br)}
.nt-help i{font-style:normal;background:#fff;color:var(--ink);border:2px solid var(--br);border-radius:999px;padding:1px 10px 0;font-size:14px}
.nt-help.b{background:linear-gradient(#8fd4f5,#3b9be8);color:#fff;text-shadow:0 1px 0 rgba(0,0,0,.25)}.nt-help.y{background:linear-gradient(#ffe36a,#ffc93f);color:var(--ink)}.nt-help[disabled]{opacity:.5;cursor:default}
.nt-cd{margin-top:4px;font-size:14px;font-weight:700;line-height:1.45}.nt-cd b{font-variant-numeric:tabular-nums;color:#16a34a}.nt-cd div+div b{color:#2563eb}
.nt-help-n{text-align:center;font-size:12px;font-weight:700;color:var(--ink2)}
.nt-card.nt-seedpick{position:fixed;z-index:61;width:460px;transform:none;right:auto;max-height:calc(100vh - 110px);overflow:hidden;display:flex;flex-direction:column}.nt-seedpick header{font-size:20px;padding:10px 14px 6px;flex:none}.nt-seedpick header .shop{margin-left:auto;font:800 14px/1 "Baloo 2",Inter,sans-serif;background:#e9f3ff;color:#2f6fa8;border:2.5px solid #9cc7f0;border-radius:999px;padding:6px 12px 3px;cursor:pointer;text-shadow:none}.nt-seedpick header .shop:hover{background:#fff}
/* khung Chọn hạt luôn vừa khung nhìn (chừa Dock); lưới hạt cuộn bên trong, chân khung (nút Gieo) luôn thấy */
.nt-seedpick>.nt-body{flex:1;min-height:0;display:flex;flex-direction:column}.nt-seedpick .nt-seedgrid{flex:1;min-height:0;overflow-y:auto;padding:10px 4px 4px;margin:0 -4px}.nt-seedpick .nt-sdfoot{flex:none}
.nt-seedgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:9px}
.nt-sd{position:relative;border:3px solid var(--br);border-radius:14px;background:#fff;padding:12px 4px 6px;font-family:inherit;color:var(--ink);cursor:pointer;display:flex;flex-direction:column;align-items:center;line-height:1.1;box-shadow:0 3px 0 var(--br)}
.nt-sd i{position:absolute;top:-10px;right:6px;font-style:normal;font-size:11px;font-weight:800;background:#ffd23f;border:2px solid var(--br);border-radius:999px;padding:1px 7px 0}
.nt-sd em{font-style:normal;font-size:26px}.nt-sd b{font-size:13px}.nt-sd span{font-size:12px;font-weight:700}.nt-sd big{font-size:20px;font-weight:800}.nt-sd small{font-size:10px;font-weight:700;color:var(--ink2)}
.nt-sd.cd{border-color:#e0a800;background:radial-gradient(circle at 50% 35%,#fffbe0,#fff1b0);box-shadow:0 0 0 2px #ffd84a,0 3px 0 #b98a00}.nt-sd.cd b{color:#9a6a00}.nt-sdhd{grid-column:1/-1;font-size:13px;font-weight:800;color:var(--ink2);margin:2px 2px -2px}.nt-hud button.lvg{width:auto;height:auto;display:flex;align-items:center;gap:10px;background:none;border:2.5px solid transparent;border-radius:14px;padding:3px 8px 1px;font:inherit;color:inherit;line-height:1;cursor:pointer}.nt-hud button.lvg:hover{border-color:#ffd23f;background:#fff8d8}.nt-hud button.lvg.has{border-color:#ffd23f}.nt-hud button.lvg .lv,.nt-hud button.lvg .xp{margin-top:0}.nt-hud .lvg .lv{position:relative}.nt-hud .lvg .rd{position:absolute;top:-5px;right:-5px;width:11px;height:11px;border-radius:50%;background:#ef4444;border:2px solid #fff}.nt-hud .lvg .gift{font-style:normal;font-size:20px;display:inline-block;animation:ntGift 2s ease-in-out infinite}@keyframes ntGift{0%,70%,100%{transform:none}80%{transform:translateY(-4px) rotate(-8deg)}90%{transform:translateY(-1px) rotate(6deg)}}
.nt-sd.on{border-color:#3f8f3a;box-shadow:0 0 0 3px #9be06a,0 3px 0 #3f8f3a;background:#f0ffe4}.nt-sd[disabled]{opacity:.5;cursor:default}.nt-sd.buy{border-style:dashed;justify-content:center;background:#fffaf0}
.nt-sdfoot{display:flex;align-items:center;gap:10px;margin-top:12px;padding-top:10px;border-top:2px dashed #e6cfa6;font-size:13px}.nt-sdfoot>div{flex:1}.nt-sdfoot small{color:#b45309;font-weight:700}
.nt-go.sm{font-size:20px;padding:10px 22px 7px;border-radius:16px}
.nt-shop{margin:-4px -6px 0}.nt-awn{display:flex;align-items:center;justify-content:center;position:relative;height:46px;margin-bottom:10px;background:repeating-linear-gradient(90deg,#e8563f 0 44px,#fff 44px 88px);border-radius:12px}
.nt-awn span{background:linear-gradient(#d9a066,#b07a45);color:#fff;font-size:20px;font-weight:800;border:3px solid var(--br);border-radius:12px;padding:4px 18px 1px;text-shadow:0 2px 0 rgba(0,0,0,.25)}.nt-awn b{position:absolute;right:10px;background:#fff;border:3px solid var(--br);border-radius:999px;padding:2px 12px 0;font-size:17px}
.nt-cols{display:flex;gap:14px;align-items:flex-start}.nt-cols section{flex:1;border:3px solid;border-radius:18px;padding:10px 12px 12px;min-width:0}
.nt-cols .sell{background:#f5f0ff;border-color:#8b5cf6}.nt-cols .buy{background:#eef6ff;border-color:#3b82f6}
.nt-cols h3{margin:0 0 10px;padding-bottom:6px;border-bottom:2px solid;font-size:21px;font-weight:800}.nt-cols h3 small{font-size:12px;font-weight:600;color:var(--ink2);margin-left:6px}
.nt-cols .sell h3{color:#6d28d9;border-color:#d8c8ff}.nt-cols .buy h3{color:#1d4ed8;border-color:#c4dafc}.nt-cols h4{margin:0 0 8px;font-size:14px;color:#1e3a8a}
.nt-grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.nt-grid4{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.nt-cols .sell{flex:0.85}.nt-cols .buy{flex:1.15}
.nt-it{position:relative;background:#fff;border:2.5px solid;border-radius:14px;padding:12px 6px 7px;display:flex;flex-direction:column;align-items:center;gap:1px;text-align:center;line-height:1.15}
.nt-it.s{border-color:#c4b5fd}.nt-it.m{border-color:#bfdbfe}.nt-it i{position:absolute;top:-10px;right:6px;font-style:normal;font-size:11px;font-weight:800;background:#fff;border:2px solid currentColor;border-radius:999px;padding:1px 7px 0}
.nt-it.s i{color:#6d28d9}.nt-it.m i{color:#1d4ed8}.nt-it em{font-style:normal;font-size:28px}.nt-it b{font-size:14px;font-weight:800}.nt-it small{font-size:11px;font-weight:600;color:var(--ink2)}.nt-it .pr{font-size:15px;font-weight:800;color:#6d28d9}.nt-it .pr small{color:var(--ink2)}
.nt-qrow{display:grid;grid-template-columns:26px 22px 26px 1fr;align-items:center;gap:4px;width:100%;margin-top:6px}.nt-qrow span{text-align:center;font-weight:800;font-size:16px}
.nt-qrow .q{width:26px;height:26px;border-radius:50%;border:2.5px solid var(--br);background:#fff;font:800 15px/1 "Baloo 2",Inter,sans-serif;cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center}
.nt-sell,.nt-sellall{border:0;border-radius:999px;background:linear-gradient(#a78bfa,#7c3aed);color:#fff;font:800 13px "Baloo 2",Inter,sans-serif;height:28px;cursor:pointer;box-shadow:0 3px 0 #5b21b6}.nt-sell[disabled],.nt-sellall[disabled]{background:#e9e3f7;color:#a596c8;box-shadow:none;cursor:default}
.nt-basket{display:flex;align-items:center;gap:10px;margin-top:12px;background:#fff;border:2.5px solid #c4b5fd;border-radius:14px;padding:8px 10px}.nt-basket>div{flex:1}.nt-basket small{display:block;color:var(--ink2);font-weight:700}.nt-basket b{font-size:19px}.nt-basket b span{color:#6d28d9}
.nt-sellall{height:44px;padding:0 20px;font-size:17px;border-radius:16px}
.nt-day{margin-top:10px;font-size:13px;font-weight:700;color:var(--ink2);display:flex;align-items:center;gap:8px}.nt-day u{flex:1;height:8px;border-radius:5px;background:#e9e3f7;overflow:hidden}.nt-day u i{display:block;height:100%;background:#8b5cf6}
.nt-it{transition:transform .12s}.nt-it.picked{border-width:3px}.nt-cols .sell .nt-it.s.picked{background:#d9c9ff!important;border-color:#7c3aed;box-shadow:0 4px 0 #6d28d9}.nt-cols .buy .nt-it.m.picked{background:#bcd7fd!important;border-color:#2563eb;box-shadow:0 4px 0 #1d4ed8} /* QA QA: nền đậm theo tông cột, thắng mọi luật nền khác */
.nt-x{position:absolute;top:-12px;left:6px;font:800 15px/1 Inter,system-ui,sans-serif;color:#fff;border-radius:999px;padding:4px 9px;border:2.5px solid #fff;box-shadow:0 2px 4px rgba(0,0,0,.25)}.nt-it.s .nt-x{background:#7c3aed}.nt-it.m .nt-x{background:#2563eb}
.nt-basket b{font-size:22px}
.nt-it .pr.b{color:#1d4ed8;font-size:15px;font-weight:800}.nt-qrow.b{grid-template-columns:24px 22px 24px 1fr}.nt-qrow.b .q{width:24px;height:24px}
.nt-it.off{background:#f1f1f1!important;border-color:#cfcfcf!important;filter:grayscale(1);opacity:.75}.nt-it.off .nt-chip{filter:none}.nt-qrow button[disabled],.nt-p10[disabled]{opacity:.45;cursor:default} /* Chợ: phân pet hết hàng */
.nt-hud .poop{font-size:20px;display:flex;align-items:center;gap:4px} /* số phân pet của mình cạnh 🪷 */
.nt-p10{border:0;border-radius:999px;background:#dbeafe;color:#1d4ed8;font:800 12px "Baloo 2",Inter,sans-serif;height:24px;cursor:pointer}
.nt-chip{margin-top:5px;border:2px solid #8a5a2b;border-radius:999px;background:#fff7e6;font:800 11px "Baloo 2",Inter,sans-serif;padding:2px 8px 0;cursor:pointer;color:#4a2e1a}
.nt-basket.b{border-color:#93c5fd;position:sticky;bottom:6px;z-index:2;box-shadow:0 -6px 16px rgba(30,64,175,.12)}.nt-cols .buy .nt-it{padding:9px 6px 6px}.nt-basket.b b span{color:#1d4ed8}
.nt-buyall{height:44px;padding:0 18px;border:0;border-radius:16px;background:linear-gradient(#60a5fa,#2563eb);color:#fff;font:800 16px "Baloo 2",Inter,sans-serif;cursor:pointer;box-shadow:0 3px 0 #1e40af;white-space:nowrap}.nt-buyall[disabled]{background:#dbe6f7;color:#64748b;box-shadow:none;cursor:default}
.nt-buy{margin-top:6px;border:0;border-radius:999px;background:linear-gradient(#60a5fa,#2563eb);color:#fff;font:800 13px "Baloo 2",Inter,sans-serif;padding:3px 14px 0;cursor:pointer;box-shadow:0 3px 0 #1e40af}.nt-buy[disabled]{background:#dbe6f7;color:#94a3b8;box-shadow:none;cursor:default}
.nt-empty{color:var(--ink2);font-weight:700;margin:8px 2px}.nt-note{margin:10px 0 0;font-size:12px;font-weight:700;color:#1e3a8a;border:2px dashed #bfdbfe;border-radius:12px;padding:6px 10px 4px}
.nt-tip.one{padding:5px 14px 3px;border-width:2.5px}.nt-tip.one span{font-size:14px;font-weight:700;color:var(--ink)}
.nt-badge{position:fixed;z-index:46;pointer-events:none;transform:translate(-50%,-100%);white-space:nowrap;font:800 13px "Baloo 2",Inter,sans-serif;color:#4a2e1a;background:#fff6c2;border:2.5px solid #f0a800;border-radius:999px;padding:3px 10px 1px;box-shadow:0 3px 0 #b77d00}.nt-badge[hidden]{display:none}
.nt-card.pop.nb{width:330px}
.nt-fx.drop.w{width:5px;height:9px;border-radius:50% 50% 50% 50%/60% 60% 40% 40%;background:#5ab4e6;box-shadow:0 0 3px #bfe6ff;animation-timing-function:cubic-bezier(.4,0,.9,.6)}
.nt-fx.ring.b{border-color:#5ab4e6;box-shadow:0 0 12px #5ab4e6}
.nt-fx.dust{width:7px;height:7px;border-radius:50%;background:#b08a5a;box-shadow:0 0 2px #e6d3a3;animation-name:ntDust;animation-timing-function:cubic-bezier(.2,.6,.5,1)}
@keyframes ntDust{0%{opacity:.95;transform:translate(-50%,-50%) scale(.6)}35%{transform:translate(calc(-50% + var(--dx) * .6),calc(-50% + var(--dy) * .2 - 22px)) scale(1.1)}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(.8)}}
.nt-vinfo{font-size:13px;font-weight:700;color:var(--ink);margin:2px 0 8px}.nt-vinfo b.g{color:#16a34a}.nt-vinfo b.o{color:#ea580c}
.nt-help.o{background:linear-gradient(#ffbe85,#f08a3c);color:#fff;text-shadow:0 1px 0 rgba(0,0,0,.25)}.nt-help.g{background:linear-gradient(#b5e48c,#5fb23a);color:#fff;text-shadow:0 1px 0 rgba(0,0,0,.25)}.nt-help-n.big{font-size:13px;padding:6px 0 2px}
.nt-lbls{position:fixed;left:0;top:0;z-index:3;pointer-events:none}.nt-lbls[hidden]{display:none}
.nt-lbl.m{background:#ffd2b0;border-color:#b0502a;color:#7a2e12;white-space:pre;text-align:center;line-height:1.15;border-radius:10px}.nt-lbl.x{background:#d8cfc4;border-color:#5a4a3a;color:#3a2e22}
.nt-lbl.n{display:flex;align-items:center;gap:4px;background:#e9f3ff;border-color:#2f6fa8;color:#1d4f80;padding-left:3px}.nt-lbl.n:before{content:"";width:13px;height:13px;border-radius:50%;background:conic-gradient(#3b9be8 var(--p,0%),#c9ddf2 0);box-shadow:inset 0 0 0 3px #e9f3ff}
.nt-card header.c.fr-mush{background:#b0502a;color:#fff;text-shadow:0 1px 0 rgba(0,0,0,.25)}.nt-card header.c.fr-rot{background:#5a4a3a;color:#fff;text-shadow:0 1px 0 rgba(0,0,0,.25)}.nt-card header.c.fr-rest{background:#a86a36;color:#fff;text-shadow:0 1px 0 rgba(0,0,0,.25)}.nt-card header.c.fr-ready{background:#3f8f3a;color:#fff;text-shadow:0 1px 0 rgba(0,0,0,.25)}
.nt-frl p{margin:0 0 3px;font-size:14px;font-weight:700;color:var(--ink)}.nt-frl p.o{color:#b0502a;font-weight:800}.nt-frl p.r{color:#5a4a3a;font-weight:800}.nt-frl p.b{color:#2f6fa8;font-weight:800}.nt-frl p.g{color:#2f7a2a;font-weight:800}.nt-frl b{font-variant-numeric:tabular-nums}
.nt-act.br{background:linear-gradient(#b07a4a,#8a5a2b)}.nt-act.br em{color:var(--ink);font-weight:800}
.nt-lbl{position:absolute;left:0;top:0;white-space:nowrap;font:800 12px/1 "Baloo 2",Inter,sans-serif;color:#4a2e1a;background:rgba(255,247,230,.9);border:1.5px solid #8a5a2b;border-radius:999px;padding:3px 7px 1px}
.nt-lbl.r{background:#ffe36a;border-color:#b77d00;white-space:pre;text-align:center;line-height:1.15;border-radius:10px}.nt-lbl.o{background:#ffb070;border-color:#b45309;white-space:pre;text-align:center;line-height:1.15;border-radius:10px}.nt-lbl.d{background:#ffd9d4;border-color:#d93a2b;color:#a1261a}.nt-lbl.g{background:#d9f7c4;border-color:#3f8f3a;color:#1f6b1a}
.nt-fx{position:fixed;z-index:47;pointer-events:none;transform:translate(-50%,-50%);animation-name:ntFx;animation-timing-function:cubic-bezier(.3,-0.3,.7,1);animation-fill-mode:both}
@keyframes ntFx{from{transform:translate(-50%,-50%)}to{transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy)))}}
.nt-fx.seed{width:7px;height:7px;border-radius:50%;background:#f5c542;box-shadow:0 0 6px #ffe36a}
.nt-fx.drop{font-size:14px}.nt-fx.drop.up{font-size:20px;animation-timing-function:ease-out}.nt-fx.float.pts{color:#16a34a;font-size:18px}.nt-fx.float.kg{color:#7a5536;font-size:12px;font-weight:700;white-space:nowrap;text-shadow:0 1px 0 #fff,0 0 4px #fff}
.nt-fx.float{font:800 16px "Baloo 2",Inter,sans-serif;color:#7a4f2c;text-shadow:0 1px 0 #fff,0 0 4px #fff;animation-timing-function:ease-out;animation-name:ntFxUp}
@keyframes ntFxUp{0%{opacity:0;transform:translate(-50%,-50%)}20%{opacity:1}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy)))}}
.nt-fx.ring{width:70px;height:40px;border-radius:50%;border:3px solid #7ee07a;box-shadow:0 0 14px #7ee07a;animation-name:ntRing}.nt-fx.ring.y{border-color:#ffd23f;box-shadow:0 0 14px #ffd23f}
@keyframes ntRing{from{opacity:1;transform:translate(-50%,-50%) scale(.4)}to{opacity:0;transform:translate(-50%,-50%) scale(1.4)}}
.nt-card.wide{width:min(1060px,calc(100vw - 24px));max-height:calc(100vh - 90px)}
.nt-card header{background:linear-gradient(#ff8a6a,#e8563f);color:#fff;padding:12px 56px 10px 18px;border-bottom:3px solid var(--br);border-radius:19px 19px 0 0;font-size:24px;font-weight:800;line-height:1.1;text-shadow:0 2px 0 rgba(0,0,0,.18);display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.nt-card header small{display:block;width:100%;font-size:14px;font-weight:700;opacity:.95;text-shadow:none}
.nt-card header.g{background:linear-gradient(#9be06a,#5fb53a)}.nt-card header.b{background:linear-gradient(#8fd4f5,#3b9be8)}.nt-card header.y{background:linear-gradient(#ffe36a,#ffc93f);color:var(--ink);text-shadow:none}
.nt-card header.c{background:#ffe9b8;color:var(--ink);text-shadow:none;font-size:30px;padding:14px 64px 10px 24px}
.nt-card header .pill{background:var(--green);color:#fff;border:3px solid var(--dgreen);border-radius:999px;padding:6px 14px 2px;font-size:18px;line-height:1;text-shadow:none}
.nt-card .x{position:absolute;right:12px;top:10px;width:38px;height:38px;border:3px solid var(--br);border-radius:50%;background:#fff;color:var(--ink);font:800 18px/30px "Baloo 2",Inter,sans-serif;cursor:pointer;padding:0}
.nt-body{padding:12px 16px 16px}.nt-row{display:flex;gap:10px;align-items:center;padding:7px 0;border-top:2px solid #f0e2c4}.nt-row:first-child{border-top:0}.nt-row .f{flex:1}.nt-row small{color:var(--ink2);font-weight:600}
.nt-btn{border:3px solid var(--br);border-radius:999px;padding:5px 16px 2px;font:800 15px "Baloo 2",Inter,sans-serif;cursor:pointer;background:linear-gradient(#ffe36a,#ffc93f);color:var(--ink);box-shadow:0 4px 0 var(--br)}
.nt-btn.g{background:linear-gradient(#9be06a,#5fb53a);color:#fff;text-shadow:0 1px 0 #3f8f3a}.nt-btn.b{background:linear-gradient(#8fd4f5,#3b9be8);color:#fff}.nt-btn.ghost{background:#fff;box-shadow:0 3px 0 var(--br)}.nt-btn.big{font-size:19px;padding:7px 26px 3px}
.nt-btn[disabled]{opacity:.45;cursor:default}
.nt-away-hd{font-size:13px;font-weight:800;color:var(--ink2);padding:0 0 4px}.nt-ev .f{line-height:1.45}.nt-who{color:#1d6db0}.nt-m{font-family:Inter,system-ui,sans-serif;font-weight:800}.nt-away-ft{justify-content:center}.nt-away-ft .nt-btn{font-size:14px;padding:4px 14px 1px}
.nt-tabs{display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap}.nt-tabs button{border:2.5px solid #e7d3ac;background:#fff;border-radius:999px;padding:4px 13px 1px;font:800 14px "Baloo 2",Inter,sans-serif;cursor:pointer;color:var(--ink)}.nt-tabs button.on{border-color:#f0a800;background:#fff6c2}
.nt-star{color:#f5a300;letter-spacing:-1px;font-size:18px}.nt-pill{display:inline-block;border:2px solid #9ad08a;border-radius:999px;padding:1px 9px 0;font-size:12px;font-weight:700;background:#ecfccb;color:#3f6212;margin:2px 3px 0 0}.nt-pill.no{background:#f4f1ea;color:#8a7a66;border-color:#e3d8c4}
.nt-hv{border:3px solid var(--br);border-radius:16px;background:#fff;padding:7px 12px 6px;margin-bottom:8px}.nt-hv.top{background:#fff6c2;border-color:#f0a800;box-shadow:0 0 0 3px #ffe36a}
.nt-hv .h1{display:flex;align-items:center;gap:6px;font-size:16px}.nt-hv .chip{background:var(--ink);color:#fff;border-radius:8px;padding:2px 7px 0;font-size:12px}.nt-hv small{color:var(--ink2)}.nt-hv em{margin-left:auto;font-style:normal;font-weight:800;color:#16a34a;font-size:19px}
.nt-total{display:flex;align-items:baseline;gap:8px;font-size:16px;font-weight:700;margin:6px 0}.nt-total b{font-size:38px;line-height:1;color:#16a34a}.nt-total span{margin-left:auto;font-size:14px;color:var(--ink2)}
.nt-acts{margin-top:10px;display:flex;gap:8px;flex-wrap:wrap}
.nt-card .cb{display:flex;gap:18px;padding:6px 6px 4px;align-items:stretch}
.nt-card .colL,.nt-card .colR{flex:1 1 0;min-width:0;font-size:14px;font-weight:600;line-height:1.25;color:var(--ink2)}
.nt-card .colL h4{font-size:19px;font-weight:800;color:var(--ink);margin:2px 0 12px}
.nt-card .colL p{display:flex;align-items:center;gap:12px;margin:0 0 14px}.nt-card .colL p b{display:block;font-size:17px;font-weight:800;color:var(--ink)}
.nt-card .k{flex:0 0 42px;height:42px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:18px;font-style:normal}
.nt-card .k.free{background:#e9ffd6;border:4px solid #2fbf3a;box-shadow:0 0 12px #35d14a}.nt-card .k.sug{background:#fff6c2;border:4px solid #f0a800;box-shadow:0 0 12px #ffc400}.nt-card .k.own{background:#a8d8ff;border:3px solid var(--br);outline:4px solid #c9a77c;outline-offset:-7px}
.nt-card .tip{margin-top:18px;background:#fff;border:2.5px dashed #d9b98a;border-radius:14px;padding:10px 12px 6px;font-size:14px}
.nt-card .mapw{flex:0 0 auto;line-height:0;border-radius:18px;box-shadow:0 5px 0 var(--br)}
.nt-map text{font-family:"Baloo 2",Inter,sans-serif;text-anchor:middle;font-weight:800}.nt-map .mn{font-size:19px}.nt-map .ms{font-size:12px;font-weight:700}.nt-map .mo{font-size:15px;fill:#4a2e1a}
.nt-map .mt2{font-size:12.5px;fill:#6a4424;font-weight:700}.nt-map .mv{font-size:15px;fill:#fff;paint-order:stroke;stroke:#4a2e1a;stroke-width:5px;stroke-linejoin:round}.nt-map .mg{font-size:12px;fill:#3f7a2f}
.nt-map .pl{cursor:pointer}.nt-map .pl:hover rect:first-child{stroke-width:6}.nt-map .pl.fr rect:first-child{animation:ntGlow 1.1s ease-in-out infinite alternate}
@keyframes ntGlow{from{opacity:.82}to{opacity:1}}
.nt-card .pick{background:#fff6c2;border:3px solid #f0a800;border-radius:18px;box-shadow:0 5px 0 #d99500;padding:12px 12px 8px;text-align:center;line-height:1.1;margin-top:2px}.nt-card .pick.plain{background:#fff;border-color:var(--br);box-shadow:0 5px 0 var(--br)}
.nt-card .pick em{display:block;font-style:normal;font-size:30px}.nt-card .pick b{display:block;font-size:28px;font-weight:800;color:var(--ink)}.nt-card .pick span{font-size:15px;font-weight:700;color:#8a5a00}
.nt-card .colR ul{list-style:none;margin:16px 0 0;padding:0}.nt-card .colR li{background:#fff;border:2.5px solid #ead3a8;border-radius:12px;padding:7px 11px 4px;margin-bottom:8px;font-size:15px;font-weight:700;color:var(--ink)}
.nt-card .cf{padding:6px 16px 4px;text-align:center}.nt-card .nt-claimsel{font-size:20px;font-weight:700;margin:4px 0 10px}.nt-card .nt-claimsel b{font-weight:800}.nt-card .nt-claimsel span{color:#b87a00;font-weight:800}
.nt-go{display:inline-block;background:linear-gradient(#8fdc5f,#5fb53a);color:#fff;text-shadow:0 2px 0 #3f8f3a;border:3px solid var(--dgreen);border-radius:20px;box-shadow:0 7px 0 var(--dgreen);font:800 27px "Baloo 2",Inter,sans-serif;line-height:1;padding:16px 60px 11px;white-space:nowrap;cursor:pointer}
.nt-go.y{background:linear-gradient(#ffe36a,#ffc93f);color:var(--ink);text-shadow:none;border-color:var(--br);box-shadow:0 7px 0 var(--br)}.nt-go[disabled]{filter:grayscale(.7);opacity:.6;cursor:default}
.nt-card .cf small{display:block;margin-top:16px;font-size:14px;font-weight:600;color:var(--ink2)}
.nt-tip{position:fixed;z-index:46;pointer-events:none;white-space:nowrap;background:var(--cream);border:3px solid var(--br);border-radius:999px;box-shadow:0 5px 0 var(--br),0 10px 24px rgba(0,0,0,.2);padding:5px 20px 3px 6px;display:flex;align-items:center;gap:9px;transform:translate(-50%,-100%);margin-top:-12px}
.nt-tip[hidden]{display:none}
.nt-tip i.wl{display:block;font-style:normal;font-size:14px;font-weight:800;margin-top:2px}.nt-tip i.wl.w{color:#1d6fb8}.nt-tip i.wl.d{color:#a1261a}.nt-tip i.wl small{display:block;font-size:12px;font-weight:700;color:var(--ink2)}
.nt-act.now{min-height:64px;box-shadow:0 5px 0 #1d5fa8,0 0 0 4px rgba(59,155,232,.35)}.nt-act.now b{font-size:21px}.nt-act.now em{width:42px;height:42px;font-size:23px}.nt-help-n.dry{color:#a1261a;font-size:14px;font-weight:800}
.nt-legend{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);width:max-content;z-index:44;display:flex;align-items:center;gap:14px;flex-wrap:wrap;justify-content:center;max-width:calc(100vw - 32px);box-sizing:border-box;background:var(--cream);border:3px solid var(--br);border-radius:18px;box-shadow:0 4px 0 var(--br);padding:7px 14px 5px;font-size:14px;font-weight:700;color:var(--ink);pointer-events:none;transition:opacity .4s}.nt-legend i{display:inline-block;width:18px;height:18px;border-radius:5px;vertical-align:-3px;margin-right:5px;border:1.5px solid rgba(0,0,0,.25)}.nt-legend.off{opacity:0}
.nt-tip em{font-style:normal;width:42px;height:42px;border-radius:50%;background:#ffe1ec;border:3px solid var(--br);display:flex;align-items:center;justify-content:center;font-size:22px;padding-top:2px}
.nt-tip span{font-size:14px;font-weight:600;color:var(--ink2);line-height:1.1}.nt-tip span b{display:block;font-size:18px;font-weight:800;color:var(--ink)}
.nt-tip:after{content:"";position:absolute;left:50%;bottom:-11px;margin-left:-8px;width:14px;height:14px;background:var(--cream);border-right:3px solid var(--br);border-bottom:3px solid var(--br);transform:rotate(45deg)}
.nt-float{position:fixed;z-index:47;pointer-events:none;font-size:24px;font-weight:800;color:#16a34a;text-shadow:0 2px 0 #fff,0 0 6px #fff;animation:ntRise 1.4s ease-out forwards;transform:translate(-50%,-50%)}
@keyframes ntRise{to{transform:translate(-50%,-160%);opacity:0}}
.nt-fly{position:fixed;z-index:48;pointer-events:none;font-size:30px;transform:translate(-50%,-50%);animation:ntFly 1.1s cubic-bezier(.5,-0.4,.7,1) both}
@keyframes ntFly{0%{transform:translate(-50%,-50%) scale(.6)}25%{transform:translate(calc(-50% + var(--dx) * .1),calc(-50% - 60px)) scale(1.25)}100%{transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(.5);opacity:.3}}
.nt-toast{position:fixed;left:50%;bottom:180px;transform:translateX(-50%);z-index:70;background:rgba(74,46,26,.94);color:#fff;border-radius:999px;padding:8px 18px 5px;font-size:16px;font-weight:700;box-shadow:0 8px 28px rgba(0,0,0,.3);display:flex;gap:10px;align-items:center}
.nt-toast.soft{background:rgba(255,247,230,.95);color:var(--ink2);font-size:14px;font-weight:600;box-shadow:0 4px 14px rgba(0,0,0,.15)}
.nt-toast button{border:0;border-radius:999px;padding:3px 12px 1px;font:800 14px "Baloo 2",Inter,sans-serif;cursor:pointer;background:var(--yel);color:var(--ink)}
.nt-side{position:fixed;left:14px;bottom:170px;z-index:31;display:flex;flex-direction:column;gap:8px}.nt-side button{border:3px solid var(--br);background:var(--cream);border-radius:14px;padding:5px 12px 2px;font:800 15px "Baloo 2",Inter,sans-serif;cursor:pointer;color:var(--ink);box-shadow:0 4px 0 var(--br);text-align:left}
.nt-dot{display:inline-block;min-width:16px;height:16px;border-radius:8px;background:#ef4444;color:#fff;font:800 10px/16px Inter,system-ui,sans-serif;text-align:center;margin-left:4px;padding:0 3px}
.nt-poopi{display:inline-block;width:1.1em;height:1.1em;vertical-align:-0.18em;flex:none}.nt-hud .poop .nt-poopi{margin-top:-5px}
.nt-q{display:flex;align-items:center;gap:4px}.nt-q button{width:26px;height:26px;border-radius:13px;border:2.5px solid var(--br);background:#fff;cursor:pointer;font-weight:800}
/* Thanh trên: "🪷 594 · 💩 3", số phân cam khi dưới 3 */
.nt-hud .dot{font-style:normal;color:var(--ink2);margin:-5px -4px 0}.nt-hud .poop{font-size:23px;cursor:default}.nt-hud .poop b{font-weight:800}.nt-hud .poop.low b{color:#b45309}
/* Khung "Gieo vào Luống N": 3 tầng, lưới 4 cột cuộn bên trong, thẻ ~96 px không giá; bấm thẻ = gieo */
.nt-card.nt-seedpick{display:flex;flex-direction:column;overflow:hidden}.nt-seedpick>.nt-body{padding:4px 12px 8px}
.nt-seedpick .nt-seedgrid{padding:12px 6px 6px;margin:0 -6px;scrollbar-width:thin;scrollbar-color:#e6cfa6 transparent}.nt-seedpick .nt-seedgrid::-webkit-scrollbar{width:6px}.nt-seedpick .nt-seedgrid::-webkit-scrollbar-thumb{background:#e6cfa6;border-radius:3px}
.nt-seedpick header .shop{background:linear-gradient(#ffe36a,#ffc93f);color:var(--ink);border:2.5px solid var(--br);height:34px;font-size:15px;padding:4px 12px 0}.nt-seedpick header .shop:hover{background:linear-gradient(#fff08a,#ffd35f)}
.nt-sd{height:96px;padding:12px 4px 4px;justify-content:center;transition:transform .1s,border-color .1s}.nt-sd em{font-size:24px}.nt-sd small{font-size:11px}
.nt-sd:not(.off):hover{border-color:#3f8f3a;box-shadow:0 0 0 2px #9be06a,0 3px 0 #3f8f3a;transform:translateY(-2px)}.nt-sd.off{opacity:.5;background:#f6f1e7}.nt-sd.off i{background:#e9e1d1}
.nt-seedpick .nt-sdfoot{justify-content:center;margin-top:6px;padding-top:7px;font-weight:700;color:var(--ink2)}.nt-sdfoot a{color:#2563eb;font-weight:800;cursor:pointer}
/* Chợ làm lại: nút chỉ "Bán" / "Mua" (rộng 96 px), số ở bộ đếm, tổng tiền dòng nhỏ dưới bộ đếm, thiếu tiền chữ đỏ */
.nt-awn.g{background:repeating-linear-gradient(90deg,#4f8a3c 0 44px,#fff 44px 88px)}.nt-awn.g span{background:linear-gradient(#7cbf5a,#4f8a3c)}
.nt-cols .sell{flex:0.9}.nt-cols .buy{flex:1.1}.nt-cols .buy.focus{box-shadow:0 0 0 4px #93c5fd} /* Chợ phiên: Bán trái · Mua phải */
.nt-sellhd{display:flex;align-items:center;gap:10px;margin-bottom:10px;font-weight:700;color:var(--ink2)}.nt-sellhd b{color:#6d28d9;font-size:17px}
.nt-sellall{background:#fff;color:#6d28d9;border:2.5px solid #7c3aed;box-shadow:0 3px 0 #7c3aed;height:40px;width:110px;padding:0;font-size:16px}.nt-sellall[disabled]{border-color:#d8c8ff}
.nt-srs{display:flex;flex-direction:column;gap:8px}
.nt-sr{display:flex;align-items:center;gap:10px;background:#fff;border:2.5px solid #c4b5fd;border-radius:14px;padding:6px 10px}.nt-sr>em{font-style:normal;font-size:30px;width:36px;text-align:center}.nt-sr .f{flex:1;min-width:0;line-height:1.15}.nt-sr .f b{display:block;font-size:17px}.nt-sr .f small{font-size:12px;font-weight:600;color:var(--ink2)}.nt-sr .f u{text-decoration:none;color:#b45309;font-weight:700}
.nt-ctr{display:flex;flex-direction:column;align-items:center;gap:2px}.nt-ctr small[data-t]{font-size:12px;font-weight:700;color:var(--ink2);white-space:nowrap}.nt-ctr small.bad{color:#dc2626}
.nt-q3{display:flex;align-items:center;gap:4px}.nt-q3 .q{width:28px;height:28px;border-radius:50%;border:2.5px solid var(--br);background:#fff;font:800 16px/1 "Baloo 2",Inter,sans-serif;cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center}
.nt-q3 input{width:44px;height:28px;border:2px solid #e6cfa6;border-radius:8px;text-align:center;font:800 16px "Baloo 2",Inter,sans-serif;color:var(--ink);background:#fff;padding:0;-moz-appearance:textfield}.nt-q3 input::-webkit-inner-spin-button,.nt-q3 input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
.nt-q3 [disabled]{opacity:.45;cursor:default}.nt-q3 .nt-p10{height:24px;padding:0 7px}
.nt-sr .nt-sell{width:96px;height:40px;border-radius:14px;font-size:17px;flex:none}
.nt-buy{display:block;width:96px;height:36px;margin:6px auto 0;padding:0;border-radius:14px;font-size:16px}
.nt-it .pr.s{color:#6d28d9;font-size:12px;font-weight:700}.nt-it .pr b{font-weight:800}.nt-it .hr{font-size:13px;font-weight:700}.nt-it .hr big{font-size:20px;font-weight:800}
.nt-it .nt-out{display:inline-block;margin:3px 0 1px;background:#6b6b6b;color:#fff;border-radius:999px;padding:2px 10px 0;font-size:12px;font-weight:800}.nt-it small.warn{color:#b45309;font-weight:700}
.nt-it.off{filter:none}.nt-it.off>em,.nt-it.off .pr{filter:grayscale(1);color:#888}.nt-it.off .nt-chip{border-color:#3f8f3a;background:#ecfccb;opacity:1}
.nt-mua{background:#eef6ff;border:3px solid #3b82f6;border-radius:18px;padding:10px 12px 12px}.nt-mua h3{margin:0 0 12px;padding-bottom:6px;border-bottom:2px solid #c4dafc;font-size:21px;font-weight:800;color:#1d4ed8}.nt-mua h3 small{font-size:12px;font-weight:600;color:var(--ink2);margin-left:6px}
.nt-mua .nt-grid4{grid-template-columns:repeat(4,1fr);gap:12px}.nt-mua .nt-it{padding:12px 6px 8px}
/* Chợ phiên vừa khung: thẻ rộng không cuộn ngang, hai cột chia đều, lưới thẻ Mua tự xếp theo bề rộng cột, không tràn */
.nt-card.wide{overflow-x:hidden}.nt-card.wide header{justify-content:flex-start;text-align:left}.nt-shop{margin:-4px 0 0;min-width:0}
.nt-cols{align-items:stretch;min-width:0}.nt-cols>section{flex:1 1 0!important;min-width:0}
.nt-cols .buy .nt-grid4,.nt-cols .sell .nt-grid4,.nt-mua .nt-grid4{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}.nt-it{min-width:0}.nt-it b{max-width:100%;overflow-wrap:anywhere}
.nt-q3{flex-wrap:wrap;justify-content:center;row-gap:4px}.nt-sr{flex-wrap:wrap}.nt-sr .f{min-width:110px}
.nt-sellall.go{background:linear-gradient(#a78bfa,#7c3aed);color:#fff;border:0;box-shadow:0 3px 0 #5b21b6;width:auto;padding:0 18px;height:44px}.nt-sellall.go[disabled]{background:#e9e3f7;color:#a596c8;box-shadow:none}.nt-basket small.bad{color:#dc2626;font-weight:800} /* giỏ bán / mua Chợ phiên */
/* Giỏ dính đầu cột + thẻ theo mẫu chủ sản phẩm (13/11): "Đang có N" · icon · "Tên - giá công đức" · − n + · đường kẻ · dòng thông tin */
.nt-basket.top{position:sticky;top:0;bottom:auto;margin:0 0 12px;z-index:3;box-shadow:0 6px 14px rgba(40,24,10,.12)}.nt-basket.top{border-width:3px}.nt-basket.top b{font-size:22px;color:var(--ink)}.nt-basket.top button[data-sgo],.nt-basket.top .nt-buyall{height:48px;border-radius:18px;padding:0 22px;font-size:17px} /* khớp ảnh chủ sản phẩm 45–46: chữ đậm 22 px, viền màu cột, nút phải cùng hàng */
.nt-link{display:block;border:0;background:none;padding:0;margin:-6px 0 10px 4px;font:800 13px "Baloo 2",Inter,sans-serif;color:#7c3aed;text-decoration:underline;cursor:pointer}
.nt-cols .nt-it>em{height:34px;line-height:34px;display:flex;align-items:center;justify-content:center}.nt-cols .nt-it>b{height:2.5em;display:flex;align-items:center;justify-content:center;overflow:hidden}.nt-cols .nt-it .nt-ctr{height:30px}.nt-cols .sell .nt-it,.nt-cols .buy .nt-it{padding:12px 6px 8px} /* khối icon + tên + bộ đếm cao cố định ⇒ đường kẻ và dòng dưới cùng vị trí trên mọi thẻ */
.nt-it hr{width:88%;border:0;border-top:1.5px solid #e2e8f0;margin:6px 0 3px}.nt-it small.inf{font-size:12px;font-weight:700;color:var(--ink2)}.nt-it>b{font-size:14px;line-height:1.2;margin-top:2px}.nt-it .nt-ctr{margin-top:6px}
.nt-it.s i{background:#fff}.nt-it.m i,.nt-it.s i{white-space:nowrap}
.nt-basket.top{justify-content:flex-end;gap:12px}.nt-basket.top>div{flex:0 1 auto;text-align:right}.nt-basket.top>div small{text-align:right}.nt-basket.top .nt-link{margin:0 auto 0 0;font-size:15px} /* tổng giỏ sát nút (cụm căn phải, cách 12 px), "Bán hết" ở mép trái, "thiếu N 🪷" ngay dưới tổng */
.nt-mtab{margin:0 0 10px;gap:10px}.nt-mtab button{font-size:18px;padding:7px 22px 4px;border-width:3px}.nt-mtab button.on{background:#fff6c2;border-color:#f0a800;box-shadow:0 3px 0 #d99500}.nt-cols.one>section[hidden]{display:none}.nt-cols.one .nt-grid4{grid-template-columns:repeat(auto-fill,minmax(160px,1fr))} /* Chợ phiên 2 tab */
/* Chợ phiên khung cố định cỡ (ảnh 39c): cao min(760px, 100vh − 80px) mọi tab; hàng tab, tiêu đề, thanh giỏ đứng yên; chỉ lưới thẻ cuộn; ít thẻ thì để trống */
.nt-card.nt-fixed{height:min(760px,calc(100vh - 80px));max-height:none;display:flex;flex-direction:column;overflow:hidden}.nt-fixed>header{flex:none}.nt-fixed>.nt-body{flex:1;min-height:0;display:flex;flex-direction:column}
.nt-fixed>.nt-body>div{flex:1;min-height:0;display:flex;flex-direction:column}.nt-fixed .nt-shop{flex:1;min-height:0;display:flex;flex-direction:column}.nt-fixed .nt-awn,.nt-fixed .nt-mtab{flex:none}
.nt-fixed .nt-cols{flex:1;min-height:0}.nt-fixed .nt-cols>section:not([hidden]){display:flex;flex-direction:column;min-height:0}.nt-fixed .nt-cols>section>*{flex:none}
.nt-fixed .nt-cols>section>.nt-grid4{flex:1 1 0;min-height:0;overflow-y:auto;align-content:start;padding:12px 4px 6px;margin:0 -4px}.nt-fixed .nt-basket.top{position:static;margin-bottom:0}
.nt-mtab button{flex:1}.nt-mtab button[data-mt=sell].on{background:#8b5cf6;border-color:#7c3aed;color:#fff;box-shadow:0 3px 0 #5b21b6}.nt-mtab button[data-mt=buy].on{background:#3b82f6;border-color:#2563eb;color:#fff;box-shadow:0 3px 0 #1d4ed8}
/* 🎁 chip Cửa hàng đặc biệt */
.nt-cols h3{display:flex;align-items:center;gap:6px}.nt-special{margin-left:auto;position:relative;overflow:hidden;height:32px;border:2px solid #f2c24b;background:#fff7e0;border-radius:999px;padding:2px 14px 0;font:800 13px "Baloo 2",Inter,sans-serif;color:#4a2e1a;cursor:pointer;white-space:nowrap}
.nt-special b{color:#ea580c;font-size:15px}.nt-special.open{background:linear-gradient(#ffe36a,#ffc93f);border-color:#b77d00;box-shadow:0 3px 0 #b77d00}
.nt-special:before{content:"";position:absolute;top:0;bottom:0;width:30px;left:-40px;background:linear-gradient(90deg,transparent,rgba(255,255,255,.85),transparent);transform:skewX(-20deg);animation:ntShine 6s ease-in-out infinite}@keyframes ntShine{0%,85%{left:-40px}100%{left:110%}}
.nt-special .bub{display:none;position:fixed;transform:translate(-30%,34px);background:#fff7e0;border:2px solid #f2c24b;border-radius:12px;padding:4px 12px 2px;font-size:13px;z-index:70;box-shadow:0 4px 10px rgba(0,0,0,.15)}.nt-special:hover .bub,.nt-special.show .bub{display:block}
/* 🤖 Bảng Thuê Win bản 2 (đã duyệt: ba trạng thái (chưa thuê · đang thuê · không thuê được) CÙNG cỡ cố định; vùng giữa cuộn khi hết chỗ, chân thẻ (giá + nút cam) dính đáy */
.nt-card.mid.nt-winc{width:min(500px,calc(100vw - 24px));height:min(540px,calc(100vh - 100px));max-height:none;overflow:hidden;display:flex;flex-direction:column}
.nt-winc>header{flex:none}.nt-winc>.nt-body{flex:1;min-height:0;display:flex;flex-direction:column;padding:0}.nt-winc>.nt-body>div{flex:1;min-height:0;display:flex;flex-direction:column}
.nt-card header.w{flex-wrap:nowrap;gap:12px;padding:12px 56px 10px 16px}.nt-card header.w em{font-style:normal;flex:none;width:56px;height:56px;border-radius:50%;background:#dff4f3;border:3px solid #5aa8a0;display:grid;place-items:center;font-size:32px;line-height:1;text-shadow:none}.nt-card header.w b{display:block;font-size:24px;line-height:1.05}.nt-card header.w small{display:block;width:auto;margin-top:2px;font-size:15px}
.nt-wbody{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:12px 14px 4px}
.nt-wbody .wst{border-radius:16px;padding:8px 12px 6px;font-weight:800;font-size:17px;line-height:1.25;display:flex;align-items:center;gap:8px;min-height:48px}
.nt-wbody .wst.idle{background:#eef7ff;border:2.5px solid #9cc7f0;color:#2f6fa8}.nt-wbody .wst.on{background:#e3f6e8;border:2.5px solid #3f8f3a;color:#2f6a2a}.nt-wbody .wst.on b{font-size:20px}.nt-wbody .wst small{font-size:13px;font-weight:700;flex:none}
.nt-wbody .bar{flex:1;min-width:30px;height:14px;border-radius:7px;background:#fff;border:2px solid #3f8f3a;overflow:hidden;position:relative}.nt-wbody .bar u{display:block;height:100%;background:linear-gradient(#9be06a,#5fb53a)}.nt-wbody .bar i{position:absolute;top:-2px;bottom:-2px;width:2px;background:#3f8f3a}
.nt-card .wal{border-radius:16px;padding:8px 12px 6px;background:#fdecea;border:3px solid #e8413a;color:#b3261e;font-weight:800;font-size:16px;line-height:1.3;min-height:48px;display:flex;align-items:center}.nt-wbody>.wal{margin:0}.nt-wft>.wal{margin:0 14px 8px;font-size:14px;min-height:0}
.nt-wbody .wsec{margin:12px 0 0;font-weight:800;font-size:16px;color:var(--ink2)}
.nt-wjobs{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:6px}.nt-wjobs .j{background:#fff;border:2.5px solid #e6cfa6;border-radius:16px;padding:9px 10px;display:flex;gap:10px;align-items:center;min-width:0}
.nt-wjobs .j>em{font-style:normal;font-size:28px;width:44px;height:44px;border-radius:12px;display:grid;place-items:center;flex:none;line-height:1}.nt-wjobs .j>div{min-width:0}.nt-wjobs b{display:block;font-size:18px;line-height:1.1}.nt-wjobs span{display:block;font-size:13px;font-weight:700;color:var(--ink2);line-height:1.2}
.nt-wno{margin-top:10px;display:flex;gap:6px 8px;flex-wrap:wrap;align-items:center;font-size:13px;font-weight:800;color:#8a7d66}.nt-wno span{background:#f1ece2;border:2px solid #d8cdb8;border-radius:999px;padding:3px 10px 1px;white-space:nowrap}
.nt-wft{flex:none;padding:12px 0 14px;border-top:3px dashed #e6cfa6}.nt-wft .wrow{display:flex;align-items:center;gap:14px;padding:0 14px}
.nt-wft .pr{font-size:14px;font-weight:700;color:var(--ink2);line-height:1.25}.nt-wft .pr b{display:block;font-size:21px;color:var(--ink);white-space:nowrap}
.nt-wgo{margin-left:auto;min-height:52px;border-radius:16px;padding:10px 20px 6px;font:800 21px "Baloo 2",Inter,sans-serif;white-space:nowrap;text-align:center;cursor:pointer;background:linear-gradient(#ffd56a,#f5a623);border:3px solid #b07a00;color:#5a3410;box-shadow:0 5px 0 #b07a00}.nt-wgo:active{transform:translateY(2px);box-shadow:0 3px 0 #b07a00}
.nt-wgo:disabled{background:#e7e2d8;border-color:#b9ad98;color:#8a7d66;box-shadow:0 5px 0 #b9ad98;cursor:not-allowed;transform:none}
.nt-trade{display:flex;gap:12px;margin:4px 0 10px}.nt-trade button{flex:1;display:flex;align-items:center;gap:12px;border:3px solid var(--br);border-radius:18px;padding:10px 14px 8px;background:linear-gradient(#ff9a8a,#e8563f);color:#fff;font-family:inherit;text-align:left;cursor:pointer;box-shadow:0 4px 0 var(--br)}.nt-trade button.g{background:linear-gradient(#8fdc5f,#4f8a3c)}
.nt-trade em{font-style:normal;font-size:30px}.nt-trade span{font-size:13px;font-weight:700;line-height:1.2}.nt-trade b{display:block;font-size:20px}
/* 📱 Điện thoại dọc (~390 × 844): chỉ trong media query này, máy tính giữ nguyên. Lề 16 px, nút chạm ≥ 44 px, chữ ≥ 12 px
   HUD MỘT hàng dưới hàng nút khu (styles.css cùng mốc: topbar 8–60, nút khu MỘT hàng cuộn ngang 64–114, HUD một hàng 120–178, CS-20261114-01); mọi khung là tấm đáy chừa phía trên tới hết HUD (188 px), cuộn bên trong. */
@media (max-width:600px) and (orientation:portrait){
.nt-hud{left:16px;left:max(16px,env(safe-area-inset-left,0px));right:16px;right:max(16px,env(safe-area-inset-right,0px));top:120px;height:auto;flex-wrap:wrap;white-space:nowrap;row-gap:4px;column-gap:6px;padding:4px 6px 4px 8px;font-size:15px;border-radius:16px;box-shadow:0 4px 0 var(--br),0 8px 18px rgba(0,0,0,.18)}
.nt-hud>*{white-space:nowrap;margin-top:0!important;flex:none}.nt-hud .sep,.nt-hud .dot,.nt-hud small,.nt-hud .ss{display:none}.nt-hud .coin,.nt-hud .poop{font-size:17px}.nt-hud .coin em{font-size:17px}.nt-hud .poop b{font-size:17px}.nt-hud .coin{gap:3px}
.nt-hud button{width:44px;height:44px;font-size:20px;line-height:40px}.nt-hud button.home{height:44px;padding:3px 10px 0;font-size:14px}
.nt-hud .xp{flex:1 1 20px;min-width:20px;width:auto;height:12px}.nt-hud .lv{font-size:13px;padding:5px 8px 1px}
.nt-hud button[data-a=rank]{margin-left:auto!important}
/* CS-20261115-02 (iPhone): HUD MỘT hàng không tràn mép (360–430): "🏡 1" (bỏ chữ "Ruộng"), cụm Cấp + thanh XP co giãn nhận chỗ còn lại (thanh ≥ 14 px, chữ XP ẩn sẵn), 🏆 sát lề phải; hết chỗ (số 🪷 / phân dài) thì cụm Cấp tự xuống hàng 2 trọn bề ngang, không bao giờ cắt */
.nt-hud button.home{padding:3px 9px 0;min-width:44px}.nt-hud button.home .hw{display:none}
.nt-hud button[data-a=rank]{flex:none}
.nt-hud button.lvg{flex:1 1 124px;min-width:0;width:auto;height:44px;gap:6px;padding:0 4px 0 2px;box-sizing:border-box}.nt-hud button.lvg .xp{flex:1 1 14px;min-width:14px;width:auto}.nt-hud button.lvg .lv{flex:none}.nt-hud button.lvg .gift{flex:none;font-size:20px}
.nt-card,.nt-card.mid,.nt-card.wide,.nt-card.pop,.nt-card.nt-seedpick{left:16px!important;right:16px!important;top:auto!important;bottom:12px!important;transform:none!important;width:auto!important;max-width:none;max-height:calc(100vh - 188px)!important;max-height:calc(100dvh - 188px)!important;border-radius:20px;overscroll-behavior:contain}
.nt-card.pop{max-height:min(62vh,calc(100vh - 188px))!important;max-height:min(62dvh,calc(100dvh - 188px))!important}
.nt-card.wide{max-height:calc(100vh - 124px)!important;max-height:calc(100dvh - 124px)!important}.nt-card.nt-fixed{height:calc(100vh - 124px);height:calc(100dvh - 124px)} /* khung rộng (Chợ phiên, Nhận ruộng, Tiệm): được cao hơn, phủ HUD (số 🪷 đã có trên mái chợ / tiệm) */
.nt-card header{font-size:20px;padding:10px 60px 8px 14px;gap:8px;border-radius:17px 17px 0 0}.nt-card header small{font-size:13px}
.nt-card header.c,.nt-card.pop header.c{font-size:20px;padding:10px 60px 8px 14px}.nt-card header .pill{font-size:14px;padding:5px 10px 2px}
.nt-card .x,.nt-card.pop .x{width:44px;height:44px;top:6px;right:8px;font-size:18px;line-height:38px}
.nt-body{padding:10px 12px 14px}.nt-card.pop .nt-body{padding:8px 12px 12px}
.nt-btn{min-height:44px;font-size:16px}.nt-tabs{gap:6px}.nt-tabs button{min-height:44px;padding:4px 10px 1px;font-size:14px}.nt-mtab button{font-size:17px;padding:6px 10px 3px}
.nt-act{min-height:56px}.nt-act span{font-size:13px}.nt-help{height:48px}
.nt-go{font-size:21px;padding:13px 24px 9px;white-space:normal;max-width:100%}.nt-go.sm{font-size:18px}
.nt-card .cb{flex-direction:column;gap:12px;padding:4px 0}.nt-card .mapw{order:-2;width:100%}.nt-card .colR{order:-1}.nt-map{width:100%;height:auto}
.nt-card .colL h4{font-size:17px;margin:0 0 8px}.nt-card .colL p{margin:0 0 8px}.nt-card .tip{margin-top:8px}.nt-card .colR ul{margin-top:10px}.nt-card .nt-claimsel{font-size:17px}.nt-card .cf small{font-size:13px;margin-top:10px}
.nt-seedgrid{grid-template-columns:repeat(3,1fr)}.nt-sd small,.nt-sd i{font-size:12px}.nt-seedpick header .shop{height:40px}
.nt-cols{flex-direction:column}.nt-cols h3{font-size:18px;flex-wrap:wrap}.nt-mua h3{font-size:18px}
.nt-cols .buy .nt-grid4,.nt-cols .sell .nt-grid4,.nt-mua .nt-grid4,.nt-cols.one .nt-grid4{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.nt-grid3{grid-template-columns:repeat(2,minmax(0,1fr))}
.nt-it small,.nt-it i,.nt-it small.inf,.nt-it .pr.s,.nt-sr .f small,.nt-ctr small[data-t],.nt-day,.nt-note,.nt-help-n{font-size:12px}
.nt-q3{gap:2px;flex-wrap:nowrap}.nt-q3 .q,.nt-qrow .q,.nt-qrow.b .q,.nt-q button{width:44px;height:44px;font-size:20px;flex:none}.nt-q3 input{width:34px;height:44px;flex:none}
.nt-cols .nt-it .nt-ctr{height:auto}.nt-cols .sell .nt-it,.nt-cols .buy .nt-it,.nt-mua .nt-it{padding:12px 4px 8px}.nt-it>b{font-size:13px}.nt-q3 .nt-p10,.nt-p10{height:36px;min-width:44px;font-size:13px}
.nt-qrow,.nt-qrow.b{grid-template-columns:44px 26px 44px 1fr}
.nt-sell,.nt-sr .nt-sell,.nt-buy,.nt-sellall{height:44px;min-height:44px}.nt-buy{width:100%;max-width:140px}.nt-chip{font-size:13px;padding:6px 10px 3px;min-height:34px}
.nt-basket,.nt-basket.top{flex-wrap:wrap;gap:8px;justify-content:space-between}.nt-basket.top>div{text-align:left}.nt-basket.top>div small{text-align:left}.nt-basket.top b{font-size:19px}
.nt-basket.top button[data-sgo],.nt-basket.top .nt-buyall,.nt-buyall{height:48px;padding:0 16px;font-size:16px;margin-left:auto}.nt-basket.top .nt-link{min-height:44px;display:flex;align-items:center}
.nt-special{height:40px;margin-left:0;font-size:12px;padding:2px 10px 0}.nt-awn{height:36px;margin-bottom:8px}.nt-awn span{font-size:15px;padding:3px 10px 0}.nt-awn b{font-size:14px;right:6px}
.nt-cols h3 small,.nt-mua h3 small{display:none}.nt-cols section,.nt-mua{padding:8px 8px 10px}.nt-cols h3{margin-bottom:8px}.nt-mtab{margin-bottom:8px}
.nt-basket.top{flex-wrap:nowrap;padding:6px 8px}.nt-basket.top>div{flex:1 1 0;min-width:0}.nt-basket.top b{font-size:16px}.nt-basket.top button[data-sgo],.nt-basket.top .nt-buyall{flex:none;padding:0 12px;font-size:15px}
.nt-trade{flex-direction:column}.nt-trade button{min-height:56px}
/* Thuê Win trên iPhone dọc: cùng cỡ cố định (cao tới HUD), nút ≥ 44 px, chữ ≥ 12 px, chân thẻ chừa safe-area */
.nt-card.mid.nt-winc{height:min(640px,calc(100vh - 188px));height:min(640px,calc(100dvh - 188px))}
.nt-card header.w{padding:10px 60px 8px 12px;gap:10px}.nt-card header.w em{width:48px;height:48px;font-size:28px}.nt-card header.w b{font-size:20px}.nt-card header.w small{font-size:13px}
.nt-wbody{padding:10px 12px 4px}.nt-wbody .wst{font-size:15px;padding:6px 10px 4px;gap:6px}.nt-wbody .wst.on b{font-size:17px}.nt-wbody .wst small{font-size:12px}.nt-card .wal{font-size:14px;padding:6px 10px 4px}.nt-wft>.wal{margin:0 12px 8px;font-size:13px}
.nt-wbody .wsec{margin-top:10px;font-size:15px}.nt-wjobs{gap:8px}.nt-wjobs .j{flex-direction:column;align-items:flex-start;gap:4px;padding:8px 10px}.nt-wjobs .j>em{width:36px;height:36px;font-size:22px}.nt-wjobs b{font-size:16px}.nt-wjobs span{font-size:12px}
.nt-wno{font-size:12px}.nt-wft{padding:10px 0 max(12px,env(safe-area-inset-bottom,0px))}.nt-wft .wrow{gap:10px;padding:0 12px}.nt-wft .pr{font-size:12px}.nt-wft .pr b{font-size:17px}.nt-wgo{min-height:48px;font-size:17px;padding:8px 12px 5px}
.nt-total b{font-size:30px}.nt-hv .h1{flex-wrap:wrap}
.nt-toast{left:16px;right:16px;bottom:84px;transform:none;justify-content:center;flex-wrap:wrap;text-align:center;border-radius:18px;font-size:15px}.nt-toast button{min-height:40px}
.nt-seeds{left:16px;right:16px;bottom:84px;transform:none;max-width:none}
.nt-tip{white-space:normal;max-width:calc(100vw - 32px)}.nt-lbl{font-size:13px}.nt-near{font-size:14px}
}
`;
document.head.appendChild(css);

export const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const num = (n) => Number(n || 0).toLocaleString('vi-VN');
export const stars = (n) => `<span class="nt-star">${'★'.repeat(n)}${'☆'.repeat(3 - n)}</span>`;

let toastEl = null, toastT = 0;
export function toast(msg, retry, soft = false) { // soft: dòng nhẹ (nền kem, chữ nhỏ), không phải lỗi
  toastEl?.remove(); clearTimeout(toastT);
  toastEl = el('div', soft ? 'nt-toast soft' : 'nt-toast', `<span>${esc(msg)}</span>`);
  if (retry) { const b = el('button', '', 'Thử lại'); b.onclick = () => { toastEl?.remove(); retry(); }; toastEl.appendChild(b); }
  document.body.appendChild(toastEl);
  toastT = setTimeout(() => toastEl?.remove(), retry ? 9000 : 3200);
}
// Một thẻ mở một lúc. head: { title, sub, tone }. Trả { root, body, close }.
let cardEl = null;
// at: { x, y } (px màn hình) = bảng nhỏ đặt cạnh điểm đó (bảng ruộng người khác), tự kẹp trong màn hình.
export function openCard({ title, sub = '', tone = '', mid = false, wide = false, at = null, onClose } = {}) {
  closeCard();
  const root = el('div', `nt-card${mid ? ' mid' : ''}${wide ? ' wide' : ''}${at ? ' pop' : ''}`), body = el('div', 'nt-body');
  if (at) { root.style.left = `${Math.max(8, Math.min(innerWidth - 330, at.x + 24))}px`; root.style.top = `${Math.max(140, Math.min(innerHeight - 260, at.y - 70))}px`; }
  root.innerHTML = `<header class="${tone}">${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}</header><button class="x" title="Đóng (Esc)">✕</button>`;
  root.appendChild(body);
  const close = () => { if (cardEl === root) cardEl = null; root.remove(); onClose?.(); };
  // đóng bằng ✕ không để cú bấm xuyên xuống thứ nằm dưới (chip 🪷 → Sổ giao dịch): nuốt click / pointerup trong 350 ms sau khi đóng.
  root.querySelector('.x').onclick = (e) => { e.stopPropagation(); e.preventDefault(); close(); const eat = (ev) => { ev.stopPropagation(); ev.preventDefault(); }; for (const t of ['click', 'pointerup', 'mouseup', 'pointerdown']) addEventListener(t, eat, true); setTimeout(() => { for (const t of ['click', 'pointerup', 'mouseup', 'pointerdown']) removeEventListener(t, eat, true); }, 350); };
  root.addEventListener('keydown', (e) => e.stopPropagation()); root.addEventListener('pointerdown', (e) => e.stopPropagation());
  document.body.appendChild(root); cardEl = root; root.close = close;
  return { root, body, close };
}
export function closeCard() { if (cardEl) cardEl.close(); }
export const cardOpen = () => !!cardEl;

// Lỗi Worker → chữ cho người chơi.
export const ERR = {
  net: 'Mất kết nối', off: 'Nông Trại chưa nối máy chủ', auth: 'Phiên hết hạn, tải lại trang giúp mình', rate: 'Thao tác hơi nhanh, chờ chút nhé', busy: 'Đang có thao tác khác, thử lại nhé',
  'het-luot-ngay': 'Hôm nay làm ruộng đủ rồi, mai tiếp nhé', money: 'Chưa đủ 🪷 Công Đức', 'co-chu': 'Ruộng này vừa có chủ, chọn ruộng khác nhé', 'da-co-ruong': 'Bạn đã có ruộng rồi',
  'cho-7-ngay': 'Vừa trả ruộng, 7 ngày nữa mới nhận ruộng mới', test: 'Tài khoản thử không nhận ruộng thật', 'chua-mo': 'Đợt đất chưa mở', member: 'Chỉ thành viên team mới nhận ruộng',
  'chua-co-ruong': 'Bạn chưa có ruộng', 'cho-dong': 'Chợ tạm đóng', 'cho-het-tien': 'Hôm nay chợ hết tiền rồi, mai bán tiếp', 'het-hang': 'Kho không đủ hàng', 'it-qua': 'Ít quá, chợ không mua lẻ vậy',
  'trai-mua': 'Hạt này không đúng mùa', 'tran-3-ngay': 'Rô-bốt thuê tối đa 3 ngày còn lại', 
  'khong-kho': 'Đất còn ẩm · ruộng này không có luống khô', 'khong-sau': 'Ruộng này không còn sâu', 'vua-co-nguoi-giup': 'Vừa có người giúp ruộng này rồi · đã tải lại ruộng', 'het-luot': 'Hôm nay bạn đã giúp đủ rồi, mai nhé',
  'het-hang-cho': 'Chợ hết phân pet · chờ người bán', 'it-phan': 'Bán ít nhất 4 phân pet (4 phân = 1 🪷)', 'het-luot-ban-phan': 'Hôm nay đã bán đủ phân pet, mai bán tiếp', 'chua-chin': 'Luống vừa được thu hoặc chưa chín · đã tải lại ruộng', 'bin-da-thu': 'Rô-bốt Win của chủ ruộng vừa thu luống này · đã tải lại ruộng', chet: 'Cây đã chết', 'con-ruong': 'Còn ruộng trống, nhận luôn đi', 'het-o': 'Ruộng đã đủ 16 ô',
  'da-nhan': 'Mốc này bạn nhận rồi', 'chua-du-cap': 'Chưa đủ cấp để nhận mốc này', 'cay-cong-duc': 'Cây Công Đức không cần tưới, không bón, không nhổ', 'chua-hu': 'Luống này chưa hư', 'nhieu-cay-cong-duc': 'Mỗi lần hái giùm tối đa 4 Cây Công Đức',
};
export const errText = (e) => (e?.data?.msg || ERR[e?.code] || `Lỗi: ${e?.code || e?.message || e}`);

// Biểu tượng phân pet của người chơi (thay 💩 bằng 3 cục chồng nhau, nhìn rõ ở cỡ nhỏ). Cỡ theo font-size (1,1em).
export const POOP = '<svg class="nt-poopi" viewBox="0 0 24 24" aria-label="phân pet" role="img"><ellipse cx="12" cy="19" rx="9.4" ry="3.7" fill="#7a4a24" stroke="#3b2414" stroke-width="1.3"/><ellipse cx="12" cy="13.9" rx="6.9" ry="3.2" fill="#8f5a2e" stroke="#3b2414" stroke-width="1.3"/><ellipse cx="12" cy="9.2" rx="4.5" ry="2.7" fill="#a56c3a" stroke="#3b2414" stroke-width="1.3"/><path d="M11.2 6.9c-.4-1.9.6-3.4 2.7-4-.5 1.5.1 2.6 1 3.2" fill="#a56c3a" stroke="#3b2414" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"/><path d="M6 18.2c1.6.9 3.6 1.2 5.6 1.1M8.2 13.4c1.2.6 2.6.8 4 .7M10 8.8c.7.4 1.6.5 2.4.4" fill="none" stroke="#e8c49a" stroke-width="1.1" stroke-linecap="round"/></svg>';
// Biểu tượng vẽ cho thanh công cụ (chép từ ch.js, thêm cuốc "Dọn").
export const ICON = {
  can: '<svg viewBox="0 0 40 40"><path d="M9 17h17v14a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3z" fill="#5ab4e6" stroke="#4a2e1a" stroke-width="2.6" stroke-linejoin="round"/><path d="M26 21l9-7" stroke="#4a2e1a" stroke-width="6" stroke-linecap="round"/><path d="M26 21l9-7" stroke="#5ab4e6" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="35.5" cy="13" rx="2.6" ry="4" transform="rotate(38 35.5 13)" fill="#bfe6ff" stroke="#4a2e1a" stroke-width="2"/><path d="M12 17c0-8 11-8 11 0" fill="none" stroke="#4a2e1a" stroke-width="2.8" stroke-linecap="round"/><path d="M5 22c-2 3 0 7 4 7" fill="none" stroke="#4a2e1a" stroke-width="2.8" stroke-linecap="round"/></svg>',
  seed: '<svg viewBox="0 0 40 40"><path d="M9 14h22l-2 19a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3z" fill="#f0d39a" stroke="#4a2e1a" stroke-width="2.6" stroke-linejoin="round"/><path d="M8 14l3-7h18l3 7z" fill="#ffe9b8" stroke="#4a2e1a" stroke-width="2.6" stroke-linejoin="round"/><path d="M20 31v-8" stroke="#3f8f3a" stroke-width="2.8" stroke-linecap="round"/><path d="M20 25c-5 0-6-4-6-5 4 0 6 2 6 5zM20 24c4 0 6-3 6-5-4 0-6 2-6 5z" fill="#6fbf4a" stroke="#3f8f3a" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  basket: '<svg viewBox="0 0 40 40"><circle cx="14" cy="17" r="5.5" fill="#e8453f" stroke="#4a2e1a" stroke-width="2.2"/><circle cx="24" cy="15" r="6" fill="#ffb347" stroke="#4a2e1a" stroke-width="2.2"/><path d="M5 19h30l-3.5 13a3 3 0 0 1-3 2.3H11.5a3 3 0 0 1-3-2.3z" fill="#d9ad73" stroke="#4a2e1a" stroke-width="2.6" stroke-linejoin="round"/><path d="M12 22l1.5 9M20 22v9M28 22l-1.5 9" stroke="#8a5a2b" stroke-width="2" stroke-linecap="round"/><path d="M10 19c0-14 20-14 20 0" fill="none" stroke="#4a2e1a" stroke-width="2.6"/></svg>',
  fert: '<svg viewBox="0 0 40 40"><path d="M10 12c-3 8-3 15 0 22h20c3-7 3-14 0-22z" fill="#c9a070" stroke="#4a2e1a" stroke-width="2.6" stroke-linejoin="round"/><path d="M12 12c2-3 3-5 2-7h12c-1 2 0 4 2 7z" fill="#e0bc8c" stroke="#4a2e1a" stroke-width="2.6" stroke-linejoin="round"/><path d="M11 12h18" stroke="#4a2e1a" stroke-width="2.6" stroke-linecap="round"/><circle cx="20" cy="23" r="6" fill="#fff7e6" stroke="#4a2e1a" stroke-width="2"/><path d="M20 27v-5M20 23c-3 0-3.5-2.5-3.5-3 2.4 0 3.5 1.2 3.5 3zM20 22.5c2.6 0 3.5-2 3.5-3-2.4 0-3.5 1.2-3.5 3z" stroke="#3f8f3a" stroke-width="1.6" fill="#6fbf4a" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  hoe: '<svg viewBox="0 0 40 40"><path d="M11 33L28 9" stroke="#4a2e1a" stroke-width="6" stroke-linecap="round"/><path d="M11 33L28 9" stroke="#c9934f" stroke-width="2.8" stroke-linecap="round"/><path d="M24 7l9 3-3 7-8-4z" fill="#b9c2cc" stroke="#4a2e1a" stroke-width="2.4" stroke-linejoin="round"/><path d="M6 31c3-2 7-1 9 2" fill="none" stroke="#7d5a3c" stroke-width="2.4" stroke-linecap="round"/><circle cx="9" cy="35" r="1.6" fill="#7d5a3c"/><circle cx="15" cy="36" r="1.3" fill="#7d5a3c"/></svg>',
};
