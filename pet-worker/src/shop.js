// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Cửa hàng mùa của Vườn Pet: Halloween (hw) + Noel (xm). Cửa hàng Halloween (brief, điều kiện bảo mật). Giá do Worker giữ, không tin máy khách.
// Món đội: bảng items (slot 'head', qty 1, theo chủ), đang đội = pets.look.wear.head. Kẹo dùng ngay, không vào kho.
// Hết mùa: buy / candy bị chặn; món đã mua vẫn đội / tháo được.
import { vnDay } from './time.js';

export const HW_SEASON = { from: '10-30', to: '11-02' }; // ngày giờ VN 'MM-DD', tính cả hai đầu (30/10 00:00 → 02/11 23:59:59), năm theo now
// Danh mục là DỮ LIỆU (brief, theo ảnh): đổi món chỉ sửa bảng này (tên / emoji / mesh ở client theo cùng id).
// who: tab bán món. Món người và món pet là 2 vật phẩm riêng: người 'hw-<id>' (items slot 'avatar'), pet 'hw:<id>' (slot 'head').
// Nguồn duy nhất: convex/people.js (lọc avatar.hat) và client import bảng này; đổi món thì deploy lại Worker + Convex + client.
export const HW_ITEMS = {
  pumpkin: { price: 60, who: ['human', 'pet'] }, // giá: nguồn sự thật
  nonla: { price: 60, who: ['human', 'pet'] },
  witch: { price: 0, who: ['human', 'pet'] }, // (đính chính qua Aha): giá 0, vẫn phải vào cửa hàng bấm Lấy mới có trong kho (ai không có 🪷 vẫn có mũ)
  mouse: { price: 100, who: ['human', 'pet'] },
  ghost: { price: 100, who: ['human', 'pet'] },
  bucket: { price: 120, who: ['human', 'pet'] },
  catear: { price: 160, who: ['human', 'pet'] },
  buffalo: { price: 240, who: ['human', 'pet'] },
  horse: { price: 240, who: ['human', 'pet'] }, // thiết kế 8.5: trâu + ngựa trùm đầu, loài khó thì client vẽ bản rút gọn / ẩn
  candy: { price: 40, who: ['pet'], food: true, vui: 6, perDay: 2 }, // 2 túi / pet / ngày VN, không là chăm, ngoài trần 3 snack
};
const pick = (who, pre, slot) => Object.fromEntries(Object.entries(HW_ITEMS).filter(([, x]) => x.who.includes(who)).map(([id, x]) => [pre + id, x.food ? x : { slot, price: x.price }]));
export const HW_PET = pick('pet', 'hw:', 'head');
// Tab Người: Worker chỉ bán (op 'buy'), đội cho người do client + Convex làm.
export const HW_AVATAR = pick('human', 'hw-', 'avatar');
export const HW_SHOP = { ...HW_PET, ...HW_AVATAR };
export const SLOTS = ['head', 'aura']; // slot đội cho pet; look.wear giữ dạng nhiều slot (head / aura; neck / face / back sau này)

export const hwOpen = (now) => { const md = vnDay(now).slice(5); return md >= HW_SEASON.from && md <= HW_SEASON.to; };

