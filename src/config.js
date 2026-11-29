// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// URL Convex của bản deploy. Để trống khi chạy local (npm start) -> dùng /api/board của server Node.
// Khi build cho Cloudflare, scripts/build.js ghi đè file này bằng giá trị biến môi trường CONVEX_URL.
export const CONVEX_URL = '';
// Địa chỉ bộ chuyển tiếp realtime (Cloudflare, xem relay/). Để trống thì vị trí đi qua Convex như cũ.
export const RELAY_URL = '';
// Địa chỉ Worker Vườn Pet (pet-worker/, Cloudflare Worker + D1). Để trống thì Vườn Pet hiện nhưng chưa mở nhận nuôi.
export const PET_URL = '';
