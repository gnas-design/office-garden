// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🍃 Lá Bồ Đề (Lá của ngày ở Chính Đài) — bộ chữ + hàm rút lá. Thiết kế.
// Hàm thuần (không DOM, không three): cùng người + cùng ngày (giờ VN) luôn ra cùng một lá. Convex 0, relay 0.
// Giọng: lá nói với "con", nhẹ, gợi ý ("hôm nay hợp để…"), không đoán chuyện sẽ xảy ra, không có lá xấu, không nhắc tiền / bệnh.

// 6 chủ đề: mỗi chủ đề 6 lá thường + 4 việc nhỏ (≤ 5 phút). Lá hiếm mượn việc của chủ đề nó; lá quý có việc riêng.
export const CHU_DE = {
  cham: { ten: 'Chậm', icon: '🍃', chung: 'Hôm nay cả đền theo gió Chậm: ai đang vội thì nhắc nhau thở một hơi.' },
  trong: { ten: 'Trong', icon: '💧', chung: 'Hôm nay cả đền theo nước Trong: hỏi cho rõ trước khi làm.' },
  mo: { ten: 'Mở', icon: '🚪', chung: 'Hôm nay cả đền theo cửa Mở: một lời cảm ơn qua lại là đủ vui.' },
  gon: { ten: 'Gọn', icon: '🧹', chung: 'Hôm nay cả đền theo chổi Gọn: khép bớt việc dở trước khi mở việc mới.' },
  di: { ten: 'Đi', icon: '👣', chung: 'Hôm nay cả đền theo bước Đi: mỗi giờ đứng dậy một lần.' },
  nang: { ten: 'Nắng', icon: '☀️', chung: 'Hôm nay cả đền theo Nắng: thấy ai làm tốt thì nói ra.' },
};

// 36 lá thường
export const LA_THUONG = [
  ['cham', 'Lá Thở Chậm', 'Hôm nay con không cần chạy cho kịp. Chậm một nhịp, việc vẫn tới nơi.'],
  ['cham', 'Lá Gió Nhẹ', 'Gió không vội mà vẫn đi khắp sân. Con cứ làm từng việc một.'],
  ['cham', 'Lá Ấm Trà', 'Trà ngon phải đợi nước. Việc hôm nay cũng vậy, để nó ngấm.'],
  ['cham', 'Lá Mây Trôi', 'Điều gì chưa rõ thì để nó trôi qua một lúc, rồi hẵng nhìn lại.'],
  ['cham', 'Lá Hơi Thở', 'Khi thấy rối, quay về hơi thở. Nó luôn ở đó chờ con.'],
  ['cham', 'Lá Chiều Êm', 'Hôm nay hợp để làm ít mà kỹ, hơn làm nhiều mà vội.'],
  ['trong', 'Lá Nước Trong', 'Đầu óc như ly nước, để yên một chút là trong.'],
  ['trong', 'Lá Giọt Sương', 'Có ý nhỏ thì ghi lại ngay, kẻo nó bay mất như sương sớm.'],
  ['trong', 'Lá Mặt Hồ', 'Hồ lặng mới soi rõ trăng. Bớt một thông báo, con thấy rõ thêm một việc.'],
  ['trong', 'Lá Suối Mát', 'Hôm nay hợp để hỏi lại cho rõ, đừng đoán.'],
  ['trong', 'Lá Đá Cuội', 'Việc khó nhất, làm trước buổi trưa. Phần còn lại sẽ nhẹ hơn.'],
  ['trong', 'Lá Sen Nở', 'Không cần xong hết. Một việc làm tới nơi đã là trọn.'],
  ['mo', 'Lá Mở Cửa', 'Hôm nay hợp để nói ra câu mình hay giữ lại.'],
  ['mo', 'Lá Chén Đôi', 'Trà rót hai chén thì ngon hơn. Rủ một người cùng nghỉ tay.'],
  ['mo', 'Lá Tiếng Chuông', 'Một lời hỏi thăm nhỏ ngân xa hơn con nghĩ.'],
  ['mo', 'Lá Cầu Tre', 'Hôm nay hợp để nối lại với một người lâu rồi chưa nói chuyện.'],
  ['mo', 'Lá Bàn Tay', 'Có ai đó đang cần một tay. Con để ý một chút là thấy.'],
  ['mo', 'Lá Nụ Cười', 'Con cười trước một lần, ngày tự mềm đi một chút.'],
  ['gon', 'Lá Dọn Gọn', 'Một góc gọn là một góc lòng nhẹ.'],
  ['gon', 'Lá Chổi Tre', 'Mỗi ngày quét một ít thì sân không bao giờ đầy lá.'],
  ['gon', 'Lá Ngăn Kéo', 'Hôm nay hợp để bỏ bớt một thứ con không còn cần.'],
  ['gon', 'Lá Ba Việc', 'Viết ra ba việc. Ba là đủ, đừng thêm việc thứ tư.'],
  ['gon', 'Lá Khép Lại', 'Việc gì còn dở từ hôm qua, khép nó lại trước.'],
  ['gon', 'Lá Nền Đá', 'Nền chắc thì đền đứng lâu. Hôm nay hợp để làm việc gốc.'],
  ['di', 'Lá Bước Chân', 'Ý hay hay tới khi chân đang đi. Đứng dậy đi một vòng nhé.'],
  ['di', 'Lá Vươn Vai', 'Lưng thẳng thì lòng cũng thẳng theo. Vươn vai một cái.'],
  ['di', 'Lá Cỏ Non', 'Cỏ cần nắng, con cũng vậy. Ra chỗ sáng một chút.'],
  ['di', 'Lá Bậc Thang', 'Không cần nhảy ba bậc. Mỗi lần một bậc vẫn lên tới nơi.'],
  ['di', 'Lá Rễ Sâu', 'Ngồi cho vững, hai chân chạm đất. Việc hôm nay sẽ vững theo.'],
  ['di', 'Lá Nhịp Chuông', 'Mỗi giờ đứng lên một lần, như nghe tiếng chuông đền.'],
  ['nang', 'Lá Nắng Sớm', 'Hôm nay hợp để để ý những điều nhỏ mà vui.'],
  ['nang', 'Lá Hạt Mầm', 'Việc con làm hôm qua đang lớn dần, dù chưa thấy.'],
  ['nang', 'Lá Đèn Lồng', 'Con không cần sáng cả sân. Sáng một góc của mình là đủ.'],
  ['nang', 'Lá Chim Sẻ', 'Giữa ngày nghe một bài con thích, đáng lắm.'],
  ['nang', 'Lá Mái Ngói', 'Cảm ơn những gì đang che chở con, kể cả điều đã quá quen.'],
  ['nang', 'Lá Quả Ngọt', 'Hôm nay hợp để khen một việc chính con làm tốt.'],
];

