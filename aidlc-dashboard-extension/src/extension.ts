import * as vscode from 'vscode';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import * as crypto from 'crypto';

let panel: vscode.WebviewPanel | undefined;

// Which dashboard the panel shows: v2 reads aidlc/ (AI-DLC 2.x), v1 reads aidlc-docs/ (AI-DLC 1.x).
type Flavor = 'v1' | 'v2';
let flavor: Flavor = 'v2';
// The folder that holds aidlc/ (v2) or aidlc-docs/ (v1). It can be any workspace folder,
// a subfolder of one, or a folder the user picked outside the workspace.
let projectDir: string | undefined;

interface Project { dir: string; flavor: Flavor; }
const STATE_KEY = 'aidlcDashboard.project';

export function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(
    vscode.commands.registerCommand('aidlcDashboard.open', () => openProject(context, settingFlavor(), false)),
    vscode.commands.registerCommand('aidlcDashboard.openV1', () => openProject(context, 'v1', false)),
    vscode.commands.registerCommand('aidlcDashboard.openV2', () => openProject(context, 'v2', false)),
    vscode.commands.registerCommand('aidlcDashboard.selectProject', () => openProject(context, settingFlavor(), true))
  );
}

async function isDir(p: string): Promise<boolean> {
  try { return (await fs.stat(p)).isDirectory(); } catch { return false; }
}

function settingFlavor(): Flavor | undefined {
  const s = vscode.workspace.getConfiguration('aidlcDashboard').get<string>('version', 'auto');
  return s === 'v1' || s === 'v2' ? s : undefined;
}

// The folder that contains `marker` as a path segment (the last one), or undefined.
function parentOf(fsPath: string, marker: string): string | undefined {
  const parts = fsPath.split(path.sep);
  const i = parts.lastIndexOf(marker);
  return i > 0 ? parts.slice(0, i).join(path.sep) || path.sep : undefined;
}

// Every aidlc/ (v2) and aidlc-docs/ (v1) in the open workspace folders, at the root of a
// folder or nested anywhere below it (node_modules and .git are skipped).
async function findProjects(): Promise<Project[]> {
  const found = new Map<string, Project>();
  const add = (dir: string | undefined, f: Flavor) => { if (dir) found.set(f + '|' + dir, { dir, flavor: f }); };
  for (const ws of vscode.workspace.workspaceFolders || []) {
    if (await isDir(path.join(ws.uri.fsPath, 'aidlc'))) add(ws.uri.fsPath, 'v2');
    if (await isDir(path.join(ws.uri.fsPath, 'aidlc-docs'))) add(ws.uri.fsPath, 'v1');
  }
  const skip = '**/{node_modules,.git}/**';
  const search = async (glob: string, marker: string, f: Flavor, max: number) => {
    try {
      for (const u of await vscode.workspace.findFiles(glob, skip, max)) add(parentOf(u.fsPath, marker), f);
    } catch { /* search unavailable: keep what was found */ }
  };
  await search('**/aidlc/active-space', 'aidlc', 'v2', 100);
  await search('**/aidlc/spaces/*/intents/intents.json', 'aidlc', 'v2', 200);
  await search('**/aidlc-docs/**/*.md', 'aidlc-docs', 'v1', 2000);
  return [...found.values()].sort((a, b) =>
    a.dir.split(path.sep).length - b.dir.split(path.sep).length || a.dir.localeCompare(b.dir) || a.flavor.localeCompare(b.flavor));
}

// A folder the user picked: the project folder itself, or its aidlc/ or aidlc-docs/.
async function projectFromFolder(dir: string, want: Flavor | undefined): Promise<Project | undefined> {
  const base = path.basename(dir);
  if (base === 'aidlc' && want !== 'v1') return { dir: path.dirname(dir), flavor: 'v2' };
  if (base === 'aidlc-docs' && want !== 'v2') return { dir: path.dirname(dir), flavor: 'v1' };
  const v2 = await isDir(path.join(dir, 'aidlc')), v1 = await isDir(path.join(dir, 'aidlc-docs'));
  if (v2 && want !== 'v1') return { dir, flavor: 'v2' };
  if (v1 && want !== 'v2') return { dir, flavor: 'v1' };
  return undefined;
}

async function browseForProject(want: Flavor | undefined): Promise<Project | undefined> {
  const picked = await vscode.window.showOpenDialog({
    canSelectFolders: true, canSelectFiles: false, canSelectMany: false,
    defaultUri: vscode.workspace.workspaceFolders?.[0]?.uri,
    openLabel: 'Use this folder',
    title: 'AIDLC Dashboard: select the project folder (or its aidlc/ or aidlc-docs/ folder)',
  });
  if (!picked || !picked.length) return undefined;
  const p = await projectFromFolder(picked[0].fsPath, want);
  if (!p) {
    const need = want === 'v1' ? 'aidlc-docs/' : want === 'v2' ? 'aidlc/' : 'aidlc/ or aidlc-docs/';
    void vscode.window.showWarningMessage(`AIDLC Dashboard: no ${need} folder in ${picked[0].fsPath}.`);
  }
  return p;
}

