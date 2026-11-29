// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Phần thuần của Gym có giáo án: ngày giờ VN, bốc giáo án theo ngày, streak / đóng băng /
// điểm thể lực, chuỗi avatar.gym. Dùng chung: convex/gym.js (máy chủ, nguồn sự thật cho streak) và src/gym/state.js (máy khách: giáo án, thanh ⚡).
// Không đọc / ghi gì, không phụ thuộc Convex hay DOM, nên chạy thẳng bằng node để kiểm (scripts/check-gym.mjs).

const DAY = 86400e3, VN = 7 * 3600e3;
// Số ngày tính từ 01/01/1970 theo giờ VN (UTC+7 cố định). Ngày 0 là thứ Năm.
export const vnDay = (ms) => Math.floor((ms + VN) / DAY);
export const dayStr = (d) => new Date(d * DAY).toISOString().slice(0, 10); // 'YYYY-MM-DD'
export const dayOfStr = (s) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) ? Math.floor(Date.parse(s + 'T00:00:00Z') / DAY) : NaN);
export const dow = (d) => (d + 4) % 7; // 0 = Chủ nhật, 1 = thứ Hai … 6 = thứ Bảy
export const isWorkday = (d) => dow(d) >= 1 && dow(d) <= 5; // streak tính T2–T6
export const isLegDay = (d) => dow(d) === 2 || dow(d) === 5; // 🦵 Leg Day: thứ Ba, thứ Sáu
export const weekOf = (d) => Math.floor((d + 3) / 7); // tuần bắt đầu thứ Hai

// ---- Giáo án ngày (cả văn phòng cùng giáo án) ----
// Thứ tự loại cố định = thứ tự hiện trên thẻ; dạng `variant` 0..2 = thứ tự dòng trong bảng của thiết kế.
// 7 loại, 🥊 boxing là trạm cố định mỗi ngày; yoga tách thành game riêng (thảm yoga chỉ tập thả lỏng, không phải trạm).
export const TYPES = ['box', 'run', 'bike', 'row', 'lift', 'legs', 'swim'];
export const GROUPS = { cardio: ['run', 'bike', 'row'], strength: ['lift', 'legs'], fixed: ['box'], water: ['swim'] };
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const variantOf = (d, type) => (d + TYPES.indexOf(type)) % 3; // (sốNgày + hệSốLoại) mod 3
export function planOf(d) {
  if (isLegDay(d)) {
    // Leg Day (T3, T6): 🦵 Chân · Chạy địa hình (run dạng 1) · Leo đèo (bike dạng 1) · Bơi ếch (swim dạng 1) · 🥊 Boxing.
    return { day: d, legDay: true, stations: [{ type: 'legs', variant: variantOf(d, 'legs') }, { type: 'run', variant: 1 }, { type: 'bike', variant: 1 }, { type: 'swim', variant: 1 }, { type: 'box', variant: variantOf(d, 'box') }] };
  }
  // Ngày thường: 🥊 boxing + ≥ 1 cardio + ≥ 1 sức mạnh, 2 trạm còn lại bốc trong phần còn lại (gồm bơi). Cả văn phòng cùng hạt giống ngày.
  const r = rng(Math.imul(d, 2654435761) ^ 0x9e3779b9);
  const chosen = new Set(['box', pick(r, GROUPS.cardio), pick(r, GROUPS.strength)]);
  while (chosen.size < 5) chosen.add(pick(r, TYPES.filter((t) => !chosen.has(t))));
  return { day: d, legDay: false, stations: TYPES.filter((t) => chosen.has(t)).map((type) => ({ type, variant: variantOf(d, type) })) };
}

