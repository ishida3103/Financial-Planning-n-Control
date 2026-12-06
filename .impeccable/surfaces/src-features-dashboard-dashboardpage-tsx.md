---
version: 1
slug: "src-features-dashboard-dashboardpage-tsx"
primary_target: "src/features/dashboard/DashboardPage.tsx"
related_targets: ["src/app/AppShell.tsx"]
---

# Painel (dashboard) — surface brief

Scope: the Trilha app shell (navigation, header, profile/group switcher, "Novo lançamento") and the Painel, its first screen. Mode: Operate. Every later screen inherits this shell.

Audience and job: Lucas, on desktop, opening the app to see where the month stands and what comes next; secondary: group members viewing the shared view. Proof/content: real data from the repositories; until later phases connect them, a clearly labeled example dataset.

Constraints: PRODUCT.md (pt-BR, "próximo e leve" voice, WCAG AA, color never the only carrier). Quality bar: Copilot Money, Monarch Money, Mobills, Organizze.

## Direction contract

THESIS: The category standard, done with care: a calm, conventional personal-finance dashboard. It refuses nothing the category does well and refuses only its sloppiness — cramped numbers, grey-on-grey, decorative charts.

OWN-WORLD: White ground and a light grey canvas, near-black ink (#111827), muted grey text (#4B5563), one green brand accent (#047857) for primary actions and positive values, white cards with a 1px hairline and 12px radius, Inter with tabular numerals. Color lives in a categorical palette for categories and chart series; red only for overspend and overdue, always paired with text or hatch.

STORY: The visitor sees net worth and its trend, how much of the month's plan is spent, what is due next and how goals move, then acts: add a lançamento or open a detail.

FIRST VIEWPORT: Left sidebar (232px, white) with brand, navigation and the profile switcher at the bottom. Header with "Painel · Dezembro 2026", month stepper, view switch (Só eu / groups) and the green "+ Novo lançamento". Four KPI cards: patrimônio líquido, saldo em contas, gasto no mês vs planejado, investido. Below, a two-column row: 12-month saldo projection chart (2/3) and últimos lançamentos (1/3); then planejado x real by category, a pagar, and metas.

FORM: The category standard (canon), chosen by the user in round 3 of the direction roll; seed: seed:63211cc5ed658340.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved
- Dashboard is fixed in the MVP (customization F-19 in v1) unless the user decides otherwise.