function projectLabel(p: Project): string {
  const rel = vscode.workspace.asRelativePath(p.dir, true);
  return rel === p.dir ? p.dir : rel;
}

// Decides which project to show. A remembered choice is reused while it still exists;
// one candidate opens directly; several (or none, or `pick`) ask the user, who can also browse.
async function resolveProject(context: vscode.ExtensionContext, want: Flavor | undefined, pick: boolean): Promise<Project | undefined> {
  const saved = context.workspaceState.get<Project>(STATE_KEY);
  if (!pick && saved && (!want || saved.flavor === want) &&
      await isDir(path.join(saved.dir, saved.flavor === 'v1' ? 'aidlc-docs' : 'aidlc'))) return saved;
  const all = (await findProjects()).filter(p => !want || p.flavor === want);
  if (!pick && all.length === 1) return all[0];
  const browse = { label: '$(folder-opened) Select a folder…', description: 'outside the list or outside the workspace' };
  const items = all.map(p => ({
    label: `${p.flavor === 'v1' ? 'AI-DLC v1' : 'AI-DLC v2'} · ${path.basename(p.dir)}`,
    description: projectLabel(p),
    detail: p.flavor === 'v1' ? 'aidlc-docs/' : 'aidlc/',
    project: p,
  }));
  const choice = await vscode.window.showQuickPick<any>([...items, browse], {
    title: 'AIDLC Dashboard',
    placeHolder: all.length ? 'Which AI-DLC project should the dashboard show?'
      : 'No aidlc/ (v2) or aidlc-docs/ (v1) folder found in this workspace. Select one:',
  });
  if (!choice) return undefined;
  return choice.project || browseForProject(want);
}

async function openProject(context: vscode.ExtensionContext, want: Flavor | undefined, pick: boolean) {
  const p = await resolveProject(context, want, pick);
  if (!p) {
    // nothing chosen: keep an open panel as it is; with none, show the v2 empty state
    if (!panel) openDashboard(context, want || 'v2', undefined);
    return;
  }
  await context.workspaceState.update(STATE_KEY, p);
  openDashboard(context, p.flavor, p.dir);
}

function openDashboard(context: vscode.ExtensionContext, want: Flavor, dir: string | undefined) {
  if (panel && flavor === want && projectDir === dir) {
    panel.reveal();
    return;
  }
  if (panel) panel.dispose(); // switching project or flavor: a fresh panel with its own watcher
  flavor = want;
  projectDir = dir;
  panel = vscode.window.createWebviewPanel(
    'aidlcDashboard',
    (flavor === 'v1' ? 'AIDLC Dashboard (v1)' : 'AIDLC Dashboard') + (dir ? ' · ' + path.basename(dir) : ''),
    vscode.ViewColumn.One,
    {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'media')],
    }
  );
  if (flavor === 'v1') {
    openV1(context);
    return;
  }
  panel.webview.html = buildHtml(panel.webview, context.extensionUri);

  panel.webview.onDidReceiveMessage(async (msg) => {
    if (msg.type === 'pickFolder') {
      void vscode.commands.executeCommand('aidlcDashboard.selectProject');
    } else if (msg.type === 'ready' || msg.type === 'refresh') {
      await sendDashboard();
      if (msg.type === 'ready') await sendTokens();
    } else if (msg.type === 'refreshTokens') {
      await sendTokens();
    } else if (msg.type === 'listTree') {
      await sendTree();
    } else if (msg.type === 'readFile') {
      await sendFile(String(msg.path || ''));
    } else if (msg.type === 'listKnowledge') {
      await sendKnowledge(msg.space);
    } else if (msg.type === 'readKnowledge') {
      try {
        const content = await readKnowledge(msg.space, msg.slug, msg.name);
        panel?.webview.postMessage({ type: 'knowledgeFile', space: msg.space, slug: msg.slug, name: msg.name, content });
      } catch (e: any) {
        panel?.webview.postMessage({ type: 'knowledgeError', op: 'read', slug: msg.slug, name: msg.name, error: e.message });
      }
    } else if (msg.type === 'writeKnowledge') {
      try {
        await writeKnowledge(msg.space, msg.slug, msg.name, msg.content);
        panel?.webview.postMessage({ type: 'knowledgeSaved', op: 'write', slug: msg.slug, name: msg.name });
        await sendKnowledge(msg.space);
      } catch (e: any) {
        panel?.webview.postMessage({ type: 'knowledgeError', op: 'write', slug: msg.slug, name: msg.name, error: e.message });
      }
    } else if (msg.type === 'deleteKnowledge') {
      try {
        await deleteKnowledge(msg.space, msg.slug, msg.name);
        panel?.webview.postMessage({ type: 'knowledgeSaved', op: 'delete', slug: msg.slug, name: msg.name });
        await sendKnowledge(msg.space);
      } catch (e: any) {
        panel?.webview.postMessage({ type: 'knowledgeError', op: 'delete', slug: msg.slug, name: msg.name, error: e.message });
      }
    }
  });

  const watcher = createAidlcWatcher();
  const tokenTimer = setInterval(() => { void sendTokens(); }, 30000);
  const self = panel;
  panel.onDidDispose(() => {
    watcher?.dispose();
    clearInterval(tokenTimer);
    if (panel === self) panel = undefined;
  });
}

