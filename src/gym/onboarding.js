// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Onboarding lần đầu vào một môn (thiết kế gym; từ 02/11 mọi trạm minigame dùng cùng khung).
// 4 bước trong CHÍNH cụm HUD bên trái (rhythmHud .ob), nhân vật bên phải diễn theo bộ máy:
//   1 MỤC TIÊU (1 câu, Space) → 2 XEM MẪU (bộ máy o.auto tự chơi tới tryN lượt, bàn tay 👆) → 3 THỬ (bộ máy o.teach: chậm / rộng, sai không mất tim,
//   một câu nhắc theo trạng thái teachSt().st) → 3.5 vài lượt thật chậm 50 % (qOf rút gọn) → 4 BẮT ĐẦU (Space = lượt thật, R = xem mẫu lại).
//   Esc = Bỏ qua lúc nào cũng được (vẫn lưu cờ). Không tính giờ / lượt / điểm.
// Cờ máy localStorage `gymOnb:<loại>_<máy>` (0 Convex, 0 relay). Localhost `?onb=reset` xoá mọi cờ gymOnb:* lúc mở gym.
// Kịch bản là DỮ LIỆU (khoá <loại>_<dạng> hoặc <loại>_<máy>): trạm minigame (chạy, tạ, chèo, squat, đá đùi, đạp chân) mang kịch bản trong chunk
// của nó (st/<trạm>.js export onb, onbFor(q, pose, more)); ở đây chỉ còn Đá đổ chai, xe đạp Flappy, boxing v5. Bộ máy cần o.auto, o.teach,
// teachSt() { st, msg, done, kl? }. Tuỳ chọn mỗi kịch bản: total(q) số lượt, qOf(q, n) quest rút gọn n lượt, keys phím chuyển cho bộ máy
// (mặc định chỉ Space; đá đùi / xe đạp ← →; boxing W A S D H J Y U), tryOk / tryOkTitle / slowAgain / slowOk câu chữ.
// Bộ máy onboarding nhận o.onb = true (boxing: không gửi act relay).
const LS = 'gymOnb:';
export const ONB = {
  legs_kick: { // 🦵 Leg Day "Đá đổ chai" (19.8 Ⓐ; bản 2: phím + thanh năng lượng): mẫu 👆 tự canh góc + chốt PERFECT 1 quả → thử tháp 3 lon gần (thanh chậm, PERFECT rộng), bóng không giới hạn → 1 quả thật chậm 50 %
    total: () => 10, qOf: (q, k) => ({ ...q, balls: k, needCans: 1 }), keys: ['space', 'up', 'down', 'left', 'right', 'w', 's', '1', '2', '3'],
    goal: () => ['Giữ ↑ / ↓ (W / S) canh góc, chọn kiểu 1 Thẳng · 2 Vòng cầu · 3 Xoáy, bấm Space khi con trỏ vào vạch vàng PERFECT để đá mạnh.', '5 quả · đổ ≥ 6 / 10 lon là đạt · xanh = đá nhẹ · đỏ = HỤT · chuột: kéo lùi trên bóng để ngắm, click sân để đá'],
    demo: 'Mẫu: canh góc… chờ vạch vàng… ĐÁ!', demoSub: 'Chấm màu chỉ đường bay cú mạnh; con trỏ trắng chạy qua lại trên thanh dưới chân.',
    ph: { aim: '↑↓ canh góc · Space khi con trỏ ở vạch vàng', fly: 'Bóng đang bay…' },
    tryN: 1, tryOk: '✓ Đổ rồi! Giờ 1 quả thật, chậm 50 %…', tryOkTitle: '✓ Sút ngon!', slow: '1 quả thật · chậm 50 %', slowSub: 'Tháp thật, sút trúng ít nhất 1 lon.', slowN: 1, slowAgain: 'Trượt rồi, thử lại 1 quả nha', slowOk: '✓ Chuẩn rồi!',
    start: 'Ngon! Sút thật nha?',
  },
  bike_cycle: { // 🚴 xe đạp Flappy (thiết kế 24.4; máy tên `cycle`): mẫu 👆 qua 2 cột → thử 1 cột khe rất rộng, không mất tim → 1 cột thật chậm 50 %
    total: (q) => q.pipes || 15, qOf: (q, k) => ({ ...q, pipes: k }), keys: ['left', 'right', 'space'],
    goal: (q, n) => [`Click chuột hoặc Space để đạp, mỗi nhịp xe vút lên; ngừng đạp là rơi. Qua ${n} cột đĩa tạ là đạt.`, '3 tim · đụng cột mất 1 tim · phím ← → luân phiên vẫn dùng được'],
    demo: 'Tay 👆 đạp qua 2 cột', demoSub: 'Click chuột hoặc Space: xe bay lên; dừng: xe rơi.',
    ph: { fly: 'Click chuột hoặc Space để bay qua khe' },
    tryN: 2, tryOk: '✓ Qua rồi! Giờ 1 cột thật, chậm 50 %…', tryOkTitle: '✓ Bay ngon!', slow: '1 cột thật · chậm 50 %', slowSub: 'Khe hẹp như thật, đụng là mất tim (lượt tập không tính).', slowN: 1, slowAgain: 'Đụng cột rồi, thử lại 1 cột nha', slowOk: '✓ Chuẩn rồi!',
    start: 'Ngon! Đạp thật nha?',
  },
  box_box: { // 🥊 Boxing v5 "một hàng phím" (thiết kế 20.5, ảnh mockups/gym/png/42-boxing-v5-onboarding.png): chỉ 2 bước, không chữ trong game (st/box.js vẽ hàng ô + 👆 + Esc ⏭)
    // 1 XEM MẪU: bộ máy o.auto tự chơi A H J K━━ SPACE · 2 THỬ: o.teach vòng ngắn H J K━━━ SPACE, game chờ · xong SPACE là vào chơi thật luôn (quick: không màn mục tiêu / chậm 50 % / chào).
    quick: true, bare: true, total: (q) => q.rounds || 10, qOf: (q, n) => ({ ...q, rounds: n }), keys: ['w', 'a', 's', 'd', 'h', 'j', 'k', 'space'], tryN: 1,
  },
};
const isDev = () => { try { return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname); } catch { return false; } };
export function onbResetFromUrl() {
  try { if (!isDev() || new URLSearchParams(location.search).get('onb') !== 'reset') return; for (const k of Object.keys(localStorage)) if (k.startsWith(LS)) localStorage.removeItem(k); } catch { /* chặn bộ nhớ */ }
}
export const onbSeen = (k) => { try { return !!localStorage.getItem(LS + k); } catch { return true; } };
export const onbSave = (k) => { try { localStorage.setItem(LS + k, '1'); } catch { /* chặn bộ nhớ */ } };
// Kịch bản cho quest q ngồi máy pose (null nếu chưa có / không đúng dạng). more = kịch bản chunk trạm tự mang (st/<trạm>.js export onb, cùng khoá; minigame)
// để chữ nằm ở chunk trạm, không phình lõi.
export function onbFor(q, pose, more) { for (const key of [`${q.type}_${q.mode}`, `${q.type}_${pose}`]) { const s = more?.[key] || ONB[key]; if (s && (!s.modes || s.modes.includes(q.mode || 'rep'))) return { key, s }; } return null; } // khoá theo dạng (vd legs_kick) trước, rồi theo máy

