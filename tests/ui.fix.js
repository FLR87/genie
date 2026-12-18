const { chromium } = require('playwright');
const assert = require('assert'), fs = require('fs');
// fixing a spot of a picture: pick it, redraw it through ComfyUI (mocked), undo. FIX_SRC / FIX_OUT (comma list: hand, face, other): real pictures instead of the plain ones, to look at the seam
(async () => {
  const b = await chromium.launch(), cx = await b.newContext({ viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true }), p = await cx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  const sent = []; let uploads = 0, red = null; const outs = (process.env.FIX_OUT || '').split(',').filter(Boolean), cors = { 'access-control-allow-origin': '*' };
  await p.route('http://127.0.0.1:8188/**', async r => {
    const u = new URL(r.request().url()), j = o => r.fulfill({ json: o, headers: cors }), list = x => [[x]];
    if (u.pathname.startsWith('/object_info/')) {
      const n = u.pathname.split('/').pop(), one = (k, v) => j({ [n]: { input: { required: { [k]: [v] } } } });
      if (n === 'UnetLoaderGGUF') return one('unet_name', ['qwen-image-edit-2511-Q4_K_M.gguf']); if (n === 'VAELoader') return one('vae_name', ['qwen_image_vae.safetensors']);
      if (n === 'CLIPLoader') return one('clip_name', ['qwen_2.5_vl_7b_fp8_scaled.safetensors']); if (n === 'LoraLoaderModelOnly') return one('lora_name', ['Qwen-Image-Edit-2511-Lightning-8steps-V1.0-bf16.safetensors', 'some_nsfw.safetensors']);
      if (n === 'TextEncodeQwenImageEditPlus') return one('prompt', 'STRING');
      if (/MultiReference/.test(n)) return one('reference_latents_method', ['offset', 'index_timestep_zero']); return j({});
    }
    if (u.pathname === '/upload/image') return j({ name: 'up' + (++uploads) + '.png' });
    if (u.pathname === '/prompt') { sent.push(r.request().postDataJSON().prompt); return j({ prompt_id: 'id' + sent.length }); }
    if (u.pathname.startsWith('/history/')) { const id = u.pathname.split('/').pop(); return j({ [id]: { status: { completed: true, status_str: 'success' }, outputs: { save: { images: [{ filename: id, type: 'output' }] } } } }); }
    if (u.pathname === '/view') return r.fulfill({ body: outs.length ? fs.readFileSync(outs[sent.length - 1]) : red, contentType: 'image/png', headers: cors });
    return j({});
  });
  await p.goto('file://' + require('path').join(__dirname, '../dist/genie.html')); await p.waitForSelector('#bubble');
  const plain = (w, h, col) => p.evaluate(([w, h, col]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, w, h); return c.toDataURL('image/png'); }, [w, h, col]);
  red = Buffer.from((await plain(1024, 1024, '#c86432')).split(',')[1], 'base64');
  const src = process.env.FIX_SRC ? 'data:image/png;base64,' + fs.readFileSync(process.env.FIX_SRC).toString('base64') : await plain(832, 1248, '#be5a28');
  const add = (id, o) => p.evaluate(([id, src, o]) => { const c = GenieUI.card(); return GenieUI.pics.add(Object.assign({ id, card: c.id, kind: 'selfie', src, thumb: src, prompt: 'x', wear: 'a grey dress', t: Date.now() }, o)); }, [id, src, o]);
  await p.evaluate(() => { GenieUI.st.picProvider = 'comfy'; GenieUI.st.comfyUrl = 'http://127.0.0.1:8188'; GenieUI.st.adult = false; }); await add('pt', {}); await add('pn', { nude: true });
  const open = id => p.evaluate(id => GenieUI.zoom(GenieUI.pics.get(id).src, id), id), get = k => p.evaluate(k => GenieUI.pics.get('pt')[k], k), bar = () => p.textContent('#fixbar');
  // where a point of the picture (0..1) is on the screen
  const tap = async (x, y) => { const r = await p.evaluate(() => { const r = document.querySelector('#zoom img').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }); await p.touchscreen.tap(r[0] + x * r[2], r[1] + y * r[3]); };
  const fix = async (x, y, part, words) => {
    await p.click('[data-fx=on]'); await tap(x, y); assert(await p.isVisible('#fixring')); await p.click(`[data-part=${part}]`); if (words) await p.fill('#fx-w', words);
    await p.screenshot({ path: `/tmp/genie-fix-${part}.png` }); await p.click('[data-fx=go]'); assert(/Redrawing|queue/.test(await bar())); await p.waitForFunction(() => /Done|not|ComfyUI/.test(document.getElementById('fixbar').textContent), null, { timeout: 20000 });
  };
  await open('pt'); await p.waitForTimeout(200); assert(/Fix a spot/.test(await bar()));
  await fix(0.6, 0.405, 'hand'); assert(/Done/.test(await bar()), await bar());
  const g = sent[0]; assert.strictEqual(g.ks.inputs.denoise, 0.5); assert.strictEqual(g.lat.class_type, 'VAEEncode'); assert(!g.pos.inputs.image1 && !g.lora18 && !g.posm); assert.strictEqual(uploads, 1);
  const size = await p.evaluate(async () => { const i = new Image(); i.src = GenieUI.pics.get('pt').src; await i.decode(); return [i.width, i.height]; }); assert.deepStrictEqual(size, [1664, 2496]); assert.strictEqual(await get('prev'), src);
  await fix(0.51, 0.132, 'face'); assert(sent[1].pos.inputs.image1 && uploads === 3); assert(/as in the reference image/.test(sent[1].pos.inputs.prompt));
  if (outs.length !== 2) { await fix(0.27, 0.957, 'other', 'a white sneaker'); assert(/A white sneaker\./.test(sent[2].pos.inputs.prompt)); }
  const now = await get('src'); fs.writeFileSync('/tmp/genie-fixed.jpg', Buffer.from(now.split(',')[1], 'base64'));
  await p.click('[data-fx=undo]'); await p.waitForTimeout(400); assert.strictEqual(await get('prev'), now); await p.click('[data-fx=undo]'); await p.waitForTimeout(400); assert.strictEqual(await get('src'), now);
  // a tap past the picture while picking does not close the viewer; a stopped text and a nude picture without 18+ never reach ComfyUI
  const n = sent.length; await p.click('[data-fx=on]'); await tap(0.5, 0.5); await p.click('[data-part=other]'); await p.fill('#fx-w', 'a naked body'); await p.click('[data-fx=go]'); await p.waitForTimeout(300); assert(/18\+/.test(await bar()), await bar());
  await p.click('#zoom > button'); assert(!(await p.evaluate(() => document.getElementById('zoom').classList.contains('on')))); await open('pn'); await p.click('[data-fx=on]'); await tap(0.5, 0.5); await p.click('[data-part=hand]'); await p.click('[data-fx=go]'); await p.waitForTimeout(300); assert(/18\+/.test(await bar())); assert.strictEqual(sent.length, n);
  await p.evaluate(() => { GenieUI.zoom(AVATARS.mia.ref); }); assert(!(await p.isVisible('#fixbar')));   // a built-in picture is not stored: nothing to fix
  assert.deepStrictEqual(errs, []); await b.close(); console.log('ui.fix ok');
})().catch(e => { console.error(e); process.exit(1); });
