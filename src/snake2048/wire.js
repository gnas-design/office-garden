// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Rắn Công Sở nhiều người: mã hoá / giải mã tin của chủ trận và bản sao thế giới ("replica") ở máy khách. Không DOM, không relay (chạy được bằng node).
// Chủ trận chạy mô phỏng đầy đủ (sim.js) và gửi:
//   • tick (2 lần/giây, chỉ phần THAY ĐỔI): rắn nào lệch khỏi chỗ máy khách tự ước lượng (đi tiếp theo hướng + tốc độ quay cuối) quá ERR, hoặc đổi cờ / khối, hoặc 1,5 s chưa báo
//     thì gửi [id, x, y, góc, cờ, năng lượng, khối, tốc độ quay]; khối ghi dạng chuỗi log2 base36 (mỗi khối một ký tự); thân KHÔNG gửi vị trí —
//     máy khách tự suy ra từ vệt đầu đã đi (layout) — cộng khối tự do mới / mất (fa / fr) và sự kiện (chết, mốc mừng);
//   • keyframe (mỗi 2 s, và gửi riêng cho người mới vào): đủ tên, màu, vệt đầu, toàn bộ khối tự do — để máy khách lệch thì kéo về, người mới vào có ngay cảnh.
// Máy khách: rắn của mình tự chạy ngay theo phím / chuột (dự đoán, moveSnake) rồi kéo nhẹ về vị trí chủ trận; rắn khác chạy "ước lượng" theo hướng và tốc độ
// cuối cùng nhận được, sai lệch kéo dần về vị trí thật mỗi lần nhận tick. Va chạm, ăn, chết luôn do chủ trận quyết định.
import { R, STEP, SPEED, BOOST_MUL, BOOST_MAX, TURN, SHIELD, config, sizeOf } from './data.js';
import { layout, newBlock, moveSnake, mass, headV, EDGE_OUT, EDGE_HOLD_S, HIT_HOLD_S } from './sim.js';

const wrap = (a) => (Number.isFinite(a) ? a - 2 * Math.PI * Math.round(a / (2 * Math.PI)) : 0); // không vòng lặp: góc cực lớn (1e300 − 2π === 1e300) từng treo tab
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const q10 = (v) => Math.round(v * 10);
export const CAUSE = ['edge', 'head', 'body', 'left'];

// ---- Khối: giá trị luôn là luỹ thừa của 2 (≤ 2^35) ----
export const encBlocks = (blocks) => blocks.map((b) => Math.round(Math.log2(b.v)).toString(36)).join('');
export const decBlocks = (str) => [...str].map((c) => 2 ** parseInt(c, 36));
const flagsOf = (s) => (s.alive ? 1 : 0) | (s.boosting ? 2 : 0) | (s.locked ? 4 : 0) | (s.shield > 0 ? 8 : 0) | (s.hunting ? 16 : 0); // 16: bot đang săn người dẫn đầu (1 bit)
const sameVals = (blocks, vals) => blocks.length === vals.length && blocks.every((b, i) => b.v === vals[i]);

// Vệt đầu lấy mẫu mỗi `gap` đơn vị, từ đầu ngược về đuôi, đủ dài phủ cả thân (+ chút dư): mảng phẳng [x, y, x, y…] làm tròn 0,1.
function encTrail(s, gap = 1.5) {
  const tr = s.trail, len = (s.blocks[s.blocks.length - 1]?.d ?? 6) + 3, out = [];
  let acc = 0, since = 0, px = s.x, py = s.y;
  for (let i = tr.length - 1; i >= 0 && acc < len; i--) {
    const d = dist(px, py, tr[i].x, tr[i].y); acc += d; since += d; px = tr[i].x; py = tr[i].y;
    if (since >= gap) { out.push(q10(px), q10(py)); since = 0; }
  }
  return out;
}

