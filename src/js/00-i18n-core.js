// PART 0: i18n - detecção de idioma, helpers e seletor
const LOCALES = { pt: 'pt-BR', en: 'en-US', es: 'es-ES' };
const I18N = {}; // preenchido nos blocos I18N.pt / I18N.en / I18N.es
function detectLang() {
  try {
    const saved = localStorage.getItem('aidlc-dash-lang');
    if (saved && LOCALES[saved]) return saved;
  } catch {}
  const nl = (navigator.language || 'en').toLowerCase();
  if (nl.startsWith('pt')) return 'pt';
  if (nl.startsWith('es')) return 'es';
  return 'en';
}
let lang = detectLang();
// t: busca no idioma atual, fallback para inglês, depois a própria chave
function t(key) {
  return (I18N[lang] && I18N[lang][key]) ?? (I18N.en && I18N.en[key]) ?? key;
}
// tf: t com placeholders {x}
function tf(key, vars) {
  let s = t(key);
  for (const [k, v] of Object.entries(vars || {})) s = s.replaceAll('{' + k + '}', v);
  return s;
}
// esc: escapa HTML em qualquer dado vindo de arquivos (XSS)
function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c =>
    ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
}

// num: counters read from project JSON (runtime-graph.json) are rendered only as numbers
function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

// Ações da UI sem handlers inline: o markup leva data-act (nome de uma ação desta lista)
// e data-args (JSON escapado), e um único listener delegado chama a função. Sem atributos de evento inline,
// a página roda com uma CSP que proíbe script inline, então um texto injetado não executa.
// '$event' e '$this' nos argumentos viram o evento e o elemento.
const UI_ACTIONS = new Set([
  'closeModal', 'kbCancelEdit', 'kbConfirmDelete', 'kbDoDelete', 'kbNewFile', 'kbOpen', 'kbOpenEdit',
  'kbSave', 'kbSelectExpert', 'openAidlcFile', 'openFolder', 'openTokensFolder', 'refreshData',
  'reloadTokensTab', 'selectIntent', 'setLang', 'setTheme', 'setTokenScope', 'setWfScope', 'showPhaseInfo',
  'showStageInfo', 'switchTab', 'toggleAutoRefresh', 'toggleTokenAutoRefresh', 'toggleUbGrid',
]);
// Único ponto que insere HTML na página. Todo HTML passado aqui é montado pelos renderers
// com os dados dos arquivos passados por esc(); a CSP da página (sem script inline, sem
// handlers inline) impede que um texto que escape disso execute.
function setHTML(el, html) {
  if (el) el.innerHTML = html;
}
// Mensagem de erro na página, sem showError(); o texto entra como textContent.
function showError(msg) {
  if (typeof document === 'undefined' || !document.body) return;
  let box = document.getElementById('ui-error');
  if (!box) {
    box = document.createElement('div');
    box.id = 'ui-error';
    box.className = 'ui-error';
    box.setAttribute('role', 'alert');
    box.addEventListener('click', () => box.remove());
    document.body.appendChild(box);
  }
  box.textContent = String(msg);
  clearTimeout(showError._t);
  showError._t = setTimeout(() => box.remove(), 8000);
}
function act(name, ...args) {
  return `data-act="${esc(name)}" data-args="${esc(JSON.stringify(args))}"`;
}
function runUiAction(el, ev) {
  const name = el.getAttribute('data-act');
  // as funções são globais e podem ser trocadas pelo bridge (extensão/web): resolve na hora
  const fn = UI_ACTIONS.has(name) ? globalThis[name] : null;
  if (typeof fn !== 'function') return;
  let args = [];
  try { args = JSON.parse(el.getAttribute('data-args') || '[]'); } catch { return; }
  if (!Array.isArray(args)) return;
  fn(...args.map(a => (a === '$event' ? ev : a === '$this' ? el : a)));
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', (ev) => {
    const el = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el || el.getAttribute('data-on')) return;               // data-on: outro evento
    if (el.getAttribute('data-self') === '1' && ev.target !== el) return; // ex.: fundo do modal
    runUiAction(el, ev);
  });
  // 'toggle' de <details> não sobe na árvore: escuta na fase de captura
  document.addEventListener('toggle', (ev) => {
    const el = ev.target;
    if (el && el.getAttribute && el.getAttribute('data-on') === 'toggle' && el.hasAttribute('data-act')) runUiAction(el, ev);
  }, true);
}
// safeRender: isola erro de uma aba para não derrubar o dashboard inteiro
function safeRender(fn, ...args) {
  try { return fn(...args); }
  catch (e) { return `<div class="empty-state">⚠️ ${t('tabError')}<br><small>${esc(e.message)}</small></div>`; }
}
function phaseLabel(id) {
  const e = PHASE_LABELS[id] || {};
  return e[lang] ?? e.en ?? id;
}
function phaseDetail(id) {
  const e = PHASE_DETAILS[id] || {};
  return e[lang] ?? e.en ?? '';
}
function stageDesc(slug) {
  if (lang === 'pt') return STAGE_INFO[slug]?.desc || '';
  const d = lang === 'es' ? STAGE_DESC_ES[slug] : STAGE_DESC_EN[slug];
  return d ?? STAGE_DESC_EN[slug] ?? STAGE_INFO[slug]?.desc ?? '';
}
function setLang(l) {
  lang = l;
  try { localStorage.setItem('aidlc-dash-lang', l); } catch {}
  if (dashboardData) {
    setHTML(document.getElementById('app'), renderDashboard(dashboardData));
    switchTab(activeTab);
  } else {
    setHTML(document.getElementById('app'), renderLoadScreen());
  }
}
// Tema claro/escuro: escolha salva > tema do editor (webview) > preferência do SO
function detectTheme() {
  try {
    const saved = localStorage.getItem('aidlc-dash-theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {}
  const b = typeof document !== 'undefined' && document.body;
  if (b && b.classList) {
    if (b.classList.contains('vscode-light')) return 'light';
    if (b.classList.contains('vscode-dark') || b.classList.contains('vscode-high-contrast')) return 'dark';
  }
  try { if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) return 'light'; } catch {}
  return 'dark';
}
let theme = 'dark';
function applyTheme(th) {
  theme = th === 'light' ? 'light' : 'dark';
  if (typeof document !== 'undefined' && document.documentElement) document.documentElement.dataset.theme = theme;
}
function setTheme(th) {
  applyTheme(th);
  try { localStorage.setItem('aidlc-dash-theme', theme); } catch {}
  if (dashboardData) {
    setHTML(document.getElementById('app'), renderDashboard(dashboardData));
    switchTab(activeTab);
  } else {
    setHTML(document.getElementById('app'), renderLoadScreen());
  }
}
if (typeof document !== 'undefined') {
  applyTheme(detectTheme());
  // o body da webview só existe após o parse: reavalia quando o DOM estiver pronto
  if (document.readyState === 'loading' && document.addEventListener) {
    document.addEventListener('DOMContentLoaded', () => applyTheme(detectTheme()));
  }
}
function renderLangSelector() {
  const next = theme === 'light' ? 'dark' : 'light';
  const label = t(next === 'light' ? 'themeToLight' : 'themeToDark');
  return '<div class="lang-bar">' + [['pt','PT'],['en','EN'],['es','ES']].map(([l,label]) =>
    `<button class="lang-btn ${l===lang?'selected':''}" ${act('setLang', l)}>${label}</button>`
  ).join('') + `<button class="theme-btn" ${act('setTheme', next)} title="${esc(label)}" aria-label="${esc(label)}">${next === 'light' ? '☀' : '☾'}</button></div>`;
}
