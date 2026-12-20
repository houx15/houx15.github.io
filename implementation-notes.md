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
