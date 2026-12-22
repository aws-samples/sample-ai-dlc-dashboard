// PART 8.4: Tokens - lê transcripts do harness (~/.claude/projects/<projeto>/*.jsonl)
let tokenData = null;
let tokenDirHandle = null;

async function openTokensFolder() {
  try {
    tokenDirHandle = await window.showDirectoryPicker({ mode: 'read' });
    await loadTokenData();
    lastTokenRefresh = new Date();
    const el = document.getElementById('tab-tokens');
    if (el) setHTML(el, renderTokensTab());
    if (typeof startTokenRefresh === 'function') startTokenRefresh();
  } catch (err) {
    if (err.name !== 'AbortError') showError(t('errRead') + err.message);
  }
}

// Coleta *.jsonl recursivamente (Claude: plano; Kiro: <hash>/sess_<id>/messages.jsonl)
async function collectJsonlFiles(dirHandle, depth, out) {
  if (depth > 3) return;
  for await (const entry of dirHandle.values()) {
    if (entry.kind === 'file' && entry.name.endsWith('.jsonl')) {
      out.push({ handle: entry, parentDir: dirHandle });
    } else if (entry.kind === 'directory') {
      await collectJsonlFiles(entry, depth + 1, out);
    }
  }
}

// Botão "atualizar" da aba Tokens: relê os transcripts e redesenha a aba
async function reloadTokensTab() {
  await loadTokenData();
  setHTML(document.getElementById('tab-tokens'), renderTokensTab());
  switchTab('tokens');
}

// Pastas de intent citadas num transcript ("…/intents/261209-x/aidlc-state.md"; no Windows
// o JSON traz "intents\\261209-x"). A aba Tokens usa isso para mostrar só as sessões que
// trabalharam no intent aberto, em vez de tudo o que está na pasta de sessões.
// Mantenha em sincronia com aidlc-dashboard-extension/src/extension.ts e web/server.js.
function tkIntentRefs(text) {
  const out = new Set();
  for (const m of String(text || '').matchAll(/intents[\\/]+([A-Za-z0-9][\w.-]*)/g)) out.add(m[1].replace(/\.+$/, ''));
  return [...out];
}

// Contadores vindos de transcripts são dados não confiáveis: um "input_tokens": "<img …>"
// viraria texto na soma e chegaria ao innerHTML. tkNormalize força para número todo campo de
// contagem, venha o agregado do navegador (loadTokenData) ou do servidor/extensão (bridge.js).
const TK_COUNT_KEYS = new Set(['input', 'output', 'cacheRead', 'cacheWrite', 'messages', 'kiroCredits',
  'i', 'o', 'cr', 'cw', 'credits', 'turns', 'lines', 'contextPct']);
function tkNormalize(v, depth) {
  depth = depth || 0;
  if (!v || typeof v !== 'object' || depth > 6) return v;
  if (Array.isArray(v)) { for (const x of v) tkNormalize(x, depth + 1); return v; }
  for (const k of Object.keys(v)) {
    if (TK_COUNT_KEYS.has(k) && typeof v[k] !== 'object') v[k] = num(v[k]);
    else tkNormalize(v[k], depth + 1);
  }
  return v;
}

// Data de um campo que pode vir em ISO (session.json do Kiro) ou em epoch ms.
function tkTime(v) {
  if (v === null || v === undefined || v === '') return NaN;
  return typeof v === 'number' ? v : Date.parse(v);
}

