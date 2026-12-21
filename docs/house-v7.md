# Homepage v7 Design Note: An Architecturally Grounded Place to Explore

## 1. Root-Cause Metaphor & Rules of Physical Plausibility

Homepage v6 established the hand-illustrated Warm Ink & Gouache Storybook art direction (`#2B1D14` sepia fountain-pen ink, honey oak, walnut, antique brass, and cotton-paper washes on `#EFE4CE` cold-press parchment), while owner feedback identified four structural problems to solve from the root: confusing bottom chrome, elements moving in ways that break physical laws, props scattered on the floor, and object views that devolved into generic web-card overlays.

**Homepage v7 (`/lab/house/`)** redesigns the world and its object mechanics while keeping `/` untouched until owner approval:

1. **1-to-1 Illustrated Objects That Change State in Place**: Every station has its **own dedicated close-up illustration**—never five stations sharing one desk painting, and never a full-screen white HTML card dropped over a room. Selecting a piece of furniture dollies the camera smoothly into that object (`2.5x`) and cross-dissolves into its dedicated close-up painting where you manipulate the physical object directly: pull clothbound spines off the walnut shelf and drag a two-sided 3D curling page across the gutter, pull brass handles on the oak filing cabinet to lift stepped manila folders, unfold sepia-inked broadsheets directly on the side-table newsprint stack, unfasten the antique brass diary clasp inside the dark wainscot cubby, drag overlapping desktop windows inside the curved CRT glass, or flip wooden blocks and levers directly on the four painted AI Factory machines.
2. **Tidy Surface Placement & Connected Architecture**: Nothing is strewn on the floor; rugs lie flat, canvases stand upright in a wooden storage rack, hardware sits neatly on an ESD mat and pegboard, and all four wings connect via full-height painted interior doors (`Study <-> Workshop <-> AI Factory <-> Studio <-> Study`).
3. **No Owner Avatar, No Bottom Bar, No Modal Popups**: The "bun" mascot, bottom dock, and `<dialog>` / card popups are completely absent.
4. **Cause-Driven Physics, Idle-Zero Loops & Synthesized Foley**: Render loops (`requestAnimationFrame`) run strictly on demand—idling at **0 ticks/sec** once camera motion, oscilloscope power, reel transport, or globe bearing inertia settles. Pre-rendered cellulose paper-turn buffers (`0.36s–0.42s` lift, arch rustle, and page landing thump) and mechanical foley are **muted by default** behind an accessible top-right `Sound: Muted / Sound: On` brass toggle, and every motion honors `prefers-reduced-motion: reduce`.

---

## 2. Connected 2x2 Floor Plan, Doorways & Symmetric Optical Zoom

```text
          +----------------------------------------+----------------------------------------+
          |  WING 1 · THE STUDY                    |  WING 2 · GEEK WORKSHOP                |
          |  - Walnut Bookshelf (station-bookshelf)|  - Hardware Workbench (closeup-bench)  |
          |  - Oak Offprint Cabinet (station-cab.) |  - Vintage CRT Computer (closeup-crt)  |
          |  - Broadsheet Stack (station-newspaper)|  - [Door] -> Study / AI Factory        |
          |  - Writing Desk (closeup-study-desk)   |  - [Exterior] Alpine Timber Door       |
          |  - Wainscot Panel -> Secret Diary      |        -> Mt. Siguniang & Sports Rack  |
          +-------------------+--------------------+-------------------+--------------------+
                              |  Full-Height Painted Interior Doors    |
          +-------------------+--------------------+-------------------+--------------------+
          |  WING 3 · STUDIO & PODCAST CORNER      |  WING 4 · AI TEAM FACTORY              |
          |  - Easel & Gouache Palette             |  - Dedicated 4-Bay Control Floor       |
          |  - Emergence FM Open-Reel Console      |    01 Schedule · 02 Research           |
          |  - [Door] -> Study / AI Factory        |    03 Code     · 04 Writing            |
          |  - [Exterior] Astrolabe Starlight Door |  - [Door] -> Studio / Geek Workshop    |
          |        -> Milky Way Fall & 23.4° Globe |                                        |
          +----------------------------------------+----------------------------------------+
```

