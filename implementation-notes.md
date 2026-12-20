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

## Full-screen 3D · /lab/1/

The world is a fixed 100vw × 100dvh canvas. The first section reserves exactly one dynamic viewport so the server-rendered directory can follow it. Only the canvas captures pointer drags. The keyboard dock pans horizontally, the native dialog scrolls independently, and Skip to text jumps directly to the directory even without JavaScript. Profile copy and flagship links moved into that directory. Small screens use the lab hub for navigation between prototypes.

Portrait rotates the long axis of the archipelago and raises the viewing angle. A ResizeObserver updates the backing store as the viewport changes. Insets protect controls on cutout screens. Reduced motion disables drift, inertia, transitions and interpolated travel. The dialog has its own language toggle and returns focus to the selected dock button.

### Local verification

- Node 24.24.0 and Bun 1.4.2 passed `bun run build`, `bun run check` (64 pages, 245 files in the working checkout), and `node --test tests/lab.test.mjs` (2/2). The lab test now builds a temporary copy because CI tests before building the site. The separate site page-count failures above remain unresolved.
- Headless Chrome reported a canvas at (0, 0) matching each viewport with no horizontal overflow. [Desktop 1440×900](docs/lab-previews/p1-1440.png) · [Portrait 390×844](docs/lab-previews/p1-390.png) · [Landscape 844×390](docs/lab-previews/p1-844.png) · [Mobile touch orbit and landmark tap](docs/lab-previews/p1-archipelago.gif).
- Touch orbit kept scrollY at zero. Tapping the Opinion Structures label opened its dossier. Verified EN/中文 switching, Escape, keyboard selection and focus return, night lighting, static reduced-motion frames, and the no-JS directory. Axe-core 4.14.1 reported zero violations across the three initial views, both dossier languages and the directory.
- At 2× DPR, resizing through 390×710, 844×390, 390×844 and 320×568 kept CSS and backing dimensions aligned. Chrome emulation does not establish physical iOS Safari toolbar or notch behavior.
- Three uncached local mobile runs at 390×844, 2× DPR, 4 Mbps down, 1.5 Mbps up and 80 ms latency yielded median load event 372 ms and first map labels 566 ms. Six resources totaled 155,700 decoded bytes (152.1 KiB), 157,500 bytes with headers on an uncompressed local server. No external renderer or runtime dependency was added.

## Playable 3D House · `/lab/house/`

### Art Direction & Room / Navigation Model
- **Art direction**: Style A (*Warm Inked Woodcut Diorama* — honey-oak floorboards, espresso outlines, sunlit/rainy/lamp moods, hand-crafted miniature objects) was selected as the initial build while two Study style sketches (`docs/lab-previews/house-style-a-warm-diorama.png` and `docs/lab-previews/house-style-b-papercraft.png`) were shared with Yuxin for reaction.
- **3 connected rooms + Dollhouse Overview**:
  1. **Study (`study`)**: Bookshelf, sunlit/rainy window, main builder desk, research table, and writing corner (17 `labCatalog` items + 4 hidden secrets).
  2. **Sports & Aid Station (`sports`)**: Topographic China mountain trail map, race-bib rack, trekking poles, road bike wheel, aid-station camp table, CrossFit rubber mat & kettlebell (2 `labCatalog` items mapped to personal pace stopwatch & "thinking muscles" training board + all 9 real 2025–2026 races from `src/_data/sports.json` + 2 hidden secrets).
  3. **Fun Room & Mini Park (`fun`)**: EdaDreams retro CRT detective arcade, 涌现FM podcast studio booth, animated mini Ferris wheel, trampoline, glass terrarium, brass hourglass (4 `labCatalog` items + 2 hidden secrets).
- **Navigation**: Clickable glowing doorways inside each room, top-left room switcher (`House`, `1 · Study`, `2 · Sports`, `3 · Fun Park`), keyboard shortcuts (`0/1/2/3`, `←/→`, `Tab`, `Esc`), drag/touch tilt without page scroll hijack, and a visible top-right **Directory & Papers ↓** shortcut leading straight to the complete SSR semantic text directory, CV links, Google Scholar, GitHub, and all 23 works.

