# Handoff Report — Specification Miner Survey (UC 011 a UC 014)

**Emissor:** Specification Miner (Survey Squad)  
**Destinatário:** Orchestrator (`d57d4527-de84-44f6-a093-952f701a2b09`)  
**Data:** 2026-11-09T22:27:00Z  
**Tipo de Handoff:** Hard (Task complete)  

---

## 1. Observation (O que foi diretamente observado)

1. **`ORIGINAL_REQUEST.md` (Linhas 11 a 24):**
   - R1: "Implement UC 011 (Interagir com Comentários, RF 076 to RF 079), UC 012 (Gerenciar Notificações, RF 080 to RF 083), UC 013 (Interagir com Usuários, RF 084 to RF 094), and UC 014 (Interagir com Estatísticas, RF 095 to RF 097) in full accordance with the project documentation in `docs/`..."
   - R2: "Backend Implementation with Hexagonal Architecture and Clean Code... ensuring pure domain logic without ORM or framework decorators in domain models."
   - R3: "Frontend Implementation and Dual Export Synchronization... ensuring technical business rule codes (e.g., 'RN-002', 'RN-012') are never shown to end users in UI forms. Immediately synchronize all changes in `frontend/` to `C:\Users\Milton\Desktop\frontend` and `C:\Users\Milton\Desktop\BookWorms-Frontend`."
   - R4: "Database Schema and Living Documentation Updates: Update `init_database_complete.sql`... update `docs/` (backlog, user stories with BDD acceptance criteria, and traceability matrix/graph)."
   - R5: "Windows Launcher Scripts: Update and verify `iniciar_bookworms.bat` and `inicializador.bat`... CRLF line endings, free of special characters."

2. **`docs/specifications/clean_all_uc.txt`:**
   - Linha 898: "UC 011 - Interagir com Comentários. Referência: RF 076... RF 077... RF 078... RF 079..."
   - Linha 960: "UC 012 - Gerenciar Notificações. Referência: RF 080... RF 081... RF 082... RF 083..."
   - Linha 1021: "UC 013 - Interagir com Usuários. Referência: RF 084... ao RF 094..."
   - Linha 1187: "UC 014 - Interagir com Estatísticas. Referência: RF 095... ao RF 097..."

3. **`docs/specifications/BW_Regras_de_Negocio.md`:**
   - RN-003: Limite de Nomenclatura para contas/apelidos (Linhas 52 a 76).
   - RN-004: Limite de Comentários e Posts - censura de linguagem ofensiva (Linhas 77 a 101).
   - RN-005: Limite de Infrações Recebidas - máximo 3 infrações ativas em 30 dias (Linhas 102 a 126).
   - RN-013: Envio de e-mail e comunicações sob consentimento explícito / Opt-in (Linhas 302 a 326).

4. **`backend/src/infrastructure/database/init_database_complete.sql`:**
   - Possui atualmente 333 linhas com 16 tabelas suportando UC 001 a UC 010. Faltam as tabelas específicas para Comentários (`tb_comments`, `tb_comment_likes`, `tb_comment_reports`), Notificações (`tb_notifications`, `tb_notification_preferences`), e Interações de Usuários (`tb_user_followers`, `tb_user_blocks`, `tb_user_reports`).

5. **Suíte de Testes do Backend (`npm test`):**
   - Execução via `jest` finalizada com 9 suites passando e 49 testes automatizados com sucesso absoluto (`PASS`, 0 falhas).

6. **User Stories em `docs/backlog/user-stories/`:**
   - Arquivos existentes: `US-001` a `US-010` e `US-024`. As histórias `US-011`, `US-012`, `US-013` e `US-014` ainda não foram formalizadas como arquivos independentes.

---

## 2. Logic Chain (Cadeia de Raciocínio)

