# MODELO DE DADOS — INDEXEDDB (TreineMeDB v2)

O Treine-me utiliza o banco local IndexedDB chamado `TreineMeDB` com schema formal versionado (**v2** na versão 0.10.0) e migrações incrementais que preservam integralmente todos os dados anteriores.

## Histórico de Migrações
- **v1**: Criação inicial dos 23 Object Stores fundamentais.
- **v2 (Treine-me v0.10.0)**:
  - Adição dos índices `equipment` e `movementPattern` no object store `exercises` (sem apagar nenhum exercício).
  - Criação do object store `exercisePreferences` (favoritos, alternativas preferidas, evitados e rótulo opcional de aparelho por perfil).
  - Criação do object store `substitutionHistory` (auditoria de substituições por perfil).
  - Registro formal da migração no object store `migrations`.

## Object Stores e Índices (25 Stores)

| Object Store | Finalidade | Chave Primária | Índices Principais |
|---|---|---|---|
| `profiles` | Cadastro de atletas/perfis | `id` (UUID) | `createdAt` |
| `settings` | Configurações globais e por perfil | `id` | `profileId` |
| `objectives` | Objetivos livres e estruturados | `id` (UUID) | `profileId`, `createdAt` |
| `physicalAssessments` | Avaliações físicas e proporções | `id` (UUID) | `profileId`, `assessmentDate`, `isCurrent` |
| `musclePriorities` | Prioridades musculares (níveis 1 a 5) | `id` | `profileId`, `assessmentId`, `muscleId` |
| `trainingStrategies` | Estratégia de treino e periodização | `id` (UUID) | `profileId`, `isActive` |
| `exercises` | Catálogo nativo (`profileId: null`, 188 itens) e customizados por perfil | `id` | `primaryMuscle`, `profileId`, `equipment`, `movementPattern` |
| `exercisePreferences` | **Novo v2**: Favoritos, alternativas preferidas, evitados e rótulo de máquina por perfil | `${profileId}:${exerciseId}` | `profileId`, `exerciseId` |
| `substitutionHistory` | **Novo v2**: Log auditável de substituições (escopo, motivo, segmentos) | `id` (UUID) | `profileId`, `sessionId`, `fromExerciseId`, `toExerciseId`, `createdAt` |
| `plans` | Fichas de treinamento, status ativo/arquivado e versão vigente | `id` (UUID) | `profileId`, `isActive`, `createdAt` |
| `planVersions` | Snapshots imutáveis de todas as versões de fichas (`origin`, `reason`, `diffSummary`) | `id` | `planId`, `profileId` |
| `scheduledWorkouts` | Agendamentos no calendário | `id` | `profileId`, `date`, `status` |
| `workoutSessions` | Sessões executadas ou ativas (com `frozenDaySnapshot`, segmentos vinculados por `slotId`, `substitutions` e `temporaryAdjustments`) | `id` (UUID) | `profileId`, `planId`, `date`, `status` |
| `sessionExercises` | Exercícios da sessão com prescrição | `id` (UUID) | `sessionId`, `profileId`, `exerciseId` |
| `exerciseSets` | Séries individuais indexadas estritamente pelo `exerciseId` efetivamente executado | `id` (UUID) | `sessionExerciseId`, `sessionId`, `profileId`, `exerciseId` |
| `bodyMeasurements` | Pesagens e circunferências | `id` (UUID) | `profileId`, `date` |
| `progressPhotos` | Fotografias corporais em Base64 (100% locais) | `id` (UUID) | `profileId`, `date`, `pose` |
| `dailyLogs` | Sono, hidratação e bem-estar diário | `id` | `profileId`, `date` |
| `personalRecords` | Recordes pessoais (PRs) estritamente isolados por `${profileId}:${exerciseId}` | `id` | `profileId`, `exerciseId` |
| `goals` | Metas de carga, peso e consistência | `id` (UUID) | `profileId`, `status` |
| `weeklyReports` | Relatórios semanais consolidados | `id` | `profileId`, `periodEnd` |
| `trainingUpdates` | Pacotes de atualização de treino | `id` | `profileId`, `status` |
| `backupHistory` | Registro histórico de backups gerados | `id` | `createdAt` |
| `importHistory` | Histórico de arquivos importados | `id` | `profileId`, `createdAt` |
| `migrations` | Controle formal de migrações estruturais do DB | `version` | — |

---

## Estrutura de Exercício no Catálogo (`data/exercises.json`)
- `id` / `exerciseId`: slug estável (25 IDs legados preservados + 163 novos = 188 nativos).
- `name`, `alternativeNames`: nome em português e sinônimos PT-BR/EN.
- `primaryMuscle`, `secondaryMuscles`, `regionFocus`: mapeados estritamente nos 19 grupos musculares oficiais.
- `equipment`, `movementPattern`, `loadMode`, `defaultUnit`, `isUnilateral`, `recordType`, `difficulty`.
- `instructions`, `precautions`, `alternatives` (>= 3 IDs verificados).
- `image`: `assets/exercises/placeholder.svg` (`imageLicense`: `Treine-me Original Placeholder SVG (MIT)`).
- `origin`: `'native'` (catálogo compartilhado) ou `'custom'` (exclusivo de um `profileId`).
- `catalogVersion`: versionamento independente (`0.10.0`) para sincronização segura sem sobrescrever customizados.

## Regra de Ouro de Isolamento
Qualquer consulta vinculada a um perfil exige `profileId`. Exercícios personalizados, preferências e histórico de substituições são isolados por `profileId` e removidos atomicamente em cascata ao excluir um perfil, sem jamais afetar o catálogo nativo nem outros perfis.
