// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đọc cấu hình (.env, team.config.json) và dựng dữ liệu văn phòng từ nguồn đã chọn.
// Dùng chung cho server (index.js) và lệnh kiểm tra (check.js).
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MEMBERS, TASKS, GUESTS } from '../src/data.js';
import { createRegistry, finalize } from './normalize.js';
import { fetchJira } from './sources/jira.js';
import { fetchLinear } from './sources/linear.js';
import { fetchCustom } from './sources/custom.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCES = { jira: fetchJira, linear: fetchLinear, custom: fetchCustom };

// Đọc lại .env mỗi lần lấy dữ liệu -> sửa .env rồi bấm "Đồng bộ" là có hiệu lực, không cần khởi động lại.
// Biến đã đặt sẵn từ shell được ưu tiên, không bị .env ghi đè.
const shellEnv = new Set(Object.keys(process.env));
export function loadEnv() {
  const file = path.join(ROOT, '.env');
  if (!existsSync(file)) return process.env;
  for (const [k, v] of Object.entries(parseEnv(readFileSync(file, 'utf8')))) {
    if (!shellEnv.has(k)) process.env[k] = v;
  }
  return process.env;
}

export function loadConfig() {
  const file = path.join(ROOT, 'team.config.json');
  if (!existsSync(file)) return {};
  return JSON.parse(readFileSync(file, 'utf8'));
}

export async function buildBoard() {
  const env = loadEnv();
  const source = (env.DATA_SOURCE || 'sample').toLowerCase();
  if (source === 'sample') {
    return { data: { source, fetchedAt: new Date().toISOString(), members: MEMBERS, tasks: TASKS, guests: GUESTS }, registry: null };
  }
  const fetcher = SOURCES[source];
  if (!fetcher) throw new Error(`DATA_SOURCE không hợp lệ: "${source}" (sample | jira | linear | custom)`);
  const config = loadConfig();
  const registry = createRegistry(config);
  const data = finalize(source, await fetcher(env, config, registry), registry, config);
  return { data, registry };
}
