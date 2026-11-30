// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Vườn Pet: mèo và chó dựng hoàn toàn bằng code (không dùng mô hình / ảnh có sẵn). Một khung 4 chân chung, mỗi kiểu một bộ tham số STYLES:
// mèo 😎 Ngầu (Maine Coon "Sẹo", bước B0 đã duyệt), 🥰 Dễ thương (Scottish Fold "Mochi"), 🤪 Ngố hài (Sphynx "Nhăn");
// chó 😎 Phú Quốc "Vện", 🥰 Corgi "Bánh Mì", 🤪 Pug "Mặt Xệ" (đầu có mõm dài: dogFace / dogEar; species, kind trong STYLES).
// Phần dưới mô tả kiểu Ngầu; các kiểu khác đổi tỉ lệ, mắt, tai, miệng, kiểu lông, màu và hoạt ảnh nhàn rỗi (xem STYLES).
// - Thân ghép từ các khối cong (ellipsoid, capsule), tô màu theo bản vằn vẽ trên canvas 256² (trắng xám vằn, bụng trắng).
// - Lông: lớp vỏ lông (fur shells, instanced) làm thân / đuôi / chân / sọ tròn mịn; lọn lông mềm (3 mảnh alpha quanh trục lọn,
//   mép mờ bằng alpha-to-coverage) chỉ ở viền dáng: bờm ngực – cổ ôm cằm, diềm bụng, "quần" đùi sau, khoeo, má xù, đuôi chổi.
// - Viền sáng lạnh phía trăng (rim light theo hướng uRimDir) chèn vào shader chuẩn; đuôi vẫy bằng shader (aT = vị trí dọc đuôi).
// - Mặt: mõm nhỏ, miệng chữ Y ngược, má bầu; mắt xanh lá tròng gradient + con ngươi dọc, mí trên hơi sụp; sẹo nhạt màu chéo
//   qua lông mày – mí – mắt trái; tai lynx có chùm lông chóp. Hoa đỏ cài đầu (điểm gắn "đầu"); 4 điểm gắn head / face / neck / back.
// Mèo quay mặt +z, gốc toạ độ ở mặt đất giữa thân, đơn vị mét (đứng cao ~0,6 m tới đỉnh tai).
import { Bone, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, DataTexture, DoubleSide, Euler, ExtrudeGeometry, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Quaternion, RedFormat, RepeatWrapping, SRGBColorSpace, Shape, Skeleton, SkinnedMesh, SphereGeometry, TorusGeometry, TubeGeometry, Uint16BufferAttribute, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new Vector3(x, y, z);
// Số ngẫu nhiên có seed để mèo nào cũng mọc lông giống nhau (không đổi mỗi lần tải).
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rr = (a, b) => a + (b - a) * rnd();

// ---------- Các kiểu (thiết kế mục b; mèo 3 kiểu, chó 3 kiểu): mọi số riêng của kiểu nằm ở đây ----------
// head: phóng đầu quanh cổ · legK: tỉ lệ chân (< 1 chân ngắn, thân hạ thấp) · lenK: tỉ lệ nửa sau thân · girth: bề ngang thân
// skull / muzzle: bán kính hộp sọ / mõm · fur: 'long' lọn dài xù, 'short' ngắn bông (ít lọn), 'none' trụi (da) · shell: độ dày vỏ lông
// pat: bản màu canvas (nền, vằn, bụng, lốm đốm) · eye: cỡ / dáng / vị trí / màu tròng (tuyến tính) / con ngươi (slit: rộng khe; round: bán kính)
// / lệch từng mắt (sizes, offs: lệch tâm con ngươi để nhìn hai hướng) / đốm sáng · ear: 'lynx' | 'fold' | 'bat' · mouth: 'y' | 'w'
// tail: điểm đường cong + bán kính gốc / ngọn · sock: 4 điểm gắn đồ (toạ độ trước khi co chân) · idle: hoạt ảnh nhàn rỗi · blink: giây.
export const STYLES = {
  ngau: {
    name: 'Sẹo', breed: 'mainecoon', head: 1.27, legK: 1, lenK: 1, girth: 1, skull: [0.105, 0.095, 0.1], muzzle: [0.062, 0.04, 0.05], fur: 'long', shell: 0.03,
    pat: { base: '#e9ecef', stripe: '138,143,153', sa: [0.7, 0.95], belly: '246,248,250', speck: '96,102,112' }, white: '#f4f6f8', peach: '#efe2de',
    eye: { sc: [1.2, 0.74, 0.38], x: 0.043, y: 0.548, z: 0.379, tilt: 0.12, yaw: 0.3, slit: 0.1, round: 0,
      iris: [[0.69, 0.56, 0.05], [0.08, 0.42, 0.04], [0.012, 0.07, 0.012]], lid: true, glints: [[-0.006, 0.003, 0.0034]] },
    ear: 'lynx', mouth: 'y', scar: true, flower: true, whiskers: 4,
    tail: { pts: [[0, 0.38, -0.34], [0, 0.36, -0.5], [0.01, 0.29, -0.64], [0.03, 0.22, -0.78], [0.05, 0.19, -0.92]], r: [0.032, 0.026] },
    sock: { head: [0.075, 0.625, 0.31], face: [0, 0.545, 0.4], neck: [0, 0.45, 0.27], back: [0, 0.49, -0.05] }, idle: ['yawn', 'lick'], blink: 0.14,
  },
  cute: {
    name: 'Mochi', breed: 'fold', head: 1.55, legK: 0.62, lenK: 0.72, girth: 1.22, skull: [0.113, 0.1, 0.098], muzzle: [0.048, 0.03, 0.04], fur: 'short', shell: 0.024, shells: 12, puffs: true,
    pat: { base: '#f1e1c4', stripe: '214,184,140', sa: [0.2, 0.35], belly: '251,245,236', speck: '190,160,120' }, white: '#fbf6ee', peach: '#f7dcd5',
    eye: { sc: [1.2, 1.2, 0.46], x: 0.046, y: 0.538, z: 0.383, yaw: 0.3, round: 0.44,
      iris: [[1, 0.6, 0.12], [0.62, 0.22, 0.02], [0.16, 0.05, 0.01]], depth: true, glints: [[-0.008, 0.008, 0.0048], [0.007, -0.006, 0.0026]] },
    ear: 'fold', mouth: 'w', blush: true, whiskers: 3,
    tail: { pts: [[0, 0.38, -0.32], [0, 0.4, -0.45], [0.02, 0.46, -0.53], [0.05, 0.5, -0.55]], r: [0.034, 0.03] },
    sock: { head: [0.05, 0.645, 0.3], face: [0, 0.53, 0.405], neck: [0, 0.45, 0.26], back: [0, 0.49, -0.04] }, idle: ['tilt', 'bounce'], blink: 0.32,
  },
  goofy: {
    name: 'Nhăn', breed: 'sphynx', head: 1.32, legK: 1.06, lenK: 1, girth: 0.84, skull: [0.097, 0.1, 0.098], muzzle: [0.058, 0.04, 0.05], fur: 'none', shell: 0,
    pat: { base: '#e6b2a4', belly: '240,198,186', speck: '196,128,120' }, white: '#efc6ba', peach: '#e9a89c',
    eye: { sc: [1.05, 1.05, 0.75], x: 0.047, y: 0.552, z: 0.372, yaw: 0.38, sizes: [1.28, 0.82], offs: [[-0.3, 0.12], [0.32, -0.1]], round: 0.24,
      iris: [[0.78, 0.74, 0.16], [0.36, 0.44, 0.05], [0.1, 0.12, 0.02]], glints: [[-0.006, 0.006, 0.0032]] },
    ear: 'bat', mouth: 'y', tooth: true, nose: 1.4, wrinkle: true, sweater: true, whiskers: 2,
    tail: { pts: [[0, 0.38, -0.34], [0, 0.35, -0.5], [0.02, 0.27, -0.62], [0.05, 0.22, -0.74], [0.09, 0.22, -0.84]], r: [0.016, 0.005] },
    sock: { head: [0.05, 0.665, 0.28], face: [0, 0.55, 0.395], neck: [0, 0.46, 0.26], back: [0, 0.5, -0.05] }, idle: ['tongue', 'wink', 'sneeze', 'trip'], blink: 0.2,
  },
  // ---- Chó: cùng khung 4 chân, đầu có mõm dài (dog) thay mõm mèo. chestK / torsoK / hipK: hệ số bán kính ngực / eo / mông.
  // dog: snout dài mõm · mw / mh bề ngang / cao mõm · y độ cao mõm · snoutCol + snoutK màu mõm · blaze vệt trắng giữa trán · lowWhite
  // mặt dưới trắng từ độ cao này · bib ngực trắng · pants "quần" lông mông · sockH chân trắng tới độ cao này · eyeMask quầng đen quanh mắt
  // earCol màu tai · jowl độ xệ má · ridge xoáy lông dọc lưng · tongueOut lưỡi thè · mouth 'line' | 'smile' · ear: dáng tai.
  // wagK / wagHz: biên độ / nhịp vẫy đuôi (chó vẫy to và nhanh hơn mèo).
  phuquoc: {
    name: 'Vện', breed: 'phuquoc', head: 1.3, legK: 1.3, lenK: 0.94, girth: 0.96, legW: 0.8, pawK: 0.8, headUp: 0.07, headFwd: 0.035, chestK: [1.06, 1.12, 1.05], torsoK: [0.94, 0.8, 1], hipK: [0.95, 0.9, 1],
    skull: [0.078, 0.074, 0.104], fur: 'smooth', shell: 0.01, shells: 6,
    pat: { base: '#bd6a35', stripe: '96,44,20', sa: [0.06, 0.12], belly: '189,106,53', speck: '110,56,26', ridge: { c: '120,56,26', w: 7, a: 0.5 } }, white: '#d9a878', peach: '#9a5a38',
    dog: { snout: 0.09, mw: 0.031, mh: 0.031, y: 0.494, jowl: 0.85, snoutCol: '#5a3424', snoutK: 0.4, ridge: true, bib: 0.55, sockH: 0.05, mouth: 'smile', ear: { type: 'prick', r: 0.035, h: 0.09, x: 0.047, y: 0.63, z: 0.262, tz: 0.34, tx: 0.1, flat: 0.42, inner: '#c98a6e' } },
    eye: { sc: [1.12, 0.86, 0.45], x: 0.041, y: 0.55, z: 0.366, tilt: -0.05, yaw: 0.34, sizes: [0.99, 0.99], round: 0.34,
      iris: [[0.82, 0.52, 0.14], [0.44, 0.22, 0.04], [0.1, 0.04, 0.008]], depth: true, glints: [[-0.007, 0.007, 0.0042], [0.006, -0.005, 0.0022]] },
    wagK: 1.1, wagHz: 1.8,
    tail: { pts: [[0, 0.38, -0.34], [0, 0.44, -0.45], [0.01, 0.53, -0.52], [0.03, 0.62, -0.5], [0.05, 0.66, -0.44]], r: [0.026, 0.009] },
    sock: { head: [0, 0.615, 0.29], face: [0, 0.55, 0.38], neck: [0, 0.45, 0.25] }, idle: ['alert', 'pant'], blink: 0.14,
  },
  corgi: {
    name: 'Bánh Mì', breed: 'corgi', head: 1.58, legK: 0.5, lenK: 1.28, girth: 1.12, chestK: [1.05, 1.05, 1.08], torsoK: [1, 0.98, 1.08], hipK: [1.2, 1.12, 1.24], headUp: 0.015,
    skull: [0.1, 0.09, 0.094], fur: 'short', shell: 0.022, shells: 10,
    pat: { base: '#d98a42', belly: '217,138,66', speck: '150,80,30', ridge: { c: '176,98,42', w: 46, a: 0.55 } }, white: '#f8f2ea', peach: '#f4e4d6',
    dog: { snout: 0.062, mw: 0.04, mh: 0.032, y: 0.49, nose: 1.05, snoutK: 1, blaze: true, lowWhite: 0.512, bib: true, pants: true, sockH: 0.3, mouth: 'smile',
      ear: { type: 'blunt', r: 0.054, h: 0.094, x: 0.068, y: 0.634, z: 0.27, tz: 0.62, tx: 0.14, flat: 0.36, inner: '#e9b3a8' } },
    eye: { sc: [1.15, 1.15, 0.5], x: 0.046, y: 0.545, z: 0.365, yaw: 0.3, round: 0.42,
      iris: [[0.56, 0.3, 0.08], [0.24, 0.1, 0.02], [0.06, 0.02, 0.005]], depth: true, glints: [[-0.008, 0.008, 0.0046], [0.007, -0.006, 0.0024]] },
    wagK: 2.2, wagHz: 4.5,
    tail: { pts: [[0, 0.4, -0.36], [0, 0.43, -0.41], [0, 0.44, -0.44]], r: [0.042, 0.032] },
    sock: { head: [0, 0.625, 0.3], face: [0, 0.545, 0.39] }, idle: ['wiggle', 'tilt', 'bounce'], blink: 0.3,
  },
  pug: {
    name: 'Mặt Xệ', breed: 'pug', head: 1.38, legK: 0.8, lenK: 0.84, girth: 1.26, chestK: [1.1, 1.05, 1], torsoK: [1.04, 1.06, 1], hipK: [1, 1, 0.95],
    skull: [0.106, 0.098, 0.092], fur: 'smooth', shell: 0.009, shells: 6,
    pat: { base: '#d8b98b', belly: '216,185,139', speck: '150,118,80', ridge: { c: '96,76,56', w: 8, a: 0.45 } }, white: '#e9d5b1', peach: '#2b2321',
    dog: { snout: 0.024, mw: 0.05, mh: 0.036, y: 0.498, nose: 1.2, snoutCol: '#241e1c', snoutK: 1, eyeMask: 0.036, earCol: '#241e1c', jowl: 1.35, droop: true, rolls: 2, folds: 3, tongueOut: true, mouth: 'line',
      ear: { type: 'button' } },
    eye: { sc: [1.1, 1.1, 1.05], x: 0.053, y: 0.552, z: 0.36, yaw: 0.5, sizes: [1.62, 0.96], offs: [[-0.42, 0.16], [0.44, -0.14]], round: 0.2, sclera: 0.36,
      iris: [[0.3, 0.17, 0.05], [0.14, 0.07, 0.02], [0.93, 0.9, 0.84]], glints: [[-0.007, 0.007, 0.0038]] },
    wrinkle: 'pug', wagK: 0.35, wagHz: 2.4,
    tail: { pts: [[0, 0.41, -0.33], [0, 0.49, -0.38], [0.025, 0.55, -0.35], [0.055, 0.53, -0.29], [0.05, 0.48, -0.29], [0.03, 0.495, -0.335]], r: [0.03, 0.014] },
    sock: { head: [0, 0.64, 0.29], face: [0, 0.56, 0.39], neck: [0, 0.46, 0.25] }, idle: ['wheeze', 'sneeze', 'nosey', 'flop'], blink: 0.22,
  },
  // ---- Heo: cùng khung 4 chân và đầu kiểu chó (species 'pig', dog.pig: mõm ngắn kết thúc bằng đĩa mũi 2 lỗ thay mũi chó). dog.disc: bán kính đĩa mũi
  // · discCol màu đĩa · tusk nanh · teeth răng hô · ridgeK độ to dải lông gáy; ear 'flap': tai cụp mềm (w ngang, l dài, rx gập ra trước, rz xoè ra ngoài).
  boar: {
    name: 'Nanh', breed: 'boar', head: 1.25, legK: 0.8, lenK: 0.95, girth: 1.1, chestK: [1.12, 1.12, 1.1], torsoK: [1.04, 1, 1], skull: [0.09, 0.085, 0.1], fur: 'smooth', shell: 0.012, shells: 6,
    pat: { base: '#9a6e46', stripe: '62,38,22', sa: [0.55, 0.8], belly: '196,160,120', speck: '70,44,26', ridge: { c: '44,26,14', w: 14, a: 0.9 } }, white: '#c9a678', peach: '#5a4034',
    dog: { pig: true, snout: 0.06, mw: 0.036, mh: 0.034, y: 0.492, jowl: 0.9, snoutCol: '#4a3228', snoutK: 0.9, disc: 0.036, discCol: '#6a4c40', tusk: true, ridge: true, ridgeK: 2.2, mouth: 'line',
      ear: { type: 'prick', r: 0.034, h: 0.07, x: 0.06, y: 0.64, z: 0.26, tz: 0.5, tx: 0.2, flat: 0.5, inner: '#8a6a58' } },
    eye: { sc: [1, 0.9, 0.5], x: 0.047, y: 0.553, z: 0.36, tilt: -0.1, yaw: 0.38, sizes: [1.15, 1.15], round: 0.36,
      iris: [[0.7, 0.42, 0.1], [0.26, 0.13, 0.03], [0.05, 0.03, 0.01]], depth: true, glints: [[-0.005, 0.005, 0.003]] },
    wagK: 0.3, wagHz: 1.5,
    tail: { pts: [[0, 0.4, -0.34], [0, 0.46, -0.4], [0.02, 0.5, -0.4]], r: [0.014, 0.008] },
    sock: { head: [0, 0.625, 0.29], face: [0, 0.55, 0.38], neck: [0, 0.45, 0.25] }, idle: ['alert', 'snort'], blink: 0.2,
  },
  minipig: {
    name: 'Hồng Hồng', breed: 'minipig', head: 1.58, legK: 0.6, lenK: 0.8, girth: 1.2, chestK: [1.08, 1.08, 1.04], hipK: [1.12, 1.1, 1.1], skull: [0.1, 0.092, 0.094], fur: 'smooth', shell: 0.012, shells: 6, puffs: true, blush: true,
    pat: { base: '#f5b3c0', belly: '250,205,215', speck: '230,150,170' }, white: '#fad0d9', peach: '#f09ab0',
    dog: { pig: true, snout: 0.034, mw: 0.034, mh: 0.032, y: 0.488, disc: 0.04, discCol: '#f08aa2', snoutCol: '#f4a0b4', snoutK: 0.6, mouth: 'line',
      ear: { type: 'flap', w: 0.05, l: 0.05, x: 0.058, y: 0.648, z: 0.27, rx: 0.9, rz: 0.55 } },
    eye: { sc: [1.15, 1.15, 0.5], x: 0.047, y: 0.54, z: 0.365, yaw: 0.3, round: 0.42,
      iris: [[0.4, 0.2, 0.06], [0.16, 0.07, 0.02], [0.04, 0.02, 0.005]], depth: true, glints: [[-0.008, 0.008, 0.0046], [0.007, -0.006, 0.0024]] },
    wagK: 0.6, wagHz: 2.4,
    tail: { pts: [[0, 0.4, -0.33], [0, 0.45, -0.37], [0.025, 0.48, -0.35], [0.04, 0.46, -0.31], [0.02, 0.44, -0.31]], r: [0.016, 0.008] },
    sock: { head: [0, 0.645, 0.3], face: [0, 0.54, 0.39] }, idle: ['bounce', 'tilt', 'snort'], blink: 0.32,
  },
  meishan: {
    name: 'Ục Ịch', breed: 'meishan', head: 1.35, legK: 0.42, lenK: 0.85, girth: 1.3, chestK: [1.1, 1.15, 1.05], torsoK: [1.1, 1.3, 1.05], hipK: [1.05, 1.1, 1], skull: [0.1, 0.09, 0.092], fur: 'smooth', shell: 0.009, shells: 6,
    pat: { base: '#524a4c', belly: '84,76,78', speck: '120,112,114' }, white: '#675e60', peach: '#2a2426',
    dog: { pig: true, snout: 0.05, mw: 0.042, mh: 0.036, y: 0.486, jowl: 1.25, disc: 0.046, discCol: '#c9808a', snoutCol: '#2a2426', snoutK: 0.5, teeth: true, mouth: 'line',
      ear: { type: 'flap', w: 0.062, l: 0.075, x: 0.07, y: 0.642, z: 0.27, rx: 0.7, rz: 0.95 } },
    eye: { sc: [1.1, 0.6, 0.5], x: 0.05, y: 0.548, z: 0.36, tilt: 0.14, yaw: 0.4, sizes: [1.05, 0.88], round: 0.4,
      iris: [[0.45, 0.28, 0.1], [0.18, 0.1, 0.03], [0.03, 0.02, 0.01]], lid: true, lidCol: '#3a3436', glints: [[-0.006, 0.004, 0.003]] },
    wagK: 0.4, wagHz: 1.6,
    tail: { pts: [[0, 0.4, -0.32], [0, 0.44, -0.36], [0.025, 0.47, -0.34], [0.04, 0.45, -0.3], [0.02, 0.43, -0.3]], r: [0.018, 0.009] },
    sock: { head: [0, 0.64, 0.29], face: [0, 0.55, 0.39], neck: [0, 0.46, 0.25] }, idle: ['snore', 'snort', 'flop'], blink: 0.4,
  },
  // ---- Rắn: không có khung chân. Thân là một ống mềm SkinnedMesh dọc đường cong `path` (đuôi → đầu, mỗi 16 xương một điểm; tư thế nghỉ
  // chính là đường cong này), đầu là khối riêng gắn xương cuối. r: bán kính thân (giữa) · neck: tỉ lệ bán kính cổ so với giữa thân · skull: bán kính sọ
  // [ngang, cao, dài] · pat: kiểu vảy ('bands' khoanh, 'blotch' đốm lưng, 'spots' đốm rải) và màu · hood: mang xoè (Vương Xà) · tongue: 0 = giấu, > 0 = thè sẵn
  // · wave: biên độ sóng uốn lượn (rad) · headRot: [cúi, quay] của đầu ở tư thế nghỉ.
  cobra: {
    name: 'Vương Xà', breed: 'kingcobra', r: 0.04, neck: 0.8, skull: [0.034, 0.026, 0.05], head: 1.35, hood: true, tongue: 0, wave: 0.045, headRot: [0.2, 0],
    path: [[-0.45, 0.02, -0.85], [-0.3, 0.025, -0.7], [-0.1, 0.03, -0.52], [0.15, 0.036, -0.4], [0.3, 0.04, -0.2], [0.2, 0.042, 0], [0.03, 0.05, 0.08], [-0.02, 0.12, 0.18], [-0.02, 0.26, 0.24], [-0.02, 0.4, 0.25], [-0.01, 0.5, 0.25]],
    pat: { type: 'bands', base: '#4a3828', band: '#e2c67c', belly: '#eadcae', head: '#5a4632' },
    eye: { sc: [1, 1, 0.6], x: 0.03, y: 0.006, z: 0.016, yaw: 1.1, sizes: [0.62, 0.62], slit: 0.16, round: 0, side: true,
      iris: [[1, 0.78, 0.12], [0.8, 0.46, 0.04], [0.14, 0.07, 0.01]], glints: [[-0.004, 0.005, 0.003]] },
    sock: { head: [0, 0.03, 0], face: [0, 0, 0.06], neck: [0, 0.3, 0.2], back: [0, 0.05, -0.4] }, idle: ['sway', 'hood', 'tongue'], blink: 0.25,
  },
  python: {
    name: 'Bé Nút', breed: 'ballpython', r: 0.048, neck: 0.92, skull: [0.052, 0.046, 0.055], head: 1.3, tongue: 0, wave: 0.02, headRot: [-0.12, 0],
    path: [...Array.from({ length: 16 }, (_, i) => { const a = 0.4 + i * 0.5, r = 0.2 - i * 0.008; return [Math.cos(a) * r, 0.05 + i * 0.004, Math.sin(a) * r]; }), [0, 0.1, 0.02], [0, 0.17, 0.06], [0, 0.22, 0.1]],
    pat: { type: 'blotch', base: '#f1dfbf', band: '#b97a3c', belly: '#fbf3e4', head: '#f5e6c9' },
    eye: { sc: [1, 1, 0.6], x: 0.032, y: 0.016, z: 0.04, yaw: 0.32, sizes: [1.35, 1.35], round: 0.45, side: true,
      iris: [[0.45, 0.24, 0.07], [0.2, 0.09, 0.02], [0.05, 0.02, 0.005]], depth: true, glints: [[-0.007, 0.007, 0.0045], [0.006, -0.005, 0.0024]] },
    cheeks: true, sock: { head: [0, 0.04, 0], face: [0, 0, 0.06], neck: [0, 0.12, 0.05], back: [0, 0.07, -0.1] }, idle: ['peek', 'tongue', 'sway'], blink: 0.34,
  },
  hech: {
    name: 'Hếch', breed: 'hognose', r: 0.04, neck: 0.85, skull: [0.042, 0.034, 0.05], head: 1.4, tongue: 1, wave: 0.05, headRot: [-0.1, 0.15], upturn: true,
    path: [[0.35, 0.025, -0.7], [0.2, 0.03, -0.55], [-0.1, 0.035, -0.4], [-0.3, 0.038, -0.2], [-0.15, 0.04, 0], [0.15, 0.045, 0.12], [0.22, 0.06, 0.28], [0.12, 0.12, 0.4], [0.03, 0.2, 0.47]],
    pat: { type: 'spots', base: '#9ba1a7', band: '#e58a3a', belly: '#dde0e2', head: '#a8aeb4' },
    eye: { sc: [1, 1, 0.6], x: 0.028, y: 0.018, z: 0.03, yaw: 0.45, sizes: [1.35, 0.85], offs: [[-0.3, 0.1], [0.3, -0.1]], round: 0.3, sclera: 0.42, side: true,
      iris: [[0.5, 0.3, 0.08], [0.22, 0.12, 0.03], [0.93, 0.9, 0.84]], glints: [[-0.006, 0.006, 0.0036]] },
    sock: { head: [0, 0.04, 0], face: [0, 0, 0.06], neck: [0, 0.12, 0.3], back: [0, 0.05, -0.2] }, idle: ['playdead', 'tongue', 'sway'], blink: 0.26,
  },
  // ---- Ngỗng: khung 2 chân riêng (buildGoose / createGoose). body: bán kính thân [ngang, cao, dài], legH: cao chân, breast: ức,
  // neck: điểm cổ (tính từ gốc cổ) + bán kính gốc / ngọn (cổ là SkinnedMesh, mỗi điểm một xương), headR: bán kính đầu,
  // bill: mỏ [dài, ngang, cao], knob: u trán, dewlap: yếm dưới cằm, col: màu từng vùng, plume: lông xoăn bồng (Bông), feather: vân mép lông vũ.
  lion: {
    name: 'Thống Lĩnh', breed: 'lionhead', head: 1.55, legH: 0.2, body: [0.14, 0.125, 0.25], breast: [0.135, 0.145, 0.15],
    neck: { pts: [[0, 0, 0], [0, 0.12, 0.045], [0, 0.24, 0.025], [0, 0.34, 0.055]], r: [0.07, 0.044] }, headR: [0.042, 0.045, 0.058],
    bill: [0.062, 0.024, 0.02], knob: 0.022, dewlap: 0.04, feather: true, fur: 'none', shell: 0,
    col: { back: '#857565', belly: '#e2dbcf', wing: '#6f6152', edge: '#c2b4a2', tip: '#4a3f36', neckBack: '#4f4034', neckFront: '#ece4d8', head: '#8d7e70', leg: '#f39237', bill: '#4a403a', knob: '#5a4c42' },
    white: '#e2dbcf', peach: '#8d7e70',
    eye: { side: true, sc: [1, 0.9, 0.6], x: 0.034, y: 0.012, z: 0.016, tilt: -0.1, yaw: 0.7, sizes: [0.8, 0.8], round: 0.42,
      iris: [[0.4, 0.22, 0.08], [0.2, 0.1, 0.03], [0.05, 0.03, 0.01]], lid: true, lidCol: '#8d7e70', glints: [[-0.004, 0.005, 0.0028]] },
    wagK: 0.6, wagHz: 2.6, sock: { head: [0, 0.05, 0.0], face: [0, 0.012, 0.06], neck: [0, 0.16, 0.0], back: [0, 0.44, -0.06] }, idle: ['patrol', 'honk', 'flap'], blink: 0.16,
  },
  plume: {
    name: 'Bông', breed: 'sebastopol', head: 1.75, legH: 0.11, body: [0.15, 0.14, 0.21], breast: [0.135, 0.13, 0.13],
    neck: { pts: [[0, 0, 0], [0, 0.08, 0.03], [0, 0.16, 0.03], [0, 0.22, 0.05]], r: [0.062, 0.046] }, headR: [0.042, 0.044, 0.052],
    bill: [0.04, 0.022, 0.018], knob: 0, dewlap: 0, feather: false, fur: 'curl', shell: 0.02, shells: 10, plume: true,
    col: { back: '#f3ead8', belly: '#fbf6ec', wing: '#efe3cc', edge: '#fffaf0', tip: '#e6d6b8', neckBack: '#f3ead8', neckFront: '#fbf6ec', head: '#f6eedf', leg: '#f59a3c', bill: '#f59a3c', knob: '#f59a3c' },
    white: '#fbf6ec', peach: '#f6eedf',
    eye: { side: true, sc: [1, 1, 0.7], x: 0.032, y: 0.01, z: 0.02, yaw: 0.6, sizes: [0.72, 0.72], round: 0.4,
      iris: [[0.5, 0.74, 0.98], [0.14, 0.38, 0.74], [0.03, 0.08, 0.2]], depth: true, glints: [[-0.006, 0.006, 0.0036], [0.005, -0.005, 0.002]] },
    wagK: 0.8, wagHz: 3, sock: { head: [0, 0.046, 0.0], face: [0, 0.012, 0.05], neck: [0, 0.1, 0.0], back: [0, 0.4, -0.05] }, idle: ['fluff', 'tilt', 'bounce'], blink: 0.32,
  },
  crane: {
    name: 'Cổ Cò', breed: 'chinese', head: 1.4, legH: 0.22, body: [0.13, 0.12, 0.23], breast: [0.12, 0.12, 0.13],
    neck: { pts: [[0, 0, 0], [0.022, 0.13, 0.075], [-0.026, 0.27, 0.0], [0.024, 0.4, 0.075], [0, 0.5, 0.035]], r: [0.06, 0.036] }, headR: [0.038, 0.04, 0.055],
    bill: [0.1, 0.03, 0.028], knob: 0.018, dewlap: 0, feather: true, fur: 'none', shell: 0,
    col: { back: '#f1efea', belly: '#fbfaf7', wing: '#e9e6df', edge: '#ffffff', tip: '#d4cfc6', neckBack: '#f3f1ec', neckFront: '#f8f6f2', head: '#f6f4ef', leg: '#f27a1a', bill: '#f27a1a', knob: '#e2600c' },
    white: '#fbfaf7', peach: '#f6f4ef',
    eye: { side: true, sc: [1, 0.85, 0.6], x: 0.031, y: 0.012, z: 0.014, tilt: -0.38, yaw: 0.8, sizes: [0.9, 0.62], offs: [[0.15, 0.05], [-0.1, 0]], round: 0.34,
      iris: [[0.62, 0.8, 0.92], [0.3, 0.5, 0.7], [0.08, 0.14, 0.22]], lid: true, lidCol: '#f4f2ee', glints: [[-0.004, 0.004, 0.0026]] },
    wagK: 1, wagHz: 3.2, wobble: true, sock: { head: [0, 0.044, 0.0], face: [0, 0.01, 0.06], neck: [0, 0.25, 0.0], back: [0, 0.45, -0.06] }, idle: ['hiss', 'honk', 'flap'], blink: 0.2,
  },
};
// Loài và kiểu của từng bộ tham số; mặc định chung cho mắt và điểm gắn cổ / lưng của chó, heo (bộ tham số chỉ ghi chỗ khác).
const KIND3 = ['ngau', 'cute', 'goofy'], SOCK4 = { neck: [0, 0.45, 0.26], back: [0, 0.5, -0.05] };
for (const [sp, ks] of Object.entries({ cat: KIND3, dog: ['phuquoc', 'corgi', 'pug'], pig: ['boar', 'minipig', 'meishan'], snake: ['cobra', 'python', 'hech'], goose: ['lion', 'plume', 'crane'] })) {
  ks.forEach((k, i) => { const st = STYLES[k]; Object.assign(st, { species: sp, kind: KIND3[i] }); st.eye = { tilt: 0, sizes: [1, 1], offs: [[0, 0], [0, 0]], ...st.eye }; if (sp === 'dog' || sp === 'pig') st.sock = { ...SOCK4, ...st.sock }; });
}

let S = STYLES.ngau; // kiểu đang dựng (buildParts đặt)

// ---------- Bản màu (canvas 256²): u = vòng quanh thân, v = dọc thân từ đầu (0) tới đuôi (1) ----------
// Kiểu Ngầu: nền trắng bạc, vằn tabby xám lạnh uốn lượn chạy vòng quanh thân, mép mềm (blur), đứt quãng ở bụng.
const PATS = {};
let PAT;
function pattern(P) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = P.base; g.fillRect(0, 0, 256, 256);
  if (P.stripe) {
    g.filter = 'blur(1.6px)';
    for (let i = 0; i < 16; i++) {
      const v0 = 14 + i * 15 + rr(-4, 4), th = rr(4, 8);
      g.fillStyle = `rgba(${P.stripe},${rr(...P.sa).toFixed(2)})`;
      g.beginPath();
      for (let u = 0; u <= 256; u += 8) g.lineTo(u, v0 + Math.sin(u * 0.05 + i) * 5);
      for (let u = 256; u >= 0; u -= 8) g.lineTo(u, v0 + th + Math.sin(u * 0.05 + i) * 5 + Math.sin(u * 0.13) * 2);
      g.fill();
    }
    g.filter = 'none';
  }
  // Bụng (u quanh 0,5) và ngực sáng hơn: phủ mờ dần.
  const belly = g.createLinearGradient(0, 0, 256, 0);
  belly.addColorStop(0.3, `rgba(${P.belly},0)`); belly.addColorStop(0.5, `rgba(${P.belly},0.95)`); belly.addColorStop(0.7, `rgba(${P.belly},0)`);
  g.fillStyle = belly; g.fillRect(0, 0, 256, 256);
  if (P.ridge) { // chó: dải sống lưng (u = 0,5 là đỉnh lưng) đậm hơn, mép mờ
    const R = P.ridge, gr = g.createLinearGradient(128 - R.w, 0, 128 + R.w, 0);
    gr.addColorStop(0, `rgba(${R.c},0)`); gr.addColorStop(0.5, `rgba(${R.c},${R.a})`); gr.addColorStop(1, `rgba(${R.c},0)`);
    g.fillStyle = gr; g.fillRect(128 - R.w, 0, 2 * R.w, 256);
  }
  // Lốm đốm cho lông / da không phẳng màu.
  for (let i = 0; i < 1400; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.18)' : `rgba(${P.speck},0.12)`; g.fillRect(rnd() * 256, rnd() * 256, 2, 2); }
  return g.getImageData(0, 0, 256, 256).data;
}
const sample = (u, v) => {
  const x = Math.min(255, Math.max(0, Math.floor(((u % 1) + 1) % 1 * 256))), y = Math.min(255, Math.max(0, Math.floor(v * 255)));
  const k = (y * 256 + x) * 4;
  return new Color(PAT[k] / 255, PAT[k + 1] / 255, PAT[k + 2] / 255).convertSRGBToLinear();
};
// new Color('#hex') đã tự đổi sang không gian tuyến tính (r152+), không gọi convertSRGBToLinear thêm.
let WHITE, PEACH; // màu bụng / bàn chân và màu mõm của kiểu đang dựng
const TUFT = new Color('#3d3734'); // chùm lông chóp tai: xám nâu (tối hơn vằn vì trăng sau lưng rọi sáng chóp tai), không trắng
const CREAM = new Color('#f2ebe3'); // lông tơ trong tai
// Màu lông tại điểm p (pháp tuyến n) theo vùng: thân/đuôi lấy vằn, bụng – ngực – chân dưới – mõm trắng.
let SNOUT, EARC, SNOUT_Z = 0.34; // chó: màu mõm, màu tai, z gốc mõm (toạ độ đầu)
let GC = {}; // ngỗng: màu từng vùng (Color) của kiểu đang dựng
function furColor(p, n, part) {
  const D = S.dog, sm = smoothstep;
  if (S.species === 'goose') { // ngỗng: lưng → bụng nhạt dần, cổ trước nhạt / sau đậm, cánh có dải mép lông sáng
    if (part === 'body') return GC.belly.clone().lerp(GC.back, sm(n.y, -0.35, 0.45));
    if (part === 'wing') return GC.wing.clone().lerp(GC.edge, ((-p.z * 16 + p.y * 5) % 1 + 1) % 1 > 0.72 ? 0.45 : 0);
    if (part === 'neck') return GC.neckFront.clone().lerp(GC.neckBack, sm(-n.z, -0.25, 0.55));
    if (part === 'curl') return GC.back.clone().lerp(GC.edge, rnd() * 0.6);
    return (GC[part] || GC.back).clone();
  }
  if (part === 'paw') return WHITE.clone();
  if (part === 'tuft') return TUFT.clone();
  if (part === 'cream') return CREAM.clone();
  if (part === 'leg') { const c = sample(0.2, 0.15 + (0.3 - p.y) * 2.2); return c.lerp(WHITE, clamp(((D?.sockH ?? 0.12) - p.y) * 8, 0, 1)); }
  if (D && part === 'ear' && EARC) return EARC.clone();
  if (D && (part === 'head' || part === 'ear')) { // mặt chó: lông đầu, mõm đổi màu dần từ gốc mõm, vệt trắng giữa trán, mặt dưới trắng, quầng mắt
    const c = sample(0.25 + p.x * 3, 0.05 + (0.62 - p.y) * 0.8);
    if (D.lowWhite && n.z > -0.3) c.lerp(WHITE, 1 - sm(p.y, D.lowWhite - 0.012, D.lowWhite + 0.004));
    if (D.blaze && n.z > 0.2 && p.y > 0.5 && Math.abs(p.x) < 0.008 + Math.max(0, 0.585 - p.y) * 0.45) c.copy(WHITE);
    if (D.snoutK && part === 'head') c.lerp(SNOUT, sm(p.z, SNOUT_Z - 0.005, SNOUT_Z + 0.02) * D.snoutK);
    if (D.eyeMask && n.z > 0.15) c.lerp(SNOUT, 0.92 * (1 - sm(Math.hypot(Math.abs(p.x) - S.eye.x, (p.y - S.eye.y) * 1.15), D.eyeMask * 0.7, D.eyeMask)));
    return c;
  }
  if (D && part === 'body' && D.bib && p.z > 0.12 && n.y < 0.62) return sample(0.25, 0.2).lerp(WHITE, sm(p.z, 0.12, 0.2) * (D.bib === true ? 1 : D.bib * sm(-n.y, -0.5, 0.3))); // chó: yếm ngực trắng (số: yếm nhạt, sáng dần xuống dưới ngực)
  if (part === 'pants') return WHITE.clone().lerp(sample(0.3, 0.8), 0.25);
  if (part === 'ridge') return sample(0.5, 0.2 + (0.2 - p.z) * 0.8).multiplyScalar(0.86); // dải xoáy lưng: mượt, đậm hơn nền một chút
  if (part === 'head') {
    if (n.z > 0.55 && p.y < 0.53) return PEACH.clone().lerp(WHITE, 0.5); // mõm, má dưới
    const c = sample(0.25 + p.x * 3, 0.05 + (0.62 - p.y) * 0.8);
    return p.y > 0.55 && Math.abs(p.x) < 0.05 ? c.multiplyScalar(0.82) : c.lerp(WHITE, n.z > 0.5 ? 0.08 : 0.25); // trán đậm hơn (chữ "M"), quanh mắt xám vằn
  }
  if (part === 'tail') return sample(0.15 + p.x * 2, 0.55 + p.t * 0.45).lerp(WHITE, 0.15);
  // thân: u theo góc quanh trục dọc (đáy = 0,5), v theo z từ ngực (0,3) tới mông (-0,36)
  const u = Math.atan2(n.x, n.y) / (Math.PI * 2) + 0.5, v = clamp((0.3 - p.z) / 0.7, 0, 1) * 0.6 + 0.2;
  const c = sample(u, v);
  if (part === 'mane' || n.y < -0.45) c.lerp(WHITE, part === 'mane' ? 0.88 : 0.65); // ngực, bờm, bụng trắng
  return c;
}