// --- AI-DLC v1 dashboard: the standalone aidlc-v1-dashboard.html in host mode ---
// The page has no directory picker inside a webview, so the extension reads every .md
// under <workspace>/aidlc-docs/ and posts it ({ type: 'v1files' }), and posts the same
// token aggregate the v2 Tokens tab uses ({ type: 'tokens' }).
function openV1(context: vscode.ExtensionContext) {
  if (!panel) return;
  const self = panel;
  void buildV1Html(context.extensionUri).then(html => { if (panel === self) self.webview.html = html; });
  self.webview.onDidReceiveMessage(async (msg) => {
    if (msg.type === 'pickFolder') {
      void vscode.commands.executeCommand('aidlcDashboard.selectProject');
    } else if (msg.type === 'ready' || msg.type === 'refresh') {
      await sendV1Files();
      if (msg.type === 'ready') await sendTokens();
    } else if (msg.type === 'refreshTokens') {
      await sendTokens();
    }
  });
  let watcher: vscode.FileSystemWatcher | undefined;
  if (projectDir) {
    watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(projectDir), 'aidlc-docs/**/*.md'));
    const onChange = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => { void sendV1Files(); void sendTokens(); }, 500);
    };
    watcher.onDidChange(onChange);
    watcher.onDidCreate(onChange);
    watcher.onDidDelete(onChange);
  }
  const tokenTimer = setInterval(() => { void sendTokens(); }, 30000);
  self.onDidDispose(() => {
    watcher?.dispose();
    clearInterval(tokenTimer);
    if (panel === self) panel = undefined;
  });
}

const V1_MAX_FILES = 3000;
const V1_MAX_FILE_BYTES = 1024 * 1024;
const V1_MAX_TOTAL_BYTES = 64 * 1024 * 1024;

async function loadV1Files(docsDir: string): Promise<any[]> {
  const out: any[] = [];
  let total = 0;
  const walk = async (abs: string, rel: string, depth: number) => {
    if (depth > 8 || out.length >= V1_MAX_FILES) return;
    let entries: any[] = [];
    try { entries = await fs.readdir(abs, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (out.length >= V1_MAX_FILES) return;
      const childAbs = path.join(abs, e.name), childRel = rel + '/' + e.name;
      if (e.isDirectory()) {
        if (!e.name.startsWith('.') && e.name !== 'node_modules') await walk(childAbs, childRel, depth + 1);
      } else if (e.isFile() && e.name.toLowerCase().endsWith('.md')) {
        try {
          const st = await fs.stat(childAbs);
          if (st.size > V1_MAX_FILE_BYTES || total + st.size > V1_MAX_TOTAL_BYTES) continue;
          const text = await fs.readFile(childAbs, 'utf8');
          total += st.size;
          out.push({ path: childRel, name: e.name, text, size: st.size, mtime: st.mtimeMs });
        } catch { /* unreadable: skip */ }
      }
    }
  };
  await walk(docsDir, 'aidlc-docs', 0);
  return out;
}

async function sendV1Files() {
  if (!panel) return;
  if (!projectDir) { panel.webview.postMessage({ type: 'v1files', root: '', files: [] }); return; }
  const files = await loadV1Files(path.join(projectDir, 'aidlc-docs'));
  panel.webview.postMessage({ type: 'v1files', root: path.basename(projectDir), files });
}

async function buildV1Html(extensionUri: vscode.Uri): Promise<string> {
  const file = vscode.Uri.joinPath(extensionUri, 'media', 'aidlc-v1-dashboard.html');
  const html = await fs.readFile(file.fsPath, 'utf8');
  const nonce = crypto.randomBytes(16).toString('hex');
  // The page builds its markup with createElement/innerHTML and wires events in script,
  // so a nonce on its single inline <script> is enough; nothing loads from the network.
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'nonce-${nonce}';">`;
  return html
    .replace(/<head>/i, `<head>\n${csp}`)
    .replace(/<script>/g, `<script nonce="${nonce}">`);
}

let debounceTimer: NodeJS.Timeout | undefined;

function createAidlcWatcher(): vscode.FileSystemWatcher | undefined {
  if (!projectDir) return undefined;
  const watcher = vscode.workspace.createFileSystemWatcher(
    new vscode.RelativePattern(vscode.Uri.file(projectDir), 'aidlc/**')
  );
  const onChange = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => { void sendDashboard(); void sendTokens(); }, 500);
  };
  watcher.onDidChange(onChange);
  watcher.onDidCreate(onChange);
  watcher.onDidDelete(onChange);
  return watcher;
}

