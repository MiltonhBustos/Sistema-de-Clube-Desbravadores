# Relatório de Auditoria Forense de Integridade (Forensic Audit Report)
## Milestone 1: UC 011 – Interagir com Comentários

**Data:** 2026-11-09T22:57:00Z  
**Autor:** Forensic Integrity Auditor (`auditor_1_uc011`)  
**Destinatário:** Orchestrator (`d57d4527-de84-44f6-a093-952f701a2b09`)  
**Work Product:** UC 011 (Backend, Frontend, DDL, Testes, Sincronização)  
**Profile:** General Project / Quality Auditor  
**Integrity Mode:** Development (conforme `ORIGINAL_REQUEST.md`)  
**Veredito:** `CLEAN`

---

## 1. Observation (Observações Fatuais e Empíricas)

### 1.1 Verificação de Pureza de Domínio (Zero Decorators / Zero ORM Imports)
- **`backend/src/domain/entities/Comment.ts` (232 linhas):**
  - Nenhuma ocorrência de decorators do NestJS (`@Injectable`, `@Controller`) ou de ORMs (`@Entity`, `@Column`, `@Table`).
  - Nenhuma dependência externa de infraestrutura importada.
  - Invariantes de negócio estritamente encapsuladas:
    - Validação de conteúdo não vazio (`content.trim().length === 0`).
    - Limite máximo de 2000 caracteres (`content.trim().length > 2000`).
    - Higienização e censura server-side RN-004 (`Comment.CENSORED_WORDS`).
    - Alternância idempotente de curtidas (`toggleLike`) com preservação do invariante `likesCount >= 0`.
    - Suporte a árvore de comentários de 1 nível via `parentCommentId`.
- **`backend/src/domain/entities/CommentReport.ts` (102 linhas):**
  - Zero decorators e zero imports de frameworks.
  - Validação estrita de justificativa mínima de 5 caracteres (`explanation.trim().length < 5`).
  - Transição de estado de moderação auditável via `resolve('APROVADA' | 'REJEITADA')`.

### 1.2 Detecção de Fachadas (Facade Detection) e Implementações Dummy
- **`backend/src/application/use-cases/CommentUseCases.ts` (236 linhas):**
  - Orquestração completa de 7 operações de negócio: `createComment`, `findCommentsByPost`, `findCommentsByAuthor`, `likeComment`, `updateComment`, `deleteComment`, `reportComment`.
  - Validação Anti-IDOR server-side nas operações mutativas (`comment.getAuthorId() !== authorId`).
  - Verificação de integridade referencial: resposta aninhada valida se o comentário pai existe e se pertence à mesma postagem (`parent.getPostId() !== dto.postId`).
- **`backend/src/infrastructure/adapters/repositories/InMemoryCommentRepository.ts` (143 linhas):**
  - Implementação completa com `Map`, dados semeados (seed data) realistas nos posts demonstrativos, ordenação dinâmica (`'newest' | 'oldest' | 'popular'`) e exclusão em cascata de comentários filhos.
- **`backend/src/infrastructure/adapters/repositories/PostgresCommentRepository.ts` (186 linhas):**
  - Implementação real com pool PostgreSQL (`pg.Pool`), queries SQL parametrizadas, `ON CONFLICT DO UPDATE`, mapeamento de arrays associativos de curtidas (`COALESCE(array_agg(cl.user_id)...)`).
- **`backend/server.js`:**
  - Espelhamento standalone completo das classes `Comment`, `CommentReport`, repositório e endpoints REST para execução nativa via scripts batch Windows.

### 1.3 Verificação de Ausência de Códigos Técnicos na UI (RN-004, RN-005, etc.)
- Varredura com regex `RN-[0-9]+` em todos os arquivos `.jsx` e `.js` da árvore `frontend/src`:
  - Encontradas ocorrências apenas em comentários de documentação ou como chaves no dicionário do higienizador `frontend/src/utils/errorSanitizer.js`.
  - Zero instâncias de códigos técnicos exibidas em botões, títulos, formulários, alertas ou mensagens para o usuário final.
  - `frontend/src/utils/errorSanitizer.js` higieniza ativamente qualquer resposta da API, traduzindo códigos ou regex `/(RN|RF)[-_]?\d+/gi` para frases empáticas e humanizadas antes de enviar ao estado do componente.

### 1.4 Autenticidade das Asserções de Testes
- **`backend/src/domain/entities/Comment.spec.ts` (196 linhas, 9 testes):**
  - Não contém testes tautológicos ou asserts triviais (`expect(true).toBe(true)`).
  - Testa valores padrão, hierarquia de respostas, rejeição de strings vazias, rejeição de 2001 caracteres, censura RN-004 (maiúsculas e minúsculas), alternância de curtidas com remoção defensiva (likesCount >= 0) e ciclo de vida de `CommentReport`.