// ---------- Khối dựng thân ----------
// Mức chi tiết đang dựng: SEG = độ mịn khối cầu; SIMPLE = 0 lọn 3 mảnh × 2 đoạn (gần), 1 = 2 mảnh × 1 đoạn (vừa),
// 2 = 1 mảnh × 1 đoạn, rộng hơn, gốc bớt tối (xa: ít lọn, không có vỏ lông nên phải phủ kín bằng lọn to, không loang).
let SEG = 22, SIMPLE = 0;
function ellipsoid(c, r, seg = SEG) {
  seg = Math.max(8, Math.round(seg * SEG / 22));
  const g = new SphereGeometry(1, seg, Math.round(seg * 0.7));
  g.scale(r.x, r.y, r.z); g.translate(c.x, c.y, c.z);
  return g;
}
// Tô màu đỉnh theo vùng; aT = 0 (không phải đuôi) cho mọi khối thân.
function paint(geo, part, aT = null) {
  const p = geo.attributes.position, n = geo.attributes.normal, col = new Float32Array(p.count * 3), t = new Float32Array(p.count);
  const P = new Vector3(), N = new Vector3();
  for (let i = 0; i < p.count; i++) {
    P.fromBufferAttribute(p, i); N.fromBufferAttribute(n, i);
    P.t = aT ? aT[i] : 0;
    furColor(P, N, part).toArray(col, i * 3);
    t[i] = aT ? aT[i] : 0;
  }
  geo.setAttribute('color', new BufferAttribute(col, 3));
  geo.setAttribute('aT', new BufferAttribute(t, 1));
  if (geo.index) geo = geo.toNonIndexed(); // để gộp được với dải lông (không index)
  return geo;
}
// aT = 0 cho mọi đỉnh (khối không phải đuôi): shader vẫy đuôi bỏ qua.
const zeroT = (g) => g.setAttribute('aT', new BufferAttribute(new Float32Array(g.attributes.position.count), 1));
const colored = (geo, hex) => {
  const c = new Color(hex), n = geo.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(col, i * 3);
  geo.setAttribute('color', new BufferAttribute(col, 3));
  zeroT(geo);
  return geo.index ? geo.toNonIndexed() : geo;
};