// ---- Thân hình, danh hiệu ----
export const FIT_MAX = 40, FREEZE_MAX = 2;
export const TIER_AT = [0, 5, 12, 22, 35]; // điểm thể lực vào nấc 0..4
export const TIER_NAMES = ['Khởi động', 'Săn chắc', 'Khoẻ khoắn', 'Vận động viên', 'Huyền thoại'];
export const tierOf = (fit) => { let t = 0; for (let i = 1; i < TIER_AT.length; i++) if (fit >= TIER_AT[i]) t = i; return t; };
export const STREAK_AT = [0, 5, 10, 20, 40]; // bậc danh hiệu streak 1..4
export const streakTierOf = (s) => { let t = 0; for (let i = 1; i < STREAK_AT.length; i++) if (s >= STREAK_AT[i]) t = i; return t; };
export const TRACKS = ['m', 'b', 'd']; // m 💪 Đô con · b 🏃 Săn chắc (mặc định gợi ý) · d 🧘 Dẻo dai
export const GYM_RE = /^[mbd][0-4][0-4][01][01]$/;
// avatar.gym = <hướng><nấc người khác thấy 0–4><bậc streak 0–4><tuần trọn vẹn 0/1><Leg Day 0/1>. "Giữ dáng như cũ" thì nấc ghi 0.
export const gymStr = ({ track = 'b', tier = 0, streakTier = 0, weekFull = false, legDay = false }) => `${TRACKS.includes(track) ? track : 'b'}${tier | 0}${streakTier | 0}${weekFull ? 1 : 0}${legDay ? 1 : 0}`;
export function parseGym(s) {
  if (typeof s !== 'string' || !GYM_RE.test(s)) return null;
  return { track: s[0], tier: +s[1], streakTier: +s[2], weekFull: s[3] === '1', legDay: s[4] === '1' };
}

// ---- Checkin: áp một "ngày tập" (thanh ≥ 60 %) lên dòng scores game 'gym' ----
// row: { day, streak, fit, freeze, score } (dòng cũ hoặc null). today = vnDay(Date.now()) do MÁY CHỦ tính. prevFull: ngày checkin trước đạt 100 %.
// Trả { already } nếu hôm nay đã checkin; không thì trạng thái mới + frozen (các ngày làm việc đã dùng đóng băng) + broke (streak về 0).
// Luật: ngày làm việc bỏ dùng ❄️ nếu còn, hết ❄️ thì streak về 0 và điểm thể lực −1; mỗi thứ Hai +1 ❄️ (tối đa 2)
// ngày tập +1 streak, +1 điểm; T7 / CN tập thêm +1 ❄️; prevFull +1 điểm (thưởng 100 % của ngày trước). Điểm sàn 0, trần 40.
export const GAP_MAX = 400; // vắng lâu hơn thì chỉ xét 400 ngày gần nhất (đủ để điểm về 0)
export function applyCheckin(row, today, { prevFull = false } = {}) {
  if (row && row.day === today) return { already: true };
  let streak = row?.streak ?? 0, fit = row?.fit ?? 0, freeze = row?.freeze ?? 1, broke = false; // người mới: tặng sẵn 1 ❄️
  const frozen = [];
  if (row && Number.isFinite(row.day) && row.day < today) {
    if (prevFull) fit += 1;
    for (let d = Math.max(row.day + 1, today - GAP_MAX); d <= today; d++) {
      if (dow(d) === 1) freeze = Math.min(FREEZE_MAX, freeze + 1);
      if (d === today || !isWorkday(d)) continue;
      if (freeze > 0) { freeze--; frozen.push(d); } else { if (streak) broke = true; streak = 0; fit -= 1; }
      fit = Math.max(0, fit);
    }
  } else if (row && Number.isFinite(row.day) && row.day > today) {
    return { already: true }; // đồng hồ máy chủ không lùi; phòng hờ dòng hỏng: không ghi
  }
  streak += 1; fit += 1;
  if (!isWorkday(today)) freeze = Math.min(FREEZE_MAX, freeze + 1);
  fit = Math.max(0, Math.min(FIT_MAX, fit));
  return { already: false, day: today, streak, fit, freeze, best: Math.max(row?.score ?? 0, streak), frozen, broke };
}
// Trạng thái "nhìn thấy" mà không ghi (thẻ gym): streak đã đứt nếu bỏ ngày làm việc quá số ❄️ đang có.
export function viewStreak(row, today) {
  if (!row || !Number.isFinite(row.day)) return { streak: 0, freeze: 1, fit: 0 };
  let streak = row.streak ?? 0, freeze = row.freeze ?? 0, fit = row.fit ?? 0;
  for (let d = Math.max(row.day + 1, today - GAP_MAX); d < today; d++) {
    if (dow(d) === 1) freeze = Math.min(FREEZE_MAX, freeze + 1);
    if (!isWorkday(d)) continue;
    if (freeze > 0) freeze--; else { streak = 0; fit = Math.max(0, fit - 1); }
  }
  if (row.day < today && dow(today) === 1) freeze = Math.min(FREEZE_MAX, freeze + 1);
  return { streak, freeze, fit };
}