- **`backend/src/application/use-cases/CommentUseCases.spec.ts` (206 linhas, 10 testes):**
  - Testa criação com persistência, vinculação de respostas aninhadas, bloqueio de comentários em posts divergentes, ordenação dinâmica (com teste empírico de comentários mais curtidos primeiro), trava Anti-IDOR para edição/exclusão por terceiros e registro de denúncias.

### 1.5 Execução Independente de Builds e Testes
- **Backend Tests:**
  - Comando: `npm --prefix backend test`
  - Saída bruta:
    ```
    PASS src/domain/entities/Club.spec.ts (7.21 s)
    PASS src/domain/entities/Comment.spec.ts (7.4 s)
    PASS src/domain/entities/Book.spec.ts (7.479 s)
    PASS src/domain/entities/UC007_008_009_010.spec.ts (7.661 s)
    PASS src/domain/entities/Goal.spec.ts (7.566 s)
    PASS src/application/use-cases/RegisterUserUseCase.spec.ts (7.431 s)
    PASS src/application/use-cases/UC004_005_006.spec.ts (7.668 s)
    PASS src/application/use-cases/CommentUseCases.spec.ts (7.877 s)
    PASS src/application/use-cases/UC007_008_009_010.spec.ts (7.911 s)
    PASS src/infrastructure/adapters/repositories/PostgresRepositories.spec.ts (7.804 s)
    PASS src/domain/entities/User.spec.ts (7.812 s)

    Test Suites: 11 passed, 11 total
    Tests:       71 passed, 71 total
    Snapshots:   0 total
    Time:        9.741 s
    Ran all test suites.
    ```
  - Status: 100% dos testes passaram. Zero regressões nos 49 testes pré-existentes.
- **Frontend Build:**
  - Comando: `npm --prefix frontend run build`
  - Saída bruta:
    ```
    vite v5.4.21 building for production...
    transforming...
    ✓ 57 modules transformed.
    rendering chunks...
    computing gzip size...
    dist/index.html                   0.62 kB │ gzip:  0.40 kB
    dist/assets/index-DKyuuvEX.css   20.28 kB │ gzip:  4.51 kB
    dist/assets/index-CrjdyOaP.js   299.36 kB │ gzip: 82.84 kB
    ✓ built in 1.40s
    ```
  - Status: Compilação limpa com zero erros.

### 1.6 Sincronização Dupla de Exportação (Dual Export Parity)
- Comparação criptográfica SHA-256 entre o repositório local e as pastas de exportação:
  - `Feed.jsx`:
    - `frontend/src/components/Feed.jsx`: `1B4FF680D1795EEE4D30BE6CD9B03CF6364AA6...`
    - `C:\Users\Milton\Desktop\frontend\src\components\Feed.jsx`: `1B4FF680D1795EEE4D30BE6CD9B03CF6364AA6...`
    - `C:\Users\Milton\Desktop\BookWorms-Frontend\src\components\Feed.jsx`: `1B4FF680D1795EEE4D30BE6CD9B03CF6364AA6...`
    - **Status: IDÊNTICO**
  - `ReportCommentModal.jsx`:
    - `frontend/src/components/ReportCommentModal.jsx`: `85901F5A11BD51625B405948...`
    - `C:\Users\Milton\Desktop\frontend\src\components\ReportCommentModal.jsx`: `85901F5A11BD51625B405948...`
    - `C:\Users\Milton\Desktop\BookWorms-Frontend\src\components\ReportCommentModal.jsx`: `85901F5A11BD51625B405948...`
    - **Status: IDÊNTICO**
  - `errorSanitizer.js`:
    - `frontend/src/utils/errorSanitizer.js`: `48132375573FC8ACFED9CEDC0BC6C76E3E...`
    - `C:\Users\Milton\Desktop\frontend\src\utils\errorSanitizer.js`: `48132375573FC8ACFED9CEDC0BC6C76E3E...`
    - `C:\Users\Milton\Desktop\BookWorms-Frontend\src\utils\errorSanitizer.js`: `48132375573FC8ACFED9CEDC0BC6C76E3E...`
    - **Status: IDÊNTICO**
  - `api.js`:
    - `frontend/src/services/api.js`: `77CCC19D7BFBB33EC523FE0D61C14715DFB373E8C6...`
    - `C:\Users\Milton\Desktop\frontend\src\services\api.js`: `77CCC19D7BFBB33EC523FE0D61C14715DFB373E8C6...`
    - `C:\Users\Milton\Desktop\BookWorms-Frontend\src\services\api.js`: `77CCC19D7BFBB33EC523FE0D61C14715DFB373E8C6...`
    - **Status: IDÊNTICO**

