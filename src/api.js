// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
import { MEMBERS, TASKS, ROLES, defaultLook } from './data.js';
import { CONVEX_URL, RELAY_URL } from './config.js';
import { createRelay } from './relay.js';
import { createLocalSession } from './local.js';

const TOKEN_KEY = 'office-garden-token';
// Bản board đã tải gần nhất ({version, data}); mở lại app mà version chưa đổi thì dùng luôn, khỏi đọc lại ~175 KB từ Convex.
const BOARD_KEY = 'office-garden-board';
const sample = (error) => ({ source: 'sample', fetchedAt: null, members: MEMBERS, tasks: TASKS, error });

// Phiên đăng nhập hiện tại: bản deploy { client, token, me: { email, name, avatar }, relay }; chạy local thì phiên giả
// { …, local: true } của nhân vật mặc định (src/local.js), ?guest thì không có phiên (chỉ xem).
let session = null;
export const getSession = () => session;
// HTTP actions của Convex chạy trên domain .convex.site (dùng cho beacon khi đóng tab).
export const CONVEX_SITE_URL = CONVEX_URL.replace('.convex.cloud', '.convex.site');

// Lấy dữ liệu văn phòng.
// - Bản deploy (có CONVEX_URL): đăng nhập bằng email Linear + mật khẩu riêng, đọc dữ liệu từ Convex.
// - Chạy local: gọi /api/board của server Node, không cần đăng nhập (tự vào bằng nhân vật mặc định, xem src/local.js).
// Lỗi thì dùng dữ liệu mẫu và ghi lại lỗi để hiển thị trên giao diện.
export async function loadBoard(refresh = false) {
  if (CONVEX_URL) return loadFromConvex(refresh);
  let data;
  try {
    const res = await fetch(`/api/board${refresh ? '?refresh=1' : ''}`);
    data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  } catch (err) {
    data = sample(err.message);
  }
  if (!session) session = createLocalSession([...(data.members || []), ...(data.guests || [])]); // ?as= nhận cả khách (board.guests)
  return data;
}

let client = null;
function convexClient() {
  if (client) return Promise.resolve(client);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'vendor/convex.browser.js';
    s.onload = () => resolve((client = guardBlocked(new window.convex.ConvexClient(CONVEX_URL))));
    s.onerror = () => reject(new Error('Không tải được Convex client'));
    document.head.appendChild(s);
  });
}

