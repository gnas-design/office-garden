// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Linear GraphQL API. Lịch sử task lấy từ issue.history: người tạo, đổi assignee, đổi trạng thái.
// Mặc định chỉ lấy task chưa xong: To do (unstarted) + đang làm/review (started).
import { mapStatus } from '../normalize.js';
import { ROLES } from '../../src/data.js';

const QUERY = `
query Issues($filter: IssueFilter, $after: String, $first: Int) {
  issues(filter: $filter, first: $first, after: $after, orderBy: updatedAt) {
    pageInfo { hasNextPage endCursor }
    nodes {
      identifier title description priority createdAt
      state { name type }
      assignee { id name displayName email }
      creator { id name displayName email }
      history(first: 50) {
        nodes {
          createdAt
          actor { id name displayName email }
          toAssignee { id name displayName email }
          toState { name }
        }
      }
    }
  }
}`;

// Sub-task (issue con) của task dự án (team CTO): lấy riêng một lượt, gom theo task cha. Sub-task thường nằm ở team khác
// (ENG, DES, PM…) nên không lọc theo team của chính nó. Chỉ lấy sub-task chưa xong + đã xong trong SUBTASK_DONE_DAYS ngày.
const SUB_QUERY = `
query Subtasks($filter: IssueFilter, $after: String) {
  issues(filter: $filter, first: 100, after: $after) {
    pageInfo { hasNextPage endCursor }
    nodes { createdAt state { type } assignee { id name displayName email } parent { identifier } }
  }
}`;
const MAX_SUBTASKS = 3000;
const SUBTASK_DONE_DAYS = 90; // sub-task đã xong chỉ tính nếu xong trong bấy nhiêu ngày (không kéo cả lịch sử mấy năm)

const PRIORITY = { 0: 'low', 1: 'high', 2: 'high', 3: 'medium', 4: 'low' };
const CATEGORY = { triage: 'todo', backlog: 'todo', unstarted: 'todo', started: 'in_progress', completed: 'done' };

