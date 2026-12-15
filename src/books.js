/* Genie books: reading a book together, passage by passage. No DOM (the UI is ui-books.js). Needs core.js (Core).
   Text files and FictionBook -> passages; a bookmark per book and character; the prompt block that holds ONLY what is read so far. */
const Books = (function () {
  const _C = typeof Core !== 'undefined' ? Core : require('./core.js');
  const CHUNK = 1100, MAX_BYTES = 6e6, SUM_EVERY = 3, TAIL_MAX = 3, NOTES_MAX = 12, DIGEST_MAX = 3;

  // ---------- files ----------
  function decodeBytes(u8) {
    if (u8[0] === 0xEF && u8[1] === 0xBB && u8[2] === 0xBF) return new TextDecoder('utf-8').decode(u8.subarray(3));
    if (u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder('utf-16le').decode(u8.subarray(2));
    if (u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder('utf-16be').decode(u8.subarray(2));
    const head = Array.from(u8.subarray(0, 300), b => String.fromCharCode(b)).join(''), m = head.match(/encoding\s*=\s*["']([\w-]+)["']/i);
    if (m) { try { return new TextDecoder(m[1].toLowerCase()).decode(u8); } catch (e) { /* unknown label: sniff below */ } }
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { return new TextDecoder('windows-1251').decode(u8); }
  }
  const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', laquo: '«', raquo: '»' };
  const unent = s => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => { if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x10FFFF ? String.fromCodePoint(n) : ''; } return ENT[e.toLowerCase()] !== undefined ? ENT[e.toLowerCase()] : m; });
  const strip = s => unent(String(s || '').replace(/<[^>]*>/g, ''));
  const tidy = t => String(t || '').replace(/\r\n?/g, '\n').replace(/\u0000/g, '').replace(/[ \t ]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

  function parseFb2(xml) {
    xml = String(xml || '');
    const info = (xml.match(/<title-info>([\s\S]*?)<\/title-info>/i) || [, ''])[1];
    const title = strip((info.match(/<book-title>([\s\S]*?)<\/book-title>/i) || [, ''])[1]).trim();
    const au = (info.match(/<author>([\s\S]*?)<\/author>/i) || [, ''])[1];
    const part = t => strip((au.match(new RegExp('<' + t + '>([\\s\\S]*?)</' + t + '>', 'i')) || [, ''])[1]).trim();
    const author = [part('first-name'), part('middle-name'), part('last-name')].filter(Boolean).join(' ');
    const bodies = []; xml.replace(/<body([^>]*)>([\s\S]*?)<\/body>/gi, (m, attr, inner) => { if (!/name\s*=\s*["']notes["']/i.test(attr)) bodies.push(inner); return m; });
    let t = bodies.join('\n\n').replace(/<binary[\s\S]*?<\/binary>/gi, '')
      .replace(/<a\b[^>]*type\s*=\s*["']note["'][^>]*>[\s\S]*?<\/a>/gi, '')
      .replace(/<title>([\s\S]*?)<\/title>/gi, (m, x) => '\n\n## ' + strip(x.replace(/<\/p>/gi, ' ')).replace(/\s+/g, ' ').trim() + '\n\n')
      .replace(/<empty-line\s*\/?>/gi, '\n\n').replace(/<\/(?:p|v|subtitle|cite|epigraph|stanza)>/gi, '\n\n');
    return { title, author, text: tidy(strip(t)) };
  }
  function parseTxt(text, filename) {
    const title = String(filename || '').replace(/\.[^.]*$/, '').replace(/[_]+/g, ' ').trim();
    return { title, author: '', text: tidy(text) };
  }
  function parseFile(filename, u8) {
    if (!u8 || !u8.length) return { error: 'The file is empty.' };
    if (u8.length > MAX_BYTES) return { error: 'The file is too big (more than 6 MB).' };
    const text = decodeBytes(u8), fb2 = /\.(fb2|xml)$/i.test(filename || '') || /<FictionBook/i.test(text.slice(0, 2000));
    const r = fb2 ? parseFb2(text) : parseTxt(text, filename);
    if (!r.title) r.title = String(filename || 'Book').replace(/\.[^.]*$/, '');
    if (r.text.length < 200) return { error: 'Not enough text in this file.' };
    return r;
  }

  // ---------- passages ----------
  function chunk(text, target) {
    target = target || CHUNK; text = tidy(text);
    const paras = (/\n\s*\n/.test(text) ? text.split(/\n\s*\n/).map(p => p.replace(/\s*\n\s*/g, ' ')) : text.split('\n')).map(p => p.trim()).filter(Boolean);
    const out = []; let cur = '';
    const flush = () => { if (cur) out.push(cur); cur = ''; };
    const add = p => { if (cur && cur.length + p.length + 2 > target) flush(); cur = cur ? cur + '\n\n' + p : p; };
    for (const p of paras) {
      if (/^## /.test(p)) flush();
      if (p.length > target * 1.8) { flush(); let part = ''; for (const s of p.split(/(?<=[.!?…»"”])\s+/)) { if (part && part.length + s.length + 1 > target) { out.push(part); part = ''; } part = part ? part + ' ' + s : s; } if (part) cur = part, flush(); }
      else add(p);
    }
    flush(); return out;
  }
  const uid = () => 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function makeBook({ title, author, text }) {
    const chunks = chunk(text);
    return { meta: { id: uid(), title: String(title || 'Book').slice(0, 120), author: String(author || '').slice(0, 80), n: chunks.length, chars: text.length, added: Date.now() }, chunks };
  }
  const passageOk = t => _C.checkText(t).ok && !_C.MINOR_EN.test(t) && !_C.MINOR_CYR.test(t);

  // ---------- the bookmark and what she has made of the book (per character) ----------
  const newProgress = () => ({ pos: -1, sum: '', sumPos: -1, notes: [], done: false, t: Date.now() });
  const percent = (prog, n) => !prog || !n ? 0 : Math.min(100, Math.round((prog.pos + 1) / n * 100));
  const markerOf = (meta, pos) => `📖 «${meta.title}», passage ${pos + 1}/${meta.n}`;

  // the tail block while a book is active: ONLY what is read so far; she reads it as a first-time reader
  function blockFor(meta, prog, chunks) {
    const n = chunks.length, from = Math.max(prog.sumPos + 1, prog.pos - TAIL_MAX + 1), out = [];
    out.push(`# Reading together\nYou and {user} are reading «${meta.title}»${meta.author ? ' by ' + meta.author : ''} together, passage by passage. You know ONLY what has been read so far. Never mention, hint at or guess events later in the book, even if you know the book: read it as if for the first time. React like a real reader, in your own voice and with your own taste: feel it (surprise, laughter, worry, being moved, annoyance at a character), say what you think, and if you guess what comes next, say that it is only a guess. Do not retell the passage and do not quote long pieces. A few sentences, then let him answer. What you feel about the book is real: it colours your inner state.`);
    if (prog.sum) out.push('The story so far (your own memory of it): ' + prog.sum);
    if (prog.notes.length) out.push('What struck you so far:\n' + prog.notes.map(x => '- ' + x).join('\n'));
    if (prog.pos < 0) out.push('He has not shown you the first passage yet. You know nothing about the book except its title.');
    else {
      for (let i = from; i <= prog.pos; i++) out.push(`${i === prog.pos ? 'Passage just read' : 'Earlier passage'} (${i + 1} of ${n}):\n${chunks[i]}`);
      if (prog.pos === n - 1) out.push('This was the last passage: the book is finished. Say what the ending did to you.');
      else if (prog.pos === 0) out.push('This is the very beginning of the book.');
    }
    return out.join('\n\n');
  }
  // books read earlier or paused: a short digest, so she can talk about them later
  function digest(list, skipId) {
    const rows = list.filter(x => x.meta.id !== skipId && x.prog && x.prog.pos >= 0 && (x.prog.sum || x.prog.notes.length)).sort((a, b) => b.prog.t - a.prog.t).slice(0, DIGEST_MAX);
    if (!rows.length) return '';
    return '# Books you have read together\n' + rows.map(x => `- «${x.meta.title}» (${x.prog.done ? 'finished' : 'paused at ' + percent(x.prog, x.meta.n) + '%'}): ${String(x.prog.sum).slice(0, 500)}${x.prog.notes.length ? ' What struck you: ' + x.prog.notes.slice(-3).join('; ').slice(0, 250) : ''}`).join('\n') + '\n(Only what is written here; do not invent more of these books.)';
  }

  // folds the unsummarised passages into the running summary + impressions; one background call every SUM_EVERY passages (force: at the end)
  async function summarize({ llm, meta, prog, chunks, name, who, talk, force, model, signal }) {
    const pending = []; for (let i = prog.sumPos + 1; i <= prog.pos; i++) pending.push(chunks[i]);
    if (!pending.length || (!force && pending.length < SUM_EVERY)) return { cost: 0, changed: false };
    const upTo = prog.pos;
    const r = await llm.complete([{ role: 'system', content: `You keep the reading memory of ${name}, who reads «${meta.title}» with ${who}. From the earlier summary, the new passages and what was said about them, write ${name}'s updated memory. Return ONLY a JSON object: {"summary": "the whole story so far in 5-9 sentences, third person, names and key events, no more than 900 characters", "impressions": [up to 2 short sentences in ${name}'s own voice: what struck her in the new passages, what she felt or thought]}. Use only what is given; invent nothing. Write in the language of the conversation.` },
      { role: 'user', content: `Earlier summary: ${prog.sum || '(none, this is the start)'}\n\nNew passages:\n${pending.join('\n\n')}\n\nWhat was said about them:\n${(talk || []).join('\n').slice(-2500)}` }], { maxTokens: 700, temperature: 0.3, model: model || undefined, signal });
    let j = null; const m = String(r.text || '').match(/\{[\s\S]*\}/); if (m) { try { j = JSON.parse(m[0]); } catch (e) { j = null; } }
    const sum = String((j && j.summary) || '').replace(/\s+/g, ' ').trim().slice(0, 1000);
    if (!sum || !_C.checkText(sum).ok) return { cost: r.cost || 0, changed: false };
    prog.sum = sum; prog.sumPos = upTo;
    for (const x of Array.isArray(j.impressions) ? j.impressions : []) { const t = String(x || '').replace(/\s+/g, ' ').trim().slice(0, 220); if (t && _C.checkText(t).ok) prog.notes.push(t); }
    prog.notes = prog.notes.slice(-NOTES_MAX);
    return { cost: r.cost || 0, changed: true };
  }

  return { CHUNK, SUM_EVERY, TAIL_MAX, NOTES_MAX, MAX_BYTES, decodeBytes, parseFb2, parseTxt, parseFile, chunk, makeBook, passageOk, newProgress, percent, markerOf, blockFor, digest, summarize };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Books;
