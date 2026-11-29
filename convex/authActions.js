// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
'use node';
// Đăng ký / đăng nhập: băm mật khẩu bằng scrypt và sinh token phiên ngẫu nhiên (Node crypto).
// Các action này không cần token nên mọi kiểm tra rẻ (email thuộc team, đã có mật khẩu, đang bị khoá) chạy TRƯỚC scrypt.
import { action, internalAction } from './_generated/server';
import { internal } from './_generated/api';
import { v, ConvexError } from 'convex/values';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import nodemailer from 'nodemailer';
import { normEmail, signupKind, cleanName, SIGNUP_DEPTS, canUse, mailEnabled } from './lib/team.js';
const RESET_WINDOW_MS = 30 * 60_000; // = auth.js RESET_WINDOW_MS (file 'use node' không import hàm Convex của auth.js)
const resetActive = (u) => !!u?.mustReset && (u.mustResetAt ?? 0) + RESET_WINDOW_MS > Date.now();

const hash = (password, salt) => scryptSync(password, salt, 64).toString('hex');

async function newSession(ctx, email) {
  const token = randomBytes(32).toString('hex');
  await ctx.runMutation(internal.auth.createSession, { email, token });
  return token;
}

// Lần đầu: tạo mật khẩu. Nếu đặt biến INVITE_CODE trên Convex thì phải nhập thêm mã mời (mặc định không cần).
// Chỉ dùng khi CHƯA đặt SMTP: người trong team.config.json (tên theo config) và tài khoản đã có đang tạo lại mật khẩu (mustReset).
// Đã đặt SMTP thì mọi lần tạo / tạo lại mật khẩu đi qua link email (sendSignupLink / sendResetLink), để không ai đặt mật khẩu
// trước chủ email. Email công ty ngoài config luôn phải kích hoạt qua link.
export const register = action({
  args: { email: v.string(), password: v.string(), inviteCode: v.optional(v.string()), name: v.optional(v.string()), dept: v.optional(v.string()) },
  handler: async (ctx, { email, password, inviteCode }) => {
    const e = normEmail(email);
    const kind = signupKind(e);
    if (!kind) throw new ConvexError('Email không có trong team');
    if (process.env.INVITE_CODE && (inviteCode || '').trim() !== process.env.INVITE_CODE) throw new ConvexError('Sai mã mời');
    if (password.length < 8) throw new ConvexError('Mật khẩu cần ít nhất 8 ký tự');
    if (mailEnabled()) throw new ConvexError('Tạo mật khẩu qua link gửi tới email: bấm "Gửi link" nhé');
    const { user } = await ctx.runQuery(internal.auth.loginState, { email: e });
    // Email ngoài config (chỉ còn tới đây khi SMTP từng bật rồi bị gỡ): một câu chung cho có / chưa có / không còn quyền, trừ tài
    // khoản đang được admin đặt lại (mustReset, chính admin vừa mở cửa sổ đó) — để register không thành chỗ dò email nào có tài khoản.
    if (kind.self && !(canUse(kind, user) && resetActive(user))) throw new ConvexError('Chưa bật gửi email nên chưa tự đăng ký / đặt lại được, nhờ admin nhé');
    if (!canUse(kind, user)) throw new ConvexError('Email không có trong team');
    if (user && !resetActive(user)) throw new ConvexError(user.pendingAt ? 'Đăng ký đang chờ admin duyệt' : user.mustReset ? 'Lượt đặt lại đã hết hạn (30 phút), nhờ admin duyệt lại nhé' : 'Email này đã có mật khẩu, hãy đăng nhập');
    const salt = randomBytes(16).toString('hex');
    await ctx.runMutation(internal.auth.createUser, { email: e, name: kind.member?.name ?? user.name, salt, passwordHash: hash(password, salt), ...(kind.self ? { selfKind: true } : {}) });
    return { token: await newSession(ctx, e) };
  },
});

