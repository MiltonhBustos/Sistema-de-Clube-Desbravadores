# Relatório Técnico de Análise Arquitetural do Backend (UC 011 ao UC 014)

**Projeto:** BookWorms  
**Data:** 2026-11-09  
**Autor:** Backend Architecture Explorer  
**Status:** Concluído — Read-Only Survey  

---

## 1. Sumário Executivo

Esta investigação técnica avaliou a arquitetura do backend do projeto BookWorms para subsidiar a implementação de produção dos próximos quatro casos de uso:
- **UC 011 – Interagir com Comentários** (RF 076 a RF 079)
- **UC 012 – Gerenciar Notificações** (RF 080 a RF 083)
- **UC 013 – Interagir com Usuários** (RF 084 a RF 094)
- **UC 014 – Interagir com Estatísticas** (RF 095 a RF 097)

### Principais Constatações:
1. **Domínio Puro (Domain Core):** As entidades existentes (`User`, `Club`, `Book`, `Goal`, `ReadingLog`, `TimerSession`, `AuthorStory`, `Forum`, `Post`, etc.) estão 100% em conformidade com as regras de Clean Architecture e POO. Não contêm decorators de NestJS (`@Injectable`) nem de ORM (`@Entity`, `@Column`).
2. **Arquitetura Hexagonal:** Separação estrita em camadas:
   - `src/domain/entities/` e `src/domain/value-objects/` (Núcleo)
   - `src/domain/ports/inbound/` e `src/domain/ports/outbound/` (Contratos de Portas)
   - `src/application/use-cases/` (Interatores)
   - `src/infrastructure/` (Adaptadores de persistência, segurança e entrega HTTP)
   - `src/infrastructure/di/container.ts` (Composition Root / Injeção Manual de Dependência)
3. **Estado da Suíte de Testes:** Executado `npm test` via Jest; **9 suítes de teste** e **49 testes automatizados** passaram com 100% de sucesso (zero falhas e zero regressões).
4. **Mecanismo Operacional de Inicialização:** A aplicação utiliza um modelo duplo de entrega:
   - Fontes modulares TypeScript em `backend/src/` com endpoints REST mapeados em `src/infrastructure/server.ts`.
   - Bundle consolidado executável em `backend/server.js`, invocado diretamente por `iniciar_bookworms.bat` e `inicializador.bat` na porta 3001, permitindo execução instantânea e zero-atrito em ambientes Windows locais.
5. **Esquema de Banco Relacional:** `backend/src/infrastructure/database/init_database_complete.sql` contém 16 tabelas consolidadas que suportam os casos de uso UC 001 ao UC 010. Para comportar os casos UC 011 ao UC 014, foram mapeadas **7 novas tabelas** e respectivos índices e restrições.

---

## 2. Diagnóstico da Arquitetura Atual do Backend

### 2.1 Estrutura de Diretórios e Papel de Cada Camada

```
backend/
├── package.json                   # Dependências: @nestjs/core, @nestjs/common, express, bcryptjs, pg, jest
├── server.js                      # Bundle standalone executável Node.js (UC 001 a UC 010)
├── src/
│   ├── application/
│   │   └── use-cases/             # Interatores que implementam as Inbound Ports
│   ├── domain/
│   │   ├── entities/              # Entidades ricas com validação de invariantes (Pure TS)
│   │   ├── value-objects/         # Value Objects (Email, Username com validação RN-003)
│   │   └── ports/
│   │       ├── inbound/           # Interfaces abstratas dos Casos de Uso
│   │       └── outbound/          # Interfaces abstratas dos Repositórios e Serviços de Infra
│   └── infrastructure/
│       ├── adapters/
│       │   ├── controllers/       # Pasta para controladores Inbound
│       │   ├── repositories/      # InMemory* e Postgres* implementando Outbound Ports
│       │   └── security/          # SimplePasswordHasher, SimpleTokenGenerator, CryptoIdGenerator
│       ├── database/
│       │   ├── init_database_complete.sql # DDL consolidado PostgreSQL
│       │   └── postgres.connection.ts     # Pool de conexão pg
│       ├── di/
│       │   └── container.ts       # Composition Root da Injeção de Dependências
│       └── server.ts              # Servidor HTTP Node.js com despachante central de rotas REST
```

