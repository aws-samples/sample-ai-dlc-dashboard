#!/usr/bin/env node
// Testes do dashboard AIDLC — sem dependências externas.
// Uso: node tests/run-tests.js
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'dashboard.html'), 'utf8');
const FIXTURE = path.join(ROOT, 'examples', 'aidlc-sample');

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name); }
}
function section(name) { console.log('\n' + name); }

// ---- Stubs de DOM/webview ----
const appEl = { innerHTML: '', textContent: '', classList: { add(){}, remove(){}, toggle(){} }, focus(){}, setAttribute(){} };
const stubWindow = { addEventListener: () => {}, showDirectoryPicker: undefined };
const stubDocument = {
  getElementById: () => appEl,
  querySelectorAll: () => [],
  querySelector: () => null,
  addEventListener: () => {},
};
const stubNavigator = { language: 'pt-BR' };
const stubStorage = { getItem: () => null, setItem: () => {} };

// ---- Carrega os scripts do dashboard num escopo compartilhado ----
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1])
  .filter(src => !src.includes('__esbuild_esm_mermaid_nm')); // mermaid bundle precisa de browser; testado no navegador
const sandbox = {};
const loader = new Function('window','document','navigator','localStorage','sandboxExport',
  blocks.join('\n;\n') + `
;sandboxExport({ t, tf, esc, safeRender, I18N, LOCALES, parseState, renderDashboard,
  renderTokensTab, computeStageCosts, computeStageCredits, eventCost, priceFor, fmtMoney, fmtTokens,
  PHASES, PHASE_LABELS, STAGE_DESC_EN, STAGE_DESC_ES, STAGE_INFO,
  SCOPE_GRID, SCOPE_EXEC, scopeExecCount, renderWorkflowTab, renderWorkSettings, buildScopeGrid, scopeGateCount, renderAuditTab,
  renderMarkdown, act, wfVisibleEdges, wfEdges, wfRoundedPath, renderLangSelector,
  parseUnitsDag, parseUnitOfWork, parseBoltPlan, parseStatePerUnit, parseBoltEvents,
  unitsPanelMode, buildUnitsModel, renderUnitsPanel, parseAuditUnits, intentState, applyUnitProgress,
  tkIntentRefs, tkView, tkStageLocator, tkIntentWindow, setTokenScope, tkNormalize,
  setLangForTest: (l) => { lang = l; },
  setDashboardData: (d) => { dashboardData = d; },
  setTokenData: (d) => { tokenData = d; },
});`);
loader(stubWindow, stubDocument, stubNavigator, stubStorage,
  (exp) => Object.assign(sandbox, exp));

const { t, esc, safeRender, I18N, parseState, renderDashboard, renderTokensTab,
  computeStageCosts, computeStageCredits, fmtMoney, setLangForTest, setDashboardData, setTokenData,
  tkNormalize, fmtTokens } = sandbox;
const { PHASES, STAGE_INFO, STAGE_DESC_EN, STAGE_DESC_ES } = sandbox;
const { SCOPE_GRID, SCOPE_EXEC, scopeExecCount, renderWorkflowTab } = sandbox;
const { buildScopeGrid, scopeGateCount } = sandbox;

// ---- modelo de stages (AI-DLC 2.0 GA: 33 stages) ----
section('modelo de stages v2 GA');
const allStages = PHASES.flatMap(p => p.stages);
check('33 stages no total', allStages.length === 33);
check('inception tem 9 stages', PHASES.find(p => p.id === 'inception').stages.length === 9);
check('domain-design presente (renomeado de application-design)', allStages.includes('domain-design'));
check('contract-design presente (novo em v2 GA)', allStages.includes('contract-design'));
check('application-design não existe mais', !allStages.includes('application-design'));
check('todo stage tem STAGE_INFO', allStages.every(s => STAGE_INFO[s]));
check('todo stage tem descrição EN', allStages.every(s => STAGE_DESC_EN[s]));
check('todo stage tem descrição ES', allStages.every(s => STAGE_DESC_ES[s]));

// ---- grid de scopes (matriz stage-by-scope v2 GA) ----
section('grid de scopes v2 GA');
const EXPECTED_SCOPE_COUNTS = {
  enterprise: 33, feature: 33, mvp: 23, poc: 8, bugfix: 9, refactor: 10,
  infra: 15, 'security-patch': 10, classic: 18, workshop: 26, express: 10,
};
check('11 scopes definidos', Object.keys(SCOPE_GRID).length === 11);
for (const [scope, expected] of Object.entries(EXPECTED_SCOPE_COUNTS)) {
  const n = scopeExecCount(scope);
  check(`${scope}: ${expected} EXECUTE (obteve ${n})`, n === expected);
}
check('todo scope cobre as 33 stages', Object.values(SCOPE_GRID).every(g => Object.keys(g).length === 33));
check('grid só tem EXECUTE/SKIP', Object.values(SCOPE_GRID).every(g => Object.values(g).every(v => v === 'EXECUTE' || v === 'SKIP')));
// a aba reflete o scope do intent (não é fixa): fixture é 'feature'
setLangForTest('pt');
const wfFixtureState = parseState(fs.readFileSync(path.join(FIXTURE, 'spaces/default/intents/260715-task-reminders/aidlc-state.md'), 'utf8'));
const wfOut = safeRender(renderWorkflowTab, wfFixtureState);
check('aba workflow renderiza', typeof wfOut === 'string' && wfOut.includes('wf-board'));
check('aba workflow usa o scope real do intent (feature)', wfOut.includes('>feature<') && wfOut.includes(t('wfIsReal')));
check('aba workflow marca stage concluída do estado real', wfOut.includes('wf-card') && wfOut.includes('done'));
check('aba workflow mostra verification gates', wfOut.includes('wf-vgate') && wfOut.includes(t('wfVGate').replace('{n}','1')));
// gates de aprovação = EXECUTE fora da Initialization (3 inline sem gate)
check('feature: 30 gates (33 - 3 init)', scopeGateCount('feature') === 30);
check('bugfix: 6 gates (9 - 3 init)', scopeGateCount('bugfix') === 6);
check('enterprise: 30 gates', scopeGateCount('enterprise') === 30);

// ---- i18n ----
section('i18n');
check('3 idiomas carregados', I18N.pt && I18N.en && I18N.es);
for (const L of ['pt', 'es']) {
  const missing = Object.keys(I18N.en).filter(k => !(k in I18N[L]));
  check(`paridade de chaves ${L} vs en (faltam: ${missing.join(',') || 'nenhuma'})`, missing.length === 0);
}
setLangForTest('es');
check('fallback en para chave só em en', (() => { const bak = I18N.es.tkTitle; delete I18N.es.tkTitle; const ok = t('tkTitle') === I18N.en.tkTitle; I18N.es.tkTitle = bak; return ok; })());
setLangForTest('pt');
check('chave inexistente retorna a própria chave', t('naoExiste') === 'naoExiste');

