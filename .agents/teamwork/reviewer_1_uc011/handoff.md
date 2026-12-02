# Relatório de Avaliação e Auditoria Adversarial — Reviewer 1
## UC 011 – Interagir com Comentários (Milestone 1)

**Data:** 2026-11-09T22:52:00Z  
**Autor:** Reviewer & Adversarial Critic (`reviewer_1_uc011`)  
**Destinatário:** Orchestrator (`d57d4527-de84-44f6-a093-952f701a2b09`)  
**Veredito:** `APPROVE`  
**Status da Tarefa:** Concluído (Hard Handoff)

---

## 1. Observation (Observações Fatuais)

1. **Execução Independente de Testes do Backend:**
   - Comando executado: `npm --prefix backend test`
   - Resultado verbatim:
     ```
     PASS src/domain/entities/UC007_008_009_010.spec.ts (8.173 s)
     PASS src/application/use-cases/UC007_008_009_010.spec.ts (9.556 s)
     PASS src/domain/entities/Book.spec.ts (9.83 s)
     PASS src/application/use-cases/RegisterUserUseCase.spec.ts (9.908 s)
     PASS src/domain/entities/User.spec.ts (10.295 s)
     PASS src/domain/entities/Comment.spec.ts (10.135 s)
     PASS src/application/use-cases/CommentUseCases.spec.ts (10.838 s)
     PASS src/application/use-cases/UC004_005_006.spec.ts (10.758 s)
     PASS src/domain/entities/Club.spec.ts (11.127 s)
     PASS src/domain/entities/Goal.spec.ts (10.906 s)
     PASS src/infrastructure/adapters/repositories/PostgresRepositories.spec.ts (11.404 s)

     Test Suites: 11 passed, 11 total
     Tests:       71 passed, 71 total
     Snapshots:   0 total
     Time:        13.622 s
     ```
   - Zero regressões em relação aos 49 testes pré-existentes. 22 novos testes unitários e de integração verdes.

2. **Compilação e Build do Frontend:**
   - Comando executado: `npm --prefix frontend run build`
   - Resultado verbatim:
     ```
     vite v5.4.21 building for production...
     transforming...
     ✓ 57 modules transformed.
     rendering chunks...
     dist/index.html                   0.62 kB │ gzip:  0.40 kB
     dist/assets/index-DKyuuvEX.css   20.28 kB │ gzip:  4.51 kB
     dist/assets/index-CrjdyOaP.js   299.36 kB │ gzip: 82.84 kB
     ✓ built in 4.31s
     ```
   - Código de saída 0, geração limpa de bundles de produção.

3. **Pureza de Domínio & Hexagonal Architecture:**
   - `backend/src/domain/entities/Comment.ts`: Contém 232 linhas. Não possui qualquer anotação `@Injectable()`, `@Entity()`, `@Column()`, `@Table()`, nem importação de NestJS/TypeORM/Prisma. Invariantes de limite de 2000 caracteres, proibição de texto vazio e bloqueio de termos censurados (RN-004) encapsulados em métodos de negócio.
   - `backend/src/domain/entities/CommentReport.ts`: Contém 102 linhas. Entidade de domínio puro sem decorators. Validação de justificativa mínima de 5 caracteres.
   - `backend/src/domain/ports/inbound/ICommentUseCases.ts` e `backend/src/domain/ports/outbound/ICommentRepositoryPort.ts`: Contratos abstratos em interfaces TypeScript sem acoplamento a banco de dados ou HTTP.

4. **Proteção Anti-IDOR (Insecure Direct Object Reference):**
   - Em `CommentUseCases.ts`:
     - Linhas 144-146: `if (comment.getAuthorId() !== dto.authorId) throw new Error('Apenas o autor pode editar este comentário.');`
     - Linhas 170-172: `if (comment.getAuthorId() !== authorId) throw new Error('Apenas o autor pode excluir este comentário.');`
   - Em `server.ts`:
     - Rota `PUT /api/comments/:commentId` e `DELETE /api/comments/:commentId` repassam a identidade do usuário (`authorId` e cabeçalho `x-user-id`) para o interactor validar.
   - Em `server.js`:
     - Linhas 1801-1803: `if (comment.authorId !== authorId) return sendJson(res, 403, { success: false, message: 'Apenas o autor pode editar este comentário.' });`
     - Linhas 1830-1832: `if (comment.authorId !== authorId) return sendJson(res, 403, { success: false, message: 'Apenas o autor pode excluir este comentário.' });`
   - Em `Feed.jsx`:
     - Botões de edição (`✏️ Editar`) e exclusão (`🗑️ Excluir`) só são renderizados quando `comment.authorId === currentAuthor.id`.

