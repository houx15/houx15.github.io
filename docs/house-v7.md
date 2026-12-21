# Homepage v7 Design Note: An Architecturally Grounded Place to Explore

## 1. Root-Cause Metaphor & Rules of Physical Plausibility

Homepage v6 had the right hand-illustrated Warm Ink & Gouache Storybook art direction (`#2B1D14` sepia fountain-pen ink, honey oak, walnut, brass, and cotton-paper washes on `#EFE4CE` parchment), but broke immersion in four ways: oversized sprites floated off furniture or littered the floor; idle bobbing and twinkling stars moved without physical cause; a bottom dock/mascot bar competed with the room; and clicking an object opened a dark-dimmed CSS card overlay instead of operating the object in place.

**Homepage v7 (`/lab/house/`)** redesigns the spatial metaphor from first principles while keeping `/` untouched until owner approval:

1. **Fewer, Deeper Architectural Stations**: Instead of 31 small props scattered across floors and tabletops, the house has **4 connected rooms** and **2 exterior portal doors** containing **12 surface-grounded stations**. Nothing sits on the floor except woven rugs; every object rests with true perspective and contact shadow on a shelf, cabinet rail, desk blotter, workbench, easel, or wall hinge.
2. **Zero Overlay Cards, Modals, or Bottom Bars**: There are no `<dialog>` modals, dimmed backdrop cards, or bottom dock bars. Selecting an object dollies the camera straight into that surface (`2.6x`), seamlessly dissolving into a full-bleed hand-illustrated operating view (you sit directly before the CRT bezel, lean over the open book spread, pull open the oak offprint drawer, or spin the brass-cradled globe).
3. **No Owner Avatar**: The "bun" (Tuanzi) mascot and its whisper bar are completely removed. The space speaks through real tools, manuscripts, offprints, and field artifacts.
4. **Cause-Driven Physics & In-World Foley**: Motion happens only when physically motivated—doors pivot on hinges along the 30-degree isometric wall plane, oak drawers glide out on rails, book and newsprint pages curl across their spine, CRT phosphors bloom on power-up, tape reels rotate when transport keys latch, and the travel globe spins on its tilted brass meridian axle with angular inertia and friction decay. Synthesized/sampled foley is **muted by default**, controlled by an obvious brass speaker toggle in the top frame, and every transition honors `prefers-reduced-motion: reduce`.

---

## 2. Floor Plan, Room Movement & Multi-Scale Optical Zoom

The house is organized as a **2x2 isometric cutaway cross-section** with two threshold portals leading outdoors:

```text
                  +-----------------------------------+-----------------------------------+
                  |  ROOM 1 · THE STUDY               |  ROOM 2 · GEEK WORKSHOP           |
                  |  - Walnut Bookshelf (Notes/Books) |  - Hardware Workbench (Parts/HW)  |
                  |  - Oak Offprint Cabinet (Papers)  |  - Vintage CRT Computer (HouOS)   |
                  |  - Writing Desk (Drafts/Novel)    |  - [Exterior] Alpine Mountain Door|
                  |  - Side-Table Stack of Newspapers |        -> Mt. Siguniang + Sports  |
                  |  - Hidden Wainscot Cubby (Diary)  |                                   |
                  +-----------------+-----------------+-----------------+-----------------+
                                    |  Hinged Interior Doors            |
                  +-----------------+-----------------+-----------------+-----------------+
                  |  ROOM 3 · STUDIO & PODCAST CORNER |  ROOM 4 · AI TEAM FACTORY         |
                  |  - North-Light Easel & Canvas Rack|  - 01 Schedule & Dispatch Board   |
                  |  - Emergence FM Recording Booth   |  - 02 Code Foundry Patchbay       |
                  |  - [Exterior] Astrolabe Star Door |  - 03 Research Assay Press        |
                  |        -> Milky Way Fall + Globe  |  - 04 Writing & Editorial Galley  |
                  +-----------------------------------+-----------------------------------+
```

- **Moving Between Rooms**: Click any hinged interior doorway to unlatch and swing the oak door leaf open (`door-latch` + `hinge-creak`) as the camera glides smoothly across the threshold into the adjoining wing, or use the engraved top-left architectural room tabs (`Floor Plan / Study / Workshop / Studio / AI Factory`). Each room lazy-loads its WebP artwork and station logic on demand so initial mobile load stays light.
- **Three-Scale Continuous Optical Zoom** (wheel, trackpad/touch pinch, `+` / `-` / `0` / `Esc`, or top-left brass lens scale):
  - **Scale 0 (`0.52x` · Whole-House Floor Plan)**: Pulling back from any room reveals all four wings arranged together as one architectural cutaway model; clicking or zooming into any wing descends smoothly into it.
  - **Scale 1 (`1.0x`–`1.65x` · Room Exploration)**: Focal-point zoom toward the cursor lets visitors inspect shelf spines, pegboard tools, canvases, and the faint carpenter seam of the hidden diary without leaving the room.
  - **Scale 2 (`2.6x` · Surface Immersion)**: Clicking a station (or zooming past `1.75x` onto it) frames the physical medium edge-to-edge for direct manipulation. Scrolling out, pinching in, pressing `Esc`, or clicking the brass `Step back` lens control closes the object physically and returns smoothly to `1.0x`.
