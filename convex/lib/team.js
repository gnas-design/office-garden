// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Danh sách người trong team lấy từ team.config.json (dùng chung cho các hàm Convex).
import teamConfig from '../../team.config.json';

export const normEmail = (e) => String(e || '').trim().toLowerCase();

// Người trong team = rule có email + name, không bị ẩn.
export function teamMember(email) {
  const e = normEmail(email);
  return (teamConfig.members || []).find((r) => r.role !== 'ignore' && r.name && String(r.match).toLowerCase() === e) || null;
}

// Admin = chỉ các email trong `admins` của team.config.json (hiện là 1 người). Admin được đặt lại mật khẩu cho người khác trong app.
export const isAdmin = (email) => (teamConfig.admins || []).map(normEmail).includes(normEmail(email));
// Tạm khoá đăng nhập: theo office / role trong team.config.json hoặc cờ `blocked` từng người. Admin không bao giờ bị khoá.
// Không I/O: requireUser kiểm mỗi lần gọi hàm, nên cả phiên đang mở cũng bị chặn ngay sau khi deploy. Gỡ cờ là vào lại như cũ (phiên giữ nguyên).
// Chữ theo chủ sản phẩm (30/10): lý do chung chung, không nhắc tên chủ sản phẩm / team / văn phòng.
export const BLOCK_MSG = 'Máy chủ đang chạm trần hôm nay nên tạm thời chưa thể đăng nhập. Bạn quay lại sau nhé!';
const BLOCK_OFFICES = (teamConfig.blockedOffices || []).map(String), BLOCK_ROLES = (teamConfig.blockedRoles || []).map(String);
// Khoá theo giờ VN: `blockSchedule` có thì nhóm isBlocked chỉ bị chặn trong các khung [từ, tới của ngày `weekdays`
// không có thì khoá cả ngày như trước. Giờ VN = UTC+7 cố định (không DST), tính bằng giờ máy chủ, không phụ thuộc máy khách.
const SCHED = teamConfig.blockSchedule || null;
const VN_MS = 7 * 3600e3, DAY_MS = 864e5;
export const hm = (s) => { const [h, m] = String(s).split(':').map(Number); return (h * 60 + (m || 0)) * 60e3; };
const sortW = (ws) => ws.map(([a, b]) => [hm(a), hm(b)]).sort((x, y) => x[0] - y[0]);
// Luật khoá đang chạy (trang cài đặt admin)
// - có bản ghi Convex `settings` (key 'ops') → theo bản ghi: mode 'off' = không khoá ai; danh sách miễn CHỈ lấy từ settings
//   (cờ `blocked: false` trong config bị bỏ qua), cờ `blocked: true` từng người vẫn lấy từ config;
// - không có bản ghi → theo team.config.json như trước (không có blockSchedule = khoá cả ngày, `allDay`).
// Nhóm admin (`admins`) KHÔNG bao giờ lấy từ settings: dòng đầu isBlocked luôn kiểm theo config tĩnh.
export const CONFIG_RULES = Object.freeze({
  src: 'config', mode: 'schedule', allDay: !SCHED, offices: BLOCK_OFFICES, roles: BLOCK_ROLES, exempt: null,
  weekdays: SCHED ? (SCHED.weekdays || [1, 2, 3, 4, 5]) : [], windows: SCHED ? sortW(SCHED.windows || []) : [],
});
export function opsRules(doc) {
  if (!doc) return CONFIG_RULES;
  return {
    src: 'settings', mode: doc.mode, allDay: false, offices: doc.offices, roles: doc.roles, exempt: doc.exempt.map(normEmail),
    weekdays: doc.weekdays, windows: sortW(doc.windows.map((w) => [w.from, w.to])),
  };
}
export function isBlocked(email, rules = CONFIG_RULES) {
  if (isAdmin(email)) return false;
  if (rules.mode === 'off') return false;
  const m = teamMember(email);
  if (!m) return false;
  if (rules.exempt ? rules.exempt.includes(normEmail(email)) : m.blocked === false) return false; // miễn (MKT Lead, binhdv@)
  return m.blocked === true || rules.offices.includes(m.office) || rules.roles.includes(m.role);
}
// { closed, next }: closed = nhóm khoá đang bị chặn lúc `now`; next = ms tới lần đổi trạng thái kế (null = không đổi trong 8 ngày tới).
// Khung liền nhau (vd 00:00–24:00 hai ngày liên tiếp) được gộp, nên `next` là lúc mở thật.
export function blockClock(now, rules = CONFIG_RULES) {
  if (rules.allDay) return { closed: true, next: null };
  if (rules.mode === 'off') return { closed: false, next: null };
  const local = now + VN_MS, day0 = Math.floor(local / DAY_MS) * DAY_MS, spans = [];
  for (let d = -1; d < 8; d++) {
    const base = day0 + d * DAY_MS;
    if (rules.weekdays.includes(new Date(base).getUTCDay())) for (const [a, b] of rules.windows) {
      const last = spans[spans.length - 1];
      if (last && last[1] >= base + a) last[1] = Math.max(last[1], base + b); else spans.push([base + a, base + b]);
    }
  }
  const cur = spans.find(([a, b]) => local >= a && local < b);
  if (cur) return { closed: true, next: cur[1] - local };
  const nx = spans.find(([a]) => a > local);
  return { closed: false, next: nx ? nx[0] - local : null };
}
// Bị chặn lúc `now` chưa. now = null (query công khai, Convex cache theo args + dữ liệu đã đọc, không theo giờ): KHÔNG kiểm khoá
// (điểm 2), app tự chặn qua auth:gate; mọi lượt ghi (mutation) và vé (action) vẫn bị chặn.
export const blockedAt = (email, now, rules = CONFIG_RULES) => now != null && isBlocked(email, rules) && blockClock(now, rules).closed;
// Mốc (ms) khung khoá kế bắt đầu với người thuộc nhóm khoá đang ngoài giờ khoá; null = không cắt hạn vé.
export function blockCut(email, now, rules = CONFIG_RULES) {
  if (!isBlocked(email, rules)) return null;
  const c = blockClock(now, rules);
  return !c.closed && c.next != null ? now + c.next : null;
}
// Hạn vé (relay, Vườn Pet) cho người thuộc nhóm khoá theo giờ (vé cấp ngoài
// giờ khoá hết hạn ĐÚNG lúc khung khoá kế bắt đầu (`cut` từ auth:whoami, cùng lần đọc settings), không kéo dài tới 12 giờ.
// Giới hạn chấp nhận: vé cấp TRƯỚC khi chủ sản phẩm đổi lịch vẫn giữ hạn cũ (≤ 12 giờ); lượt ghi Convex thì bị chặn ngay theo lịch mới.
export function ticketExp(nowMs, ttlSec, cut) {
  const exp = Math.floor(nowMs / 1000) + ttlSec;
  return cut != null ? Math.min(exp, Math.floor(cut / 1000)) : exp;
}
// Ảnh hưởng của một bộ luật (máy chủ báo trước khi lưu): số thành viên bị khoá (không tính admin) và số giờ khoá của ngày nhiều nhất.
export function blockImpact(rules) {
  const people = (teamConfig.members || []).filter((r) => r.role !== 'ignore' && r.name && isBlocked(r.match, rules)).length;
  if (rules.mode === 'off') return { people, hours: 0 };
  if (rules.allDay) return { people, hours: 24 };
  const hours = rules.weekdays.length ? rules.windows.reduce((s, [a, b]) => s + (b - a), 0) / 3600e3 : 0;
  return { people, hours: Math.round(hours * 100) / 100 };
}
// Tìm thành viên theo tên hiển thị (nhãn trong app).
export const teamMemberByName = (name) => (teamConfig.members || []).find((r) => r.role !== 'ignore' && r.name === name) || null;

