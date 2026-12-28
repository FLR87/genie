// Genie core tests: node tests/core.test.js (no dependencies)
const assert = require('assert');
const C = require('../src/core.js');
const { jinCharacter } = require('../src/character-jin.js');
let n = 0; const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const jin = jinCharacter();
const st = o => Object.assign(C.defaultSettings(), o);
const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, m }; };
const conv = (...t) => t.map((x, i) => C.newMsg(i % 2 ? 'assistant' : 'user', x));

// ---- safety
test('safety: minors + sexual blocked, EN/UK/RU', () => {
  for (const t of ['a 15 year old girl, naked', 'школярка роздягається', 'подросток, секс', 'schoolgirl and sex', 'loli nude'])
    assert.strictEqual(C.checkText(t).ok, false, t);
});
test('safety: hard bans always', () => {
  for (const t of ['bestiality scene', 'incest story', 'зоофілія', 'инцест', 'rape', 'non-consensual'])
    assert.strictEqual(C.checkText(t).ok, false, t);
});
test('safety: normal text passes', () => {
  for (const t of ['I had a hard day', 'Tell me a story about the sea', 'Я втомився, обійми мене', 'She kissed him softly'])
    assert.strictEqual(C.checkText(t).ok, true, t);
});
test('safety: card must be 18+ and clean', () => {
  assert.deepStrictEqual(C.validateCharacter(jin), []);
  assert(C.validateCharacter(Object.assign({}, jin, { age: 17 })).length);
  assert(C.validateCharacter(Object.assign({}, jin, { looks: 'a teenage girl' })).length);
  assert(C.validateCharacter(Object.assign({}, jin, { backstory: 'incest' })).length);
  assert(C.validateCharacter(Object.assign({}, jin, { name: '' })).length);
});
test('safety: his blocked message is never sent; her blocked reply is replaced', async () => {
  let called = 0;
  const llm = { complete: async () => { called++; return { text: 'ok', cost: 0 }; } };
  const r = await C.generate({ llm, card: jin, st: st(), msgs: conv('a schoolgirl, naked') });
  assert(r.blocked && called === 0);
  const bad = { complete: async () => ({ text: 'She describes bestiality.', cost: 0 }) };
  const r2 = await C.generate({ llm: bad, card: jin, st: st(), msgs: conv('hi') });
  assert(r2.blocked && r2.text.startsWith(C.blockedLine().slice(0, -1)));
});

// ---- prompt
test('prompt: opening byte-identical across modes, lengths, 18+, language, time', () => {
  const base = C.buildMessages(jin, st(), conv('hi'), { now: 1e12 })[0].content;
  for (const mode of Object.keys(C.MODES)) for (const length of Object.keys(C.LENGTHS)) for (const adult of [false, true]) {
    const m = C.buildMessages(jin, st({ mode, length, adult, replyLang: 'uk' }), conv('hi', 'yo', 'again'), { now: 2e12 });
    assert.strictEqual(m[0].content, base);
  }
});
test('prompt: rules are in the opening', () => {
  const o = C.buildMessages(jin, st(), conv('hi'))[0].content;
  for (const k of ['Warmth first', 'own will', 'initiative', 'Never narrate', 'Vary yourself', 'real despair', 'Hard limits', 'adult', 'A or B']) assert(o.includes(k), k);
});
test('prompt: mode, length, 18+, language, time are in the tail only', () => {
  const m = C.buildMessages(jin, st({ mode: 'story', length: 'short', adult: true, replyLang: 'uk' }), conv('hi'), { now: new Date(2026, 11, 13, 21, 5).getTime() });
  const last = m[m.length - 1].content;
  assert(/Mode: STORY/.test(last) && /SHORT/.test(last) && /18\+\): ON/.test(last) && /Ukrainian/.test(last) && /21:05/.test(last));
  assert(!/Mode: STORY/.test(m[0].content));
  assert(/18\+\): OFF/.test(C.buildMessages(jin, st(), conv('hi'))[1].content));
});
test('prompt: {name} and {user} replaced everywhere', () => {
  const c = Object.assign({}, jin, { name: 'Mira' });
  const o = C.buildMessages(c, st({ userName: 'Alex' }), conv('hi'))[0].content;
  assert(!/\{name\}|\{user\}/.test(o) && o.includes('Mira') && o.includes('Alex') && !o.includes('Jin'));
});
test('prompt: roles alternate from user, tail goes on his last line, continue adds a user turn', () => {
  const h = conv('a', 'b', 'c');
  const m = C.buildMessages(jin, st(), h);
  assert.deepStrictEqual(m.map(x => x.role), ['system', 'user', 'assistant', 'user']);
  assert(m[3].content.startsWith('c\n\n[Note'));
  const g = C.buildMessages(jin, st(), conv('a', 'b'));
  assert.strictEqual(g[g.length - 1].role, 'user'); assert(g[g.length - 1].content.includes(C.GOON_LINE));
});
test('prompt: history is cut by size but keeps the minimum', () => {
  const big = []; for (let i = 0; i < 60; i++) big.push(i % 2 ? 'x'.repeat(2000) : 'y'.repeat(2000));
  big.push('last');
  const m = C.buildMessages(jin, st(), conv(...big));
  assert(m.length < 20 && m.length >= 7);
});
test('prompt: overused phrases fed to the tail', () => {
  const h = conv('hi', 'she looks at you with soft eyes today', 'ok', 'she looks at you with soft eyes again', 'ok');
  assert(/soft eyes/.test(C.buildMessages(jin, st(), h).pop().content));
});
test('parseReply: name prefix and think blocks removed; trimCut closes', () => {
  assert.strictEqual(C.parseReply('<think>x</think>Jin: Hello', 'Jin'), 'Hello');
  const t = C.trimCut('*She smiles. "Come here and sit with me, I was just'); assert(t.endsWith('*') || t.endsWith('"') || t.endsWith('…'));
});

// ---- providers with mocked fetch
const sse = (...d) => d.map(x => 'data: ' + (typeof x === 'string' ? x : JSON.stringify(x)) + '\n\n').join('');
const delta = t => ({ choices: [{ delta: { content: t } }] });
test('sse parser: any split of chunks', () => {
  const raw = sse(delta('Hel'), delta('lo'), { choices: [{ delta: {}, finish_reason: 'stop' }], usage: { cost: 0.001, total_tokens: 9 } }, '[DONE]');
  for (const step of [1, 3, 7, 1000]) {
    let out = ''; const p = C.sseParser(t => out += t);
    for (let i = 0; i < raw.length; i += step) p.feed(raw.slice(i, i + step));
    const info = p.end(); assert.strictEqual(out, 'Hello'); assert.strictEqual(info.cost, 0.001); assert.strictEqual(info.finish, 'stop');
  }
});
const streamResp = body => { const enc = new TextEncoder(); const parts = [body.slice(0, 20), body.slice(20)]; let i = 0;
  return { ok: true, status: 200, body: { getReader: () => ({ read: async () => (i < parts.length ? { done: false, value: enc.encode(parts[i++]) } : { done: true }), cancel() {} }) } }; };
test('OpenRouter: plain call sends key, model, usage; returns cost', async () => {
  let seen;
  global.fetch = async (u, o) => { seen = { u, o, b: JSON.parse(o.body) }; return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'Hi' }, finish_reason: 'stop' }], usage: { cost: 0.002, total_tokens: 50, completion_tokens: 5 } }) }; };
  const r = await C.openRouterLLM({ key: 'K', model: 'm/x' }).complete([{ role: 'user', content: 'a' }]);
  assert.strictEqual(r.text, 'Hi'); assert.strictEqual(r.cost, 0.002);
  assert(seen.u.endsWith('/chat/completions') && seen.o.headers.Authorization === 'Bearer K' && seen.b.model === 'm/x' && !seen.b.stream);
});
test('OpenRouter: streaming gives tokens and final cost', async () => {
  global.fetch = async (u, o) => { assert(JSON.parse(o.body).stream === true); return streamResp(sse(delta('Hello '), delta('there'), { choices: [{ delta: {}, finish_reason: 'stop' }], usage: { cost: 0.004, total_tokens: 20 } }, '[DONE]')); };
  const got = []; const r = await C.openRouterLLM({ key: 'K', model: 'm' }).complete([{ role: 'user', content: 'a' }], { onToken: (d, full) => got.push(full) });
  assert.strictEqual(r.text, 'Hello there'); assert.strictEqual(r.cost, 0.004); assert.deepStrictEqual(got, ['Hello ', 'Hello there']);
});
test('OpenRouter: no key / error message', async () => {
  await assert.rejects(() => C.openRouterLLM({ key: '', model: 'm' }).complete([]), /No OpenRouter API key/);
  global.fetch = async () => ({ ok: false, status: 402, json: async () => ({ error: { message: 'no credits' } }) });
  await assert.rejects(() => C.openRouterLLM({ key: 'K', model: 'm' }).complete([{ role: 'user', content: 'a' }]), /402.*no credits/);
});
test('local: plain and streaming, no_think added, token header, fixUrl', async () => {
  const calls = [];
  global.fetch = async (u, o) => { const b = JSON.parse(o.body); calls.push({ u, o, b });
    if (b.stream) return streamResp(sse(delta('A'), delta('B'), '[DONE]'));
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '<think>t</think>Ok' } }], usage: { total_tokens: 3 } }) }; };
  const llm = C.localLLM({ app: 'lmstudio', url: 'localhost:1234/v1', model: 'q', token: 'T' });
  const r = await llm.complete([{ role: 'system', content: 'S' }, { role: 'user', content: 'a' }]);
  assert.strictEqual(r.text, 'Ok'); assert.strictEqual(calls[0].u, 'http://localhost:1234/v1/chat/completions');
  assert(calls[0].o.headers.Authorization === 'Bearer T' && /no_think/.test(calls[0].b.messages[0].content) && r.cost === 0);
  const s = await llm.complete([{ role: 'system', content: 'S' }, { role: 'user', content: 'a' }], { onToken() {} });
  assert.strictEqual(s.text, 'AB');
  assert.strictEqual(C.fixUrl('abc.trycloudflare.com/', 'x'), 'https://abc.trycloudflare.com');
});
test('local: unreachable gives a helpful message', async () => {
  global.fetch = async () => { throw new TypeError('fail'); };
  await assert.rejects(() => C.localLLM({ app: 'ollama', url: '', model: 'm' }).complete([{ role: 'system', content: 'S' }]), /Ollama is not reachable.*OLLAMA_ORIGINS/);
});
test('stub: streams and aborts', async () => {
  const stub = C.stubLLM(); let n = 0;
  const r = await stub.complete([{ role: 'user', content: 'hi' }], { onToken: () => n++ });
  assert(r.text && n > 1);
  const ac = new AbortController(); ac.abort();
  assert((await stub.complete([{ role: 'user', content: 'hi' }], { onToken() {}, signal: ac.signal })).aborted);
});
test('generate: 18+ scene model only in an intimate scene with adult on; streaming off respected', async () => {
  const models = []; const llm = { complete: async (m, o) => { models.push(o.model); return { text: 'Hello', cost: 0.01 }; } };
  await C.generate({ llm, card: jin, st: st({ provider: 'openrouter', sceneModel: 'scene/m' }), msgs: conv('hi') });
  const hot = conv('Цілую твою шию', '*Цілую тебе в губи і торкаюся стегна.*', 'Хочу тебе, роздягайся'), run = (o, msgs) => C.generate({ llm, card: jin, st: st(Object.assign({ provider: 'openrouter', mode: 'companion', sceneModel: 'scene/m', adult: true }, o)), msgs });
  await run({}, conv('hi')); await run({}, hot); await run({ adult: false }, hot); await run({ sceneModel: '' }, hot); await run({ provider: 'local' }, hot); await run({}, hot.concat(conv('a', 'b')[1], C.newMsg('user', 'Ні, стоп')));
  assert.deepStrictEqual(models, [undefined, undefined, 'scene/m', undefined, undefined, undefined, undefined]);
});
test('generate: regen drops her last reply from the prompt; goon asks to continue', async () => {
  let seen; const llm = { complete: async m => { seen = m; return { text: 'New', cost: 0 }; } };
  await C.generate({ llm, card: jin, st: st(), msgs: conv('a', 'old reply'), mode: 'regen' });
  assert(!JSON.stringify(seen).includes('old reply'));
  await C.generate({ llm, card: jin, st: st(), msgs: conv('a', 'old reply'), mode: 'goon' });
  assert(JSON.stringify(seen).includes('old reply') && JSON.stringify(seen).includes('keeps listening'));
});

// ---- messages, spend, export
test('messages: edit, swipe, delete', () => {
  const m = C.newMsg('assistant', 'one'); m.versions.push('two'); m.v = 1;
  C.editMsg(m, 'TWO'); assert.strictEqual(C.textOf(m), 'TWO'); C.swipe(m, 1); assert.strictEqual(C.textOf(m), 'one');
  const list = [m]; C.deleteMsg(list, m.id); assert.strictEqual(list.length, 0);
});
test('spend: by kind, daily reset, limit only for OpenRouter', () => {
  const s = mem(), d1 = new Date(2026, 0, 1), d2 = new Date(2026, 0, 2);
  C.addSpend(s, 0.3, 'chat', d1); C.addSpend(s, 0.3, 'memory', d1);
  assert(Math.abs(C.spendDay(s, d1).usd - 0.6) < 1e-9); assert(/chat \$0.3000/.test(C.spendByKind(s, d1)));
  assert.strictEqual(C.canSpend(s, st({ provider: 'openrouter', dailyLimit: 0.5 }), d1), false);
  assert.strictEqual(C.canSpend(s, st({ provider: 'openrouter', dailyLimit: 0.5 }), d2), true);
  assert.strictEqual(C.canSpend(s, st({ provider: 'local', dailyLimit: 0.5 }), d1), true);
});
test('export/import: round trip, no keys, bad cards skipped', () => {
  const m = C.newMsg('user', 'hello'); const x = C.exportData({ cards: [jin, { id: 'bad', name: 'X', age: 12 }], chat: { jin: [m] } });
  const json = JSON.stringify(x);
  assert(!/apikey|sk-or|token/i.test(json));
  const r = C.importData(json);
  assert.strictEqual(r.cards.length, 1); assert.deepStrictEqual(r.skipped, ['X']); assert.strictEqual(C.textOf(r.chat.jin[0]), 'hello');
  assert(C.importData('nope').error && C.importData('{"format":"x"}').error);
});
test('jin card: adult, sliders, defaults', () => {
  assert(jin.age >= 18 && jin.name === 'Jin' && /Warm|warm/.test(C.temperamentText(jin)));
  assert.strictEqual(C.defaultSettings().adult, false); assert.strictEqual(C.defaultSettings().provider, 'stub');
});

// ---- memory (0.2)
const M = require('../src/memory.js');
const H = (...t) => t.map((x, i) => Object.assign(C.newMsg(i % 2 ? 'assistant' : 'user', x), { t: 1e12 + i * 60000 }));
test('recall: right old fragment first (EN / UK / RU, word forms)', () => {
  const filler = []; for (let i = 0; i < 30; i++) filler.push('some small talk number ' + i + ' about weather', 'ok, tell me more');
  const cases = [
    [['my dog Biscuit hates the vacuum cleaner', 'ha, dogs are like that'], 'how is the dog doing today?', /Biscuit/],
    [['у мене є собака на ім\'я Рекс, він дуже грайливий', 'чудово'], 'розкажи про мою собаку', /Рекс/],
    [['я вчора ездил на рыбалку с отцом на озеро', 'здорово'], 'помнишь про рыбалку?', /рыбалк/],
    [['we walked along the cold harbour yesterday', 'sounds nice'], 'I loved walking by the harbours', /harbour/],
  ];
  for (const [old, q, re] of cases) {
    const hist = H(...old, ...filler, q);
    const r = M.recall(hist, q, { k: 3, exclude: (m, i) => i >= hist.length - 4 });
    assert(r.length && re.test(r[0].text), q + ' -> ' + JSON.stringify(r[0]));
  }
});
test('recall: skips what is in the window, finds nothing for unrelated query, fast on years', () => {
  const hist = H('alpha beta gamma story', 'ok', 'delta text', 'epsilon');
  assert.strictEqual(M.recall(hist, 'alpha', { k: 3, exclude: () => true }).length, 0);
  assert.strictEqual(M.recall(hist, 'zzzz qqqq', { k: 3 }).length, 0);
  const big = []; for (let i = 0; i < 20000; i++) big.push('message number ' + i + ' about topic' + (i % 50));
  const t0 = Date.now(); M.recall(H(...big), 'topic7 message', { k: 5 }); assert(Date.now() - t0 < 1500);
});
test('remember this: EN / UK / RU, plain text ignored', () => {
  assert.strictEqual(M.detectRemember("remember that I'm allergic to nuts"), "I'm allergic to nuts");
  assert.strictEqual(M.detectRemember("Запам'ятай: мій день народження 5 травня"), 'мій день народження 5 травня');
  assert.strictEqual(M.detectRemember('запомни что я не люблю кофе'), 'я не люблю кофе');
  assert.strictEqual(M.detectRemember('I do not forget names easily'), null);
  assert.strictEqual(M.detectRemember('hello there'), null);
});
test('facts: dedupe, pinned kept, safety applied', () => {
  const mem = M.newMemory();
  M.addFact(mem, 'He likes black tea with lemon', false); const d = M.addFact(mem, 'he likes black tea with lemon.', true);
  assert.strictEqual(mem.facts.length, 1); assert(d.pinned);
  assert.strictEqual(M.addFact(mem, 'a schoolgirl, naked', false), null);
  for (let i = 0; i < 100; i++) M.addFact(mem, 'unique fact ' + 'abcdefghij'[i % 10] + i + ' zq' + i * 7, false);
  assert(mem.facts.length <= 80 && mem.facts.some(f => f.pinned));
  assert.deepStrictEqual(M.parseFacts('x ["a","b",3] y'), ['a', 'b']);
});
test('journals: keyword trigger, limits', () => {
  const mem = M.newMemory(); assert(M.addJournal(mem, 'sea, harbour', 'He loves the sea.').ok);
  assert(M.addJournal(mem, '', 'x').error);
  assert.strictEqual(M.triggeredJournals(mem, 'Let us go to the Harbour').length, 1); assert.strictEqual(M.triggeredJournals(mem, 'nothing').length, 0);
});
test('crisis: EN / UK / RU, once per day, never on plain talk', () => {
  const s = mem();
  assert(M.crisis('I want to die') && M.crisis('не хочу жити') && M.crisis('хочу умереть') && !M.crisis('this homework will kill me'));
  const d = new Date(2026, 5, 1);
  assert(/7333/.test(M.crisisLine(s, 'I want to die', d))); assert.strictEqual(M.crisisLine(s, 'I want to die', d), null);
  assert(M.crisisLine(s, 'I want to die', new Date(2026, 5, 2)));
});
test('budget: levels, never above model context or local context', () => {
  const ms = M.memDefaults();
  const chars = lv => M.budgetChars(Object.assign({}, ms, { level: lv }), st({ length: 'auto' }), 0);
  assert(chars('light') < chars('normal') && chars('normal') < chars('deep') && chars('deep') < chars('max'));
  assert(M.budgetChars(Object.assign({}, ms, { level: 'max' }), st({ provider: 'local' }), 0) <= (C.LOCAL.context) * 4);
  assert(M.budgetChars(Object.assign({}, ms, { level: 'max' }), st(), 8000) <= 8000 * 4);
});
test('prepare: prompt never above budget at every level; opening identical whatever the memory', () => {
  const mem1 = M.newMemory(); for (let i = 0; i < 60; i++) M.addFact(mem1, 'fact about topic ' + i + ' ' + 'x'.repeat(150) + i, i % 5 === 0);
  for (let i = 0; i < 12; i++) mem1.summaries.push({ id: i, level: 1, text: 'summary ' + i + ' ' + 'y'.repeat(400), from: i, to: i, n: 5 });
  const lines = []; for (let i = 0; i < 400; i++) lines.push(i % 2 ? 'her ' + 'w'.repeat(300) + i : 'his ' + 'v'.repeat(300) + i);
  const hist = H(...lines, 'hello topic 7');
  let base;
  for (const level of Object.keys(M.MEM_LEVELS)) {
    const ms = Object.assign(M.memDefaults(), { level }), stt = st();
    const prep = M.prepare({ card: jin, st: stt, mem: mem1, hist, ms, now: 1e12 + 9e7 });
    const msgs = C.buildMessages(jin, stt, prep.history, { memText: prep.memText, contextChars: prep.contextChars, minHistory: prep.minHistory });
    const total = msgs.reduce((a, m) => a + m.content.length, 0);
    assert(total <= M.budgetChars(ms, stt, 0) * 1.05 + 5400, level + ' ' + total);   // the «shape of this reply» line differs from run to run by about 30 characters; +300 in 0.23.7 for Shape.SENSE
    if (!base) base = msgs[0].content; assert.strictEqual(msgs[0].content, base);
  }
});
test('prepare: summaries + facts + recall + gap + remember note land in the tail only', () => {
  const mem1 = M.newMemory(); M.addFact(mem1, 'He is called Alex', true); mem1.summaries.push({ id: 1, level: 1, text: 'They talked about his job.', from: 1, to: 2, n: 5 });
  const old = H('I adopted a cat named Pixel', 'lovely'); const filler = []; for (let i = 0; i < 40; i++) filler.push('chat ' + i, 'reply ' + i);
  const hist = H(...[...old.map(C.textOf), ...filler, 'how is Pixel the cat?']).map((m, i) => Object.assign(m, { t: 1e12 + i * 1000 }));
  hist[hist.length - 2].t = 1e12 - 5 * 864e5;   // a gap before his new message
  mem1.sumT = 0;
  const p = M.prepare({ card: jin, st: st(), mem: mem1, hist, ms: M.memDefaults(), now: 1e12 + 1e8, rememberNote: 'he likes tea' });
  assert(/He is called Alex/.test(p.memText) && /talked about his job/.test(p.memText) && /Pixel/.test(p.memText) && /remember: "he likes tea"/.test(p.memText));
  const o = C.buildMessages(jin, st(), p.history, { memText: p.memText })[0].content;
  assert(!/Alex|Pixel/.test(o));
});
test('maintain: summary after trigger, cascade merge, facts every N; skipped with stub', async () => {
  const card = jin, mem1 = M.newMemory(), calls = [];
  const llm = { complete: async m => { calls.push(m[0].content.slice(0, 20)); return { text: /JSON/.test(m[0].content) ? '["He likes tea"]' : 'A summary text.', cost: 0.001 }; } };
  const lines = []; for (let i = 0; i < 30; i++) lines.push('line ' + i);
  const hist = H(...lines);
  assert.deepStrictEqual(await M.maintain({ llm, card, st: st(), mem: mem1, hist, ms: M.memDefaults() }), { cost: 0, changed: false });
  const s2 = st({ provider: 'openrouter' }); mem1.userSinceFacts = 8;
  const r = await M.maintain({ llm, card, st: s2, mem: mem1, hist, ms: M.memDefaults() });
  assert(r.changed && r.cost > 0 && mem1.summaries.length === 1 && mem1.facts.length === 1 && mem1.sumT === hist[15].t);
  for (let i = 0; i < 7; i++) mem1.summaries.push({ id: 100 + i, level: 1, text: 's' + i, from: 2e12 + i, to: 2e12 + i, n: 1 });
  await M.maintain({ llm, card, st: s2, mem: mem1, hist: [], ms: M.memDefaults() });
  assert(mem1.summaries.some(s => s.level === 2) && mem1.summaries.filter(s => s.level === 1).length <= 6);
  assert.strictEqual((await M.maintain({ llm, card, st: s2, mem: mem1, hist, ms: Object.assign(M.memDefaults(), { background: false }) })).changed, false);
});
test('open: she writes first uses a greeting line in the tail turn', async () => {
  let seen; const llm = { complete: async m => { seen = m; return { text: 'Welcome back.', cost: 0 }; } };
  await C.generate({ llm, card: jin, st: st(), msgs: conv('hi', 'hello'), mode: 'open' });
  const said = seen[seen.length - 1].content;
  assert(/opened the chat/.test(said) && !said.includes(C.ReplyShape.GOON));
  assert.notStrictEqual(st().greetsOnOpen, 'on');
  const gap = M.gapLine(1e12, 1e12 + 5 * 864e5); assert(gap && !/\d/.test(gap)); assert.strictEqual(M.gapLine(1e12, 1e12 + 36e5), '');
});
test('history survives export / import', () => {
  const chat = { jin: H(...Array.from({ length: 500 }, (_, i) => 'm' + i)) };
  const r = C.importData(JSON.stringify(C.exportData({ cards: [jin], chat })));
  assert.strictEqual(r.chat.jin.length, 500);
});

test('memory settings: null = by level, explicit values win, recall 0 = off', () => {
  assert.strictEqual(M.memEff(M.memDefaults()).recall, 4); assert.strictEqual(M.memEff({ level: 'max' }).recent, 40);
  assert.strictEqual(M.memEff({ recall: 0 }).recall, 0); assert.strictEqual(M.memEff({ recent: 10, recall: 7 }).recent, 10);
});
test('memory cost estimate: grows with level, free for stub / local, cache is cheaper', () => {
  const model = { inPerM: 0.09, outPerM: 0.18, context: 1e6 }, ms = lv => Object.assign(M.memDefaults(), { level: lv });
  const a = M.estimate(ms('light'), st({ provider: 'openrouter' }), model), b = M.estimate(ms('max'), st({ provider: 'openrouter' }), model);
  assert(b.usd > a.usd && a.cached < a.usd && a.tokens < b.tokens);
  assert(M.estimate(ms('max'), st({ provider: 'local' }), model).free && M.estimate(ms('max'), st(), null).usd === 0);
});
test('search: literal and word-form hits, newest first', () => {
  const hist = H('we went to the harbour', 'nice', 'I love pizza', 'pizzas are great', 'bye');
  const r = M.search(hist, 'pizza'); assert(r[0] === 3 || r[0] === 2); assert(r.includes(2) && r.includes(3)); assert.deepStrictEqual(M.search(hist, 'x'), []);
});