// ---- esc / XSS ----
section('escape de HTML');
check('esc escapa tags', esc('<script>alert(1)</script>') === '&lt;script&gt;alert(1)&lt;/script&gt;');
check('esc escapa aspas', esc(`a"b'c`) === 'a&quot;b&#39;c');
check('esc de null vira vazio', esc(null) === '');

// ---- safeRender ----
section('error boundary');
check('safeRender captura exceção', safeRender(() => { throw new Error('boom'); }).includes('boom'));
check('safeRender passa resultado normal', safeRender(() => 'ok') === 'ok');

// ---- parseState com a fixture ----
section('parseState (fixture)');
const stateMd = fs.readFileSync(path.join(FIXTURE, 'spaces/default/intents/260715-task-reminders/aidlc-state.md'), 'utf8');
const st = parseState(stateMd);
check('currentStage', st.currentStage === 'domain-design');
check('scope', st.scope === 'feature');
check('fase inception ativa', st.phases.inception === 'Active');
check('fase ideation pulada', st.phases.ideation === 'Skipped');
check('stage done', st.stages['user-stories'].status === 'done');
check('stage ativo', st.stages['domain-design'].status === 'active');
check('stage SKIP', st.stages['intent-capture'].action === 'SKIP');
check('aceita hífen como separador', (() => {
  const v = parseState('## Stage Progress\n- [x] alpha - EXECUTE\n- [ ] beta – SKIP\n');
  return v.stages.alpha?.status === 'done' && v.stages.beta?.action === 'SKIP';
})());

// ---- renderDashboard com payload da fixture (mesma montagem do host da extensão) ----
section('renderDashboard (fixture)');
const intentDir = path.join(FIXTURE, 'spaces/default/intents/260715-task-reminders');
const dash = {
  activeSpace: 'default',
  cloneId: fs.readFileSync(path.join(FIXTURE, '.aidlc-clone-id'), 'utf8').trim(),
  projectMemory: fs.readFileSync(path.join(FIXTURE, 'spaces/default/memory/project.md'), 'utf8'),
  intents: [{
    ...JSON.parse(fs.readFileSync(path.join(FIXTURE, 'spaces/default/intents/intents.json'), 'utf8'))[0],
    state: stateMd,
    graph: JSON.parse(fs.readFileSync(path.join(intentDir, 'runtime-graph.json'), 'utf8')),
    recovery: null,
    audit: [{ name: 's.md', content: fs.readFileSync(path.join(intentDir, 'audit/session-a1b2c3d4e5f6.md'), 'utf8') }],
  }],
};
setDashboardData(dash);
const out = renderDashboard(dash);
check('mostra stage atual', out.includes('domain-design'));
check('mostra slug do intent', out.includes('task-reminders'));
// Progresso ciente do escopo: fixture tem 25 EXECUTE (7 SKIP fora do denominador), 7 done via checkboxes
check('progresso conta só stages EXECUTE (7/25)', out.includes('7/25'));
check('percentual respeita o escopo (28%)', out.includes('28%'));
// Resiliência: graph null (arquivo em escrita) não zera o topo — state segura os números
const noGraph = JSON.parse(JSON.stringify(dash));
noGraph.intents[0].graph = null;
setDashboardData(noGraph);
check('graph ilegível mantém progresso via state', renderDashboard(noGraph).includes('7/25'));
setDashboardData(dash);
check('nenhuma chave i18n crua', !/\b(loadDesc|openBtn|tabPhases|stStagesDone)\b/.test(out));
check('regra NEVER da memória aparece', out.includes('scheduler service'));
// test strategy no topo — #5
check('topo mostra test strategy', out.includes(t('kTestStrategy')) && out.includes('Standard'));
// merge de scope-grid externo (scopes compostos) — #6
const composedStages = PHASES.flatMap(p => p.stages);
const composed = { 'meu-scope': {} };
for (const slug of composedStages) composed['meu-scope'][slug] = (slug === 'code-generation' || slug === 'build-and-test' || slug.startsWith('workspace') || slug === 'state-init') ? 'EXECUTE' : 'SKIP';
setDashboardData(Object.assign({}, dash, { scopeGrid: composed, scopeGridSource: 'scope-grid.json' }));
const mergedGrid = buildScopeGrid();
check('grid externo adiciona scope composto', !!mergedGrid['meu-scope']);
check('scope composto tem 5 EXECUTE', scopeExecCount('meu-scope', mergedGrid) === 5);
check('scopes base sobrevivem ao merge', !!mergedGrid.feature && scopeExecCount('feature', mergedGrid) === 33);
setDashboardData(dash);
// audit: decisões registradas aparecem com o texto real (não só o nome do evento)
const auditOut = safeRender(sandbox.renderAuditTab, dash.intents[0]);
check('audit mostra o card de decisões', auditOut.includes(t('aDecisions')));
check('audit mostra o texto da decisão', auditOut.includes('scheduler service owns delivery timing'));
check('audit mostra a mensagem do subagente', auditOut.includes('Quiet-hours rule should live in the domain layer'));

// ---- leitor de markdown (aba Arquivos) ----
section('markdown reader');
const mdR = sandbox.renderMarkdown;
check('heading vira <h2>', mdR('## Título').includes('<h2 class="fb-h">Título</h2>'));
check('bloco mermaid vira div.mermaid', (() => { const o = mdR('```mermaid\nflowchart TD\nA-->B\n```'); return o.includes('class="fb-mermaid mermaid"') && o.includes('flowchart TD'); })());
check('code fence normal vira <pre>', mdR('```js\nconst x=1;\n```').includes('<pre class="fb-code">'));
check('markdown escapa HTML (XSS)', !mdR('<img src=x onerror=alert(1)>').includes('<img src=x') && mdR('<script>alert(1)</script>').includes('&lt;script&gt;'));
check('link inseguro vira texto', mdR('[x](javascript:alert(1))').includes('[x](javascript:alert(1))') && !mdR('[x](javascript:alert(1))').includes('href="javascript'));
check('link http vira <a> seguro', (() => { const o = mdR('[docs](https://example.com)'); return o.includes('href="https://example.com"') && o.includes('rel="noopener noreferrer"'); })());
check('lista vira <ul><li>', mdR('- um\n- dois').includes('<ul class="fb-ul"><li>um</li><li>dois</li></ul>'));
check('mermaid com CRLF (\\r\\n) é detectado', mdR('```mermaid\r\nflowchart TD\r\nA-->B\r\n```').includes('class="fb-mermaid mermaid"'));
// compose: scope custom sintetizado do estado (sem scope-grid.json) — a aba não cai em feature
const composedState = `# AI-DLC State Tracking
## Project Information
- **Scope**: meu-custom-scope
## Scope Configuration
- **Depth**: Standard
- **Test Strategy**: Minimal
## Stage Progress
### INITIALIZATION PHASE
- [x] workspace-scaffold — EXECUTE
- [x] workspace-detection — EXECUTE
- [x] state-init — EXECUTE
### CONSTRUCTION PHASE
- [-] code-generation — EXECUTE
- [ ] build-and-test — EXECUTE
- [ ] ci-pipeline — SKIP
## Current Status
- **Current Stage**: code-generation
`;
const composedDash = { activeSpace:'default', cloneId:'x', intents:[{ dirName:'c1', slug:'custom', scope:'meu-custom-scope', state: composedState, graph:null, audit:[] }] };
setDashboardData(composedDash);
const cGrid = buildScopeGrid();
check('compose: scope custom sintetizado do estado', !!cGrid['meu-custom-scope']);
check('compose: 5 EXECUTE derivados do estado', scopeExecCount('meu-custom-scope', cGrid) === 5);
const cState = parseState(composedState);
const cOut = safeRender(renderWorkflowTab, cState);
check('compose: aba mostra o scope custom como real (não feature)', cOut.includes('>meu-custom-scope<') && cOut.includes(t('wfIsReal')));
setDashboardData(dash);

