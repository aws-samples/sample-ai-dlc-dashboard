// Extrai CSS e JS do dashboard.html (fonte única) para media/ do webview.
// Uso: node scripts/extract-assets.js [caminho-do-dashboard.html]
const fs = require('fs');
const path = require('path');

const src = process.argv[2] || path.join(__dirname, '..', '..', 'dashboard.html');
const outDir = path.join(__dirname, '..', 'media');
fs.mkdirSync(outDir, { recursive: true });

const html = fs.readFileSync(src, 'utf8');

const css = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1];
if (!css) throw new Error('CSS não encontrado em ' + src);
fs.writeFileSync(path.join(outDir, 'dashboard.css'), css.trim() + '\n');

const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1])
  .filter(src => !src.includes('__esbuild_esm_mermaid_nm')); // mermaid é carregado de media/mermaid.min.js na extensão
if (!blocks.length) throw new Error('Nenhum bloco <script> encontrado');
fs.writeFileSync(path.join(outDir, 'core.js'), blocks.join('\n;\n'));

// Dashboard AI-DLC v1 (arquivo único): copiado como está; a extensão injeta a CSP e alimenta os dados.
const v1 = path.join(__dirname, '..', '..', 'aidlc-v1-dashboard.html');
if (fs.existsSync(v1)) fs.copyFileSync(v1, path.join(outDir, 'aidlc-v1-dashboard.html'));

console.log(`OK: dashboard.css (${css.length}b), core.js (${blocks.length} blocos)`);