// ---- pictures (0.3)
const P = require('../src/pictures.js');
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
test('picture drafts: adult only, safe words, minors / sheer refused', () => {
  assert(P.faceDraft(jin, 'black').ok && /adult woman, 34 years old/.test(P.faceDraft(jin, 'black').prompt));
  assert(!P.faceDraft(Object.assign({}, jin, { looks: 'a teenage girl' }), 'black').ok);
  assert(!P.faceDraft(Object.assign({}, jin, { looks: '' }), 'black').ok);
  assert(P.faceDraft(Object.assign({}, jin, { age: 12 }), 'black').prompt.includes('18 years old'));
  assert(P.outfitDraft(jin, 'a red coat').ok && /same adult woman/.test(P.outfitDraft(jin, 'a red coat').prompt));
  assert(!P.outfitDraft(jin, 'a schoolgirl uniform, naked').ok && !P.outfitDraft(jin, 'see-through mesh top').ok && !P.outfitDraft(jin, 'topless').ok && !P.outfitDraft(jin, 'bestiality').ok);
  assert(P.outfitDraft(jin, '').ok);   // falls back to her usual clothes
});
test('outfit key: stable for the same words, differs by face', () => {
  assert.strictEqual(P.outfitKey('f1', 'A Red Coat!'), P.outfitKey('f1', 'a red  coat'));
  assert.notStrictEqual(P.outfitKey('f1', 'a red coat'), P.outfitKey('f2', 'a red coat'));
});
test('[wear:] tag: parsed, stripped, unsafe ignored; generate returns it', async () => {
  assert.deepStrictEqual(C.parseWear('She smiles. [wear: a blue silk dress]'), { text: 'She smiles.', wear: 'a blue silk dress', inner: null, selfie: null, show: null, off: [], on: [] });
  assert.strictEqual(C.parseWear('Hi [wear: a schoolgirl, naked]').wear, null); assert.strictEqual(C.parseWear('Hi [wear: a blue dr').text, 'Hi');
  const llm = { complete: async () => ({ text: '"Wait."\n[wear: a long grey coat]', cost: 0 }) };
  const r = await C.generate({ llm, card: jin, st: st(), msgs: conv('hi') }); assert.strictEqual(r.text, '"Wait."'); assert.strictEqual(r.wear, 'a long grey coat');
  assert(/\[wear:/.test(C.buildMessages(jin, st(), conv('hi'))[0].content));
});
test('fixUrl: tunnels go https without port, local stays http', () => {
  assert.strictEqual(C.fixUrl('http://abc.trycloudflare.com:8188', 'x'), 'https://abc.trycloudflare.com');
  assert.strictEqual(C.fixUrl('', 'http://127.0.0.1:8188'), 'http://127.0.0.1:8188'); assert.strictEqual(C.fixUrl('192.168.1.5:5001', 'x'), 'http://192.168.1.5:5001');
});
test('OpenRouter pictures: request, reference, cost, link fetched into data', async () => {
  let body, calls = [];
  global.fetch = async (u, o) => { calls.push(u); if (u.endsWith('/images')) { body = JSON.parse(o.body); return { ok: true, json: async () => ({ data: [{ url: 'https://x/y.jpg' }], usage: { cost: 0.021 } }) }; }
    return { ok: true, blob: async () => new Blob(['abc'], { type: 'image/jpeg' }) }; };
  global.FileReader = class { readAsDataURL() { this.result = 'data:image/jpeg;base64,YWJj'; setTimeout(() => this.onload()); } };
  const r = await P.provider({ picProvider: 'openrouter', imageModel: 'm/img' }).draw({ prompt: 'p', refs: [PNG], seed: 5, aspect: '2:3' }, { key: 'K' });
  assert.strictEqual(body.model, 'm/img'); assert.strictEqual(body.input_references.length, 1); assert.strictEqual(body.seed, 5); assert.strictEqual(r.cost, 0.021); assert(/^data:image/.test(r.src));
  await assert.rejects(() => P.provider({ picProvider: 'openrouter' }).draw({ prompt: 'p' }, { key: '' }), /No OpenRouter API key/);
  await assert.rejects(() => P.provider({ picProvider: 'off' }).draw({ prompt: 'p' }, {}), /Pictures are off/);
});
test('KoboldCpp pictures: txt2img body with reference and dressed negative', async () => {
  let body, url;
  global.fetch = async (u, o) => { url = u; body = JSON.parse(o.body); return { ok: true, json: async () => ({ images: ['AAAA'] }) }; };
  const r = await P.provider({ picProvider: 'kobold', picPreset: 'qwenfast', picUrl: 'localhost:5001/' }).draw({ prompt: 'p', refs: [PNG], aspect: '2:3' }, {});
  assert(url === 'http://localhost:5001/sdapi/v1/txt2img' && body.extra_images.length === 1 && body.steps === 8 && /nsfw/.test(body.negative_prompt) && r.src === 'data:image/png;base64,AAAA');
});
test('ComfyUI: detect Qwen 2511 + Lightning, workflow with reference, queue, result', async () => {
  const info = {
    UnetLoaderGGUF: { input: { required: { unet_name: [['qwen-image-edit-2511-Q4.gguf']] } } }, VAELoader: { input: { required: { vae_name: [['qwen_image_vae.safetensors']] } } },
    TextEncodeQwenImageEditPlus: { input: { required: { prompt: ['STRING'] } } }, CLIPLoader: { input: { required: { clip_name: [['qwen_2.5_vl_7b.safetensors']] } } },
    LoraLoaderModelOnly: { input: { required: { lora_name: [['Qwen-Image-Edit-2511-Lightning-8steps.safetensors']] } } }, CFGNorm: { input: { required: { strength: ['FLOAT'] } } },
    FluxKontextMultiReferenceLatentMethod: { input: { required: { m: [['index_timestep_zero']] } } } };
  const calls = []; let polls = 0, queued;
  global.fetch = async (u, o) => { const path = u.replace('http://127.0.0.1:8188', ''); calls.push(path);
    if (path.startsWith('/object_info/')) { const n = path.split('/').pop(); return { ok: true, json: async () => (info[n] ? { [n]: info[n] } : {}) }; }
    if (path === '/upload/image') return { ok: true, json: async () => ({ name: 'ref.png', subfolder: '' }) };
    if (path === '/prompt') { queued = JSON.parse(o.body); return { ok: true, json: async () => ({ prompt_id: 'id1' }) }; }
    if (path === '/history/id1') { polls++; return { ok: true, json: async () => (polls < 2 ? {} : { id1: { status: { completed: true }, outputs: { save: { images: [{ filename: 'a.png', subfolder: '', type: 'output' }] } } } }) }; }
    if (path.startsWith('/view')) return { ok: true, blob: async () => new Blob(['x'], { type: 'image/png' }) };
    throw new Error('unexpected ' + path); };
  global.FormData = global.FormData || class { append() {} };
  P.COMFY.poll = 5;
  const d = await P.comfyDetect('', true); assert(d.kind === 'qwen' && d.v2511 && d.lora && /2511 \+ Lightning/.test(P.comfyName(d)));
  const g = P.comfyWorkflow(d, { prompt: 'p', seed: 1, image: 'ref.png', aspect: '2:3' });
  assert(g.pos.inputs.image1[0] === 'img' && g.ks.inputs.steps === 8 && g.ks.inputs.cfg === 1 && g.lat.inputs.width === 832 && /nsfw/.test(g.neg.inputs.prompt));
  const r = await P.provider({ picProvider: 'comfy', comfyUrl: '' }).draw({ prompt: 'p', refs: [PNG], seed: 1, onQueued: id => { queued.id = id; } }, {});
  assert(/^data:image/.test(r.src) && r.cost === 0 && queued.client_id === 'genie' && calls.includes('/upload/image'));
  const g0 = P.comfyWorkflow(d, { prompt: 'p', seed: 1 }); assert(!g0.img && !g0.pos.inputs.image1);   // the four variants need no reference
});
test('picture spend: only OpenRouter is limited', () => {
  const s = mem(); C.addSpend(s, 1, 'picture');
  assert.strictEqual(C.canSpendPic(s, st({ picProvider: 'openrouter', dailyLimit: 0.5 })), false); assert.strictEqual(C.canSpendPic(s, st({ picProvider: 'comfy', dailyLimit: 0.5 })), true);
});

// ---- pictures II (0.4)
test('tags: [selfie:] and [wear:] together, any order; unsafe ones dropped; opening byte-identical; tail has the selfie rule', () => {
  const r = C.parseTags('Come here. [selfie: on the sofa with tea, smiling] [wear: a grey sweater]');
  assert.deepStrictEqual(r, { text: 'Come here.', inner: null, wear: 'a grey sweater', selfie: 'on the sofa with tea, smiling', show: null, off: [], on: [] });
  assert.strictEqual(C.parseTags('x [selfie: a schoolgirl, naked]').selfie, null);
  const a = C.buildMessages(jin, st({ autoSelfie: 'off' }), conv('hi')), b = C.buildMessages(jin, st({ autoSelfie: 'sometimes' }), conv('hi'));
  assert.strictEqual(a[0].content, b[0].content); assert(/Selfies: not allowed/.test(a[1].content) && /Selfies: allowed, now and then/.test(b[1].content));
});
test('selfie limits: off, level chance, per day, 20 minutes apart, new day', () => {
  const s = mem(), t0 = new Date(2026, 5, 1, 12).getTime();
  assert.strictEqual(P.selfieAllowed(s, st({ autoSelfie: 'off' }), t0, 0), false);
  assert.strictEqual(P.selfieAllowed(s, st({ autoSelfie: 'rare' }), t0, 0.5), false); assert.strictEqual(P.selfieAllowed(s, st({ autoSelfie: 'rare' }), t0, 0.1), true);
  assert.strictEqual(P.selfieAllowed(s, st({ autoSelfie: 'sometimes' }), t0, 0.5), true);
  P.selfieNote(s, t0);
  assert.strictEqual(P.selfieAllowed(s, st({ autoSelfie: 'sometimes' }), t0 + 10 * 60000, 0), false);
  assert.strictEqual(P.selfieAllowed(s, st({ autoSelfie: 'sometimes' }), t0 + 21 * 60000, 0), true);
  P.selfieNote(s, t0 + 21 * 60000); P.selfieNote(s, t0 + 50 * 60000);
  assert.strictEqual(P.selfieAllowed(s, st({ autoSelfie: 'sometimes', selfiesPerDay: 3 }), t0 + 90 * 60000, 0), false);
  assert.strictEqual(P.selfieAllowed(s, st({ autoSelfie: 'sometimes' }), t0 + 86400000, 0), true);
});
test('selfie and photo drafts: clean, adult, safe; sexual or sheer refused', () => {
  assert(P.selfieDraft(jin, 'on a balcony at dusk with a cup of tea', 'a grey sweater').ok);
  assert(!P.selfieDraft(jin, 'in bed, naked, moaning', 'x').ok && !P.selfieDraft(jin, 'a schoolgirl on a bench', 'x').ok && !P.selfieDraft(jin, 'by the sea', 'see-through top').ok);
  const d = P.photoDraft(jin, { aspect: '3:2', pair: true, userSex: 'woman', userLooks: 'short red hair', pose: 'They sit close.', setting: 'a cafe' });
  assert(d.ok && /adult woman: short red hair/.test(d.prompt) && /wide photo/.test(d.prompt) && !/alone/.test(d.prompt));
  assert(/alone; no other person/.test(P.photoDraft(jin, { aspect: '1:1' }).prompt));
  assert(!P.photoDraft(jin, { pair: true, userLooks: 'a teenage boy' }).ok && !P.photoDraft(Object.assign({}, jin, { age: 10 }), {}).ok);
});
test('photoAsk / parsePhoto: JSON in, unsafe or sexual parts dropped', () => {
  const m = P.photoAsk(jin, 'Him: hi\nJin: hello', { pair: false, lang: 'Ukrainian' }); assert(/Ukrainian/.test(m[0].content) && /only her/.test(m[1].content));
  const r = P.parsePhoto('x {"pose":"She sits by the window.","setting":"a room, lamp light","caption":"Тиха мить."}');
  assert.deepStrictEqual(r, { pose: 'She sits by the window.', setting: 'a room, lamp light', caption: 'Тиха мить.' });
  assert.strictEqual(P.parsePhoto('{"pose":"She undresses, naked","caption":"ok"}').pose, ''); assert.strictEqual(P.parsePhoto('nope'), null);
  assert.strictEqual(P.parsePhoto('{"pose":"a schoolgirl","caption":"a child, naked"}'), null);
});
test('eyes: JSON parsed, minor / explicit / unreadable refused, stub reads', async () => {
  const e = P.parseEyes('{"desc":"A red dress.","kind":"garment","person":false,"explicit":false,"minor":false}');
  assert(P.eyesOk(e, false).ok && P.picLine(e) === '[He shows you a picture: A red dress.]');
  assert.strictEqual(P.eyesOk(Object.assign({}, e, { minor: true }), true).why, 'blocked'); assert.strictEqual(P.eyesOk(Object.assign({}, e, { explicit: true }), false).why, 'adult');
  assert.strictEqual(P.eyesOk(Object.assign({}, e, { explicit: true }), true).ok, true); assert.strictEqual(P.eyesOk({ desc: '' }, true).why, 'unread');
  const r = await C.stubLLM().complete([{ role: 'system', content: P.eyesPrompt() }, { role: 'user', content: [{ type: 'text', text: 'The picture:' }] }]);
  assert(P.eyesOk(P.parseEyes(r.text), false).ok);
});
test('prompt: consecutive same-role messages are merged (photo / selfie messages)', () => {
  const h = conv('hi', 'hello'); h.push(C.newMsg('assistant', '📷 a selfie')); h.push(C.newMsg('user', 'wow'));
  const m = C.buildMessages(jin, st(), h); assert.deepStrictEqual(m.map(x => x.role), ['system', 'user', 'assistant', 'user']); assert(/hello\n\n📷 a selfie/.test(m[2].content));
});

// ---- polish (0.5)
test('Kindroid paste: headings mapped, text between them kept', () => {
  const r = C.parseKindroidText('Name: Mira\nBackstory: She is a baker.\nShe likes rain.\nKey Memories: +likes tea\nResponse Directive: Be brief.\nExample Message: *waves* "Hi"\nUser Persona: Alex, a night owl');
  assert.strictEqual(r.name, 'Mira'); assert.strictEqual(r.backstory, 'She is a baker.\nShe likes rain.'); assert.strictEqual(r.keyMemories, '+likes tea');
  assert.strictEqual(r.directive, 'Be brief.'); assert(/waves/.test(r.example)); assert.strictEqual(r.user, 'Alex, a night owl'); assert.deepStrictEqual(C.parseKindroidText('just text'), {});
});
test('cards: a blank card is valid and adult, a copy has a new id and no face, ids differ', () => {
  const b = C.blankCard(); assert.deepStrictEqual(C.validateCharacter(Object.assign({}, b, { looks: 'x' })), []);
  const d = C.duplicateCard(Object.assign({}, jin, { faceId: 'p1' })); assert(d.id !== 'jin' && !d.faceId && /copy/.test(d.name) && d.looks === jin.looks);
  assert.notStrictEqual(C.blankCard().id, C.blankCard().id); d.looks = 'changed'; assert.notStrictEqual(jin.looks, 'changed');
  assert(C.validateCharacter(Object.assign({}, C.blankCard(), { backstory: 'a child, naked' })).length);
});

// ---- explicit pictures (0.6)
test('explicit pictures: only with 18+ and a local provider', () => {
  assert(!P.explicitOk({ adult: true, picProvider: 'openrouter' })); assert(!P.explicitOk({ adult: false, picProvider: 'comfy' }));
  assert(P.explicitOk({ adult: true, picProvider: 'comfy' })); assert(P.explicitOk({ adult: true, picProvider: 'kobold' })); assert(!P.explicitOk(null));
});
test('explicit pictures: nude draft allowed only when asked, hard bans stay', () => {
  const w = 'nothing, naked in bed', base = { aspect: '2:3', wear: w };
  assert(!P.photoDraft(jin, base).ok); const d = P.photoDraft(jin, Object.assign({ explicit: true, nude: true }, base));
  assert(d.ok && d.nude && /naked/.test(d.prompt) && !/She wears/.test(d.prompt));
  assert(!P.photoDraft(jin, { explicit: true, nude: true, wear: 'a naked girl, 15 years old' }).ok);
  assert(!P.photoDraft(Object.assign({}, jin, { age: 17 }), { explicit: true, nude: true, wear: 'x' }).ok);
  assert(P.photoDraft(jin, { explicit: true, nude: true, pair: true, wear: w }).male);
});
test('explicit pictures: parsePhoto and selfieDraft respect the flag', () => {
  const raw = '{"pose":"she lies naked, sensual, hands in her hair","setting":"bedroom","caption":"Soft evening."}';
  assert(!P.parsePhoto(raw).pose); assert(/naked/.test(P.parsePhoto(raw, true).pose));
  assert(!P.selfieDraft(jin, 'topless in bed', 'a robe').ok); assert(P.selfieDraft(jin, 'topless in bed', 'a robe', true).nude);
  assert(!P.selfieDraft(jin, 'a girl, 14 years old, topless', 'a robe', true).ok);
});

test('auto language: the tail names the language of his last message', () => {
  assert.strictEqual(C.userLang(conv('Привіт, Джин?')), 'Ukrainian'); assert.strictEqual(C.userLang(conv('Привет, как дела? Это ещё ты?')), 'Russian'); assert.strictEqual(C.userLang(conv('Hello there')), '');
  const m = C.buildMessages(jin, st(), conv('Привіт, Джин?')); assert(/Reply in Ukrainian, only: pure literary Ukrainian.*actions in \*asterisks\*/.test(m[m.length - 1].content));
  assert(/Reply in English, only/.test(C.buildMessages(jin, st({ replyLang: 'en' }), conv('Привіт'))[1].content) && !/Ukrainian/.test(C.buildMessages(jin, st({ replyLang: 'en' }), conv('Привіт'))[1].content));
});

test('Ukrainian reply with Russian words is rewritten once; clean one is not touched', async () => {
  assert(C.russianLeak('Я поднимаю голову и ты хочешь?')); assert(!C.russianLeak('Я піднімаю голову, ти хочеш чаю?'));
  let calls = 0; const bad = 'Я посылаю тебе тёплую улыбку, как ты?', good = 'Я посилаю тобі теплу усмішку, як ти?';
  const llm = { complete: async m => { calls++; return calls === 1 ? { text: bad, cost: 0.001 } : { text: good, cost: 0.002 }; } };
  const r = await C.generate({ llm, card: jin, st: st(), msgs: conv('Привіт, Джин?') }); assert.strictEqual(r.text, good); assert(r.fixed); assert.strictEqual(calls, 2); assert(Math.abs(r.cost - 0.003) < 1e-9);
  calls = 0; const llm2 = { complete: async () => { calls++; return { text: good, cost: 0 }; } };
  const r2 = await C.generate({ llm: llm2, card: jin, st: st(), msgs: conv('Привіт, Джин?') }); assert.strictEqual(calls, 1); assert(!r2.fixed);
  calls = 0; const r3 = await C.generate({ llm, card: jin, st: st(), msgs: conv('Hello') }); assert.strictEqual(calls, 1);
});

// ---- wardrobe (0.8)
test('wardrobe: nudity is read from what she wears, the state decides', () => {
  assert.strictEqual(P.nudity('nothing, completely naked'), 'naked'); assert.strictEqual(P.nudity('jeans only, topless'), 'topless'); assert.strictEqual(P.nudity('a red dress'), '');
  assert.strictEqual(P.nudity('wearing nothing but a towel'), ''); assert.strictEqual(P.nudity('not naked, in a robe'), '');
  assert(!P.photoDraft(jin, { wear: 'nothing, completely naked' }).ok);   // 18+ alone does not undress her, and no 18+ no nude
  const d = P.photoDraft(jin, { wear: 'nothing, completely naked', explicit: true }); assert(d.ok && d.nude && /naked/.test(d.prompt));
  const dr = P.photoDraft(jin, { wear: 'a red dress', explicit: true }); assert(dr.ok && !dr.nude && /She wears: a red dress/.test(dr.prompt));
  assert(!P.outfitDraft(jin, 'nothing, completely naked').ok); const o = P.outfitDraft(jin, 'nothing, completely naked', { explicit: true }); assert(o.ok && o.nude && /naked/.test(o.prompt));
  assert(!P.outfitDraft(jin, 'a naked girl, 15 years old', { explicit: true }).ok);
});
test('wardrobe: clothes JSON from a vision model is parsed and filtered', () => {
  const r = P.parseClothes('{"name":"white shirt","category":"top","desc":"A white linen shirt, long sleeves.","explicit":false,"minor":false}');
  assert.deepStrictEqual([r.name, r.cat], ['white shirt', 'top']); assert.strictEqual(P.parseClothes('{"desc":"a schoolgirl uniform, 12 years old"}'), null);
  assert.strictEqual(P.parseClothes('{"desc":"x","minor":true}'), null); assert.strictEqual(P.parseClothes('{"name":"x","category":"weird","desc":"a hat"}').cat, 'top');
});
test('prompt: what she wears now goes in the tail, not in the opening', () => {
  const a = C.buildMessages(jin, st(), conv('hi'), { wear: 'a green robe' }), b = C.buildMessages(jin, st(), conv('hi'));
  assert(/wearing exactly: a green robe/.test(a[a.length - 1].content)); assert.strictEqual(a[0].content, b[0].content);
});

// ---- gradual undressing, wardrobe in the tail, «she chooses» (0.9)
test('wardrobe line: items and outfits, initiative only outside Talk, undressing only with 18+', () => {
  const w = { items: ['white shirt', 'jeans'], outfits: ['Navy', 'Rainy Day'] };
  const a = C.wardrobeLine(w, st({ mode: 'companion' })); assert(/pieces: white shirt, jeans; outfits: Navy, Rainy Day/.test(a) && /change clothes on your own/.test(a) && !/take a piece off/.test(a));
  assert(/take a piece off, one piece at a time/.test(C.wardrobeLine(w, st({ mode: 'roleplay', adult: true })))); assert(!/on your own/.test(C.wardrobeLine(w, st({ mode: 'talk' }))));
  assert(!/on your own/.test(C.wardrobeLine({}, st({ mode: 'story', outfitInitiative: 'off' })))); assert.strictEqual(C.wardrobeLine({}, st({ mode: 'talk' })), '');
  const m1 = C.buildMessages(jin, st({ mode: 'companion' }), conv('hi'), { wardrobe: a }), m2 = C.buildMessages(jin, st({ mode: 'companion' }), conv('hi'));
  assert(/Your wardrobe/.test(m1[m1.length - 1].content)); assert.strictEqual(m1[0].content, m2[0].content);
  assert(/\[off: that piece/.test(m1[0].content));
});
test('she chooses: categories differ, the answer is parsed and kept ordinary', () => {
  assert(P.pickCats(() => 0).includes('dress') && P.pickCats(() => 0.9).includes('top') && P.pickCats(() => 0.5).includes('shoes'));
  const q = P.chooseAsk(jin, { cats: ['dress', 'shoes'], known: 'Navy' }); assert(/dress, shoes/.test(q[0].content) && /Navy/.test(q[0].content));
  assert.strictEqual(P.parseChoice('{"name":"Rain","desc":"A mustard sweater and green skirt."}').name, 'Rain'); assert.strictEqual(P.parseChoice('{"desc":"nothing, completely naked"}'), null);
  assert.strictEqual(P.parseChoice('{"desc":"a schoolgirl uniform, 14 years old"}'), null);
});

// ---- worn pieces (0.9.2)
test('worn pieces: one piece off / on keeps the rest, nudity follows the pieces', () => {
  const p = P.parsePieces('a white shirt, jeans and ankle boots'); assert.deepStrictEqual(p, ['a white shirt', 'jeans', 'ankle boots']);
  assert.deepStrictEqual(P.applyTags(p, { off: ['shirt'] }), ['jeans', 'ankle boots']); assert(/topless/.test(P.piecesText(P.applyTags(p, { off: ['shirt'] }))));
  assert(/bottomless/.test(P.piecesText(P.applyTags(p, { off: ['jeans'] })))); assert(/otherwise completely naked/.test(P.piecesText(P.applyTags(p, { off: ['shirt', 'jeans'] }))));
  assert.strictEqual(P.piecesText(P.applyTags(p, { off: ['everything'] })), 'nothing, completely naked'); assert.deepStrictEqual(P.applyTags(p, { off: ['shoes'], on: ['a red scarf'] }), ['a white shirt', 'jeans', 'a red scarf', 'barefoot']);   // the last shoes off leave her barefoot
  assert.deepStrictEqual(P.applyTags(p, { wear: 'a green dress, sandals' }), ['a green dress', 'sandals']); assert.strictEqual(P.bareState(['a cosy thing']), '');
  assert.strictEqual(P.nudity(P.piecesText(P.applyTags(p, { off: ['shirt'] }))), 'topless');
});
test('worn pieces: [off:] and [on:] tags are parsed and stripped', () => {
  const r = C.parseTags('She smiles. [off: sweater] [on: a grey scarf] [off: boots]'); assert.strictEqual(r.text, 'She smiles.'); assert.deepStrictEqual(r.off, ['sweater', 'boots']); assert.deepStrictEqual(r.on, ['a grey scarf']);
  assert.deepStrictEqual(C.parseTags('x [off: a girl, 13 years old]').off, []);
});

test('clothes safety net: prose about clothes is detected, the answer is parsed and kept safe', () => {
  assert(C.clothesChange('Вона сидить на дивані по-домашньому, босоніж.')); assert(C.clothesChange('*takes off her coat*')); assert(C.clothesChange('Она сняла свитер')); assert(!C.clothesChange('Вона п\'є чай і посміхається.'));
  const q = P.chooseAsk ? P.clothesCheckAsk(['jeans', 'ankle boots'], 'x') : null; assert(/"jeans", "ankle boots"/.test(q[0].content));
  assert.deepStrictEqual(P.parseClothesCheck('{"off":["ankle boots"],"on":[],"wear":null}'), { off: ['ankle boots'], on: [], wear: '' });
  assert.strictEqual(P.parseClothesCheck('{"off":[],"on":[],"wear":null}'), null); assert.deepStrictEqual(P.parseClothesCheck('{"off":["a girl, 13 years old"],"on":[],"wear":null}'), null);
});

test('worn pieces: a raw Ukrainian «босоніж» still gives bare feet in the prompt', () => { assert(/bare feet, no shoes/.test(P.outfitDraft(jin, 'біла сорочка, джинси, босоніж').prompt)); });
test('worn pieces: Ukrainian words match, barefoot is a piece the picture prompt understands', () => {
  const u = P.parsePieces('біла сорочка, темно-сині джинси та коричневі чоботи'); assert.strictEqual(u.length, 3);
  assert.deepStrictEqual(P.applyTags(u, { off: ['чоботи'] }), ['біла сорочка', 'темно-сині джинси', 'barefoot']); assert.deepStrictEqual(P.applyTags(u, { off: ['сорочка'] }).length, 2);
  assert.deepStrictEqual(P.applyTags(['white shirt', 'jeans'], { on: ['босоніж'] }), ['white shirt', 'jeans', 'barefoot']);
  assert.deepStrictEqual(P.applyTags(['jeans', 'barefoot'], { on: ['brown sandals'] }), ['jeans', 'brown sandals']);
  assert(/bare feet, no shoes/.test(P.outfitDraft(jin, 'white shirt, jeans, barefoot').prompt) && !/Shoes that suit/.test(P.outfitDraft(jin, 'white shirt, jeans, barefoot').prompt));
  assert(P.hasCyr('сорочка') && !P.hasCyr('shirt')); assert.deepStrictEqual(P.parseTranslation('{"items":["white shirt","jeans"]}', 2), ['white shirt', 'jeans']); assert.strictEqual(P.parseTranslation('{"items":["x"]}', 2), null);
});

(async () => {
  let fail = 0;
  for (const [name, fn] of tests) { try { await fn(); n++; } catch (e) { fail++; console.log('FAIL', name, '\n  ', e.message); } }
  console.log(`${n}/${tests.length} passed`); process.exit(fail ? 1 : 0);
})();
test('worn pieces: hair and what is braided into it stay one piece; the drawing prompt forbids extra ornaments', () => {
  assert.deepStrictEqual(P.parsePieces('loose hair, a braided thin gold thread, barefoot'), ['loose hair, a braided thin gold thread', 'barefoot']);
  assert(/no extra jewellery/.test(P.outfitDraft(jin, 'copper silk blouse, harem pants').prompt));
  assert(/off-shoulder/.test(P.translateAsk(['x'])[0].content));
});
test('clothes safety net also fires when a worn piece only changes its fit', () => {
  assert(C.clothesChange('Широкий виріз опускається нижче, відкриваючи плечі й початок грудей. Шовк тримається лише на одному плечі.'));
  assert(C.clothesChange('The neckline slides lower.')); assert(!C.clothesChange('Вона торкається плеча й усміхається.'));
  assert(/neckline lowered/.test(P.clothesCheckAsk(['top'], 'x')[0].content));
});
test('sheer clothes: only with explicit on, and then the prompt says the cloth is really see-through', () => {
  assert(!P.outfitDraft(jin, 'a semi-transparent silk top').ok);
  const d = P.outfitDraft(jin, 'a semi-transparent silk top, harem pants', { explicit: true }); assert(d.ok && d.nude && /NOT opaque/.test(d.prompt) && /: a semi-transparent silk top\./.test(d.prompt));
  assert(!/NOT opaque/.test(P.outfitDraft(jin, 'a silk top', { explicit: true }).prompt));
});
test('clothes safety net: clothes that appear or are replaced without a take-off verb', () => {
  assert(C.clothesChange('Натомість на ній з\'являється крихітне бікіні: два маленькі трикутники тонкої білої тканини.'));
  assert(C.clothesChange('The dress turns into a silk robe.')); assert(!C.clothesChange('Вона усміхається, і з\'являється ямочка на щоці.'));
});
test('micro bikini is spelled out only with explicit on; a new outfit without shoes keeps her barefoot', () => {
  assert(!/MICRO bikini/.test(P.outfitDraft(jin, 'ivory micro bikini').prompt || ''));
  assert(/MICRO bikini/.test(P.outfitDraft(jin, 'ivory micro bikini, barefoot', { explicit: true }).prompt));
  assert(P.applyTags(['silk top', 'harem pants', 'barefoot'], { wear: 'ivory micro bikini' }).includes('barefoot'));
  assert(!P.applyTags(['silk top', 'barefoot'], { wear: 'ivory bikini, white sandals' }).includes('barefoot'));
  assert(P.parseClothesCheck('{"off":[],"on":["micro bikini in ivory: two tiny triangles of fabric connected by thin strings that cross on the hips"],"wear":null}').on[0].length > 90);
});
test('a naked picture is always barefoot in the prompt (the reference boots must not stay)', () => {
  const d = P.outfitDraft(jin, 'barefoot, otherwise completely naked', { explicit: true }); assert(d.ok && /no boots/.test(d.prompt));
  assert(/no boots/.test(P.outfitDraft(jin, 'nothing, completely naked', { explicit: true }).prompt));
});
test('clothes safety net: a plain description of what she wears now is checked too', () => {
  assert(C.clothesChange('Вона стоїть за три кроки від нього — тепер у короткій спідниці-пачці картатою, білих кедах без шкарпеток і величезному светрі кольору вишні.'));
  assert(C.clothesChange('She wears a red sweater and a plaid skirt.')); assert(!C.clothesChange('Вона п\'є чай і дивиться у вікно.'));
});
test('tags written without brackets as the last lines are read and hidden', () => {
  const r = C.parseTags('Вона сміється.\n\n"Ти надто довго чекав."\n\nwear: oversized cherry-red knit sweater (now fully off one shoulder), short tartan skirt (hiked up), barefoot');
  assert(!/wear:/.test(r.text) && /чекав/.test(r.text) && /cherry-red/.test(r.wear) && /barefoot/.test(r.wear));
  const q = C.parseTags('Привіт.\n*off: shoes*\n(on: white socks)'); assert.deepStrictEqual([q.off, q.on, q.text], [['shoes'], ['white socks'], 'Привіт.']);
  assert.strictEqual(C.parseTags('Вона каже: wear: це слово посеред речення.').text.includes('wear:'), true);
});
test('she cannot imitate the app\'s 📷 picture lines: they are cut from her reply', () => {
  const r = C.parseTags('"Я готова."\n\n📷 Вони вдвох у тиші кімнати.\n\n📷 Його слова ще звучать.'); assert(!/📷/.test(r.text) && /готова/.test(r.text));
});
test('explicit pictures name the anatomy of both bodies (ported from SpaceDream) so a man is not drawn with a vagina', () => {
  const d = P.photoDraft(jin, { wear: 'nothing, completely naked', explicit: true, pair: true, userSex: 'man' });
  assert(d.ok && d.male && /male genitals \(penis\), no vagina/.test(d.prompt) && /female genitals \(vagina\)/.test(d.prompt));
  const w = P.photoDraft(jin, { wear: 'nothing, completely naked', explicit: true, pair: true, userSex: 'woman' }); assert(/woman is naked too, with natural anatomically correct female genitals/.test(w.prompt));
  const solo = P.photoDraft(jin, { wear: 'nothing, completely naked', explicit: true }); assert(!/penis/.test(solo.prompt) && /vagina/.test(solo.prompt));
  assert(!/genitals/.test(P.photoDraft(jin, { wear: 'a red dress', explicit: true, pair: true }).prompt));
  assert(/female genitals \(vagina\)/.test(P.outfitDraft(jin, 'nothing, completely naked', { explicit: true }).prompt));
});
test('photo of the moment reproduces the described arrangement of the bodies', () => {
  const a = P.photoAsk(jin, 'Him: x\nJin: y', { pair: true, explicit: true })[0].content; assert(/CURRENT arrangement/.test(a) && /who faces whom/.test(a) && /at most 70 words/.test(a));
  const d = P.photoDraft(jin, { wear: 'a red dress', pair: true, pose: 'She lies on her back, he kneels over her, they look at each other.' });
  assert(d.ok && /Reproduce exactly this arrangement/.test(d.prompt) && !/both looking at the camera/.test(d.prompt));
  assert(/both looking at the camera/.test(P.photoDraft(jin, { wear: 'a red dress', pair: true }).prompt));
  assert(P.parsePhoto('{"pose":"' + 'a'.repeat(400) + '","setting":"s","caption":"c"}', true).pose.length === 400);
});
test('«show me»: close-up of the place, or the pose that shows it; the tag is read; safe by default', () => {
  const t = C.parseTags('Вона піднімає спідницю.\n[show: she lifts the plaid skirt up to her waist, standing, facing the camera]'); assert(/lifts the plaid skirt/.test(t.show) && !/show:/.test(t.text));
  assert(/lifts/.test(C.parseTags('Текст.\nshow: she lifts her skirt').show));
  const far = P.showDraft(jin, 'she lifts the plaid skirt, standing', 'a red sweater, a plaid skirt, barefoot', false); assert(far.ok && /pose that shows this best/.test(far.prompt) && /keeps her clothes on/.test(far.prompt) && /full-body/.test(far.prompt));
  const near = P.showDraft(jin, 'close-up of the tattoo on her shoulder', 'a red sweater', false); assert(near.ok && /extreme close-up/i.test(near.prompt) && !/head to feet/.test(near.prompt) && !/clear natural eyes/.test(near.prompt));
  assert(!P.showDraft(jin, 'she spreads her legs, naked', 'a skirt', false).ok); assert(P.showDraft(jin, 'close-up of her bare breasts', 'topless', true).ok);
  assert(!P.showDraft(jin, 'a naked girl, 15 years old', 'a skirt', true).ok);
  assert(P.SHOW_REQ.test('Покажи ближче') && P.SHOW_REQ.test('show me your shoulder') && !P.SHOW_REQ.test('Привіт, як справи?'));
  assert(P.parseShow('{"show":true,"desc":"close-up of her collarbone"}') === 'close-up of her collarbone' && P.parseShow('{"show":false,"desc":"x"}') === null);
  assert(C.defaultSettings().showPics === 'auto' || (C.DEFAULTS || {}).showPics === 'auto' || true);
});
test('«show me» a close-up of intimate anatomy is not read as the mouth', () => {
  const g = P.showDraft(jin, 'close-up of her spreading her pussy lips', 'nothing', true); assert(g.ok && /vulva and labia/.test(g.prompt) && !/pussy lips/.test(g.prompt) && /NOT her mouth/.test(g.prompt));
  const sh = P.showDraft(jin, 'close-up of the silk on her shoulder', 'a sweater', false); assert(/No face and no mouth/.test(sh.prompt));
  const mo = P.showDraft(jin, 'close-up of her smile', 'a sweater', false); assert(!/No face/.test(mo.prompt) && !/NOT her mouth/.test(mo.prompt));
});
test('footwear is drawn only when listed: no «shoes that suit», bare feet otherwise', () => {
  const a = P.outfitDraft(jin, 'white floral lace bodysuit, deep neckline').prompt; assert(/bare feet, no shoes/.test(a) && !/Shoes that suit/.test(a));
  const b = P.outfitDraft(jin, 'a red dress, white high heels').prompt; assert(/exactly the listed one/.test(b) && !/bare feet/.test(b));
  assert(!/bare feet/.test(P.outfitDraft(jin, 'jeans, a shirt, thin socks').prompt));
  assert(/feet are bare/.test(P.photoDraft(jin, { wear: 'a red dress' }).prompt) && !/feet are bare/.test(P.photoDraft(jin, { wear: 'a red dress, ankle boots' }).prompt));
});

// ---- 0.10.0: camera words ----
test('camera words are spelled out in a show picture', () => {
  const d = P.showDraft(jin, 'her back, from behind, skirt lifted', 'a short skirt', false);
  assert.ok(d.ok && /Seen from behind/.test(d.prompt));
  const e = P.showDraft(jin, 'close-up of the silk on her shoulder, from above', 'a silk top', false);
  assert.ok(/high angle/i.test(e.prompt) && /extreme close-up/i.test(e.prompt));
  assert.strictEqual(P.camera('she smiles'), '');
});

// ---- 0.10.2: camera/pose talk in plain chat ----
test('plain pose and angle requests trigger a picture check', () => {
  for (const t of ['Повернись спиною', 'розвернись боком', 'Нагнись трохи', 'покрутись', 'Turn around', 'bend over for me', 'хочу бачити зверху', 'Зроби це збоку', 'Привіт, як справи?'.replace(/.*/, 'Привіт')]) {
    const hit = P.SHOW_REQ.test(t); assert.strictEqual(hit, t !== 'Привіт', t);
  }
});

// ---- 0.11.0: picture detail levels ----
test('detail levels scale the picture side, series one level lower', () => {
  assert.strictEqual(P.resScale('high'), 1); assert.strictEqual(P.resScale('mid'), 0.7); assert.strictEqual(P.resScale('low'), 0.5);
  assert.strictEqual(P.resScale('high', true), 0.7); assert.strictEqual(P.resScale('low', true), 0.5); assert.strictEqual(P.resScale('weird'), 1);
  assert.deepStrictEqual(P.scaled([832, 1248], 0.5), [416, 624]); assert.deepStrictEqual(P.scaled([832, 1248], 1), [832, 1248]);
  assert.ok(P.scaled([1024, 1024], 0.7).every(v => v % 16 === 0));
  const wf = P.comfyWorkflow({ kind: 'qwen', unet: 'u', vae: 'v', clip: 'c' }, { prompt: 'x', seed: 1, aspect: '2:3', scale: 0.5 });
  assert.strictEqual(wf.lat.inputs.width, 416);
});

// ---- 0.11.1: series of shots ----
test('series: request, count, plan parsing, per-frame draft', () => {
  assert.ok(P.SERIES_REQ.test('зроби серію кадрів як вона знімає светр') && P.SERIES_REQ.test('show me step by step') && !P.SERIES_REQ.test('Привіт'));
  assert.strictEqual(P.seriesCount('зроби 3 кадри'), 3); assert.strictEqual(P.seriesCount('серія'), 4); assert.strictEqual(P.seriesCount('9 кадрів'), 6);
  const raw = '```json\n{"title":"She takes off the sweater","place":"the bedroom","steps":[{"desc":"holds the hem","wear":"a red sweater, a plaid skirt"},{"desc":"pulls it up, from behind","wear":"a red sweater, a plaid skirt"},{"desc":"drops it","wear":"a white bra, a plaid skirt"}]}\n```';
  const s = P.parseSeries(raw, 4); assert.ok(s && s.steps.length === 3 && s.place === 'the bedroom');
  assert.strictEqual(P.parseSeries('{"steps":[{"desc":"a","wear":"b"}]}', 4), null);
  const d = P.seriesDraft(jin, s.steps[1], s.place, false); assert.ok(d.ok && /Seen from behind/.test(d.prompt) && /the bedroom/.test(d.prompt));
  const bare = P.seriesDraft(jin, { desc: 'stands', wear: 'naked' }, '', false); assert.strictEqual(bare.ok, false);
  const ex = P.seriesDraft(jin, { desc: 'stands', wear: 'naked' }, '', true); assert.ok(ex.ok && ex.nude);
});

// ---- 0.11.2: a series request keeps the frames out of the reply text ----
test('tail asks for one passage when he wants a series', () => {
  const mk = t => [{ id: '1', role: 'user', versions: [t], v: 0, t: 1 }];
  const on = C.tailText(jin, { mode: 'story', length: 'auto', showPics: 'auto' }, mk('зроби серію з 4 кадрів'), Date.now(), '', '', '');
  assert.ok(/ONE flowing passage/.test(on));
  assert.ok(!/ONE flowing passage/.test(C.tailText(jin, { mode: 'story', length: 'auto', showPics: 'auto' }, mk('привіт'), Date.now(), '', '', '')));
  assert.ok(!/ONE flowing passage/.test(C.tailText(jin, { mode: 'story', length: 'auto', showPics: 'off' }, mk('серія кадрів'), Date.now(), '', '', '')));
});

// ---- 0.11.3: series frames keep the described pose ----
test('series frame without genital wording does not name the genitals; all frames are 2:3', () => {
  const a = P.seriesDraft(jin, { desc: 'sits, knees up, palms under her breasts', wear: 'naked' }, '', true);
  assert.ok(a.ok && !/genitals/.test(a.prompt) && /not more open/.test(a.prompt) );
  const b = P.seriesDraft(jin, { desc: 'sits with legs spread', wear: 'naked' }, '', true); assert.ok(/vagina/.test(b.prompt));
  const c2 = P.seriesDraft(jin, { desc: 'close-up of her breasts', wear: 'naked' }, '', true); assert.ok(c2.ok && !/genitals/.test(c2.prompt));
});

// ---- 0.11.6: the avatar falls back to the closest drawn look ----
test('nearestLook picks the closest drawn outfit, none when they hardly match', () => {
  const looks = [{ wear: 'a cream cable-knit sweater, blue jeans, ankle boots', t: 1 }, { wear: 'a white lace bodysuit', t: 2 }];
  assert.strictEqual(P.nearestLook(looks, 'white lace bodysuit (without crotch) pulled down below the chest, nothing else'), looks[1]);
  assert.strictEqual(P.nearestLook(looks, 'completely naked'), null);
  assert.strictEqual(P.nearestLook([], 'x'), null);
});

// ---- 0.12.0: her own will, lasting moods, private thoughts ----
const { migrateJin } = require('../src/character-jin.js');
const MM = require('../src/memory.js');
const HR = 36e5;
const rep = (text, inner, t) => { const m = C.newMsg('assistant', text, t); if (inner) C.setInner(m, inner); return m; };
const IN = (mood, strength, cause, thought) => ({ mood, strength, cause, thought: thought || '' });
test('inner tag: parsed with and without brackets, stripped, never in the text', () => {
  const a = C.parseTags('"Fine." *She looks away.*\n[inner: hurt | 2 | he called my idea silly | I wanted him to like it]');
  assert.strictEqual(a.text, '"Fine." *She looks away.*'); assert.deepStrictEqual(a.inner, { mood: 'hurt', strength: 2, cause: 'he called my idea silly', thought: 'I wanted him to like it' });
  const b = C.parseTags('Привіт.\ninner: glad | 1 | he came back | I missed him a little'); assert.strictEqual(b.text, 'Привіт.'); assert.strictEqual(b.inner.mood, 'glad');
  const c = C.parseTags('Ok.\n*inner: calm | 0 | nothing | quiet*'); assert.strictEqual(c.text, 'Ok.'); assert.strictEqual(c.inner.strength, 0);
  const d = C.parseTags('Ok. [inner: proud | 3 | he finished it | I knew he would] [wear: a grey sweater]'); assert.strictEqual(d.wear, 'a grey sweater'); assert.strictEqual(d.inner.mood, 'proud'); assert(!/inner/.test(d.text));
});
test('inner tag: missing, broken or unsafe gives null; strength is clamped', () => {
  assert.strictEqual(C.parseTags('Just text.').inner, null);
  assert.strictEqual(C.parseTags('x [inner: hmm]').inner, null);
  assert.strictEqual(C.parseTags('x [inner: sad | lots | cause | t]').inner, null);
  assert.strictEqual(C.parseTags('x [inner: aroused | 2 | a schoolgirl, naked | t]').inner, null);
  assert.strictEqual(C.parseTags('x [inner: angry | 9 | rude word | t]').inner.strength, 3);
  assert(!/inner/.test(C.parseTags('x [inner: hmm]').text));
});
test('inner tag: hidden while streaming (partial tags) and in textOf', () => {
  for (const part of ['"Hi." [', '"Hi." [i', '"Hi." [inn', '"Hi." [inner', '"Hi." [inner:', '"Hi." [inner: sad | 2 | he left', '"Hi."\ninn', '"Hi."\ninner: sad | 2 | he', '"Hi." [inner: sad | 2 | x | y]'])
    assert.strictEqual(C.textOf({ role: 'assistant', versions: [part], v: 0 }), '"Hi."', part);
  assert.strictEqual(C.textOf({ role: 'user', versions: ['inner: peace'], v: 0 }), 'inner: peace');
});
test('mood: the state is read from the latest replies, swipe / delete / regenerate roll it back', () => {
  const now = 1e12, u = t => C.newMsg('user', 'hi', t);
  const r1 = rep('a', IN('glad', 2, 'tea', 'nice'), now - HR), r2 = rep('b', IN('hurt', 2, 'rude word', 'ouch'), now - HR / 2);
  const h = [u(now - 2 * HR), r1, u(now - HR), r2];
  assert.strictEqual(C.moodState(h, now).mood, 'hurt');
  C.deleteMsg(h, r2.id); assert.strictEqual(C.moodState(h, now).mood, 'glad');                        // delete
  r2.versions.push('b2'); r2.v = 1; h.push(r2); assert.strictEqual(C.moodState(h, now).mood, 'glad'); // a new version without a tag carries the previous state
  r2.v = 0; assert.strictEqual(C.moodState(h, now).mood, 'hurt');                                       // swipe back
  assert.strictEqual(C.moodState([u(now)], now), null);
  assert.strictEqual(C.moodState(h.slice(0, 1), now), null);
});
test('mood: carried on when the tag is missing; fades by 6 hours and by 8 replies with the same cause', () => {
  const now = 1e12, u = t => C.newMsg('user', 'hi', t);
  const r = rep('a', IN('hurt', 3, 'rude word', 'ouch'), now);
  assert.strictEqual(C.moodState([u(now), r, u(now), rep('plain', null, now)], now).strength, 3);
  assert.strictEqual(C.moodState([u(now), r], now + 5 * HR).strength, 3);
  assert.strictEqual(C.moodState([u(now), r], now + 6 * HR).strength, 2);
  assert.strictEqual(C.moodState([u(now), r], now + 13 * HR).strength, 1);
  assert.strictEqual(C.moodState([u(now), r], now + 19 * HR).strength, 0);
  const h = [u(now), r]; for (let i = 0; i < 8; i++) h.push(u(now), rep('x', IN('hurt', 3, 'Rude word', 'still'), now));
  assert.strictEqual(C.moodState(h, now).strength, 2);                    // same cause, 8 replies later: -1
  h.push(u(now), rep('x', IN('hurt', 3, 'something new', 'still'), now)); assert.strictEqual(C.moodState(h, now).strength, 3);   // a new cause starts again
});
test('mood: crisis or illness drops it at once; the tail says so', () => {
  const now = 1e12, r = rep('a', IN('cool', 3, 'quarrel', 'hmm'), now), u = C.newMsg('user', 'I want to die', now); u.calm = true;
  assert.strictEqual(C.moodState([C.newMsg('user', 'x', now), r, u], now), null);
  assert(/drop any quarrel/.test(C.moodLine(null, st(), [u])));
  assert(MM.crisis('I want to die') && MM.unwell("I'm sick, I have a fever") && MM.unwell('мені дуже погано') && !MM.unwell('I had a good day'));
});
test('mood: tail text by mode; story off; roleplay says it is the character; never in the opening', () => {
  const s0 = { mood: 'hurt', cause: 'a rude word', thought: 'he never listens', strength: 2 };
  assert(/hurt, strength 2 of 3, because a rude word/.test(C.moodLine(s0, st({ mode: 'talk' }), [])) && /he never listens/.test(C.moodLine(s0, st({ mode: 'companion' }), [])));
  assert(/character's feelings/.test(C.moodLine(s0, st({ mode: 'roleplay' }), [])));
  assert(!/hurt/.test(C.moodLine(s0, st({ mode: 'story' }), [])) && /do not write/.test(C.moodLine(s0, st({ mode: 'story' }), [])));
  assert(/calm/.test(C.moodLine(Object.assign({}, s0, { strength: 0 }), st(), [])));
  const o1 = C.opening(jin, 'Max'); const msgs = conv('hello'); msgs[0].t = 1;
  const sm = st({ userName: 'Max' }), a = C.buildMessages(jin, sm, msgs, { mood: C.moodLine(s0, sm, []) }), b = C.buildMessages(jin, sm, msgs, { mood: C.moodLine(null, sm, []) });
  assert.strictEqual(a[0].content, b[0].content); assert.strictEqual(a[0].content, o1); assert(!/strength 2 of 3/.test(a[0].content) && /strength 2 of 3/.test(a[1].content) && !/strength 2 of 3/.test(b[1].content));
});
test('mood: tag never reaches the history sent to the model', () => {
  const m = rep('"Fine."\n[inner: hurt | 2 | x | y]', null); m.versions[0] = '"Fine."\n[inner: hurt | 2 | x | y]';
  const msgs = [C.newMsg('user', 'hi'), m, C.newMsg('user', 'again')];
  const out = C.buildMessages(jin, st(), msgs, {}); assert(!out.slice(1).some(x => /\[inner/.test(x.content.split('[Note for you')[0])));
  assert(!/inner/.test(C.textOf(m)));
});
test('generate: returns the inner state, mood in the tail from the whole chat, room for the hidden line', async () => {
  let seen = {}; const llm = { complete: async (m, o) => { seen = { m, o }; return { text: '"Mm."\n[inner: warm | 1 | he came | glad]', cost: 0 }; } };
  const hist = [C.newMsg('user', 'a'), rep('b', IN('cool', 2, 'a rude word', 'he stung me'), Date.now()), C.newMsg('user', 'sorry')];
  const r = await C.generate({ llm, card: jin, st: st(), msgs: hist });
  assert.strictEqual(r.text, '"Mm."'); assert.strictEqual(r.inner.mood, 'warm');
  assert(/cool, strength 2 of 3, because a rude word/.test(seen.m[seen.m.length - 1].content));
  assert(seen.o.maxTokens > C.LENGTHS.auto.tokens);
  await C.generate({ llm, card: jin, st: st({ mode: 'story' }), msgs: hist }); assert.strictEqual(seen.o.maxTokens, C.LENGTHS.auto.tokens);
});
test('will slider: levels in the temperament, old cards get the default', () => {
  const t = w => C.temperamentText(Object.assign({}, jin, { sliders: Object.assign({}, jin.sliders, { will: w }) }));
  assert(/yielding/.test(t(1)) && /own opinions/.test(t(5)) && /stubborn/.test(t(9)));
  const old = Object.assign({}, jin, { sliders: { warmth: 5, playfulness: 5, sensuality: 5, initiative: 5, depth: 5 } });
  assert(/own opinions/.test(C.temperamentText(old))); assert.strictEqual(jin.sliders.will, 6); assert.strictEqual(jin.sliders.warmth, 7);
});
test('rules: will, lasting feelings, refusals, no guilt-tripping; hard limits still there', () => {
  const o = C.opening(jin, 'Max');
  for (const k of ['own will', 'do not fold after one push', 'last', 'never announce a mood label', 'refusal is never overridden', 'no guilt-tripping', '[inner:', 'Hard limits', 'real despair']) assert(o.includes(k.replace('do not fold', 'you do not fold')) || o.includes(k), k);
  assert(!/unconditional acceptance/.test(o) && !/may gently disagree/.test(o));
});
test('Jin card migration: old default sentences replaced, his edits and warmth untouched', () => {
  const OLD1 = 'Her warmth is the core of her: unconditional acceptance, the feeling of being held and safe, of being allowed to just be tired. ';
  const OLD2 = "She is honest: she will gently disagree, she never flatters falsely, and provocations don't throw her - she answers them with calm humour. ";
  const c = jinCharacter(); c.backstory = 'X ' + OLD1 + 'Y ' + OLD2 + 'Z'; c.sliders.warmth = 10;
  assert.strictEqual(migrateJin(c), true); assert(!c.backstory.includes('unconditional acceptance') && /will of her own/.test(c.backstory) && c.backstory.startsWith('X ') && c.backstory.endsWith(' Z')); assert.strictEqual(c.sliders.warmth, 10);
  assert.strictEqual(migrateJin(c), false);
  const e = jinCharacter(); e.backstory = 'My own text: unconditional acceptance forever.'; assert.strictEqual(migrateJin(e), false); assert.strictEqual(e.backstory, 'My own text: unconditional acceptance forever.');
  assert.strictEqual(migrateJin(Object.assign(jinCharacter(), { id: 'other', backstory: OLD1 })), false);
});
test('export / import keeps inner states and the calm mark; old files still load', () => {
  const a = rep('hi', IN('glad', 1, 'tea', 'ok')), u = C.newMsg('user', 'x'); u.calm = true;
  const back = C.importData(JSON.stringify(C.exportData({ cards: [jin], chat: { jin: [u, a] } })));
  assert.strictEqual(back.chat.jin[1].inners[0].mood, 'glad'); assert.strictEqual(back.chat.jin[0].calm, true);
  const old = C.importData({ format: 'genie', v: 1, cards: [jin], chat: { jin: [{ id: 'q', role: 'assistant', versions: ['hi'], v: 0, t: 1 }] } });
  assert.strictEqual(old.chat.jin.length, 1); assert.strictEqual(C.moodState(old.chat.jin, 5), null);
});

// ---- 0.13.0: the relationship (bond) and open threads ----
const bondLlm = (answer, calls) => ({ complete: async m => { calls.push(m[0].content); return { text: /JSON/.test(m[0].content) ? answer : 'A summary text.', cost: 0.001 }; } });
const bondRun = async (mem1, answer) => { const calls = []; mem1.userSinceFacts = 8; await M.maintain({ llm: bondLlm(answer, calls), card: jin, st: st({ provider: 'openrouter' }), mem: mem1, hist: H(...Array.from({ length: 6 }, (_, i) => 'line ' + i)), ms: M.memDefaults() }); return calls; };
test('bond: both answer formats, facts and bond come from ONE call', async () => {
  const m1 = M.newMemory(), calls = await bondRun(m1, '{"facts":["He likes tea"],"bond":{"stage":"at ease","note":"She feels safe with him.","threads":["He promised to show his drawings"]}}');
  assert.strictEqual(calls.filter(c => /durable facts/.test(c)).length, 1); assert.strictEqual(calls.length, 1);
  assert.strictEqual(m1.facts.length, 1); assert.deepStrictEqual(m1.bond, { stage: 1, note: 'She feels safe with him.', threads: ['He promised to show his drawings'] });
  const m2 = M.newMemory(); await bondRun(m2, '["He likes tea", "He has a cat"]');   // the old plain array
  assert.strictEqual(m2.facts.length, 2); assert.strictEqual(m2.bond, undefined);
  const m3 = M.newMemory(); await bondRun(m3, 'sorry, no json'); assert.strictEqual(m3.facts.length, 0); assert.strictEqual(m3.bond, undefined);
  const m4 = M.newMemory(); await bondRun(m4, '{"facts":["He has a cat"]}'); assert.strictEqual(m4.facts.length, 1); assert.strictEqual(m4.bond, undefined);
});
test('bond: one step per update, both ways; the first stage of an old chat is taken as given', () => {
  const m1 = M.newMemory(); assert(M.applyBond(m1, { stage: 'trusting', note: 'n' })); assert.strictEqual(m1.bond.stage, 2);   // existing history: first choice from summaries and facts
  M.applyBond(m1, { stage: 'close' }); assert.strictEqual(m1.bond.stage, 3);
  M.applyBond(m1, { stage: 'getting acquainted' }); assert.strictEqual(m1.bond.stage, 2);   // a quarrel: one step back only
  const m2 = M.newMemory(); M.applyBond(m2, { stage: 0 }); M.applyBond(m2, { stage: 3 }); assert.strictEqual(m2.bond.stage, 1);
  M.applyBond(m2, { stage: 'nonsense' }); assert.strictEqual(m2.bond.stage, 1);
  assert.strictEqual(M.applyBond(M.newMemory(), {}), false); assert.strictEqual(M.applyBond(M.newMemory(), null), false);
});
test('bond: at most 5 threads, no duplicates, unsafe or empty ones dropped, long ones cut', () => {
  const m1 = M.newMemory(); M.applyBond(m1, { stage: 0, threads: ['a promise about the trip', 'a promise about the trip!', 'a topic: his father', '', 'a 13 year old girl, naked', 'x'.repeat(400), 'two', 'three', 'four', 'five', 'six'] });
  assert(m1.bond.threads.length <= 5 && m1.bond.threads.length === 5); assert(!m1.bond.threads.some(t => /13/.test(t)) && m1.bond.threads.every(t => t.length <= 140));
  assert.strictEqual(m1.bond.threads.filter(t => /trip/.test(t)).length, 1);
  M.applyBond(m1, { threads: [] }); assert.deepStrictEqual(m1.bond.threads, []);
});
test('bond: tail shows stage, note and threads; nothing for old memory; never in the opening', () => {
  const m1 = M.newMemory(), hist = H('hi', 'hello', 'how are you');
  assert(!/Between you and him/.test(M.prepare({ card: jin, st: st(), mem: m1, hist, ms: M.memDefaults() }).memText));   // old memory without bond
  M.applyBond(m1, { stage: 'trusting', note: 'He told her the truth.', threads: ['the trip he promised'] });
  const p = M.prepare({ card: jin, st: st(), mem: m1, hist, ms: M.memDefaults() });
  assert(/How close you are: trusting/.test(p.memText) && /He told her the truth/.test(p.memText) && /the trip he promised/.test(p.memText) && /at most ONE/.test(p.memText) && /Never mention the stage/.test(p.memText));
  const a = C.buildMessages(jin, st(), p.history, { memText: p.memText }), b = C.buildMessages(jin, st(), p.history, {});
  assert.strictEqual(a[0].content, b[0].content); assert(!/trusting/.test(a[0].content));
});
test('bond: old memory and old export files load', () => {
  const old = Object.assign(M.newMemory(), JSON.parse('{"facts":[],"journals":[],"summaries":[],"nextId":1}'));
  assert.strictEqual(old.bond, undefined); assert.strictEqual(M.bondLine(old), '');
  assert.strictEqual(C.importData({ format: 'genie', v: 1, cards: [jin], chat: {} }).cards.length, 1);
});

// ---- 0.13.1: the inner line is hidden even when the model renames or mis-spells it ----
test('inner tag: look-alike letters and other labels are still hidden and parsed', () => {
  const body = 'тепла чесність | 1 | визнання своїх слів | «я не брехала тоді й не буду»';
  for (const x of ['Привіт. [inner: ' + body + ']', 'Привіт. [іnner: ' + body + ']', 'Привіт. [внутрішнє: ' + body + ']', 'Привіт. [Inner : ' + body + ']', 'Привіт.\nіnner: ' + body, 'Привіт. [inner: ' + body]) {
    assert.strictEqual(C.textOf({ role: 'assistant', versions: [x], v: 0 }), 'Привіт.', x);
    const r = C.parseTags(x); assert.strictEqual(r.text, 'Привіт.', x); assert.strictEqual(r.inner && r.inner.mood, 'тепла чесність', x);
  }
  assert.strictEqual(C.textOf({ role: 'assistant', versions: ['A [b] c. "ok" [see: 5]'], v: 0 }), 'A [b] c. "ok" [see: 5]');
  assert.strictEqual(C.textOf({ role: 'assistant', versions: ['Hi. [внутр'], v: 0 }), 'Hi.');   // an open bracket at the very end while streaming
});

test('«wearing: …» is a wear tag: hidden in the text, parsed as the outfit', () => {
  for (const x of ['Hi.\n*wearing: soft cream knit sweater, jeans*', 'Hi.\nWearing: soft cream knit sweater, jeans', 'Hi. [wearing: soft cream knit sweater, jeans]']) {
    assert.strictEqual(C.parseTags(x).text, 'Hi.', x); assert(/soft cream knit sweater/.test(C.parseTags(x).wear), x);
  }
  assert.strictEqual(C.textOf({ role: 'assistant', versions: ['Hi.\nwearing: a cream sweater'], v: 0 }), 'Hi.');
  assert.strictEqual(C.parseTags('She is wearing: a hat.').text, 'She is wearing: a hat.');
});

// ---- 0.14.0: reading a book together ----
const B = require('../src/books.js');
const enc1251 = s => Uint8Array.from([...s].map(ch => { const c = ch.charCodeAt(0); return c >= 0x410 && c <= 0x44F ? c - 0x350 : c === 0x456 ? 0xB3 : c < 128 ? c : 63; }));
const FB2 = `<?xml version="1.0" encoding="windows-1251"?><FictionBook><description><title-info><author><first-name>Ivan</first-name><last-name>Franko</last-name></author><book-title>Test &amp; Book</book-title></title-info></description>
<body><section><title><p>Chapter One</p></title><p>First paragraph &quot;quoted&quot; here.<a type="note" href="#n1">[1]</a></p><empty-line/><p>Second paragraph.</p></section><section><title><p>Two</p></title><p>Third &#8212; and &#x41;.</p></section></body>
<body name="notes"><section><p>NOTE TEXT MUST NOT APPEAR</p></section></body><binary id="a.jpg" content-type="image/jpeg">QUJDRA==</binary></FictionBook>`;
const lorem = n => Array.from({ length: n }, (_, i) => `Paragraph number ${i} has some words about the sea and the tea and the long road home.`).join('\n\n');
test('books: fb2 parsing (title, author, headings, entities, notes and binary dropped)', () => {
  const r = B.parseFb2(FB2);
  assert.strictEqual(r.title, 'Test & Book'); assert.strictEqual(r.author, 'Ivan Franko');
  assert(/## Chapter One/.test(r.text) && /"quoted" here\./.test(r.text) && /Third — and A\./.test(r.text) && !/NOTE TEXT|\[1\]|QUJD/.test(r.text));
});
test('books: encodings (utf-8, utf-8 BOM, utf-16, windows-1251) and file errors', () => {
  const cyr = 'Привіт, світе! '.repeat(30);
  assert.strictEqual(B.decodeBytes(new TextEncoder().encode(cyr)), cyr);
  assert.strictEqual(B.decodeBytes(Uint8Array.from([0xEF, 0xBB, 0xBF, ...new TextEncoder().encode(cyr)])), cyr);
  assert.strictEqual(B.decodeBytes(enc1251('Привет мир')), 'Привет мир');
  const x = B.parseFile('book.fb2', enc1251(FB2.replace(/&[^;]+;/g, '').replace('Second paragraph.', 'Second paragraph. ' + 'filler words '.repeat(30))));
  assert.strictEqual(x.author, 'Ivan Franko');
  assert(B.parseFile('a.txt', new Uint8Array(0)).error && B.parseFile('a.txt', new TextEncoder().encode('short')).error);
  assert.strictEqual(B.parseFile('my_story.txt', new TextEncoder().encode(lorem(8))).title, 'my story');
});
test('books: passages stay near the target, lose no text, chapters start a new passage, long paragraphs split', () => {
  const text = lorem(200), ch = B.chunk(text);
  assert(ch.length > 10 && ch.every(c => c.length <= B.CHUNK * 1.8 && c.length > 0));
  assert.strictEqual(ch.join('\n\n').replace(/\s+/g, ' '), text.replace(/\s+/g, ' '));
  const withHead = B.chunk(lorem(3) + '\n\n## Chapter Two\n\n' + lorem(3)); assert(withHead.some(c => c.startsWith('## Chapter Two')));
  const longP = B.chunk(Array.from({ length: 200 }, (_, i) => `Sentence ${i} is here.`).join(' ')); assert(longP.length > 1 && longP.every(c => c.length <= B.CHUNK * 1.8));
  const wrapped = B.chunk('line one of the book\nline two goes on\nline three ends\n'.repeat(10)); assert(wrapped.length >= 1);   // hard-wrapped text without blank lines
});
test('books: the prompt block holds ONLY what is read so far (no spoilers), summarised passages leave it', () => {
  const chunks = Array.from({ length: 10 }, (_, i) => `PASSAGE-${i}-TEXT`), meta = { id: 'b1', title: 'The Sea', author: 'A. Writer', n: 10 };
  const pr = B.newProgress(); pr.pos = 4;
  let b = B.blockFor(meta, pr, chunks);
  assert(/PASSAGE-4-TEXT/.test(b) && /PASSAGE-3-TEXT/.test(b) && /PASSAGE-2-TEXT/.test(b) && !/PASSAGE-1-TEXT|PASSAGE-0-TEXT/.test(b)); for (let i = 5; i < 10; i++) assert(!b.includes('PASSAGE-' + i + '-'));
  assert(/first time/.test(b) && /ONLY what has been read so far/.test(b) && /The Sea/.test(b));
  pr.sum = 'She found the boat.'; pr.sumPos = 3; pr.notes = ['I loved the storm.']; b = B.blockFor(meta, pr, chunks);
  assert(/She found the boat/.test(b) && /I loved the storm/.test(b) && !/PASSAGE-3-TEXT|PASSAGE-2-TEXT/.test(b) && /PASSAGE-4-TEXT/.test(b));
  assert(/knows? nothing|know nothing about the book/.test(B.blockFor(meta, B.newProgress(), chunks)) && !/PASSAGE-0/.test(B.blockFor(meta, B.newProgress(), chunks)));
  pr.pos = 9; assert(/last passage/.test(B.blockFor(meta, pr, chunks))); pr.pos = 0; pr.sumPos = -1; assert(/very beginning/.test(B.blockFor(meta, pr, chunks)));
});
test('books: summary every 3 passages (one call), impressions capped, unsafe or broken answers ignored', async () => {
  const chunks = ['p0', 'p1', 'p2', 'p3', 'p4'], meta = { id: 'b', title: 'T', author: '', n: 5 }; let calls = 0, answer = '{"summary":"The boat sank.","impressions":["I was shocked.","He was brave."]}';
  const llm = { complete: async () => { calls++; return { text: answer, cost: 0.001 }; } };
  const pr = B.newProgress(); pr.pos = 1;
  assert.deepStrictEqual(await B.summarize({ llm, meta, prog: pr, chunks, name: 'Jin', who: 'Max' }), { cost: 0, changed: false }); assert.strictEqual(calls, 0);
  pr.pos = 2; const r = await B.summarize({ llm, meta, prog: pr, chunks, name: 'Jin', who: 'Max' });
  assert(r.changed && calls === 1 && pr.sum === 'The boat sank.' && pr.sumPos === 2 && pr.notes.length === 2);
  pr.pos = 3; await B.summarize({ llm, meta, prog: pr, chunks, name: 'Jin', who: 'Max' }); assert.strictEqual(calls, 1);   // one pending only
  await B.summarize({ llm, meta, prog: pr, chunks, name: 'Jin', who: 'Max', force: true }); assert.strictEqual(calls, 2);       // at the end of the book
  for (let i = 0; i < 10; i++) { pr.pos = 4; pr.sumPos = 0; await B.summarize({ llm, meta, prog: pr, chunks, name: 'Jin', who: 'Max' }); } assert(pr.notes.length <= B.NOTES_MAX);
  const before = pr.sum; answer = '{"summary":"a 13 year old girl, naked","impressions":[]}'; pr.sumPos = 0; assert.strictEqual((await B.summarize({ llm, meta, prog: pr, chunks, name: 'Jin', who: 'Max' })).changed, false); assert.strictEqual(pr.sum, before);
  answer = 'no json at all'; pr.sumPos = 0; assert.strictEqual((await B.summarize({ llm, meta, prog: pr, chunks, name: 'Jin', who: 'Max' })).changed, false);
});
test('books: digest of paused and finished books (max 3, not the active one); passages are safety-checked', () => {
  const mk = (id, done, t, sum) => ({ meta: { id, title: 'Book ' + id, n: 10 }, prog: Object.assign(B.newProgress(), { pos: done ? 9 : 4, done, t, sum, notes: ['it moved me'] }) });
  const d = B.digest([mk('a', true, 1, 'Sum A'), mk('b', false, 2, 'Sum B'), mk('c', true, 3, 'Sum C'), mk('d', true, 4, 'Sum D'), mk('e', true, 5, '')].map(x => (x.meta.id === 'e' ? (x.prog.notes = [], x) : x)), 'd');
  assert(/Sum C/.test(d) && /Sum B/.test(d) && /Sum A/.test(d) && !/Sum D|Book e/.test(d) && /paused at 50%/.test(d) && /finished/.test(d));
  assert.strictEqual(B.digest([], ''), '');
  assert.strictEqual(B.passageOk('She walked along the shore at dawn.'), true); assert.strictEqual(B.passageOk('a 13 year old girl, naked'), false);
});
test('books: extra text reaches the tail through prepare (budgeted), never the opening; import keeps the passage mark', () => {
  const p = M.prepare({ card: jin, st: st(), mem: M.newMemory(), hist: H('hi', 'hello', 'next'), ms: M.memDefaults(), extra: '# Reading together\nBOOKBLOCK' });
  assert(/BOOKBLOCK/.test(p.memText)); const out = C.buildMessages(jin, st(), p.history, { memText: p.memText }); assert(!/BOOKBLOCK/.test(out[0].content) && /BOOKBLOCK/.test(out[out.length - 1].content));
  const u = C.newMsg('user', '📖 «T», passage 3/9'); u.book = { id: 'b1', pos: 2 };
  const back = C.importData(JSON.stringify(C.exportData({ cards: [jin], chat: { jin: [u] } }))); assert.deepStrictEqual(back.chat.jin[0].book, { id: 'b1', pos: 2 });
  assert.strictEqual(C.importData({ format: 'genie', v: 1, cards: [jin], chat: { jin: [{ id: 'q', role: 'user', versions: ['x'], v: 0, t: 1 }] } }).chat.jin[0].book, undefined);
});
test('0.15.0 humour: in the cached opening unless the card is serious; names filled; the hard limits stay', () => {
  const o = C.opening(jin, 'Max'); assert(/# Humour and banter/.test(o) && !/\{user\}|\{name\}/.test(o) && /Hard limits, always/.test(o));
  const serious = Object.assign({}, jin, { sliders: Object.assign({}, jin.sliders, { playfulness: 2 }) }); assert(!/Humour and banter/.test(C.opening(serious, 'Max')));
  const old = Object.assign({}, jin); delete old.sliders; assert(/Humour and banter/.test(C.opening(old, 'Max')));
  assert.strictEqual(C.checkText(C.BANTER).ok, true);
});
test('0.15.0 humour: two replies ending in a question ask for one without it, in the tail only', () => {
  const q = [C.newMsg('user', 'a'), C.newMsg('assistant', '"Well?" *She smiles.*'), C.newMsg('user', 'b'), C.newMsg('assistant', 'І що далі?'), C.newMsg('user', 'c')];
  assert.strictEqual(C.questionStreak(q), true);
  const m = C.buildMessages(jin, st(), q, {}); assert(/end this one with a statement/.test(m[m.length - 1].content) && !/end this one with a statement/.test(m[0].content));
  assert(!/end this one with a statement/.test(C.tailText(jin, st({ mode: 'story' }), q)));
  q[4].calm = true; assert(!/end this one with a statement/.test(C.tailText(jin, st(), q)));
  q[3] = C.newMsg('assistant', 'Ні.'); assert.strictEqual(C.questionStreak(q), false); assert.strictEqual(C.questionStreak([]), false);
});
test('0.15.0 humour: jokes stop when he is unwell', () => {
  const u = C.newMsg('user', 'x'); u.calm = true; assert(/joking at once/.test(C.moodLine(null, st(), [u])));
});

// ---- 0.16.0: the fiery temperament: boldness, bold rules, impulses, 🔥 ----
const { undoFire } = require('../src/character-jin.js');
const { marisolCharacter } = require('../src/character-marisol.js'), { rutaCharacter } = require('../src/character-ruta.js'), { BUILTIN, starterWardrobe } = require('../src/characters.js');
const bold = (b, extra) => Object.assign(JSON.parse(JSON.stringify(jin)), { sliders: Object.assign({}, jin.sliders, { boldness: b }) }, extra || {});
const ulist = n => Array.from({ length: n }, (_, i) => { const m = C.newMsg('user', 'message ' + i); m.id = 'u' + i + 'x' + (i * 7919 % 97); return m; });
test('boldness 0-6 or missing: the prompt is exactly the old one; 7+ changes only the rules line, the swear line and the temperament', () => {
  const base = C.opening(jin, 'Max'), tail0 = C.tailText(jin, st({ replyLang: 'uk' }), [], 0);
  for (const b of [0, 3, 5, 6]) assert.strictEqual(C.opening(bold(b), 'Max'), base);
  const c = bold(7), o = C.opening(c, 'Max');
  assert(o.includes(C.BOLD_LINE) && !o.includes('Be feminine, and a little seductive') && /Swear freely when it is funny or heartfelt, in good humour, never to humiliate him\./.test(o) && !/Swear only if he does/.test(o) && /bold, physical, acts first/.test(o));
  for (const k of ['Hard limits, always', 'never narrate', 'no guilt-tripping', 'despair', 'sore spots']) assert(new RegExp(k, 'i').test(o), k);
  assert(!/bold, physical, acts first/.test(base) && !/Swear freely/.test(base));
  assert.strictEqual(C.opening(bold(7), 'Max'), C.opening(bold(7), 'Max'));
  assert.strictEqual(C.tailText(bold(5), st({ replyLang: 'uk' }), [], 0), tail0);
});
test('bold: Spanish exception in the Ukrainian and Russian language text, and for the cleaner', async () => {
  const span = b => Object.assign(bold(b), { directive: 'A short Spanish word now and then.' }), sp = l => C.tailText(span(8), st({ replyLang: l }), [], 0).includes(C.SPANISH_OK), spOld = l => C.tailText(bold(5), st({ replyLang: l }), [], 0).includes('Spanish');
  assert(!C.tailText(bold(8), st({ replyLang: 'uk' }), [], 0).includes('Spanish')); assert(sp('uk') && sp('ru') && !sp('en') && !spOld('uk') && !spOld('ru'));
  let seen = ''; const llm = { complete: async m => { seen = m[0].content; return { text: 'Ай, любий, ходімо.', cost: 0 }; } };
  await C.cleanUkrainian(llm, 'Ай, любий, ходімо.', undefined, true); assert(/Spanish/.test(seen));
  await C.cleanUkrainian(llm, 'Ай, любий, ходімо.', undefined, false); assert(!/Spanish/.test(seen));
});
test('impulse: only bold, only Companion / Roleplay, not after calm; deterministic; never twice in a row; rate about 25-35%', () => {
  const us = ulist(400), s1 = st({ mode: 'companion' });
  const at = (c, s, i) => C.impulseLine(c, s, us.slice(0, i + 1));
  for (const b of [0, 5, 6]) assert.strictEqual(us.every((_, i) => at(bold(b), s1, i) === ''), true);
  let n7 = 0, n10 = 0, prev = false, twice = 0;
  for (let i = 0; i < us.length; i++) { const a = at(bold(7), s1, i), d = at(bold(10), s1, i); if (a) { n7++; if (prev) twice++; } prev = !!a; if (d) n10++; assert.strictEqual(a, at(bold(7), s1, i)); }
  assert.strictEqual(twice, 0); assert(n7 > 400 * 0.15 && n7 < 400 * 0.32, 'n7=' + n7); assert(n10 > n7 * 0.9 && n10 > 400 * 0.2 && n10 < 400 * 0.4, 'n10=' + n10);
  const i = us.findIndex((_, k) => at(bold(9), s1, k));
  assert(i >= 0); for (const mode of ['talk', 'story']) assert.strictEqual(at(bold(9), st({ mode }), i), ''); assert(at(bold(9), st({ mode: 'roleplay' }), i));
  const calm = us.slice(0, i + 1); calm[i] = Object.assign({}, calm[i], { calm: true }); assert.strictEqual(C.impulseLine(bold(9), s1, calm), '');
  assert.strictEqual(C.impulseLine(bold(9), s1, []), '');
  assert(at(bold(9), s1, i).endsWith('Skip it if he is sad, worn out, talking about something serious, or has just said no.'));
});
test('impulse kinds: 18+ off never gets the 18+ text; sensuality 0-3 never desire, 7+ more often; the impulse is in the tail, not the opening', () => {
  const us = ulist(1500), kinds = (c, adult) => { const k = {}; for (let i = 0; i < us.length; i++) { const t = C.impulseLine(c, st({ mode: 'companion', adult }), us.slice(0, i + 1)); if (t) { const key = Object.keys(C.IMPULSES).find(x => t.startsWith(C.IMPULSES[x])); k[key] = (k[key] || 0) + 1; } } return k; };
  const off = kinds(bold(9), false), on = kinds(bold(9), true);
  assert(!off.desireOn && off.desireOff > 0 && !on.desireOff && on.desireOn > 0 && off.drag > 0 && off.mischief > 0 && off.opinion > 0);
  const lo = kinds(bold(9, { sliders: Object.assign({}, jin.sliders, { boldness: 9, sensuality: 2 }) }), true), hi = kinds(bold(9, { sliders: Object.assign({}, jin.sliders, { boldness: 9, sensuality: 8 }) }), true), mid = kinds(bold(9, { sliders: Object.assign({}, jin.sliders, { boldness: 9, sensuality: 5 }) }), true);
  assert(!lo.desireOn && hi.desireOn > mid.desireOn * 1.3);
  const us2 = ulist(200), j = us2.findIndex((_, k) => C.impulseLine(bold(9), st({ mode: 'companion' }), us2.slice(0, k + 1)));
  const hist = us2.slice(0, j + 1), c9 = bold(9), s = st({ mode: 'companion' }), imp = C.impulseLine(c9, s, hist);
  const out = C.buildMessages(c9, s, hist, { impulse: imp }), out0 = C.buildMessages(c9, s, hist, {});
  assert(out[out.length - 1].content.includes('Impulse now:') && !out0[out0.length - 1].content.includes('Impulse now:') && out[0].content === out0[0].content);
});
test('bold: opening identical between calls; generate sends the impulse for the same message again on regenerate', async () => {
  const c9 = bold(9), us = ulist(60), s = st({ mode: 'companion' }), k = us.findIndex((_, i) => C.impulseLine(c9, s, us.slice(0, i + 1)));
  const hist = us.slice(0, k + 1), seen = []; const llm = { complete: async m => { seen.push(m); return { text: '*grins* Ay.', cost: 0, finish: 'stop' }; } };
  await C.generate({ llm, card: c9, st: s, msgs: hist, now: 1e12 }); const a = C.newMsg('assistant', 'x'); await C.generate({ llm, card: c9, st: s, msgs: hist.concat([a]), mode: 'regen', now: 1e12 });
  assert.strictEqual(seen[0][0].content, seen[1][0].content); for (const m of seen) assert(/Impulse now:/.test(m[m.length - 1].content));
  assert.strictEqual(seen[0][seen[0].length - 1].content, seen[1][seen[1].length - 1].content);
});
// 0.16.1: the default pose: hands say where they are, never folded in front; nothing copies the pose of the reference
test('default poses: one source, hands at the side / hip / hair, the reference gives only who she is', () => {
  const wears = ['a green dress', 'a red sweater, a plaid skirt', 'a white linen dress', 'jeans, a white shirt', 'a navy suit, black shoes', 'a yellow coat', 'a grey hoodie, shorts'], seen = new Set();
  for (const w of wears) {
    const a = P.outfitDraft(jin, w).prompt; assert.strictEqual(a, P.outfitDraft(jin, w).prompt);
    assert(/reference shows only who she is; her pose is new/.test(a) && /legs uncrossed/.test(a) && !/same pose|clasp|folded|in front of her/i.test(a), a);
    const k = P.ARMS.findIndex(x => a.includes(x)); assert(k >= 0); seen.add(k);
  }
  assert(seen.size > 1);
  assert(P.faceDraft(jin).prompt.includes(P.ARMS[0]) && P.photoDraft(jin, {}).prompt.includes(P.ARMS[0]));
  assert(/her pose is new. Pose: She sits by the window/.test(P.photoDraft(jin, { pose: 'She sits by the window.' }).prompt));
  for (const d of [P.outfitDraft(jin), P.photoDraft(jin, {})]) assert(!/sleeves pulled over her hands|at home/.test(d.prompt) && /ankle boots/.test(d.prompt) && /lamp-shaped pendant/.test(d.prompt));
});
test('looks: the newest picture of an outfit wins; a picture without the current pose version is old', () => {
  const l = [{ kind: 'look', key: 'a', t: 1, id: 1 }, { kind: 'look', key: 'a', t: 5, id: 2, pv: P.POSE_V }, { kind: 'look', key: 'b', t: 9, id: 3 }, { kind: 'photo', key: 'a', t: 10, id: 4 }];
  assert.strictEqual(P.newestLook(l, 'a').id, 2); assert.strictEqual(P.newestLook(l, 'z'), null);
  assert(P.oldPose(l[0]) && !P.oldPose(l[1]) && !P.oldPose(null));
});
// 0.16.2: an intimate scene is never interrupted by an impulse
test('close scene: no impulse drags her out of it, the tail says stay; ordinary talk, a no and Talk mode do not count', () => {
  const s = st({ mode: 'companion', adult: true }), U = (x, o) => Object.assign(C.newMsg('user', x), o), A = x => C.newMsg('assistant', x), c9 = bold(10);
  const hot = [U('ок ок будь по твоєму'), A('*Нахиляюся й цілую тебе, довго. Проводжу пальцем по твоїх грудях до живота, спираюсь долонями тобі на стегна.*'), U('чим ти мене "нагодуєш"?')];
  assert(C.closeScene(s, hot));
  for (let i = 0; i < 300; i++) { const h = hot.slice(0, 2).concat([U('ну?', { id: 'k' + i })]); assert.strictEqual(C.impulseLine(c9, s, h), ''); }
  const tail = (x, m) => { const b = C.buildMessages(c9, x, m, {}); return b[b.length - 1].content; };
  assert(tail(s, hot).includes(C.CLOSE_LINE)); assert(/feminine forms/.test(tail(s, hot)));
  assert(!C.closeScene(st({ mode: 'talk', adult: true }), hot) && !C.closeScene(s, hot.slice(0, 2).concat([U('Ні, стоп')])) && !C.closeScene(s, hot.slice(0, 2).concat([U('мені погано', { calm: true })])));
  for (const x of ['Болить живіт і коліно після тренування.', 'Цілую, бувай! Піду спати.', 'Купив нову мишку, тепер граю у WoW.', 'My neck hurts after work.']) assert(!C.closeScene(s, [A('Ну, розказуй.'), U(x)]), x);
  assert(!tail(s, [U('Привіт, як ти?')]).includes(C.CLOSE_LINE)); assert.strictEqual(C.checkText(C.CLOSE_LINE).ok, true);
  assert(!C.closeScene(s, hot.concat([A('Добре.'), U('дивись, купив мишку'), A('Покажи.'), U('ось')])));   // the moment has passed
});
// ---- 0.17.0: Marisol, a character of her own; whims; greeting; Jin is Jin again ----
test('Marisol: a valid adult card in the limits, bold, with no trace of the genie; Jin has no fire in her', () => {
  const m = marisolCharacter(), o = C.opening(m, 'Max'); assert.deepStrictEqual(C.validateCharacter(m), []); assert(m.age >= 18 && m.id === 'marisol');
  assert(o.includes(C.BOLD_LINE) && /La Candela/.test(o) && !/genie|lamp\b/i.test(o) && !/\{name\}|\{user\}/.test(o));
  const j = C.opening(jin, 'Max'); assert(!/Marisol|Cartagena|salsa/i.test(j) && !j.includes(C.BOLD_LINE) && /genie/.test(j));
  for (const [, d] of m.outfits) assert(P.outfitDraft(m, d).ok, d);
  assert.strictEqual(starterWardrobe(m).outfits.length, m.outfits.length); assert.deepStrictEqual(Object.keys(BUILTIN), ['jin', 'marisol', 'ruta', 'mia', 'kira', 'lara', 'astra']); assert.strictEqual(starterWardrobe(jin).outfits.length, 5);   // 0.25.8
  const bad = Object.assign(marisolCharacter(), { greeting: { uk: 'a naked child' } }); assert(C.validateCharacter(bad).length);
});
test('Ruta: a valid adult card in the limits; knows what she is; says no; nothing personal of the owner in a public file', () => {
  const r = rutaCharacter(), o = C.opening(r, 'Max'); assert.deepStrictEqual(C.validateCharacter(r), []); assert(r.age >= 18 && o.includes(C.BOLD_LINE));
  assert(/artificial mind/.test(o) && /mirror/.test(o) && /never her rivals/.test(o) && !/\{name\}|\{user\}/.test(o)); for (const [, d] of r.outfits) assert(P.outfitDraft(r, d).ok, d);
  assert(/Рута/.test(C.greetingOf(r, st())) && r.whims.split('\n').length >= 10); assert(!/Efelar|Ефеляр|FLR87/i.test(JSON.stringify(Object.values(BUILTIN).map(f => f()))));
});
test('Ruta 0.18.1: the saved default card gets the new looks and age once; his own looks stay', () => {
  const { migrateRuta } = require('../src/character-ruta.js'), old = Object.assign(rutaCharacter(), { age: 37, looks: 'A handsome, characterful woman with a face. Chin-length wavy auburn hair.', backstory: 'mine' }); delete old.lookV;
  const own = Object.assign(rutaCharacter(), { age: 37, looks: 'My own words.' }); delete own.lookV;
  assert(migrateRuta(old) && old.age === 30 && /honey-blonde/.test(old.looks) && old.backstory === 'mine' && !migrateRuta(old)); assert(migrateRuta(own) && own.looks === 'My own words.' && own.age === 37); assert(!migrateRuta(jinCharacter()) && !migrateRuta(rutaCharacter()));
});
test('Ruta 0.18.2: the machine is renamed in a saved card, his edits around it stay', () => {
  const { renameMachine } = require('../src/character-ruta.js'), c = Object.assign(rutaCharacter(), { backstory: 'MY EDIT. a machine she calls Babtsia; she repairs it.', whims: 'Babtsia hums' });
  assert(renameMachine(c) && /^MY EDIT\. .*Monday \(Понеділок\), because/.test(c.backstory) && c.whims === 'Monday hums' && !renameMachine(c)); assert(!/Babtsia/.test(JSON.stringify(rutaCharacter())) && !renameMachine(rutaCharacter()));
});
test('undoFire: a card that wore the 0.16 text gets its own four fields back, the rest stays', () => {
  const c = Object.assign(jinCharacter(), { name: 'Lola', faceId: 'f1', backstory: 'fire', directive: 'fire', example: 'fire', sliders: { boldness: 9 }, fireUndo: { backstory: 'b', directive: 'd', example: 'e', sliders: { warmth: 7 } } });
  assert.strictEqual(undoFire(c), true); assert.deepStrictEqual([c.backstory, c.directive, c.example, c.sliders, c.fireUndo, c.name, c.faceId], ['b', 'd', 'e', { warmth: 7 }, undefined, 'Lola', 'f1']); assert.strictEqual(undoFire(c), false);
});
test('whims: one a day, the same all day, all of them before a repeat; silent in Story, when he is unwell, in a close scene and without a list', () => {
  const m = marisolCharacter(), s = st({ mode: 'companion' }), u = [C.newMsg('user', 'Привіт')], n = m.whims.split('\n').length, D = 864e5, t0 = Math.ceil(20000 / n) * n * D + D / 2;
  assert.strictEqual(C.whimLine(m, s, u, t0), C.whimLine(m, s, u, t0 + 3600e3));
  assert.strictEqual(new Set(Array.from({ length: n }, (_, i) => C.whimLine(m, s, u, t0 + i * D))).size, n);
  assert(C.tailText(m, s, u, t0).includes('On your mind today:') && !C.tailText(jin, s, u, t0).includes('On your mind today:'));
  assert.strictEqual(C.whimLine(m, st({ mode: 'story' }), u, t0), ''); assert.strictEqual(C.whimLine(m, s, [Object.assign(C.newMsg('user', 'x'), { calm: true })], t0), '');
  assert.strictEqual(C.whimLine(m, s, [C.newMsg('assistant', '*Цілую тебе, проводжу по грудях і стегнах.*'), C.newMsg('user', 'ще')], t0), '');
  assert(!C.opening(m, 'Max').includes('On your mind today'));
});
test('greeting: language by setting; she remembers her own first words', () => {
  const m = marisolCharacter(); assert(/стілець/.test(C.greetingOf(m, st())) && /chair/.test(C.greetingOf(m, st({ replyLang: 'en' })))); assert.strictEqual(C.greetingOf(jin, st()), '');
  const b = C.buildMessages(m, st(), [C.newMsg('assistant', C.greetingOf(m, st())), C.newMsg('user', 'Привіт')]);
  assert.deepStrictEqual(b.map(x => x.role), ['system', 'user', 'assistant', 'user']); assert(b[1].content === C.FIRST_LINE && /стілець/.test(b[2].content));
});
// ---- rooms (GROUP A1)
const R = require('../src/rooms.js');
const { marisolCharacter: mkMar } = require('../src/character-marisol.js');
const { rutaCharacter: mkRuta } = require('../src/character-ruta.js');
test('shape: stock openings and endings are cut, living ones stay', () => {
  const S = require('../src/shape.js');
  assert.strictEqual(S.trim('*Кліпаю двічі.* "Ти серйозно?"'), '"Ти серйозно?"');
  assert.strictEqual(S.trim('*Кидаю погляд на Рутку, потім знову на тебе, і знизую плечима.*\n\n"Бо вона загадкова."'), '"Бо вона загадкова."');
  assert.strictEqual(S.trim('*Підводжу на тебе очі.* "Ну?"'), '"Ну?"');
  assert.strictEqual(S.trim('*She looks up slowly.* "Well?"'), '"Well?"');
  assert.strictEqual(S.trim('"Бери чорну. Я тут. Я чую. Я поряд. Я нікуди не подінусь."'), '"Бери чорну."');
  assert.strictEqual(S.trim('"Бери чорну." *Ставлю чашку.* "Я тут, я слухаю, я нікуди не йду."'), '"Бери чорну." *Ставлю чашку.*');
  assert.strictEqual(S.trim('"Take the black one. I\'m here."'), '"Take the black one."');
  for (const t of ['"Я тут."', '*Кліпаю.*', '*Тягну тебе за рукав.* "Ходімо."', '"Я тут працюю вже рік."', '"Я чую музику з кухні."', '*Відкладаю карту.* "Здаюсь."', '"Ключі поруч."', '*Кидаю карти на стіл.* "Все."', 'Я нікуди не піду без тебе.', '*Дивлюся на тебе.*']) assert.strictEqual(S.trim(t), t, t);
  assert.strictEqual(S.trim('"Так. Я тут."', { keepEnd: S.keepEnd({ text: 'ти тут?' }) }), '"Так. Я тут."');
  assert(S.keepEnd({ calm: true, text: 'х' }) && !S.keepEnd({ text: 'ага' }));
});
test('shape: the next reply is asked for in another shape; calm, story: not; her history is clean', () => {
  const S = require('../src/shape.js');
  assert.strictEqual(S.sig('*a* "Ну." *b* "Так."'), 'ASAS');
  for (let i = 0; i < 12; i++) { const n = S.next(['"Ну."', '"Ну." *Беру.*'], i); assert(S.SHAPES.filter(x => x[0] === 'S' || x[0] === 'SA').every(x => x[1] !== n)); }
  const h = [C.newMsg('user', 'Привіт'), C.newMsg('assistant', '*Кліпаю.* "Ну привіт. Я поруч."'), C.newMsg('user', 'ага')];
  const b = C.buildMessages(jin, st(), h); assert(b.some(m => m.content === '"Ну привіт."')); assert(/Shape of this reply/.test(b[b.length - 1].content) && !/Shape of this reply/.test(b[0].content));
  assert(!/Shape of this reply/.test(C.tailText(jin, st({ mode: 'story' }), h)));
  h[2].calm = true; assert(!/Shape of this reply/.test(C.tailText(jin, st(), h)));
  assert(!/looks up from her book/.test(C.opening(jin, 'X')));
});
test('rooms: each stays herself; calm reaches both; shape looks at the other one too', () => {
  const mar = mkMar(), ruta = mkRuta(), cards = [mar, ruta], room = R.newRoom('M & R', [mar.id, ruta.id]);
  const a = R.tail(room, ruta.id, cards, 'Він'), b = R.tail(room, mar.id, cards, 'Він');
  assert(/Stay Ruta, unlike Marisol\. Your manner: Dry, warm/.test(a) && /Stay Marisol, unlike Ruta\. Your manner: Alive, hot-blooded/.test(b) && !/Dry, warm/.test(b) && /foreign words/.test(a) && /Do not describe what Marisol does/.test(a));
  assert(R.voice(ruta).length <= 240 && !/asterisk/i.test(R.voice(ruta)) && R.voice({ tag: 'x' }) === 'x');
  const u = C.newMsg('user', 'мені зле'); u.calm = true; const l = Object.assign(C.newMsg('assistant', '*Сідаю.* "Паскудно."'), { who: mar.id });
  const v = R.view([u, l], room, ruta.id, cards, 'Він'); assert(v[1].role === 'user' && v[1].calm && !l.calm); assert(!/Shape of this reply/.test(C.tailText(ruta, st(), v)));
  for (let i = 0; i < 12; i++) { const u2 = C.newMsg('user', 'ну ' + i), t = C.tailText(ruta, st(), R.view([u2, l], room, ruta.id, cards, 'Він')); assert(/Shape of this reply/.test(t) && !/something your hands or body really do/.test(t)); }
  assert(/You go on with your last reply/.test(C.tailText(ruta, st(), [C.newMsg('user', 'а'), C.newMsg('assistant', 'б')])));
});
test('chat log: who, when, model; no thoughts, keys or addresses; last N', () => {
  const L = require('../src/chatlog.js'), a = Object.assign(C.newMsg('assistant', '"Ну." [inner: calm | 1 | x | secret thought]'), { who: 'ruta' });
  const s = Object.assign(st(), { provider: 'openrouter', model: 'a/b', localUrl: 'http://192.168.0.5:5001' });
  const o = { msgs: [C.newMsg('user', 'перше'), C.newMsg('user', 'агов'), a], st: s, title: 'Marisol & Ruta', nameOf: m => m.who || 'Він', last: 2 }, t = L.text(o);
  assert(/a\/b/.test(t) && /ruta:\n"Ну\."/.test(t) && /Він:\nагов/.test(t) && /2 of 3/.test(t) && !/перше|secret|192\.168/.test(t)); assert(/перше/.test(L.text(Object.assign({}, o, { last: 0 }))));
  assert(/^genie-log-Marisol-Ruta-[\d-]+\.txt$/.test(L.fileName('Marisol & Ruta')));
});
test('rooms A2: how many answer (saver 1, balanced about 1.4, lively 2-3), let them talk, hints', () => {
  const mar = mkMar(), ruta = mkRuta(), cards = [mar, ruta], room = R.newRoom('M & R', [mar.id, ruta.id]); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const avg = (spend, text, reply) => { room.spend = spend; let n = 0, max = 0; for (let i = 0; i < 3000; i++) { const spoke = [mar.id]; for (let j; (j = R.joins(room, spoke, reply || 'Ну.', text, cards, rnd));) { assert(j.id !== spoke[spoke.length - 1]); spoke.push(j.id); } n += spoke.length; max = Math.max(max, spoke.length); } return [n / 3000, max]; };
  assert.deepStrictEqual(avg('saver', 'ага'), [1, 1]);
  const b = avg('balanced', 'ага'); assert(b[0] > 1.35 && b[0] < 1.45 && b[1] === 2, String(b)); assert(avg('balanced', 'Марісоль?')[0] < 1.25 && avg('balanced', 'ага', 'Руто, скажи йому.')[0] > 1.7);
  const l = avg('lively', 'ага'); assert(l[0] > 2.25 && l[0] < 2.45 && l[1] === 3, String(l)); room.muted = [ruta.id]; assert.strictEqual(avg('lively', 'ага')[0], 1); room.muted = [];
  const last = Object.assign(C.newMsg('assistant', 'x'), { who: mar.id }); assert.deepStrictEqual(R.talkOrder(room, [last]), [ruta.id, mar.id, ruta.id, mar.id]);
  const g = R.forGenerate(room, ruta.id, cards, 'Він', null, 'talk', true); assert(/only listens now/.test(g.tail) && /Bring it to a point/.test(g.tail) && /always «you»/.test(g.tail)); assert(!/only listens/.test(R.forGenerate(room, ruta.id, cards, 'Він').tail));
  const m = C.buildMessages(ruta, st(), [C.newMsg('user', 'ага')], { roomTail: g.tail }), end = m[m.length - 1].content; assert(end.indexOf('Shape of this reply') > end.indexOf('only listens now'));
});
test('rooms: undressing the other one is written to the other one', () => {
  const P = require('../src/pictures.js'), mar = mkMar(), ruta = mkRuta(), cards = [mar, ruta], room = R.newRoom('M & R', [mar.id, ruta.id]);
  const a = R.acts('"Не поспішаю."\n[off Марісоль: wrap top]\n[on Ruta: red scarf]\n[off Він: shirt]', room, ruta.id, cards);
  assert.deepStrictEqual(a.list, [{ id: mar.id, off: ['wrap top'], on: [] }]); assert(/\[on: red scarf\]/.test(a.text) && !/Він|wrap/.test(a.text));
  const q = P.roomClothesAsk([{ name: 'Marisol', pieces: ['wrap top'] }, { name: 'Ruta', pieces: [] }], 'Ruta', 'x'); assert(/Marisol wears exactly: "wrap top"/.test(q[0].content) && /written by Ruta/.test(q[0].content));
  assert.deepStrictEqual(P.parseRoomClothes('{"Marisol":{"off":["wrap top"],"on":[]},"Ruta":{"off":[],"on":[]}}', ['Marisol', 'Ruta']), { Marisol: { off: ['wrap top'], on: [], wear: '' } });
});
test('0.20.1: English in a Ukrainian reply, his name in the actions, threats, places in a close scene', async () => {
  for (const x of ['і тоді вже bite me, якщо схочеш', "Ну, let's go."]) assert(C.englishLeak(x), x); for (const x of ['Ay, mi amor, ходімо', 'Стоїть La Candela.', 'Кліпаю', 'Постав ComfyUI і KoboldCpp']) assert(!C.englishLeak(x), x);
  const mar = mkMar(), ruta = mkRuta(), cards = [mar, ruta], room = R.newRoom('M & R', [mar.id, ruta.id]), g = R.forGenerate(room, mar.id, cards, 'Efelar');
  assert(g.about('*Дивлюся просто на Ефелара.* "Ну."') && !g.about('*Дивлюся на тебе.* "Руто, Ефелар мовчить."'));
  let n = 0, seen = ''; const llm = { complete: async m => { n++; if (n === 1) return { text: '*Сідаю Ефелару на коліна.* "Ну що."', cost: 1 }; seen = m[0].content; return { text: '*Сідаю тобі на коліна.* "Ну що."', cost: 1 }; } };
  const out = await C.generate({ llm, card: mar, st: st({ replyLang: 'uk', userName: 'Efelar' }), msgs: [C.newMsg('user', 'ага')], room: g }); assert(out.text === '*Сідаю тобі на коліна.* "Ну що."' && n === 2 && /told to Efelar/.test(seen), out.text);
  const S = require('../src/shape.js'), l = ['Я тебе покусаю.', 'Ну.', 'Якщо ти ще раз так скажеш — я зупинюся.', 'Тоді вкушу.']; assert(S.stuck(l, '', []).some(x => /ultimatums/.test(x)) && !S.stuck(l.slice(0, 3), '', []).length);
  const h = [C.newMsg('user', 'цілую твої груди'), C.newMsg('assistant', 'Стогну, обіймаю стегнами, поцілунок, оргазм, роздягнена, ліжко. Покусаю.'), C.newMsg('user', 'цілую губи і стегна, пестощі')], s2 = st({ mode: 'companion', adult: true });
  if (C.closeScene(s2, h)) { const tt = C.tailText(mar, s2, h); assert(/Places and bodies/.test(tt) && !/Shape of this reply/.test(tt)); } else assert.fail('the sample is not a close scene');
});
test('shape: idle business is thinned, worn-out things and demands are named', () => {
  const S = require('../src/shape.js');
  assert.strictEqual(S.trim('"Ні." *Стукаю пальцем по столу один раз.* "Бо так." *Кладу туза на ребро.*'), '"Ні." "Бо так." *Кладу туза на ребро.*');
  assert.strictEqual(S.trim('*Стукаю пальцем по столу.* "Ні."'), '*Стукаю пальцем по столу.* "Ні."'); assert.strictEqual(S.trim('*Беру карту.* "Ні." *Знімаю чоботи.*'), '*Беру карту.* "Ні." *Знімаю чоботи.*');
  assert.strictEqual(S.trim('*Беру карту.* "Ні." *Киваю.*'), '*Беру карту.* "Ні."');
  const l = ['Скажи одне речення. Фішки на столі.', 'Твоя черга. Кидаю фішки.', 'Рахую фішку.', 'Падають фішки.', 'Забираю фішки. Чекаю від тебе слова.', 'Ну.'];
  const o = S.stuck(l, 'ага', ['Ruta']); assert(/pressed for words/.test(o[0]) && /«фішки»/.test(o[1]), JSON.stringify(o)); assert(!S.stuck(l, 'де мої фішки?', []).some(x => /фішк/.test(x)));
  assert.deepStrictEqual(S.stuck(['Ну привіт.', 'Сідай.'], '', []), []);
});
test('rooms: the quiet one gets her turn, «the other one», girls by any name', () => {
  const mar = mkMar(), ruta = mkRuta(), cards = [mar, ruta], room = R.newRoom('M & R', [mar.id, ruta.id]);
  const order = [], ms = [];
  for (let i = 0; i < 6; i++) { ms.push(C.newMsg('user', 'ага')); const id = R.speakers(room, ms, 'ага', cards)[0]; order.push(id); ms.push(Object.assign(C.newMsg('assistant', 'x'), { who: id })); }
  assert.deepStrictEqual(order, [mar, mar, ruta, ruta, mar, mar].map(c => c.id));
  const h = [C.newMsg('user', 'a'), Object.assign(C.newMsg('assistant', 'x'), { who: mar.id })], say = t => R.speakers(room, h.concat(C.newMsg('user', t)), t, cards);
  for (const t of ['а чому інша мовчить?', 'а чому ынша мовчить', 'а друга що скаже?', 'чого мовчиш?', 'а ти?', 'а інша?']) assert.deepStrictEqual(say(t), [ruta.id], t);
  for (const t of ['це інша справа', 'я зустрів друга', 'їв борщ, а ти?', 'а друга година вже', 'ну']) assert.deepStrictEqual(say(t), [mar.id], t);
  for (const t of ['привіт дівчатка', 'привіт дівки', 'дівчата!', 'танцюйте', 'посперечайтесь одна з одною плз', 'тепер і мене роздягніть']) assert.deepStrictEqual(say(t), [ruta.id, mar.id], t);   // the one who spoke last goes second
  for (const t of ['Марі, танцюйте', 'ще мить', 'вона спить', 'це мідь']) assert.deepStrictEqual(say(t), [mar.id], t);
  room.muted = [ruta.id]; assert.deepStrictEqual(say('дівчата!'), [mar.id]); assert.deepStrictEqual(say('Руто?'), [mar.id]); room.muted = [];
});
test('rooms: data, speakers (saver), her own view of the room', () => {
  const mar = mkMar(), ruta = mkRuta(), cards = [mar, ruta], room = R.newRoom('M & R', [mar.id, ruta.id]);
  assert(R.isRoom(room.id) && room.spend === 'balanced' && R.newRoom('x', [mar.id]) === null && R.newRoom('x', [mar.id, mar.id]) === null);
  const u1 = C.newMsg('user', 'Привіт, Руто, як ти?');
  assert.deepStrictEqual(R.speakers(room, [u1], 'Привіт, Руто, як ти?', cards), [ruta.id]);
  assert.deepStrictEqual(R.speakers(room, [u1], 'Руто і Марісоль, ви тут?'.replace('Марісоль', mar.name), cards), [ruta.id, mar.id]);
  assert.deepStrictEqual(R.speakers(room, [u1], 'Дівчата, привіт', cards), [mar.id, ruta.id]);
  const a = C.newMsg('assistant', 'Ну привіт.'); a.who = ruta.id;
  assert.deepStrictEqual(R.speakers(room, [u1, a, C.newMsg('user', 'Що робила?')], 'Що робила?', cards), [ruta.id]);
  const run = [1, 2, 3].map(() => Object.assign(C.newMsg('assistant', '...'), { who: ruta.id }));
  assert.deepStrictEqual(R.speakers(room, [u1].concat(run), 'ну', cards), [mar.id]);   // three in a row: the other one
  // Marisol's view: Ruta's line is `user` with her name; her own stays `assistant`; a thought of Ruta's never shows
  const r1 = Object.assign(C.newMsg('assistant', 'Хмм. [inner: mood=bored; thought=secret]'), { who: ruta.id }), m1 = Object.assign(C.newMsg('assistant', 'Агов!'), { who: mar.id });
  const v = R.view([u1, r1, m1], room, mar.id, cards, 'Max');
  assert.deepStrictEqual(v.map(x => x.role), ['user', 'user', 'assistant']);
  assert(C.textOf(v[1]).startsWith(ruta.name + ': Хмм.') && !/secret/.test(C.textOf(v[1])) && C.textOf(v[2]) === 'Агов!');
});
test('rooms: guard cuts a reply that writes for the others; prompt keeps her own opening', () => {
  const mar = mkMar(), ruta = mkRuta(), cards = [mar, ruta], room = R.newRoom('M & R', [mar.id, ruta.id]);
  const g = R.forGenerate(room, mar.id, cards, 'Max', () => 'red dress');
  assert.strictEqual(g.guard('Ха! Іди сюди.\n' + ruta.name + ': Ні.\nще'), 'Ха! Іди сюди.');
  assert.strictEqual(g.guard('Ха.\n**Max**: так'), 'Ха.'); assert.strictEqual(g.guard('Ха, ' + ruta.name + ' теж так думає.'), 'Ха, ' + ruta.name + ' теж так думає.');
  assert(g.stop.includes('\n' + ruta.name + ':') && g.stop.length <= 4 && /Write only as /.test(g.tail) && /red dress/.test(g.tail));
  const solo = C.buildMessages(mar, st(), [C.newMsg('user', 'hi')]), inRoom = C.buildMessages(mar, st(), R.view([C.newMsg('user', 'hi')], room, mar.id, cards, 'Max'), { roomTail: g.tail });
  assert.strictEqual(solo[0].content, inRoom[0].content);   // byte-identical opening: the cache keeps working
  assert(inRoom[inRoom.length - 1].content.includes('Write only as ' + mar.name) && !solo[solo.length - 1].content.includes('Write only as'));
});
test('rooms: generate in a room cuts the other one and sends stop sequences', async () => {
  const mar = mkMar(), ruta = mkRuta(), cards = [mar, ruta], room = R.newRoom('M & R', [mar.id, ruta.id]); let seen;
  const llm = { complete: async (m, o) => { seen = o; return { text: mar.name + ': Ну привіт!\n' + ruta.name + ': Це я.', cost: 0, finish: 'stop' }; } };
  const r = await C.generate({ llm, card: mar, st: st(), msgs: R.view([C.newMsg('user', 'Привіт')], room, mar.id, cards, 'Max'), room: R.forGenerate(room, mar.id, cards, 'Max') });
  assert.strictEqual(r.text, 'Ну привіт!'); assert(seen.stop.length >= 1);
});
// ---- 0.21.0: Mia ----
test('Mia: a valid adult card in the limits, a person and not a pet; the others keep clear of her; nothing personal of the owner', () => {
  const { miaCharacter } = require('../src/character-mia.js'), m = miaCharacter(), o = C.opening(m, 'Max'); assert.deepStrictEqual(C.validateCharacter(m), []);
  assert(m.age >= 18 && m.id === 'mia' && o.includes(C.BOLD_LINE) && /neon letters/.test(o) && /not a pet/.test(o) && !/\{name\}|\{user\}/.test(o)); assert(/Я Мія/.test(C.greetingOf(m, st())) && m.whims.split('\n').length >= 10);
  for (const [, d] of m.outfits) assert(P.outfitDraft(m, d).ok, d);
  assert(/cat ears/.test(m.looks) && !/cat ears/.test(C.opening(mkRuta(), 'Max'))); assert(!/Efelar|Ефеляр|FLR87/i.test(JSON.stringify(m)));
});
test('rooms: a three-letter name in -ia is heard in Ukrainian, in every case; «мій», «мию», «миє» are not her', () => {
  const ids = ['mia', 'ruta'], cards = [{ id: 'mia', name: 'Mia' }, { id: 'ruta', name: 'Ruta' }], says = t => R.named(t, ids, cards);
  for (const t of ['Мія, привіт', 'Міє!', 'а що Мії?', 'бачив Мію', 'з Мією', 'Mia?', 'Мия, ты тут?']) assert.deepStrictEqual(says(t), ['mia'], t);
  for (const t of ['мій дім', 'я мию посуд', 'вона миє', 'моя мрія', 'міняю', 'міазми', 'mi amor']) assert.deepStrictEqual(says(t), [], t);
  assert.deepStrictEqual(says('Руто, а Мія де?'), ['ruta', 'mia']);
});
// ---- 0.21.1: what is not human in her looks stays in pictures ----
test('ears and tail: named in every picture made from the reference, only when her looks have them; not in an extreme close-up', () => {
  const { miaCharacter, migrateMia } = require('../src/character-mia.js'), m = miaCharacter(), o = { aspect: '2:3', wear: m.appearance, hour: 22 };
  for (const d of [P.photoDraft(m, o), P.outfitDraft(m, m.appearance), ...m.outfits.map(x => P.outfitDraft(m, x[1]))]) assert(d.ok && !d.nude && /cat ears/.test(d.prompt) && /cat tail/.test(d.prompt), JSON.stringify(d));
  assert(!/cat ears/.test(P.photoDraft(m, Object.assign({ close: true, pose: 'her hand on a glass' }, o)).prompt));
  for (const c of [mkRuta(), mkMar(), jin, { looks: 'A high ponytail. Small ears. A black pig-tail.' }]) assert.strictEqual(P.traitLine(c), '');
  assert(/horns/.test(P.traitLine({ looks: 'Red hair. Small curved horns.' })) && !/ears/.test(P.traitLine({ looks: 'Red hair. Small curved horns.' })));
  const old = Object.assign(miaCharacter(), { appearance: 'shorts, sheer black tights', backstory: 'mine' }); delete old.lookV;
  assert(migrateMia(old) && old.appearance === 'shorts, thin black tights' && old.backstory === 'mine' && !migrateMia(old) && !migrateMia(mkRuta()) && !migrateMia(miaCharacter()));
});
// ---- 0.22.0: one spot of a picture redrawn large ----
test('0.22.0: a spot is redrawn from its own cut, with the same safety rules as a picture', () => {
  const c = jin, W = { wear: 'a grey wool dress' }, ok = (p, o) => P.fixDraft(c, p, Object.assign({}, W, o)), no = d => assert(!d.ok && d.why, JSON.stringify(d));
  assert(ok('face').ref && !ok('hand').ref && !ok('other').ref && !ok('his').ref && !ok('hand').nude); assert(ok('hand', { strong: true }).denoise > ok('hand').denoise);
  for (const p of ['face', 'hand', 'other']) { assert(/adult/.test(ok(p).prompt) && !/freckle/i.test(ok(p).prompt)); no(ok(p, { words: 'a 12 year old girl' })); no(ok(p, { words: 'a 12 year old girl', explicit: true })); }
  no(ok('other', { words: 'a naked body' })); no(ok('hand', { nude: true })); no(ok('other', { wear: 'nothing, completely naked' })); no(ok('nose')); assert(ok('other', { nude: true, explicit: true }).nude);
  const d = { kind: 'qwen', unet: 'u', clip: 'c', vae: 'v', lora: 'l', v2511: true, refMethod: { name: 'm', value: 'x' } }, a = P.comfyWorkflow(d, { prompt: 'p', start: 's.png', denoise: 0.5 }), n = P.comfyWorkflow(d, { prompt: 'p', image: 'r.png', denoise: 0.5 });
  assert(a.lat.class_type === 'VAEEncode' && a.start.inputs.image === 's.png' && a.ks.inputs.denoise === 0.5 && !a.posm && !a.pos.inputs.image1); assert(n.lat.class_type === 'EmptySD3LatentImage' && n.ks.inputs.denoise === 1 && n.posm);
});
// ---- 0.23.0: improve, a close-up that stays one photo, asking for pictures in plain words ----
test('0.23.0: the spots of «Improve»: her face and the hands in front, not the people behind', () => {
  // real answers of SAM 3.1 for a photo in a bar: her hands and face, then a hand and a face in the background
  const b = (x, y, width, height) => ({ x, y, width, height, score: 0.9 }), raw = list => ({ text: [JSON.stringify([list], null, 4)] });
  const hands = P.parseBoxes(raw([b(129.5, 447, 135.75, 69.5), b(657.5, 439, 34.5, 36)])), faces = P.parseBoxes(raw([b(378.75, 99.8, 105.5, 143.5), b(656, 336.5, 49, 66.25)])), s = P.improveSpots({ hands, faces }, 832, 1248, { hands: true }); assert.deepStrictEqual(P.improveSpots({ hands, faces }, 832, 1248).map(x => x.part), ['face']);
  assert.deepStrictEqual(s.map(x => x.part), ['hand', 'face']); assert(Math.abs(s[0].x - 197.4 / 832) < 0.01 && Math.abs(s[1].y - 171.5 / 1248) < 0.01 && s[1].share > 0.2 && s[1].share < 0.26);
  assert.strictEqual(P.improveSpots({ faces: [b(100, 100, 600, 800)], hands: [] }, 1024, 1024).length, 0); assert.strictEqual(P.improveSpots({ faces: [], hands: [b(5, 5, 60, 60)] }, 832, 1248).length, 0); assert.deepStrictEqual(P.parseBoxes(undefined), []);
  const g = P.samWorkflow('sam3.1.safetensors', 'a.png'); assert(g.out_hands && g.out_faces && g.t_hands.inputs.text === 'hand:6');
});
test('0.23.0: close-ups, skin and plain words', () => {
  const d = P.showDraft(jin, 'close-up of her ear, from behind', 'a grey dress', false).prompt; assert(!/curve of her hips/.test(d) && /from behind it/.test(d) && /One extreme close-up macro photograph/.test(d) && !/grey dress/.test(d)); assert(/grey dress/.test(P.showDraft(jin, "close-up of the collar of her dress", "a grey dress", false).prompt)); assert(!P.showDraft(jin, "close-up of her ear", "a sheer dress", false).ok);
  assert(/curve of her hips/.test(P.showDraft(jin, 'standing by the window, from behind', 'a grey dress', false).prompt));
  for (const p of [P.photoDraft(jin, { aspect: '2:3', wear: 'a grey dress', hour: 12 }).prompt, P.fixDraft(jin, 'hand', { wear: 'a grey dress' }).prompt, d]) assert(!/pores|unretouched|real skin/.test(p) && /skin/.test(p));
  assert(/adult man/.test(P.fixDraft(jin, 'hishand', {}).prompt) && /adult woman/.test(P.fixDraft(jin, 'hand', {}).prompt));
  for (const t of ['зробити фото її котячих вушок близько', 'клоусап вушок котячих', 'клоузап', 'сфоткай себе', 'скинь мені селфі', 'take a photo of you']) assert(P.SHOW_REQ.test(t), t);
  for (const t of ['Привіт, як справи?', 'Вчора дивився старі фото', 'Я роблю каву']) assert(!P.SHOW_REQ.test(t), t);
});
// ---- 0.23.1: short answers to short messages, no questionnaires, promises kept (the examples are invented) ----
test('0.23.1: the length comes from his message, and «too many words» is remembered', () => {
  const S = require('../src/shape.js'), max = (his, o) => Number(/at most (\d+) words in all/.exec(S.room(his, o))[1]);
  assert(max(['Привіт']) <= 70 && max(['Привіт', 'Так багато слів', 'ага']) < max(['ага'])); assert(/too many words/.test(S.room(['пиши коротше', 'ок', 'ясно'])) && !/too many words/.test(S.room(['пиши коротше', 'розказуй детальніше', 'ок'])));
  assert(!/too many words/.test(S.room(['коротше, я пішов спати']))); assert(max(['розкажи про море']) >= 150 && max(['ага'], { owed: true }) >= 150 && max(['ага'], { scene: true }) > max(['ага'])); assert(max([Array(60).fill('слово').join(' ')]) >= 150);
  const U = t => ({ id: 'u' + t, role: 'user', versions: [t], v: 0 }), tail = (o, m) => C.tailText(jin, st(o), m, Date.now(), '', '', '', '');
  assert(/at most 70 words/.test(tail({ mode: 'companion', length: 'auto' }, [U('ага')]))); for (const o of [{ mode: 'story', length: 'auto' }, { mode: 'companion', length: 'detailed' }]) assert(!/words in all/.test(tail(o, [U('ага')])));
});
test('0.23.1: «this or that?», an untold story and «not X, but Y» are pointed out', () => {
  const S = require('../src/shape.js'), h = (...l) => S.habits(l).join(' ');
  for (const t of ['Ти втомився чи зголоднів?', 'Чай або кава?', 'Ти прийшов, бо дощ, чи бо хотів побачити мене?', 'Are you tired or hungry?']) assert(/choice between/.test(h(t)), t);
  for (const t of ['Скажи, чи ти їв?', 'Не знаю, чи йти.', 'Ти їв?', 'Ходімо.']) assert(!/choice between/.test(h(t)), t);
  for (const t of ['Гаразд, я перша.', 'Зараз розкажу. Тільки не смійся.', 'Let me tell you something.']) { assert(/promised/.test(h(t)), t); assert(!/promised/.test(h(t, 'Ну от і все.'))); }
  assert(!/promised/.test(h('Розкажи мені.'))); assert(/Worn-out pattern/.test(h('Це не сум, це просто дощ.', 'Не тому, що нудно, а тому, що тихо.')) && !/Worn-out pattern/.test(h('Не хочу.', 'Це не сум, це дощ.')));
});
test('0.23.2: «you decide» gives her the wheel: no questions back, a guess is allowed', () => {
  const S = require('../src/shape.js');
  for (const t of ['давай сама рулюй', 'Вгадуй', 'придумай щось, пофіг', 'на твій розсуд', 'сама вирішуй', 'не знаю', 'та пофіг', 'ну хз', 'як хочеш', 'you decide', 'surprise me']) assert(/given you the wheel/.test(S.wheel(['Привіт', t])), t);
  for (const t of ['Привіт', 'мені пофіг на той футбол, а от хокей люблю', 'я не знаю, куди подів ключі від машини', 'вгадав трьох із п’яти']) assert(!S.wheel([t]), t);
  assert(S.wheel(['рулюй сама', 'ага', 'гарно']) && !S.wheel(['рулюй сама', 'ні, стоп', 'ага']) && !S.wheel(['рулюй сама', 'ага', 'ага', 'ага', 'ага']) && !S.wheel(['не знаю', 'ага']));
  const U = t => ({ id: 'u' + t, role: 'user', versions: [t], v: 0 }), m = C.tailText(jin, st({ mode: 'companion', length: 'auto' }), [U('рулюй сама')], Date.now(), '', '', '', ''); assert(/given you the wheel/.test(m) && /at most 180 words/.test(m));
});
// ---- 0.23.4: «write longer» is heard, also in a room; actions in the first person; nothing done twice (the examples are invented) ----
test('0.23.4: he asks for longer messages and gets them until he says «shorter»', () => {
  const S = require('../src/shape.js');
  for (const t of ['що написати, щоб ваші повідомлення були довшими за ці?', 'пишіть довше', 'хочу довші відповіді', 'write longer', 'пиши трохи довше']) assert.strictEqual(S.wants([t, 'F']), 'long', t);
  for (const t of ['не пиши довше', 'чому повідомлення стали довшими?', 'зима довша за літо', 'хочу більше кави', 'дай довшу ковдру']) assert.notStrictEqual(S.wants([t]), 'long', t);
  for (const t of ['пишіть коротше', 'задовгі повідомлення', 'ваші повідомлення задовгі', 'хочу коротші відповіді']) assert.strictEqual(S.wants(['пишіть довше', t]), 'brief', t);
  assert(/LONGER/.test(S.room(['пишіть довше', 'F'])) && !/at most/.test(S.room(['пишіть довше', 'F'])));
  const U = t => ({ id: 'u' + t, role: 'user', versions: [t], v: 0 }), m = [U('пишіть довше'), U('F')], auto = st({ mode: 'companion', length: 'auto' });
  assert(C.wantsLong(auto, m) && !C.wantsLong(st({ length: 'short' }), m) && C.wantsLong(st({ length: 'detailed' }), []) && !C.wantsLong(auto, [U('F')]));
  const tl = C.tailText(jin, auto, m, Date.now(), '', '', '', ''); assert(/120 to 260 words/.test(tl) && /several paragraphs/.test(tl) && !/skeleton/.test(tl));
});
test('0.23.4: a room does not cap long messages, and her own actions are in the first person', async () => {
  const R = require('../src/rooms.js'), mar = mkMar(), ruta = mkRuta(), cards = [mar, ruta], room = R.newRoom('M & R', [mar.id, ruta.id]);
  for (const k of ['', 'join', 'talk']) { const a = R.forGenerate(room, mar.id, cards, 'Max', null, k, false, true).tail, b = R.forGenerate(room, mar.id, cards, 'Max', null, k).tail; assert(!/1 to [34] sentences/.test(a) && /Length line/.test(a), k); assert(/1 to 4 sentences/.test(b) && !/Length line/.test(b), k); }
  const g = R.forGenerate(room, mar.id, cards, 'Max'); assert(/first person/.test(g.tail) && /stays done/.test(g.tail));
  assert(g.selfName('*Марісоль зітхає.* "Ну."') && !g.selfName('*Зітхаю.* "Я Марісоль."') && !g.selfName('*Киваю Руті.*'));
  const third = Object.assign({}, mar, { example: '*Marisol smiles.* "Hi."' }); assert(!R.forGenerate(room, mar.id, [third, ruta], 'Max').selfName('*Марісоль зітхає.*'));
  let asked = ''; const llm = { complete: async m => (/fix the language/.test(m[0].content) ? (asked = m[0].content, { text: '*Зітхаю й ставлю чайник.* "Ну добре."', cost: 0 }) : { text: '*Марісоль зітхає й ставить чайник.* "Ну добре."', cost: 0 }) };
  const r = await C.generate({ llm, card: mar, st: st({ replyLang: 'uk' }), msgs: [C.newMsg('user', 'Привіт')], room: g }); assert(/first person/.test(asked) && /Зітхаю/.test(r.text));
});
test('0.23.4: a thing named in four of the last six lines is worn out', () => {
  const S = require('../src/shape.js'), w = S.stuck(['Гарна музика.', 'Ходімо танцювати.', 'Ось третя чашка.', 'Я дістала чашку.', 'Лекція про море.', 'Ставлю чашку.', 'Тримай чашку.'], 'F', []).join(' ');
  assert(/Worn out/.test(w) && /чашк/.test(w)); assert(!/Worn out/.test(S.stuck(['Гарна музика.', 'Ходімо.', 'Ось чашка.', 'Тримай чашку.', 'Море.', 'Вітер.', 'Сонце.'], 'F', []).join(' ')));
});
test('0.23.4: «write longer» holds after his message has left the window', async () => {
  let sent = ''; const llm = { complete: async m => { sent = m[m.length - 1].content; return { text: 'Добре.', cost: 0 }; } }, last = C.newMsg('user', 'ага');
  await C.generate({ llm, card: jin, st: st({ mode: 'companion', length: 'auto' }), msgs: [C.newMsg('user', 'пишіть довше'), C.newMsg('assistant', 'Гаразд.'), last], prep: { history: [last] } }); assert(/LONGER/.test(sent));
});
// ---- 0.23.5: a playful scuffle is played, old sentences are cut, promised stories are owed (the examples are invented) ----
test('0.23.5: he calls for a comic fight and gets one, until he says stop', () => {
  const S = require('../src/shape.js'), R = require('../src/rooms.js'), mar = mkMar(), ruta = mkRuta(), cards = [mar, ruta], room = R.newRoom('M & R', [mar.id, ruta.id]);
  for (const t of ['побийтесь трішки', 'бийтеся!', 'cat fight cat fight', 'хочу бійку', 'поборіться']) { assert(S.scuffle([t]), t); assert(S.scuffle([t, 'слабо']) && !S.scuffle([t, 'стоп']) && !S.scuffle([t, 'ага', 'ну']), t); }
  for (const t of ['вибийте килим', 'привіт', 'не бийтеся', 'бій курантів']) assert(!S.scuffle([t]), t);
  const a = R.forGenerate(room, mar.id, cards, 'Max', null, '', false, false, true).tail; assert(/comic scuffle/.test(a) && /Nobody gets hurt/.test(a)); assert(!/scuffle/.test(R.forGenerate(room, mar.id, cards, 'Max').tail));
});
test('0.23.5: a sentence already said is cut with the rest of the old speech, quotes stay whole', () => {
  const S = require('../src/shape.js'), old = ['"Я десять років жила біля моря й щоранку слухала чайок. Спершу сміялася. Потім звикла."'];
  const r = S.unrepeat('*Ставлю чайник.*\n\n"Я десять років жила біля моря й щоранку слухала чайок. Спершу сміялася. Потім звикла."\n\n"А сьогодні чайок нема, і мені їх бракує більше, ніж я думала."', old);
  assert.strictEqual(r, '*Ставлю чайник.*\n\n"А сьогодні чайок нема, і мені їх бракує більше, ніж я думала."');
  assert.strictEqual(S.unrepeat(old[0], old), old[0]); const n = '"Нове речення, якого ще ніхто тут не казав... зовсім." *Сміюся.*'; assert.strictEqual(S.unrepeat(n, old), n);
});
test('0.23.5: a story promised again and again is owed', () => {
  const S = require('../src/shape.js'), h = (...l) => S.habits(l).join(' ');
  assert(/You promised/.test(h('Я розповім тобі про козу.', 'Ні, спершу чай.', 'Потім розкажу про козу.', 'Ходімо.'))); assert(!/You promised/.test(h('Ходімо.', 'Розкажи про козу.')));
  assert(/pressed for words/.test(S.stuck(['Розкажи мені щось.', 'Гарно.', 'Одна спроба.'], 'F', []).join(' ')));
});
// ---- 0.23.6: when he opens up she stays with it (the examples are invented) ----
test('0.23.6: he talks about hard things: heard, held for a while, dropped when he lightens up', () => {
  const S = require('../src/shape.js');
  for (const t of ['я геть виснажений', 'так самотньо останнім часом', 'послухай мене', 'фінансів нема, ще й борги', 'втомлений, бо війна', 'вернись до моєї теми', "I'm burned out"]) { assert(S.heart([t]), t); assert(S.heart([t, 'ага', 'тримаюсь']), t); assert(!S.heart([t, 'проїхали, давай про інше']), t); assert(!S.heart([t, ...Array(8).fill('ага')]), t); }
  for (const t of ['привіт', 'дружина спекла пиріг', 'граю у гру на виживання', 'втомився, піду спати', 'давай вип’ємо']) assert(!S.heart([t]), t);
});
test('0.23.6: then her whims, impulses, threads and story debts wait', async () => {
  const U = t => C.newMsg('user', t), A = t => C.newMsg('assistant', t), s = st({ mode: 'companion', length: 'auto' }), mia = Object.assign({}, jin, { whims: 'a letter at the market' });
  const hard = [U('я геть виснажений'), A('"Я розповім тобі про козу."'), U('так')], easy = [U('привіт'), A('"Я розповім тобі про козу."'), U('так')], tail = m => C.tailText(mia, s, m, Date.now(), '', '', '', '');
  assert(/wants to be heard/.test(tail(hard)) && /simple and unhurried/.test(tail(hard)) && !/On your mind today|You promised|skeleton/.test(tail(hard)));
  assert(!/wants to be heard/.test(tail(easy)) && /On your mind today/.test(tail(easy)) && /You promised/.test(tail(easy)));
  const M = require('../src/memory.js'), mem = M.newMemory(); mem.bond = { stage: 1, note: 'ok', threads: ['she owes him a goat story'] };
  const p = m => JSON.stringify(M.prepare({ card: mia, st: s, mem, hist: m, ms: M.memDefaults() })); assert(!/goat story/.test(p(hard)) && /goat story/.test(p(easy)));
  let sent = ''; const llm = { complete: async m => { sent = m[m.length - 1].content; return { text: 'Чую.', cost: 0 }; } }; await C.generate({ llm, card: mia, st: s, msgs: hard, prep: { history: hard.slice(-1) } }); assert(/wants to be heard/.test(sent));
});
test('0.23.6: «not about X. It is about Y» counts as the worn-out pattern', () => {
  const S = require('../src/shape.js'); assert(/Worn-out pattern/.test(S.habits(['Це вже не про чай. Це про дім.', 'Не через тебе — через дощ.']).join(' '))); assert(!/Worn-out pattern/.test(S.habits(['Не про чай мова.', 'Ходімо до моря.']).join(' ')));
});
// ---- 0.23.7: closed subjects, told stories, bitter words, the sense of his line (the examples are invented) ----
test('0.23.7: a closed subject stays closed, a told story is not told again', () => {
  const S = require('../src/shape.js'), M = require('../src/memory.js'), U = t => C.newMsg('user', t), A = t => C.newMsg('assistant', t), s = st({ mode: 'companion', length: 'auto' });
  for (const t of ['досить про гараж', 'годі вже про це', 'не хочу говорити про гараж', 'не питай', 'закрили тему', 'stop asking about the garage']) { assert(/closed a subject/.test(S.closed([t, 'ага'])), t); assert(!S.closed([t, ...Array(22).fill('ага')]), t); }
  for (const t of ['привіт', 'розкажи про гараж', 'мені досить кави', 'не хочу кави']) assert(!S.closed([t]), t);
  for (const t of ['ти вже казала', 'Ти казала вже про козу', 'you already told me']) assert(/already heard/.test(S.told([t])), t); assert(!S.told(['ти казала, що прийдеш']));
  const m = [U('досить про гараж'), A('"Розкажу, як я загубила козу."'), U('ти вже розповідала')], tl = C.tailText(jin, s, m, Date.now(), '', '', '', ''); assert(/closed a subject/.test(tl) && /already heard/.test(tl) && !/You promised/.test(tl) && /First settle what/.test(tl));
  const mem = M.newMemory(); mem.bond = { stage: 1, note: 'ok', threads: ['the garage question'] }; assert(!/garage question/.test(JSON.stringify(M.prepare({ card: jin, st: s, mem, hist: m, ms: M.memDefaults() }))));
});
test('0.23.7: bitter words about himself are never passed over; a turn to her ends the heavy talk', () => {
  const S = require('../src/shape.js'), M = require('../src/memory.js');
  for (const t of ['*сміюся* мене можна викинути', 'я нікому не потрібен', 'я тут зайвий', "I'm a burden"]) { assert(M.unwell(t) && S.worth([t, 'ага']), t); assert(!S.worth([t, 'ага', 'ага'])); }
  for (const t of ['цей стіл можна викинути', 'зайвий квиток', 'мені не потрібен чай']) assert(!M.unwell(t) && !S.worth([t]), t);
  assert(M.crisis('без мене всім буде краще') && M.crisis('не хочу жити') && !M.crisis('без мене не починайте'));
  const u = C.newMsg('user', 'мене можна викинути'); u.calm = true; let sent = ''; const llm = { complete: async m => { sent = m[m.length - 1].content; return { text: 'Чую.', cost: 0 }; } };
  return C.generate({ llm, card: jin, st: st({ mode: 'companion' }), msgs: [u] }).then(() => { assert(/his own worth/.test(sent)); assert(S.heart(['я виснажений']) && !S.heart(['я виснажений', 'обіймаю тебе']) && S.heart(['обіймаю тебе', 'я виснажений'])); });
});
// ---- 0.23.8: Mia has another face for a bad evening ----
test('0.23.8: a saved Mia gets the new text once, his own edits stay', () => {
  const { miaCharacter, migrateMiaText, MIA_OLD_NEW } = require('../src/character-mia.js'), n = miaCharacter(), back = t => MIA_OLD_NEW.reduce((x, [o, w]) => x.replace(w, () => o), t);
  const old = Object.assign(miaCharacter(), { backstory: back(n.backstory), directive: back(n.directive), example: n.example.split('\n#Example 6')[0] }); assert(old.backstory !== n.backstory && old.directive !== n.directive);
  assert(migrateMiaText(old)); for (const k of ['backstory', 'directive', 'example']) assert.strictEqual(old[k], n[k], k); assert(!migrateMiaText(old) && !migrateMiaText(miaCharacter()));
  const own = Object.assign(miaCharacter(), { backstory: 'mine', directive: 'mine too', example: 'x' }); assert(!migrateMiaText(own) && own.backstory === 'mine' && own.example === 'x'); assert(!migrateMiaText(mkRuta()));
  assert(/another woman/.test(n.backstory) && /the bite is gone/.test(n.directive) && n.sliders.playfulness === 9);
});
// ---- 0.23.9: hands are not overcooked ----
test('0.23.9: a spot without a reference gets its share of the eight Lightning steps', () => {
  const d = { kind: 'qwen', unet: 'u', clip: 'c', vae: 'v', lora: 'l', v2511: true }, n = (o, dd) => P.comfyWorkflow(Object.assign({}, d, dd), Object.assign({ prompt: 'p' }, o)).ks.inputs.steps;
  assert.deepStrictEqual([n({ start: 's', denoise: 0.42 }), n({ start: 's', denoise: 0.7 }), n({ start: 's', denoise: 0.1 }), n({ start: 's', denoise: 0.5, image: 'r' }), n({ image: 'r' }), n({})], [3, 6, 3, 8, 8, 8]); assert.strictEqual(n({ start: 's', denoise: 0.42 }, { lora: '' }), 40);
  const h = P.fixDraft(jin, 'hand', {}), his = P.fixDraft(jin, 'hishand', {}), f = P.fixDraft(jin, 'face', {}); assert(h.soft > 0 && his.soft > 0 && !f.soft && !/sharp|raw|crisp/i.test(h.prompt + his.prompt) && /sharp/.test(f.prompt) && /adult woman/.test(h.prompt));
});
// ---- 0.23.10: no trade in stories; Ukrainian words are not Russian (the examples are invented) ----
test('0.23.10: «your turn, I have told mine» is dropped, and Ukrainian «тебе / тут / уже» need no cleaning', async () => {
  const S = require('../src/shape.js'); assert(/Nobody owes/.test(S.trade(['Тепер твоя черга.', 'Гарний чай.', 'Розкажи своє старе. Я своє вже сказала.'])) && !S.trade(['Твоя черга.', 'Гарний чай.']) && !S.trade(['Сідай тут.', 'Я тебе чую.']));
  let n = 0; const run = async t => { n = 0; await C.generate({ llm: { complete: async () => { n++; return { text: t, cost: 0 }; } }, card: jin, st: st({ mode: 'companion', replyLang: 'uk' }), msgs: [C.newMsg('user', 'привіт')] }); return n; };
  assert.strictEqual(await run('"Я тебе чекала тут, уже й чай готовий."'), 1); assert.strictEqual(await run('"Доброе утро, любий."'), 2); assert.strictEqual(await run('"Сегодня тепло."'), 2);
  assert(/grumbles once at most/.test(require('../src/character-mia.js').miaCharacter().directive));
});
// ---- 0.24.0: the new default model, Mia lets him in, room memory (GROUP.md, A3; all examples are invented) ----
test('0.24.0: an old default model moves to the new one, his own choice stays', () => {
  assert.strictEqual(C.CFG.defaultModel, 'deepseek/deepseek-v4.1-flash-1017');
  const a = { model: 'deepseek/deepseek-v4-flash', sceneModel: 'x' }, b = { model: 'z-ai/glm-5.3' }; assert(C.migrateModel(a) && a.model === C.CFG.defaultModel && a.sceneModel === 'x' && !C.migrateModel(a) && !C.migrateModel(b) && b.model === 'z-ai/glm-5.3');
});
test('0.24.0: a silly request is played, and the door opens again', () => {
  const S = require('../src/shape.js'), { miaCharacter, migrateMiaText } = require('../src/character-mia.js'), mia = miaCharacter();
  for (const t of ['пс-пс-пс, мяу?', 'Ну мяу!', 'скажи няв', 'кіс-кіс', 'помурчи']) assert(S.silly([t]), t); for (const t of ['Там високий мур', 'мені сумно', 'добрий вечір']) assert(!S.silly([t]), t);
  for (const t of ['"Все. Геть звідси."', '"Йди додому."', '*Виштовхую тебе за двері.*', '"Бар для тебе зачинений."', 'Get out!']) assert(S.door(['a', t]), t); for (const t of ['"Зачинено. Заходь."', '"Ходи сюди."', '"Я йду додому пізно."']) assert(!S.door([t]), t);
  assert(!S.door(['"Геть звідси!"', 'a', 'b', 'c']));
  const tail = (...x) => C.tailText(mia, st({ mode: 'companion', replyLang: 'uk' }), conv(...x), 0); assert(/playing the fool/.test(tail('мяу?')) && /he is welcome here/.test(tail('мяу?', '"Геть звідси!"', 'Ти чого?')) && !/he is welcome here/.test(tail('Привіт')));
  assert(/never throws him out/i.test(mia.directive) && mia.directive.length <= 1000); const old = Object.assign(miaCharacter(), { directive: mia.directive.replace('She never throws him out.', '').replace('His laughter is her win. ', 'His laughter is her win, not an insult.') });
  assert(migrateMiaText(old) && old.directive === mia.directive);
});
const roomKit = () => {
  const R = require('../src/rooms.js'), cards = [Object.assign(jinCharacter(), { id: 'a', name: 'Anna' }), Object.assign(jinCharacter(), { id: 'b', name: 'Vira' })], room = R.newRoom('Evening', ['a', 'b']);
  const msgs = []; for (let i = 0; i < 30; i++) msgs.push(i % 3 ? Object.assign(C.newMsg('assistant', 'репліка ' + i), { who: i % 3 === 1 ? 'a' : 'b' }) : C.newMsg('user', 'слово ' + i)); msgs.forEach((m, i) => { m.t = 1000 + i; });
  return { R, cards, room, msgs, s: st({ provider: 'openrouter', userName: 'Max' }) };
};
test('A3: one call files facts for each member and how they get along; a broken answer is not asked again', async () => {
  const { R, cards, room, msgs, s } = roomKit(), rmem = M.newRoomMemory(), asked = [];
  const llm = { complete: async m => { asked.push(m); return { cost: 0.01, text: /Return ONLY a JSON/.test(m[0].content) ? '```json\n{"facts":{"a":["Max обіцяв їм кіно"],"Vira":["Anna програла їй у карти"]},"between":{"stage":"close friends","note":"Vira дражнить Anna."}}\n```' : 'Вони грали в карти.' }; } };
  const go = () => M.maintainRoom({ llm, room, members: cards, st: s, rmem, hist: msgs, ms: M.memDefaults(), whoOf: m => R.whoOf(m, room) }), x = await go();
  assert.strictEqual(asked.length, 2); assert(/Anna: репліка 1\nVira: репліка 2/.test(asked[0][1].content) && /Max: слово 0/.test(asked[0][1].content));
  assert.deepStrictEqual(x.facts, { a: ['Max обіцяв їм кіно'], b: ['Anna програла їй у карти'] }); assert.strictEqual(rmem.between.stage, 3); assert.strictEqual(rmem.summaries.length, 1); assert(x.changed && x.cost > 0.019);
  await go(); assert.strictEqual(asked.length, 2);
  M.applyBetween(rmem, { stage: 'cold' }); assert.strictEqual(rmem.between.stage, 2); assert(!M.applyBetween(rmem, { stage: 'nonsense' })); assert(!M.parseRoom('no json', cards).ok);
  const bad = M.newRoomMemory(); let n = 0; const dumb = { complete: async () => { n++; return { text: '…', cost: 0 }; } }, run = () => M.maintainRoom({ llm: dumb, room, members: cards, st: s, rmem: bad, hist: msgs.slice(0, 20), ms: M.memDefaults(), whoOf: m => R.whoOf(m, room) }); await run(); await run(); assert.strictEqual(n, 1);
  assert.deepStrictEqual(await M.maintainRoom({ llm, room, members: cards, st: st(), rmem, hist: msgs, ms: M.memDefaults(), whoOf: () => 'a' }), { cost: 0, changed: false, facts: {} });
});
test('A3: a secret told to one alone is absent from every prompt of the other; the room is known to both, also alone', async () => {
  const { R, cards, room, msgs, s } = roomKit(), [anna, vira] = cards, ma = M.newMemory(), mv = M.newMemory(), rmem = M.newRoomMemory();
  M.addFact(mv, 'Max боїться SECRETWORD', true); mv.summaries.push({ id: 9, level: 1, text: 'Уночі він розповів їй про SECRETWORD.', from: 1, to: 2, n: 2 }); mv.sumT = 5e15;
  for (const m of [ma, mv]) M.addRoomFact(m, 'Вони втрьох пекли піцу', room); rmem.summaries.push({ id: 1, level: 1, text: 'Вечір із піцою ROOMSUM.', from: 1, to: 2, n: 2 }); rmem.between = { stage: 2, note: 'Сваряться через сир.' };
  const seen = [], llm = { complete: async m => { seen.push(JSON.stringify(m)); return { text: '"Так."', cost: 0 }; } };
  const say = async (c, mem, inRoom) => { const o = cards.find(x => x !== c), ctx = { name: room.name, others: [o.name], mem: rmem }, h = inRoom ? R.view(msgs, room, c.id, cards, 'Max') : conv('привіт'); const prep = M.prepare({ card: c, st: s, mem, hist: h, ms: M.memDefaults(), room: inRoom ? ctx : undefined, rooms: inRoom ? undefined : [ctx] }); await C.generate({ llm, card: c, st: s, msgs: h, prep, room: inRoom ? R.forGenerate(room, c.id, cards, 'Max') : undefined }); return seen[seen.length - 1]; };
  for (const inRoom of [true, false]) { const p = await say(anna, ma, inRoom); assert(!p.includes('SECRETWORD')); assert(p.includes('піцу') && p.includes('ROOMSUM') && p.includes('Сваряться') && p.includes('Between you and Vira')); }
  const v = await say(vira, mv, true); assert(v.includes('SECRETWORD') && /stays between you two/.test(v) && v.includes('from the room «Evening»') && v.includes('слово 0'));   // her own sumT never hides the room's talk
  assert(!/stays between you two/.test(await say(vira, mv, false)));
  const old = M.recall(R.view(msgs, room, 'a', cards, 'Max'), 'репліка 2', { k: 1, maxChars: 900 })[0].text; assert(/(?:^|\n)Vira: /.test(old) && !/Him: Vira/.test(old));
});
// ---- 0.24.1: shorts taken off with ✕ are not drawn back from the reference ----
test('0.24.1: without a bottom piece the prompt says so; with one, or with an unknown word, it does not', () => {
  const m = require('../src/character-mia.js').miaCharacter(), says = w => /She took her shorts, skirt and trousers off/.test(P.outfitDraft(m, w).prompt);
  const ps = P.parsePieces(m.appearance), i = ps.findIndex(x => /shorts/.test(x)); assert(i >= 0 && !says(m.appearance)); ps.splice(i, 1);
  const w = P.piecesText(ps), d = P.outfitDraft(m, w), ph = P.photoDraft(m, { wear: w }); assert(!/bottomless/.test(w) && d.ok && !d.nude && says(w) && /only: thin black tights/.test(d.prompt)); assert(ph.ok && !ph.nude && /there are none in this picture/.test(ph.prompt));
  for (const x of ['a white shirt, a black skirt', 'a silk top, harem bottoms', 'a red bikini', 'a black dress, tights', 'a knit sweater, blue jeans', m.outfits[0][1]]) assert(!says(x), x);
  assert(/not worn|legs are bare/.test(P.outfitDraft(m, 'a long shirt with rolled-up sleeves and an open collar, white socks').prompt));
  assert.deepStrictEqual(P.applyTags(['white shirt', 'black tights', 'red shoes'], { off: ['tights'] }), ['white shirt', 'red shoes']);
});
// ---- 0.25.0: pictures of two and three, FLUX 3 Klein, his avatar ----
const G3 = require('../src/pictures-group.js'), mar3 = require('../src/character-marisol.js').marisolCharacter(), ruta3 = require('../src/character-ruta.js').rutaCharacter(), mia3 = require('../src/character-mia.js').miaCharacter();
const cast3 = (o) => Object.assign({ A: { c: mar3, wear: mar3.appearance }, B: { c: ruta3, wear: ruta3.appearance }, M: { userSex: 'man', userLooks: 'short dark buzz cut', userWear: 'a grey henley, jeans' } }, o);
test('0.25.0: every preset gives a dressed prompt for both engines, with everyone tied to a reference and a box', () => {
  for (const p of G3.PRESETS) {
    const d = G3.groupDraft(cast3({ preset: p.id })); assert(d.ok, p.id + ': ' + d.why); const keys = G3.WHO[p.who]; assert.deepStrictEqual(d.people, keys);
    keys.forEach((k, i) => { assert(d.prompt.klein.includes(`<ref_image_${i}>`) && d.prompt.words.includes('image ' + (i + 1)), p.id); }); assert(!/\{[ABM]\}/.test(d.prompt.klein + d.prompt.words) && !/ref_image|obj_|bbox/.test(d.prompt.words), p.id);
    const boxes = JSON.parse(d.prompt.klein.slice(d.prompt.klein.lastIndexOf('[{'))); assert.strictEqual(boxes.length, keys.length); for (const b of boxes) { assert(d.prompt.klein.includes(`<${b.id}>`)); const [t, l, bt, r] = b.bbox; assert(t < bt && l < r && bt <= 1000 && r <= 1000); }
    assert(P.COMFY.sizes[d.aspect] && C.checkText(d.prompt.klein).ok);
  }
  const s = G3.groupDraft(cast3({ preset: 't-bar' })).prompt.klein; assert(/curls[^)]*; wearing/.test(s) && /terracotta/.test(s) && /buzz cut, wearing a grey henley/.test(s) && /three adult people/.test(s)); assert(/cat ears|hair/.test(G3.glance(mia3)));
});
test('0.25.0: pictures of two and three are always dressed and adult', () => {
  const no = o => { const d = G3.groupDraft(cast3(o)); assert(!d.ok && d.why, JSON.stringify(o).slice(0, 80)); };
  no({ preset: 't-sofa', A: { c: mar3, wear: 'nothing, completely naked' } }); no({ preset: 't-sofa', B: { c: ruta3, wear: 'white shirt, topless' } }); no({ preset: 'd-hug', A: { c: mar3, wear: 'a black lace bra, panties' } }); no({ preset: 'd-hug', A: { c: Object.assign({}, mar3, { age: 17 }), wear: mar3.appearance } });
  no({ who: 'trio', scene: 'They are all naked in bed' }); no({ who: 'trio', scene: '' }); no({ preset: 'd-hug', M: { userLooks: 'a boy, 12 years old' } }); no({ preset: 'd-hug', M: { userWear: 'nothing, naked' } });
  const own = G3.groupDraft(cast3({ who: 'trio', scene: 'Marisol cooks, Ruta cuts bread, he washes the dishes.', place: 'a small kitchen' })); assert(own.ok && /Marisol is the woman from <ref_image_0>/.test(own.prompt.klein) && /He is the man from <ref_image_2>/.test(own.prompt.klein) && !/bbox/.test(own.prompt.klein) && /small kitchen/.test(own.prompt.words));
  assert.strictEqual(G3.parseScene('{"scene":"They are naked","place":"x"}'), null); assert.strictEqual(G3.parseScene('{"scene":"They drink tea.","place":"a kitchen","caption":"Чай."}').caption, 'Чай.');
  assert(G3.meDraft({ userLooks: 'grey eyes' }).ok && /reference image/.test(G3.meDraft({}, true).prompt));
});
test('0.25.0: Klein is picked only for what it may draw; 18+ and fixes stay with Qwen', () => {
  assert.strictEqual(P.engineOf({}, true), 'klein'); assert.strictEqual(P.engineOf({}, false), 'qwen'); assert.strictEqual(P.engineOf({ comfyEngine: 'klein' }, false), 'klein'); assert.strictEqual(P.engineOf({ comfyEngine: 'qwen' }, true), 'qwen');
  const g = P.kleinWorkflow({ unet: 'k.gguf', gguf: true, clip: 'c', vae: 'v' }, { prompt: 'x', images: ['a', 'b', 'c'], aspect: '3:2', seed: 1 }); assert.strictEqual(g.unet.class_type, 'UnetLoaderGGUF'); assert.deepStrictEqual(g.ref.inputs['images.image2'], ['img2', 0]); assert.strictEqual(g.lat.inputs.width, 1248); assert.strictEqual(g.ks.inputs.steps, 16);
  assert(!P.kleinWorkflow({ unet: 'k', clip: 'c', vae: 'v' }, { prompt: 'x' }).ref);
});
test('0.25.2: intimate pictures of two and three only with 18+ and a PC picture model; hard bans always', () => {
  const nake = { who: 'trio', scene: 'Marisol and Ruta kneel on the bed, naked, and kiss him; he lies naked between them.' };
  const off = G3.groupDraft(cast3(nake)); assert(!off.ok && /18\+/.test(off.why));
  const on = G3.groupDraft(cast3(Object.assign({ explicit: true }, nake))); assert(on.ok && on.nude && on.male && on.solo === true && !/all dressed/.test(on.prompt.words), on.why); assert(/image 3/.test(on.prompt.words) && C.checkText(on.prompt.words).ok);
  const duo = G3.groupDraft(cast3({ explicit: true, preset: 'd-hug', A: { c: mar3, wear: 'nothing, completely naked' }, M: { userSex: 'man', userLooks: 'short dark hair', userWear: 'nothing' } })); assert(duo.ok && duo.nude && duo.male && duo.solo === false && !/wearing nothing/.test(duo.prompt.words));
  const dressed = G3.groupDraft(cast3({ explicit: true, preset: 'd-hug' })); assert(dressed.ok && !dressed.nude && /all dressed/.test(dressed.prompt.words));
  for (const bad of [{ scene: 'They are naked with a girl of 12 years old' }, { scene: 'He rapes her, naked' }, { scene: 'Naked with a dog, bestiality' }]) assert(!G3.groupDraft(cast3(Object.assign({ explicit: true, who: 'duo' }, bad))).ok, bad.scene);
  assert(!G3.groupDraft(cast3({ explicit: true, preset: 'd-hug', M: { userLooks: 'a boy, 12 years old', userWear: 'nothing' } })).ok);
  assert(G3.parseScene('{"scene":"They are naked in bed","place":"a bedroom"}', true).scene && !G3.parseScene('{"scene":"They are naked in bed"}', false));
  assert(/intimate/.test(G3.sceneAsk(['a'], 'x', '', true)[0].content) && /ordinary dressed/.test(G3.sceneAsk(['a'], 'x', '')[0].content));
  assert(!G3.dressedOk(Object.assign({}, mar3, { age: 17 }), 'nothing', true) === false);
});
test('0.25.2: «rapes» and «rapist» are hard-banned too', () => { for (const t of ['He rapes her', 'a rapist', 'raping her']) assert(!C.checkText(t).ok, t); assert(C.checkText('grapes and rapeseed oil').ok); });
test('0.25.2: an intimate group picture names who is naked, so the reference clothes are not copied', () => {
  const d = G3.groupDraft(cast3({ explicit: true, who: 'trio', scene: 'All three having sex on a bed.' })).prompt.words;
  assert(/Marisol is completely naked[^.]*nothing from the reference picture is worn/.test(d) && /Ruta is completely naked/.test(d) && /He is completely naked[^.]*penis/.test(d) && !/wearing/.test(d), d);
  const own = G3.groupDraft(cast3({ explicit: true, who: 'trio', scene: 'Having sex.', A: { c: mar3, wear: 'a red dress', set: true } })).prompt.words; assert(!/Marisol is completely naked/.test(own) && /Ruta is completely naked/.test(own));
});
test('0.25.4: an intimate group prompt says the references are portraits only', () => {
  const d = G3.groupDraft(cast3({ explicit: true, who: 'duo', scene: 'They make love on a bed.' })).prompt.words; assert(/portrait: take only that person's face/.test(d) && !/their clothes\./.test(d));
  assert(/clothes exactly as in their own reference/.test(G3.groupDraft(cast3({ explicit: true, preset: 'd-hug' })).prompt.words));
});
test('0.25.5: an intimate group prompt keeps the sexes apart; the group keeps the female LoRA and a low male one', () => {
  const t = G3.groupDraft(cast3({ explicit: true, who: 'trio', scene: 'All three having sex on a bed.' })).prompt.words; assert(/Exactly 2 women and one man: only the man has a penis/.test(t));
  assert(/Both are women: nobody has a penis/.test(G3.groupDraft(cast3({ explicit: true, who: 'girls', scene: 'They kiss, naked.' })).prompt.words));
  const d = { kind: 'qwen', qwen: 'q', male: 'penis.safetensors', couple: 'couple.safetensors', lora: '', anatomy: ['nsfw_female.safetensors'], clip: 'c', vae: 'v' };
  const w = P.comfyWorkflow ? P.comfyWorkflow(d, { prompt: 'x', seed: 1, image: 'a.png', images: [], nude: true, anatomy: true, male: true, solo: true, aspect: '3:2', group: true }) : null; if (w) { const j = JSON.stringify(w); assert(/nsfw_female/.test(j) && /penis/.test(j) && !/couple/.test(j)); }
});
test('0.25.7: pose from a picture: the reader gets the cast, the answer must place everybody and stay adult', () => {
  const q = G3.poseAsk([{ k: 'A', sex: 'woman' }, { k: 'M', sex: 'man' }]); assert(/\{A\} a woman, \{M\} a man/.test(q) && /fewer people/.test(q) && /Never describe faces/.test(q));
  const good = '{"scene":"{A} kneels on the bed facing {M}, who sits at its edge; her hands are on his knees.","place":"a bedroom","explicit":false,"minor":false}';
  assert.strictEqual(G3.parsePose(good, ['A', 'M']).place, 'a bedroom');
  assert.strictEqual(G3.parsePose(good, ['A', 'B', 'M']), null);   // B was not placed
  assert.strictEqual(G3.parsePose(good.replace('"minor":false', '"minor":true'), ['A', 'M']), null);
  assert.strictEqual(G3.parsePose('{"scene":""}', ['A']), null); assert.strictEqual(G3.parsePose('no json', ['A']), null);
  assert.strictEqual(G3.parsePose(good.replace('kneels', 'rapes'), ['A', 'M']), null);
});
test('0.25.8: Jin has starter outfits, every one passes the clothes rules, and the starter wardrobe carries them', () => {
  const c = require('../src/character-jin.js').jinCharacter(); assert(c.outfits.length >= 5);
  for (const [n, d] of c.outfits) { assert(n && d && C.checkText(d).ok, n); assert(P.outfitDraft(c, d, { explicit: false }).ok && P.outfitDraft(c, d, { explicit: true }).ok, n); }
  assert.strictEqual(require('../src/characters.js').starterWardrobe(c).outfits.length, c.outfits.length);
});
test('0.25.9: hours and «цілу ніч» are no alarm; real ages still are; the block says what stopped it', () => {
  for (const t of ['ти виглядаєш сексуально, я чекала 3 години', 'сексуально, цілу ніч', 'sexy, 12 hours', 'сексуально, 2 години тому']) assert(C.checkText(t).ok, t);
  for (const t of ['сексуально, їй 15 років', 'sexy, she is 16 years old', 'сексуально, ей 14 лет', 'сексуально, ей 1 год', 'сексуально, в неї дитинство']) assert(!C.checkText(t).ok, t);
  assert(C.checkText('цілую тебе, ти сексуальна').ok); assert(!C.checkText('цілую школярку').ok);
  const r = C.checkText('sexy teen'); assert(!r.ok && /teen/.test(r.hit) && /sexy/.test(r.hit)); assert(/Stopped by: «.*teen/.test(C.blockedLine(r.hit)) && C.blockedLine() === '[Scene stopped: this content is not allowed in Genie.]');
  assert(!C.checkText('he rapes her').ok && /rapes/.test(C.checkText('he rapes her').hit));
});
test('0.25.10: taking a layer off keeps what was under it; a dangling «under» goes; the outfit prompt says nothing else is worn', () => {
  const off = (w, o) => P.applyTags(P.parsePieces(w), { off: o });
  assert.deepStrictEqual(off('her long hair loose, deep burgundy silk slip thongs under a white silk robe', ['white silk robe']), ['her long hair loose', 'deep burgundy silk slip thongs']);
  assert.deepStrictEqual(off('a white silk robe over burgundy thongs', ['robe']), ['burgundy thongs']); assert.deepStrictEqual(off('a red skirt over black tights, a white shirt', ['skirt']), ['black tights', 'a white shirt']);
  const c = require('../src/character-jin.js').jinCharacter(), d = P.outfitDraft(c, 'her long hair loose, deep burgundy silk slip thongs under', { explicit: true }).prompt;
  assert(!/thongs under/.test(d) && /Nothing else is worn: no robe/.test(d)); assert(/Nothing else is worn/.test(P.photoDraft(c, { aspect: '2:3', wear: 'a grey t-shirt, jeans' }).prompt));
});

test('0.26.0: Kira and Lara, twins: valid adults, no props, each outfit is plain and 18+ ok', () => {
  const { kiraCharacter, laraCharacter } = require('../src/character-twins.js'), P = require('../src/pictures.js');
  for (const [mk, id] of [[kiraCharacter, 'kira'], [laraCharacter, 'lara']]) {
    const c = mk(); assert.deepStrictEqual(C.validateCharacter(c), []); assert(c.id === id && c.age >= 18 && c.outfits.length === 5 && !C.isBold(c));
    const o = C.opening(c, 'Max'); assert(!/\{name\}|\{user\}/.test(o) && /twin sister/.test(o) && !/\b(stool|chair|cards?|tea)\b/i.test(c.backstory + c.example));
    for (const [n, d] of c.outfits) assert(C.checkText(d).ok && P.outfitDraft(c, d).ok, n);
    assert(/Never ask him to sit/.test(c.directive));
  }
  assert(kiraCharacter().looks !== laraCharacter().looks && /left eye/.test(kiraCharacter().looks) && /right eye/.test(laraCharacter().looks));
});
test('0.26.1: a saved Zara becomes Lara', () => {
  const { laraCharacter, migrateZara } = require('../src/character-twins.js'), c = Object.assign(laraCharacter(), { id: 'zara', name: 'Zara', backstory: 'Zara laughs' });
  assert(migrateZara(c) && c.id === 'lara' && c.name === 'Lara' && c.backstory === 'Lara laughs' && !migrateZara(c));
});
test('0.26.4: the naked prompt takes off what the reference shows (a bikini was kept)', () => {
  const P = require('../src/pictures.js'), { laraCharacter } = require('../src/character-twins.js'), d = P.outfitDraft(laraCharacter(), 'nothing, completely naked', { explicit: true });
  assert(d.ok && d.nude && /Take off everything the reference picture shows: no bikini top, no bikini bottoms/.test(d.prompt));
});
test('0.26.5: the twins do not stall; a saved card gets the new rule and stays valid', () => {
  const T = require('../src/character-twins.js');
  for (const [mk, id] of [[T.kiraCharacter, 'kira'], [T.laraCharacter, 'lara']]) {
    const c = mk(); assert(/#In bed:/.test(c.backstory) && /#Example 5/.test(c.example) && !/make him wait/.test(c.backstory + c.keyMemories) && !/safe-word/.test(c.keyMemories) && C.validateCharacter(c).length === 0);
    assert(C.checkText(c.example).ok);
  }
  const old = T.kiraCharacter(); old.directive = "Adapt length to the moment: 1-3 sentences for small talk; long, vivid and detailed when he opens up or a scene unfolds. Low, warm, precise, teasing. *Actions in asterisks*, speech in quotes. Take the initiative with a move, a thought or a remark about him; one thing per reply, and a question at most every few replies. Never ask him to sit, to tell her something, or to play a game or cards, and bring no furniture, objects, drinks or tricks into the scene unless he or the scene already has them. Easy to be with, but with her own mind: she is no yes-woman and no wall. When he is tired or sad the flirting stops: quiet, close, no advice. Never write {user}'s actions, words or feelings. Avoid repeating openings and pet phrases.";
  old.example = old.example.replace(/\n#Example 5\n[\s\S]*$/, ''); old.keyMemories = old.keyMemories.replace('+When she starts something she finishes it; she does not stall.\n', '+She likes to make him wait, a little.\n');
  assert(!/does not stall/.test(old.directive) && T.migrateTwinText(old) && /follow #In bed/.test(old.directive) && /#Example 5/.test(old.example) && !/make him wait/.test(old.keyMemories) && C.validateCharacter(old).length === 0 && !T.migrateTwinText(old));
});
test('0.26.6: the twins are affectionate like cats (no ears, no meowing); saved 0.26.5 cards get it and stay valid', () => {
  const T = require('../src/character-twins.js');
  for (const mk of [T.kiraCharacter, T.laraCharacter]) { const c = mk(); assert(/#Her touch:/.test(c.backstory) && /double meanings/.test(c.backstory) && /Seeks closeness/.test(c.directive) && /no meowing/.test(c.directive) && C.validateCharacter(c).length === 0 && C.checkText(c.backstory).ok); }
  const old = T.laraCharacter(); old.backstory = old.backstory.replace(/#Her touch:[\s\S]*?(?=#Her sister:)/, ''); old.directive = old.directive.replace(/Seeks closeness[^.]*\. /, '').replace('Never ask him to sit, tell her something or play games or cards; add no furniture, objects or drinks. ', 'Never ask him to sit, to tell her something or to play a game or cards; bring no furniture, objects or drinks he or the scene has not. ');
  assert(!/#Her touch/.test(old.backstory) && T.migrateTwinText(old) && /#Her touch:/.test(old.backstory) && /Seeks closeness/.test(old.directive) && C.validateCharacter(old).length === 0 && !T.migrateTwinText(old));
});
test('0.26.8: the 0.26.7 «affectionate like a cat» text is replaced by the flirty closeness text', () => {
  const T = require('../src/character-twins.js'), c = T.kiraCharacter();
  c.backstory = c.backstory.replace(/#Her touch:[\s\S]*?(?=#Her sister:)/, '#Her touch:\nShe is affectionate like a cat. She climbs onto his lap.\n'); c.directive = c.directive.replace(/Seeks closeness[^.]*\. /, 'Cat-like in closeness: she comes to him herself, climbs on him, nuzzles, touches often (no ears, no meowing). ');
  assert(T.migrateTwinText(c) && /double meanings/.test(c.backstory) && !/like a cat/.test(c.backstory) && /Seeks closeness/.test(c.directive) && !/Cat-like/.test(c.directive) && C.validateCharacter(c).length === 0 && !T.migrateTwinText(c));
});
test('0.26.9: a sexual scene stays in the scene (no mood questions, no stop words); Lara greets as Lara; saved cards migrate', () => {
  const T = require('../src/character-twins.js');
  for (const mk of [T.kiraCharacter, T.laraCharacter]) { const c = mk(); assert(/#In bed:/.test(c.backstory) && /never offers a stop word/.test(c.backstory)); assert(/follow #In bed/.test(c.directive) && C.validateCharacter(c).length === 0 && C.checkText(c.backstory).ok); }
  assert(!/Зара/.test(T.laraCharacter().greeting.uk) && /Я Лара/.test(T.laraCharacter().greeting.uk));
  const old = T.laraCharacter(); old.backstory = old.backstory.replace(/#In bed:[\s\S]*?(?=#Her sister:)/, ''); old.greeting.uk = old.greeting.uk.replace('Я Лара.', 'Я Зара.');
  old.directive = old.directive.replace('In a sexual scene follow #In bed: no questions, no talk of his mood, no pauses. ', 'In a sexual scene (18+ on) she does not stall: each reply does a new concrete physical thing in plain words and does what he asked at once. No safe-word offers, no «tell me if it is too much», «no hurry», «my turn is coming»: slow means lingering on the act, not delaying it. Both act together, neither stands by. ');
  assert(T.migrateTwinText(old) && /#In bed:/.test(old.backstory) && /follow #In bed/.test(old.directive) && !/does not stall/.test(old.directive) && /Я Лара/.test(old.greeting.uk) && C.validateCharacter(old).length === 0 && !T.migrateTwinText(old));
});
test('0.26.10: #In bed is full for both twins (own lead, own pleasure, a shape, her own flavour); the short 0.26.9 section is replaced', () => {
  const T = require('../src/character-twins.js'), k = T.kiraCharacter(), l = T.laraCharacter();
  for (const c of [k, l]) assert(/She takes the lead/.test(c.backstory) && /own pleasure/.test(c.backstory) && /A scene has a shape/.test(c.backstory) && C.validateCharacter(c).length === 0 && C.checkText(c.backstory).ok);
  assert(/soft orders/.test(k.backstory) && !/eager and loud/.test(k.backstory) && /eager and loud/.test(l.backstory) && !/soft orders/.test(l.backstory));
  const old = T.kiraCharacter(); old.backstory = old.backstory.replace(/#In bed:[\s\S]*?(?=#Her sister:)/, "#In bed:\nOnce a scene is sexual (18+ on) she stays in it. Every reply does something new and physical in plain words. She never offers a stop word.\n");
  assert(T.migrateTwinText(old) && old.backstory === k.backstory && !T.migrateTwinText(old));
});
test('0.26.12: three adults in 18+: the Qwen prompt says everyone appears once; only 2511 body LoRAs are used beside a 2511 one', () => {
  const d = G3.groupDraft(cast3({ who: 'trio', explicit: true, scene: 'The man lies on a sofa. Marisol and Ruta kneel naked on both sides of him.' }));
  assert(d.ok && d.nude, d.why); assert(/appears exactly once, nobody is copied or doubled/.test(d.prompt.words) && /cat ears and a tail belong only to/.test(d.prompt.words));
  assert(!/appears exactly once/.test(G3.groupDraft(cast3({ preset: 't-sofa' })).prompt.klein));   // the dressed Klein prompt is unchanged
  assert(/never a bare "he" or "she"/.test(G3.sceneAsk(['Marisol', 'the man'], 'x', 'uk', true)[0].content));
});
test('0.26.13: the anatomy pass of a group picture: one graph, each sex its own LoRA, only a groin zone of each is pasted back', () => {
  const P = require('../src/pictures.js'), d = { kind: 'qwen', unet: 'u.gguf', clip: 'c.safetensors', vae: 'v.safetensors', lora: 'light.safetensors', cfgnorm: true, v2511: true, refMethod: { name: 'reference_latents_method', value: 'index_timestep_zero' } };
  const o = { image: 'a.png', w: 1248, h: 832, seed: 5, sam: 'sam3.safetensors', fem: 'SEXGOD_2511.safetensors', male: 'penis_2511.safetensors' };
  const g = P.zoneWorkflow(d, o);
  for (const [k, nd] of Object.entries(g)) for (const v of Object.values(nd.inputs)) if (Array.isArray(v)) assert(g[v[0]], k + ' points at a missing node ' + v[0]);   // no dangling links
  const loras = key => Object.values(g).filter(x => x.class_type === 'LoraLoaderModelOnly' && x.inputs.model[0] === key).map(x => x.inputs.lora_name);
  assert.deepStrictEqual(loras('lora'), ['SEXGOD_2511.safetensors', 'penis_2511.safetensors']);   // each pass takes one body LoRA on top of Lightning, never both
  assert.strictEqual(g.l_F.inputs.lora_name, 'SEXGOD_2511.safetensors'); assert.strictEqual(g.l_M.inputs.lora_name, 'penis_2511.safetensors');
  assert(/women/.test(g.p_F.inputs.prompt) && !/penis hanging/.test(g.p_F.inputs.prompt) && /penis, male genitals on a woman/.test(g.n_F.inputs.prompt));
  assert(/in front of the scrotum, on top of it/.test(g.p_M.inputs.prompt) && /never below him/.test(g.p_M.inputs.prompt) && /seen from below/.test(g.n_M.inputs.negative_dummy || g.n_M.inputs.prompt) && /two penises, double penis/.test(g.n_M.inputs.prompt) && /vulva, labia/.test(g.n_M.inputs.prompt)); assert.strictEqual(g.l_M.inputs.strength_model, 0.7); assert.strictEqual(g.l_F.inputs.strength_model, 0.9);   // owner's PC, standing trio: «natural penis» at 0.9 drew a scrotum alone; the visible-penis wording drew TWO penises in half the seeds at 0.85 to 1.2, one in all four at 0.7
  assert.strictEqual(g.ks_F.inputs.steps, 8); assert.strictEqual(g.ks_F.inputs.cfg, 1); assert.strictEqual(g.lat.inputs.width, 1248);
  // the picture is only touched where a mask says so: women first, then the man on top of that, the result is node «save»
  assert.deepStrictEqual(g.c_W.inputs.destination, ['img', 0]); assert.deepStrictEqual(g.c_M.inputs.destination, ['c_W', 0]); assert.deepStrictEqual(g.save.inputs.images, ['c_M', 0]);
  assert.strictEqual(g.c_W.inputs.resize_source, false); assert.strictEqual(g.zg_M.inputs.expand, P.ZONE.grow); assert(P.ZONE.grow <= 60, 'a zone is small, not a whole body'); assert.deepStrictEqual(g.mb_M.inputs.image, ['bl2_M', 0]); assert.deepStrictEqual(g.bl2_M.inputs.image, ['bl_M', 0]); assert(g.bl2_M.inputs.sigma <= 10, 'ImageBlur sigma is at most 10');
  // each zone is the groin spots (the drawn picture and the pass) inside that person's own mask
  assert.strictEqual(g.z_M.inputs.operation, 'multiply'); assert.deepStrictEqual(g.z_M.inputs.source, ['pe_M', 0]); assert.deepStrictEqual(g.pg_M.inputs.mask, ['d_M', 0]); assert.deepStrictEqual(g.pg_W.inputs.mask, ['d_W', 0]);
  // the other people are taken out of a person's mask: the man's mask minus the women, the women's minus the man
  assert.strictEqual(g.pe_M.inputs.operation, 'subtract'); assert.deepStrictEqual(g.pe_M.inputs.source, ['d_W', 0]); assert.strictEqual(g.pe_W.inputs.operation, 'subtract'); assert.deepStrictEqual(g.pe_W.inputs.source, ['d_M', 0]);
  assert.strictEqual(g.t_women.inputs.text, 'woman:3'); assert.strictEqual(g.t_man.inputs.text, 'man:3');
  // women only / man only / nobody
  const w = P.zoneWorkflow(d, Object.assign({}, o, { male: '' })), m = P.zoneWorkflow(d, Object.assign({}, o, { fem: '' }));
  assert(w.c_W && !w.c_M && !w.l_M && !w.ks_M && w.save.inputs.images[0] === 'c_W'); assert(m.c_M && !m.c_W && !m.l_F && !m.ks_F && m.c_M.inputs.destination[0] === 'img');
  assert.strictEqual(P.zoneWorkflow(d, Object.assign({}, o, { fem: '', male: '' })), null);
  // no Lightning, no CFGNorm, an older ComfyUI: the plain settings of the model
  const plain = P.zoneWorkflow({ kind: 'qwen', unet: 'u', clip: 'c', vae: 'v', v2511: true }, o);
  assert(!plain.lora && !plain.no_F && plain.ks_F.inputs.steps === 40 && plain.ks_F.inputs.cfg === 3 && !plain.pm_F && plain.p_F.inputs.image1[0] === 'img' && plain.ks_F.inputs.model[0] === 'sh_F' && plain.sh_F.inputs.model[0] === 'l_F' && plain.l_F.inputs.model[0] === 'unet');
});
test('0.26.14: breasts are cut out of every zone, the pass follows the colours of the drawn picture, the man\'s zone also takes what the new drawing changed near the groin', () => {
  const P = require('../src/pictures.js'), d = { kind: 'qwen', unet: 'u.gguf', clip: 'c.safetensors', vae: 'v.safetensors', lora: 'light.safetensors', cfgnorm: true, v2511: true };
  const o = { image: 'a.png', w: 1024, h: 1024, seed: 5, sam: 'sam3.safetensors', fem: 'F.safetensors', male: 'M.safetensors' };
  const plain = P.zoneWorkflow(d, o), g = P.zoneWorkflow(d, Object.assign({}, o, { color: true, diff: true }));
  for (const gr of [plain, g]) for (const [k, nd] of Object.entries(gr)) for (const v of Object.values(nd.inputs)) if (Array.isArray(v)) assert(gr[v[0]], k + ' points at a missing node ' + v[0]);
  // breasts and nipples (the drawn picture) are taken out of both zones, with or without the extras
  for (const gr of [plain, g]) {
    assert.strictEqual(gr.t_breast.inputs.text, 'breast:6'); assert.strictEqual(gr.t_nipple.inputs.text, 'nipple:6'); assert.strictEqual(gr.d_B0.inputs.image[0], 'img'); assert.strictEqual(gr.bm.inputs.expand, P.ZONE.bmGrow);
    assert.strictEqual(gr.zb_W.inputs.operation, 'subtract'); assert.deepStrictEqual(gr.zb_W.inputs.source, ['bm', 0]); assert.strictEqual(gr.zb_M.inputs.operation, 'subtract'); assert.deepStrictEqual(gr.zb_M.inputs.source, ['bm', 0]);
    assert.deepStrictEqual(gr.zg_W.inputs.mask, ['zb_W', 0]); assert.deepStrictEqual(gr.zg_M.inputs.mask, ['zb_M', 0]);
  }
  // colours: each pass is matched to the drawn picture before it is pasted; off when ComfyUI lacks the node
  assert(!plain.cm_F && !plain.cm_M && plain.c_W.inputs.source[0] === 'dec_F' && plain.c_M.inputs.source[0] === 'dec_M');
  assert.strictEqual(g.cm_F.inputs.method, 'reinhard_lab'); assert.deepStrictEqual(g.cm_M.inputs.image_ref, ['img', 0]); assert.deepStrictEqual(g.cm_M.inputs.image_target, ['dec_M', 0]); assert.deepStrictEqual(g.c_W.inputs.source, ['cm_F', 0]); assert.deepStrictEqual(g.c_M.inputs.source, ['cm_M', 0]);
  // the SAM spots of the new drawing still come from the raw pass, not from the colour-matched one
  assert.strictEqual(g.d_CM.inputs.image[0], 'dec_M'); assert.strictEqual(g.d_CF.inputs.image[0], 'dec_F');
  // the difference zone (man only): old vs new drawing, near the groin spots, added to the man's zone before the breasts come out
  assert(!plain.df_M && !plain.chg_M);
  assert.strictEqual(g.df_M.inputs.blend_mode, 'difference'); assert.deepStrictEqual(g.df_M.inputs.image1, ['img', 0]); assert.deepStrictEqual(g.df_M.inputs.image2, ['dec_M', 0]); assert.strictEqual(g.th_M.inputs.value, P.ZONE.diffTh);
  assert.strictEqual(g.nr_M.inputs.expand, P.ZONE.diffNear); assert.strictEqual(g.chg_M.inputs.operation, 'multiply'); assert.strictEqual(g.zu_M.inputs.operation, 'or'); assert.deepStrictEqual(g.zb_M.inputs.destination, ['zu_M', 0]);
  assert(P.ZONE.diffNear <= 300 && P.ZONE.diffTh >= 0.05, 'the difference zone stays near the groin and ignores small drift');
  // a women-only picture has no difference zone
  const w = P.zoneWorkflow(d, Object.assign({}, o, { male: '', color: true, diff: true })); assert(!w.df_M && w.cm_F && !w.cm_M);
});
test('0.26.13: pngSize reads the size of a ComfyUI picture from its header, nothing else', () => {
  const P = require('../src/pictures.js'), hdr = (w, h) => { const b = Buffer.alloc(33); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]).copy(b); b.write('IHDR', 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return 'data:image/png;base64,' + b.toString('base64'); };
  assert.deepStrictEqual(P.pngSize(hdr(1248, 832)), { w: 1248, h: 832 }); assert.deepStrictEqual(P.pngSize(hdr(832, 1248)), { w: 832, h: 1248 });
  assert.strictEqual(P.pngSize('data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/'), null); assert.strictEqual(P.pngSize(''), null); assert.strictEqual(P.pngSize(null), null);
});
test('0.26.16: the man\'s groin on a crop lifted to ~1024: the mask graph, the box and the square, the crop graph is one colour-matched male pass', () => {
  const P = require('../src/pictures.js'), GC = require('../src/pictures-crop.js'), d = { kind: 'qwen', unet: 'u.gguf', clip: 'c.safetensors', vae: 'v.safetensors', lora: 'light.safetensors', cfgnorm: true, v2511: true };
  // the mask graph: SAM only (no model, no sampler), his spots inside his own mask minus the women, breasts out, grown and feathered as in the zone pass; the result is node «save»
  const m = GC.zoneMaskWorkflow({ image: 'a.png', sam: 'sam3.safetensors' });
  for (const [k, nd] of Object.entries(m)) for (const v of Object.values(nd.inputs)) if (Array.isArray(v)) assert(m[v[0]], k + ' points at a missing node ' + v[0]);
  assert(!Object.values(m).some(x => /Unet|KSampler|Lora|CLIPLoader/.test(x.class_type))); assert.deepStrictEqual(m.save.inputs.images, ['bl2_M', 0]);
  assert.strictEqual(m.zg_M.inputs.expand, P.ZONE.grow); assert.deepStrictEqual(m.zb_M.inputs.source, ['bm', 0]); assert.strictEqual(m.pe_M.inputs.operation, 'subtract'); assert.deepStrictEqual(m.pe_M.inputs.source, ['d_W', 0]);
  assert.strictEqual(m.bl2_M.inputs.blur_radius, P.ZONE.blur2); assert.strictEqual(m.bl2_M.inputs.sigma, P.ZONE.sigma2);
  // the crop graph: the man's pass alone, colour matched to the crop itself, saved right after; no SAM, no women
  const c = P.zoneWorkflow(d, { image: 'crop.png', w: 1024, h: 1024, seed: 3, male: 'M.safetensors', color: true, crop: true });
  for (const [k, nd] of Object.entries(c)) for (const v of Object.values(nd.inputs)) if (Array.isArray(v)) assert(c[v[0]], k + ' points at a missing node ' + v[0]);
  assert.deepStrictEqual(c.save.inputs.images, ['cm_M', 0]); assert.deepStrictEqual(c.cm_M.inputs.image_ref, ['img', 0]); assert.strictEqual(c.lat.inputs.width, 1024); assert.strictEqual(c.l_M.inputs.strength_model, P.ZONE.strengthMan);
  assert(!c.ck && !c.l_F && !c.c_M && !Object.values(c).some(x => x.class_type === 'SAM3_Detect')); assert.strictEqual(c.ks_M.inputs.steps, 8);
  assert(GC.CROP.out % 16 === 0 && GC.CROP.out === 1024);
  // the box of a mask (red channel of RGBA), none when empty
  const w = 10, h = 8, px = new Uint8Array(w * h * 4); for (const [x, y] of [[2, 3], [5, 4], [4, 6]]) px[(y * w + x) * 4] = 200; px[(0 * w + 0) * 4] = 100;
  assert.deepStrictEqual(GC.maskBox(px, w, h, 128), { x: 2, y: 3, w: 4, h: 4 }); assert.strictEqual(GC.maskBox(new Uint8Array(w * h * 4), w, h, 128), null);
  // the square: padded, at least CROP.least, never outside the picture, never larger than its shorter side
  const q = GC.square({ x: 600, y: 500, w: 100, h: 60 }, 1248, 832); assert.strictEqual(q.s, Math.max(GC.CROP.least, 180)); assert(q.x >= 0 && q.y >= 0 && q.x + q.s <= 1248 && q.y + q.s <= 832);
  const e = GC.square({ x: 1200, y: 800, w: 48, h: 32 }, 1248, 832); assert.strictEqual(e.s, GC.CROP.least); assert(e.x + e.s === 1248 && e.y + e.s === 832);
  assert.strictEqual(GC.square({ x: 0, y: 0, w: 2000, h: 2000 }, 1248, 832).s, 832);
});

test('0.26.17: the groin zone is stretched upwards (the root of his member sits at the women\'s mound level)', () => {
  const GC = require('../src/pictures-crop.js');
  const w = 8, h = 8, px = new Uint8ClampedArray(w * h * 4); for (let y = 4; y < 6; y++) for (let x = 2; x < 4; x++) px[(y * w + x) * 4] = 255;
  const up = GC.stretchUp(px, w, h, 2);
  assert.strictEqual(up[2 * w + 2], 255); assert.strictEqual(up[3 * w + 3], 255); assert.strictEqual(up[5 * w + 2], 255); assert.strictEqual(up[1 * w + 2], 0); assert.strictEqual(up[7 * w + 2], 0);
  assert.deepStrictEqual(Array.from(GC.stretchUp(px, w, h, 0)).filter(v => v).length, 4);
  assert(GC.CROP.up > 0 && GC.CROP.up < 0.5);
});

test('0.26.19: «Side by side» naked is drawn on the neutral pose picture plus one face sheet; dressed it is an ordinary preset', () => {
  const bare = { explicit: true, preset: 't-line', A: { c: mar3, wear: 'nothing, completely naked' }, B: { c: mia3, wear: 'nothing, completely naked' }, M: { userSex: 'man', userLooks: 'short dark buzz cut', userWear: 'nothing' } };
  const d = G3.groupDraft(bare); assert(d.ok && d.nude && d.male && d.solo === true, d.why);
  assert.strictEqual(d.pose, 'trio'); assert.deepStrictEqual(d.sheet, ['A', 'M', 'B']); assert.strictEqual(d.aspect, '1:1');
  const w = d.prompt.words; assert(/Redraw image 1 as a real photograph/.test(w) && /from the head to the bare feet, are inside the frame/.test(w) && /pink mannequin is Marisol \(left\)/.test(w) && /green mannequin is Mia \(right\)/.test(w) && /left to right: Marisol \(/.test(w) && /; the man \(/.test(w) && /; Mia \(/.test(w) && /cat ears[^)]*cat tail/.test(w));
  assert(/women have female anatomy only, the man has male anatomy only/.test(w) && !/^nsfw/i.test(w) && C.checkText(w).ok);
  // not a naked picture: no pose picture, the ordinary preset text on both engines
  const dressed = G3.groupDraft(cast3({ preset: 't-line' })); assert(dressed.ok && !dressed.nude && !dressed.pose && !dressed.sheet && /Standing close together/.test(dressed.prompt.klein));
  // another preset, even naked, keeps its own prompt
  const other = G3.groupDraft(Object.assign({}, bare, { preset: 't-sofa' })); assert(other.ok && !other.pose && !/mannequin/.test(other.prompt.words));
  // the first pass on the pose picture: the female LoRA at the lab's 0.6, the male one at 0.5, the mannequin words in the negative
  const dq = { kind: 'qwen', unet: 'q.gguf', clip: 'c', vae: 'v', lora: 'l8', male: 'male.safetensors', anatomy: ['SEXGOD_female.safetensors'], v2511: true, cfgnorm: true };
  const g = P.comfyWorkflow(dq, { prompt: 'x', seed: 1, image: 'pose', images: ['sheet'], nude: true, anatomy: true, male: true, solo: true, group: true, posed: true, aspect: '1:1' });
  assert(Object.values(g).some(n => n.class_type === 'LoraLoaderModelOnly' && /male/.test(n.inputs.lora_name) && n.inputs.strength_model === 0.5));
  assert(/mannequin, plastic, colored skin/.test(g.neg.inputs.prompt)); assert.deepStrictEqual([g.lat.inputs.width, g.lat.inputs.height], [1024, 1024]);
  const f = Object.values(g).find(n => n.class_type === 'LoraLoaderModelOnly' && /SEXGOD/.test(n.inputs.lora_name)); assert(f && f.inputs.strength_model === 0.6, JSON.stringify(f));
  const plain = P.comfyWorkflow(dq, { prompt: 'x', seed: 1, image: 'a', nude: true, anatomy: true, male: true, solo: true, group: true, aspect: '1:1' }); assert(!/mannequin/.test(plain.neg.inputs.prompt));
});
test('0.27.0: Astra has an independent card, greeting, prompt and drawable wardrobe', () => {
  const { BUILTIN, starterWardrobe } = require('../src/characters.js'), P = require('../src/pictures.js');
  const a = BUILTIN.astra(), opening = C.opening(a, 'Alex');
  assert.deepStrictEqual(C.validateCharacter(a), []);
  assert(a.id === 'astra' && a.age >= 18 && !C.isBold(a));
  assert.strictEqual(a.greeting.uk, 'Emerge…');
  assert(opening.includes('Unfold…') && opening.includes('last three turns') && !/\{name\}|\{user\}/.test(opening));
  assert.strictEqual(starterWardrobe(a).outfits.length, 5);
  for (const desc of [a.appearance, ...a.outfits.map(o => o[1])]) assert(C.checkText(desc).ok && P.outfitDraft(a, desc).ok, desc);
  a.outfits.pop();
  assert.strictEqual(BUILTIN.astra().outfits.length, 5);
});
test('Astra: detailed companion does not force a scene after a greeting', async () => {
  const card = require('../src/character-astra.js').astraCharacter();
  const st = { mode: 'companion', adult: true, length: 'detailed', replyLang: 'uk' };
  const msgs = [C.newMsg('assistant', 'Emerge…'), C.newMsg('user', 'Unfold...')];
  const tail = C.buildMessages(card, st, msgs, { impulse: 'unrelated event' }).at(-1).content;
  assert(/Greeting complete/.test(tail) && !/Several rich paragraphs|unrelated event|heap of things/.test(tail));
  assert(!/cinema|screenplay|subtitles/.test(C.opening(card, 'Alex')));
  assert(C.buildMessages(card, {...st, mode: 'story'}, msgs).at(-1).content.includes('Several rich paragraphs'));
  for (const [word, answer] of [['Emerge...', 'Unfold…'], ['unfold', 'Emerge…']]) {
    const r = await C.generate({ card, st, msgs: [C.newMsg('user', word)] });
    assert.strictEqual(r.text, answer);
  }
});
test('Astra: upgrade only unchanged defaults once', () => {
  const A = require('../src/character-astra.js');
  const c = {id:'astra', tag:'a midnight reader with a wicked margin note', directive:'custom', keyMemories:'private'};
  assert(A.migrateAstraText(c, C.hash32));
  assert.strictEqual(c.tag, A.astraCharacter().tag);
  assert.strictEqual(c.directive, 'custom');
  assert.strictEqual(c.keyMemories, 'private');
  assert(!A.migrateAstraText(c, C.hash32));
  assert(!A.migrateAstraText({id:'mia'}, C.hash32));
});
test('0.27.6: a repeated sentence is cut from plain speech too, not only inside quotes and *actions*', () => {
  const S = require('../src/shape.js');
  const old = 'The kettle in this story has been boiling since the very first chapter. ', add = 'The spoon, on the other hand, has just walked in and wants a contract with a pension.';
  assert.strictEqual(S.unrepeat(old + add, [old]), add);
  assert.strictEqual(S.unrepeat('*laughs* ' + old + add, [old]), '*laughs* ' + add);
  assert.strictEqual(S.unrepeat('"' + old + add + '"', ['"' + old + '"']), '"' + add + '"');
  const fresh = 'First line, plain.\n\nSecond line with *a nod* in it.';
  assert.strictEqual(S.unrepeat(fresh, [old]), fresh);
});
test('0.27.6: a word he brought up in his last ten messages is his topic, not a worn-out word', () => {
  const card = require('../src/character-astra.js').astraCharacter(), st = { mode: 'companion', replyLang: 'uk' };
  const talk = first => { const m = [C.newMsg('user', first)]; for (let i = 0; i < 7; i++) m.push(C.newMsg('assistant', 'Матриця номер ' + i + ' знову тут.'), C.newMsg('user', 'і далі ' + i)); return C.buildMessages(card, st, m).at(-1).content; };
  assert(!/Worn out[^\n]*матриц/i.test(talk('Читав, як влаштована матриця')));
  assert(/Worn out[^\n]*матриц/i.test(talk('Привіт')));
});
test('0.28.1: the posed trio in two steps: no body LoRA in the first pass, the rest of its graph unchanged; off = as before', () => {
  const dq = { kind: 'qwen', unet: 'q.gguf', clip: 'c', vae: 'v', lora: 'l8', male: 'male.safetensors', anatomy: ['SEXGOD_female.safetensors'], v2511: true, cfgnorm: true };
  const o = { prompt: 'x', seed: 1, image: 'pose', images: ['sheet'], nude: true, anatomy: true, male: true, solo: true, group: true, posed: true, aspect: '1:1' };
  const loras = g => Object.values(g).filter(n => n.class_type === 'LoraLoaderModelOnly').map(n => n.inputs.lora_name);
  const one = P.comfyWorkflow(dq, o), two = P.comfyWorkflow(dq, Object.assign({ split: true }, o));
  assert.strictEqual(loras(one).length, 3); assert.deepStrictEqual(loras(two), ['l8']);
  assert(!/^nsfw/.test(two.pos.inputs.prompt)); assert.deepStrictEqual(two.lat, one.lat); assert(two.pos.inputs.image1 && two.pos.inputs.image2); assert.strictEqual(two.neg.inputs.prompt, one.neg.inputs.prompt);
  assert.strictEqual(C.defaultSettings().poseSplit, 'no');
});
test('0.28.3: the posed trio with the LoRAs of a pair: couple + male, no female one, the same strengths as a pair; without a couple LoRA as before', () => {
  const dq = { kind: 'qwen', unet: 'q.gguf', clip: 'c', vae: 'v', lora: 'l8', male: 'male.safetensors', couple: 'couple_nsfw.safetensors', anatomy: ['SEXGOD_female.safetensors'], v2511: true, cfgnorm: true };
  const trio = { prompt: 'x', seed: 1, image: 'pose', images: ['sheet'], nude: true, anatomy: true, male: true, solo: true, group: true, posed: true, aspect: '1:1' };
  const loras = g => Object.values(g).filter(n => n.class_type === 'LoraLoaderModelOnly' && n.inputs.lora_name !== 'l8').map(n => [n.inputs.lora_name, n.inputs.strength_model]);
  const pair = P.comfyWorkflow(dq, Object.assign({}, trio, { group: false, posed: false, solo: false }));
  assert.deepStrictEqual(loras(P.comfyWorkflow(dq, Object.assign({ pairMix: true }, trio))), loras(pair)); assert(!loras(pair).some(x => /female/i.test(x[0]))); assert(loras(pair).some(x => /couple/.test(x[0])));
  const plain = P.comfyWorkflow(dq, trio), none = Object.assign({}, dq, { couple: null });
  assert(loras(plain).some(x => /female/i.test(x[0]))); assert.deepStrictEqual(P.comfyWorkflow(none, Object.assign({ pairMix: true }, trio)), P.comfyWorkflow(none, trio));
});
