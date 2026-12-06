# Fase 0 — Fundação: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deixar o Trilha abrindo no navegador com perfis, contas, categorias e backup funcionando sobre a camada de repositórios em localStorage, no visual escolhido, com o painel como primeira tela.

**Architecture:** SPA React + Vite. Regras em `src/domain` (TypeScript puro, TDD), acesso a dados em `src/data` (contratos assíncronos + adaptador localStorage), telas em `src/features/*` via TanStack Query. Ver `System-Design.md` seções 6–10.

**Tech Stack:** React 19, Vite 8, TypeScript 7 (strict), Tailwind CSS 4, TanStack Query, Zustand, Zod, React Router, React Hook Form, Recharts, Vitest, Playwright, oxlint, npm.

**Spec:** `PRD.md` (F-08, F-09, F-18, F-20; RNF-02, RNF-04, RNF-06, RNF-08, RNF-10) e `System-Design.md`. Visual: `PRODUCT.md` + direção registrada em `.impeccable/surfaces/`.

## Global Constraints

- Dinheiro sempre `{ amountMinor: number (inteiro), currency: string ISO 4217 }`; nunca `float` em cálculo (RNF-02).
- Datas de calendário como string `YYYY-MM-DD`; fuso America/Sao_Paulo; exibição pt-BR (RNF-08).
- `localStorage` só dentro de `src/data/local`; chaves `fpc:v1:<colecao>` e `fpc:meta` (System-Design 8.2).
- Colunas em `snake_case`, ids `crypto.randomUUID()`, `owner_id`, `created_at`, `updated_at` em toda entidade (ADR-06).
- Interface em português do Brasil, tom "próximo e leve" (PRODUCT.md).
- Contraste WCAG AA; cor nunca é o único portador de significado (RNF-06).

## Review Focus

1. Valor digitado com vírgula e ponto pt-BR ("1.234,56", "1234,5", "-80") vira centavos exatos; entrada inválida é recusada, não arredondada em silêncio.
2. Divisão de um valor em partes (parcelas ou membros) soma exatamente o total, com a sobra de centavos na última parte.
3. Backup exportado e reimportado em perfil vazio reproduz 100% dos registros; backup de versão de schema desconhecida é recusado com mensagem clara.
4. Dados corrompidos no localStorage (JSON inválido ou fora do schema) não derrubam o app: a coleção é isolada e o usuário é avisado.
5. Trocar de perfil nunca mostra contas ou categorias de outro perfil.

---

### Task 1: Núcleo de dinheiro (`src/domain/money.ts`)

**Interfaces — Produces:** `type Money`, `money(amountMinor, currency)`, `parseAmount(text, currency): Money | null`, `add`, `subtract`, `allocate(total, weights: number[]): Money[]`, `splitEqually(total, n)`, `formatMoney(m, locale?)`, `currencyDigits(currency)`.

- [ ] Testes: parse pt-BR, soma de moedas diferentes lança erro, `allocate` soma o total e joga sobra na última parte, `splitEqually(R$ 10,00, 3)` = 3,33 / 3,33 / 3,34, formatação pt-BR de BRL e USD.
- [ ] Implementar até passar; commit.

### Task 2: Divisão do grupo (`src/domain/split.ts`)

**Interfaces — Consumes:** `allocate`. **Produces:** `splitByIncome(total, members: {id, incomeMinor}[])`, `splitByShares(total, members: {id, shareBps}[])`, `validateShares(bps[])`.

- [ ] Testes: critério de aceite RF-35 (R$ 1.000 com rendas 6.000/4.000 → 600/400); shares precisam somar 10.000.
- [ ] Implementar; commit.

### Task 3: Schemas e entidades (`src/domain/schemas.ts`)

**Produces:** schemas Zod e tipos `Profile`, `Account` (`checking|savings|wallet|brokerage|meal_voucher|food_voucher`), `Category` (`income|expense`, `parent_id`, `color`, `icon`), `Group`, `GroupMember`.

- [ ] Testes de validação (conta sem moeda é recusada; categoria com pai de outro tipo é recusada pelo serviço da Task 5).
- [ ] Implementar; commit.

### Task 4: Armazenamento local (`src/data/local/storage.ts`) e contratos (`src/data/contracts.ts`)

**Produces:** `LocalStore` com `read(collection)`, `write(collection, rows)`, `meta()`, `usage(): {bytes, ratio}`; `Repository<T>` com `list(filter)`, `get(id)`, `create`, `update`, `remove`; `createLocalRepository(collection, schema, scope)`.

- [ ] Testes (jsdom): isolamento por `owner_id`; JSON corrompido gera `CorruptCollectionError` sem apagar o dado original; `usage` mede bytes.
- [ ] Implementar; commit.

### Task 5: Backup (`src/data/backup.ts`)

**Produces:** `exportBackup(): BackupFile`, `importBackup(file, mode: 'replace')`, `BACKUP_SCHEMA_VERSION = 1`.

- [ ] Testes: round-trip sem perda; versão desconhecida recusada.
- [ ] Implementar; commit.

### Task 6: Shell, tema e painel

- [ ] Tokens do mundo visual escolhido em `src/styles/tokens.css` + Tailwind.
- [ ] Shell (navegação, seletor de mês, seletor de perfil/grupo, botão "Novo lançamento").
- [ ] Painel com dados de demonstração rotulados como exemplo (até as fases seguintes ligarem os dados reais).
- [ ] Telas de Contas, Categorias, Perfis e Configurações > Backup ligadas aos repositórios.
- [ ] Verificação: `npm run build`, `npm test`, detector do Impeccable, capturas desktop (1440) e mobile (390).
