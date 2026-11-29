// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// `npm run check`: thử lấy dữ liệu từ nguồn trong .env và in báo cáo để chỉnh team.config.json.
// Không in token/API key.
import { ROLES } from '../src/data.js';
import { buildBoard, loadEnv, loadConfig } from './board.js';

const env = loadEnv();
const source = (env.DATA_SOURCE || 'sample').toLowerCase();
const config = loadConfig();
const line = (s = '') => console.log(s);

line(`Nguồn dữ liệu: ${source}`);
if (source === 'sample') {
  line('Đang dùng dữ liệu mẫu. Đặt DATA_SOURCE=linear trong .env để nối Linear.');
  process.exit(0);
}
if (source === 'linear') {
  line(`LINEAR_API_KEY: ${env.LINEAR_API_KEY ? 'đã có' : 'CHƯA CÓ'}`);
  line(`Team: ${env.LINEAR_TEAM_KEY || '(mọi team)'}${env.LINEAR_EXCLUDE_TEAMS ? ` · bỏ: ${env.LINEAR_EXCLUDE_TEAMS}` : ''} · Trạng thái lấy về: ${env.LINEAR_STATE_TYPES || 'unstarted,started'}`);
}
line(`team.config.json: ${config.members ? `${config.members.length} rule` : 'chưa có (mọi người sẽ nhận defaultRole)'}`);
line();

let result;
try {
  result = await buildBoard();
} catch (err) {
  line(`❌ Không lấy được dữ liệu: ${err.message}`);
  process.exit(1);
}
const { data, registry } = result;

const byStatus = {};
for (const t of data.tasks) byStatus[t.status] = (byStatus[t.status] || 0) + 1;
line(`✅ Lấy được ${data.tasks.length} task chưa xong: ${Object.entries(byStatus).map(([k, n]) => `${k} ${n}`).join(' · ') || '—'}`);
line(`   ${data.members.length} người sẽ hiện trong văn phòng.`);
line();

const { people, unusedRules } = registry.report();
const pad = (s, n) => String(s ?? '').padEnd(n);
line('Người                     Role                     VP   Khớp rule?         Linear (tên · email)');
line('─'.repeat(100));
for (const p of people) {
  const roleLabel = p.role === 'ignore' ? '(ẩn)' : ROLES[p.role]?.label;
  const matched = p.rule ? (p.source ? '✓' : '✓ chưa có task') : p.role === 'ignore' ? '— ẩn (ngoài team)' : '✗ dùng mặc định';
  const src = p.source ? [p.source.alias, p.source.name, p.source.email].filter(Boolean).join(' · ') : '';
  line(`${pad(p.name, 26)}${pad(roleLabel, 25)}${pad(p.office || '—', 5)}${pad(matched, 19)}${src}`);
}

const unmatched = people.filter((p) => !p.rule && p.role !== 'ignore');
if (unmatched.length) {
  line();
  line(`⚠️  ${unmatched.length} người chưa có trong team.config.json -> đang nhận role "${config.defaultRole || 'dev'}", chưa có văn phòng.`);
  line('   Thêm rule với "match" là email hoặc tên Linear ở cột cuối.');
}
const orphan = unusedRules.filter((r) => r.name);
if (orphan.length) {
  line();
  line(`ℹ️  ${orphan.length} thành viên trong config chưa khớp ai trên Linear (vẫn hiện trong văn phòng, nhưng không có task):`);
  for (const r of orphan) line(`   - ${r.name} (match: "${r.match}")`);
  line('   Nếu người đó có task trên Linear, đổi "match" thành email hoặc tên Linear của họ.');
}
