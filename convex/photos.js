// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Photobooth: ảnh tự sướng chụp trong Café, treo lên tường ảnh cho cả văn phòng xem.
// Ảnh JPEG nằm trong Convex File Storage; bảng photos chỉ giữ metadata + storageId. Từ 27/10/2026 mỗi ảnh 2 file: ảnh to
// (storageId, ≈ 100–250 KB, chỉ tải khi mở xem / tải về) + thumbnail (thumbId, ≈ 20–60 KB, cho tường ảnh và lưới album).
// Ảnh cũ chỉ có một file nhỏ: thumb = url. GIỮ TẤT CẢ ảnh (không tự xoá):
// tường hiện SHOW tấm mới nhất, album (photos:page) phân trang để xem ảnh cũ; ai gỡ (chủ ảnh hoặc admin) thì mới xoá.
// Độ đầy kho đo bằng bộ đếm photoStats (một bản ghi) chứ không đọc cả bảng. Chỉ cảnh báo, không chặn chụp.
// Không nhét ảnh vào document: mỗi lần query đọc lại cả ảnh sẽ tốn Database I/O (và đẩy lại ảnh cho mọi tab khi có ảnh mới),
// còn URL của storage thì trình duyệt tự cache.
import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireUser } from './auth.js';
import { isAdmin } from './lib/team.js';

const SHOW = 12, PAGE = 12, MAX_BYTES = 320_000, MAX_THUMB = 100_000;
// Gói Convex Free/Starter: 1 GB file storage (đã gồm bản sao lưu) + 1 GB/tháng băng thông. Chỉ dành cho ảnh một nửa (500 MB ≈ 2 500–4 000 ảnh
// 2 file mới, mỗi ảnh ≈ 120–200 KB; ảnh cũ ≈ 20–60 KB)
// để chừa chỗ cho sao lưu và file khác. Ngưỡng: ≥70% nhắc admin, ≥90% báo mọi người.
const BUDGET = 500_000_000, WARN = 0.7, FULL = 0.9;

const urlOf = async (ctx, r) => (r.storageId ? await ctx.storage.getUrl(r.storageId) : (r.data ?? null));
const view = async (ctx, r) => {
  const url = await urlOf(ctx, r);
  return { id: r._id, name: r.name, email: r.email, url, thumb: r.thumbId ? (await ctx.storage.getUrl(r.thumbId)) ?? url : url, at: r.at };
};

// Bộ đếm. Chưa có bản ghi (lần đầu sau khi triển khai) thì đếm một lần từ bảng photos (lúc đó ≤ 24 ảnh do cơ chế cũ).
async function stats(ctx) {
  const row = await ctx.db.query('photoStats').first();
  if (row) return row;
  let count = 0, bytes = 0;
  for (const r of await ctx.db.query('photos').collect()) { count++; bytes += await sizeOf(ctx, r); }
  const id = await ctx.db.insert('photoStats', { count, bytes });
  return { _id: id, count, bytes };
}
const sizeOf = async (ctx, r) => (r.size ?? (r.storageId ? ((await ctx.db.system.get('_storage', r.storageId))?.size ?? 40_000) : (r.data?.length ?? 0))) + (r.thumbSize ?? 0);

// Bước 1 treo ảnh: xin URL để client POST file JPEG lên, nhận storageId rồi gọi photos:add.
export const generateUploadUrl = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireUser(ctx, token);
    return ctx.storage.generateUploadUrl();
  },
});

// Tường ảnh: SHOW ảnh mới nhất. `url` là địa chỉ ảnh (URL của storage; ảnh cũ lưu dạng data URL thì trả luôn data URL đó).
export const list = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireUser(ctx, token);
    const rows = await ctx.db.query('photos').withIndex('by_at').order('desc').take(SHOW);
    return Promise.all(rows.map((r) => view(ctx, r)));
  },
});

// Album: toàn bộ ảnh, mới nhất trước, phân trang (PAGE ảnh/trang) — không tải hết một lần.
export const page = query({
  args: { token: v.string(), cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { token, cursor }) => {
    await requireUser(ctx, token);
    const res = await ctx.db.query('photos').withIndex('by_at').order('desc').paginate({ numItems: PAGE, cursor });
    return { items: await Promise.all(res.page.map((r) => view(ctx, r))), cursor: res.continueCursor, done: res.isDone };
  },
});