async function sendDashboard() {
  if (!panel) return;
  const dashboard = await loadDashboard();
  panel.webview.postMessage({ type: 'data', dashboard });
}

async function sendTokens() {
  if (!panel) return;
  const tokens = await loadTokens();
  panel.webview.postMessage({ type: 'tokens', tokens });
}

// --- File browser: lista a árvore e lê arquivos, rooted em aidlc/ ---
const FB_EXTS = ['.md', '.json', '.txt', '.yaml', '.yml'];
const FB_SKIP_DIRS = new Set(['.aidlc-hooks-health', '.aidlc-stop-hook', '.aidlc-sessions', 'node_modules', '.git', 'templates']);
function fbInteresting(name: string): boolean {
  if (name.startsWith('.') && !name.endsWith('.md')) return false;
  return FB_EXTS.some(e => name.toLowerCase().endsWith(e));
}

async function walkTree(absDir: string, relBase: string, depth: number): Promise<any[]> {
  if (depth > 6) return [];
  let entries: any[] = [];
  try { entries = await fs.readdir(absDir, { withFileTypes: true }); } catch { return []; }
  const out: any[] = [];
  for (const e of entries) {
    const rel = relBase ? relBase + '/' + e.name : e.name;
    if (e.isDirectory()) {
      if (FB_SKIP_DIRS.has(e.name) || e.name.startsWith('.')) continue;
      const children = await walkTree(path.join(absDir, e.name), rel, depth + 1);
      if (children.length) out.push({ name: e.name, path: rel, kind: 'dir', children });
    } else if (e.isFile() && fbInteresting(e.name)) {
      out.push({ name: e.name, path: rel, kind: 'file' });
    }
  }
  out.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'dir' ? -1 : 1));
  return out;
}

async function loadTree(): Promise<any[]> {
  const root = aidlcRoot();
  if (!root) return [];
  const activeSpaceRaw = await readText(path.join(root, 'active-space'));
  const space = (activeSpaceRaw ? activeSpaceRaw.trim() : 'default') || 'default';
  const spaceDir = path.join(root, 'spaces', space);
  const roots: any[] = [];
  // intents (cada intent seu próprio nó)
  const intentsBase = path.join(spaceDir, 'intents');
  try {
    for (const e of await fs.readdir(intentsBase, { withFileTypes: true })) {
      if (e.isDirectory() && !e.name.startsWith('.')) {
        const relBase = `spaces/${space}/intents/${e.name}`;
        const children = await walkTree(path.join(intentsBase, e.name), relBase, 0);
        if (children.length) roots.push({ name: e.name, path: relBase, kind: 'dir', children });
      }
    }
  } catch { /* sem intents */ }
  for (const sub of ['memory', 'codekb']) {
    const relBase = `spaces/${space}/${sub}`;
    const children = await walkTree(path.join(spaceDir, sub), relBase, 0);
    if (children.length) roots.push({ name: sub, path: relBase, kind: 'dir', children });
  }
  return roots;
}

async function sendTree() {
  if (!panel) return;
  const tree = await loadTree();
  panel.webview.postMessage({ type: 'tree', tree });
}

async function sendFile(relPath: string) {
  if (!panel) return;
  const root = aidlcRoot();
  if (!root) { panel.webview.postMessage({ type: 'file', path: relPath, content: null }); return; }
  // Guarda contra path traversal: resolve e exige que fique sob a raiz aidlc/
  const abs = path.resolve(root, relPath);
  const rootResolved = path.resolve(root);
  if (abs !== rootResolved && !abs.startsWith(rootResolved + path.sep)) {
    panel.webview.postMessage({ type: 'file', path: relPath, content: null });
    return;
  }
  const content = await readText(abs);
  panel.webview.postMessage({ type: 'file', path: relPath, content });
}

function aidlcRoot(): string | undefined {
  return projectDir ? path.join(projectDir, 'aidlc') : undefined;
}

// Paths transcripts may be keyed by: the project folder, then the workspace folder holding it.
function tokenPaths(): string[] {
  const out: string[] = [];
  if (projectDir) out.push(projectDir);
  const ws = projectDir ? vscode.workspace.getWorkspaceFolder(vscode.Uri.file(projectDir)) : vscode.workspace.workspaceFolders?.[0];
  if (ws && !out.includes(ws.uri.fsPath)) out.push(ws.uri.fsPath);
  return out;
}

