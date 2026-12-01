# Arquitetura de Software e Engenharia do Sistema (v3.0)
## Plataforma Multiusuário de Especialidades, Classes e Cartão Virtual do Clube de Desbravadores

> **Autor:** Milton  
> **Curso:** Análise e Desenvolvimento de Sistemas (ADS) - 5º Semestre  
> **Versão:** 3.0.0 (Multiusuário, Criptografia Nativa `scrypt`, Catálogo em Lote, Cartão Virtual e Túnel HTTPS Público)  
> **Runtime:** Node.js v22+ (testado em Node.js v24 sem dependências externas)  
> **Banco de Dados:** SQLite 3 Relacional Nativo (`node:sqlite` / `WAL Mode`)  

---

## 1. Visão Geral da Plataforma

A plataforma é um **Sistema Multiusuário completo para Clubes de Desbravadores**, permitindo que cada membro do clube possua sua própria conta protegida por login e senha, gerencie seu repertório de especialidades com seleção múltipla em lote (mantendo **Faixa** e **Metas** estritamente separadas), acompanhe todos os requisitos de Classes Regulares e Avançadas e emita seu **Cartão Virtual Individual** pronto para impressão em PDF, tanto no computador quanto no celular (4G, 5G ou qualquer rede Wi-Fi).

### Principais Pilares de Engenharia:
1. **Autenticação Criptografada e Sessões Seguras Sem Dependências Externas:** Senhas derivadas com `crypto.scryptSync` + salt aleatório de 128 bits por usuário e verificação em tempo constante (`crypto.timingSafeEqual`, incluindo proteção contra enumeração de usuários por tempo de resposta). Tokens de sessão opacos de 256 bits são armazenados como digest SHA-256 na tabela `sessoes` e trafegados em cookies `HttpOnly; SameSite=Lax` (com flag `Secure` automática em HTTPS). A alteração de senha revoga imediatamente todas as sessões ativas do usuário.
2. **Isolamento Estrito de Dados por Desbravador (Row-Level Security):** Todas as tabelas de domínio individual (`usuario_especialidades`, `usuario_classes`, `usuario_requisitos`) exigem chave estrangeira `usuario_id`. Todas as consultas e mutações SQL filtram obrigatoriamente pelo identificador extraído da sessão autenticada (`sessoes`), impedindo leitura ou modificação cruzada entre perfis. Documentos pessoais legados (`/planilha`, `/requerimento`) exigem autenticação e pertencem exclusivamente à conta proprietária (`milton`).
3. **Defesa em Profundidade HTTP:** Cabeçalhos de segurança (`Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`), limitação de taxa (*rate limiting*) em autenticação e troca de senha, validação de cabeçalho `Origin` em requisições mutadoras, proteção contra *path traversal*, bypass com barra invertida (`%5C`), arquivos ocultos (`.` / `.agents`), extensões sensíveis (`.sqlite*`, `.js`, `.bat`, `.exe`, `.md`, `.csv`) e neutralização de injeção de fórmulas em exportações CSV (UTF-8 com BOM).
4. **Catálogo Oficial de Especialidades em Lote:** Base pré-carregada com **254 especialidades oficiais da DSA** organizadas pelas **10 Áreas Oficiais** (*ADRA, Artes e Habilidades Manuais, Atividades Agrícolas, Atividades Domésticas, Atividades Missionárias, Atividades Profissionais, Atividades Recreativas, Ciência e Saúde, Ensinos Bíblicos* e *Estudo da Natureza*) e subdivididas em **Divisões Temáticas**, com motor dinâmico para avaliação dos **12 Mestrados da DSA** e cadastro em lote em transação atômica (`BEGIN IMMEDIATE ... COMMIT`).
5. **Currículo Oficial de Classes e Cartão Virtual:** Implementação integral das **7 Classes** (*Amigo, Companheiro, Pesquisador, Pioneiro, Excursionista, Guia* e *Líder*) e suas respectivas **Classes Avançadas**, somando **157 requisitos oficiais**, com assinatura por requisito, registro de investidura e geração de Cartão Virtual pronto para impressão/PDF.
6. **Acesso Móvel de Qualquer Internet (4G/5G/Wi-Fi) e QR Code Offline:** O servidor inicia automaticamente um túnel HTTPS público via `bin/cloudflared.exe` (**Cloudflare Tunnel**), com fallback automático para túnel SSH reverso (**`localhost.run`**) em caso de falha ou ausência do binário. A página `/qrcode` gera o código QR em **SVG 100% offline** (ISO/IEC 18004 ECC-M embutido, sem depender de serviços externos) e realiza fallback automático para o link da rede Wi-Fi local quando o túnel está desativado ou indisponível.

---

## 2. Modelo de Entidade-Relacionamento (9 Tabelas SQLite - v3.0)

