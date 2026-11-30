// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Tài khoản & phiên đăng nhập. Phần băm mật khẩu nằm ở authActions.js (chạy Node runtime).
import { query, mutation, internalQuery, internalMutation } from './_generated/server';
import { internal } from './_generated/api';
import { v, ConvexError } from 'convex/values';
import { teamMember, teamMemberByName, normEmail, knownDomain, isAdmin, signupKind, foldName, DEPTS, SIGNUP_DEPTS, SIGNUP_APPROVAL, canUse, mailEnabled } from './lib/team.js';

const SESSION_DAYS = 30;
// Đặt lại bởi admin: cửa sổ tạo mật khẩu mới và thời gian một yêu cầu còn hiệu lực.
export const RESET_WINDOW_MS = 30 * 60_000, REQUEST_TTL_MS = 30 * 60_000;
export const resetActive = (u) => !!u?.mustReset && (u.mustResetAt ?? 0) + RESET_WINDOW_MS > Date.now();

// Giới hạn thử (bảng authLimits), xét TRƯỚC khi băm scrypt ở authActions để người lạ gọi liên tục không đốt quota:
// sai mật khẩu 5 lần trong 15 phút -> khoá đăng nhập email đó 5 phút; gửi yêu cầu nhờ admin đặt lại 3 lần trong 30 phút -> khoá 30 phút.
export const SIGNIN_MAX_FAILS = 5, SIGNIN_WINDOW_MS = 15 * 60_000, SIGNIN_LOCK_MS = 5 * 60_000;
export const RESET_REQ_MAX = 3, RESET_REQ_WINDOW_MS = 30 * 60_000;
const limitRow = (ctx, key) => ctx.db.query('authLimits').withIndex('by_key', (q) => q.eq('key', key)).unique();
// ms còn bị khoá (0 = được thử).
const lockWait = (row) => Math.max(0, (row?.lockedUntil ?? 0) - Date.now());
const lockText = (ms) => `thử lại sau ${Math.ceil(ms / 60_000)} phút nhé`;
// Ghi một lần thử; đủ `max` lần trong cửa sổ `windowMs` thì khoá `lockMs`. Đang khoá thì bỏ qua: lần sai của các lời gọi
// song song (đã qua cửa kiểm trước khi khoá) tới muộn không được ghi đè làm mất khoá.
async function bumpLimit(ctx, key, max, windowMs, lockMs) {
  const now = Date.now(), row = await limitRow(ctx, key);
  if (lockWait(row)) return;
  const fresh = !row || now - row.since >= windowMs;
  const n = fresh ? 1 : row.n + 1;
  const doc = n >= max ? { key, n: 0, since: now, lockedUntil: now + lockMs } : { key, n, since: fresh ? now : row.since };
  if (row) await ctx.db.replace(row._id, doc); else await ctx.db.insert('authLimits', doc);
}
async function clearLimit(ctx, key) {
  const row = await limitRow(ctx, key);
  if (row) await ctx.db.delete(row._id);
}

// ---- Người tự đăng ký bằng email công ty (lib/team.js signupKind) ----
// Trần số tài khoản tự tạo: đủ 30 trong một cửa sổ 24 giờ thì khoá tự đăng ký 24 giờ (chặn ai biết URL Convex tạo hàng loạt).
// Đếm bằng một bản ghi authLimits 'signup:all' (bumpLimit) nên kiểm trước khi băm chỉ đọc 1 bản ghi nhỏ. Xoá tài khoản không trả lại lượt.
export const SELF_DAILY_MAX = 30, SELF_WINDOW_MS = 864e5;
const SIGNUP_KEY = 'signup:all';
const keyWait = async (ctx, key = SIGNUP_KEY) => lockWait(await limitRow(ctx, key));
const nameTaken = async (ctx, key) => !!(await ctx.db.query('users').withIndex('by_nameKey', (q) => q.eq('nameKey', key)).first());
// Danh sách người tự đăng ký đã duyệt (tên, bộ phận, mốc) gom vào một bản ghi nhỏ boardMeta 'roster' để auth:me đọc 1 bản ghi
// thay vì cả bảng users. Dựng lại từ users mỗi lần có thay đổi (đăng ký, duyệt, đổi bộ phận, xoá) nên không lệch.
async function writeRoster(ctx) {
  const rows = (await ctx.db.query('users').withIndex('by_selfAt', (q) => q.gt('selfAt', 0)).collect()).filter((u) => !u.pendingAt);
  const roster = rows.map((u) => ({ name: u.name, at: u.selfAt, ...(u.dept ? { dept: u.dept } : {}) }));
  const doc = await ctx.db.query('boardMeta').withIndex('by_key', (q) => q.eq('key', 'roster')).unique();
  if (doc) await ctx.db.patch(doc._id, { roster }); else await ctx.db.insert('boardMeta', { key: 'roster', roster });
}
// Tìm tài khoản theo tên nhân vật (cho admin): người trong config theo rule, người tự đăng ký theo nameKey.
async function accountByName(ctx, name) {
  const member = teamMemberByName(name);
  if (member) return { email: normEmail(member.match), name: member.name, self: false };
  const u = await ctx.db.query('users').withIndex('by_nameKey', (q) => q.eq('nameKey', foldName(name))).first();
  return u && u.selfAt && u.name === name ? { email: u.email, name: u.name, self: true, user: u } : null;
}

