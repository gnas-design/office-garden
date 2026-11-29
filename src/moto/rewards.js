// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Xu thưởng sau cuộc đua: theo hạng, đòn trúng, hạ đối thủ; trừ tiền sửa xe (tối đa 30 % Xu thưởng). Thuần số liệu, không DOM.
import { REWARDS, TIERS, TRACKS } from './data.js';

export function computeRewards({ rank = 8, hits = 0, kos = 0, wear = 0 } = {}) {
  const lines = [{ label: `Về hạng ${rank}`, xu: REWARDS.rank[rank - 1] ?? 100 }];
  if (hits > 0) lines.push({ label: `Đòn trúng ×${hits}`, xu: hits * REWARDS.hit });
  if (kos > 0) lines.push({ label: `Hạ đối thủ ×${kos}`, xu: kos * REWARDS.ko });
  const gross = lines.reduce((s, l) => s + l.xu, 0);
  const repair = Math.min(Math.round(Math.max(0, wear) * REWARDS.repairPerWear), Math.floor(gross * REWARDS.repairCap));
  if (repair > 0) lines.push({ label: 'Sửa xe', xu: -repair });
  return { lines, gross, repair, total: gross - repair };
}

// Lên hạng: về top 3 ở MỌI đường đã mở (ở hạng hiện tại) thì lên hạng. Ghi nhận bục top 3 vào data.top3[đường] = hạng lúc đạt.
// Trả { up, need: tên các đường còn thiếu top 3, opened: tên đường mới mở khi lên hạng }.
export function applyPodium(data, trackId, rank) {
  const out = { up: false, need: [], opened: [] };
  if (rank <= 3) data.top3 = { ...data.top3, [trackId]: Math.max(data.top3?.[trackId] | 0, data.tier) };
  if (data.tier >= TIERS.length) return out;
  out.need = TRACKS.filter((t) => t.tier <= data.tier && (data.top3?.[t.id] | 0) < data.tier).map((t) => t.name);
  if (!out.need.length) { data.tier++; out.up = true; out.opened = TRACKS.filter((t) => t.tier === data.tier).map((t) => t.name); }
  return out;
}
