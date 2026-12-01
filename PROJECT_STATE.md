# PROJECT_STATE.md — Estado Atual do Projeto Treine-me v0.10.0

## 1. Visão Geral
- **Versão Oficial**: 0.10.0 (*Autonomia de Treinamento*)
- **Status Geral**: Concluído e Homologado em testes automatizados e navegador real (Chromium, viewport iPhone 390×844)
- **Data da Última Atualização**: 2026-12-01
- **Catálogo Nativo**: 188 exercícios distintos distribuídos nos 19 grupos musculares oficiais (188/188 com >= 3 alternativas válidas e verificadas)
- **Schema IndexedDB**: `TreineMeDB` v2 (25 object stores, migração formal v1 → v2 preservando 100% dos dados)
- **Service Worker**: `treine-me-v0.10.0` (55 arquivos em precache verificados em disco)
- **Cobertura de Testes Automatizados**: 43 testes aprovados em 7 arquivos (100% de sucesso)

## 2. Status dos Blocos da v0.10.0

| Bloco | Descrição | Status | Detalhes |
|---|---|---|---|
| **Bloco A** | Auditoria e modelagem | Concluído | Auditoria completa do código real (25 exercícios iniciais com alternativas quebradas, ausência de editor/biblioteca/versionamento). Modelagem da migração v1 → v2 e arquitetura modular. |
| **Bloco B** | Catálogo ampliado e Biblioteca de Exercícios | Concluído | 188 exercícios nativos em `data/exercises.json` (preservando os 25 IDs legados), `CatalogService`, sincronização versionada segura, `ExercisePreferenceRepository` e tela `LibraryView` com pesquisa sem acentos, filtros, favoritos, histórico, alternativas e cadastro personalizado isolado por perfil. |
| **Bloco C** | Sistema de Alternativas e Substituição em Sessão | Concluído | `AlternativeExerciseService` (4 níveis de equivalência + aviso de dor), `SubstitutionModal` (Opções A/B/C, séries concluídas preservadas sem duplicar volume, bloqueio de incompatibilidade reps/duração) e `SessionAdjustmentModal` (edição temporária ao vivo). |
| **Bloco D** | Editor Completo de Fichas e Indicadores Musculares | Concluído | `PlanEditorView` (gerenciamento de fichas, dias, exercícios, prescrições completas, reordenação por botões, barra fixa de salvar, `PlanAnalyticsService` com séries diretas/secundárias, duração estimada e comparação com prioridades). |
| **Bloco E** | Versionamento, Histórico Independente e Progressão | Concluído | Versionamento automático em `planVersions` com origem, motivo, diff e restauração criando nova versão; `ExerciseHistoryService` estrito por `exerciseId`; `ProgressionEngine` atualizado (incluindo duração e trava contra dados não comparáveis). |
| **Bloco F** | Integração IA, Contratos, Relatórios e Exportações | Concluído | `PromptGenerator` atualizado com catálogo compacto e regras de alternativas; exportação do catálogo (compacto, equipamentos, completo, personalizados, contrato); `WeeklyReportService` com substituições parciais/totais, cargas individuais e alterações manuais; importação de `training-update`. |
| **Bloco G** | Homologação, Testes, Navegador, Offline e Docs | Concluído | 43 testes Vitest aprovados (0 falhas), homologação E2E em Chromium (390×844, 0 erros de console), `sw.js` v0.10.0 (55/55 assets verificados) e documentação atualizada. |

## 3. Suíte de Testes Automatizados Executados
- `tests/catalog.test.js`: 7 testes aprovados (unicidade, 19 músculos, loadModes, alternativas válidas, pesquisa sem acentos/sinônimos, filtros, customizados com isolamento de perfil, classificação 4 níveis + segurança dor).
- `tests/substitution.test.js`: 8 testes aprovados (antes da 1ª série, após 1 série preservando volume sem duplicidade, Opção A/B/C, substituições consecutivas e retorno ao original, recarregamento IndexedDB, histórico independente, incompatibilidade reps/duração, proteção de séries concluídas).
- `tests/plan-editor.test.js`: 4 testes aprovados (ABC → ABCD, reordenação, edição de prescrição/alternativas, versionamento e restauração, validação, indicadores musculares diretos/secundários, duplicar/arquivar/reativar).
- `tests/integration-v010.test.js`: 6 testes aprovados (JSON legado e moderno, exportação/reimportação round-trip, prompt atualizado + catálogo compacto, relatório semanal com substituição parcial, restauração de backup v1, migração real IndexedDB v1 → v2 sem perda de dados).
- `tests/repositories.test.js`: 5 testes aprovados (WebCrypto PBKDF2/AES-GCM, isolamento por perfil, exclusão em cascata).
- `tests/services.test.js`: 8 testes aprovados (motor de progressão, higienização XSS/CSV, validação de pacotes, backup criptografado).
- `tests/e2e-scenarios.test.js`: 5 testes aprovados (fluxos legados de personalização, execução manual, multi-perfil, relatório semanal, recuperação pós-fechamento).

**Total: 43 testes aprovados, 0 reprovados.**
