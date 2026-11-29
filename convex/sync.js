// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kéo task từ Linear và lưu vào Convex. Chạy tự động mỗi 30 phút (crons.js); sync:refresh chỉ được client gọi khi Convex chưa có dữ liệu board.
// Dùng chung code chuẩn hoá với server local (server/normalize.js, server/sources/linear.js).
import { action, internalAction } from './_generated/server';
import { internal } from './_generated/api';
import { v } from 'convex/values';
import { createRegistry, finalize } from '../server/normalize.js';
import { fetchLinear } from '../server/sources/linear.js';
import teamConfig from '../team.config.json';

const ENV_KEYS = ['LINEAR_API_KEY', 'LINEAR_TEAM_KEY', 'LINEAR_EXCLUDE_TEAMS', 'LINEAR_STATE_TYPES', 'LINEAR_DAYS'];

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function pull(ctx) {
  const env = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  try {
    const registry = createRegistry(teamConfig);
    const board = finalize('linear', await fetchLinear(env, teamConfig, registry), registry, teamConfig);
    // JSON hoá để bỏ các field undefined (Convex không lưu undefined). fetchedAt đổi theo từng lần kéo nên bỏ ra (board:get tự thêm
    // lại). Hash từng task + hash cả board để board:save chỉ ghi phần đổi (xem convex/board.js).
    const { fetchedAt, tasks, ...head } = JSON.parse(JSON.stringify(board));
    void fetchedAt;
    const items = await Promise.all(tasks.map(async (task) => ({ id: task.id, hash: (await sha256(JSON.stringify(task))).slice(0, 16), task })));
    const version = await sha256(`${JSON.stringify(head)}|${items.map((it) => `${it.id}:${it.hash}`).join(',')}`);
    await ctx.runMutation(internal.board.save, { head, items, version });
    return { ok: true, tasks: board.tasks.length };
  } catch (err) {
    await ctx.runMutation(internal.board.save, { error: String(err?.message || err) });
    return { ok: false, error: String(err?.message || err) };
  }
}

export const run = internalAction({ args: {}, handler: (ctx) => pull(ctx) });

// Đồng bộ ngay theo yêu cầu client (hiện chỉ gọi khi Convex chưa có dữ liệu board). Bỏ qua nếu vừa đồng bộ trong 20 giây gần đây.
export const refresh = action({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await ctx.runQuery(internal.auth.checkSession, { token, now: Date.now() });
    const last = await ctx.runQuery(internal.board.lastFetchedAt, {});
    if (Date.now() - last < 20_000) return { ok: true, skipped: true };
    return pull(ctx);
  },
});