// ---------- Dải lông ----------
// Ảnh một lọn lông mềm: khối hình giọt thuôn về ngọn, mép mờ dần (blur), bên trong có vệt sáng tối rất nhẹ cho ra thớ lông,
// không có sợi mảnh tách rời. Trắng, màu lấy từ màu đỉnh. Ngọn chẻ 2–3 nhánh mềm để lọn không thành mũi giáo.
const FUR_TEX = (() => {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  g.filter = 'blur(2.2px)';
  const lock = (x0, w, top, bend, a) => { // một nhánh lọn: gốc rộng ở đáy, ngọn ở `top`
    const gr = g.createLinearGradient(0, 128, 0, top);
    gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(0.6, `rgba(255,255,255,${a * 0.9})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(x0 - w, 130);
    g.quadraticCurveTo(x0 - w * 0.9 + bend * 0.4, 128 - (128 - top) * 0.55, x0 + bend, top);
    g.quadraticCurveTo(x0 + w * 0.9 + bend * 0.4, 128 - (128 - top) * 0.55, x0 + w, 130);
    g.fill();
  };
  lock(32, 27, 10, 0, 1);
  lock(21, 13, 22, -6, 0.9); lock(43, 13, 18, 5, 0.9); lock(32, 10, 4, 1, 0.8);
  g.filter = 'blur(0.8px)'; g.globalCompositeOperation = 'source-atop'; // thớ lông chỉ đổi độ sáng, giữ nguyên alpha của lọn
  for (let i = 0; i < 26; i++) {
    const x0 = rr(8, 56), bend = (32 - x0) * 0.35 + rr(-3, 3);
    g.strokeStyle = rnd() < 0.5 ? 'rgba(150,150,150,0.35)' : 'rgba(255,255,255,0.5)'; g.lineWidth = rr(1.5, 3);
    g.beginPath(); g.moveTo(x0, 128); g.quadraticCurveTo(x0 + bend * 0.3, 70, x0 + bend, rr(10, 40)); g.stroke();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  return t;
})();
// Mọc lông: mỗi mẫu là một LỌN gồm nAx mảnh (3 / 2 / 1 theo SIMPLE) xoay quanh trục lọn (nhìn góc nào cũng thấy lọn tròn), chung gốc giữa và ngọn.
// flow(p, n) -> hướng chải; len(p, n) -> độ dài. skip(p, n) -> bỏ lọn (vd. vệt sẹo). lie: 1 = nằm rạp theo hướng chải, 0 = dựng theo pháp tuyến.
function grow(out, { count, at, flow, len, width = 0.06, part, skip, lie = 0.8, droop = 1 }) {
  const t1 = new Vector3(), d = new Vector3(), up = V(0, 1, 0);
  const nAx = SIMPLE === 2 ? 1 : SIMPLE ? 2 : 3;
  for (let k = 0; k < count; k++) {
    const s = at(k); // { p, n, t? }
    if (!s || (skip && skip(s.p, s.n))) continue;
    s.p.t = s.t || 0; // vị trí dọc đuôi (màu + độ dài chùm đuôi đọc từ p.t)
    const L = len(s.p, s.n) * rr(0.8, 1.2) * (SIMPLE === 2 ? 0.85 : 1), W = (typeof width === 'function' ? width(s.p, s.n) : width) * rr(0.85, 1.2) * (SIMPLE === 2 ? 1.5 : SIMPLE ? 1.15 : 1);
    d.copy(flow(s.p, s.n)).normalize().multiplyScalar(lie).addScaledVector(s.n, 1 - lie).normalize();
    t1.crossVectors(d, s.n); if (t1.lengthSq() < 1e-6) t1.crossVectors(d, up); t1.normalize();
    // Lọn 2 đoạn: đoạn gốc theo hướng chải, đoạn ngọn cong tiếp theo hướng chải rồi rủ theo trọng lực (mềm, không dựng như rơm).
    const root = s.p.clone().addScaledVector(s.n, -0.006), mid = root.clone().addScaledVector(d, L * 0.5);
    const d2v = d.clone().addScaledVector(GRAV, droop).addScaledVector(s.n, -0.25).normalize(), tip = mid.clone().addScaledVector(d2v, L * 0.55);
    const base = furColor(s.p, s.n, part); base.t = s.t || 0;
    const cRoot = base.clone().multiplyScalar(SIMPLE === 2 ? 0.85 : 0.6), cMid = base.clone().multiplyScalar(0.88), cTip = base.clone().multiplyScalar(1.12); // gốc tối (khuất trong lớp lông), ngọn sáng
    const nn = s.n.clone().lerp(d, 0.35).normalize(); // pháp tuyến đổ bóng như bề mặt thân, không phải mặt quad
    const spin = rr(0, Math.PI);
    for (let j = 0; j < nAx; j++) {
      const ax = t1.clone().applyAxisAngle(d, spin + (j * Math.PI) / nAx);
      const row = SIMPLE ? [[root, W * 0.5, 0, cRoot], [tip, W * 0.4, 1, cTip]] : [[root, W / 2, 0, cRoot], [mid, W * 0.5, 0.5, cMid], [tip, W * 0.4, 1, cTip]];
      for (let r = 0; r < row.length - 1; r++) {
        const [p0, w0, v0, c0] = row[r], [p1, w1, v1, c1] = row[r + 1];
        const a = p0.clone().addScaledVector(ax, -w0), b = p0.clone().addScaledVector(ax, w0), c2 = p1.clone().addScaledVector(ax, w1), e2 = p1.clone().addScaledVector(ax, -w1);
        for (const [q, u, v, cc] of [[a, 0, v0, c0], [b, 1, v0, c0], [c2, 1, v1, c1], [a, 0, v0, c0], [c2, 1, v1, c1], [e2, 0, v1, c1]]) {
          out.pos.push(q.x, q.y, q.z); out.nor.push(nn.x, nn.y, nn.z); out.uv.push(u, v); out.col.push(cc.r, cc.g, cc.b); out.t.push(s.t || 0);
        }
      }
    }
  }
}
const cards = () => ({ pos: [], nor: [], uv: [], col: [], t: [] });
const GRAV = V(0, -0.9, 0);
function cardGeo(o) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(o.pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(o.nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(o.uv, 2));
  g.setAttribute('color', new Float32BufferAttribute(o.col, 3));
  g.setAttribute('aT', new Float32BufferAttribute(o.t, 1));
  return g;
}
// Điểm ngẫu nhiên trên mặt ellipsoid và pháp tuyến của nó.
const onEllipsoid = (c, r) => () => {
  const u = rr(-1, 1), a = rr(0, Math.PI * 2), s = Math.sqrt(1 - u * u), dir = V(s * Math.cos(a), u, s * Math.sin(a));
  return { p: V(c.x + dir.x * r.x, c.y + dir.y * r.y, c.z + dir.z * r.z), n: V(dir.x / r.x, dir.y / r.y, dir.z / r.z).normalize() };
};

// ---------- Chân: ống thon theo đường cong (đùi to → cổ chân nhỏ), bàn chân tròn có ngón + túm lông kẽ ngón ----------
const { lerp, clamp, smoothstep } = MathUtils;
function taperTube(curve, r0, r1, seg = 12, radial = 10) {
  const g = new TubeGeometry(curve, seg, 1, radial, false), p = g.attributes.position, c = new Vector3(), q = new Vector3();
  for (let i = 0; i <= seg; i++) {
    curve.getPointAt(i / seg, c); const r = lerp(r0, r1, i / seg);
    for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; q.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c); p.setXYZ(k, q.x, q.y, q.z); }
  }
  return g;
}
// Điểm ngẫu nhiên trên ống thon: t trong [t0, t1] dọc ống, góc a trong [a0, a1] quanh ống (a = 3π/2: phía sau, -z).
const onTube = (curve, r0, r1, t0, t1, a0 = 0, a1 = Math.PI * 2) => () => {
  const t = rr(t0, t1), a = rr(a0, a1), c = curve.getPointAt(t), tan = curve.getTangentAt(t);
  const side = V(Math.cos(a), 0, Math.sin(a)); side.addScaledVector(tan, -side.dot(tan)).normalize();
  return { p: c.addScaledVector(side, lerp(r0, r1, t)), n: side };
};
// Bàn chân: khối tròn + 3 ngón phía trước (toạ độ tâm bàn chân c, hướng mũi chân +z).
const pawGeos = (c, r) => {
  const out = [paint(ellipsoid(c, r, 12), 'paw')];
  for (const o of [-1, 0, 1]) out.push(paint(ellipsoid(V(c.x + o * r.x * 0.45, c.y - 0.002, c.z + r.z * 0.8), V(0.017, 0.018, 0.017), 8), 'paw'));
  return out;
};
const toeTufts = (out, c, r) => grow(out, { count: Math.max(2, SIMPLE ? 2 : 6), at: (k) => ({ p: V(c.x + ((k % 2 ? 1 : -1) * r.x * 0.22 + rr(-0.003, 0.003)), c.y + 0.012, c.z + r.z * 0.95), n: V(0, 0.45, 1).normalize() }), part: 'paw', flow: () => V(0, 0.5, 1), len: () => 0.026, width: 0.018, lie: 0.5, droop: 0.4 });

// ---------- Co / giãn khung theo kiểu ----------
// Chân ngắn (legK < 1): phần dưới vai co lại, phần trên hạ xuống cho liền; nửa sau thân co theo lenK; bề ngang thân theo girth (không áp cho đầu).
const drop = () => 0.36 * (1 - S.legK);
function warpV(v, head = false) { if (v.y >= 0.36) v.y -= drop(); else v.y *= S.legK; if (v.z < 0) v.z *= S.lenK; if (!head) v.x *= S.girth; return v; }
function warp(geo, head = false) {
  const p = geo.attributes.position, v = new Vector3();
  for (let i = 0; i < p.count; i++) { warpV(v.fromBufferAttribute(p, i), head); p.setXYZ(i, v.x, v.y, v.z); }
  return geo;
}
// Chân trước: từ vai thẳng xuống, cổ chân hơi nhô ra trước. Cẳng sau: gối → khuỷu (hock, gập ra sau) → cổ chân.
const FARM = (sx) => new CatmullRomCurve3([V(sx * 0.066, 0.34, 0.165), V(sx * 0.066, 0.2, 0.17), V(sx * 0.066, 0.06, 0.185)]);
const SHIN = (sx) => new CatmullRomCurve3([V(sx * 0.073, 0.23, -0.22), V(sx * 0.07, 0.115, -0.305), V(sx * 0.07, 0.05, -0.275)]);
const BPAW = (sx) => V(sx * 0.07, 0.03, -0.255), BPAW_R = V(0.047, 0.031, 0.062);
const HEAD_LIFT = 0.05; // thân đứng cao hơn bản phác đầu tiên: đầu dựng ở toạ độ cũ rồi nâng lên
const headOff = (st) => V(0, HEAD_LIFT + (st.headUp || 0), st.headFwd || 0); // chó cổ dài: headUp / headFwd đẩy đầu cao / ra trước thêm
// Vệt sẹo (toạ độ đầu, trước khi nâng HEAD_LIFT): từ lông mày trái xuống má, qua mí và mắt trái.
const SCAR_A = V(0.03, 0.6, 0), SCAR_B = V(0.062, 0.508, 0);
// Vector từ vệt sẹo tới điểm p (mặt phẳng xy, toạ độ đầu chưa nâng): độ dài = khoảng cách, hướng = phía rẽ lông ra.
const scarOff = (p) => {
  const ab = SCAR_B.clone().sub(SCAR_A), t = clamp(((p.x - SCAR_A.x) * ab.x + (p.y - SCAR_A.y) * ab.y) / ab.lengthSq(), 0, 1);
  return V(p.x - SCAR_A.x - ab.x * t, p.y - SCAR_A.y - ab.y * t, 0);
};
const SCAR_PALE = '#e6bdb6'; // lông mọc lại thưa, nhạt, hơi hồng da
// GLSL: cùng phép tính trên toạ độ đầu ĐÃ nâng (vLocal của lưới đầu), chỉ ở nửa trước mặt (z > 0,3).
const SCAR_GLSL = `vec2 scarOff(vec3 L) {
  vec2 sa = vec2(${SCAR_A.x.toFixed(4)}, ${(SCAR_A.y + HEAD_LIFT).toFixed(4)}), sab = vec2(${(SCAR_B.x - SCAR_A.x).toFixed(4)}, ${(SCAR_B.y - SCAR_A.y).toFixed(4)});
  vec2 q = L.xy - sa; vec2 o = q - sab * clamp(dot(q, sab) / dot(sab, sab), 0.0, 1.0);
  return L.z > 0.3 ? o : vec2(1.0);
}`;

// ---------- Vật liệu: rim light + đuôi vẫy + (tuỳ chọn) lớp vỏ lông ----------
// Viền sáng lạnh chỉ ở phía có trăng (uRimDir = hướng tới trăng, toạ độ thế giới), mép quay về phía khác gần như không sáng.
const HZ = { value: 1.6 }; // nhịp vẫy đuôi mặc định (rad/s)
const uniforms = { uTime: { value: 0 }, uRim: { value: new Color('#9fbaff') }, uRimK: { value: 0.5 }, uRimDir: { value: V(-0.35, 0.6, -0.72).normalize() }, uScarPale: { value: new Color(SCAR_PALE) } };
// soft: lọn lông mép mềm bằng alpha-to-coverage (bỏ "OPAQUE" ép alpha = 1 của three r160, alpha thành độ phủ MSAA).
// cards: dải lông 2 mặt dùng chung một pháp tuyến "bề mặt thân" cho cả hai mặt (không lật theo mặt nhìn), nên sáng / tối và viền sáng
// đồng đều trong cả lọn, không lốm đốm xanh khi nhìn thấy mặt sau của mảnh.
// face: lớp vỏ lông của đầu, mỏng hơn và mờ dần về 0 ở mặt trước (z > 0,355 theo toạ độ đầu), nơi đó bỏ hẳn.
// scar: lưới đầu tô vệt sẹo nhạt màu mép mờ theo từng điểm ảnh (không theo đỉnh, vì lưới sọ thưa).
// wrinkle: da nhăn của kiểu Ngố hài, vẽ theo từng điểm ảnh từ toạ độ khối: 'head' = nếp ngang trên trán, 'body' = nếp ở cổ và vai.
// Số là độ hạ thân của kiểu (drop) để vùng nếp khớp sau khi co / giãn khung.
function patch(mat, { shells = 0, instanced = false, soft = false, cards = false, face = false, scar = false, wrinkle = null, drop: dr = 0, len = 0.03, fz = 0 } = {}) {
  const local = shells || scar || wrinkle;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, { uWag: mat.userData.wag, uHz: mat.userData.hz || HZ, uBase: { value: mat.userData.base || V(0, 0.38, -0.34) } }); // uBase: gốc đuôi của kiểu
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aT; uniform float uTime; uniform float uWag; uniform float uHz; uniform vec3 uBase;
        ${instanced ? 'attribute float aPhase;' : ''}
        ${shells ? 'varying float vShell; varying vec2 vFurUv; varying float vSm;' : ''} ${local ? 'varying vec3 vLocal;' : ''} ${face && scar ? SCAR_GLSL : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${shells ? `vShell = float(gl_InstanceID + 1) / ${shells.toFixed(1)}; vFurUv = uv * vec2(90.0, 60.0);
        vSm = ${face ? `1.0 - smoothstep(${(0.355 + fz).toFixed(4)}, ${(0.38 + fz).toFixed(4)}, position.z)` : '1.0'};
        transformed += (normal * vShell * ${(face ? len * 0.53 : len).toFixed(4)} + vec3(0.0, -0.012, -0.008) * vShell * vShell * ${(len / 0.03).toFixed(3)}) * vSm;
        ${face && scar ? `vec2 so = scarOff(position); float sd = length(so);
        if (sd < 0.016) transformed.xy += so / max(sd, 1e-4) * vShell * 0.007 * (1.0 - sd / 0.016);` : ''}` : ''}
        ${local ? 'vLocal = position;' : ''}
        if (aT > 0.0) {
          float ph = ${instanced ? 'aPhase' : '0.0'};
          float a = uWag * sin(uTime * uHz + ph - aT * 2.4) * pow(aT, 1.3);
          float b = 0.12 * sin(uTime * 0.9 + ph * 1.7) * aT;
          vec3 q = transformed - uBase;
          q.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * q.xz;
          q.yz = mat2(cos(b), -sin(b), sin(b), cos(b)) * q.yz;
          transformed = q + uBase;
        }`);
    if (wrinkle) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
        vec2 dh = vec2(dFdx(wrk), dFdy(wrk)) * 0.0014;
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
        normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2)); }`);
    if (cards) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uRim; uniform float uRimK; uniform vec3 uRimDir; uniform vec3 uScarPale;
        ${shells ? 'varying float vShell; varying vec2 vFurUv; varying float vSm; uniform sampler2D tNoise;' : ''} ${local ? 'varying vec3 vLocal;' : ''} ${scar ? SCAR_GLSL : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${scar && !shells ? 'diffuseColor.rgb = mix(uScarPale, diffuseColor.rgb, smoothstep(0.002, 0.008, length(scarOff(vLocal)))); // vệt sẹo mép mờ' : ''}
        ${wrinkle ? `vec3 wq = vLocal + vec3(0.0, ${dr.toFixed(4)}, 0.0);
        ${wrinkle === 'feather' ? `float wz = 1.0;
        vec2 fa = vec2(-wq.z * 46.0, atan(wq.y - 0.3, wq.x) * 4.5 + wq.y * 26.0); float fo = fract(fa.y) - 0.5;
        float wl = smoothstep(0.8, 1.0, fract(fa.x + fo * fo * 2.4 + floor(fa.y) * 0.5));` : `float wz = ${{ head: 'smoothstep(0.6, 0.64, wq.y) * smoothstep(0.31, 0.35, wq.z)', body: 'smoothstep(0.4, 0.44, wq.y) * (1.0 - smoothstep(0.53, 0.57, wq.y)) * smoothstep(0.02, 0.1, wq.z)',
          pug: 'smoothstep(0.585, 0.6, wq.y) * (1.0 - smoothstep(0.685, 0.705, wq.y)) * smoothstep(0.31, 0.345, wq.z) * (1.0 - smoothstep(0.07, 0.095, abs(wq.x)))' }[wrinkle]};
        float wl = smoothstep(0.55, 1.0, sin((wq.y + ${wrinkle === 'pug' ? 'wq.x * wq.x * 5.0' : '0.0'}) * ${{ head: '760.0', body: '470.0', pug: '300.0' }[wrinkle]} + sin(wq.x * 55.0) * 1.8));`}
        float wrk = wz * wl;
        diffuseColor.rgb *= 1.0 - ${{ feather: '0.16', pug: '0.5' }[wrinkle] || '0.3'} * wrk;
        ${wrinkle === 'head' ? `float ear = step(0.05, abs(wq.x)) * smoothstep(0.64, 0.67, wq.y) * step(0.255, wq.z);
        float vein = 1.0 - smoothstep(0.0, 0.09, abs(sin((wq.y - abs(wq.x) * 1.3) * 150.0 + sin(wq.x * 280.0) * 0.9)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.14, 0.18), 0.35 * vein * ear);` : ''}` : ''}`)
      .replace('#include <alphatest_fragment>', shells ? `
        float hair = texture2D(tNoise, vFurUv).r;
        ${face && scar ? `float keep = smoothstep(0.003, 0.012, length(scarOff(vLocal)));` : 'float keep = 1.0;'}
        if (vSm < 0.5 || hair < vShell * 0.9 + 0.06 + (1.0 - keep) * 0.4) discard;
        diffuseColor.rgb = mix(uScarPale, diffuseColor.rgb, 0.35 + 0.65 * keep);
        diffuseColor.rgb *= mix(0.6, 1.1, vShell);` : soft ? `
        diffuseColor.a = clamp((diffuseColor.a - 0.12) / 0.55, 0.0, 1.0);
        if (diffuseColor.a < 0.12) discard;` : '#include <alphatest_fragment>')
      .replace('#include <opaque_fragment>', `
        float fres = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.2);
        float moonSide = smoothstep(-0.3, 0.6, dot(normal, normalize((viewMatrix * vec4(uRimDir, 0.0)).xyz)));
        outgoingLight += uRim * fres * (0.08 + moonSide) * uRimK;
        ${soft ? 'gl_FragColor = vec4(outgoingLight, diffuseColor.a);' : '#include <opaque_fragment>'}`);
    if (shells) sh.uniforms.tNoise = { value: NOISE };
  };
  mat.customProgramCacheKey = () => `pet${shells}${instanced}${soft}${cards}${face}${scar}${wrinkle}${dr}${len}${fz}`;
  return mat;
}
const NOISE = (() => {
  const n = 128, d = new Uint8Array(n * n);
  for (let i = 0; i < d.length; i++) d[i] = Math.floor(Math.pow(rnd(), 0.8) * 255);
  const t = new DataTexture(d, n, n, RedFormat);
  t.wrapS = t.wrapT = RepeatWrapping; t.needsUpdate = true;
  return t;
})();
// envMapIntensity thấp: ánh môi trường (bầu trời xanh của cảnh) không ám xanh cả bộ lông, màu ấm / lạnh do đèn quyết định.
const ENV = 0.3;
const bodyMat = (o = {}) => patch(Object.assign(new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: ENV }), { userData: { wag: o.wag || { value: 0.28 }, hz: o.hz } }), o);
// Lông gần: mép mềm (alpha-to-coverage). Lông đàn ở xa (soft: false): cắt alpha thường, đỡ tốn GPU khi lông chồng nhiều lớp.
const furMat = (o = {}) => {
  const soft = o.soft ?? true;
  const m = new MeshStandardMaterial({ vertexColors: true, map: FUR_TEX, alphaTest: soft ? 0 : 0.4, side: DoubleSide, roughness: 0.85, alphaToCoverage: soft, envMapIntensity: ENV });
  return patch(Object.assign(m, { userData: { wag: o.wag || { value: 0.28 }, hz: o.hz } }), { ...o, soft, cards: true });
};

// Mắt bản gần: tròng gradient + con ngươi dọc tính theo từng điểm ảnh (sắc nét hơn tô màu đỉnh), tự phát sáng nhẹ theo màu tròng.
const v3 = (c) => `vec3(${c.map((x) => x.toFixed(3)).join(', ')})`;
const eyeMat = (st) => {
  const E = st.eye, m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.12 });
  m.userData.squint = { value: 0 }; // 0..1: nheo mắt trái (Ngố hài)
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSquint = m.userData.squint;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aEye; attribute float aSide; varying vec2 vEye; varying float vSide;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEye = aEye; vSide = aSide;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vEye; varying float vSide; uniform float uSquint;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float er = length(vEye);
        vec3 ic = mix(${v3(E.iris[0])}, ${v3(E.iris[1])}, smoothstep(0.12, 0.6, er));
        ic = mix(ic, ${v3(E.iris[2])}, ${E.sclera ? `smoothstep(${E.sclera.toFixed(3)}, ${(E.sclera + 0.05).toFixed(3)}, er)` : 'smoothstep(0.6, 0.92, er)'});
        ${E.slit ? `float slit = ${E.slit.toFixed(3)} * sqrt(max(0.0, 1.0 - vEye.y * vEye.y / 0.75));
        diffuseColor.rgb = mix(vec3(0.004), ic, smoothstep(slit, slit + 0.04, abs(vEye.x)));` : `${E.depth ? `ic *= mix(1.4, 0.6, smoothstep(-0.75, 0.7, vEye.y));
        ic += vec3(0.3, 0.14, 0.0) * (1.0 - smoothstep(0.0, 0.45, length(vEye - vec2(0.12, -0.42))));` : ''}
        diffuseColor.rgb = mix(vec3(0.004), ic, smoothstep(${E.round.toFixed(3)}, ${(E.round + 0.05).toFixed(3)}, er));`}
        if (uSquint > 0.001 && vSide > 0.0 && vEye.y > 1.0 - 2.1 * uSquint) diffuseColor.rgb = ${v3(new Color(st.peach).toArray())} * (vEye.y < 1.08 - 2.1 * uSquint ? 0.4 : 1.0);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.35;');
  };
  m.customProgramCacheKey = () => `pet-eye-${st.breed}`;
  return m;
};

// ---------- Mặt chó (toạ độ đầu trước khi nâng HEAD_LIFT) ----------
// Mõm: khối chính + 2 má xệ (jowl) hai bên dưới + hàm dưới; mũi đen ở chóp trên mõm. Các vạch miệng bám mặt mõm (surf = z mặt ngoài
// tại (x, y)). 'line': nhân trung + 2 mép trễ xuống; 'smile': mép cong lên, miệng hé có lưỡi. tongueOut: lưỡi thè (cả bản xa).
// droop (Pug): má chảy xệ xuống dưới cằm và lưỡi dài thè lệch là 2 khối riêng (jig.jowl / jig.tongue) để rung, đung đưa; rolls: số nếp
// da chồng trên sống mũi.
function dogFace(out, line, jig = {}) {
  const D = S.dog, nk = D.nose || 1, L = D.snout, rz = L * 0.5 + 0.03, cz = SNOUT_Z + L * 0.5, y0 = D.y, mw = D.mw, mh = D.mh, jw = D.jowl || 1;
  const blobs = [[V(0, y0, cz), V(mw, mh, rz)], ...[-1, 1].map((sx) => [V(sx * mw * 0.5, y0 - mh * 0.45, cz + rz * 0.12), V(mw * 0.62 * jw, mh * 0.62 * jw, rz * 0.74)]),
    [V(0, y0 - mh * 0.85, cz + rz * 0.02), V(mw * 0.62, mh * 0.42, rz * 0.62)]];
  for (const [c, r] of blobs) out.push(paint(ellipsoid(c, r, 16), 'head'));
  if (D.droop) { // má chảy: 2 túi da rủ thấp hơn cằm, phình ở đáy, hơi chụm vào giữa
    jig.jowl = { geos: [-1, 1].map((sx) => paint(ellipsoid(V(0, 0, 0), V(mw * 0.6, mh * 0.95, rz * 0.62), 14).rotateZ(sx * 0.22).translate(sx * mw * 0.62, y0 - mh * 1.25, cz + rz * 0.05), 'head')),
      pivot: V(0, y0 - mh * 0.4, cz) };
  }
  const surf = (x, y) => Math.max(...blobs.map(([c, r]) => { const q = 1 - ((x - c.x) / r.x) ** 2 - ((y - c.y) / r.y) ** 2; return q > 0 ? c.z + r.z * Math.sqrt(q) : -1; }));
  const on = (x, y, d = 0.0015) => V(x, y, surf(x, y) + d);
  if (D.pig) { // heo: đĩa mũi phẳng 2 lỗ ở chóp mõm, miệng chỉ là một vạch nhỏ bên dưới
    const R = D.disc, zf = cz + rz * 0.96, dc = new Color(D.discCol).getHexString();
    out.push(colored(new CylinderGeometry(R, R * 1.08, 0.016, 18).rotateX(Math.PI / 2).scale(1, 0.86, 1).translate(0, y0 + mh * 0.05, zf), '#' + dc));
    for (const sx of [-1, 1]) out.push(colored(ellipsoid(V(0, 0, 0), V(R * 0.2, R * 0.3, 0.004), 8).rotateZ(-sx * 0.25).translate(sx * R * 0.38, y0 + mh * 0.05, zf + 0.0085), '#2a1014'));
    if (D.tusk) for (const sx of [-1, 1]) out.push(colored(new ConeGeometry(0.0075, 0.04, 6).rotateZ(-sx * 0.4).translate(sx * (mw * 1.05), y0 - mh * 0.05, cz + rz * 0.55), '#f4ecd8'));
    if (D.teeth) for (const sx of [-1, 1]) out.push(colored(new BoxGeometry(0.009, 0.013, 0.004).translate(sx * 0.006, y0 - mh * 0.62, zf + 0.002), '#fbf7ee'));
    out.push(line(V(-mw * 0.7, y0 - mh * 0.55, zf - 0.016), V(mw * 0.7, y0 - mh * 0.55, zf - 0.016), 0.0012, '#33201c'));
    return { m: V(0, y0 - mh * 0.7, zf - 0.02), t: V(0, y0 - mh * 0.8, zf - 0.005), k: 1 };
  }
  const ny = y0 + mh * 0.4;
  out.push(colored(ellipsoid(V(0, ny, surf(0, ny) - 0.0075 * nk), V(0.0145 * nk, 0.0105 * nk, 0.011 * nk), 12), '#1b1617')); // mũi
  for (let i = 0; i < (D.rolls || 0); i++) { // nếp da chồng trên sống mũi: cuộn ngang, cái trên to hơn, cong xuống hai bên
    const y = ny + 0.014 + i * 0.011, z = Math.max(surf(0, y), cz + rz * 0.62) - 0.003;
    out.push(paint(ellipsoid(V(0, 0, 0), V(mw * (0.72 + i * 0.22), 0.0065, 0.012), 14).rotateX(-0.25).translate(0, y, z), 'head'));
    for (const sx of [-1, 1]) out.push(paint(ellipsoid(V(0, 0, 0), V(0.016, 0.006, 0.01), 10).rotateZ(-sx * 0.7).translate(sx * mw * (0.78 + i * 0.22), y - 0.008, z - 0.008), 'head'));
  }
  for (const sx of [-1, 1]) out.push(colored(ellipsoid(V(sx * 0.0058 * nk, ny - 0.0015, surf(0, ny) + 0.0028 * nk), V(0.0032 * nk, 0.0022 * nk, 0.002), 8), '#050404')); // lỗ mũi
  if (D.folds) { // nếp nhăn trán (Pug): vạch da cong xuống hai bên, bám mặt sọ, nằm trên lớp vỏ lông nên bản xa cũng thấy
    const [sx0, sy0, sz0] = S.skull, sk = (x, y) => 0.29 + sz0 * Math.sqrt(Math.max(0, 1 - (x / sx0) ** 2 - ((y - 0.52) / sy0) ** 2)) + 0.0035;
    for (let i = 0; i < D.folds; i++) {
      const y0f = 0.591 + i * 0.011, w = 0.046 - i * 0.004;
      let a = null;
      for (let j = 0; j <= 6; j++) { const x = -w + (2 * w * j) / 6, y = y0f - 7 * x * x + (j % 2 ? 0.002 : 0), b = V(x, y, sk(x, y)); if (a) out.push(line(a, b, 0.0034, '#6f5236')); a = b; }
    }
  }
  const MD = '#33201c', lipY = y0 - mh * 0.4, smile = D.mouth === 'smile';
  out.push(line(on(0, ny - 0.009 * nk), on(0, lipY), 0.0012, MD)); // nhân trung
  for (const sx of [-1, 1]) { // mép miệng: 4 đoạn bám mặt mõm, cong lên (cười) hoặc trễ xuống
    let a = on(0, lipY);
    for (let i = 1; i <= 4; i++) { const f = i / 4, x = sx * f * mw * 0.9, b = on(x, lipY + (smile ? 0.014 * f * f - 0.004 * f : -0.007 * f)); out.push(line(a, b, 0.0012, MD)); a = b; }
  }
  if (smile) { // miệng hé cười: khoang tối + lưỡi hồng ló ra
    out.push(colored(ellipsoid(V(0, lipY - 0.006, surf(0, lipY - 0.006) - 0.008), V(mw * 0.5, 0.009, 0.012), 12), '#3b1a20'));
    out.push(colored(ellipsoid(V(0, lipY - 0.009, surf(0, lipY - 0.009) - 0.004), V(mw * 0.36, 0.006, 0.01), 12), '#e57c8a'));
  }
  if (D.tongueOut) { // lưỡi thè lệch một bên; Pug (droop): lưỡi dài rủ quá cằm, khối riêng để đung đưa quanh gốc lưỡi
    const tz = surf(0.004, lipY - 0.006) - 0.002, tg = D.droop ? colored(ellipsoid(V(0, 0, 0), V(0.017, 0.042, 0.006), 12).translate(0, -0.03, 0).rotateZ(-0.3).translate(0.012, lipY - 0.004, tz + 0.004), '#e2707f')
      : colored(ellipsoid(V(0, 0, 0), V(0.016, 0.024, 0.0055), 12).rotateZ(-0.12).translate(0.006, lipY - 0.02, tz), '#e2707f');
    if (D.droop) jig.tongue = { geos: [tg], pivot: V(0.008, lipY - 0.004, tz) }; else out.push(tg);
  }
  const mz = surf(0, lipY - 0.008);
  return { m: V(0, lipY - 0.008, mz - 0.012), t: V(0, lipY - 0.012, mz - 0.004), k: Math.max(1.2, mw / 0.03) };
}
// Tai chó: 'prick' tai vểnh (nón dẹt, nghiêng ra ngoài, lòng tai màu riêng); 'blunt' như prick nhưng mép phình, chóp tù (Corgi);
// 'button' tai cúp nhỏ gập xuống trước (Pug).
function dogEar(out, sx) {
  const E = S.dog.ear;
  if (E.type === 'prick') {
    const ear = new ConeGeometry(E.r, E.h, 10, 1); ear.scale(1, 1, E.flat); ear.rotateX(E.tx); ear.rotateZ(-sx * E.tz); ear.translate(sx * E.x, E.y, E.z);
    out.push(paint(ear, 'ear'));
    const inner = new ConeGeometry(E.r * 0.66, E.h * 0.76, 8, 1); inner.scale(1, 1, E.flat * 0.6); inner.rotateX(E.tx); inner.rotateZ(-sx * E.tz);
    inner.translate(sx * (E.x - 0.002), E.y - E.h * 0.07, E.z + E.r * E.flat * 0.55); out.push(colored(inner, E.inner));
  } else if (E.type === 'flap') { // tai heo cụp mềm: bản dẹt treo từ đỉnh đầu, gập ra trước và xoè ra ngoài
    const ear = ellipsoid(V(0, 0, 0), V(E.w, E.l * 0.55, 0.008), 12); ear.translate(0, -E.l * 0.5, 0); ear.rotateX(E.rx); ear.rotateZ(-sx * E.rz); ear.translate(sx * E.x, E.y - 0.012, E.z + 0.012);
    out.push(paint(ear, 'ear'));
  } else if (E.type === 'blunt') { // tai vểnh tam giác nhưng hai mép phình, chóp tù tròn (Corgi): đỡ giống tai cáo
    const bluntCone = (r, h) => { // nón nhiều tầng: bán kính theo (1 − u)^0,55 thay vì (1 − u)
      const g = new ConeGeometry(r, h, 12, 6), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const u = p.getY(i) / h + 0.5, k = u < 0.999 ? Math.pow(1 - u, 0.55) / (1 - u) : 0; p.setXYZ(i, p.getX(i) * k, p.getY(i) - h * 0.1 * u * u, p.getZ(i) * k); }
      g.computeVertexNormals(); return g;
    };
    const ear = bluntCone(E.r, E.h); ear.scale(1, 1, E.flat); ear.rotateX(E.tx); ear.rotateZ(-sx * E.tz); ear.translate(sx * E.x, E.y, E.z);
    out.push(paint(ear, 'ear'));
    const inner = bluntCone(E.r * 0.64, E.h * 0.74); inner.scale(1, 1, E.flat * 0.6); inner.rotateX(E.tx); inner.rotateZ(-sx * E.tz);
    inner.translate(sx * (E.x - 0.002), E.y - E.h * 0.08, E.z + E.r * E.flat * 0.55); out.push(colored(inner, E.inner));
  } else {
    const ear = ellipsoid(V(0, 0, 0), V(0.034, 0.03, 0.008), 12); ear.translate(0, -0.024, 0); ear.rotateX(0.95); ear.rotateZ(sx * 0.5); ear.translate(sx * 0.08, 0.61, 0.3);
    out.push(paint(ear, 'ear'));
  }
}

