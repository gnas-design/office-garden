// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
import { query, internalMutation, internalQuery } from './_generated/server';
import { v } from 'convex/values';
import { requireUser } from './auth.js';

// Cả board ~150 KB nên không được ghi lại nguyên khối mỗi lần cron: mỗi task một bản ghi `boardTasks`, và mỗi lần đồng bộ chỉ
// ghi những task thật sự đổi (so hash). Các bản ghi nhỏ `boardMeta`:
//   'version' = hash toàn board (client theo dõi bản ghi này qua board:version),
//   'index'   = thứ tự task + hash từng task + members/settings (`head`),
//   'status'  = checkedAt (lần đồng bộ thành công gần nhất) + error (lỗi lần gần nhất).
// Dữ liệu kiểu cũ (cả board trong một bản ghi `boards`, ver.bodyId trỏ tới đó) vẫn đọc được và được chuyển sang kiểu mới ở lần đồng bộ đầu.
const metaDoc = (ctx, key) => ctx.db.query('boardMeta').withIndex('by_key', (q) => q.eq('key', key)).unique();
const taskDoc = (ctx, tid) => ctx.db.query('boardTasks').withIndex('by_tid', (q) => q.eq('tid', tid)).unique();

// Chỉ người đã đăng nhập (17 người trong team) mới xem được dữ liệu task.
export const get = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireUser(ctx, token);
    const ver = await metaDoc(ctx, 'version');
    const idx = await metaDoc(ctx, 'index');
    let data, fetchedAt, legacyError;
    if (idx) {
      const byId = new Map((await ctx.db.query('boardTasks').collect()).map((d) => [d.tid, d.task]));
      // taskHashes: client lưu kèm để lần sau chỉ tải những task đổi (board:index + board:tasks).
      data = { ...idx.head, tasks: idx.order.map((id) => byId.get(id)).filter(Boolean), taskHashes: Object.fromEntries(idx.order.map((id, i) => [id, idx.hashes[i]])) };
    } else {
      const doc = ver?.bodyId ? await ctx.db.get(ver.bodyId) : await ctx.db.query('boards').first(); // dữ liệu kiểu cũ
      if (!doc) return null;
      data = doc.data;
      fetchedAt = doc.fetchedAt;
      legacyError = doc.error;
    }
    const status = await metaDoc(ctx, 'status');
    return {
      ...data,
      fetchedAt: new Date(status?.checkedAt ?? fetchedAt).toISOString(),
      version: ver?.version ?? String(fetchedAt),
      syncError: status ? status.error : legacyError,
    };
  },
});

// Client đăng ký cái này (rất nhẹ) thay cho board:get: version đổi mới mời người dùng tải lại.
export const version = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireUser(ctx, token);
    return (await metaDoc(ctx, 'version'))?.version ?? null;
  },
});

// Gọi một lần lúc mở app (không onUpdate): client đã lưu board của version này thì khỏi gọi board:get (~175 KB).
// Đọc 2 bản ghi nhỏ 'version' + 'status' (vài trăm byte).
export const meta = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireUser(ctx, token);
    const ver = await metaDoc(ctx, 'version');
    const status = await metaDoc(ctx, 'status');
    if (!ver?.version || ver.bodyId) return null; // chưa có board kiểu mới -> client gọi board:get như cũ
    return { version: ver.version, fetchedAt: status?.checkedAt ? new Date(status.checkedAt).toISOString() : null, syncError: status?.error };
  },
});

// Board đổi mà client còn bản lưu cũ: lấy thứ tự + hash từng task (~12 KB) để client tự biết task nào cần tải lại.
// null nếu chưa có board kiểu mới (client gọi board:get).
export const index = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireUser(ctx, token);
    const ver = await metaDoc(ctx, 'version');
    const idx = await metaDoc(ctx, 'index');
    if (!idx || !ver?.version || ver.bodyId) return null;
    const status = await metaDoc(ctx, 'status');
    return { version: ver.version, order: idx.order, hashes: idx.hashes, head: idx.head, fetchedAt: status?.checkedAt ? new Date(status.checkedAt).toISOString() : null, syncError: status?.error };
  },
});

