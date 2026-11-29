// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🦇 Píp chơi cùng; gym của.
// Dữ liệu + luật thuần (không DOM, không three) dùng chung: companion.js (màn Đồng hành loài 'bat'), season/bip.js (hoạt ảnh, vuốt ngoài văn phòng, Píp ở gym).
// Script kiểm Node: scripts/check-pip.mjs. 0 Convex, 0 relay: Đồng hành gửi Worker y như pet thường (play / stroke / graze / drink / bath, lô 60 s).

// Phản ứng khi bấm theo VÙNG (tai / cánh / bụng / chân; đầu dưới = cằm, lưng = cánh ôm): [tên tư thế của makeBip, chữ bay].
export const BAT_REACT = {
  tai: [['earflick', 'píp?']], cam: [['tilt', 'píp?']],
  canh: [['spread', '🦇'], ['hug', '💜']], lung: [['hug', '💜']],
  bung: [['giggle', 'hihi 💜'], ['flip', '🌀']], chan: [['hang', '🙃']],
};
// Tư thế theo việc: [chán, chải đúng (lim dim, cánh khép), chải sai (xoè cánh "khè"), thành công, vươn vai, ăn]. Thoải mái ≥ 90: treo ngược thay flop.
export const BAT_ANIM = ['hang', 'nap', 'hiss', 'flip', 'spread', 'eat'];
export const BAT_RELAX = 'hang', BAT_SULK = 'cover', BAT_JOY = 'spinjoy';
export const BAT_LABEL = 'Píp?';
export const BAT_SNACK = ['🍓', 'Dâu'];
// Ẩm thực của Píp: món 'grass' (act graze, thanh 🌿 của Worker) hiện thành 🍯 Mật hoa; nước là 💧.
export const BAT_FOOD = { grass: ['🍯', 'Mật hoa', 'thè lưỡi liếm, mắt sáng'], water: ['💧', 'Nước'] };
// Chải: thích đỉnh đầu / cằm / lưng lông; ghét cánh màng (không có lông) và chân.
export const BAT_ZONES = { good: ['tai', 'cam', 'lung'], bad: ['canh', 'chan'] };
export const BAT_ZONE_NAME = { tai: 'đỉnh đầu', cam: 'cằm', lung: 'lưng lông', canh: 'cánh màng', bung: 'bụng', chan: 'chân' };
export const BAT_BATH = { icon: '💦', label: 'Sà hồ', sub: 'sà mặt hồ uống', done: 'Xong', doneSub: 'về lại hang', hint: (n) => `💦 ${n} sà xuống mặt hồ, bấm 💦 Té nước cho vui`, end: (n) => `${n} sà hồ xong, mát rượi` };

// Vùng của một khối trên mô hình Píp (userData.zone do makeBip gắn) + độ cao tương đối v (0 đáy → 1 đỉnh khối) + mặt trước (z > 0).
export function batZone(meshZone, v = 0.5, front = true) {
  if (meshZone === 'ear') return 'tai';
  if (meshZone === 'wing') return 'canh';
  if (meshZone === 'feet') return 'chan';
  if (meshZone === 'head') return v > 0.55 ? 'tai' : 'cam';
  if (meshZone === 'body') return front ? (v > 0.62 ? 'cam' : 'bung') : 'lung';
  return null;
}
export const batPart = (zone) => (zone === 'tai' || zone === 'cam' ? 'head' : zone === 'chan' ? 'tail' : 'body');

// ---------- Píp ở gym: phản ứng suy từ sự kiện trạm trên máy mình, không đổi điểm / luật ----------
// Chữ chấm trạm (opts.say của gym/index.js) → loại: 'perfect' | 'ok' | 'miss' | null (bỏ qua chữ trung tính).
const MISS_RE = /^(miss|trượt|nhầm|hụt|sớm quá|nhấn muộn|buông|trúng bao|lỡ|lệch|chưa|quên|run|khoá|đứng nước|chuột rút|sai)/i;
export function cheerKind(text) {
  const s = String(text ?? '').trim(); if (!s) return null;
  if (/^(perfect|hoàn hảo|chuẩn!|k\.o|finish|strike)/i.test(s) || /PERFECT/.test(s)) return 'perfect';
  if (MISS_RE.test(s)) return 'miss';
  if (/^(good|great|tốt|đúng|né!|mạnh|đòn mạnh|\+\d+ lon)/i.test(s)) return 'ok'; // Đá đổ chai: STRIKE! / +n lon
  return null;
}
// Bộ đếm phản ứng: 3 lần trượt liền → che mắt; đúng / perfect xoá chuỗi trượt. Hết lượt: 'pass' (bay vòng 💜✨) | 'fail' (xoa đầu).
export function createCheer() {
  let miss = 0;
  return {
    push(kind) {
      if (kind === 'miss') { miss++; if (miss >= 3) { miss = 0; return 'cover'; } return 'sad'; }
      if (kind === 'perfect') { miss = 0; return 'flip'; }
      if (kind === 'ok') { miss = 0; return 'flap'; }
      if (kind === 'pass') { miss = 0; return 'loop'; }
      if (kind === 'fail') { miss = 0; return 'pat'; }
      return null;
    },
    get missRun() { return miss; },
  };
}
// Máy người khác: suy phản ứng Píp của chủ từ `act` trạm đã có (đã qua ACT_OK ở main.js). Không thêm tin.
export function remoteCheer(act) {
  if (typeof act !== 'string') return null;
  if (/(^|:)(ko|p)$|fin:p|^box:c:/.test(act)) return 'flip';
  if (/cramp|kick|tread|cough|hit|crash/.test(act)) return 'sad';
  return 'flap';
}
// Thời lượng (giây) mỗi phản ứng / tư thế của Píp (makeBip.play). Ngoài văn phòng chỉ 'stroke' (xoay một vòng).
export const BAT_POSE_S = { earflick: 0.6, tilt: 0.6, spread: 0.9, hug: 1.0, giggle: 0.8, flip: 0.7, hang: 1.2, nap: 1.0, hiss: 0.6, eat: 1.4, lick: 1.0, cover: 1.0, spinjoy: 1.2, stroke: 0.6, startle: 0.6, swoop: 1.2,
  flap: 0.3, sad: 1.0, loop: 1.8, pat: 1.6, bounce: 0.6, yawn: 1.2, turn: 0.8 };
