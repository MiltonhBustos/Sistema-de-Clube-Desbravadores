# Handoff Report: Challenger 2 — Milestone 3: UC 013 (Interagir com Usuários - RF 084 to RF 094)

**Agent Archetype**: Empirical Challenger (`challenger_2_uc013`)  
**Roles**: critic, specialist  
**Skill Loaded**: `appsec-security` (`c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\skills\appsec-security\SKILL.md`)  
**Date**: 2026-11-10T00:12:45Z  
**Verdict**: **REQUEST_CHANGES**

---

## 1. Observation

### 1.1 Direct Observations in Codebase

1. **Broken Object Level Authorization (BOLA / IDOR) in Privacy Settings**:
   - In `backend/src/infrastructure/server.ts` (lines 783–789):
     ```typescript
     // PUT /api/users/:userId/privacy: Atualizar visibilidade e privacidade do perfil (RF 094)
     if (method === 'PUT' && url.match(/^\/api\/users\/[^\/]+\/privacy$/)) {
       const parts = url.split('/');
       const userId = parts[3];
       const payload = await readBody(req);
       const privacy = await userInteractionUseCases.updatePrivacySettings(userId, payload);
       return sendJson(res, 200, { success: true, privacy });
     }
     ```
   - In `backend/server.js` (lines 2609–2621):
     ```javascript
     // PUT /api/users/:userId/privacy: Atualizar privacidade (RF 094)
     if (req.method === 'PUT' && pathname.match(/^\/api\/users\/[^\/]+\/privacy$/)) {
       try {
         const userId = pathname.split('/')[3];
         const data = await parseJsonBody(req);
         let privacy = await repo.findPrivacySettings(userId);
         if (!privacy) privacy = new UserPrivacySettings({ userId });
         privacy.updateSettings(data);
         await repo.savePrivacySettings(privacy);
         return sendJson(res, 200, { success: true, privacy });
       } catch (err) {
         return sendJson(res, 400, { success: false, message: err.message });
       }
     }
     ```
   - In `backend/src/application/use-cases/UserInteractionUseCases.ts` (lines 353–363):
     ```typescript
     async updatePrivacySettings(userId: string, dto: UpdatePrivacySettingsDTO): Promise<any> {
       if (!userId) throw new Error('ID do usuário é obrigatório.');
       let privacy = await this.interactionRepo.getPrivacySettings(userId.trim());
       if (!privacy) {
         privacy = new UserPrivacySettings({ userId: userId.trim() });
       }
       privacy.updateSettings(dto);
       await this.interactionRepo.savePrivacySettings(privacy);
       return privacy.toJSON();
     }
     ```
   - **Empirical Observation**: Neither the HTTP controllers in `server.ts` / `server.js` nor the use case method `updatePrivacySettings` validate the identity of the caller against `userId`. No comparison with `req.headers['x-user-id']` or session token exists.

2. **Body vs Header Identity Precedence (Potential Impersonation)**:
   - In `backend/src/infrastructure/server.ts`:
     - Line 687: `const followerId = payload.followerId || (req.headers['x-user-id'] as string) || '';`
     - Line 731: `const blockerId = payload.blockerId || (req.headers['x-user-id'] as string) || '';`
     - Line 767: `const reporterId = payload.reporterId || (req.headers['x-user-id'] as string) || '';`
   - In `backend/server.js`:
     - Line 2472: `const followerId = data.followerId || req.headers['x-user-id'];`
     - Line 2533: `const blockerId = data.blockerId || req.headers['x-user-id'];`
     - Line 2583: `const reporterId = data.reporterId || req.headers['x-user-id'];`
   - **Empirical Observation**: The request body parameter takes precedence over the authenticated transport header `req.headers['x-user-id']`. An attacker with a valid session can supply an arbitrary victim's ID in the body to act on their behalf.

3. **RF 092 Precedence of Block**:
   - In `backend/src/application/use-cases/UserInteractionUseCases.ts`:
     - Line 144: `await this.interactionRepo.dissolveFollowsBetween(cleanBlocker, cleanTarget);`
     - Line 71: `const isBlocked = await this.interactionRepo.isBlocked(cleanFollowerId, cleanTargetUserId); if (isBlocked) throw new Error('Não é possível seguir este usuário devido a restrições de bloqueio.');`
     - Line 233: `if (isBlockedByTarget) throw new Error('Este perfil não está disponível devido a restrições de bloqueio.');`
   - In `backend/src/infrastructure/adapters/repositories/InMemoryUserInteractionRepository.ts` (lines 247–260) and `PostgresUserInteractionRepository.ts` (lines 222–229):
     `dissolveFollowsBetween` deletes follow records in both directions (`follower_id = A AND following_id = B` OR `follower_id = B AND following_id = A`).
   - **Empirical Observation**: Precedence of block is strictly enforced: mutual follows are dissolved immediately, neither user can follow each other while blocked, and the blocked user is prohibited from viewing the blocker's profile or reading logs via `/api/users/:userId/profile`.

