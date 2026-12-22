// PART 8: Tab renderers - Audit & Help
function renderAuditTab(intent) {
  if (!intent.audit || !intent.audit.length) return `<div class="empty-state">${t('aNone')}</div>`;

  // Parse audit events: captura TODOS os pares "**Campo**: valor" de cada seção,
  // não só o Event/Timestamp — é onde vivem as decisões, rationale e mensagens.
  const events = [];
  for (const auditFile of intent.audit) {
    const sections = auditFile.content.split('---').filter(s => s.trim());
    for (const section of sections) {
      const fields = {};
      const fieldRx = /\*\*([\w ]+)\*\*:\s*(.+)/g;
      let fm;
      while ((fm = fieldRx.exec(section))) fields[fm[1].trim().toLowerCase()] = fm[2].trim();
      if (fields.timestamp && fields.event) {
        events.push({ ts: fields.timestamp, event: fields.event, fields });
      }
    }
  }
  if (!events.length) return `<div class="empty-state">${t('aNone')}</div>`;
  events.sort((a, b) => (a.ts || '').localeCompare(b.ts || ''));

  // Card de destaque: só as decisões (o que o usuário quer ler primeiro)
  const decisions = events.filter(e => e.event === 'DECISION_RECORDED' && e.fields.decision);
  let html = '';
  if (decisions.length) {
    html += `<div class="card"><h2>📝 ${t('aDecisions')}</h2>`;
    for (const d of decisions) {
      const stage = d.fields.stage ? WF_STAGE_LABEL[d.fields.stage] || d.fields.stage : '';
      html += `
        <div class="audit-decision">
          <div class="audit-decision-head">
            ${stage ? `<span class="badge badge-purple">${esc(stage)}</span>` : ''}
            <span class="audit-decision-ts">${formatTime(d.ts)} · ${formatDate(d.ts)}</span>
          </div>
          <div class="audit-decision-body">${esc(d.fields.decision)}</div>
        </div>`;
    }
    html += '</div>';
  }

  // Timeline completa com o detalhe relevante por tipo de evento
  html += `<div class="card"><h2>${t('aTitle')}</h2><div class="timeline">`;
  const detailFor = (f) => f.decision || f.message || f.details || f.rule || f.request
    || (f.stage ? (WF_STAGE_LABEL[f.stage] || f.stage) : '') || '';
  const recent = events.slice(-40);
  for (const ev of recent) {
    const key = 'ev' + ev.event;
    // A v2.11 tem 115 tipos de evento; os sem tradução viram texto legível
    // ("GUARD_POLICY_SET" -> "Guard policy set") com o código original no tooltip.
    const human = String(ev.event || '').toLowerCase().replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
    const label = (I18N[lang]?.[key] ?? I18N.en?.[key]) || `📋 <span title="${esc(ev.event)}">${esc(human)}</span>`;
    const detail = detailFor(ev.fields);
    html += `
      <div class="timeline-event">
        <div><strong>${label}</strong></div>
        ${detail ? `<div class="timeline-detail">${esc(detail)}</div>` : ''}
        <div class="timeline-ts">${formatTime(ev.ts)} — ${formatDate(ev.ts)}</div>
      </div>`;
  }
  html += '</div></div>';
  return html;
}

function renderHelpTab() {
  const cards = [1,2,3,4,5,6,7,8].map(i =>
    `<div class="help-card"><h4>${t('hC'+i+'t')}</h4><p>${t('hC'+i)}</p></div>`
  ).join('');
  return `
    <div class="card"><h2>${t('hTitle')}</h2>
      <p style="color:var(--text-muted);font-size:0.85rem;margin-bottom:12px">${t('hIntro')}</p>
    </div>

    <div class="help-grid">${cards}</div>

    <div class="card" style="margin-top:12px">
      <h2>${t('hScopes')}</h2>
      <p style="color:var(--text-muted);font-size:0.8rem;margin:4px 0 8px">${t('hScopesNote')}</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px;margin-top:8px">
        ${(() => {
          const grid = typeof buildScopeGrid === 'function' ? buildScopeGrid() : SCOPE_GRID;
          return Object.keys(grid)
            .sort((a, b) => scopeExecCount(a, grid) - scopeExecCount(b, grid))
            .map(s => {
              const n = scopeExecCount(s, grid);
              const g = scopeGateCount(s, grid);
              return `<div class="knowledge-item" style="text-align:center" title="${esc(scopeDesc(s))}"><strong>${esc(s)}</strong><br><small style="color:var(--text-muted)">${n} ${t('wfStagesRun')} · ${g} ${t('wfGates')}</small></div>`;
            }).join('');
        })()}
      </div>
    </div>

    <div class="card" style="margin-top:12px">
      <h2>${t('hCommands')}</h2>
      <div class="knowledge-item"><code>/aidlc --doctor</code> — ${t('hCmd1')}</div>
      <div class="knowledge-item"><code>/aidlc &lt;desc&gt;</code> — ${t('hCmd2')}</div>
      <div class="knowledge-item"><code>/aidlc --status</code> — ${t('hCmd3')}</div>
      <div class="knowledge-item"><code>/aidlc --stage &lt;slug&gt;</code> — ${t('hCmd4')}</div>
      <div class="knowledge-item"><code>/aidlc compose</code> — ${t('hCmd5')}</div>
    </div>

    <p class="app-footer">AIDLC Dashboard v${APP_VERSION}</p>
  `;
}
