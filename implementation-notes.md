# Implementation Notes · Phase 1 Homepage Prototypes (`/lab/1..4`)

## Shared Content Model
- Single Eleventy data source: [`src/_data/labCatalog.js`](src/_data/labCatalog.js), emitted at build time to `/lab/catalog.json` via [`src/lab/catalog-data.11ty.js`](src/lab/catalog-data.11ty.js).
- Reads `src/_data/papers.json`, `src/_data/portfolio.json`, `src/_data/projectCovers.json`, and `loadContent(process.cwd(), { drafts: false })` directly so unpublished drafts (6 entries) and private working-paper abstracts are excluded automatically.
- Dynamically checks whether each local article route exists in the current build before emitting an internal link (falling back to the canonical live URL if built on a branch lacking newer untracked posts), keeping `scripts/check.mjs` link verification green across both local and clean CI builds.

## Isolation & Zero-Bloat Architecture
- Dedicated layout [`src/_includes/lab-layout.njk`](src/_includes/lab-layout.njk) is used exclusively by `/lab/` and `/lab/1/`–`/lab/4/`.
- Live site routes (`/`, `/zh/`, `/projects/`, `/research/`, `/writing/`, `/about/`, `/chat/`, `/sitemap.xml`) are completely untouched and load zero `/assets/lab/*` bytes.
- All prototype assets live in `src/assets/lab/` (a subdirectory), so Eleventy copies them to `_site/assets/lab/` without affecting `assistantModules()` or `assistantVersion()` in `eleventy.config.js`.
- Each prototype loads only `lab-common.css/js` plus its own dedicated `.css` and `.js` bundle. Zero external CDNs or heavy third-party 3D/graph libraries were added (Prototype 1 uses a custom ~16 KB 3D projection canvas engine; Prototype 4 uses a custom ~12 KB observatory canvas engine).

## Stated Assumptions (Blind-Spot Pass)
1. **Booky Lab**: Not listed on public GitHub (`houx15`). Presented as a preview evolution of the public `epub-reader-tauri` repository with an explicit note that public scope awaits owner confirmation.
2. **December 2026 GitHub repositories**: Included `DailyNuts`, `lingloom`, `vocab-builder`, `LLM-as-Reviewer`, and `opinion-structure-across-societies` because they are public on `github.com/houx15`, labeled honestly with their exact GitHub push dates (`GitHub push Dec 19, 2026`, etc.) rather than conflated with published articles.
3. **Personal essays**: Included `To Garden This World from a Wasteland` and `This Is How I Learn About Time` as a distinct `Garden` domain/island so the owner can judge whether personal voice belongs alongside AI work.
4. **Search engines**: Every `/lab/` page sets `<meta name="robots" content="noindex, nofollow">` and stays out of `sitemap.xml`.

## Known Deviation · Pre-existing Dirty Checkout & `tests/site.test.mjs`
- The checkout had 11 pre-existing modified files (including `tests/site.test.mjs`) and several untracked files on `main`. Per task constraints, none of those files were modified, stashed, reverted, or staged into this branch.
- `tests/site.test.mjs` asserts exact empty-site HTML page counts (`24`, `26`, `27`, `26` on the dirty/origin baseline; `22`, `24`, `25`, `24` on local `main`). Adding `/lab/` and `/lab/1..4/` legitimately adds `+5` HTML pages to `_site/`, so those 4 exact-count assertions in the untouched `tests/site.test.mjs` report `actual = expected + 5`.
- Dedicated verification for the lab prototypes lives in [`tests/lab.test.mjs`](tests/lab.test.mjs). Once the owner selects a direction (and either graduates one prototype or removes `/lab/`), `tests/site.test.mjs` should be updated in the follow-up PR.
