# AGENTS.md — Governança para Ferramentas de IA e Agentes Autônomos

## 1. Visão Geral do Produto
O **Treine-me** (v0.10.0 — *Autonomia de Treinamento*) é uma plataforma universal, Local-First, estática e progressiva (PWA) de gerenciamento de treinos de musculação, biblioteca nativa offline, substituições inteligentes, editor completo de fichas, evolução corporal e integração manual opcional com assistentes de treinamento por IA externa (ex.: ChatGPT).

A inteligência artificial atua exclusivamente como **assistente opcional** de planejamento e acompanhamento, nunca como dependência operacional durante o uso ou execução do treino.

## 2. Princípios Inegociáveis
1. **Zero Backend e Custo Zero**: Todo o processamento, persistência e criptografia operam no cliente (navegador do usuário). Nenhuma dependência de servidores remotos, Supabase, Firebase ou APIs pagas.
2. **Sem IA Embutida e Autonomia Operacional**: O Treine-me não executa nem chama APIs de LLMs em runtime. O usuário pode pesquisar exercícios, criar fichas, editar prescrições e substituir exercícios 100% offline sem depender de ChatGPT ou novos arquivos JSON. A integração opcional ocorre via contratos JSON/Excel/CSV/Markdown na área "Meu Personal".
3. **Privacidade Absoluta e Sem Dados Pessoais no Repositório**:
   - É terminantemente proibido versionar dados pessoais (nomes reais, datas de nascimento, pesos reais, fotos reais, PINs).
   - O repositório nasce limpo, iniciando em estado virgem.
   - Testes utilizam mocks claramente fictícios identificados por prefixos `TEST_`.
4. **Isolamento de Perfis (Multi-profile)**:
   - Suporte a múltiplos perfis no mesmo dispositivo.
   - Todas as entidades no IndexedDB vinculadas a dados de usuário DEVEM conter `profileId` (incluindo exercícios personalizados, preferências e histórico de substituições).
   - O catálogo nativo (`profileId: null`, `origin: 'native'`) é compartilhado como referência somente-leitura entre perfis e sincronizado de forma versionada sem sobrescrever exercícios personalizados.
   - A camada de repositório SEMPRE exige contexto explícito do perfil ativo.
   - Proteção por PIN local com PBKDF2 e Salt criptográfico.
5. **Compatibilidade GitHub Pages e Offline**:
   - Acesso estático por caminhos relativos (suportando subpastas como `https://usuario.github.io/treine-me/`).
   - Service Worker (`sw.js`, cache `treine-me-v0.10.0`) com Cache API versionado cobrindo todos os 55 arquivos indispensáveis, atualizando em background sem interromper sessões ativas.
   - Bibliotecas externas (Chart.js, SheetJS) empacotadas localmente em `assets/vendor/`.

## 3. Arquitetura do Código
- **Tecnologia base**: Vanilla JavaScript (ES6+ Modules), HTML5 semântico, CSS moderno (Custom Properties, Grid, Flexbox, Safe Area insets).
- **Persistência**: IndexedDB (`TreineMeDB`, versão **2**, 25 Object Stores) com migrações formais incrementais em `js/database/db.js` sem apagar dados anteriores.
- **Catálogo e Serviços v0.10.0**:
  - `data/exercises.json`: 188 exercícios nativos em 19 grupos musculares oficiais, 100% com >= 3 alternativas válidas, padrões de movimento, equipamentos e placeholder SVG documentado (`assets/exercises/placeholder.svg`, licença MIT).
  - `js/services/CatalogService.js`: pesquisa tolerante a acentos/maiúsculas, filtros e exportação compacta/completa para IA.
  - `js/services/AlternativeExerciseService.js`: classificação de alternativas em 4 níveis (`direct`, `different-equipment`, `movement-adaptation`, `same-muscle`) e aviso de segurança em relatos de dor.
  - `js/services/ExerciseHistoryService.js`: histórico estritamente independente por `exerciseId` efetivamente executado (nunca copia cargas entre exercícios).
  - `js/services/PlanAnalyticsService.js`: séries diretas vs secundárias, frequência semanal, duração estimada, comparação informativa com prioridades e diff entre versões.
  - `js/views/`: `LibraryView.js`, `PlanEditorView.js`, `SubstitutionModal.js`, `SessionAdjustmentModal.js`.
- **Segurança**: Web Crypto API (SubtleCrypto) para hash de PIN (PBKDF2-SHA256) e criptografia de backups completos (AES-GCM 256 bits).

## 4. Contratos de Interoperabilidade
Localizados em `schemas/`:
- `training-profile.schema.json`
- `physical-assessment.schema.json`
- `training-strategy.schema.json`
- `workout-plan.schema.json` (estendido retrocompatível para `warmupSets`, `muscleFocus`, `weeklyFrequency`, `personalNotes`)
- `personalization-package.schema.json`
- `training-update.schema.json`
- `weekly-report.schema.json` (estendido retrocompatível para `planChanges`, `substitutionsSummary`, `exerciseLoadHistory`, `secondaryMuscleVolumeDistribution`, `priorityComparison`)
- `backup.schema.json`

## 5. Regras para Modificação por Agentes
- Sempre execute os testes (`npm test`) antes e após alterar arquivos lógicos.
- Nunca renomeie ou exclua `exerciseId`s legados do catálogo nativo.
- Ao adicionar novas entidades ao banco de dados, adicione migração formal incremental em `js/database/db.js` preservando todos os registros anteriores.
- Ao adicionar novos arquivos estáticos ou módulos JS, inclua-os em `PRECACHE_ASSETS` no `sw.js`.
- Mantenha `PROJECT_STATE.md` e `ROADMAP.md` atualizados com o progresso de cada entrega.
