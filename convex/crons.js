// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
import { cronJobs } from 'convex/server';
import { internal } from './_generated/api';

const crons = cronJobs();
// 30 phút (trước 26/10/2026: 5 phút): Convex gói Free đang vượt hạn mức, mỗi lần chạy là 1 action + board:save, lần có đổi ~30 KB I/O.
crons.interval('sync linear', { minutes: 30 }, internal.sync.run);
export default crons;
