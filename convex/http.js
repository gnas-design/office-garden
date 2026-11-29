// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// HTTP action nhận "beacon" khi người dùng đóng tab: WebSocket của Convex client không kịp gửi
// mutation lúc đó, còn navigator.sendBeacon thì vẫn tới nơi -> cho nhân vật về chỗ ngay.
import { httpRouter } from 'convex/server';
import { httpAction } from './_generated/server';
import { internal } from './_generated/api';

const http = httpRouter();

http.route({
  path: '/leave',
  method: 'POST',
  handler: httpAction(async (ctx, req) => {
    let token = '';
    try {
      ({ token } = JSON.parse(await req.text()));
    } catch {
      return new Response('bad request', { status: 400 });
    }
    if (typeof token !== 'string' || !token) return new Response('bad request', { status: 400 });
    await ctx.runMutation(internal.people.sitDownByToken, { token });
    await ctx.runMutation(internal.splendor.leaveByToken, { token });
    return new Response(null, { status: 204 });
  }),
});

// Bộ chuyển tiếp realtime (Cloudflare, thư mục relay/) hỏi token phiên của người vừa nối WebSocket là ai.
// Trả {name, email} nếu phiên hợp lệ, 401 nếu không. Gọi một lần mỗi lần nối (không phải mỗi tin nhắn).
http.route({
  path: '/relay-auth',
  method: 'POST',
  handler: httpAction(async (ctx, req) => {
    let token = '';
    try {
      ({ token } = JSON.parse(await req.text()));
    } catch {
      return new Response('bad request', { status: 400 });
    }
    if (typeof token !== 'string' || !token) return new Response('bad request', { status: 400 });
    try {
      const who = await ctx.runQuery(internal.auth.whoami, { token, now: Date.now() });
      return new Response(JSON.stringify(who), { status: 200, headers: { 'Content-Type': 'application/json' } });
    } catch {
      return new Response('unauthorized', { status: 401 });
    }
  }),
});

// Worker pet chốt TOP 3 tuần (thứ Năm 21:00 giờ VN): đọc bảng kỳ [from, to của Võ đài + Splendor, CÓ email để cộng ví ở D1.
// Khoá: header `Authorization: Bearer <TOP3_SECRET>` (biến môi trường Convex TOP3_SECRET, trùng secret TOP3_SECRET của Worker), so sánh
// hằng thời gian trên băm SHA-256. Thiếu biến hoặc sai khoá → 401. Chỉ đọc, không ghi Convex.
const enc = new TextEncoder();
async function sameSecret(got, want) {
  if (!want || typeof got !== 'string' || !got) return false;
  const [a, b] = await Promise.all([got, want].map(async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))));
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
http.route({
  path: '/top3',
  method: 'POST',
  handler: httpAction(async (ctx, req) => {
    const key = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
    if (!(await sameSecret(key, process.env.TOP3_SECRET))) return new Response('unauthorized', { status: 401 });
    let from, to;
    try { ({ from, to } = JSON.parse(await req.text())); } catch { return new Response('bad request', { status: 400 }); }
    if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from || to - from > 8 * 24 * 3_600_000) return new Response('bad request', { status: 400 });
    const boards = await ctx.runQuery(internal.top3.settleBoards, { from, to });
    return new Response(JSON.stringify(boards), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }),
});

// Worker pet gọi SAU khi trả thưởng kỳ vừa chốt: kéo Elo người không chơi trong kỳ về cơ bản (top3:resetIdle tự kiểm kỳ thật + đã kết thúc).
http.route({
  path: '/top3/reset',
  method: 'POST',
  handler: httpAction(async (ctx, req) => {
    const key = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
    if (!(await sameSecret(key, process.env.TOP3_SECRET))) return new Response('unauthorized', { status: 401 });
    let from, to;
    try { ({ from, to } = JSON.parse(await req.text())); } catch { return new Response('bad request', { status: 400 }); }
    if (!Number.isFinite(from) || !Number.isFinite(to)) return new Response('bad request', { status: 400 });
    try {
      const resets = await ctx.runMutation(internal.top3.resetIdle, { from, to });
      return new Response(JSON.stringify({ resets }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    } catch (e) { return new Response(String(e?.data || 'bad request'), { status: 400 }); }
  }),
});

// 🏆 Worker pet lấy avatar người vừa đạt Chiến thần ×7 để tạc tượng (Vườn Pet). Chỉ đọc, khoá TOP3_SECRET; máy người chơi không gọi được.
http.route({
  path: '/statue/avatar',
  method: 'POST',
  handler: httpAction(async (ctx, req) => {
    const key = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
    if (!(await sameSecret(key, process.env.TOP3_SECRET))) return new Response('unauthorized', { status: 401 });
    let email;
    try { ({ email } = JSON.parse(await req.text())); } catch { return new Response('bad request', { status: 400 }); }
    if (typeof email !== 'string' || email.length > 200 || !email.includes('@')) return new Response('bad request', { status: 400 });
    const avatar = await ctx.runQuery(internal.people.statueAvatar, { email });
    return new Response(JSON.stringify({ avatar }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }),
});

// 📋 Nhiệm vụ hằng ngày: Worker pet hỏi việc C (Convex) của MỘT email trong MỘT ngày khi người chơi bấm "Nhận 200 🪷" (convex/quest.js checkFor).
// Chỉ đọc, chỉ trả { day, done: [id] } (không dữ liệu người khác). Khoá TOP3_SECRET (cùng khoá máy-với-máy của Worker), sai khoá → 401.
http.route({
  path: '/quest/check',
  method: 'POST',
  handler: httpAction(async (ctx, req) => {
    const key = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
    if (!(await sameSecret(key, process.env.TOP3_SECRET))) return new Response('unauthorized', { status: 401 });
    let email, day;
    try { ({ email, day } = JSON.parse(await req.text())); } catch { return new Response('bad request', { status: 400 }); }
    if (typeof email !== 'string' || email.length > 200 || !email.includes('@') || typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return new Response('bad request', { status: 400 });
    const r = await ctx.runQuery(internal.quest.checkFor, { email: email.toLowerCase(), day });
    if (!r) return new Response('bad request', { status: 400 });
    return new Response(JSON.stringify(r), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }),
});

export default http;