// ---- Tự đăng ký bằng email công ty (người không có trong members) ----
// allowedDomains trong team.config.json (vd ["example.com"]): email đúng đuôi (khớp CHÍNH XÁC phần sau @) được tự tạo tài khoản.
const DOMAINS = (teamConfig.allowedDomains || []).map((d) => normEmail(d).replace(/^@/, '')).filter(Boolean);
// Phần trước @: chữ thường, số, . _ -; không mở/kết bằng dấu chấm, không hai chấm liền. Không nhận `+` (ten+1@… là cùng một hộp thư,
// cho thì một người tạo được nhiều nhân vật). Phần sau @: nhãn [a-z0-9-] nối bằng dấu chấm.
const EMAIL_RE = /^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/;
// Hộp thư nhóm (hr@, all@…) không được tự đăng ký: nhiều người đọc chung, không phải một người.
const BLOCKED = (teamConfig.blockedMailboxes || []).map(normEmail);
// selfSignupApproval: true thì tài khoản tự đăng ký (đã bấm link kích hoạt trong email) còn phải chờ admin duyệt mới đăng nhập
// được; false / không đặt (mặc định): vào ngay sau khi kích hoạt.
export const SIGNUP_APPROVAL = teamConfig.selfSignupApproval === true;
export function domainAllowed(email) {
  const e = normEmail(email);
  if (e.length > 254) return false;
  const m = EMAIL_RE.exec(e);
  const local = m && e.slice(0, e.indexOf('@'));
  return !!m && local.length <= 64 && DOMAINS.includes(m[1]) && !BLOCKED.includes(local);
}
// Tài khoản (bản ghi users, có thể null) còn được dùng không: người trong team luôn được; email chỉ khớp đuôi tên miền thì chỉ tài
// khoản tự đăng ký (selfAt) — người từng có trong config rồi bị bỏ khỏi members (nghỉ việc) mà bản ghi users còn thì KHÔNG vào lại.
export const canUse = (kind, user) => !!kind && (!!kind.member || !user || !!user.selfAt);
// Đã đặt SMTP trên Convex: tạo / đặt lại mật khẩu đi qua link email (authActions); chưa đặt thì giữ đường cũ (register, nhờ admin).
export const mailEnabled = () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
// Email có rule trong config (kể cả role ignore = bị ẩn có chủ đích).
const configRule = (e) => (teamConfig.members || []).find((r) => String(r.match).toLowerCase() === e) || null;
// Ai được đăng ký / đăng nhập: người trong team (member) hoặc email đúng đuôi chưa bị config ẩn (self). Không I/O.
export function signupKind(email) {
  const e = normEmail(email);
  const member = teamMember(e);
  if (member) return { member };
  if (configRule(e)) return null; // rule ignore / thiếu tên: config đã quyết định ẩn email này
  return domainAllowed(e) ? { self: true } : null;
}

