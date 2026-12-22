// PART 10b: I18N - Português (Ajuda)
Object.assign(I18N.pt = I18N.pt || {}, {
  hTitle:'O que é o AI-DLC?',
  hIntro:'O AI-DLC (AI-Driven Development Life Cycle) é uma metodologia estruturada para desenvolvimento de software com IA. Ele organiza o trabalho em <strong>5 fases</strong>, <strong>33 stages</strong>, com <strong>14 agentes especializados</strong> e gates de aprovação em cada etapa.',
  hC1t:'🏗️ Inicialização (Initialization)', hC1:'Configura o workspace, detecta stack tecnológica e inicializa o estado do workflow. Automática e rápida.',
  hC2t:'💡 Ideação (Ideation)', hC2:'Captura intenção, pesquisa mercado, avalia viabilidade e define escopo. Pulada em escopos workshop/bugfix.',
  hC3t:'📐 Concepção (Inception)', hC3:'Engenharia reversa, descoberta de práticas, análise de requisitos, user stories, mockups refinados, <strong>Domain Design</strong>, geração de unidades, <strong>Contract Design</strong> e planejamento de entrega. 9 stages.',
  hC4t:'🔨 Construção (Construction)', hC4:'Design funcional, NFRs, design de infra, geração de código, build/test e pipeline CI. Caminho padrão é <em>stage-major</em>: cada stage roda por unidade; build/test e CI rodam uma vez ao final.',
  hC5t:'🚀 Operação (Operation)', hC5:'Deploy, provisionamento, observabilidade, resposta a incidentes e validação de performance em produção.',
  hC6t:'🤖 Agentes', hC6:'14 agentes: 11 de domínio (developer, architect, product, delivery, design, quality, aws-platform, operations, devsecops, compliance, pipeline-deploy), 2 revisores e o compositor adaptativo.',
  hC7t:'📡 Sensores', hC7:'Validam automaticamente seções obrigatórias e cobertura upstream. Podem passar ou falhar — o agente corrige antes de seguir.',
  hC8t:'🗺️ Aba Workflow', hC8:'A aba <strong>Workflow</strong> mostra quais das 33 stages rodam para o scope em execução (EXECUTE destacadas, SKIP esmaecidas), com as stages já concluídas marcadas do estado real.',
  hScopes:'Escopos Disponíveis', hScopesNote:'Contagem de stages (EXECUTE) e gates de aprovação por scope. Scopes compostos aparecem aqui quando existe um scope-grid.json no projeto.', hCommands:'Comandos Úteis',
  hCmd1:'Verifica saúde do setup', hCmd2:'Inicia um workflow', hCmd3:'Mostra status atual', hCmd4:'Pula para um stage', hCmd5:'Compõe plano adaptativo'
});
