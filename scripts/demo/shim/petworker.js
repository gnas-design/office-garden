// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Office Garden demo: chạy chính Worker Vườn Pet / Nông Trại (pet-worker/src) ngay trong trình duyệt.
// D1 được thay bằng SQLite WASM (sql.js), dữ liệu giả gieo sẵn lúc mở lần đầu và lưu lại trong localStorage của người xem.
// Không có máy chủ nào: store.js gọi petFetch(Request) thay cho fetch(PET_URL + path). build-demo.mjs chép file này thành src/demo/petworker.js.
import worker from '../../pet-worker/src/index.js';
import { sign } from '../../pet-worker/src/token.js';
import { BREEDS } from '../../pet-worker/src/rules.js';
import { MEMBERS } from '../data.js';
import MIGRATIONS from './migrations.js'; // build-demo.mjs sinh: mọi migration trừ dữ liệu karaoke

const SQLJS = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/';
const SECRET = 'office-garden-demo-only';
const DB_KEY = 'office-garden-demo-db-v1';
const env = { DB: null, PET_AUD: 'pet-dev', PET_HMAC: SECRET, FARM_DUNG: '1', FARM_OPEN_AT: '', CONVEX_SITE_URL: 'about:blank', ALLOWED_ORIGINS: '', PET_FAKE_NOW: 0 };

export const emailOf = (name) => `${String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').replace(/[^\w]/g, '').toLowerCase() || 'guest'}@office-garden.demo`;
export async function tokenFor(name) {
  const iat = Math.floor((env.PET_FAKE_NOW || Date.now()) / 1000) - 60;
  return sign('v1.', { e: emailOf(name), n: String(name).slice(0, 40), m: 1, a: 0, aud: 'pet-dev', iat, exp: iat + 7 * 24 * 3600 }, SECRET);
}

// ---------- D1 tối thiểu trên sql.js ----------
const norm = (v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);
class Stmt {
  constructor(d, sql, params = []) { this.d = d; this.sql = sql; this.params = params; }
  bind(...a) { return new Stmt(this.d, this.sql, a.map(norm)); }
  _exec() {
    const s = this.d.db.prepare(this.sql);
    try { if (this.params.length) s.bind(this.params); const rows = []; while (s.step()) rows.push(s.getAsObject()); return { results: rows, success: true, meta: { changes: this.d.db.getRowsModified() } }; }
    finally { s.free(); }
  }
  async first(col) { const r = this._exec().results[0]; return r ? (col ? r[col] : r) : null; }
  async all() { return this._exec(); }
  async run() { const r = this._exec(); this.d.dirty(); return r; }
  async raw() { return this._exec().results.map((r) => Object.values(r)); }
}
class D1 {
  constructor(db) { this.db = db; this.t = null; }
  prepare(sql) { return new Stmt(this, sql); }
  async batch(stmts) {
    this.db.exec('BEGIN');
    try { const out = stmts.map((s) => s._exec()); this.db.exec('COMMIT'); this.dirty(); return out; }
    catch (e) { try { this.db.exec('ROLLBACK'); } catch { /* đã lùi */ } throw e; }
  }
  async exec(sql) { this.db.exec(sql); this.dirty(); return { count: 1 }; }
  dirty() { clearTimeout(this.t); this.t = setTimeout(() => save(this.db), 1500); }
}
function save(db) {
  try {
    const u8 = db.export(); let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    localStorage.setItem(DB_KEY, btoa(s)); localStorage.setItem(DB_KEY + ':at', String(Date.now()));
  } catch { /* riêng tư / đầy: chỉ giữ trong phiên */ }
}
function loadSaved() {
  try { const b = localStorage.getItem(DB_KEY); if (!b) return null; return Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); } catch { return null; }
}
function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.crossOrigin = 'anonymous'; s.onload = res; s.onerror = () => rej(new Error('sql.js')); document.head.appendChild(s); });
}

// ---------- Gọi Worker ----------
async function call(name, method, path, body) {
  const headers = { Authorization: `Bearer ${await tokenFor(name)}` };
  if (body) headers['Content-Type'] = 'application/json';
  const res = await worker.fetch(new Request('https://pet.demo' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
  const d = await res.json().catch(() => ({}));
  if (!res.ok) console.info('[demo seed]', name, path, res.status, d.error);
  return d;
}
const aid = () => Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 6);

// Gieo dữ liệu giả: pet của đồng nghiệp (nhận nuôi ~1 ngày trước nên đã đói / có phân), ví 🪷, ruộng đã gieo vài giờ trước.
const PET_NAMES = ['Mochi', 'Bơ', 'Su Kem', 'Lu Lu', 'Bông', 'Mít', 'Nhãn', 'Vện', 'Hồng Hồng', 'Bé Nút', 'Tofu', 'Khoai', 'Mướp', 'Bắp'];
async function seed() {
  const db = env.DB, now = Date.now();
  const people = ['SangLN', ...MEMBERS.map((m) => m.name).filter((n) => n !== 'SangLN')].slice(0, 13);
  const species = Object.keys(BREEDS).filter((s) => ['cat', 'dog', 'goose', 'pig'].includes(s));
  env.PET_FAKE_NOW = now - 2.5 * 3600e3;
  for (let i = 0; i < people.length; i++) {
    const sp = species[i % species.length], br = BREEDS[sp][Math.floor(i / species.length) % BREEDS[sp].length];
    await call(people[i], 'POST', '/adopt', { aid: aid(), species: sp, breed: br, name: PET_NAMES[i] });
  }
  await db.prepare('UPDATE players SET balance = ?').bind(800).run();
  // Ruộng: 7 người nhận ruộng, gieo vài luống từ 3–6 giờ trước.
  const farmers = people.slice(0, 8);
  for (let i = 0; i < farmers.length; i++) {
    env.PET_FAKE_NOW = now - (3 + (i % 4)) * 3600e3;
    if (farmers[i] === 'SangLN') { env.PET_FAKE_NOW = now - 2 * 3600e3; }
    await call(farmers[i], 'POST', '/farm/claim', { aid: aid(), plot: i + 1 });
    const crops = ['raumuong', 'caibap', 'hanhla', 'carot', 'raumuong', 'suhao'];
    await call(farmers[i], 'POST', '/farm/act', { aid: aid(), buy: true, acts: crops.map((c, k) => ({ do: 'plant', i: k, c })) });
  }
  env.PET_FAKE_NOW = 0;
}

let ready = null;
export function petReady() {
  return (ready ||= (async () => {
    if (!window.initSqlJs) await loadScript(SQLJS + 'sql-wasm.js');
    const SQL = await window.initSqlJs({ locateFile: (f) => "vendor/" + f });
    const saved = loadSaved();
    let db = null;
    if (saved) { try { db = new SQL.Database(saved); db.exec('SELECT count(*) FROM pets'); } catch { db = null; } }
    const fresh = !db;
    if (fresh) {
      db = new SQL.Database();
      for (const m of MIGRATIONS) db.exec(m);
    }
    env.DB = new D1(db);
    if (fresh) { await seed(); save(db); }
    return env;
  })());
}
export async function petFetch(req) { await petReady(); return worker.fetch(req, env); }
// Nút "đặt lại dữ liệu demo".
export function resetDemoData() { try { localStorage.removeItem(DB_KEY); } catch { /* bỏ qua */ } location.reload(); }
