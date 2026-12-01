# Relatório Técnico de Análise: Frontend, Casos de Uso (UC 011 a 014), Sincronização e Scripts

**Data:** 09 de Novembro de 2026  
**Autor:** Explorer Frontend & Scripts (`explorer_frontend`)  
**Workspace:** `c:\Users\Milton\Desktop\BookWorms_local_Anti`  
**Destinatário:** Orquestrador Geral (`d57d4527-de84-44f6-a093-952f701a2b09`)

---

## 1. Resumo Executivo

Este levantamento investigou a arquitetura do **Frontend** em React (JavaScript e CSS puro), a prontidão para a implementação dos novos Casos de Uso (**UC 011**, **UC 012**, **UC 013** e **UC 014**), a conformidade do tratamento de erros contra vazamento de códigos de regras de negócio (**RN-xxx**), o status dos dois alvos de exportação no Desktop e a integridade dos scripts de inicialização Windows (`.bat`).

### Principais Conclusões:
1. **Compilação do Frontend:** A compilação de produção com Vite (`npm run build`) está **100% verde**, gerando o bundle em 1.47 segundos sem nenhum aviso ou erro de compilação.
2. **Arquitetura Visual e Estado:** O frontend adota uma SPA robusta orientada a Hash Routing (`App.jsx`), com Provedor Global de Estado (`AppContext.jsx`) e Gateway de Transporte desacoplado (`services/api.js`). O design system (`style.css`) utiliza variáveis CSS nativas com estética dark verde/rosa perfeitamente estabelecida.
3. **Lacunas para UC 011 a UC 014:** A camada de serviços (`services/api.js`) e os componentes de tela cobrem atualmente até o **UC 010**. O módulo de comentários (UC 011), central de notificações (UC 012), perfil social de usuários (UC 013) e dashboard estatístico (UC 014) precisam ser criados ou integrados ao feed e à topbar/sidebar. Adicionalmente, o link de "Estatísticas" na `SidebarLeft.jsx` aponta erroneamente para `#/metas`.
4. **Vazamento de Códigos de Regras (RN-xxx):** Identificou-se um risco crítico na interface: enquanto o código do frontend proíbe códigos técnicos nos textos estáticos, formulários como `CriarContaPage.jsx`, `CreateClubModal.jsx`, `CreateAccountModal.jsx` e `CreateReadingLogModal.jsx` passam diretamente `res.message` para o estado de erro (`setError(res.message)`). Como o backend lança exceções contendo strings como `(RN-001)`, `(RN-002)`, `(RN-003)` e `(RN-004)`, esses identificadores vazam para a UI caso o backend retorne erro. É necessária a introdução de um sanitizador universal `toFriendlyErrorMessage()`.
5. **Alvos de Exportação Dupla:** Ambos os diretórios (`C:\Users\Milton\Desktop\frontend` e `C:\Users\Milton\Desktop\BookWorms-Frontend`) existem, são repositórios Git vinculados a `BookWorms_front` na branch `main`, e possuem paridade de hash em 100% dos 30 arquivos em `src/` e imagens em `public/`. Houve apenas uma discrepância em `vite.config.js` (porta 5173 vs 3000 em um dos alvos).
6. **Scripts de Inicialização Windows:** Tanto `iniciar_bookworms.bat` quanto `inicializador.bat` utilizam quebras de linha estritamente CRLF (63 CRLFs, 0 LFs isolados), codificação UTF-8 sem BOM, `chcp 65001` e sintaxe `cmd.exe` sem caracteres ilegais. O texto do banner necessita ser estendido para documentar os módulos UC 011 a UC 014.

---

## 2. Diagnóstico da Arquitetura do Frontend

