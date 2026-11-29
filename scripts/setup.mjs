#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// npm run setup: tự triển khai Office Garden chỉ với Convex + Cloudflare (đều có gói miễn phí).
// Hỏi từng bước: Enter / y = chạy, n = bỏ qua, q = thoát. Chỉ in hướng dẫn, không chạy gì: `npm run setup -- --print`.
// Khoá bí mật (PET_HMAC, RELAY_HMAC, TOP3_SECRET, SNOW_SECRET) sinh ngẫu nhiên ngay tại máy, chuyển thẳng cho Convex / Cloudflare, không in ra, không ghi file.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRINT = process.argv.includes('--print') || !process.stdin.isTTY;
const rl = PRINT ? null : createInterface({ input: process.stdin, output: process.stdout });
const W = (dir) => ({ cwd: path.join(ROOT, dir) });
const state = { convexUrl: '', petUrl: '', relayUrl: '', webUrl: '', domain: '' };
const secret = () => randomBytes(32).toString('hex');
const S = { PET_HMAC: secret(), RELAY_HMAC: secret(), TOP3_SECRET: secret(), SNOW_SECRET: secret() };
// Mã mời: bắt buộc khi tạo mật khẩu (Convex INVITE_CODE), để người lạ biết một email trong team.config.json không chiếm được tài khoản.
const INVITE = randomBytes(12).toString('base64url');

const say = (s = '') => console.log(s);
const ask = async (q, def = '') => (PRINT ? def : ((await rl.question(`${q}${def ? ` [${def}]` : ''}: `)).trim() || def));
async function step(title, cmds, fn) {
  say(`\n━━ ${title}`);
  for (const c of cmds) say(`   $ ${c}`);
  if (PRINT) return;
  const a = (await rl.question('   Chạy bước này? [Y/n/q] ')).trim().toLowerCase();
  if (a === 'q') { rl.close(); process.exit(0); }
  if (a === 'n') return;
  await fn();
}
// Chạy lệnh; capture = true thì vẫn hiện ra màn hình và trả về chữ in ra (để đọc URL / id).
function sh(cmd, args, { cwd = ROOT, input, capture = false, env } = {}) {
  const r = spawnSync(cmd, args, { cwd, input, encoding: 'utf8', env: { ...process.env, ...env }, stdio: [input != null ? 'pipe' : 'inherit', capture ? 'pipe' : 'inherit', 'inherit'] });
  if (capture && r.stdout) process.stdout.write(r.stdout);
  if (r.status !== 0) throw new Error(`Lệnh lỗi: ${cmd} ${args.filter((x) => !Object.values(S).includes(x)).join(' ')}`);
  return r.stdout || '';
}
const npx = (args, o) => sh('npx', args, o);
const wrangler = (dir, args, o = {}) => sh(path.join(ROOT, 'pet-worker/node_modules/.bin/wrangler'), args, { ...W(dir), ...o });
const convexSet = (name, value) => { try { npx(['convex', 'env', 'set', name, '--prod'], { input: value }); } catch { npx(['convex', 'env', 'set', name, value, '--prod']); } };
const putSecret = (dir, name) => wrangler(dir, ['secret', 'put', name], { input: S[name] });
const origins = () => ['http://localhost:5173', state.webUrl, state.domain].filter(Boolean).join(',');
function writeWorkerConfig(dir) {
  let s = readFileSync(path.join(ROOT, dir, 'wrangler.example.jsonc'), 'utf8');
  const cur = existsSync(path.join(ROOT, dir, 'wrangler.jsonc')) ? readFileSync(path.join(ROOT, dir, 'wrangler.jsonc'), 'utf8') : '';
  const id = state.d1 || cur.match(/"database_id":\s*"([0-9a-f-]{36})"/)?.[1];
  if (id) s = s.replace('<your-d1-database-id>', id);
  if (state.convexUrl) s = s.replace('https://<your-deployment>.convex.site', state.convexUrl.replace('.convex.cloud', '.convex.site'));
  s = s.replace(/"ALLOWED_ORIGINS": "[^"]*"/, `"ALLOWED_ORIGINS": "${origins()}"`);
  writeFileSync(path.join(ROOT, dir, 'wrangler.jsonc'), s);
  say(`   ✓ ${dir}/wrangler.jsonc`);
}
function writeEnvLocal() {
  const f = path.join(ROOT, '.env.local');
  const old = existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter((l) => l && !/^(CONVEX_URL|RELAY_URL|PET_URL)=/.test(l)) : [];
  const add = [`CONVEX_URL=${state.convexUrl}`, state.relayUrl && `RELAY_URL=${state.relayUrl}`, state.petUrl && `PET_URL=${state.petUrl}`].filter(Boolean);
  writeFileSync(f, [...old, ...add].join('\n') + '\n');
  say('   ✓ .env.local (CONVEX_URL, RELAY_URL, PET_URL)');
}
const findUrl = (out, re) => out.match(re)?.[0] || '';

