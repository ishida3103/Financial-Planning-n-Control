# System Design — Financial Planning & Control

> **Estado em 2026-12-06:** o MVP local está **`Implementado`** (Fases 0 a 4 do PRD, commits `011ce3b` a `00f591c`, mais a revisão de qualidade da v1.1). As seções 9, 14, 18 e 20 descrevem o sistema como ele é. O que continua **`Planejado`** é a v1 com Supabase + Netlify (seções 13, 17 e 21).

---

## 1. Controle do documento

| Campo | Valor |
|---|---|
| Projeto | Financial Planning & Control |
| Versão | 1.1 |
| Status | MVP local implementado |
| Responsável técnico | Lucas Hiratsuka Ishida |
| Data | 2026-12-06 |
| Última atualização | 2026-12-06 |
| Documentos relacionados | [PRD.md](PRD.md) (v1.1); [DESIGN.md](DESIGN.md) e [PRODUCT.md](PRODUCT.md) (Impeccable) |

**Histórico de versões**

| Versão | Data | Autor | O que mudou |
|---|---|---|---|
| 1.0 | 2026-12-06 | Lucas Hiratsuka Ishida (com Claude) | Criação: stack, arquitetura do MVP local, modelo de dados, fluxos, ADRs, processo com agentes e roteiro de migração para Supabase + Netlify. |
| 1.1 | 2026-12-06 | Lucas Hiratsuka Ishida (com Claude) | MVP local construído (Fases 0–4). Estrutura real do projeto, estratégia de testes como está, APIs de cotação escolhidas (chamada direta do navegador, sem proxy), dívida técnica de design paga e perguntas em aberto respondidas. |

---

## 2. Visão geral da solução (System Overview) — obrigatória

O Financial Planning & Control é uma SPA em React (Vite + TypeScript) para gestão financeira pessoal e em grupo. No **MVP**, o app roda só no navegador: não há servidor, e os dados ficam no `localStorage`, atrás de uma **camada de repositórios** com contratos assíncronos. Na **v1**, essa camada ganha uma implementação para o **Supabase** (Postgres, Auth, Row Level Security) e o front é publicado no **Netlify**, com Netlify Functions como proxy das APIs de cotação e para tarefas agendadas. O estilo é um **monolito modular no front**, organizado por domínio, com toda a regra financeira num núcleo de domínio em TypeScript puro e testado. Motivo em uma frase: começar sem infraestrutura e trocar o armazenamento depois sem reescrever telas nem regras.

---

## 3. Objetivos de qualidade — obrigatória

Em ordem de prioridade. Quando dois entram em conflito, vale o de cima.

| # | Atributo | Cenário mensurável | RNF do PRD |
|---|---|---|---|
| 1 | Correção dos cálculos | Dado o empréstimo de R$ 10.000,00 a 1% a.m. em 12x Price, o cronograma gera 12 parcelas de R$ 888,49 e saldo final R$ 0,00; nenhum valor monetário é guardado como `float`. | RNF-02, RNF-09 |
| 2 | Portabilidade do armazenamento | Trocar `LocalStorage*Repository` por `Supabase*Repository` altera só a composição dos repositórios (`src/data/index.ts`) e nenhum arquivo em `src/features/` ou `src/domain/`. | RNF-10 |
| 3 | Durabilidade dos dados no MVP | Com o `localStorage` acima de 70% da cota estimada, o app mostra aviso; a exportação JSON reimporta 100% dos registros sem diferença. | RNF-04 |
| 4 | Desempenho | Com 10.000 lançamentos, a lista virtualizada e o dashboard renderizam em menos de 1 s; criar, editar e excluir respondem em menos de 200 ms. | RNF-01 |
| 5 | Acessibilidade | Auditoria automatizada (axe via Playwright) sem violações sérias ou críticas nas telas principais; navegação completa por teclado. | RNF-06 |

---

## 4. Restrições e premissas

**Restrições (não estão em discussão)**
- Front em **React com Vite** (decisão do autor).
- MVP **sem backend**, dados no **`localStorage`** do navegador (decisão do autor).
- Destino final: **Netlify** (front e funções) + **Supabase** (banco e autenticação). A ligação será feita depois, a pedido do autor (ver seção 21).
- Custo de infraestrutura próximo de zero; uma pessoa desenvolvendo com apoio de agentes.
- Interface em pt-BR, fuso America/Sao_Paulo; dados pessoais de convidados sujeitos à LGPD na v1.

**Premissas (podem mudar)**
- O volume de um usuário cabe no `localStorage` (alguns milhares de lançamentos por ano).
- As APIs de cotação escolhidas têm plano gratuito suficiente e aceitam chamadas do navegador ou via proxy.
- Desktop é o uso principal; o layout responde até 360 px, sem PWA no MVP.

---

## 5. Contexto e escopo — obrigatória

```mermaid
flowchart LR
  U["Lucas<br/>(usuário primário)"]
  M["Membros de grupo<br/>(perfis simulados no MVP)"]
  APP["Financial Planning & Control<br/>SPA React no navegador"]
  BR["API de cotações B3<br/>(brapi.dev, proposta)"]
  BCB["Banco Central<br/>SGS: CDI, Selic, IPCA · PTAX"]
  FX["API de câmbio<br/>(AwesomeAPI, proposta)"]
  CG["API de cripto<br/>(CoinGecko, proposta)"]
  INT["API de ações internacionais<br/>(A definir)"]
  BANK["Arquivos de extrato e fatura<br/>OFX · CSV · Excel"]

  U -->|"lança, importa, planeja (UI)"| APP
  M -->|"veem visão do grupo (UI)"| APP
  BANK -->|"upload de arquivo"| APP
  APP -->|"HTTPS GET tickers"| BR
  APP -->|"HTTPS GET séries"| BCB
  APP -->|"HTTPS GET pares de moedas"| FX
  APP -->|"HTTPS GET ids de cripto"| CG
  APP -->|"HTTPS GET tickers"| INT
```

Leitura: no MVP, o único sistema "nosso" é o app no navegador. Ele só **lê** dados públicos de mercado (enviando códigos de ativos e moedas, nunca dados financeiros do usuário) e recebe arquivos de extrato por upload. Não há integração com bancos.

**Atores e sistemas externos**

| Ator / sistema | Envia ao app | Recebe do app |
|---|---|---|
| Lucas | Lançamentos, arquivos, orçamentos, cenários | Saldos, relatórios, projeções |
| Membros de grupo | Lançamentos compartilhados | Visão consolidada e divisão |
| API de cotações B3 | Preço atual e histórico de ações, FIIs, ETFs, BDRs e Ibovespa | Lista de tickers |
| Banco Central (SGS, PTAX) | Séries de CDI, Selic, IPCA; câmbio oficial | Código da série e período |
| API de câmbio | Cotação de moedas | Pares de moedas |
| API de cripto | Cotação de criptoativos | Ids dos ativos |

