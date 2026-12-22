#!/usr/bin/env node
// Anti-drift: compara nossos números (33 stages, contagens por scope) com a fonte
// oficial da AWS. Requer rede — se offline/timeout, faz SKIP (exit 0) e não quebra CI.
// Uso: node tests/check-upstream.js
'use strict';
const fs = require('fs');
const path = require('path');

const URL = 'https://raw.githubusercontent.com/awslabs/aidlc-workflows/main/docs/guide/05-scopes-and-depth.md';
const ROOT = path.join(__dirname, '..');

// Números que o dashboard afirma (fonte: src/js/21-scope-grid.js via dashboard.html).
const EXPECTED = {
  enterprise: 33, feature: 33, mvp: 23, poc: 8, bugfix: 9, refactor: 10,
  infra: 15, 'security-patch': 10, classic: 18, workshop: 26, express: 10,
};
const EXPECTED_TOTAL = 33;

async function fetchText(url, ms = 8000) {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.text();
  } finally { clearTimeout(to); }
}

(async () => {
  let md;
  try {
    md = await fetchText(URL);
  } catch (e) {
    console.log(`SKIP: sem acesso à fonte oficial (${e.message}). Nada verificado.`);
    process.exit(0);
  }

  // A tabela de roteamento tem linhas "| \`scope\` | N / 33 | ...".
  let passed = 0, failed = 0;
  const rowRx = /\|\s*`([a-z-]+)`\s*\|\s*(\d+)\s*\/\s*(\d+)\s*\|/g;
  const found = {};
  let m;
  while ((m = rowRx.exec(md))) { found[m[1]] = { exec: parseInt(m[2]), total: parseInt(m[3]) }; }

  const check = (name, cond) => { if (cond) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name); } };

  console.log('Anti-drift vs fonte oficial (' + URL + ')');
  if (!Object.keys(found).length) {
    console.log('SKIP: não consegui extrair a tabela de roteamento (layout do doc pode ter mudado).');
    process.exit(0);
  }
  for (const [scope, exp] of Object.entries(EXPECTED)) {
    if (!found[scope]) { console.log('  ? ' + scope + ' não encontrado na fonte (novo/renomeado?)'); continue; }
    check(`${scope}: ${exp} EXECUTE (fonte: ${found[scope].exec})`, found[scope].exec === exp);
    check(`${scope}: total ${EXPECTED_TOTAL} (fonte: ${found[scope].total})`, found[scope].total === EXPECTED_TOTAL);
  }
  // scopes novos na fonte que não conhecemos
  for (const scope of Object.keys(found)) {
    if (!(scope in EXPECTED)) console.log('  ? fonte tem scope desconhecido: ' + scope + ' (' + found[scope].exec + '/' + found[scope].total + ')');
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) {
    console.log('\n⚠️  A fonte oficial divergiu dos números do dashboard. Atualize src/js/21-scope-grid.js e os testes.');
    process.exit(1);
  }
  process.exit(0);
})();
