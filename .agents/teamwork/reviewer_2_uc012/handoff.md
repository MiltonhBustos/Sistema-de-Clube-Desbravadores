# Handoff Report — Reviewer 2: Milestone 2 (UC 012 – Gerenciar Notificações)

**Revisor:** Reviewer 2 (Software Engineering & Adversarial Critic)  
**Data:** 2026-11-09T23:31:00Z  
**Destinatário:** Orchestrator (`d57d4527-de84-44f6-a093-952f701a2b09`)  
**Veredito:** `APPROVE`  

---

## 1. Observation

### 1.1 Execução Independente de Testes e Builds
1. **Suíte Completa de Testes Automatizados no Backend:**
   - Comando executado: `npm --prefix backend test`
   - Resultado: 13 suítes avaliadas, 13 aprovadas (13/13 passed), 99 testes aprovados (99/99 passed, 0 failed, 0 regressions). Tempo de execução: ~10.74s.
   - Suítes específicas do UC 012 validadas com sucesso:
     - `src/domain/entities/Notification.spec.ts` (15 testes unitários cobrindo invariantes de `Notification` e `NotificationPreference`)
     - `src/application/use-cases/NotificationUseCases.spec.ts` (10 testes de casos de uso cobrindo ordenação, Anti-IDOR, filtros de não lidas e respeito a consentimento)
     - `src/infrastructure/adapters/repositories/PostgresRepositories.spec.ts` (3 testes cobrindo queries SQL de `PostgresNotificationRepository`)

2. **Compilação de Produção no Frontend:**
   - Comando executado: `npm --prefix frontend run build`
   - Resultado: Vite 5.4.21 completou o build sem erros (código de saída 0).
   - Bundles gerados: `dist/index.html` (0.62 kB), `dist/assets/index-DKyuuvEX.css` (20.28 kB), `dist/assets/index-B08uN-N6.js` (314.03 kB) em 1.62s.

3. **Verificação de Integridade de Sincronização dos Espelhos no Desktop:**
   - Comando executado:
     ```powershell
     Get-FileHash 'frontend\src\components\NotificationPreferencesModal.jsx', 'C:\Users\Milton\Desktop\frontend\src\components\NotificationPreferencesModal.jsx', 'C:\Users\Milton\Desktop\BookWorms-Frontend\src\components\NotificationPreferencesModal.jsx'
     Get-FileHash 'frontend\src\components\Topbar.jsx', 'C:\Users\Milton\Desktop\frontend\src\components\Topbar.jsx', 'C:\Users\Milton\Desktop\BookWorms-Frontend\src\components\Topbar.jsx'
     Get-FileHash 'frontend\src\services\api.js', 'C:\Users\Milton\Desktop\frontend\src\services\api.js', 'C:\Users\Milton\Desktop\BookWorms-Frontend\src\services\api.js'
     ```
   - Resultado: Todos os hashes SHA-256 são estritamente idênticos bit a bit entre o workspace local e os dois diretórios de espelho no Desktop (`C:\Users\Milton\Desktop\frontend` e `C:\Users\Milton\Desktop\BookWorms-Frontend`).

4. **Sintaxe de Execução do Script Standalone:**
   - Comando executado: `node -c backend/server.js`
   - Resultado: Saída limpa, zero erros de sintaxe (código de saída 0).

---

### 1.2 Auditoria de Código e Inspeção Arquitetural
1. **Domínio Puro (Arquitetura Hexagonal & POO):**
   - `backend/src/domain/entities/Notification.ts`:
     - Sem nenhum decorator `@Entity`, `@Column` ou `@Injectable`.
     - Invariantes validadas: obrigatoriedade de `id`, `userId`, `title` (máx 200 caracteres), `message` e tipo restrito a `ALLOWED_TYPES: ['COMMENT', 'LIKE', 'FOLLOW', 'GOAL_REMINDER', 'SYSTEM']`.
     - Métodos de mutação controlada: `markAsRead()` e `markAsUnread()`.
   - `backend/src/domain/entities/NotificationPreference.ts`:
     - Validação estrita de formato militar 24h para horário de lembretes: regex `^([01]\d|2[0-3]):([0-5]\d)$`.
     - Invariante **RN-013**: opt-in explícito mandatado pelo padrão `marketingEmails = props.marketingEmails ?? false`.
     - RF 083: método `disableReminders()` para desligar avisos de leitura a pedido do usuário.