// ---- XSS end-to-end ----
section('XSS end-to-end');
const evil = JSON.parse(JSON.stringify(dash));
evil.intents.push({ ...evil.intents[0], dirName: 'x', slug: '<img src=x onerror=alert(1)>' });
setDashboardData(evil);
const outEvil = renderDashboard(evil);
check('payload no slug é escapado', !outEvil.includes('<img src=x') && outEvil.includes('&lt;img'));
setDashboardData(dash);

// ---- tela notAidlc ----
section('tela notAidlc');
for (const L of ['pt', 'en', 'es']) {
  setLangForTest(L);
  const e = renderDashboard({ errorKey: 'notAidlc', intents: [] });
  check(`${L}: título + botão`, e.includes(t('naTitle')) && e.includes('data-act="openFolder"'));
}
setLangForTest('pt');

// ---- custo por stage ----
section('custo por stage');
const graph = dash.intents[0].graph;
const events = [
  // dentro de reverse-engineering (14:00:06 → 14:52)
  { ts: '2026-07-15T14:30:00Z', model: 'claude-opus-4', i: 1000000, o: 100000, cr: 0, cw: 0 },
  // dentro de user-stories (16:40 → 17:50)
  { ts: '2026-07-15T17:00:00Z', model: 'claude-haiku-3-5', i: 500000, o: 50000, cr: 0, cw: 0 },
  // fora de qualquer stage (antes do início)
  { ts: '2026-07-15T13:00:00Z', model: 'claude-sonnet-4', i: 100000, o: 10000, cr: 0, cw: 0 },
];
const costs = computeStageCosts(graph, events);
check('retorna linhas', costs && costs.rows.length === 3);
const re = costs.rows.find(([s]) => s === 'reverse-engineering');
// opus: 1M*15/1M + 0.1M*75/1M = 15 + 7.5 = 22.5
check('custo opus correto (22.50)', re && Math.abs(re[1].cost - 22.5) < 0.001);
const outside = costs.rows.find(([s]) => s === '__outside');
check('mensagem fora de stage vai para __outside', !!outside);
check('total soma tudo', Math.abs(costs.total - costs.rows.reduce((a, [, r]) => a + r.cost, 0)) < 0.001);
check('sem eventos retorna null', computeStageCosts(graph, []) === null);
check('fmtMoney', fmtMoney(22.5) === '$22.50' && fmtMoney(150) === '$150');

// ---- créditos kiro por stage ----
section('créditos kiro por stage');
const kiroEvents = [
  { ts: '2026-07-15T14:30:00Z', credits: 8.5 },   // reverse-engineering
  { ts: '2026-07-15T17:00:00Z', credits: 26.3 },  // user-stories
  { ts: '2026-07-15T13:00:00Z', credits: 3.7 },   // fora
];
const credits = computeStageCredits(graph, kiroEvents);
check('retorna linhas', credits && credits.rows.length === 3);
const reCred = credits.rows.find(([s]) => s === 'reverse-engineering');
check('créditos atribuídos ao stage certo', reCred && Math.abs(reCred[1].credits - 8.5) < 0.001);
check('total de créditos', Math.abs(credits.total - 38.5) < 0.001);
check('sem eventos retorna null', computeStageCredits(graph, []) === null);

// ---- aba tokens ----
section('aba tokens');
setTokenData({ input: 1000, output: 500, cacheRead: 0, cacheWrite: 0, messages: 3,
  sessions: [{ name: 'abc12345', input: 1000, output: 500, cacheRead: 0, cacheWrite: 0, messages: 3, firstTs: null, lastTs: null }],
  byModel: { 'claude-opus-4': { input: 1000, output: 500, messages: 3 } },
  kiroSessions: [{ title: 'Sessão <b>x</b>', modelId: 'auto', lastModifiedAt: Date.now(), lines: 10, contextPct: 42, credits: 38.5, turns: 3 }],
  events, kiroEvents, kiroCredits: 38.5 });
const tokOut = renderTokensTab();
check('card claude presente', tokOut.includes(t('tkClaudeCard')));
check('card kiro presente', tokOut.includes(t('tkKiroCard')));
check('card de custo presente', tokOut.includes(t('tkCostCard')));
check('título kiro escapado', tokOut.includes('&lt;b&gt;'));
check('card de créditos kiro presente', tokOut.includes(t('tkKiroCreditCard')));
check('total de créditos exibido', tokOut.includes('38.5'));

// Contadores vindos de um transcript adulterado (Holmes 05bfd489, Application Security Patterns):
// texto no lugar de número não pode virar HTML, nem pelo navegador nem pelo bridge do servidor.
const XSS = '<img src=x onerror=alert(1)>';
setTokenData(tkNormalize({ input: XSS, output: 500, cacheRead: XSS, cacheWrite: 0, messages: XSS,
  sessions: [{ name: 'abc12345', input: XSS, output: XSS, cacheRead: XSS, cacheWrite: 0, messages: XSS, firstTs: null, lastTs: null,
    events: [{ ts: null, model: 'm', i: XSS, o: XSS, cr: 0, cw: 0 }] }],
  byModel: { 'claude-opus-4': { input: XSS, output: XSS, messages: XSS } },
  kiroSessions: [{ title: 't', modelId: 'auto', lastModifiedAt: Date.now(), lines: 1, contextPct: XSS, credits: XSS, turns: XSS,
    events: [{ ts: null, credits: XSS }] }],
  events: [{ ts: null, model: 'm', i: XSS, o: XSS, cr: XSS, cw: XSS }], kiroEvents: [{ ts: null, credits: XSS }], kiroCredits: XSS }));
let tokXss = '';
try { tokXss = renderTokensTab(); } catch (e) { tokXss = 'ERRO ' + e.message; }
check('contadores de texto não viram HTML na aba Tokens', !tokXss.includes('<img') && !tokXss.startsWith('ERRO'));
check('fmtTokens devolve número mesmo com texto', fmtTokens(XSS) === '0' && fmtTokens('2500') === '2.5k');
for (const f of ['web/server.js', 'aidlc-dashboard-extension/src/extension.ts']) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  check(`${f}: contadores do transcript passam por count()`, !/_tokens \|\| 0|x\.usage \|\| 0/.test(src) && /function count\(/.test(src));
}


