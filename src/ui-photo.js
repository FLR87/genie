/* Genie pictures II: photo of the moment (📷), her own selfies, showing her a picture (📎). Pictures live in `genie-pictures` (kind photo | selfie | shown). */
(function () {
  'use strict';
  const U = window.GenieUI, { $, esc, ls } = U, PS = () => U.pics;
  const say = (t, bad) => U.say(t, bad);
  const keys = () => ({ key: U.getKey() });
  const strip = t => String(t || '').replace(/\s*\[(?:wear|selfie):[^\]]*\]?/gi, '').replace(/\s+/g, ' ').trim();
  const lines = () => U.msgs.filter(m => !m.pic || m.role === 'user').slice(-4).map(m => `${m.role === 'user' ? 'Him' : U.card().name}: ${strip(Core.textOf(m)).slice(0, 200)}`).join('\n');

  // pictures inside chat messages
  U.picHTML = m => { const p = PS() && PS().get(m.pic); return p ? `<img class="pimg" data-zoom="${p.id}" src="${p.thumb || p.src}" alt="">` : '<div class="hint">(the picture is not on this device)</div>'; };
  document.addEventListener('click', e => {
    const z = e.target.closest && e.target.closest('[data-zoom]'); if (!z) return;
    const p = PS().get(z.dataset.zoom); if (p) { $('zoom').querySelector('img').src = p.src; $('zoom').classList.add('on'); }
  });

  async function shrink(src, side, q) {   // keeps the stored / sent picture small
    return new Promise(ok => { const im = new Image(); im.onload = () => { const k = Math.min(1, side / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); ok(cv.toDataURL('image/jpeg', q)); }; im.onerror = () => ok(src); im.src = src; });
  }
  const llm = () => Core.makeLLM(U.st, { key: U.getKey(), token: U.ls.getItem('genie.localtoken') || '' });

  // ---------- 📷 photo of the moment ----------
  let aspect = '2:3', pair = false, naked = false;
  function photoSheet(msg) {
    const st = U.st, gal = PS().all().filter(p => p.kind === 'photo' || p.kind === 'selfie').slice().reverse();
    const cost = st.picProvider === 'openrouter' ? 'About $0.02 for the picture' : st.picProvider === 'off' || !st.picProvider ? 'Pictures are off: pick a provider in Picture settings' : 'Free, on your PC';
    U.sheet(`<div class="btns"><button id="x">← Back</button></div><h3>Photo of the moment</h3>
      <p class="hint">She is drawn in what she wears now, in the mood of your last lines.</p>
      <label class="f">Size</label><div class="btns">${[['1:1', 'Square'], ['2:3', 'Tall'], ['3:2', 'Wide']].map(([v, l]) => `<button data-as="${v}" class="${aspect === v ? 'pri' : ''}">${l}</button>`).join('')}</div>
      <label class="f">Who is in it</label><div class="btns"><button data-pr="0" class="${pair ? '' : 'pri'}">Solo</button><button data-pr="1" class="${pair ? 'pri' : ''}">The two of us</button></div>
      ${pair ? `<p class="hint">Your look comes from Picture settings → Your appearance${st.userLooks ? '' : ' (empty: a plain default)'}.</p>` : ''}
      ${Pictures.explicitOk(st) ? `<label class="f">Adult</label><div class="btns"><button data-nk="0" class="${naked ? '' : 'pri'}">Dressed</button><button data-nk="1" class="${naked ? 'pri' : ''}">Explicit (18+)</button></div><p class="hint">Drawn on your PC only. Adults only; the hard bans always apply.</p>` : ''}
      <p class="hint">${cost}${pair || st.provider === 'openrouter' ? '; the idea for the pose is one short chat call' : ''}.</p>
      <div class="msgline" id="say">${esc(msg || '')}</div>
      <div class="btns"><button class="pri" id="ph-go">Take the photo</button><button id="ph-cancel" hidden>Cancel</button></div>
      <h3>Gallery (${gal.length})</h3><div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px">${gal.map(p => `<div><img src="${p.thumb || p.src}" data-zoom="${p.id}" alt="" style="width:100%;border-radius:8px;cursor:pointer"><button data-rm="${p.id}" style="width:100%;padding:2px">🗑</button></div>`).join('')}</div>`);
    $('x').onclick = U.closeSheet;
    const box = $('sheetbox');
    box.onclick = async e => { const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
      if (d.as) { aspect = d.as; photoSheet(); } if (d.pr) { pair = d.pr === '1'; photoSheet(); } if (d.nk) { naked = d.nk === '1'; photoSheet(); }
      if (d.rm) { await PS().remove(d.rm); photoSheet(); } };
    $('ph-go').onclick = take;
  }
  async function take() {
    const c = U.card(), st = U.st;
    const why = PS().check(true); if (why) return say(why, true);
    if (st.provider === 'openrouter' && !Core.canSpend(ls, st)) return say('Daily spending limit reached.', true);
    const ref = PS().refOf(c); if (!ref) return say('Make her face first (Faces and looks).', true);
    const ex = naked && Pictures.explicitOk(st);
    $('ph-go').disabled = true; $('ph-cancel').hidden = false;
    let err = '';
    await PS().run(async job => {
      $('ph-cancel').onclick = async () => { job.cancelled = true; if (job.comfyId) try { await Pictures.comfyCancel(st.comfyUrl, job.comfyId); } catch (e) {} };
      try {
        let ask = { pose: '', setting: '', caption: '' };
        {
          say('Thinking of the pose…');
          try { const r = await llm().complete(Pictures.photoAsk(c, lines(), { pair, explicit: ex, lang: Core.REPLY_LANG[st.replyLang] || '', when: new Date().toString().slice(0, 21) }), { maxTokens: 260, temperature: 0.8 });
            Core.addSpend(ls, r.cost, 'picture'); ask = Pictures.parsePhoto(r.text, ex) || ask; } catch (e) { /* defaults */ }
        }
        const d = Pictures.photoDraft(c, { aspect, pair, explicit: ex, nude: ex, pose: ask.pose, setting: ask.setting, wear: PS().wearNow() || c.appearance, hour: new Date().getHours(), userSex: st.userSex, userLooks: st.userLooks });
        if (!d.ok) { err = d.why; return; }
        if (job.cancelled) return;
        say('Drawing… this can take a while.');
        const r = await PS().draw(d.prompt, [ref], undefined, Object.assign({}, d, { aspect }));
        if (job.cancelled) return;
        const p = { id: PS().uid(), card: c.id, kind: 'photo', src: await shrink(r.src, 1280, 0.9), caption: ask.caption, aspect, pair, t: Date.now() };
        p.thumb = await shrink(p.src, 360, 0.8); await PS().add(p);
        const m = Core.newMsg('assistant', '📷 ' + (ask.caption || 'A photo of the moment.')); m.pic = p.id; U.addMsg(m);
      } catch (e) { err = e.message; }
    });
    photoSheet(err || ''); if (err) say(err, true);
  }

  // ---------- her own selfie ----------
  let selfieBusy = false;
  U.onSelfie = async scene => {
    const st = U.st, c = U.card();
    if (selfieBusy || PS().busy() || !Pictures.selfieAllowed(ls, st) || PS().check(true) || !PS().refOf(c)) return;
    const d = Pictures.selfieDraft(c, scene, PS().wearNow() || c.appearance, Pictures.explicitOk(st)); if (!d.ok) return;
    selfieBusy = true; Pictures.selfieNote(ls);
    try {
      U.note('📷 ' + c.name + ' is taking a selfie…');
      const r = await PS().draw(d.prompt, [PS().refOf(c)], undefined, d);
      const p = { id: PS().uid(), card: c.id, kind: 'selfie', src: await shrink(r.src, 1280, 0.9), caption: scene, t: Date.now() };
      p.thumb = await shrink(p.src, 360, 0.8); await PS().add(p);
      const m = Core.newMsg('assistant', '📷 ' + scene); m.pic = p.id; U.addMsg(m); U.renderAll();
    } catch (e) { U.note('Selfie failed: ' + e.message, true); }
    selfieBusy = false;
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