### 2.1 Estrutura de Componentes e SPA Routing
A aplicação é empacotada com **Vite 5.4.21** e **React 18.2.0**.
- **Entrada Principal:** `src/main.jsx` inicializa o DOM e renderiza `<App />`.
- **Roteador SPA (`src/App.jsx`):**
  - Implementa um seletor dinâmico baseado no hash da URL (`window.location.hash`), gerenciado pelo estado `currentPage`.
  - Mecanismo de Fallback Seguro: Se o usuário acessar uma rota inválida ou inexistente, o `switch` aciona o `default:` que redireciona para a landing page (`IndexPage`), prevenindo tela em branco.
  - Modais Globais: `<CreatePostModal />` e `<LoginModal />` residem na raiz de `AppRoutes`, desacoplados de nós DOM intermediários.
- **Páginas Atualmente Mapeadas:**
  `home`, `index`, `criar-conta`, `criar-clube`, `entrar-clube`, `criar-registro`, `metas`, `testes`, `livros`, `minha-estante`, `rankings`, `cronometro`, `historias-autorais`, `foruns`.

### 2.2 Gerenciamento de Estado (`src/context/AppContext.jsx`)
- Atua como a **Única Fonte de Verdade (Single Source of Truth)**.
- Encapsula:
  - Sessão do usuário (`currentUser` persistido em `localStorage`).
  - Navegação (`currentPage`, função `navigate`).
  - Feed de postagens (`posts`, `votePost`, `createPost`, `reportPost`).
  - Catálogo de livros e estante (`books`, `shelf`, `addBookToShelf`, `updateBookStatus`).
  - Metas de leitura (`goals`, `addGoal`, `updateGoalProgress`).
  - Fóruns e discussões (`forums`, `selectedForumFilter`).
  - Sessão de foco / cronômetro (`timerState`, `startTimer`, `pauseTimer`, `finishTimer`).
  - Histórias autorais (`stories`, `createStory`, `addChapter`).
- Padrão **Optimistic UI**: Votações de posts atualizam instantaneamente o estado visual antes da confirmação HTTP via rede, revertendo em caso de falha.

### 2.3 Camada de Serviços REST (`src/services/api.js`)
- URL Base: `http://localhost:3001/api`.
- Totalmente desacoplada dos componentes React (sem chamadas `fetch` dentro de componentes visuais).
- Serviços existentes:
  - `authService` (UC 001 / UC 002): Registro, login e perfil.
  - `clubService` (UC 003 / UC 024): Criação e ingresso em clubes.
  - `readingLogService` (UC 002): Registro de páginas lidas.
  - `goalService` (UC 004): Metas pessoais de leitura.
  - `bookService` (UC 005): Catálogo e estante virtual.
  - `rankingService` (UC 006): Classificação por EXP e páginas.
  - `timerService` (UC 007): Cronômetro e sessões imutáveis.
  - `storyService` (UC 008): Histórias autorais e capítulos.
  - `forumService` (UC 009): Fóruns e assinaturas.
  - `postService` (UC 010): Feed, postagens, votação e denúncia.

### 2.4 Identidade Visual e CSS (`src/styles/style.css` e `style_home.css`)
- **Tokens do Sistema de Cores:**
  - Fundo principal: `--bg: #0c2b1a` (Verde escuro profundo)
  - Painéis e cards: `--bg-panel: #0f331f`
  - Acentos principais: `--pink: #ee4f9e`, `--pink-2: #ff8fc4`, `--pink-hover: #f469ac`
  - Sucesso/Gamificação: `--green: #34c37b`
  - Alerta/Denúncia: `--red: #e6483e`
  - Divisores sutis: `--divider: rgba(255, 255, 255, 0.14)`
  - Tipografia: `'Nunito Sans', sans-serif` (corpo) e `'Baloo 2', cursive` (títulos e branding)
- Layout em **3 colunas responsivas**: `.sidebar--left` (navegação), `.feed` (área central), `.sidebar--right` (descoberta e posts recentes).

