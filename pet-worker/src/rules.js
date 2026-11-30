// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Luật Vườn Pet dạng hàm thuần. Không đọc DB, không đọc giờ máy: mọi hàm nhận `now` và lịch nghỉ.
import { HOUR, DAY, VN, vnDay, dayStart, addDays, isWorkDay, workHours, addWorkHours, workDaysBetween, nthWorkDayAfter } from './time.js';

// ---------- Hằng số luật ----------
export const MAX_PETS = 20, PLOTS = 20, MAX_LEVEL = 15, POOP_MAX = 16; // trần phân mỗi pet: chủ sản phẩm chốt 16 (29/10, nhịp lần 4)
// Nhịp ị (thiết kế 6.3): theo giờ đồng hồ VN, không theo giờ tính. 8h–17h ngày làm việc mỗi giờ
// 1 cục; 17h–8h ngày làm việc chậm 5 lần (1 cục / 5 giờ); cuối tuần, ngày nghỉ KHÔNG thêm cục (BA chốt: sáng thứ Hai không có
// núi phân). Mốc giờ của mỗi pet lệch theo id (offsetMaxMin). Trần POOP_MAX cục / pet.
// chủ sản phẩm sửa lần 4 (29/10: "giờ làm 1 giờ = 2 cục", "không đồng thời chứ?"): 8–17h ngày thường 2 cục / giờ (cách nhau 30 phút); mốc mỗi pet lệch 0–60 phút
// theo hash(id) nên 20 pet trải đều trong giờ, không ị cùng lúc. Trần POOP_MAX = 16 (đổi cùng POOP_MAX trong src/pet/garden.js).
export const POOP = { dayFrom: 8, dayTo: 17, perHourDay: 2, perHourNight: 2, perHourOff: 2, offsetMaxMin: 60, oldEvery: 8, sachK: 0.1, sachMaxN: 10 };
// Tốc độ giảm mỗi giờ tính và hệ số Thân khi được vuốt (chó ×1,5, mèo ×0,7). Heo: mỗi lần cho ăn thêm Vui +10.
export const SPECIES = {
  cat: { sach: 1.5, vui: 1.5, than: 0.7, gameCap: 60 },
  dog: { sach: 1.5, vui: 2.5, than: 1.5, gameCap: 80 },
  goose: { sach: 1, vui: 2, than: 1, gameCap: 80 },
  pig: { sach: 1.5, vui: 2, than: 1, gameCap: 90, feedVui: 10 },
  snake: { no: 1.5, sach: 1.5, vui: 2, than: 1, gameCap: 60 }, // rắn ăn ít, no lâu (mục "Loài thứ 5")
  bat: { sach: 1.5, vui: 2, than: 1, gameCap: 60 }, // 🦇 Píp, pet mùa Halloween ô 21 (src/egg.js): không có trong BREEDS nên không nhận nuôi / đổi được, chỉ nở từ trứng
};
// 15 kiểu = 5 loài × 3 kiểu (Ngầu / Dễ thương / Ngố hài), khoá giống src/pet-cat.js STYLES[kiểu].breed
export const BREEDS = { cat: ['mainecoon', 'fold', 'sphynx'], dog: ['phuquoc', 'corgi', 'pug'], goose: ['lionhead', 'sebastopol', 'chinese'], pig: ['boar', 'minipig', 'meishan'], snake: ['kingcobra', 'ballpython', 'hognose'] };
// Dọn phân đồng đội (thiết kế, vận hành duyệt): tuổi cục < 3 giờ một mình, 3 → 8 giờ cần 2 người
// > 8 giờ cần 3 người (cục > 48 giờ tự tiêu: VENT_MS bên dưới, need tính trên các cục còn lại). Một trận = một ĐÁM theo mức (thiết kế 11c: 👥2 = mọi cục 3–8 giờ, 👥3 = mọi cục > 8 giờ của pet), chỉ xoá đám đó; thanh 100 / 200 điểm, 5 điểm / cú;
// mỗi người tự gửi lượt của mình (act 'pile'), Worker gom trong winMs, đủ need người khác nhau + tổng ≥ 90 % thanh thì xoá và chia 5 / 10 điểm Lao công
// + 6 / 12 🪷 Công Đức ("dọn chung tính công đức luôn đi"), cùng cách chia (ledger kind 'pile'). "hốt bao nhiêu được bấy nhiêu"
// bỏ trần 30 🪷 / người / ngày, không vào trần 300; nguồn cung tự chặn vì cục do máy chủ sinh theo giờ thật (POOP_MAX / pet, ≤ MAX_PETS pet).
// "bỏ trần, trả theo số cục": 🪷 dọn chung = số cục của đám × coinC2 (👥2: 2 🪷 / cục) hoặc × coinC3 (👥3: 3 🪷 / cục), chia theo cú như cũ
// (≈ 1 🪷 / cục / người ở cả hai mức; đám nhiều người tổng nhiều hơn). Thay 6 / 12 🪷 mỗi ĐÁM (đám 1 cục từng ăn trọn 6: đường canh từng cục).
// (sổ 🪷 mới): dọn chung MỖI NGƯỜI góp (có cú) được 1 🪷 mỗi coinPer cục của đám (không chia, tối thiểu 1), trong trần R.poopDay / người / ngày (kiểm bằng SQL lúc ghi sổ).
// coinC2 / coinC3 (2 / 3 🪷 / cục chia theo cú) là bản CŨ, không còn dùng.
export const PILE = { h2: 3, h3: 8, per: 5, goal2: 100, goal3: 200, pts2: 5, pts3: 10, coinPer: 2, coinC2: 2, coinC3: 3, slack: 0.9, winMs: 30_000, tapPerSec: 20, maxMs: 30_000 };
// 💡 Aha trợ lý là +1 người ảo trong dọn chung (làn 3): chỉ khi người mượn tự gửi cờ aha:1 trong lượt 'pile' của mình; mỗi email tối đa winMs (5 phút + 30 s
// trễ gửi) kể từ lúc mượn (client báo ms, kẹp ≤ 5 phút), hết cửa sổ thì phải nghỉ gapMs mới mở cửa sổ mới (≈ "người khác đợi tới lượt"). Aha +1 duy nhất mỗi đám, không điểm / Công Đức.
export const AHA = { turnMs: 5 * 60_000, winMs: 5 * 60_000 + 30_000, gapMs: 5 * 60_000 };
/** Cờ Aha của người mượn còn hợp lệ không; mở cửa sổ mới nếu được (ghi d.ahaAt = mốc mượn). d = me.daily, ms = client báo đã mượn bao lâu. */
export function ahaOk(d, now, ms) {
  const s = d.ahaAt || 0;
  if (s && now - s <= AHA.winMs) return true;
  if (s && now - s < AHA.winMs + AHA.gapMs) return false;
  d.ahaAt = now - Math.max(0, Math.min(AHA.turnMs, Number.isInteger(ms) ? ms : AHA.turnMs));
  return now - d.ahaAt <= AHA.winMs;
}
export const needOf = (age) => (age < PILE.h2 * HOUR ? 0 : age <= PILE.h3 * HOUR ? 2 : 3);
// Van xả 48 giờ (thiết kế, chủ sản phẩm chọn phương án B 29/10): cục > 48 giờ THẬT chưa ai dọn thì tự tiêu. Tính trong advance như một mốc
// (cục già nhất + 48 giờ) nên đọc một lần hay nhiều chặng ra cùng số; GET /garden chỉ lọc (không ghi), lần ghi kế của pet (updPet trong batch
// sẵn có) lưu luôn danh sách đã xả. Không điểm, không 🪷, không ledger, không Lao công; không đụng care_at / streak / bỏ bê.
export const VENT_MS = 48 * HOUR, VENT_HOLD_MS = 60_000;
// không xả khi pet đang có trận dọn chung (còn người góp trong 30 s) và 60 s sau khi trận kết thúc → không đặt lại phần đã góp.
export function ventHold(p) {
  const pl = p.daily?.piles; if (!pl) return 0;
  const last = Math.max(0, ...[pl.g, pl.g2, pl.g3].filter(Boolean).flatMap((g) => Object.values(g.who || {}).map((v) => v.at || 0))); // g: bản cũ; g2 / g3: đám theo mức (thiết kế 11c)
  return Math.max(last ? last + 30_000 + VENT_HOLD_MS : 0, pl.endAt ? pl.endAt + VENT_HOLD_MS : 0);
}
function vent(p, at, hold = 0) {
  if (!p.poops.length || at < hold || at - Math.min(...p.poops) <= VENT_MS) return;
  p.poops = p.poops.filter((x) => at - x <= VENT_MS); p.poop = p.poops.length;
  if (!p.poop) p.poop_age = 0;
}
// Chia điểm theo tỉ lệ cú (làm tròn xuống), mỗi người có cú được ≥ 1 nếu đủ, phần dư cho người góp nhiều nhất. who: { email: taps } → { email: pts }.
export function splitPts(who, total) {
  const es = Object.keys(who).filter((e) => who[e] > 0), sum = es.reduce((a, e) => a + who[e], 0), out = {};
  if (!es.length) return out;
  let used = 0;
  for (const e of es) { out[e] = Math.floor((total * who[e]) / sum); used += out[e]; }
  const top = es.reduce((a, e) => (who[e] > who[a] ? e : a));
  out[top] += total - used; // phần dư cho người góp nhiều nhất
  for (const e of es) if (!out[e] && out[top] > 1) { out[e] = 1; out[top]--; } // ai có cú cũng ≥ 1 điểm (lấy từ người nhiều nhất)
  return out;
}
// (sổ 🪷 mới): cho ăn lần đầu trong ngày +20 🪷 (trước 30); CHƠI với pet không còn 🪷: vuốt / chải (stroke, strokeOther) coin 0
// trò riêng của loài (chó ném bóng, rắn lột da...) gameCoin 0. XP, Vui, Thân, lượt / ngày và cờ chăm giữ như cũ.
export const R = { // thưởng; cleanOwn / cleanHelp: Công Đức dọn lẻ theo số cục (thay cleanO cũ)
  feed: { coin: 20, xp: 15 }, clean: { coin: 15, xp: 10, max: 2, sach: 50 }, stroke: { coin: 0, xp: 5, max: 3, vui: 10, vuiMore: 3, than: 3 }, // từ lượt thành công thứ 4 chỉ Vui +3 (sửa 28/10)
  strokeOther: { coin: 0, xp: 2, max: 3, vui: 5, vuiMax: 15 }, help: { coin: 10, xp: 3, owners: 2, perWeek: 2 }, helpCoinMax: 20,
  game: { 1: { xp: 15, max: 2, vui: 25 }, 2: { xp: 20, max: 1, vui: 30, level: 3 } }, gameXpMax: 50, gameCoin: 0, // gameCoin: 0 = trò riêng không 🪷; > 0 thì bật lại 🪷 theo điểm, trần gameCap loài
  // Dọn lẻ (thay "dọn hết pet người khác +3 🪷, ≤ 3 pet / ngày trong trần 20"): pet mình +1 🪷 mỗi 4 cục, pet người khác +1 🪷 mỗi 3 cục
  // (không ăn trần 20 giúp chăm). Đếm cục < 3 giờ theo ngày VN ở me.daily, phần dư cộng dồn trong ngày, sang ngày về 0. Ledger kind 'clean_own' / 'clean_help'.
  // "point mà từ hốt phân thì ko tính trần, hốt bao nhiêu được bấy nhiêu": bỏ trần 8 / 12 🪷 / ngày và KHÔNG tính vào trần 300 / ngày
  // mỗi cục vẫn chỉ tính một lần (Worker xoá cục khỏi pets.poops trong cùng batch, ver chống ghi đè).
  // (sổ 🪷 mới): dọn lẻ 1 🪷 / 4 cục như nhau cho pet mình và pet người khác; trần 150 🪷 / người / ngày từ hốt phân (poopDay: dọn lẻ + dọn chung
  // sổ clean_own / clean_help / pile; thưởng top ngày Chiến thần nằm ngoài). Trần chăm coinDay 300 → 200 (quà lên cấp 50 nằm ngoài).
  cleanOwn: { per: 4 }, cleanHelp: { per: 4 }, poopDay: 150, coinDay: 200, xpCareDay: 120,
  // Chơi tự do: Vui +0,3 / chạm (3 / 10), trần +20 Vui / pet / ngày chung mọi người
  // 3 snack / pet / ngày (Vui +3, ưa thích ×2), ≥ 50 s giữa hai lần ghi của một người,
// tối đa 60 lần ghi play / người / ngày.
  // 🛁 Tắm: Sạch +20 (kẹp 100), tối đa 2 lần có thưởng / pet / ngày VN, Vui +3 mỗi lần trong trần +20 Vui / pet / ngày chung với chơi tự do
  // ≥ 10 s ở trong hồ (durMs máy khách chỉ để kiểm tối thiểu); chỉ chủ; không là chăm, không Công Đức / XP / Thân. Lần 3+ không ghi (≈ 40 dòng / ngày cả vườn).
  bath: { sach: 20, vui: 3, perDay: 2, minMs: 10_000 },
  // 🥛 Nước / 🌿 Cỏ ("làm nước"): thanh đầy = 100 − dropH × giờ thật từ lần cuối (ai cho cũng tính, mốc ở pets.daily.drinkAt / grazeAt
  // giữ qua ngày; chỉ nhận khi thanh < again (chủ sản phẩm chốt 60). dropH là đề xuất: nước 10 / giờ (uống lại sau 4 giờ), cỏ 6 / giờ (≈ 6 giờ 40).
  drink: { key: 'drinkAt', dropH: 10, again: 60 }, graze: { key: 'grazeAt', dropH: 6, again: 60 },
  play: { vuiMax: 20, tapNum: 3, tapDen: 10, gap: 50_000, snack: 3, snackVui: 3, perDay: 60 }, // perDay: tối đa 60 lần ghi play / người / ngày (≈ 360 dòng D1 khi một người spam cả ngày, F4d)
};
// Món ưa thích hôm nay của pet: máy chủ chọn tất định theo id pet + ngày; chỉ snack mới có Vui (×2), nước / cỏ chỉ là cảm giác ở máy.
export const FOODS = ['snack', 'water', 'grass'];
/** Thanh nước / cỏ (0..100) lúc `now` từ mốc lần cuối `at` (0 = chưa từng): 100 − dropH × giờ, kẹp 0..100. */
export const fillOf = (at, now, dropH) => (at ? Math.max(0, Math.min(100, 100 - (dropH * (now - at)) / 3_600_000)) : 0);
export const favFood = (petId, day) => FOODS[hashInt(`${petId}:${day}:fav`) % FOODS.length];
export const PRIO_HOURS = 72, OFFER_HOURS = 24, WILD_HOURS = 30 * 24; // 3 / 1 / 30 ngày làm việc tính bằng giờ tính
export const SULK_MS = 2 * HOUR, SWAP_WAIT_MS = 7 * DAY, PROTECT_SEEN_MS = 14 * DAY;
export const xpNeed = (level) => 150 + 25 * (level - 1);

