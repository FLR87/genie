# BOOKS — reading a book together with her (0.14.0)

Idea (owner): "Jin, let's read this book" / "let's continue where we stopped". She reads what he loads, reacts with real feelings, and does not know what comes next. Later she remembers the book and can talk about it.

- **Files:** `.txt` and `.fb2` (encodings: UTF-8, UTF-16, windows-1251 are sniffed). Text stays on the device (IndexedDB `genie-books`, list in `genie.books`); never in the repo, never in an export file. EPUB, PDF: not now.
- **Passages:** the text is cut by paragraphs into passages of about 1100 characters. The app shows the next passage in the chat as a quote card; she reacts; he answers or taps Next. One bookmark per book **per character** (`genie.bookprog.<cardId>`).
- **No spoilers, in code:** the model only ever gets what is read so far: the last 3 unsummarised passages in full plus a running summary of the earlier ones. The rest of the book is never in a prompt. The prompt also tells her to read as a first-time reader, even if she knows the book.
- **Her reactions:** a few sentences per passage, in her own voice and taste; the feeling goes into her inner mood (0.12.0).
- **Memory:** every 3 passages a background call (not for the stub) folds them into a running summary and up to 2 «impressions» (what struck her); max 12 impressions kept. Finished and paused books stay in her tail as a short digest (max 3 books), so she can talk about them months later. No verbatim memory: she knows plot, characters and feelings, not exact sentences. Pinned quotes (📌 on a passage card) are saved as facts.
- **Safety:** a passage that fails `checkText` is skipped (never shown, never sent to the model). Her replies go through the usual filters.
- **Books page (📚):** add (`txt` / `fb2`), list with progress %, read / continue, restart, rename, delete (deletes the book and every character's progress). No covers, shelves, search or tags.
- **Reading bar** (above the input while a book is active): Back (bookmark one passage back), Next, Pause.
