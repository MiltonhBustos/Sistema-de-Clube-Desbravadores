# Mapa de Organização da Pasta de Especialidades

> **Desbravador:** Milton  
> **Status da Faixa:** 80 na Faixa (70 no SGC e 10 Pendentes no SGC) &bull; 5 Metas Separadas &bull; 6 Mestrados Conquistados &bull; 6 Classes Regulares e Avançadas Investidas  
> **Arquitetura:** Full Stack Multiusuário v3.0 (Node.js REST API + Banco Relacional SQLite Nativo + Frontend SPA Desktop/Mobile + Túnel HTTPS Público)  
> **Última Atualização:** Novembro de 2026

---

## Como Executar e Apresentar Rapidamente

| Objetivo | O que fazer / Onde Clicar | Descrição |
| :--- | :--- | :--- |
| **Iniciar o Sistema Completo** | Dê 2 cliques em **[INICIAR_SISTEMA.bat](INICIAR_SISTEMA.bat)** | Valida o Node.js v22+, inicia a API REST, conecta o banco SQLite e abre o painel no navegador automaticamente. |
| **Abrir o Site no Celular (4G/5G ou qualquer Wi-Fi)** | Dê 2 cliques em **[INICIAR_NO_CELULAR.bat](INICIAR_NO_CELULAR.bat)** | Inicia o servidor local, cria um túnel HTTPS público via `bin/cloudflared.exe` (com fallback SSH `localhost.run`) e abre `/qrcode` com QR Code offline para acesso pelo celular via 4G, 5G ou qualquer Wi-Fi (além de fallback para rede Wi-Fi local). |
| **Ver a Arquitetura de Software** | Abrir **[ARQUITETURA_DO_SISTEMA.md](ARQUITETURA_DO_SISTEMA.md)** | Especificação de engenharia v3.0 para apresentação acadêmica (ADS), DER com 9 tabelas, segurança, túnel público, testes e endpoints REST. |
| **Abrir a Planilha Visual** | Abrir **[01_PLANILHAS_E_CONTROLE/PLANILHA_ESPECIALIDADES.html](01_PLANILHAS_E_CONTROLE/PLANILHA_ESPECIALIDADES.html)** | Visualização tabular responsiva das 80 especialidades na faixa (ordem alfabética A-Z) e 5 metas separadas (acessível também em `/planilha` para a conta proprietária). |
| **Entregar Requerimento à Secretaria** | Abrir **[03_SECRETARIA_E_SGC/REQUERIMENTO_SECRETARIA_SGC.html](03_SECRETARIA_E_SGC/REQUERIMENTO_SECRETARIA_SGC.html)** | Folha oficial formatada pronta para imprimir em papel ou salvar em PDF (`Ctrl + P`), acessível também em `/requerimento` para a conta proprietária. |

---

## Estrutura Detalhada das Pastas

### Pasta `database/` (Camada de Persistência Relacional Multiusuário)
Módulo de banco de dados relacional ACID sem dependências externas (`node:sqlite` nativo em modo WAL), estruturado em **9 tabelas normalizadas**: `usuarios`, `sessoes`, `areas`, `catalogo_especialidades`, `usuario_especialidades`, `classes`, `classe_requisitos`, `usuario_classes` e `usuario_requisitos`.
* **`especialidades.sqlite`**: Arquivo binário do banco de dados relacional (protegido contra download HTTP externo).
* **`database.js`**: Camada DAO multiusuário (`database/database.js`) com isolamento por `usuario_id`, validação de domínio, transações atômicas em lote, cálculo dinâmico de mestrados, classes e Cartão Virtual.
* **`auth.js`**: Módulo criptográfico nativo (`database/auth.js`) com `scrypt`, comparação em tempo constante (`timingSafeEqual`) e hash SHA-256 para tokens de sessão.
* **`catalogoDSA.js`**: Catálogo oficial (`database/catalogoDSA.js`) com 10 Áreas Oficiais, Divisões Temáticas, 254 especialidades da DSA e definições dos 12 Mestrados.
* **`classesDSA.js`**: Currículo oficial (`database/classesDSA.js`) das 7 Classes Regulares e Avançadas com seus 157 requisitos oficiais.
* **`seedData.js`**: Carga inicial canônica (`database/seedData.js`) da conta proprietária (`milton`: 80 especialidades na faixa, 5 metas separadas e 6 classes regulares e avançadas investidas).

