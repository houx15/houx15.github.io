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

### Verification (`/lab/house/` — v3 Storybook Detail-Density, Living World & Lazy-Loading Pass)
- **Art direction & comparison**: Produced side-by-side Study sketches comparing **(a)** textured 3D isometric primitives (`docs/lab-previews/house-compare-a-textured3d.png`) vs. **(b)** 2.5D hand-illustrated storybook cutaway (`docs/lab-previews/house-compare-b-illustrated25d.png`), recommended **(b)** to the coordinator, and implemented all 3 rooms in style **(b)** using 100% original hand-authored Canvas 2D illustrations and procedural cotton-paper grain (zero third-party asset packs or external licenses required).
- **40+ distinct props per room & lived-in life**:
  - **Study (`house-room-study.js`, 45+ props)**: Wainscoted walls, fluttering sheer curtains, ticking wooden pendulum wall clock, sleeping breathing ginger tabby cat with twitching tail & floating `z`, slender-legged carved tables, mechanical keyboard + mouse + pen cup + handwritten yellow sticky notes, red bookmark ribbon sticking out of the folio, half-drunk mug on cork coaster with hanging tea-bag tag & steam, 3 plant growth stages (windowsill propagation jar, desk baby succulent, mature Monstera + cascading pothos), power strip & cables, rattan wastebasket, sheepskin slippers, taped postcards, and drifting sunbeam dust motes.
  - **Sports & Aid Station (`house-room-sports.js`, 42+ props, lazy-loaded)**: Mountain ridge cabin window with hopping sparrow, live ticking digital gym interval timer, race-bib corkboard (`050`, `070`, `UTMB`, `TRI`) with dangling swaying medals, hanging hydration vest & swim goggles, mud-speckled trail shoes on boot tray, trekking poles, wooden trail bench with folded towel & magazines, 5-gallon electrolyte jug + banana + gels + `CP5` drop bag under camp table, cast-iron kettlebell, hex dumbbells, chalk bucket + chalk dust smudges, foam roller + massage ball, plyo box, rolled yoga mat, road bike wheel, jump rope, and 2 plant stages.
  - **Fun Room & Mini Park (`house-room-fun.js`, 42+ props, lazy-loaded)**: Arched playroom window with animated goldfish swimming in a glass bowl & spinning paper pinwheel, rotating mini Ferris wheel, twinkling fairy-light bokeh, swaying paper star lantern, pyramid acoustic foam + `涌现FM` poster + lava lamp, cassette shelf (`EP.01`–`EP.12`) topped with Polaroid camera & mini globe, pixel-Tuanzi portrait, retro CRT TV credenza with joystick/cartridges/popcorn bowl, mini trampoline, denim beanbag, terracotta pouf, giant story die, toy train, artist stool, and 2 plant stages.
- **Living world & lazy loading**: Auto-detects visitor local time on load (`06:00–16:59` Sunlit, `17:00–19:59` Golden Dusk, `20:00–05:59` Warm Lamp Night) with manual `Sunlit / Dusk / Rainy / Lamp` toggles; Tuanzi wanders autonomously across cozy room waypoints when idle (~7.5s cadence, disabled under `prefers-reduced-motion: reduce`), turns eyes toward hovered objects, and gives a gentle hint after ~20s idle. Dynamic `import()` lazy-loads `house-room-sports.js` (12.7 KiB) and `house-room-fun.js` (12.4 KiB) only when visited.
- **Automated checks**: `bun run build` (`Copied 146 Wrote 70 files`), `bun run check` (`Site checks passed: { pages: 65, files: 255 }`), `node --test tests/lab.test.mjs` (`2/2 pass`).
- **Headless Chrome + axe-core (WCAG 2.0/2.1 A/AA)**: **0 violations** across all **12 audited states** (auto-detected local Lamp night mode, Dusk, Rainy, desktop Study/Sports/Fun before opening, Collection Book, Photo Album, Chinese dialog & directory, mobile 390 Study & Fun), **0 console/JS errors**, **0 horizontal overflow** at 1440×900 and 390×844.
- **Page weight & Mobile 4G**: Initial load (Study only; Sports & Fun deferred!) fetches 11 local resources totaling **387.9 KiB decoded** (**391.1 KiB** uncompressed wire transfer; `+9.5 KiB` initial growth over v2 despite tripling prop density to 42–45+ bespoke props per room, achieved by splitting room artwork into lazy chunks: `+12.7 KiB` Sports, `+12.4 KiB` Fun on demand; zero external CDNs). Three cold mobile 4G runs (390×844, 2× DPR, 4 Mbps down / 1.5 Mbps up / 80 ms RTT): median **896 ms load event** and **1,302 ms interactive** (889/896/899 ms load; 1302/1302/1319 ms interactive).
- **Captures**: 1440×900 & 390×844 room screenshots (`docs/lab-previews/house-{study,sports,fun}{,-after}-{1440,390}.png`), Study comparison (`house-compare-{a-textured3d,b-illustrated25d}.png`), [Collection Book](docs/lab-previews/house-collection-1440.png), and [Living Details + 2 Discoveries GIF](docs/lab-previews/house-living-v3.gif).

---

## Reference Study (`felixrieseberg.com/?room=1`) & v4 Real-Art / No-Popup Redesign

Opened `https://felixrieseberg.com/?room=1` in headless Chrome with Apple Metal WebGL (`ANGLE Metal Renderer`, `2592×1620` `#gl` canvas) and tested pointer exploration, top-nav anchors (`ABOUT`, `WORK`, `POSTS`, `ONLINE`), object zoom transitions, in-place reading, and keyboard return (`Escape`).

### Four Reference Lessons Recorded & Applied
1. **How objects are discovered**:
   - The scene avoids floating callout tags when idle. Objects invite inspection through real surface detail, warm focal lighting pools (desk lamp, CRT phosphor glow, clock digits), and recognizable physical forms (stacked labeled VHS cassettes, yellow legal pad, leather planner, coffee mug, Rolodex).
   - Hovering an interactive prop changes the cursor to `pointer`, subtly shifts camera parallax (`lean.js` / `look.js`), and surfaces a quiet single-line ghost cue (`#tip.ghost`, e.g., `LOOK OUTSIDE`) alongside a minimal monospace shortcut bar (`C use computer · M use CD player · Z zoom TV · 1–6 monitor buttons`) and stroke-SVG utility pills (`CREDITS`, `SOUND OFF`, `LO-FI` text fallback — zero emoji).
2. **How opening and transitions feel**:
   - Clicking an object or section link never triggers a generic browser modal dialog or dark backdrop curtain. Instead, the camera glides smoothly toward the physical anchor (`ABOUT` pans and dollies to the corner Tellur PC monitor; `POSTS` leans close into the Tapetron CRT running Teletext; clicking a VHS cassette slides it into the VCR and plays video on the TV; `WORK` lifts the yellow ruled legal pad right off the desk into foreground view while the rainy window and desk stay alive behind it).
   - Every opened state pairs with an explicit, object-specific return action (`PUT DOWN NOTEPAD · ESC`, `BACK TO THE DESK · ESC`) that reverses the motion cleanly.
