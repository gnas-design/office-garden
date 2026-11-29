// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Phần hiển thị quest bơi kiểu Audition (thiết kế gym, khối B): tư thế kiểu bơi / quay đầu / MISS / Finish (đè lên tư thế 'swim'
// của world.js, chỉ nhân vật mình), bóng ma tiếp sức, kỷ lục điểm, lớp tối bơi đêm + viền FINISH. Luật chơi ở engines/seq.js.
// Pose mới nằm ở đây (không sửa world.js của khối A): back, fly, frog, glide, cough, finish, wallTouch; lộn nhào / chạm tay / cá heo / lặn sâu.
// Không import three ở đây (script kiểm Node nạp được file này); ghostMesh nhận THREE từ index.js.

const lerp = (a, b, u) => a + (b - a) * u, S = Math.sin, PI = Math.PI, ease = (x) => x * x * (3 - 2 * x), cl = (x) => Math.min(1, Math.max(0, x));
const R = (o, x, y, z, u = 1) => o.rotation.set(lerp(o.rotation.x, x, u), lerp(o.rotation.y, y, u), lerp(o.rotation.z, z, u));
const arms = (c, f) => { f(c.armL, 1); f(c.armR, -1); }, legs = (c, f) => { f(c.legL, 1); f(c.legR, -1); };
const LIE = PI / 2 - 0.12;
const upright = (c, u, t) => { // thân thẳng trong nước, chân đạp chậm (nền cho đứng nước / sặc / về đích)
  R(c.pelvis, 0.12, 0, 0, u); R(c.spine, 0, 0, 0, u);
  legs(c, (l, s) => { R(l.hip, -0.5 + s * S(t * 4) * 0.35, 0, 0.1 * s, u); R(l.knee, 0.8 + s * S(t * 4) * 0.3, 0, 0, u); });
};
// Kiểu bơi (w = pha nhịp tay theo animT, nhanh lên khi nhịp đúng).
export const STYLE_POSE = {
  back: (c, w) => { // ngửa: nằm ngửa (xoay quanh sống lưng), sải tay ra sau đầu luân phiên, đạp chân nhỏ
    c.pelvis.rotation.set(LIE, PI, 0); c.head.rotation.set(0.25, 0, 0); c.spine.rotation.set(-0.05, 0, 0);
    arms(c, (a, s) => { a.sh.rotation.set(-1.6 + s * S(w) * 1.6, 0, 0.3 * s); a.el.rotation.x = -0.1; });
    legs(c, (l, s) => { l.hip.rotation.set(s * S(w * 2) * 0.2, 0, 0.05 * s); l.knee.rotation.set(0.15, 0, 0); });
  },
  fly: (c, w, root) => { // bướm: hai tay vung cùng lúc qua đầu, thân uốn sóng, ngực nhô lên
    const k = S(w); c.pelvis.rotation.set(LIE + k * 0.22, 0, 0); c.spine.rotation.set(-k * 0.35, 0, 0); c.head.rotation.set(-1.1 + k * 0.3, 0, 0);
    arms(c, (a, s) => { a.sh.rotation.set(-1.6 + k * 1.7, 0, (0.5 - 0.3 * k) * s); a.el.rotation.x = -0.15; });
    legs(c, (l, s) => { l.hip.rotation.set(S(w + 1.2) * 0.45, 0, 0.03 * s); l.knee.rotation.set(0.3 + Math.max(0, S(w + 1.2)) * 0.5, 0, 0); });
    root.position.y += Math.max(0, k) * 0.14;
  },
  frog: (c, w) => { // ếch: tay quạt ngang, gối co rồi đạp, chân dang
    const k = (S(w * 0.7) + 1) / 2; c.pelvis.rotation.set(LIE - 0.1, 0, 0); c.head.rotation.set(-1.15 + k * 0.3, 0, 0); c.spine.rotation.set(-0.1 * k, 0, 0);
    arms(c, (a, s) => { a.sh.rotation.set(-2.7 + 1.1 * k, 0, (0.2 + 1.1 * k) * s); a.el.rotation.x = -0.2 - 0.9 * k; });
    legs(c, (l, s) => { l.hip.rotation.set(-1.3 * k, 0, (0.15 + 0.45 * k) * s); l.knee.rotation.set(0.1 + 2.0 * k, 0, 0); });
  },
};
const glide = (c, t) => { // lướt dưới nước: thẳng người, hai tay duỗi qua đầu, đạp cá heo nhỏ
  c.pelvis.rotation.set(LIE + 0.1, 0, 0); c.spine.rotation.set(0, 0, 0); c.head.rotation.set(-0.2, 0, 0);
  arms(c, (a, s) => { a.sh.rotation.set(-3.05, 0, 0.08 * s); a.el.rotation.x = -0.05; });
  legs(c, (l, s) => { l.hip.rotation.set(S(t * 9) * 0.22, 0, 0.02 * s); l.knee.rotation.set(0.15 + Math.max(0, S(t * 9)) * 0.3, 0, 0); });
};
export const MISS_SINK = { kick: 0.55, cramp: 0.75, tread: 0.5 }; // m chìm thêm (đứng trong nước: chỉ còn vai / đầu trên mặt nước)
export const MISS_POSE = {
  kick: (c, u, t) => { // hụt chân: nửa đứng, chân đạp loạn, tay quạt tung toé
    R(c.pelvis, 0.55, 0, S(t * 9) * 0.1, u); R(c.spine, 0.1, 0, 0, u); R(c.head, -0.2, 0, 0, u);
    legs(c, (l, s) => { R(l.hip, s * S(t * 14) * 0.8 - 0.3, 0, 0.1 * s, u); R(l.knee, 0.6 + Math.max(0, s * S(t * 14)) * 0.8, 0, 0, u); });
    arms(c, (a, s) => R(a.sh, -2.0 + s * S(t * 11) * 0.7, 0, 0.5 * s, u));
  },
  cramp: (c, u, t) => { // chuột rút: co một chân lên ngực, hai tay ôm cẳng chân, cúi đầu, run
    R(c.pelvis, 0.3, 0, S(t * 30) * 0.03, u); R(c.spine, 0.65, 0, 0, u); R(c.head, 0.45, S(t * 3) * 0.2, 0, u);
    R(c.legL.hip, -1.7, 0, 0.15, u); R(c.legL.knee, 2.2, 0, 0, u); R(c.legR.hip, 0.15, 0, -0.08, u); R(c.legR.knee, 0.2, 0, 0, u);
    arms(c, (a, s) => { R(a.sh, -1.25, 0, 0.15 * s, u); a.el.rotation.x = lerp(a.el.rotation.x, -1.3, u); });
  },
  tread: (c, u, t) => { // đứng nước: một tay vẫy, tay kia quạt giữ thăng bằng
    upright(c, u, t); R(c.head, -0.1, S(t * 1.5) * 0.3, 0, u);
    R(c.armR.sh, -2.9, 0, -0.35 + S(t * 9) * 0.4, u); R(c.armL.sh, -0.5, 0, 0.7 + S(t * 3) * 0.25, u);
    c.armR.el.rotation.x = lerp(c.armR.el.rotation.x, -0.3, u); c.armL.el.rotation.x = lerp(c.armL.el.rotation.x, -0.6, u);
  },
  cough: (c, u, t) => { // sặc nước: ngoi đầu, lắc đầu, tay che miệng
    upright(c, u, t); R(c.head, -0.25, S(t * 14) * 0.45, 0, u);
    R(c.armR.sh, -2.3, 0, -0.2, u); c.armR.el.rotation.x = lerp(c.armR.el.rotation.x, -2.1, u); R(c.armL.sh, -0.5, 0, 0.8, u);
  },
};
export const FIN_POSE = {
  perfect: (c, u, t, root) => { // finish: vút lên tới hông, đập tay vào vách, vung nắm đấm
    upright(c, 1, t); root.position.y += 0.65 * ease(cl(u / 0.3)) - 0.25 * ease(cl((u - 0.7) / 0.3));
    c.head.rotation.set(-0.3, 0, 0); R(c.armL.sh, -1.6, 0, 0.1); c.armL.el.rotation.x = -0.1;
    R(c.armR.sh, -2.9 + S(t * 12) * 0.25 * cl((u - 0.3) * 4), 0, -0.25); c.armR.el.rotation.x = -1.6;
  },
  good: (c, u, t, root) => { // chạm vách vẫy tay
    upright(c, 1, t); root.position.y -= 0.35; R(c.armL.sh, -1.6, 0, 0.1); c.armL.el.rotation.x = -0.1;
    R(c.armR.sh, -2.9, 0, -0.35 + S(t * 9) * 0.4); c.armR.el.rotation.x = -0.3; c.head.rotation.set(-0.1, 0, 0);
  },
};
// Quay đầu ở vách (móc mở rộng: thêm kiểu = thêm khoá vào TURN_SEQ của seq.js + TURNS ở đây: pose(c, u, t), depth(u) m chìm thêm).
const tuck = (c, u) => {
  const k = u < 0.5 ? ease(cl(u / 0.35)) : 1 - ease(cl((u - 0.5) / 0.2)), p = u < 0.5 ? 0 : ease(cl((u - 0.5) / 0.25));
  c.pelvis.rotation.x = LIE + (u < 0.5 ? 1.2 * ease(u / 0.5) : 1.2 * (1 - p)); c.spine.rotation.set(0.7 * k, 0, 0); c.head.rotation.set(0.6 * k - 0.4 * p, 0, 0);
  legs(c, (l) => { l.hip.rotation.x = -2.0 * k; l.knee.rotation.x = 2.2 * k + 0.05; });
  arms(c, (a, s) => { a.sh.rotation.set(lerp(-1.0 * k, -3.0, p), 0, 0.2 * s * (1 - p)); a.el.rotation.x = lerp(-1.2 * k, -0.05, p); });
};
const touch = (c, u, t) => { // hai tay chạm vách, nửa đứng, quay người (hướng do index.js xoay), rồi đạp đi
  if (u > 0.55) return glide(c, t);
  upright(c, 1, t); c.pelvis.rotation.x = 0.5; arms(c, (a, s) => { a.sh.rotation.set(-1.7, 0, 0.15 * s); a.el.rotation.x = -0.4; });
};
export const TURNS = {
  flip: { pose: tuck, depth: (u) => 0.75 * S(PI * cl(u * 1.1)) },
  dolphin: { pose: (c, u, t) => (u < 0.5 ? tuck(c, u) : glide(c, t)), depth: (u) => 0.65 * S(PI * cl(u)) },
  touch: { pose: touch, depth: (u) => (u > 0.55 ? 0.35 * S(PI * cl((u - 0.55) / 0.45)) : 0.3) },
  deep: { pose: (c, u, t) => (u < 0.6 ? tuck(c, u * 0.8) : glide(c, t)), depth: (u) => 1.2 * S(PI * cl(u)) },
};

