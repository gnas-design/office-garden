// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🥣 Buổi bát xướng (chunk lười, nạp khi tham gia; thiết kế sound-bath): âm WebAudio + HUD + bát v2 + gợn sáng + Cô Thanh Âm "chơi" theo plan.
// Không hẹn giờ: phát 10 bản dựng sẵn (BAN) theo thứ tự trộn, nối tiếp (nghỉ 4 s), hết vòng trộn lại, lặp tới khi người dùng dừng; ⏭ Bản khác tắt dần 2 s rồi sang bản kế.
// Âm chỉ tồn tại trong buổi: vào thì fade in 2 s, ra (chỉ Esc / ⏹ Dừng nghe) tắt dần 3 s rồi huỷ mọi oscillator. 🔊 tắt: không tạo node nào, hiện dải nhắc.
// Tab ẩn: khung hình dừng nên plan dừng theo, âm tắt nhanh 0,3 s; quay lại thì chạy tiếp. Convex 0, relay 0 (ngồi = cờ ngồi sẵn có do zone.js gửi).
import { sfx, kit } from '../../sfx.js';
import { injectCss } from '../../css/inject.js';
import { createCharacter } from '../../world.js';
import { BAT, BAN, NGHI, NGAN, banPlan, queue, hoaNhat, breathAt, hzAt } from './bat.js';
import { createAm } from './am.js';
import { buildV2 } from './v2.js';

const CSS = `.bat-vig{position:fixed;inset:0;z-index:40;pointer-events:none;background:radial-gradient(ellipse at 50% 50%,#0000 48%,#0b1020a8 100%);animation:bat-in .8s ease}
@keyframes bat-in{from{opacity:0}}.bat-hud{position:fixed;z-index:56;color:#fff;font:800 14px/1.35 Inter,system-ui,sans-serif}.bat-chip{background:#0b1020b8;border:1px solid #fff3;border-radius:12px;padding:6px 12px}
.bat-sm{font-size:12px;font-weight:600;opacity:.85}.bat-tl{left:16px;top:136px;max-width:330px}.bat-tl .bat-sm{margin-top:6px;line-height:1.45;text-shadow:0 1px 3px #000a}
.bat-tr{right:16px;top:76px;display:flex;gap:6px;align-items:center}.bat-tr button,.bat-now button{border:0;border-radius:11px;padding:6px 11px;font:800 13px Inter,system-ui,sans-serif;cursor:pointer;background:#fff;color:#1e1b4b}
.bat-tr .x{background:#7c2d12;color:#fff}
.bat-br{left:50%;bottom:150px;transform:translateX(-50%);width:200px;text-align:center;cursor:pointer;background:#0b1020a8;border:1px solid #fff2;border-radius:20px;padding:10px 10px 8px;text-shadow:0 1px 3px #000c}.bat-ring{--d:clamp(80px,15vh,120px);width:var(--d);height:var(--d);margin:0 auto;border-radius:50%;border:3px solid #a5f3fc;background:#67e8f91a;box-shadow:0 0 30px #67e8f955 inset,0 0 20px #67e8f944;display:grid;place-items:center;font-size:clamp(15px,2.3vh,18px);font-weight:900;transition:transform .2s linear}
.bat-br.off .bat-ring{display:none}.bat-now{left:50%;bottom:78px;transform:translateX(-50%);display:flex;gap:12px;align-items:center;white-space:nowrap;background:#0b1020d0;border:1px solid #fff2;border-radius:18px;padding:9px 16px}
.bat-dot{width:15px;height:15px;border-radius:50%;background:var(--c);box-shadow:0 0 12px var(--c)}.bat-bw{display:flex;gap:5px}.bat-bw span{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font-size:11px;background:#ffffff1a;border:2px solid var(--c);cursor:pointer}
.bat-bw span.on{background:var(--c);color:#111;box-shadow:0 0 12px var(--c)}.bat-mute{left:50%;bottom:calc(214px + clamp(80px,15vh,120px));max-width:min(520px,calc(100vw - 32px));text-align:center;transform:translateX(-50%);background:#c2410c;border-radius:12px;padding:6px 14px;font-size:13px}
.bat-help{right:16px;top:118px;max-width:300px;background:#0b1020e0;border-radius:12px;padding:10px 12px;font-size:12px;font-weight:600}
.bat-hi{left:50%;top:44%;transform:translate(-50%,-50%);z-index:60;background:#fffaf0;color:#431407;border:4px solid #a5f3fc;border-radius:22px;padding:18px 26px;text-align:center;box-shadow:0 20px 50px #000a;width:min(540px,calc(100vw - 32px));pointer-events:none;transition:opacity .6s}
.bat-hi h3{margin:2px 0 6px;font-size:23px;color:#0e7490}.bat-hi.out{opacity:0}.bat-toast{left:50%;bottom:150px;transform:translateX(-50%);background:#14532d;border-radius:12px;padding:7px 16px}`;

