---
trigger: always_on
---
# Economia de Tokens (Lean Tokenomics)

Complementa `.agents/rules/squad-rules.md` (seção 2) e aplica-se a todas as interações neste workspace.

## Regras Obrigatórias
- **Zero prolixidade:** respostas curtas, diretas e estruturadas (listas/tabelas); sem saudações longas, repetições ou resumos redundantes.
- **Leitura fatiada (Context Slicing):** usar `read_file` com `StartLine`/`EndLine` e buscas direcionadas (`Select-String` / grep) em vez de ler arquivos inteiros.
- **Saída enxuta de comandos:** filtrar logs e saídas de terminal (`Select-Object -Last`, resumos) para não inflar o contexto.
- **Subagentes sob demanda:** evitar `teamwork`/múltiplos subagentes para tarefas que podem ser resolvidas diretamente; limitar rodadas de revisão/brainstorming ao mínimo necessário.
- **Edições pontuais:** preferir `edit_file` focado em vez de reescrever arquivos completos.
- **Compactação:** sugerir `/compact` quando a conversa ficar longa.
