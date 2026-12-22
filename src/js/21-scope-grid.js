// PART 21: Workflow-shape graph — mostra o formato do workflow do scope
// que está rodando (não fixo). Fonte: matriz stage-by-scope do AI-DLC
// (docs/guide/05-scopes-and-depth.md), conferida célula a célula com a 2.11.0. 5 colunas × 33 stages.
// No scope em execução, EXECUTE/SKIP vem do aidlc-state.md deste trabalho.
//
// O grafo default reflete o scope do intent selecionado (state.scope) e marca
// como concluídas as stages com checkbox [x] no aidlc-state.md. Chips permitem
// explorar "e se fosse outro scope" sem alterar o estado real.

// Colunas canônicas — reutiliza PHASES (fonte única) para os slugs, e um mapa
// de rótulos curtos legíveis para os cards do grafo.
const WF_STAGE_LABEL = {
  'workspace-scaffold':'Workspace Scaffold', 'workspace-detection':'Workspace Detection', 'state-init':'State Init',
  'intent-capture':'Intent Capture', 'market-research':'Market Research', 'feasibility':'Feasibility',
  'scope-definition':'Scope Definition', 'team-formation':'Team Formation', 'rough-mockups':'Rough Mockups',
  'approval-handoff':'Approval & Handoff',
  'reverse-engineering':'Reverse Engineering', 'practices-discovery':'Practices Discovery',
  'requirements-analysis':'Requirements Analysis', 'user-stories':'User Stories', 'refined-mockups':'Refined Mockups',
  'domain-design':'Domain Design', 'units-generation':'Units Generation', 'contract-design':'Contract Design',
  'delivery-planning':'Delivery Planning',
  'functional-design':'Functional Design', 'nfr-requirements':'NFR Requirements', 'nfr-design':'NFR Design',
  'infrastructure-design':'Infrastructure Design', 'code-generation':'Code Generation',
  'build-and-test':'Build and Test', 'ci-pipeline':'CI Pipeline',
  'deployment-pipeline':'Deployment Pipeline', 'environment-provisioning':'Env Provisioning',
  'deployment-execution':'Deployment Exec', 'observability-setup':'Observability Setup',
  'incident-response':'Incident Response', 'performance-validation':'Performance Validation',
  'feedback-optimization':'Feedback & Optim'
};
const WF_COL_TITLE = { initialization:'0 · Init', ideation:'1 · Ideation', inception:'2 · Inception', construction:'3 · Construction', operation:'4 · Operation' };

function wfCols() {
  return PHASES.map(p => ({ key: p.id, title: WF_COL_TITLE[p.id] || p.id, stages: p.stages }));
}

// Descrição one-line de cada scope (o que ele roda). N EXECUTE derivado do grid.
const SCOPE_META = {
  enterprise:      { desc:{ pt:"Rigor máximo: toda stage, todo gate, trilha de auditoria completa", en:"Maximum rigor: every stage, every gate, full audit trail", es:"Máximo rigor: todas las etapas, todos los gates, auditoría completa" } },
  feature:         { desc:{ pt:"O padrão full-lifecycle: todas as 33 stages", en:"The full-lifecycle default: all 33 stages", es:"El estándar de ciclo completo: las 33 etapas" }, tag:'(everything)' },
  mvp:             { desc:{ pt:"Entrega o core greenfield: pula a fase de operação", en:"Ships the greenfield core: skips the Operation phase", es:"Entrega el núcleo greenfield: omite la fase de operación" } },
  poc:             { desc:{ pt:"Prova uma ideia rápido: intent, depois direto pra código e teste", en:"Proves an idea fast: intent, then straight to code and test", es:"Prueba una idea rápido: intent y luego directo a código y pruebas" } },
  bugfix:          { desc:{ pt:"Corrige e faz deploy de um defeito específico", en:"Fixes and deploys a specific defect", es:"Corrige y despliega un defecto específico" } },
  refactor:        { desc:{ pt:"Reestrutura código existente sem mudar comportamento", en:"Restructures existing code without changing behavior", es:"Reestructura código existente sin cambiar el comportamiento" } },
  infra:           { desc:{ pt:"Mudança de infra: arquitetura, IaC, provisioning e observability", en:"Infrastructure change: architecture, IaC, provisioning and observability", es:"Cambio de infraestructura: arquitectura, IaC, provisioning y observability" } },
  'security-patch':{ desc:{ pt:"Resposta a CVE: caminho rápido pelas stages de segurança", en:"CVE response: fast path through the security stages", es:"Respuesta a CVE: camino rápido por las etapas de seguridad" } },
  classic:         { desc:{ pt:"Estilo v1: Inception + Construction (sem Ideation, CI Pipeline e Operation)", en:"v1 style: Inception + Construction (no Ideation, CI Pipeline or Operation)", es:"Estilo v1: Inception + Construction (sin Ideation, CI Pipeline ni Operation)" } },
  workshop:        { desc:{ pt:"Sessão facilitada/treinamento com o lifecycle completo pós-Ideation", en:"Facilitated session or training with the full post-Ideation lifecycle", es:"Sesión facilitada o capacitación con el ciclo completo posterior a Ideation" } },
  express:         { desc:{ pt:"O caminho mais leve: requisitos → código → deploy condicional, sem design", en:"The lightest path: requirements → code → conditional deploy, no design", es:"El camino más liviano: requisitos → código → deploy condicional, sin diseño" } }
};

