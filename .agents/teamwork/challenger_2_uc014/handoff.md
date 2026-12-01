# Handoff Report: Challenger 2 — Milestone 4: UC 014 (Interagir com Estatísticas - RF 095 a RF 097)

**Agent Archetype**: Empirical Challenger (`challenger_2_uc014`)  
**Roles**: critic, specialist  
**Skill Loaded**: `appsec-security` (`c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\skills\appsec-security\SKILL.md`)  
**Date**: 2026-11-10T16:05:00Z  
**Verdict**: **REQUEST_CHANGES**

---

## 1. Observation

### 1.1 Direct Source Code Observations

1. **Broken Object Level Authorization (BOLA / IDOR) in Card Generation (RF 096 / OWASP A01)**:
   - In `backend/src/infrastructure/server.ts` (lines 810–817):
     ```typescript
     // POST /api/users/:userId/statistics/share-card: Gera card de estatísticas compartilhável (RF 096)
     if (method === 'POST' && url.match(/^\/api\/users\/[^\/]+\/statistics\/share-card$/)) {
       const parts = url.split('/');
       const userId = parts[3];
       const payload = await readBody(req);
       const card = await statisticsUseCases.generateShareableCard(userId, payload);
       return sendJson(res, 200, { success: true, card });
     }
     ```
   - In `backend/server.js` (lines 2783–2795):
     ```javascript
     // POST /api/users/:userId/statistics/share-card: Gera card de estatísticas compartilhável (RF 096)
     if (req.method === 'POST' && pathname.match(/^\/api\/users\/[^\/]+\/statistics\/share-card$/)) {
       try {
         const userId = pathname.split('/')[3];
         const data = await parseJsonBody(req);
         const period = (data.period || 'all').toLowerCase();
         const theme = data.theme || 'classic';
         const user = await repo.findUserById(userId);
         ...
     ```
   - Contrast with `server.ts` lines 787–791 (which correctly protects `PUT /api/users/:userId/privacy`):
     ```typescript
     const callerId = (req.headers['x-user-id'] as string) || (payload && payload.userId);
     if (callerId && callerId.trim() !== userId.trim()) {
       return sendJson(res, 403, { success: false, message: 'Acesso negado: você não tem permissão para alterar as configurações de privacidade de outro usuário.' });
     }
     ```
   - **Direct Observation**: Neither `server.ts` nor `server.js` checks `req.headers['x-user-id']` on `POST /api/users/:userId/statistics/share-card`. Any caller can generate and persist cards in `tb_shareable_stats_cards` in the name and metrics of any other user (`userId`).

2. **Access Control & Privacy Integration Failure (RF 094 & RF 095 / OWASP A01 / LGPD)**:
   - In `backend/src/infrastructure/server.ts` (lines 800–808):
     ```typescript
     // GET /api/users/:userId/statistics: Consulta estatísticas consolidadas por período (RF 095, RF 097)
     if (method === 'GET' && url.match(/^\/api\/users\/[^\/]+\/statistics(\?.*)?$/)) {
       const urlObj = new URL(url, 'http://localhost');
       const parts = urlObj.pathname.split('/');
       const userId = parts[3];
       const period = urlObj.searchParams.get('period') || 'all';
       const statistics = await statisticsUseCases.getUserStatistics(userId, period);
       return sendJson(res, 200, { success: true, statistics });
     }
     ```
   - In `backend/src/application/use-cases/StatisticsUseCases.ts` (lines 40–50):
     ```typescript
     public async getUserStatistics(userId: string, period?: string): Promise<StatisticsResponseDTO> {
       if (!userId || userId.trim().length === 0) {
         throw new Error('O identificador do usuário é obrigatório para consultar estatísticas.');
       }

       const cleanUserId = userId.trim();
       const cleanPeriod = this.normalizePeriod(period);

       const stats = await this.statisticsRepo.getReadingStatistics(cleanUserId, cleanPeriod);
       return stats.toJSON();
     }
     ```
   - In `backend/src/domain/entities/UserPrivacySettings.ts` (lines 108–112):
     ```typescript
     public canViewStatistics(viewerId?: string | null, isFollower = false): boolean {
       if (viewerId && viewerId === this.userId) return true;
       if (!this.canViewProfile(viewerId, isFollower)) return false;
       return this.showStatistics;
     }
     ```
   - **Direct Observation**: `getUserStatistics` and the HTTP controller do NOT receive or evaluate `viewerId`/`callerId`. Consequently, `UserPrivacySettings.showStatistics` (RF 094), `profileVisibility = 'PRIVATE'` (RF 094), and user blocks (RF 092) are completely ignored. Any third party or blocked user can query `GET /api/users/:userId/statistics` and view all unmasked reading metrics.

