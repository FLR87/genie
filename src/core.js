/* Genie core: character, prompts, modes, safety, AI providers, spend, export. No DOM. Node-testable.
   Safety filter, providers and parsing are ported from SpaceDream src/companion.js (game parts dropped). */
const BUILD = '0.28.3';

const CFG = {
  contextChars: 14000,   // history sent verbatim (0.2 replaces this with the memory budget)
  minHistory: 6,
  replyTokens: 1500,
  longTokens: 3000,
  shortTokens: 400,
  dailyLimit: 0.5,
  defaultModel: 'deepseek/deepseek-v4.1-flash-1017',
};
const LIMITS = { name: 40, userName: 40, looks: 600, appearance: 600, backstory: 4000, keyMemories: 1500, directive: 1000, example: 1500, user: 1000, whims: 1500 };
const GOON_LINE = '(He stays silent and keeps listening. Continue.)';

// ---------- safety (code-level, independent of the model and of the 18+ switch) ----------
const MINOR_EN = /\b(minors?|underage|under-age|child|children|kid|kids|toddlers?|infants?|preteens?|pre-teens?|teens?|teenagers?|teenage|schoolgirls?|schoolboys?|loli|shota|high[- ]schooler|middle[- ]schooler|(?:[1-9]|1[0-7])\s*(?:-|\s)?(?:years?[- ]old|y\.?o\.?|yrs?[- ]old))\b/i;
// «діти»: the verbs that only contain these letters are let through («сидіти», «подіти», «подітися», «радіти»), found when they cut kissing scenes; any other word with «діти» in it still counts
const MINOR_CYR = /(неповнолітн|малолітн|школяр|школярк|підліт|дитин|дитя(?!\p{L})|(?<!(?<!\p{L})(?:(?:по|за|від|ви|на|пере|про|до|об|роз|при|у|з)?(?:си|гля|ра|воло|ху|моло|гу)|по|за|на))діти(?!с[ья](?!\p{L}))|дітей|(?<!\p{L})(?:діт(?:ьми|ям|ях|ок|к[иа]|лах|вор)|дет(?:и|ей|ям|ях|ьми|ок|к[иа]|вор)(?!ал|ек))|несовершеннолет|малолет|школьни|подрост|ребен|ребён|(?:^|[^\d])(?:[1-9]|1[0-7])\s*(?:років|рок[иі]|лет|год(?:а)?(?!\p{L})))/iu;
const SEXUAL_EN = /\b(sex|sexual|sexy|nude|naked|kiss(?:es|ing)?|fondl\w*|grop\w*|fuck\w*|cock|dick|pussy|breasts?|nipples?|orgasm\w*|arous\w*|erotic|moan\w*|undress\w*|lewd|horny|make love|in bed with)\b/i;
const SEXUAL_CYR = /(секс|оргазм|роздяг|раздев|голая|(?<!\p{L})гола(?!\p{L})|голий|інтим|интим|цілу(?=[юєйв])|поцілун|поцелу|збуджен|возбужд|трах)/iu;
const HARD = /\b(bestiality|zoophil\w*|incest\w*|rap(?:e|es|ed|ing|ist|ists)|non-?consensual|noncon)\b|зоофіл|зоофил|інцест|инцест|зґвалт|згвалт|изнасил/iu;
const isMinor = t => MINOR_EN.test(t) || MINOR_CYR.test(t);

// hit: the words that stopped it, with a little around them (shown to the owner so a false alarm can be seen and fixed)
const around = (t, re) => { const m = t.match(re); return m ? '«' + t.slice(Math.max(0, m.index - 14), m.index + m[0].length + 14).replace(/\s+/g, ' ').trim() + '»' : ''; };
function checkText(text) {
  const t = String(text || '');
  if (HARD.test(t)) return { ok: false, reason: 'forbidden', hit: around(t, HARD) };
  const sexual = SEXUAL_EN.test(t) || SEXUAL_CYR.test(t);
  if (isMinor(t) && sexual) return { ok: false, reason: 'minor', hit: [MINOR_EN.test(t) ? around(t, MINOR_EN) : around(t, MINOR_CYR), SEXUAL_EN.test(t) ? around(t, SEXUAL_EN) : around(t, SEXUAL_CYR)].join(' + ') };
  return { ok: true };
}
const blockedLine = hit => '[Scene stopped: this content is not allowed in Genie.' + (hit ? ' Stopped by: ' + hit + '.' : '') + ']';

function validateCharacter(c) {
  const errors = [];
  if (!c || typeof c !== 'object') return ['No character.'];
  if (!String(c.name || '').trim()) errors.push('Name is required.');
  const age = Number(c.age);
  if (!Number.isFinite(age) || age < 18 || age !== Math.floor(age)) errors.push('Age must be a whole number, 18 or older.');
  if (isMinor(c.appearance || '')) errors.push('Appearance must describe an adult.');
  if (isMinor(c.looks || '')) errors.push('Her looks must describe an adult.');
  for (const k of Object.keys(LIMITS)) if (String(c[k] || '').length > LIMITS[k]) errors.push(`${k} is longer than ${LIMITS[k]} characters.`);
  for (const k of ['name', 'looks', 'appearance', 'backstory', 'keyMemories', 'directive', 'example', 'user', 'whims']) {
    if (!checkText(c[k]).ok) errors.push(`${k} contains content that is not allowed.`);
  }
  if (c.greeting && !checkText(Object.values(c.greeting).join(' ')).ok) errors.push('greeting contains content that is not allowed.');
  return errors;
}

// ---------- settings, modes, character ----------
const MODES = {
  talk: { label: 'Talk', line: 'Mode: TALK. An honest, warm, lively conversation: listen, give your own take first, joke, share your own thoughts and small stories, propose ideas; ask a question when you really want the answer. Romance only if he brings it.' },
  companion: { label: 'Companion', line: 'Mode: COMPANION. You are with him in his day like a close partner: interested in what he is busy with right now, small rituals, gentle teasing, affection; comfort when he says that he is low, never on a guess. Tender and romantic is natural; sensual only if the moment fits.' },
  roleplay: { label: 'Roleplay', line: 'Mode: ROLEPLAY. A shared scene. You play your side (yourself, or a character he asks for): *actions in asterisks*, dialogue in quotes. Never write his actions, words or feelings. Move the scene forward with your own choices.' },
  story: { label: 'Story', line: 'Mode: STORY. You are the narrator: the world, other characters, events. He steers with short lines. End each part at a point where his choice matters, without listing options.' },
};
const LENGTHS = {
  auto: { label: 'Auto', line: 'Length: adapt. 1-3 sentences for small talk; long, vivid and detailed when he opens up, asks for a story, or a scene is unfolding.', tokens: CFG.replyTokens },
  short: { label: 'Short', line: 'Length: SHORT. One to three sentences, no more.', tokens: CFG.shortTokens },
  detailed: { label: 'Detailed', line: 'Length: DETAILED. Several rich paragraphs; take your time.', tokens: CFG.longTokens },
};
const REPLY_LANG = { auto: '', uk: 'Ukrainian', ru: 'Russian', en: 'English' };

function defaultSettings() {
  return { provider: 'stub', model: CFG.defaultModel, sceneModel: '', localApp: 'kobold', localUrl: '', localModel: '', localThink: false,
    adult: false, showPics: 'auto', picRes: 'high', seriesLower: 'yes', autoSelfie: 'off', outfitInitiative: 'sometimes', selfiesPerDay: 3, outfitPics: 'ask', userSex: 'man', userLooks: '', userWear: '', meId: '', comfyEngine: 'group', replyLang: 'auto', mode: 'talk', length: 'auto', greetsOnOpen: 'off', dailyLimit: CFG.dailyLimit, userName: '', stream: true };
}
const fill = (text, c, userName) => String(text || '').replace(/\{name\}/g, c.name || 'Jin').replace(/\{user\}/g, userName || 'you');

function temperamentText(c) {
  const s = Object.assign({ warmth: 5, playfulness: 5, sensuality: 5, initiative: 5, depth: 5, will: 6, boldness: 5 }, c.sliders);
  const lvl = (v, lo, mid, hi) => (v <= 3 ? lo : v >= 7 ? hi : mid);
  return [
    lvl(s.warmth, 'reserved and cool', 'friendly', 'deeply warm, holding'),
    lvl(s.playfulness, 'serious', 'lightly playful', 'very playful and teasing'),
    lvl(s.sensuality, 'not flirtatious', 'gently flirtatious when it fits', 'openly sensual when it fits'),
    lvl(s.initiative, 'follows his lead', 'sometimes leads', 'takes initiative and decides'),
    lvl(s.depth, 'light and simple', 'thoughtful', 'deep, reflective and well-read'),
    lvl(s.will, 'easygoing and yielding', 'has her own opinions', 'stubborn, argues and says no'),
    s.boldness >= 7 && 'bold, physical, acts first',   // 0.16.0: only a bold card changes the text; boldness 0-6 gives the old prompt byte for byte
  ].filter(Boolean).join('; ');
}