// Hai mắt (toạ độ đầu): tròng tô theo từng điểm ảnh bằng shader (aEye = toạ độ trong mắt, -1..1, lệch theo offs để con ngươi nhìn
// hai hướng); màu đỉnh thô chỉ dùng cho đàn ở xa. Mí trên (lid) che ~28 % mắt, viền tối; sẹo cắt ngang mí trái (Sẹo).
function buildEyes(E) {
  const eyes = [], glints = [], lids = [];
  const IRIS = E.iris.map((c) => new Color(...c)), PUPIL = new Color('#0b0b0b');
  for (const [i, sx] of [[0, -1], [1, 1]]) {
    const k = E.sizes[i], r = 0.021 * k, [ox, oy] = E.offs[i];
    const placeEye = (g) => g.rotateZ(sx * E.tilt).rotateY(sx * E.yaw).translate(sx * E.x, E.y, E.z);
    const e = new SphereGeometry(r, 24, 16), pos = e.attributes.position, col = new Float32Array(pos.count * 3), uvE = new Float32Array(pos.count * 2);
    for (let j = 0; j < pos.count; j++) {
      const dx = pos.getX(j) / r - ox, dy = pos.getY(j) / r - oy, rd = Math.hypot(dx, dy);
      uvE[j * 2] = dx; uvE[j * 2 + 1] = dy;
      const c = (E.slit ? Math.abs(dx) < E.slit + 0.02 && Math.abs(dy) < 0.8 : rd < E.round) ? PUPIL : rd > (E.sclera || 0.8) ? IRIS[2] : rd < 0.35 ? IRIS[0] : IRIS[1];
      c.toArray(col, j * 3);
    }
    e.setAttribute('color', new BufferAttribute(col, 3));
    e.setAttribute('aEye', new BufferAttribute(uvE, 2));
    e.setAttribute('aSide', new BufferAttribute(new Float32Array(pos.count).fill(sx), 1)); // mắt trái (+1) / phải (−1): nheo một mắt
    zeroT(e);
    e.scale(...E.sc); placeEye(e);
    eyes.push(e.toNonIndexed());
    if (E.lid) { // mí trên: chỏm cầu lớn hơn mắt một chút, nằm trước mắt; hàng đỉnh cuối (mép mí) tô tối như viền mắt
      const lid = new SphereGeometry(r * 1.06, 20, 10, 0, Math.PI * 2, 0, 1.15), lp = lid.attributes.position, lc = new Float32Array(lp.count * 3);
      const fur = new Color(E.lidCol || '#d9d3ce'), edge = new Color('#2a2222');
      for (let j = 0; j < lp.count; j++) (lp.getY(j) / (r * 1.06) < Math.cos(1.15) + 0.1 ? edge : fur).toArray(lc, j * 3);
      lid.setAttribute('color', new BufferAttribute(lc, 3));
      zeroT(lid);
      lid.scale(1.2, 0.78, 0.5); lid.rotateZ(-sx * 0.05); placeEye(lid);
      if (S.scar && sx > 0) { // vệt sẹo cắt ngang mí trái (nhạt màu, mép mờ); tròng mắt không bị tô
        const pale = new Color(SCAR_PALE), P = new Vector3(), C = new Color();
        for (let j = 0; j < lp.count; j++) { const t = smoothstep(scarOff(P.fromBufferAttribute(lp, j)).length(), 0.0015, 0.005); C.fromArray(lc, j * 3).lerp(pale, (1 - t) * 0.85).toArray(lc, j * 3); }
        lid.attributes.color.needsUpdate = true;
      }
      lids.push(lid.toNonIndexed());
    }
    for (const [gx, gy, gr] of E.glints) { // đốm sáng trước mắt; mắt quay ngang (ngỗng, E.side) thì đặt theo hướng mắt
      const g = new SphereGeometry(gr * k, 8, 6);
      glints.push(E.side ? placeEye(g.translate(gx * k, gy * k, r * E.sc[2] + 0.002)) : g.translate(sx * E.x + gx * k, E.y + gy * k, E.z + r * E.sc[2] + 0.002));
    }
  }
  return { eyes, glints, lids };
}

// ---------- Dựng hình học (một lần mỗi kiểu × mức chi tiết, dùng chung cho mọi con) ----------
// Trả các phần: thân (kèm chân sau), 2 chân trước, đầu (kèm tai, mõm, mắt), đuôi, áo len (Ngố hài); mỗi phần { base, fur }.
// lod: tỉ lệ số lọn lông (1 đầy đủ, 0,45 vừa, 0,22 xa); simple: kiểu lọn (mục "Khối dựng thân").
function buildParts(style, lod = 1, simple = 0) {
  S = STYLES[style]; seed = 5; PAT = PATS[style] ||= pattern(S.pat); WHITE = new Color(S.white); PEACH = new Color(S.peach); // seed trước bản màu: cùng kiểu luôn cùng vằn
  SNOUT = new Color(S.dog?.snoutCol || S.white); EARC = S.dog?.earCol ? new Color(S.dog.earCol) : null; SNOUT_Z = 0.29 + S.skull[2] * 0.55;
  seed = 11; SIMPLE = simple; SEG = simple === 2 ? 10 : simple ? 14 : 22;
  const N = (k) => Math.round(k * lod), long = S.fur === 'long', short = S.fur === 'short', furry = long || short, D = S.dog; // 'smooth' (chó lông mượt) / 'none': không lọn, chỉ vỏ lông
  const parts = {};
  // Thân: ngực, eo, mông, cổ, đùi + cẳng chân sau.
  const K = (r, k) => (k ? V(r.x * k[0], r.y * k[1], r.z * k[2]) : r);
  const B = { chest: [V(0, 0.38, 0.16), K(V(0.125, 0.15, 0.15), S.chestK)], torso: [V(0, 0.35, -0.04), K(V(0.123, 0.135, 0.28), S.torsoK)], hip: [V(0, 0.35, -0.24), K(V(0.125, 0.133, 0.13), S.hipK)], neck: [V(0, 0.48 + (S.headUp || 0) * 0.5, 0.22 + (S.headFwd || 0) * 0.5), V(0.09, 0.1 + (S.headUp || 0) * 0.5, 0.09)] };
  const bodyGeos = Object.values(B).map(([c, r]) => paint(ellipsoid(c, r), 'body'));
  if (D?.ridge) { // Phú Quốc: xoáy lưng là một dải lông dựng mảnh, mượt dọc sống lưng (gờ thon hai đầu, vỏ lông phủ lên), không lởm chởm
    const [c, r] = B.torso; bodyGeos.push(paint(ellipsoid(V(0, c.y + r.y - 0.006, c.z + 0.02), V(0.017 * (D.ridgeK || 1), 0.013 * (D.ridgeK || 1), r.z * 0.82), 16), 'ridge'));
  }
  const legs = [], lw = S.legW || 1; // legW: độ to chân (chó Ngầu chân thon)
  const hind = { [-1]: { geos: [], fur: cards() }, 1: { geos: [], fur: cards() } }; // cẳng + bàn chân sau: tách khỏi thân, xoay quanh gối (dáng đi G0)
  for (const sx of [-1, 1]) {
    bodyGeos.push(paint(ellipsoid(V(sx * 0.075, 0.27, -0.25), V(0.062 * lw, 0.11, 0.085 * lw)), 'body')); // đùi sau (liền thân)
    hind[sx].geos.push(paint(taperTube(SHIN(sx), 0.045 * lw, 0.028 * lw), 'leg')); // cẳng sau gập ở khuỷu (hock) rồi thon xuống cổ chân
    hind[sx].geos.push(...pawGeos(BPAW(sx), BPAW_R.clone().multiplyScalar(S.pawK || 1)));
    legs.push(sx);
  }
  const body = cards();
  const where = (at, ok) => () => { for (let i = 0; i < 40; i++) { const s = at(); if (ok(s.p, s.n)) return s; } return null; };
  if (SIMPLE === 2 && furry) { // xa (không có vỏ lông): phủ lọn thưa khắp thân để dáng không trơn như quả trứng
    grow(body, { count: N(long ? 700 : 450), at: onEllipsoid(...B.torso), part: 'body', flow: () => V(0, -0.55, -1), len: (p, n) => (long ? (n.y < -0.4 ? 0.075 : 0.05) : 0.03) });
    grow(body, { count: N(long ? 320 : 200), at: onEllipsoid(...B.hip), part: 'body', flow: () => V(0, -0.8, -0.6), len: () => (long ? 0.06 : 0.03) });
  }
  if (long) { // Ngầu: lọn chỉ ở viền dáng (gần đã có vỏ lông làm thân tròn mịn)
    grow(body, { count: N(150), at: where(onEllipsoid(...B.torso), (p, n) => n.y < -0.35), part: 'body', flow: (p, n) => V(n.x * 0.5, -1, -0.5), len: () => 0.085, width: 0.07, lie: 0.75 }); // diềm bụng
    // Bờm ngực + cổ: lọn to, dài, chải xuống và xoè hai bên, tròn đầy như cổ áo lông.
    grow(body, { count: N(260), at: where(onEllipsoid(...B.chest), (p, n) => n.z > -0.3), part: 'mane', flow: (p, n) => V(n.x * 0.7, -1, 0.3), len: () => 0.1, width: 0.1, lie: 0.82 });
    grow(body, { count: N(170), at: onEllipsoid(...B.neck), part: 'mane', flow: (p, n) => V(n.x * 0.8, -0.8, 0.3), len: () => 0.095, width: 0.1, lie: 0.8 });
    // Vòng bờm ôm cằm: hàng lọn dưới hàm và hai bên má, chải xuống – ra trước.
    grow(body, { count: N(110), at: () => {
      const a = rr(-0.45, Math.PI + 0.45) + Math.PI, r = rr(0.085, 0.1);
      const n = V(Math.cos(a), Math.sin(a) * 0.8, 0.45).normalize();
      return { p: V(Math.cos(a) * r, 0.5 + Math.sin(a) * r * 0.8, 0.33 + rr(-0.02, 0.02)), n };
    }, part: 'mane', flow: (p, n) => V(n.x * 0.8, -0.9, 0.5), len: () => 0.09, width: 0.09, lie: 0.7 });
  } else if (short) { // Dễ thương: chỉ một viền ngực bông ngắn
    grow(body, { count: N(120), at: where(onEllipsoid(...B.chest), (p, n) => n.z > 0), part: 'mane', flow: (p, n) => V(n.x * 0.6, -1, 0.3), len: () => 0.05, width: 0.07, lie: 0.85 });
  }
  if (D?.pants) // Corgi: "quần" lông bông màu kem phủ mông tròn
    grow(body, { count: N(160), at: where(onEllipsoid(...B.hip), (p, n) => n.z < -0.25 && n.y > -0.6), part: 'pants', flow: (p, n) => V(n.x * 0.6, -1, -0.4), len: () => 0.05, width: 0.06, lie: 0.8, droop: 0.5 });
  for (const sx of legs) {
    if (long) {
      grow(body, { count: N(100), at: where(onEllipsoid(V(sx * 0.075, 0.27, -0.25), V(0.062, 0.11, 0.085)), (p, n) => n.z < 0.2), part: 'body', flow: (p, n) => V(n.x * 0.4, -1, -0.6), len: () => 0.08, width: 0.07 }); // "quần" xù
      grow(hind[sx].fur, { count: N(50), at: onTube(SHIN(sx), 0.045, 0.028, 0.15, 0.85, Math.PI * 1.1, Math.PI * 1.9), part: 'leg', flow: () => V(0, -1, -0.5), len: () => 0.045, width: 0.05, lie: 0.75 }); // khoeo
    }
    if (furry && !D) toeTufts(hind[sx].fur, BPAW(sx), BPAW_R); // chó: bàn chân gọn, không túm lông kẽ ngón
  }
  parts.body = { base: warp(mergeGeometries(bodyGeos)), fur: warp(cardGeo(body)) };
  // Chân sau: cẳng + bàn chân, gốc nhóm ở gối (nằm trong đùi nên xoay không hở). Đứng yên: y hệt khi còn đúc liền thân.
  for (const sx of [-1, 1]) parts[sx < 0 ? 'hlegR' : 'hlegL'] = { base: warp(mergeGeometries(hind[sx].geos)), fur: warp(cardGeo(hind[sx].fur)), pivot: warpV(SHIN(sx).points[0].clone()), foot: warpV(V(sx * 0.07, 0, BPAW(sx).z)) };
  // Chân trước: tách riêng để nhấc lên (liếm vuốt, vấp). Gốc nhóm ở vai.
  for (const sx of [-1, 1]) {
    const arm = FARM(sx), pc = V(sx * 0.066, 0.032, 0.2), pr = V(0.05, 0.033, 0.066).multiplyScalar(S.pawK || 1); // pawK: cỡ bàn chân
    const f = cards();
    if (furry) { // vai / bắp tay phủ đều, phần dưới chỉ có lọn "khoeo" phía sau (Ngầu); túm lông kẽ ngón
      grow(f, { count: N(long ? 60 : 40), at: onTube(arm, 0.047 * lw, 0.029 * lw, 0, 0.5), part: 'leg', flow: () => V(0, -1, -0.3), len: () => (long ? 0.05 : 0.03), width: 0.05, lie: 0.8 });
      if (long) grow(f, { count: N(50), at: onTube(arm, 0.047, 0.029, 0.5, 0.95, Math.PI * 1.15, Math.PI * 1.85), part: 'leg', flow: () => V(0, -1, -0.3), len: () => 0.04, width: 0.045, lie: 0.8 });
      if (!D) toeTufts(f, pc, pr);
    }
    parts[sx < 0 ? 'legR' : 'legL'] = { base: warp(mergeGeometries([paint(taperTube(arm, 0.047 * lw, 0.029 * lw), 'leg'), ...pawGeos(pc, pr)])), fur: warp(cardGeo(f)), pivot: warpV(V(sx * 0.065, 0.36, 0.17)), foot: warpV(V(sx * 0.066, 0, pc.z)) };
  }
  // Đầu: hộp sọ, mõm, má bầu (đệm ria), cằm, mũi, miệng, tai theo kiểu.
  const H = V(0, 0.52, 0.29), SKULL = V(...S.skull), M = S.muzzle;
  const line = (a, b, r, hex) => { // vạch mảnh từ a tới b (capsule), dùng cho miệng
    const d = b.clone().sub(a), g = new CapsuleGeometry(r, d.length(), 2, 5);
    g.applyQuaternion(new Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    return colored(g, hex);
  };
  const MOUTH = '#5b4040', nk = S.nose || 1, headGeos = [paint(ellipsoid(H, SKULL), 'head')];
  const jig = {}, mouthAt = D ? dogFace(headGeos, line, jig) : null; // chó: mõm dài, mũi đen, miệng theo kiểu (trả chỗ đặt khoang miệng / lưỡi động)
  if (!D) {
    headGeos.push(
      paint(ellipsoid(V(0, 0.495, 0.405 - M[2]), V(...M)), 'head'), // mõm
      paint(ellipsoid(V(-0.02, 0.497, 0.38), V(0.024, 0.017, 0.014)), 'head'), // má bầu (đệm ria) trái / phải
      paint(ellipsoid(V(0.02, 0.497, 0.38), V(0.024, 0.017, 0.014)), 'head'),
      paint(ellipsoid(V(0, 0.47, 0.34), V(0.035, 0.025, 0.035)), 'head'), // cằm
      colored(ellipsoid(V(0, 0.518, 0.401), V(0.0088 * nk, 0.0058 * nk, 0.0055 * nk), 10), nk > 1 ? '#c97f86' : '#e3949b')); // mũi
    if (S.mouth === 'y') headGeos.push( // miệng chữ Y ngược: nhân trung rồi tách 2 nhánh xuống
      line(V(0, 0.512, 0.404), V(0, 0.499, 0.404), 0.0013, MOUTH),
      line(V(0, 0.499, 0.405), V(-0.011, 0.492, 0.4048), 0.0013, MOUTH),
      line(V(0, 0.499, 0.405), V(0.011, 0.492, 0.4048), 0.0013, MOUTH));
    else { // miệng "ω": nhân trung ngắn + 2 vòng cung nhỏ
      headGeos.push(line(V(0, 0.513, 0.404), V(0, 0.505, 0.404), 0.0012, MOUTH));
      for (const sx of [-1, 1]) headGeos.push(colored(new TorusGeometry(0.0062, 0.0012, 4, 10, Math.PI).rotateZ(Math.PI).translate(sx * 0.0062, 0.505, 0.4035), MOUTH));
    }
  }
  const puffs = S.puffs ? [-1, 1].map((sx) => paint(ellipsoid(V(sx * 0.07, 0.497, 0.33), V(0.05, 0.04, 0.046)), 'head')) : []; // má phính tròn (Dễ thương)
  headGeos.push(...puffs.map((g) => g.clone()));
  if (S.blush) for (const sx of [-1, 1]) headGeos.push(colored(ellipsoid(V(0, 0, 0), V(0.02, 0.012, 0.007), 12).rotateY(sx * 0.6).translate(sx * 0.058, 0.506, 0.372), '#f39cad')); // má hồng (xoay quanh chính nó rồi đặt lên má)
  if (S.tooth) headGeos.push(colored(new ConeGeometry(0.0048, 0.015, 6).rotateX(Math.PI).translate(0.009, 0.486, 0.404), '#fbf7ee')); // răng khểnh
  const head = cards();
  for (const sx of [-1, 1]) {
    if (D) dogEar(headGeos, sx);
    else if (S.ear === 'lynx') { // tai to, chóp nhọn có chùm lông
      const ear = new ConeGeometry(0.045, 0.11, 10, 1); ear.scale(1, 1, 0.45); ear.rotateZ(-sx * 0.28); ear.translate(sx * 0.06, 0.635, 0.27);
      headGeos.push(paint(ear, 'head'));
      const inner = new ConeGeometry(0.03, 0.08, 8, 1); inner.scale(1, 1, 0.3); inner.rotateZ(-sx * 0.28); inner.translate(sx * 0.058, 0.628, 0.285);
      headGeos.push(colored(inner, '#e9b4b0'));
    } else if (S.ear === 'fold') { // tai cụp: nhỏ, gập về trước, nằm sát đầu
      const ear = new ConeGeometry(0.034, 0.05, 10, 1); ear.scale(1, 1, 0.5); ear.rotateX(1.3); ear.rotateZ(-sx * 0.45); ear.translate(sx * 0.064, 0.607, 0.282);
      headGeos.push(paint(ear, 'head'));
      grow(head, { count: N(8) || 2, at: () => ({ p: V(sx * (0.062 + rr(-0.008, 0.008)), 0.61 + rr(-0.004, 0.006), 0.3), n: V(sx * 0.3, 0.6, 1).normalize() }), part: 'cream', flow: () => V(sx * 0.4, 0.7, 0.6), len: () => 0.022, width: 0.02, lie: 0.4, droop: 0.2 }); // lông tơ ở tai cụp
    } else { // tai to như cánh dơi, xoè ngang
      const ear = new ConeGeometry(0.062, 0.15, 12, 1); ear.scale(1, 1, 0.32); ear.rotateZ(-sx * 0.62); ear.translate(sx * 0.088, 0.64, 0.262);
      headGeos.push(paint(ear, 'head'));
      const inner = new ConeGeometry(0.046, 0.12, 10, 1); inner.scale(1, 1, 0.22); inner.rotateZ(-sx * 0.62); inner.translate(sx * 0.085, 0.636, 0.272);
      headGeos.push(colored(inner, '#f0a7a6'));
    }
  }
  if (long) {
    // Lông đầu ngắn, chải ra sau; mặt trước lông tơ rất ngắn, má (ruff) dài xoè ngang. Quanh mắt, sống mũi và vệt sẹo để trơn.
    // Gần vệt sẹo: lông rẽ ra hai bên (hướng chải nghiêng ra xa vệt), sát vệt thì không mọc.
    grow(head, { count: N(360), at: onEllipsoid(H, SKULL), part: 'head', flow: (p, n) => { const f = n.z > 0.5 ? V(n.x, -0.3, -0.4) : V(n.x * 0.5, -0.2, -1), o = scarOff(p), d = o.length(); return n.z > 0.3 && d < 0.024 ? f.normalize().multiplyScalar(0.4).addScaledVector(o.normalize(), 1 - d / 0.024 + 0.3) : f; }, len: (p, n) => (n.z > 0.55 && p.y > 0.47 ? 0.014 : Math.abs(n.x) > 0.6 && p.y < 0.54 ? 0.06 : 0.028), width: (p, n) => (n.z > 0.55 ? 0.026 : 0.042), lie: 0.85, droop: 0.5, skip: (p, n) => (n.z > 0.5 && (Math.hypot(Math.abs(p.x) - 0.043, (p.y - 0.548) * 1.4) < 0.036 || (Math.abs(p.x) < 0.014 && p.y < 0.56))) || (n.z > 0.3 && scarOff(p).length() < 0.006) });
    grow(head, { count: N(90), at: onEllipsoid(V(0, 0.495, 0.355), V(0.062, 0.04, 0.05)), part: 'head', flow: (p, n) => V(n.x, -0.6, 0.2), len: (p, n) => (n.y < 0 ? 0.03 : 0.012), width: 0.026, skip: (p, n) => n.z > 0.7 });
    for (const sx of [-1, 1]) { // chùm lông chóp tai (lynx tip, cùng màu lông vằn) + lông tơ trong tai
      // 3 lọn mảnh (bản xa 2) mọc quanh chóp tai, mỗi lọn xoè ra một hướng rồi cong rủ nhẹ ra ngoài; ngọn mờ dần nhờ texture lọn.
      for (let k = 0, nT = SIMPLE === 2 ? 2 : 3; k < nT; k++) {
        const spread = (k - (nT - 1) / 2) * 0.5;
        grow(head, { count: 1, at: () => ({ p: V(sx * (0.07 + spread * 0.006), 0.682 + rr(0, 0.004), 0.27 + spread * 0.004), n: V(sx * 0.25, 1, 0).normalize() }), part: 'tuft', flow: () => V(sx * (0.3 + spread * 0.25), 1, -0.1 + spread * 0.2), len: () => 0.05, width: 0.011, lie: 0.35, droop: 0.35 });
      }
      grow(head, { count: N(16), at: () => ({ p: V(sx * (0.056 + rr(-0.008, 0.008)), rr(0.6, 0.65), 0.29), n: V(sx * 0.2, 0.2, 1).normalize() }), part: 'cream', flow: () => V(-sx * 0.25, 0.9, 0.4), len: () => 0.04, width: 0.026, lie: 0.35, droop: 0.3 });
    }
  } else if (short) { // Dễ thương: lông đầu ngắn mịn, má phồng tròn (lọn ngắn hai bên má)
    grow(head, { count: N(240), at: onEllipsoid(H, SKULL), part: 'head', flow: (p, n) => V(n.x * 0.6, -0.3, -0.6), len: (p, n) => (Math.abs(n.x) > 0.55 && p.y < 0.55 ? 0.035 : 0.016), width: 0.034, lie: 0.85, droop: 0.4, skip: (p, n) => n.z > 0.45 && Math.abs(p.y - 0.54) < 0.045 && Math.abs(p.x) < 0.085 });
  }
  for (const sx of [-1, 1]) for (let i = 0; i < S.whiskers; i++) { // ria mép: sợi trắng mảnh (dùng chung dải lông, rất hẹp)
    const a = V(sx * 0.03, 0.495 - i * 0.006, 0.39), d = V(sx, rr(-0.15, 0.1) - (S.fur === 'none' ? 0.25 * i : 0), 0.25).normalize(); // Ngố hài: ria lởm chởm chĩa xuống
    grow(head, { count: 1, at: () => ({ p: a, n: V(0, 0, 1) }), part: 'paw', flow: () => d, len: () => 0.1, width: 0.004, lie: 1, droop: 0.1 });
  }
  // Đầu dựng ở toạ độ gốc (màu theo vùng tính theo đó) rồi nâng lên HEAD_LIFT cho khớp thân đã nâng, rồi co / giãn theo kiểu.
  // shell: hộp sọ riêng cho lớp vỏ lông của đầu (shader bỏ vỏ lông ở mặt trước: mắt, sống mũi, mõm).
  const HO = headOff(S), lift = (g) => warp(g.translate(HO.x, HO.y, HO.z), true);
  parts.head = { base: lift(mergeGeometries(headGeos)), fur: lift(cardGeo(head)), shell: lift(puffs.length ? mergeGeometries([paint(ellipsoid(H, SKULL), 'head'), ...puffs]) : paint(ellipsoid(H, SKULL), 'head')), pivot: warpV(V(0, 0.45 + HO.y, 0.24 + HO.z), true), mouthAt,
    jig: Object.fromEntries(Object.entries(jig).map(([k, j]) => [k, { geo: lift(mergeGeometries(j.geos)), pivot: warpV(j.pivot.clone().add(HO), true) }])) }; // má xệ / lưỡi dài (Pug): khối rung riêng
  // Mắt (buildEyes): Ngầu mí trên hơi sụp, đốm sáng theo kiểu.
  const E = S.eye, { eyes, glints, lids } = buildEyes(E);
  parts.eyes = { geo: lift(mergeGeometries(eyes)), lids: lids.length ? lift(mergeGeometries(lids)) : null, glint: lift(mergeGeometries(glints)), center: warpV(V(0, E.y + HO.y, E.z + 0.002 + HO.z), true) };
  // Đuôi: lõi ống thuôn (+ chổi lông với kiểu có lông), xoè to dần rồi thon ở ngọn.
  const TAIL = new CatmullRomCurve3(S.tail.pts.map((q) => V(...q)));
  const tube = taperTube(TAIL, ...S.tail.r, 24, 8);
  const tT = new Float32Array(tube.attributes.position.count);
  for (let i = 0; i < tT.length; i++) tT[i] = Math.max(0.001, Math.floor(i / 9) / 24);
  const tail = cards();
  if (furry) grow(tail, { count: N(long ? 440 : 220), at: () => {
    const t = Math.pow(rnd(), 0.9), p = TAIL.getPoint(t), tan = TAIL.getTangent(t), a = rr(0, Math.PI * 2);
    const side = V(1, 0, 0).applyAxisAngle(tan, a), r = S.tail.r[0] * 0.94 * (1 - t * 0.3);
    return { p: p.addScaledVector(side, r), n: side, t: Math.max(0.001, t) };
  }, part: 'tail', flow: (p, n) => V(n.x * 0.4, -0.15, -1), len: (p, n) => (long ? 0.09 * Math.sin(0.25 + Math.min(1, p.t || 0.5) * 2.6) + 0.04 : 0.04), width: long ? 0.06 : 0.05, lie: 0.72, droop: long ? 0.6 : 0.3 });
  parts.tail = { base: warp(paint(tube, 'tail', tT)), fur: warp(cardGeo(tail)), root: warpV(TAIL.getPoint(0)) };
  // Áo len lệch một vai (Ngố hài): vỏ ellipsoid ôm ngực + eo, khoét cổ, hở vai trái, hở bụng / mông; sọc len đỏ – kem.
  if (S.sweater) {
    const sw = ellipsoid(V(0, 0.375, 0.04), V(0.14, 0.16, 0.29), 28).toNonIndexed(), sp = sw.attributes.position, keep = [];
    for (let t = 0; t < sp.count / 3; t++) {
      let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { x += sp.getX(t * 3 + k) / 3; y += sp.getY(t * 3 + k) / 3; z += sp.getZ(t * 3 + k) / 3; }
      if ((y > 0.47 && z > 0.1) || (x > 0.02 && y > 0.43 && z > -0.02 && z < 0.22) || z < -0.2 || y < 0.27) continue;
      keep.push(t);
    }
    const g = new BufferGeometry(), A = ['position', 'normal', 'uv'];
    for (const a of A) { const src = sw.attributes[a], n = src.itemSize, arr = new Float32Array(keep.length * 3 * n); keep.forEach((t, i) => arr.set(src.array.subarray(t * 3 * n, t * 3 * n + 3 * n), i * 3 * n)); g.setAttribute(a, new BufferAttribute(arr, n)); }
    const P = g.attributes.position, col = new Float32Array(P.count * 3), red = new Color('#c94a48'), cream = new Color('#ead9bc');
    for (let i = 0; i < P.count; i++) { const y = P.getY(i); (y < 0.3 || Math.floor(y * 22) % 2 ? red : cream).toArray(col, i * 3); } // sọc to (lưới thưa, sọc mảnh sẽ nhoè), viền gấu đỏ
    g.setAttribute('color', new BufferAttribute(col, 3)); zeroT(g);
    parts.sweater = warp(g);
  }
  return parts;
}

// Hoa đỏ cài đầu (5 cánh + nhuỵ vàng), gắn vào điểm gắn "đầu".
function flower() {
  const petals = [];
  for (let i = 0; i < 5; i++) {
    const p = new SphereGeometry(0.02, 10, 8); p.scale(1.1, 0.28, 0.8); p.translate(0, 0, 0.022); p.rotateY((i / 5) * Math.PI * 2);
    petals.push(colored(p, i % 2 ? '#e0313b' : '#f04b4f'));
  }
  petals.push(colored(new SphereGeometry(0.01, 8, 6).scale(1, 0.6, 1).translate(0, 0.008, 0), '#ffd24a'));
  const m = new Mesh(mergeGeometries(petals), new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: '#3a0508' }));
  m.rotation.set(1.05, 0, -0.35); // mặt hoa ngả ra trước, nghiêng về phía tai
  return m;
}

