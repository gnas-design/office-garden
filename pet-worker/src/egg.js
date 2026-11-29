// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🥚 Trứng pet đặc biệt mùa Halloween 2026 → 🦇 Píp, BẢN CHỐT 30/10.
// Hàm thuần, không đọc DB / giờ máy. Một trứng duy nhất mỗi mùa; trạng thái lưu ở kv `egg:hw2026` (JSON) chỉ từ lúc có người nhặt.
// Trước đó trứng là "ảo": giờ xuất hiện + seed tính tất định từ EGG.day (không cron, không ghi).
import { vnDay, dayStart, addDays, isWorkDay } from './time.js';
import { hashInt } from './rules.js';

// ===== vận hành / Aha sửa MỘT dòng lúc phát hành =====
// day: ngày trứng xuất hiện (giờ VN; Aha chốt 30/10): lên prod trước ~13:00 thứ Sáu 30/10 → day '2026-10-30', from '16:30', to '17:00' (chủ sản phẩm chốt); hạn cứng 15:00 (vận hành / Aha): quá hạn thì đặt day = null (tắt trứng), Aha hỏi chủ sản phẩm ngày mới (mặc định 02/11 16:30–17:00). Không dùng cuối tuần.
// null = tắt trứng. workdaysOnly: day rơi vào cuối tuần / ngày nghỉ thì lùi sang ngày làm việc kế. Giờ xuất hiện ngẫu nhiên tất định trong [from, to).
// Lưu ý: nếu deploy SAU giờ xuất hiện đã tính thì trứng hiện ngay lúc deploy (có thể đặt from = giờ deploy để vẫn ngẫu nhiên phía sau).
// EGG_SHOW: khung giờ người dùng được biết ("ngẫu nhiên 16:30–17:00, lúc nào chỗ nào không ai biết"); giờ THẬT ở EGG không lộ ra /garden trước khi trứng rơi.
export const EGG_SHOW = { from: '18:00', to: '18:30' }; // giờ rơi công khai 'đúng 18:15'; khung này chỉ còn là mốc client bắt đầu đọc dày (trước 16:30–17:00)
export const EGG = { day: '2026-10-30', from: '18:15:00', to: '18:15:00', workdaysOnly: true }; // giờ THẬT ("đúng 18:15 luôn", 18:15:00; trước 16:43:10; nằm trong EGG_SHOW); 'HH:MM' hoặc 'HH:MM:SS' // (qua Aha): ĐÚNG 16:35:00 cho mọi người tập trung; from = to → không ngẫu nhiên giờ (vị trí vẫn ngẫu nhiên)
export const EGG_SEASON = { key: 'egg:hw2026', end: '2026-11-02' }; // hết mùa 02/11 23:59:59 giờ VN: trứng chưa ai nhặt (wild / nest) biến mất
export const LEAVE_SHOW_MS = 3 * 60_000; // pet cũ của người nhặt trứng còn hiện (cờ leaving) 3 phút sau mốc rời để mọi máy diễn chia tay (poll /garden ≤ 60 s, cảnh ~15 s)
// Ấp (thay 10 phút): nở HATCH_MS sau lúc nhặt (trứng vào chuồng ô 21); mỗi người (kể cả chủ) sưởi trứng 1 lần / ngày VN, mỗi lần −WARM_MS.
export const HATCH_MS = 48 * 3_600_000, WARM_MS = 20 * 60_000;
// Chơi với trứng: chỉ CHỦ trứng đang ấp, cách nhau ≥ PLAY_COOLDOWN_MS, mỗi lần −PLAY_REDUCE_MS (POST /egg/play).
export const PLAY_COOLDOWN_MS = 3_600_000, PLAY_REDUCE_MS = 3_600_000;
export const BIP = { plot: 21, species: 'bat', breed: 'bip', name: 'Píp' };

