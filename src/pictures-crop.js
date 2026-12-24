/* Genie: the man's groin redrawn on a CROP, lifted to ~1024 px (docs/GROUP-18-LAB.md, 0.26.16). In the lab a crop of the groin lifted 4x gave visibly better skin and anatomy than a pass over the whole picture.
   Steps: 1) SAM 3.1 marks the man's groin zone on the picture (a feathered mask, one ComfyUI graph); 2) the box of that mask, made square and padded, is cut out and lifted to CROP.out;
   3) the male pass (Qwen edit + his LoRA, colours matched to the crop) redraws it; 4) the result is scaled back and pasted through the same feathered mask, so every pixel outside the zone stays as it was.
   ComfyUI's core nodes cannot paste a crop by a box, so steps 2 and 4 use a canvas (browser only). The pure parts (the graph, the boxes) are Node-testable. */
const GroinCrop = (function () {
  const _P = typeof Pictures !== 'undefined' ? Pictures : require('./pictures.js');
  const _C = typeof Core !== 'undefined' ? Core : require('./core.js');
  // out: the side of the lifted crop (a multiple of 16); pad: the crop is this many times the zone's longer side; least: the smallest crop (px of the picture); th: where the mask counts as «in the zone» (0-255); tiny: a zone smaller than this (px) is noise; up: the zone is stretched upwards by this share of its height (the root of a man's member sits at the women's mound level, above where his legs part, and SAM marks the lower part)
  const CROP = { out: 1024, pad: 1.8, least: 288, th: 128, tiny: 20, up: 0.25 };
  const can = () => typeof document !== 'undefined' && typeof Image !== 'undefined';

  // the man's groin zone as a feathered grey picture (node «save»): his spots (crotch, penis) inside his own mask minus the women, breasts and nipples out, grown and blurred as in the zone pass
  function zoneMaskWorkflow(o) {
    const Z = _P.ZONE, g = { img: { class_type: 'LoadImage', inputs: { image: o.image } }, ck: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: o.sam } } };
    const word = (k, text) => { g['t_' + k] = { class_type: 'CLIPTextEncode', inputs: { clip: ['ck', 1], text } }; };
    const see = (k, w, th) => { g['d_' + k] = { class_type: 'SAM3_Detect', inputs: { model: ['ck', 0], image: ['img', 0], conditioning: ['t_' + w, 0], threshold: th, refine_iterations: 0, individual_masks: false } }; };
    const mix = (id, op, a, b) => { g[id] = { class_type: 'MaskComposite', inputs: { destination: a, source: b, x: 0, y: 0, operation: op } }; return [id, 0]; };
    const grow = (id, m, n) => { g[id] = { class_type: 'GrowMask', inputs: { mask: m, expand: n, tapered_corners: true } }; return [id, 0]; };
    word('crotch', Z.ask.crotch); word('penis', Z.ask.penis); word('women', Z.ask.women); word('man', Z.ask.man); word('breast', Z.ask.breast); word('nipple', Z.ask.nipple);
    see('C0', 'crotch', Z.spot); see('P0', 'penis', Z.spot); see('W', 'women', Z.person); see('M', 'man', Z.person); see('B0', 'breast', Z.spot); see('N0', 'nipple', Z.spot);
    const bm = grow('bm', mix('bm_or', 'or', ['d_B0', 0], ['d_N0', 0]), Z.bmGrow);
    const zone = mix('z_M', 'multiply', mix('zo_M', 'or', ['d_C0', 0], ['d_P0', 0]), mix('pe_M', 'subtract', grow('pg_M', ['d_M', 0], Z.edge), ['d_W', 0]));
    g.mi_M = { class_type: 'MaskToImage', inputs: { mask: grow('zg_M', mix('zb_M', 'subtract', zone, bm), Z.grow) } };
    g.bl_M = { class_type: 'ImageBlur', inputs: { image: ['mi_M', 0], blur_radius: Z.blur, sigma: Z.sigma } };
    g.bl2_M = { class_type: 'ImageBlur', inputs: { image: ['bl_M', 0], blur_radius: Z.blur2, sigma: Z.sigma2 } };
    g.save = { class_type: 'SaveImage', inputs: { images: ['bl2_M', 0], filename_prefix: 'genie' } };
    return g;
  }
  // the box { x, y, w, h } of the pixels above th in an RGBA array of a w×h picture (red channel), or null when there are none
  function maskBox(px, w, h, th) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4] > th) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  // a square around a box, padded, never smaller than CROP.least, kept inside the W×H picture: { x, y, s }
  function square(b, W, H) {
    const s = Math.min(Math.min(W, H), Math.max(CROP.least, Math.round(Math.max(b.w, b.h) * CROP.pad))), cl = (v, lo, hi) => Math.round(Math.max(lo, Math.min(hi, v)));
    return { x: cl(b.x + b.w / 2 - s / 2, 0, W - s), y: cl(b.y + b.h / 2 - s / 2, 0, H - s), s };
  }
  // 0.26.17 (owner's eye): the mask and its copy shifted up by k px, united (the red channel of an RGBA array of a w×h picture → a 0-255 array); k = 0 leaves it as it is
  function stretchUp(px, w, h, k) {
    const out = new Uint8Array(w * h); k = Math.max(0, Math.round(k));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = px[(y * w + x) * 4], u = y + k < h ? px[((y + k) * w + x) * 4] : 0; out[y * w + x] = v > u ? v : u; }
    return out;
  }
  const image = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('The picture could not be read.')); i.src = src; });
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; return [c, g]; };

  // src: the picture (data URL, PNG); o: { sam, male (LoRA name), color, seed, onQueued } → { src } with the man's groin redrawn, or null (no zone found: the caller leaves the picture as it is)
  async function manPass(url, d, src, o) {
    const base = _P.cbase(url), post = async graph => {
      const r = await fetch(base + '/prompt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: await _P.comfyComplete(url, graph), client_id: 'genie' }) });
      if (!r.ok) throw await _C.readError(r, 'ComfyUI');
      const id = (await r.json()).prompt_id; if (o.onQueued) o.onQueued(id);
      return _P.comfyResult(url, id, o.seed);
    };
    const si = await image(src), W = si.width, H = si.height, m = await post(zoneMaskWorkflow({ image: await _P.comfyUpload(base, src), sam: o.sam }));
    const [, mg] = canvas(W, H); mg.drawImage(await image(m.src), 0, 0, W, H); const mpx = mg.getImageData(0, 0, W, H).data;
    const bb0 = maskBox(mpx, W, H, CROP.th); if (!bb0 || Math.max(bb0.w, bb0.h) < CROP.tiny) return null;
    const k = Math.round(bb0.h * CROP.up), up1 = stretchUp(mpx, W, H, k), bb = { x: bb0.x, y: Math.max(0, bb0.y - k), w: bb0.w, h: bb0.h + Math.min(k, bb0.y) };
    const q = square(bb, W, H), [cc, cg] = canvas(CROP.out, CROP.out); cg.drawImage(si, q.x, q.y, q.s, q.s, 0, 0, CROP.out, CROP.out);
    const fresh = await post(_P.zoneWorkflow(d, { image: await _P.comfyUpload(base, cc.toDataURL('image/png')), w: CROP.out, h: CROP.out, seed: o.seed, male: o.male, color: o.color, crop: true }));
    // 0.26.16 fix (owner's eye): the first mask comes from the OLD drawing, and the new member may reach beyond it, so a good redraw was cut by the paste (a glans on top, the shaft missing). The zone is also found on the NEW crop (same SAM graph) and the two are united
    const m2 = await post(zoneMaskWorkflow({ image: await _P.comfyUpload(base, fresh.src), sam: o.sam })), [, m2g] = canvas(q.s, q.s); m2g.drawImage(await image(m2.src), 0, 0, q.s, q.s); const up2 = stretchUp(m2g.getImageData(0, 0, q.s, q.s).data, q.s, q.s, k);
    const [, ng] = canvas(q.s, q.s); ng.drawImage(await image(fresh.src), 0, 0, q.s, q.s);
    const [oc, og] = canvas(W, H); og.drawImage(si, 0, 0, W, H);
    const old = og.getImageData(q.x, q.y, q.s, q.s), neu = ng.getImageData(0, 0, q.s, q.s), a = old.data, b = neu.data;
    for (let y = 0; y < q.s; y++) for (let x = 0; x < q.s; x++) {
      const i = (y * q.s + x) * 4, t = Math.max(up1[(q.y + y) * W + q.x + x], up2[y * q.s + x]) / 255; if (!t) continue;
      for (let c = 0; c < 3; c++) a[i + c] = a[i + c] * (1 - t) + b[i + c] * t;
    }
    og.putImageData(old, q.x, q.y); return { src: oc.toDataURL('image/png') };
  }
  return { CROP, can, zoneMaskWorkflow, maskBox, square, stretchUp, manPass };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = GroinCrop;