async function loadTokenData() {
  if (!tokenDirHandle) return;
  const agg = { input:0, output:0, cacheRead:0, cacheWrite:0, messages:0, sessions:[], byModel:{}, kiroSessions:[], events:[], kiroEvents:[], kiroCredits:0 };
  const files = [];
  await collectJsonlFiles(tokenDirHandle, 0, files);
  for (const { handle: entry, parentDir } of files) {
    const file = await entry.getFile();
    const text = await file.text();
    // Detecção de formato Kiro: session_metadata/contextUsage ou resumos de turno com créditos
    if (text.includes('"contextUsage"') || text.includes('session_metadata') || text.includes('"promptTurnSummaries"')) {
      const kiroSess = { title: entry.name, modelId: '', lastModifiedAt: null, lines: 0, contextPct: 0, credits: 0, turns: 0, events: [], refs: tkIntentRefs(text) };
      try {
        const sjHandle = await parentDir.getFileHandle('session.json');
        const sj = JSON.parse(await (await sjHandle.getFile()).text());
        kiroSess.title = sj.title || kiroSess.title;
        kiroSess.modelId = sj.modelId || '';
        kiroSess.lastModifiedAt = sj.lastModifiedAt || null;
      } catch {}
      for (const line of text.split('\n')) {
        if (!line.trim()) continue;
        kiroSess.lines++;
        const m = line.match(/"usagePercentage":\s*([\d.]+)/);
        if (m) kiroSess.contextPct = Math.max(kiroSess.contextPct, parseFloat(m[1]));
        // Créditos por turno: payload.promptTurnSummaries[].usage
        if (line.includes('"promptTurnSummaries"')) {
          try {
            const d = JSON.parse(line);
            const arr = (d.payload && d.payload.promptTurnSummaries) || [];
            const credits = arr.reduce((a, x) => a + num(x.usage), 0);
            if (credits > 0) {
              const ev = { ts: d.timestamp || null, credits };
              kiroSess.credits += credits;
              kiroSess.turns++;
              kiroSess.events.push(ev);
              agg.kiroCredits += credits;
              agg.kiroEvents.push(ev);
            }
          } catch {}
        }
      }
      agg.kiroSessions.push(kiroSess);
      continue;
    }
    const sess = { name: entry.name.replace('.jsonl',''), input:0, output:0, cacheRead:0, cacheWrite:0, messages:0, firstTs:null, lastTs:null, events: [], refs: tkIntentRefs(text) };
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      let d; try { d = JSON.parse(line); } catch { continue; }
      const usage = d.message?.usage;
      if (!usage) continue;
      const model = d.message?.model || 'desconhecido';
      sess.messages++; agg.messages++;
      sess.input += num(usage.input_tokens); agg.input += num(usage.input_tokens);
      sess.output += num(usage.output_tokens); agg.output += num(usage.output_tokens);
      sess.cacheRead += num(usage.cache_read_input_tokens); agg.cacheRead += num(usage.cache_read_input_tokens);
      sess.cacheWrite += num(usage.cache_creation_input_tokens); agg.cacheWrite += num(usage.cache_creation_input_tokens);
      if (!agg.byModel[model]) agg.byModel[model] = { input:0, output:0, messages:0 };
      agg.byModel[model].input += num(usage.input_tokens);
      agg.byModel[model].output += num(usage.output_tokens);
      agg.byModel[model].messages++;
      const ev = { ts: d.timestamp || null, model,
        i: num(usage.input_tokens), o: num(usage.output_tokens),
        cr: num(usage.cache_read_input_tokens), cw: num(usage.cache_creation_input_tokens) };
      agg.events.push(ev);
      sess.events.push(ev);
      if (d.timestamp) {
        if (!sess.firstTs || d.timestamp < sess.firstTs) sess.firstTs = d.timestamp;
        if (!sess.lastTs || d.timestamp > sess.lastTs) sess.lastTs = d.timestamp;
      }
    }
    if (sess.messages > 0) agg.sessions.push(sess);
  }
  agg.sessions.sort((a,b) => (b.lastTs||'').localeCompare(a.lastTs||''));
  // lastModifiedAt do Kiro é texto ISO: subtrair dava NaN e a lista saía fora de ordem
  agg.kiroSessions.sort((a,b) => (tkTime(b.lastModifiedAt) || 0) - (tkTime(a.lastModifiedAt) || 0));
  tokenData = tkNormalize(agg);
}

function fmtTokens(n) {
  n = num(n);
  if (n >= 1000000) return (n/1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n/1000).toFixed(1) + 'k';
  return String(n);
}

// Preços de referência em USD por 1M de tokens [regex do modelo, input, output].
// Cache read = 0.1x input; cache write = 1.25x input. Ajuste conforme contrato/região.
const PRICING = [
  [/opus/i, 15, 75],
  [/sonnet/i, 3, 15],
  [/haiku/i, 0.8, 4],
];
const PRICING_DEFAULT = [3, 15];

