// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🌾 Nông Trại Vui Vẻ: luật tất định dùng chung máy khách (vẽ) và Worker pet (tính thật). Thiết kế
//. Hàm thuần, không DOM, không đọc giờ máy: mọi mốc thời gian truyền vào (ms).
// Một luống (đối tượng gọn, lưu JSON trong farm_plots.beds):
//   o 1 = ô đã mở (mua / miễn phí) · s đất: 0 tốt, 2 chai (sau cây chết, phải cày), 3 đã cày đang nghỉ / chờ bón lót · ru hết nghỉ (ms)
//   c cây (id CROPS) · p mốc gieo (hoặc mốc bắt đầu lứa sau) · g giờ đã lớn tới mốc t · t mốc đã tính · w ẩm tới · f bón (×1,25) tới
//   fed số lần bón trong đời cây · d ms khô lúc đang lớn · r mốc chín (null khi chưa) · k lứa (dâu tây) · b mốc bắt sâu · x mốc héo trái mùa
export const HOUR = 3_600_000, DAY = 86_400_000, VN = 7 * HOUR;
// 🤖 Win chỉ thu luống chín sau BIN_HARVEST_DELAY kể từ mốc chín: 15 phút đầu bạn bè vẫn thấy chín và thu hộ được; dùng chung Worker (robotRun) và máy người xem (binview).
export const BIN_HARVEST_DELAY = 15 * 60_000;
// 🤖 Win bắt sâu / tưới sau BIN_AID_DELAY: sâu nở (gb) hoặc đất khô (w) thì 15 phút đầu để chủ / bạn bè làm (bạn bè +1 🪷), qua 15 phút Win mới làm.
export const BIN_AID_DELAY = 15 * 60_000;

