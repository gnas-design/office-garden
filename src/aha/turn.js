// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Lượt mượn Aha (MỘT Aha cho cả văn phòng, mỗi người mượn liên tục 5 phút). Hàm thuần, không mạng: main.js đưa vào bảng người của relay
// (tên → tin pos cuối, có `act`), máy mình tự phân xử. Act 'aha' = đang mượn, 'aha:off' = trả. Thiếu act (gym ghi đè / xoá act) KHÔNG coi là trả.
// Hết lượt ở máy khác: thấy 'aha:off', người đó rời phòng (mất khỏi bảng), hoặc đủ 5 phút từ lúc máy mình thấy 'aha'.
// Giành cùng lúc: người đang giữ thắng; hai lượt cách nhau ≤ TIE_MS (máy mình thấy) thì xếp theo tên.
export const TURN_MS = 5 * 60_000, SEND_GAP_MS = 5000, TIE_MS = 3000;
export function createTurn(myName, turnMs = TURN_MS) {
  const claims = new Map(), stale = new Set(); // claims: tên → mốc máy mình thấy 'aha'; stale: đã hết 5 phút, bỏ 'aha' cũ tới khi thấy act khác
  let holder = null;
  function resolve(t) {
    for (const [n, at] of claims) if (t - at >= turnMs) { claims.delete(n); if (n !== myName) stale.add(n); }
    if (!claims.size) return (holder = null);
    const ref = holder && claims.has(holder) ? claims.get(holder) : Math.min(...claims.values());
    return (holder = [...claims].filter(([, at]) => Math.abs(at - ref) <= TIE_MS).map(([n]) => n).sort()[0]);
  }
  return {
    get holder() { return holder; }, claims,
    take(t) { claims.set(myName, t); return resolve(t); },
    drop(n = myName, t = 0) { claims.delete(n); return resolve(t); },
    /** people: Map tên → { act } (null = mất kết nối: chỉ còn lượt của mình). */
    sync(people, t) {
      if (!people) { for (const n of claims.keys()) if (n !== myName) claims.delete(n); return resolve(t); }
      for (const [n, p] of people) {
        if (n === myName) continue;
        const a = p?.act;
        if (a !== 'aha') stale.delete(n);
        if (a === 'aha') { if (!claims.has(n) && !stale.has(n)) claims.set(n, t); } else if (a === 'aha:off') claims.delete(n);
      }
      for (const n of claims.keys()) if (n !== myName && !people.has(n)) claims.delete(n); // rời phòng
      return resolve(t);
    },
    left: (t) => (holder ? Math.max(0, turnMs - (t - claims.get(holder))) : 0),
  };
}
export const mmss = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
