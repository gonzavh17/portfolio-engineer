# Engineering Lab — Gonzalo Asis

Personal site and engineering notebook. Static site built with [Astro](https://astro.build) and TypeScript. No backend, database or CMS.

## Run it

```bash
npm install
npm run dev       # http://localhost:4321
npm run build     # static output in dist/
npm run preview   # serve dist/
npm run check     # type-check
```

Requires Node 22 or newer. Deploys to Vercel as a static Astro site with no adapter.

## Add content

Each entry is one file. The site rebuilds and no component or route needs to change.

- **Lab entry:** add `src/content/lab/<slug>.mdx`. The URL is `/lab/<slug>`.

  ```mdx
  ---
  id: LAB-005            # next free number
  title: First two-node LoRa link
  discipline: rf-mesh    # rf-mesh | mobile-os | embedded | electronics | infrastructure | sdr | computing
  status: in-progress    # planned | in-progress | paused | completed | abandoned
  date: 2027-03-14       # optional
  objective: …           # optional; every optional field is simply not shown when absent
  components:
    - { part: …, qty: 2 }
  ---
  Log, measurements and notes in Markdown/MDX.
  ```

- **Project:** add `src/content/projects/<slug>.mdx` (id `PRJ-…`, title, summary, category; optional status, repo, demo, stack…). The URL is `/projects/<slug>`.
- **Experience:** `src/data/experience.json`. A professional project appears only when its `publicApproved` is `true`.
- **Profile, links, CV, portrait:** `src/data/profile.ts`. A value left as `null` is not rendered, so no placeholder link ever ships.
  - **CV (EN · ES):** drop `gonzalo-asis-cv-en.pdf` and/or `gonzalo-asis-cv-es.pdf` into `public/files/` and rebuild. Each language appears in the header, home and footer only if its file exists; short links `/cv` (English) and `/cv/es` are generated the same way. Paths live in `profile.cv`.
  - For the portrait, put the image in `public/`, then set `portrait`.

## Structure

| Path | Content |
|---|---|
| `src/pages/` | Routes: home, experience, projects, lab, about, 404 |
| `src/components/` | Sheet (drawing-sheet frame), tables, header, footer, drawings |
| `src/scenes/journey/` | Engineering Journey: `Journey.astro` holds the markup and the no-JS version; `engine.js` is the lazy-loaded SVG scene |
| `src/styles/global.css` | Tokens and base styles, light and dark (see `DESIGN.md`) |
| `src/content/`, `src/data/` | Projects, lab entries, experience and profile |
| `public/` | Favicon and downloadable files (CV PDFs in `public/files/`) |

## Licenses

- Code: the owner's.
- Astro: MIT.
- Fonts, self-hosted through Fontsource: **B612** (SIL OFL 1.1, Airbus/Intactile DESIGN) and **Source Serif 4** (SIL OFL 1.1, Adobe).
- All drawings and illustrations are original SVG made for this site; none is AI-generated. See `ASSETS.md`.
