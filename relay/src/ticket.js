// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm vé relay do Convex ký (convex/relayAuth.js): 'w1.<payload>.<sig>', HMAC-SHA256 phủ cả tiền tố. Không gọi Convex.
// Trả tên người dùng (chuỗi) nếu chữ ký đúng, đúng aud và còn hạn; không thì null.
const enc = new TextEncoder();
const fromB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const keys = new Map(); // secret -> CryptoKey (Worker giữ giữa các request trong cùng isolate)

export async function verifyTicket(t, secret, aud, now = Date.now()) {
  if (!secret || typeof t !== 'string' || t.length > 600 || !t.startsWith('w1.')) return null;
  const dot = t.lastIndexOf('.');
  if (dot <= 3) return null;
  const body = t.slice(0, dot);
  try {
    let key = keys.get(secret);
    if (!key) { key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']); keys.set(secret, key); }
    if (!(await crypto.subtle.verify('HMAC', key, fromB64u(t.slice(dot + 1)), enc.encode(body)))) return null;
    const p = JSON.parse(new TextDecoder().decode(fromB64u(body.slice(3))));
    if (p.aud !== aud || !Number.isInteger(p.exp) || !(p.exp * 1000 > now) || typeof p.n !== 'string' || !p.n || p.n.length > 80) return null;
    return p.n;
  } catch { return null; }
}