// ---- Kỷ lục điểm và bóng ma (localStorage máy mình, không ghi Convex) ----
const LS = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } return null; };
export function saveRecord(me, name, score) { const k = `gym-swim-best:${me}`, b = LS(k) || {}, old = b[name] || 0; if (score > old) { b[name] = score; LS(k, b); } return { best: Math.max(old, score), isNew: score > old }; }
// Bóng ma = lượt tốt nhất của NGÀY GẦN NHẤT TRƯỚC hôm nay ({ day: { time, trace } }), giữ 7 ngày.
export function loadGhost(me, name, day) { const g = LS(`gym-swim-ghost:${me}:${name}`) || {}, d = Object.keys(g).filter((x) => x < day).sort().pop(); return d ? g[d] : null; }
export function saveGhost(me, name, day, time, trace) {
  const k = `gym-swim-ghost:${me}:${name}`, g = LS(k) || {};
  if (!g[day] || time < g[day].time) g[day] = { time: Math.round(time * 10) / 10, trace: trace.slice(0, 240) };
  for (const d of Object.keys(g).sort().slice(0, -7)) delete g[d];
  LS(k, g);
}
// Vị trí bóng ma trên làn từ quãng đã bơi (dội ở hai vách), cùng điểm xuất phát với mình.
export function ghostX(trace, sec, lane, x0, dir0) {
  const i = Math.min(trace.length - 1, Math.floor(sec)), d = i < trace.length - 1 ? lerp(trace[i], trace[i + 1], sec - i) : trace[i], L = lane.x1 - lane.x0;
  const start = dir0 > 0 ? x0 - lane.x0 : lane.x1 - x0, p = (start + d) % (2 * L), u = p <= L ? p : 2 * L - p, fwd = Math.floor((start + d) / L) % 2 === 0;
  return { x: dir0 > 0 ? lane.x0 + u : lane.x1 - u, dir: fwd ? dir0 : -dir0 };
}
export function ghostMesh(THREE) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.1, 4, 8), new THREE.MeshBasicMaterial({ color: '#93c5fd', transparent: true, opacity: 0.4, depthWrite: false }));
  m.rotation.z = PI / 2; return m;
}
// Lớp phủ: tối xanh khi bơi đêm, viền vàng + chữ FINISH! khi vào ô Finish.
export function overlay() {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:40;transition:background .6s,box-shadow .3s;display:flex;align-items:flex-start;justify-content:center;font:900 46px Inter,system-ui,sans-serif;color:#facc15;text-shadow:0 3px 12px #000a;padding-top:14vh';
  document.body.appendChild(el);
  return {
    set({ night, finish }) {
      el.style.background = night ? 'radial-gradient(ellipse at 50% 60%, rgba(8,47,73,.25), rgba(2,6,23,.78))' : 'transparent';
      el.style.boxShadow = finish ? 'inset 0 0 0 6px #facc15, inset 0 0 40px #facc1588' : 'none'; el.textContent = finish ? 'FINISH!' : '';
    },
    remove: () => el.remove(),
  };
}

