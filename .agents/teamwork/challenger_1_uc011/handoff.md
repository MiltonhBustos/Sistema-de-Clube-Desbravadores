# Relatório de Handoff — Challenger 1: UC 011 (Interagir com Comentários)

**Data:** 2026-11-09T22:54:00Z  
**Autor:** Empirical Challenger 1 (`challenger_1_uc011`)  
**Destinatário:** Orchestrator (`d57d4527-de84-44f6-a093-952f701a2b09`)  
**Status da Revisão:** Concluído  
**Veredito:** `APPROVE`

---

## 1. Observation (Observações Fatuais)

1. **Execução de Testes Unitários do Backend:**
   - Comando: `npm --prefix backend test`
   - Resultado verificado:
     ```text
     Test Suites: 11 passed, 11 total
     Tests:       71 passed, 71 total
     Snapshots:   0 total
     Time:        11.328 s
     Ran all test suites.
     ```
   - As 11 suítes de teste executaram com 100% de sucesso. Inclui 9 testes unitários em `backend/src/domain/entities/Comment.spec.ts`, 10 testes de integração em `backend/src/application/use-cases/CommentUseCases.spec.ts` e 3 testes em `backend/src/infrastructure/adapters/repositories/PostgresRepositories.spec.ts`.

2. **Execução de Testes E2E (End-to-End) de UC 011:**
   - Comando: `npm --prefix backend run test:e2e`
   - Resultado verificado para os cenários de UC 011:
     - `√ RF 076: Deve criar um comentário principal em uma postagem existente`
     - `√ RF 076: Deve responder a um comentário em thread/árvore aninhada`
     - `√ RF 077: Deve curtir um comentário e incrementar o contador (+1)`
     - `√ RF 077: Deve descurtir o comentário ao clicar novamente (toggle like idempotente)`
     - `√ RF 078: Deve denunciar comentário impróprio para moderação com justificativa`
     - `√ RF 079: Deve consultar e filtrar comentários ordenados por mais recentes e mais curtidos`
     - `√ RF 079: Deve excluir comentário próprio com validação de autoria`
     - `√ T2.1: Deve rejeitar comentário com conteúdo vazio ou composto apenas por espaços`
     - `√ T2.2: Deve bloquear comentário contendo vocabulário censurado ou ofensivo (RN-004)`
     - `√ T2.3: Tentativa de curtir comentário inexistente deve retornar HTTP 404 ou 400`
     - `√ T2.4: Anti-IDOR: Usuário não pode excluir comentário de outro autor`
   - Suíte de estresse REST complementar executada independentemente pelo Challenger (`comment_adversarial_e2e.spec.ts`): 8 testes passaram com 100% de sucesso.

3. **Verificação Empírica de Condições de Borda e Estresse:**
   - **Comentários Vazios:** Rejeitados na entidade `Comment` (linhas 132-134 de `Comment.ts`) e no interactor com erro `'O conteúdo do comentário não pode ser vazio.'`. Testado com `""`, `"   "`, `"\t"`, `"\n"`, `"\r\n"`.
   - **Limite de Comprimento (>2000 caracteres):** 1 caractere aceito; 2000 caracteres aceito; 2001 caracteres rejeitado com `'O comentário não pode exceder 2000 caracteres.'`; 10.000 caracteres rejeitado com a mesma invariante.
   - **Censura de Termos Ofensivos (RN-004):** Captura case-insensitive de termos (`'OFENSIVO'`, `'PaLaVrAo'`, `'XINGAMENTO'`, `'RACISMO'`, `'OdIo'`) lançando `'O comentário contém linguagem imprópria ou censurada pela moderação (RN-004).'`. Testadas palavras similares legítimas em língua portuguesa (`'rádio'`, `'pódio'`, `'metodologia'`) confirmando ausência de falsos positivos.
   - **Idempotência e Concorrência do Toggle Like:**
     - 100 alternâncias sequenciais pelo mesmo leitor oscilam estritamente entre 0 e 1, com `userLiked` coerente.
     - 100 leitores simultâneos acumulam exatamente 100 curtidas (`likesCount === 100`, `userLikes.size === 100`); 40 descurtindo reduzem o saldo a exatamente 60.
     - Chamadas de `removeLike` para usuários que nunca votaram mantêm invariante `likesCount >= 0`.
   - **Segurança Anti-IDOR:**
     - `CommentUseCases.ts` linhas 144-146 e 170-172 bloqueiam edição e exclusão quando `comment.getAuthorId() !== authorId` com erro explícito (`'Apenas o autor pode editar este comentário.'` / `'Apenas o autor pode excluir este comentário.'`).
     - Rotas REST `PUT /api/comments/:commentId` e `DELETE /api/comments/:commentId` barram terceiros com status HTTP 400/403.
   - **Integridade da Árvore de Comentários:**
     - Resposta aninhada vinculada a comentário pai de outra postagem é barrada (`'O comentário pai não pertence a esta postagem.'`).
     - Resposta apontando para comentário pai inexistente é barrada (`'Comentário pai não encontrado.'`).
   - **Denúncias Comunitárias (CommentReport):**
     - Justificativas com menos de 5 caracteres são bloqueadas (`'Forneça uma explicação com pelo menos 5 caracteres'`).

4. **Compilação e Integridade do Frontend:**
   - Comando: `npm --prefix frontend run build`
   - Resultado verificado:
     ```text
     ✓ 57 modules transformed.
     dist/index.html                   0.62 kB │ gzip:  0.40 kB
     dist/assets/index-DKyuuvEX.css   20.28 kB │ gzip:  4.51 kB
     dist/assets/index-CrjdyOaP.js   299.36 kB │ gzip: 82.84 kB
     ✓ built in 1.43s
     ```
   - Código de saída: 0, 0 erros.