O esquema físico em `database/especialidades.sqlite` é composto por exatamente **9 tabelas relacionais normalizadas**: `usuarios`, `sessoes`, `areas`, `catalogo_especialidades`, `usuario_especialidades`, `classes`, `classe_requisitos`, `usuario_classes` e `usuario_requisitos`.

```mermaid
erDiagram
    USUARIOS ||--o{ SESSOES : "autentica (1:N)"
    USUARIOS ||--o{ USUARIO_ESPECIALIDADES : "possui (1:N)"
    USUARIOS ||--o{ USUARIO_CLASSES : "investe (1:N)"
    USUARIOS ||--o{ USUARIO_REQUISITOS : "cumpre (1:N)"
    AREAS ||--o{ CATALOGO_ESPECIALIDADES : "agrupa (1:N)"
    AREAS ||--o{ USUARIO_ESPECIALIDADES : "classifica (1:N)"
    CATALOGO_ESPECIALIDADES ||--o{ USUARIO_ESPECIALIDADES : "referencia (1:N)"
    CLASSES ||--o{ CLASSE_REQUISITOS : "contem (1:N)"
    CLASSES ||--o{ USUARIO_CLASSES : "registra (1:N)"
    CLASSE_REQUISITOS ||--o{ USUARIO_REQUISITOS : "avalia (1:N)"
```

---

## 3. Endpoints da API RESTful e Rotas de Páginas

### 3.1. Endpoints REST (`/api/*`)

| Método | Rota | Acesso | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/tunel` | Público | Retorna status do túnel HTTPS público (`ativo`, `status`, `url`, `provedor`, `erro`) e `url_local` da rede Wi-Fi. |
| `POST` | `/api/tunel/reconectar` | Público | Solicita reconexão do túnel público (restrito ao `localhost` direto do hospedeiro e protegido por rate limit). |
| `POST` | `/api/auth/registrar` | Público | Cria nova conta de desbravador com hash `scrypt` e inicia sessão via cookie `HttpOnly`. |
| `POST` | `/api/auth/login` | Público | Valida credenciais (case-insensitive) e emite token de sessão de 256 bits + Cookie `HttpOnly`. |
| `POST` | `/api/auth/logout` | Autenticado | Revoga imediatamente a sessão ativa no banco SQLite e remove o cookie. |
| `GET` | `/api/auth/sessao` | Público | Verifica estado de autenticação e retorna dados sanitizados da sessão atual. |
| `PUT` | `/api/perfil` | Autenticado | Atualiza nome completo, clube, unidade, cargo, data de nascimento e código SGC do usuário autenticado. |
| `POST` | `/api/perfil/senha` | Autenticado | Altera a senha mediante validação da senha atual e revoga todas as sessões ativas do usuário. |
| `GET` | `/api/estatisticas` | Autenticado | Retorna KPIs individuais (Faixa, Homologadas SGC, Pendentes SGC, Metas separadas, Mestrados e Classes investidas). |
| `GET` | `/api/areas` | Autenticado | Lista as 10 Áreas Oficiais da DSA com contagem individual da faixa e total no catálogo. |
| `GET` | `/api/catalogo` | Autenticado | Lista as 254 especialidades por áreas e divisões com filtros e sinalização de posse do usuário. |
| `POST` | `/api/especialidades/lote` | Autenticado | Cadastra ou promove múltiplas especialidades do catálogo em uma única transação atômica. |
| `GET` | `/api/especialidades` | Autenticado | Lista especialidades individuais do usuário (filtros por `tipo`, `sgc`, `area`, `dificuldade` e `busca`). |
| `POST` | `/api/especialidades` | Autenticado | Cadastra uma especialidade avulsa no repertório do usuário (Faixa ou Meta isolada). |
| `GET/PUT/DELETE` | `/api/especialidades/:id` | Autenticado | Consulta, edita ou exclui uma especialidade individual pertencente ao usuário logado. |
| `POST` | `/api/especialidades/:id/homologar` | Autenticado | Alterna o status de homologação SGC de uma especialidade da faixa (rejeita metas). |
| `POST` | `/api/especialidades/:id/concluir-meta` | Autenticado | Promove uma meta ativa para a faixa e detecta automaticamente novos mestrados desbloqueados. |
| `GET` | `/api/mestrados` | Autenticado | Motor dinâmico que avalia os 12 Mestrados da DSA exclusivamente sobre a faixa do usuário. |
| `GET` | `/api/classes` | Autenticado | Resumo percentual e status de investidura das 7 Classes Regulares e Avançadas. |
| `GET` | `/api/classes/:codigo` | Autenticado | Lista seções, requisitos (157 no currículo total) e investidura da classe selecionada por código ou ID. |
| `POST` | `/api/classes/requisitos/:id` | Autenticado | Marca/desmarca requisito individual e grava assinatura/data de conclusão. |
| `POST` | `/api/classes/:id/lote` | Autenticado | Conclui seção/classe em lote e grava investidura regular/avançada no Cartão Virtual. |
| `GET` | `/api/cartao-virtual` | Autenticado | Consolida perfil, classes, requisitos assinados, mestrados e faixa para renderização/impressão do Cartão Virtual. |
| `GET` | `/api/exportar/csv` | Autenticado | Exporta planilha CSV (UTF-8 com BOM) individual separando Faixa e Metas, com proteção contra *CSV formula injection*. |
| `POST` | `/api/reset` | Autenticado | Restaura o repertório de especialidades apenas da conta autenticada. |

### 3.2. Rotas de Páginas HTML

| Rota | Acesso | Destino |
| :--- | :--- | :--- |
| `/` e `/painel` | Público (SPA com tela de login) | `index.html` (espelhado byte-a-byte em `PAINEL_VISUAL.html`) |
| `/qrcode` | Público | Página mobile-friendly com QR Code SVG offline, link público HTTPS e fallback Wi-Fi local |
| `/planilha` | Autenticado (somente conta proprietária `milton`) | `01_PLANILHAS_E_CONTROLE/PLANILHA_ESPECIALIDADES.html` |
| `/requerimento` | Autenticado (somente conta proprietária `milton`) | `03_SECRETARIA_E_SGC/REQUERIMENTO_SECRETARIA_SGC.html` |

---

## 4. Execução, Flags CLI, Variáveis de Ambiente e Testes Automatizados

### 4.1. Flags de Linha de Comando (`servidor.js`)
* `--open`: Inicia o servidor e abre automaticamente `http://localhost:<porta>/` no navegador padrão (utilizado por `INICIAR_SISTEMA.bat`).
* `--open-qr`: Inicia o servidor, ativa o túnel HTTPS público e abre automaticamente `/qrcode` (utilizado por `INICIAR_NO_CELULAR.bat`).
* `--no-tunnel`: Desativa a inicialização do túnel público (`cloudflared` / `localhost.run`), mantendo o servidor exclusivamente em modo local/testes.

