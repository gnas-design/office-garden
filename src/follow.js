// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 👣 Đi theo người khác (thiết kế, bảng act `fol:`).
// Nhân vật mình tự đi tới sau lưng người kia ~1,5 m bằng A* sẵn có (me.autoTarget kèm path, tag 'fol'). Chỉ client:
// - KHÔNG thêm tin relay riêng: lúc bắt đầu đặt me.act = 'fol:' + h8(tên người được theo), đi kèm tin pos (path) vốn phải gửi;
//   máy người kia thấy act đó thì hiện toast "👣 <tên> đang đi theo bạn" (chặn phía máy nhận: mỗi cặp 1 lần / 2 phút).
// - Trần tin vị trí (vận hành): kiểm mỗi 0,5 s, chỉ đổi đường khi đích lệch > 1 m, tối đa 1 lần / 1 s (2 s khi relay ≥ 70 %);
//   người kia đứng yên thì 0 tin (quay mặt về họ không tự gửi pos). Tới cuối đường mà người kia còn đi thì giữ tin dừng
//   tới HOLD_MS (holdStop) để đường mới thay tin dừng, khỏi tốn hai tin (dừng + đi lại) mỗi nhịp.
// - Chống vòng: không theo người đang (gián tiếp) theo mình (dò act tối đa 30 bước); vòng hình thành cùng lúc thì người có tên xếp sau tự dừng.

export const FOL_RE = /^fol:[a-z]{8}$/;
// Băm 8 chữ a–z (FNV-1a 32 bit hai hạt giống, mỗi hạt ra 4 chữ cơ số 26): 'fol:' + h8 = 12 ký tự, vừa ACT_RE /^[a-z:]{1,12}$/ của relay.
function fnv(str, h) { for (const ch of str) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h; }
export function h8(name) {
  let s = '';
  for (const seed of [0x811c9dc5, 0x050c5d1f]) { let h = fnv(String(name), seed) % 456976; for (let i = 0; i < 4; i++) { s += String.fromCharCode(97 + (h % 26)); h = Math.floor(h / 26); } }
  return s;
}
export const folAct = (name) => `fol:${h8(name)}`;

const TICK_MS = 500, BEHIND = 1.5, REPLAN_M = 1, REPLAN_MS = 1000, REPLAN_SLOW_MS = 2000, NO_PATH_MS = 5000, HOLD_MS = 1500;
const HIDDEN_STOP_MS = 3 * 60_000, IDLE_STOP_MS = 10 * 60_000, LOCK_MS = 3000, RUN_FAR = 4, CHAIN_MAX = 30;
const GYM_SEAT = /máy|xe đạp|ghế đẩy|giá squat|bao cát|thảm yoga|banh yoga|bục nhảy/;
const short = (n) => String(n).split(' ').slice(-1)[0];