const storage = {
  get: () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set: (v) => { try { localStorage.setItem(TOKEN_KEY, v); } catch { /* chế độ riêng tư */ } },
  // keepBoard: phiên hết hạn (đăng nhập lại ngay sau đó) thì giữ board đã lưu, khỏi tải lại cả ~175 KB (board:get); đăng xuất thì xoá.
  clear: (keepBoard = false) => { try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem('relay-ticket'); /* vé relay theo phiên (src/relay.js) */ if (!keepBoard) localStorage.removeItem(BOARD_KEY); } catch { /* chế độ riêng tư */ } },
};
const boardCache = {
  read() { try { return JSON.parse(localStorage.getItem(BOARD_KEY) || 'null')?.data ?? null; } catch { return null; } },
  set(data) { try { localStorage.setItem(BOARD_KEY, JSON.stringify({ version: data.version, data })); } catch { /* đầy / riêng tư */ } },
};
// Đọc board với ít byte nhất mà kết quả y hệt board:get:
//  1. board:meta (vài trăm byte): bản lưu đúng version -> dùng luôn (thời điểm đồng bộ + lỗi lấy mới).
//  2. Bản lưu cũ có taskHashes -> board:index (~12 KB) rồi board:tasks chỉ cho task mới / đổi hash, ghép theo thứ tự mới.
//  3. Không thì board:get (~175 KB). Lưu lại bản mới (kèm taskHashes) cho lần sau.
const PARTIAL_MAX = 120; // đổi nhiều hơn chừng này task thì tải cả board cho gọn
async function fetchBoard(c, token) {
  const meta = await c.query('board:meta', { token });
  const cached = boardCache.read();
  if (meta && cached?.version === meta.version) return { ...cached, fetchedAt: meta.fetchedAt ?? cached.fetchedAt, syncError: meta.syncError };
  if (meta && cached?.taskHashes && Array.isArray(cached.tasks)) {
    const idx = await c.query('board:index', { token });
    if (idx) {
      const need = idx.order.filter((id, i) => cached.taskHashes[id] !== idx.hashes[i]);
      if (need.length <= PARTIAL_MAX) {
        const byId = new Map(cached.tasks.map((t) => [t.id, t]));
        const got = need.length ? await c.query('board:tasks', { token, ids: need }) : { version: idx.version, tasks: [] };
        for (const t of got.tasks) byId.set(t.id, t);
        // version khác = cron vừa ghi chen giữa hai lần đọc -> tải cả board cho chắc.
        if (got.version === idx.version && idx.order.every((id) => byId.has(id))) {
          const data = {
            ...idx.head, tasks: idx.order.map((id) => byId.get(id)), taskHashes: Object.fromEntries(idx.order.map((id, i) => [id, idx.hashes[i]])),
            fetchedAt: idx.fetchedAt ?? cached.fetchedAt, version: idx.version, syncError: idx.syncError,
          };
          boardCache.set(data);
          return data;
        }
      }
    }
  }
  const data = await c.query('board:get', { token });
  if (data) boardCache.set(data);
  return data;
}
// Người tự đăng ký bằng email công ty (auth:me roster, theo thứ tự tham gia): thêm vào members như người "declared" (không task).
// Bộ phận chưa có trong ROLES hoặc "Khác" -> guests (nhân vật không có chỗ ngồi; văn phòng chưa dựng thì bỏ qua).
function withRoster(data, roster) {
  if (!roster?.length) return data;
  const taken = new Set(data.members.map((m) => m.name));
  const members = [...data.members], guests = [];
  [...roster].sort((a, b) => a.at - b.at).forEach((r, i) => {
    if (taken.has(r.name)) return;
    const def = { id: `u${i + 1}`, name: r.name, office: '', ...defaultLook(`self:${r.name}`), self: true, joinedAt: r.at };
    if (r.dept && ROLES[r.dept]) members.push({ ...def, role: r.dept });
    else guests.push(def);
  });
  return { ...data, members, guests };
}
const errText = (err) => String(err?.data ?? err?.message ?? err);
// Tạm khoá đăng nhập (Convex lib/team.js isBlocked): server vẫn ném câu cũ "…chạm trần hôm nay…" (giữ để khỏi deploy Convex)
// client nhận ra (BLOCK_RE) và chỉ cho người dùng thấy chữ "giờ vàng" (qua Aha), không bao giờ hiện câu "chạm trần".
const BLOCK_RE = /chạm trần hôm nay|giờ vàng làm việc/i;
const BLOCK_T1 = '⏰ Giờ vàng làm việc đã đến!';
const vnHM = (t) => new Date(t + 7 * 3_600_000).toISOString().slice(11, 16); // "HH:MM" giờ VN, không giây
// text: chữ chủ sản phẩm đặt ở trang cài đặt admin (auth:gate: chỉ thay đúng chuỗi `HH:MM`
// bằng giờ mở (chưa biết giờ thì "sau giờ làm"); luôn hiện bằng textContent (bảo mật điểm 6), không bao giờ innerHTML.
const blockT2 = (next, text = null) => {
  const at = next != null ? vnHM(Date.now() + next) : null;
  if (text) return at ? text.split('HH:MM').join(at) : text.split('lúc HH:MM').join('sau giờ làm').split('HH:MM').join('sau giờ làm');
  return `Office Garden tạm nghỉ trong giờ làm việc, hẹn gặp bạn ${at ? `lúc ${at}` : 'sau giờ làm'} nhé.`;
};
// Gỡ sau 30/10: chỉ ngày VN 30/10 màn khoá thêm dòng nhắc trứng Píp (qua Aha).
const BLOCK_T3 = (day = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)) => (day === '2026-10-30' ? '🥚 Đừng quên 18:15 hôm nay có pet Píp xuất hiện nhé!' : '');
const BLOCK_UI = `${BLOCK_T1} ${blockT2(null)}`; // một dòng cho màn đăng nhập / lỗi hàm
// Mọi query / mutation / action: lỗi khoá thì đổi sang chữ mới (toast / ô lỗi nào cũng không còn "chạm trần") và, khi đang trong app, hiện màn khoá.
function guardBlocked(c) {
  for (const k of ['query', 'mutation', 'action']) {
    const f = c[k].bind(c);
    c[k] = (...a) => f(...a).catch((e) => {
      if (!BLOCK_RE.test(errText(e))) throw e;
      if (session) showBlocked(null, c);
      throw Object.assign(new Error(BLOCK_UI), { data: BLOCK_UI });
    });
  }
  return c;
}
// Màn khoá phủ hết app (cả tab đang mở khi Convex vừa deploy cờ khoá): ngắt relay, không thử đăng nhập lại; nút đổi tài khoản xoá phiên trên máy này.
// g: kết quả auth:gate { next, text?, notice? } (hoặc null): next = ms tới lúc mở lại → tự tải lại trang lúc đó; text / notice = chữ chủ sản phẩm
// đặt ở trang cài đặt admin (null / thiếu = chữ mặc định; notice '' = không có dòng nhắc).
let blockedShown = false;
// Đóng luôn ConvexClient: tab mở từ trước giờ khoá không còn nhận / chạy lại query suốt khung khoá; mở lại thì tải lại trang.
// Chưa biết `next` (lỗi khoá tới từ hàm khác): hỏi auth:gate một lần để ghi đúng giờ hẹn rồi mới đóng client.
function showBlocked(g = null, client = session?.client, day, demo = false) {
  if (blockedShown) return; blockedShown = true;
  try { session?.relay?.close(); } catch { /* bỏ qua */ }
  const box = document.createElement('div');
  box.className = 'gate'; box.style.zIndex = '9999';
  box.innerHTML = `<div class="gate-card panel"><div class="brand"><span class="logo">◆</span>Office <em>Garden</em></div>
    <p><b>${BLOCK_T1}</b></p><p data-when></p><p data-note hidden></p><button type="button" class="secondary" data-other>Đăng nhập tài khoản khác</button></div>`;
  box.querySelector('[data-other]').onclick = () => { storage.clear(); location.reload(); };
  document.body.appendChild(box);
  const show = (r) => { // chữ chủ sản phẩm nhập: chỉ textContent
    const note = typeof r?.notice === 'string' ? r.notice : BLOCK_T3(day), el = box.querySelector('[data-note]');
    box.querySelector('[data-when]').textContent = blockT2(r?.next ?? null, typeof r?.text === 'string' ? r.text : null);
    el.textContent = note; el.hidden = !note;
    if (r?.next != null && !demo) setTimeout(() => location.reload(), Math.min(r.next + 3000, 2 ** 31 - 1));
  };
  const close = () => { try { client?.close()?.catch?.(() => {}); } catch { /* bỏ qua */ } };
  const tok = session?.token || storage.get();
  if (g?.next != null || !client || !tok) { show(g); close(); return; }
  show(g);
  client.mutation('auth:gate', { token: tok }).then((r) => { if (!r.open) show(r); }).catch(() => {}).finally(close);
}
// Khoá theo giờ VN: auth:gate là mutation (giờ thật, không cache), gọi lúc tải trang và tới mốc `next`; chỉ người
// thuộc nhóm khoá mới có `next` (người khác 1 lần gọi lúc tải, không hẹn giờ). Tab ẩn lâu rồi hiện lại thì kiểm lại (≤ 1 lần / 5 phút).
function watchGate(c, token, next) {
  if (next == null) return;
  let timer = 0, last = Date.now();
  const check = () => { last = Date.now(); c.mutation('auth:gate', { token }).then((g) => (g.open ? arm(g.next) : showBlocked(g, c))).catch(() => arm(60_000)); }; // lỗi: thử lại sau 1 phút
  const arm = (ms) => { clearTimeout(timer); if (ms != null) timer = setTimeout(check, Math.min(ms + 1500, 2 ** 31 - 1)); };
  arm(next);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !blockedShown && Date.now() - last > 300_000) check(); });
}
// Cổng giờ lúc tải trang (mức 2: KHÔNG "mở khi lỗi")
// - Convex bản cũ chưa có auth:gate → coi là mở (chưa có khoá theo giờ);
// - lỗi khác → thử lại 3 lần (1 s, 2 s, 4 s); vẫn lỗi thì hỏi vé relay (máy chủ kiểm giờ thật, chỉ ném lỗi khoá với người đang trong giờ khoá) →
//   lỗi khoá thì đóng; còn lại (người không bị khoá, relay chưa bật…) vẫn vào, rồi watchGate kiểm lại sau 30 s.
async function gateCheck(c, token) {
  for (let i = 0; i < 3; i++) {
    try { return await c.mutation('auth:gate', { token }); } catch (e) {
      const t = errText(e);
      if (/could not find|not found/i.test(t) && /gate/.test(t)) return { open: true, next: null };
      if (BLOCK_RE.test(t) || /chưa đăng nhập/i.test(t)) throw e;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
    }
  }
  try { await c.action('relayAuth:ticket', { token }); } catch (e) { if (BLOCK_RE.test(errText(e))) return { open: false, next: null }; }
  return { open: true, next: null, retry: true };
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

async function loadFromConvex(refresh) {
  const link = takeLink(); // xoá token khỏi thanh địa chỉ trước mọi lời gọi mạng
  let c;
  try {
    c = await convexClient();
  } catch (err) {
    return sample(err.message);
  }
  let token = storage.get();
  if (link) token = await login(c, link); // mở link trong email: làm bước kích hoạt / đặt lại trước, kể cả khi đang có phiên
  for (;;) {
    if (!token) token = await login(c);
    try {
      const gate = await gateCheck(c, token);
      if (!gate.open) { showBlocked(gate, c); return new Promise(() => {}); } // trong giờ khoá: dừng tải app, tới giờ mở tự tải lại
      if (refresh) await c.action('sync:refresh', { token });
      let data = await fetchBoard(c, token);
      if (!data) {
        // Chưa có dữ liệu (deployment mới): đồng bộ lần đầu.
        await c.action('sync:refresh', { token });
        data = await fetchBoard(c, token);
      }
      const me = await c.query('auth:me', { token });
      storage.set(token);
      // relay: kênh realtime Cloudflare cho vị trí + game nhiều người (null nếu không cấu hình RELAY_URL).
      session = { client: c, token, me, relay: RELAY_URL ? createRelay({ url: RELAY_URL, token, getTicket: () => c.action('relayAuth:ticket', { token }) }) : null };
      if (!data) return sample('Convex chưa có dữ liệu');
      watchGate(c, token, gate.retry ? 30_000 : gate.next); // cổng lỗi lúc tải: kiểm lại sau 30 s cho tới khi trả lời được
      data = withRoster(data, me.roster);
      // Realtime: Convex báo khi dữ liệu board đổi thật (version đổi) -> giao diện mời tải lại.
      // Chỉ theo dõi version (vài chục byte), không kéo cả board mỗi lần.
      c.onUpdate('board:version', { token }, (next) => {
        if (next && next !== data.version) window.dispatchEvent(new CustomEvent('board-updated'));
      }, (err) => { if (BLOCK_RE.test(errText(err))) showBlocked(null, c); }); // deploy cờ khoá: query chạy lại và ném lỗi, tab đang mở hiện màn khoá
      return data;
    } catch (err) {
      if (BLOCK_RE.test(errText(err))) { showBlocked(null, c); return new Promise(() => {}); } // tạm khoá: dừng tải app, giữ phiên để gỡ cờ là vào lại
      if (/chưa đăng nhập/i.test(errText(err))) { storage.clear(true); token = null; continue; }
      return sample(errText(err));
    }
  }
}

// Phiên nhẹ cho trang Splendor riêng (#splendor, 7.15): dùng lại token đã lưu, KHÔNG tải board, KHÔNG mở relay, không hiện
// màn đăng nhập. Trả { session } hoặc { error, signin } (signin: chưa / hết phiên -> về văn phòng đăng nhập). Bản local: phiên giả như văn phòng.
export async function loadSessionLite() {
  if (!CONVEX_URL) {
    let data;
    try { const res = await fetch('/api/board'); data = await res.json(); } catch { data = sample('offline'); }
    session = session || createLocalSession([...(data.members || []), ...(data.guests || [])]);
    return session ? { session } : { error: 'Bản local đang ở chế độ khách (?guest): không có nhân vật để ngồi bàn.', signin: true };
  }
  let c;
  try { c = await convexClient(); } catch (err) { return { error: `Không kết nối được máy chủ (${err.message}).` }; }
  const token = storage.get();
  if (!token) return { error: 'Bạn chưa đăng nhập (hoặc đã đăng xuất). Về văn phòng để đăng nhập lại.', signin: true };
  try {
    const me = await c.query('auth:me', { token });
    session = { client: c, token, me, relay: null };
    return { session };
  } catch (err) {
    if (/chưa đăng nhập/i.test(errText(err))) return { error: 'Phiên đăng nhập đã hết. Về văn phòng để đăng nhập lại.', signin: true };
    return { error: errText(err) };
  }
}
export const TOKEN_STORAGE_KEY = TOKEN_KEY; // trang Splendor riêng nghe sự kiện storage: tab khác đăng xuất thì báo

export async function logout(before) {
  if (session && before) await before().catch(() => {});
  if (session) await session.client.mutation('auth:signOut', { token: session.token }).catch(() => {});
  storage.clear();
  location.reload();
}

// Link trong email (#signup=<token> kích hoạt tài khoản, #reset=<token> đặt lại mật khẩu): đọc một lần rồi xoá khỏi thanh địa chỉ
// (không để lại trong lịch sử / khi chia sẻ URL). Token nằm sau # nên không bao giờ gửi lên máy chủ web.
function takeLink() {
  const m = /^#(signup|reset)=([A-Za-z0-9_-]{43})$/.exec(location.hash);
  if (!location.hash.startsWith('#signup=') && !location.hash.startsWith('#reset=')) return null;
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* bỏ qua */ }
  return m ? { kind: m[1], token: m[2] } : { kind: 'bad' };
}

