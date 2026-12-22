// PART 1: Data structures and constants
// Substituído pelo build.js com a versão do aidlc-dashboard-extension/package.json
const APP_VERSION = '__AIDLC_DASH_VERSION__';

const PHASES = [
  { id:'initialization', stages:['workspace-scaffold','workspace-detection','state-init'] },
  { id:'ideation', stages:['intent-capture','market-research','feasibility','scope-definition','team-formation','rough-mockups','approval-handoff'] },
  { id:'inception', stages:['reverse-engineering','practices-discovery','requirements-analysis','user-stories','refined-mockups','domain-design','units-generation','contract-design','delivery-planning'] },
  { id:'construction', stages:['functional-design','nfr-requirements','nfr-design','infrastructure-design','code-generation','build-and-test','ci-pipeline'] },
  { id:'operation', stages:['deployment-pipeline','environment-provisioning','deployment-execution','observability-setup','incident-response','performance-validation','feedback-optimization'] }
];
const PHASE_LABELS = {
  initialization: { pt:'Inicialização (Initialization)', en:'Initialization', es:'Inicialización (Initialization)' },
  ideation: { pt:'Ideação (Ideation)', en:'Ideation', es:'Ideación (Ideation)' },
  inception: { pt:'Concepção (Inception)', en:'Inception', es:'Concepción (Inception)' },
  construction: { pt:'Construção (Construction)', en:'Construction', es:'Construcción (Construction)' },
  operation: { pt:'Operação (Operation)', en:'Operation', es:'Operación (Operation)' }
};