// Dùng trong query/mutation: trả về {email, name} của phiên, hoặc ném lỗi "Chưa đăng nhập".
// Hàm nào cũng gọi cái này (kể cả mỗi lần query chạy lại ở mọi tab), nên chỉ đọc bản ghi phiên (~0,25 KB) khi phiên có sẵn
// `name`, không đọc cả bản ghi tài khoản (~0,6 KB, có mật khẩu băm, avatar). Phiên luôn bị xoá cùng lúc với tài khoản
// (resetUser) và khi đặt lại mật khẩu, nên phiên còn hợp lệ là tài khoản còn. Cần cả bản ghi tài khoản (_id, avatar…) thì
// dùng requireFullUser. Phiên cũ chưa có `name` thì đọc tài khoản như trước.
export async function requireUser(ctx, token, now = null) {
  const session = await validSession(ctx, token, now);
  if (session.name) return { email: session.email, name: session.name };
  return userOf(ctx, session);
}
export async function requireFullUser(ctx, token) {
  return userOf(ctx, await validSession(ctx, token));
}
async function validSession(ctx, token) {
  const session = token && (await ctx.db.query('sessions').withIndex('by_token', (q) => q.eq('token', token)).unique());
  if (!session || session.expiresAt < Date.now()) throw new ConvexError('Chưa đăng nhập');
  return session;
}
async function userOf(ctx, session) {
  const user = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', session.email)).unique();
  if (!user) throw new ConvexError('Chưa đăng nhập');
  return user;
}

// Bước 1 của màn hình đăng nhập: chỉ trả cờ CHUNG, giống hệt nhau cho mọi email (P1 dò danh sách nhân viên): không tên
// không "đã có mật khẩu", không "đang được đặt lại", không "đang chờ duyệt", không phân biệt người trong team / email đúng đuôi / email
// lạ. Không đọc DB. allowed: chỉ kiểm hình thức email (có @ và tên miền). selfDomain: true giữ cho client cũ (trước 29/11) đi thẳng
// vào bước mật khẩu thay vì bước tạo mật khẩu. email: tuỳ chọn (gọi không có email thì Convex cache một kết quả cho mọi người).
// inviteRequired: tạo mật khẩu cần mã mời; emailLinks: Convex đã đặt SMTP, tạo / đặt lại mật khẩu đi qua link email.
export const EMAIL_SHAPE = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]+$/;
export const emailShape = (email) => typeof email === 'string' && email.length <= 254 && EMAIL_SHAPE.test(normEmail(email));
export const status = query({
  args: { email: v.optional(v.string()) },
  // hasPassword / requestPending: hằng số cho client cũ (trước 29/11) — màn chờ nhờ admin của client cũ chỉ chờ (không nhảy sang
  // bước tạo mật khẩu, không tự thử đăng nhập); không mang thông tin gì về email. Client mới không đọc.
  handler: async (_ctx, { email }) => ({
    allowed: email == null || emailShape(email), selfDomain: true, hasPassword: true, requestPending: true,
    inviteRequired: !!process.env.INVITE_CODE, emailLinks: mailEnabled(),
  }),
});

export const me = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await requireFullUser(ctx, token);
    // roster: người tự đăng ký (client thêm vào members lúc dựng văn phòng). Một bản ghi nhỏ, đọc một lần lúc tải trang.
    const roster = (await ctx.db.query('boardMeta').withIndex('by_key', (q) => q.eq('key', 'roster')).unique())?.roster ?? [];
    return {
      email: user.email, name: user.name, avatar: user.avatar ?? null, isAdmin: isAdmin(user.email),
      self: !!user.selfAt, dept: user.dept ?? null, roster,
    };
  },
});

export const signOut = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const s = await ctx.db.query('sessions').withIndex('by_token', (q) => q.eq('token', token)).unique();
    if (s) await ctx.db.delete(s._id);
  },
});

// ---- Nội bộ, gọi từ action (authActions.js, sync.js) ----
export const checkSession = internalQuery({
  args: { token: v.string(), now: v.optional(v.number()) },
  handler: async (ctx, { token, now }) => (await requireUser(ctx, token, now ?? null)).email,
});

// Dùng cho bộ chuyển tiếp realtime (HTTP action /relay-auth), relayAuth:ticket, petAuth:token: token hợp lệ -> {email, name}, không thì ném lỗi.
export const whoami = internalQuery({
  args: { token: v.string(), now: v.optional(v.number()) }, // now: lời gọi cũ vẫn gửi, không dùng
  handler: async (ctx, { token }) => {
    const session = await validSession(ctx, token);
    const user = session.name ? { email: session.email, name: session.name } : await userOf(ctx, session);
    return { email: user.email, name: user.name };
  },
});

// Đọc trước khi băm (signIn, register): user + số ms đăng nhập còn bị khoá vì sai nhiều lần.
export const loginState = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const e = normEmail(email);
    const user = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', e)).unique();
    return { user, wait: lockWait(await limitRow(ctx, `signin:${e}`)) };
  },
});

// signIn sai (mọi email đúng hình thức, có tài khoản hay không, trong team hay không: khoá 5 lần sai không thành chỗ dò email).
export const signInFailed = internalMutation({
  args: { email: v.string() },
  handler: (ctx, { email }) => bumpLimit(ctx, `signin:${normEmail(email)}`, SIGNIN_MAX_FAILS, SIGNIN_WINDOW_MS, SIGNIN_LOCK_MS),
});

