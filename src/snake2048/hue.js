// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Màu rắn của người thật suy từ TÊN (cùng tên → cùng màu ở mọi máy), để đèn viền ghế bàn Rắn đúng màu rắn trên mọi máy mà không cần gửi thêm gì qua relay.
export function hueOfName(name) {
  let h = 5381;
  for (const ch of String(name)) h = Math.imul(h, 33) + ch.codePointAt(0) | 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); h ^= h >>> 16;
  return (h >>> 0) % 360;
}
