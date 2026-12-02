# Design record

Approved direction: **P2 · Drawing Set × Cabinet**.

## Idea

The site looks like engineering records because it is one.
- **Drawing set (graphic language):** sheet frames, zone strip, title block, orthographic views, dimensions, parts list and revision table.
- **Parts cabinet (organization only):** stable IDs (EXP / PRJ / LAB), status tags and categories.

There is no literal furniture.

## Tokens (`src/styles/global.css`)

| Token | Value | Use |
|---|---|---|
| `--paper` | #f1f2ee | Page background, a cool drafting white |
| `--sheet` | #f8f8f5 | Sheet surface |
| `--ink` / `--line` | #1b1d1f / #2a2d30 | Text and frame lines |
| `--note` | #5a5f64 | Small annotation text (≥ 5.9:1 on sheet) |
| `--soft` | #4d5257 | Secondary text |
| `--faint` / `--rule` | #8b9095 / #c9ccc8 | Lines only, never text |
| `--mark` | **#2457c5** | The single accent, engineering blue: focus, hover marks, the Journey's signal thread, and traffic toward the servers. It replaced the earlier orange on 2026-12-02. |
| `--live` | #2f7d4f | The *Current* status only |

Type:
- **B612** for structure: headings, labels, tables, IDs.
- **Source Serif 4** for reading: prose and captions of sentences.
- No monospace used as costume.

## Rules

- **Sheets:** every page is one or more sheets.
  - The title block carries real data only: title, sheet n / N, and the build date (or NTS scale on entry pages).
  - Plain sheets (single frame, no zones) are for light sections such as About.
- **Content truth:**
  - Missing data is not rendered. There are no `[pending]` boxes on the live site.
  - Planned lab work is labeled *Planned*.
  - Concept sketches are labeled as sketches.
- **Motion:** only where it explains something.
  - The Q1 outline draws once on load.
  - Index cells and the nav get a 120 ms accent bar.
  - The Engineering Journey is the one bold moment.
  - Every animation has a `prefers-reduced-motion` path. Hover effects are gated to fine pointers.
- **Engineering Journey:**
  - Five stages: die, package, node, network, software.
  - Native scroll and a sticky stage; it never hijacks the scroll. It is skippable.
  - The engine loads lazily near the viewport.
  - Tiers: full scrub, five still frames for reduced motion, and a text list without JS.
  - Not to scale past the board. The architecture is generic and illustrative.
- **Avoid:** cards in equal grids, decorative gradients, glassmorphism, neon, dark mode as a feature, and AI imagery.

## Dark mode (2026-12-02)

- Follows `prefers-color-scheme`; the header toggle stores an explicit choice in `localStorage.theme`, applied by an inline script before first paint (no flash).
- Tokens in `src/styles/global.css` (`:root[data-theme='dark']` and the media query). Accent lifted to `#7ea2ff` for contrast on the graphite sheet; `--live` to `#57b07e`.
- The journey SVG keeps its light palette and is inverted as a whole (`invert(0.9) hue-rotate(180deg)`, `journey.css`); cast shadows are hidden in dark because inverted they read as glows. Scroll stays at 60 fps.
