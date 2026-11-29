// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Splendor 2–4 người: toàn bộ luật chạy trên Convex, client chỉ gửi hành động.
// Trạng thái ván (1 bàn duy nhất) nằm trong bảng `splendor`; bộ bài úp chỉ server biết.
// Bot (chủ bàn thêm trong sảnh, tối đa đủ 4 ghế): đi bằng convex/splendorBot.js, chạy qua scheduler sau BOT_DELAY_MS.
// Ván có bot không tính Elo. Đang chơi với bot mà có người lạ tới: người đó xin vào (`requests`), chủ bàn đồng ý thì
// cả bàn về sảnh (bỏ bot) để mọi người cùng sẵn sàng.
import { query, mutation, internalMutation } from './_generated/server';
import { internal } from './_generated/api';
import { v, ConvexError } from 'convex/values';
import { requireUser } from './auth.js';
import { chooseBotMove, chooseDiscard } from './splendorBot.js';
import { chooseHardMove, chooseHardDiscard } from './splendorBotHard.js';
import { CARDS, CARD_BY_ID, NOBLES, NOBLE_BY_ID, COLORS, TOKENS_FOR, WIN_POINTS, MAX_TOKENS, MAX_RESERVED, ABANDON_MS, TURN_MS, AFK_TURNS, ASK_MS, STALE_MS, HEARTBEAT_WRITE_MS } from '../src/splendorData.js';

const BOT_DELAY_MS = 1200; // bot "suy nghĩ" bấy nhiêu rồi mới đi, để người xem kịp theo dõi
const BOT_NAMES = ['🤖 Ruby', '🤖 Sapphire', '🤖 Emerald', '🤖 Onyx'];
const MAX_REQUESTS = 3;
const REQUEST_TTL_MS = 120_000; // yêu cầu xin vào tự hết hạn (người xin đóng tab, chủ bàn không trả lời)
const zero = () => ({ w: 0, b: 0, g: 0, r: 0, k: 0 });
const total = (t) => Object.values(t).reduce((s, n) => s + n, 0);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const fail = (msg) => { throw new ConvexError(msg); };

async function current(ctx) { return ctx.db.query('splendor').first(); }
const idx = (doc, email) => doc?.players.findIndex((p) => p.email === email) ?? -1;
// Bot luôn sẵn sàng và không bị dọn vì im lặng.
const newPlayer = (user) => ({ email: user.email, name: user.name, tokens: { ...zero(), gold: 0 }, bonus: zero(), cards: [], reserved: [], nobles: [], points: 0, lastSeen: Date.now(), left: false, ready: !!user.bot, ...(user.bot ? { bot: true, ...(user.level === 'easy' || user.level === 'hard' ? { level: user.level } : {}) } : {}) });
// Mức bot: 'hard' (mặc định khi thêm bot từ 06/11/2026, convex/splendorBotHard.js) hoặc 'easy' (bot cũ). Bot cũ không có level = Dễ.
const isHard = (p) => p.bot && p.level === 'hard';
const humans = (doc) => doc.players.filter((p) => !p.bot);
const fresh = (p) => p.bot || Date.now() - p.lastSeen < STALE_MS;
const abandoned = (doc) => doc.status === 'playing' && Date.now() - doc.updatedAt > ABANDON_MS;
// Host rời / bị dọn thì người thật đầu danh sách làm host (không thì không ai bấm Bắt đầu được).
const fixHost = (doc) => { if (!humans(doc).some((p) => p.email === doc.host) && !doc.asking?.some((a) => a.email === doc.host)) doc.host = humans(doc)[0]?.email ?? doc.host; };
const pushLog = (doc, text) => { doc.log = [...doc.log.slice(-14), text]; };

function startGame(doc) {
  const n = doc.players.length;
  const per = TOKENS_FOR[n];
  const decks = { 1: shuffle(CARDS.filter((c) => c.tier === 1).map((c) => c.id)), 2: shuffle(CARDS.filter((c) => c.tier === 2).map((c) => c.id)), 3: shuffle(CARDS.filter((c) => c.tier === 3).map((c) => c.id)) };
  const market = { 1: decks[1].splice(0, 4), 2: decks[2].splice(0, 4), 3: decks[3].splice(0, 4) };
  const players = shuffle([...doc.players]).map((p) => ({ ...newPlayer(p), name: p.name }));
  return {
    ...doc,
    status: 'playing',
    players,
    requests: [],
    moveNo: (doc.moveNo || 0) + 1, // tăng mãi (không về 0) để lịch bot của ván trước không chạy nhầm sang ván này
    bank: { w: per, b: per, g: per, r: per, k: per, gold: 5 },
    decks, market,
    nobles: shuffle(NOBLES.map((x) => x.id)).slice(0, n + 1),
    turn: 0, round: 1, lastRound: false, pending: null, winner: null,
    log: [`Ván mới: ${n} người chơi. ${players[0]?.name ?? ''} đi trước.`],
    updatedAt: Date.now(),
  };
}

// Kết thúc lượt: xét quý tộc, mốc 15 điểm, chuyển lượt, kết thúc ván khi hết vòng cuối.
// Người vừa rời bàn đúng lượt mình (leaveGame) chỉ được chuyển lượt, không xét quý tộc / mốc 15 điểm.
function endTurn(doc) {
  const me = doc.players[doc.turn];
  const noble = !me.left && doc.nobles.map((id) => NOBLE_BY_ID[id]).find((nb) => COLORS.every((c) => me.bonus[c] >= nb.req[c]));
  if (noble) {
    doc.nobles = doc.nobles.filter((id) => id !== noble.id);
    me.nobles.push(noble.id);
    me.points += noble.points;
    pushLog(doc, `👑 Quý tộc ghé thăm ${me.name} (+3)`);
  }
  if (!me.left && me.points >= WIN_POINTS && !doc.lastRound) {
    doc.lastRound = true;
    pushLog(doc, `🏁 ${me.name} đạt ${me.points} điểm — vòng cuối!`);
  }
  // Chuyển lượt (bỏ qua người đã rời bàn).
  let next = doc.turn, guard = 0;
  do { next = (next + 1) % doc.players.length; guard++; } while (doc.players[next].left && guard <= doc.players.length);
  const wrapped = next <= doc.turn;
  if (wrapped) doc.round++;
  if (wrapped && doc.lastRound) {
    doc.status = 'over';
    const alive = doc.players.filter((p) => !p.left);
    alive.sort((a, b) => b.points - a.points || a.cards.length - b.cards.length);
    doc.winner = alive[0]?.name ?? null;
    doc.requests = []; // ván xong: người xin vào chỉ cần vào sảnh ván sau
    pushLog(doc, `🏆 ${doc.winner} thắng với ${alive[0]?.points} điểm!`);
  } else doc.turn = next;
  doc.moveNo = (doc.moveNo || 0) + 1;
  doc.updatedAt = Date.now();
}

