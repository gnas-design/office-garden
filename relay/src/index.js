// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ chuyển tiếp realtime cho Office Garden: một Durable Object "office" giữ WebSocket của mọi người đang mở app và
// phát lại vị trí nhân vật, tin võ đài, bàn Rắn, dọn phân pet (bi lắc đã xoá 27/10/2026, bóng bàn gỡ 31/10/2026). Convex vẫn giữ mọi dữ liệu bền (tài khoản, board, tỉ số...);
// relay chỉ chuyển dữ liệu đổi liên tục, vì Convex tính tiền theo mỗi lần query chạy lại còn Cloudflare không tính
// tin gửi xuống. Giao thức.
import { DurableObject } from 'cloudflare:workers';
import { verifyTicket } from './ticket.js';
import { SnowDesk } from './snow.js';
import { SN } from '../../src/season/snow-rules.js';
import { h8 } from '../../src/follow.js';
import { signSnow, snowNonce } from '../../pet-worker/src/snowTicket.js';

const PROTO_TAG = 'dl-4c4e'; // nhãn giao thức relay
const FX_KINDS = ['flash']; // hiệu ứng tức thời được phép phát ({t:'fx'})
const FX_GAP_MS = 250;
const FEATURES = ['duel', 'watch', 'arena', 'budget', 'snake', 'posv', 'pile', 'co', 'lt', 'sn']; // báo trong tin 'ready' (relay bản cũ không có trường này); watch: duel gửi được cho nhiều người (khán giả), arena: kênh tin phòng võ đài, posv: tin pos mang chuyển động (v / path + spd) để client gửi thưa
const DUEL_KINDS = ['ask', 'yes', 'no', 'cancel', 'pick', 'in', 'st', 'bye', 'watch', 'unwatch']; // võ đài đấu người: thách đấu / trả lời / chọn kỹ năng / phím / trạng thái trận / rời / khán giả xin xem, thôi xem
const DUEL_MAX_TO = 9; // một tin duel gửi tối đa cho 9 người (đối thủ + 8 khán giả)
const ARENA = 'arena'; // kênh tin phòng võ đài ({t:'room'}): ai bật watch 'arena' thì nhận
// Bàn Rắn Công Sở nhiều người: ai bật watch 'snake' (đang ở bàn) thì nhận tin {t:'snk'}; tin có `to` chỉ gửi đích danh người đó.
// Chủ trận phát tick / keyframe cho cả bàn bằng MỘT tin (relay chia ra, Cloudflare không tính tin gửi xuống). Tin 'kf' (keyframe, có tên + vệt đầu + toàn bộ khối tự do) to hơn tin thường nên được nới trần cỡ tin.
const SNAKE = 'snake';
const SNAKE_KINDS = ['hi', 'bye', 'st', 'kf', 'ctl', 'rev', 'need', 'rtc']; // xin vào / chào rời / tick / keyframe / điều khiển / hồi sinh / xin keyframe
const SNAKE_MAX_RAW = 16384;
// Bắt tay nối thẳng Rắn (WebRTC): chỉ đích danh, hai bên đều đang ở bàn (watch 'snake'), d là object ≤ 8 KB, ≤ 10 tin rtc / phút / tên.
const RTC_MAX = 8192, RTC_PER_MIN = 10, rtcAt = new Map(); // tên → [mốc gửi rtc trong 60 s]
// Dọn phân đồng đội (kênh watch 'pile:<petId>' (mỗi kết nối tối đa 1 kênh pile)
// tin {t:'pile', pet, k, d} chuyển cho mọi người đang watch kênh đó (trừ người gửi). Trần: ≤ PILE_PER_SEC tin / s / kết nối, d ≤ PILE_MAX byte,
// cả ngày ≤ PILE_DAY tin 'pile' (đếm by.pile): quá thì không chuyển nữa, trả {t:'pile', k:'off'} cho người gửi để client khoá cục cần đồng đội.
const PILE_KINDS = ['go', 'tap', 'done', 'bye'], PILE_PER_SEC = 4, PILE_MAX = 512, PILE_DAY = 10_000, PILE_RE = /^pile:[a-z0-9]{6,24}$/;
// Cờ đảo am chơi với người: kênh watch 'co:<trò>' = một bàn
// (mỗi kết nối tối đa 1 kênh co). Tin {t:'co', tb, k, to:[≤ 3 tên], d} chỉ chuyển cho đúng các tên trong `to` ĐANG watch cùng bàn, kèm from theo phiên.
// Người gửi phải đang watch đúng bàn đó; d object ≤ CO_MAX ký tự; mỗi TÊN ≤ 1 tin / CO_GAP_MS (gửi nhanh hơn thì bỏ). Không lưu, không phát cho ai khác.
const CO_KINDS = ['ask', 'yes', 'no', 'mv', 'draw', 'dra', 'dno', 'res', 'to', 'bye', 'sync', 'st', 'emo'], CO_MAX_TO = 3, CO_MAX = 1024, CO_GAP_MS = 300, CO_RE = /^co:(vua|tuong|caro)$/, coAt = new Map(); // tên → lần chuyển tin co gần nhất
// Lô tô Am Công Việc (vận hành duyệt có điều kiện 05/11): MỘT bàn, kênh watch 'lt:cv'
// (mỗi kết nối tối đa 1 kênh lt:*). Tin {t:'lt', k, d} chuyển cho MỌI kết nối đang watch 'lt:cv' (trừ người gửi), kèm from theo phiên; `to` (1 tên) chỉ cho sync.
// Cái (người hô số) = kết nối gửi 'open' đầu tiên khi bàn chưa có cái, lưu `ltHost` trong attachment; chỉ cái gửi go / so / kq / sync; open khi đã có cái thì bỏ
// và trả riêng {k:'host'}. Vào bàn (watch on) relay trả riêng {k:'host', d:{h}}; rời bàn / đóng kết nối relay phát {k:'bye', from, d:{h}} thay người đó.
// Trần: d object ≤ LT_MAX ký tự; mỗi TÊN ≤ 1 tin / LT_GAP_MS; 'so' của cái cách nhau ≥ LT_SO_MS; kinh mỗi tên ≤ 1 / LT_KINH_MS và cả bàn chỉ nhận kinh ĐẦU TIÊN
// trong LT_KINH_MS (bấm đồng loạt: các kinh sau bị bỏ); mức dùng ≥ 85 % thì không nhận open / go (không mở bàn / ván mới). Không giới hạn số người.
const LT_CH = 'lt:cv', LT_RE = /^lt:[a-z]{2}$/, LT_KINDS = ['open', 'in', 'go', 'so', 'kinh', 'kq', 'sync'] /* không có 'bye': chỉ relay phát */, LT_HOST_ONLY = ['go', 'so', 'kq', 'sync'], LT_MAX = 300, LT_GAP_MS = 1000, LT_SO_MS = 4500, LT_KINH_MS = 3000, LT_IN_MS = 10_000, LT_BLOCK = 0.85; // LT_IN_MS: `in` mỗi tên ≤ 1 / 10 s (bỏ trần người)
const ltAt = new Map(); // tên → { a: lần chuyển tin lt gần nhất, k: kinh gần nhất }
// ⛄ Ném Tuyết Văn Phòng (vận hành duyệt có điều kiện 15/11): kênh watch 'sn:vp', tin {t:'sn', k, d} chuyển cho mọi
// kết nối đang watch (trừ người gửi), kèm from theo phiên. Kiểm + đếm ở src/snow.js (SnowDesk): k ∈ {th, brk}, d ≤ 100 ký tự, ≤ 1 tin / s / tên (≥ 60 %: 2 s),
// ≤ 300 tin / tên / ngày, ≤ 12.000 tin / ngày cả kênh, ≥ 70 % bỏ tin; quá trần trả riêng {t:'sn', k:'off', d:{why}}. Số đếm theo tên ghi storage 'sn' cùng nhịp flush().
const AUTH_TIMEOUT_MS = 3000; // đường cũ (tin auth mang token phiên): 3 s chưa auth thì đóng (trước 10 s)
const MAX_MSG_PER_SEC = 120; // chặn client gửi dồn (đi bộ ~1/giây, host võ đài ~14/giây, chủ bàn Rắn ≤ 8/giây)
// Chống đốt hạn mức: mỗi kết nối quá FLOOD_MAX tin trong FLOOD_WIN_MS (50 tin/s trung bình, trên mọi game hợp lệ) thì đóng
// tối đa MAX_PER_NAME kết nối cùng tên (tab), MAX_UNAUTH kết nối đường cũ đang chờ auth cùng lúc.
const FLOOD_WIN_MS = 10_000, FLOOD_MAX = 500, MAX_PER_NAME = 8, MAX_UNAUTH = 20;
// Trần theo TÊN, gộp mọi tab: quá NAME_WIN_MAX tin / 10 s (45 tin/s, trên mọi game hợp lệ) → đóng mọi tab của tên đó và
// không cho nối lại NAME_COOL_MS; quá NAME_DAY_SHARE hạn mức ngày (25 % = 25.000 tin) → chặn tới ngày UTC mới. Bị 4008 (một tab gửi dồn) cũng chờ NAME_COOL_MS.
// Danh sách chặn lưu storage (ghi một lần mỗi lần chặn) để Object ngủ dậy vẫn nhớ; số tin trong ngày theo tên ghi cùng lúc flush() (khoá 'names').
const NAME_CONN_MAX = 30; // lần nối mỗi phút mỗi tên (kể cả bị 409): quá thì chặn 5 phút; mỗi lần nối cũng tính vào trần ngày
const NAME_WIN_MAX = 450, NAME_COOL_MS = 5 * 60_000, NAME_DAY_SHARE = 0.25; // 25 %: chủ bàn Rắn ~4 tin/s chơi vài giờ vẫn dưới trần (bảo mật: 15–25 % đều ổn)
// Giao thức client: 2 = vé relay (?t=<vé Convex ký>&v=2). Tab bản cũ (không vé, gửi tin auth) chỉ vào được khi LEGACY_AUTH = '1' (giai đoạn chuyển).
// MIN_PROTO (biến Worker, vận hành tăng khi cần): client có v nhỏ hơn bị đóng kênh và được báo tải lại.
const PROTO = 2;
const num = (n, lim) => Number.isFinite(n) && Math.abs(n) <= lim;
const ACT_RE = /^[a-z:]{1,12}$/; // trường `act` của tin pos (gym 3.7h)
const POS_PATH_MAX = 32; // số điểm tối đa của đường đi trong tin pos (client cắt bớt, nhịp sau gửi tiếp phần còn lại)
// Hạn mức Durable Object gói Free: 100.000 request / ngày UTC. Cloudflare tính mỗi tin WebSocket gửi lên = 1/20 request, mỗi lần nối
// (và mỗi request HTTP tới Object) = 1. Relay tự đếm để client tự giảm tải (mốc và hành vi ở src/budget.js); ping tự trả lời
// (auto-response) không qua Object nên không đếm được.
// Ghi storage mỗi FLUSH_MS hoặc mỗi FLUSH_MSGS tin (Object ngủ ~10 s sau tin cuối mà không báo trước): ≤ ~9.000 dòng / ngày, xa mức 100.000 của gói Free.
// MSG_PER_REQ = 1: đo 27/10/2026 trên analytics Cloudflare, mỗi tin WebSocket gửi lên được tính 1 request DO (không phải 20:1 như tài liệu giá),
// số Cloudflare 09:30–09:45 VN = 10.433 request ≈ đúng số tin relay đếm. Để 20 thì chặn trần đánh giá thấp 20 lần.
const DAY_LIMIT = 100_000, MSG_PER_REQ = 1, FLUSH_MS = 10_000, FLUSH_MSGS = 200, BUDGET_STEP = 0.05;
const utcDay = () => new Date().toISOString().slice(0, 10);

