// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 💃 6 điệu nhảy Phòng Karaoke VIP, ảnh mockups/karaoke/10-dieu-nhay.png.
// Chunk lười: nạp khi bấm 💃 Nhảy hoặc khi thấy người khác đang nhảy trong phòng. Không tải file hoạt hình: khung chính viết tay như tư thế
// võ đài (src/fightPose.js), nội suy mượt giữa các khung.
// FLASH MOB: điệu + pha tính từ đồng hồ (Date.now()), không gửi tin: thời gian chia thành "lượt" SLOT_MS (32 nhịp); cứ 6 lượt là một khối, mỗi khối là
// một hoán vị ngẫu nhiên (hạt giống = số khối) của 6 điệu ⇒ trong khối không lặp; đầu khối trùng điệu cuối khối trước thì đổi chỗ 2 điệu đầu ⇒ không bao giờ lặp
// điệu vừa nhảy. Ai đang nhảy cũng cùng điệu, cùng nhịp, đổi điệu cùng lúc; vào giữa lượt thì vào đúng nhịp đang chạy. Lệch đồng hồ vài trăm ms chấp nhận.
// Góc khớp (xem src/world.js): vai x âm = giơ tay ra trước / lên (−2,9 ≈ thẳng trên đầu), vai z: tay trái (+x) dương = dang ra, tay phải âm = dang ra;
// khuỷu x âm = gập; háng x âm = đùi ra trước, háng z: chân trái dương = dạng ra; gối dương = gập; thân x dương = cúi, z dương = nghiêng sang phải người;
// đầu y dương = quay sang trái người. Số trong khung: góc × 100 (rad), py / px = cm (hạ hông / lệch hông sang trái người).
export const BEAT_MS = 437.5, SLOT_MS = 32 * BEAT_MS; // ≈ 137 BPM, một lượt 14 s

const O = { Ls: [0, 8], Le: -15, Rs: [0, -8], Re: -15, Lh: [0, 0], Lk: 0, Rh: [0, 0], Rk: 0, sp: [0, 0, 0], hd: [0, 0, 0], py: 0, px: 0, ry: 0 };
const K = (o) => ({ ...O, ...o });
// Thế thủ / khom gối dùng lại nhiều lần
const guard = { Ls: [-120, 25], Le: -175, Rs: [-120, -25], Re: -175, Lh: [-20, 8], Lk: 40, Rh: [-20, -8], Rk: 40, py: -8, sp: [12, 0, 0] };
const bounce = (o = {}) => K({ Lh: [-12, 5], Lk: 25, Rh: [-12, -5], Rk: 25, py: -5, ...o });