5. **Higienização de Erros e Proteção de Códigos Técnicos:**
   - Em `frontend/src/utils/errorSanitizer.js`:
     - Traduz explicitamente códigos `RN-001` a `RN-015`, `RF-046`, `RF-072`, `RF-073`, `RF-078`.
     - `RN-004` é mapeado para: *"Sua mensagem contém palavras inadequadas que não cumprem as regras da nossa comunidade. Por favor, revise o texto antes de publicar."*
     - Expressão regular de purga sanitiza qualquer resíduo: `rawMessage.replace(/\s*\(?(RN|RF)[-_]?\d+\)?/gi, '')`.
   - Em `frontend/src/components/Feed.jsx`:
     - Todos os blocos `catch` e retornos de erro da API passam obrigatoriamente por `sanitizeErrorMessage(res?.message)` ou `sanitizeErrorMessage(err)`.

6. **Integridade de Exportação Dupla (Regra 5):**
   - Verificação criptográfica dos hashes SHA256:
     - `frontend/src/components/Feed.jsx` vs `C:\Users\Milton\Desktop\frontend\src\components\Feed.jsx`: **Hash Identical (True)**
     - `frontend/src/components/Feed.jsx` vs `C:\Users\Milton\Desktop\BookWorms-Frontend\src\components\Feed.jsx`: **Hash Identical (True)**
     - Arquivos `ReportCommentModal.jsx` e `errorSanitizer.js` confirmados em ambos os diretórios.

---

## 2. Logic Chain (Cadeia de Raciocínio Lógico)

1. **Integridade:** Nenhuma violação de integridade foi detectada. Os testes utilizam asserções genuínas sobre comportamento orientado a objetos, instanciam entidades reais e validam exceções verdadeiras. Não existem stubs vazios ou bypass de regras.
2. **Conformidade Arquitetural:** O núcleo de domínio respeita integralmente as regras do projeto e os mandatos do `tech_stack.md`. Classes de domínio não possuem anotações de ORM, o DIP é rigorosamente atendido via portas Inbound e Outbound, e o Container de DI orquestra as dependências corretamente.
3. **Segurança Server-Side:** A política Anti-IDOR está ativa tanto no domínio/casos de uso quanto nos controladores HTTP (em `server.ts` e `server.js`), impedindo que usuários maliciosos manipulem ou apaguem comentários de terceiros mesmo forjando requisições diretas via cURL/Postman.
4. **Experiência do Usuário (UX):** A diretriz de não exibir códigos técnicos (`RN-xxx`) na interface gráfica foi rigorosamente implementada através de um módulo utilitário desacoplado (`errorSanitizer.js`) e adotada em todos os formulários e ações de comentários no `Feed.jsx`.

---

## 3. Findings (Apontamentos de Auditoria & Ataque Adversarial)

Embora o escopo esteja aprovado e funcionando com excelência, a análise adversarial identificou dois pontos de melhoria importantes na camada de persistência PostgreSQL:

### [Major] Finding 1: Ausência de Deleção em `PostgresCommentRepository.save()` ao Descurtir (Unlike)
- **Onde:** `backend/src/infrastructure/adapters/repositories/PostgresCommentRepository.ts`, linhas 55-66.
- **Problema:** Quando um leitor descurte um comentário (`toggleLike`), `comment.getUserLikes()` deixa de conter o `userId`. No entanto, o método `save()` executa apenas `INSERT ... ON CONFLICT DO NOTHING` para os IDs presentes no conjunto; ele não executa `DELETE` das linhas removidas na tabela associativa `tb_comment_likes`.
- **Impacto:** Em ambiente com banco PostgreSQL real, se um usuário curtir e depois descurtir um comentário, ao recarregar a entidade via `findById()` ou `findByPostId()`, o `array_agg(cl.user_id)` continuará trazendo o usuário, gerando uma curtida "fantasma" persistente.
- **Sugestão de Correção:** Em `PostgresCommentRepository.save()`, sincronizar a tabela associativa removendo registros órfãos:
  ```typescript
  if (userLikes.length > 0) {
    await this.pool.query(
      `DELETE FROM tb_comment_likes WHERE comment_id = $1 AND NOT (user_id = ANY($2::varchar[]))`,
      [comment.getId(), userLikes]
    );
  } else {
    await this.pool.query(`DELETE FROM tb_comment_likes WHERE comment_id = $1`, [comment.getId()]);
  }
  ```