// Nội dung một số task theo id (task mới / đổi so với bản client đã lưu). Tối đa MAX_TASKS_FETCH id mỗi lần.
// Trả kèm version lúc đọc: cron ghi chen giữa board:index và lần gọi này thì client thấy version khác và tải cả board,
// không lưu nội dung bản mới dưới hash bản cũ (task đổi rồi đổi về sẽ bị giữ sai mãi).
const MAX_TASKS_FETCH = 150;
export const tasks = query({
  args: { token: v.string(), ids: v.array(v.string()) },
  handler: async (ctx, { token, ids }) => {
    await requireUser(ctx, token);
    const tasks = [];
    for (const id of ids.slice(0, MAX_TASKS_FETCH)) {
      const d = await taskDoc(ctx, id);
      if (d) tasks.push(d.task);
    }
    return { version: (await metaDoc(ctx, 'version'))?.version ?? null, tasks };
  },
});

export const lastFetchedAt = internalQuery({
  args: {},
  handler: async (ctx) => {
    const status = await metaDoc(ctx, 'status');
    if (status?.checkedAt != null) return status.checkedAt;
    return (await ctx.db.query('boards').first())?.fetchedAt ?? 0; // dữ liệu cũ chưa có boardMeta
  },
});

// Đồng bộ thành công (head + items + version, do sync.js tính hash):
//  - version giống bản đang có -> chỉ ghi dấu "đã kiểm tra", không đụng dữ liệu;
//  - khác -> ghi những task có hash khác (hoặc mới), xoá task đã rớt, cập nhật thứ tự (`index`) rồi `version`.
// Đồng bộ lỗi (chỉ có error): giữ dữ liệu cũ, chỉ ghi lại lỗi.
export const save = internalMutation({
  args: {
    head: v.optional(v.any()),
    items: v.optional(v.array(v.object({ id: v.string(), hash: v.string(), task: v.any() }))),
    version: v.optional(v.string()),
    error: v.optional(v.string()),
  },
  handler: async (ctx, { head, items, version, error }) => {
    const now = Date.now();
    const status = await metaDoc(ctx, 'status');
    const setStatus = async (fields) => {
      if (status) await ctx.db.patch(status._id, fields);
      else await ctx.db.insert('boardMeta', { key: 'status', ...Object.fromEntries(Object.entries(fields).filter(([, val]) => val !== undefined)) });
    };
    if (!items) {
      if (status?.error !== error) await setStatus({ error });
      return { changed: false };
    }
    const ver = await metaDoc(ctx, 'version');
    if (ver && !ver.bodyId && ver.version === version) {
      await setStatus({ checkedAt: now, error: undefined });
      return { changed: false };
    }

    const idx = await metaDoc(ctx, 'index');
    const oldHash = new Map((idx?.order ?? []).map((id, i) => [id, idx.hashes[i]]));
    const order = items.map((it) => it.id);
    const keep = new Set(order);
    let written = 0;
    for (const it of items) {
      if (oldHash.get(it.id) === it.hash) continue;
      const d = await taskDoc(ctx, it.id);
      if (d) await ctx.db.replace(d._id, { tid: it.id, task: it.task });
      else await ctx.db.insert('boardTasks', { tid: it.id, task: it.task });
      written++;
    }
    for (const id of oldHash.keys()) {
      if (keep.has(id)) continue;
      const d = await taskDoc(ctx, id);
      if (d) await ctx.db.delete(d._id);
    }
    const index = { order, hashes: items.map((it) => it.hash), head };
    if (idx) await ctx.db.replace(idx._id, { key: 'index', ...index });
    else await ctx.db.insert('boardMeta', { key: 'index', ...index });
    if (ver) await ctx.db.replace(ver._id, { key: 'version', version });
    else await ctx.db.insert('boardMeta', { key: 'version', version });
    if (!idx) for (const old of await ctx.db.query('boards').collect()) await ctx.db.delete(old._id); // bỏ bản ghi cả board kiểu cũ
    await setStatus({ checkedAt: now, error: undefined });
    return { changed: true, written };
  },
});
