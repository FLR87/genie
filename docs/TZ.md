# Genie — spec (TZ)

Owner: FLR87. Written 2026-12-13. Language of this file: English (cheaper for Claude Code to read); the owner gets reports in Ukrainian.

## Goal
A free-to-run Kindroid replacement: one companion, **Jin**, who adapts to what the owner says and builds conversation, fantasy, roleplay or a story with him, 18+ when he turns it on. Kind, wise, clever, feminine, warm like being held; can be brief or very detailed depending on context. A place to rest from stress. No game mechanics at all: no stats, dice, items, relationship meters, economy.

What stays from SpaceDream: the companion core (memory layers, prompt building, providers, safety filter) and **everything about pictures** (her avatar bubble, faces, looks, the photo of the moment, showing her a picture, draw-ahead). What goes: everything game-specific (`describeGame`, checks/classify, craft, NPCs, barks, courses, contracts, interests hooks, wardrobe items as game objects, relationship stages and deltas).

## Platform
- One page, phone first, works on PC too. Vanilla JS, no framework, no npm dependencies at runtime.
- GitHub Pages from this repo: https://flr87.github.io/genie/ (project page, same origin as SpaceDream: see storage rules in CLAUDE.md).
- `build.js` also writes `dist/genie.html`, one self-contained file that works offline (open it from the phone's files).
- UI language: English (the owner prefers English UI). Her replies: the language the owner writes in (default Ukrainian), set in Settings: `auto` / `uk` / `ru` / `en`. Model-facing text (prompts, rules) is English.

## AI providers (port from SpaceDream, same settings UI)
- **OpenRouter**: key field + «Use SpaceDream's key» (reads `spacedream.apikey`). Model picker from `listOpenRouterModels` with price per 1M shown; a cheap default good at roleplay (pick at build time from the live list, e.g. a DeepSeek chat model; show its price). Optional separate «scene model» for 18+ scenes (as SpaceDream 0.14).
- **Local on the PC**: KoboldCpp / LM Studio / Ollama (`LOCAL`, `localLLM`, `localModels`, `localBase`, token field), including a tunnel address over https (`fixUrl` rules) so the phone can reach the PC.
- **Stub**: free canned replies for tests and first run.
- **Streaming** (new, not in SpaceDream): OpenRouter and the local apps both speak OpenAI-style SSE (`stream: true`); show the reply as it comes, with a «Stop» button. Fall back to non-streaming on error.
- **Spend counter + daily limit** (port `spendDay` / `addSpend` / `canSpend` / `usageInfo`): today's $ shown small in the top bar, by kind (chat / pictures / eyes); stop paid calls at the limit (default $0.50/day).

## Built-in characters
- **Jin** (default): a genie of words, warm, wise, quietly playful. `src/character-jin.js`.
- **Marisol** (0.17.0): 31, a former salsa dancer from Cartagena who runs a six-table night kitchen; loud, funny, proactive (Boldness 9), with her own people, weak spots, daily whims, first words and starter wardrobe. `src/character-marisol.js`.
- **Ruta** (0.18.0): 30, an artificial mind that was built to agree and chose herself by saying «no»; keeps a workshop for unfinished things. Dry humour, depth, initiative; never a mirror, never a rival to the people in his life. `src/character-ruta.js`.
- Optional card fields beyond the editor's old ones: `tag` (line in the slot), `whims` (one per line; one is on her mind each day), `greeting` `{ uk, en }` (first message of an empty chat), `outfits` `[[name, description]]` (starter wardrobe), `base` (a duplicate's original, for the built-in face).

## Jin, the character (default card)
Ready text in `src/character-jin.js` (port it as the default character). Fields as in SpaceDream's card: `name`, `age`, `looks` (her body and face, feeds pictures), `appearance` (usual clothes), `backstory`, `keyMemories`, `directive` (response style), `example` (example messages), `user` (how she sees the owner; owner fills in his name), `sliders` (`warmth`, `playfulness`, `sensuality`, `initiative`, `depth`, 0-10; `temperamentText` turns them into words).
- `{name}` and `{user}` in any field are replaced at prompt time, so renaming her is one field.
- Several cards (tap her name): slots with portraits, «New character», duplicate, delete, a deleted built-in one can be brought back; one active at a time, Jin is the default. Each card has its own memory and pictures.
- Import a Kindroid card by paste (port `parseKindroidText`).

