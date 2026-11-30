// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Cờ đảo am · chơi với người qua relay (kiểu tin `co`; đề xuất vận hành; UX).
// Không máy chủ trọng tài: HAI máy cùng chạy luật (vua / tuong / caro .play kiểm nước hợp lệ), relay chỉ chuyển tin trong cùng bàn (watch 'co:<trò>').
// Ngân sách: 0 tin khi đang nghĩ (không heartbeat, đồng hồ mỗi máy tự đếm), 1 tin mỗi nước (kèm thời gian còn lại của người đi); người xem nằm trong `to`
// của tin nước đi nên không thêm tin. Hàng gửi giữ ≥ GAP_MS giữa hai tin (relay bỏ tin dồn hơn 0,3 s / tên).
// Ván: người mời tạo mã ván `mid`, chọn phe; hai lời mời chéo nhau thì cả hai theo mid nhỏ hơn (bắt đầu ngay). Không đi lại, không gợi ý.
// Kết thúc: luật (chiếu hết / 5 ô / hoà theo luật) · đồng ý hoà · chịu thua · hết giờ (đồng hồ bên kia về 0 + GRACE_MS) · rời bàn / rớt mạng quá AWAY_MS · lệch ván (huỷ, không tính).
export const CLOCK = { vua: [600_000, 5_000], tuong: [600_000, 5_000], caro: [300_000, 3_000] }; // [gốc, cộng mỗi nước] ms
export const TO_TRUST_MS = 5_000; // tin "bạn hết giờ" chỉ nhận khi đồng hồ của mình theo máy mình ≤ 5 s
export const GRACE_MS = 3_000, AWAY_MS = 60_000, ASK_MS = 60_000, DRAW_MS = 20_000, DRAW_EVERY = 10, EMO_MS = 3_000, GAP_MS = 350;
export const EMO = ['👍', '😅', '🤔', '😮', '🔥', '🙏'];
const BASE = 160; // mã hoá ô thành ký tự từ U+00A0 trở lên: JSON không phải thoát, 1 ký tự / ô (caro 25 × 25: ô 0..624 → U+00A0..U+0310)
// Cỡ bàn trong bắt tay (caro, 10/11): trò có M.sizes (cỡ của bản này trước, cỡ bản cũ cuối) gửi `n` trong ask / yes / st.
// Thiếu `n` = máy bản cũ ⇒ ván theo cỡ cũ (ván 15 × 15, hai máy khớp, không lệch ván); `n` lạ (bản mới hơn) ⇒ trả no `ver` (bên kia báo tải lại trang).
// Người nhận lời mời quyết cỡ (= `n` của lời mời nếu mình chơi được), người mời theo `n` trong yes (thiếu ⇒ cỡ cũ).
export function sizeIn(M, x) { const L = M?.sizes; if (!L) return undefined; if (x == null) return L[L.length - 1]; return L.includes(x) ? x : -1; }

