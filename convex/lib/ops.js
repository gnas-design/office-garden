// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Trang cài đặt admin (đợt 1): dạng dữ liệu + kiểm hợp lệ phía máy chủ.
// Dùng chung cho schema.js (bảng settings / settingsText / settingsLog) và settings.js (get / save). Không I/O.
import { v, ConvexError } from 'convex/values';
import teamConfig from '../../team.config.json';
import { normEmail, teamMember, opsRules, CONFIG_RULES, blockImpact } from './team.js';

export const OPS_KEY = 'ops';
export const MAX_WINDOWS = 6, MAX_EXEMPT = 50, MAX_TEXT = 200, MAX_AHEAD_DAYS = 60, MAX_RULES_BYTES = 1024;
// Quá ngưỡng thì bắt xác nhận lần hai (bảo mật điểm 9).
export const CONFIRM_PEOPLE = 20, CONFIRM_HOURS = 12;
// Chữ mặc định (giống hằng số client src/api.js blockT2 / BLOCK_T3) để form lần đầu điền đúng thứ đang chạy.
export const DEFAULT_LOCK_TEXT = 'Office Garden tạm nghỉ trong giờ làm việc, hẹn gặp bạn lúc HH:MM nhé.';
export const DEFAULT_NOTICE = '🥚 Đừng quên 18:15 hôm nay có pet Píp xuất hiện nhé!', DEFAULT_NOTICE_UNTIL = '2026-10-30';

const windowV = v.object({ from: v.string(), to: v.string() });
export const modeV = v.union(v.literal('off'), v.literal('schedule'));
// Luật (bản ghi settings, đọc ở mọi lượt ghi của người không phải admin: giữ nhỏ, ≤ 1 KB).
export const rulesFields = { mode: modeV, weekdays: v.array(v.number()), windows: v.array(windowV), offices: v.array(v.string()), roles: v.array(v.string()), exempt: v.array(v.string()) };
// Chữ thông báo (bản ghi settingsText, chỉ auth:gate lúc đang khoá và settings:get đọc).
export const textFields = { lockText: v.string(), notice: v.string(), noticeUntil: v.string() };
// Một bộ cài đặt đầy đủ (form / nhật ký), không có updatedAt / updatedBy.
export const cfgV = v.object({ ...rulesFields, ...textFields });

const HM_RE = /^(?:([01]\d|2[0-3]):([0-5]\d)|24:00)$/;
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const VN_MS = 7 * 3600e3, DAY_MS = 864e5;
export const vnDay = (t) => new Date(t + VN_MS).toISOString().slice(0, 10);
const bad = (msg) => { throw new ConvexError(msg); };
const members = () => (teamConfig.members || []).filter((r) => r.role !== 'ignore' && r.name);
export const memberOffices = () => [...new Set(members().map((r) => r.office).filter(Boolean).map(String))].sort();
export const memberRoles = () => [...new Set(members().map((r) => r.role).filter(Boolean).map(String))].sort();
// Bỏ ký tự điều khiển (\p{Cc}, kể cả xuống dòng → khoảng trắng) và ký tự đổi hướng chữ (bidi), gộp khoảng trắng.
const BIDI_RE = /[؜‎‏‪-‮⁦-⁩]/g;
export const cleanText = (s) => String(s).normalize('NFC').replace(/\p{Cc}/gu, ' ').replace(BIDI_RE, '').replace(/\s+/g, ' ').trim();

function cleanList(list, allowed, what, max) {
  if (list.length > max) bad(`Tối đa ${max} ${what}`);
  const out = [];
  for (const raw of list) {
    const x = String(raw).trim();
    if (!allowed.includes(x)) bad(`${what} "${x.slice(0, 20)}" không có trong danh sách team`);
    if (out.includes(x)) bad(`${what} "${x}" bị trùng`);
    out.push(x);
  }
  return out.sort();
}

