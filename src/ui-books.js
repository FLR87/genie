/* Genie books UI: the 📚 page (add, list, read, restart, rename, delete), the reading bar, the passage card in the chat.
   Texts live in IndexedDB `genie-books` (id -> passages); the list in `genie.books`; the bookmark, summary and impressions per character in `genie.bookprog.<cardId>`;
   the book she is reading now in `genie.bookactive.<cardId>`. Books never go into an export file. */
(function () {
  'use strict';
  const U = window.GenieUI, { $, esc, ls } = U, MAXB = 30;
  const jget = (k, d) => { try { const v = JSON.parse(ls.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const books = () => jget('genie.books', []), saveBooks = l => ls.setItem('genie.books', JSON.stringify(l));
  const PK = id => 'genie.bookprog.' + id, AK = id => 'genie.bookactive.' + id;
  const progAll = () => jget(PK(U.talker().id), {});
  const progOf = id => Object.assign(Books.newProgress(), progAll()[id] || {});
  const setProg = (id, pr) => { const a = progAll(); pr.t = Date.now(); a[id] = pr; ls.setItem(PK(U.talker().id), JSON.stringify(a)); };
  const activeId = () => ls.getItem(AK(U.talker().id)) || '';
  const say = (t, bad) => U.say(t, bad);

  // ---------- IndexedDB: the passages ----------
  let idb = null; const cache = new Map(), loading = new Set();
  const db = () => idb || (idb = new Promise(res => { try { const r = indexedDB.open('genie-books', 1); r.onupgradeneeded = () => r.result.createObjectStore('chunks', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); } }));
  const put = (id, chunks) => db().then(d => d && new Promise(res => { const tx = d.transaction('chunks', 'readwrite'); tx.objectStore('chunks').put({ id, chunks }); tx.oncomplete = () => res(true); tx.onerror = () => res(false); }));
  const get = id => db().then(d => d ? new Promise(res => { const q = d.transaction('chunks').objectStore('chunks').get(id); q.onsuccess = () => res(q.result ? q.result.chunks : null); q.onerror = () => res(null); }) : null);
  const del = id => db().then(d => d && new Promise(res => { const tx = d.transaction('chunks', 'readwrite'); tx.objectStore('chunks').delete(id); tx.oncomplete = () => res(true); tx.onerror = () => res(false); }));
  const chunksOf = async id => { if (!cache.has(id)) { const c = await get(id); if (c) cache.set(id, c); } return cache.get(id) || null; };
  const metaOf = id => books().find(b => b.id === id);

  // ---------- the passage card in the chat ----------
  const paras = t => String(t || '').split(/\n\n/).map(p => /^## /.test(p) ? `<h4>${esc(p.slice(3))}</h4>` : `<p>${esc(p)}</p>`).join('');
  // translation of a passage (per book: meta.tr = target language or ''); kept in `genie.booktr.<bookId>` (newest 60), never exported
  const TK = id => 'genie.booktr.' + id, trying = new Set(), showOrig = new Set();
  const trOf = (id, pos) => (jget(TK(id), {})[pos] || '');
  async function translate(id, pos) {
    const key = id + ':' + pos, meta = metaOf(id), st = U.st;
    if (trying.has(key) || !meta || !meta.tr || st.provider === 'stub' || !Core.canSpend(ls, st) || trOf(id, pos)) return;
    const c = await chunksOf(id); if (!c || !c[pos]) return;
    trying.add(key);
    try {
      const r = await Core.makeLLM(st, { key: U.getKey(), token: U.getTok() }).complete([{ role: 'system', content: `You translate a passage of a book into ${meta.tr}. Keep the paragraphs, a line starting with "## " stays a heading, keep the style and names. Return ONLY the translation, nothing else.` }, { role: 'user', content: c[pos] }], { maxTokens: 1600, temperature: 0.3 });
      Core.addSpend(ls, r.cost, 'memory');
      const t = String(r.text || '').trim();
      if (t && Books.passageOk(t)) { const a = jget(TK(id), {}); a[pos] = t; const ks = Object.keys(a).sort((x, y) => x - y); while (ks.length > 60) delete a[ks.shift()]; ls.setItem(TK(id), JSON.stringify(a)); U.renderLog(); }
    } catch (e) { /* the original stays */ }
    trying.delete(key);
  }
  U.bookHTML = m => {
    const c = cache.get(m.book.id), meta = metaOf(m.book.id);
    if (c && c[m.book.pos] && meta && meta.tr) {
      const t = trOf(m.book.id, m.book.pos);
      if (!t) translate(m.book.id, m.book.pos);
      else if (!showOrig.has(m.book.id + ':' + m.book.pos)) return `<div class="bookcard"><div class="bh" data-bko="${m.book.id}:${m.book.pos}" title="Tap for the original">📖 ${esc(meta.title)} · ${m.book.pos + 1}/${c.length} · ${esc(meta.tr)} ⇄</div>${paras(t)}</div>`;
      else return `<div class="bookcard"><div class="bh" data-bko="${m.book.id}:${m.book.pos}" title="Tap for the translation">📖 ${esc(meta.title)} · ${m.book.pos + 1}/${c.length} · original ⇄</div>${paras(c[m.book.pos])}</div>`;
    }
    if (!c || !c[m.book.pos]) { if (!loading.has(m.book.id)) { loading.add(m.book.id); chunksOf(m.book.id).then(x => { loading.delete(m.book.id); if (x) U.renderLog(); }); } return esc(Core.textOf(m)); }
    return `<div class="bookcard"><div class="bh">📖 ${esc(meta ? meta.title : 'Book')} · ${m.book.pos + 1}/${c.length}</div>${paras(c[m.book.pos])}</div>`;
  };
  U.pinPassage = m => {
    const c = cache.get(m.book.id), meta = metaOf(m.book.id); if (!c) return;
    const q = String(c[m.book.pos] || '').replace(/^## .*\n+/, '').replace(/\s+/g, ' ').trim().slice(0, 150);
    const f = Memory.addFact(U.mem(), `Quote from «${meta ? meta.title : 'a book'}»: «${q}…»`, true); U.saveMem(); U.note(f ? 'Quote pinned to memory (you can shorten it on the 🧠 screen).' : 'Could not pin that.', !f);
  };

  // ---------- the reading bar ----------
  U.bookBar = () => {
    const bar = $('bookbar'), meta = metaOf(activeId());
    if (!meta) { bar.hidden = true; bar.innerHTML = ''; return; }
    const pr = progOf(meta.id), last = pr.pos >= meta.n - 1;
    bar.hidden = false;
    bar.innerHTML = `<span class="bt">📖 ${esc(meta.title)} · ${Math.max(0, pr.pos + 1)}/${meta.n}</span><button data-bb="back" title="Bookmark one passage back" ${pr.pos < 0 ? 'disabled' : ''}>⏪</button><button class="pri" data-bb="next" ${U.busy() ? 'disabled' : ''}>${last ? 'Finish' : 'Next ▶'}</button><button data-bb="pause" title="Pause (the bookmark stays)">✕</button>`;
    chunksOf(meta.id);
  };
  async function next() {
    if (U.busy()) return;
    const id = activeId(), meta = metaOf(id); if (!meta) return;
    const c = await chunksOf(id); if (!c) return U.note('This book is missing from this device. Add it again.', true);
    const pr = progOf(id), pos = pr.pos + 1;
    if (pos >= c.length) { pr.done = true; setProg(id, pr); ls.removeItem(AK(U.talker().id)); U.note(`You finished «${meta.title}». She will remember it.`); U.renderAll(); bg(id, true); return; }
    pr.pos = pos; pr.done = false; setProg(id, pr);
    if (!Books.passageOk(c[pos])) { U.note('That passage is not allowed here and was skipped.', true); U.renderAll(); return; }
    const m = Core.newMsg('user', Books.markerOf(meta, pos)); m.book = { id, pos }; U.sendBook(m);
  }
  let summing = false;
  async function bg(id, force) {   // the running summary and her impressions: one background call every few passages
    const st = U.st; if (summing || st.provider === 'stub' || !Core.canSpend(ls, st)) return;
    const meta = metaOf(id), c = meta && await chunksOf(id); if (!c) return;
    summing = true;
    try {
      const pr = progOf(id), who = st.userName || 'him', name = U.talker().name;
      const talk = U.msgs.filter(m => !m.book).slice(-8).map(m => `${m.role === 'user' ? who : name}: ${Core.textOf(m)}`);
      const r = await Books.summarize({ llm: Core.makeLLM(st, { key: U.getKey(), token: U.getTok() }), meta, prog: pr, chunks: c, name, who, talk, force });
      Core.addSpend(ls, r.cost, 'memory'); if (r.changed) setProg(id, pr);
    } catch (e) { /* background work never blocks the chat */ }
    summing = false;
  }
  U.onBookReply = () => { const id = activeId(); if (id) bg(id, false); };
  U.bookText = async () => {
    const id = activeId(), list = books(), progs = progAll(), parts = [], meta = metaOf(id);
    if (meta) { const c = await chunksOf(id); if (c) parts.push(Books.blockFor(meta, progOf(id), c)); }
    const dg = Books.digest(list.map(m => ({ meta: m, prog: progs[m.id] && Object.assign(Books.newProgress(), progs[m.id]) })), id);
    if (dg) parts.push(dg);
    return parts.join('\n\n');
  };
  $('bookbar').onclick = e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.bb === 'next') next();
    else if (b.dataset.bb === 'pause') { ls.removeItem(AK(U.talker().id)); U.renderAll(); }
    else if (b.dataset.bb === 'back') { const id = activeId(), pr = progOf(id); pr.pos = Math.max(-1, pr.pos - 1); setProg(id, pr); U.note(pr.pos < 0 ? 'The bookmark is at the very beginning.' : `The bookmark is back at passage ${pr.pos + 1}.`); U.renderAll(); }
  };

  // ---------- the 📚 page ----------
  let ask = '';
  function page() {
    const list = books(), act = activeId(), pg = progAll();
    U.sheet(`<div class="btns"><button id="x">← Back</button></div><h3>Books</h3>
      <p class="hint">Read a book together: she gets one passage at a time and does not know what comes next. Files .txt or .fb2. The books stay on this device only.</p>
      <div class="btns"><button class="pri" id="bk-add" ${list.length >= MAXB ? 'disabled' : ''}>Add a book</button></div><input type="file" id="bk-file" accept=".txt,.fb2,.xml,text/plain" hidden>
      <div class="msgline" id="say"></div>
      ${list.map(b => { const pr = Object.assign(Books.newProgress(), pg[b.id] || {}), pc = Books.percent(pr, b.n); return `<div class="item"><div style="flex:1"><input data-bkt="${b.id}" value="${esc(b.title)}"><small class="hint">${esc(b.author || '')}${b.author ? ' · ' : ''}${b.n} passages · ${pr.done ? 'finished' : pr.pos < 0 ? 'not started' : pc + '% read'}${act === b.id ? ' · reading now' : ''}</small></div>
        <select data-bkl="${b.id}" title="Translate passages in the chat"><option value="">No translation</option><option ${b.tr === 'Ukrainian' ? 'selected' : ''} value="Ukrainian">→ Ukrainian</option><option ${b.tr === 'English' ? 'selected' : ''} value="English">→ English</option></select>
        <button data-bk="read" data-id="${b.id}">${pr.pos < 0 || pr.done ? '▶ Read' : '▶ Continue'}</button><button data-bk="restart" data-id="${b.id}" title="Start over">${ask === 'r' + b.id ? 'Sure?' : '↺'}</button><button data-bk="del" data-id="${b.id}">${ask === 'd' + b.id ? 'Sure?' : '🗑'}</button></div>`; }).join('') || '<p class="hint">No books yet.</p>'}`);
    $('x').onclick = U.closeSheet;
    $('bk-add').onclick = () => $('bk-file').click();
    $('bk-file').onchange = async e => {
      const f = e.target.files[0]; if (!f) return; say('Reading the file…');
      try {
        const r = Books.parseFile(f.name, new Uint8Array(await f.arrayBuffer())); if (r.error) return say(r.error, true);
        if (!Core.checkText(r.title).ok || !Core.checkText(r.author || '').ok) return say('That title is not allowed.', true);
        const { meta, chunks } = Books.makeBook(r); if (!chunks.length) return say('Not enough text in this file.', true);
        if (!(await put(meta.id, chunks))) return say('Could not store the book on this device.', true);
        cache.set(meta.id, chunks); const l = books(); l.push(meta); saveBooks(l); page(); say(`Added «${meta.title}»: ${meta.n} passages.`);
      } catch (err) { say('Could not read that file.', true); }
    };
    $('sheetbox').onchange = e => { const lid = e.target.dataset.bkl; if (lid) { const l = books(), b = l.find(x => x.id === lid); if (b) { b.tr = e.target.value; saveBooks(l); U.renderLog(); } return; } const id = e.target.dataset.bkt; if (!id) return; const l = books(), b = l.find(x => x.id === id), t = e.target.value.trim().slice(0, 120); if (b && t && Core.checkText(t).ok) { b.title = t; saveBooks(l); } else if (b) e.target.value = b.title; };
    $('sheetbox').onclick = e => {
      const b = e.target.closest('button'); if (!b || !b.dataset.bk) return; const id = b.dataset.id, k = b.dataset.bk;
      if (k === 'read') { ask = ''; ls.setItem(AK(U.talker().id), id); const m = metaOf(id); U.closeSheet(); U.note(`Reading «${m.title}». Tap Next ▶ when you are ready.`); }
      else if (k === 'restart') { if (ask !== 'r' + id) { ask = 'r' + id; return page(); } ask = ''; setProg(id, Books.newProgress()); page(); say('Started over (her memory of this book is cleared too).'); }
      else if (k === 'del') {
        if (ask !== 'd' + id) { ask = 'd' + id; return page(); } ask = '';
        saveBooks(books().filter(x => x.id !== id)); cache.delete(id); del(id); ls.removeItem(TK(id));
        for (const c of U.cards()) { const a = jget(PK(c.id), {}); if (a[id]) { delete a[id]; ls.setItem(PK(c.id), JSON.stringify(a)); } if (ls.getItem(AK(c.id)) === id) ls.removeItem(AK(c.id)); }
        page(); say('Deleted.');
      }
    };
  }
  document.addEventListener('click', e => { const h = e.target.closest && e.target.closest('[data-bko]'); if (!h) return; const k = h.dataset.bko; showOrig.has(k) ? showOrig.delete(k) : showOrig.add(k); U.renderLog(); });
  $('bbook').onclick = () => { ask = ''; page(); };
  U.bookBar();
})();
