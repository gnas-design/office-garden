// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// tải CPU nền: n luồng quay vòng trong `secs` giây (giả máy bận / yếu khi đo FPS)
import { Worker } from 'node:worker_threads';
const n = Number(process.argv[2] || 10), secs = Number(process.argv[3] || 60);
for (let i = 0; i < n; i++) new Worker(`const end=Date.now()+${secs * 1000}; let x=0; while(Date.now()<end){ for(let i=0;i<1e6;i++) x+=Math.sqrt(i); }`, { eval: true });
setTimeout(() => process.exit(0), secs * 1000 + 500);
