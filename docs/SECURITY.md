# SEGURANÇA E PRIVACIDADE — TREINE-ME v1.0

## 1. Princípios de Segurança
O Treine-me adota a premissa de **Privacidade por Design (Privacy by Design)**:
- Nenhum dado pessoal do usuário trafega pela rede ou servidores remotos.
- Não existem ferramentas de telemetria, cookies rastreadores ou análise de comportamento.
- O código-fonte é público e totalmente auditável, livre de credenciais ou segredos embutidos.

---

## 2. Proteção por PIN Local
- Cada perfil pode configurar um PIN individual de 4 a 6 dígitos.
- O PIN **não é armazenado em texto puro**.
- A derivação utiliza a **Web Crypto API** com o algoritmo `PBKDF2`:
  - Hash: `SHA-256`
  - Salt: 16 bytes pseudo-aleatórios gerados via `crypto.getRandomValues`
  - Iterações: 100.000 iterações
- Ao alternar perfis ou abrir a aplicação, o PIN é validado calculando a derivação sobre o mesmo salt e comparando os hashes em tempo constante.
- *Nota transparente:* O PIN protege a navegação de interface no dispositivo, mas não substitui a proteção física do sistema operacional do smartphone.

---

## 3. Criptografia de Backups (AES-GCM 256 bits)
Ao gerar um backup para migrar de celular ou salvar em nuvem pessoal, o usuário pode definir uma senha de segurança:
- A senha é transformada em uma chave simétrica de 256 bits via PBKDF2 com salt aleatório.
- O arquivo é cifrado com `AES-GCM` gerando um Vetor de Inicialização (IV) exclusivo de 12 bytes.
- O arquivo `.json` resultante contém apenas o ciphertext em Base64 e os metadados do KDF necessários para a restauração.
- Sem a senha correta, a decriptografia falha matematicamente no navegador.

---

## 4. Prevenção de Injeção de Código (XSS) e Formula Injection
1. **Prevenção de XSS**: Todas as entradas de texto fornecidas pelo usuário ou arquivos JSON/CSV são renderizadas de forma segura, com escape de caracteres ou sanitização rigorosa via `ImportExportService.sanitizeHtml()`.
2. **Prevenção de CSV Formula Injection**: Se qualquer campo de texto exportado ou importado começar com caracteres de execução de fórmula (`=`, `+`, `-`, `@`, `\t`, `\r`), ele é automaticamente prefixado com um apóstrofo (`'`), impedindo que softwares como Excel ou Google Sheets executem comandos inadvertidamente ao abrir a planilha.
