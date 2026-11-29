// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Ý tưởng gym v2 (thiết kế 13.7) phần dev 2: combo lên hạng, phản ứng Rep / Đòn vàng, Circuit liên hoàn, nhạc theo trạm (Boss tuần riêng đã thay bằng Boss chung góc Yoga, src/gym/boss.js).
// Ngày chủ đề + PT tâm trạng theo thứ nằm ở theme.js / lines.js. Tất cả chạy ở máy: 0 relay; 0 Convex riêng
// (Circuit gộp vào checkin sẵn có (state.js bonus). Không làm: bảng tuần mini; bóng ma bạn bè / chụp ảnh với PT để sau.
//
// Hợp đồng sự kiện với phần của dev 1 (window CustomEvent, dev 1 PHÁT, file này NGHE):
//   'gym-golden' { ok: boolean, type }  nốt / rep vàng của lượt vừa chấm (dev 1 tự cộng +1 sao vào kết quả lượt, tối đa ★★★).
//   'gym-combo'  { type, combo }        (tuỳ chọn) combo hiện tại; không có thì đếm Perfect qua coach.happy().
// dev 1 đọc: rankOf(type) / RANKS (huy hiệu cạnh biểu tượng trạm trong thẻ).
import * as S from './state.js';
import { QUESTS } from './quests.js';
import { gsfx } from '../gameSfx.js';
import { sfx, kit } from '../sfx.js';

const ls = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch { /* riêng tư */ } return null; };
const RKEY = 'gym-rank', CKEY = 'gym-circuit';
// Combo lên hạng: tổng Perfect / combo tích luỹ mỗi trạm (lưu máy).
export const RANKS = [
  { at: 0, icon: '', name: '' },
  { at: 30, icon: '🥉', name: 'Đồng' },
  { at: 120, icon: '🥈', name: 'Bạc' },
  { at: 350, icon: '🥇', name: 'Vàng' },
  { at: 900, icon: '💎', name: 'Kim cương' },
];
export const rankIdx = (n) => { let i = 0; for (let k = 1; k < RANKS.length; k++) if (n >= RANKS[k].at) i = k; return i; };
export const rankOf = (type) => { const n = (ls(RKEY) || {})[type] || 0, i = rankIdx(n); return { n, ...RANKS[i], idx: i, next: RANKS[i + 1]?.at ?? null }; };
const SEAT_TYPE = Object.fromEntries(Object.entries(QUESTS).flatMap(([t, vs]) => vs.flatMap((q) => (q.seat || []).map((p) => [p, t]))));
export const typeOfPose = (pose) => SEAT_TYPE[pose] || null;

sfx.add({
  gymGold: () => { [1319, 1760, 2093, 2637].forEach((f, i) => kit.note(f, { at: i * 0.06, dur: 0.18, type: 'triangle', vol: 0.28 })); kit.hiss({ dur: 0.35, vol: 0.08, type: 'highpass', f: 6000 }); }, // ting vàng 4 nốt
  gymRankUp: () => { [523, 784, 1047].forEach((f, i) => kit.note(f, { at: i * 0.09, dur: 0.3, type: 'square', vol: 0.12 })); kit.note(1568, { at: 0.3, dur: 0.5, type: 'triangle', vol: 0.3 }); }, // lên hạng
  gymCircuit: () => { [392, 523, 659, 784, 1047].forEach((f, i) => kit.note(f, { at: i * 0.07, dur: 0.2, type: 'sawtooth', vol: 0.08 })); kit.note(90, { dur: 0.3, vol: 0.4, to: 50 }); }, // Circuit!
});

// coach: PT (say / fx / me). toast(text, color): chữ nổi của hud.
export function createExtras({ coach, me, toast }) {
  const say = (s, o) => coach.say(s, { force: true, sec: 4, ...o });
  // ---- 1. Combo lên hạng ----
  function addRank(type, k = 1) {
    if (!type) return;
    const all = ls(RKEY) || {}, before = rankIdx(all[type] || 0);
    all[type] = (all[type] || 0) + k; ls(RKEY, all);
    const after = rankIdx(all[type]);
    if (after > before) { const r = RANKS[after]; gsfx('gymRankUp'); toast?.(`${r.icon} Lên hạng ${r.name}!`, '#facc15'); say(`${r.icon} Trạm này em lên hạng ${r.name} rồi đó!`); try { dispatchEvent(new CustomEvent('gym-rank', { detail: { type, ...rankOf(type) } })); } catch { /* */ } }
  }
  const perfect = () => addRank(typeOfPose(me()?.sitting?.pose));
  // ---- 2. Rep / Đòn vàng (dev 1 phát) ----
  const onGold = (e) => {
    const m = me(); if (!m) return;
    if (e.detail?.ok) { gsfx('gymGold'); coach.fx.gold(m); toast?.('✨ ĐÒN VÀNG +1 ⭐', '#facc15'); say(/box/.test(m.sitting?.pose || '') ? 'Đòn vàng! Chuẩn từng li! ✨' : 'REP VÀNG! Lên lên lên! ✨'); addRank(e.detail.type || typeOfPose(m.sitting?.pose), 5); }
  };
  // ---- 3. Circuit liên hoàn: 3 trạm đạt trong 10 phút → +1 vạch ⚡ (≤ 1 lần / ngày) ----
  const offState = S.onChange((e) => {
    if (e.kind !== 'progress' || !e.ok || e.type === 'circuit') return;
    const day = S.todayPlan().day, c = ls(CKEY) || {}, now = Date.now();
    const list = (c.day === day ? c.at || [] : []).filter((t) => now - t < 10 * 60_000); list.push(now);
    ls(CKEY, { day, at: list.slice(-3), done: c.day === day && c.done });
    if (list.length >= 3 && !(c.day === day && c.done)) {
      ls(CKEY, { day, at: [], done: 1 });
      if (S.bonus()) { gsfx('gymCircuit'); toast?.('⚡ CIRCUIT! +1 vạch', '#fde047'); setTimeout(() => say('Circuit liên hoàn! 3 trạm trong 10 phút, thưởng 1 vạch ⚡'), 2600); }
    }
    if (e.type === 'swim') addRank('swim', (S.progress().done.swim || 1) * 8); // bơi không qua coach.happy: cộng theo sao
  });
  addEventListener('gym-golden', onGold);
  return {
    perfect, addRank,
    dispose() { removeEventListener('gym-golden', onGold); offState?.(); },
  };
}
