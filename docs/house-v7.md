# Homepage v7 Design Note: An Architecturally Grounded Place to Explore

## 1. Root-Cause Metaphor & Rules of Physical Plausibility

Homepage v6 established the hand-illustrated Warm Ink & Gouache Storybook art direction (`#2B1D14` sepia fountain-pen ink, honey oak, walnut, antique brass, and cotton-paper washes on `#EFE4CE` cold-press parchment), while owner feedback identified four structural problems to solve from the root: confusing bottom chrome, elements moving in ways that break physical laws, props scattered on the floor, and object views that devolved into generic web-card overlays.

**Homepage v7 (`/lab/house/`)** redesigns the world and its object mechanics while keeping `/` untouched until owner approval:

1. **1-to-1 Illustrated Objects That Physically Change State in Place (Zero Web Cards)**: Every station has its **own dedicated close-up illustration** and its content lives directly on the object surface—never five stations sharing one desk painting, and never a cream HTML card floating over a room on desktop or phone. Selecting a piece of furniture dollies the camera smoothly into that object (`2.5x`) and cross-dissolves into its close-up painting:
   - Pull clothbound spines off the walnut shelf and drag a **touch-safe two-sided 3D curling paper leaf** across the gutter (`touch-action: none`, `setPointerCapture`, `pointercancel` recovery, and `data-past-half` backface isolation).
   - Pull the upper or lower antique-brass handles on the oak filing cabinet to **physically slide the painted upper and lower oak drawers open and shut** (`station-papers-cabinet.webp` <-> `station-papers-lower.webp`) and lift stepped manila folders into an angled saddle-stitched offprint booklet.
   - Unfold sepia-inked broadsheets directly on the side-table newsprint stack; pull the hanging brass lamp bead-chain and slide loose rag stationery sheets directly inside the green leather desk blotter; unfasten the antique brass diary clasp inside the dark wainscot cubby.
   - Dip gouache pigments from the porcelain palette and **paint wet gouache strokes directly onto the woven primed linen `<canvas>`** resting on the oak H-frame easel; latch mechanical piano keys on a dark anodized-steel 1/4-inch open-reel recorder; flip wooden schedule blocks and read punched brass-grommet work tags hung below the four painted AI Factory machines.
2. **Hinged Isometric Doors & Unified Multi-Wing House**: Clicking any interior or exterior doorway swings the cut-out wooden door leaf open on its hinges in isometric perspective—revealing the actual painted destination room, snow-capped **Mt. Siguniang**, or the deep indigo **Milky Way** through the open jamb—before stepping across the threshold. Nothing is strewn on the floor; rugs lie flat, canvases stand upright in a wooden rack, and hardware rests neatly on an ESD mat and pegboard.
3. **No Owner Avatar, No Bottom Bar, No Modal Popups, No Internal Authoring Text**: The "bun" mascot, bottom dock, `<dialog>` popups, and internal authoring/checklist strings are completely absent from the visitor view. Unsupplied personal slots appear strictly as quiet physical blanks (a blank *Ex Libris* leaf, an unprinted ruled diary page, a blank rag sheet on the blotter, or a primed linen canvas you can paint on).
4. **Cause-Driven Physics, Idle-Zero Loops & Synthesized Foley**: Render loops (`requestAnimationFrame`) run strictly on demand—idling at **0 ticks/sec** once camera motion, arrival sunlight pulse, oscilloscope power, reel transport, or globe bearing inertia settles. Pre-rendered cellulose paper-turn buffers (`0.36s–0.42s` lift, arch rustle, and page-landing thump) and mechanical foley are **muted by default** behind an accessible `Sound: Muted / Sound: On` brass toggle, and every motion honors `prefers-reduced-motion: reduce`.

---

## 2. Unified 2x2 Cutaway House, Hinged Doors & Symmetric Optical Zoom

