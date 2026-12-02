# Projukti Description Generator

**Ecommerce Product Generator** — original, SEO-ready product descriptions in seconds.

Add a product **name and details**, a **product photo**, a **product link**, or any combination.
The agent identifies the product, researches it across Google and the open web, verifies the
specs, then writes a complete bilingual (**বাংলা + English**) listing you can paste straight into
Shopify, WooCommerce, Facebook or any marketplace.

Built with [vinext](https://vinext.dev) (Next.js App Router on Vite), React 19, Tailwind v4 and the
Gemini API (`@google/genai`).

![Projukti studio](docs/screenshots/studio.png)

<p align="center">
  <img src="docs/screenshots/result.png" alt="Generated bilingual listing with SEO pack, research and quality report" width="49%" />
  <img src="docs/screenshots/settings.png" alt="Settings: Gemini key, saved defaults, model routing" width="49%" />
</p>

---

## What it does

| Stage | What happens |
| --- | --- |
| **1 · Intake** | You add text, a photo and/or a product URL. Page import pulls the title, description, price and hero image. |
| **2 · Analyze** | Gemini vision + text analysis extracts the product name, model, category, visible specs and search queries. |
| **3 · Research** | Gemini **Google Search grounding** researches the product across Google and other sites; optionally the agent deep-reads the top sources and extracts verified facts. |
| **4 · Write** | One structured call writes the description, specs, FAQ and SEO pack — original copy only, never copied from competitors. |
| **5 · Review** | An AI reviewer plus deterministic checks score the listing for language ratio, claims, markup safety and completeness. |

### Every generation includes

- Long-form description in **5 interchangeable layouts** (rich inline-styled HTML + plain text)
- Overview, named **Key Features**, verified **Specifications**, **Benefits & Usability**, **Why Choose This Product**, **Packaging Content (`1 x …`)**, and **How to Use**
- SEO title, short title, meta title, meta description, URL slug
- Focus keywords, commerce tags, highlight chips
- Buyer FAQs, image alt text
- Facebook / Instagram / WhatsApp captions
- Google Search research sources with clickable citations
- Deterministic + AI quality score and fact-safety report

### Description design layouts

1. **BD Marketplace Pro (`editorial-pro`, default)** — Title + Overview → Detailed Key Features → Specifications of Product → Benefits & Usability → Why Choose This Product → Packaging Content.
2. **Classic Storefront (`classic-bilingual`)** — Accent callout headers, Key Features, Specifications table, Benefits, Packaging Content, How to Use, and Store COD Trust.
3. **Technical Spec Matrix (`spec-datasheet`)** — Specs-first engineering table, At-a-Glance strip, Core Key Features, Usability, and Setup Guide.
4. **Conversion Landing Copy (`story-landing`)** — Problem-to-outcome hook, Standout Key Features, Everyday Benefits, Verified Specs, and Doorstep Inspection CTA.
5. **Clean Boutique Editorial (`minimal-clean`)** — Emoji-free minimalist editorial typography, Key Features, horizontal-rule Specifications, Benefits, and Care.

Switch between all 5 layouts **live** inside the Result Workspace without re-running generation.

### Output languages

60/40 Bangla + English (default), 70/30, 50/50, Bangla only, or English only.

---

## Quick start

```bash
# 1. Install
pnpm install          # or: npm install

# 2. Add your Gemini API key (either way works)
echo 'GEMINI_API_KEY=AIza...' > .dev.vars
#   …or paste it in the app: Settings → 1 · Gemini connection
#   Free key: https://aistudio.google.com/apikey

# 3. Run
pnpm dev              # http://localhost:5173
```

> `pnpm dev` runs on the Cloudflare Workers runtime (workerd) through vinext, so
> `.dev.vars` is the local secrets file. A key pasted in Settings is stored in KV
> and survives restarts.

No key? The app still runs in **demo mode** and produces a complete listing from the offline
bilingual template, so you can try the whole flow before connecting Gemini.

### Scripts

```bash
pnpm dev        # dev server with HMR
pnpm build      # production build (Workers output in dist/)
pnpm start      # preview the production build at http://localhost:8787
pnpm typecheck  # tsc --noEmit
pnpm test       # unit + pipeline tests (node:test)
```

---

## Settings, defaults and saving

- **Settings → 2 · Your defaults** (and the **Save default** button on the studio form) remembers your
  brand, tone, length, language mix and category for every new session. Stored per browser.
- **Save to library** keeps the full result — HTML, SEO pack, research sources, quality report.
  The library supports search, sort, brand re-theming, copy, export and import.
- **Export** a single listing as HTML, Markdown, JSON or CSV, or export the whole library as JSON.

## Storage

The app picks the best available store automatically:

| Environment | Store |
| --- | --- |
| Cloudflare Workers / `pnpm dev` | **Cloudflare KV** via the `PROJUKTI_STORE` binding (durable across restarts) |
| Any runtime with `DATABASE_URL` | **MySQL** through Drizzle (tables are created on first use) |
| Node with no KV / no MySQL | `data/store.json` (mode `0600`) |

For production, create the KV namespace once and paste its id into `wrangler.jsonc`:

```bash
pnpm wrangler kv namespace create PROJUKTI_STORE
```

The API key you save in Settings lives in the same store, server-side only.

## Deployment

The app targets Cloudflare Workers through vinext:

```bash
pnpm wrangler kv namespace create PROJUKTI_STORE   # paste the id into wrangler.jsonc
pnpm wrangler secret put GEMINI_API_KEY
pnpm deploy
```

For production MySQL on Workers, create a Hyperdrive binding and uncomment the `hyperdrive` block
in `wrangler.jsonc`. Without a database the Worker uses in-memory storage.

---

## Configuration

Copy `.dev.vars.example` to `.dev.vars` (local) or use `wrangler secret` (production).

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Gemini API key (required for live mode) |
| `DATABASE_URL` | Optional MySQL connection string |
| `DEMO_MODE` | `true` forces the offline template |
| `DISABLE_QC` | `true` skips the AI review pass |
| `DISABLE_DEEP_READ` / `MAX_DEEP_READ_PAGES` | Control the source deep-read pass |
| `GEMINI_MODEL_ANALYZE` / `_RESEARCH` / `_WRITE` / `_QC` / `_REFINE` | Pin a model per stage |
| `STRICT_MYSQL` | `true` fails loudly instead of falling back to local storage |

## Project layout

```
app/                 App Router routes (studio, library, settings) + API handlers
src/components/      React UI (client components)
src/server/          Gemini client, prompts, schemas, pipeline, validators
src/db/              Drizzle schema, MySQL client, repository, local store
data/                Local store (gitignored)
drizzle/             SQL migrations
```

### API

```
POST /api/generate            one-shot generation
POST /api/generate/stream     Server-Sent Events with live stage progress
POST /api/refine              revise an existing listing
POST /api/import-url          import title/description/price/hero image from a product page
GET  /api/config              runtime config, key status, model routing
POST /api/config/key          save + verify a Gemini key (DELETE to remove)
POST /api/config/test         test the connected key
GET  /api/models              available Gemini models
GET/POST /api/library         list / save
GET/PUT/DELETE /api/library/[id]
POST /api/library/clear | /import | GET /api/library/export
GET  /api/health              health + database status
```

## Safety

- Model HTML is sanitised with a strict allowlist — scripts and event handlers are stripped.
- Page imports block private/reserved network addresses (SSRF guard) and cap response size.
- Generation is rate-limited per client.
- The writer is instructed to state only verified facts, avoid unverifiable claims, and never copy
  competitor copy. You are still responsible for offers, warranties and prices you publish.