// Người trong config tạo mật khẩu lần đầu, hoặc bất kỳ ai tạo lại mật khẩu khi admin đặt lại trực tiếp (mustReset). Người tự đăng
// ký tạo tài khoản qua link email (consumeSignup). selfKind: email thuộc loại tự đăng ký (lúc kiểm còn tài khoản đang đặt lại).
export const createUser = internalMutation({
  args: { email: v.string(), name: v.string(), passwordHash: v.string(), salt: v.string(), selfKind: v.optional(v.boolean()) },
  handler: async (ctx, { selfKind, ...args }) => {
    const existing = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', args.email)).unique();
    if (existing && !existing.mustReset) throw new ConvexError('Email này đã có mật khẩu, hãy đăng nhập');
    if (existing) {
      // Admin đặt lại trực tiếp (không qua yêu cầu): chỉ trong cửa sổ 30 phút.
      // (Không patch gì trước khi ném: ném lỗi thì Convex huỷ mọi lệnh ghi của mutation. mustReset cũ hết tác dụng nhờ resetActive.)
      if (!resetActive(existing)) throw new ConvexError('Lượt đặt lại đã hết hạn (30 phút), nhờ admin duyệt lại nhé');
      await ctx.db.patch(existing._id, { passwordHash: args.passwordHash, salt: args.salt, mustReset: false });
      for (const r of await ctx.db.query('resetRequests').withIndex('by_email', (q) => q.eq('email', args.email)).collect()) await ctx.db.delete(r._id);
      for (const s of await ctx.db.query('sessions').withIndex('by_email', (q) => q.eq('email', args.email)).collect()) await ctx.db.delete(s._id);
      await dropTokens(ctx, args.email, 'reset');
      return;
    }
    // Lúc kiểm còn tài khoản (đặt lại mật khẩu) mà giờ đã bị admin xoá: không tạo lại như người trong config (thiếu selfAt / nameKey).
    if (selfKind) throw new ConvexError('Tài khoản vừa bị xoá, tải lại trang rồi kích hoạt lại qua email nhé');
    await ctx.db.insert('users', { ...args, createdAt: Date.now() });
  },
});

// Đăng nhập / đăng ký thành công: thêm phiên, dọn luôn các phiên đã hết hạn của email đó (bảng sessions không phình mãi)
// và bộ đếm sai mật khẩu.
export const createSession = internalMutation({
  args: { email: v.string(), token: v.string() },
  handler: async (ctx, { email, token }) => {
    const now = Date.now();
    for (const s of await ctx.db.query('sessions').withIndex('by_email', (q) => q.eq('email', email)).collect()) if (s.expiresAt < now) await ctx.db.delete(s._id);
    await clearLimit(ctx, `signin:${email}`);
    const user = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', email)).unique();
    if (user?.pendingAt) throw new ConvexError('Đăng ký đang chờ admin duyệt'); // chặn thêm một lớp (race xoá rồi đăng ký lại)
    if (!canUse(signupKind(email), user)) throw new ConvexError('Email không có trong team'); // người bị bỏ khỏi config
    await ctx.db.insert('sessions', { email, token, expiresAt: now + SESSION_DAYS * 864e5, ...(user ? { name: user.name } : {}) });
  },
});

// Chạy một lần sau khi deploy: ghi `name` cho các phiên tạo trước khi có trường này. npx convex run --prod auth:backfillSessionNames
export const backfillSessionNames = internalMutation({
  args: {},
  handler: async (ctx) => {
    let n = 0;
    for (const s of await ctx.db.query('sessions').collect()) {
      if (s.name) continue;
      const user = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', s.email)).unique();
      if (user) { await ctx.db.patch(s._id, { name: user.name }); n++; }
    }
    return { filled: n };
  },
});

// Quản trị: xoá tài khoản để người đó tạo lại mật khẩu (khi quên mật khẩu).
// Chạy: npx convex run --prod auth:resetUser '{"email":"ten@example.com"}'
export const resetUser = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const e = normEmail(email);
    const user = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', e)).unique();
    if (user) await ctx.db.delete(user._id);
    if (user?.selfAt) await writeRoster(ctx);
    for (const s of await ctx.db.query('sessions').withIndex('by_email', (q) => q.eq('email', e)).collect()) await ctx.db.delete(s._id);
    const pos = await ctx.db.query('positions').withIndex('by_email', (q) => q.eq('email', e)).unique();
    if (pos) await ctx.db.delete(pos._id);
    for (const r of await ctx.db.query('resetRequests').withIndex('by_email', (q) => q.eq('email', e)).collect()) await ctx.db.delete(r._id);
    await dropTokens(ctx, e);
    for (const key of [`signin:${e}`, `reset:${e}`, `mail:signup:${e}`, `mail:reset:${e}`, `gym:track:${e}`]) await clearLimit(ctx, key);
    return { removed: !!user };
  },
});

// ---- Nhờ admin đặt lại mật khẩu (nội bộ, không cần email) ----
// Người dùng (chưa đăng nhập) gửi yêu cầu kèm MẬT KHẨU MỚI đã băm (từ authActions.requestAdminReset). Không lộ email có tài khoản hay
// không: mọi email đúng hình thức đi qua CÙNG giới hạn (60 s giữa hai lần, 3 lần / 30 phút rồi khoá 30 phút, bảng
// authLimits `reset:<email>`), cùng câu trả lời và cùng một vé chờ; chỉ tài khoản dùng được (có mật khẩu, còn quyền, không chờ duyệt
// đăng ký) mới thật sự có yêu cầu hiện cho admin. Gồm cả người tự đăng ký (trước 29/11 bị đẩy sang link email, câu báo khác lộ ai là
// người trong team.config.json).
export const RESET_REQ_GAP_MS = 60_000;
async function resetLimitGate(ctx, e) {
  const row = await limitRow(ctx, `reset:${e}`), now = Date.now();
  const wait = lockWait(row);
  if (wait) throw new ConvexError(`Gửi yêu cầu nhiều lần quá, ${lockText(wait)}`);
  if (row?.last && now - row.last < RESET_REQ_GAP_MS) throw new ConvexError('Vừa gửi yêu cầu rồi, đợi 1 phút rồi gửi lại nhé');
}
async function resetTarget(ctx, e) {
  const kind = signupKind(e);
  if (!kind) return null;
  const user = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', e)).unique();
  if (!user || user.pendingAt || !canUse(kind, user)) return null;
  return { name: teamMember(e)?.name ?? user.name };
}