### 2.2 Auditoria de Conformidade com POO e Domínio Puro
Foram inspecionadas as classes `User.ts`, `Club.ts`, `Post.ts`, `Book.ts`, `Goal.ts`, `TimerSession.ts`, `AuthorStory.ts`, `Forum.ts`, `Email.ts` e `Username.ts`.
- **Nenhum decorator de framework ou ORM foi encontrado.**
- **Encapsulamento estrito:** Atributos privados (`private readonly id`, `private upvotesCount`, etc.) e métodos de mutação com validação de invariantes.
- **Validações de Regras de Negócio no Domínio:**
  - `RN-001` (Limite de 10 clubes para não-apoiadores) validado em `Club.addMember`.
  - `RN-002` (Idade entre 13 e 150 anos) validado em `User.validateAge`.
  - `RN-003` (Termos censurados) validado em `Username.ts` e `Club.ts`.
  - `RN-004` (Censura de posts) validado em `Post.validateContent`.
  - `RF 046` (Imutabilidade de sessão confirmada) validado em `TimerSession.confirmSession`.

### 2.3 Resultado da Execução dos Testes Automatizados
Comando executado: `npm test` em `backend/`.
- Suítes de teste:
  1. `src/domain/entities/UC007_008_009_010.spec.ts` (PASS)
  2. `src/domain/entities/User.spec.ts` (PASS)
  3. `src/domain/entities/Club.spec.ts` (PASS)
  4. `src/domain/entities/Book.spec.ts` (PASS)
  5. `src/infrastructure/adapters/repositories/PostgresRepositories.spec.ts` (PASS)
  6. `src/domain/entities/Goal.spec.ts` (PASS)
  7. `src/application/use-cases/RegisterUserUseCase.spec.ts` (PASS)
  8. `src/application/use-cases/UC004_005_006.spec.ts` (PASS)
  9. `src/application/use-cases/UC007_008_009_010.spec.ts` (PASS)
- **Total:** 9 suítes passadas, **49 testes passados com sucesso** (tempo: ~9.5s).

---

## 3. Estado Atual do Banco de Dados (`init_database_complete.sql`)

O script DDL existente define 16 tabelas relacionais com chaves primárias `VARCHAR(36)` (UUID v4) e integridade referencial:

| Tabela | Propósito | Regras / Invariantes no Banco |
| :--- | :--- | :--- |
| `tb_users` | Cadastro e gamificação de leitores | `age >= 13`, `level >= 1`, `current_exp >= 0`, username e email UNIQUE |
| `tb_clubs` | Clubes de leitura | `max_members > 0`, `privacy_type IN ('PUBLIC', 'PRIVATE')` |
| `tb_club_members` | Associação leitor-clube | `uq_club_user UNIQUE`, `role IN ('LEADER', 'MODERATOR', 'MEMBER')` |
| `tb_forums` | Fóruns literários | `slug UNIQUE`, `member_count >= 0`, `post_count >= 0` |
| `tb_forum_subscriptions` | Inscrições de leitores em fóruns | `uq_forum_subscription UNIQUE (forum_id, user_id)` |
| `tb_books` | Obras literárias do acervo | `rating_average BETWEEN 0 AND 5`, `forum_id UNIQUE` (RN-015) |
| `tb_user_bookshelf` | Estante pessoal do leitor | `shelf_status IN ('LENDO', 'LIDO', 'QUERO_LER', 'ABANDONADO')` |
| `tb_book_ratings` | Avaliações de livros | `rating BETWEEN 1 AND 5`, `uq_book_user_rating UNIQUE` |
| `tb_reading_logs` | Diários de leitura com EXP | `pages_read > 0`, `exp_earned >= 0` |
| `tb_goals` | Metas pessoais de leitura | `target_value > 0`, `type IN ('PAGINAS_DIA', ...)` |
| `tb_timer_sessions` | Sessões de cronômetro com foco | `duration_seconds >= 0`, `is_confirmed BOOLEAN` (RF 046) |
| `tb_author_stories` | Histórias autorais | `author_id FK`, `forum_id UNIQUE` (RN-015) |
| `tb_story_chapters` | Capítulos serializados | `uq_story_chapter_num UNIQUE (story_id, chapter_number)` |
| `tb_posts` | Postagens de fórum | `forum_id FK`, `user_id FK`, `upvotes >= 0`, `downvotes >= 0` |
| `tb_post_votes` | Votação em posts | `uq_post_user_vote UNIQUE (post_id, user_id)`, `vote_type IN ('UP', 'DOWN')` |
| `tb_post_reports` | Denúncias de moderação de posts | `status IN ('PENDING', 'RESOLVED', 'DISMISSED')` |