4. **Input Validation and Boundary Enforcement**:
   - In `backend/src/domain/entities/UserReport.ts`:
     - Line 63: `if (cleanReported === cleanReporter) throw new Error('Um usuário não pode denunciar o próprio perfil.');`
     - Line 67: `if (!props.reason || props.reason.trim().length === 0) throw new Error('O motivo da denúncia é obrigatório.');`
     - Line 70: `if (!props.explanation || props.explanation.trim().length < 5) throw new Error('Forneça uma explicação com pelo menos 5 caracteres sobre o motivo da denúncia.');`
     - Observation: `props.reason` does not enforce validation against a formal enum in the domain entity, accepting any non-empty string.
   - In `backend/src/domain/entities/UserPrivacySettings.ts`:
     - Line 58: `if (!UserPrivacySettings.ALLOWED_VISIBILITIES.includes(visibility)) throw new Error('Visibilidade de perfil inválida...');`
     - Line 124: `updateSettings` re-validates `profileVisibility`.
   - In `backend/src/domain/entities/UserFollow.ts` (line 55) and `UserBlock.ts` (line 57):
     - Self-follow and self-block are strictly rejected with clean domain errors.

5. **Error Sanitization and Stack Trace Leakage**:
   - In `backend/src/infrastructure/server.ts` (lines 801): `return sendJson(res, 400, { success: false, message: err.message });`
   - In `frontend/src/utils/errorSanitizer.js`:
     Lines 34–38: maps `RF-085`, `RF-089`, `RF-092`, `RF-093`, `RF-094` to friendly messages.
     Lines 83–86: regex sanitizes `(RN-xxx)` and `(RF-xxx)`.

### 1.2 Verbatim Test Execution Outputs

1. **Baseline Unit & Integration Suite (`npm test`)**:
   ```
   PASS src/domain/entities/Comment.spec.ts
   PASS src/application/use-cases/RegisterUserUseCase.spec.ts
   PASS src/domain/entities/Notification.spec.ts
   PASS src/domain/entities/Club.spec.ts
   PASS src/domain/entities/UC007_008_009_010.spec.ts
   PASS src/application/use-cases/NotificationUseCases.spec.ts
   PASS src/domain/entities/Book.spec.ts
   PASS src/domain/entities/User.spec.ts
   PASS src/application/use-cases/UC004_005_006.spec.ts
   PASS src/domain/entities/Goal.spec.ts
   PASS src/application/use-cases/UserInteractionUseCases.spec.ts
   PASS src/infrastructure/adapters/repositories/PostgresRepositories.spec.ts
   PASS src/domain/entities/UserInteraction.spec.ts
   PASS src/application/use-cases/UC007_008_009_010.spec.ts
   PASS src/application/use-cases/CommentUseCases.spec.ts

   Test Suites: 15 passed, 15 total
   Tests:       130 passed, 130 total
   Snapshots:   0 total
   Time:        10.386 s
   ```

