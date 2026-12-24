# GROUP: rooms with several characters, and pictures of three (spec)

Written against build 0.18.2 (commit 4c8b0b7). Line references are function names: find them with grep, do not read whole files.

## Goal

The owner sits in one room with at least two characters (Marisol and Ruta first). Each stays herself: own card, own voice, own memory. They talk to him and to each other, he chooses how much that costs, and the app draws all three of them in one picture: right faces, right clothes, right poses, close-ups included.

**Definition of done:** the six benchmark scenes below give a picture the owner would keep in at least 3 tries out of 4, and the app hides or redraws most of the rest by itself. «No artifacts ever» is not a promise any current model can keep; a high keep rate plus automatic redraws is the target.

## Hard rules

- **Never merge characters into one card or one prompt.** One reply = one call = one character's opening.
- Solo chats work exactly as before. A room is an addition, not a rewrite.
- All safety rules of CLAUDE.md hold per person: every member of a room and the player must be an adult, `checkText` runs on every reply, explicit pictures only with 18+ on and a local picture provider.
- **An explicit picture the app draws never leaves his PC**, including for checking: no cloud model looks at a result. Changed by the owner, 2026-12-20: a picture that **he himself picks** to read (📎 the pose, «Show her a picture») may go to the vision model he chose in Picture settings (`eyesModel`, OpenRouter by default); the reader is always told to describe bodies and poses only, never faces or identity.
- The player's look is an invented, drawn avatar made in the app from words. No photo upload for it, and nothing about it in the repo.

---

## Part A: the room (text)

### Data
- A room: `{ id: 'room-<uid>', name, members: [cardId, cardId], spend: 'saver' | 'balanced' | 'lively', place }` in `genie.rooms`. Two members at first; the code takes a list, so three is a later setting, not a rewrite.
- A room's chat uses the same storage as a card's chat, keyed by the room id (`genie.chat.<id>`, IndexedDB `genie-history`, index `card`).
- An assistant message gets `who: cardId`. A message without `who` belongs to the active card, so old chats need no migration.
- Her clothes are one state per character, shared between her solo chat and the room: she is one person.
- Refactor first: helpers that silently use the active card (`wearNow`, wardrobe `KEY`, `saveMem`, `loadMem`, the name in `parseReply`) must accept a card id.

### What each one sees
- System message: her own `opening()`, byte-identical to her solo chat, so the cache keeps working.
- History: her own lines are `assistant`. Everybody else's lines are `user`, prefixed with the name (`Ruta: …`). Hidden tags and private thoughts of the other one are stripped: nobody reads minds.
- Tail, added to `tailText`: who is in the room, what the others wear, how she feels about the other one (one line), and «Write only as <name>. Never write lines, actions or thoughts for <others> or for him. You may speak to <other>, not only to him.»
- Guard in code: stop sequences for the other names; after the reply, cut everything from the first line that starts with another member's name or his name.

### Who speaks (code decides, no extra AI call)
1. Named in his message: she answers. Both named or «ви / обидві / дівчата / you two»: both, the first named first.
2. Nobody named: the one who was spoken to last, unless she has had two turns in a row.
3. Then the chance that the other one adds something depends on the spending setting. Raise it if the first reply names her or ends by turning to her.
4. Tapping a face under the input = she speaks now. Long press = she stays silent until tapped again.

| Setting | Calls per message of his | What happens |
|---|---|---|
| Saver | 1 | One answers; the other speaks only when named |
| Balanced (default) | 1–2, about 1.4 on average | The other one joins at about 40% |
| Lively | 2–3 | Both answer; sometimes a third short line between them |

Never more than 3 replies in a row without him. A «Let them talk» button runs up to 4 turns between them, shows the price before it starts, and stops when he types. `canSpend` is checked before every call.

### Memory
- Each member brings her own `mem`. **Private stays private:** a character knows nothing from his solo chats with the other one unless it was said in the room.
- What happens in the room goes into the memory of both, marked with the room's name.
- One facts call per batch for the whole room, returning `{ <cardId>: facts[], between: { note, stage } }`, not one call per character. `between` is how the two get along. It moves one step per update, like `mem.bond`.