### 4.2. Variáveis de Ambiente Suportadas
* `PORT`: Porta HTTP de escuta (padrão `8080`; aceita `0` para porta efêmera automática em testes).
* `DB_PATH`: Caminho do arquivo SQLite (padrão `database/especialidades.sqlite`; permite banco isolado em diretório temporário durante testes).
* `DISABLE_PORT_KILL`: Quando definido como `1`, desativa a liberação automática de processos na porta alvo no Windows.
* `TUNNEL_TIMEOUT_MS`: Tempo limite (ms) para conexão do túnel público antes do fallback (padrão `15000`).
* `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS`: Limite máximo de tentativas e janela (ms) para proteção contra força bruta.

### 4.3. Suíte de Testes Automatizados (`tests/`)
A suíte de testes cobre testes funcionais, de segurança HTTP/autenticação, isolamento multiusuário, auditoria visual mobile/desktop via Headless Chrome/Edge CDP e consistência de documentação, sempre executando contra um banco SQLite temporário isolado (sem tocar o banco de produção):

```bash
node --test tests/*.test.js
```

---

## 5. Estrutura do Projeto

```text
ESPECIALIDADES/
├── bin/
│   └── cloudflared.exe               # Binário local do Cloudflare Quick Tunnel (HTTPS público)
├── database/
│   ├── auth.js                       # Criptografia nativa scrypt, timingSafeEqual e SHA-256 de sessão
│   ├── catalogoDSA.js                # 10 Áreas, Divisões, 254 Especialidades e regras de 12 Mestrados
│   ├── classesDSA.js                 # 7 Classes Regulares, Classes Avançadas e 157 Requisitos oficiais
│   ├── seedData.js                   # Carga auditada da conta inicial (Milton: 80 Faixa + 5 Metas)
│   ├── database.js                   # Camada DAO multiusuário com 9 tabelas e isolamento por usuario_id
│   └── especialidades.sqlite         # Banco relacional físico (bloqueado contra acesso HTTP externo)
├── tests/                            # Suíte automatizada (Tiers 1 a 4 + auditoria visual CDP)
├── servidor.js                       # Servidor HTTP, segurança, API REST, túnel HTTPS e QR Code offline
├── index.html                        # Aplicação Web SPA responsiva (desktop + mobile), WCAG AA e sem emojis
├── PAINEL_VISUAL.html                # Cópia sincronizada byte-a-byte de index.html
├── INICIAR_SISTEMA.bat               # Inicializador automático local (valida Node >= 22)
├── INICIAR_NO_CELULAR.bat            # Inicializador com túnel HTTPS público (4G/5G/Wi-Fi) e /qrcode
├── ARQUITETURA_DO_SISTEMA.md         # Especificação técnica e guia de engenharia (este documento)
└── MAPA_DA_PASTA.md                  # Índice geral de pastas e documentos do acervo
```
