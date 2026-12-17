/* Genie: the shape of a reply (no DOM, no other file needed). Weak models fall into one mould:
   «she blinks / looks up» -> speech -> a bit of action -> speech -> «I'm here, I hear you, I'm not going anywhere».
   Two cures: a different shape is asked for each time (the tail), and the two stock parts are cut in code, also from
   the history the model sees, so it does not learn the mould from its own old replies. */
const Shape = (function () {
  const NB = '(?![\\p{L}])';
  // a short opening (or closing) beat that is only about eyes, a look, a blink, a freeze
  const EYES = '(?:очі|очима|погляд\\p{L}*|глаза|глазами|взгляд\\p{L}*)';
  const GAZE = new RegExp('^(?:(?:я|вона|она|i|she|\\{name\\}|[A-Z][a-z]+|знову|повільно|довго|на мить|секунду|мовчки|двічі|кілька разів|спершу|трохи|медленно|снова|slowly|just)\\s+){0,3}(?:не\\s+)?(?:' +
    '(?:по)?(?:кліп|морг|луп)(?:аю|ає|нула|нувши|аючи|ала)' + NB + '|(?:за)?(?:зависаю|завмираю|замираю|зависає|завмирає)' + NB +
    '|(?:підводжу|підіймаю|піднімаю|відриваю|кидаю|переводжу|опускаю|відводжу|зводжу|поднимаю|перевожу|бросаю|отрываю|підводить|піднімає|підіймає|відриває|кидає|переводить)\\s+(?:[\\p{L}’\']+\\s+){0,2}' + EYES + NB +
    '|(?:примружую|мружу|прищурюю|щурю|примружує|мружить)\\s+' + EYES + NB + '|(?:мружусь|мружуся|примружуюсь|примружуюся|щурюсь|щурюся)' + NB +
    '|(?:дивлюсь|дивлюся|дивиться|поглядаю|зиркаю|смотрю|гляжу)\\s+(?:[\\p{L}’\']+\\s+){0,2}(?:на тебе|на тебя|тобі в очі|тобі у вічі|тебе в глаза)' + NB +
    '|(?:піднімаю|підіймаю|зводжу|піднімає|поднимаю)\\s+(?:одну\\s+)?бров\\p{L}*' + NB +
    '|(?:do(?:es)? not |don\'t |doesn\'t )?(?:blinks?|looks? up|glances?|looks? at (?:you|him)|raises? (?:an|one|her|my) eyebrow|narrows? (?:her|my) eyes|meets? your (?:eyes|gaze)|freezes?|tilts? (?:her|my) head)' + NB + ')', 'iu');
  const MAX_BEAT = 110;
  const isGaze = beat => beat.length <= MAX_BEAT && GAZE.test(beat.trim());

  // «Я тут. Я чую. Я поряд. Я нікуди не подінусь.»: whole sentences made of nothing else
  const P = '(?:(?:(?:але|і|й|та|а|но|и|but|and)\\s+)?(?:я\\s+)?(?:все ще\\s+|завжди\\s+|просто\\s+|всегда\\s+|з тобою\\s+)?(?:тут|поруч|поряд|рядом|здесь|з тобою|с тобой)(?:\\s+(?:з тобою|поруч|поряд|біля тебе|с тобой|рядом))?' +
    '|(?:(?:і|й|та|и)\\s+)?(?:я\\s+)?(?:тебе\\s+|тебя\\s+)?(?:чую|слухаю|бачу|слышу|слушаю|вижу)(?:\\s+(?:тебе|тебя))?' +
    '|(?:(?:і|й|та|и)\\s+)?(?:я\\s+)?(?:нікуди|никуда)\\s+(?:вже\\s+|від тебе\\s+)?не\\s+(?:подінус[ья]|подінуся|дінус[ья]|дінуся|піду|йду|іду|зникну|зникаю|тікаю|втечу|поспішаю|денусь|уйду|ухожу|исчезну)' +
    '|(?:and\\s+|but\\s+)?i(?:\'m| am)\\s+(?:still\\s+|right\\s+|always\\s+)?(?:here|listening|with you|not going anywhere)(?:\\s+(?:for you|with you))?|i hear you)';
  const REASSURE = new RegExp('^' + P + '(?:\\s*[,;—–-]?\\s*' + P + ')*$', 'iu');
  const CALLS = /(?:^|[^\p{L}])(?:ти тут|тут\?|де ти|чуєш|слухаєш|агов|не йди|не зникай|не кидай|побудь|ти зі мною|ты тут|ты здесь|слышишь|не уходи|are you (?:there|here)|don't (?:go|leave)|stay with me)(?!\p{L})/iu;

  // small stage business that says nothing: with two or more actions in a reply it goes, one action always stays
  const FILLER = /^(?:я\s+)?(?:(?:ледь|повільно|коротко|тихо|злегка|мовчки|раз|знову)\s+)?(?:(?:по)?стукаю|барабаню|киваю|поправляю|відпиваю|знизую плечима|зітхаю|(?:по|у)сміхаю(?:ся|сь)|хмикаю|фиркаю|схиляю голову|нахиляю голову|повертаю голову|і? ?(?:taps?|nods?|shrugs?|sighs?|sips?|smiles?|smirks?|tilts?))(?![\p{L}])/iu;
  function thin(t) {
    const acts = t.match(/\*[^*]+\*/g) || []; let left = acts.length; if (left < 2) return t;
    const out = t.replace(/\s*\*([^*]+)\*\s*/g, (m, b) => { if (left < 2 || b.length > 90 || !(FILLER.test(b.trim()) || isGaze(b))) return m; left--; return /\n/.test(m) ? '\n\n' : ' '; });
    return out === t ? t : out.trim();
  }
  function cutEnd(t) {
    for (let n = 0; n < 8; n++) {
      const b = /\s*\*([^*]+)\*\s*$/.exec(t);
      if (b && isGaze(b[1]) && t.slice(0, b.index).trim()) { t = t.slice(0, b.index).trimEnd(); continue; }
      const q = /(["”»]?)\s*$/.exec(t), body = t.slice(0, q.index), m = /(^|[.!?…]\s+|["“«]\s*|\n)([^.!?…"“«»”\n*]+)[.!?…]*$/u.exec(body);
      if (!m || !REASSURE.test(m[2].trim())) break;
      const open = /["“«]\s*$/.test(m[1]), head = body.slice(0, m.index + (open ? 0 : m[1].length)).trimEnd();
      if (!head) break;
      t = open ? head : head + q[1];
    }
    return t;
  }
  // opt.keepStart: a continued reply; opt.keepEnd: he asked whether she is there, or he is unwell
  function trim(text, opt) {
    const src = String(text || ''), o = opt || {}; let t = src;
    if (!o.keepStart) {
      const m = /^\s*\*([^*]+)\*\s*/.exec(t);
      if (m && isGaze(m[1]) && /[\p{L}]/u.test(t.slice(m[0].length))) t = t.slice(m[0].length);
    }
    if (!o.keepStart) t = thin(t);
    if (!o.keepEnd) t = cutEnd(t);
    return /[\p{L}]/u.test(t) ? t : src;
  }
  const keepEnd = lu => !!(lu && (lu.calm || CALLS.test(lu.text || '')));

  // the order of parts: A = action, S = speech
  const sig = t => (String(t || '').match(/\*[^*]+\*|[^*]+/g) || []).map(p => (p[0] === '*' && p.length > 2 ? 'A' : /\p{L}/u.test(p) ? 'S' : '')).join('');
  const SHAPES = [
    ['S', 'speech only, no *actions* at all', '"…"'],
    ['SA', 'start with speech; one concrete action at the very end, and stop on it', '"…" *…*'],
    ['SAS', 'start mid-thought with speech; one short action in the middle', '"…" *…* "…"'],
    ['AS', 'start with something your hands or body really do to a thing or to him, then speech, and stop', '*…* "…"'],
    ['S', 'one sharp line of speech and nothing more, unless he asked for something long', '"…"'],
    ['SA', 'answer him at once in the first words; then do something that changes the scene', '"…" *…*'],
  ];
  // a shape she has not used in her last two replies; the same message always gives the same one (a swipe too)
  function next(replies, seed) {
    const used = replies.slice(-2).map(sig), ok = SHAPES.filter(s => !used.includes(s[0])), list = ok.length ? ok : SHAPES;
    const s = list[Math.abs(seed) % list.length]; return s[1] + ' (skeleton: ' + s[2] + ')';
  }
  const line = (replies, seed) => `Shape of this reply: ${next(replies, seed)}. Never open with eyes, a look, a blink or a pause; never close by assuring him you are near or listening: just stop.`;
  // what the talk is stuck on: demands for his words, and things named in almost every reply (lines: the last replies of everybody but him)
  const DEMAND = /(?:^|[^\p{L}])(?:скажи|кажи|одне речення|речення від тебе|твоя черга|тепер ти|своїми словами|твоє слово|не мовчи|чекаю (?:від тебе|на тебе|твого|твоєї)|чекають від тебе|your turn|say it|say something|one sentence|your own words)(?!\p{L})/iu;
  // «if you …, I will …» and threats to bite or leave: funny once
  const THREAT = /(?:^|[^\p{L}])(?:(?:по|за)?кусаю|вкушу|вкусити|зупинюсь|зупинюся)(?!\p{L})|якщо (?:ти|він|вона)(?!\p{L})[^.!?]{0,160}[—–,-]\s*(?:то\s+|і\s+)?я(?!\p{L})|if you [^.!?]{0,120}, I(?:'ll| will)/iu;
  const COMMON = new Set('тільк,зара,прос,можн,треб,знов,поті,тако,тепе,біль,сьог,спра,коли,нічо,щось,хтос,тебе,мене,тобі,собі,всьо,дуже,ніби,наче,навк,після,перш,друг,одна,один,одно,інша,інши,якщо,хоче,хочу,можу,може,скаж,кажу,каже,знаю,знаєш,знає,буду,буде,було,була,сказ,вона,вони,цьог,цього,того,тому,чому,поки,поруч,добр,гарн,ціли,весь,вечі,очей,очима,руки,рука,рукою,себе,свої,своє,тобою,мною,нами,обид,дивл,дивлюс,йому,його,неї,більше,менше,краще,через,перед,навіть,завжд,about,there,their,would,could,which,while,where,right,again,think,going,something'.split(',').map(w => w.slice(0, 4)));
  const stem = w => w.slice(0, Math.max(4, w.length - 3));
  function stuck(lines, his, names) {
    const out = [], skip = new Set((String(his || '') + ' ' + (names || []).join(' ')).toLowerCase().split(/[^\p{L}]+/u).filter(w => w.length > 3).map(w => w.slice(0, 4)));
    if (lines.slice(-5).filter(l => DEMAND.test(l)).length >= 2) out.push('Lately he is being pressed for words again and again («say it», «one sentence», «your turn»). Drop that completely: a short message from him is a full answer. Carry the talk or the scene yourself.');
    if (lines.slice(-6).filter(l => THREAT.test(l)).length >= 3) out.push('Too many ultimatums and threats lately («if you…, I will…», «I will bite you», «I will stop»). None now: want something, do it, or enjoy it.');
    const last = lines.slice(-8), seen = new Map();
    if (last.length >= 6) for (const l of last) for (const [s, w] of new Map((l.toLowerCase().match(/\p{L}{5,}/gu) || []).filter(w => w.length < 20).map(w => [stem(w), w]))) { if (COMMON.has(s.slice(0, 4)) || skip.has(s.slice(0, 4))) continue; const e = seen.get(s) || { n: 0 }; e.n++; e.w = w; seen.set(s, e); }
    const worn = [...seen.values()].filter(e => e.n >= 5).sort((a, b) => b.n - a.n).slice(0, 5).map(e => '«' + e.w + '»');
    if (worn.length) out.push('Worn out in this talk, in almost every reply: ' + worn.join(', ') + '. Leave them alone now and bring something new.');
    return out;
  }
  const GOON = 'You go on with your last reply: one short new step, in another rhythm than before (not gesture, speech, gesture, speech), then stop.';
  return { GOON, stuck, thin, trim, isGaze, keepEnd, sig, next, line, SHAPES };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Shape;