// ---- units & bolts (formatos dos fixtures oficiais awslabs/aidlc-workflows) ----
section('units & bolts');
{
  const { parseUnitsDag, parseUnitOfWork, parseBoltPlan, parseStatePerUnit, parseBoltEvents,
    buildUnitsModel, renderUnitsPanel } = sandbox;
  setLangForTest('pt');
  const DAG = 'Prosa do DAG.\n\n```yaml\nunits:\n  - name: widget-cart\n    kind: service\n    depends_on: []\n  - name: widget-checkout\n    kind: ui\n    depends_on: [widget-cart]\n  - name: widget-audit\n    depends_on:\n      - widget-cart\n      - widget-checkout\n```\n';
  const dag = parseUnitsDag(DAG);
  check('DAG: 3 units', dag.length === 3);
  check('DAG: deps inline', dag[1].deps.join() === 'widget-cart' && dag[1].kind === 'ui');
  check('DAG: deps em bloco', dag[2].deps.join() === 'widget-cart,widget-checkout');
  check('DAG ausente → []', parseUnitsDag('# nada') .length === 0 && parseUnitsDag(null).length === 0);

  const UOW = '# Units of Work\n\n| Unit ID | Directory |\n|---|---|\n| U1 | u1-widget-cart |\n| U2 | u2-widget-checkout |\n\n## Unit: widget-cart\n\n### Description\nCarrinho <script>x</script>.\n\n## Unit: widget-checkout\n\n### Description\nCheckout.\n';
  const uow = parseUnitOfWork(UOW);
  check('unit-of-work: seções Unit:', uow.length === 2 && uow[0].name === 'widget-cart');
  check('unit-of-work: id da tabela', uow[0].id === 'U1' && uow[1].id === 'U2');

  const PLAN = '# Bolt Plan\n\n## Bolt 1 — Walking skeleton\nUnits: widget-cart\n\n## Bolt 2: Checkout + audit\n- Units: `widget-checkout`, `widget-audit`\n- Walking skeleton: no\n';
  const plan = parseBoltPlan(PLAN, dag.map(u => u.name));
  check('bolt-plan: 2 bolts', plan.length === 2);
  check('bolt-plan: units por bolt', plan[0].units.join() === 'widget-cart' && plan[1].units.join() === 'widget-checkout,widget-audit');
  check('bolt-plan: walking skeleton', plan[0].walking === true && plan[1].walking === false);
  check('bolt-plan: tabela', parseBoltPlan('| Bolt | Units |\n|---|---|\n| 1 | widget-cart |\n| 2 | widget-audit |', ['widget-cart','widget-audit']).length === 2);

  const stateFile = (con, cur, consec) => `## Phase Progress\n- **Inception**: Verified\n- **Construction**: ${con}\n- **Operation**: Pending\n\n## Stage Progress\n### INCEPTION PHASE\n- [x] units-generation — EXECUTE\n- [x] delivery-planning — EXECUTE\n\n### CONSTRUCTION PHASE\n${consec}\n### OPERATION PHASE\n- [ ] deployment-pipeline — EXECUTE\n\n## Current Status\n- **Lifecycle Phase**: ${cur}\n- **Current Stage**: functional-design\n`;
  const CON = 'Per unit: widget-cart\n- [x] functional-design — EXECUTE\n- [x] nfr-requirements — EXECUTE\n- [x] nfr-design — EXECUTE\n- [x] infrastructure-design — SKIP\n- [x] code-generation — EXECUTE\nPer unit: widget-checkout\n- [-] functional-design — EXECUTE\n- [ ] nfr-requirements — EXECUTE\n';
  const per = parseStatePerUnit(stateFile('Active', 'CONSTRUCTION', CON));
  check('state: blocos Per unit', Object.keys(per).join() === 'widget-cart,widget-checkout');
  check('state: SKIP vira skipped', per['widget-cart']['infrastructure-design'] === 'skipped');
  check('state: [-] vira active', per['widget-checkout']['functional-design'] === 'active');
  check('state: Per unit [TBD] ignorado', Object.keys(parseStatePerUnit('### CONSTRUCTION PHASE\nPer unit: [TBD]\n- [ ] functional-design — EXECUTE\n')).length === 0);

  const AUDIT = [{ name: 'a.md', content: '## Bolt Started\n**Timestamp**: 2026-05-28T08:02:00Z\n**Event**: BOLT_STARTED\n**Bolt names**: widget-audit\n**Batch number**: 2\n**Bolt slug**: widget-audit\n\n---\n\n## Bolt Failed\n**Timestamp**: 2026-05-28T08:32:30Z\n**Event**: BOLT_FAILED\n**Failed Bolt**: widget-audit\n**Bolt slug**: widget-audit\n**Error summary**: code-gen returned non-zero\n\n---\n' }];
  const rt = parseBoltEvents(AUDIT);
  check('audit: BOLT_FAILED vence BOLT_STARTED', rt['widget-audit'].status === 'failed' && rt['widget-audit'].batch === '2');

  const mk = (con, cur, consec, extra) => Object.assign({ slug: 'demo', status: 'in-flight', unitsDag: DAG, unitsDoc: UOW, boltPlan: PLAN, audit: [] }, extra || {},
    { state: stateFile(con, cur, consec) });
  const run = it => { const st = parseState(it.state); return { m: buildUnitsModel(it, st), html: renderUnitsPanel(it, st) }; };

  // estado 0: sem units (classic sem decomposição) → painel não aparece
  const none = run({ slug: 'x', status: 'in-flight', audit: [], state: stateFile('Pending', 'INCEPTION', '') });
  check('modo none sem unit-of-work', none.m.mode === 'none' && none.html === '');

  // estado 1: units existem, Construction pendente → preview compacto
  const pv = run(mk('Pending', 'INCEPTION', 'Per unit: [TBD]\n'));
  check('modo preview antes da Construction', pv.m.mode === 'preview');
  check('preview: resumo units/bolts', pv.html.includes('3 units geradas') && pv.html.includes('2 bolts planejados'));
  check('preview: todas na fila', pv.m.units.every(u => u.status === 'queued'));

  // estado 2: Construction ativa → painel cheio
  const fu = run(mk('Active', 'CONSTRUCTION', CON, { audit: AUDIT }));
  const byName = n => fu.m.units.find(u => u.name === n);
  check('modo full durante Construction', fu.m.mode === 'full' && fu.html.includes('data-ub-mode="full"'));
  check('full: unit concluída (SKIP conta como feito)', byName('widget-cart').status === 'done');
  check('full: unit em execução com stage atual', byName('widget-checkout').status === 'running' && byName('widget-checkout').current === 'functional-design');
  check('full: unit com BOLT_FAILED', byName('widget-audit').status === 'failed');
  check('full: bolt 1 done, bolt 2 failed', fu.m.bolts[0].status === 'done' && fu.m.bolts[1].status === 'failed');
  check('full: contagens', fu.m.done === 1 && fu.m.failed === 1 && fu.m.running === 0);
  check('full: dependências renderizadas', fu.html.includes('depende de: widget-cart'));
  check('full: dados escapados', !fu.html.includes('<script>x'));

  // estado 3: Construction verificada → resumo read-only
  const hi = run(mk('Verified', 'OPERATION', CON));
  check('modo history após Construction', hi.m.mode === 'history' && hi.html.includes('data-ub-mode="history"'));
  check('history: todas concluídas', hi.m.unitsDone === 3 && hi.html.includes('3/3 units'));

  // Workflow tab: grade recolhida só no modo full
  setDashboardData({ intents: [mk('Active', 'CONSTRUCTION', CON)], cloneId: 'c' });
  const wfFull = renderWorkflowTab(parseState(stateFile('Active', 'CONSTRUCTION', CON)));
  check('workflow full: painel antes da grade recolhida', wfFull.indexOf('data-ub-mode="full"') < wfFull.indexOf('ub-grid-toggle') && wfFull.includes('id="wf-board"'));
  setDashboardData({ intents: [mk('Pending', 'INCEPTION', '')], cloneId: 'c' });
  const wfPv = renderWorkflowTab(parseState(stateFile('Pending', 'INCEPTION', '')));
  check('workflow preview: grade visível (sem toggle)', wfPv.includes('data-ub-mode="preview"') && !wfPv.includes('ub-grid-toggle'));
}

