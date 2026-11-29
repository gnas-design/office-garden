// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Điểm tuần game mới → Worker pet POST /week (pet-worker/src/week.js). Chỉ DANH HIỆU, không 🪷.
// Chunk nhỏ nạp lười từ chỗ gọi: Lá Bồ Đề (nhặt lá của ngày; Worker có thể trao 🍂 lá vàng ngay), Bát xướng (phút nghe trong ngày), Lô tô (mình kinh, bàn ≥ 2 người).
// Ngân sách (vận hành /): leaf ≤ 1 lần / ngày / máy (đánh dấu TRƯỚC khi gửi); bat ≤ 1 lần / 5 phút + lúc rời buổi, chỉ khi số phút tăng; loto ≥ 60 s.
// Lỗi thì bỏ, KHÔNG thử lại. Worker tự lấy email / tên từ token, tự tính ngày, tự kẹp số: máy khách chỉ báo.
import { getSession } from './api.js';

const KEY = 'office-garden-week', BAT_KEY = 'office-garden-bat-min', LOTO_GAP = 60_000, BAT_GAP = 5 * 60_000;
const vnDay = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
let lotoAt = 0, mem = {}, batMem = null;
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* tab ẩn danh: nhớ trong phiên */ } };

function post(s, body) { return import('./pet/store.js').then(({ sharedStore }) => sharedStore(s).call('POST', '/week', body)).catch(() => null); } // Worker cũ (404) / mất mạng / 429: bỏ qua

// Trả Promise<kết quả Worker | null>.
export function weekScore(game, extra = {}) {
  try {
    const s = getSession(); if (!s?.client && !s?.local) return Promise.resolve(null);
    if (game === 'loto') { if (Date.now() - lotoAt < LOTO_GAP) return Promise.resolve(null); lotoAt = Date.now(); }
    else {
      let m = lsGet(KEY, mem); const d = vnDay(); if (m?.[game] === d) return Promise.resolve(null);
      m = { ...m, [game]: d }; mem = m; lsSet(KEY, m);
    }
    return post(s, { game, ...extra });
  } catch { return Promise.resolve(null); }
}

// 🥣 Bát xướng: phút nghe cộng dồn trong NGÀY (qua nhiều buổi). buoi.js gọi batTick(sess, st) mỗi ~60 s nghe và batTick(sess, st, true) lúc rời buổi.
// sess = {} riêng mỗi buổi; st = giây đã nghe của buổi. Gửi v = phút trong ngày (kẹp 600) khi tăng và cách lần gửi trước ≥ 5 phút (lúc rời: gửi ngay nếu tăng).
export function batTick(sess, st, final = false) {
  try {
    const s = getSession(); if (!s?.client && !s?.local) return;
    const d = vnDay();
    if (sess.day !== d) { const b = lsGet(BAT_KEY, batMem) || {}; sess.day = d; sess.base = b.d === d ? b.m | 0 : 0; sess.off = sess.off == null ? 0 : st; sess.sent = sess.base; sess.at = 0; } // buổi mới / qua nửa đêm: cộng từ tổng hôm nay
    const m = Math.min(600, sess.base + Math.floor((st - sess.off) / 60));
    batMem = { d, m }; lsSet(BAT_KEY, batMem);
    if (m <= sess.sent || (!final && Date.now() - sess.at < BAT_GAP)) return;
    sess.sent = m; sess.at = Date.now();
    post(s, { game: 'bat', v: m });
  } catch { /* bỏ */ }
}
