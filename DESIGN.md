---
name: Trilha
description: A calm, conventional personal-finance app, the category standard done with care.
colors:
  brand-green: "#047857"
  brand-soft: "#ecfdf5"
  on-brand: "#ffffff"
  ink: "#111827"
  muted-ink: "#4b5563"
  canvas: "#f9fafb"
  surface: "#ffffff"
  subtle-fill: "#f3f4f6"
  hairline: "#e5e7eb"
  input-stroke: "#d1d5db"
  positive: "#047857"
  negative: "#b91c1c"
  overspend-hatch-light: "#fca5a5"
  chart-gridline: "#eef0f3"
  chart-reference: "#9ca3af"
  cat-1-azul: "#257de0"
  cat-2-laranja: "#f47230"
  cat-3-agua: "#00b894"
  cat-4-amarelo: "#f2a600"
  cat-5-rosa: "#ee7fac"
  cat-6-violeta: "#6a4ce2"
  cat-7-caramelo: "#a1662f"
  cat-other: "#6b7280"
typography:
  display:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.025em"
    fontFeature: "'cv11', 'ss01'"
  headline:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.333
    letterSpacing: "-0.025em"
    fontFeature: "'cv11', 'ss01'"
  figure:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.333
    letterSpacing: "-0.025em"
    fontFeature: "'cv11', 'ss01', 'tnum'"
  title:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.5
    fontFeature: "'cv11', 'ss01'"
  body:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
    fontFeature: "'cv11', 'ss01'"
  body-strong:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.43
    fontFeature: "'cv11', 'ss01'"
  label:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.333
    fontFeature: "'cv11', 'ss01'"
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "12px"
  full: "9999px"
spacing:
  hair: "2px"
  xs: "4px"
  sm: "8px"
  row: "10px"
  md: "12px"
  lg: "16px"
  card: "20px"
  section: "24px"
  page: "32px"
components:
  button-primary:
    backgroundColor: "{colors.brand-green}"
    textColor: "{colors.on-brand}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.lg}"
    padding: "0 14px"
    height: "36px"
  button-outline:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.lg}"
    padding: "0 14px"
    height: "36px"
  button-outline-hover:
    backgroundColor: "{colors.subtle-fill}"
  button-ghost-icon:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    size: "36px"
  button-ghost-icon-hover:
    backgroundColor: "{colors.subtle-fill}"
  button-destructive:
    textColor: "{colors.negative}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.lg}"
    height: "36px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "4px 12px"
    height: "36px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "20px"
  kpi-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.figure}"
    rounded: "{rounded.xl}"
    padding: "20px"
  nav-item:
    backgroundColor: "transparent"
    textColor: "{colors.muted-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "36px"
  nav-item-active:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-green}"
  segmented-option-active:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-green}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  progress-track:
    backgroundColor: "{colors.subtle-fill}"
    rounded: "{rounded.full}"
    height: "8px"
  category-mark:
    rounded: "{rounded.full}"
    size: "32px"
  category-mark-sm:
    rounded: "{rounded.full}"
    size: "24px"
  example-note:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.xl}"
    padding: "12px 16px"
---

# Design System: Trilha

## Overview

**Creative North Star: "The Well-Kept Ledger"**

Trilha is the personal-finance category standard, executed with care: a white-and-light-grey shell, near-black ink, one green brand accent, and hairline cards with gently rounded corners. It sits deliberately alongside Copilot Money, Monarch Money, Mobills and Organizze. It refuses nothing the category does well; it refuses only the category's sloppiness: cramped numbers, grey-on-grey text, decorative charts.

The shell stays neutral so the data can carry color. Hue comes from two places only: the categorical palette (one validated color per category, always shown next to its icon and name) and the semantic pair of green for brand/positive and red for overspend/overdue. Density is set for Operate mode: compact rows, 14px body, numbers set large and tabular, nothing animated that does not need to be.

