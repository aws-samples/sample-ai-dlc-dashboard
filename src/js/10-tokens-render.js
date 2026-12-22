// PART 8.45: Render da aba Tokens
// Recorte: 'intent' (padrão) mostra só as sessões e turnos do intent aberto; 'all' mostra
// a pasta de sessões inteira. Sobrevive ao auto-refresh e à troca de intent.
let tkScope = 'intent';

function setTokenScope(scope) {
  tkScope = scope === 'all' ? 'all' : 'intent';
  const el = document.getElementById('tab-tokens');
  if (el) setHTML(el, renderTokensTab());
}

function tkWhen(iso) {
  return iso ? `${formatDate(iso)} ${formatTime(iso)}` : '';
}

function tkRange(first, last) {
  if (!first && !last) return '';
  if (!first || !last || first === last) return tkWhen(first || last);
  // mesmo dia: "11/12/2026 08:10 → 09:30"; dias diferentes: data nas duas pontas
  return formatDate(first) === formatDate(last)
    ? `${tkWhen(first)} → ${formatTime(last)}`
    : `${tkWhen(first)} → ${tkWhen(last)}`;
}

// Linha que explica o recorte de um card (o que entrou e por quê).
function tkScopeLine(view, intent) {
  if (view.mode === 'legacy') return '';
  if (view.mode === 'all') return `<p class="tk-scope-note">${t('tkScopeAll')}</p>`;
  const from = view.win ? tkWhen(new Date(view.win.a).toISOString()) : '—';
  const to = view.win && isFinite(view.win.b) ? tkWhen(new Date(view.win.b).toISOString()) : t('tkNow');
  const key = view.mode === 'refs' ? 'tkScopeRefs' : 'tkScopeWindow';
  return `<p class="tk-scope-note">${tf(key, { n: view.cited, dir: esc((intent && intent.dirName) || ''), from: esc(from), to: esc(to) })}</p>`;
}

function tkScopeBar(intent) {
  if (!intent) return '';
  const btn = (scope, label) =>
    `<button class="refresh-btn${tkScope === scope ? ' tk-scope-on' : ''}" aria-pressed="${tkScope === scope}" ${act('setTokenScope', scope)}>${label}</button>`;
  return `<div class="tk-scope-bar">
      <span class="tk-scope-lbl">${t('tkScopeLbl')}</span>
      ${btn('intent', esc(tf('tkScopeIntent', { intent: intent.slug || intent.dirName || '' })))}
      ${btn('all', t('tkScopeAllBtn'))}
    </div>`;
}

function tkUnitsTable(units, cols) {
  if (!units || !units.length) return '';
  return `<h3 style="margin-top:14px">${t('tkByUnit')}</h3>
    <table class="cost-table"><thead><tr><th>${t('tkUnit')}</th>${cols.head}</tr></thead><tbody>
    ${units.map(([u, r]) => `<tr><td>${esc(u)}</td>${cols.row(r)}</tr>`).join('')}
    </tbody></table>`;
}