// Vượt 10 token -> phải trả bớt trước khi hết lượt.
function finishOrDiscard(doc) {
  const me = doc.players[doc.turn];
  if (total(me.tokens) > MAX_TOKENS) { doc.pending = { type: 'discard', count: total(me.tokens) - MAX_TOKENS }; doc.updatedAt = Date.now(); }
  else endTurn(doc);
}

async function myTurn(ctx, token) {
  const user = await requireUser(ctx, token);
  const doc = await current(ctx);
  if (!doc || doc.status !== 'playing') fail('Ván chưa bắt đầu');
  const i = idx(doc, user.email);
  if (i < 0) fail('Bạn không ở bàn này');
  if (doc.turn !== i) fail('Chưa tới lượt bạn');
  doc.players[i].timeouts = 0; // tự đi được một nước: không còn tính là vắng
  return { doc, i, me: doc.players[i] };
}
// JSON không phụ thuộc thứ tự khoá: Convex trả object với khoá đã xếp theo bảng chữ cái, nên so JSON.stringify thường luôn lệch.
const canon = (v) => (Array.isArray(v) ? `[${v.map(canon).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}` : JSON.stringify(v ?? null));
// Tóm tắt cho nhãn trên bàn (splendorLabel). doc null = bàn đã xoá. Giống hệt bản cũ thì không ghi.
async function setLabel(ctx, doc) {
  const row = await ctx.db.query('splendorLabel').first();
  const data = doc && { status: doc.status, winner: doc.winner ?? null, players: doc.players.map((p) => ({ name: p.name, email: p.email, points: p.points, left: !!p.left, bot: !!p.bot })) };
  if (!data) { if (row) await ctx.db.delete(row._id); return; }
  if (row && canon(row.data) === canon(data)) return;
  if (row) await ctx.db.replace(row._id, { data }); else await ctx.db.insert('splendorLabel', { data });
}
// Chạy một lần sau khi deploy (bàn đang có từ trước chưa có bản ghi splendorLabel): npx convex run --prod splendor:syncLabel
export const syncLabel = internalMutation({ args: {}, handler: async (ctx) => setLabel(ctx, await current(ctx)) });
// Xoá bàn (kèm tóm tắt nhãn).
async function dropTable(ctx, id) {
  await ctx.db.delete(id);
  await setLabel(ctx, null);
}
async function save(ctx, doc) {
  if (doc.status === 'over' && !doc.recorded) {
    await recordResult(ctx, doc);
    doc.recorded = true;
    // Ván vừa xong: ai còn ở bàn tính như vừa thấy (đang chơi không ghi lastSeen), sau đó heartbeat giữ chỗ khi xem kết quả.
    for (const p of doc.players) if (!p.left) p.lastSeen = Date.now();
  }
  if (doc.requests?.length) doc.requests = doc.requests.filter((r) => Date.now() - r.at < REQUEST_TTL_MS);
  // Tới lượt bot: hẹn bot đi. Mỗi nước (moveNo) chỉ hẹn một lần dù save được gọi nhiều lần.
  const botTurn = doc.status === 'playing' && doc.players[doc.turn]?.bot && !doc.players[doc.turn].left;
  const schedule = botTurn && doc.botFor !== doc.moveNo;
  if (schedule) doc.botFor = doc.moveNo;
  // Tới lượt người thật: hẹn đồng hồ TURN_MS (mỗi nước một lần; trả token thừa vẫn tính trong cùng lượt).
  const humanTurn = doc.status === 'playing' && doc.players[doc.turn] && !doc.players[doc.turn].bot && !doc.players[doc.turn].left;
  const timer = humanTurn && doc.timerFor !== doc.moveNo;
  if (timer) { doc.timerFor = doc.moveNo; doc.turnAt = Date.now(); }
  // Ván vừa xong: hẹn hết giờ trả lời "Chơi ván tiếp không?" (mỗi ván một lần).
  const ask = doc.status === 'over' && doc.askFor !== doc.moveNo;
  if (ask) { doc.askFor = doc.moveNo; doc.askUntil = Date.now() + ASK_MS; }
  const { _id, _creationTime, ...rest } = doc;
  void _creationTime;
  await ctx.db.replace(_id, rest);
  await setLabel(ctx, doc);
  if (ask) await ctx.scheduler.runAfter(ASK_MS + 500, internal.splendor.askTimeout, { moveNo: doc.moveNo });
  if (schedule) await ctx.scheduler.runAfter(BOT_DELAY_MS, internal.splendor.botTurn, { moveNo: doc.moveNo });
  if (timer) await ctx.scheduler.runAfter(TURN_MS, internal.splendor.turnTimeout, { moveNo: doc.moveNo });
}