const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
// Số giả ngẫu nhiên ổn định từ chuỗi (quà lên cấp, trần trò riêng của heo): cùng đầu vào luôn ra cùng số.
export function hashInt(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }

// ---------- Bốn thanh + phân theo giờ tính ----------
// Trả bản sao pet đã trôi tới `now`. Chia đoạn theo giờ đồng hồ tại mỗi mốc đổi tốc độ: đống phân mới (giờ thật, POOP), ruồi xuất hiện
// (đống cũ 12 giờ tính), mốc 48 giờ tính của Thân. Bốn thanh và tuổi đống vẫn trôi theo giờ tính; tính một lần hay nhiều chặng ra cùng số.
const poopOff = (p) => (hashInt(`${p.id}:poop`) % (POOP.offsetMaxMin + 1)) * 60_000;
// chủ sản phẩm sửa lần 3 (29/10): ngoài giờ 1 cục / 2 giờ; cuối tuần, ngày nghỉ cũng ị cả ngày (perHourOff; phương án B 1 / 3 giờ = 1 / 3).
// chủ sản phẩm sửa lần 5 (14/11: "phân sinh ra như nhau giống trong giờ làm việc, kể cả T7 CN và ngoài giờ"): perHourNight = perHourOff = perHourDay = 2 cục / giờ
// mọi giờ mọi ngày. Giữ cấu trúc hàm và dayFrom / dayTo để sau đổi lại chỉ cần sửa hằng số.
const poopRate = (t, hol) => { if (!isWorkDay(vnDay(t), hol)) return POOP.perHourOff; const h = Math.floor(((t + VN) % DAY) / HOUR); return h >= POOP.dayFrom && h < POOP.dayTo ? POOP.perHourDay : POOP.perHourNight; };
// Đi qua từng giờ (đã lệch off) từ t tới `until`: trả { t, acc } lúc acc chạm 1 (một cục mới) hoặc lúc tới `until`.
function poopWalk(t, acc, until, off, hol) {
  for (let i = 0; i < 24 * 60 && t < until; i++) {
    const r = poopRate(t - off, hol), next = Math.min(until, Math.floor((t - off) / HOUR) * HOUR + HOUR + off);
    if (r > 0) { const need = (1 - acc) / r * HOUR; if (t + need <= next + 1e-6) return { t: t + need, acc: 1 }; }
    acc += (r * (next - t)) / HOUR; t = next;
  }
  return { t: until, acc };
}
// Danh sách mốc giờ (ms) của các cục còn trên sân, khớp số `poop`. Hàng cũ chưa có thì dựng tất định: cách nhau 1 giờ, cục mới nhất ở upd_at.
export function poopTimes(p) {
  const a = Array.isArray(p.poops) ? p.poops.filter(Number.isFinite).slice(-POOP_MAX) : [];
  while (a.length > p.poop) a.shift();
  while (a.length < p.poop) a.unshift(Math.round((a[0] ?? p.upd_at + HOUR) - HOUR));
  return a;
}
// ---------- Event "Mưa phân" 29/10/2026 (chủ sản phẩm: "thả gấp 10 cục shit đồng đội random vào lúc 4h đến 4h30"; ----------
// 20 cục (chủ sản phẩm 16:01 "thành 20 thôi thay vì 30", trước 10) rơi ở mốc ngẫu nhiên tất định trong 16:00–16:30 giờ VN, rải lần lượt từng pet (danh sách id pet tạo trước 16:00, sắp xếp: mọi isolate ra cùng kết quả).
// Cục event là cục đồng đội ngay khi rơi: mốc giờ lùi về quá khứ (cục chẵn 3,5 giờ = cần 2 người, cục lẻ 8,5 giờ = cần 3 người), đuôi mốc % 1000 = 777 để máy khách vẽ to (cờ "big").
// Thả lúc advance(): cục có at trong (upd_at cũ, now] mới vào; ghi hàng pet thì upd_at ≥ at nên không thả lại; đã dọn thì mất hẳn. Gỡ sau 02/11.
export const MUA = { day: '2026-10-29', fromMin: 16 * 60, spanMin: 30, endMin: 20, n: 20, mark: 777, ages: [3.5 * HOUR, 8.5 * HOUR] };
export const muaFrom = () => dayStart(MUA.day) + MUA.fromMin * 60_000;
export function muaDrops(ids) {
  if (!ids?.length) return [];
  const from = muaFrom(), out = [], order = [...ids].sort((a, b) => hashInt(`mua:${MUA.day}:${a}`) - hashInt(`mua:${MUA.day}:${b}`) || (a < b ? -1 : 1)); // trộn tất định, rải đều: mỗi pet tối đa ceil(10 / số pet) cục
  for (let i = 0; i < MUA.n; i++) {
    let at = from + (hashInt(`mua:${MUA.day}:${i}:t`) % (MUA.spanMin * 60)) * 1000;
    // chủ sản phẩm 16:08 "giảm thời gian hiện đến 4h30 xuống 4h20": cục có mốc cũ < 16:20 giữ nguyên (đã thả thì trùng mốc, không thả lại); cục mốc cũ 16:20–16:30
    // (chưa rơi lúc đổi) dồn vào 16:15–16:20, mốc mới chưa từng tồn tại nên không trùng.
    const end = from + MUA.endMin * 60_000; if (at >= end) at = end - 5 * 60_000 + Math.floor((at - end) / 2000) * 1000;
    const ts = Math.floor((at - MUA.ages[i % 2]) / 1000) * 1000 + MUA.mark;
    out.push({ i, pet: order[i % order.length], at, ts });
  }
  return out;
}
export const isMuaTs = (t) => t % 1000 === MUA.mark && t > muaFrom() - 9 * HOUR && t < muaFrom() + HOUR;
function muaDrop(p, t0, now, drops) {
  const mine = drops.filter((d) => d.pet === p.id && d.at > t0 && d.at <= now && !p.poops.includes(d.ts));
  if (!mine.length) return;
  if (!p.poop) p.poop_age = 0;
  p.poops = [...p.poops, ...mine.map((d) => d.ts)].sort((x, y) => x - y);
  while (p.poops.length > POOP_MAX) { const k = p.poops.findLastIndex((x) => !isMuaTs(x)); p.poops.splice(k < 0 ? 0 : k, 1); } // đầy 16: bỏ cục thường mới nhất, giữ cục event
  p.poop = p.poops.length;
}
export function advance(pet, now, hol) {
  const p = { ...pet };
  const hold = ventHold(p);
  if (!(now > p.upd_at)) { if (p.poop) { p.poops = poopTimes(p); vent(p, now, hold); } return p; } // hàng cũ (code trước van xả) có thể còn cục > 48 giờ
  const sp = SPECIES[p.species], off = poopOff(p);
  if (p.poop_acc > 1) p.poop_acc = Math.min(0.99, p.poop_acc / POOP.oldEvery); // hàng cũ: poop_acc từng là giờ tính (0–8)
  p.poops = poopTimes(p); // mốc giờ từng cục (ị khắp sân: máy khách đặt cục tại chỗ pet đứng lúc đó; dọn theo mốc)
  let t = p.upd_at, hc = workHours(p.care_at, p.upd_at, hol);
  vent(p, t, hold); // hàng cũ có cục đã quá 48 giờ từ trước upd_at
  for (let i = 0; t < now && i < 1200; i++) { // 1200: mốc xả thêm ≤ 1 / cục, pet bỏ ~2 tháng vẫn tới now
    const flies = p.poop >= 3 || (p.poop > 0 && p.poop_age >= 12);
    let next = now, ev = null;
    if (p.poop < POOP_MAX) { const w = poopWalk(t, p.poop_acc, now, off, hol); if (w.acc >= 1 - 1e-9) { next = w.t; ev = 'poop'; } }
    if (!flies && p.poop > 0) { const tf = addWorkHours(t, 12 - p.poop_age, hol); if (tf < next) { next = tf; ev = null; } }
    if (hc < 48) { const th = addWorkHours(t, 48 - hc, hol); if (th < next) { next = th; ev = null; } }
    if (p.poops.length) { const tv = Math.max(Math.min(...p.poops) + VENT_MS + 1, hold); if (tv < next) { next = tv; ev = null; } } // van xả: cục già nhất tự tiêu
    next = Math.max(next, t + 1);
    const step = workHours(t, next, hol);
    p.no = clamp(p.no - (sp.no ?? 2) * step);
    p.sach = clamp(p.sach - (sp.sach + POOP.sachK * Math.min(POOP.sachMaxN, Math.max(0, p.poop - 3))) * step); // phân ra dày hơn nhịp cũ: chỉ trừ thêm từ cục thứ 4, tối đa +1 / giờ
    p.vui = clamp(p.vui - (sp.vui + (flies ? 0.5 : 0)) * step);
    if (hc >= 48) p.than = clamp(p.than - step);
    if (p.poop > 0) p.poop_age += step;
    if (p.poop < POOP_MAX) {
      if (ev === 'poop') { p.poop_acc = 0; if (p.poop === 0) p.poop_age = 0; p.poop++; p.poops.push(Math.round(next)); }
      else p.poop_acc = poopWalk(t, p.poop_acc, next, off, hol).acc;
    }
    hc += step; t = next;
    vent(p, t, hold);
  }
  vent(p, now, hold);
  if (hol?.mua?.length) muaDrop(p, pet.upd_at, now, hol.mua);
  p.upd_at = now;
  return p;
}
export const hasFlies = (p) => p.poop >= 3 || (p.poop > 0 && p.poop_age >= 12);
export const mood = (p) => { const a = (p.no + p.sach + p.vui) / 3; return a >= 60 ? 'vui' : a >= 30 ? 'thuong' : 'urru'; };

