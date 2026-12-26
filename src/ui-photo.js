/* Genie pictures II: photo of the moment (📷), her own selfies, showing her a picture (📎). Pictures live in `genie-pictures` (kind photo | selfie | shown). */
(function () {
  'use strict';
  const U = window.GenieUI, { $, esc, ls } = U, PS = () => U.pics;
  const say = (t, bad) => U.say(t, bad);
  const keys = () => ({ key: U.getKey() });
  const strip = t => String(t || '').replace(/\s*\[(?:wear|selfie):[^\]]*\]?/gi, '').replace(/\s+/g, ' ').trim();
  const lines = () => U.msgs.filter(m => !m.pic || m.role === 'user').slice(-6).map(m => `${m.role === 'user' ? 'Him' : U.nameOf(m)}: ${strip(Core.textOf(m)).slice(-600)}`).join('\n');

  // pictures inside chat messages
  // under a finished picture: one-tap variations (the same scene closer / from another side / again / in his own words)
  const chips = (m, p) => p.group && !m.pending ? `<div class="btns" style="margin:4px 0 0;gap:4px"><button data-pv="gedit" data-id="${m.id}">✏️ Words</button><button data-pv="gagain" data-id="${m.id}">🔄 Again</button>${p.engine ? `<span class="hint" style="align-self:center">${p.engine}</span>` : ''}</div>` : p.prompt && !m.pending ? `<div class="btns" style="margin:4px 0 0;gap:4px">${p.kind === 'selfie' && p.caption ? `<button data-pv="closer" data-id="${m.id}">🔍 Closer</button><button data-pv="angle" data-id="${m.id}">🎥 Angle</button>` : ''}<button data-pv="words" data-id="${m.id}">✏️ Words</button><button data-pv="again" data-id="${m.id}">🔄 Again</button></div>` : '';
  U.picHTML = m => { if (m.series && m.series.length) return serHTML(m); const p = PS() && PS().get(m.pic); return p ? `<img class="pimg" data-zoom="${p.id}" src="${p.thumb || p.src}" alt="">${chips(m, p)}` : '<div class="hint">(the picture is not on this device)</div>'; };
  const ANGLES = [['from behind', 'From behind'], ['from above, high angle', 'From above'], ['from below, low angle', 'From below'], ['side view', 'From the side'], ['over her shoulder', 'Over the shoulder'], ['first-person view through his eyes', 'His eyes (POV)'], ['mirror photo', 'In a mirror'], ['full-body shot', 'Full body'], ['waist-up shot', 'Waist up']];
  const cardOf = p => (p && U.cards().find(c => c.id === p.card)) || U.card();   // a picture stays hers, whoever is on screen now
  function variant(m, how, extra) {
    const p = PS().get(m.pic); if (!p) return;
    const desc0 = String(p.caption || '');
    if (how === 'again') return redo(cardOf(p), { kind: p.kind, aspect: p.aspect, pair: p.pair, once: p.once, prompt: p.prompt, caption: p.caption, nude: p.nude, male: p.male, solo: p.solo, step: 'Drawing it again…' });
    if (how === 'closer') return U.onShow('close-up of ' + desc0.replace(/^(?:close-?up of )/i, ''), false, cardOf(p), p.once);
    if (how === 'angle') return U.onShow(desc0 + ', ' + extra, false, cardOf(p), p.once);
    if (how === 'words') return U.onShow(extra, false, cardOf(p));
  }
  function redo(c, o) { const m = placeholder(c, Object.assign({ ex: Pictures.explicitOk(U.st) }, o)); U.renderAll(); return runPending(m); }
  function wordsSheet(m, p) {
    U.sheet(`<div class="btns"><button id="x">← Back</button></div><h3>Say it in your own words</h3>
      <p class="hint">What should the picture show, and how: the pose, the place, the angle, how close. Any language.</p>
      <textarea id="pw-t" style="min-height:90px">${esc(p.caption || '')}</textarea>
      ${onceField('pw-w', cardOf(p), p.once)}
      <div class="btns"><button class="pri" id="pw-go">Draw</button></div><div class="msgline" id="say"></div>`);
    $('x').onclick = U.closeSheet;
    $('pw-go').onclick = async () => { const t = $('pw-t').value.trim(); if (!t) return; if (!Core.checkText(t).ok) return say('That text is not allowed.', true); const w = await U.onceWear(cardOf(p), $('pw-w').value); if (w.why) return say(w.why, true); U.closeSheet(); U.onShow(t, true, cardOf(p), w.wear); };
  }
  const onceField = (id, c, v) => `<label class="f">Clothes, only for this photo (empty: as now)</label><input id="${id}" maxlength="300" placeholder="${esc((PS().wearNow(c) || c.appearance || '').slice(0, 80))}" value="${esc(v || '')}">`;
  function angleSheet(m) {
    U.sheet(`<div class="btns"><button id="x">← Back</button></div><h3>Another angle</h3><p class="hint">The same scene, seen differently.</p>
      <div class="btns" style="flex-wrap:wrap">${ANGLES.map((a, i) => `<button data-an="${i}">${a[1]}</button>`).join('')}</div>`);
    $('x').onclick = U.closeSheet;
    document.querySelectorAll('[data-an]').forEach(b => b.onclick = () => { U.closeSheet(); variant(m, 'angle', ANGLES[+b.dataset.an][0]); });
  }
  document.addEventListener('click', e => {
    const v = e.target.closest && e.target.closest('[data-pv]');
    if (v) { const m = U.msgs.find(x => x.id === v.dataset.id), p = m && PS().get(m.pic); if (!p) return;
      if (v.dataset.pv === 'gagain') return U.groupAgain(p); if (v.dataset.pv === 'gedit') return U.groupEdit(p);
      if (v.dataset.pv === 'words') return wordsSheet(m, p); if (v.dataset.pv === 'angle') return angleSheet(m); return variant(m, v.dataset.pv); }
    const z = e.target.closest && e.target.closest('[data-zoom]'); if (!z) return;
    const p = PS().get(z.dataset.zoom); if (p) U.zoom(p.src, p.id);
  });

  async function shrink(src, side, q) {   // (exported below as U.shrink)   // keeps the stored / sent picture small
    return new Promise(ok => { const im = new Image(); im.onload = () => { const k = Math.min(1, side / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); ok(cv.toDataURL('image/jpeg', q)); }; im.onerror = () => ok(src); im.src = src; });
  }
  const llm = () => Core.makeLLM(U.st, { key: U.getKey(), token: U.ls.getItem('genie.localtoken') || '' });
  U.shrink = shrink; U.llm = llm;

  // ---------- 📷 photo of the moment ----------
  let aspect = '2:3', pair = false, shot = 'moment', frames = 4, about = '', side = '', onceNow = '';
  const SIDES = [['', 'Any'], ['from the side', 'Side'], ['from behind', 'Behind'], ['from above', 'Above'], ['from below', 'Below']];
  function photoSheet(msg) {
    if (msg === 'group') { shot = 'group'; msg = ''; }
    const st = U.st, gal = PS().all().filter(p => p.kind === 'photo' || p.kind === 'selfie').slice().reverse();
    const cost = st.picProvider === 'openrouter' ? 'About $0.02 for the picture' : st.picProvider === 'off' || !st.picProvider ? 'Pictures are off: pick a provider in Picture settings' : 'Free, on your PC';
    U.sheet(`<div class="btns"><button id="x">← Back</button></div><h3>Photo</h3>
      <div class="btns">${[['moment', '📷 The moment'], ['close', '🔍 Close-up'], ['series', '🎞 Series'], ['group', '👥 Together']].map(([v, l]) => `<button data-shot="${v}" class="${shot === v ? 'pri' : ''}">${l}</button>`).join('')}</div>
      <p class="hint">${U.isRoom() && shot !== 'group' ? `<b>${esc(U.card().name)}</b> is in it (tap another portrait in the chat to change). ` : ''}${shot === 'close' ? 'One thing, filling the frame.' : shot === 'series' ? 'Several shots one after another, in one viewer with ▶.' : shot === 'group' ? 'Two or three of you in one picture.' : 'She is drawn in what she wears now, in the mood of your last lines.'}</p>
      ${shot === 'group' ? U.groupTab() : ''}${shot === 'moment' || shot === 'group' ? '' : `<label class="f">${shot === 'close' ? 'What to show' : 'What happens'}</label><input id="ph-about" maxlength="300" placeholder="${shot === 'close' ? 'For example: her cat ears' : 'For example: she pours a drink and slides it over. Empty: what the last lines say'}" value="${esc(about)}">`}
      ${shot === 'close' ? `<label class="f">Seen from</label><div class="btns">${SIDES.map(([v, l]) => `<button data-sd="${v}" class="${side === v ? 'pri' : ''}">${l}</button>`).join('')}</div>` : shot === 'series' ? `<label class="f">How many shots</label><div class="btns">${[3, 4, 5, 6].map(n => `<button data-fr="${n}" class="${frames === n ? 'pri' : ''}">${n}</button>`).join('')}</div>` : ''}
      ${shot === 'moment' ? `<label class="f">Size</label><div class="btns">${[['1:1', 'Square'], ['2:3', 'Tall'], ['3:2', 'Wide']].map(([v, l]) => `<button data-as="${v}" class="${aspect === v ? 'pri' : ''}">${l}</button>`).join('')}</div>
      <label class="f">Who is in it</label><div class="btns"><button data-pr="0" class="${pair ? '' : 'pri'}">Solo</button><button data-pr="1" class="${pair ? 'pri' : ''}">The two of us</button></div>
      ${pair ? `<p class="hint">Your look comes from ${U.momentPlayer() === st ? 'Picture settings' : 'Your avatar'}.</p>` : ''}` : ''}
      ${shot === 'moment' || shot === 'close' ? onceField('ph-once', U.card(), onceNow) : ''}
      ${shot === 'group' ? '' : `<p class="hint">Now: <b>${esc(PS().wearNow() || U.card().appearance || '—')}</b>. Change it in the 👗 Wardrobe.${Pictures.explicitOk(st) ? ' 18+ is on: if she is undressed, the picture can be explicit.' : ''}</p>`}
      <p class="hint">${cost}${shot === 'group' ? '' : pair || st.provider === 'openrouter' ? '; the idea for the pose is one short chat call' : ''}.</p>
      <div class="msgline" id="say">${esc(msg || '')}</div>
      <div class="btns"><button class="pri" id="ph-go">${shot === 'series' ? 'Take ' + frames + ' photos' : 'Take the photo'}</button><button id="ph-cancel" hidden>Cancel</button></div>
      <h3>Gallery (${gal.length})</h3><div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px">${gal.map(p => `<div><img src="${p.thumb || p.src}" data-zoom="${p.id}" alt="" style="width:100%;border-radius:8px;cursor:pointer"><button data-rm="${p.id}" style="width:100%;padding:2px">🗑</button></div>`).join('')}</div>`);
    $('x').onclick = U.closeSheet;
    const box = $('sheetbox');
    box.onclick = async e => { const t = e.target.closest('button'); if (!t) return; const d = t.dataset; if ($('ph-about')) about = $('ph-about').value; if ($('ph-once')) onceNow = $('ph-once').value; if (shot === 'group' && U.groupClick(t)) return;
      if (d.shot) { shot = d.shot; return photoSheet(); } if (d.sd !== undefined) { side = d.sd; return photoSheet(); } if (d.fr) { frames = +d.fr; return photoSheet(); }
      if (d.as) { aspect = d.as; photoSheet(); } if (d.pr) { pair = d.pr === '1'; photoSheet(); }
      if (d.rm) { await PS().remove(d.rm); photoSheet(); } };
    box.onchange = e => { if (e.target.id === 'gr-do') U.groupPick(e.target.value); };
    $('ph-go').onclick = shot === 'group' ? U.groupGo : shot === 'moment' ? take : shoot;
  }
  // a close-up or a series asked for with the buttons: the same two roads the chat takes, without guessing from his words
  async function shoot() {
    about = $('ph-about').value.trim(); const st = U.st, c = U.card(), why = PS().check(true) || (PS().refOf(c) ? '' : 'Make her face first (Faces and looks).'); if (why) return say(why, true);
    if (about && !Core.checkText(about).ok) return say('That text is not allowed.', true);
    if (shot === 'close') {
      if (!about) return say('Say what to show.', true);
      const w = await U.onceWear(c, $('ph-once').value); if (w.why) return say(w.why, true); onceNow = $('ph-once').value;
      const t = about, en = (await U.toEnglish([t]))[0], desc = 'close-up of ' + en.replace(/^(?:an? )?(?:extreme )?close-?up (?:of )?/i, '') + (side ? ', ' + side : '');
      if (!Pictures.showDraft(c, desc, w.wear || PS().wearNow(c) || c.appearance, Pictures.explicitOk(st)).ok) return say('That needs 18+ on and a picture model on your PC, or it is not allowed.', true);
      U.closeSheet(); return U.onShow(desc, true, c, w.wear);
    }
    if (st.provider === 'openrouter' && !U.getKey()) return say('Add your OpenRouter key in Settings first.', true);
    const last = U.msgs.slice().reverse().find(m => m.role === 'assistant' && !m.pending && Core.textOf(m)), reply = last ? strip(Core.textOf(last)) : '';
    if (!about && !reply) return say('Say what happens in the series.', true);
    U.closeSheet(); U.note('Planning the series…'); const ok = await U.checkSeries(about || 'Show me this step by step', about ? '' : reply, c, frames); U.note(ok ? '' : 'The series could not be planned. Say it in other words.', !ok);
  }
  // A picture is a chat message that holds its place while it is drawn: m.pending = { kind, card, aspect, pair, ex, prompt, caption, comfyId, error }.
  // It is saved with the chat, so closing the menu, locking the phone or reloading does not lose it: ComfyUI keeps drawing and the
  // page picks the result up by its id; anything else can be retried with one tap.
  const live = new Map();   // message id -> job, for pictures this page is working on right now
  const RATIO = { '1:1': '1/1', '2:3': '2/3', '3:2': '3/2' };
  U.pendHTML = m => {
    const p = m.pending;
    if (p.kind === 'series' && !p.error) return serHTML(m, true);
    const box = 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;text-align:center;border:1px dashed #6d5a8a;border-radius:10px;padding:12px;margin-bottom:4px;';
    if (p.error) return `<div style="${box}min-height:90px">📷 ${esc(p.error)}<div class="btns"><button data-a="pretry" data-id="${m.id}">↻ Try again</button><button data-a="pdel" data-id="${m.id}">🗑</button></div></div>`;
    return `<div style="${box}aspect-ratio:${RATIO[p.aspect] || '2/3'};max-height:340px"><div>📷 ${esc(p.step || 'Drawing…')}</div><div class="hint">You can leave: it keeps going${st().picProvider === 'comfy' ? ' on your PC' : ''}.</div><div class="btns"><button data-a="pcancel" data-id="${m.id}">Cancel</button></div></div>`;
  };
  const st = () => U.st;
  function persist(m) {   // the chat of the card the picture belongs to may not be the one on screen any more
    if (!m.pending || U.chatId() === (m.pending.chat || m.pending.card)) { U.saveChat(); U.renderLog(); return; }
    try { const k = 'genie.chat.' + (m.pending.chat || m.pending.card), a = JSON.parse(ls.getItem(k) || '[]'), i = a.findIndex(x => x.id === m.id); if (i >= 0) { a[i] = m; ls.setItem(k, JSON.stringify(a)); } } catch (e) {}
  }
  function dropPending(m) { (m.series || []).forEach(id => PS().remove(id)); const i = U.msgs.findIndex(x => x.id === m.id); if (i >= 0) { U.msgs.splice(i, 1); U.saveChat(); U.renderLog(); } }
  async function runPending(m) {
    const p = m.pending, c = U.cards().find(x => x.id === p.card) || U.card(), s = U.st; delete p.error;
    if (p.kind === 'series') return runSeries(m, c);
    if (PS().busy()) { p.step = 'Waiting in the queue (🖼 at the top right)…'; persist(m); }
    await PS().run(async job => {
      live.set(m.id, job);
      try {
        let r;
        if (p.resume && p.comfyId && s.picProvider === 'comfy') { p.step = 'Waiting for your PC…'; persist(m); r = await Pictures.comfyResult(s.comfyUrl, p.comfyId); }
        else {
          const why = PS().check(true); if (why) throw new Error(why);
          let refs = null; if (p.group) { const g = await U.groupReady(p, job, t => { p.step = t; persist(m); }); if (!g || job.cancelled) return; refs = g.refs; }
          const ref = PS().refOf(c); if (!ref) throw new Error('Make her face first (Faces and looks).');
          const defaultPair = !p.group && p.pair && U.momentPlayer().standard;
          if (defaultPair) refs = [ref, PLAYER_REF];
          if (!p.prompt) {   // a photo of the moment: one short call for the pose, then the draft
            p.step = 'Thinking of the pose…'; persist(m);
            let ask = { pose: '', setting: '', caption: '' };
            try { const q = await llm().complete(Pictures.photoAsk(c, lines(), { pair: p.pair, explicit: p.ex, lang: Core.REPLY_LANG[s.replyLang] || '', when: new Date().toString().slice(0, 21) }), { maxTokens: 420, temperature: 0.7 });
              Core.addSpend(ls, q.cost, 'picture'); ask = Pictures.parsePhoto(q.text, p.ex) || ask; } catch (e) { /* defaults */ }
            const d = Pictures.photoDraft(c, { aspect: p.aspect, pair: p.pair, explicit: p.ex, pose: ask.pose, setting: ask.setting, wear: p.once || PS().wearNow(c) || c.appearance, hour: new Date().getHours(), userSex: U.momentPlayer().userSex, userLooks: U.momentPlayer().userLooks });
            if (!d.ok) throw new Error(d.why);
            if (defaultPair) d.prompt += ' Image 1 identifies the woman. Image 2 identifies the man. Keep his shaved head, face and athletic build.';
            Object.assign(p, { prompt: d.prompt, caption: ask.caption, nude: d.nude, male: d.male, solo: d.solo });
          }
          if (job.cancelled) return;
          p.split = !!(p.posed && p.nude && U.st.poseSplit === 'yes');   // 0.28.1
          p.step = 'Drawing… this can take a while.'; persist(m);
          r = await PS().draw(p.prompt, refs || [ref], undefined, { nude: p.nude, male: p.male, solo: p.solo, aspect: p.aspect, group: !!p.group, posed: !!p.posed, split: !!p.split, pairMix: !!(p.posed && p.nude && U.st.poseSplit === 'pair'), onQueued: id => { p.comfyId = id; persist(m); } });
        }
        if (job.cancelled) return;
        if (p.group && p.nude && p.solo && (!p.posed || p.split) && !(p.resume && p.comfyId)) {   // 0.26.13: three adults, 18+: each one's anatomy on its own, the rest of the picture untouched
          p.step = 'Fixing the anatomy of each one…'; persist(m);
          try { const fx = await PS().anatomy(r.src, { women: true, man: !!p.male, onQueued: id => { p.comfyId = id; persist(m); } }); if (job.cancelled) return; if (fx && fx.src) r = Object.assign({}, r, { src: fx.src, fixed: true }); } catch (e) { if (job.cancelled) return; /* it stays as it was drawn */ }
          if (p.split && !r.fixed) p.caption = (p.caption || '') + ' (the second step did not run)';   // else a picture without it looks like a bad result
        }
        const pic = { id: PS().uid(), card: p.card, kind: p.kind, src: await shrink(r.src, 1280, 0.9), caption: p.caption, prompt: p.prompt, nude: p.nude, male: p.male, solo: p.solo, aspect: p.aspect, pair: p.pair, group: p.group, engine: r.engine, once: p.once, t: Date.now() };
        pic.thumb = await shrink(pic.src, 360, 0.8); await PS().add(pic);
        m.pic = pic.id; m.versions[m.v] = '📷 ' + (p.kind === 'selfie' && p.caption ? await U.trOne(p.caption) : p.caption || (p.kind === 'selfie' ? 'A selfie.' : 'A photo of the moment.')); delete m.pending; persist(m);
      } catch (e) { if (!job.cancelled) { p.error = (e.message || String(e)) + ' '; p.step = ''; persist(m); } }
      finally { live.delete(m.id); }
    }, (p.kind === 'selfie' ? 'Selfie: ' : 'Photo: ') + String(p.caption || p.aspect || '').slice(0, 30), { key: m.id, onRemove: () => dropPending(m) });
  }
  U.pendAction = async (a, id) => {
    const m = U.msgs.find(x => x.id === id); if (!m || !m.pending) return;
    if (a === 'pretry') { m.pending.error = ''; delete m.pending.error; m.pending.resume = false; persist(m); return runPending(m); }
    if (await PS().dequeue(id)) return;   // in the queue or being drawn: removed (the placeholder goes with it)
    const job = live.get(id); if (job) { job.cancelled = true; if (job.comfyId || m.pending.comfyId) try { await Pictures.comfyCancel(U.st.comfyUrl, job.comfyId || m.pending.comfyId); } catch (e) {} }
    dropPending(m);
  };
  // after a reload / the phone woke the page: pictures that were being drawn
  U.resumePending = () => {
    for (const m of U.msgs) if (m.pending && !live.has(m.id) && !m.pending.error) {
      if (m.pending.comfyId && U.st.picProvider === 'comfy') { m.pending.resume = true; runPending(m); }
      else { m.pending.error = 'This picture was interrupted (the page closed or the phone slept).'; m.pending.step = ''; persist(m); }
    }
  };
  function placeholder(c, o) { const m = Core.newMsg('assistant', '📷'); m.pending = Object.assign({ card: c.id, chat: U.chatId() }, o); if (U.isRoom()) m.who = c.id; U.addMsg(m); return m; }

  Object.assign(U, { placeholder, runPending, photoSheet, photoLines: lines });
  async function take() {
    const c = U.card(), st = U.st;
    const why = PS().check(true); if (why) return say(why, true);
    if (st.provider === 'openrouter' && !Core.canSpend(ls, st)) return say('Daily spending limit reached.', true);
    if (!PS().refOf(c)) return say('Make her face first (Faces and looks).', true);
    const w = await U.onceWear(c, $('ph-once').value); if (w.why) return say(w.why, true); onceNow = $('ph-once').value;
    const m = placeholder(c, { kind: 'photo', aspect, pair, once: w.wear, ex: Pictures.explicitOk(st), step: 'Starting…' });
    U.closeSheet(); runPending(m);
  }

  // ---------- her own selfie ----------
  U.onSelfie = async (scene, who) => {
    const st = U.st, c = who || U.card();
    if (!Pictures.selfieAllowed(ls, st) || PS().check(true) || !PS().refOf(c)) return;
    scene = (await U.toEnglish([scene]))[0];
    const d = Pictures.selfieDraft(c, scene, PS().wearNow(c) || c.appearance, Pictures.explicitOk(st)); if (!d.ok) return;
    Pictures.selfieNote(ls);
    const m = placeholder(c, { kind: 'selfie', aspect: '2:3', prompt: d.prompt, caption: scene, nude: d.nude, male: d.male, solo: d.solo, step: c.name + ' is taking a selfie…' });
    U.renderAll(); await runPending(m);
  };

  // ---------- «show me»: close-up of the place, or the pose that shows it best ----------
  U.onShow = async (desc, manual, who, once) => {
    const st = U.st, c = who || U.card();
    if ((!manual && (st.showPics || 'auto') === 'off') || !PS().refOf(c) || PS().check(true)) return;
    if (st.provider === 'openrouter' && !Core.canSpend(ls, st)) return;
    desc = (await U.toEnglish([desc]))[0];
    const d = Pictures.showDraft(c, desc, once || PS().wearNow(c) || c.appearance, Pictures.explicitOk(st)); if (!d.ok) return;
    const m = placeholder(c, { kind: 'selfie', once, aspect: /close-?up|closer|macro|zoom/i.test(desc) ? '1:1' : '2:3', prompt: d.prompt, caption: desc, nude: d.nude, male: false, solo: true, step: c.name + ' is showing it…' });
    U.renderAll(); await runPending(m);
  };
  // she showed it in prose but forgot the tag: one short call reads out what was shown
  U.checkShow = async (userText, reply, who) => {
    who = who || U.card();
    const st = U.st; if ((st.showPics || 'auto') === 'off' || (st.provider === 'openrouter' && !Core.canSpend(ls, st))) return;
    try {
      const q = await U.llm().complete(Pictures.showAsk(userText, reply, Pictures.explicitOk(st)), { maxTokens: 160, temperature: 0 });
      Core.addSpend(ls, q.cost, 'other'); const desc = Pictures.parseShow(q.text); if (desc) U.onShow(desc, false, who);
    } catch (e) { /* quiet: only a safety net */ }
  };


  // ---------- a series of shots: one framed viewer with ‹ › and ▶ (like a short GIF) ----------
  const serIdx = new Map(), frBusy = new Map(); let serTimer = null;
  const serFrames = m => (m.series || []).map(id => PS().get(id)).filter(Boolean);
  function serHTML(m, pend) {
    const fr = serFrames(m), p = m.pending, n = pend ? p.frames.length : fr.length, i = Math.min(serIdx.get(m.id) || 0, Math.max(0, fr.length - 1)), f = fr[i];
    const box = 'width:100%;aspect-ratio:2/3;max-height:420px;object-fit:contain;background:#00000033;border-radius:10px;display:flex;align-items:center;justify-content:center;text-align:center;';
    const view = f ? `<img class="pimg" data-zoom="${f.id}" src="${f.src}" alt="" style="${box}">` : `<div style="${box}"><div>📷 ${esc((p && p.step) || (m.pending ? 'Drawing…' : '(the pictures are not on this device)'))}</div></div>`;
    const bar = fr.length ? `<div class="btns" style="margin:4px 0 0;gap:4px;align-items:center"><button data-sv="prev">‹</button><button data-sv="play">${serTimer && serIdx.get('play') === m.id ? '⏸' : '▶'}</button><button data-sv="next">›</button><span class="sw" data-sc>${i + 1}/${n}</span>${!pend && f.prompt ? '<button data-sv="redo">🔄</button><button data-sv="edit">✏️</button>' : ''}</div>${frBusy.has(m.id) ? `<div class="hint" data-sbusy>🔄 In the queue / redrawing: shot ${[...frBusy.get(m.id)].sort((a, b) => a - b).map(x => x + 1).join(', ')}</div>` : ''}` : '';
    const st2 = pend ? `<div class="hint">📷 ${esc(p.step || 'Drawing…')} (${fr.length}/${n} ready)</div><div class="btns"><button data-a="pcancel" data-id="${m.id}">Cancel</button></div>` : '';
    return `<div data-sid="${m.id}">${view}${bar}${st2}</div>`;
  }
  function serGo(box, m, d) {
    const fr = serFrames(m); if (!fr.length) return;
    const i = (((serIdx.get(m.id) || 0) + d) % fr.length + fr.length) % fr.length; serIdx.set(m.id, i);
    const im = box.querySelector('img.pimg'); if (im) { im.src = fr[i].src; im.dataset.zoom = fr[i].id; }
    const sc = box.querySelector('[data-sc]'); if (sc) sc.textContent = (i + 1) + '/' + (m.pending ? m.pending.frames.length : fr.length);
  }
  function serStop() { if (serTimer) clearInterval(serTimer); serTimer = null; serIdx.delete('play'); document.querySelectorAll('[data-sv="play"]').forEach(b => b.textContent = '▶'); }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-sv]'); if (!b) return;
    const box = b.closest('[data-sid]'), m = box && U.msgs.find(x => x.id === box.dataset.sid); if (!m) return;
    if (b.dataset.sv === 'redo' || b.dataset.sv === 'edit') {
      serStop(); const i = serIdx.get(m.id) || 0, f = serFrames(m)[i]; if (!f || (frBusy.get(m.id) || new Set()).has(i)) return;
      if (b.dataset.sv === 'redo') return redrawFrame(m, i, { prompt: f.prompt, nude: f.nude, desc: f.caption, wear: f.wear });
      return frameWords(m, i, f);
    }
    if (b.dataset.sv === 'play') {
      if (serTimer && serIdx.get('play') === m.id) return serStop();
      serStop(); serIdx.set('play', m.id); b.textContent = '⏸';
      serTimer = setInterval(() => { const bx = document.querySelector(`[data-sid="${m.id}"]`); if (!bx) return serStop(); serGo(bx, m, 1); }, 1000);
    } else { serStop(); serGo(box, m, b.dataset.sv === 'next' ? 1 : -1); }
  });
  function frameWords(m, i, f) {
    U.sheet(`<div class="btns"><button id="x">← Back</button></div><h3>Shot ${i + 1}: say it in your own words</h3>
      <p class="hint">What this shot should show: the pose, the hands, the angle, how close. Any language. Her outfit stays as in this shot.</p>
      <textarea id="fw-t" style="min-height:90px">${esc(f.caption || '')}</textarea>
      <div class="btns"><button class="pri" id="fw-go">Redraw this shot</button></div><div class="msgline" id="say"></div>`);
    $('x').onclick = U.closeSheet;
    $('fw-go').onclick = async () => {
      const t = $('fw-t').value.trim(); if (!t) return; if (!Core.checkText(t).ok) return say('That text is not allowed.', true);
      const en = (await U.toEnglish([t]))[0], d = Pictures.seriesDraft(cardOf(f), { desc: en, wear: f.wear }, '', Pictures.explicitOk(U.st));
      if (!d.ok) return say('That is not allowed here (18+ and a picture model on your PC are needed for explicit shots).', true);
      U.closeSheet(); redrawFrame(m, i, { prompt: d.prompt, nude: d.nude, desc: en, wear: f.wear });
    };
  }
  // one shot of a finished series drawn again (same prompt, or new words): it takes the same place in the viewer
  async function redrawFrame(m, i, fr) {
    const c = cardOf(serFrames(m)[i]), done = () => { const b = frBusy.get(m.id); if (b) { b.delete(i); if (!b.size) frBusy.delete(m.id); } U.renderLog(); };
    if (!frBusy.has(m.id)) frBusy.set(m.id, new Set()); frBusy.get(m.id).add(i); U.renderLog();
    await PS().run(async job => {
      try {
        const why = PS().check(true); if (why) throw new Error(why);
        const ref = PS().refOf(c); if (!ref) throw new Error('Make her face first (Faces and looks).');
        const r = await PS().draw(fr.prompt, [ref], undefined, { nude: fr.nude, male: false, solo: true, aspect: '2:3', series: true });
        if (job.cancelled) return;
        const pic = { id: PS().uid(), card: c.id, kind: 'series', src: await shrink(r.src, 1024, 0.88), caption: fr.desc, prompt: fr.prompt, nude: fr.nude, wear: fr.wear, aspect: '2:3', t: Date.now() };
        pic.thumb = await shrink(pic.src, 360, 0.8); await PS().add(pic);
        const old = m.series[i]; m.series[i] = pic.id; m.pic = m.series[0]; if (old) PS().remove(old); U.saveChat();
      } catch (e) { if (!job.cancelled) say(e.message || String(e), true); }
      finally { done(); }
    }, 'Series shot ' + (i + 1), { key: m.id + ':' + i, onRemove: done });
  }
  async function runSeries(m, c) {
    const p = m.pending, s = U.st; m.series = m.series || [];
    await PS().run(async job => {
      live.set(m.id, job);
      try {
        const why = PS().check(true); if (why) throw new Error(why);
        const ref = PS().refOf(c); if (!ref) throw new Error('Make her face first (Faces and looks).');
        for (let i = m.series.length; i < p.frames.length; i++) {
          if (job.cancelled) return;
          const f = p.frames[i]; p.step = `Drawing shot ${i + 1} of ${p.frames.length}…`; persist(m);
          const r = await PS().draw(f.prompt, [ref], undefined, { nude: f.nude, male: false, solo: true, aspect: f.aspect, series: true });
          if (job.cancelled) return;
          const pic = { id: PS().uid(), card: p.card, kind: 'series', src: await shrink(r.src, 1024, 0.88), caption: f.desc, prompt: f.prompt, nude: f.nude, wear: f.wear, aspect: f.aspect, t: Date.now() };
          pic.thumb = await shrink(pic.src, 360, 0.8); await PS().add(pic); m.series.push(pic.id); persist(m);
        }
        m.pic = m.series[0]; m.versions[m.v] = '📷 ' + await U.trOne(p.caption) + ' (' + p.frames.length + ')'; delete m.pending; persist(m);
      } catch (e) { if (!job.cancelled) { p.error = (e.message || String(e)) + ' '; p.step = ''; persist(m); } }
      finally { live.delete(m.id); }
    }, 'Series: ' + String(p.caption || '').slice(0, 30), { key: m.id, onRemove: () => dropPending(m) });
  }
  // he asked for a series: one call plans the steps (her outfit changes frame by frame), the frames are drawn one after another into one viewer
  U.checkSeries = async (userText, reply, who, count) => {   // count: asked for with the buttons, so it is never turned into one picture
    const st = U.st, c = who || U.card();
    if ((!count && (st.showPics || 'auto') === 'off') || !PS().refOf(c) || PS().check(true) || (st.provider === 'openrouter' && !Core.canSpend(ls, st))) return;
    const ex = Pictures.explicitOk(st), n = count || Pictures.seriesCount(userText);
    try {
      const q = await U.llm().complete(Pictures.seriesAsk(userText, reply, PS().wearNow(c) || c.appearance, n, ex), { maxTokens: 800, temperature: 0.3 });
      Core.addSpend(ls, q.cost, 'other'); const plan = Pictures.parseSeries(q.text, n); if (!plan) return count ? false : U.checkShow(userText, reply, c);
      const frames = []; for (const step of plan.steps) { const d = Pictures.seriesDraft(c, step, plan.place, ex); if (d.ok) frames.push({ prompt: d.prompt, nude: d.nude, wear: step.wear, desc: step.desc, aspect: '2:3' }); }
      if (frames.length < 2) return;
      const m = placeholder(c, { kind: 'series', aspect: '2:3', ex, frames, caption: plan.title, step: 'Starting the series…' });
      m.series = []; U.renderAll(); if (count) { runPending(m); return true; } await runPending(m);
    } catch (e) { /* quiet: only a convenience */ }
  };

  // ---------- 📎 show her a picture ----------
  function showSheet(msg) {
    U.sheet(`<div class="btns"><button id="x">← Back</button></div><h3>Show her a picture</h3>
      <p class="hint">A vision model turns it into words, once; she reacts to the words. The picture stays on this device; only the words go into her memory. Whatever you typed in the message box goes with it.</p>
      <div class="btns"><button class="pri" id="sh-pick">Choose a picture</button></div><input type="file" id="sh-file" accept="image/*" hidden>
      <div class="msgline" id="say">${esc(msg || '')}</div>`);
    $('x').onclick = U.closeSheet; $('sh-pick').onclick = () => $('sh-file').click();
    $('sh-file').onchange = e => readPicture(e.target.files[0]);
  }
  async function readPicture(file) {
    if (!file) return;
    const st = U.st;
    if (!/^image\//.test(file.type)) return say('This file is not a picture.', true);
    if (st.provider === 'openrouter' && !U.getKey()) return say('Add your OpenRouter key in Settings first.', true);
    if (!Core.canSpend(ls, st)) return say('Daily spending limit reached.', true);
    say('Reading the picture…');
    try {
      const src = await shrink(await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(file); }), Pictures.EYES.side, 0.8);
      const r = await llm().complete([{ role: 'system', content: Pictures.eyesPrompt() }, { role: 'user', content: [{ type: 'text', text: 'The picture:' }, { type: 'image_url', image_url: { url: src } }] }],
        { maxTokens: Pictures.EYES.tokens, temperature: 0.2, model: st.provider === 'openrouter' ? (st.eyesModel || Pictures.EYES.model) : undefined });
      Core.addSpend(ls, r.cost, 'eyes');
      const e = Pictures.parseEyes(r.text);
      if (!e || !e.desc) return say('The picture could not be read. ' + (st.provider === 'openrouter' ? 'Try again, or pick another model in Picture settings.' : 'The model on your PC may not see pictures.'), true);
      const ok = Pictures.eyesOk(e, !!st.adult);
      if (!ok.ok) return say(ok.why === 'blocked' ? 'She will not look at that: the safety rules forbid it.' : ok.why === 'adult' ? 'That picture is 18+: turn 18+ on in Settings to show it.' : 'The picture could not be read.', true);
      const typed = $('txt').value.trim(), text = (typed ? typed + '\n' : '') + Pictures.picLine(e);
      if (!Core.checkText(text).ok) return say('That text is not allowed.', true);
      const p = { id: PS().uid(), card: U.card().id, kind: 'shown', src, desc: e.desc, t: Date.now() }; await PS().add(p);
      $('txt').value = ''; U.closeSheet(); U.sendUser(text, p.id);
    } catch (e) { say(e.message, true); }
  }

  $('bcam').onclick = () => photoSheet(); $('bshow').onclick = () => showSheet();
})();