### 2.5 Verificação de Build
Executou-se o comando de verificação:
```bash
npm --prefix frontend run build
```
**Resultado:**
- Saída: `✓ built in 1.47s`
- Chunks gerados:
  - `dist/index.html` (0.62 kB)
  - `dist/assets/index-DKyuuvEX.css` (20.28 kB)
  - `dist/assets/index-DSWUPk_S.js` (276.79 kB)
- Código de saída: `0` (Zero erros, zero falhas de tipagem ou sintaxe).

---

## 3. Mapeamento de UI e Interações para UC 011 a UC 014

Abaixo detalha-se o inventário de telas, modais, componentes e serviços necessários para cada Caso de Uso:

### 3.1 UC 011 – Interagir com Comentários (RF 076 a RF 079)
| Requisito | Funcionalidade Requerida | Componente / Local de Implementação | Interação / Comportamento de UI |
| :--- | :--- | :--- | :--- |
| **RF 076** | Criar comentários em posts existentes | `src/components/Feed.jsx` | - Botão com ícone `💬` e contagem de comentários no card de cada post (`post-actions`).<br>- Seção sanfona expansível abaixo do post com campo de texto e botão "Comentar" (verde).<br>- Bloqueio e sanitização contra termos impróprios (RN-004). |
| **RF 077** | Curtir comentários criados | `src/components/Feed.jsx` ou novo `src/components/CommentsList.jsx` | - Botão de coração/curtir ao lado de cada comentário.<br>- Feedback visual reativo imediato (Optimistic UI) alternando cor (rosa/verde) e incrementando/decrementando o contador em tempo real. |
| **RF 078** | Denunciar comentários criados | `src/components/ReportCommentModal.jsx` (ou generalização de `ReportPostModal.jsx`) | - Botão "🚩 Denunciar" no item do comentário.<br>- Modal de denúncia com seletor de motivos (Spam, Spoiler, Ofensivo, etc.) e campo descritivo de justificativa (RN-004, RN-005). |
| **RF 079** | Filtrar/ordenar comentários | `src/components/CommentsList.jsx` | - Dropdown / abas de ordenação: "Mais recentes", "Mais curtidos" e "Mais antigos".<br>- Reordenação imediata da lista na tela. |

**Serviço HTTP Necessário (`services/api.js`):**
```javascript
export const commentService = {
  async getPostComments(postId, sort = 'recent') { /* GET /posts/:postId/comments?sort=... */ },
  async createComment(postId, authorId, authorUsername, authorAvatar, content) { /* POST /posts/:postId/comments */ },
  async likeComment(commentId, userId) { /* POST /comments/:commentId/like */ },
  async reportComment(commentId, reportedByUserId, reason, explanation) { /* POST /comments/:commentId/report */ },
};
```

---

### 3.2 UC 012 – Gerenciar Notificações (RF 080 a RF 083)
| Requisito | Funcionalidade Requerida | Componente / Local de Implementação | Interação / Comportamento de UI |
| :--- | :--- | :--- | :--- |
| **RF 080** | Receber lembretes de leitura | `src/components/Topbar.jsx` & Central de Notificações | - Ícone de sino (`🔔`) na barra de topo com badge numérico de notificações não lidas.<br>- Dropdown flutuante ou drawer ao clicar no sino exibindo lembretes ("Hora de ler seu capítulo de hoje!", lembretes de clubes, conquistas). |
| **RF 081** | Consultar notificações ativadas | `src/pages/NotificacoesConfigPage.jsx` ou modal `NotificationSettingsModal.jsx` | - Painel com chaves de alternância (toggles) claras: Lembretes de leitura, Avisos de clubes, Interações/Seguidores, E-mails de novidades (RN-013). |
| **RF 082** | Editar horário e frequência dos lembretes | Painel de Configurações de Notificações | - Seletor de horário (`<input type="time">`), caixas de seleção de dias da semana (Seg a Dom) e frequência.<br>- Botão "Salvar Preferências" com mensagem amigável de confirmação. |
| **RF 083** | Desativar notificações de lembretes | Painel de Configurações de Notificações | - Chave mestre "Desativar Lembretes de Leitura" com confirmação imediata. |