// Descrição do scope no idioma ativo (scopes compostos guardam uma string já traduzida).
function scopeDesc(scope) {
  const d = (SCOPE_META[scope] || {}).desc;
  if (!d) return '';
  return typeof d === 'string' ? d : (d[lang] || d.en || '');
}

// Matriz stage-by-scope oficial (✓ = EXECUTE). Ausente = SKIP.
// Base: docs/guide/05-scopes-and-depth.md (AI-DLC 2.0 GA, 33 stages).
const SCOPE_EXEC = {
  enterprise: 'ALL',
  feature: 'ALL',
  mvp: ['workspace-scaffold','workspace-detection','state-init','intent-capture','feasibility','scope-definition','rough-mockups','reverse-engineering','practices-discovery','requirements-analysis','user-stories','refined-mockups','domain-design','units-generation','contract-design','delivery-planning','functional-design','nfr-requirements','nfr-design','infrastructure-design','code-generation','build-and-test','ci-pipeline'],
  poc: ['workspace-scaffold','workspace-detection','state-init','intent-capture','reverse-engineering','requirements-analysis','code-generation','build-and-test'],
  bugfix: ['workspace-scaffold','workspace-detection','state-init','reverse-engineering','requirements-analysis','code-generation','build-and-test','deployment-pipeline','deployment-execution'],
  refactor: ['workspace-scaffold','workspace-detection','state-init','reverse-engineering','requirements-analysis','functional-design','code-generation','build-and-test','deployment-pipeline','deployment-execution'],
  infra: ['workspace-scaffold','workspace-detection','state-init','practices-discovery','requirements-analysis','nfr-requirements','nfr-design','infrastructure-design','code-generation','build-and-test','ci-pipeline','deployment-pipeline','environment-provisioning','deployment-execution','observability-setup'],
  'security-patch': ['workspace-scaffold','workspace-detection','state-init','reverse-engineering','requirements-analysis','nfr-requirements','code-generation','build-and-test','deployment-pipeline','deployment-execution'],
  classic: ['workspace-scaffold','workspace-detection','state-init','reverse-engineering','practices-discovery','requirements-analysis','user-stories','refined-mockups','domain-design','units-generation','contract-design','delivery-planning','functional-design','nfr-requirements','nfr-design','infrastructure-design','code-generation','build-and-test'],
  workshop: ['workspace-scaffold','workspace-detection','state-init','reverse-engineering','practices-discovery','requirements-analysis','user-stories','refined-mockups','domain-design','units-generation','contract-design','delivery-planning','functional-design','nfr-requirements','nfr-design','infrastructure-design','code-generation','build-and-test','ci-pipeline','deployment-pipeline','environment-provisioning','deployment-execution','observability-setup','incident-response','performance-validation','feedback-optimization'],
  express: ['workspace-scaffold','workspace-detection','state-init','reverse-engineering','requirements-analysis','code-generation','build-and-test','deployment-pipeline','deployment-execution','observability-setup']
};

// Constrói o grid base { scope: { slug: 'EXECUTE'|'SKIP' } } a partir de SCOPE_EXEC.
const SCOPE_GRID_BASE = (() => {
  const allSlugs = PHASES.flatMap(p => p.stages);
  const grid = {};
  for (const [scope, spec] of Object.entries(SCOPE_EXEC)) {
    const exec = spec === 'ALL' ? new Set(allSlugs) : new Set(spec);
    grid[scope] = {};
    for (const slug of allSlugs) grid[scope][slug] = exec.has(slug) ? 'EXECUTE' : 'SKIP';
  }
  return grid;
})();

