// PART 22: File browser (aba Arquivos) — navega a pasta aidlc/ do intent e lê
// artefatos .md/.json. Markdown vira HTML por um mini-parser próprio (seguro, via
// esc()); blocos ```mermaid são renderizados pela lib mermaid (CDN no HTML
// single-file; empacotada em media/ na extensão).

let fbTree = null;          // árvore carregada (cache por render da aba)
let fbSelectedPath = null;  // arquivo aberto no leitor
let fbContentCache = {};    // path -> conteúdo lido (evita reler ao re-renderizar)
let fbLoading = false;
let fbMermaidSeq = 0;       // ids únicos por diagrama

// ---- Mini Markdown -> HTML (seguro) ----
// Escapa TUDO com esc() primeiro; só então reintroduz a marcação reconhecida.
// Blocos de código e mermaid são extraídos antes (placeholders) pra não terem
// a marcação inline aplicada dentro deles.
function mdInline(s) {
  // s já vem escapado. Aplica bold, italic, code inline e links seguros.
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');
  // links [txt](url) — só http(s), mailto, relativo/âncora; resto vira texto
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (m, txt, url) => {
    const u = url.trim();
    const safe = /^(https?:\/\/|mailto:|#|\/|\.\/|\.\.\/)/i.test(u);
    return safe ? `<a href="${u}" target="_blank" rel="noopener noreferrer" style="color:var(--accent)">${txt}</a>` : esc(`[${txt}](${url})`);
  });
  return s;
}

function renderMarkdown(md) {
  const raw = String(md || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = [];
  // 1) extrai fences ```lang ... ``` como placeholders (mermaid vira <div class=mermaid>)
  let text = raw.replace(/```(\w*)\n([\s\S]*?)```/g, (m, lang, body) => {
    const idx = blocks.length;
    if ((lang || '').toLowerCase() === 'mermaid') {
      const id = 'fb-mmd-' + (fbMermaidSeq++);
      blocks.push(`<div class="fb-mermaid mermaid" id="${id}">${esc(body.trim())}</div>`);
    } else {
      blocks.push(`<pre class="fb-code"><code>${esc(body)}</code></pre>`);
    }
    return `\u0000BLOCK${idx}\u0000`;
  });
  // 2) escapa o resto
  text = esc(text);
  // 3) parse linha a linha (headings, listas, tabelas simples, hr, parágrafos)
  const lines = text.split('\n');
  let html = '', inUl = false, inOl = false, para = [];
  const flushPara = () => { if (para.length) { html += `<p>${mdInline(para.join(' '))}</p>`; para = []; } };
  const flushLists = () => { if (inUl) { html += '</ul>'; inUl = false; } if (inOl) { html += '</ol>'; inOl = false; } };
  for (const ln of lines) {
    const line = ln.replace(/\s+$/, '');
    const ph = line.match(/^\u0000BLOCK(\d+)\u0000$/);
    if (ph) { flushPara(); flushLists(); html += blocks[+ph[1]]; continue; }
    if (!line.trim()) { flushPara(); flushLists(); continue; }
    let m;
    if ((m = line.match(/^(#{1,6})\s+(.*)$/))) { flushPara(); flushLists(); const lv = m[1].length; html += `<h${lv} class="fb-h">${mdInline(m[2])}</h${lv}>`; continue; }
    if (/^(---|\*\*\*|___)\s*$/.test(line)) { flushPara(); flushLists(); html += '<hr class="fb-hr">'; continue; }
    if ((m = line.match(/^\s*[-*+]\s+(.*)$/))) { flushPara(); if (inOl) { html += '</ol>'; inOl = false; } if (!inUl) { html += '<ul class="fb-ul">'; inUl = true; } html += `<li>${mdInline(m[1])}</li>`; continue; }
    if ((m = line.match(/^\s*\d+\.\s+(.*)$/))) { flushPara(); if (inUl) { html += '</ul>'; inUl = false; } if (!inOl) { html += '<ol class="fb-ol">'; inOl = true; } html += `<li>${mdInline(m[1])}</li>`; continue; }
    para.push(line.trim());
  }
  flushPara(); flushLists();
  return html;
}

function renderJsonPretty(txt) {
  let obj;
  try { obj = JSON.parse(txt); } catch { return `<pre class="fb-code"><code>${esc(txt)}</code></pre>`; }
  return `<pre class="fb-code"><code>${esc(JSON.stringify(obj, null, 2))}</code></pre>`;
}

function renderFileContent(path, txt) {
  const lower = path.toLowerCase();
  if (lower.endsWith('.json')) return renderJsonPretty(txt);
  if (lower.endsWith('.md')) return `<div class="fb-md">${renderMarkdown(txt)}</div>`;
  return `<pre class="fb-code"><code>${esc(txt)}</code></pre>`;
}

// ---- Árvore ----
function renderTreeNodes(nodes) {
  let html = '<ul class="fb-tree">';
  for (const n of nodes) {
    if (n.kind === 'dir') {
      html += `<li class="fb-dir"><details open><summary>📁 ${esc(n.name)}</summary>${renderTreeNodes(n.children || [])}</details></li>`;
    } else {
      const sel = n.path === fbSelectedPath ? ' selected' : '';
      const icon = n.name.toLowerCase().endsWith('.json') ? '{ }' : n.name.toLowerCase().endsWith('.md') ? '📄' : '📃';
      html += `<li class="fb-file${sel}" ${act('openAidlcFile', n.path)} title="${esc(n.path)}">${icon} ${esc(n.name)}</li>`;
    }
  }
  return html + '</ul>';
}

function renderFilesTab() {
  if (fbLoading) return `<div class="empty-state">${t('loading')}</div>`;
  if (!fbTree) {
    // dispara o carregamento lazy e mostra placeholder; loadFileTree re-renderiza
    loadFileTree();
    return `<div class="empty-state">${t('loading')}</div>`;
  }
  if (!fbTree.length) return `<div class="empty-state">${t('fbEmpty')}</div>`;
  const viewer = fbSelectedPath && fbContentCache[fbSelectedPath] != null
    ? `<div class="fb-viewer-head">${esc(fbSelectedPath)}</div><div class="fb-viewer-body">${safeRenderFile(fbSelectedPath)}</div>`
    : `<div class="fb-viewer-empty">${t('fbPick')}</div>`;
  return `
    <div class="fb-layout">
      <div class="fb-sidebar">${renderTreeNodes(fbTree)}</div>
      <div class="fb-viewer">${viewer}</div>
    </div>`;
}

function safeRenderFile(path) {
  try { return renderFileContent(path, fbContentCache[path]); }
  catch (e) { return `<div class="empty-state">⚠️ ${esc(e.message)}</div>`; }
}

// Renderiza os diagramas mermaid presentes no leitor (chamado após pintar o HTML).
function runMermaid() {
  try {
    if (typeof mermaid === 'undefined') return;
    const mTheme = (typeof theme !== 'undefined' && theme === 'light') ? 'default' : 'dark';
    if (runMermaid._init !== mTheme) {
      // Mermaid 12 switched the default layout to ELK and redrew the default look; dagre + classic
      // keep the diagrams as they were. A diagram's own front matter can still choose another layout.
      mermaid.initialize({ startOnLoad: false, theme: mTheme, securityLevel: 'strict', layout: 'dagre', look: 'classic' });
      runMermaid._init = mTheme;
    }
    const nodes = document.querySelectorAll('.fb-mermaid:not([data-processed])');
    if (nodes.length) mermaid.run({ nodes }).catch(() => {});
  } catch {}
}