**Serviço HTTP Necessário (`services/api.js`):**
```javascript
export const notificationService = {
  async getUserNotifications(userId) { /* GET /notifications/user/:userId */ },
  async markAsRead(notificationId) { /* PUT /notifications/:id/read */ },
  async getPreferences(userId) { /* GET /notifications/preferences/:userId */ },
  async updatePreferences(userId, prefs) { /* PUT /notifications/preferences/:userId */ },
  async disableReminders(userId) { /* PUT /notifications/preferences/:userId/disable-reminders */ },
};
```

---

### 3.3 UC 013 – Interagir com Usuários (RF 084 a RF 094)
| Requisito | Funcionalidade Requerida | Componente / Local de Implementação | Interação / Comportamento de UI |
| :--- | :--- | :--- | :--- |
| **RF 084** | Consultar perfil de outro usuário | Nova página `src/pages/PerfilUsuarioPage.jsx` | - Banner com avatar, nome `@username`, biografia, nível de gamificação, EXP e contador de Seguidores/Seguindo.<br>- Respeita invariantes de privacidade (se perfil for privado, oculta dados sensíveis). |
| **RF 085** | Consultar clubes públicos do outro usuário | Aba "Clubes" no perfil público | - Grade de cards dos clubes dos quais o leitor participa. |
| **RF 086** | Consultar leituras públicas do usuário | Aba "Leituras" no perfil público | - Linha do tempo dos livros lidos, páginas e avaliações públicas. |
| **RF 087** | Consultar posts feitos pelo usuário | Aba "Posts" no perfil público | - Listagem de postagens publicadas pelo membro em fóruns. |
| **RF 088** | Consultar comentários feitos pelo usuário | Aba "Comentários" no perfil público | - Relação de respostas e comentários públicos. |
| **RF 089** | Consultar estatísticas públicas do usuário | Aba "Estatísticas" no perfil público | - Indicadores visuais de páginas lidas e tempo total de leitura. |
| **RF 090 / 091** | Seguir e deixar de seguir usuário | Botão de ação no cabeçalho do perfil | - Botão reativo: "Seguir" (verde/rosa) alternando para "Seguindo / Deixar de Seguir", atualizando o contador de seguidores instantaneamente. |
| **RF 092 / 093** | Bloquear e desbloquear usuário | Menu de opções no perfil & aba de bloqueados | - Botão "Bloquear Usuário" com diálogo de confirmação.<br>- Gerenciamento de usuários bloqueados com botão "Desbloquear". |
| **RF 094** | Denunciar outro usuário | Modal `src/components/ReportUserModal.jsx` | - Modal com motivos de infração (Assédio, Linguagem ofensiva RN-003, Foto imprópria, etc.) e justificativa (RN-005). |

**Serviço HTTP Necessário (`services/api.js`):**
```javascript
export const userInteractionService = {
  async getPublicProfile(targetUserId) { /* GET /users/:id/public-profile */ },
  async followUser(currentUserId, targetUserId) { /* POST /users/:id/follow */ },
  async unfollowUser(currentUserId, targetUserId) { /* POST /users/:id/unfollow */ },
  async blockUser(currentUserId, targetUserId) { /* POST /users/:id/block */ },
  async unblockUser(currentUserId, targetUserId) { /* POST /users/:id/unblock */ },
  async reportUser(reportedUserId, reporterId, reason, explanation) { /* POST /users/:id/report */ },
  async getBlockedUsers(userId) { /* GET /users/:id/blocked */ },
};
```

---

