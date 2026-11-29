// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// HUD Gym có giáo án (DOM, không vẽ 3D): thẻ giáo án gọn góc phải (5 biểu tượng tròn 74 px + thanh ⚡ + 🔥, chữ chi tiết khi rê chuột
// hộp "Làm nhiệm vụ" (Space là phím tương tác mặc định: Space = ▶, không ghi chữ "Space" trên nhãn), hộp kết quả 300 px giữa màn, chữ nhỏ trên đầu nhân vật.
// HUD khi đang chơi là khung chung src/gym/rhythmHud.js (bám nhân vật).
import { injectCss } from '../css/inject.js';
import { TYPE, fmtSec } from './quests.js';

injectCss('gym', `
.gq[hidden]{display:none!important}
.gq{position:fixed;z-index:30;color:#e2e8f0;font:13px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif}
.gq button{font:inherit;cursor:pointer;border:0;border-radius:9px;padding:6px 12px;background:#334155;color:#e2e8f0}
.gq button.pri{background:#f472b6;color:#111;font-weight:700}.gq button:disabled{opacity:.5;cursor:default}
#gymCard{top:64px;right:12px;width:452px;box-sizing:border-box;background:rgba(17,24,39,.96);border:1px solid #475569;border-radius:16px;padding:12px 14px;box-shadow:0 10px 30px #0008}
#gymCard.leg{border-color:#fb923c}#gymCard.mini{width:auto;padding:6px 12px;cursor:pointer}
#gymCard header{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px}#gymCard header b{font-size:15px}#gymCard header span{margin-left:auto;font-weight:700}
#gymCard .x{background:none;padding:0 4px;color:#94a3b8}
.gq-leg{margin:-12px -14px 10px;padding:8px 14px;border-radius:16px 16px 0 0;background:repeating-linear-gradient(45deg,#ea580c 0 14px,#c2410c 14px 28px);font-weight:800;text-align:center;font-size:16px;text-shadow:0 2px 0 #7c2d12;animation:gqglow 1.6s ease-in-out infinite}
@keyframes gqglow{50%{filter:brightness(1.25)}}
.gq-segs{display:flex;gap:4px;height:12px;margin-bottom:12px}
.gq-segs i{flex:1;border-radius:5px;background:#334155}.gq-segs i.on{background:linear-gradient(180deg,#fde047,#f59e0b);box-shadow:0 0 8px #f59e0b88}
.gq-row{display:flex;justify-content:space-between}
.gq .gq-ic{position:relative;width:74px;height:74px;border-radius:50%;background:#1e293b;border:4px solid #475569;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-size:32px;cursor:pointer;padding:0;transition:transform .12s}
.gq .gq-ic:hover{transform:scale(1.06)}.gq .gq-ic.done{border-color:#22c55e;background:#14532d66}.gq .gq-ic.next{border-color:#f97316;box-shadow:0 0 0 4px #f9731644}.gq .gq-ic.lock{opacity:.5}.gq .gq-ic.fail{border-color:#b91c1c}
.gq-ic .bd{position:absolute;right:-4px;bottom:-4px;min-width:24px;height:24px;border-radius:12px;background:#f8fafc;color:#0f172a;font:800 13px/24px system-ui,sans-serif;text-align:center;padding:0 3px;box-sizing:border-box;border:2px solid #111827}
.gq-ic.done .bd{background:#22c55e;color:#fff}.gq-ic .rk{position:absolute;left:-4px;top:-6px;font-size:18px;line-height:1}
#gymCard.tut{border-color:#f97316;animation:gqtut 1s ease-in-out infinite}@keyframes gqtut{50%{box-shadow:0 0 0 6px #f9731666,0 10px 30px #0008}}.gq-ic.next .bd{background:#f97316;color:#fff}
.gq-ic .tip{position:absolute;top:calc(100% + 8px);left:50%;transform:translateX(-50%);background:#0f172a;border:1px solid #475569;border-radius:8px;padding:6px 9px;font:600 12px/1.35 system-ui,sans-serif;color:#e2e8f0;white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .12s;z-index:2;text-align:left}
.gq-ic:hover .tip{opacity:1}.gq-ic .tip small{display:block;color:#94a3b8}
.gq-foot{display:flex;justify-content:space-between;gap:10px;margin-top:10px;font-size:12px;color:#94a3b8}.gq-foot a{color:#f472b6;cursor:pointer;white-space:nowrap}
.gq-dash{position:fixed;inset:0;z-index:44;pointer-events:none;background:repeating-linear-gradient(100deg,transparent 0 60px,#ffffff55 60px 64px,transparent 64px 140px);animation:gqdash .7s ease-out forwards}
@keyframes gqdash{0%{opacity:0;background-position:0 0;background-color:#fff0}40%{opacity:1;background-color:#ffffffcc}100%{opacity:0;background-position:-600px 0;background-color:#fff0}}
.gq-pop{position:fixed;z-index:46;pointer-events:none;font-size:22px;animation:gqpop .9s ease-out forwards}@keyframes gqpop{to{transform:translateY(-70px) scale(1.3);opacity:0}}
#gymBox{left:50%;bottom:66px;transform:translateX(-50%);background:rgba(15,23,42,.95);border:1px solid #475569;border-radius:14px;padding:10px 14px;display:flex;gap:12px;align-items:center;max-width:620px}
#gymBox .t{font-weight:700}#gymBox small{color:#94a3b8;display:block}
#gymRes{left:50%;top:42%;transform:translate(-50%,-50%);width:300px;border-radius:16px;padding:16px;text-align:center;background:#111827;border:2px solid #22c55e;box-shadow:0 10px 40px #000a}
#gymRes.bad{border-color:#ef4444}#gymRes h4{margin:4px 0;font-size:22px}#gymRes .stars{font-size:28px;color:#facc15}#gymRes p{margin:4px 0;color:#cbd5e1}
.gq-tag{background:rgba(124,45,18,.85);color:#fed7aa;font:700 11px system-ui,sans-serif;padding:2px 7px;border-radius:8px;white-space:nowrap;pointer-events:none}
.gq-bub{background:#fff7ed;color:#7c2d12;font:600 12px system-ui,sans-serif;padding:5px 9px;border-radius:10px;max-width:220px;box-shadow:0 2px 8px #0006;pointer-events:none}
.gq-conf{position:fixed;z-index:31;pointer-events:none;font-size:26px;animation:gqfall 2.2s ease-in forwards}@keyframes gqfall{to{transform:translateY(80vh) rotate(540deg);opacity:0}}
.gq-menu{position:fixed;z-index:32;background:#111827;border:1px solid #475569;border-radius:12px;padding:6px;display:flex;flex-direction:column;gap:2px;box-shadow:0 8px 24px #000a;transform:translate(-50%,-100%)}
.gq-menu button{text-align:left;background:none;padding:6px 10px}.gq-menu button:hover{background:#1e293b}
#gymJudge{pointer-events:none;transform:translate(-50%,-100%);font-weight:800;font-size:24px;text-shadow:0 2px 0 #0009,0 0 8px #0008;white-space:nowrap;transition:opacity .4s}
`);