// Kiểm + chuẩn hoá một bộ cài đặt (args của settings:save). Trả { rules, text } hoặc ném ConvexError (câu tiếng Việt cho form).
export function cleanCfg(cfg, now) {
  const mode = cfg.mode === 'off' ? 'off' : cfg.mode === 'schedule' ? 'schedule' : bad('Chế độ không hợp lệ');
  if (cfg.weekdays.length > 7) bad('Ngày trong tuần không hợp lệ');
  const weekdays = [];
  for (const d of cfg.weekdays) {
    if (!Number.isInteger(d) || d < 0 || d > 6) bad('Ngày trong tuần phải là 0 (CN) … 6 (T7)');
    if (weekdays.includes(d)) bad('Ngày trong tuần bị trùng');
    weekdays.push(d);
  }
  weekdays.sort((a, b) => a - b);
  if (cfg.windows.length > MAX_WINDOWS) bad(`Tối đa ${MAX_WINDOWS} khung giờ`);
  const toMin = (s) => { const m = HM_RE.exec(s); if (!m) bad(`Giờ "${String(s).slice(0, 8)}" phải dạng HH:MM, từ 00:00 tới 24:00`); return m[1] == null ? 1440 : +m[1] * 60 + +m[2]; };
  const windows = cfg.windows.map((w) => ({ from: w.from, to: w.to, a: toMin(w.from), b: toMin(w.to) }));
  for (const w of windows) if (w.a >= w.b) bad(`Khung ${w.from}–${w.to}: giờ bắt đầu phải trước giờ kết thúc (không qua nửa đêm)`);
  windows.sort((x, y) => x.a - y.a);
  for (let i = 1; i < windows.length; i++) if (windows[i].a < windows[i - 1].b) bad(`Khung ${windows[i - 1].from}–${windows[i - 1].to} và ${windows[i].from}–${windows[i].to} chồng nhau`);
  const offices = cleanList(cfg.offices, memberOffices(), 'Văn phòng', 20);
  const roles = cleanList(cfg.roles, memberRoles(), 'Vai trò', 30);
  if (cfg.exempt.length > MAX_EXEMPT) bad(`Tối đa ${MAX_EXEMPT} người được miễn`);
  const exempt = [];
  for (const raw of cfg.exempt) {
    const e = normEmail(raw);
    if (!teamMember(e)) bad(`Email "${e.slice(0, 60)}" không phải thành viên team`);
    if (exempt.includes(e)) bad(`Email "${e}" bị trùng`);
    exempt.push(e);
  }
  exempt.sort();
  const text = (s, what) => {
    if (String(s).length > 4 * MAX_TEXT) bad(`${what} quá dài (tối đa ${MAX_TEXT} ký tự)`);
    const t = cleanText(s);
    if ([...t].length > MAX_TEXT) bad(`${what} quá dài (tối đa ${MAX_TEXT} ký tự)`);
    return t;
  };
  const lockText = text(cfg.lockText, 'Chữ màn khoá'), notice = text(cfg.notice, 'Dòng nhắc');
  let noticeUntil = String(cfg.noticeUntil).trim();
  if (notice || noticeUntil) {
    const m = DAY_RE.exec(noticeUntil);
    const ok = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toISOString().slice(0, 10) === noticeUntil;
    if (!ok) bad('Ngày hết hạn dòng nhắc phải dạng YYYY-MM-DD');
    if (noticeUntil > vnDay(now + MAX_AHEAD_DAYS * DAY_MS)) bad(`Ngày hết hạn dòng nhắc tối đa ${MAX_AHEAD_DAYS} ngày tới`);
    if (!notice) noticeUntil = '';
  }
  const rules = { mode, weekdays, windows: windows.map(({ from, to }) => ({ from, to })), offices, roles, exempt };
  if (new TextEncoder().encode(JSON.stringify(rules)).length > MAX_RULES_BYTES - 120) bad('Cài đặt quá dài (bản ghi luật phải ≤ 1 KB): bớt người được miễn');
  return { rules, text: { lockText, notice, noticeUntil } };
}

// Bộ cài đặt đang chạy theo team.config.json (form lần đầu, bảo mật điểm 9): gồm cả người được miễn hiện có (`blocked: false`);
// config không có lịch = khoá cả ngày → khung 00:00–24:00 mọi ngày (không bao giờ là "không khoá").
export function cfgFromConfig() {
  const s = teamConfig.blockSchedule || null;
  return {
    mode: 'schedule',
    weekdays: s ? [...(s.weekdays || [1, 2, 3, 4, 5])].sort((a, b) => a - b) : [0, 1, 2, 3, 4, 5, 6],
    windows: s ? (s.windows || []).map(([from, to]) => ({ from, to })) : [{ from: '00:00', to: '24:00' }],
    offices: [...CONFIG_RULES.offices], roles: [...CONFIG_RULES.roles],
    exempt: members().filter((r) => r.blocked === false).map((r) => normEmail(r.match)).sort(),
    lockText: DEFAULT_LOCK_TEXT, notice: DEFAULT_NOTICE, noticeUntil: DEFAULT_NOTICE_UNTIL,
  };
}
// Bản ghi (settings + settingsText) → bộ cài đặt đầy đủ.
export const cfgOf = (doc, tx) => doc && {
  mode: doc.mode, weekdays: doc.weekdays, windows: doc.windows, offices: doc.offices, roles: doc.roles, exempt: doc.exempt,
  lockText: tx?.lockText ?? '', notice: tx?.notice ?? '', noticeUntil: tx?.noticeUntil ?? '',
};
export const impactOf = (rules) => {
  const i = blockImpact(opsRules(rules));
  return { ...i, needConfirm: i.people > CONFIRM_PEOPLE || i.hours > CONFIRM_HOURS };
};
// Người bị khoá riêng bằng cờ `blocked: true` trong config (trang admin hiện để biết, không sửa được ở đợt 1).
export const fixedBlocked = () => members().filter((r) => r.blocked === true).map((r) => normEmail(r.match));