### Object-to-Content Mapping & Discovery Mechanic
- Every one of the **23 items** in `src/_data/labCatalog.js` lives as a purposeful physical object in `src/_data/labHouse.js` → `/lab/house-data.json` and opens a **readable or playable micro-panel** (not a bare link card): e.g. e-ink reader with highlighting (`booky-epub`), folded morning newspaper (`dailynuts`), FSRS flashcard drawer (`lingloom`), survey stack beside phone feed (`opinion-structures`), referee clipboard & stamp (`llm-as-reviewer`), 10-token arcade case (`edadreams`), and 涌现FM waveform cut deck (`podcast-cutter`).
- **8 discoverable secrets** (`Found X/8 secrets`, persisted in `localStorage`, paired with a gentle **Hint** button that spotlights the next undiscovered secret, optional Web Audio sound effects off by default, and Tuanzi reactions + room-themed accessories):
  1. Window-Seat Photo Album (`secret-photo-album`)
  2. Brass Time Machine 2015–2027 (`secret-time-machine`, powered by `src/assets/biography.js`)
  3. Tilted Crimson Book · Reading Shelf (`secret-bookshelf`)
  4. Steaming Tea Mug & Window Latch (`secret-desk-tea`)
  5. Aid Station Table · Cups & Oranges (`secret-aid-station`, powered by `src/_data/sports.json`)
  6. Gold Pin · China Trail Map (`secret-trail-map`)
  7. Tuanzi Story Gashapon Machine (`secret-gashapon`, powered by `src/assets/companion-stories.js`)
  8. Shiguang Poetry Magnet Board (`secret-poetry-magnets`)
- **Known deviations / safety notes**:
  - Single-room mode renders only the active room to avoid ghost-wall overlap from adjacent rooms; Overview mode shows all 3 rooms side-by-side connected by wooden walkways.
  - Dalian 100 Ultra Trail's legacy `race.leiut.cn` URL has a known TLS hostname mismatch (per `SITE-REVIEW.md`), so `/lab/house/` renders it as plain text with a marked placeholder note rather than emitting a broken link.
  - All missing personal materials (10–20 books, 5–10 personal photos, race finish times/elevation/DNF stories, real desk items, fun-room wishlist) are clearly marked as `[PLACEHOLDER]` in both the interactive panels and the text directory.

### Verification (`/lab/house/` — Game-Polish & Discovery Pass)
- **Discovery-first UX (zero always-on object labels)**: Removed all static object name labels from the 3D scene and hid unopened project names in the keyboard dock behind physical container clues (`📦 Cedar Index Box ?`, `📺 Retro CRT TV (off) ?`, `🔐 Trail Locker #050 ?`, `📘 Leather-Bound Book ?`). Hovering/focusing an object gently lifts & wobbles it with a warm golden glow and makes Tuanzi turn their eyes toward it with a `?` / `✦` pip; clicking plays an in-world open animation (box lids lift, drawers slide out on rails, book covers open, wax-sealed envelopes unseal, gym lockers #050/#070 swing open, the retro CRT TV switches on with glowing scanlines, corked glass jars pop open & bloom, gashapon capsules drop) plus golden sparkle particles and reveals a "NEW DISCOVERY!" banner.
- **Game-quality visual pass**: Added wall gradient shading, corner & floor-seam ambient occlusion strips, contact AO under every piece of furniture, staggered alternating wood planks, tasseled rugs, lived-in clutter (tucked desk chair, cozy slippers, trailing pothos, power/audio cables, framed wall posters, trail shoes on boot mat, hanging finisher medals, swaying pennants, drifting sunbeam dust motes, soft room-transition veil), optional container-matched Web Audio foley (off by default), an illustrated **House Collection Book** (`📖 Found X/31 · Y/8 secrets`), and a gentle **~20s idle hint** from Tuanzi.
- **Automated checks**: `bun run build` (`Copied 142 Wrote 70 files`), `bun run check` (`Site checks passed: { pages: 65, files: 251 }`), and `node --test tests/lab.test.mjs` (`2/2 pass`, asserting `#house-collection` and container/clue/verb metadata on all 31 items in addition to all 23 catalog mappings and zero leakage onto `/`).
- **Headless Chrome + axe-core (WCAG 2.0/2.1 A/AA)**: **0 violations** across all 11 audited states (desktop Study/Sports/Fun before opening, Collection Book dialog, Lamp night mode, Photo Album, Time Machine, Chinese dialog & directory, mobile 390 Study before & Fun after), **0 console/JS errors**, **0 horizontal overflow** at 1440×900 and 390×844.
- **Page weight & Mobile 4G**: 9 local resources totaling **387,443 decoded bytes (378.4 KiB)** / **390,143 uncompressed wire bytes (381.0 KiB)** — a `+42.1 KiB` decoded increase over v1 (336.3 KiB → 378.4 KiB), justified by dual closed/open 3D container states, ambient-occlusion & lived-in prop geometry, sparkle particles, Tuanzi eye-tracking, and the 31-item Collection Book (still zero external CDNs or heavy 3D libraries). Three cold mobile 4G runs (390×844, 2× DPR, 4 Mbps down / 1.5 Mbps up / 80 ms RTT): median **846 ms load event** and **1,124 ms interactive** (846/834/852 ms load; 1124/1117/1130 ms interactive).
- **Captures**: Before & after screenshots for all 3 rooms at 1440×900 and 390×844 (`docs/lab-previews/house-{study,sports,fun}{,-after}-{1440,390}.png`), [Collection Book](docs/lab-previews/house-collection-1440.png), [Overview](docs/lab-previews/house-overview-1440.png), and [3-Item Discovery GIF](docs/lab-previews/house-discover-3.gif).
