# Relatório de Avaliação Técnica e Revisão Adversarial — UC 011 (Interagir com Comentários)

**Data:** 2026-11-09T22:53:00Z  
**Autor:** Reviewer 2 & Adversarial Critic (`reviewer_2_uc011`)  
**Destinatário:** Orchestrator (`d57d4527-de84-44f6-a093-952f701a2b09`)  
**Veredito:** `REQUEST_CHANGES` (Ajustes pontuais necessários no DDL PostgreSQL, sincronização de descurtidas no repositório relacional e documentação viva)

---

## 1. Observation (Observações Fatuais e Evidências Coletadas)

### 1.1 Verificação de Integridade (Integrity Check)
- **Hardcoded test results / expected outputs**: Nenhuma evidência encontrada. A suíte testa mutações dinâmicas, instanciação em tempo real e invariantes.
- **Implementações dummy ou de fachada**: Não detectadas. As classes `Comment`, `CommentReport`, `CommentUseCases`, `InMemoryCommentRepository` e os componentes React `Feed.jsx` e `ReportCommentModal.jsx` implementam lógica completa de negócios.
- **Atalhos ou bypass de requisitos**: O fluxo Clean Architecture / Hexagonal Ports & Adapters foi rigorosamente seguido.
- **Fabricação de resultados de testes**: Nenhuma evidência. A execução independente confirmou 100% dos testes passando.

### 1.2 Execução Independente de Testes e Builds
1. **Backend Tests (`npm --prefix backend test`):**
   - **Comando executado:** `npm --prefix backend test`
   - **Resultado:**
     ```
     PASS src/domain/entities/Book.spec.ts (8.02 s)
     PASS src/infrastructure/adapters/repositories/PostgresRepositories.spec.ts (8.051 s)
     PASS src/domain/entities/User.spec.ts (8.146 s)
     PASS src/application/use-cases/RegisterUserUseCase.spec.ts (8.227 s)
     PASS src/domain/entities/Club.spec.ts (8.514 s)
     PASS src/domain/entities/Comment.spec.ts (8.496 s)
     PASS src/domain/entities/UC007_008_009_010.spec.ts (8.604 s)
     PASS src/domain/entities/Goal.spec.ts (8.598 s)
     PASS src/application/use-cases/UC004_005_006.spec.ts (8.6 s)
     PASS src/application/use-cases/UC007_008_009_010.spec.ts (8.846 s)
     PASS src/application/use-cases/CommentUseCases.spec.ts (9.037 s)

     Test Suites: 11 passed, 11 total
     Tests:       71 passed, 71 total
     Snapshots:   0 total
     Time:        10.745 s
     ```
   - **Avaliação:** 0 regressões nas suítes pré-existentes (49 testes) e 22 novos testes passando com sucesso.

2. **Frontend Production Build (`npm --prefix frontend run build`):**
   - **Comando executado:** `npm --prefix frontend run build`
   - **Resultado:**
     ```
     vite v5.4.21 building for production...
     transforming...
     ✓ 57 modules transformed.
     rendering chunks...
     computing gzip size...
     dist/index.html                   0.62 kB │ gzip:  0.40 kB
     dist/assets/index-DKyuuvEX.css   20.28 kB │ gzip:  4.51 kB
     dist/assets/index-CrjdyOaP.js   299.36 kB │ gzip: 82.84 kB
     ✓ built in 9.92s
     ```
   - **Avaliação:** Build gerado com sucesso sem erros ou advertências impeditivas.

3. **Sincronização de Pastas de Exportação do Frontend (Regra 5):**
   - **Comando executado:** `Test-Path` nos 6 arquivos críticos em `C:\Users\Milton\Desktop\frontend` e `C:\Users\Milton\Desktop\BookWorms-Frontend`.
   - **Resultado:** Todos retornaram `True`.

---

### 1.3 Análise Adversarial & Defeitos Identificados

