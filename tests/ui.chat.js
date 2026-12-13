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