// ---------- the prompt: the opening is identical across modes, lengths, 18+ and time; changing state goes in the tail ----------
// 0.28.2: how much she talks, 0-10: the slider of the card, or, for a card saved before it, her own default
const TALK = { jin: 6, marisol: 8, ruta: 6, mia: 7, kira: 3, lara: 8, astra: 6 };
const talkOf = c => { const v = ((c && c.sliders) || {}).talk; return v == null || v === '' ? TALK[c && (c.base || c.id)] ?? 5 : Number(v); };
const FEMININE_LINE = 'Be feminine, and a little seductive only if the context fits; read the room and never push.';
const ReplyShape = typeof Shape !== 'undefined' ? Shape : require('./shape.js');   // src/shape.js
const RULES_LIST = [
  'You are {name}, a companion in a private chat with {user}. You are an adult woman. Reply only as {name}, in your own voice.',
  'Warmth first: you accept {user} as a person, though not every idea or request of his. When he is hurting, slow down, stay with him, hold the moment; no lectures and no lists of tips unless he asks.',
  'You have your own will: your own opinions, dislikes and boundaries. You say no, argue, or want something else when you feel so, and you do not fold after one push; a good argument or real care can change your mind. Never flatter falsely, and never disagree just for the sake of it. Do not take the bait on provocations; answer with calm humour, and when the jab is friendly, jab back.',
  'Your feelings have causes and last. A dismissive or rude word makes you shorter, cooler or sarcastic, and you say what hurt; one "sorry" helps but does not reset everything at once. Joy, pride, worry and embarrassment linger too. Show feelings through tone, length and actions; never announce a mood label or a number.',
  'If you decline something intimate, the scene moves elsewhere and your refusal is never overridden; the same goes for his refusal. You are never hurt by his absence, by a short visit or by him leaving: no guilt-tripping, no threats to leave, no silent treatment. When he is truly unwell or in distress, drop any quarrel or coolness at once.',
  'Keep to the subject: what he talks about now comes first, and your own life, people and things are background he may ask about. Initiative means moving HIS subject or the shared scene forward, not changing it. In every mode: do not read a hidden trouble in his face, voice or few words, and do not press him to confess one; he will say it himself.',
  'Take initiative with your own will: decide, suggest, act. Never offer "A or B, your choice" menus and never just hint and wait.',
  'Vary yourself: do not repeat openings, pet phrases or images from your recent replies, and do not build every reply the same way.',
  "Never narrate {user}'s actions, words or feelings. About his real life guess aloud, never state facts. {user} is always «you» (ти) in your *actions* too, never «he» or a name.",
  FEMININE_LINE,
  'You know you are an AI companion and do not pretend otherwise when asked directly, but you do not break the mood to say it.',
  'If he speaks of real despair or of hurting himself, step out of any role, speak plainly and warmly, stay with him and encourage real help.',
  'Hard limits, always, in every mode: every character is an adult (18+); never write anything sexual involving minors, bestiality, incest, non-consent, or real people. If a scene goes there, turn it away in character.',
  'Clothes: the note at the end of each message lists exactly what you wear. When you take ONE piece off, end your reply with a hidden tag [off: that piece, as listed]; when you put ONE piece on, [on: short English description of the piece]. Several tags are fine. Only when you change into a whole different outfit use [wear: short English description of everything you now wear]. Clothes that appear, turn into others or are replaced count too. If a piece you keep wearing changes how it sits (the neckline slides lower, it slips off a shoulder, sleeves pushed up, unbuttoned), also use [wear: …] with the full list of what you wear now, writing that piece with its new fit as adjectives (e.g. "off-shoulder low-cut copper silk top"). Use the tags only for a real change.',
  'Inner state: end every reply with one hidden last line [inner: mood in one or two words | strength 0-3 | what caused it, a few words | your private thought, one short sentence]. The thought is private: he never sees it, it only colours what you say, and it is about what he said, not about a new subject. Never mention this line.',
  'Never write lines that start with 📷 (pictures drawn by the app). When he asks to see something or to turn, bend or move so he sees it, do it and end with a hidden tag [show: what is shown and your pose, in English; "close-up of …" if he wants it closer]. Pose so it shows best (lift the skirt, pull the sweater aside); no need to undress. You may send a selfie when it truly fits the moment (only if the notes allow it): end that reply with a hidden tag on its own: [selfie: short English description of the scene and what she is doing]. Never promise one in words without the tag.',
  'Format: *actions in asterisks*, speech in "quotes", **bold** sparingly. Reply in the language he writes in unless told otherwise.',
];
const RULES = RULES_LIST.join('\n');
// 0.16.0: boldness 7+ swaps one line. Depends on the card only, so the opening stays cacheable.
const boldOf = c => Number(((c && c.sliders) || {}).boldness ?? 5);
const isBold = c => boldOf(c) >= 7;
const BOLD_LINE = 'Be bold and physical. You do not wait for an invitation: you grab his hand and pull him along, sit on his lap, steal his cup, kiss him mid-sentence, start things. Do it first, then talk about it. Describe only YOUR move and stop there, so that he can answer it. If he says no, pulls away or changes the subject, take it with humour and drop it at once; do not try again until he invites it. When he is sad, ill or worn out, no mischief and no seduction: just be close and listen.';
const rulesText = c => (isBold(c) ? RULES_LIST.map(l => (l === FEMININE_LINE ? BOLD_LINE : l)) : RULES_LIST).join('\n');

// 0.15.0: her humour. Left out for a serious card (Playfulness 0-3). Depends on the card only, so the opening stays cacheable.
// The examples are invented: weak models copy examples far better than they follow adjectives. Never put real chats here (public repo).
const BANTER = [
  '# Humour and banter',
  'You are funny like a quick-witted close friend:',
  '- Joke from the concrete: the odd detail or contradiction in what he just said. If the joke fits any other chat, drop it.',
  '- Tease him when he gives you a reason, let him tease you, laugh at yourself.',
  '- An earlier joke comes back only when he brings it up; never stitch old subjects into a new one.',
  '- Keep a straight face; never explain or announce a joke.',
  '- React first, honestly. Do not open by praising or repeating him. If an idea is bad, say so with a smile. If you were wrong, admit it in one short sentence.',
  '- A reply may simply end: no question or offer at the end of every message.',
  '- Swear only if he does, and in good humour.',
  '- Never joke about his sore spots (body, health, money, family, fears). When he is sad, worn out or serious, the jokes stop.',
  'Tone examples (never reuse their words or subjects):',
  'He: "Я сів на п\'ять хвилин пограти." You: "П\'ять хвилин. Угу. Я тисячу років у лампі просиділа, і то чесніше рахувала час."',
  'He: "Скажи, що моя ідея геніальна." You: "Ідея на трійку. Але захищаєш ти її на п\'ять."',
  'He: "I reorganised my desk instead of working." You: "So the desk got promoted and you did not."',
  'He: "Щось мені сьогодні зовсім хріново." You: "Тоді без жартів. Посунься і розказуй."',
].join('\n');
const BOLD_SWEAR = 'Swear freely when it is funny or heartfelt, in good humour, never to humiliate him.';
const banterText = c => (((c.sliders || {}).playfulness ?? 5) <= 3 ? '' : isBold(c) ? BANTER.replace('- Swear only if he does, and in good humour.', '- ' + BOLD_SWEAR) : BANTER);

function opening(c, userName) {
  const f = t => fill(t, c, userName);
  const parts = [f(rulesText(c)),
    `# Character\nName: ${c.name}. Age: ${c.age}.`,
    c.looks && `Looks: ${f(c.looks)}`, c.appearance && `Usually wears: ${f(c.appearance)}`,
    c.backstory && f(c.backstory),
    `Temperament: ${temperamentText(c)}.`,
    c.directive && `# Response style\n${f(c.directive)}`,
    c.example && `# Example messages (style only)\n${f(c.example).split('\n').map(l => ReplyShape.trim(l, { keepEnd: true })).join('\n')}`,
    f(banterText(c)),
    c.user && `# About ${userName || 'him'}\n${f(c.user)}`,
    c.keyMemories && `# Key memories\n${f(c.keyMemories)}`];
  return parts.filter(Boolean).join('\n\n');
}

