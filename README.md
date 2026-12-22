# AI-DLC Dashboard

> **Maturity:** This is sample code for demonstration purposes. It ships with demo-grade defaults and is
> intended for a single user on their own machine. See [Hardening](#hardening) before any shared use.

## Overview

A local, real-time dashboard for [AI-DLC](https://github.com/awslabs/aidlc-workflows) v2 workflows run
with [Kiro](https://kiro.dev) or Claude Code. It reads the `aidlc/` folder that the AI-DLC workflow writes
into your project and shows:

- **Workflow**: detects the scope selected for the workflow and draws which of the 33 stages run, how they
  depend on each other, their live status and the verification gates between phases.
- **Phases / Stages**: progress per phase and per stage, with the active agent and timing.
- **Units & Bolts**: the Construction plan and live per-unit progress when a workflow decomposes into units.
- **Files**: the AI-DLC artifacts (Markdown, JSON) with Mermaid diagrams rendered in place.
- **Experts**: create, edit and delete Tier 2 team knowledge for each AI-DLC agent.
- **Knowledge / Audit**: learned rules, recorded decisions and the audit trail.
- **Tokens**: Kiro credits and Claude Code token usage, attributed to each workflow stage.

Everything runs locally. The dashboard does not call any AWS service and sends no data off your machine.

<details>
<summary>More screenshots</summary>

![Workflow tab in the light theme, with the mouse over Requirements Analysis: its dependency arrows and the stages it connects are highlighted and the rest is faded](docs/images/workflow-light.png)

![Experts tab: Tier 2 team knowledge grouped by agent, with a Markdown file and its Mermaid diagram open for the Solutions Architect](docs/images/experts.png)

![Files tab: the aidlc/ artifact tree with a domain model Markdown file and its Mermaid class diagram rendered in place](docs/images/files.png)

![Tokens tab: Kiro credits per session and per workflow stage for a sample workflow](credit.png)

![AI-DLC v1 dashboard in English: overall progress, indicators and phase progress for an aidlc-docs/ workspace](docs/images/dashboard-v1.png)

</details>

The screenshots use the fictional sample workspace and invented session data.

![Workflow tab for a sample feature-scope workflow: the 33 stages across the Init, Ideation, Inception, Construction and Operation columns, with completed stages checked, the current stage highlighted and the verification gates between phases](dashboard.png)

It ships in three flavors that share one rendering engine:

| Flavor | Path | Best for |
|---|---|---|
| Standalone HTML | `dashboard.html` | No install; Chrome, Edge or Opera (File System Access API) |
| Kiro / VS Code extension | `aidlc-dashboard-extension/` | Live file watching inside the IDE |
| Local web server | `web/` | Any modern browser, via a small Node.js server on `127.0.0.1` |

For workflows that still use AI-DLC v1 (the `aidlc-docs/` format of
[aidlc-workflows v1.0.1](https://github.com/awslabs/aidlc-workflows/tree/v1.0.1)), open
`aidlc-v1-dashboard.html` in Chrome, Edge or Opera and select the project's `aidlc-docs/` folder. It is a
separate standalone file with progress, questions, artifacts and token usage, in English, Portuguese
and Spanish. Its **Process** tab shows the 14 stages of v1.0.1 with which ones will run, which were
skipped and which are still to be decided, read from `aidlc-state.md` and the execution plan. The IDE
extension opens this v1 dashboard on its own when the project has `aidlc-docs/` and no `aidlc/`.

## Prerequisites

- An AI-DLC v2 workflow in a project (the dashboard reads its `aidlc/` folder), or the fictional sample in
  `examples/aidlc-sample/`
- For the extension or the web server: Node.js 18 or later
- For the extension: Kiro IDE or VS Code 1.90 or later
- For the standalone HTML and the web server: a browser from 2024 or later (Chrome or Edge 120+, Firefox 121+, Safari 17.4+), because the bundled Mermaid 12 targets ES2024

## Cost

This sample does not create any AWS resources and has no AWS cost.

## Deploy

### Standalone HTML

1. Open `dashboard.html` in Chrome, Edge or Opera.
2. Click **Open aidlc Folder** and select your project's `aidlc/` folder (or `examples/aidlc-sample/`).

### Kiro / VS Code extension

```bash
cd aidlc-dashboard-extension
npm ci
npm run compile
npx --yes @vscode/vsce@4.1.0 package     # produces aidlc-dashboard-<version>.vsix
```

Install the `.vsix` from the Command Palette (**Extensions: Install from VSIX**), then run
**AIDLC: Open Dashboard** in a project that contains an `aidlc/` folder (v2) or an `aidlc-docs/` folder (v1),
at the root or in a subfolder of any open folder. With more than one project it asks which one to show;
**AIDLC: Select Project Folder…** switches project or picks a folder outside the workspace.

### Local web server

```bash
cd web
npm ci
npm run server -- /path/to/your/project
```

Open the URL printed in the terminal (for example `http://localhost:3939`).

## Usage

Run an AI-DLC workflow in your project as usual. The dashboard picks up every change to the `aidlc/`
folder: the extension and the web server react to file events, the standalone HTML polls every 5 seconds.
The UI is available in English, Portuguese and Spanish.

## Development

The source lives in `src/` (one module per concern). `dashboard.html` is generated from it:

```bash
node build.js                                         # rebuild dashboard.html
node aidlc-dashboard-extension/scripts/extract-assets.js   # refresh the extension/web engine
node tests/run-tests.js                               # dependency-free test suite
```

## Cleanup

Nothing to clean up in AWS. To remove the extension, uninstall **AIDLC Dashboard** from the Extensions view.
To stop the web server, press `Ctrl+C` in its terminal.

## Hardening

This is sample code for demonstration and learning. It is not production-ready and is not intended for
production use. Review it, test it and add your own security controls before using it with real data or
sharing it with other users.

The web server has no authentication by design and binds only to `127.0.0.1`. Before any shared use,
add authentication, restrict the project paths it can read, and review the transcript folders it reads.
See [SECURITY.md](SECURITY.md).

## Security

See [CONTRIBUTING](CONTRIBUTING.md#security-issue-notifications) for more information.

## License

This library is licensed under the MIT-0 License. See the LICENSE file.
Third-party components are listed in [THIRD-PARTY-LICENSES](THIRD-PARTY-LICENSES).
