// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Trang cài đặt admin (đợt 1): chủ sản phẩm tự đổi giờ khoá, nhóm bị khoá
// người được miễn, chữ màn khoá — có hiệu lực ngay, không deploy. Chỉ hàm ở file này GHI settings / settingsText / settingsLog
// (bảo mật điểm 3: không đặt bộ đếm hay dấu thời gian chạy vào settings, vì mỗi lần ghi làm mọi hàm đã đọc chạy lại).
import { query, mutation, internalMutation } from './_generated/server';
import { v, ConvexError } from 'convex/values';
import { requireUser } from './auth.js';
import { isAdmin, normEmail } from './lib/team.js';
import teamConfig from '../team.config.json';
import { OPS_KEY, cfgV, cleanCfg, cfgFromConfig, cfgOf, impactOf, fixedBlocked, memberOffices, memberRoles, MAX_WINDOWS, MAX_EXEMPT, MAX_TEXT, MAX_AHEAD_DAYS, CONFIRM_PEOPLE, CONFIRM_HOURS } from './lib/ops.js';

const LOG_ROWS = 20;
const rulesDoc = (ctx) => ctx.db.query('settings').withIndex('by_key', (q) => q.eq('key', OPS_KEY)).unique();
const textDoc = (ctx) => ctx.db.query('settingsText').withIndex('by_key', (q) => q.eq('key', OPS_KEY)).unique();
// requireUser rồi isAdmin ở máy chủ (bảo mật điểm 4). Query: requireUser không đọc settings (t = null); mutation: admin không đọc settings.
async function requireAdmin(ctx, token) {
  const user = await requireUser(ctx, token);
  if (!isAdmin(user.email)) throw new ConvexError('Chỉ admin mới dùng được trang cài đặt');
  return user;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Giá trị đang chạy cho form (lần đầu: điền sẵn theo config, gồm cả người được miễn hiện có) + lựa chọn + ảnh hưởng hiện tại.
export const get = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireAdmin(ctx, token);
    const doc = await rulesDoc(ctx), tx = doc ? await textDoc(ctx) : null;
    const cfg = doc ? cfgOf(doc, tx) : cfgFromConfig();
    const people = (teamConfig.members || []).filter((r) => r.role !== 'ignore' && r.name && String(r.match).includes('@'))
      .map((r) => ({ email: normEmail(r.match), name: r.name, office: r.office ?? '', role: r.role ?? '', admin: isAdmin(r.match) }));
    return {
      source: doc ? 'settings' : 'config', cfg, updatedAt: doc?.updatedAt ?? null, updatedBy: doc?.updatedBy ?? null,
      offices: memberOffices(), roles: memberRoles(), people, fixedBlocked: fixedBlocked(), impact: impactOf(cfg),
      limits: { windows: MAX_WINDOWS, exempt: MAX_EXEMPT, text: MAX_TEXT, aheadDays: MAX_AHEAD_DAYS, confirmPeople: CONFIRM_PEOPLE, confirmHours: CONFIRM_HOURS },
    };
  },
});

// Nhật ký 20 lần lưu gần nhất (chỉ trang admin đọc; validSession không bao giờ đọc bảng này).
export const log = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireAdmin(ctx, token);
    const rows = await ctx.db.query('settingsLog').order('desc').take(LOG_ROWS);
    return rows.map((r) => ({ id: r._id, at: r.at, by: r.by, prev: r.prev, next: r.next }));
  },
});

// Lưu (cũng là đường "quay về bản trước": client nạp bản cũ vào form rồi gọi lại hàm này, cùng kiểm hợp lệ, cùng ghi nhật ký).
// Quá ngưỡng ảnh hưởng (> 20 người hoặc > 12 giờ / ngày) mà chưa `confirm` → trả { needConfirm, impact }, không ghi gì.
export const save = mutation({
  args: { token: v.string(), cfg: cfgV, confirm: v.optional(v.boolean()) },
  handler: async (ctx, { token, cfg, confirm }) => {
    const admin = await requireAdmin(ctx, token);
    const now = Date.now(), { rules, text } = cleanCfg(cfg, now);
    const impact = impactOf(rules);
    if (impact.needConfirm && confirm !== true) return { saved: false, needConfirm: true, impact };
    const doc = await rulesDoc(ctx), tx = await textDoc(ctx);
    const prev = cfgOf(doc, tx), next = { ...rules, ...text };
    if (prev && same(prev, next)) return { saved: false, unchanged: true, impact };
    const meta = { updatedAt: now, updatedBy: normEmail(admin.email) }; // updatedBy lấy từ phiên, không từ client
    if (doc) await ctx.db.patch(doc._id, { ...rules, ...meta }); else await ctx.db.insert('settings', { key: OPS_KEY, ...rules, ...meta });
    if (tx) await ctx.db.patch(tx._id, text); else await ctx.db.insert('settingsText', { key: OPS_KEY, ...text });
    await ctx.db.insert('settingsLog', { at: now, by: meta.updatedBy, prev: prev ?? null, next });
    return { saved: true, impact, updatedAt: now };
  },
});

// Về lại team.config.json (xoá bản ghi): việc của vận hành bằng CLI, không có nút trong app.
// npx convex run --prod settings:resetToConfig '{"by":"rock"}'
export const resetToConfig = internalMutation({
  args: { by: v.string() },
  handler: async (ctx, { by }) => {
    const doc = await rulesDoc(ctx), tx = await textDoc(ctx);
    if (!doc && !tx) return { removed: false };
    const prev = cfgOf(doc, tx);
    if (doc) await ctx.db.delete(doc._id);
    if (tx) await ctx.db.delete(tx._id);
    await ctx.db.insert('settingsLog', { at: Date.now(), by: `cli:${String(by).slice(0, 40)}`, prev: prev ?? null, next: null });
    return { removed: true };
  },
});
