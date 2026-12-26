/* Genie: his avatar and pictures of two or three («Together» in 📷). His pictures live in `genie-pictures` under the card id «me» and never leave the device (a cloud picture model gets them only when he picked one himself). */
(function () {
  'use strict';
  const U = window.GenieUI, { $, esc, ls } = U, PS = () => U.pics, ME = { id: 'me' }, say = (t, bad) => U.say(t, bad);
  const mine = () => PS().all(ME).filter(p => p.kind === 'me').sort((a, b) => b.t - a.t);
  const standard = { id: 'me-default', src: PLAYER_REF, sex: 'man', looks: 'athletic adult man, shaved head, clean-shaven, friendly smile, broad shoulders', wear: GroupPics.ME.wear };
  const choices = () => [standard, ...mine()];
  function me() {
    return mine().find(p => p.id === U.st.meId) || standard;
  }
  function selectPlayer(p) {
    draft = null;
    Object.assign(U.st, { meId: p.id, userSex: p.sex || U.st.userSex, userLooks: p.looks || '', userWear: p.wear || '' });
    U.saveSettings();
  }
  U.player = () => {
    const p = me();
    return { standard: p === standard, userSex: p.sex || U.st.userSex, userLooks: p.looks || U.st.userLooks, userWear: p.wear || U.st.userWear };
  };
  // Old deleted ids resolve to the standard avatar. Keep intentional text-only profiles.
  U.momentPlayer = () => !U.st.meId && (U.st.userLooks || U.st.userSex === 'woman') ? U.st : U.player();
  const zoomAttr = p => p === standard ? 'data-big' : 'data-zoom="' + p.id + '"';
  let mode = 'preset', who = '', preset = '', place = '', scene = '', draft = null, once = {};   // once: clothes for the next picture only, by card id ('me': his)

  // ---------- his avatar ----------
  function meSheet(msg) {
    const st = U.st, cur = me(), list = choices(), f = draft || U.momentPlayer();
    U.sheet(`<div class="btns"><button id="x">← Back</button></div><h3>Your avatar</h3>
      <p class="hint">This photo represents you in Together. You can draw a new avatar from your description.${U.st.picProvider === 'openrouter' ? ' About $0.02 a picture.' : ''}</p>
      ${cur ? `<div style="max-width:220px;margin:0 auto"><img ${zoomAttr(cur)} src="${cur.src}" alt="" style="width:100%;border-radius:10px"></div>` : ''}
      <button id="me-default">Use default avatar</button>
      <select id="me-sex"><option value="man" ${f.userSex !== 'woman' ? 'selected' : ''}>Man</option><option value="woman" ${f.userSex === 'woman' ? 'selected' : ''}>Woman</option></select>
      <label class="f">Looks</label><textarea id="me-looks" rows="2" placeholder="short dark buzz cut, clean-shaven, grey eyes, athletic build…">${esc(f.userLooks)}</textarea>
      <label class="f">Clothes</label><textarea id="me-wear" rows="2" placeholder="${esc(GroupPics.ME.wear)}">${esc(f.userWear)}</textarea>
      <div class="msgline" id="say">${esc(msg || '')}</div>
      <div class="btns"><button class="pri" id="me-new">${cur ? 'Draw a new me' : 'Draw me'}</button>${cur ? '<button id="me-wearit">Same face, these clothes</button>' : ''}</div>
      ${list.length > 1 ? `<h3>All of them</h3><div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px">${list.map(p => `<div><img ${zoomAttr(p)} src="${p.thumb || p.src}" alt="" style="width:100%;border-radius:8px"><button data-mu="${p.id}" style="width:100%;padding:2px">${cur && cur.id === p.id ? '✓ In use' : 'Use'}</button>${p === standard ? 'Default' : `<button data-mr="${p.id}" style="width:100%;padding:2px">🗑</button>`}</div>`).join('')}</div>` : cur && cur !== standard ? `<div class="btns"><button data-mr="${cur.id}">🗑 Delete</button></div>` : ''}`);
    $('x').onclick = () => { draft = null; U.photoSheet('group'); };
    const go = redress => drawMe(redress); $('me-new').onclick = () => go(false); if ($('me-wearit')) $('me-wearit').onclick = () => go(true);
    $('sheetbox').onclick = async e => { const t = e.target.closest('button'); if (!t) return; const d = t.dataset; if (t.id === 'me-default' || d.mu) {
      const selected = choices().find(p => p.id === (d.mu || standard.id));
      if (selected) { selectPlayer(selected); meSheet('This one is you now.'); }
    }
    if (d.mr && d.mr !== standard.id && mine().some(p => p.id === d.mr)) {
      await PS().remove(d.mr);
      if (U.st.meId === d.mr) selectPlayer(standard);
      meSheet('Deleted.');
    } };
  }
  async function drawMe(redress) {
    const st = U.st, why = PS().check(!!redress); if (why) return say(why, true);
    draft = { userSex: $('me-sex').value, userLooks: $('me-looks').value.trim().slice(0, 400), userWear: $('me-wear').value.trim().slice(0, 250) };
    const en = await U.toEnglish([draft.userLooks, draft.userWear]); if (en.some(Pictures.hasCyr)) return say('Write it in English, or let the chat model translate it (its key or limit is missing).', true);
    draft.userLooks = en[0]; draft.userWear = en[1]; const d = GroupPics.meDraft(draft, redress); if (!d.ok) return say(d.why, true);
    const old = me(), sex = draft.userSex; say(PS().busy() ? 'Added to the queue (🖼 at the top right).' : 'Drawing… this can take a while.'); let err = '', gone = false;
    await PS().run(async j => { try {
      const r = await PS().draw(d.prompt, redress && old ? [old.src] : null); if (j.cancelled) { gone = true; return; }
      const src = await U.shrink(r.src, 1248, 0.92), p = { id: PS().uid(), card: 'me', kind: 'me', src, thumb: await U.shrink(src, 300, 0.8), wear: d.wear, sex, looks: d.looks, t: Date.now() }; await PS().add(p); selectPlayer(p);
    } catch (e) { err = e.message; } }, 'Your avatar', { key: 'me' });
    if ($('me-new')) { meSheet(err || (gone ? 'Removed.' : 'Done. Not you? Draw again.')); if (err) say(err, true); }
  }

  // ---------- «Together» in the photo sheet ----------
  const women = () => U.members(), options = () => (women().length > 1 ? [['duo', 'Her and me'], ['girls', 'The two of them'], ['trio', 'All three']] : [['duo', 'The two of us']]);
  const pair = () => { const a = U.card(), b = women().find(c => c.id !== a.id); return { A: a, B: b }; };
  U.groupTab = () => {
    const opt = options(); if (!opt.some(x => x[0] === who)) who = opt[opt.length - 1][0]; const list = GroupPics.of(who); if (!list.some(p => p.id === preset)) preset = list[0].id;
    const cur = me(), needMe = who !== 'girls', { A } = pair();
    return `<label class="f">Who is in it</label><div class="btns">${opt.map(([v, l]) => `<button data-gw="${v}" class="${who === v ? 'pri' : ''}">${l}</button>`).join('')}</div>
      ${women().length > 1 && who !== 'trio' && who !== 'girls' ? `<p class="hint">With <b>${esc(A.name)}</b>: tap another portrait in the chat to change.</p>` : ''}${women().length < 2 ? '<p class="hint">For three, open a room (👥).</p>' : ''}
      ${needMe ? `<div style="display:flex;gap:10px;align-items:center;margin:8px 0">${cur ? `<img ${zoomAttr(cur)} src="${cur.thumb || cur.src}" alt="" style="width:48px;height:72px;border-radius:8px;object-fit:cover">` : ''}<div style="flex:1">${cur ? 'You' : '<b>You are not drawn yet.</b>'}</div><button id="gr-me">${cur ? 'Change' : 'Draw me'}</button></div>` : ''}
      <label class="f">What they do</label><div style="display:flex;gap:8px;align-items:center"><select id="gr-do" style="flex:1;min-width:0"><option value="chat" ${mode === 'chat' ? 'selected' : ''}>💬 As in the chat</option><optgroup label="Ready poses">${list.map(p => `<option value="p:${p.id}" ${mode === 'preset' && preset === p.id ? 'selected' : ''}>${p.name}</option>`).join('')}</optgroup><option value="own" ${mode === 'own' ? 'selected' : ''}>✏️ My words</option></select><button id="gr-pose" title="Take the pose from a picture">📎</button></div>
      ${mode === 'own' ? `<textarea id="gr-scene" rows="3" maxlength="600" placeholder="Who sits where, who holds what, who looks at whom. Use their names; for you say «he»">${esc(scene)}</textarea>` : ''}
      ${mode === 'chat' ? '' : `<label class="f">Where (optional)</label><input id="gr-place" maxlength="160" placeholder="${esc((mode === 'preset' && GroupPics.get(preset).place) || 'a cosy place, warm light')}" value="${esc(place)}">`}
      <label class="f">Clothes, only for this photo (empty: as now)</label>${GroupPics.WHO[who].map(k => { const c = k === 'M' ? ME : pair()[k], now = k === 'M' ? (cur && cur.wear) || GroupPics.ME.wear : wearOf(c); return `<div style="display:flex;gap:8px;align-items:center;margin:4px 0"><span style="width:72px">${k === 'M' ? 'You' : esc(c.name)}</span><input data-once="${esc(c.id)}" maxlength="300" style="flex:1" placeholder="${esc(now.slice(0, 80))}" value="${esc(once[c.id] || '')}"></div>`; }).join('')}
      <p class="hint">Write the whole outfit, in any language; what they wear in the chat does not change. Ordinary pictures are dressed; with 18+ on and ComfyUI the scene and the clothes may be intimate or bare (then Qwen Image Edit draws it, not Klein). A look that was never drawn is drawn first. ${U.st.picProvider === 'comfy' ? 'ComfyUI with FLUX 3 Klein is best for this: about a minute and a half on a 12 GB card.' : U.st.picProvider === 'openrouter' ? 'About $0.02 for each picture.' : ''}</p>`;
  };
  const keep = () => { if ($('gr-place')) place = $('gr-place').value; if ($('gr-scene')) scene = $('gr-scene').value; document.querySelectorAll('[data-once]').forEach(i => { once[i.dataset.once] = i.value.trim(); }); };
  // the «What they do» list changed
  U.groupPick = v => { keep(); if (v.startsWith('p:')) { mode = 'preset'; preset = v.slice(2); } else mode = v; U.photoSheet(); };
  // a tap inside the tab; true when it was ours
  U.groupClick = t => {
    const d = t.dataset; keep();
    if (d.gw) { who = d.gw; U.photoSheet(); return true; } if (d.gm) { mode = d.gm; U.photoSheet(); return true; } if (d.gp) { mode = 'preset'; preset = d.gp; U.photoSheet(); return true; }
    if (t.id === 'gr-me') { meSheet(); return true; } if (t.id === 'gr-pose') { poseFile(); return true; } return false;
  };
  // 📎 the pose from a picture: a vision model (the one that reads shown pictures) turns it into words for «My words»; no face or clothes are taken
  function poseFile() {
    const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.onchange = () => readPose(f.files[0]); f.click();
  }
  async function readPose(file) {
    if (!file) return; const st = U.st, ex = Pictures.explicitOk(st); keep();
    if (!/^image\//.test(file.type)) return say('This file is not a picture.', true);
    if (st.provider === 'openrouter' && !U.getKey()) return say('Add your OpenRouter key in Settings first.', true);
    if (!Core.canSpend(ls, st)) return say('Daily spending limit reached.', true);
    const { A, B } = pair(), keys = GroupPics.WHO[who], sex = U.player().userSex === 'woman' ? 'woman' : 'man';
    say('Reading the pose…');
    try {
      const src = await U.shrink(await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(file); }), Pictures.EYES.side, 0.8);
      const r = await U.llm().complete([{ role: 'system', content: GroupPics.poseAsk(keys.map(k => ({ k, sex: k === 'M' ? sex : 'woman' }))) }, { role: 'user', content: [{ type: 'text', text: 'The picture:' }, { type: 'image_url', image_url: { url: src } }] }],
        { maxTokens: 400, temperature: 0.2, model: st.provider === 'openrouter' ? (st.eyesModel || Pictures.EYES.model) : undefined });
      Core.addSpend(ls, r.cost, 'eyes');
      const e = GroupPics.parsePose(r.text, keys); if (!e) return say('The pose could not be read (or the picture is not allowed). Try another picture' + (st.provider === 'openrouter' ? ' or model in Picture settings.' : '; the model on your PC may not see pictures.'), true);
      if (e.explicit && !ex) return say('That picture is intimate: it needs 18+ on and ComfyUI on your PC.', true);
      const nm = { A: A.name, B: B ? B.name : 'she', M: 'he' };
      mode = 'own'; scene = e.scene.replace(/\{([ABM])\}/g, (_, k) => nm[k]); if (e.place && !place) place = e.place; U.photoSheet(); say('The pose is in «My words»: change what you like, then take the photo.');
    } catch (e) { say(e.message, true); }
  }
  const wearOf = c => PS().wearNow(c) || c.appearance || '';
  U.groupGo = async () => {
    keep(); const st = U.st, why = PS().check(true); if (why) return say(why, true);
    if (st.picProvider === 'kobold') return say('KoboldCpp takes one reference picture only. For two or three use ComfyUI.', true);
    const { A, B } = pair(), keys = GroupPics.WHO[who], cast = { A: A.id, B: B && B.id };
    if (keys.includes('M') && !me()) return meSheet('First draw yourself: press «Draw me».');
    const wear = {}; for (const k of keys) { const t = once[k === 'M' ? 'me' : cast[k]]; if (!t) continue; if (!Core.checkText(t).ok) return say('That text is not allowed.', true); const en = await U.english(t); if (Pictures.hasCyr(en)) return say('The clothes could not be translated to English (the key or the limit of the chat model).', true); wear[k] = en; }
    for (const k of keys) if (k !== 'M') { const c = k === 'A' ? A : B, w = GroupPics.dressedOk(c, wear[k] || wearOf(c), Pictures.explicitOk(st)); if (w) return say(w, true); if (!PS().refOf(c)) return say(c.name + ': make her face first (Faces and looks).', true); }
    const g = { who, mode, cast, wear, preset: mode === 'preset' ? preset : '', scene: '', place: '' };
    if (mode !== 'chat') {
      if (mode === 'own' && !scene.trim()) return say('Say what they do.', true);
      for (const t of [scene, place]) if (t.trim() && !Core.checkText(t).ok) return say('That text is not allowed.', true);
      const en = await U.toEnglish([mode === 'own' ? scene.trim() : '', place.trim()]); if (en.some(Pictures.hasCyr)) return say('The words could not be translated to English (the key or the limit of the chat model).', true); g.scene = en[0]; g.place = en[1];
      const d = build(g); if (!d.ok) return say(d.why, true);
    } else if (st.provider === 'openrouter' && (!U.getKey() || !Core.canSpend(ls, st))) return say('The chat model is needed to read the scene: no key, or the daily limit is reached.', true);
    const m = U.placeholder(A, { kind: 'photo', aspect: g.preset ? GroupPics.get(g.preset).aspect : '3:2', pair: keys.includes('M'), ex: Pictures.explicitOk(st), group: g, step: 'Starting…' });
    U.closeSheet(); U.runPending(m);
  };
  const cardBy = id => U.cards().find(c => c.id === id);
  function build(g) {
    const A = cardBy(g.cast.A), B = cardBy(g.cast.B); if (!A || (g.who !== 'duo' && !B)) return { ok: false, why: 'One of them is no longer in the list.' };
    const cur = me(), st = U.st, o = g.wear || {}, M = { userSex: cur.sex || st.userSex, userLooks: cur.looks || st.userLooks, userWear: o.M || (cur && cur.wear) || st.userWear, set: !!o.M };
    return GroupPics.groupDraft({ explicit: Pictures.explicitOk(st), preset: g.preset, who: g.who, scene: g.scene, place: g.place, A: { c: A, wear: o.A || wearOf(A), set: !!o.A }, B: B && { c: B, wear: o.B || wearOf(B), set: !!o.B }, M });
  }
  // him in other clothes for one picture: drawn once from the avatar in use and kept, the avatar itself stays
  async function meIn(cur, wear, job, step) {
    if (!wear) return cur.src; const st = U.st, d = GroupPics.meDraft({ userSex: cur.sex || st.userSex, userLooks: cur.looks || st.userLooks, userWear: wear }, true); if (!d.ok) throw new Error(d.why);
    const base = cur.base || cur.id, had = mine().find(p => p.wear === d.wear && (p.base || p.id) === base); if (had) return had.src;
    if (!st.meId) { st.meId = cur.id; U.saveSettings(); } step('Dressing you first…'); const r = await PS().draw(d.prompt, [cur.src]); if (job.cancelled) return '';
    const src = await U.shrink(r.src, 1248, 0.92); await PS().add({ id: PS().uid(), card: 'me', kind: 'me', base, src, sex: cur.sex || st.userSex, looks: cur.looks || st.userLooks, thumb: await U.shrink(src, 300, 0.8), wear: d.wear, t: Date.now() }); return src;
  }
  // an intimate picture: the references are only faces (head and shoulders), or the model copies their pose and clothes
  const portrait = src => new Promise(ok => { const im = new Image(); im.onload = () => { try { const w = im.width, h = im.height, sz = Math.round(Math.min(w * 0.55, h * 0.27)), cv = document.createElement('canvas'); cv.width = cv.height = 512; cv.getContext('2d').drawImage(im, Math.round((w - sz) / 2), Math.round(h * 0.01), sz, sz, 0, 0, 512, 512); ok(cv.toDataURL('image/jpeg', 0.9)); } catch (e) { ok(src); } }; im.onerror = () => ok(src); im.src = src; });
  // the faces side by side on one sheet (512 px each), left to right in the order given
  const faceSheet = async srcs => { const ims = await Promise.all(srcs.map(x => new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = x; }))), cv = document.createElement('canvas'); cv.width = 512 * ims.length; cv.height = 512; const g = cv.getContext('2d'); ims.forEach((im, i) => { if (im) g.drawImage(im, i * 512, 0, 512, 512); }); return cv.toDataURL('image/jpeg', 0.9); };
  // called from inside the picture queue: the scene (one call for «as in the chat»), then a dressed reference of everybody → { refs } and fills p.prompt, p.caption, p.aspect
  U.groupReady = async (p, job, step) => {
    const g = p.group, st = U.st, keys = GroupPics.WHO[g.who];
    if (g.mode === 'chat' && !g.scene) {
      step('Reading the scene…'); const names = keys.map(k => (k === 'M' ? 'he (the man)' : cardBy(g.cast[k]).name)), q = await U.llm().complete(GroupPics.sceneAsk(names, U.photoLines(), Core.REPLY_LANG[st.replyLang] || '', Pictures.explicitOk(st)), { maxTokens: 420, temperature: 0.6 });
      Core.addSpend(ls, q.cost, 'picture'); const r = GroupPics.parseScene(q.text, Pictures.explicitOk(st)); if (!r) throw new Error('The scene could not be read from the chat. Pick a pose instead.'); g.scene = r.scene; g.place = r.place; p.caption = r.caption;
    }
    const d = build(g); if (!d.ok) throw new Error(d.why); p.prompt = d.prompt; p.aspect = d.aspect; p.nude = d.nude; p.male = d.male; p.solo = d.solo;  if (!p.caption) p.caption = d.title.replace(/^\S+\s/, '') || g.scene.slice(0, 120);
    const refs = [];
    for (const k of keys) {
      if (job.cancelled) return null; if (k === 'M') { const x = me(); if (!x) throw new Error('Draw yourself first: 📷 → Together → Draw me.'); refs.push(d.nude ? x.src : await meIn(x, (g.wear || {}).M, job, step)); if (job.cancelled) return null; continue; }
      const c = cardBy(g.cast[k]), w = (g.wear || {})[k] || wearOf(c), key = Pictures.outfitKey(PS().faceKey(c), w), had = d.nude ? { src: PS().refOf(c) } : Pictures.newestLook(PS().all(c), key); if (had) { refs.push(had.src); continue; }
      step(`Dressing ${c.name} first…`); const o = Pictures.outfitDraft(c, w, {}); if (!o.ok) throw new Error(o.why);
      const r = await PS().draw(o.prompt, [PS().refOf(c)]); if (job.cancelled) return null;
      const look = { id: PS().uid(), card: c.id, kind: 'look', pv: Pictures.POSE_V, src: r.src, key, wear: w, t: Date.now() }; await PS().add(look); if (U.onLook) U.onLook(look); refs.push(r.src);
    }
    if (!d.nude) return { refs };
    const faces = await Promise.all(refs.map(portrait));
    // 0.26.19: a naked trio side by side: image 1 is the neutral pose picture, image 2 one sheet of their three faces, left to right as the mannequins stand
    if (d.pose && typeof POSES !== 'undefined' && POSES[d.pose] && d.sheet) { const by = {}; keys.forEach((k, i) => { by[k] = faces[i]; }); p.posed = true; return { refs: [POSES[d.pose], await faceSheet(d.sheet.map(k => by[k]))] }; }
    return { refs: faces };
  };
  U.groupAgain = p => { const A = cardBy(p.group.cast.A) || U.card(), m = U.placeholder(A, { kind: 'photo', aspect: p.aspect, pair: p.pair, ex: false, group: Object.assign({}, p.group), caption: p.caption, step: 'Drawing it again…' }); U.renderAll(); return U.runPending(m); };
  U.groupEdit = p => { who = p.group.who; mode = 'own'; const pr = p.group.preset && GroupPics.get(p.group.preset), A = cardBy(p.group.cast.A), B = cardBy(p.group.cast.B); scene = p.group.scene || (pr ? pr.text.replace(/\{A\}/g, A ? A.name : 'she').replace(/\{B\}/g, B ? B.name : 'she').replace(/\{M\}/g, 'he') : ''); place = p.group.place || ''; const w = p.group.wear || {}; once = { me: w.M || '', [p.group.cast.A]: w.A || '', [p.group.cast.B]: w.B || '' }; U.photoSheet('group'); };
  U.meSheet = () => meSheet();
  // clothes for one picture of her alone: { wear } in English, '' when empty, or { why }
  U.onceWear = async (c, t) => {
    t = String(t || '').trim(); if (!t) return { wear: '' }; if (!Core.checkText(t).ok) return { why: 'That text is not allowed.' };
    const en = await U.english(t); if (Pictures.hasCyr(en)) return { why: 'The clothes could not be translated to English (the key or the limit of the chat model).' };
    return GroupPics.dressedOk(c, en) ? { why: 'This field takes an ordinary outfit. Everything else is in the 👗 Wardrobe.' } : { wear: en };
  };
})();