const LOAI = { kim: 'bát đồng', pha: 'bát pha lê' }, NOD = 1.5, SKIP = 2, HI = 4;
const el = (cls, html = '') => { const d = document.createElement('div'); d.className = `bat-hud ${cls}`; d.innerHTML = html; document.body.appendChild(d); return d; };
const setTxt = (n, s) => { if (n && n.textContent !== s) n.textContent = s; };

// o: { THREE, root, L, Y, weak, npc(), showSimple(on), seat, pads, me(), members(), onClose() }
export function openBuoi(o) {
  const { THREE, L, Y, weak } = o;
  injectCss('bat', CSS);
  let a4 = 440, st = 0, closing = false, last = -1, myAt = -9, tieng = 0, prevOn = sfx.on, nowT = 0;
  // st: giây đã nghe (cả buổi); bst: giây trong bản đang phát; gap > 0: đang nghỉ giữa hai bản / đang tắt dần khi ⏭
  const q = queue(Math.floor(Date.now() / 60000)); // thứ tự trộn theo phút vào buổi: mỗi buổi khác nhau
  let cur = -1, pl = [], next = 0, bst = 0, gap = 0, played = 0, drawBan = null, skipping = false, batSess = {}, batMin = 0; // batSess / batMin: phút nghe gửi Worker (🥣 Tâm Tịnh Như Bát, weekScore.js batTick)
  const batTick = (final) => import('../../weekScore.js').then((m) => m.batTick(batSess, st, final)).catch(() => {});
  function startBan(i) { cur = i; pl = banPlan(i); next = 0; bst = 0; gap = 0; played++; drawBan?.(); }
  const am = createAm({ ctxOf: () => kit.audio(), out: () => kit.master, on: () => sfx.on && !document.hidden && !closing, weak, a4: () => a4 });

  // ---------- Bát v2 (chỉ máy mình, trong buổi) + gợn sáng ----------
  o.showSimple(false); const v2 = buildV2(THREE, L, Y); o.root.add(v2.group);
  const RN = weak ? 1 : 3, ringG = new THREE.RingGeometry(0.965, 1, 32).rotateX(-Math.PI / 2), addM = () => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const rings = new THREE.InstancedMesh(ringG, addM(), BAT.length * RN), domes = weak ? null : new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2), addM(), BAT.length);
  for (const m of [rings, domes]) if (m) { m.frustumCulled = false; m.renderOrder = 3; o.root.add(m); }
  const glow = BAT.map((b) => ({ at: -99, keo: 0, a: 0.01, T: NGAN[b.loai], col: new THREE.Color(b.mau) })); // độ sáng gợn theo độ tắt của âm gốc
  const gk = (g, t) => { const u = t - g.at; return u < 0 ? 0 : u < g.a ? u / g.a : u < g.a + g.keo ? 1 : Math.exp(-6.9 * (u - g.a - g.keo) / g.T); };
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), c3 = new THREE.Color(), white = new THREE.Color('#ffffff');
  function placeGlow(t) {
    v2.bowls.forEach((b, i) => { const g = glow[i], k = Math.min(1, gk(g, t) * 1.4), pha = BAT[i].loai === 'pha';
      for (let j = 0; j < RN; j++) { const ph = ((t - g.at) / 1.8 + j / RN) % 1, r = b.r * (1.05 + ph * 1.6), e = k * (1 - ph) * 0.9;
        p3.set(b.x, Y + 0.03 + j * 0.002, b.z); s3.set(e > 0.004 ? r : 1e-4, 1, e > 0.004 ? r : 1e-4); m4.compose(p3, q0, s3); rings.setMatrixAt(i * RN + j, m4); c3.copy(g.col).lerp(white, pha ? 0.3 : 0).multiplyScalar(e); rings.setColorAt(i * RN + j, c3); }
      if (domes) { p3.set(b.x, b.y, b.z); const e = k * 0.22; s3.setScalar(e > 0.004 ? b.r * 0.9 : 1e-4); m4.compose(p3, q0, s3); domes.setMatrixAt(i, m4); c3.copy(g.col).lerp(white, pha ? 0.45 : 0.1).multiplyScalar(e); domes.setColorAt(i, c3); } });
    for (const m of [rings, domes]) if (m) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }

  // ---------- Người nghe phụ (máy mình, máy yếu thì bỏ): 2 người ngồi xếp bằng trên bồ đoàn trống ----------
  const extras = [];
  if (!weak) { const AV = [{ gender: 'female', hairStyle: 'long', hairColor: 'black' }, { gender: 'male', hairStyle: 'short', hairColor: 'black' }], taken = (s) => [o.me?.(), ...(o.members?.() || [])].some((m) => m?.sitting && Math.hypot(m.sitting.x - s.x, m.sitting.z - s.z) < 0.05);
    const far = (s) => -Math.hypot(s.x - o.seat.x, s.z - o.seat.z); // người nghe phụ ngồi xa chỗ mình (cánh bên kia), không che mình
    const free = o.pads.filter((s) => s !== o.seat && !taken(s)).sort((a, b) => far(a) - far(b)), pick = free.slice(0, 1); const sec = free.find((s) => pick[0] && Math.hypot(s.x - pick[0].x, s.z - pick[0].z) > 1.2); if (sec) pick.push(sec); // 2 người cách nhau > 1,2 m (không chồng hình)
    pick.forEach((s, j) => { try {
      const c = createCharacter({ id: `bat-l${j}`, name: '' }, { color: ['#f97316', '#2563eb'][j] }, { avatar: AV[j] }); c.root.position.set(s.x, Y, s.z); c.root.rotation.y = s.rot;
      for (const Lg of [c.legL, c.legR]) { const sx = Math.sign(Lg.hip.position.x) || 1; Lg.hip.rotation.order = 'YXZ'; Lg.hip.rotation.set(-1.5, sx * 0.55, 0); Lg.knee.rotation.set(0.15, 0, -sx * 1.55); }
      for (const A of [c.armL, c.armR]) { A.sh.rotation.set(-0.5, 0, 0); A.el.rotation.set(-0.9, 0, 0); }
      c.root.updateMatrixWorld(true); let lo = Infinity; const v = new THREE.Vector3(); for (const Lg of [c.legL, c.legR]) for (const p of [Lg.knee.localToWorld(v.set(0, -0.45, 0)).y, Lg.knee.getWorldPosition(v).y]) lo = Math.min(lo, p);
      c.root.position.y += Y + 0.12 - lo; c.root.userData.y0 = c.root.position.y; c.root.userData.ph = j * 2.1; o.root.add(c.root); extras.push({ c, s }); } catch (e) { console.warn('[bat] extra', e); } }); }

  // ---------- HUD ----------
  const vig = document.createElement('div'); vig.className = 'bat-vig'; document.body.appendChild(vig);
  const tl = el('bat-tl', `<div class="bat-chip">🥣 Buổi bát xướng · Cô Thanh Âm <span class="bat-sm">· chỉ để thư giãn</span></div><div class="bat-sm">Giúp thư giãn, không thay thế điều trị.<br>Tần số chỉ để biết, không có "tần số chữa bệnh".</div>`);
  const tr = el('bat-tr', `<span class="bat-chip ban"></span><button class="nx" title="Tắt dần 2 s rồi sang bản kế trong thứ tự trộn">⏭ Bản khác</button><button class="snd" title="Bật / tắt âm thanh (nút 🔊 chung)"></button><button class="help" title="Về tần số">?</button><button class="x">⏹ Dừng nghe (Esc)</button>`);
  const br = el('bat-br', `<div class="bat-ring"><span></span></div><div class="bat-sm" style="margin-top:8px">hít 4 s · thở ra 6 s<br>(bấm để tắt / bật)</div>`);
  const now = el('bat-now', `<span class="bat-dot"></span><div><div class="t1">Cô Thanh Âm chuẩn bị…</div><div class="bat-sm t2">Ngồi thả lỏng, thở chậm</div></div><div class="bat-bw">${BAT.map((b, i) => `<span data-k="${i}" style="--c:${b.mau}" title="${b.ten} · bấm để gõ cùng">${b.not}</span>`).join('')}</div><button class="go" title="Gõ 1 tiếng bát hoà với nốt cô vừa chơi (nghỉ 1,5 s)">🔔 Gõ cùng (Space)</button>`);
  const mute = el('bat-mute', '🔇 Âm thanh đang tắt · bật 🔊 để nghe tiếng bát (cô vẫn gõ, bạn vẫn thấy gợn sáng)');
  const huds = [vig, tl, tr, br, now, mute]; let help = null;
  const dots = [...now.querySelectorAll('.bat-bw span')], ring = br.querySelector('.bat-ring'), ringT = ring.firstChild;
  const sndBtn = tr.querySelector('.snd'), drawSnd = () => { setTxt(sndBtn, sfx.on ? '🔊' : '🔇'); mute.style.display = sfx.on ? 'none' : ''; };
  const banEl = tr.querySelector('.ban'), banTxt = () => `🎵 Bản ${q.pos}/${BAN.length} · ${BAN[cur].ic} ${BAN[cur].ten} · 🔀 ngẫu nhiên · 🔁 lặp`;
  drawBan = () => setTxt(banEl, banTxt());
  // Thẻ chào, tự ẩn sau 4 s
  startBan(q.next()); drawBan();
  const hi = el('bat-hi', `<div style="font-size:34px">🎧</div><h3>Bạn đang nghe âm thanh chữa lành</h3><div>Cô Thanh Âm đang chơi bản "${BAN[cur].ic} ${BAN[cur].ten}" · ${BAN.length} bản phát ngẫu nhiên, lặp liên tục</div>
    <div class="bat-sm" style="margin-top:6px;color:#78350f">Thả lỏng vai, thở chậm theo vòng sáng. Bấm Esc hoặc "Dừng nghe" khi muốn về.</div><div class="bat-sm" style="margin-top:6px;color:#9a3412">Âm thanh giúp thư giãn, không thay thế điều trị</div>`);
  let hiAt = -1;
  drawSnd();
  // ⏭ Bản khác: bản đang phát tắt dần 2 s rồi sang bản kế (đang tắt dần thì bỏ qua bấm thêm)
  function skip() { if (closing || skipping) return; if (gap > 0) { gap = 1e-3; return; } am.fadeOut(SKIP); gap = SKIP; skipping = true; } // đang nghỉ giữa hai bản thì sang ngay
  tr.querySelector('.nx').onclick = () => skip();
  sndBtn.onclick = () => { sfx.toggle(); };
  tr.querySelector('.help').onclick = () => { if (help) { help.remove(); help = null; return; }
    help = el('bat-help', `Bát luân xa theo quy ước người bán (C Gốc → B Đỉnh đầu), Hz hiện để biết, không có cơ sở chữa bệnh. Nghiên cứu chỉ thấy dấu hiệu giúp thư giãn.<br><label style="display:block;margin-top:8px"><input type="checkbox" ${a4 === 432 ? 'checked' : ''}> Nghe thử chuẩn A4 = 432 Hz</label>`);
    help.querySelector('input').onchange = (e) => { a4 = e.target.checked ? 432 : 440; }; };
  tr.querySelector('.x').onclick = () => leave();
  br.onclick = () => br.classList.toggle('off');
  now.querySelector('.go').onclick = () => goCung();
  dots.forEach((d) => { d.onclick = () => goCung(+d.dataset.k); });
  function showNow(k, cach) { const b = BAT[k]; now.querySelector('.bat-dot').style.setProperty('--c', b.mau);
    setTxt(now.querySelector('.t1'), `${b.ten} · nốt ${b.not}${b.oct} · ${hzAt(b, a4).toFixed(1).replace('.', ',')} Hz`);
    setTxt(now.querySelector('.t2'), `${b.lx} · ${LOAI[b.loai]} · ${cach === 'xoa' ? 'xoa vành' : 'tiếng gõ'}, ngân ~${NGAN[b.loai]} s`); }

  // ---------- Một tiếng bát (cô hoặc mình) ----------
  function ring1(k, cach, vel, keo = 0, mine = false) {
    am.strike(BAT[k], cach, vel, keo); // 🔊 tắt: không tạo node, vẫn có gợn sáng
    const g = glow[k]; g.at = nowT; g.keo = cach === 'xoa' ? keo : 0; g.a = cach === 'xoa' ? 2.2 : 0.01;
    tieng++; showNow(k, cach); if (!mine) last = k;
  }
  function goCung(k) {
    if (closing || skipping || nowT - myAt < NOD) return; myAt = nowT; // đang tắt dần khi ⏭: không gõ (khỏi kéo âm lên lại)
    k = k >= 0 && k < 7 ? k : hoaNhat(last);
    ring1(k, 'go', 0.7, 0, true); const n = o.npc(); if (n) n.nod = nowT; // cô gật đầu đáp lại
  }

  // ---------- Phím: chỉ trong buổi; chặn ở pha bắt (capture) để Space / Esc không lọt sang lắc xăm, đống lá, bàn cờ, gym ----------
  const onKey = (e) => {
    if (e.target.closest?.('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return; // đang gõ chat: để nguyên
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); leave(); } // ra chỉ khi người dùng dừng (Esc / ⏹), không tự hết
    else if (e.key === ' ') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) goCung(); }
  };
  addEventListener('keydown', onKey, true);
  const onVis = () => { if (document.hidden) am.fadeOut(0.3); }; // tab ẩn: tắt nhanh; khung hình dừng nên plan cũng dừng
  document.addEventListener('visibilitychange', onVis);

  // ---------- Ra buổi ----------
  function leave() {
    if (closing) return; closing = true;
    batTick(true); // phút nghe cuối buổi lên Worker (chỉ khi tăng)
    am.fadeOut(3); // tắt dần 3 s rồi huỷ mọi oscillator (âm vẫn tắt dần sau khi camera về)
    removeEventListener('keydown', onKey, true); document.removeEventListener('visibilitychange', onVis);
    huds.forEach((h) => h.remove()); help?.remove(); hi.remove();
    v2.dispose(); for (const m of [rings, domes]) if (m) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.dispose?.(); } o.showSimple(true);
    for (const x of extras) x.c.root.removeFromParent();
    const n = o.npc(); if (n) n.drive = null;
    o.onClose();
    const n2 = Math.max(1, Math.round(st / 60)), t2 = el('bat-toast', `🌿 Đã nghe ${n2} phút · hẹn gặp lại`); setTimeout(() => t2.remove(), 2000); // toast 2 s
  }

  // ---------- Mỗi khung ----------
  let slowAt = 0;
  const api = {
    goCung, leave, skip, get st() { return st; }, get bst() { return bst; }, get plan() { return pl; }, get ban() { return cur; }, get played() { return played; }, queue: q, am, v2, get closing() { return closing; }, get tieng() { return tieng; },
    update(dt, t) {
      nowT = t; if (closing) return;
      st += dt;
      if (st >= (batMin + 1) * 60) { batMin = Math.floor(st / 60); batTick(false); } // mỗi phút nghe: batTick tự giãn ≥ 5 phút / lần gửi
      if (hiAt < 0) hiAt = t; else if (t - hiAt > HI && !hi.classList.contains('out')) { hi.classList.add('out'); setTimeout(() => hi.remove(), 700); }
      if (gap > 0) { gap -= dt; if (gap <= 0) { skipping = false; startBan(q.next()); } } // nghỉ giữa hai bản / ⏭ xong tắt dần: sang bản kế
      else { bst += dt;
        while (next < pl.length && pl[next].t <= bst) { const e = pl[next++]; ring1(e.k, e.cach, e.vel, e.keo || 0); }
        if (bst >= BAN[cur].phut * 60) gap = NGHI; } // hết bản (tiếng bát Gốc khép bản đã vang ở cuối − 8 s): nghỉ 4 s rồi sang bản kế, lặp mãi
      // tay cô: giơ 0,35 s trước nốt rồi chạm đúng lúc phát tiếng; xoa vành thì dùi đi vòng (1 vòng / 2,5 s)
      const n = o.npc(); if (n) { const e = skipping ? null : pl[next], p = skipping ? null : pl[next - 1]; let hit = 0, rub = -1, k = p?.k ?? 0;
        if (p && p.cach === 'xoa' && bst < p.t + p.keo) rub = (bst - p.t) * Math.PI * 2 / 2.5;
        else if (e && gap <= 0 && bst > e.t - 0.35) { const u = (bst - (e.t - 0.35)) / 0.35; hit = u < 0.57 ? u / 0.57 : 1 + (u - 0.57) / 0.43; k = e.k; }
        else if (p && bst - p.t < 0.6) hit = 2 * (1 - (bst - p.t) / 0.6);
        n.drive = { aim: L.bowls[k].t - L.toSE, hit, rub }; }
      placeGlow(t);
      for (const x of extras) x.c.root.position.y = x.c.root.userData.y0 + Math.sin(t * 1.2566 + x.c.root.userData.ph) * 0.015; // người nghe thở nhẹ
      const b = breathAt(st); ring.style.transform = `scale(${(0.72 + 0.28 * b.k).toFixed(3)})`; setTxt(ringT, `${b.hit ? 'Hít vào…' : 'Thở ra…'} ${b.left}`);
      if (sfx.on !== prevOn) { prevOn = sfx.on; drawSnd(); if (!prevOn) am.fadeOut(0.3); else am.fadeIn(2); } // 🔊 giữa buổi: tắt nhanh / fade in 2 s
      if (t > slowAt) { slowAt = t + 0.25;
        dots.forEach((d, i) => { const on = gk(glow[i], t) > 0.06; if (d.classList.contains('on') !== on) d.classList.toggle('on', on); });
        const me = o.me?.(); if (me && !(me.sitting && Math.hypot(me.sitting.x - o.seat.x, me.sitting.z - o.seat.z) < 0.05)) { leave(); return; } } // bị đứng dậy (đổi chỗ, sự kiện khác): rời buổi
    },
  };
  return api;
}
