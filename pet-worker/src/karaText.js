// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎤 Karaoke: xử lý chữ tên bài (hàm thuần, không đọc / ghi D1, không gọi mạng). Dùng cho GET /karaoke/lib, /karaoke/search, /karaoke/hot
// ("thêm tìm theo ca sĩ nữa, mặc định có chữ karaoke … đỡ phải ra mấy bài không phải").
// - Kho KHÔNG có cột ca sĩ và không đổi schema: tên ca sĩ đoán từ tiêu đề YouTube lúc trả kết quả (singerOf), tìm theo ca sĩ đã có sẵn nhờ
//   cột norm = bỏ dấu(tên + kênh) (tiêu đề karaoke gần như luôn có tên ca sĩ). Đoán sai thì chỉ là dòng chữ phụ, không ảnh hưởng điểm / kho.
// - karaKind: video có phải bản karaoke / beat không (lọc kết quả YouTube, xếp kho).

// Bỏ dấu (giống fold trong karaoke.js; tách ra đây để file này không phụ thuộc vòng).
const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const has = (f, re) => re.test(` ${f} `);
// Chống ReDoS: tiêu đề / kênh từ YouTube do người ngoài đặt ⇒ cắt ≤ 200 ký tự TRƯỚC mọi regex; regex trong file không có lượng từ lồng nhau
// cắt đầu / cuối bằng vòng lặp (trimChars / trimTok), không dùng /^[…]+|[…]+$/ (bậc hai trên chuỗi dài). test: chuỗi xấu 100–5 000 ký tự < 5 ms.
export const MAXLEN = 200;
const cap = (s) => String(s ?? '').slice(0, MAXLEN);
const trimChars = (s, set) => { let a = 0, b = s.length; while (a < b && set.includes(s[a])) a++; while (b > a && set.includes(s[b - 1])) b--; return s.slice(a, b); };
// Bỏ token đầu / cuối chỉ toàn , & - hoặc chữ x đứng riêng, rồi bỏ , & - dính ở đầu token đầu / cuối token cuối: "& Ca Si A x" ⇒ "Ca Si A"; "AMEE x B RAY" giữ nguyên.
const JUNK = ',&-';
const junkTok = (w) => trimChars(w, JUNK) === '' || w === 'x' || w === 'X';
function trimTok(arr) {
  let a = 0, b = arr.length;
  while (a < b && junkTok(arr[a])) a++;
  while (b > a && junkTok(arr[b - 1])) b--;
  const t = arr.slice(a, b);
  if (t.length) { let i = 0; while (i < t[0].length && JUNK.includes(t[0][i])) i++; t[0] = t[0].slice(i); const L = t.length - 1; let j = t[L].length; while (j > 0 && JUNK.includes(t[L][j - 1])) j--; t[L] = t[L].slice(0, j); }
  return t.filter(Boolean).join(' ');
}

// 2 = chữ "karaoke" / "kara" trong tiêu đề hoặc tên kênh; 1 = beat / instrumental / nhạc nền / minus one / backing track (bản không lời);
// 0 = không có dấu hiệu karaoke (MV gốc, live, cover, reaction…).
const RE_K = /karaoke|\s(kara|ktv)\s/;
const RE_B = /\s(beat|instrumental|inst|nhac nen|minus one|mr|backing track|off vocal)\s/;
export function karaKind(title, channel) {
  const t = fold(cap(title)), c = fold(cap(channel));
  if (has(t, RE_K) || has(c, RE_K)) return 2;
  if (has(t, RE_B)) return 1;
  return 0;
}

