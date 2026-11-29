// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Voice chat trong phòng họp: Convex chỉ làm "tổng đài" báo hiệu (ai đang mở mic, trao đổi offer/answer/ICE của WebRTC).
// Âm thanh đi thẳng giữa các trình duyệt (peer-to-peer), không qua server.
import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireUser } from './auth.js';

const STALE_MS = 70_000; // heartbeat 20 s; mỗi nhịp tim làm mọi tab đang mở đọc lại danh sách nên để thưa

// Ai đang mở mic trong phòng (lọc người im lặng quá STALE_MS).
export const peers = query({
  args: { token: v.string(), room: v.string() },
  handler: async (ctx, { token, room }) => {
    await requireUser(ctx, token);
    const rows = await ctx.db.query('voicePeers').withIndex('by_room', (q) => q.eq('room', room)).collect();
    return rows.filter((r) => Date.now() - r.lastSeen < STALE_MS).map((r) => ({ email: r.email, name: r.name, muted: r.muted }));
  },
});

export const join = mutation({
  args: { token: v.string(), room: v.string() },
  handler: async (ctx, { token, room }) => {
    const user = await requireUser(ctx, token);
    const existing = await ctx.db.query('voicePeers').withIndex('by_email', (q) => q.eq('email', user.email)).unique();
    const doc = { room, email: user.email, name: user.name, muted: false, lastSeen: Date.now() };
    if (existing) await ctx.db.patch(existing._id, doc); else await ctx.db.insert('voicePeers', doc);
  },
});

export const heartbeat = mutation({
  args: { token: v.string(), muted: v.boolean() },
  handler: async (ctx, { token, muted }) => {
    const user = await requireUser(ctx, token);
    const existing = await ctx.db.query('voicePeers').withIndex('by_email', (q) => q.eq('email', user.email)).unique();
    if (existing) await ctx.db.patch(existing._id, { muted, lastSeen: Date.now() });
  },
});

export const leave = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await requireUser(ctx, token);
    const existing = await ctx.db.query('voicePeers').withIndex('by_email', (q) => q.eq('email', user.email)).unique();
    if (existing) await ctx.db.delete(existing._id);
    for (const s of await ctx.db.query('voiceSignals').withIndex('by_to', (q) => q.eq('to', user.email)).collect()) await ctx.db.delete(s._id);
  },
});

// Gửi tín hiệu WebRTC (offer / answer / ice) tới một người.
export const signal = mutation({
  args: { token: v.string(), to: v.string(), type: v.string(), data: v.string() },
  handler: async (ctx, { token, to, type, data }) => {
    const user = await requireUser(ctx, token);
    if (data.length > 20_000) return;
    await ctx.db.insert('voiceSignals', { from: user.email, fromName: user.name, to, type, data, at: Date.now() });
  },
});

export const inbox = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await requireUser(ctx, token);
    const rows = await ctx.db.query('voiceSignals').withIndex('by_to', (q) => q.eq('to', user.email)).collect();
    return rows.map((r) => ({ id: r._id, from: r.from, fromName: r.fromName, type: r.type, data: r.data }));
  },
});

// Đã xử lý xong tín hiệu -> xoá.
export const ack = mutation({
  args: { token: v.string(), ids: v.array(v.id('voiceSignals')) },
  handler: async (ctx, { token, ids }) => {
    const user = await requireUser(ctx, token);
    for (const id of ids) {
      const s = await ctx.db.get(id);
      if (s && s.to === user.email) await ctx.db.delete(id);
    }
  },
});
