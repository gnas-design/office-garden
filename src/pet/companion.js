// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Màn "Đồng hành" (G2) và chải lông thanh dọc (G3) của Vườn Pet. Thiết kế
// mockup đã duyệt, pet-chai-long.html, pet-am-thuc.html; luật …; bảo mật.
// Mọi thứ chạy ở máy: thanh Thoải mái, phản ứng, Kiên nhẫn, thanh chải. Gửi Worker chỉ ý định qua store (lô 60 s ở màn này):
// `play` { taps, snacks } (máy chủ tự tính Vui, áp trần), `stroke` khi chải thành công, `sulk` khi chạm −50 với pet của mình.
// Tên pet / người chỉ vào DOM bằng textContent (F5). Không tin relay.
import { sheenOf, markSheen, sheenZone, brushWaitMs, BRUSH_AGAIN_BELOW, FILL, fillOf, fillWaitMs } from './sheen.js';
import * as THREE from 'three';
import { BAT_REACT, BAT_ANIM, BAT_RELAX, BAT_SULK, BAT_JOY, BAT_LABEL, BAT_SNACK, BAT_FOOD, BAT_ZONES, BAT_ZONE_NAME, BAT_BATH, batZone, batPart } from './batPlay.js'; // 🦇 Píp (loài 'bat', ô 21)

const CSS = `.pc{position:fixed;inset:0;z-index:40;pointer-events:none;font:14px/1.4 Inter,system-ui,sans-serif;color:#e8ecf5}.pc[hidden]{display:none}
.pc>*{pointer-events:auto}.pc [hidden]{display:none!important}.pc .ts{text-shadow:0 1px 2px rgba(0,0,0,.8),0 0 12px rgba(0,0,0,.5)}
.pc-gl{background:rgba(15,20,38,.82);border:1px solid rgba(255,255,255,.08);border-radius:14px;backdrop-filter:blur(6px)}
.pc-title{position:absolute;left:160px;top:84px;font-size:22px;font-weight:600;pointer-events:none}
.pc-pill{position:absolute;top:80px;border-radius:999px;padding:7px 14px;font:600 13px Inter,system-ui,sans-serif;color:#e8ecf5;background:rgba(15,20,38,.82);border:1px solid rgba(255,255,255,.18);cursor:pointer}
.pc-exit{right:14px}.pc-mode{right:150px;background:#ec4899;border-color:#ec4899;color:#fff;box-shadow:0 0 18px rgba(236,72,153,.6);cursor:default}
.pc-info{position:absolute;left:36px;bottom:130px;width:380px;max-width:calc(100vw - 260px);padding:14px 18px;box-sizing:border-box}
.pc-nm{display:flex;align-items:baseline;gap:10px;border-left:3px solid #f472b6;padding-left:12px;margin-left:-18px}.pc-nm b{font-size:26px;font-weight:700;white-space:nowrap}.pc-nm span{font-size:13px;color:#8b93a7}
.pc-st{display:flex;gap:8px;margin:12px 0 10px}.pc-st i{flex:1;font-style:normal;display:flex;align-items:center;justify-content:center;height:40px;border-radius:10px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08);font-size:20px;opacity:.55;filter:grayscale(1)}
.pc-st i.on{opacity:1;filter:none;background:rgba(236,72,153,.18);border-color:rgba(244,114,182,.7);box-shadow:0 0 16px rgba(236,72,153,.45)}
.pc-row{display:flex;justify-content:space-between;font-size:13px;margin-bottom:5px}.pc-row span{color:#8b93a7}.pc-row span b{color:#e8ecf5}
.pc-sh{margin-top:9px}.pc-shb i{transition:width .4s,background .4s}.pc-sub.pc-shsub{max-width:118px;white-space:normal;text-align:center;opacity:.7;font-size:11px;line-height:1.25;margin:2px auto 0}
.pc-bar{height:7px;border-radius:4px;background:rgba(229,231,235,.22);overflow:hidden}.pc-bar i{display:block;height:100%;background:#f472b6;border-radius:4px;transition:width .4s}
.pc-log{margin-top:12px;font-size:12px;color:#8b93a7;font-style:italic}
.pc-col{position:absolute;right:68px;top:max(96px,min(242px,calc(100vh - 560px)));max-height:calc(100vh - 140px);width:160px;display:flex;flex-direction:column;align-items:center;gap:clamp(10px,3vh,28px)}
.pc-col::before{content:"";position:absolute;left:50%;top:40px;bottom:70px;width:1px;background:linear-gradient(180deg,transparent,rgba(255,255,255,.85) 20%,rgba(255,255,255,.85) 80%,transparent);box-shadow:0 0 8px rgba(255,255,255,.7)}
.pc-btn{position:relative;display:flex;flex-direction:column;align-items:center;gap:8px;width:160px;cursor:pointer}.pc-btn.dim{opacity:.45}
.pc-rb{position:relative;width:72px;height:72px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:30px;line-height:1;background:rgba(15,20,38,.72);border:1.5px solid rgba(255,255,255,.6);box-shadow:0 0 0 5px rgba(255,255,255,.07),0 0 26px rgba(255,255,255,.28),inset 0 0 14px rgba(255,255,255,.12);transition:transform .1s}
.pc-btn:hover .pc-rb{border-color:#f472b6;background:rgba(236,72,153,.22);box-shadow:0 0 0 5px rgba(244,114,182,.18),0 0 34px rgba(236,72,153,.6),inset 0 0 14px rgba(244,114,182,.3)}
.pc-btn.on .pc-rb,.pc-btn:active .pc-rb{background:#ec4899;border-color:#fff;box-shadow:0 0 0 5px rgba(244,114,182,.25),0 0 30px rgba(236,72,153,.75)}.pc-btn:active .pc-rb{transform:scale(.94)}
.pc-btn.lock{cursor:default}.pc-btn.lock .pc-rb{background:rgba(15,20,38,.5);border-color:rgba(255,255,255,.18);box-shadow:none}.pc-btn.lock .pc-rb>span{filter:grayscale(1);opacity:.4}
.pc-btn.lock .pc-rb::after{content:"🔒";position:absolute;right:-4px;bottom:-4px;width:24px;height:24px;border-radius:50%;background:#0f172a;border:1px solid rgba(255,255,255,.3);font-size:12px;display:flex;align-items:center;justify-content:center}
.pc-lbl{font-size:15px;font-weight:600}.pc-sub{font-size:12px;color:#8b93a7;margin-top:-4px;white-space:nowrap}
.pc-tip{position:absolute;right:-6px;top:-30px;white-space:nowrap;background:#0f172a;color:#fff;border-radius:999px;padding:5px 10px;font-size:11px;font-weight:600;box-shadow:0 6px 18px rgba(0,0,0,.4);pointer-events:none}
.pc-ring{position:absolute;left:80px;top:36px;width:340px;height:340px;margin:-170px 0 0 -170px;border-radius:50%;border:1px dashed rgba(255,255,255,.18);pointer-events:none}
.pc-fi{position:absolute;display:flex;align-items:center;gap:10px;white-space:nowrap;cursor:pointer}.pc-fi b{width:56px;height:56px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:26px;background:rgba(15,20,38,.8);border:1.5px solid rgba(255,255,255,.55);box-shadow:0 0 0 4px rgba(255,255,255,.06),0 0 18px rgba(255,255,255,.25);position:relative;flex:none}
.pc-fi .t{text-align:right;font-size:14px;font-weight:600}.pc-fi .t small{display:block;font-size:11px;color:#8b93a7;font-weight:500}.pc-fi:hover b{border-color:#f472b6}
.pc-fi.off{opacity:.45}.pc-fi.off b{filter:grayscale(1)}.pc-fi.hot b{border-color:#f472b6;background:rgba(236,72,153,.25);box-shadow:0 0 0 4px rgba(244,114,182,.2),0 0 26px rgba(236,72,153,.7)}.pc-fi.hot .t small{color:#fde68a}
.pc-fi.hot b::after{content:"⭐";position:absolute;right:-6px;top:-8px;width:22px;height:22px;border-radius:50%;background:#facc15;font-size:12px;display:flex;align-items:center;justify-content:center;box-shadow:0 0 10px rgba(250,204,21,.8)}
.pc-mini{position:absolute;left:50%;bottom:72px;transform:translateX(-50%);display:flex}.pc-mini i{position:relative;font-style:normal;font-size:20px;width:64px;text-align:center;cursor:pointer}.pc-mini i+i{border-left:1px solid rgba(255,255,255,.25)}
.pc-mini i.soon{opacity:.35;filter:grayscale(1);cursor:default}.pc-mini i:not(.soon):hover{transform:scale(1.15)}
.pc-hint{position:absolute;left:50%;bottom:132px;transform:translateX(-50%);white-space:nowrap;font-size:17px;font-weight:600;padding:9px 18px;border-radius:999px;background:rgba(15,20,38,.82);border:1px solid rgba(255,255,255,.1);pointer-events:none;transition:opacity .3s}.pc-hint:empty{opacity:0}
.pc-timer{position:absolute;left:160px;top:76px;display:flex;align-items:center;gap:12px;pointer-events:none}.pc-timer small{display:block;font-size:12px;color:#8b93a7;opacity:.7;white-space:nowrap}.pc-timer b{font-size:14px;font-weight:600}
.pc-clk{width:56px;height:56px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 0 14px rgba(236,72,153,.45)}.pc-clk i{width:48px;height:48px;border-radius:50%;background:rgba(15,20,38,.9);display:flex;align-items:center;justify-content:center;font-style:normal;font-size:14px;font-weight:700}
.pc-vbar{position:absolute;left:84px;top:160px;height:540px;width:14px;border-radius:8px;background:rgba(15,20,38,.75);border:1px solid rgba(255,255,255,.28);box-shadow:0 0 0 4px rgba(15,20,38,.35),0 0 18px rgba(0,0,0,.6);pointer-events:none}
.pc-vbar .neg{position:absolute;left:0;right:0;bottom:0;height:33.3%;border-radius:0 0 8px 8px;background:linear-gradient(180deg,rgba(239,68,68,.35),rgba(239,68,68,.75))}
.pc-vbar .fill{position:absolute;left:0;right:0;bottom:33.3%;background:linear-gradient(180deg,#bbf7d0,#d9f99d 60%,#ecfccb);box-shadow:0 0 14px rgba(190,242,100,.5);transition:height .25s,bottom .25s}.pc-vbar .fill.n{background:#ef4444;box-shadow:0 0 14px rgba(239,68,68,.6)}
.pc-vbar .zero{position:absolute;left:-6px;right:-6px;bottom:33.3%;height:2px;background:#fff;opacity:.85}
.pc-vbar .top{position:absolute;left:0;right:0;top:0;height:20%;border-radius:8px 8px 0 0;background:linear-gradient(180deg,rgba(74,222,128,.25),rgba(74,222,128,.08));border-bottom:1px dashed rgba(255,255,255,.35)}
.pc-mk{position:absolute;left:28px;white-space:nowrap;display:flex;align-items:center;gap:10px;font-size:15px;font-weight:600}.pc-mk::before{content:"";width:22px;height:1px;background:rgba(255,255,255,.7)}.pc-mk em{font-style:normal;font-size:12px;color:#c4cad8;font-weight:500}.pc-mk{text-shadow:0 1px 3px rgba(0,0,0,.7)}
.pc-glow{position:fixed;width:84px;height:84px;margin:-42px 0 0 -42px;border-radius:50%;pointer-events:none;z-index:6;background:radial-gradient(circle,rgba(255,236,150,.75),rgba(255,214,90,.35) 45%,rgba(255,214,90,0) 70%);animation:pcglow .75s ease-in-out infinite alternate}@keyframes pcglow{from{opacity:.45;transform:scale(.85)}to{opacity:1;transform:scale(1.1)}}
.pc-cap{position:absolute;left:-9px;width:32px;height:32px;display:flex;align-items:center;justify-content:center;font-size:17px}
.pc-knob{position:absolute;left:-13px;width:40px;height:40px;margin-bottom:-20px;filter:drop-shadow(0 2px 6px rgba(0,0,0,.6));transition:bottom .25s}
.pc-val{position:absolute;left:34px;margin-bottom:-10px;font-size:12px;color:#bbf7d0;font-weight:700;background:rgba(15,20,38,.7);padding:2px 7px;border-radius:999px;transition:bottom .25s}
.pc-vbar.shake{animation:pcShake .35s}@keyframes pcShake{25%{margin-left:-4px}75%{margin-left:4px}}
.pc-pat{position:absolute;left:-32px;bottom:-56px;font-size:15px;font-weight:600;display:flex;align-items:center;gap:8px;white-space:nowrap}.pc-pat span{font-size:13px;letter-spacing:1px}
.pc-fly{position:fixed;z-index:41;font-weight:800;white-space:nowrap;pointer-events:none;animation:pcRise 1.3s ease-out forwards;text-shadow:0 2px 2px rgba(0,0,0,.8)}
.pc-fly.ok{font-size:30px;color:#86efac;text-shadow:0 0 16px rgba(74,222,128,.7),0 2px 2px rgba(0,0,0,.8)}.pc-fly.bad{font-size:22px;color:#f87171}.pc-fly.c{font-size:16px;color:#f9a8d4}.pc-fly.e{font-size:26px}
.pc-yum{position:fixed;z-index:41;font-size:22px;font-weight:700;padding:10px 20px;border-radius:999px;background:rgba(255,255,255,.95);color:#1f2937;box-shadow:0 8px 24px rgba(0,0,0,.35);pointer-events:none;animation:pcRise 1.8s ease-out forwards}
@keyframes pcRise{from{transform:translateY(0);opacity:1}70%{opacity:1}to{transform:translateY(-60px);opacity:0}}
.pc-hand{position:fixed;z-index:42;width:90px;height:90px;margin:-30px 0 0 -20px;pointer-events:none}.pc-hand .h{position:absolute;left:10px;top:20px;font-size:46px;transform:rotate(-30deg);filter:drop-shadow(0 3px 6px rgba(0,0,0,.7))}.pc-hand .c{position:absolute;left:22px;top:0;font-size:34px;transform:rotate(-40deg);filter:drop-shadow(0 3px 6px rgba(0,0,0,.7))}
.pc-hand.push{animation:pcPush .4s}@keyframes pcPush{40%{transform:translate(-26px,8px)}}
body.pc-brush canvas{cursor:none!important}body.pc-open .pg-me,body.pc-open .pg-chip{display:none}
@media (max-height:799px){.pc-rb{width:52px;height:52px;font-size:24px}.pc-col::before{top:30px;bottom:60px}}`; // VP-1: cột nút co theo chiều cao màn, nút 52 px khi thấp