// ---- Boss chung (thiết kế gym): cả văn phòng chung MỘT thanh máu, một dòng gymBoss mỗi đợt (convex/gym.js bossHit / bossGet) ----
// HAI BỘ LUẬT theo mốc BOSS_V2_AT ("lên luôn, nhưng bắt đầu từ lần sau"; mốc đặt MỘT chỗ ở đây, máy khách + Convex dùng chung)
// · TRƯỚC mốc (luật cũ 02/11): Boss tuần, khoá = tuần VN weekOf(vnDay) (~2 966), thức thứ Sáu 8:00 VN → hết Chủ nhật, máu 300 (env GYM_BOSS_MAX 50–5 000),
//   🥊 Hạ Boss ≥ 10 cú, gục + danh hiệu tới hết Chủ nhật.
// · TỪ mốc (luật mới 06/11, "yếu nhách, máu gấp 30 lần"): xuất hiện mỗi THỨ BA và THỨ SÁU, cả ngày giờ VN (00:00 – 23:59); khoá đợt = ngày VN của T3 / T6
// gần nhất (~20 402, không trùng khoá tuần); mỗi đợt Boss mới đủ máu BOSS_MAX (9 000 từ 06/11; **4 000 từ 13/11**, chủ sản phẩm: lượt nhảy Audition gửi tối đa 100 cú; env RIÊNG GYM_BOSS_MAX2 50–50 000 đè hằng này nếu có đặt
//   GYM_BOSS_MAX cũ không đè), máu không dồn. Dòng đợt ĐÃ TẠO giữ `max` / `hp` đã lưu (bossApply / bossView dùng row.max): đổi hằng chỉ áp từ đợt mới kế tiếp;
//   🥊 Hạ Boss ≥ 100 cú; gục + danh hiệu giữ tới khi đợt sau xuất hiện (hạ T3 → hết T5; hạ T6 → hết T2).
// Luật của MỘT dòng suy từ khoá của nó (week < BOSS_KEY_SPLIT = tuần cũ). Sát thương mỗi lượt = số cú boxing v5 (ô đúng 1, ô đè 2, SPACE 3; engines/box4.js q.shared),
// hai bộ luật giống nhau; trần BOSS_N_MAX = mức tối đa thật của một lượt 10 vòng (3 × 7 + 4 × 10 + 3 × 12 = 97, scripts/check-gym-boss.mjs); ghi ≤ 1 lần / lượt.
export const BOSS_V2_AT = Date.UTC(2026, 10, 9, 17); // thứ Ba 10/11/2026 00:00 giờ VN — đổi mốc ở đây (và spec gymBoss)
export const BOSS_V2_DAY = vnDay(BOSS_V2_AT);
export const isBossV2 = (now) => now >= BOSS_V2_AT;
export const BOSS_MAX = 4000, BOSS_MAX_OLD = 300, BOSS_N_MAX = 100, BOSS_GAP = 20_000, BOSS_KO_N = 100, BOSS_KO_N_OLD = 10, BOSS_WAKE_H = 8, BOSS_KEY_SPLIT = 10000;
export const BOSS_DAYS = [2, 5]; // luật mới: thứ Ba, thứ Sáu
export const BOSS_TITLES = { crown: { icon: '👑', label: 'Trùm Boss' }, last: { icon: '⚡', label: 'Cú Chốt' }, ko: { icon: '🥊', label: 'Hạ Boss' } };
export const isBossDay = (d) => BOSS_DAYS.includes(dow(d)) && d >= BOSS_V2_DAY;
// Khoá đợt luật mới: ngày VN của lần Boss xuất hiện gần nhất ≤ ngày d.
export const bossKeyOf = (d) => { for (let i = 0; i < 7; i++) if (isBossDay(d - i)) return d - i; return d; };
export const bossKey = (now) => (isBossV2(now) ? bossKeyOf(vnDay(now)) : weekOf(vnDay(now)));
export const bossWeek = bossKey; // tên cũ, giữ cho chỗ còn gọi
export const isV2Key = (k) => k >= BOSS_KEY_SPLIT;
export const bossKoOf = (k) => (isV2Key(k) ? BOSS_KO_N : BOSS_KO_N_OLD);
// Ngày Boss (luật mới) xuất hiện kế tiếp sau ngày d (chữ "lần tới: thứ Sáu"); trước mốc trả ngày mốc trở đi.
export const bossNextDay = (d) => { for (let i = 1; i <= 14; i++) if (isBossDay(d + i)) return d + i; return d + 1; };
// Boss thức (nhận cú) lúc `now` (ms, đồng hồ máy chủ).
export function bossAwake(now) {
  const d = vnDay(now);
  if (isBossV2(now)) return isBossDay(d);
  const w = dow(d); return w === 6 || w === 0 || (w === 5 && (now + VN) % DAY >= BOSS_WAKE_H * 3600e3);
}
// Chữ lịch dùng chung (boss.js, theme.js): đúng theo thời điểm, trước mốc ghi lịch cũ + báo trước luật mới.
const DOW_VI = ['Chủ nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy'];
export const BOSS_V2_DM = dayStr(BOSS_V2_DAY).slice(5).split('-').reverse().map(Number).join('/'); // '10/11'
export const BOSS_V2_NOTE = `Từ thứ Ba ${BOSS_V2_DM}: Boss xuất hiện thứ 3 và thứ 6, máu ×30`;
export const bossSchedText = (now) => (isBossV2(now) ? 'Boss xuất hiện thứ 3 và thứ 6 (cả ngày)' : 'Boss tuần thức thứ Sáu 8:00 → hết Chủ nhật');
// Lần thức kế tiếp (khi đang ngủ / gục): luật cũ "thứ Sáu 8:00" / "8:00 sáng nay" nếu thứ Sáu đó còn trước mốc; không thì ngày T3 / T6 luật mới.
export function bossNextText(now) {
  const d = vnDay(now);
  if (!isBossV2(now)) { const fri = d + ((5 - dow(d) + 7) % 7); if (fri < BOSS_V2_DAY && !(fri === d && (now + VN) % DAY >= BOSS_WAKE_H * 3600e3)) return fri === d ? '8:00 sáng nay' : 'thứ Sáu 8:00'; }
  const n = bossNextDay(d); return n === BOSS_V2_DAY && !isBossV2(now) ? `thứ Ba ${BOSS_V2_DM}` : n === d + 1 ? `${DOW_VI[dow(n)]} (ngày mai)` : DOW_VI[dow(n)];
}
// Máu dòng mới (tạo lười ở cú đầu tiên, không cron), máy chủ đọc env; máy khách không gửi. v2 = luật mới (env GYM_BOSS_MAX2), không thì luật cũ (GYM_BOSS_MAX).
export const bossMaxOf = (env, v2 = false) => { const n = Number(env); return v2 ? (Number.isInteger(n) && n >= 50 && n <= 50000 ? n : BOSS_MAX) : (Number.isInteger(n) && n >= 50 && n <= 5000 ? n : BOSS_MAX_OLD); };
export const bossMaxFor = (now, envOld, envNew) => (isBossV2(now) ? bossMaxOf(envNew, true) : bossMaxOf(envOld, false));
export const newBossRow = (week, max = isV2Key(week) ? BOSS_MAX : BOSS_MAX_OLD) => ({ week, max, hp: max, dmg: [] });
const RUN_RE = /^[A-Za-z0-9_-]{6,40}$/;
// Áp một lượt đánh lên dòng đợt (row null = chưa ai đánh). Thuần: không đọc / ghi gì; convex/gym.js bossHit gọi trong MỘT mutation rồi ghi `row` nếu có.
// who = { email (từ requireUser), name }. Trả { ok, reason?, dup?, got, row (null = không ghi), waitMs? }.
// Thứ tự luật: n nguyên 1..BOSS_N_MAX · runId hợp lệ · runId trùng lượt cuối của người đó → trả kết quả cũ, không trừ máu lần hai (máy gửi lại vì lỗi mạng)
// · Boss đang thức · hp > 0 · cách lượt trước của người đó ≥ BOSS_GAP · cộng min(n, hp) · hp về 0 thì ghi killedAt + killer ngay trong lần ghi này (cú dư bỏ).
export function bossApply(row, who, { n, runId, now, max = bossMaxFor(now), week = bossKey(now) }) {
  if (!Number.isInteger(n) || n < 1 || n > BOSS_N_MAX) return { ok: false, reason: 'badN', got: 0, row: null };
  if (typeof runId !== 'string' || !RUN_RE.test(runId)) return { ok: false, reason: 'badRun', got: 0, row: null };
  if (!who?.email) return { ok: false, reason: 'noUser', got: 0, row: null };
  const cur = row && row.week === week ? row : null, list = cur?.dmg || [], i = list.findIndex((d) => d.email === who.email), mine = i >= 0 ? list[i] : null;
  if (mine && mine.run === runId) return { ok: true, dup: true, got: mine.g ?? 0, row: null };
  if (!bossAwake(now)) return { ok: false, reason: 'asleep', got: 0, row: null };
  if (cur && cur.hp <= 0) return { ok: false, reason: 'dead', got: 0, row: null };
  if (mine && now - mine.at < BOSS_GAP) return { ok: false, reason: 'wait', waitMs: BOSS_GAP - (now - mine.at), got: 0, row: null };
  const base = cur || newBossRow(week, max), got = Math.min(n, base.hp), hp = base.hp - got;
  const ent = { email: who.email, name: String(who.name || '').slice(0, 64), n: (mine?.n || 0) + got, at: now, run: runId, g: got };
  const dmg = i >= 0 ? list.map((d, j) => (j === i ? ent : d)) : [...list, ent];
  const next = { ...base, hp, dmg, ...(hp <= 0 ? { killedAt: now, killer: ent.name } : {}) };
  return { ok: true, got, killed: hp <= 0, row: next };
}
// Danh hiệu đợt (chỉ khi Boss đã gục; giữ tới khi khoá đổi: luật cũ hết Chủ nhật, luật mới tới đợt sau). 🥊 theo luật của khoá dòng (10 / 100 cú). Trả mảng khoá của MỘT người.
// 👑 crown: góp nhiều nhất (bằng nhau: ai đạt mức đó trước, `at` nhỏ hơn) · ⚡ last: lượt hạ Boss (at === killedAt) · 🥊 ko: góp ≥ BOSS_KO_N cú.
function crownOf(row) { let b = null; for (const d of row.dmg || []) if (!b || d.n > b.n || (d.n === b.n && d.at < b.at)) b = d; return b; }
export function bossTitlesOf(row, email) {
  if (!row?.killedAt || !email) return [];
  const d = (row.dmg || []).find((x) => x.email === email); if (!d) return [];
  const out = [];
  if (crownOf(row) === d) out.push('crown');
  if (d.at === row.killedAt) out.push('last');
  if (d.n >= bossKoOf(row.week)) out.push('ko');
  return out;
}
// Bản trả cho máy khách (bossGet / bossHit): KHÔNG email, KHÔNG _id, KHÔNG runId. list xếp theo số cú giảm dần; t = khoá danh hiệu (khi đã gục).
// my = lượt của người đang xem (hạng, số cú, ms phải chờ trước lượt sau). awake: máy chủ tính theo giờ VN.
export function bossView(row, email, now, max = bossMaxFor(now)) {
  const week = bossKey(now), cur = row && row.week === week ? row : null, list = [...(cur?.dmg || [])].sort((a, b) => b.n - a.n || a.at - b.at);
  const mi = list.findIndex((d) => d.email === email), mine = mi >= 0 ? list[mi] : null;
  return {
    week, awake: bossAwake(now), max: cur?.max ?? max, hp: cur ? cur.hp : max, killedAt: cur?.killedAt ?? null, killer: cur?.killer ?? null,
    list: list.map((d) => ({ name: d.name, n: d.n, at: d.at, t: bossTitlesOf(cur, d.email) })),
    my: mine ? { n: mine.n, rank: mi + 1, waitMs: Math.max(0, BOSS_GAP - (now - mine.at)) } : { n: 0, rank: 0, waitMs: 0 },
  };
}
