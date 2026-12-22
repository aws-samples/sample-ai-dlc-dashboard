// PART 7: Tab renderers - Sensors & Knowledge
function renderSensorsTab(graph) {
  if (!graph || !graph.stages) return `<div class="empty-state">${t('sNone')}</div>`;
  let html = '';
  for (const stage of graph.stages) {
    if (!stage.sensor_firings || stage.sensor_firings.length === 0) continue;
    const passed = stage.sensor_firings.filter(s => s.result === 'passed').length;
    const failed = stage.sensor_firings.filter(s => s.result === 'failed').length;
    html += `<div class="card"><div class="card-header"><h3 style="margin:0">${esc(WF_STAGE_LABEL[stage.stage_slug] || stage.stage_slug)}</h3><span class="badge badge-green">${passed}✓</span>&nbsp;<span class="badge badge-red">${failed}✗</span></div>`;
    for (const sensor of stage.sensor_firings) {
      html += `
        <div class="sensor-row ${sensor.result === 'passed' ? 'passed' : 'failed'}">
          <span class="sensor-dot ${sensor.result === 'passed' ? 'passed' : 'failed'}"></span>
          <span>${esc(sensor.id)}</span>
          <span style="margin-left:auto;font-size:0.7rem;color:var(--text-muted)">${formatTime(sensor.ts)}</span>
        </div>`;
    }
    html += '</div>';
  }
  return html || `<div class="empty-state">${t('sNoneFired')}</div>`;
}

function renderKnowledgeTab(data, state) {
  let html = `<div class="card"><h2>${t('kProject')}</h2>`;
  html += `<div class="knowledge-item"><strong>${t('kType')}:</strong> ${esc(state.projectType || '—')}</div>`;
  html += `<div class="knowledge-item"><strong>${t('kScope')}:</strong> ${esc(state.scope || '—')}</div>`;
  html += `<div class="knowledge-item"><strong>${t('stDepth')}:</strong> ${esc(state.depth || '—')}</div>`;
  html += `<div class="knowledge-item"><strong>${t('kTestStrategy')}:</strong> ${esc(state.testStrategy || '—')}</div>`;
  html += '</div>';

  // Parse project memory for learnings
  if (data.projectMemory) {
    html += `<div class="card"><h2>${t('kDecRules')}</h2>`;
    // Extract DECIDED items
    const decided = data.projectMemory.match(/- .+\(learned .+?\)/g) || [];
    const forbidden = data.projectMemory.match(/- NEVER .+/g) || [];
    const mandated = data.projectMemory.match(/- ALWAYS .+/g) || [];

    if (decided.length) {
      html += `<h3 style="margin-top:12px">${t('kDecisions')}</h3>`;
      for (const d of decided.slice(0, 8)) {
        // \x3C = '<': same regex, written so JS parsers do not read "<!--" as an HTML comment
        html += `<div class="knowledge-item">${esc(d.replace(/^- /,'').replace(/\x3C!-- .+? -->/g,''))}</div>`;
      }
    }
    if (forbidden.length) {
      html += `<h3 style="margin-top:12px;color:var(--red)">${t('kForbidden')}</h3>`;
      for (const f of forbidden.slice(0, 5)) {
        const text = f.replace(/^- NEVER /,'').split(' (affirmed')[0].split(' (learned')[0];
        html += `<div class="knowledge-item" style="border-left:3px solid var(--red);padding-left:10px"><strong>${t('kNever')}:</strong> ${esc(text)}</div>`;
      }
    }
    if (mandated.length) {
      html += `<h3 style="margin-top:12px;color:var(--green)">${t('kMandated')}</h3>`;
      for (const m of mandated.slice(0, 5)) {
        const text = m.replace(/^- ALWAYS /,'').split(' (affirmed')[0].split(' (learned')[0];
        html += `<div class="knowledge-item" style="border-left:3px solid var(--green);padding-left:10px"><strong>${t('kAlways')}:</strong> ${esc(text)}</div>`;
      }
    }
    html += '</div>';
  }

  // Learnings from runtime graph
  const intent = currentIntent();
  if (intent?.graph?.stages) {
    const withLearnings = intent.graph.stages.filter(s => s.learnings_captured && (s.learnings_captured.from_orchestrator > 0 || s.learnings_captured.from_user_addition > 0));
    if (withLearnings.length) {
      html += `<div class="card"><h2>${t('kLearnCaptured')}</h2>`;
      for (const s of withLearnings) {
        const total = num(s.learnings_captured.from_orchestrator) + num(s.learnings_captured.from_user_addition);
        html += `<div class="knowledge-item"><strong>${esc(WF_STAGE_LABEL[s.stage_slug] || s.stage_slug)}:</strong> ${tf('kLearnLine',{total, o:num(s.learnings_captured.from_orchestrator), u:num(s.learnings_captured.from_user_addition)})}</div>`;
      }
      html += '</div>';
    }
  }

  return html;
}
