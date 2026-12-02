## 2026-11-10T00:15:57Z
You are worker_uc013_fix, a Senior Software & Security Engineer.

Your working directory is `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\worker_uc013_fix`.
First, read `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\ORIGINAL_REQUEST.md`.
Read the skill instructions at `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\skills\senior-development\SKILL.md` and `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\skills\appsec-security\SKILL.md`.

Read the full report from Challenger 2 at `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\challenger_2_uc013\handoff.md`.

## Task: Remediate Anti-IDOR Vulnerability & Header Precedence for Milestone 3 (UC 013)

### 1. Fix Anti-IDOR on `PUT /api/users/:userId/privacy`
In BOTH `backend/src/infrastructure/server.ts` (lines ~783-789) AND `backend/server.js` (lines ~2609-2621):
- Extract the caller identity: `const callerId = (req.headers['x-user-id'] as string) || (payload && payload.userId);`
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

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

Write your final handoff to `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\worker_uc013_fix\handoff.md` and notify me via send_message.