export const DANCES = [
  { id: 'chop', icon: '⚡', name: 'Bước nhảy chớp nhoáng', short: 'Chớp nhoáng', rep: 2, f: [ // Lung tung quyền: thế thủ → né vụt trái / phải → né liên tiếp → khoanh tay
    K(guard), K({ ...guard, px: 28, sp: [10, 0, -18], hd: [0, 30, 0] }), K(guard), K({ ...guard, px: -28, sp: [10, 0, 18], hd: [0, -30, 0] }),
    K({ ...guard, px: 32, sp: [8, 0, -22] }), K({ ...guard, px: -32, sp: [8, 0, 22] }), K({ ...guard, py: -14, Lk: 60, Rk: 60 }),
    K({ Ls: [-150, -70], Le: -200, Rs: [-140, 70], Re: -200, Lh: [0, 12], Rh: [0, -12], hd: [-10, 25, 8], ry: -20 })] },
  { id: 'cau', icon: '⚽', name: 'Lãng tử đá cầu', short: 'Đá cầu', rep: 2, f: [ // nhún → bật dang tay → đá chân cao → đổi chân → hất gót → chào
    bounce(), K({ Ls: [-20, 140], Le: -10, Rs: [-20, -140], Re: -10, py: 3 }), K({ Ls: [-30, 120], Rs: [-30, -120], Lh: [-150, 0], Lk: 10, sp: [-12, 0, 0] }), bounce({ Ls: [-30, 100], Rs: [-30, -100] }),
    K({ Ls: [-30, 120], Rs: [-30, -120], Rh: [-150, 0], Rk: 10, sp: [-12, 0, 0] }), bounce(), K({ Ls: [20, 60], Rs: [20, -60], Lh: [25, -15], Lk: 110, hd: [10, 20, 0] }),
    K({ Ls: [-60, 10], Le: -150, Rs: [-170, -20], Re: -20, sp: [20, 0, 0], hd: [20, 0, 0] })] },
  { id: 'gau', icon: '🐻', name: 'Gấu đen vẩy lông', short: 'Gấu đen', rep: 2, f: [ // khom → rung cả thân → rung đầu → vươn vai → "gràoo"
    K({ ...guard, Ls: [-60, 30], Le: -120, Rs: [-60, -30], Re: -120, sp: [35, 0, 0], py: -14, Lk: 55, Rk: 55 }), K({ Ls: [-50, 40], Le: -110, Rs: [-50, -20], Re: -110, sp: [30, 0, 22], py: -12, Lk: 45, Rk: 45, ry: 15 }),
    K({ Ls: [-50, 20], Le: -110, Rs: [-50, -40], Re: -110, sp: [30, 0, -22], py: -12, Lk: 45, Rk: 45, ry: -15 }), K({ Ls: [-50, 40], Le: -110, Rs: [-50, -20], Re: -110, sp: [30, 0, 22], py: -12, Lk: 45, Rk: 45, ry: 15 }),
    K({ Ls: [-40, 30], Le: -100, Rs: [-40, -30], Re: -100, sp: [25, 0, 0], hd: [0, 45, 25], py: -10, Lk: 40, Rk: 40 }), K({ Ls: [-40, 30], Le: -100, Rs: [-40, -30], Re: -100, sp: [25, 0, 0], hd: [0, -45, -25], py: -10, Lk: 40, Rk: 40 }),
    K({ Ls: [-280, 40], Le: -30, Rs: [-280, -40], Re: -30, sp: [-15, 0, 0], hd: [-25, 0, 0], py: 2 }), K({ Ls: [-170, 90], Le: -140, Rs: [-170, -90], Re: -140, sp: [15, 0, 0], hd: [-20, 0, 0], Lh: [-10, 15], Rh: [-10, -15], Lk: 30, Rk: 30, py: -9 })] },
  { id: 'bling', icon: '🌸', name: 'Bắc Bling', short: 'Bắc Bling', rep: 1, f: [ // xoè quan họ lật cổ tay → mời trầu → quạt cao đổi bên → nón quai thao → bước phẩy tay → xoay → mời trầu kết
    K({ Ls: [-60, 50], Le: -90, Rs: [-60, -50], Re: -90 }), K({ Ls: [-70, 60], Le: -60, Rs: [-70, -60], Re: -60, sp: [0, 0, 8], ry: 10 }), K({ Ls: [-60, 50], Le: -90, Rs: [-60, -50], Re: -90, sp: [0, 0, -8], ry: -10 }),
    K({ Ls: [-90, 0], Le: -40, Rs: [-90, 0], Re: -40, sp: [25, 0, 0], hd: [20, 0, 0], py: -6, Lk: 20, Rk: 20 }), K({ Ls: [-90, 0], Le: -40, Rs: [-90, 0], Re: -40, sp: [10, 0, 0], hd: [5, 0, 0] }),
    K({ Ls: [-250, 30], Le: -60, Rs: [-30, -20], Re: -80, sp: [0, 0, -15], hd: [0, 25, 0] }), K({ Ls: [-30, 20], Le: -80, Rs: [-250, -30], Re: -60, sp: [0, 0, 15], hd: [0, -25, 0] }),
    K({ Ls: [-250, 30], Le: -60, Rs: [-30, -20], Re: -80, sp: [0, 0, -15], hd: [0, 25, 0], Lk: 20, py: -3 }), K({ Ls: [-210, -40], Le: -130, Rs: [-210, 40], Re: -130, hd: [0, 0, 20], sp: [0, 0, -10] }),
    K({ Ls: [-210, -40], Le: -130, Rs: [-210, 40], Re: -130, hd: [0, 0, -20], sp: [0, 0, 10] }), K({ Ls: [-40, 70], Le: -50, Rs: [-20, -20], Re: -30, Lh: [-25, 0], Lk: 15, px: 6 }),
    K({ Ls: [-20, 20], Le: -30, Rs: [-40, -70], Re: -50, Rh: [-25, 0], Rk: 15, px: -6 }), K({ Ls: [-80, 90], Le: -40, Rs: [-80, -90], Re: -40, ry: 90, hd: [0, -20, 0] }),
    K({ Ls: [-80, 90], Le: -40, Rs: [-80, -90], Re: -40, ry: -90, hd: [0, 20, 0] }), K({ Ls: [-90, 0], Le: -40, Rs: [-90, 0], Re: -40, sp: [30, 0, 0], hd: [25, 0, 0], py: -8, Lk: 25, Rk: 25 }),
    K({ Ls: [-60, 50], Le: -90, Rs: [-60, -50], Re: -90, hd: [-5, 0, 10] })] },
  { id: 'votudi', icon: '🍬', name: 'VoTuDi', short: 'VoTuDi', rep: 1, f: [ // [động tác tạm, thiết kế] vỗ tay → chỉ trời luân phiên → áp má → lắc vai → sóng tay → ôm kẹo → bật chỉ trời → lắc hông → vỗ tay kết
    K({ Ls: [-100, -30], Le: -60, Rs: [-100, 30], Re: -60 }), K({ Ls: [-100, -10], Le: -60, Rs: [-100, 10], Re: -60 }), K({ Ls: [-290, 10], Le: -5, Rs: [-20, -20], Re: -30, sp: [0, 0, -8] }),
    K({ Ls: [-20, 20], Le: -30, Rs: [-290, -10], Re: -5, sp: [0, 0, 8] }), K({ Ls: [-130, -40], Le: -230, Rs: [-130, 40], Re: -230, hd: [0, 0, 20] }), K({ Ls: [-130, -40], Le: -230, Rs: [-130, 40], Re: -230, hd: [0, 0, -20] }),
    K({ Ls: [-20, 40], Le: -80, Rs: [-20, -40], Re: -80, sp: [0, 10, 12], ry: 15 }), K({ Ls: [-20, 40], Le: -80, Rs: [-20, -40], Re: -80, sp: [0, -10, -12], ry: -15 }),
    K({ Ls: [-60, 150], Le: -30, Rs: [-40, -150], Re: 0, sp: [0, 0, -6] }), K({ Ls: [-40, 150], Le: 0, Rs: [-60, -150], Re: -30, sp: [0, 0, 6] }),
    K({ Ls: [-80, -50], Le: -110, Rs: [-80, 50], Re: -110, sp: [15, 0, 0], py: -6, Lk: 20, Rk: 20 }), K({ Ls: [-300, 10], Le: 0, Rs: [-30, -30], Re: -40, py: 4 }),
    K({ Ls: [-20, 30], Le: -60, Rs: [-20, -30], Re: -60, px: 8, ry: 12, Lk: 15 }), K({ Ls: [-20, 30], Le: -60, Rs: [-20, -30], Re: -60, px: -8, ry: -12, Rk: 15 }),
    K({ Ls: [-110, -30], Le: -60, Rs: [-110, 30], Re: -60 }), K({ Ls: [-110, -10], Le: -60, Rs: [-110, 10], Re: -60, hd: [-10, 0, 0] })] },
  { id: 'seetinh', icon: '💋', name: 'See Tình', short: 'See Tình', rep: 1, f: [ // vẫy tay ngang mặt → chống hông lắc hông → chỉ tay → xoay vai → tay lên đầu lắc hông → bật vẫy → hôn gió kết
    K({ Ls: [-140, -40], Le: -150, Rs: [-20, -20], Re: -30, hd: [0, 10, 0] }), K({ Ls: [-140, -10], Le: -150, Rs: [-20, -20], Re: -30, hd: [0, -10, 0] }), K({ Ls: [-20, 20], Le: -30, Rs: [-140, 40], Re: -150, hd: [0, -10, 0] }),
    K({ Ls: [-20, 20], Le: -30, Rs: [-140, 10], Re: -150, hd: [0, 10, 0] }), K({ Ls: [-20, 70], Le: -150, Rs: [-20, -70], Re: -150, px: 9, ry: 10 }), K({ Ls: [-20, 70], Le: -150, Rs: [-20, -70], Re: -150, px: -9, ry: -10 }),
    K({ Ls: [-20, 70], Le: -150, Rs: [-20, -70], Re: -150, px: 9, ry: 10, Lk: 15 }), K({ Ls: [-20, 70], Le: -150, Rs: [-110, -40], Re: 0, hd: [0, -25, 0], sp: [0, 0, 6] }),
    K({ Ls: [-110, 40], Le: 0, Rs: [-20, -70], Re: -150, hd: [0, 25, 0], sp: [0, 0, -6] }), K({ Ls: [-30, 40], Le: -60, Rs: [-30, -40], Re: -60, sp: [0, 25, 0], ry: 20 }),
    K({ Ls: [-30, 40], Le: -60, Rs: [-30, -40], Re: -60, sp: [0, -25, 0], ry: -20 }), K({ Ls: [-260, -60], Le: -150, Rs: [-260, 60], Re: -150, px: 10, ry: 12 }),
    K({ Ls: [-260, -60], Le: -150, Rs: [-260, 60], Re: -150, px: -10, ry: -12 }), K({ Ls: [-170, 60], Le: -40, Rs: [-170, -60], Re: -40, py: 4 }),
    K({ Ls: [-20, 20], Le: -30, Rs: [-130, 30], Re: -200, hd: [5, 0, 10], ry: -10 }), K({ Ls: [-20, 20], Le: -30, Rs: [-110, -60], Re: -10, hd: [-5, 0, 0], ry: -10 })] },
];

