// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// WebRTC giả cho đo / sim Rắn trong node (src/snake2048/p2p.js): hai đầu nối bằng "SDP" mang mã; kênh mở sau 1 lượt trễ; kênh không tin cậy 'u' mất `loss` tin;
// `blocked(tên)`: người đó không nối thẳng được (NAT chặn) → kênh không bao giờ mở, người đó ở relay. Dùng: const f = createFakeRTC({ lat, loss, blocked, rnd }); createTable({ RTC: f.forName('P1') }); mỗi khung gọi f.tick(giờ_giây).
// Đếm tin nối thẳng ở f.stats.msgs. (Tách từ scripts/sim-snake2048-p2p.mjs của dev cho measure-snake2048-crowd.mjs.)
export function createFakeRTC({ lat = 0.015, jit = 0.004, loss = 0.02, blocked = () => false, rnd = Math.random } = {}) {
  let t = 0, nid = 0; const q = [], pending = new Map(), stats = { msgs: 0, opened: 0 };
  const later = (dt, fn) => q.push({ at: t + dt, fn });
  class Ch {
    constructor(label, opts) { this.label = label; this.unrel = opts?.maxRetransmits === 0; this.readyState = 'connecting'; this.peer = null; }
    send(data) { if (this.readyState !== 'open') throw new Error('closed'); stats.msgs++; if (this.unrel && rnd() < loss) return; const p = this.peer; later(lat + rnd() * jit, () => p.readyState === 'open' && p.onmessage?.({ data })); }
  }
  const forName = (owner) => class FakePC {
    constructor() { this.owner = owner; this.iceGatheringState = 'complete'; this.chans = []; this.connectionState = 'new'; this.remoteDescription = null; }
    addEventListener() {}
    createDataChannel(label, opts) { const c = new Ch(label, opts); this.chans.push(c); return c; }
    async createOffer() { this.id = ++nid; pending.set(this.id, this); return { type: 'offer', sdp: `fake:${this.id}` }; }
    async createAnswer() { const off = pending.get(this.offerId); this.mate = off; off.mate = this; return { type: 'answer', sdp: `fake:${this.offerId}` }; }
    async setLocalDescription(d) { this.localDescription = d; }
    async setRemoteDescription(d) {
      this.remoteDescription = d; const id = +d.sdp.split(':')[1];
      if (d.type === 'offer') { this.offerId = id; return; }
      const B = this.mate; if (!B || blocked(B.owner) || blocked(this.owner)) return;
      later(lat * 2, () => {
        for (const c of this.chans) { const o = new Ch(c.label, c.unrel ? { maxRetransmits: 0 } : {}); o.peer = c; c.peer = o; B.chans.push(o); B.ondatachannel?.({ channel: o }); }
        later(0.001, () => { for (const c of [...this.chans, ...B.chans]) { c.readyState = 'open'; c.onopen?.(); } this.connectionState = B.connectionState = 'connected'; stats.opened++; });
      });
    }
    close() { for (const c of this.chans) c.readyState = 'closed'; this.connectionState = 'closed'; }
  };
  return { forName, stats, tick(now) { t = now; q.sort((a, b) => a.at - b.at); while (q.length && q[0].at <= t) q.shift().fn(); } };
}
