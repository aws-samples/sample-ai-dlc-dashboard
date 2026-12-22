# AIDLC Dashboard

A dashboard for [AI-DLC](https://github.com/awslabs/aidlc-workflows) workflows (2.0, GA on `main`), rendered inside your IDE. It reads the `aidlc/` folder of your open workspace and shows workflow status in real time — no configuration, no folder pickers.

## Features

- **Workflow** — the shape of the run: which of the 33 stages execute under the active scope (EXECUTE highlighted, SKIP struck through), dependency arrows between the stages that run (hover a card to highlight them), approval-gate counts, verification gates, and live done/current stages; chips preview all 11 scopes and composed/custom scopes
- **Phases & Stages** — live progress across the 5 phases and 33 stages, with per-stage status (completed, in progress, awaiting approval, skipped), responsible agent and execution time
- **Files** — browse the `aidlc/` artifact tree and read `.md`/`.json` in place, with Markdown rendered to HTML and **Mermaid diagrams rendered inline** (bundled, offline)
- **Detail modals** — click any phase or stage to see what it does, execution data (gate outcome, duration, sensors passed/failed), stage memory (interpretations, deviations, trade-offs, open questions) and captured learnings
- **Knowledge** — learned decisions and persistent NEVER/ALWAYS rules from the project memory
- **Audit trail** — a Recorded Decisions card (stage + rationale) plus a timeline of workflow events (sessions, gates, subagents) with per-event detail
- **Token usage** — auto-discovers harness transcripts:
  - Claude Code: full token counts (input/output/cache) from `~/.claude/projects/`
  - Kiro IDE: sessions and peak context-window usage from `~/.kiro/sessions/` (Kiro does not store token counts locally)
- **Cost per Stage** — cross-references transcript timestamps with each stage's execution window: estimated USD for Claude Code (reference model pricing) and exact **subscription credits** for Kiro (`promptTurnSummaries`), answering "how much did this feature cost?" per stage
- **Multi-intent** — when a workspace has multiple workflow runs, a selector lets you switch between them
- **i18n** — English, Portuguese and Spanish, auto-detected with a manual selector (English fallback)

## Usage

1. Open a project that contains an `aidlc/` folder (created by an AI-DLC workflow), at the root or in a subfolder
2. Run **`AIDLC: Open Dashboard`** from the Command Palette

The dashboard updates automatically whenever files under `aidlc/` change (file watcher, 500ms debounce). Token/credit data refreshes automatically too — on every `aidlc/` change and on a periodic 30s timer — so usage stays current without clicking. Use the refresh button to force an immediate reload.

### AI-DLC v1 workflows

`AIDLC: Open Dashboard` picks the dashboard from the workspace: an `aidlc/` folder opens the v2 dashboard; otherwise an `aidlc-docs/` folder (AI-DLC v1) opens the v1 dashboard, with its Overview, Process, Phases, Questions, Files and Tokens tabs. The extension reads every `.md` under `aidlc-docs/`, refreshes on each change and fills the Tokens tab from the workspace's Kiro and Claude Code transcripts, so no folder picker is needed.

The project can be anywhere in the workspace: the extension looks in every open folder (multi-root workspaces included) and in their subfolders. With more than one AI-DLC project it asks which one to show and remembers the choice for the workspace; **`AIDLC: Select Project Folder…`** (or the dashboard's open-folder button) lets you switch, or pick a folder outside the workspace.

To choose one explicitly, run **`AIDLC: Open AI-DLC v1 Dashboard`** or **`AIDLC: Open AI-DLC v2 Dashboard`**, or set `aidlcDashboard.version` to `v1` or `v2` (default `auto`).

## How it works

```
┌────────────────────┐  postMessage   ┌─────────────────────────┐
│ Extension host      │ ─────────────▶ │ Webview                 │
│ (src/extension.ts)  │                │ (media/core.js + css)   │
│                     │ ◀───────────── │                         │
│ - reads aidlc/      │  ready/refresh │ - renders tabs, modals  │
│ - reads transcripts │                │ - i18n (pt/en/es)       │
│ - FileSystemWatcher │                │ - bridge.js = data glue │
└────────────────────┘                └─────────────────────────┘
```

- The **host** reads all data with Node `fs`: workflow state (`aidlc-state.md`), runtime graph (`runtime-graph.json`), audit logs, project memory, and harness transcripts. It pushes JSON payloads to the webview.
- The **webview** is generated from a standalone `dashboard.html` (single source of truth). `scripts/extract-assets.js` extracts its CSS/JS into `media/`; `media/bridge.js` overrides the browser data layer (File System Access API) with `postMessage` calls.

### Data sources

| Data | Location |
|---|---|
| Workflow state | `<workspace>/aidlc/spaces/<space>/intents/<intent>/` |
| Project memory | `<workspace>/aidlc/spaces/<space>/memory/project.md` |
| Claude Code tokens | `~/.claude/projects/<flattened-workspace-path>/*.jsonl` |
| Kiro sessions | `~/.kiro/sessions/<hash>/sess_*/` (filtered by `workspacePaths`) |

## Development

```bash
npm install
node scripts/extract-assets.js   # regenerate media/ from ../dashboard.html
npm run compile                  # tsc → out/
npx --yes @vscode/vsce@4.1.0 package         # build the .vsix
```

To change the UI, edit the modules under `../src/`, rebuild with `node ../build.js`, then re-run the extract script — do not edit `../dashboard.html`, `media/core.js` or `media/dashboard.css` by hand (all three are generated).

### Updating an installed extension

The UI is a snapshot of the built `dashboard.html` baked into the `.vsix` at package time — source changes do not reach an installed extension by themselves. To ship an update:

1. Edit `../src/` (UI, then `node ../build.js`) and/or `src/extension.ts` (host)
2. `node scripts/extract-assets.js`
3. Bump `version` in `package.json` (e.g. `0.1.0` → `0.1.1`)
4. `npx --yes @vscode/vsce@4.1.0 package` (compiles automatically via `vscode:prepublish`)
5. Command Palette → *Extensions: Install from VSIX* — it replaces the previous version in place, no uninstall needed
6. *Developer: Reload Window* so already-open windows pick up the new version

## Requirements

- A workspace containing an `aidlc/` folder (AI-DLC 2.0)
- VS Code / Kiro IDE ≥ 1.90 (the bundled Mermaid 12 needs the newer webview engine)

## License

MIT
