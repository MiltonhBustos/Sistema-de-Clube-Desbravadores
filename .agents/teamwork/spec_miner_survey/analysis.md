# Relatório de Mineração de Especificações (Specification Survey)
## Casos de Uso UC 011, UC 012, UC 013 e UC 014 — Ecossistema BookWorms

**Autor:** Specification Miner (Survey Squad)  
**Data:** 2026-11-09T22:25:00Z  
**Origem da Demanda:** `ORIGINAL_REQUEST.md` (Approved Task Prompt 2026-11-09T22:15:40Z)  
**Status:** Concluído / Pronto para Handoff Técnico  

---

## 1. Sumário Executivo & Fontes Autoritativas Inspecionadas

A investigação conduzida realizou a mineração exaustiva de todas as fontes canônicas de documentação e código do projeto BookWorms para levantar os requisitos funcionais, regras de negócio, modelos de domínio, esquemas relacionais de banco de dados e critérios de aceite BDD para a próxima fase de desenvolvimento:
- **UC 011 – Interagir com Comentários** (RF 076 a RF 079, RN-004, RN-005)
- **UC 012 – Gerenciar Notificações** (RF 080 a RF 083, RN-013)
- **UC 013 – Interagir com Usuários** (RF 084 a RF 094, RN-003, RN-005)
- **UC 014 – Interagir com Estatísticas** (RF 095 a RF 097, métricas analíticas e compartilhamento)

### 1.1 Fontes Canônicas Inspecionadas:
1. `docs/specifications/clean_all_uc.txt` (linhas 898 a 1232): Fluxos principais, alternativos, pré/pós-condições, atores e gatilhos canônicos dos Casos de Uso.
2. `docs/specifications/BW_Requisitos_Funcionais.md` (linhas 98 a 126): Definição nominal de cada Requisito Funcional (RF 076 a RF 097).
3. `docs/specifications/BW_Regras_de_Negocio.md`: Regras de negócio atreladas (RN-001 a RN-015, com destaque para RN-003, RN-004, RN-005 e RN-013).
4. `docs/requirements-matrix/traceability_graph.md` & `traceability_matrix_improvements.md`: Grafo Mermaid e matriz RTM de arquitetura hexagonal existente (UC 001 a UC 010).
5. `backend/src/infrastructure/database/init_database_complete.sql`: DDL relacional em PostgreSQL consolidado das 16 tabelas dos UC 001 a UC 010.
6. `backend/src/infrastructure/server.ts` & `backend/src/infrastructure/di/container.ts`: Servidor HTTP REST e injeção de dependência atual.
7. `frontend/src/`: Componentes React (`Feed.jsx`, `Topbar.jsx`, etc.), `AppContext.jsx`, `api.js` e diretrizes de identidade visual.
8. `backend/` suíte de testes Jest: 9 suites de teste passando com 49 testes automatizados com 100% de sucesso.

---

## 2. Catálogo Detalhado de Especificações por Caso de Uso

### 2.1 UC 011 – Interagir com Comentários

#### 2.1.1 Escopo e Definição Funcional
O caso de uso permite que leitores participem de discussões ativas dentro dos posts publicados nos fóruns do BookWorms. Engloba o envio de respostas (com suporte a árvore de comentários / respostas aninhadas), atribuição de curtidas (upvote/toggle like), denúncia para a equipe de moderação e ordenação/filtragem dinâmica dos comentários.

#### 2.1.2 Decomposição dos Requisitos Funcionais
| Requisito | Título / Objetivo | Entradas | Saídas | Regras de Negócio |
| :--- | :--- | :--- | :--- | :--- |
| **RF 076** | Criar comentários em posts existentes | `postId`, `userId`, `username`, `userAvatar`, `content`, `parentCommentId?` | `Comment` criado com `id`, `createdAt`, `likesCount: 0` | **RN-004** (Censura de termos impróprios/ofensivos) |
| **RF 077** | Curtir comentários criados | `commentId`, `userId` | `{ liked: boolean, likesCount: number }` | Nenhuma (Alternância / toggle like idempotente) |
| **RF 078** | Denunciar comentários criados | `commentId`, `reportedById`, `reason`, `details?` | `{ success: boolean, reportId: string }` | **RN-004**, **RN-005** (Fila de moderação, limite de infrações) |
| **RF 079** | Filtrar comentários em consultas | `postId`, `sortBy: 'recent' \| 'oldest' \| 'likes'` | Lista de comentários reordenada | Nenhuma |

#### 2.1.3 Entidades de Domínio e Invariantes (POO Puro)
- **`Comment` (`src/domain/entities/Comment.ts`)**:
  - Atributos: `id: string`, `postId: string`, `userId: string`, `username: string`, `userAvatar?: string`, `content: string`, `parentCommentId?: string`, `likesCount: number`, `createdAt: Date`, `updatedAt: Date`.
  - Invariantes:
    - `content` não pode ser vazio e deve ter entre 1 e 2000 caracteres.
    - Sanitização contra termos ofensivos da lista negra do BookWorms (**RN-004**).
    - `likesCount` nunca pode ser negativo (`likesCount >= 0`).
    - Métodos de negócio: `addLike()`, `removeLike()`, `editContent(newContent: string)`.
- **`CommentReport` (`src/domain/entities/CommentReport.ts`)**:
  - Atributos: `id: string`, `commentId: string`, `reportedById: string`, `reason: string`, `details?: string`, `status: 'PENDING' | 'RESOLVED' | 'DISMISSED'`, `reportedAt: Date`.

#### 2.1.4 Contratos de Portas Hexagonais
- **Inbound Port (`src/domain/ports/inbound/ICommentUseCases.ts`)**:
  ```typescript
  export interface CreateCommentDto {
    postId: string;
    userId: string;
    username: string;
    userAvatar?: string;
    content: string;
    parentCommentId?: string;
  }

  export interface ReportCommentDto {
    commentId: string;
    reportedById: string;
    reason: string;
    details?: string;
  }

  export interface ICommentUseCases {
    createComment(dto: CreateCommentDto): Promise<Comment>;
    findCommentsByPost(postId: string, sortBy?: 'recent' | 'oldest' | 'likes'): Promise<Comment[]>;
    findCommentsByUser(userId: string): Promise<Comment[]>;
    likeComment(commentId: string, userId: string): Promise<{ liked: boolean; likesCount: number }>;
    reportComment(dto: ReportCommentDto): Promise<{ success: boolean; reportId: string }>;
  }
  ```
- **Outbound Port (`src/domain/ports/outbound/ICommentRepositoryPort.ts`)**:
  ```typescript
  export interface ICommentRepositoryPort {
    save(comment: Comment): Promise<Comment>;
    findById(id: string): Promise<Comment | null>;
    findByPostId(postId: string, sortBy?: string): Promise<Comment[]>;
    findByUserId(userId: string): Promise<Comment[]>;
    hasUserLiked(commentId: string, userId: string): Promise<boolean>;
    addLike(commentId: string, userId: string): Promise<number>;
    removeLike(commentId: string, userId: string): Promise<number>;
    saveReport(report: CommentReport): Promise<void>;
  }
  ```