---

## 4. Projeto Arquitetural Detalhado para UC 011 ao UC 014

### 4.1 UC 011 – Interagir com Comentários

#### 4.1.1 Requisitos & Regras
- **RF 076:** Criar comentários dentro de posts já criados.
- **RF 077:** Curtir e descurtir comentários (toggle).
- **RF 078:** Denunciar comentários inadequados à moderação.
- **RF 079:** Filtrar comentários por relevância (mais curtidos), mais recentes e mais antigos.
- **RN-004:** Sanitização obrigatória de palavras ofensivas nos comentários.
- **RN-005:** Registro de denúncias vinculado à moderação para controle de 3 infrações em 30 dias.

#### 4.1.2 Entidades de Domínio (`src/domain/entities/Comment.ts`)
- **`Comment`:**
  - Atributos: `id: string`, `postId: string`, `authorId: string`, `authorUsername: string`, `authorAvatar: string`, `content: string`, `parentCommentId?: string`, `likesCount: number`, `userLikes: Set<string>`, `isEdited: boolean`, `createdAt: Date`, `updatedAt: Date`.
  - Invariantes: `content.trim().length >= 2`, bloqueio de termos censurados (`RN-004`).
  - Métodos: `update(newContent: string)`, `like(userId: string)`, `unlike(userId: string)`, `toggleLike(userId: string): { likesCount: number; userLiked: boolean }`, `hasUserLiked(userId: string): boolean`.
- **`CommentReport`:**
  - Atributos: `id: string`, `commentId: string`, `reportedByUserId: string`, `reason: string`, `explanation: string`, `status: 'PENDENTE' | 'APROVADA' | 'REJEITADA'`, `createdAt: Date`.
  - Invariantes: `explanation.length >= 5`.
  - Método: `resolve(decision: 'APROVADA' | 'REJEITADA')`.

#### 4.1.3 Portas Hexagonais
- **Inbound Port (`src/domain/ports/inbound/ICommentUseCases.ts`):**
  ```typescript
  export interface CreateCommentDTO {
    postId: string;
    authorId: string;
    authorUsername: string;
    authorAvatar?: string;
    content: string;
    parentCommentId?: string;
  }

  export interface ICommentUseCases {
    createComment(dto: CreateCommentDTO): Promise<any>;
    findCommentsByPost(postId: string, sortBy?: 'newest' | 'oldest' | 'popular'): Promise<any[]>;
    findCommentsByAuthor(authorId: string): Promise<any[]>;
    likeComment(commentId: string, userId: string): Promise<{ likesCount: number; userLiked: boolean }>;
    reportComment(dto: { commentId: string; reportedByUserId: string; reason: string; explanation: string }): Promise<{ success: boolean; reportId: string }>;
    deleteComment(commentId: string, authorId: string): Promise<{ success: boolean; message: string }>;
  }
  ```
- **Outbound Port (`src/domain/ports/outbound/ICommentRepositoryPort.ts`):**
  ```typescript
  export interface ICommentRepositoryPort {
    save(comment: Comment): Promise<void>;
    findById(id: string): Promise<Comment | null>;
    findByPostId(postId: string, sortBy?: 'newest' | 'oldest' | 'popular'): Promise<Comment[]>;
    findByAuthorId(authorId: string): Promise<Comment[]>;
    delete(id: string): Promise<void>;
    saveLike(commentId: string, userId: string): Promise<void>;
    deleteLike(commentId: string, userId: string): Promise<void>;
    hasUserLiked(commentId: string, userId: string): Promise<boolean>;
    saveReport(report: CommentReport): Promise<void>;
  }
  ```