const secs = (t) => { const [h, m, s] = String(t).split(':').map(Number); return h * 3600 + (m || 0) * 60 + (s || 0); }; // 'HH:MM[:SS]' → giây trong ngày
const mins = (t) => secs(t) / 60;
export const eggSeed = () => hashInt(`${EGG_SEASON.key}:${EGG.day}:seed`); // client tự chọn ô đi được từ seed (lưới A* của client)
export const seasonEnd = () => dayStart(addDays(EGG_SEASON.end, 1));
export function eggDay(hol) {
  if (!EGG.day) return null;
  let d = EGG.day;
  if (EGG.workdaysOnly) for (let i = 0; i < 30 && !isWorkDay(d, hol); i++) d = addDays(d, 1);
  return d;
}
export function appearAt(hol) {
  const d = eggDay(hol);
  if (!d) return null;
  const a = mins(EGG.from), span = mins(EGG.to) - a, h = hashInt(`${EGG_SEASON.key}:${EGG.day}:at`);
  if (span <= 0) return dayStart(d) + secs(EGG.from) * 1000; // giờ cố định (tới giây)
  return dayStart(d) + (a + (h % span)) * 60_000 + (Math.floor(h / span) % 60) * 1000;
}
// raw: JSON kv (null khi chưa ai nhặt). Trạng thái: off | soon | wild | incubating | hatched | nest | gone.
export function eggState(raw, now, hol) {
  const end = seasonEnd();
  if (raw?.state) return raw.state === 'nest' && now >= end ? 'gone' : raw.state;
  const at = appearAt(hol);
  if (at === null) return 'off';
  if (now >= end) return 'gone';
  return now < at ? 'soon' : 'wild';
}
// Không trả email: holder = tên người nhặt / chủ Píp; mine / had theo người xem.
// Nhịp đọc do máy chủ quyết ("chỉ trước và sau 10 s trứng rơi thì app tự tải 1 s 1 lần để rất real time"; vận hành duyệt)
// bình thường 20 s; từ T − s tới T + 10 s là 1 s, s ngẫu nhiên 10–25 s tất định theo ngày (mọi isolate giống nhau). Không trả giờ / số giây còn lại.
export const EGG_POLL = { slowMs: 20_000, fastMs: 1000, afterMs: 10_000, leadMin: 10, leadMax: 25, annMs: 10_000, annLeadMs: 30_000 };
// Báo trước giờ rơi ("đến 16:40 thông báo giữa màn hình pet sẽ rơi lúc 16h43, giấu giây"; vận hành duyệt): từ EGG_ANNOUNCE tới lúc rơi
// egg.announce = "HH:MM" của giờ thật (không giây). Trước mốc này không trả gì.
export const EGG_ANNOUNCE = '18:12'; // giờ rơi 18:15 (trước '16:40' cho 16:43)
// Khoe người nhặt (qua Aha: marquee 3 phút cho mọi người online): 3 phút đầu sau khi nhặt, egg.claimedAt = mốc nhặt (client tính phần còn lại).
export const EGG_FLEX_MS = 3 * 60_000;
const hhmm = (ms) => new Date(ms + 7 * 3_600_000).toISOString().slice(11, 16);
export function eggAnnounce(now, hol) {
  const T = appearAt(hol), d = eggDay(hol); if (!T || !d) return null;
  const from = dayStart(d) + mins(EGG_ANNOUNCE) * 60_000;
  return now >= from && now < T ? hhmm(T) : null;
}
export function eggPollMs(now, hol) {
  const T = appearAt(hol), d = eggDay(hol); if (!T || !d) return EGG_POLL.slowMs;
  const lead = (EGG_POLL.leadMin + (hashInt(`egg-poll:${d}`) % (EGG_POLL.leadMax - EGG_POLL.leadMin + 1))) * 1000;
  if (now >= T - lead && now <= T + EGG_POLL.afterMs) return EGG_POLL.fastMs;
  const from = dayStart(d) + mins(EGG_ANNOUNCE) * 60_000; // ≤ 10 s từ 30 s trước mốc báo tới lúc vào nhịp 1 s: thông báo hiện kịp ~16:40
  return now >= from - EGG_POLL.annLeadMs && now < T ? EGG_POLL.annMs : EGG_POLL.slowMs;
}
export function viewEgg(raw, me, now, hol) {
  const state = eggState(raw, now, hol), d = eggDay(hol);
  // Trước khi rơi (soon / off): KHÔNG trả giờ thật (appearAt) và vị trí (seed); chỉ khung hiển thị `win` [ms đầu, ms cuối] để client chờ đúng lúc.
  const out = state === 'soon' || state === 'off' ? { state, ...(d ? { win: [dayStart(d) + mins(EGG_SHOW.from) * 60_000, dayStart(d) + mins(EGG_SHOW.to) * 60_000] } : {}) } : { state, appearAt: appearAt(hol), seed: eggSeed() };
  if (state === 'incubating' || state === 'hatched') { out.holder = raw.byName; out.mine = raw.by === me.email; if (raw.claimAt && now - raw.claimAt < EGG_FLEX_MS) out.claimedAt = raw.claimAt; }
  if (state === 'incubating') {
    const today = vnDay(now), w = raw.warm || [];
    out.hatchAt = raw.hatchAt;
    out.warmers = w.slice(-20).map((x) => x.name); // 20 lượt sưởi gần nhất (tên, không email)
    out.warmToday = w.filter((x) => x.day === today).length; // số người đã sưởi hôm nay
    out.warmTotal = raw.warmN || 0;
    out.warmedToday = w.some((x) => x.e === me.email && x.day === today);
    out.plays = raw.plays || 0; // số lần chủ chơi với trứng (bảng tên hang, mọi người thấy)
    if (raw.by === me.email) { out.lastPlayAt = raw.lastPlayAt || null; out.playNext = raw.lastPlayAt ? raw.lastPlayAt + PLAY_COOLDOWN_MS : now; } // chỉ chủ trứng
  }
  out.had = !!raw?.had?.includes(me.email);
  if (state === 'soon' || state === 'wild') out.nextPollMs = eggPollMs(now, hol);
  if (state === 'soon') { const a = eggAnnounce(now, hol); if (a) out.announce = a; }
  return out;
}
