# MANUAL DO USUÁRIO — TREINE-ME v0.10.0

Bem-vindo ao **Treine-me v0.10.0**, sua plataforma Local-First de musculação com **autonomia total offline**!

---

## 1. Primeiro Acesso (Sem Depender de IA)
Ao abrir o Treine-me, você pode:
1. **Começar Direto no App (Sem IA)**: Crie seu perfil rapidamente e comece com uma ficha editável ou do zero — tudo funciona 100% offline.
2. **Personalizar com IA Externa (Opcional)**: Caso queira, copie o prompt oficial, converse com o ChatGPT e importe o pacote JSON. Depois, edite livremente qualquer detalhe dentro do próprio app.
3. **Restaurar Meus Dados**: Importe um backup `.json` (com ou sem senha AES-GCM) de outro aparelho.

---

## 2. Biblioteca de Exercícios (188+ Exercícios Offline)
Toque no botão **Biblioteca** no topo da tela (ou nos atalhos da tela inicial e de fichas):
- **Pesquisa inteligente**: digite o nome ou sinônimo (sem precisar se preocupar com acentos ou maiúsculas — ex.: `elevacao pelvica` ou `skull crusher`).
- **Filtros**: filtre por grupo muscular, equipamento, padrão de movimento, favoritos ou seus exercícios personalizados.
- **Detalhes completos**: veja instruções, cuidados gerais, **alternativas recomendadas** classificadas por equivalência e o **seu histórico individual** daquele exercício.
- **Adicionar rápido**: adicione qualquer exercício direto a um dia da sua ficha ou à sua sessão ativa.
- **Exercícios personalizados**: toque em **+ Personalizado** para cadastrar exercícios exclusivos do seu perfil (isolados de outros perfis no mesmo celular).

---

## 3. Editor Completo de Fichas e Versões
Na aba **Treinar**, você controla integralmente suas fichas:
- **Criar, Editar, Duplicar, Arquivar, Ativar e Exportar** (JSON ou CSV) qualquer ficha — seja criada manualmente, modelo genérico ou importada da IA.
- **Dias de treino**: adicione novos dias (ex.: transformar ABC em ABCD), remova, renomeie, reordene com os botões `↑` / `↓` e defina foco muscular e dia sugerido.
- **Exercícios e Prescrições**: adicione, remova, reordene, substitua, duplique, configure alternativas prioritárias e edite séries de aquecimento, séries de trabalho, repetições ou duração, RIR, descanso e observações.
- **Resumo & Indicadores Musculares**: toque em **Resumo** para visualizar séries semanais diretas, participação secundária separada, frequência semanal por músculo, duração estimada e comparação informativa com sua avaliação física vigente.
- **Histórico de Versões**: toda alteração permanente cria uma nova versão (`v2`, `v3`...) preservando as versões anteriores. Você pode consultar o que mudou e **restaurar qualquer versão anterior** (criando uma nova versão sem apagar o histórico).

---

## 4. Substituição Inteligente e Ajustes Durante o Treino
Durante uma sessão ativa:
- **Histórico Independente**: cada exercício exibe sua última carga, repetições, RIR e PR exclusivos daquele `exerciseId` (ou o aviso de *Primeira execução*). Cargas nunca são copiadas entre aparelhos ou exercícios diferentes.
- **Substituir Exercício**: toque em **Substituir** para ver alternativas recomendadas (com nível de equivalência e seu histórico naquela alternativa) ou buscar no catálogo completo. Escolha:
  - **Opção A — Somente neste treino**: altera apenas a sessão de hoje.
  - **Opção B — Alterar também minha ficha**: aplica hoje e cria nova versão da ficha preservando a anterior.
  - **Opção C — Manter como alternativa favorita**: usa hoje e salva como sua alternativa preferida sem alterar a ficha.
- **Séries já realizadas**: se você já concluiu séries do exercício original, elas são preservadas integralmente no exercício original, e apenas as séries restantes vão para o substituto (sem duplicar volume).
- **Ajustar (Somente Hoje)**: altere temporariamente séries, repetições, RIR, descanso, informe o nome/identificação da máquina usada, adicione um exercício temporário, pule ou reordene exercícios pendentes. Séries concluídas nunca são excluídas silenciosamente.
- **Segurança em caso de dor**: ao relatar dor, a progressão de carga é suspensa automaticamente e o app alerta que substituições não substituem avaliação profissional.

---

## 5. Meu Personal, Relatórios e Backups
Na aba **Perfil**:
- **Relatório Semanal Completo**: inclui ficha original vs versão vigente, alterações manuais, substituições (incluindo substituições parciais), cargas individuais por exercício e volume muscular.
- **Exportar Catálogo & Contratos**: gere arquivos compactos ou completos do catálogo para uso opcional com assistentes externos.
- **Backup Criptografado**: exporte e restaure seus dados com senha AES-GCM 256 bits, compatível com backups anteriores.
