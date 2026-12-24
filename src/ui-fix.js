/* Genie: fix one spot of a finished picture (a hand, a face, anything). In the full-screen viewer: «Fix a spot» → tap it → say what it is. The spot is cut out,
   redrawn large by ComfyUI and put back with a soft edge (Pictures.fixDraft); the picture itself becomes up to twice as large, so the new detail survives. «As it was» takes the last fix back and forth. */
(function () {
  'use strict';
  const U = window.GenieUI, { $, esc } = U, PS = () => U.pics, F = Pictures.FIX, box = $('zoom'), im = box.querySelector('img'), bar = $('fixbar'), ring = $('fixring');
  const KINDS = ['photo', 'selfie', 'look'], NAMES = { face: '🙂 Her face', his: '🧔 His face', hand: '✋ Her hand', hishand: '🤚 His hand', other: '✨ Something else' };
  let pid = '', on = false, at = null, part = '', k = 1, strong = false, words = '', msg = '';
  const busy = new Map();   // picture id → its state in words: one fix of a picture at a time
  const pic = () => pid && PS().get(pid), cardOf = p => U.cards().find(c => c.id === p.card) || U.card();
  const size = () => Math.max(0.05, Math.min(0.9, (F.parts[part] || 0.2) * k));   // the circle's share of the picture's shorter side
  const image = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('The picture could not be read.')); i.src = src; });
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; return [c, g]; };

  function paint() {
    const p = pic(), can = p && KINDS.includes(p.kind) && !p.group && U.st.picProvider === 'comfy', grp = !can && p && p.group && p.nude && p.male && U.st.picProvider === 'comfy' && Pictures.explicitOk(U.st); ring.hidden = !(on && at); box.classList.toggle('fix', !!(can && on && !busy.has(p.id))); bar.hidden = !(can || grp); if (grp) return paintGroin(p); if (!can) return;
    if (busy.has(p.id)) { on = false; ring.hidden = true; bar.innerHTML = `<p class="hint">🔧 ${esc(busy.get(p.id))}</p>`; return; }
    const back = p.prev ? '<button data-fx="undo">↩ As it was</button>' : '', line = msg ? `<p class="hint">${esc(msg)}</p>` : '';
    if (!on) bar.innerHTML = `${line}<div class="btns"><button class="pri" data-fx="auto">✨ Improve</button><button data-fx="on">🔧 Fix a spot</button>${back}</div>`;
    else if (!at) bar.innerHTML = `${line}<p class="hint">Tap the spot that came out wrong.</p><div class="btns"><button data-fx="off">Cancel</button></div>`;
    else bar.innerHTML = `${line}<div class="btns">${Object.keys(NAMES).filter(x => !/^his/.test(x) || p.pair).map(x => `<button data-part="${x}" class="${part === x ? 'pri' : ''}">${NAMES[x]}</button>`).join('')}</div>
      ${part ? `<input id="fx-w" maxlength="300" placeholder="${part === 'other' ? 'What is it? For example: a bare foot on the floor' : 'In your own words, if you like'}" value="${esc(words)}">` : '<p class="hint">What is in the circle?</p>'}
      <div class="btns"><button data-fx="less" aria-label="Smaller circle">−</button><button data-fx="more" aria-label="Larger circle">+</button>${part ? `<button data-fx="strong" class="${strong ? 'pri' : ''}">Stronger</button><button class="pri" data-fx="go">Redraw</button>` : ''}<button data-fx="off">Cancel</button></div>`;
    place();
  }
  // 0.26.17: a picture of three with a naked man: «Fix the groin» redraws his groin on a crop lifted to ~1024 px (GroinCrop); it is a repair on request, not automatic
  function paintGroin(p) {
    if (busy.has(p.id)) { bar.innerHTML = `<p class="hint">🔧 ${esc(busy.get(p.id))}</p>`; return; }
    const back = p.prev ? '<button data-fx="undo">↩ As it was</button>' : '', line = msg ? `<p class="hint">${esc(msg)}</p>` : '';
    bar.innerHTML = `${line}<div class="btns"><button class="pri" data-fx="groin">🔧 Fix the groin</button>${back}</div>`;
  }
  // the picture as a PNG whose sides are multiples of 16 (the anatomy pass wants that); a few pixels of resampling
  async function asPng16(src) { const i = await image(src), w = Math.round(i.width / 16) * 16, h = Math.round(i.height / 16) * 16, [cv, g] = canvas(w, h); g.drawImage(i, 0, 0, w, h); return cv.toDataURL('image/png'); }
  async function groin(p) {
    if (!p || busy.has(p.id)) return; const tell = tellOf(p); let err = '', good = '';
    tell(PS().busy() ? 'In the queue…' : 'Redrawing his groin: about three minutes…');
    await PS().run(async j => {
      try {
        if (j.cancelled) return; tell('Redrawing his groin: about three minutes…');
        const src = p.src, fx = await Pictures.comfyAnatomyPass(U.st.comfyUrl, await asPng16(src), { man: true, repair: true, seed: Math.floor(Math.random() * 2e9), onQueued: id => { j.comfyId = id; } }); if (j.cancelled) return;
        if (!fx || !fx.src) throw new Error('No zone found, or ComfyUI cannot do it here (it needs the male LoRA and sam3.1_multiplex_fp16.safetensors). The picture is as it was.');
        p.prev = src; p.imp = ''; await store(p, await U.shrink(fx.src, 1280, 0.92)); good = 'Done. Not better? «As it was», or press again for another try.';
      } catch (e) { if (!j.cancelled) err = e.message; }
    }, 'Fix the groin');
    finish(p, err, good || 'Stopped.');
  }
  function place() {
    if (!on || !at) return; const r = im.getBoundingClientRect(), d = size() * Math.min(r.width, r.height);
    Object.assign(ring.style, { width: d + 'px', height: d + 'px', left: r.left + at.x * r.width - d / 2 + 'px', top: r.top + at.y * r.height - d / 2 + 'px' });
  }
  U.zoomPaint = place; window.addEventListener('resize', place);
  U.zoomOpen = id => { pid = id; on = false; at = null; part = ''; k = 1; strong = false; words = msg = ''; paint(); };
  U.zoomTap = e => {
    if (!on) return false; if (e.target !== im) return true;   // while a spot is being picked, a tap past the picture does not close it
    const r = im.getBoundingClientRect(); keep(); at = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; paint(); return true;
  };
  const keep = () => { const w = $('fx-w'); if (w) words = w.value; };
  bar.addEventListener('click', e => { e.stopPropagation();   // the bar repaints itself: the viewer would take the removed button for a tap past the picture and close
   
    const b = e.target.closest('button'); if (!b) return; keep(); msg = '';
    if (b.dataset.part) { part = b.dataset.part; return paint(); }
    const a = b.dataset.fx;
    if (a === 'on') { const why = PS().check(); if (why) msg = why; else { on = true; at = null; } }
    if (a === 'off') { on = false; at = null; }
    if (a === 'less') k = Math.max(0.4, k / 1.2);
    if (a === 'more') k = Math.min(3, k * 1.2);
    if (a === 'strong') strong = !strong;
    if (a === 'undo') return undo(pic());
    if (a === 'go') return go(pic());
    if (a === 'groin') { const why = PS().check(); if (why) msg = why; else return groin(pic()); }
    if (a === 'auto') { const why = PS().check(); if (why) msg = why; else return improve(pic()); }
    paint();
  });

  async function store(p, src) { p.src = src; if (p.thumb) p.thumb = await U.shrink(src, 360, 0.8); await PS().save(p); if (pid === p.id) im.src = src; U.renderLog(); }
  async function undo(p) { if (!p || !p.prev) return; const now = p.src; p.imp = p.imp === 'on' ? 'off' : p.imp === 'off' ? 'on' : ''; p.src = p.prev; p.prev = now; await store(p, p.src); paint(); }
  // her portrait: the built-in one, or the head of the reference she was given
  async function portrait(c) {
    const b = typeof AVATARS !== 'undefined' && (AVATARS[c.id] || AVATARS[c.base]); if (b && !c.faceId) return b.face;
    const r = PS().refOf(c); if (!r) return null; const i = await image(r), s = Math.round(Math.min(i.width * 0.5, i.height * 0.3)), [cv, g] = canvas(768, 768);
    g.drawImage(i, Math.round((i.width - s) / 2), Math.round(i.height * 0.015), s, s, 0, 0, 768, 768); return cv.toDataURL('image/jpeg', 0.92);
  }
  // the square around the spot, kept inside the picture: { x, y, s } in its pixels, and the circle's centre inside the square (0..1)
  function square(w, h, spot, share) { const s = Math.round(Math.min(w, h) * Math.min(1, share * F.around)), cx = spot.x * w, cy = spot.y * h, x = Math.round(Math.max(0, Math.min(w - s, cx - s / 2))), y = Math.round(Math.max(0, Math.min(h - s, cy - s / 2))); return { x, y, s, u: (cx - x) / s, v: (cy - y) / s, r: Math.min(w, h) * share / 2 / s }; }
  // the redrawn square back into the picture: a soft round edge, the colours pulled to what was there around it
  async function merge(src, fresh, spot, share) {
    const a = await image(src), b = await image(fresh), up = Math.max(1, Math.min(2, 2496 / Math.max(a.width, a.height))), W = Math.round(a.width * up), H = Math.round(a.height * up), [cv, g] = canvas(W, H);
    g.drawImage(a, 0, 0, W, H); const q = square(W, H, spot, share), [, n] = canvas(q.s, q.s); n.canvas.getContext('2d').drawImage(b, 0, 0, q.s, q.s);
    const old = g.getImageData(q.x, q.y, q.s, q.s), neu = n.getImageData(0, 0, q.s, q.s), o = old.data, f = neu.data, off = [0, 0, 0]; let cnt = 0;
    const dist = (x, y) => Math.hypot((x + 0.5) / q.s - q.u, (y + 0.5) / q.s - q.v) / q.r;   // 1 = the circle
    for (let y = 0; y < q.s; y += 2) for (let x = 0; x < q.s; x += 2) { const d = dist(x, y); if (d < 0.75 || d > 1.15) continue; const i = (y * q.s + x) * 4; for (let c = 0; c < 3; c++) off[c] += o[i + c] - f[i + c]; cnt++; }
    for (let c = 0; c < 3; c++) off[c] = Math.max(-24, Math.min(24, off[c] / (cnt || 1)));
    for (let y = 0; y < q.s; y++) for (let x = 0; x < q.s; x++) {
      const d = dist(x, y); if (d >= 1.05) continue; const t = d <= 0.7 ? 1 : (1.05 - d) / 0.35, m = t * t * (3 - 2 * t), i = (y * q.s + x) * 4;
      for (let c = 0; c < 3; c++) o[i + c] = o[i + c] * (1 - m) + (f[i + c] + off[c]) * m;
    }
    g.putImageData(old, q.x, q.y); return cv.toDataURL('image/jpeg', 0.93);
  }
  // one spot of `src` redrawn and put back; `tell` shows where it is
  async function redraw(p, c, src, d, spot, share) {
    const i = await image(src), q = square(i.width, i.height, spot, share), [cv, g] = canvas(F.side, F.side); const put = () => g.drawImage(i, q.x, q.y, q.s, q.s, 0, 0, F.side, F.side); put(); if (d.soft) { g.filter = `blur(${d.soft}px)`; put(); g.filter = 'none'; }   // the sharp copy under it keeps the border from going transparent
    const ref = d.ref ? await portrait(c) : null, r = await PS().draw(d.prompt, ref ? [ref] : null, undefined, { aspect: '1:1', nude: d.nude, start: cv.toDataURL('image/png'), denoise: d.denoise });
    return merge(src, r.src, spot, share);
  }
  const tellOf = p => t => { busy.set(p.id, t); if (pid === p.id) paint(); };
  function finish(p, err, good) { busy.delete(p.id); if (pid === p.id) { msg = err || good; on = false; at = null; paint(); } else if (err) U.note('The picture was not changed: ' + err); }
  // «Improve»: her face found by SAM3 and redrawn large after her portrait; «As it was» takes all of it back
  // pressed again, it starts from the picture as it was before (p.imp), so one redraw never lies on another
  async function improve(p) {
    if (!p || busy.has(p.id)) return; const c = cardOf(p), ex = Pictures.explicitOk(U.st), tell = tellOf(p); let err = '', good = '';
    tell(PS().busy() ? 'In the queue…' : 'Looking for her face…');
    await PS().run(async j => {
      try {
        if (j.cancelled) return; tell('Looking for her face…');
        const src = p.imp === 'on' && p.prev ? p.prev : p.src, i = await image(src), found = await Pictures.comfySpots(U.st.comfyUrl, src, id => { j.comfyId = id; }); if (j.cancelled) return;
        if (!found) throw new Error('ComfyUI needs one more file for this: sam3.1_multiplex_fp16.safetensors. Run the installer again (Settings → Picture settings → Get the installer), it adds only what is missing; or put the file in models/checkpoints yourself. «Fix a spot» works without it.');
        const spots = Pictures.improveSpots(found, i.width, i.height); if (!spots.length) { good = 'No small face here: nothing to improve. «Fix a spot» redraws anything you tap.'; return; }
        let out = src;
        for (const s of spots) {
          const d = Pictures.fixDraft(c, s.part, { nude: p.nude, explicit: ex }); if (!d.ok) throw new Error(d.why);
          tell('Redrawing her face…'); out = await redraw(p, c, out, d, s, s.share); if (j.cancelled) return;
        }
        p.prev = src; p.imp = 'on'; await store(p, out); good = 'Done: her face. A hand came out wrong? «Fix a spot».';
      } catch (e) { if (!j.cancelled) err = e.message; }
    }, 'Improve');
    finish(p, err, good || 'Stopped.');
  }
  async function go(p) {
    if (!p || !at || !part || busy.has(p.id)) return;
    const c = cardOf(p), ex = Pictures.explicitOk(U.st), spot = at, share = size(), what = part, text = words.trim(), hard = strong, opt = w => ({ words: w, wear: p.wear || '', nude: p.nude, explicit: ex, userLooks: U.st.userLooks, strong: hard });
    if (text && !Core.checkText(text).ok) { msg = 'That text is not allowed.'; return paint(); }
    const tell = tellOf(p);
    tell(PS().busy() ? 'In the queue…' : 'Redrawing the spot: about a minute…');
    let err = '';
    try {
      const d = Pictures.fixDraft(c, what, opt(text ? (await U.toEnglish([text]))[0] : '')); if (!d.ok) throw new Error(d.why);
      await PS().run(async j => {
        try {
          if (j.cancelled) return; tell('Redrawing the spot: about a minute…');
          const src = p.src, out = await redraw(p, c, src, d, spot, share); if (j.cancelled) return; p.prev = src; p.imp = ''; await store(p, out);
        } catch (e) { err = e.message; }
      }, 'Fix: ' + NAMES[what]);
    } catch (e) { err = e.message; }
    finish(p, err, 'Done. Not better? Take it back, or try again.');
  }
})();
