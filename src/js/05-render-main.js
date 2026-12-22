// PART 5: Render functions
function renderLoadScreen() {
  return `
    <div class="load-area">
      ${renderLangSelector()}
      <div class="header-logo">🔬</div>
      <h1>AI-DLC Dashboard</h1>
      <p class="load-desc">${t('loadDesc')}</p>
      <button class="load-btn" ${act('openFolder')}>${t('openBtn')}</button>
      <p style="color:var(--text-muted);font-size:0.75rem;margin-top:8px;">${t('compatNote')}</p>
    </div>
  `;
}

function renderDashboard(data) {
  if (data.errorKey === 'notAidlc') {
    return `
      <div class="load-area">
        ${renderLangSelector()}
        <div class="header-logo">🔎</div>
        <h1>${t('naTitle')}</h1>
        <p class="load-desc">${t('naDesc')}</p>
        <button class="load-btn" ${act('openFolder')}>${t('openBtn')}</button>
      </div>`;
  }
  if (data.error) return `<div class="empty-state"><h2>${t('errTitle')}</h2><p>${esc(data.error)}</p></div>`;
  if (!data.intents.length) return `<div class="empty-state"><h2>${t('noWf')}</h2><p>${t('noWfDesc')}</p></div>`;

  const intent = currentIntent();
  // aidlc-state.md + progresso por unit do audit (23-units-bolts.js)
  const state = typeof intentState === 'function' ? intentState(intent) : parseState(intent.state);
  const graph = intent.graph;

  // Seletor de intent (aparece quando há mais de uma execução)
  let intentSelector = '';
  if (data.intents.length > 1) {
    intentSelector = '<div class="intent-bar">';
    for (const it of data.intents) {
      const isSel = it.dirName === intent.dirName;
      const stBadge = it.status === 'in-flight' ? '●' : it.status === 'completed' ? '✓' : '○';
      intentSelector += `<button class="intent-chip ${isSel ? 'selected' : ''}" ${act('selectIntent', it.dirName)}>${stBadge} ${esc(it.slug)}<small>${esc(it.dirName.split('-')[0])} · ${esc(it.scope)}</small></button>`;
    }
    intentSelector += '</div>';
  }

  // Progresso ciente do escopo: conta apenas stages com ação EXECUTE no plano
  // (os SKIP do escopo saem do denominador). Fonte: checkboxes do aidlc-state.md,
  // que o engine atualiza em tempo real — o runtime-graph fica como fallback.
  const stageEntries = Object.values(state.stages || {});
  const planned = stageEntries.filter(s => s.action === 'EXECUTE');
  let completedStages, totalStages;
  if (planned.length) {
    completedStages = planned.filter(s => s.status === 'done').length;
    totalStages = planned.length;
  } else {
    completedStages = graph ? graph.stages.filter(s => s.outcome === 'approved').length : 0;
    totalStages = parseInt(state.totalStages) || 25;
  }
  // Unit-major: uma stage por unit ainda aberta conta pela fração de units que já passaram,
  // senão a barra fica parada a Construction inteira. O contador "x/y" segue inteiro.
  let partial = 0;
  if (planned.length && state.unitProgress) {
    for (const [slug, p] of Object.entries(state.unitProgress)) {
      if (p.total && state.stages[slug] && state.stages[slug].status !== 'done') partial += p.done / p.total;
    }
  }
  const progress = totalStages ? Math.min(100, Math.round(((completedStages + partial) / totalStages) * 100)) : 0;
  // Unit-major: "Current Stage" fica em 3.1; a stage e a unit de verdade vêm do runtime
  const unitNow = state.activeUnit && state.unitStage;
  const curStage = unitNow ? state.unitStage : state.currentStage;
  const curSub = unitNow
    ? `<div class="stat-sub">${esc(state.activeUnit)}${/paused/i.test(state.unitState || '') ? ` · ⏸ ${esc(t('ubSt_paused'))}` : ''}</div>`
    : '';

  return `
    <div class="header">
      <span class="header-logo">🔬</span>
      <div>
        <h1>AI-DLC Dashboard</h1>
        <span class="header-subtitle">${esc(intent.slug || 'Workflow')} · ${esc(state.scope || '')} · ${t('clone')}: ${esc(data.cloneId || '—')}</span>
      </div>
      <div style="margin-left:auto;display:flex;align-items:center;gap:10px;">
        ${renderLangSelector()}
        ${renderStatusBadge(state.status || intent.status)}
      </div>
    </div>

    ${intentSelector}

    <div class="stat-grid" style="margin-bottom:16px;">
      <div class="stat-box">
        <div class="stat-value">${completedStages}/${totalStages}</div>
        <div class="stat-label">${t('stStagesDone')}</div>
      </div>
      <div class="stat-box">
        <div class="stat-value" style="color:var(--yellow)">${esc(curStage || '—')}</div>${curSub}
        <div class="stat-label">${t('stCurrentStage')}</div>
      </div>
      <div class="stat-box">
        <div class="stat-value" style="color:var(--purple);font-size:1rem;">${state.activeAgent ? esc(state.activeAgent.replace('aidlc-','').replace('-agent','')) : '—'}</div>
        <div class="stat-label">${t('stActiveAgent')}</div>
      </div>
      <div class="stat-box">
        <div class="stat-value" style="color:var(--green)">${esc(state.depth || '—')}</div>
        <div class="stat-label">${t('stDepth')}</div>
      </div>
      <div class="stat-box">
        <div class="stat-value" style="color:var(--blue);font-size:1rem;">${esc(state.testStrategy || '—')}</div>
        <div class="stat-label">${t('kTestStrategy')}</div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>${t('overallProgress')}</h2>
        <span style="font-size:0.85rem;color:var(--accent)">${progress}%</span>
      </div>
      <div class="progress-bar-container">
        <div class="progress-bar" style="width:${progress}%"></div>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:0.75rem;color:var(--text-muted)">
        <span>${t('lblStart')}: ${formatDate(state.startDate)}</span>
        <span>${t('lblUpdated')}: ${formatTime(state.lastUpdated)}</span>
      </div>
    </div>

    <div class="refresh-bar">
      <span id="refresh-indicator" class="refresh-indicator">${t('updatedAt')} ${new Date().toLocaleTimeString(LOCALES[lang] || 'en-US')}</span>
      <button id="auto-refresh-btn" class="refresh-btn ${autoRefreshEnabled ? '' : 'paused'}" ${act('toggleAutoRefresh')}>${autoRefreshEnabled ? t('btnPause') : t('btnResume')}</button>
      <button class="refresh-btn" ${act('refreshData')}>${t('btnRefresh')}</button>
    </div>

    <div class="tab-bar" role="tablist">
      <button class="tab-btn active" data-tab="workflow" role="tab" aria-selected="true" ${act('switchTab', 'workflow')}>${t('tabWorkflow')}</button>
      <button class="tab-btn" data-tab="phases" role="tab" aria-selected="false" ${act('switchTab', 'phases')}>${t('tabPhases')}</button>
      <button class="tab-btn" data-tab="stages" role="tab" aria-selected="false" ${act('switchTab', 'stages')}>${t('tabStages')}</button>
      <button class="tab-btn" data-tab="files" role="tab" aria-selected="false" ${act('switchTab', 'files')}>${t('tabFiles')}</button>
      <button class="tab-btn" data-tab="sensors" role="tab" aria-selected="false" ${act('switchTab', 'sensors')} hidden>${t('tabSensors')}</button>
      <button class="tab-btn" data-tab="knowledge" role="tab" aria-selected="false" ${act('switchTab', 'knowledge')}>${t('tabKnowledge')}</button>
      <button class="tab-btn" data-tab="experts" role="tab" aria-selected="false" ${act('switchTab', 'experts')}>${t('tabExperts')}</button>
      <button class="tab-btn" data-tab="audit" role="tab" aria-selected="false" ${act('switchTab', 'audit')}>${t('tabAudit')}</button>
      <button class="tab-btn" data-tab="tokens" role="tab" aria-selected="false" ${act('switchTab', 'tokens')}>${t('tabTokens')}</button>
      <button class="tab-btn" data-tab="help" role="tab" aria-selected="false" ${act('switchTab', 'help')}>${t('tabHelp')}</button>
    </div>

    <div id="tab-workflow" class="tab-content active" role="tabpanel">${safeRender(renderWorkflowTab, state)}</div>
    <div id="tab-phases" class="tab-content" role="tabpanel">${safeRender(renderPhasesTab, state, graph)}</div>
    <div id="tab-stages" class="tab-content" role="tabpanel">${safeRender(renderStagesTab, state, graph)}</div>
    <div id="tab-files" class="tab-content" role="tabpanel">${safeRender(renderFilesTab)}</div>
    <div id="tab-sensors" class="tab-content" role="tabpanel">${safeRender(renderSensorsTab, graph)}</div>
    <div id="tab-knowledge" class="tab-content" role="tabpanel">${safeRender(renderKnowledgeTab, data, state)}</div>
    <div id="tab-experts" class="tab-content" role="tabpanel">${safeRender(renderExpertsTab, data)}</div>
    <div id="tab-audit" class="tab-content" role="tabpanel">${safeRender(renderAuditTab, intent)}</div>
    <div id="tab-tokens" class="tab-content" role="tabpanel">${safeRender(renderTokensTab)}</div>
    <div id="tab-help" class="tab-content" role="tabpanel">${safeRender(renderHelpTab)}</div>

    <footer class="app-footer">AIDLC Dashboard v${APP_VERSION}</footer>
  `;
}

function renderStatusBadge(status) {
  const map = {
    'in-flight': [t('badgeRunning'),'badge-yellow'],
    'Running': [t('badgeRunning'),'badge-yellow'],
    'completed': [t('badgeCompleted'),'badge-green'],
    'paused': [t('badgePaused'),'badge-blue'],
    'failed': [t('badgeFailed'),'badge-red']
  };
  const [label, cls] = map[status] || [t('badgeUnknown'),'badge-purple'];
  return `<span class="badge ${cls}">● ${label}</span>`;
}
