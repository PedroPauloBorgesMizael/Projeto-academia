# ARQUITETURA — TREINE-ME v0.10.0

## 1. Princípios de Arquitetura
O Treine-me adota uma arquitetura **Local-First**, orientada a transações no cliente e autonomia operacional completa offline.
Todo dado gerado, avaliações, fichas versionadas, exercícios personalizados, substituições, fotografias e históricos pertencem exclusivamente ao usuário e permanecem persistidos no IndexedDB do seu dispositivo.

### Premissas:
1. **Zero Backend e Zero Dependência de IA em Runtime**: Toda a lógica de negócios, catálogo nativo (188 exercícios), motor de alternativas, editor de fichas, motor de progressão e criptografia rodam no navegador via Web APIs nativas.
2. **Offline por Padrão**: O Service Worker (`sw.js`, cache `treine-me-v0.10.0`) faz precache dos 55 arquivos estáticos indispensáveis em estratégia *Cache First with Background Update*, sem recarregar nem interromper sessões de treino ativas.
3. **Multi-Perfil Isolado**: Cada tabela de dados do usuário possui o índice `profileId`. Exercícios nativos têm `profileId: null`; exercícios personalizados, preferências e histórico de substituições são estritamente isolados por `profileId`.
4. **Segurança por Criptografia**:
   - PINs utilizam PBKDF2-SHA256 com Salt aleatório de 16 bytes (100.000 iterações).
   - Backups completos podem ser cifrados com AES-GCM 256 bits e IV exclusivo de 12 bytes.

---

## 2. Diagrama de Fluxo e Componentes

```text
[ Browser / WebView / iOS Safari ]
               │
               ▼
        [ Service Worker (treine-me-v0.10.0) ] ── (55 Assets Offline Cache)
               │
               ▼
         [ SPA Router (js/router.js) ]
         ├── Onboarding (Autonomia Manual / IA Opcional / Backup)
         ├── Dashboard
         ├── Biblioteca de Exercícios (js/views/LibraryView.js)
         ├── Fichas & Editor Completo (js/views/PlanEditorView.js)
         ├── Treinar (Execução + SubstitutionModal + SessionAdjustmentModal)
         ├── Histórico & Calendário
         ├── Evolução Corporal & Fotos
         └── Perfil & Meu Personal (Relatórios, Catálogo IA, Backups)
               │
     ┌─────────┴──────────────────────────┐
     ▼                                    ▼
[ Repositórios (js/repositories/) ]  [ Serviços (js/services/) ]
├── ProfileRepository                ├── CatalogService (Busca sem acentos & Export IA)
├── ExerciseRepository (Sync v0.10)  ├── AlternativeExerciseService (4 Níveis + Segurança)
├── ExercisePreferenceRepository     ├── ExerciseHistoryService (Estrito por exerciseId)
├── PlanRepository (Versionamento)   ├── PlanAnalyticsService (Volume Direto/Sec. & Diff)
├── WorkoutSessionRepository         ├── ProgressionEngine (Comparabilidade & Duração)
├── Assessment / Strategy / Body     ├── RestTimer (Timestamps Absolutos)
└── Settings / Goal / Report         ├── WeeklyReportService (Substituições & Cargas)
                                     ├── ImportExportService (JSON/XLSX/CSV/Update)
                                     ├── BackupService (AES-GCM, Retrocompatível v1)
                                     └── PromptGenerator (Catálogo Compacto & Alternativas)
               │
               ▼
[ IndexedDB: TreineMeDB v2 (25 Object Stores) ]
```

---

## 3. Sessões Ativas, Segmentos de Substituição e Versionamento
- **Congelamento de prescrição**: Ao iniciar uma sessão (`sessionRepo.startSession`), a prescrição vigente do dia da ficha é congelada. Alterações futuras na ficha nunca modificam sessões históricas ou em andamento.
- **Substituição por segmentos vinculados (`slotId`)**:
  - Antes da 1ª série concluída: substitui no próprio bloco sem copiar cargas anteriores.
  - Após 1+ séries concluídas: preserva integralmente as séries realizadas no exercício original (`status: 'partially_substituted'`) e cria um segmento filho vinculado apenas com as séries restantes para o novo `exerciseId`, eliminando qualquer duplicidade de volume.
  - Suporta substituições consecutivas e retorno ao exercício original na mesma sessão.
- **Persistência imediata**: Cada série, ajuste temporário ou substituição persiste atomicamente no IndexedDB, garantindo recuperação instantânea após fechamento, recarregamento ou perda de conexão.
- **Versionamento imutável de fichas**: Toda alteração permanente (`savePlan`, `applyPermanentSubstitution`, `restoreVersion`) grava um snapshot imutável em `planVersions` com versão anterior, data, origem, motivo e resumo das diferenças.
