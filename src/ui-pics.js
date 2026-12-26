/* Genie pictures UI: avatar bubble, picture view, faces (4 variants, pick, archive, export / import), outfit pictures, picture settings. */
(function () {
  'use strict';
  const U = window.GenieUI, { $, esc, ls } = U;
  const say = (t, bad) => U.say(t, bad);
  const day = () => new Date().toISOString().slice(0, 10);

  // ---------- storage: IndexedDB `genie-pictures`, store `pics` { id, card, kind: face | variant | look, src, thumb?, key?, wear?, t } ----------
  let dbp = null;
  const db = () => dbp || (dbp = new Promise(res => { try { const r = indexedDB.open('genie-pictures', 1); r.onupgradeneeded = () => r.result.createObjectStore('pics', { keyPath: 'id' }).createIndex('card', 'card'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); } }));
  const tx = (mode, fn) => db().then(d => d && new Promise(res => { const t = d.transaction('pics', mode); const r = fn(t.objectStore('pics')); t.oncomplete = () => res(r && r.result !== undefined ? r.result : true); t.onerror = () => res(null); }));
  const put = p => tx('readwrite', s => s.put(p)), del = id => tx('readwrite', s => s.delete(id));
  let pics = [];
  // in a room: the pictures of all its members; `own` picks one character's (two built-in faces share the key «builtin»)
  const load = () => Promise.all(U.members().map(c => c.id).concat('me').map(id => tx('readonly', s => s.index('card').getAll(id)).then(r => r || []))).then(a => { pics = a.flat().sort((x, y) => x.t - y.t); });
  const own = c => pics.filter(p => p.card === (c || U.card()).id);
  const uid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const faces = () => own().filter(p => p.kind === 'face');
  const faceOf = c => (c.faceId && pics.find(p => p.id === c.faceId)) || null;
  const builtin = c => (typeof AVATARS !== 'undefined' && (AVATARS[c.id] || AVATARS[c.base])) || null;   // a duplicate keeps the built-in face of its original
  const refOf = c => { const f = faceOf(c); return f ? f.src : (builtin(c) ? builtin(c).ref : null); };
  const wearNow = c => ls.getItem(U.wearKey(c)) || '';
  // what she wears: the text (wearNow) and its list of pieces, kept together so one piece can come off or go on without losing the rest
  const piecesKey = c => 'genie.worn.' + (c || U.card()).id;
  function pieces(c) {
    c = c || U.card(); const text = wearNow(c); let j = null; try { j = JSON.parse(ls.getItem(piecesKey(c))); } catch (e) {}
    if (Array.isArray(j) && Pictures.piecesText(j) === text) return j;   // the list is stale when something else changed the text
    return Pictures.parsePieces(text || c.appearance || '');
  }
  const setWear = (w, c) => { ls.setItem(U.wearKey(c), w); ls.removeItem(piecesKey(c)); if (bub) repaint(); };
  U.setWear = setWear;
  const faceKey = c => c.faceId || 'builtin' + (c.lookV > 1 ? c.lookV : '');

  async function crop(src, tight) {   // a square of her face from a full-length picture; tight: head and neck only, never the body
    return new Promise(ok => { const im = new Image(); im.onload = () => { try {
      const w = im.width, h = im.height, size = Math.round(tight ? Math.min(w * 0.4, h * 0.19) : Math.min(w * 0.5, h * 0.3)), cv = document.createElement('canvas'); cv.width = cv.height = 256;
      cv.getContext('2d').drawImage(im, Math.round((w - size) / 2), Math.round(h * (tight ? 0.012 : 0.015)), size, size, 0, 0, 256, 256); ok(cv.toDataURL('image/jpeg', 0.85));
    } catch (e) { ok(src); } }; im.onerror = () => ok(src); im.src = src; });
  }

  // ---------- generating ----------
  const keys = () => ({ key: U.getKey() });
  let job = null;   // the job being drawn right now: { cancelled, comfyId }
  // ---------- the picture queue: one picture at a time, the rest wait; any of them can be removed at any moment ----------
  const queue = [];   // { id, key, label, job, fn, ok, state: 'queued' | 'running', onRemove }
  function run(fn, label, o) {
    return new Promise(ok => { queue.push({ id: Math.random().toString(36).slice(2, 9), key: o && o.key, label: label || 'Picture', onRemove: o && o.onRemove, job: { cancelled: false }, fn, ok, state: 'queued' }); paintQueue(); pump(); });
  }
  let pumping = false;
  async function pump() {
    if (pumping) return; pumping = true;
    for (let e; (e = queue.find(x => x.state === 'queued'));) {
      e.state = 'running'; job = e.job; paintQueue();
      const killed = new Promise(res => { e.kill = res; });
      try { await Promise.race([Promise.resolve().then(() => e.fn(e.job)).catch(() => {}), killed]); } catch (x) { /* the caller shows its own errors */ }
      const i = queue.indexOf(e); if (i >= 0) queue.splice(i, 1); job = null; e.ok(); paintQueue();
    }
    pumping = false;
  }
  // remove a picture from the queue (queued: it never starts; running: it is interrupted). key or id.
  async function dequeue(k) {
    const e = queue.find(x => x.id === k || (x.key && x.key === k)); if (!e) return false;
    e.job.cancelled = true;
    if (e.state === 'running') { const cid = e.job.comfyId; if (cid) { try { await Pictures.comfyCancel(U.st.comfyUrl, cid); } catch (x) {} } if (e.kill) e.kill(); }
    else { queue.splice(queue.indexOf(e), 1); e.ok(); }
    if (e.onRemove) e.onRemove(); paintQueue(); return true;
  }
  let qchip = null;
  function paintQueue() {
    if (!qchip) { qchip = document.createElement('div'); qchip.id = 'qchip'; document.body.appendChild(qchip);
      Object.assign(qchip.style, { position: 'fixed', top: '58px', right: '8px', zIndex: 4, background: '#2a2340', color: '#e8dff7', border: '1px solid #6d5a8a', borderRadius: '14px', padding: '4px 10px', fontSize: '13px', cursor: 'pointer', display: 'none' });
      qchip.onclick = () => queueSheet(); }
    qchip.style.display = queue.length ? 'block' : 'none'; qchip.textContent = '🖼 ' + queue.length + (queue.length > 1 ? ' in queue' : '');
    const box = $('qlist'); if (box) box.innerHTML = queue.map((e, i) => `<div style="display:flex;gap:8px;align-items:center;margin:6px 0"><span>${e.state === 'running' ? '⏳' : (i + 1) + '.'}</span><span style="flex:1">${esc(e.label)}${e.state === 'running' ? ' <span class="hint">drawing…</span>' : ''}</span><button data-q="${e.id}">✕ Remove</button></div>`).join('') || '<p class="hint">Nothing in the queue.</p>';
  }
  function queueSheet() {
    U.sheet('<div class="btns"><button id="x">← Back</button></div><h3>Picture queue</h3><p class="hint">Pictures are drawn one at a time. Add as many as you like; remove any of them here, even the one being drawn. Leaving the page does not lose them: ComfyUI keeps drawing, the rest can be tried again from the chat.</p><div id="qlist"></div>');
    $('x').onclick = U.closeSheet; $('sheetbox').onclick = e => { const b = e.target.closest('[data-q]'); if (b) dequeue(b.dataset.q); }; paintQueue();
  }
  function check(needRef) {
    const st = U.st;
    if (!st.picProvider || st.picProvider === 'off') return 'Pictures are off. Pick a provider in Picture settings.';
    if (st.picProvider === 'openrouter' && !U.getKey()) return 'Add your OpenRouter key in Settings first.';
    if (!Core.canSpendPic(ls, st)) return 'Daily spending limit reached. Raise it in Settings.';
    if (needRef && !Pictures.takesRef(st)) return 'This picture model takes no reference picture, so it cannot keep her face in new clothes.';
    return '';
  }
  async function draw(prompt, refs, seed, extra) {
    const P = Pictures.provider(U.st);
    const j = job;   // the job this picture belongs to (the queue may have moved on if it was removed)
    const r = await P.draw({ prompt, refs, seed, aspect: (extra && extra.aspect) || '2:3', scale: Pictures.resScale(U.st.picRes, !!(extra && extra.series) && U.st.seriesLower !== 'no'), nude: !!(extra && extra.nude && Pictures.explicitOk(U.st)), male: !!(extra && extra.male), solo: !extra || extra.solo !== false, group: !!(extra && extra.group), posed: !!(extra && extra.posed), split: !!(extra && extra.split), pairMix: !!(extra && extra.pairMix), start: extra && extra.start, denoise: extra && extra.denoise, engine: Pictures.engineOf(U.st, !!(extra && extra.group)), onQueued: id => { if (j) j.comfyId = id; if (extra && extra.onQueued) extra.onQueued(id); } }, keys());
    if (r.cost) Core.addSpend(ls, r.cost, 'picture'); else if (P.paid) Core.addSpend(ls, 0.02, 'picture');
    return r;
  }
  // 0.26.13: the anatomy of a finished explicit picture of two or three, fixed one person at a time on his own ComfyUI (docs/GROUP-18-LAB.md). → { src } or null (it cannot here): the picture stays as drawn
  async function anatomy(src, o) {
    if (U.st.picProvider !== 'comfy' || !Pictures.explicitOk(U.st)) return null;
    const j = job;
    return Pictures.comfyAnatomyPass(U.st.comfyUrl, src, Object.assign({}, o, { onQueued: id => { if (j) j.comfyId = id; if (o && o.onQueued) o.onQueued(id); } }));
  }
  const cancel = async () => { if (!job) return; job.cancelled = true; if (job.comfyId) { try { await Pictures.comfyCancel(U.st.comfyUrl, job.comfyId); } catch (e) {} } };

  // ---------- the bubble ----------
  let bub = null;
  function bubble() {
    if (!bub) {
      bub = document.createElement('div'); bub.id = 'bubble'; document.body.appendChild(bub);
      Object.assign(bub.style, { position: 'fixed', width: '58px', height: '58px', zIndex: 4, touchAction: 'none', userSelect: 'none', borderRadius: '14px', overflow: 'hidden', boxShadow: '0 2px 10px #0009', border: '2px solid #e0a96d', background: '#271f38', transition: 'left .2s,right .2s' });
      let sx, sy, ox, oy, moved = false;
      bub.addEventListener('pointerdown', e => { bub.setPointerCapture(e.pointerId); sx = e.clientX; sy = e.clientY; const r = bub.getBoundingClientRect(); ox = r.left; oy = r.top; moved = false; bub.style.transition = 'none'; });
      bub.addEventListener('pointermove', e => { if (sx == null) return; if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 6) moved = true; if (!moved) return;
        bub.style.right = 'auto'; bub.style.left = Math.max(0, Math.min(innerWidth - 58, ox + e.clientX - sx)) + 'px'; bub.style.top = Math.max(0, Math.min(innerHeight - 58, oy + e.clientY - sy)) + 'px'; });
      bub.addEventListener('pointerup', () => { if (sx == null) return; sx = null; bub.style.transition = 'left .2s';
        if (!moved) return picView();
        const r = bub.getBoundingClientRect(), side = r.left + 29 < innerWidth / 2 ? 'left' : 'right';
        ls.setItem('genie.bubble', JSON.stringify({ side, y: Math.round(r.top) })); place(); });
    }
    place(); paintBubble();
  }
  function place() {
    let p; try { p = JSON.parse(ls.getItem('genie.bubble')); } catch (e) {}
    p = p || { side: 'right', y: 120 }; bub.style.top = Math.max(60, Math.min(innerHeight - 140, p.y)) + 'px';
    bub.style.left = p.side === 'left' ? '6px' : (innerWidth - 64) + 'px'; bub.style.right = 'auto';
  }
  function paintBubble() { const src = U.faceHook(U.card()) || (builtin(U.card()) && builtin(U.card()).face); bub.innerHTML = src ? `<img src="${src}" alt="" style="width:100%;height:100%;object-fit:cover;pointer-events:none">` : ''; bub.style.display = src ? 'block' : 'none'; }
  window.addEventListener('resize', () => bub && place());

  // the bubble and every small face in the chat show how she looks NOW: the face cut from her picture in what she wears, or her plain face when that outfit was never drawn
  const cropCache = new Map(), cropWait = new Set();
  const lookFor = c => { const w = ls.getItem('genie.wear.' + c.id) || c.appearance || '', k = Pictures.outfitKey(faceKey(c), w); return Pictures.newestLook(own(c), k) || Pictures.nearestLook(own(c).filter(p => p.kind === 'look' && String(p.key).startsWith(faceKey(c) + ':')), w); };
  U.faceHook = c => {
    const f = faceOf(c), base = f ? f.thumb || f.src : null, l = c && lookFor(c);
    if (!l) return base;
    if (cropCache.has(l.id)) return cropCache.get(l.id);
    if (!cropWait.has(l.id)) { cropWait.add(l.id); crop(l.src).then(u => { cropCache.set(l.id, u); cropWait.delete(l.id); repaint(); }); }
    return base;
  };
  function repaint() { if (bub) paintBubble(); U.renderAll(); }
  U.repaintFaces = repaint;
  // 0.7: a change of clothes in the reply: ask (a button under the chat), draw by itself on her own PC, or nothing
  U.onWear = async (t, c) => {
    c = c || U.card();
    const tg = await U.normTags(typeof t === 'string' ? { wear: t } : t);
    return finishWear(Pictures.applyTags(pieces(c), tg), c);
  };
  // the list is kept in English (the picture model reads English only): Cyrillic pieces are translated once, then the change is announced
  async function finishWear(pcs, c) {
    c = c || U.card();
    if (pcs.some(Pictures.hasCyr)) {
      const s = U.st;
      try { if (!(s.provider === 'openrouter' && !Core.canSpend(ls, s))) { const r = await U.llm().complete(Pictures.translateAsk(pcs), { maxTokens: 300, temperature: 0 }); Core.addSpend(ls, r.cost, 'other'); const en = Pictures.parseTranslation(r.text, pcs.length); if (en) pcs = en; } } catch (e) { /* keep as it is */ }
    }
    ls.setItem(U.wearKey(c), Pictures.piecesText(pcs)); ls.setItem(piecesKey(c), JSON.stringify(pcs)); repaint(); wearChanged(c);
  }
  // any clothes text that goes to the picture model is English: a Cyrillic one is translated first (one short call)
  // ---------- English inside, the player's language outside (as in SpaceDream): tags and clothes are stored in English; what he reads is translated and cached ----------
  U.lang = () => { const l = Core.REPLY_LANG[U.st.replyLang] || Core.userLang(U.msgs.filter(m => !m.pending)); return l && l !== 'English' ? l : ''; };
  const trKey = l => 'genie.tr.' + l, trCache = l => { try { return JSON.parse(ls.getItem(trKey(l))) || {}; } catch (e) { return {}; } };
  U.trGet = s => { const l = U.lang(); return l ? (trCache(l)[s] || s) : s; };
  U.trFill = async list => {   // true when something new was translated
    const l = U.lang(), s = U.st; if (!l || (s.provider === 'openrouter' && !Core.canSpend(ls, s))) return false;
    const c = trCache(l), miss = [...new Set(list.filter(x => x && String(x).trim() && !c[x] && !Pictures.hasCyr(x)))].slice(0, 40); if (!miss.length) return false;
    try {
      const r = await U.llm().complete(Pictures.trAsk(miss, l), { maxTokens: 900, temperature: 0 }); Core.addSpend(ls, r.cost, 'other');
      const a = Pictures.parseTranslation(r.text, miss.length); if (!a) return false;
      miss.forEach((k, i) => { c[k] = a[i]; }); const ks = Object.keys(c); if (ks.length > 400) ks.slice(0, ks.length - 400).forEach(k => delete c[k]);
      ls.setItem(trKey(l), JSON.stringify(c)); return true;
    } catch (e) { return false; }
  };
  U.trOne = async s => { await U.trFill([s]); return U.trGet(s); };
  // every tag from a reply is turned into English once, at the moment it arrives: { wear, off[], on[] } or a scene text
  U.toEnglish = async strs => {
    const need = strs.filter(x => typeof x === 'string' && Pictures.hasCyr(x)); if (!need.length) return strs;
    const s = U.st; if (s.provider === 'openrouter' && !Core.canSpend(ls, s)) return strs;
    try { const r = await U.llm().complete(Pictures.translateAsk(need), { maxTokens: 400, temperature: 0 }); Core.addSpend(ls, r.cost, 'other'); const en = Pictures.parseTranslation(r.text, need.length); if (!en) return strs; let k = 0; return strs.map(x => (typeof x === 'string' && Pictures.hasCyr(x) ? en[k++] : x)); } catch (e) { return strs; }
  };
  U.normTags = async tg => {
    const off = tg.off || [], on = tg.on || [], flat = await U.toEnglish([tg.wear || '', ...off, ...on]);
    return { wear: flat[0] || null, off: flat.slice(1, 1 + off.length), on: flat.slice(1 + off.length) };
  };
  U.english = async text => {
    if (!Pictures.hasCyr(text)) return text;
    const pcs = Pictures.parsePieces(text), s = U.st; if (!pcs.length || (s.provider === 'openrouter' && !Core.canSpend(ls, s))) return text;
    try { const r = await U.llm().complete(Pictures.translateAsk(pcs), { maxTokens: 300, temperature: 0 }); Core.addSpend(ls, r.cost, 'other'); const en = Pictures.parseTranslation(r.text, pcs.length); return en ? Pictures.piecesText(en) : text; } catch (e) { return text; }
  };
  U.translateWorn = async () => { const c = U.card(), p = pieces(c); if (p.some(Pictures.hasCyr)) await finishWear(p, c); };
  U.worn = c => pieces(c);
  // she wrote a change of clothes but no hidden tag: one short call reads the change out of the reply
  U.checkClothes = async (text, c) => {
    c = c || U.card();
    const s = U.st; if (s.provider === 'openrouter' && !Core.canSpend(ls, s)) return;
    try {
      const r = await U.llm().complete(Pictures.clothesCheckAsk(pieces(c), text), { maxTokens: 160, temperature: 0 });
      Core.addSpend(ls, r.cost, 'other'); const tg = Pictures.parseClothesCheck(r.text); if (tg) U.onWear({ wear: tg.wear || null, off: tg.off, on: tg.on }, c);
    } catch (e) { /* quiet: it is only a safety net */ }
  };
  // in a room one may undress the other without a tag: one call reads the changes of all of them
  U.checkRoomClothes = async (text, speaker, list) => {
    const s = U.st; if (s.provider === 'openrouter' && !Core.canSpend(ls, s)) return;
    try {
      const r = await U.llm().complete(Pictures.roomClothesAsk(list.map(c => ({ name: c.name, pieces: pieces(c) })), speaker.name, text), { maxTokens: 260, temperature: 0 });
      Core.addSpend(ls, r.cost, 'other'); const got = Pictures.parseRoomClothes(r.text, list.map(c => c.name)); for (const c of list) if (got[c.name]) await U.onWear(got[c.name], c);
    } catch (e) { /* quiet: it is only a safety net */ }
  };
  U.setPieces = (arr, c) => finishWear(arr, c);
  let changed = null;   // whose clothes the «Draw her in this» note is about
  function wearChanged(c) {
    const st = U.st, mode = st.outfitPics || 'ask'; if (mode === 'off' || check(true)) return;
    const key = Pictures.outfitKey(faceKey(c), wearNow(c) || c.appearance); changed = c.id;
    if (!refOf(c) || !Pictures.outfitDraft(c, wearNow(c) || c.appearance, { explicit: Pictures.explicitOk(st) }).ok || own(c).some(p => p.kind === 'look' && p.key === key)) return;
    if (mode === 'auto' && (st.picProvider === 'comfy' || st.picProvider === 'kobold')) return ahead(true, false, c);
    U.note('👗 ' + c.name + ' changed clothes.', false, ['outfit', 'Draw her in this' + (Pictures.provider(st).paid ? ' (~$0.02)' : '')]);
  };
  U.drawOutfit = () => ahead(true, true, U.members().find(c => c.id === changed));
  U.onPicDelete = async id => { await del(id); pics = pics.filter(p => p.id !== id); };
  // draw ahead (optional, off by default, only on the player's own PC): her picture follows what she wears, drawn while idle
    async function ahead(force, loud, who) {
    const st = U.st, c = who || U.card();
    if (!force) return;
    const why = check(true); if (why) return loud && U.note(why, true);
    if (loud && !Core.canSpendPic(ls, st)) return U.note('Daily spending limit reached.', true);
    const ref = refOf(c), w = wearNow(c) || c.appearance, d = Pictures.outfitDraft(c, w, { explicit: Pictures.explicitOk(st) });
    if (!ref || !d.ok) return;
    const key = Pictures.outfitKey(faceKey(c), w); const had = Pictures.newestLook(own(c), key); if (had && !Pictures.oldPose(had)) return;
    if (queue.some(e => e.key === 'look:' + c.id + key)) return loud && U.note('This look is already in the queue.', true);
    if (loud) U.note('Added to the picture queue (🖼 at the top right).');
    await run(async j => { try { const r = await draw(d.prompt, [ref], undefined, { nude: d.nude }); if (j.cancelled) return; const p = { id: uid(), card: c.id, kind: 'look', pv: Pictures.POSE_V, src: r.src, key, wear: w, t: Date.now() }; pics.push(p); await put(p); if (U.onLook) U.onLook(p); repaint(); if (loud) U.note('Done: tap her bubble to see her.'); }
    catch (e) { if (loud) U.note('Drawing failed: ' + e.message, true); } }, 'Outfit: ' + String(w).slice(0, 40), { key: 'look:' + c.id + key });
  }

  // ---------- picture view: her full height in what she wears ----------
  function lookNow() { const c = U.card(), w = wearNow(c) || c.appearance, k = Pictures.outfitKey(faceKey(c), w); return Pictures.newestLook(own(c), k); }
  function picView(msg) {
    const c = U.card(), look = lookNow(), src = (look && look.src) || refOf(c), w = wearNow(c) || c.appearance || '';
    U.sheet(`<div class="btns"><button id="x">← Back</button></div><h3>${esc(c.name)}</h3>
      ${src ? `<img ${look ? `data-zoom="${look.id}"` : 'data-big'} src="${src}" alt="" style="width:100%;border-radius:12px;cursor:zoom-in">` : '<p class="hint">No picture yet. Open «Faces and looks» to make her face.</p>'}
      <label class="f">What she wears now ${wearNow(c) ? '(set by the chat)' : '(her usual clothes)'}</label><textarea id="pv-wear" rows="3">${esc(w)}</textarea>
      <p class="hint">${look && !Pictures.oldPose(look) ? 'This look is drawn; the same words cost nothing.' : 'Draw her in this: ' + (U.st.picProvider === 'openrouter' ? 'about $0.02.' : U.st.picProvider === 'off' || !U.st.picProvider ? 'pictures are off.' : 'free, on your PC.')}</p>
      <div class="msgline" id="say">${esc(msg || '')}</div>
      <div class="btns"><button class="pri" id="pv-draw">Draw her in this</button><button id="pv-cancel" hidden>Cancel</button><button id="pv-faces">Faces and looks</button><button id="pv-set">Picture settings</button></div>`);
    $('x').onclick = U.closeSheet; $('pv-faces').onclick = facesSheet; $('pv-set').onclick = picSettings;
    $('pv-cancel').onclick = cancel;
    $('pv-draw').onclick = async () => {
      const raw = $('pv-wear').value.trim(), why = check(true); if (why) return say(why, true);
      say('Reading the description…'); const text = await U.english(raw);
      const ref = refOf(c); if (!ref) return say('Make her face first (Faces and looks).', true);
      const d = Pictures.outfitDraft(c, text, { explicit: Pictures.explicitOk(U.st) }); if (!d.ok) return say(d.why, true);
      setWear(text === (c.appearance || '').trim() ? '' : text, c);
      const key = Pictures.outfitKey(faceKey(c), text);
      const had = Pictures.newestLook(own(c), key); if (had && !Pictures.oldPose(had)) return picView('Already drawn.');
      if (queue.some(e => e.key === 'look:' + c.id + key)) return say('This look is already in the queue.', true);
      say(queue.length ? `Added to the queue (${queue.length + 1}). You can leave this screen.` : 'Drawing… this can take a while.');
      let err = '', was = null;
      await run(async j => { was = j; try { const r = await draw(d.prompt, [ref], undefined, { nude: d.nude }); if (!j.cancelled) { const p = { id: uid(), card: c.id, kind: 'look', pv: Pictures.POSE_V, src: r.src, key, wear: text, t: Date.now() }; pics.push(p); await put(p); if (U.onLook) U.onLook(p); repaint(); } } catch (e) { err = e.message; } }, 'Outfit: ' + text.slice(0, 40), { key: 'look:' + c.id + key });
      if ($('pv-draw')) picView(err || (!was || was.cancelled ? 'Removed.' : 'Done.'));
    };
  }

  // ---------- faces ----------
  let variants = [];
  function facesSheet(msg) {
    const c = U.card(), cur = faceOf(c), b = builtin(c);
    U.sheet(`<div class="btns"><button id="x">← Back</button></div><h3>Faces and looks</h3>
      <p class="hint">Her face is made from her looks text (character editor ✎). Make four, pick one: it becomes the base of every later picture of her.</p>
      <div style="display:flex;gap:10px;align-items:center">${(cur ? cur.thumb || cur.src : b && b.face) ? `<img src="${cur ? cur.thumb || cur.src : b.face}" alt="" style="width:72px;height:72px;border-radius:12px;object-fit:cover">` : ''}<div><b>${cur ? 'Her face' : b ? 'Built-in face' : 'No face yet'}</b></div></div>
      <div class="btns"><button class="pri" id="fc-make">Make 4 variants</button><button id="fc-cancel" hidden>Cancel</button></div>
      <p class="hint">${U.st.picProvider === 'openrouter' ? 'About $0.08 for four.' : U.st.picProvider === 'off' || !U.st.picProvider ? 'Pictures are off: pick a provider in Picture settings.' : 'Free, on your PC; each takes from seconds to minutes.'}</p>
      <div class="msgline" id="say">${esc(msg || '')}</div>
      <div id="fc-var" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${variants.map(v => `<div><img data-big src="${v.src}" alt="" style="width:100%;border-radius:10px"><button data-pick="${v.id}" style="width:100%;margin-top:4px">Use this face</button></div>`).join('')}</div>
      <h3>Archive (${faces().length}${b ? ' + built-in' : ''})</h3>
      <div style="display:flex;gap:8px;flex-wrap:wrap">${b ? `<div style="text-align:center"><img src="${b.face}" alt="" style="width:72px;height:72px;border-radius:12px;object-fit:cover"><br><button data-use="">Built-in</button></div>` : ''}${faces().map(f => `<div style="text-align:center"><img src="${f.thumb || f.src}" alt="" style="width:72px;height:72px;border-radius:12px;object-fit:cover"><br><button data-use="${f.id}">${c.faceId === f.id ? '✓ In use' : 'Use'}</button><button data-rm="${f.id}">🗑</button></div>`).join('')}</div>
      <div class="btns"><button id="fc-exp">Export faces</button><button id="fc-imp">Import faces</button></div><input type="file" id="fc-file" accept=".genie-pics,.json,application/json" hidden>
      <p class="hint">Outfit pictures are tied to a face: another face starts with no outfit pictures.</p>`);
    $('x').onclick = U.closeSheet;
    $('fc-make').onclick = makeVariants; $('fc-cancel').onclick = cancel;
    const box = $('sheetbox');
    box.onclick = async e => { const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
      if (d.pick) { const v = variants.find(x => x.id === d.pick); const f = { id: uid(), card: c.id, kind: 'face', src: v.src, thumb: await crop(v.src), t: Date.now() }; pics.push(f); await put(f);
        for (const x of own(c).filter(p => p.kind === 'variant')) { await del(x.id); } pics = pics.filter(p => p.kind !== 'variant' || p.card !== c.id); variants = []; useFace(f.id); }
      if (d.use !== undefined) useFace(d.use || null);
      if (d.rm) { await del(d.rm); pics = pics.filter(p => p.id !== d.rm); if (c.faceId === d.rm) useFace(null); else facesSheet(); } };
    $('fc-exp').onclick = exportFaces; $('fc-imp').onclick = () => $('fc-file').click(); $('fc-file').onchange = e => importFaces(e.target.files[0]);
  }
  function useFace(id) { const c = U.card(); if (id) c.faceId = id; else delete c.faceId; U.saveCards(); paintBubble(); U.renderAll(); facesSheet('Face changed.'); }
  async function makeVariants() {
    const c = U.card(), why = check(false); if (why) return say(why, true);
    const d = Pictures.faceDraft(c, 'black'); if (!d.ok) return say(d.why, true);
    for (const x of own(c).filter(p => p.kind === 'variant')) await del(x.id); pics = pics.filter(p => p.kind !== 'variant' || p.card !== c.id); variants = [];
    $('fc-make').disabled = true; say(queue.length ? `Added to the queue (${queue.length + 1}).` : 'Starting…');
    let err = '', was = null;
    await run(async j => { was = j;
    for (let i = 0; i < Pictures.PIC.variants && !j.cancelled; i++) {
      say(`Drawing ${i + 1} of ${Pictures.PIC.variants}…`);
      try { const r = await draw(d.prompt, null, Math.floor(Math.random() * 1e9)); if (j.cancelled) break; const v = { id: uid(), card: c.id, kind: 'variant', src: r.src, t: Date.now() }; variants.push(v); pics.push(v); await put(v);
        if ($('fc-var')) $('fc-var').innerHTML = variants.map(x => `<div><img data-big src="${x.src}" alt="" style="width:100%;border-radius:10px"><button data-pick="${x.id}" style="width:100%;margin-top:4px">Use this face</button></div>`).join(''); }
      catch (e) { err = e.message; break; }
    } }, 'Four face variants', { key: 'faces' });
    if ($('fc-make')) { facesSheet(err || (!was || was.cancelled ? 'Cancelled.' : variants.length ? 'Pick one.' : '')); if (err) say(err, true); }
  }
  function exportFaces() {
    const c = U.card(), data = { format: 'genie-pics', v: 1, made: new Date().toISOString(), card: c.id, faces: faces().map(f => ({ id: f.id, src: f.src, thumb: f.thumb, t: f.t })), current: c.faceId || null };
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })); a.download = `genie-faces-${day()}.genie-pics`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  async function importFaces(file) {
    if (!file) return;
    let j; try { j = JSON.parse(await file.text()); } catch (e) {}
    if (!j || j.format !== 'genie-pics' || !Array.isArray(j.faces)) return say('Not a Genie faces file.', true);
    const c = U.card(); let n = 0;
    for (const f of j.faces) {
      if (!f || !/^data:image\/(jpeg|png|webp);base64,/.test(f.src || '') || pics.some(p => p.id === f.id)) continue;
      const p = { id: String(f.id || uid()).slice(0, 40), card: c.id, kind: 'face', src: f.src, thumb: /^data:image\//.test(f.thumb || '') ? f.thumb : await crop(f.src), t: Number(f.t) || Date.now() };
      pics.push(p); await put(p); n++;
    }
    facesSheet(`Imported ${n} face(s).`);
  }

  // ---------- picture settings ----------
  function picSettings(msg) {
    const st = U.st, pv = st.picProvider || 'off', opt = (v, l) => `<option value="${v}" ${pv === v ? 'selected' : ''}>${l}</option>`;
    U.sheet(`<div class="btns"><button id="x">← Back</button></div><h3>Picture settings</h3>
      <label class="f">Her pictures</label><select id="ps-prov">${opt('off', 'Off')}${opt('openrouter', 'OpenRouter (about $0.02 a picture)')}${opt('comfy', 'ComfyUI on your PC (free)')}${opt('kobold', 'KoboldCpp on your PC (free)')}</select>
      <div id="ps-or" ${pv === 'openrouter' ? '' : 'hidden'}><label class="f">Picture model</label><input id="ps-model" value="${esc(st.imageModel || Pictures.PIC.model)}"><p class="hint">Uses your OpenRouter key; counted in the daily limit. A model must take a reference image.</p></div>
      <div id="ps-cf" ${pv === 'comfy' ? '' : 'hidden'}><label class="f">ComfyUI address</label><input id="ps-curl" value="${esc(st.comfyUrl || 'http://127.0.0.1:8188')}">
        <p class="hint">Needs Qwen Image Edit or Flux Kontext (GGUF), and for two or three people best FLUX 3 Klein beside it; ComfyUI started with --enable-cors-header. A tunnel https address works from the phone.</p>
        <div class="btns"><button id="ps-ccheck">Check ComfyUI</button><button id="ps-inst">Get the installer</button></div>
        <label class="f">FLUX 3 Klein draws</label><select id="ps-eng">${[['group', 'Pictures of two or three people'], ['klein', 'Every ordinary picture'], ['qwen', 'Nothing: Qwen draws all']].map(([v, l]) => `<option value="${v}" ${(st.comfyEngine || 'group') === v ? 'selected' : ''}>${l}</option>`).join('')}</select><p class="hint">18+ pictures and «Fix a spot» stay with Qwen. Without Klein in ComfyUI Qwen draws everything.</p></div>
      <div id="ps-kb" ${pv === 'kobold' ? '' : 'hidden'}><label class="f">KoboldCpp address for pictures</label><input id="ps-purl" value="${esc(st.picUrl || '')}" placeholder="empty: the chat address or http://localhost:5001">
        <label class="f">Image model loaded in KoboldCpp</label><select id="ps-pset">${Object.entries(Pictures.KPIC.presets).map(([k, x]) => `<option value="${k}" ${(st.picPreset || 'kontext') === k ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
        <div class="btns"><button id="ps-kcheck">Check the image model</button></div></div>
      <h3>Selfies and photos</h3>
      <label class="f">She sends selfies on her own</label><select id="ps-self">${['off', 'rare', 'sometimes'].map(v => `<option value="${v}" ${(st.autoSelfie || 'off') === v ? 'selected' : ''}>${{ off: 'Off', rare: 'Rarely', sometimes: 'Sometimes' }[v]}</option>`).join('')}</select>
      <label class="f">At most per day</label><input id="ps-selfday" type="number" min="1" max="20" value="${esc(st.selfiesPerDay || 3)}"><p class="hint">Never two within 20 minutes. Each costs a picture (counted in the spend).</p>
      <label class="f">When I ask her to show something</label><select id="ps-show">${[['auto', 'She shows it: a close-up, or a pose that demonstrates it'], ['off', 'Only words, no picture']].map(([v, l]) => `<option value="${v}" ${(st.showPics || 'auto') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label class="f">Picture detail (speed)</label><select id="ps-res">${[['high', 'High: full size, slowest'], ['mid', 'Medium: about 70% of the side, faster'], ['low', 'Low: about half the side, fastest']].map(([v, t]) => `<option value="${v}"${(st.picRes || 'high') === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <label class="f">Series of shots</label><select id="ps-serlow">${[['yes', 'One detail level lower, so a series draws quickly'], ['no', 'Same detail as single pictures']].map(([v, t]) => `<option value="${v}"${(st.seriesLower || 'yes') === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <label class="f">«Side by side» of three, 18+</label><select id="ps-split">${[['yes', 'Two steps: first the people, then each one\'s anatomy (slower)'], ['pair', 'One step with the LoRAs of a pair (test)'], ['no', 'One step, as before 0.28.1']].map(([v, t]) => `<option value="${v}"${(st.poseSplit || 'no') === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <label class="f">Her own initiative with clothes</label><select id="ps-init">${[['sometimes', 'Now and then she changes (or undresses, with 18+) on her own'], ['off', 'Only when I ask']].map(([v, l]) => `<option value="${v}" ${(st.outfitInitiative || 'sometimes') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label class="f">When she changes clothes in the chat</label><select id="ps-outfit">${[['ask', 'Ask me (a button appears)'], ['auto', 'Draw by itself (only on your PC; with OpenRouter it still asks)'], ['off', 'Do nothing']].map(([v, l]) => `<option value="${v}" ${(st.outfitPics || 'ask') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <h3>Your appearance (for photos of the two of you)</h3>
      <select id="ps-usex"><option value="man" ${st.userSex !== 'woman' ? 'selected' : ''}>Man</option><option value="woman" ${st.userSex === 'woman' ? 'selected' : ''}>Woman</option></select>
      <textarea id="ps-ulooks" rows="2" placeholder="short dark hair, beard, glasses…" style="margin-top:6px">${esc(st.userLooks || '')}</textarea><div class="btns"><button id="ps-me">🧍 Your avatar</button></div>
      <label class="f">Model that reads pictures you show her (OpenRouter; empty = ${esc(Pictures.EYES.model)})</label><input id="ps-eyes" value="${esc(st.eyesModel || '')}">
      <div class="msgline" id="say">${esc(msg || '')}</div><div class="btns"><button class="pri" id="ps-save">Save</button></div>`);
    $('x').onclick = U.closeSheet;
    const read = () => ({ picProvider: $('ps-prov').value, imageModel: $('ps-model').value.trim() || Pictures.PIC.model, comfyUrl: $('ps-curl').value.trim() || 'http://127.0.0.1:8188', comfyEngine: $('ps-eng').value, picUrl: $('ps-purl').value.trim(), picPreset: $('ps-pset').value, autoSelfie: $('ps-self').value, selfiesPerDay: Math.min(20, Math.max(1, Number($('ps-selfday').value) || 3)), outfitPics: $('ps-outfit').value, outfitInitiative: $('ps-init').value, showPics: $('ps-show').value, picRes: $('ps-res').value, seriesLower: $('ps-serlow').value, poseSplit: $('ps-split').value, userSex: $('ps-usex').value, userLooks: $('ps-ulooks').value.trim().slice(0, 400), eyesModel: $('ps-eyes').value.trim() });
    $('ps-prov').onchange = () => { const v = $('ps-prov').value; $('ps-or').hidden = v !== 'openrouter'; $('ps-cf').hidden = v !== 'comfy'; $('ps-kb').hidden = v !== 'kobold'; };
    function savePictureFields() {
      const fields = read();
      if (fields.userLooks !== U.st.userLooks || fields.userSex !== U.st.userSex) fields.meId = '';
      Object.assign(U.st, fields);
    }
    $('ps-save').onclick = () => { savePictureFields(); U.saveSettings(); say('Saved.'); };
    $('ps-me').onclick = () => { savePictureFields(); U.saveSettings(); U.meSheet(); };
    $('ps-inst').onclick = () => window.open(Pictures.COMFY.installer, '_blank');
    $('ps-ccheck').onclick = async () => { say('Asking ComfyUI…'); try { say('ComfyUI is ready: ' + Pictures.comfyName(await Pictures.comfyDetect($('ps-curl').value.trim() || 'http://127.0.0.1:8188', true))); } catch (e) { say(e.message, true); } };
    $('ps-kcheck').onclick = async () => { say('Asking KoboldCpp…'); try { const n = await Pictures.koboldImageModel($('ps-purl').value.trim() || U.st.localUrl || 'http://localhost:5001'); say(n ? 'KoboldCpp has the image model: ' + n : 'KoboldCpp answers, but no image model is loaded.', !n); } catch (e) { say(e.message, true); } };
  }

  U.paintBubble = () => { if (bub) paintBubble(); };
  U.pics = { all: c => own(c), get: id => pics.find(p => p.id === id), add: async p => { pics.push(p); await put(p); if (p.kind === 'look') repaint(); }, save: async p => { cropCache.delete(p.id); await put(p); if (p.kind === 'look') repaint(); }, remove: U.onPicDelete, refOf, wearNow, check, draw, anatomy, uid, faceKey, crop, busy: () => queue.length > 0, run, dequeue, queueLength: () => queue.length };
  U.reloadPics = async () => { variants = []; await load(); paintBubble(); };
  U.wipePics = id => tx('readwrite', st => { const r = st.index('card').getAllKeys(id); r.onsuccess = () => r.result.forEach(k => st.delete(k)); });
  U.picView = () => picView(); U.facesSheet = () => facesSheet(); U.picSettings = () => picSettings();
  load().then(() => { bubble(); U.renderAll(); });
})();