// ---------------------------------------------------------------------------
// Bảng xếp hạng: Elo theo từng cặp người chơi (K = 32), xếp hạng ván theo điểm, hoà thì ít thẻ hơn xếp trên.
// Người rời giữa ván (tự bấm hoặc vắng AFK_TURNS lượt) từ vòng LEAVE_ELO_ROUND trở đi xếp dưới mọi người còn lại (rời sau xếp
// trên rời trước); rời sớm hơn thì không tính (bấm nhầm đầu ván). Còn đúng một người thì người đó thắng mặc định.
// ---------------------------------------------------------------------------
const K = 32, LEAVE_ELO_ROUND = 3;
export const START_ELO = 1000; // Elo cơ bản (top3 resetIdle kéo về mức này)
async function recordResult(ctx, doc) {
  if (doc.players.some((p) => p.bot)) return; // ván có bot: chơi tập, không tính Elo/lịch sử
  const alive = doc.players.filter((p) => !p.left).sort((a, b) => b.points - a.points || a.cards.length - b.cards.length);
  const quit = doc.players.filter((p) => p.left && (p.leftRound ?? 0) >= LEAVE_ELO_ROUND).sort((a, b) => (b.leftAt ?? 0) - (a.leftAt ?? 0));
  const ranked = [...alive, ...quit];
  if (!alive.length || ranked.length < 2) return;
  const stats = await Promise.all(ranked.map(async (p) => {
    const row = await ctx.db.query('splendorStats').withIndex('by_email', (q) => q.eq('email', p.email)).unique();
    return row || { email: p.email, name: p.name, games: 0, wins: 0, elo: START_ELO, points: 0 };
  }));
  const n = ranked.length;
  const deltas = ranked.map((p, i) => {
    let sum = 0;
    ranked.forEach((q, j) => {
      if (i === j) return;
      const score = i < j ? 1 : 0; // xếp trên = thắng cặp đó (không có hoà vì đã phân hạng)
      const expected = 1 / (1 + 10 ** ((stats[j].elo - stats[i].elo) / 400));
      sum += score - expected;
    });
    return Math.round((K * sum) / (n - 1));
  });
  const entries = [];
  for (let i = 0; i < n; i++) {
    const p = ranked[i], st = stats[i];
    const next = { email: p.email, name: p.name, games: st.games + 1, wins: st.wins + (i === 0 ? 1 : 0), elo: st.elo + deltas[i], points: st.points + p.points, updatedAt: Date.now() };
    if (st._id) await ctx.db.patch(st._id, next); else await ctx.db.insert('splendorStats', next);
    entries.push({ email: p.email, name: p.name, points: p.points, cards: p.cards.length, place: i + 1, eloBefore: st.elo, eloAfter: st.elo + deltas[i] });
  }
  await ctx.db.insert('splendorGames', { at: Date.now(), winner: ranked[0].name, players: entries });
}

export const leaderboard = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireUser(ctx, token);
    const rows = await ctx.db.query('splendorStats').withIndex('by_elo').order('desc').take(10);
    const games = await ctx.db.query('splendorGames').order('desc').take(5);
    return {
      top: rows.map((r) => ({ name: r.name, elo: r.elo, games: r.games, wins: r.wins })),
      recent: games.map((g) => ({ at: g.at, winner: g.winner, players: g.players.map(({ email, ...p }) => { void email; return p; }) })),
    };
  },
});

// ---------------------------------------------------------------------------
export const get = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await requireUser(ctx, token);
    const doc = await current(ctx);
    if (!doc) return null;
    const { _id, _creationTime, decks, ...rest } = doc;
    void _id; void _creationTime;
    return {
      ...rest,
      deckCounts: { 1: decks[1].length, 2: decks[2].length, 3: decks[3].length },
      // Thẻ giữ của người khác luôn úp (null, chỉ lộ số lượng), kể cả thẻ giữ từ hàng bài đang mở; người xem cũng vậy.
      players: rest.players.map((p) => (p.email === user.email ? p : { ...p, reserved: p.reserved.map(() => null), openReserved: undefined })),
      youIndex: idx(doc, user.email),
    };
  },
});

// Nhãn trên bàn cho người ở xa (không theo dõi splendor:get): tóm tắt nhỏ, chỉ đổi khi người / điểm / trạng thái đổi.
// youIn: mình đang có ghế (chưa rời) -> client theo dõi splendor:get để tự mở lại bàn (vd. tải lại trang giữa ván).
export const label = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await requireUser(ctx, token);
    const row = await ctx.db.query('splendorLabel').first();
    if (!row) return null;
    const { status, winner, players } = row.data;
    return { status, winner, players: players.map(({ email, ...p }) => { void email; return p; }), youIn: players.some((p) => p.email === user.email && !p.left) };
  },
});