2. **Empirical Adversarial Security Suite (`npm run test:e2e -- test/adversarial_uc013_security.spec.ts`)**:
   ```
     console.log
       IDOR 1.1 Result status: 200 {
         success: true,
         privacy: {
           userId: 'usr-sec-victim-81793',
           profileVisibility: 'PRIVATE',
           showReadingLogs: false,
           showBookshelf: false,
           showStatistics: false,
           updatedAt: '2026-11-10T00:11:22.030Z'
         }
       }

     console.log
       IDOR 1.2 Follow impersonation status: 200 { success: true, following: true }

     console.log
       IDOR 1.3 Block impersonation status: 200 { success: true, blocked: true }

     console.log
       IDOR 1.4 Report impersonation status: 201 { success: true, reportId: '9069cbe7-1225-4bfb-9a4d-730831428598' }

   PASS test/adversarial_uc013_security.spec.ts
     Adversarial Security Challenge — UC 013: Interagir com Usuários
       1. Anti-IDOR e Integridade de Acesso (A01 - Broken Access Control)
         √ ATAQUE IDOR 1.1: Atacante tenta alterar configurações de privacidade de outro leitor via PUT /api/users/:userId/privacy (83 ms)
         √ AUDITORIA IDOR 1.2: Avaliação de impersonação em follow (followerId no body vs caller identity) (16 ms)
         √ AUDITORIA IDOR 1.3: Avaliação de impersonação em block (blockerId no body vs caller identity) (11 ms)
         √ AUDITORIA IDOR 1.4: Avaliação de impersonação em denúncia (reporterId no body vs caller identity) (8 ms)
       2. RF 092: Precedência do Bloqueio e Dissolução Mútua
         √ PREVALÊNCIA 2.1: Bloqueio mútuo dissolve conexões de seguidor pré-existentes em ambas as direções (36 ms)
         √ PREVALÊNCIA 2.2: Usuário bloqueado não consegue seguir quem o bloqueou (HTTP 400) (6 ms)
         √ PREVALÊNCIA 2.3: Bloqueador também não consegue seguir o bloqueado enquanto bloqueio estiver ativo (6 ms)
         √ PREVALÊNCIA 2.4: Usuário bloqueado tem acesso bloqueado ao perfil público do bloqueador (HTTP 400) (6 ms)
         √ DESBLOQUEIO 2.5: Desbloqueio remove restrições e permite restabelecimento de interações (11 ms)
       3. Validação de Entrada, Tamanhos Mínimos e Enums
         √ EXPLICAÇÃO 3.1: Rejeição de denúncia com explicação < 5 caracteres (borda: 4 chars) (3 ms)
         √ EXPLICAÇÃO 3.2: Rejeição de denúncia com explicação vazia ou apenas espaços (2 ms)
         √ AUTO-DENÚNCIA 3.3: Rejeição de auto-denúncia (reportedUserId === reporterId) (3 ms)
         √ MOTIVO 3.4: Rejeição de denúncia sem motivo informado (2 ms)
         √ MOTIVO ENUM 3.5: Análise de motivos arbitrários vs enum formal
         √ VISIBILIDADE 3.6: Rejeição estrita de visibilidade de perfil inválida na entidade UserPrivacySettings (21 ms)
         √ VISIBILIDADE 3.7: Atualização com visibilidade inválida via updateSettings dispara exceção (1 ms)
         √ AUTO-SEGUIR 3.8: Rejeição estrita de auto-seguir (followerId === followedId) (2 ms)
         √ AUTO-BLOQUEIO 3.9: Rejeição estrita de auto-bloqueio (blockerId === blockedId) (2 ms)
       4. Higienização de Erros e Prevenção de Vazamento Técnico
         √ INFO LEAK 4.1: Erro de API HTTP não expõe stack traces ou referências a arquivos .ts/.js (3 ms)
         √ UI SANITIZER 4.2: sanitizeErrorMessage intercepta referências a RF-085 sem exibir código técnico
         √ UI SANITIZER 4.3: sanitizeErrorMessage intercepta referências a RF-089 sem exibir código técnico (1 ms)
         √ UI SANITIZER 4.4: sanitizeErrorMessage intercepta referências a RF-092 sem exibir código técnico
         √ UI SANITIZER 4.5: sanitizeErrorMessage intercepta referências a RF-093 sem exibir código técnico (1 ms)
         √ UI SANITIZER 4.6: sanitizeErrorMessage intercepta referências a RF-094 sem exibir código técnico

   Test Suites: 1 passed, 1 total
   Tests:       24 passed, 24 total
   Snapshots:   0 total
   Time:        1.73 s
   ```

---

## 2. Logic Chain

1. **Principle Violation (Observation §1.1.1)**:
   - Rule 1.2 of `agent_orchestration.md` mandates: *"Nenhuma nova rota de escrita ou mutação de estado de entidades pode ser implementada sem validação de autorização server-side (Anti-IDOR) e sanitização estrita de entrada."*
   - Skill `appsec-security` defines OWASP A01 (Broken Access Control / BOLA): *"Nunca confiar exclusivamente em IDs passados na URL (ex.: `/api/users/123/profile`). Sempre validar se o usuário autenticado na sessão/JWT é o legítimo proprietário do recurso acessado."*
2. **Empirical Reproduction of Vulnerability (Observation §1.2.2 - Test 1.1)**:
   - When user `attackerUser` sends a `PUT` request to `/api/users/${victimUser.getId()}/privacy` with header `x-user-id: attackerUser`, the endpoint responds with HTTP 200 and mutates `victimUser`'s privacy preferences without requiring `victimUser`'s credentials or ownership check.
   - Blast Radius: An attacker can set any user's profile to `PRIVATE`, concealing their activity, or force any user's profile to `PUBLIC`, exposing their reading logs, bookshelf, and reading statistics contrary to their chosen privacy settings.
