# INTEGRAÇÃO COM INTELIGÊNCIA ARTIFICIAL — MEU PERSONAL (v0.10.0)

## 1. IA como Assistente Opcional (Zero Dependência Operacional)
A partir da versão **v0.10.0**, o Treine-me oferece **autonomia completa offline**: o usuário pode pesquisar exercícios na biblioteca nativa (188 exercícios), cadastrar exercícios personalizados, criar/editar fichas, ajustar prescrições e substituir exercícios durante o treino sem jamais depender de ChatGPT ou de novos arquivos JSON.

Quando o usuário desejar apoio de planejamento ou revisão periódica, o módulo **Meu Personal** continua oferecendo integração manual gratuita, sem backend e sem envio automático de dados.

---

## 2. Fluxos Suportados

### A. Criação ou Atualização de Ficha com Catálogo Compacto
- **Origem:** Onboarding ou Perfil > Meu Personal > *Copiar Prompt de Nova Ficha*.
- **O que o Prompt v0.10.0 orienta à IA:**
  - Utilizar exclusivamente `exerciseId`s oficiais do catálogo compacto anexado (sem inventar identificadores).
  - Respeitar objetivo individual, experiência, disponibilidade semanal e equipamentos disponíveis.
  - Evitar exercícios incompatíveis com limitações declaradas.
  - Preencher séries, repetições (ou duração), RIR, descanso e até **3 alternativas coerentes** em `alternativeExerciseIds`.
  - Nunca transferir cargas entre exercícios diferentes.
- **Compatibilidade retroativa:** Pacotes JSON antigos sem `alternativeExerciseIds` continuam 100% válidos — o aplicativo complementa automaticamente as alternativas usando o catálogo nativo e o `AlternativeExerciseService`.

### B. Exportação do Catálogo & Contratos
Na área **Perfil > Exportar Catálogo & Contratos**, o usuário pode exportar sob demanda:
1. **Catálogo Compacto para IA** (`id`, `name`, `primaryMuscle`, `equipment`, `movementPattern`, `loadMode`, `recordType`, `isUnilateral`, `origin`) — sem descrições longas desnecessárias.
2. **Catálogo Filtrado pelos Equipamentos Disponíveis** no perfil.
3. **Catálogo Completo em JSON** (com instruções, precauções e alternativas).
4. **Exercícios Personalizados do Perfil** (somente os criados pelo perfil ativo).
5. **Contrato de Ficha + Identificadores Musculares Válidos** (`workout-plan.schema.json` + listas oficiais).

### C. Acompanhamento Semanal Fiel à Execução Real
- **Origem:** Perfil > Meu Personal > *Exportar Relatório Semanal Completo* ou *Copiar Prompt de Análise Semanal*.
- **Conteúdo incluído na v0.10.0:**
  - Ficha originalmente prescrita vs versão vigente e alterações permanentes no período.
  - Ajustes temporários de sessão diferenciados das mudanças permanentes.
  - Lista de exercícios substituídos, escopo (sessão/permanente/favorita) e motivos informados.
  - Exercícios efetivamente executados, séries realizadas e séries não realizadas (um exercício parcialmente substituído **nunca** é reportado como 100% concluído).
  - Histórico individual de cargas agrupado estritamente por `exerciseId` efetivo (com rótulo de aparelho quando informado).
  - Volume por grupo muscular (séries diretas e secundárias separadas) e comparação com as prioridades da avaliação vigente.

### D. Importação de `training-update` e Fichas Modificadas
- Em **Meu Personal > Importar Atualização de Treino (JSON)**, o usuário pode colar um JSON `training-update` ou `workout-plan`.
- Todas as alterações importadas criam uma **nova versão** em `planVersions` (`origin: 'imported-update'`), preservando integralmente versões anteriores para consulta ou restauração.