export const checkResetRequest = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, { email }) => { await resetLimitGate(ctx, normEmail(email)); },
});

// ticketHash: SHA-256 của vé chờ (authActions trả vé cho client, client hỏi resetRequestState bằng vé để biết admin đã duyệt chưa).
export const putResetRequest = internalMutation({
  args: { email: v.string(), passwordHash: v.string(), salt: v.string(), ticketHash: v.string(), at: v.number() },
  handler: async (ctx, { email, passwordHash, salt, ticketHash, at }) => {
    const e = normEmail(email), key = `reset:${e}`;
    await resetLimitGate(ctx, e);
    await bumpLimit(ctx, key, RESET_REQ_MAX, RESET_REQ_WINDOW_MS, RESET_REQ_WINDOW_MS);
    await ctx.db.patch((await limitRow(ctx, key))._id, { last: Date.now() });
    const target = await resetTarget(ctx, e);
    if (!target) return; // email không có / chưa có mật khẩu / không còn quyền: như đã gửi, không ghi gì cho admin
    const old = await ctx.db.query('resetRequests').withIndex('by_email', (q) => q.eq('email', e)).first();
    // Đã có yêu cầu pending còn hạn: yêu cầu mới vẫn thay mật khẩu nhưng đếm n để admin thấy "có N yêu cầu trong 30 phút".
    const n = old?.status === 'pending' && old.at + REQUEST_TTL_MS > Date.now() ? (old.n ?? 1) + 1 : 1;
    const doc = { email: e, name: target.name, at, status: 'pending', passwordHash, salt, ticketHash, n };
    if (old) await ctx.db.replace(old._id, doc); else await ctx.db.insert('resetRequests', doc);
  },
});

// Màn "đang chờ duyệt" hỏi mỗi 3 giây bằng vé `<mốc ms>.<64 hex>` nhận lúc gửi: 'pending' | 'done' (admin đã duyệt, đăng nhập bằng
// mật khẩu vừa nhập) | 'gone' (hết hạn / bị huỷ). Vé không khớp yêu cầu thật nào (email không có tài khoản, hoặc yêu cầu đã bị thay /
// xoá) trả 'pending' tới hết 30 phút tính từ mốc trong vé rồi 'gone', y như một yêu cầu thật không ai duyệt: không dò được email.
// t: client gửi phút hiện tại để kết quả cache của Convex (theo args) không giữ 'pending' quá hạn.
const sha256Hex = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
export const TICKET_RE = /^(\d{13})\.[0-9a-f]{64}$/;
export const resetRequestState = query({
  args: { email: v.string(), ticket: v.string(), t: v.optional(v.number()) },
  handler: async (ctx, { email, ticket }) => {
    const m = TICKET_RE.exec(ticket);
    if (!m || !emailShape(email)) return { state: 'gone' };
    const now = Date.now(), h = await sha256Hex(ticket);
    const rows = !knownDomain(email) ? [] : await ctx.db.query('resetRequests').withIndex('by_email', (q) => q.eq('email', normEmail(email))).collect();
    const req = rows.find((r) => r.ticketHash === h);
    if (req) return { state: req.status === 'approved' ? 'done' : req.status === 'pending' && req.at + REQUEST_TTL_MS > now ? 'pending' : 'gone' };
    const at = Number(m[1]);
    return { state: at <= now + 60_000 && now < at + REQUEST_TTL_MS ? 'pending' : 'gone' };
  },
});

// Admin xem danh sách yêu cầu đang chờ (hiện thông báo trong app).
export const resetRequests = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await requireUser(ctx, token);
    if (!isAdmin(user.email)) return [];
    const rows = await ctx.db.query('resetRequests').withIndex('by_status', (q) => q.eq('status', 'pending')).collect();
    return rows.filter((r) => r.at + REQUEST_TTL_MS > Date.now()).map((r) => ({ id: r._id, name: r.name, email: r.email, at: r.at, n: r.n ?? 1 }));
  },
});

// Admin đặt lại mật khẩu cho một người (theo tên nhân vật): tài khoản về trạng thái "tạo mật khẩu mới",
// mọi phiên của người đó bị đăng xuất, avatar/vị trí giữ nguyên. Yêu cầu đang chờ (nếu có) được đánh dấu đã duyệt.
export const adminReset = mutation({
  args: { token: v.string(), name: v.string() },
  handler: async (ctx, { token, name }) => {
    const admin = await requireUser(ctx, token);
    if (!isAdmin(admin.email)) throw new ConvexError('Chỉ admin mới đặt lại được mật khẩu');
    const member = await accountByName(ctx, name);
    if (!member) throw new ConvexError('Không tìm thấy người này');
    const e = member.email;
    if (e === admin.email) throw new ConvexError('Đặt lại cho chính mình thì dùng "Quên mật khẩu" nhé');
    if (isAdmin(e)) throw new ConvexError('Không đặt lại mật khẩu cho admin khác');
    const user = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', e)).unique();
    if (!user) throw new ConvexError(`${member.name} chưa từng tạo mật khẩu`);
    if (user.pendingAt) throw new ConvexError(`${member.name} đang chờ duyệt đăng ký, hãy Duyệt hoặc Từ chối trước`);
    for (const s of await ctx.db.query('sessions').withIndex('by_email', (q) => q.eq('email', e)).collect()) await ctx.db.delete(s._id);
    await dropTokens(ctx, e, 'reset'); // admin đặt lại thay: link đặt lại qua email (nếu có) hết hiệu lực
    const req = await ctx.db.query('resetRequests').withIndex('by_email', (q) => q.eq('email', e)).first();
    if (req?.status === 'pending' && req.passwordHash && req.at + REQUEST_TTL_MS > Date.now()) {
      // Có yêu cầu kèm mật khẩu mới: duyệt = áp dụng luôn, người đó tự đăng nhập bằng mật khẩu vừa nhập.
      await ctx.db.patch(user._id, { passwordHash: req.passwordHash, salt: req.salt, mustReset: false });
      // Giữ bản ghi ở trạng thái 'approved' (bỏ mật khẩu băm) để màn chờ của người đó (resetRequestState) biết đã duyệt và tự đăng
      // nhập; signIn thành công (clearResetRequest) xoá hẳn.
      await ctx.db.patch(req._id, { status: 'approved', by: admin.email, approvedAt: Date.now(), passwordHash: undefined, salt: undefined });
      await clearLimit(ctx, `signin:${e}`); // người đó đăng nhập ngay bằng mật khẩu mới, đừng để khoá do người khác dò mật khẩu cũ
      console.log(`adminReset: ${admin.email} duyệt mật khẩu mới cho ${e}`);
      return { applied: true };
    }
    // Không có yêu cầu: tài khoản về trạng thái "tạo mật khẩu mới" trong 30 phút.
    await ctx.db.patch(user._id, { mustReset: true, mustResetAt: Date.now() });
    if (req) await ctx.db.delete(req._id);
    console.log(`adminReset: ${admin.email} đặt lại mật khẩu cho ${e}`);
    return { applied: false };
  },
});

