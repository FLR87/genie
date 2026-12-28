# STATUS — Genie

Build: **0.28.3** (she keeps to his subject: `Shape.focus` / `Shape.lull`; she no longer writes first by default nor counts his absence, the repeat cutter works on plain speech, the worn-word rule spares his own topics, Astra conversational voice and saved card upgrade, permanent default player and matching reference in pair shots, Sunday chapter, Premiere and Late screening refitted, six default wardrobe images for Astra, Astra added as the seventh built-in, default player photo in Together, twins Kira and Lara, built in, with default faces; pictures of two and three; `docs/GROUP.md` A1-A3 and B1 done). The spec (stages 0.1–0.5) is finished; everything since is the owner's play-driven additions. Per-version detail: `docs/HISTORY.md` (0.9.x) and `docs/STATUS-HISTORY.md` (0.1–0.9.7).

## What exists (short map)
- **Chat** (`src/core.js`, `src/ui.js`): seven built-in characters (Jin, Marisol, Ruta, Mia, Kira, Lara, Astra) and custom slots, modes Talk / Companion / Roleplay / Story, 18+ switch (off by default), providers OpenRouter / local (KoboldCpp, LM Studio, Ollama) / test stub, streaming, spend counter and limit, export / import (no keys), PWA.
- **Safety** is code (`checkText`, minor and hard bans, adults only), in every mode.
- **Memory** (`src/memory.js`): facts, journals, summaries, recall, budget levels, 🧠 screen.
- **Pictures** (`src/pictures.js`, `src/ui-pics.js`, `src/ui-photo.js`): face and looks, photo of the moment (reproduces the described positions), selfies (queued, with a chat placeholder), «show me» (close-up / demonstrating pose), show her a picture, one FIFO queue (🖼). Explicit only with 18+ AND ComfyUI / KoboldCpp.
- **Photo sheet** (📷): The moment / Close-up (what, from which side) / Series (3–6 shots), by taps.
- **Fix a spot** (`src/ui-fix.js`, 0.22.0): in the full-screen viewer, one spot (her face / hand / anything) is redrawn large and put back, with undo. «✨ Improve» (0.23.0) finds her face by itself (hands only through «Fix a spot» since 0.23.10); it needs `sam3.1_multiplex_fp16.safetensors` in ComfyUI's `models/checkpoints` (the installer v4 of 2026-12-18 offers it).
- **Clothes**: worn pieces list with hidden `[wear: / off: / on:]` tags (also without brackets), safety net for prose, English inside / translated outside, footwear only when listed, wardrobe (`src/ui-wardrobe.js`, 👗), dynamic bubble and small faces.
- **Her will** (`docs/WILL.md` Part A): own opinions and boundaries in `RULES`, slider Willfulness, hidden `[inner:]` mood and private thought per message version, fading in code, tail only, 💭 under the reply (setting «Her thoughts»).
- **Humour** (`BANTER` in `src/core.js`): how she jokes, with examples, in the cached opening; off when Playfulness is 0-3; after two replies ending in a question the tail asks for one without it.
- **Relationship** (`docs/WILL.md` Part B): `mem.bond` (stage, note, ≤5 threads) updated in the same call as facts, one step per update, shown in the tail and on the 🧠 screen.
- **Reply length** (`Shape.room`, 0.23.1): «auto» is a word limit counted from his message; «too many words» is remembered for the whole chat, and so is «write longer» (0.23.4: 120-260 words, also in a room). `Shape.habits` points out «this or that?» questions, a story promised and not told, and «not X, but Y».
- **He opens up** (`Shape.heart`, 0.23.6): hard real-life talk holds for six messages; whims, impulses, threads and story debts wait, the tail says: stay with it.
- **His subject first** (0.28.0): in Talk and Companion the last thing she reads is `Shape.focus` (his message quoted, no hidden troubles, no lore, no invented facts). Whims, impulses, unfinished threads and story debts come up only in a `Shape.lull` (greeting, «нудно», «шо робиш?», «ок»). Cards untouched.
- **How much she says** (0.28.2): `Shape.size` picks a line / a normal reply / a thought unfolded from his message, chance and Talkativeness (slider in the card, `sliders.talk`; defaults per character in `TALK`); never the same size three times in a row. «пиши довше» / «коротше», «Short», rooms and hard talk keep their own rules. An intimate scene (`closeScene`) gets `CLOSE_LONG`: 220-420 words, one unbroken flow, she does not wind it down; her unfinished threads wait.
- **Props** (0.28.3): the whim of the day comes only in the first lull of the day; a thing in 2 of her last 3 replies is named «used up» (`props` in `Shape.stuck`), not in an intimate scene.
- **Focus** (0.23.7): `Shape.closed` («досить про це», 20 messages), `told` («ти вже казала»), `worth` (bitter words about himself are met, not joked away), `SENSE` (the meaning of his line, the scene kept whole).
- **Comic scuffle** in a room (`Shape.scuffle`, `fightLine` in rooms.js): «побийтеся» is played as a game, until «стоп».
- **Reply shape** (`src/shape.js`): a sentence already said lately is cut (`Shape.unrepeat`); stock openings (a look, a blink) and endings («я тут, я поряд») are cut in code, also from the history she sees; the tail asks for another shape each time.
- **On screen in a room**: a portrait tap or the switch in the wardrobe picks whose bubble, clothes and pictures are shown; hooks after a reply carry their own character.
- **Log** (`src/chatlog.js`): the open chat as a text file or to the clipboard, from the 👥 page.
- **Books** (`docs/BOOKS.md`, `src/books.js`, `src/ui-books.js`): 📚 page (txt / fb2, max 30), reading bar (Back / Next / Pause), passage cards, bookmark per character, prompt block holds only what is read (summary + impressions + last ≤3 passages), digest of other books, unsafe passages skipped; optional per-book translation of the card (→ Ukrainian / English, tap the header for the original). Books stay on the device (IndexedDB `genie-books`), never exported.
- **Rooms** (`src/rooms.js`, GROUP stages A1, A2): «Rooms» on the characters page (👥 next to the name), a room of two; Saver / Balanced / Lively, «Let them talk», faces above the input: named one answers, «дівчата / you two» both, «інша / чого мовчиш / а ти?» the other one, else the one who answered last (max 2 replies in a row, then the other). Each answers with her own opening, memory and clothes, and is reminded of her own manner (`Rooms.voice`) so that they do not blend; others' lines come as `user` «Name: …», stop sequences and a cut guard stop her writing for others. Messages carry `who`. Room export is not done.
- **Together, 18+** (0.25.2): with 18+ and ComfyUI the scene/clothes may be intimate (Qwen + 18+ LoRAs, `nude/male/solo`); otherwise dressed on Klein; hard bans always.
- **Together** (B1, 0.25.0): 📷 → 👥: duo, the two of them, all three. `src/pictures-group.js` (pure: `PRESETS` with boxes, `groupDraft` → `{ klein, words }`, `meDraft`, `sceneAsk`), `src/ui-group.js` (his avatar under the card id `me`, the tab, `groupReady` draws missing looks first). Always dressed (`dressedOk`). Clothes for one photo only (0.25.1): `p.group.wear` there, `p.once` on a close-up, a moment and «Words»; `U.onceWear` takes an ordinary outfit only. Test: `tests/ui.group.js`.
- **Engines in ComfyUI**: `comfyDetect` also finds FLUX 3 Klein (`d.klein`); `engineOf`: Klein for two and three (setting `comfyEngine`: group / klein / qwen). 18+ pictures and fixed spots always go to Qwen.
- **Room memory** (A3, 0.24.0): `genie.mem.<room id>` = summaries, `between` (how they get along), `sumT`, `factT`; one background call per 16 new messages files facts into each member's own memory, marked `room` / `rid` (👥 on the 🧠 screen). Both know the room in their solo chats too; what one was told alone never reaches the other.
- **Silly and the door** (0.24.0): `Shape.silly` («мяу?» is played along with), `Shape.door` (she showed him the door: she opens it again).
- **Models**: default `deepseek/deepseek-v4.1-flash-1017`; the optional 18+ model works only while `closeScene` is true.
- **Characters**: Jin, Marisol, Ruta, Mia (`src/character-*.js`, list `BUILTIN` in `src/characters.js`), slots page, optional `whims` (one a day on her mind), `greeting`, starter `outfits`, `tag`.
- **Boldness** slider (7+; Marisol 9, Ruta 7, Mia 7): the bold rules line, freer swearing, «bold, physical, acts first», a Spanish exclamation allowed, impulses in the tail (Companion / Roleplay).
- **Replies**: language follows the chat; Russian words in Ukrainian are rewritten.
- Tests: `node tests/core.test.js` (211), `tests/ui.chat.js` (Playwright, 15 scenarios, mocks).

