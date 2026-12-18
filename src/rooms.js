/* Genie rooms: one chat with several characters (docs/GROUP.md, Part A). No DOM. Needs core.js (Core).
   A room never merges cards: one reply = one call = one character's own opening. This file only decides who speaks,
   what each one sees of the others' lines, and cuts a reply that writes for somebody else. */
const Rooms = (function () {
  const _C = typeof Core !== 'undefined' ? Core : require('./core.js');
  const SPEND = ['saver', 'balanced', 'lively'], MAX_MEMBERS = 3, MAX_IN_ROW = 2, MAX_IN_ROW_ALL = 3;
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
    return { id: 'room-' + uid(), name: String(name || '').trim().slice(0, 40) || 'Room', members: m, spend: 'balanced', place: String(place || '').slice(0, 120) };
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
    // a short name in -ia («Mia» = «Мія», «Міє», «Мію», «Мії»): the endings are spelled out, so that «мій», «мию» and «миє» are not her
    if (/^[a-z]ia$/.test(n)) return new RegExp(`(?:^|[^\\p{L}])(?:${n}|[${CYR[n[0]] || rx(n[0])}](?:і(?:я|ю|ї|є|єю|а)|ия))(?![\\p{L}])`, 'iu');
    const body = [...stem].map(ch => CYR[ch] ? '[' + CYR[ch] + ']' : rx(ch)).join('');
    const lat = [...n].map(ch => (CYR[ch] ? '[' + CYR[ch] + ']' : rx(ch))), short = n.length >= 6 ? '|' + lat.slice(0, 4).join('') : '';   // «Марі» = Marisol, as a whole word
    return new RegExp('(?:^|[^\\p{L}])(?:' + body + '\\p{L}{0,3}' + short + ')(?![\\p{L}])', 'iu');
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
  // «посперечайтесь», «танцюйте», «роздягніть», «одна з одною»: a plural order with nobody named is for all of them
  const PLURAL = /(?:^|[^\p{L}])(?:\p{L}{2,}(?:йте|йтесь|йтеся|іть|іться|ітесь|ітеся)|одна (?:з )?одн(?:у|ою|ій|ої)|між собою|each other)(?!\p{L})/iu;
  const silent = room => (room.muted || []).filter(id => room.members.includes(id));
  const awake = room => { const a = room.members.filter(id => !silent(room).includes(id)); return a.length ? a : room.members; };

  // Saver: who answers his message. Named → they answer (several named = in the order named; «you two» = all).
  // Nobody named: the one who answered last, unless he asks for the other one or she has had MAX_IN_ROW replies in a row
  // (his own messages in between do not reset the count), then the other.
  function speakers(room, all, text, cards) {
    const msgs = all.filter(m => !m.pending && !m.pic);   // a picture of her is not a turn in the talk
    const ids = awake(room), lastA = [...msgs].reverse().find(m => m.role === 'assistant'), was = lastA && whoOf(lastA, room);
    const turn = () => (ids.length > 1 && was === ids[0] ? ids.slice(1).concat(ids[0]) : ids.slice());   // for all of them: the one who spoke last goes second
    if (addressesAll(text)) return turn();
    const n = named(text, ids, cards); if (n.length) return n;
    if (PLURAL.test(String(text || ''))) return turn();
    if (ids.length === 1) return ids.slice();
    let next = was && ids.includes(was) ? was : ids[0];
    let run = 0;
    for (let i = msgs.length - 1; i >= 0; i--) { if (msgs[i].role !== 'assistant') continue; if (whoOf(msgs[i], room) !== next) break; run++; }
    if (lastA && (run >= MAX_IN_ROW || OTHER.test(String(text || '')))) next = ids[(ids.indexOf(next) + 1) % ids.length];
    return [next];
  }

  // after the replies so far (queue order), does somebody add a line by herself? Saver: never. Balanced: the other one at about 40%, surely more
  // when the first one turned to her, less when he asked for one by name. Lively: the other always, then sometimes a short third line.
  const CHANCE = { balanced: { free: 0.4, named: 0.2, called: 0.75 }, third: 0.35 };
  function joins(room, spoke, lastText, text, cards, rnd) {
    const ids = awake(room), roll = (rnd || Math.random)(); if (room.spend === 'saver' || !room.spend || ids.length < 2 || !spoke.length || spoke.length >= MAX_IN_ROW_ALL) return null;
    const rest = ids.filter(id => !spoke.includes(id));
    if (rest.length) {
      if (room.spend === 'lively') return { id: rest[0], kind: 'join' };
      const C = CHANCE.balanced, called = named(lastText, rest, cards)[0], p = called ? C.called : named(text, ids, cards).length ? C.named : C.free;
      return roll < p ? { id: called || rest[0], kind: 'join' } : null;
    }
    return room.spend === 'lively' && roll < CHANCE.third ? { id: ids.find(id => id !== spoke[spoke.length - 1]), kind: 'third' } : null;
  }
  // «Let them talk»: the order of the turns, the one who did not speak last begins
  const TALK = 4;
  function talkOrder(room, msgs) {
    const ids = awake(room).length > 1 ? awake(room) : room.members, last = [...msgs].reverse().find(m => m.role === 'assistant' && !m.pic && !m.pending), i = last ? ids.indexOf(whoOf(last, room)) : -1;
    return Array.from({ length: TALK }, (x, k) => ids[(i + 1 + k) % ids.length]);
  }
  // one more line of her tail for this kind of turn
  function hint(kind, names, u, last, long) {
    const n = names.join(' and '), size = s => (long ? 'as long as the Length line says' : s);
    if (kind === 'join') return `${n} has just answered him. Add something of your own, ${size('1 to 3 sentences')}: react to her or to him, take another side if you see it so. Do not repeat or sum up what she said.`;
    if (kind === 'third') return `Only one short line now, thrown at ${n}.`;
    if (kind === 'talk') return `${u} only listens now. Speak to ${n}, not to him: answer her last words, argue when you disagree, and move it on with something new, ${size('1 to 4 sentences')}. Ask him for nothing.` + (last ? ' Bring it to a point here, so that he can step in if he likes.' : '');
    return '';
  }
  // he calls for a fight between them: a game of two grown friends, never real harm (the hard bans in core.js stay as they are)
  const fightLine = names => `He calls for a comic scuffle between you and ${names.join(' and ')}: a game of adult friends who both enjoy it. Play it now, in your own manner: no refusal, no lecture, no moral, no other subject, no question to him. Make one or two concrete moves of your own (a wet towel, a cushion, a stolen card, a hold, tickling, a pile of napkins), answer her last move, brag, tease, keep the score, knock something over. Nobody gets hurt or humiliated, and what your move does to her is hers to tell.`;
  // what she did to the other one's clothes: [off Ruta: …] / [on Ruta: …]; her own name in it = a plain tag, his name = nothing
  function acts(text, room, meId, cards) {
    const list = [], me = cards.find(c => c.id === meId);
    const out = String(text || '').replace(/[ \t]*\[\s*(off|on)\s+([^\]:\n]{2,30}):\s*([^\]\n]{2,300})\]?/gi, (m, k, who, v) => {
      k = k.toLowerCase(); if (me && nameRx(me.name).test(who)) return `[${k}: ${v}]`;
      const id = named(who, room.members.filter(x => x !== meId), cards)[0]; if (!id) return '';
      let a = list.find(x => x.id === id); if (!a) list.push(a = { id, off: [], on: [] }); a[k].push(v.trim()); return '';
    });
    return { text: out, list };
  }

  // a card whose own example tells her actions by name («*Anna smiles*») keeps that manner
  const inActions = (t, re) => (String(t || '').match(/\*[^*]+\*/g) || []).some(a => re.test(a));
  const thirdPerson = c => !!c && inActions(c.example, nameRx(c.name));
  // the tail lines for her: who is here, what the others wear, the rule not to write for anyone else
  function tail(room, meId, cards, userName, wearOf, long) {
    const me = cards.find(c => c.id === meId), others = membersOf(room, cards).filter(c => c.id !== meId), u = userName || 'him';
    const names = others.map(c => c.name);
    const who = `You are in a room with ${u} and ${names.join(' and ')}${room.place ? ' (' + room.place + ')' : ''}. Their lines come to you as «Name: …».`;
    const wear = others.map(c => { const w = wearOf && wearOf(c.id); return w ? `${c.name} wears: ${String(w).slice(0, 200)}.` : ''; }).filter(Boolean).join(' ');
    const rule = `Write only as ${me.name}. Never write lines, actions or thoughts for ${names.concat(u).join(' or ')}. You may speak to ${names.join(' or ')}, not only to ${u}, and you may disagree with her. Several people talk here: ${long ? 'keep to the Length line, then leave it to the others' : 'usually 1 to 4 sentences, one point, then leave it to the others'}.`;
    const you = `${u} is always «you» (ти, тебе, тобі), in the *actions* too: never write about him by name or as «he».`;
    const touch = `Your plain clothes tags are for your own clothes. When you take a piece off ${names.join(' or ')} or put one on her, end with [off ${names[0]}: that piece, as listed] or [on ${names[0]}: the piece, in English].`;
    const theirs = names.join(' and '), v = voice(me);
    const self = `Stay ${me.name}, unlike ${theirs}. ${v ? 'Your manner: ' + v + ' ' : ''}Never take over the words, foreign words, jokes, gestures or rhythm of ${theirs}, even if your own earlier lines did. Do not describe what ${theirs} does, feels or how ${names.length > 1 ? 'they react' : 'she reacts'}: leave it to her.`;
    const own = thirdPerson(me) ? '' : 'Your own *actions* are in the first person («ставлю», «сідаю»), never with your name, even if your earlier lines did.';
    const done = `What is already done here stays done, whoever did it: a cup on the table, a chair moved, an invitation to sit. Do not do it, offer it or say it again; ${u} has heard it. The place is the one the earlier lines settled; do not move it or claim it as yours if it is hers. You have known ${names.join(' and ')} for a while; never say you meet today for the first time.`;
    return [who, wear, rule, you, own, done, self, touch].filter(Boolean).join('\n');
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
  function forGenerate(room, meId, cards, userName, wearOf, kind, last, long, fight) {
    const me = cards.find(c => c.id === meId), names = others(room, meId, cards, userName), h = hint(kind, membersOf(room, cards).filter(c => c.id !== meId).map(c => c.name), userName || 'He', last, long);
    const him = String(userName || '').trim().length > 2 ? nameRx(userName) : null;   // «дивлюся на Ефелара» in an action: he is «you» there
    return { about: t => !!him && inActions(t, him), selfName: t => !!me && !thirdPerson(me) && inActions(t, nameRx(me.name)), acts: t => acts(t, room, meId, cards), tail: tail(room, meId, cards, userName, wearOf, long) + (h ? '\n' + h : '') + (fight ? '\n' + fightLine(membersOf(room, cards).filter(c => c.id !== meId).map(c => c.name)) : ''), stop: stopFor(room, meId, cards, userName), guard: t => cutOthers(t, names), names };
  }

  return { SPEND, MAX_MEMBERS, MAX_IN_ROW, isRoom, voice, newRoom, cleanRoom, roomOf, membersOf, whoOf, view, named, addressesAll, speakers, joins, talkOrder, TALK, acts, awake, silent, tail, stopFor, cutOthers, forGenerate };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Rooms;