// Grid efetivo: base hardcoded + scopes compostos/custom lidos de scope-grid.json.
// A v2 escreve scopes compostos nesse arquivo; mesclá-lo deixa a aba fiel sem
// re-sincronizar o código a cada release. Normaliza o shape ({scope:{slug:...}}
// ou {scopes:{...}}) e só aceita valores EXECUTE/SKIP para as 33 stages conhecidas.
function buildScopeGrid() {
  const allSlugs = PHASES.flatMap(p => p.stages);
  const grid = {};
  for (const [s, g] of Object.entries(SCOPE_GRID_BASE)) grid[s] = { ...g };
  const ext = (typeof dashboardData !== 'undefined' && dashboardData && dashboardData.scopeGrid) || null;
  if (ext) {
    const table = ext.scopes && typeof ext.scopes === 'object' ? ext.scopes : ext;
    for (const [scope, entry] of Object.entries(table)) {
      if (!entry || typeof entry !== 'object') continue;
      // v2.x compila { scope: { stages: { slug: 'EXECUTE'|'SKIP' } } }; formatos antigos
      // e scopes compostos podem vir planos ({ scope: { slug: ... } }).
      const membership = entry.stages && typeof entry.stages === 'object' ? entry.stages : entry;
      const row = {};
      for (const slug of allSlugs) {
        const v = membership[slug];
        row[slug] = (v === 'EXECUTE' || v === true) ? 'EXECUTE' : 'SKIP';
      }
      grid[scope] = row; // externo tem prioridade (inclui scopes que não existem no base)
    }
  }
  // Scope composto/custom (/aidlc compose) sem entrada no grid: sintetiza a grade a
  // partir do estado do intent atual (state.stages traz action EXECUTE/SKIP por stage).
  // Assim o compose funciona mesmo sem scope-grid.json, e o clique nos chips o mantém.
  try {
    const intent = typeof currentIntent === 'function' ? currentIntent() : null;
    const st = intent && intent.state ? parseState(intent.state) : null;
    const rs = (st?.scope || '').trim().toLowerCase();
    if (rs && !grid[rs] && st?.stages && Object.keys(st.stages).length) {
      const row = {}; let known = 0;
      for (const slug of allSlugs) {
        const act = st.stages[slug]?.action;
        if (act) known++;
        row[slug] = act === 'EXECUTE' ? 'EXECUTE' : 'SKIP';
      }
      if (known >= 3) {
        grid[rs] = row;
        if (!SCOPE_META[rs]) SCOPE_META[rs] = { desc: t('wfComposedDesc') };
      }
    }
  } catch {}
  return grid;
}

// Grafo de stages compilado pela versão instalada (stage-graph.json). Retorna
// { slug: node } ou null. Aceita array ou objeto indexado ("0","1",...).
function stageGraphMap() {
  const g = (typeof dashboardData !== 'undefined' && dashboardData && dashboardData.stageGraph) || null;
  if (!g || typeof g !== 'object') return null;
  const nodes = Array.isArray(g) ? g : (Array.isArray(g.stages) ? g.stages : Object.values(g));
  const map = {};
  for (const n of nodes) if (n && typeof n === 'object' && typeof n.slug === 'string') map[n.slug] = n;
  return Object.keys(map).length ? map : null;
}
// Dependências: do grafo instalado (requires_stage) quando existe; senão as embutidas.
function wfEdges() {
  const gm = stageGraphMap();
  if (!gm) return WF_EDGES;
  const known = new Set(PHASES.flatMap(p => p.stages));
  const edges = [];
  for (const [slug, n] of Object.entries(gm)) {
    for (const dep of (Array.isArray(n.requires_stage) ? n.requires_stage : [])) {
      if (known.has(dep) && known.has(slug)) edges.push([dep, slug]);
    }
  }
  return edges.length ? edges : WF_EDGES;
}
// Texto do tooltip do card: condição + agentes, do grafo instalado quando existe.
function wfStageTip(slug) {
  const n = (stageGraphMap() || {})[slug];
  const parts = [stageDesc(slug)];
  if (n) {
    if (n.execution) parts.push(`${n.execution}${n.condition ? ': ' + n.condition : ''}`);
    if (n.lead_agent) parts.push(`${t('wfLead')}: ${n.lead_agent}`);
    if (Array.isArray(n.support_agents) && n.support_agents.length) parts.push(`${t('wfSupport')}: ${n.support_agents.join(', ')}`);
  }
  return parts.filter(Boolean).join('\n');
}

// Compat: SCOPE_GRID continua existindo como o grid base (usado pelos testes e como
// fallback). O render usa buildScopeGrid() para incluir os scopes externos.
const SCOPE_GRID = SCOPE_GRID_BASE;

function scopeExecCount(scope, grid) {
  const g = (grid || SCOPE_GRID_BASE)[scope];
  if (!g) return 0;
  return Object.values(g).filter(v => v === 'EXECUTE').length;
}

// Gates de aprovação ≈ stages EXECUTE fora da Initialization (as 3 de Init rodam
// inline, sem gate). É a mesma contagem que a v2 mostra na confirmação do scope.
const WF_INLINE_NOGATE = new Set(['workspace-scaffold', 'workspace-detection', 'state-init']);
function scopeGateCount(scope, grid) {
  const g = (grid || SCOPE_GRID_BASE)[scope];
  if (!g) return 0;
  return Object.entries(g).filter(([slug, v]) => v === 'EXECUTE' && !WF_INLINE_NOGATE.has(slug)).length;
}