// ---------- Bảng cây ----------
// điểm-lãi = làm tròn(8 × (giờ ÷ 2)^0,774); lãi 🪷 = làm tròn(PROFIT_MULT × điểm-lãi ÷ 8) (≥ 1; đã duyệt ×3 ngày 12/11; hạt 🪷 = làm tròn lên(giờ ÷ 4); bán = hạt + lãi; điểm gốc = XP = làm tròn(1,5 × điểm-lãi).
export const profitPts = (h) => Math.round(8 * (h / 2) ** 0.774);
export const PROFIT_MULT = 3; // hệ số lãi 🪷 (chỉ 🪷; điểm / XP / xếp hạng không đổi). Cân lại kinh tế chỉ sửa chỗ này.
export const profitLotus = (h) => Math.max(1, Math.round((PROFIT_MULT * profitPts(h)) / 8));
export const seedLotus = (h) => Math.ceil(h / 4);
export const basePts = (h) => Math.round(1.5 * profitPts(h));
const C = (name, emoji, h, season, col, extra = {}) => ({ name, emoji, h, season, col, seed: seedLotus(h), sell: seedLotus(h) + profitLotus(h), pts: basePts(h), ...extra });
// col: màu quả / cây chín để vẽ (instanced). tall: cây cao, chỉ trồng hàng sau. regrow: số lứa (dâu tây 3).
export const CROPS = {
  raumuong: C('Rau muống', '🥬', 2, 'all', '#5fae3e'),
  hanhla: C('Hành lá', '🧅', 3, 'all', '#7cc65a'),
  carot: C('Cà rốt Đà Lạt', '🥕', 4, 'dong', '#f08a24'),
  suhao: C('Su hào', '🟢', 6, 'dong', '#9bd870'),
  caibap: C('Cải bắp', '🥬', 8, 'dong', '#b9dd8e'),
  suplo: C('Súp lơ', '🥦', 10, 'dong', '#f6f0dc'),
  camsanh: C('Cam sành', '🍊', 12, 'dong', '#e8a02c', { tall: 1 }),
  quyt: C('Quýt hồng Lai Vung', '🍊', 14, 'dong', '#f07a1e', { tall: 1 }),
  dautay: C('Dâu tây Đà Lạt', '🍓', 16, 'dong', '#e3323f', { regrow: 3 }),
  dauhalan: C('Đậu Hà Lan', '🫛', 5, 'xuan', '#7fc45a'),
  cucvang: C('Cúc vàng', '🌼', 7, 'xuan', '#ffd84a'),
  otchuong: C('Ớt chuông', '🫑', 9, 'xuan', '#e94b3c'),
  cachua: C('Cà chua', '🍅', 11, 'xuan', '#e3402f'),
  chanhday: C('Chanh dây', '🍋', 13, 'xuan', '#8a4fa0', { tall: 1 }),
  man: C('Mận hậu Mộc Châu', '🍑', 15, 'xuan', '#a83a5a', { tall: 1 }),
  duahau: C('Dưa hấu Tết', '🍉', 16, 'xuan', '#3f8f3a'),
  duachuot: C('Dưa chuột', '🥒', 4, 'ha', '#5aa040'),
  ngo: C('Ngô', '🌽', 6, 'ha', '#f2c640', { tall: 1 }),
  dua: C('Dứa mật', '🍍', 8, 'ha', '#e0b12e'),
  nhan: C('Nhãn lồng Hưng Yên', '🟤', 12, 'ha', '#c49a5a', { tall: 1 }),
  thanhlong: C('Thanh long', '🐉', 14, 'ha', '#e0457b', { tall: 1 }),
  duaxiem: C('Dừa xiêm', '🥥', 16, 'ha', '#7a9a3a', { tall: 1 }),
  taomeo: C('Táo mèo', '🍎', 5, 'thu', '#c8352f'),
  khoailang: C('Khoai lang', '🍠', 7, 'thu', '#a0522d'),
  lua: C('Lúa', '🌾', 9, 'thu', '#e6c45a'),
  le: C('Lê', '🍐', 11, 'thu', '#d4d45a', { tall: 1 }),
  bingo: C('Bí ngô', '🎃', 13, 'thu', '#f08a24'),
  hatde: C('Hạt dẻ Trùng Khánh', '🌰', 15, 'thu', '#7a4a2a', { tall: 1 }),
  hong: C('Hồng', '🟠', 16, 'thu', '#f07a1e', { tall: 1 }),
};
// Quả hiếm rơi khi thu (máy chủ quay đúng một lần trong batch thu). Không có hạt, chỉ bán chợ.
export const RARE = { cavang: { name: 'Cà rốt vàng', emoji: '🥕✨', sell: 15, p: 0.03 } };
// Chợ làng chỉ mua nông sản trong danh sách trắng: cây bảng 5.1 + quả hiếm. Không mua lại hạt, phân.
export const SELLABLE = new Set([...Object.keys(CROPS), ...Object.keys(RARE)]);
// 🌟 Cây Công Đức: hạt 'cd<N>' nhận ở mốc quà Cấp N (5…50), cây thu N × 100 🪷.
// KHÔNG nằm trong CROPS / SELLABLE / chợ / quà khởi nghiệp: chỉ gieo từ kho (s:cd<N>), không mua, không bán, không tặng. Chín 12 giờ mọi mốc, mọi mùa; không cần nước, không héo, không chết.
// Sâu: 50 % / ngày (cây thường 15 %), có sâu thì lớn ×0,5 (tối đa 24 giờ nếu bỏ mặc). Chủ thu 100 % 🪷, 0 XP / điểm / nông sản; bạn hái giùm 20 % / chủ 80 %; ra thêm 1 hạt 5 % (máy chủ quay lúc thu).
export const LV_GIFTS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50], LV_MAX = 50;
export const MERIT_H = 12, MERIT_PEST_P = 50, MERIT_PEST_SPEED = 0.5, MERIT_EXTRA_P = 0.05, MERIT_PAY = 100, MERIT_PICK = 0.2;
export const MERIT = Object.fromEntries(LV_GIFTS.map((n) => [`cd${n}`, { name: 'Cây Công Đức', emoji: '🌟', h: MERIT_H, season: 'all', col: '#ffd84a', tall: 1, merit: 1, lv: n, pay: n * MERIT_PAY }]));
export const isMerit = (id) => Object.hasOwn(MERIT, id || '');
// Thông tin vẽ một cây trên luống (cây thường hoặc Cây Công Đức): mọi chỗ vẽ / nhãn dùng hàm này thay vì CROPS[b.c] (CROPS không có cd*).
export const plantOf = (id) => CROPS[id] || MERIT[id] || null;
export const meritPick = (pay) => Math.round(pay * MERIT_PICK); // phần người hái giùm (N × 20); chủ = pay − phần này (tổng không đổi)
export const itemSellPrice = (id) => CROPS[id]?.sell ?? RARE[id]?.sell ?? 0; // 🪷 / 1 phần = 10 trái (1 luống khoẻ = 10 trái; dữ liệu kho: 1 đơn vị = 1 trái, trước gọi là lạng)

