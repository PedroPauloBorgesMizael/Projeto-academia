# ARQUITETURA — TREINE-ME v1.0

## 1. Princípios de Arquitetura
O Treine-me adota uma arquitetura **Local-First**, orientada a eventos e transações cliente.
Todo dado gerado, avaliações, fotografias e históricos pertencem exclusivamente ao usuário e ficam persistidos no armazenamento do seu dispositivo.

### Premissas:
1. **Zero Backend**: Toda a lógica de negócios, banco de dados, motor de progressão e criptografia rodam no navegador via Web APIs nativas.
2. **Offline por Padrão**: O Service Worker (`sw.js`) intercepta as requisições de recursos estáticos utilizando a Cache API em estratégia *Cache First with Network Fallback*.
3. **Multi-Perfil Isolado**: Vários usuários podem treinar no mesmo celular. Cada tabela de dados de usuário possui o índice e a chave estrangeira `profileId`.
4. **Segurança por Criptografia**:
   - PINs usam função de derivação de chave criptográfica PBKDF2 com Salt de 16 bytes aleatórios (100.000 iterações de SHA-256).
   - Backups completos podem ser cifrados simetricamente com AES-GCM 256 bits gerando IV exclusivo de 12 bytes.

---

## 2. Diagrama de Fluxo e Componentes

```text
[ Browser / WebView / iOS Safari ]
               │
               ▼
        [ Service Worker ]  ── (Offline Cache API)
               │
               ▼
         [ SPA Router ]
         ├── Onboarding (Multimodal)
         ├── Dashboard
         ├── Treinar (Execução em Tempo Real)
         ├── Histórico & Calendário
         ├── Evolução Corporal & Fotos
         └── Perfil & Meu Personal
               │
     ┌─────────┴─────────┐
     ▼                   ▼
[ Repositórios ]   [ Serviços de Negócio ]
     │             ├── ProgressionEngine (Determinístico)
     │             ├── RestTimer (Timestamps Absolutos)
     │             ├── ImportExportService (Excel/CSV/JSON)
     │             ├── WeeklyReportService (Relatórios)
     │             ├── BackupService (AES-GCM)
     │             └── PromptGenerator (ChatGPT)
     │
     ▼
[ IndexedDB: TreineMeDB (23 Object Stores) ]
```

---

## 3. Gestão de Estado e Sessões em Andamento
Para impedir perda de dados quando o usuário bloqueia o celular, atende a uma ligação ou alterna de aplicativo no meio do treino:
- Toda alteração em uma série (marcar como concluída, alterar carga, repetições, RIR ou relatar dor) dispara uma atualização atômica imediata no IndexedDB (`sessionRepo.updateSet`).
- Ao abrir o app, o roteador consulta `sessionRepo.getActiveSession(profileId)`. Se houver sessão em andamento (`status === 'in_progress'`), a interface exibe imediatamente a tela de treino recuperada com todas as séries preenchidas.