// Arestas de sequência (dependências entre stages) — usadas pra desenhar o fluxo.
const WF_EDGES = [
  ['workspace-scaffold','workspace-detection'],['workspace-detection','state-init'],
  ['intent-capture','market-research'],['intent-capture','feasibility'],['market-research','feasibility'],
  ['intent-capture','scope-definition'],['feasibility','scope-definition'],
  ['scope-definition','team-formation'],['scope-definition','rough-mockups'],['team-formation','rough-mockups'],
  ['scope-definition','approval-handoff'],['team-formation','approval-handoff'],['rough-mockups','approval-handoff'],
  ['state-init','reverse-engineering'],['state-init','practices-discovery'],['reverse-engineering','practices-discovery'],
  ['approval-handoff','requirements-analysis'],['reverse-engineering','requirements-analysis'],['practices-discovery','requirements-analysis'],
  ['requirements-analysis','user-stories'],['user-stories','refined-mockups'],
  ['requirements-analysis','domain-design'],['refined-mockups','domain-design'],
  ['domain-design','units-generation'],['units-generation','contract-design'],['contract-design','delivery-planning'],['units-generation','delivery-planning'],
  ['units-generation','functional-design'],['units-generation','nfr-requirements'],['functional-design','nfr-requirements'],
  ['nfr-requirements','nfr-design'],['nfr-design','infrastructure-design'],
  ['functional-design','code-generation'],['nfr-design','code-generation'],['infrastructure-design','code-generation'],
  ['code-generation','build-and-test'],['build-and-test','ci-pipeline'],
  ['ci-pipeline','deployment-pipeline'],['infrastructure-design','deployment-pipeline'],
  ['deployment-pipeline','environment-provisioning'],['deployment-pipeline','deployment-execution'],['environment-provisioning','deployment-execution'],
  ['deployment-execution','observability-setup'],['observability-setup','incident-response'],
  ['observability-setup','performance-validation'],['observability-setup','feedback-optimization'],
  ['deployment-execution','feedback-optimization'],['incident-response','feedback-optimization'],['performance-validation','feedback-optimization']
];

// scope escolhido na aba (por intent). Default = scope real do estado.
let wfScope = null;
let wfActiveGrid = null; // grid efetivo do último render (estado real quando é o scope em execução)
let wfScopeIntent = null; // dirName do intent cujo wfScope está setado (persiste entre refreshes)