// Đăng nhập thành công bằng mật khẩu: người này nhớ mật khẩu rồi -> bỏ yêu cầu đặt lại đang chờ và link đặt lại qua email (nếu có).
export const clearResetRequest = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    for (const r of await ctx.db.query('resetRequests').withIndex('by_email', (q) => q.eq('email', email)).collect()) await ctx.db.delete(r._id);
    await dropTokens(ctx, email, 'reset');
  },
});

// Admin đổi bộ phận của người tự đăng ký (theo tên nhân vật): hr | mkt | hrm | mktm (trưởng nhóm), null = "Khác" (không có chỗ ngồi).
// Người trong team.config.json giữ role theo config. Chỗ ngồi mới hiện ở lần tải trang sau.
export const setDept = mutation({
  args: { token: v.string(), name: v.string(), dept: v.union(v.string(), v.null()) },
  handler: async (ctx, { token, name, dept }) => {
    const admin = await requireUser(ctx, token);
    if (!isAdmin(admin.email)) throw new ConvexError('Chỉ admin mới đổi được bộ phận');
    if (dept !== null && !DEPTS.includes(dept)) throw new ConvexError('Bộ phận không hợp lệ');
    const acc = await accountByName(ctx, name);
    if (!acc) throw new ConvexError('Không tìm thấy người này');
    if (!acc.self) throw new ConvexError(`${acc.name} có trong team.config.json, đổi role ở đó`);
    if ((acc.user.dept ?? null) === dept) return { dept };
    await ctx.db.patch(acc.user._id, { dept: dept ?? undefined });
    await writeRoster(ctx);
    console.log(`setDept: ${admin.email} đặt ${acc.email} -> ${dept ?? 'khác'}`);
    return { dept };
  },
});

// Admin xoá tài khoản tự đăng ký (đăng ký nhầm / giả danh), cũng là "Từ chối" một đăng ký đang chờ duyệt: như resetUser nhưng chỉ
// cho người tự đăng ký, gọi từ app. Email đó đăng ký lại được (lượt đã dùng trong trần mỗi ngày không được trả lại).
export const adminRemove = mutation({
  args: { token: v.string(), name: v.string() },
  handler: async (ctx, { token, name }) => {
    const admin = await requireUser(ctx, token);
    if (!isAdmin(admin.email)) throw new ConvexError('Chỉ admin mới xoá được tài khoản');
    const acc = await accountByName(ctx, name);
    if (!acc) throw new ConvexError('Không tìm thấy người này');
    if (!acc.self) throw new ConvexError(`${acc.name} có trong team.config.json, không xoá từ app`);
    if (isAdmin(acc.email)) throw new ConvexError('Không xoá tài khoản admin');
    const e = acc.email;
    await ctx.db.delete(acc.user._id);
    for (const s of await ctx.db.query('sessions').withIndex('by_email', (q) => q.eq('email', e)).collect()) await ctx.db.delete(s._id);
    const pos = await ctx.db.query('positions').withIndex('by_email', (q) => q.eq('email', e)).unique();
    if (pos) await ctx.db.delete(pos._id);
    const thanks = await ctx.db.query('thayThanks').withIndex('by_email', (q) => q.eq('email', e)).unique(); // sổ cảm ơn Thầy xem: không còn tên người đã xoá
    if (thanks) await ctx.db.delete(thanks._id);
    for (const r of await ctx.db.query('resetRequests').withIndex('by_email', (q) => q.eq('email', e)).collect()) await ctx.db.delete(r._id);
    await dropTokens(ctx, e);
    for (const key of [`signin:${e}`, `reset:${e}`, `mail:signup:${e}`, `mail:reset:${e}`, `gym:track:${e}`]) await clearLimit(ctx, key);
    await writeRoster(ctx);
    console.log(`adminRemove: ${admin.email} xoá tài khoản tự đăng ký ${e} (${acc.name})`);
    return { removed: true };
  },
});

