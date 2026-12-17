/* Genie rooms: one chat with several characters (docs/GROUP.md, Part A). No DOM. Needs core.js (Core).
   A room never merges cards: one reply = one call = one character's own opening. This file only decides who speaks,
   what each one sees of the others' lines, and cuts a reply that writes for somebody else. */
const Rooms = (function () {
  const _C = typeof Core !== 'undefined' ? Core : require('./core.js');
  const SPEND = ['saver', 'balanced', 'lively'], MAX_MEMBERS = 3, MAX_IN_ROW = 2;
  const BOTH = /(?:^|[^\p{L}])(обидві|обидва|вдвох|дівчата|дівчат|дівчатка|дівчатонька|дівчаточка|дівчатам|дівки|дівоньки|дівулі|девчата|девчонки|ви обидві|ви двоє|вы обе|девочки|you two|both of you|girls)(?![\p{L}])/iu;
  // he turns to the one who is not talking: «а чому інша мовчить?», «а друга що скаже?», «чого мовчиш?», a bare «а ти?»
  const OTHER = /(?:^|(?:^|[^\p{L}])(?:а|і|й|и|чому|чого|чо|де|где|що|шо|хай|нехай|почему|пусть)\s+)(?:інша|инша|ынша|друга|другая)(?=\s*(?:$|[.,!?…)]|(?:чому|чого|чо|де|где|що|шо|мовчить|молчить|молчит|скаже|каже|думає|хай|нехай)(?!\p{L})))|(?:^|[^\p{L}])(?:мовчиш|молчишь|the other one|why (?:is she|are you) (?:so )?(?:silent|quiet))(?!\p{L})|^\s*(?:а|и|і)\s+(?:ти|ты)\s*[?!.…)]*\s*$/iu;
  const isRoom = id => /^room-/.test(String(id || ''));
  const rx = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

  // members: card ids, 2 to 3, all different
  function newRoom(name, members, place) {
    const m = [...new Set(members || [])].slice(0, MAX_MEMBERS);
    if (m.length < 2) return null;
    return { id: 'room-' + uid(), name: String(name || '').trim().slice(0, 40) || 'Room', members: m, spend: 'saver', place: String(place || '').slice(0, 120) };
  }
  const cleanRoom = r => r && isRoom(r.id) && Array.isArray(r.members) && r.members.length >= 2 ? Object.assign({}, r, { members: r.members.slice(0, MAX_MEMBERS), spend: SPEND.includes(r.spend) ? r.spend : 'saver' }) : null;
  const roomOf = (rooms, id) => (rooms || []).find(r => r.id === id) || null;
  const membersOf = (room, cards) => room.members.map(id => cards.find(c => c.id === id)).filter(Boolean);

  // who wrote an assistant message; a message without `who` belongs to the room's first member
  const whoOf = (m, room) => m.who || room.members[0];

  // her own view of the room: her lines are `assistant`, everybody else's are `user` with the name in front
  function view(msgs, room, meId, cards, userName) {
    const name = id => (cards.find(c => c.id === id) || {}).name || 'Someone';
    let calm = false;   // «he is unwell» must reach the second one to answer too, not only the first
    return msgs.filter(m => !m.pending).map(m => {
      if (m.role === 'user') { calm = !!m.calm; return m; }
      const t = _C.textOf(m);
      if (whoOf(m, room) === meId) return m;
      return Object.assign({}, m, { role: 'user', versions: [name(whoOf(m, room)) + ': ' + t], v: 0, inner: undefined, calm: calm || undefined });
    });
  }

  // her own manner from her card, said again before every reply in a room, so that two voices do not melt into one
  function voice(c) {
    const s = (String((c && c.directive) || '').replace(/\*/g, '').match(/[^.!?]+[.!?]+/g) || []).map(x => x.trim()).filter(x => !/asterisk|in quotes|sentences|length/i.test(x));
    let out = ''; for (const x of s) { if ((out + ' ' + x).length > 240) break; out += (out ? ' ' : '') + x; }
    return out || String((c && c.tag) || '');
  }

  // a name written in Latin also matches its Cyrillic spelling and its endings («Ruta» = «Руто», «Руті»; «Marisol» = «Марісоль»)
  const CYR = { a: 'аa', b: 'бb', c: 'сcк', d: 'дd', e: 'еєeи', f: 'фf', g: 'гґg', h: 'гхh', i: 'іиiї', j: 'йjж', k: 'кk', l: 'лlль', m: 'мm', n: 'нn', o: 'оo', p: 'пp', r: 'рr', s: 'сsз', t: 'тt', u: 'уuю', v: 'вv', y: 'иіyй', z: 'зz' };
  function nameRx(name) {
    const n = String(name).trim().toLowerCase(), stem = n.length >= 4 ? n.slice(0, -1) : n;
    const body = [...stem].map(ch => CYR[ch] ? '[' + CYR[ch] + ']' : rx(ch)).join('');
    return new RegExp('(?:^|[^\\p{L}])' + body + '\\p{L}{0,3}(?![\\p{L}])', 'iu');
  }
  // names a message addresses, in the order they appear
  function named(text, members, cards) {
    const t = String(text || ''), hits = [];
    for (const id of members) {
      const c = cards.find(x => x.id === id); if (!c || !c.name) continue;
      const m = nameRx(c.name).exec(t);
      if (m) hits.push([m.index, id]);
    }
    return hits.sort((a, b) => a[0] - b[0]).map(h => h[1]);
  }
  const addressesAll = text => BOTH.test(String(text || ''));

  // Saver: who answers his message. Named → they answer (several named = in the order named; «you two» = all).
  // Nobody named: the one who answered last, unless he asks for the other one or she has had MAX_IN_ROW replies in a row
  // (his own messages in between do not reset the count), then the other.
  function speakers(room, all, text, cards) {
    const msgs = all.filter(m => !m.pending && !m.pic);   // a picture of her is not a turn in the talk
    const ids = room.members;
    if (addressesAll(text)) return ids.slice();
    const n = named(text, ids, cards); if (n.length) return n;
    const lastA = [...msgs].reverse().find(m => m.role === 'assistant');
    let next = lastA ? whoOf(lastA, room) : ids[0];
    let run = 0;
    for (let i = msgs.length - 1; i >= 0; i--) { if (msgs[i].role !== 'assistant') continue; if (whoOf(msgs[i], room) !== next) break; run++; }
    if (lastA && (run >= MAX_IN_ROW || OTHER.test(String(text || '')))) next = ids[(ids.indexOf(next) + 1) % ids.length];
    return [next];
  }

  // the tail lines for her: who is here, what the others wear, the rule not to write for anyone else
  function tail(room, meId, cards, userName, wearOf) {
    const me = cards.find(c => c.id === meId), others = membersOf(room, cards).filter(c => c.id !== meId), u = userName || 'him';
    const names = others.map(c => c.name);
    const who = `You are in a room with ${u} and ${names.join(' and ')}${room.place ? ' (' + room.place + ')' : ''}. Their lines come to you as «Name: …».`;
    const wear = others.map(c => { const w = wearOf && wearOf(c.id); return w ? `${c.name} wears: ${String(w).slice(0, 200)}.` : ''; }).filter(Boolean).join(' ');
    const rule = `Write only as ${me.name}. Never write lines, actions or thoughts for ${names.concat(u).join(' or ')}. You may speak to ${names.join(' or ')}, not only to ${u}, and you may disagree with her.`;
    const theirs = names.join(' and '), v = voice(me);
    const self = `Stay ${me.name}, unlike ${theirs}. ${v ? 'Your manner: ' + v + ' ' : ''}Never take over the words, foreign words, jokes, gestures or rhythm of ${theirs}, even if your own earlier lines did. Do not describe what ${theirs} does, feels or how ${names.length > 1 ? 'they react' : 'she reacts'}: leave it to her.`;
    return [who, wear, rule, self].filter(Boolean).join('\n');
  }

  // stop sequences (the API takes at most 4) and the cut for a reply that starts writing for another
  const others = (room, meId, cards, userName) => membersOf(room, cards).filter(c => c.id !== meId).map(c => c.name).concat(userName ? [userName] : []);
  const stopFor = (room, meId, cards, userName) => others(room, meId, cards, userName).map(n => '\n' + n + ':').slice(0, 4);
  function cutOthers(text, names) {
    const t = String(text || '');
    if (!names.length) return t;
    const re = new RegExp('(?:^|\\n)[ \\t]*[*_]*(?:' + names.map(rx).join('|') + ')[*_]*[ \\t]*:', 'iu');
    const m = re.exec(t);
    return m ? t.slice(0, m.index).trimEnd() : t;
  }
  // everything the generator needs for her turn
  function forGenerate(room, meId, cards, userName, wearOf) {
    const names = others(room, meId, cards, userName);
    return { tail: tail(room, meId, cards, userName, wearOf), stop: stopFor(room, meId, cards, userName), guard: t => cutOthers(t, names), names };
  }

  return { SPEND, MAX_MEMBERS, MAX_IN_ROW, isRoom, voice, newRoom, cleanRoom, roomOf, membersOf, whoOf, view, named, addressesAll, speakers, tail, stopFor, cutOthers, forGenerate };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Rooms;
