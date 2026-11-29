// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm 🦇 Píp chơi cùng + Píp ở gym; phòng gym: node scripts/check-pip.mjs
// Dữ liệu + luật thuần ở src/pet/batPlay.js (không DOM / three). Worker nhận play / snack / graze / drink / bath / stroke cho Píp ô 21:
// pet-worker/test/egg.test.mjs (test "🦇 Píp chơi cùng"). Ở đây: vùng chơi / chải, bảng phản ứng đủ thời lượng, phản ứng gym suy từ chữ chấm
// của mọi trạm (boxing / thanh / bơi), 3 trượt liền che mắt, đạt / fail, máy khác suy từ act (act lạ không lỗi), luật ngày (Dâu 3 / ngày theo Worker).
import { readFileSync } from 'node:fs';
import { BAT_REACT, BAT_ANIM, BAT_RELAX, BAT_SULK, BAT_JOY, BAT_ZONES, BAT_ZONE_NAME, BAT_POSE_S, BAT_FOOD, BAT_SNACK, BAT_BATH, batZone, batPart, cheerKind, createCheer, remoteCheer } from '../src/pet/batPlay.js';
import { R, SPECIES } from '../pet-worker/src/rules.js';
import { drawPip2D, withPip2D } from '../src/gym/pip2d.js';
import { make as dinoMake } from '../src/gym/engines/dino.js';
import { make as flapMake, H0, BX } from '../src/gym/engines/flap.js';
import { K as PT } from '../src/gym/ptLines.js';

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('✗', msg); } };

// ---- Vùng chơi (tai / cánh / bụng / chân) và vùng chải (thích đầu / cằm / lưng; ghét cánh màng / chân) ----
ok(batZone('ear') === 'tai' && batZone('wing') === 'canh' && batZone('feet') === 'chan', 'khối tai / cánh / chân → vùng tai / cánh / chân');
ok(batZone('body', 0.3, true) === 'bung' && batZone('body', 0.7, true) === 'cam' && batZone('body', 0.5, false) === 'lung', 'thân: trước dưới = bụng, trước trên = cằm, sau = lưng');
ok(batZone('head', 0.8) === 'tai' && batZone('head', 0.2) === 'cam' && batZone('zz') === null, 'mặt: trên = đỉnh đầu, dưới = cằm; khối lạ → không vùng');
ok(['tai', 'canh', 'bung', 'chan'].every((z) => BAT_REACT[z]?.length), 'có phản ứng cho 4 vùng chơi tai / cánh / bụng / chân');
ok(BAT_REACT.tai[0][1] === 'píp?' && BAT_REACT.canh.some(([a]) => a === 'spread') && BAT_REACT.canh.some(([a]) => a === 'hug') && BAT_REACT.bung.some(([a]) => a === 'flip') && BAT_REACT.chan[0][0] === 'hang', 'tai vẫy "píp?", cánh xoè rồi ôm, bụng lộn vòng, chân treo ngược');
ok(BAT_ZONES.good.join() === 'tai,cam,lung' && BAT_ZONES.bad.join() === 'canh,chan', 'chải: thích đỉnh đầu / cằm / lưng, ghét cánh màng / chân');
ok(BAT_ZONE_NAME.tai === 'đỉnh đầu' && BAT_ZONE_NAME.canh === 'cánh màng', 'tên vùng chải của Píp');
ok(batPart('tai') === 'head' && batPart('chan') === 'tail' && batPart('bung') === 'body', 'vùng → phần (đầu / thân / đuôi) cho luật chung');
// ---- Mọi tư thế dùng tới đều có thời lượng (makeBip.play) ----
const used = new Set([...Object.values(BAT_REACT).flat().map(([a]) => a), ...BAT_ANIM, BAT_RELAX, BAT_SULK, BAT_JOY, 'stroke', 'startle', 'bounce', 'lick', 'flap', 'sad', 'cover', 'loop', 'pat', 'flip']);
ok([...used].every((a) => BAT_POSE_S[a] > 0 && BAT_POSE_S[a] <= 2), `mọi tư thế có thời lượng 0–2 s (${[...used].filter((a) => !(BAT_POSE_S[a] > 0)).join(', ') || 'đủ'})`);
ok(BAT_RELAX === 'hang', 'Thoải mái ≥ 90: treo ngược thay flop');
ok(BAT_SNACK[1] === 'Dâu' && BAT_FOOD.grass[1] === 'Mật hoa' && BAT_FOOD.water[0] === '💧', 'Ẩm thực: Bữa chính · 🍓 Dâu · 🍯 Mật hoa · 💧 Nước');
ok(BAT_BATH.icon === '💦' && BAT_BATH.label === 'Sà hồ', 'nút 🛁 Tắm của Píp là 💦 Sà hồ');
// ---- Luật ngày theo Worker (không đổi số): Dâu = snack 3 / ngày, loài bat có trong SPECIES ----
ok(R.play.snack === 3, `Dâu 3 lần / ngày (Worker R.play.snack = ${R.play.snack})`);
ok(SPECIES.bat && SPECIES.bat.gameCap === 60, 'Worker có loài bat (gameCap 60)');
// ---- Píp ở gym: chữ chấm của các trạm → loại phản ứng ----
const CASES = [
  ['perfect', 'perfect'], ['PERFECT ×3!', 'perfect'], ['Hoàn hảo!', 'perfect'], ['CHUẨN!', 'perfect'], ['HOÀN HẢO · COMBO x4', 'perfect'], ['PERFECT FINISH!', 'perfect'], ['K.O.!', 'perfect'],
  ['GREAT!', 'ok'], ['good', 'ok'], ['Tốt!', 'ok'], ['TỐT!', 'ok'], ['NÉ!', 'ok'], ['ĐÒN MẠNH!', 'ok'],
  ['miss', 'miss'], ['Trượt', 'miss'], ['Nhầm phím', 'miss'], ['Sớm quá', 'miss'], ['Nhấn muộn', 'miss'], ['Buông sớm, giữ thêm', 'miss'], ['Trúng bao!', 'miss'], ['Sai phím · gõ lại', 'miss'], ['Hết nhịp: chuột rút!', null],
  ['', null], [null, null], ['Bước nhanh lên!', null], ['Chờ vạch vàng', null],
];
for (const [t, want] of CASES) ok(cheerKind(t) === want, `chữ "${t}" → ${want} (được ${cheerKind(t)})`);
{ const c = createCheer(); const seq = ['ok', 'miss', 'miss', 'miss', 'perfect', 'miss', 'ok', 'miss', 'miss', 'miss', 'pass', 'fail', null].map((k) => c.push(k));
  ok(seq.join() === 'flap,sad,sad,cover,flip,sad,flap,sad,sad,cover,loop,pat,', `chuỗi phản ứng: đúng vỗ cánh, sai ỉu xìu, 3 trượt liền che mắt, perfect lộn vòng, đạt bay vòng, fail xoa đầu (${seq.join()})`); }