export const signIn = action({
  args: { email: v.string(), password: v.string() },
  handler: async (ctx, { email, password }) => {
    const e = normEmail(email);
    const kind = signupKind(e);
    if (!kind) throw new ConvexError('Sai email hoặc mật khẩu');
    const res = await ctx.runQuery(internal.auth.loginState, { email: e });
    // Người bị bỏ khỏi team.config.json (tài khoản không phải tự đăng ký): như không có tài khoản, không băm.
    const user = res.user && canUse(kind, res.user) ? res.user : null;
    if (res.wait) throw new ConvexError(`Sai mật khẩu nhiều lần quá, thử lại sau ${Math.ceil(res.wait / 60_000)} phút nhé`);
    // Người trong team: trạng thái tài khoản vốn hiện ở auth:status, báo ngay (không băm). Email ngoài config: chỉ báo sau khi đúng
    // mật khẩu, và vẫn đếm lần sai khi chưa có tài khoản, để thông báo / khoá không cho biết email nào đã có tài khoản.
    if (kind.member && resetActive(user)) throw new ConvexError('Tài khoản đang chờ tạo mật khẩu mới (admin đã đặt lại)');
    if (!user) {
      if (!kind.member) await ctx.runMutation(internal.auth.signInFailed, { email: e });
      throw new ConvexError('Sai email hoặc mật khẩu');
    }
    if (!timingSafeEqual(Buffer.from(hash(password, user.salt), 'hex'), Buffer.from(user.passwordHash, 'hex'))) {
      await ctx.runMutation(internal.auth.signInFailed, { email: e });
      throw new ConvexError('Sai email hoặc mật khẩu');
    }
    if (resetActive(user)) throw new ConvexError('Tài khoản đang chờ tạo mật khẩu mới (admin đã đặt lại)');
    if (user.pendingAt) throw new ConvexError('Đăng ký đang chờ admin duyệt'); // chưa duyệt: không vào được
    await ctx.runMutation(internal.auth.clearResetRequest, { email: e });
    return { token: await newSession(ctx, e) };
  },
});


// Quên mật khẩu (nội bộ): người dùng tự nhập mật khẩu MỚI, admin chỉ cần duyệt trong app. Mật khẩu băm scrypt ngay tại đây.
export const requestAdminReset = action({
  args: { email: v.string(), password: v.string() },
  handler: async (ctx, { email, password }) => {
    if (password.length < 8) throw new ConvexError('Mật khẩu cần ít nhất 8 ký tự');
    const e = normEmail(email);
    const kind = signupKind(e);
    if (!kind) throw new ConvexError('Email không có trong team');
    if (!kind.member) throw new ConvexError('Email ngoài danh sách team đặt lại mật khẩu qua link gửi tới email: bấm "Quên mật khẩu?"');
    await ctx.runQuery(internal.auth.checkResetRequest, { email: e }); // chưa có tài khoản / vừa gửi / gửi quá nhiều -> ném lỗi, khỏi băm
    const salt = randomBytes(16).toString('hex');
    await ctx.runMutation(internal.auth.putResetRequest, { email: e, passwordHash: hash(password, salt), salt });
  },
});

// ---- Link qua email: kích hoạt tài khoản tự đăng ký / đặt lại mật khẩu (giới hạn và lưu token ở auth.js) ----
// Cấu hình trên Convex: SMTP_HOST, SMTP_PORT (465 = SSL, 587 = STARTTLS), SMTP_USER, SMTP_PASS, MAIL_FROM (tuỳ chọn),
// APP_URL (tuỳ chọn, mặc định bản prod). Chưa đặt SMTP thì hai nút gửi link báo lỗi cho mọi email như nhau.
const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/; // 32 byte base64url
const appUrl = () => (process.env.APP_URL || 'http://localhost:5173').replace(/\/+$/, '');
const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const BAD_LINK = 'Link không hợp lệ, đã dùng hoặc đã hết hạn. Gửi lại link mới nhé';