- **Keyboard & Screen-Reader Path**: Focusable semantic triggers align directly over each station's exact 2D frame inside the active room (drawing an ink-and-brass architectural focus ring on `:focus-visible`, eliminating any bottom button bar), paired with a complete bilingual SSR index (`#house-text-fallback`) below the stage.

---

## 3. Proposal for Academic Papers: The Oak & Brass Offprint Cabinet

In response to *"where do the papers go?"*: scholars store published journal offprints (抽印本) and working manuscripts in a **Brass-Labeled Oak Offprint & Archival Filing Cabinet** standing beside the Study bookcase—never loose on floors or piled over the writing blotter. Pulling either brass handle slides out a heavy dovetailed drawer (`PUBLISHED OFFPRINTS · 2022–2025` or `WORKING MANUSCRIPTS`), revealing upright tabbed manila archival folders. Lifting any folder onto the cabinet's pull-out oak reading leaf opens a saddle-stitched ivory offprint booklet you flip through page by page.

---

## 4. Object-by-Object Physical Specification & Real Content Provenance

| Wing | Object / Station | Physical Action & Mechanics | Sound Foley | Real Content Source (`v6` Mined + Repo) |
|---|---|---|---|---|
| **Study** | **1. Walnut Bookshelf** | Zoom to shelf bays; spines slide forward 12mm on hover; pull a volume out onto the book-rest and curl clothbound pages across the gutter (`drag`, `click`, `<-`/`->`). | Wood shelf slide, crisp cotton page turn, cover close thud. | `content/notes/mass-multi-agent-self-supervision` (*MASS* `Qwen3.6-27B` notes) + 4 cited monographs (Yiyun Li, Freedman, Little & Rubin, Narayanan & Kapoor) + blank *Ex Libris* spines for owner book list. |
| **Study** | **2. Oak Offprint Cabinet** *(Papers)* | Pull top/bottom brass drawer handles along 30-deg rail; riffle upright tabbed manila folders; open stitched journal offprints and turn pages. | Brass ball-bearing drawer roll, folder riffle, paper turn. | Drawer 1: all 5 published papers in `src/_data/papers.json` (*CJS* 2025 NLP review, *QJIP* CFPS trust imputation, 3 Tsinghua policy diffusion papers). Drawer 2: 5 working papers (`Opinion Structures` public README metrics; unpublished abstracts withheld). |
| **Study** | **3. Side-Table Newspaper Stack** | Neat folded stack on armchair table; lift top issue to unfold along horizontal crease into a 3-column broadsheet; turn multi-page spreads and switch issues. | Dry newsprint unfold & fold-crease rustle. | All 7 published non-personal essays in `content/blog/` (*Software Labor Evidence*, *Action Resilience*, *Protect Brain*, *Long-Run Growth*, *AUI*, *Practice Knowledge*, *Deployment Models*). |
| **Study** | **4. Writing Desk & Lamp** | Pull brass bead-chain on desk lamp to switch warm light pool; untie linen manuscript portfolio on leather blotter to leaf through clipped draft sheets. | Brass lamp chain click, ribbon untie, loose-sheet slide. | Real reflection on unscheduled creative work from `content/blog/claude-work-habits` + clean titled manuscript dividers reserved for works in polishing / future novel chapters (zero private `draft: true` leakage). |
| **Study** | **5. Hidden Wainscot Diary** | Hard to find: subtle flush brass ring & miter seam under window bench (no star icon); sliding catch reveals a clasped linen diary with turnable personal pages. | Secret wood catch click, brass clasp snap, soft page turn. | Published personal essays (`/writing/personal/`: *To Garden This World from a Wasteland*, *This Is How I Learn About Time*), `2015–2027` life milestones (`biography.js`), plus dated blank ruled pages for owner diary entries. |
| **Workshop** | **6. Hardware Workbench** | Butcher-block bench & tidy wall pegboard; flip bench power toggle, inspect hardware rigs on ESD mat, test live signal routing & slide brass Vernier caliper. | Heavy toggle snap, bench relay click, caliper slide. | `Zrobot` Android tablet + USB doc-cam + RTC audio (`content/projects/zrobot`, real `frame-3.png`), `SuperNono` dual-path wake-word mic (`supernono.JPG`), Tsinghua MechE B.E. & 2025–26 manufacturing AI implementation + owner hardware slots. |
| **Workshop** | **7. Vintage CRT Computer** | Step right into curved phosphor CRT bezel (`Workbench OS 7.0`): power button degauss, clickable desktop apps, draggable windows, live `zsh` terminal, playable games/tools. | CRT degauss hum, per-key mechanical switch clack, mouse click. | Software projects (`Mind Imprint`, `Knoweia`, `EPUB Reader`, playable 10-token `EdaDreams.exe`, `Lingloom`, `vocab-builder`, `Cyber Silicon Valley`, `CareerPal`, `Rust Agent SDK`) with real screenshots & repo/live links. |
| **Workshop -> Portal A** | **8. Alpine Snowy Mountain Door** | Iron latch unbolts; heavy timber door pivots open onto painted **Mt. Siguniang** snow peaks. Below the vista sits a diegetic **Trailhead Wooden Gear Rack** for sports. | Timber door creak, soft alpine breeze, Tyvek flip, brass bike bell. | Trail Running pegboard: 9 real 2025–26 Tyvek race bibs (`sports.json` + `profile-interests.js`) that flip 180-deg in 3D. Below: Triathlon peg (51.5 km standard), Cycling brass bell & log, CrossFit chalk slate (`2^(C+U+I)` workout). |
| **Studio** | **9. Painting Studio Easel & Rack** | Slotted wooden rack holds canvases upright off the floor; slide a canvas out and rest it on the north-light oak H-frame easel; toggle raking gallery light. | Wood stretcher slide & easel rest thud. | Tracked artwork (`gray-sea.webp`) + numbered gesso-primed linen placeholder canvases (`#01–#06`) in the rack awaiting owner's real artwork scans. |
| **Studio** | **10. Podcast Recording Corner** | Cedar-slat acoustic booth with boom mic & `涌现FM` tape rack; load tape cartridge into deck, latch mechanical `PLAY / ROUGH CUT / FINE CUT / EJECT` keys; reels spin & VU needles bounce. | Mechanical cassette/reel transport clunk, analog motor whirr. | `content/projects/podcast-cutter-skills` (`[region]`, `[filler-run]`, `[editorial]` timestamp cuts) + direct link to **涌现FM (Emergence FM)** on Xiaoyuzhou + slots for owner-selected episode audio snippets. |
| **Studio -> Portal B** | **11. Milky Way Door & Travel Globe** | Rotate astrolabe handle; door opens onto deep cosmos; smooth gravity-fall drift through parallax Milky Way clouds landing softly on a 3D-projected painted **Travel Globe** in a brass meridian cradle (calm dissolve under reduced motion). | Astrolabe chime, low cosmic whoosh, brass axle detent ticks on spin. | Drag or arrow-key spin 360-deg with rotational inertia. 12 real pins (`Beijing`, `Oxford 2016`, `Zunyi Guizhou 2016–17`, `Princeton 2026–27`, `Mt. Siguniang`, `Shennongjia`, `Dalian`, `Songhua Lake`, `Ninghai`, `Shenzhen`, `Xiamen`, `Chimu`) open stamped field postcards. |
| **AI Factory** | **12. AI Team Dispatch Factory** | Clockwork-and-oak 4-station floor linked by an overhead brass ticket rail. Pull Master Dispatch Lever to route a work ticket across all 4 stations, or zoom into any station to operate its controls. | Pneumatic ticket whoosh & bell, split-flap clatter, patch click, proof roller thump. | **01 Schedule**: 16-block flip-board (`claude-work-habits`, `action-resilience`, `EvoHive`, `OrgClaw`). **02 Code**: worktree patchbay (`agenTerm`, `Claude Coach`, `TDDesign`, `Rust Agent SDK`, `Agora`). **03 Research**: card sorter (`SuperPaper`, `LitFlow`, `LLM-as-Reviewer`, `Personal Benchmark`). **04 Writing**: proof roller (`WriteRight`, `review-hub`, `DailyNuts`). |