#### [Major] Defeito 1: Incompatibilidade de Check Constraint no Schema DDL vs Entidade de Domínio (`tb_comment_reports.status`)
- **Localização:**
  - `backend/src/infrastructure/database/init_database_complete.sql`, linha 379:
    ```sql
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'RESOLVED', 'DISMISSED'))
    ```
  - `backend/src/domain/entities/CommentReport.ts`, linhas 24 e 77:
    ```typescript
    status?: 'PENDENTE' | 'APROVADA' | 'REJEITADA';
    ...
    this.status = props.status ?? 'PENDENTE';
    ```
  - `backend/src/infrastructure/adapters/repositories/PostgresCommentRepository.ts`, linhas 130-143:
    ```typescript
    await this.pool.query(query, [
      report.getId(),
      report.getCommentId(),
      report.getReportedByUserId(),
      report.getReason(),
      report.getExplanation(),
      report.getStatus(), // Retorna 'PENDENTE'
      report.getCreatedAt(),
    ]);
    ```
- **Impacto Factual:** Em ambiente de produção conectado ao PostgreSQL real, qualquer invocação de `saveReport(report)` falhará imediatamente com:
  `ERROR: new row for relation "tb_comment_reports" violates check constraint "tb_comment_reports_status_check"`.
  O teste unitário `PostgresRepositories.spec.ts` não detectou o erro porque utilizou `mockPool` validando apenas substring de texto da query ao invés de executar contra o catálogo relacional real.
- **Ação Necessária:** Ajustar `backend/src/infrastructure/database/init_database_complete.sql` para suportar os valores utilizados pelo domínio:
  `CHECK (status IN ('PENDENTE', 'APROVADA', 'REJEITADA', 'PENDING', 'RESOLVED', 'DISMISSED'))` com default `'PENDENTE'`.

---

