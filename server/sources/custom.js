// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// API riêng: trả về JSON dạng { members: [...], tasks: [...] } (xem để biết schema).
// role của member là tuỳ chọn — nếu thiếu sẽ lấy theo team.config.json.
export async function fetchCustom(env, config, registry) {
  if (!env.CUSTOM_API_URL) throw new Error('Thiếu CUSTOM_API_URL trong .env');
  const headers = { Accept: 'application/json' };
  if (env.CUSTOM_API_TOKEN) headers.Authorization = `Bearer ${env.CUSTOM_API_TOKEN}`;
  const res = await fetch(env.CUSTOM_API_URL, { headers });
  if (!res.ok) throw new Error(`API riêng trả về ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();

  const ids = new Map();
  for (const m of data.members || []) {
    ids.set(String(m.id), registry.person({ key: String(m.id), name: m.name, email: m.email, role: m.role, office: m.office, declared: true }));
  }
  const ref = (id) => (id == null ? null : ids.get(String(id)) ?? registry.person({ key: String(id) }));

  return (data.tasks || []).map((t) => ({
    id: t.id,
    title: t.title,
    status: ['todo', 'in_progress', 'review', 'done'].includes(t.status) ? t.status : 'in_progress',
    priority: t.priority,
    desc: t.desc || t.description || '',
    assignee: ref(t.assignee),
    history: (t.history || []).map((h) => ({ m: ref(h.m ?? h.member), act: h.act || h.action || '', date: h.date })),
  }));
}
