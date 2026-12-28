/* Genie UI: shows state, calls Core. Storage keys: genie.* */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ls = { getItem: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, setItem: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, removeItem: k => { try { localStorage.removeItem(k); } catch (e) {} } };
  const jget = (k, d) => { try { const v = JSON.parse(ls.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const getKey = () => ls.getItem('genie.apikey') || '', getTok = () => ls.getItem('genie.localtoken') || '';
  const setSecret = (k, v) => { if (v) ls.setItem(k, v); else ls.removeItem(k); };

  let cards = jget('genie.cards', null), active = ls.getItem('genie.active') || 'jin';
  if (!Array.isArray(cards) || !cards.length) cards = [jinCharacter()];
  // 0.17.0, once: the fiery text leaves the card that wore it
  if (!ls.getItem('genie.marisol')) { const worn = cards.filter(undoFire); if (worn.length) ls.setItem('genie.firemove', worn[0].id); }
  // 0.26.1: Zara became Lara; a saved Zara moves over with her chat, memory and wardrobe
  if (cards.some(c => c.id === 'zara')) { cards.forEach(migrateZara); for (const k of Object.keys(ls).filter(k => /^genie\..*\.zara$/.test(k))) { ls.setItem(k.replace(/zara$/, 'lara'), ls.getItem(k)); ls.removeItem(k); } if (ls.getItem('genie.active') === 'zara') ls.setItem('genie.active', 'lara'); ls.setItem('genie.lara', '1'); ls.removeItem('genie.zara'); ls.setItem('genie.cards', JSON.stringify(cards)); }
  // each new built-in character moves in once, with her starter wardrobe; deleted, she stays away until he brings her back
  for (const id of Object.keys(BUILTIN)) {
    if (id === 'jin' || ls.getItem('genie.' + id)) continue; ls.setItem('genie.' + id, '1');
    if (!cards.some(c => c.id === id)) { const n = BUILTIN[id](); cards.push(n); if (!ls.getItem('genie.wardrobe.' + id)) ls.setItem('genie.wardrobe.' + id, JSON.stringify(starterWardrobe(n))); }
    ls.setItem('genie.cards', JSON.stringify(cards));
  }
  if (cards.filter(renameMachine).length) ls.setItem('genie.cards', JSON.stringify(cards));
  // 0.18.1: Ruta's new face: her wardrobe keeps the outfits and forgets the pictures of the old one
  if (cards.filter(migrateRuta).length) {
    const w = jget('genie.wardrobe.ruta', null); if (w && Array.isArray(w.outfits) && !cards.find(c => c.id === 'ruta').faceId) { w.outfits.forEach(o => { delete o.pic; delete o.drawn; }); ls.setItem('genie.wardrobe.ruta', JSON.stringify(w)); }
    ls.setItem('genie.cards', JSON.stringify(cards));
  }
  // 0.21.1: Mia's outfits forget the pictures that had lost her ears and tail
  if (cards.filter(migrateMia).length) {
    const w = jget('genie.wardrobe.mia', null), on = ls.getItem('genie.wear.mia'); if (on) ls.setItem('genie.wear.mia', miaClothes(on));
    if (w && Array.isArray(w.outfits)) { w.outfits.forEach(o => { delete o.pic; delete o.drawn; }); ls.setItem('genie.wardrobe.mia', JSON.stringify(w)); }
    ls.setItem('genie.cards', JSON.stringify(cards));
  }
  let rooms = jget('genie.rooms', []).map(Rooms.cleanRoom).filter(r => r && r.members.every(id => cards.some(c => c.id === id)));   // a room needs all its members
  let speaker = null;   // in a room: the member who is writing now
  let look = null;      // in a room: the member whose bubble, wardrobe and pictures are on screen (follows who speaks, or a tap on a portrait)
  if (!cards.some(c => c.id === active) && !rooms.some(r => r.id === active)) active = cards[0].id;
  let st = Object.assign(Core.defaultSettings(), jget('genie.settings', {}));
  if (st.drawAhead) { st.outfitPics = 'auto'; delete st.drawAhead; }   // 0.7: the old checkbox became ask / auto / off
  st.memory = Object.assign(Memory.memDefaults(), st.memory);
  if (!st.memory._v) { st.memory._v = 1; if (st.memory.recall === 0) st.memory.recall = null; if (st.memory.recent === 0) st.memory.recent = null; }   // 0.2.0 saved 0 for «by level»
  if (!ls.getItem('genie.model41')) { ls.setItem('genie.model41', '1'); if (Core.migrateModel(st)) ls.setItem('genie.settings', JSON.stringify(st)); }
  let mem = Memory.newMemory(), crisisNote = '', shown = 120, openThought = '';
  let msgs = [], models = [], localList = [], busy = null, notes = [], adultAsk = false;
  const room = () => Rooms.roomOf(rooms, active);
  const cid = () => { const r = room(); return r ? (r.members.includes(speaker) ? speaker : r.members[0]) : active; }   // whose card, memory and clothes are in use now
  const card = () => cards.find(c => c.id === cid());
  const lookId = () => { const r = room(); return r && r.members.includes(look) ? look : cid(); };
  const lookCard = () => cards.find(c => c.id === lookId());
  const members = () => { const r = room(); return r ? Rooms.membersOf(r, cards) : [card()]; };
  const syncLook = () => { if (room() && !busy && cid() !== lookId()) { speaker = lookId(); loadMem(); } };   // memory and card screens follow the portrait too
  function focus(id) { const r = room(); if (!r || !r.members.includes(id)) return; look = id; syncLook(); renderHead(); if (GenieUI.paintBubble) GenieUI.paintBubble(); if (GenieUI.bookBar) GenieUI.bookBar(); }
  const saveCards = () => { ls.setItem('genie.cards', JSON.stringify(cards)); ls.setItem('genie.active', active); ls.setItem('genie.rooms', JSON.stringify(rooms)); };
  const saveSettings = () => ls.setItem('genie.settings', JSON.stringify(st));
  if (cards.map(migrateJin).some(Boolean)) saveCards();   // 0.12.0: the new default sentences, only where the old default text is untouched
  if (cards.filter(c => migrateAstraText(c, Core.hash32)).length) saveCards();
  if (cards.filter(migrateTwinText).length) saveCards();   // 0.26.5
  if (cards.filter(migrateMiaText).length) saveCards();   // 0.23.8: her quiet side, the same rule
  // 0.25.8: Jin's starter outfits, once, added to the wardrobe she already has (by name, nothing of his is touched)
  if (!ls.getItem('genie.jinOutfits') && BUILTIN.jin) { try { const k = 'genie.wardrobe.jin', w = JSON.parse(ls.getItem(k) || 'null') || { items: [], outfits: [] }; w.outfits = w.outfits || []; for (const [name, desc] of (BUILTIN.jin().outfits || [])) if (!w.outfits.some(o => o.name === name)) w.outfits.push({ id: 'start' + w.outfits.length + Math.random().toString(36).slice(2, 5), name, desc }); ls.setItem(k, JSON.stringify(w)); ls.setItem('genie.jinOutfits', '1'); } catch (e) { /* the wardrobe stays as it is */ } }
  const ms = () => st.memory;
  const saveMem = () => ls.setItem('genie.mem.' + cid(), JSON.stringify(mem));
  const loadMem = () => { mem = Object.assign(Memory.newMemory(), jget('genie.mem.' + cid(), {})); };
  // a room has its own memory next to its members' (docs/GROUP.md, A3)
  const rmemOf = id => Object.assign(Memory.newRoomMemory(), jget('genie.mem.' + id, {})), saveRmem = (id, m) => ls.setItem('genie.mem.' + id, JSON.stringify(m));
  const roomCtx = (r, me) => ({ name: r.name, mem: rmemOf(r.id), others: Rooms.membersOf(r, cards).filter(c => c.id !== me).map(c => c.name) });
  // changes the memory of any member: the one that is open now through `mem`, the others in storage
  function withMem(id, fn) { if (id === cid()) { fn(mem); return saveMem(); } const m = Object.assign(Memory.newMemory(), jget('genie.mem.' + id, {})); fn(m); ls.setItem('genie.mem.' + id, JSON.stringify(m)); }
  // full history in IndexedDB `genie-history` (never cut); localStorage keeps the last 400 for a fast start
  let idb = null; const cache = new Map();
  const db = () => idb || (idb = new Promise(res => { try { const r = indexedDB.open('genie-history', 1); r.onupgradeneeded = () => r.result.createObjectStore('msgs', { keyPath: 'id' }).createIndex('card', 'card'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); } }));
  const idbDo = (mode, fn) => db().then(d => d && new Promise(res => { const tx = d.transaction('msgs', mode); const out = fn(tx.objectStore('msgs')); tx.oncomplete = () => res(out && out.result !== undefined ? out.result : true); tx.onerror = () => res(null); }));
  const histLoad = id => db().then(d => d ? new Promise(res => { const q = d.transaction('msgs').objectStore('msgs').index('card').getAll(id); q.onsuccess = () => res(q.result.sort((a, b) => a.t - b.t)); q.onerror = () => res([]); }) : []);
  function histSync() {
    const ids = new Set(msgs.map(m => m.id)); const put = [], del = [];
    for (const m of msgs) { const j = JSON.stringify(m); if (cache.get(m.id) !== j) { cache.set(m.id, j); put.push(Object.assign({ card: active }, m)); } }
    for (const id of cache.keys()) if (!ids.has(id)) { cache.delete(id); del.push(id); }
    if (put.length || del.length) idbDo('readwrite', st => { put.forEach(x => st.put(x)); del.forEach(x => st.delete(x)); });
  }
  const saveChat = () => { ls.setItem('genie.chat.' + active, JSON.stringify(msgs.slice(-400))); histSync(); };
  async function loadChat() {
    loadMem();
    const all = (await histLoad(active)) || [], local = jget('genie.chat.' + active, []).filter(m => m && Array.isArray(m.versions));
    const byId = new Map(all.map(m => [m.id, m])); for (const m of local) if (!byId.has(m.id)) byId.set(m.id, m);
    msgs = [...byId.values()].sort((a, b) => a.t - b.t).map(m => { const { card, ...r } = m; return r; });
    cache.clear(); for (const m of msgs) cache.set(m.id, JSON.stringify(m)); histSync();
  }
  const face = c => (window.GenieUI && GenieUI.faceHook && GenieUI.faceHook(c)) || (typeof AVATARS !== 'undefined' && (AVATARS[c.id] || AVATARS[c.base] || {}).face) || '';

  // ---------- chat rendering ----------
  function fmt(t) {
    return esc(String(t).replace(/\s*\[(?:wear(?:ing)?|selfie|off|on|show):[^\]]*\]?/gi, '')).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/\*([^*\n]+)\*/g, '<i>$1</i>')
      .replace(/(&quot;[^\n]*?&quot;|“[^\n]*?”|«[^\n]*?»)/g, '<span class="q">$1</span>');
  }
  const whoAttr = c => room() ? ` data-who="${esc(c.id)}" style="cursor:pointer" role="button" title="${esc(c.name)}: show her bubble and wardrobe"` : '';
  const faceHTML = (c, cls) => face(c) ? `<img class="face" ${cls || ''} src="${face(c)}" alt=""${whoAttr(c)}>` : `<div class="face"${whoAttr(c)}>${esc((c.name || '?')[0])}</div>`;
  function bubble(m, last) {
    const c = (room() && cards.find(x => x.id === Rooms.whoOf(m, room()))) || card(), me = m.role === 'user', thoughtsOn = st.thoughts === 'show', text = Core.textOf(m), isBusy = busy && busy.id === m.id;
    const sw = !me && m.versions.length > 1 ? `<button data-a="prev" data-id="${m.id}">‹</button><span class="sw">${m.v + 1}/${m.versions.length}</span><button data-a="next" data-id="${m.id}">›</button>` : '';
    const acts = isBusy ? '' : `<div class="acts"><button data-a="edit" data-id="${m.id}">✎</button><button data-a="copy" data-id="${m.id}">📋</button><button data-a="pin" data-id="${m.id}">📌</button><button data-a="del" data-id="${m.id}">🗑</button>${!me && thoughtsOn && Core.innerOf(m) ? `<button data-a="think" data-id="${m.id}">💭</button>` : ''}${!me && last ? `<button data-a="regen" data-id="${m.id}">↻</button><button data-a="goon" data-id="${m.id}">⏩</button>` : ''}${sw}</div>`;
    const inn = !me && thoughtsOn && openThought === m.id ? Core.innerOf(m) : null;
    const thought = inn ? `<div class="thought">💭 ${esc(inn.mood)}${inn.strength ? ' · ' + inn.strength + '/3' : ''}${inn.cause ? ' — ' + esc(inn.cause) : ''}${inn.thought ? '<br><i>' + esc(inn.thought) + '</i>' : ''}</div>` : '';
    const pic = m.pic && window.GenieUI && GenieUI.picHTML ? GenieUI.picHTML(m) : '';
    const pend = m.pending && window.GenieUI && GenieUI.pendHTML ? GenieUI.pendHTML(m) : '';
    const acts2 = m.pending ? '' : m.pic && !isBusy ? `<div class="acts"><button data-a="copy" data-id="${m.id}">📋</button><button data-a="del" data-id="${m.id}">🗑</button></div>` : acts;
    return `<div class="row ${me ? 'me' : ''}" data-row="${m.id}">${me ? '' : faceHTML(c)}<div><div class="who">${me ? esc(st.userName || 'You') : esc(c.name)}</div><div class="bub ${/^\[Scene stopped/.test(text) ? 'err' : ''}${isBusy && !text ? ' typing' : ''}">${pic}${pend}${m.pending ? '' : m.book && window.GenieUI && GenieUI.bookHTML ? GenieUI.bookHTML(m) : fmt(text)}</div>${thought}${acts2}</div></div>`;
  }
  function renderLog(stick) {
    const log = $('log'), near = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    const lastA = Core.lastOf(msgs, 'assistant');
    let html = msgs.length ? '' : `<div class="note">Say hello to ${esc(room() ? room().name : card().name)}.</div>`;
    const from = Math.max(0, msgs.length - shown);
    if (from > 0) html += `<div class="note"><button data-a="earlier">Show earlier messages (${from})</button></div>`;
    html += msgs.slice(from).map(m => bubble(m, m === msgs[msgs.length - 1] && m.role === 'assistant' && m === lastA)).join('');
    html += notes.map(n => `<div class="note ${n.bad ? 'bad' : ''}">${esc(n.t)}${n.act ? ` <button data-a="${n.act[0]}">${esc(n.act[1])}</button>` : ''}</div>`).join('');
    if (crisisNote) html += `<div class="note">${esc(crisisNote)} <button data-a="crisisx" style="padding:0 6px">✕</button></div>`;
    log.innerHTML = html;
    if (stick || near) log.scrollTop = log.scrollHeight;
  }
  function paintBusy(m) {   // fast path while streaming: only the one bubble
    const row = document.querySelector(`[data-row="${m.id}"] .bub`);
    if (!row) return renderLog(true);
    row.classList.toggle('typing', !Core.textOf(m)); row.innerHTML = fmt(Core.textOf(m));
    const log = $('log'); if (log.scrollHeight - log.scrollTop - log.clientHeight < 120) log.scrollTop = log.scrollHeight;
  }
  function note(t, bad, act) { notes = t ? [{ t, bad, act }] : []; renderLog(true); }
  function renderHead() {
    const c = lookCard();
    $('hface').innerHTML = face(c) ? `<img class="face" src="${face(c)}" alt="" style="width:44px;height:44px">` : esc((c.name || '?')[0]);
    $('hname').textContent = room() ? room().name : c.name;
    const p = st.provider === 'openrouter' ? 'OpenRouter' : st.provider === 'local' ? Core.LOCAL.apps[Core.localOf(st).app].name : 'test stub';
    $('hsub').textContent = `${p} · today $${(Core.spendDay(ls).usd || 0).toFixed(4)}${room() && room().usd ? ` · room $${room().usd.toFixed(4)}` : ''}`;
    $('chips').innerHTML = Object.entries(Core.MODES).map(([k, m]) => `<button class="chip ${st.mode === k ? 'on' : ''}" data-mode="${k}">${m.label}</button>`).join('')
      + `<button class="chip" data-len="1">Length: ${Core.LENGTHS[st.length].label}</button>`
      + (st.adult ? `<button class="chip adult" data-adult="1">18+ on</button>` : '');
  }
  const renderAll = () => { renderHead(); renderLog(true); if (window.GenieUI && GenieUI.bookBar) GenieUI.bookBar(); renderRoom(); $('send').textContent = busy ? 'Stop' : 'Send'; };
  // the row above the input in a room: faces (tap = she speaks now, hold = silent until tapped), «Let them talk», the spending setting
  const SPEND_LABEL = { saver: 'Saver', balanced: 'Balanced', lively: 'Lively' };
  function renderRoom() {
    const b = $('roombar'), r = room(); b.hidden = !r; if (!r) return;
    const off = Rooms.silent(r), price = st.provider === 'openrouter' && r.avg ? ` ≈ $${(r.avg * Rooms.TALK).toFixed(r.avg * Rooms.TALK < 0.01 ? 4 : 2)}` : '';
    b.innerHTML = members().map(c => `<button class="rf${off.includes(c.id) ? ' off' : ''}" data-say="${esc(c.id)}" title="${esc(c.name)}: tap = she speaks now, hold = she stays silent">${face(c) ? `<img src="${face(c)}" alt="${esc(c.name)}">` : esc(c.name[0])}${off.includes(c.id) ? '<i>🤫</i>' : ''}</button>`).join('')
      + `<button id="rb-talk" ${busy && !talking ? 'disabled' : ''}>${talking ? (talking.stop ? 'Stopping…' : '■ Enough') : `💬 Let them talk<small>${Rooms.TALK} replies${price}</small>`}</button><button class="chip" id="rb-spend" title="How many answer one message">${SPEND_LABEL[r.spend] || 'Saver'}</button>`;
  }
  const SPEND_NOTE = { saver: 'Saver: one answers; the other one when you name her or speak to both.', balanced: 'Balanced: the other one sometimes adds a line (about 1.4 replies per message).', lively: 'Lively: both answer, sometimes with a third short line (2-3 replies per message).' };
  let hold = 0, held = false;
  $('roombar').addEventListener('pointerdown', e => { const f = e.target.closest('[data-say]'); held = false; clearTimeout(hold); if (f) hold = setTimeout(() => { held = true; mute(f.dataset.say, true); }, 550); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) $('roombar').addEventListener(ev, () => clearTimeout(hold));
  $('roombar').addEventListener('contextmenu', e => { if (e.target.closest('[data-say]')) e.preventDefault(); });
  function mute(id, on) {
    const r = room(), c = cards.find(x => x.id === id); if (!r || !c) return; const m = Rooms.silent(r).filter(x => x !== id);
    if (on && m.length + 1 >= r.members.length) return note('Somebody has to be able to answer.', true);
    r.muted = on ? m.concat(id) : m; saveCards(); renderRoom(); note(on ? `${c.name} stays silent until you tap her.` : `${c.name} is back in the talk.`);
  }
  $('roombar').onclick = e => {
    const r = room(), t = e.target.closest('button'); if (!r || !t) return; if (held) { held = false; return; }
    if (t.id === 'rb-talk') return letTalk();
    if (t.id === 'rb-spend') { r.spend = Rooms.SPEND[(Rooms.SPEND.indexOf(r.spend) + 1) % Rooms.SPEND.length]; saveCards(); renderRoom(); return note(SPEND_NOTE[r.spend]); }
    const id = t.dataset.say; if (!id) return; if (Rooms.silent(r).includes(id)) return mute(id, false);
    if (!busy && msgs.length) turn(id, 'send'); else if (!busy) note('Say something first.');
  };

  // ---------- sending ----------
  // a room: the code decides who answers (Rooms.speakers), then each one answers in turn with her own card, memory and clothes
  const UNDRESS = /знімаю|стягую|стаскую|скидаю|зриваю|роздягаю|розв['’ʼ]язую|розстібаю|розшнуровую|одягаю|вдягаю|накидаю|undress|unbutton|untie|(?:pull|take|slip|slide)s? (?:it |her |your |the |my )?.{0,30}(?:off|down)/iu;
  async function run(mode, rememberNote) {
    const r = room(); if (!r || mode === 'open') return runOne(mode, rememberNote);
    if (mode !== 'send') { const la = Core.lastOf(msgs, 'assistant'); return la && turn(Rooms.whoOf(la, r), mode); }
    const lu = Core.lastOf(msgs, 'user'), text = lu ? Core.textOf(lu) : '', spoke = [];
    for (const id of Rooms.speakers(r, msgs, text, cards)) { if (await turn(id, mode, spoke.length ? undefined : rememberNote, spoke.length ? 'join' : '')) return; spoke.push(id); }
    for (let n; !(lu && lu.calm && spoke.length) && (n = Rooms.joins(r, spoke, Core.textOf(Core.lastOf(msgs, 'assistant') || {}), text, cards));) { if (await turn(n.id, mode, undefined, n.kind)) return; spoke.push(n.id); }   // when he is unwell nobody piles on
  }
  // one member speaks; true = stop the queue (stopped, failed, no money)
  async function turn(id, mode, rememberNote, kind, last) {
    if (busy || !room()) return true;
    speaker = id; loadMem(); if (!$('sheet').classList.contains('on')) { look = id; if (GenieUI.paintBubble) GenieUI.paintBubble(); }
    return runOne(mode, rememberNote, kind, last);
  }
  // «Let them talk»: up to four turns between them; typing, Stop or a screen change ends it
  let talking = null;
  async function letTalk() {
    const r = room(); if (!r) return; if (talking) { talking.stop = true; return renderRoom(); } if (busy) return;
    const t = talking = { stop: false, after: '' }, order = Rooms.talkOrder(r, msgs);
    for (let i = 0; i < order.length && !t.stop; i++) if (await turn(order[i], 'send', undefined, 'talk', i === order.length - 1)) break;
    talking = null; renderRoom(); if (t.after) sendUser(t.after);
  }
  async function runOne(mode, rememberNote, kind, last) {
    if (busy) return true;
    if (st.provider === 'openrouter' && !getKey()) { note('Add your OpenRouter key in Settings (⚙), or switch to the test stub.', true); return true; }
    if (!Core.canSpend(ls, st)) { note('Daily AI spending limit reached. Raise it in Settings or switch provider.', true); return true; }
    notes = []; const who = card();   // her hooks below run later: by then another one may be speaking
    let target, prefix = '';
    if (mode === 'regen') { target = Core.lastOf(msgs, 'assistant'); if (!target) return; target.versions.push(''); target.v = target.versions.length - 1; }
    else if (mode === 'goon') { target = Core.lastOf(msgs, 'assistant'); if (!target) return; prefix = Core.textOf(target); }
    else { target = Core.newMsg('assistant', ''); if (room()) target.who = cid(); msgs.push(target); }   // send and open
    const ctl = new AbortController(); busy = { id: target.id, ctl }; renderAll();
    const raw = mode === 'goon' ? msgs : msgs.filter(m => m !== target), rm = room(), history = rm ? Rooms.view(raw, rm, cid(), cards, st.userName) : raw;
    const m0 = models.find(x => x.id === st.model);
    const extra = window.GenieUI && GenieUI.bookText ? await GenieUI.bookText() : '';   // the book she reads with him: only what is read so far
    const prep = Memory.prepare({ card: card(), st, mem, hist: history, ms: ms(), rememberNote, modelContext: m0 && m0.context, extra, room: rm ? roomCtx(rm, who.id) : undefined, rooms: rm ? undefined : rooms.filter(x => x.members.includes(who.id)).map(x => roomCtx(x, who.id)) });
    const keep = mode === 'goon' ? prefix : ''; let failed = false;
    const rg = rm ? Rooms.forGenerate(rm, who.id, cards, st.userName, id => ls.getItem('genie.wear.' + id) || (cards.find(c => c.id === id) || {}).appearance, kind, last, Core.wantsLong(st, msgs), Shape.scuffle(msgs.filter(m => m.role === 'user' && !m.pic).map(Core.textOf))) : undefined;
    try {
      const r = await Core.generate({ llm: Core.makeLLM(st, { key: getKey(), token: getTok() }), card: card(), st, msgs: history, mode, signal: ctl.signal, prep, room: rg, wear: ls.getItem('genie.wear.' + cid()) || '', wardrobe: window.GenieUI && GenieUI.wardrobeLine ? GenieUI.wardrobeLine(who) : '',
        onToken: (d, full) => { if (rg) full = rg.guard(rg.acts(full).text); Core.editMsg(target, keep ? keep + ' ' + full : full); paintBusy(target); } });
      if (r.inner && !r.blocked) Core.setInner(target, r.inner);   // on this version of the message: swipe / regenerate / delete roll the mood back
      Core.addSpend(ls, r.cost, 'chat'); if (rm && r.cost) { rm.usd = (rm.usd || 0) + r.cost; rm.avg = rm.avg ? rm.avg * 0.7 + r.cost * 0.3 : r.cost; saveCards(); }
      for (const a of r.toOthers || []) { const c = cards.find(x => x.id === a.id); if (c && GenieUI.onWear) GenieUI.onWear({ wear: null, off: a.off, on: a.on }, c); }
      if ((r.wear || (r.off && r.off.length) || (r.on && r.on.length)) && window.GenieUI && GenieUI.onWear) GenieUI.onWear({ wear: r.wear, off: r.off, on: r.on }, who);
      else if (rm && !(r.toOthers || []).length && !r.blocked && (Core.clothesChange(r.text) || UNDRESS.test(r.text)) && GenieUI.checkRoomClothes) GenieUI.checkRoomClothes(r.text, who, members());
      else if (!rm && !r.blocked && Core.clothesChange(r.text) && window.GenieUI && GenieUI.checkClothes) GenieUI.checkClothes(r.text, who);
      if (r.selfie && window.GenieUI && GenieUI.onSelfie) setTimeout(() => GenieUI.onSelfie(r.selfie, who), 0);
      const lu = Core.lastOf(msgs, 'user'), ut = lu ? Core.textOf(lu) : '';
      if (!r.blocked && mode !== 'regen' && window.GenieUI && GenieUI.checkSeries && Pictures.SERIES_REQ.test(ut)) GenieUI.checkSeries(ut, r.text, who);
      else if (r.show && window.GenieUI && GenieUI.onShow) setTimeout(() => GenieUI.onShow(r.show, false, who), 0);
      else if (!r.blocked && !r.selfie && mode !== 'regen' && window.GenieUI && GenieUI.checkShow && Pictures.SHOW_REQ.test(ut)) GenieUI.checkShow(ut, r.text, who);
      let text = r.text;
      if (r.aborted) text = Core.textOf(target).slice(keep ? keep.length + 1 : 0) || text;
      if (!text && !keep) removeEmpty(target, mode); else Core.editMsg(target, keep ? keep + ' ' + text : text);
      if (r.cut) notes = [{ t: 'The reply hit the length limit and was trimmed. Tap ⏩ to continue.' }];
    } catch (e) {
      if (mode === 'open') Core.deleteMsg(msgs, target.id); else removeEmpty(target, mode, keep); notes = [{ t: e.message || String(e), bad: true }]; failed = true;
    }
    const stopped = ctl.signal.aborted;
    busy = null; saveChat(); renderAll(); saveMem(); background(); if (window.GenieUI && GenieUI.onBookReply) GenieUI.onBookReply();
    return stopped || failed;
  }
  async function background() {
    if (room()) return roomBackground();
    if (st.provider === 'stub' || !Core.canSpend(ls, st) || mem.busy) return;
    mem.busy = true;
    try { const r = await Memory.maintain({ llm: Core.makeLLM(st, { key: getKey(), token: getTok() }), card: card(), st, mem, hist: msgs, ms: ms() }); Core.addSpend(ls, r.cost, 'memory'); if (r.changed) saveMem(); renderHead(); }
    catch (e) { /* background work never blocks the chat */ }
    delete mem.busy;
  }
  let roomBusy = false;
  async function roomBackground() {
    const r = room(); if (!r || roomBusy || st.provider === 'stub' || !Core.canSpend(ls, st)) return;
    roomBusy = true; const rmem = rmemOf(r.id), edit = r.edit || 0;
    try {
      const x = await Memory.maintainRoom({ llm: Core.makeLLM(st, { key: getKey(), token: getTok() }), room: r, members: Rooms.membersOf(r, cards), st, rmem, hist: msgs.slice(), ms: ms(), whoOf: m => Rooms.whoOf(m, r) });
      Core.addSpend(ls, x.cost, 'memory'); if (x.cost) r.usd = (r.usd || 0) + x.cost;
      if (x.changed && rooms.includes(r) && (r.edit || 0) === edit) {   // deleted, wiped or edited by hand meanwhile: the answer is dropped
        saveRmem(r.id, rmem); for (const id of Object.keys(x.facts)) if (x.facts[id].length) withMem(id, m => x.facts[id].forEach(t => Memory.addRoomFact(m, t, r)));
      }
      saveCards(); renderHead();
    } catch (e) { /* background work never blocks the chat */ }
    roomBusy = false;
  }
  function removeEmpty(target, mode, keep) {
    if (mode === 'send' || mode === 'open') Core.deleteMsg(msgs, target.id);
    else if (mode === 'regen') { target.versions.pop(); target.v = Math.max(0, target.versions.length - 1); }
    else if (mode === 'goon') Core.editMsg(target, keep);
  }
  function sendText() {
    const t = $('txt').value.trim();
    if (busy) { if (talking && t) { talking.after = t; $('txt').value = ''; $('txt').style.height = '42px'; } if (talking) talking.stop = true; busy.ctl.abort(); return; }
    if (!t) return;
    $('txt').value = ''; $('txt').style.height = '42px'; sendUser(t);
  }
  function sendUser(t, pic) {
    if (busy) return;
    const m = Core.newMsg('user', t); if (pic) m.pic = pic;
    msgs.push(m); saveChat();
    const rem = Memory.detectRemember(t), rr = room();
    if (rr) { if (rem) rr.members.forEach(id => withMem(id, m => Memory.addRoomFact(m, rem, rr, true))); }   // said before all of them: all of them remember
    else { if (rem) Memory.addFact(mem, rem, true); mem.userSinceFacts = (mem.userSinceFacts || 0) + 1; saveMem(); }
    const cl = Memory.crisisLine(ls, t); if (cl) crisisNote = cl;
    if (Memory.crisis(t) || Memory.unwell(t)) { m.calm = true; saveChat(); }   // a hurt or a quarrel is dropped at once
    run('send', rem);
  }

  // ---------- message actions ----------
  const U2 = () => window.GenieUI || {};
  function msgAction(a, id) {
    if (a === 'earlier') { shown += 120; return renderLog(); }
    if (a === 'pcancel' || a === 'pretry' || a === 'pdel') return U2().pendAction && U2().pendAction(a, id);
    if (a === 'outfit') { notes = []; renderLog(); return U2().drawOutfit && U2().drawOutfit(); }
    if (a === 'think') { openThought = openThought === id ? '' : id; return renderLog(); }
    if (a === 'crisisx') { crisisNote = ''; return renderLog(); }
    const m = msgs.find(x => x.id === id); if (!m || busy) return;
    if (a === 'del') { if (m.pic && window.GenieUI && GenieUI.onPicDelete) GenieUI.onPicDelete(m.pic); (m.series || []).forEach(x => x !== m.pic && GenieUI.onPicDelete && GenieUI.onPicDelete(x)); Core.deleteMsg(msgs, id); saveChat(); renderLog(); }
    else if (a === 'copy') { try { navigator.clipboard.writeText(Core.textOf(m)); } catch (e) {} note('Copied.'); }
    else if (a === 'pin' && m.book && window.GenieUI && GenieUI.pinPassage) GenieUI.pinPassage(m);
    else if (a === 'pin') { const f = Memory.addFact(mem, Core.textOf(m).replace(/\s+/g, ' '), true); saveMem(); note(f ? 'Pinned to memory.' : 'Could not pin that.', !f); }
    else if (a === 'prev' || a === 'next') { Core.swipe(m, a === 'next' ? 1 : -1); saveChat(); renderLog(); }
    else if (a === 'regen') run('regen');
    else if (a === 'goon') run('goon');
    else if (a === 'edit') {
      const row = document.querySelector(`[data-row="${id}"] .bub`); if (!row) return;
      row.innerHTML = `<textarea id="edt" style="min-height:90px">${esc(Core.textOf(m))}</textarea><div class="btns"><button class="pri" id="edok">Save</button><button id="edno">Cancel</button></div>`;
      $('edok').onclick = () => { const t = $('edt').value.trim(); if (t && Core.checkText(t).ok) { Core.editMsg(m, t); saveChat(); renderLog(); } else note('That text is empty or not allowed.', true); };
      $('edno').onclick = () => renderLog();
    }
  }

  // ---------- sheets ----------
  const sheet = html => { $('sheetbox').innerHTML = html; $('sheet').classList.add('on'); $('sheetbox').scrollTop = 0; };
  const closeSheet = () => { $('sheet').classList.remove('on'); renderAll(); };
  const say = (t, bad) => { const e = $('say'); if (e) { e.textContent = t; e.style.color = bad ? 'var(--bad)' : 'var(--good)'; } };
  const num = (id, d) => Number($(id).value) || d;

  function settingsSheet() {
    const lo = Core.localOf(st), m = models.find(x => x.id === st.model);
    const sel = (v, cur, l) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${l}</option>`;
    sheet(`<div class="btns"><button id="x">← Back</button></div><h3>AI</h3>
      <label class="f">Provider</label><select id="s-prov">${sel('stub', st.provider, 'Test stub (free, canned replies)')}${sel('openrouter', st.provider, 'OpenRouter (your key)')}${sel('local', st.provider, 'Your PC (KoboldCpp, LM Studio, Ollama)')}</select>
      <div id="s-or" ${st.provider === 'openrouter' ? '' : 'hidden'}>
        <label class="f">OpenRouter API key</label><input id="s-key" type="password" autocomplete="off" value="${esc(getKey())}" placeholder="sk-or-…">
        <div class="btns"><button id="s-sd">Use SpaceDream's key</button></div>
        <p class="hint">Stored only on this device, never in an export file.</p>
        <label class="f">Model</label><input id="s-model" list="s-models" value="${esc(st.model)}">
        <datalist id="s-models">${models.map(x => `<option value="${esc(x.id)}">${esc(x.name)} · $${x.inPerM.toFixed(2)}/$${x.outPerM.toFixed(2)} per 1M</option>`).join('')}</datalist>
        <p class="hint" id="s-price">${m ? `$${m.inPerM.toFixed(2)} in / $${m.outPerM.toFixed(2)} out per 1M tokens` : 'Default: a cheap chat model. Load the list to see prices.'}</p>
        <div class="btns"><button id="s-load">${models.length ? `Reload models (${models.length})` : 'Load model list'}</button></div>
        <label class="f">Model for 18+ scenes (optional)</label><input id="s-smodel" list="s-models" value="${esc(st.sceneModel || '')}" placeholder="empty: the same model">
        <p class="hint">Empty: the main model answers everywhere. If set, it is used only during an intimate scene (Companion / Roleplay, 18+ on).</p>
        <label class="f">Daily spending limit, USD</label><input id="s-limit" type="number" min="0" step="0.1" value="${esc(st.dailyLimit)}">
        <p class="hint">Spent today: $${(Core.spendDay(ls).usd || 0).toFixed(4)} ${esc(Core.spendByKind(ls))}</p>
      </div>
      <div id="s-lo" ${st.provider === 'local' ? '' : 'hidden'}>
        <label class="f">Program</label><select id="s-lapp">${Object.entries(Core.LOCAL.apps).map(([k, a]) => sel(k, lo.app, esc(a.name))).join('')}</select>
        <label class="f">Address (a tunnel https address works from the phone)</label><input id="s-url" value="${esc(lo.url)}">
        <p class="hint" id="s-lhint">${esc(Core.LOCAL.apps[lo.app].cors)}</p>
        <label class="f">API token (only if the server asks)</label><input id="s-ltok" type="password" autocomplete="off" value="${esc(getTok())}">
        <label class="f">Model</label><input id="s-lmodel" list="s-lmodels" value="${esc(st.localModel || '')}" placeholder="empty: the first the server offers">
        <datalist id="s-lmodels">${localList.map(x => `<option value="${esc(x)}">`).join('')}</datalist>
        <label class="c"><input type="checkbox" id="s-think" ${st.localThink ? 'checked' : ''}>Let the model think before answering (slower)</label>
        <p class="hint">Load the model with a context of ${Core.LOCAL.context} or more.</p>
        <div class="btns"><button id="s-check">Check and load models</button></div>
      </div>
      <label class="c"><input type="checkbox" id="s-stream" ${st.stream !== false ? 'checked' : ''}>Show her reply as it is written (streaming)</label>
      <div class="btns"><button class="pri" id="s-save">Save</button><button id="s-test">Test connection</button></div>
      <h3>Chat</h3>
      <label class="f">Your name</label><input id="s-user" value="${esc(st.userName)}" placeholder="how she calls you">
      <label class="f">Her reply language</label><select id="s-lang">${sel('auto', st.replyLang, 'Auto (the language you write in)')}${sel('uk', st.replyLang, 'Українська')}${sel('ru', st.replyLang, 'Русский')}${sel('en', st.replyLang, 'English')}</select>
      <label class="f">When you come back after 6+ hours</label><select id="s-greets">${sel('off', st.greetsOnOpen || 'off', 'She waits for you to write')}${sel('on', st.greetsOnOpen || 'off', 'She writes one short line first')}</select>
      <label class="f">Her thoughts</label><select id="s-thoughts">${sel('off', st.thoughts || 'off', 'Hidden')}${sel('show', st.thoughts || 'off', 'Show a 💭 under her replies (her mood and private thought)')}</select>
      <label class="c"><input type="checkbox" id="s-adult" ${st.adult ? 'checked' : ''}><span>Adult content (18+). I confirm I am 18 or older.<br><span class="hint">Minors, bestiality, incest, non-consent and real people are always blocked, in every mode.</span></span></label>
      <div class="msgline" id="say"></div>
      <h3>Memory</h3>${memSettingsHTML()}
      <h3>Pictures</h3><div class="btns"><button id="s-pics">Picture settings</button><button id="s-faces">Faces and looks</button></div>
      <h3>Data</h3>
      <div class="btns"><button id="s-exp">Export chat and characters</button><button id="s-imp">Import</button><button id="s-clear">Clear this chat</button></div>
      <input type="file" id="s-file" accept=".genie,.json,application/json" hidden>
      <p class="hint">Export holds characters and chat, never keys. Genie ${esc(Core.BUILD)}</p>`);
    const prov = () => $('s-prov').value;
    $('x').onclick = closeSheet;
    $('s-prov').onchange = () => { $('s-or').hidden = prov() !== 'openrouter'; $('s-lo').hidden = prov() !== 'local'; };
    $('s-lapp').onchange = e => { const A = Core.LOCAL.apps[e.target.value], u = $('s-url'); if (!u.value.trim() || Object.values(Core.LOCAL.apps).some(x => x.url === u.value.trim())) u.value = A.url; $('s-lhint').textContent = A.cors; };
    $('s-model').onchange = e => { const x = models.find(y => y.id === e.target.value); $('s-price').textContent = x ? `$${x.inPerM.toFixed(2)} in / $${x.outPerM.toFixed(2)} out per 1M tokens` : ''; };
    $('s-sd').onclick = () => { const k = ls.getItem('spacedream.apikey'); if (k) { $('s-key').value = k; say('SpaceDream\'s key copied. Tap Save.'); } else say('No SpaceDream key found on this device.', true); };
    $('s-load').onclick = async () => { say('Loading models…'); try { const keep = readForm(); models = (await Core.listOpenRouterModels()).sort((a, b) => a.inPerM + a.outPerM - b.inPerM - b.outPerM); st = keep.st; settingsSheet(); $('s-key').value = keep.key; say(`Loaded ${models.length} models, cheapest first.`); } catch (e) { say(e.message, true); } };
    $('s-check').onclick = async () => { const f = readForm(), L = Core.localOf(f.st); say('Asking ' + Core.LOCAL.apps[L.app].name + '…'); try { localList = await Core.localModels({ app: L.app, url: L.url, token: f.tok }); $('s-lmodels').innerHTML = localList.map(x => `<option value="${esc(x)}">`).join(''); say(localList.length ? 'Models: ' + localList.slice(0, 6).join(', ') : 'It answers, but offers no model.', !localList.length); } catch (e) { say(e.message, true); } };
    $('s-test').onclick = async () => { const f = readForm(); say('Testing…'); try { const r = await Core.makeLLM(f.st, { key: f.key, token: f.tok }).complete([{ role: 'system', content: 'Reply with one word: ready' }, { role: 'user', content: 'ping' }], { maxTokens: 8, temperature: 0 }); Core.addSpend(ls, r.cost, 'other'); say('Connected: ' + String(r.text).slice(0, 40)); } catch (e) { say(e.message, true); } };
    $('s-save').onclick = () => {
      const f = readForm();
      if (f.st.adult && !st.adult && !adultAsk) { adultAsk = true; say('Tap Save again to confirm you are 18 or older.', true); setTimeout(() => adultAsk = false, 6000); return; }
      adultAsk = false; st = f.st; setSecret('genie.apikey', f.key); setSecret('genie.localtoken', f.tok); saveSettings(); renderHead(); say('Saved.');
    };
    const memPrice = () => { const f = readMem(), m = models.find(x => x.id === ($('s-model').value || st.model)), e = Memory.estimate(f, { provider: $('s-prov').value, length: st.length }, m), L = Memory.MEM_LEVELS[f.level];
      $('m-lab').textContent = L.label; $('m-cost').textContent = `${L.label}: about ${e.tokens} tokens of memory per reply. ` + (e.free ? 'Free with the stub or your PC.' : m ? `≈ $${e.usd.toFixed(5)} per reply (≈ $${e.cached.toFixed(5)} with the provider's prompt cache).` : 'Load the model list to see the price.'); };
    for (const id of ['m-level', 'm-recent', 'm-recall', 'm-share', 'm-trig', 'm-chunk', 'm-jmax']) $(id).oninput = memPrice;
    $('s-prov').addEventListener('change', memPrice); $('s-model').addEventListener('change', memPrice); memPrice();
    $('m-defaults').onclick = () => { const d = Memory.memDefaults(); d._v = 1; st.memory = d; saveSettings(); settingsSheet(); };
    $('s-pics').onclick = () => window.GenieUI.picSettings(); $('s-faces').onclick = () => window.GenieUI.facesSheet();
    $('s-exp').onclick = exportFile; $('s-imp').onclick = () => $('s-file').click();
    $('s-file').onchange = e => importFile(e.target.files[0]);
    $('s-clear').onclick = () => { if ($('s-clear').dataset.sure) { msgs = []; saveChat(); closeSheet(); } else { $('s-clear').dataset.sure = 1; $('s-clear').textContent = 'Tap again to clear'; } };
  }
  const MLV = Object.keys(Memory.MEM_LEVELS);
  function memSettingsHTML() {
    const m = st.memory, e = Memory.memEff(m), lv = Math.max(0, MLV.indexOf(m.level));
    return `<label class="f">Memory per reply: <b id="m-lab">${Memory.MEM_LEVELS[MLV[lv]].label}</b></label><input type="range" id="m-level" min="0" max="3" value="${lv}">
      <p class="hint">Light remembers least and costs least; Max the most. It never goes above the model's context.</p><p class="hint" id="m-cost"></p>
      <details><summary>Advanced</summary>
        <label class="f">Recent messages sent word for word (6-40; empty = by level)</label><input id="m-recent" type="number" min="6" max="40" value="${m.recent || ''}" placeholder="${e.recent}">
        <label class="f">Recalled fragments from old talks (0-12; empty = by level, 0 = off)</label><input id="m-recall" type="number" min="0" max="12" value="${m.recall == null ? '' : m.recall}" placeholder="${e.recall}">
        <label class="f">Share of memory for facts, % (5-50)</label><input id="m-share" type="number" min="5" max="50" value="${Math.round(m.factsShare * 100)}">
        <label class="f">Summarize when this many messages wait (10-60)</label><input id="m-trig" type="number" min="10" max="60" value="${m.sumTrigger}">
        <label class="f">Messages in one summary (6-40)</label><input id="m-chunk" type="number" min="6" max="40" value="${m.sumChunk}">
        <label class="f">Journal entries at once (0-6)</label><input id="m-jmax" type="number" min="0" max="6" value="${m.journalsMax}">
      </details>
      <label class="c"><input type="checkbox" id="m-bg" ${m.background ? 'checked' : ''}>Background memory work (summaries and facts; costs a little, counted as «memory»)</label>
      <label class="f">Model for it (empty: the chat model; a cheaper one is fine)</label><input id="m-bgmodel" list="s-models" value="${esc(m.bgModel)}">
      <div class="btns"><button id="m-defaults">Restore memory defaults</button></div>`;
  }
  function readMem() {
    const v = id => $(id).value.trim(), n = (id, lo, hi, d) => Math.min(hi, Math.max(lo, Number(v(id)) || d));
    return { _v: 1, level: MLV[Number($('m-level').value)] || 'normal', recent: v('m-recent') === '' ? null : n('m-recent', 6, 40, 16), recall: v('m-recall') === '' ? null : n('m-recall', 0, 12, 0),
      factsShare: n('m-share', 5, 50, 20) / 100, sumTrigger: n('m-trig', 10, 60, 24), sumChunk: n('m-chunk', 6, 40, 16), levelMax: st.memory.levelMax, mergeN: st.memory.mergeN, factEvery: st.memory.factEvery,
      journalsMax: Number(v('m-jmax')) >= 0 && v('m-jmax') !== '' ? n('m-jmax', 0, 6, 3) : 3, background: $('m-bg').checked, bgModel: v('m-bgmodel') };
  }
  function readForm() {
    const n = Object.assign({}, st, { provider: $('s-prov').value, model: ($('s-model').value || '').trim() || Core.CFG.defaultModel, sceneModel: ($('s-smodel').value || '').trim(),
      localApp: $('s-lapp').value, localUrl: $('s-url').value.trim(), localModel: $('s-lmodel').value.trim(), localThink: $('s-think').checked, stream: $('s-stream').checked,
      dailyLimit: Math.max(0, Number($('s-limit').value) || 0), userName: $('s-user').value.trim().slice(0, 40), replyLang: $('s-lang').value, greetsOnOpen: $('s-greets').value, thoughts: $('s-thoughts').value, adult: $('s-adult').checked });
    n.memory = readMem();
    return { st: n, key: $('s-key').value.trim(), tok: $('s-ltok').value.trim() };
  }

  // ---------- export / import ----------
  function exportFile() {
    const chat = {}; for (const c of cards) chat[c.id] = c.id === active ? msgs : jget('genie.chat.' + c.id, []);
    const blob = new Blob([JSON.stringify(Core.exportData({ cards, chat }))], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'genie-' + new Date().toISOString().slice(0, 10) + '.genie'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    say('Exported.');
  }
  async function importFile(f) {
    if (!f) return;
    const r = Core.importData(await f.text());
    if (r.error) return say(r.error, true);
    const replace = confirm(`Found ${r.cards.length} character(s). OK = replace what is here, Cancel = merge.`);
    if (replace) cards = r.cards.slice(); else for (const c of r.cards) { const i = cards.findIndex(x => x.id === c.id); if (i >= 0) cards[i] = c; else cards.push(c); }
    if (!cards.length) cards = [jinCharacter()];
    for (const c of r.cards) ls.setItem('genie.chat.' + c.id, JSON.stringify(r.chat[c.id] || []));
    if (!cards.some(c => c.id === active)) active = cards[0].id;
    saveCards(); loadChat(); say(`Imported ${r.cards.length} character(s)` + (r.skipped.length ? `; skipped: ${r.skipped.join(', ')}` : '') + '.'); renderAll();
  }

  // ---------- character editor ----------
  const FIELDS = [['name', 'Name', 1], ['age', 'Age (18+)', 1], ['looks', 'Looks (body and face)', 3], ['appearance', 'Usual clothes', 3], ['backstory', 'Who she is', 8], ['keyMemories', 'Key memories (always in her mind)', 5],
    ['directive', 'Response style', 4], ['example', 'Example messages', 5], ['user', 'How she sees you', 3], ['whims', 'Her whims: one per line, one is on her mind each day (optional)', 5]];
  const SLIDERS = [['warmth', 'Warmth'], ['playfulness', 'Playfulness'], ['sensuality', 'Sensuality'], ['initiative', 'Initiative'], ['depth', 'Depth'], ['will', 'Willfulness'], ['boldness', 'Boldness (7+: she acts first, physically)'], ['talk', 'Talkativeness (how long she speaks)']];
  const slideOf = (c, k) => (k === 'talk' ? Core.talkOf(c) : (c.sliders || {})[k] ?? (k === 'will' ? 6 : 5));
  // ---------- several characters ----------
  async function switchCard(id) {
    if (busy || !cards.some(c => c.id === id) && !rooms.some(r => r.id === id)) return;
    active = id; speaker = look = null; saveCards(); notes = []; crisisNote = ''; shown = 120; await loadChat();
    if (window.GenieUI && GenieUI.reloadPics) await GenieUI.reloadPics();
    greet(); renderAll();
  }
  function greet() { const g = !room() && !msgs.length && Core.greetingOf(card(), st); if (g) { msgs.push(Core.newMsg('assistant', g)); saveChat(); } }
  // the talk with the fiery card of 0.16 (nothing before its release), offered once to Marisol; messages with pictures stay with whose face is on them
  const FIRE_FROM = Date.parse('2026-12-16T14:26:48Z'), movable = m => m.t >= FIRE_FROM && !m.pic && !m.series && !m.pending && !m.book;
  async function moveFire() {
    const from = ls.getItem('genie.firemove'); if (!from || busy) return 0;
    if (active !== from) await switchCard(from);
    const take = msgs.filter(movable); msgs = msgs.filter(m => !movable(m)); saveChat();
    const hist = ((await histLoad('marisol')) || []).length; ls.removeItem('genie.firemove');
    if (!hist) ls.removeItem('genie.chat.marisol');
    await switchCard('marisol'); if (msgs.length === 1 && msgs[0].role === 'assistant' && take.length) msgs = [];   // her greeting makes room for the real start
    msgs = msgs.concat(take).sort((a, b) => a.t - b.t); saveChat(); renderAll(); return take.length;
  }
  function cardsSheet(msg) {
    const fm = ls.getItem('genie.firemove'), fireN = !fm || !cards.some(c => c.id === fm) || !cards.some(c => c.id === 'marisol') ? 0 : (fm === active ? msgs : jget('genie.chat.' + fm, [])).filter(movable).length, fmName = fireN ? cards.find(c => c.id === fm).name : '';
    const gone = Object.keys(BUILTIN).filter(id => !cards.some(c => c.id === id));
    sheet(`<div class="btns"><button id="x">← Back</button></div><h3>Characters</h3>
      <p class="hint">One is active at a time. Each has her own chat, memory and pictures.</p>
      <div class="btns"><button id="lg-40">⬇ Log: last 40</button><button id="lg-all">⬇ Whole chat</button><button id="lg-copy">📋 Copy last 40</button></div>
      ${fireN ? `<div class="slotmove"><b>Marisol is here now, and ${esc(fmName)} is herself again.</b><p class="hint">Your fiery talk with ${esc(fmName)} (${fireN} messages since 0.16) can go to Marisol. Pictures and ${esc(fmName)}'s memory stay.</p><div class="btns"><button class="pri" id="cd-move">Give it to Marisol</button><button id="cd-keep">Leave it</button></div></div>` : ''}
      <div class="slots">${cards.map(c => `<div class="slot${c.id === active ? ' on' : ''}"><div class="sface" data-sw="${c.id}" role="button" aria-label="Talk to ${esc(c.name)}">${face(c) ? `<img src="${face(c)}" alt="">` : esc((c.name || '?')[0])}</div><b>${esc(c.name)}, ${esc(c.age)}</b><span class="hint">${c.id === active ? 'with you now' : esc(c.tag || '')}</span>
        <div class="sact"><button data-dup="${c.id}" title="Duplicate">⧉</button>${cards.length > 1 ? `<button data-rmc="${c.id}" title="Delete">🗑</button>` : ''}</div></div>`).join('')}
        ${gone.map(id => `<div class="slot"><div class="sface off" data-back="${id}" role="button">${AVATARS[id] ? `<img src="${AVATARS[id].face}" alt="">` : esc(BUILTIN[id]().name[0])}</div><b>${esc(BUILTIN[id]().name)}</b><span class="hint">tap to bring her back</span></div>`).join('')}
        <div class="slot"><button class="sface" id="cd-new" title="New character">＋</button><b>New character</b><span class="hint">empty slot</span></div></div>${roomsBlock()}<div class="msgline" id="say">${esc(msg || '')}</div>`);
    $('x').onclick = closeSheet;
    $('lg-40').onclick = () => saveLog(40); $('lg-all').onclick = () => saveLog(0);
    $('lg-copy').onclick = async () => { const l = chatLog(40); if (!l) return say('This chat is empty.', true); try { await navigator.clipboard.writeText(l); $('lg-copy').textContent = '✓ Copied'; say('Copied. Paste it where you need it.'); } catch (e) { say('The browser did not let me copy. Use the file.', true); } };
    if ($('rm-new')) $('rm-new').onclick = () => {
      const ids = [...document.querySelectorAll('.rm-pick:checked')].map(x => x.value);
      const r = ids.length === 2 && Rooms.newRoom(ids.map(i => cards.find(c => c.id === i).name).join(' & '), ids);
      if (!r) return say('Tick exactly two.', true);
      rooms.push(r); saveCards(); switchCard(r.id).then(closeSheet);
    };
    $('cd-new').onclick = () => { const n = Core.blankCard(); cards.push(n); saveCards(); switchCard(n.id).then(characterSheet); };
    if (fireN) { $('cd-move').onclick = async () => { const n = await moveFire(); cardsSheet(n + ' messages moved. You are with Marisol now.'); }; $('cd-keep').onclick = () => { ls.removeItem('genie.firemove'); cardsSheet(); }; }
    $('sheetbox').onclick = async e => { const b = e.target.closest('button, [data-sw], [data-back]'); if (!b) return; const d = b.dataset;
      if (d.back) { const n = BUILTIN[d.back](); cards.push(n); if (n.outfits) ls.setItem('genie.wardrobe.' + n.id, JSON.stringify(starterWardrobe(n))); saveCards(); return cardsSheet(n.name + ' is back.'); }
      if (d.rmr) { if (b.dataset.sure) { await deleteRoom(d.rmr); cardsSheet('Room deleted.'); } else { b.dataset.sure = 1; b.textContent = 'Sure?'; } return; }
      if (d.sw) { await switchCard(d.sw); closeSheet(); }
      if (d.dup) { const n = Core.duplicateCard(cards.find(c => c.id === d.dup)); cards.push(n); saveCards(); cardsSheet('Duplicated: the copy has its own empty chat and memory.'); }
      if (d.rmc) { if (b.dataset.sure) { await deleteCard(d.rmc); cardsSheet('Deleted.'); } else { b.dataset.sure = 1; b.textContent = 'Sure?'; } } };
  }
  async function deleteRoom(id, quiet) {   // the room's chat goes; the members, their own chats and memories stay
    rooms = rooms.filter(r => r.id !== id); ls.removeItem('genie.chat.' + id); ls.removeItem('genie.mem.' + id);
    await idbDo('readwrite', store => { const r = store.index('card').getAllKeys(id); r.onsuccess = () => r.result.forEach(k => store.delete(k)); });
    if (active === id) { active = cards[0].id; speaker = look = null; saveCards(); if (!quiet) { await loadChat(); renderAll(); } } else saveCards();
  }
  const nameOf = m => { const r = room(); return m.role === 'user' ? (st.userName || 'You') : ((r && cards.find(c => c.id === Rooms.whoOf(m, r))) || card()).name; };
  // a text log of the open chat (src/chatlog.js): no keys, memories or private thoughts
  function chatLog(last) {
    if (!msgs.some(m => !m.pending)) return '';
    const r = room();
    return ChatLog.text({ msgs, st, last, title: r ? r.name : card().name, spend: r && r.spend, nameOf });
  }
  function saveLog(last) {
    const l = chatLog(last); if (!l) return say('This chat is empty.', true);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + l], { type: 'text/plain;charset=utf-8' })); a.download = ChatLog.fileName(room() ? room().name : card().name);
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); say('Saved to Downloads: ' + a.download);
  }
  const roomsBlock = () => `<h3>Rooms</h3><p class="hint">One chat with two of them. Each stays herself: her own card, memory and clothes. They answer when named; otherwise the one you spoke to last, and after two replies in a row it is the other one’s turn. How often the second one joins is set in the chat, above the input. Both remember what happened in the room, also in their own chats; what you tell one of them alone stays with her.</p>
    <div class="slots">${rooms.map(r => `<div class="slot${r.id === active ? ' on' : ''}"><div class="sface" data-sw="${r.id}" role="button">${Rooms.membersOf(r, cards).map(c => face(c) ? `<img src="${face(c)}" alt="" style="width:50%;height:50%">` : esc(c.name[0])).join('')}</div><b>${esc(r.name)}</b><span class="hint">${r.id === active ? 'with you now' : esc(Rooms.membersOf(r, cards).map(c => c.name).join(' + '))}</span><div class="sact"><button data-rmr="${r.id}" title="Delete the room">🗑</button></div></div>`).join('')}</div>
    ${cards.length > 1 ? `<label class="f">New room: tick two</label><div>${cards.map(c => `<label style="margin-right:12px"><input type="checkbox" class="rm-pick" value="${c.id}"> ${esc(c.name)}</label>`).join('')}</div><div class="btns"><button id="rm-new">Make the room</button></div>` : ''}`;
  async function deleteCard(id) {
    if (cards.length < 2) return;
    for (const r of rooms.filter(r => r.members.includes(id))) await deleteRoom(r.id, true);
    cards = cards.filter(c => c.id !== id); ls.removeItem('genie.chat.' + id); ls.removeItem('genie.mem.' + id); ls.removeItem('genie.wear.' + id); ls.removeItem('genie.worn.' + id); ls.removeItem('genie.wardrobe.' + id);
    await idbDo('readwrite', store => { const r = store.index('card').getAllKeys(id); r.onsuccess = () => r.result.forEach(k => store.delete(k)); });
    if (window.GenieUI && GenieUI.wipePics) await GenieUI.wipePics(id);
    if (active === id) await switchCard(cards[0].id); else saveCards();
  }
  function characterSheet() {
    const c = card();
    sheet(`<div class="btns"><button id="x">← Back</button></div><h3>Character</h3>
      <p class="hint">Write {name} and {user} instead of names: renaming her is one field. She is always an adult.</p>
      <details><summary>Paste a Kindroid card</summary><textarea id="c-paste" rows="5" placeholder="Backstory: …&#10;Key Memories: …&#10;Response Directive: …&#10;Example Message: …"></textarea><div class="btns"><button id="c-fill">Fill the fields</button></div></details>
      ${FIELDS.map(([k, l, r]) => `<label class="f">${l}</label>` + (r === 1 ? `<input id="c-${k}" value="${esc(c[k])}">` : `<textarea id="c-${k}" rows="${r}">${esc(c[k])}</textarea>`)).join('')}
      <h3>Temperament</h3>${SLIDERS.map(([k, l]) => `<label class="f">${l}: <span id="v-${k}">${slideOf(c, k)}</span></label><input type="range" id="c-${k}" min="0" max="10" value="${slideOf(c, k)}">`).join('')}
      <div class="msgline" id="say"></div>
      <div class="btns"><button class="pri" id="c-save">Save</button>${BUILTIN[c.id] ? `<button id="c-reset">Reset to default ${esc(BUILTIN[c.id]().name)}</button>` : ''}</div>`);
    $('x').onclick = closeSheet;
    $('c-fill').onclick = () => { const r = Core.parseKindroidText($('c-paste').value || ''), ks = Object.keys(r); for (const k of ks) if ($('c-' + k)) $('c-' + k).value = r[k]; say(ks.length ? `Filled ${ks.length} field(s). Check them and tap Save.` : 'No known headings found in the text.', !ks.length); };
    for (const [k] of SLIDERS) $('c-' + k).oninput = e => { $('v-' + k).textContent = e.target.value; };
    $('c-save').onclick = () => {
      const n = Object.assign({}, c, { sliders: {} });
      for (const [k, , r] of FIELDS) n[k] = r === 1 ? $('c-' + k).value.trim() : $('c-' + k).value;
      if (!n.whims) delete n.whims;
      n.age = Number(n.age); for (const [k] of SLIDERS) n.sliders[k] = Number($('c-' + k).value);
      const errs = Core.validateCharacter(n);
      if (errs.length) return say(errs.join(' '), true);
      cards[cards.indexOf(c)] = n; saveCards(); say('Saved.'); renderHead();
    };
    if ($('c-reset')) $('c-reset').onclick = () => { if ($('c-reset').dataset.sure) { cards[cards.indexOf(c)] = Object.assign(BUILTIN[c.id](), c.faceId ? { faceId: c.faceId } : {}); saveCards(); characterSheet(); } else { $('c-reset').dataset.sure = 1; $('c-reset').textContent = 'Tap again to reset'; } };
  }

  // ---------- memory screen ----------
  let memQ = '';
  function memSheet() {
    const c = card(), sums = Memory.sortedSummaries(mem), rr = room(), rmem = rr && rmemOf(rr.id), rsums = rr ? Memory.sortedSummaries(rmem) : [];
    const day = t => new Date(t).toISOString().slice(0, 10);
    sheet(`<div class="btns"><button id="x">← Back</button></div>${rr ? `<h3>This room: ${esc(rr.name)}</h3><p class="hint">What happened here and how they get along. All of them know it; nobody outside the room does.</p>
      <select id="rb-stage">${rmem.between ? '' : '<option value="">not formed yet</option>'}${Memory.BETWEEN.map((n, i) => `<option value="${i}" ${rmem.between && rmem.between.stage === i ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <textarea id="rb-note" rows="2" placeholder="How they get along (1-2 sentences)">${esc(rmem.between ? rmem.between.note : '')}</textarea>
      ${rsums.map(x => `<div class="item"><div style="flex:1;font-size:13px"><small class="hint">${day(x.from)} – ${day(x.to)} · ${x.n} messages</small><br>${esc(x.text)}</div><button data-rsd="${x.id}">🗑</button></div>`).join('') || '<p class="hint">No summaries yet: the first one comes after about 25 messages.</p>'}
      <h3 style="margin-top:22px">Only ${esc(c.name)}</h3><p class="hint">Her own memory. Tap another portrait in the chat to see the other one’s.</p>` : ''}<h3>Key memories</h3>
      <p class="hint">Always in her mind. Use {name} and {user}.</p><textarea id="k-text" rows="6">${esc(c.keyMemories)}</textarea><div class="btns"><button id="k-save">Save key memories</button></div>
      <h3>Facts (${mem.facts.length})</h3><p class="hint">📌 pinned facts are always in her mind; others come up when they fit the talk.</p>
      ${mem.facts.map(f => `<div class="item">${f.room ? `<small class="hint" title="From the room ${esc(f.room)}">👥</small>` : ''}<input data-fe="${f.id}" value="${esc(f.text)}"><button data-fp="${f.id}">${f.pinned ? '📌' : '📍'}</button><button data-fd="${f.id}">🗑</button></div>`).join('') || '<p class="hint">Nothing yet.</p>'}
      <div class="item"><input id="f-new" placeholder="Add a fact"><button id="f-add">+</button></div>
      <h3>Relationship</h3><p class="hint">How she sees the two of you. She updates it herself from what happens between you; you can correct it.${mem.bond ? '' : ' Not formed yet.'}</p>
      <select id="b-stage">${Memory.BOND_STAGES.map((n, i) => `<option value="${i}" ${(mem.bond ? mem.bond.stage : 0) === i ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <textarea id="b-note" rows="2" placeholder="How she sees the two of you now (1-2 sentences)">${esc(mem.bond ? mem.bond.note : '')}</textarea>
      ${(mem.bond ? mem.bond.threads : []).map((t, i) => `<div class="item"><input data-bt="${i}" value="${esc(t)}"><button data-bd="${i}">🗑</button></div>`).join('')}
      ${(mem.bond ? mem.bond.threads.length : 0) < Memory.BOND_THREADS ? '<div class="item"><input id="b-new" placeholder="Add an unfinished thing (a promise, a topic to return to)"><button id="b-add">+</button></div>' : ''}
      <div class="btns"><button id="b-reset">Reset relationship</button></div>
      <h3>Journals (${mem.journals.length})</h3><p class="hint">Text that appears only when one of its keywords is in the talk.</p>
      ${mem.journals.map(j => `<div class="item"><div style="flex:1"><input data-jk="${j.id}" value="${esc(j.keys.join(', '))}" placeholder="keywords, separated by commas"><textarea data-jt="${j.id}" rows="2">${esc(j.text)}</textarea></div><button data-jo="${j.id}">${j.enabled === false ? '○' : '●'}</button><button data-jd="${j.id}">🗑</button></div>`).join('')}
      <div class="item"><div style="flex:1"><input id="j-keys" placeholder="New journal: keywords, separated by commas"><textarea id="j-text" rows="2" placeholder="Text"></textarea></div><button id="j-add">+</button></div>
      <h3>Summaries (${sums.length})</h3><p class="hint">Made in the background from older talks. Delete one that is wrong.</p>
      ${sums.map(x => `<div class="item"><div style="flex:1;font-size:13px"><small class="hint">level ${x.level} · ${day(x.from)} – ${day(x.to)} · ${x.n} messages</small><br>${esc(x.text)}</div><button data-sd="${x.id}">🗑</button></div>`).join('') || '<p class="hint">Nothing yet.</p>'}
      <h3>Search the whole history (${msgs.length} messages)</h3><input id="h-q" value="${esc(memQ)}" placeholder="find any old message"><div id="h-res"></div>
      <div class="msgline" id="say"></div>
      <h3>Forget</h3><div class="btns"><button id="forget">${rr ? 'Forget everything about this room' : 'Forget everything about this character'}</button></div><p class="hint">${rr ? 'Wipes the chat and the memory of this room, and the 👥 facts both took from it. Their own chats and memories stay.' : "Wipes this character's chat, history, facts, journals and summaries from this device."}</p>`);
    $('x').onclick = closeSheet;
    const again = () => { const y = $('sheetbox').scrollTop; memSheet(); $('sheetbox').scrollTop = y; };
    const rsave = fn => { const m = rmemOf(rr.id); fn(m); saveRmem(rr.id, m); rr.edit = (rr.edit || 0) + 1; saveCards(); };
    if (rr) { const set = () => { if ($('rb-stage').value === '' && !$('rb-note').value.trim()) return; const n = $('rb-note').value.trim().slice(0, 300); if (!Core.checkText(n).ok) return say('That text is not allowed.', true); rsave(m => { m.between = { stage: $('rb-stage').value === '' ? 2 : Number($('rb-stage').value), note: n }; }); say('Saved.'); }; $('rb-stage').onchange = set; $('rb-note').onchange = set; }
    $('k-save').onclick = () => { const n = Object.assign({}, c, { keyMemories: $('k-text').value }); const er = Core.validateCharacter(n); if (er.length) return say(er.join(' '), true); cards[cards.indexOf(c)] = n; saveCards(); say('Saved.'); };
    $('f-add').onclick = () => { if (!Memory.addFact(mem, $('f-new').value, true)) return say('Empty or not allowed.', true); saveMem(); again(); };
    const bondSet = o => { Memory.applyBond(mem, o); if (mem.bond && o.stage !== undefined) mem.bond.stage = Number(o.stage); saveMem(); };   // his own edit is never limited to one step
    $('b-stage').onchange = () => { bondSet({ stage: Number($('b-stage').value) }); say('Saved.'); };
    $('b-note').onchange = () => { bondSet({ note: $('b-note').value }); say('Saved.'); };
    if ($('b-add')) $('b-add').onclick = () => { const t = $('b-new').value.trim(); if (!t) return; Memory.applyBond(mem, { threads: [...(mem.bond ? mem.bond.threads : []), t] }); if (!mem.bond) mem.bond = { stage: Number($('b-stage').value), note: '', threads: [t] }; saveMem(); again(); };
    $('b-reset').onclick = () => { const b = $('b-reset'); if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again: she will form it anew'; return; } delete mem.bond; saveMem(); again(); };
    $('j-add').onclick = () => { const r = Memory.addJournal(mem, $('j-keys').value, $('j-text').value); if (r.error) return say(r.error, true); saveMem(); again(); };
    const sb = $('sheetbox'), by = (arr, id) => arr.find(x => String(x.id) === id);
    sb.onchange = e => { const d = e.target.dataset;
      if (d.fe) { const f = by(mem.facts, d.fe), t = e.target.value.trim().slice(0, 200); if (t && Core.checkText(t).ok) f.text = t; else e.target.value = f.text; }
      if (d.bt !== undefined && mem.bond) { const t = e.target.value.trim(); const l = mem.bond.threads.slice(); if (t) l[Number(d.bt)] = t; else l.splice(Number(d.bt), 1); Memory.applyBond(mem, { threads: l }); again(); }
      if (d.jk) by(mem.journals, d.jk).keys = e.target.value.split(',').map(x => x.trim()).filter(Boolean).slice(0, 6);
      if (d.jt) { const t = e.target.value.trim().slice(0, 600); const j = by(mem.journals, d.jt); if (t && Core.checkText(t).ok) j.text = t; else e.target.value = j.text; }
      saveMem(); };
    sb.onclick = e => { const b = e.target.closest('button'); if (!b) { const h = e.target.closest('[data-hit]'); if (h) jumpTo(Number(h.dataset.hit)); return; } const d = b.dataset;
      if (d.fp) { const f = by(mem.facts, d.fp); f.pinned = !f.pinned; saveMem(); again(); }
      if (d.bd !== undefined && mem.bond) { mem.bond.threads.splice(Number(d.bd), 1); saveMem(); again(); }
      if (d.fd) { mem.facts = mem.facts.filter(f => String(f.id) !== d.fd); saveMem(); again(); }
      if (d.jo) { const j = by(mem.journals, d.jo); j.enabled = j.enabled === false; saveMem(); again(); }
      if (d.jd) { mem.journals = mem.journals.filter(j => String(j.id) !== d.jd); saveMem(); again(); }
      if (d.rsd) { rsave(m => { m.summaries = m.summaries.filter(x => String(x.id) !== d.rsd); }); again(); }
      if (d.sd) { mem.summaries = mem.summaries.filter(x => String(x.id) !== d.sd); saveMem(); again(); }
      if (b.id === 'forget') { if (b.dataset.sure) forgetAll(); else { b.dataset.sure = 1; b.textContent = 'Tap again: this cannot be undone'; } } };
    const q = $('h-q'), find = () => { memQ = q.value; const r = Memory.search(msgs, memQ, 30);
      $('h-res').innerHTML = r.map(i => `<div class="hit" data-hit="${i}"><small>${day(msgs[i].t)} · ${msgs[i].role === 'user' ? 'you' : esc(c.name)}</small><br>${esc(Core.textOf(msgs[i]).slice(0, 160))}</div>`).join('') || (memQ.length > 1 ? '<p class="hint">Nothing found.</p>' : ''); };
    q.oninput = find; find();
  }
  function jumpTo(i) {
    const m = msgs[i]; if (!m) return;
    shown = Math.max(shown, msgs.length - i + 5); closeSheet();
    setTimeout(() => { const row = document.querySelector(`[data-row="${m.id}"]`); if (row) { row.scrollIntoView({ block: 'center' }); row.classList.add('flash'); setTimeout(() => row.classList.remove('flash'), 2500); } }, 50);
  }
  async function forgetAll() {
    const r = room(); msgs = []; crisisNote = ''; notes = [];
    if (r) { r.edit = (r.edit || 0) + 1; r.members.forEach(id => withMem(id, m => { m.facts = m.facts.filter(f => f.rid !== r.id); })); saveCards(); } else mem = Memory.newMemory();   // her own memory never goes with a room
    ls.removeItem('genie.chat.' + active); ls.removeItem('genie.mem.' + active);
    await idbDo('readwrite', store => { const r = store.index('card').getAllKeys(active); r.onsuccess = () => r.result.forEach(k => store.delete(k)); });
    cache.clear(); greet(); closeSheet();
  }

  // ---------- wiring ----------
  document.addEventListener('click', e => {
    const t = e.target;
    const w = t.closest && t.closest('#log [data-who]'); if (w) return focus(w.dataset.who);
    const a = t.closest && t.closest('[data-a]'); if (a) return msgAction(a.dataset.a, a.dataset.id);
    const md = t.closest && t.closest('[data-mode]'); if (md) { st.mode = md.dataset.mode; saveSettings(); return renderHead(); }
    if (t.closest && t.closest('[data-len]')) { const k = Object.keys(Core.LENGTHS); st.length = k[(k.indexOf(st.length) + 1) % k.length]; saveSettings(); return renderHead(); }
    if (t.closest && t.closest('[data-adult]')) return settingsSheet();
    if (t.closest && t.closest('#hface') && window.GenieUI && GenieUI.picView) return GenieUI.picView();
    if (t.closest && t.closest('#hface')) { const c = card(); if (AVATARS[c.id]) { GenieUI.zoom(AVATARS[c.id].ref); } return; }
  });
  $('hname').onclick = $('bwho').onclick = () => cardsSheet(); $('hname').style.cursor = 'pointer'; $('bmem').onclick = () => { syncLook(); memSheet(); }; $('bset').onclick = settingsSheet; $('bchar').onclick = () => { syncLook(); characterSheet(); }; $('send').onclick = sendText;
  $('txt').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !/Mobi|Android/i.test(navigator.userAgent)) { e.preventDefault(); sendText(); } });
  $('txt').addEventListener('input', e => { if (talking && !talking.stop && e.target.value.trim()) { talking.stop = true; renderRoom(); } e.target.style.height = '42px'; e.target.style.height = Math.min(140, e.target.scrollHeight) + 'px'; });
  window.GenieUI = { saveChat, $, esc, ls, get st() { return st; }, set st(v) { st = v; }, card: lookCard, talker: card, members, focus, nameOf, faceOf: face, chatId: () => active, isRoom: () => !!room(), cards: () => cards, saveCards, saveSettings, sheet, closeSheet, say, getKey, note, renderAll, settingsSheet,
    get msgs() { return msgs; }, addMsg: m => { msgs.push(m); saveChat(); renderLog(true); }, sendUser, saveMem, sendBook: m => { if (busy) return; msgs.push(m); saveChat(); run('send'); }, busy: () => !!busy, getTok, renderLog, switchCard, cardsSheet, wearKey: c => 'genie.wear.' + (c ? c.id : lookId()), mem: () => mem };
  window.__genie = { get msgs() { return msgs; }, get st() { return st; } };
  (async () => {
    await loadChat(); renderAll(); if (window.GenieUI.resumePending) window.GenieUI.resumePending();
    const last = msgs[msgs.length - 1];   // she writes first, after a long pause
    if (st.greetsOnOpen === 'on' && last && Date.now() - last.t > 6 * 36e5) run('open');
  })();
})();