- **Intimate scenes** (`closeScene`): impulses are off, the tail tells her to stay in the moment.
- **Default poses**: only `ARMS` / `stance` in `src/pictures.js`; looks carry `pv` (`POSE_V`), older ones are redrawn from the wardrobe.

## Next
`docs/GROUP.md` B2 (count people, repair small faces, one person's face at a time; «Fix a spot» is off on group pictures until then), and whatever shows up in the owner's play. Ideas that need approval: `docs/IDEAS.md`.

## Known issues
- Room memory and the new default model are tested on mocks only, not on a live model.
- Picture code is tested on mocks; ComfyUI is tried by the owner (outfits, explicit, pair, sheer), KoboldCpp not.
- The humour rules (0.15.0) are tested for structure only, not on a live model: the owner judges the tone.
- Memory background work (summaries, facts) is tested on mocks only.
- Deleting a character wipes its chat, memory and pictures from this device.
- Marisol's, Ruta's and Mia's tone is tested for structure only, not on a live model: the owner judges it.
- Ears, tails, horns and wings in a character's looks are named in every reference picture (`traitLine`); tried in ComfyUI on two of Mia's outfits, not yet on photos of the moment.
- Export files hold chat messages, not picture data.
- Not ported by plan: `sexify` (male companion pronouns). PWA install and offline use not tried on a phone.
