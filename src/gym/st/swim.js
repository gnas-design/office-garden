// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Trạm 🏊 Bơi kiểu Audition (thiết kế gym): chunk riêng nạp khi tới bục xuất phát. Bộ máy S (engines/seq.js) + nhạc theo BPM
// (swimMusic.js) + dãy phím kiểu Audition gắn vào khung HUD chung (rhythmHud.js) + bóng ma + lớp đêm / FINISH + vị trí trên làn.
// index.js (lõi) gọi: session(A) → { wait, opts, bind, cancel, loop, draw, anim, pose, anchor, cam, result, end }.
// Người ngoài thấy qua tin pos có `act` (~1 tin / giây như bơi thường, sự kiện thì gửi ngay thay tin định kỳ kế): 0 tin mới.
import { sfx, kit } from '../../sfx.js';
import { make as seqMake, TURN_DUR, PERF, GOOD, STYLE } from '../engines/seq.js';
import { trackOf, startSwimMusic, stopSwimMusic, swimClock } from '../swimMusic.js';
import { STYLE_POSE, MISS_POSE, MISS_SINK, FIN_POSE, TURNS, saveRecord, loadGhost, saveGhost, ghostX, ghostMesh, overlay } from '../swim.js';
import { mountPill } from '../seqPill.js'; // thanh phím + đèn quét (dùng chung với Boss chung nhảy Audition)

