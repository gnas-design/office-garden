// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Chat trong văn phòng: tin nhắn ngắn hiện thành bong bóng trên đầu nhân vật, lưu lại 200 tin gần nhất.
import { query, mutation } from './_generated/server';
import { v, ConvexError } from 'convex/values';
import { requireUser } from './auth.js';
import { canPat, PAT_COOLDOWN_MS, KISS_COOLDOWN_MS, HUG_WAIT_MS } from '../src/data.js';
import teamConfig from '../team.config.json';
import { foldName } from './lib/team.js';

const MAX_LEN = 200, KEEP = 200, PRUNE_EVERY = 50, PRUNE_SCAN = 100, RECENT = 40;
// Tương tác giữa hai người (text = tên người kia): vuốt má, hôn lén, mời ôm / đồng ý ôm / chê.
const ACTIONS = ['gesture', 'kiss', 'hug_ask', 'hug', 'hug_no'];
// chat:send chỉ cần tin trong khoảng này: chống spam 0,7 s, cooldown vuốt má / hôn lén 20 s, lời mời ôm 15 s + 5 s trễ mạng.
const CHECK_WINDOW_MS = Math.max(PAT_COOLDOWN_MS, KISS_COOLDOWN_MS, HUG_WAIT_MS + 5000) + 5000;

// after (tuỳ chọn) = `t` của tin mới nhất client đã có: chỉ trả tin sau mốc đó. Client theo dõi với after = tin mới nhất nên
// mỗi tin mới chỉ đọc lại 1 tin thay vì cả RECENT tin (~6,6 KB mỗi tab mỗi tin, đo 23/10/2026). Không có after: RECENT tin cuối.
export const recent = query({
  args: { token: v.string(), after: v.optional(v.number()) },
  handler: async (ctx, { token, after }) => {
    await requireUser(ctx, token);
    const q = after ? ctx.db.query('chat').withIndex('by_creation_time', (q) => q.gt('_creationTime', after)) : ctx.db.query('chat');
    const rows = await q.order('desc').take(RECENT);
    return rows.reverse().map((r) => ({ id: r._id, name: r.name, text: r.text, kind: r.kind || 'text', at: r.at, t: r._creationTime }));
  },
});

