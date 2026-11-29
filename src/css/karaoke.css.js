// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// CSS màn Karaoke (src/karaoke/ui.js). Chèn một lần khi chunk nạp. PC trước.
export default `
.ka-back{position:fixed;inset:0;z-index:96;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(8,4,18,.66)}
.ka-win{width:min(1180px,100%);height:min(720px,calc(100vh - 32px));display:flex;flex-direction:column;overflow:hidden;background:#140f22;color:#ede9fe;border:1px solid #4c2a74;border-radius:18px;box-shadow:0 24px 80px #000a;font:14px system-ui,-apple-system,"Segoe UI",sans-serif}
.ka-head{display:flex;align-items:center;gap:12px;padding:14px 20px;background:linear-gradient(90deg,#2a0f2f,#1a1030);border-bottom:1px solid #3b2557}
.ka-head h2{margin:0;font-size:20px}.ka-head .sub{color:#c4b5fd;font-size:12px}.ka-head .sp{flex:1}
.ka-chip{padding:3px 10px;border-radius:8px;background:#f472b6;color:#3b0a26;font-weight:700;font-size:12px}
.ka-b{padding:8px 14px;border-radius:10px;border:1px solid #3f2d5c;background:#241a38;color:#ede9fe;font:600 13px inherit;cursor:pointer}.ka-b:hover{background:#2f2348}
.ka-b.go{background:linear-gradient(90deg,#e879f9,#a855f7);border:0;color:#fff;font-size:15px}.ka-b.warn{border-color:#7f1d1d;color:#fca5a5;background:#2a1220}
.ka-b:disabled{opacity:.45;cursor:default}
.ka-body{flex:1;display:flex;flex-direction:column;min-height:0;padding:14px 20px;gap:12px}
.ka-tabs{display:flex;gap:8px}.ka-tabs button{padding:8px 14px;border-radius:10px 10px 0 0;border:0;background:#1f1733;color:#c4b5fd;font:600 14px inherit;cursor:pointer}.ka-tabs button.on{background:#2c2045;color:#fff;box-shadow:inset 0 -2px #e879f9}
.ka-row{display:flex;gap:10px}.ka-in{flex:1;padding:11px 14px;border-radius:12px;border:2px solid #7e22ce;background:#1c1530;color:#fff;font:15px inherit;outline:none}
.ka-main{flex:1;display:flex;gap:16px;min-height:0}.ka-list{flex:1.3;overflow:auto;display:flex;flex-direction:column;gap:6px;padding-right:4px}
.ka-cap{color:#a78bfa;font-size:12px;letter-spacing:.04em;text-transform:uppercase;margin:4px 0}
.ka-it{display:flex;gap:12px;align-items:center;padding:8px;border-radius:12px;background:#1b1430;border:1px solid transparent;cursor:pointer}.ka-it:hover{background:#231a3c}.ka-it.on{border-color:#c084fc;background:#2b1d46}
.ka-th{position:relative;width:96px;height:54px;flex:none;border-radius:8px;overflow:hidden;background:linear-gradient(135deg,#3730a3,#be185d)}.ka-th img{width:100%;height:100%;object-fit:cover}
.ka-th i{position:absolute;right:4px;bottom:3px;padding:0 4px;border-radius:4px;background:#000c;color:#fff;font:600 11px inherit;font-style:normal}
.ka-it .tx{flex:1;min-width:0}.ka-it .t{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ka-it .c{color:#a99dc9;font-size:12px;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ka-tag{margin-left:6px;padding:1px 6px;border-radius:6px;background:#14532d;color:#86efac;font-size:11px;font-weight:600}
.ka-it .me{text-align:right;color:#a99dc9;font-size:12px}.ka-it .me b{display:block;color:#facc15;font-size:15px}
.ka-more{padding:12px;border-radius:12px;border:1px dashed #7f1d1d;background:#1f1020;color:#fca5a5;font-weight:600;cursor:pointer;display:flex;justify-content:space-between;gap:8px}.ka-more small{color:#d4c5f9;font-weight:400}
.ka-note{color:#a99dc9;font-size:12px;padding:6px 2px}.ka-err{color:#fca5a5}
.ka-side{flex:1;display:flex;flex-direction:column;gap:12px;padding:16px;border-radius:14px;background:#1b1430;border:1px solid #33264d;overflow:auto}
.ka-pv{aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:linear-gradient(135deg,#3730a3,#be185d)}.ka-pv img{width:100%;height:100%;object-fit:cover}
.ka-side h3{margin:0;font-size:18px}.ka-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.ka-stats div{padding:8px 10px;border-radius:10px;background:#130e22;color:#a99dc9;font-size:12px}.ka-stats b{display:block;color:#fff;font-size:18px;margin-top:2px}
.ka-foot{display:flex;align-items:center;gap:14px;padding:10px 20px;border-top:1px solid #2c2045;color:#c4b5fd;font-size:13px}.ka-foot .sp{flex:1}.ka-foot b{color:#facc15}
.ka-meter{width:120px;height:8px;border-radius:4px;background:#2c2045;overflow:hidden}.ka-meter i{display:block;height:100%;width:0;background:#22c55e;transition:width .08s}
.ka-sing{flex:1;display:flex;gap:16px;min-height:0}.ka-vid{flex:2.2;display:flex;flex-direction:column;gap:10px;min-width:0}
.ka-yt{position:relative;flex:1;border-radius:14px;overflow:hidden;background:#000}.ka-yt iframe,.ka-yt>div{position:absolute;inset:0;width:100%;height:100%;border:0}
.ka-cd{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#000c;color:#fde047;font:800 96px inherit;z-index:2}.ka-cd small{font:500 15px inherit;color:#e9d5ff}
.ka-praise{position:absolute;top:12%;left:0;right:0;text-align:center;font:800 30px inherit;color:#fde047;text-shadow:0 0 18px #f59e0b;z-index:2;pointer-events:none;animation:kaP 2s ease-out forwards}
@keyframes kaP{0%{opacity:0;transform:scale(.7)}15%{opacity:1;transform:scale(1.05)}80%{opacity:1}100%{opacity:0}}
.ka-ctl{display:flex;align-items:center;gap:10px}.ka-prog{flex:1;height:6px;border-radius:3px;background:#2c2045;overflow:hidden}.ka-prog i{display:block;height:100%;width:0;background:#e879f9}
.ka-ctl input[type=range]{width:90px;accent-color:#c4b5fd}
.ka-live{flex:1;display:flex;flex-direction:column;gap:12px;min-width:240px}.ka-ring{position:relative;width:170px;height:170px;margin:4px auto}.ka-ring svg{width:100%;height:100%;transform:rotate(-90deg)}
.ka-ring b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:800 46px inherit;color:#fff}
.ka-bar{font-size:13px}.ka-bar div{height:8px;border-radius:4px;background:#2c2045;margin-top:5px;overflow:hidden}.ka-bar i{display:block;height:100%;width:0;transition:width .3s}
.ka-pitch{width:100%;height:64px;border-radius:10px;background:#130e22}
.ka-ask{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);z-index:3;padding:16px 20px;border-radius:14px;background:#1f1633;border:1px solid #a78bfa;display:flex;gap:10px;align-items:center}
.ka-res{flex:1;display:flex;align-items:center;justify-content:center;min-height:0;overflow:auto}.ka-card{position:relative;overflow:hidden;width:min(920px,100%);margin:auto;padding:12px 26px 16px;border-radius:18px;background:#120d1f;border:2px solid #e879f9;box-shadow:0 0 60px #a855f755;text-align:center}
.ka-song{color:#c4b5fd;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 110px}
.ka-sring{position:relative;width:156px;height:156px;margin:6px auto 2px}.ka-sring svg{width:100%;height:100%;transform:rotate(-90deg);filter:drop-shadow(0 0 14px #e879f977)}
.ka-sring .in{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}.ka-sring b{font-size:72px;font-weight:900;line-height:1;color:#fff;letter-spacing:-2px}.ka-sring small{color:#a7a3c4;font-size:13px;margin-top:2px}
.ka-verd{display:flex;align-items:center;justify-content:center;gap:12px;font-size:24px;font-weight:900;color:#fff}.ka-st{color:#facc15;font-size:26px;letter-spacing:2px}.ka-st i{font-style:normal;color:#3b2f63}
.ka-next{margin:2px 0 10px;font-size:13.5px;color:#a7a3c4}.ka-next b{color:#facc15}
.ka-parts{display:grid;grid-template-columns:1fr 1fr;gap:8px;text-align:left}
.ka-pt{background:#1a1530;border:1px solid #2f2752;border-radius:14px;padding:9px 14px}.ka-pt.best{border-color:#22c55e99;box-shadow:0 0 0 1px #22c55e44 inset}.ka-pt.weak{border-color:#f59e0b99}
.ka-pt .r1{display:flex;align-items:center;gap:8px}.ka-pt .ic{font-size:19px}.ka-pt .nm{font-weight:800;font-size:16px;color:#fff}
.ka-pt em{font-style:normal;font-size:11.5px;font-weight:800}.ka-pt em.g{color:#4ade80}.ka-pt em.w{color:#fbbf24}
.ka-pt .tag{margin-left:auto;font-size:12px;font-weight:800;border-radius:20px;padding:2px 10px}
.ka-pt .t4{background:#14532d;color:#86efac}.ka-pt .t3{background:#1e3a5f;color:#93c5fd}.ka-pt .t2{background:#422006;color:#fcd34d}.ka-pt .t1{background:#3b0d0d;color:#fca5a5}.ka-pt .t0{background:#2a2545;color:#a7a3c4}
.ka-pt .q{font-size:12px;color:#8a83ad;margin:2px 0 6px 27px}
.ka-seg{display:flex;gap:3px;margin-left:27px}.ka-seg span{flex:1;height:9px;border-radius:3px;background:#2a2545}.ka-seg span.on{background:linear-gradient(90deg,#e879f9,#a855f7)}.ka-pt.best .ka-seg span.on{background:linear-gradient(90deg,#4ade80,#22c55e)}
.ka-pt .r3{display:flex;align-items:baseline;margin:6px 0 0 27px;font-size:13px;color:#d6d3f0}.ka-pt .r3 b{margin-left:auto;font-size:15px;color:#fff}.ka-pt .r3 small{color:#8a83ad;font-weight:600}
.ka-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:12px 0 0}.ka-chips:empty{display:none}.ka-chips span{padding:5px 14px;border-radius:999px;border:1px solid #a16207;background:#2a1d08;color:#fde68a;font-weight:700;font-size:13px}
.ka-saved{color:#a99dc9;font-size:13px;margin:10px 0 12px}.ka-saved b{color:#4ade80}.ka-saved b.no{color:#fca5a5}.ka-acts{justify-content:center;flex-wrap:wrap}
.ka-rec{position:absolute;top:18px;right:22px;padding:6px 12px;border-radius:10px;background:#fde047;color:#3b2a00;font-weight:800;transform:rotate(4deg)}
.ka-conf{position:absolute;width:8px;height:12px;top:-10px;animation:kaF 2.4s linear forwards}@keyframes kaF{to{transform:translateY(560px) rotate(540deg);opacity:0}}
`;
