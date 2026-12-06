# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React + Vite + TypeScript SPA (user's choice). MVP runs locally with data in the browser's `localStorage` behind an async repository layer; final target is Netlify (static + Functions) with Supabase (Postgres, Auth, RLS), to be wired later on request. UI built on shadcn/ui + ReUI + Tailwind, charts with Recharts. Package manager: npm. Full rationale in `System-Design.md`.

## Users

- **Primary: Lucas**, the owner and builder. Manages his whole financial life and plans ahead. Uses it mainly on a desktop computer, in planning sessions and at month-end close, plus quick entries during the week. High tech familiarity.
- **Secondary: group members**, people close to Lucas he invites (family, travel companions) who share household or trip expenses and want the consolidated view and their share, without spreadsheets. Tech familiarity undecided; assume medium.

## Product Purpose

Replace the spreadsheets and scattered apps Lucas uses today with one place for income, expenses, accounts, credit cards, meal/food vouchers, subscriptions, investments, savings goals ("cofrinhos"), loans and financing, wishlists and trips. Success means: every month closed 100% in the app, closing the month in under 15 minutes, spending within plan in most categories, and goals/debt payoffs reached on time.

## Positioning

Three things together, which no tool Lucas used covers at once:
1. **Everything in one place**: day-to-day money, cards, investments, debts, goals, wishes and trips in a single picture of net worth.
2. **Simulate before deciding**: see the effect of a purchase (cash or installments) or an income change on the next 12 months before acting.
3. **Planned vs. actual**: a budget per category compared month by month with what really happened.

Groups with proportional/custom splitting are a core capability, not the lead claim.

## Operating Context

- Month-end ritual: import bank/card statements (OFX, CSV, Excel from Inter, C6, BTG, XP, Itaú, Bradesco, Santander, BB), confirm suggested categories and duplicates, mark recurring items paid, review planned vs. actual, set next month's budget.
- Planning sessions: wishlist → scenario → 12-month projection.
- Multi-currency: accounts, investments and trip expenses in any currency, consolidated in BRL.
- MVP: single browser, simulated profiles to test groups; JSON backup is the only safety net for data.

## Capabilities and Constraints

- Requirements are the source of truth in `PRD.md` (F-01…F-21, RF-01…RF-61); architecture in `System-Design.md`.
- Money is exact (integer minor units); calendar dates without time; pt-BR formatting, America/Sao_Paulo.
- Terminology (pt-BR, used in the UI): lançamento, ganho, gasto, transferência, conta, cartão, fatura, categoria, orçamento, planejado x real, previsto/realizado, cofrinho, meta, financiamento, empréstimo, lista de desejos, cenário, grupo, viagem, assinatura, recorrência.
- Undecided: international stock quote provider; which income counts in proportional splits; whether the MVP dashboard is fixed or customizable.

## Brand Commitments

- Project name: "Financial Planning & Control". **Interface name: "Trilha"** (chosen 2026-12-06: the path of money over time, past and future). No logo or brand colors exist yet.
- The look must never read as: a traditional bank (navy, corporate, cold), a spreadsheet (grey tables without hierarchy), childish/gamified (mascots, medals, confetti), or "AI app" (purple gradients, glass, neon glow, generic cards).
- Voice: **close and light** — informal Brazilian Portuguese with "você", short sentences, a touch of good humor in empty states and achievements; never jokey about money problems or errors.
- **Visual standard (decided 2026-12-06):** after three direction rounds, the user chose the **category standard** on purpose: a conventional personal-finance app, executed at the craft level of **Copilot Money, Monarch Money, Mobills and Organizze**. Conventions are embraced without irony; color comes from categories and data, not from a themed world.

## Evidence on Hand

None yet: no real data, screenshots, logos or statements in the repo. Sample bank statements will be provided (anonymized) before the import phase. Do not fabricate balances presented as real, testimonials or bank logos.

## Product Principles

1. **Trust the numbers first.** Exact math and reconciliation beat visual flourish; a wrong cent costs more than a plain screen.
2. **Show the future, not just the past.** Every view should help answer "what happens if…?".
3. **Fast entry, calm review.** Logging is a few keystrokes; reviewing is spacious and scannable.
4. **One picture of the whole.** Individual and group, all asset types, one consolidated view.
5. **Own your data.** Local-first in the MVP, always exportable.

## Accessibility & Inclusion

WCAG 2.2 AA (PRD RNF-06): 4.5:1 text contrast, full keyboard navigation, and color never the only carrier of meaning — essential because the interface will be colorful (category colors always paired with label or icon). Respect reduced motion.