- **Moving Between Wings**: Click any painted interior doorway for a warm threshold illumination and cross-dissolve into the adjoining wing, or switch directly via the compact single-row top rail (`Floor Plan / Study / Workshop / Studio / AI Factory`). Only `study-v7.webp` loads at startup; other rooms and close-up paintings lazy-load on approach.
- **Symmetric Continuous Optical Zoom** (mouse wheel, trackpad pinch, two-finger mobile touch pinch, `+` / `-` / `0` / `Esc`):
  - **Scale 0 (`0.5x` · Whole-House Cutaway)**: Composes the four feathered isometric cutaways together as one seamless multi-wing house without rectangular card borders.
  - **Scale 1 (`1.0x`–`1.68x` · Clamped Room Inspection)**: Focal-point zoom toward pointer or pinch center, strictly clamped within the cutaway bounds so edges never drift off-canvas.
  - **Scale 2 (`2.5x` · Direct Object Manipulation)**: Clicking an object—or wheel-zooming / two-finger pinching past `1.72x`—preloads and opens that object's close-up scene. Wheel-scrolling out, two-finger pinching closed, pressing `Esc`, or clicking the brass return latch smoothly zooms back out to `1.0x`.
- **Accessibility**: Synchronized `>= 44x44px` semantic focus targets align over every piece of furniture and doorway (with a brief 1.15s sunlight glint across non-secret objects on first visit), centralized `AbortController` teardown guarantees zero cross-station listener leaks, and `#house-text-fallback` provides a complete bilingual keyboard and screen-reader directory below the stage.

---

## 3. Where Do the Academic Papers Go? The Oak & Brass Offprint Cabinet

Standing beside the Study bookcase is a **Two-Drawer Oak Archival Offprint Filing Cabinet** (`station-papers-cabinet.webp`). Clicking the upper or lower antique-brass drawer pull switches between **Published Journal Offprints (5)** and **Working Manuscripts (5)** with a wood-rail slide sound; clicking any of the five stepped manila folder tabs sticking out of the open oak drawer lifts a saddle-stitched ivory offprint booklet into the right-hand reading space with turnable abstract leaves, DOI links, and public GitHub replication links.

---

## 4. Object-by-Object Specification, Dedicated Artwork & Verbatim Content Provenance

