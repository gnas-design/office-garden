// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Dữ liệu mẫu cho prototype. Sau này thay bằng API thật (Jira, Linear, DB nội bộ...).

export const ROLES = {
  hop: { label: 'Head of Product', short: 'HoP', color: '#facc15', activity: 'Đang đi một vòng nắm tình hình', emojis: ['💡', '🚀', '👀', '🎯'] },
  gm: { label: 'General Manager', short: 'GM', color: '#e879f9', activity: 'Đang rà soát vận hành và gỡ vướng cho các bộ phận', emojis: ['📊', '🧭', '🤝', '🏢'] },
  pm: { label: 'Project Manager', short: 'PM', color: '#ff6b6b', activity: 'Đang điều phối sprint trên bảng Kanban', emojis: ['📅', '📌', '🗂️', '⏰'] },
  ba: { label: 'Business Analyst', short: 'BA', color: '#a78bfa', activity: 'Đang viết tài liệu yêu cầu', emojis: ['📝', '📊', '🤔', '📎'] },
  pdm: { label: 'Design Manager', short: 'DM', color: '#fb923c', activity: 'Đang review thiết kế của team', emojis: ['🧐', '👍', '💬', '🎨'] },
  designer: { label: 'Product Designer', short: 'Design', color: '#f472b6', activity: 'Đang thiết kế giao diện', emojis: ['🎨', '✏️', '✨', '🖌️'] },
  em: { label: 'Engineering Manager', short: 'EM', color: '#22d3ee', activity: 'Đang review code & gỡ vướng cho team', emojis: ['☕', '🧠', '✅', '📈'] },
  dev: { label: 'Developer', short: 'Dev', color: '#60a5fa', activity: 'Đang code', emojis: ['⌨️', '☕', '🐛', '🔥'] },
  qc: { label: 'QC', short: 'QC', color: '#4ade80', activity: 'Đang kiểm thử', emojis: ['🔍', '🐞', '✅', '🧪'] },
  // HR và Marketing: không nằm trong team Linear (noTasks) -> không có task, Kanban, hồ sơ trên bàn; panel chỉ hiện bộ phận.
  hrm: { label: 'Trưởng nhóm HR', short: 'HR Lead', color: '#fb7185', activity: 'Đang chăm sóc mọi người', emojis: ['🤝', '📋', '🎂', '💬'], noTasks: true },
  hr: { label: 'HR · Nhân sự', short: 'HR', color: '#fb7185', activity: 'Đang chăm sóc mọi người', emojis: ['🤝', '📋', '🎂', '💬'], noTasks: true },
  mktm: { label: 'Trưởng nhóm Marketing', short: 'MKT Lead', color: '#f59e0b', activity: 'Đang lên ý tưởng chiến dịch', emojis: ['📣', '📸', '💡', '📈'], noTasks: true },
  mkt: { label: 'Marketing', short: 'MKT', color: '#f59e0b', activity: 'Đang lên ý tưởng chiến dịch', emojis: ['📣', '📸', '💡', '📈'], noTasks: true },
};

export const ROLE_ORDER = ['hop', 'gm', 'pm', 'ba', 'pdm', 'designer', 'em', 'dev', 'qc', 'hrm', 'hr', 'mktm', 'mkt'];