export const join = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await requireUser(ctx, token);
    let doc = await current(ctx);
    if (doc && idx(doc, user.email) >= 0) {
      doc.players[idx(doc, user.email)].lastSeen = Date.now();
      doc.players[idx(doc, user.email)].left = false;
      doc.players[idx(doc, user.email)].timeouts = 0;
      delete doc.players[idx(doc, user.email)].leftRound; // vào lại giữa ván: không còn tính là người rời (Elo)
      delete doc.players[idx(doc, user.email)].leftAt;
      if (abandoned(doc)) doc.updatedAt = Date.now(); // người của ván quay lại: ván không còn bỏ dở, người lạ chưa xoá được
      await save(ctx, doc);
      return;
    }
    // Ván bỏ dở (không ai đi nước nào trong ABANDON_MS, ví dụ người chơi rớt mạng): bỏ ván cũ, mở bàn mới cho mình.
    if (doc && abandoned(doc)) doc = null;
    if (doc && doc.status === 'playing') {
      // Đang chơi với bot: xin vào, chủ bàn quyết định có mở ván mới cùng mình không.
      if (!doc.players.some((p) => p.bot)) fail('Ván đang diễn ra, chờ ván sau nhé');
      const requests = (doc.requests || []).filter((r) => r.email !== user.email && Date.now() - r.at < REQUEST_TTL_MS);
      if (requests.length >= MAX_REQUESTS) fail('Đang có nhiều người xin vào, chờ chút nhé');
      doc.requests = [...requests, { email: user.email, name: user.name, at: Date.now() }];
      pushLog(doc, `🙋 ${user.name} xin vào bàn`);
      await save(ctx, doc);
      return 'requested';
    }
    if (doc && doc.status === 'over') {
      // Ván cũ xong mà còn người ở bàn (đang xem kết quả): cả bàn về sảnh kèm người mới, không xoá bàn của họ.
      // Đủ 4 ghế thì bỏ bớt bot nhường chỗ cho người thật.
      // Chỉ tính người còn ở bàn thật (heartbeat khi xem kết quả); người đã đóng tab không bị kéo vào sảnh mới làm host ma.
      const stayHumans = doc.players.filter((p) => !p.left && !p.bot && fresh(p)), stayBots = doc.players.filter((p) => !p.left && p.bot);
      if (stayHumans.length >= 4) fail('Bàn đã đủ 4 người'); // không xoá bàn của 4 người đang xem kết quả
      if (stayHumans.length) {
        const people = [...stayHumans, { email: user.email, name: user.name }];
        const players = [...people, ...stayBots.slice(0, 4 - people.length)].map((p) => ({ ...newPlayer(p), name: p.name }));
        await save(ctx, { ...lobbyOf(doc, players), log: [`${user.name} vào bàn, chờ mọi người sẵn sàng`] });
        return;
      }
      doc = null; // không còn người thật ở bàn -> mở bàn mới
    }
    if (!doc) {
      const old = await current(ctx);
      if (old) await ctx.db.delete(old._id);
      // Giữ moveNo cũ (tăng tiếp); không có bàn cũ (đã bị xoá) thì bắt đầu từ mốc thời gian, để lịch botTurn / turnTimeout
      // còn treo của bàn đã xoá không khớp nhầm nước của ván mới.
      const fresh0 = { status: 'lobby', host: user.email, players: [newPlayer(user)], bank: { ...zero(), gold: 0 }, decks: { 1: [], 2: [], 3: [] }, market: { 1: [], 2: [], 3: [] }, nobles: [], turn: 0, round: 0, lastRound: false, pending: null, winner: null, log: [`${user.name} mở bàn Splendor`], updatedAt: Date.now(), moveNo: old?.moveNo ?? Date.now() };
      await ctx.db.insert('splendor', fresh0);
      await setLabel(ctx, fresh0);
      return;
    }
    // Dọn người im lặng trong sảnh (bot thì không).
    doc.players = doc.players.filter(fresh);
    // Đủ 4 ghế mà còn bot: bot cuối nhường ghế cho người thật.
    if (doc.players.length >= 4) {
      const bot = doc.players.findLastIndex((p) => p.bot);
      if (bot < 0) fail('Bàn đã đủ 4 người');
      pushLog(doc, `${doc.players[bot].name} nhường ghế`);
      doc.players.splice(bot, 1);
    }
    const wasAsked = doc.asking?.some((a) => a.email === user.email);
    if (wasAsked) { doc.asking = doc.asking.filter((a) => a.email !== user.email); if (!doc.asking.length) { delete doc.asking; delete doc.lastOver; delete doc.askUntil; } }
    doc.players.push({ ...newPlayer(user), ...(wasAsked ? { ready: true } : {}) });
    fixHost(doc);
    pushLog(doc, `${user.name} vào bàn`);
    await save(ctx, doc);
  },
});

export const leave = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await requireUser(ctx, token);
    await leaveByEmail(ctx, user.email);
  },
});
// Người i rời ván đang chơi (tự bấm rời hoặc vắng quá AFK_TURNS lượt): chỉ đánh dấu left.
async function leaveGame(ctx, doc, i, text) {
  const email = doc.players[i].email;
  doc.players[i].left = true;
  doc.players[i].leftRound = doc.round; // recordResult: rời từ vòng LEAVE_ELO_ROUND thì vẫn tính Elo, xếp cuối
  doc.players[i].leftAt = Date.now();
  pushLog(doc, text);
  // Không còn người thật: dọn bàn luôn, không để bot chơi với nhau mãi.
  if (!humans(doc).some((p) => !p.left)) { await dropTable(ctx, doc._id); return; }
  const alive = doc.players.filter((p) => !p.left);
  if (alive.length < 2) { doc.status = 'over'; doc.winner = alive[0]?.name ?? null; doc.requests = []; pushLog(doc, 'Ván kết thúc vì không đủ người'); }
  else if (doc.turn === i) { doc.pending = null; endTurn(doc); }
  if (doc.host === email) doc.host = humans(doc).find((p) => !p.left)?.email ?? doc.host;
  await save(ctx, doc);
}
async function leaveByEmail(ctx, email) {
  const doc = await current(ctx);
  if (!doc) return;
  // Người đang xin vào thì chỉ huỷ yêu cầu.
  if (doc.requests?.some((r) => r.email === email)) { doc.requests = doc.requests.filter((r) => r.email !== email); await save(ctx, doc); return; }
  // Người đang được hỏi "chơi tiếp" (bàn đã về sảnh) mà rời thì coi như trả lời Không.
  if (doc.asking?.some((a) => a.email === email)) { await dropAsked(ctx, doc, email); return; }
  const i = idx(doc, email);
  if (i < 0) return;
  if (doc.status === 'playing') return leaveGame(ctx, doc, i, `${doc.players[i].name} rời bàn`);
  doc.players.splice(i, 1);
  if (!humans(doc).length && !doc.asking?.length) { await dropTable(ctx, doc._id); return; } // còn người chờ trả lời "chơi tiếp" thì giữ bàn
  if (doc.host === email) doc.host = humans(doc)[0].email;
  await save(ctx, doc);
}
export const leaveByToken = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    let user;
    try { user = await requireUser(ctx, token); } catch { return; }
    const doc = await current(ctx);
    // Đang chơi thì giữ chỗ (chỉ rời khi tự bấm); nhưng người đang xin vào thì huỷ yêu cầu.
    if (doc?.status === 'lobby' || doc?.requests?.some((r) => r.email === user.email)) await leaveByEmail(ctx, user.email);
  },
});