say('Office Garden · tự triển khai với Convex + Cloudflare (gói miễn phí)');
say(PRINT ? '(chế độ in hướng dẫn: không chạy lệnh nào)' : 'Mỗi bước in lệnh trước khi chạy. Cần tài khoản Convex và Cloudflare (đăng nhập bằng trình duyệt khi được hỏi).');
if (+process.versions.node.split('.')[0] < 22 && !(+process.versions.node.split('.')[0] === 21 && +process.versions.node.split('.')[1] >= 7)) say('⚠ Cần Node.js ≥ 21.7');
if (!PRINT) state.domain = (await ask('Tên miền riêng cho web nếu có (vd https://office.example.com, để trống = dùng *.workers.dev)', '')).replace(/\/+$/, '');

await step('1. Cài gói (gốc, Worker pet, relay)', ['npm install', 'npm --prefix pet-worker install', 'npm --prefix relay install'], async () => {
  sh('npm', ['install']); sh('npm', ['--prefix', 'pet-worker', 'install']); sh('npm', ['--prefix', 'relay', 'install']);
});

await step('2. Danh sách thành viên: team.config.json (từ team.config.example.json)', ['cp team.config.example.json team.config.json   # rồi sửa admins / members'], async () => {
  const f = path.join(ROOT, 'team.config.json');
  if (existsSync(f)) { say('   team.config.json đã có, giữ nguyên.'); return; }
  let admin = '';
  while (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(admin)) admin = await ask('Email admin (bắt buộc: đăng nhập đầu tiên, duyệt đặt lại mật khẩu cho người khác)');
  writeFileSync(f, readFileSync(path.join(ROOT, 'team.config.example.json'), 'utf8').split('admin@example.com').join(admin));
  say('   ✓ team.config.json — sửa phần members cho đúng team của bạn (match = email / tên trên Linear, Jira).');
});

await step('3. Convex: đăng nhập, tạo dự án, deploy hàm lên bản production', ['npx convex dev --once --configure=new   # đăng nhập + tạo dự án (ghi .env.local)', 'npx convex deploy -y'], async () => {
  if (!existsSync(path.join(ROOT, 'team.config.json'))) copyFileSync(path.join(ROOT, 'team.config.example.json'), path.join(ROOT, 'team.config.json'));
  npx(['convex', 'dev', '--once', '--configure=new']);
  const out = npx(['convex', 'deploy', '-y'], { capture: true });
  state.convexUrl = findUrl(out, /https:\/\/[a-z0-9-]+\.convex\.cloud/) || (await ask('Dán URL Convex production (https://….convex.cloud)'));
  say(`   ✓ Convex: ${state.convexUrl}`);
});
if (!state.convexUrl && !PRINT) state.convexUrl = await ask('URL Convex production (https://….convex.cloud)');

await step('4. Cloudflare: đăng nhập', ['cd pet-worker && npx wrangler login'], async () => { wrangler('pet-worker', ['login']); });

await step('5. Worker Vườn Pet + Nông Trại: tạo D1, chạy migration, deploy, đặt secret',
  ['cd pet-worker && npx wrangler d1 create office-garden-pet   # chép database_id vào wrangler.jsonc (từ wrangler.example.jsonc)', 'npx wrangler d1 migrations apply DB --remote', 'npx wrangler deploy',
    'npx wrangler secret put PET_HMAC && npx wrangler secret put TOP3_SECRET && npx wrangler secret put SNOW_SECRET   # cùng giá trị với Convex / relay'], async () => {
    const out = wrangler('pet-worker', ['d1', 'create', 'office-garden-pet'], { capture: true, env: { CI: '1' } });
    state.d1 = out.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/)?.[0] || (await ask('Dán database_id của D1 vừa tạo'));
    writeWorkerConfig('pet-worker');
    wrangler('pet-worker', ['d1', 'migrations', 'apply', 'DB', '--remote'], { env: { CI: '1' } });
    const dep = wrangler('pet-worker', ['deploy'], { capture: true });
    state.petUrl = findUrl(dep, /https:\/\/office-garden-pet\.[a-z0-9-]+\.workers\.dev/) || (await ask('Dán URL Worker pet (https://office-garden-pet.….workers.dev)'));
    const sub = state.petUrl.match(/office-garden-pet\.([a-z0-9-]+)\.workers\.dev/)?.[1];
    if (sub && !state.domain) state.webUrl = `https://office-garden.${sub}.workers.dev`;
    writeWorkerConfig('pet-worker'); wrangler('pet-worker', ['deploy']); // ALLOWED_ORIGINS có địa chỉ web
    for (const k of ['PET_HMAC', 'TOP3_SECRET', 'SNOW_SECRET']) putSecret('pet-worker', k);
    say(`   ✓ Worker pet: ${state.petUrl}`);
  });