#### 2.1.5 Modelo Relacional PostgreSQL (DDL)
```sql
-- Tabela de Comentários em Posts (UC 011 - RF 076 a RF 079)
CREATE TABLE IF NOT EXISTS tb_comments (
    id VARCHAR(36) PRIMARY KEY,
    post_id VARCHAR(36) NOT NULL REFERENCES tb_posts(id) ON DELETE CASCADE,
    user_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    username VARCHAR(100) NOT NULL,
    user_avatar VARCHAR(500),
    content TEXT NOT NULL,
    parent_comment_id VARCHAR(36) REFERENCES tb_comments(id) ON DELETE CASCADE,
    likes_count INTEGER NOT NULL DEFAULT 0 CHECK (likes_count >= 0),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_comments_post ON tb_comments(post_id);
CREATE INDEX IF NOT EXISTS idx_comments_user ON tb_comments(user_id);
CREATE INDEX IF NOT EXISTS idx_comments_parent ON tb_comments(parent_comment_id);

-- Tabela de Curtidas em Comentários (RF 077)
CREATE TABLE IF NOT EXISTS tb_comment_likes (
    id VARCHAR(36) PRIMARY KEY,
    comment_id VARCHAR(36) NOT NULL REFERENCES tb_comments(id) ON DELETE CASCADE,
    user_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_comment_user_like UNIQUE (comment_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_comment_likes_comment ON tb_comment_likes(comment_id);

-- Denúncias de Comentários à Moderação (RF 078, RN-004, RN-005)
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
```

#### 2.1.6 Critérios de Aceite BDD (4 Dimensões)
```gherkin
Funcionalidade: US-011 - Interagir com Comentários

  # 1. Caminho Feliz
  Cenário: Publicação de comentário em postagem e curtida
    Dado que o usuário "leitor_voraz" está autenticado e visualiza o post "bw/Fantasia/123"
    Quando envia o comentário "Excelente reflexão sobre a jornada do herói!"
    Então o comentário é gravado com sucesso e exibido na lista com 0 curtidas
    Quando outro usuário clica em curtir no comentário
    Então a contagem de curtidas sobe para 1 e o botão reflete estado ativo

  # 2. Caminhos Alternativos
  Cenário: Ordenação dinâmica de comentários (RF 079)
    Dado que existem 10 comentários com diferentes datas e números de curtidas no post
    Quando o usuário seleciona o filtro "Mais Curtidos"
    Então os comentários são reordenados posicionando os mais populares no topo

  # 3. Exceções e Regras de Negócio (RN-004 / RN-005)
  Cenário: Bloqueio de comentário com vocabulário ofensivo (RN-004)
    Dado que o usuário tenta comentar contendo termos censurados
    Quando confirma o envio
    Então a publicação é recusada com mensagem humanizada informando desrespeito às diretrizes
    E nenhum comentário é persistido

  Cenário: Denúncia de comentário com justificativa (RF 078 / RN-005)
    Dado que um comentário contém spoiler crítico sem aviso
    Quando o leitor clica em 🚩 e seleciona o motivo "Spoiler não sinalizado"
    Então a denúncia é registrada no banco com status "PENDING" para os moderadores

  # 4. Resiliência e Caos
  Cenário: Cancelamento de curtida (Toggle Like)
    Dado que o usuário já curtiu um comentário
    Quando clica novamente em curtir
    Então a curtida anterior é desfeita e a contagem decrementa sem erros
```

---

### 2.2 UC 012 – Gerenciar Notificações

#### 2.2.1 Escopo e Definição Funcional
Permite ao usuário receber alertas e lembretes para manter o hábito e ritmo de leitura ativo (RF 080), consultar notificações pendentes e histórico (RF 081), customizar horários, dias e frequência dos lembretes de leitura (RF 082), e ativar/desativar as notificações (RF 083), em plena conformidade com a política de opt-in da **RN-013**.

#### 2.2.2 Decomposição dos Requisitos Funcionais
| Requisito | Título / Objetivo | Entradas | Saídas | Regras de Negócio |
| :--- | :--- | :--- | :--- | :--- |
| **RF 080** | Receber notificações e lembretes de leitura | Disparador de inatividade ou evento de interação social | Notificação persistida e entregue na central do usuário | **RN-013** (Apenas para leitores com opção ativada) |
| **RF 081** | Consultar notificações e status de ativação | `userId` | Lista de notificações (`notifications[]`), contagem não lidas (`unreadCount`), e `preferences` | Nenhuma |
| **RF 082** | Editar informações e horários dos lembretes | `userId`, `reminderTime: 'HH:mm'`, `reminderDays: string[]`, `frequency` | Preferências atualizadas | Formato de hora válido (00:00 a 23:59) |
| **RF 083** | Desativar notificações de lembretes | `userId`, `readingRemindersEnabled: false` | Preferências atualizadas com flag desativada | Nenhuma |

#### 2.2.3 Entidades de Domínio e Invariantes (POO Puro)
- **`Notification` (`src/domain/entities/Notification.ts`)**:
  - Atributos: `id: string`, `userId: string`, `type: NotificationType`, `title: string`, `message: string`, `data?: Record<string, any>`, `isRead: boolean`, `createdAt: Date`.
  - Tipos suportados: `'READING_REMINDER'`, `'POST_COMMENT'`, `'POST_UPVOTE'`, `'NEW_FOLLOWER'`, `'NEW_CHAPTER'`, `'SYSTEM'`.
  - Métodos: `markAsRead()`, `markAsUnread()`.
- **`NotificationPreferences` (`src/domain/entities/NotificationPreferences.ts`)**:
  - Atributos: `id: string`, `userId: string`, `readingRemindersEnabled: boolean`, `reminderTime: string`, `reminderDays: string[]`, `forumAlertsEnabled: boolean`, `socialAlertsEnabled: boolean`, `marketingEmailEnabled: boolean`, `updatedAt: Date`.
  - Invariantes:
    - Validação de horário no formato `^([01]\d|2[0-3]):([0-5]\d)$`.
    - Dias válidos dentro do conjunto `['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']`.
    - Conformidade com a **RN-013**: `marketingEmailEnabled` deve ser `false` por padrão (Opt-in explícito).

#### 2.2.4 Contratos de Portas Hexagonais
- **Inbound Port (`src/domain/ports/inbound/INotificationUseCases.ts`)**:
  ```typescript
  export interface CreateNotificationDto {
    userId: string;
    type: string;
    title: string;
    message: string;
    data?: any;
  }

  export interface UpdatePreferencesDto {
    readingRemindersEnabled?: boolean;
    reminderTime?: string;
    reminderDays?: string[];
    forumAlertsEnabled?: boolean;
    socialAlertsEnabled?: boolean;
    marketingEmailEnabled?: boolean;
  }

  export interface INotificationUseCases {
    createNotification(dto: CreateNotificationDto): Promise<Notification>;
    getUserNotifications(userId: string): Promise<{ notifications: Notification[]; unreadCount: number }>;
    markAsRead(notificationId: string, userId: string): Promise<void>;
    markAllAsRead(userId: string): Promise<void>;
    getPreferences(userId: string): Promise<NotificationPreferences>;
    updatePreferences(userId: string, dto: UpdatePreferencesDto): Promise<NotificationPreferences>;
    toggleReadingReminders(userId: string, enabled: boolean): Promise<NotificationPreferences>;
  }
  ```
