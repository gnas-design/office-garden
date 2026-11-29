// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Boxing hoạt ảnh v3 "có LỰC" (thiết kế 13.6b, ảnh mockups/gym/png/15-boxing-luc-ko.png). CHỈ xoay khớp + dời gốc (pelvis), +0 mesh.
// Mọi đòn 5 pha: lấy đà → vung (ease-in) → va chạm (giữ khung = hit-stop) → đà theo → hồi (ease-out). Thời gian ở 120 BPM, nhanh hơn thì nén
// theo tỉ lệ 120 / BPM (riêng va chạm giữ nguyên). Bộ máy boxing (dev 1) lo hit-stop thật (khựng bao, rung / zoom camera, slow-mo, tiếng, hạt
// va chạm) và căn nốt: gọi boxTiming() để biết `wind` (bắt đầu lấy đà trước vạch bao lâu) và `impacts` (mốc va chạm tính từ lúc bắt đầu clip).
//
// | Đòn      | Lấy đà | Vung | Va chạm Tốt / Perfect | Đà theo + hồi | Biến thể C |
// | jab  ←   | 60 ms  | 70   | 50 / 70 ms            | 120           | jab đôi (cú 2 sau 80 ms) |
// | cross ↑  | 100    | 80   | 60 / 85               | 270           | nhún gối |
// | hook →   | 110    | 90   | 70 / 90               | 160           | móc thân (hạ thấp) |
// | upper ↓  | 120    | 90   | 70 / 90               | 180           | thượng đôi hai tay luân phiên |
// | kick (U) | 140    | 110  | 70 / 90               | 260           | đá mạnh (nhấc cao hơn) — boxing v4, chân trụ trên sàn, hông không nhấc |
// Biến thể A tại chỗ · B bước tới (chân trước trượt 10 cm lúc lấy đà) · C nặng. Kết quả 'miss' = vung quá đà 10° + loạng choạng 200 ms, không giữ khung.
// Khác: dodge (slip 25°, 120 + 130 ms; biến thể v4: B = lùi ngả sau, R = lách phải, còn lại lách trái) · block (100 ms vào, giữ `hold` ms, dội lùi 5 cm) · hurt (né trượt: ngửa đầu 15°, lùi 1 bước) ·
// wipe (lau mồ hôi, combo ≥ 20) · shake (vỡ combo: lắc đầu, đập găng). Đòn mạnh: dhook (móc đôi, 0,9 s) · jumpUpper (thượng cú dồn gối tại chỗ, chân
// không rời sàn —, 1,1 s, Finisher · super (SIÊU CÚ ĐẤM: lấy đà 300 ms găng toả sáng → lao 150 ms → va chạm giữ 400 ms → ăn mừng 600 ms).
// Giữa các cụm (idle khi đang quest boxing): nhún 2 Hz, lắc trái phải 5 cm, thở mỗi 2 phách.
// "nhân vật đấm nhanh quá": số ms trong bảng trên là gốc. Đòn thường: lấy đà + vung giữ nguyên (nốt trong cụm cách nhau nửa phách ≈ 0,25 s
// chậm hơn là lệch khung va chạm), đà theo + hồi (và loạng choạng khi hụt) ×BOX_SLOW 1,7 cho thấy nặng tay. Đòn mạnh (dhook / jumpUpper / super, cũng là
// đòn máy khác thấy qua act box:*) chậm đều ×POWER_SLOW 1,5. Va chạm (hit-stop) giữ nguyên cho rõ lực. Nhịp đấm nền ai cũng thấy ở bao cát: world.js case 'box'.
import { arm } from './arm.js';
import { ACT_RE, decode, MOVE as KEY_MOVE } from './boxAct.js'; // boxing v4: act box:c:<dãy> (thiết kế 19.4)

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const eIn = (u) => u * u, eOut = (u) => 1 - (1 - u) * (1 - u), sm = (u) => u * u * (3 - 2 * u);
const D = Math.PI / 180;
const T = { jab: [60, 70, [50, 70], 120], cross: [100, 80, [60, 85], 270], hook: [110, 90, [70, 90], 160], upper: [120, 90, [70, 90], 180], kick: [140, 110, [70, 90], 260] }; // kick: đá ngang thấp boxing v4 (U), chân trụ trên sàn
const POWER = { dhook: 900, jumpUpper: 1100, super: 1450 };
export const BOX_SLOW = 1.7;
// chơi boxing v5: "ra đòn + hiệu ứng vẫn NHANH" → chậm thêm cả clip (lấy đà, tung, va chạm, thu về)
// STRIKE_SLOW đòn thường (jab / cross / hook / upper / kick, kể cả đòn mạnh biến thể B / C) ×1,8 mọi pha; HIT_SLOW khựng va chạm ×1,5;
// POWER_SLOW đòn mạnh dhook / jumpUpper / super 1,5 → 2,55 (×1,7); OTHER_SLOW né / đỡ / bị va / lau mồ hôi / lắc đầu ×1,7.
// Chấm điểm KHÔNG phụ thuộc clip (bộ máy chấm theo lúc bấm); gõ nhanh hơn clip thì anim.js xếp hàng, đòn sau cắt vào sau va chạm của đòn trước.
export const STRIKE_SLOW = 1.8, HIT_SLOW = 1.5, POWER_SLOW = 2.55, OTHER_SLOW = 1.7;
export const BOX_MOVES = ['jab', 'cross', 'hook', 'upper', 'kick', 'dodge', 'block', 'hurt', 'wipe', 'shake', 'dhook', 'jumpUpper', 'super'];
export const BOX_ACT = { 'box:ko': 'super', 'box:combo': 'dhook' }; // act gửi kèm tin pos cho máy khác (main.js ACT_OK)
export const ACT_OF = { super: 'box:ko', jumpUpper: 'box:ko', dhook: 'box:combo' };

