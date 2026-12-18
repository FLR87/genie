/* Genie picture viewer: any picture opens over the whole screen. A click or tap on it enlarges that spot and back, the wheel or two fingers zoom, a drag moves it;
   ✕, Esc or the dark edge close it. Openers: [data-zoom=<picture id>] (src/ui-photo.js), [data-big] (shows its own src), the face in the header (src/ui.js). */
(function () {
  'use strict';
  const U = window.GenieUI, box = U.$('zoom'), im = box.querySelector('img'), MAX = 6, NEAR = 2.5;
  let s = 1, x = 0, y = 0, moved = false, gap = 0; const pts = new Map();
  const paint = () => { im.style.transform = s === 1 ? '' : `translate(${x}px,${y}px) scale(${s})`; box.classList.toggle('in', s > 1); if (U.zoomPaint) U.zoomPaint(); };
  // the enlarged picture never leaves the screen: its edge stops at the screen's edge
  function clamp() { const mx = Math.max(0, (im.offsetWidth * s - innerWidth) / 2), my = Math.max(0, (im.offsetHeight * s - innerHeight) / 2); x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y)); }
  // the spot under the finger or the cursor stays where it is
  function zoomAt(px, py, to) {
    const n = Math.max(1, Math.min(MAX, to)), dx = px - innerWidth / 2, dy = py - innerHeight / 2 + (box.classList.contains('fix') ? 80 : 0);   // .fix: the picture stands 80 px higher, above the panel
    x = dx - (dx - x) * n / s; y = dy - (dy - y) * n / s; s = n; if (s === 1) x = y = 0; clamp(); paint();
  }
  const reset = () => { s = 1; x = y = 0; pts.clear(); paint(); };
  // id: a stored picture (src/ui-fix.js offers to fix a spot of it)
  U.zoom = (src, id) => { if (!src) return; reset(); im.src = src; box.classList.add('on'); if (U.zoomOpen) U.zoomOpen(id || ''); };
  const close = () => { box.classList.remove('on'); reset(); if (U.zoomOpen) U.zoomOpen(''); };
  const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  box.addEventListener('pointerdown', e => { if (e.target.closest('#fixbar')) return; if (!pts.size) moved = false; pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); if (pts.size === 2) { moved = true; gap = two().d; } });
  window.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return; const was = pts.size === 2 ? two() : null, dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!moved && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 6) return;
    moved = true; p.x = e.clientX; p.y = e.clientY;
    if (was) { const t = two(); x += t.x - was.x; y += t.y - was.y; zoomAt(t.x, t.y, s * t.d / gap); gap = t.d; }
    else if (pts.size === 1 && s > 1) { x += dx; y += dy; clamp(); paint(); }
  });
  for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, e => pts.delete(e.pointerId));
  box.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, s * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.002))); }, { passive: false });
  im.addEventListener('dragstart', e => e.preventDefault());
  box.addEventListener('click', e => { if (moved) { moved = false; return; } if (e.target.closest('#fixbar') || (U.zoomTap && U.zoomTap(e))) return; if (e.target === im) zoomAt(e.clientX, e.clientY, s > 1 ? 1 : NEAR); else close(); });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && box.classList.contains('on')) close(); });
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('img[data-big]'); if (b) U.zoom(b.src); });
})();
