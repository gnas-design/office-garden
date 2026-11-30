// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Chạy local (npm start, CONVEX_URL rỗng): không có Convex, không có đăng nhập. Để dễ thử, coi như đã đăng nhập bằng
// nhân vật LOCAL_ME (đổi bằng ?as=<tên>, tắt bằng ?guest để chỉ xem như trước), kèm một client giả thay Convex:
// - theo dõi (onUpdate) / đọc (query) trả dữ liệu rỗng hợp lệ, nên các module không văng lỗi;
// - ghi (mutation) phần chỉ lưu lại (vị trí, điểm game, kết quả võ đài, avatar…) thì bỏ qua êm; chat / tương tác hiện tại chỗ;
//   phần cần máy chủ thật (voice, photobooth, đăng nhập) thì báo LOCAL_ONLY_MSG.
// - Splendor: bàn giả trong bộ nhớ (src/splendorLocal.js, nạp lười lần đầu gọi splendor:*), chơi một mình với 1–3 bot thật.
// Bản deploy (có CONVEX_URL) không dùng file này.
const LOCAL_ME = 'SangLN';
const AVATAR_KEY = 'office-garden-local-avatar:'; // + tên nhân vật (mỗi người một avatar khi đổi ?as)
export const LOCAL_ONLY_MSG = 'Bản chạy local không có máy chủ, tính năng này chỉ có trên bản deploy';

// Theo dõi mà kết quả là danh sách: trả []; còn lại trả null ("chưa có gì").
const LISTS = new Set(['chat:recent', 'people:profiles', 'people:positions', 'photos:list', 'voice:peers', 'voice:inbox', 'scores:top', 'fight:top', 'den:today']);
// Ghi chỉ để lưu / đồng bộ cho người khác: local không có ai khác, bỏ qua.
const SILENT = new Set([
  'people:move', 'scores:submit', 'fight:botNext', 'fight:botResult', 'fight:pvpResult', 'voice:heartbeat', 'voice:ack', 'voice:leave',
  'splendor:heartbeat', 'splendor:leave', 'photos:remove', 'den:draw', 'co:botResult', 'co:pvpResult', 'co:pvpClaim', 'co:lotoResult',
]);

// Võ đài: fight:botNext im lặng nên client tự chọn bot theo Elo (1000, đã có trận → Bích Lan, 25 % gặp bot liền kề); Elo không lưu.
const LOCAL_FIGHTER = { botStage: 0, botElo: 900, botGames: 1, pvpElo: 1000 };

const readAvatar = (name) => { try { return JSON.parse(localStorage.getItem(AVATAR_KEY + name) || 'null'); } catch { return null; } };
const saveAvatar = (name, a) => { try { localStorage.setItem(AVATAR_KEY + name, JSON.stringify(a)); } catch { /* chế độ riêng tư */ } };