// Phản ứng khi bấm (mèo / chó ngửa bụng, heo lăn bùn, không lật nghiêng): [hoạt ảnh của pet-cat.js, chữ bay] theo loài và vùng đầu / thân / đuôi.
const REACT = {
  cat: { head: [['tilt', '🥰'], ['wink', '😼']], body: [['belly', '😸'], ['flop', '😌']], tail: [['wiggle', 'hmph']] },
  dog: { head: [['pant', '💕'], ['tongue', '🐶']], body: [['belly', '🐾'], ['bounce', '🎉']], tail: [['wiggle', '🍑']] },
  goose: { head: [['honk', 'HONK!']], body: [['flapjoy', '💕']], tail: [['hiss', 'QUÁC']] },
  pig: { head: [['snort', 'ủn ỉn']], body: [['wallow', 'ủn ỉn 🌀']], tail: [['bounce', '🎵']] },
  snake: { head: [['tongue', '😌']], body: [['sway', '🌀']], tail: [['stiff', '😳']] },
};
// "Sướng ố dề" (/ 12.2b): mỗi 4 lần bấm liên tiếp (cách nhau < 2 s). Mèo / chó: chuỗi 2–3 hành động theo seed (id pet + số lần hôm nay)
// không lặp chuỗi vừa rồi, mỗi hành động ≤ 1,2 s; heo lăn bùn, ngỗng vỗ cánh mạnh + tim, rắn rung lò xo. Kiểu Ngầu 2 hành động + hmph, Dễ thương 3 + nhiều tim.
const JOY = { cat: ['tilt', 'wink', 'bounce', 'belly', 'lick', 'wiggle', 'yawn'], dog: ['bounce', 'pant', 'tongue', 'wiggle', 'belly', 'tilt', 'yawn'] };
const JOY_ONE = { pig: 'wallow', goose: 'flapjoy', snake: 'boing', bat: BAT_JOY }, JOY_EMO = ['💕', '⭐', '🎵'], JOY_N = 4, JOY_GAP = 2000, JOY_STEP = 1100;
const ANIM = { // bored, chải đúng, chải sai, thành công, hết giờ / vươn vai, ăn
  cat: ['yawn', 'wink', 'alert', 'belly', 'yawn', 'lick'], dog: ['yawn', 'pant', 'alert', 'bounce', 'yawn', 'pant'], pig: ['yawn', 'snort', 'alert', 'wallow', 'yawn', 'snort'],
  goose: ['fluff', 'fluff', 'hiss', 'flap', 'flap', 'tilt'], snake: ['peek', 'tongue', 'hood', 'sway', 'sway', 'tongue'], bat: BAT_ANIM,
};
const SULKY = new Set(['😾', 'hmph']); // phản ứng dỗi: không kèm tim bay
const PLAY_LBL = { cat: 'Mèo?', dog: 'Gâu?', goose: 'Quác?', pig: 'Ột?', snake: 'Xì?', bat: BAT_LABEL };
const SNACK = { cat: ['🍪', 'Cá khô'], dog: ['🍪', 'Xương'], goose: ['🍪', 'Hạt'], pig: ['🍪', 'Táo'], snake: ['🍪', 'Trứng cút'], bat: BAT_SNACK }; // mockup: nút 🍪, tên món theo loài
const GRASS_SUB = { cat: 'mèo ngửi rồi hắt xì', dog: 'chó ngửi rồi hắt xì', goose: 'ngỗng nhai ngon lành', pig: 'heo nhai rau ráu', snake: 'rắn lờ đi…', bat: BAT_FOOD.grass[2] };
// Vùng chải (d4): thích +8, ghét −15, còn lại không tính. Mèo làm kỹ trước (G3); loài khác dùng bảng gần đúng.
const ZONES = {
  cat: { good: ['cam', 'tai', 'lung'], bad: ['bung', 'duoi', 'chan'] },
  dog: { good: ['tai', 'bung', 'lung'], bad: ['cam', 'duoi', 'chan'] },
  goose: { good: ['cam', 'lung'], bad: ['tai', 'bung', 'duoi', 'chan'] },
  pig: { good: ['bung', 'lung', 'tai'], bad: ['cam', 'chan'] },
  snake: { good: ['tai', 'lung'], bad: ['cam', 'duoi'] },
  bat: BAT_ZONES,
};
const ZONE_NAME = { cam: 'má, cằm', tai: 'sau tai', lung: 'lưng', bung: 'bụng', duoi: 'đuôi', chan: 'chân' };
const zoneName = (sp, z) => (sp === 'bat' && BAT_ZONE_NAME[z]) || ZONE_NAME[z];
// Nhật ký cảm xúc: câu mẫu theo seed, không lưu, không gửi. {n} tên pet, {o} tên một pet khác.
const LOGS = ['Sau khi đi dạo một vòng, {n} thấy hơi nhàm chán', '{n} vừa nằm phơi nắng ở bờ ao, lim dim', '{n} ngửi luống hoa rồi hắt xì một cái', '{n} đuổi theo một con bướm nhưng hụt', '{n} ngồi ngắm người qua lại ở cổng',
  '{n} vừa cãi nhau với {o}, giờ đang dỗi', '{n} và {o} vừa chạy vòng quanh ao', '{n} vươn vai một cái thật dài', '{n} liếm lông cho thật mượt', '{n} nhìn bạn chằm chằm, có vẻ muốn chơi'];
