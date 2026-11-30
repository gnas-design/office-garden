// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Lớp lưu trữ Vườn Pet ở máy khách: nói chuyện với Worker `pet-worker/` (D1).
// Token HMAC do Convex `petAuth:token` cấp, giữ trong bộ nhớ (không localStorage), xin lại khi còn < 10 phút.
// Máy khách chỉ gửi ý định; mọi số do Worker tính. Làm mới vườn ≤ 1 lần / 60 s (do garden.js gọi), kèm ?v= để Worker trả `same`.
import { PET_URL } from '../config.js';

const REFRESH_MIN_MS = 15_000, TOKEN_SLACK_MS = 10 * 60_000, FLUSH_MS = 10_000, MAX_ACTS = 20; // thưởng gom 10 s / lần (trước 30 s); đọc vườn tối đa 15 s / lần (trước 60 s)
const rnd = (n = 16) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const b64uJson = (s) => { try { return JSON.parse(atob(s.replace(/-/g, '+').replace(/_/g, '/'))); } catch { return null; } };
async function sha16(s) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16); }

// session: getSession() của api.js ({ client, token, local }). Bản local (npm start) không có Convex: thử Worker bằng
// ?petdev=1[&peturl=http://localhost:8788] (server local ký token dev, xem server/index.js /__petdev; link xem thử không chứa token),
// hoặc cũ: ?peturl=…&pettoken=<token> (pet-worker/scripts/dev-token.mjs); không có thì Vườn Pet tắt.
export function createStore(session) {
  const q = new URLSearchParams(location.search);
  // ?petdev=1 (bản local): token dev do server local ký phía máy (GET /__petdev, chỉ khi bật PET_DEV_SECRET), không nằm trong URL.
  const petdev = session?.local && q.has('petdev');
  // peturl chỉ nhận localhost / 127.0.0.1: link ?petdev=1&peturl=<ngoài> không gửi token dev ra máy khác.
  const pu = q.get('peturl'), localUrl = (u) => { try { return ['localhost', '127.0.0.1'].includes(new URL(u).hostname); } catch { return false; } };
  const dev = session?.local && (q.get('pettoken') || petdev) ? { url: pu && localUrl(pu) ? pu : 'http://localhost:8788', token: q.get('pettoken') || null } : null;
  const base = (dev?.url || PET_URL || '').replace(/\/$/, '');
  let tk = null, tkPromise = null, roster = null, rosterSent = '', ver = null, last = null, lastAt = 0;
  // Hàng đợi hành động chăm sóc: gom theo một pet, gửi 1 lần / 30 s (hoặc khi đổi pet, rời vườn, đóng tab). `pending` giữ mã aid để thử lại không bị tính hai lần.
  let queue = [], qPet = null, qT0 = 0, qTimer = null, pending = null, onActed = null;
  // Chơi tự do: ở màn Đồng hành gom 60 s (batchMs), nơi khác 30 s. Worker chặn hai lần ghi play của một người cách < 50 s
  // nên lô có play gửi sớm hơn PLAY_GAP_MS kể từ lần play trước thì hoãn tới đủ giờ (không mất chạm).
  let batchMs = FLUSH_MS, playAt = 0, flushedAt = 0;
  const PLAY_GAP_MS = 52_000;

  async function token() {
    if (dev) {
      if (!dev.token && petdev) dev.token = (await (await fetch(`/__petdev?as=${encodeURIComponent(session.me?.name || '')}`, { cache: 'no-store' })).json()).token || null;
      return dev.token;
    }
    // Vé bị máy chủ cắt hạn tới đầu giờ khoá (capped): xin lại cũng ra cùng hạn, nên dùng tới sát hạn thay vì xin lại liên tục trong 10 phút cuối.
    if (tk && tk.exp * 1000 - Date.now() > (tk.capped ? 5_000 : TOKEN_SLACK_MS)) return tk.petToken;
    tkPromise ||= session.client.action('petAuth:token', { token: session.token })
      .then((r) => { tk = { ...r, capped: r.exp * 1000 - Date.now() <= TOKEN_SLACK_MS }; roster = r.roster; return r.petToken; })
      .finally(() => { tkPromise = null; });
    return tkPromise;
  }

  const lao = {}; // cache bảng Lao công theo tab
  async function call(method, path, body) {
    if (!base) throw Object.assign(new Error('off'), { code: 'off' });
    const headers = { Authorization: `Bearer ${await token()}` };
    if (body) headers['Content-Type'] = 'application/json';
    if (roster && roster !== rosterSent && path.startsWith('/garden')) headers['X-Pet-Roster'] = roster; // chỉ khi Worker báo rosterVer khác (xem garden())
    let res;
    try { res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined }); }
    catch { throw Object.assign(new Error('net'), { code: 'net' }); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) tk = null; // token hỏng / hết hạn: xin lại ở lần sau
      throw Object.assign(new Error(data.error || `http-${res.status}`), { code: data.error || `http-${res.status}`, status: res.status, data });
    }
    return data;
  }

  // Roster chỉ gửi khi Worker nói bản của nó khác bản mình giữ (rosterVer = sha256(emails.join(',')) cắt 16 ký tự).
  async function syncRoster(rosterVer) {
    if (!roster) return;
    const emails = b64uJson(roster.slice(3).split('.')[0])?.emails;
    rosterSent = emails && (await sha16(emails.join(','))) === rosterVer ? roster : ''; // khác thì để rosterSent rỗng: request /garden sau gửi kèm header
  }

  const RETRY_MS = [5000, 10_000, 20_000, 60_000], RETRY_GIVEUP_MS = 30 * 60_000; // thử lại lô lỗi tạm (phân tích mã 28/10: trước đây 5 s mãi không trần)
  async function flush(leaving = false) {
    clearTimeout(qTimer); qTimer = null;
    const hasPlay = (list) => list?.some((a) => a.t === 'play');
    if (!leaving && !pending && hasPlay(queue) && Date.now() - playAt < PLAY_GAP_MS) { qTimer = setTimeout(() => flush().catch(() => {}), PLAY_GAP_MS - (Date.now() - playAt)); return null; }
    if (!pending && queue.length) { pending = { aid: rnd(), acts: queue, at: Date.now(), tries: 0 }; queue = []; qPet = null; }
    if (pending && Date.now() - (pending.at || Date.now()) > RETRY_GIVEUP_MS) pending = null; // lô kẹt quá 30 phút (mất mạng lâu, Worker hỏng): bỏ, không thử mãi
    if (!pending) return null;
    const body = { aid: pending.aid, acts: pending.acts };
    if (leaving && base && (dev?.token || tk)) { // rời trang: "simple request" text/plain, token trong body (không preflight; header Authorization + keepalive có thể bị bỏ âm thầm)
      try { navigator.sendBeacon(`${base}/act`, new Blob([JSON.stringify({ ...body, token: dev?.token || tk.petToken })], { type: 'text/plain' })); pending = null; } catch { /* giữ pending, thử lại ở lần sau */ }
      return null;
    }
    try {
      const r = await call('POST', '/act', body);
      if (hasPlay(pending.acts)) playAt = Date.now();
      flushedAt = Date.now();
      pending = null; last = null; ver = null; // vườn đã đổi: lần garden() kế đọc đầy đủ
      onActed?.(r);
      if (queue.length && !qTimer) qTimer = setTimeout(() => flush().catch(() => {}), batchMs); // hành động xếp hàng trong lúc gửi lượt trước: hẹn gửi tiếp
      return r;
    } catch (e) {
      if (e.code === 'net' || e.code === 'busy' || e.status >= 500 || e.status === 401) { const k = Math.min(RETRY_MS.length - 1, pending.tries++); qTimer = setTimeout(() => flush().catch(() => {}), RETRY_MS[k]); } // tạm lỗi: giữ mã aid, thử lại lùi dần 5 → 10 → 20 → 60 s (401 mỗi lần thử gọi lại Convex lấy token)
      else if (e.status === 429) qTimer = setTimeout(() => flush().catch(() => {}), 30_000); // Worker chặn vì gửi quá dày (≤ 30 POST / phút): đợi rồi gửi lại, không mất hành động
      else pending = null; // 400 / 403 / 404 / 409 khác: bỏ, không gửi lại
      throw e;
    }
  }
  addEventListener('pagehide', () => { if (queue.length || pending) flush(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && (queue.length || pending)) flush(true); });

  return {
    get on() { return !!base; },
    set onActed(fn) { onActed = fn; },
    /** Nhịp gom lô (ms): 60 000 ở màn Đồng hành, 30 000 nơi khác. Áp cho lô mới bắt đầu. */
    set batchMs(ms) { batchMs = ms; },
    /** Lúc lô gần nhất gửi xong (ms): màn chải dùng để không báo thời gian lượt dài hơn khoảng từ lô trước. */
    get flushedAt() { return flushedAt; },
    /** Đưa một hành động vào hàng đợi (chỉ gửi ý định). a = { t: 'feed' | 'clean' | 'play' | ..., ... }. clean liên tiếp trên cùng pet gộp thành một (n tăng dần);
     *  play gộp thành một (cộng taps / snacks, giữ dt đầu để mốc thời gian các hành động sau không lùi). */
    act(petId, a) {
      if (queue.length && qPet !== petId) flush().catch(() => {});
      if (pending && pending.acts[0]?.pet !== petId) flush().catch(() => {}); // chưa gửi xong lượt cũ: đẩy đi trước
      const now = performance.now();
      if (!queue.length) { qT0 = now; qPet = petId; qTimer = setTimeout(() => flush().catch(() => {}), batchMs); }
      const dt = Math.round(now - qT0);
      const same = (a.t === 'clean' || a.t === 'play') && queue.find((x) => x.t === a.t);
      if (same && a.t === 'play') { same.taps += a.taps || 0; same.snacks += a.snacks || 0; }
      else if (same) Object.assign(same, a, { pet: petId, dt });
      else queue.push(a.t === 'play' ? { t: 'play', taps: a.taps || 0, snacks: a.snacks || 0, pet: petId, dt } : { ...a, pet: petId, dt });
      if (queue.length >= MAX_ACTS) flush().catch(() => {});
    },
    flush,
    get queued() { return queue.length + (pending ? pending.acts.length : 0); },
    /** Vườn (đã tính lười). force: bỏ giới hạn 1 lần / 60 s. Trả bản gần nhất khi gọi dồn. */
    async garden(force = false) {
      if (!force && last && Date.now() - lastAt < REFRESH_MIN_MS) return last;
      const d = await call('GET', `/garden${ver != null ? `?v=${ver}` : ''}`);
      lastAt = Date.now();
      if (d.same && last) last = { ...last, now: d.now, me: { ...d.me, ban: d.me?.ban ?? last.me?.ban }, // bản số Noel không đổi và nhánh same không trả: giữ bản đã có
         cleaners: d.cleaners ?? last.cleaners, titles: d.titles ?? last.titles, egg: d.egg ?? last.egg,
         statues: d.statues ?? last.statues, ban: 'ban' in d ? d.ban : last.ban, restPaid: 'restPaid' in d ? d.restPaid : last.restPaid }; // 🏆 tượng vàng / tạm gác xẻng: Worker trả cả ở nhánh same // 🥚 trứng đổi cả khi vườn không đổi (/egg/play không bump); bảng Lao công / danh hiệu đổi cả khi vườn không đổi
      else { last = d; ver = d.v; }
      if (d.rosterVer !== undefined) await syncRoster(d.rosterVer);
      return last;
    },
    /** Tóm tắt nhẹ (d6 FOMO): ô còn, hàng chờ, vị trí mình, lượt giữ chỗ. Worker cache 60 s, không ghi D1. */
    async summary() { return call('GET', '/garden/summary'); },
    /** Bảng Lao công tab Tuần / Tổng (GET /garden/cleaners, Worker cache 5 phút): máy giữ 5 phút mỗi tab. */
    async cleaners(range) { const c = lao[range]; if (c && Date.now() - c.at < 300_000) return c.d; const d = await call('GET', `/garden/cleaners?range=${range}`); lao[range] = { at: Date.now(), d }; return d; },
    /** Top 3 tuần các game: GET /top3 (Worker đọc kết quả đã chốt, không ghi); cache theo lần chốt ở src/top3.js. */
    async top3() { return call('GET', '/top3'); },
    /** Sau một hành động có ghi: lần garden() kế phải đọc đầy đủ. */
    dirty() { ver = null; lastAt = 0; },
    async adopt({ species, breed, name }) { const r = await call('POST', '/adopt', { aid: rnd(), species, breed, name }); this.dirty(); return r; },
    /** Đổi pet: bước 1 lấy mã xác nhận (Worker không ghi), bước 2 gửi mã + pet mới. */
    async swap({ species, breed, name }) { const a = await call('POST', '/swap', {}); const r = await call('POST', '/swap', { confirm: a.confirm, species, breed, name }); this.dirty(); return r; },
    async adoptBoard(pet) { const r = await call('POST', '/adopt-board', { aid: rnd(), pet }); this.dirty(); return r; },
    /** Dọn chung: gửi NGAY lượt của mình { pet, pile (mốc cục già nhất), taps, ms } (không gom lô). Worker trả { cleared, need, pts } hoặc { wait } (chờ đồng đội). */
    async pile({ pet, pile, taps, ms, aha, ahaMs }) { if (queue.length || pending) await flush().catch(() => {}); const r = await call('POST', '/act', { aid: rnd(), acts: [{ t: 'pile', pet, pile, taps, ms, dt: 0, ...(aha === 1 ? { aha, ahaMs } : {}) }] }); this.dirty(); const x = r.results?.[0] || {}; if (!x.ok && x.why === 'few') { const e = new Error('few'); e.code = 'few'; throw e; } return x; },
    async rename(name) { const r = await call('POST', '/rename', { aid: rnd(), name }); this.dirty(); return r; },
    async queue(join) { const r = await call('POST', '/queue', { join: !!join }); this.dirty(); return r; },
    /** 🥚 Nhặt trứng Píp (ai nhanh tay trước; 409 het / da-co / chua / co-pet). replace: đồng ý cho pet thường rời đi. x, z: vị trí mình (Worker chỉ kiểm là số, KHÔNG kiểm khoảng cách tới trứng: bảo mật chấp nhận, game vui). */
    async claimEgg(x, z, replace = false) { const r = await call('POST', '/egg/claim', { aid: rnd(), x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, ...(replace ? { replace: true } : {}) }); this.dirty(); return r; },
    /** 🔥 Hỗ trợ ấp: −20 phút, 1 lần / người / ngày (409 da-suoi). */
    /** 🎲 Chơi với trứng (chỉ chủ): −1 giờ ấp, nghỉ 1 giờ (egg.playNext). */
    async playEgg() { const r = await call('POST', '/egg/play', { aid: rnd() }); this.dirty(); return r; },
    async warmEgg() { const r = await call('POST', '/egg/warm', { aid: rnd() }); this.dirty(); return r; },
    wallet: (before) => call('GET', `/wallet${before ? `?before=${before}` : ''}`),
    call,
  };
}
let shared = null; // một store dùng chung (main.js tóm tắt vườn + src/top3.js bảng tuần): một token, một bộ lắng nghe pagehide
export const sharedStore = (session) => (shared ||= createStore(session));