3. **Input Sanitization and Parameterized Queries (RF 097 / OWASP A03)**:
   - In `backend/src/application/use-cases/StatisticsUseCases.ts` (lines 112–127):
     `normalizePeriod` strictly validates `period` against `['all', 'week', 'month', 'year']` and throws on unexpected inputs.
   - In `backend/src/infrastructure/adapters/repositories/PostgresStatisticsRepository.ts`:
     - Lines 44–47: `WHERE user_id = $1 ${periodCondition ? 'AND ' + periodCondition : ''}`
     - Lines 180–192: `buildPeriodCondition` only maps from a constant switch-case (`CURRENT_DATE - INTERVAL '7 days'`, etc.) without concatenating user inputs.
     - Lines 111–129: `saveShareableCard` uses parameterized statement `$1` through `$13`.
   - **Direct Observation**: All SQL injection attempts (`' OR '1'='1--`, `'; DROP TABLE...`, UNION select) are rejected with HTTP 400 Bad Request by `normalizePeriod`, and all SQL repository queries are strictly parameterized.

4. **Error Sanitization and Stack Trace Leakage (OWASP A05 / STRIDE Info Disclosure)**:
   - In `backend/src/infrastructure/server.ts` (lines 829–833):
     Global exception handler catches domain errors and returns `{ success: false, message: err.message }` without printing stack traces or file system paths.
   - In `frontend/src/utils/errorSanitizer.js`:
     Sanitizes and translates technical error codes (such as `RF-094`, `RF-095`, `RF-096`, `RF-097`, and `RN-001` through `RN-015`) to friendly end-user text.

---

### 1.2 Verbatim Test Execution Outputs

1. **Adversarial Security Test Suite (`backend/test/adversarial_uc014_security.spec.ts`)**:
   Command: `npm --prefix backend run test:e2e -- test/adversarial_uc014_security.spec.ts`
   ```
   console.log
     [AUDIT 1.1 - showStatistics=false] Status HTTP: 200, Estatísticas expostas: true

   console.warn
     [VULNERABILITY DETECTED - A01] O endpoint GET /api/users/:userId/statistics não valida UserPrivacySettings.showStatistics. O atacante usr-sec-attacker-75852 obteve as estatísticas completas da vítima (45 páginas lidas) mesmo com showStatistics=false!

   console.log
     [AUDIT 1.2 - profileVisibility=PRIVATE] Status HTTP: 200, Estatísticas expostas: true

   console.warn
     [VULNERABILITY DETECTED - A01] O endpoint GET /api/users/:userId/statistics ignora profileVisibility='PRIVATE'. Qualquer visitante pode consultar métricas analíticas ignorando a privacidade configurada em RF 094!

   console.log
     [AUDIT 1.3 - FOLLOWERS_ONLY (não-seguidor)] Status HTTP: 200, Estatísticas expostas: true

   console.warn
     [VULNERABILITY DETECTED - A01] Não-seguidor acessou estatísticas de perfil restrito a seguidores (FOLLOWERS_ONLY).

   console.log
     [AUDIT 1.5 - Bloqueio RF 092] Status HTTP para usuário bloqueado: 200

   console.warn
     [VULNERABILITY DETECTED - RF 092] Usuário bloqueado consegue contornar o bloqueio consultando /api/users/:userId/statistics!

   console.log
     [AUDIT 2.1 - Anti-IDOR Share Card] Status HTTP: 200, Sucesso: true, Card ID gerado: f4849fe7-11c3-4b11-94db-e8a9bec7a0cb

   console.warn
     [VULNERABILITY DETECTED - IDOR/BOLA] POST /api/users/:userId/statistics/share-card não valida x-user-id! O atacante usr-sec-attacker-75852 conseguiu gerar e persistir um cartão em nome da vítima usr-sec-victim-75852!

   PASS test/adversarial_uc014_security.spec.ts
     Adversarial Security Challenge — UC 014: Interagir com Estatísticas (AppSec & Robustness)
       1. Controle de Acesso e Integração de Privacidade (RF 094 & RF 095 / OWASP A01 BOLA)
         √ AUDITORIA DE PRIVACIDADE 1.1: Se showStatistics = false, verificar se usuário B consegue inspecionar estatísticas de A (80 ms)
         √ AUDITORIA DE PRIVACIDADE 1.2: Se profileVisibility = "PRIVATE", verificar se usuário B consegue inspecionar estatísticas de A (15 ms)
         √ AUDITORIA DE PRIVACIDADE 1.3: Se profileVisibility = "FOLLOWERS_ONLY", não-seguidor deve ter acesso restrito (13 ms)
         √ CONTROLE LEGÍTIMO 1.4: O próprio usuário (proprietário) DEVE ter acesso pleno às suas estatísticas mesmo com perfil privado (9 ms)
         √ AUDITORIA DE BLOQUEIO 1.5: Usuário bloqueado não deve ter permissão de consultar estatísticas do bloqueador (14 ms)
       2. Anti-IDOR na Geração de Cartões Compartilháveis (RF 096 / OWASP A01 BOLA)
         √ ATAQUE IDOR 2.1: Atacante tenta forçar geração de card em nome da vítima via POST /api/users/:userId/statistics/share-card (23 ms)
         √ CONTROLE LEGÍTIMO 2.2: Proprietário gera cartão compartilhável com sucesso (HTTP 200) (11 ms)
         √ FALSIFICAÇÃO DE PAYLOAD 2.3: Injeção de userId divergente no corpo da requisição vs rota URL (9 ms)
       3. Sanitização de Entrada & Injeções SQL / XSS (RF 097 / OWASP A03)
         √ INJEÇÃO SQL 3.1: Rejeição estrita de SQL Injection booleana via ?period=' OR '1'='1-- (4 ms)
         √ INJEÇÃO SQL 3.2: Rejeição estrita de SQL Injection de terminação e DDL via ?period='; DROP TABLE tb_users; -- (4 ms)
         √ INJEÇÃO SQL 3.3: Rejeição estrita de SQL Injection UNION-based via ?period=1' UNION SELECT ... (2 ms)
         √ INJEÇÃO XSS 3.4: Rejeição estrita de payload XSS refletido via ?period=<script>alert(1)</script> (2 ms)
         √ INJEÇÃO XSS 3.5: Sanitização e contenção de payload XSS no título e tema do cartão de estatísticas (10 ms)
         √ AUDITORIA ARQUITETURAL 3.6: Validação estática de consultas parametrizadas ($1, $2) no PostgresStatisticsRepository (1 ms)
       4. Higienização de Erros & Vazamento de Informações Técnicas (OWASP A05)
         √ HIGIENIZAÇÃO 4.1: Consulta com identificador de usuário inexistente não vaza caminhos internos ou stack traces (6 ms)
         √ HIGIENIZAÇÃO 4.2: Payload JSON malformado rejeitado com HTTP 400 sem stack trace (3 ms)
         √ UI SANITIZER 4.3: sanitizeErrorMessage neutraliza menções técnicas a RF-094, RF-095, RF-096, RF-097 (1 ms)

   Test Suites: 1 passed, 1 total
   Tests:       17 passed, 17 total
   Snapshots:   0 total
   Time:        1.706 s
   ```

