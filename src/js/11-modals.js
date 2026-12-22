// PART 8.5: Modals - detalhes de fases e stages
const PHASE_DETAILS = {
  initialization: {
    pt: 'Prepara o terreno: cria a estrutura de pastas do AIDLC no workspace, detecta linguagens/frameworks/build system do projeto e inicializa o arquivo de estado com o escopo escolhido. Roda automaticamente em segundos, sem gates de aprovação.',
    en: 'Lays the groundwork: creates the AIDLC folder structure in the workspace, detects the project\'s languages/frameworks/build system and initializes the state file with the chosen scope. Runs automatically in seconds, no approval gates.',
    es: 'Prepara el terreno: crea la estructura de carpetas de AIDLC en el workspace, detecta lenguajes/frameworks/build system del proyecto e inicializa el archivo de estado con el scope elegido. Corre automáticamente en segundos, sin gates de aprobación.'
  },
  ideation: {
    pt: 'Responde "o que vamos construir e por quê?": captura a intenção, pesquisa mercado, avalia viabilidade técnica e de negócio, define escopo e time, e cria mockups iniciais. É pulada em escopos enxutos (workshop, bugfix) onde a intenção já chega pronta — por exemplo, um ticket de Jira detalhado.',
    en: 'Answers "what are we building and why?": captures intent, researches the market, assesses technical and business feasibility, defines scope and team, and creates initial mockups. Skipped in lean scopes (workshop, bugfix) where the intent arrives pre-defined — e.g. a detailed Jira ticket.',
    es: 'Responde "¿qué vamos a construir y por qué?": captura la intención, investiga el mercado, evalúa viabilidad técnica y de negocio, define scope y equipo, y crea mockups iniciales. Se omite en scopes ligeros (workshop, bugfix) donde la intención ya llega lista — por ejemplo, un ticket de Jira detallado.'
  },
  inception: {
    pt: 'Transforma a intenção em plano executável: engenharia reversa do código existente (brownfield), descobre e afirma as práticas do time, analisa requisitos, escreve user stories com critérios BDD, faz o design de domínio (Domain Design), gera unidades (Bolts), define contratos entre elas (Contract Design) e planeja a entrega. 9 stages, cada uma com gate de aprovação.',
    en: 'Turns intent into an executable plan: reverse-engineers existing code (brownfield), discovers and affirms team practices, analyzes requirements, writes user stories with BDD criteria, does domain design, generates units (Bolts), defines contracts between them (Contract Design) and plans delivery. 9 stages, each with an approval gate.',
    es: 'Transforma la intención en un plan ejecutable: ingeniería inversa del código existente (brownfield), descubre y afirma las prácticas del equipo, analiza requisitos, escribe user stories con criterios BDD, hace el diseño de dominio (Domain Design), genera unidades (Bolts), define contratos entre ellas (Contract Design) y planifica la entrega. 9 stages, cada una con gate de aprobación.'
  },
  construction: {
    pt: 'Onde o código nasce: design funcional, requisitos não-funcionais, design de infra, geração de código, build e testes, e pipeline de CI. O walk padrão é stage-major — cada stage roda para todas as unidades antes da próxima; build/test e CI rodam uma vez ao final. O modo swarm (opt-in) roda unidades em paralelo com um referee coordenando.',
    en: 'Where the code is born: functional design, non-functional requirements, infrastructure design, code generation, build and tests, and CI pipeline. The default walk is stage-major — each stage runs for every unit before the next; build/test and CI run once at the end. Swarm mode (opt-in) runs units in parallel with a referee coordinating.',
    es: 'Donde nace el código: diseño funcional, requisitos no funcionales, diseño de infra, generación de código, build y pruebas, y pipeline de CI. El walk por defecto es stage-major — cada stage corre para todas las unidades antes de la siguiente; build/test y CI corren una vez al final. El modo swarm (opt-in) corre unidades en paralelo con un referee coordinando.'
  },
  operation: {
    pt: 'Leva para produção e mantém: pipeline de deployment, provisionamento de ambientes, execução do deploy, observabilidade (monitoramento e alertas), runbooks de incidentes, validação de performance e loop de feedback para otimização.',
    en: 'Ships to production and keeps it running: deployment pipeline, environment provisioning, deploy execution, observability (monitoring and alerts), incident runbooks, performance validation and a feedback loop for optimization.',
    es: 'Lleva a producción y mantiene: pipeline de deployment, aprovisionamiento de ambientes, ejecución del deploy, observabilidad (monitoreo y alertas), runbooks de incidentes, validación de performance y loop de feedback para optimización.'
  }
};

function closeModal() {
  setHTML(document.getElementById('modal-root'), '');
}

function openModal(innerHtml) {
  setHTML(document.getElementById('modal-root'), `
    <div class="modal-overlay" ${act('closeModal')} data-self="1">
      <div class="modal-box" role="dialog" aria-modal="true" tabindex="-1">${innerHtml}</div>
    </div>`);
  const box = document.querySelector('.modal-box');
  if (box && box.focus) box.focus();
}

document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