// ---------- Hằng số luật ----------
export const R = {
  wetMs: 18 * HOUR, // ẩm sau mỗi lần tưới
  fertMs: 24 * HOUR, offSpeed: 0.5, witherMs: 7 * DAY, // f = phân còn tác dụng tới (chỉ để tính ★ 'có bón' khi gieo sau bón lót; KHÔNG còn ×1,25); trái mùa ×0,5; trái mùa quá 7 ngày chưa chín thì héo
  seasonOn: false, // 🍂 công tắc luật trái mùa ("tạm thời chưa áp dụng"): false = cây đang lớn coi như luôn đúng mùa (không ×0,5 offSpeed, không héo trái mùa witherMs); bật lại = true. Chợ / gieo vẫn chỉ hạt đúng mùa (cropInSeason).
  pestP: 15, pestSpeed: 2 / 3, // sâu khi cây đang lớn: 15 % / luống / ngày, tốc độ lớn còn 2/3 (thời gian chín còn lại × 1,5); sâu chỉ hết khi chủ / bạn bè bắt hoặc Win (sau 15 phút). Bỏ pet Vui ≥ 40 tự bắt lúc 12:00
  boostMin: 10, boostGapMs: HOUR, // tưới / bón tăng tốc: mỗi lần −10 phút thời gian chín còn lại, mỗi luống 1 lần / giờ cho mỗi việc
  fresh: 4 * HOUR, wilt: 8 * HOUR, dead: 12 * HOUR, // độ tươi sau chín (tính từ mốc chín): 0–4 giờ TƯƠI 100 % · 4–8 giờ HÉO 50 % · 8–12 giờ DẬP 30 % · từ 12 giờ THỐI = HƯ (0, không thu); bỏ sâu sau chín
  restMs: HOUR, restDeadMs: 2 * HOUR, plowCost: 1, fertCost: 3, // cày bừa 1 🪷; cuốc lại đất sau cây HƯ: đất nghỉ 2 giờ (đất chai chỉ sinh ra từ cây hư nên mọi lần cày hiện dùng restDeadMs), restMs 1 giờ giữ cho cày thường; bón 1 luống = 3 phân pet (kể cả bón lót)
  starMult: [1, 1, 1.2, 1.5], wetShare: 0.8, // ★ theo số tiêu chí đạt (0–1 / 2 / 3); "tưới đều" = ẩm ≥ 80 % thời gian lớn
  dayCap: 1500, // trần điểm thu / người / ngày (đưa lại 1.500, thiết kế qua-len-cap 2.1 / 6.1d)
  pickMin: 0, pickShare: 0.2, pickShareWilt: 0.1, // thu hoạch hộ (hái giùm): không còn trần luống (bỏ trần 20 luống / người / ngày; đã bỏ trần theo ruộng)
  robotHours: 12, robotPrice: 120, robotMaxMs: 3 * DAY, robotRate: 1, // rô-bốt: chỉ thuê 12 giờ = 120 🪷 (bỏ 1/2/3 ngày 60/110/150), nối tiếp được, trần 3 ngày còn lại: thu 100 % điểm (trước 0,9)
  dungPer: 1, dungDay: 10, // dọn 1 cục phân ở Vườn Pet = +1 phân pet ('poop', bán được), ≤ 10 cục / ngày
  poopSellPer: 4, poopBuyPrice: 1, poopSellDay: 100, // bán phân cho chợ 4 phân = 1 🪷 (trước 3) (phần dư giữ lại); chợ bán lại 1 🪷 / phân từ kho chung (3 phân = 3 🪷); ≤ 100 phân bán / người / ngày (env FARM_POOP_SELL_DAY_MAX)
  holdWorkH: 48, freeCells: 0b1110111, cells: 16, // giữ ruộng 48 giờ làm việc; 6 ô miễn phí 3 × 2 góc trước (ô 0,1,2,4,5,6 của lưới 4 × 4)
  abandonMs: 45 * DAY, leaveWaitMs: 7 * DAY, // ruộng bỏ hoang 45 ngày; trả ruộng chờ 7 ngày
  gift: { 's:raumuong': 4, 's:caibap': 2, fert: 3 }, // quà khởi nghiệp (gameflow 1.4; không tặng 🪷, thiết kế 8b.1)
  canSize: 3, // bình tưới gỗ 3 luống (chỉ lưu ở máy, gameflow 2b.1)
};
// Phần người hái giùm: thu hộ được NGAY khi chín; TƯƠI (0–4 giờ sau chín) người hái 20 % / chủ 80 %; HÉO / DẬP (4–12 giờ) 10 % / 90 % trên phần còn lại; HƯ thì không hái được.
export const pickShareOf = (age) => (age > R.fresh ? R.pickShareWilt : R.pickShare);
// Hái giùm = hái trộm nông sản thật (thiết kế qua-len-cap): người hái round(q × tỉ lệ) trái (lạng = trái), chủ phần còn lại; tổng luôn = q.
export const pickSplit = (q, age) => { const mine = Math.round(q * pickShareOf(age)); return { mine, own: q - mine }; };
export const LINES = ['Thấy để lâu quá không ai lấy nên tui lấy giùm 😇', 'Chín muồi rồi, để sâu ăn uổng lắm', 'Tui hái giùm thôi, không có ý gì đâu nha', 'Ăn thử một trái coi ngọt không… à không, tui cất kho cho rồi', 'Deadline thu hoạch là hôm qua đó nha', 'Làm giùm mà, nhớ mời trà sữa'];

// ---------- Giá ô đất (bảo mật 9.5 số 2): ô thứ n (7…16) = làm tròn(base × mult^(n − 7)); env kẹp, sai thì 100 / 1,8 ----------
export function cellCfg(env = {}) {
  const b = Number(env.FARM_CELL_BASE), m = Number(env.FARM_CELL_MULT);
  return { base: Number.isFinite(b) && b >= 50 && b <= 1000 ? b : 100, mult: Number.isFinite(m) && m >= 1.2 && m <= 3 ? m : 1.8 };
}
export const cellPrice = (n, cfg = { base: 100, mult: 1.8 }, off = 0) => Math.max(1, Math.round(Math.round(cfg.base * cfg.mult ** (n - 7)) * (1 - Math.min(0.5, Math.max(0, off || 0)))));
export const popcount = (m) => { let n = 0; for (let x = m >>> 0; x; x &= x - 1) n++; return n; };
export const isOpen = (cells, i) => !!((cells >>> i) & 1);