// ---- Chủ trận: dựng tin ----
const freeRow = (f) => { const r = [f.id, q10(f.x), q10(f.y), f.v, q10(f.vx || 0), q10(f.vy || 0), f.shard ? 1 : 0, Number.isFinite(f.ttl) ? Math.round(f.ttl) : 0]; while (r.length > 4 && r[r.length - 1] === 0) r.pop(); return r; }; // A1 28/10: bỏ số 0 cuối hàng (khối đứng yên) cho keyframe ≤ 8 KB; máy nhận coi phần thiếu là 0
const tickRow = (s) => (s.alive ? [s.id, q10(s.x), q10(s.y), Math.round(s.angle * 100), flagsOf(s), q10(s.energy), encBlocks(s.blocks), Math.round(clamp(s.omega || 0, -TURN, TURN) * 100)] : [s.id, 0, 0, 0, 0, 0, '', 0]);
// Máy khách ước lượng rắn khác: đi tiếp theo hướng + tốc độ quay cuối (tối đa OMEGA_T giây), tốc độ hiện tại. Chủ trận dùng đúng mô hình này để biết khi nào phải báo lại.
export const OMEGA_T = 0.6, TICK_ERR = 0.8, TICK_HEART = 1.5; // TICK_ERR / TICK_HEART: chỉ còn với chủ trận bản trước A1 (nay gửi mọi rắn sống mỗi tick)
// KF_HARD (bắt buộc): keyframe đã thưa vệt mà vẫn quá 14 KB (bàn đông + nhiều khối vỡ) thì chỉ gửi các khối tự do GẦN rắn người chơi nhất, phần còn lại
// đi dần trong `fa` của các tick sau (mỗi tick tối đa FA_MAX khối), kèm một dòng console.warn (tối đa 1 lần / 60 s). Trần relay 16.384 ký tự.
export const KF_HARD = 14 * 1024, FA_MAX = 120;
export const KF_MAX = 7800, KF_TRAIL_GAPS = [1.5, 2.5, 4, 7, 0]; // 0: bỏ hẳn vệt đầu của bot (máy nhận trải thẳng), giữ vệt người thật thưa 7 // keyframe ≤ ~8 KB
// Sửa lệch RẮN KHÁC ở máy khách (27/10, user báo giật): lệch dưới SNAP_ERR thì KÉO MƯỢT về chỗ chủ trận báo (mũ PULL_K / giây, tối đa PULL_MAX đơn vị/giây, cộng vào chuyển động
// thường) thay vì dịch tức thì; chỉ dịch tức thì khi lệch hẳn (≥ SNAP_ERR: vừa hồi sinh, mất nhiều tin). Trước đây rắn khác lệch > 5 là dịch ngay và mỗi keyframe (6 s) dịch + dựng
// lại thân mọi rắn khác: đo bàn 6 người mỗi rắn khác nhảy > 2 đơn vị khoảng 40 lần/phút (scripts/measure-snake2048-jitter.mjs). Rắn của mình giữ cách sửa cũ
// (dịch 12 % độ lệch mỗi tick, dịch hẳn khi lệch > 6): kéo mượt rắn mình làm nó lệch chủ trận hơn và tăng số lần chạm khối mà không ăn được.
export const SNAP_ERR = 12, PULL_K = 5, PULL_MAX = 14;
function predictPos(p, dt) {
  let x = p.x, y = p.y, a = p.a; const sp = SPEED * (p.f & 2 ? BOOST_MUL : 1), n = Math.max(1, Math.ceil(dt / 0.1)), h = dt / n;
  for (let i = 0; i < n; i++) { if (i * h < OMEGA_T) a += p.om * h; x += Math.cos(a) * sp * h; y += Math.sin(a) * sp * h; }
  return { x, y };
}
export function eventRows(events) {
  const out = [];
  for (const e of events) {
    if (e.type === 'die') out.push(['d', e.id, e.by || 0, Math.max(0, CAUSE.indexOf(e.cause)), q10(e.x), q10(e.y), Math.round(e.mass), e.headV, ...(Number.isFinite(e.t) ? [Math.round(e.t * 1000), ...(Number.isFinite(e.kx) ? [q10(e.kx), q10(e.ky), Math.round(e.ka * 100)] : [])] : [])]); // A1 28/10: thêm lúc chết (ms) + vị trí / hướng kẻ giết; bản cũ chỉ đọc 8 phần tử đầu
    else if (e.type === 'milestone') out.push(['m', e.id, e.kind === 'head' ? 0 : 1, e.v]);
    else if (e.type === 'hunt') out.push(['h', e.level, e.targetId, e.name]);
    else if (e.type === 'stalkerDown') out.push(['x', e.id, e.by || 0, q10(e.x), q10(e.y)]); // ☠️ Thợ Săn bị hạ (M3)
    if (out.length >= 24) break;
  }
  return out;
}
export function createBroadcaster() {
  const sent = new Set(); // id khối tự do chủ trận đã báo cho máy khách (bản sao biết)
  const last = new Map(); // id rắn → trạng thái đã báo lần cuối { x, y, a, om, f, bl, t }: máy khách ước lượng tiếp từ đây
  let seq = 0, trimmed = 0, warnAt = -1e12;
  const remember = (s, world) => last.set(s.id, { x: s.x, y: s.y, a: s.angle, om: clamp(s.omega || 0, -TURN, TURN), f: flagsOf(s), bl: s.alive ? encBlocks(s.blocks) : '', t: world.t });
  let owed = []; // id khối keyframe vừa cắt, gửi bù qua fa
  return {
    get trimmed() { return trimmed; }, // số keyframe đã phải cắt bớt khối tự do (sim / đo)
    // Chỉ gửi phần thay đổi (delta): rắn lệch ước lượng > TICK_ERR / đổi cờ hoặc khối / quá TICK_HEART chưa báo, khối tự do mới / mất, sự kiện, rắn bị bỏ (rm).
    tick(world, meta, events) {
      const rows = [], ids = new Set();
      for (const s of world.snakes) {
        if (s.retire) continue;
        ids.add(s.id);
        const f = flagsOf(s), bl = s.alive ? encBlocks(s.blocks) : '', p = last.get(s.id);
        const send = !p || p.f !== f || p.bl !== bl || s.alive; // A1 28/10: mọi rắn đang sống trong MỖI tick (máy khách nội suy giữa vị trí thật, không đoán) — tin to hơn, không thêm tin
        if (send) { rows.push(tickRow(s)); remember(s, world); }
      }
      const rm = []; for (const id of last.keys()) if (!ids.has(id)) { rm.push(id); last.delete(id); }
      const fa = [], seen = new Set();
      for (const f of world.free) { seen.add(f.id); if (!sent.has(f.id) && fa.length < FA_MAX) { sent.add(f.id); fa.push(freeRow(f)); } } // quá FA_MAX: tick sau gửi tiếp
      if (owed.length && fa.length < FA_MAX) { const byId = new Map(world.free.map((f) => [f.id, f])); while (owed.length && fa.length < FA_MAX) { const f = byId.get(owed.shift()); if (f) fa.push(freeRow(f)); } } // bù phần keyframe đã cắt (máy khách đã có thì bỏ qua)
      const fr = []; for (const id of sent) if (!seen.has(id)) { sent.delete(id); fr.push(id); }
      return { ...meta, q: ++seq, T: Math.round(world.t * 1000), sn: rows, rm, fa, fr, ev: eventRows(events) };
    },
    keyframe(world, meta, events) {
      sent.clear(); for (const f of world.free) sent.add(f.id); owed = [];
      last.clear(); for (const s of world.snakes) if (!s.retire) remember(s, world);
      const live = world.snakes.filter((s) => !s.retire), ev = events?.length ? { ev: eventRows(events) } : {}, fl = world.free.map(freeRow);
      let msg;
      for (const gap of KF_TRAIL_GAPS) { // quá KF_MAX ký tự (trần relay 16.384, quá trần relay bỏ im lặng) thì lấy mẫu vệt đầu thưa hơn
        const sn = live.map((s) => [s.id, s.name, s.hue, (s.human ? 1 : 0) | (s.boss ? 2 : 0) | (s.stalker ? 4 : 0), s.level, ...tickRow(s).slice(1), s.alive && (gap || s.human) ? encTrail(s, gap || 7) : []]);
        msg = { ...meta, q: seq + 1, T: Math.round(world.t * 1000), sn, fl, nid: world.nextId, ...ev };
        if (JSON.stringify(msg).length <= KF_MAX) break;
      }
      let len = JSON.stringify(msg).length;
      if (len > KF_HARD) { // chốt chặn: giữ khối gần rắn người chơi, bớt dần 15 % mỗi lượt
        const heads = live.filter((s) => s.human && s.alive), near = (f) => (heads.length ? Math.min(...heads.map((h) => (h.x - f.x) ** 2 + (h.y - f.y) ** 2)) : 0);
        const order = world.free.map((f) => [near(f), f]).sort((a, b) => a[0] - b[0]).map((x) => x[1]), full = order.length;
        let n = full;
        while (n > 0 && len > KF_HARD) { n = Math.floor(n * 0.85); msg.fl = order.slice(0, n).map(freeRow); len = JSON.stringify(msg).length; }
        // Keyframe bị cắt (28/10, bàn đông): đánh dấu pt để máy khách GIỮ các khối không có trong tin (không xoá rồi thêm lại = chớp mỗi 6 s); `sent` vẫn là mọi khối
        // nên khối nào mất sau đó vẫn có trong fr; phần bị cắt gửi bù dần qua fa (owed) cho người mới vào chưa có.
        msg.pt = 1; owed = order.slice(n).map((f) => f.id);
        trimmed++;
        if (typeof console !== 'undefined' && Date.now() - warnAt > 60_000) { warnAt = Date.now(); console.warn(`[snake] keyframe quá ${KF_HARD} ký tự: gửi ${n}/${full} khối tự do gần người chơi, phần còn lại theo tick sau`); }
      }
      seq++;
      return msg;
    },
  };
}
export const isEmptyTick = (d) => !d.sn.length && !d.rm.length && !d.fa.length && !d.fr.length && !d.ev.length;