// ---- Máy NGƯỜI KHÁC: diễn lại `act` trong tin pos (gym 3.7h.4). Dữ liệu từ mạng: tra bảng bằng Object.hasOwn (không lấy thuộc tính kế thừa
// như 'constructor' / '__proto__'), giá trị lạ thì bỏ qua. m = { ch, animT, remoteAct, actSeen, actStyle, actEv }; bubble(text) tuỳ chọn.
const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
export const SWIM_STYLES = ['free', 'frog', 'back', 'fly'];
export function playAct(m, now, bubble, turnDur = 1.3) {
  const act = m.remoteAct; if (typeof act !== 'string' || !act) return;
  const c = m.ch, root = c.root;
  if (act !== m.actSeen) {
    m.actSeen = act;
    if (SWIM_STYLES.includes(act)) m.actStyle = act;
    else { m.actEv = { ev: act, at: now }; if (act === 'fin:p') bubble?.('🏆 PERFECT FINISH!'); else if (act === 'combo') bubble?.('🔥 COMBO x10+'); }
  }
  if (own(STYLE_POSE, m.actStyle)) STYLE_POSE[m.actStyle](c, ((m.animT || 0) + (c.phase || 0)) * 6, root);
  const ev = m.actEv; if (!ev) return;
  const a = now - ev.at, [k, sub] = ev.ev.split(':');
  if (k === 'turn') { if (a > turnDur) { m.actEv = null; return; } const tk = sub === 'glide' ? 'dolphin' : sub, T = own(TURNS, tk) ? TURNS[tk] : TURNS.flip, u = a / turnDur; T.pose(c, u, now); root.position.y -= T.depth(u); return; }
  if (k === 'fin') { if (a > 1.4) { m.actEv = null; return; } FIN_POSE[sub === 'p' ? 'perfect' : 'good'](c, a / 1.4, now, root); return; }
  if (own(MISS_POSE, k)) { const d = 1.9; if (a > d) { m.actEv = null; return; } const u = Math.min(1, a / 0.25, (d - a) / 0.35); MISS_POSE[k](c, u, now); root.position.y -= (own(MISS_SINK, k) ? MISS_SINK[k] : 0.45) * u; return; }
  m.actEv = null;
}
