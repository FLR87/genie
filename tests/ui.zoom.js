const { chromium } = require('playwright');
const assert = require('assert');
// the picture viewer: click / wheel / drag on a PC, tap and two fingers on a phone; it opens from the wardrobe too
(async () => {
  const b = await chromium.launch();
  for (const phone of [false, true]) {
    const cx = await b.newContext(phone ? { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } }), p = await cx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('file://' + require('path').join(__dirname, '../dist/genie.html')); await p.waitForSelector('#bubble');
    const on = () => p.evaluate(() => document.getElementById('zoom').classList.contains('on')), size = () => p.evaluate(() => Math.round(document.querySelector('#zoom img').getBoundingClientRect().width)), left = () => p.evaluate(() => Math.round(document.querySelector('#zoom img').getBoundingClientRect().left));
    const open = async () => { await p.evaluate(() => document.querySelector('#sheetbox img[data-big]').click()); await p.waitForTimeout(200); assert(await on()); };
    await p.evaluate(() => { document.getElementById('sheetbox').insertAdjacentHTML('beforeend', '<img data-big alt="">'); document.querySelector('#sheetbox img[data-big]').src = AVATARS.mia.ref; });
    await open(); const w = await size(), vw = phone ? 400 : 1280; assert(w > 100 && w <= vw);
    if (!phone) {
      await p.mouse.click(700, 300); const w2 = await size(); assert(Math.abs(w2 - w * 2.5) < 4, w + ' ' + w2); await p.screenshot({ path: '/tmp/genie-zoom-pc.png' });
      const l = await left(); await p.mouse.move(640, 400); await p.mouse.down(); await p.mouse.move(600, 380, { steps: 5 }); await p.mouse.up(); assert(await on()); assert.strictEqual(await size(), w2); assert((await left()) <= l);
      await p.mouse.click(700, 300); assert.strictEqual(await size(), w);
      await p.mouse.wheel(0, -400); await p.waitForTimeout(150); assert((await size()) > w * 1.5); await p.mouse.wheel(0, 4000); await p.waitForTimeout(150); assert.strictEqual(await size(), w);
      await p.keyboard.press('Escape'); assert(!(await on())); await open(); await p.mouse.click(30, 400); assert(!(await on()));
    } else {
      await p.touchscreen.tap(200, 400); assert((await size()) > w * 2); await p.touchscreen.tap(200, 400); assert.strictEqual(await size(), w);
      const cdp = await cx.newCDPSession(p), T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
      await T('touchStart', [[180, 400], [220, 400]]); for (let i = 1; i <= 6; i++) await T('touchMove', [[180 - i * 10, 400], [220 + i * 10, 400]]); await T('touchEnd', []); await p.waitForTimeout(200);
      assert(await on()); assert((await size()) > w * 2, 'pinch ' + await size()); assert.strictEqual(await p.evaluate(() => visualViewport.scale), 1); await p.screenshot({ path: '/tmp/genie-zoom-phone.png' });
    }
    if (await on() === false) await open(); await p.click('#zoom button'); assert(!(await on()));
    assert.deepStrictEqual(errs, []); await cx.close();
  }
  await b.close(); console.log('ui.zoom ok');
})().catch(e => { console.error(e); process.exit(1); });
