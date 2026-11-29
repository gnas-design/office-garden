// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Tư thế võ đài (animateFightPose + helper), tách khỏi world.js 29/10 (C-3 QA): chỉ chunk võ đài (fight.js) cần, nên khỏi nằm trong gói tải ngay.
// fight.js gắn vào world.js bằng setFightPose lúc nạp; trước đó nhân vật không có pose f_* nào (chỉ fight.js đặt), nên không khung nào thiếu.
import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Pose đánh nhau (game võ đài). key: stance, walk, jab, hook, kick, hkick, special, block, hit, down, rise, jump, win, lose.
// u = tiến độ 0..1 trong đòn (c.fightU), tt = thời gian để nhún. Nhân vật nhìn về +z local = về phía đối thủ.
// ---------------------------------------------------------------------------
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const bump = (u, peak = 0.45) => (u < peak ? u / peak : 1 - (u - peak) / (1 - peak)); // 0 → 1 (tại peak) → 0
const seg = (u, a, b) => clamp01((u - a) / (b - a)); // tiến độ 0 → 1 trong đoạn [a, b]
const sm = (x) => x * x * (3 - 2 * x); // ease in-out
// Karate kime: ra đòn nhanh (ease-out) từ a tới b, dừng gắt giữ tới r, rồi rút về trong 0,22 (theo u). Trả 0..1.
const kime = (u, a, b, r) => (u < a ? 0 : u < b ? 1 - (1 - (u - a) / (b - a)) ** 3 : 1 - sm(seg(u, r, Math.min(1, r + 0.22))));
// Vịnh Xuân: tấn nhị tự kiềm dương mã (gối khép vào, mũi chân chụm), tay trước "man sau" duỗi giữa đường, tay sau "wu sau" dựng trước
// ngực sau khuỷu tay trước. k = mức hạ tấn (0: trên không, chỉ đặt thân và tay).
function wcBase(c, k = 1) {
  const { head, armL, armR, spine, pelvis, legL, legR } = c;
  pelvis.position.set(0, c.H - 0.12 * k, 0); pelvis.rotation.set(0, 0, 0);
  if (k) { legL.hip.rotation.set(-0.12, -0.25, -0.12); legL.knee.rotation.set(0.6, 0, 0); legR.hip.rotation.set(0.05, 0.25, 0.12); legR.knee.rotation.set(0.6, 0, 0); }
  spine.rotation.set(0.05, 0, 0); head.rotation.set(-0.05, 0, 0);
  armL.sh.rotation.set(-1.25, 0, -0.18); armL.el.rotation.x = -0.75;
  armR.sh.rotation.set(-1.05, 0, 0.42); armR.el.rotation.x = -1.75;
}
// Cúi: gập gối hạ hông (k = 1: hông hạ 0,55 m, người thấp hơn ~40 %), chân trước hơi tới, thân đổ nhẹ; nửa trên giữ thế thủ đã đặt trước đó.
// Đòn ra lúc cúi: hạ thấp như cúi (crouchLegs) nhưng giữ độ dồn người tới (pelvis.z) của tư thế đòn.
function sink(c, k) { const z = c.pelvis.position.z; crouchLegs(c, k); c.pelvis.position.z = z; }
// Đòn chân lúc cúi: chỉ chân trụ gập như cúi (mức k), hông hạ theo; chân đá giữ nguyên tư thế đòn.
// Chiều cao dọc của chân (đùi 0,45 + cẳng 0,48) theo góc háng / gối; khớp háng thấp hơn tâm hông 0,05.
const legSpan = (h, kn) => 0.45 * Math.cos(h) + 0.48 * Math.cos(h + kn);
const kneeFor = (h, span) => Math.acos(Math.max(-1, Math.min(1, (span - 0.45 * Math.cos(h)) / 0.48))) - h; // gối gập bao nhiêu để bàn chân ở đúng độ cao span dưới háng
// Hông đã hạ mà góc chân vẫn dài hơn khoảng háng → sàn: gập gối thêm cho bàn chân không xuyên sàn (hai chân).
function plantFeet(c) {
  const room = c.pelvis.position.y - 0.05;
  for (const g of [c.legL, c.legR]) { const h = g.hip.rotation.x; if (legSpan(h, g.knee.rotation.x) > room) g.knee.rotation.x = Math.max(g.knee.rotation.x, kneeFor(h, room)); }
}
function sinkSupport(c, leg, k) { // hông đặt theo chân trụ để bàn chân trụ chạm sàn (góc cúi không tỉ lệ thuận với độ hạ)
  const L = leg === 'L', g = L ? c.legL : c.legR, h = (L ? -1.4 : -0.85) * k, kn = (L ? 2.25 : 2.35) * k;
  g.hip.rotation.x = h; g.knee.rotation.x = kn; c.pelvis.position.y = 0.05 + legSpan(h, kn);
}
// Đòn chân lúc cúi: chân trụ gập như cúi (k); chân đá đi từ thế cúi (act = 0) sang tư thế đòn (act = 1), không duỗi thẳng xuyên sàn lúc chưa đá.
function sinkKick(c, kick, k, act) {
  const g = kick === 'L' ? c.legL : c.legR, hx = g.hip.rotation.x, hy = g.hip.rotation.y, hz = g.hip.rotation.z, kx = g.knee.rotation.x;
  sinkSupport(c, kick === 'L' ? 'R' : 'L', k);
  const ch = (kick === 'L' ? -1.4 : -0.85) * k, ck = (kick === 'L' ? 2.25 : 2.35) * k, cz = kick === 'L' ? 0.16 : -0.16;
  const h = ch + (hx - ch) * act, room = c.pelvis.position.y - 0.05; let kn = ck + (kx - ck) * act;
  if (legSpan(h, kn) > room) kn += Math.max(0, kneeFor(h, room) - kn) * clamp01((1 - act) / 0.05); // chân đá còn gần thế cúi mà dài hơn khoảng háng → sàn: gập gối thêm (lúc đá vòng cầu chân nâng ngang, công thức dọc không còn đúng nên bỏ)
  g.hip.rotation.set(h, hy * act, cz + (hz - cz) * act); g.knee.rotation.x = kn;
  // Đá vòng cầu (chân nâng ngang) thì công thức dọc không đúng: đo bàn chân thật, còn dưới sàn thì gập gối thêm từng nấc (tối đa 6 × 0,12 rad).
  const r = c.root; r.updateMatrixWorld(true); const y0 = r.getWorldPosition(_skV).y;
  for (let i = 0; i < 6 && g.knee.localToWorld(_skF.set(0, -0.48, 0.12)).y - y0 < -0.03; i++) { g.knee.rotation.x += 0.12; g.knee.updateMatrixWorld(true); }
}
const _skV = new THREE.Vector3(), _skF = new THREE.Vector3();
// Đòn chỉ ra lúc cúi mà tư thế gốc bắt đầu từ thế đứng: kéo hông + hai chân về thế cúi theo trọng số w (1 = cúi hẳn), không nảy lên lúc vào đòn.
function fromCrouch(c, w) {
  if (w <= 0) return;
  const { pelvis, spine, legL, legR } = c, mix = (a, b) => a + (b - a) * w;
  pelvis.position.y = mix(pelvis.position.y, c.H - 0.55); spine.rotation.x += 0.3 * w;
  legL.hip.rotation.x = mix(legL.hip.rotation.x, -1.4); legL.knee.rotation.x = mix(legL.knee.rotation.x, 2.25);
  legR.hip.rotation.x = mix(legR.hip.rotation.x, -0.85); legR.knee.rotation.x = mix(legR.knee.rotation.x, 2.35);
}
function crouchLegs(c, k = 1) {
  const { pelvis, spine, legL, legR } = c;
  pelvis.position.y = c.H - 0.55 * k; pelvis.position.z = 0;
  legL.hip.rotation.set(-1.4 * k, 0, 0.16); legL.knee.rotation.set(2.25 * k, 0, 0);
  legR.hip.rotation.set(-0.85 * k, 0, -0.16); legR.knee.rotation.set(2.35 * k, 0, 0);
  spine.rotation.x += 0.3 * k;
}
// Vịnh Xuân xung quyền: nắm đấm dựng đứng bắn thẳng theo đường giữa, khuỷu hạ thấp; tay không đấm rút về che ngực (eL / eR = 0..1).
function wcPunch(c, eL, eR) {
  const { armL, armR } = c;
  armL.sh.rotation.set(-1.0 - 0.5 * eL, 0, -0.35 + 0.25 * eL); armL.el.rotation.x = -1.9 + 1.85 * eL;
  armR.sh.rotation.set(-1.0 - 0.5 * eR, 0, 0.35 - 0.25 * eR); armR.el.rotation.x = -1.9 + 1.85 * eR;
}
// Trục khung xương: mặt nhìn +z, +x là bên TRÁI; pelvis.rotation.y dương = hông / vai PHẢI ra trước; hip.rotation.x âm = đùi ra trước,
// hip.rotation.z âm (chân phải) / dương (chân trái) = dạng chân ra ngoài; knee.rotation.x dương = gập cẳng chân ra sau.
// Đá vòng cầu chân sau (phải): xoay hông ~80° (hông phải ra trước) trên mũi chân trụ, gối nâng rồi duỗi búng ngang tới đối thủ, thân
// ngả ngược, tay trước che mặt, tay sau vung xuống sau. hit = mốc trúng (u), h = độ cao chân (1,55 ngang sườn, 1,8 ngang đầu),
// muay = Muay Thái: vung ống quyển gần như thẳng, ít co gối. Gọi sau guard().
function roundKick(c, u, { hit = 0.4, h = 1.6, muay = false } = {}) {
  const { head, armL, armR, spine, pelvis, legL, legR } = c;
  const p = sm(seg(u, 0.04, hit)) * (1 - sm(seg(u, hit + 0.2, 0.96))), ext = seg(u, hit - 0.12, hit) * (1 - seg(u, hit + 0.12, hit + 0.32));
  const lift = sm(seg(u, 0, hit - 0.1)) * (1 - sm(seg(u, hit + 0.15, 0.9)));
  pelvis.rotation.y = pelvis.rotation.y * (1 - p) + 1.4 * p; pelvis.position.y = c.H - 0.04 + 0.05 * p;
  legR.hip.rotation.set(-1.0 * lift * (1 - p), 0, -h * p);
  legR.knee.rotation.x = muay ? 0.12 + 0.6 * lift * (1 - p) : 0.08 + 1.9 * Math.max(lift, p) * (1 - ext);
  legL.hip.rotation.set(-0.05 * (1 - p), 0, 0.1 * p); legL.knee.rotation.x = 0.18;
  spine.rotation.set(0.05, -0.35 * p, -0.45 * p * (h / 1.6)); head.rotation.set(0.05, -1.0 * p, 0.3 * p);
  armL.sh.rotation.set(-1.3, 0, -0.35); armL.el.rotation.x = -2.0;
  armR.sh.rotation.set(-1.0 + 1.4 * p, 0, 0.3 + 0.3 * p); armR.el.rotation.x = -1.6 + 1.2 * p;
}
// Đá xoay hậu chân phải: quay lưng (xoay âm) trọn một vòng, chân duỗi thẳng dạng ngang quét, gót trúng lúc chân chỉ về đối thủ
// (¾ vòng, đúng mốc hit), hết vòng là về thế thủ. Gọi sau guard().
function spinHook(c, u, hit = 0.4, h = 1.5) {
  const { head, armL, armR, spine, pelvis, legL, legR } = c;
  const end = 0.02 + (hit - 0.02) / 0.674, a = -2 * Math.PI * sm(seg(u, 0.02, end)), L = Math.sin(Math.PI * seg(u, 0.1, end));
  pelvis.rotation.y = pelvis.rotation.y * (1 - sm(seg(u, 0, 0.15))) + a; pelvis.position.y = c.H - 0.04 + 0.03 * L;
  legR.hip.rotation.set(0, 0, -h * L); legR.knee.rotation.x = 0.06 + 0.9 * (1 - L);
  legL.hip.rotation.set(-0.05, 0, 0.08); legL.knee.rotation.x = 0.2;
  spine.rotation.set(0.08, -0.2 * L, -0.4 * L); head.rotation.set(0, -0.5 * L, 0.2 * L);
  armL.sh.rotation.set(-1.1 + 0.3 * L, 0, -0.4 - 0.7 * L); armL.el.rotation.x = -1.8 + 0.8 * L;
  armR.sh.rotation.set(-1.1 + 0.5 * L, 0, 0.4 + 0.6 * L); armR.el.rotation.x = -1.8 + 0.8 * L;
}
// Judo sutemi-waza (đòn hi sinh): người quật ngã lưng xuống sàn cùng đối thủ rồi bật dậy. Mọi kiểu chung pha nằm (L) và đứng dậy (rise 0,74 → 1).
// jdura Ura-nage: ôm ngang hông, hạ trọng tâm, ưỡn người ngã ngửa ra sau, hai tay đưa đối thủ qua đầu.
// jdtomoe Tomoe-nage: nắm áo kéo, ngồi sụp lưng xuống sàn, đặt bàn chân phải vào bụng đối thủ rồi duỗi thẳng hất qua đầu.
// jdjuji Tobi juji-gatame (trên không): bay lên quặp hai chân quanh tay / vai đối thủ, ôm tay vào ngực, ngả lưng xuống bẻ khoá.
// jdkani Kani-basami (trên không): nghiêng người, hai chân kẹp như càng cua (một trước bụng, một sau khoeo) xoắn đối thủ ngã.
function sutemi(c, kind, u) {
  const { head, armL, armR, spine, pelvis, legL, legR } = c;
  const air = kind === 'jdjuji' || kind === 'jdkani';
  const pre = sm(seg(u, 0, kind === 'jdura' ? 0.14 : 0.12)), fall = sm(seg(u, kind === 'jdura' ? 0.14 : 0.1, kind === 'jdura' ? 0.42 : 0.32)), rise = sm(seg(u, 0.74, 1));
  const L = fall * (1 - rise), P = pre * (1 - fall), up = Math.sin(Math.PI * rise); // L: đang nằm, P: pha ôm / nắm, up: chống tay ngồi dậy
  pelvis.rotation.set(-1.5 * L, 0, kind === 'jdkani' ? 0.5 * L : 0);
  pelvis.position.set(0, (c.H - 0.04) * (1 - L) + 0.26 * L - 0.08 * P * (air ? 0 : 1) - 0.1 * up, 0.25 * P - 0.45 * L * (kind === 'jdkani' ? 0.3 : 1));
  spine.rotation.set(0.35 * P - 0.25 * L * (1 - rise) + 0.55 * up, 0, 0); head.rotation.set(0.35 * L, 0, 0); // nằm: cằm gập (ukemi)
  // chân: ôm thì khuỵu gối; nằm thì co gối chống bàn chân; dậy thì ngồi xổm rồi đứng
  const hipB = -0.2 - 0.4 * P - 0.6 * L - 0.5 * up, kneeB = 0.3 + 0.6 * P + 1.1 * L + 0.9 * up;
  legL.hip.rotation.set(hipB, 0, 0.12); legL.knee.rotation.x = kneeB;
  legR.hip.rotation.set(hipB + 0.1, 0, -0.12); legR.knee.rotation.x = kneeB;
  // tay: ôm / nắm → đưa qua đầu lúc ngã → chống sàn lúc dậy
  const over = fall * (1 - sm(seg(u, 0.5, 0.74))) * (1 - rise);
  armL.sh.rotation.set(-1.35 * P - 2.9 * over - 0.6 * L * (1 - over) + 0.4 * up, 0, -0.65 * P - 0.3 * L); armL.el.rotation.x = -1.3 * P - 0.3 * over - 0.5 * up;
  armR.sh.rotation.set(-1.35 * P - 2.9 * over - 0.6 * L * (1 - over) + 0.4 * up, 0, 0.65 * P + 0.3 * L); armR.el.rotation.x = -1.3 * P - 0.3 * over - 0.5 * up;
  if (kind === 'jdtomoe') { // bàn chân phải đặt vào bụng rồi duỗi thẳng hất qua đầu
    const kick = sm(seg(u, 0.28, 0.45)), leg = fall * (1 - sm(seg(u, 0.5, 0.7)));
    legR.hip.rotation.set(hipB * (1 - leg) + (-1.9 + 0.1 * kick) * leg, 0, -0.08); legR.knee.rotation.x = kneeB * (1 - leg) + (1.6 - 1.5 * kick) * leg;
    armL.sh.rotation.x -= 0.3 * P; armR.sh.rotation.x -= 0.3 * P;
  } else if (kind === 'jdjuji') { // hai chân quặp rồi duỗi đè ngang, hai tay ôm chặt tay đối thủ vào ngực
    const wrap = sm(seg(u, 0, 0.25)) * (1 - rise), str = sm(seg(u, 0.3, 0.5)) * (1 - rise);
    pelvis.rotation.x = -0.9 * wrap * (1 - fall) - 1.5 * L; pelvis.position.y = (c.H - 0.04) * (1 - L) + 0.26 * L - 0.1 * up;
    for (const l of [legL, legR]) { l.hip.rotation.x = -0.2 * (1 - wrap) - 1.6 * wrap + 0.3 * str; l.knee.rotation.x = 0.3 + 1.0 * wrap * (1 - str) + 0.2 * str + 0.9 * up; }
    for (const a of [armL, armR]) { a.sh.rotation.x = -0.9 * wrap + 0.4 * up; a.el.rotation.x = -2.2 * wrap - 0.5 * up; }
    armL.sh.rotation.z = -0.5 * wrap; armR.sh.rotation.z = 0.5 * wrap;
  } else if (kind === 'jdkani') { // nghiêng người ngả ra, chân trái kẹp ngang bụng, chân phải ngang khoeo đối thủ (cắt kéo)
    const sc = sm(seg(u, 0, 0.3)) * (1 - rise);
    pelvis.rotation.x = -0.9 * sc * (1 - fall) - 1.5 * L; pelvis.position.y = (c.H - 0.04) * (1 - L) + 0.26 * L - 0.1 * up;
    legL.hip.rotation.set(hipB * (1 - sc) - 1.55 * sc, 0, 0.12 + 0.2 * sc); legL.knee.rotation.x = kneeB * (1 - sc) + 0.1 * sc;
    legR.hip.rotation.set(hipB * (1 - sc) - 0.45 * sc, 0, -0.12 - 0.2 * sc); legR.knee.rotation.x = kneeB * (1 - sc) + 0.1 * sc;
    armL.sh.rotation.set(-0.3 * sc + 0.4 * up, 0, -1.2 * sc); armL.el.rotation.x = -0.4;
  }
}
export function animateFightPose(c, key, u, tt) {
  const s = Math.sin;
  const { head, armL, armR, spine, pelvis, legL, legR } = c;
  // Thế thủ cơ bản: chân trước (trái) hơi gập, hai nắm đấm che mặt.
  const guard = (k = 1) => {
    pelvis.position.set(0, c.H - 0.05 * k, 0); pelvis.rotation.set(0, 0, 0);
    legL.hip.rotation.set(-0.35 * k, 0, 0.08); legL.knee.rotation.set(0.5 * k, 0, 0);
    legR.hip.rotation.set(0.25 * k, 0, -0.1); legR.knee.rotation.set(0.35 * k, 0, 0);
    spine.rotation.set(0.12 * k, -0.25 * k, 0); // vai trái (chân trước) hơi tới
    head.rotation.set(0.12, 0.25 * k, 0); // cằm thấp, mắt nhìn thẳng đối thủ
    armL.sh.rotation.set(-1.25 * k, 0, -0.35); armL.el.rotation.x = -2.1 * k;
    armR.sh.rotation.set(-1.35 * k, 0, 0.45); armR.el.rotation.x = -2.2 * k;
    // Thế thủ theo môn võ (c.fightStyle do fight.js đặt mỗi khung): mọi tư thế đòn dựng từ guard() nên mang dáng riêng của môn
    // ở phần thân / tay / chân không ra đòn.
    switch (c.fightStyle) {
      case 'karate': // zenkutsu-dachi: chân trước gập sâu, chân sau duỗi; tay trước đưa ra ngang ngực (kamae), tay sau rút về hông (hikite)
        pelvis.position.y = c.H - 0.13 * k; legL.hip.rotation.x = -0.6 * k; legL.knee.rotation.x = 0.75 * k; legR.hip.rotation.x = 0.5 * k; legR.knee.rotation.x = 0.1 * k;
        spine.rotation.set(0.04 * k, -0.15 * k, 0); head.rotation.set(0, 0.15 * k, 0);
        armL.sh.rotation.set(-1.35 * k, 0, -0.1); armL.el.rotation.x = -0.6 * k; armR.sh.rotation.set(0.25 * k, 0, 0.3); armR.el.rotation.x = -1.9 * k;
        break;
      case 'tkd': // gyeorugi: đứng nghiêng (vai trái tới), gối mềm, tay trước ngang ngực, tay sau trước bụng (thả thấp cho đòn chân)
        pelvis.rotation.y = -0.45 * k; legL.hip.rotation.set(-0.2 * k, 0, 0.06); legL.knee.rotation.x = 0.35 * k; legR.hip.rotation.set(0.22 * k, 0, -0.06); legR.knee.rotation.x = 0.4 * k;
        spine.rotation.set(0.05 * k, 0.25 * k, 0); head.rotation.set(0, 0.2 * k, 0);
        armL.sh.rotation.set(-0.95 * k, 0, -0.2); armL.el.rotation.x = -1.5 * k; armR.sh.rotation.set(-0.6 * k, 0, 0.3); armR.el.rotation.x = -1.9 * k;
        break;
      case 'vvn': // tấn thấp rộng, hai bàn tay mở đưa ra trước (thế thủ Vovinam)
        pelvis.position.y = c.H - 0.15 * k; legL.hip.rotation.set(-0.45 * k, 0, 0.2); legL.knee.rotation.x = 0.7 * k; legR.hip.rotation.set(0.35 * k, 0, -0.2); legR.knee.rotation.x = 0.55 * k;
        spine.rotation.set(0.2 * k, -0.2 * k, 0); head.rotation.set(0, 0.2 * k, 0);
        armL.sh.rotation.set(-1.5 * k, 0, -0.2); armL.el.rotation.x = -0.45 * k; armR.sh.rotation.set(-1.0 * k, 0, 0.5); armR.el.rotation.x = -1.95 * k; // tay trước mở chém ngang mặt, tay sau che ngực
        break;
      case 'wc': // tấn hẹp (nhị tự kiềm dương mã), tay giữ đường giữa: tay trước duỗi (man sau), tay sau che ngực (wu sau)
        pelvis.position.y = c.H - 0.1 * k; legL.hip.rotation.set(-0.25 * k, 0, -0.05); legL.knee.rotation.x = 0.55 * k; legR.hip.rotation.set(0.15 * k, 0, 0.05); legR.knee.rotation.x = 0.5 * k;
        spine.rotation.set(0.05 * k, 0, 0); head.rotation.set(-0.05, 0, 0);
        armL.sh.rotation.set(-1.3 * k, 0, -0.02); armL.el.rotation.x = -1.0 * k; armR.sh.rotation.set(-1.1 * k, 0, 0.02); armR.el.rotation.x = -1.7 * k;
        break;
      case 'judo': // đứng thẳng, hai tay đưa ra như đang nắm ve áo / tay áo đối thủ
        pelvis.position.y = c.H - 0.04 * k; legL.hip.rotation.set(-0.2 * k, 0, 0.12); legL.knee.rotation.x = 0.3 * k; legR.hip.rotation.set(0.15 * k, 0, -0.12); legR.knee.rotation.x = 0.3 * k;
        spine.rotation.set(0.15 * k, 0, 0); head.rotation.set(-0.05, 0, 0);
        armL.sh.rotation.set(-1.0 * k, 0, -0.15); armL.el.rotation.x = -0.9 * k; armR.sh.rotation.set(-1.15 * k, 0, 0.15); armR.el.rotation.x = -1.1 * k;
        break;
      default: break; // Kickboxing: thủ cao quyền anh như cũ
    }
  };
  switch (key) {
    case 'stance': {
      guard();
      const st = c.fightStyle, kb = st === 'kb' || !st, f = st === 'karate' ? 2 : kb ? 6.5 : 6, a = st === 'tkd' || kb ? 0.04 : st === 'karate' ? 0.01 : 0.035; // Taekwondo / Kickboxing nhún trên mũi chân, Karate đứng vững
      const b = Math.abs(s(tt * f)); pelvis.position.y += b * a;
      if (st === 'tkd' || kb) { legL.knee.rotation.x -= 0.22 * b; legR.knee.rotation.x -= 0.22 * b; } // nhún bằng gối: bàn chân không rời sàn
      if (kb) { const sw = s(tt * 3.2); spine.rotation.z = 0.09 * sw; pelvis.position.x = 0.04 * sw; head.rotation.z = -0.05 * sw; } // quyền anh: lắc đầu / thân trái phải
      armL.sh.rotation.x += s(tt * f) * 0.05; armR.sh.rotation.x -= s(tt * f) * 0.05;
      break;
    }
    case 'walk': {
      guard();
      // bước chân cộng thêm trên thế thủ của môn: Vịnh Xuân bước dồn ngắn nhanh, Vovinam bước thấp chắc, Kickboxing nảy
      const st = c.fightStyle, w = tt * (st === 'wc' ? 11 : st === 'vvn' ? 8 : 9), am = st === 'wc' ? 0.16 : st === 'kb' || !st ? 0.34 : 0.3;
      legL.hip.rotation.x += s(w) * am; legR.hip.rotation.x -= s(w) * am;
      legL.knee.rotation.x += Math.max(0, -s(w)) * am; legR.knee.rotation.x += Math.max(0, s(w)) * am;
      pelvis.position.y += Math.abs(s(w)) * (st === 'wc' ? 0.012 : 0.03);
      break;
    }
    case 'jab': {
      guard();
      const k = bump(u, 0.4);
      armL.sh.rotation.set(-1.25 - k * 0.5, 0, -0.35 + k * 0.3); armL.el.rotation.x = -2.1 + k * 2.1;
      spine.rotation.set(0.12 + k * 0.3, 0.25 - k * 0.7, 0); head.rotation.y = -0.2 + k * 0.2;
      pelvis.position.z = k * 0.18; legL.hip.rotation.x = -0.35 - k * 0.35; legR.hip.rotation.x = 0.25 + k * 0.3; // vươn người tới
      break;
    }
    // ======== Môn võ (fight.js STYLES đổi khoá tư thế / SM đặt tư thế riêng; thời gian / tầm đánh giữ nguyên) ========
    // Quy ước vặn người: đòn tay / chân PHẢI xoay hông + vai dương (vai phải ra trước), tay TRÁI xoay âm; đầu xoay bù để mắt vẫn nhìn đối thủ.
    // ---- Kickboxing (quyền anh + Muay Thái): thủ cao cằm thấp, đấm xoay hông vai, chân sau xoay gót; Muay vung ống quyển ----
    case 'kbjab': { // jab: tay trước bắn thẳng, vai trái đẩy tới, bước nhỏ; tay sau giữ cằm
      guard(); const k = bump(u, 0.4);
      armL.sh.rotation.set(-1.25 - 0.4 * k, 0, -0.35 + 0.3 * k); armL.el.rotation.x = -2.1 + 2.05 * k;
      pelvis.rotation.y = -0.2 * k; spine.rotation.y = -0.25 - 0.45 * k; head.rotation.y = 0.25 + 0.6 * k; pelvis.position.z = 0.18 * k;
      legL.hip.rotation.x = -0.35 - 0.3 * k;
      break;
    }
    case 'kbcross': { // cross: hông + vai phải xoay mạnh ra trước, gót chân sau xoay, tay phải duỗi thẳng; tay trước về che cằm
      guard(); const k = bump(u, 0.4);
      pelvis.rotation.y = 0.55 * k; spine.rotation.y = -0.25 + 0.75 * k; head.rotation.y = 0.25 - 1.2 * k; pelvis.position.z = 0.15 * k;
      armR.sh.rotation.set(-1.35 - 0.3 * k, 0, 0.45 - 0.45 * k); armR.el.rotation.x = -2.2 + 2.15 * k;
      armL.sh.rotation.set(-1.3, 0, -0.45); armL.el.rotation.x = -2.3;
      legR.hip.rotation.set(0.25 + 0.15 * k, 0.6 * k, -0.1); legR.knee.rotation.x = 0.35 - 0.2 * k; legL.hip.rotation.x = -0.35 - 0.25 * k;
      break;
    }
    case 'kbhook': { // móc trái: lên khuỷu ngang vai, vặn hông vai trái quét ngang, gót trước xoay
      guard(); const k = bump(u, 0.45), w = seg(u, 0, 0.25) * (1 - seg(u, 0.25, 0.45));
      pelvis.rotation.y = 0.15 * w - 0.5 * k; spine.rotation.set(0.15, -0.25 + 0.3 * w - 0.6 * k, -0.1 * k); head.rotation.y = 0.25 - 0.45 * w + 1.0 * k;
      armL.sh.rotation.set(-1.25 - 0.25 * k, 0, -0.35 + 1.25 * k); armL.el.rotation.x = -2.1 + 0.55 * k;
      armR.sh.rotation.set(-1.35, 0, 0.5); armR.el.rotation.x = -2.3;
      legL.hip.rotation.set(-0.35, -0.4 * k, 0.08); pelvis.position.y = c.H - 0.07;
      break;
    }
    case 'kbupper': { // móc lên tay phải: hạ gối, nghiêng phải lấy đà rồi xoay hông bật nắm đấm từ dưới lên cằm
      guard(); const k = bump(u, 0.45), w = seg(u, 0, 0.25) * (1 - seg(u, 0.25, 0.45));
      pelvis.position.y = c.H - 0.05 - 0.16 * w + 0.04 * k; pelvis.rotation.y = -0.2 * w + 0.45 * k;
      spine.rotation.set(0.12 + 0.3 * w - 0.25 * k, -0.25 - 0.2 * w + 0.6 * k, -0.15 * w); head.rotation.set(0.1 - 0.2 * k, 0.25 + 0.4 * w - 1.0 * k, 0);
      armR.sh.rotation.set(-1.35 + 0.95 * w - 0.95 * k, 0, 0.45 - 0.2 * k); armR.el.rotation.x = -2.2 + 0.4 * w + 0.8 * k;
      legL.knee.rotation.x = 0.5 + 0.35 * w; legR.knee.rotation.x = 0.35 + 0.35 * w; legR.hip.rotation.y = 0.4 * k;
      break;
    }
    case 'kboverhand': { // overhand phải: tay vòng qua đỉnh rồi giáng chéo xuống, người đổ theo, đầu cúi né; gót sau xoay
      guard(); const k = bump(u, 0.5), arc = Math.sin(Math.PI * seg(u, 0.05, 0.5));
      pelvis.rotation.y = -0.15 * arc * (1 - k) + 0.6 * k; pelvis.position.set(0, c.H - 0.07 - 0.05 * k, 0.2 * k);
      spine.rotation.set(0.15 + 0.28 * k, -0.25 + 0.8 * k, 0.15 * k); head.rotation.set(0.15 * k, 0.25 - 1.1 * k, 0);
      armR.sh.rotation.set(-1.35 - 1.15 * arc * (1 - k) - 0.2 * k, 0, 0.45 - 0.55 * k); armR.el.rotation.x = -2.2 + 0.9 * arc + 1.2 * k;
      armL.sh.rotation.set(-1.3, 0, -0.5); armL.el.rotation.x = -2.3;
      legL.hip.rotation.x = -0.35 - 0.55 * k; legL.knee.rotation.x = 0.5 + 0.4 * k; legR.hip.rotation.set(0.25 + 0.5 * k, 0.6 * k, -0.1); legR.knee.rotation.x = 0.35 - 0.25 * k;
      break;
    }
    case 'kblow': case 'kbbody': case 'kbhead': { // Muay đá đùi / thân / đầu: chân sau vung ống quyển gần thẳng, xoay cả người theo đòn, tay cùng phía vung ra sau
      guard(); roundKick(c, u, { hit: 0.38, h: key === 'kblow' ? 0.95 : key === 'kbbody' ? 1.3 : 2.25, muay: true }); // đầu: chân vút cao hẳn
      const k = Math.sin(Math.PI * clamp01(u));
      armR.sh.rotation.set(-1.35 + 2.25 * k, 0, 0.45 + 0.45 * k); armR.el.rotation.x = -2.2 + 1.9 * k; armL.sh.rotation.set(-1.45, 0, -0.4); armL.el.rotation.x = -2.2;
      if (key === 'kblow') pelvis.position.y -= 0.06 * k; // đá đùi: hạ trọng tâm
      break;
    }
    case 'kbknee': { // Muay gối ôm gáy: hai tay quàng sau gáy kéo đầu đối thủ xuống, hông đẩy tới, gối phải thúc lên
      guard(); const k = bump(u, 0.45), cl = sm(seg(u, 0, 0.2)) * (1 - sm(seg(u, 0.72, 1))); // cl: hai tay quàng gáy
      armL.sh.rotation.set(-1.25 - 0.65 * cl + 0.55 * k, 0, -0.35 + 0.25 * cl); armL.el.rotation.x = -2.1 + 0.9 * cl - 0.3 * k; armR.sh.rotation.set(-1.35 - 0.55 * cl + 0.55 * k, 0, 0.45 - 0.35 * cl); armR.el.rotation.x = -2.2 + 1.0 * cl - 0.3 * k;
      legR.hip.rotation.set(0.25 - 2.0 * k, 0, -0.1); legR.knee.rotation.x = 0.35 + 1.7 * k;
      pelvis.position.set(0, c.H - 0.03 + 0.06 * k, 0.25 * k); pelvis.rotation.x = -0.25 * k; spine.rotation.set(0.12 - 0.05 * k, -0.25 * (1 - k), 0); head.rotation.set(0.15, 0.25 * (1 - k), 0);
      break;
    }
    case 'kbsuperman': { // Superman punch: nhấc chân sau giả đá, bật lên lao tới, tay phải đấm thẳng dồn cả người, chân sau đá ngược ra sau
      guard(); const w = sm(seg(u, 0, 0.2)) * (1 - sm(seg(u, 0.2, 0.32))), k = sm(seg(u, 0.18, 0.36)) * (1 - sm(seg(u, 0.62, 0.95)));
      legR.hip.rotation.set(0.25 - 1.1 * w + 0.9 * k, 0, -0.1); legR.knee.rotation.x = 0.35 + 1.2 * w + 0.2 * k;
      legL.hip.rotation.set(-0.35 - 0.3 * k, 0, 0.1); legL.knee.rotation.x = 0.5 + 0.3 * k;
      pelvis.rotation.set(0.35 * k, 0.5 * k, 0); spine.rotation.set(0.12 + 0.2 * k, -0.25 + 0.6 * k, 0); head.rotation.set(-0.2 * k, 0.25 - 1.0 * k, 0);
      armR.sh.rotation.set(-1.35 + 0.8 * w - 0.4 * k, 0, 0.45 - 0.45 * k); armR.el.rotation.x = -2.2 + 2.15 * k;
      armL.sh.rotation.set(-1.3 + 1.2 * k, 0, -0.4); armL.el.rotation.x = -2.2 + 0.6 * k;
      break;
    }
    case 'kbtaunt': { // chữ ký Kickboxing: sau cú đá đầu trúng, lắc vai khiêu khích 0,3 s, hạ tay, hất cằm
      guard(); const sh = Math.sin(u * Math.PI * 4) * Math.sin(Math.PI * u);
      spine.rotation.set(0.05, -0.25 + 0.25 * sh, 0.18 * sh); head.rotation.set(-0.15, 0.25 - 0.2 * sh, 0);
      armL.sh.rotation.set(-0.7, 0, -0.3 - 0.2 * sh); armL.el.rotation.x = -1.6; armR.sh.rotation.set(-0.7, 0, 0.3 - 0.2 * sh); armR.el.rotation.x = -1.6;
      pelvis.position.y += Math.abs(sh) * 0.03;
      break;
    }
    // ---- Karatedo: zenkutsu-dachi, mọi đòn có kime (dừng gắt ở điểm cuối rồi rút về), đấm bắn từ hông, tay kia kéo về hông (hikite) ----
    case 'kaoi': case 'oizuki': { // Oi-zuki: lao tấn sâu, tay trước bắn thẳng, kime; tay sau ở hông
      guard(); const k = kime(u, 0.02, 0.28, 0.5);
      pelvis.position.set(0, c.H - 0.13 - 0.05 * k, 0.32 * k); pelvis.rotation.y = -0.25 * k;
      legL.hip.rotation.set(-0.6 - 0.25 * k, 0, 0.08); legL.knee.rotation.x = 0.75 + 0.15 * k; legR.hip.rotation.set(0.5 + 0.2 * k, 0, -0.1); legR.knee.rotation.x = 0.1;
      spine.rotation.set(0.04, -0.15 - 0.3 * k, 0); head.rotation.set(0, 0.15 + 0.55 * k, 0);
      armL.sh.rotation.set(-1.35 - 0.2 * k, 0, -0.1 + 0.08 * k); armL.el.rotation.x = -0.6 + 0.55 * k;
      armR.sh.rotation.set(0.25, 0, 0.3); armR.el.rotation.x = -1.9;
      break;
    }
    case 'kagyaku': case 'gyaku': { // Gyaku-zuki: hông bật xoay mạnh, tay sau bắn từ hông, tay trước giật về hông cùng lúc, kime
      guard(); const k = kime(u, 0.02, 0.3, 0.55);
      pelvis.rotation.y = 0.75 * k; pelvis.position.set(0, c.H - 0.13 - 0.04 * k, 0.2 * k);
      spine.rotation.set(0.04 + 0.08 * k, -0.15 + 0.55 * k, 0); head.rotation.set(0, 0.15 - 1.15 * k, 0);
      armR.sh.rotation.set(0.25 - 1.8 * k, 0, 0.3 - 0.18 * k); armR.el.rotation.x = -1.9 + 1.85 * k;
      armL.sh.rotation.set(-1.35 + 1.6 * k, 0, -0.1 - 0.15 * k); armL.el.rotation.x = -0.6 - 1.3 * k;
      legR.knee.rotation.x = 0.1 - 0.08 * k; legR.hip.rotation.y = 0.5 * k;
      break;
    }
    case 'kashuto': case 'shuto': { // Shuto-uchi: giơ cạnh bàn tay lên sau tai rồi chém chéo xuống, kime; tay kia hikite
      guard(); const k = kime(u, 0.3, 0.42, 0.62), w = seg(u, 0, 0.3) * (1 - seg(u, 0.3, 0.42));
      armR.sh.rotation.set(0.25 * (1 - w) * (1 - k) - 2.7 * w - 1.2 * k, 0, 0.3 + 0.3 * w - 0.2 * k); armR.el.rotation.x = -1.9 + 0.3 * w + 1.7 * k;
      armL.sh.rotation.set(-1.35 + 1.6 * k, 0, -0.1); armL.el.rotation.x = -0.6 - 1.3 * k;
      pelvis.rotation.y = -0.2 * w + 0.5 * k; spine.rotation.set(0.04 - 0.1 * w + 0.25 * k, -0.15 - 0.2 * w + 0.4 * k, 0); head.rotation.set(0, 0.15 - 0.7 * k, 0);
      break;
    }
    case 'kamae': { // Mae-geri đủ 4 nhịp: co gối lên → bắn búng (kime) → thu gối về → hạ chân
      guard(); const ch = sm(seg(u, 0, 0.25)) * (1 - sm(seg(u, 0.62, 0.86))), ext = kime(u, 0.25, 0.33, 0.4);
      legR.hip.rotation.set(0.5 * (1 - ch) - 1.55 * ch - 0.15 * ext, 0, -0.1); legR.knee.rotation.x = 0.1 * (1 - ch) + ch * (2.25 - 2.2 * ext);
      legL.hip.rotation.set(-0.3, 0, 0.08); legL.knee.rotation.x = 0.35; pelvis.position.y = c.H - 0.07; pelvis.rotation.y *= 1 - ch;
      spine.rotation.x = 0.04 - 0.2 * ext;
      break;
    }
    case 'kamawashi': case 'kajodan': { // Mawashi-geri / jodan: co gối, xoay hông bắn mu chân (kime) rồi thu gối về, giữ kamae + hikite
      guard(); roundKick(c, u, { hit: 0.38, h: key === 'kajodan' ? 1.95 : 1.6 });
      armL.sh.rotation.set(-1.3, 0, -0.1); armL.el.rotation.x = -0.7; armR.sh.rotation.set(0.25, 0, 0.3); armR.el.rotation.x = -1.9;
      break;
    }
    case 'kayoko': { // Yoko-geri kekomi: xoay ngang hẳn, co gối lên ngực, đạp cạnh bàn chân thẳng (kime) rồi thu về; kamae + hikite
      guard(); const hit = 0.38;
      const p = sm(seg(u, 0.03, hit - 0.1)) * (1 - sm(seg(u, hit + 0.25, 0.95))), ch = sm(seg(u, 0, hit - 0.1)) * (1 - sm(seg(u, hit + 0.3, 0.9))), ext = kime(u, hit - 0.1, hit, hit + 0.06);
      pelvis.rotation.y = pelvis.rotation.y * (1 - p) - 1.5 * p; pelvis.position.y = c.H - 0.06;
      legL.hip.rotation.set(-1.3 * ch * (1 - ext), 0, 1.55 * ext); legL.knee.rotation.x = 0.05 + 2.2 * ch * (1 - ext);
      legR.hip.rotation.set(0.05, 0, -0.1 * p); legR.knee.rotation.x = 0.25;
      spine.rotation.set(0.05, 0.4 * p, 0.5 * ext + 0.1 * p); head.rotation.set(0, 1.2 * p, -0.4 * ext);
      armL.sh.rotation.set(-1.3, 0, -0.1); armL.el.rotation.x = -0.7; armR.sh.rotation.set(0.25, 0, 0.3); armR.el.rotation.x = -1.9;
      break;
    }
    case 'karei': { // Rei (cúi chào) trước kỹ năng R: khép chân, tay xuôi, cúi người
      const k = Math.sin(Math.PI * clamp01(u));
      pelvis.position.set(0, c.H, 0); pelvis.rotation.set(0, 0, 0);
      for (const l of [legL, legR]) { l.hip.rotation.set(0, 0, 0); l.knee.rotation.set(0.05, 0, 0); }
      spine.rotation.set(0.6 * k, 0, 0); head.rotation.set(0.3 * k, 0, 0);
      armL.sh.rotation.set(0.05, 0, -0.08); armL.el.rotation.x = -0.1; armR.sh.rotation.set(0.05, 0, 0.08); armR.el.rotation.x = -0.1;
      break;
    }
    case 'empi': { // Empi-uchi: chỏ phải quét ngang, xoay hông phải ra trước, gập tay sát
      guard(); const k = kime(u, 0.02, 0.32, 0.5);
      pelvis.rotation.y = 0.6 * k; pelvis.position.set(0, c.H - 0.13, 0.2 * k);
      spine.rotation.set(0.15, -0.15 + 0.8 * k, 0.1 * k); head.rotation.set(-0.08, 0.15 - 1.1 * k, 0);
      armR.sh.rotation.set(-1.35 - 0.35 * k, 0.9 * k, 0.45 + 1.0 * k); armR.el.rotation.x = -2.2 - 0.4 * k;
      armL.sh.rotation.set(-1.35 + 1.6 * k, 0, -0.1); armL.el.rotation.x = -0.6 - 1.3 * k;
      break;
    }
    case 'uraken': { // Uraken: búng mu nắm tay trước ra ngoài, kime, đầu quay theo
      guard(); const k = kime(u, 0.02, 0.25, 0.45);
      armL.sh.rotation.set(-1.35 - 0.4 * k, 0.5 * k, -0.1 - 0.5 * k); armL.el.rotation.x = -0.6 - 1.0 * (1 - k) * seg(u, 0, 0.1) + 0.55 * k;
      spine.rotation.set(0.04, -0.15 - 0.3 * k, 0); head.rotation.set(0, 0.15 + 0.2 * k, 0);
      pelvis.position.z = 0.15 * k; legL.hip.rotation.x = -0.6 - 0.2 * k;
      break;
    }
    // ---- Taekwondo (đứng nghiêng, tay thấp, toàn đòn chân; chân trụ thẳng, nhón gót, hông xoay hết khi đá) ----
    case 'tkfront': { // Ap chagi: co gối thật cao lên ngực rồi búng cẳng chân thẳng ra trước bằng chân trước, thân hơi ngả sau
      guard(); const hit = 0.35;
      const lift = sm(seg(u, 0, hit - 0.08)) * (1 - sm(seg(u, hit + 0.2, 0.95))), ext = seg(u, hit - 0.1, hit) * (1 - seg(u, hit + 0.1, hit + 0.28));
      pelvis.rotation.y *= 1 - lift; pelvis.position.y = c.H - 0.03 + 0.04 * ext;
      legL.hip.rotation.set(-0.25 - 1.45 * lift - 0.2 * ext, 0, 0.06); legL.knee.rotation.x = 0.35 + 1.9 * lift * (1 - ext) - 0.3 * ext;
      legR.hip.rotation.set(0.12, 0, -0.08); legR.knee.rotation.x = 0.14;
      spine.rotation.set(0.08 - 0.3 * ext, 0, 0); head.rotation.set(0.1 * ext, 0, 0);
      armL.sh.rotation.set(-1.1, 0, -0.3); armL.el.rotation.x = -1.7; armR.sh.rotation.set(-0.7 + 0.6 * ext, 0, 0.35); armR.el.rotation.x = -1.5;
      break;
    }
    case 'tkround': { // Dollyo chagi: chân sau, xoay hông ~80° trên mũi chân trụ, gối nâng ngang rồi búng mu bàn chân, thân ngả ngược
      guard(); roundKick(c, u, { hit: 0.38, h: 1.7 });
      break;
    }
    case 'tkhook': { // Huryeo chagi: chân trước duỗi thẳng ngang lệch qua mục tiêu rồi gập gối giật gót ngang mặt
      guard(); const hit = 0.38;
      const p = sm(seg(u, 0.03, hit - 0.05)) * (1 - sm(seg(u, hit + 0.25, 0.95))), lift = sm(seg(u, 0, hit - 0.12)) * (1 - sm(seg(u, hit + 0.2, 0.9)));
      const hook = Math.sin(Math.PI * seg(u, hit - 0.08, hit + 0.16));
      pelvis.rotation.y = pelvis.rotation.y * (1 - p) - 1.45 * p; pelvis.position.y = c.H - 0.03 + 0.05 * p;
      legL.hip.rotation.set(-1.0 * lift * (1 - p), 0, 1.7 * p); legL.knee.rotation.x = 0.08 + 1.6 * lift * (1 - p) + 1.5 * hook;
      legR.hip.rotation.set(0.05, 0, -0.1 * p); legR.knee.rotation.x = 0.16;
      spine.rotation.set(0.05, 0.35 * p, 0.45 * p); head.rotation.set(0.05, 1.0 * p, -0.3 * p);
      armR.sh.rotation.set(-1.3, 0, 0.35); armR.el.rotation.x = -2.0;
      armL.sh.rotation.set(-1.0 + 1.4 * p, 0, -0.3 - 0.3 * p); armL.el.rotation.x = -1.6 + 1.2 * p;
      break;
    }
    case 'tkback': { // Dwi chagi: quay lưng (nửa vòng), co gối sát ngực rồi đạp gót thẳng ra sau trúng đối thủ, thân đổ tới, ngoái nhìn qua vai; xong xoay nốt về thế
      guard(); const hit = 0.42, end = 0.02 + (hit - 0.02) / 0.5;
      const a = -2 * Math.PI * sm(seg(u, 0.02, end)), tuck = sm(seg(u, 0.04, hit - 0.12)) * (1 - sm(seg(u, hit + 0.15, end))), t = seg(u, hit - 0.1, hit) * (1 - seg(u, hit + 0.12, end - 0.04));
      pelvis.rotation.y = pelvis.rotation.y * (1 - sm(seg(u, 0, 0.2))) + a; pelvis.position.y = c.H - 0.04 + 0.03 * t;
      legR.hip.rotation.set(-1.1 * tuck * (1 - t) + 1.55 * t, 0, -0.06); legR.knee.rotation.x = 0.3 + 1.9 * tuck * (1 - t) - 0.25 * t;
      legL.hip.rotation.set(-0.08, 0, 0.08); legL.knee.rotation.x = 0.2;
      spine.rotation.set(0.1 + 0.55 * t, 0.4 * t, 0); head.rotation.set(-0.3 * t, 1.1 * t, 0);
      armL.sh.rotation.set(-1.0, 0, -0.4); armL.el.rotation.x = -1.8; armR.sh.rotation.set(-1.0, 0, 0.4); armR.el.rotation.x = -1.8;
      break;
    }
    case 'tkyop': { // Yop chagi: xoay ngang hẳn người, co gối chân trước lên ngực rồi đạp cạnh bàn chân thẳng tới, thân nghiêng đối trọng
      guard(); const hit = 0.38;
      const p = sm(seg(u, 0.03, hit - 0.1)) * (1 - sm(seg(u, hit + 0.22, 0.95))), ch = sm(seg(u, 0, hit - 0.1)) * (1 - sm(seg(u, hit + 0.2, 0.9))), ext = seg(u, hit - 0.1, hit) * (1 - seg(u, hit + 0.12, hit + 0.3));
      pelvis.rotation.y = pelvis.rotation.y * (1 - p) - 1.5 * p; pelvis.position.y = c.H - 0.04 + 0.03 * ext;
      legL.hip.rotation.set(-1.3 * ch * (1 - ext), 0, 1.55 * ext); legL.knee.rotation.x = 0.05 + 2.2 * ch * (1 - ext);
      legR.hip.rotation.set(0.05, 0, -0.1 * p); legR.knee.rotation.x = 0.22;
      spine.rotation.set(0.05, 0.4 * p, 0.55 * ext + 0.1 * p); head.rotation.set(0, 1.2 * p, -0.4 * ext);
      armR.sh.rotation.set(-1.3, 0, 0.35); armR.el.rotation.x = -2.0; armL.sh.rotation.set(-0.9, 0, -0.3 - 0.4 * ext); armL.el.rotation.x = -1.0;
      break;
    }
    case 'tknaeryo': { // Naeryo chagi: chân sau duỗi thẳng vung từ ngoài vào lên quá đầu rồi bổ gót thẳng xuống, chân trụ hạ nhẹ lúc bổ
      guard(); const up = sm(seg(u, 0.02, 0.28)), down = sm(seg(u, 0.28, 0.42)), rel = sm(seg(u, 0.65, 0.95));
      legR.hip.rotation.set((-2.75 * up + 2.05 * down) * (1 - rel) + 0.2 * rel, 0, -0.3 * up * (1 - down)); legR.knee.rotation.x = 0.05 + 0.35 * rel;
      legL.hip.rotation.set(0, 0, 0.08); legL.knee.rotation.x = 0.14 + 0.2 * down * (1 - rel);
      pelvis.rotation.y *= 1 - up * (1 - rel); pelvis.position.y = c.H - 0.02 - 0.06 * down * (1 - rel);
      spine.rotation.set(0.05 - 0.4 * up * (1 - down) + 0.35 * down * (1 - rel), 0, 0); head.rotation.set(-0.2 * up * (1 - down), 0, 0);
      armL.sh.rotation.set(-0.9 - 0.4 * up * (1 - down), 0, -0.6); armL.el.rotation.x = -1.2; armR.sh.rotation.set(-0.5, 0, 0.7); armR.el.rotation.x = -1.0;
      break;
    }
    case 'tktwio': { // Twio dollyo chagi (đá xoay 360° trên không): quay lưng, gối trái bật lên lấy đà, chân phải búng vòng cầu lúc hông xoay tới, xoay nốt về thế
      guard(); const hit = 0.37;
      const a = u < hit ? -0.45 - 4.43 * sm(seg(u, 0.02, hit)) : -4.88 - 1.85 * sm(seg(u, hit, 0.9));
      const tuck = Math.sin(Math.PI * seg(u, 0.02, hit + 0.12)), cham = Math.sin(Math.PI * seg(u, 0.05, hit)), kp = sm(seg(u, hit - 0.12, hit)) * (1 - sm(seg(u, hit + 0.12, 0.8)));
      pelvis.rotation.y = a; pelvis.position.y = c.H;
      legL.hip.rotation.set(-1.3 * tuck, 0, 0.1); legL.knee.rotation.x = 0.3 + 1.9 * tuck;
      legR.hip.rotation.set(-0.9 * cham * (1 - kp), 0, -1.6 * kp); legR.knee.rotation.x = 0.06 + 1.8 * cham * (1 - kp);
      spine.rotation.set(0.05, -0.3 * kp, -0.4 * kp); head.rotation.set(0, -0.9 * kp, 0.2 * kp);
      armL.sh.rotation.set(-1.2, 0, -0.6 - 0.5 * kp); armL.el.rotation.x = -1.5; armR.sh.rotation.set(-0.4 + 0.8 * kp, 0, 0.5 + 0.4 * kp); armR.el.rotation.x = -1.0;
      break;
    }
    case 'tkspin': { // Dwi huryeo chagi (đá móc xoay hậu): quay lưng một vòng, chân phải duỗi thẳng quét ngang, gót trúng lúc chân chỉ về đối thủ
      guard(); spinHook(c, u, 0.38, 1.75);
      break;
    }
    case 'tkjump': { // Twio ap chagi: bật nhảy, gối trái co cao lấy đà, chân phải búng thẳng lên mặt, hai tay vung lên
      guard(); const hit = 0.32;
      const L = Math.sin(Math.PI * seg(u, 0.02, hit + 0.25)), cham = sm(seg(u, 0.05, hit - 0.1)) * (1 - sm(seg(u, hit + 0.2, 0.85))), ext = seg(u, hit - 0.1, hit) * (1 - seg(u, hit + 0.15, hit + 0.4));
      pelvis.rotation.y *= 1 - L; pelvis.position.y = c.H;
      legL.hip.rotation.set(-1.5 * L, 0, 0.1); legL.knee.rotation.x = 0.3 + 1.9 * L;
      legR.hip.rotation.set(-0.2 - 1.45 * cham - 0.35 * ext, 0, -0.06); legR.knee.rotation.x = 0.3 + 1.8 * cham * (1 - ext) - 0.24 * ext;
      spine.rotation.set(0.1 - 0.35 * ext, 0, 0); head.rotation.set(0.1 * ext, 0, 0);
      armL.sh.rotation.set(-0.6 - 1.2 * L, 0, -0.3); armL.el.rotation.x = -1.0; armR.sh.rotation.set(-0.6 + 0.8 * ext, 0, 0.4); armR.el.rotation.x = -1.2;
      break;
    }
    // ---- Vịnh Xuân quyền: nhị tự kiềm dương mã, nắm đấm dựng đứng bắn đường giữa, khuỷu thấp, bẫy tay (lap / pak / bong sau), đá thấp;
    // mọi đòn xong tay về lại man sau / wu sau (wcBase) ----
    case 'st_wc': { wcBase(c); pelvis.position.y += Math.abs(s(tt * 5)) * 0.015; armL.sh.rotation.x += s(tt * 5) * 0.03; break; }
    case 'wcchain': { // liên hoàn xung quyền: hai nắm đấm dựng đứng thay nhau bắn thẳng, tay này rút về đúng lúc tay kia ra, bước dồn tới
      wcBase(c); const p = u * 4, i = Math.min(3, Math.floor(p)), e = Math.sin(Math.PI * (p - i)), left = i % 2 === 0, A = sm(seg(u, 0, 0.12)) * (1 - sm(seg(u, 0.88, 1)));
      const b = [armL.sh.rotation.x, armL.sh.rotation.z, armL.el.rotation.x, armR.sh.rotation.x, armR.sh.rotation.z, armR.el.rotation.x]; // thế man sau / wu sau
      wcPunch(c, left ? e : 1 - e, left ? 1 - e : e);
      const mix = (v, i0) => b[i0] + (v - b[i0]) * A; // đầu / cuối đòn hoà về thế thủ
      armL.sh.rotation.x = mix(armL.sh.rotation.x, 0); armL.sh.rotation.z = mix(armL.sh.rotation.z, 1); armL.el.rotation.x = mix(armL.el.rotation.x, 2);
      armR.sh.rotation.x = mix(armR.sh.rotation.x, 3); armR.sh.rotation.z = mix(armR.sh.rotation.z, 4); armR.el.rotation.x = mix(armR.el.rotation.x, 5);
      pelvis.position.z = 0.12 * Math.sin(Math.PI * u); spine.rotation.x = 0.05 + 0.08 * Math.sin(Math.PI * u);
      break;
    }
    case 'wcpalm': { // phách thủ: tay trái lap (ép tay đối thủ xuống), tay phải đẩy chưởng thẳng đường giữa, hông phải nhích tới
      wcBase(c); const k = bump(u, 0.4);
      armR.sh.rotation.set(-1.05 - 0.45 * k, 0, 0.42 - 0.3 * k); armR.el.rotation.x = -1.75 + 1.7 * k;
      armL.sh.rotation.set(-1.25 + 0.6 * k, 0, -0.18 - 0.1 * k); armL.el.rotation.x = -0.75 - 0.7 * k;
      pelvis.position.z = 0.15 * k; pelvis.rotation.y = 0.2 * k; head.rotation.y = -0.2 * k;
      break;
    }
    case 'wclap': { // lap sau: tay trái giật tay đối thủ xuống về phía mình, cùng lúc nắm đấm phải dựng đứng bắn thẳng
      wcBase(c); const k = bump(u, 0.4), lap = sm(seg(u, 0, 0.25)) * (1 - sm(seg(u, 0.6, 0.95)));
      armL.sh.rotation.set(-1.25 + 0.85 * lap, 0, -0.18 - 0.15 * lap); armL.el.rotation.x = -0.75 - 0.9 * lap;
      armR.sh.rotation.set(-1.05 - 0.45 * k, 0, 0.42 - 0.3 * k); armR.el.rotation.x = -1.75 + 1.7 * k;
      pelvis.position.z = 0.18 * k; spine.rotation.x = 0.05 + 0.12 * k;
      break;
    }
    case 'wcbong': { // bong sau: khuỷu trái nâng xoay ra ngoài (cánh tay như cánh chim) đỡ lệch đòn, tay phải xung quyền
      wcBase(c); const b = sm(seg(u, 0, 0.25)) * (1 - sm(seg(u, 0.6, 0.95))), k = bump(seg(u, 0.15, 1), 0.35);
      armL.sh.rotation.set(-1.0, 0.6 * b, -0.18 + 0.9 * b); armL.el.rotation.x = -0.75 - 0.6 * b;
      armR.sh.rotation.set(-1.05 - 0.45 * k, 0, 0.42 - 0.3 * k); armR.el.rotation.x = -1.75 + 1.7 * k;
      pelvis.position.z = 0.14 * k; pelvis.rotation.y = 0.15 * k;
      break;
    }
    case 'wcdouble': case 'wcinch': { // song chưởng / thốn kình: tay chạm sẵn mục tiêu, khựng 0,08 s, rồi giật cả thân bung lực một inch đẩy văng
      // (wcdouble: hai chưởng; wcinch: nắm đấm dựng đứng tay phải)
      wcBase(c); const touch = sm(seg(u, 0.05, 0.28)) * (1 - sm(seg(u, 0.7, 0.98))), jolt = seg(u, 0.36, 0.42) * (1 - sm(seg(u, 0.55, 0.85)));
      const e = 0.82 * touch + 0.18 * jolt;
      armR.sh.rotation.set(-1.05 - 0.5 * e, 0, 0.42 - 0.3 * e); armR.el.rotation.x = -1.75 + 1.7 * e;
      if (key === 'wcdouble') { armL.sh.rotation.set(-1.25 - 0.3 * e, 0, -0.18 + 0.08 * e); armL.el.rotation.x = -0.75 + 0.7 * e; }
      else { armL.sh.rotation.set(-1.25 + 0.25 * touch, 0, -0.18 - 0.17 * touch); armL.el.rotation.x = -0.75 - 1.15 * touch; } // tay trái rút về che ngực
      pelvis.position.z = 0.12 * touch + 0.16 * jolt; spine.rotation.x = 0.05 + 0.18 * jolt; pelvis.position.y -= 0.04 * jolt;
      legL.hip.rotation.x = -0.12 - 0.4 * touch; legR.hip.rotation.x = 0.05 + 0.3 * jolt;
      break;
    }
    case 'wcwave': { // Nộ Vịnh Xuân chưởng phong: u 0–0,5 gồng (hạ tấn, hai tay rút về hông), 0,5–0,6 đẩy song chưởng, giữ tới 0,85 rồi về thế thủ
      wcBase(c); const g = sm(seg(u, 0, 0.45)) * (1 - sm(seg(u, 0.5, 0.58))), e = sm(seg(u, 0.5, 0.58)) * (1 - sm(seg(u, 0.85, 1))), b = 1 - g - e;
      for (const [a, sd] of [[armR, 1], [armL, -1]]) {
        a.sh.rotation.set(b * a.sh.rotation.x + 0.45 * g - 1.48 * e, 0, b * a.sh.rotation.z + sd * (0.3 * g + 0.1 * e)); a.el.rotation.x = b * a.el.rotation.x - 1.95 * g - 0.08 * e;
      }
      pelvis.position.y -= 0.12 * g + 0.06 * e; pelvis.position.z = -0.05 * g + 0.2 * e;
      spine.rotation.x = 0.05 - 0.14 * g + 0.16 * e; head.rotation.x = -0.05 + 0.1 * g;
      legL.hip.rotation.x += -0.3 * e; legL.knee.rotation.x += 0.3 * g - 0.15 * e; legR.knee.rotation.x += 0.3 * g; legR.hip.rotation.x += 0.15 * e;
      break;
    }
    case 'wcstomp': case 'wcknee': { // đạp ống quyển (wcstomp) / đạp gối (wcknee): gót chân trước đạp thấp thẳng, tay giữ đường giữa; không đá cao
      wcBase(c); const k = bump(u, 0.4), ch = clamp01(u / 0.3) * (1 - clamp01((u - 0.7) / 0.3)), hi = key === 'wcknee' ? 0.35 : 0;
      legL.hip.rotation.set(-0.12 - (0.8 + hi) * ch - 0.2 * k, -0.25 * (1 - ch), -0.12 * (1 - ch)); legL.knee.rotation.x = 0.6 + 0.9 * ch - 1.4 * k;
      spine.rotation.x = 0.05 - 0.15 * k; pelvis.position.z = 0.12 * k;
      break;
    }
    // ---- Vovinam: trung bình tấn, bàn tay mở (tay trước chém ngang mặt, tay sau che ngực); chỏ / gối dồn cả thân; đòn chân kẹp quật ----
    case 'vvsalute': { // chào Vovinam trước kỹ năng R: đứng nghiêm, nắm tay phải đặt lên ngực trái
      const k = clamp01(u * 4) * (1 - clamp01((u - 0.8) / 0.2));
      pelvis.position.set(0, c.H, 0); pelvis.rotation.set(0, 0, 0);
      for (const l of [legL, legR]) { l.hip.rotation.set(0, 0, 0); l.knee.rotation.set(0.05, 0, 0); }
      spine.rotation.set(0, 0, 0); head.rotation.set(0.1 * k, 0, 0);
      armR.sh.rotation.set(-1.0 * k, 0, 0.95 * k); armR.el.rotation.x = -2.3 * k; armL.sh.rotation.set(0.05, 0, -0.1); armL.el.rotation.x = -0.1;
      break;
    }
    case 'vvclinch': { // kẹp cổ: tay trước chụp gáy kéo về, tay sau đấm thẳng (xoay hông phải)
      guard(); const k = bump(u, 0.35), p = bump(u, 0.6);
      armL.sh.rotation.set(-1.5 - 0.35 * k, 0.35 * k, -0.2 + 0.15 * k); armL.el.rotation.x = -0.45 - 0.9 * k;
      armR.sh.rotation.set(-1.0 - 0.6 * p, 0, 0.5 - 0.45 * p); armR.el.rotation.x = -1.95 + 1.9 * p;
      pelvis.position.z = 0.25 * k; pelvis.rotation.y = 0.45 * p; spine.rotation.set(0.2 + 0.25 * k, -0.2 + 0.6 * p, 0); head.rotation.set(-0.08, 0.2 - 1.0 * p, 0);
      legL.hip.rotation.x = -0.45 - 0.3 * k; legR.hip.rotation.x = 0.35 + 0.3 * k;
      break;
    }
    case 'vvelbow': { // chỏ phải: bước dồn, hạ trọng tâm, xoay hông phải quét chỏ chéo lên, cả thân đổ theo
      guard(); const k = bump(u, 0.45);
      armR.sh.rotation.set(-1.35 - 1.0 * k, 0.4 * k, 0.45 + 0.1 * k); armR.el.rotation.x = -2.2 - 0.4 * k;
      armL.sh.rotation.set(-1.5 + 0.4 * k, 0, -0.2); armL.el.rotation.x = -0.45 - 1.2 * k;
      pelvis.rotation.y = 0.65 * k; pelvis.position.set(0, c.H - 0.15 - 0.08 * k, 0.3 * k);
      spine.rotation.set(0.2 + 0.1 * k, -0.2 + 0.8 * k, 0); head.rotation.set(-0.08 - 0.1 * k, 0.2 - 1.2 * k, 0);
      legR.hip.rotation.set(0.35 + 0.35 * k, 0.5 * k, -0.2); legL.hip.rotation.x = -0.45 - 0.25 * k;
      break;
    }
    case 'vvknee': case 'vvflyknee': { // gối ôm gáy: hai tay kéo gáy xuống, hông đẩy tới dồn cả thân, gối sau thúc lên (vvflyknee: bật bay, tay vung lên)
      guard(); const k = bump(u, 0.45), fly = key === 'vvflyknee';
      armL.sh.rotation.set(-1.5 - 0.5 * k - (fly ? 0.4 * k : 0), 0.3 * k, -0.2 + 0.15 * k); armL.el.rotation.x = -0.45 - 0.8 * k;
      armR.sh.rotation.set(-1.0 - 1.0 * k - (fly ? 0.4 * k : 0), -0.3 * k, 0.5 - 0.4 * k); armR.el.rotation.x = -1.95 + 0.8 * k;
      legR.hip.rotation.set(0.35 - 2.15 * k, 0, -0.1); legR.knee.rotation.x = 0.55 + 1.6 * k;
      if (fly) { legL.hip.rotation.set(-0.45 + 0.9 * k, 0, 0.1); legL.knee.rotation.x = 0.7 + 0.4 * k; }
      pelvis.position.set(0, c.H - 0.15 + 0.12 * k, 0.3 * k); pelvis.rotation.x = -0.3 * k; spine.rotation.set(0.2 - 0.05 * k, -0.2 * (1 - k), 0); head.rotation.set(0.1 * k, 0.2 * (1 - k), 0);
      break;
    }
    case 'vvlock': { // Vovinam R lúc lộn vòng (fight.js xoay cả người nằm ngang): hai chân kẹp cổ đối thủ, tay dang giữ thăng bằng
      guard(); pelvis.position.set(0, c.H, 0); pelvis.rotation.set(0, 0, 0); spine.rotation.set(-0.15, 0, 0); head.rotation.set(-0.3, 0, 0);
      legL.hip.rotation.set(-0.35, 0, 0.12); legL.knee.rotation.x = 0.7; legR.hip.rotation.set(0.15, 0, -0.12); legR.knee.rotation.x = 0.9;
      armL.sh.rotation.set(-0.4, 0, -1.3); armL.el.rotation.x = -0.3; armR.sh.rotation.set(-0.4, 0, 1.3); armR.el.rotation.x = -0.3;
      break;
    }
    case 'vvscissor': { // đòn chân kẹp cổ: bật lên, thân xoay nằm ngang, hai chân mở như kéo rồi kẹp cổ, xoắn người quật xuống
      guard(); const j = bump(u, 0.45), cl = clamp01((u - 0.35) / 0.25) * (1 - clamp01((u - 0.85) / 0.15)), tw = sm(seg(u, 0.55, 0.9)) * (1 - clamp01((u - 0.9) / 0.1));
      pelvis.position.y = c.H - 0.15 * (1 - j) + 0.45 * j; pelvis.rotation.set(0, -0.4 * j - 1.1 * tw, 1.35 * j);
      legL.hip.rotation.set(-0.35 - 1.5 * j + 1.0 * cl, 0, 0.25 * j); legL.knee.rotation.x = 0.4 - 0.25 * cl;
      legR.hip.rotation.set(0.25 + 1.1 * j - 0.9 * cl, 0, -0.25 * j); legR.knee.rotation.x = 0.4 - 0.25 * cl;
      spine.rotation.set(0.1, 0.3 * tw, -0.55 * j); head.rotation.set(0, -0.3 * j, 0.45 * j);
      armL.sh.rotation.set(-1.5 + 0.6 * j, 0, -0.2 - 1.3 * j); armL.el.rotation.x = -0.45 - 0.15 * j; armR.sh.rotation.set(-1.0 + 0.1 * j, 0, 0.5 + 1.0 * j); armR.el.rotation.x = -1.95 + 1.35 * j;
      break;
    }
    // ---- Judo: nắm áo, kéo, vào hông, quật; đòn hi sinh (sutemi-waza) thì người quật cũng ngã lưng xuống sàn rồi bật dậy ----
    case 'st_judo': { guard(); spine.rotation.z = s(tt * 2.5) * 0.04; pelvis.position.x = s(tt * 2.5) * 0.03; break; } // shizen-tai, đung đưa tìm tay nắm
    case 'jdgrab': { // Kumi-kata: bước vào, tay trái nắm tay áo, tay phải nắm ve áo đối thủ
      guard(); const k = bump(u, 0.45);
      armL.sh.rotation.x = -1.0 - 0.5 * k; armL.el.rotation.x = -0.9 + 0.7 * k; armR.sh.rotation.x = -1.15 - 0.6 * k; armR.el.rotation.x = -1.1 + 0.8 * k;
      pelvis.position.z = 0.25 * k; legL.hip.rotation.x = -0.2 - 0.35 * k;
      break;
    }
    case 'jdpull': { // Kuzushi: giật hai tay về phía mình và lên, lùi chân sau, vặn người phá thăng bằng đối thủ
      guard(); const k = bump(u, 0.45);
      armL.sh.rotation.x = -1.0 + 0.6 * k; armL.el.rotation.x = -0.9 - 1.0 * k; armR.sh.rotation.x = -1.15 + 0.2 * k; armR.el.rotation.x = -1.1 - 0.6 * k;
      pelvis.position.z = -0.15 * k; spine.rotation.set(0.15 - 0.2 * k, 0.6 * k, 0); legR.hip.rotation.x = 0.15 + 0.3 * k;
      break;
    }
    case 'jdkouchi': { // Ko-uchi-gari: ép ngực tới, bàn chân phải móc vào trong gót chân đối thủ rồi gặt ngang
      guard(); const k = bump(u, 0.45), sw = sm(seg(u, 0.2, 0.5)) * (1 - sm(seg(u, 0.65, 0.95)));
      pelvis.position.z = 0.25 * k; pelvis.position.y = c.H - 0.04 - 0.06 * k; spine.rotation.x = 0.15 + 0.35 * k;
      legR.hip.rotation.set(-0.55 * k, 0, 0.3 * k - 0.4 * sw); legR.knee.rotation.x = 0.25 + 0.2 * k; legL.knee.rotation.x = 0.3 + 0.3 * k;
      armR.sh.rotation.x = -1.15 - 0.3 * k; armR.el.rotation.x = -1.1 + 0.7 * k; armL.sh.rotation.x = -1.0 + 0.2 * k; armL.el.rotation.x = -0.9 - 0.4 * k;
      break;
    }
    case 'jdouchi': { // O-uchi-gari: chân phải luồn vào giữa hai chân đối thủ, vẽ vòng gặt chân trái họ ra sau, ngực đè tới
      guard(); const k = bump(u, 0.45), circ = seg(u, 0.15, 0.6), out = sm(seg(u, 0.35, 0.6)) * (1 - sm(seg(u, 0.7, 0.95)));
      pelvis.position.z = 0.3 * k; pelvis.position.y = c.H - 0.04 - 0.08 * k; spine.rotation.x = 0.15 + 0.5 * k;
      legR.hip.rotation.set(-0.7 * Math.sin(Math.PI * circ) + 0.35 * out, 0, 0.3 * Math.sin(Math.PI * circ) - 0.55 * out); legR.knee.rotation.x = 0.4;
      legL.knee.rotation.x = 0.3 + 0.4 * k;
      armR.sh.rotation.x = -1.15 - 0.45 * k; armR.el.rotation.x = -1.1 + 0.8 * k; armL.sh.rotation.x = -1.0 + 0.3 * k; armL.el.rotation.x = -0.9 - 0.5 * k;
      break;
    }
    case 'jdseoi': case 'jdthrow': { // Ippon seoi-nage (jdthrow: O-goshi, vào hông nông hơn): xoay lưng vào, hạ thấp hông dưới đối thủ, tay phải
      // móc nách đưa lên vai, rồi cúi gập người kéo đối thủ lộn qua vai; xoay nốt về thế
      guard(); const deep = key === 'jdseoi' ? 1 : 0.6;
      const turn = sm(seg(u, 0, 0.22)), back = sm(seg(u, 0.62, 0.95)), T = turn * (1 - back), low = T * (1 - sm(seg(u, 0.45, 0.75))), thr = sm(seg(u, 0.22, 0.48)) * (1 - back);
      pelvis.rotation.y = pelvis.rotation.y * (1 - turn) - Math.PI * turn - Math.PI * back; pelvis.position.z = 0.3 * T; pelvis.position.y = c.H - 0.04 - 0.38 * deep * low;
      legL.hip.rotation.set(-0.2 - 0.9 * deep * low, 0, 0.18); legL.knee.rotation.x = 0.3 + 1.5 * deep * low;
      legR.hip.rotation.set(0.1 - 0.9 * deep * low, 0, -0.18); legR.knee.rotation.x = 0.3 + 1.5 * deep * low;
      spine.rotation.set(0.15 + 1.25 * thr, 0, 0); head.rotation.set(0.25 * thr, 0, 0);
      armR.sh.rotation.set(-1.15 - 1.45 * T * deep + 1.4 * thr, 0, 0.1); armR.el.rotation.x = -1.1 - 0.6 * T + 0.6 * thr;
      armL.sh.rotation.set(-1.0 + 0.6 * T * (1 - thr) + 0.9 * thr, 0, -0.15); armL.el.rotation.x = -0.9 - 0.6 * thr;
      break;
    }
    case 'jduchimata': { // Uchi-mata: xoay lưng vào, chân phải hất ngược lên cao giữa hai đùi đối thủ, đầu cúi xuống như bập bênh
      guard(); const turn = sm(seg(u, 0, 0.22)), back = sm(seg(u, 0.62, 0.95)), T = turn * (1 - back), lift = sm(seg(u, 0.22, 0.45)) * (1 - sm(seg(u, 0.6, 0.9)));
      pelvis.rotation.y = pelvis.rotation.y * (1 - turn) - Math.PI * turn - Math.PI * back; pelvis.position.z = 0.28 * T; pelvis.position.y = c.H - 0.04 - 0.06 * T * (1 - lift);
      legR.hip.rotation.set(0.15 + 2.1 * lift, 0, -0.12); legR.knee.rotation.x = 0.3 - 0.2 * lift;
      legL.hip.rotation.set(-0.15 * T, 0, 0.12); legL.knee.rotation.x = 0.1 + 0.3 * T * (1 - lift);
      spine.rotation.set(0.15 + 0.3 * T + 1.0 * lift, 0, 0); head.rotation.set(0.3 * lift, 0, 0);
      armR.sh.rotation.set(-1.15 - 1.0 * T + 0.8 * lift, 0, 0.25); armR.el.rotation.x = -1.1;
      armL.sh.rotation.set(-1.0 + 0.8 * lift, 0, -0.15); armL.el.rotation.x = -0.9 - 0.6 * lift;
      break;
    }
    case 'jdreap': case 'jdsweep': { // jdreap: O-soto-gari: bước chân trái cạnh đối thủ, chân phải vung qua rồi gặt mạnh ra sau, ngực đè đối thủ
      // ngã ngửa; jdsweep: De-ashi-barai: quét bàn chân trước sát sàn, hai tay kéo ngược chiều
      guard();
      if (key === 'jdsweep') {
        const k = bump(u, 0.45);
        legL.hip.rotation.set(-0.2 - 0.25 * k, 0, 0.12 - 0.8 * k); legL.knee.rotation.x = 0.3 - 0.25 * k;
        spine.rotation.set(0.15, 0.4 * k, 0.15 * k); armL.sh.rotation.x = -1.0 + 0.4 * k; armR.sh.rotation.x = -1.15 - 0.3 * k; armR.el.rotation.x = -1.1 + 0.5 * k;
        break;
      }
      const step = sm(seg(u, 0, 0.2)) * (1 - sm(seg(u, 0.7, 1))), fwd = sm(seg(u, 0.05, 0.25)) * (1 - sm(seg(u, 0.25, 0.42))), reap = sm(seg(u, 0.28, 0.45)) * (1 - sm(seg(u, 0.65, 0.95)));
      pelvis.rotation.y = pelvis.rotation.y * (1 - step) + 0.45 * step; pelvis.position.z = 0.3 * step;
      legR.hip.rotation.set(0.15 - 0.9 * fwd + 1.75 * reap, 0, -0.12); legR.knee.rotation.x = 0.15 + 0.25 * fwd;
      legL.hip.rotation.set(-0.25 * step, 0, 0.12); legL.knee.rotation.x = 0.35;
      spine.rotation.set(0.15 + 0.85 * reap, 0, 0); head.rotation.set(0.2 * reap, 0, 0);
      armR.sh.rotation.set(-1.15 - 0.5 * step, 0, 0.15); armR.el.rotation.x = -1.1 + 0.9 * reap;
      armL.sh.rotation.set(-1.0 + 0.7 * reap, 0, -0.15); armL.el.rotation.x = -0.9 - 0.7 * reap;
      break;
    }
    // Đòn hi sinh: người quật ngã lưng xuống sàn cùng đối thủ rồi bật dậy (jdurend: phần sau của ura-nage, nối sau chiêu Nộ Judo).
    case 'jdura': case 'jdurend': case 'jdtomoe': case 'jdjuji': case 'jdkani': sutemi(c, key === 'jdurend' ? 'jdura' : key, key === 'jdurend' ? 0.2 + 0.8 * u : u); break;
    case 'jdairkumi': { // Tobi kumi-kata: lao từ trên xuống, hai tay vươn chụp ve áo / tay áo
      const k = clamp01(u / 0.3) * (1 - clamp01((u - 0.75) / 0.25));
      guard(); pelvis.rotation.x = 0.3 * k; spine.rotation.x = 0.15 + 0.25 * k;
      armL.sh.rotation.set(-1.0 - 0.6 * k, 0, -0.15); armL.el.rotation.x = -0.9 + 0.6 * k; armR.sh.rotation.set(-1.15 - 0.7 * k, 0, 0.15); armR.el.rotation.x = -1.1 + 0.7 * k;
      legL.hip.rotation.x = -0.9; legL.knee.rotation.x = 1.3; legR.hip.rotation.x = -0.5; legR.knee.rotation.x = 1.1;
      break;
    }
    case 'jdairbarai': { // Ashi-barai trên không: chân trái quét ngang thấp, hai tay giật ngược chiều
      const k = bump(u, 0.45);
      guard(); legL.hip.rotation.set(-0.4, 0, 0.15 + 0.85 * k); legL.knee.rotation.x = 0.15; legR.hip.rotation.x = -0.8; legR.knee.rotation.x = 1.4;
      spine.rotation.set(0.15, 0.4 * k, -0.2 * k); armL.sh.rotation.x = -1.0 + 0.5 * k; armL.el.rotation.x = -1.2; armR.sh.rotation.x = -1.2 - 0.4 * k;
      break;
    }
    // ---- Cúi (giữ S / ↓) và đòn thấp (fight.js: crouch, crouchblock, lowJab, S + J theo môn) ----
    case 'crouch': case 'crouchblock': case 'lowjab': { // cúi thấp ~40 %: gối gập, thân đổ nhẹ, nửa trên giữ thế thủ của môn
      if (c.fightStyle === 'wc') wcBase(c); else guard();
      crouchLegs(c, 1);
      if (key === 'crouch') { pelvis.position.y += Math.abs(s(tt * 4)) * 0.01; break; }
      if (key === 'crouchblock') { // hai tay kéo sát che mặt / ngực, giật nhẹ khi vừa đỡ (u)
        const j = clamp01(u) ** 2;
        armL.sh.rotation.set(-1.45 + 0.25 * j, 0.35, -0.25); armL.el.rotation.x = -2.4 + 0.3 * j; armR.sh.rotation.set(-1.4 + 0.25 * j, -0.35, 0.25); armR.el.rotation.x = -2.4 + 0.3 * j;
        spine.rotation.x += 0.15 - 0.2 * j; pelvis.position.z = -0.12 * j; break;
      }
      const k = bump(u, 0.4); // lowjab: đấm thẳng tay trước vào bụng, vai trái đẩy tới
      armL.sh.rotation.set(-1.25 - 0.3 * k, 0, -0.35 + 0.3 * k); armL.el.rotation.x = -2.1 + 2.05 * k;
      spine.rotation.y = -0.25 - 0.4 * k; head.rotation.y = 0.25 + 0.5 * k; pelvis.position.z = 0.15 * k;
      break;
    }
    // S + H riêng từng môn: đòn chọc thấp nhanh (đứng hạ thấp, ra đòn ngắn)
    case 'kblteep': { // Kickboxing low teep: hạ trọng tâm, chân trước đạp thẳng lòng bàn chân vào ống chân đối thủ, thân ngả sau
      guard(); crouchLegs(c, 0.8); const k = bump(u, 0.4);
      legL.hip.rotation.set(-1.12 + 0.2 * k, 0, 0.08); legL.knee.rotation.x = 1.8 * (1 - k) + 0.05;
      spine.rotation.x -= 0.25 * k; pelvis.position.z = 0.1 * k;
      break;
    }
    case 'kagedan': { // Karatedo gedan-zuki: hạ tấn sâu, dồn tới, đấm chéo xuống thấp (kime), tay kia hikite
      guard(); crouchLegs(c, 0.85); const k = kime(u, 0.02, 0.3, 0.5);
      pelvis.position.z = 0.3 * k; pelvis.rotation.y = -0.25 * k;
      armL.sh.rotation.set(-1.35 + 0.45 * k, 0, -0.1 + 0.05 * k); armL.el.rotation.x = -0.6 + 0.55 * k;
      armR.sh.rotation.set(0.25, 0, 0.3); armR.el.rotation.x = -1.9; spine.rotation.y = -0.15 - 0.3 * k; head.rotation.y = 0.15 + 0.5 * k;
      break;
    }
    case 'tkbandal': { // Taekwondo bandal chagi thấp: chân trước búng vòng nửa người vào ống chân, hông xoay nhẹ, tay thấp
      guard(); crouchLegs(c, 0.8); const p = bump(u, 0.4), ext = seg(u, 0.25, 0.4) * (1 - seg(u, 0.5, 0.7));
      pelvis.rotation.y = pelvis.rotation.y * (1 - p) - 0.9 * p;
      legL.hip.rotation.set(-1.12 * (1 - p) - 0.2 * p, 0, 0.13 + 0.8 * p); legL.knee.rotation.x = 1.8 * (1 - p) + 0.08 + 1.4 * p * (1 - ext);
      spine.rotation.z = 0.25 * p; head.rotation.y = 0.2 + 0.7 * p;
      break;
    }
    case 'wclowchain': { // Vịnh Xuân nhật tự xung quyền thấp: hạ tấn, hai nắm đấm dựng đứng bắn liền vào bụng / sườn
      wcBase(c); sink(c, 0.9); // giữ tư thế cúi suốt đòn (trước chỉ hạ 0,1 m: vừa bấm là đứng lên)
      const p = u * 2.4, i = Math.min(1, Math.floor(p)), e = p < 2 ? Math.sin(Math.PI * (p - i)) : 0, left = i === 0;
      wcPunch(c, left ? e : 0, left ? 0 : e); armL.sh.rotation.x += 0.3 * (left ? e : 0); armR.sh.rotation.x += 0.3 * (left ? 0 : e);
      spine.rotation.x += 0.1;
      break;
    }
    case 'vvlowelbow': { // Vovinam chỏ đâm thấp: hạ tấn, lao vai, chỏ phải đâm thẳng vào bụng, tay trước mở che
      guard(); crouchLegs(c, 0.85); const k = bump(u, 0.4);
      armR.sh.rotation.set(-1.0 - 0.35 * k, 0.2 * k, 0.5 + 0.15 * k); armR.el.rotation.x = -1.95 - 0.4 * k;
      pelvis.rotation.y = 0.5 * k; pelvis.position.z = 0.25 * k; spine.rotation.y = -0.2 + 0.6 * k; head.rotation.y = 0.2 - 0.8 * k;
      break;
    }
    case 'jdpantgrab': { // Judo nắm ống quần kéo: cúi chộp ống quần đối thủ rồi giật về phía mình
      guard(); crouchLegs(c, 0.85); const g = sm(seg(u, 0, 0.3)) * (1 - sm(seg(u, 0.75, 1))), pull = sm(seg(u, 0.3, 0.5)) * (1 - sm(seg(u, 0.75, 1)));
      armR.sh.rotation.set(-1.15 - 0.05 * g + 0.4 * pull, 0, 0.1); armR.el.rotation.x = -1.1 + 1.05 * g - 0.8 * pull; // vươn thẳng tay chộp ống quần (tầm 1 m)
      armL.sh.rotation.set(-1.0, 0, -0.15); armL.el.rotation.x = -0.9 + 0.4 * g - 0.3 * pull;
      spine.rotation.x += 0.25 * g - 0.25 * pull; pelvis.position.z = 0.22 * g - 0.12 * pull; pelvis.position.y -= 0.08 * g; legL.hip.rotation.x -= 0.3 * g; plantFeet(c); // bước chân trước tới, hạ thấp
      pelvis.rotation.y += 0.35 * g; // xoay vai: đầu lệch sang hông đối thủ, không đâm vào thân
      break;
    }
    // Đòn nặng khi cúi (S + Y / S + U) dùng tư thế riêng / ghép từ tư thế có sẵn
    case 'jdkesa': { // Judo đè giữ (kesa-gatame) sau thiên địa ura-nage: quỳ đè ngang người đối thủ, hai tay ôm cổ / tay, rồi đứng dậy (u > 0,6)
      guard(); const P = 1 - sm(seg(u, 0.6, 1));
      crouchLegs(c, P); spine.rotation.x += 0.75 * P; head.rotation.set(0.35 * P, -0.3 * P, 0);
      armL.sh.rotation.set(-1.0 - 0.3 * P, 0, -0.15 - 0.45 * P); armL.el.rotation.x = -0.9 - 0.7 * P; armR.sh.rotation.set(-1.15 - 0.2 * P, 0, 0.15 + 0.5 * P); armR.el.rotation.x = -1.1 - 0.8 * P;
      pelvis.position.z = 0.25 * P;
      break;
    }
    case 'kaageuke': { // Karatedo age-uke phản kích: từ thế cúi đứng lên, tay trái gạt chặn trên đầu, rồi gyaku-zuki tay phải (kime)
      guard(); const up = sm(seg(u, 0, 0.3)), b = sm(seg(u, 0.03, 0.12)) * (1 - sm(seg(u, 0.3, 0.42))), k = kime(u, 0.3, 0.4, 0.58);
      crouchLegs(c, 1 - 0.55 * up * (1 - sm(seg(u, 0.65, 0.95)))); plantFeet(c); // nhổm lên một phần để gạt (không đứng thẳng), hạ lại khi thu
      armL.sh.rotation.set(-1.35 - 1.35 * b + 1.6 * k, 0, -0.1 - 0.25 * b); armL.el.rotation.x = -0.6 - 0.7 * b - 1.3 * k;
      armR.sh.rotation.set(0.25 - 1.8 * k, 0, 0.3 - 0.18 * k); armR.el.rotation.x = -1.9 + 1.85 * k;
      pelvis.rotation.y = 0.7 * k; spine.rotation.y = -0.15 + 0.55 * k; head.rotation.set(-0.15 * b, 0.15 - 1.1 * k, 0);
      break;
    }
    // Bản "cúi" của đòn đứng dùng cho S + Y / S + U: ra đòn từ thế ngồi, chỉ bật lên (đòn hất) đúng lúc trúng rồi hạ lại.
    case 'wclowinch': animateFightPose(c, 'wcinch', u, tt); sink(c, 0.85); return; // thốn kình thấp: ngồi tấn, nắm đấm dựng đứng vào bụng
    case 'tkcrnaeryo': animateFightPose(c, 'tknaeryo', u, tt); fromCrouch(c, 1 - sm(seg(u, 0, 0.18))); return; // bật xoay đá chẻ: lấy đà từ thế cúi rồi mới bật lên
    case 'jdcrtomoe': animateFightPose(c, 'jdtomoe', u, tt); fromCrouch(c, 1 - sm(seg(u, 0, 0.25))); return; // tomoe-nage từ thế cúi: ngả lưng từ thế thấp, không đứng dậy trước
    case 'kbcrupper': { animateFightPose(c, 'kbupper', u, tt); sink(c, 0.95 - 0.55 * bump(u, 0.45)); return; } // móc lên bật từ thế cúi
    case 'tkcrfront': { animateFightPose(c, 'tkfront', u, tt); const e = sm(seg(u, 0.12, 0.33)) * (1 - sm(seg(u, 0.55, 0.9))); sinkKick(c, 'L', 0.9 - 0.27 * e, e); return; } // ap olligi bật từ thế cúi: chân trụ gập, duỗi lên lúc đá
    case 'vvcrknee': { animateFightPose(c, 'vvknee', u, tt); const k = bump(u, 0.45), a = Math.min(1, 1.6 * k); sinkKick(c, 'R', 1 - 0.25 * a, a); pelvis.position.z += 0.1; return; } // ghì cổ kéo xuống, gối thúc từ thế thấp
    case 'kbcrlow': { animateFightPose(c, 'kbbody', u, tt); { const a = Math.min(1, 1.6 * Math.sin(Math.PI * clamp01(u))); sinkKick(c, 'R', 1 - 0.3 * a, a); } return; } // đá đùi trọng từ thế thấp: chân trụ gập, ống quyển quét ngang tầm đùi
    case 'kacru': animateFightPose(c, u < 0.45 ? 'kaashi' : 'kagedan', u < 0.45 ? (u / 0.45) * 0.6 : (u - 0.45) / 0.55, tt); return; // ashi-barai rồi gedan-zuki
    case 'wccru': // đạp gối rồi liên hoàn quyền thấp; pha đạp cũng hạ tấn như pha đấm (không nhảy hình lúc chuyển)
      animateFightPose(c, u < 0.32 ? 'wclowstomp' : 'wclowchain', u < 0.32 ? (u / 0.32) * 0.6 : ((u - 0.32) / 0.68) * 0.9, tt); // cả hai pha giữ thế cúi
      return;
    case 'kbcalf': { // Kickboxing calf kick (S + J): giữ thế thấp (chân trụ gập), chân sau quét ống quyển vào bắp chân đối thủ, tay cùng phía vung ra sau
      animateFightPose(c, 'kblow', u, tt); const k = Math.sin(Math.PI * clamp01(u));
      { const a = Math.min(1, 1.6 * k); sinkKick(c, 'R', 1 - 0.3 * a, a); } spine.rotation.x += 0.2 * k; // vào / thu đòn từ thế cúi hẳn, chỉ nhổm lúc đá
      break;
    }
    case 'kaashi': { // Karatedo ashi-barai: hạ tấn thấp, mu bàn chân trước quét ngang sát sàn vào cổ chân đối thủ, tay hikite
      guard(); crouchLegs(c, 0.7); const k = kime(u, 0.06, 0.32, 0.5);
      legL.hip.rotation.set(-0.85 - 0.25 * k, 0, 0.55 - 0.95 * k); legL.knee.rotation.x = 0.35 - 0.25 * k;
      spine.rotation.set(0.2, -0.15 + 0.35 * k, 0); head.rotation.y = 0.15 - 0.3 * k;
      armL.sh.rotation.set(-1.3 + 1.5 * k, 0, -0.1); armL.el.rotation.x = -0.7 - 1.2 * k; armR.sh.rotation.set(0.25 - 1.0 * k, 0, 0.3); armR.el.rotation.x = -1.9 + 0.6 * k;
      break;
    }
    case 'tksweep': { // Taekwondo quét sàn xoay hậu: ngồi sụp, tay chống sàn, xoay lưng một vòng, chân phải duỗi quét sát sàn
      guard(); const hit = 0.38, end = 0.02 + (hit - 0.02) / 0.674, D = sm(seg(u, 0, 0.12)) * (1 - sm(seg(u, 0.75, 1)));
      const a = -2 * Math.PI * sm(seg(u, 0.02, end)), L = Math.sin(Math.PI * seg(u, 0.08, end));
      pelvis.rotation.y = pelvis.rotation.y * (1 - sm(seg(u, 0, 0.15))) + a; pelvis.position.y = c.H - 0.04 - 0.5 * D;
      legR.hip.rotation.set(-0.2 * D, 0, -1.45 * L); legR.knee.rotation.x = 0.1 + 1.6 * D * (1 - L);
      legL.hip.rotation.set(-1.35 * D, 0, 0.15); legL.knee.rotation.x = 0.3 + 2.0 * D;
      spine.rotation.set(0.1 + 0.45 * D, 0, 0.2 * L); head.rotation.set(-0.2 * D, 0, 0);
      armL.sh.rotation.set(-0.6 * D, 0, -0.35 - 0.3 * D); armL.el.rotation.x = -0.3; armR.sh.rotation.set(-1.0 + 0.5 * D, 0, 0.5); armR.el.rotation.x = -1.4;
      fromCrouch(c, 1 - D); // đòn S + J: vào / thu từ thế cúi
      break;
    }
    case 'wclowstomp': { // Vịnh Xuân đạp ống quyển thấp: giữ thế cúi, co gối chân trước rồi gót đạp chéo xuống ống quyển, tay giữ đường giữa
      wcBase(c); const lift = sm(seg(u, 0, 0.25)) * (1 - sm(seg(u, 0.55, 0.85))), ext = seg(u, 0.25, 0.4) * (1 - seg(u, 0.5, 0.7));
      crouchLegs(c, 0.8); // chân trụ (phải) gập như cúi, hông thấp (trước chỉ hạ 0,12 m: đứng lên khi đạp)
      legL.hip.rotation.set(-1.12 - 0.4 * lift * (1 - ext) - 0.08 * ext, -0.25 * (1 - lift), -0.12 * (1 - lift)); legL.knee.rotation.x = 1.8 + 0.4 * lift * (1 - ext) - 1.65 * ext; // gối co cao rồi duỗi gót tới
      spine.rotation.x -= 0.12 * ext; pelvis.position.z = 0.12 * ext;
      break;
    }
    case 'vvslide': { // Vovinam trượt sàn cắt kéo: ngả người chống tay ra sau, trượt tới, hai chân kẹp cổ chân đối thủ như kéo rồi xoắn
      guard(); const D = sm(seg(u, 0, 0.15)) * (1 - sm(seg(u, 0.72, 1))), cl = sm(seg(u, 0.28, 0.42)) * (1 - sm(seg(u, 0.72, 1)));
      pelvis.position.y = c.H - 0.15 - 0.62 * D; pelvis.rotation.set(-0.55 * D, 0, 0.55 * D);
      legL.hip.rotation.set(-0.45 - 0.5 * D, 0, 0.2 + 0.15 * D - 0.35 * cl); legL.knee.rotation.x = 0.7 * (1 - D) + 0.1;
      legR.hip.rotation.set(0.35 - 0.9 * D, 0, -0.2 - 0.1 * D + 0.4 * cl); legR.knee.rotation.x = 0.55 * (1 - D) + 0.25 * D; // nghiêng người ngả sau nên chân gần như song song sàn, kẹp cổ chân
      spine.rotation.set(0.2 + 0.25 * D, -0.2, -0.3 * D); head.rotation.set(0.3 * D, 0.2, 0.2 * D);
      armL.sh.rotation.set(-1.5 + 2.1 * D, 0, -0.2 - 0.3 * D); armL.el.rotation.x = -0.45 * (1 - D) - 0.1; armR.sh.rotation.set(-1.0 - 0.3 * D, 0, 0.5); armR.el.rotation.x = -1.95 + 0.8 * D;
      fromCrouch(c, 1 - D); // S + J / S + U: vào / thu từ thế cúi
      break;
    }
    case 'jdankle': { // Judo kibisu-gaeshi (ankle pick): bước lao thấp, cúi gập chộp cổ chân đối thủ rồi nhấc lên, vai đẩy tới
      guard(); const D = sm(seg(u, 0, 0.2)) * (1 - sm(seg(u, 0.72, 1))), lift = sm(seg(u, 0.38, 0.55)) * (1 - sm(seg(u, 0.72, 1)));
      pelvis.position.set(0, c.H - 0.04 - 0.4 * D, 0.28 * D); pelvis.rotation.y += 0.35 * D; // lao thấp tới (tầm 0,95–1 m); xoay vai cho đầu lệch sang hông đối thủ
      legL.hip.rotation.set(-0.2 - 0.95 * D, 0, 0.12); legL.knee.rotation.x = 0.3 + 1.1 * D; legR.hip.rotation.set(0.15 + 0.45 * D, 0, -0.12); legR.knee.rotation.x = 0.3 + 0.6 * D;
      spine.rotation.set(0.15 + 0.6 * D - 0.3 * lift, 0, 0); head.rotation.set(-0.45 * D, 0, 0);
      armR.sh.rotation.set(-1.15 + 0.1 * D - 0.9 * lift, 0, 0.1); armR.el.rotation.x = -1.1 + 1.05 * D; armL.sh.rotation.set(-1.0 - 0.05 * D, 0, -0.2); armL.el.rotation.x = -0.9 + 0.3 * D; // duỗi thẳng tay chộp cổ chân
      fromCrouch(c, 1 - D); plantFeet(c); // chỉ ra lúc cúi (S + J / S + Y): vào đòn và thu về đều từ thế cúi
      break;
    }
    // ---- Đòn nặng trên không theo môn (nhảy + Y / U; fight.js STYLE_AIR). k: vào đòn → giữ tới lúc chạm đất → thu về ----
    case 'kbairsuper': { // Kickboxing Superman giáng quyền: thân đổ chéo tới, tay phải đấm thẳng dồn cả người, tay trái kéo về, chân duỗi ra sau
      guard(); const w = seg(u, 0, 0.1) * (1 - seg(u, 0.1, 0.16)), k = sm(seg(u, 0.08, 0.16)) * (1 - sm(seg(u, 0.78, 1)));
      pelvis.rotation.x = 0.55 * k; spine.rotation.set(0.2 + 0.25 * k, -0.25 + 0.75 * k, 0); head.rotation.set(-0.3 * k, -0.4 * k, 0);
      armR.sh.rotation.set(-1.35 + 1.0 * w - 0.45 * k, 0, 0.45 - 0.5 * k); armR.el.rotation.x = -2.2 + 0.4 * w + 2.15 * k;
      armL.sh.rotation.set(-1.3 + 1.6 * k, 0, -0.4); armL.el.rotation.x = -2.2 + 0.6 * k;
      legL.hip.rotation.set(-0.9 + 1.1 * k, 0, 0.1); legL.knee.rotation.x = 1.3 - 0.6 * k; legR.hip.rotation.set(-0.5 + 1.2 * k, 0, -0.1); legR.knee.rotation.x = 1.0 - 0.3 * k;
      break;
    }
    case 'kbairknee': { // Kickboxing gối bay (khao loi): bật người vươn lên, hai tay kéo đầu đối thủ xuống, gối phải thúc thẳng vào mặt, chân trái duỗi ra sau
      guard(); const k = sm(seg(u, 0.02, 0.14)) * (1 - sm(seg(u, 0.78, 1)));
      pelvis.rotation.x = -0.25 * k; spine.rotation.set(0.12 + 0.2 * k, 0, 0);
      legR.hip.rotation.set(-0.5 - 1.6 * k, 0, -0.1); legR.knee.rotation.x = 1.0 + 1.3 * k; legL.hip.rotation.set(-0.9 + 1.5 * k, 0, 0.1); legL.knee.rotation.x = 1.3 - 0.9 * k;
      armL.sh.rotation.set(-1.25 - 0.6 * k, 0.3 * k, -0.35 + 0.25 * k); armL.el.rotation.x = -2.1 + 0.9 * k; armR.sh.rotation.set(-1.35 - 0.5 * k, -0.3 * k, 0.45 - 0.35 * k); armR.el.rotation.x = -2.2 + 0.9 * k;
      break;
    }
    case 'kaairshuto': { // Karatedo tobi shuto: giơ cạnh tay phải lên sau đầu rồi chém thẳng xuống, kime dừng gắt; tay trái hikite ở hông, hai gối co
      guard(); const w = seg(u, 0, 0.08), k = kime(u, 0.07, 0.15, 0.74);
      armR.sh.rotation.set(-1.35 - 1.6 * w * (1 - k) - 1.2 * k + 1.1 * w * k, 0, 0.45 - 0.3 * k); armR.el.rotation.x = -2.2 + 0.8 * w + 1.3 * k;
      armL.sh.rotation.set(0.25, 0, 0.3); armL.el.rotation.x = -1.9; spine.rotation.set(0.12 + 0.45 * k, 0.15 - 0.4 * k, 0); head.rotation.set(-0.1 * w + 0.15 * k, 0, 0);
      legL.hip.rotation.set(-1.0, 0, 0.12); legL.knee.rotation.x = 1.6; legR.hip.rotation.set(-0.6, 0, -0.12); legR.knee.rotation.x = 1.5;
      break;
    }
    case 'kaairyoko': { // Karatedo tobi yoko-geri: bay ngang, xoay hông ngang hẳn, chân trước đạp cạnh bàn chân thẳng tới, chân sau co, thân nghiêng đối trọng
      guard(); const k = sm(seg(u, 0.02, 0.13)) * (1 - sm(seg(u, 0.78, 1))), ch = Math.sin(Math.PI * seg(u, 0, 0.16)) * (1 - k);
      pelvis.rotation.y = pelvis.rotation.y * (1 - k) - 1.5 * k;
      legL.hip.rotation.set(-1.3 * ch, 0, 1.55 * k); legL.knee.rotation.x = 0.05 + 2.2 * ch + 0.5 * (1 - k) * (1 - ch);
      legR.hip.rotation.set(-1.2, 0, -0.1); legR.knee.rotation.x = 2.0;
      spine.rotation.set(0.05, 0.4 * k, 0.55 * k); head.rotation.set(0, 1.2 * k, -0.4 * k);
      armL.sh.rotation.set(-1.3, 0, -0.1); armL.el.rotation.x = -0.7; armR.sh.rotation.set(0.25, 0, 0.3); armR.el.rotation.x = -1.9; // kamae + hikite
      break;
    }
    case 'wcairchain': { // Vịnh Xuân phi thân liên hoàn quyền: hai gối co, ba cú đấm đứng bắn thẳng đường giữa lúc rơi, tay kia rút về đúng lúc
      wcBase(c, 0); const p = (u - 0.085) / 0.17, i = Math.max(0, Math.floor(p)), e = p < 0 || i > 2 ? 0 : Math.sin(Math.PI * (p - i)), left = i % 2 === 0;
      wcPunch(c, left ? e : 0, left ? 0 : e); spine.rotation.x = 0.1 + 0.1 * e;
      legL.hip.rotation.set(-1.0, 0, 0.05); legL.knee.rotation.x = 1.5; legR.hip.rotation.set(-0.7, 0, -0.05); legR.knee.rotation.x = 1.4;
      break;
    }
    case 'wcairstomp': { // Vịnh Xuân song túc đạp: hai chân duỗi đạp chéo xuống ống quyển đối thủ, thân ngả sau, tay giữ đường giữa
      wcBase(c, 0); const k = sm(seg(u, 0.04, 0.14)) * (1 - sm(seg(u, 0.74, 1)));
      pelvis.rotation.x = -0.3 * k; spine.rotation.x = 0.05 + 0.25 * k;
      legL.hip.rotation.set(-1.0 + 0.4 * k, 0, 0.05); legL.knee.rotation.x = 1.5 - 1.45 * k; legR.hip.rotation.set(-0.7 + 0.15 * k, 0, -0.05); legR.knee.rotation.x = 1.4 - 1.35 * k;
      break;
    }
    case 'vvairelbow': { // Vovinam phi thân chỏ bổ: giơ cao khuỷu phải quá đầu rồi dồn cả người bổ chỏ thẳng xuống, gối co, tay trái mở che ngực
      guard(); const w = seg(u, 0, 0.08), k = sm(seg(u, 0.06, 0.16)) * (1 - sm(seg(u, 0.74, 1)));
      armR.sh.rotation.set(-1.35 - 1.6 * w * (1 - k) - 1.2 * k, 0.3 * k, 0.45 - 0.2 * k); armR.el.rotation.x = -2.3 - 0.2 * k;
      armL.sh.rotation.set(-1.1, 0, -0.3); armL.el.rotation.x = -1.6; pelvis.rotation.x = 0.1 * k; spine.rotation.set(0.15 + 0.4 * k, -0.3 * k, 0); head.rotation.set(-0.2 * w + 0.1 * k, 0, 0);
      legL.hip.rotation.set(-1.1, 0, 0.12); legL.knee.rotation.x = 1.7; legR.hip.rotation.set(-0.4 + 0.5 * k, 0, -0.12); legR.knee.rotation.x = 1.2;
      break;
    }
    case 'vvairscissor': { // Vovinam phi thân kẹp ngực: bay nghiêng ngang người, chân trái quàng ngang ngực đối thủ, chân phải chặn sau lưng, rồi xoắn người quật
      guard(0.6); const k = sm(seg(u, 0.02, 0.14)) * (1 - sm(seg(u, 0.78, 1))), tw = sm(seg(u, 0.3, 0.6)) * (1 - sm(seg(u, 0.78, 1)));
      pelvis.rotation.set(0, -0.5 * k - 0.8 * tw, 1.25 * k);
      legL.hip.rotation.set(-1.4 * k, 0, 0.2 * k); legL.knee.rotation.x = 0.35 + 0.4 * k; legR.hip.rotation.set(-0.4 * k, 0, -0.15 * k); legR.knee.rotation.x = 0.35 + 0.5 * k;
      spine.rotation.set(0.1, 0.3 * tw, -0.5 * k); head.rotation.set(0, -0.3 * k, 0.4 * k);
      armL.sh.rotation.set(-0.6, 0, -0.4 - 1.0 * k); armL.el.rotation.x = -0.6; armR.sh.rotation.set(-0.6, 0, 0.4 + 0.9 * k); armR.el.rotation.x = -0.6;
      break;
    }
    case 'hook': {
      // (cũ, không dùng) đấm móc tay sau: vặn người mạnh, tay phải quét ngang.
      guard();
      const wind = clamp01(u / 0.35) * (1 - clamp01((u - 0.7) / 0.3)), k = bump(u, 0.55); // cuối đòn thả vặn người về thế thủ, không giật
      spine.rotation.set(0.15, 0.25 + wind * 0.5 - k * 1.1, -k * 0.15);
      armR.sh.rotation.set(-1.35 - k * 0.45, k * 0.7, 0.45 + wind * 0.6 - k * 1.5); armR.el.rotation.x = -2.2 + k * 1.5;
      legR.hip.rotation.x = 0.25 - k * 0.5; legL.hip.rotation.x = -0.35 - k * 0.3; pelvis.position.y = c.H - 0.1 - k * 0.06;
      pelvis.position.z = k * 0.22; spine.rotation.x = 0.15 + k * 0.25;
      head.rotation.y = -0.2 - k * 0.3;
      break;
    }
    case 'kick': {
      // Đá tống trước bằng chân trước: gối co rồi duỗi ngang hông, thân hơi ngả sau.
      guard(0.8);
      const lift = clamp01(u / 0.3), k = bump(u, 0.5);
      legL.hip.rotation.set(-0.35 - lift * 1.25 - k * 0.35, 0, 0.08); legL.knee.rotation.x = 0.5 + lift * 1.4 - k * 1.9;
      legR.hip.rotation.x = 0.2 + k * 0.2; legR.knee.rotation.x = 0.25;
      spine.rotation.x = 0.12 - k * 0.45; pelvis.position.y = c.H - 0.02; pelvis.position.z = k * 0.2;
      armL.sh.rotation.set(-0.9, 0, -0.5); armR.sh.rotation.set(-1.2, 0, 0.6);
      break;
    }
    case 'upkick': {
      // Đá santo ngược: thụp người lấy đà rồi bật lên, cả thân lộn ngược một vòng ra sau quanh hông, chân phải duỗi thẳng quét từ dưới lên mặt đối thủ.
      guard(0.7);
      const wind = clamp01(u / 0.22);                         // thụp người
      const f = clamp01((u - 0.22) / 0.6);                    // tiến độ vòng lộn (0,22 → 0,82)
      const flip = -(f * f * (3 - 2 * f)) * Math.PI * 2;      // ease in-out, −2π = lộn ngược ra sau trọn vòng
      const k = Math.sin(Math.PI * clamp01((u - 0.22) / 0.45)); // chân vung mạnh nhất giữa vòng lộn
      const land = clamp01((u - 0.82) / 0.18);
      pelvis.position.y = c.H - 0.24 * wind * (1 - f) - 0.08 * land;
      pelvis.rotation.set(flip, 0, 0);
      legR.hip.rotation.set(0.5 * wind * (1 - k) - k * 2.1, 0, -0.1); legR.knee.rotation.x = 0.9 * wind * (1 - k) + 0.1;
      legL.hip.rotation.set(-0.5 * wind - 1.3 * k * (1 - land), 0, 0.12); legL.knee.rotation.x = 1.0 * wind + 1.9 * k * (1 - land);
      spine.rotation.set(0.4 * wind * (1 - f) - 0.2 * k, 0, 0); head.rotation.set(-0.35 * k, 0, 0);
      armL.sh.rotation.set(-0.9 + k * 1.9, 0, -0.5); armL.el.rotation.x = -0.6;
      armR.sh.rotation.set(-0.9 + k * 2.1, 0, 0.5); armR.el.rotation.x = -0.5;
      break;
    }
    case 'spinup': {
      // Đấm xoáy từ dưới lên: thụp người vặn mình, rồi xoay trọn một vòng quanh trục đứng trong khi tay phải vung từ dưới hông vút thẳng lên trời.
      guard(0.7);
      const wind = clamp01(u / 0.24), f = clamp01((u - 0.24) / 0.5), land = clamp01((u - 0.78) / 0.22);
      const spin = f * f * (3 - 2 * f) * Math.PI * 2; // ease in-out, một vòng
      const k = Math.sin(Math.PI * clamp01((u - 0.24) / 0.4)); // tay lên cao nhất giữa vòng xoay
      pelvis.rotation.set(0, spin, 0);
      const g0 = 1 - Math.min(1, wind + 0) * (1 - land); // 1 lúc vào / hết đòn (thế thủ), 0 giữa đòn
      pelvis.position.y = c.H - 0.05 * g0 - 0.26 * wind * (1 - f) - 0.06 * land * (1 - g0);
      spine.rotation.set(0.12 * g0 + 0.45 * wind * (1 - f) * (1 - land) - 0.25 * k, 0.25 * g0 - 0.7 * wind * (1 - f) * (1 - land), 0.15 * k);
      head.rotation.set(-0.08 * g0 - 0.35 * k, -0.2 * g0, 0);
      // Tay chân đi từ thế thủ → tư thế lấy đà (w) → về lại thế thủ khi tiếp đất, nên không giật lúc vào / hết đòn.
      const w = wind * (1 - land), mix = (a, b) => a + (b - a) * w;
      armR.sh.rotation.set(mix(-1.35, 0.6) * (1 - k) - 3.0 * k, 0, 0.35); armR.el.rotation.x = mix(-2.2, -1.4) * (1 - k) - 0.1 * k;
      armL.sh.rotation.set(mix(-1.25, -1.0), 0, -0.35 - 0.35 * w - 0.5 * k); armL.el.rotation.x = mix(-2.1, -1.6);
      legL.hip.rotation.set(mix(-0.35, -0.6) - 1.2 * k * (1 - land), 0, 0.12); legL.knee.rotation.x = mix(0.5, 1.0) + 1.6 * k * (1 - land);
      legR.hip.rotation.set(mix(0.25, 0.5) * (1 - k) - 0.3 * k, 0, -0.1); legR.knee.rotation.x = mix(0.35, 0.9) * (1 - k) + 0.3 * k;
      break;
    }
    case 'thrown': { // bị quật (judo seoi-nage, Vovinam kẹp ngã…): lộn người về trước qua vai / hông, co chân, tay quơ, chạm sàn nằm ngửa
      // (góc cuối 4,83 rad ≡ −1,45 của tư thế 'down' ở u = 1, nên chạm sàn chuyển sang nằm không bị giật)
      const k = u * u * (3 - 2 * u), tuck = Math.sin(Math.PI * clamp01(u * 1.1));
      pelvis.position.y = c.H - (c.H - 0.28) * k * k; pelvis.position.z = -0.35 * k;
      pelvis.rotation.set(4.83 * k, 0, 0.18 * tuck);
      spine.rotation.set(0.35 * tuck, 0, 0); head.rotation.set(0.4 * tuck - 0.1, 0.15, 0);
      legL.hip.rotation.set(-0.9 * tuck + 0.25 * k, 0, 0.2); legL.knee.rotation.x = 1.3 * tuck + 0.5 * k;
      legR.hip.rotation.set(-0.6 * tuck - 0.1 * k, 0, -0.2); legR.knee.rotation.x = 1.0 * tuck + 0.3 * k;
      armL.sh.rotation.set(-2.2 + 1.9 * k, 0, -0.9 - 0.2 * k); armL.el.rotation.x = -0.6;
      armR.sh.rotation.set(-2.0 + 1.7 * k, 0, 1.0 + 0.3 * k); armR.el.rotation.x = -0.8;
      break;
    }
    case 'fly': {
      // Bị hất bay: thân ngửa ra sau, tay chân quơ, xoay dần ngang người.
      pelvis.position.y = c.H; pelvis.position.z = 0;
      pelvis.rotation.set(-0.5 - u * 0.9, 0, 0.1);
      spine.rotation.set(-0.35, 0.2, 0.15); head.rotation.set(-0.5, 0.3, 0);
      legL.hip.rotation.set(-0.5 + u * 0.4, 0, 0.25); legL.knee.rotation.x = 0.6;
      legR.hip.rotation.set(0.3 - u * 0.5, 0, -0.2); legR.knee.rotation.x = 0.9;
      armL.sh.rotation.set(-2.2, 0, -1.0); armL.el.rotation.x = -0.6;
      armR.sh.rotation.set(-2.0, 0, 1.1); armR.el.rotation.x = -0.8;
      break;
    }
    case 'hkick': {
      // Đá vòng cầu chân sau: xoay hông, chân phải quét cao ngang đầu, thân ngả.
      guard(0.8);
      const wind = clamp01(u / 0.35) * (1 - clamp01((u - 0.7) / 0.3)), k = bump(u, 0.55); // cuối đòn thả hông về 0, không giật
      pelvis.rotation.y = wind * 0.4 - k * 1.2;
      legR.hip.rotation.set(0.25 - k * 2.3, 0, -0.1 - k * 1.0); legR.knee.rotation.x = 0.35 + wind * 1.0 - k * 1.0;
      pelvis.position.z = k * 0.25;
      legL.hip.rotation.set(-0.2, 0, 0.1); legL.knee.rotation.x = 0.25;
      spine.rotation.set(0.1 - k * 0.45, 0.2 - k * 0.6, k * 0.35);
      armL.sh.rotation.set(-0.6, 0, -0.9 * k - 0.3); armR.sh.rotation.set(-0.9, 0, 0.8);
      pelvis.position.y = c.H - 0.04;
      break;
    }
    case 'special': {
      // Uppercut nhảy: thụp người rồi bật lên, tay phải vung thẳng lên trời.
      guard();
      const crouch = clamp01(u / 0.3), k = clamp01((u - 0.3) / 0.35), land = clamp01((u - 0.75) / 0.25);
      pelvis.position.y = c.H - 0.3 * crouch * (1 - k) - 0.1 * land;
      spine.rotation.x = 0.5 * crouch * (1 - k) - 0.3 * k * (1 - land);
      armR.sh.rotation.set(-0.6 * crouch - k * 2.6, 0, 0.3); armR.el.rotation.x = -2.0 + k * 1.9;
      armL.sh.rotation.set(-1.2, 0, -0.4); armL.el.rotation.x = -2.0;
      legL.hip.rotation.x = -0.6 * crouch + k * 0.9; legL.knee.rotation.x = 0.9 * crouch + k * 1.2 * (1 - land);
      legR.hip.rotation.x = 0.4 * crouch - k * 0.3; legR.knee.rotation.x = 0.8 * crouch + k * 1.0 * (1 - land);
      head.rotation.x = -0.3 * k;
      break;
    }
    case 'cross': {
      // Đấm thẳng tay sau: vặn hông + vai phải ra trước, chân sau đạp gót, tay phải duỗi thẳng.
      guard();
      const k = bump(u, 0.4);
      pelvis.rotation.y = -0.45 * k; pelvis.position.z = k * 0.2;
      spine.rotation.set(0.12 + k * 0.3, 0.25 - k * 1.0, 0); head.rotation.set(-0.08, -0.2 + k * 0.45, 0);
      armR.sh.rotation.set(-1.35 - k * 0.4, 0, 0.45 - k * 0.5); armR.el.rotation.x = -2.2 + k * 2.15;
      armL.sh.rotation.set(-1.3, 0, -0.35 - k * 0.2); armL.el.rotation.x = -2.3; // tay trước kéo về che cằm
      legL.hip.rotation.x = -0.35 - k * 0.3; legR.hip.rotation.x = 0.25 + k * 0.35; legR.knee.rotation.x = 0.35 - k * 0.3;
      break;
    }
    case 'rkick': { // Đá vòng cầu chân sau (Muay Thái vung ống quyển; Karate / Vovinam co gối búng): xem roundKick
      guard(); roundKick(c, u, { hit: 0.38, h: 1.55, muay: c.fightStyle === 'kb' });
      break;
    }
    case 'hammer': {
      // Búa bổ trên không: giơ hai nắm tay chập lại qua đầu rồi bổ xuống, gập bụng, co chân.
      const k1 = clamp01(u / 0.25), k2 = clamp01((u - 0.25) / 0.3), up = k1 * (1 - k2);
      pelvis.position.y = c.H; pelvis.position.z = 0; pelvis.rotation.set(0, 0, 0);
      spine.rotation.set(-0.35 * up + 0.55 * k2, 0, 0); head.rotation.set(-0.3 * up + 0.2 * k2, 0, 0);
      armL.sh.rotation.set(-1.2 - 1.7 * up + 0.2 * k2, 0, -0.15); armL.el.rotation.x = -0.4 * up - 0.3;
      armR.sh.rotation.set(-1.2 - 1.7 * up + 0.2 * k2, 0, 0.15); armR.el.rotation.x = -0.4 * up - 0.3;
      legL.hip.rotation.set(-1.0, 0, 0.1); legL.knee.rotation.x = 1.4;
      legR.hip.rotation.set(-0.6, 0, -0.1); legR.knee.rotation.x = 1.2;
      break;
    }
    case 'divekick': {
      // Đá bay chéo xuống: thân ngả sau, chân trước duỗi thẳng mũi bàn chân, chân sau co, tay dang thăng bằng.
      const k = clamp01(u / 0.2);
      pelvis.position.y = c.H; pelvis.position.z = 0; pelvis.rotation.set(-0.6 * k, 0, 0);
      spine.rotation.set(0.35 * k, 0, 0); head.rotation.set(0.25 * k, 0, 0);
      legL.hip.rotation.set(-0.4 - 1.0 * k, 0, 0.05); legL.knee.rotation.x = 1.0 * (1 - k) + 0.05;
      legR.hip.rotation.set(-0.3, 0, -0.1); legR.knee.rotation.x = 1.6;
      armL.sh.rotation.set(-0.4, 0, -1.2 * k - 0.2); armL.el.rotation.x = -0.5;
      armR.sh.rotation.set(0.5 * k, 0, 1.0 * k + 0.2); armR.el.rotation.x = -0.4;
      break;
    }
    case 'roll': case 'rollb': {
      // Lăn trên sàn (Shift lúc đang nằm): cuộn tròn người sát sàn, lộn một vòng về trước (roll) hoặc ra sau (rollb).
      const sg = key === 'rollb' ? -1 : 1, e = u * u * (3 - 2 * u), flip = sg * e * Math.PI * 2, tuck = Math.min(1, Math.sin(Math.PI * Math.min(1, u * 1.15)) * 1.4);
      pelvis.position.y = 0.42 + 0.12 * tuck; pelvis.position.z = 0; pelvis.rotation.set(flip, 0, 0);
      spine.rotation.set(0.75 * tuck, 0, 0); head.rotation.set(0.5 * tuck, 0, 0);
      legL.hip.rotation.set(-2.0 * tuck, 0, 0.12); legL.knee.rotation.x = 2.3 * tuck;
      legR.hip.rotation.set(-2.0 * tuck, 0, -0.12); legR.knee.rotation.x = 2.3 * tuck;
      armL.sh.rotation.set(-0.5 - 0.8 * tuck, 0, -0.35); armL.el.rotation.x = -1.4 * tuck;
      armR.sh.rotation.set(-0.5 - 0.8 * tuck, 0, 0.35); armR.el.rotation.x = -1.4 * tuck;
      break;
    }
    case 'ropeflip': {
      // Bật dây đài: lộn trước một vòng, co gối ôm người giữa vòng.
      const flip = (u * u * (3 - 2 * u)) * Math.PI * 2, tuck = Math.sin(Math.PI * u);
      pelvis.position.y = c.H; pelvis.position.z = 0; pelvis.rotation.set(flip, 0, 0);
      spine.rotation.set(0.6 * tuck, 0, 0); head.rotation.set(0.4 * tuck, 0, 0);
      legL.hip.rotation.set(-1.9 * tuck, 0, 0.1); legL.knee.rotation.x = 2.2 * tuck;
      legR.hip.rotation.set(-1.9 * tuck, 0, -0.1); legR.knee.rotation.x = 2.2 * tuck;
      armL.sh.rotation.set(-0.4 - 0.7 * tuck, 0, -0.4); armL.el.rotation.x = -1.3 * tuck;
      armR.sh.rotation.set(-0.4 - 0.7 * tuck, 0, 0.4); armR.el.rotation.x = -1.3 * tuck;
      break;
    }
    case 'shove': {
      // Phản đòn: hai bàn tay xô mạnh ra trước, lao vai, chân trước tấn sâu.
      guard();
      const k = bump(u, 0.35);
      pelvis.position.z = k * 0.28; pelvis.position.y = c.H - 0.08 - k * 0.06;
      spine.rotation.set(0.12 + k * 0.35, 0.25 - k * 0.25, 0);
      armL.sh.rotation.set(-1.25 - k * 0.35, 0, -0.35 + k * 0.2); armL.el.rotation.x = -2.1 * (1 - k) - 0.1;
      armR.sh.rotation.set(-1.35 - k * 0.3, 0, 0.45 - k * 0.3); armR.el.rotation.x = -2.2 * (1 - k) - 0.1;
      legL.hip.rotation.x = -0.35 - k * 0.5; legL.knee.rotation.x = 0.5 + k * 0.5; legR.hip.rotation.x = 0.25 + k * 0.4;
      break;
    }
    case 'hitbody': {
      // Trúng đòn vào bụng: gập người ra trước, tay ôm bụng, lùi hông.
      guard(0.6);
      const k = bump(u, 0.25);
      spine.rotation.set(0.12 + 0.6 * k, 0.1, 0); head.rotation.set(0.3 * k, 0, 0);
      pelvis.position.z = -0.12 * k; pelvis.position.y = c.H - 0.05 - 0.12 * k;
      armL.sh.rotation.set(-0.9 + 0.3 * k, 0, -0.2); armL.el.rotation.x = -1.6;
      armR.sh.rotation.set(-0.9 + 0.3 * k, 0, 0.2); armR.el.rotation.x = -1.6;
      legL.hip.rotation.x = -0.2; legR.hip.rotation.x = 0.35;
      break;
    }
    case 'uppercut': {
      // Đấm móc lên (kết Liên hoàn quyền): thụp gối, tay phải vung từ dưới hông lên trời, duỗi chân bật người.
      guard();
      const wind = clamp01(u / 0.25) * (1 - clamp01((u - 0.75) / 0.25)), k = bump(u, 0.45);
      pelvis.position.y = c.H - 0.05 - 0.2 * wind * (1 - k) + 0.06 * k;
      spine.rotation.set(0.12 + 0.35 * wind * (1 - k) - 0.35 * k, 0.25 - 0.4 * wind, 0.1 * k); head.rotation.set(-0.08 - 0.3 * k, -0.2, 0);
      armR.sh.rotation.set(-1.35 + 1.6 * wind * (1 - k) - 1.5 * k, 0, 0.45 - 0.3 * k); armR.el.rotation.x = -2.2 + 0.8 * wind * (1 - k) + 1.1 * k;
      legL.hip.rotation.x = -0.35 - 0.4 * wind * (1 - k); legL.knee.rotation.x = 0.5 + 0.6 * wind * (1 - k) - 0.3 * k;
      legR.hip.rotation.x = 0.25 + 0.3 * wind * (1 - k); legR.knee.rotation.x = 0.35 + 0.5 * wind * (1 - k) - 0.25 * k;
      break;
    }
    case 'spinkick': { // Đá xoay hậu: quay lưng một vòng, chân phải duỗi quét ngang, gót trúng lúc chân chỉ về đối thủ (spinHook)
      guard(); spinHook(c, u, 0.4);
      break;
    }
    case 'highkick': {
      // Đá cao (kết Quyền cước): chân trước vút thẳng lên ngang đầu, thân ngả sau, tay dang giữ thăng bằng.
      guard(0.8);
      const k = bump(u, 0.45), lift = clamp01(u / 0.3) * (1 - clamp01((u - 0.75) / 0.25));
      legL.hip.rotation.set(-0.35 - 2.0 * k, 0, 0.1); legL.knee.rotation.x = 0.5 + 0.9 * lift * (1 - k) - 0.45 * k;
      legR.hip.rotation.x = 0.25 + 0.2 * k; legR.knee.rotation.x = 0.3;
      spine.rotation.set(0.12 - 0.5 * k, 0.25 * (1 - k), 0); head.rotation.set(-0.08 + 0.2 * k, -0.2, 0);
      armL.sh.rotation.set(-1.2 + 0.6 * k, 0, -0.35 - 1.0 * k); armL.el.rotation.x = -2.1 + 1.5 * k;
      armR.sh.rotation.set(-1.35 + 0.5 * k, 0, 0.45 + 0.9 * k); armR.el.rotation.x = -2.2 + 1.5 * k;
      pelvis.position.y = c.H - 0.03;
      break;
    }
    case 'heavy': {
      // Trọng quyền (kết Cước quyền): kéo tay ra sau lấy đà rất sâu, bước lao tới, đấm thẳng dồn cả thân.
      guard();
      const wind = clamp01(u / 0.3) * (1 - clamp01((u - 0.7) / 0.3)), k = bump(u, 0.45);
      pelvis.rotation.y = 0.35 * wind * (1 - k) - 0.6 * k; pelvis.position.z = 0.28 * k; pelvis.position.y = c.H - 0.08 - 0.06 * k;
      spine.rotation.set(0.12 + 0.4 * k, 0.25 + 0.5 * wind * (1 - k) - 1.15 * k, 0); head.rotation.set(-0.08, -0.2 + 0.5 * k, 0);
      armR.sh.rotation.set(-1.35 + 1.0 * wind * (1 - k) - 0.45 * k, 0, 0.45 + 0.3 * wind * (1 - k) - 0.5 * k); armR.el.rotation.x = -2.2 + 2.15 * k;
      armL.sh.rotation.set(-1.3, 0, -0.55); armL.el.rotation.x = -2.3;
      legL.hip.rotation.x = -0.35 - 0.5 * k; legL.knee.rotation.x = 0.5 + 0.3 * k; legR.hip.rotation.x = 0.25 + 0.5 * k; legR.knee.rotation.x = 0.35 - 0.3 * k;
      break;
    }
    case 'dizzy': {
      // Choáng: lảo đảo, đầu lắc lư, tay buông thõng, gối khuỵu.
      const sw = Math.sin(tt * 3.2), sw2 = Math.sin(tt * 2.1 + 1);
      pelvis.position.y = c.H - 0.12 + Math.abs(sw) * 0.03; pelvis.position.z = 0; pelvis.rotation.set(0, 0, sw * 0.12);
      legL.hip.rotation.set(-0.25, 0, 0.15); legL.knee.rotation.x = 0.5; legR.hip.rotation.set(0.2, 0, -0.15); legR.knee.rotation.x = 0.45;
      spine.rotation.set(0.25, sw2 * 0.2, -sw * 0.25); head.rotation.set(0.35 + sw2 * 0.15, sw * 0.4, sw2 * 0.3);
      armL.sh.rotation.set(0.1 + sw * 0.15, 0, -0.25); armL.el.rotation.x = -0.2;
      armR.sh.rotation.set(0.1 - sw * 0.15, 0, 0.25); armR.el.rotation.x = -0.2;
      break;
    }
    case 'heal': {
      // Hồi xuân: quỳ ngồi thiền, hai tay chắp trước ngực, hơi thở phập phồng.
      const k = u, br = Math.sin(tt * 4) * 0.03;
      pelvis.position.y = c.H - 0.45 * k + br; pelvis.position.z = 0; pelvis.rotation.set(0, 0, 0);
      legL.hip.rotation.set(-1.3 * k, 0, 0.35 * k); legL.knee.rotation.x = 2.3 * k;
      legR.hip.rotation.set(-1.3 * k, 0, -0.35 * k); legR.knee.rotation.x = 2.3 * k;
      spine.rotation.set(-0.05, 0, 0); head.rotation.set(0.1, 0, 0);
      armL.sh.rotation.set(-0.9, 0, -0.45); armL.el.rotation.x = -1.7;
      armR.sh.rotation.set(-0.9, 0, 0.45); armR.el.rotation.x = -1.7;
      break;
    }
    case 'parry': {
      // Phản kình: hạ tấn, hai bàn tay mở đưa ra trước vẽ vòng tròn.
      guard(0.7);
      const a = tt * 7;
      pelvis.position.y = c.H - 0.16;
      legL.hip.rotation.x = -0.6; legL.knee.rotation.x = 0.9; legR.hip.rotation.x = 0.4; legR.knee.rotation.x = 0.7;
      spine.rotation.set(0.15, 0, 0); head.rotation.set(0, 0, 0);
      armL.sh.rotation.set(-1.35 + Math.sin(a) * 0.25, Math.cos(a) * 0.25, -0.2); armL.el.rotation.x = -0.6;
      armR.sh.rotation.set(-1.35 - Math.sin(a) * 0.25, -Math.cos(a) * 0.25, 0.2); armR.el.rotation.x = -0.6;
      break;
    }
    case 'bxhook': {
      // Móc trái (quyền anh): tay trước gập 90° quét ngang ngang cằm, xoay hông và vai trái vào, gót trước xoay.
      guard();
      const k = bump(u, 0.45), rel = 1 - clamp01((u - 0.75) / 0.25);
      pelvis.rotation.y = 0.5 * k; pelvis.position.y = c.H - 0.07;
      spine.rotation.set(0.15, 0.25 + 0.9 * k, -0.1 * k); head.rotation.set(-0.08, -0.2 - 0.5 * k, 0);
      armL.sh.rotation.set(-1.25 - 0.35 * k, -0.9 * k, -0.35 - 1.0 * k); armL.el.rotation.x = -2.1 + 0.55 * k;
      armR.sh.rotation.set(-1.35, 0, 0.5); armR.el.rotation.x = -2.3; // tay sau che cằm
      legL.hip.rotation.x = -0.35 - 0.15 * k * rel; legL.knee.rotation.x = 0.55;
      break;
    }
    case 'overhand': {
      // Đấm vòng cầu (kết chuỗi quyền anh): tay sau vòng qua đỉnh đầu rồi giáng chéo xuống, người đổ theo, cúi đầu né.
      guard();
      const wind = clamp01(u / 0.3) * (1 - clamp01((u - 0.7) / 0.3)), k = bump(u, 0.5);
      pelvis.rotation.y = 0.3 * wind * (1 - k) - 0.7 * k; pelvis.position.z = 0.25 * k; pelvis.position.y = c.H - 0.1 - 0.08 * k;
      spine.rotation.set(0.15 + 0.5 * k, 0.25 + 0.4 * wind * (1 - k) - 1.0 * k, 0.15 * k); head.rotation.set(0.15 * k, -0.2 + 0.4 * k, 0);
      armR.sh.rotation.set(-1.35 - 1.3 * wind * (1 - k) - 0.4 * k, 0, 0.45 + 0.4 * wind * (1 - k) - 0.55 * k); armR.el.rotation.x = -2.2 + 1.0 * wind * (1 - k) + 1.6 * k;
      armL.sh.rotation.set(-1.3, 0, -0.5); armL.el.rotation.x = -2.3;
      legL.hip.rotation.x = -0.35 - 0.55 * k; legL.knee.rotation.x = 0.5 + 0.4 * k; legR.hip.rotation.x = 0.25 + 0.5 * k; legR.knee.rotation.x = 0.35 - 0.25 * k;
      break;
    }
    case 'sidekick': {
      // Yoko-geri (karate): co gối lên ngực, xoay hông ngang, đạp thẳng cạnh bàn chân ra trước, thân nghiêng đối trọng.
      guard(0.8);
      const ch = clamp01(u / 0.3) * (1 - clamp01((u - 0.75) / 0.25)), k = bump(u, 0.5);
      pelvis.rotation.set(0, -1.1 * ch, -0.25 * k); pelvis.position.y = c.H - 0.04;
      legL.hip.rotation.set(-1.4 * ch - 0.15 * k, 0, 0.1); legL.knee.rotation.x = 2.1 * ch * (1 - k) + 0.05;
      legR.hip.rotation.set(0.15, 0, -0.1); legR.knee.rotation.x = 0.3;
      spine.rotation.set(0.1, 0.6 * ch, 0.35 * k); head.rotation.set(0, -0.8 * ch, -0.2 * k);
      armL.sh.rotation.set(-0.9, 0, -0.6); armL.el.rotation.x = -1.6;
      armR.sh.rotation.set(-0.5 + 0.4 * k, 0, 0.8 + 0.4 * k); armR.el.rotation.x = -1.2;
      break;
    }
    case 'axekick': {
      // Kakato-otoshi (kết chuỗi karate): chân sau vung thẳng lên cao quá đầu rồi bổ gót thẳng xuống, thân ngả rồi gập.
      guard(0.8);
      const up = clamp01(u / 0.38), down = clamp01((u - 0.38) / 0.22), rel = 1 - clamp01((u - 0.78) / 0.22);
      const hip = (-2.6 * up * (1 - down) - 0.6 * down) * rel;
      legR.hip.rotation.set(hip, 0, -0.15 * (1 - down) * rel); legR.knee.rotation.x = 0.06 + 0.3 * (1 - rel);
      legL.hip.rotation.set(-0.2, 0, 0.1); legL.knee.rotation.x = 0.25 + 0.2 * down;
      spine.rotation.set(0.12 - 0.45 * up * (1 - down) + 0.45 * down * rel, 0.1, 0); head.rotation.set(-0.2 * up * (1 - down) + 0.2 * down, 0, 0);
      armL.sh.rotation.set(-0.8 - 0.6 * up * (1 - down), 0, -0.8); armL.el.rotation.x = -1.2;
      armR.sh.rotation.set(-0.8 - 0.6 * up * (1 - down), 0, 0.8); armR.el.rotation.x = -1.2;
      pelvis.position.y = c.H - 0.04 - 0.08 * down * rel;
      break;
    }
    case 'pound': {
      // Thiên quyền giáng (trên không): chúi người xuống, nắm đấm phải duỗi thẳng đấm xuống sàn, tay trái và chân co lại phía sau.
      const k = clamp01(u / 0.15);
      pelvis.position.y = c.H; pelvis.position.z = 0; pelvis.rotation.set(0.7 * k, 0, 0);
      spine.rotation.set(0.6 * k, 0, 0); head.rotation.set(-0.3 * k, 0, 0);
      armR.sh.rotation.set(-0.9 * (1 - k) - 0.35 * k, 0, 0.15); armR.el.rotation.x = -1.8 * (1 - k) - 0.05;
      armL.sh.rotation.set(-1.0, 0, -0.7); armL.el.rotation.x = -1.6;
      legL.hip.rotation.set(0.6 * k, 0, 0.15); legL.knee.rotation.x = 1.5 * k;
      legR.hip.rotation.set(0.4 * k, 0, -0.15); legR.knee.rotation.x = 1.7 * k;
      break;
    }
    case 'stomp': {
      // Thiết cước đạp (trên không): chân trước duỗi thẳng đạp xuống, chân sau co cao, hai tay vung lên giữ thăng bằng.
      const k = clamp01(u / 0.18);
      pelvis.position.y = c.H; pelvis.position.z = 0; pelvis.rotation.set(-0.15 * k, 0, 0);
      legL.hip.rotation.set(-0.15 * k, 0, 0.05); legL.knee.rotation.x = 0.05;
      legR.hip.rotation.set(-1.5 * k, 0, -0.1); legR.knee.rotation.x = 2.1 * k;
      spine.rotation.set(-0.1 * k, 0, 0); head.rotation.set(0.35 * k, 0, 0);
      armL.sh.rotation.set(-2.5 * k, 0, -0.6); armL.el.rotation.x = -0.4;
      armR.sh.rotation.set(-2.5 * k, 0, 0.6); armR.el.rotation.x = -0.4;
      break;
    }
    case 'tornado': {
      // Đá gió lốc: xoay tít quanh trục đứng, chân phải duỗi quét ngang, chân trái co, tay dang.
      const spin = tt * 26;
      pelvis.position.y = c.H; pelvis.position.z = 0; pelvis.rotation.set(0, spin, -0.2);
      legR.hip.rotation.set(-1.45, 0, -0.9); legR.knee.rotation.x = 0.1;
      legL.hip.rotation.set(-1.2, 0, 0.2); legL.knee.rotation.x = 1.9;
      spine.rotation.set(0.1, 0, 0.25); head.rotation.set(0, 0, 0);
      armL.sh.rotation.set(-0.3, 0, -1.4); armL.el.rotation.x = -0.3;
      armR.sh.rotation.set(-0.3, 0, 1.4); armR.el.rotation.x = -0.3;
      break;
    }
    case 'superpose': {
      // Gồng tuyệt chiêu: hạ tấn rộng, hai nắm đấm kéo xuống hông, ngửa đầu hét, run người; cuối pha bung tay ra.
      const k = clamp01(u / 0.6), burst = clamp01((u - 0.75) / 0.25), sh = Math.sin(tt * 60) * 0.035 * k * (1 - burst);
      pelvis.position.y = c.H - 0.22 * k + 0.1 * burst + sh; pelvis.position.z = 0; pelvis.rotation.set(0, 0, 0);
      legL.hip.rotation.set(-0.5 * k, 0, 0.35 * k); legL.knee.rotation.x = 0.9 * k;
      legR.hip.rotation.set(-0.5 * k, 0, -0.35 * k); legR.knee.rotation.x = 0.9 * k;
      spine.rotation.set(0.15 * k - 0.35 * burst + sh, 0, 0); head.rotation.set(-0.45 * k, 0, 0);
      armL.sh.rotation.set(0.2 * k - 1.2 * burst, 0, -0.5 * k - 1.2 * burst); armL.el.rotation.x = -1.4 * k * (1 - burst) - 0.1;
      armR.sh.rotation.set(0.2 * k - 1.2 * burst, 0, 0.5 * k + 1.2 * burst); armR.el.rotation.x = -1.4 * k * (1 - burst) - 0.1;
      break;
    }
    case 'dash': {
      // Lướt tới: thân đổ người ra trước, tay sau giương nắm đấm, chân sải dài.
      const s2 = Math.sin(tt * 30);
      pelvis.position.y = c.H - 0.12; pelvis.position.z = 0.1; pelvis.rotation.set(0.35, 0, 0);
      spine.rotation.set(0.3, -0.3, 0); head.rotation.set(-0.35, 0.2, 0);
      legL.hip.rotation.set(-0.9 + s2 * 0.2, 0, 0.05); legL.knee.rotation.x = 0.6;
      legR.hip.rotation.set(0.7 - s2 * 0.2, 0, -0.05); legR.knee.rotation.x = 0.9;
      armL.sh.rotation.set(-1.5, 0, -0.3); armL.el.rotation.x = -0.4;
      armR.sh.rotation.set(-0.6, 0, 0.6); armR.el.rotation.x = -2.2;
      break;
    }
    case 'block': {
      // u = độ giật lúc vừa đỡ được đòn (1 ngay khi chặn, về 0 hết choáng đỡ): ngả người ra sau, lùi hông, tay bật nhẹ, đầu nảy.
      guard();
      const r = clamp01(u), j = r * r;
      spine.rotation.set(0.3 - 0.3 * j, 0.1, 0); head.rotation.set(0.25 - 0.3 * j, 0, 0);
      armL.sh.rotation.set(-1.5 + 0.25 * j, 0.4, -0.2); armL.el.rotation.x = -2.5 + 0.3 * j;
      armR.sh.rotation.set(-1.6 + 0.25 * j, -0.4, 0.2); armR.el.rotation.x = -2.5 + 0.3 * j;
      pelvis.position.y = c.H - 0.12 - 0.04 * j; pelvis.position.z = -0.14 * j;
      legL.knee.rotation.x += 0.2 * j; legR.knee.rotation.x += 0.2 * j;
      break;
    }
    case 'hit': {
      // Trúng đòn: đầu hất ra sau, thân ngả, tay bung.
      guard(0.6);
      const k = bump(u, 0.25);
      spine.rotation.set(-0.35 * k, 0.1, 0.1 * k); head.rotation.set(-0.6 * k, 0.3 * k, 0.2 * k);
      armL.sh.rotation.set(-0.7 + k * 0.6, 0, -0.9 * k - 0.2); armL.el.rotation.x = -1.2;
      armR.sh.rotation.set(-0.8 + k * 0.6, 0, 0.9 * k + 0.2); armR.el.rotation.x = -1.2;
      legL.hip.rotation.x = 0.1; legR.hip.rotation.x = 0.3;
      pelvis.position.y = c.H - 0.06;
      break;
    }
    case 'down': {
      // Bị hạ: ngã ngửa ra sau rồi nằm (u 0..1 là quá trình ngã, giữ 1 khi nằm).
      const k = u;
      pelvis.rotation.set(-1.45 * k, 0, 0);
      pelvis.position.y = c.H - (c.H - 0.28) * k;
      pelvis.position.z = -0.35 * k;
      spine.rotation.set(0.05, 0, 0); head.rotation.set(0.1, 0.2 * k, 0);
      legL.hip.rotation.set(0.25 * k, 0, 0.15); legL.knee.rotation.x = 0.5 * k;
      legR.hip.rotation.set(-0.1 * k, 0, -0.1); legR.knee.rotation.x = 0.3 * k;
      armL.sh.rotation.set(-0.6 + 0.3 * k, 0, -1.0 * k - 0.1); armL.el.rotation.x = -0.6;
      armR.sh.rotation.set(-0.6 + 0.3 * k, 0, 1.2 * k + 0.1); armR.el.rotation.x = -0.9;
      break;
    }
    case 'rise': {
      // Đứng dậy: ngược của ngã.
      const k = 1 - u;
      pelvis.rotation.set(-1.45 * k, 0, 0);
      pelvis.position.y = c.H - (c.H - 0.28) * k;
      pelvis.position.z = -0.35 * k;
      spine.rotation.set(0.4 * (1 - k), 0, 0); head.rotation.set(0, 0, 0);
      legL.hip.rotation.set(0.25 * k - 0.4 * (1 - k), 0, 0.1); legL.knee.rotation.x = 0.5 * k + 0.7 * (1 - k);
      legR.hip.rotation.set(0.3 * (1 - k), 0, -0.1); legR.knee.rotation.x = 0.4 * (1 - k);
      armL.sh.rotation.set(-0.5, 0, -0.5); armL.el.rotation.x = -1.2;
      armR.sh.rotation.set(-0.5, 0, 0.5); armR.el.rotation.x = -1.2;
      break;
    }
    case 'jump': {
      guard();
      legL.hip.rotation.x = -0.9; legL.knee.rotation.x = 1.3;
      legR.hip.rotation.x = -0.5; legR.knee.rotation.x = 1.0;
      pelvis.position.y = c.H;
      break;
    }
    case 'kofall': { // K.O. đổ gục (cảnh phim): ngã sấp mặt về trước (ngược 'down' ngã ngửa), u 0..1 là quá trình ngã
      const k = u;
      pelvis.rotation.set(1.45 * k, 0, 0); pelvis.position.y = c.H - (c.H - 0.26) * k; pelvis.position.z = 0.35 * k;
      spine.rotation.set(0.1 * k, 0, 0); head.rotation.set(-0.5 * k, 0.5 * k, 0);
      legL.hip.rotation.set(-0.2 * k, 0, 0.12); legL.knee.rotation.x = 0.4 * k; legR.hip.rotation.set(0.1 * k, 0, -0.12); legR.knee.rotation.x = 0.2 * k;
      armL.sh.rotation.set(-0.6 - 1.6 * k, 0, -0.3); armL.el.rotation.x = -0.4; armR.sh.rotation.set(-0.4 + 0.5 * k, 0, 0.35); armR.el.rotation.x = -0.2;
      break;
    }
    // ---- Tư thế thắng theo môn (fight.js winPoseOf; u = tiến độ 0..1 trong 1,2 s đầu rồi giữ, tt cho nhịp lặp) ----
    case 'win_kb': { // Kickboxing: giơ găng phải lên cao, găng trái đấm ngực thình thịch, nhún
      guard(); const b = Math.abs(s(tt * 7)), k = clamp01(u * 3);
      pelvis.position.y += 0.04 * b; spine.rotation.set(-0.12 * k, 0, 0); head.rotation.set(-0.3 * k, 0, 0);
      armR.sh.rotation.set(-1.0 - 1.9 * k, 0, 0.35); armR.el.rotation.x = -0.3;
      armL.sh.rotation.set(-0.7, 0, 0.35 + 0.25 * b * k); armL.el.rotation.x = -2.1 + 0.3 * b * k;
      break;
    }
    case 'win_karate': { // Karatedo: thu quyền về hông (hikite) rồi cúi chào
      const h = clamp01(u * 2.5), k = Math.sin(Math.PI * clamp01((u - 0.4) / 0.6)) * 0.85;
      pelvis.position.set(0, c.H, 0); pelvis.rotation.set(0, 0, 0);
      for (const l of [legL, legR]) { l.hip.rotation.set(0, 0, 0); l.knee.rotation.set(0.05, 0, 0); }
      spine.rotation.set(0.55 * k, 0, 0); head.rotation.set(0.3 * k, 0, 0);
      armL.sh.rotation.set(0.35 * h, 0, -0.15); armL.el.rotation.x = -1.7 * h; armR.sh.rotation.set(0.35 * h, 0, 0.15); armR.el.rotation.x = -1.7 * h;
      break;
    }
    case 'win_tkd': { // Taekwondo: đá cao giữ chân trên không (chân trước duỗi thẳng ngang đầu), tay thủ, lắc nhẹ giữ thăng bằng
      guard(); const k = sm(clamp01(u * 2.5));
      legL.hip.rotation.set(-0.15 - 2.15 * k, 0, 0.1 * k); legL.knee.rotation.x = 0.6 * (1 - k) + 0.05;
      legR.knee.rotation.x = 0.15; spine.rotation.set(-0.35 * k, 0, s(tt * 2) * 0.04); pelvis.position.z = -0.12 * k;
      armL.sh.rotation.set(-1.2, 0, -0.5 * k); armL.el.rotation.x = -1.2; armR.sh.rotation.set(-0.5, 0, 0.9 * k); armR.el.rotation.x = -0.6;
      break;
    }
    case 'win_wc': { // Vịnh Xuân: thu tay về rồi chắp quyền (nắm tay phải áp lòng bàn tay trái trước ngực), hơi cúi
      const k = sm(clamp01(u * 2)), b = 0.12 * Math.sin(Math.PI * clamp01((u - 0.5) / 0.5));
      pelvis.position.set(0, c.H, 0); pelvis.rotation.set(0, 0, 0);
      for (const l of [legL, legR]) { l.hip.rotation.set(0, 0, 0); l.knee.rotation.set(0.05, 0, 0); }
      spine.rotation.set(b, 0, 0); head.rotation.set(b, 0, 0);
      armR.sh.rotation.set(-1.0 * k, 0, 0.5 * k); armR.el.rotation.x = -0.2 - 1.45 * k; armL.sh.rotation.set(-1.0 * k, 0, -0.5 * k); armL.el.rotation.x = -0.2 - 1.45 * k;
      break;
    }
    case 'win_judo': { // Judo: đứng dậy chỉnh đai (hai tay nắm đai kéo căng sang hai bên), đầu cúi nhìn đai
      const k = sm(clamp01(u * 2)), p = 0.15 * Math.max(0, s(tt * 5)) * k;
      pelvis.position.set(0, c.H, 0); pelvis.rotation.set(0, 0, 0);
      for (const l of [legL, legR]) { l.hip.rotation.set(0, 0, 0); l.knee.rotation.set(0.05, 0, 0); }
      legL.hip.rotation.z = 0.08; legR.hip.rotation.z = -0.08;
      spine.rotation.set(0.12 * k, 0, 0); head.rotation.set(0.35 * k, 0, 0);
      armL.sh.rotation.set(-0.45 * k, 0, -0.25 * k - p); armL.el.rotation.x = -1.3 * k; armR.sh.rotation.set(-0.45 * k, 0, 0.25 * k + p); armR.el.rotation.x = -1.3 * k;
      break;
    }
    case 'win': {
      // Thắng: hai tay giơ cao, nhún nhảy.
      pelvis.position.y = c.H + Math.abs(s(tt * 8)) * 0.08; pelvis.position.z = 0; pelvis.rotation.set(0, 0, 0);
      for (const l of [legL, legR]) { l.hip.rotation.set(0, 0, 0); l.knee.rotation.set(0, 0, 0); }
      spine.rotation.set(-0.1, 0, 0); head.rotation.set(-0.25, s(tt * 2) * 0.2, 0);
      armL.sh.rotation.set(-2.8 + s(tt * 8) * 0.15, 0, -0.5); armL.el.rotation.x = -0.4;
      armR.sh.rotation.set(-2.8 - s(tt * 8) * 0.15, 0, 0.5); armR.el.rotation.x = -0.4;
      break;
    }
    case 'lose': {
      // Thua (hết giờ): cúi đầu, tay buông thõng.
      pelvis.position.y = c.H - 0.08; pelvis.position.z = 0; pelvis.rotation.set(0, 0, 0);
      for (const l of [legL, legR]) { l.hip.rotation.set(0.1, 0, 0); l.knee.rotation.set(0.25, 0, 0); }
      spine.rotation.set(0.45, 0, 0); head.rotation.set(0.5, 0, 0);
      armL.sh.rotation.set(0.1, 0, -0.15); armL.el.rotation.x = -0.1;
      armR.sh.rotation.set(0.1, 0, 0.15); armR.el.rotation.x = -0.1;
      break;
    }
    default: guard();
  }
  styleAccent(c, key, u);
}
// Dấu ấn riêng của môn trên các đòn dùng chung tư thế (đá thẳng / vòng cầu / ngang / cao…): Taekwondo buông tay thấp khi đá, Muay Thái
// (Kickboxing) vung tay ngược ra sau giữ thăng bằng khi đá vòng cầu, Karate giữ tay kamae + hikite khi đá, Vovinam đá rướn người tới.
const KICK_POSES = new Set(['kick', 'rkick', 'sidekick', 'highkick', 'axekick', 'spinkick', 'upkick']); // (tư thế riêng tk… / jd… tự đặt tay)
function styleAccent(c, key, u) {
  if (!KICK_POSES.has(key)) return;
  const st = c.fightStyle, k = Math.sin(Math.PI * clamp01(u)), { armL, armR, spine, pelvis } = c;
  if (st === 'tkd') { armL.sh.rotation.x = -0.5 * k - 0.4; armL.el.rotation.x = -1.0; armR.sh.rotation.x = 0.35 * k - 0.3; armR.el.rotation.x = -0.6; armR.sh.rotation.z = 0.5; }
  else if (st === 'kb' && (key === 'rkick' || key === 'highkick' || key === 'spinkick')) { armR.sh.rotation.set(0.9 * k - 0.6, 0, 0.6 * k + 0.3); armR.el.rotation.x = -0.3; armL.sh.rotation.x = -1.45; armL.el.rotation.x = -2.2; } // Muay: tay cùng phía vung xuống sau, tay kia che mặt
  else if (st === 'karate') { armL.sh.rotation.set(-1.3, 0, -0.1); armL.el.rotation.x = -0.7; armR.sh.rotation.set(0.25, 0, 0.3); armR.el.rotation.x = -1.9; } // kamae + hikite giữ suốt cú đá
  else if (st === 'vvn') { spine.rotation.x += 0.2 * k; pelvis.position.z += 0.08 * k; armL.sh.rotation.set(-1.6, 0, -0.5 * k - 0.2); armL.el.rotation.x = -0.5; } // rướn người tới, tay trước mở
}