export const heartbeat = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await requireUser(ctx, token);
    const doc = await current(ctx);
    const i = idx(doc, user.email);
    if (i < 0) return;
    // lastSeen dùng để dọn người im lặng trong sảnh và biết ai còn xem kết quả (ván xong); đang chơi thì không ghi
    // (mỗi lần ghi cả bàn làm mọi tab đọc lại).
    if (doc.status === 'playing' || doc.players[i].left) return; // người đã rời không giữ chỗ (đỡ một lần ghi)
    // Chỉ cần biết còn ở bàn: ghi thưa (cách lần trước ≥ HEARTBEAT_WRITE_MS) cho đỡ tốn lượt ghi / đọc lại của mọi tab. Ở sảnh
    // vẫn ghi ngay nếu có người cần dọn (im lặng ≥ STALE_MS), để ghế trống / host đổi kịp lúc.
    if (Date.now() - doc.players[i].lastSeen < HEARTBEAT_WRITE_MS && (doc.status === 'over' || doc.players.every(fresh))) return;
    doc.players[i].lastSeen = Date.now();
    if (doc.status === 'lobby') { doc.players = doc.players.filter(fresh); fixHost(doc); }
    await save(ctx, doc);
  },
});

export const start = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await requireUser(ctx, token);
    const doc = await current(ctx);
    if (!doc || doc.status !== 'lobby') fail('Không có bàn đang chờ');
    if (doc.host !== user.email) fail('Chỉ người mở bàn mới bắt đầu được');
    if (doc.players.length < 2) fail('Cần ít nhất 2 người');
    const notReady = doc.players.filter((p) => !p.ready).map((p) => p.name);
    if (notReady.length) fail(`Chờ ${notReady.join(', ')} sẵn sàng`);
    await save(ctx, startGame(doc));
  },
});

// Trong sảnh: bật/tắt sẵn sàng của mình. Chủ bàn chỉ bắt đầu được khi mọi người đều sẵn sàng.
export const ready = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await requireUser(ctx, token);
    const doc = await current(ctx);
    const i = idx(doc, user.email);
    if (!doc || doc.status !== 'lobby' || i < 0) return;
    doc.players[i].ready = !doc.players[i].ready;
    doc.players[i].lastSeen = Date.now();
    pushLog(doc, `${user.name} ${doc.players[i].ready ? 'đã sẵn sàng' : 'huỷ sẵn sàng'}`);
    await save(ctx, doc);
  },
});

// ---------------------------------------------------------------------------
// Áp luật cho người đang đi (người thật qua mutation, bot qua botTurn). Sai luật thì fail().
// ---------------------------------------------------------------------------
const GEM_EMOJI = { w: '⚪', b: '🔵', g: '🟢', r: '🔴', k: '⚫' };
// Hành động 1 & 2: lấy 3 token khác màu (có thể ít hơn nếu ngân hàng thiếu) hoặc 2 token cùng màu (ngân hàng còn ≥ 4).
function applyTake(doc, me, colors) {
  if (doc.pending) fail('Bạn cần trả bớt token trước');
  if (!colors.length || colors.length > 3 || colors.some((c) => !COLORS.includes(c))) fail('Chọn 1–3 màu');
  const same = colors.length === 2 && colors[0] === colors[1];
  if (!same && new Set(colors).size !== colors.length) fail('Phải là 3 màu khác nhau, hoặc 2 token cùng màu');
  if (same && doc.bank[colors[0]] < 4) fail('Lấy 2 cùng màu chỉ khi ngân hàng còn ≥ 4');
  for (const c of colors) { if (doc.bank[c] <= 0) fail('Ngân hàng hết màu này'); doc.bank[c]--; me.tokens[c]++; }
  pushLog(doc, `${me.name} lấy ${colors.map((c) => GEM_EMOJI[c]).join('')}`);
  finishOrDiscard(doc);
}
// Hành động 3: giữ thẻ (từ chợ hoặc úp trên cùng chồng) + 1 vàng nếu còn.
function applyReserve(doc, me, tier, cardId) {
  if (doc.pending) fail('Bạn cần trả bớt token trước');
  if (![1, 2, 3].includes(tier)) fail('Cấp thẻ không hợp lệ');
  if (me.reserved.length >= MAX_RESERVED) fail('Chỉ được giữ tối đa 3 thẻ');
  let id;
  if (cardId != null) {
    const pos = doc.market[tier].indexOf(cardId);
    if (pos < 0) fail('Thẻ không còn trên bàn');
    id = cardId;
    doc.market[tier][pos] = doc.decks[tier].shift() ?? null;
    doc.market[tier] = doc.market[tier].filter((x) => x != null);
  } else {
    id = doc.decks[tier].shift();
    if (id == null) fail('Chồng bài đã hết');
  }
  me.reserved.push(id);
  if (doc.bank.gold > 0) { doc.bank.gold--; me.tokens.gold++; }
  pushLog(doc, `${me.name} giữ một thẻ cấp ${tier}`);
  finishOrDiscard(doc);
}
// Hành động 4: mua thẻ (trên bàn hoặc đang giữ). Bonus giảm giá, vàng bù phần thiếu.
function applyBuy(doc, me, cardId) {
  if (doc.pending) fail('Bạn cần trả bớt token trước');
  const card = CARD_BY_ID[cardId];
  if (!card) fail('Thẻ không hợp lệ');
  const inReserved = me.reserved.indexOf(cardId);
  const inMarket = doc.market[card.tier].indexOf(cardId);
  if (inReserved < 0 && inMarket < 0) fail('Thẻ không có để mua');
  let goldNeeded = 0;
  const pay = zero();
  for (const c of COLORS) {
    const need = Math.max(0, card.cost[c] - me.bonus[c]);
    pay[c] = Math.min(need, me.tokens[c]);
    goldNeeded += need - pay[c];
  }
  if (goldNeeded > me.tokens.gold) fail('Không đủ token để mua thẻ này');
  for (const c of COLORS) { me.tokens[c] -= pay[c]; doc.bank[c] += pay[c]; }
  me.tokens.gold -= goldNeeded; doc.bank.gold += goldNeeded;
  if (inReserved >= 0) me.reserved.splice(inReserved, 1);
  else { doc.market[card.tier][inMarket] = doc.decks[card.tier].shift() ?? null; doc.market[card.tier] = doc.market[card.tier].filter((x) => x != null); }
  me.cards.push(cardId);
  me.bonus[card.bonus]++;
  me.points += card.points;
  pushLog(doc, `${me.name} mua thẻ cấp ${card.tier}${card.points ? ` (+${card.points})` : ''}`);
  endTurn(doc);
}
// Trả bớt token khi vượt 10.
function applyDiscard(doc, me, tokens) {
  if (doc.pending?.type !== 'discard') fail('Không cần trả token');
  const n = total(tokens);
  if (n !== doc.pending.count) fail(`Cần trả đúng ${doc.pending.count} token`);
  for (const c of Object.keys(tokens)) {
    if (!Number.isInteger(tokens[c]) || tokens[c] < 0 || tokens[c] > me.tokens[c]) fail('Số token không hợp lệ');
  }
  for (const c of Object.keys(tokens)) { me.tokens[c] -= tokens[c]; doc.bank[c] += tokens[c]; }
  doc.pending = null;
  endTurn(doc);
}

