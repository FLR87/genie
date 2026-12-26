# GROUP-18-LAB: findings on 18+ pictures of three adults (lab notes, 2026-12-23/24)

Written after a night of experiments in the owner's own ComfyUI (Qwen Image Edit 2511 Q4_K_M, GGUF). Nothing here is on `main`; the code side is on branch `exp/group-18-fix`: the 0.26.12 stack clean-up and, since 0.26.13, the masked per-person anatomy pass (section 3.3). This file is the record of what did and did not work, so nobody repeats the dead ends, and the plan for what is left.

Pictures stay on the owner's PC and are **not** committed. They are in ComfyUI `output/genie-lab/` (names below). Do not add pictures or prompts with explicit wording to the repo.

## 1. Setup the lab ran on

- Engine: `qwen-image-edit-2511-Q4_K_M.gguf` + Lightning 8 steps (cfg 1) unless noted.
- Body LoRAs (2511 only): `SEXGOD_FemaleNudity_QwenEdit_2511_v2` (female), `Qwen-Edit 2511_penis_v2` (male), `QwenEdit_2511_couple_nsfw_v1` (contact).
- References: up to 3 images (`img`, `img2`, `img3`). With three people all three slots are used by faces.
- Experiments were run by POSTing the API workflow to `/prompt` from the built-in browser. A saved PNG carries the workflow in its `prompt` text chunk, so any picture can be reproduced or modified from its own file.
- ControlNet: `qwen_image_canny_diffsynth_controlnet.safetensors` in `models/model_patches` (installed by the owner). ComfyUI nodes: `ModelPatchLoader`, `QwenImageDiffsynthControlnet`, `Canny`. Made for base Qwen-Image; it works with the Edit GGUF here.

## 2. Root causes found

