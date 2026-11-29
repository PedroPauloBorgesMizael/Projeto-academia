# AGENTS.md — Governança para Ferramentas de IA e Agentes Autônomos

## 1. Visão Geral do Produto
O **Treine-me** é uma plataforma universal, Local-First, estática e progressiva (PWA) de gerenciamento de treinos de musculação, evolução corporal e integração manual com assistentes de treinamento por IA externa (ex.: ChatGPT).

## 2. Princípios Inegociáveis
1. **Zero Backend e Custo Zero**: Todo o processamento, persistência e criptografia operam no cliente (navegador do usuário). Nenhuma dependência de servidores remotos, Supabase, Firebase ou APIs pagas.
2. **Sem IA Embutida**: O Treine-me não executa nem chama APIs de LLMs em runtime. A integração ocorre via importação/exportação de contratos JSON, Excel e Markdown/texto através da área "Meu Personal".
3. **Privacidade Absoluta e Sem Dados Pessoais no Repositório**:
   - É terminantemente proibido versionar dados pessoais (nomes reais, datas de nascimento, pesos reais, fotos reais, PINs).
   - O repositório nasce limpo, iniciando em estado virgem.
   - Testes utilizam mocks claramente fictícios identificados por prefixos de teste.
4. **Isolamento de Perfis (Multi-profile)**:
   - Suporte a múltiplos perfis no mesmo dispositivo.
   - Todas as entidades no IndexedDB vinculadas a dados de usuário DEVEM conter `profileId`.
   - A camada de repositório SEMPRE exige contexto explícito do perfil ativo.
   - Proteção por PIN local com PBKDF2 e Salt criptográfico.
5. **Compatibilidade GitHub Pages e Offline**:
   - Acesso estático por caminhos relativos (suportando subpastas como `https://usuario.github.io/treine-me/`).
   - Service Worker com Cache API versionado cobrindo todos os arquivos indispensáveis.
   - Bibliotecas externas (Chart.js, SheetJS, Lucide) empacotadas localmente em `assets/vendor/`.

## 3. Arquitetura do Código
- **Tecnologia base**: Vanilla JavaScript (ES6+ Modules), HTML5 semântico, CSS moderno (Custom Properties, Grid, Flexbox, Safe Area insets).
- **Persistência**: IndexedDB com schema versionado e migrações formais via módulo de banco (`js/database/db.js`). LocalStorage restrito a preferências não-sensíveis da interface.
- **Segurança**: Web Crypto API (SubtleCrypto) para hash de PIN (PBKDF2-SHA256) e criptografia de backups completos (AES-GCM 256 bits).
- **Roteamento**: SPA leve hash-based ou view-state baseada no DOM sem recarregamento de página.

## 4. Contratos de Interoperabilidade
Localizados em `schemas/`:
- `training-profile.schema.json`
- `physical-assessment.schema.json`
- `training-strategy.schema.json`
- `workout-plan.schema.json`
- `personalization-package.schema.json`
- `training-update.schema.json`
- `weekly-report.schema.json`
- `backup.schema.json`

## 5. Regras para Modificação por Agentes
- Sempre execute os testes (`npm test`) antes e após alterar arquivos lógicos.
- Ao adicionar novas entidades ao banco de dados, adicione a migração formal no IndexedDB mantendo retrocompatibilidade e sem apagar dados de versões anteriores.
- Mantenha `PROJECT_STATE.md` atualizado com o progresso de cada bloco.