// Bộ phận của người tự đăng ký (users.dept). Lúc đăng ký chỉ chọn hr / mkt / Khác (để trống); trưởng nhóm do admin đặt.
export const DEPTS = ['hr', 'mkt', 'hrm', 'mktm'];
export const SIGNUP_DEPTS = ['hr', 'mkt'];
// Khoá so trùng tên: chữ thường, bỏ dấu tiếng Việt, đ -> d, chỉ giữ chữ và số ("Bình An" == "binh-an").
export const foldName = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd').replace(/[^a-z0-9]/g, '');
export const NAME_MIN = 2, NAME_MAX = 20;
// Chỉ bảng chữ tiếng Việt / Anh đã dựng sẵn (NFC), số, khoảng trắng, . ' -; mở đầu bằng chữ. Không nhận dấu rời (\p{M}) và chữ
// Latin mở rộng trông giống chữ thường (Ð eth, ı không chấm, ʙ, Ⅼ số La Mã…), chữ Kirin / Hy Lạp, ký tự vô hình, emoji.
const VI = "A-Za-zÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúýĂăĐđĨĩŨũƠơƯư\u1EA0-\u1EF9";
const NAME_RE = new RegExp(`^[${VI}][${VI}0-9 .'-]*$`);
// Tên dễ gây hiểu nhầm là tài khoản hệ thống (so theo foldName).
const RESERVED = ['admin', 'administrator', 'quantri', 'quantrivien', 'system', 'hethong', 'bot'];
// Tên nhân vật người tự đăng ký nhập: trả {name, key} hoặc {error}.
export function cleanName(raw) {
  const name = String(raw ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const len = [...name].length;
  if (len < NAME_MIN || len > NAME_MAX) return { error: `Tên nhân vật cần ${NAME_MIN}–${NAME_MAX} ký tự` };
  if (!NAME_RE.test(name)) return { error: 'Tên chỉ gồm chữ, số, khoảng trắng và . \' -' };
  const key = foldName(name);
  if (key.length < NAME_MIN) return { error: 'Tên cần ít nhất 2 chữ cái' };
  if (RESERVED.includes(key)) return { error: 'Tên này dành cho hệ thống, chọn tên khác nhé' };
  // Trùng tên (sau khi bỏ dấu) với bất kỳ ai trong config (kể cả người chưa đăng ký) -> không cho, tránh giả danh / lẫn nhân vật.
  if ((teamConfig.members || []).some((r) => r.name && foldName(r.name) === key)) return { error: 'Tên này trùng với người trong team, chọn tên khác nhé' };
  return { name, key };
}