// ---------- Cấp: XP cần để lên từ cấp L ----------
// (qua-len-cap 2.1): cấp 1–9 giữ nguyên; 10–19 1.300; 20–29 1.600; 30–39 1.900; 40+ 2.400 (cấp 10 → 50 tổng 72.000 XP, mốc cuối thiết kế là cấp 50; từ 50 trở lên vẫn 2.400).
export const xpStep = (L) => (L <= 1 ? 300 : L < 5 ? 700 : L < 10 ? 1200 : L < 20 ? 1300 : L < 30 ? 1600 : L < 40 ? 1900 : 2400);
// Cấp tối đa LV_MAX (50, thiết kế qua-len-cap 2.1): thanh XP đầy, "Cấp 50 · tối đa"; XP vẫn cộng cho xếp hạng. Kẹp ở cả Worker lẫn máy (bảo mật d).
export function levelOf(xp) { let L = 1, need = 0; for (; L < LV_MAX; L++) { const s = xpStep(L); if (xp < need + s) break; need += s; } const s = xpStep(L); return L >= LV_MAX ? { lv: LV_MAX, into: s, need: s, max: true } : { lv: L, into: xp - need, need: s }; }
// XP tích luỹ cần để đạt cấp N (mốc quà): tính từ xpStep nên đổi đường cấp chỉ sửa xpStep.
export const lvXp = (N) => { let s = 0; for (let L = 1; L < N; L++) s += xpStep(L); return s; };
export const lvBit = (N) => 1 << (N / 5 - 1); // bit 0 = Cấp 5 … bit 9 = Cấp 50 (farm_users.lvg)
export const lvGiftN = (N) => (N === LV_MAX ? 2 : 1); // số Hạt Công Đức mỗi mốc (mốc 50 cho 2 hạt)
// Mốc nhận được mà chưa nhận (chấm đỏ HUD): theo XP và bitmask lvg.
export const lvGiftsReady = (xp, lvg) => LV_GIFTS.filter((N) => xp >= lvXp(N) && !((lvg >>> 0) & lvBit(N)));

// ---------- Mùa theo lịch VN ----------
const vnDate = (ms) => new Date(ms + VN);
export const vnDay = (ms) => vnDate(ms).toISOString().slice(0, 10);
const SEASON_OF_MONTH = ['dong', 'xuan', 'xuan', 'xuan', 'ha', 'ha', 'ha', 'thu', 'thu', 'thu', 'dong', 'dong']; // tháng 1 … 12
export const SEASONS = { xuan: { name: 'Xuân', emoji: '🌸' }, ha: { name: 'Hạ', emoji: '☀️' }, thu: { name: 'Thu', emoji: '🍂' }, dong: { name: 'Đông', emoji: '❄️' } };
export const seasonOf = (ms) => SEASON_OF_MONTH[vnDate(ms).getUTCMonth()];
// Mốc 00:00 VN ngày 1 của mùa kế tiếp (tháng 2 / 5 / 8 / 11).
export function seasonEnd(ms) {
  const d = vnDate(ms), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
  const next = m < 2 ? [y, 2] : m < 5 ? [y, 5] : m < 8 ? [y, 8] : m < 11 ? [y, 11] : [y + 1, 2];
  return Date.UTC(next[0], next[1] - 1, 1) - VN;
}
// Kỳ mùa 's2026-dong' (tháng 1 thuộc mùa Đông năm trước).
export const seasonKey = (ms) => { const d = vnDate(ms), m = d.getUTCMonth() + 1; return `s${m === 1 ? d.getUTCFullYear() - 1 : d.getUTCFullYear()}-${SEASON_OF_MONTH[m - 1]}`; };
// Kỳ tuần: thứ Sáu 07:00 → thứ Năm 21:00 VN (cùng mốc chốt top 3: thứ Năm 14:00 UTC). Khoá 'w<ngày chốt>'.
export function weekClose(ms) { // mốc chốt (thứ Năm 14:00 UTC) đầu tiên ≥ ms
  const d = new Date(ms); let c = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 14) + ((4 - d.getUTCDay() + 7) % 7) * DAY;
  if (c < ms) c += 7 * DAY;
  return c;
}
export const weekKey = (ms) => `w${vnDay(weekClose(ms))}`;
export const cropInSeason = (id, ms) => !!CROPS[id] && (CROPS[id].season === 'all' || CROPS[id].season === seasonOf(ms));

