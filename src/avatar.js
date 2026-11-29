// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Các lựa chọn để mỗi người tự tạo nhân vật. Server (convex/people.js) chỉ nhận đúng các khoá này.
// type 'color' = bảng màu; còn lại = chọn 1 trong các kiểu có sẵn.
const PALETTE = ['#f8fafc', '#1f2330', '#3b3f58', '#64748b', '#ef4444', '#f97316', '#facc15', '#4ade80', '#14b8a6', '#60a5fa', '#6366f1', '#a78bfa', '#f472b6', '#8d6e52'];

export const AVATAR_OPTIONS = [
  { key: 'gender', label: 'Giới tính', values: [['male', 'Nam'], ['female', 'Nữ']] },
  { key: 'skin', label: 'Màu da', type: 'color', values: ['#f5d3b5', '#f1c9a5', '#e8b98a', '#d9a477', '#c99468', '#a5714e', '#7a4f35'] },
  { key: 'hairStyle', label: 'Kiểu tóc', values: [['short', 'Ngắn'], ['side', 'Mái lệch'], ['spiky', 'Dựng'], ['curly', 'Xoăn'], ['bob', 'Bob'], ['long', 'Dài'], ['bun', 'Búi'], ['ponytail', 'Đuôi ngựa'], ['bald', 'Trọc']] },
  { key: 'hairColor', label: 'Màu tóc', type: 'color', values: ['#1a1a1a', '#3b2416', '#5a3825', '#8a6a4a', '#c28e4e', '#e6c27a', '#b23a48', '#6d5bd0', '#9ca3af'] },
  { key: 'eyes', label: 'Mắt', values: [['dot', 'Tròn'], ['wide', 'To'], ['happy', 'Cười'], ['sleepy', 'Lim dim']] },
  { key: 'mouth', label: 'Miệng', values: [['none', 'Không'], ['smile', 'Cười'], ['neutral', 'Mím'], ['open', 'Há']] },
  { key: 'glasses', label: 'Kính', values: [['none', 'Không'], ['round', 'Tròn'], ['square', 'Vuông'], ['sun', 'Kính râm']] },
  { key: 'beard', label: 'Râu', values: [['none', 'Không'], ['stubble', 'Lún phún'], ['mustache', 'Ria mép'], ['full', 'Quai nón']] },
  { key: 'hat', label: 'Trên đầu', values: [['none', 'Không'], ['headphones', 'Tai nghe'], ['cap', 'Mũ lưỡi trai'], ['beanie', 'Mũ len'], ['beret', 'Mũ nồi']] },
  { key: 'build', label: 'Thân người', values: [['xslim', 'Rất gầy'], ['slim', 'Gầy'], ['normal', 'Vừa'], ['broad', 'Đô'], ['xbroad', 'Rất đô']] },
  { key: 'height', label: 'Chiều cao', values: [['xshort', 'Rất thấp'], ['short', 'Thấp'], ['normal', 'Vừa'], ['tall', 'Cao'], ['xtall', 'Rất cao']] },
  { key: 'top', label: 'Áo', values: [['tshirt', 'Áo thun'], ['hoodie', 'Hoodie'], ['shirt', 'Sơ mi'], ['blazer', 'Vest']] },
  { key: 'topColor', label: 'Màu áo', type: 'color', values: ['role', ...PALETTE] },
  { key: 'pants', label: 'Màu quần', type: 'color', values: ['#3a3f55', '#1f2330', '#1e3a8a', '#64748b', '#8d6e52', '#d6c7a1', '#f8fafc'] },
  { key: 'shoes', label: 'Màu giày', type: 'color', values: ['#1f2330', '#f8fafc', '#8d6e52', '#ef4444', '#60a5fa', '#facc15'] },
];

// Bộ mặc định theo giới tính: chọn Nam / Nữ trong trình tạo nhân vật sẽ áp các giá trị này.
export const genderDefaults = (gender) => (gender === 'female'
  ? { gender, hairStyle: 'long', beard: 'none', build: 'slim' }
  : { gender, hairStyle: 'short', build: 'normal' });

// Nhân vật mặc định = diện mạo cũ theo role (dev đeo tai nghe, designer búi tóc, HoP mặc vest...).
export function defaultAvatar(def) {
  return {
    gender: 'male',
    skin: def.skin || '#e8b98a',
    hairStyle: def.role === 'designer' ? 'bun' : 'short',
    hairColor: def.hair || '#1a1a1a',
    eyes: 'dot',
    mouth: 'none',
    glasses: ['hop', 'ba', 'em'].includes(def.role) ? 'round' : 'none',
    beard: 'none',
    hat: def.role === 'dev' ? 'headphones' : def.role === 'pdm' ? 'beret' : 'none',
    build: 'normal',
    height: 'normal',
    top: def.role === 'hop' ? 'blazer' : 'tshirt',
    topColor: def.role === 'hop' ? '#3b3f58' : 'role',
    pants: '#3a3f55',
    shoes: '#1f2330',
  };
}

export const resolveAvatar = (def, saved) => ({ ...defaultAvatar(def), ...(saved || {}) });
