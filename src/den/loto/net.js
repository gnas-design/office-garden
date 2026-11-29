// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎱 Lô tô · chơi với nhau qua relay (kiểu tin `lt`, kênh 'lt:cv', vận hành duyệt).
// Không chơi với máy: bàn cần ≥ 2 người mới bắt đầu. "Cái" = người mở bàn (người thật), máy cái tự hô 1 số / 6 s (8 s khi relay ≥ 70 %)
// mỗi số 1 tin cho cả bàn. Vé + dãy bốc sinh từ seed (rules.js) nên không gửi vé; mọi máy tự kiểm kinh. File này không gọi Convex: ván có người kinh
// thì gọi o.onKq({ sd, w, v, r, k, ps, spect }) (cả khi đang giữ chỗ, màn chơi đóng) để play.js báo Elo (co:lotoResult, người thua, 1 lần / ván).
import { drawSeq, isKinh, MAX_VE, MAU } from './rules.js';

export const GAP_S = 6, GAP_SLOW_S = 8, MIN_NGUOI = 2, SEND_GAP_MS = 1100, SO_MIN_MS = 4700, TAKEOVER_MS = 4000, TAKEOVER_JITTER_MS = 6000, SYNC_GAP_MS = 30_000, PARK_MS = 30_000;
// (bỏ trần người): cái gửi sync cho một tên ≤ 1 lần / 30 s; tranh làm cái chỉ máy đang dùng (o.active), người không đứng đầu chờ ngẫu nhiên 4–10 s
// open bị từ chối thì không gửi lại `in` nếu đã gửi trong ván này. Đóng bảng: giữ chỗ PARK_MS (park) — mở lại trong lúc đó không tốn tin; quá thì rời bàn.

