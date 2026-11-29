// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Thẻ gym 360 px + mục gym trong panel người + danh hiệu gym trên thẻ tên. Khối A dựng, khối B gắn
//   openGymCard(name)        mở thẻ (bấm HLV / bảng giáo án / mục gym trong panel người); trả hàm đóng. Esc / ✕ / bấm ra ngoài cũng đóng.
//   gymSection(name)         → HTMLElement gọn cho panel người (bấm vào mở thẻ). Đọc card() một lần, cache 5 phút.
//   tagGymTitles(members)    danh hiệu gym trên thẻ tên, đọc m.avatar.gym; gọi lại sau setTitles / top3 tagTitles (tối đa 2 danh hiệu mỗi thẻ tên, dư gộp +n).
//   gymTitlesHtml(avatar, px) chuỗi HTML các pill danh hiệu gym.
// Danh hiệu dùng component lửa `.title-top1` (src/css/top3.css.js) với màu gym. Không ghi gì, không relay.
import { getSession } from '../api.js';
import { injectCss } from '../css/inject.js';
import TOP3_CSS from '../css/top3.css.js';
import { FIRE_WEAK, FIRE_MAX_LIVE } from '../titleFire.js';
import { card, tier, setTrack, weekStats, TRACK_META } from './state.js';
import { TIER_AT, TIER_NAMES } from '../../convex/lib/gymcore.js';

injectCss('top3', TOP3_CSS);
injectCss('gym-card', `
.title-top1.t1-gymfit { --fire: #f472b6; --fire2: #fb923c; --bg: #831843; }
.taggym.dense { gap: 1px; } .taggym { display: flex; flex-direction: column; align-items: center; gap: 3px; width: max-content; margin: 0 auto 3px; padding: 0 4px; }
.gymcard { position: fixed; right: 16px; top: 72px; width: 360px; max-width: calc(100vw - 32px); max-height: calc(100vh - 96px); overflow: auto; z-index: 60; background: #1b1530; color: #f1f5f9;
  border: 1px solid #f472b6; border-radius: 14px; box-shadow: 0 12px 40px rgba(0,0,0,.45); font: 13px/1.45 Inter, system-ui, sans-serif; padding: 14px 16px; }
.gymcard h3 { margin: 0 0 8px; font-size: 15px; display: flex; justify-content: space-between; align-items: center; }
.gymcard .x { background: none; border: 0; color: #cbd5e1; font-size: 18px; cursor: pointer; }
.gymcard .row { display: flex; justify-content: space-between; gap: 8px; padding: 3px 0; }
.gymcard .bar { height: 8px; border-radius: 4px; background: #3b2a55; overflow: hidden; margin: 2px 0 8px; } .gymcard .bar i { display: block; height: 100%; background: linear-gradient(90deg, #f472b6, #fb923c); }
.gymcard .tt { display: flex; flex-wrap: wrap; gap: 4px; margin: 6px 0; }
.gymcard ol { margin: 4px 0 8px; padding-left: 20px; } .gymcard .muted { color: #a5a3c4; font-size: 12px; }
.gymcard .tr { display: flex; gap: 6px; margin: 6px 0; } .gymcard .tr button { flex: 1; padding: 6px 4px; border-radius: 8px; border: 1px solid #5b4a80; background: #2a2045; color: inherit; cursor: pointer; font: inherit; }
.gymcard .tr button.on { border-color: #fb923c; background: #4a2540; } .gymcard .err { color: #fca5a5; font-size: 12px; min-height: 1em; }
.gymsec { cursor: pointer; padding: 6px 8px; border-radius: 8px; background: rgba(244,114,182,.1); border: 1px solid rgba(244,114,182,.35); margin: 6px 0; font-size: 12px; }
`);

const BOSS_T = { crown: '👑 Trùm Boss', last: '⚡ Cú Chốt', ko: '🥊 Hạ Boss' }; // gym:card.bossT (máy chủ tính từ gymBoss): chỉ khoá cố định, không chữ người dùng
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pill = (t, px, still) => `<span class="title-top1 t1-gymfit${still ? ' static' : ''}" style="--s:${px}px" title="${esc(`${t.icon} ${t.label}`)}"><span class="p l">${t.icon}</span><span class="f l"></span>`
  + `<span class="t"><span class="sh">${esc(t.label)}</span><span class="sh2">${esc(t.label)}</span><span class="g">${esc(t.label)}</span></span><span class="f r"></span><span class="p r">${t.icon}</span><span class="em"></span></span>`;
export const gymTitlesHtml = (avatar, px = 11, still = FIRE_WEAK) => tier(avatar).titles.map((t) => pill(t, px, still)).join('');

export function tagGymTitles(members) {
  let live = 0;
  for (const m of members) {
    const wrap = m?.tagEl?.parentElement; if (!wrap) continue;
    wrap.querySelectorAll('.taggym').forEach((e) => e.remove());
    const list = tier(m.avatar).titles; if (!list.length) continue;
    const used = wrap.querySelectorAll('.tagfire, .tagtop .title-top1').length, dense = used + list.length >= 5; // hiện đủ, không gộp +n
    const box = document.createElement('div'); box.className = `taggym${dense ? ' dense' : ''}`;
    box.innerHTML = list.map((t) => pill(t, dense ? 10 : 11, FIRE_WEAK || live++ >= FIRE_MAX_LIVE)).join('');
    wrap.insertBefore(box, m.tagEl);
  }
}

