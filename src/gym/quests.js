// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Dạng quest của Gym có giáo án (7 loại trạm; yoga tách thành game riêng): tên, bộ máy, máy ngồi, tham số; điều kiện Đạt / Fail nằm trong bộ máy
// (engines/*: run, rep, row, bike, box, seq, dive), mỗi loại trạm nạp chunk riêng src/gym/st/<trạm>.js khi ngồi vào máy.
// Thiết kế: + 13 (v2). eng: g = thước giữ / nhả, l = luân phiên, n = boxing (v5 từ 01/11: engines/box4.js; trường bpm / clusters / level / pass / dodge / counter chỉ bộ máy nốt rơi cũ engines/box.js đọc), d = nhảy cầu, s = dãy phím + Space.
// Số dạng: chạy 4 · tạ 5 · chân 4 · boxing 6 · bơi 8 · xe đạp 3 · chèo 3. Loại > 3 dạng xoay sốNgày mod số dạng (questOf); seat: tư thế ghế (pose) của máy làm được dạng đó.
export const TYPE = {
  run: { icon: '🏃', name: 'Máy chạy', g: 0 }, bike: { icon: '🚴', name: 'Xe đạp', g: 0 }, row: { icon: '🚣', name: 'Máy chèo', g: 0 },
  lift: { icon: '🏋️', name: 'Tạ thân trên', g: 1 }, legs: { icon: '🦵', name: 'Chân', g: 1 }, box: { icon: '🥊', name: 'Boxing', g: 2 },
  swim: { icon: '🏊', name: 'Bơi', g: 3 },
};
// Tên khác dev A có thể dùng trong state.js -> khoá của B.
const ALIAS = { cycle: 'bike', bicycle: 'bike', rowing: 'row', bench: 'lift', upper: 'lift', weights: 'lift', leg: 'legs', bag: 'box', punch: 'box', boxing: 'box', pool: 'swim', dive: 'swim', treadmill: 'run' };
export const normType = (t) => (TYPE[t] ? t : ALIAS[t] || t);