- **Outbound Port (`src/domain/ports/outbound/INotificationRepositoryPort.ts`)**:
  ```typescript
  export interface INotificationRepositoryPort {
    saveNotification(notification: Notification): Promise<Notification>;
    findNotificationsByUser(userId: string): Promise<Notification[]>;
    markAsRead(notificationId: string): Promise<void>;
    markAllAsRead(userId: string): Promise<void>;
    getPreferences(userId: string): Promise<NotificationPreferences | null>;
    savePreferences(preferences: NotificationPreferences): Promise<NotificationPreferences>;
  }
  ```

#### 2.2.5 Modelo Relacional PostgreSQL (DDL)
```sql
-- Tabela de Notificações Recebidas (UC 012 - RF 080, RF 081)
CREATE TABLE IF NOT EXISTS tb_notifications (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL CHECK (type IN ('READING_REMINDER', 'POST_COMMENT', 'POST_UPVOTE', 'NEW_FOLLOWER', 'NEW_CHAPTER', 'SYSTEM')),
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    data TEXT,                                                       -- Metadados serializados em JSON (IDs de post, história, etc.)
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON tb_notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON tb_notifications(user_id, created_at DESC);

-- Preferências de Notificação e Lembretes (UC 012 - RF 081, RF 082, RF 083, RN-013)
CREATE TABLE IF NOT EXISTS tb_notification_preferences (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL UNIQUE REFERENCES tb_users(id) ON DELETE CASCADE,
    reading_reminders_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    reminder_time VARCHAR(10) NOT NULL DEFAULT '20:00',
    reminder_days VARCHAR(100) NOT NULL DEFAULT 'MON,TUE,WED,THU,FRI,SAT,SUN',
    forum_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    social_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    marketing_email_enabled BOOLEAN NOT NULL DEFAULT FALSE,          -- RN-013: Consentimento obrigatório prévio
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

#### 2.2.6 Critérios de Aceite BDD (4 Dimensões)
```gherkin
Funcionalidade: US-012 - Gerenciar Notificações

  # 1. Caminho Feliz
  Cenário: Consulta da central de notificações e leitura
    Dado que o usuário possui 3 notificações não lidas no sistema
    Quando clica no ícone de notificações 🔔 na Topbar
    Então a lista de notificações é exibida com badge de contagem "3"
    Quando o usuário clica em "Marcar todas como lidas"
    Então o contador é zerado e todas as notificações são marcadas como lidas

  # 2. Caminhos Alternativos
  Cenário: Configuração de horário de lembrete diário (RF 082)
    Dado que o usuário acessa as configurações de notificação
    Quando define o horário para "21:30" nos dias "Segunda, Quarta e Sexta"
    E clica em salvar
    Então as preferências são gravadas e o novo agendamento passa a vigorar

  # 3. Exceções e Regras de Negócio (RN-013)
  Cenário: Desativação total de lembretes de leitura (RF 083 / RN-013)
    Dado que o usuário desliga o switch "Lembretes de Leitura"
    Quando confirma a alteração
    Então o sistema cessa qualquer envio de lembrete para sua conta
    E nenhuma notificação de inatividade é emitida

  # 4. Resiliência e Caos
  Cenário: Validação de horário inválido
    Dado que o usuário tenta salvar um horário com formato "25:70"
    Quando clica em salvar
    Então o sistema bloqueia a submissão com aviso amigável de horário incorreto
```

---

### 2.3 UC 013 – Interagir com Usuários

#### 2.3.1 Escopo e Definição Funcional
Provê a experiência social completa entre os membros da comunidade BookWorms: consulta a perfis públicos (RF 084), visualização de clubes públicos (RF 085), estante/registros de leitura públicos (RF 086), posts públicos (RF 087), comentários públicos (RF 088) e estatísticas públicas (RF 089). Implementa ainda os fluxos relacionais de seguir leitor (RF 090), deixar de seguir (RF 091), bloqueio mútuo e desbloqueio (RF 092, RF 093) e denúncia de contas maliciosas ou ofensivas (RF 094, com aplicação das **RN-003** e **RN-005**).

#### 2.3.2 Decomposição dos Requisitos Funcionais
| Requisito | Título / Objetivo | Entradas | Saídas | Regras de Negócio |
| :--- | :--- | :--- | :--- | :--- |
| **RF 084** | Consultar perfil público de outro usuário | `targetUserId`, `currentUserId?` | Dados públicos (`username`, `avatar`, `bio`, `level`, `exp`, `streak`, `followersCount`, `followingCount`, `isFollowing`, `isBlocked`) | Respeito a bloqueio mútuo (RF 092) |
| **RF 085** | Consultar clubes públicos de outro usuário | `targetUserId` | Lista de clubes com `privacy_type = 'PUBLIC'` onde o usuário é membro | Nenhuma |
| **RF 086** | Consultar registros de leitura públicos | `targetUserId` | Histórico de `reading_logs` e livros da estante | Nenhuma |
| **RF 087** | Consultar posts de outro usuário | `targetUserId` | Lista de posts publicados pelo usuário nos fóruns | Nenhuma |
| **RF 088** | Consultar comentários de outro usuário | `targetUserId` | Lista de comentários públicos do usuário | Nenhuma |
| **RF 089** | Consultar estatísticas públicas de leitura | `targetUserId` | Totais consolidados de páginas, livros e tempo de foco | Nenhuma |
| **RF 090** | Seguir outro usuário | `followerId`, `followingId` | `{ success: boolean, following: true }` | Não auto-seguir (`followerId != followingId`); Bloqueio mútuo impede |
| **RF 091** | Deixar de seguir usuário (Unfollow) | `followerId`, `followingId` | `{ success: boolean, following: false }` | Nenhuma |
| **RF 092** | Bloquear outro usuário | `blockerId`, `blockedId`, `reason?` | `{ success: boolean, blocked: true }` | Desfaz automaticamente laços de seguidor mútuo |
| **RF 093** | Desbloquear usuário | `blockerId`, `blockedId` | `{ success: boolean, blocked: false }` | Restabelece permissão de interação |
| **RF 094** | Denunciar outro usuário | `reportedUserId`, `reporterId`, `reason`, `details?` | `{ success: boolean, reportId: string }` | **RN-003** (Nomenclatura), **RN-005** (Infrações ativas) |

#### 2.3.3 Entidades de Domínio e Invariantes (POO Puro)
- **`UserFollow` (`src/domain/entities/UserFollow.ts`)**:
  - Atributos: `id: string`, `followerId: string`, `followingId: string`, `createdAt: Date`.
  - Invariante: `followerId !== followingId`.
- **`UserBlock` (`src/domain/entities/UserBlock.ts`)**:
  - Atributos: `id: string`, `blockerId: string`, `blockedId: string`, `reason?: string`, `createdAt: Date`.
  - Invariante: `blockerId !== blockedId`. O bloqueio tem precedência estrita sobre follows e visibilidade.
- **`UserReport` (`src/domain/entities/UserReport.ts`)**:
  - Atributos: `id: string`, `reportedUserId: string`, `reporterId: string`, `reason: string`, `details?: string`, `status: 'PENDING' | 'RESOLVED' | 'DISMISSED'`, `reportedAt: Date`.
  - Razões homologadas: `'NOME_OFENSIVO'`, `'BIO_INADEQUADA'`, `'ASSEDIO'`, `'SPAM'`, `'COMPORTAMENTO_ABUSIVO'`.

#### 2.3.4 Contratos de Portas Hexagonais
- **Inbound Port (`src/domain/ports/inbound/IUserInteractionUseCases.ts`)**:
  ```typescript
  export interface PublicProfileDto {
    id: string;
    username: string;
    avatarUrl?: string;
    bio?: string;
    level: number;
    currentExp: number;
    readingStreakDays: number;
    followersCount: number;
    followingCount: number;
    isFollowing: boolean;
    isBlocked: boolean;
  }

  export interface ReportUserDto {
    reportedUserId: string;
    reporterId: string;
    reason: string;
    details?: string;
  }

  export interface IUserInteractionUseCases {
    getPublicProfile(targetUserId: string, currentUserId?: string): Promise<PublicProfileDto>;
    getUserPublicClubs(targetUserId: string): Promise<any[]>;
    getUserPublicReadingLogs(targetUserId: string): Promise<any[]>;
    getUserPosts(targetUserId: string): Promise<any[]>;
    getUserComments(targetUserId: string): Promise<any[]>;
    getUserPublicStats(targetUserId: string): Promise<{ totalPages: number; totalBooks: number; totalMinutes: number }>;
    followUser(followerId: string, followingId: string): Promise<{ success: boolean }>;
    unfollowUser(followerId: string, followingId: string): Promise<{ success: boolean }>;
    blockUser(blockerId: string, blockedId: string, reason?: string): Promise<{ success: boolean }>;
    unblockUser(blockerId: string, blockedId: string): Promise<{ success: boolean }>;
    reportUser(dto: ReportUserDto): Promise<{ success: boolean; reportId: string }>;
  }
  ```
- **Outbound Port (`src/domain/ports/outbound/IUserInteractionRepositoryPort.ts`)**:
  ```typescript
  export interface IUserInteractionRepositoryPort {
    follow(followerId: string, followingId: string): Promise<void>;
    unfollow(followerId: string, followingId: string): Promise<void>;
    isFollowing(followerId: string, followingId: string): Promise<boolean>;
    countFollowers(userId: string): Promise<number>;
    countFollowing(userId: string): Promise<number>;
    block(blockerId: string, blockedId: string, reason?: string): Promise<void>;
    unblock(blockerId: string, blockedId: string): Promise<void>;
    isBlocked(userA: string, userB: string): Promise<boolean>;
    saveReport(report: UserReport): Promise<void>;
  }
  ```

#### 2.3.5 Modelo Relacional PostgreSQL (DDL)
```sql
-- Vínculo Social de Seguidores (UC 013 - RF 090, RF 091)
CREATE TABLE IF NOT EXISTS tb_user_followers (
    id VARCHAR(36) PRIMARY KEY,
    follower_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    following_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_user_follower UNIQUE (follower_id, following_id),
    CONSTRAINT check_not_self_follow CHECK (follower_id <> following_id)
);

