/* Genie wardrobe: items (garments), outfits (slots with a description and a picture of her in it), what she wears now.
   Stored per character in `genie.wardrobe.<id>`: { items: [{ id, name, cat, desc, pic }], outfits: [{ id, name, desc, items, pic, drawn, fav, lock }] }.
   Two reserved outfits are not stored: Usual (her card's clothes) and Naked (only with 18+ on and a picture model on the player's PC). */
(function () {
  'use strict';
  const U = window.GenieUI, { $, esc, ls } = U, PS = () => U.pics, st = () => U.st, MAXO = 60;
  const uid = () => Math.random().toString(36).slice(2, 10);
  const KEY = c => 'genie.wardrobe.' + (c || U.card()).id;   // c: the one a slow action was started for; without it, the one on screen
  const load = c => { try { const j = JSON.parse(ls.getItem(KEY(c))) || {}; return { items: j.items || [], outfits: j.outfits || [] }; } catch (e) { return { items: [], outfits: [] }; } };
  const save = (w, c) => ls.setItem(KEY(c), JSON.stringify(w));
  const okey = (o, c) => Pictures.outfitKey(PS().faceKey(c || U.card()), o.desc);
  // Read-only fallback for untouched Astra slots. Player images always win.
  function starterLook(o, c = U.card()) {
    if (c.id !== 'astra' || c.faceId || o.id === 'naked' || typeof ASTRA_OUTFITS === 'undefined') return null;
    const original = BUILTIN.astra();
    const i = original.outfits.findIndex((_, n) => o.id === 'start' + n);
    const usual = o.id === 'usual';
    if ((!usual && i < 0) || o.desc !== (usual ? original.appearance : original.outfits[i][1])) return null;
    const src = usual ? AVATARS.astra.ref : ASTRA_OUTFITS[i];
    return src ? { src, pv: Pictures.POSE_V, starter: true } : null;
  }
  const lookOf = (o, c) => (o.pic && PS().get(o.pic)) || Pictures.newestLook(PS().all(c), okey(o, c)) || starterLook(o, c);
  const missing = (w, c) => all(w, c).filter(o => !lookOf(o, c) && Pictures.outfitDraft(c || U.card(), o.desc, { explicit: Pictures.explicitOk(st()) }).ok);   // slots (Usual and Naked too) with no picture yet
  const oldOnes = (w, c) => all(w, c).filter(o => !o.lock && Pictures.oldPose(lookOf(o, c)) && Pictures.outfitDraft(c || U.card(), o.desc, { explicit: Pictures.explicitOk(st()) }).ok);   // drawn before the current default poses
  const reserved = who => { const c = who || U.card(), r = [{ id: 'usual', name: 'Usual', desc: c.appearance || '', reserved: true }]; if (Pictures.explicitOk(st())) r.push({ id: 'naked', name: 'Naked', desc: 'nothing, completely naked', reserved: true }); return r; };
  const all = (w, c) => reserved(c).concat(w.outfits);
  const wearNow = () => PS().wearNow() || U.card().appearance || '';
  const say = (t, bad) => U.say(t, bad), T = x => U.trGet(x);   // English inside, translated for the eyes
  let redo = null, tab = 'outfits', sel = null, selItem = null, picked = new Set(), msg = '', ask = '', fileMode = null;

  // a new picture of her in some clothes becomes a slot by itself (one slot per combination)
  U.onLook = p => {
    const c = U.cards().find(x => x.id === p.card) || U.card(), w = load(c); if (all(w, c).some(o => okey(o, c) === p.key)) return;
    w.outfits.push({ id: uid(), name: 'Look ' + (w.outfits.length + 1), desc: p.wear, pic: p.id, drawn: p.wear });
    while (w.outfits.length > MAXO) { const i = w.outfits.findIndex(o => !o.fav && !o.lock); if (i < 0) break; w.outfits.splice(i, 1); }
    save(w, c);
  };

  U.wardrobeLine = c => { const w = load(c); return Core.wardrobeLine({ items: w.items.map(i => i.name), outfits: w.outfits.map(o => o.name) }, st()); };
  const readFile = f => new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(f); });
  // a vision model names the clothes in a picture: { name, cat, desc }
  async function see(src, forRender) {
    const s = st(); if (s.provider === 'openrouter' && !U.getKey()) throw new Error('Add your OpenRouter key in Settings first.');
    if (!Core.canSpend(ls, s)) throw new Error('Daily spending limit reached.');
    const small = await U.shrink(src, Pictures.EYES.side, 0.8);
    const r = await U.llm().complete([{ role: 'system', content: Pictures.clothesPrompt() }, { role: 'user', content: [{ type: 'text', text: 'The picture:' }, { type: 'image_url', image_url: { url: small } }] }],
      { maxTokens: 220, temperature: 0.2, model: s.provider === 'openrouter' ? (s.eyesModel || Pictures.EYES.model) : undefined });
    Core.addSpend(ls, r.cost, 'eyes');
    const e = Pictures.parseClothes(r.text);
    if (!e) throw new Error('The clothes could not be read from that picture.' + (s.provider === 'openrouter' ? ' Try again, or pick another vision model in Picture settings.' : ' The model on your PC may not see pictures.'));
    if (e.explicit && !s.adult) throw new Error('That picture is 18+: turn 18+ on in Settings.');
    return e;
  }

  // ---------- actions ----------
  function wear(o) {
    if (Pictures.nudity(o.desc) && !Pictures.explicitOk(st())) { msg = 'That look needs 18+ on and a picture model on your PC.'; return render(true); }
    U.setWear(o.id === 'usual' ? '' : o.desc);
    msg = 'She now wears: ' + o.name + '.'; render(true);
  }
  const itemsLine = items => (items.length ? ' Also wear the garments shown in the additional reference pictures (image 2' + (items.length > 1 ? ', image 3' : '') + ').' : '');
  async function draw(o, who) {
    const c = who || U.card(), s = st(), why = PS().check(true); if (why) return say(why, true);
    const ref = PS().refOf(c); if (!ref) return say('Make her face first (Faces and looks).', true);
    const pre = Pictures.outfitDraft(c, o.desc, { explicit: Pictures.explicitOk(s) }); if (!pre.ok) return say(pre.why, true);
    say('Reading the description…');
    const en = await U.english(o.desc);
    if (en !== o.desc) { const w0 = load(c), r0 = w0.outfits.find(x => x.id === o.id); if (r0) { r0.desc = en; save(w0, c); } o = Object.assign({}, o, { desc: en }); }
    const d = Pictures.outfitDraft(c, o.desc, { explicit: Pictures.explicitOk(s) }); if (!d.ok) return say(d.why, true);
    const w = load(c), items = (o.items || []).map(id => w.items.find(i => i.id === id)).filter(i => i && i.pic).slice(0, 2);
    const prompt = d.prompt + itemsLine(items);
    say(PS().busy() ? 'Added to the queue (🖼 at the top right).' : 'Drawing… this can take a while.');
    const { err, gone } = await paint(o, prompt, ref, items, d.nude, c);
    if (!$('w-file')) return;   // the wardrobe is closed: the slot is saved, nothing to repaint
    msg = err || (gone ? 'Removed.' : 'Done.'); render(true, err);
  }
  // draws one slot in the queue and saves it; no messages
  async function paint(o, prompt, ref, items, nude, c) {
    let err = '', gone = false;
    await PS().run(async j => {
      try {
        if (j.cancelled) { gone = true; return; }
        const r = await PS().draw(prompt, [ref].concat(items.map(i => i.pic)), undefined, { nude }); if (j.cancelled) { gone = true; return; }
        const p = { id: PS().uid(), card: c.id, kind: 'look', pv: Pictures.POSE_V, src: r.src, key: okey(o, c), wear: o.desc, t: Date.now() }; await PS().add(p);
        const w2 = load(c), o2 = w2.outfits.find(x => x.id === o.id); if (o2) { o2.pic = p.id; o2.drawn = o.desc; save(w2, c); } else U.onLook(p);
      } catch (e) { err = e.message; }
    }, 'Wardrobe: ' + String(o.name).slice(0, 30));
    return { err, gone };
  }
  // every slot still drawn in an older default pose, one after another; the new picture replaces the old one only when it is ready. Leaving the page or an error loses nothing: the button counts what is left
  async function redrawOld() {
    const c = U.card(), id = c.id, list = oldOnes(load(c), c); if (!list.length || redo) return;
    const show = () => { if ($('w-redo') || ($('w-file') && !sel && !selItem)) render(true); };
    redo = { n: 0, of: list.length }; msg = ''; render(true);
    let bad = '';
    for (const o of list) {
      const why = !U.members().some(m => m.id === id) ? 'Another character is open.' : PS().check(true); if (why) { bad = why; break; }
      const ref = PS().refOf(c), w = load(c), was = lookOf(o, c), key = okey(o, c); if (!ref) { bad = 'Make her face first (Faces and looks).'; break; }
      const desc = await U.english(o.desc), d = Pictures.outfitDraft(c, desc, { explicit: Pictures.explicitOk(st()) }); if (!d.ok) { redo.n++; continue; }
      const items = (o.items || []).map(x => w.items.find(i => i.id === x)).filter(i => i && i.pic).slice(0, 2);
      const r = await paint(o, d.prompt + itemsLine(items), ref, items, d.nude, c);
      if (r.err || r.gone) { bad = r.err || 'Stopped.'; break; }
      if (was) for (const p of PS().all(c).filter(p => p.kind === 'look' && p.key === key && Pictures.oldPose(p))) await PS().remove(p.id);
      redo.n++; show();
    }
    msg = bad || 'All looks are in the new pose.'; redo = null; show();
  }
  // 0.26.11: one button draws every slot that has no picture (Usual and Naked included), one after another, in the queue; leaving the page or an error loses nothing: the button counts what is left
  async function drawMissing() {
    const c = U.card(), id = c.id, list = missing(load(c), c); if (!list.length || redo) return;
    const show = () => { if ($('w-redo') || ($('w-file') && !sel && !selItem)) render(true); };
    redo = { n: 0, of: list.length, all: true }; msg = ''; render(true);
    let bad = '';
    for (const o of list) {
      const why = !U.members().some(m => m.id === id) ? 'Another character is open.' : PS().check(true); if (why) { bad = why; break; }
      const ref = PS().refOf(c), w = load(c); if (!ref) { bad = 'Make her face first (Faces and looks).'; break; }
      if (lookOf(o, c)) { redo.n++; continue; }
      const desc = await U.english(o.desc), d = Pictures.outfitDraft(c, desc, { explicit: Pictures.explicitOk(st()) }); if (!d.ok) { redo.n++; continue; }
      const items = (o.items || []).map(x => w.items.find(i => i.id === x)).filter(i => i && i.pic).slice(0, 2);
      const r = await paint(o, d.prompt + itemsLine(items), ref, items, d.nude, c);
      if (r.err || r.gone) { bad = r.err || 'Stopped.'; break; }
      redo.n++; show();
    }
    msg = bad || 'All slots have pictures.'; redo = null; show(); if ($('w-file') && !$('w-redo')) render(true, !!bad);
  }
  // «She chooses»: one short chat call for a random outfit, saved in the next slot, worn and drawn
  async function choose() {
    const c = U.card(), s = st(), why = PS().check(true); if (why) return say(why, true);
    if (!PS().refOf(c)) return say('Make her face first (Faces and looks).', true);
    if (s.provider === 'openrouter' && !Core.canSpend(ls, s)) return say('Daily spending limit reached.', true);
    const w = load(c), lines = U.msgs.filter(m => !m.pending).slice(-4).map(m => `${m.role === 'user' ? 'Him' : U.nameOf(m)}: ${Core.textOf(m).replace(/\s+/g, ' ').slice(0, 160)}`).join('\n');
    say(c.name + ' is choosing…');
    try {
      const r = await U.llm().complete(Pictures.chooseAsk(c, { when: new Date().toString().slice(0, 21), lines, known: all(w, c).map(o => o.name).slice(-12).join(', ') }), { maxTokens: 160, temperature: 1 });
      Core.addSpend(ls, r.cost, 'other'); const ch = Pictures.parseChoice(r.text); if (!ch) throw new Error('She could not decide: try again.');
      const o = { id: uid(), name: ch.name, desc: ch.desc }; w.outfits.push(o); save(w, c); if (U.card().id === c.id) sel = o.id;
      U.setWear(o.desc, c); msg = c.name + ' put on «' + o.name + '».'; render(true); draw(o, c);
    } catch (e) { msg = e.message; render(true, true); }
  }
  async function fromFile(file) {
    if (!file || !fileMode) return; const m = fileMode, c = U.card(); fileMode = null;
    if (!/^image\//.test(file.type)) return say('This file is not a picture.', true);
    say('Reading the picture…');
    try {
      const src = await readFile(file), e = await see(src), w = load(c);
      if (m.kind === 'new') { const it = { id: uid(), name: e.name || 'Item', cat: e.cat, desc: e.desc, pic: await U.shrink(src, 512, 0.8) }; w.items.push(it); save(w, c); if (U.card().id === c.id) selItem = it.id; msg = 'Added from the picture.'; }
      else if (m.kind === 'item') { const it = w.items.find(i => i.id === m.id); if (it) { Object.assign(it, { name: it.name || e.name, cat: e.cat, desc: e.desc, pic: await U.shrink(src, 512, 0.8) }); if (!it.name) it.name = e.name; save(w, c); } msg = 'Filled from the picture.'; }
      else if (m.kind === 'outfit') { const o = w.outfits.find(x => x.id === m.id); if (o) { o.desc = e.desc; if (/^Look \d+$/.test(o.name) && e.name) o.name = e.name; save(w, c); } msg = 'Description taken from the picture. Draw her in it when you like.'; }
    } catch (e) { msg = e.message; return render(true, true); }
    render(true);
  }
  async function describeRender(o) {
    const c = U.card(), l = lookOf(o, c); if (!l) return say('There is no picture yet.', true);
    if (Pictures.nudity(o.desc) && st().provider === 'openrouter') return say('Her chat model is in the cloud: nude pictures are not sent there.', true);
    say('Reading her picture…');
    try { const e = await see(l.src), w = load(c), o2 = w.outfits.find(x => x.id === o.id); if (o2) { o2.desc = e.desc; o2.drawn = e.desc; o2.pic = l.id; save(w, c); } msg = 'Description taken from the picture.'; }
    catch (e) { msg = e.message; return render(true, true); }
    render(true);
  }

  // ---------- screens ----------
  const thumb = (src, extra, big) => src ? `<img ${big ? `data-zoom="${big}" ` : big === null ? 'data-big ' : ''}loading="lazy" decoding="async" src="${src}" alt="" style="width:100%;aspect-ratio:2/3;object-fit:cover;border-radius:10px;display:block;${extra || ''}">`
    : `<div style="width:100%;aspect-ratio:2/3;border-radius:10px;border:1px dashed #6d5a8a;display:flex;align-items:center;justify-content:center;color:#8a7da8;font-size:12px;${extra || ''}">no picture</div>`;
  // in a room: whose wardrobe this is, one tap to switch
  const whoRow = () => U.members().length < 2 ? '' : `<div class="btns">${U.members().map(c => { const f = U.faceOf(c); return `<button data-whose="${esc(c.id)}" class="${c.id === U.card().id ? 'pri' : ''}" style="display:inline-flex;align-items:center;gap:8px">${f ? `<img src="${f}" alt="" style="width:32px;height:32px;border-radius:8px;object-fit:cover">` : ''}${esc(c.name)}</button>`; }).join('')}</div>`;
  function head(back) {
    return `<div class="btns"><button id="x">← ${back ? 'Back' : 'Close'}</button></div><h3>Wardrobe${U.isRoom() ? ': ' + esc(U.card().name) : ''}</h3>${whoRow()}<div class="msgline" id="say">${esc(msg)}</div>`;
  }
  function render(keepMsg, bad) {
    const w = load(); if (!keepMsg) msg = '';
    let html;
    if (sel) html = outfitView(w, all(w).find(o => o.id === sel));
    else if (selItem) html = itemView(w, w.items.find(i => i.id === selItem));
    else html = listView(w);
    U.sheet(html + '<input type="file" id="w-file" accept="image/*" hidden>');
    if (bad) say(msg, true); else if (msg) say(msg);
    wire(w);
    if (!sel && !selItem) { const list = U.worn().concat(w.outfits.flatMap(o => [o.name, o.desc]), w.items.flatMap(i => [i.name, i.desc]), reserved().map(o => o.name)); U.trFill(list).then(ch => { if (ch && !sel && !selItem && $('w-file')) render(true); }); }
  }
  function listView(w) {
    const outs = all(w), now = wearNow(), c = U.card(), old = redo ? 1 : oldOnes(w).length, gap = redo && redo.all ? 1 : redo ? 0 : missing(w, c).length;
    const body = tab === 'outfits'
      ? `<p class="hint">Every new picture of her in new clothes becomes a slot here. Tap a slot to wear it, draw it or edit it.</p>
         ${gap ? `<div class="btns"><button class="pri" id="w-fill" ${redo ? 'disabled' : ''}>${redo ? `Drawing… ${redo.n} of ${redo.of}` : `🖼 Draw all missing (${gap})`}</button></div>` : ''}
         ${old && !(redo && redo.all) ? `<div class="btns"><button id="w-redo" ${redo ? 'disabled' : ''}>${redo ? `Redrawing… ${redo.n} of ${redo.of}` : ask === 'redo' ? `Tap again: ${old} new pictures replace the old ones${Pictures.provider(st()).paid ? ' (~$' + (old * 0.02).toFixed(2) + ')' : ''}` : `🔄 Redraw ${old} old-pose looks`}</button></div>` : ''}
         <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">${outs.map(o => { const l = lookOf(o), on = o.desc === now || (o.id === 'usual' && !PS().wearNow());
           return `<div data-o="${o.id}" style="cursor:pointer">${thumb(l && l.src, on ? 'outline:2px solid #e0a96d;' : '')}<div class="hint" style="margin-top:2px">${esc(T(o.name))}${o.fav ? ' ★' : ''}${o.lock ? ' 🔒' : ''}${o.reserved ? ' ·' : ''}</div></div>`; }).join('')}</div>
         <div class="btns"><button class="pri" id="w-choose">👗 She chooses</button><button id="w-new-o">+ Empty slot</button></div><p class="hint">${w.outfits.length}/${MAXO} slots</p>`
      : `<p class="hint">Garments you keep. Tick some and make an outfit from them. A garment with a picture is shown to the picture model as a reference.</p>
         ${w.items.map(i => `<div style="display:flex;gap:8px;align-items:center;margin:6px 0;border-bottom:1px solid #2a2340;padding-bottom:6px"><input type="checkbox" data-pick="${i.id}" ${picked.has(i.id) ? 'checked' : ''}>
           <div data-i="${i.id}" style="display:flex;gap:8px;align-items:center;flex:1;cursor:pointer">${i.pic ? `<img src="${i.pic}" alt="" style="width:48px;height:48px;object-fit:cover;border-radius:8px">` : ''}<div><b>${esc(T(i.name))}</b> <span class="hint">${esc(i.cat)}</span><div class="hint">${esc(T(i.desc))}</div></div></div></div>`).join('') || '<p class="hint">No garments yet.</p>'}
         <div class="btns"><button id="w-new-i">+ New item</button><button id="w-pic-i">+ From a picture</button><button class="pri" id="w-mix" ${picked.size ? '' : 'disabled'}>Make an outfit from ${picked.size} selected</button></div>`;
    const pcs = U.worn(), chips = pcs.map((p, i) => `<span style="display:inline-flex;gap:4px;align-items:center;border:1px solid #6d5a8a;border-radius:12px;padding:2px 4px 2px 10px;margin:2px">${esc(T(p))} <button data-off="${i}" style="padding:0 6px">✕</button></span>`).join('') || '<span class="hint">nothing</span>';
    return head() + `<p class="hint">${esc(c.name)} wears now (tap ✕ to take a piece off):</p><div>${chips}</div><div class="btns"><input id="w-on" placeholder="put on: a red scarf" style="flex:1"><button id="w-puton">Put on</button></div><div class="btns"><button data-tab="outfits" class="${tab === 'outfits' ? 'pri' : ''}">Outfits</button><button data-tab="items" class="${tab === 'items' ? 'pri' : ''}">Items</button></div>` + body;
  }
  function outfitView(w, o) {
    if (!o) { sel = null; return listView(w); }
    const l = lookOf(o), stale = l && o.drawn && o.drawn !== o.desc, ex = Pictures.explicitOk(st());
    return head(true) + `<div style="max-width:260px;margin:0 auto">${thumb(l && l.src, 'cursor:zoom-in', l && l.starter ? null : l && l.id)}</div>${stale ? '<p class="hint">The description changed since this picture: draw her again.</p>' : ''}
      <label class="f">Name</label><input id="o-name" value="${esc(o.name)}" ${o.reserved ? 'disabled' : ''}>
      <label class="f">What she wears (English: the picture model reads it)</label><textarea id="o-desc" rows="3" ${o.reserved ? 'disabled' : ''}>${esc(o.desc)}</textarea>${U.lang() && T(o.desc) !== o.desc ? `<p class="hint">${esc(T(o.desc))}</p>` : ''}
      <div class="btns"><button class="pri" data-oa="wear">Wear now</button><button data-oa="draw">${l ? 'Draw again' : 'Draw her in this'}</button></div>
      ${o.reserved ? '' : `<div class="btns"><button data-oa="save">Save text</button><button data-oa="file">From a picture…</button><button data-oa="render" ${l ? '' : 'disabled'}>Text from her picture</button></div>
      <div class="btns"><button data-oa="fav">${o.fav ? '★ Favourite' : '☆ Favourite'}</button><button data-oa="lock">${o.lock ? '🔒 Locked' : '🔓 Lock'}</button><button data-oa="del">${ask === o.id ? 'Tap again to delete' : '🗑 Delete'}</button></div>`}
      ${o.id === 'naked' && !ex ? '<p class="hint">Needs 18+ and a picture model on your PC.</p>' : ''}`;
  }
  function itemView(w, i) {
    if (!i) { selItem = null; return listView(w); }
    return head(true) + (i.pic ? `<div style="max-width:200px;margin:0 auto"><img data-big src="${i.pic}" alt="" style="width:100%;border-radius:10px"></div>` : '') +
      `<label class="f">Name</label><input id="i-name" value="${esc(i.name)}">
      <label class="f">Category</label><select id="i-cat">${Pictures.CATS.map(c => `<option ${c === i.cat ? 'selected' : ''}>${c}</option>`).join('')}</select>
      <label class="f">Description</label><textarea id="i-desc" rows="3">${esc(i.desc)}</textarea>
      <div class="btns"><button class="pri" data-ia="save">Save</button><button data-ia="file">From a picture…</button><button data-ia="del">${ask === i.id ? 'Tap again to delete' : '🗑 Delete'}</button></div>`;
  }
  function wire(w) {
    const box = $('sheetbox'); $('x').onclick = () => { if (sel || selItem) { sel = selItem = null; ask = ''; render(); } else U.closeSheet(); };
    $('w-file').onchange = e => { fromFile(e.target.files[0]); e.target.value = ''; };
    box.onclick = async e => {
      const t = e.target.closest('button, [data-o], [data-i], [data-pick]'); if (!t) return; const d = t.dataset;
      if (d.whose) { if (d.whose === U.card().id) return; U.focus(d.whose); return open(); }
      if (d.pick) { t.checked ? picked.add(d.pick) : picked.delete(d.pick); return render(true); }
      if (d.tab) { tab = d.tab; return render(); }
      if (d.o) { sel = d.o; ask = ''; return render(); }
      if (d.i) { selItem = d.i; ask = ''; return render(); }
      const ww = load();
      if (d.off !== undefined) { const a = U.worn().slice(); a.splice(+d.off, 1); U.setPieces(a); msg = 'Taken off.'; return render(true); }
      if (t.id === 'w-puton') { const v = $('w-on').value.trim(); if (!v || !Core.checkText(v).ok) { msg = 'That text is empty or not allowed.'; return render(true, true); } U.setPieces(Pictures.applyTags(U.worn(), { on: [v] })); msg = 'Put on.'; return render(true); }
      if (t.id === 'w-redo') { if (ask !== 'redo') { ask = 'redo'; return render(); } ask = ''; return redrawOld(); }
      if (t.id === 'w-fill') return drawMissing();
      if (t.id === 'w-choose') return choose();
      if (t.id === 'w-new-o') { const o = { id: uid(), name: 'Slot ' + (ww.outfits.length + 1), desc: 'a simple outfit' }; ww.outfits.push(o); save(ww); sel = o.id; return render(); }
      if (t.id === 'w-new-i') { const i = { id: uid(), name: 'New item', cat: 'top', desc: '' }; ww.items.push(i); save(ww); selItem = i.id; return render(); }
      if (t.id === 'w-pic-i') { fileMode = { kind: 'new' }; return $('w-file').click(); }
      if (t.id === 'w-mix') {
        const its = ww.items.filter(i => picked.has(i.id)); if (!its.length) return;
        const o = { id: uid(), name: 'Mix ' + (ww.outfits.length + 1), desc: its.map(i => i.desc || i.name).join('; '), items: its.map(i => i.id) };
        ww.outfits.push(o); save(ww); picked.clear(); sel = o.id; tab = 'outfits'; return render();
      }
      if (d.oa) {
        const o = all(ww).find(x => x.id === sel), real = ww.outfits.find(x => x.id === sel);
        if (d.oa === 'wear') return wear(o);
        if (d.oa === 'draw') { if (real) { const n = $('o-desc').value.trim(), nm = $('o-name').value.trim(); if (n) real.desc = n; if (nm) real.name = nm; save(ww); o.desc = real.desc; } return draw(o); }
        if (d.oa === 'file') { fileMode = { kind: 'outfit', id: sel }; return $('w-file').click(); }
        if (d.oa === 'render') return describeRender(o);
        if (!real) return;
        if (d.oa === 'save') { const n = $('o-desc').value.trim(), nm = $('o-name').value.trim(); if (!n || !Core.checkText(n).ok) { msg = 'That text is empty or not allowed.'; return render(true, true); } real.desc = n; if (nm) real.name = nm; save(ww); msg = 'Saved.'; return render(true); }
        if (d.oa === 'fav') { real.fav = !real.fav; save(ww); return render(true); }
        if (d.oa === 'lock') { real.lock = !real.lock; save(ww); return render(true); }
        if (d.oa === 'del') { if (real.lock) { msg = 'It is locked.'; return render(true, true); } if (ask !== sel) { ask = sel; return render(true); } ww.outfits = ww.outfits.filter(x => x.id !== sel); save(ww); sel = null; ask = ''; return render(); }
      }
      if (d.ia) {
        const i = ww.items.find(x => x.id === selItem); if (!i) return;
        if (d.ia === 'file') { fileMode = { kind: 'item', id: i.id }; return $('w-file').click(); }
        if (d.ia === 'save') { const n = $('i-desc').value.trim(); if (!Core.checkText(n).ok || Core.checkText($('i-name').value).ok === false) { msg = 'That text is not allowed.'; return render(true, true); } Object.assign(i, { name: $('i-name').value.trim() || 'Item', cat: $('i-cat').value, desc: n }); save(ww); msg = 'Saved.'; return render(true); }
        if (d.ia === 'del') { if (ask !== i.id) { ask = i.id; return render(true); } ww.items = ww.items.filter(x => x.id !== i.id); ww.outfits.forEach(o => { if (o.items) o.items = o.items.filter(id => id !== i.id); }); save(ww); picked.delete(i.id); selItem = null; ask = ''; return render(); }
      }
    };
  }
  function open() { sel = selItem = null; ask = ''; picked.clear(); render(); if (U.worn().some(Pictures.hasCyr)) U.translateWorn().then(() => { if (!sel && !selItem && $('w-file')) render(true); }); }
  $('bwar').onclick = open;
})();
