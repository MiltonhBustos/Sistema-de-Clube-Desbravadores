# Original User Request

## Approved Task Prompt — 2026-11-09T22:15:40Z

Implement the next four use cases (UC 011 – Interagir com Comentários, UC 012 – Gerenciar Notificações, UC 013 – Interagir com Usuários, UC 014 – Interagir com Estatísticas) for the BookWorms project for production, delivering fully integrated backend, frontend, database, documentation, and startup script updates.

Integrity mode: development

## Requirements

### R1. Implement Use Cases UC 011 through UC 014
Implement UC 011 (Interagir com Comentários, RF 076 to RF 079), UC 012 (Gerenciar Notificações, RF 080 to RF 083), UC 013 (Interagir com Usuários, RF 084 to RF 094), and UC 014 (Interagir com Estatísticas, RF 095 to RF 097) in full accordance with the project documentation in `docs/`, strictly satisfying all functional requirements, non-functional requirements, and business rules.

### R2. Backend Implementation with Hexagonal Architecture and Clean Code
Implement domain entities, value objects, ports (inbound and outbound), use case interactors, and infrastructure adapters in NestJS and TypeScript following Clean Code and SOLID principles, ensuring pure domain logic without ORM or framework decorators in domain models.

### R3. Frontend Implementation and Dual Export Synchronization
Implement the user interface components and interactions in React (JavaScript and CSS) matching the BookWorms visual identity, ensuring technical business rule codes (e.g., 'RN-002', 'RN-012') are never shown to end users in UI forms. Immediately synchronize all changes in `frontend/` to `C:\Users\Milton\Desktop\frontend` and `C:\Users\Milton\Desktop\BookWorms-Frontend`.

### R4. Database Schema and Living Documentation Updates
Update the PostgreSQL database schema and DDL (`backend/src/infrastructure/database/init_database_complete.sql`) to support all new entities, relations, and operations for UC 011 to UC 014. Update all project documentation in `docs/` (backlog, user stories with BDD acceptance criteria, and traceability matrix/graph) upon completion.

### R5. Windows Launcher Scripts
Update and verify `iniciar_bookworms.bat` and `inicializador.bat`, ensuring they are functional, formatted with CRLF line endings, and free of special characters that break `cmd.exe`.

## Acceptance Criteria

### Automated Testing and Verification
- [ ] Automated unit and integration tests (Jest / Supertest) are implemented for UC 011, UC 012, UC 013, and UC 014.
- [ ] All new tests pass, and all existing 41 tests continue to pass with zero regressions.
- [ ] Frontend compiles and builds cleanly without errors.
- [ ] Database DDL in `init_database_complete.sql` executes cleanly against PostgreSQL.

### Architecture, UI, and System Integrity
- [ ] Backend domain entities and value objects contain no NestJS or TypeORM/Prisma decorators.
- [ ] No technical business rule codes (such as 'RN-002' or 'RN-012') are displayed to end users in UI forms.
- [ ] All changes made to `frontend/` are synchronized identically to `C:\Users\Milton\Desktop\frontend` and `C:\Users\Milton\Desktop\BookWorms-Frontend`.
- [ ] `iniciar_bookworms.bat` and `inicializador.bat` launch the system without batch syntax, encoding, or CRLF errors.
- [ ] Project documentation in `docs/backlog/` and `docs/requirements-matrix/` is fully updated to reflect UC 011 through UC 014.
