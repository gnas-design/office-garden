// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Trạm 🦵 Chân (chunk riêng, nạp khi ngồi vào máy, thiết kế gym): máy đạp chân / giá squat / máy đá đùi + Squat nhảy.
// Camera ngang hông. Squat nhảy: nhả đúng phách thì nhân vật bật khỏi sàn 0,45 s (chỉ máy mình, nâng hông sau tư thế squat).
import './repSfx.js';
// Minigame mỗi máy (thiết kế 26, đã duyệt mockup 02/11): giá squat (giữ đỉnh / squat nhảy) = GIỮ LẤY ĐÀ đập bóng bay (26.3, engines/charge.js)
// máy đá đùi (← →) + máy đạp chân (Space) = TÂNG CẦU (26.5, engines/keepy.js). Thanh một dải (bar.js) không còn trong chunk.
import { make as chargeMake } from '../engines/charge.js';
import { make as keepyMake } from '../engines/keepy.js';
export const make = (q, o) => (q.seat[0] === 'squat' ? chargeMake : keepyMake)(q, o);
export const lane = [440, 250]; // sân 2D trong cụm HUD v4
// Leg Day "Đá đổ chai" (mode 'kick') ở máy đá đùi nạp chunk riêng st/kick.js (index.js stKey) cho trạm chân dưới 8 KB.
export const slug = 'chan';
// Theo máy ("góc nhìn bị kì"): nhìn nghiêng ngang / ¾ trước, thấy rõ toàn thân, camera phía bên kia chỗ PT đứng (coach.js SPOT, +x của máy).
export const cam = {
  // clip ("tấm đen che gần hết nhân vật"): cắt mọi vật gần camera hơn (tâm − clip) m, như máy chạy / xe đạp, để vách / gương / cột giá không che.
  legpress: { az: -1.35, el: 0.45, h: 3.8, clip: 2.2 }, // ngang hông, hơi chếch trước: thấy chân đẩy bàn đạp
  legext: { az: -1.1, el: 0.3, h: 3.6, clip: 2.2 }, // ¾ trước: thấy cẳng chân đá lên
  squat: { az: -0.55, el: 0.26, h: 4.2, clip: 1.2 }, // (clip 1,2: tấm 3,4 × 2,5 × 0,54 m sau lưng camera bị cắt trọn) ¾ trước: nhìn qua khoảng trống giữa hai cột giá, thấy cả người khuỵu / bật
  az: -1.2, el: 0.3, h: 4.0, clip: 2.2,
};
export function fx() {
  let e = null;
  return {
    bind(x) { e = x; },
    pose(m) { const a = e?.jumpAt != null ? e.t - e.jumpAt : 9; if (a < 0.45) m.ch.pelvis.position.y += Math.sin((a / 0.45) * Math.PI) * 0.38; },
  };
}
// Onboarding lần đầu (onboarding.js runOnb, cờ gymOnb:legs_squat): mẫu 👆 1 bóng → thử 2 bóng to, trượt không mất tim → 2 bóng thật chậm 50 %.
export const onb = {
  legs_squat: {
    total: () => 10, qOf: (q, k) => ({ ...q, balloons: k, needPop: Math.max(1, k - 1) }),
    goal: () => ['GIỮ Space = ngồi sâu tích lực, THẢ = bật nhảy. Đỉnh nhảy chạm bóng bay là BỤP.', 'vạch vàng báo đỉnh nhảy · nổ 7 / 10 bóng là đạt · cao quá đụng trần mất 1 tim'],
    demo: 'Giữ… giữ… thả!', demoSub: 'Tay 👆 giữ Space tới khi vạch vàng chạm bóng rồi thả.',
    ph: { aim: 'Bóng đây! GIỮ Space để ngồi xuống', charge: 'Giữ… vạch vàng đang dài lên', let: 'Vạch vàng tới bóng rồi! THẢ Space', air: 'Bật…' },
    tryN: 1, tryOk: '✓ BỤP! Giờ 2 bóng thật, chậm 50 %…', tryOkTitle: '✓ Nổ rồi!', slow: '2 bóng thật · chậm 50 %', slowSub: 'Bóng cỡ thật, đụng trần mất tim (lượt tập không tính).', slowN: 2, slowAgain: 'Hụt rồi, thử lại nha', slowOk: '✓ Chuẩn rồi!',
    start: 'Ổn áp! Squat thật nha?',
  },
  // Tâng cầu (26.5): mẫu 👆 3 cú → thử 3 cú cầu rơi chậm, rơi đất không mất tim → 3 cú thật chậm 50 %.
  legs_legext: keepyOnb(true),
  legs_legpress: keepyOnb(false),
};
function keepyOnb(two) {
  const k = two ? '← / →' : 'Space';
  return {
    total: (q) => q.kicks || 20, qOf: (q, n) => ({ ...q, kicks: n }), keys: two ? ['left', 'right'] : ['space'],
    goal: (q, n) => [two ? 'Cầu rơi xuống chân nào thì bấm phím chân đó (← trái / → phải) khi vòng sáng khép lại.' : 'Cầu rơi lên bàn đạp: bấm Space khi vòng sáng khép lại để cầu nảy lên.', `tâng ${n} cú là đạt · 3 tim · để cầu rơi đất mất 1 tim`],
    demo: 'Vòng khép… đá!', demoSub: `Tay 👆 bấm ${k} đúng lúc vòng sáng khép vào chân.`,
    ph: { wait: 'Cầu sắp rơi…', fall: 'Cầu đang rơi… chờ vòng sáng khép', now: 'Khép rồi! Bấm {kl}' },
    tryN: 3, tryOk: '✓ Tâng ngon! Giờ 3 cú thật, chậm 50 %…', tryOkTitle: '✓ Chuẩn chân!', slow: '3 cú thật · chậm 50 %', slowSub: 'Cầu rơi đất là mất tim (lượt tập không tính).', slowN: 3, slowAgain: 'Rơi cầu rồi, thử lại nha', slowOk: '✓ Chuẩn rồi!',
    start: 'Ổn áp! Tâng thật nha?',
  };
}