**Interfaces externas**

| Sistema | Protocolo | Formato | Autenticação | Direção | Criticidade |
|---|---|---|---|---|---|
| brapi.dev (proposta) | HTTPS REST | JSON | Token (query ou header) | App → API | Média (há entrada manual) |
| BCB SGS | HTTPS REST | JSON | Nenhuma | App → API | Média |
| AwesomeAPI / PTAX (proposta) | HTTPS REST | JSON | Nenhuma (a confirmar) | App → API | Média |
| CoinGecko (proposta) | HTTPS REST | JSON | Chave opcional (a confirmar) | App → API | Baixa |
| Arquivos de banco | Upload local | OFX, CSV, XLSX | — | Usuário → App | Alta |

**Fora de escopo:** Open Finance, pagamentos, execução de ordens, recomendação de investimentos, imposto de renda, app nativo (ver PRD, seção 6).

---

## 6. Estratégia da solução — obrigatória

| Decisão | Objetivo de qualidade | ADR |
|---|---|---|
| SPA React + Vite, sem servidor no MVP | Restrição do autor; custo zero | ADR-01 |
| Toda leitura e escrita passa por **repositórios assíncronos** com contrato único; a implementação do MVP usa `localStorage` | Portabilidade (2) | ADR-02 |
| **Núcleo de domínio em TypeScript puro** (sem React, sem I/O) para faturas, amortização, rendimentos, divisão, recorrências e projeções | Correção (1) | ADR-03 |
| Dinheiro como **inteiro em menor unidade + código de moeda** (`Money`), conversão por cotação datada | Correção (1) | ADR-04 |
| **TanStack Query** como cache de servidor sobre os repositórios; estado de UI local (Zustand só para preferências e perfil ativo) | Portabilidade (2), desempenho (4) | ADR-05 |
| **Esquema de dados já relacional** (ids UUID, chaves estrangeiras, `owner_id`, `created_at`/`updated_at`), espelhando as tabelas do Postgres | Portabilidade (2) | ADR-06 |
| **Perfis simulados** no MVP, com o mesmo modelo de `profiles` e `group_members` da v1 | Portabilidade (2) | ADR-07 |
| Recorrências **materializadas sob demanda** e idempotentes (chave `recurrence_id + data`) | Correção (1) | ADR-08 |
| UI com **shadcn/ui + ReUI** (Data Grid, filtros) sobre Tailwind; gráficos com **Recharts** via shadcn charts | Acessibilidade (5), velocidade de entrega | ADR-09 |

---

## 7. Stack tecnológica (Tech Stack) — obrigatória

Versões instaladas na Fase 0 (2026-12-06): Vite 8, React 19, TypeScript 7 (sem `baseUrl`; só `paths`), Tailwind 4 (@tailwindcss/vite), shadcn CLI 4 (estilo base-nova, sobre Base UI), Recharts 3, TanStack Query 5, Zustand 5, Zod 4, React Router 8, Vitest + Testing Library, Playwright + axe, oxlint. Fonte: Inter Variable (@fontsource-variable/inter).

| Camada | Tecnologia | Por que foi escolhida | Alternativa considerada |
|---|---|---|---|
| Linguagem | TypeScript (modo `strict`) | Tipos para dinheiro, ids e contratos de repositório | JavaScript (sem segurança de tipos) |
| Build / dev server | Vite | Restrição do autor; dev server rápido; `server.proxy` resolve CORS das APIs no MVP | Next.js (exige servidor; desnecessário sem backend) |
| UI | React | Restrição do autor; ecossistema shadcn | — |
| Roteamento | React Router (modo SPA) | Padrão maduro; funciona estático no Netlify com redirect `/* /index.html 200` | TanStack Router (bom, mas menos familiar) |
| Componentes | shadcn/ui (Base UI) + ReUI (Data Grid, filtros, date picker, stepper) | Código copiado para o projeto; acessível; ReUI cobre tabelas de dados e filtros de dashboard (vault: shadcn ui, ReUI) | Untitled UI React (bom, mas kit Figma pago); MUI (visual menos autoral) |
| Estilo | Tailwind CSS + tokens CSS (cores por categoria, claro/escuro) | Base do shadcn; tokens definidos no `DESIGN.md` | CSS Modules |
| Animação | Motion (`motion/react`), com moderação; Animate UI quando útil | Microinterações do visual "amigável e colorido" (vault: Animate UI) | Sem animação |
| Gráficos | Recharts via shadcn charts | Integração com os tokens; bom para séries temporais e pizza/barra | ECharts (mais pesado), Visx (mais baixo nível) |
| Tabelas | TanStack Table (via ReUI Data Grid) + TanStack Virtual | Filtros, ordenação, virtualização para 10k linhas (RNF-01) | AG Grid (pesado, licença) |
| Formulários | React Hook Form + Zod | Validação única com os mesmos schemas do domínio | Formik |
| Dados assíncronos | TanStack Query | Cache, invalidação e estados de carregamento independem do armazenamento | SWR |
| Estado de UI | Zustand (perfil ativo, preferências) | Pequeno e simples | Context API (re-render excessivo) |
| Validação e schemas | Zod | Valida entrada, dados lidos do localStorage e backups | Yup, Valibot |
| Dinheiro | `Money` próprio (inteiros, `bigint` quando necessário) + `Intl.NumberFormat` | Sem dependência; controle de arredondamento | dinero.js |
| Datas | date-fns + `@date-fns/tz` | Funções puras, fuso America/Sao_Paulo | Day.js, Luxon |
| Importação | PapaParse (CSV), parser OFX próprio (SGML/XML simples), SheetJS (XLSX) | Formatos dos bancos prioritários | Serviços pagos de parsing |
| IDs | `crypto.randomUUID()` | UUID nativo, compatível com Postgres | nanoid |
| Testes unitários | Vitest + Testing Library | Integrado ao Vite | Jest |
| Testes E2E e acessibilidade | Playwright + `@axe-core/playwright` | Fluxos completos e auditoria AA; o Playwright MCP permite ao agente verificar a UI (vault: Playwright MCP) | Cypress |
| Qualidade | oxlint + `tsc -b` | Vem no template do Vite 8; rápido | ESLint + Prettier, Biome |
| Gerenciador de pacotes | npm | Já instalado com o Node; pnpm não está disponível na máquina | pnpm |
| Runtime | Node.js 20 LTS ou superior | Exigido pelo Playwright MCP e ferramentas atuais | — |
| Banco (v1) | Supabase (Postgres + Auth + RLS) | Destino definido pelo autor | — |
| Hospedagem (v1) | Netlify (estático + Functions + Scheduled Functions) | Destino definido pelo autor | — |

