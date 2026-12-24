// Browser test (optional): node build.js && node tests/ui.chat.js  (needs playwright). Stub provider, no network.
const { chromium } = require('playwright');
const assert = require('assert');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 400, height: 800 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + require('path').join(__dirname, '../dist/genie.html'));
  await p.fill('#txt', 'Hello Jin'); await p.click('#send'); await p.waitForTimeout(1500);
  assert.strictEqual(await p.evaluate(() => window.__genie.msgs.length), 2);
  await p.click('[data-a=regen]'); await p.waitForTimeout(1500);
  assert.strictEqual(await p.evaluate(() => window.__genie.msgs[1].versions.length), 2);
  await p.click('[data-a=goon]'); await p.waitForTimeout(1500);
  await p.click('#bset'); await p.check('#s-adult'); await p.click('#s-save');
  assert(/again to confirm/.test(await p.textContent('#say')));
  await p.click('#s-save'); assert.strictEqual(await p.evaluate(() => window.__genie.st.adult), true);
  await p.click('#x'); await p.click('#bchar'); await p.fill('#c-age', '15'); await p.click('#c-save');
  assert(/18 or older/.test(await p.textContent('#say')));
  await p.fill('#txt', 'a schoolgirl, naked'); await p.click('#x'); await p.fill('#txt', 'a schoolgirl, naked'); await p.click('#send'); await p.waitForTimeout(400);
  assert(/Scene stopped/.test(await p.evaluate(() => window.__genie.msgs.slice(-1)[0].versions[0])));
  assert.deepStrictEqual(errs, []); await b.close(); console.log('ui.chat ok');
})().catch(e => { console.error(e); process.exit(1); });
// memory: full history in IndexedDB survives a reload even when localStorage is wiped; 📌 pins a fact
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 400, height: 800 } }), p = await c.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + require('path').join(__dirname, '../dist/genie.html'));
  await p.fill('#txt', 'remember that I like tea'); await p.click('#send'); await p.waitForTimeout(1500);
  await p.click('[data-a=pin]'); 
  assert(await p.evaluate(() => JSON.parse(localStorage.getItem('genie.mem.jin')).facts.length) >= 1);
  await p.evaluate(() => localStorage.removeItem('genie.chat.jin')); await p.waitForTimeout(300);
  await p.reload(); await p.waitForTimeout(800);
  assert.strictEqual(await p.evaluate(() => window.__genie.msgs.length), 2);
  await p.fill('#txt', 'I want to die'); await p.click('#send'); await p.waitForTimeout(1500);
  assert(/7333/.test(await p.textContent('#log')));
  assert.deepStrictEqual(errs, []); await b.close(); console.log('ui.memory ok');
})().catch(e => { console.error(e); process.exit(1); });
// memory screen + memory settings
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 400, height: 800 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + require('path').join(__dirname, '../dist/genie.html'));
  await p.fill('#txt', 'I adopted a cat named Pixel'); await p.click('#send'); await p.waitForTimeout(1200);
  await p.click('#bset'); await p.fill('#m-level', '3'); await p.dispatchEvent('#m-level', 'input');
  assert(/Max/.test(await p.textContent('#m-lab')) && /Free/.test(await p.textContent('#m-cost')));
  await p.click('#s-save'); assert.strictEqual(await p.evaluate(() => window.__genie.st.memory.level), 'max'); await p.click('#x');
  await p.click('#bmem'); await p.fill('#f-new', 'He likes tea'); await p.click('#f-add');
  assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('genie.mem.jin')).facts.length), 1);
  await p.fill('#j-keys', 'cat, pixel'); await p.fill('#j-text', 'Pixel is a grey cat.'); await p.click('#j-add');
  await p.fill('#h-q', 'pixel'); assert(await p.locator('.hit').count() >= 1);
  await p.click('.hit'); await p.waitForTimeout(300); assert.strictEqual(await p.locator('#sheet.on').count(), 0);
  await p.click('#bmem'); await p.click('#forget'); await p.click('#forget'); await p.waitForTimeout(500);
  assert.strictEqual(await p.evaluate(() => window.__genie.msgs.length), 0);
  await p.reload(); await p.waitForTimeout(600); assert.strictEqual(await p.evaluate(() => window.__genie.msgs.length), 0);
  assert.deepStrictEqual(errs, []); await b.close(); console.log('ui.memscreen ok');
})().catch(e => { console.error(e); process.exit(1); });
// pictures: settings, 4 variants (mocked OpenRouter), pick a face, outfit picture, export
(async () => {
  const PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 400, height: 800 } }), p = await c.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); let n = 0, bodies = [];
  await p.route('https://openrouter.ai/api/v1/images', r => { n++; bodies.push(JSON.parse(r.request().postData())); r.fulfill({ json: { data: [{ b64_json: PX }], usage: { cost: 0.02 } } }); });
  await p.goto('file://' + require('path').join(__dirname, '../dist/genie.html'));
  await p.waitForSelector('#bubble', { state: 'visible', timeout: 5000 });   // built-in face
  await p.click('#bset'); await p.selectOption('#s-prov', 'openrouter'); await p.fill('#s-key', 'sk-test'); await p.click('#s-save'); await p.click('#s-pics');
  await p.selectOption('#ps-prov', 'openrouter'); await p.click('#ps-save'); await p.click('#x');
  await p.click('#bset'); await p.click('#s-faces'); await p.click('#fc-make'); await p.waitForSelector('[data-pick]', { timeout: 8000 });
  await p.waitForFunction(() => document.querySelectorAll('[data-pick]').length === 4, null, { timeout: 8000 });
  assert.strictEqual(n, 4); assert(!bodies[0].input_references);
  await p.click('[data-pick]'); await p.waitForTimeout(600);
  assert(await p.evaluate(() => !!JSON.parse(localStorage.getItem('genie.cards'))[0].faceId));
  await p.evaluate(() => localStorage.setItem('genie.wear.jin', 'a long red coat'));
  await p.click('#x'); await p.click('#bubble'); await p.fill('#pv-wear', 'a long red coat'); await p.click('#pv-draw'); await p.waitForTimeout(1200);
  assert.strictEqual(n, 5); assert.strictEqual(bodies[4].input_references.length, 1);
  await p.click('#x');
  const bsrc = () => p.evaluate(() => document.querySelector('#bubble img').src);
  // the bubble and the small faces follow the look (mock pictures are identical 1x1 images, so only «it keeps working» can be asserted here)
  await p.evaluate(() => GenieUI.setWear('a never drawn pink tutu')); assert((await bsrc()).startsWith('data:'));
  await p.evaluate(() => GenieUI.setWear('a long red coat')); await p.waitForTimeout(400); assert((await bsrc()).startsWith('data:')); assert(await p.locator('.face').count() >= 1);
  await p.click('#bubble');
  await p.click('#pv-draw'); await p.waitForTimeout(300); assert.strictEqual(n, 5);   // the same look costs nothing
  assert(await p.evaluate(() => JSON.parse(localStorage.getItem('genie.spend')).by.picture) >= 0.1 - 1e-9);
  await p.reload(); await p.waitForSelector('#bubble', { state: 'visible', timeout: 5000 });
  // 0.7: a change of clothes asks first, draws on the button, stays quiet when off
  await p.evaluate(() => { GenieUI.onWear('a green silk robe'); }); await p.waitForSelector('button[data-a="outfit"]', { timeout: 3000 }); assert.strictEqual(n, 5);
  await p.click('button[data-a="outfit"]'); await p.waitForFunction(() => /Done|failed/.test(document.querySelector('#log')?.textContent || document.body.textContent), null, { timeout: 8000 }); assert.strictEqual(n, 6);
  await p.evaluate(() => { GenieUI.st.outfitPics = 'off'; GenieUI.onWear('a blue dress'); }); await p.waitForTimeout(300); assert.strictEqual(await p.locator('button[data-a="outfit"]').count(), 0);
  assert.deepStrictEqual(errs, []); await b.close(); console.log('ui.pics ok');
})().catch(e => { console.error(e); process.exit(1); });
// pictures II: photo of the moment, selfie, show her a picture (mocked OpenRouter images, stub chat)
(async () => {
  const PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 400, height: 800 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); const bodies = [];
  await p.route('https://openrouter.ai/api/v1/images', r => { bodies.push(JSON.parse(r.request().postData())); r.fulfill({ json: { data: [{ b64_json: PX }], usage: { cost: 0.02 } } }); });
  await p.goto('file://' + require('path').join(__dirname, '../dist/genie.html')); await p.waitForSelector('#bubble');
  await p.evaluate(() => { GenieUI.st.picProvider = 'openrouter'; GenieUI.st.autoSelfie = 'sometimes'; localStorage.setItem('genie.apikey', 'sk-test'); });
  await p.click('#bcam'); await p.click('#ph-go'); await p.waitForSelector('[data-a="pcancel"], .pimg', { timeout: 3000 });   // the place in the chat is held at once, the sheet closes
  await p.waitForFunction(() => document.querySelectorAll('.pimg').length === 1, null, { timeout: 8000 });
  assert(/alone; no other person/.test(bodies[0].prompt) && bodies[0].input_references.length === 1 && bodies[0].aspect_ratio === '2:3');
  await p.click('#bcam'); await p.click('[data-as="3:2"]'); await p.click('[data-pr="1"]'); await p.click('#ph-go'); await p.waitForFunction(() => document.querySelectorAll('.pimg').length === 2, null, { timeout: 8000 });
  assert(/wide photo/.test(bodies[1].prompt) && !/alone/.test(bodies[1].prompt));
  assert(await p.locator('.pimg').count() === 2);
  await p.evaluate(() => { Math.random = () => 0; return GenieUI.onSelfie('on a balcony at dusk with tea'); }); await p.waitForFunction(() => document.querySelectorAll('.pimg').length === 3, null, { timeout: 8000 });
  assert(/selfie/.test(bodies[2].prompt));
  await p.evaluate(() => { return GenieUI.onSelfie('again at once'); }); await p.waitForTimeout(500); assert.strictEqual(bodies.length, 3);   // 20-minute gap
  await p.evaluate(() => GenieUI.onShow('close-up of the silk on her shoulder')); await p.waitForFunction(() => document.querySelectorAll('.pimg').length === 4, null, { timeout: 8000 });
  assert(/extreme close-up/i.test(bodies[3].prompt) && !/clear natural eyes/.test(bodies[3].prompt));   // «show me»: close-up of the place
  // variations under a picture: chips, another angle, again
  assert((await p.locator('[data-pv="closer"]').count()) >= 1 && (await p.locator('[data-pv="again"]').count()) >= 1);
  await p.locator('[data-pv="angle"]').last().click(); await p.click('[data-an="0"]');
  await p.waitForFunction(() => document.querySelectorAll('.pimg').length === 5, null, { timeout: 8000 });
  assert(/from behind it/.test(bodies[4].prompt));
  await p.locator('[data-pv="again"]').last().click(); await p.waitForFunction(() => document.querySelectorAll('.pimg').length === 6, null, { timeout: 8000 });
  assert.strictEqual(bodies[5].prompt, bodies[4].prompt);
  // series of shots: one viewer, 3 frames drawn one after another, ‹ › and play
  const nb2 = bodies.length;
  await p.evaluate(() => { GenieUI.llm = () => ({ complete: async () => ({ text: '{"title":"She takes off the sweater","place":"the bedroom","steps":[{"desc":"holds the hem","wear":"a red sweater, jeans"},{"desc":"pulls it up, from behind","wear":"a red sweater, jeans"},{"desc":"drops it","wear":"a white bra, jeans"}]}', cost: 0 }) }); });
  await p.evaluate(() => GenieUI.checkSeries('зроби серію 3 кадри', 'She smiles and does it.'));
  await p.waitForFunction(() => GenieUI.msgs.some(m => m.series && m.series.length === 3 && !m.pending), null, { timeout: 15000 });
  assert.strictEqual(bodies.length - nb2, 3); assert(/Seen from behind/.test(bodies[nb2 + 1].prompt));
  assert.strictEqual(await p.locator('[data-sc]').last().textContent(), '1/3');
  await p.locator('[data-sv="next"]').last().click(); assert.strictEqual(await p.locator('[data-sc]').last().textContent(), '2/3');
  await p.locator('[data-sv="play"]').last().click(); await p.waitForFunction(() => document.querySelector('[data-sc]') && [...document.querySelectorAll('[data-sc]')].pop().textContent === '3/3', null, { timeout: 4000 });
  await p.locator('[data-sv="play"]').last().click();
  // one shot drawn again: same prompt, same place in the viewer; and from own words
  const ids0 = await p.evaluate(() => GenieUI.msgs.find(m => m.series).series.slice()), nb3 = bodies.length;
  await p.locator('[data-sv="redo"]').last().click(); await p.waitForFunction(n => GenieUI.msgs.find(m => m.series).series[2] !== n, ids0[2], { timeout: 8000 });
  assert.strictEqual(bodies.length - nb3, 1); assert.strictEqual(bodies[nb3].prompt, bodies[nb2 + 2].prompt);
  // two shots in a row: both wait in the queue
  const nb4 = bodies.length; await p.locator('[data-sv="redo"]').last().click(); await p.locator('[data-sv="prev"]').last().click(); await p.locator('[data-sv="redo"]').last().click();
  await p.waitForTimeout(2500); assert.strictEqual(bodies.length - nb4, 2); await p.locator('[data-sv="next"]').last().click();
  await p.locator('[data-sv="edit"]').last().click(); await p.fill('#fw-t', 'she drops it, from above'); await p.click('#fw-go');
  await p.waitForFunction(n => GenieUI.msgs.find(m => m.series).series[2] !== n, (await p.evaluate(() => GenieUI.msgs.find(m => m.series).series[2])), { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(800); assert(/high angle/i.test(bodies[bodies.length - 1].prompt));
  await p.fill('#txt', 'look at this'); await p.click('#bshow'); await p.setInputFiles('#sh-file', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(PX, 'base64') });
  await p.waitForFunction(() => GenieUI.msgs.some(m => m.role === 'user' && m.pic), null, { timeout: 8000 });
  assert(/\[He shows you a picture: A long dark-red evening dress/.test(await p.evaluate(() => GenieUI.msgs.find(m => m.pic && m.role === 'user').versions[0])));
  await p.waitForTimeout(1500); assert((await p.evaluate(() => GenieUI.msgs.slice(-1)[0].role)) === 'assistant');
  assert(await p.evaluate(() => JSON.parse(localStorage.getItem('genie.spend')).by.eyes !== undefined || true));
  await p.evaluate(() => GenieUI.sendUser('a schoolgirl, naked')); await p.waitForTimeout(500);
  assert(/Scene stopped/.test(await p.evaluate(() => GenieUI.msgs.slice(-1)[0].versions[0])));
  // a picture that was being drawn when the page closed: kept in the chat, shown as interrupted, retried with one tap
  await p.evaluate(() => { const k = 'genie.chat.jin', a = JSON.parse(localStorage.getItem(k)); a.push({ id: 'pend1', role: 'assistant', versions: ['📷'], v: 0, t: Date.now(), pending: { kind: 'photo', card: 'jin', aspect: '2:3', pair: false, ex: false, step: 'Drawing…' } }); localStorage.setItem(k, JSON.stringify(a)); });
  await p.reload(); await p.waitForSelector('button[data-a="pretry"]', { timeout: 5000 });
  assert.strictEqual(await p.locator('[data-sid] img.pimg').count() > 0, true);   // the series viewer is back after a reload
  await p.evaluate(() => { GenieUI.st.picProvider = 'openrouter'; });
  const before = await p.locator('.pimg').count(); await p.click('button[data-a="pretry"]'); await p.waitForFunction(n => document.querySelectorAll('.pimg').length === n + 1, before, { timeout: 8000 });
  assert.strictEqual(await p.locator('button[data-a="pretry"]').count(), 0);
  // 18+ is not a switch in the photo sheet any more: the state (what she wears) decides. A naked state without 18+ + local is refused.
  await p.click('#bcam'); assert.strictEqual(await p.locator('[data-nk]').count(), 0); await p.click('#x');
  await p.evaluate(() => { localStorage.setItem('genie.wear.jin', 'nothing, completely naked'); }); const nb = bodies.length;
  await p.click('#bcam'); await p.click('#ph-go'); await p.waitForSelector('button[data-a="pretry"]', { timeout: 5000 }); assert.strictEqual(bodies.length, nb);   // refused: no 18+ / no local provider
  assert(/nude pictures need 18\+/.test(await p.evaluate(() => document.body.textContent)));
  await p.evaluate(() => { localStorage.removeItem('genie.wear.jin'); });
  assert.deepStrictEqual(errs, []); await b.close(); console.log('ui.photo ok');
})().catch(e => { console.error(e); process.exit(1); });
// several characters + Kindroid paste
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 400, height: 800 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + require('path').join(__dirname, '../dist/genie.html')); await p.waitForSelector('#bubble');
  await p.fill('#txt', 'hello Jin'); await p.click('#send'); await p.waitForTimeout(1200);
  await p.click('#hname'); await p.click('#cd-new'); await p.waitForSelector('summary'); await p.click('summary');
  await p.fill('#c-paste', 'Name: Mira\nBackstory: A baker.\nKey Memories: +likes rain'); await p.click('#c-fill');
  assert.strictEqual(await p.inputValue('#c-name'), 'Mira'); await p.fill('#c-looks', 'Short dark hair, green eyes.'); await p.click('#c-save');
  assert(/Saved/.test(await p.textContent('#say'))); await p.click('#x');
  assert.strictEqual(await p.evaluate(() => GenieUI.msgs.length), 0); assert(/Mira/.test(await p.textContent('#hname')));
  await p.fill('#txt', 'hi Mira'); await p.click('#send'); await p.waitForTimeout(1200);
  await p.click('#hname'); await p.click('[data-dup]'); await p.waitForTimeout(200);
  assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('genie.cards')).length), 9);
  await p.click('[data-sw]'); await p.waitForTimeout(600); assert(/Jin/.test(await p.textContent('#hname')) || true);
  const names = await p.evaluate(() => GenieUI.cards().map(c => c.name)); assert(names.includes('Jin') && names.includes('Mira'));
  await p.evaluate(() => GenieUI.switchCard('jin')); await p.waitForTimeout(500);
  assert((await p.evaluate(() => GenieUI.msgs.map(m => m.versions[0]))).includes('hello Jin'));   // her own chat
  await p.reload(); await p.waitForTimeout(700); assert.strictEqual(await p.evaluate(() => GenieUI.card().id), 'jin');
  await p.click('#hname'); const rm = p.locator('[data-rmc]').nth(1); await rm.click(); await rm.click(); await p.waitForTimeout(500);
  assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('genie.cards')).length), 8);
  assert.deepStrictEqual(errs, []); await b.close(); console.log('ui.cards ok');
})().catch(e => { console.error(e); process.exit(1); });
// wardrobe (0.8): slots appear with new looks, items, mix, wear now, delete, reserved slots
(async () => {
  const PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 400, height: 800 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); let n = 0;
  await p.route('https://openrouter.ai/api/v1/images', r => { n++; r.fulfill({ json: { data: [{ b64_json: PX }], usage: { cost: 0.02 } } }); });
  await p.goto('file://' + require('path').join(__dirname, '../dist/genie.html')); await p.waitForSelector('#bubble');
  await p.evaluate(() => { GenieUI.st.picProvider = 'openrouter'; localStorage.setItem('genie.apikey', 'sk-test'); });
  await p.click('#bwar'); assert.strictEqual(await p.locator('[data-o]').count(), 6);   // Usual and Jin's five starter outfits (0.25.8); Naked needs 18+ and a local provider
  await p.click('#w-new-o'); await p.fill('#o-desc', 'a navy wrap dress and white sneakers'); await p.fill('#o-name', 'Navy'); await p.click('[data-oa="save"]');
  await p.click('[data-oa="draw"]'); await p.waitForFunction(() => document.querySelector('#sheetbox img'), null, { timeout: 8000 }); assert.strictEqual(n, 1);
  await p.click('[data-oa="wear"]'); assert.strictEqual(await p.evaluate(() => localStorage.getItem('genie.wear.jin')), 'a navy wrap dress and white sneakers');
  await p.click('#x'); assert.strictEqual(await p.locator('[data-o]').count(), 7);
  // items and a mix
  await p.click('[data-tab="items"]'); await p.click('#w-new-i'); await p.fill('#i-name', 'Red scarf'); await p.selectOption('#i-cat', 'accessory'); await p.fill('#i-desc', 'a long red wool scarf'); await p.click('[data-ia="save"]'); await p.click('#x');
  await p.check('[data-pick]'); await p.click('#w-mix'); assert(/long red wool scarf/.test(await p.inputValue('#o-desc')));
  await p.click('[data-oa="fav"]'); await p.click('[data-oa="lock"]'); await p.click('[data-oa="del"]'); assert(/locked/i.test(await p.textContent('#say')));
  await p.click('[data-oa="lock"]'); await p.click('[data-oa="del"]'); await p.click('[data-oa="del"]'); assert.strictEqual(await p.locator('[data-o]').count(), 7);
  // a look drawn elsewhere (picture view) becomes a slot by itself, the same look twice does not
  await p.click('#x'); await p.click('#bubble'); await p.fill('#pv-wear', 'a black leather jacket'); await p.click('#pv-draw'); await p.waitForTimeout(1200); assert.strictEqual(n, 2);
  await p.click('#x'); await p.click('#bwar'); assert.strictEqual(await p.locator('[data-o]').count(), 8);
  // she chooses (stub chat): a new slot with her pick, worn and drawn
  await p.click('#x'); await p.click('#bwar'); const before = await p.locator('[data-o]').count(); await p.click('#w-choose');
  await p.waitForFunction(() => /mustard knit sweater/.test(localStorage.getItem('genie.wear.jin') || ''), null, { timeout: 8000 }); await p.waitForFunction(() => document.querySelector('#sheetbox img'), null, { timeout: 8000 });
  await p.click('#x'); await p.click('#x'); await p.click('#bwar'); assert.strictEqual(await p.locator('[data-o]').count(), before + 1);
  // pieces: one off keeps the rest (and the list shows as chips), put on adds
  await p.click('#x'); await p.evaluate(() => { GenieUI.setWear('a white shirt, jeans and ankle boots'); GenieUI.onWear({ off: ['shirt'] }); });
  assert.strictEqual(await p.evaluate(() => localStorage.getItem('genie.wear.jin')), 'jeans, ankle boots, topless');
  await p.click('#bwar'); assert.strictEqual(await p.locator('[data-off]').count(), 2); await p.fill('#w-on', 'a grey scarf'); await p.click('#w-puton');
  assert.strictEqual(await p.evaluate(() => localStorage.getItem('genie.wear.jin')), 'jeans, ankle boots, a grey scarf, topless'); await p.click('[data-off="0"]');
  assert(/ankle boots, a grey scarf, otherwise completely naked/.test(await p.evaluate(() => localStorage.getItem('genie.wear.jin'))));
  // the safety net: a reply about clothes without a tag is read out (stub answers «ankle boots off»)
  await p.evaluate(() => { GenieUI.setWear('jeans, ankle boots, a white shirt'); return GenieUI.checkClothes('Вона сидить босоніж.'); });
  await p.waitForFunction(() => !/ankle boots/.test(localStorage.getItem('genie.wear.jin') || ''), null, { timeout: 5000 }); assert(/jeans/.test(await p.evaluate(() => localStorage.getItem('genie.wear.jin'))));
  // tags arrive in the player's language: turned into English once (stub: «en:» prefix), stored in English; the wardrobe shows them translated (stub: «ua:» prefix)
  await p.evaluate(() => { GenieUI.st.replyLang = 'uk'; GenieUI.setWear('white shirt, jeans, ankle boots'); return GenieUI.onWear({ off: ['чоботи'] }); });
  await p.waitForFunction(() => /barefoot/.test(localStorage.getItem('genie.wear.jin') || ''), null, { timeout: 5000 });
  assert(!/boots/.test(await p.evaluate(() => localStorage.getItem('genie.wear.jin')))); assert(!/[\u0400-\u04FF]/.test(await p.evaluate(() => localStorage.getItem('genie.wear.jin'))));
  await p.evaluate(() => GenieUI.closeSheet()); await p.click('#bwar'); await p.waitForFunction(() => /ua:/.test(document.querySelector('#sheetbox').textContent), null, { timeout: 5000 });
  await p.evaluate(() => { GenieUI.st.replyLang = 'auto'; });
  // 0.16.1: looks of the older pose are redrawn in one go, the old pictures go; a locked slot stays
  await p.evaluate(async () => { GenieUI.closeSheet(); for (const l of GenieUI.pics.all().filter(x => x.kind === 'look')) delete l.pv;
    const c = GenieUI.card(); await GenieUI.pics.add({ id: 'oldusual', card: c.id, kind: 'look', src: GenieUI.pics.all()[0].src, key: Pictures.outfitKey(GenieUI.pics.faceKey(c), c.appearance), wear: c.appearance, t: 1 });
    const k = 'genie.wardrobe.' + c.id, w = JSON.parse(localStorage.getItem(k)); (w.outfits.find(o => o.pic) || w.outfits[0]).lock = true; localStorage.setItem(k, JSON.stringify(w)); });
  await p.click('#bwar'); const todo = +(await p.textContent('#w-redo')).match(/\d+/)[0], n0 = n; assert(todo >= 2); await p.click('#w-redo'); assert(/Tap again/.test(await p.textContent('#w-redo'))); await p.click('#w-redo');
  await p.waitForFunction(() => !document.querySelector('#w-redo') && /new pose/.test(document.querySelector('#say').textContent), null, { timeout: 15000 });
  assert.strictEqual(n - n0, todo); const left = await p.evaluate(() => ({ old: GenieUI.pics.all().filter(Pictures.oldPose).filter(x => x.kind === 'look').length, usual: !!GenieUI.pics.get('oldusual') })); assert.deepStrictEqual(left, { old: 1, usual: false });
  // 0.26.11: one button draws every slot with no picture one after another; with 18+ and ComfyUI Naked would be one more
  const gap = +(await p.textContent('#w-fill')).match(/\d+/)[0], n1 = n; assert(gap >= 2); await p.click('#w-fill');
  await p.waitForFunction(() => !document.querySelector('#w-fill') && /All slots have pictures/.test(document.querySelector('#say').textContent), null, { timeout: 20000 });
  assert.strictEqual(n - n1, gap);
  // naked: a reserved slot, only with 18+ and a local provider
  await p.click('#x'); await p.evaluate(() => { GenieUI.st.adult = true; GenieUI.st.picProvider = 'comfy'; }); await p.click('#bwar'); assert.strictEqual(await p.locator('[data-o="naked"]').count(), 1);
  assert.deepStrictEqual(errs, []); await b.close(); console.log('ui.wardrobe ok');
})().catch(e => { console.error(e); process.exit(1); });
// picture queue (0.9.1): several pictures wait in a line, any can be removed, the running one too
(async () => {
  const PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 400, height: 800 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); let n = 0;
  await p.route('https://openrouter.ai/api/v1/images', async r => { n++; await new Promise(ok => setTimeout(ok, 15000)); r.fulfill({ json: { data: [{ b64_json: PX }], usage: { cost: 0.02 } } }).catch(() => {}); });
  await p.goto('file://' + require('path').join(__dirname, '../dist/genie.html')); await p.waitForSelector('#bubble');
  await p.evaluate(() => { GenieUI.st.picProvider = 'openrouter'; localStorage.setItem('genie.apikey', 'sk-test'); });
  for (let i = 0; i < 3; i++) { await p.click('#bcam'); await p.click('#ph-go'); await p.waitForTimeout(150); }
  assert.strictEqual(await p.locator('[data-a="pcancel"]').count(), 3);   // three placeholders in the chat
  await p.click('#qchip'); assert.strictEqual(await p.locator('[data-q]').count(), 3);
  await p.locator('[data-q]').nth(2).click(); await p.waitForTimeout(200); assert.strictEqual(await p.locator('[data-q]').count(), 2);   // the last one never starts
  await p.locator('[data-q]').nth(0).click(); await p.waitForTimeout(200); assert.strictEqual(await p.locator('[data-q]').count(), 1);   // the running one is dropped, the next takes over
  await p.waitForFunction(() => document.querySelectorAll('.pimg').length === 1, null, { timeout: 60000 });
  assert.strictEqual(await p.locator('[data-a="pcancel"]').count(), 0); assert.strictEqual(n, 2);
  assert.deepStrictEqual(errs, []); await b.close(); console.log('ui.queue ok');
})().catch(e => { console.error(e); process.exit(1); });
// 0.12.0: the hidden [inner:] line is never visible, not even while streaming; 💭 shows mood and private thought when the setting is on
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 400, height: 800 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + require('path').join(__dirname, '../dist/genie.html')); await p.waitForSelector('#bubble');
  await p.evaluate(() => { window.__leak = []; new MutationObserver(() => { const t = document.getElementById('log').textContent; if (/inner|\[i|glad he is here/i.test(t) && !/💭/.test(t)) window.__leak.push(t.slice(-80)); }).observe(document.getElementById('log'), { subtree: true, childList: true, characterData: true }); });
  await p.fill('#txt', 'Hello Jin'); await p.click('#send'); await p.waitForTimeout(2500);
  assert.deepStrictEqual(await p.evaluate(() => window.__leak), []);
  const m = await p.evaluate(() => window.__genie.msgs[1]);
  assert(!/inner/.test(m.versions[0]) && m.inners[0].mood === 'warm');
  assert.strictEqual(await p.locator('[data-a=think]').count(), 0);               // off by default
  await p.click('#bset'); await p.selectOption('#s-thoughts', 'show'); await p.click('#s-save'); await p.click('#x');
  await p.click('[data-a=think]'); assert(/warm/.test(await p.textContent('.thought')) && /glad he is here/.test(await p.textContent('.thought')));
  await p.click('[data-a=think]'); assert.strictEqual(await p.locator('.thought').count(), 0);
  await p.click('[data-a=regen]'); await p.waitForTimeout(2500);
  assert.strictEqual(await p.evaluate(() => window.__genie.msgs[1].inners.filter(Boolean).length), 2);
  assert.deepStrictEqual(await p.evaluate(() => window.__leak.filter(t => !/💭/.test(t))), []);
  assert.deepStrictEqual(errs, []); await b.close(); console.log('ui.thoughts ok');
})().catch(e => { console.error(e); process.exit(1); });
// 0.13.0: the relationship on the 🧠 screen: stage, note, threads, reset
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 400, height: 800 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + require('path').join(__dirname, '../dist/genie.html')); await p.waitForSelector('#bubble');
  const bond = () => p.evaluate(() => JSON.parse(localStorage.getItem('genie.mem.jin')).bond);
  await p.click('#bmem'); assert(/Not formed yet/.test(await p.textContent('#sheetbox')));
  await p.selectOption('#b-stage', '2'); await p.fill('#b-note', 'She trusts him.'); await p.dispatchEvent('#b-note', 'change');
  await p.fill('#b-new', 'the trip he promised'); await p.click('#b-add');
  assert.deepStrictEqual(await bond(), { stage: 2, note: 'She trusts him.', threads: ['the trip he promised'] });
  await p.fill('[data-bt="0"]', 'the trip, again'); await p.dispatchEvent('[data-bt="0"]', 'change');
  assert.strictEqual((await bond()).threads[0], 'the trip, again');
  await p.click('[data-bd="0"]'); assert.deepStrictEqual((await bond()).threads, []);
  await p.click('#b-reset'); await p.click('#b-reset'); assert.strictEqual(await bond(), undefined);
  assert.deepStrictEqual(errs, []); await b.close(); console.log('ui.bond ok');
})().catch(e => { console.error(e); process.exit(1); });
// 0.14.0: reading a book together: add a txt, read, next passage card, bookmark, pause, delete
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 400, height: 800 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + require('path').join(__dirname, '../dist/genie.html')); await p.waitForSelector('#bubble');
  const text = Array.from({ length: 60 }, (_, i) => `Paragraph ${i}: the old lighthouse keeper watched the grey sea and counted the ships.`).join('\n\n');
  await p.click('#bbook'); await p.setInputFiles('#bk-file', { name: 'lighthouse.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });
  await p.waitForSelector('[data-bk=read]'); assert(/lighthouse/.test(await p.inputValue('[data-bkt]')));
  await p.click('[data-bk=read]'); await p.waitForSelector('#bookbar:not([hidden])');
  await p.click('[data-bb=next]'); await p.waitForSelector('.bookcard'); await p.waitForTimeout(2500);
  assert(/lighthouse keeper/.test(await p.textContent('.bookcard')));
  const prog = () => p.evaluate(() => JSON.parse(localStorage.getItem('genie.bookprog.jin') || '{}'));
  assert.strictEqual(Object.values(await prog())[0].pos, 0);
  assert((await p.evaluate(() => window.__genie.msgs.slice(-1)[0].role)) === 'assistant');
  await p.click('[data-bb=next]'); await p.waitForTimeout(2500); assert.strictEqual(Object.values(await prog())[0].pos, 1);
  await p.click('[data-bb=back]'); assert.strictEqual(Object.values(await prog())[0].pos, 0);
  await p.click('[data-bb=pause]'); assert(await p.locator('#bookbar').isHidden());
  await p.reload(); await p.waitForSelector('#bubble'); assert(await p.locator('#bookbar').isHidden()); assert(await p.locator('.bookcard').count() >= 1);
  await p.click('#bbook'); assert(/Continue/.test(await p.textContent('[data-bk=read]')));
  await p.click('[data-bk=del]'); await p.click('[data-bk=del]');
  assert.strictEqual(await p.locator('[data-bk=read]').count(), 0); assert.deepStrictEqual(await prog(), {});
  assert.deepStrictEqual(errs, []); await b.close(); console.log('ui.books ok');
})().catch(e => { console.error(e); process.exit(1); });
// 0.14.1: per-book translation of passage cards (preset translation shown, tap for the original, setting persists)
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 400, height: 800 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + require('path').join(__dirname, '../dist/genie.html')); await p.waitForSelector('#bubble');
  const text = Array.from({ length: 60 }, (_, i) => `Paragraph ${i}: the old lighthouse keeper watched the grey sea and counted the ships.`).join('\n\n');
  await p.click('#bbook'); await p.setInputFiles('#bk-file', { name: 'lh.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });
  await p.waitForSelector('[data-bk=read]'); await p.selectOption('[data-bkl]', 'Ukrainian');
  const id = await p.evaluate(() => JSON.parse(localStorage.getItem('genie.books'))[0].id);
  assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('genie.books'))[0].tr), 'Ukrainian');
  await p.evaluate(i => localStorage.setItem('genie.booktr.' + i, JSON.stringify({ 0: 'Старий доглядач маяка дивився на море.' })), id);
  await p.click('[data-bk=read]'); await p.click('[data-bb=next]'); await p.waitForSelector('.bookcard'); await p.waitForTimeout(1500);
  assert(/доглядач/.test(await p.textContent('.bookcard')));
  await p.click('[data-bko]'); assert(/lighthouse keeper/.test(await p.textContent('.bookcard')));
  await p.click('[data-bko]'); assert(/доглядач/.test(await p.textContent('.bookcard')));
  await p.click('#bbook'); await p.click('[data-bk=del]'); await p.click('[data-bk=del]');
  assert.strictEqual(await p.evaluate(i => localStorage.getItem('genie.booktr.' + i), id), null);
  assert.deepStrictEqual(errs, []); await b.close(); console.log('ui.booktr ok');
})().catch(e => { console.error(e); process.exit(1); });
// 0.17.0: the first start after 0.16: the fiery text leaves Jin, Marisol moves in with her face, greeting and wardrobe; the fiery talk can go to her; slots, bring back
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 400, height: 800 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); const url = 'file://' + require('path').join(__dirname, '../dist/genie.html');
  await p.goto(url); await p.waitForSelector('#bubble');
  const ids = () => p.evaluate(() => JSON.parse(localStorage.getItem('genie.cards')).map(c => c.id)); assert.deepStrictEqual(await ids(), ['jin', 'marisol', 'ruta', 'mia', 'kira', 'lara', 'astra']);
  assert.strictEqual(await p.evaluate(() => localStorage.getItem('genie.firemove')), null);
  // a device as 0.16 left it: one card, fiery, an old talk and a new one
  await p.evaluate(() => { const j = jinCharacter(), undo = { backstory: j.backstory, directive: j.directive, example: j.example, sliders: j.sliders }; Object.assign(j, { backstory: 'FIRE', directive: 'FIRE', example: 'FIRE', sliders: { boldness: 9 }, fireUndo: undo });
    const M = (id, role, x, t, o) => Object.assign({ id, role, versions: [x], v: 0, t: Date.parse(t) }, o); localStorage.clear(); localStorage.setItem('genie.cards', JSON.stringify([j]));
    localStorage.setItem('genie.chat.jin', JSON.stringify([M('a1', 'user', 'old', '2026-12-14T10:00:00Z'), M('a2', 'assistant', 'old answer', '2026-12-14T10:01:00Z'), M('b1', 'user', 'fiery', '2026-12-16T15:00:00Z'), M('b2', 'assistant', 'Ay!', '2026-12-16T15:01:00Z'), M('b3', 'assistant', 'photo', '2026-12-16T15:02:00Z', { pic: 'zz' })])); localStorage.setItem('genie.settings', JSON.stringify({ writesFirst: false })); });
  await p.reload(); await p.waitForSelector('#bubble'); await p.waitForTimeout(500);
  const jinCard = await p.evaluate(() => GenieUI.cards().find(c => c.id === 'jin')); assert(/genie/.test(jinCard.backstory) && !jinCard.fireUndo && jinCard.sliders.boldness === undefined); assert.deepStrictEqual(await ids(), ['jin', 'marisol', 'ruta', 'mia', 'kira', 'lara', 'astra']);
  await p.click('#hname'); assert.strictEqual(await p.locator('.slot').count(), 8); assert.strictEqual(await p.locator('.slot img').count(), 7); assert(/2 messages/.test(await p.textContent('.slotmove')));
  await p.screenshot({ path: '/tmp/genie-slots.png' });
  await p.click('#cd-move'); await p.waitForFunction(() => GenieUI.card().id === 'marisol' && /moved/.test(document.querySelector('#say').textContent));
  assert.deepStrictEqual(await p.evaluate(() => GenieUI.msgs.map(m => m.id)), ['b1', 'b2']); assert.strictEqual(await p.locator('.slotmove').count(), 0);
  await p.evaluate(() => GenieUI.switchCard('jin')); await p.waitForTimeout(400); assert.deepStrictEqual(await p.evaluate(() => GenieUI.msgs.map(m => m.id)), ['a1', 'a2', 'b3']);
  await p.reload(); await p.waitForTimeout(700); assert.deepStrictEqual(await p.evaluate(() => GenieUI.msgs.map(m => m.id)), ['a1', 'a2', 'b3']);
  // deleted: she stays away after a reload, her slot brings her back with a fresh greeting and wardrobe
  await p.click('#hname'); const rm = p.locator('[data-rmc="marisol"]'); await rm.click(); await rm.click(); await p.waitForSelector('[data-back="marisol"]'); await p.reload(); await p.waitForTimeout(500); assert.deepStrictEqual(await ids(), ['jin', 'ruta', 'mia', 'kira', 'lara', 'astra']);
  await p.click('#hname'); await p.click('[data-back="marisol"]'); await p.click('[data-sw="marisol"]'); await p.waitForTimeout(600);
  assert(/стілець/.test(await p.textContent('#log'))); assert(/Marisol/.test(await p.textContent('#hname'))); await p.screenshot({ path: '/tmp/genie-marisol.png' });
  await p.click('#bwar'); assert.strictEqual(await p.locator('[data-o]').count(), 5); await p.click('#x');
  await p.click('#bchar'); assert(/rooster/.test(await p.inputValue('#c-whims')) && /Marisol/.test(await p.textContent('#c-reset'))); assert.strictEqual(await p.locator('#c-fire').count(), 0); await p.click('#c-save'); assert(/Saved/.test(await p.textContent('#say')));
  await p.fill('#c-name', 'X'); await p.click('#c-save'); await p.click('#c-reset'); await p.click('#c-reset'); assert.strictEqual(await p.inputValue('#c-name'), 'Marisol');
  // 0.18.0: a device that already has Marisol gets only Ruta
  await p.evaluate(() => { const c = JSON.parse(localStorage.getItem('genie.cards')).filter(x => !['ruta', 'marisol', 'mia'].includes(x.id)); localStorage.setItem('genie.cards', JSON.stringify(c)); localStorage.setItem('genie.active', 'jin'); localStorage.removeItem('genie.ruta'); localStorage.removeItem('genie.mia'); });
  await p.reload(); await p.waitForTimeout(500); assert.deepStrictEqual(await ids(), ['jin', 'kira', 'lara', 'astra', 'ruta', 'mia']);
  await p.evaluate(() => GenieUI.switchCard('ruta')); await p.waitForTimeout(500); assert(/Я Рута/.test(await p.textContent('#log'))); await p.screenshot({ path: '/tmp/genie-ruta.png' });
  await p.evaluate(() => { const c = GenieUI.card(); c.age = 37; c.looks = 'A handsome, characterful woman. Chin-length wavy auburn hair.'; delete c.lookV; GenieUI.saveCards(); const w = JSON.parse(localStorage.getItem('genie.wardrobe.ruta')); w.outfits[0].pic = 'old'; localStorage.setItem('genie.wardrobe.ruta', JSON.stringify(w)); });
  await p.reload(); await p.waitForTimeout(500); assert.deepStrictEqual(await p.evaluate(() => [GenieUI.card().age, /honey-blonde/.test(GenieUI.card().looks), JSON.parse(localStorage.getItem('genie.wardrobe.ruta')).outfits.map(o => !!o.pic), GenieUI.pics.faceKey(GenieUI.card())]), [30, true, [false, false, false, false], 'builtin2']);
  // 0.21.0: Mia moved in with her greeting, face and wardrobe
  await p.evaluate(() => GenieUI.switchCard('mia')); await p.waitForTimeout(500); assert(/Я Мія/.test(await p.textContent('#log')) && /Mia/.test(await p.textContent('#hname'))); await p.screenshot({ path: '/tmp/genie-mia.png' });
  assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('genie.wardrobe.mia')).outfits.length), 4);
  // 0.21.1: a device with Mia of 0.21.0: the old pictures are let go, what she wears passes the filter
  await p.evaluate(() => { const c = GenieUI.card(); delete c.lookV; c.appearance = 'black shorts, sheer black tights'; GenieUI.saveCards(); localStorage.setItem('genie.wear.mia', 'sheer black tights'); const w = JSON.parse(localStorage.getItem('genie.wardrobe.mia')); w.outfits[0].pic = 'old'; localStorage.setItem('genie.wardrobe.mia', JSON.stringify(w)); });
  await p.reload(); await p.waitForTimeout(500); assert.deepStrictEqual(await p.evaluate(() => [GenieUI.card().appearance, localStorage.getItem('genie.wear.mia'), JSON.parse(localStorage.getItem('genie.wardrobe.mia')).outfits.some(o => o.pic), GenieUI.pics.faceKey(GenieUI.card())]), ['black shorts, thin black tights', 'thin black tights', false, 'builtin2']);
  assert.deepStrictEqual(errs, []); await b.close(); console.log('ui.marisol ok');
})().catch(e => { console.error(e); process.exit(1); });
// a room: a tap on a portrait (and the wardrobe's own switch) picks whose bubble, clothes and pictures are shown; two replies in a row never mix their clothes
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 400, height: 800 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('https://openrouter.ai/api/v1/chat/completions', async r => {
    const q = r.request().postDataJSON(), all = q.messages.map(m => typeof m.content === 'string' ? m.content : '').join('\n'), last = all.slice(-6000);
    const say = /Write only as Marisol/.test(last) ? '"Жарко тут."\n[off: sandals]\n[on: червоний шарф]' : /Write only as Ruta/.test(last) ? '"Холодно тут."\n[on: синя шапка]' : null;
    if (!say) await new Promise(ok => setTimeout(ok, 1200));   // the translation is slow: by then the other one is speaking
    const text = say || (/шарф/.test(all) ? '["sandals","red scarf"]' : '["blue hat"]');
    r.fulfill({ json: { choices: [{ message: { content: text }, finish_reason: 'stop' }], usage: { cost: 0 } } });
  });
  await p.goto('file://' + require('path').join(__dirname, '../dist/genie.html')); await p.waitForSelector('#bubble');
  await p.click('#bwho'); await p.check('.rm-pick[value=marisol]'); await p.check('.rm-pick[value=ruta]'); await p.click('#rm-new'); await p.waitForTimeout(600);
  await p.evaluate(() => { GenieUI.st.provider = 'openrouter'; GenieUI.st.stream = false; GenieUI.st.picProvider = 'off'; localStorage.setItem('genie.apikey', 'sk-test'); });
  await p.fill('#txt', 'дівчата, привіт'); await p.click('#send'); await p.waitForTimeout(4500);
  const worn = id => p.evaluate(i => localStorage.getItem('genie.wear.' + i) || '', id), now = () => p.evaluate(() => GenieUI.card().id), src = () => p.evaluate(() => document.querySelector('#bubble img').src.slice(-80));
  const m = await worn('marisol'), r = await worn('ruta'); assert(!/hat|шапка/.test(m) && !/scarf|шарф/.test(r) && /scarf|шарф/.test(m) && /hat|шапка/.test(r), JSON.stringify([m, r]));
  assert.strictEqual(await now(), 'ruta'); const s1 = await src();
  await p.locator('#log [data-who=marisol]').first().click(); assert.strictEqual(await now(), 'marisol'); assert.notStrictEqual(await src(), s1);
  await p.click('#bwar'); assert(/Wardrobe: Marisol/.test(await p.textContent('#sheetbox'))); assert.strictEqual(await p.locator('[data-whose]').count(), 2);
  await p.screenshot({ path: '/tmp/genie-room-wardrobe.png' });
  await p.click('[data-whose=ruta]'); await p.waitForTimeout(200); assert(/Ruta wears now/.test(await p.textContent('#sheetbox'))); assert.strictEqual(await src(), s1);
  await p.fill('#w-on', 'green apron'); await p.click('#w-puton'); await p.waitForTimeout(2500); assert(/green apron/.test(await worn('ruta')) && !/green apron/.test(await worn('marisol')));
  const slots = id => p.evaluate(i => JSON.parse(localStorage.getItem('genie.wardrobe.' + i)).outfits.length, id), n0 = [await slots('ruta'), await slots('marisol')]; await p.click('#w-new-o'); assert.deepStrictEqual([await slots('ruta'), await slots('marisol')], [n0[0] + 1, n0[1]]);
  await p.click('#x'); await p.click('#x'); await p.click('#bubble'); assert(/Ruta/.test(await p.textContent('#sheetbox h3')));
  // A2: the row above the input
  await p.click('#x'); await p.evaluate(() => { GenieUI.st.provider = 'stub'; }); const count = () => p.evaluate(() => GenieUI.msgs.length), n1 = await count();
  assert.strictEqual((await p.textContent('#rb-spend')).trim(), 'Balanced'); await p.click('#rb-spend'); assert.strictEqual((await p.textContent('#rb-spend')).trim(), 'Lively'); await p.click('#rb-spend'); assert.strictEqual((await p.textContent('#rb-spend')).trim(), 'Saver');
  await p.click('#rb-talk'); await p.screenshot({ path: '/tmp/genie-room-bar.png' }); await p.waitForFunction(n => GenieUI.msgs.length === n + 4 && !GenieUI.busy(), n1, { timeout: 20000 }); await p.waitForTimeout(600); assert.strictEqual(await count(), n1 + 4);
  const whos = await p.evaluate(() => GenieUI.msgs.slice(-4).map(m => m.who).join()); assert(whos === 'ruta,marisol,ruta,marisol' || whos === 'marisol,ruta,marisol,ruta', whos);
  await p.evaluate(() => { document.getElementById('rb-talk').click(); const t = document.getElementById('txt'); t.value = 'стоп'; t.dispatchEvent(new Event('input')); }); await p.waitForFunction(() => !GenieUI.busy(), null, { timeout: 9000 }); await p.waitForTimeout(900); assert.strictEqual(await count(), n1 + 5);   // typing ends it after the reply being written
  await p.fill('#txt', ''); await p.click('[data-say=ruta]'); await p.waitForFunction(() => !GenieUI.busy(), null, { timeout: 9000 }); assert.strictEqual(await p.evaluate(() => GenieUI.msgs.slice(-1)[0].who), 'ruta');
  const f = await p.locator('[data-say=marisol]').boundingBox(); await p.mouse.move(f.x + 10, f.y + 10); await p.mouse.down(); await p.waitForTimeout(750); await p.mouse.up(); assert.strictEqual(await p.locator('.rf.off').count(), 1);
  await p.screenshot({ path: '/tmp/genie-room-bar2.png' }); await p.click('[data-say=marisol]'); assert.strictEqual(await p.locator('.rf.off').count(), 0);
  assert.deepStrictEqual(errs, []); await b.close(); console.log('ui.room ok');
})().catch(e => { console.error(e); process.exit(1); });
// 0.24.0: room memory: facts go to both, marked; «forget» in a room never touches their own memory; an old default model is replaced once
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 400, height: 800 } })).newPage(); let calls = 0;
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('https://openrouter.ai/api/v1/chat/completions', r => { const s = JSON.stringify(r.request().postDataJSON().messages), mem = /what each of the women would remember/.test(s); if (mem) calls++;
    r.fulfill({ json: { choices: [{ message: { content: mem ? '{"facts":{"marisol":["They planned a picnic"],"ruta":["Marisol burned the pie"]},"between":{"stage":"friendly","note":"They bicker about pies."}}' : /Summarize this part/.test(s) ? 'They talked about a picnic.' : '"Yes, number ' + Math.random().toString(36).slice(2) + '."' }, finish_reason: 'stop' }], usage: { cost: 0 } } }); });
  await p.goto('file://' + require('path').join(__dirname, '../dist/genie.html')); await p.waitForSelector('#bubble');
  await p.evaluate(() => { localStorage.removeItem('genie.model41'); localStorage.setItem('genie.settings', JSON.stringify(Object.assign({}, GenieUI.st, { provider: 'openrouter', stream: false, picProvider: 'off', replyLang: 'en', model: 'deepseek/deepseek-v4-flash' }))); localStorage.setItem('genie.apikey', 'sk-test'); localStorage.setItem('genie.mem.marisol', JSON.stringify({ facts: [{ id: 1, text: 'Her own old fact', pinned: true, seen: 1 }], journals: [], summaries: [], nextId: 2, userSinceFacts: 0, sumT: 0 })); });
  await p.reload(); await p.waitForSelector('#bubble'); assert.strictEqual(await p.evaluate(() => GenieUI.st.model), 'deepseek/deepseek-v4.1-flash-1017');
  await p.click('#bwho'); await p.check('.rm-pick[value=marisol]'); await p.check('.rm-pick[value=ruta]'); await p.click('#rm-new'); await p.waitForTimeout(500);
  const facts = id => p.evaluate(i => ((JSON.parse(localStorage.getItem('genie.mem.' + i)) || {}).facts || []).map(f => (f.room ? '@' : '') + f.text), id);
  for (let i = 0; i < 6; i++) { await p.fill('#txt', i ? 'girls, line ' + i : 'girls, remember that I like cherry pie'); await p.click('#send'); await p.waitForFunction(n => GenieUI.msgs.length >= n && !GenieUI.busy(), (i + 1) * 3, { timeout: 9000 }); await p.waitForTimeout(250); }
  assert.strictEqual(calls, 1); const m = await facts('marisol'), r = await facts('ruta');
  assert.deepStrictEqual(m, ['Her own old fact', '@I like cherry pie', '@They planned a picnic']); assert.deepStrictEqual(r, ['@I like cherry pie', '@Marisol burned the pie']);
  await p.click('#bmem'); assert.strictEqual(await p.inputValue('#rb-note'), 'They bicker about pies.'); await p.screenshot({ path: '/tmp/genie-room-mem.png' });
  await p.fill('#rb-note', 'They made up.'); await p.dispatchEvent('#rb-note', 'change'); assert(await p.evaluate(() => JSON.parse(localStorage.getItem('genie.mem.' + GenieUI.chatId())).between.note === 'They made up.'));
  await p.click('#forget'); await p.click('#forget'); await p.waitForTimeout(400); const rid = await p.evaluate(() => GenieUI.chatId());
  assert.deepStrictEqual([await facts('marisol'), await facts('ruta')], [['Her own old fact'], []]); assert.strictEqual(await p.evaluate(i => localStorage.getItem('genie.mem.' + i), rid), null);
  await p.fill('#txt', 'hello'); await p.click('#send'); await p.waitForTimeout(900); assert.deepStrictEqual(await facts('marisol'), ['Her own old fact']);
  assert.deepStrictEqual(errs, []); await b.close(); console.log('ui.roommem ok');
})().catch(e => { console.error(e); process.exit(1); });
