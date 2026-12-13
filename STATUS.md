# STATUS — Genie

Build: **0.2.1** (stage 0.2 «Memory» complete).

## Done
- Repo skeleton: `build.js` (dist/genie.html + site/), CI as before, tests.
- `src/core.js`: safety filter (ported), Jin card + validation, prompts (opening byte-identical; mode / length / 18+ / language / time / overused phrases in the tail), providers OpenRouter + local (KoboldCpp / LM Studio / Ollama) + stub, streaming (SSE) with Stop and fallback, spend counter + daily limit, export / import (no keys).
- `src/ui.js`: chat (edit / delete / copy / regenerate with versions ‹ › / continue), mode + length chips, 18+ switch with confirm, settings (providers, models list with prices, SpaceDream key, reply language, your name), character editor, export / import, static avatar (tap = full height).
- Tests: `node tests/core.test.js` (26), `tests/ui.chat.js` (browser, optional).

- 0.2.0 `src/memory.js`: facts (+dedupe, pinned), journals, cascaded summaries + fact extraction in the background (`maintain`), recall from the whole history (BM25, EN/UK/RU stems, free), «remember this» (words + 📌), crisis line (once a day, dismissable), time-gap line, memory budget levels Light/Normal/Deep/Max (never above model / local context), full history in IndexedDB `genie-history`, «she writes first» after 6 h. Tests: 38 in `tests/core.test.js`, browser `tests/ui.chat.js` (reload keeps history).

- 0.2.1: Settings → Memory (level slider, live cost per reply for the current model, advanced fields, background model, restore defaults); 🧠 Memory screen (key memories, facts pin / edit / delete, journals, summaries, history search with jump, «Forget everything» also wipes IndexedDB); chat renders the last 120 messages with «Show earlier».

## Next
Stage 0.3 «Pictures I» (avatar bubble, picture providers + settings, faces / looks / 4 variants, face screen, outfit pictures, faces export / import).

## Known issues
- Default OpenRouter model `deepseek/deepseek-v4-flash` ($0.09/$0.18 per 1M, checked 2026-12-13): not tried with a real key yet.
- Not ported yet (by plan): `sexify` (male companion pronouns), Kindroid import (0.5), several cards (0.5).
- History sent to the model is cut by size only (no summaries until 0.2).
- Memory background work (summaries / facts) is tested on mocks only, not on a real model yet.