let topCache = null;
const topStreak = () => {
  if (topCache && Date.now() - topCache.at < 300_000) return topCache.p;
  const s = getSession(), p = s?.client && !s.local ? s.client.query('scores:top', { token: s.token, game: 'gym' }) : Promise.resolve([]);
  topCache = { at: Date.now(), p }; p.catch(() => { topCache = null; });
  return p;
};
const avatarOf = (name) => { const s = getSession(); return name === s?.me?.name ? s.me.avatar : null; };

let open = null;
export function openGymCard(name, { avatar } = {}) {
  open?.();
  const s = getSession(), mine = name === s?.me?.name;
  const el = document.createElement('div'); el.className = 'gymcard'; el.setAttribute('role', 'dialog');
  el.innerHTML = `<h3><span>🏋️ Thẻ gym · ${esc(name)}</span><button class="x" aria-label="Đóng">✕</button></h3><div class="body muted">Đang tải…</div>`;
  document.body.appendChild(el);
  const close = () => { el.remove(); removeEventListener('keydown', onKey, true); removeEventListener('pointerdown', onOut, true); if (open === close) open = null; };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  const onOut = (e) => { if (!el.contains(e.target)) close(); };
  addEventListener('keydown', onKey, true); setTimeout(() => addEventListener('pointerdown', onOut, true), 0);
  el.querySelector('.x').onclick = close;
  open = close;
  const render = async () => {
    const [c, top] = await Promise.all([card(name).catch(() => null), topStreak().catch(() => [])]);
    if (!el.isConnected) return;
    const av = avatar ?? avatarOf(name), t = tier(av), real = c?.tier ?? t.tier, fit = c?.fit ?? TIER_AT[real]; // gym:card trả người khác đúng nấc họ đang cho thấy (Giữ dáng → 0), không fit
    const next = TIER_AT[real + 1], pct = next ? Math.round(((fit - TIER_AT[real]) / (next - TIER_AT[real])) * 100) : 100;
    const tm = TRACK_META[t.track], ws = mine ? weekStats() : null;
    el.querySelector('.body').className = 'body';
    el.querySelector('.body').innerHTML = `
      <div class="row"><span>Hướng tập</span><b>${tm.icon} ${tm.name}</b></div>
      <div class="row"><span>Thân hình</span><b>${TIER_NAMES[real]}${mine && t.keepShape ? ' · giữ dáng' : ''}</b></div>
      ${mine ? `<div class="bar" title="${next ? `Tới nấc ${TIER_NAMES[real + 1]}` : 'Nấc cao nhất'}"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></div>` : ''}
      <div class="row"><span>🔥 Streak</span><b>${c?.streak ?? 0} ngày${c?.best ? ` · kỷ lục ${c.best}` : ''}</b></div>
      <div class="row"><span>❄️ Đóng băng</span><b>${c?.freeze ?? 0} / 2</b></div>
      ${ws ? `<div class="row"><span>⭐ Sao tuần này</span><b>${ws.stars}${ws.fullDays ? ` · ${ws.fullDays} ngày 100 %` : ''}</b></div>` : ''}
      ${t.titles.length ? `<div class="tt">${gymTitlesHtml(av, 11)}</div>` : ''}
      ${c?.bossT?.length ? `<div class="row"><span>😈 Boss tuần</span><b>${c.bossT.map((k) => BOSS_T[k] || '').join(' · ')}</b></div>` : ''}
      <div class="muted">Top 5 streak dài nhất</div>
      <ol>${(top || []).map((r) => `<li>${esc(r.name)} · ${r.score} ngày</li>`).join('') || '<li class="muted">Chưa có ai</li>'}</ol>
      ${mine ? `<div class="muted">Đổi hướng tập (tối đa 3 lần / ngày)</div>
      <div class="tr">${Object.entries(TRACK_META).map(([k, m]) => `<button data-k="${k}" class="${k === t.track ? 'on' : ''}">${m.icon} ${m.name}</button>`).join('')}</div>
      <label><input type="checkbox" class="keep" ${t.keepShape ? 'checked' : ''}> Giữ dáng như cũ (người khác thấy dáng ban đầu)</label><div class="err"></div>` : ''}`;
    if (!mine) return;
    const err = el.querySelector('.err');
    const apply = async (track, keep) => { err.textContent = ''; try { await setTrack(track, keep); render(); } catch (e) { err.textContent = String(e?.data ?? e?.message ?? 'Lỗi, thử lại sau'); } };
    el.querySelectorAll('.tr button').forEach((b) => { b.onclick = () => apply(b.dataset.k, el.querySelector('.keep').checked); });
    el.querySelector('.keep').onchange = (e) => apply(t.track, e.target.checked);
  };
  render();
  return close;
}

export function gymSection(name, { avatar } = {}) {
  const el = document.createElement('div'); el.className = 'gymsec'; el.textContent = '🏋️ Gym…';
  el.onclick = () => openGymCard(name, { avatar });
  card(name).then((c) => {
    const t = tier(avatar ?? avatarOf(name));
    const shown = c?.tier ?? t.tier; // máy chủ đã trả nấc đang hiển thị với người khác
    el.textContent = c ? `🏋️ ${TIER_NAMES[shown]} · 🔥 ${c.streak} ngày${t.titles[0] ? ` · ${t.titles[0].icon} ${t.titles[0].label}` : ''}` : '🏋️ Chưa tập gym';
  }).catch(() => { el.textContent = '🏋️ Thẻ gym'; });
  return el;
}
