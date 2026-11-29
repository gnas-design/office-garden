// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';
import { rulesFields, textFields, cfgV } from './lib/ops.js';

export default defineSchema({
  // (Kiểu cũ) ảnh chụp cả board trong một bản ghi. Dữ liệu mới nằm ở boardTasks + boardMeta; bản ghi cũ bị xoá ở lần đồng bộ đầu sau khi chuyển.
  boards: defineTable({
    data: v.any(),
    fetchedAt: v.number(),
    error: v.optional(v.string()), // (cũ) lỗi đồng bộ; bản mới ghi lỗi ở boardMeta 'status'
  }),

  // Task của board, mỗi task một bản ghi (tid = id task, task = nội dung đã chuẩn hoá). Mỗi lần đồng bộ chỉ ghi task thật sự
  // đổi (so hash lưu ở boardMeta 'index'), vì cả board ~150 KB mà phần đổi thường chỉ vài task (xem convex/board.js).
  boardTasks: defineTable({
    tid: v.string(),
    task: v.any(),
  }).index('by_tid', ['tid']),

  // Thông tin nhỏ của board, tách riêng để client chỉ cần theo dõi bản ghi nhỏ (xem convex/board.js).
  // key 'version': version = hash toàn board (đổi khi có task vào/ra/đổi nội dung/đổi thứ tự hoặc members/settings đổi).
  //   (bodyId chỉ có ở dữ liệu kiểu cũ, khi cả board còn nằm trong một bản ghi boards.)
  // key 'index'  : order = id task theo thứ tự hiển thị, hashes[i] = hash của task order[i], head = {source, settings, members}.
  // key 'status' : checkedAt = lần đồng bộ thành công gần nhất (đổi mỗi lần cron), error = lỗi của lần đồng bộ gần nhất.
  boardMeta: defineTable({
    key: v.string(),
    version: v.optional(v.string()),
    bodyId: v.optional(v.id('boards')),
    order: v.optional(v.array(v.string())),
    hashes: v.optional(v.array(v.string())),
    head: v.optional(v.any()),
    checkedAt: v.optional(v.number()),
    error: v.optional(v.string()),
    // key 'roster': danh sách người tự đăng ký (auth.js writeRoster), client đọc qua auth:me để thêm vào members.
    roster: v.optional(v.array(v.object({ name: v.string(), dept: v.optional(v.string()), at: v.number() }))),
  }).index('by_key', ['key']),

  // Tài khoản: chỉ email có trong team.config.json mới tạo được. Mật khẩu lưu dạng scrypt hash.
  users: defineTable({
    email: v.string(),
    name: v.string(), // tên nhân vật trong văn phòng (khớp members[].name trong team.config.json)
    passwordHash: v.string(),
    salt: v.string(),
    avatar: v.optional(v.any()),
    createdAt: v.number(),
    mustReset: v.optional(v.boolean()), // admin đã đặt lại: lần đăng nhập tới phải tạo mật khẩu mới (giữ avatar)
    mustResetAt: v.optional(v.number()), // mốc admin đặt lại; cửa sổ tạo mật khẩu mới chỉ mở RESET_WINDOW_MS
    // Chỉ người tự đăng ký bằng email công ty (không có trong team.config.json):
    selfAt: v.optional(v.number()), // mốc tự đăng ký (thứ tự chỗ ngồi, trần số tài khoản mới mỗi ngày)
    nameKey: v.optional(v.string()), // tên đã bỏ dấu (lib/team.js foldName) để chống trùng tên
    dept: v.optional(v.string()), // hr | mkt | hrm | mktm (trưởng nhóm, admin đặt); trống = "Khác", không có chỗ ngồi
    pendingAt: v.optional(v.number()), // còn chờ admin duyệt (selfSignupApproval): chưa đăng nhập được, chưa vào roster
  }).index('by_email', ['email']).index('by_selfAt', ['selfAt']).index('by_nameKey', ['nameKey']).index('by_pendingAt', ['pendingAt']),

  // Yêu cầu "nhờ admin đặt lại mật khẩu" từ màn đăng nhập; admin duyệt trong app.
  resetRequests: defineTable({
    email: v.string(),
    name: v.string(),
    at: v.number(),
    status: v.string(), // pending | approved
    by: v.optional(v.string()),
    passwordHash: v.optional(v.string()), // mật khẩu MỚI người dùng tự nhập khi gửi yêu cầu (băm scrypt); admin duyệt = áp dụng
    salt: v.optional(v.string()),
  }).index('by_email', ['email']).index('by_status', ['status']),

  sessions: defineTable({
    token: v.string(),
    email: v.string(),
    // Bản sao users.name lúc tạo phiên: requireUser chỉ cần đọc 1 bản ghi phiên thay vì phiên + tài khoản (xem convex/auth.js).
    name: v.optional(v.string()),
    expiresAt: v.number(),
  }).index('by_token', ['token']).index('by_email', ['email']),

  // Giới hạn thử (auth.js): key `signin:<email>` đếm lần sai mật khẩu, `reset:<email>` đếm yêu cầu nhờ admin đặt lại.
  // Chặn trước khi băm scrypt để gọi liên tục không đốt quota action compute. 1 bản ghi/khoá.
  authLimits: defineTable({
    key: v.string(),
    n: v.number(), // số lần trong cửa sổ hiện tại
    since: v.number(), // đầu cửa sổ (ms)
    lockedUntil: v.optional(v.number()), // đủ số lần thì khoá tới mốc này
    last: v.optional(v.number()), // key mail:<email>: lần gửi gần nhất (chặn gửi lại trong 60 s)
  }).index('by_key', ['key']),

  // Link gửi qua email (auth.js reserveMail): kind 'signup' = kích hoạt tài khoản tự đăng ký (60 phút), 'reset' = đặt lại mật khẩu
  // (30 phút). Chỉ lưu SHA-256 của token (token 32 byte ngẫu nhiên nằm trong #fragment của link); dùng một lần, gửi link mới thì
  // link cũ cùng loại hết hiệu lực.
  mailTokens: defineTable({
    email: v.string(),
    kind: v.string(), // signup | reset
    tokenHash: v.string(),
    at: v.number(),
    expiresAt: v.number(),
  }).index('by_hash', ['tokenHash']).index('by_email', ['email']),

  // Bảng `pong` / `pongLive` (bóng bàn, gỡ khỏi client 31/10/2026) đã bỏ khỏi schema 14/11/2026 (SangLN). Dữ liệu cũ trên prod
  // (≤ 1 bản ghi bàn + ≤ 3 bản ghi bóng / vợt, không có điểm / lịch sử) vận hành xoá bảng bằng dashboard sau khi deploy. Khôi phục: commit trước 14/11.

  // Kỷ lục game một người (rắn trên máy arcade): mỗi người giữ điểm cao nhất.
  scores: defineTable({
    game: v.string(),
    email: v.string(),
    name: v.string(),
    score: v.number(),
    updatedAt: v.number(),
 // Rắn Công Sở (snake2048): điểm cao nhất trong kỳ top 3 tuần (convex/top3.js). Chỉ thêm trường optional, dòng cũ không đổi.
    weekKey: v.optional(v.number()), // mốc chốt của kỳ (thứ Năm 21:00 VN, ms)
    weekBest: v.optional(v.number()),
    weekAt: v.optional(v.number()), // lúc đạt weekBest (hoà điểm: ai sớm hơn)
    // Gym có giáo án (convex/gym.js, 31/10): chỉ dòng game 'gym'; score = kỷ lục streak. Chỉ thêm trường optional, dòng cũ không đổi.
    day: v.optional(v.number()), // ngày VN của lần checkin gần nhất (số ngày từ 01/01/1970, máy chủ tính)
    streak: v.optional(v.number()), // streak hiện tại (ngày tập T2–T6, T7 / CN tập vẫn cộng)
    fit: v.optional(v.number()), // điểm thể lực ẩn 0–40 → nấc thân hình 0–4
    freeze: v.optional(v.number()), // ❄️ đóng băng còn lại 0–2
    // Elo cờ đảo am (convex/co.js, 04/11): chỉ dòng game 'co:<vua|tuong|caro>:<p|m>'; score = Elo, day = ngày VN lần tính gần nhất. Chỉ thêm trường optional, dòng cũ không đổi.
    g: v.optional(v.number()), // số ván đã tính Elo
    w: v.optional(v.number()), // thắng
    dr: v.optional(v.number()), // hoà
    dd: v.optional(v.number()), // Elo đã đổi trong ngày `day` (kẹp ±150)
    md: v.optional(v.number()), // số ván máy đã tính Elo trong ngày `day` (trần 20)
    wPrev: v.optional(v.number()), // ngày thắng trước wDay (kiểm hôm qua sát 00:00)
    wDay: v.optional(v.number()), // 📋 nhiệm vụ hằng ngày #6 (convex/quest.js): ngày VN (số ngày) của ván thắng gần nhất, chỉ dòng 'co:*' (co.js save). Optional, dòng cũ không đổi.
    boss: v.optional(v.number()), // CŨ (02/11, gym:boss đã thôi ghi, thay bằng bảng gymBoss): ngày VN hạ Boss bao cát thứ Sáu; giữ để dòng cũ hợp lệ
  }).index('by_game_score', ['game', 'score']).index('by_game_email', ['game', 'email']),

 // Boss chung tuần ở góc Yoga (thiết kế gym, convex/gym.js bossHit / bossGet, luật thuần convex/lib/gymcore.js bossApply): MỘT dòng mỗi đợt
  // (week = trước 06/11 weekOf(vnDay), từ 06/11 bossKey = ngày VN của T3 / T6 gần nhất; máy chủ tính; chỉ đổi giá trị, không đổi kiểu), tạo lười ở cú đầu tiên, không cron. dmg là MẢNG (không map khoá bằng email); < 60 người nên dòng < 6 KB.
  // Ghi ≤ 1 lần / lượt boxing / người (cách ≥ 20 s); chỉ thứ Ba + thứ Sáu (từ 06/11; `week` = khoá đợt, ngày VN của T3 / T6). Bảng mới, không đụng dữ liệu cũ.
  gymBoss: defineTable({
    week: v.number(),
    max: v.number(), // máu tối đa (env GYM_BOSS_MAX lúc tạo dòng, mặc định 9000 từ 06/11, 4000 từ 13/11; dòng đã tạo giữ max của nó)
    hp: v.number(),
    dmg: v.array(v.object({ email: v.string(), name: v.string(), n: v.number(), at: v.number(), run: v.string(), g: v.optional(v.number()) })), // n tổng cú đợt · at lượt cuối · run runId lượt cuối · g cú lượt cuối
    killedAt: v.optional(v.number()),
    killer: v.optional(v.string()), // tên người đánh cú chốt
    updatedAt: v.number(),
  }).index('by_week', ['week']),

  // Bàn Splendor (1 bàn): toàn bộ trạng thái ván, bộ bài úp chỉ server đọc (query không trả về decks).
  // Tóm tắt bàn Splendor cho nhãn trên bàn (≤ 1 bản ghi): chỉ ghi lại khi trạng thái / người chơi / điểm / người thắng đổi,
  // để tab ở xa bàn theo dõi splendor:label không phải chạy lại mỗi nước đi (xem convex/splendor.js setLabel).
  splendorLabel: defineTable({ data: v.any() }),

  splendor: defineTable({
    status: v.string(), // lobby | playing | over
    host: v.string(), // người mở bàn (người thật), là người bấm Bắt đầu
    players: v.array(v.any()),
    bank: v.any(),
    decks: v.any(),
    market: v.any(),
    nobles: v.array(v.number()),
    turn: v.number(),
    round: v.number(),
    lastRound: v.boolean(),
    pending: v.any(),
    winner: v.union(v.string(), v.null()),
    log: v.array(v.string()),
    updatedAt: v.number(),
    recorded: v.optional(v.boolean()),
    // Người xin vào khi bàn đang chơi với bot (chủ bàn đồng ý thì cả bàn về sảnh).
    requests: v.optional(v.array(v.object({ email: v.string(), name: v.string(), at: v.number() }))),
    moveNo: v.optional(v.number()), // tăng mỗi lần chuyển lượt; lịch chạy bot mang theo số này để bỏ lịch cũ
    botFor: v.optional(v.number()), // moveNo đã hẹn bot đi (tránh hẹn trùng)
    timerFor: v.optional(v.number()), // moveNo đã hẹn đồng hồ lượt (người thật hết TURN_MS thì máy đi hộ)
    turnAt: v.optional(v.number()), // lúc bắt đầu lượt của người thật đang đi (client vẽ đồng hồ đếm ngược)
    // Hết ván hỏi "Chơi ván tiếp không?" (xem playAgain): askFor = moveNo đã hẹn hết giờ; askUntil = hạn trả lời (giờ server).
    // Người đầu tiên trả lời Có đưa bàn về sảnh; asking = người chưa trả lời (vẫn thấy kết quả + câu hỏi), lastOver = kết quả để vẽ.
    askFor: v.optional(v.number()),
    askUntil: v.optional(v.number()),
    asking: v.optional(v.array(v.object({ email: v.string(), name: v.string() }))),
    lastOver: v.optional(v.any()),
  }),

  // Võ đài: Elo đấu máy (18 bot, server chọn theo Elo: fight:botNext) và Elo đấu người, tách riêng; botStage = bậc cao nhất từng thắng + 1,
  // giữ lại nhưng không còn khoá bậc.
  fightStats: defineTable({
    email: v.string(),
    name: v.string(),
    botElo: v.number(),
    botStage: v.number(),
    botGames: v.number(),
    botWins: v.number(),
    pvpElo: v.number(),
    pvpGames: v.number(),
    pvpWins: v.number(),
    botAt: v.optional(v.number()), // lần báo kết quả đấu máy gần nhất (chặn gọi dồn, convex/fight.js BOT_MIN_MS)
    pending: v.optional(v.object({ stage: v.number(), challenge: v.boolean(), at: v.number() })), // trận đấu máy server đã chọn (botNext), chờ kết quả
    botStreak: v.optional(v.number()), // số trận đấu máy thắng liền (trận thử thách đặt lại 0)
    lastChallenge: v.optional(v.boolean()), // trận đấu máy vừa rồi là trận thử thách (trận kế không gài, bot ngang Elo)
    botDay: v.optional(v.object({ d: v.string(), w: v.number() })), // số trận thắng bot đã tính Elo trong ngày (giờ VN), trần BOT_WINS_DAY
    updatedAt: v.number(),
    playDay: v.optional(v.number()), // 📋 nhiệm vụ hằng ngày #2 / #3 (convex/quest.js): ngày VN (số ngày) của trận xong / trận thắng gần nhất (máy hoặc người). Optional.
    winDay: v.optional(v.number()),
    playPrev: v.optional(v.number()), winPrev: v.optional(v.number()), // ngày trước playDay / winDay (kiểm hôm qua sát 00:00)
    eloReset: v.optional(v.object({ key: v.number(), elo: v.number(), at: v.number() })), // lần kéo pvpElo về cơ bản gần nhất (top3:resetIdle; key = mốc chốt kỳ), để hoàn tác
  }).index('by_email', ['email']).index('by_botElo', ['botElo']).index('by_pvpElo', ['pvpElo']),
  // Trận đấu người: hai bên cùng báo kết quả. Báo đầu tạo dòng chờ (`pending`, b / winner rỗng); bên kia báo khớp người thắng thì
  // mới tính Elo (b, winner điền đủ), không khớp thì `disputed`. Mỗi cặp + `mid` một lần.
  // Cờ đảo am chơi với người (convex/co.js pvpResult / pvpClaim, 04/11): mỗi ván một dòng, hai bên cùng báo (mẫu fightMatches). Bảng mới, không đụng dữ liệu cũ.
  // 05/11: thêm game 'loto' (🎱 lô tô: mỗi người thua một dòng, a = người thua, b = người kinh). Trường `capped` (coMatches / fightMatches) và `botDay`
 // (fightStats) chỉ còn ở dữ liệu cũ: trần cặp 3 ván / 24 giờ và 30 trận thắng bot / ngày đã bỏ (chủ sản phẩm "elo phải + full cho các game khi chơi, ko limit").
  coMatches: defineTable({
    mid: v.string(), // mã ván (người mời tạo)
    game: v.string(), // 'vua' | 'tuong' | 'caro'
    a: v.string(), // email người báo trước
    aName: v.string(),
    bName: v.string(), // tên đối thủ người báo trước khai
    aRes: v.string(), // 'w' | 'l' | 'd' theo phía a
    n: v.number(), // số nước (ply) cả ván
    why: v.string(), // 'mate' | 'draw' | 'res' | 'time' | 'leave'
    at: v.number(),
    pending: v.boolean(),
    b: v.optional(v.string()), // email người kia (khi khớp / xử thắng)
    res: v.optional(v.string()), // kết quả đã tính (theo phía a)
    disputed: v.optional(v.boolean()), // hai bên báo lệch: bỏ ván
    capped: v.optional(v.boolean()), // khớp nhưng cặp đã đủ 3 ván tính Elo / 24 giờ
    claimed: v.optional(v.boolean()), // người thắng xin xử thắng sau 10 phút
    da: v.optional(v.number()), db: v.optional(v.number()), // Elo đổi của a / b
    ea: v.optional(v.number()), eb: v.optional(v.number()), // Elo mới của a / b
  }).index('by_mid', ['mid']).index('by_a', ['a', 'at']),

  fightMatches: defineTable({
    mid: v.string(),
    a: v.string(), // email người báo trước
    b: v.string(), // email người kia ('' khi đang chờ)
    winner: v.string(), // email người thắng ('' khi đang chờ / không khớp)
    at: v.number(),
    aName: v.optional(v.string()), // tên người báo trước
    bName: v.optional(v.string()), // tên đối thủ người báo trước khai
    aWon: v.optional(v.boolean()), // người báo trước có thắng không
    pending: v.optional(v.boolean()),
    disputed: v.optional(v.boolean()),
    capped: v.optional(v.boolean()), // khớp nhưng không tính Elo: cặp này đã đủ PAIR_MAX trận tính Elo trong 24 giờ
  }).index('by_mid', ['mid']).index('by_a', ['a', 'at']) // by_a: lần báo gần nhất của một người (chặn báo dồn)
    .index('by_at', ['at']), // by_at: bảng top 3 theo tuần (convex/top3.js), chỉ thêm chỉ mục, không đổi dữ liệu

  // Thống kê Splendor từng người: số ván, số thắng, Elo (bắt đầu 1000).
  splendorStats: defineTable({
    email: v.string(),
    name: v.string(),
    games: v.number(),
    wins: v.number(),
    elo: v.number(),
    points: v.number(),
    updatedAt: v.number(),
    eloReset: v.optional(v.object({ key: v.number(), elo: v.number(), at: v.number() })), // lần kéo elo về cơ bản gần nhất (top3:resetIdle), để hoàn tác
  }).index('by_email', ['email']).index('by_elo', ['elo']),

  // Lịch sử ván Splendor đã xong.
  splendorGames: defineTable({
    at: v.number(),
    winner: v.union(v.string(), v.null()),
    players: v.array(v.object({ email: v.string(), name: v.string(), points: v.number(), cards: v.number(), place: v.number(), eloBefore: v.number(), eloAfter: v.number() })),
  }).index('by_at', ['at']), // bảng top 3 theo tuần (convex/top3.js)

  // Chat trong văn phòng.
  chat: defineTable({
    email: v.string(),
    name: v.string(),
    text: v.string(),
    kind: v.optional(v.string()), // text | emoji | gesture (vuốt má) | kiss | hug_ask | hug | hug_no
    at: v.number(),
  }),

  // Voice chat phòng họp: ai đang mở mic + hộp thư tín hiệu WebRTC.
  voicePeers: defineTable({
    room: v.string(),
    email: v.string(),
    name: v.string(),
    muted: v.boolean(),
    lastSeen: v.number(),
  }).index('by_room', ['room']).index('by_email', ['email']),
  voiceSignals: defineTable({
    from: v.string(),
    fromName: v.string(),
    to: v.string(),
    type: v.string(),
    data: v.string(),
    at: v.number(),
  }).index('by_to', ['to']),

  // Vị trí nhân vật khi người dùng tự đi lại. atSeat = đang ngồi ở chỗ của mình.
  positions: defineTable({
    email: v.string(),
    name: v.string(),
    x: v.number(),
    z: v.number(),
    rot: v.number(),
    atSeat: v.boolean(),
    sit: v.optional(v.boolean()), // ngồi ghế ngoài chỗ làm (sofa, beanbag…)
    sitH: v.optional(v.number()),
    updatedAt: v.number(),
  }).index('by_email', ['email']),

  // Ảnh photobooth treo trên tường ảnh ở Café. Ảnh JPEG nhỏ nằm trong File Storage (storageId);
  // `data` (data URL) chỉ còn ở ảnh cũ chụp trước khi chuyển sang File Storage.
  photos: defineTable({
    email: v.string(),
    name: v.string(),
    storageId: v.optional(v.id('_storage')),
    data: v.optional(v.string()),
    size: v.optional(v.number()), // byte của file JPEG (ảnh cũ chưa có: lấy từ _storage khi cần)
    thumbId: v.optional(v.id('_storage')), // ảnh nhỏ cho tường + lưới album (ảnh trước 27/10 không có: dùng luôn ảnh chính)
    thumbSize: v.optional(v.number()),
    at: v.number(),
  }).index('by_at', ['at']).index('by_storage', ['storageId']).index('by_thumb', ['thumbId']), // 2 index sau: photos:add từ chối file đã thuộc ảnh khác
 // 🙏 Sổ cảm ơn Thầy xem (convex/thay.js, 04/11; bản vận hành): MỖI NGƯỜI MỘT DÒNG, cảm ơn ngày mới thì sửa đè. Bảng mới, không đụng dữ liệu cũ.
  thayThanks: defineTable({
    email: v.string(), // khoá, KHÔNG bao giờ trả về client
    name: v.string(), // tên hồ sơ lấy từ phiên
    emo: v.string(), // 1 trong 6: 🙏 💗 ✨ 🍵 🌙 😂
    text: v.string(), // '' nếu "chỉ cảm ơn"; ≤ 120 ký tự đã làm sạch ở máy chủ
    day: v.number(), // ngày VN máy chủ tính (vnDay)
    at: v.number(), // lần cảm ơn / sửa gần nhất (xếp sổ)
    n: v.number(), // số ngày người này đã cảm ơn
    ed: v.optional(v.number()), // số lần sửa trong ngày `day` (trần 3)
    hidden: v.optional(v.boolean()), // admin ẩn lời (dính qua các ngày)
  }).index('by_email', ['email']),
  // Bộ đếm kho ảnh: MỘT bản ghi {count, bytes} cập nhật khi thêm/gỡ ảnh, để đo độ đầy mà không đọc cả bảng photos hay quét storage.
  photoStats: defineTable({ count: v.number(), bytes: v.number() }),
 // Trang cài đặt admin. Chỉ settings:save / settings:resetToConfig ghi.
  // settings: MỘT bản ghi key 'ops' (luật khoá, ≤ 1 KB), đọc ở mọi lượt ghi / gate / whoami của người không phải admin. Không có bản ghi
  // = theo team.config.json. Không đặt bộ đếm / dấu giờ chạy vào đây (mỗi lần ghi làm mọi hàm đã đọc chạy lại).
  settings: defineTable({ key: v.string(), ...rulesFields, updatedAt: v.number(), updatedBy: v.string() }).index('by_key', ['key']),
  // Chữ màn khoá / dòng nhắc (key 'ops'): chỉ auth:gate lúc đang khoá và settings:get đọc.
  settingsText: defineTable({ key: v.string(), ...textFields }).index('by_key', ['key']),
  // Nhật ký mỗi lần lưu (giá trị cũ / mới; null = config). Chỉ settings:log đọc (không bao giờ trong validSession).
  settingsLog: defineTable({ at: v.number(), by: v.string(), prev: v.union(v.null(), cfgV), next: v.union(v.null(), cfgV) }),
});
