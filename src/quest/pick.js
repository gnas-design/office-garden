// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 📋 Nhiệm vụ hằng ngày.
// Module THUẦN dùng chung cho máy khách (bảng nhiệm vụ) và Worker pet (POST /quest/claim): cùng ngày VN ⇒ cùng 7 việc cho mọi người, không lệch.
// Không đọc giờ máy, không lưu gì: mọi thứ tính lại từ chuỗi ngày 'YYYY-MM-DD' (giờ VN). Luật "không lặp 2 ngày trước" tính lại bằng chính hàm này
// từ ngày gốc ORIGIN (vòng lặp, cache theo ngày), nên đổi danh sách `ready` (thêm việc M ở đợt sau) là đổi luôn lịch sử: chấp nhận, vẫn tất định.

export const REWARD = 200; // 🪷 một lần / ngày, chỉ khi xong đủ 7/7
export const COUNT = 7;
export const ORIGIN = '2026-11-17'; // ngày gốc của luật không lặp: ngày trước đó không có lịch sử
export const TRIES = 200; // số lần xáo lại mỗi bậc nới luật

// cat: game | pet | farm | social | den. d: độ khó 1–3. home: cần có ruộng riêng (🏡). src: W (Worker / D1) | C (Convex) | M (bộ đếm mới, chưa làm).
// ready: đã đếm được (đợt 1 = 21 việc W + C). need: số cần đạt (thanh tiến độ hiện "n/need"). go: nút "Đi tới" (ui.js đổi thành nút có sẵn).
// how: MỘT câu NGẮN (≤ ~45 ký tự, "viết gọn hơn nhưng vẫn dễ hiểu") hiện ngay dưới tên: làm gì, của mình hay đồng nghiệp, thắng / thua / mua / bán. *chữ* = in đậm.
// tip: chi tiết dài / dễ hiểu nhầm (điều kiện phụ, động tác), chỉ hiện khi bấm vào câu `how` (ⓘ) hoặc rê chuột (title), không nhồi vào câu chính.
// Mỗi câu khớp ĐÚNG luật đếm ở code (pet-worker/src/quest.js, convex/lib/questcore.js); đổi luật đếm thì sửa câu này cùng lúc. Việc M (chưa đếm) viết theo thiết kế, chốt khi làm bộ đếm.
const Q = (id, icon, name, cat, d, src, need, how, tip, go = null, home = false) => ({ id, icon, name, cat, d, src, ready: src !== 'M', need, how, tip, go, home });
export const QUESTS = [
  Q(1, '🐍', 'Rắn ngàn điểm', 'game', 2, 'M', 1, 'Chơi 1 ván Rắn đạt từ *1.000 điểm*', 'Rắn Công Sở (nút 🐍 Rắn).', 'snake'),
  Q(2, '🥊', 'Lên võ đài', 'game', 1, 'C', 1, 'Đánh xong 1 trận Võ đài (*thắng thua đều được*)', 'Đấu máy hay đấu người đều tính.', 'ring'),
  Q(3, '🏆', 'Chiến thắng võ đài', 'game', 2, 'C', 1, '*THẮNG* 1 trận Võ đài', 'Đấu máy hay đấu người đều được.', 'ring'),
  Q(4, '💎', 'Phú hộ tập sự', 'game', 2, 'C', 1, 'Chơi xong 1 ván Splendor với *người thật*', 'Thua cũng tính. Đấu với bot thì không tính; bỏ ván trước vòng 3 cũng không.', 'splendor'),
  Q(5, '💎', 'Phú hộ thắng ván', 'game', 3, 'C', 1, '*THẮNG* 1 ván Splendor với người thật', 'Phải về hạng nhất. Đấu với bot không tính.', 'splendor'),
  Q(6, '♟️', 'Kỳ thủ', 'game', 2, 'C', 1, '*THẮNG* 1 ván cờ vua, cờ tướng hoặc caro', 'Đấu máy hay đấu người đều được. Ván không đi lại, không xem gợi ý, đủ số nước; hòa hoặc thua không tính.', 'co'),
  Q(7, '🏋️', 'Điểm danh Gym', 'game', 2, 'C', 1, 'Tập đạt *3 trong 5 trạm* Gym hôm nay', 'Thanh ⚡ ở Gym đủ 60% là xong.', 'gym'),
  Q(8, '🏊', 'Kình ngư', 'game', 2, 'M', 1, 'Chơi xong 1 lượt trạm *Bơi* ở Gym', 'Bấm phím theo nhịp tới hết bài.', 'pool'),
  Q(9, '👑', 'Đánh Boss PERFECT ×10', 'game', 3, 'M', 1, 'Đánh Boss: *10 cú HOÀN HẢO* liền nhau', 'Ở góc Yoga (Gym), trong 1 lượt nhảy. Chỉ thứ Ba và thứ Sáu.', 'gym'),
  Q(10, '📸', 'Tự sướng', 'game', 1, 'C', 1, 'Chụp ảnh rồi *Treo lên tường*', 'Photobooth: bấm 🖼️ Treo lên tường. Chỉ Lưu về máy thì không tính.', 'booth'),
  Q(11, '🌟', 'Giọng vàng ≥ 90', 'game', 2, 'W', 1, 'Hát hết 1 bài Karaoke đạt *90 điểm*', 'Ở phòng Karaoke VIP, phải hát từ 80% bài trở lên.', 'kara'),
  Q(12, '💃', 'Quẩy cùng ca sĩ', 'game', 1, 'M', 1, '*Nhảy* 30 giây trong phòng Karaoke', 'Bấm 💃 Nhảy trong Karaoke VIP, nhảy liền 30 giây.', 'kara'),
  Q(13, '🍖', 'Bữa ngon cho bé', 'pet', 1, 'W', 1, 'Cho *pet của mình* ăn 1 lần', 'Pet đang no thì chưa cho ăn được, chờ pet đói.', 'pets'),
  Q(14, '🤗', 'Vuốt ve', 'pet', 1, 'W', 1, '*Chải lông* pet của mình 1 lần', 'Bấm Chải, kéo chuột trên lông tới đầy thanh. Mỗi pet chải lại được sau khoảng 7 giờ.', 'pets'),
  Q(15, '💩', 'Chiến binh dọn phân', 'pet', 2, 'W', 5, 'Dọn *5 cục phân* (pet nào cũng được)', 'Pet của mình hay của người khác đều tính.', 'pets'),
  Q(16, '🧹', 'Lao công gương mẫu', 'pet', 3, 'W', 10, 'Dọn *10 cục phân* (pet nào cũng được)', 'Pet của mình hay của người khác đều tính.', 'pets'),
  Q(17, '🤝', 'Dọn giùm hàng xóm', 'pet', 2, 'W', 3, 'Dọn 3 cục phân của pet *người khác*', 'Tự bấm dọn cục mới (dưới 3 giờ). Dọn chung theo nhóm không tính.', 'pets'),
  Q(18, '🤲', 'Chăm pet hàng xóm', 'pet', 1, 'W', 1, '*Chăm* 1 lần pet của đồng nghiệp', 'Cho ăn, cho uống, dọn phân, chải lông hoặc chơi đều được.', 'pets'),
  Q(19, '🌱', 'Gieo mầm', 'farm', 2, 'M', 4, '*Gieo hạt* 4 luống ở ruộng của mình', '', 'farm', true),
  Q(20, '🧺', 'Mùa gặt', 'farm', 2, 'M', 4, '*Thu hoạch* 4 luống ở ruộng của mình', 'Luống phải đã chín.', 'farm', true),
  Q(21, '🌈', 'Vườn đa sắc', 'farm', 2, 'W', 3, 'Ruộng của mình có *3 loại cây* khác nhau', 'Cùng lúc có cây (đang lớn hoặc đã chín) của 3 loại; không cần gieo hôm nay.', 'farm', true),
  Q(22, '🛒', 'Đi chợ phiên', 'farm', 1, 'W', 1, '*BÁN* nông sản hoặc phân ở Chợ phiên (mua không tính)', 'Phân pet bán từ 4 phân.', 'farm'),
  Q(23, '🚿', 'Tưới hộ', 'farm', 1, 'W', 1, '*Tưới giùm* ruộng đồng nghiệp đang khô', 'Ghé ruộng họ, bấm 💧 Tưới giùm. Ruộng không khô thì không tưới được.', 'farm'),
  Q(24, '🧺', 'Thu hộ', 'farm', 1, 'W', 1, '*Hái giùm* 1 luống chín của đồng nghiệp', 'Bạn cần có ruộng riêng.', 'farm', true),
  Q(25, '👋', 'Chào đồng nghiệp', 'social', 1, 'C', 1, 'Gửi 1 *tin chat* ở văn phòng', 'Chữ hoặc emoji đều được. Nhấn Enter để mở khung chat.', 'chat'),
  Q(26, '🤗', 'Ôm một đồng nghiệp', 'social', 1, 'C', 1, '*Ôm* 1 đồng nghiệp đang online', 'Bấm vào họ → 🤗 Ôm, họ đồng ý mới tính (hoặc bạn nhận lời ôm của họ).', 'hug'),
  Q(27, '🍃', 'Lá của ngày', 'den', 1, 'M', 1, 'Nhặt *lá của ngày* ở Đảo Đền', 'Ở Chính Đài, gốc cây bồ đề.', 'den'),
  Q(28, '📜', 'Xin quẻ', 'den', 1, 'M', 1, '*Gieo 1 quẻ* ở Đảo Đền', 'Ở Chính Đài, trước Đền An Lành.', 'den'),
  Q(29, '🥣', 'Tắm âm thanh', 'den', 1, 'M', 1, 'Nghe *bát xướng* 2 phút ở Đảo Đền', 'Nghe liền 2 phút, ở bãi cỏ phía đông.', 'den'),
  Q(30, '🙏', 'Tạ ơn Thầy', 'den', 1, 'C', 1, '*Cảm ơn Thầy* xem ở Am Bình An', 'Bấm 🙏 Cảm ơn thầy và gửi lời cảm ơn (Đảo Đền).', 'den'),
];
export const BY_ID = new Map(QUESTS.map((q) => [q.id, q]));
export const READY = QUESTS.filter((q) => q.ready).map((q) => q.id);