### Screen
Slots page: «New room», pick two. In the chat: small face and name on every reply, both faces above the input (tap = speaks now), the spending setting as a chip. Regenerate, swipe, edit and continue work on the character who wrote that message.

---

## Part B: pictures of three

### What already helps
`comfyWorkflow` already sends up to three images to Qwen Image Edit 2511 (`COMFY.moreRefs: 2`). Today places 2 and 3 are used for garments. **For a group the three places are three people.** The pair photo describes him only in words (`userLooks`); he needs a real reference picture.

Consequence: with three people there is no place left for garment pictures. So the reference of each person must be a picture of her **already dressed in what she wears now**: the wardrobe's drawn look (`newestLook`, `okey`). If it has not been drawn yet, draw it first in the same queue, then the group photo.

### The player
Picture settings → «Your avatar»: words → a full-length drawn reference and a face, same stance rules as the characters (`stance`, `ARMS`), with his own small wardrobe (Usual + a few outfits). Kept on the device only.

### The pipeline
1. **Plan** (one text call, extends `photoAsk`). JSON: `preset`, `camera`, `setting`, `light`, and for each person `{ who, pose, box: [top, left, bottom, right] on 0–1000, looks_at, touches }`. Boxes may overlap when bodies do. Validate in code; a broken answer falls back to the preset's default layout.
2. **References**: image 1, 2, 3 in fixed order. The prompt names each person by image number plus two differences that are visible at a glance (hair, build, clothes), never by name alone: «the woman from image 1, honey-blonde, in the green dress, on the left».
3. **Draw** with the preset's model, steps and LoRAs.
4. **Check** (local): count people and faces. A wrong number means a new seed, at most 2 silent retries. Then show the best one with «Draw again».
5. **Repair faces**: every face smaller than about 160 px is cropped with a margin, redrawn larger with that person's face as the only reference, and pasted back with a soft edge. One person at a time, so faces cannot leak into each other.
6. Optional upscale.

Steps 4 and 5 need a local detector node. Detect it as `comfyDetect` does with everything else; if it is missing, skip the steps and say so once in Picture settings. Choose the node pack in B0.

### Models on an RTX 4070 (plan for 10 GB free)
Text runs on OpenRouter, so the whole card belongs to pictures.

- **Engine 1: Qwen Image Edit 2511 GGUF + Lightning.** Installed, takes 3 references, the 18+ LoRAs are made for it. Keep Lightning on for three references: with full CFG there are public reports of broken pictures on some sets of 3 references that come out clean with Lightning.
- **Engine 2: FLUX 3 Image Klein (int8).** 5.6B, up to 10 references, and bounding boxes in the prompt, which is exactly what «who stands where» needs. Boxes guide, they are not a mask. It wants long scene captions, so the plan call must write one. Early user reports on its hands and bodies are mixed: **test, do not trust.**
- **Hybrid:** Klein places the people, Qwen redraws the same layout with the references. Try it only if neither is good enough alone.

Rules: one engine loaded at a time; sort the queue so jobs of one engine run together; call ComfyUI's `/free` only when the engine changes. Text encoder may sit in RAM (he has 64 GB).

### Presets
Data in one table (`GROUP_PRESETS` in a new `src/pictures-group.js`), no `if` chains. Chosen by the plan, can be overridden by hand in the photo sheet. The numbers are starting points for B0.

| Preset | People | Size | References | Notes |
|---|---|---|---|---|
| solo | 1 | 2:3 | look + garments | as today |
| solo-close | 1 | as today | face or look | as today (`showDraft`) |
| duo-her-him | 2 | 2:3 | her, him | him from the avatar, not from words |
| duo-girls | 2 | 2:3 | A, B | he is behind the camera |
| pov-two | 2 + his hands | 3:2 | A, B | first person; cheapest way to have all three in the scene |
| trio-loose | 3 | 3:2 | A, B, him | standing, sitting, a bar, a walk |
| trio-close | 3 | 3:2, largest size that fits | A, B, him | embraces, a sofa, a bed; overlapping boxes, face repair always on |
| group-close | 1–2 | 1:1 | only who is in the frame | close-up with `who`; nobody else is mentioned in the prompt |

