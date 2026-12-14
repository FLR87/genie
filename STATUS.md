# STATUS — Genie

Build: **0.9.17** (explicit pictures on top of the finished spec 0.1–0.5).

## Done
- Repo skeleton: `build.js` (dist/genie.html + site/), CI as before, tests.
- `src/core.js`: safety filter (ported), Jin card + validation, prompts (opening byte-identical; mode / length / 18+ / language / time / overused phrases in the tail), providers OpenRouter + local (KoboldCpp / LM Studio / Ollama) + stub, streaming (SSE) with Stop and fallback, spend counter + daily limit, export / import (no keys).
- `src/ui.js`: chat (edit / delete / copy / regenerate with versions ‹ › / continue), mode + length chips, 18+ switch with confirm, settings (providers, models list with prices, SpaceDream key, reply language, your name), character editor, export / import, static avatar (tap = full height).
- Tests: `node tests/core.test.js` (26), `tests/ui.chat.js` (browser, optional).

- 0.2.0 `src/memory.js`: facts (+dedupe, pinned), journals, cascaded summaries + fact extraction in the background (`maintain`), recall from the whole history (BM25, EN/UK/RU stems, free), «remember this» (words + 📌), crisis line (once a day, dismissable), time-gap line, memory budget levels Light/Normal/Deep/Max (never above model / local context), full history in IndexedDB `genie-history`, «she writes first» after 6 h. Tests: 38 in `tests/core.test.js`, browser `tests/ui.chat.js` (reload keeps history).

- 0.2.1: Settings → Memory (level slider, live cost per reply for the current model, advanced fields, background model, restore defaults); 🧠 Memory screen (key memories, facts pin / edit / delete, journals, summaries, history search with jump, «Forget everything» also wipes IndexedDB); chat renders the last 120 messages with «Show earlier».

- 0.3.0 pictures: `src/pictures.js` (providers ported as is: OpenRouter `/images`, KoboldCpp, ComfyUI detect / workflow / queue / cancel; new prompts `faceDraft` / `outfitDraft`, `outfitKey`), `src/ui-pics.js` (draggable avatar bubble that snaps to a side, picture view = her full height in what she wears, Faces and looks: 4 variants → pick → archive, export / import `.genie-pics`, outfit picture from the face + free text with cache, Picture settings with Check buttons). Chat: hidden `[wear: …]` tag is parsed and stripped, sets «what she wears now». Tests: 49 in `tests/core.test.js`, browser `tests/ui.chat.js` (mocked OpenRouter images).

- 0.4.0 `src/ui-photo.js` + additions in `pictures.js` / `core.js`: 📷 photo of the moment (size 1:1 / 2:3 / 3:2, Solo / the two of us, one short chat call for pose + setting + caption from the last lines, drawn in what she wears, cost line, gallery); auto-selfie (hidden `[selfie: …]` tag, setting off / rare / sometimes, max per day, 20 min apart, tail line says whether allowed; opening unchanged); 📎 show her a picture (vision model → words → `[He shows you a picture: …]` in his message; picture stays in IndexedDB); draw ahead (off by default, own PC only). Picture messages (`m.pic`) show in the chat. Settings in Picture settings. Tests: 55 core, browser `tests/ui.chat.js` (photo, selfie limits, show, block).

- 0.5.0: several characters (tap her name in the header: Talk / Duplicate / New / delete; each has its own chat, memory, pictures, wear), Kindroid paste import in the character editor (`parseKindroidText`), PWA (manifest, icons, service worker with network-first cache; only on the Pages site). Tests: 57 core, browser `tests/ui.chat.js` (incl. cards).

- 0.6.0: explicit (18+) pictures. `Pictures.explicitOk(st)` = 18+ on AND picProvider comfy / kobold (never OpenRouter). Photo sheet gets a Dressed / Explicit (18+) switch (only then); explicit = naked, ComfyUI anatomy LoRAs and the negative prompt without «nudity» are used (plumbing from SpaceDream). Auto-selfie may be explicit only under the same rule. Pose idea may be intimate. Hard bans and adult-age checks unchanged. Outfit / face pictures stay ordinary clothing.

- 0.7.0: outfit pictures follow her clothes: setting «When she changes clothes» ask (default; a button «Draw her in this» under the chat) / auto (her own PC only, OpenRouter still asks) / off; replaces the old draw-ahead checkbox (migrated to auto). Ukrainian replies with Russian words (`russianLeak`) are rewritten once by one extra cheap call (`cleanUkrainian`, cost counted); only in Ukrainian mode, never on aborted / cut replies.

- 0.7.1: pictures hold their place in the chat. A photo / selfie is a message with `pending` (saved with the chat); the sheet closes at once, drawing runs in the background with Cancel; closing the page or locking the phone keeps it: ComfyUI results are picked up by prompt id after a reload (`comfyResult` now ignores network blips), anything else shows «interrupted» + Try again. Pending messages are never sent to the model.

- 0.8.0 wardrobe (`src/ui-wardrobe.js`, header 👗): per-character `genie.wardrobe.<id>`: items (name, category, description, optional picture) and outfit slots (name, description, picture, ★ favourite, 🔒 lock). Slots appear by themselves when a new look is drawn (`U.onLook`, one per combination, cap 60). Reserved: Usual, and Naked (only with 18+ AND a local provider). Fill from a picture or from her render with the vision model (`Pictures.clothesPrompt/parseClothes`); mix several items into an outfit; item pictures go to the picture model as extra references. 18+ no longer has a photo switch: `Pictures.nudity(what she wears)` decides, nude renders need `explicitOk`; otherwise refused with a clear message. She is told what she wears in the tail (`opt.wear`).

