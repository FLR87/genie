# HISTORY — Genie (newest first)

## 0.28.4 — She stops counting his absence (main 0.27.7, ported to exp/group-18-fix; pictures untouched)
- Owner: she writes at the moment the app opens, about how long he has not written, and it is incoherent; it puts him off coming back.
- Cause: `run('open')` fired after 6 h with no switch in Settings. The model was told to mention «how long he was away» without being given the number, and also got `Shape.GOON` («go on with your last reply»). `gapLine` put the number of hours or days into his next message.
- Now: off by default for everyone (new key `greetsOnOpen`, the old `writesFirst` is ignored), with a switch in Settings. If on: a plain hello, no `GOON`. `gapLine` gives no number and forbids mentioning the absence.
- Tested on the code only, not on a live model.

## 0.28.3 — «Side by side» with the LoRAs of a pair, a test switch (branch exp/group-18-fix, not on main)
- The owner's lead: pairs work, look at how they are made. A pair with a man uses the couple LoRA (trained on both bodies together) plus a little of the male one and NO female LoRA; the trio used female + male over the whole frame, and those fight over every body.
- Picture settings → «Side by side» of three, 18+ → «One step with the LoRAs of a pair (test)» (`poseSplit: 'pair'`). Off by default, not tried on a real picture yet.

## 0.28.2 — two steps are off by default (branch exp/group-18-fix, not on main)
- The owner's 5 pictures of 0.28.1: 0 of 5 clean. The two-step way is dropped (`poseSplit` now `no`); the switch stays for the lab. Details: docs/GROUP-18-LAB.md section 11.

## 0.28.1 — «Side by side» in two steps (branch exp/group-18-fix, not on main)
- Why: the dressed control series (no 18+ LoRA) kept ears and tail on Mia 10 of 10; the owner's first 3 naked pictures (0.28.0, both LoRAs over the whole frame) had mixed anatomy on the man 3 of 3 and ears on the wrong woman 2 of 3. Three pictures: a hint, not statistics.
- Picture settings: «Side by side» of three, 18+ (`st.poseSplit`, default `yes`). Two steps: the first pass on the mannequin picture carries no body LoRA (`split` through `draw` / `comfyImageGen` / `comfyWorkflow`), then `comfyAnatomyPass` adds each LoRA inside its own person's zone. `no` = one step, exactly as before. Other presets are untouched.
- When the second step cannot run, the caption says so, so that such a picture is not counted as a result.
- NOT tried on a real picture yet. Known risks: the first step may give doll-like bodies, and the women's pass was never proven.

## 0.28.0 — main (0.27.6) merged into the group 18+ branch (branch exp/group-18-fix, not on main)
- Only a merge: the trio code of 0.26.12-0.26.19 plus everything main got in 0.27.x. No change to the picture pipeline.
- Lab note (docs/GROUP-18-LAB.md section 10): dressed control series, 10 seeds each: colour mannequin 9/10 clean, depth ControlNet instead of it 3/10; LoRA per mask by hooks fails on the GGUF model.

## 0.27.6 — Astra went in circles
- Owner: Astra got stuck when he tried to tell her something. `Shape.unrepeat` looked for repeated sentences only inside "quotes" and *actions*; Astra speaks in plain dialogue, so nothing of hers was ever cut. It now checks plain speech too.
- `Shape.stuck` told her to drop a word as worn out in the middle of his own story about it: only his very last message was spared. Now the words of his last ten messages are.
- Seen, not changed: `Shape.heart` fires on a light story that names two of wife / money / work; `closeScene` fires on talk about a picture of a kiss; both switch off Astra's conversational tail. «Auto» length allows 70 words after a short message.
- Tested on the code only, not on a live model.

## 0.26.19 — a naked trio side by side is drawn on a neutral pose picture (branch exp/group-18-fix, not on main)
- New trio preset «🧍 Side by side» (`t-line`, 1:1, `pose: 'trio'`). Dressed (or without 18+ and ComfyUI) it is an ordinary Klein preset. Naked with 18+ on ComfyUI, `GroupPics.groupDraft` returns `pose: 'trio'`, `sheet: ['A','M','B']` and the lab prompt (docs/GROUP-18-LAB.md section 9): «Redraw image 1 as a real photograph … the same arrangement as the three mannequins … the whole bodies from the head to the bare feet inside the frame …».
- `assets/pose-trio.jpg` (my own Blender mannequin trio, inlined by `build.js` as `POSES.trio`) is image 1; `ui-group.js` builds one 1536×512 sheet of the three face portraits (left to right: A, M, B) as image 2 (`faceSheet`). The first pass: Qwen + female LoRA 0.6 (`COMFY.poseBody`) + male LoRA 0.5, «mannequin, plastic, colored skin» in the negative, 1024×1024 (`posed` flag through `comfyImageGen` / `comfyWorkflow`).
- A picture drawn this way (`p.posed`) gets no automatic anatomy pass (the second pass spoiled good pictures in the lab); «🔧 Fix the groin» stays on request.
- Other presets, naked or not, are untouched. Lab: 4 of 4 clean with the framing sentence on two seeds of the old and of the new mannequin; not yet seen through the app on his PC.
- Tests 206/206; `ui.group` ok (new: the naked preset sends the pose picture and the sheet), `ui.fix` ok.