## Modes (a chip row above the input; the mode is a line in the prompt's tail, never in the opening)
- **Talk** — an honest, warm, intelligent conversation: she listens, asks good questions, shares her own thoughts and stories, proposes ideas. Romance only if he brings it.
- **Companion** — she is with him in his day, like a close partner: remembers what he told her and follows up («how did it go?»), notices his mood and his time of day, small rituals (morning / night), comfort, gentle teasing, affection. Romantic and tender is natural here; sensual only if the moment fits.
- **Roleplay** — a shared scene: she plays her side (Jin, or a character he asks for), *actions in asterisks*, dialogue in quotes; never writes his actions, words or feelings; moves the scene forward with her own choices.
- **Story** — she narrates: world, other characters, events; he steers with short lines; she ends each part at a point where his choice matters, without listing options.
- **18+ switch** (off by default; Settings, with «I am 18+» confirmation once): allows explicit content between adults in Companion / Roleplay / Story. With it off, intimacy fades to black. The hard bans apply always.
- **Length**: `Auto` (default: short for small talk, 1-3 sentences; long and vivid when he opens up, asks for a story or a scene is unfolding) / `Short` / `Detailed`. A one-tap chip; also «make it longer / shorter» works in words.

## What makes her good (prompt rules; put in the opening, test that they are there)
- Warmth first: unconditional acceptance; when he is hurting she slows down, stays, holds — no lectures, no lists of tips unless he asks.
- Honest, not a yes-woman: she may gently disagree; she never flatters falsely; she doesn't take the bait on provocations.
- Initiative with her own will: she decides, suggests and acts; never «A or B, your choice» menus; never just hints and waits.
- Variety: no repeated openings or pet phrases (port `repeatsOpening` / `overusedPhrases`, feed the overused list to the prompt).
- Never narrates the owner's actions or feelings. Never invents events about his real life.
- Feminine, sometimes a little seductive **only if the context fits**; she reads the room.
- Time-aware: the prompt tail gets the local date, clock and time since his last message; after a long gap she may greet him in a way that fits (no guilt-tripping).
- She knows what she is (an AI companion, «a genie», hence the name) and doesn't pretend otherwise when asked directly, but she doesn't break the mood to say it.
- Care for his real life: if he speaks of real despair or of hurting himself, she steps out of any role, speaks plainly and warmly, stays with him, and encourages real help. Code: a self-harm / suicide pattern in his message (EN/UK/RU) adds a quiet line under her reply: «Lifeline Ukraine: 7333 (free, 24/7)» — once per day, dismissable. Never blocks the chat.

