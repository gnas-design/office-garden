// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Lõi chunk Gym có giáo án, v2: main.js import khi nhân vật tới cách gym ≤ 15 m hoặc bấm 🏋️ Gym.
// Gồm: thẻ giáo án gọn (5 biểu tượng), nhãn máy + vòng sàn, Space để tập (phím tương tác mặc định, không ghi chữ "Space" trên nhãn), bấm trạm → chạy ×2,5 tới máy (ngoài gym thì lướt tới cửa), hộp "Làm nhiệm vụ"
// khung HUD chung (rhythmHud.js) + route #gym/<trạm> + camera cận cảnh, PT Bảo Sáu Múi đi theo (coach.js + kho câu lười ptLines.js qua lines.js +
// hoạt ảnh anim.js / boxAnim.js, dev 2), ý tưởng v2 (extras.js: hạng combo, đòn vàng, Circuit, Boss tuần), nhạc theo trạm lười (stationMusic.js), máy chân, bảng + góc PT.
// Bộ máy + dạng của từng trạm là chunk riêng src/gym/st/<trạm>.js, nạp khi tới máy (có hộp ▶ nên kịp tải).
// Chạy hoàn toàn ở máy người chơi: 0 tin relay mới, KHÔNG gọi Convex (tiến độ / checkin đi qua src/gym/state.js).
// Nối với PT (dev 2): 'gym-tutorial' (PT phát bước → lõi tô thẻ / nhãn máy), 'gym-pt' (sự kiện trong bài), 'gym-move' (clip đấm boxAnim.js),
// 'gym-golden' / 'gym-boss' (extras.js), window.__gymParticles (pool hạt của anim.js). Chi tiết
import * as THREE from 'three';
import { batchStatic } from '../batch.js';
import { sfx, kit } from '../sfx.js';
import { gsfx } from '../gameSfx.js';
import * as S from './state.js'; // hợp đồng khối A (todayPlan / progress / report / onChange / tier / difficulty / summary)
import { QUESTS, TYPE, questOf, normType, typeOfPose } from './quests.js';
import { createHud, MACHINE } from './hud.js';
import { mountLegs, updateLegMachines } from './legs.js';
import { createCoaches } from './coach.js';
import { L, pick } from './lines.js';
import { onbFor, onbSeen, onbResetFromUrl, runOnb } from './onboarding.js'; // onboarding lần đầu theo môn (thiết kế 17.2)
import { createExtras, rankOf } from './extras.js';
import { boxRemote } from './boxAnim.js';
let stMusic = null; const stationMusic = () => (stMusic ||= import('./stationMusic.js')); // nhạc theo trạm (dev 2): chunk lười, nạp lúc vào máy
import { createPlanBoard, createDock } from './props.js';
import { createMarks } from './marks.js';

