// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Avatar tuỳ chỉnh + vị trí nhân vật của từng người, đẩy realtime tới mọi người đang mở app.
import { query, mutation, internalMutation, internalQuery } from './_generated/server';
import { v, ConvexError } from 'convex/values';
import { requireUser, requireFullUser } from './auth.js';
import { HW_AVATAR, HW_PET, OUTFIT_IDS } from '../pet-worker/src/shop.js';
import { GYM_RE } from './lib/gymcore.js';

// Chỉ nhận các khoá avatar đã biết, giá trị là chuỗi ngắn (id kiểu tóc, mã màu...).
const AVATAR_KEYS = ['gender', 'skin', 'hairStyle', 'hairColor', 'eyes', 'mouth', 'glasses', 'beard', 'hat', 'build', 'height', 'top', 'topColor', 'pants', 'shoes', 'pet', 'outfit', 'petHat'];
// Mũ chỉ nhận id cố định: mũ thường của src/avatar.js + món người cửa hàng Halloween (danh mục ở pet-worker/src/shop.js, mua ở Worker, client tự kiểm kho).
const HATS = ['none', 'headphones', 'cap', 'beanie', 'beret', ...Object.keys(HW_AVATAR)];
// Pet bay theo chủ ngoài vườn (🦇 Bíp mùa Halloween, pet-worker/src/egg.js): client ghi avatar.pet = 'bip' một lần khi Bíp nở, gỡ khi mất Bíp. Giá trị lạ thì bỏ khoá.
const PETS = ['bip'];
// Trang phục mùa cả người (Noel 'xm-<id>', brief): 'none' hoặc id trong OUTFIT_IDS (pet-worker/src/shop.js gộp mọi bảng mùa). Mua ở Worker, client tự kiểm kho như mũ.
const OUTFITS = ['none', ...OUTFIT_IDS];
// Nón đang đội trên 🦇 Píp (brief): 'none' hoặc id món pet đội đầu 'hw:<id>' trong HW_PET (bỏ kẹo, món ăn).
// Chỉ để máy khác vẽ nón khi Píp bay theo chủ ngoài vườn; đội thật vẫn ở Worker (pets.look.wear.head). Ghi trong cùng saveAvatar khi rời Phòng thay đồ, không hàm / bảng mới.
export const PET_HATS = ['none', ...Object.keys(HW_PET).filter((k) => !HW_PET[k].food)];
// avatar.gym (hướng tập + nấc thân hình + danh hiệu gym, convex/gym.js) KHÔNG nhận từ máy khách: chỉ gym:checkin / gym:setTrack ghi.
// Phòng thay đồ lưu thì giữ nguyên gym đang có (cur); chuỗi cũ hỏng định dạng thì bỏ.
export function cleanAvatar(avatar, cur) {
  const out = {};
  for (const k of AVATAR_KEYS) {
    const val = avatar?.[k];
    if (typeof val === 'string' && val.length <= 32 && (k !== 'hat' || HATS.includes(val)) && (k !== 'pet' || PETS.includes(val)) && (k !== 'outfit' || OUTFITS.includes(val)) && (k !== 'petHat' || PET_HATS.includes(val))) out[k] = val;
  }
  if (typeof cur?.gym === 'string' && GYM_RE.test(cur.gym)) out.gym = cur.gym;
  return out;
}

// Tách làm hai query để vị trí (đổi liên tục) không kéo theo việc đọc lại cả bảng users mỗi lần ai đó bước đi:
// profiles chỉ đổi khi có người tạo tài khoản / đổi avatar, positions đổi mỗi khi ai đó đi lại.
export const profiles = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireUser(ctx, token);
    const users = await ctx.db.query('users').collect();
    // Tài khoản tự đăng ký còn chờ admin duyệt (selfSignupApproval) chưa xuất hiện trong văn phòng.
    return users.filter((u) => !u.pendingAt).map((u) => ({ name: u.name, avatar: u.avatar ?? null }));
  },
});

// Ghép với profiles theo name (positions.name là tên lúc người đó gửi vị trí gần nhất).
export const positions = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireUser(ctx, token);
    const rows = await ctx.db.query('positions').collect();
    return rows.map((p) => ({ name: p.name, x: p.x, z: p.z, rot: p.rot, atSeat: p.atSeat, sit: !!p.sit, sitH: p.sitH, updatedAt: p.updatedAt }));
  },
});

export const saveAvatar = mutation({
  args: { token: v.string(), avatar: v.any() },
  handler: async (ctx, { token, avatar }) => {
    const user = await requireFullUser(ctx, token);
    const cur = user.avatar ?? {}, next = cleanAvatar(avatar, cur);
    // Avatar giống hệt thì không ghi (đội / tháo đồ cửa hàng bấm lặp không đốt hạn mức).
    if (Object.keys(next).length === Object.keys(cur).length && Object.keys(next).every((k) => cur[k] === next[k])) return;
    await ctx.db.patch(user._id, { avatar: next });
  },
});

export const move = mutation({
  args: { token: v.string(), x: v.number(), z: v.number(), rot: v.number(), atSeat: v.boolean(), sit: v.optional(v.boolean()), sitH: v.optional(v.number()) },
  handler: async (ctx, { token, x, z, rot, atSeat, sit, sitH }) => {
    const user = await requireUser(ctx, token);
    if (![x, z, rot].every(Number.isFinite) || Math.abs(x) > 500 || Math.abs(z) > 500) throw new ConvexError('Vị trí không hợp lệ');
    const existing = await ctx.db.query('positions').withIndex('by_email', (q) => q.eq('email', user.email)).unique();
    const doc = { email: user.email, name: user.name, x, z, rot, atSeat, sit: !!sit, ...(sit && sitH != null ? { sitH } : {}), updatedAt: Date.now() };
    if (existing) await ctx.db.patch(existing._id, doc);
    else await ctx.db.insert('positions', doc);
  },
});

// Gọi từ HTTP action /leave (convex/http.js) khi người dùng đóng tab: cho nhân vật về chỗ.
export const sitDownByToken = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    let user;
    try { user = await requireUser(ctx, token); } catch { return; }
    const existing = await ctx.db.query('positions').withIndex('by_email', (q) => q.eq('email', user.email)).unique();
    if (existing && !existing.atSeat) await ctx.db.patch(existing._id, { atSeat: true, updatedAt: Date.now() });
  },
});

// 🏆 Tượng vàng ×7 (Vườn Pet; điều kiện): Worker pet tự lấy avatar người thắng lúc chốt, qua http /statue/avatar (khoá TOP3_SECRET).
// Chỉ trả món qua cleanAvatar (không gym, không trường lạ); không có tài khoản thì null. Không ghi gì.
export const statueAvatar = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const u = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', email.trim().toLowerCase())).unique();
    return u ? cleanAvatar(u.avatar ?? {}, null) : null;
  },
});
