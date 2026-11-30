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
// Hạn vé relay / Vườn Pet (giây unix).
export const ticketExp = (nowMs, ttlSec) => Math.floor(nowMs / 1000) + ttlSec;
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

// Tên miền "có thể có tài khoản": tên miền của MỌI rule trong members (kể cả ignore) cùng allowedDomains.
// Lấy thẳng từ config, KHÔNG qua signupKind, nên chỉ cho biết cả tên miền, không cho biết email nào trong team. Email tên miền khác
// thì các hàm công khai trả câu chung ngay, không băm scrypt, không ghi authLimits (bảng không phình theo email bịa).
const KNOWN_DOMAINS = new Set([...(teamConfig.members || []).map((r) => String(r.match || '').toLowerCase().split('@')[1]).filter(Boolean), ...DOMAINS]);
export const knownDomain = (email) => { const e = normEmail(email); return KNOWN_DOMAINS.has(e.slice(e.lastIndexOf('@') + 1)); };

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