// ---- Máy khách: bản sao thế giới ----
// interp: vẽ rắn khác bằng nội suy có độ trễ (máy khách trong bàn, net.js). Không bật (bảng treo live.js, không chạy stepReplica): áp tin ngay như trước.
export function createReplica({ interp = false } = {}) {
  return { t: 0, snakes: [], free: [], events: [], nextId: 1, level: 1, over: false, player: null, minSnakes: 12, inputs: {}, rnd: Math.random, replica: true, hunt: { level: 0, targetId: 0, t: 0 },
    interp, lt: 0, ow: 0.1, clk: { offs: [], off: 0, iv: 0, jit: 0, D: INTERP.dMin, rt: null, lastT: null }, dq: [], dying: null };
}
function blankSnake(id) {
  return { id, name: '?', isPlayer: false, human: false, owner: null, boss: false, level: 1, slot: -1, hue: 0, blocks: [], x: 0, y: 0, angle: 0, trail: [], pathS: 0, energy: BOOST_MAX, locked: false, boosting: false, alive: false, respawnT: 0, shield: 0, kills: 0, maxMass: 0, maxBlock: 0, born: 0, ai: { next: 0, desired: 0, boost: false, wander: 0, boostT: 0 }, omega: 0, authAt: 0, pendX: 0, pendY: 0, sinceTick: 0 };
}
// Đặt danh sách khối theo giá trị mới, giữ lại đối tượng khối cũ (vị trí / animation) theo thứ tự; khối thêm ra thì nhấp nháy "pop".
function setBlocks(s, vals) {
  // 28/10 (chủ sản phẩm báo "hình chớp"): trước đây ghép theo VỊ TRÍ nên ăn một khối chèn ở đầu là cả thân đổi giá trị từng ô và nhấp nháy "pop" cùng lúc. Nay ghép theo GIÁ TRỊ (cùng ô trước, rồi ô còn dư cùng giá trị)
  // chỉ khối có giá trị mới (ăn, gộp) mới "pop".
  const old = s.blocks, used = new Array(old.length).fill(false), out = new Array(vals.length).fill(null);
  vals.forEach((v, i) => { if (old[i] && old[i].v === v) { out[i] = old[i]; used[i] = true; } });
  vals.forEach((v, i) => { if (out[i]) return; const j = old.findIndex((b, k) => !used[k] && b.v === v); if (j >= 0) { used[j] = true; out[i] = old[j]; } });
  s.blocks = vals.map((v, i) => { if (out[i]) return out[i]; const b = newBlock(v); if (old.length) b.pop = 1; return b; });
  s.maxBlock = Math.max(s.maxBlock || 0, vals[0] || 0);
  s.maxMass = Math.max(s.maxMass || 0, vals.reduce((m, v) => m + v, 0));
}
// Tìm các giá trị mới thêm vào (so với cũ): để phát tiếng "ăn" cho rắn của mình.
function addedValues(oldVals, newVals) {
  const rest = oldVals.slice(), out = [];
  for (const v of newVals) { const i = rest.indexOf(v); if (i >= 0) rest.splice(i, 1); else out.push(v); }
  return out;
}
const straightTrail = (s) => { // chưa biết vệt: trải thẳng phía sau đầu để thân có chỗ đứng (keyframe sau sẽ thay bằng vệt thật)
  const dx = -Math.cos(s.angle), dy = -Math.sin(s.angle); s.trail = [];
  for (let d = 40; d >= 0; d -= 0.12) s.trail.push({ x: s.x + dx * d, y: s.y + dy * d, s: -d });
  s.pathS = 0;
};
const trailFrom = (s, flat) => { // flat: từ đầu ngược về đuôi → vệt từ đuôi tới đầu, kéo dài thêm đoạn thẳng cuối cho khối cuối có chỗ
  const pts = [];
  for (let i = 0; i + 1 < flat.length; i += 2) pts.push({ x: flat[i] / 10, y: flat[i + 1] / 10 });
  pts.reverse();
  const tail = pts[0] || { x: s.x, y: s.y };
  const ang = pts.length > 1 ? Math.atan2(pts[0].y - pts[1].y, pts[0].x - pts[1].x) : s.angle + Math.PI;
  const out = [];
  for (let d = 12; d > 0; d -= 0.12) out.push({ x: tail.x + Math.cos(ang) * d, y: tail.y + Math.sin(ang) * d, s: -d });
  // nội suy dày dần giữa các điểm mẫu (layout đi dọc đoạn thẳng nên không cần dày, chỉ cần có thứ tự)
  for (const p of pts) out.push({ x: p.x, y: p.y, s: 0 });
  out.push({ x: s.x, y: s.y, s: 0 });
  s.trail = out; s.pathS = 0;
};