function renderWorkflowTab(state) {
  const cols = wfCols();
  const grid = buildScopeGrid();
  const realScope = (state.scope || '').trim().toLowerCase();
  const intentKey = (typeof selectedIntentDir !== 'undefined' && selectedIntentDir) || (typeof currentIntent === 'function' && currentIntent()?.dirName) || '__single';
  // Reseta o scope escolhido só quando muda de intent — assim o auto-refresh não
  // tira o usuário do scope que ele estava explorando (#9).
  if (wfScope === null || !grid[wfScope] || wfScopeIntent !== intentKey) {
    wfScope = grid[realScope] ? realScope : 'feature';
    wfScopeIntent = intentKey;
  }
  const active = wfScope;
  const stockGrid = grid[active] || grid.feature;
  const isReal = active === realScope;

  const stageStatus = slug => state.stages?.[slug]?.status || null;
  // No scope em execução, o que roda é o que o aidlc-state.md diz para ESTE trabalho:
  // um plano sob medida (--skip/--add), um skip de reverse-engineering em greenfield ou
  // um /aidlc skip mudam o grid padrão do scope. Fora dele, os chips mostram o padrão.
  const liveKnown = isReal && state.stages && Object.keys(state.stages).length >= 3;
  const activeGrid = {};
  const changedSlugs = new Set();
  for (const slug of PHASES.flatMap(p => p.stages)) {
    const st = state.stages?.[slug];
    let v = stockGrid[slug] || 'SKIP';
    if (liveKnown && st) {
      if (st.status === 'skipped' || st.action === 'SKIP') v = 'SKIP';
      else if (st.action === 'EXECUTE') v = 'EXECUTE';
    }
    activeGrid[slug] = v;
    if (liveKnown && st && v !== (stockGrid[slug] || 'SKIP')) changedSlugs.add(slug);
  }
  wfActiveGrid = activeGrid;

  // chips ordenados por nº de stages (inclui scopes externos/compostos)
  const order = Object.keys(grid).sort((a, b) => scopeExecCount(a, grid) - scopeExecCount(b, grid));
  const chips = order.map(scope => {
    const n = scopeExecCount(scope, grid);
    const g = scopeGateCount(scope, grid);
    const tag = SCOPE_META[scope]?.tag ? `<span class="wf-chip-tag">${SCOPE_META[scope].tag}</span>` : (SCOPE_GRID_BASE[scope] ? '' : `<span class="wf-chip-tag">${t('wfComposed')}</span>`);
    const realMark = scope === realScope ? ` <span class="wf-chip-real" title="${t('wfRealScope')}">●</span>` : '';
    return `<button class="wf-chip ${scope === active ? 'active' : ''}" ${act('setWfScope', scope)} title="${g} ${t('wfGates')}">${esc(scope)}<span class="wf-chip-n">${n}</span>${tag}${realMark}</button>`;
  }).join('');

  // Gate de verificação entre fases (a v2 roda um em cada fronteira, exceto Init→Ideation)
  const VG_AFTER = { ideation: 1, inception: 2, construction: 3 };
  const board = cols.map((col, colIdx) => {
    const cards = col.stages.map((slug, si) => {
      const exec = activeGrid[slug] === 'EXECUTE';
      const st = exec ? stageStatus(slug) : null;
      let cls = exec ? 'exec ' + col.key : 'skip';
      if (isReal && exec && st === 'done') cls += ' done';
      else if (isReal && exec && st === 'awaiting') cls += ' awaiting';
      else if (isReal && exec && st === 'revising') cls += ' revising';
      else if (isReal && exec && st === 'active') cls += ' current';
      const changed = changedSlugs.has(slug);
      if (changed) cls += ' changed';
      const reason = isReal ? (state.stages?.[slug]?.reason || '') : '';
      const tip = [wfStageTip(slug),
        changed ? tf(exec ? 'wfAddedTip' : 'wfRemovedTip', { scope: active }) : '',
        reason ? `${t('wfReason')}: ${reason}` : ''].filter(Boolean).join('\n');
      const badge = changed ? `<span class="wf-chg" aria-label="${esc(t('wfChangedLeg'))}">${exec ? '+' : '−'}</span>` : '';
      // Stage por unit (unit-major): quantas units já passaram por ela
      const up = isReal && exec && state.unitProgress ? state.unitProgress[slug] : null;
      const stLabel = (isReal && exec && (st === 'awaiting' || st === 'revising') ? `<div class="wf-st">${esc(t(st === 'awaiting' ? 'wfAwaiting' : 'wfRevising'))}</div>` : '')
        + (up && st !== 'done' ? `<div class="wf-st wf-units">${esc(tf('wfUnitsDone', { d: up.done, u: up.total }))}</div>` : '');
      return `<div class="wf-card ${esc(cls)}" data-slug="${esc(slug)}" title="${esc(tip)}" tabindex="0">
        <div class="wf-num">${colIdx}.${si + 1}${badge}</div>
        <div class="wf-name">${esc(WF_STAGE_LABEL[slug] || (stageGraphMap() || {})[slug]?.name || slug)}</div>${stLabel}
      </div>`;
    }).join('');
    // marcador de verification gate no rodapé da coluna que fecha uma fronteira
    const vg = VG_AFTER[col.key]
      ? `<div class="wf-vgate" title="${t('wfVGateTip')}">◈ ${tf('wfVGate', { n: VG_AFTER[col.key] })}</div>`
      : '';
    return `<div class="wf-col" data-phase="${esc(col.key)}"><div class="wf-col-title">${esc(col.title)}</div>${cards}${vg}</div>`;
  }).join('');

  const n = Object.values(activeGrid).filter(v => v === 'EXECUTE').length;
  const gates = Object.entries(activeGrid).filter(([slug, v]) => v === 'EXECUTE' && !WF_INLINE_NOGATE.has(slug)).length;
  const changedNote = changedSlugs.size
    ? `<div class="wf-changed-note">${tf('wfChangedNote', { n: changedSlugs.size, scope: esc(active), stock: scopeExecCount(active, grid) })}${state.plan ? ` · ${t('wfPlan')}: <b>${esc(state.plan)}</b>` : ''}</div>` : '';
  const composedNote = SCOPE_GRID_BASE[active] ? '' : ` <span class="wf-hint">(${t('wfComposed')})</span>`;
  const realLine = isReal
    ? `<strong>${t('wfIsReal')}</strong> `
    : `<span class="wf-hint">${tf('wfNotReal', { real: esc(realScope || '—') })}</span> `;
  const srcLine = (typeof dashboardData !== 'undefined' && dashboardData && dashboardData.scopeGridSource)
    ? `<div class="wf-src">${tf('wfGridSrc', { src: esc(dashboardData.scopeGridSource) })}</div>` : '';

  const gridHtml = `
    ${renderWorkAttention(state)}
    ${renderWorkSettings(state)}
    <div class="wf-head">
      <h3 class="wf-title">${t('wfTitle')}</h3>
      <p class="wf-sub">${t('wfSub')}</p>
    </div>
    <div class="wf-chips">${chips}</div>
    <p class="wf-hint-hover">${t('wfHover')}</p>
    <div class="wf-board-wrap" id="wf-board-wrap">
      <svg class="wf-edges" id="wf-edges" aria-hidden="true"></svg>
      <div class="wf-board" id="wf-board">${board}</div>
    </div>
    <div class="wf-caption">
      ${realLine}<b>${esc(active)}</b>${composedNote} · ${esc(scopeDesc(active))}. <b>${n} ${t('wfOf')} 33</b> ${t('wfStagesRun')} · <b>${gates}</b> ${t('wfGates')}.
      ${changedNote}
      ${srcLine}
    </div>
    <div class="wf-legend">
      <span><span class="wf-swatch exec"></span>${t('wfLegExec')}</span>
      <span><span class="wf-swatch skip"></span>${t('wfLegSkip')}</span>
      <span><span class="wf-swatch done"></span>${t('wfLegDone')}</span>
      <span><span class="wf-swatch current"></span>${t('wfLegCurrent')}</span>
      <span><span class="wf-swatch awaiting"></span>${t('wfAwaiting')}</span>
      ${changedSlugs.size ? `<span><span class="wf-chg">±</span> ${t('wfChangedLeg')}</span>` : ''}
      <span><span class="wf-edge-sw"></span>${t('wfLegEdge')}</span>
      <span>◈ ${t('wfVGateLeg')}</span>
    </div>
  `;

  // Painel Units & Bolts (23-units-bolts.js). Gatilho = existem units, não a fase:
  // preview/history ficam acima da grade; durante Construction a grade recolhe.
  const intent = typeof currentIntent === 'function' ? currentIntent() : null;
  let ubModel = null, ubHtml = '';
  if (intent && typeof buildUnitsModel === 'function') {
    try { ubModel = buildUnitsModel(intent, state); ubHtml = renderUnitsPanel(intent, state, ubModel); }
    catch (e) { console.warn('painel units/bolts:', e); ubModel = null; ubHtml = ''; }
  }
  if (ubModel && ubModel.mode === 'full') {
    return `${ubHtml}
      <details class="ub-grid-toggle"${ubGridOpen ? ' open' : ''} data-on="toggle" ${act('toggleUbGrid', '$this')}>
        <summary>${t('ubShowGrid')}</summary>${gridHtml}
      </details>`;
  }
  return ubHtml + gridHtml;
}

