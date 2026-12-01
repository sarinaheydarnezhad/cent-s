# Site theme

The admin dashboard palette is the reference for the public site, student workspace, checkout, and admin. The shared source is [`src/foundations.css`](../../src/foundations.css). Light and dark mode use the same component styles and change the semantic color values at the root.

| Element | Implementation |
| --- | --- |
| Page canvas and navigation | Use `--color-page` around content, `--color-surface` for top bars, and the shared sidebar palette for dashboard navigation. |
| Page headings | Use `PanelPageHeader` for operational pages. Use the same type scale for custom headings. Landmark artwork can appear in the shared heading. |
| Cards and panels | Use `Card` or the shared surface, divider, radius, shadow, and panel padding tokens when a specialized layout is required. |
| Tables | Use `data-table` with scoped column headers, subtle header fill, row dividers, and a focusable scroll region for wide tables. |
| Controls and feedback | Use the shared button and input styles, visible focus, and semantic colors for success, warnings, and errors. |

Page styles own responsive grids and content layout. The reader retains the original colors of rendered document pages and diagrams. Provider-rendered sign-in controls retain their provider styling.

Run the cross-page regression check against a local web preview from the repository root with `node tests/browser/check-site-theme.mjs`.

## Phase 3.1 artwork and presentation

The supplied hero-colosseum.png and hero-underline.png are preserved originals. Local transparency-preserving WebP derivatives are shipped in public/images. The current headline is «سردرگم نمون، هدفمند بخون.»; the public presentation includes semantic gradients. Earlier SVG-only/no-gradient descriptions below are historical. See [current report](../refinement/PHASE_3_1_REPORT.md) and [asset metadata](../refinement/evidence/phase-3-1/assets.json).

---

## Historical reference status

The Phase 1 references record the earlier Slate and Sage palette, logo, and educational roles. The Phase 3 materials record the homepage artwork and illustration decisions.

# Itatest brand references

- PDF: approved brand and design guidelines, version 1.0.
- logo-reference.png: proposed flat-color geometric reconstruction, not final vector master; obtain visual approval before production.
- logo-original-reference.png: original user-selected geometry reference.
- ui-reference.png: user-selected homepage/dashboard layout reference; old branding or sample data in it are not authoritative.
- palette-reference.png: user-selected Slate & Sage palette.
- brand-board-reference.png: later flat-logo identity and UI concept; illustrative, not exact color tokens or live product functionality.

The original Slate and Sage reference used `#4D687A`, `#A5B5A1`, `#29343C`, `#E0E4E6`, and `#F5F7F7`. The active site palette and its light and dark values are defined in the shared foundation above.