---

## 8. Visão de blocos de construção — obrigatória

### 8.1 Contêineres (C4 nível 2)

```mermaid
flowchart TB
  subgraph Browser["Navegador do usuário"]
    UI["UI (React + shadcn/ReUI)<br/>páginas e componentes"]
    Q["TanStack Query<br/>cache e invalidação"]
    D["Domínio (TS puro)<br/>faturas, amortização, divisão,<br/>recorrências, projeções, rendimento"]
    R["Repositórios (contratos assíncronos)"]
    LS[("localStorage<br/>chave fpc:v1:*")]
    MK["Serviço de mercado<br/>cotações + cache"]
  end
  EXT["APIs de mercado<br/>(via proxy do Vite no dev)"]

  UI -->|"hooks useQuery/useMutation"| Q
  UI -->|"chama funções puras"| D
  Q -->|"métodos async do repositório"| R
  R -->|"JSON validado por Zod"| LS
  Q -->|"busca cotações"| MK
  MK -->|"HTTPS JSON"| EXT
  MK -->|"cache de cotações"| R
```

Leitura: a UI nunca toca o `localStorage` direto. Ela calcula com o **domínio** e lê e grava pelos **repositórios**, sempre através do TanStack Query. Por isso, na v1, só a caixa "Repositórios" ganha uma nova implementação (Supabase) e "Serviço de mercado" passa a chamar Netlify Functions.

| Contêiner | Responsabilidade | Tecnologia | Interface exposta | Dependências |
|---|---|---|---|---|
| UI | Páginas, formulários, gráficos, tabelas | React, shadcn/ui, ReUI, Recharts | Rotas do React Router | Query, Domínio |
| Cache de dados | Busca, cache, invalidação e mutações otimistas | TanStack Query | Hooks por feature (`useTransactions`, …) | Repositórios, Mercado |
| Domínio | Regras e cálculos financeiros puros | TypeScript | Funções e tipos exportados de `src/domain` | Nenhuma |
| Repositórios | CRUD e consultas por entidade, com escopo do perfil ativo | TS + Zod; adaptador `localStorage` (MVP) / Supabase (v1) | Interfaces `*Repository` | Armazenamento |
| Serviço de mercado | Cotações, séries econômicas e câmbio, com cache e fallback manual | `fetch` + Zod | `MarketDataProvider` | APIs externas, Repositórios (cache) |

### 8.2 Componentes do contêiner Repositórios (C4 nível 3)

```mermaid
flowchart LR
  F["features/*/hooks"] -->|"usa"| C["data/index.ts<br/>(composição)"]
  C -->|"MVP"| LSA["LocalStorageAdapter<br/>implementa *Repository"]
  C -.->|"v1 (planejado)"| SBA["SupabaseAdapter<br/>implementa *Repository"]
  LSA -->|"lê e grava"| ST["storage.ts<br/>namespacing, versão, migrações, cota"]
  LSA -->|"valida"| Z["schemas Zod (domain)"]
  SBA -.->|"supabase-js"| PG[("Postgres + RLS")]
```

Componentes:
- **`data/contracts.ts`** — interfaces `AccountRepository`, `TransactionRepository`, etc. Todos os métodos retornam `Promise`, mesmo no localStorage, para que a troca por rede não mude assinaturas.
- **`data/local/storage.ts`** — guarda cada coleção numa chave `fpc:v1:<colecao>`, mantém `fpc:meta` com `schemaVersion`, roda migrações de versão ao abrir e mede o uso da cota.
- **`data/local/*Repository.ts`** — implementações por entidade; filtram sempre por `owner_id` do perfil ativo ou por grupos dos quais o perfil é membro (o mesmo que a RLS fará na v1).
- **`data/index.ts`** — escolhe a implementação por `VITE_DATA_BACKEND=local|supabase`.

### 8.3 Regras de dependência

- `src/domain` não importa nada de `src/data`, `src/features`, React ou APIs de navegador.
- `src/features/*` não importa `src/data/local` nem `src/data/supabase` diretamente; só `src/data` (contratos e composição).
- Uma feature não importa arquivos internos de outra feature; o que for compartilhado vai para `src/components`, `src/lib` ou `src/domain`.
- Acesso a `localStorage` só dentro de `src/data/local`.

---

## 9. Estrutura do projeto (Project Structure) — obrigatória

`Implementado`.

```text
financial-planning-n-control/
├── PRD.md · System-Design.md · PRODUCT.md · DESIGN.md
├── .impeccable/                # contrato de design, design.json (sidecar do DESIGN.md), config do detector
├── docs/superpowers/           # specs e planos do Superpowers
├── e2e/                        # Playwright: app, phase1–phase4 e mobile (Pixel 7), com axe
├── src/
│   ├── App.tsx · main.tsx      # Gate (boas-vindas ou rotas) e bootstrap
│   ├── index.css               # tokens (cores, --cat-*, --chart-*, raio) e regra de reduzir movimento
│   ├── app/                    # AppShell, nav.ts, ProfileSwitcher, StorageWarning, ui-state (mês ativo)
│   ├── components/             # page.tsx (PageHeader, Panel, Stat, Amount…), form.tsx,
│   │   │                       #   category-colors/-icon, chart-tokens.ts (cores de gráfico via var())
│   │   └── ui/                 # shadcn "base-nova" sobre Base UI (editável)
│   ├── domain/                 # regras puras + testes: money, dates, ledger (saldos, faturas),
│   │                           #   recurrence, debt (Price/SAC), fx, projection, investments,
│   │                           #   import (OFX/CSV), split, plan, schemas (Zod)
│   ├── data/                   # contracts.ts, index.ts (repositórios), hooks.ts (TanStack Query),
│   │                           #   session.ts, backup.ts, local/ (localStorage "fpc:v1:*")
│   ├── features/               # uma pasta por tela: dashboard, transactions (+ ImportPage), accounts,
│   │                           #   cards, recurrences, categories, budget, wishes (+ cenários), reports,
│   │                           #   investments (+ quotes.ts), goals, debts, groups, trips, settings,
│   │                           #   profiles, finance (useFinance, useRecurrenceSync)
│   ├── lib/                    # format.ts (moeda pt-BR), utils.ts (cn)
│   └── test/setup.ts           # Vitest + jsdom
└── (v1, planejado) netlify/functions/ · supabase/migrations/
```