#### 4.1.4 Interator da Aplicação
- `src/application/use-cases/CommentUseCases.ts`: Implementa `ICommentUseCases`. Injeta `ICommentRepositoryPort`, `IPostRepositoryPort` (para validar se o post existe) e `IIdGeneratorPort`.

#### 4.1.5 Adaptadores de Repositório
- `src/infrastructure/adapters/repositories/InMemoryCommentRepository.ts`
- `src/infrastructure/adapters/repositories/PostgresCommentRepository.ts`

#### 4.1.6 Endpoints HTTP REST
- `GET /api/comments/post/:postId?sortBy=newest|oldest|popular` (RF 076, RF 079)
- `POST /api/comments` (RF 076)
- `POST /api/comments/:commentId/like` (RF 077)
- `POST /api/comments/:commentId/report` (RF 078)
- `DELETE /api/comments/:commentId` (Validação Anti-IDOR do autor via header `x-user-id`)
- `GET /api/comments/author/:authorId` (RF 088)

---

### 4.2 UC 012 – Gerenciar Notificações

#### 4.2.1 Requisitos & Regras
- **RF 080:** Receber notificações como lembretes para retomar leituras.
- **RF 081:** Consultar quais notificações e preferências estão ativadas para si.
- **RF 082:** Editar horários, dias da semana e canais de notificações de lembrete.
- **RF 083:** Desativar completamente as notificações de lembretes.
- **RN-013:** Consentimento explícito para e-mails e lembretes de divulgação.

#### 4.2.2 Entidades de Domínio (`src/domain/entities/Notification.ts`)
- **`NotificationPreference`:**
  - Atributos: `id: string`, `userId: string`, `readingReminders: boolean`, `reminderTime: string` (ex.: "20:00"), `reminderDays: string[]` (ex.: `['SEG', 'TER', ...]`), `clubNotifications: boolean`, `forumNotifications: boolean`, `marketingEmails: boolean`, `updatedAt: Date`.
  - Invariantes: Formato válido de horário `HH:mm` (00:00 a 23:59).
  - Métodos: `enableReminders()`, `disableReminders()`, `updateReminderSchedule(time: string, days: string[])`.
- **`Notification`:**
  - Atributos: `id: string`, `userId: string`, `type: 'REMINDER' | 'FOLLOW' | 'CLUB' | 'COMMENT' | 'SYSTEM'`, `title: string`, `message: string`, `linkUrl?: string`, `isRead: boolean`, `createdAt: Date`.
  - Métodos: `markAsRead()`.

#### 4.2.3 Portas Hexagonais
- **Inbound Port (`src/domain/ports/inbound/INotificationUseCases.ts`):**
  ```typescript
  export interface INotificationUseCases {
    getUserPreferences(userId: string): Promise<any>;
    updatePreferences(userId: string, input: any): Promise<any>;
    toggleReadingReminders(userId: string, enabled: boolean): Promise<any>;
    getUserNotifications(userId: string, onlyUnread?: boolean): Promise<any[]>;
    markAsRead(notificationId: string, userId: string): Promise<{ success: boolean }>;
    markAllAsRead(userId: string): Promise<{ success: boolean }>;
    createNotification(input: any): Promise<any>;
  }
  ```
- **Outbound Port (`src/domain/ports/outbound/INotificationRepositoryPort.ts`):**
  ```typescript
  export interface INotificationRepositoryPort {
    savePreferences(pref: NotificationPreference): Promise<void>;
    findPreferencesByUserId(userId: string): Promise<NotificationPreference | null>;
    saveNotification(notification: Notification): Promise<void>;
    findNotificationsByUserId(userId: string, onlyUnread?: boolean): Promise<Notification[]>;
    findNotificationById(id: string): Promise<Notification | null>;
    markAllAsRead(userId: string): Promise<void>;
  }
  ```

#### 4.2.4 Interator da Aplicação
- `src/application/use-cases/NotificationUseCases.ts`: Implementa `INotificationUseCases`. Injeta `INotificationRepositoryPort`, `IUserRepositoryPort` e `IIdGeneratorPort`.

