// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Võ đài: game đối kháng 2D (đi ngang trên đài) kiểu Mortal Kombat / Street Fighter, đấu với bot.
// Nhân vật của mình và bot đứng trên võ đài 3D, camera nhìn ngang đài. Đòn nhẹ / nặng, đá, đỡ, nhảy, chiêu Nộ (cần đầy nộ).
// Thắng 2/3 hiệp, mỗi hiệp 90 s. Kỷ lục lưu Convex (`scores:submit`, game 'fight') khi thắng trận.
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import * as THREE from 'three';
import { RING_H, createFireSprite, createShockRing, setFightPose } from './world.js';
import { animateFightPose } from './fightPose.js';
setFightPose(animateFightPose); // C-3: tư thế võ đài nạp cùng chunk võ đài
import { sfx, music } from './sfx.js';
import { BUDGET, budgetLevel } from './budget.js'; // hạn mức relay: giảm nhịp / không mở trận mới
import { hush, loadSamples } from './fightSfx.js'; // đăng ký tiếng võ đài (đánh nhẹ / đánh mạnh / đỡ, người dẫn trận) + bài nhạc 'fight'

const JOIN_RANGE = 7.4;
import { poemGate } from './gamePoem.js';
import { injectCss } from './css/inject.js';
import CSS_FIGHT from './css/fight.css.js';
injectCss('fight', CSS_FIGHT); // CSS riêng (tách khỏi styles.css 29/10), chèn lúc module nạp
const WATCH_RANGE = 14, TOP_LINGER_MS = 4000; // theo dõi bảng xếp hạng fight:top khi đứng trong 14 m quanh đài (xem syncTop)
const LIM = 3.6;          // biên đi lại trên đài (± so với tâm, mét)
const SEP = 0.9;          // khoảng cách tối thiểu giữa 2 người (không chồng hình, tính trên mặt sàn 2D)
// Trục sâu v (lên / xuống trên màn hình) đã khoá (25/10/2026): mọi võ sĩ luôn ở v = 0; W / ↑ / Space = nhảy, giữ S / ↓ = cúi.
const V_SAN = 3; // chỉ dùng để kiểm hợp lệ toạ độ v nhận từ host
const SPEED_F = 2.3, SPEED_B = 1.7; // tiến / lùi (m/s)
const JUMP_V = 5.6, GRAV = 12.5; // nhảy cao ~1,25 m
const SEG = 100 / 3; // thanh nộ chia 3 đoạn
// Thanh thủ (chống thủ mãi, thiết kế): đỡ một đòn −(10 + 1,2 × sát thương gốc), cùng tầng trong 1,5 s ×1,3, đòn cuối chuỗi +10
// giữ đỡ quá GD_HOLD_S s −GD_HOLD_DRAIN / s; đổi tầng đỡ −GD_SWITCH và hở GD_SWITCH_S s; không đỡ GD_REGEN_DELAY s thì hồi GD_REGEN / s.
// Về 0: VỠ THỦ (guardbreak GB_S s, sau đó thanh thủ về GB_REFILL); người đỡ chỉ cộng nửa nộ, thanh thủ < GD_LOW_MG thì không cộng.
const GD_MAX = 100, GD_HOLD_S = 1.5, GD_HOLD_DRAIN = 6, GD_SWITCH = 5, GD_SWITCH_S = 0.12, GD_REGEN_DELAY = 0.8, GD_REGEN = 25, GD_SAME_LVL = 1.3, GD_CHAIN = 10, GB_S = 0.9, GB_REFILL = 50, GD_LOW_MG = 30;
const COUNTER_LATE = 0.15, COUNTER_EARLY = 0.1, HINT_MIN_S = 0.6; // phản đòn: cửa sổ thêm sau choáng đỡ, nhận bấm sớm; chữ nhắc giữ tối thiểu
const ROPE_V = 6.2, ROPE_DASH = 4.4, COUNTER_COST = SEG, BREAK_COST = SEG / 2; // phá combo chỉ tốn nửa đoạn nộ; bật dây đài: cao hơn nhảy thường (≈1,17 m, lộn qua đầu đối thủ); phản đòn khi đang đỡ
const ROUND_S = 90, HP_MAX = 220, METER_MAX = 100; // máu dài (trận kéo dài hơn), hiệp 90 s
// Choáng: mỗi đòn trúng nạp thanh choáng (2,2 × sát thương + 4); 1,2 s không bị đánh thì tụt 30/s. Đầy 100 → choáng 2,2 s (sao quay trên đầu),
// đòn đánh vào người đang choáng ăn ×1,5; bấm phím liên tục để tỉnh nhanh hơn; vừa tỉnh thì miễn choáng 4 s. Bị hạ gục thì thanh về 0.
const STUN_MAX = 100, STUN_PER_DMG = 2.2, STUN_BASE = 4, STUN_DECAY = 30, STUN_IDLE = 1.0, DIZZY_S = 2.2, DIZZY_IMMUNE = 4, DIZZY_MULT = 1.5;
// Kỹ năng R: mỗi môn võ một chiêu riêng (cùng thứ tự với STYLES, chọn môn là có chiêu). Tốn đầy nộ (3 đoạn), ~28–32 máu, không trượt
// (bám theo đối thủ cả ngang lẫn hàng); chỉ né được bằng dash (bất tử) hoặc đỡ đúng lúc (JG_S, mất JG_CHIP).
export const SKILLS = [
  { id: 'kbcombo', style: 'kb', icon: '🥊', name: 'Bật dây phi long', short: 'Phi long', desc: 'Lùi đạp dây đài, bật ngược lao tới Superman punch, ôm gáy thúc gối bay hất lên rồi đá xoay hậu khi đối thủ đang rơi: 12 + 14 + 26. Tung trong 4 m; lướt đúng lúc thì né.', cd: 13 },
  { id: 'seiken', style: 'karate', icon: '🥋', name: 'Nhất kích thiên địa', short: 'Nhất kích', desc: 'Gồng kiai 0,4 s, một vạch trắng chém ngang: dịch chuyển xuyên qua đối thủ trong 3,5 m ra sau lưng, 0,4 s sau đòn mới nổ: 50. Nhảy hoặc lướt đúng lúc thì né.', cd: 14 },
  { id: 'tk540', style: 'tkd', icon: '🦵', name: 'Phong lốc thiên cước', short: 'Phong lốc', desc: 'Bật cao xoay 540° tạo lốc xoáy hút đối thủ trong 2,5 m lên không, đá 2 cú trong lốc rồi bổ gót cắm xuống sàn: 12 + 14 + 28. Lướt đúng lúc thì né.', cd: 14 },
  { id: 'chain', style: 'wc', icon: '🐉', name: 'Mộc nhân phân ảnh', short: 'Phân ảnh', desc: 'Lướt tới (tầm 2 m), tách ra 3 bóng phân thân đánh từ trước, sau và trên (10 + 10 + 10), bản thật đánh thốn kình cuối 22. Lướt đúng lúc thì né.', cd: 13 },
  { id: 'scissor', style: 'vvn', icon: '🇻🇳', name: 'Phi thân kẹp cổ lộn vòng', short: 'Kẹp cổ', desc: 'Bay ngang tầm cổ, hai chân kẹp cổ đối thủ, cả hai lộn 2 vòng trên không rồi cắm xuống sàn: 52. Không đỡ được; cúi thì bị cắt kéo thấp (30); lướt đúng lúc thì né.', cd: 13 },
  { id: 'seoi', style: 'judo', icon: '🤼', name: 'Thiên địa ura-nage', short: 'Ura-nage', desc: 'Lao vào nắm đai, ném ngược đối thủ lên cao 4 m, bật theo ôm lại rồi đè xuống sàn: 14 + 36. Không đỡ được.', cd: 13 }, // id cũ 'seoi' giữ nguyên (đấu người / thống kê)
];
// Đòn trúng của các chiêu (đi qua landHit; noScale = không giảm theo combo; mg / mgD = nộ người đánh / người bị đánh nhận; người tung đã tiêu đầy
// nộ nên mg = 0; skill = chỉ đỡ được khi đỡ đúng lúc (JG_S), mất JG_CHIP). R tốn đủ 3 đoạn nộ nên trúng trọn ≈ 50–54 máu (≈ ×1,7 bản cũ,
// mạnh hơn Nộ I 44); nhát cuối trúng trọn khựng 0,16 s, rung ×1,3 (đỡ đúng lúc thì vẫn khựng / rung nhẹ như đỡ thường).
const SKH = {
  kb1: { key: 'kb1', dmg: 12, kb: 0.15, stun: 0.5, bstun: 0.25, shake: 0.6, stop: 0.05, noScale: true, mg: 0, mgD: 2, skill: true },
  kb2: { key: 'kb2', dmg: 14, kb: 0.2, stun: 0.55, bstun: 0.25, shake: 0.8, stop: 0.06, noScale: true, mg: 0, mgD: 2, body: true, skill: true },
  kbEnd: { key: 'kbEnd', dmg: 26, kb: 1.6, stun: 0.8, bstun: 0.3, shake: 2.35, stop: 0.16, knockdown: true, noScale: true, mg: 0, skill: true },
  seiken: { key: 'seiken', dmg: 50, kb: 2.0, stun: 0.9, bstun: 0.4, shake: 2.85, stop: 0.16, knockdown: true, noScale: true, mg: 0, skill: true },
  tk1: { key: 'tk1', dmg: 12, kb: 0, stun: 0.6, bstun: 0.25, shake: 1.0, stop: 0.07, noScale: true, mg: 0, mgD: 2, skill: true },
  tk2: { key: 'tk2', dmg: 14, kb: 0, stun: 0.6, bstun: 0.25, shake: 1.3, stop: 0.08, noScale: true, mg: 0, skill: true },
  tkEnd: { key: 'tkEnd', dmg: 28, kb: 0.4, stun: 0.8, bstun: 0.3, shake: 3.0, stop: 0.16, knockdown: true, noScale: true, mg: 0, skill: true },
  wc: { key: 'wc', dmg: 10, kb: 0.15, stun: 0.4, bstun: 0.2, shake: 0.35, stop: 0.02, noScale: true, mg: 0, mgD: 1, skill: true },
  wcEnd: { key: 'wcEnd', dmg: 22, kb: 1.8, stun: 0.8, bstun: 0.3, shake: 2.35, stop: 0.16, knockdown: true, noScale: true, mg: 0, skill: true },
  vvLow: { key: 'vvLow', dmg: 30, kb: 0.4, stun: 0.8, bstun: 0.3, shake: 2.4, stop: 0.12, knockdown: true, trip: true, noScale: true, mg: 0, skill: true }, // Vovinam R gặp đối thủ cúi: đáp xuống cắt kéo thấp
  vvn: { key: 'vvn', dmg: 52, kb: 0.6, stun: 0.8, bstun: 0.3, shake: 3.1, stop: 0.16, knockdown: true, noScale: true, mg: 0, skill: true },
  jd1: { key: 'jd1', dmg: 14, kb: 0, stun: 0.6, bstun: 0.25, shake: 1.6, stop: 0.08, noScale: true, mg: 0, mgD: 2, skill: true },
  seoi: { key: 'seoi', dmg: 36, kb: 0.5, stun: 0.8, bstun: 0.3, shake: 4.4, stop: 0.16, knockdown: true, noScale: true, mg: 0, skill: true },
};
const SKILL_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Numpad5', 'Numpad6'];
const DASH_S = 0.2, DASH_U = 1.5, DASH_CD = 3, DASH_TAP = 0.28, DASH_INV = 0.22; // dash: bấm cùng hướng (A / D) 2 lần trong 0,28 s → lướt ngang 0,2 s, bất tử 0,22 s (né đòn / kỹ năng R), hồi 3 s mỗi hướng
const TAUNT_S = 0.3; // Kickboxing lắc vai khiêu khích sau cú đá đầu trúng
const REST_S = 0.14; // nghỉ sau mỗi đòn trên đất trước khi ra đòn kế (đánh thường không liền tù tì)
const ICHI_S = 0.6, ICHI_SLOW = 0.3, ROPE_SAG_S = 0.5, ROPE_SAG = 0.3, ROPE_BACK = 0.3; // 一撃: im lặng 0,6 s thật ở tốc độ 30 % trước K.O.; dây đài võng 0,5 s (chỉ hình), người bật lại 0,3 m
const INTRO_S = 2.1, KO_S = 2.8, KO_SLOW_S = 1.1, KO_SLOW = 0.28, KO_LEAD_S = 0.4; // K.O.: quay chậm 1,1 s thật ở tốc độ 28 %; cảnh phim K.O. bắt đầu sau 0,4 s quay chậm đầu
const DOWN_S = 0.9, RISE_S = 0.55, WAKE_INVUL = 0.45;
const OTG_MAX = 3, OTG_MULT = 0.5, OTG_FROM = 0.15; // đánh người đang nằm: nửa sát thương, tối đa 3 đòn mỗi lần ngã (không khoá nằm mãi)
const MG_HIT_A = 4, MG_HEAVY_A = 8, MG_HIT_D = 3, MG_BLK_A = 2, MG_BLK_D = 4; // nộ nhận được: đánh thường trúng / đòn mạnh Y U (cả bản trên không) trúng / bị trúng / đánh vào thế đỡ / đỡ được (= đánh thường)
const HEAVY_KEYS = new Set(['hook', 'hkick', 'pound', 'stomp', 'jdAirJuji', 'jdAirKani', 'kbAirY', 'kbAirU', 'kaAirY', 'kaAirU', 'tkAirY', 'tkAirU', 'wcAirY', 'wcAirU', 'vvAirY', 'vvAirU']);
const SUPER_COST = 2 * SEG; // chiêu Nộ (I) tốn 2 đoạn nộ, bằng kỹ năng R: phải chọn dùng cái nào
const SKILL_COST = METER_MAX; // kỹ năng riêng (R) tốn đầy cả 3 đoạn nộ (đặc biệt hơn Nộ I, 2 đoạn)
const JG_S = 0.3, JG_CHIP = 0.25; // kỹ năng R chỉ đỡ được khi bấm đỡ đúng lúc (trong 0,3 s trước khi trúng): mất 25 %; giữ đỡ từ trước thì bị phá thủ
const ROLL_S = 0.42, ROLL_D = 2.6, ROLL_PASS = 1.1, ROLL_MAX = 3.4; // Shift lúc nằm: lăn (mặc định lăn qua phía bên kia đối thủ) // bất tử ngắn sau khi đứng dậy (không bị đè đòn liên tục)
// Nộ (đầy nộ): cảnh quay riêng. Đóng băng + tối màn + zoom sát người tung chiêu, lướt tới không hụt được (đối thủ đứng yên),
// trúng là chuỗi 5 đòn liên hoàn cận cảnh, đòn cuối đá lửa hất bay. Chỉ hụt khi đối thủ đang nằm sàn / đứng dậy.
const SUPER_NAME = 'LIÊN HOÀN HỎA CƯỚC', SUPER_FLASH = 0.85, SUPER_RUSH_V = 13, SUPER_RUSH_MAX = 0.55, SUPER_GAP = 0.95;
const SUPER_HITS = [
  { at: 0.00, pose: 'jab', len: 0.22, dmg: 6 },
  { at: 0.22, pose: 'cross', len: 0.24, dmg: 6 },
  { at: 0.46, pose: 'kick', len: 0.28, dmg: 8, body: true },
  { at: 0.74, pose: 'rkick', len: 0.32, dmg: 8, body: true },
  { at: 1.06, pose: 'upkick', len: 0.7, dmg: 16, final: true },
];
// Chiêu Nộ mặt đất theo môn võ (5 nhát, tổng 44, tư thế riêng của môn; fin = kiểu cú cuối: launch hất bay (mặc định), throw quật
// lộn qua vai nằm ngửa, slam quật xuống trước mặt, push đẩy văng xa). own: tư thế đã đúng môn (không qua STYLES.map).
const SUPER_BY_STYLE = {
  kb: [{ at: 0, pose: 'kbknee', len: 0.3, dmg: 6, body: true, dy: 0.25 }, { at: 0.32, pose: 'kbknee', len: 0.3, dmg: 8, body: true, dy: 0.6 }, { at: 0.64, pose: 'kbknee', len: 0.3, dmg: 8, body: true, dy: 1.0 }, { at: 0.98, pose: 'kbhead', len: 0.22, dmg: 22, final: true, fin: 'rope' }], // Ôm gáy tam gối: mỗi cú gối nhấc đối thủ cao hơn (dy), đá cao vòng cầu bốc lửa hất xoáy văng vào dây, dây bật trả lại
  karate: [{ at: 0, pose: 'kaoi', len: 0.3, dmg: 6, kanji: '一' }, { at: 0.24, pose: 'kagyaku', len: 0.3, dmg: 6, body: true, kanji: '二' }, { at: 0.5, pose: 'kamae', len: 0.3, dmg: 8, body: true, kanji: '三' }, { at: 0.8, pose: 'kashuto', len: 0.2, dmg: 8, kanji: '四' }, { at: 1.08, pose: 'kagyaku', len: 0.3, dmg: 16, final: true, fin: 'blast', body: true, kanji: '五' }], // Ngũ hình kata: mỗi đòn một chữ số Hán bay lên + bóng mờ; tsuki cuối phát sóng gió hình nón đẩy bay ngang đập dây
  tkd: [{ at: 0, pose: 'tkfront', len: 0.23, dmg: 6, body: true, ay: 0 }, { at: 0.26, pose: 'tkyop', len: 0.26, dmg: 6, body: true, ay: 0.7 }, { at: 0.54, pose: 'tkfront', len: 0.23, dmg: 8, body: true, ay: 1.4 }, { at: 0.82, pose: 'tkyop', len: 0.26, dmg: 8, body: true, ay: 2.1 }, { at: 1.16, pose: 'tknaeryo', len: 0.55, dmg: 16, final: true, fin: 'slam', ay: 2.6, drop: true }], // Thang trời: mỗi cú đá đạp lên người đối thủ làm bậc cao hơn (ay), cú cuối lộn bổ gót từ đỉnh // len ≈ 0,08 / mốc trúng của tư thế: chân duỗi đúng lúc nhát đánh
  wc: [{ at: 0, pose: 'wcchain', len: 0.36, dmg: 6 }, // Nộ Vịnh Xuân giờ là sóng chưởng (WC_WAVE_HITS); giữ mục này để choosePose biết Nộ môn này có tư thế riêng
       { at: 0.2, pose: 'wcchain', len: 0.36, dmg: 6 }, { at: 0.4, pose: 'wclap', len: 0.26, dmg: 8 }, { at: 0.66, pose: 'wcbong', len: 0.26, dmg: 8, body: true }, { at: 0.94, pose: 'wcdouble', len: 0.21, dmg: 16, final: true, fin: 'push', body: true }],
  vvn: [{ at: 0, pose: 'divekick', len: 0.35, dmg: 8, body: true, slide: 'rope' }, { at: 0.45, pose: 'stance', len: 0.3, dmg: 8, body: true, stay: true, slide: 'back', rope: true }, { at: 0.9, pose: 'vvscissor', len: 0.5, dmg: 10, body: true }, { at: 1.3, pose: 'vvelbow', len: 0.3, dmg: 18, final: true, fin: 'slam' }], // Song phi cước bật dây: đạp hai chân vào ngực, đối thủ trượt văng ra dây (slide), dây bật lại (stay: người tung đứng chờ), đòn chân kẹp quật xoay, chỏ bổ kết thúc
  judo: [{ at: 0, pose: 'jdseoi', len: 0.5, dmg: 6, body: true, mill: true }, { at: 0.55, pose: 'jdthrow', len: 0.5, dmg: 8, body: true, mill: true }, { at: 1.1, pose: 'jduchimata', len: 0.5, dmg: 10, body: true, mill: true }, { at: 1.65, pose: 'jdkesa', len: 0.6, dmg: 20, final: true, fin: 'pin', body: true }], // Bão quật cối xay: 3 cú quật (seoi-nage, harai-goshi, uchi-mata), mỗi lần đối thủ quay 360° quanh Judo như cánh cối xay; cuối cùng đè giữ, bảng 一本 IPPON
};
// Nộ Vịnh Xuân: CHƯỞNG PHONG XA. Gồng WAVE_WIND s (đối thủ tung Nộ lúc này vẫn là song chiêu đối đầu), rồi phóng sóng chưởng bay WAVE_V m/s
// tới WAVE_RANGE m trong thời gian chạy (không đóng băng): nhảy qua (y > WAVE_JUMP) / lướt xuyên (bất tử) thì né, cúi không né; đỡ (đứng hoặc
// thấp) mất WAVE_BLK, bị đẩy lùi WAVE_PUSH m; trúng WAVE_DMG rồi vào cảnh Nộ: lướt tới 6 xung quyền + thốn kình (WC_WAVE_HITS). Hụt / bị đỡ
// vẫn mất nộ; Vịnh Xuân đứng thu chưởng (WC_WAVE_REC, không huỷ được). Đối thủ tung Nộ khi sóng đang bay: sóng tan.
const WAVE_WIND = 0.3, WAVE_V = 8, WAVE_RANGE = 5, WAVE_DMG = 12, WAVE_BLK = 8, WAVE_PUSH = 1.5, WAVE_JUMP = 0.45;
const WC_WAVE_HITS = [ // cont: nhát nối tiếp trong cùng tư thế xung quyền (không đặt lại tiến độ tư thế)
  { at: 0, pose: 'wcchain', len: 0.36, dmg: 3 }, { at: 0.09, dmg: 3, cont: true }, { at: 0.18, dmg: 3, cont: true }, { at: 0.27, dmg: 3, cont: true },
  { at: 0.36, pose: 'wcchain', len: 0.36, dmg: 3 }, { at: 0.45, dmg: 3, cont: true },
  { at: 0.66, pose: 'wcdouble', len: 0.21, dmg: 14, final: true, fin: 'push', body: true },
];
const WC_WAVE_REC = { key: 'wcWave', pose: 'wcwave', startup: 0, active: 0, recovery: 0.8, range: 0, dmg: 0, kb: 0, stun: 0, bstun: 0, shake: 0, stop: 0, own: true };
const NO_CANCEL = new Set(['superEnd', 'wcWave']); // thu thế không huỷ được bằng đòn / kỹ năng / Nộ
const SUPER_GUARD = 0.3; // Nộ bị đỡ (giữ đỡ lúc bị tóm): mỗi nhát còn 30 %, cú cuối không hất bay
// Va chạm chiêu Nộ: người bị nhắm tung chiêu Nộ đáp trả trong lúc gồng / lướt → hai bên lao vào giữa, 6 nhịp đấm – đỡ luân phiên
// (mỗi nhịp −2 cho người đỡ), cú va cuối −5 mỗi bên và hất lùi nhau. Tổng mỗi người ~11 máu thay vì 44.
const CLASH_IN = 0.3, CLASH_BEAT = 0.26, CLASH_BEATS = 6, CLASH_FINAL = CLASH_IN + CLASH_BEAT * CLASH_BEATS, CLASH_END = CLASH_FINAL + 0.4;
const CLASH_POSES = ['jab', 'kick', 'cross', 'rkick', 'bxhook', 'sidekick'];
// Nộ trên không (bấm I khi đang nhảy, đủ nộ): PHƯỢNG HOÀNG GIÁNG THẾ — lơ lửng gồng, lao chéo xuống tóm,
// hất đối thủ lên không đá liên hoàn rồi giáng cả hai xuống sàn.
const SUPER_AIR_NAME = 'PHƯỢNG HOÀNG GIÁNG THẾ';
const SUPER_AIR_HITS = [
  { at: 0.00, pose: 'tornado', len: 0.22, dmg: 6, dy: 0.9 },
  { at: 0.22, pose: 'kick', len: 0.22, dmg: 6, dy: 1.3, body: true },
  { at: 0.44, pose: 'tornado', len: 0.26, dmg: 8, dy: 1.7 },
  { at: 0.70, pose: 'jab', len: 0.2, dmg: 8, dy: 1.9 },
  { at: 1.00, pose: 'stomp', len: 0.5, dmg: 18, dy: 0, final: true },
];
const SUPER_END = { key: 'superEnd', pose: 'upkick', startup: 0, active: 0, recovery: 0.7, range: 0, dmg: 0, kb: 0, stun: 0, bstun: 0, shake: 0, stop: 0 };
const COMBO_SCALE = [1, 0.85, 0.7, 0.55], COMBO_MAX = 4; // sát thương giảm dần trong combo, đòn thứ 4 luôn hạ gục
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Bảng đòn: thời gian (s) ra đòn / trúng / thu tay, tầm (m), sát thương, đẩy lùi (m), choáng (s) khi trúng / khi đỡ.
export const MOVES = {
  jab: { key: 'jab', label: 'Đấm', pose: 'jab', startup: 0.08, active: 0.10, recovery: 0.18, range: 1.05, dmg: 5, kb: 0.3, stun: 0.3, bstun: 0.18, shake: 0.4, stop: 0.05, lunge: 0.3 },
  hook: { key: 'hook', label: 'Đấm xoáy', pose: 'spinup', startup: 0.24, active: 0.14, recovery: 0.46, range: 1.1, dmg: 12, kb: 0.5, stun: 0.8, bstun: 0.28, shake: 1.3, stop: 0.1, lunge: 0.4, knockdown: true, launch: 3.6, hop: 1.9, fire: 'fist', swirl: true, cd: 4 }, // đấm xoáy từ dưới lên: xoay người một vòng, nắm đấm bốc lửa vút lên hất đối thủ; hồi chiêu 4 s
  kick: { key: 'kick', label: 'Đá', pose: 'kick', startup: 0.14, active: 0.12, recovery: 0.26, range: 1.35, dmg: 8, kb: 0.6, stun: 0.36, bstun: 0.22, shake: 0.7, stop: 0.07, lunge: 0.35 },
  hkick: { key: 'hkick', label: 'Đá santo', pose: 'upkick', startup: 0.26, active: 0.2, recovery: 0.5, range: 1.25, dmg: 16, kb: 0.7, stun: 0.9, bstun: 0.3, shake: 1.6, stop: 0.12, knockdown: true, launch: 4.6, hop: 3.9, lunge: 0.35, cd: 6 }, // hồi chiêu 6 s; đá santo ngược: bật lên lộn vòng ra sau, chân quét lên mặt; đối thủ bay lên rồi rơi xuống ngã
  special: { key: 'special', label: 'Nộ', pose: 'special', startup: 0.20, active: 0.18, recovery: 0.55, range: 1.2, dmg: 22, kb: 1.4, stun: 0.7, bstun: 0.4, shake: 1.8, stop: 0.14, knockdown: true, meter: SEG, fire: 'fist', lunge: 0.4 },
};
MOVES.hkick.fire = 'foot'; // đá móc lên: chân bốc lửa
// Bấm lại cùng nút trong 0,9 s thì ra đòn kia (đấm trái ↔ đấm phải, đá thẳng ↔ đá tạt), nhìn như combo thật.
MOVES.cross = { ...MOVES.jab, key: 'cross', label: 'Đấm thẳng', pose: 'cross', startup: 0.1, active: 0.1, recovery: 0.2, range: 1.1, dmg: 6, kb: 0.4, stun: 0.32, shake: 0.55, stop: 0.06, lunge: 0.35 };
MOVES.rkick = { ...MOVES.kick, key: 'rkick', label: 'Đá tạt', pose: 'rkick', startup: 0.16, active: 0.12, recovery: 0.3, range: 1.4, dmg: 9, kb: 0.75, stun: 0.4, shake: 0.8, stop: 0.08, lunge: 0.3 };
// Đòn trên không (đang nhảy bấm H / J): búa bổ phá thủ (đỡ không được), đá bay chéo xuống.
MOVES.hammer = { key: 'hammer', label: 'Búa bổ', pose: 'hammer', startup: 0.08, active: 0.24, recovery: 0.2, range: 1.1, dmg: 9, kb: 0.45, stun: 0.5, bstun: 0.3, shake: 1.0, stop: 0.08, air: true, overhead: true, ytol: 1.2, fall: 3.2 };
MOVES.divekick = { key: 'divekick', label: 'Đá bay', pose: 'divekick', startup: 0.1, active: 0.5, recovery: 0.2, range: 1.0, dmg: 10, kb: 0.9, stun: 0.55, bstun: 0.3, shake: 1.1, stop: 0.09, air: true, ytol: 1.2, dive: 3.6, dash: 6.8, bounce: true }; // lao chéo thoải: từ đỉnh nhảy bay xa ~1,4 m
// Phản đòn: đang choáng đỡ mà bấm H / J (tốn 1 đoạn nộ) → xô mạnh đối thủ ra, thoát bị ép góc.
MOVES.counter = { key: 'counter', lvl: 'mid', label: 'Phản đòn', pose: 'shove', startup: 0.05, active: 0.12, recovery: 0.3, range: 1.25, dmg: 4, kb: 1.6, stun: 0.5, bstun: 0.3, shake: 0.9, stop: 0.07, meter: COUNTER_COST };
// Vệt gió theo tay / chân ra đòn (aL / aR tay trái / phải, fL / fR chân trái / phải).
const LIMB_KEYS = { aL: 1, aR: 1, fL: 1, fR: 1 };
const LIMB = { jab: 'aL', cross: 'aR', hook: 'aR', special: 'aR', counter: 'aR', hammer: 'aR', kick: 'fL', divekick: 'fL', rkick: 'fR', hkick: 'fR' };
// Đòn khi đang nhảy: H đấm nhẹ, J đá nhẹ (dùng nhiều lần mỗi lần nhảy), Y đấm xuống đất, U đạp mạnh (mỗi lần nhảy một đòn mạnh); I trên không là Nộ trên không. (Phím K / gió lốc đã bỏ.)
MOVES.airjab = { key: 'airjab', label: 'Đấm nhẹ', pose: 'jab', startup: 0.06, active: 0.12, recovery: 0.16, range: 1.0, dmg: 5, kb: 0.3, stun: 0.35, bstun: 0.2, shake: 0.4, stop: 0.05, air: true, light: true, ytol: 1.2 };
MOVES.airkick = { key: 'airkick', label: 'Đá nhẹ', pose: 'kick', startup: 0.08, active: 0.14, recovery: 0.2, range: 1.25, dmg: 7, kb: 0.45, stun: 0.4, bstun: 0.22, shake: 0.6, stop: 0.06, air: true, light: true, ytol: 1.2 };
MOVES.pound = { key: 'pound', label: 'Thiên quyền giáng', pose: 'pound', startup: 0.1, active: 0.7, recovery: 0.32, range: 1.1, dmg: 12, kb: 0.6, stun: 0.6, bstun: 0.3, shake: 1.6, stop: 0.1, air: true, overhead: true, ytol: 1.5, fall: 9, quake: 1.7 };
MOVES.stomp = { key: 'stomp', label: 'Thiết cước đạp', pose: 'stomp', startup: 0.12, active: 0.7, recovery: 0.3, range: 0.95, dmg: 15, kb: 1.0, stun: 0.7, bstun: 0.35, shake: 1.8, stop: 0.12, air: true, ytol: 1.6, fall: 7, knockdown: true, bounce: true, overhead: true }; // đạp từ trên xuống: đỡ không được
MOVES.tornado = { key: 'tornado', label: 'Đá gió lốc', pose: 'tornado', startup: 0.08, active: 0.5, recovery: 0.25, range: 1.5, dmg: 5, kb: 0.1, drift: 1.6, stun: 0.4, bstun: 0.2, shake: 0.7, stop: 0.05, air: true, ytol: 1.4, multi: 3, every: 0.15, hover: true, swirl: true };
const QUAKE = { key: 'quake', label: 'Chấn động', dmg: 8, kb: 0.8, stun: 0.6, bstun: 0.3, shake: 1.4, stop: 0.08, overhead: true };
Object.assign(LIMB, { airjab: 'aL', airkick: 'fL', pound: 'aR', stomp: 'fL', tornado: 'fR' });
const AIR = { jab: 'airjab', kick: 'airkick', hook: 'pound', hkick: 'stomp' };
// Y / U là kỹ năng có hồi chiêu: đòn trên không dùng chung hồi chiêu với đòn mặt đất cùng phím (đấm xoáy 4 s, đá santo 6 s).
const AIR_CD = { pound: 'hook', stomp: 'hkick', jdAirJuji: 'hook', jdAirKani: 'hkick', kbAirY: 'hook', kbAirU: 'hkick', kaAirY: 'hook', kaAirU: 'hkick', tkAirY: 'hook', tkAirU: 'hkick', wcAirY: 'hook', wcAirU: 'hkick', vvAirY: 'hook', vvAirU: 'hkick' };
// Chuỗi combo: bấm H/J liên tục (mỗi đòn trước phải chạm người, bấm trong 0,9 s) → đòn kế theo chuỗi; đủ 5 đòn là đòn kết (CHAIN_LEN).
MOVES.uppercut = { key: 'uppercut', label: 'Đấm móc lên', pose: 'uppercut', startup: 0.12, active: 0.12, recovery: 0.36, range: 1.0, dmg: 11, kb: 0.5, stun: 0.7, bstun: 0.3, shake: 1.3, stop: 0.11, knockdown: true, launch: 3.0, lunge: 0.3 };
MOVES.spinkick = { key: 'spinkick', label: 'Đá xoay hậu', pose: 'spinkick', startup: 0.2, active: 0.12, recovery: 0.4, range: 1.45, dmg: 13, kb: 1.6, stun: 0.6, bstun: 0.32, shake: 1.5, stop: 0.12, knockdown: true, lunge: 0.3 };
MOVES.highkick = { key: 'highkick', label: 'Đá cao', pose: 'highkick', startup: 0.16, active: 0.12, recovery: 0.38, range: 1.4, dmg: 12, kb: 0.9, stun: 0.6, bstun: 0.3, shake: 1.3, stop: 0.11, knockdown: true, launch: 3.2, lunge: 0.3 };
MOVES.heavy = { ...MOVES.cross, key: 'heavy', label: 'Trọng quyền', pose: 'heavy', startup: 0.16, active: 0.12, recovery: 0.36, dmg: 13, kb: 1.8, stun: 0.6, shake: 1.4, stop: 0.12, knockdown: true, lunge: 0.5 };
Object.assign(LIMB, { uppercut: 'aR', spinkick: 'fR', highkick: 'fL', heavy: 'aR' });
// Chuỗi 5 đòn: H liên tục = quyền anh (jab → đấm thẳng → móc trái → móc lên → đấm vòng cầu), J liên tục = karate
// (mae-geri → mawashi-geri → yoko-geri → ushiro-mawashi → kakato-otoshi). Đổi phím giữa chừng thì mở chuỗi mới.
MOVES.lhook = { key: 'lhook', label: 'Móc trái', pose: 'bxhook', startup: 0.12, active: 0.1, recovery: 0.26, range: 1.0, dmg: 7, kb: 0.3, stun: 0.4, bstun: 0.22, shake: 0.7, stop: 0.07, lunge: 0.25 };
MOVES.rupper = { key: 'rupper', label: 'Móc lên', pose: 'uppercut', startup: 0.12, active: 0.1, recovery: 0.3, range: 0.95, dmg: 8, kb: 0.3, stun: 0.45, bstun: 0.25, shake: 0.9, stop: 0.08, lunge: 0.2 };
MOVES.overhand = { key: 'overhand', label: 'Đấm vòng cầu', pose: 'overhand', startup: 0.2, active: 0.12, recovery: 0.4, range: 1.15, dmg: 16, kb: 1.6, stun: 0.7, bstun: 0.32, shake: 1.6, stop: 0.13, knockdown: true, lunge: 0.45 };
MOVES.sidekick = { key: 'sidekick', label: 'Yoko-geri', pose: 'sidekick', startup: 0.16, active: 0.12, recovery: 0.3, range: 1.45, dmg: 9, kb: 0.35, stun: 0.45, bstun: 0.25, shake: 0.9, stop: 0.08, lunge: 0.3 };
MOVES.spinback = { ...MOVES.spinkick, key: 'spinback', label: 'Ushiro-mawashi', dmg: 10, kb: 0.35, stun: 0.5, knockdown: false };
MOVES.axekick = { key: 'axekick', label: 'Kakato-otoshi', pose: 'axekick', startup: 0.24, active: 0.12, recovery: 0.42, range: 1.25, dmg: 17, kb: 0.9, stun: 0.7, bstun: 0.35, shake: 1.8, stop: 0.14, knockdown: true, overhead: true, lunge: 0.3 };
MOVES.kick.label = 'Mae-geri'; MOVES.rkick.label = 'Mawashi-geri';
Object.assign(LIMB, { lhook: 'aL', rupper: 'aR', overhand: 'aR', sidekick: 'fL', spinback: 'fR', axekick: 'fR' });
const CHAINS = { H: 'jab', HH: 'cross', HHH: 'lhook', HHHH: 'rupper', HHHHH: 'overhand', J: 'kick', JJ: 'rkick', JJJ: 'sidekick', JJJJ: 'spinback', JJJJJ: 'axekick' };
const CHAIN_LEN = 5;
const CHAIN_NAME = { HHHHH: 'QUYỀN ANH LIÊN HOÀN 5 ĐÒN', JJJJJ: 'KARATE NGŨ LIÊN CƯỚC' };
// Môn võ: chỉ đổi hình (khoá tư thế của đòn → tư thế riêng trong world.js animateFightPose), không đổi thời gian / tầm / sát thương.
// Áp cho mọi chỗ dùng tư thế đòn: chuỗi H / J, Y / U, phản đòn, các nhát của chiêu Nộ và va chạm Nộ.
// sup = tên chiêu Nộ (I) của môn trên mặt đất (Nộ trên không dùng chung SUPER_AIR_NAME); trang phục theo môn: world.js OUTFITS['ma_' + id].
const STYLES = [
  { id: 'kb', tag: 'Quyền anh & Muay Thái', name: 'Kickboxing', icon: '🥊', desc: 'H quyền anh · J Muay Thái (teep, đá đùi, gối)', sup: 'ÔM GÁY TAM GỐI', map: { jab: 'kbjab', cross: 'kbcross', bxhook: 'kbhook', uppercut: 'kbupper', overhand: 'kboverhand', rkick: 'kbbody', highkick: 'kbhead', vvknee: 'kbknee', shove: 'kbcross' } },
  { id: 'karate', tag: 'Dứt khoát, một đòn', name: 'Karatedo', icon: '🥋', desc: 'Tay lẫn chân: oi-zuki, gyaku-zuki, mae-geri, shuto', sup: 'NGŨ HÌNH KATA', map: { jab: 'kaoi', cross: 'kagyaku', bxhook: 'kashuto', uppercut: 'empi', overhand: 'uraken', spinup: 'kagyaku', shove: 'kagyaku', kick: 'kamae', rkick: 'kamawashi', sidekick: 'kayoko', highkick: 'kajodan' } },
  { id: 'tkd', tag: 'Đòn chân tầm xa', name: 'Taekwondo', icon: '🦵', desc: 'Toàn đòn chân, tầm xa: ap, dollyo, dwi, naeryo chagi', sup: 'THANG TRỜI', map: { jab: 'tkfront', cross: 'tkround', rkick: 'tkround', bxhook: 'tkhook', uppercut: 'tkjump', overhand: 'tknaeryo', axekick: 'tknaeryo', kick: 'tkfront', sidekick: 'tkyop', spinkick: 'tkback', spinup: 'tkspin', shove: 'tkfront', highkick: 'tkround', upkick: 'tkjump', tornado: 'tktwio' } },
  { id: 'wc', tag: 'Áp sát liên hoàn', name: 'Vịnh Xuân', icon: '🐉', desc: 'Liên hoàn quyền đường giữa, chưởng, đạp thấp, thốn kình', sup: 'CHƯỞNG PHONG XA', map: { stance: 'st_wc', jab: 'wcchain', cross: 'wcpalm', bxhook: 'wclap', uppercut: 'wcdouble', overhand: 'wcchain', kick: 'wcstomp', rkick: 'wcknee', sidekick: 'wcknee', highkick: 'wcknee', spinkick: 'wcbong', spinup: 'wcchain', shove: 'wcdouble' } },
  { id: 'vvn', tag: 'Bay người kẹp ngã', name: 'Vovinam', icon: '🇻🇳', desc: 'Chỏ, gối ôm gáy, kẹp cổ, đòn chân kẹp ngã', sup: 'SONG PHI CƯỚC BẬT DÂY', map: { jab: 'vvclinch', cross: 'vvelbow', bxhook: 'vvknee', uppercut: 'vvknee', overhand: 'vvelbow', spinkick: 'vvscissor', axekick: 'vvscissor', spinup: 'vvknee', upkick: 'vvscissor', shove: 'vvelbow' } },
  { id: 'judo', tag: 'Nắm, vật, quật', name: 'Judo', icon: '🤼', desc: 'Nắm áo, kéo, quật vai, gạt chân, đòn hi sinh ura-nage / tomoe-nage (chuỗi 3 đòn)', sup: 'BÃO QUẬT CỐI XAY', map: { stance: 'st_judo', jab: 'jdgrab', cross: 'jdpull', bxhook: 'jdpull', uppercut: 'jdseoi', overhand: 'jdseoi', kick: 'jdkouchi', rkick: 'jdouchi', sidekick: 'jdkouchi', spinkick: 'jdreap', axekick: 'jdseoi', spinup: 'jduchimata', upkick: 'jduchimata', highkick: 'jduchimata', shove: 'jdpull', tornado: 'jdairkumi', divekick: 'jdairkumi', stomp: 'jdjuji', pound: 'jdjuji' } },
];
const STYLE_BY = Object.fromEntries(STYLES.map((x) => [x.id, x]));
// Dấu ấn môn trong cảnh K.O.: màu chủ đạo (c) / phụ (c2); tư thế thắng riêng (mọi kiểu thắng hiệp, world.js win_<môn>).
const STYLE_MARK = { kb: { c: '#ef4444', c2: '#f97316' }, karate: { c: '#f8fafc', c2: '#111827' }, tkd: { c: '#3b82f6', c2: '#93c5fd' }, wc: { c: '#2dd4bf', c2: '#99f6e4' }, vvn: { c: '#2563eb', c2: '#fbbf24' }, judo: { c: '#f8fafc', c2: '#3b82f6' } };
const winPoseOf = (F) => (F.style === 'vvn' ? ['vvsalute', 0.5] : STYLE_BY[F.style] ? [`win_${F.style}`, Math.min(1, F.t / 1.2)] : ['win', 0]);
// ---- Chuỗi H / J riêng theo môn võ (đòn đặc trưng của từng môn, tác động lên đối thủ theo loại đòn) ----
// Cờ tác động mới (landHit): clinch = giữ sát (không đẩy ra), pull = kéo đối thủ về phía mình (kuzushi), trip = gạt ngã tại chỗ
// (ngã ngửa), throwOver = quật lộn qua vai sang phía sau lưng người quật, throwFront = quật qua hông xuống trước mặt (cả hai:
// đối thủ bay vòng cung, lộn người trong tư thế 'thrown', chạm sàn nằm ngửa luôn). Tổng sát thương mỗi chuỗi giữ gần chuỗi cũ
// (H ~42, J ~53); Judo chuỗi 3 đòn (nắm áo → kéo → quật) nên ít nhát nhưng đòn quật nặng.
const VV_TURN = 4.5 * Math.PI, VV_SLAM = 0.9; // Vovinam R: lộn 2 vòng + 1/4 (đối thủ nằm ngang lúc cắm sàn), chạm sàn ở 0,9 s sau khi kẹp
const seg2 = (u, a, b) => Math.max(0, Math.min(1, (u - a) / (b - a))), sm2 = (x) => x * x * (3 - 2 * x); // tiến độ / ease cho kịch bản kỹ năng
const vvPy = (tau) => 1.4 + 0.9 * sm2(seg2(tau, 0, 0.35)) - 1.85 * seg2(tau, 0.6, VV_SLAM) ** 2; // Vovinam R: độ cao tâm lộn (cổ đối thủ) theo thời gian sau khi kẹp
const vvAng = (tau) => VV_TURN * sm2(seg2(tau, 0.05, VV_SLAM)); // góc lộn đã quay
const SM = (key, base, o) => { MOVES[key] = { ...MOVES[base], key, own: true, ...o }; return key; }; // own: tư thế riêng, không qua STYLES.map
// Kickboxing: J = Muay Thái (teep đạp trước, đá đùi, đá thân, gối ôm gáy, đá cao).
SM('kbTeep', 'kick', { label: 'Teep (đạp trước)', pose: 'kick', dmg: 7, kb: 0.95, body: true, range: 1.45 });
SM('kbLow', 'rkick', { label: 'Low kick (đá đùi)', pose: 'kblow', dmg: 9, kb: 0.25, body: true, range: 1.3, stun: 0.45 });
SM('kbBody', 'rkick', { label: 'Đá thân vòng cầu', pose: 'kbbody', dmg: 10, kb: 0.5, body: true });
SM('kbKnee', 'kick', { label: 'Gối ôm gáy', pose: 'kbknee', startup: 0.12, range: 0.95, dmg: 10, kb: 0, clinch: true, body: true, lunge: 0.4 });
SM('kbHead', 'highkick', { label: 'Đá cao vòng cầu', pose: 'kbhead', dmg: 16, launch: 0 }); // trúng thì lắc vai khiêu khích (taunt)
// Karatedo: H = tay lẫn chân (oi-zuki → gyaku-zuki → mae-geri → shuto → jodan mawashi-geri); J = ngũ liên cước như cũ.
SM('kaOi', 'jab', { label: 'Oi-zuki', pose: 'kaoi', startup: 0.1, range: 1.2, dmg: 5, lunge: 0.45 });
SM('kaGyaku', 'cross', { label: 'Gyaku-zuki', pose: 'kagyaku', dmg: 6, kb: 0.45 });
SM('kaMae', 'kick', { label: 'Mae-geri', pose: 'kamae', dmg: 8, body: true });
SM('kaShuto', 'lhook', { label: 'Shuto-uchi', pose: 'kashuto', dmg: 6});
SM('kaJodan', 'highkick', { label: 'Jodan mawashi-geri', pose: 'kajodan', dmg: 14, launch: 0 });
// Taekwondo: toàn đòn chân, tầm xa. H = ap chagi → dollyo chagi → ap → dollyo → naeryo chagi (bổ gót, phá thủ);
// J = yop chagi → huryeo chagi → dwi chagi → dollyo → twio dollyo (bật xoay, hất bay).
SM('tkAp', 'kick', { label: 'Ap chagi', pose: 'tkfront', startup: 0.11, range: 1.45, dmg: 6, kb: 0.45 });
SM('tkDollyo', 'rkick', { label: 'Dollyo chagi', pose: 'tkround', range: 1.5, dmg: 7 });
SM('tkAp2', 'kick', { label: 'Ap chagi', pose: 'tkfront', startup: 0.11, range: 1.45, dmg: 6, kb: 0.45 });
SM('tkDollyo2', 'rkick', { label: 'Dollyo chagi', pose: 'tkround', range: 1.5, dmg: 8 });
SM('tkNaeryo', 'axekick', { label: 'Naeryo chagi', pose: 'tknaeryo', range: 1.4, dmg: 14 });
SM('tkYop', 'sidekick', { label: 'Yop chagi', pose: 'tkyop', range: 1.55, dmg: 10, body: true });
SM('tkHuryeo', 'rkick', { label: 'Huryeo chagi', pose: 'tkhook', range: 1.5, dmg: 9 });
SM('tkDwi', 'sidekick', { label: 'Dwi chagi', pose: 'tkback', startup: 0.2, range: 1.5, dmg: 11, kb: 0.6, body: true });
SM('tkDollyo3', 'rkick', { label: 'Dollyo chagi', pose: 'tkround', range: 1.5, dmg: 9 });
SM('tkTwio', 'highkick', { label: 'Twio dollyo chagi', pose: 'tktwio', startup: 0.2, hop: 3.0, range: 1.5, dmg: 12, launch: 3.6 });
// Vịnh Xuân: H = nhật tự xung quyền (đấm thẳng đường giữa rất nhanh, gần) ×2 → phách thủ → lap sau + quyền → song chưởng;
// J = đạp ống quyển → bong sau + quyền → đạp gối → chưởng → thốn kình (đẩy văng xa).
SM('wcPunch', 'jab', { label: 'Nhật tự xung quyền', pose: 'wcchain', startup: 0.05, active: 0.08, recovery: 0.12, range: 1.0, dmg: 6, kb: 0.15, lunge: 0.2 });
SM('wcPunch2', 'jab', { label: 'Nhật tự xung quyền', pose: 'wcchain', startup: 0.05, active: 0.08, recovery: 0.12, range: 1.0, dmg: 5, kb: 0.15, lunge: 0.2 });
SM('wcPalm', 'cross', { label: 'Phách thủ (chưởng)', pose: 'wcpalm', range: 1.0, dmg: 6, kb: 0.35, body: true });
SM('wcLap', 'cross', { label: 'Lap sau + quyền', pose: 'wclap', range: 1.0, dmg: 7});
SM('wcDouble', 'overhand', { label: 'Song chưởng', pose: 'wcdouble', range: 1.05, dmg: 17, kb: 1.9, body: true });
SM('wcShin', 'kick', { label: 'Đạp ống quyển', pose: 'wcstomp', range: 1.2, dmg: 8, kb: 0.3, body: true });
SM('wcBong', 'cross', { label: 'Bong sau + quyền', pose: 'wcbong', range: 1.0, dmg: 9});
SM('wcKnee', 'kick', { label: 'Đạp gối', pose: 'wcknee', range: 1.2, dmg: 11, kb: 0.4, body: true });
SM('wcPalm2', 'cross', { label: 'Chưởng', pose: 'wcpalm', range: 1.0, dmg: 10, kb: 0.4, body: true });
SM('wcInch', 'overhand', { label: 'Thốn kình (one-inch)', pose: 'wcinch', startup: 0.16, range: 0.95, dmg: 18, kb: 2.3, body: true });
// Vovinam: H = đấm thẳng → chỏ → kẹp cổ (kéo sát) → gối ôm gáy → chỏ bổ; J = đá tạt → đạp ngang → đá thẳng → gối bay →
// đòn chân kẹp ngã (bay lên kẹp cổ, quật đối thủ xuống trước mặt).
SM('vvPunch', 'jab', { label: 'Đấm thẳng', pose: 'vvclinch', dmg: 6});
SM('vvElbow', 'cross', { label: 'Chỏ ngang', pose: 'vvelbow', range: 0.95, dmg: 7 });
SM('vvClinch', 'jab', { label: 'Kẹp cổ', pose: 'vvclinch', startup: 0.1, range: 0.95, dmg: 5, kb: 0.3, pull: true, stun: 0.45 });
SM('vvKnee', 'kick', { label: 'Gối ôm gáy', pose: 'vvknee', startup: 0.12, range: 0.9, dmg: 9, kb: 0, clinch: true, body: true, lunge: 0.3 });
SM('vvElbowDown', 'overhand', { label: 'Chỏ bổ', pose: 'vvelbow', range: 1.0, dmg: 17});
SM('vvTat', 'rkick', { label: 'Đá tạt', dmg: 9 });
SM('vvDap', 'sidekick', { label: 'Đạp ngang', dmg: 9, body: true });
SM('vvThang', 'kick', { label: 'Đá thẳng', dmg: 9, body: true });
SM('vvFlyKnee', 'kick', { label: 'Gối bay', pose: 'vvflyknee', startup: 0.16, hop: 2.4, range: 1.1, dmg: 12, kb: 0.5, lunge: 0.5 });
SM('vvScissor', 'axekick', { label: 'Đòn chân kẹp ngã', pose: 'vvscissor', startup: 0.22, hop: 2.2, range: 1.2, dmg: 18, overhead: false, throwFront: true });
// Judo: tay là chính, chuỗi 3 đòn. H = kumi-kata (nắm áo, giữ sát) → kuzushi (kéo mất thăng bằng) → ippon seoi-nage (xoay lưng vào,
// quật qua vai, lộn sang sau lưng); J = ko-uchi-gari (gặt gót trong) → o-uchi-gari (gặt chân trong, ép ngực) → ura-nage (ôm ngang hông,
// ưỡn người ngã ngửa cùng đối thủ, quật qua đầu ra sau: đòn hi sinh, người quật nằm rồi bật dậy, sutemi + throwDist xa hơn).
SM('jdKumi', 'jab', { label: 'Kumi-kata (nắm áo)', pose: 'jdgrab', startup: 0.1, active: 0.14, recovery: 0.2, range: 1.1, dmg: 6, kb: 0, clinch: true, stun: 0.5, lunge: 0.35 });
SM('jdKuzushi', 'cross', { label: 'Kuzushi (kéo)', pose: 'jdpull', startup: 0.1, range: 1.1, dmg: 8, kb: 0.35, pull: true, stun: 0.55, body: true });
SM('jdSeoi', 'overhand', { label: 'Ippon seoi-nage', pose: 'jdseoi', startup: 0.18, active: 0.16, recovery: 0.45, range: 1.1, dmg: 26, kb: 0, throwOver: true, body: true, lunge: 0.25 });
SM('jdKouchi', 'kick', { label: 'Ko-uchi-gari', pose: 'jdkouchi', startup: 0.12, range: 1.1, dmg: 7, kb: 0.3, pull: true, stun: 0.5, body: true });
SM('jdOuchi', 'kick', { label: 'O-uchi-gari', pose: 'jdouchi', startup: 0.12, range: 1.05, dmg: 8, kb: 0.4, stun: 0.55, body: true, lunge: 0.3 });
SM('jdUra', 'overhand', { label: 'Ura-nage', pose: 'jdura', startup: 0.2, active: 0.16, recovery: 0.8, range: 1.1, dmg: 26, kb: 0, throwOver: true, throwDist: 2.0, body: true, lunge: 0.3 }); // người quật nằm dài ~1,2 m sau lưng: quật xa để không chồng hình
// Judo trên không (judo không có đòn đánh trên không: chụp nắm, quét, khoá tay bay, cắt kéo). Đòn nặng Y / U khoá / quật ngã, người ra
// đòn cũng ngã nằm rồi bật dậy; chạm đất giữa đòn không cắt pha (keepT) để tư thế chạy hết.
SM('jdAirKumi', 'airjab', { label: 'Tobi kumi-kata (chụp nắm áo)', pose: 'jdairkumi', pull: true, kb: 0.3 });
SM('jdAirBarai', 'airkick', { label: 'Ashi-barai trên không', pose: 'jdairbarai', kb: 0.4, stun: 0.45, body: true });
SM('jdAirJuji', 'pound', { label: 'Tobi juji-gatame', pose: 'jdjuji', active: 0.35, recovery: 0.5, fall: 6, quake: 0, kb: 0.1, trip: true, knockdown: true, keepT: true, body: true });
SM('jdAirKani', 'stomp', { label: 'Kani-basami', pose: 'jdkani', active: 0.35, recovery: 0.5, fall: 5, kb: 0.15, trip: true, knockdown: true, bounce: false, keepT: true, body: true });
// Đòn nặng trên không (nhảy + Y / U) riêng từng môn (Y ≈ 12, U ≈ 15, tính nộ như đòn mạnh, một đòn mỗi lần nhảy, chung hồi chiêu Y / U
// mặt đất qua AIR_CD). Gốc lấy cơ chế bay có sẵn: divekick = lao chéo xuống (dive / dash), pound = dộng thẳng xuống (fall, overhead =
// phá thủ; quake 0 = không sóng chấn động), stomp = đạp xuống, tornado = lơ lửng / nhiều nhát (hover, multi).
SM('kbAirY', 'divekick', { label: 'Superman giáng quyền', pose: 'kbairsuper', dmg: 12, kb: 0.6, stun: 0.7, launch: 3.0, knockdown: true, fire: 'fist', dive: 3.4, dash: 4.0 }); // lao chéo, đấm phải bốc lửa, hất bay
SM('kbAirU', 'divekick', { label: 'Gối bay (khao loi)', pose: 'kbairknee', dmg: 15, kb: 1.0, stun: 0.8, knockdown: true, dive: 2.2, dash: 3.0, ytol: 1.3, body: false, bounce: false }); // bay ngang thúc gối vào mặt, ngã ngửa
SM('kaAirY', 'pound', { label: 'Tobi shuto', pose: 'kaairshuto', dmg: 12, quake: 0 }); // chém cạnh tay từ trên cao: phá thủ (overhead), không sóng chấn động
SM('kaAirU', 'divekick', { label: 'Tobi yoko-geri', pose: 'kaairyoko', dmg: 15, kb: 2.0, stun: 0.8, knockdown: true, dive: 2.0, dash: 2.6, bounce: false, body: true }); // lao ngang ≈ 1,2 m // đá ngang khi bay, lao ngang, đẩy văng 2,0
SM('tkAirY', 'tornado', { label: 'Twio dollyo chagi (trên không)', pose: 'tktwio', dmg: 12, kb: 0.9, stun: 0.6, bstun: 0.3, shake: 1.4, stop: 0.1, knockdown: true, multi: 0, every: 0, drift: 1.0, swirl: false, startup: 0.1, active: 0.3, recovery: 0.3, range: 1.5, ytol: 1.6 }); // xoay 360° đá vòng cầu ngang mặt, trúng cả người đứng đất
SM('tkAirU', 'pound', { label: 'Naeryo chagi (trên không)', pose: 'tknaeryo', dmg: 15, quake: 0, startup: 0.18, active: 0.35, recovery: 0.3, fall: 7, knockdown: true, stun: 0.8 }); // bổ gót từ trên đầu xuống: phá thủ, hạ gục
SM('wcAirY', 'tornado', { label: 'Phi thân liên hoàn quyền', pose: 'wcairchain', dmg: 4, noScale: true, mg: 3, multi: 3, every: 0.12, hover: true, drift: 1.2, swirl: false, startup: 0.06, active: 0.4, recovery: 0.25, range: 1.25, ytol: 1.6 }); // 3 cú đấm đứng (4 + 4 + 7), lơ lửng dồn tới theo đối thủ, nhát cuối đẩy văng
SM('wcAirU', 'stomp', { label: 'Song túc đạp', pose: 'wcairstomp', dmg: 15, trip: true, overhead: false }); // gạt ngã, đỡ được // đạp hai chân xuống ống quyển: gạt ngã
SM('vvAirY', 'pound', { label: 'Phi thân chỏ bổ', pose: 'vvairelbow', dmg: 12, quake: 0, stun: 1.0 }); // chỏ bổ thẳng xuống đỉnh đầu: phá thủ, choáng nặng
SM('vvAirU', 'divekick', { label: 'Phi thân kẹp ngực', pose: 'vvairscissor', dmg: 15, kb: 0.3, stun: 0.8, throwFront: true, knockdown: true, dive: 2.2, dash: 3.0, bounce: false, body: true }); // bay ngang kẹp ngực, xoắn người quật xuống trước mặt
const STYLE_AIR = {
  kb: { hook: 'kbAirY', hkick: 'kbAirU' }, karate: { hook: 'kaAirY', hkick: 'kaAirU' }, tkd: { hook: 'tkAirY', hkick: 'tkAirU' },
  wc: { hook: 'wcAirY', hkick: 'wcAirU' }, vvn: { hook: 'vvAirY', hkick: 'vvAirU' }, judo: { jab: 'jdAirKumi', kick: 'jdAirBarai', hook: 'jdAirJuji', hkick: 'jdAirKani' },
};
const airMove = (F, k) => MOVES[STYLE_AIR[F?.style]?.[k]] || MOVES[AIR[k]]; // đòn trên không theo môn (k = phím jab / kick / hook / hkick)
const AIR_KEY = { airjab: 'jab', airkick: 'kick', pound: 'hook', stomp: 'hkick' };
// ---- Cúi (giữ S / ↓) và tầng đòn (25/10/2026, thiết kế thiết kế): mỗi đòn có tầng lvl = 'hi' (mặc định), 'mid' (đòn body / móc lên),
// 'low' (chỉ đòn khi cúi), 'air' (đòn trên không, đánh từ trên xuống). Cúi né đòn cao; đỡ đứng không chặn đòn thấp; đỡ thấp (S + Shift)
// chặn giữa / thấp nhưng thua đòn trên không; đang nhảy (y > 0,3) thì đòn thấp hụt. Kỹ năng R / Nộ không theo luật này.
const MID_KEYS = new Set(['uppercut', 'rupper']);
const lvlOf = (mv) => mv.lvl || (mv.air ? 'air' : mv.body || MID_KEYS.has(mv.key) ? 'mid' : 'hi');
const ducking = (F) => F.y <= 0.05 && (F.state === 'crouch' || (F.state === 'block' && F.low) || (F.state === 'atk' && F.atk?.lvl === 'low'));
const evades = (O, mv) => !mv.skill && !mv.noEvade && ((lvlOf(mv) === 'hi' && ducking(O)) || (lvlOf(mv) === 'low' && O.y > 0.3) || (mv.grab && (O.y > 0.05 || (O.state === 'atk' && O.t >= O.atk.startup && O.t <= O.atk.startup + O.atk.active)))); // grab: đòn ném hụt người đang nhảy / đang ở pha trúng của đòn (bắt được người đang thu tay)
const guardsLvl = (D, mv) => { if (D.swT > 0) return false; /* đang đổi tầng đỡ: hở */ const l = lvlOf(mv); return D.low ? l === 'mid' || l === 'low' : l !== 'low'; }; // thế đỡ (đứng / thấp) chặn được tầng này không
const CALF_SLOW = 0.6; // calf kick: tê chân, đi chậm ×0,6
// S + H: đấm thấp vào bụng (chung mọi môn). S + J: đòn thấp đặc trưng của môn (chung hồi chiêu nhẹ như J, không có hồi chiêu riêng).
MOVES.lowJab = { key: 'lowJab', label: 'Đấm thấp', pose: 'lowjab', startup: 0.06, active: 0.1, recovery: 0.18, range: 0.95, dmg: 4, kb: 0.2, stun: 0.3, bstun: 0.18, shake: 0.35, stop: 0.04, lunge: 0.15, lvl: 'low', body: true };
const LOW = (key, o) => { MOVES[key] = { key, own: true, lvl: 'low', body: true, active: 0.1, kb: 0.3, stun: 0.4, bstun: 0.22, shake: 0.6, stop: 0.06, ...o }; return key; };
LOW('kbLowK', { label: 'Calf kick (đá bắp chân)', pose: 'kbcalf', startup: 0.12, recovery: 0.26, range: 1.3, dmg: 8, slow: 1.5 }); // tê chân 1,5 s, không ngã
LOW('kaLowK', { label: 'Ashi-barai', pose: 'kaashi', startup: 0.16, recovery: 0.3, range: 1.25, dmg: 6, trip: true }); // quét chân: ngã
LOW('tkLowK', { label: 'Quét sàn xoay hậu', pose: 'tksweep', startup: 0.22, active: 0.14, recovery: 0.45, range: 1.6, dmg: 8, trip: true }); // xa nhất, hồi lâu nhất
LOW('wcLowK', { label: 'Đạp ống quyển thấp', pose: 'wclowstomp', startup: 0.08, recovery: 0.2, range: 1.0, dmg: 6, stunMul: 1.5 }); // nhanh nhất, nạp choáng ×1,5
LOW('vvLowK', { label: 'Trượt sàn cắt kéo', pose: 'vvslide', startup: 0.18, active: 0.14, recovery: 0.36, range: 1.35, dmg: 7, trip: true, pull: true, lunge: 0.6 }); // trượt tới, kéo lại gần, ngã
LOW('jdLowK', { label: 'Kibisu-gaeshi (chộp cổ chân)', pose: 'jdankle', startup: 0.14, active: 0.12, recovery: 0.34, range: 0.95, dmg: 7, trip: true, clinch: true, kb: 0, bstun: 0.44 }); // ngã ngửa tại chỗ; đỡ thấp chặn được nhưng choáng đỡ gấp đôi
const STYLE_LOW = { kb: 'kbLowK', karate: 'kaLowK', tkd: 'tkLowK', wc: 'wcLowK', vvn: 'vvLowK', judo: 'jdLowK' };
const lowMove = (F) => MOVES[STYLE_LOW[F?.style] || 'kbLowK'];
// S + H riêng từng môn: đòn chọc thấp nhanh, ít sát thương, khác S + J của môn đó (lowJab chung chỉ còn dự phòng).
LOW('kbLowH', { label: 'Low teep (đạp ống chân)', pose: 'kblteep', startup: 0.1, recovery: 0.22, range: 1.25, dmg: 4, kb: 0.6 }); // đẩy lùi 0,6 m
LOW('kaLowH', { label: 'Gedan-zuki', pose: 'kagedan', startup: 0.08, recovery: 0.22, range: 1.05, dmg: 5, lunge: 0.3 }); // đấm thấp, dồn tới 0,3 m
LOW('tkLowH', { label: 'Bandal chagi thấp', pose: 'tkbandal', startup: 0.09, recovery: 0.24, range: 1.3, dmg: 4 }); // tầm xa nhất nhóm
LOW('wcLowH', { label: 'Nhật tự xung quyền thấp', pose: 'wclowchain', startup: 0.05, active: 0.14, recovery: 0.18, range: 0.95, dmg: 2, multi: 2, every: 0.07, noScale: true, lastDmg: 3, lastKb: 0.3, lastKd: false }); // 2 nhát 2 + 3
LOW('vvLowH', { label: 'Chỏ đâm thấp', pose: 'vvlowelbow', startup: 0.08, recovery: 0.22, range: 0.9, dmg: 5, stunMul: 1.3 }); // nạp choáng +30 %
LOW('jdLowH', { label: 'Nắm ống quần kéo', pose: 'jdpantgrab', startup: 0.08, recovery: 0.2, range: 1.0, dmg: 3, pull: true, kb: 0.4 }); // kéo lại gần 0,4 m, không đẩy
const STYLE_LOWH = { kb: 'kbLowH', karate: 'kaLowH', tkd: 'tkLowH', wc: 'wcLowH', vvn: 'vvLowH', judo: 'jdLowH' };
Object.assign(LIMB, { kbLowH: 'fL', kaLowH: 'aL', tkLowH: 'fL', wcLowH: 'aL', vvLowH: 'aR', jdLowH: 'aR' });
const lowJabOf = (F) => MOVES[STYLE_LOWH[F?.style]] || MOVES.lowJab;
// S + Y / S + U riêng từng môn (giữ S rồi bấm Y / U; chờ bảng của thiết kế). Môn chưa có thì Y / U khi cúi đứng dậy ra đòn như thường.
// Đòn nặng khi cúi: S + Y dùng chung hồi chiêu với Y (4 s), S + U với U (6 s), cộng nộ như đòn mạnh; nặng hơn S + H / S + J
// nhưng chậm, hồi lâu. S + Y bật lên tầng giữa (đa số chống người nhảy vào: ytol lớn), S + U là đòn kết thúc nặng của môn.
// Cờ mới: kneel (khuỵu gối: không đứng đỡ được, ép cúi), tripIfSlow (đang tê chân thì ngã), parry (age-uke: gạt đòn cao / trên không trong
// 0,08–0,3 s rồi đấm trả KA_UKE), multiDmg / after (đòn nhiều nhát, sát thương và cờ từng nhát), otgFull (đánh người nằm ăn đủ),
// blockedDown (bị đỡ thì nằm sàn thêm), whiffKneel (hụt thì quỳ), grab (đòn ném: không đỡ được; hụt nếu đối thủ đang nhảy / đang ở pha
// trúng của đòn / bất tử).
const CR = (key, base, o) => SM(key, base, { cdKey: base, heavy: true, swirl: false, fire: null, hop: 0, launch: 0, lunge: 0, knockdown: false, kb: 0.5, stun: 0.6, bstun: 0.28, shake: 1.2, stop: 0.1, active: 0.12, ...o });
CR('kbCrY', 'hook', { label: 'Móc lên bật cúi', pose: 'kbcrupper', lvl: 'mid', startup: 0.14, recovery: 0.42, range: 1.0, dmg: 11, launch: 3.0, knockdown: true, ytol: 1.6 });
CR('kbCrU', 'hkick', { label: 'Đá đùi trọng', pose: 'kbcrlow', lvl: 'low', startup: 0.22, recovery: 0.5, range: 1.3, dmg: 12, kb: 0.3, kneel: 0.5, slow: 2.5, tripIfSlow: true, body: true });
CR('kaCrY', 'hook', { label: 'Age-uke phản kích', pose: 'kaageuke', lvl: 'mid', startup: 0.3, active: 0.1, recovery: 0.45, range: 1.05, dmg: 8, parry: true }); // gạt 0,08–0,3 s rồi gyaku-zuki
const KA_UKE = { ...MOVES.kaCrY, key: 'kaUke', label: 'Uke → gyaku-zuki', dmg: 12, kb: 1.4, knockdown: true, parry: false };
CR('kaCrU', 'hkick', { label: 'Ashi-barai + gedan-zuki', pose: 'kacru', lvl: 'low', startup: 0.24, active: 0.3, recovery: 0.55, range: 1.25, dmg: 6, kb: 0.2, trip: true, multi: 2, every: 0.2, multiDmg: [6, 7], after: { trip: false, otgFull: true, kb: 0.1 }, noScale: true, body: true });
CR('tkCrY', 'hook', { label: 'Ap olligi bật lên', pose: 'tkcrfront', lvl: 'mid', startup: 0.14, recovery: 0.45, range: 1.35, dmg: 12, launch: 3.2, knockdown: true, ytol: 1.6 });
CR('tkCrU', 'hkick', { label: 'Bật xoay đá chẻ', pose: 'tkcrnaeryo', lvl: 'air', startup: 0.24, active: 0.14, recovery: 0.5, range: 1.4, dmg: 15, hop: 3.0, knockdown: true, ytol: 1.4 }); // đang bay né đòn thấp; từ trên xuống: chỉ đỡ đứng chặn được
CR('wcCrY', 'hook', { label: 'Thốn kình thấp', pose: 'wclowinch', lvl: 'mid', startup: 0.16, active: 0.1, recovery: 0.42, range: 0.85, dmg: 11, kb: 2.0, stunMul: 1.5, body: true });
CR('wcCrU', 'hkick', { label: 'Đạp gối khoá thế + liên hoàn', pose: 'wccru', lvl: 'low', startup: 0.2, active: 0.44, recovery: 0.5, range: 1.0, dmg: 4, kb: 0.1, kneel: 0.5, multi: 4, every: 0.12, multiDmg: [4, 3, 3, 2], after: { lvl: 'mid', kneel: 0, kb: 0.1 }, noScale: true });
CR('vvCrY', 'hook', { label: 'Ghì cổ + gối', pose: 'vvcrknee', lvl: 'mid', startup: 0.16, active: 0.26, recovery: 0.48, range: 0.95, dmg: 5, kb: 0, clinch: true, multi: 2, every: 0.16, multiDmg: [5, 7], after: { kb: 0.4 }, noScale: true, body: true });
CR('vvCrU', 'hkick', { label: 'Cắt kéo hông', pose: 'vvslide', lvl: 'mid', startup: 0.28, active: 0.14, recovery: 0.6, range: 1.4, dmg: 14, lunge: 0.8, throwFront: true, knockdown: true, blockedDown: 0.3, body: true });
CR('jdCrY', 'hook', { label: 'Morote-gari', pose: 'jdankle', lvl: 'mid', startup: 0.2, recovery: 0.55, range: 1.0, dmg: 9, lunge: 0.7, trip: true, knockdown: true, clinch: true, whiffKneel: 0.25, body: true });
CR('jdCrU', 'hkick', { label: 'Tomoe-nage (cúi)', pose: 'jdcrtomoe', lvl: 'mid', grab: true, startup: 0.22, recovery: 0.6, range: 0.85, dmg: 13, kb: 0, throwOver: true, throwDist: 1.8, knockdown: true, body: true }); // ném: không đỡ được, đổi bên
const STYLE_CROUCH_YU = { kb: { hook: 'kbCrY', hkick: 'kbCrU' }, karate: { hook: 'kaCrY', hkick: 'kaCrU' }, tkd: { hook: 'tkCrY', hkick: 'tkCrU' }, wc: { hook: 'wcCrY', hkick: 'wcCrU' }, vvn: { hook: 'vvCrY', hkick: 'vvCrU' }, judo: { hook: 'jdCrY', hkick: 'jdCrU' } };
Object.assign(LIMB, { kbCrY: 'aR', kbCrU: 'fR', kaCrY: 'aR', kaCrU: 'fL', tkCrY: 'fR', tkCrU: 'fR', wcCrY: 'aR', wcCrU: 'fL', vvCrY: 'fR', vvCrU: 'fL', jdCrY: 'aR', jdCrU: 'fR' });
const crouchYU = (F, k) => MOVES[STYLE_CROUCH_YU[F?.style]?.[k]] || null;
Object.assign(LIMB, { lowJab: 'aL', kbLowK: 'fR', kaLowK: 'fL', tkLowK: 'fR', wcLowK: 'fL', vvLowK: 'fL', jdLowK: 'aR' });
// Y / U riêng từng môn (cùng hồi chiêu 4 s / 6 s, sát thương gần như cũ, cdKey = phím để dùng chung hồi chiêu với đòn trên không):
// mỗi môn một kiểu ra đòn và tác động riêng thay cho đấm xoáy bốc lửa / đá santo lộn ngược chung.
const YU = (key, base, o) => SM(key, base, { cdKey: base, heavy: true, swirl: false, fire: null, hop: 0, launch: 0, ...o });
YU('kbY', 'hook', { label: 'Superman punch', short: 'Superman', pose: 'kbsuperman', hop: 1.5, lunge: 0.7, launch: 3.0, fire: 'fist' });
YU('kbU', 'hkick', { label: 'Đá xoay hậu', short: 'Xoay hậu', pose: 'spinkick', kb: 1.8, fire: 'foot' });
YU('kaY', 'hook', { label: 'Gyaku-zuki trọng quyền', short: 'Gyaku-zuki', pose: 'kagyaku', lunge: 0.55, kb: 1.6, body: true });
YU('kaU', 'hkick', { label: 'Yoko-geri kekomi', short: 'Yoko-geri', pose: 'kayoko', range: 1.4, kb: 2.0, body: true });
YU('tkY', 'hook', { label: 'Dwi huryeo chagi', short: 'Dwi huryeo', pose: 'tkspin', range: 1.45, launch: 3.0 });
YU('tkU', 'hkick', { label: 'Twio ap chagi', short: 'Twio ap', pose: 'tkjump', hop: 3.2, range: 1.4, launch: 4.0 });
YU('wcY', 'hook', { label: 'Song chưởng xuyên tâm', short: 'Xuyên tâm', pose: 'wcdouble', range: 1.05, lunge: 0.5, kb: 1.9, body: true });
YU('wcU', 'hkick', { label: 'Đạp gối gãy thế', short: 'Đạp gối', pose: 'wcknee', range: 1.2, kb: 0.4, trip: true, body: true });
YU('vvY', 'hook', { label: 'Chỏ bổ vòng', short: 'Chỏ bổ', pose: 'vvelbow', range: 1.0, lunge: 0.5, launch: 3.0 });
YU('vvU', 'hkick', { label: 'Phi thân kẹp ngã', short: 'Kẹp ngã', pose: 'vvscissor', hop: 2.4, range: 1.2, throwFront: true, knockdown: true });
YU('jdY', 'hook', { label: 'O-soto-gari', short: 'Gặt ngoài', pose: 'jdreap', range: 1.1, lunge: 0.3, trip: true, knockdown: true, body: true }); // gặt chân ngoài: ngã ngửa tại chỗ
YU('jdU', 'hkick', { label: 'Uchi-mata', short: 'Uchi-mata', pose: 'jduchimata', range: 1.1, lunge: 0.3, throwOver: true, body: true });
const STYLE_YU = { kb: { hook: 'kbY', hkick: 'kbU' }, karate: { hook: 'kaY', hkick: 'kaU' }, tkd: { hook: 'tkY', hkick: 'tkU' }, wc: { hook: 'wcY', hkick: 'wcU' }, vvn: { hook: 'vvY', hkick: 'vvU' }, judo: { hook: 'jdY', hkick: 'jdU' } };
// Đòn riêng của môn (khám phá dần, toast "✨ Mới"): khoá MOVES → phím hiển thị.
const SPECIAL_KEY = {};
for (const st of Object.keys(STYLE_YU)) {
  Object.assign(SPECIAL_KEY, { [STYLE_YU[st].hook]: 'Y', [STYLE_YU[st].hkick]: 'U', [STYLE_LOWH[st]]: 'S+H', [STYLE_LOW[st]]: 'S+J', [STYLE_CROUCH_YU[st].hook]: 'S+Y', [STYLE_CROUCH_YU[st].hkick]: 'S+U' });
  for (const [k, lab] of [['jab', 'Nhảy+H'], ['kick', 'Nhảy+J'], ['hook', 'Nhảy+Y'], ['hkick', 'Nhảy+U']]) if (STYLE_AIR[st]?.[k]) SPECIAL_KEY[STYLE_AIR[st][k]] = lab;
}
// thiết kế VĐ-4: một từ Việt dưới tên đòn (đấm / đá × mạnh / nhẹ / xoay; quật, gạt chân cho Judo / Vịnh Xuân) + tầm gần / xa, suy từ dữ liệu đòn.
const moveWord = (mv) => { if (!mv) return ''; if (mv.throwOver || mv.throwFront) return 'quật'; if (mv.trip) return 'gạt chân'; const l = LIMB[mv.key] || ''; const p = l[0] === 'a' ? 'đấm' : l[0] === 'f' ? 'đá' : ''; return p ? `${p} ${mv.swirl || /spin|tkspin/.test(mv.pose) ? 'xoay' : mv.knockdown || mv.dmg >= 12 ? 'mạnh' : 'nhẹ'}` : ''; };
const moveReach = (mv) => (mv?.range >= 1.3 ? 'xa' : 'gần');
const styleMove = (F, k) => MOVES[STYLE_YU[F?.style]?.[k]] || MOVES[k]; // Y / U theo môn của người ra đòn
Object.assign(LIMB, { kbY: 'aR', kbU: 'fR', kaY: 'aR', kaU: 'fL', tkY: 'fR', tkU: 'fL', wcY: 'aR', wcU: 'fL', vvY: 'aR', vvU: 'fL', jdY: 'aR', jdU: 'fR' });
// ---- Combo nhảy / cúi theo môn: 6 đòn, đòn mồi trúng (không bị đỡ) mở cửa sổ
// F.cbo = { k, at }; đòn nối ra trong cửa sổ thì startAttack đổi sang đòn combo (comboMove: chung cho người, bot và host đấu người — khách
// chỉ gửi phím như cũ, không có tin relay mới). Taekwondo: cúi rồi nhảy trong 0,3 s = bật cao. Vịnh Xuân: H, S + H, H mỗi đòn cách ≤ 0,9 s.
const CB_KB_S = 0.5, CB_DOWN_S = 0.8, CB_WC_S = 0.9, CB_TK_S = 0.3, CB_TK_JUMP = Math.sqrt(1.4), CB_TK_AIR = 1.15, KESA_S = 2, KESA_TICK = 0.5, KESA_DMG = 4, KESA_N = 4;
SM('kbCbY', 'kbY', { label: 'Đá đùi + Superman', short: 'Superman+', lunge: MOVES.kbY.lunge * 1.4, dmg: Math.round(MOVES.kbY.dmg * 1.2), noEvade: true, noScale: true, combo: true }); // đối thủ tê chân: cúi không né được
SM('kaCbY', 'kaY', { label: 'Gedan-zuki kết liễu', short: 'Gedan kết', pose: 'kagedan', lvl: 'low', range: 1.35, lunge: 0.3, kb: 0.3, otgFull: true, noScale: true, combo: true }); // đánh người nằm ăn đủ
SM('tkHiY', 'tkAirY', { label: 'Bật cao + Twio dollyo', dmg: Math.round(MOVES.tkAirY.dmg * CB_TK_AIR), noScale: true, combo: true });
SM('tkHiU', 'tkAirU', { label: 'Bật cao + Naeryo', dmg: Math.round(MOVES.tkAirU.dmg * CB_TK_AIR), noScale: true, combo: true });
SM('wcTri', 'wcPunch', { label: 'Liên hoàn cao thấp cao', short: 'Cao thấp cao', dmg: Math.round(MOVES.wcPunch.dmg * 1.3), noScale: true, combo: true });
SM('vvCbJ', 'vvTat', { label: 'Kẹp cổ quật', short: 'Kẹp cổ quật', pose: 'vvscissor', startup: 0.16, active: 0.14, recovery: 0.4, range: 1.3, lvl: 'low', dmg: Math.round(MOVES.vvTat.dmg * 1.2), otgFull: true, kb: 0.2, shake: 1.4, stop: 0.1, noScale: true, combo: true });
SM('jdKesa', 'jdKouchi', { label: 'Kesa-gatame (đè giữ)', short: 'Kesa-gatame', pose: 'jdkesa', startup: 0.14, active: 0.12, recovery: 0.4, range: 1.2, lvl: 'low', dmg: KESA_DMG, kb: 0, pull: false, pin: KESA_S, noScale: true, combo: true }); // đè 2 s, 4 máu / 0,5 s
Object.assign(LIMB, { kbCbY: 'aR', kaCbY: 'aR', tkHiY: 'fR', tkHiU: 'fR', wcTri: 'aL', vvCbJ: 'fL', jdKesa: 'aR' });
HEAVY_KEYS.add('tkHiY').add('tkHiU'); Object.assign(AIR_CD, { tkHiY: 'hook', tkHiU: 'hkick' });
const CB_TRIGGER = { kb: 'kbLowK', karate: 'kaLowK', vvn: 'vvLowK', judo: 'jdLowK' }; // đòn mồi (S + J của môn)
const CB_BOOK = { kb: ['S+J → Y', 'kbCbY'], karate: ['S+J → Y', 'kaCbY'], tkd: ['S → W', 'tkHiY', 'Bật cao (Y / U trên không +15 %)'], wc: ['H · S+H · H', 'wcTri'], vvn: ['S+J → J', 'vvCbJ'], judo: ['S+J → J', 'jdKesa'] };
const chainOf = (h, j) => Object.fromEntries([...h.map((k, i) => ['H'.repeat(i + 1), k]), ...j.map((k, i) => ['J'.repeat(i + 1), k])]);
const STYLE_CHAINS = {
  kb: { chains: { ...CHAINS, ...chainOf([], ['kbTeep', 'kbLow', 'kbBody', 'kbKnee', 'kbHead']) }, names: { HHHHH: CHAIN_NAME.HHHHH, JJJJJ: 'MUAY THÁI NGŨ LIÊN' } }, // H quyền anh, J Muay Thái
  karate: { chains: chainOf(['kaOi', 'kaGyaku', 'kaMae', 'kaShuto', 'kaJodan'], ['kick', 'rkick', 'sidekick', 'spinback', 'axekick']), names: { HHHHH: 'KARATE TAY CHÂN LIÊN HOÀN', JJJJJ: 'KARATE NGŨ LIÊN CƯỚC' } },
  tkd: { chains: chainOf(['tkAp', 'tkDollyo', 'tkAp2', 'tkDollyo2', 'tkNaeryo'], ['tkYop', 'tkHuryeo', 'tkDwi', 'tkDollyo3', 'tkTwio']), names: { HHHHH: 'TAEKWONDO LIÊN CƯỚC', JJJJJ: 'TAEKWONDO PHI CƯỚC' } },
  wc: { chains: chainOf(['wcPunch', 'wcPunch2', 'wcPalm', 'wcLap', 'wcDouble'], ['wcShin', 'wcBong', 'wcKnee', 'wcPalm2', 'wcInch']), names: { HHHHH: 'VỊNH XUÂN LIÊN HOÀN QUYỀN', JJJJJ: 'VỊNH XUÂN THỐN KÌNH' } },
  vvn: { chains: chainOf(['vvPunch', 'vvElbow', 'vvClinch', 'vvKnee', 'vvElbowDown'], ['vvTat', 'vvDap', 'vvThang', 'vvFlyKnee', 'vvScissor']), names: { HHHHH: 'VOVINAM CHỎ GỐI LIÊN HOÀN', JJJJJ: 'VOVINAM ĐÒN CHÂN TẤN CÔNG' } },
  judo: { chains: chainOf(['jdKumi', 'jdKuzushi', 'jdSeoi'], ['jdKouchi', 'jdOuchi', 'jdUra']), names: { HHH: 'IPPON SEOI-NAGE', JJJ: 'IPPON URA-NAGE' }, call: 'ippon' },
};
for (const st of Object.values(STYLE_CHAINS)) st.len = { H: Object.keys(st.chains).filter((k) => k[0] === 'H').length, J: Object.keys(st.chains).filter((k) => k[0] === 'J').length }; // số đòn mỗi chuỗi (Judo 3)
const chainsOf = (F) => STYLE_CHAINS[F.style] || STYLE_CHAINS.kb;
const chainLen = (F) => chainsOf(F).len[F.chainStr?.[0] === 'J' ? 'J' : 'H'] || CHAIN_LEN;
Object.assign(LIMB, { kbTeep: 'fL', kbLow: 'fR', kbBody: 'fR', kbKnee: 'fR', kbHead: 'fL', kaOi: 'aL', kaGyaku: 'aR', kaMae: 'fL', kaShuto: 'aR', kaJodan: 'fL',
  tkAp: 'fL', tkDollyo: 'fR', tkAp2: 'fL', tkDollyo2: 'fR', tkNaeryo: 'fR', tkYop: 'fL', tkHuryeo: 'fL', tkDwi: 'fR', tkDollyo3: 'fR', tkTwio: 'fR',
  wcPunch: 'aL', wcPunch2: 'aR', wcPalm: 'aR', wcLap: 'aR', wcDouble: 'aR', wcShin: 'fL', wcBong: 'aL', wcKnee: 'fL', wcPalm2: 'aR', wcInch: 'aR',
  vvPunch: 'aL', vvElbow: 'aR', vvClinch: 'aL', vvKnee: 'fR', vvElbowDown: 'aR', vvTat: 'fR', vvDap: 'fL', vvThang: 'fL', vvFlyKnee: 'fR', vvScissor: 'fL',
  jdKumi: 'aL', jdKuzushi: 'aR', jdSeoi: 'aR', jdKouchi: 'fR', jdOuchi: 'fR', jdUra: 'aR', jdAirKumi: 'aR', jdAirBarai: 'fL', jdAirJuji: 'fL', jdAirKani: 'fL',
  kbAirY: 'aR', kbAirU: 'fR', kaAirY: 'aR', kaAirU: 'fL', tkAirY: 'fR', tkAirU: 'fR', wcAirY: 'aL', wcAirU: 'fL', vvAirY: 'aR', vvAirU: 'fL' });
// Đấu máy: 18 bot (mỗi môn 3), Elo bot đo từ sức thật, tăng dần (khớp BOT_ELO trong convex/fight.js), độ khó botLv = lv của bot (0,264 … 1,408).
export const BOT_START_ELO = 900; // Elo đấu máy khởi điểm của người mới (khớp convex/fight.js; chưa có thống kê thì hiện số này)
export const BOT_LADDER = [ // 18 bot, mỗi môn 3 bot; lv = độ thông minh / lanh lẹ của bộ não bot (think / reflex), không tăng máu / sát thương / tốc độ.
  // lv hiệu chỉnh bằng simMatch (27/10) để Elo khớp đo được (Bradley–Terry, người trung bình = 1000) nằm trong ±20 của thang 800 → 1830 (spec 7b.6).
  { style: 'kb', name: 'Rocky', elo: 800, lv: 0.264 },
  { style: 'vvn', name: 'Tèo', elo: 860, lv: 0.422 },
  { style: 'karate', name: 'Kenji', elo: 930, lv: 0.389 },
  { style: 'wc', name: 'Bích Lan', elo: 980, lv: 0.433 },
  { style: 'tkd', name: 'Min-ho', elo: 1040, lv: 0.544 },
  { style: 'judo', name: 'Bruno', elo: 1110, lv: 0.479 },
  { style: 'wc', name: 'Lão Diệp', elo: 1170, lv: 0.621 },
  { style: 'kb', name: 'Somchai', elo: 1230, lv: 0.698 },
  { style: 'vvn', name: 'Võ sư Tâm', elo: 1280, lv: 0.866 },
  { style: 'tkd', name: 'Ji-woo', elo: 1350, lv: 0.785 },
  { style: 'judo', name: 'Takeshi', elo: 1410, lv: 0.694 },
  { style: 'karate', name: 'Sư phụ Ryu', elo: 1460, lv: 0.877 },
  { style: 'kb', name: 'Viktor "Búa Tạ"', elo: 1510, lv: 0.855 },
  { style: 'wc', name: 'Chưởng môn Huỳnh', elo: 1600, lv: 0.897 },
  { style: 'vvn', name: 'Đại kiện tướng Lâm', elo: 1630, lv: 1.361 },
  { style: 'tkd', name: 'Đại sư Kim', elo: 1700, lv: 1.06 },
  { style: 'judo', name: 'Ōkami', elo: 1770, lv: 0.893 },
  { style: 'karate', name: 'Vô Danh', elo: 1830, lv: 1.408 },
];
// Tự chọn bot theo Elo đấu máy (khớp pickStage ở convex/fight.js): trận đầu gặp Rocky; sau đó bot có Elo gần nhất (cách đều thì bot cao hơn).
export function pickStage(elo, games) {
  if (!games) return 0;
  let best = 0;
  for (let i = 1; i < BOT_LADDER.length; i++) if (Math.abs(BOT_LADDER[i].elo - elo) <= Math.abs(BOT_LADDER[best].elo - elo)) best = i;
  return best;
}
// 25 % số trận (từ trận thứ hai) gặp bot liền kề ±1 bậc để đổi gió; server chấp nhận lệch ≤ 1 bậc.
export function chooseStage(elo, games, rnd = Math.random) {
  const base = pickStage(elo, games);
  if (!games || rnd() >= 0.25) return base;
  const d = rnd() < 0.5 ? -1 : 1, n = base + d;
  return n >= 0 && n < BOT_LADDER.length ? n : base - d;
}
const SKILL_OF = Object.fromEntries(SKILLS.map((k) => [k.style, k])); // môn võ → kỹ năng R
const lp = (base, k, lv) => { const v = base + k * lv; return lv > 1 ? Math.min(v, 0.85) : v; }; // xác suất bot theo lv; lv > 1 kẹp ≤ 0,85
const supName = (F) => STYLE_BY[F?.style]?.sup ?? SUPER_NAME; // tên chiêu Nộ mặt đất theo môn của người tung
const DUR = (mv) => mv.startup + mv.active + mv.recovery;
const KEYS = {
  left: ['KeyA', 'ArrowLeft', 'JoyL'], right: ['KeyD', 'ArrowRight', 'JoyR'], down: ['KeyS', 'ArrowDown', 'JoyD'], jump: ['Space', 'KeyW', 'ArrowUp'], // down = giữ để cúi; // Joy*: cần gạt trên bàn điều khiển (chạm / chuột)
  // Bố cục theo bàn phím: hàng trên Y U I, hàng dưới H J (ô thứ 3 để trống); Nhảy, Đỡ, Kỹ năng R ở cột giữa (phím K đã bỏ).
  hook: ['KeyY'], hkick: ['KeyU'], special: ['KeyI'], jab: ['KeyH'], kick: ['KeyJ'], block: ['ShiftLeft', 'ShiftRight'], skill: ['KeyR'], // R = kỹ năng riêng (tốn đầy nộ + hồi chiêu); phím K đã bỏ (gió lốc chỉ còn trong chiêu Nộ trên không)
};

export function createFight({ client, token, me, bot, anchor, sign, scene, lockWalk, enter, exit, cam: camRaw, spark, onMove, relay = null, memberByName = () => null, ringPeople = () => [], checkUpdate = async () => false, sim = false }) {
  const game = { active: false, near: false };
  // ---- Đấu người với người qua relay (tin `duel`, ----
  // Người được thách = host: là P (bên trái), chạy toàn bộ mô phỏng như đấu bot nhưng B nhận phím của khách thay cho AI.
  // Người thách = khách: là B (bên phải), chỉ gửi phím và vẽ lại trạng thái host gửi (~20 lần/giây) + hiệu ứng host ghi lại.
  // duel = { role, opp (tên), mid (mã trận), oppM (nhân vật đối thủ), myPick, oppPick, h (phím đang giữ của khách), lastRx, seq, ps, how, cine }
  let ichiT = 0, ichiK = null; // 一撃 (đòn kết liễu là R / I / combo): thời gian im lặng còn lại (thật), người thắng / thua / đòn
  let duel = null, recOn = false, outbox = [], sendT = 0, pickSeq = 0, snapSeq = 0, lastHow = 'ko';
  const rec = (ev) => { if (recOn && duel?.role === 'host') outbox.push(ev); }; // host: ghi hiệu ứng / camera phát sinh trong mô phỏng để khách vẽ lại
  // Tiếng hiệu ứng (src/sfx.js + src/fightSfx.js) phát sinh trong mô phỏng: phát ở máy này và ghi cho khách đấu người (tin `sn`,
  // kèm độ lệch trái / phải theo vị trí trên đài). Mô phỏng cân bằng thì im.
  const sndAt = (who, name, p = 0, b = 0) => {
    if (simOn || ichiT > 0) return; // 一撃: im lặng
    const pan = Math.round(Math.max(-1, Math.min(1, (typeof who === 'number' ? who : who?.u || 0) / 4.5)) * 100) / 100;
    rec(['sn', name, p, b, pan]); sfx.play(name, p, b, pan);
  };
  const cam = {
    ...camRaw,
    shake: (a) => { rec(['cs', a]); camRaw.shake(a); },
    focus: (u, zm, lift, v) => { rec(['cf', u, zm, lift, v]); camRaw.focus(u, zm, lift, v); },
    unfocus: () => { rec(['cu']); camRaw.unfocus(); },
    shot: camRaw.shot && ((o) => { rec(['cso', o]); camRaw.shot(o); }),
    filter: camRaw.filter && ((f) => { rec(['cfl', f]); camRaw.filter(f); }),
  };
  const held = new Set();
  let overlay = null, hud = null, msgEl = null, best = [];
  let phase = 'idle', phaseT = 0, round = 0, wins = [0, 0], timer = ROUND_S, hitstop = 0, submitted = false, shownMsg = '';
  let sup = null; // cảnh chiêu Nộ đang chạy: { A, D, stage: flash | rush | combo | whiff, t, hit }
  let wave = null, kiaiDim = false; // sóng chưởng Vịnh Xuân đang bay: { A, D, u0, u, v, dir, t }; kiaiDim: Karate R đang làm tối màn lúc gồng
  // Progressive Disclosure (chỉ khi đấu máy; đấu người không có chú thích nào): mỗi gợi ý hiện đúng một lần cho cả game
  // (localStorage 'fight-tips'): nhắc phím đầu hiệp 1 trận đấu máy đầu tiên, nhắc I / R lần đầu đầy nộ, toast lần đầu ra trúng đòn riêng
  // của môn. Chữ PHÁ COMBO / PHẢN ĐÒN chỉ trong 3 trận đấu máy đầu ('fight-botplays'). Đòn đã khám phá ghi ngầm ('fight-seen', theo môn)
  // cho sổ chiêu 📖 (mở sau 5 trận đấu máy).
  let keysSess = false, lblSess = false; // gợi ý phím / nhãn thanh phụ đã hiện trong phiên này chưa
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? d; } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* chế độ riêng tư */ } };
  const seenMoves = lsGet('fight-seen', {}), tipsShown = lsGet('fight-tips', []), newQ = [];
  let newEl = null, newT = 0, tipEl = null, tipT = 0, tipRound = 0, botPlays = +lsGet('fight-botplays', 0) || 0;
  const tipOnce = (id) => { if (!Array.isArray(tipsShown) || tipsShown.includes(id)) return false; tipsShown.push(id); lsSet('fight-tips', tipsShown); return true; };
  function discover(style, id) {
    if (simOn || !style) return;
    const list = Array.isArray(seenMoves[style]) ? seenMoves[style] : (seenMoves[style] = []);
    if (list.includes(id)) return;
    list.push(id); lsSet('fight-seen', seenMoves);
    if (!duel && tipOnce('move')) newQ.push('✨ Bạn vừa ra đòn mới. Các đòn đã dùng được ghi trong 📖 sổ chiêu');
  }
  function showTip(text, sec) {
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'fight-tip'; document.body.appendChild(tipEl); }
    tipEl.textContent = text; tipEl.classList.add('on'); tipT = sec;
  }
  function discoverFx(dt) { // gọi mỗi khung (host / đấu máy / khách)
    if (newT > 0) { newT -= dt; if (newT <= 0) newEl?.classList.remove('on'); }
    else if (newQ.length && !cine && !duel && !sup && !hintNow && phase === 'fight') {
      if (!newEl) { newEl = document.createElement('div'); newEl.className = 'fight-new'; document.body.appendChild(newEl); }
      newEl.textContent = newQ.shift(); newEl.classList.remove('on'); void newEl.offsetWidth; newEl.classList.add('on'); newT = 3.2;
    }
    if (tipT > 0) { tipT -= dt; if (tipT <= 0) tipEl?.classList.remove('on'); }
    if (phase === 'fight' && !lblSess && hud) { lblSess = true; hud.classList.add('showlbl'); setTimeout(() => hud?.classList.remove('showlbl'), 5000); } // thiết kế VĐ-3: nhãn Khiên · Nộ · Khí lần đầu trong phiên, 5 s rồi mờ
    if (duel) return;
    if (phase === 'intro' && round === 1 && tipRound !== -1) tipRound = -1; // trận đấu máy mới
    if (phase === 'fight' && round === 1 && tipRound === -1) { tipRound = 1; botPlays++; lsSet('fight-botplays', botPlays); if (!keysSess) { keysSess = true; showTip('W nhảy · S cúi · Shift đỡ', 6); } } // thiết kế VĐ-6: nhắc phím 6 s, lần đầu mỗi phiên (biến module, tải lại trang là phiên mới)
    if (phase === 'fight' && duel?.role !== 'spec' && ME().meter >= METER_MAX - 1e-6 && !tipsShown.includes?.('meter') && tipOnce('meter')) showTip('I Nộ · R kỹ năng', 3.5);
  }
  // Sổ chiêu 📖: các đòn riêng của từng môn (phím → khoá đòn), đòn đã khám phá hiện tên + phím, chưa gặp hiện ???.
  const bookOf = (st) => {
    const out = [['Y', STYLE_YU[st].hook], ['U', STYLE_YU[st].hkick], ['S+H', STYLE_LOWH[st]], ['S+J', STYLE_LOW[st]], ['S+Y', STYLE_CROUCH_YU[st].hook], ['S+U', STYLE_CROUCH_YU[st].hkick]];
    for (const [k, lab] of [['jab', 'Nhảy+H'], ['kick', 'Nhảy+J'], ['hook', 'Nhảy+Y'], ['hkick', 'Nhảy+U']]) if (STYLE_AIR[st]?.[k]) out.push([lab, STYLE_AIR[st][k]]);
    const cb = CB_BOOK[st]; if (cb) out.push([cb[0], cb[1], cb[2]]);
    return [...out.map(([key, id, nm]) => ({ key, id, name: nm || MOVES[id]?.label || id })), { key: 'R', id: 'R', name: SKILL_OF[st]?.name }, { key: 'I', id: 'I', name: STYLE_BY[st].sup }, { key: 'Nhảy+I', id: 'IA', name: SUPER_AIR_NAME }];
  };
  function openBook(st = myStyle) {
    pickEl?.querySelector('.fight-book')?.remove();
    const box = document.createElement('div'); box.className = 'fight-book';
    const seen = Array.isArray(seenMoves[st]) ? seenMoves[st] : [];
    box.innerHTML = `<div class="fb-tabs">${STYLES.map((x) => `<button data-s="${x.id}" class="${x.id === st ? 'on' : ''}" title="${x.name}">${x.icon}</button>`).join('')}<button class="fb-x" title="Đóng">✕</button></div>
      <div class="fb-list">${bookOf(st).map((m) => `<div class="fb-row"><kbd>${esc(m.key)}</kbd><span>${seen.includes(m.id) ? esc(m.name) : '???'}</span></div>`).join('')}</div>`;
    box.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => openBook(b.dataset.s)));
    box.querySelector('.fb-x').addEventListener('click', () => box.remove());
    pickEl?.appendChild(box);
  }
  let superEl = null;
  let hpSum = 0;
  let sparkT = 0, slowT = 0, lastSentU = null, lastSentV = 0, lastSentFace = 0;
  const SIM_H = 1 / 50; // bước mô phỏng con (máy yếu / khung dài vẫn đúng tốc độ thật)
  const P = mkFighter(false), B = mkFighter(true); // P = mình (bên trái), B = bot (bên phải)
  const fighters = [P, B], ORDER_B = [B, P];
  let stepOdd = false;

  function mkFighter(isBot) {
    return { isBot, style: 'kb', cd: {}, u: 0, v: 0, crouchHeld: false, low: false, slowT: 0, kneelT: 0, yaw: isBot ? -Math.PI / 2 : Math.PI / 2, y: 0, vy: 0, face: 1, hp: HP_MAX, meter: 0, state: 'idle', t: 0, atk: null, hitDone: false, buffer: null, dir: 0, kbV: 0, kbT: 0, combo: 0, comboT: 0, blockHeld: false, pose: 'stance', poseU: 0 };
  }
  const myName = () => me?.def?.name ?? me?.name ?? '';
  const mine = (F) => (duel ? duel.role !== 'spec' && (F === P) === (duel.role === 'host') : F === P); // F có phải nhân vật của máy này (khán giả: không ai)
  const chOf = (F) => (duel ? (duel.role === 'spec' ? (F === P ? duel.oppM.ch : duel.oppM2.ch) : mine(F) ? me.ch : duel.oppM.ch) : F.isBot ? bot.ch : me.ch); // khán giả: P = chủ phòng, B = người còn lại
  const ME = () => (duel?.role === 'guest' ? B : P); // nhân vật mình điều khiển (bàn điều khiển, thanh nộ của mình)
  const nameOf = (F) => (duel ? (duel.role === 'spec' ? (F === P ? duel.opp : duel.opp2) : mine(F) ? myName() : duel.opp) : F.isBot ? botName() : myName());
  const other = (F) => (F === P ? B : P);
  let simOn = false, simLv = [0, 0]; // mô phỏng cân bằng (simMatch): bên trái cũng do bot điều khiển; simLv = lv hai bên
  const lvOf = (S) => (simOn ? simLv[S === B ? 1 : 0] : S === B && !duel ? botLv : 0); // độ thông minh bot của bên S
  const tally = {}, count = (k, n = 1) => { if (simOn) tally[k] = (tally[k] || 0) + n; }; // số liệu mô phỏng: lần dùng / trúng / sát thương từng chiêu
  const isAI = (F) => !duel && (F === B || (simOn && F === P));
  const W = (u, y = 0, dz = 0) => new THREE.Vector3(anchor.position.x + u, RING_H + y, anchor.position.z + dz); // toạ độ đài -> thế giới

  // ---- Hiệu ứng: lửa bay (bể/bùng), vòng xung kích, lửa ở tay/chân, số sát thương, chớp màn hình ----
  const fx = []; // { obj, t, life, vx, vy, vz, s0, s1 }
  const firePool = Array.from({ length: 64 }, () => { const s = createFireSprite(0.5, '#ffb347'); scene.add(s); return s; });
  const ringPool = Array.from({ length: 3 }, () => { const r = createShockRing(); scene.add(r); return r; });
  const freeFire = () => firePool.find((s) => !s.visible);
  // Lửa "nhỏ giọt" (vệt chân tay, xoáy, kỹ năng): tối đa ~60 lần/giây theo thời gian thật, không chạy trong hitstop,
  // và luôn chừa 16 sprite cho bùng lửa lúc trúng đòn (màn 120–144 Hz không làm cạn pool).
  let trickleOk = true, lastTrickle = 0;
  const trickleFire = () => {
    if (!trickleOk) return null;
    let free = 0, first = null;
    for (const s of firePool) if (!s.visible) { free++; first ??= s; }
    return free > 20 ? first : null;
  };
  function burst(pos, n = 6, power = 1, color = '#ffffff') {
    rec(['b', pos.x, pos.y, pos.z, n, power, color]);
    for (let i = 0; i < n; i++) {
      const s = freeFire(); if (!s) return;
      s.visible = true; s.position.copy(pos); s.material.color.set(color); s.material.opacity = 1;
      const a = Math.random() * Math.PI * 2, v = (1.2 + Math.random() * 2.2) * power;
      fx.push({ obj: s, t: 0, life: 0.3 + Math.random() * 0.25, vx: Math.cos(a) * v, vy: 1.5 + Math.random() * 2.5 * power, vz: (Math.random() - 0.5) * 0.8, s0: 0.35 + Math.random() * 0.3 * power, s1: 0.05 });
    }
  }
  const at = (x) => (typeof x === 'number' ? [x, 0] : [x.u, x.v || 0]); // nhận số u hoặc vật có {u, v} (người)
  function fireColumn(who, n = 8) { // cột lửa bốc lên (chiêu Nộ)
    const [u, v] = at(who);
    rec(['fc', u, v, n]);
    for (let i = 0; i < n; i++) {
      const s = freeFire(); if (!s) return;
      s.visible = true; s.position.copy(W(u + (Math.random() - 0.5) * 0.5, 0.2 + i * 0.12, v + (Math.random() - 0.5) * 0.3)); s.material.color.set('#ffffff'); s.material.opacity = 1;
      fx.push({ obj: s, t: -i * 0.03, life: 0.45, vx: 0, vy: 3.5 + Math.random(), vz: 0, s0: 0.7 + Math.random() * 0.4, s1: 0.1 });
    }
  }
  function shock(who, color = '#fde68a') {
    const [u, v] = at(who);
    rec(['sh', u, v, color]);
    const r = ringPool.find((x) => !x.visible); if (!r) return;
    r.visible = true; r.position.copy(W(u, 0.03, v)); r.material.color.set(color); r.material.opacity = 0.9;
    fx.push({ obj: r, t: 0, life: 0.4, ring: true, s0: 0.3, s1: 2.4 });
  }
  function stepFx(dt) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const e = fx[i]; e.t += dt;
      if (e.t < 0) continue;
      const k = Math.min(1, e.t / e.life);
      if (e.ring) { e.obj.scale.setScalar(e.s0 + (e.s1 - e.s0) * k); e.obj.material.opacity = 0.9 * (1 - k); }
      else {
        e.vy -= 6 * dt;
        e.obj.position.x += e.vx * dt; e.obj.position.y += e.vy * dt; e.obj.position.z += e.vz * dt;
        e.obj.scale.setScalar(e.s0 + (e.s1 - e.s0) * k); e.obj.material.opacity = 1 - k * k;
      }
      if (k >= 1) { e.obj.visible = false; fx.splice(i, 1); }
    }
  }
  // Lửa gắn vào bàn tay phải / bàn chân phải (con của khớp, nên theo cử động). Tạo lười theo từng bộ xương (nhân vật của mình có thể dựng lại).
  const limbFire = new WeakMap();
  function limbFx(ch) {
    let o = limbFire.get(ch);
    if (!o) {
      const fist = createFireSprite(0.55, '#ffb347'), foot = createFireSprite(0.7, '#ffb347');
      ch.armR.el.add(fist); fist.position.set(0, -0.32, 0);
      ch.legR.knee.add(foot); foot.position.set(0, -0.45, 0.08);
      const at = (parent, y, z = 0) => { const a = new THREE.Object3D(); a.position.set(0, y, z); parent.add(a); return a; }; // mốc nắm tay / bàn chân cho vệt gió
      o = { fist, foot, aL: at(ch.armL.el, -0.32), aR: at(ch.armR.el, -0.32), fL: at(ch.legL.knee, -0.45, 0.08), fR: at(ch.legR.knee, -0.45, 0.08) }; limbFire.set(ch, o); // khoá mốc: LIMB_KEYS
    }
    return o;
  }
  // Vệt gió trắng theo tay / chân trong pha ra đòn (mọi đòn cận chiến, cả các nhát của kỹ năng R: castStep đặt c.limb).
  const _sw = new THREE.Vector3();
  function swooshFx(F) {
    const mv = F.state === 'atk' ? F.atk : null, c = F.state === 'cast' ? F.cast : null;
    const limb = c ? c.limb : mv && LIMB[mv.key];
    if (!limb || !Object.hasOwn(LIMB_KEYS, limb) || (mv && (F.t < mv.startup - 0.05 || F.t > mv.startup + Math.min(mv.active, 0.2)))) return;
    const f = trickleFire(); if (!f) return;
    limbFx(chOf(F))[limb].getWorldPosition(_sw);
    f.visible = true; f.position.copy(_sw); f.material.color.set(mv?.fire ? '#ffd27a' : '#e0f2fe'); f.material.opacity = 0.55;
    fx.push({ obj: f, t: 0, life: 0.14, vx: 0, vy: 0.3, vz: 0, s0: 0.34, s1: 0.1 });
  }
  function updateLimbFire(F, t) {
    const o = limbFx(chOf(F)), mv = F.state === 'atk' ? F.atk : null;
    const fireOn = !!mv?.fire;
    const on = fireOn && F.t > mv.startup - 0.06 && F.t < mv.startup + mv.active + 0.14;
    const isFist = mv?.fire ? mv.fire === 'fist' : mv && LIMB[mv.key]?.startsWith('a');
    const s = on ? (isFist ? o.fist : o.foot) : null;
    for (const sp of [o.fist, o.foot]) {
      if (sp !== s) { if (sp.visible) sp.visible = false; continue; }
      sp.visible = true; sp.scale.setScalar((isFist ? 0.55 : 0.75) * (0.85 + Math.sin(t * 40) * 0.15));
      if (Math.random() < 0.6) { const f = trickleFire(); if (f) { f.visible = true; sp.getWorldPosition(f.position); f.material.color.set('#ffd27a'); f.material.opacity = 0.9; fx.push({ obj: f, t: 0, life: 0.22, vx: (Math.random() - 0.5), vy: 1.2, vz: 0, s0: 0.3, s1: 0.05 }); } } // vệt lửa rơi lại
    }
  }
  // Trạng thái: sao quay khi choáng (CSS2D).
  const stars = new Map();
  function statusFx(F) {
    let st = stars.get(F);
    if (!st) { const el = document.createElement('div'); el.className = 'fight-stars'; el.textContent = '💫'; const wrap = document.createElement('div'); wrap.appendChild(el); st = new CSS2DObject(wrap); st.visible = false; scene.add(st); stars.set(F, st); }
    const dz = F.state === 'dizzy';
    if (st.visible !== dz) st.visible = dz;
    if (dz) st.position.copy(W(F.u, 2.15 + F.y, F.v));
  }
  // Lời nhắc cho người chơi ở máy này (P, hoặc B khi là khách): đang trúng đòn mà đủ nửa đoạn nộ → "⇧ PHÁ COMBO" (xanh dương);
  // đang choáng đỡ mà đủ 1 đoạn → "H/J PHẢN ĐÒN" (cam). Khách tự tính từ bản trạng thái (state, t, meter, launched).
  let hintObj = null, hintEl = null, hintNow = '', hintKeep = 0;
  const hintOf = (F) => {
    if (phase !== 'fight' || sup || simOn) return '';
    if (F.state === 'hit' && other(F).state !== 'cast' && F.meter >= BREAK_COST - 1e-6 && ((!F.launched && F.y <= 0.05) || heldBy(other(F)))) return 'break'; // đang bị R đánh: không nhắc (R miễn phá combo)
    if (canCounter(F) && F.meter >= COUNTER_COST - 1e-6) return 'counter';
    return '';
  };
  function hintFx() {
    if (!hintObj) { hintEl = document.createElement('div'); hintEl.className = 'fight-hint'; const wrap = document.createElement('div'); wrap.appendChild(hintEl); hintObj = new CSS2DObject(wrap); hintObj.visible = false; scene.add(hintObj); }
    const M = ME(), h0 = duel || botPlays > 3 ? '' : hintOf(M); // chỉ 3 trận đấu máy đầu (đấu người: không chú thích)
    if (h0 === 'counter') hintKeep = performance.now() + HINT_MIN_S * 1000;
    if (M.state === 'atk' || M.state === 'hit' || sup) hintKeep = 0; // đã ra đòn / trúng đòn / cảnh Nộ: tắt
    const h = h0 || (performance.now() < hintKeep && phase === 'fight' ? 'counter' : ''); // chữ PHẢN ĐÒN đã hiện thì giữ ≥ 0,6 s (tắt khi đã phản đòn / trúng đòn)
    if (h !== hintNow) { hintNow = h; hintEl.className = `fight-hint ${h}`; hintEl.textContent = h === 'break' ? '⇧ PHÁ COMBO' : h === 'counter' ? 'H/J PHẢN ĐÒN' : ''; }
    if (h === 'break') { const txt = KEYS.block.some((k) => held.has(k)) ? '⇧ NHẢ RỒI BẤM LẠI' : '⇧ PHÁ COMBO'; if (hintEl.textContent !== txt) hintEl.textContent = txt; } // đang giữ Shift: phím lặp bị bỏ qua
    hintObj.visible = !!h;
    if (h) hintObj.position.copy(W(M.u, 2.55 + M.y, M.v));
  }
  // "▼ BẠN" (thiết kế VĐ-2, đêm 29/10): biết mình là võ sĩ nào. Mũi tên + viền màu trên đầu nhân vật mình 3 s đầu mỗi hiệp và mỗi lần hai người
  // đổi bên (bước qua nhau); khán giả không có. CSS2D như lời nhắc, không thêm tin mạng.
  let youObj = null, youSide = 0, youUntil = 0, youPh = '';
  function youFx() {
    if (!youObj) { const el = document.createElement('div'); el.className = 'fight-you'; el.textContent = '▼ BẠN'; const wrap = document.createElement('div'); wrap.appendChild(el); youObj = new CSS2DObject(wrap); youObj.visible = false; scene.add(youObj); }
    const M = ME(), side = Math.sign(M.u - other(M).u) || youSide, t = performance.now();
    if (phase !== youPh) { if (phase === 'fight') youUntil = t + 3000; youPh = phase; } // 3 s đầu mỗi hiệp (lúc bắt đầu đánh)
    if (side !== youSide) { if (youSide) youUntil = t + 3000; youSide = side; }
    const on = duel?.role !== 'spec' && phase !== 'over' && t < youUntil && !sup;
    youObj.visible = on; if (on) youObj.position.copy(W(M.u, 2.95 + M.y, M.v));
  }
  // Đấm xoáy / đá xoay 540°: bụi lửa xoắn ốc quanh người bốc lên trong lúc xoay (mv.swirl, kỹ năng tk540 lúc xoay trên không).
  function swirlFx(F) {
    const mv = F.state === 'atk' ? F.atk : null, c = F.state === 'cast' ? F.cast : null;
    const spin = c?.id === 'tk540' && c.t > 0.12 && c.t < 0.62, t0 = spin ? 0.12 : mv?.startup;
    if (!spin && (!mv?.swirl || F.t < mv.startup - 0.1 || F.t > mv.startup + mv.active + 0.1)) return;
    for (let i = 0; i < 2; i++) {
      const f = trickleFire(); if (!f) return;
      const a = F.t * 28 + i * Math.PI, r = 0.55;
      f.visible = true; f.position.copy(W(F.u + Math.cos(a) * r, 0.5 + F.y + (spin ? 0 : (F.t - t0 + 0.1) * 2.2), F.v + Math.sin(a) * r)); f.material.color.set(i ? '#ffd27a' : '#fb923c'); f.material.opacity = 0.9;
      fx.push({ obj: f, t: 0, life: 0.3, vx: Math.cos(a) * 0.4, vy: 2.2, vz: Math.sin(a) * 0.4, s0: 0.35, s1: 0.05 });
    }
  }
  // ---- Phá combo: đang khựng vì trúng đòn (chưa ngã / chưa bị hất) bấm Shift, tốn nửa đoạn nộ (BREAK_COST) → đẩy văng người đánh, huỷ chuỗi của họ, vào thế đỡ, bất tử 0,4 s ----
  // Đánh được người đang nằm (sau OTG_FROM s, tối đa OTG_MAX đòn mỗi lần ngã); đang đứng dậy / lăn / bất tử thì không.
  function hittable(O) {
    if (O.invulT > 0) return false;
    if (O.state === 'down') return O.t >= OTG_FROM && (O.otg || 0) < OTG_MAX && O.y <= 0.05;
    return !['rise', 'roll', 'ko', 'win', 'lose', 'super'].includes(O.state);
  }
  // ---- Lăn khi đang nằm: Shift (giữ hướng thì lăn theo hướng đó, không giữ thì lăn qua phía bên kia đối thủ) ----
  function tryDash(F, d) {
    if (phase !== 'fight' || sup || F.y > 0.05 || (d !== 'L' && d !== 'R') || !(['idle', 'walk', 'crouch'].includes(F.state) || (F.state === 'block' && F.t >= 0)) || (F.dashCd?.[d] || 0) > 0) return false; // chỉ lướt ngang (trục sâu đã khoá)
    F.dashCd = { ...F.dashCd, [d]: DASH_CD };
    F.state = 'dash'; F.t = 0; F.atk = null; F.buffer = null; F.kbT = 0;
    F.dash = { du: d === 'L' ? -1 : 1, u0: F.u };
    F.invulT = Math.max(F.invulT || 0, DASH_INV);
    burst(W(F.u, 0.1, F.v), 5, 0.5, '#e2e8f0'); sndAt(F, 'fDash');
    return true;
  }
  function tryRoll(F, want = 0) {
    if (phase !== 'fight' || sup || F.pinBy || F.state !== 'down' || F.t < 0.12 || F.hp <= 0 || F.y > 0.05) return false; // đang rơi giữa trời thì chưa lăn được
    const O = other(F), side = Math.sign(O.u - F.u) || F.face;
    let d = want || side, to = d === side ? O.u + side * ROLL_PASS : F.u + d * ROLL_D;
    if (Math.abs(to) > LIM - 0.15) { // phía đó hết chỗ (sát dây): lăn hướng còn lại
      d = -d; to = d === side ? O.u + side * ROLL_PASS : F.u + d * ROLL_D;
    }
    to = Math.max(-LIM, Math.min(LIM, to));
    if (Math.abs(to - F.u) > ROLL_MAX) to = F.u + Math.sign(to - F.u) * ROLL_MAX;
    if (Math.abs(to - F.u) < 0.4) to = Math.max(-LIM, Math.min(LIM, F.u - side * ROLL_D)); // kẹt sát dây cả hai phía: lùi ra
    F.state = 'roll'; F.t = 0; F.atk = null; F.buffer = null; F.kbT = 0; F.otg = 0; F.stun = 0; F.flat = false;
    F.roll = { from: F.u, to, back: Math.sign(to - F.u) !== F.face };
    F.invulT = ROLL_S + 0.12;
    burst(W(F.u, 0.25, F.v), 6, 0.7, '#e2e8f0');
    return true;
  }
  const heldBy = (O) => O.state === 'cast' && O.cast?.g0 != null && !O.cast.done; // O đang kẹp cổ / nắm áo người kia (Judo nhấc người lên vai: launched, y > 0)
  // Phản đòn được khi đang choáng đỡ hoặc tới COUNTER_LATE s sau đó (đứng thủ / đi / cúi / đỡ).
  const canCounter = (F) => (F.state === 'block' && F.t < 0) || (F.cwUntil != null && (F.clock || 0) <= F.cwUntil && ['block', 'idle', 'walk', 'crouch'].includes(F.state));
  function tryBreak(F) {
    const O = other(F), held = heldBy(O);
    if (phase !== 'fight' || sup || F.state !== 'hit' || ((F.launched || F.y > 0.05) && !held)) return false;
    if (F.gbT > 0) { if (F === ME()) flashMeter(); return false; } // vừa vỡ thủ: không phá combo
    if (O.state === 'cast') { if (F === ME()) { flashMeter(); if (!duel && botPlays <= 3) showDmg(F, 2.4, 'KHÔNG PHÁ ĐƯỢC', 'blk'); } return false; } // R miễn phá combo: không trừ nộ (chữ chỉ ở 3 trận đấu máy đầu)
    if (F.meter < BREAK_COST - 1e-6) { if (F === P) flashMeter(); return false; }
    const away = Math.sign(O.u - F.u) || -F.face;
    F.meter = Math.max(0, F.meter - BREAK_COST);
    F.state = 'block'; F.t = 0; F.kbT = 0; F.invulT = 0.4; F.stunIdle = 9;
    if (held) { F.launched = false; F.vy = 0; if (F.y > 0.05) F.state = 'jump'; } // thoát khỏi vai đối thủ: rơi xuống (như đang nhảy, chạm sàn thì đứng)
    if (!['down', 'rise', 'ko', 'win', 'lose', 'super'].includes(O.state)) {
      O.state = 'hit'; O.t = 0; O.atk = null; O.buffer = null; O.chainStr = ''; O.nextChain = null;
      O.kbT = 0.35; O.kbV = (away * 1.3) / 0.35; O.hitKind = 'body';
    }
    O.combo = 0; O.comboT = 0;
    hitstop = Math.max(hitstop, 0.08); cam.shake(0.9);
    shock(F, '#60a5fa'); shock(F, '#93c5fd'); burst(W(F.u, 1.1, F.v), 12, 1.1, '#93c5fd');
    showDmg(F, 2.5, '🛡️ PHÁ COMBO!', 'chain');
    return true;
  }
  // ---- Choáng ----
  function startDizzy(F) {
    F.state = 'dizzy'; F.t = 0; F.stun = 0; F.atk = null; F.buffer = null; F.kbT = Math.min(F.kbT, 0.15);
    showDmg(F, 2.5, 'CHOÁNG!', 'lv'); cam.shake(0.6);
  }
  // ---- Kỹ năng R theo môn võ (state 'cast', F.cast chỉ chứa số / chuỗi: đấu người gửi nguyên cho khách vẽ lại) ----
  // c.p / c.p0 / c.pl: tư thế đang diễn, mốc bắt đầu, độ dài (choosePose tính tiến độ); c.limb: tay / chân đang ra đòn (vệt gió); c.hit: nhát đã xét.
  const canHit = (O) => hittable(O);
  // Đỡ đúng lúc kỹ năng R: đang đỡ trên đất và mới bấm đỡ trong JG_S; bot đang đỡ có xác suất theo bậc (15 % → 50 %).
  // c = chiêu đang đánh: bot tung xúc xắc một lần mỗi chiêu; đã đỡ đúng lúc nhát đầu thì các nhát sau (còn giữ đỡ) cũng tính.
  function justGuard(D, c = null) {
    if (D.state !== 'block' || D.y > 0.05) return false;
    if (c?.jg != null && (c.jg || isAI(D))) return c.jg;
    const v = isAI(D) ? Math.random() < lp(0.15, 0.35, lvOf(D)) : (D.clock || 0) - (D.blockAt ?? -9) <= JG_S;
    if (c && (v || isAI(D))) c.jg = v;
    return v;
  }
  function useSkill(F) {
    const sk = F.skill;
    if (!sk || phase !== 'fight' || sup || F.skillCd > 0 || F.y > 0.05) return false;
    if (F.meter < SKILL_COST - 1e-6) { if (F === P) flashMeter(); return false; } // chưa đầy nộ
    const recovering = F.state === 'atk' && F.atk && !NO_CANCEL.has(F.atk.key) && F.t >= F.atk.startup + F.atk.active;
    if (!(['idle', 'walk', 'crouch'].includes(F.state) || recovering || (F.state === 'block' && F.t >= 0))) return false;
    const O = other(F);
    F.meter = Math.max(0, F.meter - SKILL_COST);
    F.skillCd = sk.cd; F.state = 'cast'; F.t = 0; F.atk = null; F.buffer = null;
    F.face = Math.sign(O.u - F.u) || F.face; F.snapYaw = true;
    F.cast = { id: sk.id, t: 0, hit: -1, p: 'stance', p0: 0, pl: 1, limb: null, go: 0 };
    count(`${sk.id}.use`);
    showDmg(F, 2.5, `${sk.icon} ${sk.name.toUpperCase()}!`, 'chain'); sndAt(F, 'fSkill', Math.max(0, STYLES.findIndex((x) => x.id === F.style)), chOf(F)?.female ? 1 : 0); // tiếng riêng theo môn + tiếng hô nhân vật (nam / nữ)
    return true;
  }
  function endCast(F) { F.cast = null; if (F.state === 'cast') { F.state = 'idle'; F.t = 0; } }
  const clampU = (u) => Math.max(-LIM, Math.min(LIM, u));
  // Giữ người bị khoá đòn (kẹp cổ / quật): đứng yên trong trạng thái trúng đòn, không tự hồi.
  function holdFoe(O) { O.state = 'hit'; O.t = 0; O.atk = null; O.buffer = null; O.kbT = 0; O.vy = 0; O.chainStr = ''; O.nextChain = null; O.tauntNext = false; }
  function castStep(F, dt) {
    const c = F.cast, O = other(F); if (!c) { F.state = 'idle'; return; }
    const t = (c.t += dt);
    const dx = (O.u - F.u) * F.face;
    // Không trượt: chase() bám theo đối thủ (khoảng cách tới 0,85 m, tốc độ sp m/s); tầm trúng rộng hơn đòn thường.
    // Đối thủ dash (bất tử) đúng lúc trong tầm thì né được: c.dodged, phần còn lại của chiêu hụt hết.
    const chase = (sp) => {
      F.face = Math.sign(O.u - F.u) || F.face;
      const gap = (O.u - F.u) * F.face - 0.85; if (gap > 0) F.u = clampU(F.u + F.face * Math.min(sp * dt, gap));
    };
    const near = (r, ytol = 0.8) => {
      const inR = dx > -0.25 && dx <= r + 0.3 && Math.abs(O.y - F.y) < ytol;
      if (inR && O.state === 'dash') c.dodged = 1;
      return inR && canHit(O);
    };
    const show = (p, p0, pl, limb = null) => { c.p = p; c.p0 = p0; c.pl = pl; c.limb = limb; };
    // Nhát n trúng nếu đối thủ trong tầm lúc nào đó trong khung [a, b] (như khung trúng của đòn thường).
    const win = (n, a, b, r, ytol) => { if (!c.dodged && c.hit < n && t >= a && t <= b && near(r, ytol)) { c.hit = n; return true; } return false; };
    if (c.id === 'kbcombo') { // Kickboxing bật dây phi long: lùi đạp dây đài sau lưng (dây võng), bật ngược lao tới Superman punch (12, vệt lửa đỏ); trúng thì
      // ôm gáy thúc gối bay hất đối thủ lên 1,5 m (14, khựng 0,25 s như quay chậm), rồi đá xoay hậu khi đối thủ đang rơi (26). Lướt đúng lúc thì né.
      const ropeU = -F.face * (LIM - 0.15);
      if (c.ph == null) c.ph = 0;
      if (c.ph === 0) { // lùi về dây
        show('dash', 0, 1); const du = ropeU - F.u, st = 13 * dt; F.u = Math.abs(du) <= st ? ropeU : F.u + Math.sign(du) * st;
        if (Math.abs(F.u - ropeU) < 1e-3 || t > 0.6) { c.ph = 1; c.r0 = t; shock({ u: F.u - F.face * 0.15, v: F.v }, '#ef4444'); cam.shake(0.8); cam.focus(F.u, 1.7, 0.9, F.v); sndAt(F, 'fDash'); }
        return;
      }
      if (c.ph === 1) { // đạp dây, dây võng rồi bật ra
        show('kbsuperman', c.r0, 0.6); F.u = clampU(ropeU - F.face * 0.12 * Math.sin(Math.PI * Math.min(1, (t - c.r0) / 0.18)));
        if (t - c.r0 >= 0.18) { c.ph = 2; c.l0 = t; F.vy = 0; }
        return;
      }
      if (c.ph === 2) { // bay tới: Superman punch
        const k = t - c.l0; show('kbsuperman', c.r0 + 0.1, 0.5, 'aR'); F.vy = 0; F.y = Math.max(0.05, 0.9 * Math.sin(Math.min(1, k / 0.6) * Math.PI));
        const gap = (O.u - F.u) * F.face - 0.85; if (gap > 0) F.u = clampU(F.u + F.face * Math.min(13 * dt, gap));
        if (Math.random() < 0.7) burst(W(F.u - F.face * 0.3, F.y + 1.1, F.v), 1, 0.5, '#ef4444'); // vệt lửa đỏ
        cam.focus((F.u + O.u) / 2, 1.5, 0.7, F.v);
        if (near(1.0, 1.4) && O.state !== 'down') {
          if (justGuard(O, c)) { landHit(F, O, SKH.kb1, F.face); c.ph = 9; return; } // đỡ đúng lúc
          c.ph = 3; c.g0 = t; landHit(F, O, SKH.kb1, F.face); if (O.hp <= 0) { c.done = 1; return; }
          holdFoe(O); c.oy = O.y; showDmg(F, 2.6, 'PHI LONG!', 'lv'); return;
        }
        if (c.dodged || k > 0.7) c.ph = 9; // bị lướt né / bay hụt
        return;
      }
      if (c.ph === 3 || c.ph === 4) {
        if (O.state !== 'hit') { endCast(F); if (F.y > 0.05) F.state = 'jump'; cam.unfocus(); return; } // đối thủ phá combo thoát ra
        holdFoe(O); O.v = F.v; F.vy = 0;
      }
      if (c.ph === 3) { // ôm gáy thúc gối bay, hất lên
        const tau = t - c.g0, up = sm2(seg2(tau, 0.05, 0.3));
        O.u = clampU(F.u + F.face * 0.7); O.y = Math.max(0.05, c.oy + (1.5 - c.oy) * up); F.y = Math.max(0.05, 0.6 + 0.6 * up);
        show('kbknee', c.g0, 0.35, 'fR'); cam.focus((F.u + O.u) / 2, 1.8, 0.7 + 0.5 * O.y, F.v);
        if (tau >= 0.2 && c.hit < 1) { c.hit = 1; landHit(F, O, SKH.kb2, F.face); if (O.hp <= 0) { c.done = 1; O.launched = true; O.vy = 0; return; } holdFoe(O); hitstop = Math.max(hitstop, 0.25); flash('hit'); burst(W(O.u, O.y + 1.0, O.v), 12, 1.3, '#f97316'); } // khựng lúc gối chạm
        if (tau >= 0.45) { c.ph = 4; c.s0 = t; c.oy2 = O.y; c.fy2 = F.y; }
        return;
      }
      if (c.ph === 4) { // đối thủ đang rơi: đá xoay hậu
        const tau = t - c.s0; O.y = Math.max(0.05, c.oy2 - 4.8 * tau * tau); F.y = Math.max(0.05, c.fy2 - 0.5 * tau);
        show('spinkick', c.s0, 0.4, 'fR');
        if (tau >= 0.16) { c.done = 1; c.ph = 5; c.e0 = t; landHit(F, O, SKH.kbEnd, F.face); if (O.hp > 0) { O.launched = true; O.state = 'hit'; O.vy = 0; } /* rơi từ trên cao rồi mới ngã (có chạm sàn) */ burst(W(O.u, O.y + 1.0, O.v), 16, 1.6, '#ef4444'); shock(O, '#ef4444'); shock(O, '#f97316'); flash('hit'); cam.shake(2.6); }
        return;
      }
      if (c.ph === 5) { show('spinkick', c.s0, 0.4, null); if (F.y <= 0 && t - c.e0 > 0.2) { endCast(F); cam.unfocus(); } return; }
      show('kbsuperman', c.r0 + 0.1, 0.6, null); // hụt / bị đỡ: rơi xuống, đứng hở 0,5 s
      if (F.y <= 0) { if (c.land == null) c.land = t; if (t - c.land >= 0.5) { endCast(F); cam.unfocus(); } }
    } else if (c.id === 'seiken') { // Karate nhất kích thiên địa: gồng kiai 0,4 s (màn tối dần, bất tử), vạch trắng chém ngang; dịch chuyển xuyên qua đối thủ
      // trong 3,5 m ra sau lưng đứng thu quyền, đối thủ đứng khựng, 0,4 s sau đòn mới nổ (50, sàn nứt hình tia). Đòn ngang thân: nhảy (y > 0,3) / lướt (bất tử)
      // đúng lúc chém thì né; đỡ đúng lúc gạt được (mất ít).
      if (c.cut == null) {
        F.invulT = Math.max(F.invulT, 0.05); show(t < 0.15 ? 'karei' : 'stance', 0, t < 0.15 ? 0.15 : 1);
        if (!c.kiai) { c.kiai = 1; showDmg(F, 2.9, 'KIAI!', 'lv'); shock(F, '#f8fafc'); cam.focus(F.u, 1.9, 0.9, F.v); }
        if (t >= 0.15 && !c.dim) { c.dim = 1; kiaiDim = true; cam.filter?.('brightness(0.7) contrast(1.2)'); }
        if (t >= 0.3 && c.dim === 1) { c.dim = 2; cam.filter?.('brightness(0.45) contrast(1.4) grayscale(0.4)'); }
        if (t < 0.4) return;
        c.cut = t; flash('slash'); cam.filter?.(''); kiaiDim = false;
        const d = Math.abs(O.u - F.u), u0 = F.u;
        const dodge = O.y > 0.3 || O.invulT > 0 || ['dash', 'down', 'rise', 'roll', 'ko', 'super', 'win', 'lose'].includes(O.state);
        if (d <= 3.5 && !dodge && justGuard(O, c)) { landHit(F, O, SKH.seiken, F.face); c.miss = 1; c.end = t + 0.45; cam.unfocus(); return; } // đỡ đúng lúc
        if (d <= 3.5 && !dodge) { // trúng: ra sau lưng đối thủ (sát dây thì ra trước mặt)
          let to = O.u + F.face * 1.0; if (Math.abs(to) > LIM) to = O.u - F.face * 1.0;
          F.u = clampU(to); c.hitO = 1; holdFoe(O); showDmg(F, 2.6, '一撃', 'chain');
        } else { F.u = clampU(F.u + F.face * 3.5); c.miss = 1; c.end = t + 0.5; } // chém vào khoảng không: đứng hở người 0,5 s
        for (let k = 0; k <= 8; k++) burst(W(u0 + (F.u - u0) * (k / 8), 1.2, F.v), 2, 0.5, '#f8fafc'); // vệt dịch chuyển
        cam.focus((F.u + O.u) / 2, 1.6, 0.8, F.v);
        return;
      }
      if (c.miss) { show('kaoi', c.cut - 0.14, 0.75, null); if (t >= c.end) { endCast(F); cam.unfocus(); } return; }
      show(t < c.cut + 0.3 ? 'kaoi' : 'stance', t < c.cut + 0.3 ? c.cut - 0.14 : 0, t < c.cut + 0.3 ? 0.5 : 1, null); // đứng thu quyền quay lưng
      if (!c.done) {
        if (O.state !== 'hit') { endCast(F); cam.unfocus(); return; } // đối thủ phá combo thoát ra
        holdFoe(O);
        if (t >= c.cut + 0.4) { c.done = 1; landHit(F, O, SKH.seiken, Math.sign(O.u - F.u) || -F.face); crackAt(O.u, O.v); shock(O, '#f8fafc'); shock(O, '#111827'); burst(W(O.u, 1.1, O.v + 0.2), 16, 1.6, '#f8fafc'); flash('hit'); cam.shake(2.8); } // đòn mới nổ
        return;
      }
      if (t >= c.cut + 0.75) { endCast(F); cam.unfocus(); }
    } else if (c.id === 'tk540') { // Taekwondo phong lốc thiên cước: bật cao 3 m xoay 540°, lốc xoáy (0,3–0,48 s) hút đối thủ trong 2,5 m lên không, đá 2 cú
      // trong lốc, lộn lên bổ gót đưa đối thủ cắm xuống sàn (sàn nứt). Lướt (bất tử) lúc lốc hút thì né; đỡ đúng lúc gạt được (mất ít).
      if (t < 0.12) { show('stance', 0, 1); return; }
      if (c.g0 == null && c.miss == null) {
        const k = Math.min(1, (t - 0.12) / 0.4); F.vy = 0; F.y = Math.max(F.y, 3.0 * sm2(k));
        F.invulT = Math.max(F.invulT, 0.05); // lốc bao quanh lúc xoay lên: không bị đánh cắt chiêu
        show('tkspin', 0.12 + Math.floor((t - 0.12) / 0.27) * 0.27, 0.27, 'fR'); // 1,5 vòng xoay
        if (t < 0.48) { const gap = (O.u - F.u) * F.face - 1.2; if (gap > 0) F.u = clampU(F.u + F.face * Math.min(4 * dt, gap)); } // trôi tới
        if (t >= 0.3 && t <= 0.48 && Math.abs(O.u - F.u) <= 2.5 && O.invulT <= 0 && O.y < 2 && !['dash', 'down', 'rise', 'roll', 'ko', 'super', 'win', 'lose'].includes(O.state)) {
          if (justGuard(O, c)) { count('tk540.jg'); landHit(F, O, SKH.tk1, F.face); c.miss = t; return; } // đỡ đúng lúc: gạt khỏi lốc, mất ít
          count('tk540.suck'); c.g0 = t; c.oy = O.y; c.fy = F.y; holdFoe(O); O.launched = false; showDmg(F, 3.4, '🌪️ LỐC XOÁY!', 'lv'); cam.shake(0.8); return;
        }
        if (t > 0.48) { c.miss = t; count(`tk540.miss.${Math.abs(O.u - F.u) > 2.5 ? 'far' : O.invulT > 0 ? 'inv' : O.state}`); } // lốc tan (lướt bất tử 0,22 s phủ trọn khung hút 0,3–0,48 s nếu bấm đúng lúc)
        return;
      }
      if (c.g0 != null) {
        const tau = t - c.g0;
        if (!c.done) {
          if (O.state !== 'hit') { endCast(F); if (F.y > 0.05) F.state = 'jump'; cam.unfocus(); return; } // đối thủ phá combo thoát ra
          holdFoe(O); O.v = F.v; F.vy = 0;
          const lift = sm2(seg2(tau, 0, 0.35)), drop = seg2(tau, 0.8, 0.92) ** 2;
          O.u = clampU(O.u + (F.u + F.face * 0.75 - O.u) * Math.min(1, 10 * dt));
          O.y = Math.max(0.05, (c.oy + (2.3 - c.oy) * lift) * (1 - drop));
          F.y = Math.max(0.05, tau < 0.55 ? (c.fy ?? 2.6) + (2.6 - (c.fy ?? 2.6)) * sm2(seg2(tau, 0, 0.2)) + 0.2 * lift : tau < 0.8 ? 2.8 + 0.5 * sm2(seg2(tau, 0.55, 0.8)) : 3.3 - 2.3 * drop);
          if (tau < 0.3) show('tkspin', c.g0 + Math.floor(tau / 0.27) * 0.27, 0.27, 'fR');
          else if (tau < 0.52) show(tau < 0.42 ? 'tkround' : 'tkhook', c.g0 + (tau < 0.42 ? 0.3 : 0.42), 0.3, tau < 0.42 ? 'fR' : 'fL');
          else show('tknaeryo', c.g0 + 0.55, 0.75, 'fR'); // lộn lên rồi bổ gót
          if (tau >= 0.2 && c.hit < 0) { c.hit = 0; landHit(F, O, SKH.tk1, F.face); if (O.hp <= 0) { c.done = 1; O.launched = true; O.vy = 0; return; } holdFoe(O); /* K.O. giữa lốc: thả rơi, giữ trạng thái ko */ burst(W(O.u, O.y + 1.2, O.v), 8, 1.0, '#93c5fd'); }
          if (tau >= 0.45 && c.hit < 1) { c.hit = 1; landHit(F, O, SKH.tk2, F.face); if (O.hp <= 0) { c.done = 1; O.launched = true; O.vy = 0; return; } holdFoe(O); /* K.O. giữa lốc: thả rơi, giữ trạng thái ko */ burst(W(O.u, O.y + 1.2, O.v), 10, 1.1, '#93c5fd'); }
          cam.focus((F.u + O.u) / 2, 1.6, 0.5 + 0.55 * Math.max(F.y - 0.8, O.y), F.v);
          if (tau >= 0.92) { // cắm xuống sàn, sàn nứt
            c.done = 1; O.y = 0; O.launched = false; c.land = null;
            landHit(F, O, SKH.tkEnd, F.face); O.flat = true;
            crackAt(O.u, O.v); shock(O, '#3b82f6'); shock(O, '#93c5fd'); burst(W(O.u, 0.2, O.v), 18, 1.7, '#93c5fd'); flash('hit'); cam.shake(3.0);
            showDmg(F, 2.7, '🌪️ THIÊN CƯỚC!', 'chain');
          }
          return;
        }
        show('tknaeryo', c.g0 + 0.55, 0.75, null);
        if (F.y <= 0) { if (c.land == null) { c.land = t; burst(W(F.u, 0.1, F.v), 6, 0.7, '#e2e8f0'); } if (t - c.land >= 0.2) { endCast(F); cam.unfocus(); } }
        return;
      }
      show('tkjump', c.miss, 0.6, null); // lốc tan / bị né: rơi xuống, đứng hở người 0,4 s
      if (F.y <= 0) { if (c.land == null) c.land = t; if (t - c.land >= 0.4) endCast(F); }
    } else if (c.id === 'chain') { // Vịnh Xuân mộc nhân phân ảnh: lướt tới (tầm 2 m), chạm thì giữ đối thủ, tách 3 bóng phân thân xanh ngọc (trước, sau, trên;
      // ghostFx vẽ, mô phỏng cùng tư thế bản thật) đánh 3 nhát 10, bản thật thốn kình cuối 22; các bóng tan thành khói. Lướt đúng lúc thì né.
      if (t < 0.12) { show('st_wc', 0, 1); return; }
      if (c.g0 == null && c.miss == null) {
        show('dash', 0, 1); if (t < 0.4) chase(9);
        if (near(1.2) && O.state !== 'down') {
          if (justGuard(O, c)) { landHit(F, O, SKH.wc, F.face); c.miss = t; return; } // đỡ đúng lúc
          c.g0 = t; holdFoe(O); showDmg(F, 2.6, '分影 PHÂN ẢNH!', 'lv'); burst(W(F.u, 1.1, F.v), 12, 1.1, '#2dd4bf'); cam.focus((F.u + O.u) / 2, 1.5, 0.9, F.v); return;
        }
        if (c.dodged || t > 0.55) c.miss = t;
        return;
      }
      if (c.g0 != null) {
        const tau = t - c.g0;
        if (!c.done) {
          if (O.state !== 'hit') { endCast(F); cam.unfocus(); return; } // đối thủ phá combo thoát ra
          holdFoe(O); O.y = 0;
          F.u = clampU(O.u - F.face * (tau < 0.6 ? 1.5 : 1.5 - 0.6 * sm2(seg2(tau, 0.6, 0.78)))); // bản thật lùi ra sau để các bóng đánh, bước vào lại cho thốn kình
          if (tau < 0.62) show('wcchain', c.g0 + 0.08, 0.5, null); else show('wcdouble', c.g0 + 0.62, 0.38, 'aR');
          const GH = [[-1, 1.15], [1, 1.15], [0, 2.0]]; // bóng phân thân: trước / sau / trên (lệch theo hướng mặt, độ cao vệt)
          for (let n = 0; n < 3; n++) if (tau >= 0.15 + 0.2 * n && c.hit < n) {
            c.hit = n; landHit(F, O, SKH.wc, F.face); if (O.hp <= 0) { c.done = 1; return; } holdFoe(O);
            const [side, hy] = GH[n]; burst(W(O.u + side * F.face * 0.45, hy, O.v + 0.2), 10, 1.0, '#2dd4bf'); shock(O, '#2dd4bf'); cam.shake(0.9);
          }
          if (tau >= 0.8) { c.done = 1; landHit(F, O, SKH.wcEnd, F.face); shock(O, '#2dd4bf'); shock(O, '#99f6e4'); flash('hit'); }
          return;
        }
        show('wcdouble', c.g0 + 0.62, 0.38, null);
        if (tau >= 0.9 && !c.smoke) { c.smoke = 1; for (const [du, hy] of [[-0.8, 0.9], [0.8, 0.9], [0, 2.4]]) burst(W(O.u + du * F.face, hy, O.v), 12, 1.0, '#94a3b8'); } // các bóng tan thành khói
        if (tau >= 1.1) { endCast(F); cam.unfocus(); }
        return;
      }
      show('st_wc', 0, 1); if (t - c.miss >= 0.45) endCast(F); // lướt hụt: đứng hở người
    } else if (c.id === 'scissor') { // Vovinam phi thân kẹp cổ lộn vòng: chào 0,2 s, lấy đà, bay ngang tầm cổ bám theo 7 m/s; chạm là kẹp cổ, cả hai lộn
      // 810° quanh cổ đối thủ (tâm lộn c.pu, vvPy / vvAng: vẽ ở applyPose qua flipOf, khách tự suy từ cast) rồi cắm xuống sàn. Cúi thì đáp xuống cắt kéo thấp (30); lướt thì né; không đỡ được.
      if (t < 0.35) { if (t < 0.2) show('vvsalute', 0, 0.2); else show('vvscissor', 0.08, 2.4); return; } // chào Vovinam 0,2 s rồi lấy đà
      if (c.low != null && c.miss == null) { // cắt kéo thấp: đáp xuống, lộn nửa vòng kẹp cổ chân quật ngã (30); nhảy / lướt đúng lúc vẫn né
        const tl = t - c.low; show('vvscissor', c.low, 0.5, tl < 0.3 ? 'fL' : null);
        F.y = Math.max(0, F.y - 5 * dt); F.vy = Math.min(F.vy, 0); if (tl < 0.22) chase(4);
        if (!c.lowHit && tl >= 0.22) { c.lowHit = 1; if (!c.dodged && O.y < 0.3 && O.state !== 'down' && near(1.4, 1.5)) { landHit(F, O, SKH.vvLow, F.face); shock(O, '#fbbf24'); burst(W(O.u, 0.15, O.v), 10, 1.2, '#fbbf24'); cam.shake(1.6); showDmg(F, 2.5, 'CẮT KÉO!', 'chain'); } }
        if (tl >= 0.8 && F.y <= 0) endCast(F);
        return;
      }
      if (c.g0 == null && c.miss == null) {
        if (!c.air) { c.air = 1; F.vy = 3.6; F.y = Math.max(F.y, 0.01); }
        show('vvscissor', 0.26, 0.6, 'fL');
        if (near(1.0, 1.2) && O.state !== 'down' && O.y < 1.0) {
          if (ducking(O)) { c.low = t; return; } // bay ngang cổ mà đối thủ cúi: đáp xuống chuyển cắt kéo thấp (cúi chỉ giảm sát thương)
          if (justGuard(O, c)) { landHit(F, O, SKH.vvn, F.face); c.miss = t; return; } // đỡ đúng lúc: gạt được hai chân, mất ít máu
          c.g0 = t; c.pu = (F.u + O.u) / 2 + F.face * 0.2; holdFoe(O); O.launched = false; showDmg(F, 2.4, 'KẸP CỔ!', 'lv'); cam.shake(0.6); return;
        }
        chase(7); F.vy = Math.max(F.vy, -1); // bay bám theo, không rơi trước khi tới
        if (c.dodged || t > 1.4) c.miss = t;
        return;
      }
      if (c.g0 != null) {
        const tau = t - c.g0;
        if (!c.done) {
          if (O.state !== 'hit') { endCast(F); if (F.y > 0.05) F.state = 'jump'; cam.unfocus(); return; } // đối thủ phá combo thoát ra: rơi như đang nhảy
          show('vvlock', 0, 1); // nằm ngang, hai chân kẹp cổ
          holdFoe(O); O.v = F.v;
          const py = vvPy(tau);
          c.pu = Math.max(-LIM + 0.6, Math.min(LIM - 0.6, c.pu)); /* tâm lộn không sát dây */ O.u = clampU(c.pu + F.face * 0.35); F.u = clampU(c.pu - F.face * 0.9); O.y = Math.max(0.05, py - 1.4); F.y = Math.max(0.05, py - 0.2); F.vy = 0;
          if (tau > 0.1) cam.focus(c.pu, 1.5, 0.3 + 0.5 * py, F.v);
          if (Math.floor(tau / 0.18) > (c.tr ?? -1)) { c.tr = Math.floor(tau / 0.18); burst(W(c.pu, py, F.v), 3, 0.5, '#fbbf24'); } // vệt sao vàng theo vòng lộn
          if (tau >= VV_SLAM) { // cắm xuống sàn
            c.done = 1; F.y = 0; O.y = 0; O.u = clampU(c.pu + F.face * 0.2); F.u = clampU(c.pu - F.face * 0.9);
            landHit(F, O, SKH.vvn, F.face); O.flat = true;
            shock(O, '#fbbf24'); shock(O, '#3b82f6'); burst(W(O.u, 0.2, O.v), 16, 1.6, '#fbbf24'); burst(W(O.u, 0.5, O.v), 8, 1.2, '#fde68a'); flash('hit'); cam.shake(3.0);
            showDmg(F, 2.7, '★ LỘN VÒNG! ★', 'chain');
          }
          return;
        }
        if (tau < VV_SLAM + 0.15) show('stance', 0, 1); else show('vvsalute', c.g0 + VV_SLAM + 0.15, 0.45); // đứng dậy, chào Vovinam
        if (tau >= VV_SLAM + 0.6) { endCast(F); cam.unfocus(); }
        return;
      }
      show('vvscissor', 0.26, 0.6, null); // hụt: rơi xuống rồi đứng hở người 0,55 s
      if (c.over && F.y > 0.05) F.u = clampU(F.u + F.face * 3 * dt); // lướt qua đầu người cúi
      if (F.y <= 0) { if (c.land == null) c.land = t; if (t - c.land >= 0.55) endCast(F); }
    } else if (c.id === 'seoi') { // Judo Thiên địa ura-nage (id cũ 'seoi'): lao vào nắm đai (khung 0,18–0,7 s); đòn ném không đỡ được, nhảy / lướt
      // né được, hụt nếu đối thủ đang ở pha trúng của đòn. Nắm được: ôm ưỡn người ném ngược đối thủ lên cao 4 m (xoay trên không, 14), bật nhảy
      // theo ôm lại, cả hai rơi xuống, Judo đè (kesa) đối thủ xuống sàn (38, sàn lõm, 2 vòng xung kích, rung mạnh); nằm đè rồi đứng dậy.
      if (c.g0 == null) {
        show('jdgrab', 0, 0.55, null);
        if (t < 0.7 && !c.dodged) chase(7);
        const busy = O.state === 'atk' && O.atk && O.t >= O.atk.startup && O.t <= O.atk.startup + O.atk.active;
        if (t >= 0.18 && t <= 0.7 && !c.dodged && near(1.2, 0.4) && O.state !== 'down' && O.y <= 0.1 && !busy) { c.g0 = t; holdFoe(O); showDmg(F, 2.4, 'NẮM ĐAI!', 'lv'); return; }
        if (t >= 1.05) endCast(F); // bị né: hở người tới 1,05 s
        return;
      }
      const tau = t - c.g0, face = F.face;
      if (!c.done) {
        if (O.state !== 'hit' && O.state !== 'ko') { if (F.y > 0.05) F.state = 'jump'; endCast(F); cam.unfocus(); return; } // đối thủ phá combo thoát ra
        holdFoe(O); O.v = F.v;
        if (tau < 0.3) { show('jdura', c.g0, 0.9, null); O.u = clampU(F.u + face * 0.6); O.y = 0; } // ôm ưỡn người
        else {
          if (!c.toss) { c.toss = 1; landHit(F, O, SKH.jd1, face); if (O.hp > 0) holdFoe(O); else { O.launched = true; O.vy = 0; } /* K.O. lúc ném: không đè trạng thái ko */ shock(O, '#93c5fd'); burst(W(O.u, 1.0, O.v), 10, 1.2, '#e2e8f0'); cam.shake(1.2); if (O.hp <= 0) { c.done = 1; return; } }
          const up = sm2(seg2(tau, 0.3, 0.85)), jump = sm2(seg2(tau, 0.45, 0.85)), fall = seg2(tau, 0.85, 1.2) ** 2;
          O.launched = true; O.thrown = true;
          O.y = Math.max(0.05, 4.0 * up * (1 - fall)); O.u = clampU(F.u + face * (0.6 - 0.15 * up)); O.t = 0.6 * up + 0.28 * fall; // xoay trên không, rơi xuống nằm ngửa
          F.vy = 0; F.y = 3.3 * jump * (1 - fall); show(jump > 0.05 ? 'jdairkumi' : 'jdura', jump > 0.05 ? 0 : c.g0, jump > 0.05 ? 1 : 0.9, null);
          cam.focus((F.u + O.u) / 2, 1.4, 0.6 + 0.65 * Math.max(F.y, O.y), F.v);
          if (tau >= 1.2) { // đè xuống sàn
            c.done = 1; F.y = 0; O.y = 0.05; O.launched = false; O.thrown = false;
            landHit(F, O, SKH.seoi, face); O.flat = true;
            showDmg(F, 2.7, 'IPPON!', 'chain'); shock(O, '#e2e8f0'); shock(O, '#93c5fd'); burst(W(O.u, 0.15, O.v), 20, 1.8, '#e2e8f0'); flash('hit'); cam.shake(3.2);
          }
        }
        return;
      }
      show('jdkesa', c.g0 + 1.2, 0.6, null); // đè giữ rồi đứng dậy
      if (tau >= 1.8) { endCast(F); cam.unfocus(); }
    } else endCast(F); // chiêu lạ (bản cũ): bỏ
  }
  // Bot S dùng kỹ năng theo khoảng cách tới T (gọi trong lượt quyết định).
  function botSkill(S, T, dist) { // (S do máy điều khiển)
    const sk = S.skill;
    if (!sk || S.skillCd > 0 || S.meter < SKILL_COST - 1e-6 || Math.random() > lp(0.5, 0.3, lvOf(S))) return false;
    if (['down', 'rise', 'roll', 'dash'].includes(T.state) || dist > (S.style === 'tkd' ? 3.3 : 4)) return false; // Taekwondo: lốc hút ~3,8 m (2,5 + trôi tới) // kỹ năng bám theo nên không cần đúng tầm / hàng
    return useSkill(S);
  }
  // ---- Màn chọn môn võ trước trận: mỗi môn kèm kỹ năng R và chiêu Nộ riêng ----
  // thiết kế VĐ-4: bảng "Cách chơi" ở màn chọn môn: phím cơ bản + 2 combo nhảy / cúi của môn + ghi công âm thanh (CC BY-SA cần ghi).
  const howToHtml = (id) => {
    const st = STYLE_BY[id] || STYLES[0], nm = (k) => MOVES[k]?.short || MOVES[k]?.label || '', yu = STYLE_YU[st.id];
    const combo = [`Nhảy + Y / U: ${nm(STYLE_AIR[st.id]?.hook)} · ${nm(STYLE_AIR[st.id]?.hkick)}`, `Cúi (S) + H / J / Y / U: ${nm(STYLE_LOWH[st.id])} · ${nm(STYLE_LOW[st.id])} · ${nm(STYLE_CROUCH_YU[st.id]?.hook)} · ${nm(STYLE_CROUCH_YU[st.id]?.hkick)}`];
    return `<b>${st.icon} ${esc(st.name)}</b><table class="fp-keys"><tr><td>A / D</td><td>đi · bấm đôi để lướt</td></tr><tr><td>W / Space</td><td>nhảy</td></tr><tr><td>S</td><td>cúi</td></tr><tr><td>Shift</td><td>đỡ</td></tr><tr><td>H / J</td><td>đấm / đá (bấm liên tiếp ra chuỗi)</td></tr><tr><td>Y / U</td><td>${esc(nm(yu?.hook))} · ${esc(nm(yu?.hkick))} (có hồi chiêu)</td></tr><tr><td>I / R</td><td>Nộ (2 đoạn) · kỹ năng ${esc(SKILL_OF[st.id].name)} (đầy nộ)</td></tr></table>${combo.map((c) => `<div>${esc(c)}</div>`).join('')}<div class="fp-ac">Âm thanh: giọng người dẫn và tiếng hô <a href="https://opengameart.org/users/voicebosch" target="_blank" rel="noopener">VoiceBosch</a> (<a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>), tiếng hô nữ cicifyre (CC0), tiếng đấm Kenney (CC0), nhạc Ville Nousiainen (CC0)</div>`;
  };
  let pickEl = null;
  let myStyle = (() => { try { const v = localStorage.getItem('fight-style'); return STYLE_BY[v] ? v : 'kb'; } catch { return 'kb'; } })(); // môn võ của mình (nhớ giữa các lần)
  function openPick() {
    phase = 'pick'; showMsg(''); hud?.classList.remove('lobby');
    if (duel?.role === 'host') { pickSeq++; duel.myPick = duel.oppPick = null; duel.pickSty = P.style; }
    pickEl?.remove();
    pickEl = document.createElement('div');
    pickEl.className = 'fight-pick panel';
    const ladder = duel ? '' : `<div class="fp-elo" title="Điểm xếp hạng: thắng +, thua −">Elo đấu máy <b>${stats?.botElo ?? BOT_START_ELO}</b></div>`;
    // Progressive Disclosure: thẻ chỉ icon + tên + một dòng ngắn; rê chuột 0,4 s hiện tên chiêu R / I (CSS data-tip), không số liệu.
    pickEl.innerHTML = `${ladder}<div class="fp-title">Chọn môn võ <small>bấm thẻ hoặc phím 1–6</small></div>
      <div class="fp-cards">${STYLES.map((x, i) => `<button class="fp-card${x.id === myStyle ? ' on' : ''}" data-i="${i}" data-tip="R ${esc(SKILL_OF[x.id].name)} · I ${esc(x.sup)}"><kbd>${i + 1}</kbd><b>${x.icon}</b><span>${x.name}</span><small>${x.tag}</small></button>`).join('')}</div>
      <div class="fp-tip" aria-live="polite"></div>
      <div class="fp-info"><button class="fp-i" title="Cách chơi: phím và combo của môn đang chọn" aria-label="Cách chơi">Cách chơi</button><div class="fp-credit"></div></div>`;
    if (!duel && botPlays >= 5) { const b = document.createElement('button'); b.className = 'fp-book'; b.title = 'Sổ chiêu'; b.textContent = '📖'; b.addEventListener('click', (e) => { e.currentTarget.blur(); openBook(); }); pickEl.querySelector('.fp-title').appendChild(b); } // sổ chiêu sau 5 trận đấu máy
    const credit = pickEl.querySelector('.fp-credit'), fillHow = () => { credit.innerHTML = howToHtml(ME().style || myStyle); };
    pickEl.querySelector('.fp-i').addEventListener('click', (e) => { fillHow(); e.currentTarget.parentElement.classList.toggle('open'); e.currentTarget.blur(); }); // Cách chơi: bảng phím + combo môn đang chọn + ghi công âm thanh, bấm hoặc rê chuột
    pickEl.querySelector('.fp-info').addEventListener('pointerenter', fillHow);
    document.body.appendChild(pickEl);
    const tipEl = pickEl.querySelector('.fp-tip'); let tipT = 0;
    const tipShow = (txt) => { clearTimeout(tipT); if (!txt) { tipEl.classList.remove('on'); return; } tipT = setTimeout(() => { tipEl.textContent = txt; tipEl.classList.add('on'); }, 400); }; // dòng chung dưới lưới thẻ (giữ chỗ sẵn): không che thẻ nào, không cắt chữ
    pickEl.querySelectorAll('.fp-card').forEach((b) => {
      b.addEventListener('click', () => choosePick(+b.dataset.i));
      b.addEventListener('pointerenter', () => { if (phase === 'pick' && duel?.myPick == null) ME().style = STYLES[+b.dataset.i].id; tipShow(b.dataset.tip); }); // rê chuột: xem trước thế thủ + trang phục, tên chiêu R / I ở dòng dưới thẻ
      b.addEventListener('pointerleave', () => tipShow(''));
    });
    pickEl.addEventListener('pointerleave', () => { if (phase === 'pick' && duel?.myPick == null) ME().style = myStyle; });
    ME().style = myStyle; // xem trước ngay môn đã chọn lần trước
  }
  let botWait = 0; // lượt hỏi fight:botNext đang chờ (bỏ kết quả cũ nếu đã rời / chọn lại)
  function choosePick(i) {
    if (phase !== 'pick' || !STYLES[i] || duel?.myPick != null || botWait) return; // đấu người: đã chốt môn thì bấm số khác không đổi gì
    myStyle = STYLES[i].id; try { localStorage.setItem('fight-style', myStyle); } catch { /* chế độ riêng tư */ }
    if (duel) { duelPick(i); return; }
    P.style = myStyle; P.skill = SKILL_OF[myStyle];
    eloBefore = stats?.botElo ?? BOT_START_ELO; introMatch = !!stats && !stats.botGames; // trận đấu máy đầu tiên: trận làm quen, không tính Elo (server)
    pickEl?.remove(); pickEl = null; showMsg('Đang tìm đối thủ…', 'round');
    const seq = (botWait = performance.now()); // server chọn bot (chống bơm Elo); không gọi được (local / mất mạng) thì tự chọn theo Elo
    const timeout = new Promise((res) => setTimeout(() => res(null), 5000)); // mất mạng: ConvexClient xếp hàng chứ không báo lỗi → hết 5 s thì tự chọn
    Promise.race([client.mutation('fight:botNext', { token }).catch(() => null), timeout]).then((r) => {
      if (botWait !== seq) return;
      botWait = 0;
      if (phase !== 'pick' || !game.active || duel) return;
      const ok = r && Number.isInteger(r.stage) && r.stage >= 0 && r.stage < BOT_LADDER.length;
      startBotMatch(ok ? r.stage : chooseStage(stats?.botElo ?? BOT_START_ELO, stats?.botGames ?? 0), !!(ok && r.challenge));
    });
  }
  function startBotMatch(st, challenge) {
    stage = st; botChallenge = challenge; showMsg('');
    const foe = BOT_LADDER[stage]; B.style = foe.style; B.skill = SKILL_OF[B.style]; botLv = foe.lv;
    const rn = hud?.querySelector('.fh-side.r .fh-name'); if (rn) rn.innerHTML = `<span class="fh-skill"></span> 🤖 ${esc(foe.name)}`;
    wins = [0, 0]; round = 0; hpSum = 0; submitted = false;
    startRound();
    showDmg(B, 2.6, `${STYLE_BY[B.style].icon} ${esc(botName())}`, 'lv');
    if (challenge) showDmg(B, 3.15, `⚡ THỬ THÁCH · Elo ${foe.elo}`, 'chain'); // trận thử thách: bot cao hơn 5–7 bậc
  }
  // ---- Nộ ----
  function superBanner(on, F, combo = false, clash = false, kind = sup?.kind) {
    rec(['sb', on, F === P ? 0 : F === B ? 1 : -1, combo, clash, kind || '']);
    if (!superEl) return;
    const foe = F && (duel?.role === 'spec' ? F === B : !mine(F)); // băng rôn màu tím: chiêu của đối thủ (bot hoặc người kia)
    superEl.className = `fight-super${on ? ' on' : ''}${foe && !clash ? ' bot' : ''}${combo ? ' combo' : ''}${clash ? ' clash' : ''}`;
    if (on && !combo) {
      superEl.querySelector('small').textContent = clash ? '⚡ HAI CHIÊU NỘ VA CHẠM ⚡' : `${F.isBot && !duel ? `🤖 ${botName().toUpperCase()}` : `⚡ ${nameOf(F)}`} · NỘ`;
      superEl.querySelector('b').textContent = clash ? 'SONG CHIÊU ĐỐI ĐẦU' : kind === 'air' ? SUPER_AIR_NAME : supName(F);
    }
  }
  // Người bị nhắm (sup.D) tung chiêu Nộ đáp trả trong lúc gồng / lướt → va chạm.
  function startClash(F) {
    const s = sup, A = s.A, D = s.D;
    const open = ['flash', 'rush'].includes(s.stage) || (s.stage === 'combo' && s.hit < superHits().length - 1); // đang bị đánh trong chuỗi Nộ (chưa tới cú cuối) vẫn đối Nộ được
    if (F !== D || !open || s.wave === 2 || F.hp <= 0 || F.meter < SUPER_COST - 1e-6 || ['down', 'rise', 'ko', 'dizzy', 'guardbreak'].includes(F.state)) return false; // đã hết máu giữa chuỗi Nộ thì không đối được (vỡ thủ cũng không)
    F.meter = Math.max(0, F.meter - SUPER_COST);
    s.stage = 'clash'; s.t = 0; s.beat = -1; s.final = false;
    for (const X of [A, D]) { X.state = 'super'; X.atk = null; X.buffer = null; X.y = 0; X.vy = 0; X.launched = false; X.roped = false; X.ropeV = 0; X.kbT = 0; X.airUsed = false; }
    const v = (A.v + D.v) / 2, sideA = Math.sign(A.u - D.u) || -1; // A ở phía nào so với D
    let mid = Math.max(-LIM + 0.5, Math.min(LIM - 0.5, (A.u + D.u) / 2));
    s.from = { Au: A.u, Av: A.v, Du: D.u, Dv: D.v }; s.to = { Au: mid + sideA * 0.5, Du: mid - sideA * 0.5, v }; // lướt vào giữa trong CLASH_IN (không dịch tức thì)
    A.face = -sideA; D.face = sideA; A.snapYaw = D.snapYaw = true;
    s.mid = mid; s.v = v;
    superBanner(true, F, false, true); flash('super'); cam.shake(1.2); sndAt(mid, 'fSuper', 0, chOf(F)?.female ? 1 : 0); // Nộ đáp trả: tiếng gồng Nộ + người đáp trả gào
    shock(A, '#fbbf24'); shock(D, '#a78bfa'); burst(W(mid, 1.3, v), 14, 1.3, '#fde68a');
    cam.focus(mid, 2.3, 0.8, v);
    return true;
  }
  function stepClash() {
    const s = sup, { A, D } = s;
    { const k = Math.min(1, s.t / CLASH_IN), e = k * k * (3 - 2 * k), f = s.from, to = s.to;
      A.u = f.Au + (to.Au - f.Au) * e; D.u = f.Du + (to.Du - f.Du) * e; A.v = f.Av + (to.v - f.Av) * e; D.v = f.Dv + (to.v - f.Dv) * e; }
    if (s.t >= CLASH_IN && s.t < CLASH_FINAL) {
      const i = Math.floor((s.t - CLASH_IN) / CLASH_BEAT);
      if (i > s.beat && s.t - CLASH_IN - i * CLASH_BEAT >= CLASH_BEAT * 0.4) { // nhịp i chạm: người đánh luân phiên, người kia đỡ
        s.beat = i;
        const atk = i % 2 === 0 ? A : D, def = atk === A ? D : A;
        def.hp = Math.max(1, def.hp - 2);
        const hy = 1.1 + Math.random() * 0.4;
        sparkAt(W(s.mid, hy, s.v + 0.3), 0.8, 0.12);
        burst(W(s.mid, hy, s.v + 0.2), 5, 0.8, i % 2 ? '#c4b5fd' : '#fde68a');
        showDmg(def, 1.9, '−2', 'blk'); cam.shake(0.5); sndAt(s.mid, 'fBlock');
      }
    }
    if (!s.final && s.t >= CLASH_FINAL + 0.12) { // cú va cuối: cả hai cùng ra đòn
      s.final = true;
      A.hp = Math.max(0, A.hp - 5); D.hp = Math.max(0, D.hp - 5);
      flash('ko'); cam.shake(2.0); sndAt(s.mid, 'fHit', 1); shock({ u: s.mid, v: s.v }, '#fbbf24'); shock({ u: s.mid, v: s.v }, '#a78bfa');
      burst(W(s.mid, 1.3, s.v), 16, 1.6, '#fde68a'); fireColumn({ u: s.mid, v: s.v }, 6);
      showDmg({ u: s.mid, v: s.v }, 2.7, '💥 VA CHẠM!', 'chain');
      sparkAt(W(s.mid, 1.35, s.v + 0.3), 1.8, 0.2);
    }
    if (s.t >= CLASH_END) endClash();
  }
  function endClash() {
    const { A, D } = sup; sup = null;
    superBanner(false); cam.unfocus();
    for (const X of [A, D]) { X.state = 'hit'; X.t = 0; X.hitKind = 'head'; X.kbT = 0.5; X.kbV = (-X.face * 1.6) / 0.5; X.atk = null; X.buffer = null; } // hất lùi nhau
    if ((P.hp <= 0 || B.hp <= 0) && phase === 'fight') endRound(P.hp > B.hp ? 0 : B.hp > P.hp ? 1 : Math.random() < 0.5 ? 0 : 1, 'ko', 'clash');
  }
  // Người D có đang giữ đỡ không (đọc thẳng phím vì lúc cảnh Nộ simStep không cập nhật blockHeld): mình = Shift, khách = bit đỡ, bot = quyết định của bot.
  function guarding(D) {
    if (!['idle', 'walk', 'block'].includes(D.state) || D.y > 0.05) return false; // đang trúng đòn / ra đòn / lướt / nằm: không đỡ kịp
    if (isAI(D)) return !!D.blockHeld;
    if (duel && !mine(D)) return !!(duel.h & 16);
    return KEYS.block.some((k) => held.has(k));
  }
  function startSuper(F) {
    if (sup) return phase === 'fight' && startClash(F); // đang có chiêu Nộ của đối thủ: tung đáp trả = va chạm
    if (phase !== 'fight' || F.meter < SUPER_COST - 1e-6) return false;
    const recovering = F.state === 'atk' && F.atk && !NO_CANCEL.has(F.atk.key) && F.t >= F.atk.startup + F.atk.active; // huỷ pha thu tay bằng chiêu Nộ
    if (!(['idle', 'walk', 'jump', 'crouch'].includes(F.state) || recovering || (F.state === 'block' && F.t >= 0 && !F.blockHeld))) return false;
    const D = other(F);
    if (wave && wave.D === F) breakWave(); // Nộ của người bị nhắm phá tan sóng chưởng đang bay
    F.meter = Math.max(0, F.meter - SUPER_COST); F.state = 'super'; F.t = 0; F.atk = null; F.buffer = null; F.ropeV = 0;
    F.face = Math.sign(D.u - F.u) || F.face;
    sup = { A: F, D, stage: 'flash', t: 0, hit: -1, kind: F.y > 0.3 ? 'air' : 'ground', ay: F.y }; // đang bay: chiêu Nộ trên không
    if (sup.kind === 'ground' && F.style === 'wc') { sup.wave = 1; count('wave.use'); } // Vịnh Xuân: gồng rồi phóng sóng chưởng
    superBanner(true, F);
    cam.focus(F.u, 2.2, 0.9 + (sup.kind === 'air' ? F.y : 0), F.v); // zoom sát người tung chiêu (trên không: nâng theo độ cao)
    flash('super'); cam.shake(0.6); shock(F, '#fbbf24'); sndAt(F, 'fSuper', 0, chOf(F)?.female ? 1 : 0); // gồng Nộ + nhân vật gào
    burst(W(F.u, 1.0, F.v), 10, 1.0, '#ffb347');
    return true;
  }
  const superHits = () => (sup?.wave === 2 ? WC_WAVE_HITS : sup?.kind === 'air' ? SUPER_AIR_HITS : SUPER_BY_STYLE[sup?.A?.style] || SUPER_HITS); // mặt đất: chuỗi theo môn của người tung
  function superHit(i) {
    const h = superHits()[i], { A, D } = sup;
    if (sup.kind === 'air' && !sup.guard) { // đánh trên không: hất đối thủ lên dần, người đánh bay theo
      D.y = h.dy; A.y = h.final ? 0.3 : h.dy + 0.3;
    } else if (sup.kind === 'air') { D.y = 0; A.y = h.final ? 0.3 : 0.6; } // bị đỡ: người đỡ đứng trên sàn, người đánh chém xuống
    if (sup.kind !== 'air' && h.dy != null && !sup.guard) D.y = h.dy; // ôm gáy tam gối: gối nhấc đối thủ khỏi sàn
    if (i === 0 && !sup.guard && A === ME()) discover(A.style, sup.kind === 'air' ? 'IA' : 'I'); // khám phá chiêu Nộ
    const g = sup.guard, dmg = g ? Math.max(1, Math.round(h.dmg * SUPER_GUARD)) : h.dmg; // bị đỡ: mất ít máu hơn
    D.hp = Math.max(0, D.hp - dmg); D.kbT = 0;
    if (sup.wave === 2) count('wave.dmg', dmg); // thống kê mô phỏng: sát thương Nộ Vịnh Xuân gồm cả chuỗi sau sóng
    if (g && D.hp > 0) { D.state = 'block'; D.t = -0.25; D.pose = 'block'; } else { D.state = 'hit'; D.t = 0; D.hitKind = h.body ? 'body' : 'head'; }
    D.u = Math.max(-LIM, Math.min(LIM, D.u + A.face * 0.14)); if (!h.stay) A.u = Math.max(-LIM, Math.min(LIM, D.u - A.face * SUPER_GAP)); // stay: người tung đứng chờ (đối thủ đang ở dây)
    if (h.rope && !g) { shock(D, '#2563eb'); burst(W(D.u + A.face * 0.3, 1.2, D.v), 10, 1.1, '#fbbf24'); cam.shake(1.2); } // đập dây
    A.combo = i + 1; A.comboT = 1.6;
    const hy = h.body ? 1.05 : 1.45;
    sparkAt(W(D.u - A.face * 0.3, hy, D.v + 0.3), h.final ? 1.6 : 0.9, 0.16);
    burst(W(D.u - A.face * 0.3, hy, D.v + 0.2), h.final ? 14 : 6, h.final ? 1.5 : 0.9, '#ffb347');
    showDmg(D, 2.0, `−${dmg}`, g ? 'blk' : h.final ? 'big' : '');
    if (h.kanji) { showDmg(A, 2.7, h.kanji, 'kanji'); for (let k = 1; k <= 3; k++) burst(W(A.u - A.face * 0.25 * k, 1.1, A.v), 3, 0.4, '#f8fafc'); } // chữ số Hán + bóng mờ (vệt trắng sau lưng)
    cam.shake(h.final ? 2.4 : 0.8);
    if (g) sndAt(D, 'fBlock'); else sndAt(D, 'fHit', h.final ? 1 : 0.55, h.body ? 1 : 0);
    if (h.final && sup.kind === 'air' && !g) { // giáng xuống sàn
      D.y = 0; D.state = 'down'; D.t = 0; D.vy = 0; D.stun = 0; D.launched = false; D.kbT = 0.4; D.kbV = (A.face * 1.0) / 0.4;
      fireColumn(D); flash('ko'); shock(D, '#f97316'); shock(D, '#fbbf24'); burst(W(D.u, 0.2, D.v), 16, 1.6, '#ffb347'); cam.shake(2.6);
      cam.focus((A.u + D.u) / 2, 1.5, 0.5, D.v);
    } else if (h.final && g && D.hp > 0) { // Nộ bị đỡ: cú cuối chỉ đẩy lùi
      shock(D, '#93c5fd'); D.kbT = 0.4; D.kbV = (A.face * 1.0) / 0.4; showDmg(D, 2.6, '🛡️ ĐỠ NỘ!', 'chain');
      cam.focus((A.u + D.u) / 2, 1.5, 0.7, D.v);
    } else if (h.final) {
      fireColumn(D); flash('hit'); shock(D, '#f97316'); D.stun = 0;
      if (h.fin === 'throw') { let to = clampU(A.u - A.face * (h.dist ?? 1.0)); if (Math.abs(to - A.u) < SEP) to = clampU(D.u + A.face * 0.6); /* sau lưng sát dây: quật xuống trước mặt */ D.launched = true; D.thrown = true; D.flat = false; D.vy = 5.6; D.y = 0.01; D.kbT = 0.85; D.kbV = (to - D.u) / 0.85; } // Judo: quật lộn qua vai
      else if (h.fin === 'slam') { D.y = 0; D.vy = 0; D.state = 'down'; D.flat = true; D.kbT = 0.3; D.kbV = (A.face * 0.6) / 0.3; shock(D, '#fbbf24'); burst(W(D.u, 0.2, D.v), 14, 1.3, '#e2e8f0'); } // Vovinam: kẹp ngã quật xuống
      else if (h.fin === 'push') { D.state = 'down'; D.kbT = 0.6; D.kbV = (A.face * 2.6) / 0.6; } // Vịnh Xuân: đẩy văng xa
      else if (h.fin === 'rope') { const to = A.face * (LIM - 0.1); D.launched = true; D.vy = 3.4; D.y = Math.max(D.y, 0.01); D.kbT = 0.4; D.kbV = (to - D.u) / 0.4; D.bounce = { t: 0.35, v: (-A.face * 1.4) / 0.35 }; fireColumn(D, 5); } // Kickboxing: xoáy văng vào dây, dây bật trả lại (bounce)
      else if (h.fin === 'pin') { D.y = 0; D.vy = 0; D.state = 'down'; D.flat = true; D.launched = false; D.thrown = false; D.u = clampU(A.u + A.face * 0.75); showDmg(D, 3.0, '一本 IPPON', 'kanji'); shock(D, '#f8fafc'); shock(D, '#3b82f6'); } // Judo: đè giữ, bảng 一本
      else if (h.fin === 'blast') { D.launched = true; D.vy = 2.8; D.y = 0.01; D.kbT = 0.7; D.kbV = (clampU(D.u + A.face * 4.5) - D.u) / 0.7; for (let k = 1; k <= 6; k++) burst(W(A.u + A.face * 0.4 * k, 1.2, A.v + 0.1), 2 + k, 0.3 + 0.12 * k, '#e2e8f0'); shock(D, '#f8fafc'); } // Karate: sóng gió hình nón đẩy bay ngang tới dây
      else { D.launched = true; D.vy = 6.2; D.y = 0.01; D.kbT = 0.9; D.kbV = (A.face * 2.2) / 0.9; } // hất bay
      cam.focus((A.u + D.u) / 2, 1.5, 0.7, D.v);
    }
  }
  function endSuper() {
    const { A, D, stage } = sup, sup_kind = sup.kind, guarded = !!sup.guard; sup = null;
    superBanner(false); cam.unfocus();
    if (stage === 'combo' && sup_kind === 'air') { A.state = 'jump'; A.t = 0; A.vy = 2.5; A.y = Math.max(A.y, 0.3); A.airUsed = true; } // bật nhẹ khỏi người đối thủ rồi rơi xuống
    else if (stage === 'combo' && A.style === 'judo' && guarded) { A.state = 'idle'; A.t = 0; A.vy = 0; A.y = 0; } // Nộ Judo bị đỡ: không quật được, đứng thủ lại (không ngã một mình)
    else if (stage === 'combo' && A.style === 'judo') { D.launched = false; D.thrown = false; A.state = 'atk'; A.atk = SUPER_END; A.t = 0; A.hitDone = true; A.hopped = true; A.y = 0; A.vy = 0; } // Judo: đang ngã ngửa sau ura-nage, nằm rồi bật dậy (tư thế 'jdurend', choosePose)
    else if (stage === 'combo') { A.state = 'atk'; A.atk = SUPER_END; A.t = 0.2; A.hitDone = true; A.hopped = true; A.vy = 3.2; A.y = Math.max(A.y, 0.01); } // tiếp cú lộn santo trên không
    else { A.state = A.y > 0 ? 'jump' : 'idle'; A.vy = 0; A.t = 0; A.ropeV = 0; if (A.y <= 0) { A.roped = false; A.airUsed = false; } } // hụt: đang lơ lửng thì rơi xuống như đang nhảy // hụt: lướt đã hạ xuống sàn, dọn cờ bay
    if (D.hp <= 0 && phase === 'fight') endRound(A === P ? 0 : 1, 'ko', stage === 'combo' ? (sup_kind === 'air' ? 'superAir' : 'super') : '');
  }
  function stepSuper(dt) {
    const s = sup, { A, D } = s;
    s.t += dt;
    if (s.stage === 'clash') { stepClash(); return; }
    // Bot bị nhắm mà đủ nộ: có lúc tung chiêu Nộ đáp trả (va chạm).
    if (isAI(D) && !s.botTried && s.t > 0.25 && ['flash', 'rush'].includes(s.stage)) { s.botTried = true; const lv = lvOf(D); if (D.meter >= SUPER_COST - 1e-6 && Math.random() < lp(0.6, 0.35, lv) && startClash(D)) return; if (Math.random() < lp(0.1, 0.3, lv)) { D.blockHeld = true; const st = D === B ? brainB : brainP; st.blockT = 0.4; st.timer = Math.max(st.timer, 0.4); } } // bậc cao đối Nộ gần như chắc; không đối được thì có lúc giữ đỡ (cảnh Nộ đóng băng think: blockT chỉ trôi sau cảnh, nhả đỡ 0,4 s sau)
    if (s.stage === 'flash') {
      if (s.wave === 1) { A.y = Math.max(0, A.y - 1.5 * dt); A.vy = 0; if (s.t >= WAVE_WIND) launchWave(); return; } // gồng: vừa bật nhảy thì hạ dần xuống sàn
      if (s.t >= SUPER_FLASH) { s.stage = 'rush'; s.t = 0; cam.focus((A.u + D.u) / 2, 1.5, 0.6, (A.v + D.v) / 2); }
    } else if (s.stage === 'rush') {
      // Lướt thẳng tới đối thủ trên mặt sàn 2D (kể cả khi lệch hàng), dừng cách SUPER_GAP. Điểm đứng lọt ra ngoài dây thì vòng sang phía kia đối thủ.
      if (Math.abs(D.u - A.face * SUPER_GAP) > LIM) A.face = -A.face;
      const tu = D.u - A.face * SUPER_GAP, du = tu - A.u, dv = D.v - A.v, dd = Math.hypot(du, dv), step = SUPER_RUSH_V * dt;
      if (dd > 1e-4) { const k = Math.min(1, step / dd); A.u = Math.max(-LIM, Math.min(LIM, A.u + du * k)); A.v += dv * k; }
      if (s.kind === 'air') { A.y = Math.max(0.6, A.y - 3 * dt); } else A.y = Math.max(0, A.y - 8 * dt); // trên không: lao chéo xuống
      A.vy = 0;
      const gap = Math.hypot(D.u - A.u, D.v - A.v);
      const there = Math.hypot(tu - A.u, D.v - A.v) <= 0.15; // tới đúng điểm đứng (không dịch tức thì)
      if (there || (gap <= SUPER_GAP + 0.05) || s.t >= SUPER_RUSH_MAX) { // Nộ không trượt: tới nơi (hoặc hết thời gian lướt) là tóm, kể cả đối thủ đang nằm / lăn / dash
        if (s.t >= SUPER_RUSH_MAX) { A.u = Math.max(-LIM, Math.min(LIM, tu)); A.v = D.v; }
        s.guard = D.hp > 0 && guarding(D); // đang giữ đỡ lúc bị tóm: Nộ bị đỡ, mất ít máu
        if (s.guard) { showDmg(D, 2.5, '🛡️ ĐỠ!', 'lv'); sndAt(D, 'fBlock'); }
        D.flat = false; D.roll = null; D.invulT = 0;
        s.stage = 'combo'; s.t = 0; s.hit = -1;
        D.state = 'hit'; D.t = 0; D.atk = null; D.buffer = null; D.y = s.kind === 'air' && !s.guard ? 0.6 : 0; D.vy = 0; D.launched = false; D.roped = false; D.ropeV = 0;
        A.u = Math.max(-LIM, Math.min(LIM, D.u - A.face * SUPER_GAP)); A.v = D.v; A.y = s.kind === 'air' ? 0.6 : 0;
        superBanner(true, A, true);
        cam.focus((A.u + D.u) / 2, s.kind === 'air' ? 1.9 : 2.4, s.kind === 'air' ? 1.8 : 0.75, D.v); // trên không: lùi zoom và nâng tâm để thấy cả hai người đang bay
      }
    } else if (s.stage === 'combo') {
      const HITS = superHits();
      const nx = HITS[s.hit + 1]; if (nx?.ay != null) { A.y += (nx.ay - A.y) * Math.min(1, dt * 10); A.vy = 0; cam.focus((A.u + D.u) / 2, 2.0, 0.75 + 0.45 * A.y, D.v); } // thang trời: bước lên bậc kế
      for (let i = s.hit + 1; i < HITS.length; i++) if (s.t >= HITS[i].at + 0.08) { s.hit = i; superHit(i); } else break;
      if (HITS[s.hit]?.drop) A.y = Math.max(0.4, A.y - 16 * dt); // thang trời: bổ gót từ đỉnh rơi xuống
      const cur = HITS[s.hit];
      if (cur?.mill && !s.guard) { // cối xay: đối thủ quay một vòng dọc quanh Judo (qua đầu ra sau rồi về trước mặt) trong 0,42 s
        const k = Math.max(0, Math.min(1, (s.t - cur.at - 0.08) / 0.42)), ph = 2 * Math.PI * k;
        D.u = clampU(A.u + A.face * SUPER_GAP * Math.cos(ph)); D.y = 1.1 * Math.sin(ph / 2); D.launched = k < 1; D.thrown = k < 1; D.t = 0.88 * k;
        if (k >= 1) D.state = 'hit';
      }
      if (cur?.slide === 'rope' && !s.guard) D.u += (A.face * (LIM - 0.25) - D.u) * Math.min(1, dt * 10); // song phi cước: trượt văng ra dây
      if (cur?.slide === 'back' && !s.guard) D.u += (A.u + A.face * SUPER_GAP - D.u) * Math.min(1, dt * 9); // dây bật đối thủ ngược lại
      if (s.t >= HITS[HITS.length - 1].at + (HITS[HITS.length - 1].drop ? 0.3 : 0.14)) endSuper();
    } else if (s.t >= 0.4) endSuper();
  }
  // ---- Sóng chưởng Vịnh Xuân (Nộ): bay trong thời gian chạy, xét chạm mỗi bước ----
  function launchWave() {
    const { A, D } = sup; sup = null;
    superBanner(false); cam.unfocus();
    A.state = 'atk'; A.atk = WC_WAVE_REC; A.t = 0; A.hitDone = true; A.buffer = null; A.nextChain = null; A.lastAt = A.clock;
    A.y = 0; A.vy = 0; A.roped = false; A.ropeV = 0; A.airUsed = false; // tung ngay lúc vừa bật nhảy (Nộ mặt đất khi y ≤ 0,3): đứng xuống sàn thu chưởng, không bay tiếp
    const u0 = clampU(A.u + A.face * 0.5);
    wave = { A, D, u0, u: u0, v: A.v, dir: A.face, t: 0 };
    shock(A, '#2dd4bf'); burst(W(u0, 1.15, A.v), 12, 1.1, '#5eead4'); flash('super'); cam.shake(0.9); sndAt(A, 'fHit', 1, 1);
    showDmg(A, 2.6, '掌 CHƯỞNG PHONG!', 'chain');
  }
  function breakWave() { // sóng tan (Nộ đối thủ phá / hết tầm): không ai mất máu
    burst(W(wave.u, 1.15, wave.v), 10, 0.9, '#99f6e4'); shock({ u: wave.u, v: wave.v }, '#5eead4');
    wave = null;
  }
  function stepWave(dt) {
    const w = wave, { A, D } = w;
    w.t += dt; w.u += w.dir * WAVE_V * dt;
    if (Math.abs(w.u - w.u0) >= WAVE_RANGE || Math.abs(w.u) > LIM + 0.4) { count('wave.miss'); breakWave(); return; }
    const dx = (D.u - w.u) * w.dir;
    if (dx > 0.35 || dx < -0.35 - WAVE_V * dt || Math.abs(D.v - w.v) > 0.6) return; // xét cả đoạn sóng vừa bay trong bước này (khung hình thấp không bay xuyên người)
    if (D.y > WAVE_JUMP || D.invulT > 0 || !['idle', 'walk', 'crouch', 'block', 'atk', 'hit', 'jump', 'dizzy', 'cast', 'guardbreak'].includes(D.state)) return; // nhảy qua / lướt xuyên / đang nằm: sóng bay qua
    wave = null;
    const hy = D.low ? 0.8 : 1.15;
    if (D.state === 'block' && D.y <= 0.05) { // đỡ được (đứng hoặc thấp): mất ít, bị đẩy lùi
      D.hp = Math.max(0, D.hp - WAVE_BLK); D.t = -0.3; D.kbT = 0.35; D.kbV = (w.dir * WAVE_PUSH) / 0.35;
      count('wave.blk'); count('wave.dmg', WAVE_BLK);
      showDmg(D, 2.2, `−${WAVE_BLK}`, 'blk'); sndAt(D, 'fBlock'); shock(D, '#5eead4'); burst(W(D.u - w.dir * 0.3, hy, D.v + 0.2), 8, 1.0, '#99f6e4'); cam.shake(0.8);
      if (D.hp <= 0 && phase === 'fight') endRound(A === P ? 0 : 1, 'ko', 'super');
      return;
    }
    D.hp = Math.max(0, D.hp - WAVE_DMG); count('wave.hit'); count('wave.dmg', WAVE_DMG); if (A === ME()) discover(A.style, 'I');
    if (D.state === 'cast') { D.cast = null; cam.unfocus(); } // kỹ năng đang tung bị huỷ: trả camera
    D.atk = null; D.buffer = null; D.y = 0; D.vy = 0; D.launched = false; D.thrown = false; D.roped = false; D.ropeV = 0; D.kbT = 0; D.low = false; D.hitKind = 'body';
    sparkAt(W(D.u - w.dir * 0.3, hy, D.v + 0.3), 1.4, 0.16); burst(W(D.u, hy, D.v + 0.2), 14, 1.4, '#5eead4'); shock(D, '#2dd4bf'); flash('hit'); cam.shake(1.6); sndAt(D, 'fHit', 1, 1);
    showDmg(D, 2.2, `−${WAVE_DMG}`, 'big');
    if (D.hp <= 0) { D.state = 'down'; D.t = 0; D.kbT = 0.6; D.kbV = (w.dir * 2.4) / 0.6; if (phase === 'fight') endRound(A === P ? 0 : 1, 'ko', 'super'); return; }
    D.state = 'hit'; D.t = 0;
    if (A.state === 'atk' && A.atk === WC_WAVE_REC) { // đối thủ khựng trong sóng: Vịnh Xuân lướt tới đánh tiếp (cảnh Nộ, đóng băng)
      A.face = Math.sign(D.u - A.u) || A.face; A.state = 'super'; A.t = 0; A.atk = null;
      sup = { A, D, stage: 'rush', t: 0, hit: -1, kind: 'ground', wave: 2, botTried: true };
      superBanner(true, A, true); cam.focus((A.u + D.u) / 2, 1.5, 0.6, D.v);
    } else { D.kbT = 0.4; D.kbV = (w.dir * 1.2) / 0.4; } // người tung đã bị đánh trúng: sóng chỉ đẩy lùi
  }
  // Bóng phân thân Vịnh Xuân R: 3 bản sao nhân vật (clone, vật liệu xanh ngọc trong suốt), mỗi khung chép tư thế từng khớp của bản thật,
  // đặt trước / sau / trên đối thủ; hiện khi đang giữ người (suy từ cast nên khách cũng vẽ), tan sau 0,9 s.
  let ghosts = null, skClone = null; // skClone: SkeletonUtils.clone nạp khi cần (false = nạp lỗi → Vịnh Xuân R không có bóng, võ đài vẫn chạy)
  function loadSkel() { if (skClone === null) { skClone = undefined; import('three/addons/utils/SkeletonUtils.js').then((m) => { skClone = m.clone; }, () => { skClone = false; }); } }
  function dropGhosts() { // bỏ bóng: gỡ khỏi cảnh và giải phóng vật liệu / xương đã clone
    if (!ghosts) return;
    for (const g of ghosts.list) { scene.remove(g.g); g.g.traverse((o) => { if (o.isSkinnedMesh) o.skeleton?.dispose?.(); }); }
    ghosts.mat?.dispose(); ghosts = null;
  }
  function ghostFx() {
    const F = fighters.find((X) => X.state === 'cast' && X.cast?.id === 'chain' && X.cast.g0 != null), c = F?.cast, tau = c ? c.t - c.g0 : 9;
    if (!F || tau > 0.9) { if (ghosts) for (const g of ghosts.list) g.g.visible = false; return; }
    const ch = chOf(F); if (!ch?.root?.traverse) return;
    if (!skClone) { loadSkel(); return; } // chưa nạp xong / nạp lỗi: không vẽ bóng
    if (!ghosts || ghosts.ch !== ch) {
      dropGhosts();
      const mat = new THREE.MeshBasicMaterial({ color: '#2dd4bf', transparent: true, opacity: 0.45, depthWrite: false });
      const src = [], ud = []; ch.root.traverse((o) => { src.push(o); ud.push(o.userData); o.userData = {}; }); // userData của nhân vật thành viên có tham chiếu vòng (hit.userData.member): clone (JSON) sẽ ném lỗi
      try {
        ghosts = { ch, src, mat, list: [0, 1, 2].map(() => { const g = skClone(ch.root), dst = []; g.traverse((o) => { dst.push(o); o.matrixAutoUpdate = true; const m0 = Array.isArray(o.material) ? o.material[0] : o.material; if (o.isMesh && m0 && m0.visible !== false && m0.colorWrite !== false && !(m0.transparent && m0.opacity < 0.3)) o.material = mat; else if (o.isMesh || o.isCSS2DObject || o.isSprite || o.isLight || o.isLine || o.isPoints) o.visible = false; }); /* chỉ tô lại phần thân nhìn thấy được (bỏ khối chọn / va chạm trong suốt) */ g.visible = false; scene.add(g); return { g, dst }; }) };
      } catch (err) { console.warn('ghostFx', err); mat.dispose(); ghosts = { ch, src, mat: null, list: [] }; } // lỗi: không thử lại mỗi khung
      finally { src.forEach((o, i) => { o.userData = ud[i]; }); }
    }
    if (!ghosts.list.length) return;
    const O = other(F), fade = Math.min(1, tau / 0.1) * Math.min(1, (0.9 - tau) / 0.1);
    ghosts.mat.opacity = 0.45 * fade;
    const POS = [[-0.8, 0, 1], [0.8, 0, -1], [-0.15, 1.7, 1]]; // [lệch u theo hướng mặt, độ cao, hướng mặt]
    ghosts.list.forEach((g, n) => {
      const { dst } = g, src = ghosts.src;
      if (dst.length !== src.length) return;
      for (let i = 1; i < src.length; i++) { dst[i].position.copy(src[i].position); dst[i].quaternion.copy(src[i].quaternion); dst[i].scale.copy(src[i].scale); }
      const [du, y, f] = POS[n], face = F.face * f;
      g.g.position.copy(W(O.u + du * F.face, y, O.v)); g.g.rotation.set(0, face > 0 ? Math.PI / 2 : -Math.PI / 2, 0); g.g.visible = tau >= 0.03;
    });
  }
  // Vết nứt sàn (Taekwondo R, ...): các vệt tối toả tia quanh điểm chạm, mờ dần 2,5 s; khách vẽ theo sự kiện 'ck'.
  let crackObj = null, crackT = 0;
  function crackAt(u, v) {
    rec(['ck', u, v]);
    if (!crackObj) {
      crackObj = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: '#0b1020', transparent: true, opacity: 0.85, depthWrite: false });
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + (i % 3) * 0.2, len = 0.6 + (i % 4) * 0.25; const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.012, 0.045 + (i % 2) * 0.03), mat); m.position.set(Math.cos(a) * len / 2, 0, Math.sin(a) * len / 2); m.rotation.y = -a; crackObj.add(m); }
      crackObj.visible = false; scene.add(crackObj);
    }
    crackObj.position.copy(W(u, 0.015, v)); crackObj.visible = true; crackT = 2.5; crackObj.children[0].material.opacity = 0.85;
  }
  function stepCrack(dt) { if (crackT <= 0 || !crackObj) return; crackT -= dt; crackObj.children[0].material.opacity = 0.85 * Math.min(1, crackT / 0.8); if (crackT <= 0) crackObj.visible = false; }
  // Lốc xoáy Taekwondo R: các vòng xanh lam xếp chồng xoay quanh người tung khi lốc đang hút / đang giữ người (suy từ cast nên khách cũng vẽ).
  let vortexObj = null;
  function vortexFx(dt) {
    const F = fighters.find((X) => X.state === 'cast' && X.cast?.id === 'tk540'), c = F?.cast;
    const on = c && ((c.g0 == null && c.miss == null && c.t >= 0.25) || (c.g0 != null && !c.done));
    if (!on) { if (vortexObj) vortexObj.visible = false; return; }
    if (!vortexObj) {
      vortexObj = new THREE.Group();
      for (let i = 0; i < 7; i++) { const r = 0.45 + i * 0.16; const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.035, 6, 24), new THREE.MeshBasicMaterial({ color: i % 2 ? '#93c5fd' : '#3b82f6', transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending })); m.rotation.x = Math.PI / 2; m.position.y = 0.2 + i * 0.5; vortexObj.add(m); }
      vortexObj.visible = false; scene.add(vortexObj);
    }
    const O = other(F), mu = c.g0 != null ? (F.u + O.u) / 2 : F.u;
    vortexObj.visible = true; vortexObj.position.copy(W(mu, 0, F.v));
    vortexObj.rotation.y += (dt || 0.016) * 9; vortexObj.children.forEach((m, i) => { m.rotation.z = Math.sin(c.t * 6 + i) * 0.25; m.scale.setScalar(1 + 0.08 * Math.sin(c.t * 10 + i * 1.3)); });
    if (Math.random() < 0.6) { const f = trickleFire(); if (f) { const a = Math.random() * Math.PI * 2, h = Math.random() * 3.4; f.visible = true; f.position.copy(W(mu + Math.cos(a) * (0.4 + h * 0.3), h, F.v + Math.sin(a) * 0.4)); f.material.color.set('#93c5fd'); f.material.opacity = 0.7; fx.push({ obj: f, t: 0, life: 0.3, vx: -Math.sin(a) * 3, vy: 1.6, vz: Math.cos(a) * 1.5, s0: 0.3, s1: 0.05 }); } }
  }
  // Hình sóng chưởng (nửa vòng xanh ngọc + chữ 掌) và bóng mộc nhân sau lưng Vịnh Xuân lúc gồng; host và khách cùng vẽ từ `wave` / `sup`.
  let waveObj = null, dummyObj = null;
  function mkWaveFx() {
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    waveObj = new THREE.Group();
    const arc = (r, tube, color, op, x) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 28, Math.PI), new THREE.MeshBasicMaterial({ color, opacity: op, ...add })); m.rotation.z = -Math.PI / 2; m.position.x = x; m.userData.op = op; waveObj.add(m); return m; };
    arc(0.62, 0.1, '#2dd4bf', 0.9, 0); arc(0.46, 0.06, '#99f6e4', 0.8, -0.16); arc(0.3, 0.04, '#ccfbf1', 0.6, -0.3);
    try { // chữ 掌 (canvas; môi trường không có DOM thì bỏ chữ)
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const g = cv.getContext('2d'); g.font = 'bold 96px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 8; g.strokeStyle = '#0f766e'; g.strokeText('掌', 64, 68); g.fillStyle = '#ecfeff'; g.fillText('掌', 64, 68);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
      sp.scale.setScalar(0.55); sp.position.x = -0.12; sp.userData.op = 1; waveObj.add(sp);
    } catch { /* không có canvas */ }
    waveObj.visible = false; scene.add(waveObj);
    // Mộc nhân: cọc thân, 3 tay gỗ (2 trên chếch, 1 giữa), 1 chân gỗ chếch xuống; bóng mờ xanh ngọc
    dummyObj = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: '#5eead4', opacity: 0.4, ...add });
    const post = (r, h, x, y, z, rx, rz) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 10), mat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); dummyObj.add(m); };
    post(0.17, 1.55, 0, 0.95, 0, 0, 0); post(0.05, 0.5, 0.12, 1.42, 0.2, 1.2, -0.35); post(0.05, 0.5, -0.12, 1.42, 0.2, 1.2, 0.35); post(0.05, 0.45, 0, 1.12, 0.22, 1.45, 0);
    post(0.06, 0.6, 0, 0.42, 0.22, 2.2, 0);
    dummyObj.visible = false; scene.add(dummyObj);
  }
  function waveFx() {
    const showDummy = sup?.wave === 1 && sup.stage === 'flash' && sup.A;
    if (!wave && !showDummy) { if (waveObj) waveObj.visible = dummyObj.visible = false; return; }
    if (!waveObj) mkWaveFx();
    waveObj.visible = !!wave;
    if (wave) {
      const k = Math.min(1, wave.t / 0.12), fade = 1 - Math.max(0, (Math.abs(wave.u - wave.u0) - WAVE_RANGE + 0.6) / 0.6);
      waveObj.position.copy(W(wave.u, 1.15, wave.v + 0.1)); waveObj.scale.set(wave.dir * (0.5 + 0.5 * k), 0.5 + 0.5 * k + 0.06 * Math.sin(wave.t * 40), 1);
      for (const m of waveObj.children) if (m.material) m.material.opacity = (m.userData.op ?? 1) * Math.max(0, fade); // giữ độ đậm nhạt từng lớp
      if (Math.random() < 0.5) { const f = trickleFire(); if (f) { f.visible = true; f.position.copy(W(wave.u - wave.dir * 0.3, 0.7 + Math.random() * 0.9, wave.v + 0.1)); f.material.color.set('#5eead4'); f.material.opacity = 0.7; fx.push({ obj: f, t: 0, life: 0.25, vx: -wave.dir * 1.5, vy: 0.3, vz: 0, s0: 0.35, s1: 0.05 }); } }
    }
    dummyObj.visible = !!showDummy;
    if (showDummy) {
      const A = sup.A, k = Math.min(1, sup.t / 0.2);
      dummyObj.position.copy(W(A.u - A.face * 0.8, A.y, A.v - 0.2)); dummyObj.rotation.y = A.face > 0 ? Math.PI / 2 : -Math.PI / 2; dummyObj.scale.setScalar(0.85 + 0.15 * k);
      dummyObj.children[0].material.opacity = 0.42 * k;
    }
  }
  // Lửa bốc quanh người đang tung chiêu Nộ, vệt lửa khi lướt.
  function superFx(F) {
    if (!sup || (sup.A !== F && !(sup.stage === 'clash' && sup.D === F))) return;
    for (let i = 0; i < 2; i++) {
      const f = trickleFire(); if (!f) return;
      const a = Math.random() * Math.PI * 2;
      f.visible = true; f.position.copy(W(F.u + Math.cos(a) * 0.45, 0.2 + Math.random() * 1.3 + F.y, F.v + Math.sin(a) * 0.3)); f.material.color.set(F.isBot ? '#c4b5fd' : '#ffb347'); f.material.opacity = 0.85;
      fx.push({ obj: f, t: 0, life: 0.35, vx: 0, vy: 2.4, vz: 0, s0: 0.45, s1: 0.05 });
    }
  }
  function sparkAt(pos, sc, t) { rec(['sp', pos.x, pos.y, pos.z, sc, t]); spark.position.copy(pos); spark.scale.setScalar(sc); spark.visible = true; sparkT = t; } // tia lửa lúc trúng đòn
  function clearFx() { for (const e of fx) e.obj.visible = false; fx.length = 0; for (const o of shields.values()) o.a.visible = o.c.visible = false; for (const d of shards) { d.t = 0; d.s.visible = false; } ropeAt[-1] = ropeAt[1] = -9; if (ropes) for (const r of [...ropes[-1], ...ropes[1], ...ropes.back]) r.o.position.copy(r.base); }
  // ---- Khiên đỡ (chỉ hình + tiếng): vòng cung xanh mờ trước người lúc đỡ, đậm theo thanh thủ, < 30 % thì nứt nhấp nháy
  // vỡ thủ thì vỡ 6 mảnh văng 0,4 s + tiếng kính. Mọi máy (đấu máy / host / khách / khán giả) tự suy từ state + gd, không có tin mới.
  const shields = new Map(), shards = []; let shTex = null;
  function shieldTex(crack) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
    g.beginPath(); g.ellipse(4, 64, 52, 60, 0, -Math.PI / 2, Math.PI / 2);
    if (crack) { g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); for (const p of [[46, 14, 34, 46, 50, 62, 36, 100], [34, 46, 22, 58], [50, 62, 58, 84]]) { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); } g.stroke(); }
    else { g.fillStyle = 'rgba(103,232,249,0.42)'; g.fill(); g.strokeStyle = '#67e8f9'; g.lineWidth = 12; g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.stroke(); } // xanh ngọc sáng: nổi trên sàn đài xanh dương lẫn võ phục trắng
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  // ---- Dây đài võng (chỉ hình): người bị đánh văng chạm dây → 3 dây bên đó võng ra (lò xo tắt dần 0,5 s), người bật lại 0,3 m
  // (chỉ vị trí vẽ, vị trí logic vẫn kẹp ở mép). Mọi máy tự suy từ vị trí / trạng thái.
  let ropes = null; const ropeAt = { '-1': -9, 1: -9 };
  function findRopes() {
    ropes = { '-1': [], 1: [], back: [] }; // hai bên trái / phải (người văng vào) + dây phía sau (camera đài nhìn thấy rõ nhất)
    anchor.updateMatrixWorld?.(true);
    const qi = anchor.getWorldQuaternion?.(new THREE.Quaternion()).invert();
    anchor.traverse?.((o) => { const p = o.geometry?.parameters; if (!o.isMesh || o.geometry.type !== 'CylinderGeometry' || p?.radiusTop !== 0.025 || p.height < 5) return; const w = o.getWorldPosition(new THREE.Vector3()), du = w.x - anchor.position.x, dz = w.z - anchor.position.z; if (Math.abs(du) > LIM - 0.2) ropes[du > 0 ? 1 : -1].push({ o, base: o.position.clone(), dir: new THREE.Vector3(du > 0 ? 1 : -1, 0, 0).applyQuaternion(qi) }); else if (dz < -(LIM - 0.2)) ropes.back.push({ o, base: o.position.clone(), dir: new THREE.Vector3(0, -0.8, 0) }); });
  }
  function ropeFx() {
    if (!ropes) findRopes();
    const now = performance.now() / 1000;
    for (const F of fighters) {
      const side = Math.sign(F.u) || 1, at = Math.abs(F.u) >= LIM - 0.03, flying = F.launched || F.thrown || ['hit', 'ko', 'down'].includes(F.state);
      if (at && flying && F.ropePrev != null && Math.abs(F.ropePrev) < LIM - 0.03 && now - ropeAt[side] > 0.3 && game.active) { ropeAt[side] = now; F.ropeVisAt = now; }
      F.ropePrev = F.u;
    }
    let dm = 0;
    for (const side of [-1, 1]) { const k = (now - ropeAt[side]) / ROPE_SAG_S, d = k >= 0 && k < 1 ? ROPE_SAG * Math.exp(-3 * k) * Math.sin(3 * Math.PI * k) : 0; if (Math.abs(d) > Math.abs(dm)) dm = d; for (const r of ropes[side]) r.o.position.copy(r.base).addScaledVector(r.dir, d); }
    for (const r of ropes.back) r.o.position.copy(r.base).addScaledVector(r.dir, dm); // dây sau võng xuống theo (0,8 biên độ)
  }
  const shMat = (map, color, add = false) => new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, fog: false, toneMapped: false, ...(add ? { blending: THREE.AdditiveBlending } : {}) }); // khiên: trộn thường (cộng sáng thì mất hút trên võ phục trắng), mảnh vỡ: cộng sáng
  function shieldFx(dt) {
    if (!shTex) shTex = [shieldTex(false), shieldTex(true)];
    const now = performance.now() / 1000;
    for (const F of fighters) {
      let o = shields.get(F);
      if (!o) { o = { a: new THREE.Sprite(shMat(shTex[0], '#ffffff')), c: new THREE.Sprite(shMat(shTex[1], '#ffffff')) }; for (const x of [o.a, o.c]) { x.scale.set(0.6, 1.2, 1); x.visible = false; x.renderOrder = 40; scene.add(x); } shields.set(F, o); }
      const on = F.state === 'block' && phase === 'fight', k = Math.max(0, Math.min(1, (F.gd ?? GD_MAX) / GD_MAX));
      o.a.visible = on; o.c.visible = on && k * GD_MAX < GD_LOW_MG;
      if (on) {
        const p = W(F.u + F.face * 0.42, (F.low ? 0.62 : 1.05) + F.y, F.v + 0.05);
        const lowG = (F.gd ?? GD_MAX) < GD_LOW_MG, sh = lowG ? (F.gd < 4 ? 0.035 : 0.012) * Math.sin(now * 90) : 0; // thiết kế VĐ-5: khiên nứt (< 30 %) rung nhẹ, rung mạnh hơn ~0,5 s trước khi vỡ (thủ < 4)
        p.y += sh; p.z += sh * 0.6;
        for (const x of [o.a, o.c]) { x.position.copy(p); x.material.rotation = F.face > 0 ? 0 : Math.PI; x.scale.y = F.low ? 0.9 : 1.2; }
        o.a.material.opacity = Math.min(1, 0.3 + 0.55 * k + (F.t < 0 ? 0.2 : 0)); // vừa đỡ trúng: loé
        o.c.material.opacity = 0.55 + 0.35 * Math.sin(now * 30);
      }
      if (F.state === 'guardbreak' && o.st !== 'guardbreak') { // vỡ thủ: 6 mảnh
        for (let i = 0; i < 6; i++) { let d = shards.find((x) => !(x.t > 0)); if (!d) { d = { s: new THREE.Sprite(shMat(shTex[0], '#93c5fd', true)) }; scene.add(d.s); shards.push(d); } d.t = 0.4; d.s.visible = true; d.s.position.copy(W(F.u + F.face * 0.42, 0.6 + i * 0.16 + F.y, F.v + 0.05)); d.s.scale.set(0.2, 0.26, 1); d.vx = F.face * (1.5 + Math.random() * 2.5); d.vy = 1 + Math.random() * 2.5 - i * 0.2; d.vr = (Math.random() - 0.5) * 20; }
        if (!simOn) sfx.play('fGlass', 0, 0, Math.max(-1, Math.min(1, F.u / 4.5)));
      }
      o.st = F.state;
    }
    for (const d of shards) if (d.t > 0) { d.t -= dt; d.vy -= 9 * dt; d.s.position.x += d.vx * dt; d.s.position.y += d.vy * dt; d.s.material.rotation += d.vr * dt; d.s.material.opacity = Math.max(0, d.t / 0.4); if (d.t <= 0) d.s.visible = false; }
  }
  // Số sát thương bay lên (CSS2D, pool 6).
  const dmgPool = Array.from({ length: 6 }, () => { const el = document.createElement('div'); el.className = 'fight-dmg'; const wrap = document.createElement('div'); wrap.appendChild(el); const o = new CSS2DObject(wrap); o.visible = false; scene.add(o); return { o, el, t: 0 }; });
  function showDmg(who, y, text, cls = '') {
    const [u, v] = at(who);
    rec(['d', u, v, y, text, cls]);
    const d = dmgPool.find((x) => !x.o.visible) || dmgPool[0];
    d.o.position.copy(W(u, y, v + 0.2)); d.o.visible = true; d.t = 0.8;
    d.el.className = `fight-dmg ${cls}`; d.el.textContent = text;
    d.el.classList.remove('go'); void d.el.offsetWidth; d.el.classList.add('go');
  }
  function stepDmg(dt) { for (const d of dmgPool) if (d.o.visible) { d.t -= dt; if (d.t <= 0) d.o.visible = false; } }
  function flash(cls = '') { rec(['fl', cls]); if (cls === 'ichi') ichiQuiet(); const f = hud?.querySelector('.fight-flash'); if (!f) return; f.className = `fight-flash ${cls}`; void f.offsetWidth; f.classList.add('go'); }

  // ---- Nhãn mời đấu trên đài, kỷ lục trên bảng hiệu ----
  const prompt = document.createElement('button');
  prompt.className = 'pong-prompt';
  prompt.innerHTML = '🥊 Thách đấu <kbd>Space</kbd>';
  prompt.addEventListener('click', () => tryJoin()); // chạm / bấm nhãn: cũng qua bảng chọn chế độ
  const promptWrap = document.createElement('div');
  promptWrap.appendChild(prompt);
  const promptObj = new CSS2DObject(promptWrap);
  promptObj.position.set(0, RING_H + 2.4, 0);
  promptObj.visible = false;
  anchor.add(promptObj);
  const board = document.createElement('div');
  board.className = 'pong-board';
  const boardObj = new CSS2DObject(board);
  boardObj.position.set(0, 5.4, 0);
  sign.add(boardObj);
  // Elo (convex/fight.js): bảng xếp hạng đấu máy / đấu người, thống kê của mình (bậc thang bot đã mở, Elo hai loại).
  let lobbyMode = { how: 'quick', target: null }; /* đấu người: 'create' = tạo phòng chờ người vào, 'quick' = ghép nhanh (target: phòng chờ muốn vào trước) */
  let introMatch = false; // trận đấu máy đang chơi là trận làm quen (trận đầu tiên, không tính Elo)
  let mode = 'bot', stage = 0, botLv = 0, botChallenge = false, stats = null, eloBefore = null, topBot = [], topPvp = [], lobby = null;
  const botName = () => BOT_LADDER[stage]?.name || 'Rocky';
  const onTopBot = (rows) => {
    topBot = rows || [];
    board.innerHTML = topBot.length ? `🥊 Elo đấu máy · mọi thời: <b>${esc(topBot[0].name)}</b> <i>${topBot[0].elo}</i>` : '🥊 Võ đài · leo hạng với máy'; // Bảng Game 30/10: ghi rõ "mọi thời" (Elo không reset theo tuần) cho khỏi nhầm với top tuần
    if (overlay) renderTop();
  };
  const onTopPvp = (rows) => { topPvp = rows || []; if (overlay) renderTop(); };
  // fight:top đọc cả bảng fightStats (tới 40 dòng) và chạy lại ở mọi tab đang theo dõi mỗi khi có người xong một trận, nên chỉ
  // theo dõi khi đứng trong WATCH_RANGE quanh đài hoặc đang ở trong đài, rời ra TOP_LINGER_MS mới bỏ. Ở xa thì bảng hiệu giữ
  // kết quả lần gần nhất (lúc mở app đọc một lần).
  let topSubs = null, topUntil = 0;
  client.query('fight:top', { token, kind: 'bot' }).then((rows) => { if (!topSubs) onTopBot(rows); }).catch(() => {}); // đã theo dõi thì bản theo dõi mới hơn
  function syncTop(want) {
    const now = performance.now();
    if (want) topUntil = now + TOP_LINGER_MS;
    if (now <= topUntil) { if (!topSubs) topSubs = [client.onUpdate('fight:top', { token, kind: 'bot' }, onTopBot), client.onUpdate('fight:top', { token, kind: 'pvp' }, onTopPvp)]; }
    else if (topSubs) { for (const unsub of topSubs) unsub(); topSubs = null; }
  }
  client.onUpdate('fight:me', { token }, (row) => {
    stats = row || null;
    if (phase === 'over' && duel?.role !== 'spec') showOver(); // Elo mới về: vẽ lại dòng Elo ở màn kết quả
    const el = phase === 'pick' && !duel && pickEl?.querySelector('.fp-elo b'); if (el) el.textContent = stats?.botElo ?? BOT_START_ELO; // thống kê về sau khi đã mở màn chọn
  });

  // ---- Vào / ra ----
  function join() {
    if (game.active || !me) return;
    if (poemGate(join)) return; // thơ giờ làm hiện TRƯỚC khi vào, đóng thẻ mới vào
    game.active = true; lastSentU = null;
    lockWalk(true);
    enter(); document.body.classList.add('in-fight'); // ẩn nút ☰ Dự án (bị HUD che)
    loadSamples(); // nạp mẫu âm thanh võ đài (một lần; sau thao tác vào đài nên AudioContext được phép)
    cam.begin();
    openHud();
    addEventListener('keyup', onKeyUp);
    addEventListener('blur', onBlur);
    addEventListener('pointerdown', onPointer); addEventListener('keydown', onPointer, true); inputAt = performance.now(); // keydown capture: gõ chat (main bỏ qua phím trong ô nhập) cũng tính là còn ở máy
    if (duel?.role === 'spec') { phase = 'wait'; showMsg(`👁 Đang vào xem ${esc(duel.opp)} vs ${esc(duel.opp2)}…`, 'round'); overlay?.classList.add('spec'); } // khán giả: không có bàn điều khiển
    else if (duel?.role === 'guest') { phase = 'wait'; showMsg(`Đang vào trận với ${esc(duel.opp)}…`, 'round'); } // khách chờ bản trạng thái đầu tiên của host
    else if (duel?.lobby) { duel.rd = [false, false]; openReady(); } // ghép từ phòng chờ: hai bên bấm Sẵn sàng rồi mới chọn môn võ
    else if (duel) openPick(); // lời thách đấu cũ (bản cũ): chọn môn võ ngay
    else if (mode === 'pvp') openLobby(); // giao lưu: vào phòng chờ trên đài
    else openPick(); // đấu máy: chọn đối thủ trên thang + môn võ, xong mới vào hiệp 1
  }
  function leave() {
    const wasSpec = duel?.role === 'spec';
    if (hintObj) hintObj.visible = false; hintNow = ''; // tắt lời nhắc phá combo / phản đòn
    if (!game.active) return;
    if (phase === 'roundEnd' && (wins[0] >= 2 || wins[1] >= 2) && duel?.role !== 'guest') { phase = 'over'; submit(); } // trận đã phân thắng bại (đang chiếu K.O. cuối): vẫn tính kết quả thật
    const quitLose = !(phase === 'roundEnd' && (wins[0] >= 2 || wins[1] >= 2)) && (!duel ? botLive() : pvpLive()); // tự rời giữa trận (Esc, nút Rời, Về chỗ, đăng xuất, nhận thách đấu khi đang đấu bot) = thua; rớt mạng / đóng tab không đi qua đây
    forfeit(false); // đang đấu người dở trận mà tự rời: báo thua (trận đã phân thắng bại thì báo đúng kết quả)
    forfeitBot();
    submit();
    if (quitLose && submitted) toast('🏳️ Bạn rời giữa trận nên tính thua');
    game.active = false;
    held.clear();
    removeEventListener('keyup', onKeyUp);
    removeEventListener('blur', onBlur);
    removeEventListener('pointerdown', onPointer); removeEventListener('keydown', onPointer, true);
    spark.visible = false; sparkT = 0;
    if (cine) endCine(); cinePending = null; cineEl?.remove(); cineEl = null;
    sup = null; wave = null; botWait = 0; waveFx(); if (crackObj) { crackObj.visible = false; crackT = 0; } if (vortexObj) vortexObj.visible = false; dropGhosts(); newEl?.remove(); newEl = null; tipEl?.remove(); tipEl = null; newQ.length = 0; newT = tipT = 0; /* rời đài: dọn toast khám phá / lời nhắc */ cam.unfocus();
    for (const F of fighters) { const r = chOf(F)?.root?.rotation; if (r) { r.z = 0; r.order = 'XYZ'; } F.flipOn = false; F.cinePose = null; } // rời đài giữa lúc lộn (Vovinam R): trả góc xoay trước khi nhân vật về văn phòng
    hud?.remove(); overlay?.remove(); superEl?.remove(); pickEl?.remove(); pickEl = null;
    hud = overlay = msgEl = superEl = null;
    phase = 'idle'; lobby = null; bot.ch.root.visible = true; musicWant = false; FIGHT_TRACKS.forEach((x) => music.stop(x)); trackRound = 0; hush(); clearTimeout(sndOverT); sndPh = ''; // rời đài: tắt nhạc, ngưng người dẫn
    if (duel) { for (const F of fighters) { const o = limbFire.get(chOf(F)); if (o) { o.fist.visible = o.foot.visible = false; } } endDuel(); } // tắt lửa tay chân trên nhân vật đối thủ trước khi trả họ về văn phòng
    B.style = 'kb'; resetFighter(B, 2.6); B.pose = 'stance'; idleBot(); resetFighter(P, -2.6); // Rocky về thế thủ thường (không giữ môn của bậc vừa đấu) // vào lại không mang trạng thái cũ (choáng, lửa)
    for (const s of stars.values()) s.visible = false;
    for (const F of fighters) F.cast = null;
    clearFx(); for (const F of fighters) { const o = limbFire.get(chOf(F)); if (o) { o.fist.visible = o.foot.visible = false; } }
    lockWalk(false);
    roomBeat(); // rời đài: báo phòng của mình đã đóng (khán giả, bảng phòng biết ngay)
    exit(wasSpec); document.body.classList.remove('in-fight'); // khán giả: đứng nguyên chỗ
    cam.end(); // sau exit(): nhân vật đã xuống chân bậc, camera trả về nhìn đúng chỗ đứng mới
  }
  function overMsg(won, a, b) { // màn kết quả trận + nút Đấu lại / Rời đài (host và khách tự vẽ theo phía mình)
    const btns = '<div class="fm-btns"><button data-act="again">🔁 Đấu lại <kbd>Enter</kbd></button><button data-act="leave">🚪 Rời đài <kbd>Esc</kbd></button></div>';
    if (!showMsg(`${won ? 'BẠN THẮNG' : 'BẠN THUA'} ${a}–${b}${eloLine()}${btns}`, won ? 'win' : 'lose')) return;
    msgEl?.querySelector('[data-act="again"]')?.addEventListener('click', (e) => { e.currentTarget.blur(); rematch(); });
    msgEl?.querySelector('[data-act="leave"]')?.addEventListener('click', () => leave());
  }
  function onKeyUp(e) {
    if (e.key === 'Meta' || e.key === 'Alt') held.clear(); else held.delete(e.code); // macOS: nhả Cmd/Option thì thả hết (keyup phím khác không tới)
  }
  function onBlur() { held.clear(); }
  // Bỏ quên tab ở phòng chờ / Sẵn sàng / màn kết quả (không phím, không chuột AFK_MS): tự rời đài cho khỏi tốn tin relay mãi.
  let inputAt = 0, afkPh = '';
  const onPointer = () => { inputAt = performance.now(); };
  function afkCheck() {
    if (phase !== afkPh) { afkPh = phase; inputAt = Math.max(inputAt, performance.now()); return false; } // sang màn mới (vừa ghép, vừa hết trận): đếm lại từ đầu
    if (!game.active || !['lobby', 'ready', 'over'].includes(phase) || performance.now() - inputAt < AFK_MS) return false;
    leave(); toast('⏸ Đã rời võ đài vì lâu không thao tác'); return true;
  }

  function resetFighter(F, u) {
    Object.assign(F, { skill: F.skill, u, v: 0, crouchHeld: false, low: false, slowT: 0, kneelT: 0, yaw: u < 0 ? Math.PI / 2 : -Math.PI / 2, y: 0, vy: 0, face: u < 0 ? 1 : -1, hp: HP_MAX, state: 'idle', t: 0, atk: null, hitDone: false, buffer: null, dir: 0, kbV: 0, kbT: 0, combo: 0, comboT: 0, blockHeld: false, invulT: 0, launched: false, hopped: false, cd: {}, cdMax: {}, stun: 0, stunIdle: 9, dizzyImm: 0, skillCd: 0, cast: null, chainStr: '', nextChain: null, lastHitOk: false, roped: false, ropeV: 0, airUsed: false, fell: false, clock: 0, lastKey: null, lastAt: -9, hitKind: 'head', otg: 0, roll: null, rollTried: false, thrown: false, flat: false, rest: 0, dashCd: {}, dash: null, taunt: 0, tauntNext: false, gd: GD_MAX, holdT: 0, swT: 0, gbT: 0, gdLvl: null, gdLvlAt: -9, blkLast: -9, cbo: null, wcSeq: '', wcAt: -9, wcTry: -9, crouchAt: -9, hiJump: false, pinT: 0, pinN: 0, pinBy: null });
  }
  function startRound() {
    if (cine) endCine(); cinePending = null;
    round++;
    resetFighter(P, -2.6); resetFighter(B, 2.6); P.cinePose = B.cinePose = null; for (const F of fighters) { F.cwUntil = null; F.counterPre = -9; F.counterQ = false; } /* đồng hồ riêng về 0: bỏ cửa sổ phản đòn cũ */ cam.filter?.(''); // hết giờ giữa lúc Karate R làm tối màn
    if (round === 1) { P.meter = 0; B.meter = 0; }
    timer = ROUND_S; hitstop = 0; slowT = 0; ichiT = 0; ichiK = null;
    if (sup) { sup = null; superBanner(false); }
    cam.unfocus(); // hết giờ giữa chiêu có cận cảnh (Judo R): không mang zoom sang hiệp sau
    wave = null;
    if (P.style === 'wc' || B.style === 'wc') loadSkel(); // nạp sẵn SkeletonUtils cho bóng phân thân Vịnh Xuân R
    clearFx();
    phase = 'intro'; phaseT = 0;
    for (const st of [brainB, brainP]) Object.assign(st, { timer: 0.6, blockT: 0, crouchT: 0, moveT: 0, castSeen: null, waveSeen: null, tkDash: null });
    renderHud(true);
  }

  // ---- HUD ----
  function openHud() {
    for (const k of Object.keys(hudCache)) delete hudCache[k]; // HUD mới: vẽ lại mọi thanh (kể cả khi giá trị trùng trận trước)
    shownMsg = '';
    hud = document.createElement('div');
    hud.className = 'fight-hud';
    hud.innerHTML = `
      <div class="fh-side l"><div class="fh-name">${esc(nameOf(P))} <span class="fh-skill"></span></div><div class="fh-hp"><i></i><b></b></div><div class="fh-meter"><b></b></div><div class="fh-stun"><b></b></div><div class="fh-gd"><b></b></div><div class="fh-lbl"><i>Nộ</i><i>Khí</i><i>Khiên</i></div><div class="fh-pips"><span></span><span></span></div></div>
      <div class="fh-mid"><div class="fh-timer">${ROUND_S}</div><div class="fh-wc"></div></div>
      <div class="fh-side r"><div class="fh-name"><span class="fh-skill"></span> ${duel ? `⚔️ ${esc(nameOf(B))}` : `🤖 ${esc(botName())}`}</div><div class="fh-hp"><i></i><b></b></div><div class="fh-meter"><b></b></div><div class="fh-stun"><b></b></div><div class="fh-gd"><b></b></div><div class="fh-lbl"><i>Nộ</i><i>Khí</i><i>Khiên</i></div><div class="fh-pips"><span></span><span></span></div></div>
      <div class="fh-combo l"></div><div class="fh-combo r"></div>
      <div class="fight-msg"></div><div class="fight-flash"></div>`;
    document.body.appendChild(hud);
    msgEl = hud.querySelector('.fight-msg');
    superEl = document.createElement('div');
    superEl.className = 'fight-super';
    superEl.innerHTML = `<div class="fs-dim"></div><div class="fs-card"><small></small><b>${SUPER_NAME}</b></div>`;
    document.body.appendChild(superEl);
    // Bàn điều khiển kiểu máy điện tử thẻ: cần gạt bên trái (A/D đi, W/S lên xuống hàng), khối giữa NHẢY / ĐỠ / R, lưới phải Y U I / H J (ô thứ 3 trống).
    // Bấm chuột / chạm vào nút cũng ra đòn; phím bấm thì nút sáng lên.
    overlay = document.createElement('div');
    overlay.className = 'fight-panel panel';
    const btn = (k, key, label, cls) => `<button class="pad-btn ${cls}" data-k="${k}" title="${label} (phím ${key})"><b>${key}</b><span>${label}</span>${['hook', 'hkick', 'special', 'jab', 'kick'].includes(k) ? '<small></small>' : ''}</button>`;
    overlay.innerHTML = `
      <div class="pong-head"><span class="pong-names">🥊 Võ đài · ${duel?.role === 'spec' ? `👁 xem ${esc(duel.opp)} vs ${esc(duel.opp2)}` : duel ? `đấu với ${esc(duel.opp)}` : 'đấu với bot'}</span><span class="fight-top"></span><button class="ghost spl-sound fight-snd${sfx.on ? '' : ' off'}" data-snd title="Bật/tắt tiếng đòn đánh, chuông, K.O. (dùng chung với tiếng game khác)">🔊</button><button class="ghost spl-sound fight-snd${music.enabled ? '' : ' off'}" data-mus title="Bật/tắt nhạc nền khi đấu">🎵</button><button class="ghost fight-leave">Rời (Esc)</button></div>
      <div class="fight-pad">
        <div class="pad-joy"><div class="joy-base"><div class="joy-stick"><div class="joy-ball"></div></div></div></div>
        <div class="pad-mid">${btn('jump', '␣', 'Nhảy', 'c-white')}${btn('block', '⇧', 'Đỡ', 'c-white')}${btn('skill', 'R', 'Kỹ năng', 'c-teal')}</div>
        <div class="pad-grid">
          ${btn('hook', 'Y', 'Đấm xoáy', 'c-yellow')}${btn('hkick', 'U', 'Đá santo', 'c-orange')}${btn('special', 'I', 'Nộ', 'c-purple')}
          ${btn('jab', 'H', 'Đấm', 'c-red')}${btn('kick', 'J', 'Đá', 'c-green')}<span class="pad-gap" aria-hidden="true"></span>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    overlay.querySelector('.fight-leave').addEventListener('click', leave);
    overlay.querySelector('[data-snd]').addEventListener('click', (e) => { e.currentTarget.blur(); e.currentTarget.classList.toggle('off', !sfx.toggle()); });
    overlay.querySelector('[data-mus]').addEventListener('click', (e) => { e.currentTarget.blur(); e.currentTarget.classList.toggle('off', !music.toggle()); }); // tắt thì audioTick không bật lại
    for (const b of overlay.querySelectorAll('.pad-btn')) {
      const k = b.dataset.k;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (e.button > 0) return; if (k === 'block') held.add('ShiftLeft'); input(k); }); // chỉ nút trái / chạm
      const up = () => { if (k === 'block') held.delete('ShiftLeft'); };
      b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    // Cần gạt: chạm / kéo chuột trong vùng cần gạt = giữ hướng (đi ngang A/D, lên xuống W/S, đi chéo được); vùng chết 18 % bán kính.
    const joy = overlay.querySelector('.pad-joy'), base = joy.querySelector('.joy-base');
    let joyId = null;
    const JOY = ['JoyL', 'JoyR', 'JoyU', 'JoyD'];
    const joySet = (e) => {
      const r = base.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), dz = r.width * 0.18;
      [dx < -dz, dx > dz, dy < -dz, dy > dz].forEach((on, i) => { if (on && !held.has(JOY[i]) && phase === 'fight') { if (i < 2) dirTap('LR'[i]); else if (i === 2) input('jump'); } on ? held.add(JOY[i]) : held.delete(JOY[i]); }); // gạt ngang 2 lần: lướt; gạt lên: nhảy; giữ gạt xuống: cúi
    };
    const joyOff = (e) => { if (e.pointerId !== joyId) return; joyId = null; for (const c of JOY) held.delete(c); };
    joy.addEventListener('pointerdown', (e) => { if (e.button > 0) return; e.preventDefault(); joyId = e.pointerId; try { joy.setPointerCapture(e.pointerId); } catch { /* không bắt được thì vẫn chạy khi còn trong vùng */ } joySet(e); });
    joy.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joySet(e); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) joy.addEventListener(ev, joyOff);
    joy.addEventListener('contextmenu', (e) => e.preventDefault());
    renderTop();
  }
  // Nút sáng theo phím đang giữ / vừa bấm; cần gạt nghiêng theo hướng đi, nhấc lên khi nhảy.
  const padFlash = {};
  function renderPad() {
    if (!overlay) return;
    const M = ME();
    const t = performance.now();
    for (const b of overlay.querySelectorAll('.pad-btn')) {
      const k = b.dataset.k; if (b.dataset.sub != null && b.dataset.sub !== M.style && k !== 'skill') delete b.dataset.sub; // đổi môn: vẽ lại nhãn phụ
      const on = k === 'block' ? KEYS.block.some((c) => held.has(c)) : (padFlash[k] ?? 0) > t;
      if (b.classList.contains('down') !== on) b.classList.toggle('down', on);
      // Nút xám khi bấm chưa ra gì: R chưa đầy nộ / đang hồi; I thiếu 2 đoạn nộ; Y / U đang hồi chiêu. R dùng được thì phát sáng.
      const mvk = MOVES[k], fightOn = phase === 'fight';
      const off = k === 'skill' ? !M.skill || M.skillCd > 0 || M.meter < SKILL_COST - 1e-6 || !fightOn
        : k === 'special' ? M.meter < SUPER_COST - 1e-6 || !fightOn
        : mvk?.cd ? (M.cd[k] || 0) > 0 || !fightOn : false;
      if (b.classList.contains('off') !== off) b.classList.toggle('off', off);
      const ready = k === 'skill' && !off && M.y <= 0.05 && (['idle', 'walk', 'crouch'].includes(M.state) || (M.state === 'block' && M.t >= 0)); // chỉ sáng khi bấm là ra chiêu ngay
      const readyI = k === 'special' && !off && !sup && (['idle', 'walk', 'jump', 'crouch'].includes(M.state) || (M.state === 'atk' && M.atk && !NO_CANCEL.has(M.atk.key) && M.t >= M.atk.startup + M.atk.active) || (M.state === 'block' && M.t >= 0 && !M.blockHeld)); // đúng điều kiện startSuper: đủ 2 đoạn nộ và đang đứng / đi / nhảy / thu tay / vừa nhả đỡ (đang bị đánh thì chưa tung được)
      if (b.classList.contains('ready') !== (ready || readyI)) b.classList.toggle('ready', ready || readyI);
      if (b.dataset.k !== 'skill' && b.dataset.sub == null) { // thiết kế VĐ-4: một từ Việt dưới tên đòn, tooltip có tầm (đổi môn thì tính lại ở nhịp sau)
        const mv0 = k === 'special' ? MOVES.special : styleMove(M, k), sm = b.querySelector('small');
        if (sm && mv0) { const w = k === 'special' ? 'tuyệt chiêu' : moveWord(mv0); b.dataset.sub = M.style; sm.textContent = w; if (k === 'special') b.title = 'Nộ (phím I): cần 2 đoạn nộ, tung khi đang đứng / đi / nhảy (không phải lúc đang bị đánh)'; else b.title = `${mv0.label} · ${w} · tầm ${moveReach(mv0)} (phím ${b.querySelector('b').textContent})`; }
      }
      const hint = (k === 'block' && hintNow === 'break') || ((k === 'jab' || k === 'kick') && hintNow === 'counter'); // nút cần bấm theo lời nhắc
      if (b.classList.contains('hint') !== hint) b.classList.toggle('hint', hint);
      if (k === 'skill') { // nút kỹ năng: icon + chữ R + hồi chiêu
        const sk = M.skill, left = Math.max(0, M.skillCd), pct = sk ? Math.round((left / sk.cd) * 100) : 0;
        if (b.classList.contains('cool') !== left > 0) b.classList.toggle('cool', left > 0);
        if (b.dataset.pct !== String(pct)) { b.dataset.pct = String(pct); b.style.setProperty('--cd', `${pct}%`); }
        const txt = !sk ? 'Kỹ năng' : left > 0 ? `${left.toFixed(1)}s` : sk.short || sk.name; /* nhãn ngắn; tên đầy đủ ở title */ const sp = b.querySelector('span'); if (sp.textContent !== txt) sp.textContent = txt;
        const tt = sk ? `${sk.name} (phím R, đầy nộ)` : 'Kỹ năng (R)'; if (b.title !== tt) b.title = tt; // tên đầy đủ khi rê chuột
        const ic = sk ? sk.icon : '', bb = b.querySelector('b'); if (bb.dataset.ic !== ic) { bb.dataset.ic = ic; bb.innerHTML = `${ic ? `<i class="pb-ic">${ic}</i>` : ''}<em class="pb-key">R</em>`; } // icon kỹ năng + chữ R
        continue;
      }
      const mv = styleMove(M, k); // nhãn Y / U theo môn của mình
      if (mv?.cd) {
        const left = Math.max(0, M.cd[k] || 0), pct = Math.round((left / (M.cdMax?.[k] ?? mv.cd)) * 100);
        if (b.classList.contains('cool') !== left > 0) b.classList.toggle('cool', left > 0);
        if (b.dataset.pct !== String(pct)) { b.dataset.pct = String(pct); b.style.setProperty('--cd', `${pct}%`); }
        const txt = left > 0 ? `${left.toFixed(1)}s` : mv.short || mv.label;  /* nhãn ngắn (≤ 11 ký tự), tên đầy đủ khi rê chuột / sổ chiêu */
        const sp = b.querySelector('span'); if (sp.textContent !== txt) sp.textContent = txt;
      }
    }
    const stick = overlay.querySelector('.joy-stick');
    const l = KEYS.left.some((c) => held.has(c)), r = KEYS.right.some((c) => held.has(c)), air = M.y > 0;
    const d2 = KEYS.down.some((c) => held.has(c)); // giữ S / ↓ (cúi): cần gạt dịch xuống
    const want = `rotate(${l && !r ? -24 : r && !l ? 24 : 0}deg) translateY(${(d2 ? 5 : 0) + (air ? -6 : 0)}px)`;
    if (stick.style.transform !== want) stick.style.transform = want;
  }
  function renderTop() {
    const el = overlay?.querySelector('.fight-top');
    if (!el) return;
    // Bảng xếp hạng nhúng đã gỡ ("dồn về 1 nơi"): chỉ còn một dòng hạng của mình + nút mở cửa sổ 🏆 Xếp hạng chung (src/xephang.js) ở mục Võ đài.
    const pvp = duel || mode === 'pvp', list = pvp ? topPvp : topBot, i = list.findIndex((r) => r.name === myName()), elo = pvp ? stats?.pvpElo ?? 1000 : stats?.botElo ?? BOT_START_ELO;
    const html = `<span class="lbl" title="Điểm xếp hạng: thắng +, thua −">Hạng của bạn: ${i >= 0 ? `#${i + 1}` : 'ngoài top 5'} · ${pvp ? 'Elo đấu người' : 'Elo đấu máy'} ${Math.round(elo)}</span><button class="ghost fight-rank" data-rank>🏆 Xem bảng</button>`;
    if (el.lastHtml !== html) { el.lastHtml = html; el.innerHTML = html; el.querySelector('[data-rank]').onclick = (e) => { e.currentTarget.blur(); import('./xephang.js').then((t) => t.openRank('fight')).catch(() => {}); }; }
  }
  const hudCache = {};
  const setW = (el, key, pct) => { const v = Math.round(pct * 10) / 10; if (hudCache[key] !== v) { hudCache[key] = v; el.style.width = `${v}%`; } };
  function renderHud(force) {
    if (!hud) return;
    const sides = hud.querySelectorAll('.fh-side');
    fighters.forEach((F, i) => {
      const s = sides[i];
      setW(s.querySelector('.fh-hp > b'), `hp${i}`, (F.hp / HP_MAX) * 100);
      setW(s.querySelector('.fh-meter > b'), `mt${i}`, (F.meter / METER_MAX) * 100);
      s.classList.toggle('full', F.meter >= METER_MAX);
      setW(s.querySelector('.fh-stun > b'), `st${i}`, F.state === 'dizzy' ? 100 : (F.stun / STUN_MAX) * 100);
      s.classList.toggle('dizzy', F.state === 'dizzy');
      const who = duel?.role === 'spec' ? '' : F === ME() ? 'me' : 'foe'; s.classList.toggle('me', who === 'me'); s.classList.toggle('foe', who === 'foe'); // thiết kế VĐ-2: viền thanh máu + tên theo võ sĩ (mình xanh lá như ▼ BẠN, đối thủ đỏ)
      if (i === 0) { const w = hud.querySelector('.fh-wc'), n = duel ? (duel.role === 'host' ? duel.watchers?.size || 0 : duel.wc || 0) : 0, txt = n ? `👁 ${n}` : ''; if (w && w.textContent !== txt) w.textContent = txt; } // số người đang xem
      const gd = F.gd ?? GD_MAX; setW(s.querySelector('.fh-gd > b'), `gd${i}`, gd); s.classList.toggle('gdshow', gd < GD_MAX - 0.5); s.classList.toggle('gdlow', gd < GD_LOW_MG); // thanh thủ: chỉ hiện khi < 100, dưới 30 nhấp nháy đỏ
      const skEl = s.querySelector('.fh-skill'), stI = STYLE_BY[F.style]?.icon ?? '', skT = `${stI}${F.skillCd > 0 ? ` ${Math.ceil(F.skillCd)}s` : ''}`; // môn võ (kỹ năng R đi theo môn) + giây hồi kỹ năng
      if (skEl.textContent !== skT) skEl.textContent = skT;
      const pips = s.querySelectorAll('.fh-pips span');
      pips.forEach((p, k) => p.classList.toggle('on', wins[i] > k));
      const c = hud.querySelector(`.fh-combo.${i ? 'r' : 'l'}`);
      const txt = F.combo >= 2 && F.comboT > 0 ? `${F.combo} HIT${F.combo >= 4 ? 'S!' : 'S'}` : '';
      if (c.textContent !== txt) { c.textContent = txt; c.classList.toggle('on', !!txt); c.classList.toggle('me', who === 'me'); c.classList.toggle('foe', who === 'foe'); if (txt) { c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); } } // N HITS! cạnh thanh người RA ĐÒN, cùng màu, nhún 1 lần mỗi cú
    });
    const tEl = hud.querySelector('.fh-timer'), tv = String(Math.max(0, Math.ceil(timer)));
    if (tEl.textContent !== tv || force) tEl.textContent = tv;
    tEl.classList.toggle('low', timer < 10 && phase === 'fight');
  }
  // Thanh máu "trễ" (vệt đỏ co dần theo máu thật): làm bằng CSS transition trên <i>, ở đây chỉ gán width.
  function hpLag() { if (!hud) return; hud.querySelectorAll('.fh-side').forEach((s, i) => setW(s.querySelector('.fh-hp > i'), `lag${i}`, (fighters[i].hp / HP_MAX) * 100)); }
  function showMsg(text, cls = '') {
    if (!msgEl || shownMsg === text + cls) return false;
    shownMsg = text + cls;
    msgEl.className = `fight-msg ${cls}`;
    msgEl.innerHTML = text;
    if (text) { msgEl.classList.remove('pop'); void msgEl.offsetWidth; msgEl.classList.add('pop'); }
    return true;
  }

  // ---- Luật ----
  const canAct = (F) => phase === 'fight' && ['idle', 'walk', 'crouch'].includes(F.state);
  function startAttack(F, mv) {
    mv = comboMove(F, mv); // đòn nối của combo nhảy / cúi theo môn (nếu cửa sổ đang mở)
    if (mv.meter && F.meter < mv.meter - 1e-6) return false;
    if (mv.cd && F.cd[mv.cdKey || mv.key] > 0) return false; // đang hồi chiêu (Y / U theo môn dùng chung khoá phím)
    F.tauntNext = false; F.taunt = 0; // ra đòn khác: bỏ nhịp khiêu khích đang chờ
    if (mv.meter) F.meter = Math.max(0, mv.meter >= METER_MAX ? 0 : F.meter - mv.meter);
    if (mv.cd) F.cd[mv.cdKey || mv.key] = mv.cd;
    F.state = 'atk'; F.t = 0; F.atk = mv; F.hitDone = false; F.buffer = null; F.hopped = false; F.fell = false; F.mhit = -1;
    F.lastKey = mv.key; F.lastAt = F.clock; F.lastHitOk = false;
    F.chainStr = F.nextChain && MOVES[chainsOf(F).chains[F.nextChain]] === mv ? F.nextChain : ''; F.nextChain = null;
    F.face = Math.sign(other(F).u - F.u) || F.face; F.snapYaw = true; // ra đòn: quay ngay về đối thủ
    if (mv.combo) { F.cbo = null; comboName(F, mv.key, mv.label); }
    if (F.style === 'wc') { const tag = mv.key === 'wcTri' ? '' : mv.key === STYLE_LOWH.wc ? 'L' : WC_H.has(mv.key) ? 'H' : ''; F.wcSeq = tag && (F.clock || 0) - F.wcAt <= CB_WC_S ? (F.wcSeq + tag).slice(-2) : tag; F.wcAt = F.clock || 0; } // Vịnh Xuân: nhớ 2 đòn gần nhất (H / S + H)
    return true;
  }
  // ---- Combo nhảy / cúi theo môn ----
  const WC_H = new Set(Object.entries(STYLE_CHAINS.wc.chains).filter(([s]) => s[0] === 'H').map(([, k]) => k));
  const cbOpen = (F, win) => F.cbo && (F.clock || 0) - F.cbo.at <= win;
  // Phím nối đang mở cho F ('hook' = Y, 'kick' = J): giữ S vẫn ra đòn nối (không thành S + Y / S + J).
  function comboKey(F) {
    const O = other(F), k = F.cbo?.k;
    if (k === 'kbLowK' && cbOpen(F, CB_KB_S)) return 'hook';
    if (O.state !== 'down' || !cbOpen(F, CB_DOWN_S)) return null;
    return k === 'kaLowK' ? 'hook' : k === 'vvLowK' || k === 'jdLowK' ? 'kick' : null;
  }
  function comboMove(F, mv) {
    if (!mv || mv.combo) return mv;
    const ck = comboKey(F), isY = mv.key === STYLE_YU[F.style]?.hook, isJ = F.nextChain === 'J' && mv === MOVES[chainsOf(F).chains.J];
    if (ck === 'hook' && isY) return MOVES[F.style === 'kb' ? 'kbCbY' : 'kaCbY'];
    if (ck === 'kick' && isJ) return MOVES[F.style === 'vvn' ? 'vvCbJ' : 'jdKesa'];
    if (F.style === 'tkd' && F.hiJump && F.y > 0) { if (mv.key === 'tkAirY') return MOVES.tkHiY; if (mv.key === 'tkAirU') return MOVES.tkHiU; }
    if (F.style === 'wc' && WC_H.has(mv.key) && F.wcSeq === 'HL' && (F.clock || 0) - F.wcAt <= CB_WC_S) return MOVES.wcTri;
    return mv;
  }
  // Tên đòn combo: hiện 1 lần cho cả game (progressive disclosure), chỉ ở đấu máy; ghi sổ chiêu.
  function comboName(F, id, label, tag = id) {
    count(`cb.${tag}`);
    if (simOn || F !== ME()) return;
    discover(F.style, id);
    if (!duel && tipOnce(`cb.${id}`)) showDmg(F, 2.95, `✨ ${label}`, 'chain');
  }
  // Judo kesa-gatame: đè giữ KESA_S s, trừ KESA_DMG máu mỗi KESA_TICK s (tối đa KESA_N lần); người bị đè Shift thoát (BREAK_COST, như phá combo).
  function startPin(A, D) {
    A.hitDone = true; A.lastHitOk = true; A.pinT = A.atk.pin; A.pinN = 0;
    D.pinBy = A; D.state = 'down'; D.t = OTG_FROM; D.flat = true; D.atk = null; D.buffer = null; D.kbT = 0; D.vy = 0; D.y = 0; D.launched = false; D.otg = 0; D.stun = 0;
    A.u = clampU(D.u - A.face * 0.5);
    cam.shake(0.8); shock(D, '#93c5fd'); burst(W(D.u, 0.3, D.v), 8, 0.9, '#e2e8f0'); sndAt(D, 'fHit', 0.7, 1);
    if (!duel && D === ME() && tipOnce('pin')) showTip('Bị đè: Shift thoát (tốn nửa đoạn nộ)', 3);
  }
  function stepPin(A, dt) {
    const D = other(A);
    if (A.state !== 'atk' || A.atk?.key !== 'jdKesa' || D.pinBy !== A || D.state !== 'down' || phase !== 'fight') { A.pinT = 0; if (D.pinBy === A) D.pinBy = null; return; }
    const mv = A.atk; A.t = mv.startup + mv.active; A.pinT -= dt; D.t = Math.min(D.t, OTG_FROM);
    const due = Math.min(KESA_N, Math.floor((mv.pin - A.pinT) / KESA_TICK + 1e-6));
    while (A.pinN < due && D.hp > 0) {
      A.pinN++; D.hp = Math.max(0, D.hp - KESA_DMG); A.meter = Math.min(METER_MAX, A.meter + 2); D.meter = Math.min(METER_MAX, D.meter + 2);
      showDmg(D, 1.2, `−${KESA_DMG}`, ''); sndAt(D, 'fHit', 0.35, 1); cam.shake(0.3); count('cb.kesaDmg', KESA_DMG);
      if (D.hp <= 0) { A.pinT = 0; D.pinBy = null; endRound(A === P ? 0 : 1, 'ko', 'jdKesa'); return; }
    }
    if (A.pinT <= 0) { A.pinT = 0; D.pinBy = null; D.t = DOWN_S - 0.25; } // hết đè: đứng dậy ngay sau đó
  }
  function escapePin(F) {
    const A = F.pinBy;
    if (phase !== 'fight' || sup || !A) return false;
    if (F.meter < BREAK_COST - 1e-6) { if (F === ME()) flashMeter(); return false; }
    F.meter = Math.max(0, F.meter - BREAK_COST); F.pinBy = null; A.pinT = 0;
    const away = Math.sign(A.u - F.u) || A.face * -1;
    A.state = 'hit'; A.t = 0; A.atk = null; A.buffer = null; A.chainStr = ''; A.nextChain = null; A.kbT = 0.35; A.kbV = (away * 1.3) / 0.35; A.hitKind = 'body'; A.combo = 0; A.comboT = 0;
    F.state = 'rise'; F.t = RISE_S * 0.4; F.flat = false; F.otg = 0;
    hitstop = Math.max(hitstop, 0.08); cam.shake(0.9); shock(F, '#60a5fa'); burst(W(F.u, 0.5, F.v), 10, 1.0, '#93c5fd');
    showDmg(F, 2.5, '🛡️ THOÁT ĐÈ!', 'chain'); count('cb.kesaEsc');
    return true;
  }
  function tryAttack(F, mv) {
    if (F.state === 'atk' && NO_CANCEL.has(F.atk?.key)) return; // cú lộn sau chiêu Nộ / thu chưởng sau sóng chưởng không chen đòn được
    if (phase !== 'fight') return;
    if (['idle', 'walk', 'crouch'].includes(F.state) && F.rest > 0 && F.y <= 0) { F.buffer = mv; return; } // vừa thu tay xong: chờ hết nghỉ (REST_S) rồi mới ra, không mất lần bấm
    if (['idle', 'walk', 'jump', 'crouch'].includes(F.state) || (F.state === 'block' && F.t >= 0)) { if (F.state === 'block' && F.blockHeld) return; startAttack(F, mv); return; } // đang cúi: Y / U / H / J ra đòn ngay
    // Đang ra đòn và đã qua pha trúng: nhớ đòn kế để nối combo (đòn trước trúng thì ra ở 80 % thu tay, trượt thì hết thu tay + nghỉ).
    if (F.state === 'atk' && F.t > F.atk.startup + F.atk.active) F.buffer = mv;
  }
  function tryJump(F) {
    if (!(canAct(F) && F.y <= 0 && F.vy <= 0)) return;
    const hi = F.style === 'tkd' && (F.clock || 0) - (F.crouchAt ?? -9) <= CB_TK_S; // Taekwondo: cúi rồi nhảy trong 0,3 s = bật cao ×1,4
    F.vy = JUMP_V * (hi ? CB_TK_JUMP : 1); F.hiJump = hi; F.state = 'jump'; F.t = 0; F.buffer = null;
    if (hi) { burst(W(F.u, 0.1, F.v), 7, 0.8, '#93c5fd'); comboName(F, 'tkHiY', 'Bật cao', 'tkJump'); }
  }
  // Đấm/đá: bấm lại cùng nút trong 0,9 s thì ra đòn kia (trái/phải, thẳng/tạt).
  function pick(F, k) {
    const letter = k === 'jab' ? 'H' : 'J';
    const cont = F.chainStr && F.lastHitOk && F.clock - F.lastAt < 0.9; // đòn trước của chuỗi đã chạm người
    let s = (cont ? F.chainStr : '') + letter;
    const CH = chainsOf(F).chains; // chuỗi riêng theo môn võ
    if (!CH[s]) s = letter;
    F.nextChain = s;
    return MOVES[CH[s]];
  }
  // Bật dây đài: đang bay sát dây bấm nhảy, hoặc đứng sát dây vừa ép vào dây vừa bấm nhảy → bật ngược lên cao, lộn qua đầu đối thủ.
  function ropeJump(F) {
    if (phase !== 'fight' || F.roped || Math.abs(F.u) < LIM - 0.2) return false;
    const air = F.y > 0 && F.state === 'jump', ground = F.y <= 0 && canAct(F);
    if (!air && !ground) return false;
    F.vy = ROPE_V; F.y = Math.max(F.y, 0.01); F.ropeV = -Math.sign(F.u) * ROPE_DASH; F.roped = true; F.state = 'jump'; F.t = 0;
    burst(W(Math.sign(F.u) * (LIM + 0.4), 1.0 + F.y, F.v), 5, 0.5, '#e2e8f0'); cam.shake(0.3);
    return true;
  }
  function jumpPress(F) {
    if (phase !== 'fight' || sup) return;
    const intoRope = F.dir !== 0 && Math.sign(F.dir) === Math.sign(F.u);
    if (Math.abs(F.u) >= LIM - 0.2 && (F.y > 0 || intoRope) && ropeJump(F)) return;
    tryJump(F);
  }
  // Thanh thủ về 0: VỠ THỦ — đứng lảo đảo GB_S s, bị đánh như thường, không đỡ / ra đòn / phá combo; hết thì thanh thủ hồi GB_REFILL.
  function breakGuard(F, A) {
    F.gd = 0; F.state = 'guardbreak'; F.t = 0; F.gbT = GB_S; F.atk = null; F.buffer = null; F.nextChain = null; F.holdT = 0; F.cwUntil = null; F.counterQ = false;
    if (A) A.meter = Math.min(METER_MAX, A.meter + SEG / 3); // người đánh được thưởng 1/3 đoạn nộ
    count('gb');
    showDmg(F, 2.5, '🛡️ VỠ THỦ!', 'lv'); burst(W3(F, 1.1), 14, 1.4, '#60a5fa'); shock(F, '#60a5fa'); cam.shake(0.8); // khiên vỡ 6 mảnh + tiếng kính: shieldFx (mọi máy tự vẽ)
    if (!duel && F === ME() && tipOnce('guard')) showTip('Đỡ mãi sẽ vỡ thủ', 3); // đấu máy: chú thích một lần
  }
  function gdDrain(F, n) { F.gd = (F.gd ?? GD_MAX) - n; if (F.gd <= 0 && F.state === 'block') breakGuard(F, null); }
  function landHit(A, D, mv = A.atk, dirOverride = null) {
    if (D.state === 'cast') { D.cast = null; cam.unfocus(); } // người đang tung kỹ năng bị đánh trúng: huỷ chiêu, trả camera
    const dir = dirOverride ?? A.face;
    if (mv === A.atk) A.hitDone = true;
    A.lastHitOk = true; // chạm người (trúng hoặc bị đỡ): chuỗi combo nối tiếp được
    const jg = mv.skill && justGuard(D, A.cast);
    const guardBreak = (mv.overhead || mv.skill) && D.state === 'block' && !jg; // kỹ năng R: giữ đỡ từ trước là bị phá thủ
    const blocked = mv.skill ? jg : D.state === 'block' && D.y <= 0.05 && !mv.overhead && !mv.grab && guardsLvl(D, mv); // grab: đòn ném không đỡ được // búa bổ: đỡ không được; đỡ đứng không chặn đòn thấp, đỡ thấp không chặn đòn trên không
    if (!blocked && mv === A.atk && CB_TRIGGER[A.style] === mv.key) A.cbo = { k: mv.key, at: A.clock || 0 }; // đòn mồi combo trúng: mở cửa sổ đòn nối
    if (!blocked && A === ME()) { if (mv.skill) discover(A.style, 'R'); else if (SPECIAL_KEY[mv.key]) discover(A.style, mv.key); } // ghi ngầm đòn riêng của môn đã ra trúng
    if (jg) showDmg(D, 2.7, '⚡ ĐỠ ĐÚNG LÚC!', 'chain');
    if (guardBreak) showDmg(D, 2.5, 'PHÁ THỦ!', 'lv');
    const nth = A.comboT > 0 ? A.combo : 0; // đòn thứ mấy trong combo (0 = đòn đầu)
    let dmg = blocked ? Math.max(1, Math.round(mv.dmg * (mv.skill ? JG_CHIP : mv.chip ?? 0.15))) : Math.round(mv.dmg * (mv.noScale ? 1 : COMBO_SCALE[Math.min(nth, COMBO_SCALE.length - 1)]));
    const crit = D.state === 'dizzy' && !blocked;
    if (crit) { dmg = Math.round(dmg * DIZZY_MULT); D.dizzyImm = DIZZY_IMMUNE; } // đánh người đang choáng: hết choáng, miễn choáng 4 s
    const otg = D.state === 'down';
    if (otg && !mv.otgFull) dmg = Math.max(1, Math.round(dmg * OTG_MULT)); // đánh người đang nằm: nửa sát thương (otgFull: gedan-zuki sau ashi-barai ăn đủ)
    D.hp = Math.max(0, D.hp - dmg);
    if (SKH[mv.key] === mv) { const id = A.skill?.id; count(`${id}.dmg`, dmg); if (blocked) count(`${id}.blk`); else count(`${id}.hit`); }
    count(blocked ? 'n.blk' : 'n.hit'); // thống kê mô phỏng: tỉ lệ đòn bị đỡ
    let gdBreak = false;
    if (blocked && !mv.skill) { // thanh thủ: đỡ đòn tốn thủ, cùng tầng liên tiếp tốn hơn, đòn cuối chuỗi tốn thêm
      const l = lvlOf(mv); let c = 10 + 1.2 * mv.dmg;
      if (D.gdLvl === l && (D.clock || 0) - D.gdLvlAt < 1.5) c *= GD_SAME_LVL;
      if ((A.chainStr || '').length >= 3) c += GD_CHAIN;
      D.gdLvl = l; D.gdLvlAt = D.clock || 0; D.holdT = 0; D.gd = (D.gd ?? GD_MAX) - c; gdBreak = D.gd <= 0;
    }
    A.meter = Math.min(METER_MAX, A.meter + (mv.mg ?? (blocked ? MG_BLK_A : (HEAVY_KEYS.has(mv.key) || mv.heavy) ? MG_HEAVY_A : MG_HIT_A))); // tích nộ chậm: ~8 đòn thường hoặc ~4 đòn mạnh trúng mới được 1 đoạn; nhát nhỏ của kỹ năng nhiều nhát cộng ít hơn (mg)
    D.meter = Math.min(METER_MAX, D.meter + (mv.mgD ?? (blocked ? ((D.gd ?? GD_MAX) >= GD_LOW_MG ? MG_BLK_D * 0.5 : 0) : MG_HIT_D))); // đỡ: chỉ nửa nộ, thanh thủ thấp thì không cộng
    if (otg) { // vẫn nằm, không reset thời gian nằm (không khoá được), chỉ nảy nhẹ
      D.otg = (D.otg || 0) + 1; D.kbT = 0.15; D.kbV = (0.25 * dir) / 0.15; D.atk = null; D.buffer = null;
      A.combo = A.comboT > 0 ? A.combo + 1 : 1; A.comboT = 1.0;
      if (mv.bounce) { A.vy = 3.4; A.y = Math.max(A.y, 0.05); A.state = 'jump'; A.atk = null; A.t = 0; A.buffer = null; }
      hitstop = Math.max(hitstop, Math.min(mv.stop, 0.06)); cam.shake(Math.min(mv.shake, 0.6));
      sparkAt(W(D.u, 0.35, D.v + 0.3), 0.6, 0.12);
      burst(W(D.u, 0.3, D.v + 0.2), 5, 0.8, '#fde68a');
      showDmg(D, 1.2, `−${dmg}`, '');
      if (D.otg === 1) showDmg(A, 2.4, 'ĐÁNH NGÃ!', 'lv');
      sndAt(D, 'fHit', 0.25, 1);
      if (D.hp <= 0 && phase === 'fight') endRound(A === P ? 0 : 1, 'ko', mv.key);
      return;
    }
    const inChain = mv === A.atk && A.chainStr && A.chainStr.length < chainLen(A) && (A.comboT > 0 ? A.combo : 0) === A.chainStr.length - 1; // đòn giữa chuỗi 5 đòn, và combo hiện tại bắt đầu đúng từ chuỗi này (đổi phím giữa chừng không khoá đối thủ mãi)
    const push = blocked ? 0.45 : mv.clinch ? 0 : inChain ? Math.min(mv.kb, 0.3) : mv.kb; // giữa chuỗi chỉ đẩy nhẹ để đòn sau còn tới; nắm áo / ôm gáy: giữ sát
    const pdir = mv.pull && !blocked ? -dir : dir; // kuzushi / kẹp cổ: kéo đối thủ về phía mình
    D.kbT = blocked ? mv.bstun : inChain ? Math.max(mv.stun, 0.65) : mv.stun; D.kbV = (push * pdir) / D.kbT; // giữa chuỗi: khựng đủ lâu cho đòn sau nối được
    D.hitKind = mv.body || ['kick', 'rkick', 'divekick'].includes(mv.key) ? 'body' : 'head';
    // Bị dồn sát dây: lực đẩy dội ngược lại người đánh (như game đối kháng thật), không ép góc mãi được.
    if (!mv.ranged && !mv.clinch && !mv.pull && Math.abs(D.u) > LIM - 0.45 && Math.sign(D.u) === Math.sign(dir)) { A.kbT = Math.max(A.kbT, D.kbT * 0.8); A.kbV = -(push * 0.9 * dir) / A.kbT; }
    // Đá bay chạm người thì bật ngược lên.
    if (mv.bounce) { A.vy = blocked ? 2.6 : 3.4; A.y = Math.max(A.y, 0.05); A.state = 'jump'; A.atk = null; A.t = 0; A.buffer = null; }
    if (blocked) { D.t = -mv.bstun; D.pose = 'block'; D.cwUntil = (D.clock || 0) + mv.bstun + COUNTER_LATE; if ((D.clock || 0) - (D.counterPre ?? -9) <= COUNTER_EARLY) D.counterQ = true; if (gdBreak) breakGuard(D, A); } // phản đòn: cửa sổ = choáng đỡ + 0,15 s; bấm H/J sớm ≤ 0,1 s lúc giữ đỡ thì phản ngay
    else {
      D.cwUntil = null; D.counterQ = false; // trúng đòn: bỏ cửa sổ phản đòn còn lại của lần đỡ trước
      A.combo = A.comboT > 0 ? A.combo + 1 : 1; A.comboT = 1.0;
      const down = mv.knockdown || mv.trip || (mv.tripIfSlow && D.slowT > 0) || D.y > 0.08 || D.vy > 0 || D.hp <= 0 || (A.combo >= COMBO_MAX && !inChain && !mv.noScale) || (A.combo > CHAIN_LEN && !mv.noScale); // trần cứng: quá 5 đòn liền là ngã // combo dài quá thì ngã, cho người bị đánh thoát
      if ((mv.throwOver || mv.throwFront) && !D.launched && D.y <= 0.08) { // quật: đối thủ bay vòng cung lộn người, qua vai sang sau lưng (throwOver) hoặc qua hông xuống trước mặt (throwFront), chạm sàn nằm ngửa
        let over = mv.throwOver, to = clampU(over ? A.u - A.face * (mv.throwDist ?? 1.0) : D.u + A.face * 0.55); // throwDist: đòn hi sinh (người quật nằm sau lưng) quật xa hơn
        if (over && Math.abs(to - A.u) < SEP) { over = false; to = clampU(D.u + A.face * 0.55); } // sau lưng sát dây: quật xuống trước mặt
        D.state = 'hit'; D.launched = true; D.thrown = true; D.flat = false; D.vy = over ? 5.6 : 5.3; D.y = Math.max(D.y, 0.01); D.t = 0; D.atk = null; D.buffer = null; // bay ~0,9 / 0,85 s (khớp tư thế 'thrown')
        D.kbT = over ? 0.85 : 0.8; D.kbV = (to - D.u) / D.kbT;
      } else if (mv.launch && D.hp > 0 && !D.launched && D.y <= 0.08 && (A.combo < COMBO_MAX || inChain)) { D.state = 'hit'; D.launched = true; D.vy = mv.launch; D.y = Math.max(D.y, 0.01); D.t = 0; D.atk = null; D.buffer = null; } // hất bay lên, chạm đất mới ngã (không hất lại người đang bay: hết juggle vô hạn)
      else { D.state = down ? 'down' : 'hit'; D.t = 0; D.atk = null; D.buffer = null; if (down) { D.y = Math.max(D.y, 0); D.vy = 0; D.launched = false; } }
      // Thanh choáng: đầy thì choáng (chỉ khi còn đứng, không bị hất / ngã); bị hạ gục thì thanh về 0.
      D.stunIdle = 0;
      if (D.state === 'down' || D.launched) D.stun = 0;
      else if (D.dizzyImm <= 0 && D.hp > 0 && !mv.skill) { D.stun = Math.min(STUN_MAX, D.stun + (dmg * STUN_PER_DMG + STUN_BASE) * (mv.stunMul || 1)); if (D.stun >= STUN_MAX) startDizzy(D); } // kỹ năng R không cộng thanh choáng (nhiều nhát không tự chí mạng nhát kết)
      // Đòn kết chuỗi combo: hiện tên chuỗi, chớp, rung mạnh.
      const cn = mv === A.atk && chainsOf(A).names[A.chainStr];
      if (cn) { showDmg(A, 2.7, cn, 'chain'); flash('hit'); cam.shake(1.4); burst(W(D.u, 1.3, D.v), 10, 1.2, '#fde68a'); shock(D, '#fde68a'); if (A.style === 'karate') showDmg(A, 3.1, 'KIAI!', 'lv'); } // Karate: hô kiai ở đòn kết chuỗi
      else if (mv === A.atk && A.chainStr && A.chainStr.length >= 2) showDmg(A, 2.55, `${A.chainStr.length}. ${mv.label}`, 'lv'); // tên từng đòn trong chuỗi
      // Bot nối chuỗi: đòn trúng thì có lúc bấm tiếp.
      if (isAI(A) && mv === A.atk && A.chainStr && A.chainStr.length < chainLen(A) && Math.random() < 0.55 + 0.1 * round + 0.2 * Math.min(1, lvOf(A))) A.buffer = pick(A, A.chainStr[0] === 'H' ? 'jab' : 'kick'); // bot đánh tiếp đúng chuỗi
    }
    if (crit) showDmg(D, 2.4 + D.y, 'CHÍ MẠNG ×1,5', 'lv');
    if (!blocked && (mv.key === 'wcInch' || mv.key === 'wcDouble' || mv.key === 'wcY')) shock(D, '#fde68a'); // Vịnh Xuân thốn kình: vòng sóng ở điểm chạm
    D.tauntNext = false; D.taunt = 0; // bị đánh: bỏ nhịp khiêu khích
    if (!blocked && mv.slow && D.hp > 0) { D.slowT = mv.slow; showDmg(D, 2.2 + D.y, 'TÊ CHÂN', 'lv'); } // calf kick
    if (!blocked && mv.kneel && D.hp > 0 && D.state !== 'down') { D.kneelT = mv.kneel; showDmg(D, 2.45 + D.y, 'KHUỴU GỐI', 'lv'); } // không đứng đỡ được: ép cúi mv.kneel giây, đếm sau khi hết khựng
    if (blocked && mv.blockedDown && mv === A.atk) { A.t -= mv.blockedDown; A.buffer = null; } // Vovinam cắt kéo bị đỡ: nằm sàn thêm (kéo dài hồi đòn, vẫn bị đánh trúng)
    if (!blocked && mv.key === 'kbHead' && mv === A.atk) A.tauntNext = true; // Kickboxing: đá đầu trúng thì lắc vai khiêu khích sau đòn
    hitstop = Math.max(hitstop, blocked ? 0.03 : mv.stop); // hai đòn sát nhau: giữ khựng dài hơn
    cam.shake(blocked ? 0.5 : mv.shake);
    if (blocked) { sndAt(D, 'fBlock'); burst(W((A.u + D.u) / 2, 1.3 + D.y, D.v + 0.25), 6, 0.7, '#bfdbfe'); showDmg(D, 2.35 + D.y, 'ĐỠ!', 'blk'); } // đỡ thành công: tiếng chặn rõ, tia sáng xanh, chữ ĐỠ, rung + giật lùi
    else sndAt(D, 'fHit', mv.trip ? 1 : Math.min(1, (mv.dmg * (crit ? 1.5 : 1)) / 18), D.hitKind === 'body' ? 1 : 0); // gạt ngã: tiếng đánh mạnh
    const cx = (A.u + D.u) / 2, hy = 1.25 + Math.random() * 0.35 + D.y;
    sparkAt(W(cx, hy, D.v + 0.3), blocked ? 0.5 : 0.7 + mv.dmg / 22, 0.14);
    showDmg(D, 1.9 + D.y, blocked ? `−${dmg}` : `−${dmg}`, blocked ? 'blk' : mv.dmg >= 15 ? 'big' : '');
    if (!blocked) {
      burst(W(cx, hy, D.v + 0.2), mv.dmg >= 15 ? 10 : 5, mv.dmg >= 15 ? 1.3 : 0.8, mv.fire ? '#ffb347' : '#fde68a');
      if (mv.knockdown || D.state === 'down') shock(D, mv.key === 'special' ? '#f97316' : '#fde68a');
      if (mv.key === 'special') { fireColumn(D); flash('hit'); }
      else if (mv.dmg >= 15) flash('hit');
    }
    if (D.hp <= 0 && phase === 'fight') endRound(A === P ? 0 : 1, 'ko', mv.key);
  }
  // ---- Cảnh phim K.O. (kiểu Mortal Kombat): khung phim đen trên dưới + tên cảnh, camera bay quanh, tua chậm / đứng hình ----
  // K.O. bằng đòn thường: ngẫu nhiên 1 trong 3 cảnh chung. K.O. bằng chiêu Nộ / va chạm Nộ / kỹ năng R: cảnh riêng của chiêu đó.
  const CINE_BY = { // đòn kết liễu → cảnh riêng
    // Kỹ năng R theo môn: dùng lại kịch bản camera chung, tên cảnh riêng.
    kb1: 'kbEnd', kb2: 'kbEnd', kbEnd: { id: 'replay', name: '🥊 BẬT DÂY PHI LONG', dur: 4.2, cap: 'replay' }, // chiếu lại cú gối bay 3 góc kiểu truyền hình, khung REPLAY
    seiken: { id: 'ichigeki', name: '🥋 一撃 NHẤT KÍCH THIÊN ĐỊA', dur: 3.2 }, // đen trắng, đứng hình 0,6 s rồi người thua mới đổ
    tk1: 'tkEnd', tk2: 'tkEnd', tkEnd: { id: 'tkstorm', name: '🌪️ PHONG LỐC THIÊN CƯỚC', dur: 3.6 }, // camera xoay 360° quanh lốc đi lên, rồi nhìn xuống người thua giữa vết nứt
    wc: 'wcEnd', wcEnd: { id: 'xray', name: '🐉 MỘC NHÂN PHÂN ẢNH', dur: 3.6, ghosts: true }, // X-quang (giữ kiểu cũ), 3 bóng phân thân tan thành khói
    vvLow: { id: 'sweep', name: '🇻🇳 CẮT KÉO QUÉT GỤC!', dur: 3.0 }, // Vovinam R gặp người cúi: cảnh quét gục
    vvn: { id: 'vvflip', name: '🇻🇳 KẸP CỔ LỘN VÒNG', dur: 3.6 }, // Vovinam R: camera lộn vòng quanh người bị cắm sàn, sao vàng nổ
    jd1: 'seoi', seoi: { id: 'ippon', name: '🤼 一本 IPPON!', dur: 3.4 }, // Judo R: camera từ trần nhìn xuống, sàn lõm
    super: { id: 'ink', name: '', dur: 3.6, cap: 'ink' }, // Nộ mặt đất: tranh mực, tên chiêu Nộ theo môn người thắng (supName) viết kiểu thư pháp
    superAir: { id: 'phoenix', name: `🔥 ${SUPER_AIR_NAME}`, dur: 3.8 },
    clash: { id: 'super', name: '💥 SONG CHIÊU ĐỐI ĐẦU', dur: 4.0, clash: true },
  };
  // Đòn thường kết liễu: khung cảnh theo loại đòn (koKind), màu / tư thế thắng theo môn người thắng (STYLE_MARK, winPoseOf).
  const KO_KIND = {
    collapse: { id: 'collapse', name: 'K.O.', dur: 3.6, cap: 'white' }, // H / J (chuỗi thường) và đòn khác: lảo đảo rồi đổ sấp, trọng tài đếm
    ropes: { id: 'ropes', name: 'K.O.!!', dur: 3.4 }, // Y / U (cả nhảy + Y / U): văng xoáy vào dây đài
    sweep: { id: 'sweep', name: 'QUÉT GỤC!', dur: 3.0 }, // S + H / S + J: bị quét lật, camera sát sàn
    upend: { id: 'upend', name: 'TRỜI ĐẤT ĐẢO!', dur: 3.6 }, // S + Y / S + U: bật thẳng lên cao, nảy 2 lần
  };
  const CR_KEYS = new Set(Object.values(STYLE_CROUCH_YU).flatMap((o) => Object.values(o)));
  const YU_KEYS = new Set([...Object.values(STYLE_YU).flatMap((o) => Object.values(o)), ...HEAVY_KEYS, ...Object.keys(AIR_CD)]);
  function koKind(by) {
    const mv = Object.hasOwn(MOVES, by) ? MOVES[by] : null;
    if (!mv) return 'collapse';
    if (CR_KEYS.has(by)) return 'upend';
    if (mv.lvl === 'low') return 'sweep';
    if (YU_KEYS.has(by) || mv.cdKey === 'hook' || mv.cdKey === 'hkick') return 'ropes';
    return 'collapse';
  }
  let cine = null, cinePending = null, cineEl = null;
  const easeIO = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
  function startCine(W, L, by) {
    cinePending = null;
    let C = CINE_BY[by]; if (typeof C === 'string') C = CINE_BY[C];
    if (C?.id === 'ink' && !C.name) C = { ...C, name: supName(W) };
    if (!C) C = KO_KIND[koKind(by)]; // đòn thường: khung theo loại đòn
    if (KO_KIND[C.id]) { L.launched = false; L.thrown = false; L.vy = 0; L.kbT = 0; } // kịch bản tự điều khiển người thua (đòn ném kết liễu: bỏ tư thế bị quật, không nổ chạm sàn lần nữa)
    const col = (STYLE_MARK[W.style] || STYLE_MARK.kb).c;
    cine = { ...C, t: 0, W, L, side: Math.sign(L.u - W.u) || 1, step: -1, k: -1, y0: L.y, u0: L.u, col };
    slowT = 0; hitstop = 0; // khựng của đòn kết liễu không kéo dài theo tua chậm của cảnh
    cineDom(C.name, C.cap || C.id, col, true);
    rec(['ci', C.name, C.cap || C.id, col]);
  }
  // Khung phim K.O. (host và khách): thanh đen, tên cảnh (lớp k-<kiểu>: chữ thư pháp, chim lửa…), màu môn người thắng (--fcc).
  function cineDom(name, kind = '', col = '', skip = false) {
    if (!cineEl) { cineEl = document.createElement('div'); cineEl.innerHTML = `<i class="fc-bar t"></i><i class="fc-bar b"></i><i class="fc-bird">🔥</i><b class="fc-cap"></b>${skip ? '<small class="fc-skip">Enter / chạm: bỏ qua</small>' : ''}`; document.body.appendChild(cineEl); if (skip) cineEl.addEventListener('pointerdown', () => { if (cine && cine.t > 0.8) endCine(); }); }
    cineEl.className = `fight-cine${/^[a-z]{1,12}$/.test(kind) ? ` k-${kind}` : ''}`;
    cineEl.style.setProperty('--fcc', /^#[0-9a-f]{6}$/i.test(col) ? col : '#f97316');
    cineEl.querySelector('.fc-cap').textContent = name;
    void cineEl.offsetWidth; cineEl.classList.add('on');
    hud?.classList.add('cine'); overlay?.classList.add('cine');
  }
  function endCine() {
    if (!cine) return;
    const was = recOn; recOn = true; // host bỏ qua bằng phím / chạm (ngoài mô phỏng): vẫn báo khách tắt khung phim, bộ lọc, camera
    try { endCineNow(); } finally { recOn = was; }
  }
  function endCineNow() {
    const { W, L } = cine;
    if (cine.keepL && cine.id === 'collapse') L.cinePose = ['kofall', 1]; // bỏ qua giữa lúc ngã: nằm sấp luôn
    if (!cine.keepL) L.cinePose = null; W.cinePose = null; // keepL: người thua giữ tư thế cuối cảnh (nằm sấp) tới hiệp sau
    if (cine.y != null && L.y > 0) { L.y = 0; L.vy = 0; }
    cine = null;
    rec(['ce']);
    cam.filter?.(''); cam.unfocus();
    cineEl?.classList.remove('on'); hud?.classList.remove('cine'); overlay?.classList.remove('cine');
    if (phase === 'roundEnd') phaseT = Math.max(phaseT, KO_S - 0.7); // nghỉ thêm 0,7 s nhìn toàn đài rồi sang hiệp / kết quả
  }
  // Khung cảnh phim K.O.: dải đen trên / dưới mỗi dải CINE_BAR chiều cao màn (.fight-cine .fc-bar 12vh). Camera trực giao (main.js): chiều dọc
  // thấy ít nhất CINE_VIEW_H m ở zoom 1 (màn rộng thì hơn), chiều ngang ít nhất CINE_VIEW_W m. Mỗi khung (và mỗi lần đặt góc máy) chỉnh tâm nhìn
  // (lift) cho đầu + chân hai người (người nào đang trong khung ngang) nằm giữa hai dải đen; không đủ chỗ thì lùi zoom. Nhìn gần thẳng từ trên
  // xuống (cos el < 0,35) thì độ cao không quyết định vị trí dọc trên màn: chỉ lùi zoom.
  const CINE_BAR = 0.12, CINE_VIEW_H = 10, CINE_VIEW_W = 17, CINE_PAD = 0.04;
  const _hv = new THREE.Vector3();
  function cineFrame(o, W, L) {
    const el = o.el ?? 0.5, az = o.az ?? 0, ce = Math.cos(el), se = Math.sin(el), ca = Math.cos(az), sa = Math.sin(az);
    const tx = anchor.position.x + (o.dx ?? 0), tz = anchor.position.z + (o.dz ?? 0);
    const up = (p) => -(p.x - tx) * se * sa + p.y * ce - (p.z - tz) * se * ca; // toạ độ dọc trên màn khi lift = 0 (m)
    const right = (p) => (p.x - tx) * ca - (p.z - tz) * sa;
    let zm = o.zm ?? 1, hi = -Infinity, lo = Infinity;
    for (const F of [W, L]) {
      const ch = chOf(F), band = ch?.gear?.band, foot = W3(F, 0);
      // Đỉnh đầu: độ lệch băng đô (gắn trên đầu, kể cả lúc nằm / lộn) so với gốc nhân vật lấy từ khung đã vẽ, cộng vào vị trí hiện tại
      // (người bị hất theo kịch bản cảnh đã ở chỗ mới, khung vẽ chưa kịp); cộng trước đà bay lên.
      const head = band && ch.root ? band.getWorldPosition(_hv).sub(ch.root.position).add(foot) : W3(F, 1.85); head.y += 0.12 + Math.max(0, F.vy || 0) * 0.06;
      if (Math.min(Math.abs(right(head)), Math.abs(right(foot))) > (CINE_VIEW_W / 2) / zm) continue; // người này ngoài khung ngang: không cần thấy đầu
      for (const p of [head, foot]) { const u = up(p); hi = Math.max(hi, u); lo = Math.min(lo, u); }
    }
    if (hi === -Infinity) return o;
    const room = (half) => half * (1 - 2 * CINE_BAR - 2 * CINE_PAD); // nửa chiều cao dùng được (bỏ dải đen + lề)
    const span = hi - lo;
    if (ce < 0.35) { const need = span / 2 / room(CINE_VIEW_H / 2); return need > 1 / zm ? { ...o, zm: 1 / need } : o; } // nhìn từ trên xuống: chỉ lùi zoom
    if (span > 2 * room(CINE_VIEW_H / 2 / zm)) zm = (2 * room(CINE_VIEW_H / 2)) / span; // không đủ cao: lùi zoom vừa khít
    const R = room(CINE_VIEW_H / 2 / zm); let lift = o.lift ?? 0;
    const lk = lift * ce; // dịch dọc hiện tại
    if (hi - lk > R) lift = (hi - R) / ce; // đầu lọt dải trên: nâng tâm nhìn
    else if (lo - lk < -R) lift = (lo + R) / ce; // chân lọt dải dưới: hạ tâm nhìn
    return lift === o.lift && zm === o.zm ? o : { ...o, lift, zm };
  }
  // Một khung cảnh phim (dt thật); trả về hệ số tốc độ thời gian cho mô phỏng.
  function stepCine(dt) {
    const c = cine, W = c.W, L = c.L, sd = c.side, t = (c.t += dt);
    const once = (n) => { if (c.step < n) { c.step = n; return true; } return false; }; // mốc chỉ chạy một lần
    const shot = (o) => { c.raw = o; c.fresh = true; cam.shot({ clip: 6, ...cineFrame(o, W, L) }); }; // cắt mọi thứ trước tâm hơn 6 m (cây, ghế, vách kính + neon quanh gian võ đài); căn khung không cắt đầu
    const wide = () => shot({ dx: (L.u + W.u) / 2, dz: (L.v + W.v) / 2, zm: 1.3, lift: 0.5, az: 0, el: 0.45, rate: 3 });
    const at = (k, y) => W3({ u: W.u + (L.u - W.u) * k, v: W.v + (L.v - W.v) * k, y: 0 }, y); // điểm trên đường nối hai người
    let scale = 1;
    if (c.id === 'spin') { // bullet time: đứng hình, camera quay trọn 360° quanh người bị hạ
      if (t < 0.35) { scale = 0.15; if (once(0)) shot({ dx: L.u, dz: L.v, zm: 2.2, lift: 1.3 + L.y, az: 0, el: 0.22, rate: 10 }); }
      else if (t < 2.55) { scale = 0.03; once(1); const k = easeIO((t - 0.35) / 2.2); shot({ dx: L.u, dz: L.v, zm: 2.2 + 0.4 * Math.sin(Math.PI * k), lift: 1.3 + L.y, az: k * Math.PI * 2, el: 0.18, rate: Infinity, spin: true }); }
      else if (once(2)) { shock(L, '#fca5a5'); burst(W3(L, 1.0), 12, 1.3, '#fde68a'); cam.shake(1.6); sndAt(L, 'fHit', 1); wide(); }
    } else if (c.id === 'vvflip') { // Vovinam R: camera quay 2 vòng quanh người bị cắm sàn, vừa quay vừa ngẩng lên rồi hạ xuống, sao vàng nổ theo nhịp
      if (t < 2.6) {
        scale = 0.05;
        if (once(0)) { flash('ko'); cam.shake(2.2); shock(L, '#fbbf24'); shock(L, '#3b82f6'); burst(W3(L, 0.3), 18, 1.7, '#fbbf24'); sndAt(L, 'fHit', 1); showDmg(L, 2.6, '★ VOVINAM ★', 'chain'); }
        const k = easeIO(t / 2.6);
        shot({ dx: L.u, dz: L.v, zm: 1.9 + 0.5 * Math.sin(Math.PI * k), lift: 0.5 + 0.6 * Math.sin(Math.PI * k), az: 4 * Math.PI * k * sd, el: 0.12 + 1.0 * Math.sin(Math.PI * k), rate: Infinity, spin: true });
        const n = Math.floor(t / 0.45); if (n > c.k) { c.k = n; burst(W3(L, 0.4 + 0.3 * (n % 3)), 10, 1.3, n % 2 ? '#fde68a' : '#fbbf24'); if (n % 2 === 0) shock(L, '#fbbf24'); }
      } else if (once(1)) { W.cinePose = ['vvsalute', 0.5]; shock(L, '#3b82f6'); burst(W3(L, 0.8), 12, 1.4, '#fbbf24'); cam.shake(1.4); sndAt(L, 'fHit', 1); wide(); }
    } else if (c.id === 'replay') { // Kickboxing R: chiếu lại cú gối bay 3 lần từ 3 góc (khung "● REPLAY"), người thắng dựng lại tư thế gối, người thua bị nhấc lên
      if (t < 3.3) {
        const n = Math.min(2, Math.floor(t / 1.1)), k = (t - n * 1.1) / 1.1;
        if (n > c.k) { c.k = n; if (n === 0) { c.lu = L.u; c.ya = 0; } flash(''); const az = [-0.8, 0.9, 0.2][n] * sd, el = [0.1, 0.25, 0.9][n]; shot({ dx: L.u, dz: L.v, zm: [2.4, 2.0, 1.7][n], lift: 1.3, az, el, rate: Infinity }); }
        scale = 1; c.u = c.lu; c.wu = c.lu - sd * 0.95; // giữ người thua tại chỗ, người thắng cách ≥ SEP (separate không đẩy)
        const up = sm2(seg2(k, 0.1, 0.55)); c.y = 1.4 * up * (1 - seg2(k, 0.75, 1)); c.wy = 0.5 + 0.5 * up;
        W.cinePose = ['kbknee', Math.min(1, k * 1.6)]; L.cinePose = ['fly', 0.3];
        if (k >= 0.4 && c.hitN !== n) { c.hitN = n; burst(W3(L, 1.0), 10, 1.2, '#ef4444'); shock(L, '#f97316'); cam.shake(1.0); sndAt(L, 'fHit', 1); }
      } else if (once(5)) { c.y = 0; c.wy = 0; W.cinePose = null; L.cinePose = null; L.t = 9; c.u = null; c.wu = null; wide(); } // người thắng ở lại chỗ dựng lại (không nhảy về)
    } else if (c.id === 'ichigeki') { // Karate R: "đã chém xong" — đen trắng, đứng hình 0,6 s (người thua còn đứng), rồi mới đổ; chữ 一撃
      if (t < 0.6) { scale = 0.02; if (once(0)) { L.cinePose = ['hitbody', 0.2]; cam.filter?.('grayscale(1) contrast(1.6) brightness(1.1)'); showDmg(L, 2.8, '一撃', 'kanji'); shot({ dx: (W.u + L.u) / 2, dz: L.v, zm: 2.2, lift: 1.0, az: 0.55 * sd, el: 0.06, rate: Infinity }); } }
      else if (t < 2.0) { scale = 0.35; if (once(1)) { L.cinePose = null; L.t = 0; flash('slash'); cam.shake(2.4); sndAt(L, 'fHit', 1); burst(W3(L, 1.1), 14, 1.5, '#f8fafc'); shock(L, '#111827'); } }
      else if (once(2)) { cam.filter?.(''); wide(); }
    } else if (c.id === 'tkstorm') { // Taekwondo R: camera xoay 360° quanh lốc xoáy (vòng hạt xanh lam) vừa đi lên, rồi nhìn từ trên xuống người thua nằm giữa vết nứt
      if (t < 2.4) {
        scale = 0.05; const k = easeIO(t / 2.4);
        if (once(0)) { c.ya = L.y; c.wya = W.y; L.launched = false; L.thrown = false; flash('ko'); sndAt(L, 'fHit', 1); } // K.O. giữa lốc: cả hai rơi nhanh xuống sàn 0,3 s rồi mới nứt
        const fall = Math.max(0, 1 - (t / 0.3) ** 2); c.y = c.ya * fall; c.wy = c.wya * fall;
        if (t >= 0.3 && once(1)) { cam.shake(2.0); crackAt(L.u, L.v); shock(L, '#3b82f6'); burst(W3(L, 0.1), 12, 1.2, '#93c5fd'); }
        const n = Math.floor(t / 0.1); if (n > c.k) { c.k = n; const a = n * 0.9, h = (n % 12) * 0.3; burst(W3({ u: L.u + Math.cos(a) * (0.5 + h * 0.3), v: L.v + Math.sin(a) * 0.5 }, h), 3, 0.6, n % 2 ? '#93c5fd' : '#3b82f6'); }
        shot({ dx: L.u, dz: L.v, zm: 2.0 - 0.5 * k, lift: 0.4 + 2.6 * k, az: 2 * Math.PI * k * sd, el: 0.08 + 0.35 * k, rate: Infinity, spin: true });
      } else if (t < 3.3) { scale = 0.5; if (once(2)) { shock(L, '#93c5fd'); burst(W3(L, 0.1), 12, 1.2, '#cbd5e1'); cam.shake(1.2); shot({ dx: L.u, dz: L.v, zm: 2.1, lift: 0.2, az: 0.4 * sd, el: 1.3, rate: 5 }); } }
      else if (once(3)) wide();
    } else if (c.id === 'collapse') { // H / J: lảo đảo 0,6 s rồi đổ sấp (quay chậm ×0,3, góc ngang thấp), trọng tài đếm 1, 2, 3, chuông
      if (t < 0.6) { scale = 0.6; if (once(0)) { L.cinePose = ['dizzy', 0]; shot({ dx: L.u, dz: L.v, zm: 1.9, lift: 1.0, az: 0.5 * sd, el: 0.06, rate: 8 }); } }
      else if (t < 1.4) {
        scale = 0.3; const k = easeIO((t - 0.6) / 0.8); L.cinePose = ['kofall', k]; c.keepL = true;
        shot({ dx: L.u, dz: L.v, zm: 1.9 + 0.3 * k, lift: 1.0 - 0.6 * k, az: (0.5 + 0.3 * k) * sd, el: 0.06, rate: Infinity });
        if (t >= 1.3 && once(1)) { burst(W3(L, 0.1), 10, 1.0, '#cbd5e1'); shock(L, c.col); cam.shake(1.4); sndAt(L, 'fHit', 1); }
      } else if (t < 3.2) {
        L.cinePose = ['kofall', 1]; c.keepL = true;
        const n = Math.floor((t - 1.4) / 0.6); if (n > c.k && n < 3) { c.k = n; showDmg(L, 2.0, String(n + 1), 'count'); if (n === 0) sndAt(L, 'fTime'); }
      } else if (once(2)) wide();
    } else if (c.id === 'ropes') { // Y / U: văng xoáy ngang vào dây đài phía sau người thua, dừng hình lúc chạm dây (vòng màu môn), dây bật ra, rơi xuống sàn
      const dir = sd, uR = dir * (LIM - 0.3); // chạm dây; võng ra thêm tối đa 0,3 m tới đúng mép đài
      if (t < 0.55) {
        const k = t / 0.55; if (once(0)) { c.ua = L.u; c.ya = L.y; L.cinePose = ['fly', 0]; sndAt(L, 'fDash'); }
        c.u = c.ua + (uR - c.ua) * (1 - (1 - k) ** 2); c.y = c.ya + (1.1 - c.ya) * Math.sin(Math.PI * 0.5 * k); L.cinePose = ['fly', k];
        shot({ dx: c.u, dz: L.v, zm: 1.8, lift: 1.1 + c.y, az: 0.35 * sd, el: 0.15, rate: 10 });
      } else if (t < 1.15) {
        scale = 0.02; c.u = uR + dir * 0.3 * Math.sin(Math.PI * Math.min(1, (t - 0.55) / 0.6)); // dây võng ra
        if (once(1)) { flash('ko'); cam.shake(1.8); sndAt(L, 'fHit', 1); shock({ u: uR, v: L.v }, c.col); burst(W3({ u: uR, v: L.v }, 1.1 + c.y), 16, 1.5, c.col); showDmg(L, 2.6, 'K.O.!!', 'chain'); shot({ dx: uR - dir * 0.6, dz: L.v, zm: 2.6, lift: 1.2 + c.y, az: 0.6 * sd, el: 0.12, rate: Infinity }); }
      } else if (t < 1.7) {
        const k = (t - 1.15) / 0.55; if (once(2)) c.yb = c.y;
        const back = Math.min(0.9, Math.max(0, dir * (uR - W.u) - SEP)); // dây bật ra nhưng không lao vào người thắng
        c.u = uR - dir * back * k; c.y = c.yb * (1 - k * k); L.cinePose = ['fly', 1];
        shot({ dx: c.u, dz: L.v, zm: 1.9, lift: 0.8 + c.y, az: 0.3 * sd, el: 0.2, rate: 8 });
      } else if (once(3)) { c.y = 0; c.u = null; L.cinePose = null; L.t = 9; burst(W3(L, 0.1), 12, 1.2, '#cbd5e1'); shock(L, c.col); cam.shake(1.6); sndAt(L, 'fHit', 1); wide(); }
    } else if (c.id === 'sweep') { // S + H / S + J: bị quét lật ngang 180°, rơi ngửa lưng, bụi tròn; camera sát sàn, quay chậm ×0,4
      if (t < 0.9) {
        scale = 0.4; const k = t / 0.9;
        if (once(0)) { c.ya = L.y; shot({ dx: L.u, dz: L.v, zm: 2.0, lift: 0.25, az: 0.3 * sd, el: 0.02, rate: Infinity }); sndAt(L, 'fDash'); }
        c.y = c.ya * (1 - k) + 0.9 * Math.sin(Math.PI * k); L.cinePose = ['thrown', k];
      } else if (t < 2.5) {
        scale = 0.6;
        if (once(1)) { c.y = 0; L.cinePose = null; L.flat = true; L.t = 9; burst(W3(L, 0.05), 18, 1.4, '#cbd5e1'); shock(L, '#cbd5e1'); shock(L, c.col); cam.shake(1.6); sndAt(L, 'fHit', 1); showDmg(L, 2.2, 'QUÉT GỤC!', 'chain'); }
        shot({ dx: L.u, dz: L.v, zm: 2.0 + 0.4 * easeIO((t - 0.9) / 1.6), lift: 0.25, az: 0.3 * sd, el: 0.02, rate: 4 });
      } else if (once(2)) wide();
    } else if (c.id === 'upend') { // S + Y / S + U: bật thẳng lên 3,5 m (góc thấp nhìn lên), dừng hình ở đỉnh, rơi xuống nảy 2 lần
      const YT = 3.5;
      if (t < 0.6) { const k = t / 0.6; if (once(0)) { c.ya = L.y; L.cinePose = ['fly', 0.3]; flash('super'); sndAt(L, 'fHit', 1); } c.y = c.ya + (YT - c.ya) * (1 - (1 - k) ** 2); shot({ dx: L.u, dz: L.v, zm: 1.5, lift: 0.3 + 0.55 * c.y, az: 0.3 * sd, el: 0.0, rate: 8 }); }
      else if (t < 1.3) { scale = 0.03; c.y = YT; if (once(1)) { showDmg(L, YT + 1.2, 'TRỜI ĐẤT ĐẢO!', 'chain'); shock({ u: L.u, v: L.v }, c.col); burst(W3(L, 0.9), 12, 1.3, c.col); cam.shake(1.2); } const k = (t - 0.6) / 0.7; shot({ dx: L.u, dz: L.v, zm: 2.0, lift: 0.8 + YT * 0.7, az: (0.3 + 0.5 * k) * sd, el: 0.0, rate: Infinity, spin: true }); }
      else if (t < 2.3) {
        const b = [[1.3, 1.65, YT, 0], [1.65, 1.97, 0.55, 1], [1.97, 2.18, 0.18, 1]]; // [từ, tới, cao, nảy (0 = rơi)]
        let i = 0; while (i < 2 && t >= b[i][1]) i++;
        const [a, e, h, up] = b[i], k = Math.min(1, (t - a) / (e - a));
        c.y = up ? h * Math.sin(Math.PI * k) : h * (1 - k * k); L.cinePose = ['fly', 1];
        if (i > c.k && i >= 1) { c.k = i; burst(W3(L, 0.05), 10, 1.1, '#cbd5e1'); cam.shake(1.4 - 0.4 * i); sndAt(L, 'fHit', 1 - 0.3 * i); if (i === 1) { shock(L, c.col); flash('ko'); } }
        shot({ dx: L.u, dz: L.v, zm: 1.7, lift: 0.5 + 0.5 * c.y, az: 0.8 * sd, el: 0.05, rate: 10 });
      } else if (once(2)) { c.y = 0; L.cinePose = null; L.t = 9; L.flat = true; wide(); }
    } else if (c.id === 'ink') { // Nộ mặt đất: nền tối có vệt màu môn từ người thắng tới người thua, cú cuối dừng hình thành tranh mực trắng đen 1,2 s
      if (t < 0.7) {
        scale = 0.25; const k = easeIO(t / 0.7);
        if (once(0)) { cam.filter?.('brightness(0.5) contrast(1.35) saturate(1.4)'); flash('ko'); sndAt(L, 'fHit', 1); }
        const n = Math.floor(t / 0.08); if (n > c.k) { c.k = n; const p = at(Math.min(1, n * 0.11), 1.0 + 0.3 * Math.sin(n)); burst(p, 4, 0.5, c.col); }
        shot({ dx: W.u + (L.u - W.u) * k, dz: L.v, zm: 2.1, lift: 1.1 + L.y, az: 0.25 * sd, el: 0.1, rate: Infinity });
      } else if (t < 1.9) { scale = 0.01; if (once(1)) { cam.filter?.('grayscale(1) contrast(2.4) brightness(1.15) sepia(0.12)'); cam.shake(2.2); sndAt(L, 'fHit', 1); shock(L, '#0f172a'); burst(W3(L, 1.0), 14, 1.5, '#0f172a'); shot({ dx: L.u, dz: L.v, zm: 2.4, lift: 1.0 + L.y, az: 0.5 * sd, el: 0.08, rate: Infinity }); } }
      else if (t < 2.9) { scale = 0.5; if (once(2)) { cam.filter?.(''); shock(L, c.col); burst(W3(L, 0.6), 12, 1.3, c.col); shot({ dx: (W.u + L.u) / 2, dz: L.v, zm: 1.6, lift: 0.8, az: 0.2 * sd, el: 0.18, rate: 4 }); } }
      else if (once(3)) wide();
    } else if (c.id === 'phoenix') { // Nhảy + I: từ trên cao nhìn thẳng xuống, người thua nằm giữa vòng lửa hình chim phượng, tro bay lên, bóng chim lửa lướt qua màn hình
      if (t < 2.7) {
        scale = 0.08;
        if (once(0)) { flash('super'); cam.shake(2.0); sndAt(W, 'fSuper'); sndAt(L, 'fHit', 1); fireColumn(L, 6); }
        const n = Math.floor(t / 0.3); if (n > c.k) { c.k = n; for (let a = 0; a < 10; a++) { const r = a * Math.PI / 5 + n * 0.2, rr = 1.2 + 0.35 * Math.sin(a * 2); burst(W3({ u: L.u + Math.cos(r) * rr, v: L.v + Math.sin(r) * rr * 0.8 }, 0.15), 2, 0.5, a % 2 ? '#f97316' : '#fbbf24'); } burst(W3(L, 0.6), 4, 0.7, '#9ca3af'); }
        const k = easeIO(t / 2.7);
        shot({ dx: L.u, dz: L.v, zm: 1.6 + 0.4 * k, lift: 0.2, az: 0.8 * k * sd, el: 1.45, rate: Infinity, spin: true });
      } else if (once(1)) { shock(L, '#f97316'); burst(W3(L, 0.5), 14, 1.5, '#ffb347'); cam.shake(1.4); wide(); }
    } else if (c.id === 'xray') { // cắt cảnh dồn dập kiểu X-quang
      if (t < 1.35) {
        scale = 0.02;
        if (once(0)) { if (c.ghosts) for (const [du, hy] of [[-0.8, 0.9], [0.8, 0.9], [0, 2.4]]) burst(W3({ u: L.u + du * sd, v: L.v }, hy), 12, 1.1, '#2dd4bf'); flash('ko'); cam.shake(1.5); cam.filter?.('invert(1) hue-rotate(180deg) contrast(1.4)'); shot({ dx: L.u, dz: L.v, zm: 3.4, lift: 1.9 + L.y, az: 0.5 * sd, el: 0.12, rate: Infinity }); }
        if (t >= 0.45 && once(1)) { sndAt(W, 'fHit', 0.8); cam.filter?.('grayscale(1) contrast(1.7)'); shot({ dx: W.u, dz: W.v, zm: 3.0, lift: 1.8 + W.y, az: -0.6 * sd, el: 0.25, rate: Infinity }); }
        if (t >= 0.9 && once(2)) { flash('ko'); cam.shake(2.2); sndAt(L, 'fHit', 1); cam.filter?.('invert(1) hue-rotate(180deg) contrast(1.6)'); shot({ dx: L.u, dz: L.v, zm: 4.4, lift: 1.6 + L.y, az: 0, el: 0.05, rate: Infinity }); }
      } else if (t < 2.4) { scale = 0.4; if (once(3)) { cam.filter?.(''); burst(W3(L, 0.9), 14, 1.4, '#fca5a5'); shot({ dx: L.u, dz: L.v, zm: 1.6, lift: 0.9, az: 0.4 * sd, el: 0.1, rate: 4 }); } }
      else if (once(4)) wide();
    } else if (c.id === 'launch') { // hất người thua lên trời, đứng hình ở đỉnh, giáng xuống nổ tung
      if (t < 0.7) { if (once(0)) { L.cinePose = ['fly', 0.5]; flash('super'); cam.shake(1.2); } c.y = c.y0 + (4.5 - c.y0) * (1 - (1 - t / 0.7) ** 2); shot({ dx: L.u, dz: L.v, zm: 1.7, lift: 1.3 + c.y, az: 0.3 * sd, el: 0.12, rate: 6 }); }
      else if (t < 1.6) { scale = 0.05; once(1); c.y = 4.5 + 0.15 * Math.sin((t - 0.7) * 3); const k = easeIO((t - 0.7) / 0.9); shot({ dx: L.u, dz: L.v, zm: 2.3, lift: 1.4 + c.y, az: 0.3 * sd + k * Math.PI * 0.5 * sd, el: 0.1 + 0.25 * k, rate: Infinity, spin: true }); }
      else if (t < 1.95) { once(2); const k = (t - 1.6) / 0.35; c.y = 4.5 * (1 - k * k); shot({ dx: L.u, dz: L.v, zm: 1.5, lift: 1.0 + c.y * 0.6, az: 0.2 * sd, el: 0.3, rate: 12 }); }
      else if (once(3)) { c.y = 0; L.cinePose = null; L.t = 9; fireColumn(L); shock(L, '#f97316'); shock(L, '#fbbf24'); shock(L, '#fde68a'); burst(W3(L, 0.2), 18, 1.8, '#ffb347'); flash('ko'); cam.shake(2.6); sndAt(L, 'fHit', 1); shot({ dx: L.u, dz: L.v, zm: 1.3, lift: 0.5, az: 0, el: 0.5, rate: 3 }); }
    } else if (c.id === 'ippon') { // Judo R: camera từ trần nhìn thẳng xuống người bị đè, sàn lõm (vòng xung kích, bụi), chữ 一本, người thắng đứng dậy
      if (t < 2.5) {
        scale = 0.06;
        if (once(0)) { flash('ko'); cam.shake(2.4); shock(L, '#e2e8f0'); shock(L, '#93c5fd'); burst(W3(L, 0.1), 20, 1.7, '#e2e8f0'); sndAt(L, 'fHit', 1); showDmg(L, 2.6, '一本 IPPON!', 'chain'); }
        const k = easeIO(t / 2.5);
        shot({ dx: L.u, dz: L.v, zm: 1.5 + 0.5 * k, lift: 0.3, az: 0.6 * k * sd, el: 1.42, rate: Infinity, spin: true });
        if (t >= 1.0 && once(1)) { shock(L, '#93c5fd'); burst(W3(L, 0.1), 10, 1.2, '#e2e8f0'); }
      } else if (once(2)) wide();
    } else if (c.id === 'super') { // Nộ: nhuộm lửa, camera vòng thấp quanh người thắng đang gồng, cột lửa bùng ở cả hai, rồi hạ xuống toàn cảnh
      if (t < 2.2) {
        scale = 0.06;
        if (once(0)) { W.cinePose = ['superpose', 1]; flash('super'); cam.filter?.('sepia(0.7) saturate(2.6) hue-rotate(-15deg) contrast(1.1)'); fireColumn(W); shock(W, '#f97316'); }
        const k = easeIO(t / 2.2);
        shot({ dx: W.u, dz: W.v, zm: 2.1 - 0.5 * k, lift: 1.3 + W.y, az: (-0.8 + 2.2 * k) * sd, el: 0.08 + 0.2 * k, rate: Infinity, spin: true });
        const n = Math.floor(t / 0.35); if (n > c.k) { c.k = n; fireColumn(n % 2 ? L : W, 5); shock(n % 2 ? L : W, n % 2 ? '#fbbf24' : '#f97316'); if (c.clash) shock({ u: (W.u + L.u) / 2, v: L.v }, '#a78bfa'); cam.shake(0.8); }
      } else if (once(1)) { W.cinePose = null; cam.filter?.(''); flash('ko'); cam.shake(2.2); sndAt(L, 'fHit', 1); shock(L, '#f97316'); burst(W3(L, 0.5), 18, 1.8, '#ffb347'); wide(); }
    }
    if (t > 0.8 && !c.hint) { c.hint = 1; cineEl?.classList.add('skip'); } // hiện gợi ý bỏ qua khi đã cho bỏ qua
    if (t >= c.dur) endCine();
    return scale;
  }
  function W3(F, y) { return W(F.u, y + (F.y || 0), F.v); }
  // Sau mô phỏng (vị trí người bị hất / người thắng do cảnh đặt đã cập nhật): căn lại khung của góc máy hiện tại. Không lọt dải đen thì chuyển
  // mượt (tốc độ ≤ 8); đang lọt (người bị hất lên nhanh) thì đuổi nhanh (30) cho đầu không nằm sau dải đen quá vài khung.
  function cineReframe() {
    const c = cine; if (!c?.raw) return;
    const fresh = c.fresh; c.fresh = false; // khung này cảnh vừa đặt góc máy (có thể là cắt cảnh): căn theo vị trí mới nhưng giữ tốc độ của cảnh
    const o = fresh ? c.raw : { ...c.raw, rate: Math.min(c.raw.rate ?? 7, 8) }, f = cineFrame(o, c.W, c.L);
    cam.shot({ clip: 6, ...(f === o || fresh ? f : { ...f, rate: 30 }) });
  }
  function cineAfterSim() { if (!cine) return; if (cine.y != null) { cine.L.y = cine.y; cine.L.vy = 0; } if (cine.u != null) { cine.L.u = cine.u; cine.L.kbT = 0; } if (cine.wy != null) { cine.W.y = cine.wy; cine.W.vy = 0; } if (cine.wu != null) { cine.W.u = cine.wu; cine.W.kbT = 0; } } // giữ độ cao / vị trí người thua theo kịch bản (thắng trọng lực, đẩy lùi)
  function endRound(winner, how, by = '') { // by: đòn kết liễu (SKH key / 'super' / 'superAir' / 'clash') để chọn cảnh phim K.O.
    phase = 'roundEnd'; phaseT = 0; lastHow = how;
    if (wave) breakWave();
    wins[winner]++;
    const W = fighters[winner], L = fighters[1 - winner];
    if (winner === 0) hpSum += P.hp;
    W.state = 'win'; W.t = 0; W.atk = null;
    if (how === 'ko') { if (L.state !== 'down') L.t = 0; L.state = 'ko'; } // đang ngã thì giữ tiến độ ngã
    else { L.state = 'lose'; L.t = 0; cam.unfocus(); } // hết giờ giữa chiêu có cận cảnh: trả camera
    if (how !== 'ko') showMsg('HẾT GIỜ', '');
    else if (!simOn && (SKH[by] || ['super', 'superAir', 'clash'].includes(by) || MOVES[by]?.combo)) { ichiK = { W, L, by }; showMsg(''); flash('ichi'); } // 一撃: im lặng, quay chậm, trắng mờ rồi mới K.O. (khách thấy qua hiệu ứng 'fl' sẵn có)
    else koBoom(W, L, by);
  }
  function koBoom(W, L, by) { showMsg('K.O.', 'ko'); slowT = KO_SLOW_S; flash('ko'); cam.shake(2.2); shock(L, '#fca5a5'); if (cam.shot && !simOn) cinePending = { W, L, by }; } // mô phỏng: không cảnh phim (không kẹt roundEnd) // cảnh phim K.O. chạy khi cảnh Nộ (nếu có) xong
  function ichiQuiet() { ichiT = ICHI_S; music.duck(1, ICHI_S + 0.1); hush(); } // host / đấu máy / khách: tắt nhạc + tiếng 0,6 s
  function ichiBoom() { const k = ichiK; ichiK = null; if (!k) return; sndAt(k.L, 'fHit', 1, 1); burst(W3(k.L, 1.1), 12, 1.3, '#f8fafc'); koBoom(k.W, k.L, k.by); } // tiếng đòn dội lại + K.O.
  function stepFighter(F, dt) {
    const O = other(F);
    if (F.thrown && !F.launched) F.thrown = false; // bị quật nhưng bị đỡ / tóm / kéo xuống giữa chừng (launched đã gỡ): hết cờ quật
    F.t += dt; F.clock = (F.clock || 0) + dt;
    F.crouchPrev = F.crouchHeldWas; F.crouchHeldWas = !!F.crouchHeld; // phím S khung trước (đổi tầng đỡ)
    if (F.swT > 0) F.swT -= dt; // thanh thủ: khoảng hở đổi tầng đỡ, vỡ thủ, giữ đỡ lâu tự mòn, không đỡ thì hồi
    if (F.gbT > 0) { F.gbT -= dt; if (F.gbT <= 0) { F.gd = Math.max(F.gd, GB_REFILL); if (F.state === 'guardbreak') { F.state = 'idle'; F.t = 0; } } }
    if (F.state === 'block') { F.blkLast = F.clock; F.holdT += dt; if (F.holdT > GD_HOLD_S) gdDrain(F, GD_HOLD_DRAIN * dt); }
    else { F.holdT = 0; if (F.gbT <= 0 && F.gd < GD_MAX && F.clock - F.blkLast > GD_REGEN_DELAY) F.gd = Math.min(GD_MAX, F.gd + GD_REGEN * dt); }
    if (phase === 'fight') { count('t.fight', dt / 2); if (F.state === 'block') { count('t.block', dt); if (!F.wasBlk) count('n.blkseg'); } F.wasBlk = F.state === 'block'; } // thống kê mô phỏng: thời gian đấu (chia 2 vì gọi cho mỗi người) / thời gian đỡ
    if (F.counterQ) { F.counterQ = false; F.counterPre = -9; if (canCounter(F) && F.meter >= COUNTER_COST - 1e-6 && !isAI(F)) { startAttack(F, MOVES.counter); F.invulT = 0.25; showDmg(F, 2.3, 'PHẢN ĐÒN!', 'lv'); } } // H/J bấm sớm lúc giữ đỡ
    if (F.taunt > 0) F.taunt = F.state === 'idle' ? F.taunt - dt : 0; // nhịp khiêu khích chỉ khi đứng yên
    if (F.state === 'block' && F.blockHeld && !F.heldPrev) F.blockAt = F.clock; // bấm lại đỡ lúc còn khựng đỡ: tính lại mốc đỡ đúng lúc
    F.heldPrev = F.blockHeld;
    if (F.comboT > 0) { F.comboT -= dt; if (F.comboT <= 0) F.combo = 0; }
    if (F.invulT > 0) F.invulT -= dt;
    if (F.rest > 0) F.rest -= dt;
    if (F.dashCd) for (const k in F.dashCd) if (F.dashCd[k] > 0) F.dashCd[k] -= dt;
    for (const k in F.cd) if (F.cd[k] > 0) F.cd[k] -= dt;
    if (F.skillCd > 0) F.skillCd -= dt;
    if (F.dizzyImm > 0) F.dizzyImm -= dt;
    F.stunIdle += dt;
    if (F.stunIdle > STUN_IDLE && F.stun > 0) F.stun = Math.max(0, F.stun - STUN_DECAY * dt); // không bị đánh một lúc thì tỉnh dần
    // Trọng lực.
    if (F.y > 0 || F.vy > 0) {
      F.vy -= GRAV * dt; F.y += F.vy * dt;
      if (F.y <= 0) {
        F.y = 0; F.vy = 0; F.roped = false; F.ropeV = 0; F.airUsed = false; F.hiJump = false;
        if (F.state === 'jump') { F.state = 'idle'; F.t = 0; }
        if (F.state === 'atk' && F.atk?.air) { // đòn trên không chạm đất: hết pha trúng, vào thu thế, bỏ đòn nhẹ trên không đang chờ
          const m = F.atk; if (!m.keepT) F.t = Math.max(F.t, m.startup + m.active); F.hitDone = true; if (F.buffer?.air) F.buffer = null; // keepT (Judo khoá / cắt kéo trên không): tư thế ngã nằm chạy tiếp
          burst(W(F.u, 0.15, F.v), 4, 0.6, '#e2e8f0'); if (m.overhead) { shock(F, '#e2e8f0'); cam.shake(0.5); sndAt(F, 'fHit', 1); }
          if (m.quake) { // đấm xuống đất: sóng chấn động trúng người đứng gần trên sàn
            const O = other(F);
            shock(F, '#fbbf24'); shock(F, '#f97316'); burst(W(F.u, 0.2, F.v), 14, 1.4, '#fde68a'); cam.shake(1.8); flash('hit'); sndAt(F, 'fHit', 1);
            if (O.y <= 0.1 && !F.lastHitOk && Math.hypot(O.u - F.u, O.v - F.v) < m.quake && hittable(O)) landHit(F, O, QUAKE, Math.sign(O.u - F.u) || F.face);
          }
          if (m.key === 'stomp') { shock(F, '#e2e8f0'); cam.shake(1.0); }
        }
        if (F.launched) { F.launched = false; if (F.thrown) { F.thrown = false; F.flat = true; } if (!['ko', 'lose', 'win'].includes(F.state)) { F.state = 'down'; F.t = 0; } shock(F, '#fde68a'); burst(W(F.u, 0.3, F.v), 6, 0.8, '#e2e8f0'); cam.shake(0.9); sndAt(F, 'fHit', 1); } // rơi xuống đất: ngã
      }
    }
    // Đẩy lùi khi trúng / đỡ đòn.
    if (F.kbT > 0) { F.u += F.kbV * Math.min(dt, F.kbT); F.kbT -= dt; if (F.kbT <= 0 && F.bounce) { F.kbT = F.bounce.t; F.kbV = F.bounce.v; F.bounce = null; shock(F, '#ef4444'); cam.shake(1.0); } } // chạm dây: bật trả lại
    if (F.y <= 0 && (F.state === 'crouch' || (F.state === 'block' && F.low))) F.crouchAt = F.clock; // Taekwondo bật cao: mốc cúi gần nhất
    if (F.pinT > 0) stepPin(F, dt);
    switch (F.state) {
      case 'atk': {
        const mv = F.atk, dur = DUR(mv);
        if (mv.lunge && F.t < mv.startup + mv.active && F.y <= 0) F.u += F.face * (mv.lunge / (mv.startup + mv.active)) * dt; // lao người theo đòn (separate chặn không chồng hình)
        if (mv.hop && !F.hopped && F.t >= mv.startup - 0.1 && F.y <= 0) { F.hopped = true; F.vy = mv.hop; F.y = 0.01; } // bật người lên theo cú đá móc
        if (mv.hover && F.y > 0 && F.t < mv.startup + mv.active) { F.vy = Math.max(F.vy, 0.15); if (mv.drift) F.u += F.face * mv.drift * dt; } // gió lốc: lơ lửng, trôi tới theo đối thủ
        if (mv.multi && F.t >= mv.startup) { const i = Math.floor((F.t - mv.startup) / mv.every); if (i < mv.multi && i > F.mhit) { F.mhit = i; F.hitDone = false; } } // đòn nhiều nhát
        if (mv.air && F.y > 0) {
          if (F.t >= mv.startup && mv.dive && F.t <= mv.startup + mv.active && !(F.lastHitOk && F.hitDone && mv.bounce === false)) { F.vy = -mv.dive; F.u += F.face * mv.dash * dt; } // đá bay: lao chéo xuống (trong khung đòn; đòn không nảy lại thì chạm người là dừng lao)
          else if (F.t >= mv.startup && mv.fall && !F.fell) { F.fell = true; F.vy = -mv.fall; } // búa bổ: dộng thẳng xuống
          if (F.ropeV) F.u += F.ropeV * 0.5 * dt;
        }
        if (!F.hitDone && F.t >= mv.startup && F.t <= mv.startup + mv.active) {
          const dx = (O.u - F.u) * F.face;
          if (dx > -0.25 && dx <= mv.range + 0.1 && Math.abs(O.y - F.y) < (mv.ytol ?? 0.65) && hittable(O) && !evades(O, mv)) { // evades: cúi né đòn cao, nhảy né đòn thấp // đang tung chiêu Nộ / đứng dậy / lăn: bất tử; đang nằm: trúng được vài đòn
            if (O.state === 'atk' && O.atk?.parry && O.t >= 0.08 && O.t <= 0.3 && ['hi', 'air'].includes(lvlOf(mv))) { // age-uke: gạt bỏ đòn cao / trên không rồi đấm trả
              F.hitDone = true; O.hitDone = true; showDmg(O, 2.6, 'UKE!', 'chain'); sndAt(O, 'fBlock'); landHit(O, F, KA_UKE, O.face);
            } else if (mv.pin) startPin(F, O); // Judo kesa-gatame: đè giữ
            else if (mv.multi && mv.multiDmg) { const i = Math.max(0, F.mhit); landHit(F, O, { ...mv, ...(i > 0 ? mv.after : null), dmg: mv.multiDmg[i] ?? mv.dmg }); F.hitDone = true; } // đòn nhiều nhát có sát thương / cờ từng nhát
            else if (mv.multi) { const last = F.mhit === mv.multi - 1; landHit(F, O, last ? { ...mv, dmg: mv.lastDmg ?? mv.dmg + 3, kb: mv.lastKb ?? 1.1, knockdown: mv.lastKd ?? true } : mv); F.hitDone = true; } // nhát cuối gió lốc đẩy văng (lastDmg / lastKb / lastKd: đòn nhiều nhát riêng)
            else landHit(F, O);
          }
        }
        const cancelAt = mv.startup + mv.active + mv.recovery * 0.8;
        if (F.buffer && F.hitDone && F.lastHitOk && F.t >= cancelAt) { const nx = F.buffer; F.buffer = null; startAttack(F, nx); break; } // đòn trúng / bị đỡ: nối ở 80 % thu tay
        if (F.t >= dur) { if (mv.whiffKneel && !F.lastHitOk) F.kneelT = mv.whiffKneel; F.state = F.y > 0 ? 'jump' : 'idle'; F.t = 0; F.atk = null; F.rest = REST_S; /* morote-gari hụt: quỳ gối */ if (F.tauntNext && F.y <= 0) F.taunt = TAUNT_S; F.tauntNext = false; if (F.buffer && F.y > 0) { const nx = F.buffer; F.buffer = null; startAttack(F, nx); } } // trên đất: nghỉ REST_S rồi đòn chờ (nếu có) mới ra
        break;
      }
      case 'hit': if (!F.launched && F.t >= 0.3 && F.kbT <= 0 && F.y <= 0) { F.state = 'idle'; F.t = 0; } break; // chỉ về đứng khi đã chạm sàn
      case 'down': if (F.t >= DOWN_S) { F.state = 'rise'; F.t = 0; F.otg = 0; F.flat = false; } break;
      case 'roll': { // lăn trên sàn tới điểm đích, xong thì đứng thủ ngay
        const r = F.roll, k = Math.min(1, F.t / ROLL_S), e = 1 - (1 - k) * (1 - k);
        if (r) F.u = r.from + (r.to - r.from) * e;
        if (F.t >= ROLL_S) { F.state = 'idle'; F.t = 0; F.roll = null; F.invulT = Math.max(F.invulT, 0.2); F.face = Math.sign(O.u - F.u) || F.face; F.snapYaw = true; }
        break;
      }
      case 'dash': { // lướt nhanh theo hướng (ease-out), xong thì đứng thủ
        const r = F.dash, k = Math.min(1, F.t / DASH_S), e = 1 - (1 - k) * (1 - k);
        if (r) {
          let tu = clampU(r.u0 + r.du * DASH_U * e);
          // lướt xuyên qua đối thủ đứng sát dây: dừng trước mặt họ (không có chỗ đứng sau lưng, khỏi bị separate búng ngược)
          if (r.du && Math.sign(O.u - r.u0) === r.du && LIM - Math.abs(O.u) < SEP && Math.abs(O.v - F.v) < SEP && (tu - (O.u - r.du * SEP)) * r.du > 0) tu = Math.max(Math.min(tu, Math.max(F.u, O.u - r.du * SEP)), Math.min(F.u, O.u - r.du * SEP));
          F.u = tu; }
        if (F.t >= DASH_S) { F.state = 'idle'; F.t = 0; F.dash = null; }
        break;
      }
      case 'rise': if (F.t >= RISE_S) { F.state = 'idle'; F.t = 0; F.invulT = WAKE_INVUL; } break;
      case 'block': { const lo = !!F.crouchHeld || F.kneelT > 0; if (lo !== F.low) { const sw = F.blockHeld && !!F.crouchHeld !== !!F.crouchPrev; F.low = lo; if (sw) { F.swT = GD_SWITCH_S; gdDrain(F, GD_SWITCH); if (F.state !== 'block') break; } } } /* đổi tầng đỡ (bấm / thả S lúc vẫn giữ đỡ): hở 0,12 s, −5 thanh thủ; hết khuỵu gối / thả cả hai phím thì không phạt */ if (F.t >= 0 && !F.blockHeld) { F.state = F.crouchHeld ? 'crouch' : 'idle'; F.t = 0; } break; // đỡ đứng ↔ đỡ thấp theo phím S
      case 'guardbreak': F.dir = 0; break; // vỡ thủ: đứng lảo đảo, hết gbT thì về đứng (xem trên)
      case 'dizzy': if (F.t >= DIZZY_S) { F.state = 'idle'; F.t = 0; F.dizzyImm = DIZZY_IMMUNE; } break;
      case 'cast': castStep(F, dt); break;
      case 'jump': if (F.ropeV) F.u += F.ropeV * dt; else if (F.dir) F.u += F.dir * SPEED_F * 0.8 * dt; break; // nhảy có đà ngang (giữ A/D); bật dây thì lao ngược ra
      case 'idle': case 'walk': {
        if (F.buffer && F.rest <= 0 && phase === 'fight' && F.y <= 0 && !F.blockHeld) { const nx = F.buffer; F.buffer = null; startAttack(F, nx); break; } // đòn bấm trong lúc nghỉ
        if (F.blockHeld && F.y <= 0) { F.state = 'block'; F.t = 0; F.blockAt = F.clock; F.buffer = null; F.low = !!F.crouchHeld || F.kneelT > 0; break; } // blockAt: lúc bắt đầu đỡ (đỡ đúng lúc kỹ năng R); low: đỡ thấp (S + Shift)
        if ((F.crouchHeld || F.kneelT > 0) && F.y <= 0) { F.state = 'crouch'; F.t = 0; break; } // giữ S / ↓: cúi (khuỵu gối: bị ép cúi)
        if (F === B && duel && F.gu != null && performance.now() - F.guAt < GUEST_POS_MS) { // đấu người: khách tự đi trên máy mình (dự đoán), host kéo theo vị trí khách báo, tốc độ có trần (không dịch chuyển tức thời)
          let d = F.gu - F.u; const cap = SPEED_F * 1.3 * (F.slowT > 0 ? CALF_SLOW : 1) * dt;
          if (F.dir && Math.sign(d) === -F.dir) d = 0; // vị trí khách báo còn sau (vừa hết trúng đòn / ra đòn mà vẫn giữ phím): không kéo lùi, chờ khách đuổi kịp
          F.u += Math.max(-cap, Math.min(cap, d)); F.state = Math.abs(d) > 0.01 || F.dir ? 'walk' : 'idle';
        } else if (F.dir) {
          F.state = 'walk';
          const fwd = Math.sign(F.dir) === F.face; F.u += F.dir * (fwd ? SPEED_F : SPEED_B) * (F.slowT > 0 ? CALF_SLOW : 1) * dt; // tê chân (calf kick): đi chậm
        } else F.state = 'idle';
        break;
      }
      case 'crouch': { // cúi: không đi, quay mặt theo đối thủ; S + Shift = đỡ thấp; thả S là đứng ngay
        if (F.buffer && F.rest <= 0 && phase === 'fight' && !F.blockHeld) { const nx = F.buffer; F.buffer = null; startAttack(F, nx); break; }
        if (F.blockHeld) { F.state = 'block'; F.t = 0; F.blockAt = F.clock; F.buffer = null; F.low = true; break; }
        if (!F.crouchHeld && !(F.kneelT > 0)) { F.state = F.dir ? 'walk' : 'idle'; F.t = 0; }
        break;
      }
      default: break;
    }
    const holding = F.state === 'cast' && (F.cast?.g0 != null || (F.cast?.id === 'seiken' && F.cast.hitO)); // đã nắm người (kẹp cổ / tomoe-nage) tới hết chiêu: không quay mặt theo đối thủ bị hất qua đầu (nằm quay ngược)
    if (!holding && !['atk', 'down', 'rise', 'roll', 'dash', 'ko', 'win', 'lose', 'hit'].includes(F.state)) F.face = Math.sign(O.u - F.u) || F.face;
    F.u = Math.max(-LIM, Math.min(LIM, F.u));
    F.v = 0; // trục sâu đã khoá
    if (F.state !== 'block') F.low = false;
    if (F.slowT > 0) F.slowT -= dt;
    if (F.kneelT > 0 && F.state !== 'hit') F.kneelT -= dt; // khuỵu gối đếm sau khi hết khựng
  }
  function separate(dt) {
    if (fighters.some((F) => (F.state === 'cast' && F.cast?.g0 != null && !F.cast.done) || F.pinT > 0)) return; // đang kẹp cổ / nắm áo: castStep tự đặt khoảng cách, không đẩy ra (khỏi trượt lùi cả hai)
    const du = B.u - P.u, dv = B.v - P.v, ad = Math.hypot(du, dv);
    if (ad >= SEP || Math.abs(P.y - B.y) > 0.9 || P.state === 'roll' || B.state === 'roll' || P.state === 'dash' || B.state === 'dash' || (P.thrown && P.launched) || (B.thrown && B.launched)) return; // bị quật đang bay: bay qua người quật // đang lăn: lăn xuyên qua dưới chân đối thủ
    const push = Math.min((SEP - ad) / 2, 6 * dt); // đẩy mượt tối đa 6 m/s mỗi bên (rơi trúng đầu sau khi lộn dây không bị búng)
    const sgn = du >= 0 ? 1 : -1, nu = ad > 1e-4 ? du / ad : sgn, nv = ad > 1e-4 ? dv / ad : 0; // hướng tách trên mặt sàn 2D
    P.u -= push * nu; B.u += push * nu; P.v -= push * nv; B.v += push * nv;
    P.v = 0; B.v = 0;
    const sepU = Math.sqrt(Math.max(0, SEP * SEP - (B.v - P.v) ** 2)); // khoảng ngang cần khi bị dồn vào dây
    if (P.u < -LIM) { P.u = -LIM; if (Math.abs(B.u - P.u) < sepU) B.u = -LIM + sepU * sgn; }
    if (B.u > LIM) { B.u = LIM; if (Math.abs(B.u - P.u) < sepU) P.u = LIM - sepU * sgn; }
    if (P.u > LIM) { P.u = LIM; if (Math.abs(B.u - P.u) < sepU) B.u = LIM - sepU; }
    if (B.u < -LIM) { B.u = -LIM; if (Math.abs(B.u - P.u) < sepU) P.u = -LIM + sepU; }
  }

  // ---- Bot: S là người do máy điều khiển, T là đối thủ, st là trạng thái riêng của bộ não đó (mô phỏng cân bằng dùng hai bộ não) ----
  const mkBrain = () => ({ timer: 0, blockT: 0, crouchT: 0, moveT: 0, dir: 0, airT: 0, streak: 0, castSeen: null });
  const UNBLOCKABLE = new Set(['scissor', 'seoi', 'tk540', 'seiken']); // (seiken chỉ đỡ đúng lúc được) // kỹ năng không đỡ được: bot né bằng cách bước lệch hàng
  const brainB = mkBrain(), brainP = mkBrain();
  // Phản xạ của bot thang (lv > 0, từ 27/10 cả Rocky lv 0,264; mô phỏng lv 0 không dùng), xét mỗi bước 1/50 s, không tăng máu / sát thương / tốc độ — chỉ chơi
  // khéo hơn: (1) đỡ khi thấy đòn ra (phản xạ 0,22 − 0,12·lv s, xác suất 0,15 + 0,4·lv mỗi đòn; đòn không đỡ được thì lùi né);
  // Ngưỡng thấy đòn lệch ngẫu nhiên dưới một khung (1/60 s): không có thì thời gian theo bước khung làm độ khó nhảy bậc ~100 Elo khi ngưỡng
  // vượt mốc bước (lv 0,75 / 0,83 / 0,92 / 1), không chỉnh lv mịn được (hiệu chỉnh thang bot 27/10).
  // (2) bắt đòn hụt: đối thủ ra đòn trượt đang thu tay trong tầm → đánh ngay (0,15 + 0,5·lv); (3) đánh chặn: đối thủ nhảy vào sắp chạm
  // đất trong tầm → đấm hạ (0,1 + 0,6·lv, một lần mỗi cú nhảy); (4) đủ nộ, đối thủ đứng trong 3 m → tung Nộ (0,3·lv mỗi giây).
  function reflex(S, T, st, lv, dist, toward) {
    const free = ['idle', 'walk', 'crouch'].includes(S.state) || (S.state === 'block' && S.t >= 0 && st.blockT <= 0);
    const canStrike = free && !(S.rest > 0);
    if (!free || S.y > 0.05) return false;
    if (T.state === 'atk' && T.atk && st.seenAtk !== T.lastAt && T.t >= Math.max(0.1, 0.22 - 0.12 * lv) - Math.random() / 60 && T.t < T.atk.startup && dist < T.atk.range + 0.45) {
      st.seenAtk = T.lastAt;
      const l = lvlOf(T.atk), left = T.atk.startup + T.atk.active - T.t + 0.12;
      if (T.atk.grab) { if (Math.random() < lp(0.15, 0.4, lv)) { if (Math.random() < 0.5) tryJump(S); else if (canStrike) startAttack(S, pick(S, 'jab')); st.timer = Math.max(st.timer, 0.3); return true; } return false; } // đòn ném: không đỡ, nhảy hoặc đánh nhanh
      if (l === 'hi' && !T.atk.skill && Math.random() < lp(0.15, 0.35, lv)) { st.crouchT = left; S.crouchHeld = true; S.blockHeld = false; st.blockT = 0; S.dir = 0; st.moveT = 0; st.timer = Math.max(st.timer, left); return true; } // đòn cao: cúi né
      if (Math.random() < lp(0.15, 0.4, lv)) {
        if (l === 'low') { if (Math.random() < 0.5) { st.crouchT = left; S.crouchHeld = true; st.blockT = left; S.blockHeld = true; S.dir = 0; st.moveT = 0; } else tryJump(S); } // đòn thấp: đỡ thấp hoặc nhảy
        else if (T.atk.overhead) { st.dir = -toward; st.moveT = 0.3; S.blockHeld = false; } // đòn phá thủ: lùi khỏi tầm
        else if ((S.gd ?? GD_MAX) < 35) { st.dir = -toward; st.moveT = 0.35; S.blockHeld = false; } // thủ đã mòn: lùi khỏi tầm thay vì đỡ tiếp
        else { st.blockT = left; S.blockHeld = true; S.crouchHeld = false; st.crouchT = 0; S.dir = 0; st.moveT = 0; }
        st.timer = Math.max(st.timer, st.blockT > 0 ? st.blockT : 0.3);
        return true;
      }
    }
    if (T.state === 'atk' && T.atk && !T.hitDone && st.punish !== T.lastAt && T.t > T.atk.startup + T.atk.active && dist < 1.35) { // đòn trượt: phản công
      st.punish = T.lastAt;
      if (canStrike && Math.random() < lp(0.15, 0.5, lv)) { S.blockHeld = false; st.blockT = 0; startAttack(S, !(S.cd.hkick > 0) && dist > 1.0 ? styleMove(S, 'hkick') : pick(S, 'jab')); st.timer = 0.35; return true; }
    }
    if ((T.state === 'jump' || (T.state === 'atk' && T.atk?.air)) && T.y > 0.05 && T.vy < 0 && T.y < 0.6 && dist < 1.25 && hittable(T) && !st.antiAir) { // đối thủ nhảy vào (không phải bị hất lên) sắp chạm đất
      st.antiAir = true;
      const aa = crouchYU(S, 'hook'); // S + Y bật lên: đòn chống người nhảy vào của môn
      if (canStrike && aa && !(S.cd.hook > 0) && Math.random() < lp(0.3, 0.3, lv)) { S.blockHeld = false; st.blockT = 0; S.nextChain = null; startAttack(S, aa); st.timer = 0.45; return true; }
      if (canStrike && Math.random() < lp(0.1, 0.6, lv)) { S.blockHeld = false; st.blockT = 0; startAttack(S, pick(S, 'jab')); st.timer = 0.35; return true; }
    }
    if (T.y <= 0.05) st.antiAir = false;
    if (S.meter >= SUPER_COST - 1e-6 && (S.style === 'wc' ? dist >= 2 && dist <= 4 && T.y <= 0.05 && T.state !== 'dash' : dist < 3) && !['down', 'rise', 'roll', 'super'].includes(T.state) && Math.random() < 0.3 * lv * SIM_H && startSuper(S)) { st.timer = 1; return true; }
    return false;
  }
  // Bot dùng combo nhảy / cúi của môn khi có dịp (mỗi lần mở cửa sổ xét một lần, xác suất 0,45 + 0,3·lv); bị đè thì Shift thoát.
  function botCombo(S, T, st, lv) {
    if (S.pinBy && S.state === 'down') { if (S.meter >= BREAK_COST - 1e-6 && Math.random() < 0.03 * (1 + lv)) escapePin(S); return true; }
    const free = ['idle', 'walk', 'crouch'].includes(S.state) || (S.state === 'atk' && S.t > S.atk.startup + S.atk.active);
    if (!free || S.y > 0.05) return false;
    const ck = comboKey(S);
    if (ck && S.cbo && !S.cbo.tried) {
      S.cbo.tried = true;
      if (Math.random() < lp(0.45, 0.3, lv) && !(ck === 'hook' && S.cd.hook > 0)) { S.crouchHeld = false; st.crouchT = 0; tryAttack(S, ck === 'hook' ? styleMove(S, 'hook') : pick(S, 'kick')); st.timer = Math.max(st.timer, 0.4); return true; }
      return false;
    }
    if (S.style === 'wc' && S.wcSeq && S.wcTry !== S.wcAt && (S.clock || 0) - S.wcAt < 0.5 && Math.abs(T.u - S.u) < 1.1) { // Vịnh Xuân: H → S + H (khi đối thủ đỡ đứng) → H
      S.wcTry = S.wcAt;
      if (Math.random() < lp(0.45, 0.3, lv)) {
        if (S.wcSeq === 'HL') { S.crouchHeld = false; st.crouchT = 0; S.nextChain = null; tryAttack(S, pick(S, 'jab')); }
        else if (S.wcSeq === 'H' && T.state === 'block' && !T.low) { st.crouchT = 0.2; S.crouchHeld = true; S.nextChain = null; tryAttack(S, lowJabOf(S)); }
        else return false;
        st.timer = Math.max(st.timer, 0.3); return true;
      }
    }
    return false;
  }
  function think(S, T, st, dt) {
    if (phase !== 'fight') { S.dir = 0; S.crouchHeld = false; S.blockHeld = false; return; }
    const lv = lvOf(S);
    if (botCombo(S, T, st, lv)) return; // độ khó theo bậc thang bot (0,264 = Rocky … 0,694 = Takeshi … 1,408 = Vô Danh; bảng spec 7b.6)
    if (S.state === 'hit' && (heldBy(T) || (!S.launched && T.combo >= 2 && T.comboT > 0)) && Math.random() < 0.005 * round * (1 + 3 * lv) && tryBreak(S)) return; // bot phá combo (hiệp sau phá nhiều hơn; 0.015 thì gần như không ra nổi chuỗi 5 đòn)
    const dist = Math.abs(T.u - S.u), toward = Math.sign(T.u - S.u) || -1;
    if (S.state === 'down' && S.y <= 0.05 && S.t >= 0.2 && S.t < 0.5 && dist < 1.8 && !S.rollTried) { S.rollTried = true; if (Math.random() < 0.2 + 0.12 * round + 0.3 * lv) tryRoll(S, 0); } // nằm mà bị áp sát: có lúc lăn thoát
    if (S.state !== 'down') S.rollTried = false;
    if (S.y <= 0.05) st.airSup = false; else if (S.state === 'jump' && S.y > 0.3 && !st.airSup && S.meter >= SUPER_COST - 1e-6 && dist < 1.6 && !['down', 'rise', 'roll', 'super'].includes(T.state)) { st.airSup = true; if (Math.random() < lp(0.15, 0.1, lv) && startSuper(S)) { st.timer = 1; return; } } // Nộ trên không (Phượng hoàng giáng thế): mỗi lần nhảy tung 1 lần thử
    if (S.state === 'jump' && st.airT > 0) { st.airT -= dt; if (st.airT <= 0 && !S.airUsed && S.y > 0.2) { S.airUsed = true; const pool = ['airkick', 'stomp', 'pound', 'airjab'].map((k) => airMove(S, AIR_KEY[k])).filter((m) => !(AIR_CD[m.key] && S.cd[AIR_CD[m.key]] > 0)); const m = pool[Math.floor(Math.random() * pool.length)]; if (m) { if (AIR_CD[m.key]) S.cd[AIR_CD[m.key]] = MOVES[AIR_CD[m.key]].cd; startAttack(S, m); } } } // nhảy vào rồi ra đòn trên không
    if (S.state === 'block' && S.t < 0 && S.meter >= COUNTER_COST - 1e-6 && dist < 1.4 && Math.random() < 0.012 * round * (1 + 2 * lv)) { startAttack(S, MOVES.counter); S.invulT = 0.25; showDmg(S, 2.3, 'PHẢN ĐÒN!', 'lv'); return; } // phản đòn khi bị dồn
    const skill = Math.min(0.85, 0.22 + round * 0.12 + 0.12 * lv); // xác suất đỡ đòn: hiệp 1 34 %, hiệp 3 58 % (+12 % ở lv 1)
    // Đối thủ vừa tung kỹ năng R trong tầm (phản ứng sau ~0,1 s, mỗi chiêu một lần): đỡ được thì đỡ, chiêu không đỡ được (kẹp cổ,
    // nắm áo) thì lướt lùi (bất tử khi lướt) hoặc lùi. Xác suất 0,25 + 0,5·lv (Rocky ≈ 38 %, lv 1: 75 %).
    if (T.state === 'cast' && T.cast && T.cast !== st.castSeen && T.cast.t > 0.1 && dist < 3.4 && ['idle', 'walk', 'block'].includes(S.state) && !(S.state === 'block' && S.t < 0)) {
      st.castSeen = T.cast;
      if (Math.random() < lp(0.25, 0.5, lv)) {
        const back = toward > 0 ? 'L' : 'R';
        if (lv > 0 && T.cast.id !== 'tk540' && T.cast.id !== 'seiken' && Math.random() < lp(0.3, 0.4, lv) && tryDash(S, back)) { /* bậc cao: lướt lùi né kỹ năng (lốc xoáy thì chờ đúng lúc, nhánh dưới) */ }
        else if (UNBLOCKABLE.has(T.cast.id)) { if (T.cast.id === 'seoi' && Math.random() < 0.5 && canAct(S)) tryJump(S); else if (T.cast.id === 'tk540' || T.cast.id === 'seiken') { st.tkDash = T.cast; S.blockHeld = false; } // lốc xoáy / nhất kích: chờ đúng lúc mới né // lốc xoáy: chờ tới lúc hút (~0,27 s) mới lướt lùi
          else if (T.cast.id === 'scissor' && Math.random() < 0.4 && canAct(S)) { st.crouchT = 1.1; S.crouchHeld = true; S.dir = 0; st.moveT = 0; st.timer = Math.max(st.timer, 1.1); } else if (!tryDash(S, back)) { st.dir = -toward; st.moveT = 0.5; } S.blockHeld = false; } // không đỡ được: lướt lùi (Judo R: có lúc nhảy né), sát dây thì lùi
        else { st.blockT = 0.9; S.blockHeld = true; S.dir = 0; st.moveT = 0; st.timer = Math.max(st.timer, 0.9); } // giữ đỡ hết chiêu (lượt quyết định kế không nhả)
      }
    }
    if (wave && wave.D === S && st.waveSeen !== wave) { // sóng chưởng bay tới (còn < 1,3 m): kịp thấy (0,45 + 0,45·lv) thì nhảy qua (0,35 + 0,4·lv), không thì đỡ
      const d = (S.u - wave.u) * wave.dir;
      if (d > 0 && d < 1.3) {
        st.waveSeen = wave;
        if (Math.random() > lp(0.45, 0.45, lv)) { /* không kịp phản ứng */ }
        else if (Math.random() < lp(0.35, 0.4, lv) && canAct(S) && S.y <= 0.05) { S.blockHeld = false; st.blockT = 0; S.crouchHeld = false; st.crouchT = 0; tryJump(S); }
        else { st.blockT = 0.5; S.blockHeld = true; S.dir = 0; st.moveT = 0; st.timer = Math.max(st.timer, 0.5); }
      }
    }
    if (st.tkDash) { if (T.cast !== st.tkDash || T.state !== 'cast') st.tkDash = null; else if (T.cast.t >= (T.cast.id === 'seiken' ? 0.33 : 0.27)) { const jump = T.cast.id === 'seiken' && Math.random() < 0.5 && canAct(S); st.tkDash = null; if (jump) tryJump(S); else if (!tryDash(S, toward > 0 ? 'L' : 'R')) { st.dir = -toward; st.moveT = 0.5; } } } // Karate R: nhảy (đòn ngang thân) hoặc lướt ngay trước lúc chém
    if (st.crouchT > 0) { st.crouchT -= dt; S.crouchHeld = st.crouchT > 0; } else S.crouchHeld = false; // cúi né / đỡ thấp trong một lúc
    if (st.blockT > 0) { st.blockT -= dt; S.blockHeld = st.blockT > 0; }
    if (S.state === 'block' && (S.holdT || 0) > 1.2) { st.blockT = 0; S.blockHeld = false; } // bot không giữ đỡ quá 1,2 s liền
    if (st.moveT > 0) { st.moveT -= dt; S.dir = st.moveT > 0 ? st.dir : 0; }
    if (lv > 0 && reflex(S, T, st, lv, dist, toward)) return; // bậc cao: phản xạ theo tình huống từng bước (không chờ nhịp quyết định)
    st.timer -= dt;
    if (st.timer > 0) return;
    st.timer = Math.max(0.18, (0.26 + Math.random() * 0.3) * (1 - 0.2 * lv)); // bậc cao phản ứng nhanh hơn
    if (!['idle', 'walk', 'crouch', 'block'].includes(S.state) || (S.state === 'block' && S.t < 0)) return; // đang choáng đỡ thì chưa ra đòn (như người chơi)
    const pAttacking = T.state === 'atk' && T.t < T.atk.startup + T.atk.active;
    if (botSkill(S, T, dist)) { st.timer = 0.4; return; }
    if (T.state === 'atk' && T.atk?.grab && T.t < T.atk.startup && dist < 1.3) { if (Math.random() < 0.5) tryJump(S); else startAttack(S, pick(S, 'jab')); st.timer = 0.35; return; } // tomoe-nage (không đỡ được): nhảy hoặc đánh nhanh
    if (pAttacking && dist < 1.7 && Math.random() < skill) {
      const l = lvlOf(T.atk), d = 0.35 + Math.random() * 0.2;
      if (l === 'hi' && Math.random() < 0.4) { st.crouchT = d; S.crouchHeld = true; S.dir = 0; st.moveT = 0; return; } // đòn cao: có lúc cúi né thay vì đỡ
      if (l === 'low') { if (Math.random() < 0.5) { st.crouchT = d; S.crouchHeld = true; st.blockT = d; S.blockHeld = true; S.dir = 0; st.moveT = 0; } else tryJump(S); return; } // đòn thấp: đỡ thấp hoặc nhảy
      st.blockT = d; S.blockHeld = true; S.dir = 0; st.moveT = 0; return;
    }
    const aa = crouchYU(S, 'hook');
    if (aa && (T.state === 'jump' || (T.state === 'atk' && T.atk?.air)) && T.y > 0.2 && T.vy < 0 && dist < 1.4 && !(S.cd.hook > 0) && S.rest <= 0 && Math.random() < lp(0.3, 0.3, lv)) { S.nextChain = null; startAttack(S, aa); st.timer = 0.45; return; } // người nhảy vào: S + Y bật lên
    if (T.state === 'atk' && T.atk?.parry && T.t < 0.32) { st.timer = 0.2; return; } // age-uke đang gạt: không đánh vào
    if (ducking(T) && dist < 1.3 && S.rest <= 0 && Math.random() < 0.6) { if (Math.random() < 0.65) startAttack(S, MOVES.uppercut); else { st.dir = toward; S.dir = toward; tryJump(S); st.moveT = 0.5; st.airT = 0.12 + Math.random() * 0.12; } st.timer = 0.45; return; } // đối thủ đang cúi: móc lên hoặc nhảy vào
    if (T.state === 'down' && hittable(T) && dist < 1.25 && Math.random() < 0.25 + 0.1 * round) { startAttack(S, MOVES.kick); st.timer = 0.45; return; } // có lúc đá người đang nằm
    if (['down', 'rise'].includes(T.state)) { st.dir = -toward; st.moveT = 0.25; return; } // còn lại lùi cho đối thủ đứng dậy
    if (S.style === 'wc' && S.meter >= SUPER_COST - 1e-6 && dist >= 2 && dist <= 4 && T.y <= 0.05 && !['down', 'rise', 'roll', 'dash'].includes(T.state) && Math.random() < 0.35 && startSuper(S)) { st.timer = 1; return; } // Vịnh Xuân: phóng sóng chưởng từ xa
    if (dist > 1.45) {
      const r = Math.random();
      if (r < 0.7) { st.dir = toward; st.moveT = 0.3 + Math.random() * 0.3; }
      else if (r < 0.8) { st.dir = toward; S.dir = toward; if (S.style === 'tkd' && Math.random() < 0.25) S.crouchAt = S.clock; tryJump(S); st.moveT = 0.6; st.airT = S.hiJump ? 0.08 + Math.random() * 0.12 : 0.12 + Math.random() * 0.16; } // bật cao lên nhanh hơn: ra đòn sớm hơn cho đúng tầm cao // nhảy vào + đòn trên không (Taekwondo có lúc cúi rồi bật cao)
      else { st.dir = 0; st.moveT = 0; }
      return;
    }
    S.blockHeld = false;
    if (Math.abs(S.u) > LIM - 0.4 && Math.sign(S.u) === -toward && Math.random() < 0.22) { S.dir = Math.sign(S.u); if (ropeJump(S)) { st.airT = 0.35; return; } S.dir = 0; } // bị dồn sát dây: bật dây lộn qua đầu
    const r = Math.random();
    if (T.state === 'block' && (T.holdT || 0) >= 0.6 && S.rest <= 0 && (T.gd ?? GD_MAX) >= 35 && Math.random() < lp(0.4, 0.4, lv)) { // đối thủ thủ lâu: đổi tầng đòn (đỡ thấp → nhảy vào đánh; đỡ đứng → đòn thấp); thủ đã mòn (< 35) thì dồn đòn thường cùng tầng ở dưới
      if (T.low && canAct(S)) { st.dir = toward; S.dir = toward; tryJump(S); st.moveT = 0.5; st.airT = 0.12 + Math.random() * 0.12; st.timer = 0.45; return; }
      const lm2 = Math.random() < 0.5 ? lowMove(S) : lowJabOf(S); if (lm2 && dist < lm2.range) { S.nextChain = null; startAttack(S, lm2); st.timer = 0.4; return; }
    }
    const aggro = 0.38 + round * 0.09 + 0.08 * lv; // hiệp 1: 47 %, hiệp 3: 65 % số lần quyết định là ra đòn (+8 % ở lv 1)
    if (st.streak >= 3 + Math.floor(2 * lv + Math.random())) { /* trung bình 3 + 2·lv đòn, tăng liên tục theo lv (Math.round làm độ khó nhảy bậc ở lv 0,25 / 0,75 / 1,25) */ st.streak = 0; st.dir = -toward; st.moveT = 0.4 + Math.random() * 0.3; return; } // ra 3 đòn liền thì lùi lấy nhịp, cho người chơi thở
    if (r < aggro && S.rest > 0) return; // vừa thu tay: nghỉ như người chơi
    if (r < aggro) {
      st.streak++;
      // Mọi môn ra đòn theo chuỗi H / J của môn mình (pick), cộng Y / U; không ra đòn chung đấm thẳng / đá tạt ngoài chuỗi.
      const lr = Math.random(), cu = crouchYU(S, 'hkick'), lm = lr < 0.08 ? (cu && !(S.cd.hkick > 0) ? cu : null) : lr < 0.18 ? lowMove(S) : lr < 0.28 ? lowJabOf(S) : null; // ~8 % S + U (hết hồi), ~10 % S + J, ~10 % S + H của môn mình
      if (lm && dist < lm.range) { S.nextChain = null; startAttack(S, lm); st.timer = Math.max(0.18, (0.5 + Math.random() * 0.45) * (1 - 0.25 * lv)); return; }
      const pool0 = S.meter >= SUPER_COST - 1e-6 && S.style !== 'wc' && Math.random() < 0.3 ? ['special'] : dist > 1.1 ? ['kick', 'kick', 'hkick', 'jab'] : ['jab', 'jab', 'kick', 'kick', 'hook', 'hkick'];
      const pool = pool0.filter((k) => !(MOVES[k].cd && S.cd[k] > 0)); // đòn đang hồi chiêu thì bỏ
      if (!pool.length) return;
      const mv = styleMove(S, pool[Math.floor(Math.random() * pool.length)]);
      if (mv.key === 'special') { if (startSuper(S)) st.timer = 1; return; } // không tung được thì thôi (không rơi xuống đòn đấm thường tốn nộ)
      if (mv.key !== 'jab' && mv.key !== 'kick') S.nextChain = null; // đòn ngoài chuỗi: bỏ chuỗi chờ cũ
      startAttack(S, mv.key === 'jab' || mv.key === 'kick' ? pick(S, mv.key) : mv); // mở chuỗi combo / Y U theo môn
      st.timer = Math.max(0.18, (0.5 + Math.random() * 0.45) * (1 - 0.25 * lv)); // nghỉ một nhịp sau khi ra đòn, không dồn liên tục (bậc cao nghỉ ngắn)
    } else if (r < aggro + 0.18) {
      st.streak = 0; st.dir = -toward; st.moveT = 0.25 + Math.random() * 0.2; }
    else if (r < aggro + 0.28) { st.blockT = 0.3; S.blockHeld = true; }
    else { st.dir = 0; st.moveT = 0; }
  }

  // ---- Pose & vị trí 3D ----
  function choosePose(F) { // tư thế theo trạng thái, rồi đổi theo môn võ của người đó
    const r = choosePoseBase(F), m = STYLE_BY[F.style]?.map;
    if ((F.state === 'atk' && F.atk?.own) || (F.state === 'super' && sup?.kind !== 'air' && SUPER_BY_STYLE[sup?.A?.style])) return r; // đòn riêng của môn / chuỗi Nộ theo môn: tư thế đã đúng môn
    return m && m[r[0]] ? [m[r[0]], r[1]] : r;
  }
  function choosePoseBase(F) {
    const st = F.state;
    if (st === 'super') {
      if (!sup || sup.stage === 'whiff') return ['stance', 0];
      if (sup.stage === 'clash') {
        const s = sup;
        if (s.t < CLASH_IN) return ['dash', 0];
        if (s.t >= CLASH_FINAL) return ['cross', Math.min(1, (s.t - CLASH_FINAL) / 0.3)];
        const i = Math.floor((s.t - CLASH_IN) / CLASH_BEAT), lu = (s.t - CLASH_IN - i * CLASH_BEAT) / CLASH_BEAT;
        return F === (i % 2 === 0 ? s.A : s.D) ? [CLASH_POSES[i % CLASH_POSES.length], lu] : ['block', 0];
      }
      if (sup.stage === 'flash' && sup.wave === 1) return ['wcwave', 0.5 * Math.min(1, sup.t / WAVE_WIND)]; // gồng sóng chưởng
      if (sup.stage === 'flash') return ['superpose', Math.min(1, sup.t / SUPER_FLASH)];
      if (sup.stage === 'rush') return [sup.kind === 'air' ? 'divekick' : 'dash', 0.6];
      if (F !== sup.A) return ['stance', 0];
      const HITS = superHits(); let h = HITS[0]; for (const x of HITS) if (sup.t >= x.at && !x.cont) h = x;
      return [h.pose, Math.min(1, (sup.t - h.at) / h.len)];
    }
    if (F.thrown && F.launched && F.y > 0.02) return ['thrown', Math.min(1, F.t / 0.88)]; // đang bị quật: lộn người trên không
    if (st === 'atk' && F.atk.key === 'wcWave') return ['wcwave', 0.5 + 0.5 * Math.min(1, F.t / DUR(F.atk))]; // thu chưởng sau khi phóng sóng
    if (st === 'atk' && F.atk.key === 'superEnd' && F.style === 'judo') return ['jdkesa', 0.5 + 0.5 * Math.min(1, F.t / DUR(F.atk))]; // sau Nộ Judo: nằm rồi bật dậy (khách cũng suy ra được)
    if (st === 'atk' && F.atk.key === 'jdKesa') { const sa = F.atk.startup + F.atk.active; return ['jdkesa', F.t <= sa ? 0.5 * (F.t / sa) : 0.5 + 0.5 * Math.min(1, (F.t - sa) / F.atk.recovery)]; } // đè giữ: nằm đè (giữa tư thế) rồi đứng dậy
    if (st === 'atk') return [F.atk.pose, Math.min(1, F.t / DUR(F.atk))];
    if (st === 'hit' && F.launched) return ['fly', Math.min(1, F.t / 0.6)];
    if (st === 'hit') return [F.hitKind === 'body' ? 'hitbody' : 'hit', Math.min(1, F.t / 0.35)];
    if (st === 'down') return ['down', F.flat ? 1 : Math.min(1, F.t / 0.3)]; // bị quật: đã nằm ngửa sẵn
    if (F.cinePose) return F.cinePose; // cảnh phim K.O. đặt tư thế riêng
    if (st === 'ko') return ['down', F.flat ? 1 : Math.min(1, F.t / 0.35)];
    if (st === 'rise') return ['rise', Math.min(1, F.t / RISE_S)];
    if (st === 'roll') return [F.roll?.back ? 'rollb' : 'roll', Math.min(1, F.t / ROLL_S)];
    if (st === 'dash') return ['dash', 0.6];
    if (st === 'block') return [F.low ? 'crouchblock' : 'block', F.t < 0 ? Math.min(1, -F.t / 0.3) : 0];
    if (st === 'crouch') return ['crouch', 0]; // vừa đỡ được đòn: giật người (u giảm dần theo choáng đỡ)
    if (st === 'dizzy' || st === 'guardbreak') return ['dizzy', 0]; // vỡ thủ: lảo đảo như choáng
    if (st === 'cast' && F.cast) {
      const c = F.cast;
      if (typeof c.p === 'string') return [c.p, Math.max(0, Math.min(1, (c.t - (+c.p0 || 0)) / (+c.pl || 1)))]; // tư thế castStep đặt (khách: theo bản host)
    }
    if (st === 'win') return winPoseOf(F); // tư thế thắng theo môn
    if (st === 'lose') return ['lose', 0];
    if (F.roped && (F.y > 0 || F.vy > 0)) return ['ropeflip', Math.min(1, F.t / ((2 * ROPE_V) / GRAV))];
    if (F.y > 0 || F.vy > 0) return ['jump', 0];
    if (st === 'walk') return ['walk', 0];
    if (st === 'idle' && F.taunt > 0) return ['kbtaunt', 1 - F.taunt / TAUNT_S];
    return ['stance', 0];
  }
  function applyPose(F, dt) {
    const [pose, u] = choosePose(F);
    F.pose = pose; F.poseU = u;
    const ch = chOf(F);
    ch.fightU = u; ch.fightStyle = F.style; // world.js: thế thủ / dấu ấn đòn theo môn
    const w = anchor.position;
    ch.root.position.set(w.x + F.u, RING_H + F.y, w.z + F.v);
    const rk = (performance.now() / 1000 - (F.ropeVisAt ?? -9)) / ROPE_SAG_S; if (rk >= 0 && rk < 1) ch.root.position.x -= Math.sign(F.u) * ROPE_BACK * Math.sin(Math.PI * rk); // chạm dây: bật lại 0,3 m (chỉ hình)
    // Quay mặt về phía đối thủ trên mặt sàn: chủ yếu ngang (theo F.face), nghiêng tối đa ~50° khi lệch hàng; quay mượt.
    const O = other(F), want = Math.atan2(F.face * Math.max(Math.abs(O.u - F.u), 0.9), O.v - F.v);
    let dy = want - F.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    F.yaw += dy * (F.snapYaw ? 1 : Math.min(1, (dt || 0.016) * 14)); F.snapYaw = false;
    ch.root.rotation.y = F.yaw;
    const fl = flipOf(F); // Vovinam R: cả hai lộn quanh cổ người bị kẹp (quay quanh trục z của thế giới, sau khi quay mặt)
    if (fl) {
      const ca = Math.cos(fl.a), sa = Math.sin(fl.a), [bx, by] = fl.b;
      ch.root.rotation.order = 'ZYX'; ch.root.rotation.z = fl.a + fl.p;
      ch.root.position.set(w.x + fl.pu + bx * ca - by * sa, RING_H + fl.py + bx * sa + by * ca, w.z + F.v);
      F.flipOn = true;
    } else if (F.flipOn) { F.flipOn = false; ch.root.rotation.z = 0; ch.root.rotation.order = 'XYZ'; }
  }
  // Góc lộn và vị trí gốc so với tâm lộn của F trong Vovinam R (người tung hoặc người bị kẹp), null nếu không lộn. Suy từ cast nên khách cũng vẽ được.
  function flipOf(F) {
    const A = F.state === 'cast' ? F : other(F), c = A.cast;
    if (A.state !== 'cast' || !c || c.id !== 'scissor' || c.g0 == null || c.done || !Number.isFinite(c.pu) || (A !== F && F.state !== 'hit')) return null;
    const tau = Math.max(0, c.t - c.g0);
    return { a: -A.face * vvAng(tau), pu: c.pu, py: vvPy(tau), b: A === F ? [-A.face * 0.2, -0.05] : [A.face * 0.35, -1.4], p: A === F ? A.face * Math.PI / 2 : 0 }; // người tung: ngả ngửa 90°, bàn chân ở cổ đối thủ
  }

  // Hết trận (pha 'over'): báo Elo. Đấu máy: bậc đang đấu + thắng / thua (tự rời giữa trận báo thua: forfeitBot); đấu người: cả hai bên báo
  // (reportPvp, server khớp hai bản), bỏ trận thì forfeit.
  function submit() {
    if (submitted || simOn || phase !== 'over') return;
    submitted = true;
    const won = wins[0] >= 2;
    if (duel) { reportPvp(wins[ME() === B ? 1 : 0] >= 2); return; }
    client.mutation('fight:botResult', { token, stage, won }).then((r) => {
      if (r?.intro && !introMatch) { introMatch = true; if (phase === 'over') showOver(); }
    }).catch(() => {}); // trận làm quen: server báo (stats chưa về lúc chọn môn)
  }
  // Đấu người: cả hai bên cùng báo kết quả (server chỉ tính Elo khi hai bản khớp). Mã trận = mã lời hỏi + mã tab host + số trận.
  function reportPvp(won) {
    if (!duel?.n || simOn || duel.role === 'spec') return; // khán giả không báo kết quả
    // Khách chỉ báo trận tự thấy là thật (host sửa client không dựng được trận giả để rút Elo khách): ≥ 12 s thời gian thực từ lúc mở
    // hiệp 1 và (hết trận) đã thấy ≥ 2 lần hết hiệp.
    if (duel.role === 'guest') { const decided = Math.max(wins[0], wins[1]) >= 2; if (!duel.t0 || performance.now() - duel.t0 < GUEST_MIN_MS || (decided && (duel.ends || 0) < 2)) return; }
    client.mutation('fight:pvpResult', { token, mid: `${duel.mid}-${duel.tid}-${duel.n}`.slice(0, 40), opp: duel.opp, won }).catch(() => {});
  }
  // Trận đấu người đang dở (đã đánh ≥ 15 s hoặc đã sang hiệp 2): rời / mất kết nối lúc này tính là bỏ trận (người rời thua).
  const pvpLive = () => !!duel?.n && duel.role !== 'spec' && !submitted && ['intro', 'fight', 'roundEnd'].includes(phase) && (round >= 2 || (round === 1 && phase !== 'intro' && ROUND_S - timer >= 15));
  function forfeit(won) { if (pvpLive()) { submitted = true; const mi = ME() === B ? 1 : 0; reportPvp(wins[mi] >= 2 ? true : wins[1 - mi] >= 2 ? false : won); } } // trận đã phân thắng bại (đang chiếu K.O. cuối): báo kết quả thật
  // Đấu máy: rời giữa trận (đã vào hiệp 1) tính thua bậc đang đấu, Elo như thua thường (server vẫn giới hạn nhịp báo, BOT_MIN_MS).
  const botLive = () => !duel && !simOn && !submitted && ['intro', 'fight', 'roundEnd'].includes(phase);
  function forfeitBot() { if (botLive()) { submitted = true; client.mutation('fight:botResult', { token, stage, won: false }).catch(() => {}); } }
  function showOver() { const mi = ME() === B ? 1 : 0; overMsg(wins[mi] >= 2, wins[mi], wins[1 - mi]); }
  function eloLine() { // dòng Elo ở màn kết quả (Elo mới từ fight:me; chưa về thì để trống)
    if (simOn || eloBefore == null || !stats) return '';
    const pvp = !!duel, now = pvp ? stats.pvpElo : stats.botElo, d = now - eloBefore;
    if (!pvp && introMatch) return `<div class="fm-elo">Trận làm quen · không tính Elo</div>`;
    if (!d) return `<div class="fm-elo">Elo <b>${now}</b></div>`;
    return `<div class="fm-elo">Elo ${eloBefore} → <b>${now}</b> <i class="${d > 0 ? 'up' : 'down'}">(${d > 0 ? '+' : ''}${d})</i></div>`; // Elo trước → sau (±)
  }

  // Âm thanh theo pha trận (host / đấu máy / khách đều tự suy từ pha, không cần tin riêng): trống mở hiệp, chuông "ĐẤU!", K.O. /
  // hết giờ, thắng / thua; tích-tắc 5 giây cuối hiệp; nhạc nền 'fight' (src/sfx.js) lúc chọn môn / đấu, mức 2 ở hiệp 3 hoặc < 15 s.
  let sndPh = '', sndRound = 0, sndSub = 0, sndSec = 0, sndOverT = 0, musicWant = false; // musicWant: đang muốn phát nhạc võ đài (xem cuối audioTick)
  // Nhạc võ đài: 4 bài (mẫu CC0 'fight' + 3 bài tự sáng tác ở fightSfx.js). Mỗi hiệp mới (từ hiệp 2, pha intro) chọn ngẫu nhiên một bài khác bài
  // hiệp trước, hiệp 3 ưu tiên rock / dnb; music.start đổi bài thì bài cũ tắt dần, bài mới vào dần. Mỗi máy tự chọn (không đồng bộ khi đấu người).
  const FIGHT_TRACKS = ['fight', 'fight_taiko', 'fight_rock', 'fight_dnb'];
  let curTrack = FIGHT_TRACKS[Math.floor(Math.random() * FIGHT_TRACKS.length)], trackRound = 0;
  function pickTrack() {
    const pool = FIGHT_TRACKS.filter((x) => x !== curTrack), hot = round >= 3 ? pool.filter((x) => x === 'fight_rock' || x === 'fight_dnb') : [];
    const from = hot.length ? hot : pool; return from[Math.floor(Math.random() * from.length)];
  }
  function audioTick() {
    if (simOn || ichiT > 0) return; // 一撃: tiếng K.O. chờ hết im lặng
    const how = duel && duel.role !== 'host' ? duel.how : lastHow; /* khách / khán giả: cách kết hiệp theo host */
    if (phase !== sndPh || round !== sndRound) {
      if (phase === 'intro') { sfx.play('fRound', round, round >= 3 || (wins[0] === 1 && wins[1] === 1) ? 1 : 0); sndSub = 0; sndSec = 0; }
      else if (phase === 'roundEnd') sfx.play(how === 'ko' ? 'fKo' : 'fTime');
      else if (phase === 'over' && sndPh) { const mi = ME() === B ? 1 : 0; sndOverT = setTimeout(() => sfx.play(duel?.role === 'spec' || wins[mi] >= 2 ? 'fWin' : 'fLose'), 350); } /* khán giả: nhạc thắng */
      sndPh = phase; sndRound = round;
    }
    if (phase === 'intro' && phaseT >= 1.2 && !sndSub) { sndSub = 1; sfx.play('fFight'); } // "ĐẤU!"
    const sec = Math.ceil(timer);
    if (phase === 'fight' && !sup && sec <= 5 && sec > 0 && sec !== sndSec) { sndSec = sec; sfx.play('tick'); }
    const want = ['pick', 'intro', 'fight', 'roundEnd'].includes(phase) && music.enabled;
    // Chỉ bật / tắt khi ý muốn đổi (không so với bài đang phát): người chơi bật máy hát giữa trận thì nhạc võ đài nhường (một kênh nhạc), không tự bật lại mỗi khung.
    if (phase === 'intro' && round !== trackRound) { const first = trackRound === 0 || round <= 1; trackRound = round; if (!first) { curTrack = pickTrack(); if (musicWant && want && music.track && FIGHT_TRACKS.includes(music.track)) music.start(curTrack); } } // hiệp mới: đổi bài
    if (want !== musicWant) { musicWant = want; want ? music.start(curTrack) : FIGHT_TRACKS.forEach((x) => music.stop(x)); }
    if (want) music.setLevel(round >= 3 || (phase === 'fight' && (timer < 15 || Math.min(P.hp, B.hp) < HP_MAX * 0.25)) ? 2 : 1, curTrack); // cao trào: hiệp quyết định, sắp hết giờ, hoặc có bên sắp gục
  }
  function update(dt, near, watching = false) {
    game.near = near;
    boardObj.visible = !game.active; // đang đấu: ẩn nhãn bảng hiệu (đè thanh máu khi zoom)
    syncTop(game.active || near || watching);
    promptObj.visible = !!me && near && !game.active;
    if (!game.active) return false;
    roomBeat(); // phòng của mình (chủ trận / phòng chờ): phát tin phòng, đổi phòng thì báo phòng cũ đã đóng
    if (duel?.role === 'guest' || duel?.role === 'spec') return guestUpdate(dt); // khách / khán giả: không mô phỏng, vẽ theo bản trạng thái host
    if (phase === 'lobby') { if (afkCheck()) return false; lobbyScan(); } // phòng chờ giao lưu: tìm người đang chờ trên đài
    dt = Math.min(dt, 0.1);
    recOn = true;
    if (cinePending && !sup && phase === 'roundEnd' && slowT <= KO_SLOW_S - KO_LEAD_S) startCine(cinePending.W, cinePending.L, cinePending.by); // để đòn kết liễu khựng + quay chậm KO_LEAD_S (thời gian thật) rồi mới cắt cảnh
    if (ichiT > 0) { ichiT -= dt; dt *= ICHI_SLOW; if (ichiT <= 0) { ichiT = 0; ichiBoom(); } } // 一撃: quay chậm 30 % trong lúc im lặng
    else if (cine) dt *= stepCine(dt); // cảnh phim K.O. tự điều khiển tốc độ thời gian
    else if (slowT > 0) { slowT -= dt; dt *= KO_SLOW; } // quay chậm lúc K.O.
    stepFx(dt); stepDmg(dt);
    if (sparkT > 0) { sparkT -= dt; spark.material.opacity = Math.max(0, sparkT / 0.14); if (sparkT <= 0) spark.visible = false; }
    const nowMs = performance.now();
    trickleOk = hitstop <= 0 && nowMs - lastTrickle >= 15;
    if (trickleOk) lastTrickle = nowMs;
    for (let rem = dt; rem > 1e-4; rem -= SIM_H) simStep(Math.min(rem, SIM_H));
    if (cine) { cineAfterSim(); cineReframe(); }
    recOn = false;
    audioTick();
    if (duel?.role === 'host') { if (!['idle', 'walk'].includes(B.state)) B.gu = null; hostSend(dt); } // khách bị đánh / ra đòn / nhảy…: host quyết vị trí, bỏ vị trí khách báo cũ
    for (const F of fighters) { applyPose(F, dt); updateLimbFire(F, performance.now() / 1000); swirlFx(F); swooshFx(F); superFx(F); statusFx(F); }
    hintFx(); youFx(); waveFx(); vortexFx(dt); stepCrack(dt); ghostFx(); discoverFx(dt); shieldFx(dt); ropeFx();
    if (!sup && !cine) cam.track?.(0.25 * (P.v + B.v), 0.5 * Math.max(P.y, B.y)); // camera bám một nửa hàng trung bình của hai người và nâng theo cú nhảy cao: không bị cắt đầu
    renderHud();
    renderPad();
    hpLag();
    sendMove();
    return true;
  }
  let posBeatAt = 0;
  function sendMove() {
    if (duel?.role === 'spec') return; /* khán giả đứng ngoài đài: không gửi vị trí nhân vật trên sàn */
    const M = ME(), first = lastSentU === null, now = performance.now();
    if (first || ((Math.abs(M.u - lastSentU) > 0.03 || Math.abs(M.v - lastSentV) > 0.03 || M.face !== lastSentFace) && now - posBeatAt > (budgetLevel(relay) >= 1 ? BUDGET.fightPosMs : FIGHT_POS_MS))) { /* ở đài: vị trí cho người đi ngang tối đa 2 lần / s (đỡ tin relay) */ lastSentU = M.u; lastSentV = M.v; lastSentFace = M.face; posBeatAt = now; onMove(first); return; }
    if ((phase === 'lobby' || phase === 'ready') && now - posBeatAt > LOBBY_POS_MS) { posBeatAt = now; onMove('beat'); } // phòng chờ đứng yên: nhắc vị trí trên đài cho người mới tới thấy mình (chỉ relay, không ghi Convex)
  } // vừa vào đài: gửi ngay (force), không để nhịp gửi vị trí nuốt mất — người khác phải thấy mình trên đài mới ghép phòng chờ được // chỉ gửi vị trí khi đổi
  function simStep(dt) {
    phaseT += dt;
    if (kiaiDim && (sup || !fighters.some((F) => F.state === 'cast' && F.cast?.id === 'seiken' && F.cast.cut == null))) { kiaiDim = false; if (!cine) cam.filter?.(''); } // Karate R bị cắt giữa lúc gồng: trả màn
    if (phase === 'intro') {
      showMsg(phaseT < 1.2 ? `HIỆP ${round}` : 'ĐẤU!', phaseT < 1.2 ? 'round' : 'fight');
      if (phaseT >= INTRO_S) { phase = 'fight'; showMsg(''); }
    } else if (phase === 'fight') {
      if (!sup) timer -= dt; // cảnh chiêu Nộ: đồng hồ đứng
      if (timer <= 0) { timer = 0; endRound(P.hp === B.hp ? (Math.random() < 0.5 ? 0 : 1) : P.hp > B.hp ? 0 : 1, 'time'); }
    } else if (phase === 'roundEnd') {
      if (phaseT >= KO_S && !cine && !cinePending) {
        if (wins[0] >= 2 || wins[1] >= 2) {
          phase = 'over'; phaseT = 0;
          submit();
          overMsg(wins[0] >= 2, wins[0], wins[1]);
        } else startRound();
      }
    }
    if (sup) { stepSuper(dt); return; } // thời gian đóng băng cho mọi thứ khác
    if (hitstop > 0) hitstop -= dt;
    else if (phase === 'fight' || phase === 'roundEnd' || phase === 'over') {
      if (simOn) think(P, B, brainP, dt); // mô phỏng cân bằng: bên trái cũng là bot
      else { // phím của mình
        P.blockHeld = phase === 'fight' && KEYS.block.some((k) => held.has(k));
        const l = KEYS.left.some((k) => held.has(k)), r = KEYS.right.some((k) => held.has(k));
        P.dir = phase === 'fight' && !P.blockHeld ? (l && !r ? -1 : r && !l ? 1 : 0) : 0;
        P.crouchHeld = phase === 'fight' && KEYS.down.some((k) => held.has(k)); // giữ S / ↓: cúi
      }
      if (duel) duelInputs(); else think(B, P, brainB, dt);
      if (sup) { stepSuper(dt); return; } // bot vừa tung chiêu Nộ: đóng băng ngay trong bước này, không cho đòn đang dở trúng nó
      stepOdd = !stepOdd; for (const F of stepOdd ? fighters : ORDER_B) stepFighter(F, dt); // đổi lượt ai được xét trước mỗi bước: hai đòn chí tử cùng bước không luôn nghiêng về P
      separate(dt);
      if (wave && phase === 'fight') stepWave(dt);
    }
  }

  function onKey(e) {
    inputAt = performance.now();
    const code = e.code;
    if (invite && !e.repeat && (code === 'Enter' || code === 'NumpadEnter')) { acceptInvite(); return true; } // Enter: nhận lời thách đấu
    if (chooserEl && code === 'Escape') { closeChooser(); return true; }
    if (!game.active) { if (code === 'Space' && game.near && me) { if (!e.repeat) tryJoin(); return true; } return false; } // giữ Space: không tạo lại bảng chọn mỗi lần lặp phím
    if (e.metaKey || e.ctrlKey || e.altKey || code === 'Tab' || /^F\d+$/.test(code)) return false; // phím tắt trình duyệt / F5 vẫn chạy
    if (code === 'Escape') { leave(); return true; }
    if (duel?.role === 'spec') return true; // khán giả: chỉ Esc rời, không điều khiển
    held.add(code);
    if (e.repeat) return true;
    if (cine && phase === 'roundEnd') { if (cine.t > 0.8 && ['Enter', 'NumpadEnter'].includes(code)) endCine(); return true; } // Enter (sau 0,8 s) bỏ qua cảnh phim K.O.; Space là phím Nhảy, bấm bừa lúc K.O. không cắt cảnh
    if (phase === 'over' && (code === 'Enter' || code === 'NumpadEnter')) { rematch(); return true; }
    if (phase === 'pick') { const i = SKILL_KEYS.indexOf(code); if (i >= 0) choosePick(i % 6); return true; }
    if (phase === 'ready' && (code === 'Enter' || code === 'NumpadEnter' || code === 'Space')) { readyUp(); return true; }
    if (phase !== 'fight') return true;
    const dk = KEYS.left.includes(code) ? 'L' : KEYS.right.includes(code) ? 'R' : null;
    if (dk) dirTap(dk); // bấm A / D 2 lần liền: lướt ngang
    let k = KEYS.jump.includes(code) ? 'jump' : KEYS.block.includes(code) ? 'block' : ['jab', 'kick', 'hook', 'hkick', 'special', 'skill'].find((x) => KEYS[x].includes(code));
    if (!k && ME().state === 'dizzy') k = 'mash'; // choáng: phím bất kỳ cũng giúp tỉnh nhanh (như trước)
    if (k) input(k);
    return true; // đang đấu: nuốt mọi phím
  }
  // Dash: cùng một hướng bấm 2 lần trong DASH_TAP (phím hoặc cần gạt) → input('dashL' / 'dashR').
  const taps = {};
  function dirTap(d) {
    const now = performance.now();
    if (now - (taps[d] ?? -1e9) < DASH_TAP * 1000) { taps[d] = -1e9; input(`dash${d}`); } else taps[d] = now;
  }
  // Một lần bấm (phím hoặc nút trên bàn điều khiển). Khách: gửi cho host; còn lại: ra đòn ngay.
  function input(k) {
    if (phase !== 'fight' || duel?.role === 'spec') return;
    if (duel?.role === 'guest') { if (k !== 'block') padFlash[k] = performance.now() + 140; const q = (duel.pq = (duel.pq || 0) + 1); predictAtk(k, q); duelSend('in', { p: k, h: heldBits(), rd: rollDir(), q }); return; }
    if (!simOn) P.crouchHeld = KEYS.down.some((c) => held.has(c)); // S + H / J bấm cùng khung: đã tính là đang cúi
    act(P, k, rollDir());
  }
  // Áp một lần bấm cho người F (mình, hoặc khách ở máy host). rd = hướng đang giữ lúc lăn.
  function act(F, k, rd = 0) {
    if (phase !== 'fight') return;
    const was = recOn; recOn = true;
    try {
      if (F.state === 'dizzy' && !sup) { F.t += 0.1; return; } // choáng: bấm liên tục để tỉnh nhanh
      if (k === 'block') { if (F.pinBy && F.state === 'down') escapePin(F); else if (F.state === 'down') tryRoll(F, rd); else if (F.state === 'hit') tryBreak(F); return; } // nằm: lăn; dính đòn: phá combo
      if (k === 'jump') { jumpPress(F); return; }
      if (k === 'mash') return;
      if (k.startsWith('dash')) { tryDash(F, k[4]); return; }
      press(F, k);
    } finally { recOn = was; }
  }
  function rollDir() { const l = KEYS.left.some((k) => held.has(k)), r = KEYS.right.some((k) => held.has(k)); return l && !r ? -1 : r && !l ? 1 : 0; } // hướng đang giữ lúc lăn
  function rematch() { if (phase !== 'over') return; if (duel?.role === 'guest') { duelSend('in', { again: 1 }); return; } openPick(); } // đấu lại: chọn lại môn võ (khách nhờ host mở)
  // Ra đòn theo tên nút (phím hoặc bấm nút trên bàn điều khiển).
  function press(F, k) {
    const ui = F === ME() && duel?.role !== 'spec'; // nút sáng / rung, thanh nộ nháy: chỉ cho người của máy này
    if (phase !== 'fight') return;
    if (sup) { if (k === 'special' && sup.D === F) { if (ui) padFlash[k] = performance.now() + 140; if ((F.meter < SUPER_COST - 1e-6 || !startSuper(F)) && ui) flashMeter(); } return; } // đối thủ đang tung chiêu Nộ: chỉ được tung chiêu Nộ đáp trả
    if (ui) padFlash[k] = performance.now() + 140;
    if (F.state === 'dizzy') { F.t += 0.1; return; } // choáng: bấm liên tục để tỉnh nhanh
    if (k === 'skill') { if (!useSkill(F) && F.meter >= SKILL_COST - 1e-6) ui && shakeBtn('skill'); return; } // R: kỹ năng riêng (thiếu nộ thì thanh nộ nháy, đang hồi chiêu thì nút rung)
    if (k === 'jump') { jumpPress(F); return; } // nút Nhảy trên bàn điều khiển (= Space)
    if ((k === 'jab' || k === 'kick') && canCounter(F) && (F.meter >= COUNTER_COST - 1e-6 || (F.state === 'block' && F.t < 0))) { // đang choáng đỡ (hoặc 0,15 s sau, khi đủ nộ): phản đòn
      if (F.meter < COUNTER_COST - 1e-6) { ui && flashMeter(); return; }
      startAttack(F, MOVES.counter); F.invulT = 0.25; showDmg(F, 2.3, 'PHẢN ĐÒN!', 'lv'); return;
    }
    if ((k === 'jab' || k === 'kick') && F.state === 'block' && F.blockHeld) F.counterPre = F.clock || 0; // giữ đỡ mà bấm H/J: nhớ để phản đòn nếu đòn chạm trong 0,1 s tới
    if (AIR[k] && F.y > 0.15 && F.state === 'jump') { // đòn trên không: nhẹ dùng nhiều lần, nặng 1 lần mỗi lần nhảy
      const am = airMove(F, k);
      const cdKey = AIR_CD[am.key];
      if (cdKey && F.cd[cdKey] > 0) { ui && shakeBtn(k); return; } // đang hồi chiêu
      if (am.light || !F.airUsed) { if (!am.light) F.airUsed = true; if (cdKey) F.cd[cdKey] = MOVES[cdKey].cd; startAttack(F, am); }
      return;
    }
    if (AIR[k] && F.y > 0.15 && F.state === 'atk' && F.atk?.air && F.atk.light && airMove(F, k).light) { F.buffer = airMove(F, k); return; } // đòn nhẹ trên không: bấm nối khi đòn trước chưa xong
    if (k === 'special') { if (F.meter < SUPER_COST - 1e-6) ui && flashMeter(); else if (!startSuper(F)) ui && shakeBtn(k); return; } // chiêu Nộ: cảnh quay riêng; chưa tung được thì nút rung
    const cbk = comboKey(F); // đòn nối combo đang mở: giữ S vẫn ra đòn nối
    if ((k === 'jab' || k === 'kick') && k !== cbk && F.crouchHeld && F.y <= 0.05 && ['idle', 'walk', 'crouch', 'block', 'atk'].includes(F.state)) { F.nextChain = null; tryAttack(F, k === 'jab' ? lowJabOf(F) : lowMove(F)); return; } // đang cúi: S + H đấm thấp, S + J đòn thấp của môn
    const cyu = (k === 'hook' || k === 'hkick') && k !== cbk && F.crouchHeld && F.y <= 0.05 && ['idle', 'walk', 'crouch', 'block', 'atk'].includes(F.state) ? crouchYU(F, k) : null; // S + Y / S + U của môn (nếu có)
    const mv = cyu || (k === 'jab' || k === 'kick' ? pick(F, k) : styleMove(F, k)); // chỉ H / J đi theo chuỗi combo; Y / U là đòn riêng của môn
    if (cyu) F.nextChain = null;
    if (mv.meter && F.meter < mv.meter) { ui && flashMeter(); return; }
    if (mv.cd && F.cd[mv.cdKey || k] > 0) { ui && shakeBtn(k); return; } // chưa hồi chiêu: nút rung (cdKey: dùng chung hồi chiêu với Y / U)
    tryAttack(F, mv);
  }
  function shakeBtn(k) { const b = overlay?.querySelector(`.pad-btn[data-k="${k}"]`); if (!b) return; b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); }
  function flashMeter() { const m = hud?.querySelector(`.fh-side.${ME() === B ? 'r' : 'l'} .fh-meter`); if (!m) return; m.classList.remove('flash'); void m.offsetWidth; m.classList.add('flash'); }


  // ================= Đấu người với người (PvP) =================
  const GUEST_MIN_MS = 12_000; // khách: trận ngắn hơn thì không báo Elo (xem reportPvp)
  // Phiên bản giao thức đấu người = tên file chunk võ đài (bản build: fight-<hash>.js, đổi theo nội dung code). Hai máy khác bản (tab mở từ
  // trước một lần deploy) không ghép trận nữa mà báo rõ ai cần tải lại trang (trước đây ghép xong có thể kẹt vì bản trạng thái khác nhau).
  const DUEL_VER = (() => { try { return new URL(import.meta.url).pathname.split('/').pop(); } catch { return 'dev'; } })();
  const MAX_WATCH = 8, WATCH_TTL_MS = 90_000, ROOM_BEAT_MS = 5000, ROOM_TTL_MS = 12_000, MAX_ROOMS = 4; /* tối đa 4 trận đấu người cùng lúc */ // khán giả mỗi trận; khán giả không nhắc quá 12 s thì bỏ; nhịp tin phòng
  const DUEL_ASK_MS = 20_000, DUEL_SEND_S = 1 / 15, DUEL_IDLE_SEND_S = 0.25, DUEL_SAME_S = 0.5, GUEST_U_MS = 100, FIGHT_POS_MS = 500, QUIET_S = 3, AFK_MS = 180_000, DUEL_LOST_MS = 8000, DUEL_STALL_MS = 15_000, DUEL_IN_RATE = 15, DUEL_WAIT_MS = 12_000, GUEST_POS_MS = 400;
  const ATK = (k) => (k === 'superEnd' ? SUPER_END : k === 'wcWave' ? WC_WAVE_REC : typeof k === 'string' && Object.hasOwn(MOVES, k) ? MOVES[k] : null);
  const PHASES = ['ready', 'pick', 'intro', 'fight', 'roundEnd', 'over'];
  const STATES = ['idle', 'walk', 'jump', 'atk', 'hit', 'down', 'rise', 'roll', 'block', 'dizzy', 'super', 'cast', 'win', 'lose', 'ko', 'dash', 'crouch', 'guardbreak'];
  const INPUTS = ['jab', 'kick', 'hook', 'hkick', 'special', 'skill', 'jump', 'block', 'mash', 'dashL', 'dashR'];
  const r3 = (n) => Math.round((n || 0) * 1000) / 1000;
  const duelSend = (k, d = {}) => (duel ? ((duel.txAt = performance.now()), relay?.send({ t: 'duel', to: k === 'st' && duel.watchers?.size && relay.has?.('watch') ? [duel.opp, ...duel.watchers.keys()] : duel.opp, k, d: { ...d, mid: duel.mid, tid: duel.tid } })) : false); // tid: mã tab host (người được thách mở nhiều tab thì chỉ một tab làm host)
  const heldBits = () => (KEYS.left.some((c) => held.has(c)) ? 1 : 0) | (KEYS.right.some((c) => held.has(c)) ? 2 : 0) | (KEYS.down.some((c) => held.has(c)) ? 8 : 0) | (KEYS.block.some((c) => held.has(c)) ? 16 : 0);
  // Host: phím đang giữ của khách (đi, lên xuống, đỡ) thay cho AI bot.
  function duelInputs() {
    const h = duel.h || 0, l = h & 1, r = h & 2, dn = h & 8;
    B.blockHeld = phase === 'fight' && !!(h & 16);
    B.dir = phase === 'fight' && !B.blockHeld ? (l && !r ? -1 : r && !l ? 1 : 0) : 0;
    B.crouchHeld = phase === 'fight' && !!dn; // bit 8: giữ S / ↓ (cúi)
  }
  // Host: gửi trạng thái trận ~20 lần/giây lúc đấu (4 lần/giây lúc chọn kỹ năng / xem kết quả), kèm hiệu ứng ghi được từ lần trước.
  function fsnap(F) {
    return { u: r3(F.u), v: r3(F.v), y: r3(F.y), vy: r3(F.vy), f: F.face, hp: F.hp, m: r3(F.meter), st: F.state, t: r3(F.t), a: F.atk?.key || null, cb: F.combo || 0, ct: r3(F.comboT), sn: r3(F.stun), sk: (phase === 'pick' && F === P ? SKILL_OF[duel?.pickSty]?.id : F.skill?.id) || null, sc: r3(F.skillCd), cd: F.cd || {}, cm: F.cdMax || {}, ca: F.cast || null, ro: !!F.roped, la: !!F.launched, cp: F.cinePose || null, hk: F.hitKind || 'head', rl: F.roll || null, mh: F.mhit ?? -1, iv: r3(F.invulT), ch: F.chainStr || '', tw: F.thrown ? 1 : 0, fl: F.flat ? 1 : 0, tn: F.taunt > 0 ? r3(F.taunt) : 0, lo: F.low ? 1 : 0, gd: Math.round(F.gd ?? GD_MAX), sl: F.slowT > 0 ? r3(F.slowT) : 0, sty: phase === 'pick' ? (F === P ? duel?.pickSty : B.style) || 'kb' : F.style || 'kb' }; // lúc chọn môn: không lộ môn host đang rê / đã chốt
  }
  // Phần bản trạng thái không tự trôi theo thời gian (bỏ đồng hồ t, hồi chiêu, choáng…; thanh thủ làm tròn 10): giống bản trước thì hai bên đang
  // đứng yên, host thưa lại DUEL_SAME_S (khách tự đếm t và hồi chiêu giữa hai bản).
  function fkey(x) { const { t, ct, sn, sc, cd, cm, iv, tn, sl, gd, ...k } = x; return { ...k, tn: tn > 0 ? 1 : 0, cd: Object.keys(cd).filter((n) => cd[n] > 0).sort().join(), gd: Math.round(gd / 10) }; }
  function hostSend(dt) {
    sendT += dt;
    const every = phase === 'fight' || phase === 'intro' || phase === 'roundEnd' || sup || cine ? (budgetLevel(relay) >= 1 ? BUDGET.fightSendS : DUEL_SEND_S) : DUEL_IDLE_SEND_S;
    if (sendT < every && outbox.length < 40) return;
    sendT = 0;
    let ev = outbox; outbox = [];
    const hc = Math.round(performance.now()); // đồng hồ host lúc gửi (ms): khách phát lại các bản theo đúng nhịp host, không theo lúc tin tới
    const base = { s: ++snapSeq, hc, iq: duel.iq || 0, n: duel.n || 0, wc: duel.watchers?.size || 0, ph: phase, pt: r3(phaseT), r: round, w: wins, tm: r3(timer), how: lastHow, ps: pickSeq, ci: cine ? 1 : 0, rd: duel.rd || [false, false],
      f: [fsnap(P), fsnap(B)], sup: sup ? { ...sup, A: sup.A === P ? 0 : 1, D: sup.D === P ? 0 : 1 } : null,
      wv: wave ? { u: r3(wave.u), u0: r3(wave.u0), v: r3(wave.v), d: wave.dir, t: r3(wave.t) } : null };
    // Mỗi tin relay ≤ 4096 ký tự: hiệu ứng nhiều thì tách thành các tin chỉ có hiệu ứng (gửi trước bản trạng thái).
    const cap = duel.watchers?.size ? 3200 : 3600; // có khán giả: trường to dài thêm tới 9 tên, chừa chỗ dưới trần 4096 của relay
    while (ev.length && JSON.stringify({ ...base, ev }).length > cap) {
      let n = Math.min(ev.length, 24);
      while (n > 1 && JSON.stringify(ev.slice(0, n)).length > 3000) n = Math.ceil(n / 2);
      duelSend('st', { s: ++snapSeq, hc, eo: 1, ev: ev.slice(0, n) }); base.s = ++snapSeq;
      ev = ev.slice(n);
    }
    const same = !ev.length && JSON.stringify({ ...base, s: 0, hc: 0, pt: 0, tm: 0, f: base.f.map(fkey) });
    if (same && same === duel.lastSame && performance.now() - (duel.txAt || 0) < (phase === 'fight' || phase === 'intro' || phase === 'roundEnd' ? DUEL_SAME_S : QUIET_S) * 1000) { if (performance.now() - duel.lastRx > DUEL_LOST_MS) lost(); return; } // hai bên đứng yên: không gửi lại bản y hệt (khách tự chạy đồng hồ / t)
    duel.lastSame = same;
    duelSend('st', { ...base, ev });
    if (performance.now() - duel.lastRx > DUEL_LOST_MS) lost();
  }
  // Khách: nhận bản trạng thái của host.
  function applySnap(d) {
    if (!(d.s > duel.seq)) return; // tin cũ tới trễ
    duel.seq = d.s;
    for (const e of Array.isArray(d.ev) ? d.ev : []) { try { if (Array.isArray(e)) applyEv(e); } catch { /* hiệu ứng hỏng: bỏ riêng nó */ } }
    if (d.eo) return;
    duel.fullRx = performance.now(); // bản trạng thái đầy đủ (nhịp `eo` 1 s không tính: host ẩn tab thì trận đứng)
    if (!PHASES.includes(d.ph) || !Array.isArray(d.f) || d.f.length !== 2) return; // bản trạng thái hỏng / giả: bỏ (mọi chữ hiện lên màn đều lấy từ số đã ép kiểu)
    phase = d.ph; phaseT = +d.pt || 0; round = d.r | 0; wins = [Array.isArray(d.w) ? d.w[0] | 0 : 0, Array.isArray(d.w) ? d.w[1] | 0 : 0]; timer = +d.tm || 0; duel.how = d.how === 'time' ? 'time' : 'ko';
    if (duel.cine && !d.ci) cineOverlay(null, true); // lưới an toàn: host hết cảnh phim mà tin tắt bị lạc thì vẫn tắt
    duel.cine = d.ci ? 1 : 0;
    duel.wc = Math.min(MAX_WATCH, d.wc | 0); // số khán giả (HUD 👁)
    if (phase === 'pick' && (d.ps | 0) !== duel.ps) { duel.ps = d.ps | 0; duel.myPick = null; if (duel.role !== 'spec') openPick(); else { pickEl?.remove(); pickEl = null; } } // host mở lượt chọn mới (vào trận / đấu lại)
    if (phase === 'ready' && duel.role !== 'spec') { duel.rd = Array.isArray(d.rd) ? [!!d.rd[0], !!d.rd[1]] : [false, false]; if (!pickEl) openReady(); else renderReady(); }
    if (Number.isInteger(d.n) && d.n > 0) duel.n = d.n; // số trận (mã trận báo Elo, như host)
    if (duel.lastPh === 'pick' && phase === 'intro') { eloBefore = stats?.pvpElo ?? 1000; submitted = false; duel.t0 = performance.now(); duel.ends = 0; } // khách: mốc Elo đầu trận, đồng hồ thật của trận
    if (phase === 'roundEnd' && duel.lastPh !== 'roundEnd') duel.ends = (duel.ends || 0) + 1; // số hiệp đã kết thúc khách thấy
    if (phase === 'over' && duel.lastPh && duel.lastPh !== 'over') submit(); // khách cũng báo kết quả
    else if (phase === 'pick' && duel.lastPh === 'roundEnd' && !submitted && Math.max(wins[0], wins[1]) >= 2) { submitted = true; reportPvp(wins[1] >= 2); } // host đấu lại ngay, khách lỡ bản 'over'
    duel.lastPh = phase;
    if (phase !== 'pick' && phase !== 'ready' && pickEl) { pickEl.remove(); pickEl = null; }
    if (!d.ownDone) ownMark(d);
    d.f.forEach((x, i) => { if (!(i === 1 && d.ownDone)) applyF(fighters[i], x); }); // nhân vật của khách đã áp lúc tin tới (ownApply)
    const sup0 = sup;
    sup = d.sup && typeof d.sup === 'object' ? { ...d.sup, t: num(d.sup.t, 60), hit: num(d.sup.hit, 9) | 0, A: fighters[d.sup.A === 1 ? 1 : 0], D: fighters[d.sup.D === 1 ? 1 : 0] } : null;
    if (sup && sup0 && sup0.A === sup.A && Math.abs(sup.t - sup0.t) < 0.3) { sup.tFix = sup.t - sup0.t; sup.t = sup0.t; } // cảnh Nộ đang chạy: sửa dần đồng hồ, không giật lùi
    wave = d.wv && typeof d.wv === 'object' ? { u: num(d.wv.u, LIM + 5), u0: num(d.wv.u0, LIM + 5), v: num(d.wv.v, V_SAN), dir: d.wv.d < 0 ? -1 : 1, t: num(d.wv.t, 10) } : null; // sóng chưởng: khách tự bay tiếp giữa hai bản
  }
  const num = (n, lim = 1e4) => (Number.isFinite(+n) ? Math.max(-lim, Math.min(lim, +n)) : 0);
  const obj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
  const CLS = (c) => (typeof c === 'string' && /^[a-z ]{0,20}$/.test(c) ? c : ''); // lớp CSS hiệu ứng từ host: chỉ chữ thường
  function applyF(F, x) {
    if (!x || typeof x !== 'object') return;
    x.u = num(x.u, LIM + 1); x.v = num(x.v, V_SAN); x.y = num(x.y, 20);
    const far = F.tu == null || Math.hypot(x.u - F.u, x.v - F.v) > 1.6 || Math.abs(x.y - F.y) > 1.5; // lệch xa (lăn qua người, dịch chuyển): đặt luôn
    F.tu = x.u; F.tv = x.v; F.ty = x.y; F.hu = x.u; // hu: vị trí host gửi (khách dự đoán bước đi ghi đè tu mỗi khung)
    if (far) { F.u = x.u; F.v = x.v; F.y = x.y; }
    const atk = ATK(x.a), state = STATES.includes(x.st) ? (x.st === 'atk' && !atk ? 'idle' : x.st) : 'idle'; // khoá đòn lạ: đứng thủ, không để choosePose lỗi
    // Đồng hồ tư thế: cùng trạng thái / đòn mà lệch < 0,3 s thì sửa dần trong guestUpdate (không bao giờ chạy lùi); khác thì đặt luôn.
    // Khách tự dự đoán đòn của mình (predictAtk): host chưa xét lần bấm thì giữ tư thế đòn đang dự đoán; host xác nhận đúng đòn thì giữ
    // khoảng chạy trước lúc xác nhận; host ra khác (trúng đòn, đòn khác) thì theo host.
    const tt = num(x.t, 60), pr = F === B && duel?.role === 'guest' ? duel.pred : null, mov = (s) => s === 'idle' || s === 'walk';
    let keep = false, tT = tt;
    if (pr) {
      if (mov(state) && (!pr.ok || performance.now() - pr.okAt < 400)) keep = true; // host chưa ra đòn (chưa xét lần bấm, hoặc vừa xét mà đang chờ hết nghỉ)
      else if (pr.ok && state === 'atk' && atk?.key === pr.key) { pr.lead ??= Math.max(0, Math.min(0.5, F.t - tt)); tT = tt + pr.lead; }
      else duel.pred = null;
    }
    if (!keep) {
      const same = F.atk === atk && (F.state === state || (mov(F.state) && mov(state)));
      const restart = tT < 0.1 && F.t - tT > 0.1; // host đặt lại t (trúng đòn lần nữa, lặp cùng đòn): phát lại tư thế từ đầu
      if (same && !restart && F.launched === !!x.la && Math.abs(tT - F.t) < 0.3) F.tFix = tT - F.t; else { F.t = tT; F.tFix = 0; }
      F.state = state; F.atk = atk;
    }
    const ca = x.ca && typeof x.ca === 'object' && typeof x.ca.id === 'string' ? { ...x.ca, t: num(x.ca.t, 60), p0: num(x.ca.p0, 60), pl: num(x.ca.pl, 60) || 1, hit: num(x.ca.hit, 99) } : null;
    if (ca && F.cast?.id === ca.id && Math.abs(ca.t - F.cast.t) < 0.3) { ca.tFix = ca.t - F.cast.t; ca.t = F.cast.t; }
    F.slowT = num(x.sl, 9); // tê chân: khách dự đoán bước đi chậm đúng như host
    F.gd = Number.isFinite(x.gd) ? Math.max(0, Math.min(GD_MAX, x.gd)) : GD_MAX; // thanh thủ (HUD)
    Object.assign(F, { vy: num(x.vy, 50), face: keep ? F.face : x.f < 0 ? -1 : 1, hp: num(x.hp, HP_MAX), meter: num(x.m, METER_MAX), combo: num(x.cb, 99) | 0, comboT: num(x.ct, 9), stun: num(x.sn, 100), skill: SKILLS.find((k) => k.id === x.sk) || null, skillCd: num(x.sc, 60), cd: obj(x.cd), cdMax: obj(x.cm), cast: ca, roped: !!x.ro, launched: !!x.la, cinePose: Array.isArray(x.cp) && typeof x.cp[0] === 'string' ? x.cp : null, hitKind: x.hk === 'body' ? 'body' : 'head', roll: x.rl && typeof x.rl === 'object' ? { from: num(x.rl.from, LIM + 1), to: num(x.rl.to, LIM + 1), back: !!x.rl.back } : null, mhit: num(x.mh, 99), invulT: num(x.iv, 9), chainStr: typeof x.ch === 'string' ? x.ch.slice(0, 5) : '', thrown: !!x.tw, flat: !!x.fl, taunt: num(x.tn, TAUNT_S), low: !!x.lo, style: phase === 'pick' ? F.style : STYLE_BY[x.sty] ? x.sty : 'kb' }); // lúc chọn môn: giữ môn mình đang xem trước / vừa chọn (host chưa biết), đối thủ giữ môn trận trước // lúc chọn môn: giữ môn mình đang xem trước / vừa chọn (host chưa biết)
  }
  // Khách: vẽ lại hiệu ứng / camera mà host ghi được.
  function applyEv(e) {
    switch (e[0]) {
      case 'b': burst(new THREE.Vector3(num(e[1]), num(e[2]), num(e[3])), Math.min(24, num(e[4], 24) | 0), num(e[5], 3), String(e[6])); break;
      case 'fc': fireColumn({ u: num(e[1], LIM + 1), v: num(e[2], V_SAN) }, Math.min(12, num(e[3], 12) | 0)); break;
      case 'sh': shock({ u: num(e[1], LIM + 1), v: num(e[2], V_SAN) }, String(e[3])); break;
      case 'd': showDmg({ u: num(e[1], LIM + 1), v: num(e[2], V_SAN) }, num(e[3], 10), String(e[4]).slice(0, 60), CLS(e[5])); break;
      case 'fl': flash(CLS(e[1])); break;
      case 'sp': sparkAt(new THREE.Vector3(num(e[1]), num(e[2]), num(e[3])), num(e[4], 3), num(e[5], 1)); break;
      case 'sb': superBanner(!!e[1], e[2] === 0 || e[2] === 1 ? fighters[e[2]] : null, !!e[3], !!e[4], e[5] === 'air' ? 'air' : 'ground'); break;
      case 'cs': camRaw.shake(num(e[1], 4)); break;
      case 'cf': camRaw.focus(num(e[1], LIM + 1), num(e[2], 5), num(e[3], 6), num(e[4], V_SAN)); break;
      case 'cu': camRaw.unfocus(); break;
      case 'cso': { const o = obj(e[1]); camRaw.shot?.({ dx: num(o.dx, LIM + 1), dz: num(o.dz, V_SAN), zm: num(o.zm, 6) || 1, lift: num(o.lift, 8), az: num(o.az, 20), el: num(o.el, 1.5), clip: num(o.clip, 20), spin: !!o.spin, rate: o.rate === null || !(o.rate <= 40) ? 25 : num(o.rate, 40) }); break; } // cắt cảnh (Infinity) đi qua JSON thành null: nội suy nhanh cho mượt giữa các bản trạng thái
      case 'cfl': camRaw.filter?.(typeof e[1] === 'string' && /^[a-z0-9().,%\s-]*$/i.test(e[1]) && !/url/i.test(e[1]) ? e[1] : ''); break; // chỉ bộ lọc màu, không url()
      case 'ci': cineOverlay(typeof e[1] === 'string' ? e[1].slice(0, 60) : 'K.O.', false, typeof e[2] === 'string' ? e[2] : '', typeof e[3] === 'string' ? e[3] : ''); break;
      case 'ce': cineOverlay(null); break;
      case 'ck': crackAt(num(e[1], LIM + 1), num(e[2], V_SAN)); break;
      case 'sn': if (ichiT <= 0 && sfx.has(e[1]) && e[1][0] === 'f') sfx.play(e[1], num(e[2], 9), num(e[3], 1), num(e[4], 1)); break; // p tới 9: fSkill mang thứ tự môn (hàm âm thanh tự kẹp) // tiếng hiệu ứng (chỉ tiếng võ đài, tham số là số)
      default:
    }
  }
  function cineOverlay(name, reset = false, kind = '', col = '') { // khách: khung phim K.O. theo host (reset: lưới an toàn, trả luôn bộ lọc và camera)
    if (name) cineDom(name, kind, col);
    else { cineEl?.classList.remove('on'); hud?.classList.remove('cine'); overlay?.classList.remove('cine'); if (reset) { camRaw.filter?.(''); camRaw.unfocus(); } }
  }
  // Khách: mỗi khung chỉ vẽ (không mô phỏng): trượt vị trí về bản host, tiến thời gian tư thế, hiệu ứng theo trạng thái.
  function guestUpdate(dt) {
    dt = Math.min(dt, 0.1);
    if (ichiT > 0) ichiT = Math.max(0, ichiT - dt); // 一撃 (host gửi 'fl' 'ichi'): khách im lặng 0,6 s, hình chậm theo bản trạng thái host
    stepFx(dt); stepDmg(dt);
    if (sparkT > 0) { sparkT -= dt; spark.material.opacity = Math.max(0, sparkT / 0.14); if (sparkT <= 0) spark.visible = false; }
    const nowMs = performance.now();
    trickleOk = nowMs - lastTrickle >= 15;
    if (trickleOk) lastTrickle = nowMs;
    if (duel.q) drainSnaps(nowMs); // phát lại các bản host theo đồng hồ host (bộ đệm nhỏ), nội suy vị trí giữa hai bản
    if (B.state === 'atk') { // đòn của nhân vật khách: nhớ lúc bắt đầu và đòn có chạm người không (đoán chuỗi combo như pick() của host)
      if (B.atk !== duel.atkNow) { duel.atkNow = B.atk; duel.atkAt = nowMs; duel.touched = false; }
      if (['hit', 'block', 'down', 'dizzy', 'guardbreak'].includes(P.state)) duel.touched = true;
    } else duel.atkNow = null;
    if (duel.pred && nowMs - duel.pred.at > PRED_MS) { duel.pred = null; if (B.state === 'atk') { B.state = 'idle'; B.atk = null; B.t = 0; } } // dự đoán đòn quá lâu chưa được host xác nhận: bỏ, đứng thủ chờ bản host
    if (duel.role === 'guest') predictWalk(dt, nowMs);
    const kRaw = 1 - Math.exp(-dt * 16), kBuf = duel.jb ? 1 - Math.exp(-dt * 30) : kRaw; // có bộ đệm: đích vị trí đã mượt, bám nhanh hơn
    for (const F of fighters) {
      const k = F === B && duel.role === 'guest' ? kRaw : kBuf; // nhân vật của khách bám bản mới nhất (thô hơn): làm mềm như cũ
      if (F.tu != null) { F.u += (F.tu - F.u) * k; F.v += (F.tv - F.v) * k; F.y += (F.ty - F.y) * k; }
      const r = fixRate(F.tFix); F.t += dt * (1 + r); F.tFix = (F.tFix || 0) - dt * r; // đồng hồ tư thế: nhanh / chậm tối đa 50 % để khớp host, không chạy lùi
      if (F.cast) { const rc = fixRate(F.cast.tFix); F.cast.t += dt * (1 + rc); F.cast.tFix = (F.cast.tFix || 0) - dt * rc; }
      if (!sup) { for (const n in F.cd) if (F.cd[n] > 0) F.cd[n] = Math.max(0, F.cd[n] - dt); if (F.skillCd > 0) F.skillCd = Math.max(0, F.skillCd - dt); if (F.taunt > 0) F.taunt = F.state === 'idle' ? F.taunt - dt : 0; } // giữa hai bản trạng thái (host thưa tin khi đứng yên): tự đếm hồi chiêu cho nút / HUD
    }
    if (sup) { const rs = fixRate(sup.tFix); sup.t += dt * (1 + rs); sup.tFix = (sup.tFix || 0) - dt * rs; }
    if (wave) { wave.t += dt; wave.u += wave.dir * WAVE_V * dt; }
    phaseT += dt; if (phase === 'fight' && !sup) timer = Math.max(0, timer - dt);
    for (const F of fighters) { applyPose(F, dt); updateLimbFire(F, nowMs / 1000); swirlFx(F); swooshFx(F); superFx(F); statusFx(F); }
    hintFx(); youFx(); waveFx(); vortexFx(dt); stepCrack(dt); ghostFx(); discoverFx(dt); shieldFx(dt); ropeFx();
    if (!sup && !duel.cine) camRaw.track?.(0.25 * (P.v + B.v), 0.5 * Math.max(P.y, B.y));
    renderHud(); renderPad(); hpLag(); guestMsg(); audioTick();
    const h = heldBits(); // phím đang giữ: gửi khi đổi (nhịp 1 s chạy bằng setInterval, kể cả khi tab ẩn)
    if (duel.role === 'guest' && h !== duel.sentH) { duel.sentH = h; duelSend('in', { h }); }
    if (nowMs - duel.lastRx > DUEL_LOST_MS) { if (duel.role === 'spec') specEnd('🏁 Trận đã kết thúc'); else lost(); return true; }
    if (phase === 'wait' && duel.role === 'spec' && nowMs - (duel.t0w ??= nowMs) > DUEL_WAIT_MS) { specEnd('🏁 Trận đã kết thúc'); return true; }
    if (phase === 'wait' && nowMs - (duel.t0w ??= nowMs) > DUEL_WAIT_MS) { const o = duel.opp, lob = duel.lobby; if (lob) backToLobby(); else leave(); toast(`⏸ ${esc(o)} chưa vào trận sau ${DUEL_WAIT_MS / 1000} s (có thể đang ở tab khác)`); return true; } // khách chờ bản trạng thái đầu tiên: không kẹt mãi
    if (['intro', 'fight', 'roundEnd'].includes(phase) && nowMs - (duel.fullRx ?? nowMs) > DUEL_STALL_MS) { const o = duel.opp; submitted = true; leave(); toast(`⏸ ${esc(o)} đã dừng trận quá ${DUEL_STALL_MS / 1000} s (có thể đang ở tab khác), trận đã dừng`); return true; } // host ẩn tab: nhịp 1 s vẫn tới nhưng trận đứng
    sendMove();
    return true;
  }
  // Khách / khán giả: bộ đệm phát lại. Tin tới lệch nhịp (relay chập chờn) nên không áp ngay mà xếp hàng theo `hc` (đồng hồ host) và phát lại
  // trễ D = độ chập chờn p90 của 45 tin gần nhất + 8 ms, kẹp 15–250 ms, mỗi tin đổi D ≤ 10 %. Gốc lệch đồng hồ = lệch nhỏ nhất đã thấy,
  // nới 2 ms/s (đường chậm dần thì gốc theo kịp). Tab ẩn, tin không có hc (host bản cũ) hoặc hàng > 40 tin thì áp ngay.
  const PRED_MS = 1500, fixRate = (e) => Math.max(-0.5, Math.min(0.5, (e || 0) * 6));
  function snapIn(d) {
    const now = performance.now();
    if (!Number.isFinite(d.hc) || document.hidden) { flushSnaps(); applySnap(d); return; }
    const J = (duel.jb ||= { off: now - d.hc, at: now, dev: [], delay: 60 }), off = now - d.hc;
    J.off = Math.min(J.off + (now - J.at) * 0.002, off); J.at = now;
    J.dev.push(off - J.off); if (J.dev.length > 45) J.dev.shift();
    const p90 = [...J.dev].sort((a, b) => a - b)[Math.floor(J.dev.length * 0.9)] || 0, want = Math.max(15, Math.min(250, p90 + 8));
    J.delay += Math.max(-J.delay * 0.1, Math.min(J.delay * 0.1, want - J.delay));
    (duel.q ||= []).push(d);
    if (duel.role === 'guest' && !d.eo && PHASES.includes(d.ph) && Array.isArray(d.f) && d.f.length === 2 && d.s > (duel.ownS || 0)) { // nhân vật của chính khách: áp ngay (đã tự dự đoán đi / ra đòn), không đệm
      duel.ownS = d.s; ownMark(d); applyF(B, d.f[1]); d.ownDone = true;
    }
    if (duel.q.length > 40) flushSnaps();
  }
  function ownMark(d) { const pr = duel.pred; if (pr && !pr.ok && Number.isInteger(d.iq) && d.iq >= pr.q) { pr.ok = true; pr.okAt = performance.now(); } } // host đã xét lần bấm khách tự dự đoán
  function takeSnap(d) { applySnap(d); if (!d.eo && Array.isArray(d.f) && d.f.length === 2 && Number.isFinite(d.hc)) { duel.prev = duel.cur; duel.cur = d; } }
  function flushSnaps() { while (duel.q?.length) takeSnap(duel.q.shift()); }
  function drainSnaps(now) {
    const Q = duel.q, J = duel.jb, play = now - J.off - J.delay;
    while (Q.length && Q[0].hc <= play) takeSnap(Q.shift());
    const c = duel.cur; if (!c) return;
    const nx = Q.find((d) => !d.eo && Array.isArray(d.f) && d.f.length === 2), p = duel.prev;
    fighters.forEach((F, i) => {
      if (i === 1 && duel.role === 'guest') return; // nhân vật của khách: applyF đã đặt đích theo bản mới nhất
      const a = c.f[i]; if (!a || F.hu == null || F.hu !== num(a.u, LIM + 1)) return; // đã có bản mới hơn áp thẳng (tab ẩn, host bản cũ): để yên
      let u = num(a.u, LIM + 1), v = num(a.v, V_SAN), y = num(a.y, 20);
      const near = (b) => b && Math.hypot(num(b.u, LIM + 1) - u, num(b.v, V_SAN) - v) < 1.6;
      if (nx && near(nx.f[i])) { // giữa bản vừa phát và bản kế: nội suy theo đồng hồ host
        const b = nx.f[i], al = Math.max(0, Math.min(1, (play - c.hc) / Math.max(1, nx.hc - c.hc)));
        u += (num(b.u, LIM + 1) - u) * al; v += (num(b.v, V_SAN) - v) * al; y += (num(b.y, 20) - y) * al;
      } else if (p && near(p.f[i]) && c.hc > p.hc && c.hc - p.hc < 300) { // chưa có bản kế: đi tiếp theo vận tốc hai bản gần nhất, tối đa 70 ms
        const ex = Math.max(0, Math.min(70, play - c.hc)) / (c.hc - p.hc);
        u += (u - num(p.f[i].u, LIM + 1)) * ex; v += (v - num(p.f[i].v, V_SAN)) * ex;
      }
      F.tu = Math.max(-LIM, Math.min(LIM, u)); F.tv = v; F.ty = Math.max(0, y);
    });
  }
  // Khách: dự đoán phần hình của đòn H / J / Y / U khi đang đứng / đi trên sàn (không cúi, không đỡ, không giữa chuỗi combo, đủ nộ, hết hồi
  // chiêu). Host vẫn trọng tài: máu, trúng đòn, hồi chiêu, nộ theo bản trạng thái của host (xem applyF).
  function predictAtk(k, q) {
    const M = B, h = heldBits();
    if (!['jab', 'kick', 'hook', 'hkick'].includes(k) || phase !== 'fight' || sup || duel.cine || !['idle', 'walk'].includes(M.state) || M.y > 0.05 || M.launched || (h & 24) || duel.pred) return;
    let mv = styleMove(M, k);
    if (k === 'jab' || k === 'kick') { // như pick(): đòn trước của chuỗi chạm người trong 0,9 s thì nối chuỗi (đoán sai thì applyF theo host)
      const CH = chainsOf(M).chains, L = k === 'jab' ? 'H' : 'J', cont = M.chainStr && duel.touched && performance.now() - (duel.atkAt || 0) < 900, sq = (cont ? M.chainStr : '') + L;
      mv = MOVES[CH[CH[sq] ? sq : L]];
    }
    if (!mv || mv.meter || (mv.cd && M.cd?.[mv.cdKey || k] > 0)) return;
    M.state = 'atk'; M.atk = mv; M.t = 0; M.tFix = 0; M.face = Math.sign(P.u - M.u) || M.face; M.snapYaw = true;
    duel.pred = { q, key: mv.key, at: performance.now() };
  }
  // Khách: tự đi ngay theo phím (không chờ một vòng relay tới host rồi về) khi nhân vật mình đang đứng / đi trên sàn và đang đấu; gửi vị trí
  // cho host (host kéo theo, có trần tốc độ). Trạng thái khác (trúng đòn, ra đòn, nhảy, cúi, đỡ, cảnh Nộ / phim) theo host như cũ.
  function predictWalk(dt, nowMs) {
    const M = B, h = heldBits(), l = h & 1, r = h & 2;
    const can = phase === 'fight' && !sup && !duel.cine && ['idle', 'walk'].includes(M.state) && M.y <= 0.05 && !M.launched && !(h & 24);
    if (!can) { duel.pu = null; return; }
    if (duel.pu == null || (M.hu != null && Math.abs(M.hu - duel.pu) > 1.5)) duel.pu = M.hu ?? M.u; // bắt đầu (hoặc lệch xa host): lấy vị trí host
    const dir = l && !r ? -1 : r && !l ? 1 : 0;
    if (dir) {
      const fwd = Math.sign(dir) === M.face, step = dir * (fwd ? SPEED_F : SPEED_B) * (M.slowT > 0 ? CALF_SLOW : 1) * dt, gap = duel.pu - P.u;
      const solid = Math.abs(M.v - P.v) < SEP && Math.abs(P.y - M.y) <= 0.9 && !['roll', 'dash'].includes(P.state) && !(P.thrown && P.launched); // như separate() của host
      const into = solid && Math.sign(step) === -Math.sign(gap || -step) && Math.abs(gap + step) < SEP; // chỉ chặn bước đi vào đối thủ, không đẩy theo khi đối thủ lướt / lăn / bật dây qua
      if (!into) duel.pu += step; else if (Math.abs(gap) > SEP) duel.pu = P.u + Math.sign(gap) * SEP;
      M.state = 'walk'; duel.idleAt = 0;
    } else {
      if (M.state === 'walk') M.state = 'idle';
      duel.idleAt ||= nowMs;
      if (M.hu != null) { // đứng yên: theo vị trí host (host đẩy / tách người mà không đổi trạng thái); host còn đang đuổi tới vị trí mình vừa báo thì chờ
        const catching = duel.sentU != null && duel.ptu != null && (M.hu - duel.ptu) * (duel.sentU - M.hu) > 0;
        const k = !catching && nowMs - duel.idleAt > 150 && Math.abs(M.hu - (duel.sentU ?? M.hu)) > 0.05 ? 10 : nowMs - duel.idleAt > 500 ? 4 : 0;
        if (k) duel.pu += (M.hu - duel.pu) * (1 - Math.exp(-k * dt));
      }
    }
    duel.ptu = M.hu;
    duel.pu = Math.max(-LIM, Math.min(LIM, duel.pu));
    M.u = M.tu = duel.pu;
    if ((!duel.idleAt || nowMs - duel.idleAt <= 500) && Math.abs(duel.pu - (duel.sentU ?? 1e9)) > 0.02 && nowMs - (duel.sentUAt || 0) > (budgetLevel(relay) >= 1 ? BUDGET.fightGuestUMs : GUEST_U_MS)) { /* đang đi / vừa dừng: báo vị trí; đứng yên lâu thì đang trượt theo host, không báo (khỏi hai bên đuổi nhau) */ duel.sentU = duel.pu; duel.sentUAt = nowMs; duel.sentH = h; duelSend('in', { h, u: r3(duel.pu) }); } // ≤ 25 tin / giây khi đang đi
  }
  function guestMsg() {
    if (phase === 'intro') showMsg(phaseT < 1.2 ? `HIỆP ${round}` : 'ĐẤU!', phaseT < 1.2 ? 'round' : 'fight');
    else if (phase === 'roundEnd') showMsg(duel.how === 'ko' ? 'K.O.' : 'HẾT GIỜ', duel.how === 'ko' ? 'ko' : '');
    else if (phase === 'over') { if (duel.role === 'spec') showMsg(`🏆 ${esc(wins[0] >= 2 ? duel.opp : duel.opp2)} thắng`, 'round'); else overMsg(wins[1] >= 2, wins[1], wins[0]); }
    else if (duel.role === 'spec' && (phase === 'pick' || phase === 'ready')) showMsg(phase === 'pick' ? 'Hai bên đang chọn môn võ…' : 'Hai bên đang bấm Sẵn sàng…', 'round');
    else if (phase === 'fight' || phase === 'pick' || phase === 'ready') showMsg('');
  }
  function lost() { const o = duel?.opp; forfeit(true); leave(); toast(`⚠️ Mất kết nối với ${esc(o)}, trận đã dừng`); } // đối thủ mất hút giữa trận: báo thắng (họ có báo thua thì mới tính)
  // Chọn môn võ khi đấu người: mỗi người tự chọn; host bắt đầu khi cả hai đã chọn.
  function duelPick(i) {
    if (duel.myPick != null) return;
    duel.myPick = i;
    if (duel.role === 'host') { P.style = myStyle; P.skill = SKILL_OF[myStyle]; if (duel.oppPick != null) duelStart(); }
    else { B.style = myStyle; duel.pickAt = performance.now(); duelSend('pick', { i, ps: duel.ps }); }
    if (pickEl) pickEl.innerHTML = `<div class="fp-title">${STYLES[i].icon} ${STYLES[i].name} <small>Đang chờ ${esc(duel.opp)} chọn môn võ…</small></div>`;
  }
  function duelStart() {
    if (duel.oppPick != null) B.style = STYLES[duel.oppPick].id;
    B.skill = SKILL_OF[B.style];
    pickEl?.remove(); pickEl = null;
    wins = [0, 0]; round = 0; hpSum = 0; submitted = false; duel.n = (duel.n || 0) + 1; eloBefore = stats?.pvpElo ?? 1000; // mỗi trận một mã Elo (đấu lại = trận mới)
    startRound();
  }
  // ---- Thách đấu ----
  let invite = null, asking = null, chooserEl = null, toastEl = null, toastTimer = 0;
  const myMids = new Set(); // mã lời hỏi do chính tab này gửi (tab khác của mình nhận `yes` thì im lặng, không trả `bye` phá trận)
  let infoEl = null, infoTimer = 0;
  function toast(text, buttons = [], ms = 4000) {
    if (!buttons.length) { // thông báo ngắn: khung riêng bên dưới, không đè lời mời / nút Huỷ đang hiện
      infoEl?.remove(); clearTimeout(infoTimer);
      infoEl = document.createElement('div'); infoEl.className = 'fight-invite info'; infoEl.innerHTML = `<span>${text}</span>`;
      document.body.appendChild(infoEl);
      infoTimer = setTimeout(() => { infoEl?.remove(); infoEl = null; }, ms);
      return;
    }
    toastEl?.remove(); clearTimeout(toastTimer);
    toastEl = document.createElement('div');
    toastEl.className = 'fight-invite';
    toastEl.innerHTML = `<span>${text}</span>${buttons.map((b, i) => `<button data-i="${i}" class="${b.cls || ''}">${b.label}</button>`).join('')}`;
    buttons.forEach((b, i) => toastEl.querySelector(`[data-i="${i}"]`).addEventListener('click', (e) => { e.currentTarget.blur(); b.fn(); }));
    document.body.appendChild(toastEl);
    if (!buttons.length) toastTimer = setTimeout(() => { toastEl?.remove(); toastEl = null; }, 4000);
  }
  const closeToast = () => { toastEl?.remove(); toastEl = null; clearTimeout(toastTimer); };
  function tryJoin() { // Space cạnh đài: bảng Võ đài (danh sách trận: Xem / Vào đấu; Tạo phòng, Ghép nhanh, Đấu máy)
    closeChooser();
    chooserEl = document.createElement('div'); document.body.classList.add('fight-choosing'); // ẩn thanh gợi ý đi lại từ lúc mở bảng
    chooserEl.className = 'fight-choose fight-board panel';
    chooserEl.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.w) { const r = rooms.get(b.dataset.w); if (r) startWatch(r); }
      else if (b.dataset.j) { const r = rooms.get(b.dataset.j); if (r) enterPvp('quick', r.h); } // vào phòng chờ của người đó (không được thì ghép nhanh)
      else if (b.dataset.m === 'bot') { closeChooser(); mode = 'bot'; join(); }
      else if (b.dataset.m === 'create' || b.dataset.m === 'quick') enterPvp(b.dataset.m);
      else if (b.dataset.m === 'top3') import('./xephang.js').then((t) => t.openRank('fight')).catch(() => {}); // lối tắt: cửa sổ 🏆 Xếp hạng chung ở mục Võ đài (chunk riêng)
      else if (b.dataset.x != null) closeChooser();
    });
    renderBoard();
    chooserEl.boardT = setInterval(renderBoard, 1000); // tin phòng tới / hết hạn: cập nhật danh sách
    document.body.appendChild(chooserEl);
  }
  function enterPvp(how, target = null) { closeChooser(); mode = 'pvp'; lobbyMode = { how, target }; join(); checkUpdate().catch(() => {}); } // vào đấu người: hỏi luôn có bản mới không (main hiện thanh "Có bản mới")
  function renderBoard() {
    if (!chooserEl) return;
    const st = stats || {}, pvp = !!relay?.has?.('duel'), arena = pvp && !!relay?.has?.('arena'), watch = arena && !!relay?.has?.('watch'), full = arena && arenaFull(), tight = budgetLevel(relay) >= 2; // tight: relay gần hết hạn mức, không mở trận mới
    const live = arena ? liveRooms() : [];
    const fights = live.filter((r) => r.p.length === 2).sort((a, b) => b.since - a.since), waits = live.filter((r) => r.st === 'lobby');
    const rows = [
      ...fights.map((r) => r.st === 'over' ? `<span>🏁</span><b>${esc(r.p[0])} vs ${esc(r.p[1])}</b><span class="fb-info">vừa xong</span><span></span><span></span>` : `<span>🔴</span><b>${esc(r.p[0])} vs ${esc(r.p[1])}</b><span class="fb-info">${['pick', 'ready'].includes(r.st) ? 'đang chuẩn bị' : `hiệp ${Math.max(1, r.r)} · ${r.w[0]}–${r.w[1]}`}</span><span class="fb-info">👁 ${r.wc}</span>${watch ? `<button data-w="${esc(r.id)}" ${r.wc >= MAX_WATCH ? 'disabled title="Đầy khán giả"' : ''}>Xem</button>` : '<span></span>'}`),
      ...waits.map((r) => `<span>🟢</span><b>Phòng của ${esc(r.h)}</b><span class="fb-info">đang chờ</span><span></span><button data-j="${esc(r.id)}" ${full || tight ? 'disabled' : ''}>Vào đấu</button>`),
    ];
    const empty = arena ? 'Chưa có trận nào.' : pvp ? '' : 'Đấu người cần kết nối relay, thử tải lại trang.';
    if (!chooserEl.querySelector('.fb-list')) chooserEl.innerHTML = `<div class="fc-title">🥊 Võ đài</div><div class="fb-list"></div><div class="fb-note fb-empty"></div><div class="fb-note fb-full"></div><div class="fb-acts"></div><div class="fb-note fb-elo"></div><button class="ghost" data-x>Đóng (Esc)</button>`;
    const set = (sel, html) => { const el = chooserEl.querySelector(sel); if (el && el.lastHtml !== html) { el.lastHtml = html; el.innerHTML = html; } return el; };
    // Danh sách: mỗi dòng một phần tử giữ theo mã phòng, chỉ vẽ lại dòng nào đổi (bảng cập nhật mỗi 1 s mà không mất cú bấm / rê chuột)
    const list = chooserEl.querySelector('.fb-list'), ids = [...fights, ...waits].map((r) => r.id);
    for (const el of [...list.children]) if (!ids.includes(el.dataset.id)) el.remove();
    ids.forEach((id, k) => { let el = [...list.children].find((x) => x.dataset.id === id); if (!el) { el = document.createElement('div'); el.className = 'fb-row'; el.dataset.id = id; } if (list.children[k] !== el) list.insertBefore(el, list.children[k] || null); if (el.lastHtml !== rows[k]) { el.lastHtml = rows[k]; el.innerHTML = rows[k]; el.classList.toggle('done', rows[k].startsWith('<span>🏁')); } /* trận ở màn kết quả: mờ, không nút */ });
    list.style.display = ids.length ? '' : 'none';
    set('.fb-empty', ids.length ? '' : empty).style.display = !ids.length && empty ? '' : 'none';
    set('.fb-full', tight ? BUDGET.blockMsg : full ? `Đài đang kín ${MAX_ROOMS} trận` : '').style.display = full || tight ? '' : 'none';
    set('.fb-acts', `${arena ? `<button data-m="create" ${full || tight ? 'disabled' : ''}>⚔️ Tạo phòng</button>` : ''}<button data-m="quick" ${pvp && !full && !tight ? '' : 'disabled'}>⚡ Ghép nhanh</button><button data-m="bot">🤖 Đấu máy</button><button data-m="top3" title="Ai đang dẫn tuần này, ai đạt hạng tuần trước">🏆 Top tuần</button>`);
    set('.fb-elo', `Elo đấu người ${st.pvpElo ?? 1000} · Elo đấu máy ${st.botElo ?? BOT_START_ELO}`);
  }
  // ---- Phòng chờ giao lưu: đứng trên đài chờ; người vào sau tự hỏi những người đang đứng trên đài (relay `ask` có `lobby`),
  // ai cũng đang ở phòng chờ thì tự ghép (người chờ trước làm host), rồi hai bên bấm Sẵn sàng. ----
  const LOBBY_SCAN_MS = 1500, LOBBY_RETRY_MS = 8000, LOBBY_POS_MS = 3000;
  function openLobby() {
    phase = 'lobby'; showMsg('');
    const how = lobbyMode.how === 'create' ? 'create' : 'quick', target = lobbyMode.target; lobbyMode = { how, target: null }; // về lại phòng chờ (đối thủ rời trước trận) thì giữ kiểu phòng, bỏ phòng muốn vào
    lobby = { id: Math.random().toString(36).slice(2, 10), how, target, contacted: new Map(), scanAt: 0 }; // id: mã phòng chờ trong tin phòng
    bot.ch.root.visible = false; hud?.classList.add('lobby'); // phòng chờ không có bot (ẩn thanh máu bên kia)
    pickEl?.remove();
    pickEl = document.createElement('div');
    pickEl.className = 'fight-pick fight-lobby panel';
    pickEl.innerHTML = `<div class="fp-title">⚔️ ${how === 'create' ? 'Phòng của bạn' : 'Ghép nhanh'} <small>Elo đấu người của bạn: <b>${stats?.pvpElo ?? 1000}</b></small></div>
      <div class="fl-wait"><span class="fl-dot"></span> ${how === 'create' ? 'Đang chờ đối thủ… Phòng đã hiện trên bảng Võ đài, ai bấm "Vào đấu" hoặc "Ghép nhanh" sẽ vào phòng.' : 'Đang tìm phòng chờ… Chưa có thì bạn thành phòng chờ, ai bấm "Ghép nhanh" sẽ được ghép với bạn.'}</div>
      <div class="fl-seen"></div>
      <div class="fm-btns"><button data-x>🚪 Rời phòng chờ <kbd>Esc</kbd></button></div>`;
    pickEl.querySelector('[data-x]').addEventListener('click', () => leave());
    document.body.appendChild(pickEl);
  }
  function backToLobby() { // trận ghép từ phòng chờ chưa bắt đầu mà đối thủ rời / huỷ: về lại phòng chờ, không ra khỏi đài
    if (duel) { for (const F of fighters) { const o = limbFire.get(chOf(F)); if (o) { o.fist.visible = o.foot.visible = false; } } endDuel(); }
    resetFighter(B, 2.6); resetFighter(P, -2.6);
    hud?.remove(); overlay?.remove(); superEl?.remove(); openHud(); // HUD vẽ lại không còn tên đối thủ
    openLobby();
  }
  function lobbyScan() { // gọi mỗi khung lúc ở phòng chờ: hỏi lần lượt người đang đứng trên đài
    if (phase !== 'lobby' || duel || asking) return;
    const now = performance.now();
    if (now < lobby.scanAt) return;
    lobby.scanAt = now + LOBBY_SCAN_MS;
    const ok = !!relay?.has?.('duel'), live = ok ? liveRooms() : [], busy = new Set(live.filter((r) => r.p.length === 2).flatMap((r) => r.p)), tight = budgetLevel(relay) >= 2, full = arenaFull() || tight, fullMsg = tight ? BUDGET.blockMsg : `Đài đang kín ${MAX_ROOMS} trận · chờ một trận xong…`;
    const waiting = live.filter((r) => r.st === 'lobby').map((r) => r.h); // ghép nhanh: người đang có phòng chờ trước, rồi người đứng trên đài không ở trận nào
    const near = ok && !full && lobby.how !== 'create' ? [...new Set([...(lobby.target ? [lobby.target] : []), ...waiting, ...ringPeople().filter((n) => !busy.has(n))])] : []; // tạo phòng: chỉ chờ người khác vào
    const seen = !ok ? '⚠️ Mất kết nối relay, đang nối lại… (lâu quá thì tải lại trang)' : lobby.how === 'create' ? (full ? fullMsg : '') : full ? fullMsg : near.length ? `Đang chờ: ${near.join(', ')} · đang ghép…` : 'Chưa có ai khác đang chờ.';
    const el = pickEl?.querySelector('.fl-seen'), line = lobby.verNote || seen; if (el && el.textContent !== line) el.textContent = line; // cho người chờ biết đã thấy ai / relay có nối không / người kia khác bản
    if (!ok || full) return;
    for (const n of near) {
      if (n === myName() || now - (lobby.contacted.get(n) ?? -1e9) < LOBBY_RETRY_MS) continue;
      lobby.contacted.set(n, now);
      const mid = Math.random().toString(36).slice(2, 10);
      myMids.add(mid);
      asking = { to: n, mid, lobby: true, timer: setTimeout(() => { if (asking?.mid === mid) asking = null; }, 4000) };
      relay.send({ t: 'duel', to: n, k: 'ask', d: { mid, lobby: 1, v: DUEL_VER } });
      return;
    }
  }
  // ---- Sẵn sàng (sau khi ghép đôi, trước khi chọn môn võ) ----
  function openReady() {
    phase = 'ready'; showMsg(''); hud?.classList.remove('lobby');
    pickEl?.remove();
    pickEl = document.createElement('div');
    pickEl.className = 'fight-pick fight-lobby panel';
    pickEl.innerHTML = `<div class="fp-title">⚔️ Gặp đối thủ: ${esc(duel.opp)} <small>hai bên cùng bấm Sẵn sàng thì vào chọn môn võ</small></div>
      <div class="fl-ready"></div>
      <div class="fm-btns"><button data-r>✅ Sẵn sàng <kbd>Enter</kbd></button><button data-x>🚪 Rời <kbd>Esc</kbd></button></div>`;
    pickEl.querySelector('[data-r]').addEventListener('click', (e) => { e.currentTarget.blur(); readyUp(); });
    pickEl.querySelector('[data-x]').addEventListener('click', () => leave());
    document.body.appendChild(pickEl);
    renderReady();
  }
  function renderReady() {
    const el = pickEl?.querySelector('.fl-ready'); if (!el || !duel) return;
    const rd = duel.rd || [false, false], meI = duel.role === 'host' ? 0 : 1;
    const txt = `<span class="${rd[meI] ? 'ok' : ''}">${rd[meI] ? '✅' : '⏳'} Bạn</span><span class="${rd[1 - meI] ? 'ok' : ''}">${rd[1 - meI] ? '✅' : '⏳'} ${esc(duel.opp)}</span>`;
    if (el.innerHTML !== txt) el.innerHTML = txt;
  }
  function readyUp() {
    if (phase !== 'ready' || !duel) return;
    if (duel.role === 'host') { duel.rd[0] = true; renderReady(); checkReady(); }
    else { duel.rd = duel.rd || [false, false]; duel.rd[1] = true; renderReady(); duelSend('in', { ready: 1 }); }
  }
  function checkReady() { if (duel?.role === 'host' && phase === 'ready' && duel.rd[0] && duel.rd[1]) openPick(); } // host mở lượt chọn môn võ cho cả hai
  function closeChooser() { clearInterval(chooserEl?.boardT); chooserEl?.remove(); chooserEl = null; document.body.classList.remove('fight-choosing'); }
  function sendAsk(to) {
    if (asking || duel || !relay?.connected) return;
    const mid = Math.random().toString(36).slice(2, 10);
    myMids.add(mid);
    asking = { to, mid, timer: setTimeout(() => { if (asking?.mid === mid) { relay.send({ t: 'duel', to, k: 'cancel', d: { mid } }); asking = null; toast(`⌛ ${esc(to)} chưa trả lời lời thách đấu`); } }, DUEL_ASK_MS) };
    relay.send({ t: 'duel', to, k: 'ask', d: { mid, v: DUEL_VER } });
    toast(`⏳ Đã thách đấu <b>${esc(to)}</b>, chờ trả lời…`, [{ label: 'Huỷ', cls: 'ghost', fn: cancelAsk }]);
  }
  function cancelAsk() { if (!asking) return; relay?.send({ t: 'duel', to: asking.to, k: 'cancel', d: { mid: asking.mid } }); clearTimeout(asking.timer); asking = null; closeToast(); }
  function showInvite(from, mid) {
    invite = { from, mid, timer: setTimeout(() => { if (invite?.mid === mid) declineInvite(); }, DUEL_ASK_MS) };
    toast(`⚔️ <b>${esc(from)}</b> thách đấu với bạn!`, [{ label: 'Đồng ý <kbd>Enter</kbd>', fn: acceptInvite }, { label: 'Từ chối', cls: 'ghost', fn: declineInvite }]);
  }
  function declineInvite() { if (!invite) return; relay?.send({ t: 'duel', to: invite.from, k: 'no', d: { mid: invite.mid } }); clearTimeout(invite.timer); invite = null; closeToast(); }
  function acceptInvite() {
    if (!invite) return;
    const { from, mid, lobby: lob } = invite; clearTimeout(invite.timer); invite = null; closeToast();
    const tid = Math.random().toString(36).slice(2, 8);
    if (!relay?.send({ t: 'duel', to: from, k: 'yes', d: { mid, tid, v: DUEL_VER } })) { toast('⚠️ Mất kết nối, chưa nhận được lời thách đấu'); return; }
    startDuel('host', from, mid, tid, !!lob);
  }
  function startDuel(role, opp, mid, tid, fromLobby = false) {
    const oppM = memberByName(opp);
    if (!oppM || !me) { relay?.send({ t: 'duel', to: opp, k: 'bye', d: { mid } }); toast(`⚠️ Không thấy ${esc(opp)} trong văn phòng`); return; }
    if (game.active) leave(); // đang đấu bot: bỏ trận giữa chừng (tính thua như tự rời) để vào trận với người
    closeChooser();
    if (asking) { relay?.send({ t: 'duel', to: asking.to, k: 'cancel', d: { mid: asking.mid } }); clearTimeout(asking.timer); asking = null; }
    if (invite) { relay?.send({ t: 'duel', to: invite.from, k: 'no', d: { mid: invite.mid, busy: 1 } }); clearTimeout(invite.timer); invite = null; }
    closeToast();
    duel = { role, opp, mid, tid, lobby: fromLobby, oppM, myPick: null, oppPick: null, h: 0, lastRx: performance.now(), fullRx: performance.now(), tok: DUEL_IN_RATE, tokAt: performance.now(), seq: 0, ps: -1, sentH: -1, how: 'ko', cine: 0 };
    outbox = []; sendT = 0;
    // Nhịp 1 s (setInterval chạy cả khi tab ẩn, khác rAF): khách nhắc phím đang giữ, host nhắc "còn đây" để trận không bị coi là mất kết nối khi một bên chuyển tab chốc lát.
    duel.beat = setInterval(() => {
      if (!duel) return;
      if (duel.role === 'host') { const nw = performance.now(); for (const [n, t] of duel.watchers || []) if (nw - t > WATCH_TTL_MS) duel.watchers.delete(n); roomBeat(); if (['ready', 'pick', 'over'].includes(phase)) hostSend(1); else if (nw - (duel.txAt || 0) > 900) duelSend('st', { s: ++snapSeq, hc: Math.round(nw), eo: 1, ev: [] }); afkCheck(); return; } /* nhắc 'còn đây' chỉ khi đã im ≥ 0,9 s */ // pha Sẵn sàng / chọn môn / kết quả không cần mô phỏng: gửi bản đầy đủ cả khi tab host ẩn (rAF dừng)
      if (performance.now() - (duel.txAt || 0) > (['ready', 'pick', 'over'].includes(phase) ? QUIET_S * 1000 - 100 : 900)) duelSend('in', { h: heldBits() }); // khách nhắc phím giữ khi đã im ≥ 0,9 s (chọn môn / Sẵn sàng / kết quả: ≥ 3 s)
      if (afkCheck()) return;
      if (phase === 'pick' && duel.myPick != null && performance.now() - (duel.pickAt || 0) > QUIET_S * 1000) { duel.pickAt = performance.now(); duelSend('pick', { i: duel.myPick, ps: duel.ps }); } // tin chọn kỹ năng lạc: gửi lại (host bỏ bản trùng)
    }, 1000);
    bot.ch.root.visible = false; if (oppM.tag) oppM.tag.visible = false;
    join();
    toast(`⚔️ Vào trận với <b>${esc(opp)}</b>!`);
  }
  function endDuel() { // gọi từ leave()
    const d = duel; if (!d) return;
    if (d.role === 'spec') relay?.send({ t: 'duel', to: d.opp, k: 'unwatch', d: { mid: d.mid } }); // khán giả thôi xem (không phải rời trận)
    else relay?.send({ t: 'duel', to: d.opp, k: 'bye', d: { mid: d.mid, tid: d.tid } });
    if (d.role === 'spec') me.ch.root.visible = true;
    if (d.oppM2?.tag) d.oppM2.tag.visible = true; if (d.oppM2) d.oppM2.ch.fightU = 0;
    clearInterval(d.beat);
    duel = null;
    bot.ch.root.visible = true; if (d.oppM?.tag) d.oppM.tag.visible = true;
    d.oppM.ch.fightU = 0;
    for (const F of fighters) { F.tu = F.tv = F.ty = null; F.cinePose = null; }
  }
  // Hai máy khác phiên bản võ đài: hỏi trang có bản mới không (main: so index.html) → mình cũ thì hiện thanh "Có bản mới", không thì nhờ người kia tải lại.
  const verWarned = new Map(); // tên → lần báo (mỗi người tối đa một lần / 60 s)
  function verMismatch(name) {
    lobby?.contacted.set(name, Infinity); // phòng chờ: thôi hỏi người này (tránh vòng ghép → huỷ với client cũ)
    const now = performance.now(); if (now - (verWarned.get(name) ?? -1e9) < 60_000) return; verWarned.set(name, now);
    const say = (mine) => {
      const msg = (n) => (mine ? `⚠️ Bạn đang dùng bản cũ của võ đài, tải lại trang (Ctrl+R) rồi vào lại để đấu với ${n}` : `⚠️ ${n} đang dùng bản cũ của võ đài, nhờ ${n} tải lại trang (Ctrl+R) rồi vào lại`);
      toast(msg(esc(name)));
      if (lobby) { lobby.verNote = msg(name); const el = pickEl?.querySelector('.fl-seen'); if (el) el.textContent = lobby.verNote; } // phòng chờ: giữ dòng này (textContent, không chèn HTML)
    };
    checkUpdate().then(say, () => say(false));
  }
  function onDuelMsg(m) {
    const d = m.d || {};
    if (duel?.role === 'spec' && m.from === duel.opp && d.mid === duel.mid && duel.tid == null && typeof d.tid === 'string') duel.tid = d.tid; // khán giả: mã tab host lấy từ bản trạng thái đầu tiên
    switch (m.k) {
      case 'watch': // khán giả xin xem trận mình đang làm chủ (tối đa MAX_WATCH người, nhắc lại mỗi 5 s, quá WATCH_TTL_MS thì bỏ)
        if (duel?.role !== 'host' || d.mid !== duel.mid || m.from === duel.opp || !relay?.has?.('watch')) return;
        duel.watchers ??= new Map();
        if (duel.watchers.has(m.from) || duel.watchers.size < MAX_WATCH) duel.watchers.set(m.from, performance.now()); else relay.send({ t: 'duel', to: m.from, k: 'no', d: { mid: d.mid, full: 1 } });
        return;
      case 'unwatch': if (duel?.role === 'host' && d.mid === duel.mid) duel.watchers?.delete(m.from); return;
      case 'ask':
        if (d.v !== DUEL_VER) { // khác bản: không ghép, báo cả hai bên (bên cũ không hiểu 'ver' thì chỉ thấy bị từ chối / tiếp tục chờ)
          if (!game.active && !d.lobby) relay.send({ t: 'duel', to: m.from, k: 'no', d: { mid: d.mid, ver: DUEL_VER } }); // thách đấu thường lúc mình không ở đài: vẫn trả lời để người thách khỏi chờ
          else if (game.active) { relay.send({ t: 'duel', to: m.from, k: 'no', d: { mid: d.mid, busy: 1, ver: DUEL_VER } }); verMismatch(m.from); }
          return;
        }
        if (d.lobby) { // phòng chờ giao lưu: mình cũng đang chờ thì tự ghép (người chờ trước làm host); không thì báo bận, im lặng
          if (!game.active) return; // không ở đài (vd. tab khác của mình): im lặng, người hỏi tự hết hạn (trả 'no' sớm có thể đè 'yes' của tab đang chờ)
          if (phase !== 'lobby' || duel || document.hidden || arenaFull() || budgetLevel(relay) >= 2) { relay.send({ t: 'duel', to: m.from, k: 'no', d: { mid: d.mid, busy: 1 } }); return; } // đài kín 4 trận: chưa ghép thêm // tab ẩn: không ghép (rAF dừng, không gửi được bản trạng thái → người kia kẹt ở "Đang vào trận…")
          if (asking?.to === m.from && myName() > m.from) return; // hai người hỏi nhau cùng lúc: người tên nhỏ hơn làm host
          if (asking) { relay.send({ t: 'duel', to: asking.to, k: 'cancel', d: { mid: asking.mid } }); clearTimeout(asking.timer); asking = null; } // đang hỏi người khác: huỷ lời đó trước
          invite = { from: m.from, mid: d.mid, lobby: true }; acceptInvite(); return;
        }
        if (asking?.to === m.from && !duel) { // hai người thách nhau cùng lúc: người tên nhỏ hơn nhận lời của bên kia (làm host), bên kia bỏ qua lời của mình
          if (myName() < m.from) { clearTimeout(asking.timer); asking = null; invite = { from: m.from, mid: d.mid }; acceptInvite(); }
          return;
        }
        if (duel || invite || !me || budgetLevel(relay) >= 2) relay.send({ t: 'duel', to: m.from, k: 'no', d: { mid: d.mid, busy: 1 } }); else showInvite(m.from, d.mid); // relay gần hết hạn mức: không nhận trận mới
        return;
      case 'cancel':
        if (invite?.from === m.from && invite.mid === d.mid) { clearTimeout(invite.timer); invite = null; closeToast(); toast(`${esc(m.from)} đã huỷ lời thách đấu`); }
        else if (duel?.role === 'host' && duel.opp === m.from && duel.mid === d.mid) { if (duel.lobby) backToLobby(); else leave(); toast(`${esc(m.from)} đã huỷ lời thách đấu`); } // huỷ đúng lúc mình vừa đồng ý
        return;
      case 'yes':
        if (asking?.to === m.from && asking.mid === d.mid && d.v !== DUEL_VER) { relay.send({ t: 'duel', to: m.from, k: 'bye', d: { mid: d.mid, tid: d.tid } }); clearTimeout(asking.timer); asking = null; verMismatch(m.from); return; } // bên kia bản cũ (không kiểm phiên bản) vẫn đồng ý: huỷ, báo tải lại
        if (asking?.to === m.from && asking.mid === d.mid) { const lob = !!asking.lobby; clearTimeout(asking.timer); asking = null; closeToast(); startDuel('guest', m.from, d.mid, d.tid, lob); }
        else if (myMids.has(d.mid) && !(duel?.role === 'guest' && duel.opp === m.from && duel.mid === d.mid && d.tid === duel.tid)) relay.send({ t: 'duel', to: m.from, k: 'bye', d: { mid: d.mid, tid: d.tid } }); // đồng ý muộn (đã huỷ / hết hạn) hoặc tab thứ hai của host: bảo tab đó thôi
        return;
      case 'no': if (duel?.role === 'spec' && m.from === duel.opp && d.mid === duel.mid && d.full) { specEnd('👁 Trận đã đủ khán giả'); return; }
        if (asking?.to === m.from && asking.mid === d.mid && d.ver && d.ver !== DUEL_VER) { clearTimeout(asking.timer); asking = null; verMismatch(m.from); return; }
        if (asking?.to === m.from && asking.mid === d.mid) { const lob = asking.lobby; clearTimeout(asking.timer); asking = null; if (lob) return; toast(`🙅 ${esc(m.from)} ${d.busy ? 'đang bận' : 'đã từ chối'} lời thách đấu`); } return;
      default:
    }
    if (!duel || m.from !== duel.opp || d.mid !== duel.mid || (d.tid && d.tid !== duel.tid)) return; // tin của trận khác / tab host khác
    duel.lastRx = performance.now();
    if (m.k === 'bye') { const o = duel.opp; forfeit(true); if (duel.lobby && ['ready', 'pick', 'wait'].includes(phase)) { backToLobby(); toast(`🚪 ${esc(o)} đã rời, quay lại phòng chờ`); return; } leave(); toast(`🚪 ${esc(o)} đã rời trận`); return; }
    if (duel.role === 'host') {
      if (m.k === 'pick') { if (phase === 'pick' && d.ps === pickSeq && Number.isInteger(d.i) && d.i >= 0 && d.i < STYLES.length && duel.oppPick == null) { duel.oppPick = d.i; if (duel.myPick != null) duelStart(); } } // i = thứ tự môn võ (kỹ năng đi theo môn); môn khách chỉ áp lúc vào trận (không lộ cho host lúc còn chọn)
      else if (m.k === 'in') { if (Number.isInteger(d.h)) { if ((d.h & 31) !== duel.h) sendT = 1; duel.h = d.h & 31; if (phase === 'fight') duelInputs(); /* áp phím giữ (S cúi…) trước khi xử lý lần bấm đi kèm */ } if (Number.isFinite(d.u) && phase === 'fight' && ['idle', 'walk'].includes(B.state) && B.y <= 0.05) { B.gu = Math.max(-LIM, Math.min(LIM, d.u)); B.guAt = performance.now(); } /* khách vừa đi: host kéo theo (không ép gửi bản trạng thái: khách tự dự đoán bước đi, đỡ tin) */ if (d.ready && phase === 'ready') { duel.rd[1] = true; renderReady(); checkReady(); } if (d.again) rematch(); if (INPUTS.includes(d.p)) { const now = performance.now(); duel.tok = Math.min(DUEL_IN_RATE, duel.tok + ((now - duel.tokAt) / 1000) * DUEL_IN_RATE); duel.tokAt = now; if (duel.tok >= 1) { duel.tok--; act(B, d.p, d.rd === 1 || d.rd === -1 ? d.rd : 0); sendT = 1; } /* lần bấm hợp lệ: gửi bản trạng thái ngay khung sau */ if (Number.isInteger(d.q) && d.q > (duel.iq || 0)) duel.iq = d.q; /* số lần bấm đã xét: khách biết bản trạng thái nào đã tính lần bấm nó tự dự đoán */ } } // chỉ nhận phím hợp lệ, tối đa ~15 lần bấm / giây (client sửa đổi không dồn phím tỉnh choáng / phá combo được)
    } else if (m.k === 'st') snapIn(d);
  }
  relay?.onMessage((m) => { if (m.t === 'duel') onDuelMsg(m); else if (m.t === 'room') onRoom(m); });
  // ---- Phòng võ đài qua relay (kênh 'arena'): chủ phòng phát {t:'room'} mỗi ROOM_BEAT_MS (và khi đổi pha / tỉ số); mọi máy nạp võ đài nghe
  // để biết trận nào đang diễn ra (xem trận). Không qua Convex. ----
  const rooms = new Map(); // id (mã trận) → { id, h (chủ phòng), p: [chủ, đối thủ], st (pha), r, w, wc, at }
  const arenaSub = () => { if (relay?.has?.('arena')) relay.send({ t: 'watch', table: 'arena', on: true }); };
  relay?.onStatus((on) => { if (on) arenaSub(); });
  arenaSub();
  function onRoom(m) {
    const d = m.d;
    if (!d || typeof d.id !== 'string' || !d.id || d.id.length > 16 || d.h !== m.from) return; // chỉ chủ phòng tự báo phòng của mình
    const own = rooms.get(d.id)?.h ?? (duel?.role === 'spec' && duel.mid === d.id ? duel.opp : null); // phòng đã biết chủ: người khác không đóng / ghi đè được
    if (own && own !== m.from) return;
    if (d.end) { rooms.delete(d.id); if (duel?.role === 'spec' && duel.mid === d.id && duel.opp === m.from) specEnd('🏁 Trận đã kết thúc'); return; }
    const p = Array.isArray(d.p) ? d.p.slice(0, 2).map((x) => String(x).slice(0, 40)) : [], one = d.st === 'lobby'; // phòng chờ: chỉ chủ phòng
    if (p.length !== (one ? 1 : 2) || p.some((x) => !x) || p[0] !== d.h) return;
    const old = rooms.get(d.id), now = performance.now();
    for (const [k, r] of rooms) if (r.h === d.h && k !== d.id) rooms.delete(k); // mỗi chủ phòng giữ 1 phòng (4 tin room giả làm đài 'đầy')
    rooms.set(d.id, { id: d.id, h: d.h, p, since: old && old.p.length === p.length ? old.since : now, st: one ? 'lobby' : PHASES.includes(d.st) ? d.st : 'wait', r: Math.max(0, d.r | 0), w: Array.isArray(d.w) ? [d.w[0] | 0, d.w[1] | 0] : [0, 0], wc: Math.min(MAX_WATCH, Math.max(0, d.wc | 0)), at: performance.now() });
  }
  function liveRooms() { // phòng còn phát tin trong ROOM_TTL_MS, không phải phòng của mình
    const now = performance.now();
    for (const [k, r] of rooms) if (now - r.at > ROOM_TTL_MS) rooms.delete(k);
    return [...rooms.values()].filter((r) => r.h !== myName() && !r.p.includes(myName()));
  }
  function myRoom() { // phòng của mình: trận mình làm chủ, hoặc phòng chờ đấu người
    if (!game.active) return null;
    if (duel?.role === 'host') return { id: duel.mid, h: myName(), p: [myName(), duel.opp], st: phase, r: round, w: wins, wc: duel.watchers?.size || 0 };
    if (!duel && phase === 'lobby' && lobby?.id) return { id: lobby.id, h: myName(), p: [myName()], st: 'lobby', r: 0, w: [0, 0], wc: 0 };
    return null;
  }
  let roomSent = null; // { id, key, at }: tin phòng gửi gần nhất
  function roomBeat() { // phát tin phòng mỗi ROOM_BEAT_MS và ngay khi pha / hiệp / tỉ số / số khán giả đổi; phòng đổi / rời đài thì báo phòng cũ đã đóng
    if (!relay?.has?.('arena')) { roomSent = null; return; }
    const r = myRoom(), now = performance.now();
    if (roomSent && roomSent.id !== r?.id) { relay.send({ t: 'room', d: { id: roomSent.id, h: myName(), end: 1 } }); roomSent = null; }
    if (!r) return;
    const key = `${r.st}|${r.r}|${r.w[0]}|${r.w[1]}|${r.wc}`;
    if (roomSent && key === roomSent.key && now - roomSent.at < ROOM_BEAT_MS) return;
    if (relay.send({ t: 'room', d: r })) roomSent = { id: r.id, key, at: now };
  }
  const LIVE_PH = ['ready', 'pick', 'intro', 'fight', 'roundEnd']; // pha tính vào giới hạn trận (màn kết quả không tính)
  function arenaFull() { // đã đủ MAX_ROOMS trận đấu người (trận của mình nếu đang làm chủ cũng tính)
    liveRooms();
    const ids = new Set([...rooms.values()].filter((r) => r.p.length === 2 && LIVE_PH.includes(r.st)).map((r) => r.id));
    if (duel?.role === 'host' && LIVE_PH.includes(phase)) ids.add(duel.mid);
    return ids.size >= MAX_ROOMS;
  }
  // Một sàn 3D, mỗi máy tự chọn trận hiện lên sàn: trận của mình (đấu / xem), không thì trận nổi bật (trận đấu mới nhất), không có trận
  // thì những người đang có phòng chờ. Người ở phòng khác đứng cạnh đài (main.js đặt theo số thứ tự trả về). Tính lại mỗi 0,5 s.
  let ringView = { at: -1e9, aside: new Map(), shown: null };
  function asideOf(name) {
    const now = performance.now();
    if (now - ringView.at > 500) {
      const live = (liveRooms(), [...rooms.values()]), mine = duel ? duel.mid : game.active ? (phase === 'lobby' && lobby?.id) || 'self' : null; /* đang đấu máy: sàn là trận của mình */
      const shown = mine ?? live.filter((r) => r.p.length === 2).sort((a, b) => b.since - a.since)[0]?.id ?? null;
      const aside = new Map();
      for (const r of live) if (r.id !== shown && !(shown == null && r.st === 'lobby')) for (const n of r.p) if (n !== myName() && !aside.has(n)) aside.set(n, aside.size);
      ringView = { at: now, aside, shown };
    }
    return ringView.aside.get(name) ?? -1;
  }
  function startWatch(r) { // vào xem một trận (khán giả): không gửi phím, không tính Elo, Esc rời
    if (game.active || !me || !relay?.has?.('watch')) return;
    const other = r.p.find((n) => n !== r.h) || r.p[1], hM = memberByName(r.h), oM = memberByName(other);
    closeChooser();
    if (!hM || !oM) { toast('⚠️ Không thấy hai người chơi trong văn phòng'); return; }
    duel = { role: 'spec', opp: r.h, opp2: other, mid: r.id, tid: null, lobby: false, oppM: hM, oppM2: oM, myPick: null, oppPick: null, h: 0, lastRx: performance.now(), fullRx: performance.now(), tok: 0, tokAt: 0, seq: 0, ps: -1, sentH: 0, how: 'ko', cine: 0 };
    relay.send({ t: 'duel', to: r.h, k: 'watch', d: { mid: r.id } });
    duel.beat = setInterval(() => { if (duel?.role === 'spec') relay.send({ t: 'duel', to: duel.opp, k: 'watch', d: { mid: duel.mid } }); }, ROOM_BEAT_MS); // nhắc host mình còn xem
    bot.ch.root.visible = false; for (const x of [hM, oM]) if (x.tag) x.tag.visible = false;
    me.ch.root.visible = false; // khán giả: ẩn nhân vật của mình (đứng trên sàn thì chồng lên hai người đấu)
    join();
  }
  function specEnd(msg) { leave(); toast(msg); }
  addEventListener('visibilitychange', () => { if (document.hidden && FIGHT_TRACKS.includes(music.track)) { musicWant = false; music.stop(music.track); } }); // máy hát đang giữ kênh nhạc thì để yên (quay lại không giành) // tab ẩn: trận đứng (rAF) thì nhạc cũng thôi; quay lại audioTick bật lại
  relay?.onStatus((on) => { if (!on && duel) toast('⚠️ Mất relay, đang nối lại…'); }); // relay chập chờn: chưa huỷ trận, quá DUEL_LOST_MS không nghe đối thủ mới dừng

  // ---- Mô phỏng cân bằng (chỉ khi tạo với sim: true, game thật không dùng): hai bot đấu một trận 3 hiệp, không vẽ, không cảnh phim ----
  function simMatch(stP, stB, lvP = 0, lvB = 0) {
    simLv = [lvP, lvB]; simOn = true; game.active = true; sup = null; cinePending = null;
    P.style = stP; P.skill = SKILL_OF[stP]; B.style = stB; B.skill = SKILL_OF[stB];
    wins = [0, 0]; round = 0; hpSum = 0; submitted = true;
    startRound();
    for (let n = 0; phase !== 'over' && n < 400 / SIM_H; n++) simStep(SIM_H);
    simOn = false; game.active = false; phase = 'idle';
    return [...wins];
  }
  // Trang phục theo môn võ (world.js setOutfit 'ma_<môn>'): main hỏi cho mình / đối thủ đấu người / bot mỗi khung. Lúc chọn môn: mặc thử theo thẻ đang rê.
  function outfitOf(who) {
    if (!game.active) return null;
    const F = who === 'me' ? ME() : who === 'opp' ? (duel ? other(ME()) : null) : !duel && phase !== 'pick' ? B : null;
    return F ? `ma_${F.style}` : null;
  }
  // Bot đứng thủ trên đài khi không có trận (main gọi mỗi khung khi game không active).
  function idleBot() { B.u = 2.6; B.v = 0; B.face = -1; B.y = 0; B.state = 'idle'; applyPose(B, 0); B.yaw = -Math.PI / 2; bot.ch.root.rotation.y = B.yaw; } // ngoài trận: đứng thủ quay ngang
  idleBot();
  // Đọc nhanh trạng thái để đo độ mượt (scripts/measure-fight-lag.mjs, chỉ bản local gắn vào window): vai, pha, vị trí / trạng thái / tư thế đang vẽ của hai người.
  const probe = () => ({ role: duel?.role || (game.active ? mode : null), phase, sup: !!sup, cine: !!(cine || duel?.cine), near: !!game.near, active: game.active, f: fighters.map((F) => ({ u: F.u, v: F.v, y: F.y, st: F.state, t: F.t, a: F.atk?.key || null, pose: F.pose, pu: F.poseU, hp: F.hp })) });
  return { game, probe, update, onKey, leave, lobby: () => { if (!game.active) tryJoin(); }, JOIN_RANGE, WATCH_RANGE, idleBot, outfitOf, ...(sim ? { simMatch, tally } : {}), botPose: () => `f_${B.pose}`, mePose: () => `f_${ME().pose}`, oppPose: () => `f_${(ME() === B ? P : B).pose}`, duelOpp: () => duel?.oppM || null, duelMembers: () => (duel ? (duel.role === 'spec' ? [duel.oppM, duel.oppM2] : [duel.oppM]) : []), spectating: () => duel?.role === 'spec', asideOf, poseOfM: (m) => { const F = fighters.find((x) => chOf(x) === m.ch); return F ? `f_${F.pose}` : 'f_stance'; }, outfitOfM: (m) => { const F = game.active && fighters.find((x) => chOf(x) === m.ch); return F ? `ma_${F.style}` : null; } };
}