// ---- Nội suy có độ trễ cho rắn KHÁC ở máy khách (A1, thiết kế chọn phương án A, 28/10) ----
// Đo 28/10: đoán đường rắn khác giữa hai tick làm rắn nhảy TB ~4 thân, giật lùi 5–6 lần / 10 s. Nay máy khách KHÔNG đoán nữa: chủ trận gửi mọi rắn
// sống trong mỗi tick (không thêm tin), máy khách lưu các vị trí đã báo (s.buf, theo giờ chủ trận T) và vẽ rắn khác ở "giờ vẽ" rt = giờ chủ trận ước tính − D, nội suy
// Hermite (tiếp tuyến theo hướng đầu) giữa hai vị trí kề. D tự chỉnh: D = 1,2 × khoảng cách tin + jitter (p90 − min độ lệch giờ đến trong 4 s), kẹp 0,35–0,6 s.
// Giờ vẽ chỉ đi tới (nhanh / chậm tối đa 25 % để bám D, không bao giờ lùi). Hết mẫu (tin khựng) thì đi tiếp theo hướng tối đa 0,35 s; mẫu tới sau thì phần lệch được
// kéo mượt (pendX/pendY, ≤ 3,5 đơn vị/s, chậm hơn tốc độ rắn nên không lùi). Khối, cờ, chết / hồi sinh, khối tự do, rắn rời bàn, sự kiện của người khác cũng áp đúng giờ vẽ.
// Rắn của mình vẫn hiện tức thì (dự đoán) như cũ. Bù độ trễ hiển thị: "đầu mờ" (s.ghost) ở vị trí ước tính BÂY GIỜ (đầu + 2 đốt, alpha 0,3, render.js);
// mình chết: đóng băng INTERP.freezeS, rắn kẻ giết chạy nhanh tới đúng chỗ lúc va chạm (sự kiện chết kèm vị trí), rồi mới nổ. Không mở rộng vùng va chạm.
export const MY_DEAD = 1, MY_SNAP = 8, MY_GAIN = 0.3; // rắn của mình ở máy khách (A1): vùng bỏ qua / dịch hẳn (đơn vị); chủ trận kéo rắn host về vị trí mình báo khi lệch < NET.corrMaxErr 10
export const CLAIM_HOLD_S = 2.4, CLAIM_UNSENT_S = 5; // giữ khối đã chạm ẩn: 2,4 s sau khi gửi xin ăn (trễ đi về ≤ 0,6 s + vẽ trễ ≤ 0,6 s + tick ≤ 1 s); chưa gửi được thì 5 s
export const INTERP = { ghostOn: false, dMin: 0.35, dMax: 0.6, ivK: 1.2, winS: 4, warp: 0.25, extrapMax: 0.35, ghostMax: 0.8, ghostMin: 0.35, freezeS: 0.25, slideS: 0.2, leadDecay: 0.5, pullMax: 3.5, slideMax: 4 }; // slideMax: rắn mình lệch chỗ chủ trận thấy va chạm quá 4 đơn vị thì nổ tại chỗ (trượt xa trông như dịch chuyển tức thì); lệch ≤ 4 thì trượt trong slideS 0,2 s, nằm trong freezeS 0,25 s
function clockNote(rep, T) { // một tin của chủ trận (giờ T) tới lúc rep.lt (giờ máy mình)
  const c = rep.clk, o = rep.lt - T;
  if (c.offs.length && Math.abs(o - c.offs[c.offs.length - 1][1]) > 1.5) { c.offs.length = 0; c.rt = null; c.lastT = null; } // đổi chủ / giờ chủ nhảy: đo lại
  c.offs.push([rep.lt, o]); while (c.offs.length > 2 && c.offs[0][0] < rep.lt - INTERP.winS) c.offs.shift();
  if (c.lastT != null && T > c.lastT) { const g = Math.min(2, T - c.lastT); c.iv = c.iv ? c.iv * 0.85 + g * 0.15 : g; }
  if (c.lastT == null || T > c.lastT) c.lastT = T;
  const os = c.offs.map((x) => x[1]).sort((a, b) => a - b);
  c.off = os[0]; c.jit = os[Math.min(os.length - 1, Math.floor(os.length * 0.9))] - os[0];
  c.D = clamp(INTERP.ivK * (c.iv || 1 / 3) + c.jit, c.dMin ?? INTERP.dMin, INTERP.dMax); // c.dMin: nối thẳng (net.js NET.p2pDMin)
  if (c.rt == null) c.rt = rep.lt - c.off - c.D;
}
function clockStep(rep, dt) {
  const c = rep.clk; if (c.rt == null) return;
  const err = rep.lt - c.off - c.D - c.rt;
  if (err > 1) c.rt += err; // mất tin lâu: nhảy tới (hiếm)
  else c.rt += dt * (1 + clamp(err * 2, -INTERP.warp, INTERP.warp)); // chỉ nhanh / chậm, không lùi
}
const hostNow = (rep) => rep.lt - rep.clk.off + rep.ow; // giờ chủ trận ước tính "bây giờ" (cho đầu mờ)
// Vị trí đầu rắn s ở giờ chủ trận rt theo các mẫu đã nhận (null: đang chết).
function pathAt(s, rt) {
  const b = s.buf; if (!b?.length) return null;
  let i = b.length - 1; while (i > 0 && b[i].T > rt) i--;
  const p = b[i];
  if (p.dead) return null;
  if (p.T > rt) return { x: p.x, y: p.y, a: p.a };
  const n = b[i + 1];
  if (n && !n.dead) {
    const h = n.T - p.T, u = clamp((rt - p.T) / h, 0, 1), dx = n.x - p.x, dy = n.y - p.y, ch = Math.hypot(dx, dy);
    const c0 = Math.cos(p.a), s0 = Math.sin(p.a), c1 = Math.cos(n.a), s1 = Math.sin(n.a), a = p.a + wrap(n.a - p.a) * u;
    const L = Math.max(ch, Math.min(SPEED * (p.f & 2 ? BOOST_MUL : 1) * h, 2 * ch + 1)); // độ dài tiếp tuyến ≈ quãng rắn đi được (quay đầu gắt: đi tiếp theo hướng cũ rồi vòng lại như rắn thật, không đổi chiều tức thì)
    if (ch > 1e-6) { // Hermite: tiếp tuyến theo hướng đầu chủ trận báo ở hai đầu đoạn
      const u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
      const d00 = 6 * u2 - 6 * u, d10 = 3 * u2 - 4 * u + 1, d11 = 3 * u2 - 2 * u; // đạo hàm: hướng đầu vẽ = hướng đi thật trên đường cong
      const tx = d00 * (p.x - n.x) + d10 * c0 * L + d11 * c1 * L, ty = d00 * (p.y - n.y) + d10 * s0 * L + d11 * s1 * L;
      return { x: h00 * p.x + h10 * c0 * L + h01 * n.x + h11 * c1 * L, y: h00 * p.y + h10 * s0 * L + h01 * n.y + h11 * s1 * L, a: Math.hypot(tx, ty) > 1e-6 ? Math.atan2(ty, tx) : a };
    }
    return { x: p.x + dx * u, y: p.y + dy * u, a: ch > 0.05 ? Math.atan2(dy, dx) : a }; // đi theo dây cung: đầu quay theo hướng đi (không "lùi" so với hướng vẽ)
  }
  const e = Math.max(0, Math.min(rt - p.T, INTERP.extrapMax, n ? n.T - p.T : Infinity)); // hết mẫu: đi tiếp theo hướng + tốc độ quay, tối đa 0,35 s
  const q = predictPos(p, e);
  return { x: q.x, y: q.y, a: p.a + (p.om || 0) * Math.min(e, OMEGA_T) };
}
// Thêm một mẫu (theo thứ tự giờ) cho rắn khác; nếu đường đi ở giờ vẽ hiện tại vì thế đổi (đang đi tiếp khi hết mẫu, hoặc chèn mẫu) thì phần lệch thành kéo mượt.
function addSample(rep, s, smp) {
  const b = (s.buf ||= []), rt = rep.clk.rt == null ? null : rep.clk.rt + (s.lead || 0);
  let i = b.length; while (i > 0 && b[i - 1].T > smp.T) i--;
  if (i > 0 && b[i - 1].T === smp.T) { if (!smp.pos && b[i - 1] !== s.cur) b[i - 1] = smp; return; } // trùng giờ (keyframe + tick)
  const pv = i > 0 ? b[i - 1] : null; // chết rồi hồi sinh giữa hai tick (không có hàng chết): xa hơn mức đi được → chèn mốc chết để không trượt ngang đấu trường
  if (pv && !pv.dead && !smp.dead && !smp.pos && Math.hypot(smp.x - pv.x, smp.y - pv.y) > (smp.T - pv.T) * SPEED * BOOST_MUL * 1.5 + 4) { addSample(rep, s, { T: (pv.T + smp.T) / 2, dead: true }); return addSample(rep, s, smp); }
  const before = s.alive && rt != null && s.cur ? pathAt(s, rt) : null;
  b.splice(i, 0, smp); if (b.length > 48) b.splice(0, b.length - 48);
  if (!before) return;
  const after = pathAt(s, rt); if (!after) return;
  const ex = before.x - after.x, ey = before.y - after.y, e = Math.hypot(ex, ey);
  if (e < 1e-6) return;
  if (e > SNAP_ERR) { s.pendX = s.pendY = 0; s.x = after.x; s.y = after.y; s.angle = after.a; straightTrail(s); for (const bl of s.blocks) bl.d = undefined; layout(s, 1); }
  else { s.pendX = (s.pendX || 0) + ex; s.pendY = (s.pendY || 0) + ey; }
}
// Áp trạng thái rời (sống / chết, khối, cờ) của mẫu khi giờ vẽ đi qua nó.
function applySample(rep, s, smp) {
  if (smp.dead) { s.hunting = false; if (s.alive) { s.alive = false; s.blocks = []; s.boosting = false; s.ghost = null; s.pendX = s.pendY = 0; } return; } // rắn chết: hàng chết không mang cờ săn
  const f = smp.f, wasAlive = s.alive;
  s.boosting = !!(f & 2); s.locked = !!(f & 4); s.shield = f & 8 ? Math.max(s.shield, 0.3) : 0; s.energy = smp.en / 10; s.hunting = !!(f & 16); s.omega = smp.om || 0;
  const vals = decBlocks(smp.bl);
  if (!wasAlive) { // xuất hiện / hồi sinh: lượt mới
    s.alive = true; s.x = smp.x; s.y = smp.y; s.angle = smp.a; s.pendX = s.pendY = 0;
    if (smp.tr?.length >= 2) trailFrom(s, smp.tr); else straightTrail(s);
    if (!smp.kf) { s.maxMass = 0; s.maxBlock = 0; s.kills = 0; }
    s.blocks = []; setBlocks(s, vals); for (const bl of s.blocks) bl.d = undefined; layout(s, 1);
  } else if (!sameVals(s.blocks, vals)) setBlocks(s, vals);
  s.maxMass = Math.max(s.maxMass || 0, mass(s));
}
function stepOther(rep, s, dt) {
  if (s.lead) { if (rep.dying?.killer === s) s.lead = Math.max(1e-6, rep.dying.lead * Math.min(1, (rep.lt - rep.dying.at) / INTERP.freezeS)); else s.lead = Math.max(0, s.lead - INTERP.leadDecay * dt); } // kẻ giết mình: chạy nhanh tới lúc va chạm, rồi chậm dần về giờ vẽ chung
  const rt = rep.clk.rt + (s.lead || 0), b = s.buf;
  if (!b?.length) return;
  while (b.length > 1 && b[1].T <= rt) { const o = b.shift(); if (o !== s.cur && !o.pos) { s.cur = o; applySample(rep, s, o); } }
  if (b[0].T <= rt && b[0] !== s.cur && !b[0].pos) { s.cur = b[0]; applySample(rep, s, b[0]); }
  if (!s.alive) return;
  if (s.pendX || s.pendY) { // phần lệch kéo mượt, chậm hơn tốc độ rắn (không thành lùi)
    let mx = s.pendX * Math.min(1, dt * PULL_K), my = s.pendY * Math.min(1, dt * PULL_K); const len = Math.hypot(mx, my), cap = INTERP.pullMax * dt;
    if (len > cap) { mx *= cap / len; my *= cap / len; }
    s.pendX -= mx; s.pendY -= my; if (Math.abs(s.pendX) + Math.abs(s.pendY) < 0.01) s.pendX = s.pendY = 0;
  }
  const p = pathAt(s, rt); if (!p) return;
  s.x = p.x + (s.pendX || 0); s.y = p.y + (s.pendY || 0); s.angle = wrap(p.a);
  const last = s.trail[s.trail.length - 1];
  if (!last || dist(s.x, s.y, last.x, last.y) >= 0.12) { s.pathS += last ? dist(s.x, s.y, last.x, last.y) : 0; s.trail.push({ x: s.x, y: s.y, s: s.pathS }); }
  layout(s, dt);
  // đầu mờ: vị trí ước tính BÂY GIỜ (mẫu mới nhất + đi tiếp theo hướng / tốc độ quay tới giờ chủ trận hiện tại); render.js vẽ đầu + 2 đốt dịch theo
  let L = null; for (let k = b.length - 1; k >= 0; k--) if (!b[k].pos) { L = b[k]; break; }
  if (INTERP.ghostOn && L && !L.dead && s.blocks.length) {
    const e = clamp(hostNow(rep) - L.T, 0, INTERP.ghostMax), q = predictPos(L, e), dx = q.x - s.x, dy = q.y - s.y;
    s.ghost = Math.hypot(dx, dy) > INTERP.ghostMin ? { dx, dy, a: L.a + (L.om || 0) * Math.min(e, OMEGA_T) } : null;
  } else s.ghost = null;
}
// Việc trễ theo giờ vẽ (khối tự do, rắn rời bàn, sự kiện của người khác).
function later(rep, T, fn) { const q = rep.dq; let i = q.length; while (i > 0 && q[i - 1].T > T) i--; q.splice(i, 0, { T, fn }); }
function runLater(rep, all = false) { const q = rep.dq; while (q.length && (all || q[0].T <= rep.clk.rt)) q.shift().fn(); }
const rowSample = (T, x, y, a, f, en, bl, om) => ({ T, x: x / 10, y: y / 10, a: a / 100, f, en, bl, om: (om || 0) / 100 });
// Mình chết (chủ trận báo): giữ rắn mình đứng yên INTERP.freezeS, kẻ giết chạy tới lúc va chạm, rồi mới nổ (sự kiện die tới giao diện lúc đó).
function startDying(rep, s) { if (!rep.dying) rep.dying = { at: rep.lt, s, ev: null, killer: null, lead: 0 }; }
function dyingEvent(rep, ev) {
  const dy = rep.dying; dy.ev = ev; if (Number.isFinite(ev.x) && dy.s && Math.hypot(ev.x - dy.s.x, ev.y - dy.s.y) <= INTERP.slideMax) { dy.from = { x: dy.s.x, y: dy.s.y }; dy.to = { x: ev.x, y: ev.y }; dy.moved = { x: 0, y: 0 }; }
  const k = ev.by && rep.snakes.find((q) => q.id === ev.by && !q.isPlayer);
  if (k && Number.isFinite(ev.t) && rep.clk.rt != null) {
    if (Number.isFinite(ev.kx)) { const ref = k.buf?.find((q) => !q.pos && !q.dead) || { f: 1, en: 0, bl: '', om: 0 }; addSample(rep, k, { ...ref, T: ev.t, x: ev.kx, y: ev.ky, a: ev.ka, om: 0, tr: null, pos: true }); }
    dy.killer = k; dy.lead = Math.max(0, ev.t - rep.clk.rt); k.lead = Math.max(k.lead || 0, 1e-6);
  }
}
// Rắn của mình tự quyết cái chết theo cảnh MÌNH THẤY (28/10, chủ sản phẩm báo chết oan): đầu chạm viền / thân / đầu rắn khác như đang vẽ trên màn, cùng luật sim.js (viền > EDGE_OUT liên tục EDGE_HOLD_S
// va chạm liên tục HIT_HOLD_S, đầu thấp hơn hoặc bằng thì thua). Báo chủ trận bằng tin điều khiển `z` (net.js); chủ trận giết bản sao và rải khối.
function killLocal(rep, me, by, cause) {
  const mm = mass(me), hv = headV(me);
  me.alive = false; me.blocks = []; me.boosting = false; me.hitT = 0; me.edgeT = 0; rep.over = true;
  rep.pendingDie = { at: rep.lt }; rep.deathReport = { by: by ? by.id : 0, cause: Math.max(0, CAUSE.indexOf(cause)), x: me.x, y: me.y, a: Math.round(me.angle * 100) };
  rep.events.push({ type: 'die', id: me.id, by: by ? by.id : null, cause, mass: mm, headV: hv, x: me.x, y: me.y });
}
function detectDeath(rep, me, dt) {
  if (me.shield > 0 || !me.blocks.length) { me.hitT = 0; me.edgeT = 0; return; }
  const hv = headV(me), ra = sizeOf(hv) / 2 * 0.95, out = Math.hypot(me.x, me.y) + ra - R;
  me.edgeT = out > EDGE_OUT ? (me.edgeT || 0) + dt : 0;
  if (me.edgeT >= EDGE_HOLD_S - 1e-9) return killLocal(rep, me, null, 'edge');
  let hit = null;
  for (const o of rep.snakes) {
    if (o === me || !o.alive || !o.blocks.length || Math.abs(o.x - me.x) > 45 || Math.abs(o.y - me.y) > 45) continue;
    if (dist(me.x, me.y, o.x, o.y) < ra + sizeOf(headV(o)) / 2 * 0.95) { if (hv <= headV(o)) { hit = { by: o, cause: 'head' }; break; } continue; }
    for (let j = 1; j < o.blocks.length; j++) { const bl = o.blocks[j]; if (dist(me.x, me.y, bl.x, bl.y) < ra + sizeOf(bl.v) / 2 * 0.9) { hit = { by: o, cause: 'body' }; break; } }
    if (hit) break;
  }
  if (!hit) { me.hitT = 0; return; }
  me.hitT = (me.hitT || 0) + dt;
  if (me.hitT >= HIT_HOLD_S - 1e-9) killLocal(rep, me, hit.by, hit.cause);
}
// Điểm gần (px, py) nhất trên đường đầu rắn s vừa đi (đầu + vệt, ngược về tối đa ~15 đơn vị ≈ 1,2 s chạy tăng tốc): { d, x, y }.
function nearTrail(s, px, py) {
  let best = { d: dist(px, py, s.x, s.y), x: s.x, y: s.y }, ax = s.x, ay = s.y, acc = 0;
  for (let i = s.trail.length - 1; i >= 0 && acc < 15; i--) {
    const bx = s.trail[i].x, by = s.trail[i].y, vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy, u = L2 > 1e-9 ? clamp(((px - ax) * vx + (py - ay) * vy) / L2, 0, 1) : 0;
    const qx = ax + vx * u, qy = ay + vy * u, d = dist(px, py, qx, qy);
    if (d < best.d) best = { d, x: qx, y: qy };
    acc += Math.sqrt(L2); ax = bx; ay = by;
  }
  return best;
}
// Trong lúc đóng băng: dời cả rắn mình (đầu, thân, vệt) dần về vị trí chủ trận thấy lúc va chạm (sự kiện chết x, y) — người chơi thấy đúng chỗ chạm rồi mới nổ.
function slideDying(rep, s) {
  const dy = rep.dying; if (!dy.to) return;
  const k = Math.min(1, (rep.lt - dy.at) / INTERP.slideS), ox = (dy.to.x - dy.from.x) * k - dy.moved.x, oy = (dy.to.y - dy.from.y) * k - dy.moved.y;
  if (Math.abs(ox) + Math.abs(oy) < 1e-9) return;
  s.x += ox; s.y += oy; for (const p of s.trail) { p.x += ox; p.y += oy; } for (const b of s.blocks) { b.x += ox; b.y += oy; }
  dy.moved.x += ox; dy.moved.y += oy;
}
function finishDying(rep) {
  const dy = rep.dying; rep.dying = null;
  if (dy.killer) dy.killer.lead = Math.max(dy.killer.lead || 0, dy.lead);
  const s = dy.s; if (!s || s !== rep.player) return;
  s.alive = false; s.blocks = []; s.boosting = false; rep.over = true;
  rep.events.push(dy.ev ? { ...dy.ev, x: s.x, y: s.y } : { type: 'die', id: s.id, by: null, cause: 'body', mass: 0, headV: 0, x: s.x, y: s.y }); // nổ ở chỗ rắn mình đang vẽ
}
// Đưa mọi rắn khác về trạng thái mới nhất đã biết (lên làm chủ từ bản sao): bỏ độ trễ hiển thị.
export function flushReplica(rep) {
  if (!rep.interp) return;
  if (rep.dying) finishDying(rep);
  for (const s of rep.snakes) {
    if (s.isPlayer || !s.buf?.length) continue;
    let L = null; for (let k = s.buf.length - 1; k >= 0; k--) if (!s.buf[k].pos) { L = s.buf[k]; break; }
    if (L && L !== s.cur) { s.cur = L; applySample(rep, s, L); }
    if (L && !L.dead && s.alive) { s.x = L.x; s.y = L.y; s.angle = L.a; s.trail.push({ x: s.x, y: s.y, s: s.pathS }); layout(s, 1); }
    s.buf = []; s.cur = null; s.lead = 0; s.ghost = null; s.pendX = s.pendY = 0;
  }
  runLater(rep, true);
}

