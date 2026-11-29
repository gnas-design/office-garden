// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Chuỗi ký HMAC-SHA256: '<tiền tố><base64url(JSON)>.<base64url(chữ ký)>', chữ ký phủ cả tiền tố.
// Tiền tố: 'v1.' petToken (Convex cấp), 'r1.' roster (Convex cấp), 's1.' mã xác nhận đổi pet (Worker tự cấp).
// Cách ký phải giống hệt convex/petAuth.js.
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const keys = new Map();
const key = (secret) => {
  if (!keys.has(secret)) keys.set(secret, crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']));
  return keys.get(secret);
};

export async function sign(prefix, obj, secret) {
  const body = prefix + b64u(enc.encode(JSON.stringify(obj)));
  return `${body}.${b64u(await crypto.subtle.sign('HMAC', await key(secret), enc.encode(body)))}`;
}

// Trả object đã ký nếu đúng tiền tố, đúng chữ ký (thử lần lượt các secret) và còn hạn; sai thì null.
export async function verify(prefix, str, secrets, nowSec) {
  if (typeof str !== 'string' || str.length > 4096 || !str.startsWith(prefix)) return null;
  const dot = str.lastIndexOf('.');
  if (dot <= prefix.length) return null;
  const body = str.slice(0, dot);
  let sig;
  try { sig = unb64u(str.slice(dot + 1)); } catch { return null; }
  let ok = false;
  for (const s of secrets) if (s && (await crypto.subtle.verify('HMAC', await key(s), sig, enc.encode(body)))) { ok = true; break; }
  if (!ok) return null;
  let obj;
  try { obj = JSON.parse(new TextDecoder().decode(unb64u(body.slice(prefix.length)))); } catch { return null; }
  if (!obj || typeof obj !== 'object' || !Number.isInteger(obj.exp) || obj.exp <= nowSec) return null;
  return obj;
}

// petToken: claims {e, n, m, a, aud, iat, exp} phải đúng kiểu, đúng aud, không cấp "từ tương lai" quá 5 phút.
export async function verifyUser(str, env, nowSec) {
  if (typeof str !== 'string' || str.length > 1024) return null;
  const c = await verify('v1.', str, [env.PET_HMAC, env.PET_HMAC_OLD], nowSec);
  if (!c || c.aud !== env.PET_AUD || typeof c.e !== 'string' || !c.e.includes('@') || typeof c.n !== 'string') return null;
  if (!Number.isInteger(c.iat) || c.iat > nowSec + 300 || (c.m !== 0 && c.m !== 1) || (c.a !== 0 && c.a !== 1)) return null;
  return { email: c.e.toLowerCase(), name: c.n.slice(0, 40), member: c.m === 1, admin: c.a === 1 };
}
