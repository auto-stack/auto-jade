# PLAN-073 Verification Suite — AutoFlash Spaced Repetition Deck & Isolated SM-2 Engine

Two self-contained verification cases (each strictly `wallMs <= 10000 ms`, isolated ports `9737` / `7381`):

1. `073-v01-flashcards-sm2-backend` — Generated Rust HTTP backend test verifying:
   - `GET /api/flashcards_query` zero-pollution extraction (`Q :: A` and `#flashcard`/`#复习` `==cloze==`), skipping Frontmatter, multi-length fences, inline backticks, Rust `std::fs::read`, non-tagged `==highlight==`, empty `====`, dotdirs, symlinks, and non-UTF-8 files; missing SM-2 file = ZERO disk writes.
   - `POST /api/flashcard_review` deterministic 4-tier fixed-point SM-2 math (`rating=1` reset, `rating=2` hard, `rating=3` `1 -> 6 -> round(6*EF)`, `rating=4` easy boost, EF floor `>= 130`, invalid inputs rejected), persistence strictly in `<user_data_dir>/flashcards-sm2.json`, corrupt JSON fallback (`corrupt: true`), `POST /api/flashcard_reset`, and **100% ZERO workspace disk writes**.
2. `073-v02-autoflash-review-vue` — Headless Chromium E2E test verifying:
   - `Ctrl+Shift+R`, Left Ribbon `.jade-ribbon-flashcards`, and `Ctrl+Shift+P` Command Palette opening, KPI counts & deck filter.
   - `Space` flipping card to reveal answer & 4 SM-2 rating buttons, pressing `3` rating & advancing queue, surviving page reload, clicking `第 L 行 ↗` jumping to exact source line, XSS escaping (`window.__xss073 === undefined`), overlay mutual exclusion (`Ctrl+Shift+H`), `Escape` returning focus to `.cm-content`, ZERO workspace disk writes, and genuine Dark + Light screenshots in `/home/zpm/autostack/plan-artifacts/plan-073/`.