// ---------- Luống: lớn theo giờ ẩm ----------
export const emptyBed = (open = 0) => ({ o: open ? 1 : 0, s: 0, ru: 0, c: null, p: 0, g: 0, t: 0, w: 0, f: 0, fed: 0, d: 0, r: null, k: 0, b: 0, x: 0, wa: 0, fa: 0, bm: 0 }); // wa / fa: mốc tưới / bón tăng tốc gần nhất (giờ chờ riêng từng luống), bm: tổng phút đã giảm
export const needH = (b) => (MERIT[b.c] ? MERIT_H : (CROPS[b.c]?.h || 1) * (b.k > 0 ? 0.5 : 1)); // lứa sau dâu tây: 50 % thời gian
// rob: [từ, tới] khoảng thuê rô-bốt (đất luôn ẩm). Trả bản sao đã tính tới `to` (không sửa b).
// 💧 Win giữ ẩm trong giờ thuê: Win tưới ở x0 = max(w + BIN_AID_DELAY, bắt đầu thuê), rồi cứ hết ẩm 18 giờ + 15 phút khô lại tưới (chỉ mốc tưới < hết thuê).
// Trả { wet, next } tại a: wet = đang ẩm nhờ Win (chưa kể a < w của chính luống), next = mốc trạng thái đổi (Infinity nếu không đổi nữa). Dùng chung settle / stageOf / tưới giùm.
export function winWet(b, a, rob) {
  if (!rob) return { wet: false, next: Infinity };
  const x0 = Math.max((b.w || 0) + BIN_AID_DELAY, rob[0]), P = R.wetMs + BIN_AID_DELAY;
  if (x0 >= rob[1]) return { wet: false, next: Infinity };
  if (a < x0) return { wet: false, next: x0 };
  let k = Math.floor((a - x0) / P); const kMax = Math.ceil((rob[1] - x0) / P) - 1; if (k > kMax) k = kMax;
  const x = x0 + k * P;
  if (a < x + R.wetMs) return { wet: true, next: x + R.wetMs };
  return { wet: false, next: k < kMax ? x + P : Infinity };
}
export function settle(b0, to, rob = null, noPest = false) { // noPest: dự báo giờ chín, không tính sâu tương lai
  if (MERIT[b0.c]) return meritStage(b0, to, noPest); // 🌟 Cây Công Đức: luật riêng, không đọc CROPS
  const b = { ...b0 };
  if (!b.c || b.r != null || b.x || !(to > b.t)) return b;
  const crop = CROPS[b.c], need = needH(b), seasonal = R.seasonOn && crop.season !== 'all'; // seasonOn false: không ×0,5, không héo trái mùa
  const E = seasonal ? seasonEnd(b.p) : Infinity, witherAt = E + R.witherMs;
  let a = b.t; const t0 = b.t;
  const stop = Math.min(to, witherAt);
  for (let guard = 0; a < stop && guard < 400; guard++) {
    // 🐛 sâu khi đang lớn: mỗi ngày VN mỗi luống 15 % (hash tất định theo luống + ngày), mốc là một giờ ngẫu nhiên trong ngày
    const D = dayStartVN(a), on = pestOnset(b, D);
    if (!noPest && !b.gb && on != null && on >= t0 && on <= a && on > (b.gc || 0) && on >= b.p) b.gb = on;
    const cut = [stop, D + DAY];
    if (!noPest && on != null && on > a) cut.push(on);
    if (b.w > a) cut.push(b.w);
    const ww = a < b.w ? null : winWet(b, a, rob); if (ww && ww.next > a) cut.push(ww.next); // Win tưới sau 15 phút khô
    if (seasonal && E > a) cut.push(E);
    const e = Math.min(...cut);
    const wet = a < b.w || !!ww?.wet;
    const speed = (seasonal && a >= E ? R.offSpeed : 1) * (b.gb ? R.pestSpeed : 1);
    if (wet) {
      const dh = ((e - a) / HOUR) * speed;
      if (b.g + dh >= need - 1e-9) { b.r = Math.round(a + ((need - b.g) / speed) * HOUR); b.g = need; break; }
      b.g += dh;
    } else b.d += e - a;
    a = e;
  }
  if (b.r != null) b.gb = 0; // chín rồi: sâu khi lớn hết tác dụng (sâu sau khi chín)
  if (b.r == null && seasonal && to >= witherAt) b.x = witherAt; // trái mùa quá 7 ngày chưa chín: héo
  b.t = to;
  return b;
}
// 🌟 Cây Công Đức: lớn theo giờ thật, không ẩm / mùa / héo; sâu dùng lại pestOnset (ngưỡng MERIT_PEST_P), có sâu lớn ×MERIT_PEST_SPEED
// sâu chỉ hết khi chủ / bạn bè bắt (bỏ pet Vui ≥ 40 tự bắt). Chín khi tiến độ đủ 12 giờ ⇒ thực tế 12 giờ + phần sâu kéo dài (≤ 24 giờ). Không bao giờ chết. Trả bản sao đã tính tới `to`.
export function meritStage(b0, to, noPest = false) {
  const b = { ...b0 };
  if (!b.c || b.r != null || !(to > b.t)) return b;
  const t0 = b.t; let a = b.t;
  for (let guard = 0; a < to && guard < 400; guard++) {
    const D = dayStartVN(a), on = pestOnset(b, D);
    if (!noPest && !b.gb && on != null && on >= t0 && on <= a && on > (b.gc || 0) && on >= b.p) b.gb = on;
    const cut = [to, D + DAY];
    if (!noPest && on != null && on > a) cut.push(on);
    const e = Math.min(...cut), speed = b.gb ? MERIT_PEST_SPEED : 1, dh = ((e - a) / HOUR) * speed;
    if (b.g + dh >= MERIT_H - 1e-9) { b.r = Math.round(a + ((MERIT_H - b.g) / speed) * HOUR); b.g = MERIT_H; break; }
    b.g += dh; a = e;
  }
  if (b.r != null) b.gb = 0;
  b.t = to;
  return b;
}
// ---------- Sâu khi cây đang lớn ----------
const fnv = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export const dayStartVN = (ms) => Math.floor((ms + VN) / DAY) * DAY - VN;
// Mốc sâu xuất hiện trong ngày D (00:00 VN) của luống (khoá sd = ruộng × 16 + luống, gieo lúc p), hoặc null nếu hôm đó không sâu.
export function pestOnset(b, D) {
  const h = fnv(`${b.sd ?? 0}:${b.p}:${D}`);
  return h % 100 < (MERIT[b.c] ? MERIT_PEST_P : R.pestP) ? D + (fnv(`${h}:t`) % DAY) : null;
}
// Bắt sâu khi đang lớn: bỏ hệ số, tiến độ đã lớn giữ nguyên.
export function catchPest(b0, t, rob = null) { const b = settle(b0, t, rob); if (!b.gb || b.r != null) return null; return { ...b, gb: 0, gc: t }; }
// Tưới / bón tăng tốc: cây ĐANG LỚN (chưa chín, chưa héo) và đã hết giờ chờ của việc đó ⇒ lớn thêm 10 phút (tới mức chín thì chín ngay, không âm).
// kind 'water' | 'fert'; trả { b (đã settle tới t), boosted, wait (ms còn chờ, 0 nếu không chờ) }. Dùng chung Worker (tính thật) và máy (hiện nút).
export function boostOf(b0, t, kind, rob = null) {
  const b = settle(b0, t, rob), key = kind === 'water' ? 'wa' : 'fa';
  if (!b.c || b.r != null || b.x || MERIT[b.c]) return { b, boosted: false, wait: 0 }; // Cây Công Đức: không tưới / bón tăng tốc
  const wait = Math.max(0, (b[key] || 0) + R.boostGapMs - t);
  if (wait > 0) return { b, boosted: false, wait };
  const need = needH(b), add = R.boostMin / 60;
  const nb = { ...b, [key]: t, bm: (b.bm || 0) + R.boostMin };
  if (b.g + add >= need - 1e-9) { nb.g = need; nb.r = t; } else nb.g = b.g + add;
  return { b: nb, boosted: true, wait: 0 };
}
// Tuổi tính hạn thu = thời gian từ mốc chín (bỏ sâu sau chín: không còn giữ bậc nhờ bắt sâu; trường b cũ bỏ qua).
export function ageOf(b, t) { return b.r == null || t < b.r ? -1 : t - b.r; }
// Phần còn lại (sản lượng, điểm) theo tuổi: tươi ≤ 4 giờ 100 % · héo ≤ 8 giờ 50 % · dập < 12 giờ 30 % · từ 12 giờ hư 0.
export const keepOf = (age) => (age < 0 ? 0 : age <= R.fresh ? 1 : age <= R.wilt ? 0.5 : age < R.dead ? 0.3 : 0);
// Giai đoạn sau chín theo tuổi: 'ripe' tươi · 'wilt' héo · 'mush' dập · 'dead' thối / hư (một tên). Dùng chung stageOf / Worker.
export const ripeStage = (age) => (age <= R.fresh ? 'ripe' : age <= R.wilt ? 'wilt' : age < R.dead ? 'mush' : 'dead');
// Luống cây thường đã chết thật (héo trái mùa x, hoặc HƯ từ 12 giờ sau chín): dọn → đất chai → cuốc lại đất (nghỉ restDeadMs). b đã settle tới t.
export const isDead = (b, t) => !!b.c && !MERIT[b.c] && (!!b.x || (b.r != null && ageOf(b, t) >= R.dead));
// Giai đoạn để vẽ / nhãn. rob: khoảng rô-bốt.
// Bảng luống của mình: có hiện nút 💧 Tưới nước không. Có cây chưa chết và (đất khô, hoặc vừa gieo chưa tưới lần nào).
// Bình hết nước KHÔNG ẩn nút (bấm thì đi múc giếng rồi tưới) — trước đây ẩn nên luống khô chỉ còn nút Dọn dẹp.
// Bong bóng rê chuột một dòng: theo giai đoạn HIỆN TẠI; không ghi "ẩm còn" hay giờ chín tuyệt đối.
// Đang lớn: "chín sau 03:20" (+ "🌵 khô" / "🐛 sâu"); tươi (0–4 giờ): "chín · héo trong 03:20"; héo (4–8 giờ): "🍂 héo · còn 50% · dập trong …"; dập (8–12 giờ): "🥴 dập · còn 30% · hư trong …"; hư: "đã hư 🥀".
// Ruộng người khác thêm việc giúp được: "🧺 Hái giùm · lấy 20% (2 trái)" (tươi) / "lấy 10%" (héo / dập; phần 0 trái thì không ghi số) / "dọn giùm +1 🪷" (hư).
export const lotusText = (n) => Number(n || 0).toLocaleString('vi-VN');
export function bedTip(s, t, mine = true) {
  const st = s.st, pct = (k) => `${Math.round(k * 100)}%`;
  const take = () => { const m = s.b?.c ? pickSplit(harvestOf(s.b, t).q, s.age).mine : 0; return ` · 🧺 Hái giùm · lấy ${pct(pickShareOf(s.age))}${m ? ` (${trai(m)})` : ''}`; };
  if (s.merit) { // 🌟 Cây Công Đức (thiết kế 3.2): "🌟 Cây Công Đức 1.500 🪷 · chín sau 05:20" / "🪷 1.500 · thu ngay"
    if (st === 'ripe') return `🪷 ${lotusText(s.merit)} · ${mine ? 'thu ngay' : `🧺 Hái giùm 20% (+${lotusText(meritPick(s.merit))} 🪷)`}`;
    return [`${lotusText(s.merit)} 🪷 · chín sau ${durText((s.eta || t) - t)}`, s.pest ? '🐛 có sâu · chín chậm một nửa' : ''].filter(Boolean).join(' · ');
  }
  if (st === 'seed' || st === 'sprout' || st === 'grow') return [s.eta ? `chín sau ${durText(s.eta - t)}` : 'cần nước để lớn', s.wet ? '' : '🌵 khô', s.pest ? '🐛 sâu' : ''].filter(Boolean).join(' · ');
  if (st === 'ripe') return `chín · héo trong ${durText(R.fresh - s.age)}${mine ? '' : take()}`;
  if (st === 'wilt') return `🍂 héo · còn ${pct(s.keep)} · dập trong ${durText(R.wilt - s.age)}${mine ? '' : take()}`;
  if (st === 'mush') return `🥴 dập · còn ${pct(s.keep)} · hư trong ${durText(R.dead - s.age)}${mine ? '' : take()}`;
  if (st === 'dead') return `đã hư 🥀${mine ? ' · dọn đi' : ' · dọn giùm +1 🪷'}`;
  return '';
}
// 💩 Phân pet: hai món trong kho — 'poop' = tự dọn ở Vườn Pet (bán được), 'fert' = quà khởi nghiệp, mua ở chợ, phân chuồng cũ 1:1 (chỉ bón, KHÔNG bán).
// Bón lấy 'fert' trước rồi tới 'poop'.
export const poopHave = (inv) => (Number(inv?.fert) || 0) + (Number(inv?.poop) || 0);
export function waterShown(b, s) { return !!b?.c && !MERIT[b.c] && s.st !== 'dead' && s.st !== 'locked' && (!s.wet || (['seed', 'sprout', 'grow'].includes(s.st) && !b.wa)); }
export function stageOf(b0, t, rob = null) {
  if (!b0.o) return { st: 'locked' };
  if (!b0.c) return { st: b0.s === 2 ? 'hard' : b0.s === 3 ? (t < b0.ru ? 'rest' : 'needfert') : 'empty', restLeft: b0.s === 3 ? Math.max(0, b0.ru - t) : 0, wet: t < b0.w, b: b0 }; // b: luống trống còn ẩm vẫn đọc được mốc ẩm b.w
  if (MERIT[b0.c]) { // 🌟 Cây Công Đức: luôn "ẩm" (không cần nước), chín rồi đứng đó tới khi có người thu (không héo / chết)
    const b = meritStage(b0, t), pay = MERIT[b0.c].pay;
    if (b.r == null) { const pct = b.g / MERIT_H; return { st: pct < 0.1 ? 'seed' : pct < 0.3 ? 'sprout' : 'grow', pct, eta: meritStage(b, t + 3 * DAY, true).r, b, wet: true, pest: !!b.gb, merit: pay }; }
    return { st: 'ripe', age: Math.max(0, t - b.r), keep: 1, b, wet: true, pct: 1, merit: pay };
  }
  const b = settle(b0, t, rob);
  const wet = t < b.w || winWet(b, t, rob).wet;
  if (b.x) return { st: 'dead', b, wet, why: 'trai-mua' };
  if (b.r == null) {
    const pct = b.g / needH(b), eta = settle(b, t + 60 * DAY, rob, true).r; // có sâu: thời gian chín còn lại × 1,5 (nếu vẫn ẩm) // mốc chín nếu không ai tưới thêm (null: hết ẩm trước khi chín)
    return { st: pct < 0.1 ? 'seed' : pct < 0.4 ? 'sprout' : 'grow', pct, eta, b, wet, pest: !!b.gb }; // có sâu: eta đã × 1,5 phần còn lại
  }
  const age = ageOf(b, t);
  const st = ripeStage(age);
  return { st, age, keep: keepOf(age), b, wet, pct: 1 };
}
// ★ lúc thu: tưới đều (khô ≤ 20 % thời gian lớn) · có bón · thu đúng lúc (trong 4 giờ TƯƠI sau khi chín, R.fresh; rút từ 8 giờ; không tính rô-bốt).
export function starsOf(b, t, robot = false) {
  const span = Math.max(1, b.r - b.p), even = b.d <= (1 - R.wetShare) * span, fed = b.fed > 0, onTime = !robot && t - b.r <= R.fresh;
  const n = (even ? 1 : 0) + (fed ? 1 : 0) + (onTime ? 1 : 0);
  return { n, even, fed, onTime, mult: R.starMult[n] };
}
// Kết quả thu một luống đã settle tới t: điểm (= XP), sản lượng (trái, trước gọi lạng; 10 trái = 1 phần), ★. robot: 100 % điểm (trước 90 %), không ★ đúng lúc.
export function harvestOf(b, t, robot = false) {
  if (MERIT[b.c]) return { keep: 1, stars: { n: 0, even: false, fed: false, onTime: false, mult: 1 }, pts: 0, q: 0, merit: MERIT[b.c].pay }; // không đi đường này (rẽ nhánh trước), chỉ phòng sập
  const crop = CROPS[b.c], keep = keepOf(ageOf(b, t)), lua = b.k > 0 ? 0.5 : 1, s = starsOf(b, t, robot);
  return { keep, stars: s, pts: Math.round(crop.pts * lua * s.mult * keep * (robot ? R.robotRate : 1)), q: Math.round(10 * keep * lua) };
}
// Sau khi thu: dâu tây còn lứa thì mọc lại (lứa sau 50 % thời gian, 50 % sản lượng), không thì luống trống (đất vẫn tốt).
export function afterHarvest(b, t) {
  const crop = CROPS[b.c];
  if (crop?.regrow && b.k + 1 < crop.regrow) return { ...b, k: b.k + 1, p: t, g: 0, t, r: null, d: 0, fed: t < b.f ? 1 : 0, b: 0, wa: 0, fa: 0, bm: 0, gb: 0, gc: 0 };
  return { ...emptyBed(1), w: b.w, f: b.f, sd: b.sd };
}
// Dạng gọn trong tóm tắt công khai (farm_plots.summary, GET /farm/map): chỉ trường cần để vẽ (bỏ d, fed). Ô chưa mở = 0.
export const compactBed = (b) => (b.o ? [b.s, b.ru, b.c, b.p, Math.round(b.g * 10000) / 10000, b.t, b.w, b.f, b.r, b.k, b.b, b.x, b.wa || 0, b.fa || 0, b.gb || 0, b.gc || 0, 0, b.sd || 0] : 0); // ô 16 (pc: pet bắt sâu, bỏ 15/11) luôn 0, giữ chỗ để định dạng không lệch
export const expandBed = (a) => (a ? { o: 1, s: a[0], ru: a[1], c: a[2], p: a[3], g: a[4], t: a[5], w: a[6], f: a[7], r: a[8], k: a[9], b: a[10], x: a[11], wa: a[12] || 0, fa: a[13] || 0, gb: a[14] || 0, gc: a[15] || 0, sd: a[17] || 0, fed: 0, d: 0 } : emptyBed(0)); // wa / fa: giờ chờ tăng tốc (tưới hộ sau này dùng chung)
export const plantBed = (b, c, t, sd = b.sd) => ({ ...b, c, p: t, g: 0, t, r: null, d: 0, fed: t < b.f ? 1 : 0, k: 0, b: 0, x: 0, wa: 0, fa: 0, bm: 0, gb: 0, gc: 0, sd: sd ?? 0 }); // cây mới: giờ chờ tăng tốc tính lại từ đầu

