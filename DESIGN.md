# Design System Specification — Projukti Description Generator (Ecommerce Product Generator)

## 1. Brand & Aesthetic Direction
- **Identity**: Neo-Brutalist Editorial Commerce Copy Desk — built for rapid, high-trust bilingual (Bangla + English) product Intake, Google-grounded Research, and SEO Copywriting.
- **Mood**: Tactile, high-contrast, utilitarian print-desk precision. Warm archival paper ground paired with crisp ink borders, mechanical press shadows, and burnt-terracotta commerce accents.
- **Surface Mode**: Operate & Read (split intake/deliverable workbench, scannable telemetry, long-form bilingual storefront previews).
- **Anti-Generic Mandate**: Zero purple/blue AI gradients, zero blurred glassmorphism blobs, zero rounded SaaS card soup, zero decorative filler emojis.

---

## 2. Color System (`@theme` Tokens)

### Neutrals & Surfaces
- **Paper Ground (`--color-paper`)**: `#f5f2ec` (primary canvas, overlaid with subtle `rgba(11, 11, 15, 0.055)` 22px dot grid)
- **Paper Deep (`--color-paper-deep`)**: `#ece7de` (recessed wells, table headers, disabled fields, progress tracks)
- **Surface / Card (`--color-surface`)**: `#ffffff` (elevated interactive panels and deliverable cards)
- **Ink / Line (`--color-ink` / `--color-line`)**: `#0b0b0f` (primary structural `2px` borders, primary CTA fill, top bars)
- **Ink Soft (`--color-ink-soft`)**: `#2a2a33` (long-form prose body and secondary dark surfaces)

### Typography Colors
- **Primary Text**: `var(--color-ink)` (`#0b0b0f`) — contrast ratio `17.4:1` on `#ffffff` and `15.8:1` on `#f5f2ec`
- **Muted Text (`--color-muted`)**: `#5c564e` (upgraded from `#6b655d` for strict WCAG AA `>5.5:1` contrast on both `#ffffff` and `#f5f2ec`)
- **Subdued Label (`--color-muted-soft`)**: `#686057` (`>4.6:1` on `#ffffff`)

### Accents & Semantics
- **Brand Primary (`--color-brand`)**: `#c2410c` (burnt terracotta — active badges, primary commerce CTAs, focus rings)
- **Brand Dark (`--color-brand-dark`)**: `#9a3412` (hover state & high-contrast inline links, `>6.8:1` on white)
- **Brand Soft (`--color-brand-soft`)**: `#fff1e6` (active tint, hover wash, selected chips)
- **Brand Bright (`--color-brand-bright`)**: `#fb923c` (accent on `#0b0b0f` dark surfaces)
- **Success (`--color-success` / `--color-success-soft`)**: `#047857` / `#e7f6ef`
- **Warning (`--color-warn` / `--color-warn-soft`)**: `#92400e` / `#fef4e2`
- **Danger (`--color-danger` / `--color-danger-soft`)**: `#be123c` / `#fdeef1`

---

## 3. Typography & Bilingual Optical Rules
- **Display Font (`--font-display`)**: `"Space Grotesk", "Inter", "Hind Siliguri", ui-sans-serif, sans-serif` — tight tracking (`-0.02em`), bold/uppercase structural headers.
- **Body & Bilingual Font (`--font-sans`)**: `"Inter", "Hind Siliguri", ui-sans-serif, system-ui, sans-serif` — seamless Latin + Bengali script metrics.
- **Bangla Font (`--font-bangla`)**: `"Hind Siliguri", "Inter", sans-serif` — minimum `13px–15px` body size and `1.75–1.85` line-height so Bengali vowel signs (`কার`) and conjuncts (`যুক্তবর্ণ`) never clip vertically.
- **Mono Font (`--font-mono`)**: `"JetBrains Mono", "SFMono-Regular", ui-monospace, monospace` — model IDs, latencies, JSON, slugs, and byte counts (`tabular-nums`).

### Type Scale
- `micro-label`: `10.5px` / `font-weight: 800` / `letter-spacing: 0.14em` / `uppercase` (eyebrows and metadata headers only — never used for prose)
- `xs`: `12px` (line-height `18px`) — secondary hints, metadata badges, compact controls
- `sm`: `13.5px` (line-height `21px`) — form inputs, buttons, table cells
- `base`: `15px` (line-height `26px`) — storefront `.desc-preview` bilingual copy
- `lg`: `18px` (line-height `26px`) — card & panel titles
- `xl`: `22px` (line-height `28px`) — result SEO headline
- `display`: `clamp(1.75rem, 3.2vw, 2.65rem)` (line-height `0.96`) — hero studio headline

---

## 4. Spacing, Layout & Responsive Matrix
- **Shell Container**: `max-w-[1440px]` centered, horizontal padding `16px` (`px-4`) on mobile, `24px` (`sm:px-6`) on tablet, `32px` (`lg:px-8`) on desktop.
- **Studio Split Grid**:
  - `320px–1023px`: Single-column fluid stack (`grid-cols-1`), zero fixed pixel widths, horizontal scroll rails for tab strips.
  - `1024px–1279px`: `grid-cols-[minmax(0,380px)_minmax(0,1fr)]` balanced split.
  - `1280px–1920px`: `grid-cols-[minmax(0,430px)_minmax(0,1fr)]` with sticky intake rail (`lg:sticky lg:top-20`).
- **Mandatory Breakpoint Verification**: `320px`, `375px`, `390px`, `430px`, `768px`, `1024px`, `1280px`, `1440px`, `1920px` — strict zero unintended horizontal overflow without `body { overflow-x: hidden }`.

---

## 5. Shape, Borders, Elevation & Interaction States
- **Corner Radius**: `0px` crisp architectural corners across cards, buttons, inputs, badges, and dialogs.
- **Borders**: `2px solid var(--color-line)` (`#0b0b0f`) for primary containers and controls; `1px solid` for internal hairlines and metadata tags.
- **Hard Offset Shadows**:
  - `--shadow-hard-xs`: `2px 2px 0 0 #0b0b0f` (buttons, active tabs, badges)
  - `--shadow-hard-sm`: `3px 3px 0 0 #0b0b0f` (hover elevation, toasts, dropdowns)
  - `--shadow-hard`: `4px 4px 0 0 #0b0b0f` (primary `.surface-card`)
  - `--shadow-hard-brand`: `4px 4px 0 0 #c2410c` (featured `.surface-card-brand` result workspace)
- **Tactile Press Mechanics**:
  - Interactive buttons translate `1px, 1px` on `:active` while collapsing offset shadow for physical key-press feedback.
  - `:focus-visible`: `3px solid var(--color-brand)` with `2px` offset (`ring-2 ring-brand ring-offset-2`) — never suppressed.
- **Touch & Pointer Ergonomics (WCAG 2.1 AA / 2.5.8)**:
  - Primary mobile controls, nav links, tabs, inputs, selects, and dialog close buttons: minimum `44px` height (`min-h-11` on `<640px`, `min-h-9` on desktop).
  - Secondary inline actions (`InlineCopy`, quick brand switchers, sample chips): minimum `32px–36px` hit box (`min-h-8 min-w-8`) with adequate gap.
  - All animations respect `@media (prefers-reduced-motion: reduce)`.
