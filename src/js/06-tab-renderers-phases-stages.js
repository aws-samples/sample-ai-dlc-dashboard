// PART 6: Tab renderers - Phases & Stages
function renderPhasesTab(state, graph) {
  let html = '<ul class="phase-list">';
  for (const phase of PHASES) {
    const phaseStatus = state.phases?.[phase.id] || 'Pending';
    let iconClass = 'pending', icon = '○';
    if (phaseStatus === 'Verified') { iconClass = 'done'; icon = '✓'; }
    else if (phaseStatus === 'Active') { iconClass = 'active'; icon = '▶'; }
    else if (phaseStatus === 'Skipped') { iconClass = 'skipped'; icon = '⊘'; }

    const statusLabel = { Verified:t('phDone'), Active:t('phActive'), Pending:t('phPending'), Skipped:t('phSkipped') }[phaseStatus] || phaseStatus;
    const stageCount = phase.stages.length;
    const doneCount = phase.stages.filter(s => state.stages?.[s]?.status === 'done').length;

    html += `
      <li class="phase-item" ${act('showPhaseInfo', null, phase.id)}>
        <div class="phase-icon ${esc(iconClass)}">${icon}</div>
        <div class="phase-name">${phaseLabel(phase.id)}<br><small style="color:var(--text-muted)">${doneCount}/${stageCount} stages</small></div>
        <div class="phase-status">${statusLabel}</div>
        <button class="info-btn" ${act('showPhaseInfo', '$event', phase.id)} title="${t('phaseDetailsBtn')}">?</button>
      </li>`;
  }
  html += '</ul>';
  return html;
}

function renderStagesTab(state, graph) {
  let html = '';
  for (const phase of PHASES) {
    html += `<h3>${phaseLabel(phase.id)}</h3><ul class="stage-list">`;
    for (const slug of phase.stages) {
      const stageState = state.stages?.[slug];
      const status = stageState?.status || 'pending';
      const action = stageState?.action || 'EXECUTE';
      const info = STAGE_INFO[slug] || {};

      // Find in graph for timing
      const graphEntry = graph?.stages?.find(s => s.stage_slug === slug);
      const duration = graphEntry ? formatDuration(graphEntry.started_at, graphEntry.completed_at) : '';
      const agent = graphEntry?.agent || info.agent || '';

      let statusClass = status;
      if (action === 'SKIP' && status === 'pending') statusClass = 'skipped';

      html += `
        <li class="stage-item ${esc(statusClass)}" ${act('showStageInfo', null, slug)} style="cursor:pointer">
          <span class="stage-dot ${esc(statusClass)}"></span>
          <span class="stage-slug">
            <strong>${esc(slug)}</strong><br>
            <small style="color:var(--text-muted)">${stageDesc(slug)}</small>
          </span>
          <span class="stage-agent">${esc(agent.replace('aidlc-','').replace('-agent',''))}</span>
          <span class="stage-time">${duration}</span>
          <button class="info-btn" ${act('showStageInfo', '$event', slug)} title="${t('stageDetailsBtn')}" aria-label="${t('stageDetailsBtn')}: ${slug}">?</button>
        </li>`;
    }
    html += '</ul>';
  }
  return html;
}