Convenções: arquivos de componentes em `PascalCase.tsx`; hooks `useAlgo.ts`; testes unitários ao lado do arquivo (`*.test.ts`); organização por domínio em `features/`; `src/components/ui` é gerado pela CLI do shadcn e pode ser editado.

---

## 10. Modelo de dados

O modelo já é relacional para virar tabelas do Postgres sem mudança. Toda entidade tem `id` (UUID), `owner_id` (perfil), `created_at`, `updated_at`. Valores monetários: `amount_minor` (inteiro) + `currency` (ISO 4217).

```mermaid
erDiagram
  PROFILE ||--o{ ACCOUNT : possui
  PROFILE ||--o{ CATEGORY : possui
  PROFILE ||--o{ GROUP_MEMBER : participa
  GROUP ||--o{ GROUP_MEMBER : tem
  GROUP ||--o{ SHARE : recebe
  ACCOUNT ||--o{ TRANSACTION : movimenta
  CREDIT_CARD ||--o{ TRANSACTION : registra
  CREDIT_CARD ||--o{ INVOICE : gera
  INVOICE ||--o{ TRANSACTION : agrupa
  CATEGORY ||--o{ TRANSACTION : classifica
  CATEGORY ||--o{ BUDGET : planeja
  RECURRENCE ||--o{ TRANSACTION : materializa
  TRIP ||--o{ TRANSACTION : agrupa
  IMPORT_BATCH ||--o{ TRANSACTION : origina
  ASSET ||--o{ INVESTMENT_MOVEMENT : tem
  ASSET ||--o{ PRICE_QUOTE : cotado
  GOAL ||--o{ GOAL_MOVEMENT : tem
  DEBT ||--o{ DEBT_PAYMENT : tem
  WISHLIST ||--o{ WISHLIST_ITEM : contem
  SCENARIO ||--o{ SCENARIO_ITEM : contem
  GROUP ||--o{ TRIP : participa

  TRANSACTION {
    uuid id
    uuid owner_id
    string kind "income|expense|transfer"
    string status "planned|realized"
    int amount_minor
    string currency
    date date
    uuid account_id
    uuid card_id
    uuid invoice_id
    uuid category_id
    uuid transfer_pair_id
    uuid recurrence_id
    uuid trip_id
    uuid import_batch_id
    string installment_ref "n/total + compra"
    string description
  }
  GROUP_MEMBER {
    uuid group_id
    uuid profile_id
    string role "owner|member"
    int share_bps "basis points, soma 10000"
  }
  SHARE {
    uuid group_id
    string entity "account|transaction|wishlist|trip"
    uuid entity_id
  }
```

| Entidade | Descrição | Campos-chave | Relações |
|---|---|---|---|
| `profiles` | Usuário (simulado no MVP; `auth.users` na v1) | `name`, `base_currency`, `monthly_income_minor` | dono de quase tudo |
| `groups`, `group_members` | Grupo e membros com regra de divisão | `split_rule` (`income_proportional`/`custom`), `share_bps` | `shares` |
| `shares` | O que cada membro compartilha com cada grupo (RF-34) | `entity`, `entity_id` | grupo |
| `accounts` | Corrente, poupança, carteira, corretora, VR, VA | `type`, `currency`, `opening_balance_minor` | lançamentos |
| `credit_cards`, `invoices` | Cartão e faturas por ciclo | `limit_minor`, `closing_day`, `due_day`; fatura: `period_start`, `period_end`, `due_date`, `status` | lançamentos |
| `categories` | Ganho ou gasto, um nível de subcategoria | `kind`, `parent_id`, `color`, `icon` | lançamentos, orçamentos |
| `transactions` | Ganho, gasto ou perna de transferência | ver diagrama | quase todas |
| `recurrences` | Regra de repetição; `is_subscription` para assinaturas | `rrule` simplificada, `start`, `end`, `template` | lançamentos |
| `budgets` | Planejado por categoria e mês, individual ou de grupo | `month`, `category_id`, `amount_minor`, `group_id?` | categoria |
| `assets`, `investment_movements`, `price_quotes` | Ativo, movimentos (aporte, resgate, venda, provento, taxa) e cotações | `class`, `ticker`, `indexer`, `rate`; movimento: `qty`, `unit_price_minor` | conta corretora |
| `goals`, `goal_movements` | Cofrinhos e metas | `target_minor`, `deadline`, `account_id` | — |
| `debts`, `debt_payments` | Financiamento ou empréstimo | `principal_minor`, `rate_monthly_bps`, `term`, `system` (`SAC`/`PRICE`), `start_date` | — |
| `wishlists`, `wishlist_items` | Lista de desejos | item: `price_minor`, `currency`, `installments`, `priority`, `url` | grupo opcional |
| `scenarios`, `scenario_items` | Simulações | item: `kind`, `amount_minor`, `start_month`, `months`, `wishlist_item_id?` | — |
| `trips` | Viagem | `currency`, `budget_minor`, `start`, `end`, `group_id` | lançamentos |
| `fx_rates` | Câmbio por data | `base`, `quote`, `date`, `rate` (decimal string) | — |
| `import_batches`, `import_mappings` | Lote importado e mapeamento salvo por banco | `bank`, `format`, `columns` | lançamentos |

**Ciclo de vida da fatura**

```mermaid
stateDiagram-v2
  [*] --> Aberta
  Aberta --> Fechada: data de fechamento
  Fechada --> Paga: pagamento integral registrado
  Fechada --> ParcialmentePaga: pagamento parcial
  ParcialmentePaga --> Paga: saldo quitado
  Fechada --> Vencida: passou o vencimento sem pagamento
  Vencida --> Paga: pagamento registrado
  Paga --> [*]
```

**Migração de schema e seed:** `fpc:meta.schemaVersion` + funções `migrate_vN_to_vN+1` em `data/local/migrations.ts`, executadas ao abrir o app e antes de importar um backup antigo. Seed opcional de categorias padrão (pt-BR) ao criar um perfil.

**Ciclo de vida e LGPD:** no MVP os dados nunca saem do navegador; "excluir perfil" remove todas as chaves do perfil. Na v1: exclusão de conta apaga os dados do usuário em cascata; membros convidados podem sair de um grupo e retirar seus compartilhamentos; base legal: execução do serviço a pedido do titular.

---

## 11. Visão de execução e fluxo de dados (Data Flow) — obrigatória

### 11.1 Lançar um gasto no cartão parcelado (RF-01, RF-46)

