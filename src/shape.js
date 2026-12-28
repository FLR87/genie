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
  const SHARP = 'one sharp line';
  function next(replies, seed, size) {
    const all = size === 'M' ? SHAPES.filter(s => !s[1].startsWith(SHARP)) : SHAPES;
    const used = replies.slice(-2).map(sig), ok = all.filter(s => !used.includes(s[0])), list = ok.length ? ok : all;
    const s = list[Math.abs(seed) % list.length]; return s[1] + ' (skeleton: ' + s[2] + ')';
  }
  const line = (replies, seed, size) => `Shape of this reply: ${size === 'L' ? 'two or three paragraphs, mostly speech, the thought unfolding from one to the next; one or two actions at most' : next(replies, seed, size)}. Never open with eyes, a look, a blink or a pause; never close by assuring him you are near or listening: just stop.`;
  // the same when he wants long messages: the short skeletons do not fit there
  const lineLong = 'Shape of this reply: several paragraphs, speech and actions mixed in another order than in the last replies. Never open with eyes, a look, a blink or a pause; never close by assuring him you are near or listening: just stop.';
  // what the talk is stuck on: demands for his words, and things named in almost every reply (lines: the last replies of everybody but him)
  const DEMAND = /(?:^|[^\p{L}])(?:скажи|кажи|одне речення|речення від тебе|твоя черга|тепер ти|своїми словами|твоє слово|не мовчи|чекаю (?:від тебе|на тебе|твого|твоєї)|чекають від тебе|розкажи (?:мені|нам|щось)|одн[ау] спроб[ау]|що там у тебе|вирішуй сам|your turn|say it|say something|one sentence|your own words|tell me something)(?!\p{L})/iu;
  // «if you …, I will …» and threats to bite or leave: funny once
  const THREAT = /(?:^|[^\p{L}])(?:(?:по|за)?кусаю|вкушу|вкусити|зупинюсь|зупинюся)(?!\p{L})|якщо (?:ти|він|вона)(?!\p{L})[^.!?]{0,160}[—–,-]\s*(?:то\s+|і\s+)?я(?!\p{L})|if you [^.!?]{0,120}, I(?:'ll| will)/iu;
  const COMMON = new Set('тільк,зара,прос,можн,треб,знов,поті,тако,тепе,біль,сьог,спра,коли,нічо,щось,хтос,тебе,мене,тобі,собі,всьо,дуже,ніби,наче,навк,після,перш,друг,одна,один,одно,інша,інши,якщо,хоче,хочу,можу,може,скаж,кажу,каже,знаю,знаєш,знає,буду,буде,було,була,сказ,вона,вони,цьог,цього,того,тому,чому,поки,поруч,добр,гарн,ціли,весь,вечі,очей,очима,руки,рука,рукою,себе,свої,своє,тобою,мною,нами,обид,дивл,дивлюс,йому,його,неї,більше,менше,краще,через,перед,навіть,завжд,about,there,their,would,could,which,while,where,right,again,think,going,something'.split(',').map(w => w.slice(0, 4)));
  const stem = w => w.slice(0, Math.max(4, w.length - 3));
  // 0.28.3: a thing she keeps grabbing (a bolt, a jar, a cup): in 2 of her last 3 replies, four letters are enough
  const EVERY = new Set('того,щоб,бути,чому,ось,отак,навп,трох,лише,саме,який,яка,яке,якою,якщ,якби,кожн,нічо,близ,ближ,сиді,сідаю,сіда,став,клад,беру,дивл,відп,відс,підс,підт,прив,слух,дума,розк,пита,робл,робит,люди,люде,людин,день,дня,ніч,час,часу,вечо,вечі,раз,разу,слов,сло,річ,речі,двер,голо,паль,доло,плеч,лікт,колін,облич,губи,губ,очі,стіл,стол,стол,поря,пору,напр,усмі,смію,тихо,кажу,скаж,знач,прос,зовс,майж,тіль,одну,одні,дві,двоє,трет,пере,потр,треб,можеш,може,могл,було,була,були,буде,будеш,є,нема,немає,свої,своїх,твоє,твої,твоя,твою,моє,мої,моя,мою'.split(',').map(w => w.slice(0, 4)));
  function props(lines, skip) {
    const last = lines.slice(-3), seen = new Map(); if (last.length < 2) return [];
    for (const l of last) for (const [s, w] of new Map((l.toLowerCase().match(/\p{L}{4,}/gu) || []).filter(w => w.length < 14).map(w => [w.slice(0, 4), w]))) { if (COMMON.has(s) || EVERY.has(s) || skip.has(s)) continue; const e = seen.get(s) || { n: 0 }; e.n++; e.w = w; seen.set(s, e); }
    return [...seen.values()].filter(e => e.n >= 2).sort((a, b) => b.n - a.n).slice(0, 6).map(e => '«' + e.w + '»');
  }
  function stuck(lines, his, names, close) {
    const out = [], skip = new Set((String(his || '') + ' ' + (names || []).join(' ')).toLowerCase().split(/[^\p{L}]+/u).filter(w => w.length > 3).map(w => w.slice(0, 4)));
    if (lines.slice(-5).filter(l => DEMAND.test(l)).length >= 2) out.push('Lately he is being pressed for words again and again («say it», «one sentence», «your turn»). Drop that completely: a short message from him is a full answer. Carry the talk or the scene yourself.');
    if (lines.slice(-6).filter(l => THREAT.test(l)).length >= 3) out.push('Too many ultimatums and threats lately («if you…, I will…», «I will bite you», «I will stop»). None now: want something, do it, or enjoy it.');
    if (close) return out;
    const near = props(lines, skip); if (near.length) out.push('Already in your last replies: ' + near.join(', ') + '. If it is a thing of yours, a prop in your hands or your own news, it is used up: not a word about it now, and no other prop in its place. If it is his subject, go on freely.');
    const last = lines.slice(-8), seen = new Map();
    if (last.length >= 6) for (const l of last) for (const [s, w] of new Map((l.toLowerCase().match(/\p{L}{5,}/gu) || []).filter(w => w.length < 20).map(w => [stem(w), w]))) { if (COMMON.has(s.slice(0, 4)) || skip.has(s.slice(0, 4))) continue; const e = seen.get(s) || { n: 0, late: 0 }; e.n++; if (last.indexOf(l) >= last.length - 6) e.late++; e.w = w; seen.set(s, e); }
    const worn = [...seen.values()].filter(e => e.n >= 5 || e.late >= 4).sort((a, b) => b.n - a.n).slice(0, 5).map(e => '«' + e.w + '»');
    if (worn.length) out.push('Worn out in this talk, in almost every reply: ' + worn.join(', ') + '. Leave them alone now and bring something new.');
    return out;
  }
  // ---- 0.23.1: habits of the model, the same for every character (found in the owner's first long talk with Mia) ----
  // «здивувався чи зрадів?», «чи бо не міг заснути, чи бо …?»: a questionnaire. Not «скажи, чи ти …?» (a plain yes / no)
  const EITHER = /[\p{L}]{2,}(?:\s+(?:чи|або|или|or)\s+|,\s+(?:чи|або|или|or)\s+(?:бо|щоб|хочеш|просто|потому|because|just)\s+)[^.!?\n]{2,}\?|(?:обидва|обидві) варіант|(?:смішне|серйозне|серйозно) чи (?:серйозн|смішн)/iu;
  // «це не сором, це просто вечір», «не тому, що …, а тому, що …»
  const NOT_BUT = /(?:^|[^\p{L}])(?:не|not)\s[^.!?*"\n]{2,70}?(?:,|\s[—–-])\s*(?:а|це|it's|but)\s(?=\p{L})/giu;
  // the same across a full stop or with «через»: «це вже не про чай. Це про дім», «не через тебе — через дощ»
  const NOT_ABOUT = /(?:^|[^\p{L}])не (про|через|для|до) [^.!?\n"*]{2,60}(?:[.,]|\s[—–-])\s*(?:це\s+)?\1(?!\p{L})/giu;
  // «я розповім перша», «зараз розкажу»: said, and then the reply ends
  const PROMISE = /(?:^|[^\p{L}])(?:я\s+(?:тобі\s+|вам\s+)?(?:зараз\s+|потім\s+)?(?:розповім|розкажу)|(?:розповім|розкажу)\s+(?:тобі|вам|про|чому|як)|(?:розповідаю|розказую|розповім|розкажу|рассказываю|расскажу)\s+(?:я\s+)?(?:перша|тобі|щось|одн\p{L}+|перв\p{L}+|тебе)|(?:зараз|тоді|тож|а я|сейчас)\s+(?:я\s+)?(?:розповім|розкажу|расскажу)|я\s+(?:почну\s+)?перша|I(?:'ll| will) (?:tell you|go first)|let me tell you)(?!\p{L})/iu;
  // lines: her own last replies, oldest first
  function habits(lines, quiet) {
    const out = [], last = lines[lines.length - 1] || '';
    if (lines.slice(-4).some(l => EITHER.test(l))) out.push('You gave him a choice between two answers lately («this or that?»). None in this reply: guess for yourself, say your guess, and go on from it.');
    if (!quiet && (PROMISE.test(last) || lines.slice(-6).filter(l => PROMISE.test(l)).length >= 2)) out.push('You promised lately to tell something and did not; it is you who tells it, not he. If it is still untold and his message is not about something more important, tell it now: one concrete small story from your life with a beginning and an end. Never announce a story and stop, and ask nothing in exchange for it.');
    if (lines.slice(-3).reduce((n, l) => n + (l.match(NOT_BUT) || []).length + (l.match(NOT_ABOUT) || []).length, 0) >= 2) out.push('Worn-out pattern: «not X, but Y», «it is not X, it is Y». Do not use it in this reply; say Y and nothing else.');
    return out;
  }
  // how long she may be when the length is «auto»: counted from his message, because the model calls every talk «a scene» and writes five paragraphs to five words
  const TOO_LONG = /(?:так|дуже|занадто|стільки|за)?\s*(?:багато|много)\s+(?:слів|букв|тексту|слов|текста)|(?:пиши|відповідай|кажи|говори|можна|давай|будь|отвечай)\s+(?:\p{L}+\s+)?(?:коротше|короче|стисліше)|менше (?:слів|тексту)|(?:пишіть|відповідайте)\s+(?:\p{L}+\s+)?(?:коротше|короче)|(?:задовг|(?:занадто|надто|дуже) довг)\p{L}*\s+(?:повідомл|відповід|репл|текст)\p{L}*|(?:повідомл|відповід|репл)\p{L}*[^.!?\n]{0,30}(?:коротш|задовг)\p{L}*|коротш\p{L}+\s+(?:повідомл|відповід|репл)|too many words|too long|(?:be|write|keep it) (?:brief|short\p{L}*)/iu;
  const LONGER = /(?:пиши|відповідай|розказуй|розповідай|кажи|давай|хочу|можна)\s+(?:\p{L}+\s+)?(?:довше|довші|детальніше|докладніше|більше)|write (?:longer|more)|more detail/iu;
  // «щоб ваші повідомлення були довшими», «пиши довше»: he wants longer messages from now on, until he says «shorter»
  const LONG = /(?:пиши|пишіть|відповідай|відповідайте|говори|говоріть|балакай\p{L}*)\s+(?:\p{L}+\s+)?(?:довше|довші|більше (?:тексту|слів))|(?:повідомлен|відповід|репл|смс)\p{L}*[^.!?\n]{0,30}(?:довш(?:і|ими|их)|довше)(?!\p{L})|довш(?:і|ими|их)\s+(?:повідомлен|відповід|репл|смс)|write (?:longer|more)|longer (?:messages|replies|answers)/iu;
  const NO_LONG = /(?:^|[^\p{L}])(?:не (?:пиши|пишіть|треба|хочу|люблю)|стали|стало|don't)(?!\p{L})/iu;
  // 'long' | 'brief' | '': what he last said about the length of her messages (his: oldest first)
  function wants(his) {
    let w = ''; for (const t of his || []) { if (LONG.test(t) && !NO_LONG.test(t)) w = 'long'; else if (TOO_LONG.test(t)) w = 'brief'; else if (LONGER.test(t) && w === 'brief') w = ''; }
    return w;
  }
  const ASKS = /(?:^|[^\p{L}])(?:розкажи|розповідай|розповіси|розкажеш|розкаж\p{L}*|поясни|опиши|обіцял\p{L}*|історі\p{L}*|казк\p{L}*|детальн\p{L}*|расскажи|объясни|опиши|tell me|explain|describe|story)(?!\p{L})/iu;
  // «рулюй сама», «вгадай», «придумай щось», «пофіг»: he gives her the wheel. A clear phrase holds for his next messages too, a shrug («не знаю», «пофіг») only for this one
  const WHEEL = /(?:^|[^\p{L}])(?:(?:рулюй|рули|керуй|веди|вирішуй|вирішиш|обирай|вибирай|думай|придумуй|придумай|вгадуй|вгадай|решай|выбирай|придумай|угадай)\s+(?:\p{L}+\s+)?(?:сама|самій|щось|що-небудь|шось|что-нибудь)|(?:сама|давай сама|тоді сама)\s+(?:\p{L}+\s+)?(?:рулюй|рули|керуй|веди|вирішуй|вирішиш|обирай|вибирай|думай|придумуй|придумай|вгадуй|вгадай|решай|выбирай|угадай)|рулюй|вгадуй|на твій (?:розсуд|вибір|смак)|як (?:сама )?(?:хочеш|знаєш|скажеш)|здивуй мене|бери кермо|you (?:decide|choose|lead|drive)|up to you|surprise me|your (?:call|choice)|just guess)(?!\p{L})/iu;
  const SHRUG = /^[\s*"«(]*(?:(?:та|ну|хз|блін|мені|я|просто|чесно|й)[\s,]+)*(?:не знаю|хз|пофіг|байдуже|все одно|всеодно|однаково|без різниці|будь-що|шо завгодно|що завгодно|пофиг|всё равно|idk|whatever|anything)(?:[\s,]+\p{L}+){0,2}[\s.!?…)*"»]*$/iu;
  const BACK = /(?:^|[^\p{L}])(?:ні|не треба|стоп|стій|досить|хочу|давай я|тепер я|no|stop|wait|нет|хватит)(?!\p{L})/iu;
  function drives(his) {
    const last = his[his.length - 1]; if (!last) return false; if (WHEEL.test(last) || SHRUG.test(last)) return true;
    for (let i = his.length - 1; i >= Math.max(0, his.length - 4); i--) { if (WHEEL.test(his[i])) return true; if (BACK.test(his[i])) return false; }
    return false;
  }
  const wheel = his => (drives(his) ? 'He has given you the wheel. Decide by yourself: pick the subject, the place, what happens next, and do it in this very reply, one concrete thing. What you do not know about him, guess out loud as your own cheeky guess; a wrong guess is half the fun and he will correct you. No question to him, no asking for permission or for more details, and never say that you cannot, or that you need to know first. His «no» still stops you at once.' : '');
  const count = t => (String(t || '').match(/[\p{L}\p{N}’']+/gu) || []).length;
  // his: his messages, oldest first; o.scene: roleplay; o.owed: she has a story to tell. '' = the usual «adapt» line
  const big = his => ASKS.test(his[his.length - 1] || '') || drives(his);   // he asks for something that needs room
  function room(his, o) {
    const last = his[his.length - 1]; if (!last) return ''; o = o || {};
    const w = o.asked != null ? o.asked : wants(his), brief = w === 'brief';
    if (w === 'long') return `Length: he asked for LONGER messages. ${o.scene ? '150 to 350' : '120 to 260'} words, two to four paragraphs, even when his own message is short. Fill them with something that happens, with details and with a small story or opinion of your own, not with the same thing said twice.`;
    const n = count(last), big = ASKS.test(last) || o.owed || drives(his), base = big ? (brief ? 110 : 180) : n <= 12 ? (brief ? 50 : 70) : n <= 40 ? (brief ? 70 : 110) : (brief ? 110 : 180), max = o.detailed && !brief ? Math.round(base * 1.8) : base, cap = o.scene ? Math.round(max * 1.6) : max;
    return `Length: at most ${cap} words in all.` + (!big && n <= 12 ? ` He wrote ${n === 1 ? 'one word' : n + ' words'}; answer in kind: ${o.scene ? 'one beat of the scene' : o.detailed && !brief ? 'three to six sentences and at most two actions' : 'one to three sentences and at most one action'}, one thought, then stop.` : ' Stop when the thought is said.') + (brief ? ' He has told you that you use too many words: remember it.' : '');
  }
  // 0.28.2: how much she says is not one number: a line, a normal reply or a thought unfolded. Decided by his message, by how talkative she is (o.talk 0-10) and by chance
  // (o.seed: the same message always gives the same size); never the same size three times in a row (hers: her last replies, oldest first)
  const SIZES = { S: [8, 35], M: [50, 95], L: [110, 190], XL: [170, 280] };
  const sizeOf = t => { const n = count(t); return n <= 42 ? 'S' : n <= 102 ? 'M' : 'L'; };
  const OPINION = /[?？]|(?:^|[^\p{L}])(?:як думаєш|що думаєш|шо думаєш|твоя думка|чому|чого|навіщо|порадь|what do you think|why)(?!\p{L})/iu;
  function size(his, hers, o) {
    const last = his[his.length - 1] || '', n = count(last), talk = o.talk == null ? 5 : Number(o.talk);
    if (big(his)) return talk + (o.detailed ? 2 : 0) >= 6 ? 'XL' : 'L';
    let x = (o.seed % 1000) / 1000 + (talk - 5) * 0.06 + (o.detailed ? 0.15 : 0);
    x += lull(his) ? -0.25 : (n >= 25 ? 0.4 : n >= 8 ? 0.15 : 0) + (OPINION.test(last) ? 0.12 : 0);
    let s = x < 0.3 ? 'S' : x < 0.8 ? 'M' : 'L';
    const two = hers.slice(-2).map(sizeOf);
    if (two.length === 2 && two[0] === s && two[1] === s) s = s === 'M' ? (x < 0.55 ? 'S' : 'L') : 'M';
    return s === 'L' && lull(his) ? 'M' : s;
  }
  const SAY = {
    S: 'One quick line or two, said and done; no question needed.',
    M: 'A normal reply: your reaction and one real thought with a reason or a detail.',
    L: 'You have something to say here, so unfold it: what you think and why, a concrete detail or an example, where you would argue, what follows from it. All of it about the same thing, each sentence adding something new; no filler gestures, no list of questions.',
  };
  SAY.XL = SAY.L;
  function rhythm(s, scene) { const [a, b] = SIZES[s], k = scene ? 1.3 : 1; return `Length of this reply: ${Math.round(a * k)} to ${Math.round(b * k)} words. ${SAY[s]}`; }
  // 0.23.5: «побийтеся», «cat fight»: he calls for a comic scuffle between the two of them (rooms); holds for his next message too, until «стоп»
  const FIGHT = /(?:^|[^\p{L}])(?:(?:по)?бийте?с[ья]|(?:по)?бийтеся|(?:по)?боріться|поборіться|бійк\p{L}*|подеріться|поборюкайтес[ья]|подушк\p{L}* в бій|cat ?fights?|pillow fight|wrestle|fight each other)(?!\p{L})/iu;
  const CALM = /(?:^|[^\p{L}])(?:стоп|стій|досить|годі|хватит|миріться|помиріться|не (?:треба|бийтес[ья]|бийтеся)|без бійк\p{L}*|stop|enough)(?!\p{L})/iu;
  function scuffle(his) {
    for (let i = his.length - 1; i >= Math.max(0, his.length - 2); i--) { if (CALM.test(his[i])) return false; if (FIGHT.test(his[i])) return true; }
    return false;
  }
  // a sentence she or the other one has already said in the last replies (seven words in a row the same) is cut, with what follows from the same old speech
  const wordsOf = t => (String(t || '').toLowerCase().match(/[\p{L}\p{N}’']+/gu) || []);
  function unrepeat(text, lines) {
    const N = 7, old = (lines || []).map(l => { const w = wordsOf(l), g = new Set(); for (let i = 0; i + N <= w.length; i++) g.add(w.slice(i, i + N).join(' ')); return { g, w: new Set(w) }; });
    if (!old.some(o => o.g.size)) return text;
    let hit = false;
    const clean = body => {
      let src = null;
      return (body.match(/[^.!?…]+[.!?…]*\s*/gu) || [body]).filter(s => {
        const w = wordsOf(s); if (!w.length) return true;
        for (let i = 0; i + N <= w.length; i++) { const k = w.slice(i, i + N).join(' '), o = old.find(x => x.g.has(k)); if (o) { src = o; hit = true; return false; } }
        if (src && w.filter(x => src.w.has(x)).length >= w.length * 0.8) return false;
        src = null; return true;
      }).join('').trim();
    };
    const out = String(text || '').split(/\n{2,}/).map(p => p.replace(/"([^"]+)"|\*([^*]+)\*|[^"*]+/g, (m, q, a) => { if (!q && !a) { if (!/\p{L}/u.test(m)) return m; const r = clean(m); return r ? (/^\s/.test(m) ? ' ' : '') + r + (/\s$/.test(m) ? ' ' : '') : ' '; } const r = clean(q || a), c = m[0]; return r ? c + r + c : ''; }).replace(/[ \t]{2,}/g, ' ').trim()).filter(Boolean).join('\n\n');
    return hit && out.length >= String(text).length * 0.35 ? out : text;   // never leaves a stub
  }
  // 0.23.6: he talks about his own hard things (not an illness or a crisis: that is the calm mark): one clear phrase, or two lighter ones close together.
  // It holds for his next six messages, so a short «тримаюсь» does not open the door to her letters and card tricks again
  const HEAVY = /(?:^|[^\p{L}])(?:не пам.?ятаю,? коли (?:в?\s?останн|я)|(?:стані|режимі) виживан|вижива(?:ю|ємо)(?!\p{L})|виснажен|трагеді|скрутн|самотн|депресі|вигорі(?:в|ла|ння)|не витримую|(?:більше|вже) не можу|люди гинуть|звільнили|втратив|мені (?:важко|боляче|страшно|самотньо|сумно|тяжко)|вислухай|послухай (?:мене|мовчки)|(?:до|про) (?:моєї теми|моє)(?!\p{L})|дай (?:сказати|договорити)|exhausted|lonely|burn(?:ed|t) out|hear me out|lost my job|i can't take)/iu;
  const LOAD = /(?:^|[^\p{L}])(дружин|шлюб|розлучен|втомлен|втомив|фінанс|грош|борг|війн|мобіліз|обстріл|сварк|посвар|робот\p{L}* нема|без роботи|хвор|tired|debt|divorce|war(?!\p{L}))/giu;
  const LIGHT = /(?:^|[^\p{L}])(?:давай (?:про інше|про щось інше|веселіше|пожартуємо)|змін(?:имо|и) тему|проїхали|досить про (?:це|сумне)|розсміши|розвесели|change the subject|cheer me up)(?!\p{L})/iu;
  const TURN = /(?:^|[^\p{L}])(?:хв[оі]ст|вушк|обійма|обійня|цілую|поцілу|погла[дж]|гладжу|торкаю|потрога|kiss|hug)/iu;   // he turns to her: the heavy talk is over until he comes back to it
  const HOLD = 6;
  function heart(his) {
    for (let i = his.length - 1; i >= Math.max(0, his.length - 1 - HOLD); i--) {
      if (LIGHT.test(his[i]) || FIGHT.test(his[i])) return false; if (HEAVY.test(his[i])) return true;
      if (TURN.test(his[i])) return false;
      const near = his.slice(Math.max(0, i - 1), i + 1).join(' \n ').toLowerCase(), kinds = new Set([...near.matchAll(LOAD)].map(m => m[1])); if (kinds.size >= 2) return true;
    }
    return false;
  }
  const HEART = 'He is telling you about his real life and wants to be heard. Stay with it: answer the exact thing he has just said, by its own words. Bring in nothing of yours: no new subject, no letters, cards, bets or stories, no joke to get away from it, no «enough, tell me something else». No verdict, no lesson, no advice he did not ask for, and do not send him to say it to somebody else; if he says he has tried, believe him. Say plainly what you feel or think about it; a quiet «I hear you» with one true detail beats a clever line. At most one question, only about what he said, and not in every reply. If he himself jokes or turns to something light, go with him gladly.';
  const lineHeart = 'Shape of this reply: simple and unhurried, speech first; at most one small quiet action, and no busy hands with glasses, cards or cloths.';
  // 0.23.7: «досить про це», «не хочу про роботу»: the subject is closed, for his next 20 messages, in his own words; until he asks for it himself
  const CLOSED = /(?:^|[^\p{L}])(?:(?:досить|годі|хватит|вистачить)\s+(?:вже\s+)?(?:про|о|об)\s|не (?:хочу|будемо|треба|варто)\s+(?:\p{L}+\s+)?про\s|не (?:питай|згадуй|нагадуй|починай)(?!\p{L})|закри(?:ли|ймо|ємо|й) (?:цю )?тему|(?:stop|enough|quit) (?:talking |asking )?about|don't (?:ask|mention|bring up)|drop it)/iu;
  function closed(his) {
    const c = his.slice(-21).filter(t => CLOSED.test(t)).slice(-2).map(t => '«' + t.replace(/\*[^*]*\*/g, ' ').replace(/[«»\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) + '»');
    return c.length ? `He closed a subject: ${c.join(' and ')}. It stays closed: do not name it, hint at it, or say that you are not naming it; no advice about it either. Only he may open it again. Go on with what you two are doing now.` : '';
  }
  // «ти вже казала»: the story is not a surprise any more
  const TOLD = /(?:^|[^\p{L}])(?:(?:ти )?(?:вже|уже) (?:це )?(?:казала|розповідала|говорила|розказувала)|ти (?:це )?(?:казала|розповідала|говорила|розказувала) (?:вже|уже)|you(?:'ve| have)? already (?:told|said)|you told me)/iu;
  const told = his => (TOLD.test(his[his.length - 1] || '') ? 'He has already heard this story from you. Admit it in a few words and leave it: do not tell it again and do not promise it. Do something else with him now.' : '');
  const toldLately = his => his.slice(-6).some(t => TOLD.test(t));
  // «мене можна викинути», «я нікому не потрібен»: said lightly or not, it is never passed over with a joke
  const WORTH = /(?:^|[^\p{L}])(?:мене (?:можна |треба |краще |варто )(?:викинути|списати|здати на смітник)|я (?:нікому не потрібен|нікому не потрібна|зайвий|зайва|нікчема|ніщо|тягар|непотріб)|я (?:тут|всюди|скрізь|їм|усім|всім) (?:зайвий|зайва|не потрібен|не потрібна)|(?:я )?нікому (?:я )?не потріб(?:ен|на)|i(?:'m| am) (?:worthless|useless|a burden)|nobody needs me)(?!\p{L})/iu;
  const worth = his => (his.slice(-2).some(t => WORTH.test(t)) ? 'He has said something bitter about his own worth. Do not joke about it, play on the words or pass it by. Stop what you are doing, tell him simply and warmly that you heard it and that it is not so to you, and ask gently whether he meant it. No trips, chores or new subjects in this reply.' : '');
  // 0.23.10: «your turn, I have told mine»: stories traded like cards, and she has told nothing (lines: her own last replies)
  const TRADE = /(?:^|[^\p{L}])(?:твоя черга|тепер ти|(?:розкажи|розкажеш|розказуй|розказуєш|розповідай|розповісти|розкажи мені) (?:мені )?(?:про )?сво[єюї]|я сво[єю]\p{L}* (?:вже|уже)|сво[єю] (?:\p{L}+ )?(?:вже|уже) (?:сказала|розповіла)|спершу ти|your turn|tell me yours)(?!\p{L})/iu;
  const trade = lines => (lines.slice(-10).filter(l => TRADE.test(l)).length >= 2 ? 'You keep asking him for «his story» in exchange for yours and say that you have told yours. Nobody owes a story here. Drop it for good: no turns, no trade, no «now you». Enjoy what is happening now.' : '');
  // 0.24.0: «пс-пс, мяу?»: he plays the fool with her; a weak model defends her dignity for five replies and then shows him the door
  const SILLY = /(?:^|[^\p{L}])(?:м['’ʼ]?я+у+|мяв|няв|няв?кни|мур-мур|мурр+|(?:по)?мур(?:чи|кни|кай)|(?:кіс|киць|киц)(?:-| )(?:кіс|киць|киц)|кис-кис|пс-пс\p{L}*|гав|кукуріку|му-му|хрю|meow|purr|woof)(?![\p{L}])/iu;
  const silly = his => (SILLY.test(his[his.length - 1] || '') ? 'He is playing the fool with you, kindly. Play along in this very reply: do the small silly thing he asks for, in your own deadpan way. No refusal, no speech about dignity, no offence, no sending him away.' : '');
  // she showed him the door (lines: her own last replies): a joke that went too far, not the end of the evening
  const DOOR = /(?:^|[^\p{L}])(?:(?:йди|іди|забирайся|вимітайся|провалюй|геть|марш|котись|вали)\s+(?:\p{L}+\s+)?(?:звідси|додому|геть|з (?:мого )?бару|на вулицю|за двері)|забирайся|вимітайся|геть звідси|виганяю тебе|(?:викидаю|виставляю|випихаю|виштовхую|випроваджую) тебе|зачинен\p{L}* для тебе|для тебе (?:\p{L}+ )?зачинен\p{L}*|перед (?:твоїм|самим) носом|get out|out you go|throw you out)(?!\p{L})/iu;
  const door = lines => (lines.slice(-3).some(l => DOOR.test(l)) ? 'You showed him the door lately. It was a joke that went too far, and he is welcome here. If he is still outside, open it yourself in this reply, gruffly or sheepishly in your own manner, and let him in. Never send him away again for teasing or fooling around; keep the place where you two are.' : '');
  // what weak models miss: the sense of his line, and where the two of them are
  const SENSE = 'First settle what his last message means after the lines above it and answer the meaning, not one word picked out of it: a «heap of things» that tires him is troubles, not rubbish; typos are typos. His «no» to advice is final. Place, clothes and things in hands stay as the last lines left them.';
  // 0.28.0: keep to his subject. A lull = he brought no subject of his own (a greeting, «що робиш?», «нудно», «ок», a shrug, the wheel): only then her own news, whims, impulses and unfinished threads may come up
  const LULL = /^[\s"«(*]*(?:(?:привіт\p{L}*|хай|хей|йо|салют|здоров|вітаю|добр\p{L}+ (?:ранок|ранку|день|дня|вечір|вечора)|доброго|hi|hello|hey|yo|ну|а|та|і|мм+|хм+|ок(?:ей)?|угу|ага|ясно|норм\p{L}*|добре|зрозуміло|ладно|так|yes|ok(?:ay)?|шо|що|як|там|ти|справи|сама|нового|в тебе|у тебе|чуєш|робиш|поробляєш|діється|how are you|what's up|what are you doing|тут|я|нудно|скучно|bored|kira|lara|[)(:;.,!?…"»*\s-])+)$/iu;
  const TELL = /(?:розкажи|розказуй|розповідай|розповідь|tell me)\s+(?:мені\s+|me\s+)?(?:щось|шось|що-небудь|про себе|як (?:твій|ти)|a story|something|казку|історію)|що (?:в|у) тебе (?:нового|цікавого|сталось|сталося)|як (?:твій день|минув|ти там)|(?:мені|щось) (?:нудно|скучно)/iu;
  const lull = his => { const t = his[his.length - 1]; return t === undefined || LULL.test(t) || TELL.test(t) || WHEEL.test(t) || SHRUG.test(t); };
  const touching = his => TURN.test(his[his.length - 1] || '');
  // «я вже думала, ти загубився / заснув / не прийдеш»: he hates being counted absent; the sentence goes unless he spoke of it himself or nothing would be left
  const ABSENT = /(?<=^|[.!?…"“«*\n]\s*)(?:(?:а|о|ну|і),?\s+)?я\s+(?:вже|уже)\s+(?:було\s+)?(?:думала|вирішила|боялась|боялася),?\s+(?:що\s+)?ти\s+(?:\p{L}+\s+){0,4}?(?:загуби|засну|забу|зник|пропа|не (?:при|за|по))[^.!?…"“”»*\n]*[.!?…]*\s*/giu;
  const AWAY = /(?:загуби|засну|зник|пропа|давно|не писа|не заходи|повернув|скучи|сумува)/iu;
  function noAbsence(text, his) {
    if (AWAY.test(String(his || ''))) return text;
    const out = String(text || '').replace(ABSENT, '\u0001').replace(/["«]\u0001["»]\s*/g, '').replace(/[ \t]*\u0001(?=["»])/g, '').replace(/\u0001/g, '').trim();
    return /\p{L}/u.test(out.replace(/\*[^*]*\*/g, '')) ? out : text;
  }
  const plain = t => String(t || '').replace(/[«»\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
  function focus(his) {
    const last = plain(his[his.length - 1]); if (!last) return '';
    if (lull(his)) return 'He has brought no subject yet. Answer lightly and in kind: one small real thing of yours at most. Do not guess that he is tired, sad or hiding something, and do not press him to open up. Never remark that he is late, was gone, got lost, fell asleep or is silent; no «твоя черга». If he is bored or leaves it to you, start one concrete thing yourself at once instead of asking him for it.';
    return `Keep to HIS subject: «${last.length > 160 ? last.slice(0, 160) + '…' : last}». Every sentence of yours is about this or follows from it; the last message counts, not the earlier subject. ` +
      'Do not turn it into a metaphor for his life, do not look for a hidden trouble or tiredness behind it, do not send him to rest. No tale from your past, no news of your own, no people, things or places of yours that he has not asked about. ' +
      'If it is a thing you know, say something concrete about it; if you do not know it or are not sure what he means, say so in a few words or ask that one thing. Never invent facts, names or shared memories to fill the space; about a film, book or game say only what you are sure of, otherwise ask what he liked in it. When he changes the subject, go with him and do not tie the new one back to the old one. ' +
      'Read words of work and hobbies as such (Blender with topology, poles or a mesh is the 3D program). When you have more to say, go deeper into the same thing, never sideways.';
  }
  const GOON = 'You go on with your last reply: one short new step, in another rhythm than before (not gesture, speech, gesture, speech), then stop.';
  return { GOON, size, sizeOf, rhythm, noAbsence, lull, touching, focus, big, silly, door, trade, closed, told, toldLately, worth, WORTH, SENSE, heart, HEART, lineHeart, scuffle, unrepeat, habits, wheel, room, wants, lineLong, PROMISE, stuck, thin, trim, isGaze, keepEnd, sig, next, line, SHAPES };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Shape;