// Lọc kết quả YouTube: giữ bản karaoke (2) rồi bản beat (1), giữ thứ tự liên quan của YouTube trong mỗi nhóm.
// Còn < few bản thì bù vài bản đầu không ghi karaoke (gắn kara: false để máy khách ghi chú) thay vì trả trống. Tối đa max bài.
export function karaPick(items, max = 10, few = 3) {
  const tagged = items.map((x, i) => ({ x, i, k: karaKind(x.title, x.channel) }));
  const good = tagged.filter((t) => t.k > 0).sort((a, b) => b.k - a.k || a.i - b.i);
  const out = good.slice(0, max).map((t) => ({ ...t.x, kara: true }));
  if (out.length < few) for (const t of tagged) { if (out.length >= few) break; if (t.k === 0) out.push({ ...t.x, kara: false }); }
  return out;
}

// ---------- Đoán tên ca sĩ từ tiêu đề ----------
// Cụm "nhiễu" (đã bỏ dấu) xoá khỏi từng đoạn; đoạn còn lại rỗng là đoạn mô tả (tone / beat / nhạc sống…). Cụm dài trước cụm ngắn.
// Không xoá chữ đơn "nam" / "nu" / "hay" / "nhac" (nằm trong tên người / tên bài: Nam Trân, Cody Nam Võ, Hãy Trao Cho Anh).
const NOISE = [
  'karaoke version', 'official karaoke', 'karaoke beat', 'beat karaoke', 'karaoke', 'kara', 'ktv', 'mv', 'official', 'version', 'instrumental', 'lyrics', 'lyric',
  'beat band nhac', 'beat goc', 'beat chuan', 'beat phoi', 'beat moi', 'beat hay', 'beat dien', 'beat live', 'beat band', 'beat nam', 'beat nu', 'full beat', 'fullbeat', 'beat', 'band nhac', 'live band', 'liveband', 'live stage', 'live session', 'live concert', 'live',
  'tone nam cao', 'tone nam thap', 'tone nu cao', 'tone nu thap', 'tone nam', 'tone nu', 'ha 1 tone', 'ha tone', 'tone', 'tenor', 'co be', 'khong be', 'co rap', 'co giong nu', 'co giong nam', 'backing vocal', 'ad libs',
  'song ca', 'nhac song', 'nhac xuan', 'nhac hoa loi viet', 'nhac hay', 'nhac de hat', 'nhac dan toc', 'vong co', 'vong kim lang', 'day kep', 'dieu ly', 'dieu',
  'phoi moi', 'ban phoi moi', 'ban phoi', 'ban chuan', 'phoi', 'de hat', 'hay de hat', 'hat rat hay', 'hat rat nhe', 'rat hat nhe', 'hat sieu hay', 'sieu hay', 'cuc hay', 'hay nhat', 'cuc', 'chuan', 'moi nhat', 'moi', 'hot tiktok', 'hit tiktok', 'tiktok', 'trieu view',
  'chay chu', 'am thanh chuan', 'am thanh', 'full hd', 'fhd', 'hd', '4k', 'full', 'acoustic', 'remix', 'rock ballad', 'full rock', 'slowrock', 'rock', 'bolero', 'disco', 'cha cha cha', 'dang cap', 'soi dong', 'nang tam giong hat cua ban',
  'mi truong', 'fa truong', 'do thu', 'la thu', 'new version',
];
const NOISE_W = NOISE.map((p) => p.split(' '));
// Đoạn là sáng tác / OST / album / chương trình / câu hát, không phải ca sĩ.
const NOT_SINGER = /^(st|sang tac|soan loi|loi moi|loi|cam hung|prod|ost|album|anh trai|tinh ha|ca si mat na|the masked|thsh|tiet muc|lien minh|nhac trinh|top hit|dong nguoi|troi ban|mot suong|nguyet anh|thuyen theo|doi von|cuoc tinh nay em|thuong nhau den the|lead by|nhac)\b/;
const LABEL = /^(st|sang tac|soan loi|loi|cam hung|prod|prod by)$/; // "Sáng tác: Lê Cương" ⇒ đoạn sau là nhạc sĩ
// Kênh / tên của người làm beat (organ, phòng thu, kênh karaoke): không phải ca sĩ.
const MAKER = /\s(organ|karaoke|kara|nhac song|beat|music|studio|ktv|mixer|keyboard|entertainment|media|records?|melody|box|tv)\s/;
const STOPW = new Set(['anh', 'em', 'nam', 'the', 'and', 'official', 'music', 'karaoke', 'organ', 'beat']);
const WEAK = new Set(['nhac', 'song', 'nam', 'nu', 'hay', 'em', 'anh', 'moi', 'cao', 'thap']);
const CHORD = /^[A-G](#|b)?m?$/; // ( Am ) ( F#m ) ( G ) Bbm
const JOIN = /\s(x|ft|feat|&)\s|,/i;

// Cắt tiêu đề thành đoạn: dấu | ║ • : \ / và " - " / " – " / " — " / " _" (có cách một bên), nội dung trong ngoặc là đoạn riêng (br = true). Giữ thứ tự xuất hiện.
function segments(title) {
  const t = cap(title).replace(/[#@][^\s]+/g, ' ').replace(/[^\p{L}\p{N}\s\-–—|║•:\\/_()[\]【】「」《》.,&'"$!?]/gu, ' ');
  const out = [];
  const push = (s, br, at) => { for (const p of s.split(/\s*(?:\|+|║|•|:|\\|\/+)\s*|\s+[-–—_]+\s*|\s*[-–—]+\s+|^_+|_+$/)) { const v = trimChars(p, '"\'. \t\n\r').replace(/\s+/g, ' ').trim(); if (v) out.push({ v, br, at: at + Math.max(0, s.indexOf(p)) }); } };
  const rest = t.replace(/[([【「《]([^)\]】」》]*)[)\]】」》]/g, (m, inner, off) => { push(inner, true, off); return ' | '.padEnd(m.length); });
  push(rest, false, 0);
  return out.sort((a, b) => a.at - b.at);
}
// Bỏ cụm nhiễu khỏi một đoạn (so trên chữ đã bỏ dấu, giữ chữ gốc). Trả { k: có chữ karaoke, kOnly: đoạn chỉ toàn nhiễu có chữ karaoke, kLead: bắt đầu bằng karaoke,
// parts: các mảnh còn lại (chữ karaoke ở giữa đoạn tách tên bài (trước) và ca sĩ (sau): "Nắng Ấm Xa Dần Karaoke Sơn Tùng M-TP") }.
function clean(seg, br) {
  const w = seg.split(/\s+/), f = w.map((x) => fold(x));
  const keep = w.map(() => true); let k = false, kAt = -1;
  for (let i = 0; i < w.length; i++) {
    if (!keep[i]) continue;
    if (!f[i]) { keep[i] = w[i] === '&'; continue; }
    if (CHORD.test(w[i]) && (br || /tone|beat/i.test(f.slice(Math.max(0, i - 3), i).join(' ')))) { keep[i] = false; continue; }
    if (/^(19|20)\d\d$/.test(f[i])) { keep[i] = false; continue; }
    for (const p of NOISE_W) {
      if (p.every((x, j) => f[i + j] === x)) { if (p.includes('karaoke') || p[0] === 'kara') { k = true; if (kAt < 0) kAt = i; } for (let j = 0; j < p.length; j++) keep[i + j] = false; break; }
    }
  }
  const before = w.slice(0, Math.max(0, kAt)).some((_, j) => keep[j]);
  const parts = kAt > 0 && before ? [w.slice(0, kAt).filter((_, j) => keep[j]), w.slice(kAt).filter((_, j) => keep[kAt + j])] : [w.filter((_, j) => keep[j])];
  const out = parts.map((p) => trimTok(p)).filter((p) => /[a-z]{2}/.test(fold(p)) && !/^[\dx ]+$/.test(fold(p)));
  return { k, kOnly: k && !keep.some(Boolean), kLead: k && kAt === 0 && parts.length === 1, split: parts.length > 1, parts: out };
}

// Tên ca sĩ đoán từ tiêu đề (≤ 60 ký tự) hoặc '' nếu không chắc (thà trống còn hơn sai). Kênh dùng để: bỏ tên người làm beat
// ("Karaoke … | Trọng Hiếu", kênh "Hiếu Organ") và nhận ra ca sĩ đứng trước tên bài ("Đức Phúc - Hơn Cả Yêu (Official Karaoke)", kênh "ĐỨC PHÚC OFFICIAL").
const memo = new Map(); // đoán ~0,04 ms / tiêu đề; nhớ trong isolate (≤ 1 000 tiêu đề) để /lib, /hot, /top không đoán lại
export function singerOf(title, channel) {
  title = cap(title); channel = cap(channel);
  const key = `${title}\u0001${channel}`;
  let v = memo.get(key);
  if (v === undefined) { v = guess(title, channel); if (memo.size >= 1000) memo.clear(); memo.set(key, v); }
  return v;
}
function guess(title, channel) {
  const fc = ` ${fold(channel)} `, maker = MAKER.test(fc), cw = new Set(fc.trim().split(' ').filter((x) => x.length >= 3 && !STOPW.has(x)));
  const segs = segments(title), cand = [];
  let skip = false;
  segs.forEach((s, i) => {
    const fs = fold(s.v), c = clean(s.v, s.br);
    if (skip) { skip = false; return; }
    if (LABEL.test(fs)) { skip = true; return; }
    const last = i === segs.length - 1;
    c.parts.forEach((p, j) => {
      const fp = fold(p);
      if (NOT_SINGER.test(fp) || NOT_SINGER.test(fs) || /\s(organ|music|studio|ktv|mixer|keyboard)\s/.test(` ${fp} `)) return;
      const fw = fp.split(' '), fromChan = fw.some((x) => cw.has(x));
      if (maker && fromChan) return; // tên kênh làm beat
      if (fw.length === 1 && WEAK.has(fp)) return;
      if (c.kLead && last && !s.br) return; // "… | Karaoke Đăng Khôi": nhãn kênh ở cuối
      cand.push({ v: p, br: s.br, fp, song: c.k && !(c.split && j > 0), mid: c.split && j > 0, chan: !maker && fw.some((x) => x.length >= 3) && fw.every((x) => cw.has(x) || x.length < 3) });
    });
  });
  const main = cand.filter((c) => !c.br), list = main.length >= 2 ? main : [...main, ...cand.filter((c) => c.br && JOIN.test(` ${c.v} `))];
  if (list.length < 2) return '';
  const [a, b] = list;
  const score = (c) => (c.chan ? 3 : 0) + (JOIN.test(` ${c.v} `) ? 2 : 0) + (c.mid ? 2 : 0) - (c.song ? 2 : 0);
  const pick = score(a) > score(b) ? a : b;
  return pick.v.length > 60 ? `${pick.v.slice(0, 59).trim()}…` : pick.v;
}

// Xếp kết quả kho: cụm từ liền khớp (bỏ dấu) > khớp tên ca sĩ đoán > là bản karaoke > hát nhiều. words = các từ đã bỏ dấu của câu tìm.
export function rankLib(list, words) {
  const phrase = ` ${words.join(' ')} `;
  const sc = (s) => { const n = ` ${fold(`${cap(s.title)} ${cap(s.channel)}`)} `, sg = ` ${fold(singerOf(s.title, s.channel))} `;
    return (n.includes(phrase) ? 4 : 0) + (words.every((w) => sg.includes(` ${w}`)) ? 2 : 0) + (karaKind(s.title, s.channel) ? 1 : 0); };
  return list.map((s, i) => ({ s, i, v: sc(s) })).sort((a, b) => b.v - a.v || (b.s.plays || 0) - (a.s.plays || 0) || a.i - b.i).map((x) => x.s);
}