```mermaid
sequenceDiagram
  actor U as Usuário
  participant F as Formulário (RHF + Zod)
  participant D as domain/invoices
  participant Q as TanStack Query
  participant R as TransactionRepository
  participant LS as localStorage
  U->>F: valor, cartão, 3x, categoria, data
  F->>D: splitInstallments(money, 3) + invoiceFor(card, date)
  D-->>F: 3 parcelas com invoice_id de cada ciclo
  F->>Q: mutate(createMany)
  Q->>R: createMany(parcelas)
  R->>LS: grava fpc:v1:transactions (uma única escrita)
  R-->>Q: ok
  Q-->>U: invalida faturas, saldo e dashboard
```

Transacional: as N parcelas são gravadas numa única escrita da coleção (tudo ou nada). Arredondamento: a diferença de centavos vai para a última parcela.

### 11.2 Materializar recorrências ao abrir o app (RF-54)

```mermaid
sequenceDiagram
  participant A as App (bootstrap)
  participant RR as RecurrenceRepository
  participant D as domain/recurrence
  participant TR as TransactionRepository
  A->>RR: listActive(perfil)
  RR-->>A: regras
  A->>D: occurrencesUntil(regra, hoje + 60 dias)
  D-->>A: datas esperadas
  A->>TR: existsByKey(recurrence_id, data)
  A->>TR: createMany(só as que faltam, status = planned)
```

Idempotente: a chave natural `recurrence_id + data` impede duplicar, mesmo que o app abra várias vezes ou em duas abas. Na v1, o mesmo código roda numa Netlify Scheduled Function diária, com índice único no Postgres.

### 11.3 Importar extrato (RF-56, RF-57)

```mermaid
sequenceDiagram
  actor U as Usuário
  participant I as features/imports
  participant P as Parser (OFX/CSV/XLSX)
  participant D as domain/categorize + dedupe
  participant TR as TransactionRepository
  U->>I: arquivo + conta/cartão
  I->>P: parse(arquivo, mapeamento salvo do banco)
  P-->>I: linhas normalizadas (Money, data, descrição)
  I->>TR: listByAccount(período do arquivo)
  I->>D: suggestCategory(linhas, histórico) e findDuplicates(linhas, existentes)
  D-->>I: sugestões + possíveis duplicados
  I-->>U: revisão (aceitar, editar, ignorar)
  U->>I: confirmar
  I->>TR: createMany(aceitas, import_batch_id)
```

Duplicado = mesmo valor, mesma conta e data a até 2 dias de distância (ajustável). Desfazer: excluir o `import_batch` remove o lote inteiro.

### 11.4 Atualizar cotações, com falha da API (RF-27)

```mermaid
sequenceDiagram
  participant UI as Investimentos
  participant M as MarketDataProvider
  participant C as Cache (price_quotes)
  participant API as API externa (proxy do Vite)
  UI->>M: getQuotes(tickers)
  M->>C: cotações com menos de 15 min?
  alt cache válido
    C-->>M: cotações
  else cache vencido
    M->>API: GET (timeout 8 s, 1 retentativa)
    alt sucesso
      API-->>M: JSON validado por Zod
      M->>C: grava cotações
    else falha ou limite
      M->>C: última cotação conhecida
      M-->>UI: aviso "cotação de <data>" + opção de informar manualmente
    end
  end
  M-->>UI: cotações
```

### 11.5 Trocar de perfil (grupos simulados, RF-59)

O seletor grava `activeProfileId` no Zustand (persistido), limpa o cache do TanStack Query e todos os repositórios passam a filtrar por esse perfil e pelos grupos dele. Na v1, o perfil ativo vem da sessão do Supabase Auth e o filtro é feito pela RLS.

---

## 12. Integrações e contratos

| Integração | Endpoint (a confirmar na implementação) | Autenticação | Timeout / retentativa | Quando cai | Versionamento |
|---|---|---|---|---|---|
| Cotações B3 (brapi.dev) | `/api/quote/{tickers}` | Token em `.env.local` (MVP) / variável no Netlify (v1) | 8 s, 1 retentativa | Última cotação + entrada manual | Validar resposta com Zod; falha de schema = tratada como queda |
| BCB SGS | `/dados/serie/bcdata.sgs.{codigo}/dados` (CDI, Selic, IPCA) | Nenhuma | 8 s, 1 retentativa | Última série em cache | Idem |
| Câmbio | PTAX (BCB) ou AwesomeAPI | Nenhuma | 8 s | Última cotação + manual | Idem |
| Cripto | CoinGecko `simple/price` | A confirmar | 8 s | Última cotação | Idem |
| Ações internacionais | `A definir` | `A definir` | 8 s | Última cotação + manual | Idem |

Todas as integrações ficam atrás da interface `MarketDataProvider`, com um adaptador por fonte. No MVP, as chamadas passam pelo `server.proxy` do Vite (`/proxy/brapi`, `/proxy/bcb`…) para evitar CORS; o token fica em `.env.local` (fora do Git). **Atenção:** variáveis `VITE_*` vão para o bundle; isso é aceitável só no uso local. Na v1, as mesmas rotas `/proxy/*` viram Netlify Functions e o token sai do front.

---

## 13. Visão de implantação — obrigatória

```mermaid
flowchart LR
  subgraph MVP["MVP (agora)"]
    DEV["Notebook do Lucas<br/>npm run dev (Vite :5173)"]
    BRW["Navegador<br/>SPA + localStorage"]
    DEV -->|"HTTP localhost"| BRW
    DEV -->|"proxy HTTPS /proxy/*"| APIS["APIs de mercado"]
  end
  subgraph V1["v1 (planejado)"]
    NET["Netlify CDN<br/>build estático"]
    FN["Netlify Functions<br/>/proxy/* + agendadas"]
    SB["Supabase<br/>Postgres + Auth + RLS"]
    B2["Navegador"] -->|"HTTPS"| NET
    B2 -->|"HTTPS supabase-js (JWT)"| SB
    B2 -->|"HTTPS /proxy/*"| FN
    FN -->|"HTTPS token no servidor"| APIS2["APIs de mercado"]
    FN -->|"service role (só servidor)"| SB
  end
```

Leitura: no MVP tudo roda no notebook; as únicas chamadas para fora são de cotação. Na v1, o navegador fala direto com o Supabase (protegido por RLS) e com as funções do Netlify; a chave de serviço do Supabase e os tokens de APIs nunca vão para o navegador.

| Ambiente | Como roda | Dados | Diferenças |
|---|---|---|---|
| Desenvolvimento (MVP) | `npm run dev` | `localStorage` + `.env.local` | Proxy do Vite; sem login |
| Preview (v1) | Deploy Previews do Netlify por branch | Projeto Supabase de desenvolvimento | Dados de teste |
| Produção (v1) | Netlify (branch `main`) | Projeto Supabase de produção | Login real, backups do Supabase |