// Mốc thời gian (giây) của một clip: wind / swing / hit / follow, impacts = [mốc va chạm...], dur = tổng. Engine căn: bắt đầu clip khi nốt còn cách vạch `wind`.
// Mốc cắt cho đòn xếp hàng (máy mình anim.js + máy khác boxRemote): sau va chạm cuối + khựng; clip không có va chạm: 60 % thời lượng.
export const boxCut = (tm) => (tm.impacts?.length ? Math.min(tm.dur, tm.impacts[tm.impacts.length - 1] + (tm.hit || 0)) : tm.dur * 0.6);
export function boxTiming(move, variant = 'A', result = 'good', bpm = 120) {
  const k = 120 / Math.max(60, Math.min(240, bpm || 120)), F = STRIKE_SLOW, sl = BOX_SLOW * F;
  if (T[move]) {
    const [w0, s0, h, f0] = T[move], w = w0 * k * F, s = s0 * k * F, f = f0 * k * sl, hit = result === 'miss' ? 0 : h[result === 'perfect' ? 1 : 0] * HIT_SLOW;
    const impacts = [w + s];
    let dur = w + s + hit + f + (result === 'miss' ? 200 * sl : 0);
    if (variant === 'C' && move === 'jab') { impacts.push(w + s + hit + 80 * F); dur += 80 * F + hit; }
    if (variant === 'C' && move === 'upper') { impacts.push(w + s + hit + s); dur += s + hit; }
    return { wind: w / 1000, swing: s / 1000, hit: hit / 1000, follow: f / 1000, impacts: impacts.map((x) => x / 1000), impactAt: impacts[0] / 1000, dur: dur / 1000, sl };
  }
  const O = OTHER_SLOW, ot = (wind, swing, hit, follow, impacts, impactAt, dur) => ({ wind: wind * O, swing: swing * O, hit: hit * O, follow: follow * O, impacts: impacts.map((x) => x * O), impactAt: impactAt * O, dur: dur * O, k: O });
  if (move === 'dodge') return ot(0, 0.12, 0, 0.13, [], 0.12, 0.25);
  if (move === 'block') return ot(0, 0.1, 0, 0.15, [0.1], 0.1, 0.6);
  if (move === 'hurt') return ot(0, 0.12, 0, 0.3, [0], 0, 0.45);
  if (move === 'wipe' || move === 'shake') return ot(0, 0, 0, 0, [], 0, 0.8);
  const P = POWER_SLOW, pw = (wind, swing, hit, follow, impacts, dur) => ({ wind: wind * P, swing: swing * P, hit: hit * P, follow: follow * P, impacts: impacts.map((x) => x * P), impactAt: impacts[0] * P, dur: dur * P, sl: P });
  if (move === 'dhook') return pw(0.11, 0.09, 0.07, 0.3, [0.2, 0.47], POWER.dhook / 1000);
  if (move === 'jumpUpper') return pw(0.2, 0.12, 0.09, 0.6, [0.32], POWER.jumpUpper / 1000);
  if (move === 'super') return pw(0.3, 0.15, 0.4, 0.6, [0.45], POWER.super / 1000);
  return null;
}