// o: { relay, me (tên mình), level() (bậc hạn mức 0..3, src/budget.js), on(ev, data), active() (tab đang hiện / có thao tác 3 phút), now(), setT(fn, ms), clrT(id), onKq(info) }
export function createLotoNet(o) {
  const now = o.now || Date.now, setT = o.setT || setTimeout, clrT = o.clrT || clearTimeout, me = o.me; let onEv = o.on; const emit = (ev, d) => onEv?.(ev, d), active = () => (o.active ? o.active() : true);
  const S = { inTable: false, host: null, roster: new Map(), phase: 'cho', seed: 0, seq: null, k: 0, players: new Set(), winners: [], gap: GAP_S, ve: 2, mau: 0, spect: false, sentIn: false };
  const syncAt = new Map(); let parkT = null; // tên → lần gửi sync gần nhất
  let q = [], lastSend = 0, lastSo = 0, flushT = null, drawT = null, takeT = null, sent = 0;
  const amHost = () => S.host === me;
  // Hàng đợi gửi: relay cho mỗi tên ≤ 1 tin / s và 'so' cách nhau ≥ 4,5 s; tin dồn được xếp hàng chứ không bị relay bỏ.
  function send(k, d, to) { q.push({ k, d, to }); flush(); }
  function flush() {
    if (flushT || !q.length) return;
    const t = now(), it = q[0], wait = Math.max(0, lastSend + SEND_GAP_MS - t, it.k === 'so' ? lastSo + SO_MIN_MS - t : 0);
    if (wait > 0) { flushT = setT(() => { flushT = null; flush(); }, wait); return; }
    q.shift(); lastSend = t; if (it.k === 'so') lastSo = t;
    if (o.relay?.send({ t: 'lt', k: it.k, d: it.d, ...(it.to ? { to: it.to } : {}) }) !== false) sent++;
    flush();
  }
  const watch = (on) => { if (o.relay?.send({ t: 'watch', table: 'lt:cv', on }) !== false) sent++; };
  const names = () => [...S.roster.keys()];
  const stopDraw = () => { if (drawT) clrT(drawT); drawT = null; };
  function newGame(seed, gap) { S.sentIn = false; S.phase = 'choi'; S.seed = seed; S.seq = drawSeq(seed); S.k = 0; S.gap = gap; S.winners = []; S.players = new Set(names()); S.spect = !S.players.has(me); emit('go', { seed, spect: S.spect }); }
  function applySo(k, n, pre) { if (S.phase !== 'choi' || !S.seq || k !== S.k + 1 || S.seq[k - 1] !== n) return false; S.k = k; pre?.(); emit('so', { k, n }); return true; } // pre: việc cần làm sau khi S.k đã đổi nhưng TRƯỚC khi báo giao diện (cái gửi `so`)
  function endGame(w, v, r) { const was = S.phase === 'choi'; stopDraw(); S.phase = 'xong'; S.winners = w; emit('kq', { w }); if (was && w.length === 1 && Number.isInteger(v) && Number.isInteger(r) && S.seq) o.onKq?.({ sd: S.seed, w: w[0], v, r, k: S.k, ps: [...S.players], spect: S.spect }); }
  function drawLoop() {
    stopDraw(); if (!amHost() || S.phase !== 'choi') return;
    drawT = setT(() => {
      drawT = null; if (!amHost() || S.phase !== 'choi') return;
      const k = S.k + 1, n = S.seq[k - 1]; applySo(k, n, () => send('so', { k, n })); // S.k đổi → gửi `so` → rồi mới báo giao diện: cái kinh ngay trong sự kiện `so` thì `kq` đứng sau `so` (máy khác cần đủ k số mới kiểm được kinh), còn kinh của người khác tới sau khi cái đã có S.k mới
      if (k >= 90 && S.phase === 'choi') { endGame([]); send('kq', { w: [] }); return; } // hết 90 số không ai kinh: ván kết thúc, KHÔNG tự mở ván mới (vận hành)
      drawLoop();
    }, (o.level?.() >= 1 ? GAP_SLOW_S : GAP_S) * 1000);
  }
  function becomeHost() { if (!S.inTable || S.host || !active()) return; S.host = me; S.roster.set(me, { v: S.ve, c: S.mau }); send('open', { v: S.ve, c: S.mau }); emit('host', me); } // chỉ máy đang dùng (tab hiện / có thao tác 3 phút) mới tranh làm cái
  function takeover() { // cái rời: người đứng đầu danh sách (theo tên) mở bàn ngay, người khác chờ TAKEOVER_MS rồi mới thử (relay chỉ nhận 1 cái)
    if (takeT) clrT(takeT); const first = names().sort()[0] === me;
    takeT = setT(() => { takeT = null; becomeHost(); }, first ? 300 : TAKEOVER_MS + Math.random() * TAKEOVER_JITTER_MS); // 4–10 s ngẫu nhiên
  }
  function syncFor(to) {
    if (S.phase === 'choi' && o.level?.() >= 1) return; // ≥ 70 %: không sync cho người vào giữa ván
    const t = now(); if (t - (syncAt.get(to) || -1e12) < SYNC_GAP_MS) return; syncAt.set(to, t); if (syncAt.size > 300) syncAt.clear(); // mỗi tên ≤ 1 sync / 30 s
    const d = { ph: S.phase, sd: S.seed, k: S.k, g: S.gap, n: [] };
    for (const nm of names()) { d.n.push(nm); if (JSON.stringify(d).length > 290) { d.n.pop(); break; } }
    send('sync', d, to);
  }
  function onMsg(m) {
    if (m?.t !== 'lt' || !S.inTable) return;
    const d = m.d || {}, from = m.from;
    switch (m.k) {
      case 'host': // relay trả riêng: ai đang làm cái
        if (d.h && d.h !== me) { S.host = d.h; S.roster.set(d.h, S.roster.get(d.h) || {}); S.roster.set(me, { v: S.ve, c: S.mau }); if (!S.sentIn) { S.sentIn = true; send('in', { v: S.ve, c: S.mau }); } emit('host', d.h); }
        else if (!d.h) becomeHost();
        return;
      case 'off': emit('off'); if (amHost() && S.phase !== 'choi' && S.roster.size <= 1) S.host = null; return;
      case 'open': if (takeT) { clrT(takeT); takeT = null; } S.host = from; S.roster.set(from, d); emit('host', from); return;
      case 'in': S.roster.set(from, { v: d.v, c: d.c }); emit('roster'); if (amHost()) syncFor(from); return;
      case 'bye':
        if (!d.stay) { S.roster.delete(from); S.players.delete(from); } emit('roster'); // bye chỉ do relay phát (tên đã rời hẳn, hoặc tab cái đóng: stay)
        if (d.h) { S.host = null; stopDraw(); if (S.phase === 'choi') { S.phase = 'cho'; emit('dung', from); } emit('host', null); takeover(); } // chỉ tin d.h
        return;
      default:
    }
    if (from !== S.host) return; // còn lại: tin của cái (relay đã chặn người khác gửi go / so / kq / sync)
    if (m.k === 'sync') { for (const nm of d.n || []) if (!S.roster.has(nm)) S.roster.set(nm, {}); if (d.ph === 'choi' && Number.isFinite(d.sd)) { newGame(d.sd, d.g || GAP_S); S.spect = true; S.players.delete(me); for (let i = 0; i < d.k; i++) applySo(i + 1, S.seq[i]); } else S.phase = d.ph === 'xong' ? 'xong' : 'cho'; emit('roster'); emit('sync'); }
    else if (m.k === 'go' && Number.isFinite(d.sd)) newGame(d.sd, d.g || GAP_S);
    else if (m.k === 'so') applySo(d.k, d.n);
    else if (m.k === 'kq' && Array.isArray(d.w)) endGame(d.w.filter((nm) => typeof nm === 'string' && (S.phase !== 'choi' || (d.v != null && d.w.length === 1 && isKinh(S.seed, nm, d.v, d.r, S.k))) /* kq có người thắng phải kèm vé / hàng đúng */).slice(0, 5), d.v, d.r);
  }
  // kinh người khác (máy nào cũng kiểm lại); cái nhận kinh đúng đầu tiên thì kết thúc ván
  function onKinh(m) {
    if (m?.t !== 'lt' || m.k !== 'kinh' || S.phase !== 'choi') return;
    const d = m.d || {}, ok = S.players.has(m.from) && isKinh(S.seed, m.from, d.v, d.r, S.k);
    emit('kinh', { name: m.from, ok });
    if (ok && amHost()) { endGame([m.from], d.v, d.r); send('kq', { w: [m.from], v: d.v, r: d.r }); }
  }
  const off = o.relay?.onMessage?.((m) => { if (m?.k === 'kinh') onKinh(m); else onMsg(m); });
  return {
    S, get sent() { return sent; }, onMsg: (m) => (m?.k === 'kinh' ? onKinh(m) : onMsg(m)),
    get isHost() { return amHost(); }, get canStart() { return amHost() && S.phase !== 'choi' && S.roster.size >= MIN_NGUOI && !(o.level?.() >= 2); },
    setOn(fn) { onEv = fn; }, // màn chơi mở lại (trong lúc giữ chỗ) gắn lại giao diện
    park(ms = PARK_MS) { if (parkT) clrT(parkT); parkT = setT(() => { parkT = null; this.leave(); }, ms); }, // đóng bảng: giữ chỗ, quá ms thì rời bàn
    unpark() { if (parkT) clrT(parkT); parkT = null; return S.inTable; },
    tryHost() { if (S.inTable && !S.host) becomeHost(); }, // có thao tác lại khi bàn chưa có cái
    join(ve = 2, mau = 0) { if (S.inTable) return; S.ve = Math.max(1, Math.min(MAX_VE, ve | 0)); S.mau = Math.max(0, Math.min(MAU.length - 1, mau | 0)); S.inTable = true; S.sentIn = false; S.roster.set(me, { v: S.ve, c: S.mau }); watch(true); },
    setVe(ve, mau) { S.ve = Math.max(1, Math.min(MAX_VE, ve | 0)); S.mau = Math.max(0, Math.min(MAU.length - 1, mau | 0)); S.roster.set(me, { v: S.ve, c: S.mau }); }, // đổi số vé / màu: chỉ máy mình (ván sau dùng; không gửi thêm tin)
    start() { if (!this.canStart) return false; const seed = (Math.random() * 2 ** 31) >>> 0; newGame(seed, o.level?.() >= 1 ? GAP_SLOW_S : GAP_S); send('go', { sd: seed, g: S.gap }); drawLoop(); return true; },
    kinh(v, r) { // tự kiểm trước: sai thì không gửi (báo "chưa kinh"), đúng thì gửi 1 tin (cái thì báo kết quả luôn)
      if (S.phase !== 'choi' || S.spect || !isKinh(S.seed, me, v, r, S.k)) { emit('sai'); return false; }
      if (amHost()) { endGame([me], v, r); send('kq', { w: [me], v, r }); } else send('kinh', { v, r, k: S.k });
      return true;
    },
    leave() { if (!S.inTable) return; stopDraw(); if (takeT) clrT(takeT); if (parkT) clrT(parkT); parkT = null; if (flushT) clrT(flushT); q = []; flushT = takeT = null; watch(false); S.inTable = false; S.host = null; S.roster.clear(); S.phase = 'cho'; off?.(); },
  };
}
