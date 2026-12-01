## 2026-11-09T23:36:16Z
You are the Senior Full-Stack Developer implementing Milestone 3: UC 013 – Interagir com Usuários (RF 084 to RF 094).
Your working directory is: c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\worker_uc013
Arm yourself with the skill: c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\skills\senior-development\SKILL.md

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

Your mission:
1. Read the user request at: c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\ORIGINAL_REQUEST.md
2. Read `PROJECT.md` and survey reports in `.agents/teamwork/spec_miner_survey/analysis.md` and `.agents/teamwork/explorer_backend/analysis.md`.
3. Backend Implementation (Hexagonal Architecture & Clean Code):
   - Pure Domain Entities in TypeScript without NestJS/ORM decorators:
     - `backend/src/domain/entities/UserFollow.ts`: id, followerId, followedId, createdAt; validation `followerId !== followedId` (reject self-follow).
     - `backend/src/domain/entities/UserBlock.ts`: id, blockerId, blockedId, createdAt; validation `blockerId !== blockedId` (reject self-block).
     - `backend/src/domain/entities/UserReport.ts`: id, reportedUserId, reporterId, reason, explanation, status, createdAt.
     - `backend/src/domain/entities/UserPrivacySettings.ts`: userId, profileVisibility ('PUBLIC' | 'FOLLOWERS_ONLY' | 'PRIVATE'), showReadingLogs, showBookshelf, showStatistics, updatedAt.
   - Ports:
     - `backend/src/domain/ports/inbound/IUserInteractionUseCases.ts`
     - `backend/src/domain/ports/outbound/IUserInteractionRepositoryPort.ts`
   - Use Cases:
     - `backend/src/application/use-cases/UserInteractionUseCases.ts`:
       - `followUser(followerId, targetUserId)`: reject self-follow, check if blocked (in either direction) -> throw error, create follow.
       - `unfollowUser(followerId, targetUserId)`.
       - `getFollowers(userId)`.
       - `getFollowing(userId)`.
       - `blockUser(blockerId, targetUserId)`: reject self-block, dissolve follows in BOTH directions (RF 092 precedence of block), create block.
       - `unblockUser(blockerId, targetUserId)`.
       - `getBlockedUsers(blockerId)`.
       - `isBlocked(userA, userB)`: returns boolean if either blocked the other.
       - `reportUser(reporterId, targetUserId, reason, explanation)`.
       - `getUserProfile(currentUserId, targetUserId)`: returns public profile DTO respecting privacy settings and block status.
       - `getPrivacySettings(userId)`.
       - `updatePrivacySettings(userId, dto)`.
   - Repositories:
     - `InMemoryUserInteractionRepository.ts` (with realistic seed followers and relations)
     - `PostgresUserInteractionRepository.ts`
   - DI & Server Endpoints:
     - Register in `backend/src/infrastructure/di/container.ts`.
     - Register REST endpoints in `backend/src/infrastructure/server.ts` and mirrored in `backend/server.js`:
       - `GET /api/users/:userId/profile`
       - `POST /api/users/:targetUserId/follow`
       - `DELETE /api/users/:targetUserId/follow`
       - `GET /api/users/:userId/followers`
       - `GET /api/users/:userId/following`
       - `POST /api/users/:targetUserId/block`
       - `DELETE /api/users/:targetUserId/block`
       - `GET /api/users/:userId/blocked`
       - `POST /api/users/:targetUserId/report`
       - `GET /api/users/:userId/privacy`
       - `PUT /api/users/:userId/privacy`
   - Database DDL:
     - Update `backend/src/infrastructure/database/init_database_complete.sql` adding `tb_user_followers`, `tb_user_blocks`, `tb_user_reports`, `tb_user_privacy_settings`.
   - Unit & Integration Tests:
     - `backend/src/domain/entities/UserInteraction.spec.ts`
     - `backend/src/application/use-cases/UserInteractionUseCases.spec.ts`
     - Run `npm test` in `backend/` to verify all tests PASS and all 99 existing tests continue to PASS (0 regressions).
4. Frontend Implementation:
   - In `frontend/src/services/api.js`: add `userInteractionService`.
   - In `frontend/src/pages/PerfilUsuarioPage.jsx`: public profile page with avatar, bio, follower count, following count, "Seguir" / "Deixar de seguir" button, "Bloquear" / "Desbloquear" button, "Denunciar" button, tabs for Estante, Leituras públicas, e Clubes públicos.
   - In `frontend/src/components/ReportUserModal.jsx`: modal for reporting a profile.
   - In `frontend/src/App.jsx`: register route `#/perfil/:userId` or `#/perfil-usuario`.
   - In `frontend/src/utils/errorSanitizer.js`: ensure friendly error message sanitization (strips RN-xxx).
   - Run `npm --prefix frontend run build` to verify clean compilation with 0 errors.
   - Synchronize all frontend modifications to `C:\Users\Milton\Desktop\frontend` and `C:\Users\Milton\Desktop\BookWorms-Frontend`.
5. Living Documentation:
   - Create `docs/backlog/user-stories/US-013-interagir-usuarios.md` with YAML frontmatter, user story, BDD acceptance criteria in 4 dimensions.
   - Update `docs/requirements-matrix/traceability_graph.md` to link UC 013 to its ports, domain entity, SQL table, and tests.
6. Write your handoff report in `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\worker_uc013\handoff.md`. Include exact test and build outputs.
7. Report completion to the orchestrator (`d57d4527-de84-44f6-a093-952f701a2b09`).