// ---------- Luật 24 giờ sau nhận nuôi (user chốt 27/10/2026) ----------
// Nhận nuôi xong mà FIRST_CARE_HOURS giờ tính chưa ai chăm (chủ hoặc người giúp, tức care_at không đổi) thì lên bảng và mở nhận ngay.
// Mốc nhận nuôi: created_at (nhận lần đầu, đổi pet) hoặc lần đổi chủ cuối trong owners_hist (nhận từ bảng).
// Ân hạn cho pet có trước luật: mốc tính sớm nhất từ FIRST_CARE_SINCE (00:00 28/10/2026, sau đợt deploy luật).
export const FIRST_CARE_HOURS = 24, FIRST_CARE_SINCE = dayStart('2026-10-28');
export function adoptedAt(pet) {
  let hist = pet.owners_hist;
  if (typeof hist === 'string') { try { hist = JSON.parse(hist); } catch { hist = []; } }
  const last = Array.isArray(hist) && hist.length ? hist[hist.length - 1].until || 0 : 0;
  return Math.max(pet.created_at || 0, last);
}
export function firstCareDue(pet, hol) {
  const a = adoptedAt(pet);
  if (!a || pet.care_at > a) return null;
  return addWorkHours(Math.max(a, FIRST_CARE_SINCE), FIRST_CARE_HOURS, hol);
}

