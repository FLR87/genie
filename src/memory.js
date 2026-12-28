/* Genie memory: facts, journals, cascaded summaries, recall from the whole history (BM25, free, no AI), remember-this,
   crisis pattern, time gap, memory budget. No DOM. Needs core.js (Core). Summaries/facts layers ported from SpaceDream. */
const _Core = typeof Core !== 'undefined' ? Core : require('./core.js');

const MEM_LEVELS = {   // prompt budget in tokens (about 4 chars each), recent verbatim messages, recalled fragments
  light: { label: 'Light', tokens: 3000, recent: 8, recall: 2 },
  normal: { label: 'Normal', tokens: 6000, recent: 16, recall: 4 },
  deep: { label: 'Deep', tokens: 10000, recent: 24, recall: 8 },
  max: { label: 'Max', tokens: 16000, recent: 40, recall: 12 },
};
const MEM_LIMITS = { factText: 200, facts: 80, journalText: 600, journalKeys: 6, journals: 40 };
function memDefaults() {
  return { level: 'normal', recent: null, recall: null, factsShare: 0.2, sumTrigger: 24, sumChunk: 16, levelMax: 6, mergeN: 4, factEvery: 8, journalsMax: 3, background: true, bgModel: '' };
}
// effective numbers: an explicit recent (> 0) / recall (0 = off) overrides the level's; null = by level
function memEff(ms) {
  ms = Object.assign(memDefaults(), ms); const L = MEM_LEVELS[ms.level] || MEM_LEVELS.normal;
  return Object.assign({}, ms, { recent: ms.recent > 0 ? ms.recent : L.recent, recall: ms.recall != null && ms.recall !== '' && Number.isFinite(Number(ms.recall)) ? Number(ms.recall) : L.recall, tokens: L.tokens });
}
// prompt budget in chars: never above the model's context minus the reply; a local model also never above LOCAL.context
function budgetChars(ms, st, modelContext) {
  let tok = memEff(ms).tokens; const reply = (_Core.LENGTHS[st.length] || _Core.LENGTHS.auto).tokens;
  const ctx = st.provider === 'local' ? _Core.LOCAL.context : Number(modelContext) || 0;
  if (ctx) tok = Math.min(tok, Math.max(1000, ctx - reply));
  return tok * 4;
}

function newMemory() { return { facts: [], journals: [], summaries: [], nextId: 1, userSinceFacts: 0, sumT: 0 }; }
const nid = mem => mem.nextId++;

// ---------- words, stems, similarity ----------
const SUFFIX = ['ami', 'ing', 'ions', 'ion', 'ness', 'ly', 'ed', 'es', 's',
  'ами', 'ями', 'ого', 'ему', 'ому', 'ими', 'ыми', 'ість', 'ости', 'ення', 'ання', 'ать', 'ять', 'ить', 'ують', 'ает', 'ає', 'ий', 'ій', 'ой', 'ої', 'ою', 'ею', 'ів', 'ов', 'ам', 'ям', 'ах', 'ях', 'ом', 'ем', 'ку', 'ки', 'ка', 'а', 'я', 'у', 'ю', 'и', 'і', 'ы', 'е', 'є', 'о', 'ь', 'й']
  .sort((a, b) => b.length - a.length);
function stem(w) {
  w = w.toLowerCase();
  if (w.length <= 4) return w;
  for (const s of SUFFIX) if (w.endsWith(s) && w.length - s.length >= 3) return w.slice(0, -s.length);
  return w;
}
const wordsOf = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 2);
const stems = s => wordsOf(s).map(stem);
function similarity(a, b) {
  const A = new Set(wordsOf(a)), B = new Set(wordsOf(b));
  if (!A.size || !B.size) return 0;
  let inter = 0; for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}