```text
          +----------------------------------------+----------------------------------------+
          |  WING 1 · THE STUDY                    |  WING 2 · GEEK WORKSHOP                |
          |  - Walnut Bookshelf (station-bookshelf)|  - Hardware Workbench (closeup-bench)  |
          |  - Oak Offprint Cabinet (top/low art)  |  - Vintage CRT Computer (closeup-crt)  |
          |  - Broadsheet Stack (station-newspaper)|  - [Hinged Door] -> Study / AI Factory |
          |  - Writing Desk (closeup-study-desk)   |  - [Exterior Hinged Door]              |
          |  - Wainscot Panel -> Secret Diary      |        -> Mt. Siguniang & Trail Rack   |
          +-------------------+--------------------+-------------------+--------------------+
                              |  Shared Cutaway Walls & Hinged Doors   |
          +-------------------+--------------------+-------------------+--------------------+
          |  WING 3 · STUDIO & PODCAST CORNER      |  WING 4 · AI TEAM FACTORY              |
          |  - Paintable Linen Easel & Palette     |  - Dedicated 4-Bay Control Floor       |
          |  - Emergence FM Steel Open-Reel Deck   |    01 Schedule · 02 Research           |
          |  - [Hinged Door] -> Study / AI Factory |    03 Code     · 04 Writing            |
          |  - [Exterior Arched Door]              |  - [Hinged Door] -> Studio / Workshop  |
          |        -> Milky Way Fall & 23.4° Globe |                                        |
          +----------------------------------------+----------------------------------------+
```

- **Moving Between Wings (Desktop & `390x844` Phone)**: Click or tap any painted doorway to swing its wooden leaf open on hinges and step through, or switch directly via the top switcher (`Map / Study / Workshop / Studio / Factory`), where all 5 wing buttons remain 100% visible simultaneously at `>= 44px` touch height even on `390px` phones. Only `study-v7.webp` loads at startup; other rooms and close-up paintings lazy-load on approach.
- **Symmetric Continuous Optical Zoom** (mouse wheel, trackpad pinch, two-finger mobile touch pinch, `+` / `-` / `0` / `Esc`):
  - **Scale 0 (`0.5x` · Unified Cutaway House, `floorplan-v7.webp`)**: Renders one single connected 4-room cutaway house painting sharing interior walls, doorways, and brass pneumatic pipes—zero 4-card grid borders.
  - **Scale 1 (`1.0x`–`1.68x` · Clamped Room Inspection)**: Focal-point zoom toward pointer or pinch center (using edge-to-edge portrait room framing on phones so rooms fill the screen cleanly).
  - **Scale 2 (`2.5x` · Direct Object Manipulation)**: Clicking/tapping an object—or wheel-zooming / two-finger pinching past `1.72x`—opens that object's close-up scene. Wheel-scrolling out, two-finger pinching closed, pressing `Esc`, or clicking the burnished-brass corner latch smoothly zooms back out to `1.0x`.
- **Accessibility**: Synchronized `>= 44x44px` semantic focus targets align over every piece of furniture and doorway (with a soft 3.6s radial sunlight pulse across non-secret objects on arrival), centralized `AbortController` teardown guarantees zero cross-station listener leaks, and `#house-text-fallback` provides a complete bilingual keyboard and screen-reader directory below the stage.

---

## 3. Where Do the Academic Papers Go? The Moving Two-Drawer Oak Offprint Cabinet

Standing beside the Study bookcase is a **Two-Drawer Oak Archival Offprint Filing Cabinet** (`station-papers-cabinet.webp` with upper drawer open and lower drawer shut; `station-papers-lower.webp` with upper drawer shut and lower drawer pulled open on brass slides). Clicking the upper or lower engraved brass drawer plate physically slides the corresponding painted oak drawer open with a wood-rail foley sound (`Published Offprints · 5` vs. `Working Manuscripts · 5`); clicking any of the five stepped manila folder tabs sticking out of whichever drawer mouth is open lifts a compact, slightly tilted saddle-stitched ivory offprint booklet onto the oak bench below while keeping the moving cabinet clearly visible on both desktop and phone.

---

## 4. Object-by-Object Specification, Dedicated Artwork & Verbatim Content Provenance

