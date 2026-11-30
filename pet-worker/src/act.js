// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Áp một flush hành động chăm sóc (luật).
// Hàm thuần: nhận các hàng đã đọc (pet đích đã advance tới now, pet của người làm, hàng người làm, hàng chủ pet đích),
// sửa trực tiếp trên các object đó và trả thưởng / cờ / kết quả từng hành động. index.js ghi lại bằng một db.batch.
import { vnDay } from './time.js';
import { R, SPECIES, SULK_MS, addXp, levelGift, evalStreak, hashInt, favFood, poopTimes, PILE, needOf, splitPts, fillOf, ahaOk } from './rules.js';

const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const int = (v, a, b) => (Number.isInteger(v) && v >= a && v <= b ? v : null);

// ctx: { me, owner, target, own, acts, now, hol, canReclaim, onBoard }
//   me / owner: hàng players (owner === me khi chăm pet mình); target: pet đích; own: pet của người làm (null nếu là target / chưa có)
// canReclaim: chủ cũ được lấy lại pet đang trên bảng bằng một lần cho ăn
export function applyActs(ctx) {
  const { me, owner, target, own, acts, now, hol } = ctx;
  const mine = me.pet_id === target.id && !target.abandoned;
  const self = target.owner === me.email; // pet mình đã từ bỏ (còn trên bảng): không được tính là "giúp" hay "vuốt người khác"

  const sp = SPECIES[target.species];
  const today = vnDay(now);
  const coins = new Map(), gifts = [], flags = [], results = [];
  const cleanCoins = { own: 0, help: 0 }; // Công Đức dọn lẻ (ledger 'clean_own' / 'clean_help', index.js ghi cùng batch)
  let reclaimed = false, cleaned = 0, pileShares = null, pileCoins = null, pileRef = null; // pileShares: { email: điểm Lao công } khi trận dọn chung xong (index.js ghi clean_stats từng người) // cleaned: số đống người này dọn trong lô (bảng Lao công)
  // Chủ cũ chăm pet đang trên bảng: được làm nhưng KHÔNG có thưởng Công Đức / XP / streak, trừ khi đã lấy lại.
  let held = mine && ctx.onBoard;

  // Công Đức từ pet: kẹp trần 300 / ngày của người nhận; vượt thì cờ admin.
  const coin = (row, n) => {
    if (!(n > 0) || (held && row === me)) return 0;
    const g = Math.min(n, Math.max(0, R.coinDay - row.daily.coin));
    if (g < n) flags.push({ email: row.email, kind: 'cap300', data: { want: n, got: g } });
    row.daily.coin += g; row.balance += g;
    coins.set(row.email, (coins.get(row.email) || 0) + g);
    return g;
  };
  // XP chăm sóc vào pet của người làm (pet đích nếu là pet mình, không thì pet của chính họ), trần 120 / ngày.
  const xp = (n) => {
    const p = mine ? target : own;
    if (!p || !(n > 0) || (held && mine)) return 0;
    const g = Math.min(n, Math.max(0, R.xpCareDay - me.daily.xpCare));
    me.daily.xpCare += g;
    for (const lv of addXp(p, g)) gifts.push({ email: me.email, petId: p.id, level: lv, amount: levelGift(p.id, lv) });
    return g;
  };
  // Công Đức dọn lẻ: +1 🪷 mỗi `per` cục, phần dư cộng dồn trong ngày VN ở me.daily[key] = [cục dư, 🪷 đã nhận hôm nay].
  // không trần ngày, không tính / không kẹp trong trần 300, không đụng me.daily.coin. Không vào res.coins (ledger 'pet')
  // index.js ghi một dòng ledger riêng mỗi kind khi > 0.
  // trần R.poopDay (150) / người / ngày từ hốt phân; ctx.poopToday = tổng sổ clean_own + clean_help + pile hôm nay của người này (index.js đọc
  // trước khi gọi khi lô có 'clean'). Phần vượt trần bỏ (cục vẫn tính bộ đếm dư như thường).
  const poopLeft = () => Math.max(0, R.poopDay - (ctx.poopToday || 0) - cleanCoins.own - cleanCoins.help);
  const cleanCoin = (key, kind, cfg, removed) => {
    const d = Array.isArray(me.daily[key]) ? me.daily[key] : [0, 0];
    const left = d[0] + removed, full = Math.floor(left / cfg.per), want = Math.min(full, poopLeft());
    me.daily[key] = [left - full * cfg.per, d[1] + want];
    if (!want) return 0;
    me.balance += want; cleanCoins[kind] += want;
    return want;
  };
  const care = (t) => { target.care_at = t; target.care_day = vnDay(t); }; // hành động chăm có hiệu lực
  // 📋 Nhiệm vụ hằng ngày #18 "Chăm pet hàng xóm" (CS-20261114-08): mọi lượt HỢP LỆ cho ăn / cho uống / dọn (lẻ, chung) / vuốt / chơi với pet của NGƯỜI KHÁC
  // ghi id pet vào me.daily.careO (về 0 khi sang ngày, ≤ 10 pet). Chỉ là bộ đếm, không thưởng gì; lượt bị từ chối (no, hết lượt...) không ghi.
  const careO = () => {
    if (mine || self) return;
    const l = Array.isArray(me.daily.careO) ? me.daily.careO : (me.daily.careO = []);
    if (!l.includes(target.id) && l.length < 10) l.push(target.id);
  };
  // Một lượt giúp chăm (cho ăn giùm / dọn giùm): tối đa 2 chủ / ngày; thưởng lượt đầu với mỗi chủ, cặp ≤ 2 lần / tuần.
  const help = () => {
    const o = target.owner;
    if (self) return { ok: false };
    if (me.daily.help.includes(o)) return { ok: true, reward: false };
    if (me.daily.help.length >= R.help.owners) return { ok: false };
    me.daily.help.push(o);
    if (!target.daily.helpedBy.includes(me.email)) target.daily.helpedBy.push(me.email);
    const hs = (target.daily.helpers ||= []); if (!hs.includes(me.name) && hs.length < 5) hs.push(me.name); // tên người giúp hôm nay: chủ thấy ở lần mở vườn kế
    return { ok: true, reward: (me.help_week[o] || 0) < R.help.perWeek };
  };
  // Cặp (người giúp, chủ) chỉ mất suất tuần khi thật sự nhận thưởng (hết trần 20 Công Đức thì không tính suất).
  const helpReward = (r) => {
    const c = Math.min(R.help.coin, Math.max(0, R.helpCoinMax - me.daily.helpCoin));
    if (!c) return;
    me.daily.helpCoin += c; r.coin = coin(me, c); r.xp = xp(R.help.xp);
    me.help_week[target.owner] = (me.help_week[target.owner] || 0) + 1;
  };

  // Giới hạn 20 hành động / phút và mốc thời gian từng hành động: tᵢ = now − (dt_cuối − dtᵢ)
  // không nén được nhiều thời gian hơn thời gian thật kể từ flush trước.
  const minute = Math.floor(now / 60_000);
  if (!Array.isArray(me.daily.rl) || me.daily.rl[0] !== minute) me.daily.rl = [minute, 0];
  const last = acts[acts.length - 1].dt, prevFlush = me.daily.flushAt || 0; // flushAt giữ qua ngày (index.js)
  const timeOk = !prevFlush || last <= now - prevFlush + 2000;
  let prevT = prevFlush;
  let cared = false; // có hành động khác 'play' được nhận: chỉ khi đó mới xét streak (chơi tự do không phải chăm, / F3)

  for (const a of acts) {
    const t = now - (last - a.dt), r = { t: a.t, ok: false };
    results.push(r);
    if (me.daily.rl[1] >= 20) { r.why = 'rate'; continue; }
    me.daily.rl[1]++;
    if (a.t === 'feed') {
      if (target.no >= 100 - 1e-6) { r.why = 'full'; continue; }
      if (mine) {
        if (ctx.onBoard && !ctx.canReclaim) { r.why = 'board'; continue; }
        if (ctx.onBoard) { reclaimed = true; held = false; } // lấy lại thì có thưởng như thường
        target.no = 100; if (sp.feedVui) target.vui = clamp(target.vui + sp.feedVui);
        if (!me.daily.feedR) { me.daily.feedR = 1; r.coin = coin(me, R.feed.coin); r.xp = xp(R.feed.xp); }
      } else {
        const h = help(); if (!h.ok) { r.why = 'help'; continue; }
        target.no = 100; if (h.reward) helpReward(r); careO();
      }
      target.daily.fed = 1; care(t); r.ok = true;
    } else if (a.t === 'clean') {
      // ai cũng dọn được từng đống của mọi pet, kể cả 1 đống, không tốn lượt giúp chăm (chỉ còn cho ăn giùm)
      // trừ tồn theo số đống thật (n không vượt số đang có). Dọn vẫn là "có người chăm".
      // ts: mốc giờ các cục người này bấm (ị khắp sân, mỗi máy thấy cùng chỗ); không có ts (máy cũ) thì dọn n cục cũ nhất.
      const n0 = target.poop, ts = Array.isArray(a.ts) ? a.ts.slice(0, 20).filter(Number.isInteger) : null, n = ts ? ts.length : int(a.n, 1, 99);
      if (n0 === 0) { r.why = 'clean'; continue; }
      if (!n) { r.why = 'bad'; continue; }
      const list = poopTimes(target).filter((x) => !needOf(now - x)), gone = new Set(ts ? ts.filter((x) => list.includes(x)) : list.slice(0, n)), removed = gone.size; // cục ≥ 3 giờ chỉ dọn chung (act 'pile')
      const keep = poopTimes(target);
      if (!removed) { r.why = 'clean'; continue; } // cục đã có người dọn trước: không dọn khống
      target.poops = keep.filter((x) => !gone.has(x));
      const all = removed === n0;
      target.sach = clamp(target.sach + (R.clean.sach * removed) / n0);
      target.poop -= removed; if (all) target.poop_age = 0;
      cleaned += removed; r.n = removed;
      if (mine) {
        if (all && me.daily.cleanR < R.clean.max) { me.daily.cleanR++; r.coin = coin(me, R.clean.coin); r.xp = xp(R.clean.xp); }
        if (!held) { const c = cleanCoin('cOwn', 'own', R.cleanOwn, removed); if (c) { r.coin = (r.coin || 0) + c; r.cc = c; } } // +1 🪷 / 4 cục, trần hốt phân 150 / ngày
      } else {
        if (!self) { const c = cleanCoin('cHelp', 'help', R.cleanHelp, removed); if (c) { r.coin = (r.coin || 0) + c; r.cc = c; } } // +1 🪷 / 4 cục như pet mình, trần hốt phân 150 / ngày
        const hs = (target.daily.helpers ||= []); if (!self && !hs.includes(me.name) && hs.length < 5) hs.push(me.name);
        careO();
      }
      target.daily.other = 1; care(t); r.ok = true;
    } else if (a.t === 'pile') {
      // Dọn chung: một người một lượt { taps, ms } (relay đã cho cả nhóm thấy thanh). thiết kế 11c ("hiển thị 2 mà cần 3?"): mỗi pet 2 ĐÁM THEO MỨC
      // đám 👥2 = mọi cục 3–8 giờ, đám 👥3 = mọi cục > 8 giờ; mức = needOf(tuổi cục `pile`), need = mức, chỉ xoá cục của đám đó. Gom trong target.daily.piles.g2 / g3.
      const taps = int(a.taps, 1, 1000), ms = int(a.ms, 0, PILE.maxMs), pile = Number.isInteger(a.pile) ? a.pile : null;
      if (!taps || ms === null || pile === null) { r.why = 'bad'; continue; }
      const list = poopTimes(target), tier = list.includes(pile) ? needOf(now - pile) : 0, team = tier ? list.filter((x) => needOf(now - x) === tier) : [];
      if (!team.length) { r.why = 'done'; continue; } // đám (mốc cục già nhất) đã có người dọn xong / không còn / cục chưa tới 3 giờ
      const need = tier, goal = need >= 3 ? PILE.goal3 : PILE.goal2, key = Math.min(...team); // khoá đám = cục già nhất của đám (máy nào lệch mốc vẫn gom chung)
      const cap = Math.ceil((Math.max(ms, 1000) / 1000) * PILE.tapPerSec), k = Math.min(taps, cap);
      if (k < taps) flags.push({ email: me.email, kind: 'pile', data: { pet: target.id, taps, ms } }); // kẹp, chỉ ghi cờ (vận hành)
      const pl = (target.daily.piles ||= {}), gk = `g${tier}`; delete pl.g; // bản cũ gom một nhóm / pet
      if (!pl[gk] || pl[gk].pile !== key) pl[gk] = { need, pile: key, who: {} }; // một đám = mức + mốc cục già nhất của đám (vận hành /)
      const g = pl[gk];
      for (const [e, v] of Object.entries(g.who)) if (now - v.at > PILE.winMs) delete g.who[e]; // bỏ mục quá 30 s trước khi đếm
      g.who[me.email] = { k, at: now }; // email từ token; mỗi email 1 mục, khai lại thì ghi đè (không cộng dồn)
      // 💡 Aha +1 người ảo: chỉ cờ aha:1 trong lượt của CHÍNH người mượn (email từ token), còn cửa sổ 5 phút; tối đa +1 / đám; mất khi người mượn hết mục (> 30 s)
      if (a.aha === 1 && ahaOk(me.daily, now, a.ahaMs)) g.aha = { by: me.email, at: now };
      if (g.aha && (!g.who[g.aha.by] || now - g.aha.at > PILE.winMs)) delete g.aha;
      const who = Object.fromEntries(Object.entries(g.who).map(([e, v]) => [e, v.k])), n = Object.keys(who).length + (g.aha ? 1 : 0), sum = Object.values(who).reduce((x, y) => x + y, 0); // who chỉ người thật: điểm / Công Đức không chia cho Aha
      r.ok = true; r.need = need; r.n = n; if (g.aha) r.aha = true; careO();
      if (n < need || sum * PILE.per < goal * PILE.slack) { r.wait = true; continue; }
      const removed = team.length, n0 = target.poop;
      target.poops = list.filter((x) => !team.includes(x)); target.poop = target.poops.length; if (!target.poop) target.poop_age = 0; // chỉ đám này
      target.sach = clamp(target.sach + (R.clean.sach * removed) / Math.max(1, n0));
      pileShares = splitPts(who, need >= 3 ? PILE.pts3 : PILE.pts2); pileCoins = Object.fromEntries(Object.keys(who).filter((e) => who[e] > 0).map((e) => [e, Math.max(1, Math.floor(removed / PILE.coinPer))])); pileRef = `${target.id}:${key}`; // mỗi người góp 1 🪷 / 2 cục của đám (tối thiểu 1), trần hốt phân 150 / ngày kiểm ở SQL (index.js)
      delete pl[gk]; pl.endAt = now; r.cleared = true; r.removed = removed; r.pts = pileShares[me.email] || 0; // không XP / Thân / 🪷, không tính "chăm"
    } else if (a.t === 'stroke') {
      const ms = int(a.ms, 0, 45_000), hit = int(a.hit, 0, 200), miss = int(a.miss, 0, 200);
      const valid = ms !== null && hit !== null && miss !== null && ms >= 4000 && hit >= 9 && ms / (hit + miss) >= 250
        && timeOk && (!prevT || t - prevT >= ms - 1000) && (!target.last_stroke || t - target.last_stroke >= 10_000);
      if (!valid) { flags.push({ email: me.email, kind: 'stroke', data: { pet: target.id, ms: a.ms, hit: a.hit, miss: a.miss } }); r.why = 'stroke'; prevT = t; continue; }
      if (mine) {
        if (target.sulk_until > t) { r.why = 'sulk'; prevT = t; continue; }
        target.vui = clamp(target.vui + (me.daily.strokeR < R.stroke.max ? R.stroke.vui : R.stroke.vuiMore));
        if (me.daily.strokeR < R.stroke.max) {
          me.daily.strokeR++; target.than = clamp(target.than + R.stroke.than * sp.than);
          r.coin = coin(me, R.stroke.coin); r.xp = xp(R.stroke.xp);
        }
        target.daily.other = 1; care(t);
      } else {
        if (self || me.daily.strokeO.length >= R.strokeOther.max || me.daily.strokeO.includes(target.id)) { r.why = 'limit'; prevT = t; continue; }
        me.daily.strokeO.push(target.id);
        const v = Math.min(R.strokeOther.vui, Math.max(0, R.strokeOther.vuiMax - target.daily.vuiO));
        target.daily.vuiO += v; target.vui = clamp(target.vui + v);
        const c = Math.min(R.strokeOther.coin, Math.max(0, R.helpCoinMax - me.daily.helpCoin));
        me.daily.helpCoin += c; r.coin = coin(me, c); r.xp = xp(R.strokeOther.xp); careO();
      }
      target.last_stroke = t; r.ok = true;
    } else if (a.t === 'sulk') { // chủ làm pet mình dỗi vuốt; pet người khác lưu ở máy người vuốt
      if (!mine || target.sulk_until > t) { r.why = 'sulk'; continue; }
      target.vui = clamp(target.vui - 5); target.sulk_until = t + SULK_MS; r.ok = true; r.until = target.sulk_until;
    } else if (a.t === 'game') { // trò riêng của loài: không 🪷 (chỉ XP / Vui / cờ chăm)
      const g = a.g === 1 || a.g === 2 ? a.g : 0, cfg = R.game[g];
      if (!mine || !cfg || (cfg.level && target.level < cfg.level)) { r.why = 'game'; continue; }
      target.vui = clamp(target.vui + cfg.vui);
      const key = `g${g}`;
      if (me.daily[key] < cfg.max) {
        me.daily[key]++;
        const gx = Math.min(cfg.xp, Math.max(0, R.gameXpMax - me.daily.gXp)); me.daily.gXp += gx; r.xp = xp(gx);
        if (R.gameCoin) { // trò riêng (chó ném bóng, rắn lột da...) không còn 🪷 (R.gameCoin = 0); giữ nhánh để bật lại nếu chủ sản phẩm đổi
          const cap = target.species === 'pig' ? 30 + (hashInt(`${me.email}:${today}`) % 61) : sp.gameCap; // heo có may rủi 30..90
          const score = typeof a.score === 'number' && Number.isFinite(a.score) ? clamp(a.score, 0, 1) : 0;
          const c = Math.min(Math.round((cap / 3) * score), Math.max(0, cap - me.daily.gCoin));
          me.daily.gCoin += c; r.coin = coin(me, c);
        }
      }
      target.daily.other = 1; care(t); r.ok = true;
    } else if (a.t === 'bath') {
      // 🛁 Tắm (bảo mật xem trước): KHÔNG là chăm (không care, không vào streak, không đụng prevT); chỉ chủ; máy chủ tự giới hạn 2 lần / pet / ngày.
      const B = R.bath, P = R.play, dur = int(a.durMs ?? 0, 0, 600_000);
      if (dur === null || dur < B.minMs) { r.why = 'short'; continue; }
      if (!mine || ctx.onBoard || target.abandoned) { r.why = 'bath'; continue; }
      const d = target.daily; if ((d.bath || 0) >= B.perDay) { r.why = 'cap'; continue; } // chạm trần: không ghi gì
      const used = Math.min(P.vuiMax, Math.floor(((d.tap || 0) * P.tapNum) / P.tapDen)) + (d.bathVui || 0), vAdd = Math.min(B.vui, Math.max(0, P.vuiMax - used));
      d.bath = (d.bath || 0) + 1; d.bathVui = (d.bathVui || 0) + vAdd;
      const s0 = target.sach; target.sach = clamp(target.sach + B.sach); target.vui = clamp(target.vui + vAdd);
      r.ok = true; r.sach = Math.round((target.sach - s0) * 10) / 10; r.vui = vAdd; r.left = B.perDay - d.bath;
      continue;
    } else if (a.t === 'drink' || a.t === 'graze') {
      // 🥛 Nước / 🌿 Cỏ: KHÔNG là chăm (không care, streak, prevT, không thưởng); chỉ đặt mốc ở pets.daily (cột JSON sẵn có).
      // Nước: mọi pet trong vườn; cỏ: chỉ pet của mình (như giao diện). Thanh còn ≥ 60 thì từ chối 'full', không ghi.
      const C = R[a.t], d = target.daily;
      if (ctx.onBoard || target.abandoned) { r.why = 'board'; continue; }
      if (a.t === 'graze' && !mine) { r.why = 'graze'; continue; }
      if (fillOf(d[C.key] || 0, t, C.dropH) >= C.again) { r.why = 'full'; continue; }
      d[C.key] = t; r.ok = true; r.at = t; careO(); // cho uống nước pet người khác cũng tính #18 (người chơi coi là "cho ăn")
      continue;
    } else if (a.t === 'play') {
      // Chơi tự do. KHÔNG là chăm: không gọi care, không đổi care_at / care_day / daily.fed / daily.other /
      // streak / than / sulk_until / status; không đụng prevT (kiểm thời gian của stroke). Bỏ qua mọi số "Thoải mái" máy khách gửi.
      const P = R.play, taps = int(a.taps ?? 0, 0, 10_000), snacks = int(a.snacks ?? 0, 0, P.snack);
      if (taps === null || snacks === null || (!taps && !snacks)) { r.why = 'bad'; continue; }
      if (ctx.onBoard || target.abandoned) { r.why = 'board'; continue; } // pet trên bảng / bị từ bỏ: chỉ là hình, không ghi
      if (snacks && !mine) { r.why = 'snack'; continue; } // snack chỉ cho pet của mình (F2), không dựa vào việc giao diện ẩn nút
      const pa = me.daily.playAt || 0;
      if (pa && now - pa < P.gap) { r.why = 'wait'; continue; } // ≥ 50 s giữa hai lần ghi play của một người (F4b)
      if ((me.daily.playN || 0) >= P.perDay) { r.why = 'cap'; continue; } // trần lần ghi / người / ngày (F4d)
      const tp = taps; // không kẹp nhịp tap theo thời gian thật (game vui), trần +20 Vui / pet / ngày là đủ
      const d = target.daily, tapMax = Math.ceil((P.vuiMax * P.tapDen) / P.tapNum); // 67 chạm là đủ +20 Vui
      const useTap = Math.min(tp, Math.max(0, tapMax - d.tap));
      const vOf = (n) => Math.min(P.vuiMax, Math.floor((n * P.tapNum) / P.tapDen)); // phần lẻ cộng dồn theo tổng chạm trong ngày, làm tròn xuống
      const sn = Math.min(snacks, Math.max(0, P.snack - d.snack));
      const gain = vOf(d.tap + useTap) - vOf(d.tap) + sn * P.snackVui * (favFood(target.id, today) === 'snack' ? 2 : 1);
      const v0 = target.vui, v1 = clamp(v0 + gain);
      if (v1 === v0 && !sn) { r.why = 'cap'; continue; } // Vui không đổi (trần / đã 100) và không snack nào được tính: không ghi gì (F4a)
      target.vui = v1; d.tap += useTap; d.snack += sn; me.daily.playAt = now; me.daily.playN = (me.daily.playN || 0) + 1;
      r.ok = true; r.vui = Math.round((v1 - v0) * 10) / 10; r.taps = useTap; r.snacks = sn; careO();
      continue;
    } else r.why = 'bad';
    cared ||= r.ok;
    prevT = t;
  }
  me.daily.flushAt = now;

  // Streak của chủ pet đích: đủ "cho ăn" + "việc khác" hôm nay (chủ hoặc người giúp; vuốt của người khác không tính).
  let streak = null;
  if (cared && !held && !target.abandoned && target.daily.fed && target.daily.other) {
    streak = evalStreak(owner, now, hol);
    if (streak) streak.coin = coin(owner, streak.bonus);
  }
  return { results, coins, gifts, flags, streak, reclaimed, cleaned, pileShares, pileCoins, pileRef, cleanCoins };
}