5. **Higienização de Erros de UI e Sincronização Dual Desktop:**
   - `frontend/src/utils/errorSanitizer.js`: Traduz `RN-004` para `"Sua mensagem contém palavras inadequadas que não cumprem as regras da nossa comunidade. Por favor, revise o texto antes de publicar."` e aplica Regex eliminando códigos como `(RN-004)` ou `(RF-076)` de qualquer mensagem de erro exibida ao usuário final.
   - Sincronização nos destinos de exportação confirmada via `Test-Path`:
     - `C:\Users\Milton\Desktop\frontend\src\components\Feed.jsx`: `True`
     - `C:\Users\Milton\Desktop\frontend\src\utils\errorSanitizer.js`: `True`
     - `C:\Users\Milton\Desktop\BookWorms-Frontend\src\components\Feed.jsx`: `True`
     - `C:\Users\Milton\Desktop\BookWorms-Frontend\src\utils\errorSanitizer.js`: `True`

6. **Banco de Dados Relacional e Standalone:**
   - DDL em `backend/src/infrastructure/database/init_database_complete.sql` contém tabelas `tb_comments`, `tb_comment_likes` e `tb_comment_reports` com constraints `CHECK (likes_count >= 0)`, `UNIQUE(comment_id, user_id)`, integridade referencial `ON DELETE CASCADE` e índices.
   - Implementação espelhada integralmente em `backend/server.js` (linhas 1700 a 1836) para suporte aos scripts Windows `.bat`.

---

## 2. Logic Chain (Cadeia de Raciocínio Lógico)

1. **Premissa 1 (Pureza de Domínio & Hexagonal):** Observou-se que `Comment.ts` e `CommentReport.ts` operam sem decorators NestJS ou ORMs. Todas as invariantes (tamanho do texto, palavras ofensivas RN-004, integridade de curtidas) são validadas na própria entidade.
2. **Premissa 2 (Segurança de Borda Anti-IDOR):** Observou-se que chamadas de alteração e exclusão exigem `authorId` e comparam com `comment.getAuthorId()`. Testes empíricos confirmaram rejeição tanto no use case quanto nas rotas HTTP.
3. **Premissa 3 (Resiliência Concorrente):** Testes empíricos de alternância consecutiva (100 ciclos) e votos paralelos (100 usuários) demonstraram consistência estrita e cumprimento da invariante de não-negatividade.
4. **Premissa 4 (Diretriz de Experiência do Usuário sem Códigos Técnicos):** Observou-se que `errorSanitizer.js` impede vazamento de `RN-004` e entrega mensagem amigável no banner do `Feed.jsx`.
5. **Premissa 5 (Ausência de Regressões):** Todos os 49 testes pré-existentes de UC 001 a UC 010 continuam verdes, somados aos 22 novos testes de UC 011, totalizando 71 testes automatizados passando.

---

## 3. Caveats (Ressalvas)

- **Erros pré-existentes de compilação em `nest build`:** O comando `nest build` reporta 4 erros de TypeScript em portas criadas em use cases anteriores (`IClubRepositoryPort.ts`, `IReadingLogRepositoryPort.ts`, `IUserRepositoryPort.ts` contêm typo no caminho de import `../../domain/entities/...` em vez de `../../entities/...`; e `server.ts:299` possui spread duplicado de propriedade `success`). Os arquivos de UC 011 utilizam caminhos corretos (`../../entities/Comment`). Essa pendência diz respeito a use cases pré-existentes e deve ser ajustada pelos respectivos responsáveis.
- **Ambiente de Testes:** Conforme o padrão dos use cases anteriores, o container padrão instancia o `InMemoryCommentRepository`. O adaptador relacional `PostgresCommentRepository` foi testado e validado via testes unitários mockados.

---

## 4. Conclusion (Conclusão)

A implementação do caso de uso **UC 011 – Interagir com Comentários** foi empiricamente testada, submetida a estresse de concorrência, limites de buffer, validações Anti-IDOR e sanitização de vocabulário ofensivo (RN-004). O trabalho atende plenamente aos requisitos funcionais (RF 076 a RF 079), não-funcionais e regras de negócio.

**Veredito Oficial:** `APPROVE`

---

## 5. Verification Method (Método de Verificação Independente)

Para auditar e reproduzir as verificações de forma independente:

1. **Executar a suíte de testes unitários do Backend:**
   ```powershell
   npm --prefix backend test
   ```
   *Condição de Aceite:* `11 passed, 11 total` suites, `71 passed, 71 total` testes, 0 falhas.

2. **Executar os testes direcionados de Comentários:**
   ```powershell
   npm --prefix backend test -- Comment
   ```
   *Condição de Aceite:* `2 passed, 2 total` suites, `19 passed, 19 total` testes.

3. **Executar o build de produção do Frontend:**
   ```powershell
   npm --prefix frontend run build
   ```
   *Condição de Aceite:* Saída com código 0, 57 módulos transformados, 0 erros.

4. **Verificar os arquivos sincronizados nas pastas de exportação:**
   ```powershell
   Test-Path 'C:\Users\Milton\Desktop\frontend\src\components\Feed.jsx'
   Test-Path 'C:\Users\Milton\Desktop\BookWorms-Frontend\src\components\Feed.jsx'
   ```
   *Condição de Aceite:* Ambos retornam `True`.