| Wing | Object & Dedicated Close-Up Art | Direct Physical Mechanics (Desktop & Phone) | Foley Sound | Verified Repository Source (Zero Invented Facts) |
|---|---|---|---|---|
| **Study** | **1. Walnut Bookshelf** (`station-bookshelf.webp`) | Pull any of 6 clothbound spines off the walnut shelves onto the foreground ledge; drag or tap folded paper dog-ear corners (`ArrowLeft`/`ArrowRight`) to curl a **touch-safe 3D two-sided paper leaf (`rotateY 0 -> -180deg`)** across up to 3 spreads (6 pages). | Wood cover thud + 3-stage cellulose paper curl & landing thump. | `content/notes/mass-multi-agent-self-supervision` (*MASS* `Qwen3.6-27B` notes across 3 full spreads) + 4 cited works across 2 spreads each (Yiyun Li, Freedman, Little & Rubin, Narayanan & Kapoor) + 1 quiet *Ex Libris* volume. |
| **Study** | **2. Oak Offprint Cabinet** (`station-papers-cabinet.webp` + `station-papers-lower.webp`) | Click upper/lower brass drawer plates to physically slide the painted upper & lower oak drawers open/shut; pull stepped manila tabs inside the open drawer mouth; turn leaves on the angled stitched offprint booklet. | Wood drawer slide + paper turn. | All 5 published papers & 5 working manuscripts in `src/_data/papers.json` (*CJS* 2025 NLP review, *QJIP* CFPS trust imputation, 3 policy diffusion papers, `Opinion Structures` GitHub repo; unpublished abstracts withheld). |
| **Study** | **3. Folded Newspaper Stack** (`station-newspaper.webp`) | Sepia newsprint ink typeset in 2 columns directly onto the skewed folded newspaper stack beside the teacup; toggle `Unfold flat` across the oak table and turn across 4 editions. | Dry broadsheet newsprint unfold & turn. | All 7 published non-personal essays in `content/blog/` (*Software Labor Evidence*, *Action Resilience*, *Protect Brain*, *Long-Run Growth*, *AUI*, *Practice Knowledge*, *Deployment Models*). |
| **Study** | **4. Writing Desk & Lamp** (`closeup-study-desk.webp`) | Pull the hanging brass lamp bead-chain (`Warm` vs. `Daylight`); flip loose ruled rag stationery sheets resting angled inside the painted green leather blotter. | Brass pull-chain click + cotton sheet slide. | Published `2025-11-06` work-habits reflection (`content/blog/claude-work-habits`) + quiet blank rag sheet #02 reserved for works in polishing (all `draft: true` files excluded). |
| **Study** | **5. Window-Bench Wainscot Panel** (`station-diary.webp`) | Painted recessed seam under the right window bench (last in Study Tab order, omitted from arrival sunlight pulse). Reveals a dark walnut cubby; unfasten the antique brass clasp to curl a 2-sided 3D ruled personal diary. | Recessed wood latch + brass clasp snap + paper curl. | Personal Writing essays (*To Garden This World from a Wasteland*, *This Is How I Learn About Time*), `2015–2027` biography milestones (`biography.js`), and quiet blank ruled leaves. |
| **Workshop** | **6. Hardware Workbench** (`closeup-workbench.webp`) | Toggle demand-driven anodized phosphor oscilloscope (`0` rAF when `BUS: OFF`), plug `Zrobot` or `SuperNono` PCB modules, and inspect the cyanotype engineering blueprint & Polaroid print masking-taped directly to the blue ESD mat. | Heavy toggle snap + detent ticks. | `Zrobot` Android tablet + USB doc-cam + RTC audio (`frame-3.png`) and `SuperNono` single-mic dual-path echo gate (`supernono.JPG`). |
| **Workshop** | **7. Vintage CRT Computer** (`closeup-computer.webp`) | Press bezel power switch for phosphor cathode bloom + `WORKBENCH ROM BIOS` boot sequence; drag overlapping `WorkbenchOS` windows (`Projects.dir`, `Terminal.zsh`, playable 10-token `EdaDreams.exe`, `Lingloom.app`), insert desk floppy, or run `ls`, `cd`, `pwd`, `cat`, `open`, `whoami`, `history`. | CRT cathode hum + per-key mechanical switch clack. | `Mind Imprint` (live hunch-first card), `Knoweia`, `Desktop EPUB Reader`, playable `EdaDreams`, `Lingloom` + `vocab-builder` phonics, `CareerPal` & `Cyber Silicon Valley`. |
| **Workshop -> Portal A** | **8. Snowy Mountain Door** (`mountains-v7.webp`) | Hinged porthole cabin door swings inward revealing **Mt. Siguniang (Yaomei Peak)** above a 4-bay wooden trailhead rack: weathered pine corkboard with thumbtacked race tags, carved dark-cedar triathlon plank, brass bike bell, and wood-framed dark-slate chalkboard. | Timber door creak + paper tag flip + brass bicycle bell ring. | Strictly `src/_data/sports.json` & `profile-interests.js`: 9 race tags (date, title, distance; 3D-flipping to official links or quiet blank ruled reverse), sole triathlon (`2025-07 Caofeidian`), cycling bell, and CrossFit chalk slate (`2^(C+U+I)`). |
| **Studio** | **9. Easel, Rack & Gouache Palette** (`closeup-easel.webp`) | Dip 5 gouache pigment wells on the porcelain palette (or rinse in the water jar) and **paint wet gouache brush strokes directly onto the woven primed linen `<canvas>`** on the oak H-frame easel; swap 3 stretched frames (`#01`–`#03`) from the upright wooden rack. | Wood stretcher thud + brush dab. | Interactive primed studio canvases on the easel (zero misattributed blog accompaniment illustrations and zero text cards). |
| **Studio** | **10. Emergence FM Reel Deck** (`closeup-podcast.webp`) | Dark anodized-steel & walnut-cheek 1/4-inch open-reel recorder (`0` rAF when stopped); latch `PASS 1 ROUGH` or `PASS 2 FINE` transport keys to spin reels, bounce VU needles, and inspect the illuminated magnetic splice track. | Mechanical piano-key clunk. | Two-pass word-boundary cut markers (`region`, `filler-run`, `habit`, `editorial`, `stutter`) from `content/projects/podcast-cutter-skills` + *Emergence FM* (`涌现FM`) Xiaoyuzhou channel link. |
| **Studio -> Portal B** | **11. Milky Way Travel Globe** (`galaxy-bg.webp` + `galaxy-globe-tex.webp`) | Arched astrolabe door swings open into a 1.32s Milky Way freefall, landing on a ray-cast 3D painted globe locked to a **fixed `23.4°` antique-brass meridian axle** with a riveted midnight-and-brass astronomical horizon cartouche. | Cosmic whoosh + 15-deg brass axle detent ticks. | Strictly `biography.js` + `sports.json` (12 verified pins: Beijing, Princeton, Oxford, Zunyi, Mt. Siguniang, Shennongjia, Songhua Lake, Caofeidian, Dalian, Mount Yun, Wenling, Mt. Chimu in Jingning/Lishui). |
| **AI Factory** | **12. AI Team Control Floor** (`station-factory.webp`) | Four painted oak-and-brass machines under pneumatic tubes (panning horizontally to the active machine on phone): flip 16 wooden half-hour blocks on Bay 1, pull dispatch lever, light 3 verification gates on Bay 3's green CRT, and read the punched brass-grommet manila work tag. | Pneumatic tube chime + wooden block flip + switch snap. | **Bay 01 Schedule**: `2025-11-06` `16` concrete blocks vs. `12 task + 4 open` (`claude-work-habits`, `action-resilience`, `EvoHive`, `OrgClaw`). **Bay 02 Research**: `SuperPaper`, `LitFlow`, `LLM-as-Reviewer`, `Personal Benchmark`. **Bay 03 Code**: `agenTerm`, `Claude Coach`, `TDDesign`, `Rust Agent SDK`, `Agora`. **Bay 04 Writing**: `review-hub`, `WriteRight`, `DailyNuts`. |

