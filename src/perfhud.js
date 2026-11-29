// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Chunk lười "chống lag" (17/11/2026
// · mountFpsMeter: đồng hồ ẩn `?fps=1` góc trái dưới (fps vẽ thật / 1 s, ms JS mỗi khung, lệnh vẽ, tam giác, GPU, pixelRatio, canvas) + nút "Sao chép".
// · showSoftGlBar: dải báo "Máy đang vẽ bằng CPU" khi WebGL chạy bằng phần mềm (SwiftShader, llvmpipe, Microsoft Basic Render…), đóng được, nhớ đã đóng.
// Không gửi gì đi đâu; main.js chỉ nạp chunk này khi có `?fps=1` hoặc khi phát hiện vẽ bằng CPU.

const css = (el, s) => { el.style.cssText = s; return el; };

export function mountFpsMeter({ renderer, gpu, soft }) {
  const box = css(document.createElement('div'), 'position:fixed;left:8px;bottom:8px;z-index:9999;font:12px/1.35 ui-monospace,Menlo,Consolas,monospace;color:#e5f9e7;background:rgba(12,18,24,.82);padding:6px 8px;border-radius:8px;pointer-events:auto;max-width:min(420px,calc(100vw - 16px));white-space:pre-wrap;user-select:text');
  box.className = 'fps-meter';
  const txt = document.createElement('div'), btn = css(document.createElement('button'), 'margin-top:4px;font:inherit;padding:2px 8px;border-radius:6px;border:1px solid #4ade80;background:#14532d;color:#e5f9e7;cursor:pointer');
  btn.textContent = 'Sao chép'; btn.type = 'button';
  box.append(txt, btn); document.body.appendChild(box);
  let n = 0, ms = 0, t0 = performance.now(), calls = 0, tris = 0, line = '';
  const show = () => {
    const now = performance.now(), sec = (now - t0) / 1000, fps = n / sec, avg = n ? ms / n : 0, c = renderer.domElement;
    line = `FPS ${fps.toFixed(1)} · ${avg.toFixed(1)} ms/khung · ${calls} lệnh vẽ · ${(tris / 1000).toFixed(0)}k tam giác · GPU: ${gpu || '?'}${soft ? ' (PHẦN MỀM, vẽ bằng CPU)' : ''} · pixelRatio ${renderer.getPixelRatio()} (màn ${devicePixelRatio}) · canvas ${c.width}×${c.height} · ${navigator.userAgent.match(/(Edg|Chrome|Firefox|Version)\/[\d.]+/g)?.join(' ') || ''} ${navigator.platform || ''}`.trim();
    txt.textContent = `FPS ${fps.toFixed(1)} · ${avg.toFixed(1)} ms/khung\n${calls} lệnh vẽ · ${(tris / 1000).toFixed(0)}k tam giác\nGPU: ${gpu || '?'}${soft ? '\n⚠ phần mềm (vẽ bằng CPU)' : ''}\npixelRatio ${renderer.getPixelRatio()} · canvas ${c.width}×${c.height}`;
    n = 0; ms = 0; t0 = now;
  };
  const iv = setInterval(show, 1000);
  btn.onclick = async () => {
    show();
    let ok = false;
    try { await navigator.clipboard.writeText(line); ok = true; } catch {
      try { const ta = document.createElement('textarea'); ta.value = line; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch { /* bỏ qua */ }
    }
    btn.textContent = ok ? 'Đã chép ✓' : 'Không chép được'; setTimeout(() => { btn.textContent = 'Sao chép'; }, 1500);
  };
  return {
    // gọi ngay sau renderer.render(scene, camera) của cảnh chính: info đã là số của khung này
    frame(jsMs) { n++; ms += jsMs; calls = renderer.info.render.calls; tris = renderer.info.render.triangles; },
    get line() { return line; },
    dispose() { clearInterval(iv); box.remove(); },
  };
}


const SOFT_KEY = 'softGlBarClosed';
export function showSoftGlBar() {
  try { if (localStorage.getItem(SOFT_KEY)) return null; } catch { /* trình duyệt chặn lưu: vẫn hiện */ }
  const bar = css(document.createElement('div'), 'position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:9998;display:flex;gap:10px;align-items:center;max-width:min(720px,calc(100vw - 16px));padding:8px 10px 8px 14px;border-radius:10px;background:#7c2d12;color:#fff7ed;font:14px/1.4 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.35)');
  bar.className = 'soft-gl-bar'; bar.setAttribute('role', 'status');
  const msg = document.createElement('span');
  msg.textContent = "Máy đang vẽ bằng CPU nên sẽ giật. Hãy bật 'Sử dụng tăng tốc phần cứng' trong cài đặt Chrome / Edge (chrome://settings/system) rồi mở lại trình duyệt.";
  const x = css(document.createElement('button'), 'flex:none;border:0;background:rgba(255,255,255,.18);color:inherit;border-radius:6px;width:28px;height:28px;font-size:16px;cursor:pointer');
  x.type = 'button'; x.textContent = '✕'; x.title = 'Đóng'; x.setAttribute('aria-label', 'Đóng');
  x.onclick = () => { bar.remove(); try { localStorage.setItem(SOFT_KEY, '1'); } catch { /* bỏ qua */ } };
  bar.append(msg, x); document.body.appendChild(bar);
  return bar;
}
