// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ⛄ Ném Tuyết Văn Phòng: cổng nút ⛄ trên thanh tên (chunk mùa nhỏ; main.js chỉ import() khi XM_ON). Game nằm ở snow.js (chunk lười riêng,
// chỉ nạp khi bấm ⛄ hoặc thấy người khác đang quàng khăn act 'snow'. Thiết kế
// Nút chỉ hiện khi: trong mùa (xmSeason), trong khung giờ admin (mặc định 12:00–13:30, 17:30–19:30), relay đang nối và có tính năng 'sn',
// relay < 70 % hạn mức, chưa hết 300 tin sn của mình hôm nay, kênh chưa đóng. QA local: ?snowall=1 (bỏ khung giờ, chỉ localhost).
// Bước 2 (🪷): cài đặt admin + số lần đã thưởng đọc GET /snow/me (Worker pet, khi nạp cổng rồi ≤ 1 lần / 15 phút); relay gửi riêng người ném cú thứ 3
// {t:'sn', k:'fz', d:{tk}} ⇒ POST /snow/freeze {tk} (1 request / lần đóng băng). Hết trần ngày (cap / het-ngay) hoặc Worker tắt thưởng ('tat')
// ⇒ nhớ tới hết ngày VN trong localStorage 'sn-cap', KHÔNG gọi lại /snow/freeze (vận hành điều kiện 4); vẫn ném / đóng băng cho vui.
import { setMeBtn } from '../mebtn.js';
import { SN, snowCfg, inSlots, slotText } from './snow-rules.js';
import { xmSeason } from './xm-time.js';

const LS = 'sn-day'; // { day (UTC, như số đếm relay), n (tin sn mình đã gửi), off: lý do đóng tới hết ngày }
const utcDay = () => new Date().toISOString().slice(0, 10);
const lsGet = () => { try { const v = JSON.parse(localStorage.getItem(LS) || 'null'); return v?.day === utcDay() ? v : { day: utcDay(), n: 0, off: null }; } catch { return { day: utcDay(), n: 0, off: null }; } };
const lsSet = (v) => { try { localStorage.setItem(LS, JSON.stringify(v)); } catch { /* riêng tư */ } };
const vnDay = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const CAP = 'sn-cap'; // ngày VN đã hết lượt thưởng (hoặc Worker tắt thưởng)
const capped = () => { try { return localStorage.getItem(CAP) === vnDay(); } catch { return false; } };
const setCap = () => { try { localStorage.setItem(CAP, vnDay()); } catch { /* riêng tư */ } };
const ME_MS = 15 * 60_000;

