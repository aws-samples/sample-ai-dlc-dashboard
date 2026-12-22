# Security

## Reporting a vulnerability

If you discover a potential security issue in this project, notify AWS/Amazon Security via the
[vulnerability reporting page](http://aws.amazon.com/security/vulnerability-reporting/).
Please do **not** create a public GitHub issue.

## Security model

The dashboard is a local, read-mostly viewer for the `aidlc/` folder that the AI-DLC workflow writes
into a project. It does not call any AWS service and sends no data off the machine.

| Flavor | What it can read | What it can write | Network exposure |
|---|---|---|---|
| Standalone `dashboard.html` | Only folders the user picks in the browser's folder picker (File System Access API) | Team-knowledge `.md` files under `aidlc/spaces/<space>/knowledge/`, after the browser asks the user for write permission | None |
| IDE extension | The open workspace's `aidlc/` folder and the local Kiro / Claude Code transcript folders | Team-knowledge `.md` files only | None (VS Code webview) |
| Web server (`web/`) | The project path passed on the command line, plus the local Kiro / Claude Code transcript folders | Team-knowledge `.md` files only | Binds to `127.0.0.1` only |

Controls in place:

- All content read from workflow files is HTML-escaped before rendering. Markdown links are limited to
  `http(s)`, `mailto`, relative and anchor URLs; Mermaid runs with `securityLevel: 'strict'`.
- Knowledge writes are restricted to a closed list of 15 directories, safe lower-case `*.md` file names,
  and resolved paths that stay inside the space's `knowledge/` root. Writes are atomic (temp file + rename).
- The web server binds to loopback, rejects requests whose `Host` header is not a loopback name
  (DNS-rebinding guard), rejects cross-origin HTTP requests and WebSocket handshakes, and has no
  authentication by design: it is a single-user local tool. Do not expose it on a shared network
  interface, reverse proxy or tunnel.

## Hardening before any shared use

This is sample code with demo-grade defaults. If you adapt it for anything beyond a single user's
machine, add authentication, restrict the readable project paths to an allowlist, and review the
transcript folders the web server reads.