**CI/CD (planejado):** GitHub Actions em cada PR: `npm run lint`, `tsc --noEmit`, `vitest run --coverage` (portão: 90% em `src/domain`), `playwright test` (com axe). Na v1, o Netlify faz build e deploy da `main`; rollback pelo "Publish deploy" de uma versão anterior. Segredos: `.env.local` no MVP; variáveis de ambiente do Netlify e secrets do Supabase na v1 — valores nunca entram no repositório nem neste documento.

---

## 14. Conceitos transversais

- **Segurança:** MVP sem rede para dados do usuário; nenhum `dangerouslySetInnerHTML`; arquivos importados processados só em memória e validados por Zod; tamanho máximo de upload (5 MB). v1: Supabase Auth (e-mail com link mágico ou senha), RLS em todas as tabelas com políticas "dono ou membro do grupo via `shares`", `service_role` só em Functions.
- **Tratamento de erros:** erros de domínio tipados (`ValidationError`, `NotFoundError`, `QuotaExceededError`, `MarketDataUnavailable`); a UI mostra toast com ação ("tentar de novo", "exportar backup"); erros inesperados vão para um Error Boundary por rota.
- **Logs e métricas:** MVP: `console` estruturado em desenvolvimento e os eventos de produto do PRD (seção 13) gravados localmente. v1: logs do Netlify e do Supabase; ferramenta de monitoramento `A definir`.
- **Cache e desempenho:** TanStack Query com `staleTime` de 5 min para dados locais (invalidados nas mutações) e 15 min para cotações; listas virtualizadas; agregações de dashboard memorizadas por mês.
- **Transações e consistência:** no MVP, cada mutação reescreve a coleção inteira numa única operação síncrona (atômica por coleção); operações que tocam duas coleções (transferência, pagamento de fatura) usam uma escrita "multi-chave" com rollback em memória. v1: funções RPC do Postgres para essas operações.
- **Concorrência:** o evento `storage` sincroniza abas abertas (invalida o cache do TanStack Query quando outra aba grava).
- **Moeda, fuso e datas:** `Money { amountMinor, currency }`; conversão por `fx_rates` da data do lançamento; datas de calendário como `YYYY-MM-DD` (sem hora) para evitar erro de fuso; exibição pt-BR.
- **Estratégia de testes:** TDD no domínio (Vitest, 91 testes), com os critérios de aceite do PRD como casos; teste do repositório local (a mesma suíte deve rodar contra o Supabase na v1); E2E com Playwright (30 testes): um arquivo por fase com os fluxos do PRD, axe (WCAG 2.2 AA) em cada fluxo, celular (Pixel 7) passando por todas as telas sem rolagem horizontal, e "reduzir movimento". Os testes falham em qualquer erro ou aviso no console.
- **Versionamento de dados:** `schemaVersion` no localStorage e no JSON de backup; migrações sempre para frente.

---

## 15. Observabilidade e operação

MVP: sem SLO (app local). Saúde observável no próprio app: painel em Configurações com uso do `localStorage`, data do último backup, status de cada provedor de cotação e versão do schema. Backup: exportação JSON manual com lembrete semanal; teste de restauração em perfil vazio faz parte da definição de pronto. v1: SLO e alertas `A definir` conforme os planos do Netlify e do Supabase; backups diários do Supabase (conforme o plano) e exportação JSON mantida.

---

## 16. Decisões de arquitetura (ADRs) — obrigatória

| ID | Decisão | Data | Status |
|---|---|---|---|
| ADR-01 | SPA React + Vite, sem servidor no MVP | 2026-12-06 | Aceita |
| ADR-02 | Camada de repositórios assíncronos com adaptador localStorage | 2026-12-06 | Aceita |
| ADR-03 | Núcleo de domínio puro e testado | 2026-12-06 | Aceita |
| ADR-04 | Dinheiro como inteiro em menor unidade + moeda | 2026-12-06 | Aceita |
| ADR-05 | TanStack Query sobre os repositórios | 2026-12-06 | Aceita |
| ADR-06 | Esquema relacional espelhando o Postgres desde o MVP | 2026-12-06 | Aceita |
| ADR-07 | Perfis simulados para testar grupos no MVP | 2026-12-06 | Aceita |
| ADR-08 | Recorrências materializadas sob demanda e idempotentes | 2026-12-06 | Aceita |
| ADR-09 | shadcn/ui + ReUI + Recharts para a interface | 2026-12-06 | Aceita |
| ADR-10 | Supabase + Netlify Functions como backend da v1 | 2026-12-06 | Proposta |

**ADR-01 — SPA React + Vite, sem servidor no MVP**
- **Contexto:** o autor quer validar o produto localmente antes de qualquer infraestrutura e escolheu React com Vite.
- **Decisão:** SPA estática; o MVP roda com `npm run dev`.
- **Alternativas:** Next.js (recusado: SSR e servidor sem uso agora); app com API própria desde o início (recusado: contraria a restrição de rodar local).
- **Consequências:** zero infraestrutura; tudo o que exige segredo ou agendamento precisa de solução provisória (proxy do Vite, materialização ao abrir).

**ADR-02 — Repositórios assíncronos com adaptador localStorage**
- **Contexto:** os dados começam no localStorage e vão para o Supabase.
- **Decisão:** contratos `*Repository` com métodos `async`; adaptador local agora, Supabase depois; seleção por `VITE_DATA_BACKEND`.
- **Alternativas:** acessar o localStorage direto nas telas (recusado: reescrita na migração); IndexedDB com Dexie (adiado: o autor pediu localStorage; o contrato permite trocar se a cota apertar).
- **Consequências:** um pouco mais de código no início; troca de armazenamento sem tocar a UI; a mesma suíte de testes de contrato valida os dois adaptadores.

**ADR-03 — Núcleo de domínio puro**
- **Contexto:** os cálculos (faturas, Price/SAC, CDI, divisão, projeções) são a parte de maior risco.
- **Decisão:** `src/domain` sem React e sem I/O, desenvolvido com TDD.
- **Alternativas:** lógica dentro de hooks e componentes (recusado: difícil de testar e de reaproveitar nas Functions).
- **Consequências:** o mesmo código roda no navegador e nas Netlify Functions (recorrências agendadas na v1).

**ADR-04 — Dinheiro em inteiros**
- **Contexto:** `float` gera erros de centavos; há várias moedas.
- **Decisão:** `amount_minor` inteiro + `currency`; câmbio guardado como string decimal e aplicado com arredondamento meio-para-cima; diferença de parcelas na última parcela.
- **Alternativas:** `number` em reais (recusado); dinero.js (recusado por ora: o tipo próprio é pequeno e cobre o caso).
- **Consequências:** conversões explícitas na borda da UI; mapeia direto para `bigint` no Postgres.

