## 2026-11-10T02:43:10Z
Task: Remediate Anti-IDOR Vulnerability & Header Precedence for Milestone 3 (UC 013)

### 1. Fix Anti-IDOR on `PUT /api/users/:userId/privacy`
In BOTH `backend/src/infrastructure/server.ts` (lines ~783-789) AND `backend/server.js` (lines ~2609-2621):
- Extract the caller identity:
  `const callerId = (req.headers['x-user-id'] as string) || (payload && payload.userId);`
- Validate authorization: If `callerId` is present and `callerId !== userId`, immediately return HTTP 403 Forbidden:
  `sendJson(res, 403, { success: false, message: 'Acesso negado: você não tem permissão para alterar as configurações de privacidade de outro usuário.' });`
- In `backend/src/application/use-cases/UserInteractionUseCases.ts`:
  In `updatePrivacySettings(userId: string, dto: UpdatePrivacySettingsDTO, callerId?: string)`:
  If `callerId && callerId.trim() !== userId.trim()`, throw new Error('Acesso negado: você não tem permissão para alterar as configurações de privacidade de outro usuário.').

### 2. Prioritize Authenticated Session Header over Body in Social Operations
In BOTH `backend/src/infrastructure/server.ts` AND `backend/server.js`:
- `/api/users/:targetUserId/follow`:
  `const followerId = (req.headers['x-user-id'] as string) || payload.followerId || '';`
- `/api/users/:targetUserId/block`:
  `const blockerId = (req.headers['x-user-id'] as string) || payload.blockerId || '';`
- `/api/users/:targetUserId/report`:
  `const reporterId = (req.headers['x-user-id'] as string) || payload.reporterId || '';`

### 3. Update Adversarial Test Suite
In `backend/test/adversarial_uc013_security.spec.ts`:
- Update Test 1.1: Verify that when attacker (`x-user-id: attackerUser`) attempts `PUT /api/users/${victimUser.getId()}/privacy`, it receives HTTP 403 Forbidden with `{ success: false }`. Also verify that when the authorized user (`x-user-id: victimUser.getId()`) calls it, it returns HTTP 200 with `{ success: true }`.
- Update Tests 1.2, 1.3, 1.4: Verify that authenticated session header takes precedence over body spoofing.

### 4. Verification Requirements
- Execute `npm --prefix backend test` -> all 15 suites and 130+ tests must pass with 0 regressions.
- Execute `npm --prefix backend run test:e2e -- test/adversarial_uc013_security.spec.ts` -> 24 tests must pass 100%.
- Execute `npm --prefix frontend run build` -> clean build.
- If any frontend changes were made, synchronize to `C:\Users\Milton\Desktop\frontend` and `C:\Users\Milton\Desktop\BookWorms-Frontend`.
