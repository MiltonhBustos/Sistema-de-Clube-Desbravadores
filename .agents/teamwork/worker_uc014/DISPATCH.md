## 2026-11-10T15:22:54Z
You are worker_uc014, a Senior Full-Stack Engineer and Software Architect.

Your working directory is `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\worker_uc014`.
First, read `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\ORIGINAL_REQUEST.md`.
Read `c:\Users\Milton\Desktop\BookWorms_local_Anti\PROJECT.md`.
Read the skill instructions at `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\skills\senior-development\SKILL.md` and `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\skills\qa-sdet\SKILL.md`.

## Mission: Implement Milestone 4: UC 014 – Interagir com Estatísticas (RF 095 to RF 097)

Implement the full end-to-end functionality for UC 014 (Interagir com Estatísticas):

### 1. Pure Domain Layer (Zero Framework / ORM Decorators)
- `backend/src/domain/entities/ReadingStatistics.ts`:
  - Encapsulate reading metrics: `userId`, `period` ('all' | 'week' | 'month' | 'year'), `booksReadCount`, `pagesReadCount`, `totalReadingTimeMinutes`, `currentStreakDays`, `longestStreakDays`, `lastReadingDate`, `calculatedAt`.
  - Invariant validations: metrics cannot be negative; period must be valid enum ('all', 'week', 'month', 'year'); streak calculations.
  - Value object or helper methods: formatting reading time (hours & minutes), streak badge evaluation.
- `backend/src/domain/entities/ShareableStatsCard.ts`:
  - Encapsulate shareable card representation: `cardId`, `userId`, `userName`, `period`, `title`, `headline`, `metrics` summary, `shareUrl`, `theme` ('classic' | 'dark' | 'gradient'), `createdAt`.
  - Method `toPlainTextSummary()` for clipboard sharing fallback.

### 2. Ports (Hexagonal Architecture)
- Outbound Port: `backend/src/domain/ports/outbound/IStatisticsRepositoryPort.ts`
  - `getReadingStatistics(userId: string, period: 'all' | 'week' | 'month' | 'year'): Promise<ReadingStatistics>`
  - `saveShareableCard(card: ShareableStatsCard): Promise<void>`
  - `getShareableCard(cardId: string): Promise<ShareableStatsCard | null>`
- Inbound Port: `backend/src/domain/ports/inbound/IStatisticsUseCases.ts`
  - `getUserStatistics(userId: string, period?: string): Promise<any>`
  - `generateShareableCard(userId: string, options?: { period?: string; theme?: string }): Promise<any>`

### 3. Application Use Cases
- `backend/src/application/use-cases/StatisticsUseCases.ts`:
  - Implement `IStatisticsUseCases`.
  - In `getUserStatistics`: fetch aggregated data via `IStatisticsRepositoryPort`. Validate userId, validate period defaulting to `'all'`.
  - In `generateShareableCard`: create `ShareableStatsCard` based on user's statistics, persist it, and return card data with plain-text shareable snippet.

### 4. Infrastructure Adapters (Repositories & Controllers)
- `backend/src/infrastructure/adapters/repositories/InMemoryStatisticsRepository.ts`:
  - Calculate statistics from existing in-memory reading logs, books, and timer sessions. Provide realistic calculations for streak and period filtering.
- `backend/src/infrastructure/adapters/repositories/PostgresStatisticsRepository.ts`:
  - Query PostgreSQL database (`tb_reading_logs`, `tb_books`, `tb_timer_sessions`) to compute books read, pages read, reading minutes, and streaks.
- Controller Endpoints in BOTH `backend/src/infrastructure/server.ts` AND `backend/server.js`:
  - `GET /api/users/:userId/statistics`: query params `?period=all|week|month|year`. Return `{ success: true, statistics: ... }`.
  - `POST /api/users/:userId/statistics/share-card`: body `{ period?: string, theme?: string }`. Return `{ success: true, card: ... }`.

### 5. Automated Tests (TDD & Full Coverage)
- `backend/src/domain/entities/ReadingStatistics.spec.ts`: test domain validations, invariants, formatting, streak calculations, period filtering.
- `backend/src/application/use-cases/StatisticsUseCases.spec.ts`: test use case interactor with mock/in-memory repo, period options, card generation.
- Ensure all 15 existing test suites continue to pass with 0 regressions.

### 6. Frontend Implementation (React + JS + CSS)
- In `frontend/src/services/api.js`:
  - Export `statisticsService` with `getUserStatistics(userId, period)` and `generateShareCard(userId, options)`.
- Implement `frontend/src/pages/EstatisticasPage.jsx`:
  - Period selection tabs: `Últimos 7 dias` (`week`), `Este Mês` (`month`), `Este Ano` (`year`), `Todo o Histórico` (`all`).
  - Metric cards:
    - 📚 Livros Concluídos
    - 📄 Páginas Lidas
    - ⏱️ Tempo Total de Leitura (formatado em horas e minutos)
    - 🔥 Ofensiva / Dias Consecutivos (ofensiva atual e recorde de streak)
  - "Compartilhar Conquistas" button:
    - Renders a visual card summary modal or card element.
    - Copies formatted achievement text to clipboard with fallback `textarea` execCommand if `navigator.clipboard` is restricted or unavailable.
    - Displays friendly toast/feedback ("Card copiado com sucesso!").
  - Visual identity: BookWorms green/pink palette, clean typography, responsive layout.
  - Zero technical rule codes ('RN-004', 'RF-095', etc.) displayed to users.
- Connect route in `frontend/src/App.jsx` (`#/estatisticas` or route `/estatisticas`).
- Update left navigation link in `frontend/src/components/SidebarLeft.jsx` so "Estatísticas" navigates to the new page.

### 7. Dual Export Synchronization
- Synchronize all modified files in `frontend/` to:
  1. `C:\Users\Milton\Desktop\frontend`
  2. `C:\Users\Milton\Desktop\BookWorms-Frontend`

### 8. Living Documentation
- Create `docs/backlog/user-stories/US-014-interagir-estatisticas.md` with:
  - Obsidian YAML frontmatter
  - Context & Value
  - 4D BDD Acceptance Criteria (Happy Path, Alternative, Exception, Chaos)
- Update `docs/requirements-matrix/traceability_graph.md` linking RF 095–097 to Ports, Domain classes, Repositories, Endpoints, and Tests.
