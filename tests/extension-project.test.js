#!/usr/bin/env node
// Project discovery of the IDE extension (aidlc/ = v2, aidlc-docs/ = v1) against a
// stubbed `vscode` module: multi-root workspaces, projects in subfolders, the picker.
// Needs the compiled extension: (cd aidlc-dashboard-extension && npx tsc -p ./)
// Usage: node tests/extension-project.test.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'aidlc-dashboard-extension', 'out', 'extension.js');
if (!fs.existsSync(OUT)) { console.log('SKIP: compile the extension first (npx tsc -p ./)'); process.exit(0); }

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name); }
}

// --- fixture: a multi-root workspace ---
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aidlc-ext-'));
const mk = (p, text = '') => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };
const wsA = path.join(tmp, 'monorepo');      // projects only in subfolders
const wsB = path.join(tmp, 'legacy');        // v1 at the root
const wsC = path.join(tmp, 'empty');         // nothing
mk(path.join(wsA, 'services', 'api', 'aidlc', 'active-space'), 'default');
mk(path.join(wsA, 'services', 'api', 'aidlc', 'spaces', 'default', 'intents', 'intents.json'), '[]');
mk(path.join(wsA, 'apps', 'web', 'aidlc-docs', 'aidlc-state.md'), '# state');
mk(path.join(wsA, 'node_modules', 'pkg', 'aidlc-docs', 'x.md'), 'ignored');
mk(path.join(wsB, 'aidlc-docs', 'inception', 'requirements.md'), '# req');
fs.mkdirSync(wsC, { recursive: true });
const outside = path.join(tmp, 'outside');
mk(path.join(outside, 'aidlc', 'active-space'), 'default');

// --- stubbed vscode ---
const globRe = (glob) => new RegExp('^' + glob.split('/').map((seg, i, all) => {
  if (seg === '**') return i === all.length - 1 ? '.*/' : '(?:.*/)?';
  return seg.replace(/[.+^$()|[\]\\]/g, '\\$&').replace(/\{([^}]*)\}/g, (_, a) => '(?:' + a.split(',').join('|') + ')')
    .replace(/\*/g, '[^/]*') + '/';
}).join('').replace(/\(\?:\.\*\/\)\?\//g, '(?:.*/)?').replace(/\/$/, '') + '$');
const state = { folders: [wsA, wsB, wsC], workspaceState: {}, quickPick: null, quickPickSeen: null, openDialog: null };
const uri = (p) => ({ fsPath: p, toString: () => 'file://' + p });
const vscode = {
  Uri: { file: uri, joinPath: (u, ...s) => uri(path.join(u.fsPath, ...s)) },
  RelativePattern: class { constructor(b, p) { this.base = b; this.pattern = p; } },
  workspace: {
    get workspaceFolders() { return state.folders.map((f, i) => ({ uri: uri(f), name: path.basename(f), index: i })); },
    getConfiguration: () => ({ get: (_k, d) => d }),
    getWorkspaceFolder: (u) => vscode.workspace.workspaceFolders.find(w => u.fsPath === w.uri.fsPath || u.fsPath.startsWith(w.uri.fsPath + path.sep)),
    asRelativePath: (p) => {
      const w = vscode.workspace.workspaceFolders.find(w => p === w.uri.fsPath || p.startsWith(w.uri.fsPath + path.sep));
      return w ? (w.name + (p === w.uri.fsPath ? '' : '/' + path.relative(w.uri.fsPath, p))) : p;
    },
    findFiles: async (glob, exclude, max) => {
      const inc = globRe(glob), exc = exclude ? globRe(exclude) : null, out = [];
      const walk = (abs, rel) => {
        for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
          const r = rel ? rel + '/' + e.name : e.name;
          if (e.isDirectory()) walk(path.join(abs, e.name), r);
          else if (inc.test(r) && !(exc && exc.test(r)) && out.length < max) out.push(uri(path.join(abs, e.name)));
        }
      };
      for (const f of state.folders) walk(f, '');
      return out;
    },
  },
  window: {
    showQuickPick: async (items) => { state.quickPickSeen = items; return state.quickPick ? state.quickPick(items) : undefined; },
    showOpenDialog: async () => (state.openDialog ? [uri(state.openDialog)] : undefined),
    showWarningMessage: async () => undefined,
  },
  commands: { registerCommand: () => ({ dispose() {} }), executeCommand: async () => undefined },
};
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) { return req === 'vscode' ? 'vscode' : origResolve.call(this, req, ...rest); };
require.cache.vscode = { id: 'vscode', filename: 'vscode', loaded: true, exports: vscode };

