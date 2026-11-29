# Treine-me v1.0
> **Plataforma Local-First de treinamento, evolução física e acompanhamento personalizado por IA externa**

![PWA Ready](https://img.shields.io/badge/PWA-Ready-brightgreen)
![Local-First](https://img.shields.io/badge/Architecture-Local--First-blue)
![Zero Backend](https://img.shields.io/badge/Backend-Zero%20Cost-green)
![IndexedDB](https://img.shields.io/badge/Storage-IndexedDB-orange)
![Security](https://img.shields.io/badge/Crypto-Web%20Crypto%20API-lightgrey)

---

## 1. Visão do Produto
O **Treine-me** é uma aplicação web progressiva (PWA) de gerenciamento de musculação, evolução corporal e integração manual com assistentes de inteligência artificial (como ChatGPT).
O produto foi desenhado com foco em autonomia, privacidade, facilidade de uso em dispositivos móveis com uma mão só e custo operacional zero.

### Destaques Principais:
- **Custo Operacional Zero**: Sem backend, sem banco de dados remoto, sem assinaturas e sem APIs pagas.
- **100% Offline e Local-First**: Opera inteiramente no navegador através do IndexedDB e Cache API.
- **Isolamento de Perfis**: Permite múltiplos perfis independentes no mesmo aparelho com proteção por PIN criptografado (PBKDF2 + Salt).
- **Integração com IA Externa**: Integração desacoplada com ChatGPT via Pacotes de Personalização JSON, relatórios semanais em Markdown e cópia de prompts oficiais dinâmicos.
- **Motor Determinístico de Progressão**: Sugestões claras de aumento de carga, manutenção e deload baseadas em repetições e RIR, com suspensão imediata diante de relatos de dor.
- **Cronômetro Inteligente**: Usa timestamps absolutos, garantindo contagem precisa mesmo ao alternar abas ou travar a tela no iOS Safari.
- **Interoperabilidade Total**: Suporta importação e exportação de JSON Schemas oficiais, planilhas Excel (`.xlsx`) com abas completas e arquivos CSV com sanitização contra Formula Injection.

---

## 2. Estrutura do Projeto

```text
treine-me/
├── index.html                  # Ponto de entrada SPA e viewport mobile-first
├── manifest.json               # Configuração PWA instalável
├── sw.js                       # Service Worker com cache offline versionado
├── README.md                   # Apresentação geral do projeto
├── AGENTS.md                   # Governança para IA e colaboradores
├── PROJECT_STATE.md            # Estado detalhado do projeto
├── ROADMAP.md                  # Roteiro e marcos de entrega
├── package.json                # Ferramentas de desenvolvimento e testes
├── assets/
│   ├── icons/                  # Ícones PWA (SVG, 192x192, 512x512)
│   ├── exercises/              # Ilustrações e placeholders de exercícios
│   └── vendor/                 # Bibliotecas locais offline (Chart.js, SheetJS)
├── css/
│   ├── tokens.css              # Cores oficiais, safe-areas do iPhone e tipografia
│   ├── components.css          # Botões, cards, inputs grandes de treino, modais
│   ├── layout.css              # Header, bottom-nav e containers
│   └── app.css                 # Importador central e utilitários
├── js/
│   ├── app.js                  # Inicialização da aplicação e eventos globais
│   ├── router.js               # Roteador das 5 áreas e onboarding
│   ├── database/db.js          # Conexão IndexedDB e 23 object stores
│   ├── repositories/           # Repositórios com isolamento por profileId
│   ├── services/               # Progressão, Cronômetro, Relatórios, Import/Export, Backups
│   ├── components/             # Ícones Lucide SVG inline e Mapa Muscular
│   ├── security/crypto.js      # Web Crypto API (PBKDF2-SHA256 e AES-GCM 256 bits)
│   └── utils/uuid.js           # Gerador universal de UUID v4
├── data/
│   ├── exercises.json          # Catálogo com exercícios fundamentais
│   └── generic-plans/          # Modelos genéricos (Full Body, Upper/Lower, etc.)
├── schemas/                    # 8 Contratos JSON Schemas versionados
├── templates/                  # Modelos de treino em Excel (.xlsx), CSV e JSON
├── docs/                       # Documentação técnica e manuais de usuário
└── tests/                      # Suíte de testes automatizados com Vitest
```

---

## 3. Como Executar Localmente

### Pré-requisitos
- Node.js v18+ (apenas para rodar os testes e ferramentas locais)

### Passos:
1. Instale as dependências de desenvolvimento:
   ```bash
   npm install
   ```

2. Execute a suíte de testes automatizados:
   ```bash
   npm test
   ```

3. Para visualizar a aplicação no navegador, utilize qualquer servidor estático local:
   ```bash
   npx serve .
   ```
   Abra `http://localhost:3000` no seu navegador ou acesse através da rede Wi-Fi pelo celular.

---

## 4. Publicação Gratuita no GitHub Pages

O Treine-me foi construído especificamente com caminhos relativos (`./`), tornando sua publicação no GitHub Pages instantânea:

1. Suba o código para um repositório no GitHub (ex.: `usuario/treine-me`).
2. Acesse as configurações do repositório: **Settings > Pages**.
3. Em **Branch**, selecione `main` e a pasta `/ (root)`.
4. Clique em **Save**.
5. Em poucos instantes, o aplicativo estará disponível em:
   `https://usuario.github.io/treine-me/`

---

## 5. Como Instalar no iPhone (Safari)
1. Acesse o endereço do Treine-me no Safari do iPhone.
2. Toque no botão de **Compartilhar** (ícone do quadrado com a seta para cima na barra inferior).
3. Role as opções e selecione **Adicionar à Tela de Início**.
4. Toque em **Adicionar** no canto superior direito.
5. O ícone do Treine-me aparecerá na tela do seu celular e abrirá em modo tela cheia (standalone) como um app nativo, funcionando mesmo sem internet!
