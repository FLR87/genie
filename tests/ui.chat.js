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
