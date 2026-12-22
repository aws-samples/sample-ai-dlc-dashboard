// PART 3: File reading and parsing utilities
let dashboardData = null;

async function readFileFromHandle(fileHandle) {
  const file = await fileHandle.getFile();
  return await file.text();
}

// Parse tolerante: o engine reescreve os JSONs durante o workflow e uma leitura
// pode pegar o arquivo no meio da escrita — nunca deixe isso derrubar o refresh.
function safeJsonParse(text) {
  try { return JSON.parse(text); } catch { return null; }
}

async function findFile(dirHandle, path) {
  const parts = path.split('/').filter(Boolean);
  let current = dirHandle;
  for (let i = 0; i < parts.length - 1; i++) {
    try { current = await current.getDirectoryHandle(parts[i]); }
    catch { return null; }
  }
  try { return await current.getFileHandle(parts[parts.length - 1]); }
  catch { return null; }
}

async function findDir(dirHandle, path) {
  const parts = path.split('/').filter(Boolean);
  let current = dirHandle;
  for (const part of parts) {
    try { current = await current.getDirectoryHandle(part); }
    catch { return null; }
  }
  return current;
}

async function listFiles(dirHandle) {
  const files = [];
  for await (const entry of dirHandle.values()) {
    files.push({ name: entry.name, kind: entry.kind, handle: entry });
  }
  return files;
}

// --- File browser (aba Arquivos) ---
// Extensões legíveis e ruído a esconder na árvore.
const FILE_BROWSER_EXTS = ['.md', '.json', '.txt', '.yaml', '.yml'];
const FILE_BROWSER_SKIP_DIRS = new Set(['.aidlc-hooks-health', '.aidlc-stop-hook', '.aidlc-sessions', 'node_modules', '.git', 'templates']);
function fbInteresting(name) {
  if (name.startsWith('.') && !name.endsWith('.md')) return false; // .DS_Store, .last, dotfiles
  return FILE_BROWSER_EXTS.some(e => name.toLowerCase().endsWith(e));
}

// Lista recursivamente uma pasta (FS Access API) em nós {name,path,kind,children}.
// path é relativo ao rootHandle. Profundidade limitada; pastas de ruído ignoradas.
async function listTree(dirHandle, basePath, depth) {
  if (depth > 6) return [];
  const out = [];
  for await (const entry of dirHandle.values()) {
    const rel = basePath ? basePath + '/' + entry.name : entry.name;
    if (entry.kind === 'directory') {
      if (FILE_BROWSER_SKIP_DIRS.has(entry.name) || (entry.name.startsWith('.') && entry.name !== '.')) continue;
      const children = await listTree(entry, rel, depth + 1);
      if (children.length) out.push({ name: entry.name, path: rel, kind: 'dir', children });
    } else if (entry.kind === 'file' && fbInteresting(entry.name)) {
      out.push({ name: entry.name, path: rel, kind: 'file' });
    }
  }
  // pastas antes de arquivos, cada grupo alfabético
  out.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'dir' ? -1 : 1));
  return out;
}

// Constrói a árvore de arquivos do intent atual (+ memory/codekb do space).
// Chamada sob demanda ao abrir a aba (não no refresh de 5s).
async function buildFileTree(rootHandle, activeSpace, intentDirName) {
  const roots = [];
  const intentDir = await findDir(rootHandle, `spaces/${activeSpace}/intents/${intentDirName}`);
  if (intentDir) roots.push({ name: intentDirName, path: `spaces/${activeSpace}/intents/${intentDirName}`, kind: 'dir', children: await listTree(intentDir, `spaces/${activeSpace}/intents/${intentDirName}`, 0) });
  const memDir = await findDir(rootHandle, `spaces/${activeSpace}/memory`);
  if (memDir) roots.push({ name: 'memory', path: `spaces/${activeSpace}/memory`, kind: 'dir', children: await listTree(memDir, `spaces/${activeSpace}/memory`, 0) });
  const kbDir = await findDir(rootHandle, `spaces/${activeSpace}/codekb`);
  if (kbDir) roots.push({ name: 'codekb', path: `spaces/${activeSpace}/codekb`, kind: 'dir', children: await listTree(kbDir, `spaces/${activeSpace}/codekb`, 0) });
  return roots;
}

// Lê um arquivo pelo caminho relativo ao root (só-leitura, on-demand).
async function readAidlcFile(rootHandle, relPath) {
  const f = await findFile(rootHandle, relPath);
  if (!f) return null;
  return await readFileFromHandle(f);
}

// Artefatos de units/bolts, relativos ao diretório do intent (<record>).
// Mantenha em sincronia com aidlc-dashboard-extension/src/extension.ts.
const UNITS_ARTIFACTS = [
  ['unitsDag', 'inception/units-generation/unit-of-work-dependency.md'],
  ['unitsDoc', 'inception/units-generation/unit-of-work.md'],
  ['boltPlan', 'inception/delivery-planning/bolt-plan.md'],
];

