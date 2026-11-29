// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Lưu ở máy người chơi: localStorage 'snake2048' = { v: 1, best, hints, runs, wk, wkBest } (wk / wkBest: kỳ top 3 tuần và điểm cao nhất đã gửi trong kỳ). Chỉ file này đụng tới nơi lưu.
const KEY = 'snake2048';
const num = (x, d = 0) => (Number.isFinite(+x) ? +x : d);
export const defaults = () => ({ v: 1, best: 0, hints: {}, runs: 0, wk: 0, wkBest: 0 });
export function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || raw.v !== 1 || typeof raw !== 'object') return defaults();
    const hints = {}; if (raw.hints && typeof raw.hints === 'object') for (const [k, v] of Object.entries(raw.hints)) if (v === true || v === 1) hints[k] = true;
    return { v: 1, best: Math.max(0, Math.min(999999, num(raw.best) | 0)), hints, runs: Math.max(0, num(raw.runs) | 0), wk: Math.max(0, num(raw.wk)), wkBest: Math.max(0, num(raw.wkBest) | 0) };
  } catch { return defaults(); }
}
export function save(d) { try { localStorage.setItem(KEY, JSON.stringify({ ...d, v: 1 })); return true; } catch { return false; } }