### 3.4 UC 014 – Interagir com Estatísticas (RF 095 a RF 097)
| Requisito | Funcionalidade Requerida | Componente / Local de Implementação | Interação / Comportamento de UI |
| :--- | :--- | :--- | :--- |
| **RF 095** | Consultar próprias estatísticas de leitura | Nova página `src/pages/EstatisticasPage.jsx` | - Correção na `SidebarLeft.jsx`: apontar o link "Estatísticas" para `#/estatisticas` em vez de `#/metas`.<br>- Dashboard rico com métricas: Total de Páginas Lidas, Tempo Total Imersivo (horas e minutos do cronômetro), Livros Concluídos, Ritmo Médio Diário e Gêneros Mais Lidos.<br>- Gráficos de barras visuais com CSS puro e SVG. |
| **RF 096** | Compartilhar estatísticas em outros apps | Modal `src/components/ShareStatsModal.jsx` | - Botão "Compartilhar Estatísticas".<br>- Geração de card estilizado BookWorms com layout visual chamativo.<br>- Integração com Web Share API (`navigator.share`) para mobile/desktop e fallback com cópia de resumo formatado ou download de imagem. |
| **RF 097** | Filtros temporais na consulta | Controles de filtro no topo do dashboard | - Seletor com botões de filtro: "Últimos 7 dias", "Este Mês", "Este Ano (2026)", "Todo o Período".<br>- Recálculo dinâmico e re-renderização imediata dos gráficos e cards. |

**Serviço HTTP Necessário (`services/api.js`):**
```javascript
export const statisticsService = {
  async getUserStatistics(userId, period = 'all') { /* GET /statistics/user/:userId?period=... */ },
  async getShareableStats(userId, period = 'all') { /* GET /statistics/user/:userId/share?period=... */ },
};
```

---

## 4. Auditoria de Tratamento de Erros e Prevenção de Códigos Técnicos (RN-xxx)

### 4.1 Requisito Mandatório
> *"Technical business rule codes (e.g. 'RN-002', 'RN-012') MUST NEVER be shown to end users in UI forms, but friendly Portuguese messages are displayed instead."*

### 4.2 Diagnóstico de Risco Atual
1. **No Backend (`backend/server.js`):**
   Exceções são lançadas explicitamente com referências textuais a regras, por exemplo:
   - Linha 90: `throw new Error('O nome de usuário contém termos não permitidos pelas regras da plataforma (RN-003).');`
   - Linha 117: `throw new Error('A idade deve ser entre 13 e 150 anos. Idade calculada: ... (RN-002).');`
   - Linha 152: `throw new Error('Limite de 10 clubes simultâneos atingido (RN-001). Apenas Usuários Apoiadores têm acesso ilimitado.');`
   - Linha 366: `throw new Error('O post contém linguagem imprópria ou censurada pela moderação (RN-004).');`
2. **No Frontend (`frontend/src`):**
   - Em `CriarContaPage.jsx` (linha 135): `setError(res.message);`
   - Em `CreateClubModal.jsx` (linha 21): `setErrorMessage(res.message || 'Erro ao criar o clube.');`
   - Em `CreateAccountModal.jsx` (linha 44): `setErrorMessage(res.message || 'Erro ao realizar o cadastro.');`
   - Em `CreateReadingLogModal.jsx` (linha 34): `setErrorMessage(res.message || 'Erro ao registrar leitura.');`
   **Efeito:** Se o backend devolver `res.message`, a string bruta com `(RN-001)`, `(RN-002)`, etc. é exposta diretamente no balão de erro visual do usuário.