---

## 5. Placeholders & Owner Supply / Approval Checklist

No personal fact, artwork, diary entry, or unpublished result is invented. Unfilled slots render as quiet physical blanks (gessoed linen canvases, ruled *Ex Libris* plates, dated blank diary sheets, or `—` split lines) and are listed for the owner:

1. **Painting Studio Artworks**: High-resolution photos/scans of 5–12 real paintings or sketches, plus `title`, `year`, `medium` (oil, watercolor, gouache, digital, sketch), `dimensions`, and optional one-sentence note.
2. **Hidden Diary Entries**: Any personal reflections, dated short notes, or life milestones beyond the two published personal essays and `biography.js` timeline that the owner wishes to make discoverable in the diary.
3. **Writing Desk Unpublished Drafts / Novel**: Working title(s), short public-safe synopsis or opening excerpt, and approval on whether any current `draft: true` repository essays should remain excluded (currently 100% excluded).
4. **Study Bookshelf Personal Reading List**: 10–20 favorite non-academic or formative books (`title`, `author`, and a short reading note per book) to replace the blank *Ex Libris* linen volumes.
5. **Mountain Door Sports Details**: Finish times, elevation gains, and one-line trail memories for the 2025–2026 races (plus preferred cycling routes and CrossFit PRs/favorites if desired).
6. **Travel Globe Additional Pins**: Leisure travel cities/countries and dates beyond academic, volunteer, and race locations, plus optional travel postcard photos.
7. **Podcast Corner Episodes & Hardware Bench**: 3–6 favorite **涌现FM** episode titles/links (or 20-second audio clips) for the tape rack, plus any physical mechatronics/DIY boards from Tsinghua or personal tinkering to add to the Geek Workshop parts tray.