// ---------- Đàn ở xa (mọi loài): thân (+ lông) gộp tĩnh, mỗi kiểu 1–2 InstancedMesh, đuôi vẫy theo pha riêng từng con ----------
const phaseMerger = (count) => { const ph = new Float32Array(count); for (let i = 0; i < count; i++) ph[i] = rnd() * 6.28; const phase = new InstancedBufferAttribute(ph, 1); return (geos) => { const g = mergeGeometries(geos); g.setAttribute('aPhase', phase); return g; }; };
function herdOf(count, st, root, base, fur, o = {}) { // fur null: không có mesh lông (rắn)
  const wag = { value: 0.25 * (st.wagK || 1) }, hz = { value: st.wagHz || 1.6 }, mBase = bodyMat({ wag, hz, instanced: true, ...o });
  if (o.rough) mBase.roughness = o.rough;
  const a = new InstancedMesh(base, mBase, count), ms = [a];
  if (fur && fur.attributes.position.count > 0) { const mFur = furMat({ wag, hz, instanced: true, soft: false }); mFur.userData.base = root; ms.push(new InstancedMesh(fur, mFur, count)); }
  mBase.userData.base = root;
  for (const m of ms) m.frustumCulled = false;
  return { meshes: ms, set(i, m) { for (const x of ms) x.setMatrixAt(i, m); }, commit() { for (const x of ms) x.instanceMatrix.needsUpdate = true; }, setTime(t) { uniforms.uTime.value = t; } };
}
// Lớp vỏ lông (gần camera): mỗi khối một InstancedMesh n lớp, ma trận đơn vị (shader đẩy từng lớp ra theo pháp tuyến).
const shellLayer = (geo, mat, n, parent, list) => { const im = new InstancedMesh(geo, mat, n); for (let i = 0; i < n; i++) im.setMatrixAt(i, new Matrix4()); im.frustumCulled = false; im.userData.own = true; parent.add(im); list.push(im); };

// ---------- Phần chung của mọi con gần camera (mèo / chó / heo, ngỗng, rắn) ----------
const ease = (x) => x * x * (3 - 2 * x), ramp = (k, a, b) => ease(clamp((k - a) / (b - a), 0, 1));
// Đáy mô hình so với mặt sân (y = 0) khi thân xoay quanh gốc ở mặt đất. groundSamples lấy đỉnh rải đều (~400 mỗi khối: chóp tai, đỉnh đầu khi ngửa bụng) trên các khối da
// (bỏ lông, vỏ lông), gom theo nhóm khớp gần nhất trong movers (chân, đầu: con trực tiếp của grp) hoặc grp; toạ độ trong nhóm đó.
const groundSamples = (grp, ok, movers = [], per = 400) => {
  grp.updateMatrixWorld(true);
  const sets = new Map([[grp, []]]), m = new Matrix4(), v = new Vector3();
  for (const g of movers) sets.set(g, []);
  grp.traverse((o) => {
    if (!o.isMesh || !ok(o)) return;
    let g = o.parent; while (g && !sets.has(g)) g = g.parent;
    const pos = o.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / per)), out = sets.get(g);
    m.copy(g.matrixWorld).invert().multiply(o.matrixWorld);
    for (let i = 0; i < pos.count; i += step) { v.fromBufferAttribute(pos, i).applyMatrix4(m); out.push(v.x, v.y, v.z); }
  });
  return [...sets].filter(([, a]) => a.length).map(([g, a]) => ({ g: g === grp ? null : g, a: new Float32Array(a) }));
};
// Độ nhấc thêm cho grp (đã đặt xoay / dời, khớp chân / đầu đã đặt) để điểm thấp nhất không dưới mặt sân; lie (0..1) = mức nằm hẳn:
// kéo thân đang lơ lửng xuống chạm sân. Chỉ chạy lúc đang làm hoạt ảnh nằm (vài nghìn phép nhân / khung hình cho một con).
const _gm = new Matrix4();
const groundLift = (grp, sets, lie) => {
  grp.updateMatrix(); let y = Infinity;
  for (const { g, a } of sets) {
    if (g) g.updateMatrix();
    const e = g ? _gm.multiplyMatrices(grp.matrix, g.matrix).elements : grp.matrix.elements;
    for (let i = 0; i < a.length; i += 3) y = Math.min(y, e[1] * a[i] + e[5] * a[i + 1] + e[9] * a[i + 2] + e[13]);
  }
  return y < 0 ? -y : -y * lie;
};
// Nhóm xoay quanh điểm pv (toạ độ cha): [nhóm ngoài để xoay / co giãn, nhóm trong để gắn hình học dựng ở toạ độ gốc].
const pivotGroup = (pv, parent) => { const g = new Group(); g.position.copy(pv); const inner = new Group(); inner.position.copy(pv).multiplyScalar(-1); g.add(inner); parent.add(g); return [g, inner]; };
const ownMesh = (geo, mat, parent) => { const m = new Mesh(geo, mat); m.userData.own = true; parent.add(m); return m; }; // own: con này tạo, dispose giải phóng
const disposeOwn = (root) => root.traverse((o) => { if (!o.userData.own) return; o.material?.dispose?.(); if (o.userData.ownGeo) o.geometry.dispose(); });
// Nhìn theo chuột (giới hạn quay ±yl, cúi / ngẩng ±0,35) và chạy một hoạt ảnh theo tên (LEN: độ dài từng hoạt ảnh của loài).
const petApi = (look, s, LEN, yl) => ({ lookAt(yaw, pitch) { look.set(clamp(yaw, -yl, yl), clamp(pitch, -0.35, 0.35)); }, play(name) { if (LEN[name]) { s.act = name; s.actT = 0; } }, has: (name) => !!LEN[name] });
const idleState = (gap) => ({ blinkAt: 2 + Math.random() * 3, blinkT: -1, act: null, actT: 0, nextIdle: gap + Math.random() * gap });
// Hoạt ảnh nhàn rỗi theo kiểu: tự làm khi rảnh gap..2·gap giây (bấm nút thì play()).
const pickIdle = (s, st, t, gap) => { if (!s.act && t > s.nextIdle) { s.act = st.idle[Math.floor(Math.random() * st.idle.length)]; s.actT = 0; s.nextIdle = t + gap + Math.random() * gap; } };
// Chớp mắt mỗi blinkGap..blinkGap+4 s (st.blink: thời gian chớp, Dễ thương chớp chậm); trả độ mở mắt (1 mở). pick: chọn luôn hoạt ảnh nhàn rỗi.
function tickIdle(s, st, t, dt, gap, blinkGap = 2, pick = true) {
  if (t > s.blinkAt) { s.blinkT = 0; s.blinkAt = t + blinkGap + Math.random() * 4; }
  let lid = 1;
  if (s.blinkT >= 0) { s.blinkT += dt; lid = s.blinkT < st.blink ? Math.abs(Math.cos((s.blinkT / st.blink) * Math.PI)) * 0.9 + 0.1 : 1; if (s.blinkT > st.blink) s.blinkT = -1; }
  if (pick) pickIdle(s, st, t, gap);
  return lid;
}

// ---------- Dáng đi (G0): chu kỳ bước theo QUÃNG ĐƯỜNG, không theo thời gian ----------
// Vườn gọi pet.gait(phase, amount, run) mỗi khung: phase = quãng đường đã đi / stride (mod 1), amount 0..1 (đứng → đi, êm 0,3 s),
// run 0..1 (đi → chạy). Mỗi chân: duty phần chu kỳ chạm đất, bàn chân lùi đúng bằng quãng thân tiến (không trượt), còn lại nhấc theo
// cung. "IK" đơn giản: nhóm chân xoay quanh vai / gối cho bàn chân tới điểm đích rồi co / giãn dọc chân cho chạm đúng mặt sân.
// Thứ tự chân: [sau trái, trước trái, sau phải, trước phải] (trái = +x của pet).
const G_ORDER = [[0, 0.5], [0, 0.5]]; // ngỗng: trái, phải
const ORDER = { walk: [0, 0.25, 0.5, 0.75], lateral: [0, 0.15, 0.5, 0.65], trot: [0, 0.5, 0.5, 1] };
// Độ dài một chu kỳ bước (m) khi đi; chạy dài gấp 1,35. Bốn chân ≈ 1,15 × chiều dài chân trước (mèo 0,41, chó Vện 0,53, heo Nanh 0,33).
// Chân ngắn bước ngắn nên tần số cao (Bánh Mì 0,205 m: ở 1 m/s gần 5 bước / s, "lon ton" như thiết kế ×1,4), sàn 0,16 m (Ục Ịch).
export const strideOf = (style) => { const st = STYLES[style]; return st.species === 'goose' ? 0.22 : st.species === 'snake' ? 0.6 : Math.max(0.16, 0.41 * st.legK); };
const legSolve = (g, pv, foot) => ({ g, py: pv.y, pz: pv.z, fy: foot.y, fz: foot.z, rz: foot.z - pv.z, ry: pv.y - foot.y });
// Đặt bàn chân của chân k tới (fz + dz, fy + dy) trong toạ độ cha của nhóm chân: co / giãn dọc trục y của chân (s) rồi xoay quanh x;
// tính đúng cả độ lệch z của bàn chân so với gốc nên bàn chân tới đúng điểm (không trượt vì co giãn).
const footTo = (k, dz, dy) => {
  const vz = k.fz + dz - k.pz, vy = k.fy + dy - k.py, s = Math.sqrt(Math.max(1e-6, vz * vz + vy * vy - k.rz * k.rz)) / k.ry;
  k.g.rotation.set(Math.atan2(-vz, -vy) - Math.atan2(-k.rz, s * k.ry), 0, 0); k.g.scale.set(1, s, 1);
};
const frac = (x) => x - Math.floor(x);
// Vị trí bàn chân theo pha riêng u: trả [dz, nhấc]. half: nửa quãng chạm đất; lift: độ cao nhấc tối đa.
const _ft = [0, 0];
function footCycle(u, duty, half, lift) {
  if (u < duty) { _ft[0] = half - (u / duty) * 2 * half; _ft[1] = 0; }
  else { const k = (u - duty) / (1 - duty), e = k * k * (3 - 2 * k); _ft[0] = -half + 2 * half * e; _ft[1] = Math.sin(k * Math.PI) * lift; }
  return _ft;
}
const gaitState = () => ({ ph: 0, amt: 0, run: 0 });
// Dùng chung cho vườn và phòng thử: cộng pha theo quãng đường thật ds (m) và góc quay dyaw (rad, quay tại chỗ thì chân "dậm",
// 0,12 m mỗi rad); amount lên / về 0 trong ~0,3 s (dừng: chân về tư thế đứng trong khoảng 1 bước); chạy khi được bảo chạy hoặc
// nhanh hơn 1,4 m/s. g: { ph, amt, run, spd } của từng pet (tạo bằng {}). Nhảy cóc > 1 m (tua giờ, đổi chỗ) không tính là bước.
export function advanceGait(g, stride, ds, dyaw, dt, wantRun = false) {
  if (!(ds < 1)) ds = 0;
  const step = ds + Math.abs(dyaw) * 0.12, k = Math.min(1, dt * 10);
  g.spd = (g.spd || 0) + ((dt > 0 ? ds / dt : 0) - (g.spd || 0)) * k;
  g.run = (g.run || 0) + ((wantRun || g.spd > 1.4 ? 1 : 0) - (g.run || 0)) * Math.min(1, dt / 0.4);
  g.ph = frac((g.ph || 0) + step / (stride * (1 + 0.35 * g.run)));
  const want = dt > 0 ? Math.min(1, step / dt / 0.12) : 0;
  g.amt = (g.amt || 0) + (want - (g.amt || 0)) * Math.min(1, dt / 0.3);
  if (g.amt < 0.002) g.amt = 0;
  return g;
}
// Áp chu kỳ cho n chân (legs[i] khớp với order[i]); dyBase: bù độ nhún của thân (chân gắn trong thân). Trả nửa quãng chạm đất.
function stepLegs(gs, list, stride, order, dyBase) {
  const a = gs.amt, run = gs.run, duty = 0.6 - 0.15 * run, half = (duty * stride * (1 + 0.35 * run)) / 2;
  for (let i = 0; i < list.length; i++) {
    const k = list[i]; if (!k) continue;
    if (a < 0.001) { footTo(k, 0, dyBase); continue; }
    const o = order[0][i] + (order[1][i] - order[0][i]) * run, f = footCycle(frac(gs.ph - o), duty, half, k.ry * (0.14 + 0.08 * run));
    footTo(k, f[0] * a, f[1] * a + dyBase);
  }
}

// ---------- Ngỗng: khung 2 chân có cánh (toạ độ như mèo: mặt +z, gốc ở mặt đất giữa thân) ----------
// Thân trứng + ức + đuôi vểnh (đuôi vẫy bằng shader như mèo); 2 cánh xếp hai bên (nhóm xoay quanh vai để vỗ / xoè);
// 2 chân cam + bàn chân màng (nhóm xoay quanh hông); cổ là SkinnedMesh ống thon dọc đường cong, mỗi điểm cổ một xương;
// đầu gắn vào xương cuối: sọ, má, mỏ trên (+ móng mỏ), mỏ dưới tách riêng (há mỏ), u trán, yếm, mắt nhìn ngang.
const webFoot = () => { // bàn chân màng: 3 ngón xoè, mép màng cong lõm giữa các ngón
  const sh = new Shape();
  sh.moveTo(0, -0.012); sh.lineTo(-0.032, 0.05); sh.quadraticCurveTo(-0.016, 0.04, 0, 0.064); sh.quadraticCurveTo(0.016, 0.04, 0.032, 0.05); sh.lineTo(0, -0.012);
  return new ExtrudeGeometry(sh, { depth: 0.007, bevelEnabled: false, curveSegments: 4 }).rotateX(Math.PI / 2).translate(0, 0.007, 0);
};
function buildGoose(style, lod = 1, simple = 0) {
  S = STYLES[style]; seed = 13; SIMPLE = simple; SEG = simple === 2 ? 10 : simple ? 14 : 22;
  GC = Object.fromEntries(Object.entries(S.col).map(([k, v]) => [k, new Color(v)]));
  WHITE = new Color(S.white); PEACH = new Color(S.peach);
  const N = (k) => Math.round(k * lod), [bw, bh, bl] = S.body, by = S.legH + bh * 0.85, bz = -0.02, parts = {};
  const where = (at, ok) => () => { for (let i = 0; i < 40; i++) { const s = at(); if (ok(s.p, s.n)) return s; } return null; };
  const BODY = [V(0, by, bz), V(bw, bh, bl)], BREAST = [V(0, by - 0.015, bz + bl * 0.45), V(...S.breast)];
  const tail = ellipsoid(V(0, 0, 0), V(bw * 0.42, bh * 0.28, bl * 0.36), 12).rotateX(-0.55).translate(0, by + bh * 0.3, bz - bl * 0.92);
  const tp = tail.attributes.position, tT = new Float32Array(tp.count), z0 = bz - bl * 0.62;
  for (let i = 0; i < tp.count; i++) tT[i] = clamp((z0 - tp.getZ(i)) / (bl * 0.6), 0.001, 1); // aT dọc đuôi: gốc ít, chóp vẫy nhiều
  const bodyGeos = [paint(ellipsoid(...BODY), 'body'), paint(ellipsoid(...BREAST), 'body'), paint(tail, 'tail', tT)];
  const body = cards();
  if (S.plume) { // Bông: lông xoăn bồng bềnh phủ lưng, sườn (chải ra sau rồi rủ xuống), ức bông ngắn
    grow(body, { count: N(360), at: where(onEllipsoid(...BODY), (p, n) => n.y > -0.25), part: 'curl', flow: (p, n) => V(n.x * 0.6, 0.5, -1), len: () => 0.075, width: 0.06, lie: 0.65, droop: 1.3 });
    grow(body, { count: N(120), at: onEllipsoid(...BREAST), part: 'curl', flow: (p, n) => V(n.x * 0.5, -1, 0.3), len: () => 0.05, width: 0.05, lie: 0.8, droop: 0.6 });
  }
  for (const sx of [-1, 1]) {
    bodyGeos.push(paint(ellipsoid(V(sx * 0.06, by - bh * 0.55, bz + 0.02), V(0.045, 0.05, 0.06), 12), 'body')); // đùi (lông phủ, không cử động)
    const wc = V(sx * bw * 0.8, by + bh * 0.28, bz - 0.02), wr = V(0.03, bh * 0.6, bl * 0.82);
    const w = ellipsoid(V(0, 0, 0), wr, 18).rotateX(0.14).rotateY(sx * 0.07).translate(wc.x, wc.y, wc.z);
    const tip = ellipsoid(V(0, 0, 0), V(0.02, 0.028, bl * 0.42), 10).rotateX(0.32).translate(sx * bw * 0.5, by + bh * 0.5, bz - bl * 0.85); // lông cánh sơ cấp chéo trên đuôi
    const f = cards();
    if (S.plume) grow(f, { count: N(150), at: where(onEllipsoid(wc, wr), (p, n) => n.x * sx > -0.2), part: 'curl', flow: (p, n) => V(sx * 0.3, 0.3, -1), len: () => 0.09, width: 0.06, lie: 0.7, droop: 1.4 });
    parts[sx < 0 ? 'wingR' : 'wingL'] = { base: mergeGeometries([paint(w, 'wing'), paint(tip, 'tip')]), fur: cardGeo(f), pivot: V(sx * bw * 0.78, by + bh * 0.5, bz + bl * 0.5) };
    const hip = V(sx * 0.055, by - bh * 0.6, bz + 0.03), ank = V(sx * 0.062, 0.022, bz + 0.05);
    const leg = taperTube(new CatmullRomCurve3([hip, V(sx * 0.058, (hip.y + ank.y) / 2, bz + 0.02), ank]), 0.02, 0.014, 8, 8);
    parts[sx < 0 ? 'legR' : 'legL'] = { base: mergeGeometries([paint(leg, 'leg'), paint(webFoot().translate(ank.x, 0, ank.z - 0.008), 'leg')]), pivot: hip, foot: V(ank.x, 0, ank.z) };
  }
  parts.body = { base: mergeGeometries(bodyGeos), fur: cardGeo(body) };
  parts.tailRoot = V(0, by + bh * 0.3, z0);
  // Cổ: ống thon dọc đường cong; aN = vị trí dọc cổ (0 gốc → 1 đầu) để gán trọng số xương ở createGoose.
  const nb = V(0, by + bh * 0.45, bz + bl * 0.62), NC = new CatmullRomCurve3(S.neck.pts.map((q) => V(...q).add(nb))), nSeg = 20, nRad = 10;
  const tube = taperTube(NC, ...S.neck.r, nSeg, nRad), aN = new Float32Array(tube.attributes.position.count);
  for (let i = 0; i < aN.length; i++) aN[i] = Math.floor(i / (nRad + 1)) / nSeg;
  tube.setAttribute('aN', new BufferAttribute(aN, 1));
  const nBones = S.neck.pts.length, bones = Array.from({ length: nBones }, (_, i) => NC.getPointAt(i / (nBones - 1)));
  parts.neck = { geo: paint(tube, 'neck'), bones, base: nb };
  // Đầu (toạ độ nghỉ), gắn ở khớp J = đầu cổ.
  const J = bones[nBones - 1], [hx, hh, hz] = S.headR, H = J.clone().add(V(0, 0.018, 0.028)), [bL, bW, bH] = S.bill, b0 = H.z + hz * 0.7;
  const headGeos = [paint(ellipsoid(H, V(hx, hh, hz)), 'head'), paint(ellipsoid(V(0, H.y - 0.012, H.z + hz * 0.35), V(hx * 0.8, hh * 0.6, hz * 0.7), 14), 'head'),
    paint(ellipsoid(V(0, H.y - 0.006, b0 + bL * 0.45), V(bW, bH * 0.5, bL * 0.55), 16), 'bill'), // mỏ trên
    colored(ellipsoid(V(0, H.y - 0.006, b0 + bL * 0.96), V(bW * 0.5, bH * 0.3, bL * 0.08), 8), '#3a2a20')]; // móng mỏ
  for (const sx of [-1, 1]) headGeos.push(colored(ellipsoid(V(sx * bW * 0.35, H.y - 0.006 + bH * 0.4, b0 + bL * 0.6), V(0.0035, 0.002, 0.006), 6), '#1a1210')); // lỗ mũi
  if (S.knob) headGeos.push(paint(ellipsoid(V(0, H.y + 0.012 + S.knob * 0.35, b0 - 0.004), V(S.knob * 0.85, S.knob * 0.75, S.knob * 0.8), 14), 'knob'));
  if (S.dewlap) headGeos.push(paint(ellipsoid(V(0, H.y - hh - S.dewlap * 0.3, H.z - 0.012), V(0.026, S.dewlap * 0.6, 0.034), 12), 'neck'));
  const head = cards();
  if (S.plume) grow(head, { count: N(70), at: where(onEllipsoid(H, V(hx, hh, hz)), (p, n) => n.z < 0.4), part: 'curl', flow: (p, n) => V(n.x * 0.5, 0.2, -1), len: () => 0.025, width: 0.03, lie: 0.75, droop: 0.5 });
  const E = { ...S.eye, y: H.y + S.eye.y, z: H.z + S.eye.z }, { eyes, glints, lids } = buildEyes(E);
  parts.head = { base: mergeGeometries(headGeos), fur: cardGeo(head), pivot: J, H };
  parts.jaw = { geo: paint(ellipsoid(V(0, H.y - 0.016, b0 + bL * 0.42), V(bW * 0.85, bH * 0.32, bL * 0.5), 14), 'bill'), pivot: V(0, H.y - 0.012, b0) };
  parts.eyes = { geo: mergeGeometries(eyes), lids: lids.length ? mergeGeometries(lids) : null, glint: mergeGeometries(glints), center: V(0, E.y, E.z) };
  return parts;
}
const scaleAbout = (g, pv, k) => g.clone().translate(-pv.x, -pv.y, -pv.z).scale(k, k, k).translate(pv.x, pv.y, pv.z);
const stripped = (g, ...names) => { const c = g.clone(); for (const n of names) c.deleteAttribute(n); return c; };