// ---- Máy khác: suy từ act đã có; act lạ không lỗi ----
ok(remoteCheer('box:ko') === 'flip' && remoteCheer('fin:p') === 'flip' && remoteCheer('box:c:hjk') === 'flip', 'act ko / finish perfect / xong dãy boxing → lộn vòng');
ok(remoteCheer('cramp') === 'sad' && remoteCheer('kick') === 'sad', 'act chuột rút / hụt chân → ỉu xìu');
ok(remoteCheer('free') === 'flap', 'act thường → vỗ cánh');
let threw = false; try { for (const a of [null, undefined, 42, {}, [], 'constructor', '__proto__', 'x'.repeat(5000)]) remoteCheer(a); } catch { threw = true; }
ok(!threw && remoteCheer(null) === null && remoteCheer({}) === null, 'act lạ / không phải chuỗi: không lỗi, không phản ứng');
// ---- Nối dây: companion dùng bảng bat, bip.js / gym phát và nghe đúng sự kiện, 0 tin mới ----
const comp = readFileSync(new URL('../src/pet/companion.js', import.meta.url), 'utf8'), bip = readFileSync(new URL('../src/season/bip.js', import.meta.url), 'utf8'), gym = readFileSync(new URL('../src/gym/index.js', import.meta.url), 'utf8'), gar = readFileSync(new URL('../src/pet/garden.js', import.meta.url), 'utf8');
ok(/bat: BAT_ZONES/.test(comp) && /bat: BAT_ANIM/.test(comp) && /BAT_REACT\[hit\.zone\]/.test(comp) && /BAT_RELAX/.test(comp), 'companion.js: loài bat (vùng chải, tư thế, phản ứng theo vùng, treo ngược)');
ok(/playExt/.test(gar) && /extPets/.test(gar) && /KINDX/.test(gar), 'garden.js: playExt mở màn Đồng hành cho Píp (pet ngoài 20 ô)');
ok(/'gym-bip'/.test(gym) && /addEventListener\('gym-bip'/.test(bip) && /addEventListener\('gym-pt'/.test(bip), 'gym phát gym-bip (chữ chấm), bip.js nghe gym-bip + gym-pt');
ok(!/sendPos|relay|mutation\('gym/.test(bip.slice(bip.indexOf('Píp ở gym'), bip.indexOf('Píp ở gym') + 1500)), 'Píp ở gym: không gửi tin (0 relay / Convex)');
ok(/strokeOut/.test(bip) && /chơi ở Vườn ›/.test(bip), 'ngoài văn phòng: vuốt nhanh + nhãn "chơi ở Vườn ›" cho chủ');
ok(/🐾 Chơi cùng Píp/.test(bip), 'thẻ Píp có nút 🐾 Chơi cùng Píp');
// ---- Píp 2D ở trạm canvas (máy chạy Dino, xe đạp Flappy): chỉ vẽ khi Píp theo mình, mọi phản ứng vẽ không lỗi / không NaN ----
{
  let calls = 0, bad = 0; const fake = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : (...args) => { calls++; if (args.some((v) => typeof v === 'number' && !Number.isFinite(v))) bad++; }), set: () => true });
  const q = { sets: [6], need: 5, name: 'thử', mode: 'run', per: [3] }, o = { hard: 1, sfx() {}, say() {}, fx() {}, warn() {}, ev() {} };
  const er = withPip2D(dinoMake(q, o), (e, w) => ({ x: w - 24, y: 30, s: 9 })); er.step(0.5);
  globalThis.__bipMine = false; calls = 0; er.lane(fake, 440, 250); const base = calls;
  globalThis.__bipMine = true; calls = 0; er.lane(fake, 440, 250); ok(calls > base + 10, `máy chạy: Píp 2D chỉ vẽ khi Píp theo mình (${base} → ${calls} lệnh vẽ)`);
  const eb = withPip2D(flapMake({ name: 'thử', pipes: 15 }, o), (e, w, h) => ({ x: BX - 80, y: Math.max(60, e.y - 70), s: 22, scale: h / H0 })); eb.step?.(1 / 60);
  let threw = false;
  try { for (const r of ['flap', 'flip', 'sad', 'cover', 'loop', 'pat', null, 'lạ']) { globalThis.__bipCheer = r ? { r, at: performance.now() - 200 } : null; eb.lane(fake, 440, 250); er.lane(fake, 440, 250); drawPip2D(fake, 10, 10, 8, 1.5); } } catch (err) { threw = err; }
  ok(!threw && bad === 0, `xe đạp Flappy + máy chạy: mọi phản ứng Píp 2D vẽ không lỗi, không NaN${threw ? ` (${threw.message})` : ''}`);
  globalThis.__bipStill = true; globalThis.__bipCheer = { r: 'flip', at: performance.now() }; calls = 0; drawPip2D(fake, 10, 10, 8, 0); ok(calls > 0, 'máy yếu: Píp 2D vẫn bay, bỏ phản ứng'); globalThis.__bipStill = false; globalThis.__bipMine = false;
  const run = readFileSync(new URL('../src/gym/st/run.js', import.meta.url), 'utf8'), bike = readFileSync(new URL('../src/gym/st/bike.js', import.meta.url), 'utf8');
  ok(/withPip2D\(dinoMake/.test(run) && /withPip2D\(flapMake/.test(bike), 'st/run.js + st/bike.js bọc bộ máy bằng withPip2D');
}
// ---- Kho câu PT tip_box: đúng boxing một hàng phím (không còn "mũi tên") ----
ok(!/mũi tên/i.test(PT.tip_box) && /W A S D/.test(PT.tip_box) && /H jab, J móc, K đá/.test(PT.tip_box) && /Space/.test(PT.tip_box), 'tip_box: W A S D · H J K · Space, không còn "mũi tên"');
console.log(`${fail ? '✗' : '✓'} check-pip: ${pass} đạt, ${fail} lỗi`);
process.exit(fail ? 1 : 0);
