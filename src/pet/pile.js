// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Dọn phân đồng đội (vận hành duyệt). Chunk riêng, nạp khi bấm cục ≥ 3 giờ.
// Luật tuổi cục: < 3 giờ một mình (6.1b); 3 → 8 giờ cần 2 người, > 8 giờ cần 3 người. thiết kế 11c (30/10): mỗi pet 2 ĐÁM THEO MỨC (👥2 = mọi cục 3–8 giờ,
// 👥3 = mọi cục > 8 giờ); một trận = một đám, need = mức, mốc `pile` = cục già nhất của đám, Worker chỉ xoá đám đó. Kênh relay 'pile:<pet>' dùng chung 2 đám,
// mọi tin mang d.tier (relay chuyển nguyên d, không đổi relay); máy nhận bỏ tin của đám khác.
// Luồng: bấm cục → tự chạy tới (vòng 1 m) → đếm người đứng quanh từ vị trí relay sẵn có (0 tin) → đủ thì nút DỌN → 1 tin relay 'go' →
// thanh chung 100 (👥 2) / 200 (👥 3), mỗi cú Space / bấm nút DỌN của bất kỳ ai +5, gộp số cú 333 ms thành 1 tin 'tap' (≤ 3 tin / s / người), ngừng bấm ≥ 1 s thì tụt 5 / s,
// trận ≤ 20 s. Đầy thanh: mỗi người đã góp tự gửi 1 act 'pile' {pet, taps, ms} (Worker gom, đủ need người khác nhau thì xoá + chia điểm Lao công).
// Relay ≥ 70 % hạn mức, không nối, hoặc relay báo 'off' (quá 10.000 tin pile / ngày): cục cần đồng đội tạm khoá (vận hành).
// Giao diện ("không quan tâm shit của ai, chỉ quan tâm dọn được"): một thẻ HUD cố định ở giữa đáy màn hình (không gắn thế giới, không đè thẻ tên)
// chỉ hiện khi mình đứng trong vòng: "🧹 Cùng dọn K cục · k/N" + ô người + 📣 Gọi đồng đội (1 dòng chat sẵn có, ≤ 1 lần / 60 s) → thanh + nút hồng DỌN! [Space] → "✨ Sạch bong!" 1,5 s.
// ring = bán kính "đứng quanh" tính từ BẤT KỲ cục nào của đám ("đủ người đứng gần nhau một chút quanh đống là bấm Space dọn, không cần click trúng"; 1,0 → 1,8 m)
// garden.js TEAM_R phải bằng ring (vòng đất + tự mở chế độ tụ người), scripts/check-pile.mjs kiểm.
export const PILE = { h2: 3, h3: 8, ring: 1.8, near: 1.8, away: 3.0, stand: 0.7, goal2: 100, goal3: 200, per: 5, decay: 5, idleS: 1, maxS: 20, sendMs: 333, holdS: 10, budgetMax: 0.7, outMs: 300, doneMs: 1500, callS: 60 };
export const needOf = (ageMs) => (ageMs < PILE.h2 * 3_600_000 ? 0 : ageMs <= PILE.h3 * 3_600_000 ? 2 : 3);
/** Ai đang đứng quanh đám (≤ PILE.ring tới cục nào đó của đám): tên mình (me) + người khác (others: [{ name, x, z }], vị trí relay sẵn có, 0 tin mới). */
export function crowdOf(me, meName, others, list) {
  const near = (p) => list.some((q) => Math.hypot(p.x - q.x, p.z - q.z) <= PILE.ring), names = new Set();
  if (me && near(me)) names.add(meName);
  for (const o of others) if (o && near(o)) names.add(o.name);
  return names;
}
// 💡 Aha trợ lý = +1 người ảo (làn 3): người mượn Aha đứng trong vòng thì đám tính thêm 1 người (Worker chỉ nhận cờ aha:1 trong lượt của người mượn, +1 / đám).
export const AHA_SEAT = '💡 Aha';
/** Thêm Aha (+1, một lần) vào tập người đứng quanh khi người đang mượn Aha (holder) ở trong tập. */
export const withAha = (names, holder) => { if (holder && names.has(holder)) names.add(AHA_SEAT); return names; };
// Worker không nhận cờ Aha (mượn lại trong 5 phút nghỉ, rules.AHA.gapMs): máy người mượn thôi tính / gửi Aha tới hết nghỉ (QA).
export const AHA_REST_MS = 5 * 60_000;
/** Mốc hết nghỉ Aha mới sau một lần chốt: đã gửi cờ mà Worker không trả aha:true (và không phải 'done') → now + 5 phút; còn lại giữ mốc cũ. */
export const ahaRestAfter = (sent, res, now, prev = 0) => (sent && res && !res.aha && res.why !== 'done' ? now + AHA_REST_MS : prev);
let ahaRest = 0; // mốc (Date.now) hết nghỉ Aha ở máy này
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
let callAt = 0; // 📣 lần gọi đồng đội gần nhất (mỗi người ≤ 1 lần / 60 s, giữ qua các trận trong phiên)