// ---- unit-major: progresso por unit vem do audit (UNIT_*), não dos checkboxes ----
// Formato do engine atual: 3.1 fica [-] e 3.2→3.5 [ ] até a última unit passar; o
// runtime traz Active Unit / Unit Stage / Unit State; o bolt-plan usa "## B1." e tabela.
section('unit-major (UNIT_* no audit)');
{
  const { parseBoltPlan, buildUnitsModel, renderUnitsPanel } = sandbox;
  const { intentState } = sandbox;
  const { parseAuditUnits } = sandbox;
  setLangForTest('pt');
  const U = ['u1-base', 'u2-login', 'u3-carga'];
  const DAG = '```yaml\nunits:\n  - name: u1-base\n    depends_on: []\n  - name: u2-login\n    depends_on: [u1-base]\n  - name: u3-carga\n    depends_on: [u1-base]\n```\n';
  const PLAN = '# Plano de Bolts\n\n| Ordem | Bolt | Unidade | Depende de |\n|---|---|---|---|\n| 1 | B1 | U1 Base | — |\n| 2 | B2 | U2 Login | U1 |\n| 3 | B3 | U3 Carga | U1 |\n\n'
    + '## B1. Fatia de ponta a ponta: U1 (u1-base)\n- Inclui o esqueleto.\n\n'
    + '## B2. U2 (u2-login)\n- Depende de u1-base pronto.\n\n'
    + '## B3. U3 (u3-carga)\n- Depende de u1-base.\n';
  const plan = parseBoltPlan(PLAN, U);
  check('bolt-plan "## B1.": 3 bolts', plan.length === 3 && plan.map(b => b.n).join() === '1,2,3');
  check('bolt-plan: unit do título vence a dependência citada no corpo', plan[1].units.join() === 'u2-login' && plan[2].units.join() === 'u3-carga');
  check('bolt-plan: título sem o nome do diretório', plan[1].title === 'U2');
  const tbl = parseBoltPlan('| Ordem | Bolt | Unidade | Depende de |\n|---|---|---|---|\n| 1 | B1 | U1 Base | — |\n| 2 | B2 | U2 Login | U1 |\n', U);
  check('bolt-plan tabela: unit pelo código U1/U2, sem a coluna de dependência', tbl.length === 2 && tbl[0].units.join() === 'u1-base' && tbl[1].units.join() === 'u2-login');

  const ev = (ts, event, stage, unit, extra) => `## x\n**Timestamp**: ${ts}\n**Event**: ${event}\n**Stage**: ${stage}\n**Unit**: ${unit}\n${extra || ''}\n---\n`;
  const PER = ['functional-design', 'nfr-requirements', 'nfr-design', 'infrastructure-design', 'code-generation'];
  let n = 0;
  const at = () => `2026-12-09T1${Math.floor(n / 60)}:${String(n++ % 60).padStart(2, '0')}:00Z`;
  let AUD = '';
  for (const s of PER) { AUD += ev(at(), 'UNIT_STARTED', s, 'u1-base'); AUD += ev(at(), 'UNIT_COMPLETED', s, 'u1-base'); }
  AUD += `## c\n**Timestamp**: ${at()}\n**Event**: CHECKPOINT_VERIFICATION_RECORDED\n**Unit**: u1-base\n**Kind**: skeleton\n**Stage**: code-generation\n**Verified**: true\n\n---\n`;
  AUD += ev(at(), 'UNIT_STARTED', 'functional-design', 'u3-carga');
  AUD += ev(at(), 'UNIT_PAUSED', 'functional-design', 'u3-carga', '**Reason**: seguir o bolt-plan <b>\n**Next Action**: retomar depois de U2\n**Set Aside For**: u2-login\n');
  for (const s of PER.slice(0, 2)) { AUD += ev(at(), 'UNIT_STARTED', s, 'u2-login'); AUD += ev(at(), 'UNIT_COMPLETED', s, 'u2-login'); }
  AUD += ev(at(), 'UNIT_STARTED', 'nfr-design', 'u2-login');
  const STATE = '- **Scope**: mvp\n- **Construction Iteration**: unit-major\n\n## Runtime State\n- **Active Unit**: u2-login\n\n- **Unit Stage**: nfr-design\n\n- **Unit State**: in-progress\n\n'
    + '## Phase Progress\n- **Inception**: Verified\n- **Construction**: Active\n- **Operation**: Skipped\n\n## Stage Progress\n### INCEPTION PHASE\n- [x] units-generation — EXECUTE\n- [x] delivery-planning — EXECUTE\n\n'
    + '### CONSTRUCTION PHASE\n- [-] functional-design — EXECUTE\n- [ ] nfr-requirements — EXECUTE\n- [ ] nfr-design — EXECUTE\n- [ ] infrastructure-design — EXECUTE\n- [ ] code-generation — EXECUTE\n- [ ] build-and-test — EXECUTE\n\n'
    + '### OPERATION PHASE\n- [ ] deployment-pipeline — SKIP\n\n## Current Status\n- **Lifecycle Phase**: CONSTRUCTION\n- **Current Stage**: functional-design\n- **Status**: Running\n';
  const it = { slug: 'um', dirName: '261209-um', status: 'in-flight', unitsDag: DAG, boltPlan: PLAN, audit: [{ name: 'a.md', content: AUD }], state: STATE };

  const au = parseAuditUnits(it.audit);
  check('audit: UNIT_COMPLETED por stage', PER.every(s => au.units['u1-base'][s].status === 'done'));
  check('audit: UNIT_PAUSED guarda motivo e próximo passo', au.units['u3-carga']['functional-design'].status === 'paused' && au.units['u3-carga']['functional-design'].next === 'retomar depois de U2');
  check('audit: checkpoint skeleton verificado', au.checkpoints['u1-base'].verified && au.checkpoints['u1-base'].kind === 'skeleton');
  check('audit: cache devolve o mesmo resultado', parseAuditUnits(it.audit) === au);

  const st = intentState(it);
  const m = buildUnitsModel(it, st);
  const by = name => m.units.find(u => u.name === name);
  check('unit-major: u1 concluída com checkpoint', by('u1-base').status === 'done' && by('u1-base').checkpoint.kind === 'skeleton');
  check('unit-major: u2 em execução na stage do runtime', by('u2-login').status === 'running' && by('u2-login').current === 'nfr-design');
  check('unit-major: u3 pausada com motivo', by('u3-carga').status === 'paused' && by('u3-carga').pause.reason.startsWith('seguir o bolt-plan'));
  check('unit-major: bolts seguem as units', m.bolts.map(b => b.status).join() === 'done,running,paused' && m.bolts[0].walking === true);
  check('unit-major: contagens', m.done === 1 && m.running === 1 && m.paused === 1 && m.queued === 0);
  check('unit-major: 3.2 e 3.3 em andamento pelas units', st.stages['nfr-requirements'].status === 'active' && st.stages['nfr-design'].status === 'active');
  check('unit-major: 3.5 com 1/3 units', st.unitProgress['code-generation'].done === 1 && st.unitProgress['code-generation'].total === 3);
  check('unit-major: 3.6 (uma vez só no fim) não muda', st.stages['build-and-test'].status === 'pending' && !st.unitProgress['build-and-test']);
  const html = renderUnitsPanel(it, st, m);
  check('unit-major: painel mostra pausa e checkpoint', html.includes('pausada em') && html.includes('checkpoint verificado'));
  check('unit-major: motivo da pausa escapado', html.includes('&lt;b&gt;') && !html.includes('bolt-plan <b>'));

  setDashboardData({ intents: [it], cloneId: 'c' });
  const dashHtml = renderDashboard({ intents: [it], cloneId: 'c' });
  check('cabeçalho: stage e unit do runtime (não a 3.1 presa)', /stat-value[^>]*>nfr-design<\/div><div class="stat-sub">u2-login/.test(dashHtml));
  const wf = renderWorkflowTab(st);
  check('grade: contagem de units por stage', wf.includes('2/3 units') && wf.includes('1/3 units'));
  // tudo pronto: as cinco stages fecham pelas units mesmo com o checkbox de 3.1 ainda [-]
  let AUD2 = AUD;
  for (const s of PER.slice(2)) { AUD2 += ev(at(), 'UNIT_STARTED', s, 'u2-login'); AUD2 += ev(at(), 'UNIT_COMPLETED', s, 'u2-login'); }
  for (const s of PER) { AUD2 += ev(at(), 'UNIT_STARTED', s, 'u3-carga'); AUD2 += ev(at(), 'UNIT_COMPLETED', s, 'u3-carga'); }
  const st2 = intentState(Object.assign({}, it, { audit: [{ name: 'a.md', content: AUD2 }], state: STATE.replace(/- \*\*Active Unit\*\*[^\n]*\n|- \*\*Unit Stage\*\*[^\n]*\n|- \*\*Unit State\*\*[^\n]*\n/g, '') }));
  check('unit-major: todas as units → 3.1→3.5 concluídas', PER.every(s => st2.stages[s].status === 'done'));
}