// --- Team Knowledge store (Tier 2): manage aidlc/spaces/<space>/knowledge/ ---
// WRITE surface. Only AI-DLC's user-owned Tier 2 layer is writable: free-form
// .md under aidlc/spaces/<space>/knowledge/, in 'aidlc-shared' (every agent) or
// a per-agent dir whose name matches the agent slug EXACTLY. Never touches Tier 1
// (.claude/), rules (memory/), codekb/ or documentkb/. Every mutation passes
// sandboxKnowledge(): allowed slug (closed list), safe lowercase *.md name, and a
// resolved path that stays under the space's knowledge/ root.
const AIDLC_AGENT_SLUGS = [
  'aidlc-product-agent', 'aidlc-design-agent', 'aidlc-delivery-agent',
  'aidlc-architect-agent', 'aidlc-aws-platform-agent', 'aidlc-compliance-agent',
  'aidlc-devsecops-agent', 'aidlc-developer-agent', 'aidlc-quality-agent',
  'aidlc-pipeline-deploy-agent', 'aidlc-operations-agent',
  'aidlc-product-lead-agent', 'aidlc-architecture-reviewer-agent',
  'aidlc-composer-agent',
];
const KNOWLEDGE_ALLOWED_DIRS = new Set<string>(['aidlc-shared', ...AIDLC_AGENT_SLUGS]);
const KNOWLEDGE_NAME_RE = /^[a-z0-9][a-z0-9._-]*\.md$/;
const MAX_KNOWLEDGE_BYTES = 512 * 1024;

async function getActiveSpace(): Promise<string> {
  const root = aidlcRoot();
  if (!root) return 'default';
  const raw = await readText(path.join(root, 'active-space'));
  return (raw ? raw.trim() : '') || 'default';
}

async function listSpaces(): Promise<string[]> {
  const root = aidlcRoot();
  if (!root) return ['default'];
  try {
    const entries = await fs.readdir(path.join(root, 'spaces'), { withFileTypes: true });
    const dirs = entries.filter(e => e.isDirectory() && !e.name.startsWith('.')).map(e => e.name);
    return dirs.length ? dirs.sort() : ['default'];
  } catch { return ['default']; }
}

// A space is one plain folder name under spaces/ (no separators, no ".."); anything else is refused.
const SPACE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
function validSpace(space?: string): string | null {
  const s = String(space || 'default');
  return SPACE_NAME_RE.test(s) && !s.includes('..') ? s : null;
}
function knowledgeRootFor(space?: string): string | null {
  const root = aidlcRoot();
  const s = validSpace(space);
  if (!root || !s) return null;
  return path.join(root, 'spaces', s, 'knowledge');
}

function sandboxKnowledge(space: string | undefined, slug: string, name: string): { abs: string; dir: string; kroot: string } {
  if (!KNOWLEDGE_ALLOWED_DIRS.has(slug)) {
    const err: any = new Error('invalid knowledge directory: ' + slug); err.code = 'BAD_SLUG'; throw err;
  }
  if (typeof name !== 'string' || !KNOWLEDGE_NAME_RE.test(name)) {
    const err: any = new Error('invalid filename (use lowercase kebab-case ending in .md)'); err.code = 'BAD_NAME'; throw err;
  }
  if (!validSpace(space)) { const err: any = new Error('invalid space name'); err.code = 'BAD_SPACE'; throw err; }
  const kroot = knowledgeRootFor(space);
  if (!kroot) { const err: any = new Error('no workspace open'); err.code = 'NO_PROJECT'; throw err; }
  const dir = path.resolve(kroot, slug);
  const abs = path.resolve(dir, name);
  const krootResolved = path.resolve(kroot);
  if (abs !== path.join(krootResolved, slug, name) || !abs.startsWith(krootResolved + path.sep)) {
    const err: any = new Error('path escapes knowledge root'); err.code = 'ESCAPE'; throw err;
  }
  return { abs, dir, kroot: krootResolved };
}

async function listKnowledge(requestedSpace?: string): Promise<any> {
  const root = aidlcRoot();
  if (!root) return { error: 'No workspace open' };
  const spaces = await listSpaces();
  let space = requestedSpace && spaces.includes(requestedSpace) ? requestedSpace : await getActiveSpace();
  if (!validSpace(space)) space = 'default'; // active-space file with an unusable name
  const kroot = knowledgeRootFor(space)!;
  let knowledgeExists = false;
  try { await fs.access(kroot); knowledgeExists = true; } catch { }
  const dirs: Record<string, any[]> = {};
  for (const slug of KNOWLEDGE_ALLOWED_DIRS) {
    const d = path.join(kroot, slug);
    const files: any[] = [];
    try {
      const entries = await fs.readdir(d, { withFileTypes: true });
      for (const e of entries) {
        if (e.isFile() && e.name.toLowerCase().endsWith('.md')) {
          let bytes = 0, mtime: number | null = null;
          try { const st = await fs.stat(path.join(d, e.name)); bytes = st.size; mtime = st.mtimeMs; } catch { }
          files.push({ name: e.name, bytes, mtime });
        }
      }
      files.sort((a, b) => a.name.localeCompare(b.name));
    } catch { }
    dirs[slug] = files;
  }
  return { space, spaces, knowledgeExists, dirs };
}