// Độ đầy kho ảnh: level 'ok' | 'warn' (≥70%, chỉ admin được nhắc) | 'full' (≥90%, báo mọi người). Số byte chỉ trả cho admin.
export const usage = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await requireUser(ctx, token);
    const s = (await ctx.db.query('photoStats').first()) ?? { count: 0, bytes: 0 };
    const pct = s.bytes / BUDGET;
    const level = pct >= FULL ? 'full' : pct >= WARN ? 'warn' : 'ok';
    const admin = isAdmin(user.email);
    return { level, pct: Math.round(pct * 100), ...(admin ? { count: s.count, bytes: s.bytes, budget: BUDGET } : {}) };
  },
});

// thumbId tuỳ chọn: client cũ (trước 27/10) chỉ gửi một file.
export const add = mutation({
  args: { token: v.string(), storageId: v.id('_storage'), thumbId: v.optional(v.id('_storage')) },
  handler: async (ctx, { token, storageId, thumbId }) => {
    const user = await requireUser(ctx, token);
    const file = await ctx.db.system.get('_storage', storageId), thumb = thumbId ? await ctx.db.system.get('_storage', thumbId) : null;
    // File đã thuộc một ảnh khác (gửi id của người khác) thì từ chối, không xoá gì (2 lần đọc index, mỗi lần ≤ 1 hàng).
    const used = async (id) => !!id && !!((await ctx.db.query('photos').withIndex('by_storage', (q) => q.eq('storageId', id)).first()) || (await ctx.db.query('photos').withIndex('by_thumb', (q) => q.eq('thumbId', id)).first()));
    if ((await used(storageId)) || (await used(thumbId))) return { error: 'Ảnh không hợp lệ' };
    // File không đạt thì xoá và trả lỗi (không ném: ném lỗi sẽ huỷ cả lệnh xoá, file mồ côi nằm lại trong storage).
    // Chỉ xoá file vừa tải lên (≤ 10 phút) và chưa thuộc ảnh nào: không ai mượn nhánh lỗi để xoá file của người khác.
    const bad = (f, max) => !f || f.contentType !== 'image/jpeg' || f.size > max;
    if (bad(file, MAX_BYTES) || (thumbId && bad(thumb, MAX_THUMB)) || thumbId === storageId) {
      const fresh = (f) => f && Date.now() - f._creationTime < 10 * 60_000;
      if (fresh(file)) await ctx.storage.delete(storageId);
      if (fresh(thumb) && thumbId !== storageId) await ctx.storage.delete(thumbId);
      return { error: file && (file.size > MAX_BYTES || thumb?.size > MAX_THUMB) ? 'Ảnh quá lớn' : 'Ảnh không hợp lệ' };
    }
    const s = await stats(ctx), extra = thumb ? { thumbId, thumbSize: thumb.size } : {};
    await ctx.db.insert('photos', { email: user.email, name: user.name, storageId, size: file.size, ...extra, at: Date.now() });
    await ctx.db.patch(s._id, { count: s.count + 1, bytes: s.bytes + file.size + (thumb?.size ?? 0) });
    return { ok: true };
  },
});

// Gỡ ảnh: chủ ảnh hoặc admin (gỡ được ảnh của bất kỳ ai).
export const remove = mutation({
  args: { token: v.string(), id: v.id('photos') },
  handler: async (ctx, { token, id }) => {
    const user = await requireUser(ctx, token);
    const row = await ctx.db.get(id);
    if (!row || (row.email !== user.email && !isAdmin(user.email))) return;
    const s = await stats(ctx); // đếm trước khi xoá để lần đầu (chưa có bộ đếm) vẫn tính cả ảnh này rồi trừ ra
    const size = await sizeOf(ctx, row);
    if (row.storageId) await ctx.storage.delete(row.storageId);
    if (row.thumbId) await ctx.storage.delete(row.thumbId);
    await ctx.db.delete(id);
    await ctx.db.patch(s._id, { count: Math.max(0, s.count - 1), bytes: Math.max(0, s.bytes - size) });
  },
});
