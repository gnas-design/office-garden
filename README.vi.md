# Office Garden

**Bảng task của bạn, thành một văn phòng 3D biết sống.**

### [▶ Chơi thử ngay](https://gnas-design.github.io/office-garden/)

*Chạy ngay trong trình duyệt: không cần đăng ký, dữ liệu mẫu.*

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue)](LICENSE) [![Chơi thử](https://img.shields.io/badge/live_demo-GitHub_Pages-2ea44f)](https://gnas-design.github.io/office-garden/) [![Runs on Convex + Cloudflare free tier](https://img.shields.io/badge/runs_on-Convex_%2B_Cloudflare_free_tier-f38020)](docs/getting-started.md)

Office Garden biến bảng task (Linear, Jira hoặc API riêng) thành một văn phòng 3D góc nghiêng nhỏ xinh. Mỗi đồng nghiệp là một nhân vật ngồi ở bàn, làm việc đúng vai của mình. Bấm vào một task, những sợi dây phát sáng nối tất cả những người từng làm task đó. Đăng nhập rồi đi dạo, chat, chụp ảnh photobooth, nuôi pet, làm nông trại, hát karaoke hoặc thách đồng nghiệp một ván game.

[![Video giới thiệu, bấm để xem bản 3:52](docs/img/tour.gif)](https://github.com/gnas-design/office-garden/releases/download/v1.0.0/office-garden-feature-tour.mp4)

🎬 **[Xem video giới thiệu 3:52](https://github.com/gnas-design/office-garden/releases/download/v1.0.0/office-garden-feature-tour.mp4)** · [mục lục chương](https://github.com/gnas-design/office-garden/releases/tag/v1.0.0)

![Toàn cảnh văn phòng](docs/img/office-overview.png)
![Dây nối người cùng task](docs/img/task-wires.png)
![Game Room](docs/img/game-room.png)

> English: [README.md](README.md)

## Dành cho ai

**Một văn phòng ảo cho các startup từ 6 đến 20 người.**

Ở quy mô đó, ai cũng nên biết ai. Vậy mà những ngày làm từ xa, văn phòng tách hai nơi và hàng đống task nối đuôi nhau cứ lặng lẽ biến đồng nghiệp thành một cái tên trong danh sách chat. Office Garden cho cả đội một góc nhỏ, ấm áp để *ở cạnh nhau*: thấy ai đang làm gì, đi lại bàn nhau chào một câu, rồi cùng chơi.

Mọi thứ xoay quanh một mục tiêu: **cho mọi người một lý do để quay lại mỗi ngày.**

- 🌱 **Nhịp mỗi ngày:** nhiệm vụ ngày, quẻ xăm hôm nay, chú pet đang chờ bạn, luống rau chín trong lúc bạn làm việc.
- 🎮 **Game nhanh với đồng nghiệp:** một ván rắn 2 phút giờ nghỉ trưa, phục thù ở Võ đài, một ván Splendor hay cờ vua.
- 🏆 **Những thành tích nhỏ mà ai cũng thấy:** điểm Công Đức, danh hiệu tuần và bảng xếp hạng.
- 💬 **Tương tác thật, không phải thêm một cái dashboard:** bong bóng chat, cảm xúc, ôm nhau, đêm karaoke và bức tường ảnh photobooth lưu kỷ niệm cả đội.

Không họp, không giám sát, không áp lực. Chỉ là một nơi cả đội thật sự muốn mở ra.

## Chạy thử trong 1 phút

Chỉ muốn xem qua? Mở [bản chơi thử](https://gnas-design.github.io/office-garden/). Muốn tự chạy thì cần Node.js 21.7 trở lên. Không cần tài khoản hay API key.

```bash
git clone https://github.com/gnas-design/office-garden.git
cd office-garden
npm install
npm run demo        # build bản demo tĩnh vào demo-dist/ rồi mở http://127.0.0.1:5300
```

Bản demo chạy hoàn toàn trong trình duyệt với dữ liệu mẫu (tên giả): đi lại trong văn phòng, mở task và dây nối, chơi các game một người, cả nuôi pet và làm Nông Trại, vì mã Worker Vườn Pet / Nông Trại chạy ngay trong trang với SQLite (WebAssembly) thay cho D1. Chơi nhiều người, Karaoke (YouTube) và album ảnh chung cần bản tự triển khai. Xem [docs/getting-started.md](docs/getting-started.md).

## Tính năng chính

- Văn phòng 3D tự co giãn theo team, vai trò và văn phòng
- Bảng task có dây nối người cùng task, Kanban, hồ sơ trên bàn từng người
- Nhân vật có trình tạo avatar và tủ đồ; đi lại, ngồi, cảm xúc, vuốt má, ôm, hôn lén
- Chat, Photobooth có tường ảnh
- Game: Rắn Công Sở (snake2048), Võ đài, Splendor, cờ vua, cờ tướng, caro, lô tô, Ném tuyết mùa Noel (đua xe có trong mã nhưng đang bảo trì)
- Phòng Karaoke VIP, gym có boss tuần, hồ bơi
- Vườn Pet (pet, trứng, dọn dẹp, Công Đức) và Nông Trại Vui Vẻ (trồng, chợ, thu hoạch, robot Win)
- Nhiệm vụ hằng ngày, danh hiệu tuần, top 3, mùa lễ, bảng cập nhật trong app, trang admin gửi quà Công Đức cả đội
- Thân thiện máy yếu: tải chunk khi cần, có ngân sách lệnh vẽ và tam giác

Danh sách đầy đủ kèm phím và luật: [docs/features.md](docs/features.md).

## Chạy hoàn toàn trên gói miễn phí

Office Garden chỉ cần **Convex** và **Cloudflare**, đều ở gói miễn phí. Bản nội bộ gốc chạy cho một team khoảng 30 người trên đúng các gói miễn phí đó.

Chi phí là ràng buộc thiết kế, và app đã được tối ưu chi phí liên tục, từng tính năng một, có đo trên bản đang chạy: Convex chỉ ghi tối đa một lần mỗi ván / hành động, trạng thái thời gian thực không đi qua Convex, relay Cloudflare tự đếm request và tự giảm nhịp trước khi chạm trần miễn phí, frontend là bản tĩnh có tên file băm và cache một năm. Chi tiết và số liệu: [docs/cost.md](docs/cost.md).

## Tự triển khai

Tóm tắt: `npm run setup` dẫn từng bước (hoặc `npm run setup -- --print` chỉ in hướng dẫn): tạo project Convex và deploy `convex/`; deploy `relay/` và `pet-worker/` (kèm một database D1) thành Cloudflare Worker; rồi `npm run deploy:web` build frontend và đưa `dist/` lên Cloudflare Workers static assets. Từng bước: [docs/self-hosting.md](docs/self-hosting.md). Kiến trúc: [docs/architecture.md](docs/architecture.md).

## Giấy phép

AGPL-3.0-or-later, xem `LICENSE` và `NOTICE` (thư viện, âm thanh, nhạc bên thứ ba). Nếu bạn chạy bản Office Garden đã sửa như một dịch vụ mạng thì phải cung cấp mã nguồn cho người dùng.

<sub>Created by SangLN</sub>
