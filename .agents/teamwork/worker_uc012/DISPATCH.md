## 2026-11-09T23:05:00Z

You are the Senior Full-Stack Developer implementing Milestone 2: UC 012 – Gerenciar Notificações (RF 080 to RF 083).
Your working directory is: c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\worker_uc012
Arm yourself with the skill: c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\skills\senior-development\SKILL.md

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

Your mission:
1. Read the user request at: c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\ORIGINAL_REQUEST.md
2. Read `PROJECT.md` and survey reports in `.agents/teamwork/spec_miner_survey/analysis.md` and `.agents/teamwork/explorer_backend/analysis.md`.
3. Backend Implementation (Hexagonal Architecture & Clean Code):
   - Pure Domain Entities in TypeScript without NestJS/ORM decorators:
     - `backend/src/domain/entities/Notification.ts`: id, userId, type ('COMMENT' | 'LIKE' | 'FOLLOW' | 'GOAL_REMINDER' | 'SYSTEM'), title, message, read, referenceId, createdAt, methods: `markAsRead()`.
     - `backend/src/domain/entities/NotificationPreference.ts`: userId, emailNotifications, pushNotifications, inAppNotifications, readingReminders, reminderTime, reminderDays, marketingEmails (opt-in explicit default false, RN-013), methods: `updatePreferences()`, `disableReminders()`.
   - Ports:
     - `backend/src/domain/ports/inbound/INotificationUseCases.ts`
     - `backend/src/domain/ports/outbound/INotificationRepositoryPort.ts`
   - Use Cases:
     - `backend/src/application/use-cases/NotificationUseCases.ts` implementing:
       - `getUserNotifications(userId, unreadOnly?)`
       - `getUnreadCount(userId)`
       - `markAsRead(notificationId, userId)` (with Anti-IDOR check)
       - `markAllAsRead(userId)`
       - `getPreferences(userId)`
       - `updatePreferences(userId, dto)`
       - `createNotification(dto)` (helper for system events, comment replies, etc.)
   - Repositories:
     - `InMemoryNotificationRepository.ts` (with realistic seed notifications for active test users)
     - `PostgresNotificationRepository.ts`
   - DI & Server Endpoints:
     - Register in `backend/src/infrastructure/di/container.ts`.
     - Register REST endpoints in `backend/src/infrastructure/server.ts` and mirrored in `backend/server.js`:
       - `GET /api/notifications`
       - `GET /api/notifications/unread-count`
       - `PUT /api/notifications/:notificationId/read`
       - `PUT /api/notifications/read-all`
       - `GET /api/notifications/preferences`
       - `PUT /api/notifications/preferences`
   - Database DDL:
     - Update `backend/src/infrastructure/database/init_database_complete.sql` adding `tb_notifications` and `tb_notification_preferences` with appropriate foreign keys and indexes.
   - Unit & Integration Tests:
     - `backend/src/domain/entities/Notification.spec.ts`
     - `backend/src/application/use-cases/NotificationUseCases.spec.ts`
     - Run `npm test` in `backend/` to verify that all new tests PASS and all 71 existing tests continue to PASS (0 regressions).
4. Frontend Implementation:
   - In `frontend/src/services/api.js`: add `notificationService` (getNotifications, getUnreadCount, markAsRead, markAllAsRead, getPreferences, updatePreferences).
   - In `frontend/src/components/Topbar.jsx`:
     - Add interactive notification bell icon (`🔔`) with unread badge counter (polling or refresh on action).
     - Clicking the bell opens a notification dropdown / popup panel displaying recent notifications, formatted relative times, type badge, click to mark as read, and a "Marcar todas como lidas" button.
     - Add link or button to open Notification Preferences.
   - Create `frontend/src/components/NotificationPreferencesModal.jsx`: modal allowing users to toggle email, push, in-app, reading reminders, reminder time, and marketing opt-in (RN-013), with error sanitization (`errorSanitizer.js`).
   - Run `npm --prefix frontend run build` to verify clean compilation with 0 errors.
   - Synchronize all frontend modifications to `C:\Users\Milton\Desktop\frontend` and `C:\Users\Milton\Desktop\BookWorms-Frontend`.
5. Living Documentation:
   - Create `docs/backlog/user-stories/US-012-gerenciar-notificacoes.md` with YAML frontmatter, user story, BDD acceptance criteria in 4 dimensions (Caminho Feliz, Alternativo, Exceção RN-013, Caos).
   - Update `docs/requirements-matrix/traceability_graph.md` to link UC 012 to its ports, domain entity, SQL table, and tests.
6. Write your handoff report in `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\worker_uc012\handoff.md`. Include exact test and build outputs.
7. Report completion to the orchestrator (`d57d4527-de84-44f6-a093-952f701a2b09`).
