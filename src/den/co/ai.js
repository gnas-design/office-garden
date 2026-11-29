// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Máy nghĩ cho cờ vua / cờ tướng: negamax alpha-beta, đào sâu dần, cắt lát thời gian (không khựng hình).
// G = { clone, moves (nước hợp lệ), make, unmake, evaluate (điểm theo bên đang đi), noMoves (hết nước: thua / hoà), order }.
// Hàm sinh (generator) nhường quyền mỗi 128 nút; quá hạn (ms) thì dừng và lấy nước tốt nhất của độ sâu đã xong.
export const MATE = 1e6;
const STOP = {};
export const now = () => (globalThis.performance ?? Date).now();

export function* searchGen(G, s0, { depth = 2, ms = 1000, random = 0, jitter = 0, rnd = Math.random } = {}) {
  const s = G.clone(s0), end = now() + ms;
  const root = G.moves(s);
  if (!root.length) return null;
  if (random && rnd() < random) return root[(rnd() * root.length) | 0]; // mức Dễ: thỉnh thoảng đi bừa
  G.order(s, root);
  let best = root[0], nodes = 0;
  function* ab(d, a, b, ply) {
    if ((++nodes & 127) === 0) { yield; if (now() > end) throw STOP; }
    if (d <= 0) return G.evaluate(s);
    const list = G.moves(s);
    if (!list.length) return G.noMoves(s, ply);
    G.order(s, list);
    for (const m of list) {
      G.make(s, m); const v = -(yield* ab(d - 1, -b, -a, ply + 1)); G.unmake(s, m);
      if (v > a) { a = v; if (a >= b) break; }
    }
    return a;
  }
  try {
    for (let d = 1; d <= depth; d++) {
      let a = -Infinity, bm = root[0];
      for (const m of root) {
        G.make(s, m); const v = -(yield* ab(d - 1, -Infinity, -a, 1)) + (jitter ? rnd() * jitter : 0); G.unmake(s, m);
        if (v > a) { a = v; bm = m; }
      }
      best = bm; root.splice(root.indexOf(bm), 1); root.unshift(bm); // độ sâu sau xét nước tốt nhất trước
      if (a >= MATE / 2) break; // đã thấy chiếu hết
    }
  } catch (e) { if (e !== STOP) throw e; }
  return best;
}

// Chạy hàm sinh theo lát ~12 ms (setTimeout giữa các lát); cancelled() true thì bỏ. Trả Promise kết quả.
export function runSliced(gen, cancelled = () => false, slice = 12) {
  return new Promise((res, rej) => {
    const step = () => {
      if (cancelled()) { gen.return?.(); return res(null); }
      const t = now();
      try { for (;;) { const r = gen.next(); if (r.done) return res(r.value); if (now() - t > slice) break; } } catch (e) { return rej(e); }
      setTimeout(step, 0);
    };
    step();
  });
}
export function runSync(gen) { for (;;) { const r = gen.next(); if (r.done) return r.value; } }

// Mức máy → độ sâu / hạn nghĩ (≤ 1,5 s) / tỉ lệ đi bừa
export const LEVEL = { de: { depth: 1, ms: 500, random: 0.25, jitter: 30 }, vua: { depth: 2, ms: 1000, jitter: 12 }, kho: { depth: 3, ms: 1450, jitter: 0 } };