---

## 5. Owner Supply & Approval Checklist (Kept Out of Visitor UI)

All missing personal items appear inside `/lab/house/` strictly as quiet physical blanks (unprinted paper leaves, blank race-tag backs, or paintable primed linen canvases) with zero authoring text shown to visitors. Items for the owner to supply or approve when ready:

1. **Painting Studio Original Artworks**: 5–12 scans/photos of real paintings or sketches with title, year, medium, and dimensions to mount onto the three wooden rack stretchers alongside the paintable studio canvas.
2. **Wainscot Cubby Personal Diary**: Dated personal diary entries or self-reflections approved for discovery beyond the two published personal essays and CV milestones.
3. **Writing Desk Manuscripts / Future Novel**: Working title(s) and short public-safe excerpt for works in polishing on Sheet #02 (all `draft: true` entries remain strictly excluded).
4. **Bookshelf Personal Reading List**: 10–20 favorite non-academic books (title, author, and one-sentence margin note) for Volume #06 (*Ex Libris*).
5. **Endurance Race Splits & Event Confirmation**: Actual bib numbers, finish times, and elevation gains for the 9 `sports.json` races; confirm exact Mt. Chimu start/finish in Jingning, Lishui; confirm whether older draft list events (`Ninghai`, `Xiamen`, `Shenzhen`, `Changping`) stay excluded or belong in `sports.json`.
6. **Travel Globe Leisure Footprints**: Additional cities/countries visited outside academic, volunteer, and race stops.
7. **Podcast Episodes & Hardware Boards**: 3–6 representative *Emergence FM* episode links/clips and photos of Tsinghua MechE or DIY hardware prototypes.