// Faixa "precisa de você": gates abertos ([?]) e stages em revisão ([R]) do estado.
function renderWorkAttention(state) {
  const rows = Object.entries(state.stages || {});
  const awaiting = rows.filter(([, v]) => v.status === 'awaiting').map(([k]) => k);
  const revising = rows.filter(([, v]) => v.status === 'revising').map(([k]) => k);
  const label = slug => esc(WF_STAGE_LABEL[slug] || slug);
  let html = '';
  if (awaiting.length) html += `<div class="wf-attn awaiting" role="status">🔔 <b>${t('wfAttnAwaiting')}</b> ${awaiting.map(label).join(', ')}</div>`;
  if (revising.length) html += `<div class="wf-attn revising" role="status">✎ <b>${t('wfAttnRevising')}</b> ${revising.map(label).join(', ')}${state.revisionCount ? ` <span class="wf-muted">(${tf('wfRevCount', { n: esc(state.revisionCount) })})</span>` : ''}</div>`;
  if (/^archived$/i.test(state.status || '')) html += `<div class="wf-attn archived">🗄 ${t('wfArchived')}</div>`;
  return html;
}

// Configurações deste trabalho (State Version 8): o que muda o comportamento do engine
// para este intent. Cada valor mostra de onde veio (scope, você, um comando).
function renderWorkSettings(state) {
  const S = state.settings || {};
  const items = [];
  const src = (s) => {
    if (!s || !s.source) return '';
    const m = s.source.match(/^from scope (.+)$/i);
    const text = m ? tf('wfSrcScope', { scope: m[1] }) : /set by you/i.test(s.source) ? t('wfSrcYou')
      : /set by a command/i.test(s.source) ? t('wfSrcCmd') : s.source;
    return `<span class="wf-set-src">${esc(text)}</span>`;
  };
  const onOff = (v) => /^on$/i.test(v) ? 'on' : /^off$/i.test(v) ? 'off' : '';
  // classe do chip: só letras, dígitos e hífen (o valor vem do aidlc-state.md)
  const guardCls = (v) => 'guard-' + String(v).toLowerCase().replace(/[^a-z0-9-]/g, '');
  const chip = (key, s, valueText, cls) => items.push(
    `<div class="wf-set ${esc(cls || '')}" title="${esc(t(key + 'Tip'))}"><span class="wf-set-k">${t(key)}</span><span class="wf-set-v">${esc(valueText)}</span>${src(s)}</div>`);
  if (state.plan) items.push(`<div class="wf-set plan" title="${esc(t('wfSetPlanTip'))}"><span class="wf-set-k">${t('wfSetPlan')}</span><span class="wf-set-v">${esc(state.plan)}</span></div>`);
  if (S.guardPolicy) chip('wfSetGuard', S.guardPolicy, S.guardPolicy.value, guardCls(S.guardPolicy.value));
  else if (S.changeControl) chip('wfSetGuard', S.changeControl, S.changeControl.value, guardCls(S.changeControl.value));
  for (const [k, key] of [['planApproval', 'wfSetPlanApproval'], ['collaborators', 'wfSetCollab'], ['sensors', 'wfSetSensors'],
    ['learnings', 'wfSetLearnings'], ['summaryConfirmation', 'wfSetSummary']]) {
    const s = S[k]; if (!s) continue;
    const o = onOff(s.value);
    chip(key, s, o ? t(o === 'on' ? 'wfOn' : 'wfOff') : s.value, o);
  }
  for (const [k, key] of [['guardsOff', 'wfSetGuardsOff'], ['guardsOn', 'wfSetGuardsOn']]) {
    const s = S[k]; if (s && s.value && !/^none$/i.test(s.value)) chip(key, s, s.value, 'warn');
  }
  if (state.projectType) items.push(`<div class="wf-set"><span class="wf-set-k">${t('wfSetProjectType')}</span><span class="wf-set-v">${esc(state.projectType)}</span>${state.projectTypeSource ? `<span class="wf-set-src">${esc(/you/i.test(state.projectTypeSource) ? t('wfSrcYou') : t('wfSrcScan'))}</span>` : ''}</div>`);
  if (state.constructionIteration || state.constructionExecution) items.push(`<div class="wf-set" title="${esc(t('wfSetConstructionTip'))}"><span class="wf-set-k">${t('wfSetConstruction')}</span><span class="wf-set-v">${esc([state.constructionIteration, state.constructionExecution, state.unitOwnership].filter(Boolean).join(' · '))}</span></div>`);
  if (!items.length) return '';
  return `<div class="wf-settings"><div class="wf-settings-title">${t('wfSettingsTitle')}</div><div class="wf-set-row">${items.join('')}</div></div>`;
}