// 8 lá hiếm (viền bạc, lá có ánh): mượn việc của chủ đề
export const LA_HIEM = [
  ['nang', 'Lá Nắng Lọt', 'Có những ngày mọi thứ vừa vặn. Con nhớ ghi nhận nó.'],
  ['trong', 'Lá Trăng Rằm', 'Hôm nay hợp để nhìn lại một việc lớn từ xa, cho rõ.'],
  ['mo', 'Lá Song Sinh', 'Hai lá chung một cuống. Hôm nay hợp để làm cùng ai đó.'],
  ['di', 'Lá Gió Đổi', 'Gió đổi hướng thì diều lên cao. Thử một cách làm khác đi con.'],
  ['cham', 'Lá Chuông Ngân', 'Chuông dừng rồi vẫn còn ngân. Con nghỉ năm phút, việc vẫn chạy.'],
  ['gon', 'Lá Sổ Tay', 'Hôm nay hợp để ghi lại một điều con vừa học được, dù nhỏ.'],
  ['trong', 'Lá Mưa Bóng Mây', 'Mưa ngắn rồi tạnh. Chuyện bực, để qua một lúc hẵng trả lời.'],
  ['nang', 'Lá Hoa Bồ Đề', 'Hoa bồ đề nhỏ, ít ai để ý. Con nhặt được thì cười một cái nhé.'],
];

// 4 lá quý (vàng kim, viền vàng, lá phát sáng): việc riêng
export const LA_QUY = [
  ['nang', 'Lá Vàng Đầu Mùa', 'Không phải ngày nào cũng có lá này. Hôm nay tới lượt con, kể cho ai đó nghe đi.', 'Gửi lá này cho một người con muốn chúc.'],
  ['mo', 'Lá Tim Vàng', 'Lá bồ đề hình trái tim. Lá vàng này con giữ cho người con thương.', 'Nhắn người thân một câu: nhớ ăn trưa nhé.'],
  ['trong', 'Lá Ngọc Bích', 'Lá trong như ngọc, cầm lên thấy cả nắng phía sau. Ngày của con cũng trong như thế.', 'Lưu ảnh lá làm hình nền hôm nay.'],
  ['cham', 'Lá Ánh Sao', 'Lá rơi từ ngọn cao nhất, còn vương chút ánh sao. Ước một điều nhỏ đi con.', 'Viết điều ước nhỏ ra giấy, gấp lại, cất vào ví.'],
];

// 24 việc nhỏ (≤ 5 phút, làm ngay ở bàn được)
export const VIEC = {
  cham: ['Hít sâu ba hơi trước khi mở email đầu tiên.', 'Pha một chén trà, uống hết chén đầu mà không nhìn màn hình.', 'Tắt thông báo 25 phút, làm đúng một việc.', 'Thở ra dài gấp đôi lúc hít vào, năm lần.'],
  trong: ['Uống một ly nước, nhìn ra cửa sổ một phút.', 'Viết một câu: việc quan trọng nhất hôm nay là gì.', 'Đóng bớt các tab không dùng.', 'Hỏi lại một điều con chưa chắc, bằng một câu ngắn.'],
  mo: ['Nhắn một lời cảm ơn cho đồng nghiệp.', 'Hỏi một người: hôm nay ổn không?', 'Rủ một người đi lấy nước cùng.', 'Khen cụ thể một việc ai đó vừa làm.'],
  gon: ['Dọn mặt bàn còn đúng ba thứ, rồi dừng.', 'Xoá mười ảnh chụp màn hình cũ.', 'Viết ba việc hôm nay vào một tờ giấy.', 'Trả lời một tin nhắn đã để từ hôm qua.'],
  di: ['Đứng dậy đi một vòng quanh phòng.', 'Vươn vai, xoay cổ thật chậm năm vòng mỗi bên.', 'Đi cầu thang một tầng thay cho thang máy.', 'Ra chỗ có nắng đứng hai phút.'],
  nang: ['Viết một dòng: hôm nay điều gì ổn.', 'Nghe trọn một bài con thích.', 'Chụp một thứ nhỏ mà đẹp quanh bàn làm việc.', 'Tự khen mình một câu, nói thành tiếng cũng được.'],
};

