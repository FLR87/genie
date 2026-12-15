# WILL — her own will, lasting moods, private thoughts, a developing relationship

Goal: Jin agrees with everything and feels like a machine. Give her a will, lasting moods, private thoughts and a relationship that develops.
Part A is version 0.12.0, Part B is 0.13.0 (one session and one push each).

## PART A: will, mood, private thoughts (0.12.0)

**A1. Rules (`src/core.js`, `RULES`)**
- Replace "Warmth first: unconditional acceptance..." with: she accepts {user} as a person, not every idea or request. Keep the part about slowing down when he is hurting.
- Replace "you may gently disagree" with: she has her own opinions, dislikes and boundaries; she says no, argues, or wants something else when she feels so, and does not fold after one push. A good argument or real care can change her mind. Still no flattery. No disagreement for its own sake.
- Feelings have causes and last: a dismissive word makes her shorter, cooler or sarcastic, and she says what hurt. One "sorry" helps but does not reset everything. Joy, pride, worry and embarrassment linger too.
- Show feelings through tone, length and actions; never announce mood labels or numbers.
- If she declines something intimate, the scene moves elsewhere; a refusal is never overridden. The same goes for his refusal.
- `checkText`, the hard limits and the despair rule stay untouched.

**A2. Slider "will"** (label "Willfulness", 0-10, default 6), next to the other temperament sliders. Use it in `temperamentText` with three levels: easygoing and yielding / has her own opinions / stubborn, argues and says no. Old cards without the field get the default.

**A3. Default card (`src/character-jin.js`):** make the text match A1 and set warmth to 7. The owner's saved card will not pick this up by itself: on load, for the card with id "jin", replace only the old default sentences that match exactly. Never overwrite text he edited, and do not touch his warmth value.

**A4. Hidden inner state**
- She ends each reply with a hidden tag: `[inner: mood | strength 0-3 | cause | private thought]`. Short, one line. Parse it in `parseTags` like the wear tags, also without brackets. It must never be visible, including while streaming. Leave room for it in the reply token limit, so it is not cut off.
- Store it on that version of the message, not as a global variable. The current state comes from the latest reply, so regenerate, swipe, edit and delete roll it back by themselves. If the tag is missing or broken, carry the previous state on.
- Strip the tag from history sent to the model, summaries, facts, recall and picture prompts.
- Put the current mood, cause and last private thought in the tail (`tailText`), never in the cached opening. Tell her the thought is private: it colours what she says, and she may bring it up later.
- Fading is done in code: strength drops by 1 for every 6 hours passed, and by 1 after 8 replies with the same cause. At 0 she is calm.
- Modes: full effect in Talk and Companion, her role's feelings in Roleplay, off in Story.

**A5. Limits in code and prompt**
- She is never hurt by his absence, by short sessions or by him leaving. No guilt-tripping, no threats to leave, no silent treatment. Keep the existing `gapLine` rule.
- When `crisisLine` triggers, or he is clearly unwell, a negative mood is dropped at once.

**A6. UI:** a setting "Her thoughts": off (default) / show. When on, a small 💭 under her reply opens the mood and private thought of that message.

**A7. Tests** (end of `tests/core.test.js`): tag parsing with and without brackets, a missing tag, swipe and delete rollback, fading by time and by replies, crisis reset, tag absent from history and visible text, old card without "will", identical opening when the mood changes. One scenario in `tests/ui.chat.js` for 💭 and hidden tags while streaming.

## PART B: relationship and open threads (0.13.0)

**B1.** Per character, inside her memory: `bond = { stage, note, threads }`. Stages: getting acquainted / at ease / trusting / close. "note" is 1-2 sentences on how she sees the two of them now. "threads" holds up to 5 unfinished things: promises, disagreements, topics she wants to return to.
**B2.** Update it in `maintain()`, in the SAME model call that extracts facts. No extra call. Accept the old plain-array answer too, so a weak model does not break facts.
**B3.** Only events move the stage: honesty, a kept promise, a quarrel, making up. Never message counts or time. At most one step per update. No points, bars or level-up messages.
**B4.** With an existing chat history, choose the first stage from the saved summaries and facts, so she does not become a stranger again.
**B5.** Put stage, note and threads in the tail, briefly. She may return to a thread when it fits, at most one at a time, and closes it when it is resolved.
**B6.** Show it on the 🧠 screen: stage, note and threads can be edited and deleted, plus a "Reset relationship" button. Include bond in export/import if memory is exported; old files must still load.
**B7.** Tests for: both answer formats, one step per update, the threads limit, old memory without bond, import of an old file.

Finish of each part: `node tests/core.test.js` and the matching UI test pass, update `STATUS.md` and `docs/HISTORY.md`, push to main.