async function readKnowledge(space: string | undefined, slug: string, name: string): Promise<string | null> {
  const { abs } = sandboxKnowledge(space, slug, name);
  return readText(abs);
}

async function writeKnowledge(space: string | undefined, slug: string, name: string, content: string): Promise<boolean> {
  const { abs, dir } = sandboxKnowledge(space, slug, name);
  const body = String(content == null ? '' : content);
  if (Buffer.byteLength(body, 'utf8') > MAX_KNOWLEDGE_BYTES) {
    const err: any = new Error('file too large'); err.code = 'TOO_LARGE'; throw err;
  }
  await fs.mkdir(dir, { recursive: true });
  const tmp = path.join(dir, '.' + name + '.tmp-' + process.pid + '-' + Date.now());
  await fs.writeFile(tmp, body, 'utf8');
  await fs.rename(tmp, abs);
  return true;
}

async function deleteKnowledge(space: string | undefined, slug: string, name: string): Promise<boolean> {
  const { abs } = sandboxKnowledge(space, slug, name);
  try { await fs.unlink(abs); } catch (e: any) { if (e.code !== 'ENOENT') throw e; }
  return true;
}

async function sendKnowledge(space?: string): Promise<void> {
  if (!panel) return;
  const knowledge = await listKnowledge(space);
  panel.webview.postMessage({ type: 'knowledge', knowledge });
}

async function readText(p: string): Promise<string | null> {
  try { return await fs.readFile(p, 'utf8'); } catch { return null; }
}

async function readJson(p: string): Promise<any | null> {
  const text = await readText(p);
  if (text === null) return null;
  try { return JSON.parse(text); } catch { return null; }
}

// Mesma estrutura de dados que o loadDashboardData original do dashboard.html
async function loadDashboard(): Promise<any> {
  const root = aidlcRoot();
  // no project chosen: the "not an AI-DLC project" screen, whose button opens the project picker
  if (!root) return { intents: [], errorKey: 'notAidlc' };
  const data: any = { intents: [], activeSpace: 'default', cloneId: '', projectMemory: null };

  const activeSpace = await readText(path.join(root, 'active-space'));
  if (activeSpace) data.activeSpace = activeSpace.trim();
  const cloneId = await readText(path.join(root, '.aidlc-clone-id'));
  if (cloneId) data.cloneId = cloneId.trim();

  const spaceDir = path.join(root, 'spaces', data.activeSpace);
  const intentsJson = await readJson(path.join(spaceDir, 'intents', 'intents.json'));
  if (!intentsJson) { data.errorKey = 'notAidlc'; return data; }

  for (const intent of intentsJson) {
    const intentDir = path.join(spaceDir, 'intents', intent.dirName);
    const intentData: any = { ...intent, state: null, graph: null, recovery: null, audit: [] };
    intentData.state = await readText(path.join(intentDir, 'aidlc-state.md'));
    intentData.graph = await readJson(path.join(intentDir, 'runtime-graph.json'));
    intentData.recovery = await readText(path.join(intentDir, '.aidlc-recovery.md'));
    // Units & Bolts — mesmos caminhos de UNITS_ARTIFACTS em src/js/03-data-layer.js
    intentData.unitsDag = await readText(path.join(intentDir, 'inception', 'units-generation', 'unit-of-work-dependency.md'));
    intentData.unitsDoc = await readText(path.join(intentDir, 'inception', 'units-generation', 'unit-of-work.md'));
    intentData.boltPlan = await readText(path.join(intentDir, 'inception', 'delivery-planning', 'bolt-plan.md'));
    try {
      const auditDir = path.join(intentDir, 'audit');
      for (const f of await fs.readdir(auditDir)) {
        if (f.endsWith('.md')) {
          const content = await readText(path.join(auditDir, f));
          if (content) intentData.audit.push({ name: f, content });
        }
      }
    } catch { /* sem audit */ }
    data.intents.push(intentData);
  }

  data.projectMemory = await readText(path.join(spaceDir, 'memory', 'project.md'));

  // Grid de scopes e grafo de stages compilados pela versão instalada do AI-DLC
  // (mesmos candidatos de src/js/03-data-layer.js e web/server.js), relativos à raiz do projeto.
  const projectRoot = path.dirname(root);
  const dataDirs = ['', '.claude/tools/data/', '.kiro/tools/data/', '.aidlc/tools/data/',
    '.codex/tools/data/', '.cursor/tools/data/', '.github/aidlc/tools/data/'];
  for (const d of dataDirs) {
    const grid = await readJson(path.join(projectRoot, d, 'scope-grid.json'));
    if (grid && typeof grid === 'object') { data.scopeGrid = grid; data.scopeGridSource = d + 'scope-grid.json'; break; }
  }
  for (const d of dataDirs) {
    const graph = await readJson(path.join(projectRoot, d, 'stage-graph.json'));
    if (graph && typeof graph === 'object') { data.stageGraph = graph; data.stageGraphSource = d + 'stage-graph.json'; break; }
  }
  return data;
}

