# GROUP-18-LAB: findings on 18+ pictures of three adults (lab notes, 2026-12-23/24)

Written after a night of experiments in the owner's own ComfyUI (Qwen Image Edit 2511 Q4_K_M, GGUF). Nothing here is on `main`; the code side is only the 0.26.12 stack clean-up on branch `exp/group-18-fix`. This file is the plan for the next step (the masked per-person pass) and the record of what did and did not work, so nobody repeats the dead ends.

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
2. Edit pass on it: the same workflow with **only the male LoRA** (0.9), **no female LoRA**, one reference (the picture itself), prompt «change only the groin of the man, keep everything else exactly the same … male anatomy only, remove any female-shaped mound». Negative: `vulva, labia, female genitals on a man, female pubic mound`.
3. Cut the result by a feathered mask (ellipse in the lab, SAM 3.1 of that person in the app) and paste it over the original. Everything outside the mask stays pixel-identical.

Lab files: `g18_v7_fix_m09` (full pass, faces changed: do not use), `g18_v9_patched` (paste, faces kept), `g18_v12_onv2_patched` (same on the owner's base picture `g18_v2`). Both showed a normal male groin and no change elsewhere. Seam and pubic-hair pattern still need work (more feather, colour match).

The mirror pass for women is expected to be the same with only SEXGOD. **Not tested yet.**

### 3.2 ControlNet for pose
- Canny of a posed mannequin render, `ImageScale` to 1024, `Canny` (low 0.04 / high 0.12 for a 550 px source; 0.05 / 0.15 for a 2048 px render), `QwenImageDiffsynthControlnet` between `shift` and `CFGNorm`.
- Standing side by side: very good (`pose_sbs`, without ControlNet, already held three whole people, own faces, correct anatomy per person, tail only on Mia).
- Lying and sitting: close to the pose; with strength 0.9 and `end_percent` 0.5 the limbs are clean but the pose loosens; at strength 1.0 and end 1.0 the pose holds but limbs tangle and people are cloned.
- Colour-coded mannequins give automatic per-person masks by hue (`mask_hard_mia/marisol/man.png` in ComfyUI `input`). Grey mannequins do not.
- The face reference must be a collage of faces only (crop the top of each reference), or clothing leaks.

## 4. What did not work (do not retry as is)

- A tangled contact pose of three in a single pass (`contact_a`, `contact_b`, `contact_c`): either the model invents its own composition, or the pose holds with duplicated heads, knotted hands, lost faces and an unreadable contact zone. Strength and end-percent sweeps between 0.5 and 1.0, with and without the couple LoRA, did not fix it. It is a limit of the model, not of the parameters.
- Pose picture as a reference slot (`pose_hard`): the model copies the colours and the clothes of the reference, ignores the pose.
- A full-image repair pass for anatomy (`g18_v7`): fixes the groin, redraws every face.
- Image-to-image from a desaturated pose was planned as a fallback and **not run**.

## 5. Plan (in order)

1. **Masked per-person pass in the app.** After the group picture: SAM 3.1 finds each person (reuse `comfySpots` / `samWorkflow`, text prompts per person), then one edit pass per person with only the LoRA for that person's sex, then a feathered paste-back into the original. Order: women first, then the man, each limited to its own mask so a later pass cannot touch an earlier fix. Skip or warn when two masks overlap strongly (contact): there is no safe per-person split there yet. This is `docs/GROUP.md` step B2.
2. **Faces-only reference collage** for three-person pictures; keep «exactly N people, each once» in the Qwen prompt.
3. **Optional, later:** depth ControlNet (`qwen_image_depth_diffsynth_controlnet`, from the same Comfy-Org repository as the canny one) with a depth pass exported from the owner's 3D scene, which should give cleaner limbs than canny; and staged pictures: a pair first (works already), the third person added by a masked pass with a control picture limited to that region.
4. **Not now:** tangled three-person contact poses in one pass.

## 6. Open questions

- Does the women-only pass (SEXGOD only) fix the female side as cleanly as the male pass fixed the male side? Needs a test on a picture where the mix shows on a woman (a penis on Marisol appeared once, `pose_hard`).
- Colour match and feather width at the paste seam.
- Whether SAM 3.1 separates three people in contact well enough to use as masks. The `contact_canny_*` edge pictures suggest the bodies are readable, but masks were not tried.
- Qwen Lightning makes a painterly, oversaturated look; v3 (24 steps, no Lightning) took over 8 minutes and looked more photographic. Not decided.
