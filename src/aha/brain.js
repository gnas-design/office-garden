// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// "Bộ não" kịch bản của Aha trợ lý, bước 1: luật từ khoá + câu soạn sẵn, KHÔNG AI, 0 mạng.
// Hàm thuần (không DOM / three) để scripts/check-aha.mjs chạy thẳng bằng node.
// answer(q, ctx) → { t: chữ trả lời (\n xuống dòng), go?: [[nhãn nút, khoá chỗ]], tasks?: true (kèm danh sách task của mình), fb?: true (kèm nút Góp ý), id }
// ctx = { name: tên hiển thị của mình | '', tasks: [{ id, title, status }] task chưa xong của mình }.

// Bỏ dấu + chữ thường: "Cách dùng" ~ "cach dung" (người gõ không dấu vẫn khớp).
export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9/ ]+/g, ' ').replace(/\s+/g, ' ').trim();

export const CHIPS = [['Task của tôi', 'task cua toi'], ['Cách dùng app', 'cach dung app'], ['Văn phòng có gì vui?', 'van phong co gi vui'], ['Kể chuyện vui', 'ke chuyen vui']];

// 20 câu đùa công sở, không nhắm người thật ("Chuyện vui").
export const JOKES = [
  'Deadline giống người yêu cũ: không gặp thì nhớ, gặp rồi thì sợ 😅',
  'Em hỏi task: "Bao giờ xong?" Task đáp: "Khi nào anh / chị mở em ra đã" 📂',
  'Họp 5 phút thôi nha, nói vậy chứ em đã sạc pin cho 1 tiếng rồi 🔋',
  '"Em sửa nhanh thôi" là câu nói dài nhất trong ngành phần mềm ⏳',
  'Bug không biến mất, nó chỉ chuyển sang môi trường khác sống 🐞',
  'Cà phê sáng là bản cập nhật bắt buộc trước khi chạy hệ điều hành con người ☕',
  'Em không lười đâu, em đang ở chế độ tiết kiệm năng lượng thôi 🔋',
  'Ctrl + Z ngoài đời mà có thật thì em đã không bay lạc vào khu hút thuốc 🙈',
  'Task "Review" giống nồi cơm điện: cứ để đó, lát mở ra là chín 🍚',
  'Wifi văn phòng yếu là lúc mọi người nói chuyện với nhau nhiều nhất 📶',
  'Em đếm cừu không ngủ được, đếm task thì ngủ ngay 😴',
  '"Chạy trên máy em được mà" là câu thần chú cổ nhất của dân code 🧙',
  'Thứ Hai là ngày em bay chậm nhất, chắc do trọng lực cuối tuần còn sót lại 🪐',
  'Em là robot nên không ăn trưa, nhưng em rất hiểu cảm giác 11h59 của mọi người 🍜',
  'Email "gửi lại bản cuối" thường có tên file: cuoi_cung_that_su_v7.docx 📎',
  'Bàn làm việc gọn gàng là dấu hiệu của một ngăn kéo rất bừa bộn 🗄️',
  'Nghỉ giải lao 5 phút ở Game Room, ra về thì đã thành... Elo cao hơn 🎮',
  'Em có bóng đèn trên đầu, nhưng ý tưởng hay nhất vẫn đến lúc mọi người đang tắm 💡',
  'Pet ở Vườn Pet đói thì kêu, task đói thì... chỉ lặng lẽ trễ hạn 🐾',
  'Đi gym văn phòng một buổi, về khoe cả tuần: chuẩn quy trình 💪',
];

const NO_TASK = 'Quét xong: anh / chị không có task nào đang mở. Thảnh thơi thì ghé Café hoặc Game Room nha ☕';
const statusVi = { todo: 'To do', in_progress: 'Đang làm', review: 'Review' };
export function taskAnswer(ctx) {
  const ts = ctx.tasks || [];
  if (!ts.length) return NO_TASK;
  const c = (s) => ts.filter((t) => t.status === s).length, parts = [];
  for (const s of ['in_progress', 'review', 'todo']) if (c(s)) parts.push(`${c(s)} ${statusVi[s]}`);
  return `Quét xong: anh / chị có ${ts.length} task chưa xong (${parts.join(', ')}). Bấm tên task để mở chi tiết nha 📋`;
}