function priceFor(model) {
  for (const [rx, i, o] of PRICING) if (rx.test(model || '')) return [i, o];
  return PRICING_DEFAULT;
}

function eventCost(ev) {
  const [pi, po] = priceFor(ev.model);
  return (ev.i * pi + ev.o * po + ev.cr * pi * 0.1 + ev.cw * pi * 1.25) / 1e6;
}

// Onde um turno cai: { stage, unit? } ou null. Fora da Construction por unit vale a janela
// [started_at, completed_at] do runtime-graph. No unit-major a 3.1 fica aberta a
// Construction inteira e engolia todos os turnos; ali cada UNIT_STARTED/RESUMED do audit
// abre um trecho que vai até o próximo, e esse trecho diz a stage e a unit do turno.
function tkStageLocator(graph, audit) {
  const stages = ((graph && graph.stages) || []).filter(s => s.started_at).map(s => ({
    slug: s.stage_slug, a: tkTime(s.started_at), b: s.completed_at ? tkTime(s.completed_at) : Infinity,
  }));
  const perUnit = new Set(typeof UB_UNIT_STAGES !== 'undefined' ? UB_UNIT_STAGES : []);
  const segs = (audit && typeof parseAuditUnits === 'function' ? parseAuditUnits(audit).segments : [])
    .map(s => ({ t: tkTime(s.ts), stage: s.stage, unit: s.unit })).filter(s => !isNaN(s.t));
  return ts => {
    const t = tkTime(ts);
    if (isNaN(t)) return null;
    if (segs.length && t >= segs[0].t) {
      // stage que roda uma vez só (build-and-test, ci-pipeline…) vence o trecho de unit
      const own = stages.find(s => !perUnit.has(s.slug) && t >= s.a && t <= s.b);
      if (own) return { stage: own.slug };
      let lo = 0, hi = segs.length - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (segs[mid].t <= t) lo = mid; else hi = mid - 1; }
      return { stage: segs[lo].stage, unit: segs[lo].unit };
    }
    const s = stages.find(s => t >= s.a && t <= s.b);
    return s ? { stage: s.slug } : null;
  };
}