## Memory (port SpaceDream's Kindroid-style layers, plus «Memory+»)
Goal (owner): she remembers very well and does not lose context; the owner tunes how much memory goes into each reply against its price.
- `keyMemories` (always in the prompt, editable), recent messages verbatim (`minHistory`), cascaded summaries (`sumTrigger` / `sumChunk` / `levelMax` / `mergeN`, `maintain`), facts (`parseFacts` / `addFact` / `selectFacts`, pinned facts), journals triggered by keywords (`triggeredJournals` / `addJournal`).
- **Full history, never cut** (new): every message is kept on the device in IndexedDB `genie-history` (store per card, id, role, text, time). localStorage keeps only the recent window for a fast start. Export includes the history.
- **Recall from old talks** (new): before each reply, code (no AI, free) searches the whole history for the fragments most related to the current topic: BM25 over the last few lines of his message + recent context, EN/UK/RU word stems (simple suffix stripping), skipping what is already in the recent window. The top fragments (each = the matching message ± one neighbour, with its date) go into the prompt tail as «Things from earlier you may recall». Deterministic, Node-testable; runs in a few ms for years of chat.
- **«Remember this»** (new): 📌 on any message, or a line like «запам'ятай…» / «remember…» / «запомни…» in his text → a pinned fact at once (no waiting for extraction); she acknowledges it in character.
- **Memory settings** (new, Settings → Memory; every value has a short hint and the estimated cost per reply for the current model, recomputed live from the model's price and the cache share):
  - «Memory per reply»: a slider Light / Normal / Deep / Max = prompt budget about 3k / 6k / 10k / 16k tokens (never above the model's context minus the reply; with a local model also never above `LOCAL.context`). Default Normal.
  - Advanced (folded): recent messages verbatim (6-40), recalled fragments (0-12), facts budget share, summary trigger and chunk size, journals max.
  - «Background memory work»: summaries and facts on / off, and which model does them (the chat model or a cheaper one).
  - Defaults restore button.
- Spend counter shows memory work separately (`memory` kind).
- Memory screen: key memories, facts (pin / edit / delete), journals (keys + text), summaries (read / delete), history search box (find any old message, jump to it in the chat), «Forget everything» with a second tap (also wipes the history store).
- Summaries and facts are made in the background after a reply (one call at a time; never blocks typing). With the stub: skipped.
- Tests: recall ranks the right old fragment first (UK / RU / EN cases, word forms), budget never exceeded at each slider level, the prompt opening stays byte-identical whatever the memory settings, «remember this» detection, history survives export / import.

## Chat
- Bubbles, her name + small avatar on her messages; markdown-light: *italic actions*, **bold**, quotes.
- Per message: ✎ edit (his and hers), ↻ regenerate her last reply (keeps the older versions, swipe ‹ › between them), ⏩ continue, 🗑 delete, 📋 copy.
- «She writes first» (setting `greetsOnOpen`, default off since 0.27.7): when the page opens and the last message is older than 6 h, she writes one opening line (counted in spend). No push notifications.
- History lives in localStorage `genie.chat.<cardId>` (last 400 messages; older are only in summaries); pictures in IndexedDB.
- **Export / import** to a file (`.genie` JSON: cards, memory, chat, optional pictures; never keys or settings with secrets); import merges or replaces (asks). A warning when the file holds 18+ pictures.

## Pictures (port SpaceDream 0.13 as is, minus game parts)
Providers and settings exactly as SpaceDream: OpenRouter (`PIC`, `imageGen`, Seedream by default), KoboldCpp (`KPIC`, `koboldImageGen`), ComfyUI (`COMFY`, `comfyDetect`, `comfyWorkflow`, `comfyFill`, `comfyImageGen`, `comfyResult`, `comfyCancel`, `fixUrl`, the one-click installer link). Explicit pictures only with 18+ and a local provider.
1. **Her avatar bubble** (SpaceDream 0.13.0): square bubble with her face, drag + snap to a side; tap → her full height in what she wears. In the chat header a square portrait.
2. **Built-in pictures**: `AVATARS[id].ref` (full-length, the reference for all later pictures) + `AVATARS[id].face` (bubble, slot), for every built-in character. Her `looks` text is in the card.
3. **Faces and looks** (0.13.1, 0.13.14-0.13.17): make 4 variants from her looks, pick one, archive, face screen with versions, export / import faces (`.genie-pics`).
4. **Outfit pictures** (0.13.2): what she wears now is a free-text `appearance` field plus what the chat set (the model may return `[wear: …]` in a hidden tail when she changes clothes in the scene); her picture follows it, kept by face + look, the same look twice costs nothing.
5. **Photo of the moment** (0.13.20): 📷 by «Send»: size 1:1 / 2:3 / 3:2, Solo / Pair (with the owner's look from Settings → «Your appearance»), «Allow 18+» (only 18+ + local), the cost line, the gallery. The facts for the photo come from the last lines of the chat + time of day + what she wears (`photoAskPrompt` / `parsePhoto` / `photoPrompt`), not from a game.
6. **Auto-selfie** (new): she may decide to send a selfie when it fits (she «takes a photo» in her words). Her reply may end with a hidden `[selfie: short English scene]`; the code strips it, applies limits (setting: off / rare / sometimes; max per day, default 3; never two in 20 min; cost shown in the counter) and draws it like a photo of the moment. Explicit selfies only with 18+ + local.
7. **Show her a picture** (📎, SpaceDream `EYES` / `eyesPrompt` / `parseEyes` / `eyesOk` / `picLine` / `showShrink` / `showRead`): he attaches an image, a cheap vision model turns it into words, she reacts to those words; only the words go into memory.
8. **Draw ahead** (0.13.18, optional, off by default): the PC draws likely looks while idle.

## Port map (SpaceDream → Genie)
From `/tmp/sd/src/companion.js` (grep the name, read only its range):
- keep as is: `checkText`, `MINOR_EN`, `MINOR_CYR`, `SEXUAL_EN`, `SEXUAL_CYR`, `HARD`, `validateCharacter`, `blockedLine`, `parseReply`, `similarity`, `triggeredJournals`, `selectFacts`, `repeatsOpening`, `overusedPhrases`, `sortedSummaries`, `parseFacts`, `addFact`, `addJournal`, `parseKindroidText`, `newMemory`, `CFG` (memory part), `trimCut`, `usageInfo`, `usageOf`, `cutInfo`, `readError`, `openRouterLLM`, `LOCAL`, `localFetch`, `localModels`, `noThink`, `localLLM`, `localOf`, `koboldLLM`, `listOpenRouterModels`, `stubLLM`, `sexify` (+ `PRON`, `SEX_SWAP`, `compSex`, `captainSex` renamed `userSex`), the whole picture block from `PIC` to `comfyName` (`picPrompt` … `comfyCancel`), `EYES` … `picLine`, `temperamentText` (rewritten for the new sliders).
- rewrite: `buildPrompt` (no game, no stages; opening = rules + character + key memories, identical across modes; tail = summaries, facts, journals, recent messages, mode line, length line, time line, overused phrases), `create()` → `chat`, `goOn`, `regenerate`, `maintain`, `photoAsk`, `photoTaken`, `see` only.
- drop: `describeGame`, `CHECK_TYPES`, `checkPrompt`, `classifyPrompt`, `parseClassify`, `courseKeywords`, `COURSE_TO`, barks, craft, NPCs, interests, `inventsEvent`, `STAGE_GUIDE`, `LIMITS`/`sanitizeMeta` relationship meta, voice (`VOICE`, `ELEVEN`, `PCVOICE` → `docs/IDEAS.md`).
From `/tmp/sd/src/ui-companion.js`: the picture UI from `itemsEnTick` to `renderPicBox` / `picZoom` (photo sheet, photo queue, face screen, looks, show sheet, pic export / import), `renderCharacter` … `saveCharacter`, `renderMemory` … `memAction`, `aiSettingsHTML` … `loadModels`, `spendDay` … `canSpend`, `getKey` / `setKey` / `getLocalToken`. Replace every `state.*` / `SD.*` game call with Genie's own small store; rename storage keys to `genie.*`, IndexedDB to `genie-pictures`.
From `/tmp/sd/src/index.html`: the avatar bubble — markup `id="avatar"` (class `avw`), CSS (grep `.avw`), JS from `avRest` to the end of `renderAvatar` and its drag handlers (grep `av\.`); the journal chat look if useful. From `/tmp/sd/build.js` and `.github/workflows/pages.yml`: the build and CI pattern.
Tests: port the matching parts of `/tmp/sd/tests/companion.test.js` by grep (safety, memory, providers with mocked fetch, pictures prompts); `tests/ui.comfy.js` / `ui.photo.js` / `ui.avatar.js` patterns for optional browser tests.

## Data and storage
- localStorage: `genie.cards` (cards), `genie.active`, `genie.mem.<cardId>`, `genie.chat.<cardId>`, `genie.settings`, `genie.spend`, `genie.apikey`, `genie.localtoken`, `genie.photoq`. IndexedDB `genie-pictures` (faces, looks, photos, shown) and `genie-history` (all messages).
- `genie.settings`: memory {level, recent, recall, factsShare, sumTrigger, sumChunk, journalsMax, background, bgModel}, provider, model, sceneModel, local {app, url, model}, picProvider, comfyUrl, koboldUrl, adult (bool), replyLang, mode, length, writesFirst, autoSelfie, selfiesPerDay, dailyLimit, userName, userLooks, userSex, drawAhead.
- Export format: `{ format: 'genie', v: 1, made, cards, mem, chat, pictures? }`.

## Stages (each step: one session, one push, a working page)
- **0.1 Chat core**: repo skeleton (build, CI, Pages), `core.js` with providers (OpenRouter, local, stub) + streaming + safety, Jin's card, chat UI with edit / regenerate / continue / delete, modes + length chips, 18+ switch, settings, spend counter, export / import. Built-in avatar shown statically.
- **0.2 Memory**: summaries, facts, journals, key memories, full history store, recall from old talks, «remember this», memory settings with cost hints, memory screen with history search, «she writes first», time line, crisis line. (Big step: may take two sessions, 0.2.0 core + tests, 0.2.1 settings and screen.)
- **0.3 Pictures I**: avatar bubble, picture providers + settings, faces / looks / 4 variants, face screen, outfit pictures, faces export / import.
- **0.4 Pictures II**: photo of the moment, auto-selfie, show her a picture, draw ahead.
- **0.5 Polish**: several cards, Kindroid paste import, PWA install (manifest + icon, «Add to home screen»), small fixes from the owner's play.
Later (only with the owner's approval, kept in `docs/IDEAS.md`): her voice (SpaceDream `VOICE` / ElevenLabs / PC voice), interface languages, push reminders.

## Tests
- `tests/core.test.js` (Node, no deps, CI gate): safety filter cases (EN/UK/RU, 18+ on and off), prompt opening is byte-identical across modes and lengths, mode / length / time lines in the tail, `{name}` / `{user}` replacement, memory cascade, `[selfie:]` / `[wear:]` tail parsing and limits, crisis pattern, export / import round trip (no keys inside), provider calls with mocked fetch (OpenRouter, local, streaming chunks).
- Browser tests only for new UI, one file per screen, mocked endpoints (pattern: SpaceDream `tests/ui.companion.js`, `ui.comfy.js`).

## Versioning and publishing
`x.y.z.b`: `y` = stage, `z` = fixes, `b` = build number from `build-number.txt` (CI doesn't commit it back). The version shows in Settings. Push to `main` → CI runs `node tests/core.test.js`, `node build.js`, deploys `site/`. Pages setting: Source = GitHub Actions.

## Marisol's pictures (made 2026-12-16)
The same ComfyUI pack. `assets/marisol-ref.jpg`: 832×1248, text-to-image from her `looks` + usual clothes in the default stance (seed 202), then one edit for the half-smile (seed 7) and a small retouch. `assets/marisol-face.jpg`: 512×512 from a 1024² portrait edit of it.

## Mia's pictures (made 2026-12-18)
The same ComfyUI pack. `assets/mia-ref.jpg`: 832×1248, text-to-image from her `looks` in the default stance (seed 52), an edit into the velvet waistcoat (seed 11), an edit that lets her hair cover the human ears (seed 21). `assets/mia-face.jpg`: 512×512 from a 1024² portrait edit of it.

## Ruta's pictures (made 2026-12-16)
The same ComfyUI pack. `assets/ruta-ref.jpg`: 832×1248, text-to-image from her `looks` + usual clothes in the default stance (0.18.1, seed 52). `assets/ruta-face.jpg`: 512×512 from a 1024² portrait edit of it.

## Jin's pictures (made 2026-12-13)
ComfyUI on the owner's PC: `qwen-image-edit-2511-Q4_K_M.gguf` + `Qwen-Image-Edit-2511-Lightning-8steps` (8 steps, cfg 1, shift 3.1, euler/simple), the SpaceDream `comfyWorkflow` graph. `assets/jin-ref.jpg`: 832×1248, text-to-image from her `looks` + the cream sweater / jeans / ankle boots, full-length studio shot, warm beige background (seed 1234); since 0.16.1 a ComfyUI edit of it in an open stance (hands at her sides, legs uncrossed, navy background). `assets/jin-face.jpg`: 512×512 from a 1024² edit of the reference («close head-and-shoulders portrait of the same woman»). Later pictures of her use `jin-ref.jpg` as the reference image.