#### 4.2.5 Adaptadores de Repositório
- `src/infrastructure/adapters/repositories/InMemoryNotificationRepository.ts`
- `src/infrastructure/adapters/repositories/PostgresNotificationRepository.ts`

#### 4.2.6 Endpoints HTTP REST
- `GET /api/notifications/preferences/:userId` (RF 081)
- `PUT /api/notifications/preferences/:userId` (RF 082, RF 083)
- `POST /api/notifications/preferences/:userId/toggle` (RF 083)
- `GET /api/notifications/user/:userId?unread=true|false` (RF 080)
- `POST /api/notifications/:notificationId/read` (RF 080)
- `POST /api/notifications/user/:userId/read-all`

---

### 4.3 UC 013 – Interagir com Usuários

#### 4.3.1 Requisitos & Regras
- **RF 084:** Consultar perfil público de outro usuário (bio, avatar, nível, EXP, conquistas).
- **RF 085:** Consultar clubes de leitura públicos dos quais o outro usuário faz parte.
- **RF 086:** Consultar diários de leitura públicos do outro usuário.
- **RF 087:** Consultar postagens públicas publicadas pelo outro usuário.
- **RF 088:** Consultar comentários públicos feitos pelo outro usuário.
- **RF 089:** Consultar estatísticas públicas de leitura do outro usuário.
- **RF 090:** Seguir outro usuário (gera notificação no UC 012).
- **RF 091:** Deixar de seguir usuário (unfollow).
- **RF 092:** Bloquear outro usuário (encerra seguir mútuo e oculta perfil).
- **RF 093:** Desbloquear outro usuário.
- **RF 094:** Denunciar perfil de usuário (RN-003, RN-005).

#### 4.3.2 Entidades de Domínio (`src/domain/entities/UserInteraction.ts`)
- **`UserFollow`:** `id: string`, `followerId: string`, `followingId: string`, `createdAt: Date`. Invariante: `followerId !== followingId`.
- **`UserBlock`:** `id: string`, `blockerId: string`, `blockedId: string`, `createdAt: Date`. Invariante: `blockerId !== blockedId`.
- **`UserReport`:** `id: string`, `reportedUserId: string`, `reportedByUserId: string`, `reason: string`, `explanation: string`, `status: 'PENDENTE' | 'APROVADA' | 'REJEITADA'`, `createdAt: Date`. Invariantes: `explanation.length >= 5`, `reportedUserId !== reportedByUserId`.
- **`UserPrivacySettings`:** `id: string`, `userId: string`, `isProfilePublic: boolean`, `isClubsPublic: boolean`, `isReadingLogsPublic: boolean`, `isCommentsPublic: boolean`, `isStatsPublic: boolean`, `updatedAt: Date`.

#### 4.3.3 Portas Hexagonais
- **Inbound Port (`src/domain/ports/inbound/IUserInteractionUseCases.ts`):**
  ```typescript
  export interface IUserInteractionUseCases {
    getPublicProfile(viewerId: string, targetUserId: string): Promise<any>;
    getPublicClubs(viewerId: string, targetUserId: string): Promise<any[]>;
    getPublicReadingLogs(viewerId: string, targetUserId: string): Promise<any[]>;
    getPublicPosts(viewerId: string, targetUserId: string): Promise<any[]>;
    getPublicComments(viewerId: string, targetUserId: string): Promise<any[]>;
    getPublicStats(viewerId: string, targetUserId: string): Promise<any>;
    followUser(followerId: string, targetUserId: string): Promise<{ success: boolean; isFollowing: boolean }>;
    unfollowUser(followerId: string, targetUserId: string): Promise<{ success: boolean; isFollowing: boolean }>;
    blockUser(blockerId: string, targetUserId: string): Promise<{ success: boolean }>;
    unblockUser(blockerId: string, targetUserId: string): Promise<{ success: boolean }>;
    getBlockedUsers(userId: string): Promise<any[]>;
    reportUser(dto: { reportedUserId: string; reportedByUserId: string; reason: string; explanation: string }): Promise<{ success: boolean; reportId: string }>;
    getPrivacySettings(userId: string): Promise<any>;
    updatePrivacySettings(userId: string, input: any): Promise<any>;
    checkRelationship(viewerId: string, targetUserId: string): Promise<{ isFollowing: boolean; isBlocked: boolean; isBlocking: boolean }>;
  }
  ```