// ---- créditos/tokens só do intent aberto, em ordem de data, por unit ----
section('créditos por intent');
{
  const { tkIntentRefs, tkView, tkStageLocator } = sandbox;
  setLangForTest('pt');
  check('refs: caminho posix', tkIntentRefs('{"path":"aidlc/spaces/default/intents/261209-um/aidlc-state.md"}').join() === '261209-um');
  check('refs: caminho Windows escapado no JSON', tkIntentRefs('{"p":"C:\\\\x\\\\aidlc\\\\spaces\\\\default\\\\intents\\\\261209-um\\\\audit"}').includes('261209-um'));

  const AUD = '## a\n**Timestamp**: 2026-12-10T10:00:00Z\n**Event**: UNIT_STARTED\n**Stage**: functional-design\n**Unit**: u1-base\n\n---\n'
    + '## b\n**Timestamp**: 2026-12-10T11:00:00Z\n**Event**: UNIT_COMPLETED\n**Stage**: functional-design\n**Unit**: u1-base\n\n---\n'
    + '## c\n**Timestamp**: 2026-12-10T11:05:00Z\n**Event**: UNIT_STARTED\n**Stage**: functional-design\n**Unit**: u2-login\n\n---\n';
  const graph = { started_at: '2026-12-09T12:00:00Z', stages: [
    { stage_slug: 'requirements-analysis', started_at: '2026-12-09T12:00:00Z', completed_at: '2026-12-09T13:00:00Z' },
    { stage_slug: 'functional-design', started_at: '2026-12-10T09:59:00Z', completed_at: null } ] };
  const intent = { slug: 'um', dirName: '261209-um', status: 'in-flight', graph, audit: [{ name: 'a.md', content: AUD }],
    state: '- **Start Date**: 2026-12-09T12:00:00Z\n## Current Status\n- **Status**: Running\n' };
  const ev = (ts, credits) => ({ ts, credits });
  const sessions = [
    // outra intent/projeto: não cita a pasta → fica de fora
    { title: 'outro projeto', lastModifiedAt: '2026-12-11T09:00:00.000Z', contextPct: 10, refs: ['260101-outro'], events: [ev('2026-12-10T10:30:00Z', 50)] },
    // cita a pasta; o turno de antes do início da intent sai
    { title: 'kiro A', lastModifiedAt: '2026-12-09T13:00:00.000Z', contextPct: 30, refs: ['261209-um'], events: [ev('2026-12-01T10:00:00Z', 99), ev('2026-12-09T12:30:00Z', 2)] },
    { title: 'kiro B', lastModifiedAt: '2026-12-10T12:00:00.000Z', contextPct: 60, refs: ['261209-um'], events: [ev('2026-12-10T10:30:00Z', 3), ev('2026-12-10T11:01:00Z', 1), ev('2026-12-10T11:30:00Z', 4)] },
  ];
  const v = tkView(sessions, intent, 'intent', 'kiro');
  check('recorte: só sessões que citam a intent', v.mode === 'refs' && v.sessions.map(s => s.title).join() === 'kiro B,kiro A');
  check('recorte: turno antes do início da intent fica de fora', v.sessions.find(s => s.title === 'kiro A').credits === 2);
  check('recorte: datas do primeiro e último turno', v.sessions[0].firstTs === '2026-12-10T10:30:00.000Z' && v.sessions[0].lastTs === '2026-12-10T11:30:00.000Z');
  const all = tkView(sessions, intent, 'all', 'kiro');
  // ordem pelo último turno (B 11:30, outro 10:30, A 12/09), não pelo lastModifiedAt
  check('tudo na pasta: 3 sessões, do último turno mais recente ao mais antigo', all.mode === 'all' && all.sessions.map(s => s.title).join() === 'kiro B,outro projeto,kiro A');
  const noRefs = tkView(sessions.map(s => Object.assign({}, s, { refs: [] })), intent, 'intent', 'kiro');
  check('sem citação: cai para o período da intent', noRefs.mode === 'window' && noRefs.sessions.length === 3 && !noRefs.sessions.some(s => s.events.some(e => e.credits === 99)));

  const locate = tkStageLocator(graph, intent.audit);
  const c = computeStageCredits(graph, v.sessions.flatMap(s => s.events), locate);
  const row = k => (c.rows.find(([s]) => s === k) || [])[1];
  const unit = k => (c.units.find(([u]) => u === k) || [])[1];
  // 11:01 cai depois de UNIT_COMPLETED u1 (11:00) e antes do UNIT_STARTED u2 (11:05): continua no trecho da u1
  check('unit-major: turnos no trecho da u1 (até a u2 começar) vão para u1', unit('u1-base') && unit('u1-base').credits === 4 && unit('u1-base').turns === 2);
  check('unit-major: turno depois do início da u2 vai para u2', unit('u2-login') && unit('u2-login').credits === 4);
  check('créditos por stage: 3.1 soma os turnos das units', row('functional-design') && Math.abs(row('functional-design').credits - 8) < 1e-9);
  check('créditos por stage: ordem do workflow', c.rows[0][0] === 'requirements-analysis');

  setDashboardData({ intents: [intent], cloneId: 'c' });
  setTokenData({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0, messages: 0, sessions: [], byModel: {},
    kiroSessions: sessions, events: [], kiroEvents: sessions.flatMap(s => s.events), kiroCredits: 159 });
  const out = renderTokensTab();
  check('aba: total só da intent (10.0, não 159)', out.includes('>10.0<') && !out.includes('>159.0<'));
  check('aba: sessão de outro projeto não aparece', !out.includes('outro projeto'));
  check('aba: tabela por unit', out.includes(t('tkByUnit')) && out.includes('u2-login'));
  check('aba: botões de recorte', out.includes('data-act="setTokenScope"'));
  sandbox.setTokenScope('all');
  const outAll = renderTokensTab();
  check('aba: "tudo na pasta" mostra todas as sessões', outAll.includes('outro projeto') && outAll.includes(t('tkScopeAll')));
  sandbox.setTokenScope('intent');
}