CREATE INDEX IF NOT EXISTS idx_followers_follower ON tb_user_followers(follower_id);
CREATE INDEX IF NOT EXISTS idx_followers_following ON tb_user_followers(following_id);

-- Bloqueios entre Usuários (UC 013 - RF 092, RF 093)
CREATE TABLE IF NOT EXISTS tb_user_blocks (
    id VARCHAR(36) PRIMARY KEY,
    blocker_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    blocked_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    reason VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_user_block UNIQUE (blocker_id, blocked_id),
    CONSTRAINT check_not_self_block CHECK (blocker_id <> blocked_id)
);

CREATE INDEX IF NOT EXISTS idx_blocks_blocker ON tb_user_blocks(blocker_id);
CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON tb_user_blocks(blocked_id);

-- Denúncias de Contas de Usuários (UC 013 - RF 094, RN-003, RN-005)
CREATE TABLE IF NOT EXISTS tb_user_reports (
    id VARCHAR(36) PRIMARY KEY,
    reported_user_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    reporter_id VARCHAR(36) NOT NULL REFERENCES tb_users(id) ON DELETE CASCADE,
    reason VARCHAR(80) NOT NULL,
    details TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'RESOLVED', 'DISMISSED')),
    reported_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_user_reports_status ON tb_user_reports(status);
```

#### 2.3.6 Critérios de Aceite BDD (4 Dimensões)
```gherkin
Funcionalidade: US-013 - Interagir com Usuários

  # 1. Caminho Feliz
  Cenário: Seguir leitor e consultar perfil público
    Dado que o usuário "clarice_lispector" visita o perfil de "machado_assis"
    Quando clica no botão "Seguir"
    Então o status muda para "Seguindo"
    E a contagem de seguidores de "machado_assis" é incrementada em +1
    E "machado_assis" recebe uma notificação de novo seguidor

  # 2. Caminhos Alternativos
  Cenário: Deixar de seguir leitor (Unfollow - RF 091)
    Dado que "clarice_lispector" já segue "machado_assis"
    Quando clica em "Deixar de Seguir"
    Então a relação de seguidor é desfeita e o botão volta a exibir "Seguir"

  # 3. Exceções e Regras de Negócio (RN-003 / RN-005)
  Cenário: Bloqueio mútuo e restrição de acesso (RF 092)
    Dado que o usuário "usuario_a" bloqueia "usuario_b"
    Quando "usuario_b" tenta consultar o perfil ou seguir "usuario_a"
    Então o sistema bloqueia a ação informando que o perfil está indisponível
    E quaisquer laços prévios de seguidor entre ambos são removidos

  Cenário: Denúncia de perfil com nome abusivo (RF 094 / RN-003)
    Dado que uma conta exibe biografia ou apelido com termos censurados
    Quando o usuário reporta com a razão "Nome/Bio inadequada"
    Então a ocorrência é enviada à fila de auditoria com status "PENDING"

  # 4. Resiliência e Caos
  Cenário: Tentativa de seguir ou bloquear a si próprio
    Dado que um usuário tenta invocar a rota de seguir enviando seu próprio ID
    Quando o backend processa a requisição
    Então a operação é sumariamente rejeitada por restrição de domínio