// ---------- facts, journals, summaries ----------
function parseFacts(text) {
  const m = String(text || '').match(/\[[\s\S]*\]/);
  if (!m) return [];
  try { const a = JSON.parse(m[0]); return Array.isArray(a) ? a.filter(x => typeof x === 'string').slice(0, 5) : []; } catch (e) { return []; }
}
// ---------- the relationship: mem.bond = { stage 0-3, note, threads: [short strings] }; only events move it ----------
const BOND_STAGES = ['getting acquainted', 'at ease', 'trusting', 'close'], BOND_THREADS = 5;
const stageIdx = v => { if (typeof v === 'number') return Math.min(3, Math.max(0, Math.round(v))); const t = String(v || '').toLowerCase(); const i = BOND_STAGES.findIndex(x => t.includes(x) || (t.length > 3 && x.includes(t))); return i; };
const cleanThread = t => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 140);
function setThreads(bond, list) {
  const out = [];
  for (const x of Array.isArray(list) ? list : []) { const t = cleanThread(typeof x === 'string' ? x : x && x.text); if (t && _Core.checkText(t).ok && !out.some(o => similarity(o, t) >= 0.6)) out.push(t); }
  bond.threads = out.slice(0, BOND_THREADS); return bond;
}
// b = { stage?, note?, threads? } from the model (or the owner). At most one step per update; the first stage of an existing chat is taken as given.
function applyBond(mem, b) {
  if (!b || typeof b !== 'object') return false;
  const before = JSON.stringify(mem.bond || null), had = !!mem.bond;
  const bond = mem.bond ? mem.bond : { stage: 0, note: '', threads: [] };
  const i = b.stage === undefined ? -1 : stageIdx(b.stage);
  if (i >= 0) bond.stage = had ? Math.min(3, Math.max(0, bond.stage + Math.max(-1, Math.min(1, i - bond.stage)))) : i;
  if (typeof b.note === 'string') { const n = b.note.replace(/\s+/g, ' ').trim().slice(0, 300); if (n && _Core.checkText(n).ok) bond.note = n; }
  if (Array.isArray(b.threads)) setThreads(bond, b.threads);
  if (!had && i < 0 && !bond.note && !bond.threads.length) return false;
  mem.bond = bond; return JSON.stringify(bond) !== before;
}
// the model answers { facts: [...], bond: {...} }, or the old plain array of facts (a weak model): both work
function parseExtract(text) {
  const t = String(text || ''), o = t.match(/\{[\s\S]*\}/);
  if (o) { try { const j = JSON.parse(o[0]); if (j && typeof j === 'object' && !Array.isArray(j)) return { facts: Array.isArray(j.facts) ? j.facts.filter(x => typeof x === 'string').slice(0, 5) : [], bond: j.bond && typeof j.bond === 'object' ? j.bond : null }; } catch (e) { /* try the array */ } }
  return { facts: parseFacts(t), bond: null };
}
function bondLine(mem, f, quiet) {
  const b = mem && mem.bond; if (!b) return '';
  f = f || (x => x);
  const out = [`# Between you and him\nHow close you are: ${BOND_STAGES[b.stage] || BOND_STAGES[0]}. Act exactly that close, no closer and no more distant; it changes slowly, only through what happens between you. Never mention the stage or call it a level.`];
  if (b.note) out.push(`How you see the two of you now: ${f(b.note)}`);
  if (!quiet && b.threads && b.threads.length) out.push('Unfinished between you (only if he turns to it himself or the talk has run dry; at most ONE; once it is settled, let it go):\n' + b.threads.map(x => '- ' + f(x)).join('\n'));
  return out.join('\n');
}
function addFact(mem, text, pinned) {
  text = String(text || '').trim().slice(0, MEM_LIMITS.factText);
  if (!text || !_Core.checkText(text).ok) return null;
  const dup = mem.facts.find(f => similarity(f.text, text) >= 0.6);
  if (dup) { dup.seen = (dup.seen || 1) + 1; if (pinned) dup.pinned = true; return dup; }
  const f = { id: nid(mem), text, pinned: !!pinned, seen: 1 };
  mem.facts.push(f);
  if (mem.facts.length > MEM_LIMITS.facts) { const i = mem.facts.findIndex(x => !x.pinned); if (i >= 0) mem.facts.splice(i, 1); }
  return f;
}
function addJournal(mem, keys, text) {
  const k = String(keys || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, MEM_LIMITS.journalKeys);
  text = String(text || '').trim().slice(0, MEM_LIMITS.journalText);
  if (!k.length || !text) return { error: 'A journal entry needs at least one keyword and some text.' };
  if (!_Core.checkText(text).ok) return { error: 'That entry contains content that is not allowed.' };
  if (mem.journals.length >= MEM_LIMITS.journals) return { error: 'Journal is full.' };
  const j = { id: nid(mem), keys: k, text, enabled: true };
  mem.journals.push(j); return { ok: true, journal: j };
}
function triggeredJournals(mem, recentText, max) {
  const hay = ' ' + String(recentText || '').toLowerCase() + ' ';
  return mem.journals.filter(j => j.enabled !== false && (j.keys || []).map(k => String(k).toLowerCase().trim()).filter(Boolean).some(k => hay.includes(k))).slice(0, max || 3);
}
function selectFacts(mem, recentText, budget) {
  const pinned = mem.facts.filter(f => f.pinned);
  const rest = mem.facts.filter(f => !f.pinned).map((f, i, arr) => ({ f, score: similarity(f.text, recentText) * 3 + i / Math.max(1, arr.length) })).sort((a, b) => b.score - a.score).map(x => x.f);
  const out = []; let used = 0;
  for (const f of [...pinned, ...rest]) { if (used + f.text.length > budget) continue; out.push(f); used += f.text.length + 4; }
  return out;
}
const sortedSummaries = mem => mem.summaries.slice().sort((a, b) => a.from - b.from || b.level - a.level);