async function sendLinkMail(to, kind, link, name) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM } = process.env;
  const port = Number(SMTP_PORT || 465);
  const transport = nodemailer.createTransport({
    host: SMTP_HOST, port, secure: port === 465, auth: { user: SMTP_USER, pass: SMTP_PASS },
    connectionTimeout: 12_000, greetingTimeout: 12_000, socketTimeout: 20_000, // SMTP treo thì báo lỗi sớm, không giữ action lâu
  });
  const signup = kind === 'signup';
  const subject = signup ? 'Kích hoạt tài khoản văn phòng Office Garden' : 'Đặt lại mật khẩu Office Garden';
  // signup + name: người trong team chỉ tạo mật khẩu; signup không name: người tự đăng ký chọn tên, bộ phận, mật khẩu.
  const hello = name ? `Chào ${name},` : 'Chào bạn,';
  const what = !signup ? 'Bấm link dưới đây để đặt mật khẩu mới. Đặt xong, mọi phiên đăng nhập cũ của bạn bị đăng xuất.'
    : name ? `Bấm link dưới đây để tạo mật khẩu vào văn phòng 3D cho ${to}.`
    : `Bấm link dưới đây để tạo tài khoản văn phòng 3D cho ${to} (chọn tên nhân vật, bộ phận và mật khẩu).`;
  const ttl = signup ? '60 phút' : '30 phút';
  const ignore = signup ? 'Nếu bạn không yêu cầu, cứ bỏ qua email này.' : 'Nếu bạn không yêu cầu, cứ bỏ qua email này, mật khẩu cũ vẫn dùng được.';
  await transport.sendMail({
    from: MAIL_FROM || `Office Garden <${SMTP_USER}>`,
    to, subject,
    text: `${hello}\n\n${what}\n${link}\n\nLink dùng một lần, hết hạn sau ${ttl}. ${ignore}\n\nOffice Garden`,
    html: `<div style="font-family:Inter,system-ui,sans-serif;font-size:15px;color:#1f2937;line-height:1.5">
      <p>${escHtml(hello)}</p><p>${escHtml(what)}</p>
      <p><a href="${escHtml(link)}" style="display:inline-block;padding:10px 18px;border-radius:10px;background:#2563eb;color:#fff;font-weight:700;text-decoration:none">${signup ? 'Kích hoạt tài khoản' : 'Đặt mật khẩu mới'}</a></p>
      <p style="color:#6b7280;font-size:13px">Link dùng một lần, hết hạn sau ${ttl}. ${escHtml(ignore)}<br>Không bấm được thì dán link này vào trình duyệt: ${escHtml(link)}</p>
      <p>— Office Garden</p></div>`,
  });
}

// Xin gửi link (kind signup / reset). Kết quả luôn {ok: true} cho email hợp lệ, có gửi thật hay không: auth:reserveMail quyết định
// và hẹn job nền deliverLink gửi thư, nên phản hồi và thời gian như nhau (lỗi SMTP chỉ ghi log, người dùng bấm "Gửi lại").
async function sendLink(ctx, email, kind) {
  const e = normEmail(email);
  if (!signupKind(e)) throw new ConvexError('Email không có trong team');
  if (!mailEnabled()) throw new ConvexError('Chưa bật gửi email. Nhờ admin đặt SMTP trên Convex, hoặc dùng "Nhờ admin đặt lại"');
  return ctx.runMutation(internal.auth.reserveMail, { email: e, kind });
}
// Job nền: sinh token (chỉ có trong thư, DB lưu băm), lưu, gửi. SMTP lỗi -> bỏ token, cho xin lại ngay.
export const deliverLink = internalAction({
  args: { email: v.string(), kind: v.string() },
  handler: async (ctx, { email, kind }) => {
    const token = randomBytes(32).toString('base64url');
    const tokenHash = sha256(token);
    const r = await ctx.runMutation(internal.auth.storeMailToken, { email, kind, tokenHash });
    if (!r) return;
    try {
      await sendLinkMail(email, kind, `${appUrl()}/#${kind}=${token}`, r.name);
    } catch (err) {
      await ctx.runMutation(internal.auth.dropMailToken, { tokenHash });
      console.error(`deliverLink ${kind} ${email}:`, err?.message || err);
    }
  },
});
export const sendSignupLink = action({ args: { email: v.string() }, handler: (ctx, { email }) => sendLink(ctx, email, 'signup') });
export const sendResetLink = action({ args: { email: v.string() }, handler: (ctx, { email }) => sendLink(ctx, email, 'reset') });