1. **Too many body LoRAs.** The failed trios stacked three (SEXGOD 0.5, old 2509 `plus-nsfw` 0.5, penis_v2 0.4). The 2509 one fights the 2511 ones. Fixed in 0.26.12 (2511 only; group strengths 0.7 / 0.5).
2. **Scene text with bare pronouns** («above he», «he's torso») made the model draw extra people. Fixed in 0.26.12 (`sceneAsk`).
3. **Mixed anatomy (a woman's pubic mound above a man's penis, or a penis on a woman) comes from LoRAs acting on the whole image.** The female and the male LoRA are both applied globally, so each concept bleeds onto every body. It shows most when no pose or picture says whose body is whose, and in contact. Lowering strengths did not remove it. A separate pass per person does.
4. **Clothes from the references leak** when the references are whole photos. Use faces only.
5. **Mannequin colours leak** when a coloured pose picture is used as a reference slot (green skin appeared). Never give a pose picture as a reference; use ControlNet.

## 3. What worked

### 3.1 Per-person anatomy pass with a paste-back (the key result)
Full-image edit passes change every face (the owner noticed at once), so the pass must only touch the body part:

1. Take the finished group picture.
2. Edit pass on it: the same workflow with **only the male LoRA** (0.9 in the lab; the app uses 0.7, see the regression bullet in 3.3), **no female LoRA**, one reference (the picture itself), prompt «change only the groin of the man, keep everything else exactly the same … male anatomy only, remove any female-shaped mound». Negative: `vulva, labia, female genitals on a man, female pubic mound`.
3. Cut the result by a feathered mask (ellipse in the lab, SAM 3.1 of that person in the app) and paste it over the original. Everything outside the mask stays pixel-identical.

Lab files: `g18_v7_fix_m09` (full pass, faces changed: do not use), `g18_v9_patched` (paste, faces kept), `g18_v12_onv2_patched` (same on the owner's base picture `g18_v2`). Both showed a normal male groin and no change elsewhere. Seam and pubic-hair pattern still need work (more feather, colour match).

The mirror pass for women is expected to be the same with only SEXGOD. **Not tested yet.**

### 3.2 ControlNet for pose
- Canny of a posed mannequin render, `ImageScale` to 1024, `Canny` (low 0.04 / high 0.12 for a 550 px source; 0.05 / 0.15 for a 2048 px render), `QwenImageDiffsynthControlnet` between `shift` and `CFGNorm`.
- Standing side by side: very good (`pose_sbs`, without ControlNet, already held three whole people, own faces, correct anatomy per person, tail only on Mia).
- Lying and sitting: close to the pose; with strength 0.9 and `end_percent` 0.5 the limbs are clean but the pose loosens; at strength 1.0 and end 1.0 the pose holds but limbs tangle and people are cloned.
- Colour-coded mannequins give automatic per-person masks by hue (`mask_hard_mia/marisol/man.png` in ComfyUI `input`). Grey mannequins do not.
- The face reference must be a collage of faces only (crop the top of each reference), or clothing leaks.

### 3.3 SAM 3.1 finds the people and the groin zones (2026-12-24, in the app since 0.26.13)
Measured on the owner's base picture `g18_v2` (three standing or kneeling adults, 1248x832):
- Text prompts per person work: `woman:3` returns exactly the two women (scores 0.91, 0.91), `man:3` the man, with disjoint masks (IoU 0). `man:3` returns the same man twice (IoU 0.99), so use the union (`individual_masks: false`), not a count. `person:5` returns five overlapping boxes: do not use it.
- Zones by text: `crotch:6` (0.80 and 0.46) and `penis:3` (0.63, 0.55) both land on the man's groin. `genitals` finds nothing, `groin` hits women's hips and the whole image: do not use those two. `vulva` found the (female-looking) mix on the base picture at 0.72, but it is the same spot, so it is not needed.
- Small false spots appear on nipples and breasts (scores 0.26 to 0.63, higher on a pass output). They are removed by taking the other people out of each person's mask (`mask - neighbours`), not by a threshold: raising the threshold would also drop the new anatomy of the pass (its penis box scored only 0.45).
- An empty detection returns an all-zero mask of the picture's size (`GrowMask` and the rest accept it), so a graph that finds nothing pastes nothing and does not fail.
- Order of the graph: Qwen pass for the women (female LoRA only), Qwen pass for the man (male LoRA only), both from the drawn picture; SAM on the drawn picture and on each pass output; zone = spots of the picture and of the pass inside that person's mask, grown 36 px, blurred (radius 14), pasted women first and then the man. Result on the base picture: 2.9 % of the frame changed, a whole man's groin and nothing above the waist; with the whole body as the mask instead the torso was repainted smoother and halos showed around the women (`g18_pp1`, do not use). Lab files: `g18_pp1_*` (whole-body mask), `g18_pp2_zone` (zones), `g18_code1`, `g18_code2_zone`, `g18_code3_*` (graph built by the app code).
- On `g18_v2` the women's pass did nothing: in that pose their groin is hidden, SAM found no spot on them, nothing was pasted.
- Regression check on `pose_sbs` (three standing side by side, 1024x1024). **Correction:** the first run (old male prompt, 0.9) was wrongly called fine: the man got a scrotum and no penis. A «clearly visible penis» prompt at 0.85 to 1.2 doubled the penis in about half the seeds. With male LoRA 0.7, the «exactly one flaccid penis» prompt and the double-penis negative, 4 of 4 seeds gave one natural penis, and the full graph (`g18_code5_*`) gives one penis on both `pose_sbs` and the hybrid `g18_v2`; faces, hair, hands, tails and background identical. SAM cannot tell one penis from two (a single one also gave two boxes), so there is no automatic check; regenerate on a rare double. Known: the pasted pubic hair can be darker than the original at the seam (colour match not done). Women's pass on a picture where their groin is visibly wrong is still untested.

## 4. What did not work (do not retry as is)

- A tangled contact pose of three in a single pass (`contact_a`, `contact_b`, `contact_c`): either the model invents its own composition, or the pose holds with duplicated heads, knotted hands, lost faces and an unreadable contact zone. Strength and end-percent sweeps between 0.5 and 1.0, with and without the couple LoRA, did not fix it. It is a limit of the model, not of the parameters.
- Pose picture as a reference slot (`pose_hard`): the model copies the colours and the clothes of the reference, ignores the pose.
- A full-image repair pass for anatomy (`g18_v7`): fixes the groin, redraws every face.
- Image-to-image from a desaturated pose was planned as a fallback and **not run**.

## 5. Plan (in order)

1. **Masked per-person pass in the app. DONE in 0.26.13 for pictures of three** (`Pictures.comfyAnatomyPass`, see 3.3). Still to check on real pictures: women's groin visible, people overlapping strongly (masks may merge: then a zone can land on a neighbour; consider skipping when `woman` and `man` masks overlap by more than a few percent), colour match at the seam, whether pairs (her and him) should get it too (they work today, so left alone).
2. **Faces-only reference collage** for three-person pictures; keep «exactly N people, each once» in the Qwen prompt.
3. **Optional, later:** depth ControlNet (`qwen_image_depth_diffsynth_controlnet`, from the same Comfy-Org repository as the canny one) with a depth pass exported from the owner's 3D scene, which should give cleaner limbs than canny; and staged pictures: a pair first (works already), the third person added by a masked pass with a control picture limited to that region.
4. **Not now:** tangled three-person contact poses in one pass.

## 6. Open questions

- Does the women-only pass (SEXGOD only) fix the female side as cleanly as the male pass fixed the male side? Needs a test on a picture where a woman's groin is visible and wrong (a penis on Marisol appeared once, `pose_hard`). In the app the pass is in place but unproven for them.
- Colour match and feather width at the paste seam.
- Whether SAM 3.1 separates three people in contact well enough to use as masks. Standing and kneeling side by side: yes (3.3). Tangled contact: not tried.
- Qwen Lightning makes a painterly, oversaturated look; v3 (24 steps, no Lightning) took over 8 minutes and looked more photographic. Not decided.

## 7. Crop pass in the app (0.26.16)

The man's pass now runs on a crop of his groin lifted to 1024 px (`src/pictures-crop.js`): zone mask by SAM 3.1 → square crop (×1.8, ≥288 px) → one male pass with colour match (`reinhard_lab`) → scaled back, pasted through the feathered zone mask on a canvas. `wavelet` colour stays rejected (ghost of the old member). Orientation finding stays in `ZONE.sayMan` (camera at waist height, member on top of the scrotum, back of the shaft to the camera). Open: the «difference zone» for a member drawn far from the groin is not in the crop path; the pose-reference rod and the smudge on Mia's thigh at 45° are not touched by this step.

## 8. Neutral pose foundation, and what the crop pass does to a good picture (0.26.17)

- Pose picture as image1 (a neutral colour-coded mannequin trio, turned ~25°, cleaned of its member and scrotum; `pose25_s5`) plus a face collage as image2, the first pass with 18+ LoRAs. Qwen builds the picture on image1, so without a pose picture a face-only reference gives a close, dressed portrait.
- First pass, male LoRA strength (two seeds each, `r25_*`): **0.5** gave a clean full-length trio 2 of 2 (one natural short relaxed member, no stray parts on the women); **0** gave a blank or woman-shaped groin on the man (seed 2: a cleft, the female LoRA bleeds onto him) and drifted to a closer framing in seed 1; **0.25** drifted or stayed blank. So «make everybody female, then draw the member» does not hold: the female LoRA feminizes his groin. Keep 0.5.
- Crop pass on top (this build: paste mask old ∪ new, zone stretched up 25 %): on the good `r25_A_s2` it made the member half-erect and shifted (worse); on the hard `g18lab_sbs` seed 12 it gave a round bulb with a small tip. The mask bug is gone (nothing is cut, no seam), the problem is the redraw itself. One seed each: a hypothesis, not statistics.
- Conclusion for the next step: the first pass on the pose foundation is the main path; the crop pass becomes a repair that is not run on a good result (a button, not automatic), or is dropped. The 45° button stays out. The source of the mannequin (found by the owner in low quality, then cleaned and rotated by Qwen) is not clean for a public repo: a mannequin made in Blender would be.

## 9. Own mannequin from Blender (after 0.26.18)

`assets/pose-trio.png`: a stylized trio built in Blender (Skin modifier + subdivision, glossy flat colours, 85 mm camera, group turned 25°). It replaces the mannequin the owner found, which has no clear licence and was cleaned by Qwen. Result with the male LoRA 0.5 at the first pass, two seeds each: no framing sentence → 1 clean (but too close) and 1 with male parts on both women; with the full-length framing sentence (see HISTORY) → 2 clean full-length trios. A stylized figure steers composition less than the old realistic mannequin, so the framing sentence is part of the recipe. Not yet in the app.


## 10. Dressed control series: where does the leak come from? (2026-12-26, no build change)

Same trio, same pose, same 10 seeds (1-10), swimwear, **no 18+ LoRA at all** (Qwen Image Edit 2511 Q4_K_M + Lightning 8 steps, 1024x1024). Counted by the author from contact sheets at ~340 px, not yet by an independent checker.

| | base: colour mannequin as image 1 + face sheet | depth: `qwen_image_depth_diffsynth_controlnet` 0.9, end 0.5, face sheet only |
|---|---|---|
| three whole people, own faces, right order | 10/10 | 10/10 |
| ears and tail only on Mia | **10/10** | **5/10** (ears on others in seeds 1, 2, 4, 8, 10) |
| clothes as asked (man bare-chested) | 9/10 (seed 5: grey shirt from the face sheet) | 5/10 (shirt in 2, 3, 5, 8, 10) |
| all of it | **9/10** | **3/10** (6, 7, 9) |

- The colour mannequin is not the cause of the leak: without the 18+ LoRAs it is clean. The colours seem to tell the model who is who, which a grey depth map cannot. **Do not replace the mannequin with depth.** Depth together with the mannequin: not tried.
- So the main suspect is the 18+ LoRAs acting on the whole frame (section 2, point 3). Still a hypothesis: this series only shows that everything else is clean.
- The shirt comes from the collar visible in the man's face crop: crop the face sheet tighter.
- LoRA per mask through hooks (`CreateHookLoraModelOnly` + `PairConditioningSetProperties` with a mask) does **not** work on the GGUF model: every block fails with «The size of tensor a must match the size of tensor b» (hook LoRAs patch the packed weights). It would need a non-GGUF model.
- Speed: 8.6 s per step (~72 s a picture) with Blender and Chrome closed; 100-180 s per step with them open (their ~1.5 GB of VRAM pushes the model over 12 GB).
- Files on the owner's PC: `output/genie-lab/c28_base_s*`, `c28_depth_s*`; `input/genie-lab-out/c28_depth.png`, `c28_masks.png` (one flat colour per person), `c28_sheet.png`.
- Next idea: first pass on the mannequin **without** the 18+ LoRAs, then the existing per-person masked pass (0.26.13) adds each LoRA only inside its own person.

## 11. Two steps and the stance (2026-12-26/27, no picture pipeline change on by default)

- **Two steps (0.28.1), counted by the owner: 0 of 5 clean. Dropped.** Ears and tail were right in 4 of 5 and the man whole in 4 of 5, better than one step (3 pictures: 1 and 0). But without a body LoRA the first pass does not undress people: they stay in swimwear, become dolls or stay plastic mannequins, and the second pass then pastes a patch onto that. «Completely naked» in the prompt did not change it.
- So on Qwen 2511 Q4: with the body LoRAs the traits mix, without them there is nothing to work on. LoRA per mask would solve it, but it fails on the GGUF file (section 10).
- **Stance (dressed tests).** The women bend one leg in front of the other. Words («legs straight, parallel») changed nothing, 0 of 3. Mannequins with legs apart as the reference changed nothing, 0 of 5: from the pose picture Qwen takes the colours, hardly the stance.
- Mannequin + depth ControlNet of the same pose: strength 0.9 / end 0.5 holds the stance but plastic limbs come through (3 of 3). 0.45 / 0.3 gave 4 clean of 6 (the others: a blue rubber man; ears on Marisol). Old mannequin as the reference + new depth 0.45 / 0.3: no plastic, but the stance is lost and seed 3 leaked ears.
- Not tried: a photo of three people in the right stance as the pose picture; another model (MOSS-Image: a box with its own caption per person, not GGUF).

## 12. The LoRAs of a pair on the trio (0.28.3, 2026-12-27): dropped

- Idea: a pair with a man works with couple 1.0 + male 0.4 and no female LoRA, so the posed trio got the same (`poseSplit: 'pair'`).
- The owner's verdict on his test pictures: mostly dressed, the man's anatomy there every time but upside down, patched or deformed. Much like the two-step run (section 11). **Dropped**, the switch stays off.
- Read together with sections 10 and 11: without the female LoRA the women stay dressed; with it the traits mix. Third miss in a row on the same model, so no more LoRA mixes on Qwen 2511 Q4 for a naked trio.
- Untested guess for the deformed anatomy: size. In a full-length trio at 1024 px the groin is only a few dozen pixels, in a pair it is much larger.
- Next (not started): Qwen-Image 2.1 int8 (about 13 GB, up to 10 references, a ControlNet, not GGUF, research licence). First check there: does a LoRA inside a mask work (hooks)? If not, stop.
- What does work today: the DRESSED trio on the mannequin picture, 9 of 10 clean (section 10), and pairs.