const GYM = [7, 8, 9], BOSS = 9, PAIRS = [[2, 3], [4, 5], [15, 16], [11, 12]]; // [11, 12]: tối đa 1 việc karaoke
export const NO_FARM_SUB = [23, 18, 14, 25]; // người chưa có ruộng: việc 🏡 thay lần lượt bằng việc đầu tiên chưa có trong bộ

// ---------- Ngày VN ----------
const DAY_MS = 86_400_000;
const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
export const weekday = (day) => new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = Chủ nhật, 2 = thứ Ba, 5 = thứ Sáu
export const vnDayOf = (ms) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);
export const mondayOf = (day) => addDays(day, -((weekday(day) + 6) % 7));
export const isBossDay = (day) => { const w = weekday(day); return w === 2 || w === 5; };

// ---------- Ngẫu nhiên tất định ----------
export function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
export function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle(arr, seed) {
  const a = arr.slice(), r = mulberry32(fnv1a(seed));
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Ngày có việc Đền trong tuần (thứ Hai → Chủ nhật): thứ Hai + băm(thứ Hai) % 7.
export const denDayOf = (day) => { const m = mondayOf(day); return addDays(m, fnv1a(m) % 7); };

// ---------- Bốc ----------
// Ô Gym: thứ Ba / thứ Sáu là 👑 Boss (#9); ngày khác 1 trong #7 / #8. Việc chưa sẵn sàng thì lùi về #7 (đợt 1: luôn #7).
function gymOf(day, ready) {
  if (isBossDay(day)) return ready.has(BOSS) ? BOSS : 7;
  const pool = [7, 8].filter((id) => ready.has(id));
  return pool.length ? pool[fnv1a(`${day}:gym`) % pool.length] : 7;
}
function denOf(day, ready) {
  if (denDayOf(day) !== day) return null;
  const pool = QUESTS.filter((q) => q.cat === 'den' && ready.has(q.id)).map((q) => q.id);
  return pool.length ? pool[fnv1a(`${day}:den`) % pool.length] : null;
}
// Ô Gym và ô Đền là ô cố định: luật "không lặp 2 ngày trước" không áp (Đền Chủ nhật tuần này + thứ Hai tuần sau có thể liền nhau).
// Bậc nới luật (bí thì nới dần): 0 đủ luật · 1 chỉ tránh hôm qua · 2 bỏ luật không lặp · 3 bỏ tổng độ khó · 4 chỉ còn không trùng / không ghép cặp.
const LEVELS = [{ back: 2, diff: true, mix: true }, { back: 1, diff: true, mix: true }, { back: 0, diff: true, mix: true }, { back: 0, diff: false, mix: true }, { back: 0, diff: false, mix: false }];
const cat = (id) => BY_ID.get(id).cat, dif = (id) => BY_ID.get(id).d;
function tryFill(fixed, order, rule) {
  const set = fixed.slice();
  const ok = (id) => {
    if (set.includes(id)) return false;
    for (const p of PAIRS) if (p.includes(id) && set.some((x) => p.includes(x))) return false;
    if (rule.mix && BY_ID.get(id).home && set.filter((x) => BY_ID.get(x).home).length >= 2) return false;
    if (rule.mix && dif(id) === 3 && set.some((x) => dif(x) === 3)) return false;
    return true;
  };
  for (const id of order) { if (set.length >= COUNT) break; if (ok(id)) set.push(id); }
  if (set.length < COUNT) return null;
  if (rule.mix) {
    const n = (c) => set.filter((x) => cat(x) === c).length;
    if (n('game') < 3 || n('pet') < 1 || n('farm') < 1) return null;
  }
  if (rule.diff) { const s = set.reduce((a, x) => a + dif(x), 0); if (s < 9 || s > 12) return null; }
  return set;
}

function pickOne(day, ready, hist) {
  const gym = gymOf(day, ready), den = denOf(day, ready), fixed = den ? [gym, den] : [gym];
  const base = QUESTS.filter((q) => ready.has(q.id) && !GYM.includes(q.id) && q.cat !== 'den').map((q) => q.id);
  let k = 0;
  for (let lv = 0; lv < LEVELS.length; lv++) {
    const rule = LEVELS[lv], recent = new Set();
    for (let b = 1; b <= rule.back; b++) for (const id of hist(addDays(day, -b)) || []) if (!GYM.includes(id)) recent.add(id);
    const cand = base.filter((id) => !recent.has(id));
    for (let i = 0; i < TRIES; i++, k++) {
      const set = tryFill(fixed, shuffle(cand, k ? `${day}:${k}` : day), rule);
      if (set) return { ids: set, level: lv };
    }
  }
  return { ids: fixed.concat(base.filter((id) => !fixed.includes(id))).slice(0, COUNT), level: LEVELS.length }; // không bao giờ tới đây với kho hiện tại (test 365 ngày)
}

const caches = new Map(); // khoá danh sách ready → Map(ngày → { ids, level })
/** 7 việc của ngày `day` ('YYYY-MM-DD', giờ VN), cùng một bộ cho mọi người. ready: danh sách id đã đếm được (mặc định READY). Trả { ids, level }. */
export function pickDay(day, ready = READY) {
  if (!isDay(day)) throw new Error('quest: ngày không hợp lệ');
  const rs = new Set(ready), key = [...rs].sort((a, b) => a - b).join(',');
  let c = caches.get(key); if (!c) caches.set(key, (c = new Map()));
  if (c.has(day)) return c.get(day);
  const hist = (d) => (d >= ORIGIN && c.has(d) ? c.get(d).ids : null);
  // Tính tuần tự từ ngày gốc (hoặc ngày đã cache gần nhất) tới `day`, để luật không lặp có lịch sử (không đệ quy sâu).
  if (day > ORIGIN) {
    let d = day;
    while (d > ORIGIN && !c.has(addDays(d, -1))) d = addDays(d, -1);
    for (let x = d > ORIGIN ? d : ORIGIN; x < day; x = addDays(x, 1)) if (!c.has(x)) c.set(x, pickOne(x, rs, hist));
  }
  const r = pickOne(day, rs, hist);
  c.set(day, r);
  if (c.size > 1000) { const keep = [...c.keys()].sort().slice(-400); for (const k of [...c.keys()]) if (!keep.includes(k)) c.delete(k); }
  return r;
}
export const questsOf = (day, ready = READY) => pickDay(day, ready).ids;

/** Bộ riêng của một người: chưa có ruộng thì việc 🏡 thay bằng việc đầu tiên trong NO_FARM_SUB chưa có trong bộ. Trả [{ id, sub }] (sub = id gốc bị thay). */
export function personal(ids, hasFarm) {
  if (hasFarm) return ids.map((id) => ({ id, sub: null }));
  const out = [], used = new Set(ids.filter((id) => !BY_ID.get(id).home));
  for (const id of ids) {
    if (!BY_ID.get(id).home) { out.push({ id, sub: null }); continue; }
    const r = NO_FARM_SUB.find((x) => !used.has(x)) ?? id;
    used.add(r); out.push({ id: r, sub: r === id ? null : id });
  }
  return out;
}