// Màu da / tóc mặc định ổn định theo khoá (băm FNV-1a 32-bit): 10 màu da, 8 màu tóc. Dùng chung cho server/normalize.js
// (người trong board) và src/api.js (người tự đăng ký, khoá `self:<tên>`); frontend lấy làm gốc cho avatar mặc định.
const SKINS = ['#f1c9a5', '#e8b98a', '#d9a477', '#f3cfae', '#e0ac80', '#f5d3b5', '#dcaa7f', '#c99468', '#f4d1b4', '#dba67b'];
const HAIRS = ['#1a1a1a', '#2b2b2b', '#3b2416', '#5a3825', '#7a3e2b', '#4a2c1d', '#262626', '#8a6a4a'];
export function defaultLook(key) {
  let h = 2166136261;
  for (const ch of String(key)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  h >>>= 0;
  return { skin: SKINS[h % SKINS.length], hair: HAIRS[(h >>> 8) % HAIRS.length] };
}

// Cấp bậc (dùng cho tương tác "vuốt má": chỉ cùng cấp hoặc cấp trên vuốt má cấp dưới).
export const RANK = { hop: 3, gm: 2, pdm: 2, em: 2, hrm: 2, mktm: 2, pm: 2, ba: 1, designer: 1, dev: 1, qc: 1, hr: 1, mkt: 1 };
export const PAT_COOLDOWN_MS = 20_000; // mỗi người chỉ được "vuốt má" 20 giây một lần
export const canPat = (fromRole, toRole) => (RANK[fromRole] ?? 0) >= (RANK[toRole] ?? 0);
export const KISS_COOLDOWN_MS = 20_000; // "hôn lén": mỗi người 20 giây một lần
export const HUG_WAIT_MS = 15_000; // lời mời ôm chờ người kia trả lời tối đa bấy nhiêu, quá thì coi như bị lơ

export const STATUS = {
  todo: { label: 'To do', color: '#94a3b8' },
  in_progress: { label: 'Đang làm', color: '#60a5fa' },
  review: { label: 'Review', color: '#fbbf24' },
  done: { label: 'Hoàn thành', color: '#4ade80' },
};

export const PRIORITY = {
  high: { label: 'Cao', color: '#f87171' },
  medium: { label: 'Trung bình', color: '#fbbf24' },
  low: { label: 'Thấp', color: '#94a3b8' },
};

// Thứ tự khai báo = thứ tự đặt văn phòng từ trái sang phải trên bản đồ.
export const OFFICES = {
  HN: { label: 'Hà Nội', color: '#f87171' },
  SG: { label: 'Sài Gòn', color: '#fbbf24' },
};

// Hạt cho bố cục / màu dữ liệu mẫu.
export const SAMPLE_SEED = 0x53616e67;

export const MEMBERS = [
  { id: 'hop', name: 'MinhThư', role: 'hop', office: 'SG', skin: '#e8b98a', hair: '#2b2b2b' },
  { id: 'gm', name: 'Đông', role: 'gm', office: 'HN', skin: '#e0ac80', hair: '#1c1c1c' },
  { id: 'pm1', name: 'Khải', role: 'pm', office: 'HN', skin: '#d9a477', hair: '#1c1c1c' },
  { id: 'ba1', name: 'TùngVT', role: 'ba', office: 'HN', skin: '#e0ac80', hair: '#222222' },
  { id: 'pdm', name: 'SangLN', role: 'pdm', office: 'SG', skin: '#e2b088', hair: '#1a1a1a' },
  { id: 'ds1', name: 'Yến', role: 'designer', office: 'SG', skin: '#f5d3b5', hair: '#7a3e2b' },
  { id: 'ds2', name: 'Ly', role: 'designer', office: 'SG', skin: '#f3cfae', hair: '#4a2c1d' },
  { id: 'ds3', name: 'Tí', role: 'designer', office: 'SG', skin: '#dcaa7f', hair: '#2a2a2a' },
  { id: 'em', name: 'Quân', role: 'em', office: 'HN', skin: '#d4a073', hair: '#1c1c1c' },
  { id: 'dev1', name: 'Kiên', role: 'dev', office: 'SG', skin: '#e2b088', hair: '#1a1a1a' },
  { id: 'dev2', name: 'Lực', role: 'dev', office: 'SG', skin: '#d4a073', hair: '#2e2e2e' },
  { id: 'dev3', name: 'Sơn', role: 'dev', office: 'HN', skin: '#f2cdb0', hair: '#262626' },
  { id: 'dev5', name: 'Tín', role: 'dev', office: 'HN', skin: '#e8b98a', hair: '#3b2416' },
  { id: 'dev6', name: 'TrungNH', role: 'dev', office: 'HN', skin: '#dba67b', hair: '#222222' },
  { id: 'dev7', name: 'HảiLT', role: 'dev', office: 'HN', skin: '#e2b088', hair: '#2b2b2b' },
  { id: 'qc1', name: 'Oanh', role: 'qc', office: 'SG', skin: '#f4d1b4', hair: '#3d2418' },
  { id: 'qc2', name: 'Phong', role: 'qc', office: 'SG', skin: '#dba67b', hair: '#262626' },
  { id: 'qc3', name: 'Uyên', role: 'qc', office: 'HN', skin: '#f3cfae', hair: '#5a3825' },
  { id: 'qc4', name: 'Vũ', role: 'qc', office: 'HN', skin: '#e0ac80', hair: '#222222' },
  // HR và Marketing (không dùng Linear, không có task): thứ tự = thứ tự tham gia, trưởng nhóm ngồi ghế đầu.
  { id: 'hr1', name: 'Thu', role: 'hrm', office: 'SG', skin: '#f3cfae', hair: '#3d2418' },
  { id: 'hr2', name: 'Hằng', role: 'hr', office: 'SG', skin: '#f5d3b5', hair: '#1a1a1a' },
  { id: 'hr3', name: 'Nhàn', role: 'hr', office: 'SG', skin: '#e8b98a', hair: '#4a2c1d' },
  { id: 'hr4', name: 'Huyền', role: 'hr', office: 'SG', skin: '#f2cdb0', hair: '#262626' },
  { id: 'hr5', name: 'Diệp', role: 'hr', office: 'HN', skin: '#e0ac80', hair: '#2b2b2b' },
  { id: 'hr6', name: 'Châu', role: 'hr', office: 'HN', skin: '#f4d1b4', hair: '#5a3825' },
  { id: 'mk1', name: 'Bảo', role: 'mktm', office: 'HN', skin: '#d9a477', hair: '#1c1c1c' },
  { id: 'mk2', name: 'Ánh', role: 'mkt', office: 'HN', skin: '#f5d3b5', hair: '#7a3e2b' },
  { id: 'mk3', name: 'Thái', role: 'mkt', office: 'HN', skin: '#dcaa7f', hair: '#222222' },
  { id: 'mk4', name: 'Quỳnh', role: 'mkt', office: 'HN', skin: '#f3cfae', hair: '#3b2416' },
  { id: 'mk5', name: 'Tâm', role: 'mkt', office: 'HN', skin: '#e2b088', hair: '#1a1a1a' },
  { id: 'mk6', name: 'Mi', role: 'mkt', office: 'SG', skin: '#f2cdb0', hair: '#4a2c1d' },
  { id: 'mk7', name: 'Phúc', role: 'mkt', office: 'SG', skin: '#d4a073', hair: '#2e2e2e' },
  { id: 'mk8', name: 'Thoa', role: 'mkt', office: 'SG', skin: '#f4d1b4', hair: '#262626' },
];

// Khách: người tự đăng ký chọn bộ phận "Khác" (board.guests, Convex auth:me): không có ghế, "nhà" ở Café. Mẫu để thử local.
export const GUESTS = [
  { name: 'Hậu', joinedAt: 1, skin: '#e8b98a', hair: '#2b2b2b' },
  { name: 'Lan', joinedAt: 2, skin: '#f5d3b5', hair: '#4a2c1d' },
];

// history: chuỗi người đã chạm vào task theo thứ tự thời gian -> dùng để vẽ dây liên kết.
export const TASKS = [
  {
    id: 'T-101', title: 'Onboarding flow mới cho người dùng', status: 'in_progress', priority: 'high', assignee: 'dev1',
    desc: 'Rút ngắn onboarding từ 5 bước xuống 3 bước, thêm đăng nhập nhanh.',
    history: [
      { m: 'hop', act: 'Đề xuất ý tưởng', date: '01/10' },
      { m: 'ba1', act: 'Viết user story', date: '03/10' },
      { m: 'pm1', act: 'Đưa vào Sprint 21', date: '05/10' },
      { m: 'ds1', act: 'Thiết kế UI/UX', date: '09/10' },
      { m: 'pdm', act: 'Duyệt thiết kế', date: '11/10' },
      { m: 'em', act: 'Chia task kỹ thuật', date: '12/10' },
      { m: 'dev2', act: 'Làm API', date: '14/10' },
      { m: 'dev1', act: 'Implement frontend', date: '16/10' },
    ],
  },
  {
    id: 'T-102', title: 'Thanh toán bằng QR code', status: 'review', priority: 'high', assignee: 'qc3',
    desc: 'Tích hợp VietQR cho luồng checkout, hỗ trợ 20+ ngân hàng.',
    history: [
      { m: 'ba1', act: 'Phân tích nghiệp vụ', date: '25/09' },
      { m: 'pm1', act: 'Lên kế hoạch', date: '27/09' },
      { m: 'ds2', act: 'Thiết kế màn hình', date: '30/09' },
      { m: 'pdm', act: 'Review flow thanh toán', date: '02/10' },
      { m: 'dev3', act: 'Implement UI', date: '06/10' },
      { m: 'dev3', act: 'Tích hợp cổng thanh toán', date: '10/10' },
      { m: 'em', act: 'Review code bảo mật', date: '13/10' },
      { m: 'qc3', act: 'Kiểm thử E2E', date: '17/10' },
    ],
  },
  {
    id: 'T-103', title: 'Dashboard báo cáo doanh thu', status: 'done', priority: 'medium', assignee: 'pm1',
    desc: 'Dashboard realtime cho team kinh doanh, lọc theo khu vực.',
    history: [
      { m: 'hop', act: 'Định hướng KPI', date: '05/09' },
      { m: 'ba1', act: 'Đặc tả số liệu', date: '08/09' },
      { m: 'ds1', act: 'Thiết kế chart', date: '12/09' },
      { m: 'dev2', act: 'Implement', date: '18/09' },
      { m: 'qc2', act: 'Test số liệu', date: '24/09' },
      { m: 'pm1', act: 'Nghiệm thu & release', date: '27/09' },
    ],
  },
  {
    id: 'T-104', title: 'Fix lỗi đăng nhập Google trên iOS', status: 'in_progress', priority: 'high', assignee: 'dev3',
    desc: 'Người dùng iOS 18 bị kẹt ở màn hình callback.',
    history: [
      { m: 'qc1', act: 'Phát hiện bug', date: '15/10' },
      { m: 'pm1', act: 'Đánh giá mức ưu tiên', date: '15/10' },
      { m: 'em', act: 'Phân công xử lý gấp', date: '15/10' },
      { m: 'dev3', act: 'Điều tra & fix', date: '16/10' },
    ],
  },
  {
    id: 'T-105', title: 'Design system v2', status: 'in_progress', priority: 'medium', assignee: 'ds1',
    desc: 'Chuẩn hoá token màu, typography, bộ component dùng chung.',
    history: [
      { m: 'hop', act: 'Phê duyệt roadmap', date: '20/09' },
      { m: 'pdm', act: 'Lên kế hoạch design system', date: '22/09' },
      { m: 'ds2', act: 'Audit component cũ', date: '24/09' },
      { m: 'ds3', act: 'Vẽ lại bộ icon', date: '28/09' },
      { m: 'ds1', act: 'Xây bộ token mới', date: '02/10' },
      { m: 'dev3', act: 'Đồng bộ code component', date: '12/10' },
      { m: 'pdm', act: 'Review & tinh chỉnh', date: '18/10' },
    ],
  },
  {
    id: 'T-106', title: 'Push notification theo hành vi', status: 'todo', priority: 'medium', assignee: 'pm1',
    desc: 'Gửi thông báo cá nhân hoá dựa trên hành vi xem sản phẩm.',
    history: [
      { m: 'ba1', act: 'Nghiên cứu use case', date: '17/10' },
      { m: 'em', act: 'Đánh giá kỹ thuật', date: '18/10' },
      { m: 'dev5', act: 'Spike Firebase Messaging', date: '18/10' },
      { m: 'pm1', act: 'Ước lượng effort', date: '19/10' },
    ],
  },
  {
    id: 'T-107', title: 'Tối ưu hiệu năng app', status: 'review', priority: 'medium', assignee: 'qc4',
    desc: 'Giảm thời gian load trang chủ xuống dưới 1.5s.',
    history: [
      { m: 'em', act: 'Đặt mục tiêu hiệu năng', date: '28/09' },
      { m: 'dev1', act: 'Lazy load & cache', date: '03/10' },
      { m: 'dev5', act: 'Tối ưu query', date: '08/10' },
      { m: 'qc4', act: 'Đo hiệu năng', date: '18/10' },
    ],
  },
  {
    id: 'T-108', title: 'Trang hồ sơ người dùng', status: 'done', priority: 'low', assignee: 'pm1',
    desc: 'Cho phép đổi avatar, thông tin cá nhân, địa chỉ.',
    history: [
      { m: 'ba1', act: 'Viết requirement', date: '01/09' },
      { m: 'ds2', act: 'Thiết kế', date: '05/09' },
      { m: 'pdm', act: 'Duyệt thiết kế', date: '06/09' },
      { m: 'dev3', act: 'Implement', date: '11/09' },
      { m: 'qc1', act: 'Test', date: '16/09' },
      { m: 'pm1', act: 'Release', date: '18/09' },
    ],
  },
  {
    id: 'T-109', title: 'Tích hợp chatbot CSKH', status: 'todo', priority: 'low', assignee: 'ba1',
    desc: 'Chatbot trả lời câu hỏi thường gặp, chuyển tiếp sang nhân viên.',
    history: [
      { m: 'hop', act: 'Đề xuất', date: '18/10' },
      { m: 'ba1', act: 'Khảo sát giải pháp', date: '20/10' },
      { m: 'dev6', act: 'Làm PoC chatbot', date: '21/10' },
    ],
  },
  {
    id: 'T-110', title: 'Hỗ trợ đa ngôn ngữ (i18n)', status: 'in_progress', priority: 'medium', assignee: 'qc2',
    desc: 'Thêm tiếng Anh, chuẩn bị cho thị trường khu vực.',
    history: [
      { m: 'ba1', act: 'Liệt kê chuỗi cần dịch', date: '07/10' },
      { m: 'pm1', act: 'Chia task', date: '08/10' },
      { m: 'dev3', act: 'Tách string & setup i18n', date: '13/10' },
      { m: 'qc2', act: 'Kiểm tra bản dịch', date: '20/10' },
    ],
  },
  {
    id: 'T-111', title: 'Bộ test tự động cho checkout', status: 'in_progress', priority: 'high', assignee: 'qc4',
    desc: 'Viết bộ test E2E chạy trên CI cho toàn bộ luồng mua hàng.',
    history: [
      { m: 'em', act: 'Đề xuất tự động hoá', date: '06/10' },
      { m: 'qc3', act: 'Viết test case', date: '09/10' },
      { m: 'dev6', act: 'Setup CI', date: '13/10' },
      { m: 'qc4', act: 'Viết script Playwright', date: '17/10' },
    ],
  },
  {
    id: 'T-112', title: 'Redesign trang chủ', status: 'review', priority: 'medium', assignee: 'pdm',
    desc: 'Làm mới trang chủ theo design system v2, tăng tỉ lệ click banner.',
    history: [
      { m: 'hop', act: 'Đặt mục tiêu chuyển đổi', date: '03/10' },
      { m: 'ds1', act: 'Thiết kế 3 phương án', date: '10/10' },
      { m: 'ds3', act: 'Thiết kế banner & illustration', date: '13/10' },
      { m: 'qc1', act: 'Test usability', date: '15/10' },
      { m: 'pdm', act: 'Chọn phương án cuối', date: '19/10' },
    ],
  },
  {
    id: 'T-113', title: 'Fix crash khi upload ảnh', status: 'in_progress', priority: 'high', assignee: 'dev1',
    desc: 'App crash trên Android 10 khi upload ảnh lớn hơn 10MB.',
    history: [
      { m: 'qc1', act: 'Báo bug', date: '18/10' },
      { m: 'em', act: 'Giao xử lý gấp', date: '18/10' },
      { m: 'dev1', act: 'Đang fix', date: '19/10' },
    ],
  },
  {
    id: 'T-114', title: 'Refactor module giỏ hàng', status: 'review', priority: 'medium', assignee: 'dev1',
    desc: 'Tách logic giỏ hàng khỏi UI để dễ test và tái sử dụng.',
    history: [
      { m: 'em', act: 'Đề xuất refactor', date: '10/10' },
      { m: 'dev1', act: 'Refactor & mở PR', date: '17/10' },
    ],
  },
  {
    id: 'T-115', title: 'Tích hợp Sentry theo dõi lỗi', status: 'todo', priority: 'low', assignee: 'dev1',
    desc: 'Gắn Sentry cho web và mobile, cấu hình cảnh báo qua Slack.',
    history: [
      { m: 'em', act: 'Tạo task', date: '19/10' },
      { m: 'dev1', act: 'Nhận task', date: '20/10' },
    ],
  },
  {
    id: 'T-116', title: 'Dark mode cho app', status: 'in_progress', priority: 'medium', assignee: 'dev1',
    desc: 'Hỗ trợ giao diện tối dựa trên design system v2.',
    history: [
      { m: 'pdm', act: 'Định hướng thiết kế', date: '08/10' },
      { m: 'ds2', act: 'Thiết kế bảng màu tối', date: '12/10' },
      { m: 'dev1', act: 'Implement theme', date: '18/10' },
    ],
  },
  {
    id: 'T-117', title: 'Guideline motion & animation', status: 'in_progress', priority: 'low', assignee: 'pdm',
    desc: 'Chuẩn hoá thời lượng, easing và các mẫu chuyển động.',
    history: [
      { m: 'hop', act: 'Yêu cầu chuẩn hoá', date: '14/10' },
      { m: 'pdm', act: 'Soạn guideline', date: '19/10' },
    ],
  },
];