await step('6. Relay realtime (Durable Object): deploy, đặt secret', ['cd relay && npx wrangler deploy   # wrangler.jsonc từ wrangler.example.jsonc', 'npx wrangler secret put RELAY_HMAC && npx wrangler secret put SNOW_SECRET'], async () => {
  writeWorkerConfig('relay');
  const dep = wrangler('relay', ['deploy'], { capture: true });
  const u = findUrl(dep, /https:\/\/office-garden-relay\.[a-z0-9-]+\.workers\.dev/) || (await ask('Dán URL relay (https://office-garden-relay.….workers.dev)'));
  state.relayUrl = u.replace(/^https:/, 'wss:');
  for (const k of ['RELAY_HMAC', 'SNOW_SECRET']) putSecret('relay', k);
  say(`   ✓ Relay: ${state.relayUrl}`);
});

await step('7. Biến môi trường Convex (khoá chung với Worker / relay) rồi deploy lại', ['npx convex env set PET_HMAC … --prod   # và PET_AUD=pet-prod, RELAY_HMAC, RELAY_AUD=relay-prod, TOP3_SECRET, APP_URL', 'npx convex deploy -y',
  'npx convex env set INVITE_CODE … --prod   # mã mời ngẫu nhiên, bắt buộc khi tạo mật khẩu', '# tuỳ chọn: SMTP_HOST / SMTP_USER / SMTP_PASS (email đặt lại mật khẩu); Worker pet: YT_KEY (Karaoke)'], async () => {
  for (const k of ['PET_HMAC', 'RELAY_HMAC', 'TOP3_SECRET']) convexSet(k, S[k]);
  convexSet('INVITE_CODE', INVITE);
  state.invite = true;
  convexSet('PET_AUD', 'pet-prod'); convexSet('RELAY_AUD', 'relay-prod');
  if (state.domain || state.webUrl) convexSet('APP_URL', state.domain || state.webUrl);
  npx(['convex', 'deploy', '-y']);
});

await step('8. Web (Cloudflare Workers static assets): build + deploy', ['# .env.local: CONVEX_URL=…  RELAY_URL=wss://…  PET_URL=https://…', 'npm run deploy:web'], async () => {
  if (state.convexUrl) writeEnvLocal();
  const out = sh('npm', ['run', 'deploy:web'], { capture: true });
  state.webUrl = findUrl(out, /https:\/\/office-garden\.[a-z0-9-]+\.workers\.dev/) || state.webUrl;
});

say('\n━━ Xong');
if (state.invite) {
  say(`Mã mời (chỉ in MỘT lần, không lưu ở đâu, hãy chép lại): ${INVITE}`);
  say('Mọi người cần mã này khi tạo mật khẩu lần đầu. Đổi mã: npx convex env set INVITE_CODE <mã mới> --prod');
}
if (state.webUrl || state.domain) say(`Ngay bây giờ: mở ${state.domain || state.webUrl}, nhập email admin + mã mời để tạo mật khẩu admin trước khi gửi link cho ai.`);
say('Chỉ duyệt yêu cầu đặt lại mật khẩu khi đã xác nhận trực tiếp với người đó (gặp mặt / gọi điện).');
say('Tên miền riêng: Cloudflare → Workers & Pages → office-garden → Domains; nhớ thêm vào ALLOWED_ORIGINS của pet-worker / relay và APP_URL của Convex.');
say('Sửa team.config.json thì chạy lại `npx convex deploy`. Thử không cần tài khoản: `npm run demo`.');
rl?.close();