// ---- Thế thủ + đòn đơn (ms tính từ đầu clip) ----
const GL = [0.3, -0.38, 0.85], GR = [-0.3, -0.42, 0.8], UP = [0, 1, 0.2];
function guard(c, w = 1) { arm(c.armL, GL, UP, 2.0, w); arm(c.armR, GR, UP, 2.1, w); }
// pre: mức lấy đà 0..1 · ext: mức duỗi 0..1(>1 = quá đà) theo thời gian t (ms) của timing tm (ms).
function strike(t, w, s, hit, f, miss) {
  if (t < w) return { pre: eOut(clamp01(t / w)), ext: 0, ph: 0 };
  if (t < w + s) { const u = (t - w) / s; return { pre: 1 - u, ext: eIn(u) * (miss ? 1.15 : 1), ph: 1 }; }
  if (t < w + s + hit) return { pre: 0, ext: 1, ph: 2 };
  const u = clamp01((t - w - s - hit) / f); return { pre: 0, ext: (miss ? 1.15 : 1) * (1 - eOut(u)), ph: 3, u };
}
const POSE = {
  jab(c, e, side, v) { // tay trước (trái)
    const a = side ? c.armR : c.armL, sx = side ? -1 : 1;
    arm(a, [0.35 * sx, -0.5, 0.6], UP, 2.2, e.pre); arm(a, [0.08 * sx, 0.05, 1], UP, 0.05, Math.min(1, e.ext));
    c.spine.rotation.y += (-5 * D * e.pre + 20 * D * e.ext) * sx; c.head.rotation.z += 5 * D * e.ext * sx;
    if (e.ph === 3) c.pelvis.position.y -= Math.sin(e.u * Math.PI) * 0.025;
  },
  cross(c, e, side, v) { // tay sau (phải)
    arm(c.armR, [-0.35, -0.6, 0.55], UP, 2.0, e.pre); arm(c.armR, [-0.05, 0.05, 1], UP, 0.05, Math.min(1, e.ext));
    c.spine.rotation.y += 15 * D * e.pre - 45 * D * e.ext; c.pelvis.rotation.y -= 20 * D * e.ext; c.pelvis.position.z += 0.08 * e.ext;
    c.legR.knee.rotation.x += 0.35 * (e.pre + e.ext * 0.6); c.legR.hip.rotation.y -= 0.3 * e.ext;
    if (v === 'C') { const k = Math.max(e.pre, e.ext); for (const l of [c.legL, c.legR]) { l.hip.rotation.x -= 0.3 * k; l.knee.rotation.x += 0.45 * k; } c.pelvis.position.y -= 0.07 * k; }
  },
  hook(c, e, side, v) { // móc tay trước, khuỷu 90° quét ngang
    const a = side ? c.armR : c.armL, sx = side ? -1 : 1, low = v === 'C' ? -0.35 : 0.12;
    arm(a, [0.95 * sx, low + 0.05, 0.15], [-0.3 * sx, 0, 1], 1.57, Math.max(e.pre, e.ext > 0 ? 1 - e.ext : 0));
    arm(a, [0.3 * sx, low, 0.95], [-1 * sx, 0, 0.2], 1.57, Math.min(1, e.ext));
    c.spine.rotation.y += (-20 * D * e.pre + 60 * D * e.ext) * sx; (side ? c.legR : c.legL).hip.rotation.y += 0.3 * e.ext * sx;
    if (v === 'C') { const k = Math.max(e.pre, e.ext); c.pelvis.position.y -= 0.1 * k; for (const l of [c.legL, c.legR]) { l.hip.rotation.x -= 0.3 * k; l.knee.rotation.x += 0.5 * k; } c.spine.rotation.x += 0.15 * k; }
  },
  upper(c, e, side, v) { // thượng tay sau, từ dưới hông lên
    const a = side ? c.armL : c.armR, sx = side ? 1 : -1;
    const knees = e.pre * 20 * D * 1.8 + (e.ph === 1 ? (1 - e.ext) * 0.3 : 0);
    for (const l of [c.legL, c.legR]) { l.hip.rotation.x -= knees * 0.6; l.knee.rotation.x += knees; }
    c.pelvis.position.y += -0.08 * e.pre; // không nhấc hông khi duỗi (chân trên sàn)
    arm(a, [0.3 * sx, -0.9, 0.2], [0, 0.3, 1], 1.2, e.pre); arm(a, [0.1 * sx, 0.55, 0.8], UP, 1.45, Math.min(1, e.ext));
    c.spine.rotation.x -= 10 * D * e.ext; c.spine.rotation.y += 12 * D * e.ext * -sx;
  },
  kick(c, e, side, v) { // boxing v4 (U): đá ngang thấp chân sau, gối co lúc lấy đà rồi duỗi quét; chân trụ trên sàn, hông không nhấc (không nhảy)
    const L = c.legR, up = v === 'C' ? 1.25 : 1, k = Math.min(1, e.ext);
    L.hip.rotation.x -= (0.5 * e.pre + 1.05 * k) * up; L.hip.rotation.z -= 0.45 * k * up; L.knee.rotation.x += 1.3 * e.pre + (e.ph === 1 ? 1.3 * (1 - k) : e.ph === 3 ? 0.8 * Math.sin(Math.PI * (1 - k)) : 0);
    c.legL.knee.rotation.x += 0.12 * Math.max(e.pre, k); c.legL.hip.rotation.x -= 0.06 * Math.max(e.pre, k);
    c.pelvis.rotation.y -= 35 * D * k; c.spine.rotation.y += 25 * D * k; c.spine.rotation.z += 14 * D * k; c.pelvis.position.y -= 0.04 * Math.max(e.pre, k);
  },
};
const STEP = (c, e, v) => { if (v === 'B') c.pelvis.position.z += 0.1 * Math.max(e.pre, e.ext > 0 ? Math.min(1, e.ext) : 0); };

