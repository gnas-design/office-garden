// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Nối thẳng chủ bàn ↔ từng máy khách (WebRTC; trải nghiệm.
// Hình sao: chỉ chủ bàn mở kết nối tới mỗi người chơi (tối đa 5), máy khách không nối với nhau. Mỗi cặp 2 kênh dữ liệu:
//   'r' — chắc chắn, đúng thứ tự (tick, keyframe, sự kiện: là delta, mất một tin là lệch);
//   'u' — không chờ, không gửi lại (điều khiển, ping: tin mới thay tin cũ).
// Bắt tay qua relay bằng tin snk 'rtc' (đích danh): chủ bàn gửi offer, máy khách trả answer; ứng viên ICE gom sẵn trong SDP (chờ gom ≤ 1 s)
// nên mỗi lần chỉ 2 tin relay / người. Thất bại (không mở được kênh sau 4 s) hoặc rớt giữa ván thì thử lại sau 10 s, 20 s; cả ván tối đa 3 lần bắt tay / người
// (≤ 6 tin relay), sau đó ở relay tới hết ván.
// STUN công khai của Google, không TURN (mạng chặn nối thẳng thì ở relay). Không có RTCPeerConnection (node / trình duyệt cũ) thì không làm gì.
// Tin qua kênh: JSON { k, d } như tin snk của relay; người gửi = tên đã bắt tay (relay đã xác thực tên lúc chuyển tin 'rtc').
export const P2P = { maxBytes: 16384, maxPerS: 60, floodS: 3, openS: 4, retryS: 10, tries: 3, gatherS: 1, offerGapS: 2, spreadS: 1, pingS: 2, deadS: 2.5, maxPeers: 5 };
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