function renderTokensTab() {
  if (!tokenData) {
    return `
      <div class="card" style="text-align:center;padding:32px">
        <h2>${t('tkTitle')}</h2>
        <p style="color:var(--text-muted);font-size:0.85rem;max-width:460px;margin:8px auto 16px">
          ${t('tkDesc')}
        </p>
        <button class="load-btn" ${act('openTokensFolder')}>${t('tkOpenBtn')}</button>
        <div style="text-align:left;max-width:520px;margin:16px auto 0">
          <div class="help-card" style="margin-bottom:8px">
            <h4>${t('tkClaudeHintTitle')}</h4>
            <p>macOS/Linux: <code>~/.claude/projects/&lt;project&gt;/</code><br>
            Windows: <code>C:\Users\&lt;user&gt;\.claude\projects\&lt;project&gt;\</code><br>
            WSL: <code>\\wsl$\&lt;distro&gt;\home\&lt;user&gt;\.claude\projects\</code></p>
          </div>
          <div class="help-card">
            <h4>${t('tkKiroHintTitle')}</h4>
            <p>macOS/Linux: <code>~/.kiro/sessions/</code><br>
            Windows: <code>C:\Users\&lt;user&gt;\.kiro\sessions\</code><br>
            ${t('tkKiroHintNote')}</p>
          </div>
          <p style="color:var(--text-muted);font-size:0.7rem;margin-top:8px">
            ${t('tkMacHint')}
          </p>
        </div>
      </div>`;
  }
  const tk = tokenData;
  let html = '';
  if (!tk.messages && !(tk.kiroSessions || []).length) {
    html += `<div class="empty-state">${t('tkNoneFound')}</div>
      <div style="text-align:center"><button class="refresh-btn" ${act('openTokensFolder')}>${t('tkChangeFolder')}</button></div>`;
    return html;
  }
  const intent = (typeof currentIntent === 'function' && typeof dashboardData !== 'undefined' && dashboardData) ? currentIntent() : null;
  const graph = intent ? intent.graph : null;
  const locate = graph ? tkStageLocator(graph, intent.audit) : null;
  const cView = tkView(tk.sessions, intent, tkScope, 'claude');
  const kView = tkView(tk.kiroSessions, intent, tkScope, 'kiro');
  const sliced = cView.mode !== 'legacy' || kView.mode !== 'legacy';
  if (sliced) html += tkScopeBar(intent);

  // ---- Claude Code ----
  if (tk.messages > 0) {
    // legado: totais agregados como vieram; senão, recalculados só com os turnos do recorte
    const events = cView.mode === 'legacy' ? (tk.events || []) : cView.sessions.flatMap(s => s.events);
    let input = tk.input, output = tk.output, cacheRead = tk.cacheRead, cacheWrite = tk.cacheWrite, byModel = tk.byModel || {};
    if (cView.mode !== 'legacy') {
      input = output = cacheRead = cacheWrite = 0; byModel = {};
      for (const e of events) {
        input += e.i; output += e.o; cacheRead += e.cr; cacheWrite += e.cw;
        const m = byModel[e.model] = byModel[e.model] || { input: 0, output: 0, messages: 0 };
        m.input += e.i; m.output += e.o; m.messages++;
      }
    }
    html += `
    <div class="card"><h2>${t('tkClaudeCard')}</h2>
    ${tkScopeLine(cView, intent)}`;
    if (!cView.sessions.length) {
      html += `<p class="tk-scope-note">${t('tkNoneInIntent')}</p></div>`;
    } else {
      html += `
    <div class="stat-grid" style="margin-bottom:12px">
      <div class="stat-box"><div class="stat-value">${fmtTokens(input)}</div><div class="stat-label">Input</div></div>
      <div class="stat-box"><div class="stat-value" style="color:var(--green)">${fmtTokens(output)}</div><div class="stat-label">Output</div></div>
      <div class="stat-box"><div class="stat-value" style="color:var(--blue)">${fmtTokens(cacheRead)}</div><div class="stat-label">Cache Read</div></div>
      <div class="stat-box"><div class="stat-value" style="color:var(--yellow)">${fmtTokens(cacheWrite)}</div><div class="stat-label">Cache Write</div></div>
    </div>
    <h3>${t('tkByModel')}</h3>`;
      for (const [model, m] of Object.entries(byModel)) {
        html += `<div class="knowledge-item"><strong>${esc(model)}</strong><br>
        <small>${m.messages} ${t('tkMsgs')} · ${fmtTokens(m.input)} in · ${fmtTokens(m.output)} out</small></div>`;
      }
      html += `<h3 style="margin-top:12px">${t('tkBySession')} (${cView.sessions.length})</h3>`;
      for (const s of cView.sessions.slice(0, 20)) {
        html += `<div class="knowledge-item">
        <strong>${esc(String(s.name).substring(0,8))}…</strong> — ${esc(tkRange(s.firstTs, s.lastTs))}<br>
        <small>${s.messages} msgs · ${fmtTokens(s.input)} in · ${fmtTokens(s.output)} out · ${fmtTokens(s.cacheRead)} cache read</small></div>`;
      }
      html += '</div>';

      // Custo estimado por stage (cruza timestamps dos transcripts com o runtime-graph e o audit)
      const costs = computeStageCosts(graph, events, locate);
      if (costs) {
        html += `<div class="card"><h2>${t('tkCostCard')}</h2>
        <p style="color:var(--text-muted);font-size:0.78rem;margin-bottom:10px">${t('tkCostNote')}</p>
        <table class="cost-table"><thead><tr>
          <th>${t('tkStage')}</th><th>msgs</th><th>in</th><th>out</th><th style="text-align:right">USD</th>
        </tr></thead><tbody>`;
        for (const [slug, r] of costs.rows) {
          const name = slug === '__outside' ? `<em>${t('tkOutside')}</em>` : esc(slug);
          html += `<tr><td>${name}</td><td>${r.messages}</td><td>${fmtTokens(r.input)}</td><td>${fmtTokens(r.output)}</td><td style="text-align:right">${fmtMoney(r.cost)}</td></tr>`;
        }
        html += `</tbody><tfoot><tr><td colspan="4"><strong>${t('tkTotal')}</strong></td><td style="text-align:right"><strong>${fmtMoney(costs.total)}</strong></td></tr></tfoot></table>`;
        html += tkUnitsTable(costs.units, {
          head: `<th>msgs</th><th style="text-align:right">USD</th>`,
          row: r => `<td>${r.messages}</td><td style="text-align:right">${fmtMoney(r.cost)}</td>`,
        });
        html += '</div>';
      }
    }
  }

  // ---- Kiro ----
  if ((tk.kiroSessions || []).length) {
    const kEvents = kView.mode === 'legacy' ? (tk.kiroEvents || []) : kView.sessions.flatMap(s => s.events);
    const kCredits = kView.mode === 'legacy' ? (tk.kiroCredits || 0) : kEvents.reduce((a, e) => a + (e.credits || 0), 0);
    html += `
    <div class="card"><h2>${t('tkKiroCard')}</h2>
    <p style="color:var(--text-muted);font-size:0.78rem;margin-bottom:10px">
      ${t('tkKiroNote')}
    </p>
    ${tkScopeLine(kView, intent)}`;
    if (!kView.sessions.length) {
      html += `<p class="tk-scope-note">${t('tkNoneInIntent')}</p>`;
    }
    if (kCredits > 0) {
      html += `<div class="stat-grid" style="margin-bottom:12px">
        <div class="stat-box"><div class="stat-value" style="color:var(--purple)">${kCredits.toFixed(1)}</div><div class="stat-label">${t('tkCreditsTotal')}</div></div>
        <div class="stat-box"><div class="stat-value">${kEvents.length}</div><div class="stat-label">${t('tkTurns')}</div></div>
        <div class="stat-box"><div class="stat-value">${kView.sessions.length}</div><div class="stat-label">${t('tkSessions')}</div></div>
      </div>`;
    }
    for (const s of kView.sessions.slice(0, 25)) {
      const pct = Math.round(s.contextPct || 0);
      const barColor = pct > 75 ? 'var(--red)' : pct > 50 ? 'var(--yellow)' : 'var(--green)';
      const lm = tkTime(s.lastModifiedAt);
      const when = (s.firstTs || s.lastTs) ? tkRange(s.firstTs, s.lastTs) : (!isNaN(lm) ? tkWhen(new Date(lm).toISOString()) : '');
      html += `<div class="knowledge-item">
        <strong>${esc(s.title)}</strong>${s.modelId ? ` <small style="color:var(--purple)">${esc(s.modelId)}</small>` : ''}
        ${when ? `<small> — ${esc(when)}</small>` : ''}<br>
        <small>${s.turns || 0} ${t('tkTurns').toLowerCase()} · ${t('tkContext')}: ${pct}%${s.credits > 0 ? ` · <strong>${s.credits.toFixed(1)} ${t('tkCredits')}</strong>` : ''}</small>
        <div class="progress-bar-container" style="margin:6px 0 0">
          <div class="progress-bar" style="width:${Math.min(pct,100)}%;background:${barColor}"></div>
        </div></div>`;
    }
    if (kView.sessions.length > 25) html += `<p class="tk-scope-note">${tf('tkMoreSessions', { n: kView.sessions.length - 25 })}</p>`;
    html += '</div>';

    // Créditos por stage (Kiro): mesma atribuição usada no custo Claude
    const stageCredits = computeStageCredits(graph, kEvents, locate);
    if (stageCredits) {
      html += `<div class="card"><h2>${t('tkKiroCreditCard')}</h2>
        <p style="color:var(--text-muted);font-size:0.78rem;margin-bottom:10px">${t('tkKiroCreditNote')}</p>
        <table class="cost-table"><thead><tr>
          <th>${t('tkStage')}</th><th>${t('tkTurns')}</th><th style="text-align:right">${t('tkCredits')}</th>
        </tr></thead><tbody>`;
      for (const [slug, r] of stageCredits.rows) {
        const name = slug === '__outside' ? `<em>${t('tkOutside')}</em>` : esc(slug);
        html += `<tr><td>${name}</td><td>${r.turns}</td><td style="text-align:right">${r.credits.toFixed(1)}</td></tr>`;
      }
      html += `</tbody><tfoot><tr><td colspan="2"><strong>${t('tkTotal')}</strong></td><td style="text-align:right"><strong>${stageCredits.total.toFixed(1)}</strong></td></tr></tfoot></table>`;
      html += tkUnitsTable(stageCredits.units, {
        head: `<th>${t('tkTurns')}</th><th style="text-align:right">${t('tkCredits')}</th>`,
        row: r => `<td>${r.turns}</td><td style="text-align:right">${r.credits.toFixed(1)}</td>`,
      });
      html += '</div>';
    }
  }
  html += `
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <button class="refresh-btn" ${act('reloadTokensTab')}>${t('tkRefresh')}</button>
      <button id="token-auto-btn" class="refresh-btn ${typeof tokenAutoRefresh !== 'undefined' && tokenAutoRefresh ? '' : 'paused'}" ${act('toggleTokenAutoRefresh')}>${typeof tokenAutoRefresh !== 'undefined' && tokenAutoRefresh ? t('tkAutoOn') : t('tkAutoOff')}</button>
      <button class="refresh-btn" ${act('openTokensFolder')}>${t('tkChangeFolder')}</button>
      <span class="refresh-indicator" style="margin-left:auto">${typeof lastTokenRefresh !== 'undefined' && lastTokenRefresh ? t('updatedAt') + ' ' + lastTokenRefresh.toLocaleTimeString(LOCALES[lang] || 'en-US') : ''}</span>
    </div>`;
  return html;
}
