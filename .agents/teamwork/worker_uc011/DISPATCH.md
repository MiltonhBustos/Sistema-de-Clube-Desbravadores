## 2026-11-09T22:27:46Z
You are the Senior Full-Stack Developer implementing Milestone 1: UC 011 – Interagir com Comentários (RF 076 to RF 079).
Your working directory is: c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\worker_uc011
Arm yourself with the skill: c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\skills\senior-development\SKILL.md

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

Your mission:
1. Read the user request at: c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\ORIGINAL_REQUEST.md
2. Read the project scope in `c:\Users\Milton\Desktop\BookWorms_local_Anti\PROJECT.md` and the survey report in `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\spec_miner_survey\analysis.md` and `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\explorer_backend\analysis.md`.
3. Implement UC 011 in Backend (Hexagonal Architecture & Clean Code):
   - Pure Domain Entities in TypeScript without NestJS/ORM decorators:
     - `backend/src/domain/entities/Comment.ts` (with business rules for RN-004 offensive language validation, edit/delete permissions, like count invariants).
     - `backend/src/domain/entities/CommentReport.ts` (report tracking and status).
   - Inbound and Outbound Ports:
     - `backend/src/domain/ports/inbound/ICommentUseCases.ts`
     - `backend/src/domain/ports/outbound/ICommentRepositoryPort.ts`
   - Use Cases / Application:
     - Interactors implementing comment creation, replying (threads), liking, reporting, editing, and deleting with Anti-IDOR validation.
   - Adapters:
     - `InMemoryCommentRepository` and `PostgresCommentRepository`.
     - HTTP Endpoints in `backend/src/infrastructure/server.ts` and mirrored in `backend/server.js`:
       - `POST /api/posts/:postId/comments`
       - `GET /api/posts/:postId/comments`
       - `POST /api/comments/:commentId/like`
       - `POST /api/comments/:commentId/report`
       - `PUT /api/comments/:commentId`
       - `DELETE /api/comments/:commentId`
   - Automated Tests:
     - Create unit and integration tests in `backend/src/domain/entities/Comment.spec.ts` and `backend/src/application/use-cases/CommentUseCases.spec.ts`.
     - Run `npm test` in `backend/` — verify that all new tests PASS and all 49 existing tests continue to PASS (0 regressions).
4. Implement UC 011 in Frontend:
   - In `frontend/src/services/api.js`: add `commentService` with methods for list, create, like, report, edit, delete.
   - In `frontend/src/utils/errorSanitizer.js`: ensure friendly error message sanitization (strips `RN-xxx`).
   - In `frontend/src/components/Feed.jsx`: add an interactive, collapsible comments section under each post showing existing comments, reply button (1 level nested threads), like button with count, report modal/button, edit/delete options for author, and sanitized error alerts.
   - Run `npm --prefix frontend run build` to verify clean compilation with 0 errors.
5. Write your handoff report in `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\worker_uc011\handoff.md`. Include exact test and build outputs.
6. Report completion to the orchestrator (conversation ID: d57d4527-de84-44f6-a093-952f701a2b09).
