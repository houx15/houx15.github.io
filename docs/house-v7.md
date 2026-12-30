# Category-Ordered Hand-Painted House Homepage (`/` & `/zh/`)

The homepage at `/` and `/zh/` (and its development preview route `/lab/house/`) presents Yuxin Hou's work as a hand-painted Warm Ink & Gouache house organized strictly at the category level: **one object = one category, one category = one object**.

## Core Rules

1. **Stillness and exploration**. The room painting stays still. Hover warms only the object under the pointer. Doors and floor plan wings keep their signs. Object names remain available to keyboards and screen readers through the original controls.
   - The Study Samoyed and what it touches are the only exceptions. The dog moves on its own canvas, with the armchair, tea table and desk chair masking it in depth. Its route stays clear of the journal on the window bench.
   - Each pose is one complete drawing. Distance advances the eight-frame walks, and the six-frame pivot keeps its floor position. The Study requests one sheet after its backdrop loads. Touch devices use the smaller sheet.
   - The puppy follows a pan after a short delay, sits for 13 seconds and naps for 49. A scratch interrupts the action at its current spot. The puppy rolls, stands and resumes its route or unfinished meal.
   - Fallen books and papers return to the shelf and cabinet before opening the same reading views. The bowls queue in the order filled.
   - Leaving the room, reading or hiding the tab stops the animation. Reduced motion keeps a resting pose with no automatic falls. No dog state survives a reload. The existing sound switch controls the footsteps, water and book sounds.
2. **One Object per Category**:
   - **Study (`#study`)**:
     - *Writing Desk (`#desk`, `#desk/<slug>`)* — All published articles and reports (`content/blog`, `content/reports`), plus the Personal writing archive (`/writing/personal/`) as the last line of the Table of Contents.
     - *Tea-Table Newspaper* — Direct link to `https://dailynuts.houyx15.workers.dev/today` in a new tab (`DAILY NUTS · 每日坚果` painted directly on the front page).
     - *Desk Badge (`#badge`, with `#album` as an alias)* — Portrait, introduction, CV PDFs, academic training, product & AI advisory experience, nonprofit fieldwork, press interviews & public talks, and contact links (`src/assets/ui.js`, `src/assets/biography.js`, `src/_data/site.json`).
     - *Oak Filing Cabinet (`#papers/<drawer>/<id>/p/<n>`)* — Published papers in the upper drawer and working papers in the lower drawer (`src/_data/papers.json`, `src/_data/portfolio.json`).
     - *Walnut Bookshelf (`#notes`, `#notes/<slug>/p/<n>`)* — One clothbound volume per published reading note in `content/notes`; the remaining painted volumes are scenery.
   - **Workshop (`#workshop`)**:
     - *Vintage CRT Computer (`#projects`, `#projects/<group>/<slug>`)* — All published projects (`content/projects`) grouped by domain.
     - *Mountain Door (`#sport`, `#sport/p/<n>`)* — Endurance trail running and triathlon course cards (`src/_data/sports.json`).
   - **Studio (`#studio`)**:
     - *Open-Reel Tape Recorder (`#podcast`)* — *Emergence FM* (`《涌现FM》`) link to Xiaoyuzhou.
     - *Starlight Door (`#places`, `#places/<pinId>`)* — 3D painted travel globe and linen postcards (`src/_data/places.json` + `src/_data/sports.json`).
   - **Floor Plan (`#plan`)**: Cutaway architectural map of the three active wings; the fourth lower-right room is darkened under dust sheets with its door shut.
3. **Proportional Artwork & Live Measured Pagination**:
   - Every scene and object painting is locked to its native aspect ratio (`16:9` `.v7-art-lock-frame`, `3:4` `.v7-square-lock-frame`, `9:16` `.v7-portrait-lock-frame`) so no painting ever stretches.
   - All sheets paginate by live DOM/Canvas measurement with reserved footer space, `>= 14 px` prose (`up to ~18 px` on large sheets), `>= 44 px` touch targets, and zero nested scrollbars.
4. **Addresses, Keyboard & Fallback**:
   - Every room and opened state writes and restores URL history so Browser Back, Forward, Reload, and shared links work naturally, and returning from a full article restores focus to that line of the contents list.
   - Complete server-rendered accessible HTML directory (`#classic-view`) works with screen readers, keyboard navigation, in-place language switching, and `<noscript>`, while `/classic/` and `/zh/classic/` remain available directly.

## Map Data & Open Licences

- **China Provincial Outlines (`src/assets/lab/v7/china-provinces-geo.js`)**: Derived from **Natural Earth** 1:10m Cultural Vectors, *Admin 1 – States, Provinces* (`ne_10m_admin_1_states_provinces`, release `v5.1.2`, https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/), dedicated to the **Public Domain** (https://www.naturalearthdata.com/about/terms-of-use/; full notice in `docs/natural-earth-license.txt`).
- **Typography & Icons**: Display and essay serif fonts carry SIL Open Font License 1.1 notices in `src/assets/personal-type/`; Feather icons carry the MIT License in `docs/feather-license.txt`.