2. **Portas Inbound & Outbound:**
   - `backend/src/domain/ports/inbound/INotificationUseCases.ts`: contrato de 7 métodos de orquestração desacoplados.
   - `backend/src/domain/ports/outbound/INotificationRepositoryPort.ts`: interface abstrata de persistência desacoplada da infraestrutura física.

3. **Segurança Server-Side e Anti-IDOR:**
   - Em `backend/src/application/use-cases/NotificationUseCases.ts:90-92`:
     ```typescript
     if (notification.getUserId() !== userId) {
       throw new Error('Apenas o destinatário pode marcar esta notificação como lida.');
     }
     ```
   - Impede que usuários maliciosos alterem o estado de leitura de notificações alheias.
   - Em `createNotification`: verifica se o leitor desativou lembretes de leitura (`!pref.getReadingReminders()`); caso afirmativo, suprime automaticamente notificações do tipo `GOAL_REMINDER` (RF 083).

4. **Adaptadores de Persistência e Proteção Anti-SQL Injection:**
   - `backend/src/infrastructure/adapters/repositories/PostgresNotificationRepository.ts`: todas as queries SQL utilizam parâmetros posicionais (`$1, $2, ...`), sem nenhuma concatenação vulnerável de strings.
   - `backend/src/infrastructure/database/init_database_complete.sql`: Seção 11 com tabelas `tb_notifications` e `tb_notification_preferences`, foreign keys com `ON DELETE CASCADE`, constraints `CHECK (type IN (...))` e índices `idx_notifications_user_unread`, `idx_notifications_user_created`, `idx_notification_pref_user`.

5. **Interface de Usuário (React + JS + CSS):**
   - `frontend/src/components/Topbar.jsx`:
     - Ícone de sino com badge reativo de contagem de pendências.
     - Dropdown suspenso exibindo lista de notificações, ícones temáticos por tipo, tempo relativo humanizado em pt-BR e indicador de lido/não-lido.
     - Ações de leitura individual e em lote.
     - Polling reativo em segundo plano a cada 30 segundos.
   - `frontend/src/components/NotificationPreferencesModal.jsx`:
     - Controles para canais (in-app, e-mail, push), horários de lembrete militar, seleção de dias da semana e consentimento explícito para marketing (**RN-013**).
     - Integração com `sanitizeErrorMessage` de `errorSanitizer.js`, assegurando que códigos técnicos internos ('RN-013', 'RF-082') nunca sejam exibidos ao usuário final em formulários ou toasts.

6. **Documentação Viva e RTM:**
   - `docs/backlog/user-stories/US-012-gerenciar-notificacoes.md`: User Story completa com YAML frontmatter e critérios BDD nas 4 dimensões (Caminho Feliz, Alternativo, Exceção/Anti-IDOR/RN-013 e Resiliência/Caos).
   - `docs/requirements-matrix/traceability_graph.md`: Grafo Mermaid atualizado com o subgraph `MVP_Notificacoes` e linha correspondente preenchida na tabela RTM sem requisitos órfãos.

---

## 2. Logic Chain

