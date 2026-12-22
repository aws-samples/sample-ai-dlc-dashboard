// PART 23: Units & Bolts — dimensão de execução da Construction.
// Fontes (todas opcionais; nada aqui pode derrubar a aba Workflow):
//   inception/units-generation/unit-of-work-dependency.md → DAG (bloco ```yaml units:)
//   inception/units-generation/unit-of-work.md            → descrição por unit
//   inception/delivery-planning/bolt-plan.md              → sequência de Bolts
//   aidlc-state.md  (### CONSTRUCTION PHASE / "Per unit: X") → progresso por unit (formato antigo)
//   aidlc-state.md  (## Runtime State: Active Unit / Unit Stage / Unit State) → unit atual
//   audit/*.md      (BOLT_STARTED / BOLT_COMPLETED / BOLT_FAILED) → estado runtime
//   audit/*.md      (UNIT_STARTED / RESUMED / PAUSED / COMPLETED / SKIPPED por stage+unit,
//                    SWARM_UNIT_CONVERGED / FAILED, CHECKPOINT_VERIFICATION_RECORDED)
//                    → progresso por unit no unit-major (Construction Iteration: unit-major).
//                    Nesse modo o checkbox de 3.1 fica [-] até a última unit passar e 3.2→3.5
//                    ficam [ ]: o progresso real só existe no audit.
//
// Gatilho em 3 estados (não amarrado à fase): existem units?
//   none    → sem units (ex.: intent classic sem decomposição) — grade normal
//   preview → units geradas, Construction ainda não começou — card compacto + grade
//   full    → Construction ativa — painel cheio; grade recolhida
//   history → Construction encerrada — resumo read-only + grade

// Stages que rodam POR UNIT (3.1→3.5). build-and-test e ci-pipeline rodam uma vez no fim.
const UB_UNIT_STAGES = ['functional-design', 'nfr-requirements', 'nfr-design', 'infrastructure-design', 'code-generation'];
let ubGridOpen = false; // grade recolhida no modo full — sobrevive ao auto-refresh

function ubSlug(s) {
  return String(s || '').toLowerCase().replace(/[`*_]/g, '').trim().replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '');
}
function ubCk(ch) {
  return ch === 'x' ? 'done' : ch === '-' ? 'active' : ch === '?' ? 'awaiting' : ch === 'R' ? 'revising' : ch === 'S' ? 'skipped' : 'pending';
}
function ubRx(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

// DAG: bloco yaml obrigatório da stage 2.7 (fonte que o runtime usa pro fan-out).
function parseUnitsDag(md) {
  if (!md) return [];
  const blocks = [...md.matchAll(/```ya?ml[^\n]*\n([\s\S]*?)```/g)].map(m => m[1]);
  const block = blocks.find(b => /^\s*units\s*:/m.test(b));
  if (!block) return [];
  const units = [];
  let cur = null, inDeps = false;
  const unq = s => s.trim().replace(/^["']|["']$/g, '');
  for (const raw of block.split('\n')) {
    const line = raw.replace(/\s+#.*$/, '');
    let m;
    if ((m = line.match(/^\s*-\s*name\s*:\s*(.+?)\s*$/))) {
      cur = { name: unq(m[1]), kind: '', deps: [] }; units.push(cur); inDeps = false; continue;
    }
    if (!cur) continue;
    if ((m = line.match(/^\s*kind\s*:\s*(.+?)\s*$/))) { cur.kind = unq(m[1]); inDeps = false; continue; }
    if ((m = line.match(/^\s*depends_on\s*:\s*\[(.*)\]\s*$/))) {
      cur.deps = m[1].split(',').map(unq).filter(Boolean); inDeps = false; continue;
    }
    if (/^\s*depends_on\s*:\s*$/.test(line)) { inDeps = true; continue; }
    if (inDeps && (m = line.match(/^\s*-\s*(.+?)\s*$/))) { cur.deps.push(unq(m[1])); continue; }
    if (/\S/.test(line)) inDeps = false;
  }
  return units.filter(u => u.name);
}

// unit-of-work.md: seções "## Unit: <nome>" (formato dos fixtures oficiais) + tabela U{n}/diretório.
function parseUnitOfWork(md) {
  if (!md) return [];
  const out = [];
  const heads = [...md.matchAll(/^#{2,4}\s+(?:Unit\s*(U\d+)?\s*[:—–-]\s*|(U\d+)\s*[:—–-]\s*)(.+?)\s*$/gm)];
  heads.forEach((h, i) => {
    const body = md.slice(h.index + h[0].length, i + 1 < heads.length ? heads[i + 1].index : md.length);
    const descM = body.match(/###\s*Description\s*\n+([^\n#|][^\n]*)/i) || body.match(/\n\s*([^\s#|\-*>][^\n]{10,})/);
    out.push({ name: h[3].replace(/[`*]/g, '').trim(), id: h[1] || h[2] || '', desc: descM ? descM[1].trim() : '' });
  });
  // tabela "| U1 | u1-desc | ..." → id por diretório
  for (const r of md.matchAll(/^\|\s*`?(U\d+)`?\s*\|\s*`?(u\d+-[\w.-]+)`?\s*\|/gm)) {
    const dirName = r[2].replace(/^u\d+-/, '');
    const hit = out.find(u => ubSlug(u.name) === ubSlug(dirName));
    if (hit) hit.id = hit.id || r[1];
    else out.push({ name: dirName, id: r[1], desc: '' });
  }
  return out;
}

