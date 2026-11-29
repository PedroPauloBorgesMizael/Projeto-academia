# ROADMAP.md — Roteiro de Entrega do Treine-me v1.0

## Marco 1: Fundação & Isolamento (Bloco A)
- [x] Criação da estrutura de pastas e governança (`AGENTS.md`, `PROJECT_STATE.md`, `ROADMAP.md`)
- [x] Dependências de teste e bibliotecas vendor offline (`chart.umd.js`, `xlsx.full.min.js`)
- [x] Definição formal dos 8 JSON Schemas versionados
- [x] Camada de dados IndexedDB com 23 Object Stores e isolamento estrito por `profileId`
- [x] Módulo de Segurança (WebCrypto PBKDF2/Salt para PIN e AES-GCM para backups)
- [x] Repositórios com transações atômicas e exclusão em cascata
- [x] Design System CSS Mobile-First (variáveis esportivas escuras, safe areas do iPhone, acessibilidade)
- [x] Onboarding Multimodal (IA Prompt/JSON, Manual Guiado com preenchimento parcial, Restauração de Backup)

## Marco 2: Personalização & Assistente Externo (Bloco B)
- [x] Módulo de Avaliação Física e Histórico de Reavaliações
- [x] Módulo de Prioridades Musculares (níveis 1 a 5)
- [x] Módulo de Estratégias e Periodização (Full Body, Upper/Lower, PPL, etc.)
- [x] Módulo "Meu Personal" (exportação/importação de pacotes e relatórios)
- [x] Gerador dinâmico de Prompts oficiais para ChatGPT (`PromptGenerator.js`)

## Marco 3: Treinamento & Execução em Tempo Real (Bloco C)
- [x] Biblioteca de 60+ Exercícios fundamentais com dados biomecânicos e alternativas
- [x] Gerenciador de Fichas (versões, fases, descansos, cargas por halter/máquina/barra)
- [x] Tela de Execução de Treino em tempo real (Modo Focado 1 exercício e Modo Geral todos na tela)
- [x] Cronômetro Inteligente com timestamps absolutos, sem travar no iOS/background
- [x] Motor Determinístico de Progressão de Carga (aumento, manutenção, deload, trava por dor)
- [x] Recuperação instantânea de sessão ativa após fechamento acidental

## Marco 4: Histórico & Evolução Corporal (Blocos D & E)
- [x] Calendário interativo de treinos e frequência semanal/mensal
- [x] Avaliação pós-treino (esforço percebido RPE, disposição, dor, observações)
- [x] Evolução Corporal: Peso com gráficos temporais Chart.js e médias
- [x] Circunferências corporais e histórico
- [x] Fotos comparativas locais com privacidade e sem envio para nuvem
- [x] Mapa Muscular Anatômico SVG (frente e costas) com modos "Prioridades" e "Volume Treinado"
- [x] Metas individuais e Recordes Pessoais (PRs) automáticos

## Marco 5: Interoperabilidade, PWA & Homologação (Blocos F & G)
- [x] Importador/Exportador completo (JSON, Excel XLSX funcional com 7 abas, CSV)
- [x] Sanitização contra XSS e CSV Formula Injection
- [x] Gerador de Relatório Semanal consolidado (Markdown, JSON, Texto)
- [x] Backups Criptografados (AES-GCM com chave do usuário) e Restauração Transacional
- [x] PWA: Web App Manifest standalone, Service Worker offline com Cache API, Ícones SVG/PNG
- [x] Suíte de Testes Automatizados com Vitest cobrindo 100% dos fluxos críticos (18/18 testes)
- [x] Documentação completa (`ARCHITECTURE.md`, `DATA_MODEL.md`, `SECURITY.md`, `AI_INTEGRATION.md`, `AI_PROMPTS.md`, `USER_GUIDE.md`)
