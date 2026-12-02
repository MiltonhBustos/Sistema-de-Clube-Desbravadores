## 2026-11-10T16:28:10Z

You are worker_m5_infra, a Senior DevOps, Database & Technical Writing Engineer.

Your working directory is `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\worker_m5_infra`.
First, read `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\ORIGINAL_REQUEST.md`.
Read `c:\Users\Milton\Desktop\BookWorms_local_Anti\PROJECT.md`.
Read the skill instructions at `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\skills\devops-sre\SKILL.md` and `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\skills\technical-writing\SKILL.md`.

## Mission: Execute and Verify Milestone 5 (Database DDL, Living Docs & Windows Batch Scripts)

### 1. Database DDL Verification & Polish (`backend/src/infrastructure/database/init_database_complete.sql`)
- Inspect all tables supporting UC 011 to UC 014:
  - Section 10: Comments (`tb_comments`, `tb_comment_likes`, `tb_comment_reports`)
  - Section 11: Notifications (`tb_notifications`, `tb_notification_preferences`)
  - Section 12: User Interactions (`tb_user_followers`, `tb_user_blocks`, `tb_user_reports`, `tb_user_privacy_settings`)
  - Section 13: Statistics & Achievements (`tb_shareable_stats_cards`)
- Ensure all indexes, foreign keys, cascade deletes, and check constraints are valid and consistent.
- Execute SQL validation or run `PostgresRepositories.spec.ts` to verify clean execution.

### 2. Living Documentation Audit & Synchronization
- Inspect all User Stories in `docs/backlog/user-stories/`:
  - `US-011-interagir-comentarios.md`
  - `US-012-gerenciar-notificacoes.md`
  - `US-013-interagir-usuarios.md`
  - `US-014-interagir-estatisticas.md`
  Ensure each has:
  - Obsidian YAML frontmatter (`id`, `title`, `epic`, `status: done`, `points`, `tags`)
  - Context & Value statement
  - 4D BDD Acceptance Criteria (Happy Path, Alternative, Exception, Chaos)
- Inspect `docs/requirements-matrix/traceability_graph.md`:
  - Ensure the Mermaid graph and Traceability Matrix link RF 076 to RF 097 to Ports, Domain Classes, Repositories, and Automated Test Suites.

### 3. Windows Batch Scripts (`iniciar_bookworms.bat` and `inicializador.bat`)
- Inspect both scripts in the project root:
  - `iniciar_bookworms.bat`
  - `inicializador.bat`
- Verify that banners / headers explicitly declare support for `(UC 001 AO UC 014)` and list all 4 new use cases in the menu/info.
- Verify that both scripts use CRLF (`\r\n`) line endings strictly.
- Verify that encoding is valid UTF-8 without BOM.
- Verify zero cmd.exe-breaking characters (avoid unescaped `%`, `!`, mismatched parentheses, or broken ANSI escape sequences).
- Test execution / dry-run syntax of batch scripts if possible.

### 4. Verification Requirements
- Run `npm --prefix backend test` -> all 17 test suites (174 tests) must pass with 0 regressions.
- Run `npm --prefix frontend run build` -> clean production build.
- If any frontend changes occur, synchronize to `C:\Users\Milton\Desktop\frontend` and `C:\Users\Milton\Desktop\BookWorms-Frontend`.
