# Regras Globais do Esquadrão de Engenharia de Software

Este arquivo governa a atuação de todos os agentes que operam neste workspace.

## 1. Princípios de Engenharia
- **XP / TDD:** Toda nova funcionalidade deve ser precedida ou acompanhada por testes unitários e de integração. Não aceite código sem teste.
- **BDD / Gherkin:** Cenários de negócio devem ser especificados em linguagem ubíqua e sintaxe `Dado / Quando / Então`.
- **Clean Architecture & SOLID:** Separe claramente domínio, regras de negócio e interfaces/apresentação. Privilegie alta coesão e baixo acoplamento.
- **Clean Code & Simplicidade:** Evite sobre-engenharia (*overengineering*). Siga YAGNI (*You Aren't Gonna Need It*) e KISS (*Keep It Simple*).

## 2. Governança e Economia de Tokens (Lean Tokenomics)
- **Zero Prolixidade:** Não utilize introduções longas, cumprimentos desnecessários ou encerramentos repetitivos entre agentes ou na saída de tarefas técnicas.
- **Context Slicing:** Compartilhe apenas os trechos de código, contratos e arquivos essenciais para resolver o problema atual.
- **Formato Estruturado:** Privilegie saídas em tabelas, listas de verificação, trechos de código com diff ou arquivos estruturados.

## 3. Persistência de Conhecimento (`docs/`)
- User stories devem ser salvas em `docs/user-stories/`.
- Cenários BDD devem ser salvos em `docs/bdd/`.
- Decisões técnicas e resultados de brainstorming devem ser salvos em `docs/architecture/decisions/` como ADRs.
- Relatórios de code review devem ser salvos em `docs/code-reviews/`.

## 4. Brainstorming para Decisões
- Antes de decisões arquiteturais relevantes, consulte o Arquiteto e o Revisor/QA.
- Limite as trocas a no máximo 2 rodadas para evitar consumo excessivo de recursos.