// Mỗi luật: k = cụm từ khoá (đã bỏ dấu, khớp theo từ); câu dài khớp nhiều cụm hơn thì thắng. t có thể là hàm (ctx) → chữ.
// ~40 câu hỏi thường gặp, đúng với app.
export const RULES = [
  // --- Task ---
  { id: 'task', k: ['task cua toi', 'task', 'viec cua toi', 'cong viec', 'dang lam gi', 'nhiem vu', 'ticket', 'issue'], t: taskAnswer, tasks: true },
  { id: 'review', b: 1, k: ['review', 'cho duyet'], t: (c) => { const n = (c.tasks || []).filter((x) => x.status === 'review').length; return n ? `Anh / chị có ${n} task đang chờ Review. Mở thẻ để xem ai đang giữ nha 👀` : 'Không có task nào của anh / chị đang chờ Review ✅'; }, tasks: true },
  { id: 'linear', k: ['linear', 'dong bo', 'cap nhat task', 'sync'], t: 'Task lấy từ Linear, tự đồng bộ mỗi 30 phút (không có nút đồng bộ tay). Sửa trên Linear xong đợi một lúc là văn phòng cập nhật 🔄' },
  { id: 'daynoi', k: ['day noi', 'lich su task', 'ai lam task', 'xem task'], t: 'Bấm một task (cột Dự án bên trái hoặc thẻ trên bảng) là thấy dây nối tới những người từng làm task đó, kèm panel chi tiết 🧵' },
  { id: 'kanban', k: ['kanban', 'cot du an', 'du an', 'bang task'], t: 'Cột "☰ Dự án" bên trái liệt kê task, lọc theo trạng thái được. Người PM đứng cạnh bảng Kanban trong khu của mình 📊' },
  { id: 'quatai', k: ['qua tai', 'nhieu task'], t: 'Ai nhiều task đang làm quá thì cạnh tên hiện 🔥 quá tải. Thấy đồng nghiệp bốc lửa thì mời ly cà phê nha ☕' },
  // --- Cách dùng app ---
  { id: 'howto', k: ['cach dung app', 'huong dan', 'dung app', 'bat dau', 'help', 'tro giup'], t: 'Em tóm tắt nhanh:\n• WASD / mũi tên để đi, giữ Shift để chạy\n• Bấm sàn để tự đi tới, bấm ghế để ngồi\n• Phím / để chat, 😊 để thả cảm xúc\n• 🎮 Game ở thanh dưới: Gym, Hồ bơi, Vườn Pet, Võ đài, Photobooth…\nHỏi em từng món cũng được nha 💡' },
  { id: 'walk', k: ['di lai', 'di chuyen', 'wasd', 'phim di', 'chay nhanh', 'shift'], t: 'WASD hoặc phím mũi tên để đi, giữ Shift để chạy (nhanh gần gấp đôi). Bấm chuột lên sàn là nhân vật tự tìm đường tới 🚶' },
  { id: 'sit', k: ['ngoi', 'ghe', 've cho', 'sofa', 'beanbag'], t: 'Bấm vào ghế, sofa hoặc beanbag là tới ngồi. Bấm nút bên dưới để về bàn của mình 🪑', go: [['Về chỗ', 'seat']] },
  { id: 'chat', k: ['chat', 'nhan tin', 'go chu', 'phim /'], t: 'Bấm phím / để mở ô chat, gõ rồi Enter. Lời nói hiện thành bong bóng trên đầu nhân vật cho người đứng gần thấy 💬' },
  { id: 'emote', k: ['cam xuc', 'emoji', 'tha tim', 'bieu cam'], t: 'Nút 😊 ở thanh dưới mở bảng cảm xúc; chọn một cái là hiện cạnh tên anh / chị vài giây 😊' },
  { id: 'social', k: ['vuot ma', 'om', 'hon len', 'hon ai', 'dong nghiep'], t: 'Rê chuột lên đồng nghiệp sẽ thấy 💞 cạnh tên; bấm vào là có 🖐️ Vuốt má · 🤗 Ôm · 💋 Hôn lén. Ôm thì người kia phải ôm lại (hoặc chê 😝), vuốt má theo cấp bậc 🤗' },
  { id: 'camera', k: ['camera', 'zoom', 'xoay', 'goc nhin', 'tim toi'], t: 'Kéo chuột để di chuyển, cuộn để zoom (góc nhìn cố định, không xoay). Nút "📍 Tìm tôi" đưa camera về nhân vật của anh / chị; phím 0 xem toàn cảnh 🎥' },
  { id: 'profile', k: ['ho so', 'thong tin nguoi', 'xem nguoi'], t: 'Bấm vào một người là mở hồ sơ: vai trò, task đang làm, task từng tham gia 🪪' },
  { id: 'outfit', k: ['thay do', 'trang phuc', 'nhan vat', 'toc', 'mu', 'doi ao', 'phong thay do'], t: 'Phòng thay đồ có cửa trong văn phòng: đổi giới tính, tóc, mũ, thân hình, chiều cao… Mọi người đều thấy bộ mới của anh / chị 👕' },
  { id: 'music', k: ['nhac', 'may hat', 'lofi', 'bai hat', 'tat tieng', 'am thanh'], t: 'Máy hát đĩa có 5 bài lofi, bật / tắt ở nút nhạc. Game có tiếng riêng, nhạc văn phòng tự nhường khi vào game 🎵' },
  { id: 'lag', k: ['lag', 'giat', 'cham', 'nong may', 'fps', 'pin'], t: 'Văn phòng tự hạ khung hình khi anh / chị không thao tác để máy mát. Máy vẫn nặng thì thử đóng bớt tab, hoặc báo em một góp ý kèm tên máy nhé 🛠️', fb: true },
  { id: 'login', k: ['mat khau', 'dang nhap', 'quen mat khau', 'doi mat khau', 'tai khoan'], t: 'Cái này em không làm hộ được 🙏 Quên mật khẩu thì anh / chị nhờ SangLN đặt lại giúp nhé. Em không bao giờ hỏi mật khẩu đâu.' },
  { id: 'khoa', k: ['khoa', 'gio vang', 'khong vao duoc', 'bi khoa'], t: 'Màn "Giờ vàng làm việc" hiện theo lịch giờ làm của từng nhóm. Hết giờ là vào lại được; thắc mắc thì hỏi SangLN nha ⏰' },
  { id: 'update', k: ['cap nhat', 'ban moi', 'tinh nang moi', 'co gi moi'], t: 'Nút "📢 Cập nhật" ở góc trên mở bảng các thay đổi mới của văn phòng. Có bản app mới thì thanh "Có phiên bản mới" hiện, bấm là tải lại 📢' },
  // --- Văn phòng có gì vui ---
  { id: 'fun', k: ['van phong co gi vui', 'co gi vui', 'choi gi', 'giai tri', 'buon chan', 'chan qua'], t: 'Nhiều lắm nè:\n• 🎮 Game Room: Splendor, Đua xe, Góc Vinh Danh TOP tuần\n• 🥊 Võ đài: 6 môn võ, leo thang 18 bot\n• 🏋️ Gym & 🏊 Hồ bơi: minigame từng máy tập, Boss chung cuối tuần\n• 🐾 Vườn Pet: nuôi một bé pet\n• 📸 Photobooth ở Café\nChọn một chỗ, em dẫn đi!', go: [['Gym', 'gym'], ['Vườn Pet', 'pets'], ['Võ đài', 'ring'], ['Photobooth', 'booth']] },
  { id: 'game', k: ['game room', 'game', 'tro choi'], t: 'Game Room có Splendor (2–4 người, chơi với bot được), Đua xe trên TV, bàn Rắn Công Sở và Góc Vinh Danh (TOP tuần). Rắn đang bảo trì 🎮', go: [['Splendor', 'splendor'], ['Đua xe', 'racer']] },
  { id: 'splendor', k: ['splendor', 'ngoc', 'bai'], t: 'Splendor: 2–4 người, mỗi lượt 30 giây, có Elo. Ngồi một mình thì chơi với 1–3 bot; người khác xin vào được 💎', go: [['Tới bàn Splendor', 'splendor']] },
  { id: 'racer', k: ['dua xe', 'xe', 'moto'], t: 'Đua xe: ngồi sofa trước TV, đua với bot ngay trên máy mình 🏎️', go: [['Tới sofa đua xe', 'racer']] },
  { id: 'ring', k: ['vo dai', 'danh nhau', 'dam', 'boxing'], t: 'Võ đài: 6 môn võ, đấm / đá / đỡ / kỹ năng / Nộ. Leo thang 18 bot theo Elo, hoặc đấu người thật có phòng chờ 🥊', go: [['Lên võ đài', 'ring']] },
  { id: 'gym', k: ['gym', 'tap', 'nang ta', 'may chay', 'yoga', 'boss'], t: 'Gym có giáo án mỗi ngày và minigame ở từng máy (máy chạy, tạ, chèo, squat, tâng cầu). Còn có Boss tuần cả văn phòng cùng đánh ở góc khu Yoga (từ thứ Ba 10/11: xuất hiện thứ 3 và thứ 6, máu 9.000) 💪', go: [['Tới Gym', 'gym']] },
  { id: 'pool', k: ['ho boi', 'boi', 'nhay cau'], t: 'Hồ bơi thi đấu ngay cạnh Gym: đi xuống nước là bơi, leo cầu để nhảy 🏊', go: [['Tới hồ bơi', 'pool']] },
  { id: 'pet', k: ['vuon pet', 'pet', 'thu cung', 'meo', 'con cho', 'nuoi'], t: 'Vườn Pet ở sân phía tây, qua cửa hông. Mỗi người nuôi 1 bé: cho ăn, chải lông, tắm, dọn chuồng; ví 🪷 Công Đức để mua đồ 🐾', go: [['Tới Vườn Pet', 'pets']] },
  { id: 'cong-duc', k: ['cong duc', 'vi cong duc', 'xu'], t: 'Ví 🪷 Công Đức dùng trong Vườn Pet: chăm pet chăm chỉ là có thêm. Em không xem được số dư của anh / chị đâu nha 🪷' },
  { id: 'booth', k: ['photobooth', 'chup anh', 'tu suong', 'album'], t: 'Photobooth ở Café: đếm ngược, làm đẹp, gắn sticker; ảnh lên tường ảnh và album cho cả văn phòng xem 📸', go: [['Tới Photobooth', 'booth']] },
  { id: 'cafe', k: ['cafe', 'ca phe', 'nghi ngoi', 'chill', 'may ban nuoc'], t: 'Café & Chill ở bên phải văn phòng. Uống cà phê là nhân vật được tăng tốc một lúc ☕', go: [['Xem Café', 'cafe']] },
  { id: 'smoke', k: ['hut thuoc', 'thuoc la', 'ban cong', 'lan can'], t: 'Khu hút thuốc ngoài trời cạnh Café, có lan can để tựa và máy bán nước. Đứng đó là nhân vật tự phì phèo (chỉ trong game thôi nha) 🚬' },
  { id: 'top', k: ['top tuan', 'xep hang', 'bang game', 'danh hieu', 'vinh danh', 'top 3'], t: 'Góc Vinh Danh trong Game Room hiện TOP tuần và đổi bảng mỗi vài giây. Lọt TOP 3 là có danh hiệu cạnh tên 🏆', go: [['Xem Game Room', 'game']] },
  // --- Về Aha / góp ý ---
  { id: 'who', k: ['ban la ai', 'aha la ai', 'ten gi', 'em la ai', 'gioi thieu'], t: 'Bíp bíp! Em là Aha, robot trợ lý của SangLN 💡 Em bay vòng văn phòng, trả lời câu hỏi và nhận góp ý. Bản này em còn học theo sổ tay, sau này em sẽ thông minh hơn!' },
  { id: 'feedback', k: ['gop y', 'bao loi', 'loi', 'bug', 'de xuat', 'y kien'], t: 'Anh / chị cứ ghi vào ô góp ý, em lưu lại cho SangLN nha 📝', fb: true },
  { id: 'hide', k: ['an aha', 'tat aha', 'phien qua', 'di di', 'tat robot'], t: 'Dạ, bấm "🙈 Ẩn hôm nay" trên đầu hộp chat là em biến mất tới hết ngày. Mai em lại bay ra chào 👋' },
  { id: 'hello', k: ['xin chao', 'chao', 'hello', 'hi', 'alo'], t: (c) => `Bíp bíp! Chào ${c.name || 'anh / chị'} 👋 Hôm nay em giúp gì được?` },
  { id: 'thanks', k: ['cam on', 'thank', 'tot lam', 'gioi qua', 'hay qua'], t: 'Dạ không có gì ạ, bóng đèn em sáng rực luôn nè 💡' },
  { id: 'time', k: ['may gio', 'gio may', 'hom nay thu', 'ngay may'], t: () => { const d = new Date(), th = ['Chủ nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy'][d.getDay()]; return `Bây giờ là ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}, ${th} ${d.getDate()}/${d.getMonth() + 1} ⏰`; } },
  { id: 'lunch', k: ['an trua', 'an gi', 'doi bung', 'com'], t: 'Em không ăn được, nhưng em đề xuất: ăn no rồi ghé Gym tiêu hao nha 🍜💪' },
  { id: 'tired', k: ['met', 'stress', 'buon', 'ap luc'], t: 'Nghỉ 5 phút đi anh / chị: ghé Café, ra hồ bơi, hoặc ngắm pet ở Vườn Pet. Em bay theo cổ vũ nè 🌿', go: [['Xem Café', 'cafe'], ['Vườn Pet', 'pets']] },
  { id: 'joke', k: ['ke chuyen vui', 'chuyen vui', 'noi dua', 'joke', 'buon cuoi', 'hai huoc'], t: () => JOKES[Math.floor(Math.random() * JOKES.length)] },
];

