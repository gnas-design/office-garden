// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ máy máy chạy (thiết kế gym): giữ Space tăng tốc, nhả giảm, có quán tính; thước dọc có dải xanh.
// pace (giữ nhịp theo đoạn) · trail (địa hình, ↑ nhảy vũng) · hiit (nước rút ngắt quãng) · music (Chạy theo nhạc: tốc phải khớp BPM bài đang phát,
// đổi bài là đổi tốc). Mọi dạng: 5 s cuối "NƯỚC RÚT!" (PT chạy song song máy bên, không đổi luật đạt). Sự kiện o.fx: song, splash, sprint.
import { clamp, J, JC, starsOf, mmss, clear, vGauge, text, bar } from './kit.js';

// Bài cho dạng Chạy theo nhạc: [tên, BPM, tâm dải tốc 0..1, giây].
export const SONGS = [['Lo-fi đi bộ', 96, 0.28, 14], ['Pop sôi động', 124, 0.52, 14], ['EDM bùng nổ', 148, 0.76, 13], ['Pop sôi động', 124, 0.52, 14], ['Lo-fi đi bộ', 96, 0.28, 13], ['EDM bùng nổ', 148, 0.76, 14]];
const SEG = [['Đi bộ', 0.25, 12], ['Chạy', 0.5, 14], ['Nhanh', 0.72, 12], ['Chạy', 0.5, 14], ['Đi bộ', 0.25, 11], ['Nhanh', 0.72, 12]];
export function make(q, o) {
  const hard = o.hard || 1, m = q.mode, e = { t: 0, res: null, hold: false, drive: { speed: 1 } };
  const end = (ok, why, r = 1, pass = 0.7) => { if (!e.res) e.res = { ok, stars: ok ? starsOf(r, pass) : 0, why }; };
  const say = (s, c) => o.say?.(s, c), fx = (k, v) => o.fx?.(k, v);
  let v = 0.1, spd = 0, tin = 0, tall = 0, red = 0, jumps = 0, rounds = [], lastBand = '', sprint = false, beatAt = 0;
  const W = 0.1 / hard; // nửa bề rộng dải xanh, chặt dần theo nấc
  const puddles = [22, 47, 72].map((at) => ({ at, s: 0 }));
  const dur = q.sec;
  const seg = (list, i0 = 2) => { let k = e.t, i = 0; while (k >= list[i % list.length][i0]) k -= list[i++ % list.length][i0]; return { s: list[i % list.length], since: k }; };
  const band = () => {
    if (m === 'pace') { const { s, since } = seg(SEG); return { c: s[1], name: s[0], since }; }
    if (m === 'music') { const { s, since } = seg(SONGS, 3); return { c: s[2], name: `♪ ${s[0]} · ${s[1]} BPM`, since, bpm: s[1] }; }
    if (m === 'trail') { const c = 0.5 + 0.22 * Math.sin((e.t / 15) * Math.PI); return { c, name: Math.cos((e.t / 15) * Math.PI) > 0 ? 'Lên dốc' : 'Xuống dốc', since: 9 }; }
    const r = Math.floor(e.t / 20), k = e.t % 20; return k < 10 ? { c: 0.9, name: `Hiệp ${r + 1}: NƯỚC RÚT`, since: k, sprint: 1, r } : { c: 0.2, name: `Hiệp ${r + 1}: nghỉ`, since: k - 10, r };
  };
  e.down = (k) => {
    if (k === 'space') e.hold = true;
    if (k === 'up' && m === 'trail') { const p = puddles.find((x) => !x.s && Math.abs(x.at - e.t) < 0.5); if (p) { const j = J(e.t - p.at, 1.4); p.s = j ? 1 : -1; if (j) jumps++; say(j ? 'Nhảy qua! 💦' : 'Ùm!', j ? JC[2] : JC[0]); o.sfx?.(j ? 'hit' : 'miss'); fx('splash', j); } }
  };
  e.up = (k) => { if (k === 'space') e.hold = false; };
  e.step = (dt) => {
    e.t += dt;
    spd += ((e.hold ? 0.42 : -0.36) * hard - spd) * Math.min(1, dt * 3);
    v = clamp(v + spd * dt);
    e.drive.speed = 0.3 + v * 2.2; e.drive.lean = v; // nghiêng người theo tốc (hoạt ảnh: dev 2)
    const b = band();
    if (b.name !== lastBand) { lastBand = b.name; o.sfx?.('tick'); if (m === 'music') { fx('song', b.bpm); say(`Đổi bài: ${b.bpm} BPM`, '#a5f3fc'); } }
    if (m === 'music' && e.t - beatAt >= 60 / b.bpm) { beatAt = e.t; o.sfx?.('beat'); e.beatAt = e.t; }
    if (!sprint && e.t >= dur - 5) { sprint = true; fx('sprint'); say('NƯỚC RÚT 5 s!', '#f472b6'); }
    if (m === 'hiit') {
      const R = (rounds[b.r] ||= { a: 0, keep: 0, kt: 0, b: 0 });
      if (b.sprint) { if (b.since <= 3 && v >= 0.85) R.a = 1; if (b.since > 3) { R.kt += dt; if (v >= 0.8) R.keep += dt; } }
      else if (b.since <= 3 && v <= 0.35) R.b = 1;
    } else {
      if (b.since > 2) { tall += dt; if (Math.abs(v - b.c) <= W) tin += dt; }
      if (m === 'pace' || m === 'music') { red = v > 0.9 ? red + dt : 0; if (red > 2) o.warn?.('trip'); if (red > 3) { o.ev?.('trip'); return end(false, 'Vấp ngã! Vượt vạch đỏ quá 3 s'); } }
      if (m === 'trail') for (const p of puddles) if (!p.s && e.t > p.at + 0.5) { p.s = -1; say('Lỡ vũng!', JC[0]); }
    }
    if (e.t >= dur) {
      if (m === 'hiit') { const okN = rounds.filter((R) => R.a && R.b && R.keep >= R.kt * 0.7).length; return end(okN >= 3, `${okN}/4 hiệp đúng cả hai pha`, okN / 4, 0.75); }
      const r = tall ? tin / tall : 0, need = m === 'trail' ? 0.65 : 0.7;
      return end(r >= need && (m !== 'trail' || jumps >= 2), `Trong dải ${Math.round(r * 100)} %${m === 'trail' ? ` · ${jumps}/3 vũng` : ''}`, r, need);
    }
  };
  e.gauge = (g, w, h) => { clear(g, w, h); const b = band(); vGauge(g, w, h, v, [...(m === 'pace' || m === 'music' ? [[0.9, 1, 'rgba(239,68,68,.45)']] : []), [clamp(b.c - W), clamp(b.c + W), 'rgba(34,197,94,.55)']]); };
  e.lane = (g, w, h) => {
    clear(g, w, h); g.fillStyle = 'rgba(15,23,42,.85)'; g.fillRect(0, 0, w, h); const b = band();
    if (m === 'trail') {
      g.strokeStyle = '#4ade80'; g.lineWidth = 2; g.beginPath();
      for (let x = 0; x <= w; x += 4) { const tt = e.t + (x - 40) / 30, y = h - 40 - 22 * Math.cos((tt / 15) * Math.PI); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      for (const p of puddles) { const x = 40 + (p.at - e.t) * 30; if (x > -10 && x < w + 10) { g.fillStyle = p.s > 0 ? '#22c55e' : p.s < 0 ? '#ef4444' : '#38bdf8'; g.fillRect(x - 8, h - 30, 16, 6); if (!p.s) text(g, '↑ nhảy', x, h - 42, 11, '#7dd3fc', 'center', 900); } }
      text(g, '🏃', 40, h - 52, 18); text(g, b.name, w - 6, 10, 12, '#94a3b8', 'right');
    } else if (m === 'hiit') {
      const cw = (w - 16) / 4;
      for (let i = 0; i < 4; i++) { const R = rounds[i], done = e.t >= (i + 1) * 20, okR = R && R.a && R.b && R.keep >= R.kt * 0.7; g.fillStyle = !done ? (i === b.r ? '#475569' : '#1e293b') : okR ? '#16a34a' : '#b91c1c'; g.fillRect(8 + i * cw, 10, cw - 8, 22); }
      text(g, b.name, w / 2, 52, 15, b.sprint ? '#f87171' : '#86efac', 'center', 800); bar(g, 20, h - 14, w - 40, 6, b.since / 10, b.sprint ? '#ef4444' : '#22c55e');
    } else {
      text(g, sprint ? 'NƯỚC RÚT!' : b.name.toUpperCase(), w / 2, 30, m === 'music' ? 17 : 22, sprint ? '#f472b6' : '#86efac', 'center', 900);
      bar(g, 20, 58, w - 40, 6, b.since / (m === 'music' ? seg(SONGS, 3).s[3] : 14), '#38bdf8');
      if (m === 'music') { const k = Math.max(0, 1 - (e.t - (e.beatAt || 0)) * 4); g.fillStyle = `rgba(253,224,71,${0.25 + 0.75 * k})`; g.beginPath(); g.arc(w / 2, 76, 5 + 3 * k, 0, 7); g.fill(); }
    }
  };
  e.beat = m === 'music' ? () => { const b = band(); return { u: ((e.t - (e.beatAt || 0)) * b.bpm) / 60 }; } : null;
  e.stat = () => (m === 'hiit' ? { big: mmss(dur - e.t), label: 'CÒN', sub: `${q.name} · vào đỏ trong 3 s rồi giữ` } : { big: `${Math.round(tall ? (tin / tall) * 100 : 0)} %`, label: 'TRONG DẢI', sub: `${q.name}${m === 'trail' ? ` · vũng ${jumps}/3` : ''} · ${mmss(dur - e.t)}` });
  e.cue = () => ({ c: band().c, w: W, puddle: puddles.find((x) => !x.s)?.at, v }); // cho bot kiểm thử / QA
  const SP = ['space', 'ĐÈ SPACE', 'giữ = tăng tốc · nhả = giảm'], UPK = ['up', 'NHẢY LÊN', 'qua vũng nước', '↑'];
  e.gkeys = m === 'trail' ? [SP, UPK] : [SP];
  e.howto = { goal: m === 'hiit' ? 'Lúc "NƯỚC RÚT": đè Space cho kim lên vùng đỏ trên cùng. Lúc "nghỉ": nhả Space cho kim xuống thấp.' : m === 'music' ? 'Giữ kim trong vùng xanh của thanh bên trái. Bài nhanh thì vùng xanh lên cao, bài chậm thì xuống thấp.' : `Giữ kim (vạch trắng) trong vùng xanh của thanh bên trái đến hết ${dur} giây.${m === 'trail' ? ' Thấy vũng nước tới thì bấm ↑ để nhảy.' : ''}`, keys: e.gkeys, demo: 'gauge' };
  e.goal = () => (m === 'hiit' ? { text: `Còn ${Math.ceil(dur - e.t)} s · hiệp đúng ${rounds.filter((R) => R.a && R.b && R.keep >= R.kt * 0.7).length}/4 (cần 3)`, p: e.t / dur } : { text: `Còn ${Math.ceil(dur - e.t)} s · trong vùng xanh ${Math.round(tall ? (tin / tall) * 100 : 0)} % (cần ${m === 'trail' ? 65 : 70} %)${m === 'trail' ? ` · vũng ${jumps}/3` : ''}`, p: e.t / dur });
  e.tip = () => {
    const b = band(), pd = m === 'trail' && puddles.find((x) => !x.s && x.at - e.t < 3 && x.at - e.t > -0.5);
    if (pd) return pd.at - e.t < 0.5 ? ['↑ NHẢY BÂY GIỜ!', '#38bdf8'] : [`Vũng nước sau ${Math.ceil(pd.at - e.t)} s: chuẩn bị ↑`, '#93c5fd'];
    if (m === 'hiit') return b.sprint ? (v < 0.85 ? ['ĐÈ SPACE! lên vùng đỏ', '#fbbf24'] : ['Giữ nguyên, tốt lắm!', '#86efac']) : v > 0.35 ? ['NHẢ SPACE! nghỉ đi', '#93c5fd'] : ['Nghỉ… tốt!', '#86efac'];
    if (v > 0.9 && m !== 'trail') return ['NHẢ BỚT! sắp vấp', '#f87171'];
    return v < b.c - W ? ['GIỮ SPACE! chậm quá', '#fbbf24'] : v > b.c + W ? ['NHẢ BỚT! nhanh quá', '#fca5a5'] : ['Tốt! giữ nhịp này', '#86efac'];
  };
  e.hint = m === 'trail' ? [['Space', 'giữ = nhanh'], ['↑', 'nhảy vũng']] : [['Space', m === 'music' ? 'giữ = nhanh · khớp tốc với nhạc' : 'giữ = nhanh, nhả = chậm']];
  return e;
}
