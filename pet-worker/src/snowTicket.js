// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ⛄ Vé đóng băng Ném Tuyết (backend 8e): relay ký khi đếm đủ 3 cú trúng, Worker kiểm ở POST /snow/freeze. File nhỏ, relay import qua
// đường dẫn tương đối (không kéo theo phần còn lại của Worker). Chuỗi ký như token.js, tiền tố 'sn1.', secret SNOW_SECRET (chung relay + Worker,
// chủ sản phẩm tự đặt bằng `wrangler secret put`; test dùng secret giả cục bộ.
import { sign, verify } from './token.js';
import { SN } from '../../src/season/snow-rules.js';

const NONCE_RE = /^[a-z0-9]{12,32}$/;
const okName = (s) => typeof s === 'string' && s.length >= 1 && s.length <= 80;
export const snowNonce = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
export const signSnow = ({ by, to, at, nonce }, secret) => sign('sn1.', { by, to, at, nonce, exp: Math.floor(at / 1000) + SN.TK_AGE_S }, secret);
export async function verifySnow(tk, secret, now) {
  if (!secret || typeof tk !== 'string' || tk.length > 600) return null;
  const p = await verify('sn1.', tk, [secret], Math.floor(now / 1000)); // sai chữ ký / hết hạn (exp = at + 2 phút) ⇒ null
  if (!p || !okName(p.by) || !okName(p.to) || !Number.isInteger(p.at) || typeof p.nonce !== 'string' || !NONCE_RE.test(p.nonce)) return null;
  if (p.at > now + 30_000 || now - p.at > SN.TK_AGE_S * 1000) return null; // at ≤ 2 phút (chênh đồng hồ relay / Worker ≤ 30 s)
  return p;
}
