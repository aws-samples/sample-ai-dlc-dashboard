// Bridge: substitui a camada de dados do core.js (File System Access API)
// pela comunicação com o host da extensão via postMessage.
// Carregado DEPOIS do core.js — declarações de função aqui sobrescrevem as originais.
const vscode = acquireVsCodeApi();

// Idioma persistido no estado do webview (localStorage não é confiável em webviews)
try {
  const st = vscode.getState();
  if (st && st.lang && LOCALES[st.lang]) lang = st.lang;
} catch {}

function setLang(l) {
  lang = l;
  try { vscode.setState(Object.assign({}, vscode.getState(), { lang: l })); } catch {}
  if (dashboardData) {
    setHTML(document.getElementById('app'), renderDashboard(dashboardData));
    switchTab(activeTab);
  } else {
    setHTML(document.getElementById('app'), renderLoadScreen());
  }
}

// Data layer: pede ao host em vez de abrir folder picker
// "Abrir pasta" pede ao host para escolher o projeto (lista do workspace ou seletor de pasta)
function openFolder() { vscode.postMessage({ type: 'pickFolder' }); }
function openTokensFolder() { vscode.postMessage({ type: 'refreshTokens' }); }
async function loadTokenData() { vscode.postMessage({ type: 'refreshTokens' }); }
async function refreshData() {
  vscode.postMessage({ type: 'refresh' });
  vscode.postMessage({ type: 'refreshTokens' });
}
// Watcher do host substitui o polling
function startAutoRefresh() {}
function stopAutoRefresh() {}
// No host, a cadência de tokens é controlada pela extensão (timer 30s + watcher aidlc).
// O botão vira um refresh manual; os timers do core.js ficam inertes (sem tokenDirHandle).
function startTokenRefresh() {}
function stopTokenRefresh() {}
function toggleTokenAutoRefresh() { vscode.postMessage({ type: 'refreshTokens' }); }

// File browser: pede árvore e arquivos ao host (o webview não acessa o FS)
async function loadFileTree() {
  if (fbLoading) return;
  fbLoading = true;
  vscode.postMessage({ type: 'listTree' });
}
async function openAidlcFile(path) {
  fbSelectedPath = path;
  if (fbContentCache[path] != null) {
    const el = document.getElementById('tab-files');
    if (el) { setHTML(el, safeRender(renderFilesTab)); requestAnimationFrame(runMermaid); }
  } else {
    vscode.postMessage({ type: 'readFile', path });
  }
}

// Team Knowledge (aba Especialistas): sobrescreve o IO FS-Access do core.js.
// O webview não acessa o FS — tudo passa pelo host (extension.ts), que detém o
// caminho de escrita com sandbox. As respostas chegam como knowledge /
// knowledgeFile / knowledgeSaved / knowledgeError e vão para os handlers kbOn*.
async function loadKnowledge() { vscode.postMessage({ type: 'listKnowledge' }); }
async function requestKnowledgeFile(slug, name) { vscode.postMessage({ type: 'readKnowledge', slug, name }); }
async function saveKnowledgeFile(slug, name, content) { vscode.postMessage({ type: 'writeKnowledge', slug, name, content }); }
async function deleteKnowledgeFile(slug, name) { vscode.postMessage({ type: 'deleteKnowledge', slug, name }); }

// Recebe dados do host
window.addEventListener('message', (ev) => {
  const msg = ev.data;
  if (!msg || !msg.type) return;
  if (msg.type === 'knowledge') {
    if (typeof kbOnData === 'function') kbOnData(msg.knowledge);
    return;
  } else if (msg.type === 'knowledgeFile') {
    if (typeof kbOnFile === 'function') kbOnFile(msg.slug, msg.name, msg.content);
    return;
  } else if (msg.type === 'knowledgeSaved') {
    if (typeof kbOnSaved === 'function') kbOnSaved(msg.op, msg.slug, msg.name);
    return;
  } else if (msg.type === 'knowledgeError') {
    if (typeof kbOnError === 'function') kbOnError(msg.op, msg.error);
    return;
  }
  if (msg.type === 'data') {
    dashboardData = msg.dashboard;
    setHTML(document.getElementById('app'), renderDashboard(dashboardData));
    switchTab(activeTab);
    const ind = document.getElementById('refresh-indicator');
    if (ind) ind.textContent = t('updatedAt') + ' ' + new Date().toLocaleTimeString(LOCALES[lang] || 'en-US');
    // O host empurra 'data' a cada mudança em aidlc/. Knowledge também vive sob
    // aidlc/, então atualiza a aba Especialistas no mesmo sinal (no-op se a aba
    // não carregou ou há edição em andamento).
    if (typeof kbOnExternalChange === 'function') kbOnExternalChange();
  } else if (msg.type === 'tokens') {
    tokenData = tkNormalize(msg.tokens);
    try { lastTokenRefresh = new Date(); } catch {}
    const el = document.getElementById('tab-tokens');
    if (el) setHTML(el, renderTokensTab());
  } else if (msg.type === 'tree') {
    fbLoading = false;
    fbTree = msg.tree || [];
    const el = document.getElementById('tab-files');
    if (el) { setHTML(el, safeRender(renderFilesTab)); if (activeTab === 'files') requestAnimationFrame(runMermaid); }
  } else if (msg.type === 'file') {
    fbContentCache[msg.path] = msg.content != null ? msg.content : ('(não foi possível ler ' + msg.path + ')');
    fbSelectedPath = msg.path;
    const el = document.getElementById('tab-files');
    if (el) { setHTML(el, safeRender(renderFilesTab)); requestAnimationFrame(runMermaid); }
  }
});

// Tela inicial: aguardando dados do host (substitui o folder picker)
window.addEventListener('DOMContentLoaded', () => {
  setHTML(document.getElementById('app'), `<div class="load-area"><div class="header-logo">🔬</div><h1>AI-DLC Dashboard</h1><p class="load-desc">${t('loading')}</p></div>`);
});

vscode.postMessage({ type: 'ready' });