export const UNKNOWN = 'Câu này em chưa học, bước sau em sẽ thông minh hơn 😅. Anh / chị muốn ghi thành góp ý không?';

// Khớp theo từ (có khoảng trắng hai đầu) để "ta" không ăn vào "tai khoan".
export function match(q) {
  const s = ` ${norm(q)} `;
  if (s.trim().length < 1) return null;
  let best = null, bs = 0;
  for (const r of RULES) {
    let sc = 0;
    for (const k of r.k) if (s.includes(` ${k} `)) sc += k.split(' ').length * 2 + 1; // cụm dài nặng ký hơn
    if (sc && r.b) sc += r.b; // b: cộng điểm khi hoà ("task nào review" → luật review cụ thể hơn luật task chung)
    if (sc > bs) { bs = sc; best = r; }
  }
  return best;
}
export function answer(q, ctx = {}) {
  const r = match(q);
  if (!r) return { id: 'unknown', t: UNKNOWN, fb: true };
  return { id: r.id, t: typeof r.t === 'function' ? r.t(ctx) : r.t, go: r.go, tasks: r.tasks && (ctx.tasks || []).length > 0, fb: !!r.fb };
}

// Câu chào khi lượn tới: lần đầu trong ngày là câu giới thiệu.
export function greetLine(first, ctx = {}) {
  if (first) return 'Bíp bíp! Em là Aha, trợ lý SangLN. Cần gì cứ bấm em nha 💡';
  const n = (ctx.tasks || []).length, pool = ['Bíp bíp! Góp ý gì cho app thì nạp vào bộ nhớ em nha 📝', 'Bíp bíp! Đứng lâu mỏi chân thì ghé Café làm ly cà phê nha ☕', 'Bíp bíp! Em đang tuần tra, mọi thứ ổn định 🛰️'];
  if (n) pool.push(`Bíp bíp! Quét xong: hôm nay anh / chị có ${n} task chưa xong, cố lên! 💪`);
  if (ctx.petHungry) pool.push('Bíp bíp! Cảm biến báo pet của bạn hơi đói 🐾');
  return pool[Math.floor(Math.random() * pool.length)];
}