- **Outbound Port (`src/domain/ports/outbound/IUserInteractionRepositoryPort.ts`):**
  ```typescript
  export interface IUserInteractionRepositoryPort {
    saveFollow(follow: UserFollow): Promise<void>;
    deleteFollow(followerId: string, followingId: string): Promise<void>;
    isFollowing(followerId: string, followingId: string): Promise<boolean>;
    countFollowers(userId: string): Promise<number>;
    countFollowing(userId: string): Promise<number>;
    saveBlock(block: UserBlock): Promise<void>;
    deleteBlock(blockerId: string, blockedId: string): Promise<void>;
    isBlocked(userAId: string, userBId: string): Promise<boolean>;
    findBlockedUsers(blockerId: string): Promise<UserBlock[]>;
    saveReport(report: UserReport): Promise<void>;
    findPrivacySettings(userId: string): Promise<UserPrivacySettings | null>;
    savePrivacySettings(settings: UserPrivacySettings): Promise<void>;
  }
  ```

#### 4.3.4 Interator da Aplicação
- `src/application/use-cases/UserInteractionUseCases.ts`: Implementa `IUserInteractionUseCases`. Injeta `IUserInteractionRepositoryPort`, `IUserRepositoryPort`, `IClubRepositoryPort`, `IReadingLogRepositoryPort`, `IPostRepositoryPort`, `ICommentRepositoryPort`, `INotificationRepositoryPort` e `IIdGeneratorPort`.

#### 4.3.5 Adaptadores de Repositório
- `src/infrastructure/adapters/repositories/InMemoryUserInteractionRepository.ts`
- `src/infrastructure/adapters/repositories/PostgresUserInteractionRepository.ts`

#### 4.3.6 Endpoints HTTP REST
- `GET /api/users/:targetUserId/public-profile` (RF 084)
- `GET /api/users/:targetUserId/public-clubs` (RF 085)
- `GET /api/users/:targetUserId/public-reading-logs` (RF 086)
- `GET /api/users/:targetUserId/public-posts` (RF 087)
- `GET /api/users/:targetUserId/public-comments` (RF 088)
- `GET /api/users/:targetUserId/public-stats` (RF 089)
- `POST /api/users/:targetUserId/follow` (RF 090)
- `POST /api/users/:targetUserId/unfollow` (RF 091)
- `POST /api/users/:targetUserId/block` (RF 092)
- `POST /api/users/:targetUserId/unblock` (RF 093)
- `GET /api/users/me/blocks`
- `POST /api/users/:targetUserId/report` (RF 094)
- `GET /api/users/me/privacy`
- `PUT /api/users/me/privacy`

---

### 4.4 UC 014 – Interagir com Estatísticas

#### 4.4.1 Requisitos & Regras
- **RF 095:** Consultar dashboard de estatísticas próprias (páginas lidas, tempo total de leitura, livros finalizados, ritmo de leitura, gêneros favoritos).
- **RF 096:** Compartilhar estatísticas de leitura em outros aplicativos (geração de card estilizado resumido e texto para redes).
- **RF 097:** Utilizar filtros de consulta por período (Todo o período, Ano, Mês, Semana ou Faixa de Datas).

#### 4.4.2 Entidades e Value Objects de Domínio (`src/domain/entities/ReadingStatistics.ts`)
- **`ReadingStatistics`:**
  - Atributos: `userId: string`, `period: 'ALL' | 'YEAR' | 'MONTH' | 'WEEK' | 'CUSTOM'`, `startDate?: Date`, `endDate?: Date`, `totalPagesRead: number`, `totalReadingMinutes: number`, `totalReadingHours: number`, `totalBooksCompleted: number`, `readingStreakDays: number`, `averagePagesPerDay: number`, `averageMinutesPerDay: number`, `favoriteGenre: string`, `genreDistribution: { genre: string; count: number; pages: number }[]`, `timeline: { label: string; pages: number; minutes: number }[]`.
  - Métodos puros de agregação de métricas a partir dos logs de leitura (`ReadingLog`), estante (`UserBookShelf`) e cronômetros (`TimerSession`).