// Một con ngỗng (cùng giao diện với createCat): rig > thân (cổ, cánh, đầu theo thân) + 2 chân (đứng yên khi thân nhún / ưỡn).
function createGoose({ style, lod = 'full', shells = true }) {
  const P = shared(style, lod), st = STYLES[style], full = lod === 'full', SHELLS = full ? st.shells || 10 : 5;
  S = st;
  const wag = { value: 0.25 }, hz = { value: st.wagHz || 1.6 }, fea = st.feather ? { wrinkle: 'feather' } : {};
  const mk = (o = {}) => { const m = bodyMat({ wag, hz, ...o }); m.userData.base = P.tailRoot; return m; };
  const mBody = mk(fea), mPlain = mk(), mFur = furMat({ wag, hz }); mFur.userData.base = P.tailRoot;
  const root = new Group(), rig = new Group(), torso = new Group();
  root.add(rig); rig.add(torso);
  const mesh = ownMesh;
  const furOk = (g) => g.attributes.position.count > 0;
  mesh(P.body.base, mBody, torso); if (furOk(P.body.fur)) mesh(P.body.fur, mFur, torso);
  const wings = {}, legs = {}, layers = [[P.body.base, torso]];
  for (const k of ['wingL', 'wingR']) { const [g, inner] = pivotGroup(P[k].pivot, torso); mesh(P[k].base, mBody, inner); if (furOk(P[k].fur)) mesh(P[k].fur, mFur, inner); wings[k] = g; if (full) layers.push([P[k].base, inner]); }
  for (const k of ['legL', 'legR']) { const [g, inner] = pivotGroup(P[k].pivot, rig); mesh(P[k].base, mPlain, inner); legs[k] = g; }
  const gs = gaitState(), gLegs = [legSolve(legs.legL, P.legL.pivot, P.legL.foot), legSolve(legs.legR, P.legR.pivot, P.legR.foot)], stride = strideOf(style);
  // Cổ: trọng số 2 xương gần nhất theo aN (tuyến tính).
  const ng = P.neck.geo.clone(), an = ng.attributes.aN, nB = P.neck.bones.length, si = new Uint16Array(an.count * 4), sw = new Float32Array(an.count * 4);
  for (let i = 0; i < an.count; i++) { const f = an.getX(i) * (nB - 1), a = Math.min(nB - 2, Math.floor(f)), w = f - a; si[i * 4] = a; si[i * 4 + 1] = a + 1; sw[i * 4] = 1 - w; sw[i * 4 + 1] = w; }
  ng.setAttribute('skinIndex', new Uint16BufferAttribute(si, 4)); ng.setAttribute('skinWeight', new Float32BufferAttribute(sw, 4));
  const bones = P.neck.bones.map(() => new Bone());
  bones.forEach((b, i) => { b.position.copy(P.neck.bones[i]); if (i) { b.position.sub(P.neck.bones[i - 1]); bones[i - 1].add(b); } });
  const neck = new SkinnedMesh(ng, mk(fea)); neck.add(bones[0]); neck.updateMatrixWorld(true); neck.bind(new Skeleton(bones));
  neck.frustumCulled = false; neck.userData = { own: true, ownGeo: true }; torso.add(neck);
  // Đầu theo xương cuối; nhóm đầu xoay quanh khớp cổ – đầu (nhìn theo chuột), phóng theo st.head.
  const headG = new Group(), headIn = new Group(); headIn.position.copy(P.head.pivot).multiplyScalar(-1); headG.add(headIn); bones[nB - 1].add(headG);
  headG.scale.setScalar(st.head);
  mesh(P.head.base, mPlain, headIn); if (furOk(P.head.fur)) mesh(P.head.fur, mFur, headIn);
  const [jaw, jawIn] = pivotGroup(P.jaw.pivot, headIn); mesh(P.jaw.geo, mPlain, jawIn);
  const [eyesG, eyeInner] = pivotGroup(P.eyes.center, headIn);
  const eMat = eyeMat(st); mesh(P.eyes.geo, eMat, eyeInner); if (P.eyes.lids) mesh(P.eyes.lids, mPlain, eyeInner);
  const glint = mesh(P.eyes.glint, new MeshBasicMaterial({ color: '#ffffff' }), eyeInner);
  // Điểm gắn: đầu / mặt tính từ tâm đầu, cổ tính từ gốc cổ (gắn vào xương cổ thứ 2 để đi theo cổ), lưng toạ độ thân.
  const sockets = {}, H = P.head.H;
  const sock = (name, parent, pos) => { const o = new Object3D(); o.name = `socket:${name}`; o.position.copy(pos); parent.add(o); sockets[name] = o; };
  sock('head', headIn, V(...st.sock.head).add(H)); sock('face', headIn, V(...st.sock.face).add(H));
  sock('neck', bones[1], V(...st.sock.neck).add(P.neck.base).sub(P.neck.bones[1])); sock('back', torso, V(...st.sock.back));
  const shellMeshes = [];
  if (shells && st.shell) { // Bông: vỏ lông tơ trên thân (+ 2 cánh ở bản đầy đủ)
    const sm = patch(Object.assign(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: ENV }), { userData: { wag, hz, base: P.tailRoot } }), { shells: SHELLS, len: st.shell });
    for (const [geo, parent] of layers) shellLayer(geo, sm, SHELLS, parent, shellMeshes);
  }
  const look = new Vector2(), lookNow = new Vector2();
  const s = idleState(10);
  const LEN = { patrol: 3.4, honk: 1.8, flap: 2.2, hiss: 2.6, fluff: 1.8, tilt: 2.2, bounce: 1.6, flapjoy: 2.4 };
  const openWings = (a, flap = 0) => { wings.wingL.rotation.z = a + flap; wings.wingR.rotation.z = -(a + flap); };
  return {
    root, sockets, wag, style, acts: st.idle, headAt: H.clone(), stride, gaitLegs: gLegs,
    setShells(on) { for (const m of shellMeshes) m.visible = on; },
    gait(ph, amt, run = 0) { gs.ph = ph; gs.amt = amt; gs.run = run; },
    ...petApi(look, s, LEN, 0.8),
    update(t, dt) {
      uniforms.uTime.value = t;
      const br = Math.sin(t * Math.PI * 2 * 0.3);
      torso.scale.set(1 + br * 0.01, 1 + br * 0.015, 1); torso.position.set(0, 0, 0); torso.rotation.set(0, 0, 0); rig.position.set(0, 0, 0);
      lookNow.lerp(look, 1 - Math.exp(-dt * 4));
      bones.forEach((b, i) => b.rotation.set(0, i === 0 ? lookNow.x * 0.25 : 0, (st.wobble ? 0.07 : 0.02) * Math.sin(t * 1.1 + i * 1.3))); // cổ đung đưa (Cổ Cò uốn lượn rõ)
      headG.rotation.set(-lookNow.y, lookNow.x * 0.75, Math.sin(t * 0.7) * 0.03);
      wag.value = (0.22 + 0.12 * Math.sin(t * 0.23)) * (st.wagK || 1);
      let lid = tickIdle(s, st, t, dt, 10, 2, gs.amt < 0.3); // đang đi: không tự làm hoạt ảnh nhàn rỗi, bỏ hoạt ảnh đang dở
      if (gs.amt >= 0.3) s.act = null;
      openWings(0); jaw.rotation.set(0, 0, 0);
      stepLegs(gs, gLegs, stride, G_ORDER, 0);
      if (gs.amt > 0.001) { // lạch bạch: thân nghiêng về chân đang chạm ±8°, nhún 2 lần / chu kỳ, cổ gật; chạy thì cánh hé và đập 3 Hz
        const a = gs.amt, w = Math.PI * 2 * gs.ph;
        torso.rotation.z = -0.14 * Math.sin(w) * a; torso.position.y = 0.008 * (0.5 + 0.5 * Math.cos(2 * w)) * a * (1 + gs.run);
        bones[0].rotation.x += 0.1 * Math.sin(2 * w + 0.8) * a; headG.rotation.x -= 0.06 * Math.sin(2 * w + 0.8) * a; wag.value += 0.2 * a;
        if (gs.run > 0.01) openWings(0.35 * gs.run * a, 0.18 * Math.sin(t * Math.PI * 6) * gs.run * a);
      }
      if (s.act) {
        s.actT += dt;
        const k = s.actT, L = LEN[s.act], w = Math.sin(Math.min(1, k / L) * Math.PI);
        if (s.act === 'patrol') { // Thống Lĩnh đi tuần: ưỡn ngực, bước tại chỗ, cổ thẳng, ngó hai bên
          const f = Math.sin(k * 7); torso.rotation.x = -0.08 * w; rig.position.y = 0.012 * Math.abs(f) * w;
          legs.legL.rotation.x = 0.45 * f * w; legs.legR.rotation.x = -0.45 * f * w; bones[0].rotation.x -= 0.12 * w; headG.rotation.y += 0.55 * Math.sin(k * 1.8) * w;
        } else if (s.act === 'honk') { // kêu "QUÁC": vươn cổ ra trước, ngửa đầu, há mỏ giật; Cổ Cò cổ lắc lạc giọng
          bones[0].rotation.x += 0.32 * w; bones[1].rotation.x -= 0.15 * w; headG.rotation.x -= 0.35 * w;
          jaw.rotation.x = 0.45 * w * (0.6 + 0.4 * Math.abs(Math.sin(k * 14)));
          if (st.wobble) bones.forEach((b, i) => { b.rotation.z += 0.16 * Math.sin(k * 11 + i * 1.7) * w; });
        } else if (s.act === 'flapjoy') { // chơi: vỗ cánh PHẠCH PHẠCH 6 nhịp xoè hết cỡ, nhấc bổng ≤ 15 cm trong 0,5 s, cổ lắc, honk
          const lift = Math.sin(Math.PI * Math.min(1, Math.max(0, (k - 0.8) / 0.5)));
          openWings(1.25 * w, 0.6 * Math.sin(k * 2 * Math.PI * 2.6) * w); rig.position.y = 0.03 * w + 0.12 * lift; bones[0].rotation.x -= 0.2 * w;
          headG.rotation.x -= 0.15 * w; headG.rotation.z += 0.25 * Math.sin(k * 9) * w; jaw.rotation.x = 0.35 * w * Math.max(0, Math.sin(k * 7));
        } else if (s.act === 'flap') { // vỗ cánh 3 nhịp, nhổm người, ngẩng đầu
          openWings(1.0 * w, 0.35 * Math.sin(k * 15) * w); rig.position.y = 0.02 * w; bones[0].rotation.x -= 0.15 * w; headG.rotation.x -= 0.1 * w;
        } else if (s.act === 'hiss') { // Cổ Cò doạ: hạ cổ chĩa thẳng ra trước, đầu ngang, há mỏ rít, xoè nửa cánh, chồm tới
          bones[0].rotation.x += 0.95 * w; if (bones[2]) bones[2].rotation.x -= 0.45 * w; headG.rotation.x -= 0.55 * w; headG.rotation.y += 0.05 * Math.sin(k * 30) * w;
          jaw.rotation.x = 0.35 * w; openWings(0.5 * w); torso.rotation.x = 0.1 * w; lid = Math.min(lid, 1 - 0.3 * w);
        } else if (s.act === 'fluff') { // Bông rũ lông: lắc mình nhanh tắt dần, phồng người, cánh hé
          torso.rotation.z = 0.12 * Math.sin(k * 28) * (1 - ramp(k, 0, L)); torso.scale.multiplyScalar(1 + 0.04 * w); openWings(0.22 * w); headG.rotation.z += 0.2 * Math.sin(k * 28) * w;
        } else if (s.act === 'tilt') { headG.rotation.z += 0.45 * w; headG.rotation.x -= 0.08 * w; }
        else if (s.act === 'bounce') { rig.position.y = 0.035 * Math.abs(Math.sin((k / L) * Math.PI * 3)) * (1 - (k / L) * 0.5); openWings(0.15 * Math.abs(Math.sin((k / L) * Math.PI * 3))); }
        if (k > L) s.act = null;
      }
      eyesG.scale.set(1, lid, 1);
    },
    dispose() { disposeOwn(root); },
  };
}
// Đàn ngỗng ở xa: tư thế nghỉ gộp tĩnh (cổ không xương), 2 InstancedMesh như đàn mèo.
function createGooseHerd(count, style) {
  const P = shared(style, 'far'), st = STYLES[style];
  const mk = phaseMerger(count), J = P.head.pivot, big = (g) => scaleAbout(g, J, st.head);
  const base = mk([P.body.base, P.wingL.base, P.wingR.base, P.legL.base, P.legR.base, stripped(P.neck.geo, 'aN'), big(P.head.base), big(P.jaw.geo),
    big(stripped(P.eyes.geo, 'aEye', 'aSide')), ...(P.eyes.lids ? [big(P.eyes.lids)] : [])]);
  return herdOf(count, st, P.tailRoot, base, mk([P.body.fur, P.wingL.fur, P.wingR.fur, big(P.head.fur)]), st.feather ? { wrinkle: 'feather' } : {});
}