// Keyframe: dựng lại toàn bộ. Rắn của mình giữ vị trí dự đoán trừ khi lệch quá xa. Bản sao nội suy (rep.interp): rắn khác thành mẫu (s.buf) áp đúng giờ vẽ.
const freeObj = ([id, x, y, v, vx = 0, vy = 0, shard = 0, ttl = 0], o) => ({ id, x: x / 10, y: y / 10, v, vx: vx / 10, vy: vy / 10, ttl: shard ? ttl || 1 : Infinity, shard: !!shard, t: o?.t ?? Math.random() * 6, sentAt: o?.sentAt || 0, tries: o?.tries || 0, hide: o?.hide || 0 });
const deathTimes = (evs) => { const m = new Map(); for (const ev of evs || []) if (ev[0] === 'd' && Number.isFinite(ev[8])) m.set(ev[1], ev[8] / 1000); return m; }; // id rắn chết → giờ chết (chủ trận)
export function applyKeyframe(rep, d, myName, lat = 0.1) {
  rep.level = d.lv ?? rep.level; rep.t = d.T / 1000; rep.nextId = d.nid ?? rep.nextId; if (d.hu) rep.hunt = { level: d.hu[0], targetId: d.hu[1], t: 0 };
  const T = d.T / 1000, I = !!rep.interp;
  if (I) clockNote(rep, T);
  const first = I && !rep.snakes.length, dT = I ? deathTimes(d.ev) : null;
  const old = new Map(rep.snakes.map((s) => [s.id, s]));
  const next = [], seen = new Set();
  rep.player = null;
  for (const e of d.sn) {
    const [id, name, hue, fl, level, x, y, a, f, en, bl, om, tr] = e;
    const s = old.get(id) || blankSnake(id), human = !!(fl & 1), mine = human && name === myName;
    const wasAlive = s.alive;
    seen.add(id);
    s.name = name; s.hue = hue; s.human = human; s.owner = human ? name : null; s.boss = !!(fl & 2); s.stalker = !!(fl & 4); s.level = level; s.isPlayer = mine;
    next.push(s); if (mine) rep.player = s;
    if (I && mine && rep.pendingDie) { if (!(f & 1) || rep.lt - rep.pendingDie.at > 2.5) rep.pendingDie = null; if (rep.pendingDie || !(f & 1)) continue; } // mình tự chết (killLocal): bỏ hàng 'còn sống' cũ tới khi chủ trận xác nhận chết
    if (I && !mine) { // rắn khác: thành mẫu, áp khi giờ vẽ tới (bàn vừa vào: áp ngay để có cảnh)
      const smp = f & 1 ? { ...rowSample(T, x, y, a, f, en, bl, om), tr, kf: true } : { T: dT.get(id) ?? T, dead: true };
      addSample(rep, s, smp);
      if (first) { s.cur = smp; applySample(rep, s, smp); }
      continue;
    }
    if (I && mine && wasAlive && !(f & 1)) { startDying(rep, s); continue; } // mình vừa chết: đóng băng rồi mới nổ
    if (I && mine && (f & 1) && rep.dying?.s === s) rep.dying = null;
    s.alive = !!(f & 1); s.boosting = !!(f & 2); s.locked = !!(f & 4); s.shield = f & 8 ? Math.max(s.shield, 0.4) : 0; s.energy = en / 10; s.hunting = !!(f & 16);
    const vals = decBlocks(bl); const added = mine && wasAlive ? addedValues(s.blocks.map((b) => b.v), vals) : [];
    setBlocks(s, vals);
    if (s.alive) {
      const ax = x / 10, ay = y / 10, aa = a / 100;
      const sp = SPEED * (s.boosting ? BOOST_MUL : 1), tx = ax + Math.cos(aa) * sp * lat, ty = ay + Math.sin(aa) * sp * lat, err = dist(s.x, s.y, tx, ty);
      if (wasAlive && s.trail.length && (mine || err < SNAP_ERR)) { // đang khớp: giữ vị trí + thân đang vẽ, chỉ kéo mượt (như tick), không dựng lại
        if (mine) { /* giữ rắn dự đoán của mình (tick sửa dần) */ }
        else { s.pendX = tx - s.x; s.pendY = ty - s.y; s.angle = aa; s.sinceTick = Math.min(lat, OMEGA_T); }
      } else { s.x = ax; s.y = ay; s.angle = aa; if (tr && tr.length >= 2) trailFrom(s, tr); else straightTrail(s); for (const b of s.blocks) b.d = undefined; layout(s, 1); s.pendX = s.pendY = 0; s.sinceTick = 0; }
      s.authX = ax; s.authY = ay; s.authA = aa; s.omega = (om || 0) / 100;
    } else s.blocks = [];
    for (const v of added) rep.events.push({ type: 'eat', id, v });
  }
  if (I && !first) { // rắn không còn trong keyframe: bỏ đúng giờ vẽ
    const gone = [...old.values()].filter((s) => !seen.has(s.id) && !s.isPlayer);
    for (const s of gone) next.push(s);
    if (gone.length) later(rep, T, () => { const g = new Set(gone.map((s) => s.id)); rep.snakes = rep.snakes.filter((s) => !g.has(s.id)); });
  }
  rep.snakes = next;
  if (I && !first) { // khối tự do của keyframe: áp đúng giờ vẽ; khối đã mất thì không xin ăn nữa
    const ids = new Set(d.fl.map((r) => r[0])); if (!d.pt) for (const f of rep.free) if (!ids.has(f.id)) f.gone = 1; // keyframe bị cắt (pt): khối không có trong tin vẫn giữ
    later(rep, T, () => { const oldFree = new Map(rep.free.map((f) => [f.id, f])); rep.free = d.fl.map((r) => freeObj(r, oldFree.get(r[0]))); if (d.pt) for (const f of oldFree.values()) if (!ids.has(f.id)) rep.free.push(f); });
  } else {
    const oldFree = new Map(rep.free.map((f) => [f.id, f])); // giữ pha nhún `t` và cờ ẩn `hide` của khối đã có: keyframe không làm cả sàn số "giật" mỗi 2 s
    rep.free = d.fl.map((r) => freeObj(r, oldFree.get(r[0])));
    if (d.pt) { const ids = new Set(d.fl.map((r) => r[0])); for (const f of oldFree.values()) if (!ids.has(f.id)) rep.free.push(f); } // keyframe bị cắt: giữ khối đã có
  }
  rep.over = !!rep.player && !rep.player.alive;
  applyEvents(rep, d.ev, new Map(rep.snakes.map((s) => [s.id, s])), T); // keyframe phát cho cả bàn cũng mang sự kiện chưa gửi (M3)
}

