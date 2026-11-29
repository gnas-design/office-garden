// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Va chạm & tìm đường cho nhân vật: tường kính, bàn ghế, máy game là "vật cản" (hình chữ nhật trên mặt sàn).
// - slide(): đi bằng phím, chạm vật cản thì trượt dọc theo cạnh thay vì xuyên qua.
// - path(): tự đi tới điểm (nút Về chỗ, 🏓, 💎…) bằng A* trên lưới ô, đi vòng qua tường và qua cửa.
import * as THREE from 'three';

const NEAR_GOAL = 5; // ô: không tới được ô đích thì chấp nhận ô tới được gần đích nhất trong bán kính này (path)

export function createNav(bounds, { cell = 0.4, radius = 0.35 } = {}) {
  const blockers = [], soft = []; // soft: vùng đi được nhưng A* né (hồ bơi) trừ khi xuất phát hoặc đích nằm trong
  const masks = []; // vùng đi được dạng hình cong (Đảo Đền: mặt đảo, cầu treo, thang cuốn): fn(x, z, r, grid) → true = chặn; grid = lúc dựng lưới A*
  const box3 = new THREE.Box3();
  let grid = null, cols = 0, rows = 0;

  const block = (x0, x1, z0, z1) => { const b = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) }; blockers.push(b); grid = null; return b; };
  const unblock = (b) => { const i = blockers.indexOf(b); if (i >= 0) { blockers.splice(i, 1); grid = null; } }; // gỡ vật cản tạm (đồ trang trí theo mùa)
  // Vật cản = khung bao của object (theo trục thế giới). shrink: co bớt để không chặn lối đi sát cạnh.
  const blockObject = (obj, shrink = 0.05) => {
    obj.updateWorldMatrix(true, true);
    box3.setFromObject(obj);
    if (box3.isEmpty()) return;
    block(box3.min.x + shrink, box3.max.x - shrink, box3.min.z + shrink, box3.max.z - shrink);
  };
  const blockCircle = (x, z, r) => block(x - r * 0.85, x + r * 0.85, z - r * 0.85, z + r * 0.85);
  const softBlock = (x0, x1, z0, z1) => { soft.push({ x0, x1, z0, z1 }); grid = null; };
  const inSoft = (x, z) => soft.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);

  const hits = (x, z, r, grid = false) => {
    if (x < bounds.x0 + r || x > bounds.x1 - r || z < bounds.z0 + r || z > bounds.z1 - r) return true;
    for (const b of blockers) if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return true;
    for (const f of masks) if (f(x, z, r, grid)) return true;
    return false;
  };
  const addMask = (f) => { masks.push(f); grid = null; };

  // Di chuyển từ `from` tới `to`; trả về điểm thực sự tới được (trượt theo cạnh vật cản).
  function slide(from, to, r = radius) {
    if (!hits(to.x, to.z, r)) return to;
    // Đang đứng lọt trong vật cản (vừa đứng dậy khỏi sofa, beanbag, máy tập…): trong lõi vật thì đi đâu cũng được để bước ra;
    // chỉ trong viền nới r (đứng sát mép, vào được bằng click / A*) thì chỉ cho đi khi không lún sâu thêm, nên không xuyên tường.
    const inside = (b, x, z, m = r) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m;
    const pen = (b, x, z) => Math.min(x - (b.x0 - r), b.x1 + r - x, z - (b.z0 - r), b.z1 + r - z);
    const around = blockers.filter((b) => inside(b, from.x, from.z));
    const ok = (x, z) => !(x < bounds.x0 + r || x > bounds.x1 - r || z < bounds.z0 + r || z > bounds.z1 - r) && !masks.some((f) => f(x, z, r, false))
      && blockers.every((b) => !inside(b, x, z) || (around.includes(b) && (inside(b, from.x, from.z, 0) || pen(b, x, z) <= pen(b, from.x, from.z) + 1e-9)));
    if (around.length && ok(to.x, to.z)) return to;
    // Trượt theo trục (giữ phím chéo vẫn đi dọc cạnh được), cùng luật trên.
    const a = new THREE.Vector3(to.x, 0, from.z);
    if (ok(a.x, a.z)) return a;
    const b = new THREE.Vector3(from.x, 0, to.z);
    if (ok(b.x, b.z)) return b;
    return from.clone();
  }

  function buildGrid() {
    cols = Math.ceil((bounds.x1 - bounds.x0) / cell);
    rows = Math.ceil((bounds.z1 - bounds.z0) / cell);
    grid = new Uint8Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = bounds.x0 + (i + 0.5) * cell, z = bounds.z0 + (j + 0.5) * cell;
      grid[j * cols + i] = hits(x, z, radius * 0.9, true) ? 1 : inSoft(x, z) ? 2 : 0;
    }
  }
  const toCell = (x, z) => [Math.min(cols - 1, Math.max(0, Math.floor((x - bounds.x0) / cell))), Math.min(rows - 1, Math.max(0, Math.floor((z - bounds.z0) / cell)))];
  const toWorld = (i, j) => new THREE.Vector3(bounds.x0 + (i + 0.5) * cell, 0, bounds.z0 + (j + 0.5) * cell);

  // Ô gần nhất không bị chặn (khi điểm đích nằm trong ghế / sát bàn).
  function nearestFree(i, j, allowSoft) {
    const free = (n) => grid[n] === 0 || (allowSoft && grid[n] === 2);
    if (free(j * cols + i)) return [i, j];
    for (let d = 1; d < 6; d++) for (let dj = -d; dj <= d; dj++) for (let di = -d; di <= d; di++) {
      const a = i + di, b = j + dj;
      if (a >= 0 && b >= 0 && a < cols && b < rows && free(b * cols + a)) return [a, b];
    }
    return [i, j];
  }

  // A* 8 hướng, không cắt góc qua vật cản. Trả về danh sách điểm (bỏ điểm thẳng hàng), hoặc null nếu không có đường.
  function pathCore(from, to) {
    const allowSoft = inSoft(from.x, from.z) || inSoft(to.x, to.z); // đang ở trong hồ hoặc đi xuống hồ thì bơi qua được
    const blocked = (n) => grid[n] === 1 || (grid[n] === 2 && !allowSoft);
    const [si, sj] = nearestFree(...toCell(from.x, from.z), allowSoft);
    const [gi, gj] = nearestFree(...toCell(to.x, to.z), allowSoft);
    const start = sj * cols + si, goal = gj * cols + gi;
    if (start === goal) return [to.clone()];
    const g = new Float32Array(cols * rows).fill(Infinity), came = new Int32Array(cols * rows).fill(-1), closed = new Uint8Array(cols * rows);
    g[start] = 0;
    const h = (n) => { const i = n % cols, j = (n / cols) | 0; return Math.hypot(i - gi, j - gj); };
    // Tập mở là heap nhị phân theo f (cho phép trùng ô: ô đã đóng thì bỏ qua khi lấy ra), nên duyệt hết lưới vẫn nhanh,
    // không cần trần số ô (trần cũ 6000 làm đường xa trên sàn rộng — vd. gym khi văn phòng có thêm hàng HR / Marketing — trả null).
    const heapN = [], heapF = [];
    const push = (n, fv) => {
      let i = heapN.length;
      heapN.push(n); heapF.push(fv);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= fv) break;
        heapN[i] = heapN[p]; heapF[i] = heapF[p]; i = p;
      }
      heapN[i] = n; heapF[i] = fv;
    };
    const pop = () => {
      const top = heapN[0], n = heapN.pop(), fv = heapF.pop();
      if (heapN.length) {
        let i = 0;
        for (;;) {
          const l = 2 * i + 1, r = l + 1;
          let m = i, mf = fv;
          if (l < heapN.length && heapF[l] < mf) { m = l; mf = heapF[l]; }
          if (r < heapN.length && heapF[r] < mf) { m = r; mf = heapF[r]; }
          if (m === i) break;
          heapN[i] = heapN[m]; heapF[i] = heapF[m]; i = m;
        }
        heapN[i] = n; heapF[i] = fv;
      }
      return top;
    };
    push(start, h(start));
    let found = false;
    while (heapN.length) {
      const cur = pop();
      if (closed[cur]) continue;
      if (cur === goal) { found = true; break; }
      closed[cur] = 1;
      const ci = cur % cols, cj = (cur / cols) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
        const n = nj * cols + ni;
        if (blocked(n) || closed[n]) continue;
        if (di && dj && (blocked(cj * cols + ni) || blocked(nj * cols + ci))) continue; // không cắt góc
        const ng = g[cur] + (di && dj ? 1.414 : 1);
        if (ng < g[n]) {
          g[n] = ng; came[n] = cur;
          push(n, ng + h(n));
        }
      }
    }
    // Không tới được đúng ô đích (đích kẹt giữa đồ đạc, ô lưới 0,4 rơi lệch khe — vd. beanbag trong góc ghế ở Café): A* đã duyệt hết
    // ô tới được (closed), lấy ô gần đích nhất trong NEAR_GOAL ô (≈ 2 m) làm điểm cuối lưới; đoạn cuối tới đúng đích là đi thẳng (điểm cuối = `to`).
    let end = goal;
    if (!found) {
      let best = -1, bd = NEAR_GOAL * NEAR_GOAL + 1e-6;
      for (let n = 0; n < closed.length; n++) {
        if (!closed[n]) continue;
        const di = (n % cols) - gi, dj = ((n / cols) | 0) - gj, dd = di * di + dj * dj;
        if (dd < bd) { bd = dd; best = n; }
      }
      if (best < 0) return null;
      end = best;
    }
    const cells = [];
    for (let n = end; n !== -1; n = came[n]) cells.push(n);
    cells.reverse();
    const pts = cells.map((n) => toWorld(n % cols, (n / cols) | 0));
    // Bỏ các điểm thẳng hàng cho đường mượt.
    const out = [];
    for (let k = 0; k < pts.length; k++) {
      if (k > 0 && k < pts.length - 1) {
        const a = pts[k - 1], b = pts[k], c = pts[k + 1];
        if (Math.sign(b.x - a.x) === Math.sign(c.x - b.x) && Math.sign(b.z - a.z) === Math.sign(c.z - b.z)) continue;
      }
      out.push(pts[k]);
    }
    // Kết thúc đúng điểm đích: đích nằm trong vật cản (ghế, bục) thì giữ ô tự do cuối rồi mới bước vào,
    // không thay thế nó (thay sẽ biến đoạn cuối thành đường chéo dài cắt xuyên vật bên cạnh).
    const last = out[out.length - 1];
    if (Math.hypot(to.x - last.x, to.z - last.z) < 0.45) out[out.length - 1] = to.clone(); else out.push(to.clone());
    // Đường có đi qua hồ: lòng hồ trống nên nối thẳng các điểm nhìn thấy nhau (A* 8 hướng ra bậc thang zigzag khi bơi chéo).
    // Chỉ áp cho đường qua hồ để đường trong văn phòng giữ nguyên như cũ.
    if (allowSoft && out.length > 2) {
      const clear = (a, b) => {
        const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (cell / 2));
        for (let k = 1; k < n; k++) { const t = k / n; if (hits(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, radius * 0.9)) return false; }
        return true;
      };
      if (!hits(from.x, from.z, radius * 0.9) && clear(from, out[1])) out[0] = new THREE.Vector3(from.x, 0, from.z); // bắt đầu từ chỗ đang đứng, khỏi gấp khúc về tâm ô
      const pulled = [out[0]];
      for (let i = 0; i < out.length - 1;) {
        let j = out.length - 1;
        while (j > i + 1 && !clear(out[i], out[j])) j--;
        pulled.push(out[j]);
        i = j;
      }
      return pulled;
    }
    return out;
  }

  // Xuất phát kẹt trong túi ô kín (đứng dậy từ beanbag giữa ghế bành và bàn trà…): A* chỉ duyệt được túi đó nên không ra.
  // Thử xuất phát từ các ô trống gần nhất trong NEAR_GOAL ô (gần trước, tối đa 16 ô); được thì bước thẳng ra ô đó trước.
  // Đoạn bước ra là đường thẳng nên có thể băng qua đồ quanh túi (túi kín thực tế chỉ có quanh đồ đạc của chỗ ngồi, không có túi kín giữa tường).
  function path(from, to) {
    if (!grid) buildGrid();
    const p = pathCore(from, to);
    if (p) return p;
    const allowSoft = inSoft(from.x, from.z) || inSoft(to.x, to.z);
    const [si, sj] = toCell(from.x, from.z), cand = [];
    for (let dj = -NEAR_GOAL; dj <= NEAR_GOAL; dj++) for (let di = -NEAR_GOAL; di <= NEAR_GOAL; di++) {
      const i = si + di, j = sj + dj, d2 = di * di + dj * dj;
      if (!d2 || d2 > NEAR_GOAL * NEAR_GOAL || i < 0 || j < 0 || i >= cols || j >= rows) continue;
      const v = grid[j * cols + i];
      if (v === 0 || (v === 2 && allowSoft)) cand.push([d2, i, j]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    for (const [, i, j] of cand.slice(0, 16)) {
      const q = toWorld(i, j), r = pathCore(q, to);
      if (r) return [q, ...r];
    }
    return null;
  }

  return { block, unblock, blockObject, blockCircle, softBlock, addMask, slide, path, hits, finalize: buildGrid };
}