// ---- Admin xem người mới (bảng realtime cạnh "Yêu cầu đổi mật khẩu") ----
// Tài khoản tự đăng ký đang chờ duyệt (selfSignupApproval) và người tự đăng ký trong NEW_DAYS ngày gần nhất (recent: true; admin
// đổi bộ phận / xoá được ngay cả khi người đó chưa có nhân vật). Đọc theo index by_pendingAt / by_selfAt. Người thường -> [].
const NEW_DAYS = 3;
export const signupRequests = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await requireUser(ctx, token);
    if (!isAdmin(user.email)) return [];
    const pending = await ctx.db.query('users').withIndex('by_pendingAt', (q) => q.gt('pendingAt', 0)).collect();
    const recent = (await ctx.db.query('users').withIndex('by_selfAt', (q) => q.gt('selfAt', Date.now() - NEW_DAYS * 864e5)).collect()).filter((u) => !u.pendingAt);
    return [
      ...pending.map((u) => ({ name: u.name, email: u.email, dept: u.dept ?? null, at: u.pendingAt })),
      ...recent.map((u) => ({ name: u.name, email: u.email, dept: u.dept ?? null, at: u.selfAt, recent: true })),
    ];
  },
});

// Admin duyệt một đăng ký đang chờ (theo tên nhân vật), có thể chọn lại bộ phận (dept: hr | mkt | hrm | mktm | null = Khác;
// không gửi = giữ bộ phận người đó chọn). Từ chối = auth:adminRemove.
export const approveSignup = mutation({
  args: { token: v.string(), name: v.string(), dept: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { token, name, dept }) => {
    const admin = await requireUser(ctx, token);
    if (!isAdmin(admin.email)) throw new ConvexError('Chỉ admin mới duyệt được đăng ký');
    if (dept != null && !DEPTS.includes(dept)) throw new ConvexError('Bộ phận không hợp lệ');
    const acc = await accountByName(ctx, name);
    if (!acc?.self || !acc.user.pendingAt) throw new ConvexError('Không còn đăng ký này (đã duyệt hoặc đã xoá)');
    await ctx.db.patch(acc.user._id, { pendingAt: undefined, ...(dept !== undefined ? { dept: dept ?? undefined } : {}) });
    await writeRoster(ctx);
    console.log(`approveSignup: ${admin.email} duyệt ${acc.email} (${acc.name})`);
    return { ok: true };
  },
});

// ---- Dọn bảng (cron mỗi ngày, convex/crons.js) ----
// authLimits: dòng có `since` cũ hơn 24 giờ và không còn khoá (mọi cửa sổ đếm đều ≤ 24 giờ nên đã hết tác dụng), trừ bộ đếm chung
// (signup:all, mail:signup:all). resetRequests: bản ghi 'approved' quá 30 phút sau khi duyệt. Theo lô nhỏ (đọc theo index, ≤ 100
// dòng / lần); lô đầy thì hẹn chạy tiếp, tối đa 20 lô / ngày, để hợp gói Free.
export const CLEAN_BATCH = 100, CLEAN_MAX_ROUNDS = 20;
const KEEP_KEYS = new Set([SIGNUP_KEY, 'mail:signup:all']);
export const cleanupAuth = internalMutation({
  args: { round: v.optional(v.number()) },
  handler: async (ctx, { round = 0 }) => {
    const now = Date.now();
    const old = await ctx.db.query('authLimits').withIndex('by_since', (q) => q.lt('since', now - 864e5)).take(CLEAN_BATCH);
    let limits = 0;
    for (const r of old) if (!KEEP_KEYS.has(r.key) && (r.lockedUntil ?? 0) <= now) { await ctx.db.delete(r._id); limits++; }
    const appr = await ctx.db.query('resetRequests').withIndex('by_status', (q) => q.eq('status', 'approved')).take(CLEAN_BATCH);
    let reqs = 0;
    for (const r of appr) if ((r.approvedAt ?? r.at) + REQUEST_TTL_MS < now) { await ctx.db.delete(r._id); reqs++; }
    const more = (old.length === CLEAN_BATCH && limits > 0) || (appr.length === CLEAN_BATCH && reqs > 0);
    if (more && round + 1 < CLEAN_MAX_ROUNDS) await ctx.scheduler.runAfter(0, internal.auth.cleanupAuth, { round: round + 1 });
    return { limits, reqs, more };
  },
});

// ---- Link qua email: kích hoạt tài khoản / đặt lại mật khẩu (sinh token + gửi mail ở authActions.js) ----
// Token 32 byte ngẫu nhiên chỉ nằm trong #fragment của link; DB chỉ lưu SHA-256. Dùng một lần; chỉ link mới nhất cùng loại còn hiệu
// lực. Giới hạn theo NGƯỜI NHẬN (loại + email): 60 s giữa hai lần, tối đa 3 thư / 24 giờ (rồi khoá tới hết cửa sổ). Không có khoá
// chung cho cả hệ thống (người lạ không chặn được thư của người khác); riêng thư kích hoạt — bịa được vô số địa chỉ — có nhịp toàn cục: 40 thư đầu mỗi cửa sổ 24 giờ gửi ngay, sau đó tối đa 1 thư / 5 phút cho cả hệ thống (chậm lại, không khoá).
export const LINK_TTL_MS = { signup: 60 * 60_000, reset: 30 * 60_000 };
export const MAIL_COOLDOWN_MS = 60_000, MAIL_PER_RECIPIENT = 3, MAIL_RECIPIENT_WINDOW_MS = 864e5;
export const SIGNUP_FREE_PER_DAY = 40, SIGNUP_SLOW_GAP_MS = 5 * 60_000;
const SIGNUP_PACE_KEY = 'mail:signup:all';
const tokensOf = (ctx, email) => ctx.db.query('mailTokens').withIndex('by_email', (q) => q.eq('email', email)).collect();
async function dropTokens(ctx, email, kind) {
  for (const t of await tokensOf(ctx, email)) if (!kind || t.kind === kind) await ctx.db.delete(t._id);
}
// Token còn hạn theo băm, và là link MỚI NHẤT cùng loại của email đó (gửi link mới thì link cũ hết hiệu lực; gửi mới mà SMTP lỗi
// thì token mới bị bỏ nên link cũ dùng lại được). Không thì null.
async function liveToken(ctx, tokenHash) {
  const t = await ctx.db.query('mailTokens').withIndex('by_hash', (q) => q.eq('tokenHash', tokenHash)).unique();
  if (!t || t.expiresAt <= Date.now()) return null;
  const newer = (await tokensOf(ctx, t.email)).some((o) => o.kind === t.kind && o.at > t.at);
  return newer ? null : t;
}
// Nhịp thư kích hoạt toàn cục: ms còn phải chờ (0 = gửi được).
async function signupPaceWait(ctx, now) {
  const g = await limitRow(ctx, SIGNUP_PACE_KEY);
  if (!g || now - g.since >= 864e5 || g.n < SIGNUP_FREE_PER_DAY) return 0;
  return Math.max(0, (g.last ?? 0) + SIGNUP_SLOW_GAP_MS - now);
}
async function signupPaceBump(ctx, now) {
  const g = await limitRow(ctx, SIGNUP_PACE_KEY);
  const fresh = !g || now - g.since >= 864e5;
  const doc = { key: SIGNUP_PACE_KEY, n: fresh ? 1 : g.n + 1, since: fresh ? now : g.since, last: now };
  if (g) await ctx.db.replace(g._id, doc); else await ctx.db.insert('authLimits', doc);
}