// ---------- «remember this», crisis ----------
const REMEMBER = /(?:^|[\s.,!;:(])(?:запам['’ʼ`]?ятай|запомни|remember(?: that| this)?|don't forget|не забудь|не забувай)\s*[:,-]?\s*([\s\S]*)$/i;
function detectRemember(text) {
  const m = String(text || '').match(REMEMBER);
  if (!m) return null;
  const t = m[1].trim().replace(/^(?:що|что|that)\s+/i, '').trim();
  return t.length >= 3 ? t.slice(0, MEM_LIMITS.factText) : null;
}
const CRISIS = /(kill myself|want to die|wanna die|end my life|suicid|hurt myself|harm myself|self[- ]harm|don'?t want to (?:live|be alive)|better off dead|покінчити з собою|хочу померти|не хочу жити|без мене (?:\p{L}+ )?(?:буде|було б|стане) (?:\p{L}+ )?(?:краще|легше)|вбити себе|самогубств|нашкодити собі|завдати собі шкоди|покончить с собой|хочу умереть|не хочу жить|убить себя|самоубийств|навредить себе)/iu;
const crisis = text => CRISIS.test(String(text || ''));
// he says he is clearly unwell (ill, in pain, feeling awful): her quarrel or coolness is dropped at once
const UNWELL = /\b(?:i(?:'m| am| feel) (?:really |very |so )?(?:sick|ill|unwell|awful|terrible)|i have (?:a )?(?:fever|migraine|flu|high temperature)|i(?:'m| am) in (?:a lot of )?pain)\b|мені (?:дуже |так )?(?:погано|зле|кепсько)|я (?:дуже )?(?:хворий|хвора|захворів|захворіла)|у мене (?:температура|мігрень|грип|болить)|мне (?:очень |так )?(?:плохо|худо)|я (?:очень )?(?:болен|больна|заболел|заболела)|у меня (?:температура|мигрень|грипп|болит)/iu;
const unwell = text => UNWELL.test(String(text || '')) || _Core.ReplyShape.WORTH.test(String(text || ''));
const LIFELINE = 'Lifeline Ukraine: 7333 (free, 24/7)';
// once per day: store = { getItem, setItem }
function crisisLine(store, text, d) {
  if (!crisis(text)) return null;
  const day = (d || new Date()).toDateString();
  if (store.getItem('genie.crisis') === day) return null;
  store.setItem('genie.crisis', day); return LIFELINE;
}

// ---------- recall from the whole history: BM25 over word stems, EN / UK / RU ----------
// hist: [{ id, role, versions, v, t }]; exclude(msg) true for what is already in the prompt. Returns fragments, best first.
function recall(hist, queryText, opt = {}) {
  const k = opt.k ?? 4, maxChars = opt.maxChars || 500;
  if (k <= 0 || !hist.length) return [];
  const q = [...new Set(stems(queryText))];
  if (!q.length) return [];
  const docs = hist.map(m => stems(_Core.textOf(m)));
  const N = docs.length, df = new Map(); let total = 0;
  for (const d of docs) { total += d.length; for (const w of new Set(d)) df.set(w, (df.get(w) || 0) + 1); }
  const avg = total / N || 1, k1 = 1.4, b = 0.75, scored = [];
  docs.forEach((d, i) => {
    if (opt.exclude && opt.exclude(hist[i], i)) return;
    const tf = new Map(); for (const w of d) tf.set(w, (tf.get(w) || 0) + 1);
    let s = 0;
    for (const w of q) { const f = tf.get(w); if (!f) continue; const n = df.get(w) || 0, idf = Math.log(1 + (N - n + 0.5) / (n + 0.5)); s += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.length / avg)); }
    if (s > 0) scored.push({ i, s });
  });
  scored.sort((a, b) => b.s - a.s);
  const out = [], used = new Set();
  for (const { i, s } of scored) {
    if (out.length >= k) break;
    if (used.has(i) || used.has(i - 1) || used.has(i + 1)) continue;
    const lo = Math.max(0, i - 1), hi = Math.min(hist.length - 1, i + 1);
    used.add(i);
    out.push({ i, score: s, t: hist[i].t, text: hist.slice(lo, hi + 1).map(m => (m.who && m.role === 'user' ? '' : m.role === 'user' ? 'Him: ' : 'You: ') + _Core.textOf(m)).join('\n').slice(0, maxChars) });
  }
  return out;
}

// ---------- the memory part of the prompt tail and the window of verbatim messages ----------
const dateOf = t => new Date(t).toISOString().slice(0, 10);
function gapLine(lastT, now) {
  const h = (now - lastT) / 36e5;
  if (!lastT || h < 3) return '';
  return 'Some time has passed since your last talk; that scene is over unless he returns to it. Answer what he has just written. Never mention how long he was away, that he was silent, or that you waited, unless he brings it up.';
}
function firstUnsummarized(hist, mem) { const i = hist.findIndex(m => m.t > mem.sumT); return i < 0 ? hist.length : i; }

// Everything generate() needs: the verbatim window, the memory text for the tail, the size left for the window.
// hist: the whole history, the last entry is his new message (send) or her last reply (regen / goon / open).
// room (optional): { name, others: [names], mem: the room's own memory }; hist is then her view of the room. rooms (optional, a solo chat): the same for every room she is in.
function prepare({ card, st, mem, hist, ms, now, rememberNote, modelContext, extra, room, rooms }) {
  now = now || Date.now(); const e = memEff(ms), budget = budgetChars(ms, st, modelContext);
  const len = hist.length, start = Math.max(0, Math.min(len - e.recent, firstUnsummarized(hist, room ? room.mem : mem)));
  const win = hist.slice(start);
  const lastUser = _Core.lastOf(hist, 'user'), lastText = lastUser ? _Core.textOf(lastUser) : '';
  const recentText = hist.slice(-4).map(_Core.textOf).join('\n');
  const f = t => _Core.fill(t, card, st.userName);
  const parts = [];
  const sums = sortedSummaries(mem);
  if (room) {   // the evenings of the room first; what she knows from her own chat with him takes less space here
    const rs = roomSums(room.mem, Math.floor(budget * 0.2)); if (rs.length) parts.push('# What happened earlier in this room (oldest first)\n' + rs.map(t => '- ' + t).join('\n'));
    const b = betweenLine(room); if (b) parts.push(b);
  }
  let cap = Math.floor(budget * (room ? 0.12 : 0.3)), used = 0, sl = [];
  for (const s of sums.slice().reverse()) { if (used + s.text.length > cap) continue; sl.unshift(s); used += s.text.length + 4; }
  if (sl.length) parts.push((room ? '# What happened between you and him alone (oldest first)\n' : '# What happened earlier (oldest first)\n') + sl.map(s => '- ' + f(s.text)).join('\n'));
  const facts = selectFacts(mem, recentText, Math.floor(budget * e.factsShare));
  if (facts.length) parts.push('# Facts you know\n' + facts.map(x => '- ' + (x.room ? `(from the room «${x.room}») ` : '') + f(x.text)).join('\n'));
  if (room && (sl.length || facts.length)) parts.push(`${room.others.join(' and ')} can hear everything here. What he told you when you were alone stays between you two: do not bring it up before others unless he does.`);
  if (!room) for (const r of (rooms || []).slice(0, 3)) { const t = roomSums(r.mem, Math.floor(budget * 0.06)), b = betweenLine(r); if (t.length || b) parts.push(`# Time together with him and ${r.others.join(' and ')} (the room «${r.name}»)\n` + t.map(x => '- ' + x).concat(b ? [b] : []).join('\n')); }
  const jr = triggeredJournals(mem, recentText, e.journalsMax);
  if (jr.length) parts.push('# Journal\n' + jr.map(j => f(j.text)).join('\n'));
  const bl = bondLine(mem, f, _Core.heartOf(st, hist) || _Core.closeScene(st, hist) || (hist.length && !_Core.lullOf(st, hist)) || !!_Core.ReplyShape.closed(hist.filter(m => m.role === 'user' && !m.who).map(_Core.textOf)));   // while he opens up, or has closed a subject, her unfinished threads wait
   if (bl) parts.push(bl);
  if (extra) parts.push(extra);   // the book she is reading with him (books.js), counted in the budget
  const winStartT = win.length ? win[0].t : Infinity;
  const q = lastText + '\n' + hist.slice(-4, -1).map(_Core.textOf).join('\n');
  const rec = recall(hist, q, { k: e.recall, exclude: m => m.t >= winStartT });
  if (rec.length) parts.push('# Things from earlier you may recall (do not mention unless it fits)\n' + rec.map(r => `[${dateOf(r.t)}]\n${f(r.text)}`).join('\n---\n'));
  const prev = hist.length >= 2 ? hist[hist.length - 2] : null;
  const gap = prev && (_Core.lastOf(hist, 'user') === hist[len - 1]) ? gapLine(prev.t, now) : '';
  if (gap) parts.push(gap);
  if (rememberNote) parts.push(`He just asked you to remember: "${rememberNote}". Acknowledge it warmly in your own words, briefly.`);
  const memText = parts.join('\n\n');
  const open = _Core.opening(card, st.userName).length;
  return { history: win, memText, contextChars: Math.max(4000, budget - open - memText.length), minHistory: Math.min(e.recent, 6), memChars: memText.length };
}

// ---------- rooms (docs/GROUP.md, A3): a room has its own memory { summaries, sumT, factT, between, nextId }; facts go to each member, marked with the room ----------
const newRoomMemory = () => ({ summaries: [], sumT: 0, factT: 0, nextId: 1, between: null });
const BETWEEN = ['cold', 'wary', 'friendly', 'close friends'];
// the newest summaries that fit, oldest first
function roomSums(rm, cap) {
  let used = 0; const out = [];
  for (const s of sortedSummaries(rm || newRoomMemory()).reverse()) { if (used + s.text.length > cap) continue; out.unshift(s.text); used += s.text.length + 4; }
  return out;
}
function betweenLine(room) {
  const b = room.mem && room.mem.between; if (!b) return '';
  return `Between you and ${room.others.join(' and ')}: ${BETWEEN[b.stage] || BETWEEN[2]}.${b.note ? ' ' + b.note : ''} It changes slowly, only through what happens; never name it as a level.`;
}
// one step per update, like the bond with him; the first stage is taken as given
function applyBetween(rm, b) {
  if (!b || typeof b !== 'object') return false;
  const before = JSON.stringify(rm.between), t = String(b.stage ?? '').toLowerCase().trim(), i = typeof b.stage === 'number' ? Math.round(b.stage) : BETWEEN.findIndex(x => t && (t === x || t.includes(x)));
  const note = typeof b.note === 'string' ? b.note.replace(/\s+/g, ' ').trim().slice(0, 300) : '', had = rm.between;
  if (!had && i < 0 && !note) return false;
  const now = had ? Object.assign({}, had) : { stage: 2, note: '' };
  if (i >= 0 && i < BETWEEN.length) now.stage = had ? had.stage + Math.max(-1, Math.min(1, i - had.stage)) : i;
  if (note && _Core.checkText(note).ok) now.note = note;
  rm.between = now; return JSON.stringify(now) !== before;
}
// one call for the whole room: { facts: { <card id or name>: [..] }, between: {..} } → { facts: { <card id>: [..] }, between }
function parseRoom(text, members) {
  const out = { facts: {}, between: null, ok: false }, m = String(text || '').match(/\{[\s\S]*\}/); if (!m) return out;
  let j; try { j = JSON.parse(m[0]); } catch (e) { return out; } if (!j || typeof j !== 'object') return out;
  const src = j.facts && typeof j.facts === 'object' && !Array.isArray(j.facts) ? j.facts : j; out.ok = true;
  for (const c of members) { const k = Object.keys(src).find(x => x === c.id) || Object.keys(src).find(x => x.toLowerCase() === String(c.name).toLowerCase() && members.filter(y => y.name === c.name).length === 1), l = k && src[k]; out.facts[c.id] = Array.isArray(l) ? l.filter(x => typeof x === 'string').slice(0, 4) : []; }
  if (j.between && typeof j.between === 'object') out.between = j.between;
  return out;
}
// a room fact in her memory; one she knew already keeps its old mark
function addRoomFact(mem, text, room, pinned) { const n = mem.facts.length, f = addFact(mem, text, pinned); if (f && !mem.facts.slice(0, n).includes(f)) { f.room = room.name; f.rid = room.id; } return f; }
// hist: the room's messages; members: its cards. Changes only rmem; the facts are returned for the caller to file, because her memory may be in use by then.
async function maintainRoom({ llm, room, members, st, rmem, hist, ms, whoOf }) {
  const e = memEff(ms), none = { cost: 0, changed: false, facts: {} }; if (!e.background || st.provider === 'stub') return none;
  hist = hist.filter(m => !m.pending && !m.pic);
  const who = st.userName || 'him', names = members.map(c => c.name).join(' and '), card = { name: names }, nameOf = m => (members.find(c => c.id === whoOf(m)) || { name: 'Someone' }).name;
  const r = await summarize({ llm, card, st, mem: rmem, hist, e, nameOf, pov: `neutrally, in the third person, always by name: who said, did, promised or wore what` });
  const fresh = hist.filter(m => m.t > (rmem.factT || 0)); let cost = r.cost, changed = r.changed, facts = {};
  if (fresh.length >= e.factEvery * 2) {   // counted in messages, not only his: «Let them talk» is remembered too
    const part = fresh.slice(-40), b = rmem.between;
    const q = await llm.complete([{ role: 'system', content: `${who}, ${names} talk in one room. From this talk extract what each of the women would remember for weeks: about ${who}, about the others, about what they did together, promised or quarrelled over. Up to 3 short sentences for each, with names, only what was really said or done here in her presence. Also describe how ${names} get along with each other.\nReturn ONLY a JSON object: {"facts": {${members.map(c => `"${c.id}": [what ${c.name} remembers]`).join(', ')}}, "between": {"stage": one of ${BETWEEN.map(x => `"${x}"`).join(' | ')}, "note": 1-2 sentences about the two of them, by name}}. Friendly teasing is not a quarrel. Only an event changes the stage, one step at most; if nothing happened, keep it. Use [] when there is nothing new. Write facts and the note in the language of the talk; the stage stays in English.${b ? `\nRecorded now: stage "${BETWEEN[b.stage]}"; note: ${b.note || '(none)'}.` : ''}` },
      { role: 'user', content: part.map(m => `${m.role === 'user' ? who : nameOf(m)}: ${_Core.textOf(m)}`).join('\n') }], { maxTokens: 600, temperature: 0.2, model: e.bgModel || undefined });
    cost += q.cost || 0; rmem.factT = part[part.length - 1].t; changed = true;   // a broken answer is not asked for again and again
    const x = parseRoom(q.text, members); facts = x.facts; applyBetween(rmem, x.between);
  }
  return { cost, changed, facts };
}

// ---------- background work: cascaded summaries and facts. Safe to call often. ----------
async function summarize({ llm, card, st, mem, hist, e, nameOf, pov }) {
  let cost = 0, changed = false;
  const opt = (n, t) => ({ maxTokens: n, temperature: t, model: e.bgModel || undefined });
  const who = st.userName || 'him', tr = list => list.map(m => `${m.role === 'user' ? who : nameOf ? nameOf(m) : card.name}: ${_Core.textOf(m)}`).join('\n');
  const unsum = hist.filter(m => m.t > mem.sumT);
  if (unsum.length > e.sumTrigger) {
    const chunk = unsum.slice(0, e.sumChunk);
    const r = await llm.complete([{ role: 'system', content: `Summarize this part of the conversation between ${who} and ${card.name} in 3-6 sentences, ${pov || `from ${card.name}'s point of view, third person`}. Keep names, promises, feelings, decisions and important events. What ${who} did, likes or feels is taken only from ${who}'s own words, never from ${nameOf ? 'the others' : card.name}'s guesses. Write in the language of the conversation. No meta commentary.` }, { role: 'user', content: tr(chunk) }], opt(300, 0.3));
    cost += r.cost || 0;
    const text = String(r.text || '').trim();
    if (text && _Core.checkText(text).ok) { mem.summaries.push({ id: nid(mem), level: 1, text, from: chunk[0].t, to: chunk[chunk.length - 1].t, n: chunk.length }); mem.sumT = chunk[chunk.length - 1].t; changed = true; }
  }
  for (let level = 1; level < 10; level++) {
    const ls = mem.summaries.filter(s => s.level === level).sort((a, b) => a.from - b.from);
    if (ls.length <= e.levelMax) continue;
    const group = ls.slice(0, e.mergeN);
    const r = await llm.complete([{ role: 'system', content: `Merge these consecutive summaries of the conversation between ${who} and ${card.name} into one shorter summary (4-7 sentences). Keep what matters long-term: turning points, promises, names, big events. Same language.` }, { role: 'user', content: group.map(s => '- ' + s.text).join('\n') }], opt(350, 0.3));
    cost += r.cost || 0;
    const text = String(r.text || '').trim();
    if (!text || !_Core.checkText(text).ok) break;
    mem.summaries = mem.summaries.filter(s => !group.includes(s));
    mem.summaries.push({ id: nid(mem), level: level + 1, text, from: group[0].from, to: group[group.length - 1].to, n: group.reduce((a, s) => a + (s.n || 0), 0) });
    changed = true;
  }
  return { cost, changed };
}
async function maintain({ llm, card, st, mem, hist, ms }) {
  const e = memEff(ms); if (!e.background || st.provider === 'stub') return { cost: 0, changed: false };
  let { cost, changed } = await summarize({ llm, card, st, mem, hist, e });
  const opt = (n, t) => ({ maxTokens: n, temperature: t, model: e.bgModel || undefined });
  const who = st.userName || 'him', tr = list => list.map(m => `${m.role === 'user' ? who : card.name}: ${_Core.textOf(m)}`).join('\n');
  if (mem.userSinceFacts >= e.factEvery) {
    mem.userSinceFacts = 0;
    const b = mem.bond, first = !b, ctx = first ? '\nNo relationship is recorded yet: choose the first stage from these saved summaries and facts, and the talk below.\n' + sortedSummaries(mem).slice(-4).map(x => '- ' + x.text).join('\n') + '\n' + mem.facts.slice(-15).map(x => '- ' + x.text).join('\n')
      : `\nRecorded now: stage "${BOND_STAGES[b.stage]}"; note: ${b.note || '(none)'}; unfinished: ${(b.threads || []).join(' / ') || '(none)'}.`;
    const r = await llm.complete([{ role: 'system', content: `From this conversation extract up to 5 durable facts worth remembering for weeks: about ${who} (name, likes, history, plans), about ${card.name}, or about their shared moments. Facts about ${who} come only from ${who}'s own lines: ${card.name}'s guesses, metaphors and invented stories are not facts about him. Also keep ${card.name}'s private view of the relationship between her and ${who}. Return ONLY a JSON object: {"facts": [short sentences], "bond": {"stage": one of "getting acquainted" | "at ease" | "trusting" | "close", "note": 1-2 sentences: how ${card.name} sees the two of them now, "threads": [at most ${BOND_THREADS} short unfinished things: promises, disagreements, topics she wants to return to; leave out those that are settled]}}. Only an event moves the stage, by one step at most: honesty, a kept promise, a quarrel, making up. Never use the number of messages or the time. If nothing happened, keep the stage. Write facts, note and threads in the language of the conversation; the stage name stays in English. Use [] for facts if nothing is new.${ctx}` }, { role: 'user', content: tr(hist.slice(-e.factEvery * 2)) }], opt(500, 0.2));
    cost += r.cost || 0;
    const ex = parseExtract(r.text);
    for (const x of ex.facts) if (addFact(mem, x, false)) changed = true;
    if (applyBond(mem, ex.bond)) changed = true;
  }
  return { cost, changed };
}

// the price of the memory part of one reply, from the model's $ per 1M tokens; cached: the stable prefix (about 60%) billed at a tenth
function estimate(ms, st, model) {
  const e = memEff(ms), reply = (_Core.LENGTHS[st.length] || _Core.LENGTHS.auto).tokens;
  const tokens = Math.round(budgetChars(ms, st, model && model.context) / 4);
  if (!model || !(model.inPerM || model.outPerM) || st.provider !== 'openrouter') return { tokens, usd: 0, cached: 0, free: st.provider !== 'openrouter' };
  const usd = tokens * model.inPerM / 1e6 + reply * 0.4 * model.outPerM / 1e6;
  return { tokens, usd, cached: tokens * (0.4 + 0.6 * 0.1) * model.inPerM / 1e6 + reply * 0.4 * model.outPerM / 1e6, free: false };
}
// every message whose text holds the query (literal), then the BM25 matches; returns indexes into hist
function search(hist, query, max) {
  const q = String(query || '').trim().toLowerCase(); if (q.length < 2) return [];
  const out = []; for (let i = hist.length - 1; i >= 0 && out.length < (max || 40); i--) if (_Core.textOf(hist[i]).toLowerCase().includes(q)) out.push(i);
  for (const r of recall(hist, q, { k: 15 })) if (!out.includes(r.i)) out.push(r.i);
  return out.slice(0, max || 40);
}

const Memory = { estimate, search, MEM_LEVELS, MEM_LIMITS, LIFELINE, memDefaults, memEff, budgetChars, newMemory, stem, stems, similarity, parseFacts, parseExtract, applyBond, bondLine, BOND_STAGES, BOND_THREADS, addFact, addJournal, triggeredJournals, selectFacts,
  sortedSummaries, detectRemember, crisis, unwell, crisisLine, recall, gapLine, prepare, maintain, newRoomMemory, BETWEEN, applyBetween, parseRoom, addRoomFact, maintainRoom };
if (typeof module !== 'undefined' && module.exports) module.exports = Memory;
