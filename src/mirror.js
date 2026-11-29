// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Gương phẳng phản chiếu thật (tường gương gym): một lần vẽ phản chiếu dùng chung cho mọi tấm gương cùng mặt phẳng.
// Giống three/addons Reflector nhưng chạy với camera trực giao (camera chính của văn phòng): cắt phần sau gương bằng
// mặt phẳng gần xiên tính tổng quát qua ma trận chiếu nghịch đảo (Reflector chỉ đúng với camera phối cảnh).
// Chỉ vẽ khi có tấm gương lọt khung nhìn (onBeforeRender), độ phân giải `scale` × màn hình. Zoom gần (camera.zoom ≥ nearZoom)
// hoặc camera đang chuyển động thì cách ít nhất `nearMs` mới vẽ lại (ảnh cũ chiếu theo góc nhìn cũ sẽ lệch); nhìn xa mà camera
// đứng yên thì cách ít nhất `farMs`, đỡ một lượt vẽ cả cảnh. Tính theo thời gian nên cảnh vẽ 20 hay 60 fps thì gương vẫn tốn như nhau.
import * as THREE from 'three';

export function createMirrorWall(renderer, { point, normal, scale = 0.5, nearMs = 100, nearZoom = 0.9, farMs = 500, tint = '#dbeafe' }) {
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point);
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const cam = new THREE.OrthographicCamera();
  const textureMatrix = new THREE.Matrix4();
  const surfaces = [];
  const material = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: rt.texture }, textureMatrix: { value: textureMatrix }, tint: { value: new THREE.Color(tint) } },
    vertexShader: /* glsl */`
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vUv = textureMatrix * world; // ma trận chung (không gồm matrixWorld từng tấm) nên mọi tấm dùng chung được
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse;
      uniform vec3 tint;
      varying vec4 vUv;
      void main() {
        gl_FragColor = vec4(texture2DProj(tDiffuse, vUv).rgb * tint, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

  const size = new THREE.Vector2(), camPos = new THREE.Vector3(), look = new THREE.Vector3(), rot = new THREE.Matrix4();
  const target = new THREE.Vector3(), clip = new THREE.Plane(), q = new THREE.Vector4(), c = new THREE.Vector4(), inv = new THREE.Matrix4();
  let lastFrame = -1, lastDrawn = -Infinity;
  const camAt = new THREE.Matrix4(); let zoomAt = 0; // camera lúc vẽ phản chiếu lần trước
  const reflect = (p, out) => out.copy(plane.normal).multiplyScalar(-2 * plane.distanceToPoint(p)).add(p); // lật điểm qua mặt gương

  function update(r, scene, camera) {
    // Nhiều tấm gương gọi trong cùng một lượt vẽ: chỉ vẽ phản chiếu một lần (lastFrame = số lượt vẽ sau lần vẽ lồng bên dưới).
    if (r.info.render.frame === lastFrame) return;
    lastFrame = r.info.render.frame;
    // Đứng yên = gần như không đổi so với lần vẽ trước (quán tính camera trừ dần không bao giờ về đúng 0).
    let steady = camera.zoom < nearZoom && Math.abs(camera.zoom - zoomAt) <= 1e-4 * camera.zoom;
    for (let i = 0; i < 16 && steady; i++) steady = Math.abs(camera.matrixWorld.elements[i] - camAt.elements[i]) <= 1e-2;
    if (performance.now() - lastDrawn < (steady ? farMs : nearMs) - 2) return;
    camPos.setFromMatrixPosition(camera.matrixWorld);
    rot.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rot); // hướng nhìn
    // Nhìn từ sau lưng gương thì bỏ qua. Xét theo hướng nhìn, không theo vị trí: camera trực giao đặt xa điểm nhìn (~43 m)
    // nên khi xoay nghiêng nhiều, vị trí camera có thể lọt ra sau mặt gương dù vẫn đang nhìn vào mặt gương.
    if (plane.normal.dot(look) >= 0) return;
    look.add(camPos);
    r.getDrawingBufferSize(size);
    const w = Math.max(1, Math.round(size.x * scale)), h = Math.max(1, Math.round(size.y * scale));
    if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    // Camera ảo = camera chính lật qua mặt gương (vị trí, hướng nhìn, hướng lên), cùng phép chiếu trực giao.
    reflect(camPos, cam.position);
    reflect(look, target);
    cam.up.set(0, 1, 0).applyMatrix4(rot).reflect(plane.normal);
    cam.lookAt(target);
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    // Mặt phẳng gần xiên = mặt gương (Lengyel): vật phía sau gương không lọt vào ảnh phản chiếu. Đúng cho mọi phép chiếu.
    clip.copy(plane).applyMatrix4(cam.matrixWorldInverse);
    c.set(clip.normal.x, clip.normal.y, clip.normal.z, clip.constant);
    inv.copy(cam.projectionMatrix).invert();
    q.set(Math.sign(c.x), Math.sign(c.y), 1, 1).applyMatrix4(inv);
    c.multiplyScalar(2 / c.dot(q));
    const e = cam.projectionMatrix.elements;
    e[2] = c.x - e[3]; e[6] = c.y - e[7]; e[10] = c.z - e[11]; e[14] = c.w - e[15];
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // Vẽ lồng: ẩn các tấm gương (khỏi tự phản chiếu), không vẽ lại bóng đổ, trả lại đích vẽ + viewport như cũ.
    for (const s of surfaces) s.visible = false;
    const prevTarget = r.getRenderTarget(), prevShadow = r.shadowMap.autoUpdate, prevNeeds = r.shadowMap.needsUpdate;
    r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false;
    r.setRenderTarget(rt);
    r.state.buffers.depth.setMask(true);
    if (r.autoClear === false) r.clear();
    r.render(scene, cam);
    r.shadowMap.autoUpdate = prevShadow; r.shadowMap.needsUpdate = prevNeeds;
    r.setRenderTarget(prevTarget);
    if (camera.viewport !== undefined) r.state.viewport(camera.viewport);
    for (const s of surfaces) s.visible = true;
    lastFrame = r.info.render.frame;
    lastDrawn = performance.now();
    camAt.copy(camera.matrixWorld); zoomAt = camera.zoom;
  }

  // Mặt gương w × h (PlaneGeometry quay về +z cục bộ) dùng material phản chiếu chung.
  function surface(w, h) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    m.userData.dynamic = true; // batchStatic / compactGroups không gộp (cần onBeforeRender riêng)
    m.onBeforeRender = update;
    surfaces.push(m);
    return m;
  }
  return { surface, material };
}
