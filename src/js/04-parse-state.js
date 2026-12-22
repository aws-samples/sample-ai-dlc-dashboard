// PART 4: State parsing helpers
function parseState(stateMarkdown) {
  if (!stateMarkdown) return {};
  const s = {};
  // Lê "- **Key**: value" só na mesma linha: um campo vazio (ex.: "**Worktree Path**:")
  // não pode roubar o valor da linha seguinte.
  const getVal = (key) => {
    // as chaves são nomes fixos de campo; escapa mesmo assim para o RegExp nunca ver metacaracteres
    const k = String(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(`\\*\\*${k}\\*\\*:[ \\t]*([^\\n]*)`);
    const m = stateMarkdown.match(rx);
    return m ? m[1].trim() : '';
  };
  // "off (from scope feature)" -> { value: 'off', source: 'from scope feature' }
  const getSetting = (key) => {
    const raw = getVal(key);
    if (!raw) return null;
    const m = raw.match(/^([^()]*?)\s*(?:\(([^)]*)\))?\s*$/);
    return { value: (m ? m[1] : raw).trim(), source: (m && m[2] ? m[2] : '').trim() };
  };
  s.project = getVal('Project');
  s.projectType = getVal('Project Type');
  s.scope = getVal('Scope');
  s.startDate = getVal('Start Date');
  s.activeAgent = getVal('Active Agent');
  s.depth = getVal('Depth');
  s.testStrategy = getVal('Test Strategy');
  s.totalStages = getVal('Total Stages');
  s.completed = getVal('Completed');
  s.inProgress = getVal('In Progress');
  s.currentPhase = getVal('Lifecycle Phase');
  s.currentStage = getVal('Current Stage');
  s.nextStage = getVal('Next Stage');
  s.status = getVal('Status');
  s.lastUpdated = getVal('Last Updated');
  s.lastCompletedStage = getVal('Last Completed Stage');
  s.nextAction = getVal('Next Action');
  // Campos por trabalho da v2.6+ (State Version 8). Ausentes em estados antigos.
  s.stateVersion = getVal('State Version');
  s.plan = getVal('Plan');
  s.projectTypeSource = getVal('Project Type Source');
  s.settings = {};
  for (const [k, label] of [['guardPolicy', 'Guard Policy'], ['planApproval', 'Plan Approval'], ['collaborators', 'Collaborators'],
    ['sensors', 'Sensors'], ['learnings', 'Learnings'], ['summaryConfirmation', 'Summary Confirmation'],
    ['guardsOff', 'Guards Off'], ['guardsOn', 'Guards On'], ['changeControl', 'Change Control']]) {
    const v = getSetting(label);
    if (v && v.value) s.settings[k] = v;
  }
  s.constructionIteration = getVal('Construction Iteration');
  s.constructionExecution = getVal('Construction Execution');
  s.unitOwnership = getVal('Unit Ownership');
  s.autonomyMode = getVal('Construction Autonomy Mode');
  s.revisionCount = getVal('Revision Count');
  // Unit-major: o engine deixa "Current Stage" na primeira stage por unit (3.1) até
  // todas as units passarem; onde o trabalho está de fato fica nestes campos de runtime
  // (cache do último UNIT_STARTED/PAUSED/RESUMED do audit; somem no UNIT_COMPLETED).
  s.activeUnit = getVal('Active Unit');
  s.unitStage = getVal('Unit Stage');
  s.unitState = getVal('Unit State');
  s.unitPauseReason = getVal('Unit Pause Reason');
  s.unitNextAction = getVal('Unit Next Action');

  // Parse phase progress
  s.phases = {};
  const phaseRx = /- \*\*(\w+)\*\*: (\w+)/g;
  let pm;
  const phaseSection = stateMarkdown.match(/## Phase Progress[\s\S]*?(?=##|$)/);
  if (phaseSection) {
    while ((pm = phaseRx.exec(phaseSection[0]))) {
      s.phases[pm[1].toLowerCase()] = pm[2];
    }
  }

  // Parse stage progress (checkboxes) — aceita —, – ou - como separador
  s.stages = {};
  // Linha: "- [x] slug — EXECUTE" ou "- [ ] slug — SKIP: motivo". O motivo é opcional.
  const stageRx = /- \[(.)\] (\S+) [—–-] (\w+)(?:[ \t]*[:—–-][ \t]*([^\n]*))?/g;
  let sm;
  while ((sm = stageRx.exec(stateMarkdown))) {
    const status = sm[1] === 'x' ? 'done' : sm[1] === '-' ? 'active' : sm[1] === '?' ? 'awaiting' : sm[1] === 'R' ? 'revising' : sm[1] === 'S' ? 'skipped' : 'pending';
    const action = sm[3]; // EXECUTE or SKIP
    s.stages[sm[2]] = { status, action, reason: (sm[4] || '').trim() };
  }
  // Motivos de skip que a v2 grava em "Stages to Skip": "1.2 (market-research), 2.1 (reverse-engineering — greenfield)"
  const skipLine = getVal('Stages to Skip');
  if (skipLine) {
    for (const m of skipLine.matchAll(/\(([a-z0-9-]+)\s*(?:[—–-]\s*([^)]*))?\)/g)) {
      const st = s.stages[m[1]];
      if (st && !st.reason && m[2]) st.reason = m[2].trim();
    }
  }
  return s;
}

function formatDuration(startISO, endISO) {
  if (!startISO || !endISO) return '—';
  const ms = new Date(endISO) - new Date(startISO);
  const mins = Math.floor(ms / 60000);
  const secs = Math.floor((ms % 60000) / 1000);
  if (mins > 60) return `${Math.floor(mins/60)}h ${mins%60}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleTimeString(LOCALES[lang] || 'en-US', { hour:'2-digit', minute:'2-digit' });
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString(LOCALES[lang] || 'en-US', { day:'2-digit', month:'2-digit', year:'numeric' });
}