export const takeGems = mutation({
  args: { token: v.string(), colors: v.array(v.string()) },
  handler: async (ctx, { token, colors }) => {
    const { doc, me } = await myTurn(ctx, token);
    applyTake(doc, me, colors);
    await save(ctx, doc);
  },
});
export const reserve = mutation({
  args: { token: v.string(), tier: v.number(), cardId: v.optional(v.number()) },
  handler: async (ctx, { token, tier, cardId }) => {
    const { doc, me } = await myTurn(ctx, token);
    applyReserve(doc, me, tier, cardId);
    await save(ctx, doc);
  },
});
export const buy = mutation({
  args: { token: v.string(), cardId: v.number() },
  handler: async (ctx, { token, cardId }) => {
    const { doc, me } = await myTurn(ctx, token);
    applyBuy(doc, me, cardId);
    await save(ctx, doc);
  },
});
export const discard = mutation({
  args: { token: v.string(), tokens: v.object({ w: v.number(), b: v.number(), g: v.number(), r: v.number(), k: v.number(), gold: v.number() }) },
  handler: async (ctx, { token, tokens }) => {
    const { doc, me } = await myTurn(ctx, token);
    applyDiscard(doc, me, tokens);
    await save(ctx, doc);
  },
});

// Lượt của bot (do save() hẹn giờ). moveNo lệch nghĩa là ván đã đi tiếp / bị huỷ: bỏ qua.
export const botTurn = internalMutation({
  args: { moveNo: v.number() },
  handler: async (ctx, { moveNo }) => {
    const doc = await current(ctx);
    if (!doc || doc.status !== 'playing' || doc.moveNo !== moveNo) return;
    const i = doc.turn, me = doc.players[i];
    if (!me?.bot || me.left) return;
    await autoMove(ctx, doc, i);
  },
});

// Người thật hết TURN_MS mà chưa xong lượt: máy đi hộ bằng chính nước của bot (kể cả trả token thừa). Hết giờ AFK_TURNS lượt
// liền thì cho rời bàn (như tự bấm rời). Lịch cũ (moveNo đã đổi vì người đó đã đi) thì bỏ qua, không ghi gì.
export const turnTimeout = internalMutation({
  args: { moveNo: v.number() },
  handler: async (ctx, { moveNo }) => {
    const doc = await current(ctx);
    if (!doc || doc.status !== 'playing' || doc.moveNo !== moveNo) return;
    const i = doc.turn, me = doc.players[i];
    if (!me || me.bot || me.left) return;
    // Lịch của bàn cũ đã xoá (moveNo đếm lại từ đầu) có thể khớp nhầm số nước: chỉ tính khi lượt này thật sự đã đủ giờ.
    if (Date.now() - (doc.turnAt ?? 0) < TURN_MS - 1000) return;
    me.timeouts = (me.timeouts || 0) + 1;
    if (me.timeouts >= AFK_TURNS) return leaveGame(ctx, doc, i, `⏱ ${me.name} vắng ${AFK_TURNS} lượt liền, rời bàn`);
    pushLog(doc, `⏱ ${me.name} hết giờ, máy đi hộ`);
    await autoMove(ctx, doc, i);
  },
});
async function autoMove(ctx, doc, i) {
  const me = doc.players[i];
  try {
    if (!doc.pending) {
      // Bot Khó dùng bot chặn; bot Dễ / bot cũ không có level và máy đi hộ người hết giờ vẫn dùng nước bot cũ.
      const mv = isHard(me) ? chooseHardMove(doc, i) : chooseBotMove(doc, i);
      if (mv.type === 'buy') applyBuy(doc, me, mv.cardId);
      else if (mv.type === 'take') applyTake(doc, me, mv.colors);
      else if (mv.type === 'reserve') applyReserve(doc, me, mv.tier, mv.cardId);
      else { pushLog(doc, `${me.name} bỏ lượt`); endTurn(doc); }
    }
    if (doc.pending?.type === 'discard' && doc.turn === i) applyDiscard(doc, me, isHard(me) ? chooseHardDiscard(doc, i) : chooseDiscard(doc, i));
  } catch (err) {
    // Nước chọn bị luật từ chối (không nên xảy ra): bỏ lượt trên bản ghi sạch (không giữ thay đổi dở) để ván không kẹt.
    console.error('splendor auto move', err);
    const clean = await current(ctx);
    if (!me.bot) { clean.players[i].timeouts = me.timeouts; pushLog(clean, `⏱ ${me.name} hết giờ, máy đi hộ`); }
    // Đang phải trả token thừa: trả hộ đúng số (như bot), không để người đó giữ quá MAX_TOKENS.
    if (clean.pending?.type === 'discard' && clean.turn === i) forceDiscard(clean, i);
    clean.pending = null;
    pushLog(clean, `${clean.players[clean.turn].name} bỏ lượt`);
    endTurn(clean);
    await save(ctx, clean);
    return;
  }
  await save(ctx, doc);
}