// d: { me(), byName(name), people() (relay.people khi relay nối, không thì null), budget() (0..3), navPath(a, b), hits(x, z, r),
//      inGame(), lastInput(), camFollow(), sendStop() (gửi 1 tin dừng nếu act fol đã đi và đang đứng yên), seatAt(x, z), inRing(x, z),
//      toast(html), changed() (vẽ lại bảng thông tin), V3 (THREE.Vector3) }
export function createFollow(d) {
  let st = null, timer = 0, lockUntil = 0, hiddenAt = 0;
  const chip = document.createElement('div');
  chip.className = 'fol-chip'; chip.hidden = true;
  chip.innerHTML = '<span class="fol-txt"></span><button type="button" class="fol-stop">✕ Dừng (Esc)</button>';
  chip.querySelector('.fol-stop').onclick = () => stop('esc');
  document.body.appendChild(chip);
  document.addEventListener('visibilitychange', () => { hiddenAt = document.hidden ? performance.now() : 0; });

  // Chuỗi theo bắt đầu từ `name` (qua act trong relay.people) có quay về `self` không? Trả mảng tên trong vòng (rỗng: không vòng).
  function cycleTo(name, self, people) {
    const byHash = new Map();
    for (const n of people.keys()) byHash.set(folAct(n), n);
    byHash.set(folAct(self), self);
    const seen = [name];
    let cur = name;
    for (let i = 0; i < CHAIN_MAX; i++) {
      const a = cur === self ? st?.act : people.get(cur)?.act;
      if (typeof a !== 'string' || !FOL_RE.test(a)) return [];
      const next = byHash.get(a);
      if (!next) return [];
      if (next === self) return seen;
      if (seen.includes(next)) return [];
      seen.push(next); cur = next;
    }
    return [];
  }

  // Trạng thái nút trong bảng thông tin: null = ẩn; { off: chữ } = xám; { on: true } = đang theo người này; {} = bấm được.
  function button(m) {
    const me = d.me(), people = d.people();
    if (!me || m === me || !people || d.inGame() || !people.has(m.def.name)) return null;
    if (st?.name === m.def.name) return { on: true };
    if (d.budget() >= 2) return { off: '⚡ Tiết kiệm relay · tạm không đi theo' };
    return {};
  }

  function start(m) {
    const me = d.me(), people = d.people(), now = performance.now();
    if (now < lockUntil || !me || !m || m === me || !people || d.inGame() || d.budget() >= 2) return false;
    lockUntil = now + LOCK_MS;
    const name = m.def.name;
    if (!people.has(name)) { d.toast(`${esc(short(name))} không trực tuyến`); return false; }
    if (cycleTo(name, me.def.name, people).length) { d.toast(`<b>${esc(short(name))}</b> đang đi theo bạn rồi`); d.changed(); return false; }
    if (st) stop('switch', true);
    // act đang giữ việc khác (aha, caro:*, gym…): vẫn cho đi theo, chỉ bỏ toast bên kia.
    const act = me.act ? null : folAct(name);
    if (act) me.act = act;
    if (me.autoTarget && me.autoTarget.tag !== 'fol') me.autoTarget = null; // đang đi chỗ khác: đổi sang đi theo
    st = { name, m, act, goal: null, replanAt: -Infinity, failSince: 0, arrivedAt: 0 };
    chip.querySelector('.fol-txt').textContent = `👣 Đang đi theo ${name}`;
    chip.hidden = false;
    d.camFollow();
    clearInterval(timer); timer = setInterval(tick, TICK_MS);
    tick();
    d.changed();
    return true;
  }

  // why: 'esc' | 'key' | 'walk' (tự bấm đi chỗ khác) | 'switch' | … ; quiet = không vẽ lại bảng
  function stop(why, quiet) {
    if (!st) return;
    const me = d.me(), s = st;
    st = null;
    clearInterval(timer); timer = 0;
    chip.hidden = true;
    if (me) {
      if (me.autoTarget?.tag === 'fol') me.autoTarget = null; // đang đi giữa đường: khung sau gửi tin dừng (đã bỏ act)
      if (s.act && me.act === s.act) { me.act = null; d.sendStop(); }
    }
    if (!quiet) d.changed();
    return why;
  }

  // Đích: sau lưng người kia 1,5 m theo hướng họ đang đi (đang đi phím / theo đường) hoặc hướng mặt; vướng thì xoay dần quanh họ.
  function behind(m, raw) {
    const p = m.ch.root.position;
    let a = m.ch.root.rotation.y;
    if (raw?.v && Math.hypot(raw.v[0], raw.v[1]) > 0.3) a = Math.atan2(raw.v[0], raw.v[1]);
    for (const r of [BEHIND, 1.1, 2]) for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 6]) {
      const b = a + Math.PI + k * (Math.PI / 6), x = p.x + Math.sin(b) * r, z = p.z + Math.cos(b) * r;
      if (!d.hits(x, z, 0.3)) return { x, z };
    }
    return { x: p.x, z: p.z };
  }

  // Người kia đang chơi gì (ngồi ghế game / máy gym / trong võ đài)? null = không.
  function playing(m, raw) {
    if (!raw) return null;
    const ra = m.remoteAct;
    if (raw.sit || m.sitting) {
      const s = d.seatAt(m.ch.root.position.x, m.ch.root.position.z), n = s?.name || '';
      if (/Rắn/.test(n)) return 'Rắn';
      if (/Splendor/.test(n)) return 'Splendor';
      if (GYM_SEAT.test(n)) return 'Gym';
    }
    if (ra && !FOL_RE.test(ra) && !/^aha/.test(ra)) return 'Gym'; // act trạm gym / bơi / boxing (ACT_OK)
    if (d.inRing(raw.x, raw.z)) return 'Võ đài';
    return null;
  }

  function tick() {
    const me = d.me(), people = d.people(), now = performance.now();
    if (!st) return;
    if (!me || !people) { d.toast('Đã dừng đi theo (mất kết nối realtime)'); return stop('relay'); } // relay rớt / ≥ 95 % (people() trả null)
    const m = st.m, name = st.name, raw = people.get(name);
    if (!raw) { d.toast(`${esc(short(name))} vừa rời app · thôi đi theo`); return stop('off'); }
    if ((hiddenAt && now - hiddenAt >= HIDDEN_STOP_MS) || now - d.lastInput() >= IDLE_STOP_MS) { d.toast('Đã dừng đi theo'); return stop('idle'); } // tab ẩn ≥ 3 phút / 10 phút không thao tác
    if (d.inGame()) return stop('game');
    if (me.autoTarget && me.autoTarget.tag !== 'fol') return stop('walk'); // tự bấm đi chỗ khác
    // Vòng hình thành cùng lúc (hai người bấm theo nhau): người có tên xếp sau trong vòng tự dừng.
    if (st.act) {
      const cyc = cycleTo(name, me.def.name, people);
      if (cyc.length && [me.def.name, ...cyc].sort((a, b) => a.localeCompare(b)).at(-1) === me.def.name) { d.toast(`<b>${esc(short(name))}</b> đang đi theo bạn rồi`); return stop('loop'); }
    }
    const pos = me.ch.root.position, lp = m.ch.root.position;
    if (raw.atSeat) { // về chỗ làm việc: đi tới cạnh bàn họ rồi tắt chip
      const seat = m.seat || lp, dest = behind({ ch: { root: { position: seat, rotation: { y: seat.rot ?? 0 } } } }, null);
      stop('desk');
      if (Math.hypot(dest.x - pos.x, dest.z - pos.z) > REPLAN_M) me.autoTarget = { x: dest.x, z: dest.z, rot: Math.atan2(seat.x - dest.x, seat.z - dest.z) };
      return;
    }
    const game = playing(m, raw);
    if (game) {
      d.toast(`${esc(short(name))} đang chơi ${game}${game === 'Rắn' || game === 'Splendor' ? ' · bấm ghế trống để vào cùng' : ''}`);
      const dest = behind(m, raw);
      stop('game');
      if (Math.hypot(dest.x - pos.x, dest.z - pos.z) > REPLAN_M) me.autoTarget = { x: dest.x, z: dest.z, rot: Math.atan2(lp.x - dest.x, lp.z - dest.z) };
      return;
    }
    const dest = behind(m, raw), goal = me.autoTarget?.tag === 'fol' ? me.autoTarget : null;
    const off = goal ? Math.hypot(dest.x - goal.x, dest.z - goal.z) : Math.hypot(dest.x - pos.x, dest.z - pos.z);
    if (!goal && !st.arrivedAt) st.arrivedAt = now;
    if (off <= REPLAN_M) {
      if (!goal) { me.ch.root.rotation.y = Math.atan2(lp.x - pos.x, lp.z - pos.z); st.failSince = 0; } // đứng yên quay mặt về họ (không gửi pos)
      return;
    }
    if (now - st.replanAt < (d.budget() >= 1 ? REPLAN_SLOW_MS : REPLAN_MS)) return;
    const path = d.navPath(pos, new d.V3(dest.x, 0, dest.z));
    if (!path?.length) {
      st.failSince ||= now;
      if (now - st.failSince >= NO_PATH_MS) { d.toast(`Không theo được ${esc(short(name))} nữa`); stop('nopath'); }
      return;
    }
    st.failSince = 0; st.replanAt = now; st.arrivedAt = 0;
    const far = Math.hypot(lp.x - pos.x, lp.z - pos.z) > RUN_FAR + BEHIND;
    me.autoTarget = { x: dest.x, z: dest.z, path, tag: 'fol', run: far, rot: Math.atan2(lp.x - dest.x, lp.z - dest.z) }; // đối tượng mới = mo.id mới: đúng 1 tin path
  }

  // updateMe hỏi trước khi gửi tin dừng: vừa tới cuối đường mà người kia còn đang đi (tin v / path còn mới) thì chờ đường mới (≤ HOLD_MS).
  function holdStop() {
    if (!st) return false;
    const raw = d.people()?.get(st.name);
    if (!raw || !(raw.v || raw.path) || Date.now() - raw.updatedAt > 3000) return false;
    st.arrivedAt ||= performance.now();
    return performance.now() - st.arrivedAt < HOLD_MS + (d.budget() >= 1 ? REPLAN_SLOW_MS - REPLAN_MS : 0);
  }

  return { get on() { return !!st; }, get name() { return st?.name ?? null; }, button, start, stop, holdStop, locked: () => performance.now() < lockUntil };
}

// Máy người được theo: thấy act 'fol:' + h8(tên mình) ở người khác lần đầu (chuyển sang trạng thái đó) thì toast 4 s; mỗi cặp ≤ 1 lần / 2 phút.
const NOTIFY_GAP_MS = 2 * 60_000;
export function createFollowNotice(toast) {
  const seen = new Map(), lastAt = new Map();
  let mine = '', mineFor = '';
  return function check(name, act, myName) {
    if (mineFor !== myName) { mineFor = myName; mine = folAct(myName); }
    const on = act === mine;
    const was = seen.get(name) || false;
    if (on === was) return;
    seen.set(name, on);
    if (!on) return;
    const t = Date.now();
    if (t - (lastAt.get(name) ?? -Infinity) < NOTIFY_GAP_MS) return;
    lastAt.set(name, t);
    toast(`👣 <b>${esc(name)}</b> đang đi theo bạn`);
  };
}

function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