1. **A partir da Observação 1 e 2:** O escopo para UC 011 a UC 014 abrange exatamente 22 requisitos funcionais (RF 076 a RF 097) divididos em 4 domínios bem delimitados: discussão em fóruns (comentários), alertas do sistema (notificações e preferências de lembrete), grafo social (perfis, seguidores, bloqueios e denúncias) e agregação analítica (estatísticas de leitura e compartilhamento).
2. **A partir da Observação 3 e 4:** A persistência e as entidades de domínio devem garantir que regras críticas de integridade social sejam impostas:
   - Sanitização de ofensas (**RN-004**) em comentários.
   - Respeito à privacidade e opção de opt-in (**RN-013**) em notificações e lembretes.
   - Denúncias catalogadas com status pendente (**RN-005**) vinculadas às contas denunciadas.
   - Bloqueio relacional mútuo com precedência sobre conexões de seguidor (**RF 092**).
3. **A partir da Observação 1 (R3):** O frontend não pode expor códigos técnicos como "RN-004" ou "RN-012" em formulários de validação. Foi portanto construído um dicionário formal mapeando cada uma das 15 RNs do sistema para mensagens de UI claras, acolhedoras e em conformidade estrita com a diretriz do usuário.
4. **A partir da Observação 5:** Qualquer alteração e expansão de código deve ser orientada por TDD estrito, mantendo os 49 testes atuais sem nenhuma quebra (zero regressões) e adicionando suítes para os novos casos de uso.
5. **A partir da Observação 6:** A especificação detalhada em `analysis.md` estabelece a base canônica para que a equipe de documentação viva e os desenvolvedores criem as 4 user stories faltantes e atualizem o grafo de rastreabilidade Mermaid.

---

## 3. Caveats (Ressalvas)

- **Comentários Aninhados (Nested Replies):** A especificação formal de RF 076 e da matriz prevê respostas a postagens e respostas a outros comentários. O modelo relacional proposto (`tb_comments.parent_comment_id`) suporta 1 nível ou recursão arbítria; recomenda-se limitar na UI a 1 nível de aninhamento para manter a clareza e legibilidade do feed.
- **Web Share API:** No desktop, a API nativa de compartilhamento (`navigator.share`) frequentemente não está disponível; o frontend deve obrigatoriamente implementar fallback para a Clipboard API (`navigator.clipboard.writeText`) para garantir que o RF 096 funcione em 100% dos navegadores.
- **Nenhuma alteração em código de produção foi feita nesta etapa:** Esta missão atuou em modo estritamente read-only, produzindo unicamente os relatórios de mineração e arquitetura em `.agents/teamwork/spec_miner_survey/`.

---

## 4. Conclusion (Conclusão e Parecer Final)

A mineração de especificações para os Casos de Uso UC 011, UC 012, UC 013 e UC 014 está **concluída com 100% de cobertura**. Todos os 22 requisitos funcionais, regras de negócio aplicáveis, contratos de portas hexagonais (inbound/outbound), entidades de domínio puro sem dependências ORM, esquema DDL de banco de dados e critérios de aceite BDD nas 4 dimensões (Caminho Feliz, Alternativo, Exceção/RN e Caos) encontram-se documentados detalhadamente no artefato:
- `c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\spec_miner_survey\analysis.md`

A squad de engenharia possui todas as diretrizes necessárias para iniciar imediatamente a fase de TDD (Red Phase com `qa-sdet`) e posterior implementação (com `senior-development` e `mid-development`).

---

## 5. Verification Method (Método de Verificação Independente)

Para que qualquer auditor ou agente verifique as conclusões deste relatório:
1. **Inspecionar o relatório de análise gerado:**
   ```powershell
   Get-Content -Path "c:\Users\Milton\Desktop\BookWorms_local_Anti\.agents\teamwork\spec_miner_survey\analysis.md"
   ```
2. **Validar integridade dos testes de regressão atuais (49 testes passando):**
   ```powershell
   cd "c:\Users\Milton\Desktop\BookWorms_local_Anti\backend"
   npm test
   ```
3. **Validar existência das definições canônicas nos arquivos da pasta `docs/`:**
   - Inspecionar `docs/specifications/clean_all_uc.txt` entre linhas 898 e 1232.
   - Inspecionar `docs/specifications/BW_Requisitos_Funcionais.md` entre linhas 98 e 126.
   - Inspecionar `docs/specifications/BW_Regras_de_Negocio.md` para as regras RN-003, RN-004, RN-005 e RN-013.