// Link còn dùng được: kích hoạt -> email được vào, chưa có tài khoản; đặt lại -> tài khoản còn quyền, không chờ duyệt.
const linkOk = (st) => !!st && (st.kind === 'signup' ? st.allowed && !st.hasUser : st.hasUser && st.usable && !st.pending);
// Mở link: kiểm token còn dùng được không -> {kind, email, name, member, inviteRequired} (name: tên người trong team / tên nhân vật).
export const checkLink = action({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    if (!TOKEN_RE.test(token)) throw new ConvexError(BAD_LINK);
    const st = await ctx.runQuery(internal.auth.linkState, { tokenHash: sha256(token) });
    if (!linkOk(st)) throw new ConvexError(BAD_LINK);
    // member: người trong team (kích hoạt chỉ cần mật khẩu). inviteRequired: form kích hoạt hỏi thêm mã mời.
    return { kind: st.kind, email: st.email, name: st.name, member: st.member, inviteRequired: st.kind === 'signup' && !!process.env.INVITE_CODE };
  },
});

// Kích hoạt: tên nhân vật + bộ phận + mật khẩu. Kiểm rẻ trước khi băm. Trả {token}, hoặc {pending: true} khi bật duyệt.
// Người trong team.config.json: chỉ cần mật khẩu (name / dept bỏ qua).
export const completeSignup = action({
  args: { token: v.string(), name: v.optional(v.string()), dept: v.optional(v.string()), password: v.string(), inviteCode: v.optional(v.string()) },
  handler: async (ctx, { token, name, dept, password, inviteCode }) => {
    if (!TOKEN_RE.test(token)) throw new ConvexError(BAD_LINK);
    if (process.env.INVITE_CODE && (inviteCode || '').trim() !== process.env.INVITE_CODE) throw new ConvexError('Sai mã mời');
    if (password.length < 8) throw new ConvexError('Mật khẩu cần ít nhất 8 ký tự');
    const nm = name != null ? cleanName(name) : null;
    const tokenHash = sha256(token);
    const st = await ctx.runQuery(internal.auth.linkState, { tokenHash, ...(nm?.key ? { nameKey: nm.key } : {}) });
    if (!st || st.kind !== 'signup' || !st.allowed) throw new ConvexError(BAD_LINK);
    if (st.hasUser) throw new ConvexError('Email này đã có tài khoản, hãy đăng nhập');
    let self = {};
    if (!st.member) {
      if (!nm || nm.error) throw new ConvexError(nm?.error ?? cleanName('').error);
      if (dept && !SIGNUP_DEPTS.includes(dept)) throw new ConvexError('Bộ phận không hợp lệ');
      if (st.nameTaken) throw new ConvexError('Tên này đã có người dùng, chọn tên khác nhé');
      if (st.full) throw new ConvexError('Hôm nay đã có nhiều tài khoản mới, thử lại ngày mai hoặc nhờ admin nhé');
      self = { name: nm.name, nameKey: nm.key, ...(dept ? { dept } : {}) };
    }
    const salt = randomBytes(16).toString('hex');
    const r = await ctx.runMutation(internal.auth.consumeSignup, { tokenHash, ...self, passwordHash: hash(password, salt), salt });
    if (r.pending) return { pending: true, email: r.email };
    return { token: await newSession(ctx, r.email) };
  },
});

// Đặt lại qua link: mật khẩu mới, đăng xuất mọi phiên cũ, vào luôn.
export const completeReset = action({
  args: { token: v.string(), password: v.string() },
  handler: async (ctx, { token, password }) => {
    if (!TOKEN_RE.test(token)) throw new ConvexError(BAD_LINK);
    if (password.length < 8) throw new ConvexError('Mật khẩu cần ít nhất 8 ký tự');
    const tokenHash = sha256(token);
    const st = await ctx.runQuery(internal.auth.linkState, { tokenHash });
    if (!linkOk(st) || st.kind !== 'reset') throw new ConvexError(BAD_LINK);
    const salt = randomBytes(16).toString('hex');
    const r = await ctx.runMutation(internal.auth.consumeReset, { tokenHash, passwordHash: hash(password, salt), salt });
    return { token: await newSession(ctx, r.email) };
  },
});