function setWfScope(scope) {
  const grid = buildScopeGrid();
  if (!grid[scope]) return;
  wfScope = scope;
  const el = document.getElementById('tab-workflow');
  if (el && typeof dashboardData !== 'undefined' && dashboardData) {
    const intent = currentIntent();
    const state = intent ? intentState(intent) : {};
    setHTML(el, safeRender(renderWorkflowTab, state));
    requestAnimationFrame(drawWfEdges);
  }
}

const WF_SVGNS = 'http://www.w3.org/2000/svg';

// Dependências que de fato importam para o que roda: liga cada stage EXECUTE à
// stage EXECUTE anterior mais próxima, atravessando as puladas (a→b(SKIP)→c vira a→c),
// e remove as arestas redundantes (redução transitiva: se a→b→c existe, a→c sai).
function wfVisibleEdges(grid) {
  const adj = new Map();
  for (const [a, b] of wfEdges()) {
    if (!adj.has(a)) adj.set(a, new Set());
    adj.get(a).add(b);
  }
  const runs = slug => grid[slug] === 'EXECUTE';
  const out = new Map();
  for (const a of adj.keys()) {
    if (!runs(a)) continue;
    const seen = new Set(), stack = [...adj.get(a)];
    while (stack.length) {
      const x = stack.pop();
      if (seen.has(x)) continue;
      seen.add(x);
      if (runs(x)) { if (!out.has(a)) out.set(a, new Set()); out.get(a).add(x); }
      else for (const y of adj.get(x) || []) stack.push(y);
    }
  }
  const reachesWithout = (from, to) => {
    const stack = [...(out.get(from) || [])].filter(x => x !== to), seen = new Set(stack);
    while (stack.length) {
      const x = stack.pop();
      if (x === to) return true;
      for (const y of out.get(x) || []) if (!seen.has(y)) { seen.add(y); stack.push(y); }
    }
    return false;
  };
  const edges = [];
  for (const [a, set] of out) for (const b of set) if (!reachesWithout(a, b)) edges.push([a, b]);
  return edges;
}

// Caminho ortogonal com cantos arredondados por uma lista de pontos.
function wfRoundedPath(pts, r = 6) {
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1], [x, y] = pts[i], [nx, ny] = pts[i + 1];
    const d1 = Math.hypot(x - px, y - py), d2 = Math.hypot(nx - x, ny - y);
    const rr = Math.min(r, d1 / 2, d2 / 2);
    if (rr < 0.5) { d += ` L${x},${y}`; continue; }
    const ax = x - (x - px) / d1 * rr, ay = y - (y - py) / d1 * rr;
    const bx = x + (nx - x) / d2 * rr, by = y + (ny - y) / d2 * rr;
    d += ` L${ax},${ay} Q${x},${y} ${bx},${by}`;
  }
  const last = pts[pts.length - 1];
  return d + ` L${last[0]},${last[1]}`;
}