/** opts: { name, sendRelay(k, d, to): bool, onData(from, k, d), now(): s, RTC?: class (mặc định globalThis.RTCPeerConnection) } */
export function createP2P({ name, sendRelay, onData, now, RTC = globalThis.RTCPeerConnection }) {
  const peers = new Map(); // tên → { pc, r, u, open, at, tries, nextAt, initiator, lastRx, rtt, pingAt }
  const ok = typeof RTC === 'function';
  const waitGather = (pc) => new Promise((res) => { if (pc.iceGatheringState === 'complete') return res(); const t = setTimeout(res, P2P.gatherS * 1000); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } }); });
  function wire(p, ch) {
    ch.onopen = () => { if (p.r?.readyState === 'open' && p.u?.readyState === 'open') { p.open = true; p.lastRx = now(); } }; // số lần thử KHÔNG đặt lại khi mở: cả ván tối đa P2P.tries lần bắt tay / người (đường chập chờn không bắt tay mãi)
    ch.onclose = () => { p.open = false; };
    ch.onmessage = (e) => { // ≤ 16 KB / tin, ≤ 60 tin / s / kênh; vượt thì bỏ tin, vượt liên tục 3 s thì đóng (về relay)
      const t = now(); p.lastRx = t; const rc = (p.rc ||= {}), c = (rc[ch.label] ||= { w: t, n: 0, over: 0 });
      if (t - c.w >= 1) { if (c.n > P2P.maxPerS) c.over++; else c.over = 0; c.w = t; c.n = 0; } if (++c.n > P2P.maxPerS) { if (c.over >= P2P.floodS) close(p.name); return; }
      if (typeof e.data !== 'string' || e.data.length > P2P.maxBytes) return;
      let m; try { m = JSON.parse(e.data); } catch { return; } if (!m || typeof m.k !== 'string') return;
      if (m.k === '_p') { send1(p, 'u', { k: '_q', d: { t: m.d?.t } }); return; } // ping → pong
      if (m.k === '_q') { if (Number.isFinite(m.d?.t)) p.rtt = Math.max(0, (now() - m.d.t) * 1000); return; }
      try { onData(p.name, m.k, m.d && typeof m.d === 'object' ? m.d : {}); } catch { /* tin lỗi: bỏ, như đường relay */ } };
  }
  function make(peer, initiator) {
    close(peer);
    const pc = new RTC({ iceServers: ICE }), p = { name: peer, pc, r: null, u: null, open: false, at: now(), tries: (peers.get(peer)?.tries || 0), initiator, lastRx: 0, rtt: null, pingAt: 0 };
    peers.set(peer, p);
    if (initiator) { p.r = pc.createDataChannel('r', { ordered: true }); p.u = pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 }); wire(p, p.r); wire(p, p.u); }
    else pc.ondatachannel = (e) => { if (e.channel.label === 'r') p.r = e.channel; else if (e.channel.label === 'u') p.u = e.channel; else return; wire(p, e.channel); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') p.open = false; };
    return p;
  }
  async function offer(peer) { // chủ bàn
    if (!ok) return;
    const p = make(peer, true); p.tries++;
    try { await p.pc.setLocalDescription(await p.pc.createOffer()); await waitGather(p.pc); if (peers.get(peer) !== p) return; sendRelay('rtc', { o: p.pc.localDescription.sdp }, peer); } catch { p.open = false; }
  }
  let lastOfferAt = -Infinity, nextSpreadAt = -Infinity; // nextSpreadAt: chủ bàn mời lần kế (dàn trải, Tổ Rắn 28/10: mời 5 người cùng lúc lúc đổi chủ = đỉnh 25 tin relay / 1 s)
  /** asHost: vai hiện tại (P-1): chủ bàn chỉ nhận answer cho kết nối mình mời, máy khách chỉ nhận offer (net.js lọc người gửi = chủ), ≤ 1 offer / 2 s. */
  async function onSignal(from, d, asHost) {
    if (!ok || !d || typeof d !== 'object') return;
    try {
      if (!asHost && typeof d.o === 'string' && d.o.length < 12000) { // máy khách nhận offer của chủ bàn
        const t = now(); if (t - lastOfferAt < P2P.offerGapS) return; lastOfferAt = t;
        const p = make(from, false);
        await p.pc.setRemoteDescription({ type: 'offer', sdp: d.o }); await p.pc.setLocalDescription(await p.pc.createAnswer()); await waitGather(p.pc);
        if (peers.get(from) === p) sendRelay('rtc', { a: p.pc.localDescription.sdp }, from);
      } else if (asHost && typeof d.a === 'string' && d.a.length < 12000) { const p = peers.get(from); if (p?.initiator && !p.pc.remoteDescription) await p.pc.setRemoteDescription({ type: 'answer', sdp: d.a }); }
    } catch { /* SDP lỗi: ở relay */ }
  }
  function send1(p, ch, msg) { const c = ch === 'u' ? p.u : p.r; if (!p.open || c?.readyState !== 'open') return false; try { c.send(JSON.stringify(msg)); return true; } catch { return false; } }
  function close(peer) { const p = peers.get(peer); if (!p) return; try { p.pc.close(); } catch { /* đã đóng */ } p.open = false; peers.delete(peer); }
  return {
    get supported() { return ok; },
    /** chủ bàn: giữ kết nối tới đúng danh sách người chơi (ngoài mình), bắt tay / thử lại theo lịch; gọi mỗi khung. */
    keep(wanted) {
      if (!ok) return;
      const t = now();
      for (const n of [...peers.keys()]) if (!wanted.includes(n)) close(n);
      const spread = (n) => { if (t < nextSpreadAt) return; nextSpreadAt = t + P2P.spreadS; offer(n); }; // ≤ 1 lời mời / s cho cả bàn: offer + answer ≤ 2 tin relay / s
      for (const n of wanted.slice(0, P2P.maxPeers)) {
        const p = peers.get(n);
        if (!p || !p.initiator) { spread(n); continue; } // chưa có, hoặc còn kết nối từ lúc mình là khách (vừa lên làm chủ): bắt tay mới, mình mời
        if (p.open) { if (t - p.pingAt > P2P.pingS) { p.pingAt = t; send1(p, 'u', { k: '_p', d: { t } }); } if (t - p.lastRx > P2P.deadS) p.open = false; continue; }
        if (p.initiator && t - p.at > P2P.openS && p.tries < P2P.tries && !p.nextAt) p.nextAt = t + P2P.retryS * p.tries; // chưa mở được / vừa rớt: thử lại sau 10, 20 s (tối đa 3 lần / ván)
        if (p.nextAt && t >= p.nextAt) spread(n);
      }
    },
    /** máy khách: ping chủ bàn để giữ / đo; đóng kết nối không phải của chủ hiện tại. */
    keepClient(host) {
      const t = now();
      for (const [n, p] of [...peers]) if (n !== host || p.initiator) close(n); // kết nối từ lúc mình làm chủ: bỏ (chủ mới sẽ mời)
      const p = host && peers.get(host); if (p?.open) { if (t - p.pingAt > P2P.pingS) { p.pingAt = t; send1(p, 'u', { k: '_p', d: { t } }); } if (t - p.lastRx > P2P.deadS) p.open = false; }
    },
    onSignal,
    isOpen: (peer) => !!peers.get(peer)?.open,
    openPeers: () => [...peers.values()].filter((p) => p.open).map((p) => p.name),
    rtt: (peer) => peers.get(peer)?.rtt ?? null,
    /** gửi tới một người: ch 'r' (chắc chắn) hoặc 'u' (nhanh). Trả false nếu chưa / không còn nối thẳng (người gọi tự gửi relay). */
    send: (peer, k, d, ch = 'r') => { const p = peers.get(peer); return !!p && send1(p, ch, { k, d }); },
    closeAll() { for (const n of [...peers.keys()]) close(n); },
  };
}