// ---------- Rắn: ống mềm có xương dọc đường cong, đầu riêng ----------
// Thân dựng một lần mỗi kiểu × mức chi tiết (vòng ring × radial): đỉnh gán 2 xương gần nhất theo vị trí dọc thân, màu theo vảy (bands / blotch / spots).
// Xương xếp chuỗi từ đuôi tới đầu, KHÔNG xoay ở tư thế nghỉ (đường cong nằm sẵn trong hình học); hoạt ảnh chỉ xoay nhẹ quanh trục đứng
// của từng khớp theo sóng chạy dọc thân (uốn lượn) và xoay quanh trục ngang ở những khớp cuối để ngóc đầu.
const SNAKE_N = 16, SNAKE_K = 1.6; // SNAKE_K: phóng cả con (đường cong, bán kính, đầu) cho cùng tầm vóc pet khác
const SNAKE_LOD = { full: [96, 12], mid: [64, 10], far: [44, 8] };
const hash2 = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
function snakeColor(P, t, up, a, c) {
  const sm = smoothstep, belly = sm(-up, 0.25, 0.65);
  c.set(P.base);
  if (P.type === 'bands') { const f = (t * 20) % 1, k = sm(f, 0.0, 0.08) * (1 - sm(f, 0.22, 0.3)) * sm(t, 0.04, 0.2) * (1 - 0.6 * sm(t, 0.9, 1)); c.lerp(new Color(P.band), k * 0.85); }
  else if (P.type === 'blotch') { const f = (t * 15) % 1, k = sm(Math.sin(f * Math.PI * 2 - 1.2), 0.1, 0.55) * sm(up, -0.1, 0.5) * sm(t, 0.05, 0.12) * (1 - sm(t, 0.9, 0.96)); c.lerp(new Color(P.band), k * 0.9); }
  else { const h = hash2(Math.floor(t * 22), Math.floor(a * 2.2)), f = (t * 22) % 1, k = (h > 0.62 ? 1 : 0) * sm(Math.sin(f * Math.PI), 0.3, 0.7) * sm(up, -0.3, 0.2); c.lerp(new Color(P.band), k * 0.9); }
  return c.lerp(new Color(P.belly), belly);
}
function buildSnake(style, lod = 1, simple = 0, lodName = 'full') {
  S = STYLES[style]; seed = 17; SIMPLE = simple;
  const [rings, rad] = SNAKE_LOD[lodName], curve = new CatmullRomCurve3(S.path.map((q) => V(...q).multiplyScalar(SNAKE_K))), fr = curve.computeFrenetFrames(rings, false);
  const pos = [], col = [], idx = [], si = [], sw = [], tmp = new Color(), dir = V(0, 0, 0), ctr = V(0, 0, 0);
  const profile = (t) => (t < 0.35 ? 0.08 + 0.92 * Math.pow(t / 0.35, 0.8) : t < 0.8 ? 1 + 0.07 * Math.sin((t - 0.35) * 7) : lerp(1, S.neck, (t - 0.8) / 0.2));
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, r = S.r * SNAKE_K * profile(t), N = fr.normals[i], B = fr.binormals[i];
    curve.getPointAt(t, ctr);
    for (let j = 0; j <= rad; j++) {
      const a = (j / rad) * Math.PI * 2;
      dir.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
      pos.push(ctr.x + dir.x * r, ctr.y + dir.y * r, ctr.z + dir.z * r);
      snakeColor(S.pat, t, dir.y, a, tmp); col.push(tmp.r, tmp.g, tmp.b);
      const f = t * (SNAKE_N - 1), i0 = Math.min(SNAKE_N - 2, Math.floor(f)), w = f - i0;
      si.push(i0, i0 + 1, 0, 0); sw.push(1 - w, w, 0, 0);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('color', new Float32BufferAttribute(col, 3));
  zeroT(g);
  g.setAttribute('skinIndex', new Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new Float32BufferAttribute(sw, 4));
  g.setIndex(idx); g.computeVertexNormals();
  const bonePts = Array.from({ length: SNAKE_N }, (_, i) => curve.getPointAt(i / (SNAKE_N - 1)));
  // Đầu (toạ độ đầu: gốc ở khớp cổ, mặt +z): sọ dẹt, mõm, cằm, má, mũi hếch (Hếch); lưỡi chẻ đôi là khối riêng.
  const [hx, hy, hz] = S.skull, P = S.pat, hc = P.head, belly = P.belly, z0 = hz * 0.75;
  const headGeos = [colored(ellipsoid(V(0, 0, z0), V(hx, hy, hz), 18), hc), colored(ellipsoid(V(0, -hy * 0.35, z0 + hz * 0.45), V(hx * 0.72, hy * 0.6, hz * 0.7), 14), hc), colored(ellipsoid(V(0, -hy * 0.7, z0 + hz * 0.3), V(hx * 0.8, hy * 0.35, hz * 0.8), 12), belly)];
  if (S.cheeks) for (const sx of [-1, 1]) headGeos.push(colored(ellipsoid(V(sx * hx * 0.7, -hy * 0.35, z0 + hz * 0.2), V(hx * 0.42, hy * 0.6, hz * 0.5), 12), hc));
  if (S.upturn) { // mũi hếch: chóp vểnh lên trước
    headGeos.push(colored(ellipsoid(V(0, 0, 0), V(hx * 0.45, hy * 0.32, hz * 0.34), 10).rotateX(-0.75).translate(0, hy * 0.55, z0 + hz * 1.0), hc)); }
  for (const sx of [-1, 1]) headGeos.push(colored(ellipsoid(V(sx * hx * 0.22, hy * 0.1, z0 + hz * 1.03), V(0.0035, 0.0025, 0.0025), 6), '#150d0a')); // lỗ mũi
  headGeos.push(colored(new CapsuleGeometry(0.0013, hx * 1.1, 2, 5).rotateZ(Math.PI / 2).translate(0, -hy * 0.45, z0 + hz * 0.85), '#2a1612')); // khe miệng
  const E = { ...S.eye, y: S.eye.y, z: S.eye.z + z0 * 0.5 }, { eyes, glints } = buildEyes(E);
  const tongue = [-1, 1].flatMap((sx) => [new CapsuleGeometry(0.0022, 0.03, 2, 5).rotateX(Math.PI / 2).rotateY(sx * 0.25).translate(sx * 0.004, 0, 0.026)]).concat([new CapsuleGeometry(0.0026, 0.026, 2, 5).rotateX(Math.PI / 2).translate(0, 0, 0.012)]);
  const tg = mergeGeometries(tongue.map((x) => colored(x, '#d6293c')));
  const head = mergeGeometries(headGeos), headPivotZ = z0 + hz * 0.95;
  let hood = null; // mang: đĩa dẹt, mặt trước nhạt có vệt khoanh, viền sẫm (tô màu ở cỡ chưa phóng, phóng SNAKE_K sau)
  if (S.hood) {
    hood = ellipsoid(V(0, 0, 0), V(0.085, 0.11, 0.012), 18); const hp = hood.attributes.position, hcol = new Float32Array(hp.count * 3), cc = new Color();
    for (let i = 0; i < hp.count; i++) { const x = hp.getX(i) / 0.085, y = hp.getY(i) / 0.11, rr2 = Math.hypot(x, y); cc.set(P.base).lerp(new Color(P.belly), hp.getZ(i) > 0 ? 0.85 * (1 - smoothstep(rr2, 0.55, 0.85)) : 0); if (hp.getZ(i) > 0 && Math.abs(y + 0.15 + 0.4 * x * x) < 0.08) cc.set(P.band); cc.toArray(hcol, i * 3); }
    hood.setAttribute('color', new BufferAttribute(hcol, 3)); zeroT(hood); hood = hood.scale(SNAKE_K, SNAKE_K, SNAKE_K).toNonIndexed();
  }
  return { body: g, bonePts, head, headTop: V(0, 0, 0), eyes: mergeGeometries(eyes), glint: mergeGeometries(glints), tongue: tg, tongueAt: V(0, -hy * 0.45, headPivotZ), hood, curveEnd: bonePts[SNAKE_N - 1].clone(), E };
}
// ---------- Rắn trườn theo vệt (G0+): thân bám đúng đường đầu đã đi ----------
// Đốt "dẫn" L = đốt cuối còn sát đất (sau nó là phần ngóc: cổ Vương Xà, đầu Bé Nút / Hếch), đặt trước gốc con một đoạn, lắc ngang
// A·sin(2π·phase) (phase theo quãng đường, bước sóng = stride 0,6 m) nên vệt đầu là đường sin; vệt ghi vào bộ đệm (toạ độ cha của root,
// mỗi 1,5 cm một điểm, tối đa 256 điểm). Mỗi đốt sát đất đặt lên vệt ở đúng khoảng cách (dọc thân, như dáng nghỉ) sau đốt dẫn, quay
// theo tiếp tuyến vệt: sóng đứng yên trên sân, chạy từ đầu xuống đuôi so với thân, đổi hướng thì thân cong theo đường vòng. Phần ngóc
// gắn cứng theo đốt dẫn, quay theo hướng trung bình 0,3 m cuối của vệt (đầu không lắc theo từng nhịp sóng). Tư thế vệt trộn với dáng
// nghỉ theo w (lên 0,25 s, về 1,1 s, êm): dừng thì thân thu dần về dáng riêng của kiểu (Vương Xà ngóc, Bé Nút cuộn, Hếch).
// A = 0,05 + 0,05·min(1, tốc độ / 1,5) m (lao nhanh uốn mạnh); mỗi đốt nhổm nhẹ ở đỉnh sóng (ma sát / nhún).
const TRAIL = 256, TSTEP = 0.015;
function snakeTrail(P, bones) {
  const N = bones.length, R = P.bonePts, y0 = R[0].y;
  let L = 0; for (let i = 0; i < N; i++) if (R[i].y < y0 + 0.12) L = i; else break;
  const arc = [0]; for (let i = 1; i < N; i++) arc.push(arc[i - 1] + R[i].distanceTo(R[i - 1]));
  const dBack = R.map((_, i) => arc[L] - arc[i]); // khoảng cách dọc thân từ đốt i tới đốt dẫn
  const ryaw = R.map((_, i) => { const a = R[Math.max(0, i - 1)], b = R[Math.min(N - 1, i + 1)]; return Math.atan2(b.x - a.x, b.z - a.z); });
  const rest = R.map((p, i) => (i ? p.clone().sub(R[i - 1]) : p.clone()));
  const zLead = Math.max(0.12, R[L].z), len = dBack[0] + 0.3;
  const xs = new Float32Array(TRAIL), zs = new Float32Array(TRAIL), px = new Float32Array(N), pz = new Float32Array(N), py = new Float32Array(N), Y = new Float32Array(N);
  const st = { head: 0, n: 0, w: 0, spd: 0, rx: NaN, rz: 0, moved: 0 };
  const push = (x, z) => { st.head = (st.head + 1) % TRAIL; xs[st.head] = x; zs[st.head] = z; if (st.n < TRAIL) st.n++; };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  return {
    L, st,
    step(root, gs, t, dt) {
      const rp = root.position, yaw = root.rotation.y, c = Math.cos(yaw), sn = Math.sin(yaw);
      const jump = Number.isNaN(st.rx) ? Infinity : Math.hypot(rp.x - st.rx, rp.z - st.rz);
      st.spd += ((dt > 0 && jump < 1 ? jump / dt : 0) - st.spd) * Math.min(1, dt * 6); st.rx = rp.x; st.rz = rp.z;
      const A = (0.05 + 0.05 * Math.min(1, st.spd / 1.5)) * gs.amt, off = A * Math.sin(Math.PI * 2 * gs.ph);
      const lx = rp.x + c * off + sn * zLead, lz = rp.z - sn * off + c * zLead; // đốt dẫn (toạ độ cha)
      if (!st.n || jump > 0.8 || Math.hypot(lx - xs[st.head], lz - zs[st.head]) > 0.8) { // mới / nhảy cóc: vệt thẳng sau lưng
        st.n = 0; for (let d = len; d >= 0; d -= TSTEP * 3) push(lx - sn * d, lz - c * d);
      } else if (Math.hypot(lx - xs[st.head], lz - zs[st.head]) > TSTEP) push(lx, lz);
      const want = gs.amt > 0.05 ? 1 : 0, k = want > st.w ? dt / 0.25 : dt / 1.1;
      st.w = want > st.w ? Math.min(1, st.w + k) : Math.max(0, st.w - k);
      const w = st.w * st.w * (3 - 2 * st.w);
      if (w < 0.001) { for (let i = 0; i < N; i++) { bones[i].position.copy(rest[i]); bones[i].rotation.set(0, 0, 0); } return 0; }
      // Đi ngược vệt từ đốt dẫn, đặt các đốt sát đất (L → 0) ở khoảng cách dBack.
      let ax = lx, az = lz, acc = 0, j = st.head, left = st.n, i = L, dx = 0, dz = 0;
      while (i >= 0) {
        if (left > 0) { const bx = xs[j], bz = zs[j], sl = Math.hypot(bx - ax, bz - az);
          if (acc + sl < dBack[i]) { if (sl > 1e-6) { dx = (bx - ax) / sl; dz = (bz - az) / sl; } acc += sl; ax = bx; az = bz; j = (j - 1 + TRAIL) % TRAIL; left--; continue; }
          const u = sl > 1e-6 ? (dBack[i] - acc) / sl : 0; if (sl > 1e-6) { dx = (bx - ax) / sl; dz = (bz - az) / sl; }
          px[i] = ax + (bx - ax) * u; pz[i] = az + (bz - az) * u;
        } else { const e = dBack[i] - acc; px[i] = ax + dx * e; pz[i] = az + dz * e; } // hết vệt: kéo thẳng
        i--;
      }
      // Sang toạ độ root, hướng theo tiếp tuyến (đốt kề bên), nhổm nhẹ ở đỉnh sóng.
      for (let i = 0; i <= L; i++) { const ox = px[i] - rp.x, oz = pz[i] - rp.z; px[i] = c * ox - sn * oz; pz[i] = sn * ox + c * oz; }
      for (let i = 0; i <= L; i++) {
        const a = Math.max(0, i - 1), b = i === L ? L : i + 1, hd = i === L ? Math.atan2(px[L] - px[Math.max(0, L - 2)], pz[L] - pz[Math.max(0, L - 2)]) : Math.atan2(px[b] - px[a], pz[b] - pz[a]);
        Y[i] = wrap(hd - ryaw[i]); py[i] = y0 + 0.007 * gs.amt * Math.max(0, Math.sin(Math.PI * 4 * (gs.ph - dBack[i] / 0.6)));
      }
      for (let i = L + 1; i < N; i++) { // phần ngóc: gắn cứng theo đốt dẫn
        const q = R[i].clone().sub(R[L]), cy = Math.cos(Y[L]), sy = Math.sin(Y[L]);
        px[i] = px[L] + cy * q.x + sy * q.z; pz[i] = pz[L] - sy * q.x + cy * q.z; py[i] = py[L] + q.y; Y[i] = Y[L];
      }
      for (let i = 0; i < N; i++) { // vị trí / góc cục bộ trong chuỗi xương, trộn với dáng nghỉ
        let lxp = px[i], lyp = py[i], lzp = pz[i], ly = Y[i];
        if (i) { const ox = px[i] - px[i - 1], oz = pz[i] - pz[i - 1], cy = Math.cos(Y[i - 1]), sy = Math.sin(Y[i - 1]); lxp = cy * ox - sy * oz; lzp = sy * ox + cy * oz; lyp = py[i] - py[i - 1]; ly = wrap(Y[i] - Y[i - 1]); }
        bones[i].position.set(rest[i].x + (lxp - rest[i].x) * w, rest[i].y + (lyp - rest[i].y) * w, rest[i].z + (lzp - rest[i].z) * w); bones[i].rotation.set(0, ly * w, 0);
      }
      return w;
    },
  };
}
const headBase = (S2) => { const q = new Euler(S2.headRot[0], S2.headRot[1], 0); return q; };
function createSnake({ style, lod = 'full' }) {
  const P = shared(style, lod), st = STYLES[style];
  S = st;
  const wag = { value: 0 }, hz = { value: 1 };
  const mat = bodyMat({ wag, hz }); mat.roughness = 0.45; mat.userData.base = V(0, 0, 0);
  const root = new Group(), rig = new Group(); root.add(rig);
  const mesh = ownMesh;
  const bones = P.bonePts.map(() => new Bone());
  bones.forEach((b, i) => { b.position.copy(P.bonePts[i]); if (i) { b.position.sub(P.bonePts[i - 1]); bones[i - 1].add(b); } });
  const bg = P.body.clone(), body = new SkinnedMesh(bg, mat);
  body.add(bones[0]); body.updateMatrixWorld(true); body.bind(new Skeleton(bones)); body.frustumCulled = false; body.userData = { own: true, ownGeo: true }; rig.add(body);
  const last = bones[SNAKE_N - 1], headG = new Group(), headIn = new Group();
  headG.scale.setScalar(st.head * SNAKE_K); headG.rotation.set(...st.headRot, 0, 'YXZ'); last.add(headG); headG.add(headIn);
  const hm = mesh(P.head, mat, headIn);
  const [eyesG, eyeIn] = pivotGroup(V(0, P.E.y, P.E.z), headIn); // chớp mắt: co dọc quanh tâm mắt
  const eMat = eyeMat(st); mesh(P.eyes, eMat, eyeIn); mesh(P.glint, new MeshBasicMaterial({ color: '#ffffff' }), eyeIn);
  const tongue = mesh(P.tongue, new MeshStandardMaterial({ color: '#d6293c', roughness: 0.5 }), headIn); tongue.position.copy(P.tongueAt); tongue.scale.z = st.tongue || 0.001; tongue.visible = !!st.tongue;
  let hood = null; // mang: nhóm gắn xương cách đầu 2 khớp, phẳng, quay mặt về +z; xoè bằng scale.x
  if (P.hood) { const hb = bones[SNAKE_N - 2], c = P.bonePts[SNAKE_N - 2].clone().lerp(P.bonePts[SNAKE_N - 1], 0.2).sub(P.bonePts[SNAKE_N - 2]); hood = mesh(P.hood, mat, hb); hood.position.copy(c).add(V(0, 0.02, 0.03)); hood.rotation.x = -0.1; hood.scale.set(0.6, 1, 1); }
  const sockets = {}, sock = (name, parent, pos) => { const o = new Object3D(); o.name = `socket:${name}`; o.position.copy(pos); parent.add(o); sockets[name] = o; };
  sock('head', headIn, V(...st.sock.head)); sock('face', headIn, V(...st.sock.face)); for (const n of ['neck', 'back']) { // gắn vào xương gần nhất để đồ đeo đi theo thân uốn lượn
    const q = V(...st.sock[n]).multiplyScalar(SNAKE_K); let bi = 0; P.bonePts.forEach((b, i) => { if (b.distanceTo(q) < P.bonePts[bi].distanceTo(q)) bi = i; });
    const wp = new Vector3(); bones[bi].getWorldPosition(wp); sock(n, bones[bi], q.sub(wp));
  }
  // Giả chết (lật ngửa): đo ~200 đỉnh da đã uốn theo xương (thân) + đầu, theo toạ độ root, để thân và đầu đang ngóc không chìm xuống sân.
  const skinIx = [], headPts = [], sv = new Vector3(), sInv = new Matrix4();
  for (let i = 0, n = bg.attributes.position.count, st2 = Math.max(1, Math.floor(n / 160)); i < n; i += st2) skinIx.push(i);
  for (let i = 0, a = hm.geometry.attributes.position, st2 = Math.max(1, Math.floor(a.count / 40)); i < a.count; i += st2) headPts.push(new Vector3().fromBufferAttribute(a, i));
  const snakeLift = (lie) => {
    root.updateMatrixWorld(true); sInv.copy(root.matrixWorld).invert(); let y = Infinity;
    for (const i of skinIx) { body.getVertexPosition(i, sv); y = Math.min(y, sv.applyMatrix4(body.matrixWorld).applyMatrix4(sInv).y); } // đỉnh đã skin (toạ độ của body)
    for (const q of headPts) y = Math.min(y, sv.copy(q).applyMatrix4(hm.matrixWorld).applyMatrix4(sInv).y);
    return y < 0 ? -y : -y * lie;
  };
  const look = new Vector2(), lookNow = new Vector2(), s = idleState(8);
  const LEN = { sway: 3.4, hood: 3, tongue: 2.2, peek: 3.2, playdead: 4.6, stiff: 2.2, boing: 1.8 };
  const he = P.curveEnd.clone(), headY = he.y + 0.06, gs = gaitState(), stride = strideOf(style), trail = snakeTrail(P, bones);
  let wasW = 0;
  return {
    root, sockets, wag, style, acts: st.idle, headAt: V(he.x, headY, he.z + 0.05), stride,
    setShells() {}, ...petApi(look, s, LEN, 0.7),
    gait(ph, amt, run = 0) { gs.ph = ph; gs.amt = amt; gs.run = run; },
    update(t, dt) {
      uniforms.uTime.value = t;
      lookNow.lerp(look, 1 - Math.exp(-dt * 4));
      // Trườn: thân bám vệt đầu (snakeTrail); đứng: sóng uốn lượn chậm chạy dọc thân như cũ, mờ dần khi đang trườn.
      const ga = gs.amt, tw = trail.step(root, gs, t, dt);
      for (let i = 1; i < SNAKE_N; i++) { const k = i / SNAKE_N; bones[i].rotation.y += st.wave * Math.sin(t * 1.3 - i * 0.55) * (1 - 0.75 * k * k) * (1 - tw); }
      if (wasW > 0.6 && tw < wasW && ga < 0.05 && !s.act) { s.act = 'sway'; s.actT = 0; } // vừa dừng: ngóc đầu nhìn quanh, lè lưỡi
      wasW = tw;
      rig.rotation.set(0, 0, 0); rig.position.set(0, 0, 0); rig.scale.set(1, 1 + 0.012 * Math.sin(t * 1.9), 1);
      headG.rotation.set(st.headRot[0] - lookNow.y * 0.7, st.headRot[1] + lookNow.x * 0.8, Math.sin(t * 0.8) * 0.03, 'YXZ');
      rig.position.y = snakeLift(1); // bụng rắn áp sân: trườn không chìm 3–4 cm, trăn cuộn không nổi 3,5 cm (giả chết tự đặt lại bên dưới)
      let lid = tickIdle(s, st, t, dt, 8, 2.5, ga < 0.3); if (ga >= 0.3) s.act = null;
      let flick = st.tongue ? 0.35 + 0.65 * Math.max(0, Math.sin(t * 1.7)) ** 6 : 0;
      if (ga > 0.3) flick = Math.max(flick, Math.max(0, Math.sin(t * 5.3)) ** 8); // đang trườn: lè lưỡi dò đường
      if (hood) hood.scale.set(0.6 + 0.04 * Math.sin(t * 1.9), 1, 1);
      if (s.act) {
        s.actT += dt;
        const k = s.actT, L = LEN[s.act], w = Math.sin(Math.min(1, k / L) * Math.PI), w2 = Math.min(1, w * 2.5);
        if (s.act === 'sway') { // ngóc đầu lên, đầu đưa qua lại nhìn quanh, lưỡi thè chậm
          for (let i = SNAKE_N - 5; i < SNAKE_N; i++) bones[i].rotation.y += 0.1 * Math.sin(k * 1.9) * w * (i - (SNAKE_N - 6)) / 5; headG.rotation.x -= 0.15 * w; flick = Math.max(flick, w2 * (0.6 + 0.4 * Math.sin(k * 5)));
        } else if (s.act === 'hood') { // xoè mang: mang bè ra, đầu ngẩng, rít (há miệng = lưỡi thè nhanh)
          if (hood) hood.scale.set(0.6 + 0.8 * w2, 1 + 0.15 * w2, 1); headG.rotation.x -= 0.25 * w2; flick = Math.max(flick, w2 * Math.abs(Math.sin(k * 14)));
        } else if (s.act === 'tongue') { flick = Math.max(flick, w2 * (0.5 + 0.5 * Math.abs(Math.sin(k * 9))));
        } else if (s.act === 'peek') { // Bé Nút: đầu thụt vào giữa cuộn rồi ló lên nhìn quanh, chớp mắt chậm
          for (let i = SNAKE_N - 3; i < SNAKE_N; i++) bones[i].rotation.x = 0.35 * (1 - w2) * (i - (SNAKE_N - 4)) / 3 - 0.0; headG.rotation.x += 0.25 * (1 - w2) - 0.1 * w2; headG.rotation.z += 0.25 * Math.sin(k * 2.2) * w; lid = Math.min(lid, 1 - 0.4 * Math.max(0, Math.sin(k * 6)) * w);
        } else if (s.act === 'stiff') { // bấm đuôi: cứng đơ như khúc gỗ 1,5 s (thân thôi uốn, đầu ngẩng cứng, mắt tròn), rồi mềm lại thở phào
          const f = ramp(k, 0.05, 0.2) * (1 - ramp(k, 1.6, 2.1));
          for (const b of bones) b.rotation.y *= 1 - f; headG.rotation.x -= 0.25 * f; eyesG.scale.set(1 + 0.3 * f, 1 + 0.3 * f, 1); lid = 1; flick = 0;
          rig.scale.y = 1 - 0.04 * ramp(k, 1.6, 1.8) * (1 - ramp(k, 1.8, 2.2)); // thở phào
        } else if (s.act === 'boing') { // sướng ố dề: cả thân rung như lò xo, lưỡi thè liên tục, đầu lắc
          for (let i = 1; i < SNAKE_N; i++) bones[i].rotation.y += 0.16 * w * Math.sin(k * 22 + i * 0.9);
          rig.scale.y *= 1 + 0.1 * w * Math.sin(k * 26); headG.rotation.z += 0.2 * w * Math.sin(k * 13); flick = 1; if (hood) hood.scale.x = Math.max(hood.scale.x, 0.6 + 0.7 * w);
        } else if (s.act === 'playdead') { // Hếch giật mình giả chết 2 s: lật ngửa (thân cong chữ S nằm phẳng, lật nửa vòng sẽ dựng đứng thân), lưỡi thè, rồi tự lật lại ngó quanh như không có gì
          const up = ramp(k, 0.2, 0.6) * (1 - ramp(k, 2.8, 3.3));
          for (let i = SNAKE_N - 4; i < SNAKE_N; i++) bones[i].rotation.x += 0.35 * up;
          rig.rotation.z = Math.PI * up; rig.position.y = 0; rig.position.y = snakeLift(1) + 0.04 * Math.sin(up * Math.PI); // đầu đang ngóc không chìm xuống sân, nằm thì áp sát sân
          flick = 1; lid = Math.min(lid, 1 - 0.9 * up);
          if (k > 3.3) headG.rotation.y += 0.5 * Math.sin((k - 3.3) * 5) * (1 - ramp(k, 3.8, 4.4));
        }
        if (k > L) s.act = null;
      }
      tongue.visible = flick > 0.02; tongue.scale.set(1, 1, Math.max(0.001, flick)); if (s.act !== 'stiff') eyesG.scale.set(1, lid, 1);
      body.updateMatrixWorld(true);
    },
    dispose() { body.skeleton.dispose(); disposeOwn(root); },
  };
}
function createSnakeHerd(count, style) {
  const P = shared(style, 'far'), st = STYLES[style], g = P.body.clone();
  g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight');
  const m = new Matrix4().compose(P.curveEnd, new Quaternion().setFromEuler(new Euler(st.headRot[0], st.headRot[1], 0, 'YXZ')), V(st.head * SNAKE_K, st.head * SNAKE_K, st.head * SNAKE_K));
  const eg = P.eyes.clone(); eg.deleteAttribute('aEye'); eg.deleteAttribute('aSide');
  const parts = [g, P.head.clone().applyMatrix4(m), eg.applyMatrix4(m), P.glint.clone().applyMatrix4(m), ...(st.tongue ? [P.tongue.clone().translate(P.tongueAt.x, P.tongueAt.y, P.tongueAt.z).applyMatrix4(m)] : [])];
  const KEEP = ['position', 'normal', 'color', 'aT']; // gộp được: chỉ giữ thuộc tính chung (thân không có uv, mắt có aEye / aSide)
  const base = mergeGeometries(parts.map((q) => {
    q = q.index ? q.toNonIndexed() : q;
    for (const n of Object.keys(q.attributes)) if (!KEEP.includes(n)) q.deleteAttribute(n);
    if (!q.attributes.color) q.setAttribute('color', new BufferAttribute(new Float32Array(q.attributes.position.count * 3).fill(0.85), 3)); // đốm sáng mắt: trắng
    if (!q.attributes.aT) zeroT(q);
    return q;
  }));
  base.setAttribute('aPhase', new InstancedBufferAttribute(new Float32Array(count), 1));
  return herdOf(count, { wagK: 0 }, V(0, 0, 0), base, null, { rough: 0.45 });
}

const SHARED = {};
// 3 mức mỗi kiểu: full (xem 1 con), mid (6 con gần camera trong đàn), far (cả đàn instanced: ít lông, lọn 1 mảnh, khối thô).
// Dựng lười: kiểu nào được dùng mới dựng.
const shared = (style, lod) => ((SHARED[style] ||= {})[lod] ||= (STYLES[style].species === 'snake' ? (st, l, sp) => buildSnake(st, l, sp, lod) : STYLES[style].species === 'goose' ? buildGoose : buildParts)(style, ...{ full: [1, 0], mid: [0.45, 1], far: [0.22, 2] }[lod]));

// Một con mèo (gần camera): các nhóm có trục xoay riêng cho hoạt ảnh. style: 'ngau' | 'cute' | 'goofy'.
export function createCat({ style = 'ngau', lod = 'full', shells = true } = {}) {
  if (STYLES[style].species === 'goose') return createGoose({ style, lod, shells });
  if (STYLES[style].species === 'snake') return createSnake({ style, lod });
  const P = shared(style, lod), st = STYLES[style], full = lod === 'full', SHELLS = full ? st.shells || 10 : 5;
  S = st;
  const wag = { value: 0.28 }, hz = { value: st.wagHz || 1.6 }, dr = drop();
  const mkBody = (o = {}) => { const m = bodyMat({ wag, hz, ...o }); m.userData.base = P.tail.root; if (st.fur === 'none') m.roughness = 0.42; return m; }; // da trụi: hơi bóng như có lớp mỡ
  const mBody = mkBody(st.wrinkle === true ? { wrinkle: 'body', drop: dr } : {}), mFur = furMat({ wag, hz }), mPlain = mkBody(); // wrinkle: true = da nhăn cả thân (Sphynx), 'pug' = chỉ trán
  mFur.userData.base = P.tail.root;
  const root = new Group(), torso = new Group();
  root.add(torso);
  const mesh = ownMesh;
  const furOk = (g) => g.attributes.position.count > 0; // kiểu trụi lông: thân / đuôi / chân không có lọn (đầu vẫn có ria)
  mesh(P.body.base, mBody, torso); if (furOk(P.body.fur)) mesh(P.body.fur, mFur, torso);
  const [tailG, tailIn] = pivotGroup(P.tail.root, torso); // khớp gốc đuôi: ngồi / nằm thì nhấc đuôi khỏi sân (đuôi vẫy vẫn bằng shader, theo toạ độ của khối)
  mesh(P.tail.base, mPlain, tailIn); if (furOk(P.tail.fur)) mesh(P.tail.fur, mFur, tailIn);
  // Nhóm xoay quanh vai (chân trước) và quanh cổ (đầu).
  const legs = {}, legIn = {};
  for (const k of ['legL', 'legR', 'hlegL', 'hlegR']) { const [g, inner] = pivotGroup(P[k].pivot, torso); mesh(P[k].base, mPlain, inner); if (furOk(P[k].fur)) mesh(P[k].fur, mFur, inner); legs[k] = g; legIn[k] = inner; }
  // Dáng đi: 4 chân theo thứ tự [sau trái, trước trái, sau phải, trước phải]; mèo đi lateral, chó / heo đi chéo 4 nhịp; chạy là trot.
  const gs = gaitState(), stride = strideOf(style), sp = st.species, hipH = P.legL.pivot.y;
  const cLegs = ['hlegL', 'legL', 'hlegR', 'legR'].map((k) => legSolve(legs[k], P[k].pivot, P[k].foot));
  const ORD = [sp === 'cat' ? ORDER.lateral : ORDER.walk, ORDER.trot];
  const SWAY = style === 'corgi' ? 0.07 : 0.035, NOD = sp === 'dog' ? 0.06 : sp === 'pig' ? 0.04 : 0.025, WAGW = sp === 'dog' ? 0.45 : sp === 'pig' ? 0.3 : -0.05;
  const [headG, headIn] = pivotGroup(P.head.pivot, torso);
  headG.scale.setScalar(st.head);
  mesh(P.head.base, mkBody({ scar: !!st.scar, ...(st.wrinkle ? { wrinkle: st.wrinkle === true ? 'head' : st.wrinkle, drop: dr } : {}) }), headIn);
  if (furOk(P.head.fur)) mesh(P.head.fur, mFur, headIn);
  const jig = {}; // má xệ, lưỡi dài (Pug): nhóm xoay / co giãn quanh chỗ dính vào mặt
  for (const [k, j] of Object.entries(P.head.jig || {})) { const [g, inner] = pivotGroup(j.pivot, headIn); mesh(j.geo, mPlain, inner); jig[k] = g; }
  const [eyesG, eyeInner] = pivotGroup(P.eyes.center, headIn);
  const eMat = eyeMat(st); mesh(P.eyes.geo, eMat, eyeInner); if (P.eyes.lids) mesh(P.eyes.lids, mPlain, eyeInner);
  const glint = mesh(P.eyes.glint, new MeshBasicMaterial({ color: '#ffffff' }), eyeInner);
  // Miệng ngáp (khoang hồng sẫm) và lưỡi: bình thường ẩn.
  // Chó: đặt theo mõm (mouthAt), lưỡi to hơn và rủ xuống khi thở hổn hển.
  const HO = headOff(st), hy = HO.y - dr, MA = P.head.mouthAt || { m: V(0, 0.478, 0.386), t: V(0, 0.47, 0.4), k: 1 }, TZ = MA.t.z + HO.z;
  const mouth = new Mesh(new SphereGeometry(0.03 * MA.k, 12, 8).scale(1, 0.8, 0.5), new MeshStandardMaterial({ color: '#7d2b36', roughness: 0.5 }));
  mouth.position.set(MA.m.x, MA.m.y + hy, MA.m.z + HO.z); mouth.visible = false; headIn.add(mouth); mouth.userData = { own: true, ownGeo: true };
  const tongue = new Mesh(new SphereGeometry(0.012 * MA.k, 10, 6).scale(1, 0.35, 1.4), new MeshStandardMaterial({ color: '#e07a86', roughness: 0.4 }));
  tongue.position.set(MA.t.x, MA.t.y + hy, TZ); tongue.visible = false; headIn.add(tongue); tongue.userData = { own: true, ownGeo: true };
  // Điểm gắn đồ mặc (head / face / neck / back), chỉnh riêng từng kiểu (STYLES.sock).
  const sockets = {};
  const sock = (name, parent, head) => { const o = new Object3D(); o.name = `socket:${name}`; const q = st.sock[name]; o.position.copy(warpV(head ? V(q[0], q[1], q[2]).add(HO) : V(...q), head)); parent.add(o); sockets[name] = o; return o; };
  sock('head', headIn, true).userData.sp = sp; sock('face', headIn, true); sock('neck', torso); sock('back', torso); // head.userData.sp: loài (đồ mùa chỉnh theo loài)
  if (st.flower) { const f = flower(); f.userData = { own: true, ownGeo: true }; sockets.head.add(f); }
  if (P.sweater) { const m = mesh(P.sweater, mPlain, sockets.back); m.position.copy(sockets.back.position).multiplyScalar(-1); } // áo len mặc ở điểm gắn "lưng"
  // Lớp vỏ lông (gần camera): thân, lõi đuôi, 2 chân trước, hộp sọ (bỏ ở mặt trước để không che mắt / mũi), mỗi khối một InstancedMesh.
  const shellMeshes = [];
  if (shells && st.shell) {
    const shellMat = (face) => { const m = patch(Object.assign(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: ENV }), { userData: { wag, hz, base: P.tail.root } }), { shells: SHELLS, face, scar: face && !!st.scar, len: st.shell, fz: st.headFwd || 0 }); return m; };
    const sm = shellMat(false), smFace = shellMat(true);
    const layers = [[P.body.base, torso, sm], [P.tail.base, tailIn, sm], [P.hlegL.base, legIn.hlegL, sm], [P.hlegR.base, legIn.hlegR, sm]]; // bản vừa (con gần trong đàn): thân + đuôi + cẳng sau (trước đây đúc liền thân)
    if (full) layers.push([P.legL.base, legIn.legL, sm], [P.legR.base, legIn.legR, sm], [P.head.shell, headIn, smFace]);
    for (const [geo, parent, mat] of layers) shellLayer(geo, mat, SHELLS, parent, shellMeshes);
  }
  // Điểm mẫu trên da (thân, đuôi, đầu, 4 chân; hệ toạ độ thân lúc đứng yên) để giữ đáy mô hình trên mặt sân khi ngã nằm (flop):
  // tư thế xoay thân quanh gốc ở mặt đất, mỗi kiểu to nhỏ khác nhau nên không dùng hằng số nhấc thân chung (lỗi "lún" 28/10).
  const skin = groundSamples(torso, (o) => !!o.userData.own && !o.isInstancedMesh && o.material !== mFur, [legs.legL, legs.legR, legs.hlegL, legs.hlegR, headG, tailG]);
  // Ngửa bụng (ảnh mèo lơ lửng chổng đầu): lưng (thân + đuôi) phải áp sân; đầu vốn cao hơn thân lúc đứng nên lật ra nằm DƯỚI lưng
  // trước đây kéo cả con lên cho đầu chạm sân. Giờ: đặt độ cao theo lưng, rồi dời đầu về phía bụng (lên trên khi đã lật) cho má chạm sân ngang lưng.
  // Lông (thẻ lông, không kể vỏ instanced): ảnh mèo ngồi phịch / lật dở "lún chân" là lông đùi, lông bụng cắm sâu 5–8 cm dù da đã chạm sân.
  // Mọi hoạt ảnh: lông được ép xuống sân tối đa FUR_TOL, sâu hơn thì nhấc cả thân (con lông dày nằm trên lớp lông của nó).
  const furSet = groundSamples(torso, (o) => !!o.userData.own && !o.isInstancedMesh && o.material === mFur, [legs.legL, legs.legR, legs.hlegL, legs.hlegR, headG, tailG], 3000), FUR_TOL = 0.012; // lông lấy dày (chóp thẻ lông mới là điểm thấp)
  const backSet = skin.filter((x) => !x.g || x.g === tailG), headSet = skin.filter((x) => x.g === headG), HEAD0 = headG.position.clone(), HEAD_MAX = 0.9 * HEAD0.y, headFur = furSet.filter((x) => x.g === headG);
  const hipV = new Vector3(), TAIL_UP = 0.8, WALLOW_N = 3, WALLOW_S = 1.4; // heo lăn bùn: số vòng (chủ sản phẩm: 2–4), thời gian lăn (≥ 2 vòng / s) // ngã phịch: đuôi nhấc lên (rad) khi ngồi, đuôi dài (Maine Coon) không cắm xuống sân rồi kéo cả thân lên
  const sitHind = (w) => { torso.updateMatrix(); for (const k of ['hlegL', 'hlegR']) {
    const g = legs[k], ry = P[k].pivot.y - P[k].foot.y, h = hipV.copy(P[k].pivot).applyMatrix4(torso.matrix).y;
    g.rotation.x -= torso.rotation.x * w; g.scale.y *= 1 + (clamp(h / ry, 0.35, 1) - 1) * w;
  } };
  const look = new Vector2(), lookNow = new Vector2();
  const s = idleState(10);
  const LEN = { yawn: 2.4, lick: 3.2, tilt: 2.2, bounce: 1.6, tongue: 2.6, wink: 2.2, sneeze: 1.5, trip: 2.6, alert: 3.2, pant: 3.4, wiggle: 2.4, wheeze: 3, nosey: 2.6, flop: 4.2, snort: 1.6, snore: 4.2, belly: 3.4, wallow: 3 };
  const cat = {
    root, sockets, wag, style, acts: st.idle, headAt: V(0, 0.535 + hy, 0.3 + HO.z), stride, gaitLegs: cLegs, // gaitLegs: để phòng thử đo bàn chân có trượt không
    rig: { head: headG, legs: Object.values(legs) }, // scripts/check-pet-pose.mjs: đo riêng lưng (thân không kể đầu / chân) lúc nằm
    setShells(on) { for (const m of shellMeshes) m.visible = on; },
    gait(ph, amt, run = 0) { gs.ph = ph; gs.amt = amt; gs.run = run; },
    ...petApi(look, s, LEN, 0.7),
    update(t, dt) {
      uniforms.uTime.value = t;
      // Thở: ngực phồng xẹp nhẹ ~0,3 Hz.
      const br = Math.sin(t * Math.PI * 2 * 0.3);
      torso.scale.set(1 + br * 0.012, 1 + br * 0.018, 1);
      torso.position.set(0, 0, 0); torso.rotation.set(0, 0, 0); tailG.rotation.set(0, 0, 0); headG.position.copy(HEAD0);
      // Nhìn theo chuột (mượt, có giới hạn); đuôi đổi biên độ chậm rãi.
      lookNow.lerp(look, 1 - Math.exp(-dt * 4));
      headG.rotation.set(-lookNow.y, lookNow.x, Math.sin(t * 0.7) * 0.03);
      wag.value = (0.22 + 0.12 * Math.sin(t * 0.23)) * (st.wagK || 1);
      // Chớp mắt mỗi 2–6 s (Dễ thương chớp chậm).
      let lid = tickIdle(s, st, t, dt, 10, 2, false);
      // Hành động nhàn rỗi theo kiểu (bấm nút hoặc tự làm khi rảnh 10–20 s).
      if (gs.amt < 0.3) pickIdle(s, st, t, 10); // đang đi: không tự làm hoạt ảnh nhàn rỗi, bỏ hoạt ảnh đang dở (trừ vấp)
      else if (s.act && s.act !== 'trip') s.act = null;
      mouth.visible = false; tongue.visible = false; tongue.position.set(MA.t.x, MA.t.y + hy, TZ); tongue.scale.setScalar(1); tongue.rotation.set(0, 0, 0);
      eMat.userData.squint.value = 0;
      let bob = 0;
      if (gs.amt > 0.001) { // thân nhún 2 lần / chu kỳ (chạy: bổng lên ở pha bay), lắc ngang, đầu gật; chạy cúi đầu 5°; heo mũi lắc; chó vẫy đuôi mạnh
        const a = gs.amt, w = Math.PI * 2 * gs.ph;
        // hạ thân 5,5 % chiều cao hông khi đi: chân hơi chùng giữa nhịp chạm đất, hai đầu nhịp không phải duỗi dài quá 6 %
        bob = a * hipH * ((1 - gs.run) * 0.02 * Math.cos(2 * w) + gs.run * 0.06 * Math.cos(2 * w - Math.PI * 1.9) - 0.055);
        torso.position.y = bob; torso.rotation.z = a * SWAY * Math.sin(w);
        headG.rotation.x += a * (NOD * Math.sin(2 * w + 1) + 0.09 * gs.run);
        if (sp === 'pig') headG.rotation.y += a * 0.12 * Math.sin(w);
        wag.value = Math.max(0.05, wag.value + a * WAGW);
      }
      stepLegs(gs, cLegs, stride, ORD, -bob); // chân gắn trong thân: bù độ nhún để bàn chân vẫn chạm sân
      if (gs.amt > 0.001) torso.position.y += groundLift(torso, skin, 0); // chân ngắn (Corgi) bước dài: bàn chân không cắm sân
      let shake = 0; // độ rung má xệ thêm theo hành động (hắt xì, ngã phịch)
      if (jig.tongue) jig.tongue.rotation.set(0.08 * Math.sin(t * 1.3), 0, 0.14 * Math.sin(t * 2.1)); // lưỡi dài đung đưa
      if (s.act) {
        s.actT += dt;
        const k = s.actT, L = LEN[s.act], w = Math.sin(Math.min(1, k / L) * Math.PI);
        if (s.act === 'yawn') { // ngửa đầu, há miệng, nhắm mắt
          headG.rotation.x -= w * 0.35; mouth.visible = w > 0.02; mouth.scale.set(w * 1.1 + 0.001, w * 1.3 + 0.001, w + 0.001); lid = Math.min(lid, 1 - w * 0.85);
        } else if (s.act === 'lick') { // nhấc chân trái lên, cúi đầu, thè lưỡi liếm 3 lần
          const w2 = Math.min(1, w * 1.6);
          legs.legL.rotation.set(-w2 * 1.15, 0, -w2 * 0.25);
          headG.rotation.x += w2 * 0.45; headG.rotation.y = lookNow.x * (1 - w2) + w2 * 0.35;
          tongue.visible = w2 > 0.6; tongue.position.z = TZ + Math.max(0, Math.sin(k * 9)) * 0.012;
          lid = Math.min(lid, 1 - w2 * 0.5);
        } else if (s.act === 'tilt') { // nghiêng đầu tò mò, mắt mở to
          headG.rotation.z += w * 0.42; headG.rotation.x -= w * 0.08;
        } else if (s.act === 'bounce') { // nhún nhảy 3 nhịp nhỏ
          torso.position.y = 0.032 * Math.abs(Math.sin((k / L) * Math.PI * 3)) * (1 - (k / L) * 0.5);
          headG.rotation.z += 0.12 * Math.sin((k / L) * Math.PI * 6);
        } else if (s.act === 'tongue') { // lè lưỡi ngố, lưỡi ngoáy qua lại
          tongue.visible = true; tongue.position.z = TZ + 0.005 + 0.012 * w; tongue.position.x = 0.004 * Math.sin(k * 10); tongue.scale.set(1, 1, 1 + w * 0.6);
        } else if (s.act === 'wink') { // nheo một mắt + lè lưỡi, đầu nghiêng: mặt "ngố" rõ
          eMat.userData.squint.value = 0.72 * Math.min(1, w * 1.8); headG.rotation.z -= w * 0.18;
          tongue.visible = w > 0.2; tongue.position.z = TZ + 0.003 + 0.01 * w; tongue.scale.set(1, 1, 1 + w * 0.5);
        } else if (s.act === 'sneeze') { // hít hít ngửa đầu, rồi "hắt xì" giật cả người, chớp mắt
          const up = ramp(k, 0, 0.55) * (1 - ramp(k, 0.55, 0.62)), snap = ramp(k, 0.55, 0.62) * (1 - ramp(k, 0.7, 1.5));
          headG.rotation.x += -0.3 * up + 0.45 * snap; torso.rotation.x = 0.1 * snap; torso.position.z = 0.016 * snap;
          lid = Math.min(lid, 1 - 0.9 * Math.max(up * 0.5, snap)); shake = snap * 2.2;
        } else if (s.act === 'trip') { // vấp: chúi về trước, chân trước trượt, rồi đứng dậy và ngó quanh như không có gì
          const e = ramp(k, 0, 0.25) * (1 - ramp(k, 1.0, 1.6));
          torso.rotation.x = 0.28 * e; torso.rotation.z = -0.14 * e; torso.position.y = -0.04 * e;
          legs.legL.rotation.x = 0.7 * e; legs.legR.rotation.x = -0.35 * e;
          if (k > 1.6) headG.rotation.y += 0.45 * Math.sin((k - 1.6) * 7) * (1 - ramp(k, 2.2, 2.6));
        } else if (s.act === 'alert') { // chó Ngầu: đứng thẳng, ngẩng đầu nhìn xa, quay nhanh trái rồi phải, đuôi dựng yên
          headG.rotation.x -= 0.2 * w; headG.rotation.y = lookNow.x * (1 - w) + 0.55 * Math.sin(k * 1.9) * w; torso.position.y = 0.012 * w;
          wag.value *= 1 - 0.85 * w; lid = Math.min(lid, 1 - 0.15 * w);
        } else if (s.act === 'pant') { // thở hổn hển: há miệng, lưỡi rủ ra, ngực phập phồng nhanh
          const f = Math.sin(k * 15); mouth.visible = w > 0.05; mouth.scale.set(0.8 * w + 0.001, 0.55 * w + 0.001, 0.8 * w + 0.001);
          tongue.visible = w > 0.15; tongue.rotation.x = 0.9; tongue.position.y = MA.t.y + hy - 0.012 * w; tongue.position.z = TZ + 0.01 * w; tongue.scale.set(1.1 * w, w, (1.4 + 0.15 * f) * w);
          torso.scale.y += 0.02 * f * w; headG.rotation.x += 0.03 * f * w;
        } else if (s.act === 'wiggle') { // Corgi ngoáy mông: thân lắc quanh trục dọc, đầu giữ yên, đuôi cụt vẫy tít
          const f = Math.sin(k * 13) * w; torso.rotation.y = 0.14 * f; torso.rotation.z = 0.05 * f; headG.rotation.y -= 0.16 * f; wag.value += 1.1 * w;
        } else if (s.act === 'wheeze') { // Pug thở khò khè: ngực giật nhanh, đầu gật theo, mắt lim dim
          const f = Math.sin(k * 17) * w; torso.scale.y += 0.03 * f; torso.scale.x += 0.015 * f; headG.rotation.x += 0.07 * f; lid = Math.min(lid, 1 - 0.4 * w); shake = 0.4 * w;
        } else if (s.act === 'snort') { // heo khịt mũi: đầu gật nhanh 3 lần, ngực giật
          const f = Math.abs(Math.sin(k * 9)) * w; headG.rotation.x += 0.28 * f; torso.scale.y += 0.02 * f; torso.position.z = 0.008 * f;
        } else if (s.act === 'snore') { // ngủ gục: đầu cúi, mắt nhắm, ngực phập phồng chậm, miệng hé theo nhịp ngáy
          const w2 = Math.min(1, w * 3), z = Math.sin(k * 3.2) * 0.5 + 0.5; headG.rotation.x += 0.4 * w2; lid = Math.min(lid, 1 - 0.95 * w2);
          torso.scale.y += 0.035 * z * w2; mouth.visible = w2 > 0.3; mouth.scale.set(0.5 * w2 * z + 0.001, 0.3 * w2 * z + 0.001, 0.5 * w2 + 0.001);
        } else if (s.act === 'nosey') { // Pug liếm mũi: lưỡi dài cong ngược lên quệt lên mũi 2 lần, lần nào cũng trượt ra một bên
          if (jig.tongue) { const f = Math.max(0, Math.sin(k * 4.8)) * w; jig.tongue.rotation.set(-2.4 * f, 0, (0.15 + 0.5 * Math.max(0, Math.sin(k * 4.8 - 1.1))) * w); }
          headG.rotation.x -= 0.1 * w; lid = Math.min(lid, 1 - 0.5 * w);
        } else if (s.act === 'flop') { // ngồi phịch xuống (mông chạm đất, má xệ nảy), rồi nằm sấp kiểu nhân sư một lúc (chân trước duỗi ra trước,
          // chân sau gập dưới bụng, cằm hơi cúi, lim dim, thân đung đưa nhẹ, tự đứng dậy.: không ngã nghiêng 90° (trông như đổ), không lún.
          const sit = ramp(k, 0, 0.35) * (1 - ramp(k, 3.4, 4.0)), lie = ramp(k, 1.1, 1.6) * (1 - ramp(k, 2.9, 3.4)), up = sit * (1 - lie);
          torso.rotation.x = -0.5 * up; torso.position.z = -0.1 * up; torso.rotation.z = 0.05 * Math.sin(k * 2.4) * lie;
          tailG.rotation.x = TAIL_UP * up; tailG.rotation.y = 0.5 * lie; // nằm: đuôi quặt sang một bên ôm thân
          if (up > 0.01) sitHind(up); // ngồi: chân sau dựng đứng lại và co cho bàn chân vừa chạm sân
          for (const kk of ['legL', 'legR']) { legs[kk].rotation.x -= 1.35 * lie; legs[kk].scale.y *= 1 - 0.25 * lie; } // chân trước duỗi ra trước, nằm trên sân
          for (const kk of ['hlegL', 'hlegR']) { legs[kk].rotation.x -= 0.5 * lie; legs[kk].scale.y *= 1 - 0.75 * lie; } // chân sau gập gọn dưới đùi
          headG.rotation.x += 0.35 * up + 0.12 * lie; lid = Math.min(lid, 1 - 0.55 * lie);
          torso.position.y = groundLift(torso, skin, lie); // đáy thân / chân không lún xuống sân; đang nằm thì bụng áp sát sân
          shake = 3 * (ramp(k, 0.3, 0.38) * (1 - ramp(k, 0.38, 0.9)) + ramp(k, 1.45, 1.52) * (1 - ramp(k, 1.52, 2.0)));
        } else if (s.act === 'belly') { // mèo / chó ngửa bụng (luật "không lật nghiêng"): lật 180° trong 0,4 s, lưng áp sân
          // 4 chân co lên, đạp nhẹ, giữ ~2,4 s rồi lật về. groundLift kéo lưng áp sân nên gốc xoay coi như ở giữa lưng (không bay, không chìm).
          const f = ease(Math.min(1, k / 0.4)) * (1 - ease(Math.min(1, Math.max(0, (k - 3.0) / 0.4))));
          torso.rotation.z = Math.PI * f;
          for (const kk of ['legL', 'legR', 'hlegL', 'hlegR']) { legs[kk].scale.y *= 1 - 0.6 * f; legs[kk].rotation.x += (kk[0] === 'h' ? -0.7 : 0.7) * f + 0.25 * f * Math.sin(k * 7 + (kk.endsWith('L') ? 0 : 1.6)); }
          headG.rotation.x -= 0.2 * f; headG.rotation.z -= 1.3 * f; lid = Math.min(lid, 1 - 0.4 * f); wag.value += 0.3 * f; // đầu xoay ngược một phần: mặt nghiêng nhìn ra, không lộn ngược theo thân
          torso.position.y = groundLift(torso, backSet, f); // lưng áp sân (đang lật dở: chỉ chặn lún bên dưới)
          const c = -Math.cos(Math.PI * f); // 1 khi đã ngửa hẳn: trục y của thân chỉ xuống đất
          if (c > 0.2) { const d = Math.max(groundLift(torso, headSet, 1), headFur.length ? groundLift(torso, headFur, 1) - FUR_TOL : -Infinity); headG.position.y -= clamp(d / c, -HEAD_MAX, HEAD_MAX); } // d > 0: đầu (da hoặc lông) cắm sân → nâng; d < 0: lơ lửng → hạ
          torso.position.y += groundLift(torso, skin, 0); // còn phần nào dưới sân (chân lúc lật dở) thì nhấc, không kéo xuống
        } else if (s.act === 'wallow') { // heo lăn bùn (chủ sản phẩm +, ngoại lệ có chủ đích của luật không lật nghiêng): lăn tròn mạnh WALLOW_N vòng
          // nguyên quanh trục lưng trong WALLOW_S giây (≥ 2 vòng / s, chỉ chậm lại khi gần đúng chiều, không dừng ở góc nghiêng), chân co, ủn ỉn;
          // rồi nằm sấp thở và ủi bùn tới hết. groundLift giữ đáy bám bùn mỗi khung hình.
          const f = ramp(k, 0, 0.2) * (1 - ramp(k, 2.6, 3)), u = Math.min(1, Math.max(0, (k - 0.15) / WALLOW_S)), rest = ramp(k, 0.15 + WALLOW_S, 0.35 + WALLOW_S);
          torso.rotation.z = Math.PI * 2 * WALLOW_N * u * u * (3 - 2 * u);
          for (const kk of ['legL', 'legR', 'hlegL', 'hlegR']) { legs[kk].scale.y *= 1 - 0.6 * f; legs[kk].rotation.x += 0.3 * f * (1 - rest) * Math.sin(k * 14 + (kk[0] === 'h' ? Math.PI : 0)); }
          headG.rotation.x += f * (0.15 * (1 - rest) * Math.sin(k * 9) + rest * (0.2 + 0.18 * Math.sin(k * 6))); // lăn: gật ủn ỉn; nằm: cúi mũi ủi bùn
          torso.scale.y *= 1 + 0.04 * rest * f * Math.sin(k * 5); // nằm thở phập phồng
          mouth.visible = f > 0.5 && Math.sin(k * 9) > 0.3;
          torso.position.y = groundLift(torso, skin, f);
        }
        if (s.act !== 'flop' && s.act !== 'belly' && s.act !== 'wallow') torso.position.y += groundLift(torso, skin, 0); // hoạt ảnh khác (vấp chúi, hắt xì giật người): chỉ chặn lún, không kéo xuống
        if (furSet.length) torso.position.y += Math.max(0, groundLift(torso, furSet, 0) - FUR_TOL); // lông không cắm sân quá FUR_TOL
        if (k > L) s.act = null;
      }
      if (jig.jowl) { // má xệ: rung theo nhịp thở, nảy bần bật khi hắt xì / ngồi phịch
        const j = 0.03 * Math.sin(t * 3.1) + shake * 0.09 * Math.sin(t * 38);
        jig.jowl.scale.set(1 - j * 0.4, 1 + j, 1); jig.jowl.rotation.x = shake * 0.06 * Math.sin(t * 31);
      }
      eyesG.scale.set(1, lid, 1);
      glint.visible = eMat.userData.squint.value < 0.25; // đang nheo: đốm sáng (chung 2 mắt) không nổi trên mí
    },
    dispose() { disposeOwn(root); }, // chỉ giải phóng thứ con này tạo (hình học dựng sẵn dùng chung giữ lại)
  };
  return cat;
}