// Trả phiên local { client, token, me, relay: null, local: true }, hoặc null nếu tắt (?guest) / không có nhân vật nào.
export function createLocalSession(members) {
  const q = new URLSearchParams(location.search);
  if (q.has('guest')) return null;
  const byName = (n) => members.find((m) => m.name === n) || members.find((m) => m.name.toLowerCase() === n.toLowerCase());
  const asked = q.get('as');
  const def = (asked && byName(asked)) || byName(LOCAL_ME) || members[0];
  if (!def) return null;
  if (asked && def.name.toLowerCase() !== asked.toLowerCase()) console.info(`[local] không có "${asked}", vào bằng ${def.name}`);
  const me = { name: def.name, email: null, avatar: readAvatar(def.name), isAdmin: false };
  const subs = new Map(); // tên hàm -> các callback đang theo dõi
  const mates = q.has('mates'), profiles = () => members.map((m) => ({ name: m.name, avatar: readAvatar(m.name) })); // ?mates=1: mọi người trong team để relay giả đặt vị trí tab khác
  const messages = []; // chat:recent tại chỗ (tin của chính mình)
  // ?resume=1 (QA màn tải): nhớ chỗ đứng của mình (people:move) trong localStorage, lần mở sau trả lại qua people:positions
  // như Convex, để thử "vào lại tại Thiên Cảnh Đài / Vườn Pet". Không cờ thì như cũ.
  const resume = q.has('resume'), POS_KEY = 'office-garden-local-pos:' + def.name;
  const myPos = () => { try { const p = JSON.parse(localStorage.getItem(POS_KEY) || 'null'); return p ? [{ name: def.name, ...p }] : []; } catch { return []; } };
  const listOf = (name) => (resume && name === 'people:positions' ? myPos() : resume && name === 'people:profiles' && !mates ? [{ name: def.name, avatar: readAvatar(def.name) }] : []);
  const push = (name, value) => { for (const cb of subs.get(name) || []) cb(value); };
  // Splendor local: bàn giả trong bộ nhớ, chỉ nạp khi lần đầu gọi splendor:* (bản deploy không bao giờ tới đây).
  let spl = null, splLoad = null;
  const splendor = () => (splLoad ||= import('./splendorLocal.js').then((m) => (spl = m.createLocalSplendor(me, push))));
  const client = {
    push, // QA local: giả lập dữ liệu một đăng ký, vd. getSession().client.push('splendor:label', { status: 'lobby', players: [...] })
    onUpdate(name, args, cb) {
      if (!subs.has(name)) subs.set(name, new Set());
      subs.get(name).add(cb);
      if (name === 'splendor:get' || name === 'splendor:label') { splendor().then((eng) => cb(eng.view(name))); return () => subs.get(name)?.delete(cb); } // bàn giả (nạp lười, có thể khôi phục từ sessionStorage): trả đúng bản hiện tại
      setTimeout(() => cb(name === 'chat:recent' ? [...messages] : name === 'fight:me' ? LOCAL_FIGHTER : name === 'people:profiles' && mates ? profiles() : LISTS.has(name) ? listOf(name) : null), 0);
      return () => subs.get(name)?.delete(cb);
    },
    async query(name) {
      if (name === 'photos:page') return { items: [], cursor: null, done: true };
      return LISTS.has(name) ? listOf(name) : null;
    },
    async mutation(name, args = {}) {
      if (name === 'people:saveAvatar') { // giữ avatar.gym cũ khi Phòng thay đồ lưu không kèm gym (bản deploy: cleanAvatar giữ gym; local thì src/gym/state.js ghi gym qua đây)
        const gym = args.avatar?.gym ?? readAvatar(me.name)?.gym;
        saveAvatar(me.name, gym ? { ...args.avatar, gym } : args.avatar); return null;
      }
      if (name === 'chat:send') {
        // Hiện ngay như tin từ server (bong bóng, khung chat, tương tác vuốt má / ôm / hôn diễn tại chỗ), giữ 40 tin như chat:recent.
        messages.push({ id: `local-${Date.now()}-${messages.length}`, name: me.name, text: String(args.text ?? '').trim().slice(0, 200), kind: args.kind, at: Date.now() });
        if (messages.length > 40) messages.shift();
        push('chat:recent', [...messages]);
        return null;
      }
      if (name === 'people:move' && resume) { const { token, ...p } = args; try { localStorage.setItem(POS_KEY, JSON.stringify({ ...p, updatedAt: Date.now() })); } catch { /* riêng tư */ } return null; } // eslint-disable-line no-unused-vars
      if (name.startsWith('splendor:')) { const eng = await splendor(); const fn = name.slice(9); if (eng.has(fn)) return eng.mutation(fn, args); }
      if (SILENT.has(name)) return null;
      throw new Error(LOCAL_ONLY_MSG);
    },
    async action() { throw new Error(LOCAL_ONLY_MSG); },
  };
  // ?mates=1: relay giả dùng chung (vị trí + dọn phân chung) để thử nhiều người bằng nhiều tab ?as=<tên> (dọn chung "đứng quanh + Space"). Chỉ bản local.
  return { client, token: 'local', me, relay: mates ? createLocalMatesRelay(me.name) : null, local: true };
}

