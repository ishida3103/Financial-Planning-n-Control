# System Design — Financial Planning & Control

> **Estado em 2026-12-09:** o MVP local está **`Implementado`** (Fases 0 a 4 do PRD, commits `011ce3b` a `d9291bc`, mais as evoluções da v1.2: recorrências nas faturas futuras, renda comprometida no Painel, cópia de orçamento em lote e índices do Banco Central). Da v1.2 em diante, as seções 7 a 14 foram conferidas contra o código e descrevem o sistema como ele é; o que ainda não existe está marcado **`Planejado`**. **Atualização v1.3 (2026-12-09):** a camada de dados ganhou o adaptador Supabase (padrão), com login por senha + TOTP obrigatório, RLS testada e grupos por convite de e-mail (ADR-14, [SECURITY.md](SECURITY.md)). O modo `localStorage` continua para os testes. A publicação no Netlify segue planejada.

---

## 1. Controle do documento

| Campo | Valor |
|---|---|
| Projeto | Financial Planning & Control |
| Versão | 1.3 |
| Status | MVP local implementado; documento em revisão |
| Responsável técnico | Lucas Hiratsuka Ishida |
| Data | 2026-12-06 |
| Última atualização | 2026-12-09 |
| Documentos relacionados | [PRD.md](PRD.md) (v1.1); [DESIGN.md](DESIGN.md) e [PRODUCT.md](PRODUCT.md) (Impeccable) |

**Histórico de versões**

| Versão | Data | Autor | O que mudou |
|---|---|---|---|
| 1.0 | 2026-12-06 | Lucas Hiratsuka Ishida (com Claude) | Criação: stack, arquitetura do MVP local, modelo de dados, fluxos, ADRs, processo com agentes e roteiro de migração para Supabase + Netlify. |
| 1.1 | 2026-12-06 | Lucas Hiratsuka Ishida (com Claude) | MVP local construído (Fases 0–4). Estrutura real do projeto, estratégia de testes como está, APIs de cotação escolhidas (chamada direta do navegador, sem proxy), dívida técnica de design paga e perguntas em aberto respondidas. |
| 1.2 | 2026-12-09 | Lucas Hiratsuka Ishida (com Claude) | Conferência completa contra o código: stack, contêineres, repositórios, modelo de dados (faturas derivadas, compartilhamento por `group_id`), integrações e transversais corrigidos para o que existe. Novos fluxos: atualização diária dos índices do Banco Central (11.5) e faturas futuras e renda comprometida (11.6); 11.1 a 11.4 reescritos conforme o código. ADR-11 (índices do BCB), ADR-12 (faturas e projeções derivadas) e ADR-13 (substitui a ADR-08). Riscos, dívidas e perguntas em aberto atualizados. |
| 1.3 | 2026-12-09 | Lucas Hiratsuka Ishida (com Claude) | Ligação com o Supabase: adaptador `createSupabaseRepository` escolhido por `VITE_DATA_BACKEND`, migração SQL com RLS exigindo MFA (`aal2`), convites de grupo por e-mail, importação dos dados locais para a conta, CSP e cabeçalhos de segurança. ADR-14 (substitui a ADR-10). Segurança (seção 14) reescrita; relatório completo em SECURITY.md. |

---

## 2. Visão geral da solução (System Overview) — obrigatória

O Financial Planning & Control (nome na interface: **Trilha**) é uma SPA em React (Vite + TypeScript) para gestão financeira pessoal e em grupo. No **MVP**, o app roda só no navegador: não há servidor, e os dados ficam no `localStorage`, atrás de uma **camada de repositórios** com contratos assíncronos. Dados de mercado (cotações, câmbio, Selic, CDI e IPCA) vêm de APIs públicas chamadas direto do navegador. Na **v1**, essa camada ganha uma implementação para o **Supabase** (Postgres, Auth, Row Level Security) e o front é publicado no **Netlify**, com Netlify Functions como proxy das APIs de cotação e para tarefas agendadas. O estilo é um **monolito modular no front**, organizado por domínio, com toda a regra financeira num núcleo de domínio em TypeScript puro e testado. Motivo em uma frase: começar sem infraestrutura e trocar o armazenamento depois sem reescrever telas nem regras.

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
  APP["Trilha<br/>SPA React no navegador"]
  BR["brapi.dev<br/>cotações B3 e Ibovespa"]
  BCB["Banco Central · SGS<br/>Selic, CDI, IPCA"]
  FX["AwesomeAPI<br/>câmbio"]
  CG["CoinGecko<br/>cripto"]
  INT["Ações internacionais<br/>(A definir)"]
  BANK["Arquivos de extrato e fatura<br/>OFX · CSV · Excel"]

  U -->|"lança, importa, planeja (UI)"| APP
  M -->|"veem visão do grupo (UI)"| APP
  BANK -->|"upload de arquivo"| APP
  APP -->|"HTTPS GET ticker + token"| BR
  APP -->|"HTTPS GET código da série"| BCB
  APP -->|"HTTPS GET pares de moedas"| FX
  APP -->|"HTTPS GET ids de cripto"| CG
  APP -.->|"planejado"| INT