// Màn hình đăng nhập: email -> người trong team: (đã có mật khẩu) nhập mật khẩu | (lần đầu) link tạo mật khẩu qua email, hoặc tạo
// thẳng khi server chưa bật email | email chỉ khớp đuôi tên miền (selfDomain): một bước gộp "mật khẩu / gửi link kích hoạt / quên
// mật khẩu" (server không cho biết email đó có tài khoản chưa). link: vừa mở link trong email.
function login(c, link = null) {
  return new Promise((resolve) => {
    const box = document.createElement('div');
    box.className = 'gate';
    document.body.appendChild(box);
    let email = '', name = '', inviteRequired = false, waitTimer = null, mustReset = false, requestPending = false;
    let selfName = '', selfDept = ''; // form kích hoạt: giữ lại khi báo lỗi (vd tên trùng)
    let pendingPassword = ''; // mật khẩu mới vừa nhập, giữ trong bộ nhớ để tự đăng nhập khi admin duyệt
    let linkKind = 'signup', linkToken = '', linkMember = false, sentAt = 0, gen = 0;
    let selfDomain = false, emailLinks = false; // từ auth:status
    const clean = (err) => (BLOCK_RE.test(errText(err)) ? BLOCK_UI : errText(err).replace(/^.*ConvexError:\s*/, ''));
    const done = (token) => { clearInterval(waitTimer); box.remove(); resolve(token); };

    const show = (step, error = '') => {
      const my = ++gen; // lời gọi mạng của bước cũ trả về muộn thì bỏ qua
      clearInterval(waitTimer);
      const err = error ? `<div class="gate-err">${esc(error)}</div>` : '';
      const head = '<div class="brand"><span class="logo">◆</span>Office <em>Garden</em></div>';
      const pw2 = (ph = 'Mật khẩu mới (ít nhất 8 ký tự)') => `<input type="password" name="password" placeholder="${ph}" minlength="8" autocomplete="new-password" required />
          <input type="password" name="confirm" placeholder="Nhập lại mật khẩu" minlength="8" autocomplete="new-password" required />`;
      if (step === 'email') {
        box.innerHTML = `<form class="gate-card panel">${head}
          <p>Đăng nhập bằng email công ty.</p>
          <input type="email" name="email" placeholder="ten@example.com" value="${esc(email)}" autocomplete="username" required />
          ${err}<button type="submit">Tiếp tục</button></form>`;
      } else if (step === 'password') {
        box.innerHTML = `<form class="gate-card panel">${head}
          <p>${selfDomain ? `Đăng nhập với <b>${esc(email)}</b>.` : `Chào <b>${esc(name)}</b> 👋 nhập mật khẩu của bạn.`}</p>
          ${requestPending ? '<p class="muted">Yêu cầu đổi mật khẩu đang chờ admin duyệt (nhớ mật khẩu cũ thì cứ đăng nhập, yêu cầu sẽ huỷ).</p>' : ''}
          <input type="password" name="password" placeholder="Mật khẩu" autocomplete="current-password" required />
          ${err}<button type="submit">Vào văn phòng</button>
          ${selfDomain ? '<button type="button" class="secondary" data-first>Lần đầu vào văn phòng? Gửi link kích hoạt</button>' : ''}
          <button type="button" class="link" data-forgot>Quên mật khẩu?</button>
          <button type="button" class="link" data-back>← Dùng email khác</button></form>`;
      } else if (step === 'forgot') {
        box.innerHTML = `<form class="gate-card panel">${head}
          <p>${mustReset ? 'Admin đã đặt lại mật khẩu của bạn. ' : ''}Gửi link đặt ${mustReset ? '' : 'lại '}mật khẩu tới <b>${esc(email)}</b>${selfDomain ? ' (nếu email có tài khoản)' : ''}. Mở email, bấm link (hết hạn sau 30 phút) rồi đặt mật khẩu mới.</p>
          ${err}<button type="submit">📧 Gửi link đặt ${mustReset ? '' : 'lại '}mật khẩu</button>
          ${selfDomain ? '' : '<button type="button" class="link" data-admin>Không nhận được email? Nhờ admin đặt lại</button>'}
          <button type="button" class="link" data-back>← Quay lại</button></form>`;
      } else if (step === 'forgotAdmin') {
        // Dự phòng: nhờ admin duyệt trong app (không cần email).
        box.innerHTML = `<form class="gate-card panel">${head}
          <p>Nhập mật khẩu mới cho <b>${esc(email)}</b> rồi gửi. Admin (SangLN) bấm Duyệt là mật khẩu có hiệu lực và bạn vào luôn.</p>
          ${pw2()}
          ${err}<button type="submit">🔑 Gửi cho admin duyệt</button>
          <button type="button" class="link" data-back>← Quay lại</button></form>`;
      } else if (step === 'sendLink') {
        box.innerHTML = `<form class="gate-card panel">${head}
          <p>${selfDomain
    ? `Lần đầu vào văn phòng với <b>${esc(email)}</b>? Bấm gửi để nhận link kích hoạt qua email (hết hạn sau 60 phút), rồi chọn tên nhân vật, bộ phận và mật khẩu.`
    : `Chào <b>${esc(name)}</b> 👋 lần đầu vào văn phòng: bấm gửi để nhận link tạo mật khẩu qua email <b>${esc(email)}</b> (hết hạn sau 60 phút).`}</p>
          ${err}<button type="submit">📧 Gửi link kích hoạt</button>
          <button type="button" class="link" data-back>← Dùng email khác</button></form>`;
      } else if (step === 'linkSent') {
        const left = () => Math.max(0, Math.ceil((sentAt + 60_000 - Date.now()) / 1000));
        box.innerHTML = `<form class="gate-card panel">${head}
          <p>Đã gửi link ${linkKind === 'reset' ? 'đặt lại mật khẩu' : 'kích hoạt'} tới <b>${esc(email)}</b> (nếu email hợp lệ). Mở hộp thư (xem cả thư rác) và bấm link; có thể đóng tab này. Vài phút chưa thấy thư thì bấm Gửi lại.</p>
          ${err}<button type="submit" class="secondary" data-resend>Gửi lại</button>
          <button type="button" class="link" data-back>← Dùng email khác</button></form>`;
        const btn = box.querySelector('[data-resend]');
        const tick = () => { const n = left(); btn.disabled = n > 0; btn.textContent = n > 0 ? `Gửi lại (${n}s)` : 'Gửi lại'; if (!n) clearInterval(waitTimer); };
        tick();
        waitTimer = setInterval(tick, 1000);
      } else if (step === 'linkCheck') {
        box.innerHTML = `<form class="gate-card panel">${head}<p>⏳ Đang kiểm tra link…</p></form>`;
        c.action('authActions:checkLink', { token: linkToken }).then((r) => {
          if (my !== gen) return;
          email = r.email; name = r.name ?? ''; linkMember = !!r.member; inviteRequired = !!r.inviteRequired;
          show(r.kind === 'reset' ? 'linkReset' : 'linkSignup');
        }).catch((e) => { if (my === gen) show('email', clean(e)); });
      } else if (step === 'linkSignup') {
        const dept = (v, label) => `<label><input type="radio" name="dept" value="${v}" required ${selfDept === v ? 'checked' : ''} /><span>${label}</span></label>`;
        // linkMember: người trong team, tên theo team.config.json -> chỉ tạo mật khẩu.
        box.innerHTML = `<form class="gate-card panel">${head}
          ${linkMember ? `<p>Đã xác nhận <b>${esc(email)}</b> ✅ Chào <b>${esc(name)}</b>, tạo mật khẩu của bạn.</p>` : `<p>Đã xác nhận <b>${esc(email)}</b> ✅ Đặt tên nhân vật, chọn bộ phận rồi tạo mật khẩu.</p>
          <input type="text" name="name" placeholder="Tên nhân vật (2–20 ký tự)" minlength="2" maxlength="20" value="${esc(selfName)}" autocomplete="nickname" required />
          <p class="muted">Tên hiện trên đầu nhân vật, ai cũng thấy, không trùng với người khác.</p>
          <div class="gate-dept" role="radiogroup" aria-label="Bộ phận">${dept('hr', 'HR')}${dept('mkt', 'Marketing')}${dept('other', 'Khác')}</div>`}
          ${pw2()}
          ${inviteRequired ? '<input type="text" name="invite" placeholder="Mã mời của team" autocomplete="off" required />' : ''}
          ${err}<button type="submit">${linkMember ? 'Tạo mật khẩu' : 'Tạo tài khoản'} & vào văn phòng</button>
          <button type="button" class="link" data-back>← Dùng email khác</button></form>`;
      } else if (step === 'linkReset') {
        box.innerHTML = `<form class="gate-card panel">${head}
          <p>Đặt mật khẩu mới cho <b>${esc(name || email)}</b>. Đặt xong, mọi phiên đăng nhập cũ bị đăng xuất.</p>
          ${pw2()}
          ${err}<button type="submit">Đặt mật khẩu & vào văn phòng</button>
          <button type="button" class="link" data-back>← Dùng email khác</button></form>`;
      } else if (step === 'pendingNote') {
        // Server bật selfSignupApproval: tài khoản đã tạo, chờ admin duyệt rồi mới đăng nhập được (không theo dõi, không poll).
        box.innerHTML = `<form class="gate-card panel">${head}
          <p>Đã tạo tài khoản <b>${esc(selfName || email)}</b>. Admin (SangLN) duyệt xong thì đăng nhập bằng mật khẩu vừa tạo; nhắn một tiếng cho nhanh nhé.</p>
          ${err}<button type="button" class="link" data-back>← Về màn đăng nhập</button></form>`;
      } else if (step === 'waiting') {
        box.innerHTML = `<form class="gate-card panel">${head}
          <p>Đã gửi. Admin (SangLN) đang mở văn phòng sẽ thấy và duyệt ngay; nhắn một tiếng cho nhanh nhé.</p>
          <p class="muted">⏳ Đang chờ duyệt… duyệt xong bạn sẽ được đưa thẳng vào văn phòng. Hãy giữ nguyên màn hình này.</p>
          ${err}<button type="button" class="link" data-back>Tôi nhớ mật khẩu rồi → đăng nhập</button></form>`;
        // Hỏi lại trạng thái mỗi 3 giây: admin duyệt xong -> hasPassword=false -> sang bước tạo mật khẩu.
        waitTimer = setInterval(async () => {
          try {
            const st = await c.query('auth:status', { email });
            if (my !== gen || !st.allowed) return;
            if (!st.hasPassword) { mustReset = !!st.mustReset; return show(st.emailLinks ? 'forgot' : 'create'); } // admin đặt lại trực tiếp
            if (st.requestPending || !pendingPassword) return;
            clearInterval(waitTimer);
            // Yêu cầu không còn chờ: admin đã duyệt -> đăng nhập bằng mật khẩu vừa nhập; hoặc đã bị huỷ/hết hạn.
            try { done((await c.action('authActions:signIn', { email, password: pendingPassword })).token); }
            catch { if (my === gen) show('password', 'Yêu cầu đã hết hạn hoặc bị huỷ, hãy gửi lại.'); }
          } catch { /* thử lại lần sau */ }
        }, 3000);
      } else {
        box.innerHTML = `<form class="gate-card panel">${head}
          <p>Chào <b>${esc(name)}</b> 👋 ${mustReset ? 'mật khẩu của bạn đã được admin đặt lại, hãy tạo mật khẩu mới.' : 'lần đầu vào văn phòng, hãy tạo mật khẩu của bạn.'}</p>
          ${pw2()}
          ${inviteRequired ? '<input type="text" name="invite" placeholder="Mã mời của team" autocomplete="off" required />' : ''}
          ${err}<button type="submit">Tạo mật khẩu & vào văn phòng</button>
          <button type="button" class="link" data-back>← Dùng email khác</button></form>`;
      }
      const form = box.querySelector('form');
      form.querySelector('input')?.focus(); // các bước chỉ có nút thì không có ô nhập
      box.querySelector('[data-back]')?.addEventListener('click', () => {
        pendingPassword = '';
        const toPw = ['forgotAdmin', 'waiting'].includes(step) || (step === 'forgot' && !mustReset) || (step === 'sendLink' && selfDomain);
        show(toPw ? 'password' : 'email');
      });
      box.querySelector('[data-first]')?.addEventListener('click', () => show('sendLink'));
      box.querySelector('[data-forgot]')?.addEventListener('click', () => show('forgot'));
      box.querySelector('[data-admin]')?.addEventListener('click', () => show('forgotAdmin'));
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(form));
        const btn = form.querySelector('button[type=submit]');
        if (btn) btn.disabled = true;
        try {
          if (step === 'email') {
            email = f.email.trim().toLowerCase();
            const st = await c.query('auth:status', { email });
            if (my !== gen) return;
            if (st.blocked) return show('email', BLOCK_UI);
            if (!st.allowed) return show('email', 'Email này không có trong team (chỉ email công ty mới vào được).');
            name = st.name ?? '';
            inviteRequired = !!st.inviteRequired;
            mustReset = !!st.mustReset;
            requestPending = !!st.requestPending;
            selfDomain = !!st.selfDomain;
            emailLinks = !!st.emailLinks;
            if (selfDomain || st.hasPassword) return show('password');
            return show(!emailLinks ? 'create' : mustReset ? 'forgot' : 'sendLink');
          }
          if (step === 'sendLink' || step === 'forgot' || step === 'linkSent') {
            if (step !== 'linkSent') linkKind = step === 'forgot' ? 'reset' : 'signup';
            await c.action(linkKind === 'reset' ? 'authActions:sendResetLink' : 'authActions:sendSignupLink', { email });
            if (my !== gen) return;
            sentAt = Date.now();
            return show('linkSent');
          }
          if (step === 'forgotAdmin') {
            if (f.password !== f.confirm) return show('forgotAdmin', 'Hai mật khẩu chưa khớp.');
            await c.action('authActions:requestAdminReset', { email, password: f.password });
            if (my !== gen) return;
            pendingPassword = f.password;
            requestPending = true;
            return show('waiting');
          }
          if (step === 'linkSignup') {
            selfName = f.name ?? ''; selfDept = f.dept ?? '';
            if (f.password !== f.confirm) return show(step, 'Hai mật khẩu chưa khớp.');
            const extra = linkMember ? {} : { name: selfName, dept: selfDept === 'other' ? '' : selfDept };
            const res = await c.action('authActions:completeSignup', { token: linkToken, password: f.password, ...extra, ...(f.invite ? { inviteCode: f.invite } : {}) });
            if (my !== gen) return;
            if (res.pending) return show('pendingNote');
            return done(res.token);
          }
          if (step === 'linkReset') {
            if (f.password !== f.confirm) return show(step, 'Hai mật khẩu chưa khớp.');
            const res = await c.action('authActions:completeReset', { token: linkToken, password: f.password });
            if (my !== gen) return;
            return done(res.token);
          }
          if (step === 'create' && f.password !== f.confirm) return show('create', 'Hai mật khẩu chưa khớp.');
          const res = step === 'password'
            ? await c.action('authActions:signIn', { email, password: f.password })
            : await c.action('authActions:register', { email, password: f.password, ...(f.invite ? { inviteCode: f.invite } : {}) });
          if (my !== gen) return;
          done(res.token);
        } catch (err) {
          if (my !== gen) return;
          // Link đã dùng / hết hạn: về bước email (form kích hoạt không còn ý nghĩa). Lỗi khác: ở lại bước này.
          const msg = clean(err);
          show(/^Link không hợp lệ/.test(msg) ? 'email' : step, msg);
        }
      });
    };
    if (link?.kind === 'bad') show('email', 'Link không hợp lệ, đã dùng hoặc đã hết hạn. Gửi lại link mới nhé');
    else if (link) { linkKind = link.kind; linkToken = link.token; show('linkCheck'); }
    else show('email');
  });
}

// Xem thử màn khoá (Aha 30/10: chủ sản phẩm là admin nên không thấy): CHỈ trên localhost, `?gatedemo=HH:MM[&day=YYYY-MM-DD]` dựng đúng màn khoá thật
// với giờ hẹn mẫu (HH:MM giờ VN, qua nửa đêm thì là hôm sau). Không gọi máy chủ, không bỏ qua khoá thật; trên prod (tên miền khác) không làm gì.
{ const q = new URLSearchParams(location.search), hm = /^(\d{2}):(\d{2})$/.exec(q.get('gatedemo') || '');
  if (hm && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) setTimeout(() => {
    const vn = Date.now() + 7 * 3_600_000, day0 = Math.floor(vn / 864e5) * 864e5;
    let at = day0 + (+hm[1] * 60 + +hm[2]) * 60_000; if (at <= vn) at += 864e5;
    const text = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? q.get('gatetext') : null; // demo chữ chủ sản phẩm đặt (kiểm textContent)
    showBlocked({ next: at - vn, ...(text != null ? { text } : {}) }, null, q.get('day') || undefined, true); // demo: không hẹn tải lại
  }, 1500); }