// Có gửi link loại này cho email không: signup -> email được vào chưa có tài khoản (người tự đăng ký hoặc người trong config chưa tạo
// mật khẩu); reset -> tài khoản còn quyền (canUse), không chờ duyệt (gồm cả tài khoản admin vừa đặt lại, mustReset).
async function mailTarget(ctx, e, kind) {
  const k = signupKind(e);
  const user = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', e)).unique();
  const send = kind === 'signup' ? !!k && !user : canUse(k, user) && !!user && !user.pendingAt;
  return send ? { name: k?.member?.name ?? user?.name ?? null } : null;
}

// Xin gửi link: kiểm + ghi giới hạn rồi quyết định có gửi không. Không lộ email có tài khoản hay không: mọi nhánh qua cùng giới hạn,
// cùng số lần đọc / ghi, và trả cùng kết quả; thư (nếu có) do job nền authActions:deliverLink gửi (ctx.scheduler), nên lời gọi
// cũng không chậm hơn khi có gửi thật. Email ngoài team cũng vậy: không còn câu "Email không có trong team".
export const reserveMail = internalMutation({
  args: { email: v.string(), kind: v.string() },
  handler: async (ctx, { email, kind }) => {
    const e = normEmail(email), now = Date.now();
    if (!LINK_TTL_MS[kind]) throw new ConvexError('Loại link không hợp lệ');
    if (!emailShape(e)) throw new ConvexError('Email không hợp lệ');
    if (!knownDomain(e)) return { ok: true }; // tên miền ngoài config: như đã nhận, không ghi dòng giới hạn
    // Email ngoài team (signupKind null) đi y như email trong team rồi không gửi; nhịp thư kích hoạt chung áp cho MỌI email, kể cả người
    // trong team.config.json (trước 29/11 người trong team được miễn nhịp nên lúc hệ thống chậm lại câu báo khác nhau lộ ai trong team).
    const paced = kind === 'signup';
    const pace = paced ? await signupPaceWait(ctx, now) : 0;
    if (pace) throw new ConvexError(`Hệ thống đang gửi nhiều thư kích hoạt, thử lại sau ${Math.ceil(pace / 60_000)} phút nhé`);
    const key = `mail:${kind}:${e}`, row = await limitRow(ctx, key);
    if (row?.last && now - row.last < MAIL_COOLDOWN_MS) throw new ConvexError(`Vừa gửi rồi, đợi ${Math.ceil((MAIL_COOLDOWN_MS - (now - row.last)) / 1000)} giây nữa nhé`);
    const w = lockWait(row);
    if (w) throw new ConvexError(`Hôm nay đã gửi đủ ${MAIL_PER_RECIPIENT} thư cho email này, ${lockText(w)} (hoặc nhờ admin)`);
    await bumpLimit(ctx, key, MAIL_PER_RECIPIENT, MAIL_RECIPIENT_WINDOW_MS, MAIL_RECIPIENT_WINDOW_MS);
    await ctx.db.patch((await limitRow(ctx, key))._id, { last: now });
    if (paced) await signupPaceBump(ctx, now); // tính cả lời xin không gửi (email đã có tài khoản) để nhịp không thành chỗ dò
    if (await mailTarget(ctx, e, kind)) await ctx.scheduler.runAfter(0, internal.authActions.deliverLink, { email: e, kind });
    return { ok: true };
  },
});

// Job nền (deliverLink) vừa sinh token: kiểm lại còn gửi được không, dọn link hết hạn của email, lưu băm. Không còn -> null.
export const storeMailToken = internalMutation({
  args: { email: v.string(), kind: v.string(), tokenHash: v.string() },
  handler: async (ctx, { email, kind, tokenHash }) => {
    const e = normEmail(email), now = Date.now();
    if (!LINK_TTL_MS[kind]) return null;
    const target = await mailTarget(ctx, e, kind);
    if (!target) return null;
    for (const t of await tokensOf(ctx, e)) if (t.expiresAt <= now) await ctx.db.delete(t._id);
    await ctx.db.insert('mailTokens', { email: e, kind, tokenHash, at: now, expiresAt: now + LINK_TTL_MS[kind] });
    return target;
  },
});

// Gửi mail lỗi: bỏ token (link cũ còn hạn, nếu có, dùng lại được). KHÔNG xoá mốc 60 s: chỉ nhánh có gửi mới tới đây, xoá mốc thì
// "xin lại ngay được" sẽ cho biết email có tài khoản hay không.
export const dropMailToken = internalMutation({
  args: { tokenHash: v.string() },
  handler: async (ctx, { tokenHash }) => {
    const t = await ctx.db.query('mailTokens').withIndex('by_hash', (q) => q.eq('tokenHash', tokenHash)).unique();
    if (t) await ctx.db.delete(t._id);
  },
});