const { REST_MS, TRIES } = S; // 20 s nghỉ, 3 lượt / trạm / ngày: một nguồn ở state.js (khối A)
const KEY = { ' ': 'space', Spacebar: 'space', ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
const { note, hiss } = kit;
sfx.add({ // tiếng chung; tiếng riêng từng trạm (trống, xích, keng, phù, REP VÀNG…) nằm trong chunk trạm st/*.js
  gymHit: () => note(880, { dur: 0.06, type: 'triangle', vol: 0.25 }),
  gymMiss: () => note(220, { dur: 0.12, type: 'square', vol: 0.08, to: 160 }),
  gymTick: () => note(1320, { dur: 0.04, type: 'square', vol: 0.06 }),
  gymWin: () => [523, 659, 784].forEach((f, i) => note(f, { at: i * 0.1, dur: 0.22, type: 'triangle', vol: 0.4 })), // 3 nốt khi đạt
  gymFail: () => { note(392, { dur: 0.28, type: 'triangle', vol: 0.3, to: 330 }); note(330, { at: 0.3, dur: 0.4, type: 'triangle', vol: 0.3, to: 247 }); }, // "oa-oa"
});
const SFX = { hit: 'gymHit', miss: 'gymMiss', tick: 'gymTick', beat: 'gymBeat', drum: 'gymDrum', drum2: 'gymDrum2', punch: 'gymPunch', chain: 'gymChain', whoosh: 'gymWhoosh', super: 'gymSuper', clang: 'gymClang', puff: 'gymPuff', golden: 'gymGolden', finish: 'gymFinish' };
// Chunk từng trạm: import đường dẫn cố định để esbuild tách chunk.
const ST = { run: () => import('./st/run.js'), bike: () => import('./st/bike.js'), row: () => import('./st/row.js'), lift: () => import('./st/lift.js'), legs: () => import('./st/legs.js'), kick: () => import('./st/kick.js'), box: () => import('./st/box.js'), bossDance: () => import('./st/bossDance.js'), swim: () => import('./st/swim.js'), dive: () => import('./st/dive.js') };
const stKey = (q) => (q.shared && q.mode === 'dance' ? 'bossDance' : q.eng === 'd' ? 'dive' : q.mode === 'kick' ? 'kick' : q.type); // Leg Day Đá đổ chai: chunk riêng; Boss chung nhảy Audition (gym): chunk st/bossDance.js
const GYM_POSES = new Set([...Object.values(QUESTS).flatMap((l) => l.flatMap((q) => q.seat)), 'cable']);
const NUM = ['①', '②', '③', '④', '⑤'];

const NEAR_R = 1.2, NEAR_POOL = 2.0, FAST = 2.5, WARP_M = 25; // Space để tập trong 1,2 m (bục / cầu nhảy 2 m); chạy ×2,5; ngoài gym > 25 m thì lướt tới cửa

export function mountGym(ctx) {
  const { scene, camera, renderer, nav, seats, seatHits, actionHits, layout, rooms } = ctx;
  const G = layout.gym, P = layout.pool, gx0 = G.x0, gz0 = G.z0, doorX = (layout.gymWalk.x0 + layout.gymWalk.x1) / 2;
  const me = () => ctx.me();
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* riêng tư */ } };
  const restLeft = (t) => { const c = S.canTry(t); return c.reason === 'rest' ? Math.ceil(c.waitMs / 1000) : 0; }; // nghỉ giữa hai lượt: canTry của state.js là nguồn duy nhất
  const pt = (kind, detail = {}) => dispatchEvent(new CustomEvent('gym-pt', { detail: { kind, ...detail } })); // móc cho PT (dev 2)

  // ---- Cảnh: máy chân (hàng sau khu tạ), bảng giáo án (trái cửa, sát kính) + trạm sạc robot (cạnh bảng); khối tĩnh gộp còn vài mesh ----
  const root = new THREE.Group(); scene.add(root);
  const legSeats = mountLegs({ root, scene, nav, seats, seatHits, gx0, gz0 });
  let plan = S.todayPlan();
  const bx = Math.min(gx0 + 8.6, doorX - 2.2), board = createPlanBoard(bx, gz0 + 0.42); root.add(board.group);
  nav.block(bx - 0.95, bx + 0.95, gz0 + 0.2, gz0 + 0.7);
  const dock = createDock(bx + 1.5, gz0 + 1.25); root.add(dock.group); nav.block(...dock.block);
  batchStatic(root);
  board.hit.userData.action = () => openCardOrPlan(); board.hit.userData.title = '📋 Giáo án hôm nay'; scene.add(board.hit); actionHits.push(board.hit);
  const inGym = (p) => p.x > G.x0 && p.x < G.x1 && p.z > G.z0 && p.z < G.z1;
  const clampXZ = (v) => { v.x = Math.min(G.x1 - 0.45, Math.max(G.x0 + 0.45, v.x)); v.z = Math.min(G.z1 - 0.45, Math.max(G.z0 + 0.45, v.z)); return v; };
  const coach = createCoaches({ inQuest: () => !!run?.routed, sink: (t) => run?.st?.pt?.(t), scene, camera, dock: dock.top, inGym, clampXZ, water: P, legDay: plan.legDay, me, members: () => ctx.members?.() || [], nextSeat: () => { const q = nextStation(); return q && seats.find((s) => q.seat.includes(s.pose)); } });
  coach.hit.userData.action = () => robotMenu(); coach.hit.userData.title = '💪 PT Bảo · bấm để mở menu'; actionHits.push(coach.hit);
  // Pool hạt chung của anim.js (1 InstancedMesh ≤ 64) cho hiệu ứng bộ máy (boxing v3): burst(vị trí, số hạt, loại sweat | sand | gold | fire | spark).
  window.__gymParticles = { burst: (pos, n, kind, ts = 1) => coach.fx.parts.spawn(kind === 'spark' ? 'gold' : kind, pos, n, kind === 'sand' ? 1.2 : 0.8, ts) }; // ts: hạt bay chậm (boxing v5 0,6)
  const ROBOT_OFF = 'gym-robot-off', todayKey = () => S.todayPlan().day; // theo ?gymday ở localhost như giáo án
  coach.setOff(lsGet(ROBOT_OFF, '') === todayKey());
  const marks = createMarks(scene);
  const gymSeats = seats.filter((s) => GYM_POSES.has(s.pose));

  // ---- Giáo án hôm nay ----
  const rowsOf = () => plan.stations.map((s) => questOf(s, plan)).filter(Boolean);
  const hud = createHud({ onPick: (t) => goStation(t), onOpenCard: ctx.openGymCard || null });
  coach.fx.sendAct = (a) => { const m = me(); if (!m) return; m.act = a; ctx.sendPos(); setTimeout(() => { if (m.act === a) { m.act = null; ctx.sendPos(); } }, 1600); }; // đòn mạnh boxing: máy khác diễn theo act box:ko / box:combo (2 tin pos / đòn mạnh)
  const extras = createExtras({ coach, me, toast: (s, c) => hud.say(s, c) }); coach.onPerfect = () => run?.q.free || extras.perfect(); // combo lên hạng / Circuit / đòn vàng / Boss tuần
  const dayIdx = () => new Date(Date.parse(`${S.todayPlan().day}T00:00:00Z`)).getUTCDay(); // thứ trong tuần theo ngày giáo án (kể cả ?gymday)
  function stationState(q, pr) {
    const done = pr.done[q.type], tries = pr.tries[q.type] || 0, rest = restLeft(q.type);
    return { q, stars: done || 0, left: TRIES - tries, rest: done ? 0 : rest, st: done ? 'done' : tries >= TRIES ? 'lock' : tries ? 'fail' : 'go', rank: rankOf(q.type) }; // rank: huy hiệu hạng combo (extras.js)
  }
  let cardKey = '';
  function drawCard(force) {
    const pr = S.progress(), rows = rowsOf().map((q) => stationState(q, pr)), sum = S.summary?.() || {}, tr = S.tier(me()?.avatar);
    const key = JSON.stringify([rows, pr.pct, sum, tr]);
    if (!force && key === cardKey) return; cardKey = key;
    hud.renderCard({ plan, pct: pr.pct, rows, streak: sum.streak, freeze: sum.freeze, legRun: sum.legRun, tierText: `💪 Nấc ${tr.tier} · ${['Khởi động', 'Săn chắc', 'Khoẻ khoắn', 'Vận động viên', 'Huyền thoại'][tr.tier] || ''}`, day: dayIdx() });
    board.paint({ plan: { legDay: plan.legDay, rows: rowsOf() }, prog: pr, blink });
    marksKey = '';
  }
  hud.card.onredraw = () => drawCard(true);
  S.onChange(() => drawCard(true));
  function openCardOrPlan() { if (ctx.openGymCard) ctx.openGymCard(); else { hud.card.hidden = false; drawCard(true); } } // thẻ gym (card.js của khối A) nếu main gắn; chưa có thì mở thẻ giáo án
  const seatsOf = (q) => seats.filter((s) => !s.boss && q.seat.includes(s.pose)); // chỗ đứng bao Boss chung (boss.js) không thuộc trạm giáo án
  const standOf = (s) => ({ x: s.x - Math.sin(s.rot || 0) * 1.2, z: s.z - Math.cos(s.rot || 0) * 1.2 }); // chỗ đứng trước bục / chân cầu nhảy (lùi 1,2 m)
  // Bấm trạm trong thẻ: chạy ×2,5 theo A* tới máy trống gần nhất, tới nơi tự ngồi + hộp ▶; ngoài gym > 25 m thì lướt tới cửa gym trước.
  function goStation(type) {
    const q = rowsOf().find((x) => x.type === type), m = me(); if (!q || !m || ctx.busy() || run) return;
    const p = m.ch.root.position, list = seatsOf(q).filter((s) => !ctx.seatTaken(s)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    const mname = MACHINE[q.seat[0]];
    if (!list.length) { if (!coach.say(pick(L.busy, { name: mname }), { force: true })) ctx.bubble(`${mname}: máy đang bận hết rồi`); return; }
    const s = list[0], all = seatsOf(q).filter((x) => x.pose === s.pose).sort((a, b) => a.x - b.x || a.z - b.z), n = all.indexOf(s) + 1;
    coach.goTo(s.x, s.z, 10, s); coach.say(pick(L.guide, { name: mname, n }), { force: true }); // HLV đi trước dẫn đường, chỉ máy trống
    loadSt(q);
    // Lệnh đi A* của main.js (me.autoTarget) kèm hệ số fast (main.js speedNow); tin pos vẫn là path + spd như cũ. Tới nơi: ngồi máy (sitOn) / hỏi ▶ (open).
    const go = () => {
      const mm = me(); if (!mm || ctx.busy()) return;
      if (s.pose === 'dive' || s.pose === 'board') { const st = standOf(s); mm.autoTarget = { x: st.x, z: st.z, rot: s.rot, fast: FAST, open: () => beforeSit(s) }; }
      else mm.autoTarget = { x: s.x, z: s.z, sitOn: s, fast: FAST };
      ctx.focusOn?.(new THREE.Vector3(s.x, 0, s.z), 1.8, true);
    };
    const door = rooms.gymEntry, far = !m.sitting && !inGym(p) && !(p.x > P.x0 - 2 && p.x < P.x1 + 2 && p.z > P.z0 - 2 && p.z < P.z1 + 2) && Math.hypot(p.x - door.x, p.z - door.z) > WARP_M;
    if (far) dash(() => { const mm = me(); if (mm && !mm.sitting && !ctx.busy()) { mm.autoTarget = null; mm.ch.root.position.set(door.x, 0, door.z); ctx.sendPos(); } go(); }); else go(); // lướt tới cửa: đặt thẳng vị trí rồi gửi
  }
  // Lướt nhanh tới cửa gym: vệt gió + mờ dần 0,3 s, hiện ở cửa rồi chạy vào.
  function dash(then) {
    const d = document.createElement('div'); d.className = 'gq-dash'; document.body.appendChild(d);
    setTimeout(then, 300); setTimeout(() => d.remove(), 700);
  }

  // ---- Hộp "Làm nhiệm vụ" ----
  let run = null, lastSitKey = '', pending = null, choiceFor = null, choiceGo = null, starting = false;
  const planQuestFor = (pose) => rowsOf().find((q) => q.seat.includes(pose));
  // Tập tự do ("Tập tự do"): máy / hồ ngoài giáo án chơi được, dạng xoay theo ngày trong các dạng của đúng máy; free: không lượt, không điểm, 0 Convex.
  const freeQ = (pose) => { const t = typeOfPose(pose), l = QUESTS[t] || [], ix = [...l.keys()].filter((i) => l[i].seat.includes(pose) && !l[i].legDayOnly), v = ix[plan.dayNo % ix.length]; return v == null ? null : { ...l[v], type: t, v, free: 1 }; };
  function offerChoice(q, onGo, onFree) {
    const pr = S.progress(); choiceFor = q; choiceGo = onGo; loadSt(q); // bắt đầu tải chunk trạm ngay khi hiện hộp ▶
    hud.choice(q, { tries: pr.tries[q.type] || 0, rest: restLeft(q.type) }, onGo, onFree);
  }
  // Bục xuất phát / cầu nhảy: hỏi TRƯỚC khi bước lên (bước lên là nhảy ngay). Trả true nếu đã giữ lại để hỏi.
  function beforeSit(seat) {
    if (seat.boss) return boss ? boss.beforeSit(seat) : true; // Boss chung góc Yoga: ngủ / gục thì giữ lại
    if (seat.pose !== 'dive' && seat.pose !== 'board') return false;
    const q = planQuestFor(seat.pose) || freeQ(seat.pose), pr = S.progress();
    if (!q || (!q.free && pr.done[q.type])) return false;
    if (ctx.seatTaken(seat)) return false;
    offerChoice(q, () => { if (!q.free && (restLeft(q.type) || (pr.tries[q.type] || 0) >= TRIES)) return; hud.hideChoice(); choiceFor = null; pending = { q, seat }; loadSt(q).then(() => ctx.goSit(seat, true), () => ctx.goSit(seat, true)); }, () => ctx.goSit(seat, true));
    return true;
  }

  // ---- Chunk trạm ----
  // Khung HUD chung (rhythmHud.js) là chunk riêng dùng chung mọi trạm, nạp cùng lúc với chunk trạm (lõi nhẹ hơn ~3 KB nén).
  const stMods = {}; let stageP = null, stageMod = null;
  const loadStage = () => (stageP ||= import('./rhythmHud.js').then((m) => { stageMod = m; }, (e) => { stageP = null; throw e; }));
  function loadSt(q) { const k = stKey(q); return (stMods[k] ||= Promise.all([ST[k](), loadStage()]).then(([m]) => m, (e) => { delete stMods[k]; throw e; })); }

  // ---- Chạy quest ----
  const opts = (q) => ({
    tries: S.progress().tries?.[q.type] || 0, // số lượt đã chơi hôm nay (Đá đổ chai: tháp xa / cao dần)
    hard: S.difficulty?.() ?? 1 + 0.05 * Math.min(4, S.tier(me()?.avatar).tier || 0), // nấc thân hình THẬT (Giữ dáng vẫn tính độ khó theo thể lực)
    golden: q.type === 'lift' || (q.type === 'legs' && plan.legDay), // rep cuối thử thách: tạ mọi ngày, chân ngày Leg Day
    say: (s, c) => { run?.st?.judge(s, c); if (!run) return; if (run.phase === 'play') dispatchEvent(new CustomEvent('gym-bip', { detail: { text: s } })); /* 🦇 Píp cạnh vai phản ứng (season/bip.js, phòng gym): chỉ máy mình, 0 tin */ if (s === 'Hoàn hảo!' || s === 'CHUẨN!') { run.combo++; coach.happy(); if (run.combo % 4 === 0) { coach.say(pick(L.combo, { n: run.combo })); confetti(8); } } else if (/Trượt|sớm|lâu|Nhầm|Lỡ|Lệch|ngắn|Quên|Hụt|Trúng|Khoá|vội|Run|Chưa|Buông/.test(s)) run.combo = 0; },
    sfx: (n, a) => { gsfx(SFX[n] || n, a); if (n === 'hit' || n === 'tick' || n === 'drum' || n === 'punch') coach.blink(); }, // đèn ăng-ten nháy theo nhịp
    ev: (n) => { if (run) run.ev = n; },
    fx: (k, v) => { fxEv(k, v); run?.ctl.fx?.(k, v); },
    warn: (n) => { if (!run || run.warned) return; run.warned = true; coach.worry(); coach.say(L.warn[n], { force: true, sec: 3 }); }, // nhắc sắp fail đúng 1 lần / lượt
    dive: () => me()?.dive || null, boardH: () => me()?.dive?.board?.h || me()?.sitting && rooms.boards?.find((b) => Math.hypot(b.seatX - me().sitting.x, b.seatZ - me().sitting.z) < 0.1)?.h,
    ghost: q.ghost && q.type === 'box' ? boxGhost() : undefined,
  });
  // Sự kiện bộ máy → hiệu ứng nhỏ + móc PT.
  function fxEv(k, v) {
    if (!run || k === 'move') return;
    if (k === 'splash') burst(v ? '💦' : '🌊', 6);
    else if (k === 'glide') burst('🌊', 8);
    else if (k === 'peak' || k === 'ko') { confetti(k === 'ko' ? 24 : 12); }
    else if ((k === 'fly' || k === 'ko') && run.q.type === 'bike') { if (k === 'ko') burst('💫', 4, 0.9); const now = performance.now(); if ((run.acts || 0) < 12 && now - (run.actAt || -1e9) >= 5000) { run.acts = (run.acts || 0) + 1; run.actAt = now; coach.fx.sendAct(`bike:${k}`); } } // xe đạp Flappy (24.5): đổi trạng thái rời đường / đụng cột, ≤ 1 act / 5 s, ≤ 12 / lượt
    else if (k === 'legdone' && run.q.mode === 'kick' && !run.legAct) { run.legAct = 1; coach.fx.sendAct(v >= 10 ? 'leg:strike' : v >= (run.q.needCans || 6) ? 'leg:win' : 'leg:miss'); if (v >= (run.q.needCans || 6)) confetti(v >= 10 ? 20 : 10); } // Đá đổ chai: 1 act / lượt (19.8)
    else if (k === 'act') { const now = performance.now(); if ((run.acts || 0) < 12 && now - (run.actAt || -1e9) >= 5000) { run.acts = (run.acts || 0) + 1; run.actAt = now; coach.fx.sendAct(v); } if (/:ko$/.test(v)) burst('💫', 4, 0.9); } // minigame trạm (26.0): act do bộ máy đặt tên, ≤ 1 / 5 s, ≤ 12 / lượt
    else if (k === 'golden') { confetti(14, ['✨', '⭐', '💛']); }
    else if (k === 'combo' && run.q.type === 'box') coach.happy();
    else if (k === 'stun') coach.worry();
    pt(k, { type: run.q.type, v });
  }
  // Bóng ma boxing (dạng 5): lượt tốt nhất hôm trước, lưu máy mình.
  const GHOST_K = () => `gym-box-ghost:${me()?.def?.name || 'me'}`;
  function boxGhost() { const g = lsGet(GHOST_K(), {}), d = Object.keys(g).filter((x) => x < S.todayPlan().day).sort().pop(); return d ? g[d] : null; }
  function saveBoxGhost(score, dur) { const g = lsGet(GHOST_K(), {}), day = S.todayPlan().day; if (!g[day] || g[day].score < score) g[day] = { score: Math.round(score), dur }; for (const k of Object.keys(g).sort().slice(0, -3)) delete g[k]; lsSet(GHOST_K(), g); }

  function start(q) {
    const pr = S.progress(), m = me();
    if (run || starting || !m || (!q.free && ((pr.tries[q.type] || 0) >= TRIES || restLeft(q.type) || pr.done[q.type]))) return;
    starting = true; hud.hideChoice(); choiceFor = null;
    loadSt(q).then((mod) => { starting = false; begin(q, mod); }, (e) => { starting = false; console.warn('[gym] trạm', e); ctx.bubble?.('Mạng chập chờn: chưa tải được máy, thử lại nhé'); });
  }
  // API cho chunk trạm (st/*.js).
  const api = (q) => ({ THREE, scene, rooms, P, q, me, sendPos: () => ctx.sendPos(), day: () => S.todayPlan().day, stage: () => run?.st, sfx: (n, a) => gsfx(SFX[n] || n, a),
    coachWarn: (k, sec) => coach.say(L.warn[k], { force: true, sec }), labelsNear: (on) => labelsNear(on),
    // Hiệu ứng lực (boxing v3): rung camera px trong ms + zoom giật (phần), hạt emoji dự phòng quanh chân / thân.
    shake: (px, ms, zk = 0) => { if (run) run.shake = { px, until: performance.now() + ms, zk, ms }; },
    burst: (ch, n, up = 0.5) => burst(ch, n, up) });
  // Trước lượt thật ("không hiểu gì luôn"): màn CÁCH CHƠI (lần đầu mỗi dạng: đủ, chờ "Hiểu rồi" / 5 s; lần sau: gọn 2,5 s + "Xem lại")
  // lần đầu thêm TẬP THỬ 9 s (không tính lượt, không fail, có phản hồi), rồi đếm ngược "Sẵn sàng 3-2-1" 3 s. Bơi / nhảy cầu đi thẳng (có luồng riêng).
  const HOWTO_K = 'gym-howto', PRACTICE_S = 9, READY_S = 3;
  // Onboarding lần đầu theo môn (onboarding.js, thiết kế 17.2: mẫu SQUAT giữ đỉnh): có kịch bản + chưa có cờ gymOnb:<loại>_<máy> thì thay CÁCH CHƠI + TẬP THỬ.
  onbResetFromUrl();
  function begin(q, mod) {
    const m = me(); if (run || !m) return;
    const o = opts(q), A = api(q), ctl = mod.session ? mod.session(A) : mod.fx?.(A) || {};
    ctl.opts?.(o);
    const direct = q.type === 'swim', seen = lsGet(HOWTO_K, {}), first = !direct && !seen[q.name];
    const oP = { ...o, warn: () => {}, ev: () => {}, golden: false, onb: true, fx: (k, v) => run?.ctl.fx?.(k, v) }; // tập thử: không nhắc fail, không sự kiện PT, không act relay (boxing v4)
    const eng = mod.make(q, first ? oP : o); ctl.bind?.(eng);
    const now = performance.now();
    run = { q, eng, mod, ctl, o, at: now, last: now, seatKey: sitKey(m), combo: 0, warned: false, cheerAt: now, routed: false, st: stageMod.createStage(), phase: direct ? 'play' : 'howto', phaseAt: now, first };
    const st = run.st, [lw, lh] = mod.laneOf?.(q) || mod.lane || [360, 86]; // laneOf: cỡ làn theo dạng (giá squat: thanh 420 px)
    if (eng.lane) run.lane = st.lane(lw, lh);
    if (eng.gauge || eng.gkeys) { run.gauge = st.gauge(true, !!eng.gauge); st.gaugeKeys(eng.gkeys, !!eng.gauge); } // không thước (xe đạp): chỉ chip phím; có thước: Space = chip ① NHẤN → ② ĐÈ → ③ THẢ
    st.setSide(!direct && !ctl.under); // HUD sang cột phải (trừ bơi / Boss nhảy Audition: dãy phím dưới thân)
    st.keys(eng.hint || []); st.title(`${TYPE[q.type].icon} ${MACHINE[q.seat[0]]}`, q.name);
    if (eng.level != null) st.label('<span class="lv">CẤP<b>1</b></span>');
    ctx.lockWalk(true); hud.hideChoice();
    run.wait = !!ctl.wait; // anim.js (PT) đọc run.wait / run.combo / run.eng / run.q
    if (ctl.wait) { st.el.style.visibility = 'hidden'; hud.say('Chuẩn bị xuống nước…', '#38bdf8'); } else routeOn();
    if (q.type !== 'swim' && !ctl.ownMusic) stationMusic().then((mu) => { if (run?.q === q) mu.startStationMusic(q.type, S.todayPlan().dayNo); }).catch(() => {}); // nhạc theo trạm (bơi có nhạc riêng)
    pt('start', { type: q.type, name: q.name, mode: q.mode }); if (q.free) hud.say('Tập tự do · không tính điểm', '#a5f3fc');
    const ob = !direct && !ctl.noOnb && onbFor(q, m.sitting?.pose, mod.onb); // Boss nhảy Audition: không onboarding boxing
    if (ob && !onbSeen(ob.key)) { // 4 bước trong cụm; xong / bỏ qua thì lưu cờ, đánh dấu đã xem cách chơi, bộ máy thật mới rồi đếm ngược
      run.phase = 'onb'; const r = run;
      r.onb = runOnb(ob, { q, st, o: oP, make: mod.make, bind: (e) => { r.eng = e; r.ctl.bind?.(e); r.combo = 0; }, done: () => { if (run !== r) return; r.onb = null; const sn = lsGet(HOWTO_K, {}); sn[q.name] = 1; lsSet(HOWTO_K, sn); const e = mod.make(q, o); r.ctl.bind?.(e); r.eng = e; r.combo = 0; st.combo(0); setPhase(r.ctl.quick ? 'play' : 'ready'); } }); // ctl.quick (boxing v5): xong onboarding vào chơi thật luôn
    } else if (!direct && ctl.quick) { run.first = false; if (first) { const e2 = mod.make(q, o); ctl.bind?.(e2); run.eng = e2; } setPhase('ready'); } // boxing v5: không màn cách chơi / tập thử (đã học qua onboarding), đếm ngược rồi chơi
    else if (!direct) showHowto(first);
    loop();
  }
  function showHowto(full) {
    const r = run, e = r.eng, h = { title: `${TYPE[r.q.type].icon} ${r.q.name}`, goal: e.howto?.goal || 'Làm theo nút sáng, đúng nhịp là có sao ⭐', keys: e.howto?.keys || e.gkeys || [], demo: e.howto?.demo };
    r.phase = 'howto';
    r.closeHowto = r.st.howto(h, { full, onDone: () => { if (run !== r) return; r.closeHowto = null; const s = lsGet(HOWTO_K, {}); s[r.q.name] = 1; lsSet(HOWTO_K, s); setPhase(r.first ? 'practice' : 'ready'); }, onReplay: () => { if (run === r) showHowto(true); } });
  }
  function setPhase(ph) {
    const r = run; if (!r) return;
    if (r.phase === 'practice' && ph === 'ready') { const e = r.mod.make(r.q, r.o); r.ctl.bind?.(e); r.eng = e; r.combo = 0; r.st.combo(0); } // hết tập thử: bộ máy mới cho lượt thật
    r.phase = ph; r.phaseAt = performance.now(); r.last = r.phaseAt;
    if (ph === 'practice') r.st.ready('TẬP THỬ', 'Thử bấm xem · không tính lượt');
    r.st.demo?.(ph === 'practice'); // lần đầu: bàn tay 👆 làm mẫu qua ba chip suốt nhịp tập thử
    if (ph === 'play') r.st.ready(null);
  }
  // Mỗi khung: tập thử hết giờ / hết đếm ngược thì sang pha kế.
  function phaseTick() {
    const r = run, el = (performance.now() - r.phaseAt) / 1000;
    if (r.phase === 'onb') return;
    if (r.phase === 'practice') { if (el > 1.6) r.st.ready(null); if (el >= PRACTICE_S || r.eng.res) setPhase('ready'); }
    else if (r.phase === 'ready') { const n = Math.ceil(READY_S - el); if (n > 0) r.st.ready(String(n), n === READY_S ? 'SẴN SÀNG' : ''); else if (el < READY_S + 0.6) r.st.ready('BẮT ĐẦU!'); else setPhase('play'); }
  }
  function sync() { if (!run) return; const now = performance.now(), dt = Math.min(0.1, (now - run.last) / 1000); run.last = now; if (!run.ctl.wait && dt > 0 && (run.phase === 'play' || run.phase === 'practice')) run.eng.step(dt); else if (run.phase === 'onb' && dt > 0) run.onb?.step(dt); }
  function loop() {
    if (!run) return;
    sync();
    const m = me(), q = run.q, ctl = run.ctl;
    // Huỷ (không mất lượt): rời máy, bị dời đi, ra khỏi hồ giữa chừng.
    if (!m || run.eng.cancel || (q.type !== 'swim' && sitKey(m) !== run.seatKey) || ctl.cancel?.(m)) return finish(null);
    if (ctl.loop?.(m)) { run.last = performance.now(); run.st.el.style.visibility = ''; routeOn(); } // vừa xuống nước: bắt đầu bơi
    run.wait = !!ctl.wait || run.phase === 'howto' || run.phase === 'ready'; if (run.eng.combo != null) run.combo = run.eng.combo;
    if (run.phase !== 'play') phaseTick();
    if (!ctl.wait) draw();
    if (performance.now() - run.cheerAt > 15_000 && !ctl.wait) { run.cheerAt = performance.now(); coach.say(pick(L.cheer)); } // cổ vũ ≤ 1 câu / 15 s
    if (run.phase === 'play' && run.eng.res) return finish(run.eng.res);
    requestAnimationFrame(loop);
  }
  // Vẽ phần lõi của bộ máy vào khung HUD chung.
  function draw() {
    const e = run.eng, st = run.st, q = run.q;
    if (run.ctl.draw) return run.ctl.draw(st);
    if (run.lane) e.lane(run.lane.g, run.lane.w, run.lane.h);
    if (run.gauge) { e.gauge(run.gauge.g, run.gauge.w, run.gauge.h); st.gaugeBlit(); } // HUD v4: thước vẽ lại xoay ngang vào thanh ĐÈ → THẢ
    const s = e.stat?.() || {};
    if (e.score != null) st.score(Math.round(e.score), 'ĐIỂM'); else st.score(s.big ?? '', s.label || '');
    st.title(`${TYPE[q.type].icon} ${MACHINE[q.seat[0]]}`, s.sub ?? q.name);
    st.beat(e.beat?.() || null); st.boss(e.hp ?? null); st.ghost(e.ghost != null ? `👻 bóng ma ${e.ghost.toLocaleString('en-US')} điểm` : null);
    st.combo(e.combo ?? run.combo); st.level(e.level);
    const pr = run.phase === 'practice', left = Math.max(0, Math.ceil(PRACTICE_S - (performance.now() - run.phaseAt) / 1000));
    if (run.phase === 'onb') { st.goal({ text: 'Hướng dẫn lần đầu · không tính lượt', p: 0 }); run.onb?.draw(); return; }
    st.goal(pr ? { text: `TẬP THỬ · thử bấm xem, không tính lượt · còn ${left} s`, p: 1 - left / PRACTICE_S } : run.phase === 'play' ? e.goal?.() || null : null);
    st.tip(pr || run.phase === 'play' ? e.tip?.() || null : null); st.keyNext(e.nextKey?.() || null); for (const [k, on] of e.dimKeys?.() || []) st.keyDim(k, on);
  }
  // Route #gym/<trạm>: không cảnh mới, chỉ đổi camera + ẩn UI; Back / Esc thoát quest (không mất lượt).
  let routeSkip = false, routeHash = '';
  const onPop = () => { if (routeSkip) { routeSkip = false; return; } if (run?.routed && location.hash !== routeHash) finish(null); };
  addEventListener('popstate', onPop);
  function routeOn() {
    if (!run || run.routed) return; run.routed = true;
    routeHash = `#gym/${run.mod.slug || run.q.type}`;
    if (location.hash !== routeHash) history.pushState({ gym: 1 }, '', routeHash);
    document.body.classList.add('gym-route'); labelsNear(true); marks.hide();
    ctx.swimCam?.(run.ctl.cam?.() || camOf(run));
  }
  function routeOff(r) { if (!r.routed) return; document.body.classList.remove('gym-route'); ctx.swimCam?.(null); if (location.hash === routeHash) { routeSkip = true; history.back(); } labelsNear(false); }
  // Camera cận cảnh đặt sẵn theo loại máy (st/<trạm>.js cam: az lệch so với hướng mặt, el ngẩng, h = chiều cao khung nhìn m): nhân vật ở giữa phần trên.
  function camOf(r) {
    const m = me(), p = m.ch.root.position.clone(), ry = m.ch.root.rotation.y, pose = m.sitting?.pose, cm = r.mod.cam || {}, c = window.__gymCam?.[pose] || cm[pose] || cm, cy = p.y + (m.ch.headTop || 1.8) * 0.5;
    // az lệch so với hướng mặt (đặt camera phía bên kia chỗ PT đứng, coach.js SPOT); ox −0,12: HUD v4 dời nhân vật sang ~62 % ngang màn, cụm HUD bên trái (bỏ ox riêng từng trạm); tin 1,2 s cho êm.
    const v = { x: p.x, z: p.z, y: cy + (c.dy || 0), az: ry + (c.az ?? 0.6), el: c.el ?? 0.3, h: c.h ?? 4.2, up: c.up ?? 0, clip: c.clip ?? 10, ox: r.q.type === 'swim' ? 0 : r.ctl.ox ?? -0.12, tin: 1.2 }; // ctl.ox: boxing v5 hàng ô giữa đáy → nhân vật giữa màn (0)
    r.camV = v; return () => v;
  }
  // Ẩn nhãn tên người xa hơn 6 m khi đang ở route (giữ người gần + bong bóng chat).
  function labelsNear(on) {
    const m0 = me(), p = m0?.ch.root.position;
    for (const m of ctx.members?.() || []) { const w = m.tagEl?.parentElement; if (!w || m === m0) continue; const far = on && p && Math.hypot(m.ch.root.position.x - p.x, m.ch.root.position.z - p.z) > 6; w.style.visibility = far ? 'hidden' : ''; }
  }
  function finish(res) {
    const r = run; r.seat = me()?.sitting; run = null;
    r.ctl.end?.(res); routeOff(r); if (r.q.type !== 'swim') stMusic?.then((mu) => mu.stopStationMusic()).catch(() => {});
    ctx.lockWalk(false); coach.release();
    if (!res) { r.st.remove(); hud.say(r.q.shared ? boss?.done(r.eng) || '' : 'Đã huỷ · không mất lượt', '#cbd5e1'); return; } // Boss chung: Esc vẫn gửi số cú đã đánh (1 lần)
    if (r.q.free) { r.st.remove(); gsfx(res.ok ? 'gymWin' : 'gymFail'); pt('end', { type: r.q.type, ok: res.ok }); if (res.ok) confetti(8); else coach.worry(); return hud.result({ q: r.q, ok: res.ok, why: r.q.shared ? boss?.done(r.eng) : res.why, free: 1, onNext: r.q.type === 'swim' ? null : () => start(r.q) }); } // tập tự do: không report / checkin / boss / vàng / kỷ lục, thử lại không giới hạn
    const before = S.progress().pct;
    S.report(r.q.type, { ok: res.ok, stars: res.stars });
    const pr = S.progress(), left = TRIES - (pr.tries[r.q.type] || 0);
    gsfx(res.ok ? 'gymWin' : 'gymFail');
    const failLine = L.fail[r.q.lock && /trượt liền|Khoá/i.test(res.why) ? 'lock' : r.ev] || L.fail.any;
    const next = nextStation(pr), toStreak = pr.pct >= 60 ? 0 : Math.ceil((60 - pr.pct) / 20);
    let why = res.why, card = null;
    const extra = r.ctl.result?.(res); // bơi: kỷ lục + vết bóng ma + thẻ hết bài
    if (extra) { why += extra.why || ''; card = extra.card; if (extra.confetti) confetti(); }
    else if (res.ok && r.q.type === 'box') { const sx = r.eng.stats(); card = { ratio: sx.ratio, stars: res.stars, line: `Perfect ${sx.perfect} · Good ${sx.good} · Miss ${sx.miss} · combo ${sx.maxCombo}` }; if (r.q.ghost) saveBoxGhost(r.eng.score, r.eng.t); }
    pt('end', { type: r.q.type, ok: res.ok, stars: res.stars, golden: r.eng.golden === 'ok' });
    if (r.eng.golden === 'ok' || r.eng.golden === 'miss') dispatchEvent(new CustomEvent('gym-golden', { detail: { ok: r.eng.golden === 'ok', type: r.q.type } })); // extras.js: ting vàng, PT, hạng
    const showRes = () => hud.result({ q: r.q, ok: res.ok, stars: res.stars, why, coachLine: failLine, left, toStreak, onNext: next ? () => goStation(next.type) : null, restUntil: Date.now() + REST_MS });
    if (card) { r.st.end(card); setTimeout(() => { r.st.remove(); showRes(); }, 2500); } // thẻ hết bài S/A/B/C giữa màn 2,5 s rồi mới hiện hộp kết quả
    else { r.st.remove(); showRes(); }
    if (!res.ok) { coach.worry(); if (r.seat) coach.front(r.seat, 3); coach.say(failLine, { force: true, sec: 5 }); } // lướt tới đỡ + động viên
    else {
      coach.happy(); confetti(10);
      const nx = next ? ` ${pick(L.next, { name: MACHINE[next.seat[0]].toLowerCase(), left: Math.max(1, toStreak) })}` : '';
      if (before < 100 && pr.pct >= 100) { coach.say(pick(L.p100), { force: true, sec: 6 }); confetti(); }
      else if (before < 60 && pr.pct >= 60) { coach.say(pick(L.p60), { force: true, sec: 5 }); confetti(); }
      else coach.say(pick(L.pass, { stars: '★'.repeat(res.stars) }) + nx, { force: true, sec: 5 });
    }
    drawCard(true);
  }
  // Trạm tiếp gần nhất chưa xong (còn lượt).
  function nextStation(pr = S.progress()) {
    const p = me()?.ch.root.position, d = (q) => { const s = seatsOf(q); return p && s.length ? Math.min(...s.map((x) => Math.hypot(x.x - p.x, x.z - p.z))) : 0; };
    return rowsOf().filter((q) => !pr.done[q.type] && (pr.tries[q.type] || 0) < TRIES).sort((a, b) => d(a) - d(b))[0] || null;
  }
  // Menu bấm PT của mình: mẹo + dẫn đường + mục của PT (im / tắt / xem lại hướng dẫn / thẻ / 4 chế độ nói), 13.5.
  function robotMenu() {
    const p = coach.hit.getWorldPosition(new THREE.Vector3()).project(camera), r = renderer.domElement.getBoundingClientRect();
    hud.menu(r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height - 30, [
      ['💡 Mẹo máy này', () => { const s = me()?.sitting, q = (s && planQuestFor(s.pose)) || nextStation(); if (q) coach.say(L.tip[q.type]?.[q.v] || '', { force: true, sec: 6 }); }],
      ['➡️ Dẫn tới trạm tiếp', () => { const q = nextStation(); if (q) goStation(q.type); else coach.say(pick(L.p100), { force: true }); }],
      ...coach.menuItems(() => openCardOrPlan()),
    ]);
  }
  function confetti(n = 36, set = ['🎉', '🎊', '⭐', '💪', '⚡']) { for (let i = 0; i < n; i++) { const d = document.createElement('div'); d.className = 'gq-conf'; d.textContent = set[i % set.length]; d.style.left = `${Math.random() * 100}vw`; d.style.top = `${-5 - Math.random() * 20}vh`; d.style.animationDelay = `${Math.random() * 0.6}s`; document.body.appendChild(d); setTimeout(() => d.remove(), 3200); } }
  // Bắn vài hạt quanh chân nhân vật (vũng nước, thuyền lướt).
  function burst(ch, n, up = 0) { const f = scr.feet, h = scr.head; if (!f) return; const p = h && up ? [f[0], f[1] + (h[1] - f[1]) * up] : f; for (let i = 0; i < n; i++) { const d = document.createElement('div'); d.className = 'gq-pop'; d.textContent = ch; d.style.left = `${p[0] + (Math.random() - 0.5) * 120}px`; d.style.top = `${p[1] - Math.random() * 40}px`; d.style.animationDelay = `${Math.random() * 0.15}s`; document.body.appendChild(d); setTimeout(() => d.remove(), 1000); } }

  // ---- Space để tập: trong 1,2 m của máy (bục / cầu nhảy 2 m), chưa trong quest, ô chat không mở. Ưu tiên máy đúng giáo án chưa xong, rồi gần nhất ----
  let cand = null;
  function pickCand(m) {
    if (run || starting || !m || m.dive || m.swimming || ctx.busy()) return null;
    const p = m.ch.root.position, pr = S.progress(), rows = rowsOf();
    let best = null, bs = 1e9;
    for (const s of gymSeats) {
      const d = Math.hypot(s.x - p.x, s.z - p.z), R = s.pose === 'dive' || s.pose === 'board' ? NEAR_POOL : NEAR_R;
      if (d > R) continue;
      if (m.sitting && m.sitting.x === s.x && m.sitting.z === s.z) continue; // đang ngồi máy này: Space = ▶ (hộp)
      const q = rows.find((x) => x.seat.includes(s.pose)), want = q && !pr.done[q.type] && (pr.tries[q.type] || 0) < TRIES && !ctx.seatTaken(s);
      const score = (want ? 0 : 100) + d; if (score < bs) { bs = score; best = s; }
    }
    return best;
  }
  function trainAt(s) {
    const q = planQuestFor(s.pose); if (q) loadSt(q);
    if ((s.pose === 'dive' || s.pose === 'board') && beforeSit(s)) return;
    ctx.goSit(s, true);
  }

  // Phím: Space để tập / ▶ khi chưa quest; đang quest thì bắt hết (capture trên window, chặn luôn đi lại / phím tắt khác).
  const onKey = (down) => (ev) => {
    if (ev.target.closest?.('input, textarea, select, [contenteditable="true"]')) return; // ô chat mở: Space gõ chữ
    if (!run) {
      if (!down || KEY[ev.key] !== 'space' || ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey || starting) return;
      if (ptPanelOpen()) return; // hộp PT (hỏi đồng ý / hướng dẫn) tự bắt Space / Enter
      if (hud.boxOpen && choiceGo && !ctx.busy()) { ev.preventDefault(); ev.stopImmediatePropagation(); const go = choiceGo; choiceGo = null; go(); return; }
      const c = cand && pickCand(me()); if (!c) return;
      ev.preventDefault(); ev.stopImmediatePropagation(); trainAt(c); return;
    }
    if (ev.key === 'Escape') { if (down) { if (run.phase === 'onb') run.onb?.skip(); else finish(null); } ev.preventDefault(); ev.stopImmediatePropagation(); return; }
    const lt = typeof ev.key === 'string' && ev.key.length === 1 && run.eng.letters?.includes(ev.key.toLowerCase()) ? ev.key.toLowerCase() : null; // boxing v4: W A S D bước, H J Y U đòn (bộ máy khai báo letters)
    if (run.phase === 'onb') { ev.preventDefault(); ev.stopImmediatePropagation(); if (!ev.repeat || !down) { sync(); run.onb?.key(KEY[ev.key] || lt, down, ev.key); } return; } // onboarding tự xử lý phím (Space / Enter / R; boxing thêm chữ)
    if (run.phase === 'howto' || run.phase === 'ready') { ev.preventDefault(); ev.stopImmediatePropagation(); if (down && !ev.repeat && run.phase === 'howto' && (KEY[ev.key] === 'space' || ev.key === 'Enter')) run.closeHowto?.(); return; } // đang xem cách chơi / đếm ngược
    const k = KEY[ev.key] || lt || (/^[wasd]$/i.test(ev.key) ? 'wasd' : null); if (!k || (k === 'down' && run.q.eng !== 's' && !run.eng.useDown)) return; // ↓: bơi dãy phím / bộ máy khai useDown (Đá đổ chai: canh góc); chữ: bộ máy có letters (boxing v4, Đá đổ chai W S 1 2 3)
    ev.preventDefault(); ev.stopImmediatePropagation();
    if (k === 'wasd' || (down && ev.repeat)) return;
    run.st.keyOn(k, down); // nút thao tác cạnh thước sáng khi đang bấm
    sync(); if (!run.ctl.wait) (down ? run.eng.down : run.eng.up)?.(k);
  };
  const kd = onKey(true), ku = onKey(false), blur = () => { if (run) for (const k of ['space', 'left', 'right', 'up', 'down', ...(run.eng.letters || [])]) run.eng.up?.(k); };
  // Space sau khi bấm chuột vào nút HTML (zoom…): nút giữ focus nên Space bấm nút thêm lần nữa thay vì vào bàn / quẻ. Nhớ nút do CHUỘT focus (pointerdown), Space thì nhả focus nút đó; Tab xoá dấu nên nút focus bằng phím vẫn dùng Space như thường; ô nhập không bị đụng
  let mouseBtn = null;
  addEventListener('pointerdown', (e) => { mouseBtn = e.target.closest?.('button, a') || null; }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Tab') mouseBtn = null; else if (e.key === ' ' && !e.repeat && mouseBtn && document.activeElement === mouseBtn) { mouseBtn.blur(); mouseBtn = null; } }, true);
  addEventListener('keydown', kd, true); addEventListener('keyup', ku, true); addEventListener('blur', blur);

  // ---- Hướng dẫn 3 bước lần đầu (13.2): PT (coach.js, dev 2) dẫn và phát 'gym-tutorial' { src: 'pt', step }; lõi tô sáng chỗ PT đang chỉ ----
  // bước 1: thẻ giáo án (viền cam nhấp nháy) · bước 2: nhãn máy hôm nay (viền vàng) · bước 0: xong / bỏ qua. Space / Enter qua bước do hộp PT bắt.
  let tutStep = 0;
  const onTut = (e) => { const d = e.detail || {}; if (d.src !== 'pt') return; tutStep = d.step || 0; hud.card.classList.toggle('tut', tutStep === 1); if (tutStep === 1) { hud.card.hidden = false; drawCard(true); } marksKey = ''; };
  addEventListener('gym-tutorial', onTut);
  const ptPanelOpen = () => !!document.querySelector('.pt-ask'); // hộp hỏi / hướng dẫn của PT đang mở: Space thuộc hộp đó

  // ---- Mỗi khung (main.js tick) ----
  const sitKey = (m) => (m?.sitting ? `${m.sitting.pose}|${m.sitting.x.toFixed(2)}|${m.sitting.z.toFixed(2)}` : '');
  let inside = false, greetAt = 0, blink = 0, blinkAt = 0, dayKey = JSON.stringify(plan), marksAt = 0, marksKey = '';
  const _v = new THREE.Vector3(), scr = { feet: null };
  const toScr = (x, y, z) => { _v.set(x, y, z).project(camera); const r = renderer.domElement.getBoundingClientRect(); return [r.left + (_v.x + 1) / 2 * r.width, r.top + (1 - _v.y) / 2 * r.height]; };
  let rowers = null, treads = [], bikes = []; // máy chèo / máy chạy / xe đạp (world.js userData.rower / tread / bikeParts), tìm 1 lần
  // Máy chạy: vạch băng trôi về sau theo tốc (người tập mình: tốc băng Dino drive.speed; người khác: act run:sprint của bản cũ). 0 tin mạng thêm.
  // Xe đạp: tay quay + bánh đà xoay đúng theo bàn chân người đạp (góc đế giày quanh trục tay quay), mọi dạng xe đạp, ai cũng thấy.
  const _f = new THREE.Vector3();
  function movingCardio(ms, dt) {
    for (const g of treads) {
      const T = g.userData.tread, who = ms.find((x) => x.sitting?.pose === 'run' && Math.hypot(x.sitting.x - g.position.x, x.sitting.z - g.position.z) < 0.6);
      const sp = !who ? 0 : who === me() ? (run?.q.type === 'run' ? 1.6 * (run.eng.drive?.speed || 1) : 1.6) : who.remoteAct === 'run:sprint' ? 3.2 : 1.6;
      T.off = ((T.off || 0) + sp * dt) % T.gap; T.stripes.forEach((st, i) => { st.position.z = T.z0 + ((i * T.gap + T.off) % T.len); });
    }
    for (const g of bikes) {
      const B = g.userData.bikeParts, who = ms.find((x) => x.sitting?.pose === 'cycle' && Math.hypot(x.sitting.x - g.position.x, x.sitting.z - g.position.z) < 0.6); if (!who) continue;
      who.ch.root.updateMatrixWorld(true); g.updateMatrixWorld(true); who.ch.legL.knee.localToWorld(_f.set(0, -0.5, 0.05)); g.worldToLocal(_f);
      const ang = Math.atan2(_f.y - B.crank.position.y, _f.z - B.crank.position.z), d = Math.atan2(Math.sin(ang - (B.ang ?? ang)), Math.cos(ang - (B.ang ?? ang))); B.ang = ang;
      B.crank.rotation.x = Math.PI - ang; B.wheel.rotation.x += d * 2.5; // bánh đà quay theo tay quay
    }
  }
  // Phần động của máy ("tạ cứng đơ"): máy chân (legs.js) + tay chèo / bánh đà máy chèo theo tay người đang chèo; suy từ tư thế nên ai cũng thấy.
  const _h1 = new THREE.Vector3(), _h2 = new THREE.Vector3();
  function movingParts(dt) {
    const ms = ctx.members?.() || []; updateLegMachines(ms);
    if (!rowers) { rowers = []; treads = []; bikes = []; scene.traverse((o) => { if (o.userData?.rower) rowers.push(o); if (o.userData?.tread) treads.push(o); if (o.userData?.bikeParts) bikes.push(o); }); }
    movingCardio(ms, dt);
    for (const g of rowers) {
      const R = g.userData.rower, who = ms.find((x) => x.sitting?.pose === 'row' && Math.hypot(x.sitting.x - g.position.x, x.sitting.z - (g.position.z + 0.2)) < 0.4);
      if (!who) { R.handle.position.set(0, 0.7, -0.35); continue; }
      who.ch.root.updateMatrixWorld(true); who.ch.armL.el.localToWorld(_h1.set(0, -0.3, 0)); who.ch.armR.el.localToWorld(_h2.set(0, -0.3, 0));
      g.worldToLocal(_h1.add(_h2).multiplyScalar(0.5)); const pz = R.handle.position.z; R.handle.position.set(0, _h1.y, _h1.z);
      R.fan.rotation.y += Math.max(0, pz - _h1.z) * 25 + dt * 2; // kéo về thì bánh đà quay nhanh
    }
  }
  function frame(dt, t) {
    movingParts(dt);
    coach.frame(t, dt);
    const m = me(); if (!m) return;
    const p = m.ch.root.position, inG = inGym(p); boss?.frame(dt, t, inG); const inPool = p.x > P.x0 - 2.5 && p.x < P.x1 + 2.5 && p.z > P.z0 - 2.5 && p.z < P.z1 + 2.5;
    if (inG !== inside) {
      inside = inG; hud.card.hidden = !inG; if (!inG) hud.hideChoice();
      if (inG) { const np = S.todayPlan(); if (JSON.stringify(np) !== dayKey) { plan = np; dayKey = JSON.stringify(np); } drawCard(true); greetAt = t + 1.2; } // chào khi robot bay ra tới (1 lần mỗi lần vào gym)
    }
    if (greetAt && t > greetAt) { greetAt = 0; const rs = rowsOf(); coach.say(plan.legDay ? pick(L.legGreet) : pick(L.greet, { plan: rs.slice(0, 2).map((q) => `${TYPE[q.type].icon} ${q.type === 'box' ? 'boxing' : q.name.toLowerCase()}`).join(' + ') }), { force: true, sec: 5 }); }
    if (plan.legDay && t - blinkAt > 0.8) { blinkAt = t; blink ^= 1; }
    if (inG && (frameN++ & 15) === 0) drawCard(false); // đếm ngược nghỉ / bảng nhấp nháy: vẽ lại khi chữ đổi
    // Ngồi vào máy của trạm hôm nay (không phải bục / cầu) thì hỏi "Làm nhiệm vụ".
    const sk = sitKey(m);
    if (sk !== lastSitKey) {
      lastSitKey = sk;
      if (pending && m.sitting?.pose === pending.seat.pose) { const q = pending.q; pending = null; start(q); }
      else if (!run) {
        const bs = boss?.isSeat(m.sitting), sp = !bs && m.sitting && m.sitting.pose !== 'dive' && m.sitting.pose !== 'board' ? m.sitting.pose : null, q = sp && planQuestFor(sp), fq = sp && !q && freeQ(sp);
        if (bs) boss.sit(); else if (fq) { offerChoice(fq, () => start(fq), null); coach.front(m.sitting); }
        else if (q && !S.progress().done[q.type]) { offerChoice(q, () => start(q), null); coach.front(m.sitting); coach.say(L.tip[q.type]?.[q.v] || L.tip[q.type]?.[0] || '', { force: true, sec: 6 }); } // tư vấn: 1 mẹo đúng dạng hôm nay
        else { if (q) coach.say(pick(L.done)); if (choiceFor) { hud.hideChoice(); choiceFor = null; choiceGo = null; } }
      }
    }
    // HUD bám nhân vật: gót / hông / đỉnh đầu chiếu ra màn mỗi khung (sau khi camera đã cập nhật).
    if (run?.routed && !run.ctl.wait) {
      camera.updateMatrixWorld(); // main.js vừa dời camera trong khung này (ma trận nghịch đảo chỉ cập nhật lúc render)
      const top = m.ch.headTop || 1.8, an = run.ctl.anchor?.(m), fy = an ? an.feet : 0, hy = an ? an.head : p.y + top;
      const feet = toScr(p.x, fy, p.z), head = toScr(p.x, hy + 0.25, p.z), hip = toScr(p.x, (fy + hy) / 2, p.z);
      scr.feet = feet; scr.head = head; run.st.place({ feet, hip, head, h: feet[1] - head[1] }, dt);
      const sh = run.shake, cv = run.camV; // rung / zoom giật: main.js cộng sx / sy (px) và zk (phần) vào camera sau khi làm mượt; ctl.fixedCam (boxing v5): không rung / zoom, một góc cố định suốt lượt
      if (cv) { const on = !run.ctl.fixedCam && sh && performance.now() < sh.until, k = on ? (sh.until - performance.now()) / sh.ms : 0; cv.sx = on ? (Math.random() * 2 - 1) * sh.px * k : 0; cv.sy = on ? (Math.random() * 2 - 1) * sh.px * k : 0; cv.zk = on ? sh.zk * k : 0; }
      run.ctl.frame?.(dt);
    }
    // Nhãn máy + vòng sàn + "Space để tập" (vẽ lại ~5 lần / giây, chỉ khi ở gym / hồ).
    if (!run && (inG || inPool) && t - marksAt > 0.2) { marksAt = t; cand = pickCand(m); paintMarks(m, inG || inPool); }
    else if (!run && !inG && !inPool && cand !== false) { cand = false; marks.hide(); }
    if (hud.judging) { const h = toScr(p.x, p.y + (m.ch.headTop || 2) + 0.35, p.z); hud.place(h[0], h[1]); } // chữ nhỏ trên đầu (huỷ / chờ xuống nước)
  }
  function paintMarks(m, near) {
    if (!near) return marks.hide();
    const p = m.ch.root.position, pr = S.progress(), rows = rowsOf(), list = [], ringsAt = [];
    rows.forEach((q, i) => {
      const done = !!pr.done[q.type], ss = seatsOf(q); if (!ss.length) return;
      for (const s of ss) ringsAt.push({ x: s.x, z: s.z, done });
      const s = cand && q.seat.includes(cand.pose) ? cand : ss.reduce((a, b) => (Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a));
      const name = q.type === 'box' ? 'Boxing' : q.type === 'swim' ? (q.eng === 'd' ? 'Nhảy cầu' : 'Bơi') : MACHINE[s.pose];
      list.push({ x: s.x, z: s.z, y: s.pose === 'dive' || s.pose === 'board' ? 1.9 : 2.6, text: done ? `✓ ${NUM[i]} ${name}` : `${NUM[i]} ${TYPE[q.type].icon} ${name}`, done, space: (cand === s || tutStep === 2) && !done }); // bước 2 hướng dẫn: tô vàng nhãn máy hôm nay
    });
    if (cand && !rows.some((q) => q.seat.includes(cand.pose))) list.push({ x: cand.x, z: cand.z, y: 2.4, text: `${MACHINE[cand.pose] || 'Máy tập'} · Tập tự do`, free: true, space: true }); // máy ngoài giáo án: tên + "Tập tự do" khi đứng sát
    const key = JSON.stringify([list, ringsAt.length]); if (key === marksKey) return; marksKey = key;
    marks.update(list, ringsAt, p);
  }
  let frameN = 0;
  // Hoạt ảnh nhân vật MÌNH theo phím khi đang quest (máy khác thấy hoạt ảnh thường, 0 tin mạng). Gọi trước animateCharacter.
  // drive (bộ máy): phase 0..1 (rep / chèo), punch −1..1, move { k: jab | cross | hook | upper | dodge | block | stagger, at } (boxing v2), speed, lean, stand, side, strain.
  function anim(m, dt) {
    coach.fx.tick(m, dt, run); // hạt + clip hoạt ảnh (anim.js, dev 2)
    m.gymP = null; m.gymDrive = null; m.ch.gymU = m.ch.gymL = m.ch.gymR = null; if (!run || run.ctl.wait) return;
    run.ctl.anim?.(m, dt); // bơi: vị trí + hướng trên làn
    const d = run.eng.drive; if (!d) return;
    m.gymDrive = d; // cho hoạt ảnh mới (dev 2) đọc: m.gymDrive.move / lean / stand / side / strain
    const ph = m.ch.phase || 0;
    if (d.phase != null) {
      m.gymP = d.phase; m.animT = Math.asin(Math.max(-1, Math.min(1, 2 * d.phase - 1))) / (d.w || 1.6) - ph;
      // Tư thế máy chân của khối A (world.js 'legpress' đọc c.gymU, 'legext' đọc c.gymL / c.gymR): nối thanh rep vào đúng chân.
      const sp = m.sitting?.pose;
      if (sp === 'legpress') m.ch.gymU = Math.min(1, d.phase / 0.86);
      else if (sp === 'legext') { const sd = run.eng.cue?.()?.side, u = Math.min(1, d.phase / 0.86); m.ch.gymL = sd === 'right' ? 0 : u; m.ch.gymR = sd === 'left' ? 0 : u; }
    }
    else if (d.punch != null) m.animT = Math.asin(Math.max(-1, Math.min(1, d.punch))) / 3 - ph; // 3 = nhịp đấm nền world.js case 'box' (01/11 hạ từ 5)
    else if (d.speed != null) m.animT += dt * (d.speed - 1);
  }
  // Tư thế mới của chunk (máy khác đã nạp chunk cũng thấy): squat (đứng gánh tạ) và cable (ngồi kéo xô). Gọi sau animateCharacter.
  // Sau pose gốc: hoạt ảnh v2 / v3 của nhân vật mình (anim.js, dev 2); máy khác: đòn mạnh boxing theo act (boxAnim.js).
  function pose(m, key) { poseBase(m, key); if (m === me()) { coach.fx.apply(m, key, run); if (run && !run.ctl.wait) run.ctl.after?.(m, key); } else if (key === 'box') { if (!boss?.remotePose(m)) boxRemote(m, performance.now() / 1000); } else if (key === 'run') runRemote(m, performance.now() / 1000); else if (key === 'cycle') bikeRemote(m, performance.now() / 1000); else if (key === 'legext') legRemote(m, performance.now() / 1000); if (m !== me() && key !== 'box' && key !== 'swim') miniRemote(m, performance.now() / 1000); }
  // Minigame trạm của người khác (26.0): act <trạm>:ko / :drop = lắc đầu 0,6 s (vấp, rớt tạ, chạm bờ, rơi cầu); act khen khác = giơ hai tay 1,2 s. Act lạ bỏ.
  function miniRemote(m, now) { const a = m.remoteAct; if (!a || !/^(run:ko|lift|squat|row|legs)/.test(a)) { m.miniSeen = null; return; } if (a !== m.miniSeen) { m.miniSeen = a; m.miniAt = now; } const t = now - m.miniAt; if (/:(ko|drop)$/.test(a)) { if (t < 0.6) m.ch.head.rotation.z += Math.sin(t * 30) * 0.3; } else if (t < 1.2) { m.ch.armL.sh.rotation.set(-2.9, 0, 0.3); m.ch.armR.sh.rotation.set(-2.9, 0, -0.3); } }
  // Đá đùi người khác (19.8): act leg:strike / leg:win = giơ hai tay 1,5 s, leg:miss = cúi đầu 1,5 s; act khác bỏ.
  function legRemote(m, now) { const a = m.remoteAct; if (a !== 'leg:strike' && a !== 'leg:win' && a !== 'leg:miss') { m.legSeen = null; return; } if (a !== m.legSeen) { m.legSeen = a; m.legAt = now; } if (now - m.legAt > 1.5) return; if (a === 'leg:miss') m.ch.head.rotation.x += 0.5; else { m.ch.armL.sh.rotation.set(-2.9, 0, 0.3); m.ch.armR.sh.rotation.set(-2.9, 0, -0.3); } }
  // Xe đạp người khác (24.5): act bike:fly = đứng đạp dồn 1,2 s; bike:ko = lắc đầu 0,6 s (vấp). Act khác bỏ qua.
  function bikeRemote(m, now) { const a = m.remoteAct; if (a !== 'bike:fly' && a !== 'bike:ko') { m.bikeSeen = null; return; } if (a !== m.bikeSeen) { m.bikeSeen = a; m.bikeAt = now; } const t = now - m.bikeAt; if (a === 'bike:fly' && t < 1.2) { m.ch.pelvis.position.y += 0.08; m.ch.spine.rotation.x += 0.25; } if (a === 'bike:ko' && t < 0.6) m.ch.head.rotation.z += Math.sin(t * 30) * 0.3; }
  // Máy NGƯỜI KHÁC (21.1): act run:hop = nhấc hông 12 cm 0,35 s; run:sprint = chồm tới (act qua danh sách trắng ACT_OK ở main.js; giá trị khác bỏ).
  function runRemote(m, now) { const a = m.remoteAct; if (a !== 'run:hop' && a !== 'run:sprint') { m.runSeen = null; return; } if (a !== m.runSeen) { m.runSeen = a; m.runAt = now; } const t = now - m.runAt; if (a === 'run:hop' && t < 0.35) m.ch.pelvis.position.y += Math.sin((t / 0.35) * Math.PI) * 0.12; if (a === 'run:sprint') m.ch.spine.rotation.x += 0.2; } // after: boxing v4 trượt giữa các ô sàn (st/box.js)
  function poseBase(m, key) {
    if (key === 'swim') { if (run && m === me()) run.ctl.pose?.(m); return; }
    if (key === 'squat' || key === 'cable') {
      const c = m.ch, p = m.gymP ?? (Math.sin((m.animT + (c.phase || 0)) * 1.6) + 1) / 2;
      if (key === 'squat') {
        const k = 1 - p; c.pelvis.position.y = c.H - 0.36 * k; c.spine.rotation.set(0.45 * k, 0, 0); c.head.rotation.set(-0.3 * k, 0, 0);
        for (const [l, s] of [[c.legL, 1], [c.legR, -1]]) { l.hip.rotation.set(-1.25 * k, 0, 0.12 * s); l.knee.rotation.set(2.1 * k, 0, 0); }
        for (const [a, s] of [[c.armL, 1], [c.armR, -1]]) { a.sh.rotation.set(-0.3, 0, 2.5 * s); a.el.rotation.x = -1.9; }
      } else {
        for (const [a, s] of [[c.armL, 1], [c.armR, -1]]) { a.sh.rotation.set(-2.9 + 1.5 * p, 0, 0.25 * s); a.el.rotation.x = -0.15 - 1.7 * p; }
        c.spine.rotation.set(-0.12 * p, 0, 0); c.head.rotation.set(-0.35 + 0.2 * p, 0, 0);
      }
    }
    if (run && m === me()) run.ctl.pose?.(m);
  }
  // Máy NGƯỜI KHÁC bơi quest (tin pos có `act`): đổi pose theo kiểu bơi, diễn một lần sự kiện. Tư thế bơi (swim.js) nạp lười lần đầu thấy `act`.
  let swimP = null, swimPL = null;
  function remotePose(m) {
    if (swimP) return swimP.playAct(m, performance.now() / 1000, (t) => ctx.bubbleAt?.(m, t), 1.3); // 1,3 s = TURN_DUR (engines/seq.js)
    swimPL ||= import('./swim.js').then((x) => { swimP = x; }, () => { swimPL = null; });
  }
  drawCard(true); hud.card.hidden = true;
  // Boss chung tuần góc dưới Yoga: chunk lười boss.js (cảnh + chỗ đứng + gym:bossGet / bossHit), lõi chỉ nối 5 chỗ.
  let boss = null; import('./boss.js').then((b) => { boss = b.mountBoss({ scene, nav, seats, seatHits, actionHits, rooms, ctx, hud, run: () => run, start, offer: offerChoice, toScr }); }, (e) => console.warn('[gym] boss', e));
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) window.__gymDbg = { me, S, seats, coach, hud, start, finish, get run() { return run; }, plan: () => plan, rowsOf, goStation, beforeSit, ctx, loadSt, pickCand, extras }; // chỉ máy dev: QA gọi thẳng
  return { frame, anim, pose, remotePose, beforeSit, legSeats, get active() { return !!run; }, dispose() { coach.dispose(); extras.dispose(); boss?.dispose(); removeEventListener('gym-tutorial', onTut); removeEventListener('popstate', onPop); removeEventListener('keydown', kd, true); removeEventListener('keyup', ku, true); removeEventListener('blur', blur); } };
}
export { QUESTS, normType };
