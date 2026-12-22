// PART 11b: I18N - English (Help)
Object.assign(I18N.en = I18N.en || {}, {
  hTitle:'What is AI-DLC?',
  hIntro:'AI-DLC (AI-Driven Development Life Cycle) is a structured methodology for AI-driven software development. It organizes work into <strong>5 phases</strong>, <strong>33 stages</strong>, with <strong>14 specialized agents</strong> and approval gates at every step.',
  hC1t:'🏗️ Initialization', hC1:'Sets up the workspace, detects the tech stack and initializes workflow state. Automatic and fast.',
  hC2t:'💡 Ideation', hC2:'Captures intent, researches the market, assesses feasibility and defines scope. Skipped in workshop/bugfix scopes.',
  hC3t:'📐 Inception', hC3:'Reverse engineering, practices discovery, requirements analysis, user stories, refined mockups, <strong>Domain Design</strong>, units generation, <strong>Contract Design</strong> and delivery planning. 9 stages.',
  hC4t:'🔨 Construction', hC4:'Functional design, NFRs, infrastructure design, code generation, build/test and CI pipeline. Default walk is <em>stage-major</em>: each stage runs per unit; build/test and CI run once at the end.',
  hC5t:'🚀 Operation', hC5:'Deployment, provisioning, observability, incident response and performance validation in production.',
  hC6t:'🤖 Agents', hC6:'14 agents: 11 domain (developer, architect, product, delivery, design, quality, aws-platform, operations, devsecops, compliance, pipeline-deploy), 2 reviewers and the adaptive composer.',
  hC7t:'📡 Sensors', hC7:'Automatically validate required sections and upstream coverage. They can pass or fail — the agent fixes issues before moving on.',
  hC8t:'🗺️ Workflow tab', hC8:'The <strong>Workflow</strong> tab shows which of the 33 stages run for the active scope (EXECUTE highlighted, SKIP dimmed), with completed stages marked from live state.',
  hScopes:'Available Scopes', hScopesNote:'Stage (EXECUTE) and approval-gate counts per scope. Composed scopes appear here when the project has a scope-grid.json.', hCommands:'Useful Commands',
  hCmd1:'Checks setup health', hCmd2:'Starts a workflow', hCmd3:'Shows current status', hCmd4:'Jumps to a stage', hCmd5:'Composes an adaptive plan'
});
