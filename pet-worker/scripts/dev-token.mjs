// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Ký petToken thử cho Worker chạy local (`npm run dev` trong pet-worker/, khoá PET_HMAC ở .dev.vars). KHÔNG dùng cho prod.
// Dùng:  node scripts/dev-token.mjs lan@example.vn "Lan" [admin]   → in token (12 giờ). Mở app local với
//   http://localhost:3000/?peturl=http://localhost:8788&pettoken=<token>   (bản local, npm start).
import { sign } from '../src/token.js';
const [email = 'admin@example.vn', name = 'SangLN', admin] = process.argv.slice(2);
const secret = process.env.PET_HMAC || 'local-dev-secret-0123456789';
const iat = Math.floor((Number(process.env.PET_FAKE_NOW) || Date.now()) / 1000); // Worker local có PET_FAKE_NOW (.dev.vars) thì ký theo đồng hồ giả đó
console.log(await sign('v1.', { e: email.toLowerCase(), n: name, m: 1, a: admin ? 1 : 0, aud: 'pet-dev', iat, exp: iat + 12 * 3600 }, secret));
