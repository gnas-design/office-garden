// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Khung HUD dùng chung cho mọi trạm gym (thiết kế gym: vừa chơi vừa thấy nhân vật.
// Camera cận cảnh để nhân vật ở giữa phần trên; HUD bám theo nhân vật (index.js chiếu gót / hông / đỉnh đầu ra màn mỗi khung, place()):
// - dải chơi (≤ 480 px: thanh nhịp mảnh 12 px + làn của bộ máy + hàng phím) ngay dưới chân, làm mượt 0,15 s, cách đáy ≥ 24 px;
// - thước dọc 22 × 120 bên TRÁI nhân vật, sát người, kèm cột nút thao tác to ("ĐÈ SPACE", "↑ NHẢY LÊN"…) sáng lên khi đang bấm; chữ chấm + combo trên đầu; điểm góc trái trên; tên dạng / nhạc / máu boss góc phải trên
// - cửa sổ < 1100 px: dải cố định ở 62 % chiều cao, giữa màn (không bám).
// - chế độ side (mọi trạm trừ bơi, index.js setSide): từ 01/11 là HUD v4 dưới; bản cũ (cột phải / thước trái) đã thay.
// HUD v4 (thiết kế gym; thay chế độ side cũ): MỘT cụm `.cl` rộng 380 px (cửa sổ < 1100 px: 320) BÊN TRÁI nhân vật
//   cách mép trái ≥ 120 px (10 % màn), giữa theo thân; camera dời nhân vật sang ~62 % ngang (index.js camOf ox âm). Trong cụm từ trên xuống:
//   tiêu đề trạm + mục tiêu + thanh tiến độ → dòng PT ≤ 30 ký tự (lời PT lúc chơi / gợi ý tức thì) → sân chơi (làn của bộ máy) → hàng chip
//   ① [Space] NHẤN → ② [Space] ĐÈ → ③ THẢ (bước hiện tại xanh lá; phím khác ← → ↑ là chip riêng) → thanh ① NHẤN (chấm đỏ tới vạch vàng)
//   → thanh ② ĐÈ → ③ THẢ (thước dọc của bộ máy vẽ xoay ngang: đầy dần, thả trong vùng xanh) → chân (làm mẫu · Esc). Không còn thước dọc /
//   cột nút bên nhân vật, không hộp CÁCH CHƠI giữa màn (cách chơi hiện trong cụm), lần đầu có bàn tay 👆 làm mẫu qua ba chip. Bơi giữ cụm riêng.
// Chỉ DOM + canvas nhỏ, không biết luật: bộ máy vẽ phần lõi (lane / gauge), trạm bơi gắn dãy phím riêng vào slot().
const CSS = `
body.gym-route .topbar,body.gym-route .sidebar,body.gym-route #detail,body.gym-route .zoombar,body.gym-route #mebar,body.gym-route #gymCard,body.gym-route .chat-box,body.gym-route .chat-log,body.gym-route .offices,body.gym-route #gymBox,body.gym-route #gymRes{display:none!important}
.rh{position:fixed;inset:0;pointer-events:none;z-index:45;font-family:Inter,system-ui,sans-serif;color:#fff}
.rh .sc{position:absolute;left:24px;top:20px;font:800 14px/1 Inter,system-ui,sans-serif;text-shadow:0 2px 4px #000;letter-spacing:.5px}
.rh .sc b{display:block;margin-top:4px;font:900 34px/1.05 Inter,system-ui,sans-serif;color:#fde047;text-shadow:0 0 12px #fde04766,0 2px 0 #000}
.rh .tr{position:absolute;right:24px;top:20px;text-align:right;font:800 15px/1.35 Inter,system-ui,sans-serif;text-shadow:0 2px 4px #000;max-width:46vw}
.rh .tr small{display:block;font:600 12px Inter,system-ui,sans-serif;color:#cbd5e1}
.rh .hp{margin:6px 0 0 auto;width:240px;height:12px;border-radius:7px;background:#0f172a;border:2px solid #e2e8f0;overflow:hidden}.rh .hp i{display:block;height:100%;background:linear-gradient(90deg,#ef4444,#f97316);transition:width .25s}
.rh .gh{margin:6px 0 0 auto;width:240px;font:700 12px Inter,system-ui,sans-serif;color:#c4b5fd}
.rh .hd{position:absolute;left:0;top:0;transform:translate(-50%,-100%);text-align:center;white-space:nowrap;will-change:transform}
.rh .jt{display:block;font:italic 900 44px/1 Inter,system-ui,sans-serif;background:linear-gradient(#fff,#fde047 55%,#f97316);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-stroke:2px #7c2d12;filter:drop-shadow(0 0 10px #fde04788);opacity:0}
.rh .jt.miss{background:#94a3b8;-webkit-background-clip:text;background-clip:text;-webkit-text-stroke:2px #1e293b;filter:none}
.rh .jt.sm{font-size:26px}.rh .jt.go{animation:rhj .82s ease-out forwards}@keyframes rhj{0%{opacity:1;transform:scale(1.35)}15%{transform:scale(1)}76%{opacity:1}100%{opacity:0}}
.rh .cb{display:block;font:italic 900 18px Inter,system-ui,sans-serif;color:#a5f3fc;text-shadow:0 2px 0 #0e7490;opacity:0;transition:opacity .3s,filter .3s}.rh .cb b{font-size:30px;color:#fff;-webkit-text-stroke:1.5px #0e7490;display:inline-block}
.rh .cb.on{opacity:1}.rh .cb.brk{opacity:0;filter:blur(6px)}.rh b.bump{animation:rhb .15s ease-out}@keyframes rhb{0%{transform:scale(1.25)}100%{transform:scale(1)}}
.rh .st{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:6px;will-change:transform}
.rh .lb{font:900 12px Inter,system-ui,sans-serif;color:#2dd4bf;letter-spacing:1px;text-shadow:0 1px 2px #000;min-height:14px;display:flex;gap:14px;align-items:center}
.rh .lb .lv{color:#fff}.rh .lb .lv b{font:italic 900 20px Inter,system-ui,sans-serif;color:#ef4444;-webkit-text-stroke:1px #fff;margin-left:4px;display:inline-block}
.rh .bt{position:relative;width:100%;max-width:300px;height:12px;border-radius:6px;background:linear-gradient(#1f2937,#030712);border:2px solid #9ca3af;box-sizing:border-box}
.rh .bt .g{position:absolute;top:1px;bottom:1px;border-radius:4px;box-shadow:0 0 0 2px #22d3ee66 inset}.rh .bt .p{position:absolute;top:2px;bottom:2px;border-radius:3px;background:#fde047bb}.rh .bt .p.hot{background:#fff;box-shadow:0 0 10px #fde047}
.rh .bt .d{position:absolute;top:-3px;width:14px;height:14px;margin-left:-7px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#fecaca,#ef4444 60%,#7f1d1d)}
.rh .ln{border-radius:12px;overflow:hidden;box-shadow:0 0 0 2px #94a3b8,0 6px 18px #0008;line-height:0}.rh .ln:empty{display:none}.rh .ln.bare{box-shadow:none;overflow:visible;line-height:normal}
.rh .ky{font:700 12px Inter,system-ui,sans-serif;color:#e2e8f0;text-shadow:0 1px 2px #000;white-space:nowrap}.rh .ky .k{display:inline-block;border:1px solid #cbd5e1;border-bottom-width:3px;border-radius:5px;padding:0 5px;margin:0 3px 0 8px;font-size:11px;background:#0f172acc}
.rh .gg{position:absolute;left:0;top:0;will-change:transform;display:flex;align-items:center;gap:8px}.rh .gg[hidden]{display:none}
.rh .gl{position:absolute;left:50%;top:14px;transform:translateX(-50%);min-width:260px;max-width:52vw;text-align:center;font:800 14px Inter,system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px #000;background:#0f172acc;border:1px solid #475569;border-radius:12px;padding:6px 12px}.rh .gl[hidden]{display:none}
.rh .gl i{display:block;height:6px;border-radius:3px;background:#334155;margin-top:5px;overflow:hidden}.rh .gl i b{display:block;height:100%;background:linear-gradient(90deg,#22c55e,#a3e635);transition:width .3s}
.rh .tp{font:900 17px Inter,system-ui,sans-serif;text-shadow:0 2px 4px #000;white-space:nowrap;min-height:22px;text-align:right}
.rh .gk .b.nx{animation:rhnx .5s ease-in-out infinite alternate}@keyframes rhnx{to{border-color:#22d3ee;box-shadow:0 0 14px #22d3ee}}
.rh .ht{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#020617aa;pointer-events:auto}
.rh .ht .c{width:min(520px,92vw);background:#0f172a;border:2px solid #22d3ee;border-radius:18px;padding:18px 20px;color:#e2e8f0;font:600 15px/1.45 Inter,system-ui,sans-serif;box-shadow:0 20px 60px #000c}
.rh .ht h3{margin:0 0 6px;font:900 22px Inter,system-ui,sans-serif;color:#22d3ee;letter-spacing:.5px}.rh .ht .g{font-size:17px;color:#fff;margin:4px 0 12px}
.rh .ht .ks{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px}.rh .ht .ks .b{position:static}
.rh .ht .dm{height:86px;border-radius:12px;background:#1e293b;position:relative;overflow:hidden;margin-bottom:12px}
.rh .ht .row{display:flex;gap:10px;justify-content:flex-end;align-items:center}.rh .ht .row small{margin-right:auto;color:#94a3b8}
.rh .ht button{font:800 15px Inter,system-ui,sans-serif;border:0;border-radius:10px;padding:9px 16px;cursor:pointer;background:#334155;color:#fff}.rh .ht button.pri{background:#22c55e;color:#052e16}
.rh .ht.mini{background:none;align-items:flex-start;padding-top:70px;pointer-events:none}.rh .ht.mini .c{width:auto;max-width:min(560px,92vw);padding:10px 14px;pointer-events:auto}.rh .ht.mini h3{font-size:15px}.rh .ht.mini .g{font-size:14px;margin:0 0 6px}
.rh .dg{position:absolute;left:30px;top:8px;width:26px;height:70px;border-radius:5px;background:#334155}.rh .dg::before{content:'';position:absolute;left:0;right:0;top:22px;height:22px;background:#22c55eaa}
.rh .dg::after{content:'';position:absolute;left:-4px;right:-4px;height:4px;background:#fff;animation:rhdg 2.4s ease-in-out infinite}@keyframes rhdg{0%,100%{top:60px}45%,60%{top:30px}}
.rh .dt{position:absolute;left:76px;top:30px;font:800 13px Inter,system-ui,sans-serif;color:#cbd5e1}
.rh .dp{position:absolute;top:22px;width:46px;height:42px;border-radius:10px;background:#334155;border:2px solid #64748b;display:flex;align-items:center;justify-content:center;font:900 20px Inter;color:#fff}
.rh .dp.l{left:40px;animation:rhdl 1s steps(1) infinite}.rh .dp.r{left:96px;animation:rhdl 1s steps(1) infinite .5s}@keyframes rhdl{0%{background:#f59e0b;border-color:#fde047}50%{background:#334155;border-color:#64748b}}
.rh .dr{position:absolute;left:44px;top:13px;width:56px;height:56px;border-radius:50%;border:3px solid #64748b}.rh .dr::after{content:'';position:absolute;inset:-3px;border-radius:50%;border:3px solid #facc15;animation:rhdr 1.6s ease-in infinite}@keyframes rhdr{0%{transform:scale(2.2);opacity:.3}90%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:0}}
.rh .dn{position:absolute;left:60px;width:40px;height:20px;border-radius:10px;background:#3b82f6;animation:rhdn 1.4s linear infinite}.rh .dl{position:absolute;left:20px;width:140px;top:66px;height:3px;background:#f97316}@keyframes rhdn{from{top:-20px}to{top:58px}}
.rh .st.side{left:0}
.rh .cl{position:absolute;left:0;top:0;width:380px;box-sizing:border-box;padding:12px 14px 10px;border-radius:18px;background:#0f172af2;border:2px solid #94a3b8;box-shadow:0 10px 30px #000a;will-change:transform;display:flex;flex-direction:column;gap:8px}
.rh .cl[hidden]{display:none}.rh .cl .ch{pointer-events:auto;cursor:grab}.rh .cl.drag .ch{cursor:grabbing}.rh .cl.nw{width:320px}.rh .cl canvas{max-width:100%;height:auto!important}
.rh .cl .ch .ct{display:block}.rh .cl .ch .ct b{font:900 17px Inter,system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rh .cl .ch .ct b{display:block}.rh .cl .ch .ct span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;font:700 12px Inter,system-ui,sans-serif;color:#cbd5e1}.rh .cl .ch i{display:block;height:5px;border-radius:3px;background:#334155;margin-top:5px;overflow:hidden}.rh .cl .ch i b{display:block;height:100%;width:0;background:linear-gradient(90deg,#22c55e,#a3e635);transition:width .3s}
.rh .cl .pt{display:flex;align-items:center;gap:7px;font:800 13px Inter,system-ui,sans-serif;color:#fde68a;min-height:20px;white-space:nowrap;overflow:hidden}.rh .cl .pt::before{content:'💪';font-size:14px}.rh .cl .pt:empty::before{visibility:hidden}
.rh .cl .st.in{position:static;transform:none!important;align-items:stretch}.rh .cl .st.in .ln{align-self:center}.rh .cl .st.in .lb{align-self:flex-start}
.rh .cl .chips{display:flex;flex-wrap:wrap;align-items:center;gap:5px;position:relative}.rh .cl .chips:empty{display:none}
.rh .cl .cp{display:flex;align-items:center;gap:4px;padding:4px 7px;border-radius:9px;border:2px solid #475569;background:#1e293b;font:900 12px Inter,system-ui,sans-serif;color:#cbd5e1;white-space:nowrap;transition:background .08s}
.rh .cl .cp kbd{font:800 11px Inter,system-ui,sans-serif;background:#e2e8f0;color:#0f172a;border-radius:5px;padding:1px 5px}.rh .cl .cp em{font-style:normal;font-size:10px;color:#94a3b8}
.rh .cl .cp.go{background:#16a34a;border-color:#86efac;color:#fff}.rh .cl .cp.go em{color:#dcfce7}.rh .cl .cp.nx{animation:rhnx .5s ease-in-out infinite alternate}.rh .cl .cp.dim{opacity:.35;filter:grayscale(1)}.rh .cl .ar{color:#64748b;font:900 12px Inter}
.rh .cl .bars{display:flex;flex-direction:column;gap:6px}.rh .cl .br{position:relative;padding:4px 8px 3px;border-radius:12px;background:#020617;border:1px solid #334155}
.rh .cl .br>span{position:absolute;left:10px;top:5px;font:900 11px Inter,system-ui,sans-serif;color:#e2e8f0;z-index:1;text-shadow:0 1px 2px #000}.rh .cl .br small{display:block;text-align:right;font:700 10px Inter,system-ui,sans-serif;color:#fde047;margin-top:2px}
.rh .cl .br .bt{max-width:none;margin:2px 0 0 78px;width:calc(100% - 78px)}.rh .cl .b1:has(.bt[hidden]){display:none}.rh .cl .b2[hidden]{display:none}.rh .cl .b2 canvas{display:block;margin-left:78px;width:calc(100% - 78px)!important}
.rh .cl .ft{display:flex;justify-content:space-between;font:600 11px Inter,system-ui,sans-serif;color:#94a3b8}
.rh .cl .hw{font:700 13px/1.4 Inter,system-ui,sans-serif;color:#e2e8f0;background:#082f49;border:1px solid #22d3ee;border-radius:10px;padding:8px 10px}.rh .cl .hw b{color:#22d3ee}.rh .cl .hw small{display:block;color:#94a3b8;margin-top:4px}
.rh .cl .hand{position:absolute;font-size:24px;pointer-events:none;filter:drop-shadow(0 2px 3px #000);animation:rhhand 2.4s ease-in-out infinite;top:6px}.rh .cl .hand[hidden]{display:none}
@keyframes rhhand{0%,8%{left:12%;transform:translateY(0)}14%{transform:translateY(5px)}30%,38%{left:47%;transform:translateY(5px)}62%,70%{left:47%;transform:translateY(5px)}78%,92%{left:80%;transform:translateY(-3px)}100%{left:12%}}
body.gym-route .pt-ask{display:none!important}
.rh .cl .ob{border-radius:12px;background:#111827;border:2px solid #f97316;padding:8px 10px 10px}.rh .cl .ob[hidden]{display:none}.rh .cl.onb .pt{display:none}
.rh .cl .obh{display:flex;align-items:center;gap:8px;font:900 11px Inter,system-ui,sans-serif}.rh .cl .obh .obd{display:flex;gap:4px}.rh .cl .obh .obd i{width:16px;height:5px;border-radius:3px;background:#334155}.rh .cl .obh .obd i.on{background:#f97316}
.rh .cl .obh .tg{color:#fdba74;letter-spacing:.5px}.rh .cl .obh .sk{margin-left:auto;color:#94a3b8;font-weight:700}
.rh .cl .obt{margin-top:6px;font:900 21px/1.25 Inter,system-ui,sans-serif;color:#fde047;max-height:2.6em;overflow:hidden}.rh .cl .obs{margin-top:4px;font:600 13px/1.35 Inter,system-ui,sans-serif;color:#cbd5e1}
.rh .cl .obm{margin-top:6px;font:900 15px/1.3 Inter,system-ui,sans-serif}.rh .cl .obm:empty{display:none}
.rh .cl .obk{margin-top:8px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;font:700 13px Inter,system-ui,sans-serif;color:#e2e8f0}.rh .cl .obk kbd{font:900 13px Inter,system-ui,sans-serif;background:#e2e8f0;color:#0f172a;border-radius:7px;padding:4px 9px;border-bottom:3px solid #64748b;margin-right:4px}.rh .cl .obk kbd.pri{background:#22c55e;color:#052e16;border-bottom-color:#15803d}
.rh .fr{position:absolute;left:0;top:0;border-radius:16px;background:#020617b3;border:1px solid #47556999;box-shadow:0 8px 28px #0008;will-change:transform}.rh .fr[hidden]{display:none}
.rh .gk .b.dim{opacity:.35;filter:grayscale(1)}
.rh .gkc{display:flex;flex-direction:column;gap:6px;align-items:flex-end}.rh .ht .ks.gk{flex-direction:row;align-items:center}
.rh .gk{display:flex;flex-direction:column;gap:8px;align-items:flex-end}
.rh .gk .b{display:flex;align-items:center;gap:6px;padding:8px 12px;border-radius:12px;background:#0f172ae6;border:2px solid #94a3b8;border-bottom-width:5px;font:900 15px/1.1 Inter,system-ui,sans-serif;color:#fff;white-space:nowrap;text-shadow:0 1px 2px #000;transition:transform .06s,background .06s}
.rh .gk .b i{font-style:normal;display:inline-flex;align-items:center;justify-content:center;min-width:26px;height:26px;border-radius:7px;background:#334155;font-size:16px}
.rh .gk .b small{display:block;font:600 11px Inter,system-ui,sans-serif;color:#cbd5e1}
.rh .gk .b.on{background:#f59e0b;border-color:#fde047;color:#111;transform:translateY(3px);border-bottom-width:2px;text-shadow:none}.rh .gk .b.on small{color:#422006}.rh .gk .b.on i{background:#fde047}
.rh .rd{position:absolute;left:0;right:0;top:26%;text-align:center;font:italic 900 72px/1 Inter,system-ui,sans-serif;color:#fff;-webkit-text-stroke:3px #0e7490;text-shadow:0 0 18px #22d3ee;pointer-events:none}.rh .rd small{display:block;font:800 22px Inter,system-ui,sans-serif;-webkit-text-stroke:0;color:#a5f3fc;margin-top:8px}
.rh .esc{position:absolute;right:16px;bottom:10px;font:600 11px Inter,system-ui,sans-serif;color:#cbd5e1;text-shadow:0 1px 2px #000}
.rh .fl{position:absolute;inset:0;pointer-events:none;opacity:0}.rh .fl.go{animation:rhfl .12s linear}@keyframes rhfl{0%,60%{opacity:1}100%{opacity:0}}
.rh .ko{position:absolute;left:0;right:0;top:34%;text-align:center;font:italic 900 120px/1 Inter,system-ui,sans-serif;color:#fde047;-webkit-text-stroke:4px #7f1d1d;text-shadow:0 0 30px #f97316;animation:rhko 1.4s ease-out forwards}.rh .ko small{display:block;font-size:34px;color:#fff;-webkit-text-stroke:2px #7f1d1d}
@keyframes rhko{0%{transform:scale(2.4);opacity:0;color:#fde047}12%{transform:scale(1);opacity:1}60%{color:#ef4444}85%{opacity:1}100%{opacity:0;color:#ef4444}}
.rh .end{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:360px;padding:18px;border-radius:18px;background:#0f172aee;border:2px solid #fde047;text-align:center;color:#e2e8f0;font:600 15px Inter,system-ui,sans-serif}
.rh .end .gr{font:italic 900 110px/1 Inter,system-ui,sans-serif;color:#fde047;-webkit-text-stroke:3px #7c2d12;animation:rhg .35s ease-out}@keyframes rhg{from{transform:scale(2);opacity:0}}
.rh .end .s span{font-size:30px;display:inline-block;animation:rhp .25s backwards}@keyframes rhp{from{transform:scale(.6);opacity:0}}`;