// Tick: cập nhật vị trí / cờ / khối từng rắn, thêm bớt khối tự do, sự kiện. Trả về true nếu thiếu rắn (cần keyframe).
export function applyTick(rep, d, myName, lat = 0.1) {
  rep.t = d.T / 1000; if (d.lv) rep.level = d.lv; if (d.hu) rep.hunt = { level: d.hu[0], targetId: d.hu[1], t: 0 };
  const T = d.T / 1000, I = !!rep.interp;
  if (I) clockNote(rep, T);
  const dT = I ? deathTimes(d.ev) : null;
  const byId = new Map(rep.snakes.map((s) => [s.id, s]));
  let missing = false;
  for (const e of d.sn) {
    const [id, x, y, a, f, en, bl, om] = e, s = byId.get(id);
    if (!s) { missing = true; continue; }
    const wasAlive = s.alive, alive = !!(f & 1);
    if (I && !s.isPlayer) { if (alive || s.buf?.length) addSample(rep, s, alive ? rowSample(T, x, y, a, f, en, bl, om) : { T: dT.get(id) ?? T, dead: true }); continue; }
    if (I && s.isPlayer && rep.pendingDie) { if (!alive || rep.lt - rep.pendingDie.at > 2.5) rep.pendingDie = null; if (rep.pendingDie || !alive) continue; } // mình tự chết (killLocal): bỏ hàng 'còn sống' cũ tới khi chủ trận xác nhận chết
    if (I && s.isPlayer && wasAlive && !alive) { startDying(rep, s); continue; } // chủ trận báo mình chết mà mình chưa thấy (hiếm: rời bàn…): đóng băng rồi mới nổ
    if (I && s.isPlayer && alive && rep.dying?.s === s) rep.dying = null;
    s.alive = alive;
    if (!alive) { s.hunting = false; if (wasAlive) { s.blocks = []; s.boosting = false; } continue; }
    if (!wasAlive) { s.x = x / 10; s.y = y / 10; s.angle = a / 100; straightTrail(s); s.maxMass = 0; s.maxBlock = 0; s.kills = 0; s.blocks = []; s.pendX = s.pendY = 0; } // vừa hồi sinh: lượt mới
    s.boosting = !!(f & 2); s.locked = !!(f & 4); s.shield = f & 8 ? Math.max(s.shield, 0.3) : 0; s.energy = en / 10; s.hunting = !!(f & 16);
    const vals = decBlocks(bl);
    if (!sameVals(s.blocks, vals)) {
      if (s.isPlayer) for (const v of addedValues(s.blocks.map((b) => b.v), vals)) rep.events.push({ type: 'eat', id, v });
      setBlocks(s, vals);
    }
    // Vị trí chủ trận báo là của lúc gửi: đẩy tới "bây giờ" bằng độ trễ một chiều `lat` (theo hướng hiện tại) rồi so với chỗ máy mình đang ước lượng.
    const ax = x / 10, ay = y / 10, aa = a / 100, sp = SPEED * (s.boosting ? BOOST_MUL : 1), tx = ax + Math.cos(aa) * sp * lat, ty = ay + Math.sin(aa) * sp * lat, err = dist(s.x, s.y, tx, ty);
    if (s.isPlayer) { // rắn của mình đi theo phím / chuột: chỉ sửa khi lệch hẳn (chủ trận đã kéo rắn host về chỗ mình báo)
      if (I) { /* 28/10: rắn của mình do MÁY MÌNH quyết định, chủ trận không kéo / dịch nữa (hết 'teleport', hết chết oan vì bản sao lệch); chủ trận đi theo mình (net.js onCtl) */ }
      else if (err > 6) { s.x = ax; s.y = ay; s.angle = aa; straightTrail(s); for (const b of s.blocks) b.d = undefined; layout(s, 1); }
      else if (err > 1) { s.x += (tx - s.x) * 0.12; s.y += (ty - s.y) * 0.12; }
    } else { // rắn khác (bản sao không nội suy): sai lệch kéo mượt về (stepReplica), không dịch tức thì
      s.omega = (om || 0) / 100;
      if (err > SNAP_ERR) { s.x = ax; s.y = ay; s.angle = aa; straightTrail(s); for (const b of s.blocks) b.d = undefined; layout(s, 1); s.pendX = s.pendY = 0; }
      else { s.pendX = tx - s.x; s.pendY = ty - s.y; s.angle = aa; }
      s.sinceTick = Math.min(lat, OMEGA_T);
    }
    s.authX = ax; s.authY = ay; s.authA = aa; s.authT = d.T / 1000;
    s.maxMass = Math.max(s.maxMass || 0, mass(s));
  }
  if (d.rm?.length) { // host đã bỏ (bot rời, người ra)
    const gone = new Set(d.rm), drop = () => { rep.snakes = rep.snakes.filter((s) => !gone.has(s.id)); };
    if (I && !(rep.player && gone.has(rep.player.id))) later(rep, T, drop); else drop();
  }
  if (rep.player && !rep.snakes.includes(rep.player)) rep.player = null;
  // khối tự do
  if (d.fr?.length) {
    const rm = new Set(d.fr), drop = () => { rep.free = rep.free.filter((f) => !rm.has(f.id)); };
    if (I) { for (const f of rep.free) if (rm.has(f.id)) f.gone = 1; later(rep, T, drop); } else drop();
  }
  if (d.fa?.length) {
    const add = () => { for (const r of d.fa) if (!rep.free.some((f) => f.id === r[0])) rep.free.push(freeObj(r)); };
    if (I) later(rep, T, add); else add();
  }
  applyEvents(rep, d.ev, byId, T);
  if (rep.player) rep.over = !rep.player.alive;
  return missing;
}
// Sự kiện trong tick / keyframe phát cho cả bàn (chết, mốc mừng, lên mức săn, hạ Thợ Săn). Bản sao nội suy: sự kiện của rắn khác tới giao diện đúng giờ vẽ.
function applyEvents(rep, evs, byId, T = rep.t) {
  const I = !!rep.interp, push = (at, e) => { if (I) later(rep, at, () => rep.events.push(e)); else rep.events.push(e); };
  for (const ev of evs || []) {
    if (ev[0] === 'd') {
      const [, id, by, cause, x, y, ms, hv, tms, kx, ky, ka] = ev;
      const e = { type: 'die', id, by: by || null, cause: CAUSE[cause] || 'body', mass: ms, headV: hv, x: x / 10, y: y / 10, ...(Number.isFinite(tms) ? { t: tms / 1000 } : {}), ...(Number.isFinite(kx) ? { kx: kx / 10, ky: ky / 10, ka: ka / 100 } : {}) };
      const killer = byId.get(by); if (killer) killer.kills = (killer.kills || 0) + 1;
      if (I && rep.player && id === rep.player.id) { if (rep.dying) dyingEvent(rep, e); else rep.events.push(e); }
      else push(e.t ?? T, e);
    } else if (ev[0] === 'm') { const e = { type: 'milestone', id: ev[1], kind: ev[2] === 0 ? 'head' : 'tail', v: ev[3] }; if (rep.player && ev[1] === rep.player.id) rep.events.push(e); else push(T, e); }
    else if (ev[0] === 'h') rep.events.push({ type: 'hunt', level: ev[1], targetId: ev[2], name: ev[3] });
    else if (ev[0] === 'x') push(T, { type: 'stalkerDown', id: ev[1], by: ev[2] || null, x: ev[3] / 10, y: ev[4] / 10 });
  }
}

