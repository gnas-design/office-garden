// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Vá BẢN SAO trong .demo-build/ (không bao giờ đụng src/ gốc) để chạy không cần máy chủ / tài khoản.
// Mỗi vá kiểm chuỗi gốc còn tồn tại; mất thì build báo "Vá hỏng" để sửa file này.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const P = [];
const patch = (file, from, to, all = false) => P.push({ file, from, to, all });

// /api/board -> dữ liệu mẫu đóng gói (src/data.js)
patch('src/api.js', "import { MEMBERS, TASKS, ROLES, defaultLook } from './data.js';", "import { MEMBERS, TASKS, GUESTS, ROLES, defaultLook } from './data.js';");
patch('src/api.js', /const res = await fetch\(`\/api\/board\$\{refresh \? '\?refresh=1' : ''\}`\);\s*data = await res\.json\(\);\s*if \(!res\.ok\) throw new Error\(data\.error \|\| `HTTP \$\{res\.status\}`\);/,
  "data = { source: 'sample', fetchedAt: new Date().toISOString(), members: MEMBERS, tasks: TASKS, guests: GUESTS };");

// Trang Splendor riêng (#splendor) dùng loadSessionLite: cũng lấy dữ liệu mẫu đóng gói, vào bằng nhân vật mẫu như văn phòng.
patch('src/api.js', "try { const res = await fetch('/api/board'); data = await res.json(); } catch { data = sample('offline'); }",
  "data = { source: 'sample', fetchedAt: new Date().toISOString(), members: MEMBERS, tasks: TASKS, guests: GUESTS };");
// Bàn Splendor của bản demo chỉ sống trong bộ nhớ trang (splendorLocal.js): không tự chuyển sang trang riêng #splendor (tải lại là mất bàn), chơi ngay trong văn phòng.
patch('src/splendor.js', '    if (routing || page) return;\n    routing = true;', '    if (routing || page || true) return; // demo: giữ ván trong văn phòng\n    routing = true;');
// …và onDoc không được "return" chờ chuyển trang khi ván đang chơi (nếu không bảng không vẽ lại sau nước của bot).
patch('src/splendor.js', "if (!page && routeAuto && !cameBack && inGame && doc.status === 'playing' && !game.watching) { goRoute('play'); return; }",
  "if (false && !page && routeAuto && !cameBack && inGame && doc.status === 'playing' && !game.watching) { goRoute('play'); return; } // demo: không chuyển trang");
// Bảng thơ giờ làm (trước Rắn / Võ đài / đua xe): bản demo bỏ qua.
patch('src/gamePoem.js', 'if (!due()) return false;', 'if (true) return false; // demo: không hiện bảng thơ giờ làm');

// Vườn Pet / Nông Trại: chạy chính Worker pet-worker/src ngay trong trình duyệt (src/demo/petworker.js, D1 = sql.js)
patch('src/pet/store.js', "const base = (dev?.url || PET_URL || '').replace(/\\/$/, '');", "const base = 'demo'; const demoW = () => import('../demo/petworker.js');");
patch('src/pet/store.js', '    if (dev) {\n      if (!dev.token && petdev)', '    if (session?.me?.name) return (await demoW()).tokenFor(session.me.name);\n    if (dev) {\n      if (!dev.token && petdev)');
patch('src/pet/store.js', 'try { res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined }); }',
  "try { res = await (await demoW()).petFetch(new Request('https://pet.demo' + path, { method, headers, body: body ? JSON.stringify(body) : undefined })); }");
patch('src/pet/store.js', 'if (leaving && base && (dev?.token || tk)) {', 'if (false) {');
// Worker trong trình duyệt không gọi mạng (YouTube, Convex): fetch lỗi ngay, Worker vốn đã bắt lỗi.
for (const f of ['pet-worker/src/statue.js', 'pet-worker/src/top3.js', 'pet-worker/src/karaoke.js', 'pet-worker/src/quest.js']) patch(f, /^/, "const fetch = () => Promise.reject(new Error('offline demo'));\n");

// Bảng xếp hạng / danh hiệu: dữ liệu mẫu có sẵn
patch('src/top3.js', "export const demo = () => !!getSession()?.local && new URLSearchParams(location.search).has('top3demo');", 'export const demo = () => !!getSession()?.local;');

// Tính năng cần máy chủ / dịch vụ ngoài: ẩn nút, báo nhẹ
for (const id of ['meKara', 'meAlbum', 'meCaro', 'meRacer']) patch('index.html', `<button id="${id}"`, `<button hidden id="${id}"`);
patch('src/karaoke/ui.js', '  if (cur) return cur;\n  ytApi()', `  if (cur) return cur;
  { const t = document.createElement('div'); t.className = 'fol-toast'; t.textContent = '🎤 Karaoke phát nhạc từ YouTube nên chỉ có ở bản tự triển khai (npm run setup)'; document.body.appendChild(t); setTimeout(() => t.remove(), 4500); setTimeout(() => o.onClose?.(), 0); return null; }
  ytApi()`);
patch('src/local.js', "'Bản chạy local không có máy chủ, tính năng này chỉ có trên bản deploy'", "'Bản demo không có máy chủ: tính năng nhiều người / lưu chung này chỉ có ở bản tự triển khai (npm run setup)'");
// ⚙️ Cài đặt: bản demo mở form dữ liệu giả
patch('src/main.js', "if (session.me.isAdmin && $('#meAdmin')) {", "if (session.local && $('#meAdmin')) { $('#meAdmin').hidden = false; $('#meAdmin').onclick = () => import('./admin-settings.js').then((m) => m.openAdminSettings(null, { demo: true })); } else if (session.me.isAdmin && $('#meAdmin')) {");

// Dải nhỏ cuối màn
patch('index.html', '</body>', `  <div id="office-garden-ribbon" title="Bản demo: dữ liệu mẫu, chạy hoàn toàn trong trình duyệt">Office Garden · bản demo · dữ liệu mẫu</div>
  <style>#office-garden-ribbon{position:fixed;left:50%;transform:translateX(-50%);bottom:4px;z-index:9500;font:600 11px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;color:#e8ecf5;background:rgba(15,20,38,.78);border:1px solid rgba(255,255,255,.14);padding:2px 10px;border-radius:99px;pointer-events:none;white-space:nowrap}</style>
</body>`);

export function applyPatches(APP) {
  const cache = new Map();
  const get = (f) => { if (!cache.has(f)) cache.set(f, readFileSync(path.join(APP, f), 'utf8')); return cache.get(f); };
  for (const { file, from, to, all } of P) {
    const src = get(file);
    if (typeof from === 'string' ? !src.includes(from) : !from.test(src)) throw new Error(`Vá hỏng: ${file} không còn ${String(from).slice(0, 80)}`);
    cache.set(file, all ? src.split(from).join(to) : src.replace(from, to));
  }
  for (const [f, s] of cache) writeFileSync(path.join(APP, f), s);
}