/** o: deps của snow.js + { relay(), onRelay(fn), members(), toast(text), pet() → Promise<store Worker pet> (sharedStore) } */
export function mountSnowGate(o) {
  const local = /^(localhost|127\.)/.test(location.hostname), allHours = local && new URLSearchParams(location.search).has('snowall');
  let cfg = snowCfg(null), game = null, loading = null, info = null, infoAt = 0;
  // GET /snow/me: cài đặt admin (khung giờ, bật / tắt) + mình đã được thưởng mấy lần hôm nay. Lỗi / Worker chưa bật: giữ mặc định.
  async function loadMe() {
    if (!xmSeason() || Date.now() - infoAt < ME_MS) return;
    infoAt = Date.now();
    try {
      const st = await o.pet?.(); if (!st?.on) return;
      info = await st.call('GET', '/snow/me'); cfg = snowCfg(info.cfg);
      if (!info.reward || info.n >= cfg.day) setCap();
      paint();
    } catch (e) { if (e?.code !== 'off') console.warn('[snow] me', e?.code || e); }
  }
  // Vé đóng băng từ relay: chờ cục bay tới nơi (0,6 s) rồi đổi lấy 🪷.
  let toastLotus = 0;
  async function claim(tk, got = Date.now()) {
    if (typeof tk !== 'string' || capped()) { if (capped() && Date.now() - toastLotus > 60_000) { toastLotus = Date.now(); o.toast(`Đã đủ ${cfg.lotus * cfg.day} 🪷 hôm nay · cứ ném cho vui ⛄`); } return; }
    await new Promise((r) => setTimeout(r, SN.FLY_MS + 150));
    try {
      const st = await o.pet?.(); if (!st?.on) return;
      const r = await st.call('POST', '/snow/freeze', { tk });
      if (r.cap) setCap();
      o.toast(`🧊 Bạn đóng băng ${r.to}! +${r.lotus} 🪷`); sfxLotus();
    } catch (e) {
      const code = e?.code;
      if (code === 'het-ngay' || code === 'tat') { setCap(); if (code === 'het-ngay') o.toast(`Đã đủ ${cfg.lotus * cfg.day} 🪷 hôm nay · cứ ném cho vui ⛄`); }
      else if (code === 'het-cap') o.toast(`Đã tính ${cfg.pair} lần với ${e.data?.to || 'người này'} hôm nay · đóng băng người khác để có 🪷`);
      else if (code === 'cham') { // đóng băng 2 người cách < 10 s ⇒ giữ vé, thử lại sau 10 s, còn trong hạn 2 phút của vé (không gọi dồn)
        if (Date.now() + SN.RATE_MS + 500 - got < SN.TK_AGE_S * 1000 - 5000) setTimeout(() => claim(tk, got), SN.RATE_MS + 500 - SN.FLY_MS - 150);
      } else if (code !== 'da-tinh' && code !== 'off' && code !== 'rate') console.warn('[snow] freeze', code || e);
    }
  }
  const sfxLotus = () => import('../sfx.js').then(({ sfx }) => sfx.play('snLotus')).catch(() => {});
  const relay = () => o.relay();
  const budget = () => relay()?.budget ?? 0;
  // Đóng tới hết ngày UTC (07:00 VN, như relay): hết 300 tin của mình / kênh 12.000 tin.
  const dayOff = () => lsGet().off;
  const setDayOff = (why) => { const v = lsGet(); v.off = why; lsSet(v); };
  function allowed() {
    const r = relay();
    return xmSeason() && !!cfg.on && (allHours || inSlots(Date.now(), cfg)) && !!r?.connected && r.has('sn') && !r.blocked && budget() < SN.HIDE_PCT && !dayOff();
  }
  // Đếm tin sn của mình (bật / tắt / ném / đập băng). force: tin tắt luôn được gửi. Quá 300 thì tắt ⛄ tới hết ngày (vận hành điều kiện 1).
  function spend(force = false) {
    const v = lsGet();
    if (!force && v.n >= SN.PERSON_DAY) { v.off = 'day'; lsSet(v); game?.off('day'); paint(); return false; }
    v.n++; lsSet(v); return true;
  }

  const btn = Object.assign(document.createElement('button'), { id: 'meSnow', type: 'button', hidden: true });
  const bar = document.getElementById('mebar');
  if (bar) { const ref = (bar.querySelector('#meXmNoel') || bar.querySelector('#meXmSnow'))?.nextSibling || bar.querySelector('#meLogout'); bar.insertBefore(btn, ref || null); }
  function paint() {
    const ok = allowed(), playing = !!game?.on;
    if (playing && !ok) game.off(dayOff() || (budget() >= SN.HIDE_PCT ? 'budget' : 'gio'));
    btn.hidden = !ok && !game?.on;
    setMeBtn(btn, '⛄', game?.on ? 'Thôi ném' : 'Ném tuyết');
    btn.classList.toggle('on', !!game?.on);
    const prize = info?.reward ? ` · đóng băng +${cfg.lotus} 🪷 (tối đa ${cfg.day} lần / ngày)` : '';
    const top = info?.top ? ` · ❄️ Tuyết thủ hôm nay: ${info.top.name} (${info.top.n})` : '';
    btn.title = game?.on ? `Tắt ném tuyết${top}` : `Ném tuyết đồng nghiệp (Noel, ${slotText(cfg)}): E nắm, F ném, trúng 3 cục thì đóng băng${prize}${top}`;
  }
  function load() {
    loading ||= import('./snow.js').then(({ mountSnow }) => {
      game = mountSnow({ ...o, spend, changed: () => queueMicrotask(paint), gap: () => (budget() >= SN.SLOW_PCT ? SN.SLOW_MS : SN.THROW_MS) });
      return game;
    }).catch((e) => { loading = null; console.warn('[snow]', e); return null; });
    return loading;
  }
  btn.onclick = async () => { const g = await load(); if (g && (g.on || allowed())) g.toggle(); paint(); };
  o.onRelay((m) => {
    if (m?.t !== 'sn') return;
    if (m.k === 'fz') { claim(m.d?.tk); return; }
    if (m.k === 'off') { const why = m.d?.why; if (why === 'day' || why === 'chan') setDayOff(why); game?.off(why === 'chan' ? 'chan' : why === 'day' ? 'day' : 'budget'); paint(); return; }
    game?.onNet(m);
  });
  relay()?.onStatus?.((up) => { if (up) game?.rewatch(); paint(); });
  relay()?.onBudget?.(() => paint());
  // Thấy người khác quàng khăn (act 'snow') thì nạp game để vẽ khăn / băng; kiểm thưa (2 s), không nạp ngoài mùa.
  const iv = setInterval(() => { paint(); loadMe(); if (!game && !loading && xmSeason() && o.members().some((m) => m.remoteAct === 'snow')) load(); }, 2000);
  paint(); setTimeout(loadMe, 2000);
  const api = {
    update(dt, t) { game?.update(dt, t); },
    frozen: () => !!game?.frozen(),
    pick: (m) => !!game?.pick(m),
    get game() { return game; },
    dispose() { clearInterval(iv); game?.dispose(); btn.remove(); },
  };
  if (local) window.__snow = api; // QA local: __snow.game._qa (trạng thái băng, số trúng, tay giữ)
  return api;
}