export function rhCss() { if (!document.getElementById('rh-css')) { const st = document.createElement('style'); st.id = 'rh-css'; st.textContent = CSS; document.head.appendChild(st); } }
const JK = { perfect: 'PERFECT!', good: 'GOOD!', miss: 'MISS', wall: 'ĐẠP TƯỜNG!', finp: 'PERFECT FINISH!', fing: 'GOOD FINISH!' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const SMALL_W = 1100;
// Neo cụm HUD v4 NGAY CẠNH nhân vật ("khung game xa nhân vật, đã nói là kế bên"): mép cụm cách hông off = max(60 px, 0,3 × chiều cao nhân vật
// trên màn) về bên TRÁI; bên trái không đủ chỗ (mép < 16 px) thì sang PHẢI (cách hông max(90, 0,42 × cao) + 12 px, chừa máy), hai bên đều chật thì
// bên rộng hơn rồi kẹp trong màn. Có trễ (đang phải thì chỉ về trái khi trái dư ≥ 40 px) cho khỏi nhảy qua lại. y: mép trên = giữa thân − 150 px,
// kẹp trên ≥ 64, đáy ≥ 16. drag = [dx, dy] người chơi kéo tiêu đề cụm (cộng vào neo, vẫn kẹp trong màn). Trả { x, y, side: 'l' | 'r' }.
export function sideAnchor({ W, H, hip, feet, head, h, cw, chh, prev = 'l', drag = [0, 0] }) {
  const hh = h || 200, offL = Math.max(60, hh * 0.3), offR = Math.max(90, hh * 0.42) + 12, xl = hip[0] - offL - cw, xr = hip[0] + offR, roomL = xl - 16, roomR = W - 16 - (xr + cw);
  let side = prev === 'r' ? (roomL >= 40 ? 'l' : 'r') : roomL >= 0 ? 'l' : 'r';
  if (side === 'r' && roomR < 0 && roomL > roomR) side = 'l';
  const x = Math.max(16, Math.min(W - cw - 16, (side === 'l' ? xl : xr) + drag[0])), y = Math.max(64, Math.min(H - chh - 16, (feet[1] + head[1]) / 2 - 150 + drag[1]));
  return { x, y, side };
}

export function createStage() {
  rhCss();
  const el = document.createElement('div'); el.className = 'rh';
  el.innerHTML = '<div class="fr" hidden></div><div class="sc"><span>ĐIỂM</span><b>0</b></div><div class="tr"><div class="t"></div><small></small><div class="hp" hidden><i></i></div><div class="gh" hidden></div></div>'
    + '<div class="hd"><span class="jt"></span><span class="cb">COMBO <b>x0</b></span></div>'
    + '<div class="st"><div class="lb"></div><div class="bt" hidden><div class="g"></div><div class="p"></div><div class="d"></div></div><div class="ln"></div><div class="ky"></div></div>'
    + '<div class="cl" hidden><div class="ch"><div class="ct"><b></b><span></span></div><i><b></b></i></div><div class="ob" hidden></div><div class="pt"></div><div class="hw" hidden></div><div class="sst"></div><div class="chips"></div><div class="bars"><div class="br b1"><span>① NHẤN</span><div class="sbt"></div><small>nhấn ở vạch vàng</small></div><div class="br b2" hidden><span>② ĐÈ → ③ THẢ</span><canvas></canvas><small>thả trong vùng xanh</small></div></div><div class="ft"><span class="dm"></span><span>Esc: thoát (không mất lượt)</span></div></div>'
    + '<div class="gl" hidden><span></span><i><b></b></i></div><div class="gg" hidden><div class="gkc"><div class="tp"></div><div class="gk"></div></div></div><div class="rd" hidden></div><div class="esc">Esc thoát (không mất lượt)</div>';
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const scL = $('.sc span'), scN = $('.sc b'), trT = $('.tr .t'), trS = $('.tr small'), hp = $('.hp'), hpI = $('.hp i'), gh = $('.gh');
  const fr = $('.fr'), hd = $('.hd'), jt = $('.jt'), cb = $('.cb'), cbN = cb.querySelector('b'), st = $('.st'), lb = $('.lb'), bt = $('.bt'), btD = $('.bt .d'), btG = $('.bt .g'), btP = $('.bt .p'), ln = $('.ln'), ky = $('.ky'), gg = $('.gg'), gk = $('.gk'), rd = $('.rd'), tp = $('.tp'), gl = $('.gl'), glT = $('.gl span'), glB = $('.gl i b'); let side = false;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const canvas = (w, h, parent) => { const c = document.createElement('canvas'); c.width = w * dpr; c.height = h * dpr; c.style.width = `${w}px`; c.style.height = `${h}px`; const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); parent.appendChild(c); return { c, g, w, h }; };
  const bump = (n) => { n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump'); };
  const cache = {}; const put = (k, v, fn) => { if (cache[k] !== v) { cache[k] = v; fn(v); } };
  const cl = $('.cl'), clT = $('.cl .ct b'), clG = $('.cl .ct span'), clB = $('.cl .ch i b'), clP = $('.cl .pt'), clH = $('.cl .hw'), chips = $('.cl .chips'), b2 = $('.cl .b2'), b2c = $('.cl .b2 canvas'), clF = $('.cl .dm'), escEl = $('.esc');
  const hand = document.createElement('div'); hand.className = 'hand'; hand.hidden = true; hand.textContent = '👆'; chips.appendChild(hand);
  let hold = false, step = 1, stepAt = 0, ptAt = -1e9, b2g = null;
  const cut = (t) => { const a = [...String(t || '')]; return a.length > 30 ? `${a.slice(0, 29).join('')}…` : a.join(''); }; // dòng PT ≤ 30 ký tự
  const setStep = (n) => { step = n; stepAt = performance.now(); for (const c of chips.querySelectorAll('[data-s]')) c.classList.toggle('go', +c.dataset.s === n); };
  let laneW = 0; // làn rộng hơn 340 px (thanh squat 420) thì cụm nới ra (460 px; cửa sổ hẹp 360)
  let lane = null, gauge = null, lastCombo = 0, scoreTo = 0, scoreFrom = 0, scoreAt = 0;
  const pos = { st: null, gg: null, hd: null, cl: null };
  // Kéo tiêu đề cụm để dời khung (lệch so với neo cạnh nhân vật, giữ tới hết lượt); nhấp đúp tiêu đề = về lại cạnh nhân vật.
  let clSide = 'l', clDrag = [0, 0], clDragging = null;
  const chEl = cl.querySelector('.ch');
  chEl.addEventListener('pointerdown', (ev) => { clDragging = { x: ev.clientX, y: ev.clientY, d: clDrag.slice() }; cl.classList.add('drag'); chEl.setPointerCapture?.(ev.pointerId); ev.preventDefault(); });
  chEl.addEventListener('pointermove', (ev) => { if (clDragging) clDrag = [clDragging.d[0] + ev.clientX - clDragging.x, clDragging.d[1] + ev.clientY - clDragging.y]; });
  const dragEnd = () => { clDragging = null; cl.classList.remove('drag'); }; chEl.addEventListener('pointerup', dragEnd); chEl.addEventListener('pointercancel', dragEnd);
  chEl.addEventListener('dblclick', () => { clDrag = [0, 0]; });
  const S = {
    el,
    // Làn canvas của bộ máy (w ≤ 480).
    lane(w, h) { ln.innerHTML = ''; ln.classList.remove('bare'); lane = canvas(Math.min(480, w), h, ln); laneW = Math.min(480, w); return lane; },
    // Chỗ gắn DOM riêng (dãy phím bơi).
    slot() { ln.innerHTML = ''; ln.classList.add('bare'); lane = null; return ln; },
    gauge(on = true, bar = true) { b2.hidden = !(on && bar); if (side) { gg.hidden = true; if (on && bar && !gauge) gauge = canvas(22, 120, gg); return bar ? gauge : null; } gg.hidden = !on; if (on && bar && !gauge) gauge = canvas(22, 120, gg); return bar ? gauge : null; }, // bar = false: chỉ cột nút + gợi ý (xe đạp)
    // Nút thao tác cạnh thước: list = [[phím 'space' | 'up' | 'left' | 'right', nhãn to, chú thích nhỏ, icon?]]; keyOn(phím, true / false) làm nút sáng khi đang bấm.
    gaugeKeys(list, holdKey = true) {
      // Chip trong cụm: Space có đè (bộ máy có thước) = ① NHẤN → ② ĐÈ → ③ THẢ; phím khác = một chip [phím] nhãn.
      const KB = { space: 'Space', left: '←', right: '→', up: '↑', down: '↓' };
      chips.innerHTML = (list || []).map(([k, t, sub]) => (k === 'space' && holdKey
        ? `<span class="cp" data-k="space" data-s="1">① <kbd>Space</kbd> NHẤN</span><span class="ar">→</span><span class="cp" data-s="2">② <kbd>Space</kbd> ĐÈ</span><span class="ar">→</span><span class="cp" data-s="3">③ THẢ</span>`
        : `<span class="cp" data-k="${k}"><kbd>${KB[k] || esc(k)}</kbd> ${esc(t)}${sub ? ` <em>${esc(sub)}</em>` : ''}</span>`)).join('');
      chips.appendChild(hand); setStep(1);
      gk.innerHTML = (list || []).map(([k, t, sub, ic]) => `<div class="b" data-k="${k}">${ic ? `<i>${esc(ic)}</i>` : ''}<span>${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></div>`).join(''); },
    keyNext(k) { for (const b of gk.querySelectorAll('.b')) b.classList.toggle('nx', !!k && b.dataset.k === k); for (const c of chips.querySelectorAll('[data-k]')) c.classList.toggle('nx', !!k && c.dataset.k === k && !(k === 'space' && step !== 1)); },
    tip(t) {
      put('tp', t ? t[0] + t[1] : '', () => { tp.textContent = t ? t[0] : ''; tp.style.color = t?.[1] || '#fff'; });
      if (side && performance.now() - ptAt > 3000) put('ptl', t ? t[0] + t[1] : '', () => { clP.textContent = t ? cut(t[0]) : ''; clP.style.color = t?.[1] || '#fde68a'; });
      if (step === 3 && performance.now() - stepAt > 600) setStep(1);
    },
    goal(g) { if (side) { put('clg', g ? g.text : '', (v) => { clG.textContent = v; }); put('clb', g ? Math.round(Math.min(1, Math.max(0, g.p || 0)) * 100) : 0, (v) => { clB.style.width = `${v}%`; }); gl.hidden = true; return; } gl.hidden = !g; if (g) { put('gl', g.text, (v) => { glT.textContent = v; }); put('glb', Math.round(Math.min(1, Math.max(0, g.p || 0)) * 100), (v) => { glB.style.width = `${v}%`; }); } },
    setSide(on) {
      side = !!on; st.classList.toggle('side', side);
      cl.hidden = !side; escEl.hidden = side; // HUD v4: dải chơi + thanh nhịp chuyển vào cụm
      if (side) { $('.sst').appendChild(st); st.classList.add('in'); $('.sbt').appendChild(bt); gl.hidden = true; gg.hidden = true; fr.hidden = true; b2.hidden = !gauge; } else { el.appendChild(st); st.classList.remove('in'); }
    },
    // Màn CÁCH CHƠI: h = { title, goal, keys, demo }; full = lần đầu (chờ "Hiểu rồi" hoặc 5 s), mini = lần sau (2,5 s, nút "Xem lại"). onDone(); trả hàm đóng.
    howto(h, { full, onDone, onReplay }) {
      if (side) { // HUD v4: không hộp giữa màn; cách chơi hiện trong cụm (Space / Enter bắt đầu ngay, tự đóng sau 5 s / 2,5 s)
        clH.hidden = false; clH.innerHTML = `<b>CÁCH CHƠI</b> · ${esc(h.goal)}<small>${full ? 'Space / Enter: bắt đầu · tự bắt đầu sau 5 s' : 'tự bắt đầu sau 2,5 s'}</small>`;
        let done = false; const close = () => { if (done) return; done = true; clH.hidden = true; clearTimeout(tm); onDone?.(); };
        const tm = setTimeout(close, full ? 5000 : 2500); return close;
      }
      const d = document.createElement('div'); d.className = `ht${full ? '' : ' mini'}`;
      const keys = (h.keys || []).map(([k, t, sub, ic]) => `<div class="b" data-k="${k}">${ic ? `<i>${esc(ic)}</i>` : ''}<span>${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></div>`).join('');
      const demo = { gauge: '<div class="dg"></div><div class="dt">Kim trắng phải nằm trong vùng XANH</div>', alt: '<div class="dp l">←</div><div class="dp r">→</div><div class="dt" style="left:160px">bấm luân phiên trái → phải</div>', ring: '<div class="dr"></div><div class="dt" style="left:120px">vòng vàng thu vào trùng vòng xám = BẤM</div>', notes: '<div class="dl"></div><div class="dn"></div><div class="dt" style="left:176px">bấm khi nốt chạm vạch cam</div>' }[h.demo] || '';
      d.innerHTML = `<div class="c"><h3>CÁCH CHƠI · ${esc(h.title)}</h3><div class="g">🎯 ${esc(h.goal)}</div>${full ? `<div class="ks gk">${keys}</div><div class="dm">${demo}</div>` : ''}<div class="row"><small>${full ? 'Tự bắt đầu sau 5 s · Space / Enter' : ''}</small>${full ? '<button class="pri" data-ok>Hiểu rồi ›</button>' : '<button data-re>Xem lại</button>'}</div></div>`;
      el.appendChild(d);
      let done = false; const close = () => { if (done) return; done = true; d.remove(); clearTimeout(tm); onDone?.(); };
      const tm = setTimeout(close, full ? 5000 : 2500);
      d.querySelector('[data-ok]')?.addEventListener('click', close);
      d.querySelector('[data-re]')?.addEventListener('click', () => { if (done) return; done = true; clearTimeout(tm); d.remove(); onReplay?.(); });
      return close;
    },
    // Nút chưa tới lúc dùng (vd SANG SỐ của xe đạp ngoài đỉnh dốc): xám mờ.
    keyDim(k, on) { for (const b of [...gk.querySelectorAll(`[data-k="${k}"]`), ...chips.querySelectorAll(`[data-k="${k}"]`)]) b.classList.toggle('dim', on); },
    keyOn(k, on) {
      for (const b of gk.querySelectorAll(`[data-k="${k}"]`)) b.classList.toggle('on', on);
      if (k === 'space' && chips.querySelector('[data-s]')) { if (on && !hold) setStep(2); else if (!on && hold) setStep(3); hold = on; }
      else for (const c of chips.querySelectorAll(`[data-k="${k}"]`)) c.classList.toggle('go', on);
    },
    // Dòng PT trong cụm (lời PT lúc chơi, coach.js → index.js); giữ 3 s rồi nhường gợi ý tức thì.
    pt(t) { ptAt = performance.now(); clP.textContent = cut(t); clP.style.color = '#fde68a'; },
    // Khối onboarding (onboarding.js, thiết kế 17): o = { dots 1–4, tag, title, sub, msg { text, col }, keys [[phím, nhãn]], chip 'wait' | 'up' | 'hold' | 'down' }; null = ẩn.
    onb(o) {
      const ob = $('.cl .ob'); cl.classList.toggle('onb', !!o); ob.hidden = !o; if (!o) { cache.onb = ''; return; }
      if (o.chip) setStep(o.chip === 'wait' ? 1 : o.chip === 'down' ? 3 : 2);
      put('onb', JSON.stringify(o), () => {
        ob.innerHTML = `<div class="obh"><span class="obd">${[1, 2, 3, 4].map((i) => `<i class="${i <= o.dots ? 'on' : ''}"></i>`).join('')}</span><span class="tg">${esc(o.tag || '')}</span><span class="sk">Bỏ qua (Esc)</span></div>`
          + `<div class="obt">${esc(o.title || '')}</div>${o.sub ? `<div class="obs">${esc(o.sub)}</div>` : ''}<div class="obm" style="color:${o.msg?.col || '#86efac'}">${esc(o.msg?.text || '')}</div>`
          + (o.keys ? `<div class="obk">${o.keys.map(([k, l], i) => `<span><kbd class="${i ? '' : 'pri'}">${esc(k)}</kbd>${esc(l)}</span>`).join('')}</div>` : '');
      });
    },
    // Bàn tay 👆 làm mẫu qua ba chip (nhịp tập thử lần đầu).
    demo(on) { hand.hidden = !on || !chips.querySelector('[data-s]'); clF.textContent = on ? '🖐 Lần đầu: bàn tay làm mẫu' : ''; },
    // Thước dọc của bộ máy (22 × 120) vẽ lại xoay ngang vào thanh ② ĐÈ → ③ THẢ (đáy = trái, đỉnh = phải).
    gaugeBlit() {
      if (!side || !gauge) return;
      if (!b2g) { const w = Math.max(200, (cl.clientWidth || 380) - 28 - 16 - 78), h = 18; b2c.width = w * dpr; b2c.height = h * dpr; b2c.style.width = `${w}px`; b2c.style.height = `${h}px`; b2g = { g: b2c.getContext('2d'), w, h }; }
      const { g, w, h } = b2g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, b2c.width, b2c.height);
      g.setTransform(0, -(h * dpr) / 22, -(w * dpr) / 120, 0, w * dpr, h * dpr); g.drawImage(gauge.c, 0, 0, 22, 120);
    },
    // Đếm ngược "Sẵn sàng" giữa màn (null = ẩn).
    ready(text, sub) { rd.hidden = !text; if (text) put('rd', text + (sub || ''), () => { rd.innerHTML = `${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}`; }); },
    keys(list) { put('ky', JSON.stringify(list || []), () => { ky.innerHTML = (list || []).map(([k, s]) => `${k ? `<span class="k">${esc(k)}</span>` : ''}${esc(s)}`).join(' '); }); },
    label(html) { put('lb', html || '', (v) => { lb.innerHTML = v; }); },
    level(n) { if (n == null) return; const b = lb.querySelector('.lv b'); if (b && +b.textContent !== n) { b.textContent = n; bump(b); } },
    title(t, sub) { put('tt', t || '', (v) => { trT.textContent = v; clT.textContent = v; }); if (sub !== undefined) put('ts', sub || '', (v) => { trS.textContent = v; }); },
    info(html) { put('ts', html || '', (v) => { trS.innerHTML = v; }); },
    score(v, label = 'ĐIỂM') {
      put('scl', label, (x) => { scL.textContent = x; });
      if (typeof v !== 'number') { put('scn', v ?? '', (x) => { scN.textContent = x; scN.dataset.v = ''; }); return; }
      if (v !== scoreTo) { scoreFrom = +scN.dataset.v || 0; scoreTo = v; scoreAt = performance.now(); } // điểm chạy lên trong 300 ms
      const k = Math.min(1, (performance.now() - scoreAt) / 300), sv = Math.round(scoreFrom + (scoreTo - scoreFrom) * k);
      if (+scN.dataset.v !== sv || scN.dataset.v === '') { scN.dataset.v = sv; scN.textContent = sv.toLocaleString('en-US'); }
    },
    boss(p) { hp.hidden = p == null; if (p != null) put('hp', Math.round(p * 100), (v) => { hpI.style.width = `${v}%`; }); },
    ghost(s) { gh.hidden = !s; if (s) put('gh', s, (v) => { gh.textContent = v; }); },
    // Thanh nhịp mảnh: u = tiến độ tới nhịp (1 = đúng nhịp, chấm ở vạch 85 %); zones = { good, perf } (phần của thanh) cho bơi.
    beat(b) {
      bt.hidden = !b; if (!b) return;
      btD.style.left = `${Math.min(100, Math.max(0, (b.u ?? 0) * 85)).toFixed(1)}%`;
      if (b.good != null) put('bz', `${b.good}|${b.perf}`, () => { btG.style.left = `${85 - b.good * 100}%`; btG.style.width = `${2 * b.good * 100}%`; btP.style.left = `${85 - b.perf * 100}%`; btP.style.width = `${2 * b.perf * 100}%`; });
      else put('bz', 'def', () => { btG.style.left = '79%'; btG.style.width = '12%'; btP.style.left = '82%'; btP.style.width = '6%'; });
      btP.classList.toggle('hot', !!b.hot || Math.abs((b.u ?? 0) - 1) < 0.06);
    },
    // Chữ chấm trên đầu: text + màu (bộ máy) hoặc kind (perfect / good / miss / wall / finp / fing).
    judge(t, c) {
      const kind = JK[t] ? t : null, s = kind ? JK[t] : t, miss = kind === 'miss' || /^(Sớm quá|Nhấn muộn|Trượt|Lỡ|Hụt|Nhầm|Trúng|Buông|Chưa|Kéo|Giữ lâu|Nhả sớm|Lệch|Run|Khoá|Ùm|Quên|Sang số trễ)/.test(s);
      jt.textContent = s; jt.style.background = !kind && c && !miss ? `linear-gradient(#fff,${c})` : ''; if (!kind && c && !miss) { jt.style.webkitBackgroundClip = 'text'; jt.style.backgroundClip = 'text'; }
      jt.classList.toggle('miss', miss); jt.classList.toggle('sm', s.length > 12); jt.classList.remove('go'); void jt.offsetWidth; jt.classList.add('go');
    },
    combo(n) { if (n === lastCombo) return; if (n >= 2) { cb.classList.add('on'); cb.classList.remove('brk'); cbN.textContent = `x${n}`; bump(cbN); } else if (lastCombo >= 2) cb.classList.add('brk'); lastCombo = n; },
    // Vị trí bám: p = { feet:[x,y], hip:[x,y], head:[x,y], h } (px màn hình). Cửa sổ nhỏ: dải cố định 62 %.
    place(p, dt) {
      const W = innerWidth, H = innerHeight, k = 1 - Math.exp(-(dt || 0.016) / 0.15), sw = st.offsetWidth || 360, sh = st.offsetHeight || 140;
      const small = W < SMALL_W || !p, gw = gg.hidden ? 0 : gg.offsetWidth || 30, gh = gg.hidden ? 0 : gg.offsetHeight || 120;
      const want = { hd: p ? [p.head[0], p.head[1]] : [W / 2, H * 0.25] };
      if (side) { // HUD v4: MỘT cụm bên TRÁI nhân vật, cách mép trái ≥ max(120 px, 10 % màn), giữa theo thân; < 1100 px thu còn 320 px
        const narrow = W < SMALL_W; cl.classList.toggle('nw', narrow); put('clw', `${narrow}|${laneW}`, () => { cl.style.width = laneW > 340 ? `${narrow ? 360 : laneW + 40}px` : ''; });
        const cw = cl.offsetWidth || (narrow ? 320 : 380), chh = cl.offsetHeight || 300;
        // Neo NGAY CẠNH nhân vật (sideAnchor); y neo theo MÉP TRÊN: cụm cao / thấp đi (dòng PT, phản hồi) chỉ nở xuống, thanh chơi đứng yên ("khung xê xích").
        if (p) { const a = sideAnchor({ W, H, hip: p.hip, feet: p.feet, head: p.head, h: p.h, cw, chh, prev: clSide, drag: clDrag }); clSide = a.side; want.cl = [a.x, a.y]; }
        else want.cl = [Math.max(16, Math.min(W - cw - 16, W / 2 - cw / 2 + clDrag[0])), Math.max(64, Math.min(H - chh - 16, H * 0.55 - 150 + clDrag[1]))];
        if (clDragging) { pos.cl = want.cl.slice(); } // đang kéo: theo tay ngay, không làm mượt
      } else {
        want.st = small ? [W / 2 - sw / 2, H * 0.62] : [Math.min(W - sw - 8, Math.max(8, p.feet[0] - sw / 2)), Math.min(H - 24 - sh, Math.max(H * 0.3, p.feet[1] + 8))];
        want.gg = small ? [W / 2 - sw / 2 - 14 - gw, H * 0.62 - 130] : [Math.max(8, p.hip[0] - Math.max(34, (p.h || 200) * 0.22) - gw), p.hip[1] - 60]; // bên trái nhân vật (bơi)
      }
      fr.hidden = true;
      for (const key of side ? ['hd', 'cl'] : ['st', 'gg', 'hd']) {
        const w = want[key]; if (!w) continue; const c = (pos[key] ||= w.slice());
        if (key !== 'hd') { c[0] += (w[0] - c[0]) * k; c[1] += (w[1] - c[1]) * k; } else { c[0] = w[0]; c[1] = w[1]; }
        const node = { st, gg, hd, cl }[key];
        node.style.transform = `translate(${c[0].toFixed(1)}px,${c[1].toFixed(1)}px)${key === 'hd' ? ' translate(-50%,-100%)' : ''}`;
      }
    },
    // Chớp màn 1 khung: trắng (va chạm), đỏ viền (né trượt bị bao va).
    flash(kind = 'white') { const d = document.createElement('div'); d.className = 'fl go'; d.style.background = kind === 'red' ? 'none' : '#ffffffcc'; if (kind === 'red') d.style.boxShadow = 'inset 0 0 0 10px #ef4444, inset 0 0 60px #ef4444aa'; el.appendChild(d); setTimeout(() => d.remove(), 200); },
    // Chữ K.O.! 120 px vàng → đỏ đập giữa màn (+ "SUPER!").
    ko(sub) { const d = document.createElement('div'); d.className = 'ko'; d.innerHTML = `K.O.!${sub ? `<small>${esc(sub)}</small>` : ''}`; el.appendChild(d); setTimeout(() => d.remove(), 1500); },
    // Thẻ hết bài: hạng S / A / B / C theo tỉ lệ (≥ 90 / 75 / 55 %).
    end({ ratio, stars, line, best, isNew }) {
      const g = ratio >= 0.9 ? 'S' : ratio >= 0.75 ? 'A' : ratio >= 0.55 ? 'B' : 'C', d = document.createElement('div'); d.className = 'end';
      d.innerHTML = `<div>Hết bài</div><div class="gr">${g}</div><div class="s">${[0, 1, 2].map((i) => `<span style="animation-delay:${0.35 + i * 0.2}s">${i < stars ? '⭐' : '☆'}</span>`).join('')}</div><div>${esc(line || '')}</div>${best != null ? `<div style="color:#fde047">${isNew ? '🏅 Kỷ lục mới!' : `Kỷ lục ${best}`}</div>` : ''}`;
      st.style.visibility = 'hidden'; el.appendChild(d); return g;
    },
    remove() { el.remove(); },
  };
  return S;
}
