// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Lưu tiến trình ở máy người chơi (localStorage 'moto-save'). Chỉ file này đụng tới nơi lưu: sau này đổi sang Convex chỉ cần sửa load()/save().
const KEY = 'moto-save';
const VERSION = 1;
const num = (x, d = 0) => (Number.isFinite(+x) ? +x : d);

export const defaults = () => ({ v: VERSION, xu: 0, tier: 1, unlocked: ['coast'], owned: {}, equipped: {}, upgrades: {}, best: {}, top3: {}, track: 'coast', hints: {}, races: 0 });

// Đọc + làm sạch: sai phiên bản / hỏng / không có localStorage thì về mặc định, không bao giờ ném lỗi.
export function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || raw.v !== VERSION || typeof raw !== 'object') return defaults();
    const d = defaults();
    d.xu = Math.max(0, num(raw.xu) | 0);
    d.tier = Math.min(5, Math.max(1, num(raw.tier, 1) | 0));
    d.races = Math.max(0, num(raw.races) | 0);
    if (Array.isArray(raw.unlocked)) d.unlocked = [...new Set(['coast', ...raw.unlocked.filter((s) => typeof s === 'string')])];
    for (const k of ['owned', 'equipped', 'upgrades']) if (raw[k] && typeof raw[k] === 'object' && !Array.isArray(raw[k])) d[k] = raw[k];
    // làm sạch kiểu: kho xe / đồ là mảng chuỗi, chọn mặc là chuỗi, nâng cấp là số 0..2, vũ khí mang theo là số lượt 0..9
    const strs = (a) => (Array.isArray(a) ? [...new Set(a.filter((x) => typeof x === 'string'))] : []);
    d.owned = { bike: strs(d.owned.bike), gear: strs(d.owned.gear) }; // kho vũ khí của bản cũ (owned.weapon) bị bỏ qua khi đọc
    d.equipped = Object.fromEntries(Object.entries(d.equipped).filter(([k, v]) => k !== 'weapon' && (typeof v === 'string' || v === null)));
    d.upgrades = Object.fromEntries(Object.entries(d.upgrades).filter(([, v]) => v && typeof v === 'object').map(([b, st]) => [b, Object.fromEntries(Object.entries(st).map(([k, n]) => [k, Math.max(0, Math.min(2, num(n) | 0))]))]));
    if (raw.top3 && typeof raw.top3 === 'object') for (const [id, t] of Object.entries(raw.top3)) if (num(t) >= 1) d.top3[id] = Math.min(5, num(t) | 0);
    if (typeof raw.track === 'string') d.track = raw.track;
    if (raw.hints && typeof raw.hints === 'object') for (const [k, v] of Object.entries(raw.hints)) if (v === true) d.hints[k] = true;
    if (raw.best && typeof raw.best === 'object') for (const [id, t] of Object.entries(raw.best)) if (num(t) > 0) d.best[id] = num(t);
    return d;
  } catch { return defaults(); }
}

export function save(data) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...data, v: VERSION })); return true; } catch { return false; } // chế độ riêng tư / hết chỗ: bỏ qua, game vẫn chạy
}
