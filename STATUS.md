# STATUS — Genie

Build: **0.16.2**. The spec (stages 0.1–0.5) is finished; everything since is the owner's play-driven additions. Per-version detail: `docs/HISTORY.md` (0.9.x) and `docs/STATUS-HISTORY.md` (0.1–0.9.7).

## What exists (short map)
- **Chat** (`src/core.js`, `src/ui.js`): one character (Jin, several cards), modes Talk / Companion / Roleplay / Story, 18+ switch (off by default), providers OpenRouter / local (KoboldCpp, LM Studio, Ollama) / test stub, streaming, spend counter and limit, export / import (no keys), PWA.
- **Safety** is code (`checkText`, minor and hard bans, adults only), in every mode.
- **Memory** (`src/memory.js`): facts, journals, summaries, recall, budget levels, 🧠 screen.
- **Pictures** (`src/pictures.js`, `src/ui-pics.js`, `src/ui-photo.js`): face and looks, photo of the moment (reproduces the described positions), selfies (queued, with a chat placeholder), «show me» (close-up / demonstrating pose), show her a picture, one FIFO queue (🖼). Explicit only with 18+ AND ComfyUI / KoboldCpp.
- **Clothes**: worn pieces list with hidden `[wear: / off: / on:]` tags (also without brackets), safety net for prose, English inside / translated outside, footwear only when listed, wardrobe (`src/ui-wardrobe.js`, 👗), dynamic bubble and small faces.
- **Her will** (`docs/WILL.md` Part A): own opinions and boundaries in `RULES`, slider Willfulness, hidden `[inner:]` mood and private thought per message version, fading in code, tail only, 💭 under the reply (setting «Her thoughts»).
- **Humour** (`BANTER` in `src/core.js`): how she jokes, with examples, in the cached opening; off when Playfulness is 0-3; after two replies ending in a question the tail asks for one without it.
- **Relationship** (`docs/WILL.md` Part B): `mem.bond` (stage, note, ≤5 threads) updated in the same call as facts, one step per update, shown in the tail and on the 🧠 screen.
- **Books** (`docs/BOOKS.md`, `src/books.js`, `src/ui-books.js`): 📚 page (txt / fb2, max 30), reading bar (Back / Next / Pause), passage cards, bookmark per character, prompt block holds only what is read (summary + impressions + last ≤3 passages), digest of other books, unsafe passages skipped; optional per-book translation of the card (→ Ukrainian / English, tap the header for the original). Books stay on the device (IndexedDB `genie-books`), never exported.
- **Fiery temperament** (0.16.0, optional): slider Boldness (default 5; 7+ adds the bold rules line, freer swearing, «bold, physical, acts first», a Spanish exclamation allowed) and impulses in the tail (`impulseLine`, deterministic per his message id, ~25-35%, Companion / Roleplay only, never twice in a row, 18+ desire text only with 18+ on). Button 🔥 on the character screen swaps backstory / directive / example / sliders (`src/character-fire.js`), Undo 🔥 restores them. Boldness 0-6 gives the old prompt byte for byte.
- **Replies**: language follows the chat; Russian words in Ukrainian are rewritten.
- Tests: `node tests/core.test.js` (132), `tests/ui.chat.js` (Playwright, 13 scenarios, mocks).

- **Intimate scenes** (`closeScene`): impulses are off, the tail tells her to stay in the moment.
- **Default poses**: only `ARMS` / `stance` in `src/pictures.js`; looks carry `pv` (`POSE_V`), older ones are redrawn from the wardrobe.

## Next
Fix what shows up in the owner's play. Ideas that need approval: voice, interface languages, a «show closer again» button, a filmstrip of undressing steps (see `docs/IDEAS.md`).

## Known issues
- Default OpenRouter model `deepseek/deepseek-v4-flash` is weak in Ukrainian: pick a stronger model or fix the reply language.
- Picture code is tested on mocks; ComfyUI is tried by the owner (outfits, explicit, pair, sheer), KoboldCpp not.
- The humour rules (0.15.0) are tested for structure only, not on a live model: the owner judges the tone.
- Memory background work (summaries, facts) is tested on mocks only.
- A duplicate of Jin has no built-in avatar (the built-in face belongs to id `jin`). Deleting a character wipes its chat, memory and pictures from this device.
- Export files hold chat messages, not picture data.
- Not ported by plan: `sexify` (male companion pronouns). PWA install and offline use not tried on a phone.