const el = (id, cls = '') => { const d = document.createElement('div'); d.id = id; d.className = `gq ${cls}`; d.hidden = true; document.body.appendChild(d); return d; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const MACHINE = { run: 'Máy chạy', cycle: 'Xe đạp', row: 'Máy chèo', lift: 'Ghế đẩy tạ', cable: 'Máy kéo cáp', legpress: 'Máy đạp chân', squat: 'Giá squat', legext: 'Máy đá đùi', box: 'Boxing', dive: 'Bơi', board: 'Nhảy cầu' };
const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export function createHud({ onPick, onOpenCard }) {
  const card = el('gymCard'), box = el('gymBox'), res = el('gymRes'), judge = el('gymJudge');
  let mini = false, resTimer = 0, judgeUntil = 0;
  card.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-act]');
    if (mini) { mini = false; card.dispatchEvent(new Event('redraw')); return; }
    if (!b) return;
    if (b.dataset.act === 'x') { mini = true; card.dispatchEvent(new Event('redraw')); }
    else if (b.dataset.act === 'open') onOpenCard?.();
    else onPick?.(b.dataset.act);
  });
  // Thẻ giáo án gọn. rows: [{ q, st:'done'|'fail'|'lock'|'go', stars, left, rest }]. Trạm "đang tới" (viền cam) = trạm đầu tiên chưa xong còn lượt.
  function renderCard({ plan, pct, rows, streak, freeze, tierText, legRun, day }) {
    card.classList.toggle('leg', plan.legDay); card.classList.toggle('mini', mini);
    const on = Math.round(pct / 20);
    if (mini) { card.innerHTML = `📋 Giáo án ${on}/5 ${'⚡'.repeat(on)}`; return; }
    const nx = rows.findIndex((r) => r.st === 'go' || r.st === 'fail');
    card.innerHTML = `${plan.legDay ? '<div class="gq-leg">🦵 HÔM NAY LÀ LEG DAY 🦵</div>' : ''}
<header><b>Hôm nay · ${WD[day] ?? ''}</b><span>${streak != null ? `🔥 ${streak}${freeze ? ` ❄️${freeze}` : ''} · ` : ''}⚡ ${pct} %</span><button class="x" data-act="x" title="Thu gọn">—</button></header>
<div class="gq-segs">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}</div>
<div class="gq-row">${rows.map(({ q, st, stars, left, rest, rank }, i) => `<button class="gq-ic ${st === 'done' ? 'done' : i === nx ? 'next' : st === 'lock' ? 'lock' : st === 'fail' ? 'fail' : ''}" data-act="${q.type}">${TYPE[q.type].icon}${rank?.icon ? `<span class="rk">${rank.icon}</span>` : ''}<span class="bd">${st === 'done' ? '✓' : st === 'lock' ? '💤' : rest ? '⏳' : i + 1}</span>
<span class="tip">${esc(MACHINE[q.seat[0]])} · ${esc(q.name)}${rank?.name ? ` · ${rank.icon} hạng ${esc(rank.name)}` : ''}<small>${st === 'done' ? `Đã xong ${'★'.repeat(stars)}` : st === 'lock' ? 'Hết lượt, mai làm lại' : rest ? `Nghỉ ${rest} s · còn ${left}/3 lượt` : `${fmtSec(q.sec)} · còn ${left}/3 lượt · bấm để tới`}</small></span></button>`).join('')}</div>
<div class="gq-foot"><span>${plan.legDay && legRun != null ? `🦵 Leg Day liên tiếp: ${legRun}/4 · ` : ''}Bấm biểu tượng: chạy tới máy</span>${onOpenCard ? '<a data-act="open">Thẻ gym ›</a>' : ''}</div>`;
    card.title = tierText || '';
  }
  card.addEventListener('redraw', () => card.onredraw?.());

  function choice(q, { tries, rest }, onGo, onFree) {
    const fr = q.free, left = fr ? 1 : 3 - tries; // tập tự do (máy ngoài giáo án): không lượt, không nghỉ
    box.innerHTML = `<div><div class="t">${TYPE[q.type].icon} ${esc(MACHINE[q.seat[0]])} · ${esc(q.name)}</div><small>${q.note ? esc(q.note) : fr ? 'Ngoài giáo án hôm nay · Tập tự do · không tính điểm' : left <= 0 ? 'Hết lượt hôm nay. Mai làm lại nhé 💤' : rest > 0 ? `Nghỉ chút đã: thử lại sau ${rest} s · còn ${left} lượt` : `Nhiệm vụ hôm nay · ${fmtSec(q.sec)} · còn ${left}/3 lượt`}</small></div>
${left > 0 ? `<button class="pri" data-go ${rest > 0 && !fr ? 'disabled' : ''}>▶ ${q.go || (fr ? 'Tập tự do' : 'Làm nhiệm vụ')}</button>` : ''}<button data-free>Tập thả lỏng</button>`;
    box.hidden = false;
    box.querySelector('[data-go]')?.addEventListener('click', (e) => { e.currentTarget.blur(); onGo(); });
    box.querySelector('[data-free]').addEventListener('click', (e) => { e.currentTarget.blur(); box.hidden = true; onFree?.(); });
  }
  const hideChoice = () => { box.hidden = true; };

  // Hộp kết quả: Đạt có sao + "⚡ +20 %" + "Trạm tiếp ›"; Fail có 😵 + câu HLV + đếm ngược 20 s + số lượt còn.
  function result({ q, ok, stars, why, coachLine, left, toStreak, onNext, restUntil, free }) {
    clearInterval(resTimer);
    res.className = `gq${ok ? '' : ' bad'}`;
    res.innerHTML = free ? `<div class="stars">${ok ? '💪' : '😅'}</div><h4>${ok ? 'Tốt lắm!' : 'Chưa qua'}</h4><p>${esc(MACHINE[q.seat[0]])} · ${esc(q.name)}</p><p>${esc(why || '')}</p><p>${esc(q.foot || 'Tập tự do · không tính điểm')}</p>${onNext ? `<button class="pri" data-next>${q.shared ? 'Đánh tiếp' : 'Tập lại'}</button> ` : ''}<button data-close>Đóng</button>` // tập tự do: không sao / ⚡ / lượt
      : ok
      ? `<div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div><h4>Đạt!</h4><p>${esc(MACHINE[q.seat[0]])} · ${esc(q.name)}</p><p>${esc(why)}</p><p>⚡ +20 %${toStreak > 0 ? ` · 🔥 còn ${toStreak} trạm là tính streak` : toStreak === 0 ? ' · 🔥 hôm nay đã tính streak' : ''}</p>${onNext ? '<button class="pri" data-next>Trạm tiếp ›</button> ' : ''}<button data-close>Đóng</button>`
      : `<div class="stars">😵</div><h4>Suýt rồi!</h4><p>${esc(MACHINE[q.seat[0]])} · ${esc(why)}</p>${coachLine ? `<p>HLV: "${esc(coachLine)}"</p>` : ''}<button data-close class="rest">${left > 0 ? 'Thử lại sau 20 s' : 'Mai làm lại nhé 💤'}</button><p style="font-size:12px;color:#94a3b8">còn ${left} lượt</p>`;
    res.hidden = false;
    res.querySelector('[data-next]')?.addEventListener('click', () => { res.hidden = true; onNext(); });
    res.querySelector('[data-close]').addEventListener('click', () => { res.hidden = true; clearInterval(resTimer); });
    if (free) return;
    const rb = res.querySelector('.rest');
    if (rb && left > 0) resTimer = setInterval(() => { const s = Math.ceil((restUntil - Date.now()) / 1000); if (s <= 0) { rb.textContent = 'Thử lại được rồi ›'; clearInterval(resTimer); } else rb.textContent = `Thử lại sau ${s} s`; }, 250);
    setTimeout(() => { if (ok) res.hidden = true; }, 9000);
  }
  // Chữ chấm nhịp nổi trên đầu nhân vật (toạ độ màn hình do index.js chiếu mỗi khung).
  function say(text, color) { judge.textContent = text; judge.style.color = color || '#facc15'; judge.style.opacity = 1; judge.hidden = false; judgeUntil = performance.now() + 900; }
  function place(x, y) { if (judge.hidden) return; judge.style.left = `${x}px`; judge.style.top = `${y}px`; if (performance.now() > judgeUntil) { judge.style.opacity = 0; if (performance.now() > judgeUntil + 400) judge.hidden = true; } }
  // Menu bấm robot HLV (5 mục). items: [[nhãn, hàm]]; bấm ra ngoài là đóng.
  let menuEl = null;
  const closeMenu = () => { menuEl?.remove(); menuEl = null; };
  function menu(x, y, items) {
    closeMenu(); menuEl = document.createElement('div'); menuEl.className = 'gq-menu'; menuEl.style.left = `${x}px`; menuEl.style.top = `${y}px`;
    for (const [label, fn] of items) { const b = document.createElement('button'); b.textContent = label; b.onclick = (e) => { e.stopPropagation(); closeMenu(); fn(); }; menuEl.appendChild(b); }
    document.body.appendChild(menuEl); setTimeout(() => addEventListener('pointerdown', (e) => { if (!menuEl?.contains(e.target)) closeMenu(); }, { once: true, capture: true }), 0);
  }
  return { card, renderCard, menu, choice, hideChoice, result, say, place, get boxOpen() { return !box.hidden; }, get judging() { return !judge.hidden; } };
}