// Một bước ở máy khách: rắn của mình chạy theo phím / chuột (dự đoán), rắn khác nội suy theo giờ vẽ (rep.interp) hoặc chạy ước lượng, khối tự do trôi như trong sim.
export function stepReplica(rep, dt, input = {}) {
  rep.t += dt;
  const I = !!rep.interp;
  if (I) { rep.lt += dt; clockStep(rep, dt); runLater(rep); if (rep.dying && rep.lt - rep.dying.at >= INTERP.freezeS) finishDying(rep); }
  for (const s of rep.snakes.slice()) {
    if (I && !s.isPlayer) { stepOther(rep, s, dt); if (s.alive) s.shield = Math.max(0, s.shield - dt); continue; }
    if (!s.alive) continue;
    s.shield = Math.max(0, s.shield - dt);
    if (s.isPlayer && rep.dying) { slideDying(rep, s); continue; } // đang đóng băng trước khi nổ: rắn mình trượt về chỗ chủ trận thấy va chạm
    if (s.pendX || s.pendY) { // kéo mượt về vị trí chủ trận báo: mũ PULL_K / giây, tối đa PULL_MAX đơn vị / giây
      let mx = s.pendX * Math.min(1, dt * PULL_K), my = s.pendY * Math.min(1, dt * PULL_K); const len = Math.hypot(mx, my), cap = (I ? INTERP.pullMax : PULL_MAX) * dt;
      if (len > cap) { mx *= cap / len; my *= cap / len; }
      s.x += mx; s.y += my; s.pendX -= mx; s.pendY -= my; if (Math.abs(s.pendX) + Math.abs(s.pendY) < 0.01) s.pendX = s.pendY = 0;
    }
    if (s.isPlayer) moveSnake(s, input.turn ? null : input.target ?? null, !!input.boost, input.turn || 0, dt);
    else {
      s.sinceTick = (s.sinceTick || 0) + dt;
      if (s.sinceTick < OMEGA_T && s.omega) s.angle = wrap(s.angle + s.omega * dt); // đang quay: quay tiếp theo tốc độ quay cuối, tối đa OMEGA_T giây
      const om = s.omega; moveSnake(s, null, s.boosting, 0, dt); s.omega = om; // moveSnake tự cập nhật omega: giữ giá trị chủ trận báo
    }
    // rắn ra ngoài đấu trường trước khi chủ trận kịp báo: giữ trong viền (chủ trận sẽ báo chết)
    const dd = Math.hypot(s.x, s.y); if (dd > R + 2) { s.x *= (R + 2) / dd; s.y *= (R + 2) / dd; }
  }
  // Dự đoán ăn: đầu rắn của mình chạm khối ăn được thì ẩn khối ngay và ghi vào `rep.claims` (gửi kèm tin điều khiển); chủ trận kiểm rồi cho ăn (net.js onCtl).
  // Chủ trận không xác nhận thì hiện lại: tính từ lúc tin xin ăn THẬT SỰ được gửi (f.sentAt, net.js; tin xin ăn có thể chờ tới 1,5 s để đi chung tin điều khiển)
  // + CLAIM_HOLD_S (đủ trễ đi về + độ trễ vẽ), chưa gửi được thì giữ tối đa CLAIM_UNSENT_S. Trước 28/10 tính 2,5 s từ lúc chạm nên chủ trận xác nhận tới
  // sát mốc đó: khối hiện lại rồi mới mất (chủ sản phẩm: "số chớp", "chạm không ăn"). Khối chủ trận đã báo mất (f.gone, chờ giờ vẽ) thì không xin.
  const me = rep.player;
  if (I && me?.alive && !rep.dying) detectDeath(rep, me, dt);
  if (me?.alive && !rep.dying) {
    const hv = me.blocks[0]?.v ?? 0, r = sizeOf(hv) / 2 * 0.95;
    for (const f of rep.free) {
      if (f.hide) { if (f.sentAt ? rep.t - f.sentAt > CLAIM_HOLD_S : rep.t - f.hide > CLAIM_UNSENT_S) { f.hide = 0; f.sentAt = 0; f.tries = (f.tries || 0) + 1; } continue; }
      if ((f.tries || 0) >= 2) continue; // chủ trận đã từ chối 2 lần: thôi ẩn / xin (không bật tắt mãi khi rắn nằm đè lên khối), rắn mình ở chủ trận ăn được thì tick tự bỏ khối
      if (f.gone || f.v > hv * config.eatMul || Math.hypot(me.x - f.x, me.y - f.y) >= r + sizeOf(f.v) / 2) continue;
      f.hide = rep.t; (rep.claims ||= []).push({ id: f.id, x: me.x, y: me.y, t: rep.t }); if (rep.claims.length > 60) rep.claims.shift(); // hàng chờ xin ăn 60 (28/10: cap 12 làm mất yêu cầu lúc ăn dồn khối rắn vỡ → khối ẩn rồi hiện lại, 'ăn không được')
    }
  }
  for (let i = rep.free.length - 1; i >= 0; i--) {
    const f = rep.free[i];
    if (f.vx || f.vy) { f.x += f.vx * dt; f.y += f.vy * dt; const k = Math.exp(-4 * dt); f.vx *= k; f.vy *= k; if (Math.abs(f.vx) + Math.abs(f.vy) < 0.05) f.vx = f.vy = 0; const dd = Math.hypot(f.x, f.y); if (dd > R - 1) { f.x *= (R - 1) / dd; f.y *= (R - 1) / dd; } }
    if (f.shard) f.ttl -= dt;
  }
  if (rep.free.length > 700) rep.free.splice(0, rep.free.length - 700);
}

