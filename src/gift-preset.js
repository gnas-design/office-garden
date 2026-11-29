// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎁 Mẫu quà cả đội + thông báo admin. Trang ⚙️ cài đặt admin mục "Quà cả đội" điền sẵn từ đây; sửa được trong form trước khi gửi.
// Worker: POST /admin/gift (pet-worker/src/gift.js).
export const GIFT_PRESET = {
  id: 'example-gift', // ref sổ 'gift:<id>:<email>' (UNIQUE): giữ nguyên id thì chạy lại không cộng đôi; đợt quà mới thì đổi id
  amount: 2000,
  exclude: [], // email không nhận quà / không thấy thông báo
  notice: {
    title: 'Quà cho cả đội 🎁',
    body: 'Cảm ơn mọi người đã đồng hành cùng team. Mỗi người nhận 2.000 🪷 Công Đức để mua sắm trong văn phòng.\nChúc cả đội một tuần vui vẻ!',
    btn: 'Cảm ơn',
    days: 7, // thông báo hiện trong 7 ngày cho ai chưa mở app
  },
};
