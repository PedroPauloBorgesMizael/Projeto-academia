# MODELO DE DADOS — INDEXEDDB (TreineMeDB v1)

O Treine-me utiliza o banco local IndexedDB chamado `TreineMeDB` com schema formal versionado.

## Object Stores e Índices

| Object Store | Finalidade | Chave Primária | Índices Principais |
|---|---|---|---|
| `profiles` | Cadastro de atletas/perfis | `id` (UUID) | `createdAt` |
| `settings` | Configurações globais e por perfil | `id` | `profileId` |
| `objectives` | Objetivos livres e estruturados | `id` (UUID) | `profileId`, `createdAt` |
| `physicalAssessments` | Avaliações físicas e proporções | `id` (UUID) | `profileId`, `assessmentDate`, `isCurrent` |
| `musclePriorities` | Prioridades musculares (níveis 1 a 5) | `id` | `profileId`, `assessmentId`, `muscleId` |
| `trainingStrategies` | Estratégia de treino e periodização | `id` (UUID) | `profileId`, `isActive` |
| `exercises` | Catálogo de exercícios e customizados | `id` | `primaryMuscle`, `profileId` |
| `plans` | Fichas de treinamento e ciclos | `id` (UUID) | `profileId`, `isActive`, `createdAt` |
| `planVersions` | Histórico de versões de fichas | `id` | `planId`, `profileId` |
| `scheduledWorkouts` | Agendamentos no calendário | `id` | `profileId`, `date`, `status` |
| `workoutSessions` | Sessões de treino executadas ou ativas | `id` (UUID) | `profileId`, `planId`, `date`, `status` |
| `sessionExercises` | Exercícios da sessão com prescrição | `id` (UUID) | `sessionId`, `profileId`, `exerciseId` |
| `exerciseSets` | Séries individuais com carga e reps | `id` (UUID) | `sessionExerciseId`, `sessionId`, `profileId`, `exerciseId` |
| `bodyMeasurements` | Pesagens e circunferências | `id` (UUID) | `profileId`, `date` |
| `progressPhotos` | Fotografias corporais em Base64 | `id` (UUID) | `profileId`, `date`, `pose` |
| `dailyLogs` | Sono, hidratação e bem-estar diário | `id` | `profileId`, `date` |
| `personalRecords` | Recordes pessoais (PRs) de carga | `id` | `profileId`, `exerciseId` |
| `goals` | Metas de carga, peso e consistência | `id` (UUID) | `profileId`, `status` |
| `weeklyReports` | Relatórios semanais consolidados | `id` (UUID) | `profileId`, `periodEnd` |
| `trainingUpdates` | Pacotes de atualização de treino | `id` (UUID) | `profileId`, `status` |
| `backupHistory` | Registro histórico de backups gerados | `id` | `createdAt` |
| `importHistory` | Histórico de arquivos importados | `id` | `profileId`, `createdAt` |
| `migrations` | Controle de migrações estruturais do DB | `version` | — |

---

## Regra de Ouro de Isolamento
Qualquer consulta executada através da camada de repositórios vinculada a um perfil exige o parâmetro `profileId`. Consultas genéricas sem `profileId` são rejeitadas pela classe `BaseRepository` para garantir conformidade estrita de privacidade e prevenção de vazamento de informações.