const { _internals } = require(OUT);
const { findProjects, projectFromFolder, resolveProject, parentOf } = _internals;
const ctx = { workspaceState: { get: (k) => state.workspaceState[k], update: async (k, v) => { state.workspaceState[k] = v; } } };
const key = (p) => p && `${p.flavor}:${p.dir}`;

(async () => {
  console.log('\nextensão: escolha do projeto');
  const all = await findProjects();
  const keys = all.map(key);
  check('acha v2 numa subpasta de outra pasta do workspace', keys.includes(`v2:${path.join(wsA, 'services', 'api')}`));
  check('acha v1 numa subpasta', keys.includes(`v1:${path.join(wsA, 'apps', 'web')}`));
  check('acha v1 na raiz da segunda pasta (multi-root)', keys.includes(`v1:${wsB}`));
  check('ignora node_modules', !keys.some(k => k.includes('node_modules')));
  check('sem duplicados', new Set(keys).size === keys.length && all.length === 3);
  check('parentOf usa o último segmento', parentOf(path.join(tmp, 'a', 'aidlc', 'b', 'aidlc', 'x'), 'aidlc') === path.join(tmp, 'a', 'aidlc', 'b'));

  check('pasta escolhida: a raiz do projeto', key(await projectFromFolder(outside, undefined)) === `v2:${outside}`);
  check('pasta escolhida: a própria aidlc/', key(await projectFromFolder(path.join(outside, 'aidlc'), undefined)) === `v2:${outside}`);
  check('pasta escolhida: a própria aidlc-docs/', key(await projectFromFolder(path.join(wsB, 'aidlc-docs'), undefined)) === `v1:${wsB}`);
  check('pasta sem AI-DLC é recusada', (await projectFromFolder(wsC, undefined)) === undefined);
  check('v1 forçado não aceita aidlc/', (await projectFromFolder(outside, 'v1')) === undefined);

  // several candidates: the user is asked, and picking one returns it
  state.quickPick = (items) => items.find(i => i.project && i.project.flavor === 'v2');
  const picked = await resolveProject(ctx, undefined, false);
  check('vários projetos: pergunta e lista todos + "Select a folder…"', state.quickPickSeen.length === 4 && /Select a folder/.test(state.quickPickSeen[3].label));
  check('vários projetos: devolve o escolhido', key(picked) === `v2:${path.join(wsA, 'services', 'api')}`);

  // a remembered choice is reused without asking
  state.workspaceState['aidlcDashboard.project'] = picked; state.quickPickSeen = null;
  check('escolha lembrada é reaproveitada', key(await resolveProject(ctx, undefined, false)) === key(picked) && state.quickPickSeen === null);
  // …unless it no longer matches the forced flavor
  state.quickPick = (items) => items[0];
  const v1 = await resolveProject(ctx, 'v1', false);
  check('v1 forçado só lista projetos v1', state.quickPickSeen.filter(i => i.project).every(i => i.project.flavor === 'v1') && v1.flavor === 'v1');

  // "Select a folder…" opens the folder dialog
  state.quickPick = (items) => items[items.length - 1]; state.openDialog = outside;
  check('"Select a folder…" usa a pasta escolhida fora do workspace', key(await resolveProject(ctx, undefined, true)) === `v2:${outside}`);

  // a single candidate opens directly
  state.folders = [wsB]; state.workspaceState = {}; state.quickPickSeen = null;
  check('um único projeto abre direto', key(await resolveProject(ctx, undefined, false)) === `v1:${wsB}` && state.quickPickSeen === null);

  // nothing in the workspace: still asks, with the browse option
  state.folders = [wsC]; state.quickPick = () => undefined;
  check('nenhum projeto: oferece só "Select a folder…"', (await resolveProject(ctx, undefined, false)) === undefined && state.quickPickSeen.length === 1);

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