export const slug = 'boi';
sfx.add({ gymFinish: () => { [1047, 1319, 1568].forEach((f, i) => kit.note(f, { at: i * 0.08, dur: 0.25, type: 'triangle', vol: 0.35 })); kit.hiss({ dur: 0.7, vol: 0.25, type: 'lowpass', f: 900, to: 300 }); } }); // Finish: ting 3 nốt + nước ào
export const make = seqMake;
export function session(A) {
  const { q, P, THREE, scene } = A, sw = { track: null, ghost: null, wallAt: -1e9 };
  let e = null, from = null, sry = null, sentAt = 0, lastAnim = null, lastCombo = 0, lbl = 0, ov = null, gm = null, x0 = 0, dir0 = 1, lane = null;
  let pill = null;
  const c = {
    wait: true, // chờ xuống nước (bục xuất phát → nhảy → bơi)
    opts(o) {
      o.music = (bpm) => { sw.track = trackOf(bpm, q.night); if (!c.wait) startSwimMusic(sw.track); };
      o.clock = () => swimClock(sw.track);
      o.coach = (k) => { const now = performance.now(); if (k === 'wall' && now - sw.wallAt < 15_000) return; if (k === 'wall') sw.wallAt = now; A.coachWarn(k, 2); };
      const m = A.me(); o.lane = { x0: P.x0 + 0.9, x1: P.x1 - 0.9, x: m.ch.root.position.x };
      if (q.ghost) o.ghost = sw.ghost = loadGhost(m.def?.name || 'me', q.name, A.day());
      o.say = () => {}; o.judge = (k) => A.stage()?.judge(k); // chữ chấm lớn trên đầu (khung HUD chung)
    },
    bind(eng) { e = eng; },
    cancel: (m) => !c.wait && !m.swimming, // ra khỏi hồ giữa chừng: huỷ, không mất lượt
    // Mỗi vòng rAF: vào nước thì bắt đầu; đang bơi thì gửi vị trí ~1 tin / giây kèm `act`.
    loop(m) {
      if (c.wait) { if (m.swimming && !m.dive) { c.wait = false; from = { z: m.ch.root.position.z }; begin(m); return true; } return false; }
      move(m); return false;
    },
    cam: () => () => { const m = A.me(); return { x: m.ch.root.position.x, z: from?.z ?? m.ch.root.position.z, w: 7, up: 0 }; }, // ngang làn, trượt theo nhân vật
    anchor: (m) => ({ feet: m.ch.root.position.y + 0.7, head: m.ch.root.position.y + 1.6 }),
    draw(st) {
      const v = view(); st.score(v.score); st.combo(v.combo);
      st.title(`🏊 Bơi · ${q.name}`);
      st.info(`♪ ${v.track} · ${v.bpm} BPM · nhịp ${v.done} / ${v.n}<br>${v.legs.map((x, i) => `<span style="opacity:${i === v.cur ? 1 : 0.4};font-size:18px">${x}</span>`).join(' ')}`);
      pill.draw(st, v); // thanh phím + đèn quét (seqPill.js)
    },
    // Vị trí + hướng (xoay mượt). Gọi trước animateCharacter.
    anim(m, dt) {
      if (c.wait || !from || !m.swimming) return;
      const p = m.ch.root.position; p.x = e.x; p.z = from.z;
      const want = e.dir > 0 ? Math.PI / 2 : -Math.PI / 2; // nhân vật bơi theo +z cục bộ
      if (sry == null) sry = want;
      let d = want - sry; d = Math.atan2(Math.sin(d), Math.cos(d)); sry += d * Math.min(1, dt * 6); m.ch.root.rotation.y = sry;
    },
    // Tư thế bơi (sau animateCharacter 'swim'): kiểu bơi, quay đầu, MISS (hoà mượt), Finish.
    pose(m) {
      if (c.wait) return;
      const ch = m.ch, t = performance.now() / 1000, an = e.anim, root = ch.root;
      STYLE_POSE[e.style()]?.(ch, (m.animT + (ch.phase || 0)) * 6, root);
      if (!an) return;
      const a = e.t - an.at;
      if (an.kind === 'turn') {
        if (a > TURN_DUR) { const u = Math.min(1, (a - TURN_DUR) / 0.25, Math.max(0, (an.dur - a) / 0.35)); MISS_POSE.cough(ch, u, t); root.position.y -= 0.45 * u; return; } // quay hỏng: sặc nước
        const T = TURNS[an.glide && a > TURN_DUR * 0.55 ? 'dolphin' : an.sub], u = Math.min(1, a / TURN_DUR); T.pose(ch, u, t); root.position.y -= T.depth(u); return;
      }
      if (an.kind === 'finish') { FIN_POSE[an.sub]?.(ch, Math.min(1, a / an.dur), t, root); return; }
      const u = Math.min(1, a / 0.25, Math.max(0, (an.dur - a) / 0.35)); if (u <= 0) return; // MISS: vào 0,25 s, ra 0,35 s
      MISS_POSE[an.sub]?.(ch, u, t); root.position.y -= MISS_SINK[an.sub] * u + Math.sin(t * 2.2) * 0.03 * u;
    },
    // Đạt: điểm khoe + kỷ lục từng dạng, vết bóng ma (máy mình), thẻ hết bài S/A/B/C.
    result(res) {
      if (!res?.ok) return null;
      const nm = A.me()?.def?.name || 'me', rec = saveRecord(nm, q.name, e.score);
      saveGhost(nm, q.name, A.day(), e.time, e.trace);
      return { why: rec.isNew ? ' · 🏅 kỷ lục mới!' : ` · kỷ lục ${rec.best}`, confetti: e.fin === 'perfect', card: { ratio: e.ratio, stars: res.stars, line: `Perfect ${e.perfect} · Good ${e.good} · Miss ${e.misses}`, best: rec.best, isNew: rec.isNew } };
    },
    end() {
      stopSwimMusic(sw.track); ov?.remove(); if (gm) { scene.remove(gm); gm.geometry.dispose(); gm.material.dispose(); }
      const m = A.me(); if (m?.act) { m.act = null; A.sendPos(); } // tin pos không còn act: máy khác về pose bơi thường
    },
  };
  function begin(m) {
    lane = { x0: P.x0 + 0.9, x1: P.x1 - 0.9 }; const x = Math.min(lane.x1, Math.max(lane.x0, m.ch.root.position.x));
    e.x = x; e.dir = x - lane.x0 < lane.x1 - x ? 1 : -1; x0 = x; dir0 = e.dir;
    startSwimMusic(sw.track); ov = overlay();
    pill = mountPill(A.stage()); // dựng sẵn 9 ô + 3 đèn quét
    if (sw.ghost) { gm = ghostMesh(THREE); const gz = from.z + (from.z + 1.6 < P.z1 - 0.4 ? 1.6 : -1.6); gm.position.set(x, -0.15, gz); scene.add(gm); }
  }
  function move(m) {
    const now = performance.now(); let ev = null;
    if (e.anim && e.anim !== lastAnim) { const a = e.anim; ev = a.kind === 'turn' ? `turn:${a.sub === 'dolphin' || a.glide ? 'glide' : a.sub}` : a.kind === 'finish' ? (a.sub === 'perfect' ? 'fin:p' : 'fin') : a.sub; }
    lastAnim = e.anim;
    if (e.combo >= 10 && Math.floor(e.combo / 10) > Math.floor(lastCombo / 10)) ev = ev || 'combo';
    lastCombo = e.combo;
    m.act = ev || e.style();
    if (ev || now - sentAt > 1000) { sentAt = now; A.sendPos(); }
    ov?.set({ night: q.night, finish: e.cell?.kind === 'finish' || (e.peek === 'finish' && !e.cell) });
    if (gm) gm.position.x = ghostX(sw.ghost.trace, e.elapsed(), lane, x0, dir0).x;
    if (++lbl % 20 === 0) A.labelsNear(true);
  }
  function view() {
    const cl = e.cell, lg = e.legs;
    return { cell: cl, t: e.t, beat: 60 / e.bpm(), perf: PERF, good: GOOD, rev: STYLE[e.style()]?.rev && cl?.kind === 'swim', fade: cl?.kind === 'swim' && q.fade, combo: e.combo, score: e.liveScore(),
      track: sw.track?.name || '', bpm: e.bpm(), done: e.done, n: q.n, legs: lg.length > 1 ? lg.map((l) => STYLE[l.style].icon) : [STYLE[e.style()].icon], cur: lg.length > 1 ? e.leg % lg.length : 0 };
  }
  return c;
}
