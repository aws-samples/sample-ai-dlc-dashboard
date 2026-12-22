// PART 12b: I18N - Español (Ayuda)
Object.assign(I18N.es = I18N.es || {}, {
  hTitle:'¿Qué es AI-DLC?',
  hIntro:'AI-DLC (AI-Driven Development Life Cycle) es una metodología estructurada para el desarrollo de software con IA. Organiza el trabajo en <strong>5 fases</strong>, <strong>33 stages</strong>, con <strong>14 agentes especializados</strong> y gates de aprobación en cada etapa.',
  hC1t:'🏗️ Inicialización (Initialization)', hC1:'Configura el workspace, detecta el stack tecnológico e inicializa el estado del workflow. Automática y rápida.',
  hC2t:'💡 Ideación (Ideation)', hC2:'Captura la intención, investiga el mercado, evalúa viabilidad y define el scope. Se omite en scopes workshop/bugfix.',
  hC3t:'📐 Concepción (Inception)', hC3:'Ingeniería inversa, descubrimiento de prácticas, análisis de requisitos, user stories, mockups refinados, <strong>Domain Design</strong>, generación de unidades, <strong>Contract Design</strong> y planificación de entrega. 9 stages.',
  hC4t:'🔨 Construcción (Construction)', hC4:'Diseño funcional, NFRs, diseño de infra, generación de código, build/test y pipeline de CI. El camino por defecto es <em>stage-major</em>: cada stage corre por unidad; build/test y CI corren una vez al final.',
  hC5t:'🚀 Operación (Operation)', hC5:'Deploy, aprovisionamiento, observabilidad, respuesta a incidentes y validación de performance en producción.',
  hC6t:'🤖 Agentes', hC6:'14 agentes: 11 de dominio (developer, architect, product, delivery, design, quality, aws-platform, operations, devsecops, compliance, pipeline-deploy), 2 revisores y el compositor adaptativo.',
  hC7t:'📡 Sensores', hC7:'Validan automáticamente secciones obligatorias y cobertura upstream. Pueden pasar o fallar — el agente corrige antes de seguir.',
  hC8t:'🗺️ Pestaña Workflow', hC8:'La pestaña <strong>Workflow</strong> muestra cuáles de las 33 stages corren para el scope activo (EXECUTE resaltadas, SKIP atenuadas), con las stages completadas marcadas desde el estado real.',
  hScopes:'Scopes Disponibles', hScopesNote:'Conteo de stages (EXECUTE) y gates de aprobación por scope. Los scopes compuestos aparecen aquí cuando el proyecto tiene un scope-grid.json.', hCommands:'Comandos Útiles',
  hCmd1:'Verifica la salud del setup', hCmd2:'Inicia un workflow', hCmd3:'Muestra el estado actual', hCmd4:'Salta a un stage', hCmd5:'Compone un plan adaptativo'
});