// ---------- Bỏ bê, giận dỗi, bảng ----------
// k = số ngày làm việc liên tiếp chưa ai chăm có hiệu lực, tính cả hôm nay. Hết ngày làm việc thứ 5 thì lên bảng (00:00 ngày sau).
export function derive(pet, now, hol) {
  const today = vnDay(now), k = workDaysBetween(pet.care_day, today, hol), due = firstCareDue(pet, hol);
  let board = pet.status === 'board', board_at = pet.board_at, prio_until = pet.prio_until;
  if (!board) {
    const at = dayStart(addDays(nthWorkDayAfter(pet.care_day, 5, hol), 1));
    if (due !== null && now >= due && due < at) { board = true; board_at = prio_until = due; } // luật 24 giờ: mở nhận ngay, không ưu tiên chủ cũ
    else if (now >= at) { board = true; board_at = at; prio_until = addWorkHours(at, PRIO_HOURS, hol); }
  }
  const out = { k, angry: k >= 3, warn: k === 4, board, board_at: board ? board_at : null, prio_until: board ? prio_until : null };
  out.firstDue = !board && due !== null ? due : null;
  out.fast = board && due !== null && board_at === due; // lên bảng nhanh: mở nhận ngay, nhãn "chưa từng được chăm"
  out.open = board && now >= prio_until;
  out.wild = board && now >= addWorkHours(board_at, WILD_HOURS, hol);
  return out;
}

