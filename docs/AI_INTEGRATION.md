# INTEGRAÇÃO COM INTELIGÊNCIA ARTIFICIAL — MEU PERSONAL

## 1. Modelo Desacoplado (Zero Custo e Zero Backend)
Ao contrário de aplicativos que dependem de chaves de API pagas da OpenAI/Anthropic ou servidores backend intermediários, o Treine-me utiliza um **modelo de integração assíncrono e desacoplado**:

1. O Treine-me gera dinamicamente **Prompts Oficiais Estruturados** incorporando os contratos oficiais e regras de formatação.
2. O usuário copia o prompt e conversa com o **ChatGPT** (ou qualquer IA avançada de sua escolha, incluindo versões gratuitas).
3. A IA atua como personal trainer: esclarece dúvidas, investiga histórico de lesões, analisa fotografias (se enviadas voluntariamente pelo usuário na conversa da IA) e produz um arquivo ou texto JSON formatado.
4. O usuário cola o JSON ou importa o arquivo no Treine-me.
5. O aplicativo valida os contratos estruturais, apresenta uma prévia organizada e persiste os dados no IndexedDB.

---

## 2. Tipos de Interações

### A. Avaliação Inicial e Montagem de Treino
- **Origem:** Onboarding ou Meu Personal.
- **Resultado da IA:** JSON do tipo `personalization-package`.
- **Efeito no App:** Cria o perfil, salva a avaliação física, prioridades musculares de 1 a 5, estratégia de periodização e a ficha de exercícios.

### B. Acompanhamento Semanal
- **Origem:** Meu Personal > Exportar Relatório Semanal.
- **Resultado do App:** Relatório completo em Markdown detalhando:
  - Treinos programados vs realizados vs parciais vs perdidos.
  - Volume total em kg e número de séries efetivas.
  - Relatos de dor ou desconforto articular.
  - Evolução de peso corporal.
- **Instrução para a IA:** Analisar adesão, identificar pontos fortes, verificar fadiga e recomendar manutenção ou pequenas correções na ficha através de um JSON do tipo `training-update`.