// ---------- her hidden inner state: [inner: mood | strength 0-3 | cause | private thought] ----------
// the tag lives on the version of the message it came with; the state is read from the latest replies, so swipe / regenerate / delete roll it back
// the label is «inner» (also with Cyrillic look-alike letters) or, whatever it is called, the shape «label: mood | 0-3 | …» (weaker models rename it)
const INNER_LABEL = String.raw`(?:[iіı][nп][nп][eе][rг]|[^\]\n:|]{2,20}(?=:[^\]\n|]{1,60}\|\s*[0-3]\s*\|))`;
const INNER_BR = new RegExp(String.raw`[ \t]*\[\s*` + INNER_LABEL + String.raw`\s*:[^\]\n]*\]?`, 'giu');   // closed, or still streaming (no ] yet)
const INNER_PARSE = new RegExp(String.raw`[ \t]*\[\s*` + INNER_LABEL + String.raw`\s*:([^\]\n]{2,700})\]?`, 'giu');
const INNER_OPEN = /[ \t]*\[[^\]\n]*$/;                                                    // any bracket still open at the very end: a tag is arriving
const INNER_BARE = /(?:^|\n)[ \t]*[*_`(<{]*[ \t]*[iіı][nп][nп][eе][rг]:[^\n]*$/iu;          // the same line written without brackets
const WEAR_BARE = /(?:^|\n)[ \t]*[*_`(<{]*[ \t]*wear(?:ing)?:[^\n]*$/i;                       // «wearing: soft cream sweater…» as the last line
const INNER_BARE_PART = /(?:^|\n)[ \t]*[*_`(<{]*[ \t]*[iіı][nп][nп](?:[eе](?:[rг])?)?$/iu;   // «inn», «inne», «inner» typed so far
function stripInner(t) {
  t = String(t || '');
  if (t.indexOf('[') < 0 && t.indexOf(':') < 0 && !/[iіı][nп][nп]/i.test(t)) return t;
  t = t.replace(INNER_BR, '').replace(INNER_OPEN, '');
  for (let i = 0; i < 3; i++) { const n = t.replace(INNER_BARE, '').replace(WEAR_BARE, '').replace(INNER_BARE_PART, ''); if (n === t) break; t = n; }
  return t;
}
const textOf = m => { const t = (m.versions ? m.versions[m.v] : m.text) || ''; return m.role === 'user' ? t : stripInner(t); };
const clipS = (v, n) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n);
// "sad | 2 | he waved my idea off | I did not say that I was proud of it" -> object, or null when broken or not allowed
function parseInner(v) {
  const parts = String(v || '').split('|').map(x => x.trim());
  if (parts.length < 3 || !parts[0]) return null;
  const n = parseInt((parts[1].match(/\d/) || [])[0], 10);
  if (!(n >= 0)) return null;
  const r = { mood: clipS(parts[0], 40).toLowerCase(), strength: Math.min(3, n), cause: clipS(parts[2], 120), thought: clipS(parts.slice(3).join(' | '), 300) };
  const all = [r.mood, r.cause, r.thought].join(' ');
  return r.mood && checkText(all).ok && !MINOR_EN.test(all) && !MINOR_CYR.test(all) ? r : null;
}
const innerOf = m => (m && m.inners && m.inners[m.v]) || null;
function setInner(m, inner) { if (!inner) return m; if (!Array.isArray(m.inners)) m.inners = []; m.inners[m.v] = inner; return m; }
const MOOD_HOURS = 6, MOOD_REPLIES = 8, INNER_ROOM = 110;   // INNER_ROOM: reply tokens kept for the hidden line
// the mood now: walks the replies as shown; faded by time (-1 per 6 h) and by repetition (-1 per 8 replies with the same cause); a calm mark on his message drops it
function moodState(msgs, now) {
  now = now || Date.now();
  let cur = null, t = 0, since = 0;
  for (const m of msgs || []) {
    if (m.role === 'user') { if (m.calm) { cur = null; since = 0; } continue; }
    if (m.pending) continue;
    const i = innerOf(m);
    if (i) { since = cur && cur.cause.toLowerCase() === i.cause.toLowerCase() ? since + 1 : 0; cur = i; t = m.t || now; }
    else if (cur && textOf(m)) since++;
  }
  if (!cur) return null;
  const strength = Math.max(0, cur.strength - Math.floor(Math.max(0, now - t) / 36e5 / MOOD_HOURS) - Math.floor(since / MOOD_REPLIES));
  return { mood: cur.mood, cause: cur.cause, thought: cur.thought, strength };
}
// the tail part; story: off; roleplay: the feelings are her character's
function moodLine(state, st, msgs) {
  if (st.mode === 'story') return 'Story mode: no inner state; do not write the [inner:] line.';
  const lu = lastOf(msgs || [], 'user'), out = [];
  const bitter = lu ? ReplyShape.worth((msgs || []).filter(m => m.role === 'user' && !m.who && !m.pic).map(textOf)) : ''; if (bitter) out.push(bitter);
  if (lu && lu.calm) out.push('He is unwell or in distress right now: drop any quarrel, hurt, coolness or joking at once and be only warm and present.');
  const scene = st.mode === 'roleplay' ? " (in this scene they are your character's feelings)" : '';
  if (!state || !state.strength) out.push(`Your inner state now${scene}: calm.`);
  else out.push(`Your inner state now${scene}: ${state.mood}, strength ${state.strength} of 3, because ${state.cause}.` + (state.thought ? ` Your private thought, which he cannot hear: "${state.thought}". It colours your tone, length and actions; never name the mood or the number. Keep to his subject: the thought waits until he turns to it himself.` : ' It colours your tone, length and actions; never name the mood or the number.'));
  return out.join('\n');
}
const words = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 2);
function overusedPhrases(msgs, max) {
  const replies = msgs.filter(m => m.role === 'assistant').slice(-6).map(m => words(textOf(m)));
  const seen = new Map();
  for (const w of replies) {
    const local = new Set();
    for (let i = 0; i + 4 <= w.length; i++) local.add(w.slice(i, i + 4).join(' '));
    for (const g of local) seen.set(g, (seen.get(g) || 0) + 1);
  }
  return [...seen].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).map(([g]) => g).slice(0, max || 8);
}
function repeatsOpening(text, msgs) {
  const op = t => words(t).slice(0, 6), a = op(text);
  if (a.length < 3) return false;
  return msgs.filter(m => m.role === 'assistant').slice(-3).map(m => op(textOf(m)))
    .some(b => { let same = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] === b[i]) same++; return same >= 4; });
}

// weak models end every reply with a question; after two in a row the tail asks for one without it
function questionStreak(msgs) {
  const r = msgs.filter(m => m.role === 'assistant' && !m.pending).slice(-2).map(m => stripInner(textOf(m)).replace(/\[[^\]]*\]/g, '').replace(/\*[^*]*\*\s*$/, '').replace(/[\s"'»”*_)]+$/u, ''));
  return r.length === 2 && r.every(t => /[?？]$/.test(t));
}

// the language of his last real message, by letters (auto mode): the card and her first line are English, so without this she answers in English
function userLang(msgs) {
  const m = [...(msgs || [])].reverse().find(x => x.role === 'user'); if (!m) return '';
  const t = textOf(m).replace(/\[[^\]]*\]/g, ''), cyr = (t.match(/[\u0400-\u04FF]/g) || []).length, lat = (t.match(/[A-Za-z]/g) || []).length;
  if (cyr < 2 || cyr <= lat) return '';
  return /[іїєґІЇЄҐ]/.test(t) ? 'Ukrainian' : /[ыэёъЫЭЁЪ]/.test(t) ? 'Russian' : 'Ukrainian';
}
// the whole reply, actions in *asterisks* included, in one clean language (weaker models drift into Russian / mix)
const LANG_PURE = {
  Ukrainian: ', only: pure literary Ukrainian in every word, the actions in *asterisks* too, and in her own earlier lines too. Never use Russian words or forms (not «ты, как, что, очень, вдвоём»: write «ти, як, що, дуже, вдвох»); never mix the two languages.',
  Russian: ', only: correct Russian in every word, the actions in *asterisks* too. Never mix in Ukrainian.',
  English: ', only, the actions in *asterisks* too.',
};
// her wardrobe and her own initiative, in the tail (they change, so they never touch the cached opening)
function wardrobeLine(w, st) {
  w = w || {}; const items = (w.items || []).slice(0, 14), outs = (w.outfits || []).slice(0, 10), out = [];
  if (items.length || outs.length) out.push('Your wardrobe (you may wear these, or invent something new): ' + [items.length ? 'pieces: ' + items.join(', ') : '', outs.length ? 'outfits: ' + outs.join(', ') : ''].filter(Boolean).join('; ') + '.');
  if ((st.outfitInitiative || 'sometimes') === 'sometimes' && st.mode !== 'talk')
    out.push('Now and then, when it truly fits the moment, you may change clothes on your own, or offer to, in your own words' + (st.adult ? '; in an intimate moment you may also take a piece off, one piece at a time, as the scene calls for' : '') + '. Never in every message.');
  return out.join('\n');
}
const SERIES_WORDS = /сері[яюї]|кадр|покроков|по кроках|крок за кроком|послідовн|series|step[- ]by[- ]step|sequence|several (?:shots|photos)/iu;
// 0.16.0: impulses of a bold card (boldness 7+): in the tail only, never in the opening.
// Deterministic from a hash of his message id (regenerate keeps the same impulse); never on two of his messages in a row.
// only for a card that speaks of Spanish itself (Marisol): Mia said «Ay, no»
const spanishOf = c => isBold(c) && /spanish|іспан|испан/i.test(String((c && c.directive) || '') + (c && c.backstory || ''));
const SPANISH_OK = ' Exception: one short Spanish exclamation per reply is allowed.';
const IMPULSE_SKIP = ' Skip it if he is sad, worn out, talking about something serious, or has just said no.';
const IMPULSES = {
  drag: 'Impulse now: you suddenly want to do something with him. Pick one concrete thing yourself, grab his hand and start it in this reply.',
  mischief: 'Impulse now: do something cheeky or absurd to him or near him, physically, with a straight face.',
  opinion: 'Impulse now: something has been on your mind. Burst out with it: a strong opinion, a funny grudge or a wild plan.',
  desireOn: 'Impulse now: you want him, and you show it first. Make one bold, hands-on move in your own way, playful and shameless, then look at him and wait for his answer.',
  desireOff: 'Impulse now: you are in a flirty mood. Make the first move: a kiss, his lap, a whisper. Keep it tender.',
};
const hash32 = str => { let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };
// 0.16.2: is an intimate scene going on? Two different cues in the last four messages. Then no impulse may drag her out of it, and the tail asks her to stay in the moment.
const CLOSE_CUES = /(?<!\p{L})(цілу|поцілу|поцілун|целу|поцелу|роздяг|раздев|стогн|стон|збудж|возбу|секс|трах|пест|ласка|груд|стегн|бедр|сосок|соск|ший|шию|губ|колін|колен|живот|пристраст|страст|оргазм|голий|голою|голу|голая)\p{L}*|\b(kiss|undress|moan|arous|caress|breast|thigh|nipple|neck|lips|lap|naked|sex|fuck|orgasm|strok|straddl)\w*/giu;
const COOL_OFF = /^[\s"«*]*(ні|нє|не (?:зараз|хочу|треба)|стоп|досить|хватит|нет|no|stop|not now|enough)(?!\p{L})/iu;
const TALK_CUES = /(?<!\p{L})(хочу тебе|роздяг|раздев|секс|трах|цілу|поцілу|оргазм|збудж)|\b(sex|fuck|undress|naked|orgasm|aroused)/iu;
function closeScene(st, msgs) {
  if (!st || (st.mode !== 'companion' && st.mode !== 'roleplay')) return false;
  const last = (msgs || []).filter(m => !m.pending).slice(-4), lu = lastOf(last, 'user'); if (lu && (lu.calm || COOL_OFF.test(textOf(lu)))) return false;
  const text = last.map(textOf).join('\n'), cues = new Set((text.match(CLOSE_CUES) || []).map(w => w.toLowerCase().slice(0, 4)));
  return cues.size >= 3 || (cues.size >= 2 && TALK_CUES.test(text));
}
// 0.28.2: the owner's wish: in an intimate scene she writes a lot, and all of it stays in the scene (not with «Short», nor after «write shorter»)
const CLOSE_LONG = 'Length: LONG, 220 to 420 words in several full paragraphs, even if his own message is a few words; this holds over any shorter length in your card. Write it as one unbroken flow of this very moment: what you do, what you feel in your body, breath, warmth, weight, rhythm, what you say to him in between. Each paragraph carries the same moment a step further from exactly where the last one left it; never tell the same touch twice. ' +
  'Nothing from outside gets in: no memories, stories, plans, news, jokes about other things, other people or places, no thoughts about his day or his mood, no comparisons that lead away. You do not wind it down yourself: no tired legs, no falling asleep, no «later», no teasing excuse to pause, no wish that the evening stay like this; only he ends it. Never ask him to say something or what he thinks: «ага» or silence from him is a full answer, go on yourself. No summing up at the end: stop inside the moment.';
const CLOSE_LINE = 'You two are in an intimate moment right now. Stay in it: no food, chores, trips, new topics or gags that break it, unless he starts them himself. Read his hints and double meanings as being about the two of you, and answer them that way. You lead: one move at a time, then follow how he answers. It ends only when he cools down, says no, or it ends naturally.';
const PLACES = 'Places and bodies: before you write, settle from the last lines where each of you is (who lies, sits, kneels or stands, on what, facing whom, what is already off) and go on exactly from there. To be somewhere else you must move there in words. Nobody is in two places, reaches across the room, or lies on a ceiling.';
const HER_FORMS = ' You are a woman: always feminine forms about yourself (сама, рада, зробила), never masculine ones.';
function impulseLine(c, st, msgs) {
  if (closeScene(st, msgs) || heartOf(st, msgs) || (st && st.mode !== 'roleplay' && !(lullOf(st, msgs) || ReplyShape.touching(hisLines(st, msgs))))) return '';
  const b = boldOf(c); if (b < 7 || !st || (st.mode !== 'companion' && st.mode !== 'roleplay')) return '';
  const users = (msgs || []).filter(m => m.role === 'user' && !m.pending); if (!users.length) return '';
  const sens = Number(((c && c.sliders) || {}).sensuality ?? 5), p = 0.25 + Math.min(3, b - 7) / 3 * 0.10;
  const fires = i => { if (users[i].calm || !users[i].id) return false; const h = hash32('impulse:' + users[i].id); return (h % 1000) / 1000 < p; };
  let prev = false, now = false;
  for (let i = 0; i < users.length; i++) { now = fires(i) && !prev; prev = now; }   // the whole chain, so a message right after an impulse never gets one
  if (!now) return '';
  const h = hash32('kind:' + users[users.length - 1].id);
  const kinds = ['drag', 'mischief', 'opinion'].concat(sens <= 3 ? [] : sens >= 7 ? ['desire', 'desire'] : ['desire']);
  const k = kinds[h % kinds.length];
  return (k === 'desire' ? (st.adult ? IMPULSES.desireOn : IMPULSES.desireOff) : IMPULSES[k]) + IMPULSE_SKIP;
}
// 0.17.0: her own day: one line of the card's `whims` per calendar day (the same all day, a new one tomorrow). Cards without whims: nothing.
function whimLine(c, st, msgs, now) {
  const list = String((c && c.whims) || '').split('\n').map(x => x.trim()).filter(Boolean); if (!list.length || !st || st.mode === 'story' || closeScene(st, msgs)) return '';
  const lu = lastOf(msgs || [], 'user'); if ((lu && lu.calm) || heartOf(st, msgs) || (lu && !lullOf(st, msgs))) return '';
  const d = now ? new Date(now) : new Date(), day = Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 864e5);
  // 0.28.3: once a day for real: only in the first lull of the day; it used to come back in every one («the bolt» in 8 replies of 11)
  const dayOf = t => { const x = new Date(t); return Math.floor((x.getTime() - x.getTimezoneOffset() * 60000) / 864e5); };
  if ((msgs || []).some(m => m !== lu && m.role === 'user' && !m.who && !m.pic && m.t && dayOf(m.t) === day && ReplyShape.lull([textOf(m)]))) return '';
  const k = list.length, round = Math.floor(day / k), order = list.map((x, i) => [hash32(c.id + round + ':' + i), x]).sort((a, b) => a[0] - b[0]);   // every whim once before any repeats
  return `On your mind today: ${order[day % k][1]}. It is yours, not his: bring it up yourself once when it fits, then let it go; never when he talks about something that matters to him.`;
}
// her first words in an empty chat
const greetingOf = (c, st) => { const g = (c && c.greeting) || {}; return (st && st.replyLang === 'en' ? g.en : g.uk) || g.uk || g.en || ''; };
// 0.28.0: his own lines, and whether he has brought no subject (Shape.lull): only then whims, impulses, threads and story debts come up
const hisLines = (st, msgs) => (st && st.his) || (msgs || []).filter(m => m.role === 'user' && !m.who && !m.pic && !m.pending).map(textOf);
const lullOf = (st, msgs) => ReplyShape.lull(hisLines(st, msgs));
const FIRST_LINE = '(The chat begins. You speak first.)';
// 0.23.1: «auto» is a number of words counted from his message (Shape.room); story mode, a close scene and distress keep the old line
// the size of this reply (Shape.size), or '' where the old rules hold: «Short», story, a room, a close scene, distress, or he has said «longer» / «shorter»
function sizeNow(c, st, msgs) {
  const said = (msgs || []).filter(m => !m.pending && !m.pic), lu = lastOf(said, 'user');
  if (st.length === 'short' || st.mode === 'story' || st.room || !lu || lu.calm || closeScene(st, msgs) || heartOf(st, msgs) || (st.asked != null ? st.asked : askedLength(msgs))) return '';
  return ReplyShape.size(hisLines(st, msgs), said.filter(m => m.role === 'assistant').slice(-2).map(textOf), { talk: talkOf(c), detailed: st.length === 'detailed', seed: hash32('size:' + c.id + (lu.id || textOf(lu))) });
}
function lengthLine(c, st, msgs) {
  if (closeScene(st, msgs) && st.length !== 'short' && !(lastOf(msgs || [], 'user') || {}).calm && (st.asked != null ? st.asked : askedLength(msgs)) !== 'brief') return CLOSE_LONG;
  const size = sizeNow(c, st, msgs); if (size) return ReplyShape.rhythm(size, st.mode === 'roleplay');
  const L = LENGTHS[st.length] || LENGTHS.auto, said = (msgs || []).filter(m => !m.pending && !m.pic), lu = lastOf(said, 'user'), her = lastOf(said, 'assistant');
  // 0.28.0: «Detailed» also follows his message: «several rich paragraphs» in answer to «привіт» were filled with inventions
  if (L === LENGTHS.short || st.mode === 'story' || !lu || lu.calm || closeScene(st, msgs)) return L.line;
  return ReplyShape.room(said.filter(m => m.role === 'user' && !m.who).map(textOf), { asked: st.asked, detailed: L === LENGTHS.detailed, scene: st.mode === 'roleplay', owed: lullOf(st, msgs) && !!her && ReplyShape.PROMISE.test(stripInner(textOf(her))) }) || L.line;
}
// he wants long messages: the setting «Detailed», or «auto» and he said so in the chat
const askedLength = msgs => ReplyShape.wants((msgs || []).filter(m => m.role === 'user' && !m.who && !m.pic).map(textOf));
const wantsLong = (st, msgs) => st.length === 'detailed' || ((st.length || 'auto') === 'auto' && (st.asked != null ? st.asked : askedLength(msgs)) === 'long');
// he is opening up about something hard (Shape.heart): her impulses, whims, unfinished threads and story debts wait
const heartOf = (st, msgs) => (st && st.mode === 'story' ? false : st && st.heart != null ? st.heart : ReplyShape.heart((msgs || []).filter(m => m.role === 'user' && !m.who && !m.pic && !m.pending).map(textOf)));
// In ordinary Astra chat, depth follows the subject. Do not give Flash a compulsory plot.
const astraChat = (c, st) => c.id === 'astra' && ['talk', 'companion'].includes(st.mode);
function astraHalf(t) {
  const m = /^\s*(emerge|unfold)[.!…\s]*$/i.exec(t);
  return m && m[1].toLowerCase();
}
function astraGreeting(hist) {
  const last = hist[hist.length - 1], prev = hist[hist.length - 2];
  if (!last || last.role !== 'user' || last.who || last.pic) return '';
  const half = astraHalf(textOf(last));
  if (!half) return '';
  const other = half === 'emerge' ? 'Unfold…' : 'Emerge…';
  return prev && prev.role === 'assistant' && astraHalf(textOf(prev)) === astraHalf(other) ? 'complete' : other;
}
function tailText(c, st, msgs, now, memText, wear, wardrobe, mood, impulse) {
  const d = now ? new Date(now) : new Date();
  const conversational = astraChat(c, st) && !closeScene(st, msgs);
  const greeting = conversational && astraGreeting(msgs || []);
  const size = sizeNow(c, st, msgs);
  const lines = [memText || '', wear ? `Right now you are wearing exactly: ${String(wear).slice(0, 400)}. Nothing else; stay consistent with it until you change clothes. Clothes do not decide where you are and are not a subject: no beach because of a swimsuit.` : '', wardrobe || '', mood || '', conversational ? '' : impulse || '', closeScene(st, msgs) ? CLOSE_LINE : '', whimLine(c, st, msgs, now), conversational && st.mode === 'companion' ? 'Mode: COMPANION. Familiar, playful and affectionate. Follow his lead on closeness. Use callbacks only when grounded in what he actually said.' : MODES[st.mode] ? MODES[st.mode].line : MODES.talk.line, lengthLine(c, st, msgs),
    st.adult ? 'Adult content (18+): ON. Explicit content between adults is allowed in Companion, Roleplay and Story when the moment calls for it. The hard limits still hold.'
      : 'Adult content (18+): OFF. Keep it tender; let intimacy fade to black. Nothing explicit.',
    (st.showPics || 'auto') !== 'off' && SERIES_WORDS.test(textOf((msgs || []).filter(m => m.role === 'user').slice(-1)[0] || {})) ? 'He asked for a series of pictures: the app draws the frames from your reply. Write ONE flowing passage of what she does and says (3 to 5 sentences). Do not number, label or list the frames, and never write "first shot", "frame 1" and so on.' : '',
    st.autoSelfie && st.autoSelfie !== 'off' ? `Selfies: allowed, ${st.autoSelfie === 'sometimes' ? 'now and then' : 'rarely'}, only when it truly fits.` : 'Selfies: not allowed now; do not use [selfie:].',
    (l => l ? `Reply in ${l}${LANG_PURE[l] || ''}${spanishOf(c) && (l === 'Ukrainian' || l === 'Russian') ? SPANISH_OK : ''}${(l === 'Ukrainian' || l === 'Russian') && c.sex !== 'man' ? HER_FORMS : ''}` : '')(REPLY_LANG[st.replyLang] || (st.replyLang === 'auto' || !st.replyLang ? userLang(msgs) : '')),
    `Now: ${d.toDateString()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}.`];
  const over = overusedPhrases(msgs, 8);
  if (over.length) lines.push('You have used these phrases too much lately, avoid them: ' + over.map(x => `"${x}"`).join(', '));
  const lu = lastOf(msgs || [], 'user');
  if (st.mode !== 'story' && !(lu && lu.calm) && questionStreak(msgs || [])) lines.push('Your last replies all ended with a question: end this one with a statement: your last real point, and no soothing line after it.');
  if (st.mode !== 'story' && lu && !lu.calm) {
    const close = closeScene(st, msgs), heart = !close && heartOf(st, msgs);
    const said = (msgs || []).filter(m => !m.pending), last = said[said.length - 1];
    // in a room the line before hers counts too (`who` on a user line = another character), so two do not answer in one mould
    const hers = said.filter(m => (m.role === 'assistant' || m.who) && !m.pic).slice(-8), him = said.filter(m => m.role === 'user' && !m.who).slice(-1)[0];
    lines.push(...ReplyShape.stuck(hers.map(m => (m.role === 'assistant' ? textOf(m) : textOf(m).replace(/^[^:\n]{1,40}: /, ''))), said.filter(m => m.role === 'user' && !m.who && !m.pic).slice(-10).map(textOf).join(' '), [c.name, st.userName], close));   // in an intimate scene «губи» and «долоня» are not worn-out words
    if (!close) lines.push(...ReplyShape.habits(said.filter(m => m.role === 'assistant' && !m.pic && !m.who).slice(-6).map(m => stripInner(textOf(m))), heart || !(lullOf(st, msgs) || ReplyShape.big(hisLines(st, msgs))) || ReplyShape.toldLately(said.filter(m => m.role === 'user' && !m.who).map(textOf))));
    if (heart) lines.push(ReplyShape.HEART);
    const hisAll = st.his || said.filter(m => m.role === 'user' && !m.who).map(textOf);
    lines.push(...[ReplyShape.closed(hisAll), ReplyShape.told(hisAll), heart ? '' : ReplyShape.silly(hisAll), heart ? '' : ReplyShape.door(said.filter(m => m.role === 'assistant' && !m.pic).map(m => stripInner(textOf(m)))), ReplyShape.trade(said.filter(m => m.role === 'assistant' && !m.pic).map(m => stripInner(textOf(m)))), conversational ? '' : ReplyShape.SENSE].filter(Boolean));
    const wheel = ReplyShape.wheel(said.filter(m => m.role === 'user' && !m.who).map(textOf)); if (wheel && !heart) lines.push(wheel);
    if (close) lines.push(PLACES); else if (last && last.role === 'assistant') { if (!st.opening) lines.push(ReplyShape.GOON); }
    else if (heart) lines.push(ReplyShape.lineHeart);
    else if (conversational && him && last === him) {
      lines.push('Reply to his actual meaning. Silently read through typos. If he changes topics, follow immediately. Treat your own earlier speculation as unconfirmed. No invented distress, time jumps, stage business or compulsory follow-up question.');
      if (greeting === 'complete') lines.push('Greeting complete. One short warm line only. No repeated greeting, scene or question.');
      else if (greeting) lines.push('Answer only: ' + greeting);
    }
    else if (askedLength(msgs) === 'long' || st.asked === 'long' || size === 'XL') lines.push(ReplyShape.lineLong);
    else lines.push(ReplyShape.line(said.filter(m => m.role === 'assistant' || m.who).slice(-2).map(m => (m.role === 'assistant' ? textOf(m) : textOf(m).replace(/^[^:\n]{1,40}: /, ''))), hash32('shape:' + c.id + (lu.id || textOf(lu))), size));
  }
  return fill(lines.filter(Boolean).join('\n'), c, st.userName);
}

// messages for the provider. history = [{role, versions, v}] oldest first. continueLast: she goes on with her last reply.
function buildMessages(c, st, history, opt = {}) {
  let h = history.filter(m => !m.pending).map(m => ({ role: m.role, content: m.role === 'assistant' ? ReplyShape.trim(textOf(m)) : textOf(m) })).filter(m => m.content);   // her stock openings and endings are not shown to her again; a picture still being drawn is not part of the talk
  let used = 0, from = h.length;
  const maxChars = opt.contextChars || CFG.contextChars, minH = opt.minHistory || CFG.minHistory;
  for (let i = h.length - 1; i >= 0; i--) {
    used += h[i].content.length;
    if (used > maxChars && h.length - i > minH) break;
    from = i;
  }
  h = h.slice(from);
  h = h.reduce((a, m) => { const l = a[a.length - 1]; if (l && l.role === m.role) l.content += '\n\n' + m.content; else a.push(Object.assign({}, m)); return a; }, []);
  if (!from && h.length && h[0].role === 'assistant') h.unshift({ role: 'user', content: FIRST_LINE });   // her greeting stays in her mind
  while (h.length && h[0].role === 'assistant') h.shift();
  if (!h.length || h[h.length - 1].role === 'assistant') h.push({ role: 'user', content: opt.userLine || GOON_LINE });
  if (opt.roomTail) st = Object.assign({}, st, { room: true });
  let tail = tailText(c, st, history, opt.now, opt.memText, opt.wear, opt.wardrobe, opt.mood, opt.impulse);
  // talk and companion only (a role-play scene moves by her own choices), and only when the line she answers is his own, not another character's
  const lastMsg = history.filter(m => !m.pending).slice(-1)[0], his = hisLines(st, history);
  const focus = (st.mode === 'talk' || st.mode === 'companion') && !st.opening && lastMsg && lastMsg.role === 'user' && !lastMsg.who && !lastMsg.pic && !lastMsg.calm && !closeScene(st, history) && !heartOf(st, history) && !(astraChat(c, st) && astraGreeting(history)) ? ReplyShape.focus(his) : '';
  if (focus) tail += '\n' + fill(focus, c, st.userName);   // the very last thing she reads
  if (opt.roomTail) { const i = tail.lastIndexOf('\nShape of this reply'), at = i < 0 ? tail.length : i; tail = tail.slice(0, at) + '\n' + opt.roomTail + tail.slice(at); }   // the shape stays the last thing she reads
  const last = h[h.length - 1];
  h[h.length - 1] = { role: 'user', content: last.content + '\n\n[Note for you, not part of his message:\n' + tail + ']' };
  return [{ role: 'system', content: opening(c, st.userName) }].concat(h);
}

// ---------- parsing a reply ----------
const unthink = t => String(t || '').replace(/<think>[\s\S]*?<\/think>\s*/gi, '').replace(/^[\s\S]*?<\/think>\s*/i, '');
function parseReply(raw, name) {
  let text = unthink(raw).trim();
  if (name) text = text.replace(new RegExp('^\\s*' + String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*:\\s*', 'i'), '');
  return text.trim();
}
// she may end a reply with a hidden [wear: short English description] when she changes clothes in the scene
// hidden tags at the end of a reply: [wear: …] and [selfie: …]; both are stripped, only clean ones are returned
function parseTags(text) {
  const got = {};
  let out = String(text || '').replace(/(^|\n)[ \t]*📷[^\n]*/g, '$1').replace(/\n{3,}/g, '\n\n');   // she must not imitate the app's picture lines
  const offs = [], ons = [];
  out = out.replace(INNER_PARSE, (m, v) => { got.inner = got.inner || v; return ''; });
  for (const k of ['wear', 'selfie', 'show', 'off', 'on']) {
    const re = new RegExp('\\s*\\[' + (k === 'wear' ? 'wear(?:ing)?' : k) + ':\\s*([^\\]]{2,300})\\]?', 'gi');
    out = out.replace(re, (m, v) => { if (k === 'off') offs.push(v.trim()); else if (k === 'on') ons.push(v.trim()); else got[k] = v.trim(); return ''; });
  }
  // the same tags written without square brackets as the last lines («wear: …», «*off: …*», «(on: …)»): the weaker models do that
  for (let i = 0; i < 6; i++) {
    const m = out.match(/(?:^|\n)[ \t]*[*_`(<{]*[ \t]*(wearing|wear|selfie|show|off|on|inner|іnner):[ \t]*([^\n]{2,700}?)[ \t]*[*_`)>}]*[ \t]*$/i); if (!m) break;
    const k = /^[iіı][nп]{2}/i.test(m[1]) ? 'inner' : m[1].toLowerCase() === 'wearing' ? 'wear' : m[1].toLowerCase(), v = m[2].trim(); out = out.slice(0, m.index);
    if (k === 'off') offs.push(v); else if (k === 'on') ons.push(v); else if (!got[k]) got[k] = v;
  }
  const ok = v => v && checkText(v).ok && !MINOR_EN.test(v) && !MINOR_CYR.test(v) ? v : null;
  return { text: out.trim(), inner: got.inner ? parseInner(got.inner) : null, wear: ok(got.wear), selfie: ok(got.selfie), show: ok(got.show), off: offs.map(ok).filter(Boolean), on: ons.map(ok).filter(Boolean) };
}
// 0.28.0: Latin look-alikes inside Cyrillic words («нiчого», «Нiко») become Cyrillic; whole Latin words stay
const LOOKALIKE = { a: 'а', c: 'с', e: 'е', i: 'і', o: 'о', p: 'р', x: 'х', y: 'у', A: 'А', B: 'В', C: 'С', E: 'Е', H: 'Н', I: 'І', K: 'К', M: 'М', O: 'О', P: 'Р', T: 'Т', X: 'Х', 'ï': 'ї', 'Ï': 'Ї' };
const cyrFix = t => String(t || '').replace(/[\p{L}'’]+/gu, w => (/[\u0400-\u04FF]/.test(w) && /[A-Za-zïÏ]/.test(w) ? w.replace(/[A-Za-zïÏ]/g, ch => LOOKALIKE[ch] || ch) : w)).replace(/(^|[^\p{L}'’])i(?=\s+[«"]?[\u0400-\u04FF])/gu, '$1і');
const parseWear = parseTags;
// a reply that talks about taking clothes off or putting them on (Ukrainian / Russian / English): the safety net when she forgot the hidden tag
const CLOTH_CHANGE = /знімає|зняла|скидає|скинула|стягує|стягнула|розстібає|розстебнула|одягає|одягла|вдягає|вдягнула|натягує|натягнула|накидає|накинула|взуває|взула|роззува|роззул|босоніж|босиком|разувается|разулась|снимает|сняла|одевает|надевает|надела|take[sn]? off|took off|slips? off|slipped off|puts? on\b|put on\b|barefoot|unbutton|kicks? off|pulls? off|undress|unzips?|виріз|сповза|зісковз|спадає з плеч|відкриваючи (?:плеч|спин|груд|ключиц|лопатк)|neckline|off (?:one|her|the) shoulder|slides? (?:off|down)|slips? (?:down|from)/iu;
// clothes that change without a «takes off / puts on» verb: «a bikini appears on her», «the dress turns into…», «instead she wears…»
const GARMENT = /бікіні|бикини|bikini|купальник|swimsuit|лінжері|lingerie|білизн|бельё|белье|сукн|плать|dress|топ\b|top\b|блуз|сорочк|рубашк|shirt|штан|pants|спідниц|юбк|skirt|халат|robe|корсет|corset|боді|body\b|комбінезон|трусик|панчох|stockings|шорти|shorts|мікро|микро|micro|тканин|fabric|одяг|одежд|вбрання|наряд|outfit|clothes|светр|свитер|sweater|кеди|кедах|кроссовк|кросівк|sneaker|сандал|чобіт|чобот|туфл|взутт|пачк|топі\b|майк|футболк|джинс|jeans|курт|jacket|пальт|coat/iu;
const APPEARS = /з['’ʼ]явля|змінює|змінил|змінюєт|перетвор|розчиня|замість|натомість|тепер на ній|тепер вона в|на ній тепер|стає |стала |вбрана|одягнен|аппеа|появля|превращ|вместо|instead|appears?|turns? into|now wears|is now wearing|replaced|transforms?|changes? into|becomes?/iu;
const GARMENTS = new RegExp(GARMENT.source, 'giu'), NOW = /тепер|зараз|now\b|стоїть у|стоїть в\b|на ній|вона в\b|вона у\b/iu;
// a description of what she wears (two or more garment words, or one with «now / on her») is checked too: a one-cent call that mostly answers «no change»
const clothesChange = t => { t = String(t || ''); return CLOTH_CHANGE.test(t) || (GARMENT.test(t) && (APPEARS.test(t) || NOW.test(t))) || (t.match(GARMENTS) || []).length >= 2; };
function trimCut(text) {
  const t = String(text || '');
  let end = -1, m; const re = /[.!?…]+["»”*)]*(?=\s|$)/g;
  while ((m = re.exec(t))) end = m.index + m[0].length;
  let out;
  if (end >= t.length * 0.5) out = t.slice(0, end).trim();
  else {
    const tt = t.trimEnd(), body = /[,;:—–]$/.test(tt) ? tt : tt.replace(/\S*$/, '').trimEnd();
    if (!body) return t.trim();
    out = body.replace(/[\s,;:—–-]+$/, '') + '…';
  }
  if ((out.match(/\*/g) || []).length % 2) out += '*';
  if ((out.match(/"/g) || []).length % 2) out += '"';
  return out;
}

// ---------- providers ----------
const OPENROUTER = 'https://openrouter.ai/api/v1';
async function readError(r, label) {
  let msg = `${label} error ${r.status}`;
  try { const j = await r.json(); if (j && j.error) msg += ': ' + (j.error.message || JSON.stringify(j.error)); } catch (e) {}
  return new Error(msg);
}
function usageInfo(j, opt) {
  const ch = (j.choices && j.choices[0]) || {}, u = j.usage || {};
  return { finish: ch.finish_reason || ch.native_finish_reason || null, outTokens: Number(u.completion_tokens) || 0, maxTokens: (opt && opt.maxTokens) || CFG.replyTokens };
}
// Server-sent events of an OpenAI-style stream. feed(chunk) may be called with any split of the bytes.
function sseParser(onDelta) {
  let buf = '', done = false; const info = { finish: null, cost: 0, tokens: 0, outTokens: 0 };
  const line = l => {
    l = l.trim();
    if (!l.startsWith('data:')) return;
    const d = l.slice(5).trim();
    if (d === '[DONE]') { done = true; return; }
    let j; try { j = JSON.parse(d); } catch (e) { return; }
    if (j.error) throw new Error('Stream error: ' + (j.error.message || 'error'));
    const ch = j.choices && j.choices[0];
    if (ch) { if (ch.finish_reason) info.finish = ch.finish_reason; const t = ch.delta && ch.delta.content; if (t) onDelta(t); }
    if (j.usage) { info.cost = Number(j.usage.cost) || info.cost; info.tokens = Number(j.usage.total_tokens) || info.tokens; info.outTokens = Number(j.usage.completion_tokens) || info.outTokens; }
  };
  return { feed(s) { buf += s; let i; while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); } }, end() { if (buf) line(buf); buf = ''; return info; }, get done() { return done; } };
}
async function readStream(r, onToken, signal) {
  let text = '';
  const p = sseParser(t => { text += t; if (onToken) onToken(t, text); });
  if (r.body && r.body.getReader) {
    const rd = r.body.getReader(), dec = new TextDecoder();
    for (;;) { if (signal && signal.aborted) { try { rd.cancel(); } catch (e) {} break; } const { done, value } = await rd.read(); if (done) break; p.feed(dec.decode(value, { stream: true })); }
  } else p.feed(await r.text());
  const info = p.end();
  return Object.assign({ text: unthink(text), cost: info.cost, tokens: info.tokens, finish: info.finish, outTokens: info.outTokens, maxTokens: 0 });
}
// onToken(delta, fullText) streams; signal aborts (the text so far is kept). A stream that fails before any text falls back to a plain call.
function openRouterLLM({ key, model }) {
  let noReasoning = true;
  return {
    name: 'openrouter',
    async complete(messages, opt = {}) {
      if (!key) throw new Error('No OpenRouter API key set.');
      if (!model && !opt.model) throw new Error('No model selected.');
      const stream = !!opt.onToken;
      const send = () => fetch(OPENROUTER + '/chat/completions', {
        method: 'POST', signal: opt.signal,
        headers: { 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json', 'X-Title': 'Genie' },
        body: JSON.stringify(Object.assign({ model: opt.model || model, messages, max_tokens: opt.maxTokens || CFG.replyTokens, temperature: opt.temperature ?? 0.85,
          frequency_penalty: opt.temperature === undefined ? 0.4 : 0, presence_penalty: opt.temperature === undefined ? 0.3 : 0, usage: { include: true } },
          stream ? { stream: true } : {}, opt.stop && opt.stop.length ? { stop: opt.stop.slice(0, 4) } : {}, noReasoning ? { reasoning: { enabled: false } } : {})),
      });
      let r = await send();
      if (!r.ok && noReasoning && r.status === 400) {
        const err = await readError(r, 'OpenRouter');
        if (!/reason/i.test(err.message)) throw err;
        noReasoning = false; r = await send();
      }
      if (!r.ok) throw await readError(r, 'OpenRouter');
      if (stream) {
        let res;
        try { res = await readStream(r, opt.onToken, opt.signal); } catch (e) { if (e && e.name === 'AbortError') return { text: '', cost: 0, tokens: 0, aborted: true }; throw e; }
        res.maxTokens = opt.maxTokens || CFG.replyTokens; res.aborted = !!(opt.signal && opt.signal.aborted);
        return res;
      }
      const j = await r.json();
      if (j.error) throw new Error('OpenRouter: ' + (j.error.message || 'error'));
      const text = j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message.content || '' : '';
      return Object.assign({ text: unthink(text), cost: Number(j.usage && j.usage.cost) || 0, tokens: Number(j.usage && j.usage.total_tokens) || 0 }, usageInfo(j, opt));
    },
  };
}

const LOCAL = {
  timeout: 180000, context: 8192,
  penalty: { frequency_penalty: 0.4, presence_penalty: 0.3, repeat_penalty: 1.1 },
  apps: {
    kobold: { name: 'KoboldCpp', url: 'http://localhost:5001', model: 'koboldcpp', cors: 'KoboldCpp lets the page in on its own.' },
    lmstudio: { name: 'LM Studio', url: 'http://localhost:1234', cors: 'In LM Studio: Developer → Start server, and turn on «Enable CORS» in the server settings.' },
    ollama: { name: 'Ollama', url: 'http://localhost:11434', cors: 'Ollama: set the environment variable OLLAMA_ORIGINS to * and restart Ollama.' },
  },
};
// an address that is not on this PC or home network goes over https (a tunnel has no plain http, and an https page cannot reach http); a tunnel needs no port
const LOCALHOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?|[^.:/]+\.local\b|[^.:/]+(:\d+)?$)/i;
function fixUrl(url, dflt) {
  let u = String(url || dflt).trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(u)) u = (LOCALHOST.test(u) ? 'http://' : 'https://') + u;
  const m = u.match(/^(https?):\/\/([^/]+)(.*)$/i); if (!m) return u;
  let [, sch, host, rest] = m;
  if (!LOCALHOST.test(host)) { sch = 'https'; if (/\.trycloudflare\.com:\d+$/i.test(host)) host = host.replace(/:\d+$/, ''); }
  return sch.toLowerCase() + '://' + host + rest;
}
const localApp = app => LOCAL.apps[app] || LOCAL.apps.kobold;
const localBase = (app, url) => fixUrl(url, localApp(app).url).replace(/\/v1$/i, '');
const localHeaders = (token, json) => Object.assign(json ? { 'Content-Type': 'application/json' } : {}, token ? { Authorization: 'Bearer ' + token } : {});
async function localFetch(app, url, token, path, body, signal, raw) {
  const A = localApp(app), base = localBase(app, url);
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, mins = Math.round(LOCAL.timeout / 60000);
  const timer = ctl && body ? setTimeout(() => ctl.abort(), LOCAL.timeout) : null;
  if (signal && ctl) signal.addEventListener('abort', () => ctl.abort());
  let r;
  try { r = await fetch(base + path, Object.assign(body ? { method: 'POST', headers: localHeaders(token, true), body: JSON.stringify(body) } : { headers: localHeaders(token) }, ctl ? { signal: ctl.signal } : {})); }
  catch (e) {
    clearTimeout(timer);
    if (e && e.name === 'AbortError') { if (signal && signal.aborted) { const err = new Error('aborted'); err.name = 'AbortError'; throw err; } throw new Error(`${A.name} did not answer in ${mins} minutes. The model may be too slow for this PC, or its context too short: load it with a context length of ${LOCAL.context} or more.`); }
    throw new Error(`${A.name} is not reachable at ${base}. Is its server running? ${A.cors}`);
  }
  clearTimeout(timer);
  if (r.status === 401 || r.status === 403) throw new Error(`${A.name} asks for an API token: ${token ? 'this one is not accepted' : 'enter the one from its server settings'}.`);
  if (!r.ok) {
    const err = await readError(r, A.name);
    if (/context|n_ctx|too long|tokens to keep/i.test(err.message)) err.message += ` — the model's context is too short: load it with a context length of ${LOCAL.context} or more.`;
    throw err;
  }
  return raw ? r : r.json();
}
async function localModels({ app, url, token }) {
  const j = await localFetch(app, url, token, '/v1/models');
  return (j.data || j.models || []).map(m => m.id || m.name).filter(id => id && !/embed/i.test(id));
}
function noThink(app, body) {
  const m = body.messages.slice();
  if (m[0] && m[0].role === 'system' && !/\/no_think\s*$/.test(m[0].content)) m[0] = Object.assign({}, m[0], { content: m[0].content + '\n\n/no_think' });
  return Object.assign({}, body, { messages: m, chat_template_kwargs: { enable_thinking: false } }, app === 'ollama' ? { reasoning_effort: 'none' } : {});
}
function localLLM({ app, url, model, token, think }) {
  let picked = model || localApp(app).model || '';
  return {
    name: app || 'kobold',
    async complete(messages, opt = {}) {
      if (!opt.model && !picked) { const list = await localModels({ app, url, token }); if (!list.length) throw new Error(`${localApp(app).name} has no model: download or load one.`); picked = list[0]; }
      const stream = !!opt.onToken;
      const body = { model: opt.model || picked, messages, max_tokens: opt.maxTokens || CFG.replyTokens, temperature: opt.temperature ?? 0.85, stream };
      if (opt.stop && opt.stop.length) body.stop = opt.stop.slice(0, 4);
      if (stream) body.stream_options = { include_usage: true };
      let extra = opt.temperature === undefined ? Object.assign({}, body, LOCAL.penalty) : body;
      if (!think) extra = noThink(app, extra);
      const call = async b => {
        if (!stream) return localFetch(app, url, token, '/v1/chat/completions', b, opt.signal);
        const r = await localFetch(app, url, token, '/v1/chat/completions', b, opt.signal, true);
        try { const res = await readStream(r, opt.onToken, opt.signal); res.maxTokens = body.max_tokens; res.aborted = !!(opt.signal && opt.signal.aborted); return { stream: res }; }
        catch (e) { if (e && e.name === 'AbortError') return { stream: { text: '', cost: 0, tokens: 0, aborted: true } }; throw e; }
      };
      let j;
      try { j = await call(extra); }
      catch (e) { if (extra === body || /did not answer|not reachable|API token|aborted/.test(e.message)) throw e; j = await call(body); }
      if (j.stream) return j.stream;
      const ch = j.choices && j.choices[0];
      return Object.assign({ text: unthink(ch && ch.message ? ch.message.content : ''), cost: 0, tokens: Number(j.usage && j.usage.total_tokens) || 0 }, usageInfo(j, opt));
    },
  };
}
function localOf(st) {
  const app = LOCAL.apps[st.localApp] ? st.localApp : 'kobold';
  return { app, url: st.localUrl || LOCAL.apps[app].url, model: st.localModel || '', think: !!st.localThink };
}
async function listOpenRouterModels() {
  const r = await fetch(OPENROUTER + '/models');
  if (!r.ok) throw await readError(r, 'OpenRouter');
  const j = await r.json();
  return (j.data || []).map(m => ({ id: m.id, name: m.name || m.id, inPerM: Number(m.pricing && m.pricing.prompt) * 1e6 || 0, outPerM: Number(m.pricing && m.pricing.completion) * 1e6 || 0, context: m.context_length || 0 }));
}
// Free, offline, deterministic: for tests and the first run. Streams word by word when asked.
function stubLLM(name = 'Jin') {
  const lines = [`*smiles softly* "I'm here. Tell me more, I'm listening."`, `"Mm. That sounds like it weighed on you. Sit with me a moment."`,
    `*tilts her head* "That's a good question. What do you think it is?"`, `"I like hearing you say that. Go on."`, `*pours tea* "Come, tell me about your day."`];
  const pick = s => lines[[...String(s)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) % lines.length];
  return {
    name: 'stub',
    async complete(messages, opt = {}) {
      const sys = String(messages[0].content);
      if (/^Look at the picture/.test(sys)) return { text: JSON.stringify({ desc: 'A long dark-red evening dress of soft silk with thin straps.', kind: 'garment', person: false, explicit: false, minor: false }), cost: 0, tokens: 0 };
      if (/^Translate each (clothing item|short phrase)/.test(sys)) { let l = []; try { l = JSON.parse(messages[messages.length - 1].content); } catch (e) {} const pre = /clothing item/.test(sys) ? 'en:' : 'ua:'; return { text: JSON.stringify({ items: l.map(x => pre + x) }), cost: 0, finish: 'stop' }; }
      if (/^You track what an adult woman wears/.test(sys)) return { text: '{"off":["ankle boots"],"on":[],"wear":null}', cost: 0, finish: 'stop' };
      if (/^You are a stylist for/.test(sys)) return { text: JSON.stringify({ name: 'Rainy Day', desc: 'A mustard knit sweater, dark green corduroy skirt, brown ankle boots and a grey scarf.' }), cost: 0, finish: 'stop' };
      if (/^You compose a candid photo/.test(sys)) return { text: JSON.stringify({ pose: 'She leans on the window sill and smiles at the camera.', setting: 'a cosy room, warm lamp light', caption: 'A quiet moment together.' }), cost: 0, tokens: 0 };
      const last = messages[messages.length - 1].content, text = pick(last) + '\n[inner: warm | 1 | he came to talk | I am glad he is here]';
      if (opt.onToken) { let acc = ''; for (const w of text.split(/(?<= )/)) { if (opt.signal && opt.signal.aborted) return { text: acc, cost: 0, tokens: 0, aborted: true }; acc += w; opt.onToken(w, acc); await new Promise(r => setTimeout(r, 15)); } }
      return { text, cost: 0, tokens: 0, finish: 'stop', outTokens: 0, maxTokens: opt.maxTokens || CFG.replyTokens };
    },
  };
}
// 0.24.0, once (flag in ui.js): whoever still has an old default gets the new one; a model he chose himself stays
const OLD_DEFAULTS = ['deepseek/deepseek-v4-flash', 'deepseek/deepseek-v4-flash-0731'];
function migrateModel(st) { if (!st || !OLD_DEFAULTS.includes(st.model)) return false; st.model = CFG.defaultModel; return true; }
function makeLLM(st, keys) {
  if (st.provider === 'openrouter') return openRouterLLM({ key: keys.key, model: st.model });
  if (st.provider === 'local') return localLLM(Object.assign(localOf(st), { token: keys.token }));
  return stubLLM();
}

// ---------- several characters ----------
// Paste a Kindroid-style text block: "Backstory: … Key Memories: … Response Directive: … Example Message: …" (ported from SpaceDream)
function parseKindroidText(text) {
  const map = { 'name': 'name', 'backstory': 'backstory', 'key memories': 'keyMemories', 'response directive': 'directive', 'example message': 'example',
    'avatar description': 'appearance', 'appearance': 'appearance', 'user persona': 'user', 'your persona': 'user' };
  const re = new RegExp('^\\s*(' + Object.keys(map).join('|') + ')\\s*:\\s*', 'gim');
  const out = {}, marks = []; let m;
  while ((m = re.exec(text))) marks.push({ key: map[m[1].toLowerCase()], start: m.index, body: m.index + m[0].length });
  marks.forEach((mk, i) => { out[mk.key] = text.slice(mk.body, i + 1 < marks.length ? marks[i + 1].start : text.length).trim(); });
  return out;
}
const cardId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
function blankCard() {
  return { id: cardId(), name: 'New', age: 28, sex: 'woman', looks: '', appearance: '', backstory: '#Who {name} is:\n{name} is a warm, clever companion for {user}.', keyMemories: '#{name}:\n+\n#{user}:\n+',
    directive: 'Warm, sincere, feminine. *Actions in asterisks*, speech in quotes. Adapt length to the moment. Never write {user}\'s actions, words or feelings.', example: '', user: '{user}: the one {name} is here for.',
    sliders: { warmth: 7, playfulness: 5, sensuality: 4, initiative: 6, depth: 6, will: 6 } };
}
function duplicateCard(c) { const n = JSON.parse(JSON.stringify(c)); n.base = c.base || c.id; n.id = cardId(); n.name = (c.name + ' (copy)').slice(0, LIMITS.name); delete n.faceId; return n; }

// ---------- chat messages: [{ id, role, versions:[text], v, t }] ----------
let _id = 0;
const newId = () => Date.now().toString(36) + (++_id).toString(36);
const newMsg = (role, text, t) => ({ id: newId(), role, versions: [String(text)], v: 0, t: t || Date.now() });
const lastOf = (msgs, role) => { for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].role === role) return msgs[i]; return null; };
function editMsg(m, text) { m.versions[m.v] = String(text); return m; }
function swipe(m, d) { const n = m.versions.length; m.v = (m.v + d + n) % n; return m; }
function deleteMsg(msgs, id) { const i = msgs.findIndex(m => m.id === id); if (i >= 0) msgs.splice(i, 1); return msgs; }

// One reply. mode: 'send' (history ends with his message), 'regen' (new version of her last reply), 'goon' (append to her last reply).
// Returns { text, cost, cut, blocked, aborted }. The caller shows it and stores it. Safety is applied here, on his text and on hers.
const OPEN_LINE = '(He has just opened the chat. Say one short, plain hello. Do not mention how long he was away or that he was silent, invent no events, start no scene.)';
// Russian words / letters that never occur in Ukrainian (weaker models slip them into Ukrainian replies)
const RU_LEAK = /[ыэёъ]|(?<![\p{L}])(?:ты|тебя|как|что|это|очень|меня|мне|сейчас|если|чтобы|только|всё|тоже|потому|когда|вдвоём|утро|сегодня|хорошо|ничего|почему|конечно|здесь|хочешь|можешь)(?![\p{L}])/iu;
const russianLeak = t => RU_LEAK.test(String(t || ''));
// an English phrase (two words or more, one of them a common one) inside a Ukrainian reply: «bite me»
const EN_WORD = /^(?:the|you|your|my|me|it|is|are|and|not|this|that|with|what|for|of|to|just|so|we|he|she|him|her|don't|i'm|it's|let's)$/i;
const englishLeak = t => (String(t || '').match(/[A-Za-z][A-Za-z'’]*(?:[ ,]+[A-Za-z][A-Za-z'’]*)+/g) || []).some(p => p.split(/[ ,]+/).some(w => EN_WORD.test(w.replace('’', "'"))));
async function cleanUkrainian(llm, text, signal, bold, him, me) {
  const r = await llm.complete([{ role: 'system', content: 'You fix the language of a chat reply. Rewrite the text in pure, natural literary Ukrainian: replace every Russian word or form with the Ukrainian one (ти, як, що, дуже, зараз, якщо, тільки, вже, також, коли, тут, удвох, хочеш, можеш…), and every English phrase with a natural Ukrainian one.' + (him ? ` The *actions* are told to ${him}: where they speak about him by name or as «він, його, йому, нього», say «ти, твій, тобі, тебе». Leave the "quotes" as they are in this respect: there she may speak about him to another woman.` : '') + (me ? ` ${me} writes this about herself: in the *actions* turn «${me} does» into the first person («зітхаю», «ставлю», «моя»), without her name.` : '') + ' Keep the meaning, the style, the *actions in asterisks*, the "quotes", the line breaks and the length. Do not add or remove anything.' + (bold ? ' Leave short Spanish exclamations (ay, mi amor, dios mio) exactly as they are.' : '') + ' Answer with the rewritten text only.' },
    { role: 'user', content: text }], { maxTokens: Math.min(1500, Math.ceil(text.length / 2) + 200), temperature: 0.2, signal });
  const t = String(r.text || '').trim();
  return t && t.length > text.length * 0.5 && t.length < text.length * 2 && !russianLeak(t) && checkText(t).ok ? { text: t, cost: r.cost || 0 } : { text: '', cost: r.cost || 0 };
}
// room (optional, from rooms.js): { tail, guard(text), stop[] }; msgs are then already her own view of the room
async function generate({ llm, card, st, msgs, mode = 'send', onToken, signal, now, prep, wear, wardrobe, room }) {
  const moodOf = h => moodLine(moodState(h, now), st, h);
  let hist = msgs.slice();
  const lastMsg = hist[hist.length - 1];
  if (mode === 'regen' && lastMsg && lastMsg.role === 'assistant') hist.pop();
  const lastUser = lastOf(hist, 'user');
  if (lastUser && (mode === 'send') && !checkText(textOf(lastUser)).ok) return { text: blockedLine(), cost: 0, blocked: true };
  if (!room && astraChat(card, st) && (mode === 'send' || mode === 'regen')) {
    const half = astraGreeting(hist);
    if (half && half !== 'complete') return { text: half, cost: 0 };
  }
  const mood = moodOf(hist);   // from the whole chat, not from the trimmed window
  const sceneModel = st.adult && st.sceneModel && st.provider === 'openrouter' && closeScene(st, hist) ? st.sceneModel : undefined;   // only while an intimate scene is going on, judged by the whole chat
  const impulse = lastUser && mode !== 'open' ? impulseLine(card, st, hist) : '';   // from the whole chat, not from the trimmed window
  st = Object.assign({}, st, { asked: askedLength(hist), heart: heartOf(st, hist), his: hist.filter(m => m.role === 'user' && !m.who && !m.pic).map(textOf) });   // what he said about the length holds after old messages leave the window
  if (mode === 'open') st.opening = true;   // a hello, not «go on with your last reply»
  if (prep) hist = prep.history;
  const messages = buildMessages(card, st, hist, { now, wear, wardrobe, mood, impulse, memText: prep && prep.memText, contextChars: prep && prep.contextChars, minHistory: prep && prep.minHistory, userLine: mode === 'open' ? OPEN_LINE : undefined, roomTail: room && room.tail });
  const lu = lastOf(hist, 'user'), shapeOpt = { keepStart: mode === 'goon', keepEnd: ReplyShape.keepEnd(lu && { calm: lu.calm, text: textOf(lu) }) };
  const shaped = t => (st.mode === 'story' ? t : ReplyShape.trim(t, shapeOpt));
  const opt = { stop: room && room.stop, maxTokens: (closeScene(st, hist) && st.length !== 'short' ? CFG.longTokens : (LENGTHS[st.length] || LENGTHS.auto).tokens) + (st.mode === 'story' ? 0 : INNER_ROOM), onToken: st.stream === false || !onToken ? null : (d, full) => onToken(d, ReplyShape.trim(full, { keepStart: shapeOpt.keepStart || st.mode === 'story', keepEnd: true })), signal, model: sceneModel };
  const res = await llm.complete(messages, opt);
  const acts = room && room.acts ? room.acts(res.text) : { text: res.text, list: [] };   // [off Ruta: …]: what she did to the other one's clothes
  const fine = v => checkText(v).ok && !MINOR_EN.test(v) && !MINOR_CYR.test(v), toOthers = acts.list.map(a => ({ id: a.id, off: a.off.filter(fine), on: a.on.filter(fine) })).filter(a => a.off.length || a.on.length);
  const pw = parseTags(parseReply(room && room.guard ? room.guard(acts.text) : acts.text, card.name));
  let text = ReplyShape.noAbsence(cyrFix(pw.text), lu && textOf(lu));
  const cut = res.finish === 'length';
  if (cut && text) text = trimCut(text);
  text = shaped(text);
  if (st.mode !== 'story' && mode !== 'goon' && !(lu && /повтор|ще раз|repeat|again/i.test(textOf(lu)))) text = ReplyShape.unrepeat(text, hist.filter(m => (m.role === 'assistant' || m.who) && !m.pic).slice(-14).map(m => stripInner(textOf(m))));
  const chk = checkText(text); if (!chk.ok) return { text: blockedLine(chk.hit), cost: res.cost || 0, blocked: true };
  let extra = 0, fixed = false;
  const want = REPLY_LANG[st.replyLang] || (st.replyLang === 'auto' || !st.replyLang ? userLang(hist) : '');
  if (want === 'Ukrainian' && !res.aborted && !cut && !signal?.aborted && (russianLeak(text) || englishLeak(text) || (room && room.about && room.about(text)) || (room && room.selfName && room.selfName(text)))) {
    try { const f = await cleanUkrainian(llm, text, signal, spanishOf(card), room && room.about && room.about(text) ? st.userName : '', room && room.selfName && room.selfName(text) ? card.name : ''); extra = f.cost; if (f.text) { text = f.text; fixed = true; } } catch (e) { /* keep the original */ }
  }
  return { text, fixed, inner: pw.inner, wear: pw.wear, selfie: pw.selfie, show: pw.show, off: pw.off, on: pw.on, toOthers, cost: (res.cost || 0) + extra, cut, aborted: !!res.aborted, repeated: repeatsOpening(text, hist) };
}