// Lượt hàng chờ: mô phỏng từ trạng thái đã lưu tới `now`. pets: pet trên bảng [{id, prio_until, offer_to, offer_until}]
// queue: [{email, joined_at}]. Quá lượt thì xuống cuối hàng (joined_at = lúc hết lượt), lượt chuyển người đầu hàng chưa giữ lượt.
export function simulateOffers(pets, queue, now, hol) {
  // avail: lúc pet sẵn sàng giao lượt mới (lúc mở nhận, hoặc lúc lượt trước hết hạn). Pet xếp theo thứ tự mở nhận.
  const ps = pets.map((p) => ({ ...p, avail: Math.max(p.prio_until, p.offer_until && !p.offer_to ? p.offer_until : 0) }))
    .sort((a, b) => a.prio_until - b.prio_until || (a.id < b.id ? -1 : 1));
  const q = queue.map((x) => ({ ...x }));
  let changed = false;
  for (let guard = 0; guard < 2000; guard++) {
    // sự kiện sớm nhất: hết lượt, hoặc pet mở nhận chưa có người giữ lượt (khi hàng chờ còn người chưa giữ lượt)
    let ev = null;
    for (const p of ps) {
      if (p.offer_to && p.offer_until <= now && (!ev || p.offer_until < ev.t)) ev = { t: p.offer_until, p, kind: 'expire' };
    }
    const holding = new Set(ps.filter((p) => p.offer_to).map((p) => p.offer_to));
    const free = q.filter((x) => !holding.has(x.email)).sort((a, b) => a.joined_at - b.joined_at || (a.email < b.email ? -1 : 1));
    if (free.length) for (const p of ps) {
      const t = Math.max(p.avail, free[0].joined_at); // người vào hàng sau lúc pet mở nhận thì lượt tính từ lúc vào hàng
      if (!p.offer_to && t <= now && (!ev || t < ev.t)) ev = { t, p, kind: 'assign' };
    }
    if (!ev) break;
    changed = true;
    if (ev.kind === 'expire') {
      const who = q.find((x) => x.email === ev.p.offer_to);
      if (who) who.joined_at = ev.t; // xuống cuối hàng
      ev.p.offer_to = null; ev.p.avail = ev.t; ev.p.offer_until = null;
    } else {
      ev.p.offer_to = free[0].email; ev.p.offer_until = addWorkHours(ev.t, OFFER_HOURS, hol);
    }
  }
  return { pets: ps, queue: q, changed };
}

