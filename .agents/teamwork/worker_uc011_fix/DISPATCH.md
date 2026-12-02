## 2026-11-09T22:57:03Z

You are the Remediation Developer fixing the items identified by Reviewer 2 for Milestone 1: UC 011.
Your working directory is: c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\worker_uc011_fix
Arm yourself with the skill: c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\skills\senior-development\SKILL.md

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

Your mission:
1. Read the user request at: c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\ORIGINAL_REQUEST.md
2. Read the review findings at: c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\reviewer_2_uc011\handoff.md
3. Fix the following items:
   - Item 1: In `backend/src/infrastructure/database/init_database_complete.sql` (around line 379), update `tb_comment_reports` status column constraint to:
     `status VARCHAR(30) NOT NULL DEFAULT 'PENDENTE' CHECK (status IN ('PENDENTE', 'APROVADA', 'REJEITADA', 'PENDING', 'RESOLVED', 'DISMISSED'))`
   - Item 2: In `backend/src/infrastructure/adapters/repositories/PostgresCommentRepository.ts`, in `save(comment: Comment)`, synchronize `tb_comment_likes` so that unliked items are deleted:
     ```typescript
     if (userLikes.length > 0) {
       await this.pool.query(
         `DELETE FROM tb_comment_likes WHERE comment_id = $1 AND NOT (user_id = ANY($2::varchar[]))`,
         [comment.getId(), userLikes]
       );
     } else {
       await this.pool.query(
         `DELETE FROM tb_comment_likes WHERE comment_id = $1`,
         [comment.getId()]
       );
     }
     ```
   - Item 3: Create `docs/backlog/user-stories/US-011-interagir-comentarios.md` with YAML frontmatter, user story, BDD acceptance criteria in 4 dimensions (Caminho Feliz, Alternativo, Exceção RN-004/RN-005, Caos), and update `docs/requirements-matrix/traceability_graph.md` to link UC 011 to its ports, domain entity, SQL table, and tests.
   - Item 4: In `iniciar_bookworms.bat`, update header line 16 from `(UC 001 AO UC 010)` to `(UC 001 AO UC 011)` and add the bullet for UC 011 (`- UC 011: Comentarios em Discussoes, Respostas Aninhadas, Curtidas e Moderacao`). Ensure line endings remain strictly CRLF and no special characters break cmd.exe.
4. Run `npm test` in `backend/` to verify all 71 tests pass.
5. In `handoff.md`, report the exact changes made and test outputs.
6. Report completion to orchestrator (`d57d4527-de84-44f6-a093-952f701a2b09`).