```

---

### 2.4 UC 014 – Interagir com Estatísticas

#### 2.4.1 Escopo e Definição Funcional
Fornece aos usuários um dashboard analítico completo com métricas consolidadas sobre seus hábitos de leitura (RF 095), mecanismo nativo para compartilhar seus marcos e cartões de leitura externamente (RF 096), e filtros temporais dinâmicos para isolar métricas por semana, mês, ano ou histórico total (RF 097).

#### 2.4.2 Decomposição dos Requisitos Funcionais
| Requisito | Título / Objetivo | Entradas | Saídas | Regras de Negócio |
| :--- | :--- | :--- | :--- | :--- |
| **RF 095** | Consultar estatísticas próprias de leitura | `userId`, `period?` | `ReadingStatistics` (páginas lidas, livros lidos, minutos de foco, ritmo diário, gêneros favoritos) | Nenhuma |
| **RF 096** | Compartilhar estatísticas externamente | `userId`, `period?` | `ShareableStatsCard` (texto formatado, hashtags, dados estruturados para Web Share API ou clipboard) | Nenhuma |
| **RF 097** | Filtrar estatísticas por intervalos de tempo | `userId`, `period: 'ALL' \| 'YEAR' \| 'MONTH' \| 'WEEK'` | Dashboard e gráficos recalculados para o intervalo | Intervalos sem dados retornam valores zerados limpos |

#### 2.4.3 Entidades de Domínio e Invariantes (POO Puro)
- **`ReadingStatistics` (`src/domain/entities/ReadingStatistics.ts`)**:
  - Objeto de Valor / Entidade de Agregação pura.
  - Atributos: `userId: string`, `period: string`, `totalPagesRead: number`, `totalBooksCompleted: number`, `totalBooksInProgress: number`, `totalFocusMinutes: number`, `averagePagesPerDay: number`, `currentStreakDays: number`, `genreDistribution: { genre: string; count: number; percentage: number }[]`, `generatedAt: Date`.
  - Métodos puros:
    - `calculateAverageDailyPages(daysInPeriod: number): number`
    - `formatFocusHours(): string` (ex: "14h 30min")
    - `generateShareableSummary(): string` (texto estilizado com a assinatura BookWorms).

#### 2.4.4 Contratos de Portas Hexagonais
- **Inbound Port (`src/domain/ports/inbound/IStatisticsUseCases.ts`)**:
  ```typescript
  export interface StatisticsFilterDto {
    period?: 'ALL' | 'YEAR' | 'MONTH' | 'WEEK';
    year?: number;
    month?: number;
  }

  export interface ShareableStatsCardDto {
    title: string;
    summaryText: string;
    highlights: {
      pagesRead: number;
      booksCompleted: number;
      focusHours: string;
      streakDays: number;
    };
    shareUrl: string;
  }

  export interface IStatisticsUseCases {
    getUserStatistics(userId: string, filter?: StatisticsFilterDto): Promise<ReadingStatistics>;
    generateShareableCard(userId: string, filter?: StatisticsFilterDto): Promise<ShareableStatsCardDto>;
  }
  ```
- **Outbound Port (`src/domain/ports/outbound/IStatisticsRepositoryPort.ts`)**:
  ```typescript
  export interface RawAggregatedMetrics {
    totalPagesRead: number;
    totalBooksCompleted: number;
    totalBooksInProgress: number;
    totalFocusSeconds: number;
    genreCounts: { genre: string; count: number }[];
  }

  export interface IStatisticsRepositoryPort {
    getAggregatedMetrics(userId: string, startDate?: Date, endDate?: Date): Promise<RawAggregatedMetrics>;
  }
  ```

#### 2.4.5 Modelo Relacional PostgreSQL (Agregações e Views)
As estatísticas são agregadas diretamente a partir das tabelas relacionais do sistema (`tb_reading_logs`, `tb_user_bookshelf`, `tb_timer_sessions` e `tb_users`), garantindo consistência relacional total sem duplicação de dados:
```sql
-- Visão agregada opcional para agilidade analítica
CREATE OR REPLACE VIEW vw_user_reading_statistics AS
SELECT 
    u.id AS user_id,
    u.username,
    u.reading_streak_days,
    COALESCE(SUM(rl.pages_read), 0) AS total_pages_read,
    COUNT(DISTINCT CASE WHEN bs.shelf_status = 'LIDO' THEN bs.book_id END) AS total_books_completed,
    COUNT(DISTINCT CASE WHEN bs.shelf_status = 'LENDO' THEN bs.book_id END) AS total_books_in_progress,
    COALESCE(SUM(ts.duration_seconds), 0) AS total_timer_seconds
FROM tb_users u
LEFT JOIN tb_reading_logs rl ON u.id = rl.user_id
LEFT JOIN tb_user_bookshelf bs ON u.id = bs.user_id
LEFT JOIN tb_timer_sessions ts ON u.id = ts.user_id AND ts.is_confirmed = TRUE
GROUP BY u.id, u.username, u.reading_streak_days;
```

#### 2.4.6 Critérios de Aceite BDD (4 Dimensões)
```gherkin
Funcionalidade: US-014 - Interagir com Estatísticas

  # 1. Caminho Feliz
  Cenário: Visualização do dashboard de métricas individuais
    Dado que o usuário registrou 150 páginas lidas e 120 minutos no cronômetro este mês
    Quando acessa a página de "Estatísticas"
    Então o sistema exibe 150 páginas lidas, 2h de leitura e cálculo de média diária

  # 2. Caminhos Alternativos
  Cenário: Filtragem por período temporal (RF 097)
    Dado que o usuário está no dashboard de estatísticas
    Quando altera o seletor de "Todo o histórico" para "Últimos 7 dias"
    Então todos os cartões e gráficos recalculam exibindo apenas a produção da última semana

  # 3. Exceções e Regras de Negócio
  Cenário: Consulta de período sem leituras registradas
    Dado que o usuário não realizou nenhuma leitura no período selecionado
    Quando o dashboard é carregado
    Então o sistema exibe valores zerados (0 páginas, 0 horas) com mensagem estimulando o início de uma leitura

  # 4. Resiliência e Caos
  Cenário: Compartilhamento externo de estatísticas (RF 096)
    Dado que o leitor clica no botão "Compartilhar Estatísticas"
    Quando a Web Share API do navegador estiver disponível
    Então o card nativo de compartilhamento abre com texto formatado do BookWorms
    Quando a Web Share API não estiver suportada
    Então o sistema copia o resumo formatado para a área de transferência informando feedback visual