// Linhas na ordem do workflow (não na ordem em que os turnos aparecem); __outside por último.
function tkOrderStages(rows, graph) {
  const order = (typeof PHASES !== 'undefined' ? PHASES.flatMap(p => p.stages) : []);
  for (const s of (graph && graph.stages) || []) if (!order.includes(s.stage_slug)) order.push(s.stage_slug);
  const idx = k => (k === '__outside' ? Infinity : (order.indexOf(k) + 1 || order.length + 1));
  return [...rows.entries()].sort((a, b) => idx(a[0]) - idx(b[0]));
}
function tkOrderUnits(rows) {
  return [...rows.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
}

// Custo estimado por stage (e por unit no unit-major). locate: tkStageLocator(graph, audit).
function computeStageCosts(graph, events, locate) {
  if (!graph || !graph.stages || !graph.stages.length || !events || !events.length) return null;
  const where = locate || tkStageLocator(graph, null);
  const rows = new Map(), units = new Map();
  const add = (map, key, ev) => {
    const r = map.get(key) || { input: 0, output: 0, cost: 0, messages: 0 };
    r.input += ev.i; r.output += ev.o; r.cost += eventCost(ev); r.messages++;
    map.set(key, r);
  };
  for (const ev of events) {
    const w = where(ev.ts);
    add(rows, w ? w.stage : '__outside', ev);
    if (w && w.unit) add(units, w.unit, ev);
  }
  let total = 0;
  for (const r of rows.values()) total += r.cost;
  return { rows: tkOrderStages(rows, graph), units: tkOrderUnits(units), total };
}

function fmtMoney(v) {
  return '$' + (v >= 100 ? v.toFixed(0) : v.toFixed(2));
}

// Créditos do Kiro por stage (e por unit no unit-major): mesma atribuição dos turnos
function computeStageCredits(graph, kiroEvents, locate) {
  if (!graph || !graph.stages || !graph.stages.length || !kiroEvents || !kiroEvents.length) return null;
  const where = locate || tkStageLocator(graph, null);
  const rows = new Map(), units = new Map();
  const add = (map, key, ev) => {
    const r = map.get(key) || { credits: 0, turns: 0 };
    r.credits += ev.credits; r.turns++;
    map.set(key, r);
  };
  for (const ev of kiroEvents) {
    const w = where(ev.ts);
    add(rows, w ? w.stage : '__outside', ev);
    if (w && w.unit) add(units, w.unit, ev);
  }
  let total = 0;
  for (const r of rows.values()) total += r.credits;
  return { rows: tkOrderStages(rows, graph), units: tkOrderUnits(units), total };
}

// ---- Recorte por intent ----
// Janela do intent: do início do workflow até a conclusão (em andamento: sem fim).
function tkIntentWindow(intent) {
  if (!intent) return null;
  const st = parseState(intent.state);
  const g = intent.graph || {};
  const a = tkTime(g.started_at || st.startDate);
  if (isNaN(a)) return null;
  let b = Infinity;
  if (intent.status === 'completed' || /^completed$/i.test(st.status || '')) {
    const ends = (g.stages || []).map(s => tkTime(s.completed_at)).concat([tkTime(st.lastUpdated)]).filter(x => !isNaN(x));
    if (ends.length) b = ends.reduce((m, x) => (x > m ? x : m), -Infinity);
  }
  return { a, b };
}

// Uma sessão recortada: só os turnos dentro da janela, com totais e datas recalculados.
function tkSessionIn(s, win, kind) {
  if (!Array.isArray(s.events)) return s; // formato antigo, sem turnos por sessão
  const evs = win ? s.events.filter(e => { const t = tkTime(e.ts); return !isNaN(t) && t >= win.a && t <= win.b; }) : s.events;
  // reduce, não Math.min(...): uma sessão longa tem milhares de turnos
  let lo = Infinity, hi = -Infinity;
  for (const e of evs) { const t = tkTime(e.ts); if (!isNaN(t)) { if (t < lo) lo = t; if (t > hi) hi = t; } }
  const first = isFinite(lo) ? new Date(lo).toISOString() : null;
  const last = isFinite(hi) ? new Date(hi).toISOString() : null;
  if (kind === 'kiro') {
    return Object.assign({}, s, { events: evs, turns: evs.length, credits: evs.reduce((a, e) => a + (e.credits || 0), 0), firstTs: first, lastTs: last });
  }
  const sum = k => evs.reduce((a, e) => a + (e[k] || 0), 0);
  return Object.assign({}, s, { events: evs, messages: evs.length, input: sum('i'), output: sum('o'), cacheRead: sum('cr'), cacheWrite: sum('cw'), firstTs: first, lastTs: last });
}

// Sessões que contam para o intent: as que citam a pasta dele; sem nenhuma, todas, só
// com os turnos dentro do período do intent. scope 'all' devolve a pasta inteira.
// mode: 'refs' | 'window' | 'all' | 'legacy' (dados sem turnos por sessão).
function tkView(sessions, intent, scope, kind) {
  const list = sessions || [];
  const byLast = (x, y) => (tkTime(y.lastTs || y.lastModifiedAt) || 0) - (tkTime(x.lastTs || x.lastModifiedAt) || 0);
  if (!list.some(s => Array.isArray(s.events))) return { mode: 'legacy', sessions: list.slice(), cited: 0, win: null };
  if (scope === 'all' || !intent) {
    return { mode: 'all', sessions: list.map(s => tkSessionIn(s, null, kind)).sort(byLast), cited: 0, win: null };
  }
  const win = tkIntentWindow(intent);
  const dir = intent.dirName || '';
  const cited = dir ? list.filter(s => (s.refs || []).includes(dir)) : [];
  // sem sessão citando e sem data de início não há recorte possível: é a pasta inteira
  if (!cited.length && !win) return { mode: 'all', sessions: list.map(s => tkSessionIn(s, null, kind)).sort(byLast), cited: 0, win: null };
  const base = cited.length ? cited : list;
  const out = base.map(s => tkSessionIn(s, win, kind)).filter(s => s.events.length).sort(byLast);
  return { mode: cited.length ? 'refs' : 'window', sessions: out, cited: cited.length, win };
}
