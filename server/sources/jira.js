// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Jira Cloud REST API v3. Lịch sử task lấy từ changelog: người tạo, người được assign, người chuyển trạng thái.
import { mapStatus } from '../normalize.js';

const PRIORITY = { highest: 'high', high: 'high', medium: 'medium', low: 'low', lowest: 'low' };
const CATEGORY = { new: 'todo', indeterminate: 'in_progress', done: 'done' };

// Description của Jira v3 là Atlassian Document Format (JSON) -> lấy text thuần.
function adfText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text || '';
  return (node.content || []).map(adfText).join(node.type === 'paragraph' ? '\n' : ' ');
}

export async function fetchJira(env, config, registry) {
  const { JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN } = env;
  if (!JIRA_BASE_URL || !JIRA_EMAIL || !JIRA_API_TOKEN) {
    throw new Error('Thiếu JIRA_BASE_URL / JIRA_EMAIL / JIRA_API_TOKEN trong .env');
  }
  const base = JIRA_BASE_URL.replace(/\/$/, '');
  const auth = 'Basic ' + Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64');
  const jql = env.JIRA_JQL || 'updated >= -30d ORDER BY updated DESC';
  const max = config.maxTasks || 60;

  const issues = [];
  let nextPageToken;
  do {
    const res = await fetch(`${base}/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jql,
        maxResults: Math.min(50, max - issues.length),
        fields: ['summary', 'status', 'priority', 'assignee', 'creator', 'reporter', 'created', 'description'],
        expand: 'changelog',
        nextPageToken,
      }),
    });
    if (!res.ok) throw new Error(`Jira trả về ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = await res.json();
    issues.push(...(data.issues || []));
    nextPageToken = data.nextPageToken;
  } while (nextPageToken && issues.length < max);

  const who = (u) => (u ? registry.person({ key: u.accountId, name: u.displayName, email: u.emailAddress }) : null);

  return issues.map((issue) => {
    const f = issue.fields;
    const history = [{ m: who(f.creator || f.reporter), act: 'Tạo task', date: f.created }];
    const changes = [...(issue.changelog?.histories || [])].sort((a, b) => new Date(a.created) - new Date(b.created));
    for (const h of changes) {
      for (const item of h.items || []) {
        if (item.field === 'assignee' && item.to) {
          history.push({ m: registry.person({ key: item.to, name: item.toString }), act: 'Nhận task', date: h.created });
        } else if (item.field === 'status') {
          history.push({ m: who(h.author), act: `Chuyển → ${item.toString}`, date: h.created });
        }
      }
    }
    const assignee = who(f.assignee);
    if (assignee && !history.some((h) => h.m === assignee)) history.push({ m: assignee, act: 'Đang phụ trách', date: f.created });

    return {
      id: issue.key,
      title: f.summary,
      status: mapStatus(f.status?.name, CATEGORY[f.status?.statusCategory?.key], config),
      priority: PRIORITY[(f.priority?.name || '').toLowerCase()] || 'medium',
      desc: adfText(f.description),
      assignee,
      history,
    };
  });
}
