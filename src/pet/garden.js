// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Vườn Pet trong văn phòng (B1 chặng a): sân phía tây qua cửa hông, 20 ô, pet của mọi người từ D1 (pet-worker/), bảng Nhận nuôi.
// Chunk riêng, main.js nạp khi tới gần vườn hoặc bấm nút. Thiết kế: (d2).
// Không thêm tin relay (pet đứng yên = 0 tin); dữ liệu qua Worker, làm mới ≤ 1 lần / 60 s khi mình đang ở vườn (store.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sheenOf, clearSheen } from './sheen.js'; // ✨ Lông mượt
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { createCat, createCatHerd, STYLES, petUniforms, strideOf, advanceGait } from '../pet-cat.js';
import { createStore } from './store.js';
import { plotLayout } from './thac-geo.js'; // 💧 toạ độ 20 ô + luật "thác trúng ô thì dời sang phải" (hàm thuần, dùng chung gói chính)

export const CURRENCY = { name: 'Công Đức', icon: '🪷' }; // một hằng số duy nhất cho mọi chỗ hiển thị tiền (mục c)
const PLOTS = 20, NEAR_MAX = 6, HERD_CAP = 20, POLL_MS = 15_000, ACTIVE_IDLE_MS = 3 * 60_000; // POLL_MS 60 → 15 s (qua vận hành): chỉ khi ở vườn, tab hiện, còn hoạt động
const TYPE = [['😎', 'Ngầu'], ['🥰', 'Dễ thương'], ['🤪', 'Ngố hài']];
// 5 loài × 3 kiểu (khoá kiểu = STYLES của pet-cat.js; breed gửi Worker = STYLES[kiểu].breed).
const SPECIES = [
  { id: 'cat', icon: '🐱', name: 'Mèo', kinds: ['ngau', 'cute', 'goofy'], lines: ['Maine Coon lông xù, sẹo ngang mắt, hoa đỏ cài đầu', 'Scottish Fold tai cụp, mặt tròn như bánh mochi', 'Sphynx trụi lông, tai dơi, mặc áo len lệch vai'] },
  { id: 'dog', icon: '🐶', name: 'Chó', kinds: ['phuquoc', 'corgi', 'pug'], lines: ['Phú Quốc xoáy lưng, mắt sáng, cười khi thở', 'Corgi chân ngắn, mông tròn như ổ bánh mì', 'Pug mặt xệ, mắt lệch, lưỡi thè'] },
  { id: 'goose', icon: '🪿', name: 'Ngỗng', kinds: ['lion', 'plume', 'crane'], lines: ['Ngỗng sư tử u trán to, ưỡn ngực đi tuần', 'Ngỗng lông xù tròn như cục bông', 'Ngỗng cổ cò ngoằn ngoèo, kêu lạc giọng'] },
  { id: 'pig', icon: '🐷', name: 'Heo', kinds: ['boar', 'minipig', 'meishan'], lines: ['Heo rừng sọc dưa, nanh nhỏ, lông gáy dựng', 'Heo hồng mini mũi hình tim, má phính', 'Heo Ỉ bụng xệ chạm đất, ngủ ngáy'] },
  { id: 'snake', icon: '🐍', name: 'Rắn', kinds: ['cobra', 'python', 'hech'], lines: ['Hổ mang chúa, xoè mang oai vệ', 'Trăn bóng cuộn tròn như cái nút', 'Rắn mũi hếch, hay giả chết'] },
];
const KIND = Object.fromEntries(SPECIES.flatMap((s) => s.kinds.map((k, i) => [k, { sp: s, i, breed: STYLES[k].breed, name: STYLES[k].name }])));
const KIND_OF_BREED = Object.fromEntries(Object.entries(KIND).map(([k, v]) => [v.breed, k]));
const KINDX = { ...KIND, bip: { sp: { id: 'bat' }, i: 0, breed: 'bip', name: 'Dơi Píp · duy nhất' } }; // 🦇 Píp (pet ngoài 20 ô, season/bip.js) cho màn Đồng hành / tắm
const ERR = {
  off: 'Vườn Pet chưa mở, chờ chút nhé', net: 'Mất kết nối, thử lại sau', auth: 'Phiên hết hạn, tải lại trang giúp mình', member: 'Chỉ thành viên team mới nhận nuôi được', rate: 'Thao tác hơi nhanh, thử lại sau ít giây nhé',
  'name-taken': 'Tên này đã có bạn khác đặt', money: 'Chưa đủ Công Đức', wait: 'Bạn đang trong thời gian chờ đổi pet', prio: 'Bé này chưa mở nhận nuôi', 'not-board': 'Bé này đã có chủ rồi', own: 'Đây là bé của bạn', 'no-pet': 'Bạn chưa có bé nào', confirm: 'Hết hạn xác nhận, thử lại nhé', pet: 'Không thấy bé này', name: 'Tên từ 1 đến 20 ký tự', full: 'Vườn đã đủ 20 bé', 'has-pet': 'Bạn đang nuôi một bé rồi', busy: 'Nhiều người cùng nhận, thử lại nhé', bad: 'Lựa chọn chưa hợp lệ',
};

const css = document.createElement('style');
css.textContent = `.pg-card{position:fixed;right:20px;top:50%;transform:translateY(-50%);z-index:60;width:min(430px,calc(100vw - 24px));max-height:min(420px,calc(100vh - 40px));overflow:auto;background:#fff;color:#1f2937;border-radius:16px;box-shadow:0 18px 60px rgba(0,0,0,.35);padding:16px 18px;font:14px/1.45 Inter,system-ui,sans-serif}
.pg-card h3{margin:0 0 4px;font-size:18px;height:24px;line-height:24px;padding-right:24px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pg-right{position:fixed;right:14px;top:64px;z-index:30;display:flex;flex-direction:column;align-items:flex-end;gap:8px;max-height:calc(100vh - 160px);pointer-events:none}.pg-right>*{position:static!important;pointer-events:auto;flex:none}.pg-right>.pg-me,.pg-right>.pg-help{flex:0 1 auto;min-height:0;overflow:auto}.pg-right>.pg-card.pg-help{width:236px;transform:none;max-height:none;box-sizing:border-box;padding:10px 12px;border-radius:14px;font-size:13px;box-shadow:0 6px 24px rgba(0,0,0,.2)}.pg-help h3{font-size:15px;padding-right:20px}.pg-help .sub{font-size:12px;margin-bottom:6px}.pg-help .pg-act button{padding:7px 8px;font-size:13px}.pg-help .faint{color:#94a3b8;font-size:11px}body:has(.pg-help) .pg-me{display:none}body:has(.pg-card:not(.pg-help)) .pg-right{display:none} /* VP-10: một thẻ một lúc; thẻ giúp thay thẻ mình ở cột phải, thẻ khác / bảng vườn giữa màn thì ẩn cả cột */.pg-card .sub{color:#64748b;font-size:13px;margin-bottom:10px}
.pg-card .x{position:absolute;right:10px;top:8px;border:0;background:none;font-size:20px;cursor:pointer;color:#64748b}
.pg-row{display:flex;gap:8px;flex-wrap:wrap}.pg-sp{flex:1 1 90px;padding:10px 6px;border:2px solid #e2e8f0;border-radius:12px;background:#f8fafc;cursor:pointer;font:inherit;text-align:center}
.pg-sp b{display:block;font-size:26px}.pg-sp:hover,.pg-k:hover{border-color:#f472b6}.pg-sp.on,.pg-k.on{border-color:#ec4899;background:#fdf2f8}
.pg-k{flex:1 1 120px;padding:10px;border:2px solid #e2e8f0;border-radius:12px;background:#f8fafc;cursor:pointer;font:inherit;text-align:left}
.pg-k i{font-style:normal;font-size:12px;color:#64748b}.pg-k small{display:block;color:#475569;margin-top:4px;font-size:12px}
.pg-card input{width:100%;box-sizing:border-box;padding:9px 11px;border:2px solid #e2e8f0;border-radius:10px;font:inherit}
.pg-go{margin-top:12px;padding:10px 18px;border:0;border-radius:999px;background:#ec4899;color:#fff;font:inherit;font-weight:700;cursor:pointer}.pg-go[disabled]{opacity:.5;cursor:default}
.pg-back{margin-top:12px;margin-right:8px;padding:10px 14px;border:1px solid #cbd5e1;border-radius:999px;background:#fff;font:inherit;cursor:pointer}
.pg-err{color:#dc2626;font-size:13px;min-height:18px;margin-top:6px}
.pg-chip{position:fixed;right:14px;top:64px;z-index:30;display:flex;gap:10px;align-items:center;background:rgba(255,255,255,.94);color:#1f2937;border-radius:999px;padding:6px 14px;font:600 13px Inter,system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.18);cursor:pointer}
.pg-me{position:fixed;right:12px;top:132px;z-index:30;width:236px;background:rgba(255,255,255,.95);color:#1f2937;border-radius:14px;padding:10px 12px;font:13px/1.4 Inter,system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.2)}
.pg-me{overflow:hidden}.pg-me.min{width:44px;padding:8px 0;text-align:center}.pg-fold{border:0;background:none;cursor:pointer;color:#64748b;font:700 16px/1 Inter,system-ui,sans-serif;padding:0 2px;float:right}.pg-me.min .pg-fold{float:none;display:block;margin:0 auto 4px}.pg-me.min .ico{font-size:22px;display:block}.pg-me b{font-size:15px}body:has(.detail.open) .pg-right{right:388px}@media (max-height:700px){.pg-me,.pg-right>.pg-card.pg-help{width:216px;font-size:12px}.pg-whistle{right:242px}}.pg-bar{height:7px;border-radius:4px;background:#e5e7eb;margin:3px 0 6px;overflow:hidden}.pg-bar>i{display:block;height:100%;background:#f472b6}
.pg-bar.xp>i{background:#60a5fa}.pg-bar.sh i{background:#fde68a}.pg-bar.low>i{background:#ef4444}
.pg-tip{position:fixed;left:0;top:0;z-index:45;pointer-events:none;font:600 12px Inter,system-ui,sans-serif;color:#fff;background:rgba(15,23,42,.86);padding:3px 9px;border-radius:8px;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.3)}
.pg-tag{font:600 11px Inter,system-ui,sans-serif;color:#fff;background:rgba(15,23,42,.62);padding:1px 7px;border-radius:999px;white-space:nowrap;transform:translateY(-4px)}
.pg-hov{font:600 12px Inter,system-ui,sans-serif;color:#fff;background:rgba(15,23,42,.78);backdrop-filter:blur(6px);padding:3px 9px;border-radius:9px;white-space:nowrap;text-align:center;pointer-events:none;transform:translateY(-6px)}.pg-hov small{display:block;font-size:11px;font-weight:500;opacity:.75}
.pg-chip[hidden]{display:none}.pg-chip .help.out{opacity:.5}.pg-smell{position:fixed;right:14px;top:98px;z-index:30;background:#fef9c3;color:#3f3f1f;border-radius:999px;padding:3px 12px;font:700 12px Inter,system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.18);cursor:pointer}body.pc-open .pg-smell{display:none}.pg-act button.off{background:#475569;opacity:.6;cursor:not-allowed}
.pg-tabs{display:flex;gap:6px;margin:6px 0}.pg-card.pg-mid{right:auto;left:50%;transform:translate(-50%,-50%);height:min(420px,calc(100vh - 40px))}.pg-bt button{position:relative;white-space:nowrap}.pg-dot{position:absolute;top:2px;right:6px;width:7px;height:7px;border-radius:50%;background:#22c55e}.pg-dot.pink{background:#ec4899}.pg-bv{display:flex;gap:8px;margin:8px 0}.pg-bv div{flex:1;border:1px solid #e5e7eb;border-radius:10px;padding:8px 4px;text-align:center}.pg-bv b{display:block;font-size:22px}.pg-bv small{font-size:13px;opacity:.6}.pg-bv span{font-size:12px;color:#64748b}.pg-tabs button{flex:1;padding:5px;border:0;border-radius:999px;background:#f1f5f9;font:600 12px Inter,system-ui,sans-serif;cursor:pointer}.pg-tabs button.on{background:#f5d26b}.pg-lc{display:flex;gap:8px;align-items:center;padding:4px 2px;font-size:13px}.pg-lc b{width:22px;text-align:center}.pg-lc span{flex:1}.pg-lc i{font-style:normal;font-weight:700}.pg-lc.me{opacity:.65;border-top:1px dashed #cbd5e1}
.pg-tag small{font-weight:500;opacity:.8}.pg-tag:not(.mine){opacity:.8}.pg-tag.mine{font-size:14px;padding:4px 12px;background:#ec4899;box-shadow:0 0 0 2px #fff,0 4px 16px rgba(236,72,153,.65)}.pg-tag.empty{background:rgba(15,23,42,.3);font-weight:500;opacity:.65}
.pg-hint{display:inline-block;background:#fff;color:#be185d;font:700 13px Inter,system-ui,sans-serif;padding:6px 12px;border-radius:12px;box-shadow:0 6px 20px rgba(0,0,0,.3);white-space:nowrap;animation:pgBob 1s ease-in-out infinite alternate}@keyframes pgBob{to{transform:translateY(-6px)}}.pg-gd p{margin:6px 0}
.pg-act{display:flex;gap:6px;margin:6px 0 4px}.pg-greet{position:relative;margin:4px 0 6px;padding:7px 26px 7px 10px;border-radius:12px;background:#fdf2f8;border:1px solid #fbcfe8;color:#9d174d;font-weight:700;font-size:12.5px}.pg-greet button[data-a=feed]{display:block;margin-top:6px;padding:4px 12px;border:0;border-radius:999px;background:#ec4899;color:#fff;font-weight:700;cursor:pointer}.pg-greet .pg-gx{position:absolute;right:6px;top:4px;border:0;background:none;color:#be185d;font-size:15px;cursor:pointer}.pg-act button{flex:1;padding:7px 4px;border:0;border-radius:999px;background:#ec4899;color:#fff;font:600 12px Inter,system-ui,sans-serif;cursor:pointer}.pg-act button[disabled]{background:#cbd5e1;cursor:default}
.pg-qn{min-width:18px;height:18px;border-radius:9px;background:#facc15;color:#422006;font:800 11px/18px Inter,system-ui,sans-serif;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.4);pointer-events:none}.pg-fl{display:inline-block;font:700 15px Inter,system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.7);white-space:nowrap;animation:pgRise 1.6s ease-out forwards}
@keyframes pgRise{from{transform:translateY(0);opacity:1}to{transform:translateY(-52px);opacity:0}}
.pg-bd{display:flex;gap:10px;align-items:center;padding:8px 0;border-top:1px solid #e5e7eb}.pg-bd:first-of-type{border-top:0}.pg-bd .ic{font-size:28px}.pg-bd .nm{flex:1}.pg-bd .nm small{display:block;color:#64748b}.pg-bd button{padding:7px 12px;border:0;border-radius:999px;background:#ec4899;color:#fff;font:600 12px Inter,system-ui,sans-serif;cursor:pointer}.pg-bd button[disabled]{background:#cbd5e1;cursor:default}
.pg-led{display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-top:1px solid #f1f5f9;font-size:13px}.pg-led b.neg{color:#dc2626}.pg-led b.pos{color:#16a34a}.pg-led small{color:#64748b;display:block}.pg-lnk{background:none;border:0;color:#64748b;font:12px Inter,system-ui,sans-serif;cursor:pointer;text-decoration:underline;padding:0 6px 0 0}
.pg-toast{position:fixed;left:50%;bottom:70px;transform:translateX(-50%);z-index:70;background:#0f172a;color:#fff;border-radius:999px;padding:9px 16px;font:600 13px Inter,system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.3)}`;
document.head.appendChild(css);

const HELP_OWNERS = 2, OUT_TIP = 'Hôm nay bạn đã dùng đủ 2 lượt giúp đỡ'; // = R.help.owners (pet-worker/src/rules.js)
const SHOVEL = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><text x="2" y="26" font-size="24">🧹</text></svg>')}") 6 26, pointer`; // con trỏ dọn phân
// 🏆 Tượng vàng ×7 · "tạm gác xẻng" (không dùng chữ "bị cấm" / "nhường"): giờ Việt Nam cho chữ hạn.
const VN_MS = 7 * 3_600_000, WD = ['Chủ Nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy'], WDS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const restParts = (ms) => { const d = new Date(ms + VN_MS), p2 = (n) => String(n).padStart(2, '0'); return { hm: `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`, wd: d.getUTCDay(), dm: `${d.getUTCDate()}/${d.getUTCMonth() + 1}` }; };
export const restLong = (ms) => { const p = restParts(ms); return `${p.hm} ${WD[p.wd]} ${p.dm}`; }; // "21:00 thứ Năm 19/11"
export const restShort = (ms) => { const p = restParts(ms); return `${p.hm} ${WDS[p.wd]} ${p.dm}`; }; // "21:00 T5 19/11"
const restOther = (ms) => { const p = restParts(ms); return `${p.hm} ${WDS[p.wd]}`; }; // "21:00 T5" (dòng dưới tên khi người khác rê chuột)
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Tên pet chỉ để HIỂN THỊ (BUG-002): NFC rồi bỏ ký tự điều khiển, vô hình (giữ ZWJ, FE0F, tag cờ), dấu kết hợp theo capMarks, tối đa 1 emoji, ≤ 16 ký tự + "…"; `fullName` (≤ 64) cho tooltip.
// Dữ liệu gốc giữ ở `rawName` (không gửi lại Worker); tiếng Việt sau NFC là chữ dựng sẵn nên không mất dấu.
const MARK_SCRIPTS = 'Thai|Lao|Khmer|Myanmar|Devanagari|Bengali|Gurmukhi|Gujarati|Tamil|Telugu|Kannada|Malayalam|Sinhala|Arabic|Hebrew|Tibetan'.split('|').map((n) => new RegExp(`\\p{Script=${n}}`, 'u'));
const sameScript = (a, b) => MARK_SCRIPTS.some((r) => r.test(a) && r.test(b));
// Sau mỗi chữ: dấu chung (Script=Inherited, vd Zalgo) tối đa 1; dấu cùng hệ chữ (Thái, Ấn, Ả Rập…) tối đa 2; dấu khác hệ chữ bỏ; FE0F / keycap giữ.
const capMarks = (t) => { let base = '', k = 0; return t.replace(/\p{M}|[^]/gu, (c) => { if (!/\p{M}/u.test(c)) { base = c; k = 0; return c; } if (c === '\ufe0f' || c === '\u20e3') return c; const inh = /\p{Script=Inherited}/u.test(c); if (!inh && !sameScript(base, c)) return ''; return ++k <= (inh ? 1 : 2) ? c : ''; }); };
const cleanName = (s, k = 16) => {
  let emo = false;
  let t = String(s ?? '').normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}]/gu, (c) => (c === '\u200d' || /[\u{e0020}-\u{e007f}]/u.test(c) ? c : ''))
    .replace(/[\u115f\u1160\u3164\uffa0\u2800]/gu, '') // chữ lấp Hangul / Braille trống (tên cũ trong D1) → coi như không có
    .replace(/\s+/g, ' ').trim();
  t = capMarks(t);
  t = t.replace(/\p{Extended_Pictographic}[\ufe0f\p{Emoji_Modifier}]*(?:\u200d\p{Extended_Pictographic}[\ufe0f\p{Emoji_Modifier}]*)*[\u{e0020}-\u{e007f}]*/gu, (m) => (emo ? '' : ((emo = true), m))).replace(/\u200d/gu, (c, i, all) => (/\p{Extended_Pictographic}[\ufe0f\p{Emoji_Modifier}]*$/u.test(all.slice(Math.max(0, i - 16), i)) && /^\p{Extended_Pictographic}/u.test(all.slice(i + 1, i + 3)) ? c : '')).replace(/\s+/g, ' ').trim(); // tối đa 1 emoji
  const a = [...t]; return (a.length > k ? a.slice(0, k).join('') + '…' : t) || '🐾';
};
const cleanPet = (p) => { if (p && typeof p.name === 'string') { p.rawName ??= p.name; p.name = cleanName(p.rawName); p.fullName = cleanName(p.rawName, 64); } return p; };
const num = (n) => Number(n).toLocaleString('vi-VN');

/**
 * host: { scene, camera, controls, G (layout.garden), actionHits, nav, session, getMe(): { x, z } | null, idleMs(): ms từ lần thao tác cuối, focusOn(vec3, zoom) }
 * Trả { update(dt, t), open(), inside(x, z), get ready() }.
 */
