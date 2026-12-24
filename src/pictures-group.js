/* Genie pictures of two or three people (docs/GROUP.md, part B): presets with a layout, one prompt for FLUX 3 Klein and one for the others. Pure, no DOM.
   Every person has a reference picture, already dressed in what that person wears now. Ordinary pictures are dressed; with 18+ on and ComfyUI on his PC
   (o.explicit) the scene and the clothes may be intimate or bare: the hard bans (minors, real people, non-consent, bestiality, incest) hold always. */
const GroupPics = (function () {
  const _P = typeof Pictures !== 'undefined' ? Pictures : require('./pictures.js');
  const _C2 = typeof Core !== 'undefined' ? Core : require('./core.js');
  const ok = t => _C2.checkText(String(t || '')).ok && !_C2.MINOR_EN.test(t) && !_C2.MINOR_CYR.test(t);
  const sexual = t => _C2.SEXUAL_EN.test(t) || _C2.SEXUAL_CYR.test(t);
  const UNDER = /lingerie|underwear|(?<![\p{L}])bra\b|panties|thong|негліже|білизн|бельё|белье|ліфчик|бюстгальтер|трусик|стринг/iu;
  // who: 'duo' her and him, 'girls' two of them, 'trio' all three. {A} {B} the women in their order, {M} him. box: [top, left, bottom, right], 0-1000, in the order of `text`'s people list
  const PRESETS = [
    { id: 'd-hug', who: 'duo', name: '🤗 A hug', aspect: '2:3', place: 'a quiet street at golden hour', box: { A: [130, 180, 980, 620], M: [60, 380, 980, 860] },
      text: '{A} and {M} stand in a close warm hug: both her arms are around his neck, both his arms around her waist, their cheeks almost touching, both smiling. Full-length view, both faces visible.' },
    { id: 'd-sofa', who: 'duo', name: '🛋 On the sofa', aspect: '3:2', place: 'a cosy living room, warm lamp light in the evening', box: { A: [230, 180, 980, 600], M: [100, 430, 980, 840] },
      text: '{M} sits on a wide sofa, his legs in front of him, feet on the floor. {A} sits beside him, leaning on his side, her head on his shoulder, her legs tucked up on the sofa; his arm is around her shoulders. Seen from the front, both faces visible.' },
    { id: 'd-dance', who: 'duo', name: '💃 A dance', aspect: '2:3', place: 'a small bar at night, warm light', box: { A: [150, 120, 980, 560], M: [70, 400, 980, 860] },
      text: '{A} dances with {M}: one of his hands is on her waist, the other holds her raised hand, they look at each other and smile. Full-length view.' },
    { id: 'd-piggy', who: 'duo', name: '🐒 Piggyback', aspect: '2:3', place: 'a park path at golden hour', box: { A: [60, 300, 760, 760], M: [130, 250, 980, 740] },
      text: '{M} stands and carries {A} piggyback: she is on his back, her arms around his neck, one of her legs on each side of his waist, held by his hands under her knees, her face beside his. Both laugh. Full-length view.' },
    { id: 'd-table', who: 'duo', name: '☕ At a table', aspect: '3:2', place: 'a small café by the window, morning light', box: { A: [180, 60, 980, 480], M: [140, 520, 980, 940] },
      text: '{A} and {M} sit at a small table across from each other, {A} on the left, {M} on the right, two cups between them, their hands touching on the table; they look at each other and laugh. Waist-up view from the side.' },
    { id: 'g-sofa', who: 'girls', name: '🛋 The two on the sofa', aspect: '3:2', place: 'a cosy living room, warm lamp light in the evening', box: { A: [160, 120, 980, 540], B: [160, 470, 980, 890] },
      text: '{A} and {B} sit close together on a wide sofa under one blanket over their knees, shoulder to shoulder, laughing at the same joke, a mug in the hands of each. Seen from the front, both faces visible.' },
    { id: 'g-pov', who: 'girls', name: '👀 Across the table (your eyes)', aspect: '3:2', place: 'a small restaurant, candles, evening light', box: { A: [120, 60, 900, 480], B: [120, 520, 900, 940] },
      text: 'First-person view through the eyes of a man sitting at a small table. {A} on the left and {B} on the right sit across the table, lean on it towards the viewer and look straight at the camera, smiling. At the bottom edge of the frame only his own two hands are seen, resting around a cup; nothing else of him.' },
    { id: 't-bar', who: 'trio', name: '🍸 At the bar', aspect: '3:2', place: 'a bar counter in the evening, warm light, bottles on the shelves behind', box: { A: [130, 70, 980, 370], M: [80, 350, 980, 650], B: [140, 640, 980, 940] },
      text: 'Standing side by side at the counter: {A} on the left, {M} in the middle, {B} on the right, turned a little to one another, a glass in the hand of each. Waist-up view, all three faces visible.' },
    { id: 't-line', who: 'trio', name: '🧍 Side by side', aspect: '1:1', pose: 'trio', place: 'a plain dark grey photo studio', box: { A: [60, 80, 980, 400], M: [40, 340, 980, 660], B: [60, 600, 980, 920] },
      text: 'Standing close together, side by side, shoulder to shoulder, turned a little to the left: {A} on the left, {M} in the middle, {B} on the right, relaxed, the arms of the man around the women, nothing in front of the bodies. Full-length view, all three faces visible.' },
    { id: 't-sofa', who: 'trio', name: '🛋 A heap on the sofa', aspect: '3:2', place: 'a big soft sofa, warm evening light', box: { A: [230, 80, 980, 640], B: [180, 560, 980, 930], M: [60, 280, 980, 760] },
      text: 'A lazy friendly cuddle on a big sofa. {M} sits in the middle, leaning back, his legs in front of him, one arm around each of them. {A} leans on his chest from the left, her legs across his knees. {B} leans on his other side with her head on his shoulder and holds the hand of the first woman. All three faces visible.' },
    { id: 't-dance', who: 'trio', name: '💃 Dance, and she watches', aspect: '3:2', place: 'a small bar at night, warm light', box: { A: [100, 180, 980, 480], M: [60, 370, 980, 640], B: [160, 700, 980, 920] },
      text: 'In the foreground {A} dances with {M}: one of his hands is on her waist, the other holds her raised hand, they look at each other. In the background on the right {B} leans on the counter alone, a glass of wine in her hand, and watches them with a smile. Full-length view.' },
    { id: 't-piggy', who: 'trio', name: '🐒 Piggyback and a hug', aspect: '2:3', place: 'a street at golden hour', box: { A: [60, 420, 760, 800], B: [180, 560, 980, 960], M: [60, 200, 980, 640] },
      text: 'A tight laughing group hug. {M} stands and carries {A} piggyback: she is on his back, her arms around his neck, one of her legs on each side of his waist, her face beside his. {B} stands close at his side and hugs him, one arm around his waist. Full-length view, all three faces visible.' },
    { id: 't-film', who: 'trio', name: '🎬 Film night', aspect: '3:2', place: 'a dark living room, the soft light of a screen on their faces', box: { A: [230, 100, 980, 420], M: [140, 350, 980, 660], B: [230, 600, 980, 920] },
      text: 'They sit on a sofa under one big blanket and watch a film: {A} on the left leans on his shoulder, {M} in the middle holds a bowl of popcorn, {B} on the right reaches into the bowl and laughs. Seen from the front, all three faces visible.' },
  ];
  const WHO = { duo: ['A', 'M'], girls: ['A', 'B'], trio: ['A', 'B', 'M'] };   // the order of the references too
  const OWN = { duo: { aspect: '3:2' }, girls: { aspect: '3:2' }, trio: { aspect: '3:2' } };
  const of = who => PRESETS.filter(p => p.who === who), get = id => PRESETS.find(p => p.id === id);

  // what is seen of a woman at a glance: her hair sentence (and her ears or tail), not her whole looks
  function glance(c) {
    const s = String((c && c.looks) || '').replace(/\s+/g, ' ').match(/[^.!?]+[.!?]?/g) || [], hair = s.find(x => /hair|curls|braid|волосс/i.test(x)) || s[0] || '';
    const own = (_P.traitLine(c).match(/own body: ([^.]+)\./) || [])[1];   // cat ears, a tail
    return short(hair, 200) + (own ? '; ' + short(own, 160) : '');
  }
  const short = (t, n) => { const a = String(t || '').replace(/\s+/g, ' ').trim().replace(/\.$/, ''); return a.length <= n ? a : (a.slice(0, n).replace(/[,;][^,;]*$/, '') || a.slice(0, n)).slice(0, n); };
  // may this person be drawn in such a picture as dressed now? '' or why not
  function dressedOk(c, wear, ex) {
    if (!(Number(c && c.age) >= 18)) return `${(c && c.name) || 'Her'}: the card needs an adult age.`;
    if (ex && ok(wear)) return '';   // 18+ and his own PC: any clothes, or none
    const w = String(wear || c.appearance || ''); if (_P.nudity(w) || UNDER.test(w) || !_P.outfitDraft(c, w, {}).ok) return `${c.name} is not dressed for it: pictures of two or three are always dressed. Put something on her in the 👗 Wardrobe.`;
    return '';
  }
  // ---------- him ----------
  const ME = { wear: 'a plain charcoal henley shirt, dark blue jeans, brown leather shoes' };
  const meWord = o => (o && o.userSex === 'woman' ? 'woman' : 'man');
  function meDraft(o, redress, ex) {   // redress: from his present picture, only other clothes
    const sx = meWord(o), he = sx === 'man' ? 'He' : 'She', his = sx === 'man' ? 'his' : 'her', looks = short(o.userLooks, 400) || (sx === 'man' ? 'short dark hair, a friendly face' : 'shoulder-length dark hair, a friendly face'), wear = short(o.userWear, 250) || ME.wear;
    for (const t of [looks, wear]) if (!ok(t) || (!ex && (sexual(t) || _P.nudity(t) || UNDER.test(t)))) return { ok: false, why: 'Your appearance or clothes contain something that is not allowed here: an adult, dressed.' };
    const tail = `${he} stands relaxed, facing the camera, both arms hang loosely at ${his} sides, the whole body from head to shoes inside the frame, a calm friendly smile. Only ${he.toLowerCase()} is in the photo. Full-length studio portrait, plain dark navy background, soft even light, sharp detailed face with clear natural eyes, realistic photo, natural skin, no text, no watermark.`;
    return { ok: true, wear, looks, prompt: redress ? `The same adult ${sx} as in the reference image: keep exactly ${his} face, hair, skin and build. Now ${he.toLowerCase()} wears only a different outfit: ${wear}. ${tail}` : `Full-length studio portrait of one adult ${sx}, an invented person. Looks: ${looks}. ${he} wears ${wear}. ${tail}` };
  }
  // ---------- the prompt ----------
  // o: { preset | scene (his own words, English), who, A, B: { c, wear }, M: { userSex, userLooks, userWear }, place } → { ok, prompt: { klein, words }, aspect, people }
  function groupDraft(o) {
    const pr = o.preset ? get(o.preset) : null, who = pr ? pr.who : o.who, keys = WHO[who]; if (!keys) return { ok: false, why: 'Pick who is in the picture.' };
    const scene = pr ? pr.text : short(o.scene, 600); if (!scene) return { ok: false, why: 'Say what they do.' };
    const ex = !!o.explicit;
    for (const t of [scene, o.place || '']) { if (!ok(t)) return { ok: false, why: 'That is not allowed here.' }; if (!ex && (sexual(t) || _P.nudity(t))) return { ok: false, why: 'Intimate or bare pictures of two or three need 18+ on and ComfyUI on your PC. Say it another way, or change that in Settings.' }; }
    for (const k of keys) if (k !== 'M') { const why = dressedOk(o[k].c, o[k].wear, ex); if (why) return { ok: false, why }; }
    const m = meWord(o.M), mw = keys.includes('M') ? meDraft(o.M || {}, false, ex) : null; if (mw && !mw.ok) return mw;
    const wearOf = k => String((k === 'M' ? o.M && o.M.userWear : o[k].wear || o[k].c.appearance) || ''), scenic = ex && (sexual(scene) || _P.nudity(scene)), bareK = k => ex && (_P.nudity(wearOf(k)) || /\bnothing\b/i.test(wearOf(k)) || (scenic && !(k === 'M' ? o.M && o.M.set : o[k].set)));   // an intimate scene undresses everyone who has no clothes of his own for this photo
    const bare = ex && (scenic || sexual(o.place || '') || keys.some(bareK));   // an intimate picture: Qwen with the 18+ LoRAs
    const seen = k => k === 'M' ? (bareK('M') ? mw.looks : `${mw.looks}, wearing ${mw.wear}`) : bareK(k) ? glance(o[k].c) : `${glance(o[k].c)}; wearing ${short(o[k].wear || o[k].c.appearance, 320).replace(/^(An?|The) /, x => x.toLowerCase())}`, noun = k => (k === 'M' ? m : 'woman');
    const build = klein => {
      const ref = i => (klein ? `<ref_image_${i}>` : `image ${i + 1}`), box = klein && pr && pr.box, order = box ? Object.keys(pr.box) : [], said = new Set();
      const name = k => { const i = keys.indexOf(k), tag = box ? ` <obj_${order.indexOf(k) + 1}>` : ''; if (said.has(k)) return `the ${noun(k)} from ${ref(i)}`; said.add(k); return `the ${noun(k)}${tag} from ${ref(i)} (${seen(k)})`; };
      const names = pr ? [] : keys.map(k => name(k).replace(/^the/, k === 'M' ? 'He is the' : `${o[k].c.name} is the`) + '.');
      let text = scene.replace(/\{([ABM])\}/g, (_, k) => name(k)).replace(/(^|[.:!?] )the /g, (x, a) => a + (a === ': ' ? 'the ' : 'The '));
      const n = keys.length === 2 ? 'two' : 'three', pov = o.preset === 'g-pov';
      const nk = k => (k === 'M' ? 'He' : o[k].c.name), nakedLine = bare ? keys.filter(bareK).map(k => `${nk(k)} is completely naked, no clothes at all, nothing from the reference picture is worn: ${k === 'M' ? 'natural anatomically correct male genitals (penis), no vagina' : 'bare breasts with natural nipples, natural anatomically correct female genitals (vagina)'}.`).join(' ') + (keys.includes('M') ? ` Exactly ${keys.length - 1} ${keys.length > 2 ? 'women' : 'woman'} and one man: only the man has a penis, the ${keys.length > 2 ? 'women have' : 'woman has'} a vagina and no penis.` : ' Both are women: nobody has a penis.') : '';
      text = `One photo of exactly ${n} adult people${bare ? ', as the scene says' : ', all dressed'}${pov ? ' (besides the hands of the viewer)' : ''}. ${names.concat(text, nakedLine).filter(Boolean).join(' ')} Place: ${short(o.place, 160) || (pr && pr.place) || 'a cosy place, warm light'}. ` +
        (bare ? "Each reference image is a portrait: take only that person's face, hair and skin colour from it, and never mix the people. Their bodies, poses, clothes and the place are NOT in the references: draw them as the scene says, a natural adult body for each. Every person appears exactly once, nobody is copied or doubled; cat ears and a tail belong only to the person whose line names them. " : "Keep each person's face, hair, skin, build and clothes exactly as in their own reference image and never mix them. The references show only who they are: the poses and the place are new. ") +
        'Every body is whole: the legs join the hips under the same chest, two arms and two legs each, every arm and leg clearly belongs to one body, hands with five fingers. Candid realistic photo, natural skin, every face sharp, no text, no watermark.';
      return box ? text + ' ' + JSON.stringify(order.map((k, i) => ({ id: 'obj_' + (i + 1), bbox: pr.box[k], desc: k === 'M' ? m : 'woman, ' + short(glance(o[k].c), 70) }))) : text;
    };
    // 0.26.19 (docs/GROUP-18-LAB.md sections 8, 9): a naked trio standing side by side is drawn on a neutral pose picture (three colour-coded mannequins made for this) plus one sheet of their faces:
    // Qwen builds the picture on image 1, so the bodies, their sizes and the places of the sexes come from it, and each person's own anatomy is not mixed. Left to right: A, M, B
    const posed = !!(pr && pr.pose && bare && keys.length === 3), sheet = ['A', 'M', 'B'];
    const posedWords = () => {
      const nm = k => (k === 'M' ? 'the man' : o[k].c.name), look = k => (k === 'M' ? mw.looks : glance(o[k].c));
      return `Redraw image 1 as a real photograph of three real adult people standing close together, in exactly the same arrangement, camera angle and poses as the three mannequins. The pink mannequin is ${nm('A')} (left), the blue mannequin is the man (middle), the green mannequin is ${nm('B')} (right). ` +
        'Full-length photo: the whole bodies of all three, from the head to the bare feet, are inside the frame, and each person has exactly the same size and position in the frame as her or his mannequin, with empty space around them. ' +
        `Plain dark studio background. Nobody is colored; skin is natural. Image 2 is a reference sheet with three real adults, left to right: ${sheet.map(k => nm(k) + ' (' + short(look(k), 340) + ')').join('; ')}. ` +
        "Keep each person's face, hair and body type from image 2, and never mix the people. Cat ears and a tail belong only to the person whose line names them. " +
        'All three are completely naked, adults, photorealistic photo, natural skin, natural anatomically correct genitals for each person\'s own sex: the women have female anatomy only, the man has male anatomy only, no mixing.';
    };
    return { ok: true, nude: bare, male: bare && keys.includes('M'), solo: keys.length > 2, prompt: { klein: build(true), words: posed ? posedWords() : build(false) }, pose: posed ? pr.pose : '', sheet: posed ? sheet : null, aspect: pr ? pr.aspect : OWN[who].aspect, people: keys, title: pr ? pr.name : '' };
  }
  // «As in the chat»: one short call reads the scene of the last lines
  function sceneAsk(names, lines, lang, ex) {
    return [{ role: 'system', content: `You describe one candid photo of exactly these adult people together: ${names.join(', ')}. Use ONLY what the last lines of the chat say about where they are and what they do; ${ex ? 'if the lines are intimate or undressed, describe that moment plainly and concretely (who is where, whose hands are where, who is bare), all of them adults.' : 'if the lines are explicit or undressed, choose an ordinary dressed moment from before or after instead.'} Never mention clothes or nudity. Answer with JSON only: {"scene": 2-3 plain English sentences (at most 80 words): who is where (left, middle, right, sitting, standing), what each one does with the hands, who looks at whom; call each person by name (the man is "the man"; never a bare "he" or "she"), "place": one short English phrase, the place and the light, "caption": one short sentence in ${lang || 'the language of the chat'}, like a caption in a shared album}.` },
      { role: 'user', content: 'The last lines:\n' + lines }];
  }
  function parseScene(raw, ex) {
    const m = String(raw || '').match(/\{[\s\S]*\}/); if (!m) return null;
    try { const j = JSON.parse(m[0]), s = k => (typeof j[k] === 'string' ? j[k].replace(/\s+/g, ' ').trim() : ''), r = { scene: s('scene').slice(0, 600), place: s('place').slice(0, 160), caption: s('caption').slice(0, 200) };
      for (const k of Object.keys(r)) if (r[k] && (!ok(r[k]) || (!ex && (sexual(r[k]) || _P.nudity(r[k]))))) r[k] = ''; return r.scene ? r : null; } catch (e) { return null; }
  }
  // «Pose from a picture»: a vision model reads only the arrangement of the people in a picture he gives; the faces, hair and clothes are never taken
  function poseAsk(cast) {   // cast: [{ k: 'A' | 'B' | 'M', sex: 'woman' | 'man' }] in the order of the references
    const who = cast.map(x => `{${x.k}} a ${x.sex}`).join(', ');
    return 'You read the POSE of the people in a picture so that other, invented adults can be drawn in the same pose. The cast: ' + who + '. Give each cast member a person of the picture (by sex and place; if two fit, the left one first). ' +
      'If the picture shows fewer people than the cast, the rest of the cast stand or sit a little aside, relaxed, and look on; if it shows more, ignore the extra ones. ' +
      'Describe ONLY bodies and their arrangement: standing, sitting, kneeling, lying, bending, who is where, who touches whom and how, whose hands and legs are where, who faces whom, the camera angle, and (briefly) the place. ' +
      'Never describe faces, hair, skin, clothes, tattoos or anything that identifies a person, and never name anybody. Write the cast as {A}, {B}, {M}, as given. ' +
      'Answer with JSON only: {"scene": 1 to 4 plain English sentences (at most 90 words), "place": a few words or "", "explicit": true if the picture shows nudity or sexual content, "minor": true if anyone in it may be under 18}. If you cannot see a picture, answer {"scene": ""}.';
  }
  function parsePose(raw, keys) {
    const m = String(raw || '').match(/\{[\s\S]*\}/); if (!m) return null;
    try { const j = JSON.parse(m[0]), t = k => (typeof j[k] === 'string' ? j[k].replace(/\s+/g, ' ').trim() : '');
      const r = { scene: t('scene').slice(0, 600), place: t('place').slice(0, 160), explicit: !!j.explicit, minor: !!j.minor };
      if (!r.scene || r.minor || !ok(r.scene) || !ok(r.place)) return null;
      const present = new Set((r.scene.match(/\{([ABM])\}/g) || []).map(x => x[1])); if (!keys.every(k => present.has(k))) return null;   // everybody of the cast must be placed
      return r; } catch (e) { return null; }
  }
  return { PRESETS, WHO, of, get, glance, dressedOk, meDraft, groupDraft, sceneAsk, parseScene, poseAsk, parsePose, ME };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = GroupPics;
