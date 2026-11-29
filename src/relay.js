// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kênh realtime qua bộ chuyển tiếp Cloudflare (thư mục relay/, giao thức ở: vị trí nhân vật
// võ đài, bàn Rắn, dọn phân pet. Convex vẫn là nơi lưu dữ liệu bền; khi relay không nối được thì main.js tự quay
// về đường Convex như cũ.
// Tự nối lại (1 s, 2 s, 4 s… tối đa 30 s). `connected` chỉ true sau khi relay xác nhận phiên (tin 'ready').
// `rtt`: thời gian ping -> pong tới relay (trung bình trượt); đang chơi thì gọi `ping()` để đo dày hơn
// (tối đa 1 lần / FAST_PING_MS; relay tự trả 'pong' mà không đánh thức Durable Object).
import { BUDGET, nextUtcDay } from './budget.js';

const PING_MS = 25_000, DEAD_MS = 60_000, LEAVE_GRACE_MS = 4000, FAST_PING_MS = 2000;
// Vé relay (28/10): nối bằng /ws?v=PROTO&t=<vé Convex ký>, relay kiểm vé ở Worker. Vé cache localStorage (theo phiên) tới lúc còn
// < 10 phút, nên Convex chỉ cấp vé khi hết hạn hoặc vé bị từ chối (tối đa 1 lần / phút). Convex chưa bật vé thì nối đường cũ (tin auth).
const PROTO = 2, TICKET_KEY = 'relay-ticket', TICKET_MIN_LEFT_S = 600;
// Trần cứng tin gửi lên mỗi loại (tin / giây, xô token, tối đa 2 giây dồn): vượt thì bỏ tin (hàm send trả false) thay vì gửi tiếp. Đặt trên mức
// game dùng thật: đi lại ~1, võ đài host ~14, Rắn chủ trận ≤ 8 (tick 3 Hz + keyframe), phòng / khán giả thưa.
const CAP = { pos: 6, duel: 20, snk: 8, room: 2, watch: 4, fx: 4, pile: 3, co: 3, sn: 1 }, CAP_OTHER = 4; // sn: ⛄ ném tuyết ≤ 1 tin / s (relay cũng chặn 1 / s / tên)

