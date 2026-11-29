// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Cấp token cho Worker Vườn Pet (pet-worker/).
// Convex chỉ ký: không lưu dữ liệu pet, không ghi DB. Worker tự kiểm chữ ký bằng cùng secret PET_HMAC (env Convex = secret Worker).
// Chuỗi ký: '<tiền tố><base64url(JSON)>.<base64url(HMAC-SHA256)>', chữ ký phủ cả tiền tố (giống pet-worker/src/token.js).
import { v, ConvexError } from 'convex/values';
import { action } from './_generated/server';
import { internal } from './_generated/api';
import teamConfig from '../team.config.json';
import { teamMember, isAdmin, normEmail, ticketExp } from './lib/team.js';

const TTL_SEC = 12 * 3600, ROSTER_TTL_SEC = 30 * 86400;
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function sign(prefix, obj, secret) {
  const body = prefix + b64u(enc.encode(JSON.stringify(obj)));
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return `${body}.${b64u(await crypto.subtle.sign('HMAC', key, enc.encode(body)))}`;
}
// Danh sách team cho: đúng cách teamMember hiểu "thành viên" (match là email, có name, role khác 'ignore').
const rosterEmails = () => [...new Set((teamConfig.members || []).filter((r) => r.role !== 'ignore' && r.name && String(r.match).includes('@')).map((r) => normEmail(r.match)))].sort();

// { token } phiên Convex -> { petToken, roster, exp }. Máy khách giữ trong bộ nhớ, xin lại khi còn < 10 phút.
export const token = action({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const secret = process.env.PET_HMAC, aud = process.env.PET_AUD;
    if (!secret || !aud) throw new ConvexError('Vườn Pet chưa bật');
    const now = Date.now(), { email, name, cut } = await ctx.runQuery(internal.auth.whoami, { token, now });
    const e = normEmail(email), iat = Math.floor(now / 1000), exp = ticketExp(now, TTL_SEC, cut); // nhóm khoá theo giờ: hết hạn đúng lúc khung khoá kế bắt đầu
    const petToken = await sign('v1.', { e, n: name, m: teamMember(e) ? 1 : 0, a: isAdmin(e) ? 1 : 0, aud, iat, exp }, secret);
    const roster = await sign('r1.', { emails: rosterEmails(), aud, iat, exp: iat + ROSTER_TTL_SEC }, secret);
    return { petToken, roster, exp };
  },
});