18+ versions are the same rows with a LoRA column, Engine 1 only until the lab shows otherwise. For three people start with: general LoRA 0.5, male LoRA 0.4, **couple LoRA off** (it is made for two bodies; check whether it glues the third). Never more than two 18+ LoRAs at once. Name each person's anatomy separately in the prompt, as `photoDraft` does for a pair.

### Clothes, poses, close-ups in a room
- `[wear:]`, `[off:]`, `[show:]`, `[selfie:]` belong to the character who wrote them.
- «Show me closer» in a room: the named one, else the last speaker.
- Close-up from an existing picture: tap a place on it → crop → redraw larger with that person's reference. It keeps the light, clothes and pose of the picture he is looking at.
- A series of shots takes the preset of the first frame and keeps it. Trio series: at most 4 frames.

### The six benchmark scenes
Same six for every engine and every later change, 4 fixed seeds each:
1. Marisol, Ruta and him standing at a bar, all faces visible.
2. All three on a sofa, he is in the middle, one leans on his shoulder.
3. Marisol dances with him, Ruta watches from behind with a glass.
4. POV: both women look at him across a table.
5. Both women in very different outfits (red dress; grey sweater and jeans), full length.
6. Close-up: Ruta's hand on Marisol's shoulder, no faces.

Score each 0–2: people count, faces, clothes on the right person, hands and limbs, pose as asked. **Keep** = no zero and at least 8 of 10.

---

## Stages (each: one session, one push, a working page)

| # | What | Ready when |
|---|---|---|
| A1 ✅ 0.19.0 | Card-id refactor, room data, `who`, each one's view of the history, guards. Saver setting only | Two characters answer in one chat, neither writes for the other; solo tests pass untouched |
| A2 ✅ 0.20.0 | Who speaks, Balanced / Lively, faces above the input, «Let them talk», spend per room | Call counts match the table in a test with mocks |
| A3 ✅ 0.24.0 | Room memory, `between`, privacy of solo chats | Test: a secret told to Ruta alone is absent from every Marisol prompt |
| B0 ✅ by hand, 2026-12-20 (no lab page) | `tools/lab.html`: runs the six scenes on Engine 1 and Engine 2, shows a grid, he scores by tapping, exports a table | He has picked the engine per preset by looking at the pictures |
| B1 ✅ 0.25.0 (12 presets; his wardrobe is one text) | Player's avatar and outfits; `pictures-group.js`: plan, references, presets duo and trio-loose | Scenes 1, 4, 5 reach 3 of 4 |
| B2 | Trio-close, people count, silent retries, face repair, **per-person masked pass for 18+ anatomy** (see `docs/GROUP-18-LAB.md`) | Scenes 2, 3 reach 3 of 4 |
| B3 | Close-ups with `who`, crop-and-redraw, series in a room, 18+ LoRA column | Scene 6 reaches 3 of 4; explicit pictures proven to make no cloud request (test) |

### What B0 showed (owner's RTX 4070 12 GB, one seed per scene, dressed)
- Qwen 2511 Q4 + Lightning: ~105 s, spills 4 GB to RAM; three people and their clothes never mixed; poses only roughly followed; piggyback broke (one leg, the other woman's boot), on the sofa his legs did not join his body.
- FLUX 3 Klein Q5_K_XL GGUF (16 steps): ~82 s, fits whole; follows the pose, piggyback right. Without boxes the hands of a close hug got tangled, with boxes clean. So presets carry boxes.
- Chrome or Blender holding video memory made one step take 150 s instead of 12: close them before drawing.

Left: B2, B3. Already there for one person and to be reused: finding faces with SAM 3.1 and redrawing them (`improveSpots`, for B2), «Fix a spot», close-ups and series by buttons (for B3).

Original order: A1, A2, B0, B1, A3, B2, B3. B0 comes early on purpose: if an engine cannot hold three people, that must be known before the code around it is written.

## Not now
More than three people in a picture, training a LoRA per character (the fallback if faces still drift after B2), video, voices.