// Áp clip (move, variant, result) ở thời điểm t (giây từ đầu clip) lên khung c. Trả false khi clip đã hết.
export function boxPose(c, clip, t, now = 0) {
  const { move, variant: v = 'A', result = 'good', tm } = clip, miss = result === 'miss';
  const ms = T[move] ? t * 1000 : (t * 1000) / (tm.k || 1); // né / đỡ / bị va: vẽ theo ms gốc, chậm đều OTHER_SLOW
  if (t > tm.dur) return false;
  guard(c, 1);
  if (T[move]) {
    const w = tm.wind * 1000, s = tm.swing * 1000, hit = tm.hit * 1000, f = tm.follow * 1000;
    if (v === 'C' && (move === 'jab' || move === 'upper')) { // đòn đôi: cú 1 rút nửa chừng rồi cú 2
      const gap = move === 'jab' ? 80 * STRIKE_SLOW : s, t2 = ms - (w + s + hit + gap - s);
      const e1 = ms < w + s + hit ? strike(ms, w, s, hit, f, miss) : { pre: 0, ext: Math.max(0, 1 - (ms - w - s - hit) / (60 * (tm.sl || 1))), ph: 3, u: 0.5 };
      POSE[move](c, e1, false, v);
      if (t2 > 0) { const e2 = strike(t2 + 0.0001, 0.0001, s, hit, f, miss); POSE[move](c, e2, move === 'jab' ? false : true, v); }
      STEP(c, e1, v);
    } else { const e = strike(ms, w, s, hit, f, miss); POSE[move](c, e, false, v); STEP(c, e, v); }
    if (miss && ms > w + s) { const u = clamp01((ms - w - s) / (200 * (tm.sl || 1))); c.spine.rotation.x += 10 * D * Math.sin(u * Math.PI); c.spine.rotation.z += Math.sin(u * Math.PI * 3) * 0.12 * (1 - u); }
    return true;
  }
  const pm = POWER[move] ? (t * 1000) / (tm.sl || 1) : ms; // đòn mạnh: clip vẽ theo ms gốc, chậm đều POWER_SLOW
  switch (move) {
    case 'dodge': { const k = ms < 120 ? eIn(ms / 120) : 1 - eOut(clamp01((ms - 120) / 130));
      if (v === 'B') { c.spine.rotation.x -= 0.3 * k; c.pelvis.position.z -= 0.08 * k; c.head.rotation.x -= 0.12 * k; return true; } // S né: ngả thân ra sau, hông chỉ dịch 8 cm, hai chân trên sàn (không bật lùi)
      if (v === 'R') { c.spine.rotation.x += 0.2 * k; c.spine.rotation.z -= 25 * D * k; c.pelvis.position.y -= 0.08 * k; c.pelvis.position.x -= 0.08 * k; return true; } // v4: D lách phải
      c.spine.rotation.x += 0.3 * k; c.spine.rotation.z += 25 * D * k; c.pelvis.position.y -= 0.1 * k; c.pelvis.position.x += 0.06 * k; if (ms > 120) c.pelvis.position.y -= Math.sin(clamp01((ms - 120) / 130) * Math.PI) * 0.02; return true; }
    case 'block': { const k = Math.min(clamp01(ms / 100), clamp01(((tm.dur * 1000) / (tm.k || 1) - ms) / 150)); arm(c.armL, [0.2, 0.05, 0.95], [-0.3, 1, 0], 2.3, k); arm(c.armR, [-0.2, 0.05, 0.95], [0.3, 1, 0], 2.3, k); c.head.rotation.x += 0.2 * k; c.armL.sh.rotation.z += 0.1 * k; c.armR.sh.rotation.z -= 0.1 * k; if (clip.bump && now - clip.bump < 0.15) { c.pelvis.position.z -= 0.05; c.spine.rotation.z += Math.sin(now * 90) * 0.02; } return true; }
    case 'hurt': { const k = ms < 120 ? eOut(ms / 120) : 1 - sm(clamp01((ms - 120) / 330)); c.head.rotation.x -= 15 * D * k; c.spine.rotation.x -= 0.18 * k; c.pelvis.position.z -= 0.1 * k; return true; } // bị bao va: ngửa thân, hông lùi 10 cm, chân trên sàn (không bật lùi)
    case 'wipe': { const u = ms / 800, k = Math.min(clamp01(u / 0.2), clamp01((1 - u) / 0.2)); arm(c.armR, [-0.1 + 0.35 * Math.sin(u * Math.PI), 0.6, 0.75], [1, 0.2, 0], 2.0, k); c.head.rotation.x += 0.12 * k; return true; }
    case 'shake': { const u = ms / 800, k = Math.min(clamp01(u / 0.15), clamp01((1 - u) / 0.2)); c.head.rotation.y += Math.sin(u * Math.PI * 6) * 0.35 * k; const tap = Math.abs(Math.sin(u * Math.PI * 4)); arm(c.armL, [0.22, -0.25, 0.9], [-1, 0.3, 0], 1.3 + 0.4 * tap, k); arm(c.armR, [-0.22, -0.25, 0.9], [1, 0.3, 0], 1.3 + 0.4 * tap, k); c.spine.rotation.x += 0.12 * k; return true; }
    case 'dhook': { // móc trái + móc phải liền nhau 120 pm, thân xoay hết cỡ hai chiều
      const e1 = strike(pm, 110, 90, 70, 160, false), e2 = strike(pm - 270, 0.0001, 90, 70, 300, false);
      if (pm < 300) POSE.hook(c, e1, false, 'A'); else { POSE.hook(c, { ...e2, pre: 0 }, true, 'A'); c.spine.rotation.y -= 0.35 * Math.min(1, e2.ext); }
      return true;
    }
    case 'jumpUpper': { // "nhảy hai chân lên lố quá": thượng cú ĐỨNG TẠI CHỖ, chân không rời sàn: khuỵu gối dồn trọng tâm (200) → đứng bật lên (chỉ duỗi gối, hông không cao hơn đứng thẳng) + uppercut → lắc về
      const crouch = pm < 200 ? eOut(pm / 200) : Math.max(0, 1 - (pm - 200) / 120), push = pm > 200 && pm < 620 ? Math.sin(((pm - 200) / 420) * Math.PI) : 0;
      c.pelvis.position.y += -0.06 * crouch; // gối do POSE.upper (pre = crouch) lo, không cộng thêm (01/11: cộng hai lần thì bàn chân co lên như quỳ)
      c.spine.rotation.x -= 0.12 * push; // dồn lực bằng thân, không nhấc người
      const e = strike(pm, 200, 120, 90, 690, false); POSE.upper(c, { ...e, pre: crouch }, false, 'A');
      if (pm > 620) { const u = clamp01((pm - 620) / 480); c.spine.rotation.z += Math.sin(u * Math.PI * 3) * 0.1 * (1 - u); c.pelvis.position.y -= Math.sin(u * Math.PI) * 0.05 * (1 - u); }
      return true;
    }
    case 'super': { // lùi + xoay ngược 40° + tay sau kéo ra sau (300) → lao 40 cm, thân xoay 70° (150) → giữ (400) → ăn mừng (600)
      const pre = pm < 300 ? eOut(pm / 300) : Math.max(0, 1 - (pm - 300) / 150), lunge = pm < 300 ? 0 : pm < 450 ? eIn((pm - 300) / 150) : pm < 850 ? 1 : 1 - eOut(clamp01((pm - 850) / 250));
      c.pelvis.position.z += -0.1 * pre + 0.3 * lunge; // lấy đà / lao bằng thân, chân trên sàn (không bật lùi)
      c.spine.rotation.y += 40 * D * pre - 70 * D * lunge; c.pelvis.rotation.y -= 25 * D * lunge;
      arm(c.armR, [-0.5, -0.25, -0.6], [0, 0.4, 1], 1.5, pre); arm(c.armR, [-0.05, 0.05, 1], UP, 0.05, lunge);
      c.legR.knee.rotation.x += 0.4 * lunge; c.legL.hip.rotation.x -= 0.4 * lunge; c.pelvis.position.y -= 0.05 * lunge; // thế lao: hạ hông cho hai bàn chân vẫn chạm sàn
      if (pm > 850) { const u = clamp01((pm - 850) / 600), k = Math.min(clamp01(u / 0.2), clamp01((1 - u) / 0.25)); arm(c.armL, [0.45, 1, 0.05], [0, 0, 1], 0.3, k); arm(c.armR, [-0.45, 1, 0.05], [0, 0, 1], 0.3, k); c.pelvis.position.y -= Math.abs(Math.sin(u * Math.PI * 3)) * 0.05 * k; } // ăn mừng: nhún gối tại chỗ (không nhảy)
      return true;
    }
  }
  return false;
}
// Giữa các cụm: nhún 2 Hz, lắc trái phải 5 cm, thở mỗi 2 phách (gọi khi không có clip, nhân vật đang ở bao cát trong quest).
export function boxIdle(c, t, bpm = 120) {
  guard(c, 1);
  c.pelvis.position.y -= Math.abs(Math.sin(t * Math.PI * 2)) * 0.03; // nhún gối xuống, không nảy lên
  c.pelvis.position.x = Math.sin(t * Math.PI) * 0.05;
  const br = Math.sin((t * Math.PI * bpm) / 120); c.spine.rotation.x += 0.03 * br; c.armL.sh.rotation.x -= 0.03 * br; c.armR.sh.rotation.x -= 0.03 * br;
}
// Máy NGƯỜI KHÁC: `act` box:ko / box:combo (đòn mạnh) hoặc box:c:<ô giữa> (boxing v5: diễn lần lượt cả chuỗi — đòn mạnh = biến thể B bước tới, đá mạnh = C, w a s d = né — rồi uppercut kết), đã qua danh sách
// trắng ACT_OK ở main.js; ở đây kiểm lại (Object.hasOwn / ACT_RE) rồi diễn một lần mỗi giá trị mới, không hit-stop / slow-mo.
export function boxRemote(m, now) {
  const act = m.remoteAct, combo = decode(act);
  if (!combo && (typeof act !== 'string' || !Object.hasOwn(BOX_ACT, act))) { m.boxClip = null; m.boxSeen = null; m.boxQ = null; return; }
  if (act !== m.boxSeen) {
    m.boxSeen = act; m.boxClip = null; m.boxNext = now; m.boxSeq = false;
    const DV = { s: 'B', d: 'R' }; // né: S ngả lùi, D lách phải, A / W lách trái
    m.boxQ = combo ? [...combo.map((x) => (x.dodge ? { move: 'dodge', variant: DV[x.k] || 'A', result: 'good' } : { move: KEY_MOVE[x.k], variant: x.strong ? (x.k === 'k' ? 'C' : 'B') : 'A', result: x.strong ? 'perfect' : 'good' })), { move: 'upper', variant: 'A', result: 'perfect' }] : [{ move: BOX_ACT[act], variant: 'A', result: 'good' }]; // v5: + đòn kết (uppercut) cuối dãy
  }
  // Như máy mình (anim.js): đòn kế cắt vào ngay sau va chạm + khựng của đòn trước, vào thẳng pha vung (đúng nhịp chậm, không đợi hết thu về).
  if (m.boxClip && m.boxQ?.length && now - m.boxClip.at >= boxCut(m.boxClip.tm)) m.boxClip = null;
  if (!m.boxClip && m.boxQ?.length && now >= (m.boxNext || 0)) { const c = m.boxQ.shift(), tm = boxTiming(c.move, c.variant, c.result, 100); m.boxClip = { ...c, tm, at: now - (m.boxSeq ? tm.wind : 0) }; m.boxSeq = true; }
  const cl = m.boxClip; if (!cl) return;
  m.ch.legL.knee.rotation.x = 0; m.ch.legR.knee.rotation.x = 0; // như anim.js: không để gối cộng dồn qua các khung
  if (!boxPose(m.ch, cl, now - cl.at, now)) { m.boxClip = null; m.boxNext = now + 0.12; m.ch.pelvis.position.z = 0; m.ch.pelvis.position.x = 0; }
}
export { ACT_RE as BOX_COMBO_RE };