| Wing | Object & Dedicated Close-Up Art | Direct Physical Mechanics | Foley Sound | Verified Repository Source (Zero Invented Facts) |
|---|---|---|---|---|
| **Study** | **1. Walnut Bookshelf** (`station-bookshelf.webp`) | Pull any of 6 clothbound spines directly off the two walnut shelves onto the lower walnut ledge; drag or click page corners (`ArrowLeft`/`ArrowRight`) to curl a **two-sided 3D paper leaf (`rotateY 0 -> -180deg`)** advancing both left and right pages. | Wood cover thud + 3-stage cellulose paper curl & landing thump. | `content/notes/mass-multi-agent-self-supervision` (*MASS* `Qwen3.6-27B` notes) + 4 cited works (Yiyun Li, Freedman, Little & Rubin, Narayanan & Kapoor) + 1 honest blank *Ex Libris* volume. |
| **Study** | **2. Oak Offprint Cabinet** (`station-papers-cabinet.webp`) | Click upper/lower brass drawer pulls directly on the cabinet front; lift stepped manila folders out of the open drawer; flip stitched offprint leaves. | Wood drawer slide + paper turn. | All 5 published papers & 5 working manuscripts in `src/_data/papers.json` (*CJS* 2025 NLP review, *QJIP* CFPS trust imputation, 3 policy diffusion papers, `Opinion Structures` GitHub repo; unpublished abstracts withheld). |
| **Study** | **3. Folded Newspaper Stack** (`station-newspaper.webp`) | Sepia newsprint ink typeset in 2 columns directly onto the painted folded newspaper stack beside the teacup; toggle `Unfold flat` across the oak table and turn across 4 editions. | Dry broadsheet newsprint unfold & turn. | All 7 published non-personal essays in `content/blog/` (*Software Labor Evidence*, *Action Resilience*, *Protect Brain*, *Long-Run Growth*, *AUI*, *Practice Knowledge*, *Deployment Models*). |
| **Study** | **4. Writing Desk & Lamp** (`closeup-study-desk.webp`) | Pull the brass lamp chain to switch warm tungsten vs. daylight; slide loose cotton manuscript sheets clipped inside the green leather blotter. | Brass pull-chain click + cotton sheet slide. | Published `2025-11-06` work-habits reflection (`content/blog/claude-work-habits`) + honest unlined sheet reserved for works in polishing / future novel (all `draft: true` files excluded). |
| **Study** | **5. Window-Bench Wainscot Panel** (`station-diary.webp`) | Painted recessed seam under the right window bench (last in Study Tab order, omitted from first-visit glint). Slides open to reveal a dark walnut cubby; click the painted antique brass clasp to open a 2-sided 3D-curling ruled diary. | Recessed wood latch + brass clasp snap + paper curl. | Personal Writing essays (*To Garden This World from a Wasteland*, *This Is How I Learn About Time*), `2015–2027` biography milestones (`biography.js`), and blank ruled diary leaves awaiting owner entries. |
| **Workshop** | **6. Hardware Workbench** (`closeup-workbench.webp`) | Toggle demand-driven phosphor oscilloscope (`0` rAF when `BUS POWER: OFF`), plug 3 PCB prototype modules on the blue ESD mat, test wake-word echo gate, and slide the vernier caliper. | Heavy toggle snap + detent ticks. | `Zrobot` Android tablet + USB doc-cam + RTC audio (`frame-3.png`), `SuperNono` single-mic dual-path echo gate (`supernono.JPG`), Tsinghua MechE B.E. & 2025–26 manufacturing AI work + parts tray gap. |
| **Workshop** | **7. Vintage CRT Computer** (`closeup-computer.webp`) | Press bezel power switch for CRT scanline boot; launch & **drag overlapping `WorkbenchOS` windows** (`Projects.dir`, `Terminal.zsh`, playable 10-token `EdaDreams.exe`, `Lingloom.app`), insert desk floppy disk, or run `ls`, `cd`, `pwd`, `cat`, `open`, `whoami`, `history`. | CRT cathode hum + per-key mechanical switch clack. | `Mind Imprint` (live hunch-first card), `Knoweia`, `Desktop EPUB Reader`, playable `EdaDreams`, `Lingloom` + `vocab-builder` phonics, `CareerPal` & `Cyber Silicon Valley`. |
| **Workshop -> Portal A** | **8. Snowy Mountain Door** (`mountains-v7.webp`) | Open iron-hinged cabin doorway framing the four ascending snowy peaks of **Mt. Siguniang (Yaomei Peak)** above a 4-bay wooden balustrade gear rack. | Timber door creak + paper tag flip + brass bicycle bell ring. | Strictly `src/_data/sports.json` & `profile-interests.js`: 9 race tags (date, title, distance; 3D-flipping to official links or honest split/bib gaps), sole triathlon (`2025-07 Caofeidian`), cycling brass bell, and CrossFit chalk slate (`2^(C+U+I)`). |
| **Studio** | **9. Easel, Rack & Gouache Palette** (`closeup-easel.webp`) | Swap 3 honest gesso-primed studio frames from the bottom-left wooden rack onto the oak H-frame easel, and dab 5 gouache pigments from the porcelain palette onto a clipped color swatch. | Wood stretcher thud + brush dab. | Honest primed linen studio slots awaiting owner's real painting scans (never attributing blog accompaniment illustrations as personal paintings). |
| **Studio** | **10. Emergence FM Reel Deck** (`closeup-podcast.webp`) | Brushed-steel 1/4-inch open-reel console on the walnut desk (`0` rAF when stopped); latch `PASS 1 ROUGH` or `PASS 2 FINE` piano keys to spin reels & bounce VU needles. | Mechanical piano-key clunk. | Truthful two-pass word-boundary timeline isolation schematic (`region`, `filler-run`, `habit`, `editorial`, `stutter`) from `content/projects/podcast-cutter-skills` (explicitly labeled non-episode schematic) + Xiaoyuzhou channel link. |
| **Studio -> Portal B** | **11. Milky Way Travel Globe** (`galaxy-bg.webp` + `galaxy-globe-tex.webp`) | 1.32s parallax Milky Way freefall landing on a ray-cast 3D painted globe locked to a **fixed `23.4°` antique-brass meridian axle** (longitude-only spin, `dt` exponential damping, `2.1x` East Asia cluster zoom, idle-zero rAF). | Cosmic whoosh + 15-deg brass axle detent ticks. | Strictly `biography.js` + `sports.json` (12 verified pins: Beijing, Princeton, Oxford, Zunyi, Mt. Siguniang, Shennongjia, Songhua Lake, Caofeidian, Dalian, Mount Yun, Wenling, Mt. Chimu in Jingning/Lishui). |
| **AI Factory** | **12. AI Team Control Floor** (`station-factory.webp`) | Dedicated 4-bay oak-and-brass factory scene under pneumatic tubes: flip 16 wooden half-hour blocks on Bay 1's wall frame, pull brass dispatch lever, toggle GSS balance on Bay 2, flip 3 verification gates on Bay 3's green CRT, and roll Bay 4's galley press. | Pneumatic tube chime + wooden block flip + switch snap + press roll. | **Bay 01 Schedule**: `2025-11-06` `16` concrete blocks vs. discussed `12 task + 4 open` option (`claude-work-habits`, `action-resilience`, `EvoHive`, `OrgClaw`). **Bay 02 Research**: `SuperPaper`, `LitFlow`, `LLM-as-Reviewer`, `Personal Benchmark`. **Bay 03 Code**: `agenTerm`, `Claude Coach`, `TDDesign`, `Rust Agent SDK`, `Agora`. **Bay 04 Writing**: `review-hub`, `WriteRight`, `DailyNuts`. |

---

## 5. Honest Gaps & Owner Supply / Approval Checklist

1. **Painting Studio Original Artworks**: 5–12 scans/photos of real paintings or sketches with title, year, medium, and dimensions.
2. **Wainscot Cubby Personal Diary**: Dated personal diary entries or self-reflections approved for discovery beyond the two published personal essays and CV milestones.
3. **Writing Desk Manuscripts / Future Novel**: Working title(s) and short public-safe excerpt for works in polishing (all `draft: true` entries remain strictly excluded).
4. **Bookshelf Personal Reading List**: 10–20 favorite non-academic books (title, author, and one-sentence margin note).
5. **Endurance Race Splits & Event Confirmation**: Actual bib numbers, finish times, and elevation gains for the 9 `sports.json` races; confirm exact Mt. Chimu start/finish in Jingning, Lishui; confirm whether older draft list events (`Ninghai`, `Xiamen`, `Shenzhen`, `Changping`) stay excluded or belong in `sports.json`.
6. **Travel Globe Leisure Footprints**: Additional cities/countries visited outside academic, volunteer, and race stops.
7. **Podcast Episodes & Hardware Boards**: 3–6 representative *Emergence FM* episode links/clips and photos of Tsinghua MechE or DIY hardware prototypes.