// Desenha as dependências por fora dos cards: setas curtas entre cards vizinhos
// da mesma coluna e cotovelos pelos corredores entre colunas, nunca por cima de
// um card. Passar o mouse (ou o foco do teclado) num card destaca o que ele
// depende e o que depende dele.
function drawWfEdges() {
  const wrapEl = document.getElementById('wf-board-wrap');
  const svg = document.getElementById('wf-edges');
  const boardEl = document.getElementById('wf-board');
  if (!wrapEl || !svg || !boardEl) return;
  const active = wfScope && buildScopeGrid()[wfScope] ? wfScope : 'feature';
  const grid = wfActiveGrid || buildScopeGrid()[active];
  const wr = wrapEl.getBoundingClientRect();
  svg.setAttribute('viewBox', `0 0 ${wr.width} ${wr.height}`);
  while (svg.firstChild) svg.removeChild(svg.firstChild);

  const defs = document.createElementNS(WF_SVGNS, 'defs');
  for (const id of ['wf-arrow', 'wf-arrow-hl']) {
    const m = document.createElementNS(WF_SVGNS, 'marker');
    m.setAttribute('id', id); m.setAttribute('viewBox', '0 0 8 8');
    m.setAttribute('refX', '7'); m.setAttribute('refY', '4');
    m.setAttribute('markerWidth', '6'); m.setAttribute('markerHeight', '6'); m.setAttribute('orient', 'auto');
    const p = document.createElementNS(WF_SVGNS, 'path');
    p.setAttribute('d', 'M0,0 L8,4 L0,8 z'); p.setAttribute('class', id);
    m.appendChild(p); defs.appendChild(m);
  }
  svg.appendChild(defs);

  const cols = [...boardEl.querySelectorAll('.wf-col')].map(c => c.getBoundingClientRect());
  const colOf = {}, rowOf = {};
  PHASES.forEach((p, ci) => p.stages.forEach((s, si) => { colOf[s] = ci; rowOf[s] = si; }));
  const rel = r => ({ l: r.left - wr.left, r: r.right - wr.left, t: r.top - wr.top, b: r.bottom - wr.top, cy: r.top - wr.top + r.height / 2, cx: r.left - wr.left + r.width / 2 });
  const boxOf = slug => { const el = boardEl.querySelector(`.wf-card[data-slug="${slug}"]`); return el ? rel(el.getBoundingClientRect()) : null; };
  // corredor à direita da coluna ci (entre ci e ci+1)
  const colEls = [...boardEl.querySelectorAll('.wf-col')];
  const colCards = ci => colEls[ci] ? [...colEls[ci].querySelectorAll('.wf-card, .wf-vgate')].map(el => rel(el.getBoundingClientRect())) : [];
  const gutter = ci => cols[ci + 1] ? (cols[ci].right + cols[ci + 1].left) / 2 - wr.left : cols[ci].right - wr.left + 6;
  const laneUse = {};
  const lane = (key) => { const n = laneUse[key] = (laneUse[key] || 0) + 1; return ((n % 2) ? 1 : -1) * Math.floor(n / 2) * 2.5; };

  const edges = wfVisibleEdges(grid);
  const drawn = [];
  for (const [from, to] of edges) {
    const a = boxOf(from), b = boxOf(to);
    if (!a || !b) continue;
    const ca = colOf[from], cb = colOf[to];
    let pts;
    if (ca === cb && rowOf[to] === rowOf[from] + 1) {
      pts = [[a.cx, a.b], [b.cx, b.t - 1]];                       // vizinhos: seta curta no vão
    } else if (ca === cb) {
      const x = gutter(ca) + lane('g' + ca);                  // mesma coluna, pulando cards: pelo corredor da direita
      pts = [[a.r, a.cy], [x, a.cy], [x, b.cy], [b.r + 1, b.cy]];
    } else if (cb === ca + 1) {
      const x = gutter(ca) + lane('g' + ca);                  // coluna seguinte: cotovelo no corredor
      pts = [[a.r, a.cy], [x, a.cy], [x, b.cy], [b.l - 1, b.cy]];
    } else if (cb > ca) {
      const x1 = gutter(ca) + lane('g' + ca), x2 = gutter(cb - 1) + lane('g' + (cb - 1));
      // atravessa as colunas do meio por um vão livre entre cards (o mais perto do destino)
      const mids = [];
      for (let ci = ca + 1; ci < cb; ci++) mids.push(...colCards(ci));
      const blocked = y => mids.some(c => y > c.t - 3 && y < c.b + 3);
      const cands = [b.cy, ...mids.flatMap(c => [c.t - 8, c.b + 8])].filter(y => !blocked(y));
      const yGap = (cands.length ? cands.reduce((m, y) => Math.abs(y - b.cy) < Math.abs(m - b.cy) ? y : m) : b.t - 5)
        + lane('row' + Math.round(b.cy));
      pts = [[a.r, a.cy], [x1, a.cy], [x1, yGap], [x2, yGap], [x2, b.cy], [b.l - 1, b.cy]];
    } else {
      continue;                                               // dependência para trás: não desenha
    }
    const p = document.createElementNS(WF_SVGNS, 'path');
    p.setAttribute('d', wfRoundedPath(pts));
    p.setAttribute('class', 'live');
    p.setAttribute('marker-end', 'url(#wf-arrow)');
    p.dataset.from = from; p.dataset.to = to;
    svg.appendChild(p);
    drawn.push(p);
  }

  // Destaque de dependências ao passar o mouse ou focar um card
  const setFocus = (slug) => {
    boardEl.classList.toggle('wf-focus', !!slug);
    wrapEl.classList.toggle('wf-focus', !!slug);
    const related = new Set(slug ? [slug] : []);
    for (const p of drawn) {
      const on = !!slug && (p.dataset.from === slug || p.dataset.to === slug);
      p.classList.toggle('hl', on);
      p.setAttribute('marker-end', on ? 'url(#wf-arrow-hl)' : 'url(#wf-arrow)');
      if (on) { related.add(p.dataset.from); related.add(p.dataset.to); }
    }
    for (const c of boardEl.querySelectorAll('.wf-card')) {
      c.classList.toggle('rel', related.has(c.dataset.slug));
      c.classList.toggle('upstream', !!slug && c.dataset.slug !== slug && drawn.some(p => p.dataset.to === slug && p.dataset.from === c.dataset.slug));
      c.classList.toggle('downstream', !!slug && c.dataset.slug !== slug && drawn.some(p => p.dataset.from === slug && p.dataset.to === c.dataset.slug));
    }
  };
  boardEl.onmouseover = e => { const c = e.target.closest('.wf-card'); setFocus(c ? c.dataset.slug : null); };
  boardEl.onmouseleave = () => setFocus(null);
  boardEl.onfocusin = e => { const c = e.target.closest('.wf-card'); if (c) setFocus(c.dataset.slug); };
  boardEl.onfocusout = () => setFocus(null);
}
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('resize', () => requestAnimationFrame(drawWfEdges));
}