// Tokens: mesma estrutura do loadTokenData original (agg claude + kiroSessions)
async function loadTokens(): Promise<any> {
  const agg: any = {
    input: 0, output: 0, cacheRead: 0, cacheWrite: 0, messages: 0,
    sessions: [], byModel: {}, kiroSessions: [], events: [], kiroEvents: [], kiroCredits: 0,
  };
  await loadClaudeTokens(agg);
  await loadKiroSessions(agg);
  agg.sessions.sort((a: any, b: any) => (b.lastTs || '').localeCompare(a.lastTs || ''));
  // lastModifiedAt do Kiro é texto ISO: subtrair dava NaN e a lista saía fora de ordem
  agg.kiroSessions.sort((a: any, b: any) => (Date.parse(b.lastModifiedAt) || 0) - (Date.parse(a.lastModifiedAt) || 0));
  return agg;
}

// Pastas de intent citadas num transcript ("…/intents/261209-x/…"; no Windows o JSON traz
// "intents\\261209-x"). A aba Tokens mostra só as sessões que citam o intent aberto.
// Mantenha em sincronia com tkIntentRefs em src/js/09-tokens-data.js e web/server.js.
function intentRefs(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/intents[\\/]+([A-Za-z0-9][\w.-]*)/g)) out.add(m[1].replace(/\.+$/, ''));
  return [...out];
}