```

---

## 3. Dicionário de Códigos de Regras de Negócio (RNs) e Mensagens Amigáveis de UI

> **Diretriz Mandatória de UI:** Códigos técnicos internos de regras de negócio (como `RN-002`, `RN-004`, `RN-012`) **nunca devem ser expostos** em formulários ou alertas ao usuário final. A tabela abaixo dita a tradução oficial obrigatória.

| Código da RN | Título Oficial da Regra | Restrição Técnica | Mensagem Amigável Obrigatória para o Usuário (UI) |
| :--- | :--- | :--- | :--- |
| **RN-001** | Limite de Clubes | Usuário comum pode participar de no máximo 10 clubes simultâneos. | "Você atingiu o limite de 10 clubes de leitura simultâneos. Para entrar neste grupo, saia de um clube existente ou conheça nossos planos de Apoiador." |
| **RN-002** | Limite de Faixa Etária | Idade deve ser $\ge 13$ e $\le 150$ anos. | "Para criar sua conta no BookWorms, você precisa ter pelo menos 13 anos de idade e informar uma data de nascimento válida." |
| **RN-003** | Limite de Nomenclatura | Nomes de usuário e apelidos não podem conter termos censurados ou ofensivos. | "O nome de usuário escolhido contém termos não permitidos pelas nossas diretrizes. Por favor, escolha um nome respeitoso." |
| **RN-004** | Limite de Comentários e Posts | Publicações e comentários não podem conter linguagem ofensiva ou discurso de ódio. | "Sua mensagem contém palavras inadequadas que não cumprem as regras da nossa comunidade. Por favor, revise o texto antes de publicar." |
| **RN-005** | Limite de Infrações Recebidas | Máximo de 3 infrações ativas em 30 dias corridos sob pena de suspensão. | "Esta conta possui restrições por violações recorrentes às diretrizes de convivência. Se achar que houve um engano, entre em contato com a moderação." |
| **RN-006** | Saída de Líder de Clube | Ao sair, a liderança passa automaticamente para o membro mais antigo. | "A liderança deste clube foi automaticamente transferida para o participante mais antigo da comunidade." |
| **RN-007** | Somente um Líder por Clube | Cada clube possui exatamente um líder ativo. | "Cada clube de leitura possui apenas um líder ativo responsável pela organização." |
| **RN-008** | Renovação Automática de Apoio | Renovação a cada 30 dias se houver saldo. | "Sua assinatura de apoiador é renovada mensalmente de forma automática para manter seus benefícios ativos." |
| **RN-009** | Antecedência para Cancelamento | Cancelamento com 30 dias de antecedência. | "O cancelamento do apoio pode ser agendado com até 30 dias de antecedência da próxima renovação." |
| **RN-010** | Escolha de Clubes Padrão | Apoiadores escolhem 10 clubes favoritos prioritários. | "Selecione seus 10 clubes prioritários para manter seu acesso garantido caso seu período de apoio termine." |
| **RN-011** | Saída de Clubes Não Padrão | Remoção automática de clubes extras ao findar apoio. | "Ao término do apoio, o acesso aos clubes excedentes foi encerrado, preservando seus 10 favoritos." |
| **RN-012** | Criptografia e Armazenamento Seguro | Proteção criptográfica de dados e conformidade estrita LGPD. | "Seus dados pessoais e de acesso são armazenados com criptografia de ponta a ponta e total privacidade." |
| **RN-013** | Envio de Comunicações sob Opt-in | E-mails e avisos de novidades só podem ser enviados com consentimento prévio. | "Você pode ativar ou desativar os avisos de novos livros e lembretes de leitura quando desejar nas suas preferências." |
| **RN-014** | Permissão de Bloqueio no Modo Foco | Exige autorização de foco para cronômetro. | "Para usar o Modo Foco durante suas sessões de leitura, conceda a permissão de concentração nas opções do sistema." |
| **RN-015** | Fórum Único por Obra | Exatamente 1 fórum exclusivo por livro ou história autoral. | "Esta obra já possui uma comunidade de discussão oficial ativa no BookWorms." |

---

## 4. Tabela de Funcionalidades Descobertas (Features Discovered)

| # | Categoria | Feature | Descrição | Inputs | Outputs | Comportamento de Erro | Descoberto Via |
|---|---|---|---|---|---|---|---|
| 1 | UC 011 - Comentários | Criação de Comentário (RF 076) | Envia comentário de resposta em post de fórum | `postId`, `userId`, `username`, `content`, `parentCommentId?` | Objeto `Comment` criado | HTTP 400 se conteúdo vazio ou contiver termos ofensivos (**RN-004**) | `clean_all_uc.txt:898`, `BW_Requisitos_Funcionais.md:98` |
| 2 | UC 011 - Comentários | Curtir Comentário (RF 077) | Alterna curtida em comentário de post | `commentId`, `userId` | `{ liked: boolean, likesCount: number }` | HTTP 404 se comentário inexistente | `clean_all_uc.txt:915`, `BW_Requisitos_Funcionais.md:99` |
| 3 | UC 011 - Comentários | Denunciar Comentário (RF 078) | Reporta comentário inadequado para análise da moderação | `commentId`, `reportedById`, `reason`, `details?` | `{ success: boolean, reportId: string }` | HTTP 400 se motivo não informado (**RN-004**, **RN-005**) | `clean_all_uc.txt:930`, `BW_Requisitos_Funcionais.md:100` |
| 4 | UC 011 - Comentários | Filtrar Comentários (RF 079) | Reordena comentários por data ou popularidade | `postId`, `sortBy: 'recent' \| 'oldest' \| 'likes'` | Lista reordenada de comentários | Retorna lista vazia se post não possuir comentários | `clean_all_uc.txt:946`, `BW_Requisitos_Funcionais.md:101` |
| 5 | UC 012 - Notificações | Recebimento de Lembretes (RF 080) | Gera e entrega notificações de leitura e alertas sociais | Disparo por inatividade ou evento social | Notificação persistida na central | Não envia se usuário estiver com lembretes desativados (**RN-013**) | `clean_all_uc.txt:960`, `BW_Requisitos_Funcionais.md:104` |
| 6 | UC 012 - Notificações | Consulta de Notificações e Status (RF 081) | Retorna notificações pendentes e status das preferências ativadas | `userId` | `{ notifications[], unreadCount, preferences }` | HTTP 404 se usuário inexistente | `clean_all_uc.txt:977`, `BW_Requisitos_Funcionais.md:105` |
| 7 | UC 012 - Notificações | Edição de Informações de Lembrete (RF 082) | Configura horários, dias e frequência dos lembretes | `userId`, `reminderTime`, `reminderDays` | Preferências salvas | HTTP 400 se formato de horário inválido | `clean_all_uc.txt:992`, `BW_Requisitos_Funcionais.md:106` |
| 8 | UC 012 - Notificações | Desativação de Lembretes (RF 083) | Desabilita completamente envio de notificações de leitura | `userId`, `readingRemindersEnabled: false` | Preferências atualizadas | HTTP 400 em caso de payload inválido | `clean_all_uc.txt:1007`, `BW_Requisitos_Funcionais.md:107` |
| 9 | UC 013 - Usuários | Consulta de Perfil Público (RF 084) | Exibe dados públicos do perfil de outro membro | `targetUserId`, `currentUserId?` | Objeto `PublicProfileDto` | HTTP 403 / Ocultação se houver bloqueio mútuo | `clean_all_uc.txt:1021`, `BW_Requisitos_Funcionais.md:110` |
| 10 | UC 013 - Usuários | Consulta de Clubes Públicos (RF 085) | Lista clubes públicos dos quais o usuário faz parte | `targetUserId` | Lista de clubes públicos | Retorna lista vazia se usuário não participa de clubes públicos | `clean_all_uc.txt:1037`, `BW_Requisitos_Funcionais.md:111` |
| 11 | UC 013 - Usuários | Consulta de Registros Públicos (RF 086) | Exibe diário de leituras públicas do leitor | `targetUserId` | Lista de `reading_logs` | Retorna lista vazia se não houver registros públicos | `clean_all_uc.txt:1052`, `BW_Requisitos_Funcionais.md:112` |
| 12 | UC 013 - Usuários | Consulta de Posts de Usuário (RF 087) | Lista postagens criadas pelo leitor nos fóruns | `targetUserId` | Lista de posts | Retorna lista vazia se autor não tiver publicações | `clean_all_uc.txt:1067`, `BW_Requisitos_Funcionais.md:113` |
| 13 | UC 013 - Usuários | Consulta de Comentários de Usuário (RF 088) | Relação de comentários públicos feitos pelo leitor | `targetUserId` | Lista de comentários | Retorna lista vazia se não houver comentários | `clean_all_uc.txt:1082`, `BW_Requisitos_Funcionais.md:114` |
| 14 | UC 013 - Usuários | Consulta de Estatísticas Públicas (RF 089) | Exibe totalizadores públicos de páginas e livros | `targetUserId` | Métricas públicas consolidadas | Retorna contadores zerados se sem leituras | `clean_all_uc.txt:1096`, `BW_Requisitos_Funcionais.md:115` |
| 15 | UC 013 - Usuários | Seguir Outro Usuário (RF 090) | Estabelece vínculo de seguidor e notifica leitor | `followerId`, `followingId` | `{ success: true }` | HTTP 400 se tentar seguir a si próprio ou se bloqueado | `clean_all_uc.txt:1110`, `BW_Requisitos_Funcionais.md:116` |
| 16 | UC 013 - Usuários | Deixar de Seguir Usuário (RF 091) | Remove vínculo de seguidor previamente existente | `followerId`, `followingId` | `{ success: true }` | Idempotente / sem erro se não estava seguindo | `clean_all_uc.txt:1125`, `BW_Requisitos_Funcionais.md:117` |
| 17 | UC 013 - Usuários | Bloquear Usuário (RF 092) | Bloqueia interações e desfaz laços mútuos | `blockerId`, `blockedId`, `reason?` | `{ success: true }` | HTTP 400 se tentar bloquear a si mesmo | `clean_all_uc.txt:1140`, `BW_Requisitos_Funcionais.md:118` |
| 18 | UC 013 - Usuários | Desbloquear Usuário (RF 093) | Remove bloqueio e restaura permissão de contato | `blockerId`, `blockedId` | `{ success: true }` | HTTP 404 se não constava na lista de bloqueio | `clean_all_uc.txt:1156`, `BW_Requisitos_Funcionais.md:119` |
| 19 | UC 013 - Usuários | Denunciar Usuário (RF 094) | Reporta perfil por assédio, nome impróprio ou spam | `reportedUserId`, `reporterId`, `reason`, `details?` | `{ success: boolean, reportId: string }` | HTTP 400 se motivo ausente (**RN-003**, **RN-005**) | `clean_all_uc.txt:1171`, `BW_Requisitos_Funcionais.md:120` |
| 20 | UC 014 - Estatísticas | Consulta de Estatísticas Próprias (RF 095) | Dashboard de páginas, tempo, livros e ritmo | `userId`, `period?` | Objeto `ReadingStatistics` | Retorna valores zerados se sem registros | `clean_all_uc.txt:1188`, `BW_Requisitos_Funcionais.md:123` |
| 21 | UC 014 - Estatísticas | Compartilhar Estatísticas (RF 096) | Gera resumo estilizável para redes e Web Share API | `userId`, `period?` | Objeto `ShareableStatsCardDto` | Fallback para cópia em clipboard se API nativa indisponível | `clean_all_uc.txt:1203`, `BW_Requisitos_Funcionais.md:124` |
| 22 | UC 014 - Estatísticas | Filtrar Estatísticas por Período (RF 097) | Recalcula métricas por semana, mês ou ano | `userId`, `period: 'ALL' \| 'YEAR' \| 'MONTH' \| 'WEEK'` | Estatísticas recalculadas | Períodos vazios retornam contadores zerados | `clean_all_uc.txt:1218`, `BW_Requisitos_Funcionais.md:125` |

---

## 5. Tabela de Casos de Borda (Edge Cases)

| # | Feature | Input | Comportamento Esperado / Observado |
|---|---|---|---|
| 1 | Comentários (RF 076) | Texto com apenas espaços em branco (`"   "`) | Validação de domínio bloqueia antes de persistir, retornando erro descritivo "Comentário não pode ser vazio". |
| 2 | Comentários (RF 076) | Texto contendo palavras ofensivas disfarçadas ou explícitas (**RN-004**) | Sanitizador de domínio detecta infração às regras de moderação e bloqueia com mensagem amigável sem vazar código técnico. |
| 3 | Curtidas em Comentários (RF 077) | Clique consecutivo pelo mesmo usuário | Toggle idempotente: 1º clique adiciona curtida (+1), 2º clique remove curtida (-1) sem corrupção numérica. |
| 4 | Denúncias de Comentários (RF 078) | Denúncia duplicada do mesmo comentário pelo mesmo leitor | Retorna sucesso idempotente ou alerta que denúncia já foi recebida para análise. |
| 5 | Lembretes de Leitura (RF 082) | String de horário fora do padrão ("24:00" ou "9:5") | Regex de validação `^([01]\d|2[0-3]):([0-5]\d)$` rejeita com status HTTP 400 e instrução de formato. |
| 6 | Desativação de Lembretes (RF 083) | Reativação após período inativo | Preferências atualizam campo `reading_reminders_enabled` para `true` preservando os horários anteriormente configurados. |
| 7 | Seguir Usuário (RF 090) | Usuário tenta seguir seu próprio identificador (`followerId == followingId`) | Restrição de entidade e constraint SQL `check_not_self_follow` barram a transação com erro explícito. |
| 8 | Bloqueio de Usuário (RF 092) | Bloqueio de usuário com quem mantinha laço mútuo de seguidor | Caso de uso invoca transação que remove ambos os registros em `tb_user_followers` e cria o bloqueio em `tb_user_blocks`. |
| 9 | Perfil Bloqueado (RF 084) | Leitor tenta consultar perfil de alguém que o bloqueou | API oculta dados sensíveis de leitura, estante e posts, respondendo com indicador de restrição de privacidade. |
| 10 | Estatísticas (RF 095) | Leitor cadastrado recentemente sem nenhum log de leitura nem timer | Dashboard renderiza normalmente com contadores `0` e incentivo visual acolhedor para registrar o primeiro livro. |
| 11 | Compartilhamento (RF 096) | Navegador sem suporte à `navigator.share` (desktop comum) | O frontend executa fallback gracioso para `navigator.clipboard.writeText()` e exibe toast de "Resumo copiado!". |
| 12 | Filtros Temporais (RF 097) | Filtrar por ano futuro ou sem qualquer atividade registrada | Query SQL com `WHERE reading_date BETWEEN ...` retorna 0 linhas e a entidade monta o objeto com métricas zeradas sem lançar exceção. |

---

## 6. Conexões para Extensão do Grafo de Rastreabilidade

O Grafo de Rastreabilidade (`docs/requirements-matrix/traceability_graph.md`) deve ser estendido incorporando os novos subgrafos:

```mermaid
graph TD
    subgraph MVP_Comentarios ["UC 011 - Interagir com Comentários"]
        US011["US-011: Comentários e Respostas"] --> PORT_COMMENT["Port: ICommentUseCases"]
        PORT_COMMENT --> DOM_COMMENT["Entity: Comment"]
        PORT_COMMENT --> DOM_COM_REP["Entity: CommentReport"]
        PORT_COMMENT --> REPO_COMMENT["Port: ICommentRepositoryPort"]
        REPO_COMMENT --> DB_COMMENT[("PostgreSQL: tb_comments, tb_comment_likes & tb_comment_reports")]
        DOM_COMMENT --> TEST_COMMENT["Test: UC011_012_013_014.spec.ts (TDD)"]
    end

    subgraph MVP_Notificacoes ["UC 012 - Gerenciar Notificações"]
        US012["US-012: Central de Notificações & Lembretes"] --> PORT_NOTIF["Port: INotificationUseCases"]
        PORT_NOTIF --> DOM_NOTIF["Entity: Notification"]
        PORT_NOTIF --> DOM_PREF["Entity: NotificationPreferences"]
        PORT_NOTIF --> REPO_NOTIF["Port: INotificationRepositoryPort"]
        REPO_NOTIF --> DB_NOTIF[("PostgreSQL: tb_notifications & tb_notification_preferences")]
        DOM_NOTIF --> TEST_NOTIF["Test: UC011_012_013_014.spec.ts (TDD)"]
    end

    subgraph MVP_Interacao_Usuarios ["UC 013 - Interagir com Usuários"]
        US013["US-013: Perfis Públicos, Seguidores & Bloqueios"] --> PORT_USER_INT["Port: IUserInteractionUseCases"]
        PORT_USER_INT --> DOM_FOLLOW["Entity: UserFollow"]
        PORT_USER_INT --> DOM_BLOCK["Entity: UserBlock"]
        PORT_USER_INT --> DOM_USER_REP["Entity: UserReport"]
        PORT_USER_INT --> REPO_USER_INT["Port: IUserInteractionRepositoryPort"]
        REPO_USER_INT --> DB_USER_INT[("PostgreSQL: tb_user_followers, tb_user_blocks & tb_user_reports")]
        DOM_FOLLOW --> TEST_USER_INT["Test: UC011_012_013_014.spec.ts (TDD)"]
    end

    subgraph MVP_Estatisticas ["UC 014 - Interagir com Estatísticas"]
        US014["US-014: Estatísticas & Compartilhamento"] --> PORT_STATS["Port: IStatisticsUseCases"]
        PORT_STATS --> DOM_STATS["Entity: ReadingStatistics"]
        PORT_STATS --> REPO_STATS["Port: IStatisticsRepositoryPort"]
        REPO_STATS --> DB_STATS_AGG[("PostgreSQL: tb_reading_logs, tb_timer_sessions & tb_user_bookshelf")]
        DOM_STATS --> TEST_STATS["Test: UC011_012_013_014.spec.ts (TDD)"]
    end