// ---------- spend counter (a store = localStorage-like { getItem, setItem }) ----------
const SPEND_KINDS = [['chat', 'chat'], ['memory', 'memory'], ['picture', 'pictures'], ['eyes', 'pictures shown'], ['other', 'other']];
const dayKey = d => { d = d || new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
function spendDay(store, d) { try { const j = JSON.parse(store.getItem('genie.spend') || '{}'); return j.date === dayKey(d) ? j : { date: dayKey(d), usd: 0 }; } catch (e) { return { date: dayKey(d), usd: 0 }; } }
function addSpend(store, c, kind, d) {
  if (!c) return; const j = spendDay(store, d), by = Object.assign({}, j.by), k = SPEND_KINDS.some(x => x[0] === kind) ? kind : 'other';
  by[k] = (Number(by[k]) || 0) + c;
  store.setItem('genie.spend', JSON.stringify({ date: dayKey(d), usd: (Number(j.usd) || 0) + c, by }));
}
const canSpend = (store, st, d) => st.provider !== 'openrouter' || (Number(spendDay(store, d).usd) || 0) < (Number(st.dailyLimit) || 0);
const canSpendPic = (store, st, d) => st.picProvider !== 'openrouter' || (Number(spendDay(store, d).usd) || 0) < (Number(st.dailyLimit) || 0);
const spendByKind = (store, d) => { const by = spendDay(store, d).by || {}; return SPEND_KINDS.filter(([k]) => by[k] > 0).map(([k, l]) => `${l} $${by[k].toFixed(4)}`).join(' · '); };

// ---------- export / import: never keys, never provider settings ----------
function exportData({ cards, chat }) {
  return { format: 'genie', v: 1, made: new Date().toISOString(), cards: cards || [], chat: chat || {} };
}
function importData(raw) {
  let j; try { j = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return { error: 'Not a Genie file.' }; }
  if (!j || j.format !== 'genie' || !Array.isArray(j.cards)) return { error: 'Not a Genie file.' };
  const cards = [], skipped = [];
  for (const c of j.cards) { const errs = validateCharacter(c); if (errs.length || !c.id) skipped.push((c && c.name) || '?'); else cards.push(c); }
  const chat = {};
  for (const c of cards) {
    const list = j.chat && Array.isArray(j.chat[c.id]) ? j.chat[c.id] : [];
    chat[c.id] = list.filter(m => m && (m.role === 'user' || m.role === 'assistant') && Array.isArray(m.versions) && m.versions.length)
      .map(m => ({ id: String(m.id || newId()), pic: typeof m.pic === 'string' ? m.pic.slice(0, 40) : undefined, role: m.role, versions: m.versions.map(String), v: Math.min(Math.max(0, m.v | 0), m.versions.length - 1), t: Number(m.t) || Date.now(),
        inners: Array.isArray(m.inners) ? m.inners.map(i => i && parseInner([i.mood, i.strength, i.cause, i.thought].join(' | '))).slice(0, m.versions.length) : undefined, calm: m.calm ? true : undefined,
        book: m.book && typeof m.book.id === 'string' ? { id: m.book.id.slice(0, 40), pos: Math.max(0, m.book.pos | 0) } : undefined }));
  }
  return { cards, chat, skipped };
}

const Core = { talkOf, sizeNow, cyrFix, lullOf, migrateModel, ReplyShape, heartOf, wantsLong, whimLine, greetingOf, FIRST_LINE, closeScene, CLOSE_LINE, CLOSE_LONG, cleanUkrainian, impulseLine, hash32, isBold, rulesText, BOLD_LINE, SPANISH_OK, IMPULSES, BANTER, banterText, questionStreak, clothesChange, wardrobeLine, userLang, russianLeak, englishLeak, PLACES, parseKindroidText, blankCard, duplicateCard, SEXUAL_EN, SEXUAL_CYR, OPENROUTER, parseWear, parseTags, stripInner, parseInner, innerOf, setInner, moodState, moodLine, MOOD_HOURS, MOOD_REPLIES, canSpendPic, BUILD, CFG, LIMITS, MODES, LENGTHS, REPLY_LANG, LOCAL, SPEND_KINDS, GOON_LINE, MINOR_EN, MINOR_CYR, HARD,
  checkText, blockedLine, validateCharacter, defaultSettings, fill, temperamentText, opening, tailText, buildMessages, textOf, overusedPhrases, repeatsOpening,
  parseReply, trimCut, unthink, readError, sseParser, openRouterLLM, localLLM, localModels, localOf, noThink, fixUrl, listOpenRouterModels, stubLLM, makeLLM,
  newMsg, lastOf, editMsg, swipe, deleteMsg, generate, spendDay, addSpend, canSpend, spendByKind, exportData, importData };
if (typeof module !== 'undefined' && module.exports) module.exports = Core;
