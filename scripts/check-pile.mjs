// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm luật dọn phân chung "đứng quanh + Space": không cần trình duyệt / server / Convex / relay.
// node scripts/check-pile.mjs  ·  thoát mã 1 nếu sai.
import { readFileSync } from 'node:fs';
import { PILE, needOf, crowdOf, withAha, AHA_SEAT, ahaRestAfter, AHA_REST_MS } from '../src/pet/pile.js';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.error('FAIL', m); } else console.log('ok  ', m); };
const H = 3_600_000;
ok(needOf(2.9 * H) === 0 && needOf(3 * H) === 2 && needOf(8 * H) === 2 && needOf(8.1 * H) === 3, 'mức đám: < 3 giờ 1 người, 3–8 giờ 2 người, > 8 giờ 3 người (khớp Worker rules.needOf)');
ok(PILE.ring === 1.8 && PILE.away > PILE.ring, 'vùng đứng quanh 1,8 m, tự thôi khi xa hơn vùng đó');
const g = readFileSync(new URL('../src/pet/garden.js', import.meta.url), 'utf8'), m = g.match(/TEAM_R = ([\d.]+)/);
ok(m && Number(m[1]) === PILE.ring, 'garden.js TEAM_R (vòng đất + tự mở) = PILE.ring');
// Đám 2 cục cách nhau 2 m: người đứng gần cục bên kia (không trúng cục già nhất) vẫn được đếm; đứng xa 2 m thì không.
const list = [{ x: 0, z: 0 }, { x: 2, z: 0 }];
const c2 = crowdOf({ x: 0.9, z: 0.9 }, 'A', [{ name: 'B', x: 3.5, z: 0 }, { name: 'C', x: 0, z: 4 }], list);
ok(c2.has('A') && c2.has('B') && !c2.has('C') && c2.size === 2, 'đếm người ≤ 1,8 m quanh BẤT KỲ cục nào của đám (A, B có; C ngoài vùng)');
ok(crowdOf(null, 'A', [], list).size === 0, 'chưa có vị trí mình: 0 người');
ok(crowdOf({ x: 1, z: 0 }, 'A', [{ name: 'A', x: 1, z: 0 }], list).size === 1, 'trùng tên (2 tab) chỉ tính 1 người');
const pj = readFileSync(new URL('../src/pet/pile.js', import.meta.url), 'utf8');
ok(/function onKey\(e\) \{\s*\n\s*if \(host\.inGame\?\.\(\)\) return false;/.test(pj), 'Space không bị dọn phân nuốt khi đang trong game / gym');
ok(!/r\.send\(\{ t: 'pos'/.test(pj), 'không gửi thêm tin vị trí (đếm từ vị trí relay sẵn có)');
// 💡 Aha trợ lý +1 người ảo: người mượn trong vòng → +1 (một lần); người mượn ngoài vòng / không ai mượn → không thêm
ok(withAha(crowdOf({ x: 0, z: 0.5 }, 'A', [], list), 'A').size === 2, 'đống 2 người: người mượn A + Aha = 2/2');
ok(withAha(crowdOf({ x: 0, z: 0.5 }, 'A', [], list), null).size === 1, 'không ai mượn Aha: 1 người vẫn là 1/2');
ok(withAha(crowdOf({ x: 0, z: 0.5 }, 'A', [{ name: 'B', x: 2, z: 0.5 }], list), 'C').size === 2 && !withAha(new Set(['A']), 'C').has(AHA_SEAT), 'người mượn (C) không đứng quanh: Aha không tính');
ok(withAha(withAha(crowdOf({ x: 0, z: 0.5 }, 'A', [{ name: 'B', x: 2, z: 0.5 }], list), 'A'), 'B').size === 3, 'Aha chỉ +1 dù gọi lại (đống 3: 2 người thật + Aha)');
ok(/aha: 1, ahaMs/.test(pj) && /a\?\.ms != null/.test(pj), 'chỉ máy người mượn (có ms) gửi cờ aha:1 khi chốt');
// Worker không nhận cờ (mượn lại trong 5 phút nghỉ): máy người mượn bỏ ô 💡, không gửi lại cờ 5 phút (QA)
ok(ahaRestAfter(true, { ok: true, wait: true }, 1000) === 1000 + AHA_REST_MS, 'gửi cờ mà Worker không trả aha:true → nghỉ Aha 5 phút');
ok(ahaRestAfter(true, { ok: true, cleared: true, aha: true }, 1000) === 0 && ahaRestAfter(false, { wait: true }, 1000, 7) === 7, 'Worker nhận Aha / không gửi cờ → không đổi mốc nghỉ');
ok(ahaRestAfter(true, { ok: false, why: 'done' }, 1000) === 0, "đống đã sạch ('done') không tính là Aha bị từ chối");
ok(/Date\.now\(\) < ahaRest \? null/.test(pj) && /Date\.now\(\) >= ahaRest/.test(pj), 'đang nghỉ: không tính ô 💡, không gửi cờ');
process.exit(bad ? 1 : 0);
