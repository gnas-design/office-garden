// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Tài khoản test (bảo mật duyệt có điều kiện): QA dùng để kiểm "người khác thấy" trên prod. Email ASCII thường, không '+'.
// Bị loại khỏi bảng Lao công, danh hiệu Chiến thần dọn phân, top 3 và KHÔNG nhặt được trứng Píp (409 'test'). Không đổi dữ liệu; gỡ khi QA kiểm xong.
export const TESTERS = new Set(['test@example.com']);
export const isTester = (email) => TESTERS.has(String(email || '').toLowerCase());