```

Leitura: no MVP, o único sistema "nosso" é o app no navegador. Ele só **lê** dados públicos de mercado (enviando códigos de ativos, moedas e séries, nunca dados financeiros do usuário) e recebe arquivos de extrato por upload. Não há integração com bancos. Todas as chamadas saem direto do navegador: as quatro APIs em uso aceitam CORS. A linha tracejada ainda não existe.

**Atores e sistemas externos**

| Ator / sistema | Envia ao app | Recebe do app |
|---|---|---|
| Lucas | Lançamentos, arquivos, orçamentos, cenários | Saldos, relatórios, projeções |
| Membros de grupo | Lançamentos compartilhados | Visão consolidada e divisão |
| brapi.dev | Preço atual de ações, FIIs, ETFs e BDRs; histórico do Ibovespa | Um ticker por chamada + token do usuário |
| Banco Central (SGS) | Último valor da meta Selic, do CDI anualizado e do IPCA em 12 meses | Código da série (432, 4389, 13522) |
| AwesomeAPI | Cotação atual de USD, EUR, GBP, ARS, CLP, JPY em reais | Pares de moedas |
| CoinGecko | Cotação de criptoativos na moeda do ativo | Ids dos ativos |

**Interfaces externas**

| Sistema | Protocolo | Formato | Autenticação | Direção | Criticidade |
|---|---|---|---|---|---|
| brapi.dev | HTTPS REST | JSON | Token gratuito do usuário, na query | App → API | Média (há entrada manual) |
| BCB SGS | HTTPS REST | JSON | Nenhuma | App → API | Média (valores anteriores e entrada manual) |
| AwesomeAPI | HTTPS REST | JSON | Nenhuma | App → API | Média (há entrada manual) |
| CoinGecko | HTTPS REST (`simple/price`) | JSON | Nenhuma (endpoint público) | App → API | Baixa |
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
| Recorrências **materializadas sob demanda** e idempotentes (chave `recurrence_id + data`), até o fim do mês seguinte; os previstos seguem as edições da regra | Correção (1) | ADR-13 (substitui a ADR-08) |
| **Faturas, previsões e totais são derivados**, nunca gravados: a fatura é o conjunto de lançamentos com o mesmo `invoice_month`; recorrências futuras entram nas faturas e projeções em tempo de leitura | Correção (1) | ADR-12 |
| UI com **shadcn/ui** (Base UI) sobre Tailwind; gráficos com **Recharts** (o ReUI previsto não foi adotado, ver seção 20) | Acessibilidade (5), velocidade de entrega | ADR-09 |
| **Selic, CDI e IPCA do Banco Central**, chamados do navegador; atualização diária só depois que o usuário escolhe essa fonte | Correção (1) | ADR-11 |

---

## 7. Stack tecnológica (Tech Stack) — obrigatória

Versões conferidas no `package.json` em 2026-12-09: Vite 8.4, React 19.3, TypeScript 7.0 (sem `baseUrl`; só `paths`), Tailwind 4.3 (@tailwindcss/vite), shadcn CLI 4 (estilo base-nova, sobre Base UI 1.9), Recharts 3.11, TanStack Query 5.108, Zustand 5.1, Zod 4.6, React Router 8.5, date-fns 4.4, Vitest 5.1 + Testing Library, Playwright 1.65 + axe, oxlint 1.94. Fonte: Inter Variable (@fontsource-variable/inter).

| Camada | Tecnologia | Versão | Por que foi escolhida | Alternativa considerada |
|---|---|---|---|---|
| Linguagem | TypeScript (modo `strict`) | 7.0 | Tipos para dinheiro, ids e contratos de repositório | JavaScript (sem segurança de tipos) |
| Build / dev server | Vite | 8.4 | Restrição do autor; dev server rápido. O `server.proxy` ficou vazio: as APIs aceitam CORS | Next.js (exige servidor; desnecessário sem backend) |
| UI | React | 19.3 | Restrição do autor; ecossistema shadcn | — |
| Roteamento | React Router (modo SPA) | 8.5 | Padrão maduro; funciona estático no Netlify; o app vive em `/app` (`basename`) com redirect `/app/* /app/index.html 200`, e a raiz é a landing (`docs/landing.md`) | TanStack Router (bom, mas menos familiar) |
| Componentes | shadcn/ui "base-nova" sobre Base UI, em `src/components/ui` | CLI 4 · Base UI 1.9 | Código copiado para o projeto; acessível; editável | ReUI (previsto na v1.0, não adotado: as tabelas são HTML simples); Untitled UI React (kit Figma pago); MUI (visual menos autoral) |
| Estilo | Tailwind CSS + tokens CSS (`--cat-*`, `--chart-*`, `--positive`, `--negative`) | 4.3 | Base do shadcn; tokens definidos no `DESIGN.md` | CSS Modules |
| Animação | `tw-animate-css` + transições CSS; respeita "reduzir movimento" | 1.4 | Suficiente para as microinterações; sem dependência de runtime | Motion (previsto na v1.0, não adotado) |
| Gráficos | Recharts, com cores de `components/chart-tokens.ts` | 3.11 | Integração com os tokens; séries temporais e barras | ECharts (mais pesado), Visx (mais baixo nível) |
| Tabelas | `<table>` semântica + Tailwind | — | Volumes atuais pequenos; acessível sem biblioteca | TanStack Table + Virtual (previsto para 10k linhas, `Planejado` quando o RNF-01 exigir) |
| Formulários | Estado local (`useState`) + `parseAmount` e schemas Zod do domínio | — | Formulários curtos; validação com mensagens em pt-BR | React Hook Form (instalado, **não usado**; ver dívida técnica) |
| Notificações | sonner (toasts) | 2.0 | Padrão do shadcn; avisos de conclusão e erro | Toast próprio |
| Ícones | lucide-react | 1.88 | Padrão do shadcn; ícones de categoria | Heroicons |
| Dados assíncronos | TanStack Query | 5.108 | Cache, invalidação e estados de carregamento independem do armazenamento | SWR |
| Estado de UI | Zustand (perfil ativo, mês em foco, diálogo de lançamento) | 5.1 | Pequeno e simples | Context API (re-render excessivo) |
| Validação e schemas | Zod | 4.6 | Valida entrada, dados lidos do localStorage e backups; `default()` faz a migração aditiva de campos novos | Yup, Valibot |
| Dinheiro | `Money` próprio (inteiros) + `Intl.NumberFormat` | — | Sem dependência; controle de arredondamento | dinero.js |
| Datas | date-fns + `@date-fns/tz` | 4.4 · 1.5 | Funções puras, fuso America/Sao_Paulo | Day.js, Luxon |
| Importação | Parser CSV e OFX próprios (`domain/import.ts`), read-excel-file (XLSX) | 9.3 | Formatos dos bancos prioritários; read-excel-file é bem menor que o SheetJS | PapaParse e SheetJS (previstos na v1.0, não adotados) |
| Dados de mercado | `fetch` nativo + `AbortSignal.timeout` | — | Sem SDK; quatro APIs REST simples | Clientes oficiais (não existem para todas) |
| IDs | `crypto.randomUUID()` | nativo | UUID nativo, compatível com Postgres | nanoid |
| Testes unitários | Vitest + Testing Library (jsdom) | 5.1 | Integrado ao Vite | Jest |
| Testes E2E e acessibilidade | Playwright + `@axe-core/playwright` | 1.65 · 4.14 | Fluxos completos e auditoria AA; o Playwright MCP permite ao agente verificar a UI | Cypress |
| Qualidade | oxlint + `tsc -b` | 1.94 | Vem no template do Vite 8; rápido | ESLint + Prettier, Biome |
| Gerenciador de pacotes | npm | — | Já instalado com o Node; pnpm não está disponível na máquina | pnpm |
| Runtime | Node.js 20 LTS ou superior (máquina de desenvolvimento: 26) | ≥ 20 | Exigido pelo Vite 8 e pelo Playwright MCP | — |
| Banco (v1) | Supabase (Postgres + Auth + RLS) | `Planejado` | Destino definido pelo autor | — |
| Hospedagem (v1) | Netlify (estático + Functions + Scheduled Functions) | `Planejado` | Destino definido pelo autor | — |

**Dependências críticas de terceiros:** brapi.dev, Banco Central (SGS), AwesomeAPI e CoinGecko. Nenhuma é obrigatória para o app funcionar: sem elas, os valores são informados à mão.

---

## 8. Visão de blocos de construção — obrigatória

### 8.1 Contêineres (C4 nível 2)

```mermaid
flowchart TB
  subgraph Browser["Navegador do usuário (um único contêiner: a SPA)"]
    UI["UI · React + shadcn/ui + Recharts<br/>src/features/*, src/components"]
    SY["Sincronizadores · hooks no AppShell<br/>useRecurrenceSync, useIndexesSync"]
    Q["Cache de dados · TanStack Query<br/>src/data/hooks.ts"]
    D["Domínio · TypeScript puro<br/>src/domain"]
    R["Repositórios · contratos async + Zod<br/>src/data"]
    LS[("localStorage<br/>chaves fpc:v1:* e fpc:meta")]
    MK["Clientes de mercado · fetch<br/>quotes.ts, bcb.ts, MarketSections.tsx"]
  end
  EXT["APIs públicas<br/>brapi · BCB SGS · AwesomeAPI · CoinGecko"]

  UI -->|"useCollection / useCollectionMutations"| Q
  UI -->|"chama funções puras"| D
  SY -->|"lê coleções"| Q
  SY -->|"calcula o que falta (domínio)"| D
  SY -->|"createMany / update"| R
  Q -->|"list / create / update / remove (async)"| R
  R -->|"JSON validado por Zod"| LS
  UI -->|"botões de atualizar"| MK
  SY -->|"índices diários"| MK
  MK -->|"HTTPS GET, JSON"| EXT
  UI -->|"grava preço, câmbio e índices"| R
```

Leitura: a UI nunca toca o `localStorage` direto. Ela calcula com o **domínio** e lê e grava pelos **repositórios**, através do TanStack Query. Os **sincronizadores** rodam ao abrir o app (materializam recorrências e atualizam índices) e usam as mesmas peças. Os **clientes de mercado** não têm cache próprio: o resultado de cada busca é gravado nos repositórios (`assets.price_micros`, `fx_rates`, `settings`) e passa a valer como "último valor conhecido". Na v1, só "Repositórios" ganha uma nova implementação (Supabase), e o cliente da brapi passa a chamar uma Netlify Function.

| Contêiner / bloco | Responsabilidade | Tecnologia | Interface exposta | Dependências |
|---|---|---|---|---|
| UI | Páginas, formulários, gráficos, tabelas | React, shadcn/ui, Recharts | Rotas do React Router (`src/App.tsx`) | Cache, Domínio, Clientes de mercado |
| Sincronizadores | Ao abrir o app: criar previstos de recorrências e alinhar os já criados (`useRecurrenceSync`); atualizar Selic, CDI e IPCA uma vez por dia (`useIndexesSync`) | Hooks React | Montados em `AppShell` | Cache, Domínio, Repositórios, Clientes de mercado |
| Cache de dados | Busca, cache e invalidação por coleção e perfil | TanStack Query | `useCollection(entidade)`, `useCollectionMutations(entidade)` | Repositórios |
| Domínio | Regras e cálculos financeiros puros | TypeScript | Funções e tipos de `src/domain` | Nenhuma |
| Repositórios | CRUD por coleção, com escopo do perfil ativo | TS + Zod; adaptador `localStorage` | `Repository<T>` (`data/contracts.ts`), objeto `repositories` | `localStorage` |
| Clientes de mercado | Buscar preços, câmbio e índices; devolver o que chegou e o que falhou | `fetch` + `AbortSignal.timeout` | `fetchPrices`, `fetchIbovespaChange` (`features/investments/quotes.ts`), `fetchBcbIndexes` (`features/settings/bcb.ts`), busca de câmbio em `MarketSections.tsx` | APIs públicas |

### 8.2 Componentes do contêiner Repositórios (C4 nível 3)

```mermaid
flowchart LR
  F["features/* e data/hooks.ts"] -->|"importa repositories"| C["data/index.ts<br/>composição"]
  C -->|"uma instância por coleção"| LSA["createLocalRepository()<br/>data/local/repository.ts"]
  C -.->|"v1, planejado"| SBA["Adaptador Supabase"]
  LSA -->|"read / write da coleção inteira"| ST["createLocalStore()<br/>data/local/storage.ts"]
  LSA -->|"schema.parse a cada leitura e escrita"| Z["schemas Zod<br/>domain/schemas.ts"]
  ST -->|"getItem / setItem"| LS[("localStorage")]
  SBA -.->|"supabase-js"| PG[("Postgres + RLS")]
```

Leitura: o adaptador é **um só, genérico**, instanciado para cada coleção com o seu schema e o seu escopo. A troca para o Supabase acontece em `data/index.ts`.

Componentes:
- **`data/contracts.ts`** — interface `Repository<T, I>` (`list`, `get`, `create`, `createMany`, `update`, `remove`, `removeMany`, `listAllProfiles`). Todos os métodos retornam `Promise`, mesmo no localStorage, para que a troca por rede não mude assinaturas.
- **`data/local/storage.ts`** — única peça que toca o `localStorage`: cada coleção numa chave `fpc:v1:<colecao>`, `fpc:meta` com `schemaVersion` (hoje 1) e `lastBackupAt`, medição de uso da cota (o aviso aparece a partir de 80% de ~5 MB; o objetivo de qualidade 3 fala em 70%, ver seção 20). Erros próprios: `CorruptCollectionError` (JSON danificado: nada é apagado) e `StorageFullError`; `NotFoundError` vem de `data/contracts.ts`.
- **`data/local/repository.ts`** — `createLocalRepository({ collection, schema, scope })`: valida com Zod, carimba `id`, `owner_id`, `created_at` e `updated_at`, e filtra pelo perfil ativo (`scope`). Coleções sem escopo (`profiles`, `group_members`, `fx_rates`) são compartilhadas entre perfis.
- **`data/index.ts`** — compõe as 21 coleções. A seleção por `VITE_DATA_BACKEND` está só no comentário: `Planejado` para a v1.
- **`data/hooks.ts`** — `useCollection` e `useCollectionMutations` (TanStack Query), com a chave `[coleção, perfil]`.
- **`data/backup.ts`** — exporta e importa o JSON de backup, recusando backups de versão de schema mais nova.

### 8.3 Regras de dependência

- `src/domain` não importa nada de `src/data`, `src/features`, React ou APIs de navegador.
- `src/features/*` não importa `src/data/local` nem `src/data/supabase` diretamente; só `src/data` (contratos e composição).
- Uma feature não importa arquivos internos de outra feature; o que for compartilhado vai para `src/components`, `src/lib` ou `src/domain`.
- Acesso a `localStorage` só dentro de `src/data/local`.
- Chamadas HTTP a APIs de mercado só nos clientes de mercado (`quotes.ts`, `bcb.ts`, `MarketSections.tsx`); o domínio só interpreta as respostas (por exemplo, `domain/indexes.ts#parseSgs`).

**Exceções conhecidas:** `features/settings/MarketSections.tsx` mistura tela e cliente HTTP (câmbio), e `features/finance` é usado por quase todas as features como camada compartilhada de leitura (`useFinance`, `usePlan`, `usePortfolio`). As duas estão registradas como dívida técnica (seção 18).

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
│   │                           #   recurrence (ocorrências, previstos e alinhamento), card-forecast
│   │                           #   (recorrências nas faturas futuras), debt (Price/SAC), fx, indexes
│   │                           #   (séries do BCB), projection, plan (projeção e renda comprometida),
│   │                           #   budget-copy, investments, import (OFX/CSV), split, trip, schemas (Zod)
│   ├── data/                   # contracts.ts, index.ts (repositórios), hooks.ts (TanStack Query),
│   │                           #   session.ts, backup.ts, local/ (localStorage "fpc:v1:*")
│   ├── features/               # uma pasta por tela: dashboard, transactions (+ ImportPage), accounts,
│   │                           #   cards, recurrences, categories, budget, wishes (+ cenários), reports,
│   │                           #   investments (+ quotes.ts), goals, debts, groups, trips, profiles,
│   │                           #   settings (+ bcb.ts, useIndexesSync), finance (useFinance, usePlan,
│   │                           #   usePortfolio, useRecurrenceSync)
│   ├── lib/                    # format.ts (moeda e datas pt-BR), utils.ts (cn)
│   └── test/setup.ts           # Vitest + jsdom
├── dist/ · test-results/       # gerados (build e Playwright); não versionar
└── (v1, planejado) netlify/functions/ · supabase/migrations/
```

Convenções: arquivos de componentes em `PascalCase.tsx`; hooks `useAlgo.ts`; código em inglês e textos de interface em pt-BR; testes unitários ao lado do arquivo (`*.test.ts`), e2e em `e2e/` (um arquivo por fase); organização por domínio em `features/`; `src/components/ui` é gerado pela CLI do shadcn e pode ser editado. Os comentários citam os requisitos do PRD (`RF-xx`) e as seções deste documento.

---

## 10. Modelo de dados

`Implementado` (conferido em 2026-12-09 contra `src/domain/schemas.ts`). O modelo é relacional para virar tabelas do Postgres sem mudança: cada coleção do `localStorage` é uma futura tabela, com `id` (UUID), `owner_id` (perfil), `created_at` e `updated_at`. Valores monetários são inteiros em menor unidade (`*_minor`) + `currency` (ISO 4217); taxas e câmbio são inteiros escalados (`*_ppm` = partes por milhão, `*_micros` = ×10⁶).

```mermaid
erDiagram
  PROFILE ||--o{ ACCOUNT : possui
  PROFILE ||--o{ CARD : possui
  PROFILE ||--o{ CATEGORY : possui
  PROFILE ||--|| SETTINGS : configura
  PROFILE ||--o{ GROUP_MEMBER : participa
  GROUP ||--o{ GROUP_MEMBER : tem
  ACCOUNT ||--o{ TRANSACTION : "account_id / to_account_id"
  CARD ||--o{ TRANSACTION : "card_id (compra) / to_card_id (pagamento)"
  CATEGORY ||--o{ TRANSACTION : classifica
  CATEGORY ||--o{ BUDGET : planeja
  RECURRENCE ||--o{ TRANSACTION : "materializa (status planned)"
  DEBT ||--o{ TRANSACTION : "parcelas pagas (debt_id)"
  GOAL ||--o{ TRANSACTION : "depósitos e retiradas (to_goal_id / from_goal_id)"
  ASSET ||--o{ ASSET_TRADE : tem
  ASSET_TRADE ||--o| TRANSACTION : "movimento na conta (asset_trade_id)"
  TRIP ||--o{ TRIP_EXPENSE : planeja
  TRIP ||--o{ TRANSACTION : "trip_id"
  WISH_LIST ||--o{ WISH_ITEM : contem
  GROUP ||--o{ TRANSACTION : "group_id (compartilhado)"

  TRANSACTION {
    uuid id
    uuid owner_id
    string kind "expense|income|transfer"
    string status "done|planned"
    date date
    int amount_minor
    string currency
    int fx_to_brl_micros "quando currency != BRL"
    uuid account_id
    uuid card_id
    string invoice_month "YYYY-MM, só compras no cartão"
    uuid to_account_id
    uuid to_card_id "pagamento de fatura"
    uuid category_id
    json installment "series_id, number, total"
    uuid recurrence_id
    uuid debt_id
    uuid trip_id
    uuid group_id
    string import_id "id externo do extrato"
  }
  CARD {
    uuid id
    int limit_minor
    int closing_day
    int due_day
    uuid payment_account_id
  }
  RECURRENCE {
    uuid id
    string kind "expense|income"
    string frequency "daily|weekly|monthly|yearly"
    date start_date
    date end_date "nulo = sem fim"
    uuid account_id
    uuid card_id
    bool active
    json skipped_dates
  }
  GROUP_MEMBER {
    uuid group_id
    uuid profile_id
    string role "owner|member"
    int share_bps "soma 10000"
  }
```

Leitura: quase tudo converge para `transactions`. Faturas, pagamentos de financiamento, movimentos de cofrinho e parcelas não têm tabela própria: são lançamentos com a chave certa preenchida. O que é **derivado** (fatura, limite usado, saldo, previsão de faturas, renda comprometida, projeção de 12 meses) é calculado no domínio a cada leitura e nunca gravado (ADR-12).

| Coleção (`fpc:v1:*`) | Descrição | Campos-chave | Relações |
|---|---|---|---|
| `profiles` *(compartilhada)* | Perfil (simulado no MVP; `auth.users` na v1) | `name`, `base_currency`, `monthly_income_minor` | dono de quase tudo |
| `groups`, `group_members` *(membros compartilhados)* | Grupo e membros com regra de divisão | `split_rule` (`income_proportional`/`custom`), `monthly_budget_minor`, `share_bps` | perfis |
| `accounts` | Corrente, poupança, carteira, corretora, VR, VA | `type`, `opening_balance_minor`, `opening_date`, `shared_group_ids` | lançamentos |
| `cards` | Cartão de crédito | `limit_minor`, `closing_day`, `due_day`, `payment_account_id` | lançamentos (`card_id`, `to_card_id`) |
| `categories` | Ganho ou gasto, um nível de subcategoria | `kind`, `parent_id`, `color`, `icon` | lançamentos, orçamentos |
| `transactions` | Ganho, gasto, transferência, pagamento de fatura, depósito em cofrinho | ver diagrama | quase todas |
| `recurrences` | Regra de repetição; `is_subscription` para assinaturas | `frequency`, `start_date`, `end_date`, `active`, `skipped_dates` | lançamentos previstos |
| `budgets` | Planejado por categoria e mês | `month`, `category_id`, `planned_minor` | categoria |
| `goals` | Cofrinhos e metas | `target_minor`, `due_date`, `account_id` | lançamentos (`to_goal_id`/`from_goal_id`) |
| `debts` | Financiamento ou empréstimo | `principal_minor`, `monthly_rate_ppm`, `installments`, `system` (`price`/`sac`), `first_due_date`, `extra_payments` | lançamentos (`debt_id`) |
| `assets`, `asset_trades` | Ativo (com último preço em `price_micros`) e operações (compra, venda, provento) | `asset_class`, `ticker`, `fixed_index` (`cdi`/`pre`/`ipca`/`selic`), `fixed_rate_ppm`; operação: `kind`, `income_type` | conta corretora, lançamentos |
| `wish_lists`, `wish_items` | Lista de desejos | item: `price_minor`, `installments`, `priority`, `purchased` | grupo opcional |
| `scenarios` | Simulações, com ajustes embutidos (`adjustments`) | `type`, `monthly_delta_minor`, `start_month`, `months`, `item_id` | itens de desejo |
| `trips`, `trip_expenses` | Viagem e gastos planejados; efetivar cria lançamentos | `budget_minor`, `start_date`, `end_date`, `group_id`; gasto: `transaction_ids` | lançamentos |
| `fx_rates` *(compartilhada)* | Câmbio por moeda e data | `currency`, `date`, `brl_micros`, `source` (`manual`/`api`) | — |
| `settings` | Preferências do perfil: índices e token da brapi | `selic_annual_ppm`, `cdi_annual_ppm`, `ipca_annual_ppm`, `indexes_source` (`manual`/`bcb`), `indexes_fetched_on`, `indexes_ref`, `brapi_token` | perfil |
| `import_profiles` | Mapeamento de colunas salvo por banco | `date_column`, `amount_column`, `date_format`, `invert_sign` | — |

**Compartilhamento com grupos:** não existe a tabela `shares` prevista na v1.0. O compartilhamento é um campo na própria entidade: `group_id` (lançamentos, recorrências, listas de desejo, viagens) e `shared_group_ids` (contas). As visões de grupo leem com `listAllProfiles()` e filtram por esses campos; na v1, essa regra vira política de RLS.

**Ciclo de vida da fatura (derivado, sem tabela)**

```mermaid
stateDiagram-v2
  [*] --> Futura: há compras ou recorrências previstas para o invoice_month
  Futura --> Aberta: o mês da fatura chega
  Aberta --> Fechada: passou o dia de fechamento
  Fechada --> ParcialmentePaga: transferência to_card_id menor que o total
  Fechada --> Paga: transferências to_card_id cobrem o total
  ParcialmentePaga --> Paga: saldo quitado
  Paga --> [*]
```

Leitura: o estado não é gravado. `invoiceClosingDate` e `invoiceDueDate` dizem em que fase a fatura está; `invoiceSummary` soma compras e pagamentos; `projectedCardCharges` acrescenta as recorrências que ainda não viraram lançamento. "Vencida" ainda não é sinalizada na interface (seção 20).

**Migração de schema e seed:** `fpc:meta.schemaVersion` (hoje 1) e `SCHEMA_VERSION` no backup; um backup de versão mais nova é recusado. Não existe `migrations.ts`: campos novos entram com `default()` no schema Zod e são preenchidos na primeira leitura (migração aditiva). Exemplo: na v1.2, `settings` ganhou `selic_annual_ppm` e `indexes_*` sem quebrar dados antigos. Mudança não aditiva (renomear ou remover campo) exige subir a versão e criar a primeira função de migração. Seed: categorias padrão em pt-BR (`domain/default-categories.ts`) ao criar um perfil.

**Ciclo de vida e LGPD:** no MVP os dados nunca saem do navegador; para as APIs de mercado só vão códigos de ativos, moedas e séries. O token da brapi fica em `settings` no `localStorage` e entra no backup JSON. Na v1: exclusão de conta apaga os dados do usuário em cascata; membros convidados podem sair de um grupo e retirar seus compartilhamentos; base legal: execução do serviço a pedido do titular.

---

## 11. Visão de execução e fluxo de dados (Data Flow) — obrigatória

`Implementado`. Sete fluxos, escolhidos por ensinarem as regras que mais pesam: a fatura, os previstos, a importação, a falha de dependência externa, a troca de perfil e as projeções derivadas.

### 11.1 Lançar um gasto no cartão parcelado (RF-01, RF-46)

```mermaid
sequenceDiagram
  actor U as Usuário
  participant F as TransactionForm
  participant D as domain/ledger
  participant R as repositories.transactions
  participant LS as localStorage
  participant Q as TanStack Query
  U->>F: valor, cartão, 3x, categoria, data
  F->>D: invoiceMonthFor(cartão, data)
  D-->>F: mês da 1ª fatura (data após o fechamento → mês seguinte)
  F->>D: splitInstallments(total, 3, 1ª fatura)
  D-->>F: 3 parcelas, uma por invoice_month, centavos na última
  F->>R: createMany(parcelas com o mesmo installment.series_id)
  R->>LS: setItem fpc:v1:transactions (uma escrita)
  F->>Q: invalidateQueries(transactions)
  Q-->>U: faturas, limite, saldo e Painel recalculados
```

Transacional: as N parcelas entram numa única escrita da coleção (tudo ou nada). Não é idempotente: enviar o formulário duas vezes cria duas compras. A fatura não é gravada: é o filtro `card_id + invoice_month` (ADR-12).

### 11.2 Materializar e alinhar recorrências ao abrir o app (RF-53, RF-54)

```mermaid
sequenceDiagram
  participant S as useRecurrenceSync (AppShell)
  participant D as domain/recurrence
  participant R as repositories.transactions
  S->>S: espera recurrences, transactions e cards carregarem
  loop cada regra
    S->>D: missingOccurrences(regra, existentes, início do mês, fim do mês seguinte)
    D-->>S: datas sem lançamento (ignora skipped_dates e regras pausadas)
    S->>D: plannedFields(regra, cartão, data)
    D-->>S: conta ou cartão, invoice_month pelo fechamento, valor, categoria
  end
  S->>D: plannedDrift(regras, cartões, lançamentos, início do mês)
  D-->>S: previstos que não batem mais com a regra (ex.: mudou de conta para cartão)
  S->>R: createMany(faltantes) e update(cada previsto desalinhado)
  S->>S: invalida transactions
```

Idempotente: a chave natural `recurrence_id + data` impede duplicar quando o app abre várias vezes; um `useRef` evita duas execuções simultâneas na mesma aba. Lançamentos realizados (`done`) e previstos de meses passados nunca são alterados. Além desta janela, as ocorrências são **projetadas em leitura** (11.6), não gravadas. Na v1, o mesmo código pode rodar numa Scheduled Function, com índice único no Postgres.

### 11.3 Importar extrato (RF-56, RF-57)

```mermaid
sequenceDiagram
  actor U as Usuário
  participant I as ImportPage
  participant P as domain/import + read-excel-file
  participant R as repositories.transactions
  U->>I: arquivo (OFX, CSV ou XLSX) + conta ou cartão
  I->>P: parseOfx ou parseCsv; XLSX via import() sob demanda
  P-->>I: cabeçalhos e linhas
  I->>P: guessMapping / mapRows (mapeamento salvo em import_profiles)
  P-->>I: linhas normalizadas (data, descrição, valor em centavos)
  I->>P: isPossibleDuplicate(linha, existentes) e suggestCategory(descrição, histórico)
  P-->>I: marca de duplicado + categoria sugerida
  I-->>U: revisão (incluir, editar categoria, ignorar)
  U->>I: importar
  I->>R: createMany(selecionadas, import_id = id externo)
```

Duplicado = mesmo valor e mesmo sentido a ±1 dia, ou o mesmo id externo do OFX (`import_id`). Linhas marcadas como duplicadas vêm desmarcadas. Não há "desfazer lote": não existe entidade de lote (seção 18).

### 11.4 Atualizar cotações e índices, com falha da API (RF-27, RF-28)

```mermaid
sequenceDiagram
  actor U as Usuário
  participant UI as Investimentos / Configurações
  participant M as quotes.ts · bcb.ts
  participant API as API pública
  participant R as repositories (assets, fx_rates, settings)
  U->>UI: Atualizar cotações / Buscar do Banco Central
  UI->>M: fetchPrices(ativos, token) / fetchBcbIndexes()
  par uma chamada por ticker ou série
    M->>API: HTTPS GET (BCB: timeout 15 s)
    alt resposta válida
      API-->>M: JSON
      M->>M: interpreta (BCB: parseSgs)
    else erro, timeout ou formato inesperado
      M->>M: marca como falha
    end
  end
  M-->>UI: encontrados e falhas
  UI->>R: grava só os encontrados
  UI-->>U: toast de sucesso, aviso parcial ("valor anterior mantido") ou erro
```

Ponto de falha e recuperação: cada ticker ou série é independente, e uma falha não derruba as outras. O que falhou mantém o último valor gravado e pode ser informado à mão. Não há retentativa automática nem cache em memória: o "cache" é o último valor persistido. Ações e FIIs sem token da brapi vão direto para "falhas".

### 11.5 Atualização diária dos índices (RF-28)

```mermaid
sequenceDiagram
  participant S as useIndexesSync (AppShell)
  participant D as domain/indexes
  participant M as bcb.ts
  participant R as repositories.settings
  S->>D: indexesStale(settings, hoje)?
  alt indexes_source = bcb e não buscado hoje
    S->>M: fetchBcbIndexes() (séries 432, 4389, 13522)
    M-->>S: leituras que chegaram
    S->>D: bcbPatch(settings, leituras, hoje)
    D-->>S: valores, datas de referência e fetched_on
    S->>R: update(settings)
  else manual ou já buscado hoje
    S->>S: nada a fazer
  end
```

A busca automática só acontece depois que o usuário escolhe o Banco Central uma vez; editar um índice à mão volta para `manual` e desliga a atualização (ADR-11). Falha silenciosa: mantém os valores e só tenta de novo quando o app for aberto outra vez.

### 11.6 Faturas futuras e renda comprometida (RF-32, RF-47)

```mermaid
sequenceDiagram
  participant P as CardsPage / Painel
  participant CF as domain/card-forecast
  participant PL as domain/plan
  P->>CF: projectedCardCharges(cartão, recorrências, lançamentos, hoje, +12 faturas)
  CF-->>P: cobranças previstas por invoice_month (pelo dia de fechamento)
  P->>PL: monthInputs(dados, 13)
  PL-->>P: por mês: ganhos, comprometido (cartões, contas, financiamentos), orçamento
  P->>PL: commitmentOf(próximo mês, renda do perfil)
  PL-->>P: total, partes, renda usada e % comprometido
```

Tudo é calculado em leitura e nada é gravado (ADR-12). As cobranças previstas aparecem com o selo "Previsto" e não entram no limite usado nem no valor de "Pagar fatura". A renda do % é a prevista para o mês (recorrências e lançamentos de ganho); sem ela, vale `profiles.monthly_income_minor`.

### 11.7 Trocar de perfil (grupos simulados, RF-59)

O seletor grava `activeProfileId` no Zustand (persistido) e invalida todo o cache do TanStack Query. A chave de cada consulta inclui o perfil, então os repositórios passam a filtrar pelo novo `owner_id`; as visões de grupo leem todos os perfis com `listAllProfiles()` e filtram por `group_id` e `shared_group_ids`. Na v1, o perfil ativo vem da sessão do Supabase Auth e o filtro é feito pela RLS.

---

## 12. Integrações e contratos

`Implementado`, exceto ações internacionais. Todas as chamadas são `GET` direto do navegador (as quatro APIs respondem com `access-control-allow-origin`); só vão códigos de ativos, moedas e séries.

| Integração | Endpoint | Autenticação | Limites de taxa | Timeout / retentativa | Quando cai | Contrato |
|---|---|---|---|---|---|---|
| Cotações B3 (brapi.dev) | `https://brapi.dev/api/quote/{TICKER}`, um ticker por chamada; Ibovespa: `/api/quote/%5EBVSP?range=5y\|1y\|3mo&interval=1d` | Token do usuário na query (`settings.brapi_token`) | Os do plano gratuito da brapi (a confirmar) | Sem timeout explícito; Ibovespa tenta 3 intervalos | Ticker vai para "falhas"; último `price_micros` mantido; preço manual | Lê `results[0].regularMarketPrice` e `historicalDataPrice`; campo ausente = falha |
| Banco Central (SGS) | `https://api.bcb.gov.br/dados/serie/bcdata.sgs.{432\|4389\|13522}/dados/ultimos/1?formato=json` | Nenhuma | Não documentados; no máximo 3 chamadas por dia por usuário | 15 s (`AbortSignal.timeout`); sem retentativa | Série mantém o valor anterior; aviso parcial ou erro na tela | `[{ data: "dd/MM/aaaa", valor: "13.65" }]`; validado por `parseSgs` (formato e faixa 0–1000%) |
| Câmbio (AwesomeAPI) | `https://economia.awesomeapi.com.br/json/last/{USD-BRL,EUR-BRL,…}` | Nenhuma | Não documentados | Sem timeout explícito | Mantém a última cotação em `fx_rates`; cotação manual | `{ USDBRL: { code, bid } }`; `bid` zerado ou inválido é ignorado |
| Cripto (CoinGecko) | `https://api.coingecko.com/api/v3/simple/price?ids=…&vs_currencies=…` | Nenhuma (endpoint público) | Baixo no plano público | Sem timeout explícito | Ativo vai para "falhas"; preço manual | `{ [id]: { [moeda]: preço } }` |
| Ações internacionais | `A definir` | `A definir` | — | — | Hoje: só preço manual | `Planejado` |

Séries do Banco Central usadas: **432** = meta Selic (% a.a.), **4389** = CDI anualizado na base 252 (% a.a.), **13522** = IPCA acumulado em 12 meses (%). São premissas anuais para estimar a renda fixa (RF-28), não a rentabilidade histórica exata do período.

Versionamento: nenhuma dessas APIs é versionada no caminho. Mudança de formato aparece como falha da integração, nunca como valor errado gravado. **Segredo:** o token da brapi fica no `localStorage` (é digitado em Configurações; não há `.env`), viaja na URL e entra no backup JSON. Aceitável para uso pessoal; na v1 sai do front para uma Netlify Function (seção 21).

---

## 13. Visão de implantação — obrigatória

```mermaid
flowchart LR
  subgraph MVP["MVP (agora)"]
    DEV["Notebook do Lucas<br/>npm run dev (Vite :5173)"]
    BRW["Navegador<br/>SPA + localStorage"]
    DEV -->|"HTTP localhost: bundle JS"| BRW
    BRW -->|"HTTPS GET direto (CORS)"| APIS["brapi · BCB · AwesomeAPI · CoinGecko"]
  end
  subgraph V1["v1 (planejado)"]
    NET["Netlify CDN<br/>build estático"]
    FN["Netlify Functions<br/>/proxy/brapi + agendadas"]
    SB["Supabase<br/>Postgres + Auth + RLS"]
    B2["Navegador"] -->|"HTTPS"| NET
    B2 -->|"HTTPS supabase-js (JWT)"| SB
    B2 -->|"HTTPS /proxy/*"| FN
    B2 -->|"HTTPS GET direto: BCB, câmbio, cripto"| APIS2["APIs públicas sem chave"]
    FN -->|"HTTPS token no servidor"| BR2["brapi"]
    FN -->|"service role (só servidor)"| SB
  end
```

Leitura: no MVP o Vite só entrega o bundle; os dados nunca saem do navegador e as chamadas de mercado vão direto do navegador às APIs. Na v1, o navegador fala direto com o Supabase (protegido por RLS) e com as APIs públicas que não exigem chave; só a brapi, que exige token, passa por uma Function. A chave de serviço do Supabase e os tokens nunca vão para o navegador.

| Ambiente | Como roda | Dados | Diferenças |
|---|---|---|---|
| Desenvolvimento (MVP) | `npm run dev` | `localStorage` do navegador | Sem login; token da brapi digitado em Configurações |
| Testes (MVP) | `npm test` (Vitest) e `npm run e2e` (Playwright sobe o Vite em :5173) | Contexto de navegador novo (e `localStorage` vazio) a cada teste | APIs de mercado simuladas com `page.route` onde o teste depende delas |
| Preview (v1) | Deploy Previews do Netlify por branch | Projeto Supabase de desenvolvimento | Dados de teste |
| Produção (v1) | Netlify (branch `main`) | Projeto Supabase de produção | Login real, backups do Supabase |

**CI/CD:** `Planejado` — não há `.github/workflows` nem `netlify.toml`. Hoje os portões são locais e manuais antes de cada commit: `npm run lint` (oxlint), `npm run typecheck` (`tsc -b`), `npm test` e `npm run e2e`. Plano: GitHub Actions em cada PR com os mesmos comandos e `vitest run --coverage` (portão: 90% em `src/domain`); na v1, o Netlify faz build e deploy da `main` e o rollback é o "Publish deploy" de uma versão anterior. Segredos: no MVP, só o token da brapi, guardado pelo próprio usuário no `localStorage`; na v1, variáveis de ambiente do Netlify e secrets do Supabase. Valores nunca entram no repositório nem neste documento.

---

## 14. Conceitos transversais

Conferido em 2026-12-09. Onde o planejado na v1.0 não foi construído, isso está dito.

- **Segurança (v1.3, detalhes e riscos em [SECURITY.md](SECURITY.md)):**
  - **Login:** e-mail confirmado, senha de 12 ou mais caracteres e TOTP obrigatório a cada entrada (`features/auth`). Logout após 15 minutos de inatividade.
  - **Autorização:** só no banco. RLS em todas as 22 tabelas, nada para `anon`, e toda política exige `aal2`. Compartilhamento somente leitura para membros de grupo, e só por convite.
  - **Navegador:** CSP no build e cabeçalhos HTTP em `public/_headers`. Nenhum `dangerouslySetInnerHTML`, e toda linha lida ou gravada passa pelo Zod. Upload de backup limitado a 20 MB.
  - **Pontos abertos:** a sessão fica no `localStorage`; o token da brapi fica na tabela `settings` (protegido por RLS, mas visível ao front).
  - **Modo local:** só para testes e sem senha.
- **Tratamento de erros:** erros tipados só na camada de dados (`CorruptCollectionError`, `StorageFullError`, `NotFoundError`); validação de formulário com mensagens em pt-BR junto ao campo; falhas de rede viram retorno `{ encontrados, falhas }` e toast (sonner) com sucesso, aviso parcial ou erro. Não existe Error Boundary: um erro inesperado de renderização derruba a tela (dívida técnica).
- **Logs e métricas:** não há telemetria nem eventos de produto no MVP. Os testes e2e falham em qualquer erro ou aviso de console, que funciona como o "alarme" do ambiente local. v1: logs do Netlify e do Supabase; ferramenta de monitoramento `A definir`.
- **Cache e desempenho:** TanStack Query com `staleTime: Infinity` e `retry: false`; cada mutação invalida a coleção afetada. Valores derivados (saldos, faturas, projeções, renda comprometida) são recalculados com `useMemo` a cada mudança. Não há cache de cotações: vale o último valor gravado. O XLSX é carregado sob demanda (`import()`); o resto do app vai num bundle único (dívida técnica). Listas não são virtualizadas.
- **Transações e consistência:** cada mutação reescreve a coleção inteira numa operação síncrona (atômica por coleção). Transferência e pagamento de fatura são **um** lançamento (com `to_account_id`/`to_card_id`), então não tocam duas coleções. Operações que tocam duas coleções (operação de investimento + movimento na conta; efetivar gasto de viagem) gravam em sequência **sem rollback**: se a segunda falhar, a primeira fica (risco baixo no `localStorage`; na v1, viram RPCs do Postgres).
- **Concorrência e segundo plano:** os sincronizadores (`useRecurrenceSync`, `useIndexesSync`) rodam ao abrir o app, com trava por `useRef` contra execução dupla na mesma aba. Não há sincronização entre abas: o evento `storage` previsto na v1.0 não foi implementado, então duas abas abertas podem mostrar dados desatualizados até recarregar. O evento próprio `fpc:changed` só atualiza o aviso de armazenamento na mesma aba.
- **Moeda, fuso e datas:** `Money { amountMinor, currency }`; lançamentos em moeda estrangeira guardam `fx_to_brl_micros` do dia; contas em outra moeda usam a cotação mais recente de `fx_rates`. Datas de calendário como `YYYY-MM-DD` e meses como `YYYY-MM`, sem hora; "hoje" vem do relógio local do navegador (o `@date-fns/tz` está instalado, mas não é usado). Exibição pt-BR (`Intl`, date-fns `ptBR`).
- **Estratégia de testes:** TDD no domínio com Vitest (109 testes em 13 arquivos em 2026-12-09), com os critérios de aceite do PRD como casos; teste do repositório local (a mesma suíte deve rodar contra o Supabase na v1). E2E com Playwright (36 testes): um arquivo por fase com os fluxos do PRD, axe (WCAG 2.2 AA) em cada fluxo, celular (Pixel 7) passando por todas as telas sem rolagem horizontal, e "reduzir movimento". APIs externas são simuladas com `page.route` quando o teste depende delas. Os testes falham em qualquer erro ou aviso no console. Tudo roda localmente antes de cada commit; não há CI (seção 13).
- **Versionamento de dados:** `schemaVersion` no `localStorage` e no backup; migração aditiva por `default()` do Zod; backup de versão mais nova é recusado (seção 10).

---

## 15. Observabilidade e operação

MVP: sem SLO (app local, um usuário). Saúde observável no próprio app:
- **Configurações:** uso do `localStorage` e data do último backup.
- **Aviso no topo** quando o armazenamento passa de 80% da cota estimada.
- **Origem e data dos índices** (Banco Central ou manual, com a data de referência de cada série) e de cada cotação de câmbio (buscada ou manual).
- **Falhas de cotação** listadas na tela de Investimentos, com campo para preço manual.

Ainda não existem o status por provedor nem a versão do schema na tela, previstos na v1.0.

Backup: exportação JSON manual, sem lembrete automático (o lembrete semanal previsto não foi implementado). A restauração recusa backups de versão mais nova, e o teste de ida e volta está em `data/backup.test.ts`. RPO = tempo desde o último backup exportado; RTO = minutos (importar o JSON). Responsável: o próprio usuário.

v1: SLO e alertas `A definir` conforme os planos do Netlify e do Supabase; backups diários do Supabase (conforme o plano) e exportação JSON mantida.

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
| ADR-08 | Recorrências materializadas sob demanda e idempotentes | 2026-12-06 | Substituída por ADR-13 |
| ADR-09 | shadcn/ui + ReUI + Recharts para a interface | 2026-12-06 | Aceita |
| ADR-10 | Supabase + Netlify Functions como backend da v1 | 2026-12-06 | Substituída por ADR-14 |
| ADR-11 | Selic, CDI e IPCA do Banco Central, direto do navegador, com atualização diária opcional | 2026-12-09 | Aceita |
| ADR-12 | Faturas, previsões e totais derivados em leitura, sem tabela própria | 2026-12-09 | Aceita (registra decisão já praticada desde a Fase 1) |
| ADR-13 | Recorrências: janela até o fim do mês seguinte, previstos seguem a regra, o resto é projetado | 2026-12-09 | Aceita |
| ADR-14 | Supabase direto do navegador, com RLS que exige MFA e grupos por convite | 2026-12-09 | Aceita |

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
- **Status:** Substituída por ADR-13 em 2026-12-09 (a janela implementada é outra e os previstos passaram a seguir as edições da regra).

**ADR-09 — shadcn/ui + ReUI + Recharts**
- **Contexto:** app com muitas tabelas, filtros e gráficos; visual "amigável e colorido" com acessibilidade AA.
- **Decisão:** shadcn/ui como base, ReUI para Data Grid e filtros, Recharts via shadcn charts; tokens de cor por categoria definidos no `DESIGN.md`.
- **Alternativas:** Untitled UI React (recusado: o kit Figma é pago e não há Figma no fluxo); Kibo UI (complementar, se faltar algum componente).
- **Consequências:** componentes viram código do projeto (fácil de estilizar); é preciso disciplina de tokens para o colorido não quebrar o contraste.

**ADR-10 — Supabase + Netlify Functions na v1** *(Substituída por ADR-14 em 2026-12-09)*
- **Contexto:** o destino final é Netlify + Supabase; o Netlify não mantém servidor Node permanente.
- **Decisão proposta:** sem API própria; o front fala com o Supabase (RLS) e com Netlify Functions para proxy de cotações, tarefas agendadas e operações privilegiadas.
- **Alternativas:** API Node/NestJS ou Python/FastAPI hospedada fora (Render, Railway) — recusada por ora: mais uma peça para manter sem ganho claro.
- **Consequências:** regras de acesso vivem nas políticas de RLS (precisam de testes); a decisão final fica para quando o autor pedir a ligação (seção 21).
- **Status:** Substituída por ADR-14: o Supabase foi adotado; as Functions ficaram para quando houver segredo de servidor (token da brapi).

**ADR-11 — Índices do Banco Central direto do navegador, com atualização diária opcional**
- **Contexto:** a renda fixa (RF-28) usa premissas anuais de CDI, IPCA e, com o Tesouro Selic, Selic. Digitá-las à mão deixava os valores velhos sem que o usuário percebesse. O SGS do Banco Central é público, gratuito, sem chave e responde com CORS liberado (verificado em 2026-12-09).
- **Decisão:** buscar o último valor das séries 432 (meta Selic), 4389 (CDI anualizado) e 13522 (IPCA em 12 meses) direto do navegador (`features/settings/bcb.ts`), interpretando no domínio (`domain/indexes.ts`). O botão "Buscar do Banco Central" grava os valores e passa `indexes_source` para `bcb`; a partir daí, `useIndexesSync` atualiza uma vez por dia ao abrir o app. Editar um índice à mão volta para `manual` e desliga a atualização. A Selic virou indexador de renda fixa (`fixed_index = 'selic'`, Selic + taxa).
- **Alternativas consideradas:** proxy do Vite ou Function (recusada: o SGS aceita CORS e não tem segredo); atualizar sempre, sem opção (recusada: apagaria premissas que o usuário escolheu digitar, por exemplo para simular cenários); usar o histórico diário do CDI para calcular a rentabilidade exata de cada aplicação (adiada: mais chamadas e mais dados; ver seção 17); IPCA do mês (série 433) em vez do acumulado em 12 meses (recusada: a renda fixa usa taxa anual).
- **Consequências:** índices atuais sem digitação e com data de referência visível; dependência de uma API sem SLA, mitigada por manter o último valor. O cálculo continua uma estimativa (taxa anual atual aplicada ao período todo), não a rentabilidade histórica.

**ADR-12 — Faturas, previsões e totais derivados em leitura**
- **Contexto:** a v1.0 previa tabelas `invoices`, `price_quotes` e `shares`. Ao construir, ficou claro que estado gravado de fatura pode divergir dos lançamentos (compra editada, pagamento excluído), e que recorrências sem fim não cabem como linhas gravadas.
- **Decisão:** a fatura é o conjunto de lançamentos com `card_id + invoice_month`; fechamento, vencimento, total, pago e em aberto são calculados (`domain/ledger.ts`). As cobranças futuras de recorrências, a projeção de 12 meses e a renda comprometida também são calculadas em leitura (`card-forecast.ts`, `plan.ts`). Compartilhamento é campo na entidade (`group_id`, `shared_group_ids`).
- **Alternativas consideradas:** tabela `invoices` com status (recusada: duplicaria a verdade e exigiria reconciliação); materializar todas as ocorrências futuras (recusada: regra sem fim geraria linhas infinitas e edições em massa).
- **Consequências:** uma única fonte de verdade e nenhuma reconciliação; o custo é recalcular a cada renderização, desprezível no volume do MVP. Na v1, se o Painel passar de 1 s, as agregações viram views no Postgres (seção 17).

**ADR-13 — Recorrências: janela curta materializada, previstos alinhados, resto projetado** *(substitui a ADR-08)*
- **Contexto:** a ADR-08 previa materializar até 60 dias. O código materializa do início do mês atual ao fim do mês seguinte. Em 2026-12-09 apareceram dois problemas: faturas além dessa janela não mostravam recorrências sem fim, e editar uma regra (por exemplo, de conta para cartão) deixava os previstos já criados no lugar antigo.
- **Decisão:** manter a materialização idempotente (chave `recurrence_id + data`) até o fim do mês seguinte; a cada abertura, `plannedDrift` realinha os previstos do mês atual em diante com a regra (conta ou cartão, `invoice_month`, valor, descrição, categoria e grupo), sem tocar realizados; além da janela, as ocorrências são projetadas em leitura (ADR-12).
- **Alternativas consideradas:** materializar 12 meses (recusada: muitas linhas e mais edições a propagar); atualizar os previstos só na tela de edição da regra (recusada: não corrigiria dados já desalinhados nem edições feitas por outros caminhos).
- **Consequências:** faturas futuras e Painel mostram o planejado sem gravar o futuro; dados antigos se corrigem sozinhos ao abrir o app. Pendência: pausar uma regra ou encurtar a data de fim ainda não remove os previstos já criados (seção 18).

**ADR-14 — Supabase direto do navegador, com RLS que exige MFA e grupos por convite** *(substitui a ADR-10)*
- **Contexto:** em 2026-12-09 o autor pediu a ligação com o Supabase (projeto `fygrwbjzrbdzalihgiyb`), que cada usuário veja só os próprios dados e segurança "nem que seja exagerada". Decisões do autor: senha + MFA obrigatório; grupos mantidos com convite por e-mail; SQL gerado e colado por ele no SQL Editor (nenhuma credencial administrativa sai da conta dele); dados locais atuais associados à conta dele.
- **Decisão:** o front fala direto com o PostgREST do Supabase pela chave anon. Toda a autorização mora no banco: RLS em todas as tabelas, sem permissão para `anon`, e todas as políticas passam por `app.uid()`, que só devolve o usuário em sessão `aal2`. Compartilhamento em grupo é só leitura, decidido por funções `security definer` no schema `app` (não exposto). Os `WITH CHECK` impedem apontar dados para grupos ou viagens alheios. A entrada em grupo acontece só pela RPC `accept_group_invite`. O adaptador `createSupabaseRepository` cumpre o mesmo contrato `Repository` (paginação de 1000, validação Zod na leitura e na escrita, `keepIds` para migrar dados com referências) e é escolhido por `VITE_DATA_BACKEND`, com `local` só nos testes. `fx_rates` passou a ser por usuário. A migração dos dados locais (`cloud-import.ts`) leva um perfil por vez, é reexecutável (pula ids já existentes) e descarta vínculos com grupos que não vêm junto.
- **Alternativas consideradas:**
  - Netlify Functions como API: recusada por ora, porque não há segredo de servidor ainda e seria mais uma peça.
  - MFA só no front: recusado, porque uma sessão só com senha leria tudo pela API.
  - Link mágico: recusado pelo autor; o e-mail vira fator único.
  - Remover grupos: recusado pelo autor.
  - Supabase CLI com `db push`: recusado, porque exigiria credencial do banco fora da conta.
- **Consequências:**
  - A segurança não depende do front. As regras têm 32 testes automáticos com a migração real rodando em PGlite (`supabase/tests/rls.test.ts`).
  - Toda tabela nova exige política e teste.
  - Perder o autenticador exige intervenção manual no painel.
  - A sessão fica no `localStorage` (mitigado com CSP).
  - Operações em duas tabelas continuam sem transação (risco maior na rede; seção 18).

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
| Rentabilidade da renda fixa pelo histórico diário do CDI e do IPCA (SGS com intervalo de datas) em vez da taxa anual atual | Diferença entre o saldo estimado e o extrato da corretora acima de 1% em alguma aplicação |
| Proventos (dividendos, JCP, rendimentos de FII) sugeridos pela brapi para o usuário confirmar | Mais de 10 ativos de renda variável na carteira, ou proventos esquecidos no fechamento do mês |
| Token da brapi em Netlify Function (`/proxy/brapi`) | Primeiro deploy público (v1) |
| Virtualizar listas (TanStack Virtual) | Lançamentos acima de 2.000 por perfil ou rolagem abaixo de 60 fps |
| Sincronização entre abas (evento `storage` invalidando o TanStack Query) | Primeiro relato de dado sobrescrito por uma aba antiga |

**Deixado simples de propósito:** sem servidor, sem autenticação real e sem sincronização entre dispositivos no MVP, porque o objetivo é validar o produto com custo zero. Também de propósito: faturas e projeções calculadas a cada leitura, sem cache nem tabela (ADR-12), e índices como uma taxa anual única (ADR-11).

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
| API do Banco Central fora do ar ou com formato alterado | Baixa | Médio | Cada série é independente; `parseSgs` rejeita formato inesperado; mantém o último valor; entrada manual | Lucas |
| Índices anuais aplicados ao período inteiro distorcerem o saldo da renda fixa | Média | Médio | Data de referência visível; evolução para histórico diário (seção 17) | Lucas |
| Duas abas abertas sobrescreverem dados uma da outra | Baixa | Médio | Uso de uma aba; sincronização entre abas (seção 17) | Lucas |
| Erro inesperado de renderização derrubar a tela inteira | Baixa | Médio | Testes e2e sem erros de console; Error Boundary (dívida técnica) | Lucas |

**Dívida técnica (planejada)**

| Item | Por que existe | O que custa manter assim | Como pagar | Prioridade |
|---|---|---|---|---|
| Armazenamento em localStorage | Restrição do MVP | Limite de cota; sem sincronização | Seção 21 | Alta (na v1) |
| Perfis simulados sem senha | Testar grupos sem backend | Nenhuma segurança real | Supabase Auth | Alta (na v1) |
| Token de cotação no front | Sem servidor | Exposição no bundle | Netlify Functions | Alta (na v1) |
| Recorrências processadas só ao abrir o app | Sem agendador | Lançamentos só aparecem quando o app é aberto | Scheduled Function | Média |
| Bundle único acima de 500 kB (aviso do Vite) | Todas as telas no mesmo pacote (o read-excel-file já é carregado sob demanda) | Primeiro carregamento mais lento, sobretudo no celular | `React.lazy` por rota (Recharts só onde é usado) | Média (antes do deploy) |
| Previstos de recorrência pausada ou com data de fim encurtada continuam gravados | A ADR-13 alinha campos, mas não remove ocorrências | Faturas e Painel mostram cobranças que não vão acontecer | Remover em `useRecurrenceSync` os previstos de regras inativas ou após `end_date` | Média |
| Sem Error Boundary | Não construído na Fase 0 | Um erro de renderização mostra tela em branco | Error Boundary por rota com "voltar" e "exportar backup" | Média |
| Sem sincronização entre abas | O evento `storage` não foi implementado | Aba antiga pode gravar por cima de dados novos | Ouvir `storage` e invalidar o TanStack Query | Baixa |
| Gravação em duas coleções sem rollback | Investimento + movimento na conta; efetivar gasto de viagem | Falha no meio deixa metade gravada | RPC no Postgres (v1) ou escrita multi-chave no adaptador local | Baixa |
| React Hook Form instalado e não usado | Previsto na v1.0; formulários ficaram em `useState` | Dependência morta no `package.json` | Remover a dependência ou adotar nos formulários longos | Baixa |
| Camada de leitura compartilhada em `features/finance` e cliente HTTP dentro de `MarketSections.tsx` | Crescimento orgânico das fases | Fere a regra "feature não importa outra feature" (8.3) | Mover `finance` para `src/data` ou `src/app` e extrair `fx-client.ts` | Baixa |
| Sem entidade de lote de importação | `import_id` guarda só o id externo de cada linha | Não dá para desfazer uma importação inteira | Coleção `import_batches` e `import_batch_id` no lançamento | Baixa |

---

## 19. Processo de desenvolvimento com agentes

Combinação escolhida a partir do vault "Claude" do Obsidian. Regra do vault: **um único fluxo coerente**, sem duas skills fazendo a mesma etapa.

| Etapa | Ferramenta | Observação |
|---|---|---|
| Processo de engenharia | **Superpowers** (`/plugin install superpowers@claude-plugins-official`) | Escolhido pelo autor. Não usar as skills de `mattpocock-skills` em paralelo (sobreposição: grill/to-spec/tdd/code-review). |
| Desenho da fase | `brainstorming` → `writing-plans` | O PRD e este documento são a entrada; o plano de cada fase vai para `docs/superpowers/plans/`. |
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
| ~~ADR-10: confirmar Supabase + Netlify Functions~~ Respondido na ADR-14: Supabase direto; Functions só quando houver segredo de servidor. | — | v1.3 |
| Tornar o repositório do GitHub privado (hoje é público e expõe o e-mail do autor no histórico) | Lucas | Imediato |
| Região do projeto Supabase: é `sa-east-1`? (LGPD, transferência internacional) | Lucas | Antes de outros usuários |
| Códigos de recuperação ou segundo autenticador de reserva para quem perder o celular | Lucas | Antes de outros usuários |
| ~~Qual provedor de cotação usar?~~ Respondido: brapi (ações, FIIs, Ibovespa; exige token gratuito em Configurações), CoinGecko (cripto, sem token), AwesomeAPI (moedas). Sem token, o preço é informado à mão. | — | Fase 3 |
| ~~Chamada direta ou proxy do Vite?~~ Respondido: as três aceitam chamada direta do navegador; o proxy ficou vazio. Na v1 o token da brapi vai para uma Function. | — | Fase 3 |
| ~~Supabase Auth com link mágico ou senha?~~ Respondido: senha + TOTP obrigatório (ADR-14). | — | v1.3 |
| Manter o `localStorage` mesmo se a cota apertar, ou aceitar IndexedDB antes da v1? | Lucas | Quando o gatilho da seção 17 ocorrer |
| ~~Iniciar o repositório Git?~~ Feito: um commit por fase em `main`. | — | Fase 0 |
| Divergência: o objetivo de qualidade 3 fala em aviso a 70% da cota; o código avisa a 80% (`StorageWarning.tsx`). Qual vale? | Lucas | Próxima revisão |
| Divergência: a ADR-09 inclui o ReUI, que não foi adotado (tabelas são HTML simples). Registrar uma ADR que substitua a ADR-09 ou adotar o ReUI quando o RNF-01 exigir? | Lucas | Quando o gatilho de virtualização ocorrer |
| Na renda comprometida do Painel, a fatura conta no mês de referência (`invoice_month`) ou no mês do vencimento? Hoje: mês de referência, igual à projeção | Lucas | Próxima revisão |
| "Copiar valores para… o ano atual" em dezembro não tem meses; deve passar a cobrir o ano seguinte? | Lucas | Próxima revisão |
| A Selic do SGS é a **meta** (série 432). Para o Tesouro Selic, usar a Selic efetiva (série 1178) seria mais fiel? | Lucas | Próxima revisão |
| Limites de taxa do plano gratuito da brapi e se ele inclui proventos | Lucas | Antes de implementar proventos |

---

## 21. Roteiro de migração para Supabase + Netlify (para usar depois)

Checklist para quando o autor pedir a ligação. Pensado para ser executado em uma sessão.

**Pré-requisitos (Lucas)**
- [ ] Criar projeto no Supabase (região mais próxima: São Paulo, se disponível no plano) e anotar `Project URL` e `anon key`.
- [ ] Criar site no Netlify ligado ao repositório Git (branch `main`).
- [ ] Gerar token da API de cotações para uso no servidor.

**Banco**
1. Criar `supabase/migrations/0001_init.sql` a partir da seção 10: uma tabela por coleção, mesmos nomes de colunas, `id uuid primary key default gen_random_uuid()`, `owner_id uuid references auth.users`, valores em `bigint`.
2. Índices: `transactions(owner_id, date)`, `transactions(recurrence_id, date) unique where recurrence_id is not null`, `transactions(card_id, invoice_month)` (a fatura é derivada, ADR-12).
3. Ativar RLS em **todas** as tabelas. Política base: `owner_id = auth.uid()` **ou** existe `shares` da entidade para um grupo em que `auth.uid()` é membro (só leitura para quem não é dono).
4. Trocar `profiles` simulados por `profiles` ligados a `auth.users` (trigger `on auth.users insert`).
5. Funções RPC para operações multi-tabela: `create_transfer`, `pay_invoice`, `create_installments`.

**Código**
6. `npm install @supabase/supabase-js`; criar `src/data/supabase/*Repository.ts` implementando os mesmos contratos de `src/data/contracts.ts`.
7. Rodar a suíte de testes de contrato contra o adaptador Supabase (projeto de desenvolvimento).
8. `VITE_DATA_BACKEND=supabase`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` nas variáveis do Netlify.
9. Trocar o seletor de perfis por login (Supabase Auth) e convite para grupos.

**Netlify**
10. `netlify.toml`: `build.command = "npm run build"`, `publish = "dist"`, redirects em `public/_redirects` (`/app/*` para a SPA, endereços antigos com 301; ver `docs/landing.md`), e `/proxy/* → /.netlify/functions/:splat`.
11. Criar `netlify/functions/brapi` e apontar `features/investments/quotes.ts` para `/proxy/brapi` (token em variável de ambiente do Netlify, sem prefixo `VITE_`, e removido de `settings`). BCB, AwesomeAPI e CoinGecko continuam diretos do navegador.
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
| Fatura (`invoice_month`) | Mês de referência da fatura de uma compra no cartão: o mês da compra, ou o seguinte se ela foi depois do dia de fechamento. |
| Previsto | Lançamento com `status = planned` (ainda não aconteceu) ou cobrança projetada de recorrência; não move saldo. |
| Renda comprometida | Soma do que já está previsto para um mês (faturas, contas e recorrências, parcelas de financiamento) sobre a renda esperada do mês. |
| SGS | Sistema Gerenciador de Séries Temporais do Banco Central; fonte da Selic (432), CDI (4389) e IPCA 12 meses (13522). |
| ppm / micros | Inteiros escalados: 13,65% a.a. = 136.500 ppm; R$ 5,4321 = 5.432.100 micros. |

**Referências:** [PRD.md](PRD.md) · [DESIGN.md](DESIGN.md) e [PRODUCT.md](PRODUCT.md) (interface; este documento não repete tokens nem componentes) · API do SGS: `https://api.bcb.gov.br/dados/serie/bcdata.sgs.{codigo}/dados` · brapi: `https://brapi.dev` · vault Obsidian "Claude": notas Superpowers, Impeccable, shadcn ui, ReUI, Playwright MCP, Desenvolvimento, Design de Websites e Aplicações.