/** ctx: { THREE, host, store, relay(), meName(), others() → [{ name, x, z }], petPoops(petId) → [{ x, z, t }],
 *  nowT(), toast(msg), floatText(pos, text), onCleared(petId, res, mates), say?(text) → Promise (chat:send sẵn có), coin?: { icon, name } } */
export function createPile(ctx) {
  const { THREE, host } = ctx;
  const style = document.createElement('style');
  // Bản GỌN ("hơi to" → duyệt): rộng 290 px, 2 hàng, cao ~50–56 px, cách thanh công cụ 12 px
  style.textContent = `.pl-hud{position:fixed;left:50%;bottom:72px;transform:translateX(-50%);z-index:6;width:290px;max-width:calc(100vw - 32px);box-sizing:border-box;background:rgba(20,16,12,.92);color:#fff;border:2px solid #facc15;border-radius:12px;padding:7px 10px;font:600 11px Inter,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.45);pointer-events:auto;user-select:none}
.pl-hud[hidden],.pl-hud [hidden]{display:none!important}.pl-hud .r1,.pl-hud .r2{display:flex;align-items:center;gap:6px}.pl-hud .r2{margin-top:3px}
.pl-hud .t1{flex:1;min-width:0;font-size:14px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pl-hud .t2{flex:1;min-width:0;font-size:11px;font-weight:500;opacity:.88;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pl-hud .seats{display:flex;gap:3px}.pl-hud .seat{width:18px;height:18px;border-radius:50%;display:grid;place-items:center;font-size:10px;font-weight:800;box-sizing:border-box}.pl-hud .seat.on{background:#4ade80;border:1.5px solid #bbf7d0}.pl-hud .seat.off{border:1.5px dashed #94a3b8;color:#cbd5e1;background:rgba(148,163,184,.12)}
.pl-hud .tr{height:8px;border-radius:4px;background:#334155;overflow:hidden;margin-top:5px}.pl-hud .tr i{display:block;height:100%;width:0;background:linear-gradient(90deg,#facc15,#4ade80);transition:width .1s}
.pl-hud button{border:0;font:inherit;cursor:pointer}.pl-hud .call{background:none;color:#fde68a;padding:0;font-size:11px;font-weight:700;white-space:nowrap}.pl-hud .call:disabled{color:#94a3b8;cursor:default}
.pl-hud .go{border-radius:999px;padding:5px 10px;font-size:13px;font-weight:900;line-height:1;background:#ec4899;color:#fff;white-space:nowrap;box-shadow:0 3px 10px rgba(236,72,153,.45)}.pl-hud .go kbd{font:800 9px Inter,system-ui,sans-serif;background:rgba(255,255,255,.25);border-radius:4px;padding:1px 4px;margin-left:5px;vertical-align:1px}
.pl-hud .go.hit{animation:plHit .14s ease-out}@keyframes plHit{50%{transform:scale(1.1)}}.pl-hud .fx{font-size:16px;line-height:1}
.pl-hud.done{border-color:#4ade80}.pl-hud.lock,.pl-hud.solo{border-color:#94a3b8}.pl-hud.lock .t1{font-size:12px;font-weight:700;white-space:normal}.pl-hud-on .pg-toast{bottom:150px}`;
  document.head.appendChild(style);
  const hud = document.createElement('div'); hud.className = 'pl-hud'; hud.hidden = true;
  hud.innerHTML = '<div class="r1"><span class="t1"></span><span class="seats"></span><span class="fx"></span><button class="go" tabindex="-1"></button></div><div class="r2"><span class="t2"></span><button class="call" tabindex="-1"></button></div><div class="tr"><i></i></div>';
  document.body.appendChild(hud);
  const $ = (s) => hud.querySelector(s), H = { t1: $('.t1'), t2: $('.t2'), r2: $('.r2'), seats: $('.seats'), fx: $('.fx'), tr: $('.tr'), bar: $('.tr i'), call: $('.call'), go: $('.go') };
  let seatKey = '';
  // pointerdown + preventDefault: nút không giữ focus (Space không "bấm" nút thêm lần nữa), không lọt xuống cảnh (đi bộ / camera)
  hud.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.target.closest('button')) e.preventDefault(); });
  hud.addEventListener('click', (e) => e.stopPropagation());
  H.go.addEventListener('pointerdown', (e) => { if (e.button === 0) press(); });
  H.call.addEventListener('pointerdown', (e) => { if (e.button === 0) callMates(); });

  let cur = null; // { pet, need, goal, st: 'gather' | 'bar' | 'send' | 'done', pts, myTaps, parts: Map(name → taps), lastTap, t0, sendN, sendAt, lostAt, oldest, outAt, res }
  let locked = false, hint = null; // hint: thẻ khoá (relay tiết kiệm / hết lượt) khi đứng sát mà không mở được dọn chung
  let soloQ = null, soloFn = null, soloOut = 0; // cục 1 người (< 3 giờ) mình đang đứng ≤ 1 m: thẻ gọn "🧹 Dọn" + nút "Dọn [Space]" → garden dọn theo luồng cũ (sweep / cleanList)

  const relayOk = () => { const r = ctx.relay(); return !!r?.connected && r.has?.('pile') && !(r.budget >= PILE.budgetMax) && !locked; };
  const teamPoops = (pet, tier) => { const t = ctx.nowT(); return ctx.petPoops(pet).filter((q) => needOf(t - q.t) === tier); }; // cục của một đám (pet, mức)
  const tp = () => teamPoops(cur.pet, cur.tier);
  const crowd = (list) => withAha(crowdOf(host.getMe?.(), ctx.meName(), ctx.others(), list), Date.now() < ahaRest ? null : ctx.aha?.()?.holder); // ai đang đứng quanh (vị trí relay sẵn có, 0 tin mới) + Aha nếu người mượn ở trong vòng
  function watch(pet, on) { const r = ctx.relay(); if (r?.connected) r.send({ t: 'watch', table: `pile:${pet}`, on }); }
  function send(k, d) { const r = ctx.relay(); return !!r?.send?.({ t: 'pile', pet: cur?.pet, k, d: { ...d, tier: cur?.tier } }); }
  // Thẻ dọn chung đang "rảnh" (không có trận, hoặc đang tụ người mà mình không đứng trong vòng: tự mở trong 2,5 m) thì nhường thẻ gọn cục 1 người.
  const teamIdle = () => !cur || (cur.st === 'gather' && !crowd(tp()).has(ctx.meName()));
  const soloLive = () => !!soloQ && !soloOut && !hint && teamIdle();
  // (cục 1 người): garden gọi mỗi khung với cục gần nhất ≤ 1 m (hoặc null). Thẻ dọn chung / thẻ khoá được ưu tiên.
  function solo(q, fn) {
    if (q) { soloQ = q; soloFn = fn; soloOut = 0; if (soloLive() && (hud.hidden || !hud.classList.contains('solo'))) renderSolo(); }
    else if (soloQ && !soloOut) soloOut = performance.now();
  }
  function renderSolo() {
    hud.className = 'pl-hud solo'; H.t1.textContent = '🧹 Dọn'; H.r2.hidden = true; H.seats.textContent = ''; seatKey = ''; H.fx.textContent = '';
    H.tr.hidden = true; H.go.hidden = false; H.go.className = 'go'; H.go.innerHTML = 'Dọn<kbd>Space</kbd>'; show(true);
  }
  const bump = () => { H.go.classList.remove('hit'); void H.go.offsetWidth; H.go.classList.add('hit'); };
  function show(on) { if (hud.hidden === !on) return; hud.hidden = !on; document.body.classList.toggle('pl-hud-on', on); }

  // Bấm cục ≥ 3 giờ (garden.queueClean): chạy tới điểm cách cục 0,7 m theo góc riêng của mình (4 chỗ không chồng), rồi mở chế độ tụ người.
  // auto: mình tự đi tới sát cục (không bấm) → mở chế độ tụ người tại chỗ, không chạy tới; đi xa > PILE.away thì tự thôi (đứng sát phải luôn có dấu hiệu).
  function join(pet, q, auto = false) {
    if (!relayOk()) { const msg = locked ? '🔒 Hôm nay hết lượt dọn chung, để mai nhé' : '🔒 Relay đang tiết kiệm, cục này cần đồng đội nên để sau nhé'; if (auto) showHint(q, msg); else ctx.toast(msg); return false; }
    const tier = needOf(ctx.nowT() - q.t), list = tier ? teamPoops(pet, tier) : []; if (!list.length) return false;
    if (cur && (cur.pet !== pet || cur.tier !== tier)) leave(false);
    const need = tier; // một nguồn số: mức của đám (huy hiệu / tooltip / thẻ / Worker cùng số)
    if (!cur) { cur = { pet, tier, need, goal: need >= 3 ? PILE.goal3 : PILE.goal2, st: 'gather', pts: 0, myTaps: 0, parts: new Map(), lastTap: 0, t0: 0, sendN: 0, sendAt: 0, lostAt: 0, outAt: 0, auto }; watch(pet, true); }
    else if (!auto) cur.auto = false;
    hint = null;
    if (auto) { render(); return true; }
    const a = ((hash(ctx.meName()) % 4) * Math.PI) / 2 + 0.4, x = q.x + Math.sin(a) * PILE.stand, z = q.z + Math.cos(a) * PILE.stand;
    host.walkTo?.(x, z, Math.atan2(q.x - x, q.z - z));
    render(); return true;
  }
  function leave(say) {
    if (!cur) return; watch(cur.pet, false); if (cur.st === 'bar') send('bye');
    cur = null; show(false); host.dirty?.();
    if (say) ctx.toast('Thôi, không dọn chung nữa');
  }
  function showHint(q, msg) {
    hint = { x: q.x, z: q.z }; hud.className = 'pl-hud lock';
    H.t1.textContent = msg; H.r2.hidden = true; H.seats.innerHTML = ''; seatKey = ''; H.fx.textContent = ''; H.tr.hidden = true; H.go.hidden = true;
    show(true);
  }
  function openBar() { if (!cur || cur.st === 'bar') return; Object.assign(cur, { st: 'bar', pts: 0, t0: performance.now(), lastTap: performance.now(), myTaps: 0, parts: new Map(), lostAt: 0 }); render(); }
  function seats(names, need) {
    const list = [...names], key = `${need}|${list.join('|')}`; if (key === seatKey) return; seatKey = key;
    H.seats.textContent = '';
    for (let i = 0; i < Math.max(need, list.length); i++) {
      const s = document.createElement('span'); s.className = `seat ${list[i] ? 'on' : 'off'}`; s.textContent = list[i] === AHA_SEAT ? '💡' : list[i] ? '🙂' : '?'; s.title = list[i] === AHA_SEAT ? 'Aha trợ lý giúp 1 người' : list[i] || 'Còn trống';
      H.seats.appendChild(s);
    }
  }
  function render() {
    if (!cur) return;
    const fin = cur.st === 'send' || cur.st === 'done';
    const list = fin ? [] : tp(); if (!fin && !list.length) return leave(false);
    if (list.length) cur.oldest = list.reduce((a, b) => (b.t < a.t ? b : a));
    const here = fin ? new Set(cur.parts.keys()) : crowd(list), meIn = here.has(ctx.meName()), n = here.size, need = cur.need, now = performance.now();
    // Thẻ chỉ hiện khi mình đứng trong vòng (ra khỏi vòng: tắt sau 0,3 s, huy hiệu trên đống hiện lại); trận đang chốt / xong thì giữ tới khi tắt
    if (meIn || fin) cur.outAt = 0; else cur.outAt ||= now;
    const vis = fin || meIn || now - cur.outAt < PILE.outMs;
    H.fx.textContent = '';
    if (fin) { // xong: "✨ Sạch bong! Cả N người" + 1 dòng Công Đức / Lao công
      hud.className = `pl-hud${cur.st === 'done' ? ' done' : ''}`; seats([], 0); H.go.hidden = true; H.tr.hidden = true; H.r2.hidden = false; H.call.hidden = true;
      const k = Math.max(need, cur.parts.size), r = cur.res, cn = ctx.coin || { icon: '🪷', name: 'Công Đức' };
      if (cur.st === 'send') { H.t1.textContent = '💥 BÙM!'; H.t2.textContent = 'Đang chốt…'; }
      else {
        // Chỉ "Sạch bong!" khi Worker báo xoá thật (người đứng xem không bấm cú nào thì Worker trả wait, cục còn)
        if (r?.cleared) { H.t1.textContent = `✨ Sạch bong! Cả ${k} người${r.aha ? ' (có 💡 Aha)' : ''}`; H.fx.textContent = '🎉'; H.t2.textContent = `${r.coin ? `+${r.coin} ${cn.icon} ${cn.name} · ` : ''}+${r.pts || 0} điểm Lao công`; }
        else if (r?.wait && cur.ahaNo) { hud.className = 'pl-hud'; H.t1.textContent = '⏳ Aha cần nghỉ 5 phút'; H.t2.textContent = 'Lần này cần thêm người thật cùng dọn'; }
        else if (r?.wait) { hud.className = 'pl-hud'; H.t1.textContent = '⏳ Đã góp, chờ đồng đội'; H.t2.textContent = 'Mỗi người cần bấm ít nhất 1 cú'; }
        else { hud.className = 'pl-hud'; H.t1.textContent = '⏳ Thanh đầy rồi!'; H.t2.textContent = 'Lần sau bấm cùng nhé: mỗi người cần ≥ 1 cú'; }
      }
    } else {
      hud.className = 'pl-hud';
      const full = n >= need || cur.st === 'bar';
      // đủ người: "🧹 Space: dọn (N/N)" cạnh nút DỌN; thiếu: "🧹 Dọn chung (k/N) · K cục" + hàng 2 "Cần thêm M người đứng quanh"
      const ah = here.has(AHA_SEAT) ? ' · 💡 Aha giúp' : '';
      H.t1.textContent = full ? `🧹 Space: dọn (${Math.min(n, need)}/${need})${ah}` : `🧹 Dọn chung (${n}/${need})${list.length > 1 ? ` · ${list.length} cục` : ''}`;
      if (full) { // đủ người / đang có thanh: hàng 1 chữ + nút hồng DỌN, hàng 2 thanh 8 px
        seats([], 0); H.go.hidden = false; H.go.className = 'go'; H.go.innerHTML = 'DỌN!<kbd>Space</kbd>'; H.r2.hidden = true; H.tr.hidden = false;
        H.bar.style.width = `${cur.st === 'bar' ? Math.min(100, Math.round((cur.pts / cur.goal) * 100)) : 0}%`;
      } else { // thiếu người: hàng 1 chữ + ô người 18 px, hàng 2 "Cần thêm M người" + 📣
        seats(here, need); H.go.hidden = true; H.tr.hidden = true; H.r2.hidden = false; H.call.hidden = false;
        H.t2.textContent = `Cần thêm ${need - n} người đứng quanh${ah ? ` · 💡 Aha giúp 1/${need}` : ''}`;
        const left = Math.ceil((callAt + PILE.callS * 1000 - Date.now()) / 1000);
        H.call.disabled = left > 0; H.call.textContent = left > 0 ? `📣 Đã gọi · ${left}s` : '📣 Gọi đồng đội';
      }
    }
    if (!vis && soloLive()) renderSolo(); else show(vis); // ngoài vòng dọn chung mà đứng sát cục 1 người: thẻ gọn
    host.dirty?.();
  }
  // 📣 Gọi đồng đội (chủ sản phẩm cho CÓ, qua Aha 12:20): 1 dòng chat thường bằng chat:send sẵn có, ≤ 1 lần / 60 s mỗi người; 0 hàm / bảng / tin relay mới
  function callMates() {
    if (!cur || cur.st !== 'gather' || Date.now() - callAt < PILE.callS * 1000 || !ctx.say) return;
    const lack = Math.max(1, cur.need - crowd(tp()).size);
    callAt = Date.now(); render();
    Promise.resolve(ctx.say(`💩 Ai ra Vườn Pet cùng dọn với mình! (cần thêm ${lack} người)`)).catch(() => { callAt = 0; ctx.toast('Chưa gửi được, thử lại nhé'); render(); });
  }
  // Một cú DỌN (Space hoặc bấm nút hồng). Đang tụ người mà đủ người: cú đầu mở thanh cho cả nhóm (tin 'go', như nút "Dọn phân thôi!" cũ) và tính luôn +5.
  function press() {
    if (soloLive()) { bump(); soloFn?.(soloQ); return true; } // cục 1 người
    if (!cur || (cur.st !== 'bar' && cur.st !== 'gather')) return false;
    const list = tp(), here = crowd(list); if (!here.has(ctx.meName())) return false;
    if (cur.st === 'gather') {
      if (here.size < cur.need) return false;
      if (!send('go', { need: cur.need })) { ctx.toast('Relay chưa sẵn sàng, bấm lại nhé'); return false; }
      openBar();
    }
    if (here.has(AHA_SEAT)) cur.aha = true; // lượt có Aha: người mượn gửi cờ aha:1 lúc chốt
    const now = performance.now(); cur.myTaps++; cur.sendN++; cur.pts += PILE.per; cur.lastTap = now;
    cur.parts.set(ctx.meName(), (cur.parts.get(ctx.meName()) || 0) + 1);
    host.actPose?.('scoop', 120); if (cur.oldest) ctx.floatText(new THREE.Vector3(cur.oldest.x, 0.3, cur.oldest.z), `+${PILE.per}`);
    bump();
    if (cur.pts >= cur.goal) finish(); else render();
    return true;
  }
  // Space: khi đang tụ người hoặc có thanh, không gõ chữ. Trả true = đã dùng phím (garden chặn phím game / đi).
  function onKey(e) {
    if (host.inGame?.()) return false; // đang chơi game / gym: Space là phím của game
    if (soloLive() && e.code === 'Space' && !e.repeat && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '') && !document.activeElement?.isContentEditable) { e.preventDefault(); press(); return true; }
    if (!cur || (cur.st !== 'bar' && cur.st !== 'gather') || e.code !== 'Space' || e.repeat || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable) return false;
    if (cur.st === 'gather') { const here = crowd(tp()); if (!here.has(ctx.meName()) || here.size < cur.need) return false; } // chưa đủ người: Space vẫn là phím thường
    e.preventDefault(); press(); return true;
  }
  function onMsg(m) {
    if (m?.t !== 'pile' || !cur || m.pet !== cur.pet) return;
    if (m.k !== 'off' && m.d?.tier != null && m.d.tier !== cur.tier) return; // tin của đám kia cùng pet (máy cũ chưa gửi tier: nhận như trước)
    if (m.k === 'off') { locked = true; ctx.toast('🔒 Hôm nay hết lượt dọn chung, để mai nhé'); return leave(false); }
    if (m.k === 'go') { const list = tp(); if (crowd(list).has(ctx.meName())) openBar(); return; }
    if (cur.st !== 'bar') return;
    if (m.k === 'tap') { const n = Math.max(0, Math.min(40, m.d?.n | 0)); cur.parts.set(m.from, (cur.parts.get(m.from) || 0) + n); cur.pts += n * PILE.per; cur.lastTap = performance.now(); if (cur.pts >= cur.goal) finish(); else render(); }
    else if (m.k === 'done') finish();
  }
  function done(c, res) { if (cur !== c) return; c.st = 'done'; c.res = res; render(); setTimeout(() => { if (cur === c) leave(false); }, PILE.doneMs); }
  async function finish() {
    if (!cur || cur.st !== 'bar') return;
    const c = cur; c.st = 'send'; flushTaps(true); send('done'); render();
    if (!c.myTaps) { ctx.onCleared(c.pet, { wait: true, quiet: true }, []); done(c, null); return; } // không góp cú nào: chỉ xem (vẫn đọc lại vườn để cục biến sớm)
    try {
      const a = c.aha ? ctx.aha?.() : null; // chỉ máy người mượn có ms (đã mượn bao lâu)
      const flag = a?.ms != null && Date.now() >= ahaRest; // đang nghỉ Aha thì không gửi lại cờ
      const res = await ctx.store.pile({ pet: c.pet, pile: c.oldest?.t, taps: c.myTaps, ms: Math.round(performance.now() - c.t0), ...(flag ? { aha: 1, ahaMs: Math.max(0, Math.round(a.ms)) } : {}) });
      const r0 = ahaRest; ahaRest = ahaRestAfter(flag, res, Date.now(), ahaRest); c.ahaNo = ahaRest !== r0;
      ctx.onCleared(c.pet, res, [...c.parts.keys()].filter((n) => n !== ctx.meName()));
      done(c, res);
    } catch (err) { ctx.toast(err?.code === 'few' ? 'Thiếu người rồi, gọi lại nhé' : 'Chưa dọn được, thử lại nhé'); if (cur === c) leave(false); }
  }
  function flushTaps(force) {
    if (!cur || !cur.sendN) return; const now = performance.now();
    if (!force && now - cur.sendAt < PILE.sendMs) return;
    if (send('tap', { n: cur.sendN })) { cur.sendN = 0; cur.sendAt = now; }
  }
  function update(dt = 1 / 60) {
    const me = host.getMe?.();
    if (hint && !cur && (!me || Math.hypot(me.x - hint.x, me.z - hint.z) > PILE.away)) { hint = null; show(false); host.dirty?.(); }
    if (soloQ && soloOut && performance.now() - soloOut > PILE.outMs) { soloQ = soloFn = null; soloOut = 0; if (!cur && !hint) show(false); } // ra khỏi vòng: tắt sau 0,3 s
    if (!cur) return;
    const now = performance.now();
    if (cur.st === 'send' || cur.st === 'done') return;
    if (cur.auto && cur.st === 'gather' && me && !tp().some((q) => Math.hypot(me.x - q.x, me.z - q.z) <= PILE.away)) return leave(false);
    if (cur.st === 'bar') {
      flushTaps(false);
      const idle = (now - cur.lastTap) / 1000;
      if (idle > PILE.idleS) cur.pts = Math.max(0, cur.pts - PILE.decay * dt);
      const here = crowd(tp());
      if (here.size < cur.need) { cur.lostAt ||= now; if (now - cur.lostAt > PILE.holdS * 1000) { cur.st = 'gather'; ctx.toast('Thiếu người rồi!'); } } else cur.lostAt = 0;
      if ((now - cur.t0) / 1000 > PILE.maxS) { cur.st = 'gather'; ctx.toast('Lấy hơi rồi bấm lại!'); }
      if (cur.st === 'bar' && cur.pts <= 0 && idle > 2) cur.st = 'gather';
    }
    if (!(now - (cur.drawAt || 0) < 100)) { cur.drawAt = now; render(); }
  }
  return { join, leave, onKey, onMsg, update, press, solo, get soloOn() { return soloLive(); }, get active() { return !!cur; }, get pet() { return cur?.pet; }, get tier() { return cur?.tier; }, get hinting() { return !!hint; }, get idleAuto() { return !!cur && cur.auto && cur.st === 'gather'; }, get shown() { return !hud.hidden; } };
}
