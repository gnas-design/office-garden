// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Chuyển dữ liệu từ mọi nguồn (Jira, Linear, API riêng) về một schema chung mà frontend dùng:
//   members: [{ id, name, role, skin, hair }]
//   tasks:   [{ id, title, status, priority, assignee, desc, history: [{ m, act, date }] }]
import { ROLES, defaultLook } from '../src/data.js';

// Ngày `dd/mm` theo giờ Việt Nam (UTC+7, không có giờ mùa hè) dù runtime chạy múi nào: Convex chạy UTC nên trước đây
// việc làm lúc 00:00–07:00 giờ VN hiện lùi 1 ngày. Cộng thẳng 7 giờ rồi đọc theo UTC, khỏi phụ thuộc dữ liệu múi giờ của Intl.
const VN_OFFSET_MS = 7 * 3600_000;
export function formatDate(iso) {
  if (!iso) return '';
  if (/^\d{2}\/\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const vn = new Date(d.getTime() + VN_OFFSET_MS);
  return `${String(vn.getUTCDate()).padStart(2, '0')}/${String(vn.getUTCMonth() + 1).padStart(2, '0')}`;
}

// So khớp tên không phân biệt hoa thường và dấu tiếng Việt: "Quân" == "quan", "Đức" == "duc".
const fold = (v) => String(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();

// Sổ nhân sự: gom mọi người xuất hiện trong task, gán role/văn phòng theo team.config.json.
// Một rule trong config có thể khớp theo id, email, tên đầy đủ hoặc tên hiển thị (không phân biệt hoa thường, dấu).
// Rule có "name" = thành viên khai báo sẵn -> luôn có mặt trong văn phòng, kể cả khi chưa có task.
export function createRegistry(config) {
  const people = new Map();
  const rules = (config.members || []).map((r, i) => ({ ...r, i, match: fold(r.match), used: false }));
  const defaultRole = config.defaultRole || 'dev';
  const validRole = (r) => (r === 'ignore' || ROLES[r] ? r : defaultRole);

  const findRule = (keys) => {
    const ks = keys.filter(Boolean).map(fold);
    return rules.find((r) => ks.includes(r.match));
  };

  function create(mapKey, { name, role, office, declared, rule, source }) {
    const p = {
      id: `p${people.size + 1}`,
      name,
      role: validRole(role),
      office: office || undefined,
      ...defaultLook(String(mapKey)),
      declared, rule, source,
    };
    people.set(mapKey, p);
    return p;
  }

  for (const r of rules) {
    if (r.name && r.role !== 'ignore') create(`rule:${r.i}`, { name: r.name, role: r.role, office: r.office, declared: true, rule: r });
  }

  // Trả về id nội bộ của người đó, hoặc null nếu không xác định / bị ignore.
  // role: role do nguồn dữ liệu gợi ý (rule trong config vẫn được ưu tiên hơn).
  function person({ key, name, alias, email, role, office, declared = false } = {}) {
    key = key || email || name || alias;
    if (!key) return null;
    const rule = findRule([key, email, name, alias]);
    const mapKey = rule ? `rule:${rule.i}` : `key:${key}`;
    let p = people.get(mapKey);
    if (!p) {
      p = create(mapKey, {
        name: rule?.name || alias || name || email || String(key),
        // onlyDeclared: ai không có trong team.config.json thì ẩn khỏi văn phòng.
        role: rule?.role || (config.onlyDeclared ? 'ignore' : role || defaultRole),
        office: rule?.office || office,
        declared,
        rule,
      });
    }
    if (rule) rule.used = true;
    p.source ||= { key, name, alias, email };
    if (declared) p.declared = true;
    return p.role === 'ignore' ? null : p.id;
  }

  const publicFields = ({ id, name, role, office, skin, hair }) => ({ id, name, role, office, skin, hair });
  return {
    person,
    members: () => [...people.values()].filter((p) => p.role !== 'ignore').map((p) => ({ ...publicFields(p), declared: p.declared })),
    // Dùng cho `npm run check`: ai khớp rule nào, rule nào chưa khớp ai.
    report: () => ({ people: [...people.values()], unusedRules: rules.filter((r) => !r.used) }),
  };
}

const REVIEW_RE = /review|qa|test|kiểm|verify|uat/i;

export function mapStatus(name, category, config) {
  const custom = config.statusMap?.[name];
  if (custom) return custom;
  if (category === 'todo' || category === 'done') return category;
  return REVIEW_RE.test(name || '') ? 'review' : 'in_progress';
}

// Gộp các bước liên tiếp do cùng một người làm để dây liên kết gọn hơn.
function compactHistory(history) {
  const out = [];
  for (const h of history) {
    if (!h.m) continue;
    const prev = out.at(-1);
    if (prev && prev.m === h.m) {
      prev.acts.push(h.act);
      prev.date = h.date;
    } else out.push({ m: h.m, acts: [h.act], date: h.date });
  }
  return out.map(({ m, acts, date }) => ({
    m,
    act: acts.length > 2 ? `${acts[0]} … ${acts.at(-1)}` : acts.join(' · '),
    date: formatDate(date),
  }));
}

export function finalize(source, rawTasks, registry, config) {
  const tasks = rawTasks
    .map((t) => {
      // onlyAssignedToMembers: bỏ task chưa giao ai hoặc giao cho người không có trong văn phòng.
      if (config.onlyAssignedToMembers && !t.assignee) return null;
      const history = compactHistory(t.history);
      if (!history.length) return null;
      return {
        id: String(t.id),
        title: t.title || '(Không có tiêu đề)',
        status: ['todo', 'in_progress', 'review', 'done'].includes(t.status) ? t.status : 'in_progress',
        priority: ['high', 'medium', 'low'].includes(t.priority) ? t.priority : 'medium',
        desc: (t.desc || '').trim().slice(0, 280),
        assignee: t.assignee || history.at(-1).m,
        history,
      };
    })
    .filter((t) => t && (config.includeDone || t.status !== 'done'))
    .slice(0, config.maxTasks || 60);

  // Giữ người xuất hiện trong các task còn lại, hoặc được nguồn dữ liệu khai báo rõ ràng.
  const used = new Set(tasks.flatMap((t) => [t.assignee, ...t.history.map((h) => h.m)]));
  const members = registry.members().filter((m) => used.has(m.id) || m.declared).map(({ declared, ...m }) => m);
  const settings = { overloadAt: Number(config.overloadAt) || 4 };
  return { source, fetchedAt: new Date().toISOString(), settings, members, tasks };
}