// ---------- Noel: 20 bộ trang phục người (brief, ----------
// Món 'xm-<id>', slot 'avatar' (bảng items có sẵn, D1 không đổi schema). Mặc / cởi do client + Convex (avatar.outfit), như mũ Halloween.
// 25 bộ (bộ 21 Hầu gái Noel thêm 03/11; bộ 22–25 nam bản đôi thêm 04/11). Mở bán từ ngày lên shop tới 31/12 giờ VN, tính cả hai đầu (vận hành chỉnh `from` đúng ngày deploy nếu lệch). Giá.
export const XM_SEASON = { from: '11-14', to: '12-31' };
// cap = số suất cả công ty: 100 → 12, 160 → 8, 240 → 6, 360 → 4, Hầu gái 1 (độc bản); null = không giới hạn (bộ miễn phí). Tổng 171 suất (147 + 24 của 4 bộ nam).
export const XM_ITEMS = {
  aolen: { price: 0, cap: null }, khansoc: { price: 100, cap: 12 }, pyjama: { price: 100, cap: 12 }, aophao: { price: 100, cap: 12 }, hopxuong: { price: 100, cap: 12 },
  yeutinh: { price: 160, cap: 8 }, banhgung: { price: 160, cap: 8 }, hopqua: { price: 160, cap: 8 }, caythong: { price: 240, cap: 6 }, tuanloc: { price: 240, cap: 6 },
  onggia: { price: 360, cap: 4 }, bagia: { price: 360, cap: 4 }, vaynoel: { price: 240, cap: 6 }, damnhung: { price: 240, cap: 6 }, congchua: { price: 360, cap: 4 },
  thienthan: { price: 240, cap: 6 }, mangto: { price: 160, cap: 8 }, truotbang: { price: 160, cap: 8 }, vestdo: { price: 160, cap: 8 }, daxam: { price: 160, cap: 8 },
  haugai: { price: 1500, cap: 1 }, // bộ 21 Hầu gái Noel ("siêu cao"). Bảng giá nâng 03/11 theo số ví thật: ví trung vị ~200 🪷, thu ~30 🪷/ngày, mùa 48 ngày (~1.440 🪷) nên 1.500 là mục tiêu dài hơi; tổng 21 bộ 5.300
  // 💞 4 bộ nam "bản đôi": cùng giá / suất với bộ nữ đôi (Công chúa tuyết, Thiên thần, Đồ trượt băng, Đầm nhung xanh). Tổng 25 bộ, 171 suất.
  hoangtu: { price: 360, cap: 4 }, thiensu: { price: 240, cap: 6 }, truotnam: { price: 160, cap: 8 }, vestnhung: { price: 240, cap: 6 },
};
export const XM_AVATAR = Object.fromEntries(Object.entries(XM_ITEMS).map(([id, x]) => [`xm-${id}`, { slot: 'avatar', price: x.price, cap: x.cap }]));
export const xmOpen = (now) => { const md = vnDay(now).slice(5); return md >= XM_SEASON.from && md <= XM_SEASON.to; };

// ---------- ✨ Aura pet thường: bán QUANH NĂM, 5 món 'au:' ----------
// aura MẶC ĐỊNH TẮT; bậc 1 Mầm thành món 'au:mam' giá 0 (chủ vào tab Aura bấm "Nhận miễn phí", không trừ ví, không ghi sổ). Pet chưa đeo món nào: không aura.
// Món của NGƯỜI MUA (items slot 'aura', như mũ pet), đang đeo = pets.look.wear.aura (+ màu look.wear.auraC 0–5). need = phải có món bậc ngay dưới (mua lần lượt, mã 'thu-tu'); không cần cấp pet.
// Giá. Cả bộ 2.000 🪷. Ai đã mua 'au:lap' trước 05/11 (chưa có 'au:mam') vẫn giữ / đeo được: need chỉ kiểm lúc mua.
export const AU_ITEMS = {
  'au:mam': { slot: 'aura', price: 0, tier: 1 }, // ① Mầm (nhận miễn phí)
  'au:lap': { slot: 'aura', price: 150, tier: 2, need: 'au:mam' }, // ② Lấp lánh
  'au:ruc': { slot: 'aura', price: 300, tier: 3, need: 'au:lap' }, // ③ Rực
  'au:huyen': { slot: 'aura', price: 550, tier: 4, need: 'au:ruc' }, // ④ Huyền ảo
  'au:than': { slot: 'aura', price: 1000, tier: 5, need: 'au:huyen' }, // ⑤ Huyền thoại
};
export const AU_COLORS = 6; // look.wear.auraC: 0 Lam ngọc · 1 Hồng đào · 2 Hổ phách · 3 Ngọc bích · 4 Tím mộng · 5 Đỏ son (client src/pet/aura.js); thiếu = màu theo kiểu pet

// Bảng tra chung của POST /shop (mọi mùa + aura) + id hợp lệ của avatar.outfit (Convex). Mùa sau (Tết...): thêm bảng rồi gộp vào hai chỗ dưới + SEASONS.
export const SHOP = { ...HW_SHOP, ...XM_AVATAR, ...AU_ITEMS };
export const OUTFIT_IDS = Object.keys(XM_AVATAR);
// Kiểm mùa theo tiền tố id: 'hw-' / 'hw:' theo hwOpen, 'xm-' theo xmOpen, 'au:' luôn mở (bán quanh năm). Id khác: đóng.
const SEASONS = [[/^hw[-:]/, hwOpen], [/^xm-/, xmOpen], [/^au:/, () => true]];
export const itemOpen = (id, now) => { const s = SEASONS.find(([re]) => re.test(String(id))); return !!s && s[1](now); };