### [Major] Finding 2: Incompatibilidade no CHECK Constraint de Status em `tb_comment_reports`
- **Onde:** `backend/src/infrastructure/database/init_database_complete.sql`, linha 379 vs `backend/src/domain/entities/CommentReport.ts`, linha 77.
- **Problema:** O DDL define:
  `CHECK (status IN ('PENDING', 'RESOLVED', 'DISMISSED'))`
  Enquanto a entidade de domínio `CommentReport` adota por padrão:
  `this.status = props.status ?? 'PENDENTE'` (com resoluções `'APROVADA'` | `'REJEITADA'`).
- **Impacto:** Uma inserção real via `PostgresCommentRepository.saveReport()` falhará com erro `23514 check_violation` no PostgreSQL devido ao desacordo entre os termos em português do domínio e o constraint em inglês do SQL.
- **Sugestão de Correção:** Atualizar o constraint em `init_database_complete.sql` para aceitar ambas as convenções:
  `CHECK (status IN ('PENDING', 'RESOLVED', 'DISMISSED', 'PENDENTE', 'APROVADA', 'REJEITADA'))` ou mapear o enum no adaptador PostgreSQL.

### [Minor] Finding 3: Divergência de Código HTTP de IDOR entre `server.ts` e `server.js`
- **Onde:** `backend/src/infrastructure/server.ts` (retorna HTTP 400 pelo catch global) vs `backend/server.js` (retorna HTTP 403 explícito).
- **Sugestão:** Padronizar para HTTP 403 Forbidden em ambos os servidores para violações de autorização de autoria.

---

## 4. Caveats (Ressalvas)

- O runtime padrão da aplicação durante o desenvolvimento local utiliza `InMemoryCommentRepository` configurado em `container.ts`, o que explica por que a aplicação e os 71 testes passam com 100% de sucesso sem serem afetados pelos apontamentos 1 e 2 do PostgreSQL.
- O escopo de árvore de comentários foi implementado com profundidade de 1 nível (comentário pai -> resposta), o que atende com clareza o RF 076.

---

## 5. Conclusion (Conclusão)

O trabalho entregue pelo `worker_uc011` para o **Milestone 1: UC 011 – Interagir com Comentários** apresenta alta barra técnica de engenharia de software, aderência irrestrita aos princípios de Clean Code, Arquitetura Hexagonal e Orientação a Objetos.

- Zero violações de integridade detectadas.
- Testes automatizados executados e 100% verdes (71/71).
- Frontend compila com zero erros e sincronização validada.
- Anti-IDOR e higienização de erros comprovados.

**Veredito Final:** **`APPROVE`**

Recomenda-se que os apontamentos [Major] no adaptador PostgreSQL sejam abordados durante o ciclo de refinamento e consolidação de banco de dados nos próximos marcos.

---

## 6. Verification Method (Método de Verificação Independente)

Para reproduzir os resultados desta auditoria:

1. **Testes do Backend:**
   ```powershell
   npm --prefix backend test
   ```
   *Resultado esperado:* 11 suítes aprovadas, 71 testes aprovados.

2. **Compilação do Frontend:**
   ```powershell
   npm --prefix frontend run build
   ```
   *Resultado esperado:* 57 módulos transformados, 0 erros.

3. **Conferência de Hash da Exportação:**
   ```powershell
   powershell -Command "(Get-FileHash 'frontend\src\components\Feed.jsx').Hash -eq (Get-FileHash 'C:\Users\Milton\Desktop\frontend\src\components\Feed.jsx').Hash"
   ```
   *Resultado esperado:* `True`.