Confirmed rejections (from PRODUCT.md): it must never read as a traditional bank (navy, corporate, cold), a spreadsheet (grey tables without hierarchy), a gamified app (mascots, medals, confetti), or an "AI app" (purple gradients, glass, neon glow). Light is the default; a dark theme exists (see Dark theme below) and is chosen per browser in Configurações → Aparência or with the sun/moon button in the sidebar.

**Key Characteristics:**
- Neutral shell (#f9fafb canvas, white surfaces), one green accent used for primary actions, active navigation and positive values.
- Inter Variable throughout, with tabular numerals on every monetary value.
- Flat cards: 1px hairline border, 12px radius, no resting shadow.
- Color carries identity, never meaning alone: every category color sits beside an icon and a name; every red sits beside text or a hatch.
- Charts are honest instruments: one series per entity, solid for realizado, dashed for previsto, area charts from zero, a table alternative, no animation.
- Example data is always labeled as such.

## Colors

A quiet neutral shell with a single green voice; the categorical palette supplies all other hue.

### Primary
- **Ledger Green** (brand-green): primary buttons, active navigation text, links ("Ver todos", "Ver como tabela"), progress fills for goals and plan usage, the focus ring, the caret, and the projection chart series. It doubles as the positive-value color.
- **Mint Wash** (brand-soft): background of the active nav item, the active segmented option ("Só eu"), the selected icon tile, and the example-data note. Always paired with Ledger Green text.

### Semantic
- **Positive** (positive): income amounts ("+R$ 9.800,00") and upward trends, always with a "+" sign or an up-right arrow icon.
- **Overspend Red** (negative): overspend, overdue, negative balances, form errors and destructive actions. Always paired with text ("R$ 142,00 acima do planejado") or the hatch; never a solid red bar on its own.
- **Hatch Light** (overspend-hatch-light): the light stripe of the overspend hatch, alternating with Overspend Red.

### Categorical palette
Seven hues in the dataviz reference order with red and green removed (reserved above), validated on white with the dataviz validator, plus a neutral eighth:
- **Azul** (cat-1-azul), **Laranja** (cat-2-laranja), **Água** (cat-3-agua), **Amarelo** (cat-4-amarelo), **Rosa** (cat-5-rosa), **Violeta** (cat-6-violeta), **Caramelo** (cat-7-caramelo).
- **Cinza (outros)** (cat-other): reserved for the "outros" bucket, never a named category.

Slots are assigned to categories in order and never cycled. Light slots fall below 3:1 on white, so a category color never stands alone: it appears as a tinted category mark next to the category name, or as a bar fill in a row that names the category.

### Neutral
- **Ink** (ink): headings, body text, amounts.
- **Muted Ink** (muted-ink): secondary text, labels, captions, inactive nav, chart tick labels. Passes 4.5:1 on both white and canvas.
- **Canvas** (canvas): the page background behind cards.
- **Surface** (surface): cards, sidebar, mobile bar, inputs, popovers.
- **Subtle Fill** (subtle-fill): hover fill for rows, ghost buttons and nav; progress-bar tracks; the date chip in "A pagar".
- **Hairline** (hairline): card borders, row dividers, sidebar edge.
- **Input Stroke** (input-stroke): the slightly stronger border on inputs and selects.
- **Chart Gridline** and **Chart Reference**: horizontal gridlines only; the "hoje" rule and tooltip cursor.

### Named Rules
**The Shell Stays Neutral Rule.** The shell owns no hue besides Ledger Green. Any other color on screen must be a category, a semantic state, or a data series.

**The Reserved Pair Rule.** Red means overspend, overdue, negative or error; green means brand or positive. Neither may be used as a category color or as decoration.

**The Never Alone Rule.** No color carries meaning by itself. Category colors sit beside an icon and a name; red sits beside text or a hatch; trend color sits beside an arrow and a figure.

### Dark theme
Same structure, inverted: the `.dark` class on `<html>` overrides every token in `src/index.css`. Neutral greys, never navy. Canvas #0c0e11, surfaces #15181c, popovers #1c2025, hairlines #2a2f36, ink #e8eaed, muted ink #a0a7b1. The brand green lifts to Emerald 400 (#34d399, hover #6ee7b7) with dark ink on primary buttons; Mint Wash becomes #0f2a21. Negative/destructive is #f87171. The categorical slots keep their hues, lifted a step to hold 3:1 on the dark card. Cards still use hairlines, not shadows. The choice (Claro / Escuro / Sistema) is stored in localStorage `trilha:theme` and applied before first paint by `public/theme-init.js`.

## Typography

**Display Font:** Inter Variable (with ui-sans-serif, system-ui)
**Body Font:** Inter Variable (same family)

**Character:** A single neutral grotesque, set with the `cv11` and `ss01` stylistic alternates for a cleaner, more open figure and letter set. Hierarchy comes from size and weight (600 for headings and figures, 500 for emphasis), not from a second family.

### Hierarchy
- **Display** (600, 1.875rem, 1.2, -0.025em): reserved for the welcome screen headline ("Seu dinheiro todo em um lugar, do planejado ao real."). Balanced wrapping.
- **Headline** (600, 1.5rem, 1.333, -0.025em): one page title per screen ("Painel", "Contas", "Categorias", "Configurações").
- **Figure** (600, 1.5rem desktop / 1.25rem mobile, tabular): KPI values ("R$ 143.896,25").
- **Title** (600, 1rem): card and panel titles ("Últimos lançamentos", "Planejado x real", "A pagar").
- **Body** (400, 0.875rem): rows, descriptions, form text, amounts in lists. Prose blocks cap at `max-w-prose`.
- **Body Strong** (500, 0.875rem): row primary text, button labels, amounts in lists.
- **Label** (500 or 400, 0.75rem): meta lines ("Mercado · 04/12"), nav group labels ("Dia a dia", "Planejamento"), the KPI footnote, overspend note under a budget row. Sentence case; never uppercase or letterspaced.

### Named Rules
**The Tabular Money Rule.** Every monetary value is set with tabular numerals (the `.tabular` utility) so columns of amounts align digit for digit.

**The One Formatter Rule.** Money is always rendered through `formatMoney` (pt-BR, exact integer minor units), directly or via the `brl` helper; axes use `brlCompact` ("R$ 30 mil"). Never format currency by hand. Negative list amounts use the true minus sign ("−R$ 45,20"), positive income an explicit "+".

## Layout

Desktop-first. At 1024px and up, a fixed 232px white sidebar (brand, grouped navigation, then Configurações and the profile switcher pinned at the bottom) sits beside a content column. The content column is capped at 1280px and centered, with 32px page padding (16px/24px below 640px).

Below 1024px the sidebar collapses into a sticky top bar: the wordmark and a compact profile switcher, then a horizontally scrolling row of pill-shaped nav links.

Pages are a single vertical stack with 24px gaps: a header row (page title, contextual controls, primary action pushed right), then content blocks. Dashboard rows use a 3-column grid at 1280px+ (2/3 chart or list + 1/3 list) with 16px gutters; KPI cards are 2-up on mobile and 4-up at 1280px+, with 12px/16px gaps.

On phones, a row of three KPI cards becomes 2-up with the third spanning the full width, so amounts like "−R$ 12.000,00" never clip. Wide tables never widen the page: they scroll sideways inside their own card (a `relative overflow-x-auto` wrapper, so `sr-only` headers stay inside it), the first column keeps a minimum width so names don't wrap word by word, and a wrapper with no focusable content is a focusable `role="region"` with a label. Form rows of three fields drop to two columns below 640px. Every screen is checked at 412px for zero horizontal overflow.

Inside cards: 20px padding, 16px under the card title, list rows with 10px vertical and 8px horizontal padding (pulled out with a negative margin so hover fills reach the card edge). Full-bleed list cards (Contas, Categorias) use 20px horizontal / 14px vertical rows divided by hairlines.

## Elevation & Depth

Flat by default. Depth comes from tonal layering (white surfaces on the light grey canvas) and 1px hairline borders, not shadows. Shadows appear only on elements that float above the page: chart tooltips and select popovers (a soft medium shadow) and dialogs (a 10% ink ring over a 10% black scrim, with no backdrop blur).

### Shadow Vocabulary
- **Floating** (Tailwind `shadow-md`): tooltips, dropdown and select popups only.

### Named Rules
**The Hairline Not Shadow Rule.** Resting surfaces (cards, KPI cards, sidebar, list containers) are defined by a 1px hairline and the canvas contrast. Hover on a KPI card darkens its border slightly; it never lifts.

## Shapes

Gently rounded, consistent corners derived from a 10px base radius. Controls (buttons, inputs, selects, nav items, icon tiles) use 10px; cards, panels, dialogs and the example note use 12px; segmented-control options use 8px inside a 10px track. Fully round forms are reserved for category marks, avatars, progress bars and mobile nav pills. Empty states use a dashed hairline border on a card. No sharp corners, no pill-shaped primary buttons.

## Components

### Buttons
Quiet, compact, confident; one primary per view.
- **Shape:** gently rounded (10px), 36px tall; every button, input and select shares the 36px height so a header row lines up.
- **Primary:** Ledger Green fill, white 14px/500 label, 14px horizontal padding, optional leading 16px icon ("+ Novo lançamento", "Criar conta"). Lives at the right end of the page header.
- **Hover / Focus / Active:** hover lightens the fill; focus shows a 3px ring in Ledger Green at 50% plus a green border; active nudges down 1px.
- **Outline:** white with a hairline border; hover fills with Subtle Fill. Used for "Cancelar" in dialog footers.
- **Ghost icon:** 36px square, no border, hover Subtle Fill. Used for row actions (editar, arquivar, excluir) and the month stepper; always with an `aria-label`.
- **Destructive:** Overspend Red text on a 10% red tint; only inside a confirmation dialog ("Excluir conta").

### Chips / Segmented controls
- **Style:** a 10px-radius hairline track on white with 2–4px inner padding; options are text only.
- **State:** the active option takes Mint Wash with Ledger Green 500 text ("Só eu", "Gastos"); inactive options are Muted Ink and fill Subtle Fill on hover. Counts inside tabs are tabular 12px.

### Cards / Containers
- **Corner Style:** 12px.
- **Background:** Surface on Canvas.
- **Shadow Strategy:** none at rest (see Elevation & Depth).
- **Border:** 1px Hairline.
- **Internal Padding:** 20px; title row at Title size with an optional right-aligned action link ("Ver todos") or summary ("89% do orçamento usado").
- **KPI card:** a whole-card link. Muted label, Figure value, then a footnote line that is either Muted Ink or a trend (Positive/Overspend Red with an arrow icon). A chevron fades in on hover. The "Gasto no mês" card adds a 6px Ledger Green progress bar.

### Inputs / Fields
- **Style:** 36px, Surface fill, 1px Input Stroke, 10px radius, 12px horizontal padding, 14px text. Money inputs are right-aligned and tabular. Selects are native `<select>` elements styled to match, with a chevron icon.
- **Field:** label above (14px/500), control, then a hint in Muted Ink or an error in Overspend Red, wired with `aria-describedby`.
- **Focus:** Ledger Green border plus a soft 3px green ring.
- **Error / Disabled:** red border and red message text; disabled at 50–60% opacity.

### Navigation
- **Sidebar item:** 36px, 10px radius, 16px icon + 14px label in Muted Ink; hover fills Subtle Fill and darkens text. Active: Mint Wash fill, Ledger Green 600 text.
- **Groups:** small 12px/500 sentence-case labels ("Dia a dia", "Planejamento", "Patrimônio", "Juntos") with 20px between groups.
- **Mobile:** pill links in a scrolling row; active uses the same Mint Wash / Ledger Green pairing.
- A "Pular para o conteúdo" skip link appears on focus.

### Category mark (signature)
A round mark (32px, or 24px for subcategories and dense rows) filled with the category color mixed 16% into white, holding a 16px (14px small) Lucide glyph in the category color mixed 75% toward black, stroke 2.25. Always followed by the category name. The color carries identity; the icon and name carry meaning.

### Planejado x real row (signature)
Category mark + name, an 8px rounded track in Subtle Fill filled with the category color, then a tabular "R$ 1.120,00 de R$ 1.400,00". When spending exceeds the plan, the fill becomes a 135° red hatch (Overspend Red / Hatch Light) and a 12px/500 red line states the excess ("R$ 142,00 acima do planejado"). The hatch and the sentence carry the meaning together.

### Charts
- One series per entity, colored by that entity (the saldo projection uses Ledger Green; category series use their category color).
- **Solid = realizado, dashed (5/4) = previsto**, split at a labeled "hoje" reference line; the legend shows both strokes with their pt-BR names.
- Area charts start at zero, with a faint gradient fill; horizontal gridlines only; axis ticks in Muted Ink at 12px with compact BRL ("R$ 20 mil") and short pt-BR months ("dez/26").
- Tooltip: popover card with the full month name and the exact value through `formatMoney`.
- Every chart has a "Ver como tabela" toggle that swaps in an accessible table, and a `role="img"` description.
- No chart animation (Operate mode).
- Colors come from tokens, never hex literals: `src/components/chart-tokens.ts` exposes `CAT[1..7]`, `CAT.other`, `CHART.series / gridline / reference / tick / label / cursorFill` and `OVERSPEND_HATCH`, all as `var(--…)` from `src/index.css` (SVG attributes, inline styles and `color-mix()` accept them). Hex appears only in stored data, such as a category's or goal's chosen color.

### Motion
Fades of about 100ms on dialogs and popovers, color transitions on hover, nothing else. Under `prefers-reduced-motion: reduce`, a global rule in `src/index.css` makes every animation and transition resolve instantly (covered by an e2e test).

### Example-data note
A Mint Wash banner with a 12px radius, a faint green border and an info icon, opening with a bold "Estes números são um exemplo." and pointing to the real next step ("Ver contas"). Any surface showing example data carries it.

## Do's and Don'ts

### Do:
- **Do** render every amount through `formatMoney` / `brl` and set it `.tabular`.
- **Do** assign category colors in palette order (Azul, Laranja, Água, Amarelo, Rosa, Violeta, Caramelo) and keep Cinza for "outros".
- **Do** show a category color only next to its icon and name.
- **Do** mark overspend with the red hatch plus a sentence stating the excess.
- **Do** draw realizado solid and previsto dashed in the same color, start area charts at zero, and offer "Ver como tabela".
- **Do** label example data with the "Estes números são um exemplo." note.
- **Do** keep buttons, inputs and selects at 36px so header and form rows align.
- **Do** keep cards flat: Surface, 1px Hairline, 12px radius, 20px padding.
- **Do** take chart and data-mark colors from `chart-tokens.ts`, and give scrolling tables a `relative` wrapper.

### Don't:
- **Don't** use red or green as a category color, or red as decoration.
- **Don't** let color carry meaning alone; no solid red bar without text, no colored dot without a name.
- **Don't** animate charts or add decorative motion; state transitions stay at color fades and ~100ms popover fades.
- **Don't** put more than one series per entity on a chart, or give one entity two colors.
- **Don't** add resting shadows to cards; shadows are for floating layers only.
- **Don't** introduce navy corporate palettes, grey-on-grey tables, mascots/medals/confetti, or purple gradients, glass and neon glow.
- **Don't** hard-code light-only colors (`bg-white`, `text-gray-*`, `#fff` strokes); use the tokens so both themes follow. Where a Tailwind palette color is unavoidable (amber/red notices), pair it with a `dark:` variant.
- **Don't** add uppercase, letterspaced kickers or eyebrows above titles; nav group labels stay sentence case.
- **Don't** present fabricated balances as real.
- **Don't** write color hex literals in components, or font sizes off the ramp (no `text-[11px]`; the smallest step is 12px).
