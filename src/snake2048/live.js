// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bảng treo "🏆 Trận này" cho NGƯỜI ĐI NGANG bàn Rắn Công Sở (M3, 27/10/2026; không mở game): nghe tick / keyframe chủ trận đang phát cho cả bàn để biết top 5 ván đang chơi.
// Ngân sách relay: chỉ gửi `watch` khi đứng trong WATCH_R = 6 m quanh bàn; ra xa thì giữ thêm OFF_AFTER_S = 4 s rồi tắt; mọi tin `watch` (bật hay tắt)
// cách nhau ≥ GAP_S = 10 s. Ngoài `watch` KHÔNG gửi gì (không `hi`, không `need`): chưa có keyframe thì chờ keyframe định kỳ (6 s) của chủ trận.
// Chủ trận ở một mình thì không phát gì → không có bảng, bảng giữ top 5 kỷ lục như cũ. Relay ≥ 70 % (bàn đã chuyển chơi với bot) thì không watch.
import { createReplica, applyKeyframe, applyTick } from './wire.js';
import { mass } from './sim.js';
import { BUDGET } from '../budget.js';

export const LIVE = { WATCH_R: 6, OFF_AFTER_S: 4, GAP_S: 10, STALE_S: 10 };

// Top n rắn đang sống của một thế giới (bản sao hoặc thế giới chủ trận): dùng chung cho người trong bàn, người xem và người đi ngang.
export function liveRows(world, n = 5) {
  if (!world) return null;
  const hunted = world.hunt?.level ? world.hunt.targetId : 0;
  return world.snakes.filter((s) => s.alive && !s.retire && s.blocks.length).map((s) => ({ name: s.name, mass: mass(s), human: !!s.human, boss: !!s.boss, hunted: s.id === hunted })).sort((a, b) => b.mass - a.mass).slice(0, n);
}

export function createSnakeLive({ relay, name, now = () => performance.now() }) {
  let watching = false, lastWatch = -Infinity, farFor = 0, rep = null, host = null, lastAt = -Infinity, seen = false, paused = false;
  const t = () => now() / 1000;
  const usable = () => !!relay && relay.connected && relay.has?.('snake') && !(relay.budget >= BUDGET.block) && !relay.saving; // cùng mốc chuyển bot của bàn (85 %)
  function watch(on) {
    if (!relay?.connected) return;
    relay.send({ t: 'watch', table: 'snake', on }); watching = on; lastWatch = t();
    if (!on) { rep = null; host = null; }
  }
  // Mỗi khung (main.js): `d` = khoảng cách (m) từ nhân vật mình tới tâm bàn.
  function update(dt, d) {
    if (paused) return;
    if (watching && !relay?.connected) { watching = false; rep = null; host = null; } // relay nối lại thì quên watch cũ
    farFor = d <= LIVE.WATCH_R ? 0 : farFor + dt;
    const gapOk = t() - lastWatch >= LIVE.GAP_S;
    if (!watching && d <= LIVE.WATCH_R && usable() && gapOk) watch(true);
    else if (watching && (farFor >= LIVE.OFF_AFTER_S || !usable()) && gapOk) watch(false);
  }
  function onMessage(m) {
    if (paused || !watching || m?.t !== 'snk' || (m.k !== 'kf' && m.k !== 'st') || m.from === name) return;
    const d = m.d || {};
    if (d.e == null) return;
    if (host && host.name !== m.from && d.e < host.e) return; // chủ trận cũ (kỷ thấp hơn) còn phát: bỏ
    if (!host || host.name !== m.from || host.e !== d.e) { host = { name: m.from, e: d.e }; if (m.k !== 'kf') rep = null; }
    if (m.k === 'kf') { rep = rep || createReplica(); applyKeyframe(rep, d, name); }
    else if (rep) applyTick(rep, d, name, 0); // tick nhắc rắn chưa biết: chờ keyframe định kỳ, không xin
    else return;
    rep.events.length = 0; lastAt = t(); seen = true;
  }
  return {
    update, onMessage,
    // Game mở (người trong bàn / người xem tự vẽ bảng từ ván của mình, game tự watch): tạm dừng, không gửi gì. Game đóng (đã gửi watch off): tiếp tục, tính như vừa watch.
    pause() { paused = true; watching = false; rep = null; host = null; },
    resume() { if (!paused) return; paused = false; watching = false; lastWatch = t(); farFor = 0; },
    get rows() { return rep && t() - lastAt < LIVE.STALE_S ? liveRows(rep) : null; },
    get watching() { return watching; },
    get seen() { return seen; },
  };
}
