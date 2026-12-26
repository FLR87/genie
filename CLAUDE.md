# CLAUDE.md — Genie

Read this, then `STATUS.md`, then only the sections of `docs/TZ.md` your task touches (`grep -n '^## ' docs/TZ.md`).

## How to think while working (read before every task, apply every time)
Rules for experiments, fixes and anything where "did it work?" is the question (from the owner, via Opus 5.6):
1. **Agree first what "done" means.** Not "looks nice" but something you can count (e.g. «N of M seeds: no male parts on the women, no tail on the wrong woman, the man's anatomy intact»). Write the criterion down before the first run.
2. **Change one thing at a time.** Otherwise you will not know what helped.
3. **To drop an idea, 2-3 bad runs are enough. To say "it works", about 10.** In between say "hypothesis", with the count (e.g. 2/2), never "fixed" / "works". Ten pictures keep the owner's graphics card at 100% for up to half an hour: run a full ten only for a candidate that already passed 2-3, and tell him the time before you start.
4. **Patching the same spot a third time? Go back to the start.** The cause is probably earlier in the chain.
5. **The last word is the owner's eyes or a measurement.** The author is always a bit in love with his own work. Another model can help to check, but it shares the same blind spots and is not proof. Report a miss as plainly as a hit.
6. **These are advice, not law.** They came from a model, so a model agreeing with them proves nothing. If a rule only burns time here, say so and step away from it.

## What it is
Genie is a one-page AI companion chat (like Kindroid, without any game): seven built-in characters, **Jin** (warm, wise, a genie; the default), **Marisol** (hot-blooded, funny, acts first), **Ruta** (dry humour, a mind of her own) **Mia** (a cheeky harbour bartender with cat ears and a telltale tail), twins **Kira** and **Lara**, and **Astra** (a digital reader with dark glasses and black cat ears), plus any the owner makes (slots; one active at a time, each with her own chat, memory, wardrobe and pictures), memory, four modes (Talk / Companion / Roleplay / Story), an 18+ switch, and pictures (her avatar, faces, a photo of the moment, auto-selfies, showing her a picture). It runs in the phone browser from GitHub Pages (https://flr87.github.io/genie/). The AI is the owner's own: OpenRouter key, or a model on his PC (KoboldCpp / LM Studio / Ollama), or a free test stub. Pictures: OpenRouter, KoboldCpp or ComfyUI on his PC.

Most of the code is **ported from SpaceDream** (public repo `FLR87/flr87.github.io`, files `src/companion.js`, `src/ui-companion.js`). Port, do not reinvent. See TZ «Port map».

## Core rules (check every change)
- **Safety filter is code, not just prompt:** every character is an adult (18+); hard bans in every mode, 18+ on or off: minors, bestiality, incest, non-consent, real people. Ported from SpaceDream `checkText` / `MINOR_*` / `HARD`. Never weaken it.
- 18+ is off by default. Explicit pictures only with 18+ on **and** a local picture provider (KoboldCpp / ComfyUI), as in SpaceDream.
- API keys and tokens live only in localStorage, never in an export file, never in the repo.
- The repo is public: never commit chats, memories, pictures of the owner, keys, or anything personal. Default key memories stay generic.
- Rules and prompts live in `src/core.js` (no DOM, Node-testable). The UI only shows state and calls core.
- Storage keys start with `genie.` and the IndexedDB is `genie-pictures` (same origin as SpaceDream: never touch `spacedream.*` keys except reading `spacedream.apikey` / `spacedream.localtoken` as a fallback when the owner taps «Use SpaceDream's key»).
- The prompt opening (rules, character, key memories) is byte-identical between calls so the provider's prompt cache works; changing state goes at the end.

## Spending the AI budget (owner is on a limited Claude plan)
Save usage by reading and running less, **never by checking less**.
- **Port by grep, never by reading whole files.** Clone SpaceDream shallow into `/tmp/sd` (`git clone --depth 1 https://github.com/FLR87/flr87.github.io /tmp/sd`), find a function with `grep -n 'function name' /tmp/sd/src/companion.js`, read only its range with `sed -n 'a,bp'`. Never open `/tmp/sd/dist`, `site`, `stable`, `docs/*.txt`, `src/avatar-*.js`, `src/logic.js`, `docs/TZ.md` (huge, not needed).
- Never read `assets/*` or any data URL. Pictures are inlined by `build.js`.
- Keep every source file under ~900 lines; split when it grows. Don't re-read a file (range) you already read this session unless it changed.
- New tests go at the end of the right test file; don't read a test file whole to add one.
- Run what the change needs: `node tests/core.test.js` always before a push; browser tests (`tests/ui.*.js`) only when the UI changed, only the matching one; `node build.js` only when a build is part of the result.
- **One stage step = one session = one push.** Short reports to the owner in Ukrainian: what was done, what came out, what's next. No code retelling.
- Ask only when it's really unclear and a wrong guess means a big redo; otherwise take the sensible reading, say which, go (the owner works from his phone).
- New UI screens: show a quick preview (static HTML or a screenshot) for approval before building the real thing only when the layout is new and big.

## Files
- `src/character-jin.js`, `src/character-marisol.js`, `src/character-ruta.js`, `src/character-mia.js`, `src/character-twins.js`, `src/character-astra.js` — the built-in cards (data only); `src/characters.js` — `BUILTIN`, their list. **A new built-in character** = a card file + its line in `BUILTIN` (it moves in by itself once, flag `genie.<id>`) + `assets/<id>-ref.jpg` (832×1248, open stance, hands at her sides) and `assets/<id>-face.jpg` (512×512) + its file and id in `build.js` (`AVATARS`). The card is public: what the owner tells about himself goes into her fields on his device, never here. An invented adult: never a real person, never somebody from a game or film. A trait of one character stays in her card; `RULES` in core.js are for everybody.
- `src/core.js` — prompts, modes, memory, safety, AI providers, picture providers. No DOM. `module.exports` for tests. **Version: `const BUILD = 'x.y.z'`** (only place to change it).
- `src/shape.js` — the shape of a reply: cuts stock openings and endings, asks for a different shape each time. No DOM.
- `src/chatlog.js` — the open chat as plain text for the owner to send (never keys, memories, private thoughts). No DOM.
- `src/ui.js` — chat, character editor, memory screen, settings, pictures UI.
- `src/ui-zoom.js` — the full-screen picture viewer (`U.zoom(src)`, `data-big`).
- `src/ui-fix.js` — «✨ Improve» (faces and hands found by SAM 3.1, `Pictures.comfySpots`) and «Fix a spot» in the viewer: cut a circle, redraw it large (`Pictures.fixDraft`, ComfyUI with Qwen only), merge, undo (`p.prev`).
- `src/index.html` — page shell + CSS, placeholders `/*CORE*/`, `/*UI*/`, `/*AVATAR*/` filled by `build.js`.
- `assets/<id>-ref.jpg` (full-length reference, the base for every later picture of her), `assets/<id>-face.jpg` (square portrait for the bubble and her slot), for every built-in character — inlined by `build.js` as `AVATARS[id] = { ref, face }`.
- `build.js` — builds `site/` (Pages) and `dist/genie-v<x.y.z>.html` (one self-contained file); bumps `build-number.txt` (version `x.y.z.b`).
- `tests/core.test.js` — Node tests, no dependencies. `tests/ui.*.js` — optional Playwright tests on `dist/genie.html` with mocked endpoints.
- `docs/WILL.md` — spec of her will, moods, private thoughts (Part A, 0.12.0) and the relationship / open threads (Part B, 0.13.0).
- `docs/BOOKS.md` — reading a book together (0.14.0): `src/books.js` (no DOM) and `src/ui-books.js`.
- `docs/TZ.md` — the spec. `STATUS.md` — current state only (short). `docs/HISTORY.md` — per-version notes, newest first (grep, don't read through). `docs/STATUS-HISTORY.md` — the old per-version «Done» list of `STATUS.md` (0.1–0.9.7, grep). `docs/IDEAS.md` — owner's ideas bank: not requirements, never implement without his approval.
- `.github/workflows/pages.yml` — tests → build → deploy `site/` to Pages.

## Working with the owner
- Reply in **Ukrainian**. Code, comments, commits and repo docs in **English**.
- Before every push: `node tests/core.test.js` must pass (a push to main publishes).
- After every finished change: update `STATUS.md` (build, done, next) and add a note at the top of `docs/HISTORY.md`. Keep this file short: rules and the file map only.