### 4.3 Solução Arquitetural Recomendada
Criar um utilitário centralizado de higienização de mensagens de erro: `src/utils/friendlyError.js` (ou integrado a `services/api.js`):
```javascript
/**
 * Traduz e higieniza qualquer mensagem de erro para o usuário final,
 * garantindo que códigos técnicos de regras de negócio (ex: RN-001, RN-002)
 * nunca sejam expostos em formulários e balões visuais.
 * 
 * @param {string|Error|Object} errorOrMessage
 * @returns {string} Mensagem amigável em português claro.
 */
export function toFriendlyErrorMessage(errorOrMessage) {
  if (!errorOrMessage) return 'Ocorreu um imprevisto. Por favor, tente novamente.';
  
  let raw = typeof errorOrMessage === 'string'
    ? errorOrMessage
    : (errorOrMessage.message || '');

  // Remove padrões técnicos como '(RN-001)', '[RN-002]', 'RN-012', etc.
  let cleaned = raw.replace(/\s*[\(\[]?RN-\d+[\)\]]?\.?/gi, '').trim();

  // Dicionário de fallback humanizado para mensagens conhecidas
  const dictionary = {
    'Email already registered': 'Este endereço de e-mail já está sendo utilizado.',
    'Username already in use': 'Este nome de usuário já está em uso. Escolha outro.',
    'Invalid credentials': 'E-mail ou senha incorretos.',
  };

  return dictionary[cleaned] || cleaned || 'Não foi possível concluir a ação no momento.';
}
```
**Regra de Aplicação:** Toda chamada `setError(...)` ou `setErrorMessage(...)` deve obrigatoriamente envolver o erro com `toFriendlyErrorMessage(...)`.

---

## 5. Auditoria dos Alvos de Exportação Dupla (Frontend Sync)

A Diretriz de Exportação do Frontend estipula a sincronização imediata de `frontend/` com duas pastas no Desktop do usuário:
1. `C:\Users\Milton\Desktop\frontend` (Repositório Git compartilhado `BookWorms_front`)
2. `C:\Users\Milton\Desktop\BookWorms-Frontend` (Pasta de backup/distribuição)

### 5.1 Verificação de Existência e Git Status
- Ambos os caminhos existem fisicamente no sistema de arquivos Windows.
- Ambos são repositórios Git configurados com remote:
  `origin  https://github.com/MiltonhBustos/BookWorms_front.git`
  na branch `main`.

### 5.2 Análise de Paridade de Arquivos
- **Código-Fonte (`src/`):**
  - Total de arquivos: **30 arquivos**.
  - Comparação de SHA-256: **0 diferenças detectadas**. Todos os arquivos de componentes, páginas, estilos e serviços são 100% idênticos byte a byte entre `BookWorms_local_Anti\frontend\src`, `Desktop\frontend\src` e `Desktop\BookWorms-Frontend\src`.
- **Assets Públicos (`public/`):**
  - Total de imagens/arquivos: **25 arquivos**.
  - Comparação de SHA-256: **0 diferenças detectadas**.
- **Arquivos Raiz do Frontend:**
  - `index.html`: Hashes idênticos nos 3 locais (`49E1122C...`).
  - `package.json`: Hashes idênticos nos 3 locais (`4C2597B3...`).
  - `package-lock.json`: Hashes idênticos nos 3 locais (`FFFF9B83...`).
  - `vite.config.js`:
    - Local: `port: 3000`
    - `Desktop\BookWorms-Frontend`: `port: 3000`
    - `Desktop\frontend`: `port: 5173` ⚠️ (Discrepância pontual na porta do Vite). Deve ser mantido em `port: 3000` para alinhamento com os scripts batch.

### 5.3 Protocolo de Sincronização
Para a fase de implementação, o script ou comando de sincronização deverá copiar os arquivos alterados em `frontend/` para os dois alvos utilizando PowerShell ou `robocopy`, preservando `.git` e excluindo `node_modules`:
```powershell
robocopy "c:\Users\Milton\Desktop\BookWorms_local_Anti\frontend" "C:\Users\Milton\Desktop\frontend" /E /XD node_modules .git /XO /FFT
robocopy "c:\Users\Milton\Desktop\BookWorms_local_Anti\frontend" "C:\Users\Milton\Desktop\BookWorms-Frontend" /E /XD node_modules .git /XO /FFT
```

---

## 6. Auditoria dos Scripts de Inicialização Windows (`.bat`)

Foram inspecionados os arquivos:
- `c:\Users\Milton\Desktop\BookWorms_local_Anti\iniciar_bookworms.bat`
- `c:\Users\Milton\Desktop\BookWorms_local_Anti\inicializador.bat`