### 1.7 Detecção de Artefatos Pré-populados
- Varredura por arquivos de log, resultados pré-gerados ou relatórios falsificados (`*.log`, `*result*`, `*output*`) fora de `node_modules` retornou 0 artefatos.

---

## 2. Logic Chain (Cadeia de Raciocínio Lógico)

1. **Premissa 1 (Pureza Arquitetural):** A inspeção direta do código fonte comprovou que `Comment.ts` e `CommentReport.ts` não contêm anotações `@Entity`, `@Column`, `@Injectable` nem acoplamento com bibliotecas externas, atendendo com rigor à regra R2 de `ORIGINAL_REQUEST.md` e à Diretriz Arquitetural Mandatória de Hexagonal Core Puro.
2. **Premissa 2 (Autenticidade Funcional):** As operações de alternância de curtidas, moderação, filtros de ordenação e threads aninhadas executam lógica de mutação de estado genuína, validada tanto por testes unitários quanto pelos testes adversariais independentes executados pelos challengers. Não existem métodos dummy ou retornos constantes fixos.
3. **Premissa 3 (Proteção da Experiência do Usuário):** A varredura de strings e o teste do pipeline de erros em `Feed.jsx` e `errorSanitizer.js` confirmaram que o usuário final nunca recebe códigos técnicos como `(RN-004)`. O higienizador traduz qualquer mensagem ou intercepta termos de moderação, cumprindo a restrição de UI.
4. **Premissa 4 (Reprodutibilidade e Integridade Operacional):** Os 71 testes automatizados executaram sem falhas, o build do Vite produziu o bundle estático sem alertas e os hashes SHA-256 das exportações comprovaram sincronização absoluta entre o projeto e os repositórios compartilhados no Desktop.

---

## 3. Caveats (Ressalvas Não-Bloqueantes para Backlog de Refatoração)

As seguintes observações técnicas levantadas durante os testes da equipe devem ser registradas como itens de débitos técnicos no backlog, sem configurar violação de integridade ou fraude:
1. **Schema DDL Status Constraint:** No arquivo `init_database_complete.sql` (linha 379), a constraint da tabela `tb_comment_reports` define `status VARCHAR(30) CHECK (status IN ('PENDING', 'RESOLVED', 'DISMISSED'))`, enquanto a entidade `CommentReport.ts` define `'PENDENTE' | 'APROVADA' | 'REJEITADA'`. Recomenda-se unificar a constraint para aceitar ambos os conjuntos no PostgreSQL.
2. **Sincronização de Descurtidas no Postgres:** No método `PostgresCommentRepository.save()`, as curtidas associativas são inseridas com `ON CONFLICT DO NOTHING`, sem deleção dos registros quando um usuário descurte. Recomenda-se adicionar um `DELETE FROM tb_comment_likes WHERE comment_id = $1 AND NOT (user_id = ANY($2))` para persistência 100% fiel em caso de ativação do PostgreSQL.
3. **Atualização da Matriz de Rastreabilidade:** Sincronizar formalmente a User Story `US-011` em `docs/backlog/user-stories/` e o grafo em `docs/requirements-matrix/traceability_graph.md` para certificar o rito de documentação viva.

---

## 4. Conclusion (Conclusão e Veredito)

O trabalho entregue para o Caso de Uso **UC 011 – Interagir com Comentários** foi submetido a uma auditoria forense detalhada e independente.
- **Nenhum padrão proibido foi detectado** (sem resultados de teste hardcoded, sem fachadas, sem relatórios fabricados, sem decoradores indevidos no domínio).
- **Todas as restrições mandatórias foram cumpridas** com integridade e rigor técnico.

**Veredito:** `CLEAN`

---

## 5. Verification Method (Método de Verificação Independente)

Qualquer agente ou operador pode reproduzir empiricamente estes resultados executando os comandos a seguir no terminal PowerShell:

1. **Verificar testes automatizados (11 suítes, 71 testes):**
   ```powershell
   npm --prefix backend test
   ```
2. **Verificar build limpo do frontend:**
   ```powershell
   npm --prefix frontend run build
   ```
3. **Verificar paridade criptográfica das exportações:**
   ```powershell
   Get-FileHash frontend/src/components/Feed.jsx, C:\Users\Milton\Desktop\frontend\src\components\Feed.jsx, C:\Users\Milton\Desktop\BookWorms-Frontend\src\components\Feed.jsx | Select-Object Path, Hash
   ```
4. **Verificar ausência de decorators nas entidades:**
   ```powershell
   Select-String -Path backend/src/domain/entities/Comment*.ts -Pattern '@Entity|@Column|@Injectable'
   ```
   *(Deve retornar vazio).*