// ---- AI-DLC 2.11 (State Version 8, gerado pelo engine oficial) ----
section('estado v2.11');
{
  const { buildScopeGrid, scopeExecCount, renderWorkflowTab } = sandbox;
  setLangForTest('en');
  const raw = fs.readFileSync(path.join(__dirname, 'fixtures', 'aidlc-state-v2.11.md'), 'utf8');
  const st = parseState(raw);
  check('campo vazio não rouba a linha seguinte', st.settings.guardPolicy && st.settings.guardPolicy.value === 'off');
  check('origem da configuração', st.settings.guardPolicy.source === 'from scope feature' && st.settings.collaborators.source === 'set by a command');
  check('plan approval e collaborators lidos', st.settings.planApproval.value === 'on' && st.settings.collaborators.value === 'on');
  check('plano sob medida', st.plan === 'tailored plan' && st.stateVersion === '8');
  check('tipo de projeto e origem', st.projectType === 'Greenfield' && st.projectTypeSource === 'you');
  check('construction iteration/execution', st.constructionIteration === 'unit-major' && st.constructionExecution === 'serial');
  check('skip por stage', st.stages['market-research'].action === 'SKIP' && st.stages['team-formation'].action === 'SKIP');
  check('motivo do skip vem de Stages to Skip', st.stages['reverse-engineering'].reason === 'greenfield');

  // scope-grid.json da v2.x: { scope: { stages: { slug: EXECUTE|SKIP } } }
  const stagesOf = (scope) => Object.fromEntries(PHASES.flatMap(p => p.stages).map(s => [s, SCOPE_GRID[scope][s]]));
  const nested = {}; for (const s of Object.keys(SCOPE_GRID)) nested[s] = { stages: stagesOf(s) };
  const live = raw;
  const dashV211 = { intents: [{ slug: 'task-reminders', dirName: '261105-task-reminders', scope: 'feature', status: 'in-flight', state: live, graph: null, audit: [] }],
    cloneId: 'c', scopeGrid: nested, scopeGridSource: '.kiro/tools/data/scope-grid.json',
    stageGraph: { 0: { slug: 'intent-capture', name: 'Intent Capture & Framing', execution: 'ALWAYS', condition: 'First stage', lead_agent: 'aidlc-product-agent', support_agents: ['aidlc-architect-agent'], requires_stage: [] },
      1: { slug: 'feasibility', execution: 'ALWAYS', lead_agent: 'aidlc-architect-agent', requires_stage: ['intent-capture'] } } };
  setDashboardData(dashV211);
  const g = buildScopeGrid();
  check('grid aninhado (stages) é lido', scopeExecCount('feature', g) === 33 && scopeExecCount('express', g) === 10);
  const wf = renderWorkflowTab(st);
  check('scope real usa o estado: 30 de 33', wf.includes('<b>30 of 33</b>'));
  check('stages fora do padrão marcadas', wf.includes('3 stage(s) differ from the feature scope default'));
  check('card pulado neste trabalho', /data-slug="market-research"[^>]*title="[^"]*Skipped for this work/.test(wf.replace(/\n/g, ' ')) || wf.includes('wf-card skip changed" data-slug="market-research"'));
  check('configuração deste trabalho', wf.includes('Settings for this work') && wf.includes('tailored plan') && wf.includes('Collaborators'));
  check('tooltip usa o grafo instalado', wf.includes('Lead agent: aidlc-product-agent') && wf.includes('Support agents: aidlc-architect-agent'));
  const awaiting = parseState(raw.replace('- [-] intent-capture — EXECUTE', '- [?] intent-capture — EXECUTE'));
  const wfA = renderWorkflowTab(awaiting);
  check('gate aberto vira aviso', wfA.includes('Awaiting your approval:') && wfA.includes('wf-card exec ideation awaiting'));
  const evilState = raw.replace('- **Plan**: tailored plan', '- **Plan**: <img src=x onerror=alert(1)>');
  check('plano escapado', !renderWorkflowTab(parseState(evilState)).includes('<img src=x'));
  setDashboardData(dash);
  setLangForTest('pt');
}