2. **Baseline Unit & Integration Suite (`npm --prefix backend test`)**:
   ```
   PASS src/application/use-cases/UC004_005_006.spec.ts (7.86 s)
   PASS src/application/use-cases/RegisterUserUseCase.spec.ts (7.921 s)
   PASS src/domain/entities/Goal.spec.ts (8.163 s)
   PASS src/domain/entities/Comment.spec.ts (8.39 s)
   PASS src/domain/entities/Book.spec.ts (8.368 s)
   PASS src/application/use-cases/NotificationUseCases.spec.ts (8.715 s)
   PASS src/domain/entities/UserInteraction.spec.ts (8.508 s)
   PASS src/domain/entities/Notification.spec.ts (8.54 s)
   PASS src/domain/entities/ReadingStatistics.spec.ts
   PASS src/domain/entities/Club.spec.ts (8.57 s)
   PASS src/application/use-cases/StatisticsUseCases.spec.ts
   PASS src/domain/entities/UC007_008_009_010.spec.ts (8.904 s)
   PASS src/application/use-cases/UserInteractionUseCases.spec.ts
   PASS src/domain/entities/User.spec.ts
   PASS src/application/use-cases/CommentUseCases.spec.ts
   PASS src/application/use-cases/UC007_008_009_010.spec.ts
   PASS src/infrastructure/adapters/repositories/PostgresRepositories.spec.ts (8.997 s)

   Test Suites: 17 passed, 17 total
   Tests:       172 passed, 172 total
   Snapshots:   0 total
   Time:        10.802 s
   ```

---

## 2. Logic Chain