function showPhaseInfo(ev, phaseId) {
  if (ev) ev.stopPropagation();
  const phase = PHASES.find(p => p.id === phaseId);
  if (!phase) return;
  const intent = currentIntent();
  const state = intent ? intentState(intent) : parseState(null);
  const graph = intent?.graph;
  const phaseStatus = state.phases?.[phaseId] || 'Pending';
  const statusLabel = { Verified:t('phDone'), Active:t('phActive'), Pending:t('phPending'), Skipped:t('phSkipped') }[phaseStatus] || phaseStatus;

  let stagesHtml = '<ul class="stage-list">';
  for (const slug of phase.stages) {
    const st = state.stages?.[slug];
    const status = st?.status || 'pending';
    const action = st?.action || 'EXECUTE';
    let statusClass = status;
    if (action === 'SKIP' && status === 'pending') statusClass = 'skipped';
    const g = graph?.stages?.find(s => s.stage_slug === slug);
    const duration = g ? formatDuration(g.started_at, g.completed_at) : '';
    const agent = esc((g?.agent || STAGE_INFO[slug]?.agent || '').replace('aidlc-','').replace('-agent',''));
    const executedInfo = g
      ? `${agent} · ${duration}${g.outcome === 'approved' ? ' · ' + t('mApprovedShort') : g.outcome === 'pending' ? ' · ' + t('mInProgress') : ''}`
      : (action === 'SKIP' ? t('mSkippedScope') : t('mNotStarted'));
    stagesHtml += `
      <li class="stage-item ${esc(statusClass)}" ${act('showStageInfo', null, slug)} style="cursor:pointer">
        <span class="stage-dot ${esc(statusClass)}"></span>
        <span class="stage-slug"><strong>${esc(slug)}</strong><br>
          <small style="color:var(--text-muted)">${executedInfo}</small></span>
        <button class="info-btn" ${act('showStageInfo', '$event', slug)}>?</button>
      </li>`;
  }
  stagesHtml += '</ul>';

  openModal(`
    <div class="modal-header">
      <h2 style="margin:0">${phaseLabel(phaseId)}</h2>
      <button class="modal-close" ${act('closeModal')}>✕</button>
    </div>
    <div class="modal-section"><span class="badge badge-blue">${statusLabel}</span></div>
    <div class="modal-section"><h4>${t('mWhatPhase')}</h4><p>${phaseDetail(phaseId)}</p></div>
    <div class="modal-section"><h4>${t('mStagesClick')}</h4>${stagesHtml}</div>
  `);
}

function showStageInfo(ev, slug) {
  if (ev) ev.stopPropagation();
  const info = STAGE_INFO[slug] || {};
  const intent = currentIntent();
  const state = intent ? intentState(intent) : parseState(null);
  const graph = intent?.graph;
  const st = state.stages?.[slug];
  const g = graph?.stages?.find(s => s.stage_slug === slug);

  const statusMap = { done:[t('stDone'),'badge-green'], active:[t('stActive'),'badge-yellow'], awaiting:[t('stAwaiting'),'badge-blue'], revising:[t('stRevising'),'badge-red'], skipped:[t('stSkipped'),'badge-purple'], pending:[t('stPending'),'badge-purple'] };
  let status = st?.status || 'pending';
  if (st?.action === 'SKIP' && status === 'pending') status = 'skipped';
  const [statusLabel, statusCls] = statusMap[status] || statusMap.pending;

  let execHtml = '';
  if (g) {
    const passed = (g.sensor_firings||[]).filter(s=>s.result==='passed').length;
    const failed = (g.sensor_firings||[]).filter(s=>s.result==='failed').length;
    execHtml += `<div class="modal-section"><h4>${t('mExec')}</h4><ul>
      <li><strong>${t('mAgent')}:</strong> ${esc(g.agent || '—')}</li>
      <li><strong>${t('mStart')}:</strong> ${formatTime(g.started_at)} — ${formatDate(g.started_at)}</li>
      <li><strong>${t('mDuration')}:</strong> ${g.completed_at ? formatDuration(g.started_at, g.completed_at) : t('mInProgress')}</li>
      <li><strong>${t('mResult')}:</strong> ${g.outcome === 'approved' ? t('mApproved') : esc(g.outcome)}</li>
      ${(passed+failed) ? `<li><strong>${t('mSensors')}:</strong> ${tf('mSensorsLine',{p:passed,f:failed})}</li>` : ''}
    </ul></div>`;
    if (g.memory_breakdown) {
      const mb = g.memory_breakdown;
      execHtml += `<div class="modal-section"><h4>${t('mMemory')}</h4><ul>
        <li>${num(mb.interpretations)} ${t('mInterp')}</li>
        <li>${num(mb.deviations)} ${t('mDeviations')}</li>
        <li>${num(mb.tradeoffs)} ${t('mTradeoffs')}</li>
        <li>${num(mb.open_questions)} ${t('mOpenQ')}</li>
      </ul></div>`;
    }
    if (g.learnings_captured && (g.learnings_captured.from_orchestrator + g.learnings_captured.from_user_addition) > 0) {
      execHtml += `<div class="modal-section"><h4>${t('mLearnings')}</h4><p>${tf('mLearningsLine',{o:num(g.learnings_captured.from_orchestrator), u:num(g.learnings_captured.from_user_addition)})}</p></div>`;
    }
  } else if (status === 'skipped') {
    execHtml = `<div class="modal-section"><h4>${t('mExec')}</h4><p>${tf('mSkippedLong',{scope: esc(state.scope || '')})}</p></div>`;
  } else {
    execHtml = `<div class="modal-section"><h4>${t('mExec')}</h4><p>${t('mNotStartedLong')}</p></div>`;
  }

  openModal(`
    <div class="modal-header">
      <h2 style="margin:0">${esc(slug)}</h2>
      <button class="modal-close" ${act('closeModal')}>✕</button>
    </div>
    <div class="modal-section"><span class="badge ${esc(statusCls)}">${statusLabel}</span></div>
    <div class="modal-section"><h4>${t('mWhatStage')}</h4><p>${stageDesc(slug) || t('noDesc')}</p></div>
    <div class="modal-section"><h4>${t('mAgentResp')}</h4><p>${info.agent || '—'}</p></div>
    ${execHtml}
  `);
}
