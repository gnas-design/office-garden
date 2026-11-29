// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ⛄ Ném Tuyết Văn Phòng, 8e.
// Hằng số + luật thuần dùng chung: máy khách (src/season/snow.js, snow-gate.js), relay (relay/src/snow.js) và Worker (pet-worker/src/snow.js).
// Không import gì: relay và Worker đóng gói file này qua đường dẫn tương đối.
export const SN = {
  CH: 'sn:vp', // kênh watch relay (mỗi người đang bật ⛄)
  KINDS: ['th', 'brk'], // tin client được gửi: ném / đập băng xong sớm (relay chỉ nhận 2 loại này)
  D_MAX: 100, // JSON của d ≤ 100 ký tự
  GAP_MS: 1000, // relay: mỗi tên ≤ 1 tin sn / giây
  THROW_MS: 1200, // máy khách: mỗi lần ném cách ≥ 1,2 s
  SLOW_MS: 2000, // relay ≥ 60 % hạn mức: ném cách 2 s (cả relay lẫn máy khách)
  SLOW_PCT: 0.6, HIDE_PCT: 0.7, // van riêng ⛄ (vận hành): ≥ 60 % giãn, ≥ 70 % ẩn nút / relay bỏ tin
  PERSON_DAY: 300, // tin sn mỗi tên / ngày UTC (vận hành điều kiện 1)
  CHAN_DAY: 12_000, // tin sn cả kênh / ngày UTC (vận hành điều kiện 2)
  HELD: 3, GRAB_MS: 400, PILE_R: 1.5, // tay giữ tối đa 3 cục, 0,4 s / cục, đứng trong 1,5 m quanh đống tuyết
  RANGE: 12, FLY_MS: 600, // tầm ném 12 m, cục bay 0,6 s
  HIT_STILL: 0.85, HIT_RUN: 0.5, RUN_SPEED: 1.2, // xác suất trúng: đứng yên / đang chạy (tốc độ > 1,2 m/s)
  WIN_MS: 60_000, HITS: 3, // trúng 3 cục trong 60 s thì đóng băng
  FREEZE_MS: 6000, FREEZE_MIN_MS: 3000, BREAK_PER: 5, // băng 6 s; Space 5 lần bớt 1 s, tối thiểu 3 s
  WARM_MS: 20_000, IMMUNE_MS: 26_000, // áo ấm 20 s; relay bỏ qua trúng 26 s sau một lần đóng băng (máy khách cũng giữ áo ấm tới mốc này)
  IDLE_MS: 180_000, // 3 phút không ném và không bị ném thì tự tắt
  SOUND_M: 15, // âm chỉ phát khi trong 15 m
  TK_AGE_S: 120, // vé đóng băng sống 2 phút
  RATE_MS: 10_000, // Worker: ≤ 1 lần /snow/freeze thành công mỗi 10 s / người
};

// Cài đặt admin (kv 'snow-cfg' trên Worker; Worker kẹp). slots: khung giờ VN tính bằng phút trong ngày [từ, tới.
export const SNOW_CFG = { on: 1, lotus: 3, day: 10, pair: 2, slots: [[720, 810], [1050, 1170]] };
const int = (v, a, b, d) => (Number.isInteger(v) && v >= a && v <= b ? v : d);
export function snowCfg(raw) {
  const c = raw && typeof raw === 'object' ? raw : {};
  let slots = Array.isArray(c.slots) ? c.slots.filter((s) => Array.isArray(s) && s.length === 2 && int(s[0], 0, 1439, -1) >= 0 && int(s[1], 1, 1440, -1) > s[0]).slice(0, 4).map((s) => [s[0], s[1]]) : null;
  if (!slots || (!slots.length && Array.isArray(c.slots) && c.slots.length)) slots = SNOW_CFG.slots.map((s) => [...s]); // sai định dạng: khung mặc định
  return { on: c.on === 0 || c.on === false ? 0 : 1, lotus: int(c.lotus, 0, 10, SNOW_CFG.lotus), day: int(c.day, 0, 20, SNOW_CFG.day), pair: int(c.pair, 0, 3, SNOW_CFG.pair), slots };
}
export const vnMin = (ms) => Math.floor((((ms + 7 * 3_600_000) % 86_400_000) + 86_400_000) % 86_400_000 / 60_000);
export const inSlots = (ms, cfg) => { const m = vnMin(ms); return cfg.slots.some(([a, b]) => m >= a && m < b); };
export const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const slotText = (cfg) => cfg.slots.map(([a, b]) => `${hhmm(a)}–${hhmm(b)}`).join(', ');

// Bộ đếm trúng mỗi người bị ném (relay + mọi máy khách dùng chung một luật để đóng băng khớp nhau):
// trúng trong cửa sổ 60 s, cú thứ 3 ⇒ 'freeze', sau đó bỏ qua mọi cú trúng IMMUNE_MS (6 s băng + 20 s áo ấm).
export function hitTally() {
  const m = new Map(); // tên -> { hits: [mốc ms], until: hết miễn }
  const get = (name) => { let r = m.get(name); if (!r) { if (m.size > 300) m.clear(); m.set(name, (r = { hits: [], until: 0, at: 0 })); } return r; };
  return {
    hit(name, now) {
      const r = get(name);
      if (now < r.until) return 'skip';
      r.hits = r.hits.filter((t) => now - t < SN.WIN_MS); r.hits.push(now);
      if (r.hits.length >= SN.HITS) { r.hits = []; r.at = now; r.until = now + SN.IMMUNE_MS; return 'freeze'; }
      return r.hits.length;
    },
    count(name, now) { const r = m.get(name); return r && now >= r.until ? r.hits.filter((t) => now - t < SN.WIN_MS).length : 0; },
    frozenAt(name) { return m.get(name)?.at || 0; },
    immune(name, now) { return now < (m.get(name)?.until || 0); },
    drop(name) { m.delete(name); },
  };
}