#### [Major] Defeito 2: Falta de Exclusão de Descurtidas no PostgreSQL (`PostgresCommentRepository.save`)
- **Localização:** `backend/src/infrastructure/adapters/repositories/PostgresCommentRepository.ts`, linhas 55-66:
  ```typescript
  const userLikes = Array.from(comment.getUserLikes());
  if (userLikes.length > 0) {
    for (const userId of userLikes) {
      await this.pool.query(
        `INSERT INTO tb_comment_likes (id, comment_id, user_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (comment_id, user_id) DO NOTHING`,
        [`${comment.getId()}_${userId}`, comment.getId(), userId]
      );
    }
  }
  ```
- **Impacto Factual:** Quando um leitor descurte um comentário (`toggleLike` remove o `userId` do `Set`), o método `save()` apenas insere novas curtidas com `ON CONFLICT DO NOTHING`. Os registros antigos do usuário que descurtiu **permanecem na tabela `tb_comment_likes`**. Quando `findById` ou `findByPostId` são chamados subsequentemente executando:
  ```sql
  LEFT JOIN tb_comment_likes cl ON c.id = cl.comment_id
  ...
  COALESCE(array_agg(cl.user_id) FILTER (WHERE cl.user_id IS NOT NULL), '{}') AS user_likes
  ```
  O `user_id` descurtido continua sendo retornado, restaurando indevidamente a curtida anterior (ressurreição de likes fantasma).
- **Ação Necessária:** Sincronizar as curtidas na tabela associativa, removendo os registros cujo `user_id` não esteja mais contido em `comment.getUserLikes()`, ou alternativamente:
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

---

#### [Minor] Defeito 3: Omissão de Documentação Viva e Backlog de User Stories
- **Localização:** `docs/backlog/user-stories/` e `docs/requirements-matrix/traceability_graph.md`.
- **Impacto Factual:** A pasta `docs/backlog/user-stories/` contém até `US-010-interagir-posts.md`. Não foi criado o arquivo `US-011-interagir-comentarios.md` contendo os critérios BDD (Caminho Feliz, Alternativo, Exceção e Caos). Além disso, a tabela RTM em `docs/requirements-matrix/traceability_graph.md` não foi atualizada para mapear `UC 011 <-> ICommentUseCases <-> Comment <-> tb_comments <-> Comment.spec.ts`. Isso infringe a Regra 1.4 do `agent_orchestration.md` e o requisito R4 do `ORIGINAL_REQUEST.md`.
- **Ação Necessária:** Criar `docs/backlog/user-stories/US-011-interagir-comentarios.md` com YAML Frontmatter e cenários BDD, e adicionar o nó do UC 011 na Matriz e no Grafo de Rastreabilidade.

---

#### [Minor] Defeito 4: Banner do Inicializador de Lote Windows
- **Localização:** `iniciar_bookworms.bat`, linha 16:
  - O script ainda exibe `MODULOS E CASOS DE USO INTEGRADOS (UC 001 AO UC 010):`.
- **Ação Necessária:** Atualizar para `(UC 001 AO UC 011)` e adicionar a linha `- UC 011: Comentários em Discussões, Respostas Aninhadas, Curtidas e Moderação`.

---

## 2. Logic Chain (Cadeia de Raciocínio Lógico)

1. **Premissa de Arquitetura e Qualidade:** O código entregue possui excelente padrão de Engenharia de Software: entidades encapsuladas sem anotações externas, portas abstratas desacopladas, anti-IDOR server-side e sanitização transparente de erros na UI (RN-004 traduzido amigavelmente sem expor códigos técnicos).
2. **Premissa de Confiabilidade Relacional:** O requisito R4 do `ORIGINAL_REQUEST.md` exige que o PostgreSQL DDL e suas relações funcionem perfeitamente em produção. A divergência entre o check constraint de status no SQL (`'PENDING'`) e o enum no domínio (`'PENDENTE'`) provocará falha em tempo de execução ao registrar denúncias em banco real.
3. **Premissa de Integridade de Dados em Curtidas:** A omissão de limpeza de descurtidas na tabela `tb_comment_likes` corrompe a consulta agregada de curtidas após um toggle negativo.
4. **Premissa de Governança e Rastreabilidade:** As regras de orquestração do projeto exigem documentação viva em `docs/backlog/user-stories` para manter o Definition of Done (DoD) certificado.
5. **Conclusão Lógica:** O trabalho possui altíssima maturidade funcional, mas requer a correção desses 3 pontos antes da aprovação final para garantir conformidade irrestrita com produção.

---

## 3. Caveats (Ressalvas)

- A execução local em memória (`InMemoryCommentRepository`) opera perfeitamente e não é afetada pelos bugs do driver PostgreSQL, permitindo que a aplicação rode com zero atritos no modo standalone Node.js (`server.js`).
- Concorrência de curtidas em cenários distribuídos: o padrão atual lê a entidade, atualiza `likesCount` e salva. Para cenários com dezenas de requisições por segundo na mesma postagem, recomenda-se transacionar via `UPDATE tb_comments SET likes_count = (SELECT COUNT(*) FROM tb_comment_likes WHERE comment_id = $1)` para evitar atualizações perdidas (*lost updates*).

---

## 4. Conclusion (Conclusão e Veredito)

**Veredito:** `REQUEST_CHANGES`

A squad deve aplicar as seguintes correções pontuais:
1. **DDL SQL (`init_database_complete.sql`):** Alinhar a restrição `CHECK` de `tb_comment_reports.status` com os valores da entidade (`'PENDENTE', 'APROVADA', 'REJEITADA'`).
2. **Postgres Adapter (`PostgresCommentRepository.ts`):** Adicionar a remoção de curtidas desfeitas em `tb_comment_likes`.
3. **Documentação Viva:** Criar `docs/backlog/user-stories/US-011-interagir-comentarios.md` com BDD e sincronizar `docs/requirements-matrix/traceability_graph.md`.
4. **Launcher Windows:** Atualizar o cabeçalho descritivo em `iniciar_bookworms.bat` para refletir UC 011.

---

## 5. Verification Method (Método de Verificação Independente)

Após o worker aplicar as correções, a validação deve ser realizada com os seguintes passos:

1. **Executar a suíte completa de testes:**
   ```powershell
   npm --prefix backend test
   ```
   *Critério de Sucesso:* 11 suítes passando, 71+ testes passando com 0 erros.

2. **Compilação do Frontend:**
   ```powershell
   npm --prefix frontend run build
   ```
   *Critério de Sucesso:* Código de saída 0 e geração dos artefatos em `frontend/dist/`.

3. **Verificação de Consistência DDL:**
   Inspecionar `init_database_complete.sql` e verificar se `tb_comment_reports` aceita `status = 'PENDENTE'`.

4. **Verificação da Documentação:**
   ```powershell
   Test-Path 'c:\Users\Milton\Desktop\BookWorms_local_Anti\docs\backlog\user-stories\US-011-interagir-comentarios.md'
   ```
   *Critério de Sucesso:* Retorna `True`.