### 6.1 Conformidade Técnica
1. **Identidade de Conteúdo:** Ambos os arquivos possuem o mesmo hash SHA-256 (`DEAB1FE39F49054011C64311DAFF4C1832A3E82867D2F5A71A3870F3C3B3CDBF`) e tamanho exato de 2.654 bytes.
2. **Terminações de Linha (CRLF vs LF):**
   - Contagem de `CR` (0x0D): exatamente **63**.
   - Contagem de `LF` (0x0A): exatamente **63**.
   - Total de linhas: 64 linhas.
   - **Zero LFs órfãos**. Totalmente compatível com o interpretador nativo `cmd.exe` do Windows.
3. **Codificação:** UTF-8 sem BOM, contendo a instrução `chcp 65001 > nul` na linha 2.
4. **Sintaxe e Execução:**
   - O script executa `start "BookWorms Backend API (Porta 3001)" cmd /k "node server.js"` na pasta `backend/`.
   - Executa `start "BookWorms Frontend Web (Porta 3000)" cmd /k "npm run dev"` na pasta `frontend/`.
   - Aplica delays confiáveis via `ping -n X 127.0.0.1 > nul`.
   - Abre o navegador padrão em `http://localhost:3000`.

### 6.2 Observação Operacional Importante
No workspace principal `BookWorms_local_Anti`, as pastas `backend/` e `frontend/` são irmãs e estão na raiz, permitindo que `%~dp0backend` e `%~dp0frontend` funcionem perfeitamente.  
Entretanto, cópias desse `.bat` existem dentro de `C:\Users\Milton\Desktop\frontend` e `C:\Users\Milton\Desktop\BookWorms-Frontend`, onde **não há pasta backend/**. A equipe deve ser instruída a executar o lançador sempre a partir da raiz do projeto `BookWorms_local_Anti`.

### 6.3 Atualização Recomendada nos Scripts
O banner dos dois arquivos `.bat` atualmente cita apenas os módulos `(UC 001 AO UC 010)`. Na fase de implementação, o banner deve ser atualizado para incluir:
```batch
echo  - UC 011: Interagir com Comentarios (Criar, Curtir, Denunciar e Filtrar)
echo  - UC 012: Gerenciar Notificacoes (Lembretes de Leitura e Preferencias)
echo  - UC 013: Interagir com Usuarios (Seguir, Bloquear, Denunciar e Perfil Publico)
echo  - UC 014: Interagir com Estatisticas (Dashboard de Leitura, Filtros e Compartilhamento)
```

---

## 7. Próximos Passos Recomendados para Implementação

1. **Camada de Rede (`frontend/src/services/api.js`):**
   - Adicionar os objetos `commentService`, `notificationService`, `userInteractionService` e `statisticsService`.
   - Incluir a função `toFriendlyErrorMessage()`.
2. **Camada de Estado (`frontend/src/context/AppContext.jsx`):**
   - Adicionar estados para notificações (`notifications`, `unreadNotificationsCount`), dados do perfil consultado e métodos correspondentes.
3. **Componentes e Páginas de Tela:**
   - Estender `src/components/Feed.jsx` com o bloco expansível de comentários e ações de curtir/denunciar.
   - Adicionar o ícone de sino e dropdown em `src/components/Topbar.jsx`.
   - Criar `src/pages/PerfilUsuarioPage.jsx` e `src/pages/EstatisticasPage.jsx`.
   - Corrigir o atalho de Estatísticas em `src/components/SidebarLeft.jsx`.
   - Atualizar `src/App.jsx` com as novas rotas (`perfil-usuario`, `estatisticas`).
4. **Sincronização e Launcher:**
   - Propagar as alterações para `C:\Users\Milton\Desktop\frontend` e `C:\Users\Milton\Desktop\BookWorms-Frontend`.
   - Atualizar os banners em `iniciar_bookworms.bat` e `inicializador.bat`.