// chăm theo chỉ số thật của Worker, không theo trạng thái nhớ tạm. Tắm chỉ khi 🧼 Sạch < BATH_AGAIN_BELOW (tắm +20 nên ≥ 80 thì tắm là tràn).
export const BATH_AGAIN_BELOW = 80;
const BRUSH_MS = 45_000, LEAVE_MS = 60_000, SULK_MS = 2 * 3600_000, SOFT_N = 3, SOFT_MS = 30_000, BORED_N = 12, BORED_MS = 30_000;
const hash32 = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const p2 = (x) => String(x).padStart(2, '0'), hhmm = (ms) => { const d = new Date(ms); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

/**
 * g: { camera, controls, root, center (giữa vườn), pets (Map id → pet garden), KIND, store, data(), me(), toast(msg), feed(), serverNow(), walkTo(x, z, rot), camStop(), onModal(bool) }
 * Trả { enter(id), exit(), update(dt), get open(), reset() }.
 */
// Đạo cụ riêng theo loài: chỉ dựng khi vào màn Đồng hành, mọc lên 0,4 s, gỡ khi thoát; chỉ máy mình, không relay / D1.
// side: 1 = đặt bên phải pet (phía màn hình), 0 = ngay dưới / trước pet (bùn, ao).
export function makeProp(sp) {
  const G = new THREE.Group(), M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o });
  const add = (geo, mat, x, y, z, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); G.add(m); return m; };
  const disc = (r, c, y, o) => add(new THREE.CircleGeometry(r, 28), M(c, o), 0, y, 0, -Math.PI / 2);
  if (sp === 'cat') { // cột cào + nệm tròn
    add(new THREE.BoxGeometry(0.36, 0.04, 0.36), M('#8b6b4a'), 0, 0.02, 0); add(new THREE.CylinderGeometry(0.055, 0.055, 0.62, 12), M('#d9c29a'), 0, 0.35, 0);
    add(new THREE.BoxGeometry(0.3, 0.04, 0.3), M('#8b6b4a'), 0, 0.68, 0); add(new THREE.CylinderGeometry(0.26, 0.28, 0.07, 20), M('#f2a7c3'), 0.05, 0.035, 0.48);
    G.userData.side = 1;
  } else if (sp === 'dog') { // bóng tennis + xương
    add(new THREE.SphereGeometry(0.05, 12, 8), M('#c8e64b'), 0, 0.05, 0); const b = add(new THREE.CapsuleGeometry(0.025, 0.16, 4, 8), M('#f4ecd8'), 0.22, 0.03, 0.1, 0, Math.PI / 2);
    for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.035, 8, 6), M('#f4ecd8'), 0.22 + s * 0.1, 0.035, 0.1 + 0.02 * s);
    G.userData.side = 1; void b;
  } else if (sp === 'snake') { // cây khô cong 1,2 m, 2 cành, đá ở gốc
    const wood = M('#6b4a2f'), path = (pts, r) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))), 16, r, 6), wood, 0, 0, 0);
    path([[0, 0, 0], [0.05, 0.4, 0], [-0.04, 0.8, 0.02], [0.06, 1.2, 0]], 0.05); path([[0.0, 0.75, 0], [0.22, 0.95, 0.05], [0.36, 1.0, 0.08]], 0.025); path([[0.03, 0.5, 0], [-0.2, 0.62, -0.04]], 0.022);
    add(new THREE.DodecahedronGeometry(0.16, 0), M('#8a8f96'), 0.12, 0.06, 0.08); G.userData.side = 1;
  } else if (sp === 'pig') { // vũng bùn nhỏ 1,2 m (mép bùn nổi)
    disc(0.6, '#5b3a22', 0.012, { roughness: 0.35 }); add(new THREE.TorusGeometry(0.6, 0.04, 6, 28), M('#6b4a2f'), 0, 0.012, 0, -Math.PI / 2); G.userData.side = 0;
  } else if (sp === 'goose') { // ao nhỏ 1,5 m + bèo
    disc(0.78, '#7a7f87', 0.01); disc(0.72, '#3b82c4', 0.018, { roughness: 0.15, metalness: 0.1 });
    for (const [x, z] of [[0.3, 0.2], [-0.25, 0.35], [0.1, -0.4]]) { const l = add(new THREE.CircleGeometry(0.08, 10), M('#4d8f3a'), x, 0.022, z, -Math.PI / 2); void l; }
    G.userData.side = 0;
  } else return null;
  return G;
}
export function createCompanion(g) {
  const { camera, controls } = g, dom = controls.domElement;
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const comfort = new Map(), leftUntil = new Map(); let sparkAt = 0; // Thoải mái / pet bỏ đi 60 s (theo id pet, chỉ ở máy); ✨ lấp lánh 1 lần / 20 s khi lông mượt ≥ 60
  let cur = null, ui = null, saved = null;
  const sent = new Map(); // id pet → { taps, snacks } đã đưa vào lô nhưng Worker chưa trả số: giữ qua thoát / vào lại màn (trước đây nằm trong `cur`, vào lại là mất)
  const sentOf = (id) => { let s = sent.get(id); if (!s) sent.set(id, (s = { taps: 0, snacks: 0 })); return s; };
  const now = () => performance.now();
  const kindOf = (p) => g.KIND[p.kind], spOf = (p) => kindOf(p).sp.id;
  const nameOf = () => cur.p.d.name;

  // ---------- Khoá dỗi chải: pet mình theo Worker (sulkUntil), pet người khác lưu ở máy người chải ----------
  const SK = 'pet-sulk';
  const localLocks = () => { try { return JSON.parse(localStorage.getItem(SK) || '{}'); } catch { return {}; } };
  const bumpBrushN = (id) => { try { const k = `pet-brush-n:${id}`, n = (Number(localStorage.getItem(k)) || 0) + 1; localStorage.setItem(k, String(Math.min(n, 99))); return n; } catch { return 99; } }; // số lượt chải pet này ở máy này (chế độ riêng tư: coi như đã quen)
  const lockUntil = (d) => Math.max(d.sulkUntil || 0, localLocks()[d.id] || 0);
  const setLocalLock = (id, until) => { const m = localLocks(); m[id] = until; for (const k of Object.keys(m)) if (m[k] < Date.now()) delete m[k]; try { localStorage.setItem(SK, JSON.stringify(m)); } catch { /* chế độ riêng tư */ } };

  // ---------- Dựng giao diện (một lần) ----------
  function build() {
    const r = mk('div', 'pc'); r.hidden = true;
    r.innerHTML = `<div class="pc-title ts"></div><button class="pc-pill pc-exit" data-x>← Thoát (Esc)</button><div class="pc-pill pc-mode" hidden>🪮 Chải</div>
<div class="pc-info pc-gl"><div class="pc-nm"><b></b><span></span></div><div class="pc-st"><i title="Buồn ngủ">💤</i><i title="Đói">🍖</i><i title="Chuồng dơ">💩</i></div>
<div class="pc-row"><b>Thoải mái</b><span></span></div><div class="pc-bar"><i></i></div><div class="pc-row pc-sh"><b>✨ Lông mượt</b><span></span></div><div class="pc-bar pc-shb"><i></i></div><div class="pc-row pc-sh pc-wt"><b>💧 Nước</b><span></span></div><div class="pc-bar pc-wtb"><i></i></div><div class="pc-log"></div></div>
<div class="pc-col"><div class="pc-btn" data-b="play"><div class="pc-rb"><span>🐾</span></div><div class="pc-lbl ts"></div><div class="pc-sub ts">Chơi</div></div>
<div class="pc-btn" data-b="brush"><div class="pc-rb"><span>🪮</span></div><div class="pc-lbl ts">Chải</div><div class="pc-sub ts pc-shsub" hidden></div></div>
<div class="pc-btn" data-b="food"><div class="pc-rb"><span>🍖</span></div><div class="pc-lbl ts">Ẩm thực</div><div class="pc-sub ts"></div><div class="pc-foods" hidden><div class="pc-ring"></div></div></div>
<div class="pc-btn" data-b="bath"><div class="pc-rb"><span>🛁</span></div><div class="pc-lbl ts">Tắm</div><div class="pc-sub ts">ra hồ tắm</div></div>
<div class="pc-btn" data-b="splash" hidden><div class="pc-rb"><span>💦</span></div><div class="pc-lbl ts">Té nước</div><div class="pc-sub ts">bấm cho pet rùng mình</div></div></div>
<div class="pc-mini ts"><i class="soon" title="📷 Chụp ảnh · sắp có">📷</i><i class="soon" title="🧸 Đồ chơi · sắp có">🧸</i><i data-m="home" title="🏠 Gọi về chuồng">🏠</i><i data-m="aura" title="✨ Aura · mua / đeo aura cho bé (Phòng thay đồ)">✨</i><i class="soon" title="📖 Nhật ký · sắp có">📖</i></div>
<div class="pc-hint ts"></div>
<div class="pc-timer" hidden><div class="pc-clk"><i></i></div><div><b class="ts">Lượt chải</b><small>45 s / lượt · chải lại khi Lông mượt dưới ${BRUSH_AGAIN_BELOW}</small></div></div>
<div class="pc-vbar" hidden><div class="top"></div><div class="fill"></div><div class="neg"></div><div class="zero"></div><div class="pc-cap" style="top:-16px">🐾</div><div class="pc-cap" style="bottom:-16px">💔</div>
<div class="pc-mk ts" style="top:-10px">Quên mình <em>70…100</em></div><div class="pc-mk ts" style="top:calc(20% - 10px)">🌿 Dần dễ chịu <em>0…70</em></div><div class="pc-mk ts" style="bottom:-10px">Căng thẳng <em>−50…0 · chạm −50 = dỗi 2 giờ</em></div>
<svg class="pc-knob" viewBox="0 0 40 40"><path d="M20 35 C 6 25, 2 16, 8 9 C 13 4, 19 7, 20 12 C 21 7, 27 4, 32 9 C 38 16, 34 25, 20 35z" fill="#fff" stroke="#4ade80" stroke-width="2.5"/></svg><div class="pc-val"></div>
<div class="pc-pat ts"></div></div>
<div class="pc-hand" hidden><div class="h">🤚</div><div class="c">🪮</div></div>`;
    document.body.appendChild(r);
    const $ = (s) => r.querySelector(s);
    ui = { r, title: $('.pc-title'), mode: $('.pc-mode'), info: $('.pc-info'), nm: $('.pc-nm b'), nmSub: $('.pc-nm span'), st: [...r.querySelectorAll('.pc-st i')], row: $('.pc-row span'), bar: $('.pc-bar i'), shRow: $('.pc-sh span'), wtRow: $('.pc-wt span'), wtBar: $('.pc-wtb i'), shBar: $('.pc-shb i'), shSub: $('.pc-shsub'), log: $('.pc-log'),
      btn: { play: $('[data-b=play]'), brush: $('[data-b=brush]'), food: $('[data-b=food]'), bath: $('[data-b=bath]'), splash: $('[data-b=splash]') }, playLbl: $('[data-b=play] .pc-lbl'), foodSub: $('[data-b=food] .pc-sub'), foods: $('.pc-foods'),
      hint: $('.pc-hint'), timer: $('.pc-timer'), clk: $('.pc-clk'), clkT: $('.pc-clk i'), vbar: $('.pc-vbar'), fill: $('.pc-vbar .fill'), knob: $('.pc-knob'), val: $('.pc-val'), pat: $('.pc-pat'), hand: $('.pc-hand'), col: $('.pc-col'), mini: $('.pc-mini') };
    r.addEventListener('click', onUiClick);
    r.addEventListener('pointerover', (e) => { const b = e.target.closest?.('.pc-btn.lock'); if (b && !b.querySelector('.pc-tip') && b.dataset.tip) b.appendChild(mk('div', 'pc-tip', b.dataset.tip)); });
    r.addEventListener('pointerout', (e) => { const b = e.target.closest?.('.pc-btn.lock'); if (b && !b.contains(e.relatedTarget)) b.querySelector('.pc-tip')?.remove(); });
  }

  // ---------- Vào / ra ----------
  function enter(id) {
    const p = g.pets.get(id), d = p?.d;
    if (!d || !p.pos) return;
    if (leftUntil.get(id) > Date.now()) return g.toast(`😤 ${d.name} đang đi dạo, lát nữa quay lại nhé`);
    if (cur) exit(true);
    if (!ui) build();
    g.camStop();
    saved = { target: controls.target.clone(), pos: camera.position.clone(), zoom: camera.zoom, near: camera.near, far: camera.far, maxP: controls.maxPolarAngle, maxZ: controls.maxZoom, enabled: controls.enabled };
    controls.enabled = false; controls.maxPolarAngle = 1.4; controls.maxZoom = 16;
    // Pet đang ở chuồng: bước ra trước cửa chuồng (khỏi đèn lồng, bảng tên che), camera nhìn từ phía sân vào, chuồng làm nền.
    // Pet đang ở sân: đứng tại chỗ, camera đặt phía giữa vườn. Pet quay chéo về phía camera (thấy mặt và cả dọc lưng để chải).
    const spot = placeFor(p, Math.hypot(p.pos.x - p.home.x, p.pos.z - p.home.z) < 1.2), camYaw = spot.camYaw;
    p.pin = spot.pin;
    cur = { id, p, mode: 'play', camYaw, t0: now(), taps: [], boredUntil: 0, lastTap: 0, lastPlay: 0, logAt: 0, logLine: null, hintUntil: 0, brush: null, down: null, uiAt: 0 };
    if (!comfort.has(id)) comfort.set(id, { v: 0, at: Date.now() });
    // nhân vật đi tới đứng cạnh pet (bên trái màn hình, hơi lùi về sau)
    const side = new THREE.Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw));
    g.walkTo(p.pin.x - side.x * 2.3 - Math.sin(camYaw) * 1.0, p.pin.z - side.z * 2.3 - Math.cos(camYaw) * 1.0, camYaw); // mép trái khung hình (nhân vật cao gấp 3 pet, đứng sát thì che)
    g.store.batchMs = 60_000; // lô 60 s ở màn Đồng hành
    dom.addEventListener('pointerdown', onDown); addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('keydown', onKey, true);
    document.body.classList.add('pc-open');
    ui.r.hidden = false;
    setMode('play');
    hint(`Bấm vào ${d.name} để chơi`, 4000);
    render(true);
    g.onModal(true);
    const sp = spOf(p), prop = makeProp(sp);
    if (prop) { // bên phải pet theo hướng camera (cột cào, bóng, cây) hoặc ngay dưới pet (bùn, ao)
      // (ảnh mèo bị cột cào che): đặt lệch hậu cảnh: sang phải 0,9 m VÀ lùi ra sau pet 0,6 m theo hướng camera → pet, không nằm giữa camera và pet
      const r = prop.userData.side ? 0.9 : 0, sx = Math.cos(camYaw), sz = -Math.sin(camYaw), cp = g.camera.position, bl = Math.hypot(p.pin.x - cp.x, p.pin.z - cp.z) || 1, bk = r ? 0.6 : 0;
      prop.position.set(p.pin.x + sx * r + ((p.pin.x - cp.x) / bl) * bk, 0, p.pin.z + sz * r + ((p.pin.z - cp.z) / bl) * bk); prop.rotation.y = camYaw; prop.scale.setScalar(0.001);
      g.root.add(prop); cur.prop = prop;
    }
  }
  function placeFor(p, home) {
    if (home) {
      const py = g.plotYaw(p), f = [Math.sin(py), Math.cos(py)], x0 = p.home.x + f[0] * 2.3, z0 = p.home.z + f[1] * 2.3;
      const toC = Math.atan2(g.center.x - x0, g.center.z - z0), d = Math.atan2(Math.sin(toC - py), Math.cos(toC - py));
      const x = x0 + Math.sin(toC) * 1.2, z = z0 + Math.cos(toC) * 1.2; // nhích về giữa vườn: ô góc không bị bảng tên / nhà ô cánh bên cạnh che
      const camYaw = py + (d >= 0 ? 0.35 : -0.35); // lệch về phía giữa vườn (ô góc: tránh nhà của ô cánh bên cạnh)
      return { camYaw, pin: { x, z, yaw: camYaw + 1.25 } }; // đứng nghiêng, đầu quay về bên phải màn hình (như mockup): thấy trọn dọc lưng để chải
    }
    const camYaw = Math.atan2(g.center.x - p.pos.x, g.center.z - p.pos.z);
    return { camYaw, pin: { x: p.pos.x, z: p.pos.z, yaw: camYaw + 1.25 } };
  }
  function exit(silent = false) {
    if (!cur) return;
    if (cur.brush) endBrush('quit');
    if (cur.bath) g.bathStop?.();
    const p = cur.p;
    p.pin = null;
    cur.glow?.remove();
    dom.removeEventListener('pointerdown', onDown); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('keydown', onKey, true);
    document.body.classList.remove('pc-open', 'pc-brush');
    ui.r.hidden = true; ui.foods.hidden = true;
    if (saved) {
      controls.target.copy(saved.target); camera.position.copy(saved.pos); camera.zoom = saved.zoom; camera.near = saved.near; camera.far = saved.far; camera.updateProjectionMatrix();
      controls.maxPolarAngle = saved.maxP; controls.maxZoom = saved.maxZ; controls.enabled = saved.enabled; saved = null;
    }
    g.store.batchMs = 30_000;
    if (cur.prop) { g.root.remove(cur.prop); cur.prop.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
    cur = null;
    g.onModal(false);
    if (!silent) g.focusPet?.(p);
  }
  function onKey(e) {
    if (e.key !== 'Escape' || !cur) return;
    if (document.querySelector('.pg-card')) return; // đang mở bảng khác của vườn: Esc đóng bảng đó trước
    e.stopPropagation();
    if (cur.brush) { endBrush('quit'); setMode('play'); return; }
    if (!ui.foods.hidden) { ui.foods.hidden = true; setMode('play'); return; }
    exit();
  }

  // ---------- Camera: ngang tầm pet, cắt bỏ vật chắn trước mặt (mặt phẳng gần) ----------
  const D = 40, POLAR = 1.2, ZOOM = 8, tgt = new THREE.Vector3(), want = new THREE.Vector3();
  function camUpdate() {
    const p = cur.p, k = Math.min(1, (now() - cur.t0) / 700), e = k * k * (3 - 2 * k), a = cur.camYaw, S = cur.from || saved, Z = ZOOM * (cur.brush ? 1.3 : 1); // VP-4: đang Chải thì zoom 1,3×; S: điểm xuất phát lướt (VP-5: từ camera hiện tại)
    const right = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), F = cur.bath || p.pin; // VP-5: đang Tắm thì nhìn vào hồ
    tgt.set(F.x, 0, F.z).addScaledVector(right, 0.22); // pet hơi lệch trái giữa màn (chừa cột nút bên phải)
    want.set(Math.sin(a) * Math.sin(POLAR), Math.cos(POLAR), Math.cos(a) * Math.sin(POLAR)).multiplyScalar(D).add(tgt);
    if (k < 1) {
      controls.target.lerpVectors(S.target, tgt, e); camera.position.lerpVectors(S.pos, want, e);
      camera.zoom = S.zoom + (Z - S.zoom) * e;
    } else { controls.target.copy(tgt); camera.position.copy(want); camera.zoom += (Z - camera.zoom) * 0.14; if (Math.abs(Z - camera.zoom) < 0.01) camera.zoom = Z; }
    const nearW = k < 1 ? saved.near : D - 3.6; // tới nơi thì bỏ mọi thứ cách pet > 3,6 m về phía camera (hàng rào, tre, nhà ô khác); vẫn đủ nền cỏ dưới chân
    if (camera.near !== nearW) camera.near = nearW;
    camera.far = Math.max(saved.far, D + 80);
    camera.updateProjectionMatrix();
  }

  // ---------- Bấm trúng phần nào của pet (toạ độ pet: +z mũi, +y lưng) ----------
  // Raycast vào chính các khối của mô hình gần (đang chuyển động thật), mỗi khối đã xếp loại một lần ở tư thế gốc:
  // thân (khối to nhất), đầu (cao hơn thân), đuôi (sau thân), chân (thấp). Vùng chải suy từ loại khối + độ cao trên khối.
  const inv = new THREE.Matrix4(), lray = new THREE.Ray(), big = new THREE.Box3(), lpt = new THREE.Vector3();
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), partsOf = new WeakMap(), FALLBACK = new THREE.Box3(new THREE.Vector3(-0.16, 0, -0.35), new THREE.Vector3(0.16, 0.45, 0.35));
  function parts() {
    const near = g.nearOf(cur.id); if (!near) return null;
    let P = partsOf.get(near.root); if (P) return P;
    const r = near.root, pos = r.position.clone(), rot = r.rotation.y, list = [], info = new Map();
    r.position.set(0, 0, 0); r.rotation.y = 0; r.updateMatrixWorld(true);
    r.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry || o.geometry.type === 'PlaneGeometry' || (o.material?.transparent && o.material.depthWrite === false)) return; // bỏ vỏ lông, bóng đổ
      o.geometry.boundingBox || o.geometry.computeBoundingBox();
      list.push(o); info.set(o, { box: o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld), zone: o.userData.zone || null }); // zone: khối đã gắn vùng sẵn (mô hình Píp)
    });
    r.position.copy(pos); r.rotation.y = rot; r.updateMatrixWorld(true);
    const vol = (b) => { const s = b.getSize(new THREE.Vector3()); return s.x * s.y * s.z; };
    const worn = (o) => { for (let x = o; x && x !== r; x = x.parent) if (x.name === 'hw-wear') return true; return false; }; // nón / món trùm đang đội không phải thân (bí ngô trên Píp to hơn thân)
    const torso = list.reduce((a, o) => (worn(o) || (a && vol(info.get(o).box) <= vol(info.get(a).box)) ? a : o), null);
    const T = torso ? info.get(torso).box : FALLBACK, Th = T.max.y - T.min.y, c = new THREE.Vector3();
    for (const o of list) {
      const b = info.get(o).box; b.getCenter(c);
      const zt = info.get(o).zone; if (zt) { info.get(o).kind = zt === 'ear' || zt === 'head' ? 'head' : zt === 'feet' ? 'leg' : 'torso'; continue; }
      info.get(o).kind = o === torso || list.length < 3 ? 'torso' : c.z < T.min.z + 0.06 && c.y < T.max.y ? 'tail' : c.y > T.min.y + 0.78 * Th || (c.z > T.max.z - 0.08 && c.y > T.min.y + 0.5 * Th) ? 'head' : b.max.y < T.min.y + 0.55 * Th ? 'leg' : 'torso';
    }
    P = { list, info, T, near };
    partsOf.set(near.root, P);
    return P;
  }
  // Trả { zone, part (head | body | tail), lz (toạ độ dọc thân, để biết chiều vuốt) } hoặc null.
  function pick(cx, cy) {
    const P = parts(); if (!P) return null;
    const rc = dom.getBoundingClientRect();
    ndc.set(((cx - rc.left) / rc.width) * 2 - 1, -((cy - rc.top) / rc.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(P.list, false)[0];
    let lp, kind, box;
    if (hit) { lp = P.near.root.worldToLocal(hit.point.clone()); ({ kind, box } = P.info.get(hit.object));
      const zt = P.info.get(hit.object).zone; if (zt) { const zone = batZone(zt, (lp.y - box.min.y) / Math.max(1e-6, box.max.y - box.min.y), lp.z >= (box.min.z + box.max.z) / 2); if (zone) return { zone, part: batPart(zone), lz: lp.z }; } } // Píp: vùng theo khối (tai / cánh / bụng / chân…)
    else { // trượt khối gốc nhưng trúng lớp lông xù quanh thân (vỏ lông đẩy ra trong shader, raycast không thấy): thử hộp thân nới 6 cm
      inv.copy(P.near.root.matrixWorld).invert(); lray.copy(ray.ray).applyMatrix4(inv);
      if (!lray.intersectBox(big.copy(P.T).expandByScalar(0.06), lpt)) return null;
      lp = lpt; kind = 'torso'; box = P.T;
    }
    const T = P.T;
    let zone, part = 'body';
    if (kind === 'head') { part = 'head'; zone = (lp.y - box.min.y) / (box.max.y - box.min.y) > 0.6 ? 'tai' : 'cam'; }
    else if (kind === 'tail') { part = 'tail'; zone = 'duoi'; }
    else if (kind === 'leg') zone = 'chan';
    else {
      const u = (lp.z - T.min.z) / (T.max.z - T.min.z), v = (lp.y - T.min.y) / (T.max.y - T.min.y);
      if (P.list.length < 3 && u > 0.75) { part = 'head'; zone = v > 0.6 ? 'tai' : 'cam'; } // rắn (một khối): đầu ở đầu trước
      else if (P.list.length < 3 && u < 0.15) { part = 'tail'; zone = 'duoi'; }
      else zone = v > 0.5 ? 'lung' : 'bung';
    }
    return { zone, part, lz: lp.z };
  }
  // Toạ độ màn hình của một điểm trên pet (cho số bay, bong bóng).
  const scr = new THREE.Vector3();
  function screenOf(h = 0.5, dx = 0) {
    const rc = dom.getBoundingClientRect();
    scr.set(cur.p.pos.x, h, cur.p.pos.z).project(camera);
    return { x: rc.left + ((scr.x + 1) / 2) * rc.width + dx, y: rc.top + ((1 - scr.y) / 2) * rc.height };
  }
  function fly(text, cls = 'e', dx = 0, h = 0.55) {
    const s = screenOf(h, dx + (Math.random() - 0.5) * 30), e = mk('div', `pc-fly ${cls}`, text);
    e.style.left = `${s.x}px`; e.style.top = `${s.y}px`; document.body.appendChild(e); setTimeout(() => e.remove(), 1400);
  }
  function bubble(text) { const s = screenOf(0.75, -120), e = mk('div', 'pc-yum', text); e.style.left = `${s.x}px`; e.style.top = `${s.y}px`; document.body.appendChild(e); setTimeout(() => e.remove(), 1900); }
  function anim(name) { g.nearOf(cur.id)?.play?.(name); }
  function joy(d, sp) {
    const kind = cur.p.kind, n = kind === 'ngau' || kind === 'phuquoc' || kind === 'boar' || kind === 'lion' || kind === 'cobra' ? 2 : 3;
    addComfort(3);
    if (!JOY[sp]) { anim(JOY_ONE[sp] || 'bounce'); for (let i = 0; i < (sp === 'goose' ? 5 : 3); i++) setTimeout(() => cur && fly('💕', 'e', (i - 2) * 30, 0.8 + 0.1 * i), i * 180); return; }
    const pool = JOY[sp], seed = hash32(`${d.id}:${new Date(g.serverNow()).toDateString()}:${(cur.joyCount = (cur.joyCount || 0) + 1)}`);
    let seq = []; for (let i = 0; seq.length < n && i < 20; i++) { const a = pool[(seed >>> (i * 3)) % pool.length]; if (!seq.includes(a)) seq.push(a); }
    if (seq.join() === cur.joyLast) seq = seq.reverse(); cur.joyLast = seq.join();
    seq.forEach((a, i) => setTimeout(() => { if (!cur) return; anim(a); fly(JOY_EMO[i % 3], 'e', (i - 1) * 40, 0.75); if (n === 3) fly('💕', 'e', 50, 0.9); }, i * JOY_STEP));
    if (n === 2) setTimeout(() => cur && fly('hmph', 'e', 0, 0.7), n * JOY_STEP);
  }
  function hint(text, ms = 2500) { ui.hint.textContent = text; cur.hintUntil = now() + ms; }
  function logLine(text) { cur.logLine = `[${hhmm(g.serverNow())}] ${text}`; cur.logAt = now(); ui.log.textContent = cur.logLine; }
  const addComfort = (n) => { const c = comfort.get(cur.id); const was = c.v; c.v = Math.max(0, Math.min(100, c.v + n)); c.at = Date.now(); cur.lastPlay = now(); if (was < 90 && c.v >= 90) { anim(spOf(cur.p) === 'goose' ? 'fluff' : spOf(cur.p) === 'snake' ? 'peek' : spOf(cur.p) === 'bat' ? BAT_RELAX : 'flop'); /* Píp: treo ngược thay flop */ logLine(`${nameOf()} thả lỏng hoàn toàn, quên cả trời đất`); } render(); };

  // ---------- Chơi: bấm vào pet ----------
  function tap(hit) {
    const t = now(), d = cur.p.d, sp = spOf(cur.p);
    if (t - cur.lastTap < 250) return; // ≤ 1 cú / 250 ms
    cur.lastTap = t;
    if (cur.boredUntil > t) { fly('🥱'); hint(`${d.name} chán rồi, nghỉ chút nhé`); g.nearOf(cur.id)?.lookAt?.(0.6 * (Math.random() < 0.5 ? -1 : 1), 0); return; }
    if (lockUntil(d) > Date.now()) { fly('😾'); if (sp === 'bat') anim(BAT_SULK); else g.nearOf(cur.id)?.lookAt?.(0.6 * (Math.random() < 0.5 ? -1 : 1), 0); return; } // đang dỗi: chỉ liếc đi, không tim
    cur.taps = cur.taps.filter((x) => t - x < 60_000); cur.taps.push(t);
    const opts = (sp === 'bat' && BAT_REACT[hit.zone]) || REACT[sp]?.[hit.part] || REACT.cat.body, [a, txt] = opts[Math.floor(Math.random() * opts.length)];
    cur.joyRun = t - (cur.joyAt || 0) < JOY_GAP ? (cur.joyRun || 0) + 1 : 1; cur.joyAt = t;
    if (cur.joyRun % JOY_N === 0) return joy(d, sp);
    anim(a); fly(txt); if (!SULKY.has(txt) && Math.random() < 0.5) fly('💗', 'e', 30, 0.7);
    addComfort(3);
    if (cur.taps.length >= BORED_N) { cur.boredUntil = t + BORED_MS; cur.taps = []; setTimeout(() => cur && anim(ANIM[sp][0]), 900); hint(`${d.name} ngáp dài… chơi 12 lần liền mệt rồi`, 3000); logLine(`${d.name} chơi đã đời, giờ nằm ngáp`); }
    // Chỉ gửi khi có thay đổi thật (vận hành điều kiện 1): pet trên bảng / bị bỏ, đã chạm trần +20 hoặc Vui 100 thì không gửi.
    const pv = d.play?.vui ?? 0, predicted = pv + Math.floor(((sentOf(cur.id).taps + 1) * 3) / 10);
    if (!d.board && !d.abandoned && pv < 20 && predicted <= 20 && d.vui < 100) { g.store.act(cur.id, { t: 'play', taps: 1 }); sentOf(cur.id).taps++; }
  }

  // ---------- Ẩm thực ----------
  function foods() {
    const d = cur.p.d, sp = spOf(cur.p), m = g.me(), list = [];
    if (d.mine) {
      const full = d.no >= 99.5;
      list.push({ k: 'meal', icon: '🍖', name: 'Bữa chính', sub: full ? (m?.left?.feed === 0 ? 'đã cho hôm nay ✓' : 'đang no, lát nữa nhé') : `No ${Math.round(d.no)} · 1 lần / ngày có thưởng`, off: full });
      const used = (d.play?.snack ?? 0) + sentOf(cur.id).snacks, [ic, nm] = SNACK[sp] || SNACK.cat, fav = d.play?.fav === 'snack';
      list.push({ k: 'snack', icon: ic, name: nm, sub: used >= 3 ? '3/3 · mai nhé' : `${used}/3 hôm nay${fav ? ' · ⭐ ưa thích hôm nay ×2' : ' · Vui +3'}`, off: used >= 3, hot: fav && used < 3 });
    }
    const t = g.serverNow(), wW = fillWaitMs(FILL.drink, d, t), wG = fillWaitMs(FILL.graze, d, t); // chỉ khi thanh (mốc Worker) < 60
    const bat = sp === 'bat';
    list.push({ k: 'water', icon: bat ? BAT_FOOD.water[0] : '🥛', name: 'Nước', sub: wW ? `vừa uống · lại lúc ${hhmm(Date.now() + wW)}` : `Thoải mái +${d.play?.fav === 'water' ? 10 : 5}`, off: !!wW, hot: !wW && d.mine && d.play?.fav === 'water' });
    if (d.mine) list.push({ k: 'grass', icon: bat ? BAT_FOOD.grass[0] : '🌿', name: bat ? BAT_FOOD.grass[1] : 'Cỏ', sub: wG ? `vừa ăn · lại lúc ${hhmm(Date.now() + wG)}` : GRASS_SUB[sp], off: !!wG, hot: !wG && d.play?.fav === 'grass' });
    return list;
  }
  const FOOD_POS = [[182, -101], [219, -22], [212, 66], [161, 138]]; // vị trí món quanh nút (mockup: bán kính 170, góc 140°…230°)
  function renderFoods() {
    const box = ui.foods; box.querySelectorAll('.pc-fi').forEach((e) => e.remove());
    const list = foods(), start = list.length === 1 ? 2 : 0;
    // Màn thấp (< 820 px): vòng món thu từ bán kính 170 về 130 quanh tâm nút 🍖 (80, 36 trong nút); món lọt quá đáy màn − 90 px thì kéo cả vòng lên.
    const k = innerHeight < 820 ? 130 / 170 : 1, ring = box.querySelector('.pc-ring'), R = 170 * k;
    Object.assign(ring.style, { width: `${2 * R}px`, height: `${2 * R}px`, margin: `${-R}px 0 0 ${-R}px` });
    list.forEach((f, i) => {
      const [rx0, ty0] = FOOD_POS[start + i], e = mk('div', `pc-fi${f.off ? ' off' : ''}${f.hot ? ' hot' : ''}`);
      const rx = 132 - (80 + (132 - rx0 - 80) * k), ty = 36 + (ty0 + 28 - 36) * k - 28; // tâm vòng tròn món (56 px) cách mép phải nút rx + 28
      e.dataset.f = f.k; e.style.right = `${rx}px`; e.style.top = `${ty}px`;
      const t = mk('div', 't ts', `${f.icon} ${f.name}`); t.appendChild(mk('small', '', f.sub)); e.append(t, mk('b', '', f.icon));
      box.appendChild(e);
    });
    const items = [...box.querySelectorAll('.pc-fi')], over = Math.max(0, ...items.map((e) => e.getBoundingClientRect().bottom - (innerHeight - 90)));
    if (over > 0) { for (const e of items) e.style.top = `${parseFloat(e.style.top) - over}px`; ring.style.marginTop = `${-R - over}px`; } // kéo cả vòng lên, giữ khoảng cách giữa các món
  }
  function eat(k) {
    const d = cur.p.d, sp = spOf(cur.p), fav = d.play?.fav === k;
    if (k === 'meal') {
      if (d.no >= 99.5) return hint(`${d.name} còn no, lát nữa nhé 🍖`);
      g.feed(); anim(ANIM[sp][5]); logLine(`${d.name} ăn bữa chính ngon lành`);
    } else if (k === 'snack') {
      const used = (d.play?.snack ?? 0) + sentOf(cur.id).snacks, [ic, nm] = SNACK[sp] || SNACK.cat;
      anim(sp === 'bat' ? 'eat' : ANIM[sp][3]); fly(ic, 'e', -40); // Píp ôm quả bằng hai cánh gặm
      if (used >= 3) { g.toast('no rồi, để mai nhé'); renderFoods(); return; } // vẫn ăn (hoạt ảnh), Vui +0
      g.store.act(cur.id, { t: 'play', snacks: 1 }); sentOf(cur.id).snacks++;
      addComfort(15);
      fly(`Vui +${fav ? 6 : 3}`, 'ok', 20); fly(`Thoải mái +15${fav ? ' · ưa thích ×2' : ''}`, 'c', 30, 0.4);
      if (fav) bubble('😻 Ngon quá!');
      logLine(`${d.name} vừa vồ được miếng ${nm.toLowerCase()}, mắt sáng rỡ`);
    } else if (k === 'water') {
      const w = fillWaitMs(FILL.drink, d, g.serverNow());
      if (w) { g.toast(`🥛 ${d.name} vừa uống rồi, uống lại được lúc ${hhmm(Date.now() + w)}`); return; }
      if (!d.board && !d.abandoned) { g.store.act(cur.id, { t: 'drink' }); d.drink = g.serverNow(); } // mốc lạc quan; Worker trả mốc thật (hoặc 'full')
      anim(ANIM[sp][5]); addComfort(fav ? 10 : 5); fly(`Thoải mái +${fav ? 10 : 5}`, 'c');
    } else if (k === 'grass') {
      if (sp === 'snake' || cur.p.kind === 'ngau') { fly('…'); hint(`${d.name} không hứng thú`); return; }
      const w = fillWaitMs(FILL.graze, d, g.serverNow());
      if (w) { g.toast(sp === 'bat' ? `🍯 ${d.name} vừa liếm mật hoa rồi, liếm lại được lúc ${hhmm(Date.now() + w)}` : `🌿 ${d.name} vừa ăn cỏ rồi, ăn lại được lúc ${hhmm(Date.now() + w)}`); return; }
      if (!d.board && !d.abandoned) { g.store.act(cur.id, { t: 'graze' }); d.graze = g.serverNow(); }
      anim(sp === 'cat' || sp === 'dog' ? 'sneeze' : sp === 'bat' ? 'lick' : ANIM[sp][5]); addComfort(fav ? 4 : 2); fly(`Thoải mái +${fav ? 4 : 2}`, 'c');
    }
    renderFoods();
  }

  // ---------- Chải lông (G3; …454) ----------
  const sweetOf = (d) => { const z = ZONES[spOf(cur.p)] || ZONES.cat; return z.good[hash32(`${d.id}:${new Date(g.serverNow()).toDateString()}:sweet`) % z.good.length]; };
  function startBrush() {
    const d = cur.p.d, lu = lockUntil(d);
    if (lu > Date.now()) { g.toast(`😾 ${d.name} đang dỗi bạn, quay lại lúc ${hhmm(lu)}`); return false; }
    const wait = brushWaitMs(d, g.serverNow()); // Lông mượt (Worker `stroke`) còn ≥ 60: chưa cho chải lại
    if (wait > 0) { g.toast(`✨ Lông ${d.name} còn mượt, chải lại được lúc ${hhmm(Date.now() + wait)} (khi Lông mượt dưới ${BRUSH_AGAIN_BELOW})`); return false; }
    const v = 0; // mỗi lượt từ 0, bỏ "thanh giữ 2 phút"; thành công thì ✨ Lông mượt = 100
    cur.brush = { v, t0: now(), hit: 0, miss: 0, pat: 3, streak: 0, bad: 0, stroke: null, tips: 0, n: bumpBrushN(d.id) };
    document.body.classList.add('pc-brush');
    hint(`Giữ chuột kéo trên lông ${d.name} để chải`, 3000);
    showGlow(sweetOf(d)); // VP-4: vùng thích sáng mờ 1,5 s trước cú đầu
    return true;
  }
  // VP-4: vùng thích sáng mờ (vòng sáng DOM bám điểm 3D trên pet, 1,5 s). Điểm neo suy từ các khối đã xếp loại (parts).
  function zoneAnchor(zone) {
    const P = parts(); if (!P) return null;
    const T = P.T, kind = zone === 'cam' || zone === 'tai' ? 'head' : zone === 'duoi' ? 'tail' : zone === 'chan' ? 'leg' : 'torso';
    let B = T; if (kind !== 'torso') for (const o of P.list) { const i = P.info.get(o); if (i.kind === kind) { B = i.box; break; } }
    const c = B.getCenter(new THREE.Vector3()), h = B.max.y - B.min.y;
    if (zone === 'cam') c.y = B.min.y + h * 0.3; else if (zone === 'tai') c.y = B.min.y + h * 0.85; else if (zone === 'lung') c.y = T.min.y + (T.max.y - T.min.y) * 0.8; else if (zone === 'bung') c.y = T.min.y + (T.max.y - T.min.y) * 0.2;
    return P.near.root.localToWorld(c);
  }
  function showGlow(zone) {
    cur.glow?.remove(); const w = zoneAnchor(zone); if (!w) return;
    const e = mk('div', 'pc-glow'); document.body.appendChild(e); cur.glow = e; cur.glowW = w; cur.glowUntil = now() + 1500; placeGlow();
  }
  function placeGlow() {
    const rc = dom.getBoundingClientRect(), v = cur.glowW.clone().project(camera);
    cur.glow.style.left = `${rc.left + ((v.x + 1) / 2) * rc.width}px`; cur.glow.style.top = `${rc.top + ((1 - v.y) / 2) * rc.height}px`;
  }
  function endBrush(why) {
    const b = cur.brush; if (!b) return;
    cur.brush = null; cur.glow?.remove(); cur.glow = null;
    document.body.classList.remove('pc-brush'); ui.hand.hidden = true;
    if (why === 'timeout') { anim(ANIM[spOf(cur.p)][4]); hint(`Hết giờ, ${nameOf()} vươn vai~ chải lại từ đầu nhé`, 3000); }
  }
  function judge(st) { // một lần vuốt (pet-zone d4 "Thế nào là một lần vuốt")
    if (st.force != null) return st.force; // debug.score: kiểm tay luồng chải (?petdebug)
    const pts = st.pts, on = pts.filter((x) => x.h);
    if (pts.length < 3 || on.length < pts.length * 0.5) return 0; // ngoài người pet: không tính
    let len = 0, rev = 0, lastSx = 0, lastSy = 0;
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i].x - pts[i - 1].x, dy = pts[i].y - pts[i - 1].y; len += Math.hypot(dx, dy);
      const sx = Math.abs(dx) > 2 ? Math.sign(dx) : 0, sy = Math.abs(dy) > 2 ? Math.sign(dy) : 0;
      if ((sx && lastSx && sx !== lastSx) || (sy && lastSy && sy !== lastSy)) rev++;
      if (sx) lastSx = sx; if (sy) lastSy = sy;
    }
    const b = parts()?.T || FALLBACK, worldPerPx = (camera.top - camera.bottom) / camera.zoom / dom.getBoundingClientRect().height, H = ((b.max.y - b.min.y) * 0.5) / worldPerPx; // H ≈ cỡ đầu pet trên màn (px)
    const dur = (pts[pts.length - 1].t - pts[0].t) / 1000;
    if (len < 0.35 * H) return 0; // quá ngắn: không tính, không phạt
    const count = {}; for (const x of on) count[x.h.zone] = (count[x.h.zone] || 0) + 1;
    const zone = Object.entries(count).sort((a, c) => c[1] - a[1])[0][0], sp = spOf(cur.p), Z = ZONES[sp] || ZONES.cat;
    st.zone = zone;
    if (Z.bad.includes(zone)) return -15;
    if (!Z.good.includes(zone)) return 0;
    const speed = len / Math.max(dur, 0.05) / H, dz = on[on.length - 1].h.lz - on[0].h.lz;
    if (speed > (cur.p.kind === 'goofy' ? 3 : 7) || dur < 0.2 || rev > 2) { st.style = true; return -15; } // quá nhanh như cào / cọ lung tung (Sphynx: > 3·H/s là sai)
    if (zone === 'lung' && dz > 0.03) { st.style = true; return -15; } // lưng: vuốt ngược lông (từ đuôi lên đầu)
    const d = cur.p.d;
    return d.mood === 'urru' ? 6 : zone === sweetOf(d) ? 12 : 8;
  }
  function scoreStroke(st) {
    const b = cur.brush, d = cur.p.d, sp = spOf(cur.p), delta = judge(st);
    if (!delta) return;
    if (!b.seen) { b.seen = true; if (delta < 0) { b.tips++; anim(ANIM[sp][2]); hint(`💡 ${d.name} thích được chải ở ${zoneName(sp, sweetOf(d))}`, 2500); return; } } // VP-4: cú đầu mỗi lượt không phạt, chỉ gợi ý chỗ thích
    const was = b.v; b.v = Math.max(-50, Math.min(100, b.v + delta));
    if (delta > 0) {
      b.hit++; b.streak++; b.bad = 0;
      anim(ANIM[sp][1]); fly(`🐾 +${delta}${delta === 12 ? ' ✨' : ''}`, 'ok', 60, 0.5);
      if (was < 0 && b.v >= 0) hint(`${d.name} hừ một tiếng, dịu lại rồi`);
      else hint(b.streak >= 3 ? `${d.name} lim dim rồi…` : 'Đúng rồi, cứ chải như thế~');
    } else {
      b.miss++; b.streak = 0; b.bad++;
      anim(ANIM[sp][2]); fly('−15', 'bad', 40, 0.6); fly('💢', 'e', -30, 0.7);
      ui.vbar.classList.remove('shake'); void ui.vbar.offsetWidth; ui.vbar.classList.add('shake');
      ui.hand.classList.remove('push'); void ui.hand.offsetWidth; ui.hand.classList.add('push');
      if (b.tips < 2) { b.tips++; hint(`💡 ${d.name} thích được chải ở ${zoneName(spOf(cur.p), sweetOf(d))}`, 2000); } // 2 cú sai đầu mỗi lượt: chỉ chỗ thích
      else hint(b.bad >= 2 ? 'Nhẹ tay thôi!' : st.style ? 'Hmm… không phải kiểu đó' : 'Hmm… không phải chỗ đó');
      if (b.v < -15) b.pat--; // Kiên nhẫn: chỉ trừ khi thanh xuống dưới −15 (cú sai đầu từ 0 xuống −15 không trừ)
      try { if (!localStorage.getItem('pet-angry-once')) { localStorage.setItem('pet-angry-once', '1'); g.toast(`Ối, ${d.name} không thích chỗ đó đâu 😾`); } } catch { /* riêng tư */ }
    }
    if (b.v >= 100) return brushWin();
    if (b.v <= -50) return brushSulk();
    if (b.pat <= 0) return brushLeave();
    render();
  }
  function brushWin() {
    const b = cur.brush, d = cur.p.d, m = g.me(), sp = spOf(cur.p);
    const ms = Math.round(Math.max(4000, Math.min(now() - b.t0, Date.now() - (g.store.flushedAt || 0) - 1500)));
    d.stroke = g.serverNow(); markSheen(d.id, d.stroke); // ✨ Lông mượt = 100 ngay (lạc quan); Worker trả last_stroke thì theo Worker
    g.store.act(cur.id, { t: 'stroke', ms, hit: b.hit, miss: b.miss }); // Worker kiểm: ≥ 4 s, ≥ 9 cú đúng, ≥ 250 ms / cú, ≥ 10 s giữa hai lượt
    anim(ANIM[sp][3]); fly('💗', 'e', -40, 0.8); fly('💗', 'e', 40, 0.9);
    let line;
    if (d.mine) {
      if (m?.left?.stroke > 0) { m.left.stroke--; line = `Vui +10 · Thân +3`; } // vuốt không còn 🪷 else line = 'Vui +3'
    } else if (m?.left?.strokeOther > 0 && !cur.otherDone) { m.left.strokeOther--; cur.otherDone = true; line = `Vui +5 cho ${d.name}`; } else line = `${d.name} rất vui (hết lượt thưởng hôm nay)`;
    fly(line, 'ok', 0, 0.9); addComfort(20);
    logLine(`Sau khi được chải, ${d.name} nằm phơi nắng rất lâu`);
    hint(`🎉 Chải xong! ${d.name} sướng rơn`, 3500);
    cur.brush = null; document.body.classList.remove('pc-brush'); ui.hand.hidden = true;
    setMode('play');
  }
  function brushSulk() {
    const d = cur.p.d;
    if (cur.brush.n <= SOFT_N) { // 3 lượt chải đầu (mỗi người, mỗi pet): không khoá dỗi 2 giờ, pet chỉ bỏ đi nghỉ 30 s
      setLocalLock(d.id, Date.now() + SOFT_MS); endBrush('sulk'); anim(ANIM[spOf(cur.p)][2]);
      bubble(`Để ${d.name} nghỉ chút`); hint(`${d.name} hơi khó chịu, 30 giây nữa chải lại nhé`, 3000); logLine(`${d.name} bỏ đi nghỉ một lát`);
      setMode('play'); return;
    }
    const until = Date.now() + SULK_MS;
    if (d.mine) { g.store.act(cur.id, { t: 'sulk' }); d.sulkUntil = until; } else setLocalLock(d.id, until);
    endBrush('sulk'); anim(ANIM[spOf(cur.p)][2]);
    g.toast(`😾 ${d.name} đang dỗi bạn, quay lại lúc ${hhmm(until)}`);
    logLine(`${d.name} dỗi rồi, quay lưng không thèm nhìn`);
    setMode('play');
  }
  function brushLeave() { // Kiên nhẫn về 0: pet bỏ đi 60 s, không phạt, không khoá
    const d = cur.p.d;
    endBrush('quit'); leftUntil.set(cur.id, Date.now() + LEAVE_MS);
    g.toast(`😤 ${d.name} hết kiên nhẫn, bỏ đi dạo một lát`);
    exit();
  }

  // ---------- Chuột trên canvas ----------
  function onDown(e) {
    if (e.button !== 0 || !cur) return;
    const h = pick(e.clientX, e.clientY);
    if (cur.brush) { if (h) cur.brush.stroke = { pts: [{ x: e.clientX, y: e.clientY, t: now(), h }] }; e.preventDefault(); return; }
    cur.down = { x: e.clientX, y: e.clientY, h };
  }
  function onMove(e) {
    if (!cur) return;
    if (cur.brush) {
      const over = e.target === dom;
      ui.hand.hidden = !over; if (over) { ui.hand.style.left = `${e.clientX}px`; ui.hand.style.top = `${e.clientY}px`; }
      const st = cur.brush.stroke;
      if (st && st.pts.length < 400) st.pts.push({ x: e.clientX, y: e.clientY, t: now(), h: pick(e.clientX, e.clientY) });
    }
  }
  function onUp(e) {
    if (!cur || e.button !== 0) return;
    if (cur.brush) { const st = cur.brush.stroke; cur.brush.stroke = null; if (st) scoreStroke(st); return; }
    const dn = cur.down; cur.down = null;
    if (dn && dn.h && e.target === dom && Math.hypot(e.clientX - dn.x, e.clientY - dn.y) < 6) {
      if (cur.bath) { g.splash?.(); return; } // đang tắm: bấm pet cũng là té nước
      if (cur.mode !== 'play') { ui.foods.hidden = true; setMode('play'); }
      tap(dn.h);
    }
  }
  function onUiClick(e) {
    if (!cur) return;
    if (e.target.closest('[data-x]')) return exit();
    const f = e.target.closest('[data-f]'); if (f) return eat(f.dataset.f);
    const mi = e.target.closest('[data-m]');
    if (mi?.dataset.m === 'aura') { exit(); window.officeDoor?.open('aura'); return; } // ✨ cửa hàng Aura: mở thẳng Phòng thay đồ › tab Aura (door.js)
    if (mi?.dataset.m === 'home') { const p = cur.p, sp = placeFor(p, true); p.pin = sp.pin; cur.camYaw = sp.camYaw; cur.t0 = now() - 700; hint(`${p.d.name} về trước chuồng rồi`); return; }
    const b = e.target.closest('[data-b]'); if (!b) return;
    if (b.classList.contains('lock')) { if (b.dataset.b === 'brush' && !cur.brush) startBrush(); else if (b.dataset.b === 'bath' && !cur.bath) startBathIn(); return; } // nút khoá: chỉ báo lý do (toast), không làm gì
    const k = b.dataset.b;
    if (k === 'bath') { if (cur.bath) endBathIn(); else startBathIn(); return; } // 🛁 Tắm (VP-5): ở lại màn Đồng hành, camera lướt tới hồ
    if (k === 'splash') { g.splash?.(); fly('💦', 'e', 0, 0.7); return; } // 💦 Té nước: đúng hành động bấm mặt hồ cũ
    if (k === 'food') { const open = ui.foods.hidden; if (cur.brush) endBrush('quit'); ui.foods.hidden = !open; if (open) renderFoods(); setMode(open ? 'food' : 'play'); return; }
    ui.foods.hidden = true;
    if (k === 'brush') { if (cur.brush) { endBrush('quit'); setMode('play'); } else if (startBrush()) setMode('brush'); return; }
    if (cur.brush) endBrush('quit');
    setMode('play'); hint(`Bấm vào ${cur.p.d.name} để chơi`);
  }
  // VP-5: Tắm trong màn Đồng hành. garden.startBath(id, true) ghim pet ở hồ + giữ thưởng / store.act như cũ; màn này chỉ lướt camera.
  const snapCam = () => ({ target: controls.target.clone(), pos: camera.position.clone(), zoom: camera.zoom });
  function startBathIn() {
    if (cur.brush) endBrush('quit');
    ui.foods.hidden = true;
    const d = cur.p.d; if (d.sach >= BATH_AGAIN_BELOW) { g.toast(`🧼 ${d.name} còn sạch (${Math.round(d.sach)}/100), tắm lại khi Sạch dưới ${BATH_AGAIN_BELOW}`); return; } // số Sạch của Worker
    const B = g.bath?.(cur.id, true); if (!B) return;
    cur.bath = B; cur.from = snapCam(); cur.camYaw = Math.atan2(g.center.x - B.x, g.center.z - B.z); cur.t0 = now();
    if (cur.prop) { g.root.remove(cur.prop); cur.prop.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); cur.prop = null; } // đạo cụ ở chỗ cũ, không theo ra hồ
    g.onModal(true); // xếp lại: dọn cây cỏ quanh hồ, ẩn pet khác
    setMode('bath'); hint(spOf(cur.p) === 'bat' ? BAT_BATH.hint(cur.p.d.name) : `🛁 ${cur.p.d.name} ra hồ tắm, bấm 💦 Té nước cho vui`, 4000);
  }
  function endBathIn() {
    const p = cur.p; g.bathStop?.(); cur.bath = null;
    const sp = placeFor(p, false); p.pin = sp.pin; cur.from = snapCam(); cur.camYaw = sp.camYaw; cur.t0 = now();
    g.onModal(true); setMode('play'); hint(spOf(p) === 'bat' ? BAT_BATH.end(p.d.name) : `${p.d.name} tắm xong, thơm tho rồi`, 3000);
  }
  function setMode(m) {
    if (m !== cur.mode) document.querySelectorAll('.pc-fly').forEach((e) => e.remove()); // đổi chế độ: bỏ chữ bay cũ (không còn 💕 cạnh 😾)
    cur.mode = m;
    for (const [k, b] of Object.entries(ui.btn)) b.classList.toggle('on', k === m);
    const br = m === 'brush';
    ui.vbar.hidden = ui.timer.hidden = ui.mode.hidden = !br; ui.info.hidden = ui.title.hidden = br;
    const bt = m === 'bath'; for (const k of ['play', 'brush', 'food']) ui.btn[k].hidden = bt; ui.btn.splash.hidden = !bt; const bat = spOf(cur.p) === 'bat'; ui.btn.bath.querySelector('.pc-rb span').textContent = bat ? BAT_BATH.icon : '🛁'; ui.btn.bath.querySelector('.pc-lbl').textContent = bt ? (bat ? BAT_BATH.done : 'Xong tắm') : bat ? BAT_BATH.label : 'Tắm'; ui.btn.bath.querySelector('.pc-sub').textContent = bt ? (bat ? BAT_BATH.doneSub : 'về lại sân') : bat ? BAT_BATH.sub : 'ra hồ tắm'; // Píp: 💦 Sà hồ thay 🛁 Tắm
    render(true);
  }

  // ---------- Vẽ giao diện (chỉ khi đổi / mỗi 0,5 s) ----------
  const COMFORT_LBL = (v) => (v >= 90 ? 'Quên mình' : v >= 60 ? 'Hài lòng mãn nguyện' : v >= 30 ? 'Dễ chịu' : 'Hơi chán');
  // Không che khung chat (chat-log góc trái dưới, cao dần theo số tin): thẻ pet và thanh chải luôn nằm trên nó.
  function layout() {
    const cl = document.querySelector('.chat-log'), r = cl && getComputedStyle(cl).display !== 'none' ? cl.getBoundingClientRect() : null;
    const floor = r && r.height ? innerHeight - r.top + 14 : 130;
    ui.info.style.bottom = `${Math.max(130, floor)}px`;
    const room = innerHeight - Math.max(floor, 72) - 160 - 70; // chừa dòng Kiên nhẫn dưới thanh
    ui.vbar.style.height = `${Math.max(220, Math.min(540, room))}px`;
  }
  function render(full = false) {
    if (!cur) return;
    layout();
    const d = cur.p.d, sp = spOf(cur.p), c = comfort.get(cur.id).v;
    if (full) {
      ui.title.textContent = `${sp === 'bat' ? '🦇' : '🐾'} Đồng hành · ${d.name}`;
      ui.nm.textContent = d.name;
      ui.nmSub.textContent = `${kindOf(cur.p).name} · Cấp ${d.level}${d.mine ? '' : ` · của ${d.ownerName}`}`;
      ui.playLbl.textContent = PLAY_LBL[sp] || 'Chơi';
      ui.btn.bath.hidden = !d.mine || !g.bath; // tắm: chỉ pet của mình (chủ có thưởng)
      if (!cur.logLine) { const others = [...g.pets.values()].filter((x) => x !== cur.p && x.d); const i = hash32(`${d.id}:${Math.floor(g.serverNow() / 300_000)}`); const o = others.length ? others[i % others.length].d.name : 'bạn'; logLine(LOGS[i % LOGS.length].replace('{n}', d.name).replace('{o}', o)); }
    }
    ui.st[0].classList.toggle('on', c >= 90 || d.mood === 'urru'); ui.st[1].classList.toggle('on', d.no < 40); ui.st[2].classList.toggle('on', d.poop > 0);
    ui.row.replaceChildren(mk('b', '', String(Math.round(c))), `/100 · ${COMFORT_LBL(c)}`);
    ui.bar.style.width = `${c}%`;
    { const sv = sheenOf(d, g.serverNow()), z = sheenZone(sv); // ✨ Lông mượt: 3 vùng chữ + màu; ≥ 60 khoá nút chải
      const wv = fillOf(Number(d.drink) || 0, g.serverNow(), FILL.drink.dropH); // 💧 Nước: ≥ 60 no nước, 30–59 hơi khát, < 30 khát khô
      ui.wtRow.replaceChildren(mk('b', '', String(Math.round(wv))), `/100 · ${wv >= 60 ? 'no nước' : wv >= 30 ? 'hơi khát' : 'khát khô'}`); ui.wtBar.style.width = `${wv}%`; ui.wtBar.style.background = wv >= 60 ? '#7dd3fc' : wv >= 30 ? '#94a3b8' : '#fb923c';
      ui.shRow.replaceChildren(mk('b', '', String(Math.round(sv))), `/100 · ${z.text}`); ui.shBar.style.width = `${sv}%`; ui.shBar.style.background = z.color;
      ui.shSub.hidden = z.k !== 'shiny' || !!cur.brush; ui.shSub.textContent = `lông còn mượt, chải lại khi dưới ${BRUSH_AGAIN_BELOW}`;
      if (z.k === 'shiny' && !cur.brush && Date.now() - sparkAt > 20_000) { sparkAt = Date.now(); fly('✨', 'e', -20, 0.7); } } // lấp lánh 1 lần / 20 s (chỉ hình)
    ui.foodSub.textContent = d.no < 30 ? 'Đói meo' : d.no < 80 ? 'Vừa bụng' : 'Hài lòng mãn nguyện';
    const lu = lockUntil(d), sulky = lu > Date.now() && !cur.brush, wait = cur.brush ? 0 : brushWaitMs(d, g.serverNow()), locked = sulky || wait > 0;
    ui.btn.brush.classList.toggle('lock', locked); ui.btn.brush.dataset.tip = sulky ? `😾 ${d.name} đang dỗi · ${hhmm(lu)}` : wait ? `✨ Lông còn mượt · chải lại lúc ${hhmm(Date.now() + wait)}` : '';
    if (!locked) ui.btn.brush.querySelector('.pc-tip')?.remove();
    const clean = !cur.bath && d.sach >= BATH_AGAIN_BELOW; // 🛁 khoá khi Sạch (Worker) còn ≥ 80
    ui.btn.bath.classList.toggle('lock', clean); ui.btn.bath.dataset.tip = clean ? `🧼 Còn sạch ${Math.round(d.sach)}/100 · tắm lại khi dưới ${BATH_AGAIN_BELOW}` : '';
    if (!clean) ui.btn.bath.querySelector('.pc-tip')?.remove();
    const b = cur.brush;
    if (b) {
      const left = Math.max(0, BRUSH_MS - (now() - b.t0)), pct = left / BRUSH_MS * 100;
      ui.clk.style.background = `conic-gradient(#f472b6 0 ${pct}%,rgba(255,255,255,.15) ${pct}% 100%)`; ui.clkT.textContent = `${Math.ceil(left / 1000)} s`;
      const y = ((b.v + 50) / 150) * 100; // vị trí trên thanh (0 = −50, 100 = 100)
      ui.fill.classList.toggle('n', b.v < 0);
      if (b.v >= 0) { ui.fill.style.bottom = '33.3%'; ui.fill.style.height = `${y - 33.3}%`; } else { ui.fill.style.bottom = `${y}%`; ui.fill.style.height = `${33.3 - y}%`; }
      ui.knob.style.bottom = ui.val.style.bottom = `${y}%`; ui.val.textContent = String(Math.round(b.v));
      ui.pat.replaceChildren(`💗 Kiên nhẫn còn ${b.pat}/3 `, mk('span', '', '❤️'.repeat(b.pat) + '🖤'.repeat(3 - b.pat)));
    }
  }

  // ---------- Mỗi khung ----------
  function update() {
    if (!cur) return;
    const p = cur.p;
    if (!p.d || !g.pets.has(cur.id)) return exit(true); // pet vừa rời vườn (đổi chủ / lên bảng của người khác…)
    if (cur.bath && !g.bathing?.()) endBathIn(); // hết 20 s tắm (garden tự kết thúc): về lại sân
    camUpdate();
    const t = now();
    if (cur.glow) { if (t > cur.glowUntil) { cur.glow.remove(); cur.glow = null; } else placeGlow(); }
    if (cur.prop && cur.prop.scale.x < 1) { const k = Math.min(1, (t - cur.t0) / 400); cur.prop.scale.setScalar(Math.max(0.001, k * k * (3 - 2 * k))); } // đạo cụ mọc lên 0,4 s
    if (t - cur.t0 > 300) parts(); // xếp loại khối sớm, khi pet còn đứng (trước mọi phản ứng nằm / lăn)
    if (t - cur.uiAt < 500) return;
    cur.uiAt = t;
    const c = comfort.get(cur.id); // tự giảm 1 điểm / 10 s khi không chơi
    if (t - cur.lastPlay > 10_000 && c.v > 0 && Date.now() - c.at >= 10_000) { c.v = Math.max(0, c.v - 1); c.at = Date.now(); }
    if (cur.brush && t - cur.brush.t0 >= BRUSH_MS) { endBrush('timeout'); setMode('play'); }
    if (cur.hintUntil && t > cur.hintUntil) { ui.hint.textContent = ''; cur.hintUntil = 0; }
    if (t - cur.logAt > 180_000) { cur.logLine = null; render(true); } else render();
  }
  return {
    enter, exit, update,
    get open() { return !!cur; },
    get petId() { return cur?.id ?? null; },
    debug: { pick: (x, y) => cur && pick(x, y), parts: () => cur && parts(), score: (delta) => cur?.brush && scoreStroke({ force: delta, pts: [] }) }, // chỉ để kiểm tay (?petdebug)
    reset() { comfort.clear(); }, // rời vườn: Thoải mái về 0
    refresh() { // số liệu vườn mới về (Worker đã tính số thật): bỏ phần dự đoán đã gửi xong
      if (!g.store.queued) sent.clear();
      if (!cur) return;
      render(true); if (!ui.foods.hidden) renderFoods();
    },
  };
}