// Đọc trước khi băm (authActions checkLink / completeSignup / completeReset): token còn hạn -> {kind, email, user, name};
// nameKey (kích hoạt): thêm nameTaken, full (đủ trần tự đăng ký). Không còn -> null.
export const linkState = internalQuery({
  args: { tokenHash: v.string(), nameKey: v.optional(v.string()) },
  handler: async (ctx, { tokenHash, nameKey }) => {
    const t = await liveToken(ctx, tokenHash);
    if (!t) return null;
    const user = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', t.email)).unique();
    const k = signupKind(t.email);
    const out = {
      kind: t.kind, email: t.email, hasUser: !!user, pending: !!user?.pendingAt, name: k?.member?.name ?? user?.name ?? null,
      member: !!k?.member, allowed: !!k, usable: canUse(k, user),
    };
    if (nameKey) Object.assign(out, { nameTaken: await nameTaken(ctx, nameKey), full: (await keyWait(ctx)) > 0 });
    return out;
  },
});

// Bấm link kích hoạt rồi điền tên, bộ phận, mật khẩu: kiểm lại mọi thứ trong giao dịch (token, chưa có tài khoản, trùng tên — hai
// người cùng lúc lấy một tên thì Convex chạy lại một bên và bên đó thấy tên đã có —, trần mỗi ngày), tạo tài khoản, huỷ token.
// Trả {email, pending} (pending: chờ admin duyệt, chưa tạo phiên).
// Người trong team.config.json (kích hoạt lần đầu qua link khi đã bật SMTP): chỉ có mật khẩu, tên theo config, không tính trần.
export const consumeSignup = internalMutation({
  args: { tokenHash: v.string(), name: v.optional(v.string()), nameKey: v.optional(v.string()), dept: v.optional(v.string()), passwordHash: v.string(), salt: v.string() },
  handler: async (ctx, { tokenHash, name, nameKey, dept, passwordHash, salt }) => {
    const t = await liveToken(ctx, tokenHash);
    if (!t || t.kind !== 'signup') throw new ConvexError('Link không hợp lệ, đã dùng hoặc đã hết hạn. Gửi lại link mới nhé');
    const e = t.email;
    const k = signupKind(e);
    if (!k) throw new ConvexError('Email không có trong team');
    if (await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', e)).unique()) throw new ConvexError('Email này đã có tài khoản, hãy đăng nhập');
    if (k.member) {
      await ctx.db.insert('users', { email: e, name: k.member.name, passwordHash, salt, createdAt: Date.now() });
      await dropTokens(ctx, e);
      console.log(`consumeSignup: ${e} (trong team) tạo mật khẩu qua email`);
      return { email: e, pending: false };
    }
    if (!name || !nameKey) throw new ConvexError('Tên nhân vật cần 2–20 ký tự');
    if (await nameTaken(ctx, nameKey)) throw new ConvexError('Tên này đã có người dùng, chọn tên khác nhé');
    if (await keyWait(ctx)) throw new ConvexError('Hôm nay đã có nhiều tài khoản mới, thử lại ngày mai hoặc nhờ admin nhé');
    const d = SIGNUP_DEPTS.includes(dept) ? dept : undefined;
    const now = Date.now();
    await ctx.db.insert('users', {
      email: e, name, passwordHash, salt, createdAt: now, selfAt: now, nameKey, ...(d ? { dept: d } : {}), ...(SIGNUP_APPROVAL ? { pendingAt: now } : {}),
    });
    await dropTokens(ctx, e);
    await bumpLimit(ctx, SIGNUP_KEY, SELF_DAILY_MAX, SELF_WINDOW_MS, SELF_WINDOW_MS);
    if (!SIGNUP_APPROVAL) await writeRoster(ctx);
    console.log(`consumeSignup: tự đăng ký ${e} (${name}, ${d ?? 'khác'})${SIGNUP_APPROVAL ? ', chờ admin duyệt' : ''}`);
    return { email: e, pending: SIGNUP_APPROVAL };
  },
});

// Bấm link đặt lại rồi nhập mật khẩu mới: đổi mật khẩu, đăng xuất mọi phiên cũ, bỏ yêu cầu nhờ admin + bộ đếm sai, huỷ token.
export const consumeReset = internalMutation({
  args: { tokenHash: v.string(), passwordHash: v.string(), salt: v.string() },
  handler: async (ctx, { tokenHash, passwordHash, salt }) => {
    const t = await liveToken(ctx, tokenHash);
    if (!t || t.kind !== 'reset') throw new ConvexError('Link không hợp lệ, đã dùng hoặc đã hết hạn. Gửi lại link mới nhé');
    const e = t.email;
    const user = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', e)).unique();
    if (!user || user.pendingAt || !canUse(signupKind(e), user)) throw new ConvexError('Link không hợp lệ, đã dùng hoặc đã hết hạn. Gửi lại link mới nhé');
    await ctx.db.patch(user._id, { passwordHash, salt, mustReset: false });
    for (const s of await ctx.db.query('sessions').withIndex('by_email', (q) => q.eq('email', e)).collect()) await ctx.db.delete(s._id);
    for (const r of await ctx.db.query('resetRequests').withIndex('by_email', (q) => q.eq('email', e)).collect()) await ctx.db.delete(r._id);
    await dropTokens(ctx, e);
    await clearLimit(ctx, `signin:${e}`);
    console.log(`consumeReset: ${e} đặt lại mật khẩu qua email`);
    return { email: e };
  },
});

