# ROADMAP.md — Roteiro de Entrega do Treine-me

## Versão 1.0 (Base Local-First) — Concluído
- [x] Fundação Local-First, Design System Mobile-First, IndexedDB v1 (23 stores), Multi-Perfil com PIN PBKDF2
- [x] Onboarding Multimodal, Avaliações Físicas, Prioridades Musculares, Mapa SVG
- [x] Execução em Tempo Real (Modo Geral/Focado), Cronômetro por timestamps absolutos, Motor de Progressão
- [x] Evolução Corporal (Chart.js), Fotos Locais, PRs, Backups AES-GCM 256 bits, Excel/CSV/JSON e PWA

## Versão 0.10.0 — Autonomia de Treinamento (Concluído)
### Bloco A — Auditoria e Modelagem
- [x] Auditoria completa do catálogo, persistência, contratos e fluxos reais
- [x] Migração formal IndexedDB v1 → v2 (`exercisePreferences`, `substitutionHistory`, índices `equipment` e `movementPattern`) sem perda de dados

### Bloco B — Catálogo Ampliado & Biblioteca de Exercícios
- [x] Ampliação do catálogo nativo para 188 exercícios distintos nos 19 grupos musculares oficiais (100% com >= 3 alternativas válidas)
- [x] Preservação de todos os 25 `exerciseId`s legados e sincronização versionada segura sem sobrescrever exercícios personalizados
- [x] Tela Biblioteca de Exercícios com pesquisa tolerante a acentos/caixa/sinônimos, filtros, favoritos, detalhes, histórico individual, alternativas e cadastro personalizado isolado por perfil

### Bloco C — Alternativas Inteligentes & Substituição em Sessão
- [x] Serviço de alternativas (`AlternativeExerciseService`) com 4 níveis de equivalência, justificativa, diferenças de execução e aviso de segurança em dor
- [x] Substituição durante sessão com Opção A (somente hoje), Opção B (alterar ficha com nova versão) e Opção C (alternativa favorita)
- [x] Preservação integral de séries concluídas em substituições parciais (zero duplicidade de volume), suporte a substituições consecutivas e retorno ao exercício original
- [x] Bloqueio de cópia cega em mudança de modalidade (`reps` ↔ `duration`)

### Bloco D — Editor Completo de Fichas & Ajustes Temporários no Treino
- [x] Editor completo de fichas (`PlanEditorView`): criar, renomear, editar, duplicar, arquivar, reativar, exportar
- [x] Gerenciamento de dias (criar, remover, renomear, reordenar por botões, dia sugerido, foco muscular)
- [x] Gerenciamento de exercícios e prescrição detalhada (aquecimento, séries, reps/duração, RIR, descanso, carga, alternativas, observações) com validação
- [x] Indicadores de planejamento muscular (séries diretas, secundárias separadas, frequência semanal, duração estimada e comparação informativa com prioridades)
- [x] Edição temporária durante sessão ativa (`SessionAdjustmentModal`) com proteção contra exclusão silenciosa de séries concluídas

### Bloco E — Versionamento, Histórico Independente & Progressão
- [x] Versionamento imutável em `planVersions` com origem, motivo, diff e restauração criando nova versão
- [x] Histórico estritamente independente por `exerciseId` (`ExerciseHistoryService`) com rótulo opcional de máquina e estado explícito de primeira execução
- [x] Motor de progressão (`ProgressionEngine`) atualizado para comparabilidade estrita por `exerciseId` e suporte a exercícios por duração

### Bloco F — Integração IA & Relatórios Semanais
- [x] `PromptGenerator` v0.10.0 com catálogo compacto e diretrizes de alternativas oficiais
- [x] Exportação de catálogo compacto, filtrado por equipamentos, completo, personalizados e contrato JSON
- [x] Relatórios semanais fiéis refletindo substituições parciais/totais, alterações manuais, cargas individuais e volume muscular direto/secundário
- [x] Importação funcional de `training-update` em Meu Personal

### Bloco G — Homologação & PWA Offline
- [x] 43 testes automatizados Vitest aprovados (0 falhas)
- [x] Testes reais em navegador Chromium (viewport iPhone 390×844, 0 erros de console)
- [x] Service Worker `treine-me-v0.10.0` (55 arquivos verificados) e documentação completa