// Máy này lên làm chủ trận từ bản sao (chủ cũ rời / im lặng, hoặc mất relay): các rắn giữ nguyên (về trạng thái mới nhất đã biết, flushReplica), bot được trao lại bộ não;
// người thật khác (keepHumans = false) thành bot. Trả về thế giới chạy được bằng sim.step.
export function replicaToWorld(rep, { keepHumans = true } = {}) {
  flushReplica(rep);
  const w = { ...rep, events: [], inputs: {}, rnd: Math.random, replica: false, interp: false, dq: [], dying: null, over: false, hunt: { ...(rep.hunt || { level: 0, targetId: 0 }), t: 0 } };
  w.free = w.free.filter((f) => !f.gone);
  w.nextId = Math.max(rep.nextId || 1, ...rep.snakes.map((s) => s.id + 1), ...rep.free.map((f) => f.id + 1));
  for (const s of w.snakes) {
    s.ai = { next: Math.random() * 0.3, desired: s.angle, boost: false, wander: s.angle, boostT: 0 };
    s.respawnT = 3; s.retire = false;
    s.kills = s.kills || 0; s.marks = s.marks || new Set();
    if (s.human && !s.isPlayer && !keepHumans) { s.human = false; s.remote = false; s.owner = null; s.level = Math.max(1, Math.min(10, w.level)); s.off = 0; s.name = `${s.name} (bot)`; }
  }
  for (const f of w.free) if (!Number.isFinite(f.ttl)) f.ttl = Infinity;
  w.over = !!w.player && !w.player.alive;
  return w;
}