// ---- linhas de dependência do Workflow ----
section('workflow: linhas de dependência');
{
  const { wfVisibleEdges, wfEdges, wfRoundedPath, renderLangSelector } = sandbox;
  const raw = wfEdges();
  const reach = (edges, from) => { const adj = {}; for (const [a, b] of edges) (adj[a] = adj[a] || []).push(b);
    const seen = new Set(), st = [...(adj[from] || [])]; while (st.length) { const x = st.pop(); if (seen.has(x)) continue; seen.add(x); st.push(...(adj[x] || [])); } return seen; };
  const g = buildScopeGrid();
  let endpointsOk = true, reachOk = true, minimalOk = true, total = 0;
  for (const scope of Object.keys(g)) {
    const grid = g[scope];
    const vis = wfVisibleEdges(grid); total += vis.length;
    const runs = s => grid[s] === 'EXECUTE';
    if (vis.some(([a, b]) => !runs(a) || !runs(b))) endpointsOk = false;
    for (const s of Object.keys(grid).filter(runs)) {
      const want = [...reach(raw, s)].filter(runs).sort().join();
      const got = [...reach(vis, s)].sort().join();
      if (want !== got) reachOk = false;
    }
    for (const [a, b] of vis) if (reach(vis.filter(e => !(e[0] === a && e[1] === b)), a).has(b)) minimalOk = false;
  }
  check('só liga stages que executam', endpointsOk);
  check('stages puladas viram ponte (alcance preservado)', reachOk);
  check('sem atalhos redundantes (redução transitiva)', minimalOk && total > 0);
  const p = wfRoundedPath([[0, 0], [10, 0], [10, 20], [30, 20]]);
  check('caminho ortogonal com cantos arredondados', p.startsWith('M0,0') && p.includes(' Q') && p.endsWith('L30,20'));
  const wf = renderWorkflowTab(parseState(""));
  check('colunas com data-phase', wf.includes('data-phase="initialization"') && wf.includes('data-phase="operation"'));
  check('cards focáveis', wf.includes('tabindex="0"'));
  check('dica de hover traduzida', ['pt', 'en', 'es'].every(l => I18N[l].wfHover && I18N[l].wfLegEdge && I18N[l].themeToLight && I18N[l].themeToDark));
  check('seletor de tema', renderLangSelector().includes('class="theme-btn"') && renderLangSelector().includes('data-act="setTheme"') && renderLangSelector().includes('[&quot;light&quot;]'));
}

// ---- extensão: dashboard v1 (aidlc-docs/) ----
section('extensão: dashboard v1');
{
  const v1 = fs.readFileSync(path.join(ROOT, 'aidlc-v1-dashboard.html'), 'utf8');
  const media = path.join(ROOT, 'aidlc-dashboard-extension', 'media', 'aidlc-v1-dashboard.html');
  check('media/ tem a mesma cópia do v1 (rode extract-assets.js)', fs.existsSync(media) && fs.readFileSync(media, 'utf8') === v1);
  check('v1 tem um único <script> inline (a extensão aplica o nonce nele)', (v1.match(/<script>/g) || []).length === 1 && !/<script\s+src=/.test(v1));
  check('v1 sem handlers inline (a CSP da webview não os permite)', !/\son[a-z]+="/.test(v1));
  check('v1 recebe arquivos e tokens do host', v1.includes('acquireVsCodeApi') && v1.includes('"v1files"') && v1.includes('type === "tokens"'));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'aidlc-dashboard-extension', 'package.json'), 'utf8'));
  const cmds = pkg.contributes.commands.map(c => c.command);
  check('comandos open / openV1 / openV2', ['aidlcDashboard.open', 'aidlcDashboard.openV1', 'aidlcDashboard.openV2'].every(c => cmds.includes(c)));
  check('setting aidlcDashboard.version (auto/v2/v1)', JSON.stringify(pkg.contributes.configuration.properties['aidlcDashboard.version'].enum) === '["auto","v2","v1"]');
}

// ---- segurança: ações sem handler inline e CSP ----
section('segurança: ações sem handler inline e CSP');
{
  const crypto = require('crypto');
  const { act } = sandbox;
  const srcJs = fs.readdirSync(path.join(ROOT, 'src', 'js'))
    .map(n => fs.readFileSync(path.join(ROOT, 'src', 'js', n), 'utf8')).join('\n');
  check('nenhum on*="…" nos renderers de src/js', !/\son(click|change|input|toggle|keydown|submit)="/.test(srcJs));
  check('innerHTML só dentro de setHTML', (srcJs.match(/\.innerHTML\s*=/g) || []).length === 1);
  check('nenhum alert()', !/\balert\(/.test(srcJs));
  const meta = (html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
  check('dashboard.html tem CSP sem unsafe-inline em script-src',
    meta.includes("default-src 'none'") && /script-src 'sha256-/.test(meta) && !/script-src[^;]*unsafe-inline/.test(meta));
  const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(m => `'sha256-${crypto.createHash('sha256').update(m[1], 'utf8').digest('base64')}'`);
  check('cada <script> do dashboard.html tem seu hash na CSP', hashes.length > 20 && hashes.every(h => meta.includes(h)));
  const a = act('kbOpen', 'aidlc-architect-agent', "x'\"><img src=x onerror=alert(1)>.md");
  check('act() escapa os argumentos', !a.includes('<img') && a.startsWith('data-act="kbOpen" data-args="'));
  const ext = fs.readFileSync(path.join(ROOT, 'aidlc-dashboard-extension', 'src', 'extension.ts'), 'utf8');
  check('webview v2 sem unsafe-inline em script-src', /script-src \$\{webview\.cspSource\};/.test(ext));
  const srv = fs.readFileSync(path.join(ROOT, 'web', 'server.js'), 'utf8');
  check('servidor web envia CSP sem script inline', srv.includes("script-src 'self'") && srv.includes("'Content-Security-Policy'"));
  const v1html = fs.readFileSync(path.join(ROOT, 'aidlc-v1-dashboard.html'), 'utf8');
  const v1Meta = (v1html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
  const v1Hash = [...v1html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${crypto.createHash('sha256').update(m[1], 'utf8').digest('base64')}'`);
  check('v1: CSP com o hash atual do script (rode node build.js)', v1Hash.length === 1 && v1Meta.includes(v1Hash[0]) && !/script-src[^;]*unsafe-inline/.test(v1Meta));
}

// ---- configurações do trabalho: valor do state não escapa do atributo class ----
{
  const { renderWorkSettings } = sandbox;
  const ws = renderWorkSettings({ settings: { guardPolicy: { value: 'strict" onmouseover="alert(1)' } } });
  check('Guard Policy vira classe segura', ws.includes('class="wf-set guard-strictonmouseoveralert1"') && !ws.includes('onmouseover="'));
  const ws2 = renderWorkSettings({ settings: { guardPolicy: { value: 'Strict' } } });
  check('Guard Policy Strict mantém a classe guard-strict', ws2.includes('class="wf-set guard-strict"'));
}

// ---- resumo ----
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