```

### Extensão da Matriz de Rastreabilidade (RTM):
| Caso de Uso | User Story | Regras de Negócio | Inbound Port (Caso de Uso) | Domínio Puro (POO) | Outbound Port (Repositório) | Tabelas PostgreSQL | Teste TDD/BDD |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **UC 011** | `US-011-interagir-comentarios.md` | RN-004, RN-005 | `ICommentUseCases` | `Comment`, `CommentReport` | `ICommentRepositoryPort` | `tb_comments`, `tb_comment_likes`, `tb_comment_reports` | `UC011_012_013_014.spec.ts` |
| **UC 012** | `US-012-gerenciar-notificacoes.md` | RN-013 | `INotificationUseCases` | `Notification`, `NotificationPreferences` | `INotificationRepositoryPort` | `tb_notifications`, `tb_notification_preferences` | `UC011_012_013_014.spec.ts` |
| **UC 013** | `US-013-interagir-usuarios.md` | RN-003, RN-005 | `IUserInteractionUseCases` | `UserFollow`, `UserBlock`, `UserReport` | `IUserInteractionRepositoryPort` | `tb_user_followers`, `tb_user_blocks`, `tb_user_reports` | `UC011_012_013_014.spec.ts` |
| **UC 014** | `US-014-interagir-estatisticas.md` | Métricas Analíticas | `IStatisticsUseCases` | `ReadingStatistics` | `IStatisticsRepositoryPort` | `tb_reading_logs`, `tb_timer_sessions`, `tb_user_bookshelf` | `UC011_012_013_014.spec.ts` |

---

## 7. Roteiro Recomendado para Implementação pela Squad

1. **Fase 1: TDD Red Phase (`qa-sdet`)**:
   - Criação da nova suíte de testes unitários e de integração `backend/src/domain/entities/UC011_012_013_014.spec.ts` e `backend/src/application/use-cases/UC011_012_013_014.spec.ts`.
   - Garantir que os 49 testes existentes permaneçam verdes e que os novos cenários BDD das 4 dimensões falhem adequadamente (fase vermelha).
2. **Fase 2: Domínio Puro & Portas (`senior-development`)**:
   - Criação das entidades sem decorators ORM em `backend/src/domain/entities/` (`Comment.ts`, `Notification.ts`, `NotificationPreferences.ts`, `UserFollow.ts`, `UserBlock.ts`, `ReadingStatistics.ts`).
   - Definição das interfaces de portas inbound e outbound em `backend/src/domain/ports/`.
3. **Fase 3: Casos de Uso & Repositórios (`mid-development` & `senior-development`)**:
   - Implementação dos Casos de Uso em `backend/src/application/use-cases/`.
   - Implementação dos repositórios in-memory e PostgreSQL em `backend/src/infrastructure/adapters/repositories/`.
   - Injeção das instâncias no container `backend/src/infrastructure/di/container.ts`.
4. **Fase 4: DDL PostgreSQL (`backend/src/infrastructure/database/init_database_complete.sql`)**:
   - Adição das 7 novas tabelas (`tb_comments`, `tb_comment_likes`, `tb_comment_reports`, `tb_notifications`, `tb_notification_preferences`, `tb_user_followers`, `tb_user_blocks`, `tb_user_reports`).
5. **Fase 5: Adaptadores Inbound HTTP REST (`backend/src/infrastructure/server.ts`)**:
   - Exposição das rotas REST para comentários, notificações, interações com usuários e estatísticas.
6. **Fase 6: Interface Frontend React & CSS (`frontend/`)**:
   - Atualização de `Feed.jsx` com comentários e modal de denúncia.
   - Atualização de `Topbar.jsx` com central de notificações e badge.
   - Criação das novas páginas e modais: `PerfilUsuarioPage.jsx`, `EstatisticasPage.jsx`, e `NotificacoesModal.jsx`.
   - Sincronização obrigatória de arquivos com `C:\Users\Milton\Desktop\frontend` e `C:\Users\Milton\Desktop\BookWorms-Frontend`.
7. **Fase 7: Scripts Windows & Documentação Viva**:
   - Atualização de `iniciar_bookworms.bat` e `inicializador.bat` (CRLF limpo, sem caracteres especiais quebradiços).
   - Criação das user stories `US-011` a `US-014` em `docs/backlog/user-stories/` e atualização de `traceability_graph.md`.
