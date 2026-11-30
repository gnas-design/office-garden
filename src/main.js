// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { ROLES, STATUS, PRIORITY, OFFICES, canPat, PAT_COOLDOWN_MS, KISS_COOLDOWN_MS, HUG_WAIT_MS } from './data.js';
import { loadBoard, getSession, logout, CONVEX_SITE_URL } from './api.js';
import { createSplendor } from './splendor.js';
import { fireBadge, FIRE_MAX_LIVE, FIRE_WEAK, FIRE_NAMETAG_CHAMP } from './titleFire.js';
import { chot } from './top3time.js'; // chấm vàng nút 🏆 Xếp hạng (mốc chốt thứ Năm 21:00)
import { createSnake } from './snake.js';
import { createLocalSnakeRelay, createLocalDuelRelay } from './local.js';
import { hueOfName } from './snake2048/hue.js';
import { SNAKE_CLOSED, SNAKE_DEV, SNAKE_MAINT_TEXT } from './snake2048/maint.js';
import { createRacer, RACE_MAINTENANCE } from './racer.js';
import { batchStaticAsync } from './batch.js';
import { karaGeo } from './karaoke/geo.js'; // 🎤 Phòng Karaoke VIP: toạ độ (chặn đường, ghế, độ cao sân khấu); trang trí / màn hát là chunk lười src/karaoke/
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'; // gộp tấm kính gian Võ đài (batch.js đã kéo sẵn, +0 KB)
import { createNav } from './nav.js';
import { createMirrorWall } from './mirror.js';
import { createChat } from './chat.js';
import { socialSound } from './socialSfx.js';
import { thacGeo, streamDist } from './pet/thac-geo.js'; // 💧 Hồ bậc thang đá trắng: ao to (G.ponds), toạ độ thác / ô pet (hàm thuần)
import { buildThacBase } from './pet/thac-base.js'; // 💧 vách đất đá + biển mây dưới mép nam / tây vườn (gói chính: che vết cắt ngay lúc mở app)
import { denGeo } from './den/height.js'; // ☁️ Đảo Đền An Lành: độ cao / nav / thang cuốn (gói chính, chunk cảnh src/den/index.js nạp lười)
import { drawnToday, whoKey } from './den/book.js';
import { amLayout, teaSeats, ben2 } from './den/spots.js'; // menu Game → bàn cờ đảo am (hàm thuần nhỏ, không kéo chunk đền)
import {
  std, boxMesh, createCharacter, createWorkstation, createBoard, createPlant, animateCharacter,
  createTallPlant, createSnakePlant, createMonstera, createSofa, createArmchair, createCoffeeTable, createBeanbag, createLounger, createPouf, createBlobRug,
  createBookshelf, createCoffeeBar, createWaterCooler, createFloorLamp, createWallArt, createGlassWall, createRoundRug,
  createFolderInstances, createSideTable, setStanding, setOutfit, createDoorFrame,
  createRecordPlayer, createNewsBoard, createSpeaker, createMaintenanceBarrier, createSnakeTable, SNAKE_TABLE, createTV, createNeon, createSplendorTable, createGameBoard, FAME_BOARD,
  createMirrorPanel, MIRROR_FACE, BENCH_BAR_Y, createDivingBoard, BOARD_LEN, createGoldColumn, createYogaBall, createSmokePuffs, animatePuffs, createPhotoBooth, createPhotoWall,
  createTreadmill, createBenchPress, createDumbbellRack, createYogaMat, createPool, createSunLounger, createUmbrella, createLifeguardChair, createStartBlock,
  createExerciseBike, createRowingMachine, createPunchingBag, createSquatRack, createCableMachine, createKettlebells, createMedicineBalls, createLockers, createStudioFlash, createRingLight, createBulbFrame,
  createBoxingRing, createRingLights, createHitSpark, RING_H, createFilingCabinet, createCandyJar, createProductShelf,
  createDsaMarking, createDsaSign, createNoLitterSign, createAshBin, createRecycleBin, createWasteBin, createVendingMachine, createCan, CAN_COLORS, LEAN_RAIL_Y, LEAN_STYLES,
} from './world.js';
import { createLofi } from './music.js';
import { BUDGET, budgetLevel, budgetText } from './budget.js';
import { buildZoneDecor, ZONE_COLORS, tickRides, rideLift } from './zoneDecor.js';
import { createFollow, createFollowNotice } from './follow.js'; // 👣 Đi theo người khác
import * as boot from './boot.js'; // màn tải có thanh tiến độ thật
import { khuTick, khuPending, KHU_MOI } from './khuMoi.js'; // ✨ khu mới: khai báo + đo lượt ghé; thẻ / chip / vệt dẫn ở chunk lười khuMoiGuide.js ("Dẫn đường khu mới")

// Phòng thử pet (Vườn Pet bước B0): ?petlab=1 chỉ nạp chunk pet + cảnh mẫu (src/petlab.js), không dựng văn phòng.
if (new URLSearchParams(location.search).get('petlab') === '1') { boot.finish(); await import('./petlab.js'); await new Promise(() => {}); }
// Trang Splendor riêng (#splendor = chơi, #splendor-xem = xem; 7.15): chỉ đăng nhập + bàn Splendor (chunk src/splendorPage.js), KHÔNG dựng
// văn phòng 3D / relay / pet / farm. Văn phòng tự chuyển cả tab sang đây khi ván của mình bắt đầu hoặc khi chọn xem.
if (/^#splendor(-xem)?$/.test(location.hash)) {
  boot.finish();
  await import('./splendorPage.js').then((m) => m.bootSplendorPage(), (err) => { const b = document.getElementById('splBoot'); if (b) { b.querySelector('.spl-boot-msg').textContent = `Không tải được bàn Splendor (${err?.message || 'lỗi mạng'}).`; b.classList.add('err'); } });
  await new Promise(() => {});
}
const $ = (s) => document.querySelector(s);
const stage = $('#stage');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

await boot.step('data');
const board = await loadBoard();
await boot.step('office');
const { tasks: TASKS } = board;
// Khách (board.guests: người tự đăng ký chọn bộ phận "Khác"): nhân vật không ghế, "nhà" ở Café (GUEST_ROLE, chỗ đứng tính sau khi có nav).
const GUEST_DEFS = (board.guests || []).filter((g) => g?.name && !board.members.some((m) => m.name === g.name))
  .sort((a, b) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0))
  .map((g, i) => ({ id: `guest${i}`, name: g.name, role: 'guest', office: '', skin: g.skin, hair: g.hair, guest: true, self: !!g.self, joinedAt: g.joinedAt })); // self: admin đổi bộ phận / xoá trong panel
const MEMBERS = [...board.members, ...GUEST_DEFS];

// ---------------------------------------------------------------------------
// Renderer / camera (orthographic -> cảm giác 2.5D isometric)
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); // laptop 2 GPU (Windows mặc định iGPU): xin card rời cho cảnh chính; renderer phụ (xem trước thay đồ, kho mùa, Píp) giữ mặc định
// Hiệu năng ưu tiên hơn đồ hoạ: luôn độ phân giải 1x, 20 fps, bóng đơn giản (không có nút chuyển).
const perf = () => ({ pixelRatio: 1, fps: 20, softShadow: false }); // 20 = chia hết cho 60 Hz lẫn 120 Hz (24 trên màn 60 Hz thực ra ra 20)
renderer.setPixelRatio(perf().pixelRatio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.appendChild(renderer.domElement);
// Tên GPU (WEBGL_debug_renderer_info) + có vẽ bằng phần mềm không (SwiftShader / llvmpipe / Microsoft Basic Render): cho đồng hồ ?fps=1 và dải báo "vẽ bằng CPU".
const GPU_NAME = (() => { try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''); } catch { return ''; } })();
const SOFT_GL = /SwiftShader|llvmpipe|Software|Microsoft Basic Render/i.test(GPU_NAME);
// ⏱ Đồng hồ ẩn `?fps=1` (chunk src/perfhud.js, chỉ nạp khi có tham số): tắt thì chỉ còn một phép kiểm null mỗi khung.
let fpsMeter = null;
if (new URLSearchParams(location.search).get('fps') === '1') import('./perfhud.js').then(({ mountFpsMeter }) => { fpsMeter = mountFpsMeter({ renderer, gpu: GPU_NAME, soft: SOFT_GL }); }).catch((e) => console.warn('[fps]', e));

const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.className = 'labels';
stage.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
const VIEW = 26;
// Camera trực giao: khoảng cách tới tâm nhìn không đổi hình (chỉ `zoom` mới phóng to), nhưng mặt phẳng gần cắt mọi thứ
// nằm sau lưng camera. Đặt camera đủ xa (gấp 3 hướng isometric 26/24/26, ≈ 132 đv) để cả khối văn phòng + gym + hồ bơi
// kéo dài về phía người xem không bị cắt khi nhìn xuống mép dưới; far nới tương ứng.
const CAM_OFFSET = new THREE.Vector3(78, 72, 78);
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 600);
camera.position.copy(CAM_OFFSET);
const controls = new OrbitControls(camera, renderer.domElement);
// Điều khiển kiểu bản đồ, góc nhìn cố định (góc A): kéo trái / phải = dời bản đồ trên mặt sàn, cuộn = zoom vào chỗ con trỏ.
// Không cho người dùng xoay (enableRotate = false) nhưng KHÔNG kẹp góc phương vị: các camera riêng (trạm gym / hồ bơi, Vườn Pet, võ đài) vẫn tự đặt góc của chúng.
controls.enableDamping = true;
controls.dampingFactor = 0.12;
controls.screenSpacePanning = false;
controls.zoomToCursor = true;
controls.zoomSpeed = 2.4;
controls.panSpeed = 1.3;
controls.enableRotate = false;
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
controls.listenToKeyEvents(window); // phím mũi tên để di chuyển
controls.keyPanSpeed = 25;
controls.minZoom = 0.25; // Toàn cảnh với cả gym có thể cần < 0.3
controls.maxZoom = 4;
controls.minPolarAngle = 0.5;
controls.maxPolarAngle = 1.15;

const TAG_GAP = 0.2; // khoảng hở từ đỉnh đầu tới nhãn tên
const TAG_LIFT_MAX = 28; // px: nhãn đè lên người khác thì nhích lên tối đa bấy nhiêu, quá thì làm mờ
let labelsDirty = true; // nhãn HTML cần cập nhật vị trí ở khung kế (xem tick)
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight, a = w / h;
  camera.left = (-VIEW * a) / 2;
  camera.right = (VIEW * a) / 2;
  camera.top = VIEW / 2;
  camera.bottom = -VIEW / 2;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  labelRenderer.setSize(w, h);
  labelsDirty = true;
}
addEventListener('resize', resize);
resize();

scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c2d6, 1.1));
const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
sun.position.set(14, 26, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024); // vùng bóng giờ rộng (có gym/hồ); shadow map hiếm khi vẽ lại nên 1024 vẫn rẻ
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun);

// ---------------------------------------------------------------------------
// Bố cục: một văn phòng chung, mỗi team một khu. Manager ngồi chung với team của mình.
//   Hàng 1: [phòng HoP ở góc] | PM · BA | Product Design — Hàng 2: Engineering | QC — Hàng 3 (chỉ khi có người): HR | Marketing
//   Dải bên phải: phòng Café & Chill (trong) + Game Room (ngoài), ngăn bằng vách kính.
// Trong mỗi khu, người cùng văn phòng (Hà Nội / Sài Gòn) ngồi thành một nhóm, các nhóm đặt cạnh nhau và ngăn bằng một vạch chia
// (trừ HR: một nhóm duy nhất, trưởng nhóm hàng trên, nhân viên hàng dưới, bất kể văn phòng).
// ---------------------------------------------------------------------------
const SEAT_W = 3.2, SEAT_D = 3.8, STAND_W = 2.6, STAND_D = 2.2, GAP = 2.4, MARGIN = 2.6, GROUP_GAP = 0.8;
const STANDING = ['hop', 'pm']; // đứng (PM ở bảng Kanban, HoP đi vòng), còn lại ngồi bàn
// main: role quyết định màu thảm của khu (trừ khi có `color`: màu sàn + chữ nhãn của khu, HR và Marketing dùng chung xanh dương nhẹ); roles: thứ tự chỗ ngồi trong nhóm (manager ngồi đầu).
// Màu riêng khu theo tính cách phòng ban (src/zoneDecor.js ZONE_COLORS, 05/11): Engineering xám than + mảng HN / SG tông tối (tint),
// HR cam đào, Marketing vàng nắng (trước đây HR / Marketing dùng chung HR_MKT_COLOR xanh dương). Đặt thẳng vì pha trắng từ màu role sẽ bị xám.
const TEAMS = [
  { key: 'product', label: 'PM · BA', main: 'pm', roles: ['pm', 'ba'] },
  { key: 'hop', label: 'Head of Product', main: 'hop', roles: ['hop'] },
  { key: 'design', label: 'Product Design', main: 'designer', roles: ['pdm', 'designer'] },
  { key: 'eng', label: 'Engineering', main: 'dev', color: ZONE_COLORS.eng, roles: ['em', 'dev'] },
  { key: 'qc', label: 'QC', main: 'qc', roles: ['qc'] },
  { key: 'hr', label: 'HR · Nhân sự', main: 'hr', color: ZONE_COLORS.hr, roles: ['hrm', 'gm', 'hr'], mgrRoles: ['hrm', 'gm'] }, // GM ngồi khu HR, hàng trên ngang trưởng nhóm; chức danh GM giữ nguyên, chỉ đổi chỗ ngồi
  { key: 'mkt', label: 'Marketing', main: 'mkt', color: ZONE_COLORS.mkt, roles: ['mktm', 'mkt'] },
];
const ROWS = [['hop', 'product', 'design'], ['eng', 'qc'], ['hr', 'mkt']];
// Động tác ngồi bàn của HR / Marketing mượn của role có sẵn: trưởng nhóm như DM (chống cằm / chỉ màn hình), HR ghi chép như BA, Marketing vẽ như Designer.
const ANIM_ROLE = { gm: 'pdm', hrm: 'pdm', hr: 'ba', mktm: 'pdm', mkt: 'designer', guest: 'walker' }; // khách đứng ở Café: dáng đứng thư thả
const GRID_TEAMS = ['eng', 'hr', 'mkt']; // xếp bàn lưới gần vuông (tối đa 4 cột), khu khác tối đa 2 cột
const MGR_ROW_TEAMS = ['hr']; // một khu duy nhất (không tách HN / SG): trưởng nhóm (role trong team.mgrRoles, mặc định role đầu của team.roles; HR: hrm + gm) hàng trên, nhân viên hàng dưới. Marketing chưa gộp: gộp thì khu rộng 17,6 m, đẩy bề ngang cả văn phòng và dời mọi khu khác
const STAFF_COLS = 5; // tối đa nhân viên mỗi hàng ở các khu trên (hơn thì xuống hàng tiếp)
const DECOR_TEAMS = ['hr', 'mkt']; // chừa dải 1,3 m sau lưng khu cho đồ riêng (bảng ghim / moodboard, tủ, kệ)
const LOUNGE_W = 14; // dải bên phải: phòng Café & Chill + Game Room (rộng hơn cho thoáng)
const SMOKE_W = 9, SMOKE_D = 8.4, SMOKE_WALK = 1.6;
const GARDEN_W = 32, GARDEN_D = 40, GARDEN_DOOR_HW = 1.8; // Vườn Pet (sân v2: rộng 32 × sâu 40 m, cửa hông rộng 3,6 m; sân ở ngoài sàn nên không kẹp theo sàn, nhô quá mép trước sàn vài m, phía tây gym nên không chạm) (sân ngoài trời phía tây, qua cửa hông; src/pet/garden.js)
const ARENA_WALK_X = 10.3, ARENA_WALK_W = 2.7; // lối kính Game Room → Võ đài: tâm cách mép trái gian 10,3 m, rộng 2,7 m
const GYM_D = 23, ARENA_W = 14, GYM_BAND = 9, GYM_WALK = 3.0, GYM_WALK_W = 2.6; // khu Gym (dải trên sâu GYM_BAND) & Hồ bơi thi đấu (dải dưới); võ đài: gian ARENA_W × GYM_D gắn bên phải Gym (Game Room nối dài sang phải cũng rộng ARENA_W) // khu Gym & Hồ bơi phía dưới (trước) văn phòng, rộng bằng văn phòng, nối từ mép trước khu Engineering // khu hút thuốc ngoài trời, nối từ Café bằng lối đi ngắn
for (const r of Object.keys(ROLES)) {
  if (TEAMS.some((t) => t.roles.includes(r))) continue;
  TEAMS.push({ key: r, label: ROLES[r].label, main: r, roles: [r] });
  ROWS[1].push(r); // role lạ: cuối hàng Engineering · QC (hàng HR · Marketing chỉ dành cho hai bộ phận đó)
}
// Role "khách" đăng ký sau vòng trên nên không thành team / khu riêng; RANK không có (cấp 0).
ROLES.guest = { label: 'Bộ phận khác', short: 'Khách', color: '#94a3b8', activity: 'Đang dạo quanh văn phòng', emojis: ['👋', '☕', '😄', '🎮'], noTasks: true };
const officeOf = (m) => (OFFICES[m.office] ? m.office : '');
const OFFICE_ORDER = [...Object.keys(OFFICES), ''];

function teamShape(team) {
  const people = MEMBERS.filter((m) => team.roles.includes(m.role));
  if (!people.length) return null;
  const officeKeys = MGR_ROW_TEAMS.includes(team.key) ? [''] : OFFICE_ORDER.filter((o) => people.some((m) => officeOf(m) === o));
  const groups = officeKeys.map((office) => {
    if (MGR_ROW_TEAMS.includes(team.key)) {
      const ms = people.slice().sort((a, b) => team.roles.indexOf(a.role) - team.roles.indexOf(b.role) || (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
      const mgrRoles = team.mgrRoles || [team.roles[0]];
      const mgrs = ms.filter((m) => mgrRoles.includes(m.role)), staff = ms.filter((m) => !mgrRoles.includes(m.role));
      const deskLines = [mgrs];
      for (let i = 0; i < staff.length; i += STAFF_COLS) deskLines.push(staff.slice(i, i + STAFF_COLS));
      const lines = deskLines.filter((l) => l.length);
      const deskCols = Math.max(...lines.map((l) => l.length));
      return { office, stand: [], desk: ms, deskLines: lines, standCols: 0, deskCols, standRows: 0, deskRows: lines.length, w: deskCols * SEAT_W };
    }
    const ms = people.filter((m) => officeOf(m) === office)
      .sort((a, b) => team.roles.indexOf(a.role) - team.roles.indexOf(b.role) || (a.joinedAt ?? 0) - (b.joinedAt ?? 0)); // người tự đăng ký (HR / Marketing): ai vào trước ngồi trước
    const stand = ms.filter((m) => STANDING.includes(m.role));
    const desk = ms.filter((m) => !STANDING.includes(m.role));
    const standCols = Math.min(stand.length, 4);
    let deskCols = 0;
    if (desk.length) {
      if (GRID_TEAMS.includes(team.key)) deskCols = desk.length <= 2 ? 1 : Math.min(4, Math.ceil(Math.sqrt(desk.length))); // nhóm 2 người (Dev SG) xếp 1 cột cho gọn
      else deskCols = desk.length <= 2 && officeKeys.length > 1 ? 1 : Math.min(desk.length, 2);
    }
    return {
      office, stand, desk, standCols, deskCols,
      standRows: standCols ? Math.ceil(stand.length / standCols) : 0,
      deskRows: deskCols ? Math.ceil(desk.length / deskCols) : 0,
      w: Math.max(standCols * STAND_W, deskCols * SEAT_W),
    };
  });
  const standRows = Math.max(...groups.map((g) => g.standRows));
  const deskRows = Math.max(...groups.map((g) => g.deskRows));
  const hasHop = people.some((m) => m.role === 'hop');
  // Người đứng ở hàng đầu (sau bảng/bàn HoP), bàn làm việc xếp phía sau họ.
  const standZ = hasHop ? 3.8 : 3.2;
  const deskZ = standRows ? standZ + (standRows - 1) * STAND_D + 2.6 : DECOR_TEAMS.includes(team.key) ? 3.0 : 1.7;
  const d = deskRows
    ? Math.max(7, deskZ + (deskRows - 1) * SEAT_D + 4.3)
    : standZ + (standRows - 1) * STAND_D + (hasHop ? 2.4 : 3.6);
  const innerW = groups.reduce((s, g) => s + g.w, 0) + GROUP_GAP * (groups.length - 1);
  return {
    ...team, groups, innerW, standZ, deskZ, d, hasHop,
    hasBoard: people.some((m) => m.role === 'pm'),
    w: Math.max(team.roles.length === 1 && team.key !== 'qc' && team.key !== 'hop' ? 6 : 8, innerW + 1.6),
  };
}

const ZONES = {};
const boothZone = () => ZONES.qc || Object.values(ZONES).filter((z) => !DECOR_TEAMS.includes(z.key)).at(-1) || Object.values(ZONES).at(-1); // khu có góc Photobooth ở mép dưới-phải (không có QC thì khu cuối hàng 1–2, không sang HR / Marketing)
const layout = { corridors: [] };
{
  const byKey = Object.fromEntries(TEAMS.map((t) => [t.key, t]));
  const rows = ROWS.map((row) => row.map((k) => teamShape(byKey[k])).filter(Boolean)).filter((row) => row.length);
  const widthOf = (row) => row.reduce((s, z) => s + z.w, 0) + GAP * (row.length - 1);
  const W = Math.max(16, ...rows.map(widthOf));
  let z = 0;
  rows.forEach((row, i) => {
    // Hàng ngắn hơn: khu cuối hàng giãn ra cho phủ hết chiều rộng, không để sàn trống bên phải.
    const extra = W - widthOf(row);
    if (extra > 0) row[row.length - 1].w += extra;
    let x = -W / 2;
    for (const zn of row) {
      zn.top = z;
      zn.c = [x + zn.w / 2, z + zn.d / 2];
      zn.layout = layout;
      ZONES[zn.key] = zn;
      x += zn.w + GAP;
    }
    z += Math.max(...row.map((zn) => zn.d));
    if (i < rows.length - 1) { layout.corridors.push(z + GAP / 2); z += GAP; }
  });
  const D = Math.max(8, z);
  layout.D = D;
  layout.lounge = { x0: W / 2 + GAP, x1: W / 2 + GAP + LOUNGE_W };
  layout.walkRight = W / 2 + GAP / 2;
  layout.floor = { x0: -W / 2 - MARGIN, x1: layout.lounge.x1 + 0.6, z0: -0.8, z1: D + MARGIN };
  // Khu hút thuốc: sân ngoài trời bên phải Café (nửa trên của dải lounge), lối đi ngắn từ mép Café.
  const smZ = (layout.floor.z0 + (layout.floor.z0 + layout.floor.z1) / 2) / 2 + 0.4; // = cafeZ
  layout.smoke = { x0: layout.floor.x1 + SMOKE_WALK, x1: layout.floor.x1 + SMOKE_WALK + SMOKE_W, z0: smZ - SMOKE_D / 2, z1: smZ + SMOKE_D / 2 };
  layout.smokeWalk = { x0: layout.floor.x1 - 0.2, x1: layout.smoke.x0, z0: smZ - 1.0, z1: smZ + 1.0 };
  // Game Room nối dài sang phải (gian Võ đài cũ, cùng chiều sâu Game Room, nửa trước dải lounge; từ 05/11/2026 là nửa phải Game Room, x 36,2 → 50,2).
  layout.gameExt = { x0: layout.floor.x1, x1: layout.floor.x1 + ARENA_W, z0: (layout.floor.z0 + layout.floor.z1) / 2, z1: layout.floor.z1 };
  // Vườn Pet: sân ngoài trời sát tường tây, vào bằng cửa hông ở giữa chiều sâu vườn (doorZ); nằm cạnh mép sau sàn, chưa tới gym.
  { const g0 = layout.floor.z0 + 1.2, gd = GARDEN_D, doorZ = Math.min(g0 + gd / 2, layout.floor.z1 - GARDEN_DOOR_HW - 1); // cửa hông phải nằm trên tường tây của sàn
    const g = layout.garden = { x0: layout.floor.x0 - 0.25 - GARDEN_W, x1: layout.floor.x0 - 0.25, z0: g0, z1: g0 + gd, doorZ, wallZ1: layout.floor.z1 }; // wallZ1: tường tây văn phòng tới đây, phía nam đó garden.js tự rào
    // Hai hồ (thiết kế 5.7 + 5.11): hồ lớn hình hạt đậu 11 × 7 m giữa sân lệch về cổng, eo giữa có cầu gỗ (dải |dx| < bridge
    // không tính là nước); hồ tắm 5 × 4 m giữa cánh bắc (cánh phải khi nhìn từ camera) và hồ lớn (thiết kế vòng 2). Người đi vào nước là bơi (máy khác suy từ vị trí, 0 tin mới).
    g.ponds = [{ x: g.x0 + 17, z: g.doorZ + 3.6, rx: 5.5, rz: 3.5, pinch: 0.45, bridge: 0.8 }, { x: g.x0 + 16, z: g.z0 + 9.5, rx: 2.5, rz: 2, pinch: 0 }];
    g.mud = { x: g.x0 + 11.5, z: g.doorZ + 9, r: 1.4 }; // bãi bùn heo ở bờ tây nam hồ lớn
    g.pondR = (p, a) => 1 - p.pinch * Math.sin(a) ** 4; // bán kính chuẩn hoá theo góc: eo hồ lớn hẹp 45 %
    g.inPond = (p, x, z, pad = 0) => { const dx = (x - p.x) / (p.rx + pad), dz = (z - p.z) / (p.rz + pad); return Math.hypot(dx, dz) < g.pondR(p, Math.atan2(dz, dx)); };
    g.bridgeY = (x, z) => { const p = g.ponds[0], u = (z - p.z) / 2.4; return Math.abs(x - p.x) < p.bridge && Math.abs(u) < 1 ? 0.08 + 0.22 * (1 - u * u) : 0; }; // mặt cầu gỗ cong (người / pet đi trên)
    g.pondAt = (x, z) => (x < g.x0 || x > g.x1 ? null : g.ponds.find((p) => g.inPond(p, x, z) && !(p.bridge && Math.abs(x - p.x) < p.bridge)) || null);
    // 💧 Hồ bậc thang đá trắng (thiết kế vòng 6): ao to 8,6 × 5,8 m sát mép nam là hồ thứ 3 (bơi / tránh như hồ khác; ô 15–20 xếp lại dãy giữa vườn: thac-geo.js plotLayout); suối về hồ lớn chỉ là cảnh (người đi qua, cây / đèn né)
    g.thac = thacGeo(g); g.ponds.push(g.thac.pond); g.nearStream = (x, z, r = 0) => streamDist(g.thac, x, z) < 0.75 + r; }
  // Khu Gym & Hồ bơi: khối phía dưới (trước) văn phòng; rộng bằng khu làm việc;
  // lối đi kính nối từ mép trước, ngay giữa khu Engineering (phía đối diện photobooth ở khu QC).
  const eng = ZONES.eng || Object.values(ZONES)[0];
  const gwx = eng ? eng.c[0] : 0;
  layout.gym = { x0: layout.floor.x0, x1: layout.lounge.x1, z0: layout.floor.z1 + GYM_WALK, z1: layout.floor.z1 + GYM_WALK + GYM_D }; // kéo dài tới hết Game Room
  layout.gymWalk = { x0: gwx - GYM_WALK_W / 2, x1: gwx + GYM_WALK_W / 2, z0: layout.floor.z1, z1: layout.gym.z0 };
  // Võ đài (gian ARENA_W × GYM_D gắn bên phải Gym (x 35,6 → 49,6; z 41,4 → 64,4), vào bằng
  // lối kính có mái từ mép dưới Game Room (arenaWalk, x 44,55 → 47,25) hoặc cửa 3 m trên vách chung với Gym (z gym.z0 + 1,6 → + 4,6, ngang khu Đấm bốc).
  layout.arena = { x0: layout.gym.x1, x1: layout.gym.x1 + ARENA_W, z0: layout.gym.z0, z1: layout.gym.z1 };
  layout.arenaWalk = { x0: layout.arena.x0 + ARENA_WALK_X - ARENA_WALK_W / 2, x1: layout.arena.x0 + ARENA_WALK_X + ARENA_WALK_W / 2, z0: layout.floor.z1, z1: layout.gym.z0 };
  layout.arenaDoor = { z0: layout.gym.z0 + 1.6, z1: layout.gym.z0 + 4.6 };
}
const boundsOf = (b) => ({ ...b, w: b.x1 - b.x0, d: b.z1 - b.z0, center: new THREE.Vector3((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2) });
const DEN = denGeo(layout.garden); // ☁️ Đảo Đền An Lành sát nam Vườn Pet (khu to ra): x = garden.x1 − 75 → garden.x1, z = garden.z1 + 0,3 → + 73,3
layout.den = DEN.box;
// 🌾 Nông Trại Vui Vẻ, chỉnh hình v1: MỘT khu liền phía tây Vườn Pet.
// Toạ độ thiết kế tính từ rào tây vườn (cx = garden.x0, âm về tây) và lối chính (cz = garden.doorZ): quảng trường giếng tâm (cx − 17,5; cz),
// 2 làng × 6 ruộng 6 × 6 m (cột x = −28,5 / −17,5 / −6,5; hàng z = ±9,4 / ±18,2; ruộng 7 × 7 m): Làng Giếng Đình phía bắc (1–6), Làng Bờ Tre phía nam (7–12).
// Rào tây vườn là hàng hoa thấp có 2 lối mở 3 m: lối chính ở z = doorZ, lối phụ giữa chuồng 13 và 14 (garden.js). Chunk src/farm/index.js.
{ const g = layout.garden, bp = Math.min(4.1, (g.z1 - g.z0 - 11.2) / 7); // bp: bước dãy chuồng sau (src/pet/thac-geo.js plotLayout)
  const gates = [{ z: g.doorZ, hw: 1.5 }, { z: g.z0 + 5.6 + 6.5 * bp, hw: 1.5 }];
  layout.farm = { x0: g.x0 - 36, x1: g.x0 - 0.3, z0: g.z0, z1: g.z1, cx: g.x0, cz: g.doorZ, gates, denX0: layout.den.x0, v: { x0: g.x0 - 34, x1: g.x0 - 0.3, z0: g.z0 - 1.8, z1: g.z1 + 0.25 } }; // ruộng 7 × 7 (hàng sau ±18,2) nhô quá mép bắc / nam vườn ~1,3 m
  g.farmGates = gates; } // garden.js: hàng hoa thay rặng tre, chừa 2 lối
const KG = layout.kara = karaGeo(layout.gameExt); // 🎤 Phòng Karaoke VIP = cả nửa phải Game Room
const MAIN = boundsOf(layout.floor); // sàn văn phòng chính
const ALL = boundsOf({ ...layout.floor, z0: layout.floor.z0 - 0.4, x1: Math.max(layout.smoke.x1, layout.gameExt.x1, layout.arena.x1) + 0.3, z1: layout.gym.z1 + 0.3 }); // toàn bộ (văn phòng, khu hút thuốc, võ đài, gym & hồ bơi) cho camera & tìm đường; z0 lùi 0,4 sau tường sau (lưới A* 0,4 giữ đúng gốc như hồi còn phòng họp, z0 −17,2)
const WORLD = boundsOf({ ...ALL, x0: Math.min(layout.garden.x0, layout.den.x0, layout.farm.v.x0) - 0.3, z1: Math.max(ALL.z1, layout.den.z1 + 0.3) }); // phạm vi đi lại / camera / tìm đường: thêm Vườn Pet phía tây + Đảo Đền phía nam vườn (khu đền nới sang tây vườn); ALL giữ nguyên nên khung nhìn mặc định không đổi
const CENTER = ALL.center;

const shadowR = Math.hypot(ALL.w, ALL.d) / 2 + 2; // nắng chiếu chéo: hộp bóng vuông phải phủ cả hai góc chéo của ALL (max(w, d) / 2 + 4 hụt góc khi sàn gần vuông)
Object.assign(sun.shadow.camera, { left: -shadowR, right: shadowR, top: shadowR, bottom: -shadowR, near: 1, far: 140 });
sun.position.set(CENTER.x + 14, 30, CENTER.z + 10);
sun.target.position.copy(CENTER);
scene.add(sun.target);

// Phần màn hình bị panel trái (Tasks) và phải (chi tiết) che, tính bằng pixel.
function panelInsets() {
  const sb = $('.sidebar').getBoundingClientRect(), dt = $('#detail');
  return {
    left: !$('.sidebar').classList.contains('collapsed') && sb.height > innerHeight * 0.5 ? sb.right : 0,
    right: dt.classList.contains('open') ? dt.offsetWidth + 24 : 0,
  };
}

function fitZoom(b = ALL) {
  const { left, right } = panelInsets();
  const a = Math.max(200, stage.clientWidth - left - right) / stage.clientHeight;
  const span = (b.w + b.d) * 0.72;
  return THREE.MathUtils.clamp(Math.min((VIEW * a) / span, VIEW / (span * 0.62)), 0.25, 1.4);
}
controls.target.copy(CENTER);
camera.position.copy(CENTER).add(CAM_OFFSET);
camera.zoom = fitZoom();

function floorLabel(text, color, width = 4.6) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 96;
  const g = c.getContext('2d');
  let size = 46;
  do g.font = `700 ${size--}px Inter, system-ui, sans-serif`;
  while (g.measureText(text.toUpperCase()).width > 490 && size > 20);
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text.toUpperCase(), 256, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 96 / 512), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

{
  const { x0, x1, z0, z1 } = layout.floor;
  const floor = boxMesh(MAIN.w, 0.3, MAIN.d, new THREE.MeshStandardMaterial({ map: woodTexture(MAIN.w, MAIN.d), roughness: 0.8 }));
  floor.position.set(MAIN.center.x, -0.15, MAIN.center.z);
  floor.castShadow = false;
  scene.add(floor);
  const wallM = std('#f6f3ee');
  // Tường sau liền một dải (phòng họp VIP phía sau đã gỡ 27/10/2026).
  const backWall = boxMesh(x1 - x0 + 0.25, 3.2, 0.25, wallM);
  backWall.position.set((x0 - 0.25 + x1) / 2, 1.6, z0 - 0.12);
  scene.add(backWall);
  // Tường tây có cửa hông (rộng 2,7 m) ra Vườn Pet; thanh ngang trên cửa giữ nguyên chiều cao tường.
  const Gd = layout.garden, DW = GARDEN_DOOR_HW;
  for (const [za, zb] of [[z0 - 0.25, Gd.doorZ - DW], [Gd.doorZ + DW, z1]]) {
    const sw = boxMesh(0.25, 3.2, zb - za, wallM);
    sw.position.set(x0 - 0.12, 1.6, (za + zb) / 2);
    scene.add(sw);
  }
  const lintel = boxMesh(0.25, 0.9, DW * 2, wallM);
  lintel.position.set(x0 - 0.12, 2.75, Gd.doorZ);
  scene.add(lintel);
  { // sân vườn: nền cỏ (cây cối, ô, hàng rào do chunk src/pet/garden.js dựng), ngưỡng cửa gỗ
    const gr = boxMesh(Gd.x1 - Gd.x0, 0.3, Gd.z1 - Gd.z0, std('#4a7a3c', { roughness: 1 }));
    gr.position.set((Gd.x0 + Gd.x1) / 2, -0.15, (Gd.z0 + Gd.z1) / 2); gr.castShadow = false; scene.add(gr);
    const sill = boxMesh(0.9, 0.31, DW * 2, std('#8a6a4a', { roughness: 0.9 }));
    sill.position.set(x0 - 0.1, -0.15, Gd.doorZ); sill.castShadow = false; scene.add(sill);
    buildThacBase(scene, Gd, Gd.thac, { weak: (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 }); // 💧 vách đất đá (+0 lệnh vẽ, batchStatic) + biển mây (+1)
  }
  const GW = layout.gymWalk;
  const glassM = std('#bcd7ee', { roughness: 0.15, metalness: 0.2 });
  for (let x = x0 + 4; x < x1 - 3; x += 6.5) {
    const win = boxMesh(4.2, 1.6, 0.05, glassM);
    win.position.set(x, 1.8, z0 + 0.03);
    scene.add(win);
  }

  for (let z = z0 + 4; z < z1 - 3; z += 8) {
    if (Math.abs(z - Gd.doorZ) < 4.3) continue; // chừa cửa hông
    const win = boxMesh(0.05, 1.6, 4.2, glassM);
    win.position.set(x0 + 0.03, 1.8, z);
    scene.add(win);
  }
  // Sàn khu Gym & Hồ bơi (gym dải trên, hồ thi đấu dải dưới): sàn sáng ghép từ 4 tấm chừa lỗ hồ (bể lõm), lối đi kính từ mép trước văn phòng.
  const G = layout.gym, gcx = (G.x0 + G.x1) / 2;
  const POOL_W = 24, POOL_D = 9.6, POOL_LANES = 6, poolC = { x: G.x0 + 4.2 + POOL_W / 2, z: G.z0 + GYM_BAND + 1.6 + POOL_D / 2 };
  layout.poolLanes = POOL_LANES;
  layout.pool = { x0: poolC.x - POOL_W / 2, x1: poolC.x + POOL_W / 2, z0: poolC.z - POOL_D / 2, z1: poolC.z + POOL_D / 2 };
  const gymFloorM = std('#e2e8f0', { roughness: 0.9 });
  const slabs = [
    [G.x0 - 0.3, G.x1 + 0.3, G.z0 - 0.3, layout.pool.z0 - 0.5],
    [G.x0 - 0.3, G.x1 + 0.3, layout.pool.z1 + 0.5, G.z1 + 0.3],
    [G.x0 - 0.3, layout.pool.x0 - 0.5, layout.pool.z0 - 0.5, layout.pool.z1 + 0.5],
    [layout.pool.x1 + 0.5, G.x1 + 0.3, layout.pool.z0 - 0.5, layout.pool.z1 + 0.5],
  ];
  for (const [ax, bx, az, bz] of slabs) { const sl = boxMesh(bx - ax, 0.3, bz - az, gymFloorM); sl.position.set((ax + bx) / 2, -0.15, (az + bz) / 2); sl.castShadow = false; scene.add(sl); }
  const gwFloor = boxMesh(GW.x1 - GW.x0 + 0.5, 0.3, GW.z1 - GW.z0 - 0.3, std('#cbd5e1', { roughness: 0.9 })); // khít giữa mép sàn chính và mép sàn gym (gym nhô 0.3)
  gwFloor.position.set((GW.x0 + GW.x1) / 2, -0.15, (GW.z0 + GW.z1) / 2 - 0.15); gwFloor.castShadow = false; scene.add(gwFloor);
}

// Sàn gỗ: các tấm ván ngang với màu hơi lệch nhau.
function woodTexture(w, d) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  const plankH = 32;
  for (let y = 0; y < 512; y += plankH) {
    let x = -((y / plankH) % 3) * 90;
    while (x < 512) {
      const len = 160 + Math.random() * 140;
      const l = 82 + Math.random() * 6;
      g.fillStyle = `hsl(32, 38%, ${l}%)`;
      g.fillRect(x, y, len, plankH);
      g.fillStyle = 'rgba(120, 90, 60, 0.18)';
      g.fillRect(x, y, 1.5, plankH);
      x += len;
    }
    g.fillStyle = 'rgba(120, 90, 60, 0.22)';
    g.fillRect(0, y, 512, 1.2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(w / 8, d / 8);
  tex.anisotropy = 8;
  return tex;
}

// ---------------------------------------------------------------------------
// Trang trí: phòng kính của HoP, phòng Café & Chill, Game Room, cây, tranh
// ---------------------------------------------------------------------------
const add = (obj, x, z, rotY = 0) => { obj.position.x = x; obj.position.z = z; obj.rotation.y = rotY; scene.add(obj); return obj; };
// Đồ đạc có va chạm (nhân vật không đi xuyên qua) và ghế ngồi được (bấm vào ghế để tới ngồi).
const solids = [], seats = [];
const addSolid = (obj, x, z, rotY = 0) => { solids.push(add(obj, x, z, rotY)); return obj; };
// anchors: vị trí ngồi trong toạ độ local của obj; rot = hướng mặt (local); h = độ cao hông khi ngồi.
const addSeats = (obj, anchors) => {
  obj.updateMatrixWorld(true);
  for (const a of anchors) {
    const w = obj.localToWorld(new THREE.Vector3(a.x, 0, a.z));
    seats.push({ x: w.x, z: w.z, rot: obj.rotation.y + (a.rot ?? 0), h: a.h ?? 0.62, name: a.name || 'ghế', ...(a.lie ? { lie: true } : {}), ...(a.tilt ? { tilt: a.tilt } : {}), ...(a.yoga ? { yoga: true } : {}), ...(a.pose ? { pose: a.pose } : {}) });
  }
  return obj;
};
const SOFA_SEATS = [{ x: -0.5, z: 0.1, h: 0.6, name: 'sofa' }, { x: 0.5, z: 0.1, h: 0.6, name: 'sofa' }];
const ARMCHAIR_SEAT = [{ x: 0, z: 0.05, h: 0.6, name: 'ghế bành' }];
const BEANBAG_SEAT = [{ x: 0, z: 0.05, h: 0.38, name: 'beanbag' }];
const YOGA_SEAT = [{ x: 0, z: 0, h: 0.86, rot: Math.PI, name: 'banh yoga', yoga: true }];
// Gối lười: nằm chứ không ngồi. LIE_H = độ cao hông khi nằm; kiểu nằm xem sitOn().
const LIE_H = 0.42, LIE_POSES = ['sprawl', 'cross', 'read'], LIE_TILT = 0.32; // LIE_TILT: độ ngả lưng mặc định (gối lười), khớp world.js
// Lan can khu hút thuốc: "ghế" đứng cao LEAN_H; phần lẻ /1000 của chiều cao gửi kèm vị trí là mã kiểu đứng (LEAN_STYLES, xem sitOn).
const LEAN_H = 0.98;
const LOUNGER_SEAT = [{ x: 0, z: 0.2, h: LIE_H, name: 'gối lười', lie: true }];

// Màn hình game (mặt bàn Rắn, TV): canvas nhỏ vẽ lại ~8 lần/giây trong vòng lặp.
function makeGameScreen(kind) {
  const c = document.createElement('canvas');
  c.width = 96; c.height = 72;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter; // giữ chất pixel
  const screen = { tex, override: null };
  const draw = (t) => {
    if (screen.override) { screen.override(g, 96, 72); tex.needsUpdate = true; return; }
    g.fillStyle = '#05050f';
    g.fillRect(0, 0, 96, 72);
    if (kind === 'racer' && RACE_MAINTENANCE) { // máy đang bảo trì: màn tối, băng sọc vàng-đen và dòng chữ nhấp nháy
      for (let i = -2; i < 14; i++) { g.fillStyle = i % 2 ? '#facc15' : '#111827'; g.beginPath(); g.moveTo(i * 8, 72); g.lineTo(i * 8 + 8, 72); g.lineTo(i * 8 + 28, 56); g.lineTo(i * 8 + 20, 56); g.fill(); }
      g.fillStyle = '#facc15'; g.textAlign = 'center'; g.font = 'bold 13px sans-serif'; g.fillText('BẢO TRÌ', 48, 32);
      g.font = '9px sans-serif'; if (((t * 1.5) | 0) % 2) g.fillText('sắp có bản mới', 48, 46);
      g.textAlign = 'start';
    } else if (kind === 'snake') { // màn bàn Rắn Công Sở lúc không ai chơi: đấu trường tròn, vài con rắn khối chạy vòng
      g.fillStyle = '#0a3326'; g.beginPath(); g.arc(48, 36, 33, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#ef4444'; g.lineWidth = 1.5; g.stroke();
      for (let k = 0; k < 4; k++) {
        const hue = [48, 160, 280, 15][k];
        for (let i = 0; i < 7; i++) { const a = t * (0.5 + k * 0.13) + k * 1.7 - i * 0.16, r = 14 + k * 5.5 + Math.sin(t * 0.7 + k) * 3; g.fillStyle = `hsl(${hue},70%,${70 - i * 4}%)`; g.fillRect(48 + Math.cos(a) * r - 2.5, 36 + Math.sin(a) * r - 2.5, 5, 5); }
      }
    } else {
      // Đua xe: đường chạy vào trong + vạch kẻ trôi.
      g.fillStyle = '#1e3a8a'; g.fillRect(0, 0, 96, 30);
      g.fillStyle = '#166534'; g.fillRect(0, 30, 96, 42);
      g.fillStyle = '#374151';
      g.beginPath(); g.moveTo(44, 30); g.lineTo(52, 30); g.lineTo(90, 72); g.lineTo(6, 72); g.fill();
      g.fillStyle = '#facc15';
      for (let i = 0; i < 5; i++) {
        const k = ((t * 0.9 + i / 5) % 1);
        const y = 30 + k * k * 42, w = 1 + k * 3;
        g.fillRect(48 - w / 2, y, w, 1 + k * 4);
      }
      const carX = 48 + Math.sin(t * 1.2) * 18;
      g.fillStyle = '#ef4444'; g.fillRect(carX - 7, 58, 14, 8);
      g.fillStyle = '#111'; g.fillRect(carX - 8, 64, 4, 3); g.fillRect(carX + 4, 64, 4, 3);
    }
    tex.needsUpdate = true;
  };
  draw(0);
  screen.draw = draw;
  return screen;
}

const rooms = { screens: [], player: null, ball: null };
{
  const f = layout.floor;

  // Phòng HoP ở góc trong: vách kính phía trước (có cửa) và bên phải, kệ sách + ghế bành.
  const hz = ZONES.hop;
  if (hz) {
    const rx = hz.c[0] + hz.w / 2 + 0.3, fz = hz.top + hz.d + 0.3, door = 1.8;
    const doorX = hz.c[0];
    const seg1 = doorX - door / 2 - f.x0, seg2 = rx - (doorX + door / 2);
    addSolid(createGlassWall(seg1), f.x0 + seg1 / 2, fz);
    addSolid(createGlassWall(seg2), doorX + door / 2 + seg2 / 2, fz);
    addSolid(createGlassWall(fz - f.z0), rx, (f.z0 + fz) / 2, Math.PI / 2);
    addSolid(createBookshelf(2.2, 2.1), f.x0 + 0.22, hz.top + hz.d * 0.55, Math.PI / 2);
    addSeats(addSolid(createArmchair('#c8553d'), f.x0 + 1.2, hz.top + hz.d - 0.6, Math.PI * 0.75), ARMCHAIR_SEAT);
    // Banh yoga to: bấm vào để ngồi lên tập (nhún, vươn tay, vặn mình).
    rooms.yogaBall = addSeats(addSolid(createYogaBall('#7c3aed'), hz.c[0] + 1.9, hz.top + 1.9), YOGA_SEAT); // ngay cạnh bàn làm việc của HoP
    add(createTallPlant(1.05), f.x0 + 0.6, f.z0 + 0.6);
    add(createSnakePlant(0.9), rx - 0.6, f.z0 + 0.5);
  }

  await boot.slice(0.25); // màn tải: nhường trình duyệt giữa các phòng (src/boot.js)
  // ---------- Dải bên phải: Café & Chill (phía trong) + Game Room (phía ngoài) ----------
  const L = layout.lounge, X0 = L.x0, X1 = L.x1, Z0 = f.z0, Z1 = f.z1, MID = (Z0 + Z1) / 2;
  const cx = (X0 + X1) / 2, wallX = X0 - 0.35, DOOR = 1.8;
  const cafeZ = (Z0 + MID) / 2 + 0.4, gameZ = (MID + Z1) / 2;
  rooms.cafe = boundsOf({ x0: wallX, x1: X1, z0: Z0, z1: MID });
  const GE = layout.gameExt; // nửa phải Game Room (gian Võ đài cũ, dời sang cạnh Gym 05/11/2026): Game Room x wallX → GE.x1 (21,6 → 50,2)
  rooms.game = boundsOf({ x0: wallX, x1: X1, z0: MID, z1: Z1 }); // nửa trái (sàn tối vẽ riêng); nới ra cả phòng ngay dưới, sau floorPatch

  // Vách kính ngăn với khu làm việc (mỗi phòng một cửa) và vách giữa 2 phòng.
  const runZ = (za, zb) => { if (zb - za > 0.2) addSolid(createGlassWall(zb - za), wallX, (za + zb) / 2, Math.PI / 2); };
  runZ(Z0, cafeZ - DOOR / 2); runZ(cafeZ + DOOR / 2, gameZ - DOOR / 2); runZ(gameZ + DOOR / 2, Z1);
  const doorX = cx + 1.2;
  addSolid(createGlassWall(doorX - DOOR / 2 - wallX), (wallX + doorX - DOOR / 2) / 2, MID);
  addSolid(createGlassWall(X1 - (doorX + DOOR / 2)), (doorX + DOOR / 2 + X1) / 2, MID);

  const floorPatch = (b, color) => {
    const p = boxMesh(b.w, 0.02, b.d, std(color, { roughness: 1 }));
    p.position.set(b.center.x, 0.012, b.center.z);
    p.castShadow = false;
    scene.add(p);
  };
  floorPatch(rooms.cafe, '#e8d3bd');
  floorPatch(rooms.game, '#2b2d42');
  rooms.game = boundsOf({ x0: wallX, x1: GE.x1, z0: MID, z1: Z1 });

  // Café & Chill: quầy cà phê, góc nghe nhạc, sofa, dây đèn (không treo đèn chùm).
  addSeats(addSolid(createCoffeeBar(), X0 + 2.0, Z0 + 0.45), [{ x: -0.6, z: 0.75, rot: Math.PI, h: 0.78, name: 'ghế quầy' }, { x: 0.6, z: 0.75, rot: Math.PI, h: 0.78, name: 'ghế quầy' }]);
  addSolid(createWaterCooler(), X0 + 4.1, Z0 + 0.35);
  addSolid(createBookshelf(1.8, 2.0), X1 - 1.3, Z0 + 0.25);
  const bulbM = [std('#ffd58a', { emissive: '#ffb84d', emissiveIntensity: 1.8 }), std('#ffe9c2', { emissive: '#ffd58a', emissiveIntensity: 1.6 })];
  const bulbGeo = new THREE.SphereGeometry(0.05, 8, 6);
  for (let x = X0 + 0.5, i = 0; x < X1 - 0.4; x += 0.42, i++) {
    const b = new THREE.Mesh(bulbGeo, bulbM[i % 2]);
    b.position.set(x, 2.55 + Math.sin(i * 0.9) * 0.08, Z0 + 0.08);
    scene.add(b);
  }
  // Góc nghe nhạc dựa vách trái, quay mặt ra phía camera.
  const musicZ = (Z0 + cafeZ - DOOR / 2) / 2 + 0.5;
  rooms.player = addSolid(createRecordPlayer(), wallX + 0.45, musicZ, Math.PI / 2);
  addSolid(createSpeaker(), wallX + 0.4, musicZ - 1.15, Math.PI / 2);
  addSolid(createSpeaker(), wallX + 0.4, musicZ + 1.15, Math.PI / 2);
  // Bảng tin cập nhật 📢 tựa vách trái Café, giữa loa góc nghe nhạc và cửa Café, mặt ra lối đi (+x); chỉ add, vùng bấm riêng (actionHits).
  rooms.news = add(createNewsBoard(), wallX + 0.12, (musicZ + 1.6 + cafeZ - DOOR / 2) / 2, Math.PI / 2);
  const sx = cx - 0.8;
  rooms.cafeXm = { X0, X1, Z0, MID, cafeZ, sx }; // chỗ đặt cây thông / dây đèn / tất Noel (src/season/noel-office.js)
  add(createRoundRug(2.3, '#c9a27e'), sx, cafeZ);
  addSeats(addSolid(createSofa('#55708f'), sx, cafeZ - 1.3), SOFA_SEATS);
  addSolid(createCoffeeTable(), sx, cafeZ);
  addSeats(addSolid(createArmchair('#e9c46a'), sx - 1.75, cafeZ + 0.2, Math.PI / 2), ARMCHAIR_SEAT);
  addSeats(addSolid(createBeanbag('#f4a261'), sx - 0.6, cafeZ + 1.5, Math.PI), BEANBAG_SEAT);
  addSeats(addSolid(createBeanbag('#2a9d8f'), sx + 0.7, cafeZ + 1.5, Math.PI), BEANBAG_SEAT);
  addSolid(createFloorLamp(), sx + 1.7, cafeZ - 1.4);
  // Góc nằm ì: 3 gối lười quăng lệch nhau mỗi cái một hướng quanh cái đôn để sách + ly, trên tấm thảm hình giọt nước.
  // Không chặn đường (add, không addSolid): gối nằm sát nhau dễ kẹt khi đứng dậy.
  const nookX = cx + 3.2, nookZ = Z0 + 2.4;
  add(createBlobRug(2.2, 1.6, '#ead7c3'), nookX, nookZ).rotation.y = 0.4;
  add(createPouf('#d4a373'), nookX - 0.15, nookZ + 0.5);
  for (const [dx, dz, rot, color, opts] of [
    [-1.15, 0.05, 0.6, '#e76f51', { seed: 1.3, style: 'bolster', throwColor: '#f4d35e' }],
    [0.55, -0.9, -1.4, '#8ecae6', { seed: 4.1, style: 'fold', throwColor: '#ffafcc', blanket: '#3d5a80' }],
    [1.05, 1.0, 2.55, '#a3b18a', { seed: 7.7, style: 'bump', blanket: '#e9c46a' }],
  ]) addSeats(add(createLounger(color, opts), nookX + dx, nookZ + dz, rot), LOUNGER_SEAT);
  add(createTallPlant(0.95), X0 + 0.6, MID - 0.7);
  add(createMonstera(1), X1 - 0.8, MID - 0.8);
  const cafeLabel = floorLabel('Café & Chill', '#9a6b43', 4.2);
  cafeLabel.position.set(cx, 0.05, MID - 0.55);
  scene.add(cafeLabel);

  await boot.slice(0.35); // màn tải: nhường trình duyệt giữa các phòng (src/boot.js)
  // Game Room: arcade, TV chơi game, đèn neon. (Chỗ bàn bi lắc cũ X0 + 1.6, Z1 - 1.5 nay là Góc Vinh Danh, bi lắc đã xoá 27/10/2026; chỗ bàn bóng bàn cũ X1 - 1.6, Z1 - 2.6 để trống: gỡ 31/10/2026, chủ sản phẩm không làm nữa.)
  const neonTop = add(createNeon(X1 - wallX, '#f472b6'), (wallX + X1) / 2, MID + 0.1);
  neonTop.position.y = 2.25;
  const neonBottom = add(createNeon(X1 - wallX, '#22d3ee'), (wallX + X1) / 2, MID + 0.1);
  neonBottom.position.y = 0.12;
  const s2 = makeGameScreen('snake'), s3 = makeGameScreen('racer');
  rooms.screens.push(s2, s3);
  // Bàn Rắn ở phần trái, TV sát vách kính phía trong; Splendor ở giữa. Máy arcade bắn ong cũ (wallX + 0,5; MID + 1,5) gỡ 05/11/2026 (chủ sản phẩm), góc đó nay là chậu trầu bà lá xẻ.
  rooms.arcades = [{ machine: null, screen: s2 }]; // bàn Rắn Công Sở nhiều ghế (dựng ngay dưới), thay máy arcade rắn cũ
  add(createMonstera(1), wallX + 0.55, MID + 0.6); // góc vách kính / vách giữa (chỗ máy bắn ong cũ): cây thấp, không chặn đường
  // Bàn Rắn Công Sở (M1, 27/10/2026): bàn tròn 2,0 m + 8 ghế đẩu ở phần trái Game Room, cạnh góc vách kính; chặn mặt bàn (r ≈ 1,15), ghế ngồi được.
  const SNK = { x: X0 + 3.2, z: MID + 3.0 }; // theo thiết kế (27/10): tâm (X0+3,2; MID+3,0), cách bàn bóng bàn cũ (đã gỡ 31/10) > 3,5 m
  rooms.snakeTable = rooms.arcades[0].machine = add(createSnakeTable(s2.tex), SNK.x, SNK.z);
  addSeats(rooms.snakeTable, Array.from({ length: SNAKE_TABLE.seats }, (_, i) => { const a = (i / SNAKE_TABLE.seats) * Math.PI * 2 + Math.PI / 8; return { x: Math.sin(a) * SNAKE_TABLE.seatR, z: Math.cos(a) * SNAKE_TABLE.seatR, rot: a + Math.PI, h: SNAKE_TABLE.seatH + 0.05, name: 'ghế bàn Rắn' }; }));
  rooms.snakeSeats = seats.slice(-SNAKE_TABLE.seats);
  // 6 chỗ đứng quanh bàn (M2): "ghế" dáng đứng (pose 'snakestand' trong STAND_POSES), người đứng lâu nhất được mời ngồi khi có ghế trống (syncSnakeSeats).
  addSeats(rooms.snakeTable, SNAKE_TABLE.standAngles.map((deg) => { const a = (deg * Math.PI) / 180; return { x: Math.sin(a) * SNAKE_TABLE.standR, z: Math.cos(a) * SNAKE_TABLE.standR, rot: a + Math.PI, h: 0.98, name: 'chỗ đứng bàn Rắn', pose: 'snakestand' }; }));
  rooms.snakeStands = seats.slice(-SNAKE_TABLE.stands);
  rooms.snakeBlock = { x: SNK.x, z: SNK.z, r: SNAKE_TABLE.r + 0.15 };
  // Xếp lại Game Room: Rắn + chỗ chừa 2 thùng arcade (trái trên), Góc Vinh Danh góc trái dưới.
  // Từ 09/11 (Karaoke VIP chiếm cả nửa phải): Splendor ra giữa sảnh, Đua xe lên vách trên sảnh giữa.
  const SPL = { x: X1 - 3.6, z: Z1 - 6.9 }; // (32,0; 31,5); 05/11 → 09/11 ở (GE.x0 + 6,3; Z1 − 6,0) = (42,5; 32,4)
  rooms.splendor = add(createSplendorTable(), SPL.x, SPL.z);
  rooms.splendorBlock = { x: SPL.x, z: SPL.z, r: 1.5 }; // chỉ chặn mặt bàn, ghế quanh bàn vẫn ngồi được
  addSeats(rooms.splendor, [0, 1, 2, 3].map((i) => { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; return { x: Math.sin(a) * 2.1, z: Math.cos(a) * 2.1, rot: a + Math.PI, h: 0.58, name: 'ghế Splendor' }; }));
  // Góc Vinh Danh (31/10, backlog 10): bảng điện tử đứng ở chỗ bi lắc cũ, tâm (X0+0,8; Z1−1,5). Thiết kế
  // ghi quay +x nhưng nhìn từ camera mặc định bị xiên khó đọc: xoay gần về camera (yaw = góc camera + 0,15 rad, vẫn hơi hướng ra giữa phòng),
  // dời tâm vào 0,4 m để chân không chạm vách kính; chỉ chặn đường ở 2 chân. Từ 06/11 mặt bảng là bảng hướng dẫn "🎮 GAME ROOM có gì" (vẽ một lần, chunk lười src/vinhdanh.js).
  { const FB = { x: X0 + 0.8, z: Z1 - 1.5, yaw: Math.atan2(CAM_OFFSET.x, CAM_OFFSET.z) + 0.15 };
    rooms.fameBoard = add(createGameBoard(FAME_BOARD), FB.x, FB.z, FB.yaw);
    const c = Math.cos(FB.yaw), sn = Math.sin(FB.yaw);
    for (const lx of rooms.fameBoard.userData.legs) { const x = FB.x + lx * c, z = FB.z - lx * sn; (rooms.gbBlocks ||= []).push([x - 0.25, x + 0.25, z - 0.25, z + 0.25]); } }
  // Đua xe (TV + rào bảo trì, sofa tím, 2 ghế lười, cây) trên vách kính phía Café của sảnh giữa: tâm TV (33,2; 19,25); 05/11 → 09/11 ở GE.x0 + 5,8 (nửa phải, nay là Karaoke).
  const tvX = X1 - 2.4;
  rooms.tv = addSolid(createTV(s3.tex), tvX, MID + 0.45);
  rooms.tvScreen = s3;
  if (RACE_MAINTENANCE) rooms.tv.add(createMaintenanceBarrier()); // rào + biển bảo trì trước TV đua xe (giữa TV và sofa)
  rooms.sofa = addSeats(addSolid(createSofa('#7c3aed'), tvX, MID + 3.0, Math.PI), SOFA_SEATS);
  rooms.sofaSeats = seats.slice(-SOFA_SEATS.length); // ngồi đây khi chơi đua xe trên TV
  addSeats(addSolid(createBeanbag('#f472b6'), tvX - 1.7, MID + 2.2), BEANBAG_SEAT);
  addSeats(addSolid(createBeanbag('#22d3ee'), tvX + 1.7, MID + 2.2), BEANBAG_SEAT);
  add(createTallPlant(1.1), tvX + 2.0, MID + 0.6);
  // 🕹️ Chỗ chừa 2 thùng Arcade Công Đức (nhánh claude/arcade-buoc1, lên sau): để trống vùng x 26,0 → 30,6, z 18,9 → 22,4 (2 thùng tâm (X0+6,95; MID+0,8) = (28,9; 19,6)
  // xoay 0,18 + thảm + 3 ghế chờ bên trái), giữa bàn Rắn và sảnh; nhánh arcade gộp vào thì đặt layout.arcade đúng toạ độ đó (không cần dời món nào).
  const gameLabel = floorLabel('Game Room', '#c4b5fd', 4);
  gameLabel.position.set((wallX + GE.x1) / 2, 0.05, Z1 - 0.6);
  scene.add(gameLabel);

  await boot.slice(0.45); // màn tải: nhường trình duyệt giữa các phòng (src/boot.js)
  // ---------- Góc Photobooth: góc trước bên phải khu làm việc (mép dưới khu QC, sát hành lang ra Game Room) ----------
  {
    const qz = boothZone();
    const bottom = qz.top + qz.d, right = qz.c[0] + qz.w / 2;
    // Buồng chụp nằm trong góc, mặt quay +z (về phía camera); tường ảnh ngay bên trái buồng, cũng quay +z, để ai đi ngang cũng thấy.
    const bx = right - 1.1, wx = bx - 0.75 - 0.35 - 2.3;
    rooms.booth = addSolid(createPhotoBooth(), bx, bottom - 0.9);
    rooms.photoWall = addSolid(createPhotoWall(4, 3), wx, bottom - 0.4);
    // Đèn cho "hầm hố": viền bóng Hollywood quanh tường ảnh, 2 đèn flash softbox + ring light chĩa vào chỗ đứng chụp.
    // Không phải vật cản (chỉ trang trí, không chắn lối ra Game Room).
    const bulbs = add(createBulbFrame(4.85, 2.78), wx, bottom - 0.27);
    const spot = new THREE.Vector3(bx, 0, bottom + 1.0); // chỗ đứng trước buồng (goBooth đi tới đây)
    const aim = (o) => { o.rotation.y = Math.atan2(spot.x - o.position.x, spot.z - o.position.z); return o; };
    // Đèn 1 đứng trong khe giữa tường ảnh và buồng (mặt sáng quay về phía camera, không che khung ảnh); đèn 2 đứng
    // bên phải chỗ chụp (camera thấy lưng softbox + quầng sáng); ring light bên phải trước buồng (vòng thấy từ mọi phía).
    // Tránh đường đi dạo của HoP (z = mép sàn trước − 1.3) và lối walkRight.
    const strobes = [aim(add(createStudioFlash('#111827'), bx - 1.0, bottom - 0.1)), aim(add(createStudioFlash('#1e293b'), right + 0.7, bottom - 0.2))];
    rooms.ringLight = aim(add(createRingLight(), right + 0.3, bottom + 0.75)); // Noel: vòng đổi đỏ ↔ xanh thông (noel-office.js)
    rooms.boothFx = { strobes, bulbs, next: 3, until: 0 };
    add(createSnakePlant(0.9), wx - 2.6, bottom - 0.45);
    const boothLabel = floorLabel('Photobooth', '#ec4899', 3.0);
    boothLabel.position.set(wx, 0.07, bottom + 0.6);
    scene.add(boothLabel);
  }

  // Vách kính nhẹ (gian Võ đài + lối kính + vách chung Gym, 05/11/2026): 1 tấm kính phẳng 2 mặt + thanh khung trên (14 tam giác, vách thường 60);
  // mọi tấm kính gom vào glassPanes rồi gộp thành MỘT mesh trong suốt ở cuối khối Võ đài (vách thường mỗi tấm 1 lệnh vẽ). Khung gộp qua batchStatic.
  const glassPanes = [], glassLiteM = std('#cfe6f5', { transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide }), glassBarM = std('#4b5563');
  const glassLite = (len, h, x, z, rotY = 0) => { const g = new THREE.Group(), bar = boxMesh(len, 0.06, 0.07, glassBarM), pane = new THREE.Mesh(new THREE.PlaneGeometry(len, h), glassLiteM);
    bar.position.y = h; pane.position.y = h / 2; g.add(bar, pane); glassPanes.push(pane); return addSolid(g, x, z, rotY); };

  await boot.slice(0.55); // màn tải: nhường trình duyệt giữa các phòng (src/boot.js)
  // ---------- Khu Gym & Hồ bơi (phía dưới văn phòng, dài tới hết Game Room): dải trên là gym, dải dưới là hồ thi đấu 6 làn ----------
  {
    const G = layout.gym, GW = layout.gymWalk, P = layout.pool, gx0 = G.x0, gx1 = G.x1, gz0 = G.z0, gz1 = G.z1, gcx = (gx0 + gx1) / 2;
    const gBand = gz0 + GYM_BAND, H = 3.0, doorX = (GW.x0 + GW.x1) / 2;
    rooms.gym = boundsOf({ x0: gx0, x1: gx1, z0: gz0, z1: gBand });
    rooms.pool = boundsOf(P);
    // Vách kính 4 mặt (mặt trên chừa cửa lối đi), cột vàng góc, lối đi kính có mái.
    const segT = (xa, xb) => { if (xb - xa > 0.5) addSolid(createGlassWall(xb - xa, H), (xa + xb) / 2, gz0); };
    segT(gx0, GW.x0); segT(GW.x1, gx1);
    addSolid(createGlassWall(gx1 - gx0, H), gcx, gz1);
    addSolid(createGlassWall(gz1 - gz0, H), gx0, (gz0 + gz1) / 2, Math.PI / 2);
    { const D = layout.arenaDoor; // vách phải Gym = vách chung với gian Võ đài: chừa cửa 3 m ngang khu Đấm bốc
      glassLite(D.z0 - gz0, H, gx1, (gz0 + D.z0) / 2, Math.PI / 2); glassLite(gz1 - D.z1, H, gx1, (D.z1 + gz1) / 2, Math.PI / 2); } // khe cửa để trống (không khung)
    add(createDoorFrame(GW.x1 - GW.x0, 2.4), doorX, gz0); // cánh mở vào trong gym (+z)
    for (const [x, z] of [[gx0, gz0], [gx1, gz0], [gx0, gz1], [gx1, gz1]]) add(createGoldColumn(H + 0.1), x, z);
    addSolid(createGlassWall(GW.z1 - GW.z0, 2.4), GW.x0 - 0.05, (GW.z0 + GW.z1) / 2, Math.PI / 2);
    addSolid(createGlassWall(GW.z1 - GW.z0, 2.4), GW.x1 + 0.05, (GW.z0 + GW.z1) / 2, Math.PI / 2);
    const gRoof = boxMesh(GW.x1 - GW.x0 + 0.3, 0.06, GW.z1 - GW.z0, std('#bcd7ee', { roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.55 }));
    gRoof.position.set(doorX, 2.45, (GW.z0 + GW.z1) / 2); scene.add(gRoof); rooms.gymRoof = gRoof; // mái lối kính Võ đài gộp vào mesh này (khối Võ đài)
    rooms.gymEntry = { x: doorX, z: gz0 + 1.5 };
    // --- Gym (dải trên, sâu GYM_BAND), 4 khu có lối đi, mỗi loại máy 3 cái: Cardio (trái) | sảnh trống trước cửa | Tạ | Đấm bốc + tủ đồ (phải); Yoga ở dải dưới bên phải hồ ---
    const gymPad = boxMesh(gx1 - gx0 - 1.2, 0.02, GYM_BAND - 1.0, std('#4b5563', { roughness: 1 })); // sàn cao su xám
    gymPad.position.set(gcx, 0.012, gz0 + GYM_BAND / 2 - 0.2); gymPad.castShadow = false; scene.add(gymPad);
    // Tường gương suốt mặt trên (chừa cửa): gương phản chiếu thật (mirror.js), cả dãy dùng chung một lần vẽ phản chiếu,
    // mọi máy tập quay mặt về gương (−z) để người tập thấy chính mình. Camera nhìn xuống ~33° nên gương đứng chỉ cho thấy chân người
    // ở xa; gương **dựa tường** (mép trên chạm kính, mép dưới chìa ra, ngả MIRROR_TILT) làm tia phản chiếu gần nằm ngang, nên người
    // cách gương tới ~3,5 m vẫn thấy đủ cả người. Tấm gương là solid (chân gương chìa ra ~0,55 m).
    const MIRROR_TILT = 0.21, MIRROR_H = 2.6, mBase = gz0 + 0.12 + MIRROR_H * Math.sin(MIRROR_TILT);
    const mN = new THREE.Vector3(0, Math.sin(MIRROR_TILT), Math.cos(MIRROR_TILT)); // pháp tuyến ngửa lên
    const gymMirror = createMirrorWall(renderer, { point: new THREE.Vector3(0, 0, mBase).addScaledVector(mN, MIRROR_FACE), normal: mN });
    for (let i = 0; i < 12; i++) { const mx = gx0 + 1.9 + i * 3.8; if (mx + 1.7 < GW.x0 - 0.3 || mx - 1.7 > GW.x1 + 0.3) addSolid(createMirrorPanel(3.4, MIRROR_H, null, gymMirror.surface), mx, mBase).rotation.x = -MIRROR_TILT; }
    // Cardio (trái, x gx0..gx0+6,5): 3 hàng × 3 máy cùng quay về gương: máy chạy (trước) → xe đạp → máy chèo (sau).
    const cardioX = (i) => gx0 + 1.6 + i * 2.0;
    const RUN_SEAT = [{ x: 0, z: 0.1, h: 0.98, rot: Math.PI, name: 'máy chạy bộ', pose: 'run' }];
    for (let i = 0; i < 3; i++) addSeats(addSolid(createTreadmill(i % 2 ? '#1f2937' : '#374151'), cardioX(i), gz0 + 1.9), RUN_SEAT);
    const BIKE_SEAT = [{ x: 0, z: 0.25, h: 0.95, rot: Math.PI, name: 'xe đạp tập', pose: 'cycle' }];
    for (let i = 0; i < 3; i++) addSeats(addSolid(createExerciseBike(i % 2 ? '#1f2937' : '#7c2d12'), cardioX(i), gz0 + 4.6), BIKE_SEAT);
    const ROW_SEAT = [{ x: 0, z: 0.2, h: 0.5, rot: Math.PI, name: 'máy chèo', pose: 'row' }];
    for (let i = 0; i < 3; i++) addSeats(addSolid(createRowingMachine(), cardioX(i), gz0 + 7.0), ROW_SEAT);
    // Sảnh trống trước cửa (x gx0+7..gx0+13,5): chỉ cây, bình nước và nhãn, để vào ra thoáng.
    add(createTallPlant(1.1), gx0 + 7.6, gz0 + 1.0);
    addSolid(createWaterCooler(), gx0 + 12.9, gz0 + 1.0);
    add(createTallPlant(1.0), gx0 + 12.9, gz0 + 7.8);
    const gymLabel = floorLabel('Gym', '#f472b6', 3);
    gymLabel.position.set(doorX, 0.05, gz0 + 5.6); scene.add(gymLabel);
    // Tạ (x gx0+14..gx0+31): 3 kệ tạ tay sát gương, 3 ghế đẩy tạ trước kệ, giá squat + máy cáp sát gương, tạ ấm + bóng thuốc phía sau.
    for (let i = 0; i < 3; i++) addSolid(createDumbbellRack(), gx0 + 15.5 + i * 3.5, gz0 + 1.1);
    const LIFT_SEAT = [{ x: 0, z: 0.15, h: 0.7, rot: 0, name: 'ghế đẩy tạ', pose: 'lift' }];
    rooms.benches = [];
    for (let i = 0; i < 3; i++) rooms.benches.push(addSeats(addSolid(createBenchPress(), gx0 + 15.5 + i * 3.5, gz0 + 4.4), LIFT_SEAT));
    // Giá squat (đứng gánh tạ, trạm 🦵 Chân) + máy kéo cáp (ngồi kéo xô, trạm 🏋️ dạng kim tự tháp) có chỗ tập; tư thế 'squat' / 'cable' vẽ ở chunk gym (src/gym/index.js).
    addSeats(addSolid(createSquatRack(), gx0 + 26.5, gz0 + 1.6), [{ x: 0, z: 0.22, h: 0.98, rot: Math.PI, name: 'giá squat', pose: 'squat' }]);
    addSeats(addSolid(createCableMachine(), gx0 + 29.8, gz0 + 1.4), [{ x: 0, z: 0.35, h: 0.5, rot: Math.PI, name: 'máy kéo cáp', pose: 'cable' }]);
    // Tạ ấm + bóng thuốc dời sang góc phải khu tạ: hàng sau (z +7) nhường cho máy chân dựng ở chunk gym (src/gym/legs.js).
    addSolid(createKettlebells(), gx0 + 31.4, gz0 + 6.0, Math.PI / 2);
    addSolid(createMedicineBalls(), gx0 + 31.4, gz0 + 7.7, Math.PI / 2);
    // Đấm bốc (x gx0+34..gx0+41): 3 bao cát xếp hàng ngang trước gương, chỗ đứng đấm phía +z (nhìn qua bao vào gương); tủ đồ dọc vách phải.
    const BOX_SEAT = [{ x: 0, z: 0.9, h: 0.98, rot: Math.PI, name: 'bao cát', pose: 'box' }];
    for (let i = 0; i < 3; i++) addSeats(addSolid(createPunchingBag(), gx0 + 34.5 + i * 2.8, gz0 + 1.6), BOX_SEAT);
    addSolid(createLockers(6), gx1 - 0.6, gz0 + 6.4, -Math.PI / 2); // dời xuống 2,2 m (05/11/2026) nhường cửa sang Võ đài (z gz0 + 1,6 → + 4,6)
    add(createTallPlant(1.0), gx1 - 1.1, gz0 + 1.0);
    // --- Hồ bơi thi đấu (dải dưới): 24 × 9,6 m, 6 làn, dây phao, bục xuất phát ở đầu trái; đứng lên bục là nhảy xuống ---
    const lanes = layout.poolLanes, laneW = (P.z1 - P.z0) / lanes;
    add(createPool(P.x1 - P.x0, P.z1 - P.z0, lanes), (P.x0 + P.x1) / 2, (P.z0 + P.z1) / 2);
    const DIVE_SEAT = [{ x: 0, z: 0, h: 0.98, rot: Math.PI / 2, name: 'bục nhảy', pose: 'dive' }];
    for (let i = 0; i < lanes; i++) addSeats(addSolid(createStartBlock(i + 1), P.x0 - 0.9, P.z0 + laneW * (i + 0.5)), DIVE_SEAT);
    rooms.poolEntry = { x: (P.x0 + P.x1) / 2, z: P.z0 - 1.0 };
    rooms.diveBlocks = seats.filter((st) => st.pose === 'dive');
    // Ghế cứu hộ cao ở giữa bờ trên, quay mặt xuống hồ; NPC cứu hộ ngồi canh (tạo ở phần nhân vật).
    rooms.lifeguardChair = addSolid(createLifeguardChair(), (P.x0 + P.x1) / 2 + 5, P.z0 - 1.7);
    // Bờ dưới: 9 ghế phơi nắng (2 cụm) + 2 ô, quay mặt về hồ (xoay π). Ghế phơi nắng: nằm như gối lười (lie, 3 kiểu nằm),
    // lưng ngả theo tựa ghế (tilt 0,7 rad ≈ 40°), hông ngay chỗ tựa gặp mặt ghế.
    const SUN_SEAT = [{ x: 0, z: -0.05, h: LIE_H, rot: 0, name: 'ghế phơi nắng', lie: true, tilt: 0.7 }];
    for (let i = 0; i < 4; i++) addSeats(addSolid(createSunLounger(['#38bdf8', '#f97316'][i % 2]), P.x0 + 6.0 + i * 1.8, P.z1 + 1.7, Math.PI), SUN_SEAT);
    add(createUmbrella('#bbf7d0'), P.x0 + 6.9, P.z1 + 1.3); // lùi vào để tán (r 1,3) không xuyên vách kính dưới
    for (let i = 0; i < 5; i++) addSeats(addSolid(createSunLounger(['#f97316', '#38bdf8'][i % 2]), P.x0 + 14.4 + i * 1.8, P.z1 + 1.7, Math.PI), SUN_SEAT);
    add(createUmbrella('#fde68a'), P.x0 + 17.1, P.z1 + 1.3);
    // Bờ phải: 2 cầu nhảy nghệ thuật (ván nhún 1 m ở làn 2, 3 m ở làn 5), ván nhô ra hồ phía −x. Bấm cầu là đi tới chân cầu thang,
    // leo lên, ra mũi ván, nhún 3 nhịp rồi nhào lộn xuống hồ (applyDive, d.board). Chỉ tháp + cầu thang là vật cản (bơi dưới ván được).
    rooms.boards = []; rooms.navBlocks = [];
    for (const [h, lane] of [[1, 1], [3, 4]]) {
      const bx = P.x1 + 0.6, bz = P.z0 + laneW * (lane + 0.5), b = add(createDivingBoard(h), bx, bz), info = b.userData.info;
      const seat = { x: bx + 1.2 + info.run + 0.4, z: bz, rot: -Math.PI / 2, h: 0.98, name: `cầu nhảy ${h} m`, pose: 'board' };
      // Vùng bấm: tháp (cao h + 1) + nửa dưới cầu thang (hộp đặc phủ cả cầu thang sẽ nuốt click ra nước / sàn phía sau cầu).
      seats.push({ ...seat, hitBoxes: [{ x: bx + 0.6, y: (h + 1) / 2, z: bz, w: 1.2, h: h + 1, d: 1.0 }, { x: bx + 1.2 + info.run / 2, y: h / 4, z: bz, w: info.run, h: h / 2, d: 0.9 }] });
      rooms.boards.push({ x: bx, z: bz, ...info, flex: b.userData.flex, seatX: seat.x, seatZ: seat.z });
      rooms.navBlocks.push([bx, bx + 1.2 + info.run, bz - 0.5, bz + 0.5]);
    }
    add(createTallPlant(1.1), gx1 - 1.2, gz1 - 1.2);
    add(createMonstera(1.0), gx0 + 1.2, gz1 - 1.2);
    add(createTallPlant(1.0), gx1 - 1.2, gBand + 1.0);
    // --- Yoga (dải dưới, khoảng trống bên phải hồ, x ≈ P.x1+6,3 … gx1−1,8): sàn gỗ, 8 thảm 2 hàng, người tập quay −z, 2 banh yoga, cây ---
    // Bấm thảm là tập (chiến binh → cây → gập người).
    const yx0 = P.x1 + 6.3, yx1 = gx1 - 1.8, yz0 = gBand + 2.1, yz1 = gz1 - 1.8, ycx = (yx0 + yx1) / 2;
    rooms.yoga = { x0: yx0, x1: yx1, z0: yz0, z1: yz1 }; // góc dưới trái: Boss chung tuần (chunk gym src/gym/boss.js, thiết kế gym)
    const yogaPad = boxMesh(yx1 - yx0, 0.02, yz1 - yz0, std('#d6b48a', { roughness: 0.85 })); // sàn gỗ, đỉnh 0,022 như sàn cao su
    yogaPad.position.set(ycx, 0.012, (yz0 + yz1) / 2); yogaPad.castShadow = false; scene.add(yogaPad);
    const YOGA_MAT_SEAT = [{ x: 0, z: 0.1, h: 0.98, rot: Math.PI, name: 'thảm yoga', pose: 'yogamat' }];
    const matColors = ['#a78bfa', '#f472b6', '#34d399', '#fbbf24'];
    for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) addSeats(add(createYogaMat(matColors[(i + r) % 4]), yx0 + 1.4 + i * 2.0, yz0 + 2.0 + r * 3.4), YOGA_MAT_SEAT);
    addSeats(addSolid(createYogaBall('#f472b6'), yx1 - 1.2, yz0 + 2.0), YOGA_SEAT);
    addSeats(addSolid(createYogaBall('#34d399'), yx1 - 1.2, yz0 + 5.4), YOGA_SEAT);
    add(createMonstera(0.9), yx1 - 1.0, yz1 - 0.9);
    // (cây góc dưới trái nhường chỗ khung Boss chung, src/gym/boss.js)
    const yogaLabel = floorLabel('Yoga', '#7c3aed', 2.6); // tím đậm: tím nhạt chìm trên sàn gỗ
    yogaLabel.position.set(ycx, 0.05, yz1 - 1.3); scene.add(yogaLabel);
    add(createTallPlant(1.0), P.x1 + 1.4, P.z0 - 1.4);
    const poolLabel = floorLabel('Hồ bơi', '#38bdf8', 3.4);
    poolLabel.position.set(P.x1 - 4, 0.08, P.z0 - 1.0); scene.add(poolLabel);
  }

  await boot.slice(0.7); // màn tải: nhường trình duyệt giữa các phòng (src/boot.js)
  // ---------- Nửa phải Game Room (gian Võ đài cũ tới 05/11/2026, x floor.x1 → + ARENA_W): sàn tối liền Game Room, vách kính phía sân hút thuốc + mép ngoài, neon hồng.
  // Mép dưới (z = floor.z1) để ngỏ như cả dãy văn phòng; chỉ lối kính xuống Võ đài (layout.arenaWalk) đi qua được (nav).
  {
    const GE = layout.gameExt, ecx = (GE.x0 + GE.x1) / 2, ecz = (GE.z0 + GE.z1) / 2;
    const slab = boxMesh(GE.x1 - GE.x0, 0.3, GE.z1 - GE.z0, std('#9ca3af', { roughness: 0.95 }));
    slab.position.set(ecx, -0.15, ecz); slab.castShadow = false; scene.add(slab);
    const gx = layout.lounge.x1, gw = GE.x1 - gx, gcx = (gx + GE.x1) / 2; // phủ luôn dải mép sàn 0,6 m giữa nửa trái và nửa phải (liền một sàn tối, vách và neon liền mạch)
    const pad = boxMesh(gw, 0.02, GE.z1 - GE.z0, std('#2b2d42', { roughness: 1 })); // cùng màu sàn Game Room
    pad.position.set(gcx, 0.012, ecz); pad.castShadow = false; scene.add(pad);
    addSolid(createGlassWall(gw), gcx, GE.z0); // phía sân hút thuốc (nối tiếp vách giữa Café và Game Room)
    addSolid(createGlassWall(GE.z1 - GE.z0), GE.x1, ecz, Math.PI / 2); // mép ngoài
    const neon = add(createNeon(gw, '#f472b6'), gcx, GE.z0 + 0.1); neon.position.y = 2.25;
  }

  // ---------- Võ đài (từ 05/11/2026: gian ARENA_W × GYM_D gắn bên phải Gym, sàn tối, vách kính 3 m, neon hồng vách trên.
  // Vào bằng lối kính có mái từ mép dưới Game Room (arenaWalk) hoặc cửa 3 m trên vách chung với Gym (arenaDoor, ngang khu Đấm bốc; vách đó dựng ở khối Gym).
  // Đài nâng 0,45 m, bậc lên quay về phía Gym (−x); khán đài 2 sofa ở đầu kia, 2 ghế dài đỏ phía nam đài, bảng "🥊 Võ đài · BXH tuần" góc dưới trái; đèn sân khấu. ----------
  {
    const Ar = layout.arena, AW = layout.arenaWalk, acx = (Ar.x0 + Ar.x1) / 2, acz = (Ar.z0 + Ar.z1) / 2, H = 3.0;
    rooms.arena = boundsOf(Ar);
    const slab = boxMesh(Ar.x1 - Ar.x0, 0.3, Ar.z1 - Ar.z0, std('#2b2d42', { roughness: 1 })); // sàn tối như Game Room (một khối, không lớp sàn riêng)
    slab.position.set(acx, -0.15, acz); slab.castShadow = false; scene.add(slab);
    // Vách kính nhẹ: trên (chừa cửa lối kính), phải, dưới; vách trái là vách phải Gym (khối Gym, chừa cửa 3 m).
    glassLite(AW.x0 - Ar.x0, H, (Ar.x0 + AW.x0) / 2, Ar.z0); glassLite(Ar.x1 - AW.x1, H, (AW.x1 + Ar.x1) / 2, Ar.z0);
    glassLite(Ar.z1 - Ar.z0, H, Ar.x1, acz, Math.PI / 2);
    glassLite(Ar.x1 - Ar.x0, H, acx, Ar.z1);
    // Lối kính có mái (giống lối vào Gym): sàn đá, 2 vách kính 2,4 m, mái kính gộp vào mesh mái lối Gym (+0 lệnh vẽ).
    const awx = (AW.x0 + AW.x1) / 2, awz = (AW.z0 + AW.z1) / 2;
    const path = boxMesh(AW.x1 - AW.x0 + 0.3, 0.3, AW.z1 - AW.z0, std('#a8a29e', { roughness: 0.95 }));
    path.position.set(awx, -0.15, awz); path.castShadow = false; scene.add(path);
    glassLite(AW.z1 - AW.z0, 2.4, AW.x0 - 0.05, awz, Math.PI / 2);
    glassLite(AW.z1 - AW.z0, 2.4, AW.x1 + 0.05, awz, Math.PI / 2);
    { const r = rooms.gymRoof, p = r.position, a = r.geometry.clone().translate(p.x, p.y, p.z), b = new THREE.BoxGeometry(AW.x1 - AW.x0 + 0.3, 0.06, AW.z1 - AW.z0).translate(awx, 2.45, awz);
      r.geometry.dispose(); r.geometry = mergeGeometries([a, b], false); r.position.set(0, 0, 0); r.geometry.computeBoundingSphere(); a.dispose(); b.dispose(); }
    const neon = add(createNeon(Ar.x1 - Ar.x0 - 0.4, '#f472b6'), acx, Ar.z0 + 0.12); neon.position.y = 2.25;
    // Cụm đài dời nguyên từ gian cũ (dx −0,6; dz +22,6): tâm (Ar.x0 + 6; Ar.z0 + 9,8) = (41,6; 51,2).
    const cx = Ar.x0 + 6.0, cz = Ar.z0 + 9.8;
    rooms.ringAnchor = addSolid(createBoxingRing(8.4), cx, cz, -Math.PI / 2); // bậc lên đài quay về phía Gym (−x)
    rooms.ringSign = add(createRingLights(8.2), cx, cz);
    rooms.ring = boundsOf({ x0: cx - 4.5, x1: cx + 4.5, z0: cz - 4.5, z1: cz + 4.5 });
    rooms.ringEntry = { x: Math.max(cx - 5.7, Ar.x0 + 0.7), z: cz - 4.1 }; // dưới chân bậc lên đài (phía Gym), cách vách chung ≥ 0,7 m
    for (const dz of [-2.0, 2.0]) addSeats(addSolid(createSofa('#991b1b'), Ar.x1 - 1.3, cz + dz, -Math.PI / 2), SOFA_SEATS); // khán đài, quay mặt về đài (−x)
    // 2 ghế dài đỏ phía nam đài, quay về đài (−z), mỗi ghế 3 chỗ: khối ngồi liền + tựa (24 tam giác / ghế).
    { const red = std('#991b1b', { roughness: 0.7 }), BENCH3 = [-1, 0, 1].map((k) => ({ x: k * 0.95, z: 0.05, h: 0.5, name: 'ghế khán giả' }));
      const mkBench = () => { const b = new THREE.Group(); // dựng riêng từng ghế (không clone nhóm đã xoay: BUG-020 ghế thứ hai quay ngược)
        const seat = boxMesh(3.0, 0.48, 0.55, red); seat.position.y = 0.24; b.add(seat);
        const back = boxMesh(3.0, 0.45, 0.1, red); back.position.set(0, 0.7, -0.25); b.add(back); return b; };
      for (const dx of [-2.3, 2.3]) addSeats(addSolid(mkBench(), cx + dx, cz + 7.4, Math.PI), BENCH3); }
    // Bảng "🥊 VÕ ĐÀI: cách chơi" (góc dưới trái, mặt quay về camera mặc định; trước 06/11 là "BXH tuần"): chữ tĩnh vẽ 1 lần, bấm mở sảnh Võ đài (như bấm vào đài).
    // Khung + 2 chân gộp qua batchStatic, mặt chữ 1 texture (+1 lệnh vẽ), vùng bấm vô hình để riêng (rooms.ringBoardHit, nối actionHits ở dưới).
    { const AB = { x: Ar.x0 + 2.0, z: Ar.z1 - 2.9, yaw: Math.atan2(CAM_OFFSET.x, CAM_OFFSET.z) }, W = 1.6, Hh = 1.0, Y = 1.2;
      const b = new THREE.Group(), body = std('#1e1b4b', { emissive: '#1e1b4b', emissiveIntensity: 0.55, roughness: 0.6 });
      const fr = boxMesh(W + 0.2, Hh + 0.2, 0.08, std('#fca5a5', { emissive: '#f43f5e', emissiveIntensity: 1.2, roughness: 0.5 })); fr.position.set(0, Y, -0.05); b.add(fr);
      for (const sx of [-1, 1]) { const l = boxMesh(0.1, Y, 0.1, body); l.position.set(sx * (W / 2 - 0.1), Y / 2, -0.06); b.add(l); }
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 320; const g = cv.getContext('2d');
      g.fillStyle = '#1a0b1e'; g.fillRect(0, 0, 512, 320); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      const F = (w, px) => { g.font = `${w} ${px}px Inter, system-ui, sans-serif`; };
      F(900, 40); g.fillStyle = '#fca5a5'; g.fillText('🥊 VÕ ĐÀI', 22, 54); F(700, 22); g.fillStyle = '#fda4af'; g.fillText('cách chơi', 236, 54);
      const key = (x, y, t) => { F(800, 19); const w = g.measureText(t).width + 14; g.fillStyle = '#3f1d2b'; g.strokeStyle = '#fda4af'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x, y - 21, w, 27, 5); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillText(t, x + 7, y - 1); return x + w + 6; };
      const txt = (x, y, t, c = '#e5e7eb', w = 600, px = 20) => { F(w, px); g.fillStyle = c; g.fillText(t, x, y); return x + g.measureText(t).width + 6; };
      txt(22, 98, 'Lên đài: đấu máy leo hạng, hoặc thách đấu người', '#ffffff', 700, 20);
      { let x = key(22, 140, 'H'); x = txt(x, 140, 'đấm ·'); x = key(x, 140, 'J'); x = txt(x, 140, 'đá ·'); x = key(x, 140, 'Y'); x = key(x, 140, 'U'); txt(x, 140, 'đòn mạnh'); }
      { let x = key(22, 180, 'Shift'); x = txt(x, 180, 'đỡ ·'); x = key(x, 180, 'R'); x = txt(x, 180, 'kỹ năng ·'); x = txt(x, 180, 'đầy nộ'); key(x, 180, 'I'); }
      txt(22, 220, 'Bị choáng: bấm liên tục để tỉnh nhanh', '#e5e7eb', 600, 20);
      g.fillStyle = 'rgba(253,164,175,.3)'; g.fillRect(22, 248, 468, 2);
      txt(22, 282, 'Thắng tuần nhiều nhất: 🥊 Minh Chủ Võ Lâm', '#94a3b8', 600, 18); txt(22, 306, 'Bấm bảng để vào sảnh · 🏆 Xếp hạng ở thanh dưới', '#94a3b8', 600, 15);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(W, Hh), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); face.position.set(0, Y, 0.0); b.add(face);
      add(b, AB.x, AB.z, AB.yaw);
      const hit = rooms.ringBoardHit = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, Hh + 0.3, 0.4), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(0, Y, 0); add(hit, AB.x, AB.z, AB.yaw); hit.position.y = Y;
      const c = Math.cos(AB.yaw), sn = Math.sin(AB.yaw);
      for (const sx of [-1, 1]) { const lx = sx * (W / 2 - 0.1), x = AB.x + lx * c, z = AB.z - lx * sn; (rooms.gbBlocks ||= []).push([x - 0.2, x + 0.2, z - 0.2, z + 0.2]); } }
    rooms.spark = createHitSpark(); scene.add(rooms.spark);
    // Sàn sân khấu ngoài toà nhà quanh gian võ đài (phía bắc dải ngoài trời dưới Game Room, phía đông, phía nam): camera võ đài nhìn từ phía nam nên phần dưới khung rơi ra ngoài.
    // Chỉ hiện khi đang đấu (fight enter / exit), y = −0,01: dưới sàn toà nhà / Gym nhưng trên lớp nền tối (−0,08 thì bị che).
    // Mép trái ở x = Ar.x0 − 0,2 (ngay dưới vách chung): không lấn sang khu Gym / hồ bơi / Yoga.
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(60, 70), new THREE.MeshStandardMaterial({ color: '#5b6474', roughness: 1 }));
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(Ar.x0 - 0.2 + 30, -0.01, Ar.z0 - 3.2 + 35);
    rooms.ringApron = [apron];
    for (const a of rooms.ringApron) { a.visible = false; a.receiveShadow = false; scene.add(a); }
    const ringLabel = floorLabel('Võ đài', '#fca5a5', 3);
    ringLabel.position.set(cx, 0.05, cz + 9.2); scene.add(ringLabel);
    add(createTallPlant(1.0), Ar.x1 - 0.7, Ar.z0 + 0.8);
    add(createTallPlant(1.0), Ar.x1 - 0.7, cz + 9.0);
    // Gộp mọi tấm kính nhẹ (gian Võ đài, lối kính, vách chung Gym) thành một mesh trong suốt: cùng màu / độ trong nên thứ tự vẽ giữa các tấm không đổi hình.
    scene.updateMatrixWorld(true);
    const geo = mergeGeometries(glassPanes.map((p) => p.geometry.clone().applyMatrix4(p.matrixWorld)), false);
    geo.computeBoundingSphere(); scene.add(new THREE.Mesh(geo, glassLiteM));
    for (const p of glassPanes) { p.removeFromParent(); p.geometry.dispose(); }
  }

  await boot.slice(0.8); // màn tải: nhường trình duyệt giữa các phòng (src/boot.js)
  // ---------- Khu hút thuốc ngoài trời (vui là chính): sân bê tông, hàng rào gỗ thấp, gạt tàn, ghế băng, cây,
  // lan can tựa bên phải (đứng chống tay hút thuốc), máy bán nước ở góc sau bên phải ----------
  {
    const S = layout.smoke, SW = layout.smokeWalk, sc = (S.x0 + S.x1) / 2, szc = (S.z0 + S.z1) / 2;
    rooms.smoke = boundsOf(S);
    const slab = boxMesh(S.x1 - S.x0 + 0.4, 0.3, S.z1 - S.z0 + 0.4, std('#9ca3af', { roughness: 0.95 }));
    slab.position.set(sc, -0.15, szc); slab.castShadow = false; scene.add(slab); // mép trái = S.x0 - 0.2
    // Lối đi khít giữa mép sàn chính và mép sân (không chồng lên nhau để khỏi nhấp nháy).
    const path = boxMesh(S.x0 - 0.2 - layout.floor.x1, 0.3, SW.z1 - SW.z0, std('#a8a29e', { roughness: 0.95 }));
    path.position.set((layout.floor.x1 + S.x0 - 0.2) / 2, -0.15, szc); path.castShadow = false; scene.add(path);
    // Hàng rào gỗ thấp quanh sân (chừa chỗ lối đi) và dọc hai bên lối đi.
    const fence = (len, x, z, rot = 0) => {
      const g = new THREE.Group();
      const rail = std('#8b5e3c', { roughness: 0.8 });
      for (const y of [0.35, 0.7]) { const r = boxMesh(len, 0.06, 0.05, rail); r.position.y = y; g.add(r); }
      for (let x0 = -len / 2; x0 <= len / 2 + 0.01; x0 += Math.max(0.8, len / Math.max(1, Math.round(len / 1.2)))) { const post = boxMesh(0.08, 0.85, 0.08, rail); post.position.set(Math.min(len / 2, x0), 0.425, 0); g.add(post); }
      addSolid(g, x, z, rot);
    };
    fence(S.x1 - S.x0, sc, S.z0); fence(S.x1 - S.x0, sc, S.z1);
    // Rào phải là lan can cao tới mặt tựa LEAN_RAIL_Y (mặt gỗ rộng 0.22 trên đầu cột, cột cách 1.2 m) và để trống: bấm vào lan can
    // giữa hai cột là đi tới tựa vào, quay mặt ra ngoài (ghế 'lean' đứng cách tâm lan can 0.5 m; tư thế xem animateCharacter).
    {
      const len = S.z1 - S.z0, g = new THREE.Group(), wood = std('#8b5e3c', { roughness: 0.8 });
      for (const y of [0.35, 0.7]) { const r = boxMesh(len, 0.06, 0.05, wood); r.position.y = y; g.add(r); }
      const cap = boxMesh(len + 0.08, 0.05, 0.22, std('#9a6a43', { roughness: 0.7 })); cap.position.y = LEAN_RAIL_Y - 0.025; g.add(cap);
      const posts = Math.round(len / 1.2);
      // Cột to hơn cột rào thường (0.1 so với 0.08) để bọc kín cột góc của rào trước/sau (khỏi nhấp nháy mặt trùng nhau).
      for (let i = 0; i <= posts; i++) { const post = boxMesh(0.1, LEAN_RAIL_Y - 0.05, 0.1, wood); post.position.set(-len / 2 + (i * len) / posts, (LEAN_RAIL_Y - 0.05) / 2, 0); g.add(post); }
      addSolid(g, S.x1, szc, Math.PI / 2);
      // Bốn chỗ tựa ở giữa các ô cột, chừa góc sau cho máy bán nước. Local của lan can: +x local = -z thế giới, +z local = +x thế giới (ra ngoài).
      const step = len / posts, LEAN = [];
      for (const i of [2, 3, 4, 5]) LEAN.push({ x: len / 2 - (i + 0.5) * step, z: -0.5, h: LEAN_H, rot: 0, name: 'lan can', pose: 'lean' });
      addSeats(g, LEAN);
    }
    const leftA = SW.z0 - S.z0, leftB = S.z1 - SW.z1;
    fence(leftA, S.x0, S.z0 + leftA / 2, Math.PI / 2); fence(leftB, S.x0, S.z1 - leftB / 2, Math.PI / 2);
    fence(SW.x1 - SW.x0, (SW.x0 + SW.x1) / 2, SW.z0); fence(SW.x1 - SW.x0, (SW.x0 + SW.x1) / 2, SW.z1);
    // Gạt tàn đứng, ghế băng, cây, đèn sân.
    const ash = new THREE.Group();
    const pole = boxMesh(0.12, 0.9, 0.12, std('#374151')); pole.position.y = 0.45; ash.add(pole);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.14, 14), std('#4b5563')); bowl.position.y = 0.97; ash.add(bowl);
    const sand = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.02, 14), std('#d6d3d1')); sand.position.y = 1.045; ash.add(sand);
    addSolid(ash, sc + 0.9, szc - 1.2);
    const bench = new THREE.Group();
    const seatM = std('#a16207', { roughness: 0.7 });
    const top = boxMesh(1.8, 0.08, 0.45, seatM); top.position.y = 0.45; bench.add(top);
    const back = boxMesh(1.8, 0.4, 0.06, seatM); back.position.set(0, 0.75, -0.2); bench.add(back);
    for (const dx of [-0.75, 0.75]) { const leg = boxMesh(0.08, 0.45, 0.4, std('#374151')); leg.position.set(dx, 0.22, 0); bench.add(leg); }
    const BENCH_SEATS = [{ x: -0.5, z: 0.05, h: 0.5, name: 'ghế băng' }, { x: 0.5, z: 0.05, h: 0.5, name: 'ghế băng' }];
    addSeats(addSolid(bench, sc - 1.2, S.z0 + 0.9), BENCH_SEATS);
    addSeats(addSolid(bench.clone(), sc + 1.6, S.z0 + 0.9), BENCH_SEATS);
    // Thùng gỗ làm bàn (lùi xa lan can để lối đi tới chỗ tựa và máy bán nước không bị bịt), đèn sân góc trái, cây xanh dọc rào.
    const crate = boxMesh(0.7, 0.45, 0.7, std('#a16207', { roughness: 0.8 })); crate.position.y = 0.225;
    addSolid(crate, S.x1 - 2.3, S.z0 + 2.6);
    addSolid(createFloorLamp(), S.x0 + 0.7, S.z1 - 0.7);
    const greens = [createTallPlant, createMonstera, createSnakePlant, createPlant];
    let gi = 0;
    for (let x = S.x0 + 1.8; x < S.x1 - 1.6; x += 1.5) add(greens[gi++ % greens.length](1.0), x, S.z1 - 0.55); // hàng cây dọc rào trước (bắt đầu sau đèn, chừa góc lan can)
    // Máy bán nước tựa rào sau, góc phải, mặt quay vào sân. Bấm vào máy: đi tới trước máy, mua một lon rồi cầm lên uống (buyCan).
    rooms.vending = addSolid(createVendingMachine(), S.x1 - 0.62, S.z0 + 0.45);
    for (let z = SW.z1 + 1.2; z < S.z1 - 1.0; z += 1.5) add(greens[gi++ % greens.length](0.9), S.x0 + 0.5, z); // dọc rào trái (dưới lối đi)
    add(createMonstera(1.1), S.x0 + 0.6, S.z0 + 0.7);
    add(createTallPlant(1.2), S.x0 + 1.55, S.z0 + 0.6); // góc sau, giữa monstera và ghế băng (chừa rào trái cho cụm thùng rác)
    // Kiểu Singapore: ô DSA vạch vàng ôm hai ghế băng + gạt tàn + thùng gỗ, biển DSA gắn rào sau giữa hai ghế,
    // thùng gạt tàn inox ngay dưới biển; cụm thùng tái chế xanh + thùng rác thường + biển phạt xả rác dọc rào trái, sát lối vào.
    add(createDsaMarking(5.75, 3.45), S.x0 + 4.975, S.z0 + 1.975); // mép phải S.x1−1,15: không chui dưới máy bán nước
    add(createDsaSign(), S.x0 + 4.7, S.z0 + 0.12);
    addSolid(createAshBin(), S.x0 + 4.7, S.z0 + 0.5);
    addSolid(createRecycleBin(), S.x0 + 0.42, S.z0 + 1.75, Math.PI / 2);
    addSolid(createWasteBin(), S.x0 + 0.4, S.z0 + 2.6, Math.PI / 2);
    add(createNoLitterSign(), S.x0 + 0.1, S.z0 + 2.18, Math.PI / 2);
    const smokeLabel = floorLabel('Khu hút thuốc', '#6b7280', 3.6);
    smokeLabel.position.set(sc, 0.06, szc + 1.2);
    scene.add(smokeLabel);
  }

  await boot.slice(0.9); // màn tải: nhường trình duyệt giữa các phòng (src/boot.js)
  // Cây xen giữa các khu (phía tường sau của mỗi hàng) và dọc tường trái.
  const plants = [createSnakePlant, createMonstera, createPlant];
  let k = 0;
  const zonesByRow = {}, plantSpots = [];
  for (const z of Object.values(ZONES)) (zonesByRow[z.top] ||= []).push(z);
  for (const row of Object.values(zonesByRow)) {
    row.sort((a, b) => a.c[0] - b.c[0]);
    for (let i = 0; i < row.length - 1; i++) {
      const gx = (row[i].c[0] + row[i].w / 2 + row[i + 1].c[0] - row[i + 1].w / 2) / 2;
      plantSpots.push({ x: gx, z: row[0].top + 0.6, make: plants[k++ % plants.length] });
    }
  }
  /* Chậu cây nhỏ (createPlant, chậu nâu) gần tâm sàn nhất nhường chỗ cho 🚪 Cánh cửa thần kỳ (ảnh chủ sản phẩm; src/door.js đọc layout.door): không vẽ chậu đó (chậu vốn không có va chạm) */
  { const cx = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2; let best = null;
    for (const sp of plantSpots) if (sp.make === createPlant && (!best || Math.hypot(sp.x - cx, sp.z - cz) < Math.hypot(best.x - cx, best.z - cz))) best = sp;
    if (best) { layout.door = { x: best.x, z: best.z }; plantSpots.splice(plantSpots.indexOf(best), 1); } }
  for (const sp of plantSpots) add(sp.make(0.8), sp.x, sp.z);
  for (const zc of layout.corridors) add(createMonstera(0.8), f.x0 + 0.5, zc + 1.6);
  add(createTallPlant(1), f.x0 + 0.7, f.z1 - 0.7);

  // Tranh treo giữa các ô cửa sổ (trừ chỗ có kệ/quầy trong lounge).
  for (let x = f.x0 + 4 + 3.25; x < f.x1 - 1.5; x += 6.5) {
    if (x > L.x0 - 0.5) continue;
    add(createWallArt(1.3, 0.95), x, f.z0 + 0.04).position.y = 1.9;
  }
  for (let z = f.z0 + 8; z < f.z1 - 2; z += 8) {
    add(createWallArt(1.1, 0.8), f.x0 + 0.04, z, Math.PI / 2).position.y = 1.9;
  }
}

const officeFloorM = {};
for (const z of Object.values(ZONES)) {
  const roleColor = new THREE.Color(ROLES[z.main].color);
  const rugColor = z.color ? new THREE.Color(z.color.rug) : roleColor.clone().lerp(new THREE.Color('#ffffff'), 0.68);
  const rug = boxMesh(z.w, 0.04, z.d, std(rugColor));
  rug.position.set(z.c[0], 0.02, z.c[1]);
  rug.castShadow = false;
  scene.add(rug);
  const label = floorLabel(z.label, z.color ? z.color.label : roleColor.clone().lerp(new THREE.Color('#1e293b'), 0.35).getStyle());
  label.position.set(z.c[0], 0.05, z.top + z.d - 0.55);
  if (z === boothZone()) {
    // Mép dưới-phải khu này có tường ảnh (cao 2.6, rộng 4.6, mép trái ở right − 6.8) che nhãn: dời nhãn sang ngay bên trái
    // tường (khu hẹp thì nhãn lấn sang khoảng trống giữa hai khu; mép trên khu thì bị hàng bàn che nên không dùng).
    label.position.x = Math.min(z.c[0], z.c[0] + z.w / 2 - 6.8 - 2.4);
  }
  scene.add(label);

  // Mỗi nhóm văn phòng có một mảng nền riêng (Hà Nội / Sài Gòn khác màu) dưới chỗ ngồi (trừ khu HR / Marketing).
  let gx = z.c[0] - z.innerW / 2;
  for (const g of z.groups) {
    g.x0 = gx;
    gx += g.w + GROUP_GAP;
    const info = OFFICES[g.office];
    const tint = z.color?.tint?.[g.office];
    if (!info || (z.color && !tint)) continue; // khu có màu riêng (HR / Marketing) giữ một màu nền, không chia mảng HN / SG; Engineering có mảng tông tối riêng (tint)
    const fm = tint ? (officeFloorM[tint] ||= std(tint, { roughness: 1 })) : (officeFloorM[g.office] ||= std(new THREE.Color(info.floor || info.color).lerp(new THREE.Color('#ffffff'), 0.45), { roughness: 1 }));
    const depth = z.d - 1.5;
    const patch = boxMesh(g.w + 0.6, 0.02, depth, fm);
    patch.position.set(g.x0 + g.w / 2, 0.05, z.top + 0.25 + depth / 2);
    patch.castShadow = false;
    scene.add(patch);
  }
}

// ---------------------------------------------------------------------------
// Màn hình & bảng Kanban (canvas texture)
// ---------------------------------------------------------------------------
const pick = (a) => a[(Math.random() * a.length) | 0];

function makeScreen(kind) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = kind === 'dev' ? 512 : 160;
  const g = c.getContext('2d');
  g.fillStyle = kind === 'designer' ? '#f8fafc' : '#0f172a';
  g.fillRect(0, 0, c.width, c.height);
  if (kind === 'dev') {
    for (let y = 8; y < 512; y += 13) {
      let x = 10 + ((Math.random() * 4) | 0) * 14;
      const n = 1 + ((Math.random() * 4) | 0);
      for (let k = 0; k < n; k++) {
        const w = 10 + Math.random() * 46;
        g.fillStyle = pick(['#60a5fa', '#f472b6', '#a3e635', '#fbbf24', '#cbd5e1', '#cbd5e1']);
        g.fillRect(x, y, w, 6);
        x += w + 6;
      }
    }
  } else if (kind === 'designer') {
    g.fillStyle = '#e2e8f0'; g.fillRect(0, 0, 40, 160);
    g.fillStyle = '#f472b6'; g.fillRect(60, 18, 120, 70);
    g.fillStyle = '#a78bfa'; g.beginPath(); g.arc(205, 50, 26, 0, 7); g.fill();
    g.fillStyle = '#60a5fa'; g.fillRect(60, 100, 70, 40);
    g.fillStyle = '#fbbf24'; g.fillRect(140, 100, 90, 18);
    g.fillStyle = '#cbd5e1'; g.fillRect(140, 124, 70, 10);
  } else if (kind === 'qc') {
    for (let i = 0; i < 8; i++) {
      const y = 12 + i * 18;
      g.fillStyle = Math.random() > 0.25 ? '#4ade80' : '#f87171';
      g.fillRect(12, y, 10, 10);
      g.fillStyle = '#94a3b8';
      g.fillRect(32, y + 2, 80 + Math.random() * 120, 6);
    }
  } else if (kind === 'ba') {
    g.fillStyle = '#f8fafc'; g.fillRect(10, 10, 140, 140);
    g.fillStyle = '#94a3b8';
    for (let y = 22; y < 140; y += 12) g.fillRect(20, y, 60 + Math.random() * 60, 5);
    for (let i = 0; i < 4; i++) {
      const h = 30 + Math.random() * 80;
      g.fillStyle = '#a78bfa';
      g.fillRect(165 + i * 22, 145 - h, 15, h);
    }
  } else {
    for (let i = 0; i < 6; i++) {
      g.fillStyle = pick(['#f5b041', '#60a5fa', '#f472b6', '#4ade80']);
      g.fillRect(14 + Math.random() * 60, 14 + i * 22, 60 + Math.random() * 110, 12);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (kind === 'dev') {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 160 / 512);
    tex.offset.y = Math.random();
  }
  return tex;
}

// Bảng ghim khu HR: "Sinh nhật tháng này" với vài thẻ ghim (chỉ trang trí, chữ cố định).
function makeBirthdayBoard() {
  const c = document.createElement('canvas');
  c.width = 900; c.height = 500;
  const g = c.getContext('2d');
  g.fillStyle = '#c8a27a'; g.fillRect(0, 0, 900, 500); // bần gỗ
  g.fillStyle = '#7c2d12'; g.font = '700 46px Inter, system-ui, sans-serif'; g.textAlign = 'center';
  g.fillText('🎂 Sinh nhật tháng này', 450, 70);
  const cards = [['🎈', 'Ngày 03'], ['🎁', 'Ngày 08'], ['🎂', 'Ngày 12'], ['🥳', 'Ngày 19'], ['🎉', 'Ngày 24'], ['🍰', 'Ngày 29']];
  cards.forEach(([e, d], i) => {
    const x = 70 + (i % 3) * 270, y = 120 + Math.floor(i / 3) * 180;
    g.save(); g.translate(x + 110, y + 75); g.rotate(((i * 37) % 9 - 4) * 0.015);
    g.fillStyle = ['#fef3c7', '#fce7f3', '#dbeafe', '#dcfce7', '#ede9fe', '#ffedd5'][i]; g.fillRect(-110, -75, 220, 150);
    g.fillStyle = '#e11d48'; g.beginPath(); g.arc(0, -66, 9, 0, 7); g.fill(); // đinh ghim
    g.fillStyle = '#1f2937'; g.font = '56px system-ui'; g.fillText(e, 0, 5);
    g.font = '600 30px Inter, system-ui, sans-serif'; g.fillText(d, 0, 52);
    g.restore();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
// Moodboard khu Marketing: ảnh màu dán lệch, mẫu màu, vài chữ ý tưởng.
function makeMoodboard() {
  const c = document.createElement('canvas');
  c.width = 900; c.height = 500;
  const g = c.getContext('2d');
  g.fillStyle = '#fafaf9'; g.fillRect(0, 0, 900, 500);
  g.fillStyle = '#92400e'; g.font = '800 40px Inter, system-ui, sans-serif'; g.textAlign = 'left';
  g.fillText('MOODBOARD · Q4', 36, 58);
  const tiles = [[40, 90, 250, 170, '#f59e0b', '#fde68a'], [310, 80, 200, 230, '#ec4899', '#fbcfe8'], [530, 95, 330, 150, '#22d3ee', '#cffafe'],
    [40, 285, 180, 180, '#8b5cf6', '#ddd6fe'], [240, 330, 290, 140, '#10b981', '#a7f3d0'], [550, 265, 170, 200, '#f43f5e', '#fecdd3'], [740, 270, 120, 120, '#0ea5e9', '#bae6fd']];
  tiles.forEach(([x, y, w, h, a, b], i) => {
    g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(((i * 53) % 7 - 3) * 0.02);
    const gr = g.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); gr.addColorStop(0, a); gr.addColorStop(1, b);
    g.fillStyle = '#ffffff'; g.fillRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12);
    g.fillStyle = gr; g.fillRect(-w / 2, -h / 2, w, h);
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.arc(w * 0.18, -h * 0.12, Math.min(w, h) * 0.22, 0, 7); g.fill();
    g.restore();
  });
  ['#f59e0b', '#ec4899', '#22d3ee', '#1f2937'].forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(760 + i * 34, 430, 15, 0, 7); g.fill(); }); // mẫu màu thương hiệu
  g.fillStyle = '#1f2937'; g.font = '700 28px Inter, system-ui, sans-serif'; g.fillText('#viral  #brand', 600, 488);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeKanban() {
  const c = document.createElement('canvas');
  c.width = 900; c.height = 500;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 900, 500);
  const cols = ['todo', 'in_progress', 'review', 'done'];
  cols.forEach((st, i) => {
    const x = 16 + i * 221;
    g.fillStyle = '#f1f5f9'; g.fillRect(x, 16, 205, 468);
    g.fillStyle = '#334155'; g.font = '700 26px Inter, system-ui, sans-serif';
    g.fillText(STATUS[st].label, x + 12, 50);
    const list = TASKS.filter((t) => t.status === st);
    list.slice(0, 4).forEach((t, k) => {
      const y = 70 + k * 100;
      const owner = MEMBERS.find((m) => m.id === t.assignee);
      g.fillStyle = owner ? ROLES[owner.role].color : '#cbd5e1';
      g.fillRect(x + 10, y, 185, 86);
      g.fillStyle = 'rgba(15,23,42,.85)';
      g.font = '700 22px Inter, system-ui, sans-serif';
      g.fillText(t.id, x + 20, y + 30);
      g.font = '500 17px Inter, system-ui, sans-serif';
      g.fillText(t.title.slice(0, 18) + (t.title.length > 18 ? '…' : ''), x + 20, y + 60);
    });
    if (list.length > 4) {
      g.fillStyle = '#64748b';
      g.font = '600 18px Inter, system-ui, sans-serif';
      g.fillText(`+${list.length - 4} task nữa`, x + 14, 478);
    }
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
for (const z of Object.values(ZONES).filter((z) => z.hasBoard)) {
  const kanban = createBoard(makeKanban(), Math.max(3.3, Math.min(z.innerW, z.w - 1)));
  kanban.position.set(z.c[0], 0, z.top + 0.5);
  scene.add(kanban);
  solids.push(kanban);
}

// Đồ riêng khu HR / Marketing, đặt trong dải chừa sau lưng khu (DECOR_TEAMS, bàn lùi xuống deskZ 3,0): bảng giữa (sinh nhật / moodboard),
// tủ hồ sơ hoặc kệ hộp sản phẩm góc trái, cây góc phải; Marketing thêm ghế lười (ngồi được) + máy ảnh chân ba càng ở góc trước-trái.
for (const z of Object.values(ZONES).filter((zn) => DECOR_TEAMS.includes(zn.key))) {
  const zx0 = z.c[0] - z.w / 2, zx1 = z.c[0] + z.w / 2, bottom = z.top + z.d;
  const board = createBoard(z.key === 'hr' ? makeBirthdayBoard() : makeMoodboard(), Math.min(3.3, z.w - 4.4));
  board.position.set(z.c[0], 0, z.top + 0.5);
  scene.add(board);
  solids.push(board);
  if (z.key === 'hr') {
    addSolid(createFilingCabinet(1.4), zx0 + 1.3, z.top + 0.45);
    add(createMonstera(0.9), zx1 - 0.8, z.top + 0.7);
  } else {
    addSolid(createProductShelf(1.6), zx0 + 1.4, z.top + 0.45);
    add(createTallPlant(0.9), zx1 - 0.8, z.top + 0.7);
    // Ghế lười + máy ảnh chân ba càng góc trước trái: bỏ từ đợt 2a (05/11), studio + podcast trong src/zoneDecor.js thay chỗ.
  }
}

// ---------------------------------------------------------------------------
// Nhân sự: mỗi nhóm văn phòng trong khu có hàng người đứng + lưới bàn làm việc riêng
// ---------------------------------------------------------------------------
const SEATS = {}; // member id -> chỗ ngồi
for (const z of Object.values(ZONES)) {
  for (const g of z.groups) {
    const place = (list, cols, unitW, z0, unitD, stand) => list.forEach((m, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const inRow = Math.min(cols, list.length - row * cols);
      SEATS[m.id] = {
        zone: z, office: g.office, stand,
        x: g.x0 + g.w / 2 + (col - (inRow - 1) / 2) * unitW,
        z: z.top + z0 + row * unitD,
      };
    });
    place(g.stand, g.standCols, STAND_W, z.standZ, STAND_D, true);
    if (g.deskLines) g.deskLines.forEach((line, row) => place(line, line.length, SEAT_W, z.deskZ + row * SEAT_D, SEAT_D, false)); // HR: mỗi hàng căn giữa riêng
    else place(g.desk, g.deskCols, SEAT_W, z.deskZ, SEAT_D, false);
  }
}
// Khách: chỗ đứng tạm ở tâm Café (đứng, không bàn); sau khi dựng nav thì dời tới chỗ trống gần tâm (placeGuests).
for (const g of GUEST_DEFS) SEATS[g.id] = { zone: null, office: '', stand: true, guest: true, x: rooms.cafe.center.x, z: rooms.cafe.center.z };

// HoP đi vòng qua hành lang giữa các hàng và lề sàn rồi quay về chỗ.
function walkPath(seat) {
  const f = layout.floor;
  const corridor = layout.corridors[0] ?? f.z1 - MARGIN / 2;
  const left = f.x0 + MARGIN / 2, right = layout.walkRight, front = f.z1 - MARGIN / 2;
  return [[seat.x, seat.z], [seat.x, corridor], [left, corridor], [left, front], [right, front], [right, corridor], [seat.x, corridor]];
}

// Bàn làm việc của HoP (ghế trống vì HoP hay đi vòng quanh)
const hopDesks = [];
for (const z of Object.values(ZONES).filter((z) => z.hasHop)) {
  const hopDesk = createWorkstation('hop', makeScreen('hop'));
  hopDesk.position.set(z.c[0], 0, z.top + 1.8);
  hopDesk.rotation.y = Math.PI;
  scene.add(hopDesk);
  hopDesks.push(hopDesk);
  solids.push(hopDesk.children[0]);
}

await boot.step('people');
const makeMember = (def) => {
  const role = ROLES[def.role];
  const seat = SEATS[def.id];
  const ch = createCharacter(def, role, { seated: !seat.stand });
  let desk = null, screenTex = null;
  if (!seat.stand) {
    const screenKind = { pdm: 'designer', gm: 'designer', em: 'dev', hrm: 'ba', hr: 'ba', mktm: 'designer', mkt: 'designer' }[def.role] || def.role;
    const tex = makeScreen(screenKind);
    const ws = createWorkstation(ANIM_ROLE[def.role] ?? def.role, tex, { deskPlant: Math.random() < 0.45 }); // bàn theo động tác mượn (HR: tập giấy như BA, Marketing: bảng vẽ như Designer)
    ws.position.set(seat.x, 0, seat.z);
    ws.rotation.y = Math.PI;
    scene.add(ws);
    solids.push(ws.children[0]); // mặt bàn
    desk = ws;
    if (screenKind === 'dev') screenTex = tex; // màn hình code cuộn theo tốc độ gõ
  }
  ch.root.position.set(seat.x, 0, seat.z);
  ch.root.rotation.y = Math.PI;
  scene.add(ch.root);

  const m = {
    def, role, ch, seat, desk,
    screenTex,
    mug: desk?.userData.mug || null,
    animT: 0, boostUntil: 0, drink: null,
  };
  ch.hit.userData.member = m;

  const tag = document.createElement('div');
  tag.className = 'nametag';
  tag.style.setProperty('--c', role.color);
  const shortName = def.name.split(' ').slice(-1)[0];
  tag.dataset.ini = [...shortName][0]?.toUpperCase() || '?'; // nhìn xa chỉ hiện chữ cái đầu (xem .tags-far)
  tag.innerHTML = `<b>${esc(shortName)}</b><i>${role.short}</i><span class="tagemoji"></span>`;
  m.tagEmoji = tag.querySelector('.tagemoji');
  // Bọc nhãn trong div trơn: CSS2DRenderer đặt transform inline lên wrapper, còn hiệu ứng `scale` khi hover chỉ áp lên .nametag.
  // (Nếu đặt scale lên cùng phần tử, phép tịnh tiến inline cũng bị nhân theo -> nhãn nhảy lệch chỗ.)
  const tagWrap = document.createElement('div');
  tagWrap.appendChild(tag);
  m.tagEl = tag;
  m.tag = new CSS2DObject(tagWrap);
  m.tag.position.set(0, ch.headTop + TAG_GAP, 0); m.tag.center.set(0.5, 1); // neo ĐÁY cụm nhãn trên đỉnh đầu, danh hiệu chồng thêm thì mọc lên trên, không trùm xuống đầu
  ch.root.add(m.tag);

  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  m.bubble = new CSS2DObject(bubble);
  m.bubble.position.set(0.5, ch.headTop + 0.95, 0);
  ch.root.add(m.bubble);
  m.nextBubble = 2 + Math.random() * 10;
  m.bubbleUntil = 0;

  const badge = document.createElement('div');
  badge.className = 'stepbadge';
  m.badge = new CSS2DObject(badge);
  m.badge.position.set(0, ch.headTop + 1.0, 0);
  m.badge.visible = false;
  ch.root.add(m.badge);

  const boost = document.createElement('div');
  boost.innerHTML = '<span class="boost">⚡ x2</span>';
  m.boostBadge = new CSS2DObject(boost);
  m.boostBadge.position.set(0.75, ch.headTop + 0.35, 0);
  m.boostBadge.visible = false;
  ch.root.add(m.boostBadge);

  if (def.role === 'hop') m.walk = { pts: walkPath(seat), i: 1, pause: 1 + Math.random() * 3 };
  return m;
};
const members = [];
for (const def of MEMBERS) { members.push(makeMember(def)); await boot.slice(members.length / MEMBERS.length * 0.8); } // màn tải: nhường trình duyệt giữa các nhân vật
// Bình kẹo trên bàn trưởng nhóm HR (cạnh màn hình; bàn xoay π nên mặt bàn ở phía −z của ghế, cao 0,88).
for (const m of members) if (m.def.role === 'hrm' && m.desk) { const jar = createCandyJar(); jar.position.set(m.seat.x + 0.5, 0.88, m.seat.z - 0.62); scene.add(jar); }
// Đồ theo tính cách phòng ban (src/zoneDecor.js, đợt 1: Engineering, QC, HR, Marketing): đồ tĩnh gộp qua batchStatic, biển chữ chung 1 atlas.
const zoneBlocks = [], zoneRides = [];
for (const it of buildZoneDecor({ zones: ZONES, wallX: layout.floor.x0, seats: members.map((m) => ({ role: m.def.role, zone: m.seat.zone?.key, x: m.seat.x, z: m.seat.z, stand: !!m.seat.stand })) })) {
  if (it.obj) { scene.add(it.obj); if (it.solid) solids.push(it.obj); }
  if (it.block) zoneBlocks.push(it.block);
  if (it.seat) seats.push(it.seat); // chỗ ngồi mới (sofa HR, ghế gấu bông, studio / podcast MKT, vịt thú nhún): để trống, ai cần thì tự vào ngồi
  if (it.ride) zoneRides.push(it.ride);
}
const byId = Object.fromEntries(members.map((m) => [m.def.id, m]));
// NPC cứu hộ: ngồi trên ghế cao canh hồ bơi, không thuộc team, không đồng bộ, chỉ trang trí (thỉnh thoảng nhìn quanh).
const npcs = [];
{
  const chair = rooms.lifeguardChair;
  const def = { id: 'npc-lifeguard', name: 'Cứu hộ', role: 'npc', office: '' };
  const role = { color: '#ef4444', label: 'Cứu hộ', short: 'LG' };
  const ch = createCharacter(def, role, { seated: true, avatar: { gender: 'male', skin: '#c99468', hairStyle: 'short', hairColor: '#1a1a1a', eyes: 'dot', mouth: 'smile', glasses: 'sun', beard: 'stubble', hat: 'cap', build: 'broad', height: 'tall', top: 'tshirt', topColor: '#ef4444', pants: '#f8fafc', shoes: '#f8fafc' } });
  const seat = chair.localToWorld(new THREE.Vector3(0, 0, 0.05));
  ch.root.position.set(seat.x, 1.1, seat.z); // mặt ghế cao 1,6: gốc nhân vật nâng lên, hông ngồi ở h 0,5 so với gốc
  ch.root.rotation.y = chair.rotation.y;
  setStanding(ch, false, 0.5);
  scene.add(ch.root);
  const tagEl = document.createElement('div');
  tagEl.className = 'nametag';
  tagEl.style.setProperty('--c', role.color);
  tagEl.innerHTML = '<b>🛟 Cứu hộ</b>';
  tagEl.dataset.ini = '🛟'; // nhìn xa (.tags-far) chỉ hiện chữ đầu
  const tagWrap = document.createElement('div');
  tagWrap.appendChild(tagEl);
  const tag = new CSS2DObject(tagWrap);
  tag.position.set(0, ch.headTop + TAG_GAP, 0);
  ch.root.add(tag);
  npcs.push({ ch, phase: Math.random() * 10 });
}
{
  // Bot võ đài "Rocky": đứng thủ trên đài, đấu với người bấm Thách đấu (src/fight.js điều khiển khi có trận).
  const def = { id: 'npc-rocky', name: 'Rocky', role: 'npc', office: '' };
  const role = { color: '#f97316', label: 'Rocky', short: 'BOT' };
  const ch = createCharacter(def, role, { avatar: { gender: 'male', skin: '#8d5524', hairStyle: 'bald', hairColor: '#1a1a1a', eyes: 'wide', mouth: 'neutral', beard: 'full', build: 'xbroad', height: 'tall', top: 'tshirt', topColor: '#f97316', pants: '#111827', shoes: '#dc2626' } });
  const c = rooms.ringAnchor.position;
  ch.root.position.set(c.x + 2.2, RING_H, c.z);
  ch.root.rotation.y = -Math.PI / 2;
  scene.add(ch.root);
  const tagEl = document.createElement('div');
  tagEl.className = 'nametag';
  tagEl.style.setProperty('--c', role.color);
  tagEl.innerHTML = '<b>🤖 Rocky</b>';
  tagEl.dataset.ini = '🥊';
  const tagWrap = document.createElement('div');
  tagWrap.appendChild(tagEl);
  const tag = new CSS2DObject(tagWrap);
  tag.position.set(0, ch.headTop + TAG_GAP, 0);
  ch.root.add(tag);
  rooms.ringBot = { ch, tag };
  npcs.push({ ch, phase: 0, pose: () => (fight ? fight.botPose() : 'f_stance'), outfit: () => fight?.outfitOf?.('bot') ?? null });
}
const hitMeshes = members.map((m) => m.ch.hit);

// Bóng giả dưới chân: nhân vật không đổ bóng vào shadow map (để shadow map chỉ vẽ lại khi đồ đạc đổi),
// thay bằng một vệt tối mờ tròn. Cả văn phòng chung 1 InstancedMesh = 1 lệnh vẽ, cập nhật vị trí mỗi khung (rẻ).
const blobTex = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.6)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
})();
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, color: '#000000', transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false });
const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const blobs = new THREE.InstancedMesh(blobGeo, blobMat, members.length);
blobs.frustumCulled = false; // các vệt nằm rải khắp văn phòng, bounding sphere của InstancedMesh không theo kịp khi người đi
blobs.renderOrder = 1; // vẽ sau sàn/thảm (cao tới 0.07) để vệt nằm trên mọi lớp sàn
scene.add(blobs);
const _blobM = new THREE.Matrix4(), _blobS = new THREE.Vector3(), _blobP = new THREE.Vector3(), _blobQ = new THREE.Quaternion();
function updateBlobs() {
  members.forEach((m, i) => {
    const p = m.ch.root.position, k = 1.05 * m.ch.scale * (m.ch.standing ? 1 : 1.15) * (m.dive?.board && m.dive.phase !== 'air' ? 0.5 : 1); // ngồi/nằm: vệt rộng hơn chút; trên cầu/ván hẹp: vệt nhỏ
    _blobM.compose(_blobP.set(p.x, m.swimming ? (m.pondSwim ? -3 : -1.25) : m.dive ? (m.dive.phase === 'air' ? -0.13 : p.y + 0.075) : m.denH != null ? p.y + 0.075 : 0.075, p.z), _blobQ, _blobS.set(k, 1, k)); // đang bơi: vệt bóng dưới đáy hồ; Đảo Đền: dưới chân
    blobs.setMatrixAt(i, _blobM);
  });
  blobs.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// Va chạm & tìm đường: đăng ký mọi vật cản rồi dựng lưới A*.
// ---------------------------------------------------------------------------
await boot.step('merge');
const nav = createNav(WORLD);
{ // Ngoài sàn văn phòng là "ngoài trời": chặn lại (phía sau tường sau).
  const fz0 = layout.floor.z0;
  nav.block(WORLD.x0 - 1, ALL.x1 + 1, ALL.z0 - 1, fz0);
  // Phía tây sàn: chỉ có Vườn Pet (trong dải z của vườn, qua cửa hông); tường tây chặn trừ khe cửa; ngoài dải vườn là ngoài trời.
  { const Gd = layout.garden, fx0 = layout.floor.x0, dw = GARDEN_DOOR_HW;
    nav.block(WORLD.x0 - 1, fx0, fz0, Gd.z0); // phía nam sân (dưới vườn) là Đảo Đền: chỉ chặn quanh khu đền + dải rào trừ khe cổng (src/den/height.js)
    if (WORLD.x0 < Gd.x0) { const F = layout.farm, V = F.v; // khu đền nới sang tây vườn: dải phía tây vườn là ngoài trời, trừ Xóm Giếng Đình (🌾 đợt 1)
      nav.block(WORLD.x0 - 1, V.x0, Gd.z0 - 0.01, V.z1); nav.block(V.x0, Gd.x0, Gd.z1 + 0.2, Gd.z1 + 0.3); // tây làng + mép nam (vách xuống biển mây Đảo Đền)
      let z = Gd.z0; for (const q of [...F.gates].sort((a, b) => a.z - b.z)) { nav.block(Gd.x0 - 0.3, Gd.x0 + 0.05, z, q.z - q.hw); z = q.z + q.hw; }
      nav.block(Gd.x0 - 0.3, Gd.x0 + 0.05, z, Gd.z1); } // hàng hoa tây vườn: chỉ chừa 2 lối qua
    { const D = layout.den; nav.block(WORLD.x0 - 1, D.x0, Gd.z1, WORLD.z1 + 1); nav.block(D.x1, fx0, Gd.z1, WORLD.z1 + 1); nav.block(D.x0, D.x1, D.z1, WORLD.z1 + 1);
      for (const b of DEN.fenceBlocks()) nav.block(...b); nav.addMask(DEN.blocked); } // trong khu: chỉ mặt đảo, cầu treo, bãi chân thang (và thang khi đi phím) đi được
    nav.block(fx0 - 0.3, fx0 + 0.02, fz0, Gd.doorZ - dw); nav.block(fx0 - 0.3, fx0 + 0.02, Gd.doorZ + dw, layout.floor.z1);
    for (const p of Gd.ponds) nav.softBlock(p.x - p.rx - 0.5, p.x + p.rx + 0.5, p.z - p.rz - 0.5, p.z + p.rz + 0.5); /* nới 0,5 m (QA BUG-005: A* lội mũi hồ) */ // hồ vườn: đi bộ / WASD vào được (bơi), A* né trừ khi đích trong hồ
    if (Gd.z1 > layout.floor.z1) nav.block(Gd.x1 - 0.15, fx0 + 0.02, layout.floor.z1, Gd.z1 + 0.3); } // đoạn sân nhô quá mép trước sàn: rào phía đông (garden.js vẽ rào)
  // Bên phải sàn văn phòng chỉ có sân hút thuốc + lối đi, còn lại là ngoài trời.
  const S = layout.smoke, SW = layout.smokeWalk, fx1 = layout.floor.x1;
  const GE = layout.gameExt, Ar = layout.arena, AW = layout.arenaWalk; // Bên phải sàn: sân hút thuốc + lối đi (nửa sau), nửa phải Game Room (nửa trước); còn lại là ngoài trời.
  nav.block(fx1, ALL.x1 + 1, fz0 - 1, S.z0); nav.block(fx1, ALL.x1 + 1, S.z1, GE.z0); nav.block(GE.x1, ALL.x1 + 1, GE.z0, GE.z1);
  nav.block(S.x1, ALL.x1 + 1, S.z0, S.z1); // phía đông sân hút thuốc (ALL rộng tới gian võ đài nên dải này giờ đủ rộng để lọt ra ngoài trời)
  nav.block(fx1, S.x0, S.z0, SW.z0); nav.block(fx1, S.x0, SW.z1, S.z1);
  // Dưới sàn văn phòng chỉ có lối đi kính xuống khu gym; hai bên khối gym là ngoài trời.
  const G = layout.gym, GW = layout.gymWalk, fz1 = layout.floor.z1;
  nav.block(WORLD.x0 - 1, DEN.gate.x - DEN.gate.hw, fz1, G.z0); nav.block(DEN.gate.x + DEN.gate.hw, GW.x0, fz1, G.z0); nav.block(GW.x1, AW.x0, fz1, G.z0); nav.block(AW.x1, ALL.x1 + 1, fz1, G.z0); // chừa lối 2,4 m từ vườn xuống cổng Đảo Đền (góc đông nam rào vườn); lối kính Game Room → Võ đài
  nav.block(layout.den.x1, G.x0, G.z0, WORLD.z1 + 1); nav.block(WORLD.x0 - 1, layout.den.x0, G.z0, WORLD.z1 + 1); nav.block(Ar.x1, ALL.x1 + 1, G.z0, WORLD.z1 + 1); nav.block(G.x0, Ar.x1, ALL.z1, WORLD.z1 + 1); // phía tây gym: dải vườn / đền do khối trên chặn; phía đông: gian Võ đài (vách kính tự chặn, trừ 2 cửa)
  // Hồ bơi: A* né (không bơi tắt qua hồ để tới ghế), trừ khi xuất phát hoặc đích nằm trong hồ.
  const P = layout.pool;
  // Mép dưới không nới: dải bờ giữa hồ và hàng ghế phơi nắng chỉ ~0,5 m, nới 0,2 thì còn 0,3 < một ô lưới 0,4 nên tới được ghế hay không
  // tuỳ lưới rơi vào đâu (đổi bề rộng văn phòng, vd. thêm hàng HR / Marketing, là mất đường tới 8 ghế).
  nav.softBlock(P.x0 - 0.2, P.x1 + 0.2, P.z0 - 0.2, P.z1);
}
// Tìm đường có qua thang cuốn Đảo Đền: A* tới chân làn đúng chiều (lên: làn vàng, xuống: làn xanh), đi theo làn, rồi A* tiếp (src/den/height.js route).
const navPath = (a, b) => ((DEN.near(a.x, a.z) || DEN.near(b.x, b.z)) && DEN.route(a, b, nav.path)) || nav.path(a, b);
scene.updateMatrixWorld(true);
for (const o of solids) { nav.blockObject(o); await boot.slice(0.1); }
// Máy bán nước góc khu hút thuốc (ảnh "đứng đè" máy): máy cao 1,95 m nên người đứng sát cạnh (hở 0,3 m theo bán kính tìm đường) bị máy che nửa thân
// nhìn như xuyên vào máy. Chặn rộng thêm 0,35 m quanh thân máy (trừ mặt trước, chỗ đứng mua nước ở z + 0,95) và kín góc với rào sau / lan can.
if (rooms.vending) { const v = rooms.vending.position; nav.block(v.x - 0.48 - 0.35, layout.smoke.x1, layout.smoke.z0 - 0.1, v.z + 0.38 + 0.12); }
if (rooms.splendorBlock) nav.blockCircle(rooms.splendorBlock.x, rooms.splendorBlock.z, rooms.splendorBlock.r);
if (rooms.snakeBlock) nav.blockCircle(rooms.snakeBlock.x, rooms.snakeBlock.z, rooms.snakeBlock.r);
for (const [x, z, r] of zoneBlocks) nav.blockCircle(x, z, r);
for (const [x0, x1, z0, z1] of [...(rooms.navBlocks || []), ...(rooms.gbBlocks || []), ...KG.blocks]) nav.block(x0, x1, z0, z1); seats.push(...KG.seats); // KG: vách ngăn + sofa / quầy Karaoke (đồ vẽ ở chunk lười), ghế sofa karaoke // chân cầu nhảy + cầu thang (ván trên hồ không chặn)
// Ghế làm việc cũng là vật cản (người đi không xuyên qua ghế / người đang ngồi); chủ ghế vẫn về chỗ được vì A* nối thẳng đoạn cuối.
for (const m of members) if (!m.seat.stand) nav.blockCircle(m.seat.x, m.seat.z + 0.05, 0.3);
nav.finalize();
// Khách: mỗi người một chỗ đứng trống trong Café (cách vật cản ≥ 0,45, cách nhau ≥ 1,6), gần tâm phòng trước; đó là "nhà" (Về chỗ, offline).
{
  const C = rooms.cafe, taken = [];
  const free = [];
  for (let x = C.x0 + 0.8; x <= C.x1 - 0.8; x += 0.4) for (let z = C.z0 + 0.8; z <= C.z1 - 0.8; z += 0.4) if (!nav.hits(x, z, 0.45)) free.push({ x, z, d: Math.hypot(x - C.center.x, z - C.center.z) });
  free.sort((a, b) => a.d - b.d);
  for (const m of members.filter((mm) => mm.def.guest)) {
    const p = free.find((f) => taken.every((t) => Math.hypot(t.x - f.x, t.z - f.z) >= 1.6)) || C.center;
    taken.push(p);
    m.seat.x = p.x; m.seat.z = p.z;
    if (!m.free) m.ch.root.position.set(p.x, 0, p.z);
  }
}
// Văn phòng đã dựng xong: gộp đồ đạc đứng yên (màu, độ nhám, kim loại, phát sáng tô vào đỉnh -> vài mesh cho cả văn phòng).
await boot.slice(0.3);
await batchStaticAsync(scene, (f) => boot.slice(0.3 + f * 0.7));

// Ghế ngồi được: vùng bấm vô hình tại mỗi chỗ ngồi.
const seatHits = seats.flatMap((seat) => {
  // Gối lười dài ~2.2m: vùng bấm phủ cả gối (tâm gối lùi 0.2 về phía đầu so với chỗ hông nằm).
  const geo = seat.lie ? new THREE.BoxGeometry(1.1, 0.8, 2.2) : seat.yoga ? new THREE.BoxGeometry(1.0, 1.2, 1.0) : new THREE.BoxGeometry(0.8, 1.1, 0.8);
  const hit = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(seat.x, 0.55, seat.z);
  if (seat.lie) { hit.rotation.y = seat.rot; hit.position.x -= Math.sin(seat.rot) * 0.2; hit.position.z -= Math.cos(seat.rot) * 0.2; hit.position.y = 0.4; }
  // Lan can: vùng bấm kéo từ chỗ đứng ra quá mặt tựa (bấm vào đoạn lan can là tới tựa).
  if (seat.pose === 'lean') { geo.dispose(); hit.geometry = new THREE.BoxGeometry(1.1, 1.3, 1.0); hit.rotation.y = seat.rot; hit.position.set(seat.x + Math.sin(seat.rot) * 0.4, 0.65, seat.z + Math.cos(seat.rot) * 0.4); }
  hit.userData.seat = seat;
  scene.add(hit);
  if (seat.hitBoxes) return [hit, ...seat.hitBoxes.map((b) => { const box = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), hit.material); box.position.set(b.x, b.y, b.z); box.userData.seat = seat; scene.add(box); return box; })];
  if (seat.pose !== 'box') return [hit];
  // Bao cát: chỗ đứng cách bao 0,8 m về phía mặt người -> thêm một vùng ôm sát thân bao (y 0,9…2,1) để bấm vào bao là vào tập.
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.2, 0.6), hit.material);
  bag.position.set(seat.x + Math.sin(seat.rot) * 0.8, 1.5, seat.z + Math.cos(seat.rot) * 0.8);
  bag.userData.seat = seat;
  scene.add(bag);
  return [hit, bag];
});

// ---------------------------------------------------------------------------
// Cà phê: bấm vào ly -> nhân vật cầm ly lên uống, sau đó làm việc nhanh gấp BOOST_SPEED lần.
// ---------------------------------------------------------------------------
const DRINK_TIME = 2.6, BOOST_TIME = 12, BOOST_SPEED = 2.2;
const mugHits = [];
for (const m of members) {
  const mug = m.mug || (m.def.role === 'em' ? m.ch.handMug : null);
  if (!mug) continue;
  mug.userData.hit.userData.member = m;
  mugHits.push(mug.userData.hit);
}

function showBubble(m, emoji, t, duration = 2.2, isText = false) {
  labelsDirty = true;
  m.nextBubble = Math.max(m.nextBubble, t + duration + 3);
  if (!isText) { // emoji hiện ngay cạnh tên, không bay trên đầu
    m.tagEmoji.textContent = emoji;
    m.tagEl.classList.add('has-emoji');
    m.emojiUntil = t + duration;
    return;
  }
  m.bubble.element.textContent = emoji;
  m.bubble.element.classList.toggle('chat', isText);
  m.bubble.element.classList.add('on');
  m.bubbleUntil = t + duration;
  m.nextBubble = Math.max(m.nextBubble, t + duration + 3);
}

function startDrink(m) {
  if (m.drink) return;
  const t = clock.elapsedTime;
  m.drink = { t0: t };
  showBubble(m, '☕', t, DRINK_TIME);
}

// Lon nước mua ở máy bán nước: cầm tay phải uống giống cà phê (applyDrink) nhưng không tăng tốc làm việc.
// Lon gắn vào cẳng tay nhân vật hiện tại (đổi avatar thì lon cũ đi theo nhân vật cũ, lần sau tạo lại).
function buyCan(m) {
  if (m.drink) return;
  const t = clock.elapsedTime;
  let can = m.ch.can;
  if (!can) {
    can = m.ch.can = createCan(CAN_COLORS[0]);
    can.position.set(0, -0.3, 0.08);
    can.rotation.x = Math.PI / 2;
    m.ch.armR.el.add(can);
  }
  can.children[0].material.color.set(CAN_COLORS[(Math.random() * CAN_COLORS.length) | 0]);
  can.visible = false;
  m.drink = { t0: t, can: true };
  showBubble(m, '🥤', t, DRINK_TIME);
}

// Ghi đè tư thế tay cầm ly + đầu lên animation đang chạy, có hoà trộn vào/ra cho mượt.
function applyDrink(m, t) {
  const k = (t - m.drink.t0) / DRINK_TIME;
  const { head, handMug } = m.ch;
  const can = m.drink.can ? m.ch.can : null;
  const left = !can && m.def.role === 'em'; // EM cầm ly tay trái, người khác (và lon nước) uống bằng tay phải
  const arm = left ? m.ch.armL : m.ch.armR, inward = left ? -0.35 : 0.35;
  if (m.drink.can && (!can || k >= 1)) { m.drink = null; if (can) { can.visible = false; showBubble(m, '😌', t); } return; } // !can: vừa đổi avatar giữa chừng
  if (k >= 1) {
    m.drink = null;
    if (m.mug) m.mug.visible = true;
    handMug.visible = m.ch.mugDefault && !m.ch.outfit; // EM cầm ly lại, trừ khi đang mặc đồ tập
    m.boostUntil = t + BOOST_TIME;
    showBubble(m, '⚡', t);
    return;
  }
  // 0–25%: với tay lấy ly · 25–75%: nhấp từng ngụm · 75–100%: đặt ly xuống.
  const w = THREE.MathUtils.smoothstep(k, 0, 0.25) * (1 - THREE.MathUtils.smoothstep(k, 0.75, 1));
  const holding = k > 0.18 && k < 0.82;
  if (can) {
    can.visible = holding;
    if (holding) m.ch.cig.visible = false; // cùng tay phải với điếu thuốc: cất thuốc lúc cầm lon
  } else {
    if (m.mug) m.mug.visible = !holding;
    handMug.visible = holding || (m.ch.mugDefault && !m.ch.outfit);
  }
  const sip = holding ? Math.sin((k - 0.25) * Math.PI * 6) * 0.07 : 0;
  const L = THREE.MathUtils.lerp;
  arm.sh.rotation.set(L(arm.sh.rotation.x, -0.95 + sip, w), L(arm.sh.rotation.y, 0, w), L(arm.sh.rotation.z, inward, w));
  arm.el.rotation.x = L(arm.el.rotation.x, -2.1, w);
  head.rotation.set(L(head.rotation.x, -0.2 - sip, w), L(head.rotation.y, 0, w), head.rotation.z);
}

// ---------------------------------------------------------------------------
// Hồ sơ trên bàn: mỗi task đang phụ trách (chưa xong) là một tập hồ sơ.
// Zoom gần thì hiện số task trên chồng hồ sơ; ôm từ OVERLOAD task trở lên thì có 🔥 trên đầu.
// ---------------------------------------------------------------------------
// Ngưỡng 🔥: số task đang làm/review (không tính To do). Server có thể đặt qua overloadAt trong team.config.json.
const OVERLOAD = board.settings?.overloadAt ?? 4;
const MAX_STACK = 12; // chồng hồ sơ cao tối đa bấy nhiêu tập, phần còn lại hiện "+n"
const FOLDER_ZOOM = 1.5; // zoom từ mức này trở lên mới hiện con số trên chồng hồ sơ
// Nhãn tên gọn theo mức zoom: xa (< TAG_FAR_ZOOM) chỉ chấm màu + chữ cái đầu, vừa chỉ tên, gần (>= FOLDER_ZOOM) tên + role.
const TAG_FAR_ZOOM = 0.85;
const FOLDER_GAP = 0.032;
const activeTasksOf = (id) => TASKS.filter((t) => t.assignee === id && t.status !== 'done');
const folderMeshes = [], folderTasks = [], folderSlots = [];

for (const m of members) {
  const tasks = activeTasksOf(m.def.id);
  m.active = tasks;
  if (!tasks.length) continue;

  // Bàn làm việc: góc trước bên phải bàn (phía tay phải nhân vật), dễ nhìn từ camera. HoP: bàn trong phòng. Người đứng (PM): bàn tròn nhỏ bên cạnh.
  let parent = m.desk || (m.def.role === 'hop' ? hopDesks[0] : null);
  const base = new THREE.Vector3(-0.58, 0.885, 0.62);
  if (!parent) {
    parent = createSideTable();
    parent.position.set(m.seat.x + 1.1, 0, m.seat.z + 0.3);
    scene.add(parent);
    base.set(0, 0.78, 0);
  }
  const stack = new THREE.Group();
  stack.position.copy(base);
  parent.add(stack);
  const doing = tasks.filter((t) => t.status !== 'todo').length;
  m.doing = doing;
  tasks.slice(0, MAX_STACK).forEach((t, i) => {
    const f = new THREE.Object3D(); // chỉ giữ vị trí; hình vẽ nằm trong InstancedMesh bên dưới
    f.position.y = i * FOLDER_GAP;
    f.rotation.y = (Math.random() - 0.5) * 0.4;
    stack.add(f);
    folderSlots.push(f);
    folderTasks.push(t);
  });

  // Con số trên chồng hồ sơ = số task đang phụ trách. Bấm vào để mở danh sách task của người đó.
  const el = document.createElement('button');
  el.className = 'folder-count';
  el.title = `${m.def.name}: ${tasks.length} task (${doing} đang làm) · bấm để xem`;
  el.textContent = tasks.length;
  el.addEventListener('click', () => selectMember(m));
  const label = new CSS2DObject(el);
  label.position.set(0, 0.16 + Math.min(tasks.length, MAX_STACK) * FOLDER_GAP, 0);
  stack.add(label);

  if (doing >= OVERLOAD) {
    const fire = document.createElement('button');
    fire.className = 'fire';
    fire.title = `${m.def.name} đang làm ${doing} task cùng lúc`;
    fire.innerHTML = `<span>🔥</span><b>${doing}</b>`;
    fire.addEventListener('click', () => selectMember(m));
    // Gắn thẳng vào nhãn tên (chip cạnh tên) thay vì nhãn riêng trên đầu -> không đè lên tên/nhân vật.
    m.tagEl.appendChild(fire);
  }
}
{
  scene.updateMatrixWorld(true);
  const { cover, paper } = createFolderInstances(folderSlots.length);
  folderSlots.forEach((f, i) => {
    cover.setMatrixAt(i, f.matrixWorld);
    paper.setMatrixAt(i, f.matrixWorld);
    cover.setColorAt(i, new THREE.Color(STATUS[folderTasks[i].status].color));
  });
  for (const im of [cover, paper]) { im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); scene.add(im); folderMeshes.push(im); }
  if (cover.instanceColor) cover.instanceColor.needsUpdate = true;
  folderMeshes.cover = cover;
}
// Rê chuột lên tập hồ sơ: sáng tập đó lên (đổi màu riêng instance đó).
function lightFolder(i, on) {
  const { cover } = folderMeshes;
  if (i == null || !cover) return;
  const c = new THREE.Color(STATUS[folderTasks[i].status].color);
  cover.setColorAt(i, on ? c.lerp(new THREE.Color('#ffffff'), 0.35) : c);
  cover.instanceColor.needsUpdate = true;
}

function makeRing(color) {
  const r = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.78, 48),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }),
  );
  r.rotation.x = -Math.PI / 2;
  r.position.y = 0.09; // cao hơn mảng nền nhóm (đỉnh 0,06) để không nhấp nháy
  return r;
}
const selectRing = makeRing('#ffffff');
selectRing.visible = false;
scene.add(selectRing);
const hoverRing = makeRing('#ffffff');
hoverRing.material.opacity = 0.45;
hoverRing.visible = false;
scene.add(hoverRing);

// ---------------------------------------------------------------------------
// Thống kê
// ---------------------------------------------------------------------------
function tasksOf(id) { return TASKS.filter((t) => t.history.some((h) => h.m === id)); }
function collaboratorsOf(id) {
  const count = {};
  for (const t of tasksOf(id)) for (const h of t.history) if (h.m !== id) count[h.m] = (count[h.m] || 0) + 1;
  return Object.entries(count).sort((a, b) => b[1] - a[1]);
}
// "Nguyễn Văn A" -> "VA"; tên một chữ: chữ đầu + chữ hoa kế tiếp ("TrungNH" -> "CN", "MinhThư" -> "BT").
function initials(name) {
  const words = name.split(/[\s@.]+/).filter(Boolean);
  if (words.length > 1) return words.slice(-2).map((w) => w[0].toUpperCase()).join('');
  const w = words[0] || '?';
  return (w[0] + ((w.slice(1).match(/\p{Lu}/u) || [w[1] || ''])[0])).toUpperCase();
}
const avatar = (m, size = '') => `<span class="av ${size}" style="--c:${ROLES[m.role].color}" title="${esc(m.name)} · ${ROLES[m.role].label}">${esc(initials(m.name))}</span>`;
const pill = (st) => `<span class="pill" style="--c:${STATUS[st].color}">${STATUS[st].label}</span>`;
const memberDef = (id) => MEMBERS.find((m) => m.id === id);

// ---------------------------------------------------------------------------
// Trạng thái chọn + dây liên kết
// ---------------------------------------------------------------------------
const state = { task: null, member: null, filter: 'all', hover: null, office: null };
const linkGroup = new THREE.Group();
scene.add(linkGroup);
let links = [];
let taskRings = [];

function setDim(m, dim) {
  for (const mt of m.ch.mats) {
    // Vật liệu vốn trong suốt (râu lún phún) giữ nguyên độ trong khi bỏ làm mờ.
    mt.userData.base ??= { transparent: mt.transparent, opacity: mt.opacity };
    const transparent = dim || mt.userData.base.transparent;
    if (mt.transparent !== transparent) { mt.transparent = transparent; mt.needsUpdate = true; }
    mt.opacity = dim ? Math.min(0.16, mt.userData.base.opacity) : mt.userData.base.opacity;
  }
  m.tagEl.classList.toggle('dim', dim);
}

// Bộ lọc trên thanh trên: văn phòng (HN / SG) hoặc bộ phận (`team:hr`, `team:mkt`); người không khớp thì mờ đi.
const TEAM_BY_KEY = Object.fromEntries(TEAMS.map((t) => [t.key, t]));
const filterHides = (def) => !!state.office && (state.office.startsWith('team:') ? !TEAM_BY_KEY[state.office.slice(5)]?.roles.includes(def.role) : def.office !== state.office);
function clearSelection() {
  state.task = null;
  state.member = null;
  members.forEach((m) => {
    setDim(m, filterHides(m.def));
    m.badge.visible = false;
    m.tagEl.classList.remove('active');
  });
  for (const l of links) { l.mesh.geometry.dispose(); l.mesh.material.dispose(); }
  links = [];
  linkGroup.clear();
  taskRings.forEach((r) => scene.remove(r));
  taskRings = [];
  selectRing.visible = false;
  document.querySelectorAll('.task.selected').forEach((el) => el.classList.remove('selected'));
}

function headPos(m) {
  const p = new THREE.Vector3();
  m.ch.head.getWorldPosition(p);
  p.y += 0.6;
  return p;
}

const particleGeo = new THREE.SphereGeometry(0.11, 12, 10);
function addLink(a, b, step, total) {
  const pa = headPos(a), pb = headPos(b);
  const mid = pa.clone().lerp(pb, 0.5);
  mid.y += 1.4 + pa.distanceTo(pb) * 0.28;
  const curve = new THREE.QuadraticBezierCurve3(pa, mid, pb);
  const color = new THREE.Color().lerpColors(new THREE.Color('#38bdf8'), new THREE.Color('#f472b6'), total > 2 ? (step - 1) / (total - 2) : 0);
  const geo = new THREE.TubeGeometry(curve, 72, 0.05, 8, false);
  geo.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, toneMapped: false }));
  linkGroup.add(mesh);
  const particles = [0, 0.5].map((off) => {
    const p = new THREE.Mesh(particleGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }));
    p.visible = false;
    p.userData.off = off;
    linkGroup.add(p);
    return p;
  });
  links.push({ mesh, curve, particles, count: geo.index.count, delay: (step - 1) * 0.3, t: 0 });
}

function selectTask(task, { focus = true } = {}) {
  clearSelection();
  state.task = task;
  const chain = task.history;
  const involved = new Set(chain.map((h) => h.m));
  members.forEach((m) => setDim(m, !involved.has(m.def.id)));

  const steps = {};
  chain.forEach((h, i) => (steps[h.m] ||= []).push(i + 1));
  for (const [id, nums] of Object.entries(steps)) {
    const m = byId[id];
    m.badge.element.innerHTML = nums.map((n) => `<span>${n}</span>`).join('');
    m.badge.element.style.setProperty('--c', m.role.color);
    m.badge.visible = true;
    m.tagEl.classList.add('active');
    const ring = makeRing(m.role.color);
    ring.position.x = m.ch.root.position.x;
    ring.position.z = m.ch.root.position.z;
    scene.add(ring);
    taskRings.push(ring);
  }
  const edges = [];
  for (let i = 1; i < chain.length; i++) if (chain[i].m !== chain[i - 1].m) edges.push([chain[i - 1].m, chain[i].m]);
  edges.forEach(([a, b], i) => addLink(byId[a], byId[b], i + 1, edges.length + 1));

  document.querySelector(`.task[data-id="${CSS.escape(task.id)}"]`)?.classList.add('selected');
  navTo('task', task.id); renderTaskDetail(task);

  if (focus) {
    const box = new THREE.Box3();
    involved.forEach((id) => box.expandByPoint(byId[id].ch.root.position));
    const pad = 3;
    const area = boundsOf({ x0: box.min.x - pad, x1: box.max.x + pad, z0: box.min.z - pad, z1: box.max.z + pad });
    focusOn(area.center, Math.min(2, fitZoom(area)));
  }
}

function selectMember(m, { focus = true } = {}) {
  clearSelection();
  state.member = m;
  selectRing.material.color.set(m.role.color);
  selectRing.visible = true;
  m.tagEl.classList.add('active');
  navTo('member', m.def.id); renderMemberDetail(m);
  if (focus) focusOn(m.ch.root.position.clone(), 1.9);
}

// ---------------------------------------------------------------------------
// Camera focus animation
// ---------------------------------------------------------------------------
let camAnim = null;
const FIGHT_CAM_HOME = { dx: 0, dz: 0, zm: 1, lift: -0.9, az: 0, el: 0.5 }; // az: góc xoay quanh đài (0 = nhìn từ +z), el: góc nhìn xuống (rad) // hạ tâm nhìn 0,9: đài lên cao khỏi panel mà cú bật cao nhất (~1,6 m) vẫn trong màn
let fightCamState = null; // trạng thái rung camera võ đài (gán khi tạo fight)
// Camera giữ nhân vật của mình ở giữa màn hình: bật khi mình BẮT ĐẦU đi (từ đứng yên, bằng phím hoặc tự đi) và khi bấm nút
// "đi tới chỗ X"; tắt khi người dùng tự kéo/zoom camera hoặc camera được đưa tới chỗ khác (chọn người, task, mở game…).
// Chỉ bật ở lúc bắt đầu đi, nên đang đi mà kéo camera / chọn task thì camera không bị giật về nhân vật.
let camFollow = false;
// Điểm camera cần nhìn để `target` nằm giữa vùng màn hình không bị panel che (ở mức zoom `zoom`).
// `cached`: dùng lại số đo panel trong 300 ms (bám nhân vật gọi mỗi khung, đo DOM liên tục sẽ bắt trình duyệt tính lại layout).
let insetsAt = -1e9, insetsCache = null;
function viewCenter(target, zoom, cached = false) {
  const now = performance.now();
  if (!cached || !insetsCache || now - insetsAt > 300) { insetsCache = panelInsets(); insetsAt = now; }
  const { left, right } = insetsCache;
  if (!stage.clientWidth) return target.clone().setY(0); // khung chưa có kích thước (tab ẩn/thu nhỏ): đừng chia cho 0 ra NaN
  const dir = camera.position.clone().sub(controls.target);
  const screenRight = new THREE.Vector3(dir.z, 0, -dir.x).normalize();
  const worldPerPx = (camera.right - camera.left) / zoom / stage.clientWidth;
  return target.clone().setY(0).addScaledVector(screenRight, (-(left - right) / 2) * worldPerPx);
}
// Đưa camera tới target, canh giữa vào vùng màn hình không bị panel che. `follow`: nút "đi tới chỗ X" — chỉ mượn mức zoom,
// camera kết thúc ở giữa nhân vật đang đi tới đó (xem camFollow).
function focusOn(target, zoom, follow = false) {
  camFollow = follow;
  camAnim = { fromT: controls.target.clone(), toT: viewCenter(target, zoom), fromZ: camera.zoom, toZ: zoom, t: 0 };
}
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
// Đặt camera ngay (không trượt) lên điểm target, zoom cho trước; sau đó bám nhân vật như thường.
function camSnap(target, zoom) {
  camAnim = null; camFollow = true;
  camera.zoom = THREE.MathUtils.clamp(zoom, controls.minZoom, controls.maxZoom); camera.updateProjectionMatrix();
  const d = viewCenter(target, camera.zoom).sub(controls.target).setY(0);
  controls.target.add(d); camera.position.add(d); controls.update();
}
// 🧭 Dịch chuyển nhân vật mình tới (x, z) cho hàng nút khu + Nông Trại: đứng dậy / thôi bơi / bỏ đích đi bộ, báo relay vị trí mới một lần, camera đặt ngay.
function zoneJump(x, z, rot, zoom) {
  if (!me || busyInGame() || walkLocked || me.dive) return false;
  $('#gameMenu').hidden = true;
  leaveSeat(me); me.autoTarget = null; me.denAnchor = null;
  if (me.swimming) { me.swimming = false; swimHit(me.ch, false); }
  me.ch.root.position.set(x, 0, z); me.ch.root.rotation.y = rot;
  sendPosition(true, true);
  camSnap(me.ch.root.position, zoom ?? camera.zoom);
  labelsDirty = true; lastFrame = 0;
  return true;
}

// ---------------------------------------------------------------------------
// UI
// ---------------------------------------------------------------------------
function renderTopbar() {
  // Ô đếm To do / In progress / Done trên thanh trên đã ẩn: không dựng (#stats đã bỏ khỏi index.html); TASKS / STATUS vẫn dùng ở Dự án.
  const label = { sample: 'Dữ liệu mẫu', jira: 'Jira', linear: 'Linear', custom: 'API riêng' }[board.source] || board.source;
  const time = board.fetchedAt ? new Date(board.fetchedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '';
  const src = $('#source');
  src.className = `source ${board.error ? 'err' : board.source === 'sample' ? 'sample' : 'live'}`;
  src.title = board.error
    ? `Không tải được dữ liệu thật: ${board.error}. Đang hiển thị dữ liệu mẫu.`
    : `Cập nhật lúc ${time}${board.syncError ? ` · Lần đồng bộ gần nhất bị lỗi: ${board.syncError}` : ''}`;
  src.innerHTML = `<span class="dot"></span>${esc(board.error ? 'Lỗi kết nối · dữ liệu mẫu' : label)}${time ? ` · ${time}` : ''}`;
}

function renderFilters() {
  const opts = [['all', 'Tất cả'], ...Object.entries(STATUS).map(([k, s]) => [k, s.label])];
  $('#filters').innerHTML = opts.map(([k, l]) => `<button data-f="${k}" class="${state.filter === k ? 'on' : ''}">${l}</button>`).join('');
}

// Cột Tasks chỉ hiện task cấp dự án (team CTO trên Linear) — những task đi qua nhiều người nên dây liên kết mới rõ.
// Task của các team khác vẫn hiện trên bàn (hồ sơ, 🔥) và trong panel từng người. Dữ liệu mẫu (không có CTO-) thì hiện hết.
const LIST_TASKS = TASKS.some((t) => t.id.startsWith('CTO-')) ? TASKS.filter((t) => t.id.startsWith('CTO-')) : TASKS;

function renderTaskList() {
  const list = LIST_TASKS.filter((t) => state.filter === 'all' || t.status === state.filter);
  if (!list.length) { $('#taskList').innerHTML = '<li class="empty muted">Không có task nào.</li>'; return; }
  $('#taskList').innerHTML = list.map((t) => {
    const people = [...new Set(t.history.map((h) => h.m))].map(memberDef).filter(Boolean);
    return `<li class="task ${state.task === t ? 'selected' : ''}" data-id="${esc(t.id)}">
      <div class="row"><span class="tid">${esc(t.id)}</span>${pill(t.status)}<span class="prio" style="--c:${PRIORITY[t.priority].color}" title="Ưu tiên ${PRIORITY[t.priority].label}"></span></div>
      <div class="ttl">${esc(t.title)}</div>
      <div class="row"><div class="avs">${people.slice(0, 7).map((p) => avatar(p, 'sm')).join('')}</div><span class="muted">${t.history.length} bước</span></div>
    </li>`;
  }).join('');
}

function openDetail(html) {
  $('#detailBody').innerHTML = html;
  $('#detail').classList.add('open');
}
function closeDetail() {
  $('#detail').classList.remove('open');
  navStack.length = 0; navCur = null; showBack();
}
// Nút ← Back góc trái panel ("cho thêm nút back thay vì mỗi close", "để bên trái <- Back"
// chỉ nhớ màn trước khi mở task / người từ TRONG panel (navInside); mở từ ngoài (cột task, bấm nhân vật, bộ lọc) thì xoá lịch sử.
// Back / Esc / Alt+← / nút Back chuột quay về màn trước (không đổi camera), ✕ đóng hẳn. Làm mới cùng màn (renderMemberDetail khi đổi hồi chiêu…) không tính.
const navStack = []; let navCur = null, navBack = false, navInside = false;
function showBack() { const b = $('#detail .back'); b.hidden = !navStack.length; $('#detail').classList.toggle('has-back', !!navStack.length); }
function navTo(kind, id) {
  const same = navCur && navCur.kind === kind && navCur.id === id;
  if (!navBack && !same) { if (navInside && navCur && $('#detail').classList.contains('open')) navStack.push(navCur); else navStack.length = 0; }
  if (navStack.length > 20) navStack.shift();
  navCur = { kind, id }; navBack = false; navInside = false; showBack();
}
function navBackGo() {
  const prev = navStack.pop(); if (!prev) return false;
  navBack = true;
  if (prev.kind === 'task') { const t = TASKS.find((x) => x.id === prev.id); if (t) selectTask(t, { focus: false }); else navBack = false; }
  else if (byId[prev.id]) selectMember(byId[prev.id], { focus: false }); else navBack = false;
  showBack(); return true;
}

const personBtn = (p, sub) =>
  `<button class="person" data-member="${p.id}">${avatar(p)}<span><b>${esc(p.name)}</b><i>${esc(sub)}</i></span></button>`;
const taskBtn = (t) =>
  `<button class="taskref" data-task="${esc(t.id)}"><b>${esc(t.id)}</b> ${esc(t.title)} ${pill(t.status)}</button>`;

function renderTaskDetail(t) {
  const owner = memberDef(t.assignee);
  openDetail(`
    <div class="kicker">${esc(t.id)} · Task</div>
    <h2>${esc(t.title)}</h2>
    <div class="row gap">${pill(t.status)}<span class="pill" style="--c:${PRIORITY[t.priority].color}">Ưu tiên ${PRIORITY[t.priority].label}</span></div>
    ${t.desc ? `<p class="desc">${esc(t.desc)}</p>` : ''}
    ${owner ? `<div class="field"><span>Đang phụ trách</span>${personBtn(owner, ROLES[owner.role].label)}</div>` : ''}
    <h3>Hành trình task <span class="muted">— dây nối trên bản đồ</span></h3>
    <ol class="timeline">
      ${t.history.map((h, i) => {
        const m = memberDef(h.m);
        if (!m) return '';
        return `<li style="--c:${ROLES[m.role].color}" data-member="${m.id}">
          <span class="num">${i + 1}</span>
          <div><b>${esc(h.act)}</b><span class="muted">${esc(m.name)} · ${ROLES[m.role].short} · ${esc(h.date)}</span></div>
        </li>`;
      }).join('')}
    </ol>`);
}

function renderMemberDetail(m) {
  const id = m.def.id;
  const ts = tasksOf(id);
  const holding = m.active || [];
  const done = ts.filter((t) => t.status === 'done').length;
  const active = ts.filter((t) => t.status === 'in_progress' || t.status === 'review').length;
  const load = Math.min(100, active * 30 + ts.filter((t) => t.status === 'todo').length * 10);
  const collab = collaboratorsOf(id).slice(0, 5).filter(([cid]) => memberDef(cid));
  const fb = me && m !== me ? fol().button(m) : null; // 👣 Đi theo: trên nút Nhắn; ẩn khi người kia offline / mình đang chơi game / không có relay
  const folBtn = !fb ? '' : fb.on ? `<button class="fol-btn on" data-follow-stop>👣 Đang đi theo · bấm để dừng</button>` : fb.off ? `<button class="fol-btn" disabled>${esc(fb.off)}</button>` : `<button class="fol-btn" data-follow="${esc(m.def.name)}"${fol().locked() ? ' disabled' : ''}>👣 Đi theo ${esc(m.def.name.split(' ').slice(-1)[0])}</button>`;
  const chatBtn = folBtn + (me && m !== me && chat ? `<button class="chat-btn" data-chat-to="${esc(m.def.name)}">💬 Nhắn ${esc(m.def.name.split(' ').slice(-1)[0])}</button>` : '');
  openDetail(`
    <div class="profile">${avatar(m.def, 'lg')}<div><div class="kicker">${m.role.label}${OFFICES[m.def.office] ? ` · 📍 ${OFFICES[m.def.office].label}` : ''}</div><h2>${esc(m.def.name)}</h2></div></div>
    ${me && m !== me ? `<div class="act-row">${actButtons(m)}</div>${canPat(me.def.role, m.def.role) ? '' : `<div class="muted pat-no">Không vuốt má được: ${esc(m.def.name)} là cấp trên 😅</div>`}` : ''}
    ${me && m !== me && session?.me?.isAdmin ? `<button class="reset-btn" data-reset-pw="${esc(m.def.name)}">🔑 Đặt lại mật khẩu cho ${esc(m.def.name)}</button>` : ''}
    ${m.def.self && m !== me && session?.me?.isAdmin ? adminSelfBlock(m.def) : ''}
    <div class="activity" style="--c:${m.role.color}"><span class="pulse"></span>${m.role.activity}</div>
    ${m.role.noTasks || m.def.self ? `${chatBtn}<div class="muted no-linear">Không dùng Linear</div>` : `${chatBtn}${holding.length ? `<div class="field"><span>Hồ sơ trên bàn · ${holding.length} task${(m.doing || 0) >= OVERLOAD ? ` <em class="hot">🔥 ${m.doing} task đang làm</em>` : ''}</span><div class="mini">${holding.map(taskBtn).join('')}</div></div>` : ''}
    <div class="kpis">
      <div><b>${ts.length}</b><span>Task tham gia</span></div>
      <div><b>${active}</b><span>Đang xử lý</span></div>
      <div><b>${done}</b><span>Hoàn thành</span></div>
    </div>
    <div class="field"><span>Workload</span><div class="bar"><i style="width:${load}%;--c:${load > 70 ? '#f87171' : m.role.color}"></i></div></div>
    <h3>Hay làm việc cùng</h3>
    <div class="collab">${collab.map(([cid, n]) => personBtn(memberDef(cid), `${n} task chung`)).join('') || '<span class="muted">Chưa có</span>'}</div>
    <h3>Các task đã tham gia</h3>
    <ul class="mini">${ts.map((t) => `<li>${taskBtn(t)}</li>`).join('')}</ul>`}`);
  // Mục gym gọn (src/gym/card.js của khối A, chunk lười): bấm mở thẻ gym. card() cache 5 phút ở máy.
  if (session?.client) loadGymCard().then((c) => { if (state.member !== m) return; const box = $('#detailBody'), at = box.querySelector('.activity'); box.querySelector('.gymsec')?.remove(); const el = c.gymSection(m.def.name, { avatar: m.avatar }); if (at) at.after(el); else box.appendChild(el); }).catch(() => { /* mạng: bỏ mục gym */ });
}

$('#filters').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  state.filter = b.dataset.f;
  renderFilters();
  renderTaskList();
});
$('#taskList').addEventListener('click', (e) => {
  const li = e.target.closest('.task');
  if (li) selectTask(TASKS.find((t) => t.id === li.dataset.id));
});
$('#sideToggle').addEventListener('click', () => $('.sidebar').classList.toggle('collapsed'));
$('#zProj').addEventListener('click', () => $('.sidebar').classList.remove('collapsed')); // điện thoại dọc cảm ứng: nút ☰ Dự án ẩn, mở từ hàng nút khu (styles.css cuối file)
$('#sideCount').textContent = LIST_TASKS.length;
// Convex vừa đồng bộ xong dữ liệu mới -> mời tải lại (dựng lại cả văn phòng 3D).
addEventListener('board-updated', () => {
  const src = $('#source');
  src.className = 'source fresh';
  src.title = 'Linear vừa đồng bộ dữ liệu mới (không phải bản mới của app) · bấm để tải lại';
  src.innerHTML = '<span class="dot"></span>Linear có dữ liệu mới · Tải lại';
  src.onclick = () => location.reload();
});
$('#detail').addEventListener('change', (e) => {
  const sd = e.target.closest('[data-set-dept]');
  if (sd) adminSetDept(sd.dataset.setDept, sd.value || null, sd);
});
$('#detail').addEventListener('click', (e) => {
  if (e.target.closest('.close')) { clearSelection(); closeDetail(); return; }
  if (e.target.closest('.back')) { navBackGo(); return; }
  const rp = e.target.closest('[data-reset-pw]');
  if (rp) { adminResetPassword(rp.dataset.resetPw); return; }
  const ra = e.target.closest('[data-remove-acc]');
  if (ra) { adminRemoveAccount(ra.dataset.removeAcc); return; }
  const ct = e.target.closest('[data-chat-to]');
  if (ct) { chat?.open(`@${ct.dataset.chatTo} `); return; } // mở ô chat chung, gõ sẵn @tên
  const fo = e.target.closest('[data-follow]');
  if (fo) { const m = members.find((x) => x.def.name === fo.dataset.follow); if (m) { fol().start(m); setTimeout(() => { if (state.member === m) renderMemberDetail(m); }, 3100); } return; } // nút khoá 3 s: vẽ lại khi hết khoá
  if (e.target.closest('[data-follow-stop]')) { fol().stop('esc'); return; }
  const act = e.target.closest('[data-act]');
  if (act) { actRequest(act.dataset.act, state.member); return; }
  const tr = e.target.closest('[data-task]');
  if (tr) { navInside = true; selectTask(TASKS.find((t) => t.id === tr.dataset.task)); return; }
  const mr = e.target.closest('[data-member]');
  if (mr) {
    // Trong timeline của task: chỉ đưa camera tới người đó, giữ nguyên dây liên kết.
    if (state.task && mr.tagName === 'LI') focusOn(byId[mr.dataset.member].ch.root.position, 1.9);
    else { navInside = true; selectMember(byId[mr.dataset.member]); }
  }
});
// Alt+← và nút Back của chuột (button 3) cũng quay lại khi panel còn màn trước (không pushState).
addEventListener('keydown', (e) => { if (e.altKey && e.key === 'ArrowLeft' && $('#detail').classList.contains('open') && navBackGo()) e.preventDefault(); });
addEventListener('mouseup', (e) => { if (e.button === 3 && $('#detail').classList.contains('open') && navBackGo()) e.preventDefault(); });
function renderOffices() {
  const used = Object.keys(OFFICES).filter((k) => MEMBERS.some((m) => m.office === k));
  const depts = DECOR_TEAMS.filter((k) => ZONES[k]); // bộ phận không dùng Linear đang có người: lọc riêng (HR, Marketing)
  const count = (k) => MEMBERS.filter((m) => (k.startsWith('team:') ? TEAM_BY_KEY[k.slice(5)].roles.includes(m.role) : m.office === k)).length;
  $('#offices').hidden = true; // (ui-v2/08): bỏ hẳn nhóm tab Tất cả · Hà Nội · Sài Gòn · HR · Marketing
  return; // (bộ lọc theo văn phòng / bộ phận giữ code bên dưới, không dùng)
  $('#offices').innerHTML = [[null, 'Tất cả'], ...used.map((k) => [k, OFFICES[k].label]), ...depts.map((k) => [`team:${k}`, k === 'hr' ? 'HR' : TEAM_BY_KEY[k].label])]
    .map(([k, l]) => `<button data-o="${k ?? ''}" class="${state.office === k ? 'on' : ''}">${l}${k ? ` <b>${count(k)}</b>` : ''}</button>`).join('');
}
$('#offices').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  state.office = b.dataset.o || null;
  renderOffices();
  clearSelection();
  closeDetail();
});
$('#toggleNames').addEventListener('click', (e) => {
  document.body.classList.toggle('hide-names');
  e.currentTarget.classList.toggle('on');
});
$('#resetView').addEventListener('click', () => resetView());
// Zoom giữ nguyên tâm nhìn hiện tại (dùng cho nút +/− và phím tắt).
function zoomBy(factor) {
  const t = controls.target.clone();
  const toZ = THREE.MathUtils.clamp((camAnim?.toZ ?? camera.zoom) * factor, controls.minZoom, controls.maxZoom);
  camAnim = { fromT: t, toT: t.clone(), fromZ: camera.zoom, toZ, t: 0 };
}
function resetView() {
  clearSelection();
  closeDetail();
  focusOn(CENTER, fitZoom());
}
$('#zoomIn').addEventListener('click', () => zoomBy(1.4));
$('#zoomOut').addEventListener('click', () => zoomBy(1 / 1.4));
$('#zoomFit').addEventListener('click', resetView);
$('#goCafe').addEventListener('click', () => { clearSelection(); closeDetail(); focusOn(rooms.cafe.center, fitZoom(rooms.cafe) * 0.9); });
$('#goGame').addEventListener('click', () => { clearSelection(); closeDetail(); focusOn(rooms.game.center, fitZoom(rooms.game) * 0.9); });

// ---------------------------------------------------------------------------
// Nhạc chill: bấm máy hát đĩa (hoặc nút trên đầu máy) để bật/tắt.
// ---------------------------------------------------------------------------
const lofi = createLofi();
const XM_MUSIC_FROM = '11-14', XM_MUSIC_TO = '12-31'; // mùa nhạc nền Noel = XM_SEASON (pet-worker/src/shop.js); scripts/check-xm-nhac.mjs kiểm khớp
// 🎄 Mùa Noel theo ngày VN (cùng nguồn ngày với xmSeason() / xmPhase(): đồng hồ máy, QA local ?xmnow=YYYY-MM-DD; không import xm-time.js vì kéo shop.js vào JS tải ngay).
const XM_ON = (() => { const q = /^(localhost|127\.)/.test(location.hostname) && new URLSearchParams(location.search).get('xmnow'), t = q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? Date.parse(`${q}T09:00:00+07:00`) : Date.now(), md = new Date(t + 7 * 3600e3).toISOString().slice(5, 10);
  return md >= XM_MUSIC_FROM && md <= XM_MUSIC_TO; })();
// Chủ đề giao diện Noel (J): chỉ gắn thuộc tính, mọi màu / nhũ / tuyết nằm trong styles.css [data-season="noel"]. Máy yếu (≤ 4 lõi / ≤ 4 GB) hoặc ?xmlite: bỏ tuyết.
const xmTheme = (on) => { const h = document.documentElement; if (on) h.dataset.season = 'noel'; else delete h.dataset.season; }; // công tắc 🎄 trong chunk noel-office.js gọi lại
if (XM_ON && (() => { try { return localStorage.getItem('xm-deco-off') !== '1'; } catch { return true; } })()) { const h = document.documentElement; h.dataset.season = 'noel'; if ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 || /[?&]xmlite\b/.test(location.search)) h.dataset.seasonLite = '1'; }
// Máy hát: nút phát/dừng + danh sách bài để chọn (nhạc tự sinh, mỗi người nghe trên máy mình).
const musicWrap = document.createElement('div');
musicWrap.className = 'music-wrap';
musicWrap.innerHTML = '<button class="music-btn"></button><button class="music-more" title="Chọn bài">▾</button><div class="music-menu" hidden></div>';
const musicBtn = musicWrap.querySelector('.music-btn');
const musicMenu = musicWrap.querySelector('.music-menu');
let musicLabel = null; // nhãn CSS2D trên máy hát (tạo ở dưới)
const renderMusicBtn = () => {
  if (musicLabel) musicLabel.visible = lofi.playing; // bỏ nhãn "▶ Nhạc chill" nổi trên máy hát; chỉ hiện nút khi đang phát (bật bằng cách bấm thân máy)
  musicBtn.innerHTML = lofi.playing ? `❚❚ ${lofi.track.name}` : '';
  musicBtn.classList.toggle('on', lofi.playing);
  musicMenu.innerHTML = lofi.tracks.map((t) => `<button data-track="${t.id}" class="${lofi.playing && lofi.track.id === t.id ? 'on' : ''}"><b>${t.name}</b><span>${t.mood}</span></button>`).join('')
    + `<button data-track="" ${lofi.playing ? '' : 'disabled'}>⏹ Dừng</button>`;
};
renderMusicBtn();
lofi.onStop = renderMusicBtn; // nhạc game bật thì máy hát tự dừng: vẽ lại nút
const toggleMusic = () => { lofi.toggle(); renderMusicBtn(); };
musicBtn.addEventListener('click', toggleMusic);
musicWrap.querySelector('.music-more').addEventListener('click', () => { musicMenu.hidden = !musicMenu.hidden; });
musicMenu.addEventListener('click', (e) => {
  const b = e.target.closest('[data-track]');
  if (!b) return;
  if (b.dataset.track) lofi.play(b.dataset.track); else lofi.stop();
  renderMusicBtn();
  musicMenu.hidden = true;
});
musicLabel = new CSS2DObject(musicWrap); musicLabel.visible = lofi.playing;
musicLabel.position.set(0, 1.45, 0);
rooms.player.add(musicLabel);
rooms.player.userData.hit.userData.action = toggleMusic;
// Máy bán nước (khu hút thuốc): vùng bấm phủ cả máy; đã đăng nhập thì bấm vào là đi tới trước máy mua một lon (gán action ở phần session).
const vendHit = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.95, 0.85), new THREE.MeshBasicMaterial({ visible: false }));
vendHit.position.set(rooms.vending.position.x, 0.975, rooms.vending.position.z);
scene.add(vendHit);
const actionHits = [rooms.player.userData.hit, rooms.news.userData.hit, rooms.booth.userData.hit, ...rooms.photoWall.userData.frames.map((f) => f.plane), vendHit];
// Bảng "🥊 VÕ ĐÀI: cách chơi" trong gian Võ đài (06/11): bấm mở sảnh Võ đài như bấm vào đài (chưa nạp Võ đài thì đi tới cửa đài như nút 🥊).
rooms.ringBoardHit.userData.title = '🥊 Võ đài: cách chơi · bấm để vào sảnh';
rooms.ringBoardHit.userData.action = () => { if (busyInGame()) return; if (fight?.lobby) fight.lobby(); else $('#meRing')?.click(); };
actionHits.push(rooms.ringBoardHit);
// Bảng hướng dẫn Game Room (chỗ Góc Vinh Danh cũ, 06/11): rê chuột viền vàng sáng lên; bấm mở cửa sổ 🏆 Xếp hạng (src/xephang.js) ở mục Rắn (dòng đầu thư mục 🎮 Game).
{ const u = rooms.fameBoard.userData;
  u.hit.userData.title = '🎮 Game Room có gì · bấm xem 🏆 Xếp hạng';
  u.hit.userData.hover = (on) => { u.frameM.emissiveIntensity = on ? 3.2 : 1.6; lastFrame = 0; };
  u.hit.userData.action = () => { if (!busyInGame()) import('./xephang.js').then((t) => t.openRank('snake2048')).catch(() => {}); };
  actionHits.push(u.hit); }

// Nốt nhạc bay lên từ máy hát khi đang phát.
const notes = [];
// Bụi chân khi chạy: đốm tròn mờ sau gót, to dần, bốc lên rồi tan trong DUST_LIFE giây. Một bộ DUST_N đốm dùng xoay vòng cho mọi người.
const DUST_N = 16, DUST_LIFE = 0.5, dustGeo = new THREE.SphereGeometry(1, 6, 4), dust = [];
let dustNext = 0;
for (let i = 0; i < DUST_N; i++) {
  const mesh = new THREE.Mesh(dustGeo, new THREE.MeshBasicMaterial({ color: '#d8d0c4', transparent: true, opacity: 0, depthWrite: false }));
  mesh.visible = false;
  scene.add(mesh);
  dust.push({ mesh, t0: 0 });
}
function spawnDust(root, t) {
  const d = dust[dustNext++ % DUST_N], a = root.rotation.y;
  d.t0 = t;
  d.mesh.position.set(root.position.x - Math.sin(a) * 0.18 + (Math.random() - 0.5) * 0.2, root.position.y + 0.05, root.position.z - Math.cos(a) * 0.18 + (Math.random() - 0.5) * 0.2);
  d.y0 = d.mesh.position.y;
  d.mesh.visible = true;
}
function updateDust(t) {
  for (const d of dust) {
    if (!d.mesh.visible) continue;
    const k = (t - d.t0) / DUST_LIFE;
    if (k >= 1 || k < 0) { d.mesh.visible = false; continue; }
    const r = 0.06 + k * 0.16;
    d.mesh.scale.set(r, r * 0.6, r);
    d.mesh.position.y = d.y0 + k * 0.12;
    d.mesh.material.opacity = 0.45 * (1 - k);
  }
}

let nextNote = 0;
function spawnNote(t) {
  labelsDirty = true;
  const wrap = document.createElement('div');
  wrap.innerHTML = `<span class="note" style="--c:${pick(['#f472b6', '#facc15', '#22d3ee', '#a78bfa'])}">${pick(['♪', '♫', '♬', '♩'])}</span>`;
  const obj = new CSS2DObject(wrap);
  obj.position.set((Math.random() - 0.5) * 0.8, 1.0, (Math.random() - 0.5) * 0.6);
  rooms.player.add(obj);
  notes.push({ obj, until: t + 3 });
}
controls.addEventListener('start', () => { camAnim = null; camFollow = false; camTouched = true; }); // người dùng tự điều khiển thì huỷ animation camera, thôi bám nhân vật

addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && followCtl?.on) { followCtl.stop('esc'); return; } // 👣 Esc: thôi đi theo (lần Esc sau mới đóng bảng)
  if (e.key === 'Escape') { if (!($('#detail').classList.contains('open') && navBackGo())) { clearSelection(); closeDetail(); } } // Esc: panel còn màn trước thì quay lại, không thì đóng
  else if (e.metaKey || e.ctrlKey || e.altKey || fight?.game.active) return; // đang đấu võ đài: 0 / + / − không đổi camera // Cmd/Ctrl + 0 / − / + là zoom trình duyệt, không zoom cảnh theo
  else if (e.key === '+' || e.key === '=') zoomBy(1.4);
  else if (e.key === '-' || e.key === '_') zoomBy(1 / 1.4);
  else if (e.key === '0') resetView();
});

// ---------------------------------------------------------------------------
// Picking
// ---------------------------------------------------------------------------
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
// Tia từ đúng vị trí chuột của sự kiện, với ma trận camera MỚI NHẤT (tick có thể vừa dời / zoom camera, vd. camera đang bay tới Game Room,
// mà chưa vẽ khung): không dựa vào lần rê chuột (hoverPick) trước đó.
function rayAt(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  raycaster.setFromCamera(ndc, camera);
}
function memberAt(e) {
  rayAt(e);
  const hit = raycaster.intersectObjects(hitMeshes, false)[0];
  return hit ? hit.object.userData.member : null;
}
function actionAt() {
  // userData.prio: vùng bấm nhỏ nằm trong vùng to hơn (đống phân trong ô chuồng Vườn Pet) được chọn trước, dù ở xa hơn theo tia.
  const hits = raycaster.intersectObjects(actionHits, false).filter((h) => h.object.visible), hit = hits.find((h) => h.object.userData.prio && h.object.visible) || hits[0];
  if (!hit || !hit.object.userData.action) return null;
  const fn = hit.object.userData.action;
  fn.obj = hit.object;
  fn.title = typeof hit.object.userData.title === 'function' ? hit.object.userData.title(hit) : hit.object.userData.title;
  fn.hit = hit; // vùng bấm InstancedMesh (đống phân Vườn Pet): action đọc instanceId
  return fn;
}
function seatAt() {
  const hit = raycaster.intersectObjects(seatHits, false)[0];
  return hit ? hit.object.userData.seat : null;
}
function mugAt() {
  const hit = raycaster.intersectObjects(mugHits, false)[0];
  return hit ? hit.object.userData.member : null;
}
// Tập hồ sơ nhỏ và thường nằm "sau" vùng click của nhân vật, nên được ưu tiên kiểm tra trước.
function folderAt() {
  const hit = raycaster.intersectObjects(folderMeshes, false)[0];
  return hit ? folderTasks[hit.instanceId] : null;
}
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let downAt = null, downAction = null;
// Bấm vật bấm được (actionHits): tự raycast ngay lúc nhấn (không cần rê chuột trước), nhớ lại để lúc nhả vẫn nhận nếu camera vừa trôi
// giữa hai lần (đuôi animation bay camera), bấm Góc Vinh Danh lần đầu ngay sau khi camera bay tới Game Room không mở.
renderer.domElement.addEventListener('pointerdown', (e) => { downAt = e.button === 0 ? { x: e.clientX, y: e.clientY } : null; downAction = null; if (downAt) { rayAt(e); downAction = actionAt(); } });
renderer.domElement.addEventListener('pointerup', (e) => {
  // Chỉ chuột trái, nhấn-nhả tại chỗ mới là "click" (chuột phải/giữa dùng để dời/zoom camera).
  const was = downAt; downAt = null;
  if (e.button !== 0 || !was || Math.hypot(e.clientX - was.x, e.clientY - was.y) > 5) return;
  if (garden?.modal) return; // màn Đồng hành của Vườn Pet đang mở: chuột dành cho pet (src/pet/companion.js)
  const m = memberAt(e);
  const action = actionAt() || downAction; downAction = null;
  const drinker = mugAt();
  const task = folderAt();
  const seat = !m && !task && !drinker && !action ? seatAt() : null;
  if (seat && me) goSit(seat);
  else if (action) action();
  else if (drinker) startDrink(drinker);
  else if (task) selectTask(task);
  else if (m && m === me && me.sitting?.pose === 'lean') nextLeanStyle(); // đang đứng lan can: bấm vào mình = đổi dáng
  else if (m && snowGate?.pick(m)) { /* ⛄ đang bật ném tuyết: bấm vào người đang chơi = ngắm người đó */ }
  else if (m) selectMember(m, { focus: false });
  else {
    clearSelection();
    closeDetail();
    // Bấm vào sàn: nhân vật của mình tự đi tới đó (tìm đường qua cửa, vòng qua đồ đạc).
    const p = new THREE.Vector3();
    const dp = DEN.pick(raycaster.ray); if (dp) p.copy(dp); // bấm trên mặt đảo / cầu / thang (cao hơn sàn)
    if (me && !walkLocked && (dp || raycaster.ray.intersectPlane(groundPlane, p)) && !nav.hits(p.x, p.z, 0.3)) {
      me.autoTarget = { x: p.x, z: p.z, run: e.shiftKey }; // giữ Shift lúc bấm: chạy cả quãng
      showClickMarker(p);
    }
  }
});
// Dấu chấm ở chỗ vừa bấm để đi tới.
const clickMarker = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.4, 32), new THREE.MeshBasicMaterial({ color: '#4ade80', transparent: true, opacity: 0.9, depthWrite: false }));
clickMarker.rotation.x = -Math.PI / 2;
clickMarker.visible = false;
scene.add(clickMarker);
let markerUntil = 0;
function showClickMarker(p) { clickMarker.position.set(p.x, (p.y || 0) + 0.08, p.z); clickMarker.visible = true; markerUntil = performance.now() + 900; }
// Double-click: phóng to vào điểm được bấm (vào nhân vật thì chọn luôn người đó).
renderer.domElement.addEventListener('dblclick', (e) => {
  if (garden?.modal) return;
  const m = memberAt(e);
  if (m) { selectMember(m); return; }
  const p = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(groundPlane, p)) {
    camFollow = false;
    camAnim = { fromT: controls.target.clone(), toT: p, fromZ: camera.zoom, toZ: Math.min(controls.maxZoom, camera.zoom * 1.8), t: 0 };
  }
});
let hoverFolder = null, moveEv = null, movePending = false, lastTitle = '', lastCursor = '';
// Rê chuột chỉ ghi nhận toạ độ; việc "bắn tia" chọn vật gom lại làm đúng 1 lần/khung hình (chuột 1000 Hz không còn bắn 1000 lần/giây).
// Đang kéo (giữ nút để dời camera) thì bỏ qua hẳn, và xoá trạng thái hover cho khỏi giật.
renderer.domElement.addEventListener('pointermove', (e) => {
  moveEv = e;
  if (!movePending) { movePending = true; requestAnimationFrame(hoverPick); }
});
renderer.domElement.addEventListener('pointerleave', () => { moveEv = null; setHover(null, null, false); });
function setHover(m, folder, nudge = true) {
  if (state.hover !== m) {
    if (state.hover && state.hover !== actFor) state.hover.tagEl.classList.remove('hover'); // nhãn đang có icon tương tác giữ .hover tới khi icon ẩn
    state.hover = m;
    m?.tagEl.classList.add('hover');
    showActBar(m);
    if (nudge) lastFrame = 0; // vẽ ngay khung kế để vòng sáng hiện tức thì, không chờ nhịp 20 fps
  }
  if (hoverFolder !== folder) {
    lightFolder(hoverFolder, false);
    lightFolder(folder, true);
    hoverFolder = folder;
    if (nudge) lastFrame = 0;
  }
}
// Rê chuột lên người khác: một nút icon nhỏ ngay bên phải nhãn tên; bấm icon mới sổ xuống vuốt má / ôm / hôn lén.
// Icon là phần tử con của chính nhãn tên (đặt tuyệt đối sát mép phải), nên luôn bám theo nhãn khi nhãn đổi bề ngang
// (emoji, 🔥, mic), nhích lên tránh người khác, hay di chuyển. Trong lúc icon còn hiện, nhãn giữ trạng thái `.hover`
// (rộng, rõ) dù chuột đã rời thân người để đưa lên icon. Rời chuột thì chờ một chút mới ẩn.
const actBarEl = document.createElement('div');
actBarEl.className = 'act-bar';
let actFor = null, actHide = 0;
function actButtons(m) {
  const pat = canPat(me.def.role, m.def.role), pw = patCooldownLeft(), kw = kissCooldownLeft();
  const name = esc(m.def.name.split(' ').slice(-1)[0]);
  return `<button data-act="pat" ${!pat || pw ? 'disabled' : ''} title="${pat ? `Vuốt má ${name}` : `${name} là cấp trên 😅`}">🖐️ ${pw ? `${pw}s` : 'Vuốt má'}</button>`
    + `<button data-act="hug" ${hugWait ? 'disabled' : ''} title="Mời ${name} ôm một cái">🤗 Ôm</button>`
    + `<button data-act="kiss" ${kw ? 'disabled' : ''} title="Hôn lén ${name}">💋 ${kw ? `${kw}s` : 'Hôn lén'}</button>`;
}
function showActBar(m) {
  clearTimeout(actHide);
  if (!m || !me || m === me) { if (actFor) actHide = setTimeout(() => showActBar.hide(), 450); return; }
  if (actFor === m) return;
  showActBar.hide();
  actFor = m;
  m.tagEl.classList.add('hover');
  actBarEl.classList.remove('open');
  actBarEl.innerHTML = `<button class="act-toggle" title="Tương tác với ${esc(m.def.name)}">💞</button><div class="act-menu" hidden></div>`;
  m.tagEl.appendChild(actBarEl);
  labelsDirty = true;
}
showActBar.hide = () => {
  clearTimeout(actHide);
  actBarEl.remove();
  actBarEl.classList.remove('open');
  if (actFor && state.hover !== actFor) actFor.tagEl.classList.remove('hover');
  actFor = null;
  labelsDirty = true;
};
actBarEl.addEventListener('pointerenter', () => clearTimeout(actHide));
actBarEl.addEventListener('pointerleave', () => { actHide = setTimeout(() => showActBar.hide(), 300); });
actBarEl.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); }); // không lấy focus (Space/Enter sau đó không bấm lại nút)
actBarEl.addEventListener('click', (e) => {
  const menu = actBarEl.querySelector('.act-menu');
  e.stopPropagation();
  if (e.target.closest('.act-toggle') && actFor && menu) {
    // Mở thì vẽ lại nút theo cooldown / lời mời đang chờ ở thời điểm bấm.
    if (menu.hidden) menu.innerHTML = actButtons(actFor);
    menu.hidden = !menu.hidden;
    actBarEl.classList.toggle('open', !menu.hidden);
    return;
  }
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled || !actFor) return;
  actRequest(b.dataset.act, actFor);
  showActBar.hide();
});
let hoverHit = null, hoverKey = '';
function hoverPick() {
  movePending = false;
  const e = moveEv;
  if (!e) return;
  if (e.buttons) { setHover(null, null); setCursor('', ''); return; }
  let m = memberAt(e);
  const drinker = mugAt();
  const task = drinker ? null : folderAt();
  if (task || drinker) m = null;
  // Rê chuột lên tập hồ sơ: sáng tập đó lên.
  const folder = task ? raycaster.intersectObjects(folderMeshes, false)[0].instanceId : null;
  setHover(m, folder);
  const action = actionAt();
  const hov = action?.obj || null, hk = hov ? `${hov.uuid}:${action.hit?.instanceId ?? ''}` : ''; // userData.hover(on, hit): vùng bấm tự sáng khi rê chuột (đống phân Vườn Pet, theo từng instance)
  if (hk !== hoverKey) { hoverHit?.userData.hover?.(false, null); hoverHit = hov; hoverKey = hk; hov?.userData.hover?.(true, action.hit); }
  const seat = me && !m && !task && !drinker && !action ? seatAt() : null;
  setCursor(
    seat && seatTaken(seat) ? 'not-allowed' : action?.obj?.userData.cursor || (m || task || drinker || action || seat ? 'pointer' : ''),
    action ? (action.title ?? (lofi.playing ? 'Tắt nhạc' : 'Bật nhạc chill ♪')) : m && m === me && me.sitting?.pose === 'lean' && !task && !drinker ? 'Đổi dáng đứng' : drinker ? `Mời ${drinker.def.name} uống cà phê ☕` : task ? `${task.id} · ${task.title}` : seat ? (seatTaken(seat) ? `${seat.name} đang có người` : seat.pose === 'lean' && me.sitting && Math.hypot(me.sitting.x - seat.x, me.sitting.z - seat.z) < 0.05 ? 'Đổi dáng đứng' : `${seat.lie ? 'Nằm' : seat.pose === 'lean' ? 'Tựa' : 'Ngồi'} ${seat.name}`) : '',
  );
}
// Chỉ ghi vào DOM khi giá trị đổi (gán style.cursor / title mỗi lần rê đều buộc trình duyệt tính lại style).
function setCursor(cursor, title) {
  if (cursor !== lastCursor) renderer.domElement.style.cursor = lastCursor = cursor;
  if (title !== lastTitle) renderer.domElement.title = lastTitle = title;
}

// ---------------------------------------------------------------------------
// Loop
// ---------------------------------------------------------------------------
function updateWalker(m, dt) {
  const w = m.walk;
  if (state.task || state.member === m) return false;
  if (w.pause > 0) { w.pause -= dt; return false; }
  const [tx, tz] = w.pts[w.i];
  const pos = m.ch.root.position;
  const dx = tx - pos.x, dz = tz - pos.z, d = Math.hypot(dx, dz);
  if (d < 0.08) {
    w.i = (w.i + 1) % w.pts.length;
    w.pause = 1.5 + Math.random() * 2.5;
    return false;
  }
  const step = Math.min(d, 1.3 * dt);
  pos.x += (dx / d) * step;
  pos.z += (dz / d) * step;
  const target = Math.atan2(dx, dz);
  let diff = target - m.ch.root.rotation.y;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  m.ch.root.rotation.y += diff * Math.min(1, dt * 6);
  return true;
}

const inBounds = (p, b) => !!b && p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1;
const SWIM_Y = -1.05, POND_SWIM_Y = -0.9, SWIM_SPEED = 0.55; // POND_SWIM_Y: hồ Vườn Pet, mặt nước y 0,02 (bể gym −0,12)
// Người bơi: gốc nhân vật hạ xuống để thân nổi ngang mặt nước; bơi chậm hơn đi
// Vùng click khi bơi: trụ 2,3 m hạ theo gốc sẽ phủ mặt nước quanh người (nhìn nghiêng lan sang làn bên và ra mép bờ), bấm làn bên /
// bờ lại trúng chính mình nên không bơi đi được. Đang bơi chỉ giữ phần nhô trên mặt nước (y thế giới ~ −0,15…0,55).
function swimHit(ch, on) { ch.hit.scale.y = on ? 0.3 : 1; ch.hit.position.y = on ? 1.25 : 1.15; }
// Đồ tập theo môn (world.js setOutfit): suy từ tư thế (ghế tập / đang bơi / nhảy cầu) nên máy người khác cũng thấy, không gửi gì thêm.
// Banh yoga chỉ tính trong khu gym (banh cạnh bàn HoP thì vẫn mặc đồ thường).
const OUTFIT_OF = { run: 'cardio', cycle: 'cardio', row: 'cardio', lift: 'lift', box: 'box', yogamat: 'yoga', dive: 'swim', squat: 'lift', cable: 'lift', legpress: 'lift', legext: 'lift' };
const outfitOf = (m) => (m.swimming || m.dive ? 'swim' : !m.sitting ? null : OUTFIT_OF[m.sitting.pose] ?? (m.sitting.tilt ? 'sun' : m.sitting.yoga && inBounds(m.ch.root.position, layout.gym) ? 'yoga' : null)); // tilt = nằm ghế phơi nắng -> đồ tắm nắng
const clock = new THREE.Clock();
let lastFrame = 0, frameNo = 0, shadowDirty = false;
// Mất rồi khôi phục WebGL context: shadow map trên GPU bị xoá -> vẽ lại.
renderer.domElement.addEventListener('webglcontextrestored', () => { shadowDirty = true; });
const BACKGROUND_FPS = 12, REST_FPS = 15, REST_AFTER_MS = 20_000;
// Minigame đang chơi (rắn, đua xe; không gồm Splendor là bảng HTML) cập nhật + vẽ canvas theo nhịp
// riêng tới GAME_FPS, không chờ khung 3D. Trong lúc đó cảnh 3D (sau panel game) chỉ vẽ PLAYING_3D_FPS để nhường máy cho game.
const GAME_FPS = 60, PLAYING_3D_FPS = 15;
// Game che kín màn hình (Rắn Công Sở: lớp .s48-root nền đục phủ cả cửa sổ): cảnh 3D phía sau không ai thấy — chỉ chạy logic văn phòng (vị trí, mạng, ghế bàn rắn, bảng) 4 lần/giây
// và KHÔNG vẽ 3D / nhãn. Trước đây cảnh 3D vẫn vẽ 15 lần/giây sau màn game: máy yếu mỗi lần 30–80 ms, chiếm luồng chính nên game giật (đo 27/10, "Mượt"). Logic chạy với dt kẹp 0,1 nên văn phòng chậm lại khi bị che (không ai thấy).
const COVERED_3D_FPS = 4;
let fastGame = null, fastAt = 0;
const fastArgs = new Map(), fastOut = new Map(); // game -> tham số update (near, watching) tính ở khung 3D gần nhất / kết quả lần gần nhất
// Cập nhật một game trong khung 3D; game đang chạy nhịp nhanh thì chỉ ghi lại tham số (đã cập nhật ở đầu tick).
function updateGame(g, dt, ...args) {
  if (!g) return undefined;
  fastArgs.set(g, args);
  return g === fastGame ? fastOut.get(g) : g.update(dt, ...args);
}
// Lần tương tác gần nhất (chuột/phím): lâu không đụng tới thì hạ fps để máy mát (nhân vật vẫn gõ phím, chỉ chậm hơn).
// Bắt ở pha capture để phím gõ trong ô chat / customizer (có stopPropagation) vẫn được tính.
let lastInput = performance.now();
for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart']) window.addEventListener(ev, () => { lastInput = performance.now(); }, { passive: true, capture: true });
// Đang thao tác camera (giữ chuột kéo, cuộn zoom, camera còn trôi/bay/bám nhân vật đang đi): vẽ INTERACT_FPS cho mượt,
// thả tay INTERACT_HOLD_MS thì về lại nhịp tiết kiệm. Rê chuột không tính (hover tự vẽ ngay khung kế qua lastFrame = 0).
const INTERACT_FPS = 60, INTERACT_HOLD_MS = 500;
let dragging = false, lastInteract = -Infinity, camMovingUntil = 0;
renderer.domElement.addEventListener('pointerdown', () => { dragging = true; lastInteract = performance.now(); });
addEventListener('pointerup', () => { if (dragging) { dragging = false; lastInteract = performance.now(); } });
// Lỡ mất pointerup (Cmd+Tab khi đang giữ chuột…): thả cờ khi mất focus hoặc chuột đi mà không còn giữ nút.
addEventListener('pointercancel', () => { dragging = false; });
addEventListener('blur', () => { dragging = false; });
addEventListener('pointermove', (e) => { if (dragging && !e.buttons) dragging = false; }, { passive: true });
renderer.domElement.addEventListener('wheel', () => { lastInteract = performance.now(); }, { passive: true });
// Quán tính camera (OrbitControls trừ dần theo từng lần update) tính theo thời gian: hệ số 0,12 mỗi khung ở 20 fps cũ,
// quy ra mỗi giây, nên trôi bao lâu không phụ thuộc đang vẽ 20 hay 60 fps.
const DAMPING_20FPS = 0.12;
// Võ đài vẽ INTERACT_FPS; máy không giữ nổi (khung vẽ thưa hơn ~48/giây, hoặc mỗi khung tốn > FIGHT_SLOW_CPU_MS CPU) thì
// hạ FIGHT_LOW_FPS cho tới khi rời đài: 30 đều tay dễ chịu hơn 40–50 giật cục, mô phỏng trận theo bước con nên vẫn đúng tốc độ.
// Xét theo từng cửa sổ FIGHT_PROBE_MS (bỏ FIGHT_WARMUP_MS đầu trận lúc dựng HUD / biên dịch shader), lấy trung vị
// để một khung giật lẻ (cảnh phim K.O., GC) không làm hạ nhầm; cửa sổ phải có ≥ FIGHT_MIN_SAMPLES khung. Mỗi lần vào đài thì thử lại 60.
const FIGHT_LOW_FPS = 30, FIGHT_PROBE_MS = 2000, FIGHT_WARMUP_MS = 1000, FIGHT_SLOW_GAP_MS = 1000 / 48, FIGHT_SLOW_CPU_MS = 10, FIGHT_PAUSE_MS = 250, FIGHT_MIN_SAMPLES = 8;
const fightPerf = { on: false, low: false, since: 0, prev: 0, gaps: [], cpu: [] };
const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
function watchFightPerf(now, cpuMs) {
  const on = !!fight?.game.active;
  if (on !== fightPerf.on) { fightPerf.on = on; fightPerf.low = false; fightPerf.since = now + FIGHT_WARMUP_MS; fightPerf.prev = 0; fightPerf.gaps.length = fightPerf.cpu.length = 0; }
  if (!on || fightPerf.low || now < fightPerf.since) { fightPerf.prev = now; return; }
  const gap = now - fightPerf.prev;
  fightPerf.prev = now;
  // Khựng quá FIGHT_PAUSE_MS (tab ẩn, kéo cửa sổ…) không phải do cảnh nặng: mở cửa sổ đo mới. Máy chỉ 5–10 khung/giây vẫn được tính.
  if (gap > FIGHT_PAUSE_MS) { fightPerf.since = now; fightPerf.gaps.length = fightPerf.cpu.length = 0; return; }
  fightPerf.gaps.push(gap); fightPerf.cpu.push(cpuMs);
  if (now - fightPerf.since < FIGHT_PROBE_MS || fightPerf.gaps.length < FIGHT_MIN_SAMPLES) return;
  if (median(fightPerf.gaps) > FIGHT_SLOW_GAP_MS || median(fightPerf.cpu) > FIGHT_SLOW_CPU_MS) fightPerf.low = true;
  fightPerf.since = now; fightPerf.gaps.length = fightPerf.cpu.length = 0;
}
// Bóng đổ: shadow map chỉ chứa đồ đứng yên (nhân vật, ly không đổ bóng; nhân vật
// dùng bóng giả), nên chỉ vẽ lại vài giây đầu (đồ đạc dựng xong, kể cả phần thêm muộn) và khi có gì đặt shadowDirty.
// Trước đây vẽ lại ở ~70% số khung (~370 lệnh vẽ mỗi lần).
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
// Nhãn HTML (tên, số hồ sơ…): chỉ cập nhật khi camera đổi, có người đang đi/bị tát, hoặc có nhãn vừa đổi (labelsDirty);
// còn lại mỗi 4 khung. Camera đổi tự so sánh (OrbitControls 0.160 phát 'change' mọi khung với camera ortho nên không dùng được).
const camLast = { m: new THREE.Matrix4(), zoom: 0, w: 0, h: 0 };
const cameraChanged = () => {
  const changed = camLast.zoom !== camera.zoom || camLast.w !== camera.right || camLast.h !== camera.top || !camLast.m.equals(camera.matrixWorld);
  if (changed) { camLast.m.copy(camera.matrixWorld); camLast.zoom = camera.zoom; camLast.w = camera.right; camLast.h = camera.top; }
  return changed;
};
// Camera còn chuyển động thấy được (quán tính trừ dần không bao giờ về đúng 0, nên so có ngưỡng): giữ nhịp vẽ cao.
const camPrev = { m: new THREE.Matrix4(), zoom: 0 };
const cameraMoved = () => {
  const a = camera.matrixWorld.elements, b = camPrev.m.elements;
  let moved = Math.abs(camera.zoom - camPrev.zoom) > 1e-4 * camera.zoom;
  for (let i = 0; i < 16 && !moved; i++) moved = Math.abs(a[i] - b[i]) > 1e-3;
  camPrev.m.copy(camera.matrixWorld); camPrev.zoom = camera.zoom;
  return moved;
};
// Bàn Rắn (4 lần/giây): đèn viền 8 ghế + 6 vòng chỗ đứng theo MÀU RẮN của người đứng / ngồi đó — màu suy từ tên (hueOfName) nên máy nào cũng thấy đúng, kể cả máy chưa mở game;
// ghế trống xám. Và "tự mời ngồi": người đang đứng ở chỗ đứng (trong game) mà có ghế trống thì người đứng lâu nhất nhận ghế gần nhất, đang chơi vẫn tiếp tục không gián đoạn.
let snakeSeatAt = 0;
const snakeStandSince = new Map(); // tên → giờ (clock) bắt đầu đứng ở chỗ đứng bàn Rắn, theo quan sát của máy mình
// Tên người ngồi / đứng ở mép bàn Rắn, ngay trước chỗ của họ, màu rắn của họ (M3). Nhãn CSS2D tạo một lần cho mỗi chỗ (8 ghế + 6 chỗ đứng).
const snakeEdgeTags = [];
function snakeEdgeName(i, st, who, close) {
  let tag = snakeEdgeTags[i];
  if (!tag) {
    const el = document.createElement('div'); el.className = 'snake-edge';
    tag = snakeEdgeTags[i] = { el, obj: new CSS2DObject(el), name: '' };
    const T = rooms.snakeTable.position, a = Math.atan2(st.x - T.x, st.z - T.z), r = SNAKE_TABLE.r * 0.86;
    tag.obj.position.set(Math.sin(a) * r, 0.86, Math.cos(a) * r); rooms.snakeTable.add(tag.obj);
  }
  const name = who && close ? who.def.name : '';
  tag.obj.visible = !!name;
  if (name !== tag.name) { tag.name = name; tag.el.textContent = name; if (name) tag.el.style.color = `hsl(${hueOfName(name)},85%,70%)`; }
}
function syncSnakeSeats(t) {
  if (!rooms.snakeTable || t - snakeSeatAt < 0.25) return;
  snakeSeatAt = t;
  const U = rooms.snakeTable.userData, at = (m, st) => (m.sitting && Math.hypot(m.sitting.x - st.x, m.sitting.z - st.z) < 0.1) || (m.remote?.chair && Math.hypot(m.remote.x - st.x, m.remote.z - st.z) < 0.1);
  const paint = (mat, who, on = 1.5) => { const c = who ? `hsl(${hueOfName(who.def.name)},78%,58%)` : '#475569'; mat.color.set(c); if (mat.emissive) { mat.emissive.set(c); mat.emissiveIntensity = who ? on : 0.25; } else mat.opacity = who ? 0.95 : 0.55; };
  const close = !!me && Math.hypot(me.ch.root.position.x - rooms.snakeTable.position.x, me.ch.root.position.z - rooms.snakeTable.position.z) < 9; // tên ở mép bàn chỉ hiện khi mình ở gần (khỏi rối màn hình)
  rooms.snakeSeats.forEach((st, i) => { const who = members.find((m) => at(m, st)); paint(U.rims[i], who); snakeEdgeName(i, st, who, close); });
  const standing = new Set();
  rooms.snakeStands.forEach((st, i) => { const who = members.find((m) => at(m, st)); paint(U.standRims[i], who); snakeEdgeName(SNAKE_TABLE.seats + i, st, who, close); if (who) { standing.add(who.def.name); if (!snakeStandSince.has(who.def.name)) snakeStandSince.set(who.def.name, t); } });
  for (const n of [...snakeStandSince.keys()]) if (!standing.has(n)) snakeStandSince.delete(n);
  // tự mời ngồi
  if (me && snake2048?.game.active && me.sitting?.pose === 'snakestand' && standing.has(me.def.name)) {
    const p = me.ch.root.position, free = rooms.snakeSeats.filter((st) => !seatTaken(st)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    if (free.length) {
      const first = [...snakeStandSince].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1))[0];
      if (first && first[0] === me.def.name) { sitOn(me, free[0]); sendPosition(true, true); showBubble(me, 'Có ghế trống, mời bạn ngồi 🪑', clock.elapsedTime, 2.5, true); }
    }
  }
}
// Bàn Rắn Công Sở không còn biển bay "Top tuần" / "🏆 Trận này" (đã duyệt): top tuần nằm ở Góc Vinh Danh (src/vinhdanh.js)
// người đi ngang không còn nạp src/snake2048/live.js, không gửi `watch` relay.
let snakeRelayLocal = null;
const snakeRelay = () => session.relay || (session.local ? (snakeRelayLocal ||= createLocalSnakeRelay(session.me.name)) : null); // bản local: một kênh BroadcastChannel dùng chung cho các máy cùng trình duyệt
function tick(now = 0) {
  requestAnimationFrame(tick);
  if (boot.booting()) return; // màn tải đang phủ: chưa vẽ cảnh (tránh giật), cuối file mới dựng khung đầu rồi cho vào
  if (document.body.classList.contains('route-on')) return; // đang ở trang Phòng thay đồ (#/thay-do, src/door.js): văn phòng ngừng vẽ
  // Game đang chơi: chạy mỗi khung màn hình tới ~100 Hz (màn 120/144 Hz thì cách một khung, 60–72 lần/giây).
  const next = [moto, snake2048, racer, ...arcadeGames].find((g) => g?.game.active) || null;
  if (next !== fastGame) { fastGame = next; fastAt = now; }
  if (fastGame && now - fastAt >= 1000 / GAME_FPS - 7) {
    const gdt = Math.min((now - fastAt) / 1000, 0.1);
    fastAt = now;
    fastOut.set(fastGame, fastGame.update(gdt, ...(fastArgs.get(fastGame) || [true, true])));
  }
  // Giới hạn số khung hình 3D để máy mát hơn (eco 20 fps); tab ẩn thì trình duyệt tự dừng rAF.
  // Cửa sổ vẫn hiện nhưng đang dùng app khác (mất focus) -> chỉ cần 12 fps cho nhân vật vẫn cử động.
  // Đang chơi game: không hạ theo mất focus / nghỉ; game canvas chạy nhịp riêng ở trên nên cảnh 3D chỉ cần PLAYING_3D_FPS
  // (trừ lúc camera đang lia tới chỗ chơi, để lia vẫn mượt).
  const playing = games().some((g) => g.game.active);
  const idle = !document.hasFocus() && !playing;
  const resting = !playing && now - lastInput > REST_AFTER_MS && !me?.autoTarget && !keys.size && !me?.dive && !me?.denRide; // denRide: đang được thang cuốn Đảo Đền chở (vị trí phải theo kịp đồng hồ)
  // Cửa sổ mất focus (đang dùng app khác) thì thôi nhịp cao, trừ khi đang giữ chuột kéo.
  const interacting = dragging || !!swimCam || (document.hasFocus() && (now - lastInteract < INTERACT_HOLD_MS || now < camMovingUntil || !!camAnim || (!!me && (keys.size > 0 || !!me.autoTarget || !!me.denRide))));
  const covered = !!snake2048?.game.active;
  const fps = covered ? COVERED_3D_FPS : fight?.game.active ? (fightPerf.low ? FIGHT_LOW_FPS : INTERACT_FPS) : fastGame && !camAnim ? Math.min(perf().fps, PLAYING_3D_FPS) : interacting ? INTERACT_FPS : idle ? Math.min(perf().fps, BACKGROUND_FPS) : resting ? Math.min(perf().fps, REST_FPS) : perf().fps;
  // Nhịp cao thì nới ngưỡng như game (−7 ms): màn 75/90/100 Hz vẽ mọi khung, 120 Hz cách một, 144 Hz ra 72.
  if (now - lastFrame < 1000 / fps - (fps >= INTERACT_FPS ? 7 : 2)) return;
  lastFrame = now;
  frameNo++;
  const frameStart = performance.now();
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;

  let anyWalking = false;
  if (zoneRides.length) tickRides(zoneRides, (st) => members.some((m) => m.sitting && Math.abs(m.sitting.x - st.x) < 0.05 && Math.abs(m.sitting.z - st.z) < 0.05), t, dt); // vịt thú nhún: nhún khi có người ngồi
  for (const m of members) {
    let walking = false;
    const duelMs = fight?.game.active ? (fight.duelMembers?.() ?? [fight.duelOpp?.()]).filter(Boolean) : []; // đấu người / xem trận trên võ đài: fight.js đặt vị trí / tư thế của những người này
    if (m === me) walking = mePassive ? (me.remote ? updateRemote(me, dt) : false) : updateMe(dt); // tab khác cùng tài khoản đang điều khiển: chỉ đi theo tin relay
    else if (duelMs.includes(m)) walking = false;
    else if (fight && (m.aside = fight.asideOf?.(m.def.name) ?? -1) >= 0) walking = standAside(m, m.aside, dt); // đang ở phòng võ đài khác: đứng cạnh đài
    else if (m.remote) walking = updateRemote(m, dt);
    else if (m.walk && !m.gesture) walking = updateWalker(m, dt); // đang ôm / bị hôn thì đứng lại
    anyWalking ||= walking || !!m.dive || !!m.denAnchor; // neo trên phiến thang: nhãn tên chạy theo // đang leo cầu / nhảy: nhãn tên chạy theo
    const boosted = m.boostUntil > t;
    const speed = boosted ? BOOST_SPEED : 1;
    m.animT += dt * speed;
    // Hồ bơi: đứng trong lòng hồ (không ngồi) -> hạ người xuống mặt nước và bơi. Nhận theo vị trí nên máy người khác cũng thấy.
    const inPond = !m.sitting && !m.dive && !!layout.garden.pondAt(m.ch.root.position.x, m.ch.root.position.z); // hồ Vườn Pet: nước ngang mặt cỏ
    const inPool = inPond || (!m.sitting && !m.dive && inBounds(m.ch.root.position, rooms.pool)); // đang bay trên hồ (nhảy cầu) chưa tính là bơi
    m.pondSwim = inPond;
    if (inPool !== !!m.swimming) {
      m.swimming = inPool;
      swimHit(m.ch, inPool);
      if (inPool) { m.ch.headTop = 1.45; placeLabels(m); } // nhãn tên ngay trên mặt nước (gốc nhân vật đã hạ xuống SWIM_Y)
      else { setStanding(m.ch, true); placeLabels(m); } // lên bờ: dựng người lại (pose bơi xoay hông), nhãn về độ cao đứng
    }
    // Giữ đúng độ cao: đẩy người / trượt / knock có thể ghi y=0 vào vị trí khi đang bơi.
    const fighting = ((m === me && !fight?.spectating?.()) || duelMs.includes(m)) && fight?.game.active; // võ đài: fight.js tự đặt vị trí/độ cao (nhảy), cả đối thủ khi đấu người; khán giả thì không phải mình
    const inRing = !m.sitting && !m.dive && inBounds(m.ch.root.position, rooms.ring); // đứng trên đài (máy người khác thấy mình đấu)
    // ☁️ Đảo Đền: độ cao theo vị trí (mặt đảo / cầu treo / phiến thang), máy nào cũng tự tính từ x, z nên người khác thấy đúng độ cao, 0 tin mới; đổi độ cao lerp 0,08 s
    const dOn = !fighting && !m.dive && DEN.near(m.ch.root.position.x, m.ch.root.position.z) ? DEN.denOn(m.ch.root.position.x, m.ch.root.position.z) : null;
    if (dOn) { m.denH = m.denH == null ? dOn.y : m.denH + (dOn.y - m.denH) * Math.min(1, dt / 0.08); } else m.denH = null; if (m !== me) m.denRide = !!m.denAnchor; // người khác neo trên phiến (denRemote): đứng yên, không dáng đi
    const wantY = fighting ? m.ch.root.position.y : m.denH != null ? m.denH : m.swimming ? (m.pondSwim ? POND_SWIM_Y : SWIM_Y) : m.sitting?.pose === 'run' ? 0.16 : m.sitting?.pose === 'dive' ? 0.55 : inRing ? RING_H : KG.y(m.ch.root.position.x, m.ch.root.position.z) || layout.garden.bridgeY(m.ch.root.position.x, m.ch.root.position.z); // KG.y: sân khấu / catwalk 0,45, khoang VIP 0,3
    const rideY = m.sitting && zoneRides.length ? wantY + rideLift(zoneRides, m.sitting.x, m.sitting.z) : wantY; // ngồi vịt thú nhún: nhún theo thân vịt
    if (!m.dive && m.ch.root.position.y !== rideY) m.ch.root.position.y = rideY;
    if (m.dive) applyDive(m, t);
    setOutfit(m.ch, (fighting && (m === me ? fight.outfitOf?.('me') : fight.outfitOfM?.(m) ?? fight.outfitOf?.('opp'))) || outfitOf(m)); // võ đài: võ phục theo môn đang chọn
    // Đứng trong khu hút thuốc (không ngồi): cầm điếu thuốc, rít rồi phả khói. Nhận theo vị trí nên máy người khác cũng thấy.
    const inSmoke = m.free && inBounds(m.ch.root.position, rooms.smoke);
    const smoking = inSmoke && (!m.sitting || !(m.sitting.lie || m.sitting.yoga)); // đứng hoặc ngồi ghế băng đều phì phèo
    if (m.ch.cig.visible !== smoking) m.ch.cig.visible = smoking;
    if (smoking) {
      if (!m.puffs) { m.puffs = createSmokePuffs(); m.ch.head.add(m.puffs); }
      m.puffs.visible = !walking;
      if (!walking) animatePuffs(m.puffs, m.animT);
    } else if (m.puffs?.visible) m.puffs.visible = false;
    const poseKey = m.actPose && m.actPoseUntil > t && !walking ? m.actPose : fighting ? (m === me ? fight.mePose() : fight.poseOfM?.(m) ?? fight.oppPose()) : m.dive ? divePose(m.dive) : m.sitting ? (m.sitting.lie ? 'lie' : m.sitting.yoga ? 'yoga' : m.sitting.pose === 'snakestand' || m.sitting.pose === 'squat' ? 'walker' : m.sitting.pose === 'cable' ? 'relax' : m.sitting.pose ? m.sitting.pose : smoking ? 'coolsit' : 'relax') : m.swimming ? 'swim' : m.free ? (smoking && !walking ? 'smoke' : 'walker') : ANIM_ROLE[m.def.role] ?? m.def.role;
    // Dáng chạy (0..1, hoà mượt): mình theo hệ số tốc độ, người khác theo tốc độ đo được; bơi thì không.
    if (m !== me) { const v = remoteMotionSpeed(m); m.remoteRun = v > RUN_ANIM_ON || (m.remoteRun && v >= RUN_ANIM_OFF); }
    const runWant = !walking || m.swimming || fighting ? 0 : m === me ? THREE.MathUtils.clamp(((me.speedMul ?? 1) - 1) / (RUN_MULT - 1), 0, 1) : m.remote && m.remoteRun ? 1 : 0;
    m.runK = m.dive ? 0 : (m.runK ?? 0) + (runWant - (m.runK ?? 0)) * Math.min(1, dt * 8); // leo cầu nhảy: dáng đi thường ngay
    if (m.runK > 0.6 && walking && !(m.dustAt > t)) { m.dustAt = t + 0.25; spawnDust(m.ch.root, t); } // bụi chân, tối đa 4 đốm/giây
    if (gym && m === me) gym.anim(m, dt); // đang làm nhiệm vụ gym: hoạt ảnh theo phím (chỉ máy mình)
    animateCharacter(m.ch, poseKey, m.animT, (walking && !m.denRide) || m.dive?.phase === 'climb' || m.dive?.phase === 'walk', boosted, m.runK); // denRide: đứng yên trên thang cuốn (được chở, không bước)
    if (kara && !walking) kara.pose(m, t); // 🎤 hát cầm mic / 💃 nhảy / vẫy que sáng trên sofa (chunk src/karaoke/room.js, chỉ trong phòng)
    if (gym && m.sitting?.pose) gym.pose(m, m.sitting.pose); // tư thế squat / cable của chunk gym
    else if (gym && m === me && m.swimming) gym.pose(m, 'swim'); // quest bơi dãy phím: quay đầu ở tường, diễn MISS (chỉ máy mình)
    else if (gym && m.swimming && m.remoteAct) gym.remotePose?.(m); // người khác đang bơi quest: kiểu bơi + sự kiện từ `act`
    // Tựa lan can: mỗi lần cúi đầu thở dài thì hiện 😮‍💨 cạnh tên (theo nhịp tư thế, máy nào cũng tự hiện); không đè emoji đang hiện.
    const sighing = poseKey === 'lean' && m.ch.sighing;
    if (sighing && !m.sighing && !m.drink && !(m.emojiUntil > t)) showBubble(m, '😮‍💨', t, 2.5);
    m.sighing = sighing;
    if (m.drink) applyDrink(m, t);
    if (m.gesture) applyGesture(m, t);
    if (m.screenTex) m.screenTex.offset.y -= dt * 0.04 * speed;
    if (m.boostBadge.visible !== boosted) { m.boostBadge.visible = boosted; labelsDirty = true; }

    if (m.bubbleUntil && t > m.bubbleUntil) { m.bubble.element.classList.remove('on'); m.bubbleUntil = 0; }
    if (m.emojiUntil && t > m.emojiUntil) { m.tagEl.classList.remove('has-emoji'); m.tagEmoji.textContent = ''; m.emojiUntil = 0; }
  }

  { const f = rooms.news.userData.fresh; if (f.visible) f.material.emissiveIntensity = 0.65 + 0.25 * Math.sin(t * 4.19); } // tờ MỚI trên bảng tin nhấp 1,5 s (0,4 → 0,9, thiết kế vòng 2)
  // Photobooth: viền bóng Hollywood chạy xen kẽ, đèn flash thỉnh thoảng nháy (nháy mạnh khi có người chụp, xem flashBooth).
  {
    const fx = rooms.boothFx, on = Math.floor(t * 2.5) % 2;
    if (fx.bulbOn !== on) { fx.bulbOn = on; fx.bulbs.userData.mats[0].color.set(on ? '#fffbeb' : '#b45309'); fx.bulbs.userData.mats[1].color.set(on ? '#b45309' : '#fffbeb'); }
    if (t > fx.next) { fx.until = t + 0.12; fx.next = t + 5 + Math.random() * 6; }
    const flashing = t < fx.until;
    if (fx.flashing !== flashing) {
      fx.flashing = flashing;
      for (const s of fx.strobes) { s.userData.glow.color.set(flashing ? '#ffffff' : '#fff7e0'); s.userData.burst.visible = flashing; }
      for (const f of rooms.booth.userData.flashes) f.material.color.set(flashing ? '#ffffff' : '#fef3c7');
    }
  }

  for (const n of npcs) { if (n.outfit) setOutfit(n.ch, n.outfit()); animateCharacter(n.ch, n.pose ? n.pose() : 'relax', t + n.phase, false, false); }

  // Phòng giải trí
  if (lofi.playing) {
    rooms.player.userData.disc.rotation.y -= dt * 3.5;
    if (t > nextNote) { spawnNote(t); nextNote = t + 0.6 + Math.random() * 0.5; }
  }
  updateDust(t);
  kara?.tick(t, dt);
  for (let i = notes.length - 1; i >= 0; i--) {
    if (t > notes[i].until) { rooms.player.remove(notes[i].obj); notes[i].obj.element.remove(); notes.splice(i, 1); }
  }
  if (t - (rooms.lastDraw || 0) > 1 / 8) { rooms.lastDraw = t; for (const sc of rooms.screens) sc.draw(t); } // màn hình game room vẽ 8 lần/giây
  // Chỉ bàn/máy GẦN NHẤT mới nhận Space, để đang đi ngang bàn khác không vào nhầm.
  if (fightLoader && me && me.ch.root.position.distanceTo(rooms.ringAnchor.position) < FIGHT_LOAD_M) { const load = fightLoader; fightLoader = null; load(); } // nạp trước khi tới đài
  const spots = [[splendor, rooms.splendor], ...arcadeGames.map((ag, i) => [ag, rooms.arcades[i].machine]), [racer, rooms.sofa], [fight, rooms.ringAnchor]];
  let nearest = null;
  if (me) for (const [g, obj] of spots) {
    if (!g) continue;
    // So theo tỉ lệ khoảng cách / tầm vào của từng bàn (bàn Splendor rộng hơn máy arcade), để đứng ở ghế Splendor không vào nhầm bàn kế bên.
    const d = me.ch.root.position.distanceTo(obj.position) / g.JOIN_RANGE;
    if (d < 1 && (!nearest || d < nearest.d)) nearest = { g, d };
  }
  // Đứng trong tầm xem thì mới theo dõi dữ liệu chạy liên tục của bàn (splendor:get, võ đài), xa hơn chỉ thấy nhãn tóm tắt.
  const watching = (g, obj) => !!me && !!g && me.ch.root.position.distanceTo(obj.position) < g.WATCH_RANGE; // g null: game chưa nạp (võ đài nạp khi cần)
  splendor?.update(dt, nearest?.g === splendor, watching(splendor, rooms.splendor));
  arcadeGames.forEach((ag) => updateGame(ag, dt, nearest?.g === ag));
  updateGame(racer, dt, nearest?.g === racer);
  syncSnakeSeats(t);
  updateGame(fight, dt, nearest?.g === fight, watching(fight, rooms.ringAnchor));
  bip?.update(dt); // 🦇 Píp
  xmOffice?.update(dt); // 🎄 Noel văn phòng (chunk mùa src/season/noel-office.js): tuyết = 1 uniform, đèn nháy 10 lần / giây
  snowGate?.update(dt, t); // ⛄ Ném Tuyết (chunk mùa src/season/snow.js)
  xmDuo?.update(dt); // 💞 Đồ đôi Noel (chunk src/season/xm-doi.js, 2 lần / giây, 0 relay / 0 Convex)
  khuTick(t, me?.ch.root.position, DEN, khuPost); khuGuide?.update(t); // ✨ khu mới: inside() mỗi 0,5 s, POST /visit ≤ 1 / khu / ngày
  denGate?.update(t); den?.update(dt, t); // ⛩ cổng góc vườn + ☁️ Đảo Đền (chunk lười src/den/index.js)
  if (aha?.update(dt)) labelsDirty = true; // 💡 Aha trợ lý (chunk src/aha/): nhãn tên / bong bóng chạy theo robot khi đang bay
  if (garden) garden.update(dt, t);
  else if (!gardenLoading && me && (farm || Math.min(gardenDist(me.ch.root.position.x, me.ch.root.position.z), gardenDist(controls.target.x, controls.target.z)) < GARDEN_LOAD_M)) loadGarden(); // đang ở Nông Trại thì nạp luôn vườn (một khu liền, thấy hàng hoa + chuồng)
  if (farm) farm.update(dt, t); // 🌾 Nông Trại (chunk src/farm/index.js)
  else if (!farmLoading && me && Math.min(farmDist(me.ch.root.position.x, me.ch.root.position.z), farmDist(controls.target.x, controls.target.z)) < (garden ? FARM_LOAD_GARDEN_M : FARM_LOAD_M)) loadFarm(); // đứng trong vườn (đã nạp) là thấy ruộng
  updateBlobs();

  if (clickMarker.visible) {
    const left = markerUntil - performance.now();
    clickMarker.material.opacity = Math.max(0, left / 900);
    clickMarker.scale.setScalar(1 + (1 - Math.max(0, left / 900)) * 0.8);
    if (left <= 0) clickMarker.visible = false;
  }
  const zoomedIn = camera.zoom >= FOLDER_ZOOM;
  if (zoomedIn !== document.body.classList.contains('zoomed-in')) document.body.classList.toggle('zoomed-in', zoomedIn);
  const far = camera.zoom < TAG_FAR_ZOOM;
  if (far !== document.body.classList.contains('tags-far')) { document.body.classList.toggle('tags-far', far); labelsDirty = true; for (const m of members) m.tagW = null; }

  const pulse = 1 + Math.sin(t * 4) * 0.06;
  if (state.member) {
    selectRing.position.set(state.member.ch.root.position.x, 0.09, state.member.ch.root.position.z);
    selectRing.scale.setScalar(pulse);
  }
  taskRings.forEach((r) => r.scale.setScalar(pulse));
  if (state.hover && state.hover !== state.member) {
    hoverRing.visible = true;
    hoverRing.position.set(state.hover.ch.root.position.x, 0.09, state.hover.ch.root.position.z);
  } else hoverRing.visible = false;

  for (const l of links) {
    l.t += dt;
    const p = THREE.MathUtils.clamp((l.t - l.delay) / 0.7, 0, 1);
    l.mesh.geometry.setDrawRange(0, Math.floor((l.count * ease(p)) / 3) * 3);
    l.particles.forEach((pt) => {
      pt.visible = p >= 1;
      if (pt.visible) pt.position.copy(l.curve.getPoint((t * 0.45 + pt.userData.off) % 1));
    });
  }

  // Bám nhân vật: đang có animation (vd. nút "tới Gym" vừa zoom) thì cho nó kết thúc ngay trên nhân vật;
  // không thì trượt dần về giữa (tắt dần theo hàm mũ, ~0,2 s), bù luôn phần lệch lúc bắt đầu đi.
  if (camFollow && me && !garden?.modal) {
    const want = viewCenter(me.ch.root.position, camAnim ? camAnim.toZ : camera.zoom, true);
    if (camAnim) camAnim.toT.copy(want);
    else {
      const d = want.sub(controls.target).setY(0);
      if (d.lengthSq() > 1e-6) { d.multiplyScalar(1 - Math.exp(-dt * 5)); controls.target.add(d); camera.position.add(d); }
    }
  }
  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt / 0.8);
    const e = ease(camAnim.t);
    const offset = camera.position.clone().sub(controls.target);
    controls.target.lerpVectors(camAnim.fromT, camAnim.toT, e);
    camera.position.copy(controls.target).add(offset);
    camera.zoom = THREE.MathUtils.lerp(camAnim.fromZ, camAnim.toZ, e);
    camera.updateProjectionMatrix();
    if (camAnim.t >= 1) camAnim = null;
  }

  controls.dampingFactor = 1 - Math.pow(1 - DAMPING_20FPS, dt * 20);
  controls.update();
  // Võ đài: khoá camera nhìn ngang đài mỗi khung (đà xoay/kéo còn sót, phím 0/+/−, Tìm tôi, resize… không làm lệch), rồi rung khi trúng đòn.
  if (fight?.game.active) {
    const fc = fightCamState, c = rooms.ringAnchor.position, D = 132; // mặc định nhìn từ phía +z (ngoài vách kính dưới), hơi từ trên xuống (el 0,5)
    camAnim = null;
    // Cảnh chiêu Nộ: fight.js gọi cam.focus(u, zoom, lift)
    // để zoom sát người ra chiêu; chuyển mượt (hằng số thời gian ~0,14 s).
    // Cảnh phim K.O. (fight.js gọi cam.shot): thêm góc xoay az, góc nhìn el, tốc độ chuyển `rate` (Infinity = cắt cảnh) và `clip` (bỏ vật che trước tâm nhìn).
    // Khung thường: thấy ~17 m theo ngang (đài 8,4 m ở giữa, còn khoảng quanh đài), chiều dọc ít nhất 10 m (màn rất rộng thì lùi ra). Độ cao tâm nhìn tính theo màn:
    // đầu người ở hàng sau (cao 2,25 m, lùi 2,4 m) nằm ngay dưới HUD (~190 px), nên mép trước đài xuống sát đáy màn, không lộ khoảng trống bên dưới.
    const baseZoom = Math.min(controls.maxZoom, (camera.right - camera.left) / 17, (camera.top - camera.bottom) / 10);
    const viewH = (camera.top - camera.bottom) / baseZoom, hudFrac = Math.min(0.3, 190 / Math.max(300, innerHeight));
    if (!fc.panelFrac || frameNo % 30 === 0) { const r = document.querySelector('.fight-panel')?.getBoundingClientRect(); fc.panelFrac = r && r.height ? Math.min(0.95, Math.max(0.4, r.top / innerHeight)) : 0.7; } // mép trên bàn điều khiển (đọc 2 lần/giây)
    // Toạ độ dọc trên màn (tính từ tâm nhìn, đơn vị m): đầu hàng sau = 3,53 − k, mép váy đài trước = −2,16 − k, với k = lift·cos(el).
    const ca = Math.cos(FIGHT_CAM_HOME.el), uTop = viewH * (0.5 - hudFrac), uBot = viewH * (0.5 - fc.panelFrac);
    const mid = (a, b) => 0.685 - (a + b) / 2; // k để khối đài (đầu hàng sau → mép váy trước, cao 5,69 m trên màn) nằm giữa hai mép a, b
    const k = 5.69 <= uTop - uBot ? mid(uTop, uBot) : 5.69 <= uTop + viewH / 2 ? mid(uTop, -viewH / 2) : 3.53 - uTop; // đủ chỗ giữa HUD và bàn điều khiển (màn dọc): đặt giữa đó; không thì giữa HUD và đáy màn (màn ngang); chật nữa thì đầu ngay dưới HUD
    const homeLift = k / ca;
    const want = fc.want || { ...FIGHT_CAM_HOME, dz: fc.trackDz || 0, lift: homeLift + (fc.trackDy || 0) }, cur = (fc.cur ??= { ...FIGHT_CAM_HOME }), rate = fc.want?.rate ?? 7, kk = rate === Infinity ? 1 : 1 - Math.exp(-dt * rate);
    for (const key of ['dx', 'dz', 'zm', 'lift', 'el']) cur[key] += ((want[key] ?? FIGHT_CAM_HOME[key]) - cur[key]) * kk;
    { let d = (want.az ?? 0) - cur.az; if (!want.spin) d = Math.atan2(Math.sin(d), Math.cos(d)); cur.az += d * kk; if (!want.spin && Math.abs(cur.az) > Math.PI) cur.az = Math.atan2(Math.sin(cur.az), Math.cos(cur.az)); } // xoay đường ngắn nhất (trừ cảnh quay vòng)
    controls.target.set(c.x + cur.dx, cur.lift, c.z + cur.dz);
    const ce = Math.cos(cur.el);
    camera.position.set(c.x + cur.dx + D * ce * Math.sin(cur.az), cur.lift + D * Math.sin(cur.el), c.z + cur.dz + D * ce * Math.cos(cur.az));
    camera.lookAt(controls.target);
    const nearW = want.clip ? D - want.clip : 0.1; // cảnh phim: cắt mọi thứ gần camera hơn (tâm − clip) cho khỏi bị tường / máy tập che
    if (camera.near !== nearW) { camera.near = nearW; camera.updateProjectionMatrix(); }
    const zoom = Math.max(controls.minZoom, baseZoom * cur.zm); // kẹp mức thường trước rồi mới nhân hệ số zoom cảnh (maxZoom 4 không chặn cận cảnh)
    if (camera.zoom !== zoom) { camera.zoom = zoom; camera.updateProjectionMatrix(); }
    if (fc.shakeT > 0) {
      fc.shakeT -= dt;
      const a = fc.shakeA * Math.max(0, fc.shakeT / 0.18), off = new THREE.Vector3((Math.random() - 0.5) * 2 * a, (Math.random() - 0.5) * 2 * a, 0);
      controls.target.add(off); camera.position.add(off);
    }
  }
  if (swimCam) updateSwimCam(dt);
  // Góc A: ngoài các camera riêng (võ đài, trạm gym / hồ bơi, Vườn Pet tắt controls) camera luôn nhìn theo hướng CAM_OFFSET;
  // lệch (vừa thoát cảnh riêng, sai số lerp) thì đặt lại, giữ nguyên tâm nhìn và zoom.
  if (controls.enabled && !swimCam && !fight?.game.active && !garden?.modal) {
    const off = camera.position.clone().sub(controls.target);
    if (off.distanceToSquared(CAM_OFFSET) > 1e-4) { camera.position.copy(controls.target).add(CAM_OFFSET); camera.lookAt(controls.target); }
  }
  // Không cho kéo trôi khỏi văn phòng. (Đang đấu võ đài: camera do khối trên đặt, giữ nguyên độ cao tâm nhìn `lift`.)
  const tx = THREE.MathUtils.clamp(controls.target.x, WORLD.x0, ALL.x1);
  const tz = THREE.MathUtils.clamp(controls.target.z, ALL.z0, WORLD.z1);
  // Đảo Đền: tâm nhìn nâng theo độ cao của mình (tối đa ≈ 12 m, lerp ~0,4 s) để nhân vật không trôi khỏi giữa màn; ra khỏi khu thì về 0
  camLift += ((me?.denH != null && !garden?.modal ? me.denH : 0) - camLift) * Math.min(1, dt / 0.4 * 2.5); if (Math.abs(camLift) < 1e-3) camLift = 0;
  if (!fight?.game.active && !swimCam && (tx !== controls.target.x || tz !== controls.target.z || controls.target.y !== camLift)) {
    const shift = new THREE.Vector3(tx - controls.target.x, camLift - controls.target.y, tz - controls.target.z);
    controls.target.add(shift);
    camera.position.add(shift);
  }
  gym?.frame(dt, t);
  updateBenchBars();
  if (covered) { labelsDirty = true; return; } // game che kín: không vẽ (vẽ lại đủ ngay khi đóng game)
  if (shadowDirty || t < 3) renderer.shadowMap.needsUpdate = true;
  shadowDirty = false;
  renderer.render(scene, camera);
  if (fpsMeter) fpsMeter.frame(performance.now() - frameStart);
  camera.updateMatrixWorld();
  // Giữ nhịp cao thêm 150 ms sau lần cuối camera còn động: đuôi quán tính khỏi nhảy 60/20 fps xen kẽ.
  if (cameraMoved()) camMovingUntil = now + 150;
  if (cameraChanged() || labelsDirty || anyWalking || camAnim || frameNo % 4 === 0 || members.some((m) => m.gesture)) {
    scene.matrixWorldAutoUpdate = false; labelRenderer.render(scene, camera); scene.matrixWorldAutoUpdate = true; // C-4 (QA): ma trận đã cập nhật ở renderer.render trên, CSS2DRenderer khỏi duyệt lại cả scene
    labelsDirty = false;
    if (frameNo % 6 === 0) declutterTags();
  }
  watchFightPerf(now, performance.now() - frameStart);
}

// Nhãn tên đè lên thân nhân vật khác (người ngồi phía sau trên màn hình) -> làm mờ nhãn đó để nhìn rõ người.
// Tính trên toạ độ màn hình: tâm nhãn = điểm chiếu của nhãn (CSS2DRenderer căn giữa), thân người = khung từ chân tới đỉnh đầu.
const _tp = new THREE.Vector3(), _fp = new THREE.Vector3();
function declutterTags() {
  const W = stage.clientWidth, H = stage.clientHeight;
  const px = (H * camera.zoom) / (camera.top - camera.bottom); // số pixel cho 1 đơn vị thế giới (camera trực giao)
  const toScreen = (v) => { v.project(camera); return v.set((v.x + 1) * W / 2, (1 - v.y) * H / 2, 0); };
  const bodies = members.map((m) => {
    const r = m.ch.root.position;
    const y1 = toScreen(_fp.copy(r)).y;
    const head = toScreen(_fp.set(r.x, m.ch.headTop + 0.15, r.z)); // + tóc/mũ
    return { m, x: head.x, y0: head.y, y1, hw: 0.32 * px };
  });
  const measure = frameNo % 60 === 0; // C-5 (QA): đọc kích thước MỌI nhãn trước (một lần tính layout), rồi mới ghi style ở vòng dưới
  for (const m of members) if (m.tag.visible && m.tagEl.isConnected && (m.tagW == null || measure)) { m.tagW = m.tagEl.offsetWidth; m.tagH = m.tagEl.offsetHeight; } // đọc kích thước thưa thôi (tốn layout)
  for (const m of members) {
    const el = m.tagEl;
    if (!m.tag.visible || !el.isConnected) continue;
    m.tag.getWorldPosition(_tp);
    const c = toScreen(_tp), hw = m.tagW / 2, hh = m.tagH / 2; c.y -= hh; // nhãn neo đáy (center 0.5, 1): tâm thẻ tên cao hơn điểm neo nửa chiều cao
    // Nhãn đè lên đầu/thân người khác: nhích nhãn lên trên đỉnh đầu người đó (tối đa TAG_LIFT_MAX px);
    // nhích hết mức vẫn còn đè thì làm mờ (.over).
    let need = 0;
    for (const b of bodies) {
      if (b.m === m || c.x + hw <= b.x - b.hw || c.x - hw >= b.x + b.hw || c.y + hh <= b.y0 || c.y - hh >= b.y1) continue;
      need = Math.max(need, c.y + hh - b.y0 + 3);
    }
    const lift = need && need <= TAG_LIFT_MAX ? Math.ceil(need) : 0;
    const covers = need > TAG_LIFT_MAX;
    if (m.tagLift !== lift) { m.tagLift = lift; el.style.translate = lift ? `0 -${lift}px` : ''; }
    if (covers !== el.classList.contains('over')) el.classList.toggle('over', covers);
  }
}


// ---------------------------------------------------------------------------
// Tài khoản của tôi (bản deploy): nhân vật của mình tự đi lại bằng WASD / phím mũi tên,
// avatar tuỳ chỉnh và vị trí của mọi người đồng bộ realtime qua Convex.
// ---------------------------------------------------------------------------
const session = getSession();
const me = session ? members.find((m) => m.def.name === session.me.name) || null : null;
const WALK_SPEED = 3.6; // đv/giây
// Chạy: giữ Shift khi đi bằng phím / lúc bấm sàn, hoặc tự chạy khi quãng A* dài hơn AUTO_RUN_M (điện thoại khỏi cần nút chạy).
// Trong hồ thì bơi nhanh SWIM_RUN (không dáng chạy). Từ đi lên chạy tăng đều trong RUN_RAMP giây.
const RUN_MULT = 1.9, SWIM_RUN = 1.4, AUTO_RUN_M = 14, RUN_RAMP = 0.15;
// Người khác: tốc độ đo từ vị trí nhận được trên cửa sổ ≥ REMOTE_SPEED_WIN giây (tin tới dồn / trễ không làm vọt số);
// > RUN_ANIM_ON thì hiện dáng chạy, < RUN_ANIM_OFF mới tắt; không có vị trí mới quá REMOTE_SPEED_TTL giây thì coi như đứng yên.
const REMOTE_SPEED_WIN = 0.8, REMOTE_SPEED_TTL = 1, RUN_ANIM_ON = 5.5, RUN_ANIM_OFF = 4.5;
const remoteSpeedOf = (m) => (m.remoteHist?.length && performance.now() / 1000 - m.remoteHist.at(-1).t < REMOTE_SPEED_TTL ? m.remoteSpeed ?? 0 : 0);
let shiftHeld = false;
const PERSON_R = 0.6; // hai người không đứng gần nhau hơn khoảng này
const MOVE = { w: [0, 1], arrowup: [0, 1], s: [0, -1], arrowdown: [0, -1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };
const keys = new Set();
let walkLocked = false; // đang chơi game -> phím không dùng để đi lại
let splendor = null, arcadeGames = [], racer = null, fight = null, chat = null;
let kara = null; // 🎤 Phòng Karaoke VIP: chunk src/karaoke/room.js (trang trí, mic, hiệu ứng, 💃), nạp qua boot.soon
let gym = null; // chunk Gym có giáo án (src/gym/index.js), nạp lười khi tới gần gym (loadGym)
let khuGuide = null; const khuPost = (b) => { if (session?.client || session?.local) import('./pet/store.js').then(({ sharedStore }) => sharedStore(session).call('POST', '/visit', b)).catch(() => {}); }; // lỗi / Worker cũ 404: bỏ, không thử lại
let den = null, denLoad = null, denFailAt = 0, denGate = null, camLift = 0; // ☁️ Đảo Đền: chunk src/den/index.js (loadDen, khi cách khu ≤ 15 m), cổng góc vườn (gate.js, gói chính), độ nâng tâm camera
let moto = null, snake2048 = null; // Đua xe (src/moto/) và Rắn Công Sở (src/snake2048/): game mới nạp bằng import() khi vào lần đầu
// Vườn Pet (src/pet/garden.js, chunk riêng): nạp khi nhân vật / camera tới gần vườn (GARDEN_LOAD_M) hoặc bấm nút 🐾; null khi chưa nạp.
let garden = null, gardenLoading = null, gardenFailed = false;
const GARDEN_LOAD_M = 18;
const gardenDist = (x, z) => { const g = layout.garden; return Math.hypot(Math.max(g.x0 - x, 0, x - g.x1), Math.max(g.z0 - z, 0, z - g.z1)); };
// Danh hiệu trên thẻ tên (thiết kế pet 6.7; từ 28/10 "Chiến thần dọn phân" theo ngày; mẫu chung titles[boardId] = { name, day, week, label, color }): Vườn Pet gửi xuống sau mỗi lần tải vườn.
// Khớp theo tên hiển thị (đầy đủ hoặc tên ngắn); mọi người thấy, cả văn phòng. Không relay, không ghi.
let titlesNow = {}, gameTitles = [], restNow = []; // restNow: [{ name, text }] người có tượng vàng đang tạm gác xẻng (Vườn Pet): dòng nhỏ dưới tên khi rê chuột // lần gần nhất; gameTitles = top 1 tuần các game (titles.games của /garden hoặc /top3): src/top3.js dựng pill, tối đa 2 danh hiệu / thẻ tên
function setTitles(titles, games) {
  if (titles) { titlesNow = titles; if (Array.isArray(titles.games)) gameTitles = titles.games; }
  if (Array.isArray(games)) gameTitles = games;
  const list = Object.entries(titlesNow).filter(([, t]) => t?.name), all = [...members, me].filter(Boolean); let live = 0; // ≤ FIRE_MAX_LIVE huy hiệu lửa động, từ cái sau tĩnh
  for (const m of all) {
    const wrap = m.tagEl?.parentElement; if (!wrap) continue;
    wrap.querySelectorAll('.tagtitle, .tagfire, .tagtop, .tagrest').forEach((e) => e.remove()); m.tagEl.classList.remove('champ');
    const nm = m.def?.name || '', short = nm.split(' ').slice(-1)[0];
    const rest = restNow.find((r) => r.name === nm || r.name === short);
    if (rest && m !== me) { const e = document.createElement('div'); e.className = 'tagrest'; e.textContent = rest.text; m.tagEl.after(e); } // chỉ hiện khi .nametag.hover (styles.css)
    for (const [k, t] of list.slice(0, 3)) if (t.name === nm || t.name === short) {
      if (k === 'cleaner') { // chủ sản phẩm "cháy lên", thiết kế duyệt kiểu "cúp": huy hiệu lửa dính liền trên thẻ tên, thẻ tên nung đỏ; đuôi ×n từ 2 ngày
        const e = document.createElement('div'); e.className = `tagfire${FIRE_NAMETAG_CHAMP ? ' cup' : ''}`; e.innerHTML = fireBadge(12, t.days, { still: FIRE_WEAK || live++ >= FIRE_MAX_LIVE });
        if (FIRE_NAMETAG_CHAMP) { wrap.insertBefore(e, m.tagEl); m.tagEl.classList.add('champ'); } else wrap.appendChild(e); // cờ tắt: lớp riêng nổi trên thẻ tên, thẻ tên không xê dịch
        continue;
      }
      const e = document.createElement('div'); e.className = 'tagtitle'; e.style.setProperty('--tc', t.color || '#f5d26b'); wrap.insertBefore(e, m.tagEl);
      e.innerHTML = `${esc(t.label)}${t.days >= 2 ? `<small>×${t.days}</small>` : ''}`;
    }
  }
  labelsDirty = true;
  if (gameTitles.length) import('./top3.js').then((t) => { t.tagTitles(all, gameTitles); labelsDirty = true; tagGym(); });
  else tagGym();
}
// Danh hiệu gym trên thẻ tên (src/gym/card.js tagGymTitles): gắn SAU danh hiệu 💩 / top 1 tuần để tính chung trần 2 danh hiệu mỗi thẻ tên (dư gộp +n).
// Chỉ nạp chunk thẻ gym khi có người mang danh hiệu gym (avatar.gym: streak bậc ≥ 1, ⚡ tuần đủ hoặc 🦵 Leg Day).
// function + var (không phải const / let): renderMemberDetail / applyPeople có thể chạy trước dòng này lúc khởi động (tránh TDZ).
function hasGymTitle(g) { return /^[mbd][0-4](?:[1-4][01][01]|0(?:1[01]|01))$/.test(g || ''); }
var gymCardMod = null; // eslint-disable-line no-var
function loadGymCard() { return (gymCardMod ||= import('./gym/card.js').catch((e) => { gymCardMod = null; throw e; })); }
function tagGym() {
  const all = [...members, me].filter(Boolean);
  if (!all.some((m) => hasGymTitle(m.avatar?.gym))) { for (const m of all) m.tagEl?.parentElement?.querySelectorAll('.taggym').forEach((e) => e.remove()); capTitles(all); return; }
  loadGymCard().then((c) => { c.tagGymTitles(all); capTitles(all); labelsDirty = true; }).catch((e) => console.warn('[gym] titles', e));
}
// thẻ tên chỉ hiện TỐI ĐA 2 danh hiệu (ưu tiên Chiến thần dọn phân, rồi danh hiệu vườn, rồi top 1 tuần mới nhất, rồi gym), dư thì chip "+N" ngay trên tên; bấm "+N" mở / thu đủ danh hiệu. Không đổi luật danh hiệu.
function capTitles(all) {
  for (const m of all) {
    const wrap = m?.tagEl?.parentElement; if (!wrap) continue;
    wrap.querySelector('.tagmore')?.remove();
    const units = [...wrap.querySelectorAll('.tagfire, .tagtitle, .tagtop .title-top1, .taggym .title-top1')]; units.forEach((u) => u.classList.remove('tt-x'));
    if (units.length <= 2) continue;
    const extra = units.slice(2), more = document.createElement('div'); more.className = 'tagmore'; more.title = 'Xem đủ danh hiệu';
    const fold = (open) => { for (const u of extra) u.classList.toggle('tt-x', !open); more.textContent = open ? '−' : `+${extra.length}`; labelsDirty = true; };
    more.onclick = (e) => { e.stopPropagation(); fold(more.textContent !== '−'); }; more.onpointerdown = (e) => e.stopPropagation();
    wrap.insertBefore(more, m.tagEl); fold(false);
  }
}
addEventListener('top3-titles', (e) => setTitles(null, e.detail)); // bảng tuần vừa đọc /top3 (src/top3.js)
// Cửa sổ 🏆 (src/xephang.js) hỏi ngữ cảnh lúc mở: khu đang đứng, 💩 Chiến thần dọn phân (danh hiệu ngày), Lao công hôm nay nếu vườn đã tải (khỏi gọi Worker).
addEventListener('rank-ctx', (e) => {
  const p = me?.ch.root.position, G = rooms.gym, d = e.detail;
  d.zone ||= !p ? '' : DEN.inBox(p.x, p.z) ? 'den' : G && p.x >= G.x0 && p.x <= G.x1 && p.z >= G.z0 && p.z <= G.z1 ? 'gym' : '';
  d.cleaner ||= titlesNow.cleaner || garden?.data?.titles?.cleaner || null;
  d.cleanersToday ||= garden?.data?.cleaners || null;
  d.gardenReady ||= !!garden?.data;
  d.resting ||= restNow.map((r) => r.name); // 🏆 người có tượng vàng đang tạm gác xẻng (Vườn Pet): dòng đầu bảng Lao công hôm nay // đã GET /garden (Worker đã có dòng players): mới được gọi /garden/cleaners
});
// d6 FOMO: chấm xanh + số ô trống trên nút 🐾 cho người CHƯA có pet; người đang trong hàng chờ thấy vị trí, tới lượt thì toast giữ chỗ.
// GET /garden/summary (Worker cache 60 s, không ghi D1): lúc mở app, rồi mỗi 3 phút khi chưa có pet / đang chờ VÀ tab đang hiện; lỗi / 429 lùi
// 10 → 20 → 60 phút (vận hành duyệt). Có pet và không chờ thì dừng (trong vườn đã có lần làm mới vườn). Store riêng (chunk nhỏ store.js).
const PET_SUM = { everyMs: 180_000, backoffMs: [600_000, 1_200_000, 3_600_000] };
let petSum = { store: null, timer: 0, fail: 0, offerShown: 0 };
async function pollPetSummary() {
  clearTimeout(petSum.timer);
  if (document.hidden) { petSum.timer = setTimeout(pollPetSummary, PET_SUM.everyMs); return; }
  try {
    petSum.store ||= (await import('./pet/store.js')).sharedStore(session);
    if (!petSum.store.on) return;
    const s = await petSum.store.summary(); petSum.fail = 0;
    const btn = $('#mePets'); let dot = btn?.querySelector('.petdot');
    const show = !s.hasPet && s.free > 0;
    if (btn && show && !dot) { dot = document.createElement('span'); dot.className = 'petdot'; btn.appendChild(dot); }
    if (dot) { dot.hidden = !show; dot.textContent = show ? String(s.free) : ''; }
    if (btn) btn.title = s.hasPet ? `Vườn Pet · bạn là cư dân #${s.resident}` : s.free ? `Vườn Pet: còn ${s.free} / ${s.total} ô, nhận nuôi ngay` : `Vườn Pet kín chỗ · ${s.queueLen} người đang chờ${s.myQueuePos ? ` · bạn đứng thứ ${s.myQueuePos} / ${s.queueLen}` : ''}`;
    if (s.offer && s.offer.until !== petSum.offerShown) { petSum.offerShown = s.offer.until; showPetOfferToast(s.offer.until); }
    if (s.titles) { setTitles(s.titles); cheerChampion(s.titles.cleaner); } // danh hiệu hiện ngay lúc mở app (trước chỉ sau khi vườn nạp)
    if (!s.hasPet || s.myQueuePos) petSum.timer = setTimeout(pollPetSummary, PET_SUM.everyMs);
  } catch { petSum.timer = setTimeout(pollPetSummary, PET_SUM.backoffMs[Math.min(PET_SUM.backoffMs.length - 1, petSum.fail++)]); }
}
// "Chiến thần dọn phân" (thiết kế 6.7): người thắng hôm qua, lần đầu thấy danh hiệu trong ngày (mở app → summary, hoặc vào vườn) thì toast + pháo giấy nhỏ.
// Một lần / ngày: khoá localStorage `pet-lc-day` dùng chung với garden.js.
function cheerChampion(t) {
  if (!t?.day || !me) return false;
  const nm = me.def?.name || '', short = nm.split(' ').slice(-1)[0];
  if (t.name !== nm && t.name !== short) return false;
  try { if (localStorage.getItem('pet-lc-day') === t.day) return false; localStorage.setItem('pet-lc-day', t.day); } catch { return false; }
  const e = document.createElement('div'); e.className = 'petoffer champ'; // thiết kế 6.7: huy hiệu lửa 18 px + dải than hồng 3 px; thưởng: Worker đã cộng ví (ledger 'title')
  e.innerHTML = `${fireBadge(18, t.days)}<div class="msg">Hôm qua bạn dọn nhiều nhất! Hôm nay bạn là <b>Chiến thần dọn phân</b>${t.days >= 2 ? ` (ngày thứ ${t.days} liên tiếp)` : ''}${t.reward ? ` · +${t.reward} 🪷 Công Đức` : ''}</div><span class="fire-edge"></span>`;
  document.body.appendChild(e); setTimeout(() => e.remove(), 9000);
  const box = document.createElement('div'); box.className = 'confetti';
  for (let i = 0; i < 18; i++) { const c = document.createElement('i'); c.style.cssText = `left:${10 + Math.random() * 80}%;background:${['#fb923c', '#facc15', '#4ade80', '#60a5fa', '#f472b6'][i % 5]};animation-delay:${Math.random() * 0.4}s;--r:${Math.round(Math.random() * 720 - 360)}deg`; box.appendChild(c); }
  document.body.appendChild(box); setTimeout(() => box.remove(), 2600);
  return true;
}
function showPetOfferToast(until) {
  const left = Math.max(0, until - Date.now()), h = Math.floor(left / 3_600_000), m = Math.floor((left % 3_600_000) / 60_000);
  const e = document.createElement('div'); e.className = 'petoffer'; e.textContent = `🎉 Tới lượt bạn nhận nuôi! Giữ ô cho bạn ${h} giờ ${m} phút · bấm 🐾 Vườn Pet`;
  document.body.appendChild(e); setTimeout(() => e.remove(), 9000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && petSum.store && !petSum.timer) pollPetSummary(); });
function loadGarden() {
  gardenLoading ||= import('./pet/garden.js').then(({ createGarden }) => (garden = createGarden({
    scene, camera, controls, G: layout.garden, actionHits, nav, session,
    getMe: () => me?.ch.root.position, inGame: () => inGame(), dirty: () => { labelsDirty = true; lastFrame = 0; }, setTitles: (t) => setTitles(t), setRest: (list) => { const k = JSON.stringify(list || []); if (k !== JSON.stringify(restNow)) { restNow = list || []; setTitles(null); } }, cheerChampion: (t) => cheerChampion(t), /* nhãn HTML cần vẽ lại ngay */ idleMs: () => performance.now() - lastInput, focusOn: (v, z) => focusOn(v, z),
    walkTo: (x, z, rot, o) => { if (me && !walkLocked && !inGame()) me.autoTarget = { x, z, rot, open: o?.onArrive, tag: o?.tag }; }, camStop: () => { camAnim = null; camFollow = false; }, // màn Đồng hành: nhân vật đứng cạnh pet, camera do vườn đặt
    relay: () => session.relay || null, onRelay: (fn) => session.relay?.onMessage(fn), meName: () => session.me?.name, aha: () => (aha ? { holder: aha.holder, ms: aha.mineMs } : null), // dọn chung: kênh relay 'pile'; Aha trợ lý +1 người ảo
    say: (text) => (chat ? chat.sendText(text) : Promise.reject(new Error('chat'))), // dọn chung 📣 Gọi đồng đội: 1 dòng chat thường qua chat:send sẵn có
    others: () => members.filter((m) => m !== me && m.remote && isOnline(m)).map((m) => ({ name: m.def.name, x: m.ch.root.position.x, z: m.ch.root.position.z })), // vị trí người khác (relay sẵn có)
    walkTag: () => me?.autoTarget?.tag ?? null, // dọn phân chạy tới (thiết kế 6.1b): vườn biết lệnh đi của mình còn chạy hay đã bị bấm sàn / phím đi thay
    actPose: (key, ms, fx, fz) => { if (!me) return; const p = me.ch.root.position; if (fx != null) me.ch.root.rotation.y = Math.atan2(fx - p.x, fz - p.z); me.actPose = key; me.actPoseUntil = clock.elapsedTime + ms / 1000; }, // động tác ngắn tại chỗ (xúc phân), chỉ máy mình
  }))).catch(async (err) => { console.warn('Không nạp được Vườn Pet', (await newDeploy()) ? '(đã có bản deploy mới)' : '', err); showReloadBar(); gardenFailed = true; return null; }); // lỗi thì không tự thử lại mỗi khung; bấm nút 🐾 sẽ thử lại (gardenLoading đặt lại ở onclick)
  return gardenLoading;
}
// 🌾 Nông Trại Vui Vẻ (src/farm/index.js, chunk riêng): nạp khi nhân vật / camera cách khu ruộng ≤ 15 m (≤ 34 m khi Vườn Pet đã nạp) hoặc bấm nút 🌾. 0 relay, 0 Convex: Worker pet /farm/*.
let farm = null, farmLoading = null, farmNote = null;
const FARM_LOAD_M = 15, FARM_LOAD_GARDEN_M = 34; // 34 m: cả Vườn Pet (rộng 32 m) liền với khu ruộng
const farmDist = (x, z) => { const v = layout.farm.v; return Math.hypot(Math.max(v.x0 - x, 0, x - v.x1), Math.max(v.z0 - z, 0, z - v.z1)); };
// 🌾 Giờ mở Nông Trại: máy chủ giữ giờ mở (FARM_OPEN_AT, secret Worker pet) và danh sách vào sớm (admin / FARM_EARLY, mặc định SangLN)
// app đọc GET /farm/open một lần (rồi 10 phút / lần khi chưa mở) để ẩn 🌾 (nút khu, menu Game), thông báo và không nạp chunk Nông Trại (rô-bốt, Sổ…) với người khác.
// Chưa đọc xong: ẩn. Worker lỗi / bản cũ (404) / không đọc được giờ mở: cũng ẩn (máy chủ vẫn chặn thật). QA localhost: ?farmgate=khac giả người ngoài trước giờ mở.
const farmGate = { known: false, open: 0, early: false, skew: 0, at: 0 };
function farmOpen() {
  if (!farmGate.known) return false;
  return farmGate.early || Date.now() + farmGate.skew >= farmGate.open;
}
async function farmGateLoad() {
  if (!(session?.client || session?.local) || (farmGate.known && farmOpen()) || Date.now() - farmGate.at < 600_000) return;
  farmGate.at = Date.now();
  if (/^(localhost|127\.)/.test(location.hostname) && new URLSearchParams(location.search).get('farmgate') === 'khac') { Object.assign(farmGate, { known: true, open: Date.now() + 3_600_000, early: false }); return; }
  try { const d = await (await import('./pet/store.js')).sharedStore(session).call('GET', '/farm/open'); Object.assign(farmGate, { known: true, open: Number(d.open) || 0, early: !!d.early, skew: (Number(d.now) || Date.now()) - Date.now() }); }
  catch { Object.assign(farmGate, { known: true, open: Number.MAX_SAFE_INTEGER, early: false }); }
}
function loadFarm() {
  if (!farm && !farmLoading && !farmOpen()) return Promise.resolve(null);
  farmLoading ||= import('./farm/index.js').then(({ mountFarm }) => (farm = mountFarm({
    scene, camera, controls, renderer, F: layout.farm, G: layout.garden, nav, actionHits, session, focusOn: (v, z) => focusOn(v, z), dirty: () => { labelsDirty = true; lastFrame = 0; },
    me: () => me?.ch.root.position || null, meName: () => me?.def.name || session?.me?.name || '', busy: () => inGame() || !!garden?.modal, idleMs: () => performance.now() - lastInput,
    walkTo: (x, z, rot) => { if (me && !walkLocked && !inGame()) me.autoTarget = { x, z, rot }; },
    jumpTo: (x, z, rot, zoom) => zoneJump(x, z, rot, zoom), // nút khu 🌾: dịch chuyển, không đi bộ
    // 🌾 động tác làm luống (ui-v2/20–23, 17): quay mặt về luống, chạy pose farm* trong ms (chỉ máy mình, không gửi relay); meChar: gắn đồ cầm tay (bình, bao, cuốc, giỏ)
    actPose: (key, ms, fx, fz) => { if (!me) return; const p = me.ch.root.position; if (fx != null) me.ch.root.rotation.y = Math.atan2(fx - p.x, fz - p.z); me.actPose = key; me.actPoseUntil = clock.elapsedTime + ms / 1000; me.ch.farmAt = performance.now(); me.ch.farmDur = ms; },
    meChar: () => me?.ch || null,
    goPets: () => $('#mePets')?.onclick?.(),
    petRest: () => { const nm = me?.def.name || session?.me?.name || '', short = nm.split(' ').slice(-1)[0]; return restNow.some((r) => r.name === nm || r.name === short); }, // 🏆 mình đang tạm gác xẻng (Vườn Pet): bảng luống ghi "mua phân ở Chợ làng" // chip '🐾 Đi hốt phân' ở Chợ làng
    onMe: (d) => farmNote?.feed(d), // hộp thư mới đọc trong khu: đánh dấu đã thấy, tắt chấm đỏ
    onBalance: (n) => garden?.setBalance?.(n), // ví Công Đức mới từ Nông Trại ⇒ chip 🪷 góc trên phải (Vườn Pet) khớp ngay
  }))).catch(async (err) => { console.warn('Không nạp được Nông Trại', (await newDeploy()) ? '(đã có bản deploy mới)' : '', err); showReloadBar(); farmLoading = null; return null; });
  return farmLoading;
}
let fightLoader = null; // nạp võ đài (src/fight.js) khi tới gần đài; null khi đã nạp / đang nạp
const FIGHT_LOAD_M = 18; // cách tâm đài dưới mức này thì bắt đầu nạp (đi tới bấm Thách đấu mất vài giây, đủ nạp xong trước)
const FIGHT_IDLE_MS = 20_000; // nạp nền sau 20 s kể cả ở xa
// Chunk nạp khi cần (import động) lỗi: thường là tab mở từ trước một lần deploy mới (Cloudflare không giữ file của bản cũ → 404). Thử lại
// trong cùng tab cũng vô ích (trình duyệt nhớ lần import lỗi theo URL). Hiện thanh xanh to ở góc phải "Có phiên bản mới của app" + nút Tải lại + "Để sau"; không tự tải lại (người dùng có thể đang làm dở việc khác).
let reloadLaterAt = 0;
function showReloadBar() {
  if (document.querySelector('.reload-bar')) return;
  const bar = document.createElement('div');
  bar.className = 'reload-bar panel'; bar.setAttribute('role', 'status');
  bar.innerHTML = '<div class="rb-text"><b>Có phiên bản mới 🚀</b><small>Tải lại để dùng bản mới</small></div><button class="primary" type="button">Tải lại</button><button class="ghost" type="button" title="Để sau (30 phút không hiện lại)" aria-label="Để sau">Để sau</button>';
  bar.querySelector('.primary').addEventListener('click', () => location.reload());
  bar.querySelector('.ghost').addEventListener('click', () => { bar.remove(); reloadLaterAt = Date.now(); }); // "để sau": kiểm định kỳ không hiện lại trong 30 phút
  document.body.appendChild(bar);
}
// Đã có bản deploy mới chưa (chỉ để ghi log; thanh hiện dù là bản mới hay lỗi mạng): index.html (không cache) trỏ tới app-<hash>.js khác file đang chạy. Chạy local (src/main.js) thì không kiểm.
async function newDeploy() {
  const cur = document.querySelector('script[type="module"][src*="assets/app-"]')?.getAttribute('src');
  if (!cur) return false;
  try { const res = await fetch('./', { cache: 'no-store' }); if (!res.ok) return false; return !(await res.text()).includes(cur); } catch { return false; }
}
// Lỗi nạp module động không ai bắt (chunk khác thêm sau này): cũng hiện thanh tải lại.
// Tab đã nạp đủ code (kể cả chunk võ đài) thì không gặp lỗi nạp chunk: hỏi định kỳ có bản deploy mới không (so script app trong index.html, chỉ khi tab đang hiện).
// Kiểm 1 lần fetch('./') (file tĩnh, không tốn Convex / relay): mỗi 3 phút khi tab hiện, và ngay khi người dùng quay lại tab (cách lần kiểm trước ≥ 60 s).
let deployCheckAt = 0;
function checkDeploy() {
  if (document.hidden || document.querySelector('.reload-bar') || Date.now() - reloadLaterAt <= 30 * 60_000) return;
  deployCheckAt = Date.now();
  newDeploy().then((n) => n && showReloadBar(), () => {});
}
setInterval(checkDeploy, 3 * 60_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - deployCheckAt > 60_000) checkDeploy(); });
addEventListener('unhandledrejection', (e) => { if (/dynamically imported module|Importing a module script failed|error loading dynamically imported/i.test(String(e.reason?.message ?? e.reason))) showReloadBar(); });
const EMOTES = ['👍', '👏', '😂', '😍', '🔥', '🎉', '🤔', '😮', '😢', '😴', '☕', '🙏', '💪', '👀', '🫡', '❤️'];
let goSeat = () => {}; // đi về chỗ ngồi (nút 🪑 Về chỗ đã bỏ 06/11; Aha vẫn gọi qua GO.seat). Gán ở khối session bên dưới
const games = () => [moto, snake2048, splendor, racer, fight, ...arcadeGames].filter(Boolean); // moto / snake2048 đứng đầu: chỉ nuốt phím khi đang mở, không giành Space của sofa / máy rắn
const avatarKey = (a) => JSON.stringify(a ? Object.keys(a).sort().map((k) => [k, a[k]]) : null);

// Admin đặt lại mật khẩu cho một người: xác nhận rồi gọi Convex; người đó đăng nhập lại sẽ tạo mật khẩu mới.
async function adminResetPassword(name, n = 1) {
  if (!session?.me?.isAdmin) return;
  const warn = n >= 2 ? `⚠️ Có ${n} yêu cầu cho email này trong 30 phút, gọi xác nhận trực tiếp trước khi duyệt.\n\n` : '';
  if (!confirm(`${warn}Duyệt đổi mật khẩu cho ${name}? Chỉ duyệt khi người đó vừa nhắn trực tiếp cho anh. Mọi phiên đăng nhập cũ của họ sẽ bị đăng xuất.`)) return;
  try {
    const r = await session.client.mutation('auth:adminReset', { token: session.token, name });
    const m = members.find((x) => x.def.name === name);
    if (m) showBubble(m, '🔑', clock.elapsedTime, 3, false);
    alert(r?.applied ? `Đã duyệt. Mật khẩu mới của ${name} có hiệu lực, họ sẽ được đưa vào văn phòng.` : `Đã đặt lại. ${name} mở web, nhập email là thấy màn tạo mật khẩu mới (trong 30 phút).`);
  } catch (err) {
    alert(String(err?.data || err?.message || err).replace(/^.*ConvexError:\s*/, ''));
  }
}

// Admin với người tự đăng ký bằng email công ty (def.self, không có trong team.config.json): đổi bộ phận, xoá tài khoản.
const SELF_DEPTS = [['hr', 'HR'], ['hrm', 'Trưởng nhóm HR'], ['mkt', 'Marketing'], ['mktm', 'Trưởng nhóm Marketing'], ['', 'Khác (không có chỗ ngồi)']];
function adminSelfBlock(def) {
  const cur = SELF_DEPTS.some(([v]) => v && v === def.role) ? def.role : ''; // khách (role 'guest') = Khác
  const joined = def.joinedAt ? new Date(def.joinedAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
  return `<div class="admin-self"><label>Bộ phận <select data-set-dept="${esc(def.name)}" data-cur="${cur}">${SELF_DEPTS.map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <div class="muted">Tự đăng ký${joined ? ` ngày ${joined}` : ''} · đổi bộ phận có hiệu lực ở lần tải trang sau</div>
    <button class="reset-btn danger" data-remove-acc="${esc(def.name)}">🗑 Xoá tài khoản của ${esc(def.name)}</button></div>`;
}
async function adminSetDept(name, dept, el) {
  if (!session?.me?.isAdmin) return;
  el.disabled = true;
  try {
    await session.client.mutation('auth:setDept', { token: session.token, name, dept });
    el.dataset.cur = dept ?? '';
    alert(`Đã đổi bộ phận của ${name}. Tải lại trang để thấy chỗ ngồi mới.`);
  } catch (err) {
    if (el.dataset.cur != null) el.value = el.dataset.cur; // lỗi thì ô chọn về giá trị đang lưu
    alert(String(err?.data || err?.message || err).replace(/^.*ConvexError:\s*/, ''));
  } finally { el.disabled = false; }
}
async function adminApproveSignup(name, dept) {
  if (!session?.me?.isAdmin) return;
  try {
    await session.client.mutation('auth:approveSignup', { token: session.token, name, dept: dept || null });
  } catch (err) {
    alert(String(err?.data || err?.message || err).replace(/^.*ConvexError:\s*/, ''));
  }
}
// pending: từ chối một đăng ký đang chờ duyệt (cùng hàm xoá tài khoản).
async function adminRemoveAccount(name, pending = false) {
  if (!session?.me?.isAdmin) return;
  if (!confirm(pending ? `Từ chối đăng ký của ${name}? Tài khoản bị xoá, email đó đăng ký lại được.` : `Xoá tài khoản tự đăng ký của ${name}? Mọi phiên đăng nhập bị đăng xuất, avatar và vị trí bị xoá. Email đó đăng ký lại được.`)) return;
  try {
    await session.client.mutation('auth:adminRemove', { token: session.token, name });
    if (!pending) alert(`Đã xoá tài khoản của ${name}. Nhân vật biến mất ở lần tải trang sau.`);
  } catch (err) {
    alert(String(err?.data || err?.message || err).replace(/^.*ConvexError:\s*/, ''));
  }
}

// Cú nhảy từ bục: 1,2 s khom người, rồi 0,9 s bay theo parabol (tới trước ~3,2 m, lên 0,8 m) xuống mặt nước; chạm nước thì rời bục và bơi.
const DIVE_PREP = 1.2, DIVE_AIR = 0.9, DIVE_LEN = 3.2;
function applyDive(m, t) {
  if (m.dive.board) return applyBoardDive(m, t);
  const d = m.dive, k = t - d.t0, root = m.ch.root;
  if (k < DIVE_PREP) { d.phase = 'prep'; root.position.set(d.x0, 0.55, d.z0); root.rotation.y = d.dir; return; }
  const u = Math.min(1, (k - DIVE_PREP) / DIVE_AIR);
  d.phase = 'air';
  const dx = Math.sin(d.dir), dz = Math.cos(d.dir);
  root.position.set(d.x0 + dx * DIVE_LEN * u, 0.55 + Math.sin(u * Math.PI) * 0.8 - u * (0.55 - SWIM_Y), d.z0 + dz * DIVE_LEN * u);
  root.rotation.y = d.dir;
  m.ch.diveTilt = 0.3 + u * 2.1; // ngóc lên rồi chúi hẳn đầu xuống nước (tới ~2,4 rad)
  if (u >= 1) finishDive(m, t);
}
// Chạm nước: rời bục / cầu, bơi ngay (không nháy 1 khung đứng); mình thì báo vị trí mới.
function finishDive(m, t) {
  const root = m.ch.root;
  m.dive = null; m.ch.diveTilt = 0; m.ch.flip = 0; m.ch.tuck = 0;
  m.sitting = null; m.diveDoneAt = t;
  setStanding(m.ch, true);
  if (inBounds(root.position, rooms.pool)) { m.swimming = true; root.position.y = SWIM_Y; swimHit(m.ch, true); m.ch.headTop = 1.45; placeLabels(m); }
  if (m === me) { m.free = true; sendPosition(true); }
}
const divePose = (d) => (d.phase === 'climb' || d.phase === 'walk' ? 'walker' : d.phase === 'bounce' ? 'bounce' : d.phase === 'air' ? (d.board ? 'flip' : 'dive') : 'crouch');

// Cầu nhảy nghệ thuật (d.board = rooms.boards[i]): leo cầu thang (BOARD_STEP_T mỗi bậc) → đi ra mũi ván → nhún BOUNCES nhịp
// (ván võng theo) → bật lên cao BOARD_APEX trên ván rồi rơi (trọng lực BOARD_G, chậm hơn thật cho dễ nhìn) tới trước ~2,4 m, nhào lộn 1,5 vòng
// (ôm gối giữa chừng, duỗi người khi xuống), cắm đầu xuống nước. Thời gian bay tính từ độ cao cầu: ~1,6 s (1 m), ~1,9 s (3 m).
// Thời gian tính từ d.t0 nên máy người khác (nhận sitOn chân cầu) chạy y hệt.
const BOARD_STEP_T = 0.3, BOARD_WALK_V = 1.3, BOUNCE_T = 0.6, BOUNCES = 3, BOARD_FLY = 2.4, BOARD_APEX = 1.0, BOARD_G = 6;
function applyBoardDive(m, t) {
  const d = m.dive, b = d.board, root = m.ch.root, ss = THREE.MathUtils.smoothstep;
  let k = t - d.t0;
  const xTop = b.x + 1.1, xTip = b.x + 0.6 - BOARD_LEN + 0.35, stairX = b.x + 1.2 + b.run + 0.12; // chỗ lên tháp, chỗ đứng mũi ván, chân bậc dưới
  const yEnd = SWIM_Y - 0.25, v0 = Math.sqrt(2 * BOARD_G * BOARD_APEX); // vận tốc bật để lên cao BOARD_APEX
  const climbT = b.n * BOARD_STEP_T, walkT = (xTop - xTip) / BOARD_WALK_V, airT = (v0 + Math.sqrt(v0 * v0 + 2 * BOARD_G * (b.top - yEnd))) / BOARD_G;
  root.rotation.y = d.dir;
  b.flex.rotation.z = 0;
  if (k < climbT) {
    d.phase = 'climb';
    const x = d.x0 + (xTop - d.x0) * (k / climbT);
    root.position.set(x, x >= b.x + 1.2 ? b.h * THREE.MathUtils.clamp((stairX - x) / (stairX - b.x - 1.2), 0, 1) : b.h + 0.06, b.z);
    return;
  }
  if ((k -= climbT) < walkT) {
    d.phase = 'walk';
    const x = xTop + (xTip - xTop) * (k / walkT);
    root.position.set(x, x > b.x + 0.6 ? b.h + 0.06 : b.top, b.z); // mặt tháp rồi lên ván (cao hơn 6 cm)
    return;
  }
  if ((k -= walkT) < BOUNCES * BOUNCE_T) {
    d.phase = 'bounce';
    const i = Math.floor(k / BOUNCE_T), p = (k - i * BOUNCE_T) / BOUNCE_T;
    const dip = p < 0.3 ? Math.sin((p / 0.3) * Math.PI) * (0.1 + 0.04 * i) : 0, arc = p >= 0.3 ? Math.sin(((p - 0.3) / 0.7) * Math.PI) * (0.25 + 0.15 * i) : 0;
    root.position.set(xTip, b.top - dip + arc, b.z);
    b.flex.rotation.z = dip / BOARD_LEN; // mũi ván võng xuống theo cú nhún
    m.ch.bounceP = p;
    return;
  }
  k -= BOUNCES * BOUNCE_T;
  d.phase = 'air';
  const tau = Math.min(k, airT), u = tau / airT;
  root.position.set(xTip - BOARD_FLY * u, b.top + v0 * tau - 0.5 * BOARD_G * tau * tau, b.z);
  b.flex.rotation.z = 0.035 * Math.sin(k * 22) * Math.exp(-k * 3); // ván rung sau cú bật
  m.ch.flip = 3 * Math.PI * ss(u, 0.05, 0.85); // 1,5 vòng tới trước -> đầu chúi xuống nước
  m.ch.tuck = ss(u, 0.08, 0.25) * (1 - ss(u, 0.6, 0.8));
  if (u >= 1) { b.flex.rotation.z = 0; finishDive(m, t); }
}

function placeLabels(m) {
  labelsDirty = true;
  const top = m.ch.headTop;
  m.tag.position.y = top + TAG_GAP;
  m.bubble.position.y = top + 0.95;
  m.badge.position.y = top + 1.0;
  m.boostBadge.position.y = top + 0.35;
}

// Rời chỗ để đi lại (đổi sang tư thế đứng) / quay về chỗ ngồi.
function leaveSeat(m) {
  if (m.sitting) standUp(m); // đang ngồi sofa / nằm gối lười mà bị dịch chuyển (vào bàn game…) thì đứng dậy
  if (m.free) return;
  m.free = true;
  m.walk = null; // HoP thôi tự đi vòng khi đang được người dùng điều khiển
  setStanding(m.ch, true);
  placeLabels(m);
}
function sitDown(m) {
  m.free = false;
  m.ch.root.position.set(m.seat.x, 0, m.seat.z);
  m.ch.root.rotation.y = Math.PI;
  setStanding(m.ch, !!m.seat.stand);
  placeLabels(m);
  if (m.def.role === 'hop' && m !== me) m.walk = { pts: walkPath(m.seat), i: 1, pause: 2 };
}

// Ngồi lên ghế ngoài chỗ làm (sofa, beanbag, ghế quầy…) / đứng dậy khỏi ghế đó.
// STAND_POSES: "ghế" mà thật ra là đứng (máy chạy, bao cát, thảm yoga, bục nhảy, tựa lan can) -> giữ dáng đứng, không hạ hông.
const STAND_POSES = ['run', 'box', 'yogamat', 'dive', 'board', 'lean', 'snakestand', 'squat'];
function sitOn(m, seat) {
  if (m.dive && Math.hypot(m.dive.x0 - seat.x, m.dive.z0 - seat.z) < 0.05) return; // đang nhảy từ đúng bục này: không đặt lại cú nhảy
  const prev = m.sitting;
  leaveSeat(m);
  // Gối lười: kiểu nằm được mã hoá vào phần lẻ của chiều cao (sitH gửi kèm vị trí lên Convex),
  // nên máy người khác giải mã ra đúng kiểu đó. Chưa có mã (vừa bấm nằm) thì bốc ngẫu nhiên.
  const lounger = seats.find((s) => s.lie && Math.hypot(s.x - seat.x, s.z - seat.z) < 0.05);
  if (lounger) {
    let k = Math.round((seat.h - LIE_H) * 1000) - 1;
    if (!(k >= 0 && k < LIE_POSES.length)) k = (Math.random() * LIE_POSES.length) | 0;
    seat = { ...seat, h: LIE_H + (k + 1) / 1000, lie: LIE_POSES[k], name: lounger.name, tilt: lounger.tilt };
  }
  // Banh yoga: nhận ra theo vị trí (máy người khác chỉ nhận x, z, h) -> tư thế tập yoga.
  const ball = seats.find((s) => s.yoga && Math.hypot(s.x - seat.x, s.z - seat.z) < 0.05);
  if (ball) seat = { ...seat, yoga: true, name: ball.name };
  // Máy chạy bộ / ghế đẩy tạ: tư thế riêng (chạy đứng, nằm đẩy), cũng nhận theo vị trí để máy khác thấy đúng.
  const gear = seats.find((s) => s.pose && Math.hypot(s.x - seat.x, s.z - seat.z) < 0.05);
  if (gear) seat = { ...seat, pose: gear.pose, name: gear.name };
  // Lan can khu hút thuốc: kiểu đứng (LEAN_STYLES) mã hoá vào phần lẻ của chiều cao như gối lười. Chưa có mã: nếu là mình vừa bấm
  // thì đang đứng đúng chỗ này -> kiểu kế tiếp (bấm lại để đổi dáng), không thì bốc ngẫu nhiên; tin của máy khác không mang mã
  // (bản cũ, mốc cũ) thì dùng 'front' — không xoay vòng, vì tin vị trí lặp lại liên tục sẽ làm người đó đổi dáng liên hồi.
  if (seat.pose === 'lean') {
    let k = Math.round((seat.h - LEAN_H) * 1000) - 1;
    if (!(k >= 0 && k < LEAN_STYLES.length)) {
      const cur = m === me && prev?.lean && Math.hypot(prev.x - seat.x, prev.z - seat.z) < 0.05 ? LEAN_STYLES.indexOf(prev.lean) : -1;
      k = m !== me ? 0 : cur >= 0 ? (cur + 1) % LEAN_STYLES.length : (Math.random() * LEAN_STYLES.length) | 0;
    }
    seat = { ...seat, h: LEAN_H + (k + 1) / 1000, lean: LEAN_STYLES[k] };
  }
  if (m.swimming) { m.swimming = false; m.ch.root.position.y = 0; swimHit(m.ch, false); }
  m.sitting = seat;
  m.ch.root.position.set(seat.x, 0, seat.z);
  m.ch.root.rotation.y = seat.rot;
  if (STAND_POSES.includes(seat.pose)) setStanding(m.ch, true); else setStanding(m.ch, false, seat.h);
  m.ch.lean = seat.lean ?? null;
  if (seat.pose === 'lift') m.ch.headTop = seat.h + 0.5; // nằm ngửa: đầu thấp -> nhãn thấp theo
  // Bục nhảy: đứng lên bục (cao 0,55), khom người ~1,2 s rồi lao xuống hồ theo đường cong; xong thì ở trong hồ (bơi).
  if (seat.pose === 'dive') m.dive = { t0: clock.elapsedTime, x0: seat.x, z0: seat.z, dir: seat.rot };
  // Cầu nhảy nghệ thuật: từ chân cầu thang leo lên, ra mũi ván, nhún rồi nhào lộn xuống hồ (applyBoardDive).
  if (seat.pose === 'board') { const board = rooms.boards.find((b) => Math.hypot(b.seatX - seat.x, b.seatZ - seat.z) < 0.05); if (board) m.dive = { t0: clock.elapsedTime, x0: seat.x, z0: seat.z, dir: seat.rot, board, phase: 'climb' }; }
  applyLie(m.ch, seat);
  placeLabels(m);
}
// Đang đứng ở lan can: sang kiểu đứng kế tiếp (sitOn lại đúng chỗ đó, chưa có mã kiểu -> kiểu sau kiểu đang đứng) và báo vị trí mới.
let leanSwapAt = -1;
function nextLeanStyle() {
  if (clock.elapsedTime - leanSwapAt < 0.4) return; // bấm dồn: không gửi vị trí liên tục (đường Convex dự phòng tốn I/O)
  leanSwapAt = clock.elapsedTime;
  const spot = seats.find((s) => s.pose === 'lean' && Math.hypot(s.x - me.sitting.x, s.z - me.sitting.z) < 0.05);
  if (!spot) return;
  sitOn(me, spot);
  sendPosition(true);
}
// Nằm: bật kiểu nằm + sách; đầu thấp hơn lúc ngồi nên hạ nhãn tên/bong bóng xuống theo.
function applyLie(ch, seat) {
  if (!seat?.lie) return;
  ch.lie = seat.lie;
  ch.lieTilt = seat.tilt ?? null; // ghế phơi nắng: lưng ngả dốc hơn gối lười -> đầu cao hơn
  ch.book.visible = seat.lie === 'read';
  ch.headTop = ch.H + 0.5 + (seat.tilt ? Math.sin(seat.tilt) - Math.sin(LIE_TILT) : 0);
}
function standUp(m) {
  if (!m.sitting) return;
  m.sitting = null;
  setStanding(m.ch, true);
  placeLabels(m);
}
// Chỗ ngồi / máy tập đã có người khác: đang ngồi (hoặc nằm, tập, đứng trên bục nhảy) đúng chỗ đó, hay đang đi tới để ngồi
// (vị trí remote nhận được là một chỗ ngồi). Không cho chen vào, cũng không ngồi đè lên nhau.
const SEAT_EPS = 0.1;
const seatTaken = (seat) => members.some((m) => m !== me && (
  (m.sitting && Math.hypot(m.sitting.x - seat.x, m.sitting.z - seat.z) < SEAT_EPS)
  || (m.remote?.chair && Math.hypot(m.remote.x - seat.x, m.remote.z - seat.z) < SEAT_EPS)
  || (m.dive && Math.hypot(m.dive.x0 - seat.x, m.dive.z0 - seat.z) < SEAT_EPS)));
// Đang chơi game (khoá đi lại, hoặc đang ở trong một game): các nút / vật "đi tới" không dắt nhân vật đi, vì game vẫn chạy và nuốt phím.
const inGame = () => walkLocked || games().some((g) => g.game.active);
// Trả về true nếu đang chơi game (đã báo bong bóng), để nơi gọi dừng lại.
const busyInGame = () => { if (!inGame()) return false; showBubble(me, 'Đang chơi game, rời bàn trước đã', clock.elapsedTime, 2, true); return true; };
// Trả về true nếu đã bắt đầu đi tới chỗ đó.
function goSit(seat, skipGym = false) {
  for (const g of games()) if (g.game.active) return false; // đang chơi game thì thôi
  if (!skipGym && gym?.beforeSit(seat)) return true; // bục xuất phát / cầu nhảy của trạm bơi hôm nay: hỏi "Làm nhiệm vụ" trước khi bước lên
  if (seatTaken(seat)) { showBubble(me, `${seat.name} đang có người rồi`, clock.elapsedTime, 2.2, true); return false; }
  if (seat.pose === 'lean' && me.sitting && Math.hypot(me.sitting.x - seat.x, me.sitting.z - seat.z) < 0.05) { nextLeanStyle(); return false; } // đang tựa đúng chỗ: đổi dáng
  me.autoTarget = { x: seat.x, z: seat.z, sitOn: seat };
  return true;
}

// Tương tác với người khác (rê chuột lên người đó hoặc panel người): tới gần rồi gửi qua chat:send, server kiểm luật.
// * Vuốt má (tát yêu): theo cấp bậc + cooldown 20 s, nạn nhân văng ra xa một chút.
// * Hôn lén: không cần hỏi, cooldown 20 s, người bị hôn đỏ mặt.
// * Ôm: gửi lời mời, người kia bấm "Ôm lại" thì cả hai ôm nhau, bấm "Chê" thì hiện chê; 15 s không trả lời là bị lơ.
const PAT_RANGE = 2.2, PAT_TIME = 1.6, PAT_PUSH = 1.3;
const ACT = {
  pat: { kind: 'gesture', range: PAT_RANGE, stand: 1.3 },
  kiss: { kind: 'kiss', range: 1.1, stand: 0.75 },
  hug: { kind: 'hug_ask', range: 1.1, stand: 0.75 },
};
const HUG_TIME = 2.6, KISS_TIME = 1.7, SNUB_TIME = 1.8, HUG_GAP = 0.62, HUG_REACH = 2.2; // xa hơn HUG_REACH (người mời đã đi chỗ khác) thì không bước tới, chỉ ôm tại chỗ
let lastPatAt = 0, lastKissAt = 0, hugWait = null, hugAsk = null;
const patCooldownLeft = () => Math.max(0, Math.ceil((PAT_COOLDOWN_MS - (Date.now() - lastPatAt)) / 1000));
const kissCooldownLeft = () => Math.max(0, Math.ceil((KISS_COOLDOWN_MS - (Date.now() - lastKissAt)) / 1000));
// Panel người đang mở (có hàng nút tương tác) thì vẽ lại cho nút đúng trạng thái (🤗 Ôm mở lại khi hết chờ).
const refreshActPanel = () => { if (state.member && $('#detail').classList.contains('open') && $('#detailBody .act-row')) renderMemberDetail(state.member); };
function actRequest(type, target, tries = 0) {
  if (!me || !target || target === me) return;
  if (type === 'pat' && !canPat(me.def.role, target.def.role)) { showBubble(me, '🙅', clock.elapsedTime, 2); return; }
  if (busyInGame()) return;
  const wait = type === 'pat' ? patCooldownLeft() : type === 'kiss' ? kissCooldownLeft() : 0;
  if (wait > 0) { showBubble(me, `⏳ ${wait}s`, clock.elapsedTime, 2, true); return; }
  if (type === 'hug' && hugWait) { showBubble(me, `Đang chờ ${hugWait.target.def.name} trả lời…`, clock.elapsedTime, 2, true); return; }
  const a = ACT[type], tp = target.ch.root.position, mp = me.ch.root.position;
  if (mp.distanceTo(tp) <= a.range) return doAct(type, target);
  const dir = mp.clone().sub(tp).setY(0).normalize();
  const dest = tp.clone().add(dir.multiplyScalar(a.stand));
  me.autoTarget = { x: dest.x, z: dest.z, act: { type, target, tries } };
}
async function doAct(type, target) {
  try {
    await chat.sendGesture(target.def.name, ACT[type].kind);
    if (type === 'pat') lastPatAt = Date.now();
    if (type === 'kiss') lastKissAt = Date.now();
    if (state.member === target) renderMemberDetail(target);
    // Hết cooldown thì render lại panel để nút mở lại.
    if (type !== 'hug') setTimeout(() => { if (state.member && patCooldownLeft() === 0 && kissCooldownLeft() === 0) renderMemberDetail(state.member); }, PAT_COOLDOWN_MS + 200);
  } catch (err) {
    const msg = String(err?.data ?? err?.message ?? err).replace(/^.*ConvexError:\s*/, '');
    showBubble(me, msg.slice(0, 60), clock.elapsedTime, 3, true);
    const sec = /(\d+) giây/.exec(msg);
    if (sec && type === 'pat') lastPatAt = Date.now() - (PAT_COOLDOWN_MS - Number(sec[1]) * 1000);
    if (sec && type === 'kiss') lastKissAt = Date.now() - (KISS_COOLDOWN_MS - Number(sec[1]) * 1000);
    if (sec && state.member === target) renderMemberDetail(target);
  }
}
// Mọi máy nhận tin tương tác qua chat:recent (actor = người gửi, other = tên trong tin).
// Người nhận (gesture / kiss / hug_ask) đang không trực tuyến: tin vẫn lưu ở bảng chat, nhưng KHÔNG chạy hiệu ứng lên nhân vật
// vắng mặt (và không dựng hộp mời ôm / chờ trả lời); chỉ người gửi thấy bong bóng "<tên> không trực tuyến".
// Trực tuyến = đang có trong relay (người đang ngồi ở bàn cũng báo vị trí atSeat lúc nối relay). Relay không nối thì không biết -> coi là có mặt.
const isOnline = (m) => m === me || !session.relay?.connected || session.relay.people.has(m.def.name);
// 👣 Đi theo người khác (src/follow.js): bộ điều khiển dựng khi cần (chip + nhịp 0,5 s chỉ chạy lúc đang theo).
var followCtl = null, folNotice = null; // eslint-disable-line no-var -- var: renderMemberDetail / applyPeople / updateMe có thể chạy trước dòng này
function folToast(html) { const e = document.createElement('div'); e.className = 'fol-toast'; e.innerHTML = html; document.body.appendChild(e); setTimeout(() => e.remove(), 4000); }
function fol() {
  return (followCtl ||= createFollow({
    me: () => me, V3: THREE.Vector3, navPath, hits: (x, z, r) => nav.hits(x, z, r), inGame,
    people: () => { const r = session?.relay; return r?.connected && !r.blocked && !(r.budget >= BUDGET.save) && budgetLevel(r) < 3 && !mePassive ? r.people : null; },
    budget: () => budgetLevel(session?.relay), lastInput: () => lastInput,
    camFollow: () => { camAnim = null; camFollow = true; },
    // Tin dừng riêng chỉ khi act fol đã đi kèm tin trước mà mình đang đứng yên (đang đi thì tin dừng / tin phím sẵn có đã bỏ act).
    sendStop: () => setTimeout(() => { if (me && lastActSent?.startsWith('fol:') && !me.act?.startsWith('fol:') && !sentMoving) sendPosition(true); }, 250),
    seatAt: (x, z) => { let b = null, bd = 0.6; for (const q of seats) { const dd = Math.hypot(q.x - x, q.z - z); if (dd < bd) { bd = dd; b = q; } } return b; },
    inRing: (x, z) => inBounds({ x, z }, rooms.ring),
    toast: folToast,
    changed: () => { if (state.member && $('#detail').classList.contains('open')) renderMemberDetail(state.member); },
  }));
}
// Âm thanh tương tác (src/socialSfx.js): hai người trong cuộc nghe đủ (vol 1), người đứng ≤ 6 m tới người làm và không đang chơi
// game nghe nhỏ (0,35); xa hơn không nghe. `near` = false thì chỉ người trong cuộc nghe.
function soPlay(name, actor, other, arg, near = true) {
  const mine = actor === me || other === me;
  if (!mine && (!near || !me || inGame() || me.ch.root.position.distanceTo(actor.ch.root.position) > 6)) return;
  socialSound(name, mine, mine ? 1 : 0.35, arg);
}
function onAction(kind, actor, other) {
  const t = clock.elapsedTime;
  if (['gesture', 'kiss', 'hug_ask'].includes(kind) && !isOnline(other)) {
    if (actor === me) showBubble(me, `${other.def.name} không trực tuyến`, t, 3, true);
    return;
  }
  if (kind === 'gesture') { startGesture(actor, other); showBubble(actor, '🖐️💢', t, 3); showBubble(other, '😵', t, 3); soPlay('soPat', actor, other, other === me); return; }
  if (kind === 'kiss') {
    actor.gesture = { t0: t, target: other, role: 'kisser', dur: KISS_TIME };
    other.gesture = { t0: t, target: actor, role: 'kissed', dur: KISS_TIME };
    showBubble(actor, '💋', t, 3); showBubble(other, '😳❤️', t, 3);
    soPlay('soKiss', actor, other, other === me);
    return;
  }
  if (kind === 'hug_ask') {
    showBubble(actor, '🤗❓', t, HUG_WAIT_MS / 1000);
    if (actor === me) {
      soPlay('soHugSent', actor, other, 0, false);
      const w = hugWait = { target: other };
      refreshActPanel();
      setTimeout(() => { if (hugWait === w) { hugWait = null; refreshActPanel(); showBubble(me, `😶 ${other.def.name} lơ bạn rồi`, clock.elapsedTime, 3, true); } }, HUG_WAIT_MS + 1500);
    }
    if (other === me) showHugAsk(actor);
    return;
  }
  // hug / hug_no: actor = người được mời trả lời, other = người đã mời.
  // Trả lời xong thì dọn trạng thái chờ; cũng dọn khi hai người mời nhau cùng lúc (mình vừa trả lời đúng người mình đang mời).
  if (hugWait && (other === me || (actor === me && hugWait.target === other))) { hugWait = null; refreshActPanel(); }
  if (actor === me || (other === me && hugAsk?.from === actor)) closeHugAsk();
  if (kind === 'hug') {
    other.gesture = { t0: t, target: actor, role: 'hug', dur: HUG_TIME };
    actor.gesture = { t0: t, target: other, role: 'hug', dur: HUG_TIME };
    // Người mời đang đứng thì bước sát vào ôm (máy người mời gửi vị trí mới lên server).
    if (other.free && !other.sitting && !(other === me && walkLocked)) {
      other.remote = null;
      if (other === me) me.autoTarget = null;
      const from = other.ch.root.position.clone(), tp = actor.ch.root.position;
      const dir = from.clone().sub(tp).setY(0);
      if (dir.length() > HUG_GAP && dir.length() < HUG_REACH) other.gesture.approach = { from, to: tp.clone().setY(from.y).add(dir.normalize().multiplyScalar(HUG_GAP)) };
    }
    showBubble(actor, '🤗', t, 3); showBubble(other, '🥰', t, 3);
    soPlay('soHug', actor, other, other.gesture.approach ? HUG_TIME * 0.3 : 0.1); // khớp lúc chạm: bước sát xong ở 30 % HUG_TIME
  } else {
    actor.gesture = { t0: t, target: other, role: 'snub', dur: SNUB_TIME };
    other.gesture = { t0: t, target: actor, role: 'sad', dur: SNUB_TIME };
    showBubble(actor, `😏 Chê ${other.def.name.split(' ').slice(-1)[0]}!`, t, 3, true); showBubble(other, '💔', t, 3);
    if (actor === me || other === me) socialSound('soSnub', true, other === me ? 1 : 0.5); // người gần không nghe
  }
}
// Hộp hỏi "X muốn ôm bạn" cho người được mời, tự đóng sau HUG_WAIT_MS.
function showHugAsk(from) {
  closeHugAsk();
  const el = document.createElement('div');
  el.className = 'hug-ask';
  el.innerHTML = `<span>🤗 <b>${esc(from.def.name)}</b> muốn ôm bạn</span><button class="yes">🤗 Ôm lại</button><button class="no">😏 Chê</button><i style="animation-duration:${HUG_WAIT_MS}ms"></i>`;
  const close = () => { if (hugAsk?.el === el) closeHugAsk(); }; // chỉ đóng đúng hộp này (lời mời khác có thể đã thay chỗ)
  const answer = async (kind) => {
    el.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try { await chat.sendGesture(from.def.name, kind); close(); } catch (err) {
      const msg = String(err?.data ?? err?.message ?? err).replace(/^.*ConvexError:\s*/, '');
      // Bị chặn vì gửi dồn (vừa chat xong) thì cho bấm lại; lỗi khác (hết hạn…) thì đóng.
      if (/chậm lại/.test(msg)) { el.querySelectorAll('button').forEach((b) => { b.disabled = false; }); return; }
      close();
      showBubble(me, msg.slice(0, 60), clock.elapsedTime, 3, true);
    }
  };
  el.querySelector('.yes').onclick = () => answer('hug');
  el.querySelector('.no').onclick = () => answer('hug_no');
  document.body.appendChild(el);
  socialSound('soHugAsk', true, 1, 0, true); // tab ẩn vẫn kêu một lần + đổi tiêu đề tab tới khi trả lời / hết giờ
  const title = document.hidden ? document.title : null;
  if (title != null) document.title = '🤗 Có người muốn ôm bạn';
  hugAsk = { el, from, title, timer: setTimeout(() => { if (hugAsk?.el === el) closeHugAsk(); }, HUG_WAIT_MS) };
}
function closeHugAsk() {
  if (!hugAsk) return;
  clearTimeout(hugAsk.timer);
  hugAsk.el.remove();
  if (hugAsk.title != null) document.title = hugAsk.title;
  hugAsk = null;
}
function startGesture(actor, target) {
  const t0 = clock.elapsedTime;
  actor.gesture = { t0, target, role: 'actor' };
  target.gesture = { t0, target: actor, role: 'target' };
  // Văng ra xa: chỉ khi nạn nhân đang đứng / ngồi ghế (đang ngồi bàn làm việc thì chỉ giật mình).
  const meBusy = (target === me && (walkLocked || games().some((g) => g.game.active))) || !!target.dive; // đang nhảy cầu: chỉ giật mình, không văng
  if ((target.free || target.sitting) && !meBusy) {
    standUp(target);
    target.autoTarget = null;
    target.remote = null;
    const from = target.ch.root.position.clone();
    const dir = from.clone().sub(actor.ch.root.position).setY(0);
    if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1);
    dir.normalize();
    // Trượt từng bước nhỏ để không nhảy xuyên qua tường kính mỏng.
    let to = from.clone();
    for (let d = 0; d < PAT_PUSH; d += 0.1) {
      const next = nav.slide(to, to.clone().add(dir.clone().multiplyScalar(0.1)));
      if (next.distanceToSquared(to) < 1e-6) break;
      to = next;
    }
    if (target === me && document.hidden) {
      // Tab ẩn không chạy animation: áp vị trí ngay và báo server.
      me.ch.root.position.copy(to); leaveSeat(me); sendPosition(true);
    } else target.gesture.knock = { from, to };
  }
}
function applyGesture(m, t) {
  const k = (t - m.gesture.t0) / (m.gesture.dur ?? PAT_TIME);
  if (k >= 1) {
    if (m.gesture.approach && m === me) sendPosition(true);
    m.ch.spine.rotation.x = m.ch.spine.rotation.z = 0; // vài tư thế nền (PM, HoP ngồi bàn) không tự đặt lại các trục này
    if (m.sitting) m.ch.root.rotation.y = m.sitting.rot; // ngồi ghế / máy tập: giữ đúng hướng ghế
    m.gesture = null;
    return;
  }
  const other = m.gesture.target;
  // Đang đứng thì quay về phía người kia; đang ngồi ghế / máy tập (xe đạp, máy chạy…) thì giữ hướng ghế, không xoay ngược khỏi máy.
  if (m.free && !m.sitting) {
    const d = other.ch.root.position.clone().sub(m.ch.root.position);
    if (d.lengthSq() > 0.01) turnTowards(m.ch.root, Math.atan2(d.x, d.z), 0.1);
  }
  const w = THREE.MathUtils.smoothstep(k, 0, 0.2) * (1 - THREE.MathUtils.smoothstep(k, 0.8, 1));
  const L = THREE.MathUtils.lerp;
  const knock = m.gesture.knock;
  if (knock && !knock.done) {
    // Bị tát: trượt ra xa trong 0.5s đầu, nảy nhẹ lên rồi đáp xuống; xong thì trả lại quyền điều khiển.
    const kk = THREE.MathUtils.clamp((k - 0.15) / 0.35, 0, 1), e = 1 - (1 - kk) * (1 - kk);
    m.ch.root.position.lerpVectors(knock.from, knock.to, e);
    m.ch.pelvis.position.y = m.ch.H + Math.sin(kk * Math.PI) * 0.35;
    if (kk >= 1) {
      knock.done = true;
      m.ch.pelvis.position.y = m.ch.H;
      if (m === me) { leaveSeat(me); sendPosition(true); }
    }
  }
  const ap = m.gesture.approach;
  if (ap) { const e = THREE.MathUtils.smoothstep(k, 0, 0.3); m.ch.root.position.lerpVectors(ap.from, ap.to, e); }
  const { role } = m.gesture, ch = m.ch;
  if (role === 'actor') {
    const arm = ch.armR, stroke = Math.sin(k * Math.PI * 6) * 0.12;
    arm.sh.rotation.set(L(arm.sh.rotation.x, -1.45, w), L(arm.sh.rotation.y, 0, w), L(arm.sh.rotation.z, 0.35 + stroke, w));
    arm.el.rotation.x = L(arm.el.rotation.x, -0.35, w);
    ch.head.rotation.z = L(ch.head.rotation.z, -0.12, w);
  } else if (role === 'hug') {
    // Ôm: hai tay vòng ra trước rồi khép lại sau lưng người kia, người hơi đổ về trước, lắc lư nhẹ.
    const sway = Math.sin(k * Math.PI * 4) * 0.08;
    for (const [arm, sd] of [[ch.armL, 1], [ch.armR, -1]]) {
      arm.sh.rotation.set(L(arm.sh.rotation.x, -1.35, w), L(arm.sh.rotation.y, 0, w), L(arm.sh.rotation.z, -sd * 0.55, w));
      arm.el.rotation.x = L(arm.el.rotation.x, -0.9, w);
    }
    ch.spine.rotation.x = L(ch.spine.rotation.x, 0.14, w);
    ch.spine.rotation.z = L(ch.spine.rotation.z, sway, w);
    ch.head.rotation.z = L(ch.head.rotation.z, 0.22, w);
  } else if (role === 'kisser') {
    // Hôn lén: kiễng chân, rướn người tới, nghiêng đầu "chụt" một cái rồi rút về.
    const peck = Math.sin(THREE.MathUtils.clamp((k - 0.15) / 0.6, 0, 1) * Math.PI);
    ch.spine.rotation.x = L(ch.spine.rotation.x, 0.38 * peck, w);
    ch.head.rotation.x = L(ch.head.rotation.x, 0.15 * peck, w);
    ch.head.rotation.z = L(ch.head.rotation.z, -0.25, w);
    ch.armL.sh.rotation.x = L(ch.armL.sh.rotation.x, 0.5, w); // tay giấu sau lưng
    ch.armR.sh.rotation.x = L(ch.armR.sh.rotation.x, 0.5, w);
    if (m.free && !m.sitting) ch.pelvis.position.y = ch.H + 0.06 * peck;
  } else if (role === 'kissed') {
    // Bị hôn: giật mình ngửa ra sau rồi ôm má.
    const jolt = THREE.MathUtils.smoothstep(k, 0.3, 0.45);
    ch.head.rotation.x = L(ch.head.rotation.x, -0.25 * jolt, w);
    ch.head.rotation.z = L(ch.head.rotation.z, 0.15 + Math.sin(k * Math.PI * 5) * 0.06, w);
    ch.armL.sh.rotation.set(L(ch.armL.sh.rotation.x, -2.2 * jolt, w), ch.armL.sh.rotation.y, L(ch.armL.sh.rotation.z, -0.35 * jolt, w));
    ch.armL.el.rotation.x = L(ch.armL.el.rotation.x, -1.1 * jolt, w);
  } else if (role === 'snub') {
    // Chê: lắc đầu, giơ tay chặn, ngả người ra sau.
    ch.head.rotation.y = L(ch.head.rotation.y, Math.sin(k * Math.PI * 6) * 0.45, w);
    ch.head.rotation.x = L(ch.head.rotation.x, -0.15, w);
    ch.armR.sh.rotation.set(L(ch.armR.sh.rotation.x, -1.5, w), L(ch.armR.sh.rotation.y, 0, w), L(ch.armR.sh.rotation.z, 0.1, w));
    ch.armR.el.rotation.x = L(ch.armR.el.rotation.x, -0.15, w);
    ch.spine.rotation.x = L(ch.spine.rotation.x, -0.12, w);
  } else if (role === 'sad') {
    // Bị chê: cúi gằm mặt, buông thõng vai.
    ch.head.rotation.x = L(ch.head.rotation.x, 0.4, w);
    ch.spine.rotation.x = L(ch.spine.rotation.x, 0.12, w);
    for (const arm of [ch.armL, ch.armR]) arm.sh.rotation.x = L(arm.sh.rotation.x, 0.1, w);
  } else {
    m.ch.head.rotation.z = L(m.ch.head.rotation.z, 0.3 + Math.sin(k * Math.PI * 4) * 0.05, w);
    m.ch.head.rotation.x = L(m.ch.head.rotation.x, -0.08, w);
  }
}

// Ghế đẩy tạ: có người nằm đẩy (seat pose 'lift' đúng ghế) thì thanh tạ nằm giữa hai bàn tay, lên xuống theo nhịp tay;
// không ai tập thì gác lại trên giá. Suy từ tư thế nên máy người khác cũng thấy.
const _hand = new THREE.Vector3(), _hand2 = new THREE.Vector3();
function updateBenchBars() {
  for (const bench of rooms.benches || []) {
    const bar = bench.userData.bar;
    const lifter = members.find((m) => m.sitting?.pose === 'lift' && Math.hypot(m.sitting.x - bench.position.x, m.sitting.z - bench.position.z) < 0.4);
    if (!lifter) { if (bar.position.y !== BENCH_BAR_Y) { bar.position.set(0, BENCH_BAR_Y, -0.5); } continue; }
    lifter.ch.root.updateMatrixWorld(true);
    lifter.ch.armL.el.localToWorld(_hand.set(0, -0.3, 0));
    lifter.ch.armR.el.localToWorld(_hand2.set(0, -0.3, 0));
    bench.worldToLocal(_hand.add(_hand2).multiplyScalar(0.5));
    bar.position.set(0, _hand.y + 0.02, _hand.z);
  }
}

function turnTowards(root, target, dt) {
  const diff = Math.atan2(Math.sin(target - root.rotation.y), Math.cos(target - root.rotation.y));
  root.rotation.y += diff * Math.min(1, dt * 10);
}

// Giải phóng bộ nhớ GPU của một cây object đã gỡ khỏi scene: geometry, material, skeleton (boneTexture của SkinnedMesh).
// Geometry / material còn được object khác trong scene dùng (vd material tô màu đỉnh dùng chung của các ly cà phê) thì giữ lại.
function disposeTree(root) {
  const geos = new Set(), mats = new Set(), skels = new Set();
  root.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
    if (o.material) for (const mt of [].concat(o.material)) mats.add(mt);
    if (o.skeleton) skels.add(o.skeleton);
  });
  scene.traverse((o) => {
    if (o.geometry) geos.delete(o.geometry);
    if (o.material) for (const mt of [].concat(o.material)) mats.delete(mt);
  });
  for (const g of geos) g.dispose();
  for (const mt of mats) mt.dispose();
  for (const sk of skels) sk.dispose();
}

// Dựng lại nhân vật theo avatar mới, giữ nguyên vị trí, tư thế và các nhãn trên đầu.
function rebuildCharacter(m, avatar) {
  const keepHead = m.swimming ? 1.45 : m.sitting?.pose === 'lift' ? m.sitting.h + 0.5 : null;
  m.puffs = null; // khói gắn vào đầu cũ: bỏ cùng nhân vật cũ (disposeTree), tạo lại cho nhân vật mới
  const old = m.ch;
  const ch = createCharacter(m.def, m.role, { seated: !m.seat.stand, avatar });
  ch.phase = old.phase;
  ch.root.position.copy(old.root.position);
  ch.root.rotation.copy(old.root.rotation);
  if (old.standing !== ch.standing) setStanding(ch, old.standing);
  if (m.sitting) { if (STAND_POSES.includes(m.sitting.pose)) { setStanding(ch, true); ch.lean = m.sitting.lean ?? null; } else { setStanding(ch, false, m.sitting.h); applyLie(ch, m.sitting); } } // giữ nguyên tư thế khi đổi avatar
  for (const child of [...old.root.children]) if (child.isCSS2DObject) ch.root.add(child);
  scene.remove(old.root);
  scene.add(ch.root);
  disposeTree(old.root);
  ch.hit.userData.member = m;
  hitMeshes[hitMeshes.indexOf(old.hit)] = ch.hit;
  const mi = mugHits.indexOf(old.handMug.userData.hit);
  if (mi >= 0) {
    ch.handMug.userData.hit.userData.member = m;
    mugHits[mi] = ch.handMug.userData.hit;
  }
  m.ch = ch;
  m.avatar = avatar;
  if (keepHead != null) ch.headTop = keepHead; // đang bơi / nằm đẩy tạ: giữ nhãn thấp
  if (m.swimming) swimHit(ch, true);
  placeLabels(m);
  if (!xmDuoLoad && typeof avatar?.outfit === 'string' && avatar.outfit.startsWith('xm-')) loadDuo(); // 💞 có người mặc đồ Noel: nạp chunk đồ đôi
}

// Gửi vị trí của mình. Có relay (Cloudflare) thì gửi qua relay ~8 lần/giây (miễn phí, không tốn Convex) và chỉ ghi mốc
// vào Convex tối đa mỗi CHECKPOINT_MS, hoặc ngay khi đổi trạng thái ngồi/đứng (atSeat, sit); lần dừng bị bỏ qua thì ghi bù
// khi hết CHECKPOINT_MS (mốc dùng để vào lại app còn đứng đúng chỗ, và cho client đang dùng đường dự phòng).
// Không có relay thì gửi Convex tối đa ~2,5 lần/giây: mỗi lần gửi làm mọi tab đang theo dõi people:positions phải đọc lại,
// nên thưa hơn thì Convex đỡ tốn. Người xem đuổi theo điểm mới nhất (updateRemote).
// Có cấu hình relay mà relay đang rớt (hết hạn mức Cloudflare, mạng chặn...): chế độ tiết kiệm, gửi Convex tối đa mỗi
// FALLBACK_SEND_EVERY và đọc vị trí người khác bằng cách hỏi lại mỗi FALLBACK_POLL_MS thay vì onUpdate.
const SEND_EVERY = 400, RELAY_SEND_EVERY = 250, CHECKPOINT_MS = 10_000, FALLBACK_SEND_EVERY = 5000, FALLBACK_POLL_MS = 15_000;
// Relay có 'posv': gửi theo sự kiện, tin kèm chuyển động để máy khác tự đi tiếp
// - đi phím: v = [vx, vz]; gửi khi bắt đầu / dừng, khi vận tốc đổi > POS_DV m/s, khi chỗ thật lệch chỗ máy khác ngoại suy > POS_ERR m, và nhịp POS_KEY_BEAT;
// - tự đi theo A*: path (≤ POS_PATH_SEND điểm còn lại) + spd; gửi khi đổi đường / tốc độ, khi lệch > 2·POS_ERR, và nhịp POS_PATH_BEAT;
// - đứng yên: không gửi (chỉ HEARTBEAT). Hai tin cách nhau ≥ POS_MIN_GAP. Tab ẩn thì không có khung hình nên cũng không gửi.
// Relay cũ (không 'posv'): gửi đều mỗi RELAY_SEND_EVERY như trước.
const POS_MIN_GAP = 120, POS_KEY_BEAT = 1000, POS_PATH_BEAT = 1800, POS_ERR = 0.25, POS_DV = 0.6, POS_PATH_SEND = 32; // (qua vận hành): mượt hơn, tin walk tăng ≤ 50 %; ngưỡng 70 % vẫn giãn nhịp (slow)
// Ngoại suy tối đa: đi phím 3,2 s (> nhịp gấp đôi khi relay ≥ 70 %), theo đường thì tới hết đường (tối đa 10 s). Ngắn hơn nhịp thì chỗ đoán dừng sớm, lệch vượt ngưỡng là phải gửi trước nhịp.
const POS_V_EXTRAP = 3.2, POS_PATH_EXTRAP = 10;
const r2 = (n) => Math.round(n * 100) / 100;
// Điểm cách đầu đường gấp khúc `poly` ([{x, z}…]) một quãng `dist` (quá cuối thì là điểm cuối) + hướng đoạn đó.
function pointAlong(poly, dist) {
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1], b = poly[i], l = Math.hypot(b.x - a.x, b.z - a.z);
    if (dist <= l || i === poly.length - 1) { const k = l > 1e-6 ? Math.min(1, dist / l) : 1; return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, dx: b.x - a.x, dz: b.z - a.z }; }
    dist -= l;
  }
  return { x: poly[0].x, z: poly[0].z, dx: 0, dz: 0 };
}
const polyLen = (poly, upTo = poly.length) => { let l = 0; for (let i = 1; i < upTo; i++) l += Math.hypot(poly[i].x - poly[i - 1].x, poly[i].z - poly[i - 1].z); return l; };
var lastActSent = null; // eslint-disable-line no-var -- var: follow (src/follow.js) có thể đọc trước dòng này
let sentMotion = null, lastStill = '', lastStillAt = 0; // chuyển động trong tin relay gần nhất: { v } | { path, spd, id, poly } kèm x, z, t; null = tin đứng yên
// Có cần gửi tin chuyển động mới không (máy khác đang đoán sai / sắp hết nhịp)?
function motionChanged(t) {
  const mo = me.motion, s = sentMotion, p = me.ch.root.position;
  if (t - lastSent < POS_MIN_GAP) return false;
  if (!mo) return !!s;
  if (!s || !!mo.v !== !!s.v) return true;
  const tau = (t - s.t) / 1000, slow = budgetLevel(session.relay) >= 1 ? 2 : 1; // relay gần hết hạn mức: nhịp thưa gấp đôi
  if (mo.v) {
    if (t - s.t >= POS_KEY_BEAT * slow) return true;
    if (Math.hypot(mo.v[0] - s.v[0], mo.v[1] - s.v[1]) > POS_DV) return true;
    const tv = Math.min(tau, POS_V_EXTRAP);
    return Math.hypot(p.x - (s.x + s.v[0] * tv), p.z - (s.z + s.v[1] * tv)) > POS_ERR;
  }
  if (mo.id !== s.id || Math.abs(mo.spd - s.spd) > 0.3 || t - s.t >= POS_PATH_BEAT * slow) return true;
  const q = pointAlong(s.poly, s.spd * Math.min(tau, POS_PATH_EXTRAP));
  return Math.hypot(p.x - q.x, p.z - q.z) > POS_ERR * 2;
}
let lastSent = 0, lastCheckpoint = -Infinity, lastCheckpointState = '', checkpointTimer = null, sentMoving = false, moveIntent = false;
function checkpoint(pos) {
  lastCheckpoint = performance.now();
  lastCheckpointState = `${pos.atSeat}|${pos.sit}`;
  clearTimeout(checkpointTimer);
  checkpointTimer = null;
  session.client.mutation('people:move', { token: session.token, ...pos }).catch(() => {});
}
// now = true: dịch chuyển (vào bàn game) -> ghi Convex ngay, không chờ CHECKPOINT_MS.
function sendPosition(force = false, now = false) {
  if (mePassive) return; // tab khác cùng tài khoản đang điều khiển: tab này không gửi relay / không ghi Convex
  const t = performance.now();
  const relay = session.relay?.connected ? session.relay : null;
  const evented = !!relay?.has('posv');
  if (evented) { if (!force && !motionChanged(t)) return; }
  else if (!force && t - lastSent < (relay ? (budgetLevel(relay) >= 1 ? BUDGET.posEveryMs : RELAY_SEND_EVERY) : session.relay ? FALLBACK_SEND_EVERY : SEND_EVERY)) return; // relay gần hết hạn mức: gửi thưa (src/budget.js)
  lastSent = t;
  const p = me.ch.root.position;
  // Convex không nhận giá trị undefined -> chỉ gửi sitH khi đang ngồi ghế.
  const pos = { x: p.x, z: p.z, rot: me.ch.root.rotation.y, atSeat: !me.free, ...(me.sitting ? { sit: true, sitH: me.sitting.h } : { sit: false }) };
  if (!relay) return checkpoint(pos);
  const mo = evented && !now && me.free && !me.sitting && me.motion?.frame === frameNo ? me.motion : null; // chỉ chuyển động của khung đang chạy; dịch chuyển (now) thì không
  let extra = {};
  if (mo?.v) extra = { v: [r2(mo.v[0]), r2(mo.v[1])] };
  else if (mo?.path) {
    const pts = mo.path.slice(0, POS_PATH_SEND);
    extra = { path: pts.flatMap((q) => [r2(q.x), r2(q.z)]), spd: r2(mo.spd) };
  }
  if (me.act) extra.act = me.act; // quest bơi (gym 3.7h): kiểu bơi / sự kiện cho máy khác; chỉ đi relay, không ghi Convex
  const still = !mo && `${r2(pos.x)},${r2(pos.z)},${r2(pos.rot)},${pos.atSeat},${pos.sit},${pos.sitH ?? ''},${me.act || ''}`;
  if (evented && still && still === lastStill && t - lastStillAt < 30_000) return; // tin đứng yên y hệt tin trước (vd. vừa ngồi xong rồi khung sau báo dừng): bỏ; nhịp tim 45 s vẫn đi
  if (still) { lastStill = still; lastStillAt = t; } else lastStill = '';
  relay.send({ t: 'pos', ...pos, ...extra });
  lastActSent = me.act || null; // 👣 tin dừng của lượt đi theo: chỉ gửi thêm khi act fol đã đi mà đang đứng yên (followSendStop)
  lastSentPos = pos; // relay nhắc lại đúng tin này khi tab khác cùng tên đóng (multiTabSync)
  sentMotion = !mo ? null : mo.v ? { v: extra.v, x: p.x, z: p.z, t } : { path: true, spd: extra.spd, id: mo.id, x: p.x, z: p.z, t, poly: [{ x: p.x, z: p.z }, ...mo.path.slice(0, POS_PATH_SEND)] };
  if (now || `${pos.atSeat}|${pos.sit}` !== lastCheckpointState || t - lastCheckpoint >= CHECKPOINT_MS) return checkpoint(pos);
  // Lần dừng chưa kịp ghi mốc Convex: ghi bù khi hết CHECKPOINT_MS (chỉ Convex; relay đã có tin dừng, gửi lại là tốn thêm một tin).
  if (force && !checkpointTimer) checkpointTimer = setTimeout(() => { checkpointTimer = null; if (!me.free) return; const q = me.ch.root.position; checkpoint({ x: q.x, z: q.z, rot: me.ch.root.rotation.y, atSeat: false, ...(me.sitting ? { sit: true, sitH: me.sitting.h } : { sit: false }) }); }, CHECKPOINT_MS - (t - lastCheckpoint));
}

// Mỗi frame: điều khiển nhân vật của mình. Trả về true nếu đang bước đi.
function updateMe(dt) {
  me.motion = null; // chuyển động khung này (gửi kèm tin relay 'posv'): { v } đi phím | { path, spd, id } tự đi A*
  if (me.dive) { keys.clear(); me.autoTarget = null; me.speedMul = 1; return false; } // đang nhảy cầu: không điều khiển
  if (snowGate?.frozen()) { me.autoTarget = null; return false; } // ⛄ đang bị đóng băng: đứng im (Space đập băng, src/season/snow.js)
  // Tốc độ đi / chạy / bơi; me.speedMul đuổi theo hệ số chạy đều trong RUN_RAMP giây (dừng thì về 1 ngay).
  const speedNow = (run, fast) => { // fast: hệ số chạy nhanh của lệnh đi (gym: bấm trạm trong thẻ = ×2,5)
    const want = fast && !walkLocked && !me.swimming ? fast : run && !walkLocked && !fight?.game.active ? (me.swimming ? SWIM_RUN : RUN_MULT) : 1;
    const cur = me.speedMul ?? 1, rate = ((RUN_MULT - 1) / RUN_RAMP) * dt;
    me.speedMul = want > cur ? Math.min(want, cur + rate) : want;
    me.speedTarget = WALK_SPEED * (me.swimming ? SWIM_SPEED : 1) * want; // tốc độ sẽ đạt (gửi máy khác, khỏi gửi lại khi đang tăng tốc)
    return WALK_SPEED * (me.swimming ? SWIM_SPEED : 1) * me.speedMul;
  };
  let ix = 0, iz = 0;
  for (const k of keys) { ix += MOVE[k][0]; iz += MOVE[k][1]; }
  if (!ix && !iz && !me.autoTarget) moveIntent = false; // thả phím / tới nơi: lần đi kế tiếp là "bắt đầu đi" (bật camFollow)
  const pos = me.ch.root.position;
  // ☁️ Thang cuốn Đảo Đền ("thang di chuyển, người đứng yên, thang đưa người đi"): bước vào vùng phiến là NEO vào phiến dưới chân —
  // vị trí mỗi khung = DEN.ridePos(neo, giờ chung) (cùng hàm vẽ phiến nên đứng cố định trên một phiến), dáng đứng, không quay, phím / lệnh đi chờ tới đích.
  // Tới đích tự bước xuống (denOff, tới khi ra khỏi làn) rồi mới đi tiếp. Gửi đúng 1 tin lúc lên phiến + 1 tin lúc bước xuống xong (máy khác tự tính đường chở theo giờ).
  const denT = Date.now() / 1000;
  if (me.denAnchor && (me.sitting || me.swimming || fight?.game.active || Math.hypot(pos.x - me.denAnchor.lx, pos.z - me.denAnchor.lz) > 0.5)) me.denAnchor = null; // bị dịch chuyển / ngồi / vào đài: thôi neo
  if (!me.denAnchor && !me.denOff && !me.sitting && !me.swimming && DEN.near(pos.x, pos.z)) {
    const a = DEN.board(pos.x, pos.z, denT);
    if (a) { a.rot = me.ch.root.rotation.y; me.denAnchor = a; me.speedMul = 1; sentMoving = false; sendPosition(true); }
  }
  me.denRide = !!me.denAnchor;
  const camBy = (before) => { if (!garden?.modal) { const mv = pos.clone().sub(before); controls.target.add(mv); camera.position.add(mv); } };
  if (me.denAnchor) {
    const a = me.denAnchor, rp = DEN.ridePos(a, denT), before = pos.clone();
    pos.x = rp.x; pos.z = rp.z; a.lx = rp.x; a.lz = rp.z; a.lt = denT; // lt: giờ của khung (QA so với phiến)
    me.ch.root.rotation.y = a.rot;
    camBy(before);
    if (rp.done) { me.denAnchor = null; me.denOff = { t0: denT }; }
    return false; // đứng yên trên phiến: không dáng đi
  }
  if (me.denOff) {
    const dir = DEN.offDir(pos.x, pos.z);
    if (dir && (me.denOff.stuck ?? 0) < 0.4 && denT - me.denOff.t0 < 6) { // kẹt (không nhích) 0,4 s hoặc quá 6 s: trả điều khiển (ngoài vùng phiến nên không neo lại)
      const before = pos.clone(), sp = WALK_SPEED * dt;
      pos.copy(nav.slide(before, new THREE.Vector3(before.x + dir[0] * sp, 0, before.z + dir[1] * sp)));
      if (pos.distanceToSquared(before) < 1e-6) me.denOff.stuck = (me.denOff.stuck ?? 0) + dt;
      turnTowards(me.ch.root, Math.atan2(dir[0], dir[1]), dt);
      camBy(before);
      return true; // bước xuống: dáng đi
    }
    me.denOff = null;
    const tg = me.autoTarget, onLane = (q) => { const k = DEN.region(q.x, q.z); return k === 'up' || k === 'dn'; };
    if (tg?.path) { while (tg.path.length > 1 && onLane(tg.path[0])) tg.path.shift(); if (onLane(tg.path[0])) me.autoTarget = null; } // phần đường dọc làn đã được chở xong
    sentMoving = false; sendPosition(true);
  }
  let step = null;
  if (ix || iz) {
    if (followCtl?.on) followCtl.stop('key'); // 👣 bấm phím đi: thôi đi theo (act bỏ trước tin v của khung này)
    me.autoTarget = null;
    camAnim = null;
    // Hướng đi theo góc nhìn camera: W = đi "vào trong" màn hình.
    const fwd = new THREE.Vector3(controls.target.x - camera.position.x, 0, controls.target.z - camera.position.z).normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    step = fwd.multiplyScalar(iz).add(right.multiplyScalar(ix));
    if (step.lengthSq() < 1e-6) return false;
    step.normalize().multiplyScalar(speedNow(shiftHeld) * dt);
    standUp(me);
    leaveSeat(me);
  } else if (me.autoTarget && walkLocked) {
    me.autoTarget = null; // vào game (bị khoá đi) giữa đường: thôi đi tiếp, không để nhân vật bỏ bàn game mà đi
  } else if (me.autoTarget) {
    const tg = me.autoTarget;
    // Đang đi tới ghế / máy tập mà người khác vào trước: thôi luôn, không đi tới chen (người đang ngồi còn chặn lối, sẽ kẹt).
    if (tg.sitOn && seatTaken(tg.sitOn)) { me.autoTarget = null; showBubble(me, `${tg.sitOn.name} vừa có người ngồi mất rồi`, clock.elapsedTime, 2.2, true); return false; }
    // Tìm đường một lần (A* qua cửa, vòng qua bàn ghế), rồi đi theo từng điểm.
    if (!tg.path) {
      tg.path = navPath(pos, new THREE.Vector3(tg.x, 0, tg.z)) || [new THREE.Vector3(tg.x, 0, tg.z)];
      let len = 0, prev = pos;
      for (const p of tg.path) { len += Math.hypot(p.x - prev.x, p.z - prev.z); prev = p; }
      if (len > AUTO_RUN_M) tg.run = true; // đường xa: tự chạy
    }
    while (tg.path.length > 1 && Math.hypot(tg.path[0].x - pos.x, tg.path[0].z - pos.z) < 0.15) tg.path.shift(); // so trên mặt sàn (đang bơi thì y khác 0)
    const wp = tg.path[0];
    const to = new THREE.Vector3(wp.x - pos.x, 0, wp.z - pos.z);
    if (tg.path.length === 1 && to.length() < 0.08) {
      me.autoTarget = null;
      if (tg.sit) { sitDown(me); sendPosition(true); }
      else if (tg.sitOn) { sitOn(me, tg.sitOn); sendPosition(true); } // chỗ đã có người thì đã huỷ từ lúc còn đi (đầu nhánh)
      else if (tg.act) {
        // Người kia đã đi chỗ khác trong lúc mình đi tới: đuổi theo thêm tối đa 2 lần rồi thôi (không gửi vào khoảng không).
        const { type, target, tries = 0 } = tg.act, tp = target.ch.root.position;
        if (pos.distanceTo(tp) > ACT[type].range + 0.5) {
          if (tries < 2) actRequest(type, target, tries + 1);
          else showBubble(me, `${target.def.name} đi xa rồi`, clock.elapsedTime, 2, true);
        } else { me.ch.root.rotation.y = Math.atan2(tp.x - pos.x, tp.z - pos.z); doAct(type, target); }
      }
      else if (tg.rot != null) me.ch.root.rotation.y = tg.rot;
      if (tg.open) tg.open();
      return false;
    }
    standUp(me);
    leaveSeat(me);
    step = to.clampLength(0, speedNow(tg.run, tg.fast) * dt);
  }
  if (!step) {
    me.speedMul = 1;
    if (sentMoving && !followCtl?.holdStop()) { sentMoving = false; sendPosition(true); } // 👣 đi theo: tới cuối đường mà người kia còn đi thì chờ đường mới thay tin dừng (src/follow.js)
    return false;
  }
  const before = pos.clone();
  const wanted = before.clone().add(step);
  // Tự đi theo đường A* thì không cần trượt; đi bằng phím thì chạm tường / đồ đạc sẽ trượt dọc cạnh.
  // Bước dài (chạy, khung hình thưa) chia thành đoạn ≤ 0,3 cho slide, để một bước không nhảy qua được tường mỏng.
  let next = wanted;
  if (!me.autoTarget) {
    const n = Math.ceil(step.length() / 0.3), part = step.clone().divideScalar(n);
    next = before;
    for (let i = 0; i < n; i++) next = nav.slide(next, next.clone().add(part));
  }
  // Không đi xuyên người khác: bị đẩy ra ngoài bán kính PERSON_R quanh họ (trừ khi kẹt lâu thì tạm cho lách qua).
  const tNow = clock.elapsedTime;
  if (!(me.pushIgnoreUntil > tNow)) {
    let pushed = false;
    for (const o of members) {
      if (o === me) continue;
      const op = o.ch.root.position, dx = next.x - op.x, dz = next.z - op.z, d = Math.hypot(dx, dz);
      if (d < PERSON_R && d > 1e-4) { next = new THREE.Vector3(op.x + (dx / d) * PERSON_R, 0, op.z + (dz / d) * PERSON_R); pushed = true; }
    }
    if (pushed) {
      if (nav.hits(next.x, next.z, 0.3)) next = nav.slide(before, next);
      me.pushStuckT = me.pushStuckT ?? tNow;
      if (tNow - me.pushStuckT > 1.5 && next.distanceTo(before) < step.length() * 0.3) me.pushIgnoreUntil = tNow + 2; // kẹt >1.5s: lách qua
    } else me.pushStuckT = null;
  }
  pos.copy(next);
  pos.x = THREE.MathUtils.clamp(pos.x, WORLD.x0 + 0.4, ALL.x1 - 0.4);
  pos.z = THREE.MathUtils.clamp(pos.z, ALL.z0 + 0.4, WORLD.z1 - 0.4); // WORLD.z1: Đảo Đền phía nam vườn (ngoài dải đó nav đã chặn)
  if (pos.distanceToSquared(before) < 1e-8) { if (sentMoving) { sentMoving = false; sendPosition(true); } return false; }
  turnTowards(me.ch.root, Math.atan2(step.x, step.z), dt);
  // Camera đi theo nhân vật (dịch cùng bước đi; phần còn lệch khỏi giữa màn hình được kéo dần về trong tick).
  const moved = pos.clone().sub(before);
  if (!garden?.modal) { // màn Đồng hành (Vườn Pet): camera do vườn giữ trên pet, nhân vật đi tới đứng cạnh không kéo camera
    controls.target.add(moved);
    camera.position.add(moved);
    if (!moveIntent) { moveIntent = true; camFollow = true; } // vừa bắt đầu đi (theo ý người chơi, không phải hết kẹt tường)
  }
  me.motion = me.autoTarget?.path ? { path: me.autoTarget.path, spd: me.speedTarget, id: me.autoTarget, frame: frameNo } : { v: [moved.x / dt, moved.z / dt], frame: frameNo };
  sentMoving = true;
  sendPosition();
  return true;
}

// Nhân vật của người khác: đi tới vị trí mới nhận được từ Convex. Vị trí tới thưa (mỗi SEND_EVERY ms) nên khi còn xa
// điểm đích thì đi nhanh hơn để bắt kịp, còn gần thì đi đều; ngừng hẳn khi người kia ngừng.
const REMOTE_SPEED = 4.4, REMOTE_CATCHUP = 3.5, REMOTE_HOLD = 0.35;
// Võ đài nhiều phòng: người đang ở trận / phòng chờ khác trận đang hiện trên sàn của máy này thì đứng hàng bên phải đài (giữa đài và khán đài),
// quay mặt vào đài; hết phòng thì updateRemote đưa về vị trí relay như thường.
function standAside(m, k, dt) {
  // Hàng 1: 8 chỗ z = tâm ±0,5 … ±3,5; chỗ 9–10: hàng 2 ngay giữa (|z| 0,5, khe giữa hai sofa); hơn nữa thì chồng lên hàng 1 lệch nửa bước (hiếm).
  const r = rooms.ring, pos = m.ch.root.position, row2 = k === 8 || k === 9, i = k < 8 ? k : row2 ? k - 8 : k % 8;
  const x = r.x1 + 0.9 + (row2 ? 0.7 : 0), z = (r.z0 + r.z1) / 2 + (i % 2 ? 1 : -1) * (0.5 + Math.floor(i / 2) + (k >= 10 ? 0.5 : 0));
  if (m.sitting) standUp(m);
  if (Math.hypot(x - pos.x, z - pos.z) > 0.05) { pos.set(x, 0, z); m.remotePath = null; labelsDirty = true; }
  turnTowards(m.ch.root, -Math.PI / 2, dt);
  return false;
}
// ☁️ Người khác trên thang cuốn Đảo Đền: tin lên phiến (tin đứng yên, không v / path, nằm trong vùng phiến) → neo như máy người đó,
// vị trí = DEN.ridePos(neo, giờ chung) + độ lệch hiển thị tắt dần 0,15 s (khỏi giật), dáng đứng, hướng giữ nguyên; tới đích tự bước xuống rồi đứng chờ
// tin bước xuống xong. 0 tin mới. Trả null = không phải việc của thang (updateRemote chạy như thường), true / false = đang bước / đứng.
function denRemote(m, dt) {
  const r = m.remote, pos = m.ch.root.position, T = Date.now() / 1000;
  const boardMsg = (q) => q && !q.v && !q.path && !q.chair && !q.sit && DEN.near(q.x, q.z) ? DEN.board(q.x, q.z, (q.at ?? Date.now()) / 1000) : null;
  if (m.denAnchor || m.denOff) {
    const msg = m.denAnchor?.msg ?? m.denOff.msg;
    if (r !== msg) { // tin mới: lại là tin lên phiến (nhịp tim giữa chuyến) thì neo lại, khác thì thôi neo
      const a = boardMsg(r);
      if (!a) { m.denAnchor = null; m.denOff = null; return null; }
      setAnchor(m, a, r, T);
    }
  } else {
    const a = boardMsg(r);
    if (!a) return null;
    setAnchor(m, a, r, T);
  }
  if (m.denAnchor) {
    const a = m.denAnchor, rp = DEN.ridePos(a, T), k = Math.exp(-dt / 0.15);
    a.ox *= k; a.oz *= k; pos.x = rp.x + a.ox; pos.z = rp.z + a.oz; m.ch.root.rotation.y = a.rot;
    if (rp.done) { m.denOff = { t0: T, msg: a.msg }; m.denAnchor = null; }
    return false;
  }
  const dir = DEN.offDir(pos.x, pos.z);
  if (!dir || (m.denOff.stuck ?? 0) >= 0.4 || T - m.denOff.t0 >= 6) return false; // đã bước xuống (hoặc kẹt): đứng chờ tin kế tiếp của người đó
  const sp = WALK_SPEED * dt, q = nav.slide(pos.clone(), new THREE.Vector3(pos.x + dir[0] * sp, 0, pos.z + dir[1] * sp));
  if ((q.x - pos.x) ** 2 + (q.z - pos.z) ** 2 < 1e-6) m.denOff.stuck = (m.denOff.stuck ?? 0) + dt;
  pos.x = q.x; pos.z = q.z; turnTowards(m.ch.root, Math.atan2(dir[0], dir[1]), dt); m.remoteMoveT = clock.elapsedTime;
  return true;
}
function setAnchor(m, a, msg, T) {
  const pos = m.ch.root.position, rp = DEN.ridePos(a, T);
  a.msg = msg; a.rot = msg.rot ?? m.ch.root.rotation.y; m.denOff = null;
  const ox = pos.x - rp.x, oz = pos.z - rp.z, far = Math.hypot(ox, oz) > 6 || !DEN.near(pos.x, pos.z);
  a.ox = far ? 0 : ox; a.oz = far ? 0 : oz; m.remotePath = null; if (m.sitting) standUp(m);
  m.denAnchor = a;
}
function updateRemote(m, dt) {
  if (m.dive) return false; // đang nhảy cầu: chạy hết cú nhảy rồi mới áp vị trí mới
  const dr = denRemote(m, dt); if (dr != null) return dr; // ☁️ đang đứng trên phiến thang cuốn / bước xuống
  const r = m.remote, pos = m.ch.root.position;
  if (r.chair && m.diveDoneAt != null && clock.elapsedTime - m.diveDoneAt < 3 && (r.sitH ?? 0) > 0.9) { m.remote = null; return false; } // tin 'đứng trên bục' cũ tới sau khi đã nhảy
  if (!r.chair && !r.sit && (r.v || r.path)) return followMotion(m, r, dt);
  const dx = r.x - pos.x, dz = r.z - pos.z, d = Math.hypot(dx, dz);
  if (d < 0.05) {
    // Vừa tới điểm đích mà điểm kế tiếp sắp tới: giữ dáng đi thêm chút để khỏi chớp đứng/đi giữa hai lần cập nhật.
    if (m.remoteMoveT != null && clock.elapsedTime - m.remoteMoveT < REMOTE_HOLD) return true;
    m.remotePath = null;
    if (r.sit) { m.remote = null; sitDown(m); }
    else if (r.chair) { m.remote = null; sitOn(m, { x: r.x, z: r.z, rot: r.rot, h: r.sitH ?? 0.6 }); }
    else { if (m.sitting) standUp(m); /* tin sit:false đúng chỗ ghế (đứng dậy tại chỗ): trước đây chỉ đi tiếp khi d ≥ 0,05 nên người xem vẫn thấy ngồi tới khi họ bước đi */ if (r.rot != null) turnTowards(m.ch.root, r.rot, dt); }
    return false;
  }
  if (m.sitting) standUp(m);
  if (d > 15) { pos.set(r.x, 0, r.z); m.remotePath = null; return false; } // quá xa thì dịch chuyển luôn
  // Dò đường A* tới vị trí mới nhận (vòng qua tường kính, bàn ghế) thay vì đi thẳng xuyên đồ đạc.
  if (!m.remotePath || m.remotePath.key !== `${r.x},${r.z}`) {
    const path = navPath(pos, new THREE.Vector3(r.x, 0, r.z)) || [new THREE.Vector3(r.x, 0, r.z)];
    // Điểm đầu A* là tâm ô đang đứng (có thể ở phía sau lưng): bỏ đi nếu ô đó trống để khỏi quay đầu lùi một nhịp.
    if (path.length > 1 && !nav.hits(pos.x, pos.z, 0.315)) path.shift();
    path.key = `${r.x},${r.z}`;
    m.remotePath = path;
  }
  const path = m.remotePath;
  while (path.length > 1 && Math.hypot(path[0].x - pos.x, path[0].z - pos.z) < 0.15) path.shift();
  const wp = path[0], wx = wp.x - pos.x, wz = wp.z - pos.z, wd = Math.hypot(wx, wz) || 1e-6;
  const st = Math.min(wd, Math.max(REMOTE_SPEED, remoteSpeedOf(m) * 1.15, d * REMOTE_CATCHUP) * dt); // người kia đang chạy: đi kịp tốc độ đo được
  pos.x += (wx / wd) * st;
  pos.z += (wz / wd) * st;
  turnTowards(m.ch.root, Math.atan2(wx, wz), dt);
  m.remoteMoveT = clock.elapsedTime;
  return true;
}

// Tin relay có chuyển động (người kia gửi thưa, mỗi ~1 s / khi đổi hướng): tự đi tiếp đúng nhịp, tới tin sau thì sửa dần.
// - v (đi phím): ngoại suy chỗ người kia lúc này = điểm gửi + v·τ (τ = thời gian từ lúc nhận, tối đa POS_V_EXTRAP), đi tới đó
//   với tốc độ |v| + 3·độ lệch, bước qua nav.slide nên không xuyên tường; lệch > 6 m thì dịch chuyển luôn (chỗ đoán trong vật cản thì về điểm gửi).
// - path + spd (tự đi A*): đường gấp khúc [chỗ mình đang đứng → (A* nếu không nhìn thấy điểm gửi) → điểm gửi → các điểm đường đi]; người kia lúc này
//   ở quãng lead + spd·τ trên đường, mình đi dọc đường với tốc độ spd + 2,5·(quãng thiếu), nên bắt kịp mà không cắt góc qua tường.
// Hết đường / quá thời gian ngoại suy / bị tường chặn mà chưa có tin mới thì đứng chờ; tin dừng (không chuyển động) quay về cách đi thường của updateRemote.
function followMotion(m, r, dt) {
  const pos = m.ch.root.position, tau0 = r.at ? Math.max(0, (Date.now() - r.at) / 1000) : 0;
  if (m.sitting) standUp(m);
  if (r.v) {
    const tau = Math.min(tau0, POS_V_EXTRAP);
    const tx = r.x + r.v[0] * tau, tz = r.z + r.v[1] * tau, ex = tx - pos.x, ez = tz - pos.z, e = Math.hypot(ex, ez), spd = Math.hypot(r.v[0], r.v[1]);
    m.remotePath = null;
    if (e > 6) { const ok = !nav.hits(tx, tz, 0.3); pos.x = ok ? tx : r.x; pos.z = ok ? tz : r.z; return true; } // lệch quá xa: dịch chuyển (chỗ đoán trong vật cản thì về điểm gửi)
    const px = pos.x, pz = pos.z;
    if (e > 1e-3) {
      const st = Math.min(e, (spd + e * 3) * dt), n = Math.ceil(st / 0.3);
      let q = pos.clone();
      for (let i = 0; i < n; i++) q = nav.slide(q, new THREE.Vector3(q.x + (ex / e) * (st / n), 0, q.z + (ez / e) * (st / n)));
      pos.x = q.x; pos.z = q.z;
    }
    if (spd > 0.05) turnTowards(m.ch.root, Math.atan2(r.v[0], r.v[1]), dt);
    const moving = Math.hypot(pos.x - px, pos.z - pz) > 1e-4 || (spd > 0.05 && tau < POS_V_EXTRAP); // bị tường chặn (chỗ đoán nằm trong tường) thì thôi dáng đi
    if (moving) m.remoteMoveT = clock.elapsedTime;
    return moving;
  }
  const key = `${r.at}|${r.x},${r.z}`;
  let poly = m.remotePath;
  if (!poly || poly.key !== key) {
    const gap = Math.hypot(r.x - pos.x, r.z - pos.z);
    if (gap > 15) { pos.x = r.x; pos.z = r.z; }
    // Tới điểm gửi: đi thẳng nếu nhìn thấy (lấy mẫu mỗi 0,25 m không chạm vật cản), không thì theo A* (bỏ ô đầu nếu ô đó trống, khỏi lùi một nhịp).
    let clear = gap <= 15;
    for (let k = 0.25; clear && k < gap; k += 0.25) clear = !nav.hits(pos.x + ((r.x - pos.x) * k) / gap, pos.z + ((r.z - pos.z) * k) / gap, 0.3);
    let head = [];
    if (!clear && gap <= 15) { head = (navPath(pos, new THREE.Vector3(r.x, 0, r.z)) || []).slice(0, -1); if (head.length && !nav.hits(pos.x, pos.z, 0.315)) head.shift(); }
    poly = [{ x: pos.x, z: pos.z }, ...head.map((q) => ({ x: q.x, z: q.z })), { x: r.x, z: r.z }];
    const lead = polyLen(poly);
    for (let i = 0; i + 1 < r.path.length; i += 2) poly.push({ x: r.path[i], z: r.path[i + 1] });
    Object.assign(poly, { key, lead, s: 0, total: polyLen(poly) });
    m.remotePath = poly;
  }
  const want = Math.min(poly.lead + r.spd * Math.min(tau0, POS_PATH_EXTRAP), poly.total);
  poly.s = Math.min(poly.total, poly.s + Math.max(0, r.spd + (want - poly.s) * 2.5) * dt);
  const q = pointAlong(poly, poly.s);
  pos.x = q.x; pos.z = q.z;
  if (Math.hypot(q.dx, q.dz) > 1e-4) turnTowards(m.ch.root, Math.atan2(q.dx, q.dz), dt);
  const moving = poly.s < poly.total - 0.02;
  if (moving) m.remoteMoveT = clock.elapsedTime;
  return moving;
}
// Tốc độ người kia để chọn dáng chạy: theo tin chuyển động nếu có, không thì đo từ các vị trí nhận được.
const remoteMotionSpeed = (m) => (m.remote?.v ? Math.hypot(m.remote.v[0], m.remote.v[1]) : m.remote?.path ? m.remote.spd : remoteSpeedOf(m));

// Ai đang đi lại phải gửi vị trí ít nhất mỗi HEARTBEAT ms. Quá OFFLINE_AFTER không thấy gì
// (đóng tab, mất mạng, đăng xuất) thì coi như đã về chỗ làm việc.
const HEARTBEAT = 45_000, OFFLINE_AFTER = 120_000;
var camTouched = false; // eslint-disable-line no-var -- var: applyPeople / controls có thể chạy trước dòng này; true khi người dùng đã tự kéo / xoay / zoom camera
const START_OUT_ZOOM = 0.9; // zoom camera lúc vào app khi chỗ đứng cũ ở ngoài văn phòng (startAtMe)
// Danh sách trắng `act` (quest bơi, gym 3.7h.4; đòn mạnh boxing 13.6b; dãy boxing v5 20.4) đúng các giá trị gym phát; giá trị khác (vd. 'constructor') bỏ.
const ACT_OK = /^(free|back|fly|frog|combo|fin|fin:p|kick|cramp|tread|cough|turn:(flip|touch|deep|glide|dolphin)|box:ko|box:combo|box:c:[hjkyuiwasd]{1,6}|run:hop|run:sprint|run:ko|lift:rep|lift:drop|row:ko|row:win|squat:pop|squat:ko|legs:combo|legs:ko|bike:fly|bike:ko|leg:strike|leg:win|leg:miss|boss:dance|boss:fin|aha|aha:off|fol:[a-z]{8}|sing|dance|snow)$/; // boss:dance / boss:fin: đang nhảy Audition đánh Boss chung / vừa FINISH (gym, src/gym/st/bossDance.js) // snow: đang bật ⛄ Ném Tuyết (khăn đỏ, src/season/snow.js) // sing / dance: đang hát (nốt nhạc trên đầu) / đang nhảy ở Phòng Karaoke (src/karaoke/room.js: chỉ 2 giá trị cố định, không tên bài / điểm) // fol:<8 chữ>: đang đi theo người có h8(tên) đó (src/follow.js) // aha / aha:off: mượn / trả Aha trợ lý (src/aha/turn.js); // leg:*: Leg Day Đá đổ chai, 1 act / lượt (gym 19.8); // run:hop / run:sprint: máy chạy (gym 21.1); run:ko: máy chạy Dino vấp (gym 26.1); lift:rep / lift:drop: tạ Stack 3 PERFECT liền / rớt đĩa (gym 26.2); row:ko / row:win: chèo Zig Zag chạm bờ / về đích (gym 26.4); squat:pop / squat:ko: squat bóng 🧋 hoặc đủ 7 / đụng trần (gym 26.3); legs:combo / legs:ko: tâng cầu chuỗi 10 / rơi cầu (gym 26.5); bike:fly / bike:ko: xe đạp Flappy (gym 24.5); // box:ko / box:combo: đòn mạnh boxing v3; box:c:<≤ 6 ô giữa chữ hjkyuiwasd>: dãy một vòng boxing v5 (src/gym/boxAct.js, mục gym 20.4)
let peopleLoaded = false, lastPeople = [];
// 🗂️ Nhiều tab cùng tài khoản ("mở 2 3 tab thì teleport"): relay chuyển tin pos của tab này cho cả các tab khác CÙNG TÊN, trước đây
// mỗi tab giữ một nhân vật riêng nên người khác thấy mình nhảy qua lại giữa chỗ của từng tab (và nhịp tim tab ẩn kéo về chỗ cũ).
// Nay: tab nhận tin pos của chính tên mình từ kết nối khác ⇒ "tab phụ" (mePassive): không gửi relay / không ghi Convex / không beacon /leave,
// nhân vật của mình đi theo tin đó như người khác (updateRemote). Bấm / gõ phím trong tab phụ ⇒ giành lại quyền (tab kia nhận tin ⇒ thành tab phụ).
// Relay nhắc lại đúng tin cuối của tab này (tab kia vừa đóng, "gone") ⇒ tự giành lại và báo chỗ hiện tại. Không thêm tin relay nào.
var mePassive = false, lastSentPos = null, selfSeenAt = 0, passiveBar = null; // eslint-disable-line no-var -- var: vòng khung / sendPosition có thể chạy trước dòng này
const samePos = (a, b) => !!a && !!b && a.x === b.x && a.z === b.z && a.rot === b.rot && !!a.atSeat === !!b.atSeat && !!a.sit === !!b.sit;
// Tab phụ (tab ẩn không có khung hình) đặt nhân vật ngay vào chỗ tin cuối, để lúc giành lại không gửi chỗ cũ.
function snapToRemote() {
  const r = me?.remote; if (!r) return;
  if (r.sit) sitDown(me);
  else if (r.chair) sitOn(me, { x: r.x, z: r.z, rot: r.rot, h: r.sitH ?? 0.6 });
  else { leaveSeat(me); me.ch.root.position.set(r.x, me.ch.root.position.y, r.z); if (r.rot != null) me.ch.root.rotation.y = r.rot; }
  me.remote = null; me.remotePath = null;
}
function setPassive(on) {
  if (on === mePassive) return;
  mePassive = on;
  if (on) { me.autoTarget = null; keys.clear(); clearTimeout(checkpointTimer); checkpointTimer = null; }
  else { snapToRemote(); me.remote = null; me.remotePath = null; lastStill = ''; sentMotion = null; }
  if (on && !passiveBar) {
    passiveBar = document.createElement('div'); passiveBar.className = 'tab-passive';
    passiveBar.textContent = '🗂️ Nhân vật của bạn đang được điều khiển ở tab khác. Bấm vào đây (hoặc đi lại) để điều khiển ở tab này.';
    document.body.appendChild(passiveBar);
  }
  if (passiveBar) passiveBar.hidden = !on;
}
// Gọi khi relay.people đổi: có tin pos mới của chính tên mình từ kết nối khác?
function multiTabSync(relay) {
  const rp = me && relay?.connected ? relay.people.get(me.def.name) : null;
  if (!rp || rp.updatedAt === selfSeenAt) return;
  selfSeenAt = rp.updatedAt;
  if (samePos(rp, lastSentPos)) { // tin cuối của chính tab này (tab kia vừa đóng): tự giành lại, báo chỗ đang đứng nếu đã khác
    if (!mePassive) return;
    setPassive(false);
    const p = me.ch.root.position, cur = { x: p.x, z: p.z, rot: me.ch.root.rotation.y, atSeat: !me.free, sit: !!me.sitting };
    if (!samePos(cur, lastSentPos)) { if (me.free) sendPosition(true, true); else { lastSentPos = { x: p.x, z: p.z, rot: me.ch.root.rotation.y, atSeat: true, sit: false }; relay.send({ t: 'pos', ...lastSentPos }); } }
    return;
  }
  setPassive(true);
}
var gymTagsDirty = true; // eslint-disable-line no-var -- var: applyPeople có thể được gọi sớm
// Lên nấc / đổi hướng tập (src/gym/state.js): đổi dáng nhân vật mình ngay, không chờ people:profiles đẩy về (bản local không có lần đẩy đó).
addEventListener('gym-avatar', (e) => {
  const gym = e.detail?.gym; if (!me || !gym || me.avatar?.gym === gym) return;
  rebuildCharacter(me, { ...(me.avatar || {}), gym }); labelsDirty = true; tagGym();
});
function applyPeople(list) {
  labelsDirty = true;
  lastPeople = list;
  queueMicrotask(() => { if (gymTagsDirty) { gymTagsDirty = false; tagGym(); } }); // danh hiệu gym đổi theo avatar.gym (sau vòng dựng lại nhân vật)
  for (const p of list) {
    const m = members.find((x) => x.def.name === p.name);
    if (!m) continue;
    if (p.avatar && avatarKey(p.avatar) !== avatarKey(m.avatar)) { if ((p.avatar.gym || '') !== (m.avatar?.gym || '')) gymTagsDirty = true; rebuildCharacter(m, p.avatar); }
    const raw = p.position;
    if (m !== me) { m.remoteAct = raw && typeof raw.act === 'string' && ACT_OK.test(raw.act) ? raw.act : null; if (me) (folNotice ||= createFollowNotice(folToast))(m.def.name, m.remoteAct, me.def.name); } // quest bơi của người khác (relay cho qua `act`, mục gym 3.7h); 👣 "<tên> đang đi theo bạn" (src/follow.js)
    if (!raw) continue;
    const offMap = !raw.atSeat && !raw.sit && !raw.v && !raw.path && (!inBounds(raw, WORLD) || nav.hits(raw.x, raw.z, 0.3)); // chỗ đứng cũ nay ở ngoài bản đồ / trong vật cản (vd. chỗ võ đài cũ dưới đáy gym): coi như về chỗ. Tin đang đi (v / path) là tin mới, vừa rời ghế thì còn trong vùng chặn của ghế: không tính
    const pos = offMap || Date.now() - raw.updatedAt > OFFLINE_AFTER ? { ...raw, atSeat: true } : raw;
    if (m === me && !mePassive) {
      // Vào lại app: đặt nhân vật ở chỗ mình đứng lần trước (nếu mới rời đi chưa lâu).
      if (!peopleLoaded && !pos.atSeat) {
        leaveSeat(me);
        me.ch.root.position.set(pos.x, 0, pos.z);
        me.ch.root.rotation.y = pos.rot;
        if (pos.sit) sitOn(me, { x: pos.x, z: pos.z, rot: pos.rot, h: pos.sitH ?? 0.6 });
        queueMicrotask(() => sendPosition(true)); // báo ngay chỗ vừa khôi phục (relay đã quên mình khi tab cũ đóng)
        startAtMe(pos); // chỗ cũ ở ngoài văn phòng (Thiên Cảnh Đài / Vườn Pet): camera bay tới mình, nạp khu ngay
      }
      continue;
    }
    if (pos.atSeat) {
      if (m.free) { m.remote = { x: m.seat.x, z: m.seat.z, sit: true }; m.remoteHist = null; m.remoteSpeed = 0; } // về chỗ: đi bộ, không mang tốc độ chạy cũ
    } else {
      if (!m.free) {
        leaveSeat(m);
        if (!peopleLoaded) m.ch.root.position.set(pos.x, 0, pos.z);
      }
      m.remote = { x: pos.x, z: pos.z, rot: pos.rot, chair: !!pos.sit, sitH: pos.sitH, v: pos.v, path: pos.path, spd: pos.spd, at: pos.updatedAt }; // v / path + spd: chuyển động (relay 'posv'), at: giờ nhận
      // Đo tốc độ người kia từ các vị trí nhận được (relay ~8 lần/giây, Convex ~2,5): quãng đi / thời gian trên cửa sổ ≥ REMOTE_SPEED_WIN.
      // Ngắt quãng > 1,5 s hoặc nhảy > 4 m một nhịp (dịch chuyển vào bàn game) thì đo lại từ đầu. updateRemote đi kịp, nhanh thì hiện dáng chạy.
      const hist = (m.remoteHist ||= []), last = hist.at(-1), nowS = performance.now() / 1000;
      if (!last || last.x !== pos.x || last.z !== pos.z) {
        if (last && (nowS - last.t > 1.5 || Math.hypot(pos.x - last.x, pos.z - last.z) > 4)) { hist.length = 0; m.remoteSpeed = 0; }
        hist.push({ x: pos.x, z: pos.z, t: nowS });
        while (hist.length > 2 && nowS - hist[1].t >= REMOTE_SPEED_WIN) hist.shift();
        const span = nowS - hist[0].t;
        if (span >= REMOTE_SPEED_WIN) {
          let len = 0;
          for (let i = 1; i < hist.length; i++) len += Math.hypot(hist[i].x - hist[i - 1].x, hist[i].z - hist[i - 1].z);
          m.remoteSpeed = Math.min(12, len / span);
        }
      }
      if (!peopleLoaded && pos.sit) { m.remote = null; sitOn(m, { x: pos.x, z: pos.z, rot: pos.rot, h: pos.sitH ?? 0.6 }); }
    }
  }
  peopleLoaded = true;
}

if (session) {
  const bar = $('#mebar');
  bar.hidden = false;
  document.body.classList.add('signed-in');
  bar.querySelector('.me-name').textContent = session.me.name; bar.querySelector('.me-card').title = session.me.name; bar.querySelector('.me-av').prepend(Array.from(String(session.me.name || '?'))[0] || '?');
  // 🏆 Xếp hạng ("một nút chung", thiết kế): một cửa sổ cho mọi bảng xếp hạng, chunk lười src/xephang.js.
  // Mở ở khu đang đứng (Thiên Cảnh Đài → cờ, Gym → Gym, nơi khác → Danh hiệu tuần). Chấm vàng: sau chốt thứ Năm 21:00 mà chưa mở cửa sổ (localStorage rank-seen-chot).
  { const rb = $('#meRank'), seen = () => { try { return Number(localStorage.getItem('rank-seen-chot')) || 0; } catch { return 0; } };
    const dot = () => rb.classList.toggle('dot', seen() < chot(Date.now()).last);
    rb.onclick = () => import('./xephang.js').then((m) => m.openRank(rb.classList.contains('dot') ? 'titles' : null)).catch((e) => console.warn('[xephang]', e));
    addEventListener('rank-seen', dot); dot(); setInterval(dot, 60_000); }
  // Người đạt > 2 danh hiệu (cả 💩 / 🍂) chưa chọn: popup chọn 2 (src/chon2.js) MỘT lần, TRƯỚC toast cập nhật (2,5 s sau khi app yên); người được trao từ hạng kế: thẻ chúc mừng
  // một lần. 0 Convex; /top3 cache ở src/top3.js.
  if (!session.local || /[?&]top3demo=/.test(location.search)) boot.after(() => import('./top3.js').then((t) => t.checkMine()).catch(() => {}), 2500);
  // 15 giờ đầu sau chốt thứ Năm 21:00: app đang mở gọi lại /top3 mỗi 10 phút để người được trao tiếp thấy thông báo trong ≤ 10 phút (vận hành ~6.000 request / tuần).
  if (!session.local) setInterval(() => { const n = Date.now(); if (document.visibilityState === 'visible' && n - chot(n).last < 15 * 3600e3) import('./top3.js').then((t) => t.checkMine(true)).catch(() => {}); }, 600_000);
  // Chạy local (src/local.js): không có đăng nhập thật -> ẩn nút Đăng xuất (trước là "Chỉ xem"; ?guest vẫn dùng được).
  if (session.local) {
    $('#meLogout').hidden = true; // bỏ nút "Chỉ xem" (muốn chỉ xem thì tự thêm ?guest vào địa chỉ)
  }
  // Đăng xuất: cho nhân vật về chỗ trước, rồi mới huỷ phiên.
  $('#meLogout').onclick = () => session.local ? location.assign('?guest') : logout(async () => {
    clearTimeout(checkpointTimer); // mốc ghi bù đang hẹn không được ghi đè lệnh về chỗ dưới đây
    checkpointTimer = null;
    for (const g of games()) if (g.game.active) await g.leave({ force: true }); // đăng xuất: rời luôn, không hỏi xác nhận
    if (me?.free) await session.client.mutation('people:move', { token: session.token, x: me.seat.x, z: me.seat.z, rot: Math.PI, atSeat: true });
  });
  if (me) {
    controls.stopListenToKeyEvents(); // phím mũi tên giờ dùng để đi lại
    if (session.me.avatar) rebuildCharacter(me, session.me.avatar);
    me.tagEl.classList.add('me');
    me.tagEl.insertAdjacentHTML('afterbegin', '<em>Bạn</em>');
    // Lúc bấm chụp: đèn flash studio cạnh buồng nháy cùng (một lần dài 0.35 s).
    // Mỗi tấm chụp: nháy đèn flash studio cạnh buồng trên máy mình và báo cho mọi người qua relay (tin {t:'fx'}, không tốn
    // Convex) để ai đang ở văn phòng cũng thấy buồng nháy sáng + 📸 cạnh tên người đang chụp. Không có relay thì chỉ máy mình thấy.
    const flashBooth = () => { const fx = rooms.boothFx, t = clock.elapsedTime; fx.until = t + 0.35; fx.next = Math.max(fx.next, t + 4); };
    // Photobooth + Album nạp lười (T-1, QA /): chunk photobooth.js chỉ tải khi bấm vào buồng / Album / ảnh trên tường (hoặc nạp nền lúc rảnh)
    // nên JS tải ngay nhẹ đi và truy vấn Convex kho ảnh (watchUsage) chỉ chạy khi đã mở. Hai object dưới là vỏ cùng giao diện cũ (open / close / isOpen / …).
    let pbObj = null, galObj = null, pbLoad = null;
    const pbReady = () => (pbLoad ||= import('./photobooth.js').then(({ createPhotobooth, createGallery }) => {
      pbObj = createPhotobooth({
        client: session.client, token: session.token, me: session.me,
        onFlash: () => { flashBooth(); session.relay?.send({ t: 'fx', kind: 'flash' }); },
        onAlbum: () => { photobooth.close(); gallery.open(); },
        duo: () => xmDuo?.partner() || null, // 💞 đang đứng cạnh người mặc bộ đôi: có khung viền tim
      });
      galObj = createGallery({ client: session.client, token: session.token, me: session.me, onBooth: () => { gallery.close(); photobooth.open(); } });
    }).catch(async (err) => { pbLoad = null; console.warn('Không nạp được Photobooth', err); if (await newDeploy()) showReloadBar(); else if (me) showBubble(me, 'Chưa mở được Photobooth, thử lại nhé', clock.elapsedTime, 2.5, true); }));
    const photobooth = { open: () => pbReady().then(() => pbObj?.open()), close: () => pbObj?.close(), get isOpen() { return !!pbObj?.isOpen; }, heardShutter: () => pbObj?.heardShutter() };
    const gallery = { open: () => pbReady().then(() => galObj?.open()), close: () => galObj?.close(), get isOpen() { return !!galObj?.isOpen; }, show: (...a) => pbReady().then(() => galObj?.show(...a)) };
    (window.requestIdleCallback || ((f) => setTimeout(f, 1)))(() => setTimeout(() => import('./photobooth.js').catch(() => {}), 15_000)); // nạp nền khi rảnh: lần mở đầu không phải chờ tải
    session.relay?.onMessage((m) => {
      if (m.t !== 'fx' || m.kind !== 'flash') return;
      flashBooth();
      const who = members.find((x) => x.def.name === m.name);
      if (who) showBubble(who, '📸', clock.elapsedTime, 2.5);
      photobooth.heardShutter(); // tiếng màn trập nhỏ khi có người khác chụp
    });
    // Một bảng xem ảnh chung: album (lưới, cuộn vô tận) + ảnh đơn qua lại; mở từ tường ảnh thì đi qua các ảnh trên tường (gallery ở trên, nạp lười).
    $('#meAlbum').onclick = () => { if (!busyInGame()) gallery.open(); };
    addEventListener('keydown', (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (chat?.onKey(e)) return;
      if (games().some((g) => g.onKey(e))) { e.preventDefault(); return; }
      const k = e.key.toLowerCase();
      if (walkLocked || photobooth.isOpen || gallery.isOpen) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return; // Cmd+S, Ctrl+A… là phím tắt, không phải đi
      if (MOVE[k]) { keys.add(k); e.preventDefault(); }
    });
    // macOS: đang giữ Cmd thì keyup của phím khác không tới, giữ Option thì keyup mang ký tự khác (W -> ∑)
    // -> nhả Cmd / Option thì thả hết phím đi cho khỏi kẹt.
    addEventListener('keyup', (e) => { if (e.key === 'Meta' || e.key === 'Alt') keys.clear(); else keys.delete(e.key.toLowerCase()); });
    addEventListener('blur', () => { keys.clear(); shiftHeld = false; });
    // Shift = chạy: đọc `e.shiftKey` của keydown / keyup tới cửa sổ (keydown trong ô chat bị chặn lại, keyup vẫn tới nên không kẹt). Phím đi chỉ vào `keys` khi không gõ chat / không ở bàn game,
    // nên giữ Shift lúc gõ chữ hoa không làm nhân vật chạy; trên võ đài Shift là đỡ (fight.js nuốt phím, đi lại bị khoá).
    addEventListener('keydown', (e) => { shiftHeld = e.shiftKey; });
    addEventListener('keyup', (e) => { shiftHeld = e.shiftKey; });
    goSeat = async () => { for (const g of games()) if (g.game.active && (await g.leave()) === false) return; if (me.free) me.autoTarget = { x: me.seat.x, z: me.seat.z, sit: true }; }; // Splendor giữa ván hỏi xác nhận trước (leave trả false) thì chưa đi về
    // Tự đi tới cạnh một đồ vật (toạ độ local của vật đó), quay mặt vào vật.
    const walkTo = (obj, lx, lz) => {
      if (busyInGame()) return;
      const w = obj.localToWorld(new THREE.Vector3(lx, 0, lz)), c = obj.getWorldPosition(new THREE.Vector3());
      me.autoTarget = { x: w.x, z: w.z, rot: Math.atan2(c.x - w.x, c.z - w.z) };
      focusOn(c, 1.8, true);
    };
    // Bàn Rắn nhiều ghế: đi tới ghế trống gần nhất và ngồi (hết ghế thì tới đứng cạnh bàn), camera nhìn bàn.
    $('#meArcade').onclick = () => {
      if (SNAKE_CLOSED || busyInGame()) return; // bảo trì: không đi tới bàn rắn
      const p = me.ch.root.position, free = rooms.snakeSeats.filter((st) => !seatTaken(st)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
      const going = free.length ? goSit(free[0]) : false;
      if (!free.length) me.autoTarget = { x: rooms.snakeTable.position.x - 2.4, z: rooms.snakeTable.position.z + 0.6, rot: Math.PI / 2 };
      focusOn(rooms.snakeTable.position, 2.0, going || !free.length);
    };
    // Photobooth: đi tới trước buồng rồi mở camera; tường ảnh: bấm khung để xem to (camera zoom vào khung).
    const goBooth = () => {
      if (busyInGame()) return;
      const w = rooms.booth.localToWorld(new THREE.Vector3(0, 0, 1.9)), c = rooms.booth.getWorldPosition(new THREE.Vector3());
      me.autoTarget = { x: w.x, z: w.z, rot: Math.atan2(c.x - w.x, c.z - w.z), open: () => photobooth.open() };
      focusOn(c, 2.0, true);
    };
    $('#meBooth').onclick = goBooth;
    $('#meGym').onclick = () => { loadGym(); if (busyInGame()) return; me.autoTarget = { x: rooms.gymEntry.x, z: rooms.gymEntry.z, rot: 0 }; focusOn(rooms.gym.center, 1.6, true); };
    // ♟ 🀄 ❌⭕ bàn cờ đảo am (UX): đi bộ tới chỗ chơi của bàn (qua thang cuốn / cầu như đường sẵn có); tới nơi thì mở màn chơi nếu cảnh đền đã nạp
    for (const [id, game, k] of [['meCoVua', 'vua', 'hh'], ['meCoTuong', 'tuong', 'hh']]) $(`#${id}`).onclick = () => { // cờ tướng dời sang Am Học Hành, bàn thứ hai spots.js ben2
      if (busyInGame()) return;
      const t = den?.coTables?.find((c) => c.game === game); if (t) { t.go(); return; }
      const I = DEN.isl.find((i) => i.k === k), Lo = amLayout(I, DEN.main), T = game === 'tuong' ? ben2(I, Lo) : Lo.tea, [x, z] = teaSeats(T).seats[0];
      denWalkTo(x, z, T.rot, () => den?.coTables?.find((c) => c.game === game)?.enter());
    };
    $('#meCaro').onclick = () => openCaroLobby(); // ❌⭕ Caro online: mở Sảnh Caro tại chỗ (không đi bộ, -s)
    $('#meRing').onclick = () => { if (busyInGame()) return; me.autoTarget = { x: rooms.ringEntry.x, z: rooms.ringEntry.z, rot: Math.PI / 2 }; focusOn(rooms.ringAnchor.position, 1.8, true); };
    boot.after(pollPetSummary, 4000); // d6: tóm tắt Vườn Pet sau khi app yên
    // 🧭 Cột nút cạnh phải (chunk lười src/quest/dock.js): 📋 Nhiệm vụ (bảng, phím Q; Worker GET /quest ≤ 1 / 10 phút, Convex quest:mine chỉ khi mở bảng) · 🪷 Công Đức (sổ + / −, GET /wallet khi mở)
    // · 🌾 Lịch sử Nông Trại (GET /farm/me khi mở, chỉ hiện khi Nông Trại đã mở cho mình). Thay chip "📋 n/7" trên thanh trên và chip ví 🪷 / 🔥 của Vườn Pet.
    if (session.client || /[?&]petdev=/.test(location.search)) boot.after(() => Promise.all([import('./quest/dock.js'), import('./pet/store.js')]).then(([{ mountDock }, { sharedStore }]) => { const store = sharedStore(session); if (store.on) mountDock({ session, store, onBalance: (n) => garden?.setBalance?.(n), busy: inGame, getBalance: () => garden?.data?.me?.balance ?? null, farmOn: () => !$('#zFarm')?.hidden, onFarmMe: (d) => farmNote?.markSeen?.(d.inbox || []) }); }).catch((e) => console.warn('[quest]', e)), 5000);
    // Bảng cập nhật 📢 (chunk updates.js, file tĩnh updates.json, chấm mới ở localStorage; 0 Convex / 0 relay): nạp 5 s sau khi app yên để hiện chấm.
    const newsFresh = rooms.news.userData.fresh;
    let updates = null; const updLoad = () => (updates ||= import('./updates.js').then(({ createUpdates }) => createUpdates({ button: $('#meUpdates'), board: { setFresh: (on) => { newsFresh.visible = on; } }, busy: () => inGame() || !!garden?.modal, onOpen: closeDetail })).catch(() => (updates = null)));
    rooms.news.userData.hit.userData.title = '📢 Bảng cập nhật · bấm để đọc';
    boot.after(() => updLoad().then((u) => { if (u) rooms.news.userData.hit.userData.title = () => u.title; }), 4000); // sau khi app yên: chấm đỏ, tờ MỚI, toast một lần
    rooms.news.userData.hit.userData.action = () => { if (inGame() || garden?.modal) return; updLoad().then((u) => u?.open()); }; // không bắt nhân vật đi tới
    $('#meUpdates').onclick = () => updLoad().then((u) => u?.open());
    // 🎄 Nhạc nền Noel: chỉ nạp chunk khi ngày VN trong mùa XM_SEASON (11-14..12-31, khớp pet-worker/src/shop.js, scripts/check-xm-nhac.mjs kiểm)
    // không import xm-time.js ở đây vì kéo shop.js vào JS tải ngay. QA local ?xmnow=YYYY-MM-DD. Chunk tự kiểm lại bằng xmSeason().
    { if (XM_ON) boot.after(() => import('./season/xm-nhac.js').then(({ startNoelMusic }) => startNoelMusic({ busy: inGame, jukebox: () => lofi.playing })).catch((e) => console.warn('[xm-nhac]', e)), 3000); }
    // Boss Gym khổng lồ thấy từ view tổng quan: chỉ ngày Boss thức (thứ Ba / thứ Sáu giờ VN; QA local ?gymday=) mới nạp chunk lười gym/bossLook.js; chunk tự kiểm lại bằng lịch gymcore.
    { const q = /^(localhost|127\.)/.test(location.hostname) && new URLSearchParams(location.search).get('gymday'), t = q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? Date.parse(`${q}T12:00:00+07:00`) : Date.now(), w = new Date(t + 7 * 3600e3).getUTCDay();
      if (w === 2 || w === 5) boot.after(() => import('./gym/bossLook.js').then((L) => L.mountFar({ scene, nav, yoga: rooms.yoga, actionHits, goGym: () => $('#meGym').onclick?.() })).catch((e) => console.warn('[boss]', e)), 3000); } // dòng chạy chữ Boss tuần khi vào app (chunk lười, 0 Convex; client mục Boss chung)
    $('#mePets').onclick = () => { if (busyInGame()) return; if (garden?.hasPet()) { garden.open(); return; } /* đã có pet: chỉ bay camera tới chuồng của mình, không kéo nhân vật đi */ me.autoTarget = { x: layout.garden.x1 + 1.6, z: layout.garden.doorZ, rot: -Math.PI / 2 }; if (gardenFailed) { gardenFailed = false; gardenLoading = null; } loadGarden().then((g) => g?.open()); };
    { const b = $('#meFarm'); if (b) b.onclick = () => { if (busyInGame()) return; $('#gameMenu').hidden = true; loadFarm().then((f) => f?.go()); }; } // 🌾 Nông Trại: đi tới ruộng mình (chưa có ruộng: cổng làng + bản đồ đăng ký)
    { // 🧭 Hàng nút khu (ui-v2/08: thanh trên cạnh Dự án): bấm là nhân vật DỊCH CHUYỂN tới khu (đi bộ kéo khung camera, dễ kẹt), camera đặt ngay chỗ mới; khu đang đứng thì nút viền vàng. Chỉ giao diện, không đổi luật khu.
      const zr = $('#zonebar'), inBox = (b) => (p) => p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1, DK = KHU_MOI[0];
      const S = layout.smoke, goSmoke = () => { // 🚬 khu hút thuốc đang có (thay Game zone): điểm trống gần tâm khu, quay mặt vào trong
        const cx = (S.x0 + S.x1) / 2, cz = (S.z0 + S.z1) / 2; let best = [cx, cz], bd = Infinity;
        for (let x = S.x0 + 0.6; x < S.x1 - 0.5; x += 0.4) for (let z = S.z0 + 0.6; z < S.z1 - 0.5; z += 0.4) { const d = Math.hypot(x - cx, z - cz); if (d < bd && !nav.hits(x, z, 0.35)) { bd = d; best = [x, z]; } }
        zoneJump(best[0], best[1], -Math.PI / 2, 1.6); };
      const goDen = () => { const [x, z] = DK.target(DEN); zoneJump(x, z, 0, camera.zoom); };
      const goFarm = () => { if (busyInGame()) return; $('#gameMenu').hidden = true; loadFarm().then((f) => f?.go({ jump: true })); };
      const goGym = () => { loadGym(); zoneJump(rooms.gymEntry.x, rooms.gymEntry.z, 0, 1.6); };
      const Z = [['#zDen', (p) => DK.inside(DEN, p.x, p.z), goDen], ['#zFarm', inBox(layout.farm.v), goFarm], ['#zGym', inBox(layout.gym), goGym], ['#zSmoke', inBox(S), goSmoke]];
      const mark = () => { const p = me?.ch.root.position; if (p) for (const [id, inside] of Z) $(id).classList.toggle('on', inside(p)); };
      for (const [id, , go] of Z) $(id).onclick = () => { go(); mark(); setTimeout(mark, 400); }; // viền vàng đổi ngay khi dịch chuyển (Nông Trại nạp chunk: lần 2)
      zr.hidden = false;
      const gate = () => { farmGateLoad(); const off = !farmOpen(); $('#zFarm').hidden = off; if ($('#meFarm')) $('#meFarm').hidden = off; if (!off) mountFarmNote(); }; gate(); // trước giờ mở: ẩn 🌾 với người ngoài danh sách thử, tới giờ tự hiện
      setInterval(() => { mark(); gate();
        const f = farm?.data, n = f?.plot?.plot; $('#zFarm').title = `Tự đi tới Nông Trại · 12 ruộng · ${n ? `bạn có ruộng ${n}` : 'nhận ruộng miễn phí'}`; }, 500); }
    // 🌾 Thông báo cho chủ ruộng (ui-v2/24): toast góc phải + chấm đỏ trên nút 🌾 Nông Trại; chunk nhỏ src/farm/notify.js, đọc hộp thư /farm/me (không relay).
    function mountFarmNote() { if (mountFarmNote.on || !(session.client || /[?&]petdev=/.test(location.search))) return; mountFarmNote.on = true; /* gọi từ gate() của hàng nút khu khi Nông Trại đã mở cho mình */ boot.after(() => import('./farm/notify.js').then(({ mountFarmNotify }) => {
      farmNote = mountFarmNotify({ session, email: session.me.name, button: () => $('#zFarm'), inFarm: () => !!farm?.inside, idleMs: () => performance.now() - lastInput,
        goMine: () => { if (busyInGame()) return; loadFarm().then((f) => f?.lookMine()); } });
    }).catch((e) => console.warn('[farm-note]', e)), 8000); }
    $('#mePool').onclick = () => { if (busyInGame()) return; me.autoTarget = { x: rooms.poolEntry.x, z: rooms.poolEntry.z, rot: 0 }; focusOn(rooms.pool.center, 1.8, true); };
    // Admin: ⚙️ Cài đặt (quà Công Đức cả đội), chunk lười src/admin-settings.js. Máy chủ tự kiểm quyền.
    if (session.me.isAdmin && $('#meAdmin')) { $('#meAdmin').hidden = false; $('#meAdmin').onclick = () => import('./admin-settings.js').then((m) => m.openAdminSettings(session)).catch((e) => alert(`Không mở được cài đặt: ${e?.message || e}`)); }
    // Admin: bảng yêu cầu đặt lại mật khẩu đang chờ (realtime), duyệt một chạm.
    if (session.me.isAdmin) {
      const panel = document.createElement('div');
      panel.className = 'reset-reqs panel';
      panel.hidden = true;
      document.body.appendChild(panel);
      // Việc của admin: đổi mật khẩu (auth:resetRequests), đăng ký chờ duyệt và người mới tự đăng ký 3 ngày gần đây
      // (auth:signupRequests). Dựng lại mỗi khi một trong hai đổi nhưng giữ bộ phận đang chọn dở và nút đang chạy.
      let resets = [], signups = [];
      const busy = new Set();
      const SEEN_KEY = 'office-garden-seen-signups';
      const seen = new Set((() => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); } catch { return []; } })());
      const seenKey = (r) => `${r.name}|${r.at}`;
      const hhmm = (at) => new Date(at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const ddmm = (at) => new Date(at).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
      const deptSelect = (r) => `<select data-dept-of="${esc(r.name)}">${SELF_DEPTS.map(([v, l]) => `<option value="${v}" ${v === (r.dept ?? '') ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
      const who = (r) => `<b title="${esc(r.email)}">${esc(r.name)}<span class="muted">${esc(r.email)}</span></b>`;
      const drawReqs = (forget = null) => { // forget: tên vừa xử lý xong -> lấy bộ phận theo máy chủ, không giữ giá trị chọn dở
        const kept = new Map([...panel.querySelectorAll('[data-dept-of]')].filter((el) => el.dataset.deptOf !== forget).map((el) => [el.dataset.deptOf, el.value]));
        const pending = signups.filter((r) => !r.recent), fresh = signups.filter((r) => r.recent && !seen.has(seenKey(r)));
        panel.hidden = !resets.length && !pending.length && !fresh.length;
        // (30/11): ai biết email cũng gửi được yêu cầu kèm mật khẩu của họ -> nhắc cố định cạnh nút Duyệt; n ≥ 2 (nhiều yêu
        // cầu cho cùng email trong 30 phút, yêu cầu sau thay mật khẩu) -> cảnh báo đỏ, gọi xác nhận trước khi duyệt.
        panel.innerHTML = (resets.length ? `<div><b>🔑 Yêu cầu đổi mật khẩu</b> <span class="muted">(họ đã nhập mật khẩu mới, bạn chỉ cần duyệt)</span></div><div class="muted reset-note">⚠️ Chỉ duyệt khi người đó vừa nhắn trực tiếp cho anh</div>` + resets.map((r) => `<div class="row"><b>${esc(r.name)}</b><span class="muted">${hhmm(r.at)}</span><button data-approve="${esc(r.name)}" data-approve-n="${Number(r.n) || 1}">Duyệt</button></div>${(r.n ?? 1) >= 2 ? `<div class="reset-warn">Có ${Number(r.n)} yêu cầu cho email này trong 30 phút, gọi xác nhận trực tiếp trước khi duyệt</div>` : ''}`).join('') : '')
          + (pending.length ? `<div><b>⏳ Đăng ký chờ duyệt</b> <span class="muted">(đã xác nhận email)</span></div>` + pending.map((r) => `<div class="row signup">${who(r)}${deptSelect(r)}<button data-signup-ok="${esc(r.name)}">Duyệt</button><button class="no" data-signup-no="${esc(r.name)}">Từ chối</button></div>`).join('') : '')
          + (fresh.length ? `<div><b>👋 Người mới tự đăng ký</b> <span class="muted">(3 ngày gần đây; đổi bộ phận / xoá nếu đăng ký nhầm)</span></div>` + fresh.map((r) => `<div class="row signup">${who(r)}<span class="muted">${ddmm(r.at)}</span>${deptSelect(r)}<button class="no" data-remove-new="${esc(r.name)}" title="Xoá tài khoản">🗑</button><button class="seen" data-seen="${esc(seenKey(r))}" title="Đã xem, ẩn khỏi bảng">✓</button></div>`).join('') : '');
        for (const el of panel.querySelectorAll('[data-dept-of]')) if (kept.has(el.dataset.deptOf)) el.value = kept.get(el.dataset.deptOf);
        for (const el of panel.querySelectorAll('button')) if (busy.has(el.dataset.signupOk ?? el.dataset.removeNew ?? el.dataset.signupNo ?? el.dataset.approve)) el.disabled = true;
      };
      session.client.onUpdate('auth:resetRequests', { token: session.token }, (list) => { resets = list || []; drawReqs(); });
      session.client.onUpdate('auth:signupRequests', { token: session.token }, (list) => { signups = list || []; drawReqs(); });
      const run = async (name, el, fn) => { busy.add(name); el.disabled = true; try { await fn(); } finally { busy.delete(name); drawReqs(name); } };
      panel.addEventListener('change', (e) => {
        const sel = e.target.closest('[data-dept-of]');
        // Người mới đã vào văn phòng: đổi bộ phận ngay. Đăng ký chờ duyệt: bộ phận gửi kèm lúc bấm Duyệt.
        if (sel && signups.some((r) => r.recent && r.name === sel.dataset.deptOf)) run(sel.dataset.deptOf, sel, () => adminSetDept(sel.dataset.deptOf, sel.value || null, sel));
      });
      panel.addEventListener('click', (e) => {
        const b = e.target.closest('[data-approve]');
        if (b) return adminResetPassword(b.dataset.approve, Number(b.dataset.approveN) || 1);
        const ok = e.target.closest('[data-signup-ok]');
        if (ok) { const n = ok.dataset.signupOk; return run(n, ok, () => adminApproveSignup(n, panel.querySelector(`[data-dept-of="${CSS.escape(n)}"]`)?.value ?? '')); }
        const no = e.target.closest('[data-signup-no], [data-remove-new]');
        if (no) { const n = no.dataset.signupNo ?? no.dataset.removeNew; return run(n, no, () => adminRemoveAccount(n, !!no.dataset.signupNo)); }
        const sn = e.target.closest('[data-seen]');
        if (sn) { seen.add(sn.dataset.seen); try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-200))); } catch { /* bỏ qua */ } drawReqs(); }
      });
    }
    rooms.booth.userData.hit.userData.action = goBooth;
    // Máy bán nước: đi tới đứng trước máy, quay mặt vào máy rồi mua một lon (buyCan).
    vendHit.userData.title = 'Mua lon nước 🥤';
    vendHit.userData.action = () => {
      if (me.drink || inGame()) return;
      const v = rooms.vending.position;
      me.autoTarget = { x: v.x, z: v.z + 0.95, rot: Math.PI, open: () => buyCan(me) };
    };
    rooms.booth.userData.hit.userData.title = 'Vào photobooth tự sướng 📸';
    for (const f of rooms.photoWall.userData.frames) {
      f.plane.userData.title = () => (f.photo ? `Ảnh của ${f.photo.name} · bấm để xem to` : 'Khung trống · vào photobooth chụp nhé');
      f.plane.userData.action = () => {
        if (!f.photo) return;
        focusOn(f.plane.getWorldPosition(new THREE.Vector3()), 3.2);
        gallery.show(f.photo, rooms.photoWall.userData.frames.map((x) => x.photo).filter(Boolean));
      };
    }
    const texLoader = new THREE.TextureLoader();
    // Khung trên tường có tỉ lệ ảnh polaroid (360:334). Ảnh khác tỉ lệ quá 0.02 (4 cắt dọc, 6 cắt) được vẽ "vừa khung"
    // lên canvas nền trắng ngà rồi mới làm texture. Polaroid và lưới 2×2 (gần đúng tỉ lệ) thì dùng thẳng.
    const fitPhoto = (tex) => {
      const img = tex.image, iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      if (!iw || Math.abs(iw / ih - 360 / 334) < 0.02) return tex;
      const c = document.createElement('canvas');
      c.width = 512; c.height = Math.round(512 * 334 / 360);
      const g = c.getContext('2d'), s = Math.min(c.width / iw, c.height / ih) * 0.96;
      g.fillStyle = '#fafaf9'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, (c.width - iw * s) / 2, (c.height - ih * s) / 2, iw * s, ih * s);
      tex.dispose();
      return new THREE.CanvasTexture(c);
    };
    session.client.onUpdate('photos:list', { token: session.token }, (list) => {
      const frames = rooms.photoWall.userData.frames;
      frames.forEach((f, i) => {
        const photo = (list || [])[i] || null;
        if ((photo?.id || null) === f.id) return;
        f.id = photo?.id || null; f.photo = photo;
        const old = f.mat.map;
        if (!photo) { f.mat.map = null; f.mat.color.set('#d6d3d1'); f.mat.needsUpdate = true; old?.dispose(); }
        else texLoader.load(photo.thumb || photo.url, (tex) => { // tường ảnh dùng thumbnail (ảnh to chỉ tải khi mở xem)
          if (f.id !== photo.id) { tex.dispose(); return; }
          tex = fitPhoto(tex); // ảnh 4 cắt dọc / lưới: đặt vừa khung (không kéo méo), nền trắng như giấy ảnh
          tex.colorSpace = THREE.SRGBColorSpace; f.mat.map = tex; f.mat.color.set('#ffffff'); f.mat.needsUpdate = true;
          if (old && old !== tex) old.dispose(); // huỷ texture cũ sau khi đã thay, không để material trỏ vào texture đã huỷ
        }, undefined, () => { if (f.id === photo.id) { f.mat.map = null; f.mat.color.set('#fecaca'); f.mat.needsUpdate = true; } });
      });
    });
    $('#meRacer').onclick = () => { if (RACE_MAINTENANCE || games().some((g) => g.game.active)) return; const going = !rooms.sofaSeats.includes(me.sitting) && goSit(rooms.sofaSeats.find((st) => !seatTaken(st)) ?? rooms.sofaSeats[0]); focusOn(rooms.sofa.position, 1.8, going); }; // sofa kín (không đi) thì camera nhìn sofa
    if (RACE_MAINTENANCE) { const rb = $('#meRacer'); rb.disabled = true; rb.textContent = '🏎️ Đua xe · 🚧 Đang bảo trì'; rb.title = 'Đua xe đang bảo trì, sắp có bản mới'; }
    if (SNAKE_DEV) { const sb = $('#meArcade'); sb.textContent += ' · 🧪 chế độ thử'; sb.title = 'Tab mở với ?snakedev=1: khi Rắn bảo trì vẫn vào được bàn thử (nối thẳng WebRTC nay bật cho mọi người)'; }
    if (SNAKE_CLOSED) { const sb = $('#meArcade'); sb.disabled = true; sb.textContent = '🐍 Rắn · 🚧 Đang bảo trì'; sb.title = 'Rắn Công Sở đang bảo trì, sắp có bản mượt hơn'; }
    $('#meSplendor').onclick = () => walkTo(rooms.splendor, 2.2, 1.6);
    $('#meFind').onclick = () => focusOn(me.ch.root.position, 2.2);
    // 🚪 Cánh cửa thần kỳ = Phòng thay đồ #/thay-do (chủ sản phẩm 29–30/10, src/door.js + src/thay-do.js nạp lười, ở lại suốt): trang gộp 👤 Nhân vật (Tuỳ chỉnh cũ) + 🎄 Cửa hàng Noel (chỉ trong mùa) + 🎒 Kho đồ (chỉ khi máy có cờ hw-owned: đồ Halloween / Noel đã mua).
    // Chỉ vào qua cánh cửa (hoặc F5 ở #/thay-do); nút 👤 Nhân vật trên thanh dưới đã gỡ, nút 🛒 cũ đã bỏ.
    { const hasKho = String(me.avatar?.hat || '').startsWith('hw-') || String(me.avatar?.outfit || '').startsWith('xm-') || (() => { try { return localStorage.getItem('hw-owned'); } catch { return null; } })(); // đang đội mũ Halloween / mặc đồ Noel, hoặc cờ do kho / cửa hàng ghi khi tải kho có đồ
      const withPet = (a) => (me.avatar?.pet ? { ...a, pet: me.avatar.pet } : a); // 🦇 giữ avatar.pet (Píp) khi đổi đồ
      const petStore = async () => (petSum.store ||= (await import('./pet/store.js')).createStore(session));
      const room = { def: me.def, role: me.role, getAvatar: () => me.avatar, apply: (a) => rebuildCharacter(me, withPet(a)),
        save: (a) => session.client.mutation('people:saveAvatar', { token: session.token, avatar: withPet(a) }), // 1 ghi Convex mỗi lần rời trang (chỉ khi nháp khác)
        shop: hasKho ? (o) => import('./season/hw-kho.js').then((m) => m.createShop({ session, def: me.def, role: me.role, getStore: petStore, ...o })) : null,
        xmas: (o) => import('./season/xmas-shop.js').then((m) => m.createXmas({ session, getStore: petStore, ...o })), // 🎄 chunk tự kiểm mùa, ngoài mùa trả null (tab ẩn)
        aura: (o) => import('./pet/aura-shop.js').then((m) => m.createAuraShop({ session, getStore: petStore, ...o })) }; // ✨ Aura pet (quanh năm, chunk lười)
      let door = null; const mount = () => (door ||= import('./door.js').then((m) => m.mountDoor({ scene, camera, floor: layout.floor, nav, actionHits, me: () => me, busy: busyInGame, focusOn, sendPos: () => sendPosition(true, true), pos: layout.door, room })));
      boot.soon(() => mount().catch((e) => console.warn('[door]', e)), location.hash === '#/thay-do' ? 300 : 1000); } // Cửa thần kỳ là đồ trong cảnh: dựng luôn trong màn tải
  } else {
    for (const id of ['meFind', 'meSplendor', 'meArcade', 'meEmote', 'meGames', 'meBooth', 'meAlbum', 'meGym', 'mePool', 'meRing']) $(`#${id}`).hidden = true;
  }
  if (me) {
    const teleportTo = (focus) => (x, z, rot) => {
      leaveSeat(me);
      me.autoTarget = null;
      me.ch.root.position.set(x, 0, z);
      me.ch.root.rotation.y = rot;
      sendPosition(true, true);
      focusOn(focus.position, 2.0);
    };
    // Thả cảm xúc: bảng emoji, bấm là mọi người thấy trên đầu nhân vật của bạn.
    const emoteMenu = $('#emoteMenu');
    emoteMenu.innerHTML = EMOTES.map((e) => `<button data-emote="${e}">${e}</button>`).join('');
    $('#meEmote').onclick = () => { emoteMenu.hidden = !emoteMenu.hidden; };
    emoteMenu.addEventListener('click', (e) => {
      const b = e.target.closest('[data-emote]');
      if (!b) return;
      chat?.sendEmoji(b.dataset.emote);
      emoteMenu.hidden = true;
    });
    addEventListener('keydown', (e) => { if (e.key === 'Escape') { emoteMenu.hidden = true; gameMenu.hidden = true; } });
    // Menu trò chơi: gom các nút game vào một nút, bấm chọn trò thì menu tự đóng; bấm ra ngoài cũng đóng.
    const gameMenu = $('#gameMenu');
    $('#meGames').onclick = () => { gameMenu.hidden = !gameMenu.hidden; emoteMenu.hidden = true; };
    gameMenu.addEventListener('click', (e) => { if (e.target.closest('button')) gameMenu.hidden = true; });
    addEventListener('pointerdown', (e) => {
      if (!e.target.closest('#gameMenu, #meGames')) gameMenu.hidden = true;
      if (!e.target.closest('#emoteMenu, #meEmote')) emoteMenu.hidden = true;
    });

    chat = createChat({
      client: session.client, token: session.token, me: session.me, members,
      showBubble: (m, text, dur, isText = true) => showBubble(m, text, clock.elapsedTime, dur, isText),
      onGesture: onAction,
      onMyLastGesture: (kind, at) => { if (kind === 'kiss') lastKissAt = Math.max(lastKissAt, at); else lastPatAt = Math.max(lastPatAt, at); },
    });
    // Bàn Rắn (arcadeGames[0]; máy bắn ong cũ gỡ 05/11/2026).
    // Vào bàn Rắn: ngồi vào ghế trống gần nhất quay mặt vào bàn; hết ghế thì chỗ đứng, hết 14 chỗ thì đứng ngoài xem.
    // Nhãn trên bàn theo chỗ còn trống: ghế → "Vào bàn n/8 ghế", hết ghế còn chỗ đứng → "Đứng chơi n/6 chỗ", hết cả hai → "Bàn đã đầy · 👁 Xem".
    const snakeLabel = () => {
      const tk = (list) => list.filter((st) => seatTaken(st)).length, s = tk(rooms.snakeSeats), d = tk(rooms.snakeStands);
      return s < SNAKE_TABLE.seats ? `🐍 Rắn Công Sở · Vào bàn ${s}/${SNAKE_TABLE.seats} ghế` : d < SNAKE_TABLE.stands ? `🐍 Rắn Công Sở · Đứng chơi ${d}/${SNAKE_TABLE.stands} chỗ` : 'Bàn đã đầy · 👁 Xem';
    };
    const sitAtSnakeTable = () => {
      const p = me.ch.root.position, T = rooms.snakeTable.position, byDist = (a, b2) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b2.x - p.x, b2.z - p.z);
      const mine = me.sitting && (rooms.snakeSeats.includes(me.sitting) || rooms.snakeStands.includes(me.sitting) || [...rooms.snakeSeats, ...rooms.snakeStands].some((st) => Math.hypot(st.x - me.sitting.x, st.z - me.sitting.z) < 0.1));
      const spot = mine ? null : [...rooms.snakeSeats].filter((st) => !seatTaken(st)).sort(byDist)[0] || [...rooms.snakeStands].filter((st) => !seatTaken(st)).sort(byDist)[0]; // ghế trống gần nhất, hết ghế thì chỗ đứng
      me.autoTarget = null;
      if (spot) sitOn(me, spot);
      else if (!mine) { leaveSeat(me); const a = Math.atan2(p.x - T.x, p.z - T.z), r = SNAKE_TABLE.standR + 0.9; me.ch.root.position.set(T.x + Math.sin(a) * r, 0, T.z + Math.cos(a) * r); me.ch.root.rotation.y = a + Math.PI; } // bàn đầy cả 14 chỗ: đứng ngoài xem
      sendPosition(true, true);
      focusOn(T, 2.0);
    };
    // Bỏ quên 3 phút: game đóng, nhân vật đứng dậy lùi ra khỏi bàn (nhả ghế / chỗ đứng).
    const snakeAfk = () => {
      const T = rooms.snakeTable.position, p = me.ch.root.position;
      leaveSeat(me); const a = Math.atan2(p.x - T.x, p.z - T.z), r = SNAKE_TABLE.standR + 1.3;
      me.ch.root.position.set(T.x + Math.sin(a) * r, 0, T.z + Math.cos(a) * r); me.ch.root.rotation.y = a;
      sendPosition(true, true); showBubble(me, '⏸ Đã rời bàn vì lâu không thao tác', clock.elapsedTime, 4.5, true);
    };
    const arcadeOpts = ({ machine, screen }) => ({
      client: session.client, token: session.token, me: session.me, machine, screen,
      lockWalk: (on) => { walkLocked = on; keys.clear(); }, teleport: teleportTo(machine),
      onEnter: () => openSnake2048(), label: '🐍 Rắn Công Sở · vào bàn', title: '🐍 Rắn Công Sở', // bàn rắn: Space mở Rắn Công Sở, rắn cũ là nút "Cổ điển"
      approachFn: sitAtSnakeTable, range: 3.4, labelFn: snakeLabel, maintText: SNAKE_CLOSED ? SNAKE_MAINT_TEXT : undefined,
    });
    arcadeGames = rooms.arcades.map((a) => createSnake(arcadeOpts(a)));
    racer = createRacer({
      client: session.client, token: session.token, me: session.me, anchor: rooms.sofa, tv: rooms.tv, screen: rooms.tvScreen,
      lockWalk: (on) => { walkLocked = on; keys.clear(); },
      onEnter: () => openMoto(), // sofa: Space mở Đua xe, đua xe Brick cũ là nút "Cổ điển"
      // Ngồi xuống chỗ trống gần nhất trên sofa, quay mặt về TV.
      sit: () => {
        const p = me.ch.root.position;
        // Chỗ trống gần nhất (không ngồi đè người đang ngồi sofa); kín hết thì đành lấy chỗ gần nhất.
        const near = [...rooms.sofaSeats].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
        const seat = me.sitting && rooms.sofaSeats.includes(me.sitting) ? me.sitting : near.find((st) => !seatTaken(st)) ?? near[0];
        me.autoTarget = null;
        sitOn(me, seat);
        sendPosition(true);
        focusOn(rooms.sofa.position.clone().lerp(rooms.tv.position, 0.5), 2.2);
      },
    });
    // Võ đài: camera chuyển sang nhìn ngang đài trong trận, rung khi trúng đòn nặng.
    const fightCam = { saved: null, shakeT: 0, shakeA: 0 };
    fightCamState = fightCam;
    // Võ đài nạp khi cần (chunk riêng, dynamic import): chỉ khi mình tới gần đài (FIGHT_LOAD_M, xem vòng tick), để gói JS chính nhẹ hơn.
    // Lời thách đấu chỉ gửi cho người đang đứng trên đài, nên người ở xa chưa nạp võ đài cũng không lỡ tin nào.
    // Võ đài nạp khi cần (chunk riêng, dynamic import): khi mình tới gần đài (FIGHT_LOAD_M, xem vòng tick) hoặc nền sau FIGHT_IDLE_MS
    // (để bảng Elo trên đài vẫn hiện cho người ở xa), giúp gói JS tải lúc mở trang nhẹ hơn. Lời thách đấu chỉ gửi cho người đang đứng
    // trên đài nên người chưa nạp không lỡ tin. Nạp lỗi (bản deploy mới đã xoá chunk cũ, hoặc mạng) thì hiện thanh "Có bản mới, tải lại
    // trang" ngay (thử lại trong cùng tab vô ích); createFight chỉ chạy một lần.
    const makeFight = ({ createFight }) => {
      fight = createFight({
        client: session.client, token: session.token, me, bot: rooms.ringBot, anchor: rooms.ringAnchor, sign: rooms.ringSign, spark: rooms.spark, scene,
        lockWalk: (on) => { walkLocked = on; keys.clear(); },
        enter: () => { leaveSeat(me); me.autoTarget = null; me.tag.visible = false; rooms.ringBot.tag.visible = false; labelsDirty = true; for (const a of rooms.ringApron) a.visible = true; shadowDirty = true; }, // HUD đã có tên, ẩn nhãn cho khỏi che; hiện sàn sân khấu ngoài toà nhà
        exit: (spec) => {
          for (const a of rooms.ringApron) a.visible = false;
          setStanding(me.ch, true); me.ch.fightU = 0; me.tag.visible = true; rooms.ringBot.tag.visible = true; labelsDirty = true;
          if (!spec) { me.ch.root.position.set(rooms.ringEntry.x, 0, rooms.ringEntry.z); me.ch.root.rotation.y = -Math.PI / 2; } // xuống đài, đứng dưới chân bậc (quay về Game Room); khán giả đứng nguyên chỗ
          sendPosition(true, true);
        },
        checkUpdate: async () => { const n = await newDeploy(); if (n) showReloadBar(); return n; }, // đấu người khác bản: mình cũ thì hiện thanh "Có bản mới"
        onMove: (force) => { if (force !== 'beat') return sendPosition(true); if (session.relay?.connected && me?.free) session.relay.send({ t: 'pos', x: me.ch.root.position.x, z: me.ch.root.position.z, rot: me.ch.root.rotation.y, atSeat: false, sit: false }); }, // fight.js đã tự giãn nhịp (≤ 1 lần / 0,5 s), nên luôn gửi ngay: trên đài không có me.motion, nhịp sự kiện (posv) sẽ không gửi gì; 'beat': phòng chờ nhắc vị trí, chỉ qua relay (không ghi Convex)
        // Đấu người: relay chuyển lời thách đấu / phím / trạng thái trận; ai đang đứng trên đài (đã nối relay) thì thách đấu được.
        relay: session.relay || (session.local ? createLocalDuelRelay(session.me.name) : null), // bản local: relay giả qua BroadcastChannel (nhiều tab ?as=<tên>, ?lag= giả mạng chậm)
        memberByName: (name) => members.find((x) => x.def.name === name) || null,
        // Người đang ở đài theo vị trí relay mới nhất (không theo vị trí đang trượt trên màn), nới vùng đài 0,5 m (không tính chân bậc, chỗ người vừa rời đài đứng); vị trí của người ở phòng chờ được gửi ngay khi vào và nhắc mỗi 3 s.
        ringPeople: () => { const r = rooms.ring, M = 0.5, out = []; for (const [n, p] of session.relay?.people ?? []) if (n !== me.def.name && !p.sit && !p.atSeat && p.x > r.x0 - M && p.x < r.x1 + M && p.z > r.z0 - M && p.z < r.z1 + M && members.some((x) => x.def.name === n)) out.push(n); return out; },
        cam: {
          begin: () => {
            fightCam.saved = { target: controls.target.clone(), pos: camera.position.clone(), zoom: camera.zoom };
            camAnim = null; camFollow = false; controls.enabled = false; labelsDirty = true; // góc nhìn đài đặt mỗi khung trong tick
            fightCam.want = null; fightCam.trackDz = 0; fightCam.trackDy = 0; fightCam.cur = { ...FIGHT_CAM_HOME };
          },
          end: () => {
            controls.enabled = true; fightCam.shakeT = 0; fightCam.want = null; renderer.domElement.style.filter = '';
            if (camera.near !== 0.1) { camera.near = 0.1; camera.updateProjectionMatrix(); }
            const s = fightCam.saved;
            if (s) { controls.target.copy(s.target); camera.position.copy(s.pos); camera.zoom = s.zoom; camera.updateProjectionMatrix(); }
            focusOn(me.ch.root.position, Math.max(1.4, s?.zoom ?? 1.6)); labelsDirty = true;
          },
          shake: (a) => { fightCam.shakeA = Math.max(fightCam.shakeT > 0 ? fightCam.shakeA * fightCam.shakeT / 0.18 : 0, a * 0.1); fightCam.shakeT = 0.18; }, // đang rung: lấy mức lớn hơn giữa rung còn lại (đã tắt dần) và cú mới
          focus: (u, zm, lift, v = 0) => { fightCam.want = { dx: u, dz: v, zm, lift }; },
          unfocus: () => { fightCam.want = null; },
          shot: (o) => { fightCam.want = { ...FIGHT_CAM_HOME, ...o }; }, // cảnh phim K.O.: { dx, dz, zm, lift, az, el, rate, clip, spin }
          filter: (f) => { renderer.domElement.style.filter = f || ''; }, // hiệu ứng màu cả màn (X-quang, đen trắng…)
          track: (dz, dy = 0) => { fightCam.trackDz = dz; fightCam.trackDy = dy; },
        },
      });
      if (session.local) window.__fight = fight; // bản local: script đo (scripts/measure-fight-lag.mjs) đọc fight.probe()
    };
    fightLoader = () => import('./fight.js').then(makeFight, async (err) => {
      console.warn('Không nạp được võ đài', (await newDeploy()) ? '(đã có bản deploy mới)' : '', err);
      showReloadBar();
    });
    setTimeout(() => { if (fightLoader) { const load = fightLoader; fightLoader = null; load(); } }, FIGHT_IDLE_MS); // nạp nền khi trang đã yên
    // Đua xe / Rắn Công Sở: nạp chunk lúc bấm vào lần đầu (nạp lỗi vì bản deploy mới thì hiện thanh "Có bản mới", như võ đài); game cũ mở bằng nút "Cổ điển".
    let miniBusy = false;
    const miniLock = (on) => { walkLocked = on; keys.clear(); };
    const openMini = async (make, enter) => {
      if (miniBusy || games().some((g) => g.game.active)) return;
      miniBusy = true;
      try { const audio = await import('./sfx.js'); await make({ kit: audio.kit, music: audio.music, sfx: audio.sfx }); enter(); }
      catch (err) { console.warn('Không nạp được minigame', (await newDeploy()) ? '(đã có bản deploy mới)' : '', err); showReloadBar(); }
      finally { miniBusy = false; }
    };
    const openMoto = () => RACE_MAINTENANCE ? undefined : openMini(async (host) => { // bảo trì: không nạp chunk Đua xe
      if (moto) return;
      const { createMoto } = await import('./moto/moto.js');
      moto = createMoto({ me: session.me, lockWalk: miniLock, openClassic: () => racer.joinClassic(), host });
    }, () => { racer.sit(); moto.join(); });
    const openSnake2048 = () => SNAKE_CLOSED ? undefined : openMini(async (host) => { // bảo trì: không nạp chunk game rắn
      if (snake2048) return;
      const { createSnake2048 } = await import('./snake2048/snake2048.js');
      const snake = arcadeGames[0];
      // Bàn nhiều người đi qua relay (kênh 'snake'); bản local không có relay thì dùng kênh giữa các tab cùng trình duyệt (?as=<tên>) để thử.
      const relay = snakeRelay();
      snake2048 = createSnake2048({ client: session.client, token: session.token, me: session.me, lockWalk: miniLock, openClassic: () => snake.joinClassic(), host, relay, screen: rooms.arcades[0].screen, onAfk: snakeAfk });
      relay?.onMessage((msg) => snake2048?.onNet(msg));
    }, () => { arcadeGames[0].approach(); snake2048.join(); });
    splendor = createSplendor({
      client: session.client, token: session.token, me: session.me, table: rooms.splendor,
      lockWalk: (on) => { walkLocked = on; keys.clear(); },
      teleport: (x, z, rot) => {
        leaveSeat(me);
        me.autoTarget = null;
        me.ch.root.position.set(x, 0, z);
        me.ch.root.rotation.y = rot;
        sendPosition(true, true);
        focusOn(rooms.splendor.position, 2.0);
      },
    });
    // Rời trang / đăng xuất đang trong game thì báo Convex cho nhân vật về chỗ (Splendor đang chơi thì giữ chỗ).
    addEventListener('pagehide', () => { if (CONVEX_SITE_URL && games().some((g) => g.game.active)) navigator.sendBeacon(`${CONVEX_SITE_URL}/leave`, JSON.stringify({ token: session.token })); });
  }
  // Avatar (people:profiles, hiếm đổi) + vị trí. Vị trí lấy từ relay nếu đang nối (ai không có trong relay = đang ngồi ở chỗ,
  // vì relay báo 'leave' ngay khi người đó đóng tab); không có relay thì đăng ký people:positions của Convex như cũ.
  // people:positions vẫn được đọc một lần lúc mở app để khôi phục chỗ đứng của chính mình (applyPeople, lần đầu).
  const relay = session.relay;
  let splAway = new Map(); // tên -> chỗ ghế Splendor của người đang ở trang Splendor riêng (splendor.seatedAway, cập nhật khi splendor:label đổi)
  addEventListener('spl-seats', () => { splAway = new Map((splendor?.seatedAway?.() || []).map((a) => [a.name, a])); mergePeople(); });
  if (session.local) window.__splLabel = (l) => session.client.push('splendor:label', l); // QA local: giả nhãn bàn (người khác đang ở trang Splendor riêng)
  let peopleProfiles = null, peoplePositions = null, convexSeed = null, positionsSub = null, positionsPoll = null, polling = false, polledAt = 0, relayWaitOver = !relay;
  const mergePeople = () => {
    if (!peopleProfiles) return;
    const viaRelay = relay?.connected;
    if (!viaRelay && !peoplePositions) return;
    if (relay && !relayWaitOver && !viaRelay) return; // chờ relay một chút để lần đầu không đặt sai chỗ rồi đi bộ lại
    if (viaRelay && !convexSeed && !peopleLoaded) return; // lần đầu cần chỗ đứng cũ của mình từ Convex
    const fromConvex = new Map((viaRelay ? convexSeed ?? [] : peoplePositions).map((p) => [p.name, p]));
    applyPeople(peopleProfiles.map((u) => {
      let position = fromConvex.get(u.name) ?? null;
      if (viaRelay && u.name === session.me.name && mePassive && relay.people.has(u.name)) position = relay.people.get(u.name); // tab phụ: theo tab đang điều khiển
      else if (viaRelay && u.name !== session.me.name) {
        const rp = relay.people.get(u.name);
        position = rp ?? { x: 0, z: 0, rot: 0, atSeat: true, sit: false, updatedAt: Date.now() };
      }
      // Đang ở trang Splendor riêng (có ghế trong splendor:label, không còn trong relay / vị trí Convex đã cũ): vẽ ngồi đúng ghế Splendor.
      // 0 tin relay / 0 đọc Convex mới: splendor:label mọi máy đã theo dõi sẵn (7.15).
      if (u.name !== session.me.name && !(viaRelay && relay.people.has(u.name))) {
        const away = splAway.get(u.name);
        if (away && (viaRelay || !position || position.atSeat || Date.now() - (position.updatedAt ?? 0) > OFFLINE_AFTER)) position = { x: away.x, z: away.z, rot: away.rot, atSeat: false, sit: true, sitH: 0.58, updatedAt: Date.now() };
      }
      return { name: u.name, avatar: u.avatar, position };
    }));
  };
  // Dự phòng: relay không nối được -> hỏi lại people:positions mỗi FALLBACK_POLL_MS (chỉ khi tab đang hiện); nối lại được -> thôi.
  // Không đăng ký onUpdate: mỗi lần ai đó ghi vị trí, query sẽ chạy lại ở mọi tab (đốt Convex khi relay hết hạn mức cả ngày).
  // Không cấu hình relay (dev máy mình) thì theo dõi onUpdate như trước.
  const pollPositions = () => {
    if (document.hidden || polling || !positionsPoll) return;
    polling = true;
    session.client.query('people:positions', { token: session.token })
      .then((list) => { if (positionsPoll) { peoplePositions = list; polledAt = Date.now(); mergePeople(); } })
      .catch(() => {}).finally(() => { polling = false; });
  };
  addEventListener('visibilitychange', () => { if (Date.now() - polledAt > 5000) pollPositions(); }); // chuyển tab liên tục không hỏi dồn
  const syncPositionsSource = () => {
    if (relay?.connected || (relay && !relayWaitOver)) {
      if (positionsSub) { positionsSub(); positionsSub = null; peoplePositions = null; }
      if (positionsPoll) { clearInterval(positionsPoll); positionsPoll = null; peoplePositions = null; }
    } else if (relay) {
      if (!positionsPoll) { positionsPoll = setInterval(pollPositions, FALLBACK_POLL_MS); pollPositions(); }
    } else if (!positionsSub) {
      positionsSub = session.client.onUpdate('people:positions', { token: session.token }, (list) => { peoplePositions = list; mergePeople(); });
    }
  };
  session.client.onUpdate('people:profiles', { token: session.token }, (list) => { peopleProfiles = list; mergePeople(); });
  if (relay) {
    session.client.query('people:positions', { token: session.token }).then((list) => { convexSeed = list; mergePeople(); }).catch(() => { convexSeed = []; mergePeople(); });
    relay.onPeople(() => { multiTabSync(relay); mergePeople(); });
    // Thao tác trong tab này (bấm / gõ phím, trừ ô chữ) = dùng tab này: giành lại quyền điều khiển nhân vật (chưa gửi gì; lần đi kế tiếp mới gửi).
    const claim = (e) => { if (mePassive && me && !e.target?.closest?.('input, textarea, select')) setPassive(false); };
    addEventListener('pointerdown', claim, true);
    addEventListener('keydown', claim, true);
    // Hạn mức relay (src/budget.js): từ 70 % hiện chữ nhỏ "⚡ Tiết kiệm relay" ở thanh trên cùng (ngay sau chip nguồn dữ liệu bên phải logo, vẫn thấy khi đang
    // đấu võ đài / chơi game), 95 % trở lên relay tự ngắt tới 7:00.
    const badge = document.createElement('span'); badge.className = 'budget-badge';
    const src = document.getElementById('source'); if (src) src.after(badge); else document.body.appendChild(badge);
    const showBudget = () => { const bl = relay.blocked, lv = budgetLevel(relay), txt = bl ? (bl.day ? '⛔ Bạn đã dùng hết lượt realtime hôm nay, mở lại lúc 07:00' : '⏸ Realtime tạm dừng 5 phút (gửi quá nhanh)') : budgetText(lv); if (badge.textContent !== txt) badge.textContent = txt; badge.classList.toggle('on', !!txt); badge.title = Number.isFinite(relay.budget) ? `Hạn mức relay hôm nay đã dùng ${Math.round(relay.budget * 100)} % (đặt lại lúc ${BUDGET.resetAt})` : ''; };
    relay.onBudget(showBudget);
    relay.onReload?.(showReloadBar); // relay đóng kênh với bản app cũ (MIN_PROTO): mời tải lại
    relay.onStatus(showBudget);
    relay.onStatus((on) => {
      syncPositionsSource();
      // Vừa nối (lại) relay: báo ngay chỗ mình đang đứng để người khác thấy.
      if (on && mePassive) { /* tab phụ: tab đang điều khiển đã báo chỗ */ }
      else if (on && me?.free) { lastStill = ''; sentMotion = null; sendPosition(true); } // relay đã quên mình: không coi là tin trùng
      // Đang ngồi ở chỗ: báo "có mặt" cho relay (chỉ relay, không ghi Convex) để người khác biết mình trực tuyến.
      else if (on && me && !me.dive) { lastSentPos = { x: me.ch.root.position.x, z: me.ch.root.position.z, rot: me.ch.root.rotation.y, atSeat: true, sit: false }; session.relay.send({ t: 'pos', ...lastSentPos }); }
    });
    setTimeout(() => { relayWaitOver = true; syncPositionsSource(); mergePeople(); }, 2500);
  }
  syncPositionsSource();
  // Người offline không phát sinh cập nhật từ Convex -> tự kiểm tra lại định kỳ để cho họ về chỗ. Đang hỏi lại vị trí (relay rớt)
  // mà dữ liệu đã cũ (tab ẩn không hỏi) thì bỏ qua, kẻo cho mọi người về chỗ rồi lần hỏi kế lại đưa họ ra.
  setInterval(() => { if (!positionsPoll || Date.now() - polledAt < 2 * FALLBACK_POLL_MS) applyPeople(lastPeople); }, 10_000);
  if (me) {
    // Nhịp tim: tin đứng yên (now: không kèm chuyển động cũ, ghi mốc Convex luôn), không bị bỏ như tin trùng. Đang nhảy cầu: vị trí giữa chừng không khớp seat nào.
    setInterval(() => { if (me.free && !me.dive) { lastStill = ''; sendPosition(true, true); } }, HEARTBEAT);
    // Tab ẩn thì không có khung hình (nhân vật đứng lại): báo ngay tin dừng, để máy khác không ngoại suy mình chạy tiếp.
    addEventListener('visibilitychange', () => { if (document.hidden && me.free && !me.dive && sentMotion) sendPosition(true, true); });
    // Đóng tab: WebSocket không kịp gửi mutation, nên dùng sendBeacon tới HTTP action /leave.
    // Nếu beacon cũng không tới thì OFFLINE_AFTER sẽ cho về chỗ sau 120 giây.
    addEventListener('pagehide', () => {
      if (me.free && !mePassive && CONVEX_SITE_URL) navigator.sendBeacon(`${CONVEX_SITE_URL}/leave`, JSON.stringify({ token: session.token }));
    });
  }
}

renderTopbar();
renderOffices();
renderFilters();
renderTaskList();
camera.updateProjectionMatrix();
focusOn(CENTER, fitZoom());
// 🏋️ Gym có giáo án: chunk src/gym/ nạp khi nhân vật mình tới cách khối gym ≤ 15 m (kiểm 1 lần / giây) hoặc bấm 🏋️ Gym.
// Chạy ở máy mình, 0 tin relay mới, chunk không gọi Convex (tiến độ / checkin đi qua src/gym/state.js của khối A). Robot HLV của người khác suy từ vị trí sẵn có.
let gymLoad = null, gymFailAt = -1e9;
if (/^#gym\//.test(location.hash)) history.replaceState(null, '', location.pathname + location.search); // F5 khi đang ở màn một trạm gym: về văn phòng bình thường
// Camera cận cảnh khi làm quest gym (route #gym/<trạm>, gym 3.7h + 13.1): 0,6 s chuyển sang góc đặt sẵn của trạm, bám theo (làm mượt 0,25 s); thoát thì bay về
// chỗ cũ 0,6 s. get() → { x, z, y?, az? (hướng camera nhìn từ, 0 = từ phía +z), el? (ngẩng, mặc định 0,35), h? (chiều cao khung nhìn m) | w? (chiều ngang m, mặc định 7),
// up? (đẩy nhân vật lên phần trên màn, phần của khung nhìn), clip? (cắt vật gần camera hơn tâm − clip m, mặc định 9) }. Chỉ đổi camera, không vẽ thêm cảnh.
let swimCam = null;
function setSwimCam(get) {
  if (get) { const keep = swimCam?.from; swimCam = { get, t: 0, back: false, from: keep || { t: controls.target.clone(), p: camera.position.clone(), z: camera.zoom, near: camera.near }, cur: null }; camAnim = null; camFollow = false; return; } // vào trạm khi camera còn đang bay về: giữ mốc "chỗ cũ" ban đầu (không lấy góc cận cảnh dở dang làm chỗ về)
  if (swimCam && !swimCam.back) { swimCam.back = true; swimCam.t = 0; swimCam.start = { t: controls.target.clone(), p: camera.position.clone(), z: camera.zoom }; }
}
function updateSwimCam(dt) {
  const s = swimCam, D = 132, o = s.get(), f = s.from, el = o.el ?? 0.35, az = o.az ?? 0, ce = Math.cos(el);
  camAnim = null; camFollow = false;
  const zoomW = Math.min(controls.maxZoom * 2, o.h ? (camera.top - camera.bottom) / o.h : (camera.right - camera.left) / (o.w || 7)); // bơi: ~7 m ngang, người nằm bơi ~⅓ màn
  const viewH = (camera.top - camera.bottom) / zoomW;
  const want = new THREE.Vector3(o.x, (o.y ?? -0.6) - ((o.up || 0) * viewH) / ce, o.z); // up: hạ tâm nhìn để nhân vật nằm ở phần trên màn
  s.cur = s.cur ? s.cur.lerp(want, 1 - Math.exp(-dt / 0.25)) : want.clone();
  const wantP = s.cur.clone().add(new THREE.Vector3(D * ce * Math.sin(az), D * Math.sin(el), D * ce * Math.cos(az)));
  s.t = Math.min(1, s.t + dt / (o.tin || 0.6)); const k = ease(s.t); // tin: giây chuyển vào (trạm gym 1,2 s cho êm)
  if (!s.back) {
    controls.target.lerpVectors(f.t, s.cur, k); camera.position.lerpVectors(f.p, wantP, k); camera.zoom = THREE.MathUtils.lerp(f.z, zoomW, k);
    camera.near = D - (o.clip ?? 9); // cắt tường / cột / máy gần camera hơn nhân vật
    if (o.ox) { const sh = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az)).multiplyScalar(o.ox * (camera.right - camera.left) / camera.zoom); controls.target.add(sh); camera.position.add(sh); } // ox: dịch tâm nhìn sang phải (nhân vật lệch trái) nhường cột HUD
    if (o.sx || o.sy || o.zk) { const wpp = viewH / renderer.domElement.clientHeight, dx = (o.sx || 0) * wpp, dy = (o.sy || 0) * wpp, sh = new THREE.Vector3(Math.cos(az) * dx - Math.sin(el) * Math.sin(az) * dy, ce * dy, -Math.sin(az) * dx - Math.sin(el) * Math.cos(az) * dy); controls.target.add(sh); camera.position.add(sh); camera.zoom *= 1 + (o.zk || 0); } // rung / zoom giật (boxing v3)
  } else {
    controls.target.lerpVectors(s.start.t, f.t, k); camera.position.lerpVectors(s.start.p, f.p, k); camera.zoom = THREE.MathUtils.lerp(s.start.z, f.z, k);
    if (s.t >= 1) { camera.near = f.near; swimCam = null; }
  }
  camera.lookAt(controls.target); camera.updateProjectionMatrix();
}
function loadGym() {
  if (gymLoad || !me) return gymLoad;
  gymLoad = Promise.all([import('./gym/index.js'), import('./gym/card.js')]).then(([{ mountGym }, { openGymCard }]) => {
    gym = mountGym({ scene, camera, renderer, nav, seats, seatHits, actionHits, layout, rooms, me: () => me, goSit, seatTaken, focusOn, busy: busyInGame,
      openGymCard: () => session?.me && openGymCard(session.me.name), // thẻ gym của khối A (bảng giáo án, robot, "Mở thẻ gym ›")
      swimCam: (get) => setSwimCam(get), bubbleAt: (m, s) => showBubble(m, s, clock.elapsedTime, 2.5, true),
      lockWalk: (on) => { walkLocked = on; keys.clear(); }, bubble: (s) => showBubble(me, s, clock.elapsedTime, 2.2, true), sendPos: () => sendPosition(true),
      members: () => members });
  }).catch((e) => { gymLoad = null; gymFailAt = Date.now(); console.warn('[gym]', e); });
  return gymLoad;
}
// ❌⭕ Sảnh Caro (src/den/co/sanh.js, chunk lười; -s): lớp phủ, khoá đi lại; act caro của tin vị trí sẵn có ('caro:wait' / 'caro:play' / 'caro:in')
// chỉ gửi khi đổi (1 tin vị trí), xoá thì chỉ xoá act caro (không đụng act quest bơi / Aha). Relay / Convex không thêm gì.
let caroLobby = null;
const caroAct = (a) => { if (!me) return; if (a) { if (me.act === a) return; me.act = a; } else { if (!me.act?.startsWith('caro:')) return; me.act = null; } sendPosition(true); };
function openCaroLobby() {
  if (caroLobby || !me || busyInGame()) return;
  caroLobby = import('./den/co/sanh.js').then(({ openLobby }) => openLobby({ relay: session?.relay || null, session, name: session?.me?.name || me.def.name, setAct: caroAct,
    lockWalk: (on) => { walkLocked = on; keys.clear(); }, onClose: () => { caroLobby = null; } })).catch((e) => { caroLobby = null; console.warn('[caro]', e); });
}
// ☁️ Đảo Đền An Lành (src/den/): đi tới (A* qua thang cuốn) rồi gọi open khi tới nơi
const denWalkTo = (x, z, rot, open) => { if (!me || busyInGame() || walkLocked) return; standUp(me); me.autoTarget = { x, z, rot, ...(open ? { open } : {}) }; };
let batZoomT = 0; // 🥣 hẹn trả maxZoom camera sau buổi bát xướng
function loadDen() {
  if (denLoad || !me) return denLoad;
  denLoad = import('./den/index.js').then(({ mountDen }) => {
    den = mountDen({ scene, camera, geo: DEN, nav, actionHits, seats, seatHits, session, me: () => me, self: () => session?.me || (me && { name: me.def.name }), pos: () => me?.ch.root.position || null,
      busy: () => inGame() || !!garden?.modal || document.body.classList.contains('route-on') || document.body.classList.contains('pc-open'), walkTo: denWalkTo, musicOn: () => lofi.playing, members: () => members,
      // quỳ lắc xăm (khu-den 15.2): chỗ ngồi pose 'quy' sẵn có, tin vị trí 1 lần lúc quỳ + 1 lần lúc đứng (như ngồi ghế), relay / Convex không thêm gì
      kneel: (seat) => { if (!me) return false; if (!seat) { if (me.sitting?.pose === 'quy') { standUp(me); sendPosition(true); } return true; } if (seatTaken(seat)) return false; me.autoTarget = null; sitOn(me, seat); sendPosition(true); return true; },
      // bàn cờ đảo am: ngồi / đứng như ghế đá (1 tin vị trí mỗi lần, không kênh mới); màn chơi mở thì khoá đi lại (phím thuộc màn chơi)
      sit: (seat) => { if (!me) return false; if (!seat) { if (me.sitting?.co) { standUp(me); sendPosition(true); } return true; } if (seatTaken(seat)) return false; me.autoTarget = null; sitOn(me, seat); sendPosition(true); return true; },
      // 🥣 buổi bát xướng (sound-bath): ngồi / đứng bồ đoàn nghe bát như ghế đá (seat.bat, 1 tin vị trí mỗi lần); camera zoom 0,8 s vào cô + bát
      // (nửa khung `half` m), trả mức zoom cũ để viewBack về lại
      batSit: (seat) => { if (!me) return false; if (!seat) { if (me.sitting?.bat) { standUp(me); sendPosition(true); } return true; } if (seatTaken(seat)) return false; me.autoTarget = null; sitOn(me, seat); sendPosition(true); return true; },
      // (maxZoom 4 của OrbitControls nới tạm tới ≤ 8 trong buổi rồi trả lại sau khi camera về xong, để cận cảnh không bị kẹp giật)
      view: (x, z, half) => { const z0 = camera.zoom, want = Math.min(8, (camera.top - camera.bottom) / (2 * half)); clearTimeout(batZoomT); controls.maxZoom = Math.max(4, want); focusOn(new THREE.Vector3(x, 0, z), want); return z0; },
      viewBack: (z0) => { if (me) focusOn(me.ch.root.position, Math.min(4, z0 || camera.zoom), true); clearTimeout(batZoomT); batZoomT = setTimeout(() => { controls.maxZoom = 4; }, 900); },
      seatTaken, lockWalk: (on) => { walkLocked = on; keys.clear(); }, openCaro: () => openCaroLobby(),
      // bàn cờ chơi với người (co-xep-hang): tên người khác đang ngồi đúng chỗ đó (cờ ngồi / chỗ ngồi đang tới), 0 tin
      seatWho: (seat) => members.find((m) => m !== me && ((m.sitting && Math.hypot(m.sitting.x - seat.x, m.sitting.z - seat.z) < SEAT_EPS) || (m.remote?.chair && Math.hypot(m.remote.x - seat.x, m.remote.z - seat.z) < SEAT_EPS)))?.def.name || null });
    if (/^(localhost|127\.)/.test(location.hostname)) window.__den = den; // QA local
  }).catch((e) => { denLoad = null; denFailAt = Date.now(); console.warn('[den]', e); });
  return denLoad;
}
if (/^(localhost|127\.)/.test(location.hostname)) window.__mt = { passive: () => mePassive }; if (/^(localhost|127\.)/.test(location.hostname)) window.__denQA = { DEN, layout, me: () => me, members: () => members, select: (n) => selectMember(members.find((x) => x.def.name === n)), fol: () => fol(), keys, tp: (x, z) => { if (me) { me.ch.root.position.set(x, 0, z); me.autoTarget = null; focusOn(new THREE.Vector3(x, 0, z), camera.zoom, true); } }, walk: (x, z) => denWalkTo(x, z), path: (x0, z0, x1, z1) => navPath(new THREE.Vector3(x0, 0, z0), new THREE.Vector3(x1, 0, z1)), hits: (x, z, r = 0.35) => nav.hits(x, z, r), sit: (x, z) => { const st = seats.reduce((b, q) => (Math.hypot(q.x - x, q.z - z) < Math.hypot(b.x - x, b.z - z) ? q : b)); if (me && Math.hypot(st.x - x, st.z - z) < 0.5) { me.autoTarget = null; me.ch.root.position.set(st.x, 0, st.z); sitOn(me, st); return st; } return null; }, view: (x, z, zm) => focusOn(new THREE.Vector3(x, 0, z), zm ?? camera.zoom), seats: () => seats, rooms, scene, info: () => ({ ...renderer.info.render }) }; // QA local: dịch chuyển / đi tới
if (me) boot.after(() => { if (khuPending().length) import('./khuMoiGuide.js').then(({ mountKhuMoi }) => { khuGuide = mountKhuMoi({ scene, camera, canvas: renderer.domElement, geo: DEN, me: () => me?.ch.root.position, path: navPath, focusOn: (v) => focusOn(v, camera.zoom), bar: null, // ui-v2/08: thanh dưới bỏ chip Thiên Cảnh Đài (đã có nút ⛩️ ở hàng khu trên) // ✨ chunk lười: chỉ khi có khu chưa ghé trong 7 ngày
  busy: () => inGame() || !!garden?.modal || document.body.classList.contains('route-on'), walk: (x, z) => { if (!me || busyInGame() || walkLocked) return false; standUp(me); me.autoTarget = { x, z, tag: 'khu' }; return true; }, cancelWalk: () => { if (me?.autoTarget?.tag === 'khu') me.autoTarget = null; },
  chime: () => import('./sfx.js').then((a) => a.sfx.play('turn')).catch(() => {}) }); }).catch((e) => console.warn('[khu]', e)); }, 4000);
// 🎤 Phòng Karaoke VIP (spec client "Phòng Karaoke VIP"): trang trí + mic + 💃 ở chunk lười, nạp sau (boot.soon); khách chỉ xem cũng thấy phòng.
boot.soon(() => import('./karaoke/room.js').then(({ mountKaraRoom }) => { kara = mountKaraRoom({ scene, camera, geo: KG, actionHits, keys, music: { pause: () => { const id = lofi.playing && lofi.track.id; if (id) { lofi.stop(); renderMusicBtn(); } return id; }, resume: (id) => { if (id && !lofi.playing) { lofi.play(id); renderMusicBtn(); } } }, members: () => members, me: () => me, session,
  goSit, seatTaken, focusOn, standUp, busy: () => inGame() || !!garden?.modal, bubble: (s) => me && showBubble(me, s, clock.elapsedTime, 2.4, true), sendPos: () => sendPosition(true), dirty: () => { labelsDirty = true; lastFrame = 0; },
  lockWalk: (on) => { walkLocked = on; keys.clear(); }, relayHigh: () => (session?.relay?.budget ?? 0) >= 0.95, openRank: (k) => import('./xephang.js').then((x) => x.openRank(k)).catch(() => {}) }); }).catch((e) => console.warn('[karaoke]', e)), 1500);
if (me) boot.soon(() => import('./den/gate.js').then(({ mountDenGate }) => { denGate = mountDenGate({ scene, geo: DEN, G: layout.garden, me: () => me, go: (x, z, rot) => { denWalkTo(x, z, rot); focusOn(new THREE.Vector3(x, 0, z), camera.zoom, true); }, busy: () => inGame() || !!garden?.modal || document.body.classList.contains('route-on'), drawn: () => !!den?.todayNo() || drawnToday(whoKey(session?.me || { name: me.def.name })) }); }).catch((e) => console.warn('[den] gate', e)), 2500); // cổng + biển + lời mời: chunk nhỏ nạp sau 2,5 s (trước khi ai kịp đi tới vườn)
// Nạp khi nhân vật HOẶC tâm camera cách khu ≤ 15 m (05/11, chủ sản phẩm "mới vào không hiển thị luôn vùng đất": kéo camera sang đảo mà nhân vật còn ở văn phòng thì trước đây chỉ thấy trời trống)
const denNear = (p) => { const D = layout.den, dx = Math.max(D.x0 - p.x, 0, p.x - D.x1), dz = Math.max(D.z0 - p.z, 0, p.z - D.z1); return dx * dx + dz * dz <= 225; };
setInterval(() => { if (denLoad || !me || document.hidden || Date.now() - denFailAt < 60_000) return; if (denNear(me.ch.root.position) || denNear(controls.target)) loadDen(); }, 1000);
// Vào lại app mà chỗ đứng cũ (khôi phục từ people:positions, applyPeople lần đầu) ở ngoài văn phòng (Thiên Cảnh Đài / Vườn Pet): camera bay tới mình thay vì
// đứng ở toàn cảnh văn phòng, khu đảo nạp ngay (không chờ nhịp 1 s). Người dùng đã tự kéo / zoom camera thì thôi. 0 Convex / relay.
function startAtMe(pos) {
  if (!me || camTouched || inBounds(pos, ALL)) return;
  if (denNear(pos)) loadDen();
  focusOn(me.ch.root.position, START_OUT_ZOOM);
}
setInterval(() => { if (gymLoad || !me || document.hidden || Date.now() - gymFailAt < 60_000) return; /* nạp hỏng (mạng): thử lại sau 1 phút */ const p = me.ch.root.position, G = layout.gym, dx = Math.max(G.x0 - p.x, 0, p.x - G.x1), dz = Math.max(G.z0 - p.z, 0, p.z - G.z1); if (dx * dx + dz * dz <= 225) loadGym(); }, 1000);
tick();
// 💩 Event "Mưa phân" 29/10 (chủ sản phẩm): bảng thông báo 15:30–16:30 + toast 16:00; chunk nhỏ chỉ nạp đúng ngày (hoặc ?empmin= khi QA).
if (new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10) === '2026-10-29' || new URLSearchParams(location.search).has('empmin')) import('./season/event-mua-phan.js').then(({ startEventMuaPhan }) => startEventMuaPhan({ busy: () => inGame() || document.body.classList.contains('pc-open'), onGarden: () => document.getElementById('mePets')?.click() })).catch(() => {});
// Bảng hướng dẫn "🎮 GAME ROOM có gì" (chunk lười src/vinhdanh.js, 06/11): vẽ mặt bảng một lần, không tải dữ liệu (Góc Vinh Danh cũ đọc top3:week mỗi lần vào phòng: bỏ).
boot.soon(() => import('./vinhdanh.js').then(({ paintGameGuide }) => paintGameGuide(rooms.fameBoard, () => { lastFrame = 0; })).catch((e) => console.warn('[vinhdanh]', e)), 1500);
// 🦇 Píp bay theo chủ (chunk src/season/bip.js): "Píp ở lại sau mùa", chỉ nạp khi có người mang Píp (avatar.pet === 'bip'); điều kiện mùa Halloween gỡ 02/11/2026. QA local: ?bipdemo=1|nest|ap|hatched.
var bip = null;
// 💞 Đồ đôi Noel: chunk src/season/xm-doi.js chỉ nạp khi có người mặc trang phục Noel (rebuildCharacter). Tính ở máy mình từ avatar.outfit
// (hồ sơ people sẵn có) + vị trí relay sẵn có: relay 0 tin, Convex 0 câu. Photobooth hỏi partner() để có khung tim.
// 🎄 Noel văn phòng (chunk mùa src/season/noel-office.js): chỉ import khi XM_ON (ngày VN trong XM_SEASON; QA local ?xmnow=YYYY-MM-DD). 0 Convex / relay / Worker.
var xmOffice = null;
if (XM_ON) boot.after(() => import('./season/noel-office.js').then(({ mountNoelOffice }) => { xmOffice = mountNoelOffice({ scene, camera, renderer, cafe: rooms.cafeXm, rooms, layout, nav, actionHits,
  members: () => members, me: () => me, user: session?.me?.email || session?.me?.name, inGame, busy: () => inGame() || !!garden?.modal, setTheme: xmTheme }); }).catch((e) => console.warn('[noel-office]', e)), 1500);
// ⛄ Ném Tuyết Văn Phòng (chunk mùa src/season/snow-gate.js → snow.js): nút ⛄ trong mùa + khung giờ; act 'snow' đi kèm tin pos, kênh relay 'sn'.
var snowGate = null;
if (XM_ON) boot.after(() => import('./season/snow-gate.js').then(({ mountSnowGate }) => { snowGate = mountSnowGate({ scene, layout, rooms, nav, members: () => members, me: () => me, isOnline,
  relay: () => session?.relay || null, onRelay: (fn) => session?.relay?.onMessage(fn), inGame, sendPos: () => { if (me) sendPosition(true); },
  dirty: () => { lastFrame = 0; }, kick: () => { lastInteract = performance.now(); },
  pet: async () => (petSum.store ||= (await import('./pet/store.js')).sharedStore(session)), // GET /snow/me, POST /snow/freeze (Worker pet)
  toast: (text) => { snowToast?.remove(); const e = (snowToast = document.createElement('div')); e.className = 'petoffer'; e.textContent = text; document.body.appendChild(e); setTimeout(() => e.remove(), 3500); } }); }).catch((e) => console.warn('[snow]', e)), 3000);
var snowToast = null; // toast ⛄ mới thay toast cũ (không chồng)
var xmDuo, xmDuoLoad; // không gán ở đây: rebuildCharacter có thể đã gọi loadDuo trước dòng này (var nâng lên đầu)
function loadDuo() {
  xmDuoLoad = import('./season/xm-doi.js').then((d) => {
    xmDuo = d.mountDuo({ members, me: () => me, isOnline, CSS2DObject, dirty: () => { labelsDirty = true; lastFrame = 0; },
      toast: (text) => { const e = document.createElement('div'); e.className = 'petoffer'; e.textContent = text; document.body.appendChild(e); setTimeout(() => e.remove(), 6000); } });
  }).catch((e) => { xmDuoLoad = null; console.warn('[xm-doi]', e); });
}
// 💡 Aha, trợ lý SangLN (bước 1 kịch bản, chunk lười src/aha/: robot bay riêng ở máy từng người, 0 Convex / 0 relay; nạp sau 10 s.
var aha = null;
boot.soon(() => import('./aha/index.js').then(({ mountAha }) => {
  const F = layout.floor, c0 = layout.corridors[0] ?? F.z0 + 4, c1 = layout.corridors[1] ?? c0 + 6, gw = layout.gymWalk, G = layout.gym, gd = layout.garden;
  const points = [ // 8 điểm dừng: sảnh → 2 khu làm việc → Café → Game Room → Photobooth → cửa Vườn Pet → Gym
    { name: 'Sảnh', x: (F.x0 + layout.walkRight) / 2, z: c0 }, { name: 'Khu làm việc 1', x: F.x0 + 3, z: c0 }, { name: 'Khu làm việc 2', x: layout.walkRight - 1.5, z: c1 },
    { name: 'Café', x: rooms.cafe.center.x, z: rooms.cafe.center.z }, { name: 'Game Room', x: rooms.game.center.x, z: rooms.game.center.z },
    { name: 'Photobooth', x: rooms.booth.position.x - 1.2, z: rooms.booth.position.z }, { name: 'Cửa Vườn Pet', x: gd.x1 + 1.2, z: gd.doorZ }, { name: 'Gym', x: (gw.x0 + gw.x1) / 2, z: G.z0 + 2 }];
  const GO = { booth: '#meBooth', gym: '#meGym', pool: '#mePool', pets: '#mePets', ring: '#meRing', splendor: '#meSplendor', racer: '#meRacer', cafe: '#goCafe', game: '#goGame' };
  const ZN = [[rooms.cafe, 'Café'], [rooms.game, 'Game Room'], [G, 'Gym & Hồ bơi'], [gd, 'Vườn Pet'], [layout.smoke, 'Khu hút thuốc'], [layout.arena, 'Võ đài']];
  aha = mountAha({ scene, nav, actionHits, points, me: () => me?.ch.root.position || null, meName: () => me?.def.name || '',
    myTasks: () => (me ? activeTasksOf(me.def.id).map((t) => ({ id: t.id, title: t.title, status: t.status })) : []),
    busy: () => inGame() || !!garden?.modal || document.body.classList.contains('route-on') || document.body.classList.contains('pc-open'),
    go: (k) => (k === 'seat' ? goSeat() : document.querySelector(GO[k])?.click()), openTask: (id) => { const t = TASKS.find((x) => x.id === id); if (t) selectTask(t); },
    zoneName: (p) => ZN.find(([b]) => p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1)?.[1] || 'Văn phòng', dirty: () => { labelsDirty = true; lastFrame = 0; },
    // Lượt mượn (một Aha cho cả văn phòng): act 'aha' / 'aha:off' đi kèm tin pos sẵn có; relay rớt / bị chặn / ≥ 95 % hạn mức = null (mỗi máy tự chạy Aha)
    net: { people: () => { const r = session?.relay; return r?.connected && !r.blocked && !(r.budget >= 0.95) && me ? r.people : null; }, act: () => me?.act ?? null, setAct: (a) => { if (me) me.act = a; }, sendPos: () => { if (me) sendPosition(true); } },
    baseY: (x, z) => DEN.baseY(x, z), who: (n) => members.find((m) => m.def.name === n)?.ch.root || null, poops: () => garden?.ahaPoops?.() || null, cleanSolo: (x, z) => !!garden?.ahaClean?.(x, z), btn: $('#meAha') });
  const b = $('#meAha'); if (b) { b.hidden = false; b.onclick = () => aha.open(); }
  if (/^(localhost|127\.)/.test(location.hostname)) window.__aha = aha; // QA local: __aha.state (chế độ, điểm dừng, toạ độ)
}).catch((e) => console.warn('[aha]', e)), 10_000);
if (session?.client) setTimeout(() => { if (/bipdemo/.test(location.search) || members.some((m) => m.avatar?.pet === 'bip')) import('./season/bip.js').then((m) => { bip = m.mountBip({ scene, camera, nav, layout, rooms, session, actionHits, baseY: (x, z) => DEN.baseY(x, z), isOnline, petSum, members, me: () => me, garden: () => garden, busy: () => inGame() || !!garden?.modal }); }).catch((e) => console.warn('[bip]', e)); }, 4000);
// Xem thử trang cài đặt admin (CHỈ localhost, `?admindemo`): dữ liệu giả trong tab, không gọi máy chủ; trên prod không làm gì.
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has('admindemo')) setTimeout(() => import('./admin-settings.js').then((m) => m.openAdminSettings(null, { demo: true })).catch((e) => console.warn('[admindemo]', e)), 1500);

// ---------------------------------------------------------------------------
// Màn tải (src/boot.js): chờ phần cần ngay (chỗ đứng cũ, khu quanh mình, bảng Game / Vinh Danh / cổng đền / Aha)
// dịch sẵn shader trên GPU (compileAsync, luồng chính rảnh) và vẽ khung đầu dưới màn tải, rồi mới mờ dần màn tải cho vào.
// Mỗi phần có hạn chờ: chậm / lỗi thì vào luôn, phần đó tự nạp tiếp như trước (nhịp 1 s / khi tới gần).
// ---------------------------------------------------------------------------
{
  let entered = false;
  const snapCam = () => { // camera đứng đúng chỗ ngay khi hiện (không bay từ toàn cảnh tới)
    if (!camAnim) return;
    const off = camera.position.clone().sub(controls.target);
    controls.target.copy(camAnim.toT); camera.position.copy(controls.target).add(off); camera.zoom = camAnim.toZ; camera.updateProjectionMatrix(); camAnim = null;
  };
  const enter = () => { if (entered) return; entered = true; snapCam(); controls.update(); boot.finish(); lastFrame = 0; labelsDirty = true; lastInput = performance.now(); };
  boot.onEnterNow(enter);
  await boot.step('zones');
  // Chỗ đứng cũ (people:positions lần đầu → applyPeople → startAtMe) quyết định khu nào cần nạp ngay; relay chờ tối đa 2,5 s nên hạn 3,5 s.
  for (let i = 0; session?.client && !peopleLoaded && i < 70 && !entered; i++) { await new Promise((r) => setTimeout(r, 50)); await boot.slice(i / 70 * 0.3); }
  const p = me?.ch.root.position, tg = controls.target, list = boot.pending();
  // (đang nạp dở, vd. startAtMe đã gọi loadDen, thì chờ chính lời hứa đó)
  if (me && (denLoad || denNear(p) || denNear(tg))) list.push(denLoad || loadDen());
  if (me && !garden && (gardenLoading || Math.min(gardenDist(p.x, p.z), gardenDist(tg.x, tg.z)) < GARDEN_LOAD_M)) list.push(gardenLoading || loadGarden());
  if (me) { const G = layout.gym, dx = Math.max(G.x0 - p.x, 0, p.x - G.x1), dz = Math.max(G.z0 - p.z, 0, p.z - G.z1); if (gymLoad || dx * dx + dz * dz <= 225) list.push(gymLoad || loadGym()); }
  let got = 0;
  await boot.within(Promise.all(list.map((q) => Promise.resolve(q).finally(() => boot.slice(0.3 + (++got / list.length) * 0.7, 0)))), 12_000);
  if (!entered) {
    await boot.step('gpu');
    snapCam(); controls.update(); scene.updateMatrixWorld();
    try { await boot.within(renderer.compileAsync ? renderer.compileAsync(scene, camera) : renderer.compile(scene, camera), 15_000); } catch (e) { console.warn('[boot] compile', e); }
    await boot.slice(0.7, 0);
    try { renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); labelRenderer.render(scene, camera); } catch (e) { console.warn('[boot] render', e); } // khung đầu: đẩy texture / bộ đệm lên GPU, vẽ bóng
    await boot.slice(1, 0);
  }
  enter();
  if (SOFT_GL) import('./perfhud.js').then(({ showSoftGlBar }) => showSoftGlBar()).catch(() => {}); // máy vẽ 3D bằng CPU (tắt tăng tốc phần cứng / driver bị chặn): dải báo cách bật, đóng được, nhớ đã đóng
}