- 0.9.0 her initiative: she restates everything she wears in `[wear:]` (so taking off one piece works step by step, «topless» / «nothing, completely naked» are read by `nudity`); the tail carries her wardrobe (`wardrobeLine`: piece and outfit names) and, outside Talk, an invitation to change clothes now and then on her own (and, with 18+, to undress gradually); setting «Her own initiative with clothes» (Picture settings). Wardrobe button «👗 She chooses»: one short chat call (`chooseAsk`, random categories, `parseChoice`), saved to the next slot, worn and drawn. Not built: the filmstrip album of undressing steps.

- 0.9.1 picture queue (`run` / `dequeue` in `ui-pics.js`): every picture (photo, selfie, outfit, «She chooses», faces) joins one FIFO line, one drawn at a time, none is refused as «busy». The 🖼 chip (top right) opens the queue: remove any entry, also the one being drawn (ComfyUI is interrupted). A removed photo loses its chat placeholder. The old Cancel buttons are gone (hidden).

- 0.9.2 what she wears is a list of pieces (`genie.worn.<id>`, with `genie.wear.<id>` as its text): she changes ONE piece with hidden `[off: piece]` / `[on: piece]` (several allowed), a whole outfit with `[wear: …]`; the code keeps the rest, derives topless / bottomless / naked from the pieces (`bareState`, `piecesText`) and tells her the exact list in every tail. Wardrobe top shows the pieces as chips (✕ takes off) + «put on». Replaces the 0.9.0 «restate everything» rule.

- 0.9.3 clothes safety net: when a reply talks about clothes (`Core.clothesChange`, UK / RU / EN words such as «босоніж», «зняла», «takes off») but has no `[wear/off/on]` tag, one short call (`clothesCheckAsk` / `parseClothesCheck`, temperature 0, cost counted as «other») reads the real change out of the text and feeds the same flow (pieces, ask / auto drawing).

- 0.9.4 pieces fixes (owner's play): garment classes in English / Ukrainian / Russian (`CLS` in `pictures.js`) so «чоботи» matches boots and nudity is read from Cyrillic pieces too; «barefoot» is a real piece (taking the last shoes off leaves her barefoot; the picture prompt says «bare feet, no shoes, no socks, even if the reference shows shoes»); Cyrillic pieces are translated to English once by one short call (`translateAsk`) before they are stored or drawn; opening the wardrobe repairs an old Cyrillic list. Slots drawn before this (e.g. with «босоніж») can be redrawn with «Draw again».

- 0.9.5 every clothes text sent to the picture model is English: `U.english` translates a Cyrillic description (wardrobe «Draw again», picture view) first and the slot keeps the English text; the prompt also reads a raw «босоніж / босиком / без взуття» as bare feet.

- 0.9.6 English inside, the player's language outside (as in SpaceDream): every tag from a reply (`wear / off / on`, the selfie scene) is turned into English once when it arrives (`U.normTags`, `U.toEnglish`, one batched call only if there is Cyrillic) and stored in English; what he reads is translated from the English base and cached in `genie.tr.<language>` (`U.trGet / trFill / trOne`): wardrobe pieces, slot and item names and descriptions, selfie captions. Language = the chosen reply language, or that of his last message.

- 0.9.7 the bubble and every small face (header, chat, character list) show her NOW: `U.faceHook` cuts the face from the picture drawn for what she wears now (cached per picture), and falls back to her plain face when that outfit was never drawn. Repainted when she changes clothes or a look is drawn.

## Next
Nothing planned. First thing: play with a real OpenRouter key and a real ComfyUI and fix what shows up («small fixes from the owner's play»). Ideas that need approval: voice, interface languages (see `docs/IDEAS.md`).

## Known issues
- Default OpenRouter model `deepseek/deepseek-v4-flash` ($0.09/$0.18 per 1M, checked 2026-12-13): not tried with a real key yet.
- Not ported yet (by plan): `sexify` (male companion pronouns), Kindroid import (0.5), several cards (0.5).
- History sent to the model is cut by size only (no summaries until 0.2).
- Memory background work (summaries / facts) is tested on mocks only, not on a real model yet.
- Outfit pictures are drawn on request (button in the picture view); the `[wear:]` tag only sets the text, no automatic drawing yet.
- Bubble is a simple port (drag + snap + tap), not SpaceDream's peek / ghost behaviour. Face crop for the bubble is a fixed top-of-picture square.
- Picture code is tested on mocks only (no real OpenRouter / ComfyUI / KoboldCpp yet).
- Photo / selfie / eyes are tested on mocks only. Pair photo and selfie refuse sexual words unless explicit pictures are allowed (18+ and a local provider); explicit is untried on a real ComfyUI / KoboldCpp. Export files hold chat messages but not picture data (a picture message then shows «not on this device»).
- A duplicate of Jin has no built-in avatar (the built-in face belongs to id `jin`); make its face in Faces and looks. Deleting a character wipes its chat, memory and pictures from this device.
- PWA install and offline use not tried on a phone yet.