// Relay giả "đồng đội" cho bản local (?mates=1): các tab cùng trình duyệt (mỗi tab ?as=<tên> khác nhau) thấy vị trí của nhau (tin pos → people, nhân vật
// người khác hiện và đi như relay thật) và chuyển tin dọn phân chung 'pile' (kèm from) + tin cờ 'co' (watch 'co:<trò>', chỉ tới tên trong `to` đang ở cùng bàn; đếm ở window.__coStats). Chỉ có tính năng 'pile' (Rắn / võ đài local dùng relay giả riêng khi
// không bật cờ này). Không mạng, không hạn mức (budget 0). Chỉ chạy ở bản local (file nằm trong gói build nhưng bản deploy có CONVEX_URL nên không gọi tới).
export function createLocalMatesRelay(name) {
  const bc = new BroadcastChannel('office-garden-mates'), people = new Map(), L = { status: new Set(), people: new Set(), message: new Set(), budget: new Set() };
  const emit = (k, ...a) => { for (const fn of L[k]) { try { fn(...a); } catch (err) { console.warn('local mates relay', err); } } };
  // Giống relay thật: tin pos của tab khác CÙNG TÊN cũng tới mình; tab đóng mà tên đó còn tab khác thì mọi kết nối nhận lại vị trí
  // mới nhất của các tab còn lại (kể cả chính mình), hết tab thì 'leave'. tid phân biệt tab; hello chỉ trả cho tên khác (ready không kèm tên mình).
  const tid = Math.random().toString(36).slice(2), tabs = new Map(); // `${tên}|${tid}` -> { name, p, at }
  let last = null, lastAt = 0, coCh = null; const coStats = (globalThis.__coStats = { sent: {}, n: 0 });
  // Lô tô local (mô phỏng gần đúng giữa các tab): ltOn = đang ở bàn, ltHost = tên cái mình biết; hỏi cái khi vào bàn, không ai trả lời 400 ms thì chưa có cái
  // ?posv=1: giả tính năng 'posv' của relay thật (tin pos theo sự kiện) để đo số tin vị trí như prod; __posStats.walk ≈ by.walk của relay (QA đi theo, 5.7)
  const posv = new URLSearchParams(location.search).has('posv'), posStats = (globalThis.__posStats = { walk: 0, log: [] });
  let ltOn = false, ltHost = null, ltAskT = null; const ltStats = (globalThis.__ltStats = { sent: {}, n: 0 });
  // ⛄ Ném tuyết (mô phỏng): watch 'sn:vp' + tin sn chuyển cho tab đang watch; đếm ở window.__snStats. ?snbudget=0.65 giả mức hạn mức relay (van 60 / 70 %).
  let snOn = false; const snStats = (globalThis.__snStats = { sent: {}, n: 0 }), fakeBudget = Number(new URLSearchParams(location.search).get('snbudget')) || 0;
  // Bước 2: mỗi tab tự đếm cú trúng như relay (hitTally, người bị phải đang watch: tin 'snw'); cú thứ 3 do chính tab này ném ⇒ xin vé dev ở server local
  // (GET /__snowdev, chỉ khi chạy server với SNOW_DEV_SECRET = SNOW_SECRET của Worker dev) rồi phát {t:'sn', k:'fz'} như relay thật.
  const snWatch = new Set(); let snLib = null;
  const snHit = async (from, d) => {
    if (d?.h !== 1) return;
    snLib ||= Promise.all([import('./season/snow-rules.js'), import('./follow.js')]).then(([r, f]) => ({ tally: r.hitTally(), h8: f.h8 }));
    const { tally, h8 } = await snLib, to = [...snWatch, ...(snOn ? [name] : [])].find((n) => h8(n) === d.to);
    if (!to || to === from || tally.hit(to, Date.now()) !== 'freeze' || from !== name) return;
    try { const r = await fetch(`/__snowdev?by=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, { cache: 'no-store' }); if (r.ok) emit('message', { t: 'sn', k: 'fz', d: { tk: (await r.json()).tk } }); } catch { /* server không bật SNOW_DEV_SECRET */ }
  };
  bc.onmessage = (e) => {
    const d = e.data || {};
    if (!d.name) return;
    if (d.k === 'hello' && snOn && d.name !== name) bc.postMessage({ k: 'msg', name, m: { t: 'snw', on: true } });
    if (d.k === 'hello') { if (last && d.name !== name) bc.postMessage({ k: 'pos', name, tid, p: last, to: d.name }); return; }
    if (d.k === 'pos') { if (d.to && d.to !== name) return; tabs.set(`${d.name}|${d.tid}`, { name: d.name, p: d.p, at: Date.now() }); people.set(d.name, { ...d.p, updatedAt: Date.now() }); emit('people'); return; }
    if (d.k === 'leave') {
      tabs.delete(`${d.name}|${d.tid}`);
      let b = null; for (const t of tabs.values()) if (t.name === d.name && (!b || t.at > b.at)) b = t;
      if (d.name === name && last && (!b || lastAt > b.at)) b = { p: last };
      if (b) people.set(d.name, { ...b.p, updatedAt: Date.now() }); else people.delete(d.name);
      emit('people'); return;
    }
    if (d.name === name) return;
    if (d.k === 'ltq') { if (ltOn && ltHost === name) bc.postMessage({ k: 'lth', name, to: d.name }); return; }
    if (d.k === 'lth') { if (d.to === name && ltAskT) { clearTimeout(ltAskT); ltAskT = null; ltHost = d.name; emit('message', { t: 'lt', k: 'host', d: { h: d.name } }); } return; }
    if (d.k === 'msg' && d.m?.t === 'lt') { if (!ltOn || (d.m.to && d.m.to !== name)) return; if (d.m.k === 'open') ltHost = d.name; if (d.m.k === 'bye' && d.name === ltHost) ltHost = null; emit('message', { t: 'lt', k: d.m.k, d: d.m.d, from: d.name }); return; }
    if (d.k === 'msg' && d.m?.t === 'snw') { if (d.m.on) snWatch.add(d.name); else snWatch.delete(d.name); return; }
    if (d.k === 'msg' && d.m?.t === 'sn') { snWatch.add(d.name); if (snOn) { emit('message', { t: 'sn', k: d.m.k, d: d.m.d, from: d.name }); if (d.m.k === 'th') snHit(d.name, d.m.d); } return; }
    if (d.k === 'msg' && d.m?.t === 'co') { if (coCh === `co:${d.m.tb}` && d.m.to?.includes(name)) emit('message', { t: 'co', tb: d.m.tb, k: d.m.k, d: d.m.d, from: d.name }); return; }
    if (d.k === 'msg' && d.m) emit('message', { ...d.m, from: d.name });
  };
  addEventListener('pagehide', () => { if (ltOn) bc.postMessage({ k: 'msg', name, m: { t: 'lt', k: 'bye', d: { h: ltHost === name ? 1 : 0 } } }); bc.postMessage({ k: 'leave', name, tid }); });
  setTimeout(() => { bc.postMessage({ k: 'hello', name }); emit('status', true); emit('people'); }, 300);
  return {
    connected: true, saving: false, blocked: null, rtt: 5, budget: fakeBudget, people,
    has: (f) => f === 'pile' || f === 'co' || f === 'lt' || f === 'sn' || (f === 'posv' && posv), ping() {},
    send(msg) {
      if (msg?.t === 'pos') { const { t, ...p } = msg; posStats.walk++; posStats.log.push([Date.now(), p.v ? 'v' : p.path ? 'path' : globalThis.__hbNow ? 'hb' : 'still', p.act || '']); if (posStats.log.length > 2000) posStats.log.shift(); last = p; lastAt = Date.now(); bc.postMessage({ k: 'pos', name, tid, p }); return true; }
      if (msg?.t === 'watch' && msg.table === 'lt:cv') {
        if (msg.on && !ltOn) { ltOn = true; ltHost = null; bc.postMessage({ k: 'ltq', name }); ltAskT = setTimeout(() => { ltAskT = null; emit('message', { t: 'lt', k: 'host', d: { h: null } }); }, 400); }
        else if (!msg.on && ltOn) { bc.postMessage({ k: 'msg', name, m: { t: 'lt', k: 'bye', d: { h: ltHost === name ? 1 : 0 } } }); ltOn = false; ltHost = null; }
        return true;
      }
      if (msg?.t === 'lt') { if (!ltOn) return false; ltStats.sent[msg.k] = (ltStats.sent[msg.k] || 0) + 1; ltStats.n++; if (msg.k === 'open') { if (ltHost && ltHost !== name) { setTimeout(() => emit('message', { t: 'lt', k: 'host', d: { h: ltHost } }), 0); return true; } ltHost = name; } bc.postMessage({ k: 'msg', name, m: { t: 'lt', k: msg.k, d: msg.d, to: msg.to || null } }); return true; }
      if (msg?.t === 'watch' && msg.table === 'sn:vp') { snOn = !!msg.on; snStats.sent.watch = (snStats.sent.watch || 0) + 1; snStats.n++; bc.postMessage({ k: 'msg', name, m: { t: 'snw', on: snOn } }); return true; }
      if (msg?.t === 'sn') { if (!snOn) return false; snStats.sent[msg.k] = (snStats.sent[msg.k] || 0) + 1; snStats.n++; bc.postMessage({ k: 'msg', name, m: { t: 'sn', k: msg.k, d: msg.d } }); if (msg.k === 'th') snHit(name, msg.d); return true; }
      if (msg?.t === 'watch') { if (/^co:/.test(msg.table || '')) coCh = msg.on ? msg.table : coCh === msg.table ? null : coCh; return true; }
      if (msg?.t === 'co') { coStats.sent[msg.k] = (coStats.sent[msg.k] || 0) + 1; coStats.n++; if (coCh === `co:${msg.tb}`) bc.postMessage({ k: 'msg', name, m: { t: 'co', tb: msg.tb, k: msg.k, d: msg.d, to: msg.to } }); return true; }
      if (msg?.t === 'pile') { bc.postMessage({ k: 'msg', name, m: { t: 'pile', pet: msg.pet, k: msg.k, d: msg.d ?? null } }); return true; }
      return false;
    },
    onReload() { return () => {}; },
    onStatus(fn) { L.status.add(fn); return () => L.status.delete(fn); },
    onPeople(fn) { L.people.add(fn); return () => L.people.delete(fn); },
    onMessage(fn) { L.message.add(fn); return () => L.message.delete(fn); },
    onBudget(fn) { L.budget.add(fn); return () => L.budget.delete(fn); },
    close() { bc.close(); },
  };
}

// Relay giả cho bàn Rắn Công Sở ở bản local (không có relay Cloudflare): các tab cùng trình duyệt nói chuyện qua BroadcastChannel, mỗi tab mở bằng ?as=<tên> khác nhau.
// Chỉ có tính năng 'snake' (watch + tin snk); `people` là những tab đang ở bàn. ?budget=0.75 giả mức dùng hạn mức để thử chế độ tiết kiệm.
// Giả mạng chậm như relay võ đài (đo bàn đông 28/10, scripts/measure-snake2048-fps.mjs NET=…): ?lag=<ms một chiều> ?jitter=<±ms> ?spike=<xác suất mỗi tin> ?spikeMs=<ms>;
// giữ thứ tự tin của mỗi tab gửi (như WebSocket), khựng thì dồn cục. Chỉ bản local.
export function createLocalSnakeRelay(name) {
  const bc = new BroadcastChannel('office-garden-snake'), people = new Map(), listeners = new Set();
  let watching = false;
  const q = new URLSearchParams(location.search), qn = (k, d) => (q.get(k) !== null && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : d);
  const budget = Number(q.get('budget'));
  const lag = qn('lag', 0), jitter = qn('jitter', 0), spike = qn('spike', 0), spikeMs = qn('spikeMs', 300);
  let lastAt = 0;
  const post = (m) => {
    if (!(lag > 0 || jitter > 0 || spike > 0)) return bc.postMessage(m);
    const now = performance.now(), at = Math.max(lastAt, now + Math.max(0, lag + (Math.random() * 2 - 1) * jitter + (Math.random() < spike ? spikeMs : 0))); lastAt = at;
    setTimeout(() => bc.postMessage(m), at - now);
  };
  const tell = (w) => bc.postMessage({ w, name });
  bc.onmessage = (e) => {
    const d = e.data || {};
    if (d.w !== undefined) { // chào (1) / rời bàn (0) của tab khác; tab đang ở bàn trả lời (2) để người mới biết — trả lời không được trả lời lại (trước đây chào lại bằng 1 nên các tab chào nhau vô tận, treo trang)
      if (d.w === 1 || d.w === 2) { people.set(d.name, {}); if (d.w === 1 && watching) tell(2); } else if (d.w === 0) people.delete(d.name);
      return;
    }
    const m = d.m;
    if (!m || !watching || (m.to && m.to !== name)) return;
    if (!people.has(m.from)) people.set(m.from, {});
    for (const fn of listeners) { try { fn({ t: 'snk', k: m.k, from: m.from, d: m.d }); } catch (err) { console.warn('local snake relay', err); } }
  };
  addEventListener('pagehide', () => { if (watching) tell(0); });
  return {
    connected: true, saving: false, rtt: 5 + 2 * lag,
    get budget() { return budget > 0 ? budget : null; },
    has: (f) => f === 'snake', ping() {}, people,
    send(msg) {
      if (msg.t === 'watch' && msg.table === 'snake') { watching = !!msg.on; tell(watching ? 1 : 0); if (!watching) people.clear(); return true; }
      if (msg.t !== 'snk' || !watching) return false;
      post({ m: { k: msg.k, from: name, d: msg.d ?? null, ...(msg.to ? { to: msg.to } : {}) } });
      return true;
    },
    onMessage(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    onStatus() { return () => {}; }, onPeople() { return () => {}; }, onBudget() { return () => {}; }, close() { bc.close(); },
  };
}

// Relay giả cho võ đài đấu người ở bản local (tin `duel`, `room`, watch 'arena': các tab cùng trình duyệt nói chuyện qua
// BroadcastChannel. Giả mạng chậm để thử / đo (scripts/measure-fight-lag.mjs): ?lag=<ms một chiều> ?jitter=<±ms> ?spike=<xác suất mỗi tin> ?spikeMs=<ms>
// (khựng thêm, như đường qua Singapore chập chờn). Giữ thứ tự tin như WebSocket (TCP): tin sau không tới trước tin trước, khựng thì dồn cục.
// Đếm tin gửi lên theo loại (1 tin = 1 request relay thật) ở `stats` để script đo; window.__localDuelRelay trỏ tới relay này.
export function createLocalDuelRelay(name) {
  const q = new URLSearchParams(location.search), qn = (k, d) => (q.get(k) !== null && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : d);
  const lag = qn('lag', 0), jitter = qn('jitter', 0), spike = qn('spike', 0), spikeMs = qn('spikeMs', 300), budget = qn('budget', 0);
  const bc = new BroadcastChannel('office-garden-duel'), listeners = new Set(), stats = { sent: {}, n: 0 };
  let arena = false, lastAt = 0;
  const post = (m) => {
    const now = performance.now(), d = lag > 0 || jitter > 0 || spike > 0 ? Math.max(0, lag + (Math.random() * 2 - 1) * jitter + (Math.random() < spike ? spikeMs : 0)) : 0;
    const at = Math.max(lastAt, now + d); lastAt = at;
    if (at <= now) bc.postMessage(m); else setTimeout(() => bc.postMessage(m), at - now);
  };
  const emit = (msg) => { for (const fn of listeners) { try { fn(msg); } catch (err) { console.warn('local duel relay', err); } } };
  bc.onmessage = (e) => {
    const m = e.data || {};
    if (m.t === 'duel' && Array.isArray(m.to) && m.to.includes(name)) emit({ t: 'duel', k: m.k, from: m.from, d: m.d ?? null });
    else if (m.t === 'room' && arena && m.from !== name) emit({ t: 'room', from: m.from, d: m.d });
  };
  const r = {
    connected: true, saving: false, rtt: 2 * lag, people: new Map(), stats,
    get budget() { return budget > 0 ? budget : null; },
    has: (f) => f === 'duel' || f === 'arena' || f === 'watch', ping() {},
    send(msg) {
      const key = `${msg.t}${msg.k ? `:${msg.k}` : ''}`; stats.sent[key] = (stats.sent[key] || 0) + 1; stats.n++;
      if (msg.t === 'watch') { if (msg.table === 'arena') arena = !!msg.on; return true; }
      if (msg.t === 'room') { if (msg.d && typeof msg.d === 'object') post({ t: 'room', from: name, d: msg.d }); return true; }
      if (msg.t !== 'duel') return false;
      const to = Array.isArray(msg.to) ? msg.to : [msg.to];
      if (!to.length || to.length > 9 || to.some((n) => typeof n !== 'string' || !n || n === name)) return true; // như relay thật: bỏ êm
      post({ t: 'duel', to, k: msg.k, from: name, d: msg.d ?? null });
      return true;
    },
    onMessage(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    onStatus() { return () => {}; }, onPeople() { return () => {}; }, onBudget() { return () => {}; }, close() { bc.close(); },
  };
  globalThis.__localDuelRelay = r;
  return r;
}