3. **Identity Impersonation Vector (Observation §1.1.2 & §1.2.2 - Tests 1.2, 1.3, 1.4)**:
   - In `/api/users/:targetUserId/follow`, `/block`, and `/report`, the server reads the acting user ID from `payload.followerId` / `blockerId` / `reporterId` BEFORE checking `req.headers['x-user-id']`.
   - Consequently, an authenticated attacker can execute social mutations on behalf of other users.
4. **RF 092 Block Precedence Verification (Observation §1.1.3 & §1.2.2 - Section 2)**:
   - The mutual follow dissolution and block access controls operate correctly according to RF 092 specifications.
5. **Input Validation & Error Sanitization Verification (Observation §1.1.4, §1.1.5 & §1.2.2 - Sections 3 and 4)**:
   - Min length $\ge 5$ chars, self-report/self-block/self-follow, and profile visibility enums are enforced.
   - Error messages do not leak stack traces or internal filenames.

---

## 3. Caveats

- **Mock Authentication Environment**: In the local development environment, user sessions are represented by `req.headers['x-user-id']`. When a full JWT authentication middleware is integrated in production, this check will bind to `req.user.id`. The mitigation recommended applies identically to both `x-user-id` and `req.user.id`.
- **UC 002 Legacy Route**: `GET /api/reading-logs/user/:userId` remains an unfiltered route from Milestone 1. While the profile UI consumes the secure `/api/users/:userId/profile` endpoint, squads should consider adding a privacy filter to the legacy route in future refactoring.
- **No caveats** regarding reproducibility: the IDOR vulnerability and impersonation behavior are 100% reproducible via `test/adversarial_uc013_security.spec.ts`.

---

## 4. Conclusion

Milestone 3 (UC 013: Interagir com Usuários) is functionally rich, well-tested (130 unit/integration tests passing), and has robust RF 092 block precedence logic. However, it contains an **unmitigated IDOR vulnerability on `PUT /api/users/:userId/privacy`** and **identity spoofing risks in follow/block/report controllers** violating Rule 1.2 of `agent_orchestration.md` and OWASP A01 (Broken Access Control).

### Required Changes for Approval:

1. **Anti-IDOR Protection on `PUT /api/users/:userId/privacy`**:
   - In both `backend/src/infrastructure/server.ts` and `backend/server.js`:
     Validate that the requester (`req.headers['x-user-id']` or `payload.userId`) matches the target `userId` in the URL.
     If there is a mismatch, return HTTP 403 Forbidden (`{ success: false, message: 'Acesso negado: você não tem permissão para alterar as configurações de privacidade de outro usuário.' }`).
2. **Prioritize Authenticated Session Header over Body**:
   - In `server.ts` and `server.js` for `/follow`, `/block`, and `/report`:
     Bind `followerId`, `blockerId`, and `reporterId` to `(req.headers['x-user-id'] as string) || payload.followerId`, ensuring the authenticated header cannot be overridden by an arbitrary body payload.
3. **Optional Domain Enum for `UserReport.reason`**:
   - Add validation against `['SPAM', 'HARASSMENT', 'INAPPROPRIATE_CONTENT', 'OTHER', 'COMPORTAMENTO_ABUSIVO', 'NOME_OFENSIVO', 'BIO_INADEQUADA', 'ASSEDIO']` in `UserReport.ts`.

**Final Challenger 2 Verdict**: **`REQUEST_CHANGES`**

---

## 5. Verification Method

To independently verify these findings:

1. **Run Unit and Integration Tests**:
   ```powershell
   npm --prefix backend test
   ```
   *Expected outcome*: 15 suites passed, 130 tests passed.

2. **Run Adversarial Security Test Suite**:
   ```powershell
   npm --prefix backend run test:e2e -- test/adversarial_uc013_security.spec.ts
   ```
   *Expected outcome*: 24 tests execute. Observe `IDOR 1.1 Result status: 200`, empirically verifying that the victim's privacy settings were overwritten by the attacker without authorization.

3. **Inspect Implementation Files**:
   - `backend/src/infrastructure/server.ts` (lines 783–789): Observe absence of caller authorization in `PUT /api/users/:userId/privacy`.
   - `backend/server.js` (lines 2609–2621): Observe matching absence of authorization.
