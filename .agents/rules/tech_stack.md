---
trigger: always_on
description: Diretriz tecnológica mandatória para a stack do projeto BookWorms (React, CSS, JS no Frontend; NestJS, TypeScript no Backend; PostgreSQL no Banco).
---

# 📐 Diretriz Arquitetural e Tecnológica Mandatória (Tech Stack Mandate)

Esta diretriz é **mandatória e inegociável** para todos os subagentes e membros da squad de desenvolvimento do projeto **BookWorms**. Nenhuma tecnologia externa fora deste escopo deve ser adotada sem deliberação formal.

---

## 1. Stack Oficial e Exclusiva

| Camada / Componente | Tecnologia Homologada | Diretrizes de Implementação |
| :--- | :--- | :--- |
| **Frontend** | **React** (com **JavaScript** e **CSS**) | Componentização modular, CSS puro/módulos mantendo a identidade visual do BookWorms (verde/rosa), consumo de APIs REST, controle de estado sem dependências excessivas. |
| **Backend** | **NestJS** (com **TypeScript**) | Arquitetura Hexagonal (Ports & Adapters), injeção de dependência nativa do Nest, princípios SOLID, tipagem estrita (`strict: true`), separação entre Casos de Uso (Ports) e Controllers (Inbound Adapters). |
| **Banco de Dados** | **PostgreSQL** | Modelagem relacional normalizada, integridade referencial, ORM compatível com NestJS (TypeORM ou Prisma) atuando como Outbound Adapter isolado do domínio. |
| **Qualidade & Testes** | **Jest / Supertest** | TDD rigoroso (Red-Green-Refactor) no Backend com NestJS; React Testing Library no Frontend. |

---

## 2. Regras de Arquitetura Hexagonal com NestJS & TypeScript

Para garantir conformidade com as regras de **POO** e **Arquitetura Hexagonal**:

1. **Núcleo de Domínio Puro (`src/domain/`):**
   - Classes de domínio e Value Objects em TypeScript puro.
   - **Zero decorators do NestJS ou ORM dentro das entidades de domínio** (sem `@Entity()`, `@Column()`, etc. no Core).
   - Métodos com regras de negócio e validação de invariantes (não criar modelos anêmicos).

2. **Portas de Entrada & Saída (`src/domain/ports/`):**
   - **Inbound Ports:** Interfaces abstratas TypeScript dos Casos de Uso (ex.: `ICreateClubUseCase`, `ILogReadingUseCase`).
   - **Outbound Ports:** Interfaces abstratas dos Repositórios e Serviços externos (ex.: `IClubRepositoryPort`, `IUserRepositoryPort`).

3. **Adaptadores Concretos (`src/adapters/` ou `src/infrastructure/`):**
   - **Inbound Adapters:** Controllers do NestJS (`@Controller()`, `@Post()`, `@Get()`) injetando as portas de entrada.
   - **Outbound Adapters:** Repositórios PostgreSQL (implementando as interfaces das portas e mapeando para o ORM).

---

## 3. Regras de Frontend (React + JS + CSS)

1. **Migração do Protótipo Atual:**
   - O protótipo estático atual (`index.html`, `home.html`, etc.) servirá de referência de design e estilo (`style.css`, `style_home.css`).
   - Os componentes React devem ser criados em JavaScript (`.jsx` / `.js`) e estilizados com CSS correspondente, preservando os componentes: Topbar, Sidebar, Feed, Cards de Livros, Modais de Post e Formulários.

2. **Comunicação com o Backend:**
   - Serviços de API centralizados (usando `fetch` ou `axios`) apontando para as rotas REST do backend NestJS.

---

## 4. Rito dos Subagentes perante a Diretriz

- O **`tech-lead`** e o **`squad-architect`** devem rejeitar qualquer proposta arquitetural que use stacks diferentes (ex.: Python, Java, PHP, Vue, Mongo).
- O **`senior-development`** e o **`mid-development`** implementarão o backend estritamente em NestJS com TypeScript e o frontend em React + JS + CSS.
- O **`code-reviewer`** e o **`quality-auditor`** bloquearão Pull Requests com tipagem frouxa no TypeScript (`any` desnecessário) ou violações de separação entre entidade e ORM PostgreSQL.

---

## 5. Sincronização Mandatória de Exportação do Frontend

Sempre que qualquer alteração for realizada no frontend da aplicação (`frontend/`), os arquivos modificados (código-fonte `src/`, `public/`, `dist/` e arquivos de configuração) **devem ser imediatamente sincronizados** com as duas pastas de exportação localizadas no Desktop para viabilizar o trabalho colaborativo da equipe:
1. `C:\Users\Milton\Desktop\frontend` (repositório Git compartilhado `BookWorms_front`)
2. `C:\Users\Milton\Desktop\BookWorms-Frontend` (pasta de backup/distribuição)