**ADR-05 — TanStack Query sobre os repositórios**
- **Contexto:** hoje os dados são locais e síncronos; na v1 serão remotos.
- **Decisão:** toda leitura e escrita passa por hooks do TanStack Query.
- **Alternativas:** Zustand como fonte de verdade dos dados (recusado: a migração mudaria o modelo de estado inteiro).
- **Consequências:** estados de carregamento e erro já existem no MVP; invalidação centralizada por chave.

**ADR-06 — Esquema relacional desde o MVP**
- **Contexto:** a v1 usa Postgres.
- **Decisão:** coleções no localStorage com os mesmos nomes, colunas (`snake_case`) e UUIDs das futuras tabelas.
- **Alternativas:** documentos aninhados (recusado: exigiria transformar os dados na migração).
- **Consequências:** a migração de dados vira "ler o JSON de backup e inserir tabela por tabela".

**ADR-07 — Perfis simulados**
- **Contexto:** o localStorage não compartilha dados entre pessoas, mas os grupos são Must.
- **Decisão:** vários perfis no mesmo navegador, com seletor; grupos, membros e `shares` iguais ao modelo da v1.
- **Alternativas:** exportar/importar JSON entre pessoas (recusado: atrito e conflitos); desativar grupos no MVP (recusado: o autor quer validar).
- **Consequências:** regras de visibilidade testáveis desde já e reproduzidas depois como políticas de RLS.

**ADR-08 — Recorrências sob demanda e idempotentes**
- **Contexto:** sem servidor não há agendador.
- **Decisão:** ao abrir o app, materializar ocorrências até 60 dias à frente, com chave `recurrence_id + data`.
- **Alternativas:** calcular recorrências só na leitura, sem gravar (recusado: complica edição de uma ocorrência e conciliação).
- **Consequências:** na v1, a mesma função roda agendada; índice único no Postgres garante a idempotência.

**ADR-09 — shadcn/ui + ReUI + Recharts**
- **Contexto:** app com muitas tabelas, filtros e gráficos; visual "amigável e colorido" com acessibilidade AA.
- **Decisão:** shadcn/ui como base, ReUI para Data Grid e filtros, Recharts via shadcn charts; tokens de cor por categoria definidos no `DESIGN.md`.
- **Alternativas:** Untitled UI React (recusado: o kit Figma é pago e não há Figma no fluxo); Kibo UI (complementar, se faltar algum componente).
- **Consequências:** componentes viram código do projeto (fácil de estilizar); é preciso disciplina de tokens para o colorido não quebrar o contraste.

**ADR-10 — Supabase + Netlify Functions na v1** *(Proposta)*
- **Contexto:** o destino final é Netlify + Supabase; o Netlify não mantém servidor Node permanente.
- **Decisão proposta:** sem API própria; o front fala com o Supabase (RLS) e com Netlify Functions para proxy de cotações, tarefas agendadas e operações privilegiadas.
- **Alternativas:** API Node/NestJS ou Python/FastAPI hospedada fora (Render, Railway) — recusada por ora: mais uma peça para manter sem ganho claro.
- **Consequências:** regras de acesso vivem nas políticas de RLS (precisam de testes); a decisão final fica para quando o autor pedir a ligação (seção 21).

---

## 17. Escalabilidade e evolução futura — obrigatória

- **Limite atual:** a cota do `localStorage` (em geral alguns MB por site, varia por navegador) e a reescrita da coleção inteira a cada mutação. O gargalo deve aparecer entre 10 e 20 mil lançamentos.
- **Estratégia:** o app não precisa escalar horizontalmente (poucos usuários). A escala relevante é de volume por usuário, resolvida trocando o armazenamento.

| Evolução | Gatilho |
|---|---|
| Trocar o adaptador local por IndexedDB (Dexie) | Uso do localStorage acima de 70% da cota ou mutações acima de 200 ms (RNF-01) |
| Migrar para Supabase + Netlify (seção 21) | MVP pronto (PRD, seção 14) e pedido do autor |
| Agregações mensais pré-calculadas (views materializadas no Postgres) | Dashboard acima de 1 s com dados reais |
| PWA (instalável, offline) | Uso frequente no celular para lançamentos |
| Open Finance | Importação manual virar o maior gargalo do fechamento do mês |

**Deixado simples de propósito:** sem servidor, sem autenticação real e sem sincronização entre dispositivos no MVP, porque o objetivo é validar o produto com custo zero.

---

## 18. Riscos e dívida técnica — obrigatória

**Riscos**

| Risco | Probabilidade | Impacto | Mitigação | Responsável |
|---|---|---|---|---|
| Perda de dados do localStorage | Média | Alto | Backup JSON com lembrete; aviso antes de limpar | Lucas |
| CORS ou limite nas APIs de cotação | Alta | Médio | Proxy do Vite; cache; entrada manual | Lucas |
| Token de API exposto no bundle (`VITE_*`) | Alta (no MVP) | Baixo (só local) | Usar só localmente; mover para Functions na v1 | Lucas |
| Bugs de arredondamento e fuso | Média | Alto | `Money` inteiro, datas sem hora, TDD | Lucas |
| Visual colorido abaixo do contraste AA | Média | Médio | Tokens validados; `/impeccable audit`; axe no CI | Lucas |
| Políticas de RLS mal escritas na v1 vazarem dados entre grupos | Média | Alto | Testes de contrato com perfis diferentes; revisão de segurança antes do deploy | Lucas |

**Dívida técnica (planejada)**

| Item | Por que existe | O que custa manter assim | Como pagar | Prioridade |
|---|---|---|---|---|
| Armazenamento em localStorage | Restrição do MVP | Limite de cota; sem sincronização | Seção 21 | Alta (na v1) |
| Perfis simulados sem senha | Testar grupos sem backend | Nenhuma segurança real | Supabase Auth | Alta (na v1) |
| Token de cotação no front | Sem servidor | Exposição no bundle | Netlify Functions | Alta (na v1) |
| Recorrências processadas só ao abrir o app | Sem agendador | Lançamentos só aparecem quando o app é aberto | Scheduled Function | Média |
| Bundle único acima de 500 kB (aviso do Vite) | Todas as telas no mesmo pacote | Primeiro carregamento mais lento, sobretudo no celular | `React.lazy` por rota (Recharts e read-excel-file só onde são usados) | Média (antes do deploy) |

---

## 19. Processo de desenvolvimento com agentes

