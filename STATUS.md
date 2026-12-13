# STATUS — Genie

Build: **0.4.0** (stage 0.4 «Pictures II»).

## Done
- Repo skeleton: `build.js` (dist/genie.html + site/), CI as before, tests.
- `src/core.js`: safety filter (ported), Jin card + validation, prompts (opening byte-identical; mode / length / 18+ / language / time / overused phrases in the tail), providers OpenRouter + local (KoboldCpp / LM Studio / Ollama) + stub, streaming (SSE) with Stop and fallback, spend counter + daily limit, export / import (no keys).
- `src/ui.js`: chat (edit / delete / copy / regenerate with versions ‹ › / continue), mode + length chips, 18+ switch with confirm, settings (providers, models list with prices, SpaceDream key, reply language, your name), character editor, export / import, static avatar (tap = full height).
- Tests: `node tests/core.test.js` (26), `tests/ui.chat.js` (browser, optional).

- 0.2.0 `src/memory.js`: facts (+dedupe, pinned), journals, cascaded summaries + fact extraction in the background (`maintain`), recall from the whole history (BM25, EN/UK/RU stems, free), «remember this» (words + 📌), crisis line (once a day, dismissable), time-gap line, memory budget levels Light/Normal/Deep/Max (never above model / local context), full history in IndexedDB `genie-history`, «she writes first» after 6 h. Tests: 38 in `tests/core.test.js`, browser `tests/ui.chat.js` (reload keeps history).

- 0.2.1: Settings → Memory (level slider, live cost per reply for the current model, advanced fields, background model, restore defaults); 🧠 Memory screen (key memories, facts pin / edit / delete, journals, summaries, history search with jump, «Forget everything» also wipes IndexedDB); chat renders the last 120 messages with «Show earlier».

- 0.3.0 pictures: `src/pictures.js` (providers ported as is: OpenRouter `/images`, KoboldCpp, ComfyUI detect / workflow / queue / cancel; new prompts `faceDraft` / `outfitDraft`, `outfitKey`), `src/ui-pics.js` (draggable avatar bubble that snaps to a side, picture view = her full height in what she wears, Faces and looks: 4 variants → pick → archive, export / import `.genie-pics`, outfit picture from the face + free text with cache, Picture settings with Check buttons). Chat: hidden `[wear: …]` tag is parsed and stripped, sets «what she wears now». Tests: 49 in `tests/core.test.js`, browser `tests/ui.chat.js` (mocked OpenRouter images).

- 0.4.0 `src/ui-photo.js` + additions in `pictures.js` / `core.js`: 📷 photo of the moment (size 1:1 / 2:3 / 3:2, Solo / the two of us, one short chat call for pose + setting + caption from the last lines, drawn in what she wears, cost line, gallery); auto-selfie (hidden `[selfie: …]` tag, setting off / rare / sometimes, max per day, 20 min apart, tail line says whether allowed; opening unchanged); 📎 show her a picture (vision model → words → `[He shows you a picture: …]` in his message; picture stays in IndexedDB); draw ahead (off by default, own PC only). Picture messages (`m.pic`) show in the chat. Settings in Picture settings. Tests: 55 core, browser `tests/ui.chat.js` (photo, selfie limits, show, block).

## Next
Stage 0.5 «Polish»: several cards (list / New / Duplicate), Kindroid paste import (`parseKindroidText`), PWA install (manifest + icon), small fixes from the owner's play. Explicit (18+) pictures are NOT built: the ComfyUI / Kobold plumbing for it sits unused in `pictures.js`; ask the owner before adding it.

## Known issues
- Default OpenRouter model `deepseek/deepseek-v4-flash` ($0.09/$0.18 per 1M, checked 2026-12-13): not tried with a real key yet.
- Not ported yet (by plan): `sexify` (male companion pronouns), Kindroid import (0.5), several cards (0.5).
- History sent to the model is cut by size only (no summaries until 0.2).
- Memory background work (summaries / facts) is tested on mocks only, not on a real model yet.
- Outfit pictures are drawn on request (button in the picture view); the `[wear:]` tag only sets the text, no automatic drawing yet.
- Bubble is a simple port (drag + snap + tap), not SpaceDream's peek / ghost behaviour. Face crop for the bubble is a fixed top-of-picture square.
- Picture code is tested on mocks only (no real OpenRouter / ComfyUI / KoboldCpp yet).
- Photo / selfie / eyes are tested on mocks only. Pair photo and selfie refuse sexual words (no explicit pictures yet). Export files hold chat messages but not picture data (a picture message then shows «not on this device»).