// Loại game của một tin (đọc tiền tố chuỗi, client gửi JSON có `t` đứng đầu): đếm tách trong /budget để biết game nào tốn hạn mức.
const KIND_OF = [['{"t":"snk","k":"rtc"', 'rtc'], ['{"t":"sn"', 'sn'], ['{"t":"watch","table":"sn:', 'sn'], ['{"t":"pos"', 'walk'], ['{"t":"duel"', 'fight'], ['{"t":"room"', 'fight'], ['{"t":"snk"', 'snake'], ['{"t":"pile"', 'pile'], ['{"t":"watch"', 'watch'], ['{"t":"co"', 'co'], ['{"t":"lt"', 'lt']];
const kindOf = (raw) => { for (const [p, k] of KIND_OF) if (raw.startsWith(p)) return k; return raw === 'ping' ? 'ping' : 'other'; };
const recent429 = new Map(); // tên -> hết hạn (ms): Worker nhớ trong isolate các tên vừa bị Object trả 429, 1 phút
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health') return new Response('ok');
    if (url.pathname === '/budget') { // mức dùng hôm nay / hôm qua (JSON); cần ?key= trùng secret BUDGET_KEY, không thì 404 mà không chạm Object (khỏi bị gọi bừa đốt hạn mức)
      if (!env.BUDGET_KEY || url.searchParams.get('key') !== env.BUDGET_KEY) return new Response('not found', { status: 404 });
      return env.ROOM.get(env.ROOM.idFromName('office')).fetch(request);
    }
    if (url.pathname !== '/ws') return new Response('not found', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    const origin = request.headers.get('Origin') || '';
    if (!allowed.includes('*') && !allowed.includes(origin)) return new Response('origin not allowed', { status: 403 });
    const room = env.ROOM.get(env.ROOM.idFromName('office')), v = Number(url.searchParams.get('v')) || 0, t = url.searchParams.get('t'), minProto = Number(env.MIN_PROTO) || 0;
    const headers = new Headers(request.headers); headers.delete('X-Relay-Name'); // tên chỉ do Worker đặt sau khi kiểm vé, không tin header client gửi
    const legacy = env.LEGACY_AUTH === '1';
    if (v >= PROTO) { // client mới
      if (v < minProto) return stale(true);
      if (!t) return legacy ? room.fetch(new Request(request, { headers })) : new Response('unauthorized', { status: 401 }); // Convex chưa cấp được vé: đường cũ khi còn giai đoạn chuyển
      const name = await verifyTicket(t, env.RELAY_HMAC, env.RELAY_AUD || 'relay');
      if (!name) return new Response('unauthorized', { status: 401 }); // vé sai / hết hạn: không chạm Object, không gọi Convex
      if (recent429.get(name) > Date.now()) return new Response('blocked', { status: 429 }); // tên vừa bị Object từ chối: trả luôn ở Worker, khỏi tốn request DO
      headers.set('X-Relay-Name', name);
      const res = await room.fetch(new Request(request, { headers }));
      if (res.status === 429) { recent429.set(name, Date.now() + 60_000); if (recent429.size > 500) recent429.clear(); }
      return res;
    }
    if (!legacy || minProto > 1) return stale(false); // tab bản cũ (không có v): hết giai đoạn chuyển thì đóng kênh
    return room.fetch(new Request(request, { headers }));
  },
};
// Đóng kênh với tab bản cũ ngay ở Worker (không chạm Object): client mới hiểu {t:'reload'} (hiện thanh "Có phiên bản mới", thôi nối lại);
// tab cũ chưa có 'reload' nên nhận 'ready' kèm budget = 1 (≥ mốc tiết kiệm): tự ngắt relay tới ngày UTC mới, thanh tải lại do checkDeploy hiện sau ≤ 3 phút.
function stale(knowsReload) {
  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  server.send(JSON.stringify(knowsReload ? { t: 'reload' } : { t: 'ready', name: '', people: {}, features: [], budget: 1, day: utcDay() }));
  server.close(4426, 'reload');
  return new Response(null, { status: 101, webSocket: client });
}

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sockets = new Map(); // ws -> trạng thái (bản sao trong bộ nhớ của attachment)
    this.rate = new Map(); // ws -> { t, n }
    this.fxAt = new Map(); // ws -> lần cuối gửi fx (chống spam)
    this.byName = new Map(); // tên -> { w, wn (tin trong cửa sổ 10 s), day, dn (tin trong ngày UTC) }
    this.blocked = {}; // tên -> hết chặn lúc (ms)
    this.snow = new SnowDesk(); // ⛄ số tin sn theo tên trong ngày UTC (storage 'sn')
    // Ping của client được trả lời ngay mà không đánh thức Object.
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    // Mức dùng trong ngày: cộng trong bộ nhớ, ghi storage tối đa mỗi FLUSH_MS (~1.440 dòng / ngày), đọc lại khi Object thức dậy.
    this.use = { day: utcDay(), msgs: 0, conns: 0 }; this.prev = null; this.flushAt = 0; this.flushN = 0; this.step = 0;
    this.ctx.blockConcurrencyWhile(async () => {
      const u = await this.ctx.storage.get('use');
      if (u?.day) this.use = u;
      this.prev = (await this.ctx.storage.get('prev')) ?? null;
      this.blocked = (await this.ctx.storage.get('blocked')) ?? {};
      this.snow.load(await this.ctx.storage.get('sn'));
      const nd = await this.ctx.storage.get('names'); // số tin hôm nay theo tên (Object bị dỡ khỏi bộ nhớ vẫn không đếm lại từ 0)
      if (nd?.day === this.use.day) for (const [n, dn] of Object.entries(nd.dn || {})) this.byName.set(n, { w: 0, wn: 0, day: nd.day, dn });
      this.step = this.stepOf(this.pct());
    });
  }

  limit() { return Number(this.env.DAY_LIMIT) > 0 ? Number(this.env.DAY_LIMIT) : DAY_LIMIT; }
  stepOf(p) { return Math.floor(p / BUDGET_STEP + 1e-9); } // 0,95 / 0,05 = 18,999… nếu không cộng sai số
  flush() {
    this.flushAt = Date.now(); this.flushN = 0; this.ctx.storage.put('use', this.use);
    const dn = {}; for (const [n, c] of this.byName) if (c.day === this.use.day && c.dn) dn[n] = c.dn;
    this.ctx.storage.put('names', { day: this.use.day, dn }); // cùng nhịp với 'use' (≤ 1 lần / 10 s hoặc 200 tin)
    if (this.snow.dirty) this.ctx.storage.put('sn', this.snow.dump()); // ⛄ số tin sn theo tên (chỉ ghi khi có người chơi)
  }
  pct(u = this.use) { return Math.round(((u.msgs / MSG_PER_REQ + u.conns) / this.limit()) * 1000) / 1000; }
  // Đếm một tin gửi lên ('msg') hoặc một lần nối / request HTTP ('conn'). Sang ngày UTC mới thì về 0; qua mỗi bậc 5 % thì báo mọi kết nối.
  tally(kind, game) {
    const day = utcDay();
    if (this.use.day !== day) {
      this.prev = this.use; this.ctx.storage.put('prev', this.prev);
      this.use = { day, msgs: 0, conns: 0, by: {} }; this.flushAt = 0;
    }
    if (kind === 'msg') { this.use.msgs++; const by = (this.use.by ||= {}); by[game] = (by[game] || 0) + 1; } else this.use.conns++; // by: tin theo loại game (chỉ cộng trong bộ nhớ, ghi cùng 'use')
    if (++this.flushN >= FLUSH_MSGS || Date.now() - this.flushAt >= FLUSH_MS) this.flush();
    const step = this.stepOf(this.pct());
    if (step !== this.step) { this.step = step; this.broadcast(null, { t: 'budget', pct: this.pct(), day }); }
  }
  budgetInfo() {
    const u = this.use;
    return { day: u.day, msgs: u.msgs, by: u.by || {}, conns: u.conns, req: Math.round(u.msgs / MSG_PER_REQ + u.conns), limit: this.limit(), pct: this.pct(), prev: this.prev && { ...this.prev, req: Math.round(this.prev.msgs / MSG_PER_REQ + this.prev.conns), pct: this.pct(this.prev) } };
  }

  async fetch(request) {
    this.tally('conn');
    if (new URL(request.url).pathname === '/budget') return Response.json(this.budgetInfo()); // báo cáo hạn mức (vận hành; worker đã kiểm khoá)
    const name = request.headers.get('X-Relay-Name'); // Worker đã kiểm vé (header client gửi bị Worker xoá)
    if (name && this.blocked[name] > Date.now()) return new Response('blocked', { status: 429 }); // tên đang bị chặn (gửi dồn / quá trần ngày): không nhận kết nối
    if (name && this.connOver(name, Date.now())) return new Response('blocked', { status: 429 }); // nối / ngắt liên tục: chặn tên
    if (name && this.ctx.getWebSockets().filter((w) => this.state(w)?.name === name).length >= MAX_PER_NAME) return new Response('too many tabs', { status: 409 }); // 409, không phải 429: Worker không nhớ tên (người đang mở đủ 8 tab vẫn tải lại tab được)
    if (!name && this.ctx.getWebSockets().filter((w) => !this.state(w)?.ok).length >= MAX_UNAUTH) return new Response('busy', { status: 503 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    if (name) {
      this.save(server, { ok: true, name, pos: null, at: 0, watch: [], hi: true }); // 'ready' gửi khi client chào ({t:'hi'}, tin đầu tiên): gửi ngay trong fetch thì tin có thể mất trước khi bắt tay xong
      return new Response(null, { status: 101, webSocket: client });
    }
    this.save(server, { ok: false, t0: Date.now() });
    // Đường cũ: chưa gửi auth trong AUTH_TIMEOUT_MS thì đóng.
    setTimeout(() => { if (!this.state(server)?.ok) this.close(server, 4001, 'auth timeout'); }, AUTH_TIMEOUT_MS);
    return new Response(null, { status: 101, webSocket: client });
  }

  // Trạng thái mỗi kết nối nằm trong attachment (còn nguyên khi Object ngủ) + bản sao trong bộ nhớ cho nhanh.
  state(ws) {
    let s = this.sockets.get(ws);
    if (!s) { s = ws.deserializeAttachment(); if (s) this.sockets.set(ws, s); }
    return s;
  }
  save(ws, s) {
    this.sockets.set(ws, s);
    ws.serializeAttachment(s);
  }
  others(except, pred = () => true) {
    const out = [];
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      const s = this.state(ws);
      if (s?.ok && pred(s)) out.push(ws);
    }
    return out;
  }
  send(ws, msg) { try { ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)); } catch { /* đã đóng */ } }
  broadcast(except, msg, pred) {
    const text = JSON.stringify(msg);
    for (const ws of this.others(except, pred)) this.send(ws, text);
  }
  close(ws, code, reason) { try { ws.close(code, reason); } catch { /* đã đóng */ } }
  limited(ws) {
    const now = Date.now();
    let r = this.rate.get(ws);
    if (!r) this.rate.set(ws, (r = { t: now, n: 0, w: now, wn: 0 }));
    if (now - r.w >= FLOOD_WIN_MS) { r.w = now; r.wn = 0; }
    if (++r.wn > FLOOD_MAX) { this.close(ws, 4008, 'flood'); const nm = this.state(ws)?.name; if (nm) this.block(nm, now + NAME_COOL_MS); return true; } // gửi dồn kéo dài: đóng hẳn (mỗi tin đều bị tính request), chặn tên vài phút
    const nm = this.state(ws)?.name;
    if (nm && this.nameOver(nm, now)) return true;
    if (now - r.t >= 1000) { r.t = now; r.n = 1; return false; }
    return ++r.n > MAX_MSG_PER_SEC;
  }

  // Đếm tin theo tên (mọi tab); quá trần thì chặn tên và đóng mọi tab của tên đó.
  nameOver(name, now) {
    let c = this.byName.get(name);
    if (!c) this.byName.set(name, (c = { w: now, wn: 0, day: this.use.day, dn: 0 }));
    if (now - c.w >= FLOOD_WIN_MS) { c.w = now; c.wn = 0; }
    if (c.day !== this.use.day) { c.day = this.use.day; c.dn = 0; }
    c.wn++; c.dn++;
    if (c.dn > this.limit() * NAME_DAY_SHARE) { this.block(name, Date.parse(`${this.use.day}T00:00:00Z`) + 86_400_000); return true; }
    if (c.wn > NAME_WIN_MAX) { this.block(name, now + NAME_COOL_MS); return true; }
    return false;
  }
  connOver(name, now) {
    let c = this.byName.get(name);
    if (!c) this.byName.set(name, (c = { w: now, wn: 0, day: this.use.day, dn: 0 }));
    if (!(now - (c.cw || 0) < 60_000)) { c.cw = now; c.cn = 0; }
    if (c.day !== this.use.day) { c.day = this.use.day; c.dn = 0; }
    c.cn++; c.dn++;
    if (c.cn > NAME_CONN_MAX) { this.block(name, now + NAME_COOL_MS); return true; }
    if (c.dn > this.limit() * NAME_DAY_SHARE) { this.block(name, Date.parse(`${this.use.day}T00:00:00Z`) + 86_400_000); return true; }
    return false;
  }
  block(name, until) {
    this.blocked[name] = Math.max(this.blocked[name] || 0, until);
    const now = Date.now(); for (const k in this.blocked) if (this.blocked[k] <= now) delete this.blocked[k];
    this.ctx.storage.put('blocked', this.blocked);
    const msg = JSON.stringify({ t: 'blocked', until: this.blocked[name], day: this.blocked[name] - Date.now() > NAME_COOL_MS + 1000 }); // client hiện câu rõ ràng, thôi nối lại tới `until`
    for (const o of this.ctx.getWebSockets()) if (this.state(o)?.name === name) { this.send(o, msg); this.close(o, 4029, 'blocked'); }
  }

  async webSocketMessage(ws, raw) {
    this.tally('msg', typeof raw === 'string' ? kindOf(raw) : 'other'); // mọi tin gửi lên đều tính tiền, kể cả tin bị bỏ
    if (typeof raw !== 'string' || raw.length > (raw.startsWith('{"t":"snk"') ? SNAKE_MAX_RAW : 4096) || this.limited(ws)) return;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    const s = this.state(ws);
    if (!s) return;
    if (!s.ok) { // đường cũ: tin đầu tiên phải là auth, không thì đóng ngay
      if (m?.t === 'auth' && !s.authing) await this.auth(ws, s, m.token);
      else if (!s.authing) this.close(ws, 4001, 'auth first');
      return;
    }
    if (s.hi) { if (m?.t === 'hi') this.admit(ws, s.name); return; } // vé hợp lệ: chờ tin chào rồi mới gửi 'ready'
    switch (m?.t) {
      case 'pos': return this.onPos(ws, s, m);
      case 'watch': return this.onWatch(ws, s, m);
      case 'fx': return this.onFx(ws, m);
      case 'duel': return this.onDuel(ws, m);
      case 'room': return this.onRoom(ws, m);
      case 'snk': return this.onSnake(ws, m);
      case 'pile': return this.onPile(ws, s, m);
      case 'co': return this.onCo(ws, s, m);
      case 'lt': return this.onLt(ws, s, m);
      case 'sn': return this.onSn(ws, s, m);
      default:
    }
  }

  // Hỏi Convex (HTTP action /relay-auth) token này là ai. Chỉ tin tên do Convex trả về, không tin tên client tự khai.
  async auth(ws, s, token) {
    if (typeof token !== 'string' || !token || token.length > 200) return this.close(ws, 4001, 'bad token');
    this.save(ws, { ...s, authing: true }); // tin auth thứ hai trong lúc chờ Convex bị bỏ
    let who = null;
    try {
      const res = await fetch(`${this.env.CONVEX_SITE_URL}/relay-auth`, { method: 'POST', body: JSON.stringify({ token }), signal: AbortSignal.timeout(5000) });
      if (res.ok) who = await res.json();
    } catch { /* Convex lỗi mạng / quá 5 s */ }
    if (ws.readyState !== 1) { this.sockets.delete(ws); return; } // đã đóng trong lúc chờ
    if (!who?.name) return this.close(ws, 4001, 'unauthorized');
    this.admit(ws, who.name);
  }
  // Kết nối đã biết là ai (vé hợp lệ, hoặc Convex xác nhận ở đường cũ): gửi 'ready' kèm ảnh chụp vị trí người khác.
  admit(ws, name) {
    if (this.blocked[name] > Date.now()) return this.close(ws, 4029, 'blocked'); // đường cũ (Convex xác nhận) cũng xét danh sách chặn
    const who = { name };
    this.save(ws, { ok: true, name: who.name, pos: null, at: 0, watch: [] });
    // Ảnh chụp vị trí những người khác đang kết nối (age = bao lâu rồi chưa gửi gì, để client tự tính độ cũ).
    const now = Date.now(), people = {};
    for (const o of this.others(ws)) {
      const st = this.state(o);
      if (st.pos && st.name !== who.name && (!people[st.name] || people[st.name].age > now - st.at)) people[st.name] = { ...st.pos, age: now - st.at };
    }
    this.send(ws, { t: 'ready', name: who.name, people, features: FEATURES, budget: this.pct(), day: this.use.day }); // budget, day (ngày UTC của số đếm): mức dùng hạn mức Object hôm nay (0..1) // features: client chỉ bật tính năng mà relay đang chạy hỗ trợ
  }

  onPos(ws, s, m) {
    if (!num(m.x, 500) || !num(m.z, 500) || !num(m.rot, 100)) return;
    const pos = { x: m.x, z: m.z, rot: m.rot, atSeat: !!m.atSeat, sit: !!m.sit, ...(m.sit && num(m.sitH, 10) ? { sitH: m.sitH } : {}) };
    // Chuyển động (tuỳ chọn): v = [vx, vz] m/s khi đi bằng phím (máy khác ngoại suy), hoặc path = [x1, z1, x2, z2…]
    // ≤ POS_PATH_MAX điểm + spd m/s khi tự đi theo A* (máy khác đi theo đường). Nhờ vậy client chỉ gửi khi đổi hướng / dừng / mỗi ~1 s.
    if (Array.isArray(m.v) && m.v.length === 2 && m.v.every((n) => num(n, 15))) pos.v = [m.v[0], m.v[1]];
    else if (Array.isArray(m.path) && m.path.length >= 2 && m.path.length <= POS_PATH_MAX * 2 && m.path.length % 2 === 0 && m.path.every((n) => num(n, 500)) && num(m.spd, 15) && m.spd >= 0) { pos.path = m.path; pos.spd = m.spd; }
    // Hành động đang làm (tuỳ chọn, gym 3.7h): kiểu bơi / sự kiện quest cho máy khác diễn lại. Chỉ chữ a–z và ':', ≤ 12 ký tự; sai thì bỏ (không đổi số tin).
    if (typeof m.act === 'string' && ACT_RE.test(m.act)) pos.act = m.act;
    this.save(ws, { ...s, pos, at: Date.now() });
    this.broadcast(ws, { t: 'pos', name: s.name, p: pos });
  }

  onWatch(ws, s, m) {
    if (m.table === SN.CH) return this.onSnWatch(ws, s, !!m.on);
    const pile = typeof m.table === 'string' && PILE_RE.test(m.table), co = typeof m.table === 'string' && CO_RE.test(m.table), lt = m.table === LT_CH;
    if (m.table !== ARENA && m.table !== SNAKE && !pile && !co && !lt) return;
    const was = s.watch.includes(LT_CH);
    const watch = s.watch.filter((t) => t !== m.table && !(pile && t.startsWith('pile:')) && !(co && t.startsWith('co:')) && !(lt && LT_RE.test(t))).concat(m.on ? [m.table] : []); // pile / co / lt: mỗi kết nối 1 kênh
    const now = watch.includes(LT_CH);
    if (was && !now) this.ltLeave(ws, s); // rời bàn lô tô: phát bye thay người đó (cái rời ⇒ d.h = 1, bàn dừng ván)
    this.save(ws, { ...this.state(ws), watch, ...(now ? {} : { ltHost: false }) });
    if (!was && now) { const h = this.ltHostWs(); this.send(ws, { t: 'lt', k: 'host', d: { h: h ? this.state(h).name : null } }); } // trả riêng người mới vào: ai đang làm cái (0 tin gửi lên thêm)
  }

  // Hiệu ứng tức thời cho mọi người (vd. flash Photobooth mỗi lần chụp). Không lưu; mỗi kết nối tối đa 1 tin / FX_GAP_MS.
  onFx(ws, m) {
    if (!FX_KINDS.includes(m.kind)) return;
    const now = Date.now();
    if (now - (this.fxAt.get(ws) || 0) < FX_GAP_MS) return;
    this.fxAt.set(ws, now);
    this.broadcast(ws, { t: 'fx', kind: m.kind, name: this.state(ws).name });
  }

  // Võ đài đấu người: chuyển thẳng tin tới mọi tab của đúng một người (`to`), kèm `from` theo phiên. Không lưu, không phát cho ai khác.
  // Nội dung `d` do client kiểm (mã trận `mid`); relay chỉ chặn loại tin lạ và tự gửi cho mình.
  onDuel(ws, m) {
    const from = this.state(ws).name;
    const to = Array.isArray(m.to) ? m.to : [m.to]; // một người (chuỗi) hoặc nhiều người (mảng: host gửi bản trạng thái cho đối thủ + khán giả)
    if (!DUEL_KINDS.includes(m.k) || !to.length || to.length > DUEL_MAX_TO || to.some((n) => typeof n !== 'string' || !n || n.length > 80 || n === from)) return;
    const text = JSON.stringify({ t: 'duel', k: m.k, from, d: m.d ?? null });
    for (const o of this.others(ws, (st) => to.includes(st.name))) this.send(o, text);
  }

  // Phòng võ đài: host phát {t:'room', d} mỗi vài giây cho mọi kết nối đang bật watch 'arena' (không lưu, không gửi lại cho chính mình).
  onRoom(ws, m) {
    if (!m.d || typeof m.d !== 'object') return;
    this.broadcast(ws, { t: 'room', from: this.state(ws).name, d: m.d }, (st) => st.watch.includes(ARENA));
  }

  // Bàn Rắn: chuyển {t:'snk', k, d} cho mọi kết nối đang bật watch 'snake' (trừ người gửi), hoặc đích danh `to`. Nội dung `d` do client kiểm (kỷ, chủ trận); relay chỉ chặn loại tin lạ.
  onSnake(ws, m) {
    if (!SNAKE_KINDS.includes(m.k) || (m.d != null && typeof m.d !== 'object')) return;
    const to = typeof m.to === 'string' && m.to && m.to.length <= 80 ? m.to : null;
    const from = this.state(ws).name;
    if (!this.state(ws).watch.includes(SNAKE)) return; // chưa vào bàn thì không phát được
    if (m.k === 'rtc') { // bắt tay nối thẳng: phải có người nhận, d object nhỏ, có trần theo tên
      if (!to || !m.d || JSON.stringify(m.d).length > RTC_MAX) return;
      const now = Date.now(), list = (rtcAt.get(from) || []).filter((t) => now - t < 60_000);
      if (list.length >= RTC_PER_MIN) return; list.push(now); rtcAt.set(from, list); if (rtcAt.size > 500) rtcAt.clear();
    }
    const text = JSON.stringify({ t: 'snk', k: m.k, from, d: m.d ?? null });
    for (const o of this.others(ws, (st) => st.watch.includes(SNAKE) && (!to || st.name === to))) this.send(o, text);
  }

  // Dọn phân đồng đội: chuyển {t:'pile', pet, k, from, d} cho người đang watch 'pile:<pet>'. Người gửi phải đang watch đúng kênh đó.
  onPile(ws, s, m) {
    const ch = `pile:${m.pet}`;
    if (!PILE_KINDS.includes(m.k) || typeof m.pet !== 'string' || !PILE_RE.test(ch) || !s.watch.includes(ch)) return;
    if (m.d != null && (typeof m.d !== 'object' || JSON.stringify(m.d).length > PILE_MAX)) return;
    if ((this.use.by?.pile || 0) > PILE_DAY) return this.send(ws, { t: 'pile', pet: m.pet, k: 'off' }); // quá trần ngày: client khoá cục cần đồng đội
    const now = Date.now(), r = (this.pileRate ||= new WeakMap()), q = r.get(ws) || { t: now, n: 0 };
    if (now - q.t >= 1000) { q.t = now; q.n = 0; }
    if (++q.n > PILE_PER_SEC) return; r.set(ws, q);
    const text = JSON.stringify({ t: 'pile', pet: m.pet, k: m.k, from: s.name, d: m.d ?? null });
    for (const o of this.others(ws, (st) => st.watch.includes(ch))) this.send(o, text);
  }

  // Cờ đảo am: chuyển {t:'co', tb, k, from, d} cho các tên trong `to` đang watch cùng bàn 'co:<tb>' (mọi tab của tên đó đang ở bàn).
  onCo(ws, s, m) {
    const ch = `co:${m.tb}`;
    if (!CO_KINDS.includes(m.k) || typeof m.tb !== 'string' || !CO_RE.test(ch) || !s.watch.includes(ch)) return;
    const to = Array.isArray(m.to) ? m.to : [m.to];
    if (!to.length || to.length > CO_MAX_TO || to.some((n) => typeof n !== 'string' || !n || n.length > 80 || n === s.name)) return;
    if (!m.d || typeof m.d !== 'object' || JSON.stringify(m.d).length > CO_MAX) return;
    const now = Date.now();
    if (now - (coAt.get(s.name) || 0) < CO_GAP_MS) return;
    coAt.set(s.name, now); if (coAt.size > 500) coAt.clear();
    const text = JSON.stringify({ t: 'co', tb: m.tb, k: m.k, from: s.name, d: m.d });
    for (const o of this.others(ws, (st) => to.includes(st.name) && st.watch.includes(ch))) this.send(o, text);
  }

  // Lô tô: kết nối đang làm cái của bàn 'lt:cv' (attachment ltHost), hoặc null.
  ltHostWs() { for (const o of this.ctx.getWebSockets()) { const st = this.state(o); if (st?.ok && st.ltHost && st.watch?.includes(LT_CH)) return o; } return null; }
  // Rời bàn: chỉ phát bye khi tên đó không còn tab nào ở bàn; còn tab khác mà tab rời là cái thì vẫn báo cái rời (h = 1, stay = 1: giữ tên trong danh sách).
  ltLeave(ws, s) { const stay = this.others(ws, (st) => st.name === s.name && st.watch.includes(LT_CH)).length > 0; if (stay && !s.ltHost) return; this.broadcast(ws, { t: 'lt', k: 'bye', from: s.name, d: { h: s.ltHost ? 1 : 0, ...(stay ? { stay: 1 } : {}) } }, (st) => st.watch.includes(LT_CH) && st.name !== s.name); }
  // Lô tô: chuyển {t:'lt', k, from, d} cho cả bàn 'lt:cv' (hoặc đích danh `to` với sync). Kiểm
  onLt(ws, s, m) {
    if (!LT_KINDS.includes(m.k) || !s.watch.includes(LT_CH)) return;
    if (!m.d || typeof m.d !== 'object' || Array.isArray(m.d) || JSON.stringify(m.d).length > LT_MAX) return;
    if (LT_HOST_ONLY.includes(m.k) && !s.ltHost) return; // chỉ cái được hô số / bắt đầu / báo kết quả / gửi sync
    const now = Date.now(), r = ltAt.get(s.name) || { a: 0, k: 0, s: 0 };
    if (now - r.a < LT_GAP_MS) return; // mỗi tên ≤ 1 tin / s (client xếp hàng ≥ 1,1 s)
    if (m.k === 'so' && now - r.s < LT_SO_MS) return; // hô số cách nhau ≥ 4,5 s
    if (m.k === 'in' && now - (r.i || 0) < LT_IN_MS) return; // vào bàn: mỗi tên ≤ 1 tin in / 10 s
    if (m.k === 'kinh' && (now - r.k < LT_KINH_MS || now - (this.ltKinhAt || 0) < LT_KINH_MS)) return; // kinh: mỗi tên ≤ 1 / 3 s, cả bàn chỉ nhận kinh đầu tiên trong 3 s
    if ((m.k === 'open' || m.k === 'go') && this.pct() >= LT_BLOCK) return this.send(ws, { t: 'lt', k: 'off', d: {} }); // ≥ 85 %: không mở bàn / ván mới
    if (m.k === 'open') { const h = this.ltHostWs(); if (h && h !== ws) return this.send(ws, { t: 'lt', k: 'host', d: { h: this.state(h).name } }); this.save(ws, { ...s, ltHost: true }); }
    r.a = now; if (m.k === 'so') r.s = now; if (m.k === 'in') r.i = now; if (m.k === 'kinh') { r.k = now; this.ltKinhAt = now; }
    ltAt.set(s.name, r); if (ltAt.size > 500) ltAt.clear();
    const to = m.k === 'sync' && typeof m.to === 'string' && m.to && m.to.length <= 80 ? m.to : null;
    const text = JSON.stringify({ t: 'lt', k: m.k, from: s.name, d: m.d });
    for (const o of this.others(ws, (st) => st.watch.includes(LT_CH) && (!to || st.name === to))) this.send(o, text);
  }

  // ⛄ Bật / tắt ⛄ (watch 'sn:vp'). Quá trần (tên / kênh / hạn mức) thì không cho bật, trả riêng lý do.
  snCtx(extra) { return { day: this.use.day, chan: this.use.by?.sn || 0, pct: this.pct(), now: Date.now(), ...extra }; }
  onSnWatch(ws, s, on) {
    const why = this.snow.onWatch(s.name, on, this.snCtx());
    const watch = s.watch.filter((t) => t !== SN.CH).concat(on && !why ? [SN.CH] : []);
    this.save(ws, { ...this.state(ws), watch });
    if (why) this.send(ws, { t: 'sn', k: 'off', d: { why } });
  }
  // ⛄ Tin ném / đập băng: kiểm ở SnowDesk rồi chuyển cho mọi kết nối đang watch 'sn:vp' (trừ người gửi).
  // Cú trúng thứ 3: ký vé {by, to, at, nonce} bằng SNOW_SECRET, gửi riêng kết nối người ném. Chưa đặt SNOW_SECRET thì không ký (tắt thưởng, game vẫn chơi).
  async onSn(ws, s, m) {
    const who = (h) => { for (const o of this.others(ws, (st) => st.watch.includes(SN.CH) && st.name !== s.name)) { const n = this.state(o).name; if (h8(n) === h) return n; } return null; };
    const pos = (n) => { let b = null; for (const w of this.ctx.getWebSockets()) { const st = this.state(w); if (st?.ok && st.name === n && st.pos && (!b || st.at > b.at)) b = { ...st.pos, at: st.at }; } return b; }; // W1: vị trí gần nhất của tên (mọi tab)
    const r = this.snow.onMsg(s.name, m, this.snCtx({ watching: s.watch.includes(SN.CH), who, pos }));
    if (!r) return;
    if (r.off) { this.save(ws, { ...this.state(ws), watch: s.watch.filter((t) => t !== SN.CH) }); return this.send(ws, { t: 'sn', k: 'off', d: { why: r.off } }); }
    for (const o of this.others(ws, (st) => st.watch.includes(SN.CH))) this.send(o, r.fwd);
    if (r.fz && this.env.SNOW_SECRET) {
      try { this.send(ws, { t: 'sn', k: 'fz', d: { tk: await signSnow({ ...r.fz, at: Date.now(), nonce: snowNonce() }, this.env.SNOW_SECRET) } }); } catch { /* ký lỗi: bỏ thưởng lần này */ }
    }
  }

  async webSocketClose(ws) { this.gone(ws); this.flush(); } // có người rời: ghi mức dùng (Object có thể ngủ ngay sau đó)
  async webSocketError(ws) { this.gone(ws); this.flush(); }

  // Ngắt kết nối: người đó không còn tab nào khác -> báo 'leave' (client cho nhân vật về chỗ). Còn tab khác thì phát vị trí
  // mới nhất của các tab còn lại; không tab nào có vị trí -> 'leave'.
  gone(ws) {
    const s = this.state(ws);
    this.sockets.delete(ws);
    this.rate.delete(ws);
    this.fxAt.delete(ws);
    if (!s?.ok) return;
    if (s.watch?.includes(LT_CH)) this.ltLeave(ws, s); // đóng tab khi đang ở bàn lô tô: bye thay người đó (cái đóng ⇒ d.h = 1, cả bàn dừng ván)
    let best = null;
    for (const o of this.others(ws, (st) => st.name === s.name)) {
      const st = this.state(o);
      if (st.pos && (!best || st.at > best.at)) best = st;
    }
    if (best) this.broadcast(ws, { t: 'pos', name: s.name, p: best.pos });
    else this.broadcast(ws, { t: 'leave', name: s.name });
  }
}
