/* Genie pictures: prompts for her face variants and outfits, and the picture providers.
   Providers ported as is from SpaceDream src/companion.js (OpenRouter /images, KoboldCpp, ComfyUI); prompts rewritten without the game. No DOM. */
const Pictures = (function () {
  const _C = typeof Core !== 'undefined' ? Core : require('./core.js');
  const { readError, fixUrl, OPENROUTER, checkText, MINOR_EN, MINOR_CYR, LIMITS } = _C;

  // ---------- prompts ----------
  const PIC = { model: 'bytedance-seed/seedream-5-0-flash', resolution: '1K', aspect: '2:3', variants: 4, colors: { black: 'black', white: 'white', red: 'red', blue: 'light-blue' } };
  // 0.16.1: the ONE place for her default poses. Say where the hands ARE, never what they must not do: the fast models run at cfg 1, read no negative prompt and draw what is named.
  // POSE_V goes up when these change: pictures drawn with an older one are offered for a redraw in the wardrobe.
  const POSE_V = 2;
  const ARMS = [
    'both arms hang loosely down at her sides, a clear gap between each arm and her body, each hand beside its own outer thigh',
    'one hand rests on her hip with the elbow out to the side, the other arm hangs loosely at her side, its hand beside her outer thigh',
    'one hand is raised to her hair beside her ear with the elbow out to the side, the other arm hangs loosely at her side, its hand beside her outer thigh',
  ];
  const stance = i => `she stands relaxed and open, facing the camera; ${ARMS[i] || ARMS[0]}; the front of her body and her whole outfit in full view; legs uncrossed, feet a little apart, both feet on the floor, her weight slightly on one leg`;
  // one look always gets the same pose; different looks differ
  const poseOf = t => { let h = 7; for (const ch of String(t || '').toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return stance(h % ARMS.length); };
  const PIC_POSE = 'Pose: ' + stance(0) + '; a calm slight smile, looking at the camera. ';   // her face: the plain stance, it is the base of every later picture
  const PIC_CAM = 'Full-length studio portrait taken from about five metres away with a telephoto lens, the camera level with her eyes, straight-on; her whole body in natural proportions, legs long. ';
  const PIC_FACE = 'Fresh, natural, well-rested face. ';
  const ageLook = age => { const d = Math.floor(age / 10) * 10, r = age - d, dec = ['', '', 'twenties', 'thirties', 'forties', 'fifties', 'sixties', 'seventies'][Math.min(7, d / 10)] || 'later years';
    return age < 20 ? 'she looks exactly her age, about twenty' : `she looks exactly her age, in her ${r <= 3 ? 'early' : r <= 6 ? 'mid' : 'late'} ${dec}`; };
  // the card may add what she wears «at home …»: another outfit, and about her hands; it is not for a picture
  // 0.25.10: a piece taken off can leave a dangling «under» («a silk slip, thong under»): the model then draws something over it, so such a tail goes
  const dressText = t => String(t || '').replace(/\s+/g, ' ').replace(/[;,]\s*at home\b[^.;]*/i, '').replace(/[\s,;]+(?:worn\s+)?(?:under|underneath|beneath|over|on top of|on top|with|and|під|поверх|і|та|з)\s*[.]?$/iu, '').trim();
  // only the listed pieces are worn: a garment of the reference or of the last look that is not listed is gone (Qwen keeps what it is not told to remove)
  const ONLY = ' Nothing else is worn: no robe, jacket, coat, cardigan, shirt or any other garment that is not listed, even if the reference picture shows one.';
  const isMinor = t => MINOR_EN.test(t) || MINOR_CYR.test(t);
  // 0.22.0: skin in words. No «freckles»: the fast model covers her in them. 0.23.0: no «pores», «real skin», «unretouched» either: close up they became wrinkles and hairy arms
  const skin = age => 'raw photo, ' + (Number(age) >= 40 ? 'natural skin that fits her age, with a fine texture' : 'smooth soft young skin with a natural fine texture');
  const SHEER = /\b(sheer|see-?through|transparent|translucent|mesh|fishnet|crotchless|cupless|open-?cup|pasties|naked|nude|topless)\b|прозор|напівпрозор|полупрозрач|прозрач|сітчаст|сетчат|гола|голий|гол[аи]я/iu;
  // 0.21.1: what is not human in her looks (cat ears, a tail, horns, wings). A picture made from the reference keeps «face, hair, skin» and drops the rest as an ornament, so it is named as a part of her body.
  // 0.21.3: without «exactly as in the reference», and after the clothes: that wording made the model keep the reference's clothes too
  const TRAIT = /\b(?:cat|fox|wolf|dog|rabbit|bunny|elf|elven|pointed|animal|furry)(?:['’]s)?[- ]ears?\b|(?<!(?:pony|pig)[- ]?)\btail\b|\b(?:horns|antlers|wings)\b/i;
  function traitLine(c) {
    const t = (String((c && c.looks) || '').replace(/\s+/g, ' ').match(/[^.!?]+[.!?]?/g) || []).filter(x => TRAIT.test(x)).map(x => x.trim()).join(' ').slice(0, 300); if (!t) return '';
    return ` She is not quite human, these are parts of her own body: ${t.replace(/[.!?]?$/, '.')}` +
      (/\bears?\b/i.test(t) && !/elf|elven|pointed/i.test(t) ? ' These are her only ears: they stand upright on top of her head, clearly visible, and her hair covers both sides of her head.' : '') + (/\btail\b/i.test(t) ? ' Her tail comes from behind her hips and is visible beside her.' : '');
  }
  // her face variants: from her looks text, in a plain bikini (the base of every later picture); words are neutral on purpose
  function faceDraft(c, color) {
    const looks = String((c && c.looks) || '').replace(/\s+/g, ' ').trim(), age = Math.max(18, Math.floor(Number(c && c.age) || 18));
    if (!looks) return { ok: false, why: 'Describe her looks first (the character editor).' };
    if (isMinor(looks)) return { ok: false, why: 'Her looks must describe an adult.' };
    if (!checkText(looks).ok) return { ok: false, why: 'Her looks contain content that is not allowed.' };
    const col = PIC.colors[color] || PIC.colors.black;
    return { ok: true, prompt: `Full-body photo of an adult woman, ${age} years old; ${ageLook(age)}. ${PIC_FACE}Looks: ${looks.slice(0, LIMITS.looks)} She wears a simple ${col} bikini. ` + PIC_POSE + PIC_CAM +
      'Head to feet in frame, sharp detailed face with clear natural eyes, realistic ' + skin(age) + ', soft even light, plain dark navy background.' };
  }
  // what her clothes text says about nudity: the state decides, not a switch ('naked' | 'topless' | 'bottomless' | '')
  function nudity(t) {
    t = String(t || '');
    if (/\b(naked|nude|nothing on|no clothes|completely undressed|fully undressed|in the nude|bare[- ]skinned)\b|wearing nothing(?!\s+(but|except))|nothing at all|гола|голий|гол[аи]я|без одягу|без одежды/iu.test(t) && !/\b(not|isn't|without)\s+(naked|nude)\b/i.test(t)) return /\b(topless)\b/i.test(t) && !/\b(naked|nude|nothing)\b/i.test(t) ? 'topless' : 'naked';
    if (/\btopless\b|без верху|без ліфа|без лифа/iu.test(t)) return 'topless';
    if (/\bbottomless\b|без низу|без трусиків/iu.test(t)) return 'bottomless';
    return '';
  }
  // ---------- what she wears, kept as a list of pieces so nothing is lost: [off: x] / [on: x] change one piece, [wear: …] a whole outfit ----------
  // classes of garments, English + Ukrainian + Russian stems (a prefix match: «светр» also finds «светрі»). flags: t covers the top, b the bottom, o other
  const CLS = [
    ['shoes', 'shoe|boot|sneaker|heels?|sandal|flats|loafer|slipper|взутт|чобот|чобіт|черевик|кросівк|туфл|ботин|сапог|кеди|босоніжк|тапочк|обув|кроссовк', 'o'],
    ['tights', 'tights|pantyhose|колгот', 'b'],   // 0.24.1: they cover her hips: a shirt and tights are not «bottomless»
    ['socks', 'sock|stocking|шкарпет|носк|панчох|чулк', 'o'],
    ['barefoot', 'barefoot|bare feet|босоніж|босиком|без взутт|босой|босая', 'o'],
    ['access', 'scarf|necklace|earring|bracelet|hat\\b|cap\\b|belt|glove|glasses|watch|ring\\b|choker|pendant|шарф|намист|сережк|браслет|капелюх|шапк|пояс|рукавич|окуляр|годинник|кулон|серьг|ожерель|кольц|очки|часы', 'o'],
    ['vest', 'waistcoat|vest\\b|жилет', 't'], ['shirt', 'shirt|blouse|t-?shirt|tee\\b|tank|camisole|top\\b|сорочк|рубашк|блуз|майк|футболк|топ\\b', 't'],
    ['sweater', 'sweater|jumper|cardigan|pullover|hoodie|sweatshirt|knit|светр|свитер|кардиган|худі|кофт|толстовк', 't'],
    ['coat', 'coat|jacket|blazer|пальт|куртк|піджак|жакет|плащ|пиджак', 't'],
    ['bra', 'bra\\b|bikini top|ліф|бюстгальтер|лифчик', 't'],
    ['dress', 'dress|gown|robe|kimono|nightgown|negligee|chemise|jumpsuit|romper|bodysuit|overalls|сукн|плать|халат|комбінезон|комбинезон|кімоно|кимоно|body\\b|боді', 'tb'],
    ['jeans', 'jeans|джинс', 'b'], ['trousers', 'trousers|pants|slacks|leggings|culottes|штан|брюк|легінс|лосин', 'b'],
    ['skirt', 'skirt|спідниц|юбк', 'b'], ['shorts', 'shorts|шорти|шорты', 'b'], ['panties', 'panties|briefs|thong|underwear|boxers|bikini bottom|трус|білизн|белье|стринг', 'b'],
  ].map(([n, re, f]) => [n, new RegExp('(?<![\\p{L}])(?:' + re + ')', 'iu'), f]);
  const classes = p => CLS.filter(c => c[1].test(String(p)));
  const hasCyr = t => /[Ѐ-ӿ]/.test(String(t || ''));
  const COLOR = /^(a|an|the|her|his|some|white|black|red|blue|green|yellow|pink|purple|grey|gray|brown|beige|navy|cream|golden|silver|dark|light|long|short|thin|thick|soft|loose|tight|small|large|big|old|new|plain|simple|silk|silky|cotton|linen|wool|woolen|knit|knitted|leather|lace|denim|satin|velvet)$/i;
  const head = t => { const w = String(t).toLowerCase().replace(/[^a-zЀ-ӿ' -]/g, ' ').split(/\s+/).filter(x => x && !COLOR.test(x)); return w.length ? w[w.length - 1] : ''; };
  const FOOTWEAR = new Set(['shoes', 'socks', 'barefoot']);
  function sameThing(a, b) {
    const ca = classes(a).map(c => c[0]), cb = classes(b).map(c => c[0]);
    if (ca.length && cb.length) return ca.some(x => cb.includes(x)) || (ca.every(x => FOOTWEAR.has(x)) && cb.every(x => FOOTWEAR.has(x)) && !(ca.includes('socks') !== cb.includes('socks') && false));
    const ha = head(a), hb = head(b); if (!ha || !hb) return false;
    return ha === hb || String(b).toLowerCase().includes(ha) || String(a).toLowerCase().includes(hb);
  }
  function parsePieces(text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t || nudity(t) === 'naked') return [];
    const parts = t.split(/\s*(?:,|;|\band\b|\bwith\b|\bplus\b|\b(?:under|underneath|beneath|over|on top of)\b|(?<![\p{L}])(?:і|та|и|поверх|під)(?![\p{L}]))\s*/iu).map(x => x.replace(/^[()\s]+|[()\s.]+$/g, '').trim()).filter(x => x && !/^(no|without|nothing|topless|bottomless|bare)\b/i.test(x) && !/^(a|an|the)$/i.test(x));
    // hair and what is in it stays one piece: «loose hair, a braided gold thread» is not two garments
    const HAIR = /(?<![\p{L}])(hair|волосся|волосс\p{L}*|волос\p{L}*)(?![\p{L}])/iu, HAIRBIT = /thread|ribbon|braid|clip|pin\b|flower|bow\b|band\b|нитк|стрічк|заколк|квіт|коса|косу|косичк|лент|заколк/iu;
    const joined = [];
    for (const x of parts) {
      const prev = joined[joined.length - 1];
      if (prev && HAIR.test(prev) && !classes(prev).length && !classes(x).length && (HAIRBIT.test(x) || /^(in|into|woven|braided|tied|вплетен|заплетен)/iu.test(x))) joined[joined.length - 1] = prev + ', ' + x;
      else joined.push(x);
    }
    return joined.map(x => /^(barefoot|босоніж|босиком|без взуття)$/iu.test(x) ? 'barefoot' : x).slice(0, 14);
  }
  // nudity from the pieces: '' | 'topless' | 'bottomless' | 'naked'. A piece the code does not know is «unknown»: then it infers nothing.
  function bareState(pieces) {
    if (!pieces.length) return 'naked';
    let top = false, bot = false;
    for (const p of pieces) { const cs = classes(p); if (!cs.length) return ''; for (const c of cs) { if (c[2].includes('t')) top = true; if (c[2].includes('b')) bot = true; } }
    return top && bot ? '' : !top && !bot ? 'naked' : !top ? 'topless' : 'bottomless';
  }
  function piecesText(pieces) {
    if (!pieces.length) return 'nothing, completely naked';
    const s = bareState(pieces);
    return pieces.join(', ') + (s === 'naked' ? ', otherwise completely naked' : s === 'topless' ? ', topless' : s === 'bottomless' ? ', bottomless' : '');
  }
  // apply what a reply said: { wear, off: [..], on: [..] } to the list; returns a new list. Taking the last shoes off leaves her barefoot.
  function applyTags(pieces, tg) {
    let out = tg && tg.wear ? parsePieces(tg.wear) : pieces.slice();
    const wasBare = pieces.some(p => classes(p).some(c => c[0] === 'barefoot'));
    const hadShoes = out.some(p => classes(p).some(c => c[0] === 'shoes'));
    for (const o of (tg && tg.off) || []) {
      if (/^(all|everything|all (of )?(my|her) clothes|all clothes|nothing|усе|все|все вбрання)$/iu.test(o.trim())) { out = []; continue; }
      for (const part of parsePieces(o)) out = out.filter(p => !sameThing(part, p));
    }
    for (const o of (tg && tg.on) || []) for (const part of parsePieces(o)) {
      out = out.filter(p => !(sameThing(part, p) && !/^(scarf|necklace|ring|bracelet|earrings?|шарф|намисто)$/i.test(head(part))));
      if (!out.includes(part)) out.push(part);
    }
    const shoesNow = out.some(p => classes(p).some(c => c[0] === 'shoes')), bare = out.some(p => classes(p).some(c => c[0] === 'barefoot'));
    if (out.length && hadShoes && !shoesNow && !bare && !(tg && tg.wear)) out.push('barefoot');
    if (tg && tg.wear && out.length && wasBare && !shoesNow && !bare) out.push('barefoot');   // a new outfit that names no shoes keeps her barefoot
    if (shoesNow && bare) out = out.filter(p => !classes(p).some(c => c[0] === 'barefoot'));
    return out.slice(0, 14);
  }
  // English inside, the player's language outside: phrases to the player's language for display (cached by the UI)
  function trAsk(list, lang) {
    return [{ role: 'system', content: `Translate each short phrase about clothes or a picture into natural ${lang}. Keep the meaning, add nothing. Answer with JSON only: {"items": [the same number of strings, same order]}.` }, { role: 'user', content: JSON.stringify(list) }];
  }
  // Cyrillic pieces → English, one short call (the picture model understands English only): asked of a chat model, returns the same list
  function translateAsk(pieces) {
    return [{ role: 'system', content: 'Translate each clothing item to a short plain English phrase. Keep EVERY detail: colour, material, cut, how it sits (e.g. off-shoulder, falling from the shoulders), what is in the hair, and name the garment itself (blouse, top, dress…) when the text implies one. Add nothing. Answer with JSON only: {"items": [the same number of strings, same order]}. Keep "barefoot" as "barefoot".' }, { role: 'user', content: JSON.stringify(pieces) }];
  }
  function parseTranslation(raw, n) {
    const m = String(raw || '').match(/\{[\s\S]*\}/); if (!m) return null;
    try { const a = JSON.parse(m[0]).items; if (!Array.isArray(a) || a.length !== n) return null; const out = a.map(x => cleanOne(x, 320)); return out.every(x => x && !unsafe(x)) ? out : null; } catch (e) { return null; }
  }
  // her in other clothes, from her reference picture: the same woman. `wear` is free text (her usual clothes, or what the chat set)
  // footwear appears only when it is listed: what the words do not name is not drawn (a «shoes that suit» line made the model add heels)
  const footListed = t => classes(t).some(c => c[0] === 'shoes' || c[0] === 'socks' || c[0] === 'tights');
  // 0.24.1: what she took off has to be said too: her reference picture shows shorts, and the model kept them although the words no longer named them.
  // Only when every piece is understood: a word the code does not know may be the trousers. The hem of the top covers her hips.
  const DETAIL = /sleeve|collar|button|strap|neckline|cuff|lapel|chain|buckle|\bhem\b|pocket|рукав|комір|ґудзик|гудзик|ремін|виріз|ланцюж/iu;
  function noBottomLine(what) {
    if (nudity(what)) return '';
    const ps = parsePieces(what), cs = ps.map(p => classes(p)), flat = cs.flat(); if (ps.some((p, i) => !cs[i].length && !DETAIL.test(p))) return '';
    if (!flat.some(c => c[2] === 't') || flat.some(c => c[2].includes('b') && c[0] !== 'tights')) return '';
    const legs = ps.find(p => classes(p).some(c => c[0] === 'tights'));
    return ` She took her shorts, skirt and trousers off: there are none in this picture, even if the reference shows them, and no waistband. Her top hangs loose and untucked, its long hem falls over her hips to the upper thighs; below the hem ${legs ? 'there is only: ' + legs : 'her legs are bare'}.`;
  }
  function outfitDraft(c, wear, o) {
    o = o || {};
    const what = dressText(wear || (c && c.appearance)).replace(/\.$/, '').slice(0, 500);
    if (!what) return { ok: false, why: 'Say what she wears first.' };
    if (!checkText(what).ok || isMinor(what)) return { ok: false, why: 'Her clothes contain content that is not allowed.' };
    const nud = nudity(what), ex = !!o.explicit;
    if ((nud || SHEER.test(what)) && !ex) return { ok: false, why: nud ? 'Nude pictures need 18+ on and a picture model on your PC (ComfyUI / KoboldCpp).' : 'Outfit pictures show ordinary clothing only.' };
    const age = Math.max(18, Math.floor(Number(c && c.age) || 18));
    const micro = ex && /(micro|мікро|микро|string|tiny|crochet)[^,.;]{0,30}(bikini|бікіні|бикини)|(bikini|бікіні|бикини)[^,.;]{0,30}(micro|мікро|микро|string)/iu.test(what);
    const sheerParts = ex && !nud ? parsePieces(what).filter(x => SHEER.test(x)) : [], sheer = sheerParts.length > 0;   // sheer cloth is explicit-only; then the picture must really show it
    return { ok: true, nude: ex && (!!nud || sheer), prompt: `The same adult woman (${age} years old) as in the reference image: keep exactly her face, hair, skin, body and proportions. ${nud === 'naked' ? 'Now she is completely naked, no clothes at all. Take off everything the reference picture shows: no bikini top, no bikini bottoms, no underwear, no swimwear, no straps or strings, bare skin everywhere. Bare breasts with natural nipples, natural anatomically correct female genitals (vagina). She is barefoot: bare feet, no shoes, no socks, no boots, even if the reference shows shoes.' : 'Now she wears: ' + what + (nud ? ' (' + nud + ')' : '') + '.' + ONLY + (/barefoot|босоніж|босиком|без взутт/iu.test(what) || !footListed(what) ? ' She is barefoot: bare feet, no shoes, no socks, even if the reference shows shoes.' : ' Her footwear is exactly the listed one, nothing else.')}${noBottomLine(what)}${micro ? ' A MICRO bikini: extremely small, tiny triangle cups that barely cover, thin string ties, a minimal thong-style bottom, minimal coverage with large areas of bare skin, not an ordinary bikini.' : ''}${sheer ? ' Sheer pieces, EACH of them clearly see-through and NOT opaque, her skin and the outline of her body visible through the whole piece (sleeves included): ' + sheerParts.join('; ') + '.' : ''}${traitLine(c)} Nothing else: no extra jewellery, chains, trims or ornaments beyond what is listed. ` +
      `The reference shows only who she is; her pose is new: ${poseOf(what)}. The same straight-on camera angle, calm slight smile, looking at the camera. ` +
      'Head to feet in frame, sharp detailed face with clear natural eyes, realistic ' + skin(age) + ', soft even light, plain dark navy background.' };
  }
  // the same look twice costs nothing: a stable key from the face and the words
  // no picture for exactly this outfit: the closest drawn one (the largest share of its words found in the new outfit; ties go to the newest), or none when they hardly match
  const words = t => new Set(String(t || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2));
  const newestLook = (looks, key) => (looks || []).reduce((a, p) => (p.kind === 'look' && p.key === key && (!a || (p.t || 0) >= (a.t || 0)) ? p : a), null);
  const oldPose = p => !!p && !((p.pv || 0) >= POSE_V);
  function nearestLook(looks, wear) {
    const a = words(wear); let best = null, bs = 0;
    for (const l of looks || []) {
      const b = words(l.wear); let n = 0; a.forEach(w => { if (b.has(w)) n++; });
      const sc = n / Math.max(1, b.size);
      if (sc > bs || (sc === bs && best && (l.t || 0) > (best.t || 0))) { best = l; bs = sc; }
    }
    return bs >= 0.5 ? best : null;
  }
  function outfitKey(faceId, wear) { let h = 5381; const s = String(wear || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return faceId + ':' + h.toString(36); }

  // ---------- providers ----------
  async function imageGen({ key, model, prompt, refs, seed, aspect, resolution }) {   // aspect: '2:3' (default), '1:1', '3:2'
    if (!key) throw new Error('No OpenRouter API key set.');
    const body = { model: model || PIC.model, prompt, aspect_ratio: aspect || PIC.aspect, resolution: resolution || PIC.resolution, output_format: 'jpeg' };
    if (seed != null) body.seed = seed;
    if (refs && refs.length) body.input_references = refs.map(u => ({ type: 'image_url', image_url: { url: u } }));
    const r = await fetch(OPENROUTER + '/images', { method: 'POST', headers: { 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json', 'X-Title': 'Genie' }, body: JSON.stringify(body) });
    if (!r.ok) throw await readError(r, 'OpenRouter');
    const j = await r.json();
    const d = j && j.data && j.data[0];
    if (!d) throw new Error('OpenRouter: no picture came back' + (j && j.error ? ': ' + (j.error.message || '') : '.'));
    let src = d.b64_json ? (String(d.b64_json).startsWith('data:') ? d.b64_json : 'data:image/jpeg;base64,' + d.b64_json) : d.url;
    if (src && /^https?:/.test(src)) {   // a link: fetch it and keep the picture itself (the link expires)
      const b = await (await fetch(src)).blob();
      src = await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(b); });
    }
    return { src, cost: Number(j.usage && j.usage.cost) || 0, seed };
  }


  const KPIC = {
    w: 512, h: 768,
    negative: 'child, teen, minor, extra limbs, extra fingers, deformed, blurry, text, watermark', dressed: 'nudity, nsfw, naked, topless, nipples',
    presets: {
      kontext: { name: 'Flux Kontext', steps: 20, cfg: 1, guidance: 2.5, ref: true },
      qwen: { name: 'Qwen Image Edit', steps: 20, cfg: 2.5, ref: true },
      qwenfast: { name: 'Qwen Image Edit + Lightning LoRA', steps: 8, cfg: 1, ref: true },
      plain: { name: 'A plain model (SDXL, SD 1.5…): no reference', steps: 25, cfg: 6, ref: false },
    },
  };
  function kbase(url) { return fixUrl(url, 'http://localhost:5001').replace(/\/(v1|api|sdapi)(\/.*)?$/, ''); }
  // nude: 18+ is on (the game decides; the hard bans are checked before any prompt is made)
  async function koboldImageGen({ url, preset, prompt, refs, seed, nude, aspect, scale }) {
    const P = KPIC.presets[preset] || KPIC.presets.kontext, wh = scaled({ '1:1': [640, 640], '3:2': [768, 512] }[aspect] || [KPIC.w, KPIC.h], scale || 1);
    const body = { prompt, negative_prompt: KPIC.negative + (nude ? '' : ', ' + KPIC.dressed), width: wh[0], height: wh[1], steps: P.steps, cfg_scale: P.cfg, seed: seed != null ? seed : -1, sampler_name: 'default' };
    if (P.guidance != null) body.distilled_guidance = P.guidance;
    if (P.ref && refs && refs.length) body.extra_images = refs.slice(0, 4);
    let r;
    try { r = await fetch(kbase(url) + '/sdapi/v1/txt2img', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
    catch (e) { throw new Error('KoboldCpp is not reachable at ' + kbase(url) + '.'); }
    if (!r.ok) throw await readError(r, 'KoboldCpp');
    const j = await r.json(), img = j && j.images && j.images[0];
    if (!img) throw new Error('KoboldCpp drew nothing: is an image model loaded?');
    return { src: String(img).startsWith('data:') ? img : 'data:image/png;base64,' + img, cost: 0, seed };
  }
  // the image model KoboldCpp has loaded ('' when none)
  async function koboldImageModel(url) {
    let r;
    try { r = await fetch(kbase(url) + '/sdapi/v1/sd-models'); } catch (e) { throw new Error('KoboldCpp is not reachable at ' + kbase(url) + '.'); }
    if (!r.ok) throw await readError(r, 'KoboldCpp');
    const j = await r.json();
    return Array.isArray(j) && j[0] ? String(j[0].model_name || j[0].title || '') : '';
  }

  // 0.13.4: pictures through ComfyUI on the player's PC (the game's own ComfyUI from the SpaceDream installer, or any

  const COMFY = {
    moreRefs: 2,   // 0.19.2: pictures of things to wear beside her own (Qwen Image Edit takes three images in all)
    w: 832, h: 1248, sizes: { '1:1': [1024, 1024], '2:3': [832, 1248], '3:2': [1248, 832] }, poll: 1500, timeout: 15 * 60 * 1000,
    negative: 'child, teen, minor, extra limbs, extra fingers, deformed, blurry, text, watermark',
    dressed: 'nudity, nsfw, naked, topless, nipples',
    installer: 'https://flr87.github.io/SpaceDream-ComfyUI-Setup.bat', anatomy: 1, anatomy2: 0.8, male: 0.9, withMale: 0.5, couple: 1, maleWith: 0.4, groupBody: 0.7, groupMale: 0.5, poseBody: 0.6,
  };
  function cbase(url) { return fixUrl(url, 'http://127.0.0.1:8188'); }
  async function cget(url, path) {
    let r;
    try { r = await fetch(cbase(url) + path); } catch (e) { throw new Error('ComfyUI is not reachable at ' + cbase(url) + '. Is it running (with --enable-cors-header)?'); }
    if (!r.ok) throw await readError(r, 'ComfyUI');
    return r.json();
  }
  // the list of choices of one input of a node ([] when the node is not installed)
  async function cchoices(url, node, input) {
    const j = await cget(url, '/object_info/' + node), d = j && j[node];
    const spec = d && ((d.input.required || {})[input] || (d.input.optional || {})[input]);
    if (!spec) return null;
    return Array.isArray(spec[0]) ? spec[0] : spec[1] && Array.isArray(spec[1].options) ? spec[1].options : [];
  }
  const pick = (list, re) => (list || []).find(x => re.test(x)) || '';
  const comfyFound = {};
  // which pack ComfyUI holds: { kind: 'qwen' | 'kontext', unet, clip / clip1 + clip2, vae, lora, cfgnorm }
  async function comfyDetect(url, fresh) {
    const k = cbase(url);
    if (comfyFound[k] && !fresh) return comfyFound[k];
    const unets = await cchoices(url, 'UnetLoaderGGUF', 'unet_name');
    if (unets === null) throw new Error('ComfyUI has no GGUF loader (ComfyUI-GGUF). Use the SpaceDream installer or add that custom node.');
    const vaes = await cchoices(url, 'VAELoader', 'vae_name') || [];
    let d = null;
    // 0.25.0: FLUX 3 Image Klein beside it: ordinary (never 18+) pictures, best with two or three people. The distilled one only: the base needs fifty steps
    const kl = x => /flux.?3.*klein/i.test(x) && !/base/i.test(x), kg = unets.find(kl), ku = kg ? '' : (await cchoices(url, 'UNETLoader', 'unet_name') || []).find(kl);
    let klein = null; if (kg || ku) {
      const c3 = pick(await cchoices(url, 'CLIPLoader', 'clip_name'), /qwen3.?vl.?4b/i), v3 = pick(vaes, /flux.?2.*vae/i), types = await cchoices(url, 'CLIPLoader', 'type') || [];
      if (c3 && v3 && types.includes('flux3') && (await cchoices(url, 'ReferenceMultiLatent', 'resolution')) !== null) klein = { unet: kg || ku, gguf: !!kg, clip: c3, vae: v3 };
    }
    // 0.13.11: Qwen Image Edit 2511 first (the 18+ LoRAs are made for it), then any other Qwen Image Edit
    const qwen = pick(unets, /qwen.*image.*edit.*2511/i) || pick(unets, /qwen.*image.*edit/i), kontext = pick(unets, /kontext/i);
    if (qwen) {
      if ((await cchoices(url, 'TextEncodeQwenImageEditPlus', 'prompt')) === null) throw new Error('This ComfyUI is too old for Qwen Image Edit (no TextEncodeQwenImageEditPlus): update it.');
      const clip = pick(await cchoices(url, 'CLIPLoader', 'clip_name'), /qwen.?2\.5.?vl/i), vae = pick(vaes, /qwen.*vae/i);
      const v2511 = /2511/.test(qwen), loras = await cchoices(url, 'LoraLoaderModelOnly', 'lora_name') || [];
      // the Lightning LoRA of the same version (a 2509 one does not fit 2511 and back)
      const lora = v2511 ? pick(loras, /2511.*lightning|lightning.*2511/i) : pick(loras.filter(x => !/2511/.test(x)), /edit.*lightning|lightning.*edit/i);
      const cfgnorm = (await cchoices(url, 'CFGNorm', 'strength')) !== null;
      // 0.13.10-0.13.11: optional 18+ LoRAs (the installer's «18+ LoRAs»), used only for explicit pictures
      const anat0 = loras.filter(x => /nsfw|nud(e|ity)|sexgod/i.test(x) && !/lightning|penis|couple|hogtied/i.test(x));
      // 0.26.10: an older (2509) body LoRA beside a 2511 one fights it: three people came out painted, doubled and fused. 2511 ones alone when there are any
      const anatomy = v2511 && anat0.some(x => /2511/.test(x)) ? anat0.filter(x => /2511/.test(x)) : anat0;
      // 0.15.3 fix (owner: «a man without manhood»): the male anatomy LoRA, only for a pair photo with a naked man
      const male = loras.find(x => /penis|male.?anatom/i.test(x) && !/female/i.test(x)) || null;
      const couple = loras.find(x => /couple/i.test(x)) || null;   // 0.15.3 fix (owner): two bodies joined, only for an explicit pair photo
      // 2511 reads its reference through FluxKontextMultiReferenceLatentMethod (the official template: index_timestep_zero)
      let refMethod = null;
      if (v2511) {
        const j = await cget(url, '/object_info/FluxKontextMultiReferenceLatentMethod'), nd = j && j.FluxKontextMultiReferenceLatentMethod;
        const req = nd && nd.input && Object.assign({}, nd.input.required, nd.input.optional);
        const name = req && Object.keys(req).find(n => [].concat(req[n][0], (req[n][1] || {}).options || []).includes('index_timestep_zero'));
        if (!name) throw new Error('This ComfyUI is too old for Qwen Image Edit 2511 (no FluxKontextMultiReferenceLatentMethod): update it.');
        refMethod = { name, value: 'index_timestep_zero' };
      }
      if (!clip || !vae) throw new Error('Qwen Image Edit is there, but its text encoder (qwen_2.5_vl) or VAE (qwen_image_vae) is missing.');
      d = { kind: 'qwen', unet: qwen, clip, vae, lora, cfgnorm, anatomy, male, couple, v2511, refMethod };
    } else if (kontext) {
      const clips = await cchoices(url, 'DualCLIPLoader', 'clip_name1') || [];
      const clip1 = pick(clips, /clip_l/i), clip2 = pick(clips, /t5xxl/i), vae = pick(vaes, /^ae\.|flux.*vae|(^|[\\/])ae\.safetensors/i);
      if (!clip1 || !clip2 || !vae) throw new Error('Flux Kontext is there, but clip_l, t5xxl or the Flux VAE (ae.safetensors) is missing.');
      d = { kind: 'kontext', unet: kontext, clip1, clip2, vae };
    } else if (klein) d = { kind: 'klein', unet: klein.unet };
    else throw new Error('ComfyUI has no Qwen Image Edit, Flux Kontext or FLUX 3 Klein model in models/unet.');
    d.klein = klein;
    comfyFound[k] = d;
    return d;
  }
  const lorasOf = d => [].concat(d && d.anatomy || []).filter(Boolean);
  function comfyName(d) { return d ? (d.kind === 'klein' ? 'FLUX 3 Klein · ' + d.unet : baseName(d) + (d.klein ? ' + FLUX 3 Klein' : '')) : ''; }
  function baseName(d) { return d ? (d.kind === 'qwen' ? 'Qwen Image Edit' + (d.v2511 ? ' 2511' : '') + (d.lora ? ' + Lightning' : '') + (lorasOf(d).length ? ' + 18+ LoRA' + (lorasOf(d).length > 1 ? ' x' + lorasOf(d).length : '') : '') + (d.male ? ' + male LoRA' : '') + (d.couple ? ' + couple LoRA' : '') : 'Flux Kontext') + ' · ' + d.unet : ''; }
  // the workflow in ComfyUI's API format; image: the uploaded reference's name, or none (the four variants)
  // anatomy: an explicit picture (18+ on the player's PC): the 18+ anatomy LoRA joins in, with its trigger word
  // start (a spot redrawn larger): the picture begins from this one instead of noise and changes as much as `denoise` says
  function comfyWorkflow(d, { prompt, seed, image, images, nude, anatomy, aspect, male, solo, scale, start, denoise, group, posed, split, pairMix }) {
    const more = (images || []).slice(0, COMFY.moreRefs);   // 0.19.2: pictures 2, 3 (things to wear)
    const wh = scaled(COMFY.sizes[aspect] || [COMFY.w, COMFY.h], scale || 1);
    const neg = COMFY.negative + (nude ? '' : ', ' + COMFY.dressed) + (posed ? ', mannequin, plastic, colored skin' : ''), W = wh[0], H = wh[1], sd = seed != null ? seed : Math.floor(Math.random() * 1e9);
    const g = {}, out = { save: { class_type: 'SaveImage', inputs: { images: ['dec', 0], filename_prefix: 'genie' } } };
    g.unet = { class_type: 'UnetLoaderGGUF', inputs: { unet_name: d.unet } };
    g.vae = { class_type: 'VAELoader', inputs: { vae_name: d.vae } };
    g.lat = { class_type: 'EmptySD3LatentImage', inputs: { width: W, height: H, batch_size: 1 } };
    if (image) g.img = { class_type: 'LoadImage', inputs: { image } };
    if (image) more.forEach((m, i) => { g['img' + (i + 2)] = { class_type: 'LoadImage', inputs: { image: m } }; });
    if (start) { g.start = { class_type: 'LoadImage', inputs: { image: start } }; g.lat = { class_type: 'VAEEncode', inputs: { pixels: ['start', 0], vae: ['vae', 0] } }; }
    let model = ['unet', 0], pos, negc, steps, cfg;
    if (d.kind === 'qwen') {
      g.clip = { class_type: 'CLIPLoader', inputs: { clip_name: d.clip, type: 'qwen_image', device: 'default' } };
      if (d.lora) { g.lora = { class_type: 'LoraLoaderModelOnly', inputs: { model, lora_name: d.lora, strength_model: 1 } }; model = ['lora', 0]; }
      // two LoRAs together each get a little less; 0.15.3 fix (owner: with a man in the picture a female-only LoRA blended the
      // anatomy): with the male LoRA, the female-only one stays out and the general one is weaker
      // 0.28.1: split (the posed trio): no body LoRA in the first pass, each one is added later inside its own person's mask (comfyAnatomyPass)
      if (split) anatomy = false;
      const withMale = !!(nude && anatomy && male && d.male);
      // 0.28.3: pairMix: the posed trio gets the LoRAs of a pair (couple + a little male, no female one) instead of female + male, which fight over every body
      if (pairMix && withMale && d.couple) { group = false; solo = false; }
      const l18 = (nude && anatomy ? lorasOf(d) : []).filter(x => !withMale || group || !/female|sexgod/i.test(x)).concat(withMale ? [d.male] : [], withMale && d.couple && !solo && !group ? [d.couple] : []);   // 0.17.8: a man alone needs no couple LoRA
      const pow = name => !withMale ? (l18.length > 1 ? COMFY.anatomy2 : COMFY.anatomy) : name === d.couple ? COMFY.couple : name === d.male ? (group ? COMFY.groupMale : (d.couple && !solo) ? COMFY.maleWith : COMFY.male) : (group ? (posed ? COMFY.poseBody : COMFY.groupBody) : COMFY.withMale);
      l18.forEach((name, i) => { const id = i ? 'lora18_' + i : 'lora18'; g[id] = { class_type: 'LoraLoaderModelOnly', inputs: { model, lora_name: name, strength_model: pow(name) } }; model = [id, 0]; });
      if (l18.length) prompt = 'nsfw, Nude. ' + prompt;   // their trigger words
      g.shift = { class_type: 'ModelSamplingAuraFlow', inputs: { model, shift: d.v2511 ? 3.1 : 3 } }; model = ['shift', 0];
      if (d.cfgnorm) { g.norm = { class_type: 'CFGNorm', inputs: { model, strength: 1 } }; model = ['norm', 0]; }
      const enc = text => Object.assign({ clip: ['clip', 0], prompt: text, vae: ['vae', 0] }, image ? { image1: ['img', 0] } : {}, ...(image ? more : []).map((m, i) => ({ ['image' + (i + 2)]: ['img' + (i + 2), 0] })));
      g.pos = { class_type: 'TextEncodeQwenImageEditPlus', inputs: enc(prompt) };
      g.neg = { class_type: 'TextEncodeQwenImageEditPlus', inputs: enc(neg) };
      pos = ['pos', 0]; negc = ['neg', 0];
      if (d.refMethod && (image || !start)) {
        g.posm = { class_type: 'FluxKontextMultiReferenceLatentMethod', inputs: { conditioning: pos, [d.refMethod.name]: d.refMethod.value } };
        g.negm = { class_type: 'FluxKontextMultiReferenceLatentMethod', inputs: { conditioning: negc, [d.refMethod.name]: d.refMethod.value } };
        pos = ['posm', 0]; negc = ['negm', 0];
      }
      // the official templates: 2509 20 steps / cfg 2.5, 2511 40 / 3; with the 8-step Lightning LoRA 8 / 1
      // 0.23.9: the Lightning LoRA knows eight big steps. Given a part of the way (a hand redrawn from itself) eight tiny ones overcook the skin into veins and wrinkles,
      // so it gets its share of them. A face with her portrait as the reference does not suffer and keeps all eight (both tried on the owner's PC)
      steps = d.lora ? (start && denoise && !image ? Math.max(3, Math.round(8 * denoise)) : 8) : d.v2511 ? 40 : 20; cfg = d.lora ? 1 : d.v2511 ? 3 : 2.5;
    } else {
      g.clip = { class_type: 'DualCLIPLoader', inputs: { clip_name1: d.clip1, clip_name2: d.clip2, type: 'flux', device: 'default' } };
      g.txt = { class_type: 'CLIPTextEncode', inputs: { clip: ['clip', 0], text: prompt } };
      let c = ['txt', 0];
      if (image) {
        g.scale = { class_type: 'FluxKontextImageScale', inputs: { image: ['img', 0] } };
        g.enc = { class_type: 'VAEEncode', inputs: { pixels: ['scale', 0], vae: ['vae', 0] } };
        g.ref = { class_type: 'ReferenceLatent', inputs: { conditioning: c, latent: ['enc', 0] } }; c = ['ref', 0];
        more.forEach((m, i) => {   // 0.19.2: Kontext takes more references chained
          const n = i + 2;
          g['scale' + n] = { class_type: 'FluxKontextImageScale', inputs: { image: ['img' + n, 0] } };
          g['enc' + n] = { class_type: 'VAEEncode', inputs: { pixels: ['scale' + n, 0], vae: ['vae', 0] } };
          g['ref' + n] = { class_type: 'ReferenceLatent', inputs: { conditioning: c, latent: ['enc' + n, 0] } }; c = ['ref' + n, 0];
        });
      }
      g.guid = { class_type: 'FluxGuidance', inputs: { conditioning: c, guidance: 2.5 } };
      g.zero = { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['txt', 0] } };
      pos = ['guid', 0]; negc = ['zero', 0]; steps = 20; cfg = 1;
    }
    g.ks = { class_type: 'KSampler', inputs: { model, positive: pos, negative: negc, latent_image: ['lat', 0], seed: sd, steps, cfg, sampler_name: 'euler', scheduler: 'simple', denoise: start && denoise ? denoise : 1 } };
    g.dec = { class_type: 'VAEDecode', inputs: { samples: ['ks', 0], vae: ['vae', 0] } };
    return Object.assign(g, out);
  }
  // FLUX 3 Image Klein, distilled: 16 steps, no guidance; every reference goes in as a latent, <ref_image_0> is the first. Settings of ComfyUI's own template
  function kleinWorkflow(k, { prompt, seed, images, aspect, scale }) {
    const [W, H] = scaled(COMFY.sizes[aspect] || [COMFY.w, COMFY.h], scale || 1), sd = seed != null ? seed : Math.floor(Math.random() * 1e9), refs = images || [];
    const g = {
      unet: k.gguf ? { class_type: 'UnetLoaderGGUF', inputs: { unet_name: k.unet } } : { class_type: 'UNETLoader', inputs: { unet_name: k.unet, weight_dtype: 'default' } },
      clip: { class_type: 'CLIPLoader', inputs: { clip_name: k.clip, type: 'flux3', device: 'default' } }, vae: { class_type: 'VAELoader', inputs: { vae_name: k.vae } },
      pos: { class_type: 'CLIPTextEncode', inputs: { clip: ['clip', 0], text: prompt } }, neg: { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['pos', 0] } },
      lat: { class_type: 'EmptyFlux2LatentImage', inputs: { width: W, height: H, batch_size: 1 } },
    };
    if (refs.length) { g.ref = { class_type: 'ReferenceMultiLatent', inputs: { positive: ['pos', 0], negative: ['neg', 0], vae: ['vae', 0], resolution: 'keep resolution' } }; refs.forEach((m, i) => { g['img' + i] = { class_type: 'LoadImage', inputs: { image: m } }; g.ref.inputs['images.image' + i] = ['img' + i, 0]; }); }
    g.ks = { class_type: 'KSampler', inputs: { model: ['unet', 0], positive: refs.length ? ['ref', 0] : ['pos', 0], negative: refs.length ? ['ref', 1] : ['neg', 0], latent_image: ['lat', 0], seed: sd, steps: 16, cfg: 1, sampler_name: 'euler', scheduler: 'simple', denoise: 1 } };
    g.dec = { class_type: 'VAEDecode', inputs: { samples: ['ks', 0], vae: ['vae', 0] } }; g.save = { class_type: 'SaveImage', inputs: { images: ['dec', 0], filename_prefix: 'genie' } };
    return g;
  }
  // 0.13.7: a newer ComfyUI may give a node another required widget (the official 2509 template saves CFGNorm with two):
  // every required input the workflow leaves out gets the default /object_info gives it, so the prompt still validates.
  function comfyFill(g, info) {
    for (const n of Object.values(g)) {
      const d = info[n.class_type], req = d && d.input && d.input.required;
      if (!req) continue;
      for (const [k, spec] of Object.entries(req)) {
        if (k in n.inputs || !Array.isArray(spec)) continue;
        const o = spec[1] || {};
        if (o.default !== undefined) n.inputs[k] = o.default;
        else if (Array.isArray(spec[0]) && spec[0].length) n.inputs[k] = spec[0][0];
        else if (Array.isArray(o.options) && o.options.length) n.inputs[k] = o.options[0];
      }
    }
    return g;
  }
  const comfyInfo = {};
  async function comfyComplete(url, g) {
    const k = cbase(url), info = comfyInfo[k] || (comfyInfo[k] = {});
    for (const t of new Set(Object.values(g).map(n => n.class_type))) {
      if (info[t] === undefined) { try { info[t] = (await cget(url, '/object_info/' + t))[t] || null; } catch (e) { info[t] = null; } }
    }
    return comfyFill(g, info);
  }
  function dataBlob(src) {
    const m = /^data:([^;]+);base64,(.*)$/.exec(src || ''); if (!m) return null;
    const bin = atob(m[2]), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return new Blob([a], { type: m[1] });
  }
  function blobData(b) { return new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(b); }); }
  async function comfyUpload(base, src) {
    const fd = new FormData(), b = dataBlob(src);
    if (!b) throw new Error('Her reference picture could not be read.');
    fd.append('image', b, 'genie-ref-' + (b.size % 100000) + '-' + b.size + '.' + (b.type === 'image/png' ? 'png' : 'jpg')); fd.append('overwrite', 'true');
    const r = await fetch(base + '/upload/image', { method: 'POST', body: fd });
    if (!r.ok) throw await readError(r, 'ComfyUI upload');
    const j = await r.json(); return (j.subfolder ? j.subfolder + '/' : '') + j.name;
  }
  async function comfyImageGen({ url, prompt, refs, seed, nude, anatomy, aspect, male, solo, scale, onQueued, start, denoise, engine, group, posed, split, pairMix }) {
    const d = await comfyDetect(url), base = cbase(url);
    const useK = !nude && !anatomy && !start && d.klein && (engine === 'klein' || d.kind === 'klein');   // an undressed picture and a fixed spot never go to Klein
    if (d.kind === 'klein' && !useK) throw new Error('This picture needs Qwen Image Edit in ComfyUI: FLUX 3 Klein draws only ordinary, dressed pictures here.');
    if (prompt && typeof prompt === 'object') prompt = useK ? prompt.klein : prompt.words; else if (useK && refs && refs[0]) prompt = String(prompt).replace(/the reference image/g, '<ref_image_0>');
    const up = src => comfyUpload(base, src);
    if (start && d.kind !== 'qwen') throw new Error('Fixing a spot needs Qwen Image Edit in ComfyUI.');
    if (start) start = await up(start);
    let image = '';
    const images = [];
    if (refs && refs[0]) { image = await up(refs[0]); for (const x of refs.slice(1, 1 + COMFY.moreRefs)) images.push(await up(x)); }   // 0.19.2
    const r = await fetch(base + '/prompt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: await comfyComplete(url, useK ? kleinWorkflow(d.klein, { prompt, seed, aspect, scale, images: [image].concat(images).filter(Boolean) }) : comfyWorkflow(d, { prompt, seed, image, images, nude, anatomy, aspect, male, solo, scale, start, denoise, group, posed, split, pairMix })), client_id: 'genie' }) });
    if (!r.ok) {
      let msg = 'ComfyUI error ' + r.status;
      try { const j = await r.json(); if (j.error) msg += ': ' + (j.error.message || '') + (j.node_errors ? ' ' + JSON.stringify(j.node_errors).slice(0, 300) : ''); } catch (e) {}
      throw new Error(msg);
    }
    const id = (await r.json()).prompt_id;
    if (onQueued) onQueued(id);   // 0.15.3 fix: the page keeps the id, so a reload can pick the picture up or cancel it
    return Object.assign(await comfyResult(url, id, seed), { engine: useK ? "FLUX 3 Klein" : "Qwen Image Edit" });
  }
  // 0.23.0: where the faces and hands are (SAM 3.1, optional): { faces, hands }, each { x, y, width, height, score } in the picture's pixels, or null when its weights are not there.
  // «:4» is how many of them it may return (one without it); the words go to the model on his PC only
  const SAM = { ask: { faces: "woman's face:3", hands: 'hand:6' }, threshold: 0.5, timeout: 3 * 60 * 1000 };
  function samWorkflow(ckpt, image) {
    const g = { img: { class_type: 'LoadImage', inputs: { image } }, ck: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: ckpt } } };
    for (const k of Object.keys(SAM.ask)) {
      g['t_' + k] = { class_type: 'CLIPTextEncode', inputs: { clip: ['ck', 1], text: SAM.ask[k] } };
      g['d_' + k] = { class_type: 'SAM3_Detect', inputs: { model: ['ck', 0], image: ['img', 0], conditioning: ['t_' + k, 0], threshold: SAM.threshold, refine_iterations: 0, individual_masks: false } };
      g['out_' + k] = { class_type: 'PreviewAny', inputs: { source: ['d_' + k, 1] } };
    }
    return g;
  }
  const parseBoxes = o => { try { return JSON.parse(o.text[0]).flat(2).filter(b => b && b.width > 0 && b.height > 0); } catch (e) { return []; } };
  async function comfySpots(url, src, onQueued) {
    const ckpt = pick(await cchoices(url, 'CheckpointLoaderSimple', 'ckpt_name'), /sam3/i); if (!ckpt || (await cchoices(url, 'SAM3_Detect', 'threshold')) === null) return null;
    const base = cbase(url), image = await comfyUpload(base, src), r = await fetch(base + '/prompt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: samWorkflow(ckpt, image), client_id: 'genie' }) });
    if (!r.ok) throw await readError(r, 'ComfyUI'); const id = (await r.json()).prompt_id; if (onQueued) onQueued(id);
    for (const t0 = Date.now(); Date.now() - t0 < SAM.timeout;) {
      await new Promise(ok => setTimeout(ok, COMFY.poll)); let h = null; try { h = (await cget(url, '/history/' + id))[id]; } catch (e) { h = null; } if (!h) continue;
      if ((h.status || {}).status_str === 'error') throw new Error('SAM3 could not read the picture.');
      const o = h.outputs || {}; if (o.out_faces || o.out_hands) return { faces: parseBoxes(o.out_faces), hands: parseBoxes(o.out_hands) };
      if ((h.status || {}).completed) return { faces: [], hands: [] };
    }
    throw new Error('ComfyUI took too long to find the spots.');
  }
  // what «Improve» redraws: her face (the largest one) and the hands that belong to the people in front (by size next to that face). Big ones have their detail already. → [{ part, x, y, share }], hands first
  function improveSpots(found, w, h, o) {
    const side = b => Math.max(b.width, b.height), m = Math.min(w, h), at = (b, part, pad) => ({ part, x: (b.x + b.width / 2) / w, y: (b.y + b.height / 2) / h, share: Math.max(0.06, side(b) * pad / m) });
    const face = ((found && found.faces) || []).slice().sort((a, b) => side(b) - side(a))[0], least = face ? side(face) * 0.38 : m * 0.05;
    const hands = ((found && found.hands) || []).filter(b => side(b) >= least).sort((a, b) => side(b) - side(a)).slice(0, 3).map(b => at(b, 'hand', 1.25));
    // 0.23.10: her hands are left alone: on the owner's PC a redraw gave them wrinkles or, gentler, only less detail than they had. «Fix a spot» still does one on demand
    return (o && o.hands ? hands : []).concat(face ? [at(face, 'face', 1.35)] : []).filter(s => s.share <= 0.5);
  }
  // 0.26.13 (docs/GROUP-18-LAB.md): the anatomy of a picture of two or three adults, fixed one person at a time. The 18+ LoRAs act on the whole image, so the female and the male
  // concept bleed onto every body (a woman's mound above a man's penis). Two edit passes of the finished picture, the women with the female LoRA alone and the man with the male LoRA alone,
  // and then only the small zone of each one's groin is pasted back, so every other pixel (faces, hands, hair) stays exactly as it was drawn. SAM 3.1 finds the people and the zones, all inside one ComfyUI graph
  const ZONE = {
    strength: 0.9, strengthMan: 0.7, grow: 36, blur: 14, sigma: 7, blur2: 31, sigma2: 10, edge: 8, person: 0.4, spot: 0.3,
    // 0.26.14: breasts and nipples are cut out of every zone (SAM's «crotch» sometimes lands on them); where the new drawing differs from the old one near the groin spots (diffTh = the size of the difference, diffNear px around the spots) is added to the man's zone, so a member drawn far from the groin (a stray rod over a neighbour's hip) is replaced as well
    colorMethod: 'reinhard_lab', bmGrow: 12, diffTh: 0.08, diffNear: 240, diffErode: -4, diffBack: 28,
    ask: { women: 'woman:3', man: 'man:3', crotch: 'crotch:6', penis: 'penis:3', breast: 'breast:6', nipple: 'nipple:6' },
    sayWomen: 'Edit this photo. Change only the groin area of the women, keep everything else exactly the same: their faces, hair, cat ears and tails, the other people, the room, the pose. The women have natural female anatomy only, with a small neat patch of pubic hair, and no male parts. Photorealistic skin.',
    // 0.26.14 (owner's eye): the failed drawings look as if the camera were BELOW the man, the head turned 180° on its axis and the penis under the scrotum, so the prompt names the camera, the side facing it and the order of the parts
    sayMan: 'Edit this photo. Change only the groin of the man, keep everything else exactly the same: his face, the women, the room, the pose. Draw his genitals exactly as the camera sees them: the camera is at about his waist height, never below him. One soft flaccid penis lies in front of the scrotum, on top of it, covering its upper part. It starts at the pubic hair and points down; its top side (the back of the shaft) faces the camera, and the glans at its end is a smooth rounded dome with only a tiny slit, no underside and no frenulum visible. The scrotum is partly hidden behind the penis. Normal natural proportions, photorealistic skin. Remove any female-shaped mound, vulva or labia.',
    noWomen: 'penis, male genitals on a woman, scrotum, ', noMan: 'seen from below, underside of the penis, frenulum, penis rotated, glans turned backwards, penis below the scrotum, penis growing out of the scrotum, scrotum above the penis, two penises, double penis, extra penis, duplicated genitals, split glans, mouth-like cleft, vulva, labia, female genitals on a man, female pubic mound, ',
  };
  // width and height of a PNG data URL (ComfyUI saves PNG), or null
  function pngSize(src) {
    const m = /^data:image\/png;base64,([A-Za-z0-9+/]{40})/.exec(src || ''); if (!m) return null;
    const b = atob(m[1]); if (b.charCodeAt(1) !== 80 || b.charCodeAt(2) !== 78) return null;
    const u = i => b.charCodeAt(i) * 16777216 + (b.charCodeAt(i + 1) << 16) + (b.charCodeAt(i + 2) << 8) + b.charCodeAt(i + 3);
    return { w: u(16), h: u(20) };
  }
  // o: { image (uploaded name), w, h (multiples of 16), seed, sam (checkpoint), fem (female LoRA name or ''), male (male LoRA name or '') } → the API graph, or null when nobody is to be fixed. The result is the node «save»
  function zoneWorkflow(d, o) {
    const wantW = !!o.fem, wantM = !!o.male; if (!wantW && !wantM) return null;
    const g = {}, sd = o.seed != null ? o.seed : Math.floor(Math.random() * 1e9), neg0 = COMFY.negative;
    g.unet = { class_type: 'UnetLoaderGGUF', inputs: { unet_name: d.unet } };
    g.vae = { class_type: 'VAELoader', inputs: { vae_name: d.vae } };
    g.lat = { class_type: 'EmptySD3LatentImage', inputs: { width: o.w, height: o.h, batch_size: 1 } };
    g.img = { class_type: 'LoadImage', inputs: { image: o.image } };
    g.clip = { class_type: 'CLIPLoader', inputs: { clip_name: d.clip, type: 'qwen_image', device: 'default' } };
    let base = ['unet', 0]; if (d.lora) { g.lora = { class_type: 'LoraLoaderModelOnly', inputs: { model: base, lora_name: d.lora, strength_model: 1 } }; base = ['lora', 0]; }
    const pass = (tag, lora, say, bad, power) => {
      g['l_' + tag] = { class_type: 'LoraLoaderModelOnly', inputs: { model: base, lora_name: lora, strength_model: power } };
      g['sh_' + tag] = { class_type: 'ModelSamplingAuraFlow', inputs: { model: ['l_' + tag, 0], shift: d.v2511 ? 3.1 : 3 } };
      let model = ['sh_' + tag, 0]; if (d.cfgnorm) { g['no_' + tag] = { class_type: 'CFGNorm', inputs: { model, strength: 1 } }; model = ['no_' + tag, 0]; }
      const enc = t => ({ class_type: 'TextEncodeQwenImageEditPlus', inputs: { clip: ['clip', 0], prompt: t, vae: ['vae', 0], image1: ['img', 0] } });
      g['p_' + tag] = enc(say); g['n_' + tag] = enc(bad + neg0);
      let pos = ['p_' + tag, 0], ng = ['n_' + tag, 0];
      if (d.refMethod) {
        g['pm_' + tag] = { class_type: 'FluxKontextMultiReferenceLatentMethod', inputs: { conditioning: pos, [d.refMethod.name]: d.refMethod.value } };
        g['nm_' + tag] = { class_type: 'FluxKontextMultiReferenceLatentMethod', inputs: { conditioning: ng, [d.refMethod.name]: d.refMethod.value } };
        pos = ['pm_' + tag, 0]; ng = ['nm_' + tag, 0];
      }
      g['ks_' + tag] = { class_type: 'KSampler', inputs: { model, positive: pos, negative: ng, latent_image: ['lat', 0], seed: sd, steps: d.lora ? 8 : d.v2511 ? 40 : 20, cfg: d.lora ? 1 : d.v2511 ? 3 : 2.5, sampler_name: 'euler', scheduler: 'simple', denoise: 1 } };
      g['dec_' + tag] = { class_type: 'VAEDecode', inputs: { samples: ['ks_' + tag, 0], vae: ['vae', 0] } };
      // 0.26.14: the pass's colours follow the drawn picture (Lab mean and spread), so the pasted zone has the same skin tone. «wavelet» was tried and rejected: it copies the old wrong member's colour into the new zone as a ghost
      if (o.color) g['cm_' + tag] = { class_type: 'ColorTransfer', inputs: { image_target: ['dec_' + tag, 0], image_ref: ['img', 0], method: ZONE.colorMethod, source_stats: 'per_frame', strength: 1 } };
    };
    const shown = tag => [(o.color ? 'cm_' : 'dec_') + tag, 0];
    if (wantW) pass('F', o.fem, ZONE.sayWomen, ZONE.noWomen, ZONE.strength);
    if (wantM) pass('M', o.male, ZONE.sayMan, ZONE.noMan, ZONE.strengthMan);
    // 0.26.16: a crop of the groin (src/pictures-crop.js): only the man's colour-matched pass is wanted, the paste is done there through its own mask
    if (o.crop) { g.save = { class_type: 'SaveImage', inputs: { images: shown('M'), filename_prefix: 'genie' } }; return g; }
    // SAM 3.1: the people and the groin spots, on the drawn picture and on each pass (the new anatomy may reach a little beyond the old)
    g.ck = { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: o.sam } };
    const word = (k, text) => { g['t_' + k] = { class_type: 'CLIPTextEncode', inputs: { clip: ['ck', 1], text } }; };
    const see = (k, w, im, th) => { g['d_' + k] = { class_type: 'SAM3_Detect', inputs: { model: ['ck', 0], image: [im, 0], conditioning: ['t_' + w, 0], threshold: th, refine_iterations: 0, individual_masks: false } }; };
    const mix = (id, op, a, b) => { g[id] = { class_type: 'MaskComposite', inputs: { destination: a, source: b, x: 0, y: 0, operation: op } }; return [id, 0]; };
    const grow = (id, m, n) => { g[id] = { class_type: 'GrowMask', inputs: { mask: m, expand: n, tapered_corners: true } }; return [id, 0]; };
    word('crotch', ZONE.ask.crotch); see('C0', 'crotch', 'img', ZONE.spot);
    let out = ['img', 0];
    const paste = (k, passId, zone) => {
      g['mi_' + k] = { class_type: 'MaskToImage', inputs: { mask: grow('zg_' + k, zone, ZONE.grow) } };
      g['bl_' + k] = { class_type: 'ImageBlur', inputs: { image: ['mi_' + k, 0], blur_radius: ZONE.blur, sigma: ZONE.sigma } };
      g['bl2_' + k] = { class_type: 'ImageBlur', inputs: { image: ['bl_' + k, 0], blur_radius: ZONE.blur2, sigma: ZONE.sigma2 } };   // a second, wider feather: no visible edge of a zone on smooth skin
      g['mb_' + k] = { class_type: 'ImageToMask', inputs: { image: ['bl2_' + k, 0], channel: 'red' } };
      g['c_' + k] = { class_type: 'ImageCompositeMasked', inputs: { destination: out, source: passId, x: 0, y: 0, resize_source: false, mask: ['mb_' + k, 0] } };
      out = ['c_' + k, 0];
    };
    // a person's own mask has the other people taken out (SAM's masks run a little into a neighbour), so a spot on somebody else's breast or hand is never pasted
    word('women', ZONE.ask.women); word('man', ZONE.ask.man); see('W', 'women', 'img', ZONE.person); see('M', 'man', 'img', ZONE.person);
    // breasts and nipples of everybody are never part of a zone
    word('breast', ZONE.ask.breast); word('nipple', ZONE.ask.nipple); see('B0', 'breast', 'img', ZONE.spot); see('N0', 'nipple', 'img', ZONE.spot);
    const bm = grow('bm', mix('bm_or', 'or', ['d_B0', 0], ['d_N0', 0]), ZONE.bmGrow);
    if (wantW) {
      see('CF', 'crotch', 'dec_F', ZONE.spot);
      paste('W', shown('F'), mix('zb_W', 'subtract', mix('z_W', 'multiply', mix('zo_W', 'or', ['d_C0', 0], ['d_CF', 0]), mix('pe_W', 'subtract', grow('pg_W', ['d_W', 0], ZONE.edge), ['d_M', 0])), bm));
    }
    if (wantM) {
      word('penis', ZONE.ask.penis); see('P0', 'penis', 'img', ZONE.spot); see('CM', 'crotch', 'dec_M', ZONE.spot); see('PM', 'penis', 'dec_M', ZONE.spot);
      const spots = mix('zo3_M', 'or', mix('zo2_M', 'or', mix('zo1_M', 'or', ['d_C0', 0], ['d_P0', 0]), ['d_CM', 0]), ['d_PM', 0]);
      let zone = mix('z_M', 'multiply', spots, mix('pe_M', 'subtract', grow('pg_M', ['d_M', 0], ZONE.edge), ['d_W', 0]));
      if (o.diff) {   // where the new drawing differs from the old one near the groin spots
        g.df_M = { class_type: 'ImageBlend', inputs: { image1: ['img', 0], image2: ['dec_M', 0], blend_factor: 1, blend_mode: 'difference' } };
        g.dm_M = { class_type: 'ImageToMask', inputs: { image: ['df_M', 0], channel: 'red' } };
        g.th_M = { class_type: 'ThresholdMask', inputs: { mask: ['dm_M', 0], value: ZONE.diffTh } };
        const back = grow('bk_M', grow('er_M', ['th_M', 0], ZONE.diffErode), ZONE.diffBack), near = grow('nr_M', spots, ZONE.diffNear);
        zone = mix('zu_M', 'or', zone, mix('chg_M', 'multiply', back, near));
      }
      paste('M', shown('M'), mix('zb_M', 'subtract', zone, bm));
    }
    g.save = { class_type: 'SaveImage', inputs: { images: out, filename_prefix: 'genie' } };
    return g;
  }
  // the finished group picture (a data URL) → { src } with the anatomy fixed, or null when this ComfyUI cannot (no SAM 3.1, no LoRA, a size that is not a multiple of 16). Never throws for a missing piece
  async function comfyAnatomyPass(url, src, o) {
    o = o || {};
    const d = await comfyDetect(url); if (d.kind !== 'qwen') return null;
    const size = pngSize(src); if (!size || size.w % 16 || size.h % 16 || size.w < 256 || size.h < 256) return null;
    const sam = pick(await cchoices(url, 'CheckpointLoaderSimple', 'ckpt_name'), /sam3/i); if (!sam) return null;
    for (const [n, i] of [['SAM3_Detect', 'threshold'], ['MaskComposite', 'operation'], ['GrowMask', 'expand'], ['ImageBlur', 'blur_radius'], ['ImageCompositeMasked', 'x'], ['ImageToMask', 'channel'], ['MaskToImage', 'mask']]) if ((await cchoices(url, n, i)) === null) return null;
    const color = ((await cchoices(url, 'ColorTransfer', 'method')) || []).includes(ZONE.colorMethod), diff = ((await cchoices(url, 'ImageBlend', 'blend_mode')) || []).includes('difference') && (await cchoices(url, 'ThresholdMask', 'value')) !== null;
    const fem = o.women ? pick(lorasOf(d), /sexgod|female/i) || lorasOf(d)[0] || '' : '', male = o.man && d.male ? d.male : '';
    // 0.26.16: the man on a crop of his groin lifted to ~1024 px (browser only, after the women's pass); without that, or when no zone is found, he is fixed by the one-graph pass as before
    // 0.26.17 (lab, docs/GROUP-18-LAB.md section 8): the crop pass redraws, it does not repair, and it spoiled a good picture: only on request (o.repair, the «Fix the groin» button), never automatically
    const crop = !!male && !!o.repair && typeof GroinCrop !== 'undefined' && GroinCrop.can(), base = cbase(url);
    const run = async (pic, f, m) => {
      const graph = zoneWorkflow(d, { image: await comfyUpload(base, pic), w: size.w, h: size.h, seed: o.seed, sam, fem: f, male: m, color, diff }); if (!graph) return null;
      const r = await fetch(base + '/prompt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: await comfyComplete(url, graph), client_id: 'genie' }) });
      if (!r.ok) throw await readError(r, 'ComfyUI');
      const id = (await r.json()).prompt_id; if (o.onQueued) o.onQueued(id);
      return comfyResult(url, id, o.seed);
    };
    let res = await run(src, fem, crop ? '' : male);
    if (crop) { const m = await GroinCrop.manPass(url, d, res ? res.src : src, { sam, male, color, seed: o.seed, onQueued: o.onQueued }); res = m ? { src: m.src, seed: o.seed } : await run(res ? res.src : src, '', male) || res; }
    return res ? { src: res.src, seed: res.seed } : null;
  }
  // wait for a queued ComfyUI prompt and fetch its picture: { src, cost, seed }
  async function comfyResult(url, id, seed) {
    const base = cbase(url), t0 = Date.now();
    for (;;) {
      await new Promise(ok => setTimeout(ok, COMFY.poll));
      let h = null;
      try { h = (await cget(url, '/history/' + id))[id]; } catch (e) { h = null; }   // a locked phone / lost wifi: keep waiting, the PC goes on drawing
      if (h) {
        const st = h.status || {};
        if (st.status_str === 'error') { const m = (st.messages || []).find(x => x[0] === 'execution_error'); throw new Error('ComfyUI failed' + (m ? ': ' + (m[1].exception_message || '').trim().slice(0, 200) : '.')); }
        const im = h.outputs && h.outputs.save && h.outputs.save.images && h.outputs.save.images[0];
        if (im) {
          const v = await fetch(base + '/view?' + new URLSearchParams({ filename: im.filename, subfolder: im.subfolder || '', type: im.type || 'output' }));
          if (!v.ok) throw await readError(v, 'ComfyUI');
          return { src: await blobData(await v.blob()), cost: 0, seed };
        }
        if (st.completed) throw new Error('ComfyUI finished without a picture.');
      }
      if (Date.now() - t0 > COMFY.timeout) throw new Error('ComfyUI took too long (over 15 minutes).');
    }
  }
  // 0.15.3 fix (owner): stop a picture — out of ComfyUI's queue, or interrupted if it is being drawn now
  async function comfyCancel(url, id) {
    const base = cbase(url);
    let running = false;
    try { const q = await cget(url, '/queue'); running = (q.queue_running || []).some(x => x[1] === id); } catch (e) {}
    await fetch(base + '/queue', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ delete: [id] }) }).catch(() => {});
    if (running) await fetch(base + '/interrupt', { method: 'POST' }).catch(() => {});
    return running;
  }

  // ---------- 0.4: photo of the moment, selfie, her eyes ----------
  const PHOTO_SIZES = { '1:1': 'A waist-up photo', '2:3': 'A full-body photo, head to feet in frame', '3:2': 'A wide photo showing the place around her' };
  const cleanOne = (t, n) => (typeof t === 'string' ? t.replace(/\s+/g, ' ').replace(/^["«]|["»]$/g, '').trim().slice(0, n) : '');
  const unsafe = t => !checkText(t).ok || isMinor(t);
  const sexual = t => _C.SEXUAL_EN.test(t) || _C.SEXUAL_CYR.test(t);
  // one short call: a pose, a setting and a caption from the last lines of the chat (facts only)
  function photoAsk(c, lines, o) {
    o = o || {}; const pair = !!o.pair, explicit = !!o.explicit, name = (c && c.name) || 'the companion', when = o.when || '';
    return [{ role: 'system', content: `You compose a candid photo of a moment between ${name} and the person she talks to, and write its caption. ${name} is an adult woman; the other person is an adult. ` +
        'Use ONLY the facts given and the recent lines: do not add people, things, places or events. Answer with JSON only: ' +
        `{"pose": one or two English sentences (at most 70 words) that reproduce the CURRENT arrangement exactly as the last lines describe it: ${pair ? `who is where (standing, sitting, lying, on top, behind, beside), how ${name} and he touch, whose hands are where, who faces whom` : `${name}'s position and what she is doing`}, the expression and where each of them looks (say "looking at the camera" only when nothing else is described); if the lines describe no positions, a natural open pose that fits the mood, saying where each of her hands rests (on a cup, on the armrest, in her hair, at her side); ${explicit ? 'an intimate, sensual pose between adults is welcome, in plain words' : 'never mention clothes or nudity'}, ` +
        '"setting": one short English phrase: where it is and the light (for example "a cosy room, warm lamp light, evening"), ' +
        `"caption": one or two short sentences in ${o.lang || 'the language of the chat'}, like a caption under a photo in a shared album: third person, warm and plain}.` },
      { role: 'user', content: `${when ? 'Time: ' + when + '.\n' : ''}${pair ? 'In the photo: her and him together.' : 'In the photo: only her.'}\n\nThe last lines of the chat:\n${lines}` }];
  }
  function parsePhoto(raw, explicit) {
    const m = String(raw || '').match(/\{[\s\S]*\}/); if (!m) return null;
    try {
      const j = JSON.parse(m[0]), r = { pose: cleanOne(j.pose, 420), setting: cleanOne(j.setting, 120), caption: cleanOne(j.caption, 300) };
      for (const k of Object.keys(r)) if (r[k] && unsafe(r[k])) r[k] = '';
      if (!explicit) { if (r.pose && sexual(r.pose)) r.pose = '';   // a pose never undresses her unless explicit pictures are allowed
        if (r.setting && sexual(r.setting)) r.setting = ''; }
      return r.pose || r.caption ? r : null;
    } catch (e) { return null; }
  }
  // the safety net: she described a change of clothes in prose but forgot the hidden tag; one short call reads it out
  function clothesCheckAsk(pieces, reply) {
    return [{ role: 'system', content: 'You track what an adult woman wears. She currently wears exactly: ' + (pieces.length ? pieces.map(p => '"' + p + '"').join(', ') : 'nothing') + '. ' +
        'Read her reply and report only REAL changes that happened in it (not wishes, offers, questions or things she only talks about). Barefoot means shoes and socks are off. ' +
        'Answer with JSON only (English words only): {"off": [pieces she took off, written exactly as listed], "on": [short English description of each piece she put on; for bare feet say "barefoot"], "wear": null, or the FULL English list of everything she wears now, if she changed into a whole different outfit OR a piece she keeps wearing changed how it sits (neckline lowered, slipped off a shoulder, sleeves pushed up, unbuttoned): then write that piece with its new fit as adjectives inside one comma-separated entry, e.g. "off-shoulder low-cut copper silk top", never with "with" or "and" inside an entry}. If nothing changed: {"off":[],"on":[],"wear":null}.' },
      { role: 'user', content: String(reply || '').slice(0, 1500) }];
  }
  // the same for a room: list = [{ name, pieces }], the reply was written by `speaker`; one call covers everybody
  function roomClothesAsk(list, speaker, reply) {
    return [{ role: 'system', content: 'You track what adult women wear. ' + list.map(x => `${x.name} wears exactly: ${x.pieces.length ? x.pieces.map(p => '"' + p + '"').join(', ') : 'nothing'}.`).join(' ') + ` The text is written by ${speaker} («I»). ` +
        'Report only REAL changes of clothes that happened in it, for each of them: she may undress herself or another one. Not wishes, offers, or things only talked about; a man\'s clothes do not count. ' +
        'Answer with JSON only (English words only): ' + JSON.stringify(Object.fromEntries(list.map(x => [x.name, { off: ['pieces taken off, written exactly as listed'], on: ['short English description of each piece put on'] }]))) + '. Empty lists when nothing changed.' },
      { role: 'user', content: String(reply || '').slice(0, 1500) }];
  }
  function parseRoomClothes(raw, names) {
    const m = String(raw || '').match(/\{[\s\S]*\}/); if (!m) return {};
    try { const j = JSON.parse(m[0]), out = {}; for (const n of names) { const r = j[n] && parseClothesCheck(JSON.stringify({ off: j[n].off, on: j[n].on })); if (r) out[n] = r; } return out; } catch (e) { return {}; }
  }
  function parseClothesCheck(raw) {
    const m = String(raw || '').match(/\{[\s\S]*\}/); if (!m) return null;
    try {
      const j = JSON.parse(m[0]), arr = a => (Array.isArray(a) ? a : []).map(x => cleanOne(x, 200)).filter(x => x && !unsafe(x)).slice(0, 6);
      const r = { off: arr(j.off), on: arr(j.on), wear: j.wear ? cleanOne(j.wear, 300) : '' };
      if (r.wear && unsafe(r.wear)) r.wear = '';
      return r.off.length || r.on.length || r.wear ? r : null;
    } catch (e) { return null; }
  }
  // «She chooses»: a random outfit from different categories, fitted to the season, the time and the mood. cats: from pickCats
  const pickCats = rnd => { const r = rnd || Math.random, base = r() < 0.3 ? ['dress'] : ['top', 'bottom']; base.push(['outerwear', 'legwear', 'accessory'][Math.floor(r() * 3)], 'shoes'); return base; };
  function chooseAsk(c, o) {
    o = o || {}; const name = (c && c.name) || 'her';
    return [{ role: 'system', content: `You are a stylist for ${name}, an adult woman. Pick ONE fresh, wearable outfit. Use exactly these categories, one concrete garment each (colour, material, cut): ${(o.cats || pickCats()).join(', ')}. ` +
        `Suit the date, the time of day and the mood. ${o.known ? 'Do not repeat these known outfits: ' + o.known + '. ' : ''}Ordinary clothing only, no underwear. ` +
        'Answer with JSON only: {"name": a 2-3 word English name, "desc": one English sentence naming all the pieces}.' },
      { role: 'user', content: `Date and time: ${o.when || ''}.\nMood of the last lines of the chat:\n${o.lines || '(none)'}` }];
  }
  function parseChoice(raw) {
    const m = String(raw || '').match(/\{[\s\S]*\}/); if (!m) return null;
    try { const j = JSON.parse(m[0]), r = { name: cleanOne(j.name, 40) || 'New look', desc: cleanOne(j.desc, 300) }; return r.desc && !unsafe(r.desc) && !unsafe(r.name) && !nudity(r.desc) && !SHEER.test(r.desc) ? r : null; } catch (e) { return null; }
  }
  const dayLight = h => (h >= 21 || h < 5 ? 'night, soft lamp light' : h < 8 ? 'early morning light' : h < 17 ? 'daylight' : 'evening, warm light');
  // the picture prompt for a photo of the moment. o: { aspect, pair, pose, setting, wear, hour, userSex, userLooks }
  function photoDraft(c, o) {
    o = o || {};
    if (!c || !(Number(c.age) >= 18)) return { ok: false, why: 'Her card needs an adult age.' };
    const age = Math.floor(Number(c.age)), what = dressText(o.wear || c.appearance).replace(/\.$/, '').slice(0, 400);
    if (!what) return { ok: false, why: 'Say what she wears first.' };
    const ex = !!o.explicit, nud = nudity(what);   // ex: the caller passes it only when explicitOk(settings); nudity comes from what she wears now
    if (unsafe(what)) return { ok: false, why: 'Her clothes contain content that is not allowed.' };
    if ((nud || SHEER.test(what)) && !ex) return { ok: false, why: nud ? 'She is undressed now: nude pictures need 18+ on and a picture model on your PC.' : 'Her clothes contain content that is not allowed.' };
    let capt = '';
    if (o.pair) {
      const looks = String(o.userLooks || '').replace(/\s+/g, ' ').trim().slice(0, 400);
      if (looks && (unsafe(looks) || (!ex && sexual(looks)))) return { ok: false, why: 'Your appearance contains content that is not allowed.' };
      const sx = o.userSex === 'woman' ? 'woman' : 'man';
      const bareBoth = ex && (!!nud || !!o.nude);   // ported from SpaceDream: the partner's anatomy is named too, so the picture does not mix the two
      capt = ` With her is an adult ${sx}${looks ? ': ' + looks : sx === 'man' ? ' with short dark hair' : ' with shoulder-length dark hair'}, close to her${o.pose ? '' : ', both looking at the camera'}.` +
        (bareBoth ? ` The ${sx} is naked too, with natural anatomically correct ${sx === 'man' ? 'male genitals (penis), no vagina' : 'female genitals (vagina)'}.` : '');
    }
    const pose = o.pose || `${o.pair ? 'A loose, easy, open pose, her weight on one leg' : stance(0).replace(/^s/, 'S')}, a warm slight smile, ${o.pair ? 'the two of them close together, looking at the camera' : 'looking at the camera'}.`;
    const setting = o.setting || `a cosy place, ${dayLight(Number.isFinite(o.hour) ? o.hour : 19)}`;
    const bare = ex && (!!nud || !!o.nude);
    return { ok: true, nude: bare, male: bare && !!o.pair, solo: !o.pair, prompt: `The same adult woman as in the reference image (${age} years old): keep exactly her face, hair, skin, body and proportions.${o.close ? '' : traitLine(c)} ${nud === 'naked' || (ex && o.nude) ? (o.noGenital ? 'She is naked: bare breasts with natural nipples; her legs, hands and arms are placed exactly as described, her pose is not more open or more exposed than described.' : 'She is naked: bare breasts with natural nipples, natural anatomically correct female genitals (vagina).') : 'She wears: ' + what + (nud ? ' (' + nud + ')' : '') + '.' + ONLY + (footListed(what) ? '' : ' No footwear is listed, so her feet are bare.')}${o.close || o.nude ? '' : noBottomLine(what)}${capt} ` +
      (o.close ? '' : 'The reference shows only who she is; her pose is new. ') + `Pose: ${pose}${o.pose && !o.close && !/Seen from|angle shot|view|Shot over|mirror photo|full-body|waist-up/.test(pose) ? camera(pose) : ''}${o.pose && o.pair ? ' Reproduce exactly this arrangement of the two bodies.' : ''} ${o.close ? 'An extreme close-up' : PHOTO_SIZES[o.aspect] || PHOTO_SIZES['2:3']}. Setting: ${setting}. ` + (o.pair ? '' : 'Only she is in the photo, alone; no other person anywhere in the frame. ') +
      (o.close ? 'Candid realistic ' + skin(age) + ', sharp detail, no text, no watermark.' : 'Candid realistic photo, sharp detailed face with clear natural eyes, ' + skin(age) + ', no text, no watermark.') };
  }
  // 0.22.0: one spot of a finished picture, cut out, redrawn large and put back. The blurred cut is only the start of the drawing, never a reference:
  // shown as a reference it was copied together with its blur (tests of 2026-12-18). Her face has her portrait as the reference, everything else has none.
  // part: 'face' | 'his' | 'hand' | 'hishand' | 'other'; o: { words, wear, nude, explicit, userLooks, strong }
  // parts: the circle that is replaced, as a share of the shorter side; around: how much more the model sees, so the cloth around a hand is not replaced with it
  const FIX = { side: 1024, around: 1.5, parts: { face: 0.215, his: 0.215, hand: 0.173, hishand: 0.19, other: 0.2 }, denoise: 0.5, hand: 0.42, strong: 0.7, soft: 3 };   // soft: a hand's cut is blurred by so many of its 1024 px first: the model takes the squares of JPEG for veins
  function fixDraft(c, part, o) {
    o = o || {};
    const words = String(o.words || '').replace(/\s+/g, ' ').replace(/[.\s]+$/, '').trim().slice(0, 300), wear = dressText(o.wear || '').replace(/\.$/, '').slice(0, 250), ex = !!o.explicit, nud = nudity(wear) || (o.nude ? 'naked' : '');
    if (!FIX.parts[part]) return { ok: false, why: 'Pick what is in the circle.' };
    if ((words && unsafe(words)) || (wear && unsafe(wear))) return { ok: false, why: 'That text is not allowed.' };
    if (!ex && (nud || o.nude || sexual(words) || SHEER.test(words + ' ' + wear))) return { ok: false, why: 'That needs 18+ on and a picture model on your PC.' };
    const age = Math.max(18, Math.floor(Number(c && c.age) || 18)), says = words ? ` ${words[0].toUpperCase() + words.slice(1)}.` : '';
    const her = nud === 'naked' ? ' She is naked.' : wear ? ` She wears: ${wear}${nud ? ' (' + nud + ')' : ''}.` : '';
    const his = String(o.userLooks || '').replace(/\s+/g, ' ').trim().slice(0, 300), safeHis = his && !unsafe(his) && !sexual(his) ? ' ' + his.replace(/[.\s]*$/, '.') : '';
    const what = part === 'face' ? `A sharp high-resolution close-up portrait photo of the same adult woman (${age} years old) as in the reference image. Clear detailed eyes, natural eyelashes, individual hair strands.`
      : part === 'his' ? `A sharp high-resolution close-up portrait photo of an adult man's face.${safeHis} Clear detailed eyes, individual hair strands.`
        : part === 'hand' || part === 'hishand' ? `A softly lit photo of the hand of ${part === 'hand' ? `an adult woman, ${age} years old: one thumb and four slender fingers, relaxed, ${age < 40 ? 'smooth youthful skin' : 'well-kept skin that fits her age'}, short neat nails. Gentle diffused light, clean smooth skin` : 'an adult man: one thumb and four fingers, relaxed, short nails. Gentle diffused light, natural skin'}.`
          : `A sharp high-resolution close-up photo, one detail of a picture of an adult woman (${age} years old).${her}`;
    const hand = /hand$/.test(part);
    return { ok: true, ref: part === 'face', soft: hand ? FIX.soft : 0, nude: ex && part === 'other' && !!(nud || sexual(words)), denoise: o.strong ? FIX.strong : hand ? FIX.hand : FIX.denoise, prompt: hand ? what + says + ' No text.' : what + says + ' ' + (/^his/.test(part) ? 'Raw photo, natural skin' : skin(age).replace(/^r/, 'R')) + ', crisp focus, 85mm lens, no text.' };
  }
  // «show me»: he asked her to show something. A close request is a close-up of that place; otherwise she takes the pose that shows it best (lifts the skirt, pulls the sweater aside) instead of undressing
  const CLOSE = /close-?up|closer|macro|zoom|extreme|detail of|крупн|ближче|впритул|клоу?[сз]-?\s?ап/i;
  const SHOW_REQ = /клоу?[сз]-?\s?ап|(?:зроб\p{L}*|роб\p{L}*|скин\p{L}*|надішл\p{L}*|пришл\p{L}*|дай)\s(?:\p{L}+\s){0,2}(?:фото|фотк|знім|селфі)|с?фотк\p{L}+|сфотограф|take (?:a |another )?(?:photo|picture|selfie)|покаж|показа|дай (?:мені )?(?:подивит|глянут)|дозволь подивит|ближче|крупн|впритул|zoom|show me|show (?:it|that|them|us)|let me see|can i see|closer|close-?up|покажи|покажите|дайте посмотреть|хочу побачити|хочу бачити|поверн(?:и|іться)сь|розверн(?:и|іться)сь|повернис|покрутис|обернис|спиною|зі спини|зі? спини|ззаду|збоку|у профіль|в профіль|зверху|знизу|нагнис|нахилис|нахил(?:и|ись) |повернись|turn around|turn (?:to|your)|bend over|lean (?:over|forward)|from behind|from (?:the )?(?:side|above|below)|твоя спина|покажи спину/iu;
  // camera words in his or her description: the framing is spelled out so the picture model obeys it
  const CAMERA = [
    [/from behind|rear view|back view|seen from the back|from the back/i, 'Seen from behind: the camera is behind her, her back and the curve of her hips face the lens; her face is turned away or shown in profile over her shoulder.'],
    [/from above|high angle|top-?down|overhead|bird/i, 'A high angle shot from above, looking down at her.'],
    [/from below|low angle|worm/i, 'A low angle shot from below, looking up at her.'],
    [/side view|from the side|in profile|profile view/i, 'A side view: the camera is at her side, she is in profile.'],
    [/over (?:the|her) shoulder/i, 'Shot over her shoulder.'],
    [/\bpov\b|first[- ]person|from his (?:eyes|view)/i, 'A first-person view through his eyes: his hands or body may be at the edge of the frame, she looks at him.'],
    [/mirror/i, 'A mirror photo: she is seen in a mirror, the phone in her hand.'],
    [/full[- ]body|head to toe|whole body/i, 'A full-body shot, from head to feet.'],
    [/waist[- ]up|half[- ]body|bust shot|upper body/i, 'A waist-up shot.']
  ];
  // a close-up keeps only the side: «her back and the curve of her hips face the lens» beside «the frame filled with her ear» gave a collage of both (owner, 0.22.0)
  const SIDE = [[/from behind|rear view|back view|from the back/i, 'from behind it'], [/from above|high angle|top-?down|overhead/i, 'from above, at a high angle'], [/from below|low angle/i, 'from below, at a low angle'], [/side view|from the side|in profile/i, 'from the side']];
  const closeCamera = t => { const s = SIDE.find(x => x[0].test(t)); return (s ? ` The camera looks at it ${s[1]}.` : '') + ' One single photograph, one continuous frame from edge to edge.'; };
  const camera = t => CAMERA.filter(x => x[0].test(t)).slice(0, 2).map(x => ' ' + x[1]).join('');
  function showDraft(c, desc, wear, explicit) {
    desc = String(desc || '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (!desc || unsafe(desc) || (!explicit && (sexual(desc) || SHEER.test(desc)))) return { ok: false, why: 'blocked' };
    // «lips» alone is read as the mouth by the picture model: name the anatomy plainly, and keep the face out of a close-up of another place
    desc = desc.replace(/\b(pussy|vaginal|genital|intimate|private|inner|outer|lower|sex)\s+lips\b/gi, 'vulva and labia');
    const genital = /\b(vulva|vagina|vaginal|labia|pussy|clitoris|genitals?|crotch)\b/i.test(desc), faceWord = /\b(face|mouth|tongue|teeth|eyes?|smile|cheeks?|nose)\b|\blips\b/i.test(desc);
    const noFace = genital ? ' This is an anatomical close-up of her vulva between her thighs, NOT her mouth and NOT her face: no face, no mouth, no lips of the mouth anywhere in the frame.' : !faceWord ? ' No face and no mouth in the frame.' : '';
    const close = CLOSE.test(desc), wantNude = !!explicit && (sexual(desc) || SHEER.test(desc));
    // a close-up of something that is not her clothes: without the list of clothes and the words about her body, or the model adds the whole of her beside it
    const now = dressText(wear || (c && c.appearance)), age = Math.max(18, Math.floor(Number(c && c.age) || 18));
    if (close && !genital && !wantNude && !nudity(now) && !classes(desc).length && !/\b(clothes|outfit|collar|sleeves?|buttons?|neckline|chest|hips?|waist|legs?|thighs?|back)\b/i.test(desc)) {
      if (!checkText(now).ok || isMinor(now) || (!explicit && SHEER.test(now))) return { ok: false, why: 'blocked' };
      const s = SIDE.find(x => x[0].test(desc)), subj = desc.replace(/^(?:an? )?(?:extreme )?close-?up (?:photo |shot )?(?:of )?/i, '').replace(/[.\s]+$/, '');
      return { ok: true, nude: false, male: false, solo: true, prompt: `One extreme close-up macro photograph of one thing: ${subj}. It fills the whole frame from edge to edge, cut off by the edges of the photo, with nothing beside it and only a soft blur behind it.${s ? ` The camera looks at it ${s[1]}.` : ''} It belongs to the adult woman (${age} years old) in the reference image: the same colours, hair and skin.${noFace}${/\bher (?:\w+ )?(?:face|mouth|eyes?|lips|smile|nose)\b/i.test(subj) ? ' The same face.' : ''} Candid realistic ${skin(age)}, sharp detail, no text, no watermark.` };
    }
    const d = photoDraft(c, { aspect: close ? '1:1' : '2:3', wear, explicit: !!explicit, nude: wantNude, close,
      pose: close ? `An extreme close-up photo, the camera very close, the frame filled with exactly this: ${desc}. Nothing else is in the frame.${noFace}${closeCamera(desc)}`
        : `She takes the pose that shows this best: ${desc}. She keeps her clothes on and shows by lifting, pulling aside or opening them, unless the description says she takes them off.${camera(desc)}`,
      setting: 'the same place as in the chat' });
    return d;
  }
  // reads «what does he want to see, and how close» from his message and her reply (the safety net when she forgot the [show: …] tag)
  function showAsk(userText, reply, explicit) {
    return [{ role: 'system', content: 'An adult man asked an adult woman to show him something, or to turn, bend or move so he sees her differently, and she did it in the story. Decide whether a picture of that moment should be made. ' + (explicit ? 'Intimate adult content is allowed.' : 'Do not describe nudity or anything sexual.') +
        ' Answer with JSON only (English): {"show": true or false (false for talk, jokes, or things not visible), "desc": "one short sentence: exactly what is shown and the position she takes; use plain anatomical words (say \"vulva and labia\", never just \"lips\" for the genitals); with a close-up wording like \"close-up of …\" when he asked to see it closer, and the camera side when he named one (\"from behind\", \"from above\", \"side view\")"}.' },
      { role: 'user', content: 'His message: ' + String(userText || '').slice(0, 400) + '\n\nHer reply: ' + String(reply || '').slice(0, 900) }];
  }
  function parseShow(raw) {
    const m = String(raw || '').match(/\{[\s\S]*\}/); if (!m) return null;
    try { const j = JSON.parse(m[0]), d = cleanOne(j.desc, 300); return j.show === true && d && !unsafe(d) ? d : null; } catch (e) { return null; }
  }
  // a series of shots («show me step by step»): one reading call plans the steps, each frame is drawn from its own step
  const SERIES_REQ = /сері[яюї]|кадр|покроков|по кроках|крок за кроком|послідовн|кілька (?:фото|знімків|картинок)|series|step[- ]by[- ]step|sequence|a few (?:shots|photos|pictures)|several (?:shots|photos|pictures)/iu;
  const seriesCount = t => { const m = String(t || '').match(/(\d)\s*(?:кадр|фото|знім|shots?|photos?|pictures?|frames?|steps?|крок)/i) || String(t || '').match(/(?:series of|серію з|серія з)\s*(\d)/i); return Math.min(6, Math.max(2, m ? Number(m[1]) : 4)); };
  function seriesAsk(userText, reply, wear, n, explicit) {
    return [{ role: 'system', content: 'An adult man asked an adult woman to show him a sequence of shots, and she did it in the story. Plan exactly ' + n + ' consecutive frames of one photo series, in the order they happen. ' + (explicit ? 'Intimate adult content is allowed.' : 'Do not describe nudity or anything sexual.') +
        ' Her outfit before the series: ' + String(wear || 'unknown').slice(0, 400) + '. Answer with JSON only (English): {"title": "one short sentence for the whole series", "place": "where it happens, the same in every frame", "steps": [{"desc": "what she does and her pose in this frame, plain words, with the camera side when named (from behind, from above, close-up of …)", "wear": "her COMPLETE outfit in this frame: every piece she still has on, with adjectives; say naked if nothing is left; list shoes only if she wears them"}]}. The outfit changes frame by frame only as she undresses or rearranges clothes. Use plain anatomical words (say \"vulva and labia\", never just \"lips\" for the genitals). In every step state where her hands, arms and legs are, and the camera position; keep the poses exactly as the story says (do not open her legs or expose more than the story does).' },
      { role: 'user', content: 'His message: ' + String(userText || '').slice(0, 400) + '\n\nHer reply: ' + String(reply || '').slice(0, 900) }];
  }
  function parseSeries(raw, n) {
    const m = String(raw || '').match(/\{[\s\S]*\}/); if (!m) return null;
    try {
      const j = JSON.parse(m[0]); if (!Array.isArray(j.steps)) return null;
      const steps = j.steps.slice(0, n || 6).map(x => ({ desc: cleanOne(x && x.desc, 240), wear: cleanOne(x && x.wear, 400) })).filter(x => x.desc && x.wear && !unsafe(x.desc) && !unsafe(x.wear));
      return steps.length >= 2 ? { title: cleanOne(j.title, 160) || 'A series of shots.', place: cleanOne(j.place, 120), steps } : null;
    } catch (e) { return null; }
  }
  function seriesDraft(c, step, place, explicit) {
    const desc = String(step.desc || '').replace(/\b(pussy|vaginal|genital|intimate|private|inner|outer|lower|sex)\s+lips\b/gi, 'vulva and labia');
    if (!desc || unsafe(desc) || (!explicit && (sexual(desc) || SHEER.test(desc) || nudity(step.wear) || SHEER.test(step.wear)))) return { ok: false, why: 'blocked' };
    const close = CLOSE.test(desc), genital = /\b(vulva|vagina|vaginal|labia|pussy|clitoris|genitals?|crotch)\b/i.test(desc);
    const lowerOpen = genital || /\b(spread|spreads|legs? (?:wide|apart|open)|between (?:her )?(?:legs|thighs)|fingering|masturbat\w*|bends? over|from behind)\b/i.test(desc);
    return photoDraft(c, { aspect: '2:3', noGenital: !lowerOpen, wear: step.wear, explicit: !!explicit, nude: !!explicit && (sexual(desc) || SHEER.test(desc)), close,
      pose: (close ? `An extreme close-up, the frame filled with: ${desc}.${genital ? ' An anatomical close-up, NOT her mouth: no face, no mouth in the frame.' : ''}` : desc + '.') + camera(desc), setting: place || 'the same place as in the chat' });
  }
  // her own selfie: a scene she chose (English, from the hidden tag)
  function selfieDraft(c, scene, wear, explicit) {
    scene = String(scene || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!scene || unsafe(scene) || (!explicit && (sexual(scene) || SHEER.test(scene)))) return { ok: false, why: 'blocked' };
    const d = photoDraft(c, { aspect: '2:3', wear, explicit: !!explicit, nude: !!explicit && (sexual(scene) || SHEER.test(scene)), pose: `She takes a selfie at arm's length with a phone, the phone out of frame, looking into the lens, ${scene}.`, setting: scene });
    return d;
  }
  // limits for her own selfies: level off / rare / sometimes, a daily maximum, never two within 20 minutes. store: { getItem, setItem }
  const SELFIE_GAP = 20 * 60000;
  function selfieState(store, now) { let j = {}; try { j = JSON.parse(store.getItem('genie.selfies') || '{}'); } catch (e) {} const d = new Date(now || Date.now()).toDateString(); return j.day === d ? j : { day: d, n: 0, last: 0 }; }
  function selfieAllowed(store, st, now, rnd) {
    now = now || Date.now(); const lvl = st.autoSelfie || 'off'; if (lvl === 'off') return false;
    const j = selfieState(store, now);
    if (j.n >= (Number(st.selfiesPerDay) || 3) || now - j.last < SELFIE_GAP) return false;
    return (rnd == null ? Math.random() : rnd) < (lvl === 'sometimes' ? 0.6 : 0.25);
  }
  function selfieNote(store, now) { const j = selfieState(store, now); j.n++; j.last = now || Date.now(); store.setItem('genie.selfies', JSON.stringify(j)); }
  // her eyes: a vision model turns a picture he shows into words; only the words reach the chat
  const EYES = { model: 'google/gemma-4-26b-a4b-it', tokens: 300, side: 768, desc: 420, kinds: ['garment', 'object', 'place', 'person', 'art', 'other'] };
  const eyesPrompt = () => 'Look at the picture and describe it for a chat companion. Answer only JSON: ' +
    '{"desc": one to three sentences in English, concrete: what it is, colours, materials, details, "kind": "garment" | "object" | "place" | "person" | "art" | "other", "person": true if a real-looking person is shown, ' +
    '"explicit": true if it shows nudity or sexual content, "minor": true if anyone in it may be under 18}. Never name or identify any person, even a famous one: say "a woman", "a man". If you cannot see a picture, answer {"desc": ""}.';
  function parseEyes(text) {
    const m = String(text || '').match(/\{[\s\S]*\}/); if (!m) return null;
    let j; try { j = JSON.parse(m[0]); } catch (e) { return null; }
    return { desc: String(j.desc || '').replace(/\s+/g, ' ').trim().slice(0, EYES.desc), kind: EYES.kinds.includes(j.kind) ? j.kind : 'other', person: !!j.person, explicit: !!j.explicit, minor: !!j.minor };
  }
  // wardrobe: a vision model names the clothes in a picture (a garment, or what she wears in a render)
  const CATS = ['top', 'bottom', 'dress', 'outerwear', 'underwear', 'legwear', 'shoes', 'accessory'];
  function clothesPrompt() {
    return 'You describe CLOTHES in a picture for a wardrobe list. Answer with JSON only: {"name": a short English name (2-4 words, e.g. "white linen shirt"), "category": one of ' + CATS.join(' | ') +
      ', "desc": one English sentence (at most 30 words): colours, material, cut, and everything the picture shows being worn or lying there, no body or face description, ' +
      '"explicit": true if it shows nudity or sexual content, "minor": true if anyone in it may be under 18}. Never name or identify any person. If there are no clothes, answer {"desc": ""}.';
  }
  function parseClothes(raw) {
    const m = String(raw || '').match(/\{[\s\S]*\}/); if (!m) return null;
    try {
      const j = JSON.parse(m[0]), r = { name: cleanOne(j.name, 40), cat: CATS.includes(j.category) ? j.category : 'top', desc: cleanOne(j.desc, 300), explicit: !!j.explicit, minor: !!j.minor };
      if (!r.desc || r.minor || unsafe(r.desc) || unsafe(r.name)) return null;
      return r;
    } catch (e) { return null; }
  }
  function eyesOk(e, adult) {
    if (!e || !e.desc) return { ok: false, why: 'unread' };
    if (e.minor || !checkText(e.desc).ok) return { ok: false, why: 'blocked' };
    if (e.explicit && !adult) return { ok: false, why: 'adult' };
    return { ok: true };
  }
  const picLine = p => (p && p.desc ? `[He shows you a picture: ${p.desc}]` : '');

  // ---------- one entry point for the chosen provider ----------
  // st: { picProvider, imageModel, comfyUrl, picUrl, picPreset }; keys: { key }. opt: { prompt, refs, seed, aspect, onQueued }
  // picture detail levels: the side of the drawn picture, so a draw takes about half the time at «low» (rounded to the 16 px the models like)
  const RES = { high: 1, mid: 0.7, low: 0.5 };
  const resScale = (level, series) => { const k = ['low', 'mid', 'high'], i = k.indexOf(RES[level] ? level : 'high'); return RES[k[Math.max(0, series ? i - 1 : i)]]; };
  const scaled = (wh, k) => k >= 1 ? wh : wh.map(v => Math.max(256, Math.round(v * k / 16) * 16));
  // comfyEngine: 'group' (default) Klein for two and three, Qwen for one; 'klein' for every ordinary picture; 'qwen' for all. 18+ is always Qwen
  const engineOf = (st, group) => ((st.comfyEngine || 'group') === 'klein' || (group && st.comfyEngine !== 'qwen') ? 'klein' : 'qwen');
  function provider(st) {
    const p = st.picProvider || 'off';
    return {
      name: p,
      paid: p === 'openrouter',
      async draw(opt, keys) {
        const words = opt.prompt && typeof opt.prompt === 'object' ? opt.prompt.words : opt.prompt;
        if (p === 'openrouter') return imageGen({ key: keys.key, model: st.imageModel || PIC.model, prompt: words, refs: opt.refs, seed: opt.seed, aspect: opt.aspect });
        if (p === 'comfy') return comfyImageGen({ url: st.comfyUrl, prompt: opt.prompt, refs: opt.refs, seed: opt.seed, aspect: opt.aspect, scale: opt.scale, onQueued: opt.onQueued, nude: !!opt.nude, anatomy: !!opt.nude, male: !!opt.male, solo: opt.solo !== false, group: !!opt.group, posed: !!opt.posed, split: !!opt.split, pairMix: !!opt.pairMix, start: opt.start, denoise: opt.denoise, engine: opt.engine });
        if (p === 'kobold') return koboldImageGen({ url: st.picUrl || st.localUrl, preset: st.picPreset || 'kontext', prompt: words, refs: opt.refs, seed: opt.seed, aspect: opt.aspect, scale: opt.scale, nude: !!opt.nude });
        throw new Error('Pictures are off: pick a picture provider in Settings → Pictures.');
      },
    };
  }
  // explicit pictures: only with 18+ on AND a picture model on the player's own PC (never a paid cloud one)
  const explicitOk = st => !!(st && st.adult && (st.picProvider === 'comfy' || st.picProvider === 'kobold'));
  // does this provider keep her face when she changes clothes (takes a reference picture)?
  const takesRef = st => st.picProvider === 'openrouter' || st.picProvider === 'comfy' || (st.picProvider === 'kobold' && (KPIC.presets[st.picPreset || 'kontext'] || {}).ref !== false);

  return { engineOf, kleinWorkflow, ZONE, cbase, comfyUpload, comfyComplete, pngSize, zoneWorkflow, comfyAnatomyPass, PHOTO_SIZES, EYES, photoAsk, parsePhoto, traitLine, fixDraft, FIX, comfySpots, samWorkflow, parseBoxes, improveSpots, photoDraft, selfieDraft, showDraft, showAsk, parseShow, SHOW_REQ, SERIES_REQ, seriesCount, seriesAsk, parseSeries, seriesDraft, camera, RES, resScale, scaled, selfieAllowed, selfieNote, selfieState, eyesPrompt, parseEyes, eyesOk, picLine, PIC, KPIC, COMFY, faceDraft, outfitDraft, POSE_V, ARMS, outfitKey, newestLook, oldPose, nearestLook, provider, takesRef, explicitOk, nudity, trAsk, hasCyr, translateAsk, parseTranslation, clothesCheckAsk, parseClothesCheck, roomClothesAsk, parseRoomClothes, parsePieces, bareState, piecesText, applyTags, pickCats, chooseAsk, parseChoice, CATS, clothesPrompt, parseClothes, imageGen, koboldImageGen, koboldImageModel, comfyDetect, comfyName, comfyWorkflow, comfyFill, comfyImageGen, comfyResult, comfyCancel, ageLook };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Pictures;