## Lab note (no build change): own mannequin trio from Blender
- `assets/pose-trio.png` (1024×1024, made in Blender 5.3 from primitives with the Skin modifier, so no licence question; the owner's `.blend` is `genie-pose-trio.blend` in his `genie-lab-out`): three stylized colour-coded figures, the man (blue) in the middle, Marisol (pink) left, Mia (green) right, the group turned ~25°, arms behind or at the sides, nothing in front of the bodies.
- Used as image1 with a face collage as image2 (the `iso45` graph with the camera text changed to 25°), male LoRA 0.5. Without a framing sentence: seed 1 fine but too close, seed 2 had male parts on both women. With the sentence «Full-length photo: the whole bodies of all three, from the head to the bare feet, are inside the frame, and each person has exactly the same size and position in the frame as her or his mannequin, with empty space around them.» both seeds gave a clean full-length trio (`mq3F_A_s1`, `mq3F_A_s2`). Two seeds: a hypothesis. Next (0.26.19): the app builds the collage and sends pose + collage + this prompt as the first pass.

## 0.26.18 — the crop pass is a repair on request (branch exp/group-18-fix, not on main)
- Lab (docs/GROUP-18-LAB.md section 8): the crop pass redraws, it does not repair, and it spoiled a good picture. So `Pictures.comfyAnatomyPass` runs it only with `o.repair`; the automatic pass after a picture of three stays the one-graph man's pass of 0.26.13.
- New button «🔧 Fix the groin» in the full-screen viewer (`src/ui-fix.js`), only for a group picture with a naked man and 18+ on ComfyUI: the picture is made a PNG with sides of 16, `comfyAnatomyPass` with `{ man: true, repair: true }` (about three minutes), the result replaces the picture; «↩ As it was» takes it back, pressing again gives another try (new seed).
- Next (0.26.19): the neutral pose picture as image1 plus a face collage as image2, the first pass with the male LoRA at 0.5 (lab: a clean trio 2 of 2). Open: a clean mannequin source for the public repo (Blender).
- Tests 205/205; `tests/ui.fix.js` ok (new: the button shows only with 18+ and a naked man in a group).

## 0.26.17 — crop pass: paste mask fixed, zone stretched upwards (branch exp/group-18-fix, not on main)
- Real bug found on the owner's picture (ComfyUI `prompt_id` of a crop pass): the redraw was good, but the paste mask came from the OLD drawing, so a new member reaching beyond it was cut (a glans on top, the shaft missing). Now the zone is also found on the NEW crop with the same SAM graph, and the two masks are united (`GroinCrop.manPass`).
- Owner's eye: a man's member root sits at the women's mound level, above where his legs part, and SAM marks the lower part. The zone (box and mask) is stretched upwards by `CROP.up` = 25 % of its height (`GroinCrop.stretchUp`). Not proven to help on its own.
- Lab result, 3 pictures, one seed each (docs/GROUP-18-LAB.md section 8): the crop pass does not repair, it redraws. On a good first pass (`r25_A_s2`, short relaxed member) it made things WORSE (half-erect, shifted); on the hard picture it gave a round bulb with a small tip. So it should not run on a good first pass; the first pass on a neutral pose picture with the male LoRA at 0.5 gave a clean trio 2 of 2.
- Tests 205/205 (new: `stretchUp`).

## 0.26.16 — the man's groin redrawn on a crop lifted to ~1024 px (branch exp/group-18-fix, not on main)
- Lab finding (docs/GROUP-18-LAB.md): a crop of the groin lifted 4x gives clearly better skin and anatomy than a pass over the whole picture. Now in the app: `src/pictures-crop.js` (`GroinCrop`).
- Flow of `Pictures.comfyAnatomyPass` with a man: the women's pass as before (one graph, SEXGOD only) → `GroinCrop.manPass`: SAM 3.1 marks the man's groin zone (`zoneMaskWorkflow`: his crotch/penis spots inside his own mask minus the women, breasts and nipples out, grown and feathered like the zone pass) → the box of that mask, made square (×1.8, at least 288 px, kept inside the picture), is cut out and lifted to 1024 → one male pass (`zoneWorkflow` with `crop: true`: Qwen edit + his LoRA 0.7, 8 steps, colours matched to the crop) → scaled back and pasted on a canvas through the same feathered mask, so every pixel outside the zone stays as drawn.
- Falls back to the old one-graph man's pass when there is no canvas (Node) or no zone was found. Not done in the crop: the «difference zone» (a member drawn far from the groin is not replaced by this path).
- Not tried on a real picture yet (no ComfyUI in the build session): to test on the owner's PC with the 0.26.16 test build.
- Tests 204/204 (new: mask graph, crop graph, box and square).

## 0.26.15 — the man's member drawn «as the camera sees it» + a wider feather (branch exp/group-18-fix, not on main)
- Owner's diagnosis of the failed drawings: the model draws the member as if viewed from BELOW, turned 180° around its axis (glans seen from the wrong side) and hanging under the scrotum. `ZONE.sayMan` now names the camera (waist height, never below), the order of the parts (the penis lies in front of the scrotum, on top of it, starting at the pubic hair) and the side that faces the camera (back of the shaft; glans a smooth dome, no underside, no frenulum). `ZONE.noMan` lists the opposite wording.
- Lab (groin crop 256→1024, male LoRA 0.7): the old «hanging in front» wording put the member under the scrotum in 3 of 4 seeds; the new one in front of/on the scrotum in 4 of 4. On the side-by-side picture the app graph now gives a short member on top of the scrotum, normal proportions; the glans is still sometimes odd (a split-looking slit).
- NOTE: with Lightning (cfg 1) the negative prompt is practically ignored, so every instruction that matters must be in the positive prompt.
- A second, wider blur of the zone masks (`bl2_*`, radius 31, sigma 10 — ImageBlur sigma max is 10) to soften the seam on skin.
- Open: a picture where the pose reference itself drew a brown rod (angled trio): the rod stays or the model extends it sideways (a «remove any rod» sentence made it draw a long member toward the neighbour's hip) — fix at the source (pose reference) or with a groin crop redraw at 4× pixel density; the faint ghost disc of the old cap on a neighbour's hip is still there on that picture.

## 0.26.14 — the anatomy pass at an angle: no zone on breasts, colours match, a stray member is replaced (branch exp/group-18-fix, not on main)
- Found on a three-quarter (about 45°) trio rendered on the owner's PC from a mannequin pose turned by Qwen: at an angle the model draws the man's member far from the groin (a brown rod over a neighbour's hip, or a rounded mound with nothing) and the first anatomy pass left a ghost of the rod, repainted a woman's breast (SAM's «crotch» landed on it) and pasted a member whose pink was out of tune with the skin.
- Breasts and nipples (SAM «breast:6», «nipple:6» on the drawn picture, grown 12 px) are subtracted from both zones (`bm`, `zb_W`, `zb_M`).
- Colour: each pass goes through core `ColorTransfer` (`reinhard_lab`, reference = the drawn picture) before it is pasted (`cm_F`, `cm_M`). `wavelet` was tried first and rejected: it copies the old member's colour into the new zone as a ghost. Off when ComfyUI has no such node.
- The man's zone also takes what the new drawing changed near the groin spots: `|old − new|` (ImageBlend difference → red channel → threshold 0.08 → eroded 4 → grown 28) times the groin spots grown by 240 px (`df_M … chg_M`, `zu_M`). That replaces a member drawn outside the groin zone. Off when ComfyUI lacks `ImageBlend` «difference» or `ThresholdMask`.
- Tests 203/203 (new: breast subtraction, colour nodes, difference zone, variants without extras).
- Still open: the member the pose reference draws erect while the prompt asks for a flaccid one; strongly overlapping bodies; a faint edge of the old member can stay at the border of the difference zone.

## 0.26.13 — three adults in 18+: anatomy fixed one person at a time (branch exp/group-18-fix, not on main)
- After an explicit picture of THREE adults is drawn on the owner's ComfyUI, `Pictures.comfyAnatomyPass` runs one more graph (`zoneWorkflow`): an edit pass for the women with only the female LoRA, an edit pass for the man with only the male LoRA (both 0.9, same Qwen Image Edit 2511 + Lightning), and then only the small groin zone of each is pasted back. Every other pixel (faces, hands, hair, tails) stays exactly as it was drawn; on the owner's test picture 2.9 % of the frame changed and nothing above the waist.
- Why: the body LoRAs act on the whole image, so the female and the male concept bleed onto every body (a woman's mound above a man's penis). A full-image repair pass fixes the groin but redraws every face (tried, rejected). See `docs/GROUP-18-LAB.md`.
- The zones come from SAM 3.1 inside the same graph: «crotch» and «penis» spots on the drawn picture and on each pass (the new anatomy may reach beyond the old one), each inside that person's own mask («woman», «man»), with the other people taken out of the mask (SAM's masks run a little into a neighbour: a spot on a breast was pasted before this). Grown by 36 px, blurred, pasted women first, then the man. An empty detection gives an empty mask, so nothing is pasted and nothing fails.
- Quiet fallbacks: without SAM 3.1, without the 2511 body LoRAs, with a size that is not a multiple of 16, or on any error the picture stays as drawn. Only trios (`p.solo`), only the owner's own ComfyUI (the explicit picture never leaves the PC), not when a picture is resumed after a reload.
- `pictures.js`: `ZONE`, `pngSize`, `zoneWorkflow`, `comfyAnatomyPass`; `ui-pics.js`: `U.pics.anatomy`; `ui-photo.js`: the step «Fixing the anatomy of each one…» after the draw. Tests: graph links, one LoRA per pass, zone logic, women only / man only / nobody, plain settings without Lightning (202/202).
- Checked on the owner's PC with the graph the code builds (final settings): the hybrid picture and the standing trio `pose_sbs` each end with exactly one natural penis on the man, faces and everything above the waist identical, only the groin zones changed (3.5 % and 1.5 % of the frame).
- Man's pass lessons: the first prompt («natural penis hanging», 0.9) drew only a scrotum on the standing trio (an earlier note here called that fine: it was not). A «clearly visible penis» prompt at 0.85 to 1.2 gave a visible penis but about half the seeds drew TWO. Final: male LoRA 0.7 (`ZONE.strengthMan`) + «exactly one flaccid penis…» + negative «two penises, double penis…»: 4 of 4 seeds single on `pose_sbs`. SAM cannot count penises (a single one also gave two boxes), so there is no automatic check: a rare double is fixed by regenerating.
- Not done: the women's pass on a picture where their groin is visibly wrong (not available yet); colour match at the seam; poses where people overlap strongly (masks may merge); ControlNet is not in the app.

## 2026-12-24 — lab notes: three adults in 18+ (branch exp/group-18-fix, docs only)
- New `docs/GROUP-18-LAB.md`: root causes (stacked LoRAs, bare pronouns, LoRAs acting on the whole image, reference leaks), the working per-person pass with a paste-back, ControlNet (canny) for pose, what failed, and the plan for B2. No code change, no build bump.

## 0.26.12 — three adults in 18+: cleaner stack (branch exp/group-18-fix, not on main)
- Found from the PNG metadata of the failed pictures (ComfyUI keeps the workflow in the file): Qwen Image Edit 2511 Q4_K_M + Lightning 8 + THREE body LoRAs (SEXGOD 2511 0.5, the old 2509 `qwen-image-edit-plus-nsfw-lora` 0.5, penis_v2 0.4). The 2509 LoRA fought the 2511 ones: painted skin, a doubled man, fused hands.
- `comfyDetect`: when any body LoRA has «2511» in its name, only those are used (the old one stays on disk, untouched).
- Strengths in a group with a man: body 0.7 (`COMFY.groupBody`), male 0.5 (`COMFY.groupMale`); pairs and solo unchanged.
- Qwen group prompt (bare only; the dressed Klein prompt is unchanged): «Every person appears exactly once, nobody is copied or doubled; cat ears and a tail belong only to the person whose line names them.»
- `sceneAsk`: «never a bare he or she, the man is the man» (the old scenes said «above he», «he's torso»).
- Lab (ComfyUI, same seed, `output/genie-lab/g18_v1..v3`): v1 = old LoRA out only, v2 = + clean scene text, v3 = v2 without Lightning (24 steps, cfg 3). v2 was clean: three whole people, five fingers; one leak left (Mia's tail also on Marisol).

## 0.26.11 — «Draw all missing» in the wardrobe
- One button at the top of the slot list draws every slot that has no picture (Usual and, with 18+ and ComfyUI, Naked too): for slots queued while ComfyUI was off, or never drawn. One after another in the picture queue, with a counter; an error (e.g. ComfyUI off) stops it with the reason and loses nothing; the button counts what is left. Only slots with no picture: redrawing old poses stays a separate button.

## 0.26.10 — «#In bed» filled in for both twins
- Owner: the sister too, and the section itself should be properly filled. Both cards share one full section (3-6 sentences of concrete touch; every reply moves on; she takes the lead as often as she follows; her own pleasure shows; a scene has a shape from undressing to lying close; no mood questions, stop words, «no hurry», no question at the end; both twins act together) plus a line of their own: Kira low and exact with soft orders, Lara eager and loud. The short 0.26.9 section in a saved card is replaced once (`migrateTwinText`). Real chat model, same prompt for both: Kira «look at me, do not finish without me», Lara «do not you dare stop».

## 0.26.9 — Lara stays in the scene
- Owner's export: mid-act Lara kept turning to «you hold something heavy, what is it?», «is it a game?», «tell me when it is close», «I will slow down», though he said twice that nothing was wrong. Rule moved from the 1000-char directive into a backstory section «#In bed»: every reply does a new physical thing and what he asked, at once; never asks how he feels, what is on his mind, whether he is sure; no stop words, no «no hurry», no turning to his day; stops only if he is plainly sad or says stop. Directive keeps one line pointing to it. Also her Ukrainian greeting still said «Я Зара» (the rename only touched Latin text): now «Я Лара» (a chat that already has the old greeting keeps it). Saved cards migrate once. Checked once with the real chat model: «сядь на край крісла» → she sits and spreads her legs, no mood question.

## 0.26.8 — closeness, not cuddles
- Owner clarified 0.26.7: «as cats» meant they seek closeness with the player, climb on him everywhere and talk in hints and double meanings, flirty, everything «in that direction» — not tender cat affection. «Her touch» and its directive line are rewritten: always on him, hands wandering, every harmless word has a second layer, any topic turned toward bed with a straight face; escalates when he answers in kind, keeps flirting when he does not; quieter when he is tired; still no ears, tail or meowing. A saved 0.26.7 card gets the new text once (`migrateTwinText`). Real chat model: Lara sits on his lap at «it is hot in here»; Kira steers the evening toward «one concrete idea».

## 0.26.7 — the twins are affectionate like cats
- Owner: when they are playing around they should come to him themselves and show affection everywhere, so it is easy to be close to them. New backstory section «Her touch»: climbs onto his lap, leans on him, nuzzles, rubs against him, curls up on his chest, wraps her legs round him, keeps a hand on him; quieter when he is tired. A woman, not a pet: no ears, no tail, no meowing. One line in the directive. To fit the 1000-char limit the directive got shorter (small-talk length line, no-props line, closing line). Saved cards get both pieces once (`migrateTwinText`, appended only where it fits). Real chat model: Lara sits down close, head on his shoulder, hand on his chest.
## 0.26.6 — default player photo
- Together starts with a built-in full-length reference for men. Saved avatars keep priority and the default can be selected again.

## 0.26.5 — the twins stop stalling
- Owner's chat export: in a sexual scene Kira and Lara kept teasing, repeating «one condition: tell me the word», «my turn is coming», «no hurry» and never did anything. Cause was my own card text («enjoys making him wait», «one thing per reply», slow-burn tone) plus the model's habit to loop a safe-word offer. Directive now: in a sexual scene (18+ on) every reply does a new concrete physical thing at once; no safe-word offers, no «no hurry», no standing by; both twins act together. «Makes him wait» is gone from the backstory and key memories; each has an Example 5 that acts. A saved card gets the new text once (`migrateTwinText`, only where the old default is still there); directive shortened to stay under the 1000-char limit. Checked once with the real chat model: Kira now acts in the first reply.

## 0.26.4 — «Naked» kept the bikini of the reference
- Owner: the Naked slot of Kira showed the black bikini. Tested the real app against his ComfyUI (Playwright through the proxy): the same prompt sometimes took the top off but kept the bottoms, sometimes nothing. The base reference of every character is in a bikini, so the naked prompt now says «Take off everything the reference picture shows: no bikini top, no bikini bottoms, no underwear, no swimwear, no straps». 6 of 6 real draws (Kira, Lara, several seeds) came out bare after it.

## 0.26.3 — faces of Kira and Lara redrawn
- The 0.26.2 faces were a blown-up crop of the full-length picture: eyes were broken. Now each face is a real close-up portrait (Klein, full-length picture as the reference, 1024px, scaled to 512). The full-length references are unchanged; a face there is small, «Improve» in the app can sharpen it.

## 0.26.2 — default faces of Kira and Lara
- Drawn on the owner's ComfyUI (FLUX 3 Klein, the app's own `faceDraft`, same seed for both so they look like sisters): `assets/kira-ref.jpg`, `kira-face.jpg`, `lara-ref.jpg`, `lara-face.jpg`; `build.js` inlines them like the others.

## 0.26.1 — Zara is Lara
- Owner renamed the second twin. Id `zara` → `lara`, card text and files updated; a saved Zara is migrated once in `ui.js` (`migrateZara`: card, id, her `genie.*.zara` keys, active).

## 0.26.0 — twins: Kira and Zara
- Owner asked for two built-in characters: identical-looking twins, stunning, flirty on the edge, easy to be with but not yes-women, proactive without errands (no «sit down / tell me / play cards»), no lore props that cheap models grab. `src/character-twins.js`: Kira (slow, low voice, aims every word) and Zara (quick, bright, says it first); same face, told apart by hair (long straight vs shoulder waves) and the beauty mark (left / right eye); 5 outfits each (day, evening, morning, silk, lace). Boldness 6 (under the 7 that swaps the rule line), sensuality 8.
- They move in once like the others (flags `genie.kira`, `genie.zara`). No avatar files yet: `build.js` skips missing ones, slots show the first letter, `ui.js` «Bring back» no longer needs `AVATARS[id]`; the owner draws their faces in the app.

## 0.25.10 — taking a layer off really takes it off
- Owner: «when you take something off, it does not come off, or mixes with what is worn now». Found: a piece like «burgundy slip thongs under a white silk robe» was one piece, so `[off: robe]` removed the thongs too, and a text cut to «… thongs under» made the picture model draw something over them (an open white robe on his screenshot).
- `parsePieces` splits at under / over / beneath / on top of (and під / поверх), so a layer comes off alone; `dressText` drops a dangling «under»; outfit and photo prompts say «Nothing else is worn: no robe, jacket, coat, cardigan, shirt or any other garment that is not listed, even if the reference shows one».

## 0.25.9 — false alarms of the safety stop, and it says why
- Owner: Mia's reply to «ти дуже сексуально виглядаєш у ній» was stopped. The reply is thrown away, so the cause was not visible. The stop now shows what stopped it (`checkText().hit`: the words with a few letters around them), e.g. «Stopped by: «sexy» + «teen»».
- Two false alarms fixed without letting any real age through: «3 години» (hours) matched the Russian «год» (year) in the age pattern, now `год`/`года` only as a whole word; «цілу ніч» (a whole night) matched the kiss word «цілу», now only «цілую/цілує/цілуй/цілув…». Ages (15 років, 16 years old, 14 лет, 1 год), child words and the hard bans are unchanged and tested.

## 0.25.8 — Jin's starter outfits
- Owner: Jin had no wardrobe presets. Five, in the style of Mia's: Lamp-lit evening (teal velvet wrap dress), Bazaar day, Tea at the window (his shirt), Midnight silk (burgundy slip), Quiet lace (black lace set under an open silk gown: the candid one, drawn only as her outfit, nothing explicit). They are added once to the wardrobe she already has (flag `genie.jinOutfits`, by name, nothing of his touched); a new or reset Jin starts with them.

## 0.25.7 (note) — rule change in docs/GROUP.md
- Owner: pictures he picks himself for reading may go to his chosen vision model; drawn explicit results still never go to a cloud model.

## 0.25.7 — Together: the pose from a picture
- Owner idea: feed ComfyUI a pose from a picture, not the people in it. 📎 next to the list of poses: pick a picture, the same vision model that reads shown pictures (`eyesModel`, OpenRouter by default) answers who is where, who touches whom, whose hands are where; never faces, hair, clothes. The cast ({A} {B} {M}) is given to it: fewer people in the picture → the rest stand aside and look on, more → extras are ignored. The text lands in «My words» to change, then the usual draw. No new ComfyUI nodes.
- Gates: minors → refused; an intimate picture needs 18+ and ComfyUI (as the intimate group picture itself); the safety text check runs on the answer. Next if the words are not exact enough: OpenPose skeleton + ControlNet (needs nodes on his PC).

## 0.25.6 — which engine drew a group picture
- Owner suspected a Klein picture with three male bodies. A group picture now shows under it which model drew it (FLUX 3 Klein or Qwen Image Edit), so the guess is not needed. Intimate pictures are meant to go to Qwen only (`nude` never goes to Klein).

## 0.25.5 — Together: a list of poses, right bodies
- Owner: «What they do» is one tidy list (As in the chat / Ready poses / My words) instead of a wall of buttons.
- Owner: an intimate trio came out with three male bodies. Cause: a picture with a man took the female anatomy LoRAs out and the male LoRA (0.9) ruled all three. For groups the female LoRA stays, the male one is 0.4, couple LoRA off (`group` through `draw` → `comfyWorkflow`); the prompt also says exactly how many women and one man, and who has what.

## 0.25.4 — intimate group pictures: portraits as references
- Owner's test: Qwen copied the standing pose and clothes of the three full-length references (only he came out bare). For an intimate picture the references are now head-and-shoulders portraits cut from the references (no dressing step), and the prompt says bodies, poses and clothes are not in them. Next if still bad: face redraw in a second pass; a Klein LoRA (owner looks for one).

## 0.25.3 — intimate group picture names who is naked
- Owner's first try («all 3 having sex», everybody «naked») came out as a dressed standing trio in the clothes of the reference pictures. The prompt now says per person that she/he is completely naked, nothing from the reference is worn, with the anatomy named; an intimate scene undresses everyone who has no clothes typed for this photo.

## 0.25.2 — intimate pictures of two and three (18+)
- Owner: the red «Pictures of two or three are always dressed and not explicit» is gone. With 18+ on **and** ComfyUI (`Pictures.explicitOk`) the scene, the place and the clothes of Together may be intimate or bare. Without that, a refusal says what is needed.
- An intimate picture goes to Qwen Image Edit with the 18+ LoRAs (`nude`/`male`; for three people `solo` keeps the couple LoRA off), never to Klein. Bare people take their ordinary reference (her face picture, his avatar) instead of a dressed look. «As in the chat» may now read an intimate scene.
- Hard bans are unchanged and checked first, always: minors, real people, non-consent, bestiality, incest. `HARD` now also catches «rapes», «rapist».
- Ordinary Together pictures stay dressed, on Klein.

## 0.25.1 — clothes for one photo
- Owner: three screens to dress everybody for one picture. 📷 now has «Clothes, only for this photo» for each person in Together, and one field for the moment, a close-up and «Words». Any language; what they wear in the chat and his avatar do not change. The buttons under the picture keep it.
- The dressed references are kept: hers becomes a wardrobe slot as any new look does, his a picture of the same avatar.
- The field takes ordinary outfits only.

## 0.25.0 — pictures of two and three, FLUX 3 Klein, his avatar
- 📷 → 👥 Together: twelve ready poses with a layout (hug, sofa, dance, piggyback, table; two of them; three of them), «As in the chat» (one call reads the scene) and «My words». Everyone has a reference: her drawn look in what she wears now (drawn first when missing) and his avatar.
- His avatar: an invented face from words, several kept, «Same face, these clothes». Stored only on the device.
- ComfyUI: FLUX 3 Klein is found beside Qwen and draws two and three people; without it Qwen gets the same three references. A setting sends every ordinary picture to Klein, or none.
- Always dressed, also with 18+ on: nude or underwear is refused before anything is drawn. Klein never gets an 18+ picture.
- «Fix a spot» / «Improve» are hidden on these pictures: they would redraw a face with the wrong person's reference (B2).

## 0.24.1 — shorts taken off stay off
- Owner: he took Mia's shorts off with ✕, the text was right, the picture still had them. Her reference shows shorts and nothing in the prompt said they were gone (footwear has had such a rule since long ago). `noBottomLine`: a top and no shorts, skirt or trousers → the prompt says so, and the loose hem of the top covers her hips. Used by looks and photos. Only when every piece is understood: an unknown word may be the trousers.
- Tights count as covering the hips (a shirt with tights is no longer called «bottomless»), a waistcoat counts as a top, and taking tights off no longer takes her shoes off.
- Drawn on the owner's PC with Mia's reference (Qwen Image Edit 2511): no shorts.

## 0.24.0 — rooms remember; a new default model; Mia does not throw him out
- **Room memory (GROUP A3).** Before this nothing said in a room was kept after it left the window. Now `Memory.maintainRoom` makes neutral summaries of the room and, every 16 new messages (hers count too, so «Let them talk» is remembered), one call returns facts for each member and how they get along (`between`, one step per update). Old rooms catch up by themselves from their last messages.
- Privacy: each prompt holds only her own memory and the room's. She is told that what she heard alone stays between the two of them. Test: a secret told to one is absent from every prompt of the other.
- `remember …` in a room goes to all members.
- Two faults found on the way: «Forget» in a room could wipe the memory of the character on screen; recall in a room signed the other one's lines as his («Him: Ruta: …»). Her solo `sumT` also cut the room's window short.
- Default model `deepseek/deepseek-v4.1-flash-1017`; saved settings with the old default move once (`genie.model41`), a model he chose stays. The 18+ model is used only during an intimate scene (was: in every chat with 18+ on).
- Owner: Mia refused a «мяу» and showed him the door. `Shape.silly` and `Shape.door`, and one sentence in her card (saved cards too).
- Checked by tests with mocks; not on a live model.

## 0.23.10 — Improve is for the face only; Mia may meow
- Owner: he saw no improvement in the hands of 0.23.9. Measured on the same renders: detail 3.8 before, 2.8 after the gentle redraw (5.8 for the wrinkled one). Good hands only lose, so «Improve» leaves them alone; a broken one goes through «Fix a spot». A face that is already large gains next to nothing as well (3.74 → 3.79).
- Mia refused a harmless silly request again and again and took his laugh for an insult: the card now lets her grumble once and play along (`MIA_OLD_NEW`, saved cards too).
- `Shape.trade`: «your turn, I have told mine» twice in ten replies → no more trading of stories.
- `RU_LEAK` listed «тебе», «тут», «уже», which are Ukrainian: such replies went to the language cleaner for nothing (an extra paid call, and its answer was thrown away for the same words). Removed; real ones added («утро», «сегодня»…).
- The Spanish exclamation is allowed only for a card that speaks of Spanish (Marisol).

## 0.23.9 — young hands
- Owner: «Improve» gave her an old woman's hands. Tried on his PC (one picture, both hands, 17 short renders): neither the words nor a lower denoise helped; eight steps of the Lightning LoRA squeezed into 42% of the way overcook the skin. Three steps (`8 * denoise`) give smooth hands, about twice as fast. JPEG squares in the source were still drawn as veins: the cut is blurred by 3 px first (`FIX.soft`).
- Only for spots without a reference (hands, «something else»); her face with the portrait is as good with eight steps and stays so.
- «Improve» pressed again starts from the picture before it (`p.imp`), not from its own result.

## 0.23.8 — Mia's other face
- Owner: she has one emotion even when he is low. Her card now says what she is like then (the sharp tongue goes away, quiet, slow, nothing about herself, the jokes wait for his first one), with an example; the paragraph about her letters is shorter. Sliders, tail, humour and whims are as before.
- `migrateMiaText`: a saved Mia gets the new sentences only where the old default text is untouched; pictures are not touched. Tone not tried on a live model.

## 0.23.7 — focus: what he means, what is closed, what was told
- Owner: she loses focus. She took a figure of speech literally, went back to a subject he had closed, offered a story he had heard, and answered a bitter line about himself with a quip.
- `Shape.closed`: his own closing words are quoted in the tail for his next 20 messages, and her unfinished threads wait. `Shape.told`: admit it, do not retell, no story debt for six messages. `Shape.SENSE`: always in the tail of a normal reply.
- `Shape.WORTH` sets the calm mark (through `Memory.unwell`) and `worth` tells her to stop and answer it. The crisis pattern also knows «без мене буде краще / легше» (stricter, nothing removed).
- `Shape.heart` ends when he turns to her (a hug, a kiss, her tail).
- The fixed part of the prompt grew by ~300 characters; the budget test allows for it. Checked by tests and by replaying the log; not on a live model.

## 0.23.6 — she listens when he opens up
- Owner: in a serious talk she kept jumping to her own subjects. They came from the tail (a whim of the day, an impulse, «unfinished between you», a promised story); only illness or a crisis switched them off.
- `Shape.heart`: one clear phrase or two lighter ones close together = he is opening up; holds for his next six messages, ends at once on «давай про інше», a joke order or a scuffle. `Core.heartOf` (whole chat, not the trimmed window) then switches those off, also the threads in `Memory.prepare`, and adds `HEART` + `lineHeart`.
- `NOT_ABOUT`: «не про X. Це про Y», «не через X — через Y» count as the worn-out pattern. The story debt line says it is her turn to tell, not his.
- The crisis line and the calm mark are unchanged. Checked by tests and by replaying the log; not on a live model.

## 0.23.5 — a cat fight is a game, no speech twice
- Owner's log: longer messages work (0.23.4), but «побийтеся» got a lecture twice, the second time with the same sentences; a story was promised again and again and never told; both bargained for his stories.
- `Shape.scuffle` (his last two messages, ended by «стоп») puts `fightLine` in the room tail: a comic game of two adult friends, each writes only her own moves, nobody is hurt. The hard bans are unchanged.
- `Shape.unrepeat`: a sentence sharing seven words in a row with the last 14 replies of anybody in the chat is cut, with the sentences after it that come from the same old speech; never to a stub; not in Story, not when he asks to repeat.
- `PROMISE` hears more forms, two promises in six replies count as owed; «tell me something» and «one try» count as pressing him. In a room they have known each other for a while.
- Checked by tests and by replaying the log; not on a live model.

## 0.23.4 — «write longer» works, also in a room
- Owner's log of a room: he asked for longer messages and got two sentences. The room tail said «1 to 4 sentences» whatever the length setting was, and `Shape.room` only knew «shorter». Now `Shape.wants` hears «longer» / «shorter» and the last one holds for the whole chat (also after old messages leave the window); `Core.wantsLong` (that or «Detailed») lifts the cap in `Rooms.tail` and `hint`.
- In a room her *actions* are in the first person; a reply with her own name in an action goes through `cleanUkrainian` once (not for a card whose example is written by name).
- Both kept pouring the same cup and inviting him to sit: the tail says what is done stays done and the place is settled by earlier lines; a word in 4 of the last 6 replies counts as worn out (was 5 of 8 only).
- Checked by tests and by replaying the log through the rules; not on a live model. The photo queue scenario in `tests/ui.chat.js` had a race on a slow machine: fixed.

## 0.23.3 — the installer knows about «Improve»
- The SpaceDream ComfyUI installer (v4, repo `flr87.github.io`, `tools/` and `stable/`) asks about SAM 3.1 and puts it in `models/checkpoints`; run again, it adds only what is missing. The «Improve» message without SAM points there.
- The prompt-size test failed now and then (the shape line's length varies by ~30 characters at the limit): a little more slack.
- Checked: PowerShell syntax and the new part against fake files on Linux; not run on Windows.

## 0.23.2 — the wheel is hers when he gives it
- Owner: «рулюй сама, вгадуй, придумай щось» got «I cannot, I need to know». `Shape.wheel` hears such phrases (they hold for his next three messages, a bare «не знаю» / «пофіг» for one) and the tail says: decide and do it now, guess out loud, ask nothing back. A «ні» / «стоп» ends it. The word limit is the larger one then.
- The rule about his real life forbade inventing; it read as a ban on guessing. Now: guess aloud, never state it as fact.

## 0.23.1 — fewer words, no questionnaire
From the owner's first long talk with Mia: jokes do not repeat, but he wrote 5 words and got 130–240, every second reply ended in «this or that?», and she promised a story twice without telling it.
- Length «auto» said «long when a scene is unfolding», and the model took every talk for a scene. `lengthLine` now gives a number of words from his message (up to 12 words → 70; a request for a story → 180), less after «too many words» until he asks for more. Not in Story, close scenes, distress, or with Short / Detailed chosen.
- `Shape.habits` in the tail, for every character: no either-or question after one in her last four replies; a promised story is told in the next reply; no «not X, but Y» after two in three replies.
- Checked on that chat offline (the notes appear where they should); not yet on a live model.

## 0.23.0 — Improve, close-ups and series by buttons
- «✨ Improve» in the viewer: SAM 3.1 in ComfyUI finds her face and hands (2–7 s), each is redrawn large and put back, one undo for all. `improveSpots` leaves out people in the background (by size next to her face) and anything that is large already. Without the weights it says which file is missing. A prompt word returns one object unless it says how many (`hand:6`).
- 📷 sheet: «Close-up» (what to show, seen from) and «Series» (what happens, 3–6 shots), so nothing has to be guessed from the chat. The chat also understands «зроби фото…», «клоусап», «сфоткай».
- A close-up «from behind» was a collage of her ears, back and tail: the prompt listed all her clothes, her body and «her back and the curve of her hips face the lens». A close-up of something that is not her clothes is now its own short prompt: one thing, the side, her colours (checked on the owner's PC: ears from three sides, one photo each).
- Skin words of 0.22.0 («real skin», «pores», «unretouched») aged her close up and gave hairy arms: `skin(age)` instead. Hands are drawn as a young woman's and changed less (denoise 0.42); «His hand» is a separate choice in a pair photo.

## 0.22.0 — fix a spot
- In the full-screen viewer of a stored picture: «Fix a spot» → tap → her face / hand / something else → Redraw. The spot goes to ComfyUI at 1024 px and comes back with a soft round edge; the picture grows up to 2x so the detail survives; «As it was» swaps the last fix.
- What the tests on the owner's PC showed (Qwen Image Edit 2511 Q4, 8 steps): the blurred cut given as a **reference** is copied with its blur, at any denoise. As the **start** of the drawing (img2img, denoise 0.5) without a reference it gets real joints, nails and pores and stays in place; a face also gets her portrait as the reference. The model sees 1.5x more than the circle that is replaced. Known limit: coarse knitwear around a hand can show a patch.
- 24 steps without the Lightning LoRA: 4x slower and softer, not worth it.
- `SKIN`: pores and uneven tone in every picture prompt. «Freckles» covers her in them, so it is not there.
- Only Qwen Image Edit in ComfyUI. Explicit spots follow the same rule as explicit pictures (18+ and his own PC). A reload loses a running fix, not the picture.

## 0.21.3 — her clothes let go of the reference
- The line about ears and a tail (0.21.1) said «exactly as in the reference» and stood before the clothes, so the model could keep the clothes of the reference as well (owner: a look kept the waistcoat and the shorts). It now comes after the clothes and does not point at the reference. Prompts of characters without such traits are unchanged.

## 0.21.2 — the picture viewer zooms
- `src/ui-zoom.js`: a picture over the whole screen can be enlarged: click or tap (2.5× at that spot, again = back), wheel, two fingers, drag to move; ✕, Esc or the dark edge close it. Before, it only opened fitted and any tap closed it.
- It also opens from the wardrobe (an outfit, a garment), her look card and the face variants, where a tap on the picture did nothing.

## 0.21.1 — ears and tail in pictures
- Pictures made from the reference kept «face, hair, skin» and dropped Mia's ears and tail as ornaments. `Pictures.traitLine` names what is not human in her looks (animal or pointed ears, tail, horns, wings) as a part of her body in looks and photos; also for the owner's own characters. Not in extreme close-ups.
- «sheer» in her default outfit was stopped by the clothes filter without 18+: now «thin». `migrateMia` fixes a saved card and what she wears, and lets go of the pictures drawn without ears (`lookV` 2).

## 0.21.0 — Mia
- Fourth built-in character (`src/character-mia.js`): 25, a night bartender in a harbour, once a casino dealer; cat ears and a tail are looks, not a manner (the card says: a person, not a pet). She moves in by herself once, with her face, first words, whims and starter wardrobe; Boldness 7.
- Her thread: a jar and second-hand neon letters for the sign of her own bar, which is called whatever she can spell (now «Море»).
- `Rooms` names: a three-letter name in -ia is heard in Ukrainian in every case («Мія», «Міє», «Мію»), without catching «мій», «мию», «миє».

## 0.20.1 — off the ceiling
- `Shape.stuck` works in an intimate scene too, and also counts ultimatums and threats to bite («якщо ти…, то я…», «покусаю»).
- `PLACES` (tail, close scenes): where each one is, and go on from there.
- The language clean-up (one short extra call, only when needed) now also catches English phrases (`englishLeak`) and, in a room, his name in her *actions* («на коліна Ефелару» -> «тобі»).

## 0.20.0 — rooms, stage A2, and four faults from the owner's play
- `Rooms.joins` (Saver 1, Balanced about 1.4, Lively 2-3 replies per message; never more than 3), `talkOrder` («Let them talk», 4 turns, stops on typing / Enough / Stop), `hint` (one tail line per kind of turn). When he is unwell nobody adds a line. New rooms are Balanced; older ones stay Saver.
- The row above the input (`#roombar`): faces (tap = she speaks now, hold = silent until tapped, `room.muted`), «Let them talk» with the price from the room's own average (`room.avg`), the spending setting. The room's total (`room.usd`) is in the header.
- A plural order («танцюйте», «посперечайтесь») is for both; the one who spoke last goes second. «Марі» = Marisol.
- `Shape.stuck` (tail): demands for his words («скажи одне речення») and things named in 5 of the last 8 replies are called out. `Shape.thin`: idle business (taps, nods, shrugs) goes when there are two or more actions. The shape line has a skeleton and is the last thing she reads.
- He is always «you» in a room, in the actions too.
- Undressing the other one: `[off Ruta: …]` / `[on Ruta: …]` (`Rooms.acts`); without any tag one call reads the changes of all of them (`roomClothesAsk`).

## 0.19.5 — whose wardrobe, whose bubble
- In a room: a tap on a portrait in the chat shows her bubble, clothes, pictures, memory and card; the wardrobe has a switch with both portraits. The bubble follows whoever speaks (not while a screen is open). `look` / `focus` in `ui.js`; `GenieUI.card()` = on screen, `GenieUI.talker()` = who is writing.
- Fixed: a change of clothes, a selfie or a «show me» that is processed slowly went to the one speaking by then; now each carries its own character. Pictures of all the members are loaded in a room, and one built-in face no longer finds the other's looks.
- Fixed: a picture drawn in a room was saved to the character's own chat and could be lost; it also belongs to the right one now, and is not counted as a turn.

## 0.19.4 — a log of the chat
- 👥 page: «Log: last 40», «Whole chat» (a .txt file) and «Copy last 40», for the open chat or room. `src/chatlog.js`: version, model, mode, who wrote and when. Never keys, addresses, memories, cards or her private thoughts.

## 0.19.3 — in a room each one stays herself
- Room tail: her own manner, taken from her card's response style (`Rooms.voice`), is said again before every reply; she does not take over the other's words, foreign words, jokes, gestures or rhythm, and does not describe what the other one does or feels.
- The shape of a reply also avoids the shape of the other one's last line; ⏩ has its own line (one short new step, another rhythm).
- `view`: the «he is unwell» mark of his message now reaches the second one to answer, not only the first.

## 0.19.2 — replies stop following one mould
- The mould: a look or a blink, speech, a gesture, speech, «I am here, I hear you, I am not going anywhere». `src/shape.js` (no DOM): `Shape.trim` cuts a short opening beat that is only about eyes / a look / a pause, and last sentences that only assure him she is near. Kept when he asks «ти тут?», when he is unwell (`calm`), in Story, and when nothing else would be left.
- The same cut is applied to her old replies in the prompt (the saved chat is not changed) and to the example messages of any card, so she does not learn the mould from them.
- Tail: `Shape of this reply: …`, one of six, never the shape of her last two replies; not in Story, a close scene or when he is unwell.
- «Я тут» is out of the humour example; the «no question» line no longer suggests ending with an action.

## 0.19.1 — the quiet one gets her turn
- `Rooms.speakers`: the owner's own messages reset the «in a row» count, so without a name the second one never spoke. Now it counts her last replies (max 2, as in `docs/GROUP.md`), then the other one answers.
- «а чому інша мовчить?», «чого мовчиш?», a bare «а ти?» go to the other one; «дівчатка / дівки …» mean both, like «дівчата».
- Header: a 👥 button next to the name opens characters and rooms (instead of ▾); a tap on the name still works, a long name is cut with «…».

## 0.19.0 — rooms, stage A1
- `src/rooms.js` (no DOM): room data in `genie.rooms`, `speakers` (Saver), her own `view` of the room, tail lines, stop sequences, `cutOthers` guard; Latin names also match Cyrillic and endings.
- `core.js`: `generate({room})`, `opt.stop` for OpenRouter and local, `roomTail` in `buildMessages`; the opening is unchanged (byte-identical to solo).
- `ui.js`: `cid()` (card, memory and clothes of whoever speaks), rooms in the characters sheet; room background memory off until A3. Rooms are not in export yet.

## 0.18.2 — the machine is called Monday
- Ruta's walking machine is Monday (Понеділок). Saved cards: only the name is replaced (`renameMachine`).

## 0.18.1 — Ruta's new look
- 30, honey-blonde, a new face and full-length reference; the character is the same. A saved default card is updated once (`migrateRuta`); texts and faces the owner made are never touched. `lookV` on a card is part of the picture key, so looks drawn with the old built-in face are not shown any more; her outfits stay.

## 0.18.0 — Ruta
- Third built-in character (`src/character-ruta.js`), with her face, first words, whims, starter wardrobe; Boldness 7.
- `src/characters.js`: the list `BUILTIN`. Every new built-in character moves in once by herself (flag `genie.<id>`); deleted, she stays away until brought back.

## 0.17.0 — Marisol; Jin is Jin again; character slots
- The fiery temperament of 0.16 is no longer a costume for Jin: the 🔥 button is gone, and once, at the first start, a card that wore it gets its own four fields back (`undoFire`). Boldness, the bold rules, impulses and close scenes stay in core for any card with Boldness 7+.
- New built-in character **Marisol** (`src/character-marisol.js`) with her own face, biography, people, weak spots, starter wardrobe and first words. Added once; deleting her is respected, her slot can bring her back.
- The talk had with the fiery card since 0.16.0 can be moved to Marisol (asked once on the Characters page). Messages with pictures or books and the saved memory stay where they were.
- Characters page: slots with portraits. «Reset to default» resets to her own default, only for built-in cards. A duplicate keeps the built-in face (`base`).
- `whims`: one line a day is on her mind (`whimLine`, tail only; every one once before a repeat; silent in Story, a close scene or when he is unwell). Editable for every card.
- `greeting`: her first message in an empty chat; she remembers it (`FIRST_LINE`).
- «a genie of words» left the shared rules: it is in Jin's card only.

## 0.16.2 — an impulse no longer breaks an intimate scene
- Cause: the 0.16.0 impulses (drag / mischief / opinion) fired by chance in the middle of an intimate scene: she pulled him off to the kitchen.
- `closeScene(st, msgs)` (cues in the last four messages, Companion / Roleplay, not after his «no» or a calm message): no impulse then, and the tail gets `CLOSE_LINE` (stay in the moment, read hints as hints, she leads, his no ends it). Every card.
- Ukrainian / Russian replies: a reminder to use feminine forms about herself («сам сміюся»).

## 0.16.1 — her hands no longer cover her (default poses)
- Cause: `assets/jin-ref.jpg` itself stood with clasped hands and crossed legs, and `outfitDraft` asked for «the same pose as in the reference». New reference (same woman and clothes, ComfyUI, seed 22, open stance); `jin-face.jpg` unchanged.
- One source of default poses in `src/pictures.js`: `ARMS` (at her sides / hand on hip / hand in hair, chosen from the outfit's words) + `stance`. The reference gives only who she is, in outfits, photos, series and selfies. Rule: name where the hands are, never what they must not do (cfg 1 reads no negative).
- «Draw again» on Usual / Naked showed the OLDEST picture of that outfit: now the newest (`newestLook`).
- Looks carry `pv` (`POSE_V`). Older ones: wardrobe button «Redraw N old-pose looks» (two taps, locked slots skipped; the old picture is removed only when the new one is ready). Raise `POSE_V` when the default poses change.
- The card's «at home … sleeves pulled over her hands» stays in the chat but no longer goes to the picture model.

## 0.16.0 — fiery, bold temperament (optional)
- Slider Boldness (`sliders.boldness`, missing = 5). Only 7+ changes the prompt: «bold, physical, acts first» in the temperament, the «Be feminine…» rule replaced by the bold rule, the swear line freer, one short Spanish exclamation allowed in the Ukrainian / Russian language text and in `cleanUkrainian`. Boldness 0-6: identical prompt. The opening depends on the card only, so it stays cacheable.
- `impulseLine(card, st, msgs)` (tail only): kinds drag / mischief / opinion / desire (18+ ON: hands-on; OFF: tender flirt); sensuality 0-3 never desire, 7+ twice as likely. Chance 25% at boldness 7 to 35% at 10, from a hash of his last message id (same impulse on regenerate), chain-checked so never on two of his messages in a row; off in Talk / Story and after a calm message. Computed in `generate` from the whole chat, not the trimmed window.
- 🔥 Fiery temperament (`src/character-fire.js`), two taps, replaces only backstory, directive, example, sliders; the old four go to `card.fireUndo`; «Undo 🔥» restores. Name, looks, face, key memories, user, chat and memory untouched.

## 0.15.1 — optional translation of book passages
- 📚 page: per-book select «No translation / → Ukrainian / → English» (`meta.tr`, off by default). The card shows the translation; tap its header to flip to the original. One extra model call per passage, lazily, skipped for the stub provider and when the budget is spent; the result passes the safety check. Cached in `genie.booktr.<bookId>` (newest 60), removed with the book, never exported. She still reads the original.
## 0.15.0 — she can joke
- Cause: the prompt had will, moods and warmth, but nothing on humour, and both card examples are tea and blankets, which a weak model copies.
- `BANTER` in the opening: jokes from concrete details, teasing both ways, callbacks, honest first reaction, no explaining, no sore spots, no jokes when he is low; four invented examples (Ukrainian and English). Applies to every card, saved ones too, unless Playfulness is 0-3. No card text or slider is changed.
- `questionStreak`: after two replies in a row that end with a question, the tail asks for one without it (not in Story, not when he is unwell).
- Talk mode: her own take first. The «he is unwell» line also stops joking. Safety rules and filters untouched.
- Tests: core 123.

## 0.14.0 — reading a book together (`docs/BOOKS.md`)
- 📚 page: add a .txt / .fb2 (utf-8, BOM, windows-1251 detected; 6 MB, 30 books), rename, Read / Continue, restart, delete (two-tap). Books live in IndexedDB `genie-books`; bookmark in `genie.bookprog.<card>`; never exported, never in the repo.
- Reading bar: Next ▶ shows the next ~1100-char passage as a quote card, Jin reacts; ⏪ moves the bookmark back; ✕ pauses. Passages failing the safety check are skipped (not shown, not sent).
- No spoilers: the tail block contains only the summary so far, her impressions (≤12) and the last ≤3 unsummarised passages, with a first-time-reader instruction. A background call every 3 passages (and at the end) folds them into summary + impressions; skipped for the stub provider.
- Other books (≤3, paused or finished) are listed as a digest, so she can talk about them later. 📌 on a card pins a quote.
- Tests: core 120, ui.chat 11 scenarios.

## 0.13.2 — «wearing: …» lines are hidden
- A reply could end with a visible line like «wearing: soft cream knit sweater, …» (the model's own wording of the wear tag). `wearing:` now counts as `wear:` (bracketed or bare): it is parsed as her outfit and hidden in the text, also while streaming.

## 0.13.1 — the hidden `[inner:]` line really stays hidden
- A Ukrainian reply showed the line in the bubble: the model wrote the label with a Cyrillic look-alike letter (or renamed it) and the filter looked only for the exact word. Now the line is recognised by its shape too («label: mood | 0-3 | …»), also with look-alike letters, and any bracket still open at the very end of a reply is hidden (streaming). Applies to the text shown and to parsing (`stripInner`, `parseTags`).

## 0.13.0 — the relationship and open threads (Part B of `docs/WILL.md`)
- `mem.bond = { stage 0-3, note, threads[≤5] }` (`src/memory.js`): getting acquainted / at ease / trusting / close. Old memory has no bond and loads as before.
- `maintain()`: the SAME fact-extraction call now returns `{ facts, bond }`; the old plain array of facts is still accepted (`parseExtract`). Only events move the stage (honesty, kept promise, quarrel, making up), at most one step per update, up or down; never message counts or time. With no bond yet (existing chat), the call also gets the saved summaries and facts and the first stage is taken as chosen.
- Tail only (`bondLine`, inside `memText`): stage, note, threads; she may return to ONE thread when it fits; never mentions the stage. Not in the cached opening.
- 🧠 screen: «Relationship» (stage, note, threads editable and deletable, «Reset relationship»; his own edits are not limited to one step).
- Memory is not part of the export file (only cards and chat), so bond is not exported either; old files load as before.
- Tests: core 111, `ui.chat.js` +1 scenario (`ui.bond`).

## 0.12.0 — her own will, lasting moods, private thoughts (Part A of `docs/WILL.md`)
- `RULES`: «unconditional acceptance» and «gently disagree» replaced by her own will (opinions, dislikes, boundaries, no folding after one push), feelings with causes that last, tone instead of labels, refusals never overridden (hers and his), no guilt-tripping / threats / silent treatment over his absence. Safety rules untouched.
- Slider «Willfulness» (`will`, default 6, three levels in `temperamentText`); old cards get the default. Jin's default card: warmth 7, new sentences; `migrateJin` (character-jin.js) swaps the two old default sentences in the saved card only when they match exactly.
- Hidden `[inner: mood | strength 0-3 | cause | private thought]` at the end of each reply (`parseTags`, also without brackets), stored in `msg.inners[v]` (per version), stripped everywhere by `textOf`/`stripInner` (also partial tags while streaming). State = `moodState(msgs)` from the latest replies; fades -1 per 6 h and -1 per 8 replies with the same cause; missing tag carries on. Tail only (`moodLine`), never the cached opening. Story: off; Roleplay: her character's feelings. Reply token limit +110 (`INNER_ROOM`) outside Story.
- Crisis (`Memory.crisis`) or «unwell» (`Memory.unwell`) in his message sets `calm` on it: the mood is dropped at once (all moods, not only negative ones) and the tail tells her to drop any quarrel.
- Setting «Her thoughts» (off / show): 💭 under her reply shows mood and private thought. The test stub now ends replies with an `[inner:]` line.
- Export/import keep `inners` and `calm`. Tests: core 106, `ui.chat.js` +1 scenario (hidden while streaming, 💭).

## 0.11.6 — avatar falls back to the closest drawn look
- When the outfit she wears now was never drawn, the bubble and the small faces use the closest drawn look of the same face (at least half of that look's words found in the new description; newest wins ties) instead of the plain default face. No match: the plain face as before.

## 0.11.5 — several shot redraws queue up
- 🔄 / ✏️ on different shots of one series can be pressed one after another: each goes into the picture queue (before, a second tap was ignored while one shot was redrawing). The viewer lists the shots in the queue.

## 0.11.4 — per-shot buttons in the series viewer
- 🔄 draws the shown shot again (same prompt, new draw) and ✏️ redraws it from his own words (outfit of that shot kept, same safety checks); the new picture takes the same place in the viewer and the old one is removed. Series pictures now keep prompt/nude/wear.

## 0.11.3 — series fixes from the first real run
- All series frames are 2:3 (a 1:1 close-up left an empty band in the viewer).
- A naked frame whose step does not mention the genitals or an open pose no longer names the genitals in the prompt: «her pose is not more open than described» (the first frame spread her legs although the story said knees only slightly apart). The planner is told to state hands, legs and camera in every step and not to open the pose beyond the story.
- The message caption under the viewer is translated into the reply language.

## 0.11.2 — series: no frame-by-frame text
- When he asks for a series, the prompt tail asks for ONE flowing passage (no «first shot / second shot» list); the frames are only in the viewer. The viewer no longer shows English step captions.

## 0.11.1 — series of shots
- He asks for a series («серія», «3 кадри», «step by step»): one reading call plans 2–6 steps (pose, camera side, her full outfit per step), the frames are drawn one after another (one detail level lower by default) into ONE chat message: a framed viewer with ‹ ›, ▶/⏸ (1 s per shot) and a caption. Ready frames can be browsed while the rest draw; cancel, retry (continues where it stopped), delete (removes all frames).
- Same safety as «show me»: explicit steps only with 18+ and a local provider. Her outfit state is NOT rewritten by the series itself (her own [wear:] tags do that).
- Tests: 90 core; browser scenario drives a 3-frame series, ‹ ›, play, reload.

## 0.11.0 — picture detail levels
- Setting «Picture detail»: High / Medium (70% of the side) / Low (50%), applied to ComfyUI and KoboldCpp sizes (rounded to 16 px). «Series of shots» option: one level lower (default yes), ready for the series feature.

## 0.10.2 — angle and pose talk in plain chat
- «Turn around», «from behind», «bend over», «зі спини», «повернись» … now trigger the show picture (RULES tag or the reading safety net); the camera words go into the prompt.

## 0.10.1 — looser default pose
- Default pose (reference outfit pictures and photos with no described pose): weight on one leg, soft knee, arms away from the torso; not stiff, not at attention.

## 0.10.0 — control the picture with words
- Camera words (from behind, from above/below, side view, over the shoulder, POV, mirror, full body, waist up) in a «show» description are spelled out in the prompt (`Pictures.camera`).
- Under every finished selfie/«show» picture: 🔍 Closer, 🎥 Angle (9 choices), ✏️ Words (his own words, any language; works even when auto «show» is off), 🔄 Again (same prompt, new draw). Photos of the moment get ✏️ and 🔄. Picture records now keep `prompt/nude/male/solo` for this.
- Tests: 87 core, browser scenario extended.

## Tidy-up (no version change)
Owner: make the project compact, lose nothing. `STATUS.md` is now a short map of what exists (2 KB instead of 11 KB); its old per-version «Done» list and the old known-issues list moved word for word to `docs/STATUS-HISTORY.md`. `build.js` keeps only the current `dist/genie-v<x.y.z>.html` (old ones are in git); the local `dist/` went from 13 MB to under 1 MB. Icons are already losslessly minimal. No source code changed.

## 0.9.22 — Shoes only when listed
Owner: heels appeared on a look whose description had no shoes. The outfit prompt said «Shoes that suit the clothes»; now what is not listed is not drawn: no footwear listed = bare feet (outfits and photos), listed footwear = exactly that.

## 0.9.21 — «Lips» is not the mouth
Owner: a close-up of intimate anatomy came out as an open mouth («lips»). The show-me prompt now says «vulva and labia», names it an anatomical close-up with no face or mouth in the frame, and any other close-up of a body place keeps the face out.

## 0.9.20 — «Show me»
Owner: when he asks her to show something close, a close-up of that place; when he asks to show something, she takes the pose that shows it best (lifts the skirt, pulls the sweater aside) instead of undressing. New hidden tag [show: …], a safety net (his «покажи / show me / ближче» + one reading call), setting «When I ask her to show something» (auto / off). Same safety rules as selfies: sexual or sheer content only with 18+ and a local picture model.

## 0.9.19 — The photo repeats the described positions
Owner: if the chat describes how the bodies are placed, the photo should reproduce it. The pose call now reads the last 6 lines (600 chars each), asks for the exact current arrangement (who is where, touch, hands, gazes; up to 70 words), and a pair photo no longer forces «both looking at the camera» when a pose is given.

## 0.9.18 — Anatomy named for both bodies
Owner: in an explicit pair photo the man came out with a vagina. SpaceDream names the anatomy of both bodies in the prompt (LoRA settings were already ported, the words were not). Ported: she gets «natural anatomically correct female genitals (vagina)», the partner «male genitals (penis), no vagina» (or female for a woman).

## 0.9.17 — Selfie waits in the queue; no 📷 lines from her
Owner: an auto-selfie started with no place in the chat. A selfie asked while another picture is drawing used to be dropped silently; now it gets its chat placeholder and waits in the queue. Her own «📷 …» lines (copied from earlier picture messages) are cut from replies, and the rules forbid them.

## 0.9.16 — Tags without brackets
Owner screenshot: «wear: …» was printed in the chat as plain text. Tags written without square brackets as the last lines are now read and hidden too.

## 0.9.15 — Descriptions are read; faces as the owner wanted
Owner: the bubble crop with a bit of chest was wanted, so the 0.9.14 narrowing is reverted (naked picture still always barefoot). A reply that only describes what she wears («now in a plaid skirt, sneakers, a sweater») had no verb and no check; two garment words or one with «now / on her» now trigger the clothes check.

## 0.9.14 — Naked: bare feet, faces without the body
Owner screenshot: a naked picture kept the reference ankle boots, and the bubble / small faces showed a bare chest. A naked prompt now always says barefoot; look crops are head-and-neck only; while she is undressed the small faces keep the plain face.

## 0.9.13 — Micro bikini, barefoot kept
Owner: «micro bikini» came out as an ordinary bikini with sandals and a cut-off description. Checked pieces keep 200 chars; a new outfit that names no shoes keeps her barefoot; with explicit on, a micro bikini is spelled out (tiny cups, strings, minimal coverage).

## 0.9.12 — Clothes that appear
Owner: she wrote «a tiny bikini appears on her», no tag and no check fired. The net now also reacts to a garment word together with an «appears / turns into / instead» word, and the rules say such changes count.

## 0.9.11 — Every sheer piece named
Owner (ComfyUI): trousers came out sheer, the top stayed opaque. The prompt now lists each sheer piece separately.

## 0.9.10 — Sheer cloth is drawn sheer
Owner: the chat said semi-transparent, the picture was opaque. With explicit pictures on, a sheer piece now adds a «truly see-through, not opaque» line and the explicit picture settings; without them it is still blocked.

## 0.9.9 — A garment that changes its fit
Owner asked for a more revealing top; she described a lower neckline and a bare shoulder but no state changed (no tag, no keyword). Now the rules ask for [wear: …] when a kept piece changes fit, the keyword net knows neckline/shoulder words, and the check call can return the whole updated list.

## 0.9.8 — Outfit details kept
Owner compared chat text and render: hair + braided thread no longer split into «hair» / «gold thread»; translation keeps every detail (off-shoulder sleeves, garment name); drawing prompt forbids extra ornaments.

## 0.9.7 — Dynamic faces
Owner: bubbles and thumbnails show her current look.

## 0.9.6 — Unified tag language
Owner: tags in English at the moment they appear, the player sees an auto-translation (as in SpaceDream). Replaces the per-place translations.

## 0.9.5 — English clothes for the picture model
Old slots with a Ukrainian description still drew boots. Slot / typed descriptions are translated before drawing.

## 0.9.4 — Pieces: Ukrainian words, barefoot, English list
A Ukrainian «босоніж» piece did not remove the boots and the picture model kept the reference's boots.

## 0.9.3 — Clothes safety net
Owner's play: «сидить босоніж», no tag, no picture. Keyword trigger + one reading call.

## 0.9.2 — Worn pieces
Owner: what is on her must not get lost. Structured list instead of one free text; one-piece tags; chips in the wardrobe.

## 0.9.1 — Picture queue
Owner: «Another picture is being drawn» blocked a second request. Now a real queue with a screen and per-entry removal.

## 0.9.0 — Her initiative with clothes
Gradual undressing through full-outfit `[wear:]` restatements, wardrobe in the tail, own-initiative line, «She chooses». Filmstrip left out.

## 0.8.0 — Wardrobe
Owner's design: items and outfit slots, reserved Usual / Naked, 18+ only permits, the state of her clothes decides nudity. Layers, her initiative and «She chooses» follow in 0.9.

## 0.7.1 — Picture queue in the chat
Owner: leaving the photo menu or locking the phone lost the picture. Now a placeholder message (`m.pending`) is added at once (as in SpaceDream), saved with the chat, resumed on load (`U.resumePending`), retried with a button. Tests: ui.photo covers the placeholder and the retry after reload.

## 0.7.0 — Outfit pictures on change, Ukrainian clean-up
Owner's idea: ask / auto / off when she changes clothes (`U.onWear`, note with action button, `outfitPics` setting). Plus auto-rewrite of Russian words in Ukrainian replies. Tests: 62 core; ui.pics covers ask / draw / off.

## 0.6.2 — Pure language line
The language line (auto-detected or chosen) now demands one clean language, forbids Russian forms in Ukrainian (surzhyk seen on the default model). Cheap models may still drift: pick a stronger model or set the reply language by hand.

## 0.6.1 — Reply language fix
In auto language mode the English card made her answer in English to a Ukrainian message. `userLang` (core) detects Cyrillic / Ukrainian letters in his last message and the tail says «reply in X, actions in asterisks too». Opening stays byte-identical.

## 0.6.0 — Explicit pictures
Approved by the owner. `explicitOk` gate (18+ and local provider), `photoDraft` / `selfieDraft` / `parsePhoto` / `photoAsk` take an explicit flag, `provider.draw` passes nude / anatomy / male / solo to ComfyUI and nude to KoboldCpp; photo sheet switch. Tests: 60 core, ui.photo covers the switch.

## 0.5.0 — Polish
Several characters (list, New, Duplicate, delete with full wipe), Kindroid paste (`parseKindroidText` ported), PWA manifest + icons + service worker written by `build.js`.

## 0.4.0 — Pictures II
Photo of the moment, auto-selfie with limits, show her a picture, draw ahead. Ported / adapted from SpaceDream: `photoAskPrompt` / `parsePhoto` (no game facts), `EYES` / `parseEyes` / `eyesOk` / `picLine`, `showShrink`. New: `[selfie:]` tag, merged same-role messages in the prompt, picture messages.

## 0.3.0 — Pictures I
Picture providers ported from SpaceDream (`imageGen`, `koboldImageGen`, `comfyDetect` … `comfyCancel`, `fixUrl` tunnel rules now in core). New: face / outfit prompts, picture view, faces screen, bubble, picture settings, `[wear:]` tag, `canSpendPic`.

## 0.2.1 — Memory settings and screen
Settings → Memory with cost hints (`Memory.estimate`), Memory screen, history search (`Memory.search`), Forget everything, «Show earlier» paging of the chat. `recent` / `recall` are `null` = by level (0.2.0 saved 0; migrated on load).

## 0.2.0 — Memory core
`src/memory.js` (ported from SpaceDream: `addFact`, `addJournal`, `parseFacts`, `selectFacts`, `triggeredJournals`, summary cascade from `maintain`). New: BM25 recall over word stems, remember-this, crisis line, time gap, budget levels, IndexedDB full history, she-writes-first. Memory text goes in the prompt tail; the opening stays byte-identical. UI screens for it come in 0.2.1.

## 0.1.0 — Chat core
Skeleton + core.js (safety, prompts, providers, streaming, spend, export) + chat UI, settings, character editor. Ported by grep from SpaceDream: safety regexes, `checkText`, `validateCharacter`, `trimCut`, `openRouterLLM`, `LOCAL` / `localFetch` / `localModels` / `noThink` / `localLLM`, `listOpenRouterModels`, `stubLLM`, spend counter, settings form. New: SSE streaming with Stop, tail-only mode / length / 18+ lines, message versions.

## starter kit (2026-12-13)
Spec (with «Memory+»: full history, recall, remember-this, memory settings), CLAUDE.md, Jin's card, Jin's reference and face pictures, CI skeleton. Written in a claude.ai chat from the SpaceDream code (FLR87/flr87.github.io at 12596ed).