// Đàn mèo ở xa một kiểu: 2 InstancedMesh (thân, lông) dùng bản ít lông, đuôi vẫy theo pha riêng từng con. count tối đa.
export function createCatHerd(count, style = 'ngau') {
  if (STYLES[style].species === 'goose') return createGooseHerd(count, style);
  if (STYLES[style].species === 'snake') return createSnakeHerd(count, style);
  const P = shared(style, 'far'), st = STYLES[style];
  const mk = phaseMerger(count); // pha vẫy đuôi từng con, dùng chung cho lõi đuôi và lông đuôi
  const pv = P.head.pivot, k = st.head, big = (g) => g.clone().translate(-pv.x, -pv.y, -pv.z).scale(k, k, k).translate(pv.x, pv.y, pv.z); // đầu phóng như bản đầy đủ
  const eyeGeo = big(P.eyes.geo); eyeGeo.deleteAttribute('aEye'); eyeGeo.deleteAttribute('aSide'); // đàn: mắt tô màu đỉnh thô, gộp vào thân (đứng yên)
  const base = mk([P.body.base, P.legL.base, P.legR.base, P.hlegL.base, P.hlegR.base, big(P.head.base), P.tail.base, eyeGeo, ...(P.eyes.lids ? [big(P.eyes.lids)] : []), ...(P.sweater ? [P.sweater] : []),
    ...Object.values(P.head.jig || {}).map((j) => big(j.geo))]);
  return herdOf(count, st, P.tail.root, base, mk([P.body.fur, P.legL.fur, P.legR.fur, P.hlegL.fur, P.hlegR.fur, big(P.head.fur), P.tail.fur]));
}
export { uniforms as petUniforms };