// Chạy onboarding. ctx = { q, st (stage), make(q, o) bộ máy, o (opts không fail / không sự kiện PT), bind(e) gắn bộ máy cho trạm + hoạt ảnh, done(skipped) }.
// Trả { step(dt), key(k, down, rawKey), skip(), draw() }.
export function runOnb({ key, s }, ctx) {
  const { q, st } = ctx, n = s.total ? s.total(q) : q.n || q.sets.reduce((a, b) => a + b, 0); // máy chèo: q.n nhát; boxing: total(q) vòng
  let stage = 1, e = null, t = 0, msg = null, fails = 0, nextAt = 0, ended = false;
  const say = (text, col = '#86efac') => { msg = { text, col, at: t }; };
  // vài lượt tập: quest rút gọn k lượt (máy thanh: không lật thuyền), bộ máy biết đang onboarding (o.onb)
  const engine = (k, extra) => { e = ctx.make(s.qOf ? s.qOf(q, k) : { ...q, sets: [k], n: k, need: k, rest: [0], capsize: 0 }, { ...ctx.o, onb: true, ...extra }); ctx.bind(e); return e; };
  const go = (k) => {
    stage = k; t = 0; nextAt = 0; st.demo(k === 2); st.keyOn('space', false);
    if (k === 2) engine(s.tryN, { auto: true, seed: 3 });
    else if (k === 3) engine(s.tryN, { teach: true, seed: 5 });
    else if (k === 3.5) engine(s.slowN, { seed: 7 + fails });
    else e = null;
  };
  const finish = (skipped) => { if (ended) return; ended = true; st.demo(false); st.onb(null); onbSave(key); ctx.done(skipped); };
  go(s.quick ? 2 : 1); // quick (boxing v5): vào thẳng xem mẫu
  return {
    step(dt) {
      t += dt; if (!e) return;
      if (stage === 2) { e.step(dt); if (s.quick && e.done >= s.tryN && !nextAt) nextAt = t + 0.4; st.keyOn('space', !!e.hold); if (!nextAt && e.done >= s.tryN) nextAt = t + 0.9; if (nextAt && t >= nextAt) go(3); }
      else if (stage === 3) { e.step(dt); if (!nextAt && e.done >= s.tryN) { say(s.tryOk || '✓ Giữ đúng rồi! Giờ 2 rep thật, chậm 50 %…'); nextAt = t + (s.quick ? 0.3 : 1.6); } if (nextAt && t >= nextAt) { if (s.quick) finish(false); else go(3.5); } }
      else if (stage === 3.5) {
        e.step(dt * 0.5);
        if (e.res) { if (e.res.ok || ++fails >= 2) { say(e.res.ok ? s.slowOk || '✓ Chuẩn nhịp rồi!' : 'Gần được rồi, vào tập thật cho quen nha', e.res.ok ? '#86efac' : '#fcd34d'); go(4); } else { say(s.slowAgain || 'Lệch chút, thử lại 2 rep chậm nha', '#fca5a5'); go(3.5); } }
      }
    },
    // Phím trong onboarding (Esc do index.js gọi skip()).
    key(k, down, raw) {
      if (stage === 1) { if (down && (k === 'space' || raw === 'Enter')) go(2); return true; }
      if (stage === 2) return true; // đang xem mẫu: không nhận phím
      if (stage === 4) { if (down && (k === 'space' || raw === 'Enter')) finish(false); else if (down && (raw === 'r' || raw === 'R')) go(2); return true; }
      if (!k || !(s.keys || ['space']).includes(k) || !e || (stage === 3 && nextAt)) return true;
      st.keyOn(k, down); (down ? e.down : e.up)(k); return true;
    },
    skip() { finish(true); },
    draw() {
      if (s.bare) return; // trạm tự vẽ (boxing v5: không chữ)
      const dots = Math.min(4, Math.floor(stage)), m = msg && t - msg.at < 2.6 ? msg : null;
      if (stage === 1) { const [a, b] = s.goal(q, n); st.onb({ dots, tag: '1 · MỤC TIÊU', title: a, sub: b, keys: [['Space', 'xem mẫu']] }); return; }
      if (stage === 4) { st.onb({ dots, tag: '4 · BẮT ĐẦU', title: s.start, msg: m, keys: [['Space', 'bắt đầu'], ['R', 'xem lại']] }); return; }
      if (stage === 2) { st.onb({ dots, tag: '2 · XEM MẪU', title: s.demo, sub: s.demoSub }); return; }
      if (stage === 3.5) { st.onb({ dots, tag: '3 · THỬ · chậm 50 %', title: s.slow, sub: s.slowSub, msg: m }); return; }
      const ts = e?.teachSt?.() || { st: 'run' };
      st.onb({ dots, tag: '3 · THỬ', title: nextAt ? s.tryOkTitle || '✓ Giữ đúng rồi!' : (s.ph[ts.st] || '').replace('{kl}', ts.kl || 'Space'), msg: m || (ts.msg ? { text: ts.msg, col: ts.msg.startsWith('✓') ? '#86efac' : '#fca5a5' } : null) });
    },
  };
}
