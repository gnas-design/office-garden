// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Vé relay (Convex ký vé HMAC ngắn hạn cho phiên đăng nhập, Worker relay tự kiểm chữ ký
// + hạn trước khi cho vào Durable Object (không gọi Convex mỗi lần nối, kết nối không có vé không tốn request DO).
// Chuỗi vé: 'w1.<base64url(JSON {n, aud, iat, exp})>.<base64url(HMAC-SHA256)>', chữ ký phủ cả tiền tố (cùng cách với petAuth.js,
// relay/src/ticket.js kiểm). Secret RELAY_HMAC: env Convex = secret Worker relay. Không ghi DB; client cache vé (localStorage) tới lúc còn < 10 phút.
import { v, ConvexError } from 'convex/values';
import { action } from './_generated/server';
import { internal } from './_generated/api';
import { ticketExp } from './lib/team.js';

const TTL_SEC = 12 * 3600;
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// { token } phiên Convex -> { ticket, exp } (exp: giây unix).
export const ticket = action({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const secret = process.env.RELAY_HMAC, aud = process.env.RELAY_AUD || 'relay';
    if (!secret) throw new ConvexError('Relay chưa bật vé');
    const now = Date.now(), { name, cut } = await ctx.runQuery(internal.auth.whoami, { token, now });
    const iat = Math.floor(now / 1000), exp = ticketExp(now, TTL_SEC, cut); // nhóm khoá theo giờ: hết hạn đúng lúc khung khoá kế bắt đầu
    const body = 'w1.' + b64u(enc.encode(JSON.stringify({ n: name, aud, iat, exp })));
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return { ticket: `${body}.${b64u(await crypto.subtle.sign('HMAC', key, enc.encode(body)))}`, exp };
  },
});
