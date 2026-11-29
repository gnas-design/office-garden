// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ⛄ Ném Tuyết Văn Phòng: kênh relay `sn` (vận hành duyệt có điều kiện 15/11).
// Tách khỏi index.js (không phụ thuộc cloudflare:workers) để test bằng node --test (relay/test/snow.test.mjs).
// Chỉ kiểm + đếm; index.js gửi tin. Trần:
//  - client chỉ gửi k ∈ {th, brk}, d object ≤ 100 ký tự, người gửi phải đang watch 'sn:vp', mỗi tên ≤ 1 tin / 1 s (≥ 60 % hạn mức: 2 s);
//  - mỗi tên ≤ 300 tin sn / ngày UTC (đếm cả tin watch bật / tắt), cả kênh ≤ 12.000 tin / ngày (by.sn của tally), relay ≥ 70 %: bỏ tin;
//    quá trần thì trả riêng người gửi {t:'sn', k:'off', d:{why}} (tin gửi xuống, không tốn request) để máy đó ẩn ⛄.
// Bước 2: relay tự đếm cú trúng `th h:1` (người ném = tên của phiên, người bị = kết nối đang watch có h8(tên) = d.to) bằng hitTally chung
// cú thứ 3 trong 60 s ⇒ trả { fz: {by, to} }, index.js ký vé HMAC bằng SNOW_SECRET và gửi riêng người ném {t:'sn', k:'fz', d:{tk}}. 0 tin gửi lên thêm.
import { SN, hitTally } from '../../src/season/snow-rules.js';

const TH_RE = /^[a-z]{8}$/;
// cú trúng chỉ được đếm (để ký vé) khi người ném và người bị cách nhau ≤ 12 m + 3 m dung sai theo tin pos gần nhất relay giữ
// (pos có v thì ngoại suy tối đa 5 s; thiếu pos một bên ⇒ không đếm). Tin vẫn được chuyển cho mọi người (game vẫn vui), chỉ không có vé.
export const SN_NEAR_M = SN.RANGE + 3;
export function snowPosAt(p, now) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return null;
  const dt = Math.min(5, Math.max(0, (now - (p.at ?? now)) / 1000));
  return Array.isArray(p.v) ? { x: p.x + p.v[0] * dt, z: p.z + p.v[1] * dt } : { x: p.x, z: p.z };
}
export function snowNear(a, b, now) { const p = snowPosAt(a, now), q = snowPosAt(b, now); return !!p && !!q && Math.hypot(p.x - q.x, p.z - q.z) <= SN_NEAR_M; }
export class SnowDesk {
  constructor() { this.day = ''; this.per = {}; this.gap = new Map(); this.dirty = false; this.tally = hitTally(); }
  load(saved) { if (saved?.day && saved.per) { this.day = saved.day; this.per = { ...saved.per }; } }
  dump() { this.dirty = false; return { day: this.day, per: this.per }; }
  roll(day) { if (this.day !== day) { this.day = day; this.per = {}; this.gap.clear(); this.dirty = true; } }
  // Đếm một tin sn của tên này (tin bị bỏ cũng tính, vì mỗi tin gửi lên đều tốn request). Trả lý do đóng nếu đã quá trần.
  count(name, { day, chan, pct }) {
    this.roll(day);
    const n = (this.per[name] = (this.per[name] || 0) + 1); this.dirty = true;
    if (n > SN.PERSON_DAY) return 'day';
    if (chan > SN.CHAN_DAY) return 'chan';
    if (pct >= SN.HIDE_PCT) return 'budget';
    return null;
  }
  // Tin watch 'sn:vp' (bật / tắt ⛄). Trả lý do đóng (không cho bật) hoặc null.
  onWatch(name, on, ctx) { const why = this.count(name, ctx); return on ? why : null; }
  // Tin {t:'sn', k, d}. ctx: { day, chan (by.sn hôm nay), pct, now, watching, who(h) → tên người đang watch có h8 = h (≠ người gửi) | null,
  //   pos(tên) → tin pos gần nhất {x, z, v?, at} | null (W1) }.
  // Trả { off } | null (bỏ im) | { fwd (chuỗi chuyển cho người đang watch), fz?: {by, to} (cú thứ 3: ký vé cho người ném) }.
  onMsg(name, m, ctx) {
    const why = this.count(name, ctx);
    if (why) return { off: why };
    if (!ctx.watching || !SN.KINDS.includes(m?.k)) return null;
    const d = m.d;
    if (!d || typeof d !== 'object' || Array.isArray(d) || JSON.stringify(d).length > SN.D_MAX) return null;
    let out;
    if (m.k === 'th') { if (!TH_RE.test(d.to) || (d.h !== 0 && d.h !== 1)) return null; out = { to: d.to, h: d.h }; } else out = {};
    const now = ctx.now, last = this.gap.get(name) || 0;
    if (now - last < (ctx.pct >= SN.SLOW_PCT ? SN.SLOW_MS : SN.GAP_MS)) return null;
    this.gap.set(name, now); if (this.gap.size > 500) this.gap.clear();
    const r = { fwd: JSON.stringify({ t: 'sn', k: m.k, from: name, d: out }), k: m.k, d: out };
    if (m.k === 'th' && out.h === 1) { const to = ctx.who?.(out.to); if (to && to !== name && snowNear(ctx.pos?.(name), ctx.pos?.(to), now) && this.tally.hit(to, now) === 'freeze') r.fz = { by: name, to }; } // chỉ đếm khi cả hai đang watch
    return r;
  }
}
