// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎤 Chấm điểm giọng hát từ mic, chỉ cách A. Tính hoàn toàn ở máy người hát
// KHÔNG ghi âm, không gửi âm thanh / mẫu cao độ đi đâu; chỉ số điểm 4 phần + số giây lên Worker khi hát hết bài. KHÔNG chấm đúng giai điệu bài (không có âm thanh gốc từ YouTube).
// Khung 50 ms (AnalyserNode, 2 048 mẫu, đã lọc dải ~200–3 500 Hz). Cao độ + độ rõ (clarity) bằng McLeod Pitch Method (pitchy, nạp lười ở ui.js; không có thì rơi về tự tương quan cũ). Thang 40 / 30 / 15 / 15 (backend chỉ kiểm parts cộng bằng score, 0–100):
// - Có giọng thật (40): % khung "giọng thật" = đủ to (RMS > ngưỡng nền) VÀ cao độ rõ (clarity ≥ 0,8, 100–1 100 Hz (nam trầm ~110 Hz tính là giọng thật; highpass 200 giữ nguyên vì hạ xuống 150–180 làm tiếng nói thường lên 57–58 > 55, mà pitchy vẫn bắt được 110 Hz nhờ họa âm bậc 2–3)) VÀ không vỡ mic (đỉnh < 0,98). Ồn / hét nhiễu / tiếng gió không tính. Đạt 50 % thời lượng là đủ 40.
// - Giữ nốt (30) = max(cách cũ, cách mượt) (nới 11/11: bản cũ cho 0 / 30 khi chủ sản phẩm hát bài nhanh gần rap trên mic laptop; chủ sản phẩm chốt "ko cho giảm điểm, chỉ tăng thôi" nên lấy max, không ai bị thấp hơn).
//   Cách cũ: độ lệch chuẩn cao độ (bán cung) trong cửa sổ 300 ms (60 %) + % cửa sổ độ lệch < 1 (40 %), trừ 0,5 mỗi cú nhảy > 5 bán cung trong ≤ 100 ms (tối đa 10), × w ("đủ lượng giọng").
//   Cách mượt: đo "độ mượt", không đo "đứng yên"; mỗi cửa sổ 300 ms lấy độ lệch TRUNG VỊ quanh trung vị cửa sổ (MAD, gập lệch quãng tám về 0) nên đổi nốt nhanh / vibrato / vài khung bắt nhầm
//   không làm hỏng cả cửa sổ: 60 % = clamp(1 − (MAD TB − 0,4) / 0,8), 40 % = % cửa sổ MAD < 0,75; KHÔNG trừ cú nhảy (nhảy quãng 4–5 là giai điệu thường). × w × g ("câu hát liền":
//   % khung giọng thật nằm trong đoạn liền ≥ 8 khung = 400 ms, bỏ qua hở ≤ 2 khung = phụ âm; g = clamp((% − 50 %) / 35 %)) để nói lảm nhảm từng tiếng rời không ăn phần thưởng mới.
// - Giọng rõ (15): 55 % = tỉ lệ khung đủ to mà là giọng thật (chống ồn / hét), 45 % = clarity trung bình (0,8 → 0,95); trừ 5 nếu > 5 % khung đủ to bị vỡ mic (ghé sát mic hét). Độ to KHÔNG được thưởng: âm lượng chỉ để lọc khung. Nhân cùng hệ số "đủ lượng giọng".
// - Hát hết bài (15): % bài đã chạy (IFrame API), từ 95 % là đủ.
export const PARTS = [40, 30, 15, 15], STAR_AT = [50, 65, 75, 85, 92];
export const stars = (s) => STAR_AT.filter((m) => s >= m).length;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const CL_MIN = 0.8, HZ_LO = 100, HZ_HI = 1100;
const median = (a) => { const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const fold = (d) => d - 12 * Math.round(d / 12); // lệch ≈ 1 / 2 quãng tám (bắt nhầm họa âm) coi như cùng nốt
export const MAD_OK = 0.4, MAD_SPAN = 0.8, MAD_HOLD = 0.75, RUN_MIN = 8, RUN_GAP = 2, PHR_LO = 0.5, PHR_SPAN = 0.35;

// Dự phòng khi không nạp được pitchy: tự tương quan chuẩn hoá trên 1 024 mẫu hạ tần ×2 → [hz, độ rõ]; r < 0,6 ⇒ [0, 0]. Dải 80–1 000 Hz.
export function pitchOf(buf, sr) {
  const N = 512, x = new Float32Array(N), sr2 = sr / 2;
  for (let i = 0; i < N; i++) x[i] = (buf[2 * i] + buf[2 * i + 1]) / 2;
  const lo = Math.max(2, Math.floor(sr2 / 1000)), hi = Math.min(N - 64, Math.ceil(sr2 / 80));
  let best = 0, bl = 0;
  for (let l = lo; l <= hi; l++) {
    let s = 0, a = 0, b = 0;
    for (let i = 0; i + l < N; i++) { const p = x[i], q = x[i + l]; s += p * q; a += p * p; b += q * q; }
    const r = a && b ? s / Math.sqrt(a * b) : 0;
    if (r > best) { best = r; bl = l; }
  }
  return best > 0.6 && bl ? [sr2 / bl, best] : [0, 0];
}

// det: { findPitch(buf, sr) → [hz, clarity] } (PitchDetector của pitchy); bỏ trống ⇒ dự phòng.
export function createScorer(sr, det) {
  const find = det ? (b) => det.findPitch(b, sr) : (b) => pitchOf(b, sr);
  // wOld / stdSum / stdN / holdSd: cách cũ, giữ y nguyên bản 9706f0cb (cửa sổ chỉ chốt ở khung đủ to, nên có thể vắt qua chỗ lặng); madSum / hold: cách mượt (madN = số cửa sổ, chung); run / miss / phr: "câu hát liền".
  const st = { total: 0, on: 0, real: 0, win: [], wOld: [], stdSum: 0, stdN: 0, holdSd: 0, madSum: 0, madN: 0, hold: 0, jumps: 0, last: null, lastF: -9, clip: 0, clSum: 0, f: 0, run: 0, miss: 0, phr: 0 };
  const closeRun = () => { if (st.run >= RUN_MIN) st.phr += st.run; st.run = 0; st.miss = 0; };
  // Cuối mỗi khung: đoạn "câu hát liền" + chốt cửa sổ 6 khung (300 ms).
  function tick(real) {
    if (real) { st.run++; st.miss = 0; } else if (st.run && ++st.miss > RUN_GAP) closeRun();
    if (st.f % 6) return;
    const w = st.win; st.win = [];
    if (w.length < 3) return;
    const m = median(w), mad = median(w.map((x) => Math.abs(fold(x - m))));
    st.madSum += mad; st.madN++; if (mad < MAD_HOLD) st.hold++;
  }
  return {
    st,
    // Một khung 50 ms (chỉ gọi khi video đang chạy). thr: ngưỡng RMS đủ to. pkRaw: đỉnh |mẫu| của tín hiệu mic TRƯỚC bộ lọc băng thông (lọc làm phẳng đỉnh vỡ mic). Trả { on, real, rms, semi, jump } cho thanh trực tiếp / dải cao độ.
    frame(buf, thr, pkRaw = 0) {
      let s = 0, pk = pkRaw; for (let i = 0; i < buf.length; i++) { const v = buf[i]; s += v * v; const a = v < 0 ? -v : v; if (a > pk) pk = a; }
      const rms = Math.sqrt(s / buf.length), on = rms > thr; st.total++; st.f++;
      if (!on) { tick(false); return { on, real: false, rms }; }
      st.on++;
      const clipped = pk >= 0.98; if (clipped) st.clip++;
      const [hz, cl] = find(buf);
      let semi = null, jump = false;
      const real = !clipped && cl >= CL_MIN && hz >= HZ_LO && hz <= HZ_HI;
      if (real) {
        st.real++; st.clSum += cl; semi = 69 + 12 * Math.log2(hz / 440);
        if (st.last != null && st.f - st.lastF <= 2) { const d = Math.abs(semi - st.last); if (d > 5 && Math.abs(d - 12) > 1.5) { st.jumps++; jump = true; } } // bỏ qua lỗi bắt nhầm quãng tám
        st.last = semi; st.lastF = st.f; st.win.push(semi); st.wOld.push(semi);
      }
      if (st.f % 6 === 0) { const w = st.wOld; st.wOld = []; if (w.length >= 3) { const mu = w.reduce((a, b) => a + b, 0) / w.length, sd = Math.sqrt(w.reduce((a, b) => a + (b - mu) ** 2, 0) / w.length); st.stdSum += sd; st.stdN++; if (sd < 1) st.holdSd++; } }
      tick(real);
      return { on, real, rms, semi, jump };
    },
    // Điểm 4 phần (số nguyên, kẹp thang, cộng bằng score) + dòng "vì sao". progress: 0..1 phần bài đã chạy.
    result(progress) {
      const cov = st.total ? st.real / st.total : 0, enough = st.real >= 20;
      const phr = st.real ? (st.phr + (st.run >= RUN_MIN ? st.run : 0)) / st.real : 0, g = clamp01((phr - PHR_LO) / PHR_SPAN), w = clamp01(cov / 0.3);
      const p1 = Math.round(PARTS[0] * clamp01(cov / 0.5));
      const mad = st.madN ? st.madSum / st.madN : 3, holdR = st.madN ? st.hold / st.madN : 0, sd = st.stdN ? st.stdSum / st.stdN : 3;
      const p2old = Math.max(0, (PARTS[1] * (0.6 * clamp01(1 - (sd - 0.6) / 2.4) + 0.4 * clamp01(st.stdN ? st.holdSd / st.stdN : 0)) - Math.min(10, st.jumps * 0.5)) * w);
      const p2new = PARTS[1] * (0.6 * clamp01(1 - (mad - MAD_OK) / MAD_SPAN) + 0.4 * clamp01(holdR)) * w * g;
      const p2 = enough ? Math.round(Math.max(p2old, p2new)) : 0;
      const share = st.on ? st.real / st.on : 0, clar = st.real ? st.clSum / st.real : 0, clip = st.on ? st.clip / st.on > 0.05 : false;
      const p3 = enough ? Math.round(Math.max(0, (PARTS[2] * (0.55 * clamp01((share - 0.4) / 0.5) + 0.45 * clamp01((clar - CL_MIN) / 0.15)) - (clip ? 5 : 0)) * w)) : 0;
      const p4 = Math.round(PARTS[3] * clamp01(progress / 0.95));
      const parts = [p1, p2, p3, p4].map((v, i) => Math.max(0, Math.min(PARTS[i], v)));
      // Câu kết quả bằng lời thường (thiết kế 3c): KHÔNG bao giờ hiện số đếm lỗi (cú nhảy / "lạc N chỗ"); % chỉ cho Cất giọng và Hát trọn bài.
      const q2 = parts[1] / PARTS[1], pc = Math.round(cov * 100), pg = Math.round(clamp01(progress) * 100), na = 'Cần nghe giọng nhiều hơn mới chấm';
      const why = [cov < 0.1 ? `Mic chỉ nghe thấy ${pc} % thời gian` : `Hát ${pc} % thời gian bài`,
        !enough ? na : q2 >= 0.85 ? 'Giữ nốt rất vững' : q2 >= 0.65 ? 'Khá vững' : q2 >= 0.4 ? 'Có lúc nốt còn chênh' : 'Nốt còn chênh nhiều',
        !enough ? na : clip ? 'Có đoạn hét to quá, mic bị rè' : share < 0.6 ? 'Còn lẫn nhiều tiếng ồn / tiếng thở' : clar < 0.92 ? 'Giọng hơi đục' : share < 0.8 ? 'Giọng rõ, hơi lẫn tiếng ồn' : 'Giọng trong, rõ',
        pg >= 99 ? 'Nghe trọn 100 % bài' : `Nghe ${pg} % bài`];
      // dbg: số đo ẩn cho chủ sản phẩm / Aha chẩn đoán (ui.js in ra console khi bật kdebug), không gửi đi đâu.
      const r2 = (x) => Math.round(x * 100) / 100, pct = (x) => Math.round(x * 100);
      const dbg = { khung: st.total, giongThatPct: pct(cov), giongThatTrenDuToPct: pct(share), clarityTB: r2(clar), sdTB: r2(sd), madTB: r2(mad), cuaSoGiuNotPct: pct(holdR),
        soCuaSo: st.madN, cuNhay: st.jumps, cauLienPct: pct(phr), g: r2(g), w: r2(w), giuNotCu: r2(p2old), giuNotMuot: r2(p2new), voMicPct: pct(st.on ? st.clip / st.on : 0) };
      return { parts, score: parts.reduce((a, b) => a + b, 0), why, enough, cov, sd, mad, jumps: st.jumps, clar, share, phr, dbg };
    },
  };
}

// ===== Màn kết quả. Hàm thuần để scripts/check-karaoke.mjs kiểm được. =====
// Danh xưng theo số sao 0–5.
export const RANKS = ['🎧 Mới khởi động', '🎵 Hát cho vui', '🎤 Giọng ổn áp', '🎶 Ca sĩ phòng tắm xịn', '🌟 Ca sĩ có nghề', '👑 Siêu sao văn phòng'];
// Dòng mục tiêu: "Thêm N điểm nữa là …" (đã 5★ thì "Chạm đỉnh rồi!"). Trả [trước, N, sau] hoặc [câu] để UI in đậm N.
export function nextGoal(score) {
  const n = stars(score);
  if (n >= 5) return ['Chạm đỉnh rồi! 👑'];
  return ['Thêm ', `${STAR_AT[n] - score} điểm`, n ? ` nữa là lên ${'★'.repeat(n + 1)} ${RANKS[n + 1].replace(/^\S+ /, '')}` : ' nữa là có ★ đầu tiên'];
}
const GRADES = [[0.85, 'Tuyệt', 4], [0.65, 'Tốt', 3], [0.4, 'Khá', 2], [-1, 'Cần thêm', 1]];
// r = kết quả result. Trả { cells: [{ pct, grade, lv (0 chưa chấm, 1–4), na }], best, weak (chỉ số ô, -1 nếu không đánh dấu) }. Không có ô mẹo ("bỏ cái lần sau đi").
export function review(r) {
  const cells = r.parts.map((v, i) => {
    const na = !r.enough && (i === 1 || i === 2), pct = v / PARTS[i];
    if (na) return { pct: 0, grade: 'Chưa chấm được', lv: 0, na };
    const g = GRADES.find(([m]) => pct >= m); return { pct, grade: g[1], lv: g[2], na };
  });
  let best = -1, weak = -1;
  cells.forEach((c, i) => { if (c.na) return; if (best < 0 || c.pct > cells[best].pct) best = i; if (weak < 0 || c.pct < cells[weak].pct) weak = i; });
  const allTop = cells.every((c) => !c.na && c.lv === 4);
  if (allTop || cells[best].pct === cells[weak].pct) best = weak = -1; // cả 4 Tuyệt, hoặc mọi ô chấm được bằng nhau: không đánh dấu
  return { cells, best, weak };
}
