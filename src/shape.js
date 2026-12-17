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
    if (!o.keepEnd) t = cutEnd(t);
    return /[\p{L}]/u.test(t) ? t : src;
  }
  const keepEnd = lu => !!(lu && (lu.calm || CALLS.test(lu.text || '')));

  // the order of parts: A = action, S = speech
  const sig = t => (String(t || '').match(/\*[^*]+\*|[^*]+/g) || []).map(p => (p[0] === '*' && p.length > 2 ? 'A' : /\p{L}/u.test(p) ? 'S' : '')).join('');
  const SHAPES = [
    ['S', 'speech only, no *actions* at all'],
    ['SA', 'start with speech; one concrete action at the very end, and stop on it'],
    ['SAS', 'start mid-thought with speech; one short action in the middle'],
    ['AS', 'start with something your hands or body really do to a thing or to him, then speech, and stop'],
    ['S', 'one sharp line of speech and nothing more, unless he asked for something long'],
    ['SA', 'answer him at once in the first words; then do something that changes the scene'],
  ];
  // a shape she has not used in her last two replies; the same message always gives the same one (a swipe too)
  function next(replies, seed) {
    const used = replies.slice(-2).map(sig), ok = SHAPES.filter(s => !used.includes(s[0])), list = ok.length ? ok : SHAPES;
    return list[Math.abs(seed) % list.length][1];
  }
  const line = (replies, seed) => `Shape of this reply: ${next(replies, seed)}. Never open with eyes, a look, a blink or a pause; never close by assuring him you are near or listening: just stop.`;
  const GOON = 'You go on with your last reply: one short new step, in another rhythm than before (not gesture, speech, gesture, speech), then stop.';
  return { GOON, trim, isGaze, keepEnd, sig, next, line, SHAPES };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Shape;