Combinação escolhida a partir do vault "Claude" do Obsidian. Regra do vault: **um único fluxo coerente**, sem duas skills fazendo a mesma etapa.

| Etapa | Ferramenta | Observação |
|---|---|---|
| Processo de engenharia | **Superpowers** (`/plugin install superpowers@claude-plugins-official`) | Escolhido pelo autor. Não usar as skills de `mattpocock-skills` em paralelo (sobreposição: grill/to-spec/tdd/code-review). |
| Desenho da fase | `brainstorming` → `writing-plans` | O PRD e este documento são a entrada; o plano de cada fase vai para `docs/plans/`. |
| Execução | `subagent-driven-development` (fases grandes) ou `executing-plans` (fases pequenas), com `test-driven-development` | TDD obrigatório no `src/domain`. |
| Isolamento | `using-git-worktrees` | Exige `git init` (a pasta ainda não é repositório). |
| Revisão e fim de fase | `requesting-code-review`, `verification-before-completion`, `finishing-a-development-branch` | — |
| Direção visual e design system | **Impeccable** (já instalado, v4.8.1): `/impeccable init` → `PRODUCT.md`/`DESIGN.md`, `shape`, depois `audit`/`polish` | Usar **ou** Impeccable **ou** `frontend-design` como guia principal, não os dois. Impeccable escolhido por manter o design system e ter detector automático. |
| Paletas, fontes e padrões de gráfico | **ui-ux-pro-max** (já instalado, v2.15.0) | Consulta de dados (paletas, pares de fontes, tipos de gráfico, stack shadcn); não substitui o Impeccable. |
| Gráficos | skill `dataviz` | Paleta categórica acessível para as cores de categoria. |
| Componentes | shadcn CLI/MCP + ReUI MCP | Data Grid, filtros, date picker. |
| Verificação de UI | Playwright MCP (`claude mcp add playwright npx @playwright/mcp@latest`) + testes Playwright | Fluxos do PRD e auditoria axe. |
| Documento de design | skill `design-system-document` | Gerar a partir do `DESIGN.md` quando o visual estiver estável. |

---

## 20. Perguntas em aberto

| Pergunta | Responsável | Prazo |
|---|---|---|
| ADR-10: confirmar Supabase + Netlify Functions (sem API própria) quando for feita a ligação | Lucas | Antes da v1 |
| ~~Qual provedor de cotação usar?~~ Respondido: brapi (ações, FIIs, Ibovespa; exige token gratuito em Configurações), CoinGecko (cripto, sem token), AwesomeAPI (moedas). Sem token, o preço é informado à mão. | — | Fase 3 |
| ~~Chamada direta ou proxy do Vite?~~ Respondido: as três aceitam chamada direta do navegador; o proxy ficou vazio. Na v1 o token da brapi vai para uma Function. | — | Fase 3 |
| Supabase Auth com link mágico ou senha? | Lucas | Antes da v1 |
| Manter o `localStorage` mesmo se a cota apertar, ou aceitar IndexedDB antes da v1? | Lucas | Quando o gatilho da seção 17 ocorrer |
| ~~Iniciar o repositório Git?~~ Feito: um commit por fase em `main`. | — | Fase 0 |

---

## 21. Roteiro de migração para Supabase + Netlify (para usar depois)

Checklist para quando o autor pedir a ligação. Pensado para ser executado em uma sessão.

**Pré-requisitos (Lucas)**
- [ ] Criar projeto no Supabase (região mais próxima: São Paulo, se disponível no plano) e anotar `Project URL` e `anon key`.
- [ ] Criar site no Netlify ligado ao repositório Git (branch `main`).
- [ ] Gerar token da API de cotações para uso no servidor.

**Banco**
1. Criar `supabase/migrations/0001_init.sql` a partir da seção 10: uma tabela por coleção, mesmos nomes de colunas, `id uuid primary key default gen_random_uuid()`, `owner_id uuid references auth.users`, valores em `bigint`.
2. Índices: `transactions(owner_id, date)`, `transactions(recurrence_id, date) unique where recurrence_id is not null`, `invoices(card_id, period_end)`.
3. Ativar RLS em **todas** as tabelas. Política base: `owner_id = auth.uid()` **ou** existe `shares` da entidade para um grupo em que `auth.uid()` é membro (só leitura para quem não é dono).
4. Trocar `profiles` simulados por `profiles` ligados a `auth.users` (trigger `on auth.users insert`).
5. Funções RPC para operações multi-tabela: `create_transfer`, `pay_invoice`, `create_installments`.

**Código**
6. `npm install @supabase/supabase-js`; criar `src/data/supabase/*Repository.ts` implementando os mesmos contratos de `src/data/contracts.ts`.
7. Rodar a suíte de testes de contrato contra o adaptador Supabase (projeto de desenvolvimento).
8. `VITE_DATA_BACKEND=supabase`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` nas variáveis do Netlify.
9. Trocar o seletor de perfis por login (Supabase Auth) e convite para grupos.

**Netlify**
10. `netlify.toml`: `build.command = "npm run build"`, `publish = "dist"`, redirect `/* /index.html 200`, e `/proxy/* → /.netlify/functions/:splat`.
11. Mover os adaptadores de `/proxy/*` para `netlify/functions/` (tokens em variáveis de ambiente do Netlify, sem prefixo `VITE_`).
12. Scheduled Function diária para materializar recorrências (reusa `src/domain/recurrence`).

**Dados**
13. Exportar o backup JSON do MVP; script `scripts/import-backup-to-supabase.ts` que insere tabela por tabela respeitando a ordem das chaves estrangeiras e troca os ids dos perfis simulados pelos `auth.uid()` reais.

**Verificação**
14. E2E Playwright contra o Deploy Preview; teste de vazamento com dois usuários em grupos diferentes; atualizar este documento (versão, ADR-10 para Aceita, seções 7, 9 e 13).

---

## 22. Glossário e referências

| Termo | Definição |
|---|---|
| Repositório | Objeto que lê e grava uma entidade por trás de um contrato, independente de onde os dados ficam. |
| Adaptador | Implementação concreta de um repositório (localStorage, Supabase). |
| Menor unidade | Centavo (ou equivalente da moeda); `R$ 12,34` = `1234`. |
| RLS | Row Level Security do Postgres: regras de quem vê cada linha. |
| Materializar recorrência | Criar os lançamentos previstos de uma regra de repetição. |
| C4 | Modelo de diagramas em níveis (contexto, contêineres, componentes). |

**Referências:** [PRD.md](PRD.md) · vault Obsidian "Claude": notas Superpowers, Impeccable, shadcn ui, ReUI, Playwright MCP, Desenvolvimento, Design de Websites e Aplicações.
