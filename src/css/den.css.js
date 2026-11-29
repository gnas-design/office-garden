// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// CSS Đảo Đền An Lành (src/den/index.js): thẻ quẻ lá xăm 2 cột + hoá giải (mockup 13–15, src/den/card.js), lớp phủ lắc xăm (src/den/lac.js), sổ quẻ + bong bóng am (mockup 04), bảng Quẻ cả nhà (mockup 06), gợi ý phím.
export const DEN_CSS = `.den-ov{position:fixed;inset:0;z-index:70;display:grid;place-items:center;background:#0005;font:600 14px/1.4 Inter,system-ui,sans-serif;color:#431407}
.den-card{position:relative;width:min(500px,calc(100vw - 32px));max-height:calc(100vh - 40px);overflow:auto;background:#fffaf0;border:6px solid #c2410c;border-radius:26px;padding:22px 24px 14px;box-shadow:0 0 0 4px #fde7c8,0 18px 50px #0006}
.den-card .hd{display:flex;justify-content:space-between;align-items:center}.den-card .bac{font-weight:900;font-size:21px;color:#b45309}.den-card .no{background:#fed7aa;border-radius:10px;padding:2px 10px;font-weight:800;color:#9a3412}
.den-card h2{margin:6px 0 2px;text-align:center;font-size:28px;color:#7c2d12}.den-card h2 small{font-size:16px;font-weight:800}
.den-card.den-que{width:min(820px,calc(100vw - 32px));height:min(600px,calc(100vh - 40px));max-height:none;display:flex;padding:0;overflow:hidden;border:0;border-radius:22px;box-shadow:0 0 0 3px #fde68a,0 0 0 9px var(--band),0 24px 60px #000a;background:#fbf3e2 repeating-linear-gradient(0deg,#0000 0 3px,#a1620708 3px 4px)}
.den-que.solved{box-shadow:0 0 0 3px #fde68a,0 0 0 9px #ca8a04,0 24px 60px #000a}
.den-que .strip{width:190px;flex:none;background:linear-gradient(90deg,var(--band),var(--band2) 50%,var(--band));color:#fde68a;display:flex;flex-direction:column;align-items:center;padding:16px 0 14px;position:relative}
.den-que .strip:after{content:"";position:absolute;inset:7px;border:2px solid #fde68a88;border-radius:12px;pointer-events:none}
.den-que .strip .top{font:900 15px/1 "Kaiti SC","STKaiti","KaiTi","Songti SC",serif;letter-spacing:3px;opacity:.9}
.den-que .strip .num{font:900 40px/1.05 "Kaiti SC","STKaiti","KaiTi","Songti SC",serif;writing-mode:vertical-rl;margin:12px 0 8px;text-shadow:0 2px 0 #0004}.den-que .strip .num.n4{font-size:33px}.den-que .strip .num.n5{font-size:28px}
.den-que .strip .poem{writing-mode:vertical-rl;font:700 22px/1.75 "Kaiti SC","STKaiti","KaiTi","Songti SC",serif;color:#fff7e0;height:250px;letter-spacing:3px}
.den-que .strip .arab{margin-top:auto;background:#fde68a;color:var(--band);font-weight:900;border-radius:10px;padding:2px 12px;font-size:15px}
.den-que .main{flex:1;min-width:0;padding:20px 26px 14px;display:flex;flex-direction:column;position:relative;overflow:auto}
.den-que .seal{position:absolute;right:22px;top:16px;width:84px;height:84px;border-radius:50%;border:4px solid var(--seal);color:var(--seal);display:grid;place-items:center;transform:rotate(-12deg);text-align:center;background:radial-gradient(circle,#fff0 55%,#fff6 56%);box-shadow:inset 0 0 0 3px #fff8,inset 0 0 0 5px var(--seal)}
.den-que .seal b{font:900 34px/1 "Kaiti SC","STKaiti","KaiTi","Songti SC",serif;display:block}.den-que .seal small{font-weight:900;font-size:12px;letter-spacing:.5px}
.den-que .kick{font-size:13px;font-weight:800;color:#a16207;letter-spacing:1px;text-transform:uppercase;padding-right:96px}
.den-que h2{margin:2px 0 0;text-align:left;font:900 30px/1.15 Georgia,"Times New Roman",serif;color:#5b1d0b;padding-right:96px}
.den-que .hz{font:700 15px "Kaiti SC","STKaiti","KaiTi","Songti SC",serif;color:#a16207;margin-top:2px}.den-card.den-que .again,.den-que .vui{text-align:left;margin:4px 0 0;font-size:13px}.den-que .vui{color:#64748b;font-weight:700}
.den-que .hv{display:grid;margin:10px 0 8px;font:italic 600 15px/1.4 Georgia,serif;color:#7c2d12;padding:10px 14px;border-left:4px solid var(--seal);background:#fff8}
.den-que .ng{font-size:14.5px;line-height:1.5;color:#431407;margin-bottom:10px}.den-que .ng b{color:#9a3412}
.den-que .six{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}.den-que .six div{background:#fff;border:1.5px solid #f3dcb5;border-radius:12px;padding:6px 9px;font-size:12.8px;line-height:1.35;color:#44403c}.den-que .six b{display:block;font-size:13.5px;color:#7c2d12;margin-bottom:1px}
.den-card.den-que .bt{margin-top:auto;padding-top:10px;align-items:center;justify-content:flex-start;flex-wrap:nowrap}.den-que .bt button{white-space:nowrap}.den-que .bt .fun{margin-left:auto;white-space:nowrap;font-size:11.5px;color:#a8a29e;font-weight:700}
.den-card.den-que .x{z-index:4;right:8px;top:6px}
.den-que .giai{display:flex;gap:12px;align-items:center;background:linear-gradient(90deg,#eef2ff,#fff);border:2px dashed #818cf8;border-radius:14px;padding:8px 12px;margin-bottom:8px;color:#312e81;font-size:13.5px;line-height:1.4}
.den-que .giai .bl{font-size:30px}.den-que .giai b{display:block;font-size:14.5px}.den-que .giai .dots{margin-left:auto;display:flex;gap:6px}
.den-que .giai .dots i{width:20px;height:20px;border-radius:50%;border:2px solid #818cf8;display:grid;place-items:center;font-style:normal;font-size:11px}.den-que .giai .dots i.f{background:#facc15;border-color:#ca8a04}
.den-que .stamp{position:absolute;left:18px;top:250px;width:156px;height:156px;border-radius:50%;border:5px double #dc2626;color:#dc2626;display:grid;place-content:center;text-align:center;transform:rotate(-16deg);background:#fff1;font:900 30px/1.05 "Kaiti SC","STKaiti","KaiTi","Songti SC",serif;box-shadow:0 0 0 2px #fde68a55;z-index:3;pointer-events:none}
.den-que .stamp small{display:block;font:900 13px Inter,sans-serif;margin-top:4px}.den-que.stamp-in .stamp{animation:den-stamp .45s cubic-bezier(.3,1.6,.5,1)}
@keyframes den-stamp{from{transform:rotate(-16deg) scale(2.2);opacity:0}to{transform:rotate(-16deg) scale(1);opacity:1}}
.den-que.open-anim{perspective:1400px}.den-que.open-anim .strip{animation:den-strip .5s ease-out}.den-que.open-anim .main{transform-origin:left center;animation:den-open .5s ease-out}
@keyframes den-strip{from{transform:scale(.4,.7);opacity:.3}to{transform:none;opacity:1}}@keyframes den-open{from{transform:rotateY(90deg);opacity:.2}to{transform:none;opacity:1}}
@media (max-width:860px){.den-card.den-que{flex-direction:column;height:auto;max-height:calc(100vh - 40px);overflow:auto}.den-que .strip{width:auto;height:120px;flex-direction:row;gap:12px;padding:10px 16px}.den-que .strip .num,.den-que .strip .poem{writing-mode:horizontal-tb;height:auto;font-size:15px;line-height:1.4;margin:0}.den-que .strip .num{font-size:24px}.den-que .strip .arab{margin:0 0 0 auto}.den-que .stamp{top:10px;left:auto;right:120px;width:100px;height:100px;font-size:20px}.den-que .six{grid-template-columns:1fr 1fr}.den-card.den-que .bt{flex-wrap:wrap}}
.den-lac{position:fixed;inset:0;z-index:72;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 55%,#1c0a0480,#0a0402d0);font:900 14px Inter,system-ui,sans-serif;color:#fde68a;user-select:none;animation:den-fade .3s}
.den-lac .lx-t{font-size:24px;text-shadow:0 2px 6px #000}.den-lac .lx-beads{display:flex;gap:9px;margin:14px 0 4px}.den-lac .lx-beads i{width:18px;height:18px;border-radius:50%;background:#fde68a33;border:2px solid #fde68a88;transition:.12s}.den-lac .lx-beads i.f{background:#fbbf24;border-color:#fde68a;box-shadow:0 0 10px #fbbf24}
.den-lac .lx-stage{position:relative;width:300px;height:360px;cursor:pointer;transform:scale(1.15);animation:den-up .3s ease-out}.den-lac .lx-stage>svg{position:absolute;inset:0;overflow:visible}
.den-lac .lx-hint{margin-top:22px;color:#fef3c7;font-size:16px;min-height:24px}.den-lac kbd{background:#fde68a;color:#7c2d12;border-radius:6px;padding:1px 9px;font:900 15px Inter,sans-serif;box-shadow:0 3px 0 #b45309}
.den-lac .lx-esc{position:absolute;right:18px;bottom:14px;color:#fef3c799;font-size:12px}
.den-lac.nudge .lx-hint{animation:den-blink .8s infinite}.den-lac.nudge .tb{animation:den-wob .9s infinite}
.den-lac .lx-pop{position:absolute;top:30%;font-size:28px;color:#fde68a;text-shadow:0 2px 6px #000;pointer-events:none;transform:rotate(var(--r));animation:den-pop .7s ease-out forwards}
.den-lac .lx-que{position:absolute;left:120px;top:-20px;width:60px;height:150px;opacity:0;pointer-events:none}.den-lac .lx-que b{position:absolute;left:50%;top:46px;transform:translateX(-50%);writing-mode:vertical-rl;font:900 12px/1 "Kaiti SC","STKaiti","KaiTi","Songti SC",serif;color:#7f1d1d}
.den-lac.out .body{opacity:.55;transition:opacity .2s}.den-lac.out .lx-que{animation:den-que .6s ease-out forwards}
@keyframes den-fade{from{opacity:0}}@keyframes den-up{from{transform:translateY(80px) scale(1.15);opacity:0}}@keyframes den-blink{50%{opacity:.3}}@keyframes den-wob{25%{transform:rotate(-3deg)}75%{transform:rotate(3deg)}}
@keyframes den-pop{from{opacity:1;margin-top:0}to{opacity:0;margin-top:-40px}}
@keyframes den-que{0%{opacity:1;transform:translate(0,70px) rotate(0) scale(.7)}45%{opacity:1;transform:translate(30px,-30px) rotate(220deg) scale(1.1)}100%{opacity:1;transform:translate(115px,60px) rotate(372deg) scale(1.6);filter:drop-shadow(0 0 14px var(--glow))}}
.den-toast{position:fixed;left:50%;bottom:172px;transform:translateX(-50%);z-index:75;background:#14532d;color:#dcfce7;font:800 15px Inter,system-ui,sans-serif;border-radius:14px;padding:9px 18px;box-shadow:0 8px 24px #0006;pointer-events:none;animation:den-fade .3s}
.den-book .row b i{font-style:normal;margin-left:4px}
.den-card .bt{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}.den-card button{font:800 14px Inter,system-ui,sans-serif;border-radius:12px;padding:9px 14px;border:2px solid #c2410c;background:#fff;color:#9a3412;cursor:pointer}
.den-card button.ok{background:#ea580c;color:#fff}.den-card button.lock{border-color:#d6d3d1;background:#e7e5e4;color:#78716c;cursor:default}
.den-card .again{text-align:center;color:#c2410c;font-weight:800;margin:-4px 0 8px}.den-card .ft{text-align:center;color:#a8a29e;font-size:12px;margin-top:12px}
.den-card .x{position:absolute;right:12px;top:10px;border:0;background:none;font-size:20px;padding:2px 6px;color:#9a3412}
.den-book h3{margin:0 0 8px;color:#9a3412;font-size:20px}.den-book .row{display:flex;justify-content:space-between;padding:7px 2px;border-bottom:1px solid #fde7c8}
.den-book .row:last-of-type{border:0}.den-book .empty{color:#a8a29e;padding:10px 0}.den-book .note{color:#a8a29e;font-size:12px;margin-top:8px;display:block;text-shadow:none;animation:none}
.den-hint{position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:55;background:#7c2d12;color:#fff7ed;border-radius:12px;padding:6px 14px;font:800 14px Inter,system-ui,sans-serif;box-shadow:0 6px 18px #0004;pointer-events:none;white-space:pre-line;text-align:center}
.den-bub{width:240px;background:#fff;border:3px solid var(--c,#16a34a);border-radius:14px;padding:8px 11px;font:600 13px/1.35 Inter,system-ui,sans-serif;color:#1c1917;box-shadow:0 8px 20px #0003;pointer-events:none;transform:translateY(-8px)}
.den-bub b{display:block;font-size:14px}.den-bub small{display:block;color:#78716c;margin-top:3px;font-size:11.5px}
.den-hint.big{font-size:17px;padding:8px 18px;bottom:120px}
.den-tag.co-tbl{font-size:15px;padding:3px 11px;border-width:3px}
.den-sign{font:800 13px/1.35 Inter,system-ui,sans-serif;color:#fff7ed;background:#92400ef0;border:2px solid #fde68a;border-radius:9px;padding:4px 10px;white-space:pre-line;text-align:center;box-shadow:0 4px 12px #0005;pointer-events:none}
.den-chao{position:fixed;left:16px;top:178px;z-index:56;width:300px;background:#fffaf0;color:#431407;border:3px solid #ea580c;border-radius:16px;padding:12px 14px;font:600 13.5px/1.45 Inter,system-ui,sans-serif;box-shadow:0 12px 30px #0006}
.den-chao b{font-size:16px;color:#9a3412}.den-chao ul{margin:6px 0 10px;padding-left:4px;list-style:none}
.den-chao .row{display:flex;gap:6px;flex-wrap:wrap}.den-chao button{font:800 13px Inter,system-ui,sans-serif;border:2px solid #fdba74;background:#fff;color:#7c2d12;border-radius:10px;padding:5px 10px;cursor:pointer}.den-chao button.ok{background:#ea580c;border-color:#ea580c;color:#fff}
.den-q{position:fixed;left:16px;top:140px;z-index:55;font:800 13px Inter,system-ui,sans-serif;background:#fffaf0;color:#9a3412;border:2px solid #fdba74;border-radius:10px;padding:4px 10px;cursor:pointer}
.den-tag{font:800 12px Inter,system-ui,sans-serif;color:#3b0764;background:#faf5ffe8;border:2px solid var(--c,#8b5cf6);border-radius:9px;padding:1px 8px;white-space:nowrap;pointer-events:none}
.den-tag.den-tag-am{font-size:8px;padding:0 5px;border-width:1.5px;border-radius:6px}
.den-la-tag{--c:#84cc16;color:#1a2e05;background:#f7fee7ee}.den-la-tag.new{animation:den-la-bl 1.4s ease-in-out infinite}@keyframes den-la-bl{50%{border-color:#d9f99d;box-shadow:0 0 10px #a3e635}}
`;