export function createGarden(host) {
  const { scene, camera, G, actionHits } = host;
  const store = createStore(host.session);
  const root = new THREE.Group();
  scene.add(root);
  petUniforms.uRimDir.value.set(-0.35, 0.6, -0.7).normalize();

  // ---------- Vị trí 20 ô: 1–10 dãy sau (sát rặng tre phía tây, quay về +x), 11–15 cánh bắc (quay +z), 16–20 cánh nam (quay −z) ----------
  // Sân v2 32 × 40 m chữ U mở về cổng (khoảng cách ĐỀU; thiết kế vòng 2: cánh phải có dãy riêng, hồ tắm giữa cánh phải và hồ lớn)
  // 1–6 cánh bắc (rào phải khi nhìn từ camera, quay +z, bước 4,4 m), 7–14 dãy sau sát rặng tre (quay +x, bước 4,1 m), 15–20 cánh nam (quay −z).
  // Hướng xoay lệch nhẹ ±6° theo hash(số ô) cho đỡ cứng; vị trí đều. Tất định, mọi máy như nhau, 0 D1.
  // 💧 Hồ bậc thang (05/11, vòng 6): ô 15–20 xếp lại thành dãy giữa vườn bờ bắc ao to, quay mặt về camera (dãy nam cũ bị bậc thác / cây / cổng che ở camera góc A)
  // ô 1–14 giữ nguyên. Công thức + luật an toàn "trúng nước thì dời phải" ở src/pet/thac-geo.js plotLayout (D1 chỉ lưu số ô nên không đụng dữ liệu cũ). Phân, máng, nhãn, vòng "chuồng của bạn" đi theo plotSpot.
  const SPOTS = plotLayout(G), plotSpot = (n) => SPOTS[n];
  const jit = (n, k) => ((Math.imul((n * 374761393 + k * 668265263) | 0, 1274126177) >>> 0) / 4294967296) * 2 - 1; // −1…1 (mẫu nhà theo số ô)
  const avoidPlots = (x, z, r) => { for (let n = 1; n <= PLOTS; n++) { const q = plotSpot(n); if (Math.hypot(x - q.x, z - q.z) < 1.9 + r) return true; } return false; };
  const PODIUM = { x: G.x1 - 7, z: G.doorZ }, VIEW_ZOOM = 0.88;
  const BV_YAW = Math.PI / 2 - 35 * Math.PI / 180; // bảng vườn: mặt quay ra cổng (+x) rồi xoay 35° về phía lối vào / camera mặc định (thiết kế)
  const up = new THREE.Vector3(0, 1, 0), tmpQ = new THREE.Quaternion();
  const local = (n, lx, ly, lz) => { const p = plotSpot(n), c = Math.cos(p.yaw), s = Math.sin(p.yaw); return new THREE.Vector3(p.x + lx * c + lz * s, ly, p.z - lx * s + lz * c); };

  // ---------- Dựng cảnh tĩnh: gộp theo màu đỉnh, ít draw call ----------
  const parts = [], leaves = [];
  const tint = (geo, hex) => {
    const c = new THREE.Color(hex), n = geo.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.deleteAttribute('uv');
    return geo.index ? geo.toNonIndexed() : geo;
  };
  const put = (geo, hex, x, y, z, ry = 0, list = parts) => { geo.rotateY(ry); geo.translate(x, y, z); list.push(tint(geo, hex)); };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const HOUSE_TOP = []; // đỉnh nhà / chòi / giàn của từng ô (m): nhãn tên ô treo trên mái
  for (let n = 1; n <= PLOTS; n++) {
    const p = plotSpot(n), L = (g, hex, lx, ly, lz) => { const c = Math.cos(p.yaw), s = Math.sin(p.yaw); put(g, hex, p.x + lx * c + lz * s, ly, p.z - lx * s + lz * c, p.yaw); g.computeBoundingBox(); HOUSE_TOP[n] = Math.max(HOUSE_TOP[n] || 0, g.boundingBox.max.y); };
    // Sân riêng của ô: cỏ đậm hơn 1 tông, mỏng 1 cm (sàn gỗ cũ cao 5 cm làm chân pet "lún" vào sàn). Mẫu nhà + rào theo hash(số ô) (mockup pet-chuong-v2):
    // 0 nhà gỗ không rào 25 % · 1 ổ rơm + rào tre 0,35 m 25 % · 2 lều trại + rào gỗ trắng hở hai bên 15 % · 3 nhà trên cây + vòng đá 15 % · 4 giàn leo + cổng torii 20 %. Mặt trước luôn hở.
    L(box(2.2, 0.01, 2.2), '#3f7334', 0, 0.005, 0);
    const u = (jit(n, 5) + 1) / 2, type = u < 0.25 ? 0 : u < 0.5 ? 1 : u < 0.65 ? 2 : u < 0.8 ? 3 : 4;
    const fence = (hex, h, sides, picket) => { for (const [ax, az, bx, bz] of sides) { const len = Math.hypot(bx - ax, bz - az), k = Math.max(2, Math.round(len / (picket ? 0.16 : 0.22)));
      for (let q = 0; q <= k; q++) { const t = q / k; L(picket ? box(0.05, h, 0.025) : new THREE.CylinderGeometry(0.02, 0.022, h, 5), hex, ax + (bx - ax) * t, h / 2, az + (bz - az) * t); }
      const rail = box(Math.abs(bx - ax) + 0.03, 0.03, Math.abs(bz - az) + 0.03); L(rail, hex, (ax + bx) / 2, h * 0.7, (az + bz) / 2); } };
    const BACKS = [[-1.05, -1.05, 1.05, -1.05], [-1.05, -1.05, -1.05, 0.2], [1.05, -1.05, 1.05, 0.2]];
    if (type === 0) { // nhà gỗ hai mái (như cũ)
      L(box(1.1, 0.62, 0.8), '#c79a63', 0, 0.36, -0.55); L(box(0.42, 0.4, 0.02), '#2b1d14', 0, 0.27, -0.14);
      for (const sx of [-1, 1]) { const g = box(0.74, 0.05, 1.0); g.rotateZ(sx * 0.6); L(g, '#a5472f', sx * 0.3, 0.8, -0.55); }
    } else if (type === 1) { // ổ rơm tròn + rào tre thấp ba mặt
      L(new THREE.CylinderGeometry(0.5, 0.56, 0.16, 16), '#d9b45a', 0, 0.08, -0.45); L(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 16), '#b8913f', 0, 0.15, -0.45);
      for (let q = 0; q < 10; q++) { const a = q * 0.63, g = box(0.18, 0.02, 0.02); g.rotateY(a); L(g, '#e8c66e', Math.cos(a) * 0.48, 0.17, -0.45 + Math.sin(a) * 0.48); }
      fence('#8fae4d', 0.35, BACKS, false);
    } else if (type === 2) { // lều trại sọc cam trắng + rào gỗ trắng phía sau, hở hai bên
      const tent = new THREE.ConeGeometry(0.62, 0.95, 4, 1, true); tent.rotateY(Math.PI / 4); L(tent, '#f97316', 0, 0.48, -0.5);
      const tent2 = new THREE.ConeGeometry(0.5, 0.78, 4, 1, true); tent2.rotateY(Math.PI / 4); L(tent2, '#fff7ed', 0.0, 0.4, -0.46);
      L(box(0.02, 0.32, 0.02), '#7c2d12', 0, 1.1, -0.5); L(box(0.16, 0.1, 0.01), '#ec4899', 0.08, 1.2, -0.5);
      fence('#f8fafc', 0.42, [BACKS[0]], true);
    } else if (type === 3) { // nhà trên cây: thân + sàn + chòi nhỏ + thang; vòng đá quanh ô
      L(new THREE.CylinderGeometry(0.12, 0.16, 1.0, 8), '#7a5230', 0, 0.5, -0.6); L(box(1.0, 0.06, 0.8), '#a0703f', 0, 1.0, -0.6);
      L(box(0.6, 0.42, 0.5), '#c79a63', 0, 1.24, -0.62); L(new THREE.ConeGeometry(0.48, 0.32, 4).rotateY(Math.PI / 4), '#15803d', 0, 1.6, -0.62);
      for (const sx of [-0.12, 0.12]) L(box(0.03, 1.0, 0.03), '#6b4a2b', 0.42 + sx, 0.5, -0.1); for (let q = 1; q < 5; q++) L(box(0.26, 0.025, 0.03), '#8b5a2b', 0.42, q * 0.2, -0.1);
      for (let q = 0; q < 18; q++) { const a = Math.PI * (q / 17), r = 1.05, g = new THREE.SphereGeometry(0.07 + 0.03 * ((q * 7) % 3), 6, 4); g.scale(1, 0.6, 1); L(g, q % 2 ? '#8a9a8a' : '#9aa3a0', -Math.cos(a) * r, 0.04, -Math.sin(a) * r * 1.0); }
    } else { // giàn dây leo 4 cột + cổng torii đỏ mặt trước, ổ đệm trắng
      for (const [x, z] of [[-0.9, -0.95], [0.9, -0.95], [-0.9, 0.1], [0.9, 0.1]]) L(box(0.07, 1.2, 0.07), '#7a5230', x, 0.6, z);
      for (const z of [-0.95, 0.1]) L(box(1.9, 0.06, 0.07), '#7a5230', 0, 1.2, z); for (let q = 0; q < 5; q++) L(box(0.06, 0.05, 1.2), '#8b5a2b', -0.8 + q * 0.4, 1.24, -0.42);
      for (let q = 0; q < 9; q++) L(new THREE.IcosahedronGeometry(0.13, 0), '#4f9a3c', -0.85 + (q % 5) * 0.42, 1.3, -0.95 + Math.floor(q / 5) * 1.05);
      L(new THREE.CylinderGeometry(0.42, 0.45, 0.08, 16).scale(1, 1, 0.7), '#f3f4f6', 0, 0.04, -0.5);
      for (const sx of [-0.42, 0.42]) L(box(0.07, 0.75, 0.07), '#dc2626', sx, 0.38, 0.85); L(box(1.1, 0.07, 0.09), '#dc2626', 0, 0.78, 0.85); L(box(0.95, 0.05, 0.07), '#dc2626', 0, 0.66, 0.85);
    }
    L(box(0.05, 0.5, 0.05), '#6b4a2b', -0.85, 0.3, 0.95); L(box(0.55, 0.2, 0.03), '#e8d3a8', -0.85, 0.6, 0.95); // bảng tên
  }
  // Hàng rào tre thấp cánh bắc / cánh nam và dọc tường cạnh cửa; rặng tre sau dãy 1–10.
  const rails = (x0, x1, z) => { // chạy dọc trục x
    const len = x1 - x0, n = Math.round(len / 1.1);
    for (let i = 0; i <= n; i++) put(new THREE.CylinderGeometry(0.04, 0.045, 0.75, 6), '#7aa14a', x0 + (len * i) / n, 0.37, z);
    for (const h of [0.3, 0.58]) put(box(len, 0.035, 0.035), '#9cb85f', (x0 + x1) / 2, h, z);
  };
  { const P = G.thac?.S1, gx0 = P ? P.x - 4.0 : 0, gx1 = P ? P.x + 3.4 : 0; // 💧 rào nam chừa khe chỗ bậc thác cuối đổ vào ao (nav đã chặn dải rào, main.js DEN.fenceBlocks)
    rails(G.x0 + 0.2, G.x1 - 0.4, G.z0 - 0.05); if (P) { rails(G.x0 + 0.2, gx0, G.z1 + 0.05); rails(gx1, G.x1 - 3.0, G.z1 + 0.05); } else rails(G.x0 + 0.2, G.x1 - 3.0, G.z1 + 0.05); } // rào nam chừa khe 2,4 m ở góc đông nam (x1 − 1,7 ± 1,2): cổng đỏ lên Đảo Đền (src/den/gate.js)
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), rr = (a, b) => a + (b - a) * rnd();
  const BAMBOO = Math.round((G.z1 - G.z0) * 1.4);
  for (let i = 0; i < BAMBOO; i++) {
    const x = G.x0 + rr(0.05, 0.55), z = G.z0 + 0.3 + (i / BAMBOO) * (G.z1 - G.z0 - 0.6) + rr(-0.2, 0.2), h = rr(3.2, 4.8), r = rr(0.035, 0.06), seg = Math.round(h / 0.4);
    if (G.farmGates) { for (let k = 0; k < 7; k++) { rr(0.7, 1.4); rnd(); rr(0, 6.28); rr(h * 0.6, h); } continue; } // 🌾 bỏ rặng tre (hàng hoa ở yard.js), vẫn rút đủ số ngẫu nhiên
    for (let k = 0; k < seg; k++) { put(new THREE.CylinderGeometry(r, r * 1.02, 0.39, 6), k % 2 ? '#3f7a34' : '#4b8a3b', x, k * 0.4 + 0.2, z); put(new THREE.CylinderGeometry(r * 1.15, r * 1.15, 0.025, 6), '#a7b26b', x, k * 0.4 + 0.39, z); }
    for (let k = 0; k < 7; k++) { const lf = new THREE.PlaneGeometry(0.05, 0.3); lf.translate(0, 0.15, 0); lf.rotateZ(rr(0.7, 1.4) * (rnd() < 0.5 ? -1 : 1)); lf.rotateY(rr(0, 6.28)); lf.translate(x, rr(h * 0.6, h), z); leaves.push(tint(lf, '#3f8d3a')); }
  }
  // Vật cản cho tìm đường: nhà gỗ (kể cả mái), rặng tre phía tây, ao, bảng Nhận nuôi (ô vuông xoay theo hướng ô, lấy hộp bao).
  for (let n = 1; n <= PLOTS; n++) {
    const cs = [[-0.75, -1.05], [0.75, -1.05], [-0.75, -0.05], [0.75, -0.05]].map(([lx, lz]) => local(n, lx, 0, lz));
    host.nav.block(Math.min(...cs.map((c) => c.x)), Math.max(...cs.map((c) => c.x)), Math.min(...cs.map((c) => c.z)), Math.max(...cs.map((c) => c.z)));
  }
  if (G.farmGates) { let z = G.z0; for (const q of [...G.farmGates].sort((a, b) => a.z - b.z)) { host.nav.block(G.x0 - 0.3, G.x0 + 0.7, z, q.z - q.hw); z = q.z + q.hw; } host.nav.block(G.x0 - 0.3, G.x0 + 0.7, z, G.z1); // 🌾 hàng hoa (yard.js) chừa 2 lối
  } else host.nav.block(G.x0 - 0.3, G.x0 + 0.7, G.z0, G.z1);
  // Đèn đường giữa các ô dãy sau (4 đèn cũ) + 22 đèn mới khắp sân: src/pet/lamps.js (chunk riêng, 4 draw call gộp, vàng ấm, luôn sáng).
  const oldLamps = [7, 9, 11, 13].map((i) => { const a = plotSpot(i), b2 = plotSpot(i + 1); return [Math.max(a.x, b2.x) + 1.6, (a.z + b2.z) / 2]; });
  const mat = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...o });
  root.add(new THREE.Mesh(mergeGeometries(parts), mat({}))); if (leaves.length) root.add(new THREE.Mesh(mergeGeometries(leaves), mat({ side: THREE.DoubleSide })));
  let lamps = null;
  import('./lamps.js').then(({ createLamps }) => { lamps = createLamps({ G, root, nav: host.nav, avoid: avoidPlots, old: oldLamps, weak: (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 }); }).catch((e) => console.warn('[garden] lamps', e));
  let yard = null; // hai hồ, suối, cầu, cây, góc nghỉ: chunk riêng src/pet/yard.js (nhẹ chunk vườn)
  import('./yard.js').then(({ createYard }) => { yard = createYard({ G, root, nav: host.nav, avoid: avoidPlots, weak: (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 }); }).catch((e) => console.warn('[garden] yard', e));
  let thac = null; // 💧 hồ bậc thang đá trắng + ao to + cây hoa: chunk riêng src/pet/thac.js (+2 lệnh vẽ); vách đất / mây ở gói chính (thac-base.js)
  if (G.thac) import('./thac.js').then(({ createThac }) => { thac = createThac({ T: G.thac, G, root, nav: host.nav, weak: (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 }); host.dirty?.(); }).catch((e) => console.warn('[garden] thac', e));
  // Bục chọn pet ở giữa lối vào và bảng Nhận nuôi (bấm để mở).
  const podium = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.16, 24), new THREE.MeshStandardMaterial({ color: '#d9b98a', roughness: 0.8 }));
  podium.position.set(PODIUM.x, 0.08, PODIUM.z); root.add(podium);
  // Bảng vườn (thiết kế): MỘT bảng công viên 2,6 × 1,5 m ngay trong cổng, bên trái lối cát. Từ 06/11 mặt bảng là
  // bảng hướng dẫn "🐾 VƯỜN PET có gì" + số Pet đợi chủ (drawBoard, canvas 512 × 320 vẽ lại chỉ khi số đổi); bấm mở thẻ Bảng vườn 2 tab (openGarden).
  const BV = { x: G.x1 - 2.6, z: G.doorZ - 2.4, yaw: BV_YAW, w: 2.6, h: 1.5, y0: 0.8 };
  const board = new THREE.Group();
  board.position.set(BV.x, 0, BV.z); board.rotation.y = BV.yaw;
  const woodM = new THREE.MeshStandardMaterial({ color: '#6b4a2b' }), mk = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
  const bvFrameM = new THREE.MeshStandardMaterial({ color: '#2f6b3a', roughness: 0.8, emissive: '#fde68a', emissiveIntensity: 0 }), stoneM = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.95 });
  const bvCv = document.createElement('canvas'); bvCv.width = 512; bvCv.height = 320;
  const bvTex = new THREE.CanvasTexture(bvCv); bvTex.colorSpace = THREE.SRGBColorSpace; bvTex.anisotropy = 4;
  const PX = BV.w / 2 + 0.08, yc = BV.y0 + BV.h / 2;
  board.add(mk(box(0.13, 2.55, 0.13), woodM, -PX, 1.275, -0.03), mk(box(0.13, 2.55, 0.13), woodM, PX, 1.275, -0.03), // 2 cột
    mk(box(0.32, 0.16, 0.32), stoneM, -PX, 0.08, -0.03), mk(box(0.32, 0.16, 0.32), stoneM, PX, 0.08, -0.03), // chân đá
    mk(box(BV.w + 0.14, BV.h + 0.14, 0.06), bvFrameM, 0, yc, -0.04), // viền xanh lá
    mk(new THREE.PlaneGeometry(BV.w, BV.h), new THREE.MeshStandardMaterial({ map: bvTex, roughness: 0.9 }), 0, yc, 0.0),
    mk(box(0.42, 0.05, 0.05), woodM, PX + 0.2, 1.95, 0.02)); // tay treo đèn lồng
  { const r1 = mk(box(BV.w + 0.6, 0.06, 0.42), woodM, 0, 2.5, 0.06); r1.rotation.x = 0.28; const r2 = mk(box(BV.w + 0.6, 0.06, 0.3), woodM, 0, 2.52, -0.2); r2.rotation.x = -0.4; board.add(r1, r2); } // mái gỗ nhỏ
  { const g = new THREE.SphereGeometry(0.12, 10, 8); g.scale(1, 1.25, 1); board.add(mk(g, new THREE.MeshStandardMaterial({ color: '#ff8a3d', emissive: '#ff6a1a', emissiveIntensity: 0.9 }), PX + 0.38, 1.76, 0.02)); } // đèn lồng (chỉ emissive)
  root.add(board);
  { const c = Math.cos(BV.yaw), sn = Math.sin(BV.yaw), xs = [-PX, PX].map((lx) => BV.x + lx * c), zs = [-PX, PX].map((lx) => BV.z - lx * sn); // chặn đường chỉ ở 2 chân bảng
    for (let i = 0; i < 2; i++) host.nav.block(xs[i] - 0.25, xs[i] + 0.25, zs[i] - 0.25, zs[i] + 0.25); }
  // Chỗ bảng Đợi chủ mới cũ (bên kia cổng): một chậu cây.
  { const pot = new THREE.Group(); pot.position.set(G.x1 - 1.7, 0, G.doorZ + 3.9);
    pot.add(mk(new THREE.CylinderGeometry(0.34, 0.26, 0.42, 14), new THREE.MeshStandardMaterial({ color: '#b45f3c', roughness: 0.9 }), 0, 0.21, 0));
    const bush = new THREE.SphereGeometry(0.42, 12, 10); bush.scale(1, 0.9, 1); pot.add(mk(bush, new THREE.MeshStandardMaterial({ color: '#4a8f3c', roughness: 0.9 }), 0, 0.68, 0));
    root.add(pot); host.nav.block(G.x1 - 2.05, G.x1 - 1.35, G.doorZ + 3.55, G.doorZ + 4.25); }
  // Biển "Vườn Pet" trên nền gần cửa.
  { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d'); g.font = '700 54px Inter, system-ui, sans-serif'; g.fillStyle = '#fef3c7'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('VƯỜN PET', 256, 50);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4 * 96 / 512), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false }));
    m.rotation.set(-Math.PI / 2, 0, Math.PI / 2); m.position.set(G.x1 - 2.6, 0.03, G.doorZ + 6.2); root.add(m); }

  // ---------- Nhãn tên ô + vùng bấm ----------
  const plots = []; // { n, tag, obj, hit, data }
  const tagY = (n) => Math.max(HOUSE_TOP[n] + 0.45, 1.0); // khe 0,45 m: xoay camera ±45° mép mái xa nhô lên; ổ rơm thấp vẫn ≥ 1 m cho khỏi đè đầu pet
  const short = (t, k = 16) => ([...t].length > k ? [...t].slice(0, k).join('') + '…' : t); // tên pet trên nhãn ô ≤ 16 ký tự
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const tip = { text: '' };
  for (let n = 1; n <= PLOTS; n++) {
    const tag = el('div', 'pg-tag empty', 'Còn trống'), obj = new CSS2DObject(tag);
    obj.position.copy(local(n, 0, tagY(n), -0.5)); obj.center.set(0.5, 1); root.add(obj); // nhãn neo đáy, treo trên mái nhà giữa ô (không đè pet, không như thuộc ô bên cạnh)
    const hit = new THREE.Mesh(new THREE.BoxGeometry(2, 0.9, 2), hitMat);
    hit.position.copy(local(n, 0, 0.45, 0)); hit.rotation.y = plotSpot(n).yaw; root.add(hit);
    const act = () => clickPlot(n);
    hit.userData.action = act; hit.userData.title = () => plotTitle(n);
    actionHits.push(hit);
    plots.push({ n, tag, obj, hit, data: null });
  }
  const podHit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 2.2), hitMat), brdHit = new THREE.Mesh(new THREE.BoxGeometry(BV.w + 0.3, BV.h + 0.3, 0.4), hitMat);
  podHit.position.set(PODIUM.x, 0.8, PODIUM.z); brdHit.position.set(0, yc, 0); brdHit.userData.action = () => openGarden(); brdHit.userData.title = '🐾 Vườn Pet có gì · bấm mở Bảng vườn'; brdHit.userData.hover = (on) => { bvFrameM.emissiveIntensity = on ? 0.6 : 0; host.dirty?.(); }; podHit.userData.action = () => openAdopt(); podHit.userData.title = 'Nhận nuôi một bé pet';
  root.add(podHit); board.add(brdHit); actionHits.push(podHit, brdHit);

  // ---------- Phân khắp sân (thiết kế pet-chuong-va-don-phan 6.6) ----------
  // Mỗi cục có mốc giờ (Worker `poopT`); vị trí = chỗ pet đứng lúc đó theo mô phỏng đi dạo d5 (tất định nên mọi máy thấy cùng chỗ).
  // Ai cũng dọn, chỉ BẤM: một cú một cục; cục thuộc cụm (≥ 3 cục trong 1,2 m) thì một cú dọn cả cụm. Vùng bấm cầu 0,35 m, ưu tiên hơn ô / pet
  // (`userData.prio`, main.js actionAt). 3 InstancedMesh: phân, vùng bấm, viền vàng khi rê; ruồi trần 30 con cả vườn.
  const POOP_VIS = 1.2, POOP_MAX = 16, POOP_CAP = PLOTS * POOP_MAX, CLUSTER_R = 1.2, CLUSTER_N = 3, RIM_CAP = 30; // POOP_MAX khớp pet-worker/src/rules.js (chủ sản phẩm chốt 16)
  const poopGeo = (() => { const gs = [[0.09, 0.04, 0.55, '#6b4423'], [0.065, 0.1, 0.55, '#7a4f2b'], [0.04, 0.145, 0.6, '#8a5a32']].map(([r, y, k, c]) => { const g = new THREE.SphereGeometry(r, 8, 6); g.scale(1, k, 1); g.translate(0, y, 0); return tint(g, c); }); return mergeGeometries(gs).scale(POOP_VIS, POOP_VIS, POOP_VIS); })(); // to 1,2× cho dễ thấy (chỉ hình; sweep / rơi / viền dùng chung)
  const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; root.add(m); return m; };
  const poopMesh = inst(poopGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), POOP_CAP);
  poopMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(POOP_CAP * 3).fill(1), 3); // nhân màu: tươi = 1, khô = nâu xám
  // Cục khô (chủ sản phẩm sửa lần 3, 29/10; thiết kế 6.3): tuổi > 24 giờ thì nhỏ 0,7, nâu xám, không ruồi, mùi bán kính nửa, không tính chip Sân hôi. Chỉ hình.
  // Nhân màu theo kênh để lớp giữa (#7a4f2b) ra đúng #b8aca0 (nâu xám nhạt; nhân thẳng #b8aca0 chỉ làm tối).
  const DRY = { afterMs: 24 * 3_600_000, scale: 0.7, tint: (() => { const to = new THREE.Color('#b8aca0'), from = new THREE.Color('#7a4f2b'); return new THREE.Color(to.r / from.r, to.g / from.g, to.b / from.b); })(), smellK: 0.5 };
  const isDry = (q, t) => t - q.t > DRY.afterMs;
  // Van xả 48 giờ (thiết kế thiết kế đống thối; Worker rules.VENT_MS): > 40 giờ thêm 2 vết nứt tối + bụi bay 1 hạt / 3 s, tooltip "Sắp tự tiêu"
  // > 48 giờ thì ẩn ngay ở máy (Worker cũng đã lọc khỏi /garden) và tan thành 6 hạt bụi xám 0,8 s. Chỉ hình, không gửi gì, không tiếng, không toast.
  // Event Mưa phân 29/10 (thiết kế): cục Worker thả có mốc % 1000 = 777 (pet-worker rules.js MUA), vẽ to 5× cả hình lẫn vùng bấm (chủ sản phẩm 16:09 "tăng lên 5 lần"; trước 3,5 / bấm 2,2; vùng bấm lấn pet / chuồng chấp nhận cho event), rơi xuống thì bụi gấp đôi. Gỡ sau 02/11.
  const MUA_BIG = { scale: 5, hit: 5, mark: 777, from: Date.parse('2026-10-29T07:00:00+07:00'), to: Date.parse('2026-10-31T17:00:00+07:00') };
  const isBig = (q) => q.t % 1000 === MUA_BIG.mark && q.t > MUA_BIG.from && q.t < MUA_BIG.to;
  const VENT = { crackMs: 40 * 3_600_000, goneMs: 48 * 3_600_000, dustS: 0.8, dustN: 6, puffMs: 3000, puffS: 1.6, puffMax: 20 };
  const isCrack = (q, t) => t - q.t > VENT.crackMs;
  const crackGeo = (() => { // 2 vết nứt zig-zag bám mặt hai lớp dưới của cục (cùng ma trận instance với cục nên theo cả scale khô 0,7)
    const L = [[0.09, 0.04, 0.0495], [0.065, 0.1, 0.036]], k = 1.05, Y = new THREE.Vector3(0, 1, 0);
    const pt = (l, th, ph) => { const [r, y, v] = L[l]; return new THREE.Vector3(r * k * Math.cos(ph) * Math.cos(th), y + v * k * Math.sin(ph), r * k * Math.cos(ph) * Math.sin(th)); };
    const paths = [[[0, 0.5, -0.35], [0, 0.66, 0.2], [0, 0.46, 0.75], [1, 0.6, -0.25], [1, 0.48, 0.45]], [[0, 2.7, -0.25], [0, 2.56, 0.35], [0, 2.74, 0.85], [1, 2.62, 0.05]]];
    const gs = [];
    for (const path of paths) for (let i = 1; i < path.length; i++) {
      const a = pt(...path[i - 1]), b = pt(...path[i]), d = b.clone().sub(a), g = new THREE.BoxGeometry(0.011, d.length() + 0.006, 0.011);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); gs.push(g);
    }
    return mergeGeometries(gs).scale(POOP_VIS, POOP_VIS, POOP_VIS);
  })();
  const poopRim = inst(poopGeo, new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.BackSide }), RIM_CAP);
  // Dễ thấy hơn ("khó thấy phân", chỉ hình, không đổi luật / vùng bấm): cục to 1,2× (POOP_VIS, nhân vào hình), viền nâu đen mỏng (mặt sau 1,12×) và bóng tròn mờ dưới đất
  // (đè lên mảng tuyết Noel nhờ polygonOffset), nổi trên cả cỏ lẫn tuyết.
  const poopLine = inst(poopGeo, new THREE.MeshBasicMaterial({ color: '#24140a', side: THREE.BackSide }), POOP_CAP);
  const poopShade = inst(new THREE.PlaneGeometry(0.42, 0.42).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4,
    alphaMap: (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 3, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(1, '#000'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })() }), POOP_CAP);
  poopShade.renderOrder = 3;
  const poopHit = inst(new THREE.SphereGeometry(0.35, 8, 6), hitMat, POOP_CAP);
  const crackMesh = inst(crackGeo, new THREE.MeshBasicMaterial({ color: '#1c1208' }), POOP_CAP);
  const DUST_CAP = 96, dustMesh = inst(new THREE.SphereGeometry(0.022, 6, 4), new THREE.MeshBasicMaterial({ color: '#a8a29e', transparent: true, opacity: 0.75, depthWrite: false }), DUST_CAP);
  let dust = [], puffAt = 0; // hạt bụi: { x, y, z, vx, vy, vz, t0, life, s }
  function addDust(x, z, n, life, slow) {
    const t0 = performance.now();
    for (let j = 0; j < n && dust.length < DUST_CAP; j++) {
      const a = (j / n) * Math.PI * 2 + Math.random() * 0.6, v = slow ? 0.04 : 0.18 + Math.random() * 0.12;
      dust.push({ x: x + Math.cos(a) * 0.05, y: 0.08, z: z + Math.sin(a) * 0.05, vx: Math.cos(a) * v, vy: slow ? 0.18 : 0.35 + Math.random() * 0.25, vz: Math.sin(a) * v, t0, life: life * 1000, s: slow ? 0.7 : 1 + Math.random() * 0.5 });
    }
    host.dirty?.();
  }
  // Gợn nước ở chân khi lội bờ nông (5.8b vòng 2): 8 vòng tròn dùng lại, nở 0,6 s rồi mờ; chỉ hình
  const RIP_N = 8, ripMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0, depthWrite: false }), ripGeo = new THREE.RingGeometry(0.1, 0.13, 20).rotateX(-Math.PI / 2);
  const rips = Array.from({ length: RIP_N }, () => { const m = new THREE.Mesh(ripGeo, ripMat.clone()); m.visible = false; root.add(m); return { m, t0: 0 }; });
  let ripI = 0;
  function addRipple(x, z) { const r = rips[ripI++ % RIP_N]; r.t0 = performance.now(); r.m.position.set(x, 0.035, z); r.m.visible = true; }
  function stepDust(now) {
    for (const r of rips) if (r.m.visible) { const u = (now - r.t0) / 600; if (u >= 1) r.m.visible = false; else { r.m.scale.setScalar(1 + u * 2.2); r.m.material.opacity = 0.55 * (1 - u); } }
    if (!WEAK && now - puffAt > VENT.puffMs) { // bụi bay nhẹ trên cục nứt (máy yếu bỏ)
      puffAt = now; let k = 0;
      for (const q of poops) if (q.crack && k++ < VENT.puffMax) addDust(q.x, q.z, 1, VENT.puffS, true);
    }
    if (!dust.length) { if (dustMesh.count) { dustMesh.count = 0; host.dirty?.(); } return; }
    const m4 = new THREE.Matrix4(); let i = 0;
    dust = dust.filter((d) => now - d.t0 < d.life);
    for (const d of dust) {
      const u = (now - d.t0) / d.life, s = d.s * (1 - u) * (0.6 + u), tt = (now - d.t0) / 1000;
      m4.makeScale(s, s, s).setPosition(d.x + d.vx * tt, d.y + d.vy * tt, d.z + d.vz * tt); dustMesh.setMatrixAt(i++, m4);
    }
    dustMesh.count = i; dustMesh.instanceMatrix.needsUpdate = true; host.dirty?.();
  }
  const FLY_N = 4, FLY_GROUPS = 7, flyMesh = inst(new THREE.SphereGeometry(0.014, 5, 4), new THREE.MeshBasicMaterial({ color: '#111827' }), FLY_GROUPS * FLY_N);
  let flyPlots = [], poops = [], hot = []; // poops: [{ p, t, x, z }]; hot: chỉ số các cục đang sáng (rê chuột: một cục hoặc cả cụm)
  // Tooltip cục (thiết kế 11c): MỘT phần tử DOM dùng chung theo chuột (không CSS2D: trước đây hiện ở góc trên trái tới lần vẽ nhãn kế), hết rê tắt sau 0,2 s
  const poopTag = { visible: false, element: el('div', 'pg-tip', '') }; poopTag.element.style.display = 'none'; document.body.appendChild(poopTag.element);
  let tipX = 0, tipY = 0; addEventListener('pointermove', (e) => { tipX = e.clientX; tipY = e.clientY; if (poopTag.visible) poopTag.element.style.transform = `translate(${tipX + 14}px, ${tipY - 30}px)`; }, { passive: true });
  const clusterOf = (i) => { const q = poops[i]; if (!q) return []; const c = poops.map((o, k) => (Math.hypot(o.x - q.x, o.z - q.z) <= CLUSTER_R ? k : -1)).filter((k) => k >= 0); return c.length >= CLUSTER_N ? c : [i]; };
  // Tooltip 1 dòng (thiết kế dọn chung, "không quan tâm shit của ai, chỉ quan tâm dọn được"): không tên chủ, không giờ, không "Dọn giùm"
  // thiết kế 11c ("nhỏ to gì cũng 3 người", "hiển thị 2 mà cần 3?"): ĐÁM = (pet, mức): 👥2 mọi cục 3–8 giờ, 👥3 mọi cục > 8 giờ của pet đó.
  // Một nguồn số: need = mức của đám = teamNeed(cục); huy hiệu, tooltip, thẻ HUD, join / store.pile (pile.js) cùng dùng.
  const pileOf = (q) => { const n = teamNeed(q); if (!n) return null; const list = poops.filter((o) => o.p.d.id === q.p.d.id && teamNeed(o) === n); return { n, list, old: list.reduce((a, b) => (b.t < a.t ? b : a)) }; };
  const poopLabel = () => {
    const q = poops[hot[0]]; if (!q) return '';
    const r = myRest(); if (r) return `🧹 Đang tạm gác xẻng tới ${restLong(r.until)}`; // chỉ con trỏ + bong bóng đổi, cục không đổi màu
    const pl = pileOf(q), pre = q.crack ? '⏳ ' : '';
    if (!pl) return `${pre}🧹 Dọn · bấm để chạy tới`;
    if (pl.old === q) return `${pre}Cùng dọn ${pl.list.length} cục · cần ${pl.n} người · bấm để chạy tới`;
    return `${pre}Dọn chung với ${pl.list.length - 1} cục cùng loại · cần ${pl.n} người`;
  };
  poopHit.userData = { prio: 1, cursor: SHOVEL, title: '', hover: (on, hit) => hoverPoop(on && hit ? hit.instanceId : -1) }; // title rỗng: trình duyệt không hiện tooltip thứ hai
  poopHit.userData.action = () => queueClean(poopHit.userData.action.hit?.instanceId); // main.js gắn .hit (instanceId) trước khi gọi: chạy tới rồi mới dọn
  let tipOffT = 0, hotT = 0;
  function hoverPoop(i) {
    const q0 = poops[i], pl = q0 ? pileOf(q0) : null;
    poopHit.userData.cursor = myRest() ? 'not-allowed' : SHOVEL;
    hot = i < 0 ? [] : pl ? [i, ...pl.list.map((o) => poops.indexOf(o)).filter((k) => k !== i && k >= 0)] : clusterOf(i); // cục của đám: tô sáng cả đám 1 s
    clearTimeout(tipOffT); clearTimeout(hotT);
    if (hot.length) {
      poopTag.visible = true; poopTag.element.textContent = poopLabel(); poopTag.element.style.display = ''; poopTag.element.style.transform = `translate(${tipX + 14}px, ${tipY - 30}px)`;
      if (pl && hot.length > 1) hotT = setTimeout(() => { if (hot[0] === i) { hot = [i]; layoutCare(); host.dirty?.(); } }, 1000);
    } else tipOffT = setTimeout(() => { if (!hot.length) { poopTag.visible = false; poopTag.element.style.display = 'none'; } }, 200);
    layoutCare(); host.dirty?.();
  }
  // Vị trí cục: lấy mẫu lịch đi dạo trên "bóng" của pet (lịch riêng, không đụng lịch đang chạy), lệch nhẹ theo seed để hai cục cùng chỗ tách ra.
  const posCache = new Map(), ghosts = new Map();
  function poopPos(p, t) {
    const key = `${p.d.id}:${t}`; let v = posCache.get(key);
    if (v) return v;
    let g = ghosts.get(p.d.id);
    if (!g || g.d !== p.d || g.home !== p.home) ghosts.set(p.d.id, (g = { d: p.d, home: p.home, hyaw: p.hyaw, id: p.id, kind: p.kind }));
    const sp = sample(g, t), h = hash32(key), a = (h % 628) / 100, r = 0.12 + ((h >>> 10) % 20) / 100;
    v = { x: sp.x + Math.cos(a) * r, z: sp.z + Math.sin(a) * r };
    { const w = G.pondAt(v.x, v.z) || (G.bridgeY(v.x, v.z) ? G.ponds[0] : null); // pet đang bơi / trên cầu lúc ị: cục rơi lên bờ gần nhất theo hướng tâm hồ
      if (w) { const ang = Math.atan2((v.z - w.z) / w.rz, (v.x - w.x) / w.rx), R = G.pondR(w, ang); v.x = w.x + Math.cos(ang) * (w.rx * R + 0.45); v.z = w.z + Math.sin(ang) * (w.rz * R + 0.45); } }
    if (posCache.size > 800) posCache.clear();
    posCache.set(key, v); return v;
  }
  // Vùng bốc mùi (6.6, chỉ hình, tính lúc vẽ): mỗi cục tuổi a giờ có decal tròn r = 0,6 + 0,25·a (≤ 3 m), đậm i = min(1, a / 6); cục gần nhau
  // cộng đậm (trần 1,5). Một InstancedMesh additive, tính lại 10 s / lần. Tổng đậm cả sân ≥ 20 thì chip 🤢 (ẩn khi < 12), bấm thì camera tới cụm nặng nhất.
  const SMELL = { r0: 0.6, rPerH: 0.25, rMax: 3, fullH: 6, stack: 1.5, chipOn: 20, chipOff: 12, everyMs: 10_000 };
  const smellTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(181,193,58,0.55)'); gr.addColorStop(0.6, 'rgba(181,193,58,0.22)'); gr.addColorStop(1, 'rgba(181,193,58,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const smellMat = new THREE.MeshBasicMaterial({ map: smellTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.32, toneMapped: false });
  const smellMesh = inst(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), smellMat, POOP_CAP); smellMesh.renderOrder = 1; smellMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(POOP_CAP * 3), 3); // màu instance = độ đậm (additive)
  const rightCol = el('div', 'pg-right'); document.body.appendChild(rightCol); // VP-10: cột phải xếp dọc chip → Sân hôi → thẻ pet / thẻ giúp
  const smellChip = el('div', 'pg-smell', '🤢 Sân hôi quá, ai dọn giúp!'); smellChip.hidden = true; rightCol.appendChild(smellChip);
  let smellAt = 0, smellTop = null;
  smellChip.onclick = () => { if (smellTop) host.focusOn(new THREE.Vector3(smellTop.x, 0, smellTop.z), 2.6); };
  function layoutSmell(force) {
    const t = nowT(); if (!force && t - smellAt < SMELL.everyMs) return; smellAt = t;
    const m4 = new THREE.Matrix4(), col = new THREE.Color(); let sum = 0, best = -1; smellTop = null;
    if (!force && poops.some((q) => q.dry !== isDry(q, t) || q.crack !== isCrack(q, t) || t - q.t > VENT.goneMs)) { layoutCare(); return; } // có cục vừa khô / nứt / tự tiêu: vẽ lại (layoutCare gọi lại layoutSmell)
    const inten = poops.map((q) => Math.min(1, Math.max(0, (t - q.t) / 3_600_000) / SMELL.fullH));
    poops.forEach((q, i) => {
      const a = Math.max(0, (t - q.t) / 3_600_000), r = Math.min(SMELL.rMax, SMELL.r0 + SMELL.rPerH * a) * (q.dry ? DRY.smellK : 1);
      let k = 0; for (let j = 0; j < poops.length; j++) if (Math.hypot(poops[j].x - q.x, poops[j].z - q.z) < r) k += inten[j]; // cộng đậm các cục trong vùng
      const v = Math.min(SMELL.stack, k); if (!q.dry) sum += inten[i]; if (v > best) { best = v; smellTop = q; }
      m4.makeScale(r, 1, r).setPosition(q.x, 0.03 + i * 0.0001, q.z); smellMesh.setMatrixAt(i, m4); smellMesh.setColorAt(i, col.setScalar(inten[i] * (0.4 + 0.6 * Math.min(1, v / SMELL.stack)) / Math.max(1, k))); // chia cho số cục chồng: cụm đậm hơn nhưng không cháy trắng
    });
    smellMesh.count = poops.length; smellMesh.instanceMatrix.needsUpdate = true; if (smellMesh.instanceColor) smellMesh.instanceColor.needsUpdate = true;
    const on = insideNow && (sum >= SMELL.chipOn || (!smellChip.hidden && sum >= SMELL.chipOff)); smellChip.hidden = !on;
  }
  const bowlHit = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), hitMat); bowlHit.userData.action = () => feed(); bowlHit.userData.title = '🍖 Cho ăn';
  root.add(bowlHit); actionHits.push(poopHit, bowlHit);

  // ---------- Pet: 6 con gần tâm nhìn dùng bản vừa, còn lại đàn instanced (mỗi kiểu một đàn dựng lười) ----------
  const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const blobGeo = new THREE.PlaneGeometry(0.42, 0.95).rotateX(-Math.PI / 2).translate(0, 0.004, -0.15), blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
  const pool = new Map(), herds = new Map(); // kiểu → [{ cat, used }] / { herd, free[] }
  const herdBlob = new THREE.InstancedMesh(blobGeo, blobMat, PLOTS); herdBlob.frustumCulled = false; herdBlob.count = PLOTS; root.add(herdBlob);
  let farHats = null; // mũ pet ở xa (halloween-hats.js createFarHats, nạp cùng bảng mũ khi có pet đội món hw)
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < PLOTS; i++) herdBlob.setMatrixAt(i, ZERO);
  const nearFor = (kind) => {
    const list = pool.get(kind) || pool.set(kind, []).get(kind);
    let s = list.find((x) => !x.used);
    if (!s) { const cat = createCat({ style: kind, lod: 'mid' }); cat.root.add(new THREE.Mesh(blobGeo, blobMat)); root.add(cat.root); list.push((s = { cat, used: false })); }
    return s;
  };
  const herdFor = (kind) => {
    let h = herds.get(kind);
    if (!h) { const herd = createCatHerd(HERD_CAP, kind); herd.meshes.forEach((m) => root.add(m)); for (let i = 0; i < HERD_CAP; i++) herd.set(i, ZERO); herd.commit(); herds.set(kind, (h = { herd, free: [...Array(HERD_CAP).keys()] })); }
    return h;
  };
  const eul = new THREE.Euler(0, 0, 0, 'YXZ'), posV = new THREE.Vector3();
  const pets = new Map(); // id → { d, kind, pos, yaw, slot (đàn), near (nearFor) }
  const petPos = (n) => local(n, 0, 0, 0.2);
  // Máng ăn theo loài (mockup pet-chuong-v2): mèo bát sứ đôi · chó bát inox + xương · ngỗng chậu nước + rổ thóc · heo máng gỗ dài · rắn đĩa đá.
  // Mỗi loài một hình gộp màu đỉnh dùng chung; mỗi ô một Mesh đặt ở góc trước phải (chỗ bát cũ, vùng bấm Cho ăn), đổi khi loài trong ô đổi; ô trống không có máng.
  const FEED = (() => { const mk = (list) => mergeGeometries(list.map(([g, hex, x, y, z]) => { g.translate(x, y, z); return tint(g, hex); })), cyl = (r1, r2, h, n = 12) => new THREE.CylinderGeometry(r1, r2, h, n);
    const bone = () => [[box(0.16, 0.03, 0.03), '#f5f5f4', 0, 0.02, 0], ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => [new THREE.SphereGeometry(0.024, 6, 4), '#f5f5f4', a * 0.085, 0.02, b * 0.018])];
    return {
      cat: mk([[cyl(0.11, 0.09, 0.06), '#f8fafc', 0, 0.03, -0.14], [cyl(0.095, 0.095, 0.012), '#93c5fd', 0, 0.062, -0.14], [cyl(0.085, 0.085, 0.01), '#9a6b3c', 0, 0.064, -0.14], [cyl(0.11, 0.09, 0.06), '#f8fafc', 0, 0.03, 0.14], [cyl(0.085, 0.085, 0.01), '#60a5fa', 0, 0.064, 0.14]]),
      dog: mk([[cyl(0.14, 0.11, 0.07), '#cbd5e1', 0, 0.035, -0.1], [cyl(0.115, 0.115, 0.01), '#8b5a2b', 0, 0.072, -0.1], [cyl(0.12, 0.1, 0.06), '#cbd5e1', 0, 0.03, 0.2], [cyl(0.1, 0.1, 0.01), '#60a5fa', 0, 0.062, 0.2], ...bone().map(([g, h, x, y, z]) => [g, h, x - 0.05, y, z + 0.42])]),
      goose: mk([[cyl(0.2, 0.17, 0.08, 16), '#94a3b8', 0, 0.04, -0.05], [cyl(0.18, 0.18, 0.01, 16), '#60a5fa', 0, 0.082, -0.05], [cyl(0.11, 0.09, 0.09, 10), '#c08a4b', 0, 0.045, 0.3], [cyl(0.095, 0.095, 0.012, 10), '#e9c46a', 0, 0.092, 0.3]]),
      pig: mk([[box(0.26, 0.13, 0.75), '#8b5a2b', 0, 0.065, 0.05], [box(0.2, 0.012, 0.68), '#d4a373', 0, 0.128, 0.05]]),
      snake: mk([[cyl(0.2, 0.22, 0.04, 9), '#9ca3af', 0, 0.02, 0.05], [new THREE.SphereGeometry(0.04, 6, 4).scale(1.6, 0.6, 1), '#a16207', 0.04, 0.045, 0.05]]),
    }; })();
  const feedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), feeders = new Map(); // ô → { sp, mesh }
  function setFeeder(n, sp) {
    const cur = feeders.get(n); if (cur?.sp === sp) return;
    if (cur) root.remove(cur.mesh); if (!sp || !FEED[sp]) { feeders.delete(n); return; }
    const m = new THREE.Mesh(FEED[sp], feedMat); m.position.copy(local(n, 0.65, 0, 0.3)); m.rotation.y = plotSpot(n).yaw; root.add(m); feeders.set(n, { sp, mesh: m });
  }

  // Cửa hàng Halloween: món đội đầu theo d.look.wear.head ('hw:<id>') trên socket:head của bản vừa; mesh dùng chung bảng mũ người
  // (src/season/halloween-hats.js, nạp lười, không vào chunk này), món trùm (trâu / ngựa / ma / bí ngô) bản đầy đủ ụp trọn đầu pet.
  let hwHats = null;
  function wearOn(cat, sp, id) {
    if (cat.wearId === id) return; cat.wearId = id;
    const sock = cat.wearSock ||= cat.root.getObjectByName('socket:head'); if (!sock) return;
    sock.getObjectByName('hw-wear')?.removeFromParent(); cat.wearG = null;
    if (typeof id !== 'string' || !id.startsWith('hw:')) return;
    (hwHats ||= import('../season/halloween-hats.js')).then(({ HATS, wearPet }) => {
      const key = 'hw-' + id.slice(3);
      if (cat.wearId !== id || !Object.hasOwn(HATS, key)) return;
      cat.wearG = wearPet(sock, sp, key); // bản đầy đủ; món trùm ụp trọn đầu (PET_COVER), mũ thường theo PET_HAT (halloween-hats.js)
    }).catch(() => {});
  }
  function releaseNear(p) { if (p.near) { p.near.used = false; p.near.cat.root.visible = false; p.near = null; } }
  function placeAll(t, assign = true) { // assign: chọn lại con nào dùng bản vừa (0,45 s / lần, tránh nhấp nháy); luôn ghi lại tư thế
    const tgt = host.controls.target, zoomOk = camera.zoom >= 0.45;
    const focus = modal ? companion?.petId : null; // màn Đồng hành: chỉ vẽ pet đang chơi, ẩn mọi pet khác (bớt tải vẽ, tập trung)
    const order = !assign ? null : focus ? [...pets.values()].filter((p) => p.d?.id === focus) : zoomOk ? [...pets.values()].map((p) => [Math.hypot(p.pos.x - tgt.x, p.pos.z - tgt.z), p]).filter((x) => x[0] < 16).sort((a, b) => a[0] - b[0]).slice(0, NEAR_MAX).map((x) => x[1]) : [];
    if (order) {
      const want = new Set(order);
      for (const p of pets.values()) if (p.near && !want.has(p)) releaseNear(p);
      for (const p of order) if (!p.near) { p.near = nearFor(p.kind); p.near.used = true; p.near.cat.root.visible = true; }
    }
    let any = false;
    for (const p of pets.values()) {
      const h = herdFor(p.kind);
      if (p.slot == null) p.slot = h.free.shift();
      tmpQ.setFromEuler(eul.set(0, p.yaw, p.roll || 0)); posV.set(p.pos.x, p.pos.y + (p.bob || 0), p.pos.z); M.compose(posV, tmpQ, ONE);
      const hide = p.near || (focus && p.d?.id !== focus); // pet khác lúc đang ở màn Đồng hành: thu về 0 (cả bóng đổ, vùng bấm)
      h.herd.set(p.slot, hide ? ZERO : M); herdBlob.setMatrixAt(p.i, hide ? ZERO : M); any = true;
      if (p.hit) p.hit.visible = !(focus && p.d?.id !== focus);
      if (p.near) wearOn(p.near.cat, p.d?.species, p.d?.look?.wear?.head);
      { const w = p.d?.look?.wear?.head, on = !p.near && !hide && typeof w === 'string' && w.startsWith('hw:');
        if (on && !farHats) (hwHats ||= import('../season/halloween-hats.js')).then((m) => { farHats ||= m.createFarHats(root, PLOTS); }).catch(() => {});
        farHats?.set(p.i, on ? KIND[p.kind].sp.id : null, w, posV, tmpQ); }
      if (p.near) { const r = p.near.cat.root, g = p.g || {}; r.position.copy(p.pos); r.rotation.set(0, p.yaw, 0); p.near.cat.gait(g.ph || 0, g.amt || 0, g.run || 0); } // gần: chân bước thật (gait), không nhún / lắc cả con
      if (p.hit) { p.hit.position.set(p.pos.x, 0.26, p.pos.z); p.hit.rotation.y = p.yaw; } // vùng bấm vào pet (vào màn Đồng hành)
      if (hovId && p.d?.id === hovId) hovPlace(p); // thẻ rê chuột bám pet (trong chuồng: cao hơn nhãn ô)
    }
    for (const h of herds.values()) h.herd.commit();
    if (any) { herdBlob.instanceMatrix.needsUpdate = true; farHats?.commit(); }
  }
  function removePet(id) {
    const p = pets.get(id); if (!p) return;
    releaseNear(p); const h = herds.get(p.kind); if (h && p.slot != null) { h.herd.set(p.slot, ZERO); h.herd.commit(); h.free.push(p.slot); } herdBlob.setMatrixAt(p.i, ZERO); herdBlob.instanceMatrix.needsUpdate = true; farHats?.set(p.i, null); farHats?.commit(); pets.delete(id);
    if (p.hit) { root.remove(p.hit); const k = actionHits.indexOf(p.hit); if (k >= 0) actionHits.splice(k, 1); }
  }


  // ---------- Pet đi dạo và nô đùa (d5): mô phỏng ở máy người xem, tất định theo seed, không tin relay, không ghi D1 ----------
  // Mỗi pet có lịch đi cho từng khung 10 phút (danh sách đoạn đi / nghỉ), tính một lần mỗi khung từ hash(id, khung); mỗi khung hình chỉ nội suy.
  // Giờ lấy từ giờ máy chủ (lệch cố định so với Date.now, đo ở lần tải đầu) nên máy nào cũng thấy gần giống nhau. Ngoài tầm nhìn: không chạy.
  const WIN = 600000, SPEED = { cat: [0.6, 2.0], dog: [1.0, 2.8], goose: [0.5, 1.4], pig: [0.5, 1.2], snake: [0.4, 1.0] };
  const MOOD_K = { vui: 1, thuong: 0.8, urru: 0.6 };
  const hash32 = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const mulberry = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const FREE = { x0: G.x0 + 4.6, x1: G.x1 - 3.4, z0: G.z0 + 4.6, z1: G.z1 - 4.6 };
  // Hồ (G.ponds, main.js) xấp xỉ bằng vòng tròn để vòng tránh: hồ lớn 2 thuỳ, hồ tắm 1 vòng. Eo hồ lớn hở (có cầu) nên pet hay đi qua cầu.
  const [BIG, BATH] = G.ponds, MUD = G.mud;
  const PONDC = [{ x: BIG.x - 2.9, z: BIG.z, r: 3.3 }, { x: BIG.x + 2.9, z: BIG.z, r: 3.3 }, { x: BATH.x, z: BATH.z, r: 2.7 }];
  for (const P of G.ponds.slice(2)) PONDC.push({ x: P.x, z: P.z, r: Math.max(P.rx, P.rz) + 0.2 }); // 💧 hồ đón thác
  // Điểm hút: bờ hai hồ, đầu cầu, cây to, hai góc nghỉ, bóng tre. Trong nước: ngỗng hay bơi, chó / rắn thỉnh thoảng (SWIM_IN).
  const ATTRACT = [[BIG.x - 6.3, BIG.z], [BIG.x + 6.3, BIG.z + 0.5], [BIG.x, BIG.z - 2.9], [BIG.x, BIG.z + 2.9], [BIG.x - 3, BIG.z + 4.1], [BIG.x + 3.2, BIG.z - 4],
    [BATH.x + 3.1, BATH.z + 0.4], [BATH.x - 0.4, BATH.z + 2.8], [BIG.x + 7.2, BIG.z + 2.4], [G.x0 + 24, G.z0 + 8.2], [G.x0 + 24, G.z1 - 8.2], [G.x0 + 9, G.doorZ - 6], [G.x0 + 6, G.doorZ + 12]];
  const SWIM_IN = [[BIG.x - 3, BIG.z], [BIG.x + 3, BIG.z + 0.6], [BIG.x - 3.4, BIG.z - 1.3], [BIG.x + 2.6, BIG.z - 1.2], [BATH.x, BATH.z]];
  const SWIM_SPEED = 0.6, SHALLOW_M = 0.6; // 5.8b vòng 2 (thiết kế): bơi 60 % tốc độ; dải bờ nông 0,6 m quanh mép: lội, không chìm, gợn nước ở chân
  const SWIM_K = { goose: 0.45, dog: 0.12, snake: 0.12 }, WET_Y = { goose: -0.06, dog: -0.2, pig: -0.16, snake: -0.02, cat: -0.15 }; // xác suất chọn đích trong nước; độ chìm khi ở nước
  const MUD_PT = [MUD.x, MUD.z - MUD.r - 0.3];
  let clockSkew = null;
  const nowT = () => Date.now() + (clockSkew || 0);
  const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  // Vòng qua ao nếu đoạn thẳng cắt ao (ngỗng thì được xuống ao): trả các điểm trung gian.
  function detour(ax, az, bx, bz, swim) {
    if (swim) return [];
    const out = [];
    for (let k = 0; k < 3; k++) { // tối đa 3 điểm vòng (mỗi lần lấy vòng nước đầu tiên đoạn thẳng cắt qua)
      let best = null;
      for (const P of PONDC) {
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((P.x - ax) * dx + (P.z - az) * dz) / l2));
        const cx = ax + dx * u - P.x, cz = az + dz * u - P.z, d = Math.hypot(cx, cz);
        if (d > P.r - 0.1 || Math.hypot(bx - P.x, bz - P.z) < P.r || (best && best.u < u)) continue;
        const nx = d > 0.01 ? cx / d : -dz / Math.sqrt(l2), nz = d > 0.01 ? cz / d : dx / Math.sqrt(l2);
        best = { u, x: P.x + nx * (P.r + 0.7), z: P.z + nz * (P.r + 0.7) };
      }
      if (!best) break;
      out.push([best.x, best.z]); ax = best.x; az = best.z;
    }
    return out;
  }
  // 5.8b ("pet đi trên mặt nước"): đích đi dạo / điểm hút rơi vào nước (hoặc sát mép 0,4 m) mà không phải chặng bơi thì đẩy ra bờ theo tia từ tâm hồ.
  const wetAt = (x, z, pad = 0.05) => G.ponds.find((P) => G.inPond(P, x, z, pad) && !(P.bridge && Math.abs(x - P.x) < P.bridge)) || null;
  function toShore(x, z) {
    const P = wetAt(x, z); if (!P) return [x, z];
    let dx = x - P.x, dz = z - P.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    for (let r = l; r < l + 8; r += 0.15) { const qx = P.x + dx * r, qz = P.z + dz * r; if (!wetAt(qx, qz)) return [qx, qz]; }
    return [x, z];
  }
  // Đoạn thẳng có cắt nước không (lấy mẫu 0,3 m): dùng kiểm lại sau detour vòng tròn xấp xỉ. Tính cả điểm cuối (điểm vòng của detour có thể rơi vào eo hồ). Đang ở trong nước (vừa bơi) thì đoạn lên bờ đầu tiên không tính.
  const crossesWater = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.3); let dry = !G.pondAt(ax, az); for (let j = 1; j <= n; j++) { const wet = G.pondAt(ax + ((bx - ax) * j) / n, az + ((bz - az) * j) / n); if (wet && dry) return true; if (!wet) dry = true; } return false; };
  function buildSchedule(p, w) {
    const rnd = mulberry(hash32(`${p.d.id}:${w}`)), sp = SPEED[KIND[p.kind].sp.id], k = MOOD_K[p.d.mood] ?? 1, sad = p.d.mood === 'urru';
    const H = p.home, dir = [Math.sin(p.hyaw), Math.cos(p.hyaw)], E = [H.x + dir[0] * 1.8, H.z + dir[1] * 1.8], segs = [];
    const spId = KIND[p.kind].sp.id, goose = spId === 'goose', pig = spId === 'pig', swimK = sad ? 0 : SWIM_K[spId] || 0;
    let swimLeg = false; const trail = []; // trail: các điểm đã đi (đường về nhà đi ngược lại nếu đi thẳng cắt nước)
    let t = 0, cx = H.x, cz = H.z, yaw = p.hyaw, i = 0;
    const rest = (ms, act) => { segs.push({ t0: t, t1: t + ms, ax: cx, az: cz, bx: cx, bz: cz, yaw, w: false, act }); t += ms; };
    const walk = (bx, bz, run) => {
      const wet = G.pondAt((cx + bx) / 2, (cz + bz) / 2) || G.pondAt(bx, bz); // 5.8b vòng 2: đoạn trong nước bơi 60 % tốc độ
      const v = sp[run ? 1 : 0] * (run ? 1 : k) * (wet ? SWIM_SPEED : 1), d = Math.hypot(bx - cx, bz - cz), ms = Math.max(300, (d / v) * 1000);
      if (d > 0.05) yaw = Math.atan2(bx - cx, bz - cz);
      segs.push({ t0: t, t1: t + ms, ax: cx, az: cz, bx, bz, yaw, w: true, run }); t += ms; cx = bx; cz = bz; trail.push([bx, bz]);
    };
    const go = (bx, bz, run) => {
      const swim = swimLeg || (goose && G.pondAt(cx, cz));
      if (!swim) [bx, bz] = toShore(bx, bz);
      const pts = [...detour(cx, cz, bx, bz, swim), [bx, bz]];
      if (!swim) { let ax = cx, az = cz; for (const [mx, mz] of pts) { if (crossesWater(ax, az, mx, mz)) return; ax = mx; az = mz; } } // vòng tròn xấp xỉ vẫn cắt nước (eo hồ, mép hồ tắm): bỏ đích này, nghỉ tại chỗ
      for (const [mx, mz] of pts) walk(mx, mz, run);
    };
    const homeLeg = () => { const d = Math.hypot(H.x - cx, H.z - cz); return d / (sp[0] * k) * 1000 + Math.hypot(E[0] - cx, E[1] - cz) / (sp[0] * k) * 1000; };
    rest(2000 + rnd() * 6000, 'idle');
    for (let guard = 0; guard < 60; guard++, i++) {
      let tx, tz, near = false;
      if (i % 3 === 2) { tx = E[0] + (rnd() - 0.5) * 1.6; tz = E[1] + (rnd() - 0.5) * 1.6; near = true; }
      else if (pig && rnd() < 0.3) { tx = MUD_PT[0] + (rnd() - 0.5); tz = MUD_PT[1]; }
      else if (swimK && rnd() < swimK) { const a = SWIM_IN[Math.floor(rnd() * SWIM_IN.length)]; tx = a[0] + (rnd() - 0.5) * 1.2; tz = a[1] + (rnd() - 0.5) * 0.8; swimLeg = true; }
      else if (pig && rnd() < 0.12) { tx = BATH.x + BATH.rx * 0.7; tz = BATH.z + 0.3; swimLeg = true; } // heo ngâm mép hồ tắm
      else if (rnd() < 0.5) { const a = ATTRACT[Math.floor(rnd() * ATTRACT.length)]; tx = a[0] + (rnd() - 0.5) * 0.8; tz = a[1] + (rnd() - 0.5) * 0.8; }
      else { tx = FREE.x0 + rnd() * (FREE.x1 - FREE.x0); tz = FREE.z0 + rnd() * (FREE.z1 - FREE.z0); }
      const run = !sad && rnd() < (sp[1] > 2 ? 0.25 : 0.1), restMs = (sad ? 12000 + rnd() * 8000 : p.d.mood === 'thuong' ? 8000 + rnd() * 7000 : 4000 + rnd() * 8000);
      // ước lượng thời gian: đi tới đích (qua điểm thoát nếu đang gần nhà) + nghỉ + đi về nhà; hết khung thì dừng và về nhà
      const leave = Math.hypot(cx - H.x, cz - H.z) < 2.6 && !near;
      const est = Math.hypot(tx - cx, tz - cz) / (sp[0] * k) * 1000 * (leave ? 1.4 : 1) + restMs + Math.hypot(tx - E[0], tz - E[1]) / (sp[0] * k) * 1000 + 2000 + 3000;
      if (t + est > WIN - 4000) break;
      if (leave) walk(E[0], E[1], false);
      go(tx, tz, run); swimLeg = false; rest(restMs, 'idle');
    }
    for (let j = trail.length - 2; j >= 0 && crossesWater(cx, cz, E[0], E[1]) && !swimLeg; j--) walk(trail[j][0], trail[j][1], false); // về nhà: lùi theo vết cũ tới chỗ đi thẳng về không cắt nước
    if (Math.hypot(cx - E[0], cz - E[1]) > 0.3) go(E[0], E[1], false);
    walk(H.x, H.z, false);
    yaw = p.hyaw; rest(Math.max(1000, WIN - t + 1000), 'idle');
    return segs;
  }
  const _sp = { x: 0, z: 0, yaw: 0, moving: false, run: false };
  function sample(p, T) {
    const w = Math.floor(T / WIN);
    if (p.w !== w || !p.segs) { p.segs = buildSchedule(p, w); p.w = w; p.si = 0; }
    const tt = T - w * WIN, S = p.segs;
    if (p.si >= S.length || S[p.si].t0 > tt) p.si = 0;
    while (p.si < S.length - 1 && S[p.si].t1 <= tt) p.si++;
    const s = S[p.si], u = s.w ? Math.max(0, Math.min(1, (tt - s.t0) / (s.t1 - s.t0))) : 1;
    _sp.x = s.ax + (s.bx - s.ax) * u; _sp.z = s.az + (s.bz - s.az) * u; _sp.yaw = s.yaw; _sp.moving = s.w && u < 1; _sp.run = !!s.run;
    return _sp;
  }
  // Giữ ở chuồng: giận dỗi, đang đợi chủ mới, pet của mình còn phân / vừa chăm, hoặc ai đó đang mở thẻ giúp chăm của bé (holdUntil).
  const holdHome = (p) => p.d.angry || p.d.board || p.holdUntil > performance.now(); // phân nằm ngoài sân (6.6) nên không giữ pet ở chuồng khi còn phân
  const GAIT = { cat: [1, 0.012], dog: [1, 0.018], goose: [1, 0.03], pig: [1, 0.02], snake: [0, 0] }; // [có nhún, độ nhún (m)] cho pet xa
  const STRIDE = {}; // kiểu → độ dài chu kỳ bước (strideOf)
  // Máy yếu (≤ 4 nhân hoặc ≤ 4 GB): chỉ 8 pet gần camera nhất đi dạo, còn lại đứng ở chuồng; tắt cảnh chơi (d5).
  const WEAK = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4, MOVERS = WEAK ? 8 : 99, MAX_SCENES = WEAK ? 0 : 3;
  // ✨ Aura pet thường (src/pet/aura.js mountGarden, chunk lười): ≤ 5 lệnh vẽ cả vườn; bậc / màu theo look.wear.aura / auraC (/garden, người khác thấy ở lần tải kế).
  let aura = null;
  import('./aura.js').then((m) => { aura = m.mountGarden({ root, cap: PLOTS, weak: WEAK, camera, pets, inside, on: simActive, focus: () => modal && companion?.petId }); }).catch(() => {}); // inside / simActive khai sau nhưng đã có khi chunk về
  const scenes = []; // cảnh chơi đang diễn ra: { members[], t0, dur, type, cx, cz, ang, r, w }
  let sceneAt = 0, herdWin = -1, herdAt = 0, herdDone = true;
  // Cảnh theo cặp loài (d5). mode: orbit (đuổi bắt vòng tròn), around (a quanh b đứng yên rồi cả hai đuổi nhau), flee (a lao tới, b lùi rồi đổi chỗ), face (đứng nhìn nhau), heart (hai rắn quấn nhau).
  function sceneFor(sa, sb) {
    const has = (x) => sa === x || sb === x, same = sa === sb, pair = (x, y) => (sa === x && sb === y) || (sa === y && sb === x);
    if (same && sa === 'snake') return { mode: 'heart', r: 0.28, w: 1.3, emote: '💕' };
    if (has('snake')) return { mode: 'flee', r: 1.1, w: 1.2, emote: '😮' };
    if (pair('cat', 'dog')) return { mode: 'around', r: 0.55, w: 3.2, emote: '😆' };
    if (pair('goose', 'pig')) return { mode: 'orbit', r: 1.2, w: 2.0, emote: '😆' };
    if (pair('cat', 'goose')) return { mode: 'flee', r: 1.0, w: 1.6, emote: '😮' };
    if (pair('pig', 'cat')) return { mode: 'face', r: 0.45, w: 0, emote: '❓' };
    if (same && sa === 'dog') return { mode: 'orbit', r: 0.9, w: 2.6, emote: '🎵' };
    if (has('dog') || has('goose')) return { mode: 'orbit', r: 0.9, w: 2.4, emote: '😆' };
    return { mode: 'face', r: 0.5, w: 0, emote: '💕' };
  }
  function startScene(a, b, T, rnd) {
    const cfg = sceneFor(KIND[a.kind].sp.id, KIND[b.kind].sp.id), dur = 6000 + Math.floor(rnd() * 9000);
    const sc = { members: [a, b], t0: T, dur, type: cfg.mode, r: cfg.r, w: cfg.w, cx: (a.pos.x + b.pos.x) / 2, cz: (a.pos.z + b.pos.z) / 2, ang: rnd() * 6.28 };
    scenes.push(sc); a.scene = b.scene = sc; a.nextPlay = b.nextPlay = T + dur + 40000;
    floatText(a.pos, cfg.emote); floatText(b.pos, cfg.emote);
  }
  // Cả đàn (hiếm): mỗi khung 10 phút một lần, ≥ 4 pet ở sân thì 3–4 con quây vòng quanh một điểm 8 s; ngỗng đứng giữa như nhạc trưởng.
  function startHerd(list, T, rnd) {
    const pool = list.filter((p) => !holdHome(p) && !p.scene && p.d.mood !== 'urru' && !(p.nextPlay > T)).sort((x, y) => (x.d.id < y.d.id ? -1 : 1));
    if (pool.length < 4) return false;
    const n = Math.min(pool.length, 3 + Math.floor(rnd() * 2)), start = Math.floor(rnd() * pool.length), ms = [];
    for (let i = 0; i < n; i++) ms.push(pool[(start + i) % pool.length]);
    const cx = ms.reduce((s, p) => s + p.pos.x, 0) / n, cz = ms.reduce((s, p) => s + p.pos.z, 0) / n;
    const sc = { members: ms, t0: T, dur: 8000, type: 'ring', r: 1.3, w: 1.6, cx, cz, ang: rnd() * 6.28 };
    scenes.push(sc);
    for (const p of ms) { p.scene = sc; p.nextPlay = T + 48000; floatText(p.pos, '🎵'); }
    return true;
  }
  function simulate(dt, t) {
    const T = nowT(), list = [...pets.values()], tg = host.controls.target;
    if (WEAK) { // chỉ 8 pet gần camera nhất được đi
      const near = new Set(list.map((p) => [Math.hypot(p.pos.x - tg.x, p.pos.z - tg.z), p]).sort((x, y) => x[0] - y[0]).slice(0, MOVERS).map((x) => x[1]));
      for (const p of list) p.still = !near.has(p);
    }
    for (const p of list) {
      const pin = p.pin, hold = !pin && (p.still || holdHome(p)), base = pin || hold ? null : sample(p, T); // pin: đang ở màn Đồng hành, pet đứng yên tại chỗ
      const bx = pin ? pin.x : hold ? p.home.x : base.x, bz = pin ? pin.z : hold ? p.home.z : base.z, byaw = pin ? pin.yaw : hold ? p.hyaw : base.yaw;
      // Nhảy cóc của nền (đổi sang / khỏi giữ ở chuồng, tua giờ): bù vào độ lệch để pet đi mượt về chỗ mới trong ≤ 3 s thay vì dịch chuyển
      if (p.bx != null && Math.hypot(bx - p.bx, bz - p.bz) > 1.2) { p.off.x += p.bx - bx; p.off.z += p.bz - bz; }
      p.bx = bx; p.bz = bz;
      let ox = 0, oz = 0, yawT = byaw, moving = !!base && base.moving, run = !!base && base.run;
      const sc = pin ? null : p.scene;
      if (sc && T < sc.t0 + sc.dur) {
        const ms = sc.members, i = ms.indexOf(p), k = (T - sc.t0) / 1000, half = k > sc.dur / 2000;
        let tx = sc.cx, tz = sc.cz;
        if (sc.type === 'ring') {
          if (KIND[p.kind].sp.id === 'goose' && ms.some((q) => KIND[q.kind].sp.id !== 'goose')) { yawT = sc.ang + k; moving = false; }
          else { const ang = sc.ang + k * sc.w + (i * 2 * Math.PI) / ms.length; tx += Math.cos(ang) * sc.r; tz += Math.sin(ang) * sc.r; yawT = Math.atan2(-Math.sin(ang), Math.cos(ang)); moving = true; run = true; }
        } else {
          const sgn = i === 0 ? 0 : Math.PI;
          if (sc.type === 'orbit' || sc.type === 'heart') { const ang = sc.ang + k * sc.w + sgn; tx += Math.cos(ang) * sc.r; tz += Math.sin(ang) * sc.r; yawT = Math.atan2(-Math.sin(ang), Math.cos(ang)); moving = true; run = sc.type === 'orbit'; }
          else if (sc.type === 'around') { // nửa đầu: a (mèo / thứ nhất) vờn quanh b đứng yên; nửa sau cả hai đuổi nhau
            if (!half && i === 1) { moving = false; yawT = sc.ang; }
            else { const ang = sc.ang + k * sc.w + (half ? sgn : i === 0 ? 0 : 0); const rr = half ? 0.9 : sc.r; tx += Math.cos(ang) * rr; tz += Math.sin(ang) * rr; yawT = Math.atan2(-Math.sin(ang), Math.cos(ang)); moving = true; run = true; }
          } else if (sc.type === 'flee') { // lao tới rồi lùi xen kẽ; bên kia lùi ngược lại
            const ang = sc.ang + sgn, d = 0.45 + 0.65 * (0.5 + 0.5 * Math.sin(k * sc.w + (i === 0 ? 0 : Math.PI)));
            tx += Math.cos(ang) * d; tz += Math.sin(ang) * d; yawT = Math.atan2(sc.cx - tx, sc.cz - tz); moving = false;
          } else { const ang = sc.ang + sgn; tx += Math.cos(ang) * sc.r; tz += Math.sin(ang) * sc.r; yawT = Math.atan2(sc.cx - tx, sc.cz - tz); moving = false; }
        }
        ox = tx - bx; oz = tz - bz;
      } else if (sc) p.scene = null;
      const kk = 1 - Math.exp(-dt * (p.scene ? 5 : 2.5)), px = p.pos.x, pz = p.pos.z;
      p.off.x += (ox - p.off.x) * kk; p.off.z += (oz - p.off.z) * kk;
      p.pos.set(bx + p.off.x, 0, bz + p.off.z);
      const inW = G.pondAt(p.pos.x, p.pos.z), spW = KIND[p.kind].sp.id;
      if (inW) p.pos.y = WET_Y[spW] ?? 0; else p.pos.y = G.bridgeY(p.pos.x, p.pos.z); // đang bơi: chìm bớt (cỏ che phần dưới mặt nước); trên cầu: theo mặt cầu
      // 5.8b vòng 2: mèo lỡ xuống nước (bị đẩy / cảnh chơi) → 💦 hoảng, kéo thẳng vào bờ gần nhất (cộng vào độ lệch off), lên bờ rùng mình 1 lần
      if (spW === 'cat') {
        if (inW) {
          const [sx, sz] = toShore(p.pos.x, p.pos.z), dx = sx - p.pos.x, dz = sz - p.pos.z, l = Math.hypot(dx, dz) || 1, st = Math.min(l, 1.2 * dt);
          p.off.x += (dx / l) * st; p.off.z += (dz / l) * st; p.pos.x += (dx / l) * st; p.pos.z += (dz / l) * st; p.yaw = Math.atan2(dx, dz);
          if (!p.panicAt || performance.now() - p.panicAt > 2500) { p.panicAt = performance.now(); floatText(p.pos, '💦'); }
          p.wetCat = true;
        } else if (p.wetCat) { p.wetCat = false; p.near?.cat.play?.('wiggle'); } // rùng mình 1 s
      }
      if (!inW && p.moving && !WEAK && wetAt(p.pos.x, p.pos.z, SHALLOW_M) && (!p.rippleAt || performance.now() - p.rippleAt > 700)) { p.rippleAt = performance.now(); addRipple(p.pos.x, p.pos.z); } // lội bờ nông: gợn ở chân
      // Quay: tại chỗ tối đa 180°/s (chân dậm theo góc quay), đang đi tối đa 360°/s.
      const lim = (moving ? 2 : 1) * Math.PI * dt, dyaw = Math.max(-lim, Math.min(lim, wrapA(yawT - p.yaw) * Math.min(1, dt * (moving ? 8 : 4))));
      p.yaw += dyaw;
      const sp = KIND[p.kind].sp.id, g = GAIT[sp], gliding = Math.hypot(p.off.x - ox, p.off.z - oz) > 0.15;
      p.moving = moving || gliding;
      // Pha bước theo QUÃNG ĐƯỜNG THẬT (độ dịch p.pos mỗi khung, gồm cả lúc đuổi theo đích qua kk): đứng thì pha đứng im, hết "lướt".
      const ga = advanceGait(p.g ||= {}, STRIDE[p.kind] ??= strideOf(p.kind), Math.hypot(p.pos.x - px, p.pos.z - pz), dyaw, dt, run);
      p.bob = g[0] ? Math.abs(Math.sin(Math.PI * ga.ph)) * g[1] * (1 + 0.5 * ga.run) * ga.amt : 0; // pet xa (đàn): chỉ nhún thân, 2 nhịp mỗi chu kỳ bước
      p.roll = sp === 'goose' || sp === 'pig' ? Math.sin(Math.PI * 2 * ga.ph) * 0.06 * ga.amt : 0;
      // Kiểu Ngố hài (kiểu thứ 3 của loài): cứ 30–60 s vấp một lần khi đang đi (hoạt ảnh `trip` của bản vừa)
      if (KIND[p.kind].i === 2 && p.moving && p.near && performance.now() > (p.tripAt ||= performance.now() + 30000 + Math.random() * 30000)) { p.near.cat.play('trip'); p.tripAt = performance.now() + 30000 + Math.random() * 30000; }
    }
    // Cảnh chơi và tránh nhau: 4 lần / giây, không mỗi khung
    if (t - sceneAt > 0.25) {
      sceneAt = t;
      for (let i = scenes.length - 1; i >= 0; i--) if (T >= scenes[i].t0 + scenes[i].dur) scenes.splice(i, 1);
      const w = Math.floor(T / WIN);
      if (herdWin !== w) { herdWin = w; herdAt = w * WIN + 120000 + mulberry(hash32(`herd:${w}`))() * 360000; herdDone = WEAK; }
      if (!herdDone && T >= herdAt) { herdDone = true; if (T < herdAt + 20000) startHerd(list, T, mulberry(hash32(`herd2:${w}`))); }
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j], dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z, d = Math.hypot(dx, dz);
        if (a.scene || b.scene) continue;
        if (d < 0.6 && d > 0.001) { const push = (0.6 - d) * 0.5 / d; a.off.x += dx * push; a.off.z += dz * push; b.off.x -= dx * push; b.off.z -= dz * push; } // tránh nhau: đẩy nhẹ
        const can = (p) => !p.still && !p.pin && !holdHome(p) && p.d.mood !== 'urru' && p.d.mood != null && !(p.nextPlay > T);
        if (d < 2.5 && scenes.length < MAX_SCENES && can(a) && can(b)) {
          const seedv = mulberry(hash32(`${a.d.id}:${b.d.id}:${Math.floor(T / 10000)}`));
          if (seedv() < 0.5) startScene(a, b, T, seedv);
        }
      }
    }
  }
  const SIM_RANGE = 30;
  const simActive = () => { const tg = host.controls.target; return Math.hypot(tg.x - (G.x0 + G.x1) / 2, tg.z - (G.z0 + G.z1) / 2) < SIM_RANGE && camera.zoom >= 0.3; };

  // ---------- Dữ liệu từ Worker ----------
  let modal = false, companion = null; // màn Đồng hành (companion.js): tạo ở cuối createGarden
  const petHitGeo = new THREE.BoxGeometry(0.55, 0.55, 0.8);
  let data = null, fetchedAt = 0, fetching = false, lodAt = -9, errShown = false, myRing = null, myArrow = null, pulseUntil = 0, state = 'closed';
  const me = () => data?.me;
  const myPet = () => data?.pets?.find((p) => p.mine && p.plot <= PLOTS && !p.leaving) || null; // ô 21 = 🦇 Píp (chunk mùa season/bip.js)
  const breedName = (p) => { const k = KIND_OF_BREED[p.breed]; return k ? KIND[k].name : p.breed; };
  function plotTitle(n) {
    const d = plots[n - 1].data;
    return d ? `${d.name} · ${breedName(d)} · của ${d.mine ? 'bạn' : d.ownerName} · Cấp ${d.level}${d.board ? ' · 🏷️ Pet đợi chủ' : ''}` : store.on ? 'Ô trống' : 'Vườn Pet chưa mở';
  }
  function apply(d) {
    (d.pets || []).forEach(cleanPet); (d.board || []).forEach?.(cleanPet);
    data = d; fetchedAt = Date.now();
    host.setTitles?.(d.titles || {}); cheerCleaner(); // danh hiệu tuần trên thẻ tên nhân vật (cả văn phòng)
    applyStatues(d); // 🏆 tượng vàng ×7 + tạm gác xẻng
    drawBoard(); // bảng vườn: vẽ lại mặt bảng khi số đổi (dữ liệu vườn đã tải, không gọi thêm)
    if (clockSkew === null && d.now) clockSkew = d.now - Date.now();
    const seen = new Set(), bye = [];
    for (const p of plots) { p.data = null; }
    for (const pd of d.pets || []) {
      if (pd.leaving) { bye.push(pd); continue; } // pet cũ rời vườn (Píp thay): chunk mùa diễn chia tay, ô hiện trống
      const kind = KIND_OF_BREED[pd.breed]; if (!kind || !(pd.plot >= 1 && pd.plot <= PLOTS)) continue;
      seen.add(pd.id); plots[pd.plot - 1].data = pd;
      let p = pets.get(pd.id);
      if (!p || p.kind !== kind) { if (p) removePet(pd.id); p = { kind, i: pd.plot - 1, slot: null, near: null }; pets.set(pd.id, p); }
      p.d = pd; p.home = petPos(pd.plot); p.hyaw = plotSpot(pd.plot).yaw + (pd.angry ? Math.PI : 0);
      if (!p.hit) { p.hit = new THREE.Mesh(petHitGeo, hitMat); const id = pd.id; p.hit.userData.action = () => clickPet(id); p.hit.userData.hover = (on) => hoverPet(on ? id : null); p.hit.userData.title = () => { const d = pets.get(id)?.d; return d?.mine ? `🐾 Chơi cùng ${d.name}` : `🤝 Giúp ${d?.name || ''}`; }; root.add(p.hit); actionHits.push(p.hit); }
      if (!p.pos || p.plot !== pd.plot) { p.pos = p.home.clone(); p.yaw = p.hyaw; p.off = new THREE.Vector3(); p.plot = pd.plot; p.segs = null; }
      if (p.mood !== pd.mood) { p.mood = pd.mood; p.segs = null; }
    }
    for (const id of [...pets.keys()]) if (!seen.has(id)) removePet(id);
    for (const pl of plots) {
      const d2 = pl.data;
      setFeeder(pl.n, d2 ? KIND[KIND_OF_BREED[d2.breed]]?.sp.id : null); // máng ăn theo loài của bé trong ô
      pl.tag.className = `pg-tag${d2 ? (d2.mine ? ' mine' : '') : ' empty'}`;
      pl.tag.innerHTML = d2 ? `${d2.angry ? '😾 ' : d2.mood === 'urru' ? '☁️ ' : ''}${d2.board ? '🏷️ ' : ''}${d2.mine ? '🐾 ' : ''}${esc(short(d2.name))} <small>${d2.mine ? '· của bạn' : esc(d2.ownerName.split(' ').slice(-1)[0])}</small>` : 'Còn trống';
    }
    const mp = myPet();
    if (mp && !myRing) { myRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.05, 4).rotateX(-Math.PI / 2).rotateY(Math.PI / 4), new THREE.MeshBasicMaterial({ color: '#ec4899', transparent: true, opacity: 0.85 })); root.add(myRing); }
    if (mp && !myArrow) { myArrow = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.45, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#ec4899' })); root.add(myArrow); }
    if (myArrow) { myArrow.visible = !!mp; if (mp) { myArrow.position.copy(local(mp.plot, 0, tagY(mp.plot) + 0.45, -0.5)); myArrow.userData.y = myArrow.position.y; } } // mũi tên ô của mình: trên nhãn 0,45 m
    if (myRing) { myRing.visible = !!mp; if (mp) { const s = plotSpot(mp.plot); myRing.position.set(s.x, 0.09, s.z); myRing.rotation.y = s.yaw; } }
    if (d.egg !== undefined || bye.length) import('../season/bip.js').then((m) => { m.feed(d); for (const pd of bye) m.farewell({ root, make: (b) => KIND_OF_BREED[b] ? createCat({ style: KIND_OF_BREED[b], lod: 'mid' }) : null, petPos, plotYaw: (n) => plotSpot(n).yaw, gate: { x: G.x1, z: G.doorZ }, inside: () => insideNow, me: host.getMe }, pd); }).catch(() => {}); // 🥚🦇 trứng / hang ô 21 / chia tay
    layoutCare(); placeAll(0); renderChip(); maybeGreet(mp); renderMe(); notifyMine(mp); companion?.refresh(); host.dirty?.();
    if (d.queue?.offer && !lastNotice.has('offer')) { lastNotice.add('offer'); toast('🎉 Tới lượt bạn nhận nuôi! Mở Bảng vườn, tab Pet đợi chủ nhé'); }
  }
  async function refresh(force) {
    if (fetching || !store.on) return;
    fetching = true;
    try { if (store.queued) await store.flush().catch(() => {}); apply(await store.garden(force)); errShown = false; }
    catch (e) { if (!errShown) { errShown = true; if (e.code !== 'off') toast(ERR[e.code] || 'Không tải được Vườn Pet'); } }
    finally { fetching = false; fetchedAt = Date.now(); }
  }

  // ---------- Chăm sóc: cho ăn, dọn phân (chặng b) ----------
  // Hiển thị lạc quan ngay, gửi ý định vào hàng đợi store (gom 30 s); số thật do Worker tính và ghi đè khi flush xong (onActed).
  const lastNotice = new Set();
  const poopTs = (d) => (Array.isArray(d.poopT) && d.poopT.length === d.poop ? d.poopT : Array.from({ length: d.poop }, (_, k) => Math.round((d.upd || nowT()) - (d.poop - k) * 3_600_000)));
  // Dấu 👥N lơ lửng + hào quang đất cho mỗi đống: sprite tròn cam (👥2) / đỏ (👥3) viền trắng, số "2" / "3" trắng đậm, cố định ~34 px trên màn (camera trực giao: cỡ theo zoom)
  // trên đỉnh cục già nhất + 0,3 m, nhấp 1,0↔1,12 / 1,2 s, hiện khi zoom ≥ 0,42; mình đứng ≤ TEAM_R (1,8 m) quanh cục nào của đám thì tự mở nhãn DOM của pile.js (không cần bấm) và chỉ ẩn dấu khi nhãn đó đang mở. Vòng đất r 0,7 / 0,9 m additive 0,35 nhấp 2 s.
  // (30/10): huy hiệu viên thuốc "💩 👥N" (thêm ⏳ khi đống sắp tự tiêu), viền vàng #facc15, nền rgba(20,16,12.82), cao ~32 px trên màn; vòng đất chỉ 2 màu: vàng (chỗ đứng) / xanh #4ade80 (mình đang trong vòng)
  const RING_Y = '#facc15', RING_G = '#4ade80', TIER_C = { 2: '#fde68a', 3: '#eab308' }, badgeTex = {}, badges = []; // thiết kế 11c: 👥2 viền vàng nhạt, 👥3 vàng đậm
  // Cục 1 người (< 3 giờ): huy hiệu "🧹" cùng kiểu viên thuốc, viền xám #94a3b8 (một huy hiệu cho mỗi chùm trong 1,2 m, tối đa SOLO_MAX); không vòng đất
  const SOLO_MAX = 40, SOLO_GRAY = '#94a3b8';
  // "đứng gần nhau một chút quanh đống là bấm Space, không cần click trúng": vùng đứng quanh đám = TEAM_R tính từ BẤT KỲ cục nào của đám
  // (phải bằng PILE.ring ở pile.js; scripts/check-pile.mjs kiểm), vòng đất vẽ đúng bán kính này; cục 1 người: đứng ≤ SOLO_R là Space dọn.
  const TEAM_R = 1.8, SOLO_R = 1.5;
  const badgeMat = (n, crack, many = 1) => { const key = `${n}${crack ? 'c' : ''}x${many}`; if (!badgeTex[key]) { const txt = `${n ? `💩 👥${n}${many >= 2 ? ` ×${many}` : ''}` : '🧹'}${crack ? ' ⏳' : ''}`, font = '800 54px Inter, system-ui, sans-serif', mc = document.createElement('canvas').getContext('2d'); mc.font = font; const w = Math.ceil(mc.measureText(txt).width) + 56, c = Object.assign(document.createElement('canvas'), { width: w, height: 96 }), g = c.getContext('2d'); g.fillStyle = 'rgba(20,16,12,.82)'; g.strokeStyle = n ? TIER_C[n] || RING_Y : SOLO_GRAY; g.lineWidth = 6; g.beginPath(); g.roundRect(3, 3, w - 6, 90, 45); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, 51); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; badgeTex[key] = { tx, k: w / 96 }; } return badgeTex[key]; };
  function placeBadges(t0) {
    let k = 0;
    for (const [key, tOld] of pileOld) { // một huy hiệu mỗi ĐÁM (pet, mức), trên cục già nhất của đám, "×K" khi ≥ 2 cục
      const id = key.slice(0, key.lastIndexOf(':')), n = +key.slice(key.lastIndexOf(':') + 1);
      const q = poops.find((o) => o.p.d.id === id && o.t === tOld); if (!q) continue;
      const many = poops.filter((o) => o.p.d.id === id && teamNeed(o, t0) === n).length, bk = `${n}${q.crack ? 'c' : ''}x${many}`;
      let b = badges[k]; if (!b) { b = badges[k] = { s: new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, depthTest: false })), ring: new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false })) }; b.s.renderOrder = 5; root.add(b.s, b.ring); }
      if (b.n !== bk) { b.n = bk; const m = badgeMat(n, q.crack, many); b.s.material.map = m.tx; b.k = m.k; b.s.material.needsUpdate = true; b.ring.scale.setScalar(TEAM_R); }
      b.q = q; b.tier = n; b.solo = false; b.s.position.set(q.x, poopTop(q) + 0.3, q.z); b.ring.position.set(q.x, 0.025, q.z); b.s.visible = b.ring.visible = true; k++;
    }
    const solos = [], teamAt = badges.slice(0, k).map((b) => b.q); // 🧹 cách huy hiệu đám < 1,2 m thì ẩn (khỏi chồng 👥N), cục vẫn bấm được
    for (const q of poops) { // cục 1 người: một huy hiệu 🧹 cho mỗi chùm (cục đang quét / đang chờ rơi thì bỏ)
      if (solos.length >= SOLO_MAX) break;
      if (teamNeed(q, t0) || sweeping.has(qKey(q)) || hiddenNew.has(qKey(q)) || solos.some((o) => Math.hypot(o.x - q.x, o.z - q.z) <= CLUSTER_R) || teamAt.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 1.2)) continue;
      solos.push(q);
      let b = badges[k]; if (!b) { b = badges[k] = { s: new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, depthTest: false })), ring: new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false })) }; b.s.renderOrder = 5; root.add(b.s, b.ring); }
      const bk = `0${q.crack ? 'c' : ''}`; if (b.n !== bk) { b.n = bk; const m = badgeMat(0, q.crack); b.s.material.map = m.tx; b.k = m.k; b.s.material.needsUpdate = true; }
      b.q = q; b.solo = true; b.s.position.set(q.x, poopTop(q) + 0.22, q.z); b.s.visible = true; b.ring.visible = false; k++;
    }
    for (let j = k; j < badges.length; j++) { badges[j].s.visible = badges[j].ring.visible = false; badges[j].q = null; }
  }
  let autoAt = 0; // lần tự mở dọn chung gần nhất (≤ 1 lần / 3 s, như trước)
  function stepBadges(t) {
    if (!badges.length) return;
    const me = host.getMe(), zoomOk = camera.zoom >= 0.42, now = performance.now(), pulse = WEAK ? 1 : 1 + 0.06 * (1 + Math.sin(t * Math.PI * 2 / 1.2)), px = 32 * (camera.top - camera.bottom) / (camera.zoom || 1) / Math.max(300, innerHeight); // camera trực giao: đổi 28 px ra đơn vị thế giới theo zoom
    // Đám gần mình nhất trong TEAM_R (khoảng cách tới cục gần nhất của đám): hai đám (👥2 / 👥3) sát nhau thì tự mở đúng đám mình đứng gần hơn (vùng 1,8 m dễ chồng)
    // Đang tự mở một đám mà mình vẫn trong vùng của nó thì giữ (không nhảy qua lại ở ranh giới hai đám); ra khỏi vùng đó mới đổi sang đám gần nhất.
    let best = null, bestD = TEAM_R, curIn = false;
    if (me) for (const b of badges) { if (!b.q || b.solo) continue; const cur = pile?.active && pile.pet === b.q.p.d.id && pile.tier === b.tier; for (const o of poops) if (o.p === b.q.p && teamNeed(o) === b.tier) { const d = Math.hypot(me.x - o.x, me.z - o.z); if (d <= TEAM_R && cur) curIn = true; if (d <= bestD) { bestD = d; best = b; } } }
    const autoOk = !modal && !myRest() && !pile?.hinting && (!pile?.active || (pile.idleAuto && !curIn)) && now - autoAt > 3000;
    for (const b of badges) {
      if (!b.q) continue;
      if (b.solo) { const near = me && Math.hypot(me.x - b.q.x, me.z - b.q.z) <= SOLO_R; b.s.visible = zoomOk && !modal && !(near && pile?.soloOn); b.s.scale.set(px * 0.75 * (b.k || 1), px * 0.75, 1); continue; } // thẻ "🧹 Dọn" đang hiện: ẩn huy hiệu
      const close = me && poops.some((o) => o.p === b.q.p && teamNeed(o) === b.tier && Math.hypot(me.x - o.x, me.z - o.z) <= TEAM_R), mine = pile?.active && pile.pet === b.q.p.d.id && pile.tier === b.tier;
      // Đứng sát cục cần đồng đội mà chưa bấm: tự mở nhãn dọn chung tại chỗ ("cần thêm N" / nút Dọn phân thôi!), "đứng gần chả thấy dấu hiệu gì"; ≤ 1 lần / 3 s
      // đang tự mở (chưa vào thanh) một đám khác mà đám này gần hơn thì đổi sang đám này (join tự rời đám cũ)
      if (b === best && autoOk && !mine) { autoAt = now; const q = b.q; loadPile().then((pl) => pl && (!pl.active || (pl.idleAuto && !(pl.pet === q.p.d.id && pl.tier === b.tier))) && pl.join(q.p.d.id, q, true)); } // q = cục già nhất của đám
      b.s.visible = zoomOk && !(close && mine && pile.shown) && !modal; b.s.scale.set(px * pulse * (b.k || 1), px * pulse, 1); // thẻ HUD đang hiện cho đống này: ẩn huy hiệu
      b.ring.visible = !modal; if (b.green !== !!close) { b.green = !!close; b.ring.material.color.set(close ? RING_G : RING_Y); }
      if (!WEAK) b.ring.material.opacity = (close ? 0.78 : 0.4) + 0.08 * (1 + Math.sin(t * Math.PI)); // xanh đậm hơn khi mình đứng trong // 2 s / nhịp; trong vòng sáng hơn (quầng nhẹ)
    }
  }
  function layoutCare() {
    const m4 = new THREE.Matrix4(), mp = myPet(), hs = new Set(hot), t0 = nowT(), white = new THREE.Color(1, 1, 1);
    poops = []; flyPlots = [];
    for (const p of pets.values()) {
      const d = p.d; if (!d?.poop || !p.home) continue;
      if (!(pile?.active && pile.pet === d.id)) { const all = poopTs(d), keep = all.filter((t) => t0 - t <= VENT.goneMs); if (keep.length < all.length) { d.poopT = keep; d.poop = keep.length; if (!d.poop) continue; } } // van xả 48 giờ: bản /garden cũ (same) vẫn còn cục quá hạn
      const mine = []; for (const t of poopTs(d).slice(-POOP_MAX)) { const v = poopPos(p, t), q = { p, t, x: v.x, z: v.z }; q.dry = isDry(q, t0); q.crack = isCrack(q, t0); poops.push(q); if (!q.dry) mine.push(q); }
      if (d.flies && mine.length && flyPlots.length < FLY_GROUPS) { const o = mine.slice(0, 3); flyPlots.push({ x: o.reduce((a, q) => a + q.x, 0) / o.length, z: o.reduce((a, q) => a + q.z, 0) / o.length }); } // ruồi quanh các cục tươi cũ nhất (cục khô không ruồi)
    }
    { // cục mới so với lần trước: nhiều cục thì xếp hàng hiện dần (lần tải đầu: hiện hết)
      const fresh = poops.filter((q) => !seenPoop.has(qKey(q))).sort((a, b) => a.t - b.t);
      for (const q of fresh) seenPoop.add(qKey(q));
      // Chỉ diễn "rơi dần" khi mình đang đứng trong vườn và có ít cục mới (2–6). Lần tải mang về nhiều cục (vừa vào vườn sau một lúc ở ngoài, tính lười)
      // thì hiện NGAY tất cả: trước đây 1 cục / 2 s nên vào vườn sau 1 giờ có ~40 cục bị giấu hơn 1 phút, người khác tưởng không có phân.
      if (seenInit && insideNow && (fresh.length > 1 || fresh.some(isBig)) && fresh.length <= REVEAL.maxAnim) for (const q of fresh) { hiddenNew.add(qKey(q)); revealQ.push(qKey(q)); }
      if (poops.length) seenInit = true;
    }
    { // cục vừa tự tiêu (> 48 giờ) so với lần vẽ trước: tan thành bụi; cục biến vì người dọn thì không
      const now = new Map(poops.map((q) => [qKey(q), q]));
      for (const [k, q] of shownPoop) if (!now.has(k) && t0 - q.t > VENT.goneMs && !sweeping.has(k)) addDust(q.x, q.z, VENT.dustN, VENT.dustS, false);
      shownPoop = now;
    }
    let r = 0, c = 0;
    pileOld.clear(); for (const q of poops) { const n = teamNeed(q, t0); if (!n) continue; const key = `${q.p.d.id}:${n}`, o = pileOld.get(key); if (o == null || q.t < o) pileOld.set(key, q.t); } // đám = (pet, mức)
    poops.forEach((q, i) => {
      const up = hs.has(i) ? 0.02 : 0;
      const hideQ = sweeping.has(qKey(q)) || hiddenNew.has(qKey(q));
      const tk = poopK(q, t0); // (thiết kế đống thối): 👥 2 ×1,8, 👥 3 ×2,4, event ×5, cả hình / vùng bấm / viền, sát đất
      const vk = hideQ ? 0 : tk * POOP_VIS * (q.dry ? DRY.scale : 1), gk = vk / POOP_VIS;
      m4.makeTranslation(q.x, 0.045, q.z).scale(new THREE.Vector3(vk, 1, vk)); poopShade.setMatrixAt(i, m4);
      m4.makeTranslation(q.x, 0.05 * tk + up, q.z).scale(new THREE.Vector3(gk, gk, gk));
      if (q.crack && !hideQ) crackMesh.setMatrixAt(c++, m4);
      poopMesh.setMatrixAt(i, m4); poopLine.setMatrixAt(i, m4.clone().scale(new THREE.Vector3(1.12, 1.12, 1.12))); poopMesh.setColorAt(i, q.dry ? DRY.tint : teamNeed(q, t0) >= 3 ? TEAM_TINT3 : teamNeed(q, t0) ? TEAM_TINT2 : white); if (up && r < RIM_CAP) { m4.scale(new THREE.Vector3(1.35, 1.35, 1.35)); poopRim.setMatrixAt(r++, m4); }
      m4.makeTranslation(q.x, hideQ ? -50 : 0.12 * Math.min(tk, 2.4), q.z); { const hk = isBig(q) ? MUA_BIG.hit : tk; if (hk !== 1) m4.scale(new THREE.Vector3(hk, hk, hk)); } poopHit.setMatrixAt(i, m4);
    });
    poopMesh.count = poopHit.count = poopLine.count = poopShade.count = poops.length; poopRim.count = r; crackMesh.count = c;
    placeBadges(t0);
    for (const m of [poopMesh, poopHit, poopRim, crackMesh, poopLine, poopShade]) m.instanceMatrix.needsUpdate = true;
    poopMesh.instanceColor.needsUpdate = true;
    poopHit.boundingSphere = null; poopHit.computeBoundingSphere(); // raycast InstancedMesh dùng hình cầu bao của các instance
    flyMesh.count = flyPlots.length * FLY_N;
    if (mp) bowlHit.position.copy(local(mp.plot, 0.65, 0.12, 0.45)); else bowlHit.position.set(0, -50, 0);
    layoutSmell(true); if (sw?.cq.length) sw.render();
  }
  function floatText(pos, text) {
    const e = el('div', '', `<span class="pg-fl">${esc(text)}</span>`), o = new CSS2DObject(e);
    o.position.copy(pos).setY(pos.y + 0.7); root.add(o);
    setTimeout(() => { root.remove(o); e.remove(); }, 1700);
  }
  function feed() {
    const p = myPet(), m = me();
    if (!p || !m) return;
    if (p.no >= 99.5) return toast(`${p.name} còn no, lát nữa nhé 🍖`);
    p.no = 100; pets.get(p.id).holdUntil = performance.now() + 10000; // đang chăm: pet về chuồng
    const first = m.left.feed > 0;
    if (first) { m.left.feed = 0; m.balance += 30; floatText(petPos(p.plot), `+30 ${CURRENCY.icon} ${CURRENCY.name}`); } else floatText(petPos(p.plot), '🍖 Ngon quá!');
    store.act(p.id, { t: 'feed' });
    renderMe(); renderChip();
  }
  // Dọn: một cú bấm = một cục, hoặc cả cụm đang sáng. Hiển thị lạc quan (cục biến mất, Sạch hồi), gửi { t: 'clean', ts } theo từng pet
  // (store gom lô 30 s); Worker trừ đúng các mốc còn có, cục người khác vừa dọn thì bỏ qua. Bấm liên tiếp < 1,5 s có combo.
  let combo = { n: 0, at: 0 };
  // Chạy tới + chổi / ky quét: src/pet/sweep.js (nạp lười, loadSweep bên dưới); WALK_CLEAN / SWEEP / SWEEP_LITE ở đó.
  const qKey = (q) => `${q.p.d.id}:${q.t}`;
  // ---------- Dọn phân đồng đội (cục ≥ 3 giờ cần 2 / 3 người; src/pet/pile.js nạp khi cần) ----------
  const TEAM_H2 = 3 * 3_600_000, TEAM_H3 = 8 * 3_600_000, TEAM_TINT2 = new THREE.Color(0.62, 0.55, 0.45), TEAM_TINT3 = new THREE.Color(0.42, 0.4, 0.3);
  // Cỡ cục (thiết kế đống thối: "cục 👥3 nhỏ xíu, không ai thấy"): cục GIÀ NHẤT của đống 👥2 ×2,2 (≈ 0,42 m) / 👥3 ×3,0 (≈ 0,57 m), cục khác của đống ×1,4; event ×5
  const pileOld = new Map(); // `<id pet>:<mức 2|3>` → mốc cục già nhất của đám (tính lại mỗi lần xếp cục; thiết kế 11c)
  const poopK = (q, t) => { if (isBig(q)) return MUA_BIG.scale; const n = teamNeed(q, t); if (!n) return 1; return pileOld.get(`${q.p.d.id}:${n}`) === q.t ? (n >= 3 ? 3.0 : 2.2) : 1.4; };
  const poopTop = (q) => 0.05 + 0.17 * POOP_VIS * poopK(q, nowT()) * (q.dry ? DRY.scale : 1); // đỉnh cục (m) để neo nhãn dọn chung
  const teamNeed = (q, t = nowT()) => { const a = t - q.t; return a < TEAM_H2 ? 0 : a <= TEAM_H3 ? 2 : 3; }; // khớp needOf ở pile.js + Worker
  let pile = null, pileLoad = null;
  const loadPile = () => (pileLoad ||= import('./pile.js').then(({ createPile }) => (pile = createPile({
    THREE, CSS2DObject, root, el, esc, host, store,
    relay: () => host.relay?.(), meName: () => me()?.name || host.meName?.() || '', others: () => host.others?.() || [],
    petPoops: (id) => poops.filter((q) => q.p.d.id === id), nowT, toast, floatText, coin: CURRENCY, say: host.say ? (text) => host.say(text) : null, // 📣 gọi đồng đội: chat:send sẵn có (main.js)
    onCleared: (id, res, mates) => pileCleared(id, res, mates), aha: () => host.aha?.() || null, // 💡 Aha trợ lý +1 người ảo (main.js)
  }))).catch((e) => { console.warn('Không nạp được dọn chung', e); pileLoad = null; return null; }));
  function pileCleared(id, res, mates) {
    const tier = res?.need, c = pets.get(id) && poops.find((q) => q.p === pets.get(id) && teamNeed(q) === tier), p = pets.get(id);
    if (res?.cleared) {
      if (p?.d) { const left = poopTs(p.d).filter((t) => teamNeed({ t }) !== tier); p.d.poopT = left; p.d.poop = left.length; } // chỉ xoá đám vừa dọn (Worker cũng vậy)
      if (c) for (let j = 0; j < (res.need >= 3 ? 9 : 6); j++) setTimeout(() => floatText(new THREE.Vector3(c.x + ((j % 3) - 1) * 0.35, 0.15 * (j % 3), c.z), j === 0 && res.need >= 3 ? 'TUYỆT VỜI!' : '✨'), j * 70);
      // số Lao công / Công Đức hiện trên thẻ HUD "✨ Sạch bong!" của pile.js, không toast trùng
      layoutCare(); renderMe(); drawBoard(); store.dirty(); refresh(true); // người góp trước (wait) cũng được cộng 🪷: lần đọc vườn kế thấy ví
    } else if (res?.wait) {
      // thẻ HUD ghi "Đã góp, chờ đồng đội xác nhận…" (pile.js)
      // "dọn rồi mà nó ko mất liền": người gửi trước nhận wait, người gửi cuối mới xoá trên Worker (bump ver) nên đọc lại vườn sau 1 s và 3 s (trước 3 s / 8 s; lần 3 s chỉ khi lần 1 s vẫn thấy cục)
      // thay vì chờ nhịp 60 s; 2 lần GET / người / trận, không thêm tin relay.
      for (const ms of [1000, 3000]) setTimeout(() => { if (poops.some((q) => q.p.d.id === id && teamNeed(q))) { store.dirty(); refresh(true); } }, ms);
    }
  }
  let sw = null, swLoad = null;
  const sweeping = { has: (k) => sw?.sweeping.has(k) }; // khoá cục đang được quét (layoutCare ẩn bản gốc)
  // Nhịp ị lần 4 (thiết kế 6.3): lần tải sau có nhiều cục mới (tính lười lúc lâu không ai mở) thì hiện dần 1 cục / 2 s theo mốc giờ, rơi nhỏ 0,35 s
  // lần tải đầu hiện hết ngay. Chỉ hình: cục chờ ẩn (cả vùng bấm), số liệu / dọn không đổi.
  const REVEAL = { everyMs: 1000, dropS: 0.35, fromY: 0.7, maxAnim: 6 }; // ≤ 6 cục, 1 s / cục (≤ 6 s); nhiều hơn thì hiện ngay
  const seenPoop = new Set(), hiddenNew = new Set(), revealQ = []; let seenInit = false, revealAt = 0, drops = [], shownPoop = new Map(); // shownPoop: cục đã vẽ lần trước (bụi van xả)
  function stepReveal(now) {
    for (const d of drops) { const u = Math.min(1, (now - d.t0) / 1000 / REVEAL.dropS); d.mesh.position.y = REVEAL.fromY + (0.05 - REVEAL.fromY) * u * u; if (u >= 1) { d.mesh.removeFromParent(); hiddenNew.delete(d.key); d.done = true; if (d.big) addDust(d.mesh.position.x, d.mesh.position.z, VENT.dustN * 2, VENT.dustS, false); } }
    if (drops.some((d) => d.done)) { drops = drops.filter((d) => !d.done); layoutCare(); }
    if (!revealQ.length || now - revealAt < REVEAL.everyMs) { if (drops.length) host.dirty?.(); return; }
    revealAt = now;
    while (revealQ.length) {
      const key = revealQ.shift(), q = poops.find((o) => qKey(o) === key);
      if (!q) { hiddenNew.delete(key); continue; } // đã có người dọn
      const mesh = new THREE.Mesh(poopGeo, poopMesh.material); mesh.position.set(q.x, REVEAL.fromY, q.z); if (q.dry) mesh.scale.setScalar(DRY.scale); if (isBig(q)) mesh.scale.setScalar(MUA_BIG.scale); root.add(mesh);
      drops.push({ key, mesh, t0: now, big: isBig(q) }); break;
    }
    host.dirty?.();
  }
  const loadSweep = () => (swLoad ||= import('./sweep.js').then(({ createSweep }) => (sw = createSweep({
    root, el, host, WEAK, poops: () => poops, poopGeo, poopMat: poopMesh.material, DRY, CLUSTER_N, inside, qKey, toast, floatText, layoutCare, cleanList,
  }))).catch((e) => { console.warn('Không nạp được chổi quét', e); swLoad = null; return null; }));
  const cqCancel = (say) => sw?.cancel(say);
  // Cục 1 người: mình đứng ≤ SOLO_R (1,5 m) một cục < 3 giờ → thẻ HUD gọn "🧹 Space: dọn" + nút "Dọn [Space]" (pile.js); bấm = queueClean như bấm cục (chổi quét / cleanList, điểm + luật cũ). 0 tin relay / Convex.
  const soloClean = (q) => { const i = poops.findIndex((o) => qKey(o) === qKey(q)); if (i >= 0) queueClean(i); };
  function stepSolo() {
    const m = host.getMe(); let best = null, bd = SOLO_R;
    if (m && !modal && !host.inGame?.() && !myRest()) for (const q of poops) { const d = Math.hypot(m.x - q.x, m.z - q.z); if (d <= bd && !teamNeed(q) && !sweeping.has(qKey(q)) && !hiddenNew.has(qKey(q))) { bd = d; best = q; } }
    if (best) { if (pile) pile.solo(best, soloClean); else loadPile(); } else pile?.solo(null);
  }
  function queueClean(i) {
    const q = poops[i]; if (!q) return;
    { const r = myRest(); if (r) { toast(`🧹 Đang tạm gác xẻng tới ${restLong(r.until)}`); return; } } // không đi tới, không dọn (Worker cũng chặn)
    if (teamNeed(q)) { cqCancel(false); loadPile().then((pl) => pl?.join(q.p.d.id, q)); return; } // ≥ 3 giờ: dọn chung (chunk pile.js)
    pile?.leave(false);
    const list = (hot.includes(i) ? hot : clusterOf(i)).map((k) => poops[k]).filter((o) => o && !teamNeed(o));
    if (sw) { sw.enqueue(list); return; }
    loadSweep().then((s) => { if (s) s.enqueue(list); else cleanList(list.filter((o) => poops.includes(o))); }); // chunk chưa nạp: đợi; nạp lỗi thì dọn luôn không hiệu ứng
  }
  function cleanList(list) {
    list = list.filter((q) => !teamNeed(q)); if (!list.length) return; // Worker cũng bỏ qua cục ≥ 3 giờ
    const m = me(), byPet = new Map();
    for (const q of list) { if (!byPet.has(q.p)) byPet.set(q.p, []); byPet.get(q.p).push(q.t); }
    for (const [p, ts] of byPet) {
      const d = p.d, of = d.poop; if (!of) continue;
      d.poopT = poopTs(d).filter((t) => !ts.includes(t)); d.poop = d.poopT.length; d.sach = Math.min(100, d.sach + (50 * ts.length) / of);
      if (!d.poop) {
        if (d.mine && m?.left?.clean > 0) { m.left.clean--; m.balance += 15; floatText(petPos(d.plot), `+15 ${CURRENCY.icon} ${CURRENCY.name}`); }
        else if (!d.mine) floatText(petPos(d.plot), 'Cảm ơn bạn! 💕');
        nearOf(d.id)?.play?.('bounce');
      }
      store.act(d.id, { t: 'clean', ts });
    }
    const t = performance.now(); combo = t - combo.at < 1500 ? { n: combo.n + list.length, at: t } : { n: list.length, at: t };
    const c = list[0]; floatText(new THREE.Vector3(c.x, 0, c.z), list.length > 1 ? `✨ Sạch cả cụm! ×${list.length}` : combo.n >= 3 ? `✨ Sạch bong! ×${combo.n}` : '✨');
    // VP-6 toast "Đã dọn giùm <tên>" bỏ (thiết kế dọn chung: không quan tâm phân của ai); thưởng tích đức Worker vẫn trả sau lô 30 s
    hot = []; poopTag.visible = false; poopTag.element.style.display = 'none';
    layoutCare(); renderMe(); renderChip(); drawBoard(); if (helpId && byPet.has(pets.get(helpId))) openHelp(pets.get(helpId).d); // số cục ở bảng vườn / thẻ giúp đổi ngay (lạc quan)
  }
  // 🦇 Píp ô 21 không nằm trong `pets` (bầy / chuồng 20 ô): bip.js đưa một đối tượng giống pet vườn (d, pos, home, pin, near { root, play }) qua playExt().
  const extPets = new Map(), petX = (id) => pets.get(id) || extPets.get(id), petsView = { get: petX, has: (id) => pets.has(id) || extPets.has(id), values: () => pets.values() };
  const nearOf = (id) => pets.get(id)?.near?.cat || extPets.get(id)?.near;
  // ---------- 🛁 Tắm (thiết kế 5.8): pet của mình ra hồ tắm 20 s; chó / ngỗng / heo / rắn bơi vòng 1 m, mèo đứng mép nhúng chân ----------
  // Bấm lên mặt hồ: té nước (💦, pet lắc / rùng mình). Ở hồ ≥ 10 s thì gửi MỘT lần {t:'bath', durMs} (gom lô /act); máy chủ tự giới hạn 2 lần / ngày.
  // 💕💦 trên pet và chủ sau 10 s. Cảnh chỉ ở máy mình (như chơi tự do), không tin relay; người khác vẫn thấy chủ bơi nhờ vị trí.
  const BATH_MS = 20_000, BATH_MIN = 10_000, SPLASH = { cat: 'sneeze', dog: 'wiggle', goose: 'flap', pig: 'snort', snake: 'boing', bat: 'startle' }; // Píp: té nước thì giật mình vọt lên rồi sà lại
  let bath = null; // { id, t0, inAt, sent, ang, tick }
  const bathHit = new THREE.Mesh(new THREE.CylinderGeometry(G.ponds[1].rx + 0.3, G.ponds[1].rx + 0.3, 0.2, 20).scale(1, 1, (G.ponds[1].rz + 0.3) / (G.ponds[1].rx + 0.3)), hitMat);
  bathHit.position.set(G.ponds[1].x, 0.1, G.ponds[1].z); bathHit.visible = false; bathHit.userData.prio = 2; bathHit.userData.title = '💦 Té nước';
  bathHit.userData.action = () => { const p = bath && petX(bath.id); if (!p) return; floatText(p.pos, '💦'); nearOf(bath.id)?.play?.(SPLASH[KINDX[p.kind].sp.id] || 'bounce');
  }; // VP-5: bấm mặt hồ / nút 💦 Té nước chỉ té nước, KHÔNG làm nhân vật đi hay bơi (tắm chung là chuyện của việc xuống hồ tự do)
  root.add(bathHit);
  // ---------- 🎵 Huýt sáo gọi pet, nối ----------
  // Chỉ pet của mình, chỉ khi nhân vật đứng trong vườn. Pet chạy tới (tốc độ chạy loài, vòng tránh hồ, xa > 12 m thì nhảy tới), chào theo loài + 💕, rồi đi theo
  // 1,5 m sau-bên (chạy khi > 4 m, nhảy tới khi > 8 m). Dừng: ra khỏi vườn, bấm 🐾 thả, 10 phút (💤), Đồng hành (mở xong thì theo tiếp). Dỗi / giận / ủ rũ / trên bảng:
  // không đi, phản ứng rõ + toast. Hồi 6 s; ≥ 4 lần / 60 s thì "chán nghe" 30 s. Cảnh ở máy: 0 D1 / relay / Convex (máy khác không nhận tiếng huýt).
  const WH = { cool: 6000, spamN: 4, spamWin: 60_000, boredMs: 30_000, followMs: 600_000, near: 1.5, arrive: 1.0, behind: 1.5, runAt: 4, warpCall: 12, warpFollow: 8 };
  const GREET = { cat: 'wiggle', dog: 'bounce', goose: 'flap', pig: 'snort', snake: 'sway' };
  let wh = null, whAt = -1e9, whLog = [], whBored = 0, whToastAt = 0, whSfx = null; // wh: { id, phase: 'run' | 'follow', fx, fz, t0, lastMe, way }
  const whBtn = el('button', 'pg-whistle', '🎵'); whBtn.hidden = true; document.body.appendChild(whBtn);
  { const st = document.createElement('style'); st.textContent = '.pg-whistle{position:fixed;right:262px;bottom:96px;z-index:30;width:52px;height:52px;border-radius:50%;border:2px solid transparent;background:rgba(255,255,255,.94);box-shadow:0 4px 18px rgba(0,0,0,.18);font-size:24px;cursor:pointer;transition:transform .15s}.pg-whistle:hover{transform:scale(1.05)}.pg-whistle[hidden]{display:none}.pg-whistle.cool{opacity:.6}.pg-whistle.follow::after{content:"";position:absolute;right:6px;top:6px;width:9px;height:9px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 2px #fff}.pg-whistle.sulk{border-color:#fca5a5}body:has(.detail.open) .pg-whistle{right:388px}body.pc-open .pg-whistle{display:none}'; document.head.appendChild(st); }
  const sulkOf = (d) => Math.max(d.sulkUntil || 0, (() => { try { return JSON.parse(localStorage.getItem('pet-sulk') || '{}')[d.id] || 0; /* dỗi chải lưu ở máy (companion.js SK) */ } catch { return 0; } })());
  const hhmm2 = (ms) => new Date(ms).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  async function whSound(kind, sp) { // tiếng synth (src/sfx.js kit), theo cờ tắt tiếng chung
    try { whSfx ||= await import('../sfx.js'); } catch { return; }
    const { sfx, kit } = whSfx; if (!sfx.on || !kit.audio()) return;
    if (kind === 'whistle') { kit.note(1200, { dur: 0.18, vol: 0.3, to: 1750 }); kit.note(1700, { at: 0.2, dur: 0.26, vol: 0.3, to: 1150 }); return; }
    const L = kind === 'growlLong' ? 0.5 : 0; // gừ theo loài (6.1)
    if (sp === 'cat') kit.hiss({ dur: 0.25 + L, vol: 0.25, type: 'highpass', f: 2500 });
    else if (sp === 'dog') { for (let i = 0; i < 3 + (L ? 2 : 0); i++) kit.note(110, { at: i * 0.12, dur: 0.12, type: 'sawtooth', vol: 0.2, to: 100 }); }
    else if (sp === 'goose') kit.hiss({ dur: 0.4 + L, vol: 0.22, type: 'bandpass', f: 1800, to: 900 });
    else if (sp === 'pig') kit.note(95, { dur: 0.3 + L, vol: 0.25, to: 80 });
    else kit.hiss({ dur: 0.4 + L, vol: 0.2, type: 'bandpass', f: 3000, q: 2 });
  }
  function whState() { // cập nhật nút: ẩn / sẵn sàng / hồi / đang theo / dỗi
    const mp = myPet(), p = mp && pets.get(mp.id), show = !!p && insideNow && !modal && !host.inGame?.();
    whBtn.hidden = !show; if (!show) return;
    const d = p.d, now = Date.now(), sulk = d.angry || sulkOf(d) > now, cool = performance.now() - whAt < WH.cool;
    whBtn.textContent = wh?.id === d.id ? '🐾' : sulk ? '😾' : '🎵';
    whBtn.classList.toggle('follow', wh?.id === d.id); whBtn.classList.toggle('sulk', !!sulk && wh?.id !== d.id); whBtn.classList.toggle('cool', cool && wh?.id !== d.id);
    const k = cool ? Math.min(1, (performance.now() - whAt) / WH.cool) : 1;
    whBtn.style.background = cool && wh?.id !== d.id ? `conic-gradient(rgba(148,163,184,.55) 0 ${(1 - k) * 100}%, rgba(255,255,255,.94) 0)` : '';
    whBtn.title = wh?.id === d.id ? `${d.name} đang đi theo · bấm để thả` : performance.now() < whBored ? `${d.name} nghe đủ rồi, đợi chút` : `Huýt sáo gọi ${d.name} · phím G`;
  }
  function whToast(msg) { if (performance.now() - whToastAt < 10_000) return; whToastAt = performance.now(); toast(msg); }
  function release(why) {
    const p = wh && pets.get(wh.id); if (p) { p.pin = null; floatText(p.pos, why === 'sleep' ? '💤' : why === 'edge' ? '…' : '👋'); nearOf(wh.id)?.play?.(why === 'sleep' ? 'yawn' : 'tilt'); }
    wh = null; whState();
  }
  // Pet chào buổi sáng (thiết kế 3.2.2): lần đầu trong ngày (giờ VN) có dữ liệu vườn mà mình đang trong vườn, thẻ pet hiện bong bóng
  // "<tên> nhớ bạn 💕" (+ "hôm nay chưa ăn" và nút 🍖 Cho ăn ngay nếu còn đói = đúng hành động feed sẵn có), pet chạy tới chủ (cơ chế huýt sáo, không tiếng).
  // Chỉ máy mình, khoá localStorage theo ngày; không tin / request mới.
  let greet = null;
  function maybeGreet(mp) {
    if (!mp || !insideNow || modal || mp.board) return;
    const day = new Date(serverNow() + 7 * 3_600_000).toISOString().slice(0, 10);
    try { if (localStorage.getItem('pet-morning') === day) return; localStorage.setItem('pet-morning', day); } catch { return; }
    greet = { id: mp.id, hungry: mp.no < 99.5 };
    floatText(petPos(mp.plot), '💕');
    if (!mp.angry) setTimeout(() => whistle(true), 900);
  }
  function whistle(quiet = false) {
    const mp = myPet(), p = mp && pets.get(mp.id), m = host.getMe?.(); if (!p || !m || !insideNow || modal) return;
    if (wh?.id === p.d.id) { release('free'); return; } // nút 🐾: thả
    const t = performance.now(); if (t - whAt < WH.cool) return; // đang hồi: không tiếng, không hình
    whAt = t; whLog = whLog.filter((x) => t - x < WH.spamWin); whLog.push(t);
    const d = p.d, sp = KIND[p.kind].sp.id, me3 = new THREE.Vector3(m.x, 1.9, m.z);
    if (!quiet) { whSound('whistle'); floatText(me3, '🎵'); } // quiet: pet chào buổi sáng tự chạy tới, không tiếng huýt
    if (t < whBored || whLog.length >= WH.spamN) { if (t >= whBored) whBored = t + WH.boredMs; floatText(p.pos, '😑'); nearOf(d.id)?.play?.('flop'); whToast(`😑 ${d.name} nghe đủ rồi, đợi chút`); whState(); return; }
    const look = Math.atan2(m.x - p.pos.x, m.z - p.pos.z), sit = (yaw, ms) => { p.pin = { x: p.pos.x, z: p.pos.z, yaw }; setTimeout(() => { if (!wh) p.pin = null; }, ms); };
    if (d.board) { whToast(`🏷️ ${d.name} đang là Pet đợi chủ · cho ăn một lần để nhận lại`); whState(); return; }
    if (d.angry) { sit(look + Math.PI, 3000); nearOf(d.id)?.play?.('flop'); floatText(p.pos, '💢'); whSound('growlLong', sp); whToast(`💢 ${d.name} giận vì lâu không được chăm · cho ăn để làm lành`); whState(); return; }
    const su = sulkOf(d); if (su > Date.now()) { sit(look, 300); setTimeout(() => { p.pin = { x: p.pos.x, z: p.pos.z, yaw: look + Math.PI }; nearOf(d.id)?.play?.('flop'); }, 300); setTimeout(() => { if (!wh) p.pin = null; }, 2600); floatText(p.pos, '💢'); whSound('growl', sp); whToast(`😾 ${d.name} đang dỗi, không thèm nghe · quay lại lúc ${hhmm2(su)}`); whState(); return; }
    if (d.mood === 'urru') { sit(look, 2500); floatText(p.pos, '☁️'); whToast(`☁️ ${d.name} ủ rũ, chỉ ngẩng nhìn bạn · cho ăn hoặc chơi cho bé vui lên`); whState(); return; }
    const dist = Math.hypot(m.x - p.pos.x, m.z - p.pos.z);
    if (dist <= WH.near) { sit(look, 900); nearOf(d.id)?.play?.('tilt'); floatText(p.pos, '❓'); whState(); return; } // đã ở dưới chân
    floatText(p.pos, '❗'); nearOf(d.id)?.lookAt?.(0, 0.2);
    wh = { id: d.id, phase: 'run', fx: p.pos.x, fz: p.pos.z, t0: t, lastMe: { x: m.x, z: m.z }, way: null }; snapPin(p);
    if (dist > WH.warpCall) { const b = behindOf(m, 2); wh.fx = b.x; wh.fz = b.z; floatText(p.pos, '💨'); snapPin(p); } // xa quá: nhảy tới sau lưng chủ 2 m rồi chạy nốt
    whState();
  }
  whBtn.onclick = (e) => { e.stopPropagation(); whistle(); };
  addEventListener('keydown', (e) => { if ((e.key === 'g' || e.key === 'G') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '') && !document.activeElement?.isContentEditable && insideNow && !modal && !host.inGame?.()) whistle(); });
  function behindOf(m, r) { // điểm sau-bên chủ theo hướng đi gần nhất (đứng yên: giữ phía pet đang ở)
    const lm = wh?.lastMe, dx = m.x - (lm?.x ?? m.x), dz = m.z - (lm?.z ?? m.z), l = Math.hypot(dx, dz);
    let ax, az; if (l > 0.02) { ax = -dx / l; az = -dz / l; } else { const p = wh && pets.get(wh.id); const ex = (p?.pos.x ?? m.x + 1) - m.x, ez = (p?.pos.z ?? m.z) - m.z, el2 = Math.hypot(ex, ez) || 1; ax = ex / el2; az = ez / el2; }
    const sx = -az * 0.5, sz = ax * 0.5; return { x: G.x0 + 0.8 > m.x + ax * r + sx ? G.x0 + 0.8 : Math.min(G.x1 - 0.5, m.x + ax * r + sx), z: Math.max(G.z0 + 0.6, Math.min(G.z1 - 0.6, m.z + az * r + sz)) };
  }
  let whFollowedAt = 0;
  const snapPin = (p) => { p.bx = null; p.off.set(0, 0, 0); }; // đổi chỗ đích ngay (không trượt bù như khi nền nhảy cóc)
  function stepWhistle(dt) {
    whState(); if (!wh) return;
    const p = pets.get(wh.id), m = host.getMe?.(); if (!p || !m) { wh = null; return; }
    if (!insideNow) { release('edge'); return; } // chủ ra khỏi vườn: pet dừng ở mép
    if (modal || bath) return; // màn Đồng hành / đang tắm tự giữ pet; xong thì theo tiếp
    if (wh.phase === 'follow' && performance.now() - whFollowedAt > WH.followMs) { release('sleep'); return; } // 10 phút: ngáp, nằm, về d5
    const sp = KIND[p.kind].sp.id, spd = SPEED[sp] || [1, 2], tgt = wh.phase === 'run' ? { x: m.x, z: m.z } : behindOf(m, WH.behind);
    const d0 = Math.hypot(tgt.x - wh.fx, tgt.z - wh.fz);
    if (wh.phase === 'follow' && d0 > WH.warpFollow) { const b = behindOf(m, 2); wh.fx = b.x; wh.fz = b.z; floatText(p.pos, '💨'); snapPin(p); }
    // vòng tránh hồ (loài bơi được thì đi thẳng); điểm vòng tính lại khi đích đổi xa
    if (!wh.way || Math.hypot(wh.way.tx - tgt.x, wh.way.tz - tgt.z) > 1.5) { const pts = detour(wh.fx, wh.fz, tgt.x, tgt.z, !!SWIM_K[sp]); wh.way = { tx: tgt.x, tz: tgt.z, pts }; }
    const aim = wh.way.pts.length && Math.hypot(wh.way.pts[0][0] - wh.fx, wh.way.pts[0][1] - wh.fz) > 0.4 ? { x: wh.way.pts[0][0], z: wh.way.pts[0][1] } : (wh.way.pts.length && wh.way.pts.shift(), tgt);
    const da = Math.hypot(aim.x - wh.fx, aim.z - wh.fz), stopAt = wh.phase === 'run' ? WH.arrive : 0.35;
    const v = (wh.phase === 'run' || d0 > WH.runAt ? spd[1] : spd[0]) * (wh.phase === 'follow' && d0 < 1.0 ? 0 : 1);
    if (da > (aim === tgt ? stopAt : 0.05) && v > 0) { const k = Math.min(1, (v * dt) / da); wh.fx += (aim.x - wh.fx) * k; wh.fz += (aim.z - wh.fz) * k; }
    const yaw = Math.atan2((aim === tgt && da < stopAt + 0.1 ? m.x : aim.x) - wh.fx, (aim === tgt && da < stopAt + 0.1 ? m.z : aim.z) - wh.fz);
    p.pin = { x: wh.fx, z: wh.fz, yaw };
    wh.lastMe = { x: m.x, z: m.z };
    if (wh.phase === 'run' && Math.hypot(m.x - wh.fx, m.z - wh.fz) <= WH.arrive + 0.15) { // tới chân chủ: chào theo loài + 💕, rồi đi theo
      wh.phase = 'follow'; whFollowedAt = performance.now(); nearOf(wh.id)?.play?.(GREET[sp] || 'bounce'); floatText(p.pos, '💕');
    }
  }
  function startBath(id, emb) { // emb: gọi từ màn Đồng hành (VP-5): không đi bộ / không toast / không rời màn, màn tự lướt camera tới hồ
    const p = petX(id); if (!p || !p.d.mine || bath) return null;
    const B = G.ponds[1], sp = KINDX[p.kind].sp.id;
    bath = { id, t0: performance.now(), inAt: null, sent: false, ang: 0, cat: sp === 'cat' };
    actionHits.push(bathHit); bathHit.visible = true;
    if (emb) return { x: B.x, z: B.z };
    const m = host.getMe?.(); if (m && inside(m.x, m.z) && !G.pondAt(m.x, m.z)) host.walkTo?.(B.x - B.rx - 1.1, B.z + 0.6, Math.PI / 2); // chủ đang trong vườn: ra đứng bờ tây (muốn bơi cùng thì tự bước xuống hồ); ở ngoài thì chỉ camera tới
    setTimeout(() => host.focusOn(new THREE.Vector3(B.x, 0, B.z), 2.2), 450); // sau khi màn Đồng hành trả camera
    toast(bath.cat ? `🛁 ${p.d.name} ra mép hồ tắm (mèo không xuống nước) · bấm mặt hồ để té nước` : `🛁 Dắt ${p.d.name} ra hồ tắm · bấm mặt hồ để té nước`);
    return { x: B.x, z: B.z };
  }
  function stepBath(dt) {
    if (!bath) return;
    const p = petX(bath.id), B = G.ponds[1], el2 = performance.now() - bath.t0;
    if (!p) { bath = null; return; }
    if (bath.cat) p.pin = { x: B.x - B.rx - 0.35, z: B.z - 0.3, yaw: Math.PI / 2 }; // mèo: đứng mép tây, quay vào hồ
    else { bath.ang += dt * 0.55; p.pin = { x: B.x + Math.cos(bath.ang) * 1.0, z: B.z + Math.sin(bath.ang) * 0.8, yaw: Math.atan2(-Math.sin(bath.ang), Math.cos(bath.ang)) }; }
    const at = Math.hypot(p.pos.x - p.pin.x, p.pos.z - p.pin.z) < 0.6;
    if (at && bath.inAt == null) bath.inAt = performance.now();
    if (at && (bath.tick = (bath.tick || 0) + dt) > 3) { bath.tick = 0; nearOf(bath.id)?.play?.(bath.cat ? 'lick' : SPLASH[KINDX[p.kind].sp.id] || 'bounce'); if (bath.cat) floatText(p.pos, 'brr…'); } // mèo nhúng chân, rùng mình
    if (!bath.sent && bath.inAt != null && performance.now() - bath.inAt >= BATH_MIN) {
      bath.sent = true; store.act(p.d.id, { t: 'bath', durMs: Math.round(performance.now() - bath.inAt) });
      p.d.sach = Math.min(100, (p.d.sach || 0) + 20); // lạc quan như Worker (R.bath.sach); lần đọc vườn kế (đã gửi lô trước) thay bằng số thật
      floatText(p.pos, '💕💦'); const m = host.getMe?.(); if (m) floatText(new THREE.Vector3(m.x, 1.6, m.z), '💕');
      setTimeout(() => toast(`✨ ${p.d.name} sạch thơm (tối đa 2 lần có thưởng mỗi ngày)`), 600);
    }
    if (el2 > BATH_MS + 6000 || (bath.sent && performance.now() - bath.inAt > BATH_MS)) endBath();
  }
  function endBath() {
    const p = bath && petX(bath.id); if (p) { p.pin = null; nearOf(bath.id)?.play?.('bounce'); }
    bath = null; bathHit.visible = false; const k = actionHits.indexOf(bathHit); if (k >= 0) actionHits.splice(k, 1);
  }
  // Luật 24 giờ: pet mới nhận chưa được chăm lần nào. Nói rõ việc làm được NGAY (pet mới nhận còn no 100, nút Cho ăn mờ tới khi
  // No < 99,5, khoảng 15 phút tính; phân có sau ~8 giờ tính) và hạn chót theo giờ đồng hồ (firstDue từ Worker; Worker cũ chỉ có số giờ).
  // act: 'feed' | 'clean' | 'wait' (đổi act thì toast lại).
  function firstTodo(p) {
    if (p?.firstCareLeft == null) return null;
    const left = Math.max(1, Math.round(p.firstCareLeft)), due = p.firstDue ? (/^hết/.test(dueTxt(p.firstDue)) ? `trước khi ${dueTxt(p.firstDue)}` : `trước ${dueTxt(p.firstDue)}`) : `trong ${left} giờ tính nữa`, n = p.name;
    const act = p.no < 99.5 ? 'feed' : p.poop > 0 ? 'clean' : 'wait';
    // lúc cho ăn được: feedAt (giờ thực, Worker tính theo giờ tính + tốc độ của loài; cuối tuần No không giảm); Worker cũ: ước theo No −2 / giờ tính
    const soon = p.feedAt ? (p.feedAt - serverNow() < 36e5 ? `khoảng ${Math.max(1, Math.ceil((p.feedAt - serverNow()) / 6e4))} phút nữa` : `từ ${dueTxt(p.feedAt, false)}`) : `khoảng ${Math.max(1, Math.ceil(((p.no - 99.5) / 2) * 60))} phút giờ tính nữa`;
    const what = { feed: `bấm 🍖 Cho ăn`, clean: `bấm từng đống 💩 ngoài sân để dọn`, wait: `bé đang no, ${soon} cho ăn được` }[act];
    return { act, line: `⏳ Chăm ${n} lần đầu ${due}: ${what}. Quá hạn thì bé thành Pet đợi chủ.`,
      toast: act === 'wait' ? `⏳ ${n} mới về nhà: ${soon} bé đói, nhớ cho ăn ${due}` : `⏳ ${act === 'feed' ? `Cho ${n} ăn` : `Dọn phân cho ${n}`} đi nhé (${due}), không thì ${n} thành Pet đợi chủ` };
  }
  const dueTxt = (ms, end = true) => { // "14:30 hôm nay" / "09:00 ngày mai" / "09:00 thứ Năm 29/10" (giờ máy, team ở VN); đúng 00:00 thì "hết hôm nay" / "hết thứ Tư 28/10" (khỏi hiểu nhầm sang ngày sau)
    const mid = end && !(ms % 6e4) && new Date(ms).getHours() === 0 && new Date(ms).getMinutes() === 0, d = new Date(mid ? ms - 1 : ms), now = new Date(serverNow());
    const p2 = (x) => String(x).padStart(2, '0'), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), dd = Math.round((day(d) - day(now)) / 864e5);
    const when = dd === 0 ? 'hôm nay' : dd === 1 ? 'ngày mai' : `${['Chủ nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy'][d.getDay()]} ${p2(d.getDate())}/${p2(d.getMonth() + 1)}`;
    return mid ? `hết ${when}` : `${p2(d.getHours())}:${p2(d.getMinutes())} ${when}`;
  };
  function notifyMine(mp) { // pet mình: ai đã giúp hôm nay (một lần mỗi ngày / người giúp), giận dỗi / sắp lên bảng (một lần mỗi phiên)
    if (!mp) return;
    if (mp.helped?.length) {
      let seen = {}; const day = new Date(data.now).toDateString(), key = `${mp.id}:${day}`;
      try { seen = JSON.parse(localStorage.getItem('pet-seen-help') || '{}'); } catch { /* chế độ riêng tư */ }
      if (seen[key] !== mp.helped.join()) { seen[key] = mp.helped.join(); try { localStorage.setItem('pet-seen-help', JSON.stringify(Object.fromEntries(Object.entries(seen).slice(-20)))); } catch { /* riêng tư */ } toast(`💛 ${mp.helped.join(', ')} đã giúp chăm ${mp.name}`); }
    }
    const fc = firstTodo(mp); // luật 24 giờ: nhắc một lần mỗi phiên, và nhắc lại khi việc làm được đổi (bé vừa đói / vừa có phân)
    if (fc && !lastNotice.has(`${mp.id}:first:${fc.act}`)) { lastNotice.add(`${mp.id}:first:${fc.act}`); toast(fc.toast); }
    if (mp.board && !lastNotice.has(`${mp.id}:board`)) { lastNotice.add(`${mp.id}:board`); toast(`🏷️ ${mp.name} thành Pet đợi chủ (Bảng vườn) · cho ăn để đón về`); } // (6)
    const key = `${mp.id}:${mp.k >= 4 ? 4 : mp.k >= 3 ? 3 : 0}`;
    if (!mp.angry || lastNotice.has(key)) return;
    lastNotice.add(key);
    toast(mp.warn ? `⚠️ Ngày mai ${mp.name} sẽ lên bảng tìm chủ mới` : `😾 ${mp.name} đang giận dỗi, ghé thăm nhé`);
  }
  store.onActed = (r) => {
    cleanPet(r.pet); cleanPet(r.own);
    if (r.pet && (r.results || []).some((x) => x.t === 'stroke')) clearSheen(r.pet.id); // Worker đã xét lượt chải: Lông mượt theo `stroke` của Worker (bị từ chối thì không còn 100 giả)
    if (data && r.pet) { const i = data.pets.findIndex((x) => x.id === r.pet.id); if (i >= 0) data.pets[i] = r.pet; }
    if (data && r.me) data.me = r.me;
    if (data && r.own) { const i = data.pets.findIndex((x) => x.id === r.own.id); if (i >= 0) data.pets[i] = r.own; }
    const gain = (r.results || []).reduce((a, x) => a + (x.coin || 0), 0);
    if (gain && r.pet && !r.pet.mine) toast(`+${gain} ${CURRENCY.icon} · tích đức 🧹`);
    else if (r.pet?.mine) { const cc = (r.results || []).reduce((a, x) => a + (x.cc || 0), 0); if (cc) toast(`+${cc} ${CURRENCY.icon} · dọn phân 🧹`); } // Công Đức dọn lẻ pet mình (1 / 4 cục)
    for (const g of r.gifts || []) if (g.email === data?.me?.email) toast(`🎉 ${myPet()?.name || 'Bé'} lên cấp ${g.level}! +${g.amount} ${CURRENCY.icon}`);
    if (r.streak && r.me?.streak) toast(`🔥 Chuỗi ${r.me.streak} ngày! +${r.streak.bonus} ${CURRENCY.icon}`);
    if (data) apply(data);
  };

  // ---------- Giao diện ----------
  const chip = el('div', 'pg-chip'); chip.hidden = true; chip.title = 'Vườn Pet';
  chip.onclick = (e) => { if (e.target.closest?.('[data-rest]')) { statues?.focus(me()?.name); return; } openWallet(); }; // chip 🧹 tạm gác: camera lướt tới tượng
  const card = el('div', 'pg-me'); card.hidden = true; let cardMin = false; try { cardMin = localStorage.getItem('pet-card-min') === '1'; } catch {} // VP-7: thu gọn thẻ pet thành dải 44 px
  rightCol.prepend(chip); rightCol.append(card);
  let toastEl = null, toastT = 0;
  function toast(msg) { toastEl?.remove(); toastEl = el('div', 'pg-toast', esc(msg)); document.body.appendChild(toastEl); clearTimeout(toastT); toastT = setTimeout(() => toastEl?.remove(), 3200); }
  function renderChip() {
    const m = me(); if (!m) { chip.hidden = true; return; }
    const rest = myRest();
    const needy = insideNow && (data?.pets || []).some((pd) => !pd.mine && !pd.board && (pd.no < 99.5 || pd.poop >= 2)); // chip lượt giúp: chỉ khi trong vườn và có bé khác cần giúp
    // bỏ số 🪷 ví và 🔥 chuỗi khỏi chip (🪷 xem ở nút "🪷 Công Đức" cột phải, src/quest/dock.js; 🔥 vẫn ở thẻ pet). Chip chỉ còn 🤝 lượt giúp (trong vườn) / 🧹 tạm gác xẻng.
    chip.hidden = !needy && !rest; chip.innerHTML = `${needy ? `<span class="help${m.left.help > 0 ? '' : ' out'}" title="Lượt giúp hôm nay · làm mới 00:00">🤝 ${m.left.help}/${HELP_OWNERS}</span>` : ''}${rest ? `<span data-rest title="Bấm để xem tượng vàng">🧹 Tạm gác xẻng · tới ${restShort(rest.until)}</span>` : ''}`; // chip dưới topbar (QA VĐ-1, thiết kế): không đè nút Toàn cảnh; 🤝 bên trái 🪷
  }
  const bar = (label, v, cls = '', text = null) => `<div>${label} <span style="float:right">${text ?? Math.round(v)}</span></div><div class="pg-bar ${v < 15 ? 'low' : ''} ${cls}"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></div>`;
  function renderMe() {
    const p = myPet();
    card.hidden = !p || !insideNow;
    if (!p) return;
    const sp = KIND[KIND_OF_BREED[p.breed]]?.sp, fc = firstTodo(p);
    card.classList.toggle('min', cardMin);
    if (cardMin) { card.innerHTML = `<button class="pg-fold" data-a="fold" title="Mở rộng thẻ pet">‹</button><span class="ico" title="${esc(p.name)}">${sp?.icon || '🐾'}</span>`; return; }
    card.innerHTML = `<button class="pg-fold" data-a="fold" title="Thu gọn">›</button><div><b>${sp?.icon || '🐾'} ${esc(p.name)}</b> <span style="color:#64748b">· ${esc(breedName(p))} · Cấp ${p.level}</span>${aura?.chip(p) || ''}</div>`
      + (greet?.id === p.id ? `<div class="pg-greet">${esc(p.name)} nhớ bạn 💕${greet.hungry && p.no < 99.5 ? ' · hôm nay chưa ăn' : ''}${greet.hungry && p.no < 99.5 ? '<button data-a="feed">🍖 Cho ăn ngay</button>' : ''}<button class="pg-gx" data-a="greetx" title="Đóng">×</button></div>` : '')
      + (fc ? `<div style="color:#b45309;font-size:12px;font-weight:600;margin:2px 0 4px">${esc(fc.line)}</div>` : '')
      + bar('⭐ XP', (p.xp / p.xpNeed) * 100, 'xp', `${p.xp}/${p.xpNeed}`) + bar('🍖 No', p.no) + bar('🧼 Sạch', p.sach) + bar('✨ Lông mượt', sheenOf(p, serverNow()), 'sh') + bar('🎾 Vui', p.vui) + bar('💞 Thân', p.than)
      + `<div class="pg-act"><button data-a="feed" ${p.no >= 99.5 ? 'disabled' : ''}>🍖 ${p.no >= 99.5 ? 'Đã no' : 'Cho ăn'}</button></div>`
      + (p.poop ? `<div><button class="pg-lnk" data-a="poop">💩 ${p.poop} cục của ${esc(p.name)}</button></div>` : '')
      + `<div class="pg-act"><button data-a="play">🐾 Chơi cùng ${esc(p.name)}</button></div>`
      + `<div><button class="pg-lnk" data-a="home">🏠 Về chuồng</button><button class="pg-lnk" data-a="rename">✏️ Đổi tên</button><button class="pg-lnk" data-a="swap">🔄 Đổi pet</button></div>`
      + `<div style="color:#64748b;font-size:12px">${me()?.streak ? `🔥 Chuỗi ${me().streak} ngày${me().freeze ? ` · ❄️ ${me().freeze}` : ''} · ` : ''}Mỗi ngày cho ăn + dọn phân để giữ chuỗi. Bấm từng đống 💩 ngoài sân để dọn (ai cũng dọn được).</div>`;
  }
  card.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    if (b.dataset.a === 'fold') { cardMin = !cardMin; try { localStorage.setItem('pet-card-min', cardMin ? '1' : '0'); } catch {} renderMe(); return; }
    if (b.dataset.a === 'greetx') { greet = null; renderMe(); return; }
    if (b.dataset.a === 'feed') { feed(); if (greet) { greet = null; renderMe(); } }
    else if (b.dataset.a === 'play') { const p = myPet(); if (p) companion.enter(p.id); }
    else if (b.dataset.a === 'home') goHome();
    else if (b.dataset.a === 'rename') openRename();
    else if (b.dataset.a === 'swap') openSwap();
    else if (b.dataset.a === 'poop') { const p = myPet(), q = p && poops.filter((o) => o.p.d.id === p.id).sort((a, c) => Math.hypot(a.x - petPos(p.plot).x, a.z - petPos(p.plot).z) - Math.hypot(c.x - petPos(p.plot).x, c.z - petPos(p.plot).z))[0]; if (q) { host.focusOn(new THREE.Vector3(q.x, 0, q.z), 2.6); toast('Bấm vào từng đống 💩 để dọn'); } }
  });
  let panel = null, helpId = null; // helpId: pet đang mở thẻ giúp (vẽ lại số cục sau khi dọn)
  const closePanel = () => { helpId = null; panel?.remove(); panel = null; setPreview(null); state = 'closed'; };
  function showInfo(n) {
    const d = plots[n - 1].data; if (!d) return;
    if (d.mine) return toast(`${d.name} · ${breedName(d)} · của bạn · Cấp ${d.level}`);
    openHelp(d);
  }
  // Bấm trúng ô chuồng nhưng con trỏ nằm trên pet (pet đứng trong chuồng, hộp bấm của ô bao cả pet): vào màn Đồng hành.
  const ptr = { x: 0, y: 0 }, petRay = new THREE.Raycaster(), petNdc = new THREE.Vector2();
  host.controls.domElement.addEventListener('pointerdown', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; });
  function petUnderPointer() {
    const rc = host.controls.domElement.getBoundingClientRect(), hits = [...pets.values()].map((p) => p.hit).filter(Boolean);
    petNdc.set(((ptr.x - rc.left) / rc.width) * 2 - 1, -((ptr.y - rc.top) / rc.height) * 2 + 1); petRay.setFromCamera(petNdc, camera);
    const h = petRay.intersectObjects(hits, false)[0];
    return h ? [...pets.entries()].find(([, p]) => p.hit === h.object)?.[0] : null;
  }
  function clickPlot(n) {
    const pid = plots[n - 1].data && petUnderPointer(); if (pid) return clickPet(pid);
    const d = plots[n - 1].data;
    if (d) return showInfo(n);
    if (!data) return toast(store.on ? 'Đang tải vườn…' : ERR.off);
    if (myPet()) return toast('Chuồng này còn trống');
    openAdopt();
  }
  // Pet xem trước trên bục: dựng lại khi đổi kiểu (hình học dùng chung nên rẻ), chỉ giữ 1 con.
  let preview = null, previewKind = null;
  function setPreview(kind) {
    if (previewKind === kind) return;
    if (preview) { root.remove(preview.root); preview.dispose?.(); preview = null; }
    previewKind = kind;
    if (!kind) return;
    preview = createCat({ style: kind, lod: 'full' });
    preview.root.position.set(PODIUM.x, 0.16, PODIUM.z); preview.root.rotation.y = Math.PI / 4; preview.root.scale.setScalar(1.35);
    root.add(preview.root);
  }
  function openAdopt(mode = 'adopt') {
    if (!store.on) return toast(ERR.off);
    if (!data) { refresh(true).then(() => data && openAdopt(mode)); return toast('Đang tải vườn…'); }
    if (mode === 'adopt' && myPet()) return toast('Bạn đang nuôi một bé rồi');
    if (data.me && !data.me.member) return toast(ERR.member);
    if (mode === 'adopt' && (data.pets || []).length >= PLOTS) return openBoard(); // vườn đầy: bảng Đợi chủ mới + hàng chờ
    closePanel(); state = mode;
    const sel = { sp: null, kind: null };
    panel = el('div', 'pg-card'); document.body.appendChild(panel);
    host.focusOn(new THREE.Vector3(PODIUM.x + 1.5, 0, PODIUM.z - 1.5), 3.2); // lệch về bên phải màn hình: bục pet nằm bên trái, bảng chọn bên phải
    const stop = (e) => e.stopPropagation(); // phím trong ô nhập không được lọt xuống phím tắt zoom / đi lại của app
    const draw = () => {
      if (!sel.sp) {
        panel.innerHTML = `<button class="x" title="Đóng">×</button><h3>Chọn loài của bạn</h3><div class="sub">Mỗi người nuôi một bé. Chọn loài, rồi chọn kiểu.</div><div class="pg-row">${SPECIES.map((s) => `<button class="pg-sp" data-sp="${s.id}"><b>${s.icon}</b>${s.name}</button>`).join('')}</div>`;
      } else if (!sel.kind) {
        const s = sel.sp;
        panel.innerHTML = `<button class="x" title="Đóng">×</button><h3>${s.icon} ${s.name}: chọn kiểu</h3><div class="sub">Rê chuột để xem bé đứng trên bục.</div><div class="pg-row">${s.kinds.map((k, i) => `<button class="pg-k" data-k="${k}"><b>${TYPE[i][0]} ${TYPE[i][1]}</b> <i>${esc(KIND[k].name)}</i><small>${esc(s.lines[i])}</small></button>`).join('')}</div><button class="pg-back" data-back>← Loài khác</button>`;
      } else {
        const k = KIND[sel.kind];
        panel.innerHTML = `<button class="x" title="Đóng">×</button><h3>${k.sp.icon} ${esc(k.name)} cần một cái tên</h3><div class="sub">${TYPE[k.i][0]} ${TYPE[k.i][1]} · ${esc(k.sp.lines[k.i])}</div><input maxlength="20" placeholder="Tên bé (tối đa 20 ký tự)" autocomplete="off"><div class="pg-err"></div><button class="pg-back" data-back>← Kiểu khác</button><button class="pg-go">${mode === 'swap' ? '🔄 Đổi sang bé này' : '💛 Nhận nuôi'}</button>`;
        const inp = panel.querySelector('input'); inp.addEventListener('keydown', stop); inp.addEventListener('keyup', stop); inp.focus();
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      }
    };
    async function go() {
      const name = panel.querySelector('input').value.replace(/\s+/g, ' ').trim(), btn = panel.querySelector('.pg-go'), err = panel.querySelector('.pg-err');
      if (!name || [...name].length > 20) { err.textContent = ERR.name; return; }
      btn.disabled = true; err.textContent = '';
      try {
        const r = await (mode === 'swap' ? store.swap({ species: sel.sp.id, breed: KIND[sel.kind].breed, name }) : store.adopt({ species: sel.sp.id, breed: KIND[sel.kind].breed, name }));
        closePanel(); await refresh(true);
        const mp = myPet(); toast(`${name} đã về ô số ${r.plot ?? mp?.plot ?? ''} 🎉`);
        if (mp) { goHome(true); maybeGuide(); }
      } catch (e) { if (e.code === 'full') { closePanel(); await refresh(true); return openBoard(true); } btn.disabled = false; err.textContent = ERR[e.code] || 'Chưa nhận nuôi được, thử lại nhé'; if (e.code === 'full' || e.code === 'has-pet' || e.code === 'wait') refresh(true); }
    }
    panel.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('.x')) return closePanel();
      const sp = t.closest('[data-sp]'); if (sp) { sel.sp = SPECIES.find((s) => s.id === sp.dataset.sp); draw(); return; }
      const k = t.closest('[data-k]'); if (k) { sel.kind = k.dataset.k; setPreview(sel.kind); draw(); return; }
      if (t.closest('[data-back]')) { if (sel.kind) { sel.kind = null; setPreview(null); } else sel.sp = null; draw(); return; }
      if (t.closest('.pg-go')) go();
    });
    panel.addEventListener('pointerover', (e) => { const k = e.target.closest?.('[data-k]'); if (k && !sel.kind) setPreview(k.dataset.k); });
    draw();
  }
  // ---------- Chuồng của mình dễ nhận ra + hướng dẫn lần đầu ----------
  let hintObj = null;
  function goHome(first = false) { // camera bay tới chuồng + pet của mình, chuồng nhấp nháy 6 s, bong bóng "Chuồng của bạn ở đây" 8 s
    const mp = myPet(); if (!mp) return;
    host.focusOn(petPos(mp.plot), first ? 2.8 : 2.4);
    pulseUntil = performance.now() + 6000;
    if (hintObj) { root.remove(hintObj); hintObj.element.remove(); }
    const e = el('div', '', '<span class="pg-hint">👇 Chuồng của bạn ở đây</span>'); hintObj = new CSS2DObject(e); hintObj.center.set(0.5, 1); hintObj.position.copy(local(mp.plot, 0, 1.9, 0.2)); root.add(hintObj); // "nhãn bay tùm lum": animation nhún đặt trên phần tử gốc ghi đè transform định vị của CSS2DRenderer → bọc span con
    const mine = hintObj; setTimeout(() => { if (hintObj === mine) { root.remove(mine); e.remove(); hintObj = null; } }, 8000);
  }
  function maybeGuide() { // 3 dòng hướng dẫn, chỉ lần đầu (localStorage)
    try { if (localStorage.getItem('pet-guide') === '1') return; } catch { /* riêng tư: vẫn hiện */ }
    if (panel) return;
    mount(`<h3>🐾 Cách chăm bé</h3><div class="pg-gd"><p>🍖 <b>Cho ăn</b> mỗi ngày: bấm nút Cho ăn (hoặc bát ăn trong chuồng).</p><p>💩 <b>Dọn phân</b>: bấm vào từng đống trong chuồng, chuồng dơ thì bé buồn.</p><p>🪰 Ruồi bay quanh là chuồng bẩn rồi. Cho ăn + dọn mỗi ngày để giữ 🔥 chuỗi và nhận ${CURRENCY.icon} ${CURRENCY.name}.</p></div><button class="pg-go">Đã hiểu</button>`);
    panel.addEventListener('click', (e) => { if (e.target.closest('.pg-go')) { try { localStorage.setItem('pet-guide', '1'); } catch { /* riêng tư */ } closePanel(); } });
  }

  // ---------- Ví, bảng Đợi chủ mới, hàng chờ, đổi tên, đổi pet (chặng c) ----------
  const mount = (html) => { if (sw?.cq.length) sw.cancel(true); closePanel(); panel = el('div', 'pg-card', `<button class="x" title="Đóng">×</button>${html}`); document.body.appendChild(panel); panel.addEventListener('click', (e) => { if (e.target.closest('.x')) closePanel(); }); return panel; };
  const serverNow = () => (data?.now || Date.now()) + (Date.now() - fetchedAt);
  // Bảng ít mở (ví, bảng vườn, Lao công, Pet đợi chủ, đổi tên, đổi pet): src/pet/panels.js nạp lười lần đầu mở (gọt chunk garden).
  // Ngữ cảnh dựng lúc gọi (SP_OF, gardenNums… khai báo phía dưới); data / panel / modal là getter vì được gán lại.
  let panels = null;
  const panelCtx = () => ({ get data() { return data; }, get panel() { return panel; }, get modal() { return modal; }, mount, closePanel, store, toast, ERR, CURRENCY, PLOTS, num, esc, me, myPet, breedName, SP_OF, gardenNums, serverNow, refresh, feed, openAdopt, petPos, host });
  const lazyPanel = (k) => (...a) => (panels ||= import('./panels.js').then((m) => m.makePanels(panelCtx())).catch((e) => { panels = null; throw e; }))
    .then((p) => p[k](...a)).catch((e) => { console.warn('Không nạp được bảng vườn', e); toast(ERR.net); });
  const openWallet = lazyPanel('openWallet'), openGarden = lazyPanel('openGarden'), openBoard = lazyPanel('openBoard'), openRename = lazyPanel('openRename'), openSwap = lazyPanel('openSwap');
  // Giúp chăm pet người khác (chặng d): cho ăn giùm khi bé chưa no, tối đa 2 chủ khác nhau mỗi người mỗi ngày (Worker kiểm); dọn phân thì ai cũng bấm thẳng vào đống.
  const helpedOwners = new Set(); // chủ mình đã giúp trong phiên này: giúp tiếp chính chủ đó không tốn thêm lượt
  // Cổng lượt giúp (pet-zone d7): hết lượt (left.help = 0) và chưa giúp chủ đó hôm nay thì không chơi / chải / giúp pet người khác.
  // "Đã giúp chủ đó hôm nay" lấy từ dữ liệu đã tải: pd.helped (tên người giúp hôm nay, Worker trả cho mọi pet) hoặc phiên này; không gọi thêm.
  const helpedToday = (pd) => helpedOwners.has(pd.ownerName) || (pd.helped || []).includes(me()?.name);
  const canHelp = (pd) => { const m = me(); return !m || pd.mine || m.left.help > 0 || helpedToday(pd); }; // chưa tải người chơi: không chặn (Worker vẫn kiểm)
  let blockToastAt = -1e9;
  function blockedOther(pd) {
    if (!pd || canHelp(pd)) return false;
    floatText(pets.get(pd.id)?.pos || petPos(pd.plot), '👋'); nearOf(pd.id)?.lookAt?.(0, 0.2);
    if (performance.now() - blockToastAt > 60_000) { blockToastAt = performance.now(); toast('🤝 Hôm nay bạn đã giúp đủ 2 bé rồi, mai giúp tiếp nhé'); }
    return true;
  }
  // Thẻ rê chuột lên pet (d7): một dòng bám pet, pet người khác kèm việc giúp được (🍖 / 💩) và số lượt còn.
  const hovTag = new CSS2DObject(el('div', 'pg-hov')); hovTag.visible = false; hovTag.center.set(0.5, 1); root.add(hovTag);
  let hovPlot = null; // pet trong chuồng: thẻ rê chuột thay chỗ nhãn ô trên mái (cùng tên + chủ), rời chuột thì nhãn hiện lại
  const hovPlace = (p) => { const home = p.home && p.pos.distanceTo(p.home) < 0.8, pl = home ? plots[p.d.plot - 1] : null;
    if (pl !== hovPlot) { if (hovPlot) hovPlot.obj.visible = lastShow !== false; hovPlot = pl; if (pl) pl.obj.visible = false; }
    if (pl) hovTag.position.copy(pl.obj.position); else hovTag.position.set(p.pos.x, 1.0, p.pos.z); };
  let hovId = null, hovPinT = 0;
  const hovRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.9, depthWrite: false })); hovRing.visible = false; root.add(hovRing); // viền sáng dưới pet đang rê (VP-3)
  // Bấm pet: của mình vào Đồng hành; của người khác mở thẻ giúp chăm (có nút 🐾 Chơi cùng), vẫn qua cổng lượt giúp. VP-3
  function clickPet(id) {
    const d = pets.get(id)?.d; if (!d) return;
    if (d.mine) return companion.enter(id);
    if (blockedOther(d)) return;
    openHelp(d);
  }
  function hoverPet(id) {
    hovId = id; const pd = id && pets.get(id)?.d;
    const hp = id && pets.get(id); // rê trúng: pet đứng yên ~2 s (pin tại chỗ, không đè pin của huýt sáo / tắm) + viền sáng; rê lại thì tính 2 s mới
    clearTimeout(hovPinT); hovRing.visible = !!hp; if (hp) { hovRing.position.set(hp.pos.x, 0.1, hp.pos.z); if (!hp.pin || hp.pin.hov) { hp.pin = { x: hp.pos.x, z: hp.pos.z, yaw: hp.yaw, hov: 1 }; hovPinT = setTimeout(() => { if (hp.pin?.hov) hp.pin = null; hovRing.visible = false; host.dirty?.(); }, 2000); } }
    host.dirty?.();
    if (!pd && hovPlot) { hovPlot.obj.visible = lastShow !== false; hovPlot = null; }
    hovTag.visible = !!pd; hovTag.element.style.display = pd ? '' : 'none';
    const p = id && pets.get(id); if (p?.hit) p.hit.userData.cursor = pd && !canHelp(pd) ? 'default' : '';
    if (!pd) return;
    const m = me(), sp = SP_OF(pd), ok = canHelp(pd);
    const need = ok && !pd.mine && !pd.board ? `${pd.no < 99.5 ? ' 🍖' : ''}${pd.poop >= 2 ? ' 💩' : ''}` : '';
    const sub = pd.mine || !m ? '' : m.left.help > 0 ? `còn ${m.left.help}/${HELP_OWNERS} lượt giúp` : helpedToday(pd) ? 'đã giúp chủ này hôm nay' : 'hết lượt hôm nay';
    hovTag.element.innerHTML = `${pd.mine ? '🐾' : sp?.icon || '🐾'} ${esc(pd.name)} · ${pd.mine ? 'của bạn' : `của ${esc(pd.ownerName)}`}${need}${aura?.chip(pd) || ''}${sub ? `<small>${sub}</small>` : ''}`;
    if (p) hovPlace(p);
  }
  function openHelp(d) {
    const hp = pets.get(d.id); if (hp) hp.holdUntil = performance.now() + 15000; // mở thẻ giúp chăm: bé chạy về chuồng trong ≤ 3 s, ở đó tới khi đóng thẻ + vài giây
    const m = me(), left = m ? m.left.help : 0, ok = canHelp(d), can = () => ok, sp = SP_OF(d);
    mount(`<h3 title="${esc(d.fullName || d.name)}">${sp?.icon || '🐾'} ${esc(d.name)}</h3><div class="sub">${esc(breedName(d))} · của ${esc(d.ownerName)} · Cấp ${d.level}${d.board ? ' · 🏷️ đợi chủ' : ''}</div>`
      + bar('🍖 No', d.no) + bar('🧼 Sạch', d.sach) + bar('✨ Lông mượt', sheenOf(d, serverNow()), 'sh') + bar('🎾 Vui', d.vui)
      + `<div class="pg-act"><button data-h="feed" ${d.no < 99.5 && ok && !d.board ? '' : 'disabled'} ${ok ? '' : `title="${OUT_TIP}"`}>🍖 Cho ăn giùm</button></div>`
      + (d.poop ? `<div class="sub">💩 ${d.poop} cục · bấm cục để dọn</div>` : '')
      + `<div class="pg-act"><button data-h="play" ${ok ? '' : `disabled title="${OUT_TIP}"`}>🐾 Chơi cùng</button></div>`
      + `<div class="faint">${!ok ? `🤝 ${OUT_TIP}` : `🤝 Còn ${left}/${HELP_OWNERS} lượt giúp hôm nay${helpedToday(d) ? ' (chủ này: không tốn thêm)' : ''}`}</div>`);
    panel.classList.add('pg-help'); rightCol.appendChild(panel); // VP-10: thẻ giúp thay thẻ pet mình ở cột phải, cùng cỡ 236 px
    if (!ok) panel.querySelectorAll('.pg-act button').forEach((b) => { b.disabled = false; b.classList.add('off'); b.dataset.off = '1'; }); // xám nhưng bấm được để hiện lời nhắn
    helpId = d.id; const pn = panel; // mount đã reset helpId nên gán sau
    pn.addEventListener('click', (e) => {
      const b = e.target.closest('[data-h]'); if (!b || b.disabled) return;
      if (b.dataset.off) { toast(`🤝 ${OUT_TIP}`); return; }
      if (b.dataset.h === 'play') { closePanel(); companion.enter(d.id); return; }
      if (!helpedToday(d)) { helpedOwners.add(d.ownerName); if (m) m.left.help = Math.max(0, m.left.help - 1); }
      d.no = 100; store.act(d.id, { t: 'feed' });
      floatText(petPos(d.plot), 'Cảm ơn bạn! 💕');
      const lft = m ? m.left.help : 0;
      closePanel(); toast(`💛 Đã cho ${d.name} ăn giùm · ${lft > 0 ? `còn ${lft}/${HELP_OWNERS} lượt` : 'hết lượt hôm nay, cảm ơn bạn!'}`); renderChip();
    });
  }
  // ---------- Bảng vườn: mặt bảng 3D (hướng dẫn khu từ 06/11) + thẻ 2 tab Vườn hôm nay / Pet đợi chủ (Lao công ở cửa sổ 🏆) ----------
  const gardenNums = () => { const ps = data?.pets || []; return { free: Math.max(0, PLOTS - ps.length), waiting: ps.filter((x) => x.board).length, poop: ps.reduce((a, x) => a + (x.poop || 0), 0), cared: data?.caredToday ?? 0 }; };
  let bvKey = '';
  // Mặt bảng (06/11, chủ sản phẩm "bảng dựng sẵn thì kiểu bảng hướng dẫn zone đó có gì"): "🐾 VƯỜN PET có gì" + số "Pet đợi chủ" thật; bảng Lao công dời vào cửa sổ 🏆 Xếp hạng.
  // Chỉ vẽ lại khi số Pet đợi chủ đổi (hoặc lần tải vườn đầu).
  const GUIDE = [['🐾', 'Nhận nuôi pet, cho ăn, chải lông, chơi cùng'], ['🧹', 'Dọn phân nhận 🪷 Công Đức'], ['🍳', 'Ẩm thực: nấu món cho pet'], ['⛩', 'Cổng góc vườn lên Thiên Cảnh Đài']];
  function drawBoard() {
    const n = gardenNums(), key = data ? `w${n.waiting}` : store.on ? 'wait' : 'off'; if (key === bvKey) return; bvKey = key;
    const g = bvCv.getContext('2d'), W = 512, F = 'Inter, system-ui, sans-serif';
    g.fillStyle = '#ecd9b0'; g.fillRect(0, 0, W, 320); // nền gỗ sáng + vân nhẹ
    g.strokeStyle = 'rgba(120,80,40,.12)'; g.lineWidth = 2; for (let y = 18; y < 320; y += 26) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(170, y + 6, 340, y - 6, W, y + 2); g.stroke(); }
    const line = (txt, x, y, px, color, w = 700, min = 16) => { let f = px; g.font = `${w} ${f}px ${F}`; while (g.measureText(txt).width > W - x - 18 && f > min) { f -= 1; g.font = `${w} ${f}px ${F}`; } g.fillStyle = color; g.fillText(txt, x, y); };
    g.textBaseline = 'middle'; g.textAlign = 'left';
    line('🐾 VƯỜN PET', 18, 34, 34, '#2f6b3a', 900); line('có gì', 250, 36, 20, '#5b7a4a', 700);
    GUIDE.forEach(([ic, t], i) => { line(ic, 18, 84 + i * 38, 24, '#3f2a17', 400); line(t, 54, 84 + i * 38, 22, '#3f2a17', 700); });
    { const txt = data ? `🐾 Pet đợi chủ: ${n.waiting}` : store.on ? '🐾 Pet đợi chủ: …' : 'Vườn Pet chưa mở'; g.font = `800 20px ${F}`; const w = g.measureText(txt).width + 28;
      g.fillStyle = '#f5d26b'; g.beginPath(); g.roundRect(18, 236, w, 32, 16); g.fill(); g.fillStyle = '#3f2a17'; g.fillText(txt, 32, 253); }
    g.fillStyle = 'rgba(63,42,23,.25)'; g.fillRect(18, 280, W - 36, 2);
    line('Lao công giỏi nhất: 💩 Chiến thần dọn phân · 🏆 Xếp hạng ở thanh dưới', 18, 302, 16, '#6b5a45', 600, 12);
    bvTex.needsUpdate = true; host.dirty?.();
  }
  drawBoard();
  function flashBoard() { bvFrameM.emissive.set('#fb923c'); setTimeout(() => bvFrameM.emissive.set('#fde68a'), 1250); bvFrameM.emissiveIntensity = 0.8; host.dirty?.(); setTimeout(() => { bvFrameM.emissiveIntensity = 0; host.dirty?.(); }, 1200); } // vừa thành Chiến thần dọn phân (cùng toast)
  function cheerCleaner() { // lên top 1 hôm nay lần đầu trong ngày; danh hiệu tuần của mình lần đầu sau chốt
    const c = data?.cleaners, t = data?.titles?.cleaner, day = new Date(serverNow() + 7 * 3_600_000).toISOString().slice(0, 10);
    try {
      if (c?.me?.rank === 1 && c.me.n > 0 && localStorage.getItem('pet-lc-top') !== day) { localStorage.setItem('pet-lc-top', day); toast('👑 Bạn là Lao công số 1 hôm nay!'); }
      if (t && t.name === me()?.name && (host.cheerChampion ? host.cheerChampion(t) : localStorage.getItem('pet-lc-day') !== t.day && (localStorage.setItem('pet-lc-day', t.day), toast('⚔️ Hôm nay bạn là Chiến thần dọn phân!'), true))) flashBoard(); // toast + pháo giấy ở main.js (dùng chung khoá ngày với lúc mở app)
    } catch { /* chế độ riêng tư */ }
  }
  const SP_OF = (pd) => KIND[KIND_OF_BREED[pd.breed]]?.sp;
  // ---------- 🏆 Tượng vàng ×7 + "tạm gác xẻng" (chunk statue.js nạp lười khi /garden có statues) ----------
  // Dữ liệu đi kèm /garden (Worker pet, 0 request mới): statues = [{ name, at, last?, from?, days, times?, avatar?, until? }] theo thứ tự xây;
  // ban = { name?, until, day? } của chính mình khi đang tạm gác; restPaid = { day, amount } khi Worker vừa cộng +200 🪷 hôm nay (dòng sổ riêng).
  // Luật (chặn dọn, +200 🪷 / ngày, hạn 21:00 thứ Năm) do Worker giữ; máy chỉ hiển thị + không cho bấm dọn.
  let statues = null, statueLoad = null, restWas = null, restCheckAt = 0;
  function myRest() {
    if (!data) return null;
    const now = serverNow(), nm = me()?.name, b = data.ban;
    if (b && b.until > now && (!b.name || b.name === nm)) return b;
    const st = nm && (data.statues || []).find((x) => x?.name === nm && x.until > now);
    return st ? { until: st.until, at: st.last || st.at } : null;
  }
  function applyStatues(d) {
    const list = Array.isArray(d.statues) ? d.statues : [], now = serverNow();
    host.setRest?.(list.filter((x) => x?.name && x.until > now).map((x) => ({ name: x.name, text: `🏆 có tượng vàng · tạm gác xẻng tới ${restOther(x.until)}` }))); // dòng nhỏ dưới tên khi rê chuột (main.js)
    if (list.length && !statues) statueLoad ||= import('./statue.js').then(({ createStatues }) => (statues = createStatues({
      root, G, nav: host.nav, actionHits, hitMat, esc, mount: (html) => mount(html), toast, serverNow, dirty: () => host.dirty?.(), weak: WEAK, restText: restLong,
      free: (x, z) => statueFree(x, z), focusOn: (v, z) => host.focusOn?.(v, z),
    }))).then((st) => { st.set(data?.statues || []); st.show(lastShow !== false); return st; }).catch((e) => { console.warn('[garden] statue', e); statueLoad = null; });
    statues?.set(list);
    const r = myRest();
    if (r) {
      const day = new Date(now + VN_MS).toISOString().slice(0, 10), nDay = r.day || Math.min(7, Math.max(1, Math.floor((now - (r.at || now)) / 86_400_000) + 1));
      try { // khung chúc mừng: lần đầu vào vườn mỗi ngày
        if (insideNow && localStorage.getItem('pet-rest-hi') !== day) { localStorage.setItem('pet-rest-hi', day); restWelcome(r, nDay); }
        if (d.restPaid?.day && localStorage.getItem('pet-rest-paid') !== d.restPaid.day) { localStorage.setItem('pet-rest-paid', d.restPaid.day); toast(`🏆 Tượng vàng · +${d.restPaid.amount || 200} ${CURRENCY.icon} hôm nay`); const mp = host.getMe(); if (mp) floatText(new THREE.Vector3(mp.x, 1.6, mp.z), `+${d.restPaid.amount || 200} ${CURRENCY.icon} ${CURRENCY.name}`); }
      } catch { /* riêng tư: bỏ khung / toast */ }
    }
    restWas = r;
  }
  function restWelcome(r, nDay) {
    const p = mount(`<h3>🏆 Bạn đã được tạc tượng vàng!</h3><p>Từ giờ tới ${esc(restLong(r.until))} bạn tạm gác xẻng ở Vườn Pet. Mỗi ngày +200 ${CURRENCY.icon}. Ngày thứ ${nDay} / 7.</p><div class="pg-act"><button data-a="see">Xem tượng</button><button data-a="close" style="background:#94a3b8">Đóng</button></div>`);
    p.classList.add('pg-mid'); p.style.background = '#fffbeb'; p.style.border = '2px solid #f2c24b'; p.style.height = 'auto';
    p.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; closePanel(); if (a === 'see') statues?.focus(me()?.name); });
  }
  function stepRest() { // 21:00 thứ Năm hết hạn: chip biến mất + toast; tượng vẫn ở lại (kiểm 5 s / lần, 0 request)
    const t = performance.now(); if (t - restCheckAt < 5000) return; restCheckAt = t;
    const r = myRest(); if (restWas && !r) { toast('🧹 Cầm xẻng lại được rồi · dọn phân như thường'); renderChip(); }
    restWas = r;
  }
  // Chỗ trống cho tượng: không đè sân ô pet (2,2 m) / chuồng, hồ, bục nhận nuôi
  function statueFree(x, z) {
    const R = 1.0 + 0.2;
    for (let n = 1; n <= PLOTS; n++) { const q = plotSpot(n); if (Math.abs(x - q.x) < 1.1 + R && Math.abs(z - q.z) < 1.1 + R) return false; }
    if ((G.ponds || []).some((pd) => G.inPond?.(pd, x, z, 1.2))) return false;
    if (Math.hypot(x - PODIUM.x, z - PODIUM.z) < 2.6) return false;
    // vật cố định khác (yard.js, bảng vườn, chậu cây, ghế đá): cây góc tây bắc, bụi tre góc đông bắc / đông nam, bảng vườn, chậu, ghế
    for (const [ox, oz, orr] of [[G.x0 + 1.4, G.z0 + 1.2, 1.0], [G.x1 - 1.2, G.z0 + 0.6, 0.6], [G.x1 - 2.6, G.doorZ - 2.4, 1.6], [G.x1 - 1.7, G.doorZ + 3.9, 0.6], [G.x0 + 24, G.z0 + 7, 1.2], [G.x1 - 0.6, G.z1 - 7.4, 0.9]]) if (Math.hypot(x - ox, z - oz) < orr + R) return false;
    return x > G.x0 + 1.2 && x < G.x1 - 1.2 && z > G.z0 + 1.2 && z < G.z1 - 1.2;
  }
  addEventListener('keydown', (e) => { if (pile?.onKey(e)) e.stopImmediatePropagation(); }, true); // Space dọn chung: chặn trước phím game / đi
  host.onRelay?.((m) => { if (m?.t === 'pile') pile?.onMsg(m); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && pile?.active) pile.leave(true); if (e.key === 'Escape' && sw?.cq.length) sw.cancel(true); if (e.key === 'Escape' && panel) closePanel(); });
  addEventListener('pointerdown', (e) => { if (panel?.classList.contains('pg-help') && !e.target.closest?.('.pg-right')) closePanel(); }, true); // VP-10: bấm ngoài đóng thẻ giúp (bấm pet khác thì mở lại thẻ của pet đó)

  // ---------- Vòng cập nhật ----------
  let insideNow = false, lastShow = null;
  const flyM = new THREE.Matrix4();
  const inside = (x, z) => x > G.x0 - 1 && x < G.x1 + 2.2 && z > G.z0 - 1.5 && z < G.z1 + 1.5; // 2,2 m ngoài tường tây gồm cả ngưỡng cửa
  function update(dt, t) {
    if (yard && simActive()) yard.update(t);
    lamps?.update(t, camera);
    thac?.update(t);
    aura?.step(t);
    stepBath(dt); stepWhistle(dt);
    sw?.tick(t);
    pile?.update(dt); stepBadges(t); stepSolo(); statues?.update(t); if (data) stepRest();
    if (revealQ.length || drops.length) stepReveal(performance.now());
    if (dust.length || poops.length || rips.some((r) => r.m.visible)) stepDust(performance.now()); // bụi van xả 48 giờ (chỉ hình)
    if (poops.length) layoutSmell(false); // vùng mùi lan theo tuổi cục: tính lại 10 s / lần
    const m = host.getMe(), now = inside(m?.x ?? 1e9, m?.z ?? 1e9);
    if (now !== insideNow) { insideNow = now; if (now) { refresh(false); loadComp().catch(() => {}); setTimeout(loadSweep, 1500); } else { companion.exit(true); companion.reset(); hoverPet(null); if (hiddenNew.size) { hiddenNew.clear(); revealQ.length = 0; layoutCare(); } /* rời vườn: cục đang chờ rơi hiện luôn */ } renderMe(); renderChip(); } // rời vườn: thoát màn Đồng hành, Thoải mái về 0
    if (now && store.on && !document.hidden && host.idleMs() < ACTIVE_IDLE_MS && Date.now() - fetchedAt > POLL_MS) refresh(false);
    const walking = pets.size && simActive(), lodDue = t - lodAt > 0.45;
    if (walking) { simulate(dt, t); placeAll(t, lodDue); }
    if (lodDue) { lodAt = t; if (pets.size && !walking) { for (const p of pets.values()) if (p.g) p.g.amt = 0; placeAll(t, true); } const show = camera.zoom >= 0.42 && !(G.farmGates && host.controls && host.controls.target.x < G.x0 - 1); if (show !== lastShow) { lastShow = show; for (const p of plots) p.obj.visible = show && p !== hovPlot; statues?.show(show); host.dirty?.(); } } // nhãn ô ẩn khi zoom xa hoặc tâm camera ở Nông Trại (đỡ rối cảnh ruộng)
    if (herds.size) for (const h of herds.values()) h.herd.setTime(t);
    for (const list of pool.values()) for (const s of list) if (s.used) { s.cat.update(t, dt); s.cat.wearG?.userData.fit?.(s.cat.root, dt); } // món trùm không cắm xuống sân khi cúi / nằm
    preview?.update(t, dt);
    companion.update(dt);
    if (flyMesh.count) {
      let k = 0;
      for (const f of flyPlots) for (let j = 0; j < FLY_N; j++, k++) {
        const a = t * (2.4 + j * 0.7) + j * 1.9 + f.n, r = 0.25 + 0.08 * j;
        flyM.makeTranslation(f.x + Math.sin(a) * r, 0.25 + 0.12 * Math.sin(a * 2.3 + j), f.z + Math.sin(a * 2) * r * 0.6); flyMesh.setMatrixAt(k, flyM);
      }
      flyMesh.instanceMatrix.needsUpdate = true;
    }
    const pulse = performance.now() < pulseUntil; // vừa nhận nuôi / bấm Về chuồng: chuồng của mình nhấp nháy vài giây
    if (myRing) { myRing.material.opacity = pulse ? 0.5 + 0.5 * Math.sin(t * 9) : 0.55 + 0.3 * Math.sin(t * 3); myRing.scale.setScalar(pulse ? 1.15 + 0.1 * Math.sin(t * 9) : 1); }
    if (myArrow && myArrow.visible === modal && myPet()) myArrow.visible = !modal; // màn Đồng hành: ẩn mũi tên chuồng (to, che pet khi camera sát)
    if (myArrow?.visible) { myArrow.position.y = (myArrow.userData.y ?? 1.45) + 0.12 * Math.sin(t * (pulse ? 7 : 3)); myArrow.rotation.y = t * 2; myArrow.scale.setScalar(pulse ? 1.6 : 1); }
  }
  async function open() { // nút 🐾: tới vườn; chưa có pet và còn chỗ thì mở luôn bảng Nhận nuôi
    if (!store.on) { host.focusOn(new THREE.Vector3((G.x0 + G.x1) / 2, 0, G.doorZ), VIEW_ZOOM); return toast('Vườn Pet sắp mở, chờ chút nhé'); }
    if (!data) await refresh(true); // đã có số liệu thì bay camera ngay, làm mới nền
    else refresh(false);
    if (myPet()) { goHome(); maybeGuide(); return; } // có pet rồi: nút 🐾 = về chuồng của mình, không mở bảng nhận nuôi
    host.focusOn(new THREE.Vector3((G.x0 + G.x1) / 2, 0, G.doorZ), VIEW_ZOOM); // sân v2 to hơn: camera lùi 12 % để thấy trọn chữ U
    await refresh(true);
    if (data && store.on && !myPet() && (data.pets || []).length < PLOTS && !panel) openAdopt();
  }
  // Màn Đồng hành (companion.js) là chunk riêng: nạp khi vào vườn (nền) hoặc lần đầu bấm chơi; trước đó các lời gọi khác là no-op.
  let comp = null, compLoad = null;
  const loadComp = () => (compLoad ||= import('./companion.js').then(({ createCompanion }) => (comp = createCompanion({
    camera, controls: host.controls, root, center: { x: (G.x0 + G.x1) / 2 + 1, z: G.doorZ }, plotYaw: (p) => plotSpot(p.d.plot).yaw, pets: petsView, KIND: KINDX, store, toast, feed, serverNow, data: () => data, me,
    nearOf, bath: (id, emb) => startBath(id, emb), bathing: () => !!bath, bathStop: () => endBath(), splash: () => bath && bathHit.userData.action(), walkTo: (x, z, rot) => host.walkTo?.(x, z, rot), camStop: () => host.camStop?.(), onModal: (on) => { modal = on; if (on) { cqCancel(true); closePanel(); } for (const m of [poopMesh, poopHit, poopRim, flyMesh, smellMesh]) m.visible = !on; if (on) { hot = []; poopTag.visible = false; poopTag.element.style.display = 'none'; } /* VP-2: ẩn phân 3D + ruồi + vùng mùi trong màn Đồng hành */ { const q = on ? petX(comp?.petId)?.pin || petX(comp?.petId)?.pos : null; yard?.clearAround(q ? q.x : null, q ? q.z : null); } /* màn Đồng hành: ẩn cây / bụi / hoa / cỏ quanh pet (không che) */ placeAll(0); renderMe(); host.dirty?.(); }, // vào / thoát: xếp lại ngay (ẩn / hiện pet khác)
  }))).catch((e) => { compLoad = null; throw e; }));
  companion = { enter: (id) => loadComp().then((c) => c.enter(id)), exit: (...a) => comp?.exit(...a), update: (dt) => comp?.update(dt), reset: () => comp?.reset(), refresh: () => comp?.refresh(),
    get open() { return !!comp?.open; }, get petId() { return comp?.petId ?? null; }, get debug() { return comp?.debug; } };
  if (location.search.includes('petdebug')) globalThis.__pg = { buildSchedule, companion, update, loadSweep, pose: (k, ms) => host.actPose?.(k, ms), cq: () => sw?.state(), scenes, startHerd, nowT, WEAK, pets, plots, herds, pool, root, store, camera, controls: host.controls, G, data: () => data, THREE, poops: () => poops, me: () => host.getMe?.(), pile: () => pile }; // chỉ để kiểm thử tay (?petdebug)
  refresh(true);
  const playExt = (ad) => { extPets.set(ad.d.id, ad); return companion.enter(ad.d.id); }; // 🦇 Píp: mở màn Đồng hành (bip.js)
  // 💡 Aha trợ lý: cục phân đang có (Aha bay tới quét khi người mượn đứng gần) + bấm thay lệnh dọn cục 1 người (đúng luồng Space / bấm cục, cú tính cho mình).
  const ahaPoops = () => poops.filter((q) => !sweeping.has(qKey(q)) && !hiddenNew.has(qKey(q))).map((q) => ({ x: q.x, z: q.z, solo: !teamNeed(q) }));
  function ahaClean(x, z) { const m = host.getMe(), q = poops.find((o) => Math.hypot(o.x - x, o.z - z) < 0.05); if (!q || teamNeed(q) || modal || myRest() || host.inGame?.() || !m || Math.hypot(m.x - q.x, m.z - q.z) > SOLO_R || sweeping.has(qKey(q))) return false; soloClean(q); return true; }
  // Nông Trại đẩy số dư ví Công Đức mới (sau mua / bán / tải /farm/me) sang chip 🪷 góc trên phải, để chip khớp ngay (QA). Chỉ đổi số hiển thị; lần nạp /garden sau vẫn lấy số máy chủ.
  const setBalance = (n) => { const m = me(); if (!m || !Number.isFinite(n) || m.balance === n) return; m.balance = n; renderChip(); };
  return { update, open, inside, store, playExt, setBalance, ahaPoops, ahaClean, hasPet: () => !!myPet(), get data() { return data; }, get modal() { return modal; } }; // modal: màn Đồng hành đang mở (main.js bỏ qua bấm chuột / đi lại)
}