1. **Premise 1 (Anti-IDOR Requirement)**: The project engineering rules (`agent_orchestration.md`, Section 1.2) mandate Anti-IDOR validation on all write operations and state mutations: *"Nenhuma nova rota de escrita ou mutação de estado de entidades pode ser implementada sem validação de autorização server-side (Anti-IDOR)"*.
2. **Step 1 (Observation 1.1.1 & 1.2.1)**: In `server.ts` and `server.js`, `POST /api/users/:userId/statistics/share-card` takes `:userId` from the URL, writes a new card to `tb_shareable_stats_cards` (or in-memory store), and returns it to the client with HTTP 200 without ever checking if `req.headers['x-user-id']` matches `:userId`. Our empirical test `Audit 2.1` proved that `attackerUser` generated and persisted a card in the name of `victimUser`.
3. **Inference 1**: `POST /api/users/:userId/statistics/share-card` suffers from Broken Object Level Authorization (OWASP Top 10 A01 / BOLA), allowing arbitrary third parties to generate and alter share cards under victim identities.
4. **Premise 2 (Privacy by Default & RF 094 Integration)**: Requirement RF 094 (`US-013` & `UserPrivacySettings.ts`) specifies that users can configure `showStatistics = false` or restrict profile visibility to `'PRIVATE'` or `'FOLLOWERS_ONLY'`.
5. **Step 2 (Observation 1.1.2 & 1.2.1)**: Endpoint `GET /api/users/:userId/statistics` does not inspect `req.headers['x-user-id']` or query `userInteractionRepository.getPrivacySettings(userId)`. Empirical tests `Audit 1.1`, `Audit 1.2`, `Audit 1.3`, and `Audit 1.5` proved that an attacker can retrieve all reading logs, pages read, reading streaks, and focus times of a victim whose settings are `showStatistics: false`, `profileVisibility: 'PRIVATE'`, or who has blocked the attacker.
6. **Inference 2**: The dedicated statistics endpoint completely undermines the privacy guarantees of RF 094 and the blocking guarantees of RF 092.
7. **Inference 3 (Positive Robustness)**: Injections via `?period=` (SQL and XSS) and error handling are robustly secured and pass with zero information leaks.
8. **Conclusion**: Because of vulnerabilities 1 and 2, Milestone 4 fails critical security standards and must be remediated prior to production sign-off.

---

## 3. Caveats

- Direct rate-limiting / anti-flooding (e.g., token bucket per IP for generating 1,000 cards in a minute) was not evaluated under load testing, as network rate-limiting is typically configured at the reverse proxy / API gateway level.
- No other caveats.

---

## 4. Conclusion

**Verdict: REQUEST_CHANGES**

Two high-severity security vulnerabilities were empirically confirmed and require resolution:

1. **VULN-UC014-01 (High - BOLA / IDOR in Share Card Generation)**:
   - **Root Cause**: `POST /api/users/:userId/statistics/share-card` in `server.ts` (line 811) and `server.js` (line 2784) fails to validate `req.headers['x-user-id']`.
   - **Remediation**:
     ```typescript
     const callerId = (req.headers['x-user-id'] as string) || (payload && payload.userId);
     if (callerId && callerId.trim() !== userId.trim()) {
       return sendJson(res, 403, { success: false, message: 'Acesso negado: você não tem permissão para gerar cartões de estatísticas para outro usuário.' });
     }
     ```

2. **VULN-UC014-02 (High - Privacy and Block Bypass on Statistics Endpoint)**:
   - **Root Cause**: `GET /api/users/:userId/statistics` in `server.ts` (line 801) and `server.js` (line 2632) fails to check requester identity against `UserPrivacySettings` and user blocks.
   - **Remediation**:
     In `server.ts` and `server.js`:
     ```typescript
     const currentUserId = urlObj.searchParams.get('currentUserId') || (req.headers['x-user-id'] as string) || '';
     if (currentUserId && currentUserId.trim() !== userId.trim()) {
       const isBlocked = await userInteractionRepository.hasBlocked(userId.trim(), currentUserId.trim());
       if (isBlocked) {
         return sendJson(res, 403, { success: false, message: 'Acesso negado: restrições de bloqueio impedem a visualização deste conteúdo.' });
       }
       const privacy = await userInteractionRepository.getPrivacySettings(userId.trim());
       if (privacy) {
         const isFollowing = await userInteractionRepository.isFollowing(currentUserId.trim(), userId.trim());
         if (!privacy.canViewStatistics(currentUserId.trim(), isFollowing)) {
           return sendJson(res, 403, { success: false, message: 'Acesso negado: as configurações de privacidade deste usuário não permitem a visualização de suas estatísticas.' });
         }
       }
     }
     ```

---

## 5. Verification Method

To independently reproduce these empirical findings:

1. **Execute Adversarial Security Suite**:
   ```powershell
   npm --prefix backend run test:e2e -- test/adversarial_uc014_security.spec.ts
   ```
   *Expected outcome*: 17/17 tests run, displaying `[VULNERABILITY DETECTED - A01]` warnings for `Audit 1.1`, `Audit 1.2`, `Audit 1.3`, `Audit 1.5`, and `Audit 2.1`.

2. **Execute Full Backend Baseline Suite**:
   ```powershell
   npm --prefix backend test
   ```
   *Expected outcome*: 17 test suites pass, 172 tests pass, 0 regressions.

3. **Source Files to Inspect**:
   - `backend/src/infrastructure/server.ts` (lines 800–818).
   - `backend/server.js` (lines 2631–2640 and 2783–2795).
   - `backend/test/adversarial_uc014_security.spec.ts`.
