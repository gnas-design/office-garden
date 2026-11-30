// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🤖 Win đã thu (chỉ phía máy người xem): Win của chủ ruộng được Worker tính lười (chỉ khi chủ có lượt ghi), nên tóm tắt ruộng
// (GET /farm/map) vẫn ghi luống chín dù Win đã thu. Ruộng NGƯỜI KHÁC có Win thuê: Win thu ở mốc max(chín + F.BIN_HARVEST_DELAY (15 phút), bắt đầu thuê)
// — giống hệt Worker robotRun. Qua mốc đó (và mốc còn trong giờ thuê) thì hiện như đã thu: trống (dâu tây còn lứa thì lứa mới), không nhãn chín, không cho thu hộ.
// Trong 15 phút đầu sau khi chín: vẫn hiện chín và thu hộ được như cũ. Dùng đúng luật cây (F.settle / F.afterHarvest), không đổi dữ liệu, không request.
import * as F from './rules.js';

export function winSeen(b0, t, rob) {
  if (!rob || !b0?.o || !b0.c || F.isMerit(b0.c)) return b0; // Win không thu Cây Công Đức
  let b = b0;
  for (let guard = 0; guard < 16; guard++) { // dâu tây nhiều lứa: thu tiếp nếu lứa sau cũng đã chín đủ lâu; sâu nhiều ngày: bắt từng lần
    const s = F.settle(b, t, rob);
    if (s.x) return b;
    { // 🐛: Win bắt sâu ở mốc max(sâu nở + F.BIN_AID_DELAY, bắt đầu thuê), giống Worker; 15 phút đầu bạn bè vẫn thấy sâu và bắt giùm được.
      // Đã chín theo settle thuần thì settle xoá gb: xem sâu ngay trước mốc chín, bắt được (trước khi chín) thì giờ chín đổi ⇒ tính lại.
      const sb = s.r == null ? s : F.settle(b, Math.max(b.t, s.r - 1), rob);
      if (sb.gb) {
        const ct = Math.max(sb.gb + F.BIN_AID_DELAY, rob[0], b.t);
        if (ct <= rob[1] && ct <= t && (s.r == null || ct < s.r)) { const cp = F.catchPest(b, ct, rob); if (cp) { b = cp; continue; } }
      }
      if (s.r == null) return b;
    }
    const ht = Math.max(s.r + F.BIN_HARVEST_DELAY, rob[0]); // giống Worker: chín + 15 phút; chín trước khi thuê thì thu lúc bắt đầu thuê
    if (ht > rob[1] || ht > t) return b;
    if (F.keepOf(F.ageOf(s, ht)) <= 0) return b; // đã hư trước khi Win tới: Win không thu
    b = F.afterHarvest(s, ht);
    if (!b.c) return b;
  }
  return b;
}

// 💧 Win tưới (chỉ hiển thị, CS-20261114-05; sau 15 phút khô): Worker robotRun tưới khi đất khô đủ F.BIN_AID_DELAY (t ≥ w + 15 phút), −10 phút một lần
// (F.boostOf 'water') rồi đất ẩm R.wetMs (18 giờ). Trả mốc Win tưới gần nhất ≤ t trong giờ thuê: max(w + 15 phút, bắt đầu thuê), rồi mỗi 18 giờ + 15 phút. Không có: null.
export function winWaterAt(b, t, rob) {
  if (!rob || !b?.o || !b.c || !Number.isFinite(b.w)) return null;
  const P = F.R.wetMs + F.BIN_AID_DELAY;
  let at = Math.max(b.w + F.BIN_AID_DELAY, rob[0]);
  if (at > t || at >= rob[1]) return null;
  while (at + P <= t && at + P < rob[1]) at += P;
  return at;
}