export async function fetchLinear(env, config, registry) {
  if (!env.LINEAR_API_KEY) throw new Error('Thiếu LINEAR_API_KEY trong .env');
  // Loại state lấy về: triage, backlog, unstarted, started, completed, canceled.
  const types = (env.LINEAR_STATE_TYPES || 'unstarted,started').split(',').map((s) => s.trim()).filter(Boolean);
  const filter = { state: { type: { in: types } } };
  // LINEAR_TEAM_KEY: chỉ lấy các team này · LINEAR_EXCLUDE_TEAMS: bỏ các team này (ví dụ TC).
  const list = (v) => (v || '').split(',').map((x) => x.trim()).filter(Boolean);
  const include = list(env.LINEAR_TEAM_KEY), exclude = list(env.LINEAR_EXCLUDE_TEAMS);
  if (include.length || exclude.length) {
    filter.team = { key: { ...(include.length && { in: include }), ...(exclude.length && { nin: exclude }) } };
  }
  if (env.LINEAR_DAYS) {
    filter.updatedAt = { gt: new Date(Date.now() - Number(env.LINEAR_DAYS) * 864e5).toISOString() };
  }
  const max = config.maxTasks || 60;

  const fetchIssues = async (f, limit) => {
    const out = [];
    let after = null;
    do {
      const res = await fetch('https://api.linear.app/graphql', {
        method: 'POST',
        headers: { Authorization: env.LINEAR_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: QUERY, variables: { filter: f, after, first: Math.min(50, limit - out.length) } }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.errors) {
        throw new Error(`Linear lỗi ${res.status}: ${JSON.stringify(data.errors || data).slice(0, 300)}`);
      }
      const page = data.data.issues;
      out.push(...page.nodes);
      after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
    } while (after && out.length < limit);
    return out;
  };

  // Chỉ lấy task giao cho người trong văn phòng: lọc luôn trên Linear theo email trong team.config.json. Bỏ role không dùng Linear
  // (ROLES[role].noTasks: HR, Marketing) để mỗi lần đồng bộ không tốn thêm request (maxTodoPerPerson gọi riêng từng email).
  const emails = config.onlyAssignedToMembers
    ? (config.members || []).filter((r) => r.role !== 'ignore' && !ROLES[r.role]?.noTasks && String(r.match).includes('@')).map((r) => String(r.match).toLowerCase())
    : [];
  if (emails.length) filter.assignee = { email: { in: emails } };

  // Task dự án (CTO): ai làm sub-task bên trong cũng được nối dây. Chạy song song với truy vấn chính; được ăn cả ngã về
  // không (lỗi giữa chừng thì bỏ hết, không để số sub-task dở dang làm hash task đổi qua lại). Lỗi không làm hỏng lần đồng bộ.
  const projectTeam = config.projectTeam || 'CTO';
  const subFilter = {
    parent: { team: { key: { eq: projectTeam } } },
    or: [
      { state: { type: { in: ['triage', 'backlog', 'unstarted', 'started'] } } },
      { completedAt: { gt: new Date(Date.now() - SUBTASK_DONE_DAYS * 864e5).toISOString() } },
    ],
  };
  const subtasksPromise = (async () => {
    const out = {};
    try {
      let after = null, n = 0;
      do {
        const res = await fetch('https://api.linear.app/graphql', {
          method: 'POST',
          headers: { Authorization: env.LINEAR_API_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: SUB_QUERY, variables: { after, filter: subFilter } }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.errors) throw new Error(`Linear lỗi ${res.status}: ${JSON.stringify(data.errors || data).slice(0, 200)}`);
        const page = data.data.issues;
        for (const sub of page.nodes) if (sub.parent) (out[sub.parent.identifier] ||= []).push(sub);
        n += page.nodes.length;
        after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
        if (after && n >= MAX_SUBTASKS) console.warn(`Sub-task vượt ${MAX_SUBTASKS}, bỏ phần còn lại`);
      } while (after && n < MAX_SUBTASKS);
      return out;
    } catch (err) {
      console.warn('Không lấy được sub-task:', err?.message || err);
      return {};
    }
  })();

  let issues;
  const todoCap = Number(config.maxTodoPerPerson) || 0;
  if (todoCap && emails.length && types.includes('unstarted')) {
    // Task đang làm: lấy hết. Task To do: mỗi người tối đa todoCap task cập nhật gần nhất,
    // để một người có hàng trăm task To do không lấn hết người khác.
    const others = types.filter((t) => t !== 'unstarted');
    const [doing, ...todos] = await Promise.all([
      others.length ? fetchIssues({ ...filter, state: { type: { in: others } } }, max) : [],
      ...emails.map((email) => fetchIssues({ ...filter, state: { type: { eq: 'unstarted' } }, assignee: { email: { eq: email } } }, todoCap)),
    ]);
    issues = [...doing, ...todos.flat()];
  } else {
    issues = await fetchIssues(filter, max);
  }

  const subsByParent = await subtasksPromise;
  const who = (u) => (u ? registry.person({ key: u.id, name: u.name, alias: u.displayName, email: u.email }) : null);

  // Mỗi người làm sub-task = một bước "Sub-task: n (k chưa xong)", ngày = sub-task đầu tiên của người đó.
  const subtaskSteps = (id) => {
    const groups = new Map();
    for (const sub of subsByParent[id] || []) {
      const m = who(sub.assignee);
      if (!m) continue;
      const g = groups.get(m) || { m, n: 0, open: 0, first: sub.createdAt };
      g.n++;
      if (sub.state?.type !== 'completed') g.open++;
      if (sub.createdAt < g.first) g.first = sub.createdAt;
      groups.set(m, g);
    }
    return [...groups.values()].map((g) => ({ m: g.m, act: `Sub-task: ${g.n}${g.open ? ` (${g.open} chưa xong)` : ' (xong hết)'}`, date: g.first }));
  };

  return issues
    .filter((i) => i.state?.type !== 'canceled' && (config.includeDone || i.state?.type !== 'completed'))
    .map((i) => {
      const history = [{ m: who(i.creator), act: 'Tạo task', date: i.createdAt }];
      const steps = [];
      const events = [...(i.history?.nodes || [])].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      for (const e of events) {
        if (e.toAssignee) steps.push({ m: who(e.toAssignee), act: 'Nhận task', date: e.createdAt });
        if (e.toState) steps.push({ m: who(e.actor), act: `Chuyển → ${e.toState.name}`, date: e.createdAt });
      }
      // Sub-task trộn vào giữa hành trình theo thời gian; sub-task cũ hơn task cha (gắn vào sau) tính từ ngày tạo task cha,
      // để "Tạo task" luôn là bước đầu. Sort ổn định: cùng ngày giữ thứ tự cũ.
      const subs = subtaskSteps(i.identifier).map((st) => (st.date < i.createdAt ? { ...st, date: i.createdAt } : st));
      if (subs.length) { steps.push(...subs); steps.sort((a, b) => new Date(a.date) - new Date(b.date)); }
      history.push(...steps);
      // Người đang phụ trách chưa có trong hành trình: thêm ở CUỐI (dây nối kết thúc ở người đang giữ task).
      const assignee = who(i.assignee);
      if (assignee && !history.some((h) => h.m === assignee)) history.push({ m: assignee, act: 'Đang phụ trách', date: history.at(-1).date });

      return {
        id: i.identifier,
        title: i.title,
        status: mapStatus(i.state?.name, CATEGORY[i.state?.type], config),
        priority: PRIORITY[i.priority] || 'medium',
        desc: i.description || '',
        assignee,
        history,
      };
    });
}