// 8 màu của ngày (lá tô màu này; lá quý luôn vàng kim). nen: nền thẻ (đậm), la: màu lá, chu: chữ trên nền
export const MAU = [
  { ten: 'Xanh rêu', la: '#7da35a', nen: '#2f4a2a', chu: '#eef6e4' },
  { ten: 'Xanh ngọc', la: '#3fb3a3', nen: '#0f3f3c', chu: '#e3faf6' },
  { ten: 'Cam nắng', la: '#f4a261', nen: '#5a2d12', chu: '#fff1e6' },
  { ten: 'Be lụa', la: '#d9c5a0', nen: '#4a3b26', chu: '#fbf5ea' },
  { ten: 'Hồng sen', la: '#ec8fb5', nen: '#5a1f3a', chu: '#fdeef4' },
  { ten: 'Tím khói', la: '#a493d6', nen: '#2e2552', chu: '#f1edff' },
  { ten: 'Vàng mật', la: '#eabb4a', nen: '#4d3a0c', chu: '#fff8e1' },
  { ten: 'Xanh trời', la: '#6bb5dd', nen: '#123a55', chu: '#e8f5fd' },
];
export const MAU_QUY = { ten: 'Vàng kim', la: '#e8b923', nen: '#3a2604', chu: '#fff6d6', vien: '#f5d76e' };
export const HIEM = { thuong: { ten: 'Lá thường', tile: 80 }, hiem: { ten: '✨ Lá hiếm', tile: 17 }, quy: { ten: '🌟 Lá quý', tile: 3 } };

// FNV-1a 32 bit; mỗi phần một "muối" riêng để không dính nhau
// + bước trộn cuối (fmix32) vì FNV thô dồn bit thấp: không trộn thì lá / việc / màu dính nhau (thử 30 người × 365 ngày chỉ ra 83 tổ hợp)
export const bam = (s) => { let h = 0x811c9dc5; for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; };

// key: whoKey của người (userId / email đã có trong book.js); ngay: 'YYYY-MM-DD' giờ VN (vnDate)
export function laCuaNgay(key, ngay) {
  const H = (m) => bam(`${key}|${ngay}|${m}`), r = H('hiem') % 100, B = (m) => bam(`${key}|${m}`), d = Math.floor(Date.parse(ngay) / 864e5);
  // lá thường / hiếm đi vòng theo ngày (bước 7 với 36 lá, bước 3 với 8 lá: nguyên tố cùng nhau) nên 36 ngày thường liền không trùng tên, sổ lá đầy dần
  const hiem = r < 3 ? 'quy' : r < 20 ? 'hiem' : 'thuong';
  let cd, ten, cau, viec, mau;
  if (hiem === 'quy') { [cd, ten, cau, viec] = LA_QUY[H('la') % LA_QUY.length]; mau = MAU_QUY; }
  else if (hiem === 'hiem') { [cd, ten, cau] = LA_HIEM[(B('hiem') + d * 3) % LA_HIEM.length]; }
  else { [cd, ten, cau] = LA_THUONG[(B('thuong') + d * 7) % LA_THUONG.length]; }
  if (hiem !== 'quy') { viec = VIEC[cd][H('viec') % 4]; mau = MAU[H('mau') % MAU.length]; }
  return { ngay, hiem, cd, ten, cau, viec, mau, chung: laChung(ngay) };
}

// Lá chung cả đền (theo ngày, ai cũng giống nhau): một dòng trên bảng gỗ dưới gốc cây
export function laChung(ngay) { const ks = Object.keys(CHU_DE), k = ks[bam(`chung|${ngay}`) % ks.length]; return { cd: k, ...CHU_DE[k] }; }

// Sổ lá (localStorage, chỉ máy này): { ngay cuối, chuỗi ngày liền, danh sách tên lá đã nhặt }. Đứt chuỗi chỉ về 1, không phạt.
export function ghiSo(so, la, homQua) {
  const s = so && typeof so === 'object' ? so : { cuoi: '', chuoi: 0, da: [] };
  if (s.cuoi === la.ngay) return s;
  const chuoi = s.cuoi === homQua ? s.chuoi + 1 : 1, da = s.da.includes(la.ten) ? s.da : [...s.da, la.ten];
  return { cuoi: la.ngay, chuoi, da };
}
export const TONG_LA = LA_THUONG.length + LA_HIEM.length + LA_QUY.length; // 48