export const QUESTS = {
  run: [
    { name: 'Giữ nhịp 75 s', sec: 75, eng: 'g', seat: ['run'], mode: 'pace' },
    { name: 'Chạy địa hình 90 s', sec: 90, eng: 'g', seat: ['run'], mode: 'trail' },
    { name: 'Nước rút ngắt quãng 80 s', sec: 80, eng: 'g', seat: ['run'], mode: 'hiit' },
    { name: 'Chạy theo nhạc 82 s', sec: 82, eng: 'g', seat: ['run'], mode: 'music' },
  ],
  // Tạ v2: 5 dạng xoay mod 5; mọi dạng có rep cuối thử thách (gồng 10 lần / 3 s = REP VÀNG). Đĩa tạ thêm theo hiệp (drop set: tháo dần).
  lift: [
    { name: 'Cổ điển 8 × 3', sec: 100, eng: 'g', seat: ['lift'], mode: 'rep', sets: [8, 8, 8], top: [0.7], per: [2], hold: 0, need: 20 },
    { name: 'Tempo đổi 8 × 3', sec: 120, eng: 'g', seat: ['lift'], mode: 'rep', sets: [8, 8, 8], tempo: ['slow', 'norm', 'fast'], need: 20 },
    { name: 'Tạ đơn hai tay 10 × 2', sec: 100, eng: 'g', seat: ['lift'], mode: 'rep', sets: [20, 20], top: [0.6], per: [1.9], hold: 0, side: 1, dumb: 1, need: 34 },
    { name: 'Drop set 8 + 8 + 8', sec: 75, eng: 'g', seat: ['lift'], mode: 'rep', sets: [8, 8, 8], top: [0.9, 0.7, 0.5], per: [2.4, 2, 1.6], rest: [2.5, 2.5], hold: 0, drop: 1, need: 20 },
    { name: 'Giữ đỉnh + gồng 6 × 3', sec: 110, eng: 'g', seat: ['lift'], mode: 'hold2', sets: [6, 6, 6], top: [0.7], per: [4.4], hold: 2, need: 15 },
  ],
  row: [
    { name: 'Nhịp đều 20 nhát', sec: 65, eng: 'g', seat: ['row'], mode: 'stroke', n: 20, need: 16 },
    { name: 'Thuyền rồng 30 nhát', sec: 75, eng: 'g', seat: ['row'], mode: 'stroke', n: 30, need: 24, drum: 1, capsize: 5 },
    { name: 'Nước rút 500 m', sec: 95, eng: 'g', seat: ['row'], mode: 'rowrace', n: 20, need: 15, dist: 500 }, // 01/11: chơi bằng thanh như nhịp đều (20 nhát, cần 15); bộ máy đua bóng ma cũ engines/row.js chỉ còn cho script kiểm
  ],
  legs: [
    // Chân ("nhanh quá"): nhịp chậm hơn ~30 % + cửa sổ chấm rộng hơn 30 % (tol).
    { name: 'Đạp chân 20 lần', sec: 100, eng: 'g', seat: ['legpress'], mode: 'rep', sets: [7, 7, 6], top: [1.0], per: [2.6], hold: 0, need: 17, lock: 1, tol: 1.3 }, // 30 → 20 lần (cần 17 ≈ tỉ lệ cũ 25 / 30)
    { name: 'Squat giữ đỉnh 6 × 3', sec: 135, eng: 'g', seat: ['squat'], mode: 'rep', sets: [6, 6, 6], top: [1.0], per: [4.8], hold: 2, need: 15, tol: 1.3 },
    { name: 'Đá đùi từng chân', sec: 125, eng: 'g', seat: ['legext'], mode: 'rep', sets: [16, 16], top: [0.8], per: [3.1], hold: 1, need: 26, side: 1, tol: 1.3 },
    { name: 'Squat nhảy 8 × 3', sec: 110, eng: 'g', seat: ['squat'], mode: 'jump', sets: [8, 8, 8], top: [0.5], per: [3.1], need: 19, tol: 1.3 },
    // Leg Day (thiết kế 19.8 Ⓐ): ĐÁ ĐỔ CHAI bằng chuột ở máy đá đùi, chỉ ngày Leg Day (legDayOnly: ngày thường bốc trong 4 dạng trên).
    { name: 'Đá đổ chai', sec: 90, eng: 'g', seat: ['legext'], mode: 'kick', balls: 5, needCans: 6, legDayOnly: 1 },
  ],
  bike: [
    { name: 'Đạp đều 60 s', sec: 60, eng: 'l', seat: ['cycle'], mode: 'cadence' },
    { name: 'Leo đèo 90 s', sec: 90, eng: 'l', seat: ['cycle'], mode: 'climb' },
    { name: 'Đua bóng ma 1 km', sec: 60, eng: 'l', seat: ['cycle'], mode: 'ghost' },
  ],
  // 8 dạng bơi: xoay sốNgày mod 8 (questOf), Leg Day ép dạng 2 Ếch. Bộ máy S (engines/seq.js); BPM = BPM bản nhạc (swimMusic.js).
  swim: [
    { name: 'Tự do', sec: 85, eng: 's', seat: ['dive'], style: 'free', n: 16, bpm: 124, turn: 'flip' },
    { name: 'Ếch', sec: 90, eng: 's', seat: ['dive'], style: 'frog', n: 14, bpm: 120, turn: 'touch' },
    { name: 'Bướm', sec: 50, eng: 's', seat: ['dive'], style: 'fly', n: 12, bpm: 130, turn: 'touch', missMax: 3 },
    { name: 'Nước rút 50 m', sec: 50, eng: 's', seat: ['dive'], style: 'free', n: 12, bpm: 136, turn: 'flip', missMax: 3, len: [6, 9], v: 1.2, sprint: 1, sbar: 6, srest: 1 }, // 6–9 phím như mọi kiểu, ô 6 phách
    { name: 'Hỗn hợp cá nhân', sec: 90, eng: 's', seat: ['dive'], n: 16, legs: [{ style: 'fly', bpm: 130, n: 4 }, { style: 'back', bpm: 126, n: 4 }, { style: 'frog', bpm: 120, n: 4 }, { style: 'free', bpm: 124, n: 4 }] },
    { name: 'Tiếp sức đua bóng ma', sec: 85, eng: 's', seat: ['dive'], n: 16, ghost: 1, legs: [{ style: 'free', bpm: 124, n: 4 }, { style: 'frog', bpm: 120, n: 4 }, { style: 'fly', bpm: 130, n: 4 }, { style: 'free', bpm: 124, n: 4 }] },
    { name: 'Bơi đêm đèn mờ', sec: 65, eng: 's', seat: ['dive'], n: 12, missMax: 5, fade: 1.5, night: 1, joinTurn: 'deep', legs: [{ style: 'back', bpm: 122, n: 4 }, { style: 'free', bpm: 122, n: 4 }] },
    { name: 'Nhảy cầu chấm điểm', sec: 20, eng: 'd', seat: ['board'] },
  ],
  // Boxing v5 "một hàng phím": 6 dạng xoay mod 6, cùng bộ máy engines/box4.js 10 vòng, đạt 7 / 10 (rounds / need4 nếu muốn đổi).
  // mode: basic nhiều H · hook nhiều J móc · counter dãy dài có 2 ô né · speed +2,5 BPM mỗi vòng · ghost đua điểm bóng ma · boss bao có máu.
  box: [
    { name: 'Cơ bản 1-2', sec: 75, eng: 'n', seat: ['box'], mode: 'basic', bpm: 100, clusters: 28, dodge: 4, pass: 0.75 },
    { name: 'Móc và đá', sec: 75, eng: 'n', seat: ['box'], mode: 'hook', bpm: 108, clusters: 26, level: 2, pass: 0.75 },
    { name: 'Né và phản đòn', sec: 75, eng: 'n', seat: ['box'], mode: 'counter', bpm: 104, clusters: 24, counter: 8, pass: 0.75 },
    { name: 'Tốc độ', sec: 75, eng: 'n', seat: ['box'], mode: 'speed', bpm: 110, clusters: 30, pass: 0.7 },
    { name: 'Đấu bóng ma', sec: 75, eng: 'n', seat: ['box'], mode: 'ghost', bpm: 120, clusters: 30, ghost: 1, pass: 0.75 },
    { name: 'Boss bao cát', sec: 80, eng: 'n', seat: ['box'], mode: 'boss', bpm: 120, pass: 0.75 },
  ],
};
// plan (todayPlan) có thì loại có hơn 3 dạng (chạy 4, tạ 5, chân 4, boxing 6, bơi 8) chọn theo sốNgày mod số dạng; Leg Day giữ đúng dạng giáo án
// (chạy địa hình, bơi ếch = dạng 1, convex/lib/gymcore.js); loại 3 dạng giữ variant của state.js. Máy chủ không đổi (chỉ bốc loại trạm + variant 0..2).
const LEG_FIXED = { run: 1, bike: 1, swim: 1, legs: 4 }; // legs 4 = Đá đổ chai (19.8 Ⓐ)
export const questOf = (st, plan) => {
  const t = normType(st.type), list = QUESTS[t]; if (!list) return null;
  const v = list.length > 3 && plan?.dayNo != null ? (plan.legDay && LEG_FIXED[t] != null ? LEG_FIXED[t] : plan.dayNo % list.filter((x) => !x.legDayOnly).length) : typeof st.variant === 'number' ? st.variant % list.length : Math.max(0, list.findIndex((q) => q.name === st.variant));
  return { ...list[v], type: t, v };
};
// Máy (pose ghế) thuộc loại trạm nào: dùng để biết ngồi vào máy nào thì hỏi "Làm nhiệm vụ".
export const typeOfPose = (pose) => Object.keys(QUESTS).find((t) => QUESTS[t].some((q) => q.seat.includes(pose))) || null;
export const fmtSec = (s) => (s >= 90 ? `~${Math.floor(s / 60)} phút ${s % 60 ? String(s % 60).padStart(2, '0') : ''}`.trim() : `${s} s`);