// Chữ giờ ngắn "16:40 hôm nay" / "02:10 mai" / "thứ Bảy 10:00".
const WD = ['Chủ nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy'];
export function clockText(ms, now) {
  const d = vnDate(ms), hm = d.toISOString().slice(11, 16), dd = Math.round((Date.parse(vnDay(ms)) - Date.parse(vnDay(now))) / DAY);
  return dd === 0 ? `${hm} hôm nay` : dd === 1 ? `${hm} mai` : `${WD[d.getUTCDay()]} ${hm}`;
}
// Thời gian còn lại dạng giờ:phút hai chữ số ("03:20", "00:45", không "3g20" / "45 ph").
export const durText = (ms) => { const m = Math.max(0, Math.round(ms / 60_000)); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
// nông sản gọi bằng TRÁI (bỏ kg / lạng). Dữ liệu không đổi: kho `c:<cây>` đếm trái (trước gọi lạng), 10 trái = 1 phần (đơn vị bán ở Chợ), 1 luống khoẻ = 10 trái.
export const trai = (n) => `${n} trái`;
export const kg = trai; // tên cũ, giữ cho chỗ gọi khác
// Hộp tin chủ ruộng, dòng hái giùm (farm_inbox 'pick'; hái trộm nông sản thật): q != null là dòng mới, gộp mỗi loại cây một dòng
// (n = phần người hái lấy, q − n = chủ còn, beds = số luống); q null là dòng cũ (mỗi luống một dòng, n = cả luống về kho chủ) in kiểu cũ.
export const pickEvent = () => ({ beds: 0, kg: 0, took: 0, left: 0, steal: 0, pts: 0, crops: [] });
export function pickAdd(e, m) {
  if (m.q == null) { e.beds++; e.kg += m.n || 0; } else { e.beds += m.beds || 1; e.took += m.n || 0; e.left += m.q - (m.n || 0); e.steal = 1; }
  if (m.crop) e.crops.push(m.crop);
  e.pts += m.pts || 0;
  return e;
}
// "hái trộm 2 trái 🥬 Rau muống của bạn · bạn còn 8 trái" (1 luống) / "hái trộm 3 luống 🥬 Rau muống: 6 trái · bạn còn 24 trái". b: hàm tô đậm (HTML), mặc định chữ thường.
export function stealText(e, b = (x) => x) {
  const cs = [...new Set(e.crops)], one = cs.length === 1 ? CROPS[cs[0]] : null, what = one ? `${one.emoji} ${one.name}` : cs.map((c) => CROPS[c]?.emoji || '').join('');
  return e.beds > 1 ? `hái trộm ${b(e.beds)} luống ${what}: ${b(trai(e.took))} · bạn còn ${trai(e.left)}` : `hái trộm ${b(`${trai(e.took)} ${what}`)} của bạn · bạn còn ${trai(e.left)}`;
}