// Nước đi ↔ chuỗi ngắn: cờ vua 2 ký tự (ô đi; ô đến + 128 × kiểu phong cấp), cờ tướng 2 ký tự, caro 1 ký tự.
const PR = [0, 5, 4, 3, 2]; // phong cấp: (không) / Hậu / Xe / Tượng / Mã (mã quân của vua.js)
export function encMove(game, m) {
  const c = (x) => String.fromCharCode(BASE + x);
  if (game === 'caro') return c(m.i);
  return c(m.f) + c(m.t + (game === 'vua' ? 128 * Math.max(0, PR.indexOf(m.pr || 0)) : 0));
}
export function decMove(game, s) {
  if (typeof s !== 'string') return null;
  const x = [...s].map((ch) => ch.charCodeAt(0) - BASE);
  if (x.some((v) => !(v >= 0 && v < 1024))) return null;
  if (game === 'caro') return x.length === 1 ? { i: x[0] } : null;
  if (x.length !== 2) return null;
  return game === 'vua' ? { f: x[0], t: x[1] % 128, pr: PR[x[1] >> 7] || 0 } : { f: x[0], t: x[1] };
}
// Bật / tắt kênh bàn 'co:<trò>' (relay chỉ chuyển tin co cho người đang watch cùng bàn). Sảnh Caro giữ kênh suốt lúc mở sảnh.
export function coWatch(relay, tb, on) { relay?.send({ t: 'watch', table: `co:${tb}`, on }); }
export const newMid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// o: { relay, M (luật trò: init / play), game, me (tên mình), oppAt() (tên người ngồi ghế chơi đối diện hoặc null), watcherAt() (tên người ngồi ghế xem),
//      on(ev, data) (sự kiện cho giao diện), now(), setTimer / clearTimer (thử nghiệm), watch: true = vào bàn bằng ghế xem,
// Sảnh Caro (-s, vận hành): lobby: true (sảnh giữ watch 'co:caro', tb chung 'caro', ván tách bằng mid / from / to)
//      host() (mình là chủ bàn: trả st cho người xem bất kể phe), open() (chủ đang chờ người: nhận ask lạ), watchHost (người xem: tên chủ bàn để xin bản ván) }
export function createNet(o) {
  const { relay, M, game, me } = o, tb = game, now = o.now || (() => Date.now()), setT = o.setTimer || setTimeout, clrT = o.clearTimer || clearTimeout;
  const emit = (ev, d) => { try { o.on?.(ev, d); } catch (e) { console.warn('[co-net]', e); } };
  const q = []; let lastSend = -1e9, qT = 0, closed = false, sent = 0;
  const flush = () => {
    qT = 0; if (closed && !q.length) return;
    const t = now(); if (t - lastSend < GAP_MS) { qT = setT(flush, GAP_MS - (t - lastSend)); return; }
    const m = q.shift(); if (!m) return;
    if (relay?.send(m)) { sent++; lastSend = t; } else if (m.retry !== false && relay?.connected) { q.unshift(m); qT = setT(flush, GAP_MS); return; }
    if (q.length) qT = setT(flush, GAP_MS);
  };
  const send = (k, to, d) => { const list = (Array.isArray(to) ? to : [to]).filter((n, i, a) => n && n !== me && a.indexOf(n) === i).slice(0, 3); if (!list.length) return; q.push({ t: 'co', tb, k, to: list, d }); if (!qT) flush(); };
  if (!o.lobby) coWatch(relay, tb, true);

  let G = null; // ván đang chơi / đang xem: { mid, side, names: [tên phe 0, tên phe 1], S, clk: [ms, ms], turnAt, t0, over, drawSent, drawFrom, drawAt, emoAt, awayAt, spect }
  let ask = null; // lời mời mình gửi: { mid, to, side, b2, at }
  let invite = null; // lời mời nhận: { mid, from, side (phe của mình), b2, at }
  let lastGame = null; // ván vừa xong (để "Đấu lại" đổi màu quân)
  const synced = new Set();
  const opp = () => (G && !G.spect ? G.names[G.side ^ 1] : null);
  let wat = []; // sảnh: ≤ 2 người xem (chủ bàn biết qua sync, khách biết qua st chủ gửi kèm `w`; relay `to` ≤ 3 = đối thủ + 2 người xem)
  const prune = () => { if (wat.length && o.present) wat = wat.filter((n) => o.present(n)); }; // người xem tắt tab / rớt mạng (không kịp gửi bye): bỏ khi không còn trong relay.people
  const audience = () => { if (o.lobby) { prune(); return [opp(), ...wat]; } const w = o.watcherAt?.(); return [opp(), w && w !== me ? w : null]; }; // đối thủ + người đang ngồi ghế xem (0 tin để biết)

  const myE = () => { const e = o.myElo?.(); return Number.isFinite(e) ? Math.round(e) : undefined; };
  function start(mid, side, b2, names, oppElo, n) {
    ask = null; invite = null;
    const [base] = CLOCK[game];
    G = { mid, side, names, oppElo: Number.isFinite(oppElo) ? oppElo : null, S: M.init({ block2: !!b2, n }), clk: [base, base], turnAt: now(), t0: now(), over: null, drawSent: -99, drawFrom: null, drawAt: 0, emoAt: 0, awayAt: 0, b2: !!b2 };
    emit('start', G);
    if (M.sizes && n !== M.sizes[0]) { const o2 = names[side ^ 1]; emit('note', `${o2} đang dùng bản cũ: ván này bàn ${n} × ${n} (nhắn ${o2} tải lại trang để chơi bàn ${M.sizes[0]} × ${M.sizes[0]})`); }
  }
  function finish(w, why, code) {
    if (!G || G.over) return;
    if (G.S.turn != null && !G.S.over) G.clk[G.S.turn] = clockOf(G.S.turn);
    G.over = { w, why, code }; G.S.over ||= { w, why }; if (G.S.over.w !== w) G.S.over = { w, why };
    if (!G.spect) lastGame = { opp: opp(), side: G.side };
    emit('end', G);
  }
  const clockOf = (side) => (!G ? 0 : G.over || G.S.over || G.S.turn !== side ? G.clk[side] : G.clk[side] - (now() - G.turnAt));
  const ruleEnd = () => { const ov = G.S.over; if (ov) finish(ov.w, ov.why, ov.w === -1 ? 'draw' : 'mate'); };
  const nameOf = (side) => G?.names[side] || '';

  // ---------- việc của người chơi ----------
  function invitePlay(to, iFirst, b2) {
    if (G && !G.over) return false;
    if (invite?.from === to) return accept();
    ask = { mid: newMid(), to, side: iFirst ? 0 : 1, b2: !!b2, at: now() };
    send('ask', to, { mid: ask.mid, g: game, s: ask.side, b2: ask.b2 ? 1 : 0, v: 1, e: myE(), ...(M.sizes ? { n: M.sizes[0] } : {}) });
    emit('asking', ask); return true;
  }
  function rematch(b2) { if (!lastGame?.opp) return false; return invitePlay(lastGame.opp, lastGame.side === 1, b2); } // đổi màu quân
  function cancelAsk() { if (!ask) return; send('no', ask.to, { mid: ask.mid }); ask = null; emit('idle'); }
  function accept(ov) { // ov (chủ bàn ở sảnh): { s: phe của mình, b2 } chủ quyết, gửi kèm 'yes' để khách theo
    if (!invite) return false;
    const iv = invite, side = ov && (ov.s === 0 || ov.s === 1) ? ov.s : iv.side, b2 = ov ? !!ov.b2 : iv.b2;
    send('yes', iv.from, { mid: iv.mid, e: myE(), ...(ov ? { s: side ^ 1, b2: b2 ? 1 : 0 } : {}), ...(M.sizes ? { n: iv.n } : {}) });
    start(iv.mid, side, b2, side === 0 ? [me, iv.from] : [iv.from, me], iv.e, iv.n); return true;
  }
  function decline() { if (!invite) return; send('no', invite.from, { mid: invite.mid }); invite = null; emit('idle'); }
  function move(m) {
    if (!G || G.over || G.spect || G.S.turn !== G.side) return null;
    const used = now() - G.turnAt, r = M.play(G.S, m); if (!r) return null;
    const mv = G.S.hist[G.S.hist.length - 1].m;
    G.clk[G.side] = Math.max(0, G.clk[G.side] - used) + CLOCK[game][1]; G.turnAt = now(); if (G.drawFrom) { G.drawFrom = null; emit('drawGone'); }
    const aud = audience(); send('mv', aud, { mid: G.mid, m: encMove(game, mv), c: Math.round(G.clk[G.side]), n: G.S.hist.length, ...(o.lobby && o.host?.() ? { w: wat } : {}) }); // sảnh: chủ gửi kèm danh sách người xem để khách bỏ người đã đi
    ruleEnd(); return r;
  }
  function offerDraw() {
    if (!G || G.over || G.spect || G.S.hist.length - G.drawSent < DRAW_EVERY) return false;
    G.drawSent = G.S.hist.length; send('draw', opp(), { mid: G.mid }); return true;
  }
  // Trả lời xin hoà. exp: tự từ chối vì hết DRAW_MS (hộp phải tự gỡ, đồng ý muộn thì báo hết hạn, không im lặng). Trả true nếu đã xử lý.
  function answerDraw(yes, exp = false) {
    if (!G || G.over) return false;
    if (!G.drawFrom) { if (yes) emit('note', 'Lời xin hoà đã hết hạn'); emit('drawGone'); return false; }
    G.drawFrom = null; emit('drawGone');
    if (yes) { send('dra', audience(), { mid: G.mid }); finish(-1, 'Hai bên đồng ý hoà', 'draw'); } else { send('dno', opp(), { mid: G.mid, ...(exp ? { exp: 1 } : {}) }); if (exp) emit('note', 'Lời xin hoà đã hết hạn'); }
    return true;
  }
  function resign() { if (!G || G.over || G.spect) return; send('res', audience(), { mid: G.mid }); finish(G.side ^ 1, `${me} chịu thua`, 'res'); }
  function emote(i) {
    if (!G || G.spect || !EMO[i] || now() - G.emoAt < EMO_MS) return false;
    G.emoAt = now(); send('emo', audience(), { mid: G.mid, e: i }); emit('emo', { from: me, e: EMO[i] }); return true;
  }
  // Rời bàn: đang chơi = chịu thua; đang mời / được mời thì báo bên kia; người xem chỉ thôi xem.
  function leave() {
    if (G && !G.over && !G.spect) resign();
    if (ask) cancelAsk();
    if (invite) decline();
    if (o.lobby && o.watch) { if (G?.spect) send('bye', G.names, { mid: G.mid, why: 'see' }); else if (o.watchHost) send('bye', o.watchHost, { mid: '', why: 'see' }); } // người xem rời (kể cả trước khi nhận st): hai người chơi / chủ bỏ khỏi `to` (1 tin)
    closed = true; if (!o.lobby) coWatch(relay, tb, false);
  }
  // Người xem: xin bản ván từ hai người chơi (chỉ người cầm phe 0 trả lời).
  function spectate(players) { const ps = players.filter(Boolean); if (ps.length) send('sync', ps, { v: 1 }); }

  // ---------- nhịp 4 lần / giây của giao diện: đồng hồ, hết giờ, rớt mạng, hạn lời mời / xin hoà ----------
  function tick() {
    const t = now(); if (o.lobby) prune();
    if (ask && t - ask.at > ASK_MS) { cancelAsk(); emit('note', 'Chưa ai trả lời lời mời'); }
    if (invite && t - invite.at > ASK_MS) { invite = null; emit('idle'); }
    if (!G || G.over) return;
    if (G.drawFrom && t - G.drawAt > DRAW_MS) answerDraw(false, true);
    const side = G.S.turn, left = clockOf(side);
    if (!G.spect && side === G.side && left <= 0) { send('to', audience(), { mid: G.mid, s: side }); return finish(side ^ 1, `${nameOf(side)} hết giờ`, 'time'); }
    if (!G.spect && side !== G.side && left <= -GRACE_MS) { send('to', audience(), { mid: G.mid, s: side }); return finish(side ^ 1, `${nameOf(side)} hết giờ`, 'time'); }
    if (!G.spect) {
      const here = o.oppAt?.() === opp();
      if (here) { if (G.awayAt) { G.awayAt = 0; emit('back', opp()); } }
      else if (!G.awayAt) { G.awayAt = t; emit('away', opp()); }
      else if (t - G.awayAt >= AWAY_MS) { send('bye', audience(), { mid: G.mid, why: 'away' }); return finish(G.side, `${opp()} rời bàn / rớt mạng`, 'leave'); }
    }
  }
  const awayLeft = () => (G && G.awayAt && !G.over ? Math.max(0, AWAY_MS - (now() - G.awayAt)) : 0);

  // ---------- tin đến ----------
  function onMsg(m) {
    if (closed || m?.t !== 'co' || m.tb !== tb || !m.from || m.from === me) return;
    const d = m.d || {}, from = m.from, mine = G && d.mid === G.mid;
    switch (m.k) {
      case 'ask': {
        if (typeof d.mid !== 'string' || d.g !== game || !(d.s === 0 || d.s === 1)) return;
        const n = sizeIn(M, d.n); if (n === -1) { send('no', from, { mid: d.mid, ver: 1 }); return; } // bản mới hơn mình: không vào ván lệch cỡ
        const busy = G && !G.over && !G.spect && from !== opp();
        if (o.lobby && (busy || (!o.open?.() && from !== lastGame?.opp))) { send('no', from, { mid: d.mid, full: 1 }); return; } // sảnh: mỗi người 1 bàn, bàn có người / đã đóng thì trả no ngay
        if (G && !G.over && !G.spect) { if (from === opp()) finish(G.side, `${from} rời ván (tải lại trang)`, 'leave'); else return; } // đối thủ mở ván mới khi ván cũ đang chạy = đã bỏ ván
        if (ask && ask.to === from) { if (d.mid < ask.mid) { invite = { mid: d.mid, from, side: d.s ^ 1, b2: !!d.b2, at: now(), e: d.e, n }; accept(); } return; } // mời chéo: theo mid nhỏ hơn
        invite = { mid: d.mid, from, side: d.s ^ 1, b2: !!d.b2, at: now(), e: d.e, n }; emit('invite', invite); return;
      }
      case 'yes': if (ask && ask.to === from && d.mid === ask.mid) { // chủ bàn ở sảnh gửi kèm phe / luật; cỡ bàn theo `n` (thiếu = bản cũ)
        const s = d.s === 0 || d.s === 1 ? d.s : ask.side, b2 = d.b2 == null ? ask.b2 : !!d.b2, n = sizeIn(M, d.n);
        if (n === -1) { send('bye', from, { mid: ask.mid, why: 'desync' }); ask = null; emit('note', `${from} dùng bản khác, cần tải lại trang để chơi bản mới`); emit('idle'); return; }
        start(ask.mid, s, b2, s === 0 ? [me, from] : [from, me], d.e, n); } return;
      case 'no':
        if (ask && ask.to === from && d.mid === ask.mid) { ask = null; emit('note', d.ver ? `Máy ${from} hoặc máy bạn đang dùng bản khác: cần tải lại trang để chơi bản mới` : d.full ? `Bàn của ${from} đã có người hoặc đã đóng` : `${from} để sau`); if (d.full) emit('full', from); emit('idle'); }
        if (invite && invite.from === from && d.mid === invite.mid) { invite = null; emit('idle'); }
        return;
      case 'mv': {
        if (!G || G.over) { if (G?.spect || o.watch) askSync(from, d.mid); return; }
        if (!mine) { if (G.spect) askSync(from, d.mid); return; }
        const side = G.S.turn;
        if (G.spect && G.names.includes(from) && d.n > G.S.hist.length + 1) { askSync(from, `${d.mid}:${d.n}`); return; } // người xem lỡ nước: xin lại bản ván
        if (G.names[side] !== from || d.n !== G.S.hist.length + 1) return; // không phải lượt người gửi / tin trùng
        const mv = decMove(game, d.m), r = mv && M.play(G.S, mv);
        if (!r) { if (!G.spect) send('bye', audience(), { mid: G.mid, why: 'desync' }); return finish(-2, 'Lệch ván giữa hai máy, ván bị huỷ', 'abort'); }
        if (Number.isFinite(d.c)) G.clk[side] = Math.max(0, Math.min(CLOCK[game][0] * 3, d.c));
        if (o.lobby && !G.spect && Array.isArray(d.w)) wat = d.w.filter((n) => typeof n === 'string' && n && n !== me).slice(0, 2);
        G.turnAt = now(); if (G.drawFrom) { G.drawFrom = null; emit('drawGone'); }
        emit('move', r); ruleEnd(); return;
      }
      case 'draw': if (mine && !G.over && !G.spect && from === opp()) { G.drawFrom = from; G.drawAt = now(); emit('draw', from); } return;
      case 'dra': if (mine && !G.over && (G.spect || (from === opp() && G.drawSent === G.S.hist.length))) finish(-1, 'Hai bên đồng ý hoà', 'draw'); return;
      case 'dno': if (mine && from === opp()) { emit('drawNo'); emit('note', d.exp ? `${from} không trả lời: từ chối hoà` : `${from} muốn đánh tiếp`); } return;
      case 'res': if (mine && !G.over) { const s = G.names.indexOf(from); if (s >= 0) finish(s ^ 1, `${from} chịu thua`, 'res'); } return;
      case 'to': { // hết giờ: chỉ tin người chơi cùng ván; báo CHÍNH MÌNH hết giờ thì đồng hồ máy mình cũng phải ≤ TO_TRUST_MS, không thì bỏ qua
        if (!mine || G.over || !(d.s === 0 || d.s === 1) || !G.names.includes(from)) return;
        const self = G.names[d.s] === from; // người gửi tự báo mình hết giờ: luôn nhận
        if (!self && (G.spect || d.s !== G.side || clockOf(d.s) > TO_TRUST_MS)) return; // tin "bạn hết giờ" mà máy mình còn giờ: bỏ (hai bên báo lệch → Convex bỏ ván)
        finish(d.s ^ 1, `${nameOf(d.s)} hết giờ`, 'time'); return;
      }
      case 'bye':
        if (d.why === 'see') { wat = wat.filter((n) => n !== from); return; } // người xem thôi xem
        if (mine && !G.over) { const s = G.names.indexOf(from); if (s < 0) return; // chỉ tin của người chơi
          if (d.why === 'desync') finish(-2, 'Lệch ván giữa hai máy, ván bị huỷ', 'abort');
          else if (d.why === 'away' && G.spect) finish(s, `${G.names[s ^ 1]} rời bàn / rớt mạng`, 'leave');
          else if (d.why === 'away') finish(-2, 'Hai máy mất liên lạc quá 60 s, ván bị huỷ', 'abort'); // mình nhận được tin nghĩa là mình vẫn online → huỷ ván, không tự nhận thua
          else finish(s ^ 1, `${from} rời bàn`, 'leave'); }
        return;
      case 'emo': if ((mine || (G?.spect && G.names.includes(from))) && EMO[d.e]) emit('emo', { from, e: EMO[d.e] }); return;
      case 'sync':
        if (!o.lobby) { if (G && !G.over && !G.spect && G.side === 0) send('st', from, snapshot()); return; }
        if (!G || G.over || G.spect || !o.host?.()) return; // sảnh: chủ bàn trả bất kể phe
        prune(); if (!wat.includes(from)) { if (wat.length >= 2) { send('st', from, { mid: G.mid, full: 1 }); return; } wat.push(from); }
        send('st', [from, opp()], { ...snapshot(), w: wat }); return; // gửi kèm khách (cùng 1 tin) để khách thêm người xem vào `to`
      case 'st':
        if (o.lobby && G && !G.spect && !G.over && d.mid === G.mid && from === opp()) { if (Array.isArray(d.w)) wat = d.w.filter((n) => typeof n === 'string' && n && n !== me).slice(0, 2); return; }
        if (d.full && o.watch) { emit('note', 'Bàn đủ người xem (tối đa 2)'); emit('full', from); return; }
        if ((!G || G.spect || G.over) && o.watch) loadSnapshot(d); return;
      default:
    }
  }
  function askSync(from, mid) { if (!o.watch || typeof mid !== 'string' || synced.has(mid)) return; synced.add(mid); send('sync', o.watchHost || from, { v: 1 }); }
  function snapshot() {
    const mv = G.S.hist.map((h) => encMove(game, h.m)).join('');
    const d = { mid: G.mid, names: G.names, b2: G.b2 ? 1 : 0, clk: [Math.round(clockOf(0)), Math.round(clockOf(1))], mv, ...(M.sizes ? { n: G.S.n } : {}) };
    return JSON.stringify(d).length <= 1000 ? d : { mid: G.mid, names: G.names, big: 1 };
  }
  function loadSnapshot(d) {
    if (!d || typeof d.mid !== 'string' || !Array.isArray(d.names) || d.names.length !== 2) return;
    synced.add(d.mid);
    if (d.big) { emit('note', 'Ván dài quá, đợi ván sau để xem nhé'); return; }
    const n = sizeIn(M, d.n); if (n === -1) { emit('note', 'Ván của bản khác: tải lại trang để xem'); return; }
    const S = M.init({ block2: !!d.b2, n }), w = game === 'caro' ? 1 : 2, s = String(d.mv || '');
    for (let i = 0; i < s.length; i += w) { const mv = decMove(game, s.slice(i, i + w)); if (!mv || !M.play(S, mv)) return emit('note', 'Không đọc được ván'); }
    G = { mid: d.mid, side: 0, names: d.names.map(String), S, clk: [Number(d.clk?.[0]) || 0, Number(d.clk?.[1]) || 0], turnAt: now(), t0: now(), over: null, spect: true, drawSent: -99, emoAt: 0, awayAt: 0 };
    emit('start', G); if (S.over) ruleEnd();
  }
  const off = relay?.onMessage?.(onMsg);
  return {
    invitePlay, rematch, cancelAsk, accept, decline, move, offerDraw, answerDraw, resign, emote, leave, spectate, tick, onMsg,
    clockOf, awayLeft, close() { closed = true; off?.(); clrT(qT); },
    get game() { return G; }, get ask() { return ask; }, get invite() { return invite; }, get opp() { return opp(); }, get lastGame() { return lastGame; },
    get sent() { return sent; }, get playing() { return !!G && !G.over && !G.spect; }, get watchers() { return wat.slice(); },
    // Kết quả để báo Convex (chỉ người chơi, ván không huỷ): { mid, opp, res, n, why, ms }
    result() { if (!G?.over || G.spect || G.over.code === 'abort') return null; const w = G.over.w; return { mid: G.mid, opp: opp(), res: w === -1 ? 'd' : w === G.side ? 'w' : 'l', n: G.S.hist.length, why: G.over.code, ms: Math.max(1, now() - G.t0) }; },
  };
}