---

### Pasta `bin/` (Túnel Público HTTPS)
* **`cloudflared.exe`**: Executável local do Cloudflare Tunnel (`bin/cloudflared.exe`) utilizado por `servidor.js` para gerar links públicos HTTPS acessíveis por 4G, 5G ou qualquer rede Wi-Fi sem exigir mesma rede local.

---

### Pasta `tests/` (Qualidade e Verificação Automatizada)
Suíte automatizada executável via `node --test tests/*.test.js` contra banco SQLite temporário isolado (preservando integralmente o banco de dados real), cobrindo autenticação, segurança HTTP, regras de domínio, isolamento multiusuário, auditoria visual mobile/desktop (CDP) e consistência documental.

---

### Pasta `01_PLANILHAS_E_CONTROLE/`
Relatórios tabulares, planilhas e auditorias:
* **`CONTROLE_DE_ESPECIALIDADES.md`**: Relatório executivo completo em Markdown com diagnósticos e auditorias.
* **`PLANILHA_ESPECIALIDADES.html`**: Planilha visual navegável responsiva com filtros, cartões de status e botão de exportação CSV.
* **`PLANILHA_ESPECIALIDADES.csv`**: Arquivo universal em formato CSV (UTF-8 com BOM e ponto-e-vírgula) para abrir direto no Microsoft Excel ou Google Planilhas.

---

### Pasta `02_CADERNOS_MANUSCRITOS/`
Respostas oficiais completas em formato **Microsoft Word (.docx)** para facilitar visualização, edição e cópia manuscrita:
* **`CS-031_HABILIDADES_EM_MATEMATICA_I.docx`** (Nível Médio - Sistema decimal, 4 operações, expressões e potências)
* **`CS-032_HABILIDADES_EM_MATEMATICA_II.docx`** (Nível Médio - Polígonos, triângulos, perímetro, área e conversões SI)
* **`CS-033_HABILIDADES_EM_MATEMATICA_III.docx`** (Nível Médio - Conjuntos numéricos, frações e equações de 1º grau)
* **`CS-034_HABILIDADES_EM_MATEMATICA_IV.docx`** (Nível Médio - 5 matemáticos, Pitágoras e equações de 2º grau - Bhaskara)
* **`CS-043_ZOONOSES.docx`** (Nível Médio - 7ª de Saúde: Desbloqueia o Mestrado em Saúde)
* **`DIRETRIZES_DE_RESPOSTA.docx`**: Diretrizes oficiais da DSA para respostas e manuscritos.
* `_fontes_markdown/`: Arquivos-fonte originais preservados como backup.

---

### Pasta `03_SECRETARIA_E_SGC/`
Documentos formais para regularizar as 10 especialidades da faixa que não constam no sistema oficial da igreja:
* **`REQUERIMENTO_SECRETARIA_SGC.html`**: Formulário timbrado responsivo pronto para imprimir (`Ctrl + P`) e assinar.
* **`REQUERIMENTO_SECRETARIA_SGC.md`**: Versão em texto puro para copiar e colar no WhatsApp ou enviar por e-mail à diretoria/secretaria.

---

### Pasta `04_MODELOS_E_ANEXOS/`
* **`MODELO BASE DE ESPECIALIDADES.docx`**: Arquivo Word com o modelo base de capa e formatação original.

---

### Arquivos na Raiz do Projeto
* **`index.html`** / **`PAINEL_VISUAL.html`**: Aplicação Web SPA responsiva (desktop e mobile), acessível (WCAG AA), livre de emojis e integrada à API REST.
* **`ARQUITETURA_DO_SISTEMA.md`**: Especificação técnica v3.0 e guia de apresentação de ADS.
* **`servidor.js`**: Servidor HTTP RESTful em Node.js com autenticação, segurança, túnel HTTPS público e geração de QR Code SVG offline (`/qrcode`).
* **`INICIAR_SISTEMA.bat`**: Script de inicialização completa no computador local (verifica Node.js >= 22 e abre o navegador).
* **`INICIAR_NO_CELULAR.bat`**: Script executável para acesso móvel via túnel HTTPS público (4G, 5G ou qualquer Wi-Fi) e tela de QR Code (`/qrcode`).
* **`PLANILHA_ESPECIALIDADES.csv`**: Cópia CSV de consulta rápida na raiz (bloqueada contra download direto via HTTP).
