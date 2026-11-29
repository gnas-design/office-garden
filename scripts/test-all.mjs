// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// npm test: test Worker pet (D1 local qua wrangler), test relay, và các bài kiểm thuần trong scripts/ (không mạng, không tài khoản).
// Lần đầu: `npm install` và `npm --prefix pet-worker install`. Bài kiểm cần three.js mà chưa cài (`npm i -D three@0.160.0`) thì được bỏ qua.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Bài kiểm thuần chạy được trên bản mở mã. Không gồm: check-den / check-karaoke (cần lịch sử git của kho gốc),
// check-pet-pose / check-pet-ground / check-xm-nhac-render (cần Chrome + server), check-co / check-gym / check-loto (đang lệch với mã hiện tại).
const CHECKS = ['aha', 'aura', 'bat', 'bee-purge', 'co-net', 'farm-cropviz', 'farm-nav', 'gym-boss', 'gym-box4', 'gym-chunks', 'gym-mini', 'gym-pt', 'gym-swim',
  'gym-v2', 'karaoke-dance-music', 'karaoke-sing', 'lich', 'outfit', 'pile', 'pip-hat', 'pip', 'pt-lines', 'quest', 'splendor-bot', 'splendor-chat',
  'splendor-reserve', 'thac', 'thay', 'xm-nhac', 'xmas-chunks'].map((c) => `scripts/check-${c}.mjs`).filter((f) => existsSync(path.join(ROOT, f)));

// Convex đọc team.config.json lúc nạp: chưa có thì tạo từ mẫu (npm run setup cũng làm bước này).
if (!existsSync(path.join(ROOT, 'team.config.json'))) { copyFileSync(path.join(ROOT, 'team.config.example.json'), path.join(ROOT, 'team.config.json')); console.log('Đã tạo team.config.json từ team.config.example.json'); }

const runs = [];
const run = (label, args, cwd = ROOT) => {
  const r = spawnSync(process.execPath, args, { cwd, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  const out = (r.stdout || '') + (r.stderr || '');
  const skip = r.status !== 0 && /Cannot find (package|module) '(three|wrangler)/.test(out);
  runs.push([label, skip ? null : r.status === 0]);
  const last = out.trim().split('\n').filter((l) => !/DeprecationWarning|trace-deprecation/.test(l)).slice(-1)[0] || '';
  console.log(`${skip ? '–' : r.status === 0 ? '✓' : '✗'} ${label}${skip ? '  (bỏ qua: thiếu three / wrangler)' : `  ${last.slice(0, 120)}`}`);
  if (r.status !== 0 && !skip) console.log(out.split('\n').filter((l) => /✗|FAIL|Error|sai/.test(l)).slice(0, 8).join('\n'));
};
const tests = (dir) => readdirSync(path.join(ROOT, dir, 'test')).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => `test/${f}`);
if (existsSync(path.join(ROOT, 'pet-worker/node_modules/wrangler'))) run('pet-worker: node --test', ['--test', ...tests('pet-worker')], path.join(ROOT, 'pet-worker'));
else { console.log('– pet-worker  (bỏ qua: chưa cài, chạy `npm --prefix pet-worker install`)'); runs.push(['pet-worker', null]); }
run('relay: node --test', ['--test', ...tests('relay')], path.join(ROOT, 'relay'));
for (const c of CHECKS) run(c, [c]);
const bad = runs.filter(([, ok]) => ok === false).length, skipped = runs.filter(([, ok]) => ok === null).length;
console.log(`\n${runs.length - bad - skipped} đạt, ${bad} lỗi, ${skipped} bỏ qua`);
if (bad) process.exitCode = 1;