// Trả hộ doc.pending.count token của người i về ngân hàng: theo chooseDiscard nếu hợp lệ, không thì bớt dần màu đang nhiều nhất.
function forceDiscard(doc, i) {
  const p = doc.players[i], count = doc.pending.count;
  let out = null;
  try { out = chooseDiscard(doc, i); } catch { out = null; }
  const ok = out && total(out) === count && Object.keys(out).every((c) => c in p.tokens && Number.isInteger(out[c]) && out[c] >= 0 && out[c] <= p.tokens[c]);
  if (!ok) {
    out = { ...zero(), gold: 0 };
    for (let n = 0; n < count; n++) {
      const c = [...COLORS, 'gold'].filter((x) => p.tokens[x] - out[x] > 0).sort((a, b) => (p.tokens[b] - out[b]) - (p.tokens[a] - out[a]))[0];
      if (!c) break;
      out[c]++;
    }
  }
  for (const c of Object.keys(out)) { p.tokens[c] -= out[c]; doc.bank[c] += out[c]; }
  pushLog(doc, `${p.name} trả bớt ${total(out)} token`);
}

// Chủ bàn thêm / bỏ bot trong sảnh (chơi một mình với bot, hoặc lấp ghế trống).
export const addBot = mutation({
  args: { token: v.string(), level: v.optional(v.string()) },
  handler: async (ctx, { token, level }) => {
    const user = await requireUser(ctx, token);
    const doc = await current(ctx);
    if (!doc || doc.status !== 'lobby') fail('Chỉ thêm bot được khi đang ở sảnh');
    if (doc.host !== user.email) fail('Chỉ người mở bàn mới thêm bot được');
    doc.players = doc.players.filter(fresh);
    if (doc.players.length >= 4) fail('Bàn đã đủ 4 ghế');
    const name = BOT_NAMES.find((n) => !doc.players.some((p) => p.name === n));
    const lv = level === 'easy' ? 'easy' : 'hard'; // tab bản cũ không gửi level: bot Khó (mặc định mới)
    doc.players.push(newPlayer({ email: `bot:${name}`, name, bot: true, level: lv }));
    pushLog(doc, `${name} (${lv === 'easy' ? 'Dễ' : 'Khó'}) vào bàn`);
    await save(ctx, doc);
  },
});
export const removeBot = mutation({
  args: { token: v.string(), email: v.string() },
  handler: async (ctx, { token, email }) => {
    const user = await requireUser(ctx, token);
    const doc = await current(ctx);
    if (!doc || doc.status !== 'lobby' || doc.host !== user.email) return;
    doc.players = doc.players.filter((p) => !(p.bot && p.email === email));
    await save(ctx, doc);
  },
});

// Chủ bàn đổi mức một bot đang ngồi trong sảnh (Dễ ⇄ Khó).
export const setBotLevel = mutation({
  args: { token: v.string(), email: v.string(), level: v.string() },
  handler: async (ctx, { token, email, level }) => {
    const user = await requireUser(ctx, token);
    const doc = await current(ctx);
    if (!doc || doc.status !== 'lobby' || doc.host !== user.email) return;
    const b = doc.players.find((p) => p.bot && p.email === email);
    if (!b || (level !== 'easy' && level !== 'hard') || (b.level || 'easy') === level) return;
    b.level = level;
    pushLog(doc, `${b.name} chuyển sang mức ${level === 'easy' ? 'Dễ' : 'Khó'}`);
    await save(ctx, doc);
  },
});

// Chủ bàn trả lời người xin vào khi đang chơi với bot. Đồng ý: huỷ ván, về sảnh với người thật + người xin vào (bỏ bot),
// mọi người sẵn sàng lại; người khác cũng vào sảnh được như thường. Không đồng ý: xoá yêu cầu (client người xin tự báo).
export const answerRequest = mutation({
  args: { token: v.string(), email: v.string(), accept: v.boolean() },
  handler: async (ctx, { token, email, accept }) => {
    const user = await requireUser(ctx, token);
    const doc = await current(ctx);
    if (!doc || doc.host !== user.email) fail('Chỉ người mở bàn mới trả lời được');
    const req = doc.requests?.find((r) => r.email === email);
    if (!req) return;
    doc.requests = doc.requests.filter((r) => r.email !== email);
    if (!accept || doc.status !== 'playing') { pushLog(doc, `${user.name} chưa nhận ${req.name}`); await save(ctx, doc); return; }
    const players = [...humans(doc).filter((p) => !p.left), { email: req.email, name: req.name }].slice(0, 4).map((p) => ({ ...newPlayer(p), name: p.name }));
    await save(ctx, { ...lobbyOf(doc, players), log: [`${user.name} mở ván mới cùng ${req.name}`] });
  },
});

// Bàn về sảnh (giữ người chơi đưa vào, mọi chỉ số về 0, chưa ai sẵn sàng trừ bot).
function lobbyOf(doc, players) {
  const out = lobbyBase(doc, players);
  delete out.asking; delete out.lastOver; delete out.askUntil; // bàn mới: không còn câu hỏi "chơi tiếp" của ván trước
  return out;
}
function lobbyBase(doc, players) {
  return { ...doc, status: 'lobby', players, requests: [], recorded: false, host: players.some((p) => p.email === doc.host) ? doc.host : players.find((p) => !p.bot)?.email, bank: { ...zero(), gold: 0 }, decks: { 1: [], 2: [], 3: [] }, market: { 1: [], 2: [], 3: [] }, nobles: [], turn: 0, round: 0, lastRound: false, pending: null, winner: null, updatedAt: Date.now() };
}

// Chủ bàn huỷ ván đang chơi (hoặc người ngồi bàn huỷ ván bỏ dở). Hết ván thì dùng playAgain. Bot vẫn giữ ghế.
export const reset = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await requireUser(ctx, token);
    const doc = await current(ctx);
    if (!doc) return;
    // Chỉ người đang ngồi bàn (chưa rời) mới mở bàn mới / huỷ ván; người xem hay người lạ gọi thẳng thì bỏ qua.
    const i = idx(doc, user.email);
    if (i < 0 || doc.players[i].left) return;
    if (doc.status === 'over') return; // hết ván: dùng playAgain (hỏi từng người)
    // Ván bỏ dở (host mất tích) thì người ngồi bàn cũng huỷ được; khi đó người huỷ làm host và chỉ giữ mình + bot
    // (người kia đã im lặng ≥ 10 phút, còn ở đó thì bấm Space vào lại) để bấm Bắt đầu được ngay, không kẹt host ma.
    const takeover = doc.host !== user.email && doc.status === 'playing';
    if (takeover && !abandoned(doc)) fail('Chỉ người mở bàn mới huỷ được');
    const stays = (p) => !p.left && (p.email === user.email || p.bot || !takeover);
    const players = doc.players.filter(stays).map((p) => ({ ...newPlayer(p), name: p.name }));
    if (takeover) doc.host = user.email;
    if (!players.some((p) => !p.bot)) { await dropTable(ctx, doc._id); return; }
    await save(ctx, { ...lobbyOf(doc, players), log: ['Bàn mới, chờ người chơi…'] });
  },
});