// ---------- XP và cấp ----------
// Cộng XP vào pet (bản sao đã có), trả danh sách cấp vừa đạt (mỗi cấp một quà 50..150 Công Đức).
export function addXp(p, xp) {
  const ups = [];
  p.xp += xp;
  while (p.level < MAX_LEVEL && p.xp >= xpNeed(p.level)) { p.xp -= xpNeed(p.level); p.level++; ups.push(p.level); }
  return ups; // ở cấp 15 XP tích thành XP dư
}
export const levelGift = (petId, level) => 50; // cố định 50 🪷 (trước ngẫu nhiên 50–150), ngoài trần chăm 200; giữ chữ ký để nơi gọi không đổi

// ---------- Streak ----------
// Gọi khi pet của chủ hôm nay đủ "cho ăn" + "việc khác". Trả { bonus } (Công Đức thưởng streak) hoặc null nếu không tính.
export function evalStreak(owner, now, hol) {
  const today = vnDay(now);
  if (!isWorkDay(today, hol) || owner.streak_day === today) return null;
  if (owner.streak_day) {
    let missed = workDaysBetween(owner.streak_day, today, hol) - 1; // ngày làm việc lỡ giữa hai lần (không tính hôm nay)
    while (missed > 0 && owner.freeze > 0) { owner.freeze--; missed--; }
    if (missed > 0) owner.streak = 0;
  }
  owner.streak++;
  owner.streak_day = today;
  owner.streak_best = Math.max(owner.streak_best, owner.streak);
  if (owner.streak % 7 === 0) owner.freeze = Math.min(2, owner.freeze + 1);
  return { bonus: Math.min(10 * owner.streak, 70) }; // 10 × chuỗi, tối đa 70 (trước min(10 + 5 × chuỗi, 100))
}