// bolt-plan.md: "## Bolt 1 — título", "## B1. título" (ou tabela "| Bolt 1 | ... |").
// Units casadas pelo nome do diretório; sem nome, pelo código curto (U1 ↔ u1-…).
function parseBoltPlan(md, unitNames) {
  if (!md) return [];
  const names = unitNames || [];
  const unitsIn = text => names.filter(n =>
    new RegExp('(^|[^a-z0-9-])' + ubRx(n) + '([^a-z0-9-]|$)', 'i').test(text));
  // "U1 Esqueleto e catálogo" → u1-esqueleto-catalogo. Só o 1º código: numa linha de tabela
  // os seguintes costumam ser a coluna "depende de".
  const codeOf = n => { const m = String(n).match(/^u(\d+)-/i); return m ? 'U' + m[1] : ''; };
  const firstCodeUnit = text => {
    const m = String(text).match(/\bU(\d+)\b/);
    if (!m) return [];
    const hit = names.find(n => codeOf(n) === 'U' + m[1]);
    return hit ? [hit] : [];
  };
  const walkRx = /walking[\s-]*skeleton\**\s*[:|]\s*\**\s*(yes|true|sim|s[ií]|✓|✅)/i;
  const bolts = [];
  // 2ª alternativa: "## B1." / "## B2 —" (o B grudado no número, como a v2 escreve em pt-BR)
  const heads = [...md.matchAll(/^#{2,4}\s+(?:.*?\bBolt\s*#?\s*(\d+)\b|B(\d+)\b)(.*)$/gim)];
  heads.forEach((h, i) => {
    const body = md.slice(h.index + h[0].length, i + 1 < heads.length ? heads[i + 1].index : md.length);
    // nome do diretório entre parênteses no título já aparece na linha de units
    const title = h[3].replace(/^[\s:—–\-.)]+/, '').replace(/[*`]/g, '')
      .replace(/\s*\(\s*u\d+-[\w.-]+\s*\)/gi, '').trim();
    // A unit do título vence o corpo: o corpo cita as dependências pelo nome também.
    const inHead = unitsIn(h[0]);
    let units = inHead.length ? inHead : unitsIn(body + ' ' + h[0]);
    if (!units.length) units = firstCodeUnit(h[0]);
    bolts.push({
      n: parseInt(h[1] || h[2], 10), title,
      units,
      walking: /walking[\s-]*skeleton/i.test(h[0]) || walkRx.test(body),
    });
  });
  if (!bolts.length) {
    for (const r of md.matchAll(/^\|\s*\**\s*(?:Bolt\s*)?#?\s*(\d+)\s*\**\s*\|(.*)$/gim)) {
      const byName = unitsIn(r[2]);
      bolts.push({ n: parseInt(r[1], 10), title: '', units: byName.length ? byName : firstCodeUnit(r[2]), walking: /walking[\s-]*skeleton/i.test(r[2]) });
    }
  }
  const seen = new Set();
  return bolts.filter(b => !seen.has(b.n) && seen.add(b.n)).sort((a, b) => a.n - b.n);
}

// Blocos "Per unit: X" na seção de Construction do aidlc-state.md.
function parseStatePerUnit(stateMd) {
  const res = {};
  if (!stateMd) return res;
  const sec = stateMd.match(/###\s*CONSTRUCTION PHASE[^\n]*\n([\s\S]*?)(?=\n###?\s|$)/i);
  if (!sec) return res;
  let cur = [];
  for (const line of sec[1].split('\n')) {
    const pu = line.match(/^\s*Per unit:\s*(.+?)\s*$/i);
    if (pu) {
      cur = /^\[?\s*TBD\s*\]?$/i.test(pu[1]) ? [] : pu[1].split(',').map(s => s.trim()).filter(Boolean);
      cur.forEach(n => { res[n] = res[n] || {}; });
      continue;
    }
    const ck = line.match(/- \[(.)\] (\S+) [—–-] (\w+)/);
    if (ck && cur.length) {
      const st = ck[3].toUpperCase() === 'SKIP' ? 'skipped' : ubCk(ck[1]);
      cur.forEach(n => { res[n][ck[2]] = st; });
    }
  }
  return res;
}

// Eventos do audit que movem units, lidos num passe só e em ordem cronológica. O audit
// passa de 1 MB numa Construction longa e é lido pelo cabeçalho, pela aba Workflow e
// pela de créditos no mesmo render: cache pelo array + tamanho do conteúdo.
const UB_AUDIT_EVENTS = /^(BOLT_(STARTED|COMPLETED|FAILED)|UNIT_(STARTED|RESUMED|PAUSED|COMPLETED|SKIPPED)|SWARM_UNIT_(CONVERGED|FAILED)|CHECKPOINT_VERIFICATION_RECORDED)$/;
const ubAuditCache = new WeakMap();

function parseAuditUnits(audit) {
  const list = Array.isArray(audit) ? audit : [];
  const size = list.reduce((a, f) => a + String((f && f.content) || '').length, 0);
  const hit = ubAuditCache.get(list);
  if (hit && hit.size === size) return hit.value;

  const events = [];
  for (const f of list) {
    for (const section of String((f && f.content) || '').split('---')) {
      if (!/\*\*Event\*\*:\s*(BOLT_|UNIT_|SWARM_UNIT_|CHECKPOINT_VERIFICATION)/.test(section)) continue;
      const fields = {};
      for (const m of section.matchAll(/\*\*([\w ]+)\*\*:\s*(.+)/g)) fields[m[1].trim().toLowerCase()] = m[2].trim();
      if (fields.timestamp && UB_AUDIT_EVENTS.test(fields.event || '')) events.push(fields);
    }
  }
  events.sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  const bolts = {};        // unit -> { status, batch, walking, error }   (BOLT_*)
  const units = {};        // unit -> stage -> { status, ts, reason, next, aside }  (UNIT_*)
  const failed = {};       // unit -> motivo                               (SWARM_UNIT_FAILED)
  const checkpoints = {};  // unit -> { kind, verified, ts }
  const segments = [];     // início de cada trecho de trabalho: { ts, unit, stage }
  const split = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
  const setUnit = (u, stage, rec) => { (units[u] = units[u] || {})[stage] = rec; };

  for (const e of events) {
    const ev = e.event;
    if (ev.startsWith('BOLT_')) {
      let targets;
      if (ev === 'BOLT_FAILED') targets = split(e['bolt slug'] || e['failed bolt']);
      else targets = e['bolt slug'] ? [e['bolt slug']] : split(e['bolt names']);
      const status = ev === 'BOLT_STARTED' ? 'running' : ev === 'BOLT_COMPLETED' ? 'done' : 'failed';
      for (const n of targets) {
        const prev = bolts[n] || {};
        bolts[n] = { status, batch: e['batch number'] || prev.batch || '', walking: e['walking skeleton'] === 'true' || prev.walking || false, error: e['error summary'] || '' };
      }
      continue;
    }
    const unit = e.unit || e['unit name'];
    if (!unit) continue;
    const stage = e.stage || '';
    const ts = e.timestamp;
    if (ev === 'UNIT_STARTED' || ev === 'UNIT_RESUMED') {
      if (stage) { setUnit(unit, stage, { status: 'active', ts }); segments.push({ ts, unit, stage }); }
    } else if (ev === 'UNIT_PAUSED') {
      if (stage) setUnit(unit, stage, { status: 'paused', ts, reason: e.reason || '', next: e['next action'] || '', aside: e['set aside for'] || '' });
    } else if (ev === 'UNIT_COMPLETED' || ev === 'SWARM_UNIT_CONVERGED') {
      if (stage) setUnit(unit, stage, { status: 'done', ts });
      if (ev === 'SWARM_UNIT_CONVERGED') delete failed[unit];
    } else if (ev === 'UNIT_SKIPPED') {
      if (stage) setUnit(unit, stage, { status: 'skipped', ts, reason: e.reason || '' });
    } else if (ev === 'SWARM_UNIT_FAILED') {
      failed[unit] = e.reason || '';
    } else if (ev === 'CHECKPOINT_VERIFICATION_RECORDED') {
      checkpoints[unit] = { kind: e.kind || '', verified: /^true$/i.test(e.verified || ''), ts };
    }
  }
  const value = { bolts, units, failed, checkpoints, segments };
  ubAuditCache.set(list, { size, value });
  return value;
}

// Eventos de Bolt do audit → último estado por unit (cronológico).
function parseBoltEvents(audit) {
  return parseAuditUnits(audit).bolts;
}

// Procura a chave de um mapa por nome exato ou pelo slug normalizado.
function ubPick(map, name) {
  if (!map) return null;
  if (map[name]) return map[name];
  const k = Object.keys(map).find(x => ubSlug(x) === ubSlug(name));
  return k ? map[k] : null;
}

function unitsPanelMode(state, units, intent) {
  if (!units.length) return 'none';
  const ph = state.phases || {};
  const cur = (state.currentPhase || '').toLowerCase();
  const c = (ph.construction || '').toLowerCase();
  const o = (ph.operation || '').toLowerCase();
  if (cur === 'operation' || ['verified', 'completed'].includes(c) || ['active', 'verified', 'completed'].includes(o)
    || (intent && intent.status === 'completed')) return 'history';
  const conStages = (PHASES.find(p => p.id === 'construction') || { stages: [] }).stages;
  if (cur === 'construction' || c === 'active' || conStages.some(s => ['active', 'done', 'awaiting', 'revising'].includes(state.stages?.[s]?.status))) return 'full';
  return 'preview';
}

// Modelo consolidado: units (DAG manda; unit-of-work e state completam) + bolts + contagens.
function buildUnitsModel(intent, state) {
  const dag = parseUnitsDag(intent.unitsDag);
  const uow = parseUnitOfWork(intent.unitsDoc);
  const perUnit = parseStatePerUnit(intent.state);
  const au = parseAuditUnits(intent.audit);
  const rt = au.bolts;

  const units = [];
  const find = n => units.find(u => ubSlug(u.name) === ubSlug(n));
  dag.forEach(d => units.push({ name: d.name, kind: d.kind, deps: d.deps, id: '', desc: '' }));
  uow.forEach(w => {
    const hit = find(w.name);
    if (hit) { hit.id = hit.id || w.id; hit.desc = hit.desc || w.desc; }
    else if (!dag.length) units.push({ name: w.name, kind: '', deps: [], id: w.id, desc: w.desc });
  });
  Object.keys(perUnit).forEach(n => { if (!find(n)) units.push({ name: n, kind: '', deps: [], id: '', desc: '' }); });
  Object.keys(au.units).forEach(n => { if (!find(n)) units.push({ name: n, kind: '', deps: [], id: '', desc: '' }); });

  const mode = unitsPanelMode(state, units, intent);
  const closed = mode === 'history';
  const unitMajor = /unit-major/i.test(state.constructionIteration || '');
  // No unit-major "Current Stage" fica preso em 3.1: não serve de stage atual da unit
  const activeStage = unitMajor ? '' : (state.currentStage || '');

  units.forEach(u => {
    const st = Object.assign({}, ubPick(perUnit, u.name) || {});
    const evs = ubPick(au.units, u.name) || {};
    for (const [stage, rec] of Object.entries(evs)) st[stage] = rec.status;
    // Espelho do runtime no aidlc-state.md: cobre um ciclo em que o audit não foi lido
    const isActive = state.activeUnit && ubSlug(state.activeUnit) === ubSlug(u.name);
    if (isActive && state.unitStage && !evs[state.unitStage]) st[state.unitStage] = /paused/i.test(state.unitState || '') ? 'paused' : 'active';
    const r = ubPick(rt, u.name);
    const swarmFail = ubPick(au.failed, u.name);
    let pills = UB_UNIT_STAGES.map(s => st[s] || 'pending');
    const listed = Object.keys(st).length > 0;
    const busy = p => p === 'active' || p === 'awaiting' || p === 'revising';
    let status;
    if ((r && r.status === 'failed') || swarmFail !== null) status = 'failed';
    else if ((r && r.status === 'done') || (listed && pills.every(p => p === 'done' || p === 'skipped')) || closed) status = 'done';
    else if (pills.some(busy)) status = 'running';
    else if (pills.some(p => p === 'paused')) status = 'paused';
    else if ((r && r.status === 'running') || pills.some(p => p !== 'pending' && p !== 'skipped')) status = 'running';
    else status = 'queued';
    if (status === 'done') pills = pills.map(p => (p === 'skipped' ? p : 'done'));
    u.status = status;
    u.pills = pills;
    u.batch = r ? r.batch : '';
    u.error = r && r.error ? r.error : (swarmFail || '');
    u.current = status === 'running'
      ? (UB_UNIT_STAGES[pills.findIndex(busy)] || (isActive && state.unitStage) || (UB_UNIT_STAGES.includes(activeStage) ? activeStage : ''))
      : '';
    u.pause = null;
    if (status === 'paused') {
      const stage = UB_UNIT_STAGES[pills.indexOf('paused')];
      const rec = evs[stage] || {};
      u.pause = { stage, reason: rec.reason || (isActive ? state.unitPauseReason : '') || '', next: rec.next || (isActive ? state.unitNextAction : '') || '' };
    }
    const ck = ubPick(au.checkpoints, u.name);
    u.checkpoint = ck && ck.verified ? ck : null;
  });

  const bolts = parseBoltPlan(intent.boltPlan, units.map(u => u.name));
  bolts.forEach(b => {
    const us = b.units.map(n => find(n)).filter(Boolean);
    if (!us.length) b.status = closed ? 'done' : 'queued';
    else if (us.some(u => u.status === 'failed')) b.status = 'failed';
    else if (us.every(u => u.status === 'done')) b.status = 'done';
    else if (us.some(u => u.status === 'running')) b.status = 'running';
    else if (us.some(u => u.status === 'paused')) b.status = 'paused';
    else if (us.some(u => u.status !== 'queued')) b.status = 'running';
    else b.status = 'queued';
    // o checkpoint "skeleton" do engine é a prova de que o Bolt foi a fatia de ponta a ponta
    if (us.some(u => u.checkpoint && u.checkpoint.kind === 'skeleton')) b.walking = true;
    us.forEach(u => { if (!u.bolt) u.bolt = b.n; });
  });

  const count = (arr, s) => arr.filter(x => x.status === s).length;
  // Sem bolt-plan, a unidade de execução contada é a própria unit (runtime: 1 Bolt por unit)
  const track = bolts.length ? bolts : units;
  return {
    mode, units, bolts, unitMajor,
    unitsDone: count(units, 'done'),
    done: count(track, 'done'), running: count(track, 'running'),
    queued: count(track, 'queued'), failed: count(track, 'failed'), paused: count(track, 'paused'),
    trackIsBolts: bolts.length > 0,
  };
}

// Unit-major: o checkbox de cada stage por unit (3.1→3.5) só fecha quando a última unit
// passa, então o estado sozinho mostra a Construction parada. Aqui o status dessas stages
// passa a refletir as units: concluída quando todas passaram, em andamento quando alguma
// já começou. state.unitProgress guarda a contagem para a grade e a barra de progresso.
function applyUnitProgress(state, intent) {
  if (!state || !state.stages || !intent) return state;
  const m = buildUnitsModel(intent, state);
  if (m.mode !== 'full' || !m.units.length) return state;
  state.unitProgress = {};
  UB_UNIT_STAGES.forEach((slug, i) => {
    const st = state.stages[slug];
    if (!st || st.action !== 'EXECUTE') return;
    const counted = m.units.map(u => u.pills[i]).filter(p => p !== 'skipped');
    if (!counted.length) return;
    const done = counted.filter(p => p === 'done').length;
    const busy = counted.some(p => p === 'active' || p === 'awaiting' || p === 'revising' || p === 'paused');
    state.unitProgress[slug] = { done, total: counted.length };
    if (st.status === 'awaiting' || st.status === 'revising') return; // gate aberto vence
    if (done === counted.length) st.status = 'done';
    else if ((done > 0 || busy) && st.status === 'pending') st.status = 'active';
  });
  return state;
}

// Estado do intent pronto para renderizar: aidlc-state.md + progresso por unit do audit.
function intentState(intent) {
  const s = parseState(intent && intent.state);
  try { applyUnitProgress(s, intent); } catch (e) { console.warn('progresso por unit:', e); }
  return s;
}

// ---- Render ----
const UB_COLOR = { done: 'var(--green)', running: 'var(--yellow)', failed: 'var(--red)', queued: 'var(--border)', pending: 'var(--border)', skipped: 'var(--surface2)', active: 'var(--yellow)', awaiting: 'var(--blue)', revising: 'var(--purple)', paused: 'var(--blue)' };

function ubStat(value, label, color) {
  return `<div class="ub-stat"><div class="ub-stat-v"${color ? ` style="color:${color}"` : ''}>${value}</div><div class="ub-stat-l">${label}</div></div>`;
}
function ubSegBar(items) {
  if (!items.length) return '';
  return `<div class="ub-seg" role="img" aria-label="${esc(items.map(i => i.status).join(', '))}">${items.map(i =>
    `<span style="background:${UB_COLOR[i.status] || UB_COLOR.queued}" title="${esc((i.n ? 'Bolt ' + i.n : i.name) + ' · ' + t('ubSt_' + i.status))}"></span>`).join('')}</div>`;
}
function ubBadge(status, text) {
  return `<span class="ub-badge ub-${esc(status)}">${esc(text)}</span>`;
}
function ubStatusIcon(s) { return s === 'done' ? '✓' : s === 'running' ? '⏳' : s === 'failed' ? '✗' : s === 'paused' ? '⏸' : '○'; }

function renderUnitCard(u, m) {
  const label = u.status === 'queued' ? t('ubSt_queued') : `${ubStatusIcon(u.status)} ${u.bolt ? 'bolt ' + u.bolt : t('ubSt_' + u.status)}`;
  const deps = u.deps.length ? `${t('ubDependsOn')}: ${u.deps.map(esc).join(', ')}` : t('ubNoDeps');
  const meta = [u.id, u.kind].filter(Boolean).map(esc).join(' · ');
  const pills = u.pills.map((p, i) =>
    `<span class="ub-pill" style="background:${UB_COLOR[p] || UB_COLOR.pending}" title="${esc((WF_STAGE_LABEL[UB_UNIT_STAGES[i]] || UB_UNIT_STAGES[i]) + ' · ' + t('ubSt_' + p))}"></span>`).join('');
  let foot = '';
  const stageName = s => WF_STAGE_LABEL[s] || s;
  if (u.current) foot = `<div class="ub-unit-foot" style="color:var(--yellow)">● ${esc(stageName(u.current))}</div>`;
  else if (u.status === 'paused' && u.pause) {
    const why = u.pause.reason ? ` · ${esc(u.pause.reason)}` : '';
    const next = u.pause.next ? `<br><span style="color:var(--text-muted)">${esc(t('ubPauseNext'))}: ${esc(u.pause.next)}</span>` : '';
    foot = `<div class="ub-unit-foot" style="color:var(--blue)">⏸ ${esc(tf('ubPausedAt', { stage: stageName(u.pause.stage) }))}${why}${next}</div>`;
  }
  else if (u.status === 'failed' && u.error) foot = `<div class="ub-unit-foot" style="color:var(--red)">✗ ${esc(u.error)}</div>`;
  else if (u.status === 'done' && u.checkpoint) foot = `<div class="ub-unit-foot" style="color:var(--green)">${u.checkpoint.kind === 'skeleton' ? '🦴 ' : '✓ '}${esc(t('ubCheckpointOk'))}</div>`;
  return `<div class="ub-unit ub-unit-${esc(u.status)}" title="${esc(u.desc)}">
    <div class="ub-unit-head"><div class="ub-unit-name">${esc(u.name)}</div>${ubBadge(u.status, label)}</div>
    <div class="ub-unit-meta">${meta ? meta + ' · ' : ''}${deps}</div>
    <div class="ub-pills">${pills}</div>${foot}
  </div>`;
}

function renderBoltTrack(m) {
  if (!m.bolts.length) return '';
  const chips = m.bolts.map(b => `<div class="ub-bolt ub-bolt-${esc(b.status)}">
      <div class="ub-bolt-head"><b>Bolt ${b.n}</b>${b.walking ? ` <span class="ub-ws" title="${t('ubWalking')}">🦴</span>` : ''}<span class="ub-bolt-st">${ubStatusIcon(b.status)}</span></div>
      ${b.title ? `<div class="ub-bolt-title">${esc(b.title)}</div>` : ''}
      <div class="ub-bolt-units">${b.units.length ? b.units.map(esc).join(', ') : '—'}</div>
    </div>`).join('<span class="ub-bolt-arrow" aria-hidden="true">→</span>');
  return `<div class="ub-sec-title">${t('ubBoltTrack')}</div><div class="ub-track">${chips}</div>`;
}

function renderUnitsStats(m) {
  const boltsLbl = m.trackIsBolts ? t('ubBoltsPlanned') : t('ubBoltsNoPlan');
  return `<div class="ub-stats">
      ${ubStat(m.units.length, t('ubUnits'))}
      <div class="ub-sep"></div>
      ${ubStat(m.trackIsBolts ? m.bolts.length : '—', boltsLbl)}
      ${ubStat(m.done, t('ubDone'), 'var(--green)')}
      ${ubStat(m.running, t('ubRunning'), 'var(--yellow)')}
      ${m.paused ? ubStat(m.paused, t('ubPaused'), 'var(--blue)') : ''}
      ${ubStat(m.queued, t('ubQueued'), 'var(--text-muted)')}
      ${m.failed ? ubStat(m.failed, t('ubFailed'), 'var(--red)') : ''}
    </div>`;
}

function renderUnitsPanel(intent, state, model) {
  if (!intent) return '';
  const m = model || buildUnitsModel(intent, state);
  if (m.mode === 'none') return '';
  const track = m.trackIsBolts ? m.bolts : m.units;
  const src = `<div class="ub-src">${t('ubSource')} <code>unit-of-work-dependency.md</code> · <code>unit-of-work.md</code> · <code>bolt-plan.md</code> · <code>aidlc-state.md</code> · audit</div>`;

  if (m.mode === 'preview') {
    const boltLine = m.bolts.length
      ? m.bolts.map(b => `<span class="ub-mini"><b>Bolt ${b.n}</b>${b.walking ? ' 🦴' : ''} ${b.units.length ? '· ' + b.units.map(esc).join(', ') : ''}</span>`).join('')
      : m.units.map(u => `<span class="ub-mini">${esc(u.name)}</span>`).join('');
    return `<div class="card ub-card ub-preview" data-ub-mode="preview">
      <div class="ub-head"><div class="ub-title">📦 ${t('ubPlanTitle')}</div>
        <div class="ub-head-sum">${tf('ubPlanSum', { u: m.units.length, b: m.bolts.length || '—' })}</div></div>
      <div class="ub-minis">${boltLine}</div>
      <div class="ub-note">${t('ubPreviewNote')}</div>
    </div>`;
  }

  if (m.mode === 'history') {
    return `<div class="card ub-card ub-history" data-ub-mode="history">
      <div class="ub-head"><div class="ub-title">✅ ${t('ubHistTitle')}</div>
        <div class="ub-head-sum">${tf('ubHistSum', { d: m.unitsDone, u: m.units.length, b: m.bolts.length || '—' })}</div></div>
      ${ubSegBar(track)}
      <details class="ub-details"><summary>${t('ubShowUnits')}</summary>
        ${renderBoltTrack(m)}
        <div class="ub-grid">${m.units.map(u => renderUnitCard(u, m)).join('')}</div>
      </details>
    </div>`;
  }

  // full — Construction em andamento
  return `<div class="card ub-card ub-full" data-ub-mode="full">
    <div class="ub-head"><div class="ub-title">🔨 ${t('ubFullTitle')}</div>
      <div class="ub-head-sum">${esc(intent.slug || '')}</div></div>
    ${renderUnitsStats(m)}
    ${ubSegBar(track)}
    ${renderBoltTrack(m)}
    <div class="ub-sec-title">${t('ubUnitsGrid')}</div>
    <div class="ub-grid">${m.units.map(u => renderUnitCard(u, m)).join('')}</div>
    ${src}
  </div>`;
}

function toggleUbGrid(el) {
  ubGridOpen = !!(el && el.open);
  if (ubGridOpen && typeof drawWfEdges === 'function') requestAnimationFrame(drawWfEdges);
}