- **`ShareableStatsCard` (Value Object):**
  - Atributos: `title: string`, `userName: string`, `userLevel: number`, `streakDays: number`, `totalPages: number`, `totalBooks: number`, `totalHours: number`, `topGenre: string`, `badge: string`, `shareableText: string`.

#### 4.4.3 Portas Hexagonais
- **Inbound Port (`src/domain/ports/inbound/IStatisticsUseCases.ts`):**
  ```typescript
  export interface StatsFilterDTO {
    period?: 'ALL' | 'YEAR' | 'MONTH' | 'WEEK' | 'CUSTOM';
    year?: number;
    month?: number;
    startDate?: string;
    endDate?: string;
  }

  export interface IStatisticsUseCases {
    getUserStatistics(userId: string, filter?: StatsFilterDTO): Promise<any>;
    getShareableCard(userId: string, filter?: StatsFilterDTO): Promise<any>;
  }
  ```
- **Outbound:** A agregação é orquestrada diretamente combinando `IReadingLogRepositoryPort`, `IUserBookShelfRepositoryPort`, `ITimerRepositoryPort`, `IBookRepositoryPort` e `IUserRepositoryPort`.

#### 4.4.4 Interator da Aplicação
- `src/application/use-cases/StatisticsUseCases.ts`: Implementa `IStatisticsUseCases`.

#### 4.4.5 Endpoints HTTP REST
- `GET /api/stats/user/:userId?period=ALL|YEAR|MONTH|WEEK&year=2026&month=11` (RF 095, RF 097)
- `GET /api/stats/user/:userId/share?period=ALL|YEAR|MONTH` (RF 096)

---

## 5. Especificação de Alterações no Esquema de Banco de Dados (`init_database_complete.sql`)

Para incorporar os casos de uso UC 011 a UC 014, o script DDL deve receber a seguinte seção complementar:

```sql
-- ==============================================================================
-- 10. COMENTÁRIOS, CURTIDAS E MODERAÇÃO (UC 011 - RF 076 a RF 079, RN-004, RN-005)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS tb_comments (
    id VARCHAR(36) PRIMARY KEY,
    post_id VARCHAR(36) NOT NULL REFERENCES tb_posts(id) ON DELETE CASCADE,
    user_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    username VARCHAR(100) NOT NULL,
    user_avatar VARCHAR(500),
    content TEXT NOT NULL,
    parent_comment_id VARCHAR(36) REFERENCES tb_comments(id) ON DELETE CASCADE,
    likes_count INTEGER NOT NULL DEFAULT 0 CHECK (likes_count >= 0),
    is_edited BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_comments_post ON tb_comments(post_id);
CREATE INDEX IF NOT EXISTS idx_comments_user ON tb_comments(user_id);
CREATE INDEX IF NOT EXISTS idx_comments_parent ON tb_comments(parent_comment_id);

CREATE TABLE IF NOT EXISTS tb_comment_likes (
    id VARCHAR(36) PRIMARY KEY,
    comment_id VARCHAR(36) NOT NULL REFERENCES tb_comments(id) ON DELETE CASCADE,
    user_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_comment_user_like UNIQUE (comment_id, user_id)
);

CREATE TABLE IF NOT EXISTS tb_comment_reports (
    id VARCHAR(36) PRIMARY KEY,
    comment_id VARCHAR(36) NOT NULL REFERENCES tb_comments(id) ON DELETE CASCADE,
    reported_by_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    reason VARCHAR(80) NOT NULL,
    details TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'RESOLVED', 'DISMISSED')),
    reported_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_comment_reports_status ON tb_comment_reports(status);

-- ==============================================================================
-- 11. NOTIFICAÇÕES & PREFERÊNCIAS DE LEMBRETE (UC 012 - RF 080 a RF 083, RN-013)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS tb_notification_preferences (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL UNIQUE REFERENCES tb_users(id) ON DELETE CASCADE,
    reading_reminders BOOLEAN NOT NULL DEFAULT TRUE,
    reminder_time VARCHAR(5) NOT NULL DEFAULT '20:00',
    reminder_days VARCHAR(50) NOT NULL DEFAULT 'SEG,TER,QUA,QUI,SEX,SAB,DOM',
    club_notifications BOOLEAN NOT NULL DEFAULT TRUE,
    forum_notifications BOOLEAN NOT NULL DEFAULT TRUE,
    marketing_emails BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tb_notifications (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    type VARCHAR(30) NOT NULL CHECK (type IN ('REMINDER', 'FOLLOW', 'CLUB', 'COMMENT', 'SYSTEM')),
    title VARCHAR(150) NOT NULL,
    message TEXT NOT NULL,
    link_url VARCHAR(500),
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON tb_notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON tb_notifications(created_at);

-- ==============================================================================
-- 12. SEGUIDORES, BLOQUEIOS E DENÚNCIAS DE USUÁRIOS (UC 013 - RF 084 a RF 094, RN-003, RN-005)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS tb_user_follows (
    id VARCHAR(36) PRIMARY KEY,
    follower_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    following_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_user_follow UNIQUE (follower_id, following_id),
    CONSTRAINT chk_no_self_follow CHECK (follower_id <> following_id)
);

CREATE INDEX IF NOT EXISTS idx_follows_follower ON tb_user_follows(follower_id);
CREATE INDEX IF NOT EXISTS idx_follows_following ON tb_user_follows(following_id);

CREATE TABLE IF NOT EXISTS tb_user_blocks (
    id VARCHAR(36) PRIMARY KEY,
    blocker_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    blocked_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_user_block UNIQUE (blocker_id, blocked_id),
    CONSTRAINT chk_no_self_block CHECK (blocker_id <> blocked_id)
);

CREATE INDEX IF NOT EXISTS idx_blocks_blocker ON tb_user_blocks(blocker_id);
CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON tb_user_blocks(blocked_id);

CREATE TABLE IF NOT EXISTS tb_user_reports (
    id VARCHAR(36) PRIMARY KEY,
    reported_user_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    reported_by_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    reason VARCHAR(80) NOT NULL,
    details TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'RESOLVED', 'DISMISSED')),
    reported_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_no_self_report CHECK (reported_user_id <> reported_by_id)
);

CREATE INDEX IF NOT EXISTS idx_user_reports_status ON tb_user_reports(status);

CREATE TABLE IF NOT EXISTS tb_user_privacy_settings (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL UNIQUE REFERENCES tb_users(id) ON DELETE CASCADE,
    is_profile_public BOOLEAN NOT NULL DEFAULT TRUE,
    is_clubs_public BOOLEAN NOT NULL DEFAULT TRUE,
    is_reading_logs_public BOOLEAN NOT NULL DEFAULT TRUE,
    is_comments_public BOOLEAN NOT NULL DEFAULT TRUE,
    is_stats_public BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

---

## 6. Recomendações Estruturais e Plano de Implementação para a Squad

1. **Ordem de Implementação por Dependência:**
   - **Fase 1:** UC 011 (Comentários): Depende de `tb_posts` e `tb_users`. Base para comentários em discussões.
   - **Fase 2:** UC 012 (Notificações): Depende de `tb_users`. Fornece a infraestrutura de alertas que alimenta lembretes e interações.
   - **Fase 3:** UC 013 (Interação de Usuários): Depende de `tb_users`, `tb_clubs`, `tb_reading_logs`, `tb_posts`, `tb_comments` e dispara notificações do UC 012.
   - **Fase 4:** UC 014 (Estatísticas): Agregador de dados de `tb_reading_logs`, `tb_user_bookshelf`, `tb_timer_sessions` e `tb_users`.
2. **Estratégia TDD:**
   - Para cada caso de uso, o `qa-sdet` deve formular suítes unitárias de entidades (`Comment.spec.ts`, `Notification.spec.ts`, `UserInteraction.spec.ts`, `ReadingStatistics.spec.ts`) e suítes de caso de uso integradas em memória (`UC011_012_013_014.spec.ts`).
3. **Sincronização de Execução:**
   - Para garantir que `iniciar_bookworms.bat` continue rodando perfeitamente sem falhas locais, qualquer nova entidade ou rota adicionada em `src/infrastructure/server.ts` deve ser espelhada fielmente no bundle `backend/server.js` com seed data compatível.