// ---------- Ô vườn ----------
// players: mọi hàng đang giữ ô. Trả { plot, take } : ô cấp cho người mới và (nếu phải thu hồi) email người bị thu hồi; null nếu vườn đầy.
// petPlots: ô đang có pet nằm (kể cả pet trên bảng của người đã rời team): không cấp, không thu hồi.
export function choosePlot(players, me, now, roster, petPlots = new Set()) {
  const used = new Set([...players.filter((x) => x.plot).map((x) => x.plot), ...petPlots]);
  for (let i = 1; i <= PLOTS; i++) if (!used.has(i)) return { plot: i, take: null };
  const gone = (x) => !!(x.left_at || (roster && !roster.has(x.email)));
  const cand = players.filter((x) => x.plot && x.email !== me && !x.pet_id && !petPlots.has(x.plot) && !(x.swap_after > now) && (gone(x) || !(x.seen_at > now - PROTECT_SEEN_MS)));
  cand.sort((a, b) => (gone(b) - gone(a)) || (gone(a) ? (a.left_at ?? 0) - (b.left_at ?? 0) : a.seen_at - b.seen_at) || (a.plot_at ?? 0) - (b.plot_at ?? 0));
  return cand.length ? { plot: cand[0].plot, take: cand[0].email } : null;
}