// Hoán vị 6 điệu theo khối (mulberry32, hạt giống = số khối).
const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function perm(b) { const r = rng(b * 7919 + 13), p = [0, 1, 2, 3, 4, 5]; for (let i = 5; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p; }
function block(b) { const p = perm(b), last = perm(b - 1)[5]; if (p[0] === last) [p[0], p[1]] = [p[1], p[0]]; return p; }
export const danceOf = (slot) => block(Math.floor(slot / 6))[((slot % 6) + 6) % 6];
// Lượt đang chạy ở thời điểm ms: { slot, d (điệu), next (điệu kế), u (0..1 trong lượt), left (ms còn lại) }
export function slotAt(ms) { const slot = Math.floor(ms / SLOT_MS), u = (ms - slot * SLOT_MS) / SLOT_MS; return { slot, d: danceOf(slot), next: danceOf(slot + 1), u, left: (1 - u) * SLOT_MS }; }

const sm = (x) => x * x * (3 - 2 * x), r = (v) => v / 100;
const mix = (a, b, k) => a + (b - a) * k;
// Đặt tư thế lên nhân vật c (sau animateCharacter dáng đứng). ms: đồng hồ chung.
export function dancePose(c, ms) { const { d, u } = slotAt(ms); danceFrame(c, d, u, Math.abs(Math.sin((ms / BEAT_MS) * Math.PI))); }
// Một khung của điệu d tại tiến độ u (0..1 trong một lượt 32 nhịp), beat = độ nhún 0..1. Boss chung Gym nhảy Audition (gym) gọi thẳng theo BPM của bài.
export function danceFrame(c, d, u, beat = 0) {
  const D = DANCES[d], n = D.f.length, x = ((u * D.rep) % 1) * n, i = Math.floor(x), k = sm(x - i), A = D.f[i], B = D.f[(i + 1) % n];
  const v = (key, j) => mix(j == null ? A[key] : A[key][j], j == null ? B[key] : B[key][j], k);
  c.armL.sh.rotation.set(r(v('Ls', 0)), 0, r(v('Ls', 1))); c.armL.el.rotation.x = r(v('Le'));
  c.armR.sh.rotation.set(r(v('Rs', 0)), 0, r(v('Rs', 1))); c.armR.el.rotation.x = r(v('Re'));
  c.legL.hip.rotation.set(r(v('Lh', 0)), 0, r(v('Lh', 1))); c.legL.knee.rotation.x = r(v('Lk'));
  c.legR.hip.rotation.set(r(v('Rh', 0)), 0, r(v('Rh', 1))); c.legR.knee.rotation.x = r(v('Rk'));
  c.spine.rotation.set(r(v('sp', 0)), r(v('sp', 1)), r(v('sp', 2))); c.head.rotation.set(r(v('hd', 0)), r(v('hd', 1)), r(v('hd', 2)));
  c.pelvis.position.set(v('px') / 100, c.H + v('py') / 100 - beat * 0.025, 0); c.pelvis.rotation.set(0, r(v('ry')), 0);
}