export const send = mutation({
  args: { token: v.string(), text: v.string(), kind: v.optional(v.string()) },
  handler: async (ctx, { token, text, kind }) => {
    const user = await requireUser(ctx, token);
    const t = text.trim().slice(0, MAX_LEN);
    if (!t) throw new ConvexError('Tin nhắn trống');
    // Chỉ đọc tin trong CHECK_WINDOW_MS gần nhất (thường vài tin) thay vì 40 / 200 tin cuối: mọi luật bên dưới chỉ nhìn tin mới hơn thế.
    // Dải đọc này mở tới hiện tại nên hai lần gửi đồng thời xung đột OCC và chạy lại: tin chèn vào luôn theo đúng thứ tự
    // _creationTime, client theo dõi chat:recent với `after` không sót tin. Chỗ nào khác chèn vào bảng chat cũng phải đọc dải này trước.
    const now = Date.now();
    const recentRows = await ctx.db.query('chat').withIndex('by_creation_time', (q) => q.gt('_creationTime', now - CHECK_WINDOW_MS)).order('desc').take(200);
    // Chống spam: mỗi người tối đa 1 tin / 0.7 giây (cũng chặn mẹo đẩy tin để né cooldown vuốt má).
    const mineLast = recentRows.find((r) => r.email === user.email);
    if (mineLast && now - mineLast.at < 700) throw new ConvexError('Gửi chậm lại chút nhé');
    if (ACTIONS.includes(kind)) {
      // Tương tác với người khác: text = tên người kia. Vuốt má: chỉ cùng cấp hoặc cấp trên. Hôn lén: cooldown riêng.
      // Ôm: hug_ask = mời (text = người được mời); hug / hug_no = người được mời đồng ý / chê (text = người đã mời).
      const members = (teamConfig.members || []).filter((m) => m.role !== 'ignore' && m.name);
      // Người tự đăng ký (không có trong config): role = users.dept (trống = "Khác", cấp 0). Chỉ đọc users khi cần (theo index).
      const selfByEmail = async (email) => {
        const u = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', email)).unique();
        return u?.selfAt ? { name: u.name, role: u.dept ?? null } : null;
      };
      const selfByName = async (name) => {
        const u = await ctx.db.query('users').withIndex('by_nameKey', (q) => q.eq('nameKey', foldName(name))).first();
        return u?.selfAt && !u.pendingAt && u.name === name ? { name: u.name, role: u.dept ?? null } : null;
      };
      const actor = members.find((m) => String(m.match).toLowerCase() === user.email) ?? (await selfByEmail(user.email));
      const target = members.find((m) => m.name === t) ?? (await selfByName(t));
      if (!actor || !target) throw new ConvexError('Không tìm thấy người này');
      if (target.name === actor.name) throw new ConvexError('Tự mình với mình thì… thôi 😅');
      const lastOf = (k) => recentRows.find((r) => r.email === user.email && r.kind === k);
      const left = (row, ms) => Math.ceil((ms - (now - row.at)) / 1000);
      if (kind === 'gesture') {
        if (!canPat(actor.role, target.role)) throw new ConvexError('Cấp dưới không được vuốt má cấp trên 😅');
        // Cooldown: lần vuốt má gần nhất của người này phải cách đây ≥ 20 giây.
        const last = lastOf('gesture');
        if (last && now - last.at < PAT_COOLDOWN_MS) throw new ConvexError(`Vừa vuốt má rồi, nghỉ ${left(last, PAT_COOLDOWN_MS)} giây nữa nhé`);
      } else if (kind === 'kiss') {
        const last = lastOf('kiss');
        if (last && now - last.at < KISS_COOLDOWN_MS) throw new ConvexError(`Vừa hôn lén rồi, nghỉ ${left(last, KISS_COOLDOWN_MS)} giây nữa nhé`);
      } else {
        // Lời mời đã có câu trả lời (ôm / chê) từ người được mời thì coi như xong.
        const answered = (ask) => recentRows.some((r) => (r.kind === 'hug' || r.kind === 'hug_no') && r.name === ask.text && r.text === ask.name && r.at >= ask.at);
        if (kind === 'hug_ask') {
          const last = lastOf('hug_ask');
          if (last && now - last.at < HUG_WAIT_MS && !answered(last)) throw new ConvexError(`Đang chờ ${last.text} trả lời (${left(last, HUG_WAIT_MS)} giây)`);
        } else {
          // Trả lời: phải có lời mời còn hạn (cộng 5 giây trễ mạng) từ người kia tới mình, chưa ai trả lời.
          const ask = recentRows.find((r) => r.kind === 'hug_ask' && r.name === target.name && r.text === user.name);
          if (!ask || now - ask.at > HUG_WAIT_MS + 5000 || answered(ask)) throw new ConvexError('Lời mời ôm đã hết hạn');
        }
      }
    }
    await ctx.db.insert('chat', { email: user.email, name: user.name, text: t, kind: kind === 'emoji' || ACTIONS.includes(kind) ? kind : 'text', at: now });
    // Dọn tin cũ để bảng không phình: chỉ dọn khoảng 1/PRUNE_EVERY lần gửi (đọc tới KEEP + PRUNE_SCAN tin, ~50 KB Database I/O).
    // Giữa hai lần dọn bảng có thể nhiều hơn KEEP một chút (tối đa ~KEEP + PRUNE_EVERY), không sao: chat:recent chỉ đọc tin cuối.
    if (Math.random() < 1 / PRUNE_EVERY) {
      const rows = await ctx.db.query('chat').order('desc').take(KEEP + PRUNE_SCAN);
      for (const old of rows.slice(KEEP)) await ctx.db.delete(old._id);
    }
  },
});