// ---------- Tên pet ----------
// BUG-002: NFC; bỏ ký tự điều khiển / định dạng (bidi, zero-width, BOM…; giữ ZWJ cho emoji ghép), ký tự riêng / chưa gán
// dấu kết hợp theo capMarks (tiếng Thái cần nguyên âm + thanh; dấu Ả Rập chồng lên chữ Thái "๖ۣۜ" thì bỏ) để không xếp chồng dấu kiểu "๖ۣۜ". Tiếng Việt sau NFC là chữ dựng sẵn nên không mất dấu.
// Bỏ chữ lấp Hangul / Braille trống, ZWJ không nằm giữa hai emoji; phải có ≥ 1 chữ / số / emoji. Chỉ áp khi đặt / đổi tên; tên cũ trong D1 giữ nguyên (client lọc lúc hiển thị).
const MARK_SCRIPTS = 'Thai|Lao|Khmer|Myanmar|Devanagari|Bengali|Gurmukhi|Gujarati|Tamil|Telugu|Kannada|Malayalam|Sinhala|Arabic|Hebrew|Tibetan'.split('|').map((n) => new RegExp(`\\p{Script=${n}}`, 'u'));
const sameScript = (a, b) => MARK_SCRIPTS.some((r) => r.test(a) && r.test(b));
// Sau mỗi chữ: dấu chung (Script=Inherited, vd Zalgo) tối đa 1; dấu cùng hệ chữ (Thái, Ấn, Ả Rập…) tối đa 2; dấu khác hệ chữ bỏ; FE0F / keycap giữ.
const capMarks = (t) => { let base = '', k = 0; return t.replace(/\p{M}|[^]/gu, (c) => { if (!/\p{M}/u.test(c)) { base = c; k = 0; return c; } if (c === '\ufe0f' || c === '\u20e3') return c; const inh = /\p{Script=Inherited}/u.test(c); if (!inh && !sameScript(base, c)) return ''; return ++k <= (inh ? 1 : 2) ? c : ''; }); };
export function cleanName(s) {
  const n = capMarks(String(s ?? '').normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}]/gu, (c) => (c === '\u200d' || /[\u{e0020}-\u{e007f}]/u.test(c) ? c : ''))) // giữ ZWJ + ký tự tag của cờ 🏴󠁧󠁢󠁥󠁮󠁧󠁿
    .replace(/[\u{e0020}-\u{e007f}]+/gu, (t, i, all) => (all.codePointAt(i - 2) === 0x1f3f4 && t.endsWith('\u{e007f}') ? t : '')) // tag chỉ giữ sau 🏴 và kết thúc E007F (bảo mật: chống tên trông trùng)
    .replace(/[\ufe0f\u20e3]/gu, (c, i, all) => (/^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|[0-9#*\ufe0f])$/u.test([...all.slice(Math.max(0, i - 2), i)].pop() || '') ? c : '')) // FE0F / keycap chỉ ngay sau emoji / màu da / 0–9 # * (bảo mật: xét đúng 1 ký tự trước, 🏳️‍🌈 giữ FE0F)
    .replace(/[\u115f\u1160\u3164\uffa0\u2800]/gu, '') // chữ lấp Hangul, Braille trống: trông như khoảng trống
    .replace(/\u200d/gu, (z, i, all) => (/\p{Extended_Pictographic}[\ufe0f\p{Emoji_Modifier}]*$/u.test(all.slice(Math.max(0, i - 16), i)) && /^\p{Extended_Pictographic}/u.test(all.slice(i + 1, i + 3)) ? z : '')) // ZWJ chỉ giữ giữa hai emoji; chỉ xét 16 / 2 đơn vị quanh (bảo mật: thân 16 KB độc không quá trần CPU)
    .replace(/\s+/g, ' ').trim();
  return n.length >= 1 && [...n].length <= 20 && /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(n) ? n : null; // phải có ít nhất 1 chữ / số / emoji thấy được
}