export function createRelay({ url, token, getTicket }) {
  let features = [];
  let budget = null, saveUntil = 0; // mức dùng hạn mức relay hôm nay (0..1, relay báo); saveUntil: đang ngắt relay để tiết kiệm tới mốc này (src/budget.js)
  let blocked = null; // { until, day }: relay đang chặn tên này
  let ws = null, connected = false, stale = false, fails = 0, ticketAt = 0, retry = 1000, pingTimer = null, closedByUs = false, lastRx = 0, rtt = 0, pingAt = 0, lastPing = 0;
  const ping = () => {
    if (ws?.readyState !== 1) return;
    const now = performance.now();
    if (!pingAt || now - pingAt > 10_000) pingAt = now; // chỉ đo một ping mỗi lúc; mất 'pong' thì 10 s sau đo lại
    lastPing = now;
    ws.send('ping');
  };
  const leaving = new Map(); // tên -> timer: 'leave' chỉ áp dụng sau LEAVE_GRACE_MS, để rớt mạng chớp nhoáng không làm nhân vật nhảy về chỗ
  const people = new Map(); // tên -> { x, z, rot, atSeat, sit, sitH, updatedAt (giờ máy mình) }
  const listeners = { status: new Set(), people: new Set(), message: new Set(), budget: new Set(), reload: new Set() };
  const bucket = {}; // loại tin -> { n (token còn), at }
  const emit = (kind, ...args) => { for (const fn of listeners[kind]) { try { fn(...args); } catch (err) { console.warn('relay', err); } } };

  // Vé còn hạn trong cache (đúng phiên này), hoặc xin Convex. null: Convex chưa bật vé / lỗi mạng → đường cũ.
  const tokenKey = token.slice(-12);
  const cached = () => { try { const c = JSON.parse(localStorage.getItem(TICKET_KEY) || 'null'); return c?.k === tokenKey && c.exp - Date.now() / 1000 > TICKET_MIN_LEFT_S ? c.t : null; } catch { return null; } };
  async function ticket(force) {
    const c = !force && cached();
    if (c) return c;
    if (!getTicket || Date.now() - ticketAt < 60_000) return force ? null : cached();
    ticketAt = Date.now();
    try { const r = await getTicket(); try { localStorage.setItem(TICKET_KEY, JSON.stringify({ k: tokenKey, t: r.ticket, exp: r.exp })); } catch { /* riêng tư */ } return r.ticket; } catch { return null; }
  }
  async function connect() {
    if (closedByUs || stale) return;
    if (Date.now() < saveUntil) { setTimeout(connect, Math.min(60_000, saveUntil - Date.now())); return; } // đang tiết kiệm: chờ ngày UTC mới (kiểm lại mỗi phút: máy ngủ qua đêm thì timer dài nổ trễ)
    saveUntil = 0;
    const t = await ticket(fails >= 2); // nối hỏng 2 lần liền trước khi 'ready' (vé bị từ chối / hết hạn): xin vé mới
    if (closedByUs || stale) return;
    try { ws = new WebSocket(`${url.replace(/\/$/, '')}/ws?v=${PROTO}${t ? `&t=${encodeURIComponent(t)}` : ''}`); } catch { return schedule(); }
    ws.onopen = () => ws.send(JSON.stringify(t ? { t: 'hi' } : { t: 'auth', token })); // có vé: chào để relay gửi 'ready'; đường cũ: token phiên trong tin auth
    ws.onmessage = (e) => {
      lastRx = Date.now();
      if (e.data === 'pong') {
        if (pingAt) { const s = performance.now() - pingAt; rtt = rtt ? rtt * 0.7 + s * 0.3 : s; pingAt = 0; }
        return;
      }
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'blocked' && Number.isFinite(m.until)) { blocked = { until: m.until, day: !!m.day }; saveUntil = Math.max(saveUntil, m.until); emit('budget', budget); ws?.close(); return; } // relay chặn tên này (gửi quá nhanh / hết lượt trong ngày): thôi nối lại tới mốc
      if (m.t === 'reload') { stale = true; emit('reload'); ws?.close(); return; } // relay đóng kênh với bản app cũ: thôi nối lại, hiện thanh tải lại
      if (m.t === 'ready') {
        if (setBudget(m.budget, m.day)) return; // đã quá mốc tiết kiệm: ngắt luôn, không coi là đã nối
        connected = true; fails = 0;
        features = Array.isArray(m.features) ? m.features : []; // relay bản cũ không gửi: không có tính năng mới (vd. đấu người)
        retry = 1000;
        people.clear();
        const now = Date.now();
        for (const [name, p] of Object.entries(m.people || {})) people.set(name, { ...p, updatedAt: now - (p.age || 0) });
        clearInterval(pingTimer);
        // Ping định kỳ; quá DEAD_MS không nhận được gì (kể cả 'pong') thì coi kết nối đã chết và đóng để nối lại / dùng Convex.
        pingTimer = setInterval(() => {
          if (ws?.readyState !== 1) return;
          if (Date.now() - lastRx > DEAD_MS) { ws.close(); return; }
          ping();
        }, PING_MS);
        pingAt = 0;
        ping(); // có ngay RTT đầu tiên
        emit('status', true);
        emit('people');
      } else if (m.t === 'pos') {
        clearTimeout(leaving.get(m.name));
        leaving.delete(m.name);
        people.set(m.name, { ...m.p, updatedAt: Date.now() });
        emit('people');
      } else if (m.t === 'leave') {
        clearTimeout(leaving.get(m.name));
        leaving.set(m.name, setTimeout(() => { leaving.delete(m.name); people.delete(m.name); emit('people'); }, LEAVE_GRACE_MS));
      } else if (m.t === 'budget') setBudget(m.pct, m.day);
      else emit('message', m);
    };
    ws.onclose = () => {
      clearInterval(pingTimer);
      ws = null;
      if (!connected) fails++;
      if (connected) {
        connected = false;
        for (const t of leaving.values()) clearTimeout(t);
        leaving.clear();
        people.clear();
        emit('status', false);
        emit('people');
      }
      schedule();
    };
    ws.onerror = () => { /* onclose sẽ chạy tiếp */ };
  }
  // Relay báo mức dùng: lưu, báo các nơi đang nghe; từ BUDGET.save thì ngắt và chỉ nối lại sang ngày UTC mới (app chạy như mất relay).
  function setBudget(p, day) {
    budget = Number.isFinite(p) ? Math.max(0, p) : null;
    emit('budget', budget);
    if (budget == null || budget < BUDGET.save) return false;
    saveUntil = nextUtcDay(day);
    ws?.close();
    return true;
  }
  function schedule() {
    if (closedByUs) return;
    if (saveUntil) { setTimeout(connect, Math.max(0, Math.min(60_000, saveUntil - Date.now()))); return; }
    setTimeout(connect, retry * (0.75 + Math.random() * 0.5)); // lệch ngẫu nhiên để cả team không nối lại cùng lúc
    retry = Math.min(30_000, retry * 2);
  }
  connect();

  return {
    get connected() { return connected; },
    has(feature) { return connected && features.includes(feature); }, // relay đang nối có hỗ trợ tính năng này không
    get rtt() { return rtt; },
    get budget() { return budget; }, // mức dùng hạn mức relay hôm nay (null: relay chưa / không báo)
    get saving() { return saveUntil > Date.now(); },
    get blocked() { return blocked && blocked.until > Date.now() ? blocked : null; }, // relay chặn tên này tới blocked.until (day: hết lượt trong ngày) // đã ngắt relay để tiết kiệm tới ngày UTC mới
    ping() { if (connected && performance.now() - lastPing > FAST_PING_MS) ping(); },
    people,
    send(msg) {
      if (!connected || ws?.readyState !== 1) return false;
      const cap = CAP[msg?.t] ?? CAP_OTHER, now = performance.now(), b = (bucket[msg?.t] ||= { n: cap * 2, at: now });
      b.n = Math.min(cap * 2, b.n + ((now - b.at) / 1000) * cap); b.at = now;
      if (b.n < 1) return false; // vượt trần tin / giây của loại này: bỏ (người gọi coi như chưa gửi, nhịp sau gửi lại)
      b.n--; ws.send(JSON.stringify(msg)); return true;
    },
    onReload(fn) { listeners.reload.add(fn); return () => listeners.reload.delete(fn); },
    onStatus(fn) { listeners.status.add(fn); return () => listeners.status.delete(fn); },
    onPeople(fn) { listeners.people.add(fn); return () => listeners.people.delete(fn); },
    onMessage(fn) { listeners.message.add(fn); return () => listeners.message.delete(fn); },
    onBudget(fn) { listeners.budget.add(fn); return () => listeners.budget.delete(fn); },
    close() { closedByUs = true; ws?.close(); },
  };
}
