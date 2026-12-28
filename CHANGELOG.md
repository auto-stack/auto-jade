# Changelog

All notable changes to **AutoJade (`auto-jade`)** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.6.2] - 2026-12-28

### Changed

- Windows opens the native AV/Iced editor directly. The release includes the editor executable, its in-process Rust backend and the matching backend manifest. It keeps the existing AutoJade workspace location.
- The Windows and Linux desktop packaging scripts now accept only the native editor. Vue remains available for development.

### Fixed

- The Windows editor saves text through a checked file replacement and preserves external changes as conflicts.

## [0.6.0] - 2026-12-27

> **Release Highlights**: 240 commits and 37 delivered, independently reviewed plans (`PLAN-040` – `PLAN-076`) since `v0.5.0` (`5fb1e9e`, 2026-10-12). Full release notes: [docs/releases/v0.6.0/RELEASE-NOTES.md](docs/releases/v0.6.0/RELEASE-NOTES.md).

### Added

#### Beyond Obsidian & Notion — Knowledge Workbench Pillars (`PLAN-062` – `PLAN-076`)
- **Interactive Knowledge Graph (`PLAN-062`)**: Deterministic force-directed Global Graph (`Ctrl+G`) and live right-sidebar 1/2-hop Local Star Graph with folder/tag/format clustering, hub rankings, and safe ghost-node page creation.
- **AutoBase Local Editable Database (`PLAN-063`)**: Project local `.md`/`.ad` YAML Frontmatter into editable **Table**, drag-and-drop **Kanban**, and **Gallery** views (`Ctrl+Shift+K`), writing strictly inside `[0, fmEnd)` via PLAN-044 atomic save with 100% byte-identical body preservation.
- **Live Transclusion, Smart Templates & Bookmarks (`PLAN-064`)**: Real-time `![[Doc]]` / `![[Doc#Heading]]` / `![[Doc#^block]]` transclusion cards (preferring unsaved in-memory dirty buffers with cycle/depth guards), `templates/` engine (`{{date}}`/`{{time}}`/`{{title}}`/`{{folder}}`), and persistent bookmarks (`Ctrl+Shift+T`).
- **Local-First AI Knowledge Copilot (`PLAN-065`)**: AutoOS ACS client for local `auto-ai-daemon` (`aaid`, loopback-only SSRF allowlist, zero cloud keys, offline fallback), transparent 1-hop context sources, and line-level Diff review with single-step `Ctrl+Z` undo (`Ctrl+Shift+I`).
- **AutoCanvas Spatial Whiteboard (`PLAN-066`)**: Open **JSON Canvas 1.0** (`*.canvas`) infinite whiteboard (`Ctrl+Shift+C`) with text cards, live dirty-preview file cards, groups, labeled Bezier edges, 1-hop Graph-to-Canvas import, and exclusive text-card promotion to `.ad`.
- **Knowledge Network Self-Healing Center (`PLAN-067`)**: Byte-exact unlinked-mention to `[[wikilink]]` promotion, interactive Periodic Calendar & Weekly Notes (`YYYY-Www`, `Ctrl+Shift+D`), and Vault Health Inspector.
- **Hybrid BM25 Search & Cross-File Safe Replace (`PLAN-068`)**: CJK/ASCII multi-field BM25 search with 9 structured operators (`path:`/`tag:`/`status:`/`priority:`/`ext:`/`has:tasks`/`has:links`/`-exclude`/`"phrase"`) and 4-gate verified atomic cross-file replace (`Ctrl+Shift+H`).
- **AutoTasks Global Checklist Hub (`PLAN-069`)**: Vault-wide `- [ ]` aggregation with due-date/priority/tag filters, quick-add to today's note, and exact 1-byte `[ ]` ↔ `[x]` toggle write-back (`Ctrl+Shift+L`).
- **AutoSlides & Interactive Document Mindmap (`PLAN-070`)**: Zero-write real-time fullscreen presentation deck (`Ctrl+Shift+M`, speaker notes, overview grid, light/dark toggle) and interactive collapsible SVG Mindmap with exact source-line navigation.
- **AutoPulse Vault Analytics (`PLAN-071`)**: Pure read-only 365-day GitHub-style writing heatmap, streak tracker, CJK+ASCII word/task completion metrics, tag cloud linked to Hybrid Search, and Top Hubs (`Ctrl+Shift+U`).
- **AutoMigrate Portability & Static Site Export (`PLAN-072`)**: Notion/Markdown importer (32-hex UUID stripping + `[[wikilink]]` conversion + exclusive zero-overwrite), offline zero-dependency static HTML site export (navigation, search, backlinks, light/dark toggle), and SHA-256 verified reversible orphan asset trash.
- **AutoFlash Zero-Pollution SM-2 Flashcards (`PLAN-073`)**: Non-invasive `Q :: A` and `#flashcard`/`#复习` `==cloze==` extraction with deterministic fixed-point SM-2 state isolated in `<user_data_dir>/flashcards-sm2.json` (`Ctrl+Shift+R`, zero workspace/document writes).
- **AutoSnap Content-Addressed Vault Snapshots (`PLAN-074`)**: Zero-Git local SHA-256 deduplicated vault snapshots (`.auto-jade/snapshots/v1/`), multi-file visual Diff timeline (`Ctrl+Shift+Y`), and PLAN-044/055 protected copy/overwrite restore.
- **Authorized Reference Intake API (`PLAN-074 · jade.ref-intake/1`)**: Scoped authorization, idempotent reference receipt, and revocation API (`/api/ref-intake/1/*`) for authorized external readers (`AutoReader`).
- **AutoCite Local Academic Bibliography (`PLAN-075`)**: Unified `.bib` (BibTeX), `.csl.json`, and `citekey:` literature-note index with native **GB/T 7714-2015**, **APA 7th**, and **IEEE** citation formatting, `[@` Source autocomplete, preview hover cards, and live active-doc bibliography (`Ctrl+Shift+Q`).
- **AutoQuery Live Embedded Document Queries (`PLAN-076`)**: Declarative ```` ```autoquery ```` blocks hydrated live with zero writes into interactive Table/List/Tasks/Metrics cards inside Preview/Reading/Split/Block Rich views, paired with a no-code visual Query Builder (`Ctrl+Shift+X`).

#### Modern Editing Shell, Block Rich Editor & Cross-App Capabilities (`PLAN-058` – `PLAN-061`)
- **Modern Writing Shell (`PLAN-058`)**: 40px icon Ribbon, draggable pane sashes, file-tree & tab context menus, CJK+ASCII word count + `Line, Col` status bar, and 720px comfortable reading measure with persistent typography prefs.
- **Feishu/Notion-Style Lossless Block Rich Editor (`PLAN-059`)**: Hover `+`/`⋮⋮` block handles, drag-and-drop reorder, `/` 12-block slash menu, Bubble Menu inline formatting, and interactive checklists/callouts/code/tables backed strictly by UTF-8 byte-range `SrcPatch` (zero full-doc re-serialization).
- **Obsidian Power Workflows (`PLAN-060`)**: `Ctrl+Shift+P` Command Palette, `[[`/`#` autocomplete, `Ctrl+\` split view with synced scroll, pinned tabs, hover link preview, and collapsible Frontmatter Properties card.
- **AutoPub ACS Publishing Bridge & `JadeEditor Brick` (`PLAN-061`)**: Optional `publishing` service consumer for PDF/template export & handoff, plus embeddable `JadeEditor Brick` with bidirectional block-ID reveal.

#### Default Editor Reliable Core (`PLAN-041` – `PLAN-057`)
- Rust `a2r` backend (`api: "rust"`) unifying AV native & Vue tracks (`PLAN-041`), UTF-8 byte-range `source_map` (`PLAN-042`), verbatim UTF-8 Source Editor & read-only Preview (`PLAN-043`), atomic versioned save with `RENAME_EXCHANGE` & conflict dialog (`PLAN-044`), stable tab identity & isolated draft recovery (`PLAN-045`), unified `.md`/`.ad` workspace catalog (`PLAN-046`), verified link-rewriting file lifecycle (`PLAN-047`), IME/clipboard/list/Shift-shortcut fixes (`PLAN-048`), in-doc find/replace (`PLAN-049`), standalone single-file mode & Save As (`PLAN-050`), 200-page incremental index & performance budgets (`PLAN-051`), lossless rich patch mode (`PLAN-052`), revision-bound outline & reading mode (`PLAN-053`), exclusive relative image assets (`PLAN-054`), isolated per-document version history (`PLAN-055`), 3-pane workspace + focus mode + narrow drawers (`PLAN-056`), and full 74/74 headless regression baseline (`PLAN-057`).

### Changed
- Bumped package manifest version in `pac.at` and `package.json` from `0.1.0` to `0.6.0` (continuing monotonically from the `v0.5.0` git tag and aligning with the `autostack` `v0.6` milestone series).
- Modularized pure frontend helpers out of `src/front/app.at` into `src/front/pkm_util.at`, keeping `src/front/app.at` lean at `9258` lines (`< 9700`).

## [0.5.0] - 2026-10-12

- Initial `v0.5` source-trial baseline (`PLAN-001` – `PLAN-039`, tag `v0.5.0` @ `5fb1e9e`): core AutoDown `.ad` workspace editor, wikilink/backlink/tag index, quick open, directory lifecycle, trash, daily notes, draft checkpoints, and 14-page bundled product manual sample workspace.