async function loadDashboardData(rootHandle) {
  const data = { intents: [], activeSpace: 'default', cloneId: '' };

  // Read active-space
  const asFile = await findFile(rootHandle, 'active-space');
  if (asFile) data.activeSpace = (await readFileFromHandle(asFile)).trim();

  // Read clone-id
  const cidFile = await findFile(rootHandle, '.aidlc-clone-id');
  if (cidFile) data.cloneId = (await readFileFromHandle(cidFile)).trim();

  // Read intents.json
  const intentsFile = await findFile(rootHandle, `spaces/${data.activeSpace}/intents/intents.json`);
  if (!intentsFile) { data.errorKey = 'notAidlc'; return data; }
  const intentsJson = safeJsonParse(await readFileFromHandle(intentsFile));
  if (!intentsJson) {
    // intents.json ilegível neste instante: preserva os dados do refresh anterior
    if (dashboardData && dashboardData.intents && dashboardData.intents.length) return dashboardData;
    data.errorKey = 'notAidlc';
    return data;
  }

  // For each intent, load state and runtime-graph
  // Cada intent é isolado: um arquivo quebrado não derruba os demais nem o refresh
  for (const intent of intentsJson) {
    try {
      const intentDir = await findDir(rootHandle, `spaces/${data.activeSpace}/intents/${intent.dirName}`);
      if (!intentDir) continue;

      const stateFile = await findFile(intentDir, 'aidlc-state.md');
      const graphFile = await findFile(intentDir, 'runtime-graph.json');
      const recoveryFile = await findFile(intentDir, '.aidlc-recovery.md');

      const intentData = { ...intent, state: null, graph: null, recovery: null, audit: [] };

      if (stateFile) intentData.state = await readFileFromHandle(stateFile);
      if (graphFile) intentData.graph = safeJsonParse(await readFileFromHandle(graphFile));
      if (recoveryFile) intentData.recovery = await readFileFromHandle(recoveryFile);

      // Units & Bolts (opcionais — só existem a partir das stages 2.7 / 2.9)
      for (const [key, rel] of UNITS_ARTIFACTS) {
        const f = await findFile(intentDir, rel);
        intentData[key] = f ? await readFileFromHandle(f) : null;
      }

      // Graph ilegível neste ciclo? Reaproveita o do refresh anterior (melhor que zerar)
      if (!intentData.graph && dashboardData) {
        const prev = (dashboardData.intents || []).find(i => i.dirName === intent.dirName);
        if (prev && prev.graph) intentData.graph = prev.graph;
      }

      // Load audit files
      const auditDir = await findDir(intentDir, 'audit');
      if (auditDir) {
        const auditFiles = await listFiles(auditDir);
        for (const af of auditFiles) {
          if (af.kind === 'file' && af.name.endsWith('.md')) {
            try {
              intentData.audit.push({ name: af.name, content: await readFileFromHandle(af.handle) });
            } catch { /* arquivo de audit em escrita — ignora neste ciclo */ }
          }
        }
      }
      data.intents.push(intentData);
    } catch (e) {
      console.warn('intent ilegível neste ciclo:', intent.dirName, e);
    }
  }

  // Load memory (project rules)
  const projectFile = await findFile(rootHandle, `spaces/${data.activeSpace}/memory/project.md`);
  if (projectFile) data.projectMemory = await readFileFromHandle(projectFile);

  // Grid de scopes compilado (opcional): a v2 escreve scopes compostos/custom em
  // scope-grid.json. Se existir no projeto, a aba Workflow o mescla sobre o grid
  // hardcoded — assim scopes compostos aparecem sem re-sincronizar o código.
  // Tenta caminhos comuns por harness (o dashboard aponta pra pasta do projeto).
  const gridCandidates = [
    'scope-grid.json',
    '.claude/tools/data/scope-grid.json',
    '.kiro/tools/data/scope-grid.json',
    '.aidlc/tools/data/scope-grid.json',
    '.codex/tools/data/scope-grid.json',
    '.cursor/tools/data/scope-grid.json',
    '.github/aidlc/tools/data/scope-grid.json',
  ];
  for (const cand of gridCandidates) {
    const f = await findFile(rootHandle, cand);
    if (f) {
      const parsed = safeJsonParse(await readFileFromHandle(f));
      if (parsed && typeof parsed === 'object') { data.scopeGrid = parsed; data.scopeGridSource = cand; break; }
    }
  }
  // Grafo de stages compilado (stage-graph.json, ao lado do scope-grid.json): traz nome,
  // agente líder e de apoio, ALWAYS/CONDITIONAL, condição e dependências de cada stage da
  // versão instalada. A aba Workflow usa isso no lugar dos valores embutidos.
  for (const cand of gridCandidates.map(c => c.replace('scope-grid.json', 'stage-graph.json'))) {
    const f = await findFile(rootHandle, cand);
    if (f) {
      const parsed = safeJsonParse(await readFileFromHandle(f));
      if (parsed && typeof parsed === 'object') { data.stageGraph = parsed; data.stageGraphSource = cand; break; }
    }
  }
  if (!data.stageGraph && dashboardData && dashboardData.stageGraph) {
    data.stageGraph = dashboardData.stageGraph;
    data.stageGraphSource = dashboardData.stageGraphSource;
  }
  // Preserva o grid do ciclo anterior se este ciclo não achou (arquivo em escrita)
  if (!data.scopeGrid && dashboardData && dashboardData.scopeGrid) {
    data.scopeGrid = dashboardData.scopeGrid;
    data.scopeGridSource = dashboardData.scopeGridSource;
  }

  return data;
}
