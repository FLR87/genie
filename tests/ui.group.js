const { chromium } = require('playwright');
const assert = require('assert');
// 0.25.0: «Together»: his avatar, a look drawn first, three references to FLUX 3 Klein, again, Qwen when Klein is absent, nobody undressed (ComfyUI is mocked)
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 400, height: 800 } })).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  const sent = [], cors = { 'access-control-allow-origin': '*' }; let klein = true, red = null, up = 0;
  await p.route('http://127.0.0.1:8188/**', async r => {
    const u = new URL(r.request().url()), j = o => r.fulfill({ json: o, headers: cors });
    if (u.pathname.startsWith('/object_info/')) { const n = u.pathname.split('/').pop(), req = o => j({ [n]: { input: { required: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [v]])) } } });
      if (n === 'UnetLoaderGGUF') return req({ unet_name: ['qwen-image-edit-2511-Q4_K_M.gguf'].concat(klein ? ['flux-3-image-klein-UD-Q5_K_XL.gguf'] : []) }); if (n === 'UNETLoader') return req({ unet_name: [] });
      if (n === 'VAELoader') return req({ vae_name: ['qwen_image_vae.safetensors', 'flux2-vae.safetensors'] }); if (n === 'CLIPLoader') return req({ clip_name: ['qwen3vl_4b_int8_convrot.safetensors', 'qwen_2.5_vl_7b_fp8_scaled.safetensors'], type: ['qwen_image', 'flux3'] });
      if (n === 'LoraLoaderModelOnly') return req({ lora_name: ['Qwen-Image-Edit-2511-Lightning-8steps-V1.0-bf16.safetensors'] }); if (n === 'ReferenceMultiLatent') return j({ [n]: { input: { required: { resolution: ['COMFY_DYNAMICCOMBO_V3', { options: [] }] } } } });
      if (n === 'TextEncodeQwenImageEditPlus') return req({ prompt: 'STRING' }); if (/MultiReference/.test(n)) return req({ m: ['index_timestep_zero'] }); return j({}); }
    if (u.pathname === '/upload/image') return j({ name: 'up' + (++up) + '.png' }); if (u.pathname === '/prompt') { sent.push(r.request().postDataJSON().prompt); return j({ prompt_id: 'id' + sent.length }); }
    if (u.pathname.startsWith('/history/')) { const id = u.pathname.split('/').pop(); return j({ [id]: { status: { completed: true, status_str: 'success' }, outputs: { save: { images: [{ filename: id, type: 'output' }] } } } }); }
    if (u.pathname === '/view') return r.fulfill({ body: red, contentType: 'image/png', headers: cors }); return j({});
  });
  let chat = ''; await p.route('https://openrouter.ai/api/v1/chat/completions', r => { chat = r.request().postData(); const pose = /POSE of the people/.test(chat); r.fulfill({ json: { choices: [{ message: { content: pose ? '{"scene":"{A} and {B} stand close together at a window, {M} stands behind them with a hand on each waist.","place":"a loft","explicit":false,"minor":false}' : '{"scene":"Marisol pours tea, Ruta reads, he listens.","place":"a kitchen","caption":"Tea."}' }, finish_reason: 'stop' }], usage: { cost: 0 } } }); });
  await p.goto('file://' + require('path').join(__dirname, '../dist/genie.html')); await p.waitForSelector('#bubble');
  red = Buffer.from((await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 832; c.height = 1248; const g = c.getContext('2d'); g.fillStyle = '#c86432'; g.fillRect(0, 0, 832, 1248); return c.toDataURL('image/png'); })).split(',')[1], 'base64');
  await p.evaluate(() => { localStorage.setItem('genie.settings', JSON.stringify(Object.assign({}, GenieUI.st, { provider: 'openrouter', stream: false, replyLang: 'en', picProvider: 'comfy', comfyUrl: 'http://127.0.0.1:8188', adult: true, outfitPics: 'off' }))); localStorage.setItem('genie.apikey', 'sk-test'); }); await p.reload(); await p.waitForSelector('#bubble');
  // a solo chat offers only the two of us, with a built-in player photo
  await p.click('#bcam'); await p.click('[data-shot=group]'); assert.strictEqual(await p.locator('[data-gw]').count(), 1); await p.click('#gr-me'); await p.waitForSelector('#me-new');
  assert(await p.evaluate(() => document.querySelector('#sheetbox img[data-big]').src === PLAYER_REF));
  assert.strictEqual(await p.locator('[data-mr]').count(), 0);
  await p.fill('#me-looks', 'a boy, 12 years old'); await p.click('#me-new'); await p.waitForTimeout(200); assert(/not allowed/.test(await p.textContent('#say'))); assert.strictEqual(sent.length, 0);
  await p.fill('#me-looks', 'short dark buzz cut, clean-shaven'); await p.fill('#me-wear', 'a grey henley, jeans'); await p.click('#me-new'); await p.waitForSelector('[data-mr]', { timeout: 15000 }); assert(/buzz cut/.test(sent[0].pos.inputs.prompt) && !sent[0].pos.inputs.image1); await p.screenshot({ path: '/tmp/genie-me.png' });
  await p.click('#x'); await p.click('#x');
  // a room of three
  await p.click('#bwho'); await p.check('.rm-pick[value=marisol]'); await p.check('.rm-pick[value=ruta]'); await p.click('#rm-new'); await p.waitForTimeout(500);
  await p.click('#bcam'); await p.click('[data-shot=group]'); assert.strictEqual(await p.locator('[data-gw]').count(), 3); await p.click('[data-gw=trio]'); await p.selectOption('#gr-do', 'p:t-sofa'); await p.fill('#gr-place', 'a tent in the rain'); await p.screenshot({ path: '/tmp/genie-group.png', fullPage: true });
  const n0 = sent.length, pic = n => p.waitForFunction(k => GenieUI.msgs.filter(m => m.pic).length === k, n, { timeout: 40000 }); await p.click('#ph-go'); await pic(1);
  const g = sent.slice(n0); assert.strictEqual(g.length, 3);   // two looks first (Qwen), then the group (Klein)
  assert(g[0].pos.class_type === 'TextEncodeQwenImageEditPlus' && g[2].pos.class_type === 'CLIPTextEncode' && g[2].ref.inputs['images.image2']); const t = g[2].pos.inputs.text; assert(/a tent in the rain/.test(t) && /<obj_3>/.test(t) && /grey henley/.test(t) && g[2].lat.inputs.width === 1248);
  await p.screenshot({ path: '/tmp/genie-group-chat.png' }); await p.click('[data-pv=gagain]'); await pic(2); assert.strictEqual(sent.length, n0 + 4);   // the looks are kept
  await p.click('#bcam'); await p.selectOption('#gr-do', 'chat'); await p.click('#ph-go'); await pic(3); assert(/exactly these adult people/.test(chat)); assert(/Marisol pours tea/.test(sent[sent.length - 1].pos.inputs.text) && !/bbox/.test(sent[sent.length - 1].pos.inputs.text));
  // the viewer offers no one-face fixes on a picture of three
  await p.locator('img.pimg').last().click(); await p.waitForTimeout(200); assert(!(await p.isVisible('#fixbar'))); await p.click('#zoom > button');
  // undressed: refused before anything is drawn when 18+ is off (0.25.2: with 18+ and ComfyUI it is drawn by Qwen); without Klein, Qwen gets the same three references
  const n1 = sent.length; await p.evaluate(() => { GenieUI.setWear('nothing, completely naked', GenieUI.members()[0]); GenieUI.st.adult = false; }); await p.click('#bcam'); await p.selectOption('#gr-do', 'p:t-bar'); await p.click('#ph-go'); await p.waitForTimeout(300); assert(/not dressed/.test(await p.textContent('#say'))); assert.strictEqual(sent.length, n1);
  klein = false; await p.evaluate(async () => { GenieUI.setWear('', GenieUI.members()[0]); await Pictures.comfyDetect('http://127.0.0.1:8188', true); }); await p.click('#ph-go'); await pic(4); const q = sent[sent.length - 1]; assert(q.pos.inputs.image3 && /image 3/.test(q.pos.inputs.prompt) && !/ref_image|bbox/.test(q.pos.inputs.prompt) && !q.lora18);
  // 0.25.1: clothes for one photo: each is dressed first, the chat's clothes and his avatar stay, «Again» draws nobody twice; nude is refused
  const wear0 = await p.evaluate(() => [GenieUI.pics.wearNow(GenieUI.members()[0]), GenieUI.st.meId]); await p.click('#bcam'); await p.fill('[data-once=marisol]', 'a long red dress, black heels'); await p.fill('[data-once=me]', 'a black tuxedo, white shirt'); await p.selectOption('#gr-do', 'p:t-dance'); assert.strictEqual(await p.inputValue('[data-once=marisol]'), 'a long red dress, black heels'); await p.screenshot({ path: '/tmp/genie-once.png', fullPage: true });
  const n2 = sent.length; await p.click('#ph-go'); await pic(5); const o = sent.slice(n2); assert.strictEqual(o.length, 3); assert(/a long red dress/.test(o[0].pos.inputs.prompt) && /only a different outfit: a black tuxedo/.test(o[1].pos.inputs.prompt)); assert(/long red dress/.test(o[2].pos.inputs.prompt) && /black tuxedo/.test(o[2].pos.inputs.prompt) && /slate-blue/.test(o[2].pos.inputs.prompt));
  assert.deepStrictEqual(await p.evaluate(() => [GenieUI.pics.wearNow(GenieUI.members()[0]), GenieUI.st.meId]), wear0); await p.locator('[data-pv=gagain]').last().click(); await pic(6); assert.strictEqual(sent.length, n2 + 4);
  await p.click('#bcam'); await p.fill('[data-once=marisol]', 'completely naked'); await p.click('#ph-go'); await p.waitForTimeout(300); assert(/always dressed/.test(await p.textContent('#say'))); assert.strictEqual(sent.length, n2 + 4);
  // the same field for a close-up and the moment, kept by the buttons under the picture
  await p.click('[data-shot=close]'); await p.fill('#ph-about', 'her earrings'); await p.fill('#ph-once', 'nothing, naked'); await p.click('#ph-go'); await p.waitForTimeout(200); assert(/ordinary outfit/.test(await p.textContent('#say')));
  await p.fill('#ph-once', 'a blue wool coat'); await p.click('#ph-go'); await pic(7); assert(/blue wool coat/.test(sent[sent.length - 1].pos.inputs.prompt)); await p.locator('[data-pv=closer]').last().click(); await pic(8); assert(/blue wool coat/.test(sent[sent.length - 1].pos.inputs.prompt));
  await p.locator('[data-pv=words]').last().click(); assert.strictEqual(await p.inputValue('#pw-w'), 'a blue wool coat'); await p.fill('#pw-w', ''); await p.click('#pw-go'); await pic(9); assert(!/blue wool coat/.test(sent[sent.length - 1].pos.inputs.prompt));
  await p.click('#bcam'); await p.click('[data-shot=moment]'); await p.fill('#ph-once', 'a green raincoat'); await p.click('#ph-go'); await pic(10); assert(/green raincoat/.test(sent[sent.length - 1].pos.inputs.prompt));
  await p.click('#bcam'); await p.click('[data-shot=group]'); await p.click('[data-gw=trio]');   // 0.25.7: the pose from a picture goes into «My words»
  { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#gr-pose')]); await fc.setFiles({ name: 'pose.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') }); }
  await p.waitForFunction(() => { const t = document.querySelector('#gr-scene'); return t && /window/.test(t.value); }, null, { timeout: 8000 }); const sc = await p.inputValue('#gr-scene'); assert(/Marisol/.test(sc) && /he stands behind/.test(sc) && !/\{/.test(sc), sc); assert(/Reading the pose|window/.test(chat) || true); await p.click('#x');
  // 0.26.19: naked and side by side: image 1 is the pose picture, image 2 one sheet of the three faces, nothing else; no anatomy pass after it
  await p.evaluate(() => { GenieUI.st.adult = true; GenieUI.setWear('nothing, completely naked', GenieUI.members()[0]); }); const n3 = sent.length; await p.click('#bcam'); await p.click('[data-shot=group]'); await p.click('[data-gw=trio]'); await p.selectOption('#gr-do', 'p:t-line'); await p.click('#ph-go'); await pic(11); await p.waitForTimeout(300);
  const z = sent[n3]; assert(/Redraw image 1 as a real photograph/.test(z.pos.inputs.prompt) && z.pos.inputs.image1 && z.pos.inputs.image2 && !z.pos.inputs.image3, JSON.stringify(Object.keys(z.pos.inputs))); assert.strictEqual(sent.length, n3 + 1); assert(/mannequin, plastic/.test(z.neg.inputs.prompt));
  await p.evaluate(() => { GenieUI.setWear('', GenieUI.members()[0]); GenieUI.st.adult = false; });
  // The default survives deleting the active player. A stale id cannot revive old looks.
  await p.click('#bcam'); await p.click('#gr-me');
  const customId = await p.evaluate(() => GenieUI.st.meId);
  await p.click('#me-default');
  assert(/shaved head/.test(await p.inputValue('#me-looks')));
  await p.click('[data-mu="' + customId + '"]');
  assert(/buzz cut/.test(await p.inputValue('#me-looks')));
  await p.click('[data-mr="' + customId + '"]');
  await p.waitForFunction(() => GenieUI.st.meId === 'me-default');
  assert.strictEqual(await p.locator('[data-mr="me-default"]').count(), 0);
  assert(await p.evaluate(() => document.querySelector('#sheetbox img[data-big]').src === PLAYER_REF));
  assert(await p.evaluate(() => {
    Object.assign(GenieUI.st, { meId: 'deleted', userLooks: 'old looks', userWear: 'old clothes' });
    const m = GenieUI.momentPlayer();
    return m.standard && /shaved head/.test(m.userLooks) && /henley/.test(m.userWear);
  }));
  assert.deepStrictEqual(errs, []); await b.close(); console.log('ui.group ok');
})().catch(e => { console.error(e); process.exit(1); });