// Compara caminhos do jeito do sistema: no Windows o session.json do Kiro grava "C:\\x" e o
// VS Code devolve "c:\\x"; sem normalizar, nenhuma sessão casava e a aba mostrava tudo.
function normPath(p: string): string {
  let n = String(p).replace(/[\\/]+/g, '/').replace(/\/+$/, '');
  if (process.platform === 'win32' || /^[a-z]:\//i.test(n)) n = n.toLowerCase();
  return n;
}
function samePathOrInside(child: string, parent: string): boolean {
  return child === parent || child.startsWith(parent + '/');
}

// ~/.claude/projects/<caminho-achatado-do-workspace>/*.jsonl
async function loadClaudeTokens(agg: any) {
  const roots = tokenPaths();
  if (!roots.length) return;
  const projectsDir = path.join(os.homedir(), '.claude', 'projects');
  const candidates = roots.flatMap(p => [p.replace(/\//g, '-'), p.replace(/[^a-zA-Z0-9-]/g, '-')]);
  let dir: string | null = null;
  for (const c of candidates) {
    try { await fs.access(path.join(projectsDir, c)); dir = path.join(projectsDir, c); break; } catch { }
  }
  if (!dir) return;
  let files: string[] = [];
  try { files = (await fs.readdir(dir)).filter(f => f.endsWith('.jsonl')); } catch { return; }
  for (const f of files) {
    const text = await readText(path.join(dir, f));
    if (!text) continue;
    parseClaudeJsonl(text, f.replace('.jsonl', ''), agg);
  }
}

// Contadores de tokens e créditos vêm do JSON dos transcripts, que não é confiável: um texto como
// "input_tokens": "<img …>" viraria string na soma. Todo contador fica como número finito.
function count(v: unknown): number { const n = Number(v); return Number.isFinite(n) ? n : 0; }

function parseClaudeJsonl(text: string, name: string, agg: any) {
  const sess: any = { name, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, messages: 0, firstTs: null, lastTs: null, events: [], refs: intentRefs(text) };
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let d: any;
    try { d = JSON.parse(line); } catch { continue; }
    const usage = d.message?.usage;
    if (!usage) continue;
    const model = d.message?.model || 'unknown';
    sess.messages++; agg.messages++;
    sess.input += count(usage.input_tokens); agg.input += count(usage.input_tokens);
    sess.output += count(usage.output_tokens); agg.output += count(usage.output_tokens);
    sess.cacheRead += count(usage.cache_read_input_tokens); agg.cacheRead += count(usage.cache_read_input_tokens);
    sess.cacheWrite += count(usage.cache_creation_input_tokens); agg.cacheWrite += count(usage.cache_creation_input_tokens);
    if (!agg.byModel[model]) agg.byModel[model] = { input: 0, output: 0, messages: 0 };
    agg.byModel[model].input += count(usage.input_tokens);
    agg.byModel[model].output += count(usage.output_tokens);
    agg.byModel[model].messages++;
    const ev = {
      ts: d.timestamp || null, model,
      i: count(usage.input_tokens), o: count(usage.output_tokens),
      cr: count(usage.cache_read_input_tokens), cw: count(usage.cache_creation_input_tokens),
    };
    agg.events.push(ev);
    sess.events.push(ev);
    if (d.timestamp) {
      if (!sess.firstTs || d.timestamp < sess.firstTs) sess.firstTs = d.timestamp;
      if (!sess.lastTs || d.timestamp > sess.lastTs) sess.lastTs = d.timestamp;
    }
  }
  if (sess.messages > 0) agg.sessions.push(sess);
}

// ~/.kiro/sessions/<hash>/sess_*/{session.json,messages.jsonl}
// Lê só as sessões cujo workspacePaths é o projeto (ou uma pasta acima/abaixo dele); se
// nenhuma casar, lê todas. Cada sessão leva os próprios turnos e as pastas de intent que
// cita: a aba Tokens recorta pelo intent aberto (tkView em src/js/09-tokens-data.js).
async function loadKiroSessions(agg: any) {
  const sessionsDir = path.join(os.homedir(), '.kiro', 'sessions');
  const roots = tokenPaths().map(normPath);
  const metas: { dir: string; sd: string; sj: any; match: boolean }[] = [];
  let hashes: string[] = [];
  try { hashes = await fs.readdir(sessionsDir); } catch { return; }
  for (const h of hashes) {
    const hashDir = path.join(sessionsDir, h);
    let sessDirs: string[] = [];
    try { sessDirs = (await fs.readdir(hashDir)).filter(d => d.startsWith('sess_')); } catch { continue; }
    for (const sd of sessDirs) {
      const dir = path.join(hashDir, sd);
      const sj = await readJson(path.join(dir, 'session.json'));
      const paths: string[] = Array.isArray(sj?.workspacePaths) ? sj.workspacePaths : [];
      const match = roots.length > 0 && paths.some(p => {
        const np = normPath(String(p));
        return roots.some(r => samePathOrInside(np, r) || samePathOrInside(r, np));
      });
      metas.push({ dir, sd, sj, match });
    }
  }
  // o messages.jsonl é o arquivo grande: lê só o das sessões do projeto quando houver
  const selected = metas.some(m => m.match) ? metas.filter(m => m.match) : metas;
  for (const { dir, sd, sj } of selected) {
    const text = await readText(path.join(dir, 'messages.jsonl'));
    if (!text) continue;
    const kiroSess: any = {
      title: sj?.title || sd, modelId: sj?.modelId || '',
      lastModifiedAt: sj?.lastModifiedAt || null, lines: 0, contextPct: 0,
      credits: 0, turns: 0, events: [] as any[], refs: intentRefs(text),
    };
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      kiroSess.lines++;
      const m = line.match(/"usagePercentage":\s*([\d.]+)/);
      if (m) kiroSess.contextPct = Math.max(kiroSess.contextPct, parseFloat(m[1]));
      if (line.includes('"promptTurnSummaries"')) {
        try {
          const d = JSON.parse(line);
          const arr = d.payload?.promptTurnSummaries || [];
          const credits = arr.reduce((a: number, x: any) => a + count(x.usage), 0);
          if (credits > 0) {
            kiroSess.credits += credits;
            kiroSess.turns++;
            kiroSess.events.push({ ts: d.timestamp || null, credits });
          }
        } catch { }
      }
    }
    agg.kiroCredits += kiroSess.credits;
    for (const e of kiroSess.events) agg.kiroEvents.push(e);
    agg.kiroSessions.push(kiroSess);
  }
}

function buildHtml(webview: vscode.Webview, extensionUri: vscode.Uri): string {
  const css = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', 'dashboard.css'));
  const core = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', 'core.js'));
  const bridge = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', 'bridge.js'));
  const mermaid = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', 'mermaid.min.js'));
  // Só os três arquivos de media/ rodam: o markup não tem handlers inline (ações via data-act),
  // então script-src não precisa de 'unsafe-inline'. img-src data: para imagens embutidas.
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy"
  content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src ${webview.cspSource}; img-src ${webview.cspSource} data: blob:; font-src ${webview.cspSource}; object-src 'none'; base-uri 'none'; form-action 'none';">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>AIDLC Dashboard</title>
<link rel="stylesheet" href="${css}">
</head>
<body>
<div id="app"></div>
<div id="modal-root"></div>
<script src="${mermaid}"></script>
<script src="${core}"></script>
<script src="${bridge}"></script>
</body>
</html>`;
}

// For tests (tests/extension-project.test.js runs these against a stubbed vscode module).
export const _internals = { findProjects, projectFromFolder, resolveProject, parentOf };

export function deactivate() {
  panel = undefined;
}
