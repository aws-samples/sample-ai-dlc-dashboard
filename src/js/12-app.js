// PART 9: Main app logic & event handlers
let rootDirHandle = null;
let activeTab = 'workflow';
let selectedIntentDir = null; // dirName do intent selecionado (persiste entre refreshes)

function currentIntent() {
  const intents = dashboardData?.intents || [];
  return intents.find(i => i.dirName === selectedIntentDir) || intents[0] || null;
}

function selectIntent(dirName) {
  selectedIntentDir = dirName;
  setHTML(document.getElementById('app'), renderDashboard(dashboardData));
  switchTab(activeTab);
}
let autoRefreshEnabled = true;
let refreshTimer = null;
const REFRESH_INTERVAL_MS = 5000;

function switchTab(tabId) {
  activeTab = tabId;
  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); });
  document.getElementById('tab-' + tabId).classList.add('active');
  const btn = document.querySelector(`.tab-btn[data-tab="${tabId}"]`);
  if (btn) { btn.classList.add('active'); btn.setAttribute('aria-selected', 'true'); }
  // O grafo de workflow desenha as arestas SVG só quando visível (precisa de layout)
  if (tabId === 'workflow' && typeof drawWfEdges === 'function') requestAnimationFrame(drawWfEdges);
  // A aba Arquivos renderiza mermaid depois que o leitor está no DOM
  if (tabId === 'files' && typeof runMermaid === 'function') requestAnimationFrame(runMermaid);
  // A aba Especialistas carrega o conhecimento (Tier 2) sob demanda
  if (tabId === 'experts' && kbData == null && typeof loadKnowledge === 'function') loadKnowledge();
}

// --- File browser (aba Arquivos) ---
// Carrega a árvore sob demanda (FS Access API). A extensão sobrescreve estas
// funções em bridge.js (pede ao host via postMessage).
async function loadFileTree() {
  if (fbLoading || !rootDirHandle) return;
  fbLoading = true;
  try {
    const space = (dashboardData && dashboardData.activeSpace) || 'default';
    const intent = currentIntent();
    fbTree = await buildFileTree(rootDirHandle, space, intent ? intent.dirName : '');
  } catch (e) {
    console.warn('Falha ao listar árvore de arquivos:', e);
    fbTree = [];
  } finally {
    fbLoading = false;
    const el = document.getElementById('tab-files');
    if (el) { setHTML(el, safeRender(renderFilesTab)); if (activeTab === 'files') requestAnimationFrame(runMermaid); }
  }
}

async function openAidlcFile(path) {
  try {
    if (fbContentCache[path] == null && rootDirHandle) {
      fbContentCache[path] = await readAidlcFile(rootDirHandle, path);
    }
  } catch (e) {
    fbContentCache[path] = 'Erro ao ler: ' + (e && e.message || e);
  }
  fbSelectedPath = path;
  const el = document.getElementById('tab-files');
  if (el) { setHTML(el, safeRender(renderFilesTab)); requestAnimationFrame(runMermaid); }
}

async function refreshData() {
  if (!rootDirHandle) return;
  try {
    dashboardData = await loadDashboardData(rootDirHandle);
    setHTML(document.getElementById('app'), renderDashboard(dashboardData));
    switchTab(activeTab); // restore active tab after re-render
    const indicator = document.getElementById('refresh-indicator');
    if (indicator) indicator.textContent = t('updatedAt') + ' ' + new Date().toLocaleTimeString(LOCALES[lang] || 'en-US');
  } catch (err) {
    console.warn('Falha ao atualizar:', err);
    // Nunca falhe em silêncio: mostra o aviso no indicador (o timer segue tentando)
    const indicator = document.getElementById('refresh-indicator');
    if (indicator) {
      indicator.textContent = t('updWarn');
      indicator.title = String(err && err.message || err);
    }
  }
}

function startAutoRefresh() {
  stopAutoRefresh();
  refreshTimer = setInterval(refreshData, REFRESH_INTERVAL_MS);
}

function stopAutoRefresh() {
  if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
}

function toggleAutoRefresh() {
  autoRefreshEnabled = !autoRefreshEnabled;
  if (autoRefreshEnabled) startAutoRefresh(); else stopAutoRefresh();
  const btn = document.getElementById('auto-refresh-btn');
  if (btn) {
    btn.textContent = autoRefreshEnabled ? t('btnPause') : t('btnResume');
    btn.classList.toggle('paused', !autoRefreshEnabled);
  }
}

// --- Auto-refresh de tokens/créditos (independente, mais lento) ---
// Reparsear os .jsonl é caro, então roda num intervalo próprio (não no loop de 5s
// da pasta aidlc). Só re-renderiza a aba de tokens; funciona mesmo sem a pasta aidlc.
let tokenAutoRefresh = true;
let tokenRefreshTimer = null;
let lastTokenRefresh = null;
const TOKEN_REFRESH_INTERVAL_MS = 30000;

async function refreshTokens() {
  if (!tokenDirHandle) return;
  try {
    await loadTokenData();
    lastTokenRefresh = new Date();
    // Só re-renderiza se a aba de tokens estiver visível (evita trabalho invisível)
    if (activeTab === 'tokens') {
      const el = document.getElementById('tab-tokens');
      if (el) setHTML(el, safeRender(renderTokensTab));
    }
  } catch (err) {
    console.warn('Falha ao atualizar tokens:', err);
  }
}

function startTokenRefresh() {
  stopTokenRefresh();
  if (tokenAutoRefresh) tokenRefreshTimer = setInterval(refreshTokens, TOKEN_REFRESH_INTERVAL_MS);
}

function stopTokenRefresh() {
  if (tokenRefreshTimer) { clearInterval(tokenRefreshTimer); tokenRefreshTimer = null; }
}

function toggleTokenAutoRefresh() {
  tokenAutoRefresh = !tokenAutoRefresh;
  if (tokenAutoRefresh && tokenDirHandle) startTokenRefresh(); else stopTokenRefresh();
  const btn = document.getElementById('token-auto-btn');
  if (btn) {
    btn.textContent = tokenAutoRefresh ? t('tkAutoOn') : t('tkAutoOff');
    btn.classList.toggle('paused', !tokenAutoRefresh);
  }
}

async function openFolder() {
  try {
    rootDirHandle = await window.showDirectoryPicker({ mode: 'read' });
    setHTML(document.getElementById('app'), `<div class="empty-state"><p>${t('loading')}</p></div>`);
    dashboardData = await loadDashboardData(rootDirHandle);
    setHTML(document.getElementById('app'), renderDashboard(dashboardData));
    switchTab(activeTab);
    if (autoRefreshEnabled) startAutoRefresh();
  } catch (err) {
    if (err.name !== 'AbortError') {
      showError(t('errRead') + err.message);
    }
  }
}

// Pausa o polling quando a aba do navegador está em background
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopAutoRefresh(); stopTokenRefresh(); }
  else {
    if (autoRefreshEnabled && rootDirHandle) { refreshData(); startAutoRefresh(); }
    if (tokenAutoRefresh && tokenDirHandle) { refreshTokens(); startTokenRefresh(); }
  }
});

// Render inicial adiado para depois de todos os scripts (dicionários I18N incluídos)
window.addEventListener('DOMContentLoaded', () => {
  if (!window.showDirectoryPicker) {
    setHTML(document.getElementById('app'), `
      <div class="load-area">
        <div class="header-logo">⚠️</div>
        <h1>${t('unsupportedTitle')}</h1>
        <p class="load-desc">${t('unsupportedDesc')}</p>
      </div>
    `);
    return;
  }
  setHTML(document.getElementById('app'), renderLoadScreen());
});
