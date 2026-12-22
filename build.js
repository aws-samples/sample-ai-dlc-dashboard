#!/usr/bin/env node
// Monta o dashboard.html single-file a partir de src/.
// Fonte de verdade para DESENVOLVIMENTO: src/ (template.html, styles.css, js/*.js)
// Artefato DISTRIBUÍDO: dashboard.html (não edite à mão — rode `node build.js`)
'use strict';
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, 'src');
const OUT = path.join(__dirname, 'dashboard.html');

const template = fs.readFileSync(path.join(SRC, 'template.html'), 'utf8');
const styles = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8').trimEnd();

const jsDir = path.join(SRC, 'js');
const files = fs.readdirSync(jsDir).filter(f => f.endsWith('.js')).sort();
if (!files.length) throw new Error('nenhum módulo em src/js');

// Cada módulo vira um <script> próprio: preserva o isolamento de erro por bloco
const scripts = files
  .map(f => '<script>\n' + fs.readFileSync(path.join(jsDir, f), 'utf8').trim() + '\n</script>')
  .join('\n\n');

// Versão: fonte única é o package.json da extensão
const version = JSON.parse(fs.readFileSync(
  path.join(__dirname, 'aidlc-dashboard-extension', 'package.json'), 'utf8')).version;

// Mermaid: embutido para o single-file abrir offline (mesmo bundle da extensão).
let mermaidJs = '';
try {
  mermaidJs = fs.readFileSync(path.join(__dirname, 'aidlc-dashboard-extension', 'media', 'mermaid.min.js'), 'utf8');
} catch { mermaidJs = '/* mermaid ausente: diagramas não renderizam */'; }

// replacement como função: evita interpretação de padrões $ do String.replace
const html = template.replace('{{STYLES}}', () => styles).replace('{{SCRIPTS}}', () => scripts)
  .replace('__MERMAID_BUNDLE__', () => mermaidJs)
  .split('__AIDLC_DASH_VERSION__').join(version);

// CSP: só os blocos <script> deste arquivo rodam (hash de cada um); sem script nem handler
// inline vindo de dados, sem rede. O seletor de pasta (File System Access API) não precisa de rede.
const crypto = require('crypto');
const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map(m => `'sha256-${crypto.createHash('sha256').update(m[1], 'utf8').digest('base64')}'`);
const csp = ["default-src 'none'", `script-src ${hashes.join(' ')}`, "style-src 'unsafe-inline'",
  "img-src data: blob:", "font-src data:", "object-src 'none'", "base-uri 'none'", "form-action 'none'"].join('; ');
// os hashes são públicos (sha256 do próprio código), não segredos: avisa o detect-secrets na mesma linha
const finalHtml = html.replace('__CSP_META__', () => `<meta http-equiv="Content-Security-Policy" content="${csp}"><!-- pragma: allowlist secret -->`);
fs.writeFileSync(OUT, finalHtml);
console.log(`OK: dashboard.html gerado v${version} (${files.length} módulos, ${(finalHtml.length / 1024).toFixed(0)} KB, CSP com ${hashes.length} hashes)`);

// AI-DLC v1 (arquivo único, editado à mão): mesma CSP, com o hash do seu único <script>.
const V1 = path.join(__dirname, 'aidlc-v1-dashboard.html');
if (fs.existsSync(V1)) {
  const v1 = fs.readFileSync(V1, 'utf8');
  const v1Hashes = [...v1.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(m => `'sha256-${crypto.createHash('sha256').update(m[1], 'utf8').digest('base64')}'`);
  const v1Csp = ["default-src 'none'", `script-src ${v1Hashes.join(' ')}`, "style-src 'unsafe-inline'",
    'img-src data:', "object-src 'none'", "base-uri 'none'", "form-action 'none'"].join('; ');
  const v1Meta = `<meta http-equiv="Content-Security-Policy" content="${v1Csp}"><!-- pragma: allowlist secret -->`;
  const re = /<meta http-equiv="Content-Security-Policy" content="[^"]*">(<!-- pragma: allowlist secret -->)?/;
  const v1Out = re.test(v1) ? v1.replace(re, () => v1Meta) : v1.replace(/<meta charset="UTF-8"\s*\/?>/i, m => `${m}\n${v1Meta}`);
  if (v1Out !== v1) { fs.writeFileSync(V1, v1Out); console.log('OK: CSP do aidlc-v1-dashboard.html atualizada'); }
}