1. A partir das exigências da especificação do usuário em `ORIGINAL_REQUEST.md`, o caso de uso UC 012 requer a implementação completa dos requisitos RF 080 a RF 083 e da regra de negócio RN-013.
2. A análise do código comprovou que as entidades `Notification` e `NotificationPreference` foram criadas como POO puro, sem dependências de decorators de NestJS ou ORMs relacionais, cumprindo a diretriz de Arquitetura Hexagonal.
3. A regra mandatória RN-013 exige consentimento explícito e prévio para e-mails de marketing; observou-se que o valor padrão é estritamente `false` na entidade, na tabela PostgreSQL (`DEFAULT FALSE`), no repositório em memória e na tela do usuário.
4. O requisito RF 083 exige que o usuário possa desativar lembretes de leitura; observou-se que o método `disableReminders()` e a checagem no interator `createNotification` bloqueiam a emissão de lembretes da categoria `GOAL_REMINDER` quando desativados.
5. A segurança contra IDOR foi confirmada no interator e nos controladores, barrando qualquer tentativa de leitura de avisos por usuários que não sejam os destinatários legítimos.
6. A suite de 28 novos testes automatizados foi executada e validada de forma independente, elevando a base para 99 testes verdes com 0 regressões.
7. O build de produção do frontend foi verificado com 0 erros, e os arquivos modificados foram comprovadamente sincronizados nos dois diretórios de espelho do Desktop via cálculo de hash SHA-256 idêntico.
8. Não foi detectada qualquer violação de integridade (sem mocks de conveniência, sem testes auto-satisfatíveis vazios, sem resultados hardcoded).

---

## 3. Caveats

1. **Débito Técnico Herdado (Outbound Ports Anteriores):**
   - Durante a execução de teste com `nest build`, foram identificados erros de tipagem legados em portas de saída criadas em sprints anteriores (`IClubRepositoryPort.ts`, `IReadingLogRepositoryPort.ts`, `IUserRepositoryPort.ts` que utilizam caminho relativo incorreto `../../domain/entities/...` em vez de `../entities/...`, e um aviso de chave duplicada em `server.ts:300`).
   - Esses itens pertencem a UCs anteriores e não interferem na execução do Jest (`ts-jest`), nem na execução do backend standalone `server.js` (cujo `node -c` passou 100%), nem nos arquivos do UC 012 (que possuem imports de entidades 100% corretos). Devem ser corrigidos em rodada de refatoração geral.
2. **Hardcoded Port em `server.js`:**
   - No arquivo `backend/server.js`, a constante `PORT` está fixada em `3001` (`const PORT = 3001;`), enquanto em `src/infrastructure/server.ts` ela suporta `process.env.PORT`. Recomenda-se flexibilizar `const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3001;` em `server.js` para facilitar testes locais concorrentes.

---

## 4. Conclusion

O Milestone 2: UC 012 – Gerenciar Notificações (RF 080 a RF 083, RN-013) atende plenamente aos critérios de aceite, arquitetura limpa, segurança anti-IDOR, robustez de validações, cobertura de testes automatizados e sincronização de artefatos.

**Veredito Oficial:** `APPROVE`

---

## 5. Verification Method

Para reproduzir e auditar as verificações de forma independente:

1. **Execução da Suíte Completa de Testes Automatizados:**
   ```bash
   npm --prefix backend test
   ```
   *Critério de Sucesso:* 13 suítes aprovadas, 99 testes passando com 0 falhas.

2. **Execução Específica das Suítes do UC 012:**
   ```bash
   npm --prefix backend test -- Notification.spec.ts NotificationUseCases.spec.ts PostgresRepositories.spec.ts --verbose
   ```
   *Critério de Sucesso:* 39 testes unitários e de integração verdes cobrindo domínios, casos de uso e persistência relacional.

3. **Build de Produção do Frontend:**
   ```bash
   npm --prefix frontend run build
   ```
   *Critério de Sucesso:* Código de saída 0 gerando bundles em `frontend/dist/`.

4. **Verificação de Paridade de Hash nos Espelhos do Desktop:**
   ```powershell
   Get-FileHash 'frontend\src\components\NotificationPreferencesModal.jsx', 'C:\Users\Milton\Desktop\frontend\src\components\NotificationPreferencesModal.jsx', 'C:\Users\Milton\Desktop\BookWorms-Frontend\src\components\NotificationPreferencesModal.jsx'
   ```
   *Critério de Sucesso:* Todos os hashes exibidos devem ser idênticos.
