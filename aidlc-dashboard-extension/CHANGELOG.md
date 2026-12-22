# Changelog

## 0.3.6 — 2026-12-21

### Security
- **Mermaid 11.17.2 → 12.4.1.** The browser build bundles DOMPurify 3.4.17 instead of 3.4.12, which fixes GHSA-55q2-fjhq-7xh7, GHSA-6688-9rhm-gjv2, GHSA-c6gr-qvv4-5v3f, GHSA-mrv2-3pqr-j5jr and GHSA-cg2g-xh64-v4q7 (reported by Retire.js on the vendored `mermaid.min.js`). Diagrams keep the previous look: Mermaid 12 made ELK the default layout, so the dashboard asks for `layout: 'dagre'` and `look: 'classic'`, and a diagram's own front matter can still choose another layout.

### Changed
- **Minimum versions.** Mermaid 12 targets ES2024, so the extension now needs VS Code / Kiro IDE 1.90 or later, and the standalone HTML and web server need a 2024 browser (Chrome or Edge 120+, Firefox 121+, Safari 17.4+).
- `THIRD-PARTY-LICENSES` is regenerated from the packages actually bundled in Mermaid 12.4.1 (versions from Mermaid's own lockfile at that tag). ELK (`elkjs`, EPL-2.0 OR GPL-3.0, used under EPL-2.0, unmodified) is new in the bundle and links to its exact source version.

## 0.3.5 — 2026-12-14

### Security
- **Web server: `ws` 8.21.3 → 8.23.2.** Fixes GHSA-37g9-w4hg-h9qr (High, memory exhaustion via unbounded automatic pong responses). Only the web-server flavor uses `ws`; the extension and the standalone HTML are not affected.
- **Tokens tab: counters from transcripts are always numbers.** A crafted transcript with text in `input_tokens`, `output_tokens`, the cache fields or a Kiro turn's `usage` turned the sums into strings, and `fmtTokens()` passed them to the HTML unescaped. The standalone HTML, the web server and the extension now coerce every counter when reading it, the page coerces the whole token payload again when it arrives (`tkNormalize`), and `fmtTokens()` coerces its input. Found by Holmes (CSR rubric, "Application Security Patterns").

## 0.3.4 — 2026-12-11

### Fixed
- **Construction progress under unit-major iteration.** The current engine builds one unit at a time (`Construction Iteration: unit-major`): it keeps Functional Design at `[-]` and the other per-unit stages at `[ ]` until the last unit passes, leaves `Current Stage` on Functional Design, and records progress only as `UNIT_STARTED` / `UNIT_RESUMED` / `UNIT_PAUSED` / `UNIT_COMPLETED` / `UNIT_SKIPPED` audit events. The dashboard read only `Per unit:` blocks and `BOLT_*` events, so every unit showed as queued and the progress bar stood still for the whole Construction. It now reads those events (and `SWARM_UNIT_*` and `CHECKPOINT_VERIFICATION_RECORDED`):
  - each unit's stage pills, a new **paused** state with the engine's reason and next step, and "checkpoint verified" on finished units;
  - the per-unit stages show as in progress or done from the units, with an `n/m units` count on the stage grid, and the progress bar moves by the share of units done;
  - the header shows the stage and unit actually running (`Unit Stage` / `Active Unit`) instead of Functional Design.
- **Bolt plan in the current format.** `## B1.` headings are read, the unit named in the heading wins over dependencies mentioned in the body, and table rows match units by their `U1` code. A verified skeleton checkpoint marks its Bolt as the walking skeleton.
- **Tokens tab shows the open intent only.** It used to sum every session in the sessions folder. In the extension and the web server the workspace match fell back to all sessions whenever none matched, which always happened on Windows (`C:\x` in Kiro's `session.json` against `c:\x` from VS Code), and a session opened at a parent folder matched every project. Now each session keeps its own turns and the intent folders its transcript mentions; the tab keeps the sessions that mention the open intent and only the turns inside the intent's time span (with a fallback to the time span alone), and a **Whole folder** button shows everything.
- **Session dates in order.** The Kiro session list was sorted by subtracting ISO strings, which gave no order at all. Sessions are now sorted by their last turn and show the first and last turn date and time.
- **Credits and cost per stage under unit-major.** The open Functional Design window used to take every Construction turn. Turns are now attributed through each unit's span in the audit, the stage rows follow the workflow order, and a **By unit** table shows Construction per unit.
- The extension and the web server read `messages.jsonl` only for the project's sessions when there are any.

## 0.3.3 — 2026-11-19

### Fixed
- The `infra` scope now runs Code Generation and Build and Test (15 of 33 stages), matching the AI-DLC guide: Code Generation writes the IaC from the Infrastructure Design and Build and Test runs the IaC checks before Environment Provisioning applies it.

## 0.3.2 — 2026-11-06

### Fixed (AI-DLC v1 dashboard)
- Construction no longer shows progress before it starts: stages are matched to `aidlc-state.md` by their exact names, so "NFR Requirements" no longer picks up "Requirements Analysis".
- A checked stage whose state line says it is awaiting approval shows as "generated, awaiting approval" instead of done.
- Acceptance-criteria checkboxes in `user-stories/` are no longer counted as tasks.
- The project name comes from the `**Project**` field of the state file before the workspace folder name.
- All `*-questions*.md` files are read (clarification rounds included); an empty `[Answer]:` in a stage the state marks done is shown as "no answer in the file", not as pending.
- Without `execution-plan.md`, the Process tab says the plan does not exist yet and how the stages are classified until Workflow Planning runs.

### Security
- **No inline script anywhere.** Buttons and links no longer use inline `onclick` handlers: the markup carries `data-act` / `data-args` (JSON, escaped) and one delegated listener calls an allowlisted function. All HTML goes through a single `setHTML()` helper. With that, every flavor runs under a Content Security Policy that blocks inline script: `dashboard.html` allows only its own `<script>` blocks by hash, the extension webview only its `media/` files, and the web server sends a `script-src 'self'` header (plus `nosniff`, `no-referrer` and `frame-ancestors 'none'`). Text that slipped past escaping could no longer run.
- The knowledge space name must be one plain folder name; names with `..` or separators are refused (web server and extension) instead of being cleaned up.
- Error messages are shown in the page instead of `alert()`; state-file keys are regex-escaped before building a `RegExp`.
- Values read from project files are escaped everywhere they reach markup: the load error, the Guard Policy / Change Control chip class, status-derived CSS classes and stage slugs. Counters from `runtime-graph.json` are rendered only as numbers.
- Build instructions pin `@vscode/vsce@4.1.0`.

### Docs
- The README states that this is sample code, not production-ready.

## 0.3.1 — 2026-11-05

### Validated against AI-DLC 2.11.0
- Stage list and the stage-by-scope matrix match 2.11.0 exactly (33 stages, 11 scopes, 330 cells).

### Added
- **Workflow tab follows this work, not only the scope default.** For the running scope, EXECUTE/SKIP comes from `aidlc-state.md`, so a tailored plan (`--skip`/`--add`, `/aidlc compose`), a greenfield skip of Reverse Engineering or an `/aidlc skip` show up. Stages that differ from the scope default are marked, with the reason in the tooltip, and the counts use the real plan.
- **Settings for this work**: Plan, Guard Policy, Plan Approval, Collaborators, Sensors, Learnings, Summary Confirmation, Guards Off/On, Project Type and Construction iteration/execution, each with where it came from (scope default, you, a command).
- **Approval banner**: stages awaiting your approval (`[?]`) or being revised (`[R]`) are highlighted on the board and in a banner; archived work is flagged.
- **Installed stage graph**: when the project has `stage-graph.json` next to `scope-grid.json`, the board uses its dependencies, and the card tooltips show ALWAYS/CONDITIONAL, the condition, and the lead and support agents.
- Audit events without a translation are shown in readable form (`GUARD_POLICY_SET` → "Guard policy set").
- The IDE extension now reads `scope-grid.json` and `stage-graph.json` too.

### Added
- **AI-DLC v1 workflows in the extension.** `AIDLC: Open Dashboard` picks the dashboard from the workspace: `aidlc/` opens the v2 dashboard, otherwise `aidlc-docs/` opens the v1 dashboard (the same `aidlc-v1-dashboard.html`, with its Process, Questions, Files and Tokens tabs). In the IDE the v1 dashboard needs no folder picker: the extension reads `aidlc-docs/`, refreshes on every change and fills the Tokens tab from the Kiro and Claude Code transcripts of the workspace. `AIDLC: Open AI-DLC v1 Dashboard` / `v2` and the `aidlcDashboard.version` setting (`auto`, `v2`, `v1`) force one of them.
- **Projects outside the workspace root.** The extension finds `aidlc/` and `aidlc-docs/` in every open folder of a multi-root workspace and in their subfolders (skipping `node_modules` and `.git`). With more than one project it asks which to show and remembers the choice per workspace; `AIDLC: Select Project Folder…` and the dashboard's open-folder button switch project or pick a folder outside the workspace (the project folder itself, or its `aidlc/` / `aidlc-docs/`). Token usage is matched to the project folder and to the workspace folder that holds it.

### Changed
- **Workflow dependency lines redrawn.** Arrows connect only the stages that run (bridging skipped ones), redundant shortcuts are dropped, and the lines go through the gaps between cards instead of crossing them. Hover or Tab to a card to highlight what it depends on and what depends on it.
- **New color theme** based on the AI-DLC site palette (aidlc.aifile.com.br), with a light/dark toggle next to the language selector. The default follows the IDE theme in the extension and the OS preference in the browser; Mermaid diagrams follow the theme.
- Skipped stages are struck through with a dashed border instead of faded, and cards are opaque so lines never show through.

### Fixed
- The compiled `scope-grid.json` shipped by AI-DLC 2.x (`{ scope: { stages: {...} } }`) was read as all-SKIP, so every scope chip showed 0 stages.
- A state field with an empty value (for example `Worktree Path`) took the value of the next line.
- Workflow tab and Help: the scope descriptions (for example "The full-lifecycle default: all 33 stages") were shown in Portuguese in every language; they now follow the selected language (pt/en/es).

### Security
- Web server: rejects requests whose `Host` header is not a loopback name (DNS-rebinding guard) and cross-origin HTTP requests; express updated to 4.22.3.

## 0.3.0 — 2026-10-16

### Added
- **Experts tab (🧩)** — manage AI-DLC **team knowledge (Tier 2)** from the dashboard: view, create, edit and delete the free-form `.md` files under `aidlc/spaces/<space>/knowledge/`. Master-detail layout with a closed registry of the 14 shipped agents (11 domain experts, 2 reviewers, the composer) plus the `aidlc-shared` bucket loaded by every agent. Markdown viewer, inline editor, pt/en/es.
- First **write** capability. The extension host handles `listKnowledge` / `readKnowledge` / `writeKnowledge` / `deleteKnowledge`; the standalone HTML writes via the File System Access API.
- **Live refresh**: the Experts tab reacts to knowledge edits made outside the UI (by the AI-DLC engine or on disk), reusing the existing `aidlc/` watcher — same behavior as the rest of the dashboard.

### Security
- Every write passes a sandbox: destination must be one of the 15 allowed dirs (14 agent slugs + `aidlc-shared`), the filename must be a safe lowercase `*.md`, and the resolved path must stay under the space's `knowledge/` root. Writes are atomic (temp + rename). Scope is restricted to Tier 2 — never touches `.claude/` (Tier 1), `memory/` (rules), `codekb/` or `documentkb/`. The closed slug list also prevents creating a typo'd directory the engine would silently ignore.

## 0.2.5 — 2026-10-07

### Added
- **Units & Bolts panel** on the Workflow tab — models Construction's per-unit loop. Triggered by the existence of units (not by the phase), in three states:
  - **Plan** (units generated, Construction not started): compact card with unit/bolt counts and the Bolt sequence (🦴 marks the walking skeleton).
  - **Live** (Construction active): done/running/queued/failed counts, Bolt track, and a unit grid with per-stage progress (3.1 → 3.5), DAG dependencies and the current stage. The stage grid collapses behind a toggle.
  - **Done** (Construction verified / Operation): read-only summary, expandable.
  - Intents without units (e.g. a classic intent with no decomposition) keep the stage grid unchanged.
- Reads `inception/units-generation/unit-of-work-dependency.md` (yaml DAG), `unit-of-work.md`, `inception/delivery-planning/bolt-plan.md`, the `Per unit:` blocks of `aidlc-state.md` and `BOLT_STARTED` / `BOLT_COMPLETED` / `BOLT_FAILED` audit events.

### Changed
- **`classic` scope synced to upstream: 26 → 18 stages** (v1-style Inception + Construction; skips Ideation, CI Pipeline and Operation). Existing classic intents still render from their recorded stage plan.

## 0.2.4 — 2026-09-04

### Added
- **Files tab (📁)** — browse the `aidlc/` artifact tree (intents, `memory/`, `codekb/`) and read `.md`/`.json` in place. Markdown renders to HTML and **Mermaid diagrams render inline** — Mermaid is bundled in the extension (`media/mermaid.min.js`) and inlined into the standalone HTML, so diagrams render offline.
- **Audit decisions** — the Audit tab now leads with a **Recorded Decisions** card (stage + rationale) and shows per-event detail (decision text, subagent messages, health details) instead of only the event name.

### Changed
- READMEs refreshed for AI-DLC 2.0 GA branding and the new Workflow/Files tabs.

## 0.2.3 — 2026-09-04

### Added
- **Workflow tab (🗺️)** — shows the workflow shape (5 phases × 33 stages) for the running scope, driven by the intent's real `scope`; EXECUTE stages are highlighted per phase, SKIP dimmed, and the intent's live done/current stages are marked. Chips let you preview the 11 stock scopes.
- **Token/credit auto-refresh** — token and credit data now updates on its own: on every `aidlc/` change and on a periodic 30s timer (extension host-driven), or a 30s browser-side loop in the single-file HTML. Manual refresh button retained; a last-updated indicator shows the last reload.

### Changed
- **Synced to AI-DLC 2.0 GA (33 stages)**: Inception `application-design` renamed to `domain-design` and a new `contract-design` stage added; agent leads updated per the GA phases-and-stages doc; help text now reads "33 stages".

## 0.2.2 — 2026-08-10

### Fixed
- Refresh no longer dies silently when the engine rewrites a JSON mid-read (e.g. `runtime-graph.json`): parsing is now fault-tolerant, a broken intent no longer blocks the others, and the previous cycle's data is reused until the file is readable again
- Refresh failures now show a visible warning in the refresh indicator (with the error in the tooltip) instead of only logging to the console
- Top stats ("Stages Completed" and overall progress) now update in real time: they are derived from the `aidlc-state.md` checkboxes (same always-fresh source as the Phases tab) instead of `runtime-graph.json`

### Changed
- **Scope-aware progress**: the completion percentage counts only stages planned as EXECUTE for the chosen scope — stages skipped by the scope no longer inflate the denominator (no manual selection needed; the plan comes from the state file)
- State parser accepts `—`, `–` or `-` as the checkbox separator

## 0.2.1 — 2026-07-31

### Added
- **Kiro credits**: reads `promptTurnSummaries` from Kiro session files — credit totals, credits per session and an exact **Credits per Stage** table (same attribution-by-timestamp as the Claude cost card)
- Version footer (`AIDLC Dashboard vX.Y.Z`) injected at build time from this package's version

## 0.2.0 — 2026-07-31

### Added
- **Cost per Stage (estimated)** card in the Tokens tab: cross-references transcript message timestamps with each stage's execution window and applies reference model pricing (see the `PRICING` table in the dashboard source)
- Accessibility pass: ARIA roles for tabs and modals, focus management, visible focus outlines, `prefers-reduced-motion` support
- Friendly "Not an AI-DLC project" screen when the workspace lacks the `aidlc/spaces/…/intents` structure

### Changed
- All file-derived content is now HTML-escaped before rendering (XSS hardening)
- Each tab renders inside an error boundary — a parsing failure in one tab no longer breaks the whole dashboard

## 0.1.0 — 2026-07-31

- Initial release: phases, stages, detail modals, knowledge, audit trail, token usage (Claude Code + Kiro), multi-intent selector, i18n (EN/PT/ES), file watcher