3. **How content is read in place**:
   - Reading happens inside the physical medium itself rather than a uniform white card: green phosphor terminal text inside the Tellur CRT bezel, interactive Teletext pages (`↑ ↓ pick · Enter reads · ← → turns the page`) inside the television glass, or handwritten-style entries on ruled yellow paper held above the desk.
4. **How it stays smooth**:
   - Heavy room textures and per-object interactive modules (`notepad.js`, `cdplayer.js`, `calc.js`, `coffee.js`, `interviews.js`, `vcrdoor.js`) are modularized into small ES modules, DPR is bounded (`<= 2`), camera motion uses damped interpolation rather than layout-thrashing DOM reflows, and a one-click `LO-FI` (`/?reading=1`) escape hatch serves readers who prefer plain text.

### How `/lab/house/` v4 Applies These Lessons (Original Art & Code)
- **Real hand-illustrated raster art (zero Canvas 2D box primitives)**: Replaced procedural `drawBox()` furniture and containers (`house-draw-utils.js` removed completely) with a cohesive set of hand-illustrated Warm Ink & Gouache Storybook cutaway room paintings and paired closed/open prop sprite sheets (tracked in [`docs/house-art-style-sheet.md`](docs/house-art-style-sheet.md) and packed into optimized per-room transparent WebP atlases under `src/assets/lab/art/`):
  - Study (`study-bg.webp` 116.6 KiB + `study-sprites.webp` 263.8 KiB — 48 sprites: 21 closed/open containers, sleeping ginger tabby cat, floor book stack, and 4 Tuanzi storybook mascot poses).
  - Sports & Aid Station (`sports-bg.webp` 103.2 KiB + `sports-sprites.webp` 55.2 KiB — 9 sprites: closed/open Trail Locker #050, Gym Locker #070, Aid-Station orange jar & cups tray, gold-pinned mountain contour map, and hopping mountain sparrow; lazy-loaded on demand).
  - Fun Room & Mini Park (`fun-bg.webp` 99.9 KiB + `fun-sprites.webp` 82.7 KiB — 12 sprites: off/on walnut CRT TV, idle/active reel-to-reel tape deck & mic, corked/blooming glass terrarium, settled/flowing brass hourglass, closed/popped gashapon capsule machine, and scattered/poetic sage magnetic board; lazy-loaded on demand).
- **Minimalist first-view chrome & keyboard-only accessible dock**: Removed static object labels, static doorway pills, and the always-visible bottom dock row so 95% of the viewport is uninterrupted storybook artwork. The accessible room & object dock (`#house-dock`) stays offscreen until keyboard `Tab` focus enters `:focus-within`; Tuanzi's whisper bubble auto-fades when idle and wakes gently on discoveries or hints.
- **Continuous in-world opening (zero modal popups)**: Removed `<dialog>` popups (`showModal()`). Selecting any of the 31 objects glides the camera directly to that object in the cutaway room (`1.92×` dolly zoom), animates its illustrated container from closed to open in place (box lid lifting as the newspaper/cards rise out, leather album opening into a two-page Polaroid spread, drawer sliding forward along its isometric rail, CRT television warming up with a phosphor scanline, locker door swinging open), and unfolds one of 16 medium-matched diegetic reading surfaces inside the live scene with a contextual return control (`Close leather album · Esc`, `Fold paper into parcel · Esc`, `Switch off CRT TV · Esc`).
- **Zero emoji site-wide**: Replaced every emoji codepoint in templates, scripts, interactive widgets, collection journal, and data files with bespoke 1.65px sepia-ink SVG icons (`src/assets/lab/house-icons.js`) and clear words.

### v4 Verification Evidence
- **Build, link check & unit/isolation tests**:
  - `bun run build`: passed (`Copied 155 Wrote 70 files`).
  - `bun run check`: passed (`Site checks passed: { pages: 65, files: 264 }`).
  - `node --test tests/lab.test.mjs`: passed (`2/2`, including assertions for zero `<dialog>` modals and zero emoji codepoints across `/lab/house/`).
- **Built-site emoji codepoint grep**: Scanned all built `.html`, `.js`, `.json`, `.css`, `.xml`, `.txt`, and `.svg` files in `_site/` for `[\U0001F000-\U0001FAFF\uFE0F\u200D]` and `\p{Emoji_Presentation}` → **`0` emoji codepoints** site-wide.
- **Headless Chrome + axe-core 4.14.1 (WCAG 2.0/2.1 A/AA)**:
  - **0 axe violations** across **18 audited states** (Study in auto-detected Lamp night, Sunlit, Dusk, and Rainy moods; keyboard-focused `#house-dock`; Sports 1440 & 390; Fun 1440 & 390; Whole-House Overview 1440; opened Photo Album, Brass Time Machine, and EdaDreams CRT TV at 1440 & 390; Field Collection Journal in EN & 中文; Chinese room & text directory).
  - **31/31 objects & secrets** verified opening in-world, rendering their interactive diegetic surface, and returning cleanly on `Escape`.
  - **0 console/page JS errors** and **0 horizontal overflow** at both `1440×900` and `390×844`.
- **Page weight, lazy loading & Mobile 4G load**:
  - Initial Study visit loads 14 local resources totaling **751.7 KiB decoded** (`769,747 bytes`; `+363.8 KiB` over v3's primitive shapes, justified by real 1152×864 hand-illustrated watercolor cutaway art `116.6 KiB` + 48-frame transparent WebP prop/mascot sprite atlas `263.8 KiB`, with **0 bytes** of Sports or Fun assets fetched on initial load). Visiting Sports lazy-loads `+163.5 KiB` (`sports-bg.webp` + `sports-sprites.webp` + module); visiting Fun lazy-loads `+188.1 KiB` (`fun-bg.webp` + `fun-sprites.webp` + module).
  - Three cold Mobile 4G runs (`390×844`, `2× DPR`, `4 Mbps down / 1.5 Mbps up / 80 ms RTT`, cache disabled): median **845 ms load event** (`836 / 845 / 848 ms`) and **1,326 ms interactive** (`1,313 / 1,326 / 1,331 ms`).
- **Captures**:
  - Desktop `1440×900`: [`house-study-1440.png`](docs/lab-previews/house-study-1440.png), [`house-sports-1440.png`](docs/lab-previews/house-sports-1440.png), [`house-fun-1440.png`](docs/lab-previews/house-fun-1440.png), [`house-overview-1440.png`](docs/lab-previews/house-overview-1440.png), [`house-album-1440.png`](docs/lab-previews/house-album-1440.png), [`house-timemachine-1440.png`](docs/lab-previews/house-timemachine-1440.png), [`house-collection-1440.png`](docs/lab-previews/house-collection-1440.png).
  - Mobile `390×844`: [`house-study-390.png`](docs/lab-previews/house-study-390.png), [`house-sports-390.png`](docs/lab-previews/house-sports-390.png), [`house-fun-390.png`](docs/lab-previews/house-fun-390.png), [`house-fun-after-390.png`](docs/lab-previews/house-fun-after-390.png).
  - End-to-end 3-transition GIF (Leather Book → Photo Album spread; Morning Parcel Box → *DailyNuts* broadsheet; Retro CRT TV → *EdaDreams* detective screen — open, interact/read, return): [`house-three-transitions-v4.gif`](docs/lab-previews/house-three-transitions-v4.gif).

---

## v5 Medium-True Physical Object Overhaul (Zero Panels / Overlay Boxes)

### Architectural Shift from v4 to v5
- **Zero overlay panels, cards, or reading panes**: Removed `.house-diegetic-sheet`, `.house-panel-bar`, and side-panel card chrome completely. Clicking any object dives the camera straight into the centered object (`2.45×` zoom, zero sideways panel offset), animates its room sprite open, and transitions directly into the **physical object itself as the full interface**, hand-styled in the same Warm Ink & Gouache Storybook aesthetic (`#2B1D14` sepia ink borders, cotton-paper grain, walnut, brass, leather, Tyvek, phosphor glass, and cinnabar ink).
- **Modular medium engine**:
  - [`src/assets/lab/house-panels.js`](src/assets/lab/house-panels.js): Procedural Web Audio foley synthesizer (`createSoundFx()`, off by default), draggable & clickable two-page book page-curl engine (`mountInteractiveBook()`), 6 book/album/shelf media, and the two-page **Stamped Field Collection Book** (`renderStampedCollectionBook()`).
  - [`src/assets/lab/house-media-devices.js`](src/assets/lab/house-media-devices.js): 7 mechanical & electronic physical devices (`vinyl-turntable`, `cassette-tape-deck`, `crt-television`, `laptop-desktop`, `monitor-os`, `nixie-chronometer`, `gashapon-machine`).
  - [`src/assets/lab/house-media-tactile.js`](src/assets/lab/house-media-tactile.js): 18 paper, wood, brass, locker, race-bib, wall-board, map, and botanical artifacts.
- **Game feel & Collection Book stamping**:
  - Discovering any object or secret presses a fresh angled cinnabar seal (`FOUND · STAMPED / 已收录 · 小屋图鉴`) onto the artifact, pulses the top-right Collection Book counter with a rubber-stamp thump, and stamps a permanent red seal into the two-page page-curl Field Stamp Album (`#house-collection-mount`).
  - Optional procedural Web Audio foley (strictly off by default until the visitor enables Sound) provides tactile feedback for paper page-turns, book thuds, wax-seal cracks, 33⅓ RPM vinyl needle drops (with warm low-pass analog maj7 chords), cassette transport clunks, CRT horizontal cathode warm-up hums, locker clanks, brass crank ratchets, capsule pops, coach whistle chirps, and water pours.

### Complete 31-Object Physical Medium Mapping

| # | Entry ID | Room | In-Room Clue | Medium Key | Medium-True Interaction & In-World Return |
|---|---|---|---|---|---|
| 1 | `obj-nlp-review` | Study | Thick Teal Volume | `two-page-book` | Two-page clothbound book spread (*NLP for Social Science Research*, CJS 2025); drag or click bottom corners (or `←`/`→`) to curl pages and tap printed methods tree nodes. Return: *Close book*. |
| 2 | `obj-trust-imputation` | Study | Bound Green Ledger | `two-page-ledger` | Two-page bound green survey ledger (*CFPS Trust Imputation*); tap `[MISSING · LOUPE]` ledger cells to inspect MNAR & local-context imputation on cotton ledger paper. Return: *Close survey ledger*. |
| 3 | `obj-mass-notes` | Study | Closed Spiral Notebook | `spiral-graph-notebook` | Wire-o spiral graph-paper lab notebook (*Multi-Agent Workflow Search*); curl pages from Round 1 trajectory SFT sketch to Round 2 marginal-gain limits. Return: *Close spiral notebook*. |
| 4 | `obj-booky-epub` | Study | Linen Reading Folio | `eink-folio-book` | Open linen book folio with Ex Libris pocket on left and 300-PPI matte e-ink slate on right; brush sentences to highlight and toggle Warm Paper / Night Ink. Return: *Close reading folio*. |
| 5 | `secret-photo-album` | Study | Leather-Bound Book | `photo-album-book` | Stitched brown leather photo album; curl pages across mounted photos held by four black triangular archival photo corners with handwritten captions (`portrait.jpg` + 5 marked `[PLACEHOLDER]` slots). Return: *Close leather album*. |
| 6 | `secret-bookshelf` | Study | Tilted Crimson Spine | `secret-book-nook` | Secret walnut bookshelf compartment; pull vertical painted book spines out from the shelf to read the open Ex Libris bookplate (`2` own works + `4` `[PLACEHOLDER]` slots). Return: *Slide secret shelf shut*. |
| 7 | `obj-time-essay` | Fun | Vinyl Sleeve & Turntable | `vinyl-turntable` | Illustrated cardboard LP jacket + carved walnut turntable (*This Is How I Learn About Time*); slide the 33⅓ RPM vinyl out onto the platter, drop the pivoting brass tonearm to spin grooves & read center track label (warm chord plays only if Sound is enabled). Return: *Lift needle & sleeve LP*. |
| 8 | `obj-podcast-cutter` | Fun | Cassette & Tape Deck | `cassette-tape-deck` | Brushed-aluminum *涌现FM* master cassette deck; push floating cassette into smoked-acrylic well, press `[ PLAY ]` to spin spoked tape hubs & bounce VU needles, and snip AI-marked red tape segments on the magnetic splice rail. Return: *Eject cassette*. |
| 9 | `obj-edadreams` | Fun | Retro CRT TV (off) | `crt-television` | Rabbit-ear walnut CRT television (*EdaDreams*); clicks on with horizontal cathode beam warm-up into curved emerald phosphor glass where you solve the 10-token context-budget detective case, or twist rotary `POWER` knob off. Return: *Switch off TV knob*. |
| 10 | `obj-knoweia` | Study | Closed Silver Laptop | `laptop-desktop` | Hinged silver laptop lid opening to a tiny playable KnoweiaOS desktop with a dark Python zsh Socratic tutor terminal window beside a paper `README.md` window. Return: *Close laptop lid*. |
| 11 | `obj-mind-imprint` | Study | Sleeping Desk Monitor | `monitor-os` | Studio display bezel with yellow `"Hunch 1st!"` sticky note; write or ink a sample human hunch on pinned Card 01 to unseal AI scaffolding Card 02, or tap the chin `STANDBY` LED. Return: *Sleep monitor*. |
| 12 | `secret-time-machine` | Study | Humming Brass Cabinet | `nixie-chronometer` | Riveted brass chronometer cabinet with 4 glowing amber Nixie tubes (`2015`–`2026`), rotary brass gear wheel, and printed telegraph biography strip. Return: *Latch brass hatch*. |
| 13 | `secret-gashapon` | Fun | Glass-Dome Capsule Machine | `gashapon-machine` | Illustrated glass-globe gashapon machine; turn the rotary brass crank `360°` to tumble painted spheres and drop a two-tone capsule into the chute, then tap the capsule to pop its two shells open and unfurl a real story fortune slip. Return: *Step back from gashapon*. |
| 14 | `obj-dailynuts` | Study | Tied Morning Parcel Box | `broadsheet-newspaper` | Unfolded 3-column *DailyNuts Gazette* newsprint broadsheet with visible vertical & horizontal center fold creases; tap columns to circle arXiv, GitHub, and Bilingual Dawn dispatches in red ink. Return: *Fold paper into parcel*. |
| 15 | `obj-opinion-structures` | Study | Wax-Sealed Survey Packet | `creased-letter-survey` | Vellum envelope with cracked crimson wax seal unfolding a 3-panel horizontally creased cotton working-paper letter comparing tightly bundled vs. multi-axis cross-society opinion structures. Return: *Refold letter into envelope*. |
| 16 | `obj-review-hub` | Study | Red-Ribbon Proof Envelope | `creased-letter-proof` | Kraft string-and-button proof envelope unfolding a 3-crease scholarly galley proof; mark red fountain-pen checkmarks in three referee margins and press the cinnabar `PROOF VERIFIED` seal. Return: *Refold letter into envelope*. |
| 17 | `obj-llm-as-reviewer` | Study | Stamped Referee Folder | `clipboard-rubber-stamp` | Grained walnut clipboard with antique brass clip, stacked referee rubric sheets, and a wooden-handled red rubber stamp that thumps an angled `CALIBRATED` ink impression onto the page. Return: *Set clipboard down*. |
| 18 | `obj-software-labor` | Study | Kraft Dossier & Scale | `physics-brass-scale` | Antique two-pan brass balance scale on walnut plinth above an unfolded labor briefing; place `50g`, `75g`, and `90g` engraved brass evidence weights onto the right pan to tilt the beam against hype headlines. Return: *Clear scale pans*. |
| 19 | `obj-policy-diffusion` | Study | Ribbon-Tied Scroll | `parchment-scroll` | Aged parchment scroll unrolled between two turned walnut end-rollers; step across `2002–2007`, `2008–2014`, and `2015–2021` to trace river-and-province policy diffusion paths. Return: *Roll up scroll*. |
| 20 | `obj-lingloom` | Study | Cedar Index Box | `cedar-index-box` | Open hinged cedarwood 3×5 index box with `JP / ES / FR` kraft divider tabs and a ruled 3×5 flashcard that flips `180°` in 3D (`rotateY`) to show contextual meaning & FSRS intervals on the back. Return: *Latch cedar lid*. |
| 21 | `obj-vocab-builder` | Study | Side-Table Drawer | `drawer-word-ring` | Pulled-out dovetailed oak drawer with brass half-moon pull holding punched context-vocabulary cards swinging around a hinged brass binder ring. Return: *Slide drawer shut*. |
| 22 | `obj-claude-coach` | Study | Right Desk Drawer | `drawer-whistle-log` | Pulled-out green-baize walnut desk drawer holding a chirping brass coach whistle on braided cord beside an open stitched session-trace reflection logbook. Return: *Close desk drawer*. |
| 23 | `obj-personal-benchmark` | Sports | Trail Locker #050 | `locker-stopwatch` | Louvered slate-teal steel Locker `#050` swung open on left hinges to reveal a pick-up chrome mechanical split stopwatch (press top crown plunger to sweep the split hand) and pinned pace card. Return: *Swing Locker #050 shut*. |
| 24 | `obj-protect-brain` | Sports | Gym Locker #070 | `locker-chalkboard` | Louvered forest-sage steel Locker `#070` swung open to reveal a wood-framed slate gym chalkboard where you sort habits between `[BRAIN]` deep judgment and `[AI MUSCLE]` delegation. Return: *Swing Locker #070 shut*. |
| 25 | `secret-aid-station` | Sports | Race Bibs & Orange Jar | `flip-race-bibs` | Trail aid-station camp tabletop spreading all 9 real 2025–2026 weathered Tyvek race bibs (`#050`, `#070`, `#100`, etc.) with 4 corner safety pins; click any bib to 3D-flip `180°` and read the handwritten race story & `[PLACEHOLDER]` split notes on the RFID-backed reverse. Return: *Stack bibs & step back*. |
| 26 | `obj-lit-flow` | Study | Pinned Corkboard | `cork-pinboard` | Oak-framed natural corkboard with brass pushpins and crimson SVG yarn catenary threads linking seed papers and methodological forks to a pinned literature synthesis card. Return: *Step back from board*. |
| 27 | `secret-poetry-magnets` | Fun | Pastel Magnetic Wall Board | `magnetic-poetry-board` | Sage enameled steel wall board honoring 2022–2024 *Shiguang Poetry* volunteer years; snap bevel-edged ivory word-tile magnets onto the composition rail or lift them off to rearrange verses. Return: *Step back from magnets*. |
| 28 | `secret-trail-map` | Sports | Pinned Mountain Map | `contour-trail-map` | Walnut-framed topographic contour map studded with 9 clickable gold summit pins (`351+ km` across 2025–2026 courses) and a tied surveyor elevation tag along the lower frame. Return: *Step back from map*. |
| 29 | `obj-garden-wasteland` | Fun | Corked Glass Terrarium Jar | `bell-jar-terrarium` | Uncorked hand-blown glass bell-jar terrarium on walnut base with tilting miniature brass watering can that pours droplets and grows the 4-stage painted botanical flower (*To Garden This World from a Wasteland*). Return: *Cork glass jar*. |
| 30 | `secret-desk-tea` | Study | Steaming Terracotta Mug | `steaming-tea-window` | Cedar window sill with uncovered steaming terracotta tea mug on cork coaster (`[PLACEHOLDER]` real desk items note) below 4 pullable brass casement latches that switch live house weather (`Sunlit / Dusk / Rainy / Lamp`). Return: *Cover tea mug*. |
| 31 | `obj-friends-polarization` | Study | Hanging Brass Mobile | `kinetic-brass-mobile` | Suspended kinetic brass wire-and-sphere mobile above an engraved brass plaque; toggle counterweight between Friendship-Paradox Hub-Dominated topology and Random-Friend Baseline. Return: *Let mobile settle*. |

### Tailscale-Only Live Device Preview (`http://100.109.120.56:3411/lab/house/`)
- **Clean out-of-repo build directory**: `~/house-preview/site` (copied cleanly from `_site/` built off branch `lab/homepage-prototypes`, leaving `/Users/monkey/Codings/houx15.github.io` completely untouched by preview server runtime).
- **Network boundary**: Served by `~/house-preview/server.mjs` under macOS user `launchd` agent `~/Library/LaunchAgents/local.houx15.house-preview.plist`, explicitly bound to `host: '100.109.120.56'`, `port: 3411` (the Mac mini's Tailscale interface `utun4` address — never `0.0.0.0` or LAN/WAN interfaces).
- **How to check status**:
  ```sh
  lsof -nP -iTCP:3411 -sTCP:LISTEN
  curl -I http://100.109.120.56:3411/lab/house/
  ```
- **How to stop and remove the preview server**:
  ```sh
  launchctl bootout gui/$(id -u)/local.houx15.house-preview
  rm -f ~/Library/LaunchAgents/local.houx15.house-preview.plist
  rm -rf ~/house-preview
  ```

### v5 Verification Evidence
- **Build, link check & unit/isolation tests**:
  - `bun run build`: passed (`Copied 157 Wrote 70 files` in working checkout; `Copied 151 Wrote 66 files` in clean branch build).
  - `bun run check`: passed (`Site checks passed: { pages: 61, files: 255 }` on clean branch build; `{ pages: 65, files: 266 }` in working checkout).
  - `node --test tests/lab.test.mjs`: passed (`2/2`, verifying zero `<dialog>` modals, zero `.house-diegetic-sheet` / `.house-panel-bar` overlay panels, explicit `medium` metadata on all 31 objects/secrets, and zero emoji codepoints across all `/lab/house/` modules including `house-media-devices.js` and `house-media-tactile.js`).
- **Built-site emoji codepoint scan**: Scanned all `167` built text/SVG files in `~/house-preview/site` and `174` files in `_site/` for `\p{Emoji_Presentation}`, `\uFE0F`, and `[\u{1F000}-\u{1FAFF}]` → **`0` emoji codepoints**.
- **Headless Chrome + axe-core 4.14.1 (WCAG 2.0/2.1 A/AA)**:
  - **0 axe violations** across **63 audited states** covering desktop `1440×900` and mobile `390×844` across rooms, all major medium classes (books, ledgers, spiral notebooks, e-ink folios, photo album, secret bookshelf, vinyl turntable, cassette deck, CRT TV, laptop OS, monitor OS, Nixie chronometer, gashapon machine, broadsheet newspaper, creased letters, walnut clipboard, brass balance scale, cedar index box, drawers, steel lockers `#050` & `#070`, 3D-flipping race bibs, magnetic poetry board, contour trail map, bell-jar terrarium, tea window sill, kinetic mobile), the two-page Stamped Field Collection Book (Spreads 1 & 2), and Chinese (`中文`) medium rendering.
  - **93/93 full open → interact → physical return cycles** (`31/31` objects at `1440×900`, `31/31` at `390×844`, and `31/31` under `prefers-reduced-motion: reduce`) passed with **0 runtime/HTTP errors** and **0 horizontal overflows**.
- **Tailscale live server verification**:
  - `lsof -nP -iTCP:3411 -sTCP:LISTEN` confirmed Node listening **exclusively** on `100.109.120.56:3411 (LISTEN)`.
  - `curl -fsSI http://100.109.120.56:3411/lab/house/` returned `HTTP/1.1 200 OK` (`Content-Type: text/html; charset=utf-8`, `X-Robots-Tag: noindex, nofollow`).
- **Page weight, lazy loading & Mobile 4G cold load (`390×844`, 2× DPR, 4 Mbps down / 1.5 Mbps up / 80 ms RTT)**:
  - Initial load fetches `14` resources (`518.5 KiB` initial HTML/CSS/JS/JSON + lazy room WebP art streamed on canvas render, with **`0` bytes** of Sports or Fun room assets fetched on initial Study visit).
  - Three cold Mobile 4G runs: median **`1,095 ms` load event** (`1095 / 1095 / 1105 ms`) and **`1,583 ms` interactive** (`1580 / 1583 / 1591 ms`).
- **10 End-to-End Medium GIFs (`5 media × 1440×900 & 390×844`) + v5 Stills**:
  1. **Book (Two-Page Spread & Page-Curl · `obj-nlp-review`)**: [`house-v5-book-1440.gif`](docs/lab-previews/house-v5-book-1440.gif) · [`house-v5-book-390.gif`](docs/lab-previews/house-v5-book-390.gif)
  2. **Vinyl Record & Turntable (`obj-time-essay`)**: [`house-v5-record-1440.gif`](docs/lab-previews/house-v5-record-1440.gif) · [`house-v5-record-390.gif`](docs/lab-previews/house-v5-record-390.gif)
  3. **Retro CRT Television (`obj-edadreams`)**: [`house-v5-tv-1440.gif`](docs/lab-previews/house-v5-tv-1440.gif) · [`house-v5-tv-390.gif`](docs/lab-previews/house-v5-tv-390.gif)
  4. **Wax-Sealed Envelope & Creased Letter (`obj-opinion-structures`)**: [`house-v5-letter-1440.gif`](docs/lab-previews/house-v5-letter-1440.gif) · [`house-v5-letter-390.gif`](docs/lab-previews/house-v5-letter-390.gif)
  5. **Glass-Dome Gashapon Machine (`secret-gashapon`)**: [`house-v5-gashapon-1440.gif`](docs/lab-previews/house-v5-gashapon-1440.gif) · [`house-v5-gashapon-390.gif`](docs/lab-previews/house-v5-gashapon-390.gif)
  - Bonus v5 stills: [`house-v5-collection-1440.png`](docs/lab-previews/house-v5-collection-1440.png) (Two-Page Stamped Field Album) · [`house-v5-racebib-flipped-1440.png`](docs/lab-previews/house-v5-racebib-flipped-1440.png) (3D-Flipped Tyvek Race Bib reverse).

---

## v6 Real-Material Pass & Data-Only Gap Mapping

### Inventory & Source-Mining Rules
1. **Placeholder Audit**: Inventoried every v5 placeholder across `src/_data/labHouse.js`, `src/_data/labCatalog.js`, `src/lab/house.njk`, `src/assets/lab/house-panels.js`, `src/assets/lab/house-media-devices.js`, and `src/assets/lab/house-media-tactile.js` (`photoPlaceholders` slots 2–6, `bookPlaceholders` slots 3–6, `races` split/elevation/story `[PLACEHOLDER]` tags, `secret-desk-tea` coaster `[PLACEHOLDER]` note, `<section class="house-placeholder-box">` banner in `house.njk`, and generic demo text inside interactive media).
2. **Real-Source Inventory (Zero Invention, Public-Only GitHub Filter)**:
   - Mined tracked posts, learning notes, project pages, `src/about.njk`, `src/assets/resumes/{Yuxin_Hou_Resume_EN,Hou_Yuxin_Resume_CN}.pdf`, `src/_data/{papers,portfolio,sports}.json`, `src/assets/{biography,companion-stories}.js`, and tracked project images in this repository.
   - Queried `gh repo list houx15` filtered strictly by `isPrivate === false` (`70` public repositories; zero private repositories accessed or quoted) and extracted verbatim content from public READMEs and public source files (`DailyNuts`, `lingloom`, `vocab-builder`, `LLM-as-Reviewer`, `opinion-structure-across-societies`, `epub-reader-tauri`, `my-epub-reader`, `data-imputation-reading-list`).
3. **Key Mapping & Conservative Deviation Log**:
   - **Photo Album (`secret-photo-album`)**: Replaced 3 `[PLACEHOLDER]` slots with tracked real historical project images (`content/projects/mind-imprint/pro-project.png`, `content/projects/epub-reader-tauri/reader.png`, `content/projects/lit-flow/reading.jpg`) alongside `src/assets/portrait.jpg`. Left Pages 5–6 as quiet unlabelled empty linen mounts (`isGap: true` in `labHouse.js`, zero `PHOTO PLACEHOLDER` badge in UI) awaiting Yuxin's personal trail/campus/desk photos.
   - **Secret Bookshelf (`secret-bookshelf`)**: Replaced `[PLACEHOLDER]` bookplates with 5 real books/monographs authored, quoted, or cited directly in Yuxin's writing (*Things in Nature Merely Grow* by Yiyun Li; *Statistical Models and Shoe Leather* by David A. Freedman; *Statistical Analysis with Missing Data* 3rd ed. by Little & Rubin; *NLP for Social Science Research* by Hou & Huang, *CJS* 2025; *AI as Normal Technology* by Narayanan & Kapoor). Left Spine 6 as an unlettered clothbound book opening to a ruled `EX LIBRIS · YUXIN HOU` blank bookplate (`isGap: true` in data, zero `Author TBD` or `[PLACEHOLDER]` text in UI) awaiting Yuxin's 10–20 personal leisure books.
   - **9 Endurance Races (`secret-aid-station` & `secret-trail-map`)**: Removed UI `[PLACEHOLDER]` tags from all 9 flipped Tyvek race bibs; added discipline metadata and structured data-only gap flags (`isGap: true`, `gaps: { finishTime, elevationGain, personalStory, resultUrl }`) while displaying `—` cleanly on the physical RFID backing until official splits and memories are supplied.
   - **Desk Tea & Work Habits (`secret-desk-tea`)**: Replaced `[PLACEHOLDER]` coaster copy with real 30-minute block-tracking notes (`16 × 30-min blocks` since `2025-11-06`, *"具体的事情是洪水，会自动填充所有的时间"*, and Claude Code + git worktrees + Tauri reader workflow) from `content/blog/claude-work-habits/index.md`, recording physical desk hardware/tea brands as `isGap: true` in data.
   - **Draft Capsule Fix (`secret-gashapon`)**: Discovered that `storyCards` card #6 (`evaluation` → `/reports/evaluation-and-information-access/`) pointed to a `draft: true` report excluded from `_site/`. Replaced it in `labHouse.js` with published `Zrobot` (`content/projects/zrobot/index.md` → `/projects/zrobot/`).
   - **Deepened All Interactive Object Media with Verbatim Real Material**: Updated `vocab-builder` (`tb1-g3a-u1` *On the Farm* `sheep / ship / cats` phonics blocks & `mastered → sleeping → awakened` review loop), `lingloom` (verbatim `飲む / gustar / commander` cards from `lib/content/{ja,es,fr}.ts`), `LLM-as-Reviewer` (`SSDataBench` GSS 2018 `500 dev rows` & `S0–S7` strata without exposing internal `@Evie Hou` doc handle), `opinion-structure-across-societies` (`ANES/EVS/WVS × Twitter/Weibo` & `PR/eRank/srank`), `software-labor` (Revelio `130.75M → 54.65M → 87.48M`, `9.30% → 5.35%`, `-52.5%` vs. `-42.6%`), `policy-diffusion` (all 3 Tsinghua papers across `12,356` and `2,163` policy documents), `mass-notes` (`Qwen3.6-27B`, `8×18` rollouts, `119 trajectories / 17.22M tokens`, `6×H100` 19h LoRA SFT), `edadreams` (cybersecurity engineer `Eda` email/domain/server-log prerequisite puzzle), `podcast-cutter` (`[region]`, `[filler-run]`, `[editorial]` word-timestamp cuts), `personal-benchmark` (`Personal AI Scorer Kit` YAML + `EXAM.md` + `3×` stability runs), `protect-brain` (`2^(复杂+未知+重要)` `1/2/4/8` tiers), `garden-wasteland`, `time-essay`, and `poetry-magnets`.
   - **Full Chinese Inventory & Privacy Checklist**: Documented per-room/per-object sources, public-visibility boundary questions, and personal material gaps in [`docs/lab-previews/materials-v1.md`](docs/lab-previews/materials-v1.md).

### v6 Verification Evidence
- **Build, link check & unit/isolation tests**:
  - `bun run build`: passed (`Copied 157 Wrote 70 files` in working checkout; `Copied 151 Wrote 66 files` in clean branch build).
  - `bun run check`: passed (`Site checks passed: { pages: 61, files: 255 }` in clean branch build; `{ pages: 65, files: 266 }` in working checkout).
  - `node --test tests/lab.test.mjs`: passed (`2/2`, including v6 assertions for zero `.house-placeholder-box` banner, zero `[PLACEHOLDER]` UI labels across HTML and medium renderers, `isGap: true` data-only gap markers on unfilled slots, and exclusion of draft report URLs from capsules).
- **Zero-emoji scan**: Scanned `167` built text/SVG files in `~/house-preview/site`, `174` built files in `_site/`, plus `docs/lab-previews/materials-v1.md` and `implementation-notes.md` for `\p{Emoji_Presentation}`, `\uFE0F`, and `[\u{1F000}-\u{1FAFF}]` → **`0` emoji codepoints**.
- **Headless Chrome + axe-core 4.14.1 (WCAG 2.0/2.1 A/AA)**:
  - **0 axe violations** across **87 audited states** (`63` core v5/v6 states + `24` additional v6 filled-object & data-gap states at `1440×900` and `390×844`, covering Photo Album Spreads 1, 2, and 3 empty linen mount, Secret Bookshelf Spine 1 and Spine 6 blank bookplate, flipped `obj-lingloom` 3×5 card, `obj-vocab-builder` phonics ring, `secret-desk-tea` 30-min block coaster, `obj-lit-flow`, `obj-policy-diffusion`, `obj-review-hub`, flipped Shennongjia 70 km race bib, and `obj-edadreams` CRT TV).
  - **93/93 full open → interact → physical return cycles** (`31/31` at `1440×900`, `31/31` at `390×844`, `31/31` under `prefers-reduced-motion: reduce`) passed with **0 runtime/HTTP errors** (confirming all 4 real photo album images return `HTTP 200` on the clean branch build) and **0 horizontal overflows**.
- **Tailscale live device preview**:
  - Clean branch build copied to `~/house-preview/site`; `curl -fsSI http://100.109.120.56:3411/lab/house/` returned `HTTP/1.1 200 OK` (bound strictly to Tailscale IP `100.109.120.56:3411`).
- **v6 Previews (`7` filled objects × `1440×900` & `390×844` = `14` PNGs + `2` page-turn GIFs)**:
  1. **Leather Photo Album (`secret-photo-album`)**: [`house-v6-album-1440.png`](docs/lab-previews/house-v6-album-1440.png) · [`house-v6-album-390.png`](docs/lab-previews/house-v6-album-390.png) · [`house-v6-album-1440.gif`](docs/lab-previews/house-v6-album-1440.gif) · [`house-v6-album-390.gif`](docs/lab-previews/house-v6-album-390.gif)
  2. **Secret Bookshelf Compartment (`secret-bookshelf`)**: [`house-v6-bookshelf-1440.png`](docs/lab-previews/house-v6-bookshelf-1440.png) · [`house-v6-bookshelf-390.png`](docs/lab-previews/house-v6-bookshelf-390.png)
  3. **Lingloom Cedar Index Box (`obj-lingloom`)**: [`house-v6-lingloom-1440.png`](docs/lab-previews/house-v6-lingloom-1440.png) · [`house-v6-lingloom-390.png`](docs/lab-previews/house-v6-lingloom-390.png)
  4. **vocab-builder Side-Table Drawer (`obj-vocab-builder`)**: [`house-v6-vocab-1440.png`](docs/lab-previews/house-v6-vocab-1440.png) · [`house-v6-vocab-390.png`](docs/lab-previews/house-v6-vocab-390.png)
  5. **Steaming Tea Mug & 30-Min Block Coaster (`secret-desk-tea`)**: [`house-v6-desktea-1440.png`](docs/lab-previews/house-v6-desktea-1440.png) · [`house-v6-desktea-390.png`](docs/lab-previews/house-v6-desktea-390.png)
  6. **3D-Flipped Tyvek Race Bib (`secret-aid-station`)**: [`house-v6-racebib-1440.png`](docs/lab-previews/house-v6-racebib-1440.png) · [`house-v6-racebib-390.png`](docs/lab-previews/house-v6-racebib-390.png)
  7. **EdaDreams Retro CRT Television (`obj-edadreams`)**: [`house-v6-edadreams-1440.png`](docs/lab-previews/house-v6-edadreams-1440.png) · [`house-v6-edadreams-390.png`](docs/lab-previews/house-v6-edadreams-390.png)

---

## Production Launch · House Promoted to Root Homepage (`/` & `/zh/`)

### Launch Architecture & Preserved Routes
- **Root homepage (`/` & `/zh/`)**: Promoted the 2.5D Warm Ink & Gouache Storybook House directly to `src/index.njk` using dedicated production layout [`src/_includes/house-home-layout.njk`](src/_includes/house-home-layout.njk).
- **Quiet, continuous paths to the Classic View (fast scan, no-JS, reduced-motion)**:
  1. **Top-right HUD pill (`Classic view` / `简洁视图`)** and keyboard first-Tab skip link jump straight to `#classic-view` right below the `100dvh` room stage — containing the complete `.site-header` navigation (`Research`, `Projects`, `Writing`, `About`, `Résumé / 简历`), fast-scan biography & portrait, flagship shortcuts, top 3 published papers, recent updates, all 23 house works, 9 verified 2025–2026 races, and `.site-footer` (`Privacy policy`, `Email`, `GitHub`).
  2. **Standalone Classic URL (`/classic/` & `/zh/classic/` via [`src/classic.njk`](src/classic.njk))**: Preserves the non-canvas classic profile homepage (plus a printed colophon shortcut inside the House Field Stamp Album and `#classic-view` header), with `.home-update-kind` contrast upgraded to `#53584e` (`7.1:1` WCAG AAA) and `.home-ai-stage` set to `overflow: clip` for zero mobile overflow.
  3. **No-JS & `prefers-reduced-motion`**: `<noscript>` collapses `.house-stage` to `height: auto` and hides inert canvas chrome so `#classic-view` opens immediately above the fold when JavaScript is disabled; `prefers-reduced-motion: reduce` highlights the `Classic view` control and disables autonomous motion/drift.
- **Data gaps (`isGap: true`) cleanly hidden on live site**:
  - Kept `isGap: true` metadata intact in `src/_data/labHouse.js` for owner follow-up while filtering unfilled items out of live UI renderers (`renderPhotoAlbumBook` shows only the 4 real photos across 2 full spreads; `renderSecretBookshelfNook` shows only the 5 real books; `renderFlipRaceBibs` uses real distance-derived bib digits and omits unfilled split placeholders; `booky-epub` summary drops internal review parenthetical).
- **SEO, Social Preview & 1-Hop Preload**:
  - Production `<head>` on `/` and `/zh/` omits `noindex`, sets canonical and `hreflang` (`en`, `zh-CN`, `x-default`), Open Graph + Twitter `summary_large_image` card pointing to `https://houx15.github.io/assets/house-social.jpg` (`1200×630`, `94.4 KiB`), and preloads `study-bg.webp`, `catalog.json`, `house-data.json`, `house.js`, and `house-room-study.js` in parallel while keeping Sports and Fun room assets lazy-loaded.


---

## Homepage v7 (`/lab/house/`) · Architecturally Grounded 4-Room World & Direct Illustrated Objects (Fix Round 2)

### Design Note & Root-Cause Redesign ([`docs/house-v7.md`](docs/house-v7.md))
- **Isolated on `/lab/house/`**: Keeps the launched root homepage (`/`, `/zh/`, `/classic/`) 100% untouched on v6 until owner approval.
- **1-to-1 Dedicated Close-Up Paintings & Direct Physical Surfaces (Zero Web Cards, Zero Internal Authoring Notes)**:
  1. **The Study (`study`)**:
     - **Walnut Bookshelf (`station-bookshelf.webp`)**: Pull any of 6 clothbound spines directly off the walnut shelves onto the foreground ledge; drag or tap folded triangular paper dog-ear corners (`ArrowLeft`/`ArrowRight`) to curl a **touch-safe two-sided 3D paper leaf (`rotateY 0 -> -180deg`)** across up to 3 spreads (6 pages) with `touch-action: none`, `setPointerCapture`, `pointercancel`/`lostpointercapture` recovery, deterministic `data-past-half` backface isolation, and a 3-stage cellulose paper-turn `AudioBuffer` (`0.36s–0.42s` lift, arch rustle, and page-landing thump).
     - **Moving Two-Drawer Oak Offprint Cabinet (`station-papers-cabinet.webp` + `station-papers-lower.webp`)**: Clicking the upper or lower engraved brass drawer plates physically slides the painted upper and lower oak drawers open and shut (`Published Offprints · 5` vs. `Working Manuscripts · 5`) and aligns the stepped manila folders inside whichever drawer mouth is open; pulling a folder lifts an angled saddle-stitched ivory offprint booklet onto the oak bench while keeping the moving cabinet visible on both desktop and phone.
     - **Folded Broadsheet Newspaper Stack (`station-newspaper.webp`)**: Sepia newsprint ink typeset in 2 columns directly onto the skewed folded newsprint stack beside the teacup on the oak side table, with flat unfold and edition turning across all 7 published non-personal essays.
     - **Writing Desk & Pull-Chain Brass Lamp (`closeup-study-desk.webp`, exclusive to Writing Desk)**: Pull the hanging brass lamp bead-chain (`Warm` vs. `Daylight`) and flip loose ruled cotton rag stationery sheets resting angled inside the painted green leather blotter (`2025-11-06` work-habits reflection + quiet blank rag sheet #02; zero `draft: true` leakage).
     - **Window-Bench Wainscot Panel (`station-diary.webp`)**: Painted recessed wood seam under the right window bench (placed last in Study Tab order and excluded from arrival sunlight pulse); slides open to reveal a dark walnut cubby where unfastening the antique-brass clasp opens a touch-safe two-sided 3D-curling ruled personal diary.
  2. **Geek Workshop (`workshop`)**:
     - **Hardware Workbench (`closeup-workbench.webp`, exclusive to Hardware Bench)**: Dark anodized phosphor oscilloscope (`0` rAF when `BUS POWER: OFF`), `Zrobot` and `SuperNono` PCB modules, and a masking-taped blue cyanotype engineering blueprint + Polaroid test print directly on the blue ESD cutting mat.
     - **Vintage CRT Computer (`closeup-computer.webp`)**: Physical bezel power switch triggering a phosphor cathode bloom + `WORKBENCH ROM BIOS v2.7` boot sequence into overlapping **draggable, focusable, closable `WorkbenchOS` windows** (`Projects.dir`, `Terminal.zsh` supporting `ls`, `cd`, `pwd`, `cat`, `open`, `whoami`, `uname`, `date`, `stack`, `history`, `clear` + command history, playable 10-token `EdaDreams.exe`, and `Lingloom.app` FSRS/phonics).
  3. **Painting Studio & Podcast Corner (`studio`)**:
     - **North-Light Easel, Canvas Rack & Interactive Gouache Canvas (`closeup-easel.webp`)**: Dip any of 5 gouache pigment wells on the porcelain palette (or tap `Rinse`) and **paint wet gouache brush strokes directly onto the woven primed linen `<canvas>`** resting squarely on the oak H-frame easel, preserving strokes across all 3 swap-able stretched frames (`#01`–`#03`) in the upright wooden rack (zero text cards, zero misattributed blog illustrations).
     - **Emergence FM (`涌现FM`) Steel Open-Reel Console (`closeup-podcast.webp`)**: Dark anodized-steel & walnut-cheek 1/4-inch open-reel recorder (`0` rAF when stopped) with illuminated magnetic splice window showing two-pass word-boundary cut markers (`region`, `filler-run`, `habit`, `editorial`, `stutter`) from `content/projects/podcast-cutter-skills` + Xiaoyuzhou channel link.
  4. **AI Team Factory (`factory`)**:
     - **Dedicated 4-Bay Control Floor (`station-factory.webp`)**: Four painted oak-and-brass machines under overhead pneumatic tubes (horizontally panning the painted scene to focus the active machine on phone): flip 16 half-hour wooden blocks on Bay 01 (`2025-11-06` `16` concrete blocks vs. `12 task + 4 open`), pull the brass dispatch lever, light 3 verification gates on Bay 03's green CRT, and read the compact brass-grommeted manila work tag.
  5. **Portal A (`mountains`, `mountains-v7.webp`)**: Hinged porthole cabin door swings inward on hinges revealing the four ascending snowy peaks of **Mt. Siguniang (Yaomei Peak)** above a 4-bay wooden trailhead rack: weathered pine corkboard with 9 thumbtacked 3D-flipping race tags (`src/_data/sports.json`), carved dark-cedar Caofeidian Triathlon plank, timber-post brass bicycle bell, and wood-framed dark-slate CrossFit chalkboard (`2^(C+U+I)`).
  6. **Portal B (`galaxy`, `galaxy-bg.webp` + `galaxy-globe-tex.webp`)**: Hinged arched astrolabe door swings open into the deep indigo Milky Way starfield, launching a 1.32s cosmic freefall onto a ray-cast **3D painted Travel Globe** locked to a **fixed `23.4°` antique-brass meridian axle** (longitude-only polar spin, `dt` exponential damping, `2.1x` East Asia regional cluster zoom, idle-zero rAF, riveted midnight-and-brass horizon cartouche, and 12 verified `biography.js` + `sports.json` pins).
- **Hinged Isometric Doors, Unified `0.5x` House Cutaway & Full-Width 5-Wing Mobile Switcher**:
  - All 10 interior and portal doors define calibrated 4-corner isometric `leaf` polygons that swing open on their vertical hinge edges (`drawIsometricHingedDoor`) to reveal an interior/vista slice of the painted destination before crossing the threshold.
  - `0.5x` Map renders one unified 4-room cutaway house painting (`floorplan-v7.webp`) sharing interior cross-walls, doors, and brass pipes—zero 4-card grid borders.
  - On `390×844` phones, the 5-column top switcher keeps all 5 wings (`Map`, `Study`, `Workshop`, `Studio`, `Factory`) 100% visible simultaneously (`scrollWidth === clientWidth === 376px`, each `73×44px`), every visible button/link is `>= 44×44px`, and zero internal authoring/checklist strings appear anywhere in `#v7-stage` or `#house-text-fallback`.

### v7 Verification Evidence (Fix Round 2)
- **Build, link check & full test suite**:
  - `bun run verify` (clean `origin/main` + v7 overlay): passed all unit, corpus, site, and lab tests (including unified `floorplan-v7.webp`, `station-papers-lower.webp`, 10-door isometric `leaf` geometry, zero internal authoring notes in visitor bundles, and zero-dingbat/zero-emoji assertions), Eleventy production build, and `scripts/check.mjs`.
- **Playwright Chromium + Unfiltered `@axe-core/playwright` (`AxeBuilder` with ALL default rules)**:
  - **`0` axe violations** and **`0` console/page errors** across **29+ desktop & mobile touch states** (`1440×900` and `390×844` `isMobile: true, hasTouch: true`), covering `0.5x` unified floor plan, rooms, hinged door swings, upper & lower open oak drawers, CRT ROM BIOS boot + multi-window OS, gouache-painted linen easel, dark-steel podcast deck, all 4 AI Factory bays, all Mountain Door surfaces, Milky Way Travel Globe, and EN/中文 switching.
  - **CDP Touch Page-Curl & `touchCancel` Verification (`390×844` touch on BOTH Bookshelf & Unclasped Secret Diary)**: Verified full right-to-left touch swipe advances cleanly (`p. 1/2 -> p. 3/4`, `.v7-curling-leaf.hidden === true`, zero front/back text overlap mid-curl) AND mid-drag `Input.dispatchTouchEvent('touchCancel')` springs back cleanly (`hidden === true`, zero frozen half-turned state).
  - Verified **`0` visible `< 44×44px` buttons/links** on `390×844` landing, all 5 room switcher buttons visible (`left: 9..381 <= 390`), warm 3.6s radial arrival sunlight pulse settling to **`0` idle `requestAnimationFrame` callbacks**, and **`0` leaked listeners** across sequential station traversal.
- **Mobile 4G Cold Load (`390×844`, `2× DPR`, `4 Mbps down / 1.5 Mbps up / 80 ms RTT`, cache disabled)**:
  - Three cold runs: median **`525 ms` load event** (`521 / 525 / 527 ms`) and **`827 ms` interactive** (`823 / 827 / 829 ms`).
- **22 Re-Recorded Desktop (`1440×900`) & iPhone (`390×844`) Interaction GIFs + Stills**: Saved under `docs/lab-previews/v7/` covering `book-flip` (3D leaf curl across 3 spreads + touch drag), `papers-cabinet` (moving upper/lower painted oak drawers + angled offprint), `newspaper`, `computer` (ROM BIOS boot + draggable windows + zsh), `galaxy-fall` (hinged arched door swing + cosmic fall), `globe-spin` (`23.4°` axle + East Asia `2.1x` zoom + brass cartouche), `mountain-door` (hinged porthole door swing + pine corkboard + triathlon plank + chalkboard), `podcast` (dark-steel open-reel deck), `ai-factory`, `studio` (live gouache painting on the easel canvas), and `zoom-in-out` (unified `0.5x` house cutaway <-> room <-> object).