// ---------------------------------------------------------------------------
// Hết ván: hỏi từng người thật còn ghế "Chơi ván tiếp không?" (ASK_MS, quá hạn tính là Không). Bot không phải trả lời.
//  - Không: người đó rời bàn (nhường ghế). Elo ván vừa xong đã ghi (`recorded`), không ghi lại.
//  - Có: về sảnh ở trạng thái sẵn sàng. Người đầu tiên trả lời Có đưa bàn về sảnh ngay (bot giữ ghế, chủ bàn cũ vẫn là chủ bàn
//    nếu còn chờ trả lời hoặc chọn Có); người chưa trả lời nằm trong `asking`, vẫn thấy kết quả + câu hỏi, trả lời sau thì vào sảnh.
//  - Chủ bàn chọn Không / rời: chủ bàn chuyển cho người đầu tiên chọn Có. Không ai Có thì bàn bị xoá.
// ---------------------------------------------------------------------------
function clearAsking(doc) { delete doc.asking; delete doc.lastOver; delete doc.askUntil; }
// Người trong `asking` trả lời Không / rời / hết hạn: bỏ khỏi danh sách; chủ bàn thì chuyển cho người đầu tiên đã chọn Có.
async function dropAsked(ctx, doc, email) {
  doc.asking = doc.asking.filter((a) => a.email !== email);
  if (!doc.asking.length) clearAsking(doc);
  if (doc.host === email) doc.host = humans(doc)[0]?.email ?? doc.host;
  if (!doc.asking && !humans(doc).length) { await dropTable(ctx, doc._id); return; }
  pushLog(doc, 'Một người không chơi tiếp');
  await save(ctx, doc);
}
export const playAgain = mutation({
  args: { token: v.string(), again: v.boolean() },
  handler: async (ctx, { token, again }) => {
    const user = await requireUser(ctx, token);
    const doc = await current(ctx);
    if (!doc) return;
    // Đã về sảnh, người này còn trong danh sách chờ trả lời.
    if (doc.status === 'lobby' && doc.asking?.some((a) => a.email === user.email)) {
      if (!again) { await dropAsked(ctx, doc, user.email); return; }
      doc.asking = doc.asking.filter((a) => a.email !== user.email);
      if (!doc.asking.length) clearAsking(doc);
      if (doc.players.length >= 4) { const bot = doc.players.findLastIndex((p) => p.bot); if (bot >= 0) doc.players.splice(bot, 1); }
      if (doc.players.length >= 4) { if (doc.host === user.email) doc.host = humans(doc)[0]?.email ?? doc.host; pushLog(doc, `${user.name} không còn ghế`); await save(ctx, doc); return; }
      doc.players.push({ ...newPlayer(user), ready: true });
      pushLog(doc, `${user.name} chơi tiếp`);
      await save(ctx, doc);
      return;
    }
    if (doc.status !== 'over') return;
    const i = idx(doc, user.email);
    if (i < 0 || doc.players[i].left || doc.players[i].bot) return;
    if (!again) {
      doc.players[i].left = true; // vẫn hiện trong bảng kết quả của người còn lại
      if (!humans(doc).some((p) => !p.left)) { await dropTable(ctx, doc._id); return; }
      if (doc.host === user.email) pushLog(doc, `${user.name} không chơi tiếp`);
      await save(ctx, doc);
      return;
    }
    // Người đầu tiên chọn Có: bàn về sảnh với mình + bot; mọi người còn lại (chưa trả lời) chờ trong `asking`.
    const pending = humans(doc).filter((p) => !p.left && p.email !== user.email).map((p) => ({ email: p.email, name: p.name }));
    const lastOver = { winner: doc.winner, withBots: doc.players.some((p) => p.bot), players: doc.players.slice().sort((a, b) => (a.left ? 1 : 0) - (b.left ? 1 : 0) || b.points - a.points || a.cards.length - b.cards.length).map((p) => ({ name: p.name, points: p.points, cards: p.cards.length, left: !!p.left })) };
    const askUntil = doc.askUntil;
    const players = [...doc.players.filter((p) => p.email === user.email || (p.bot && !p.left))].map((p) => ({ ...newPlayer(p), name: p.name, ready: true }));
    const host = doc.host === user.email || pending.some((a) => a.email === doc.host) ? doc.host : user.email;
    const lobby = { ...lobbyOf(doc, players), host, log: [`${user.name} chơi tiếp, chờ mọi người trả lời…`] };
    if (pending.length) { lobby.asking = pending; lobby.lastOver = lastOver; lobby.askUntil = askUntil; }
    await save(ctx, lobby);
  },
});
// Hết ASK_MS: người chưa trả lời tính là Không. Chưa ai chọn Có (vẫn `over`) thì bàn bị xoá; đã có người Có thì dọn danh sách chờ.
export const askTimeout = internalMutation({
  args: { moveNo: v.number() },
  handler: async (ctx, { moveNo }) => {
    const doc = await current(ctx);
    if (!doc || doc.moveNo !== moveNo || (doc.askUntil ?? 0) > Date.now() + 1000) return;
    if (doc.status === 'over') { await dropTable(ctx, doc._id); return; }
    if (doc.status === 'lobby' && doc.asking?.length) {
      if (doc.asking.some((a) => a.email === doc.host)) doc.host = humans(doc)[0]?.email ?? doc.host;
      clearAsking(doc);
      if (!humans(doc).length) { await dropTable(ctx, doc._id); return; }
      await save(ctx, doc);
    }
  },
});
