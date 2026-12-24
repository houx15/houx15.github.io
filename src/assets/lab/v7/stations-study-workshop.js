// In-World Direct-Object Close-Up Stations for Room 1 (The Study) & Room 2 (Workshop)
// - Every station renders sharp, readable iron-gall sepia ink directly onto its dedicated hand-painted gouache object.
// - Live DOM-measured pagination (zero fixed character guesses, zero internal scrollbars, zero cut-off text,
//   links and ink turn arrows always in their own reserved footer room across all window heights and orientations).
// - Full URL route state (#desk, #desk/<slug>, #papers/<drawer>/<id>/p/<n>, #album/<n>, #notes/<slug>/p/<n>,
//   #projects/<group>/<slug>) with focus preservation and one-step Back/Escape inside article sheets.

import { escapeHtml } from '../lab-common.js';
import { mountCanvasBookSpread } from './book-curl-canvas.js';
import { paginateProseByDomMeasurement, renderNoOrphanTitleHtml } from './text-layout.js';

function getStationLayoutMode(portraitMaxRatio = 0.72) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const ratio = w / Math.max(1, h);
  if (h >= 521 && ratio <= portraitMaxRatio) return 'portrait';
  if (h >= 521 && ratio <= 1.15) return 'square';
  return 'desktop';
}

function focusFirstMatch(rootEl, selectors) {
  const list = Array.isArray(selectors) ? selectors : [selectors];
  for (const sel of list) {
    if (!sel) continue;
    const found = rootEl.querySelector(sel);
    if (found) {
      found.focus({ preventScroll: true });
      return;
    }
  }
}

export function mountStudyOrWorkshopStation(mountEl, opts) {
  const { station, signal } = opts;
  let ctrl = null;
  if (station.id === 'study-bookshelf') {
    ctrl = mountBookshelf(mountEl, opts);
  } else if (station.id === 'study-papers-cabinet') {
    ctrl = mountPapersCabinet(mountEl, opts);
  } else if (station.id === 'study-desk-articles') {
    ctrl = mountArticlesStack(mountEl, opts);
  } else if (station.id === 'study-album') {
    ctrl = mountPersonalAlbum(mountEl, opts);
  } else if (station.id === 'workshop-computer') {
    ctrl = mountProjectsComputer(mountEl, opts);
  }

  return {
    refreshLang() {
      if (!signal?.aborted) {
        mountEl.dispatchEvent(new CustomEvent('v7:lang'));
      }
    },
    applyRoute(rt) {
      ctrl?.applyRoute?.(rt);
    },
    handleBack() {
      return ctrl?.handleBack ? ctrl.handleBack() : false;
    },
    destroy() {
      ctrl?.destroy?.();
    },
  };
}

function renderPaperCornerBack(label) {
  return `
    <button type="button" class="v7-paper-corner-back" id="v7-station-back" aria-keyshortcuts="Escape">
      <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 6L7 11l6 5"/><path d="M8 11h8"/></svg>
      <span class="v7-sr-only">${escapeHtml(label)}</span>
    </button>
  `;
}

function renderInkTurnArrow(dir, id, srLabel) {
  const d = dir < 0
    ? 'M16.5 7H3.5M8 2.6L3.3 7 8 11.4'
    : 'M3.5 7h13M12 2.6L16.7 7 12 11.4';
  return `
    <button type="button" class="v7-folio-turn-link v7-ink-arrow-btn" id="${escapeHtml(id)}" aria-label="${escapeHtml(srLabel)}">
      <svg class="v7-ink-turn-svg" viewBox="0 0 20 14" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>
      <span class="v7-sr-only">${escapeHtml(srLabel)}</span>
    </button>
  `;
}

function wireBackdropDismiss(mountEl, onDismiss, signal) {
  mountEl.querySelectorAll('.v7-object-scene, .v7-art-lock-frame, .v7-square-lock-frame, .v7-portrait-lock-frame').forEach((bgEl) => {
    bgEl.addEventListener('click', (e) => {
      if (e.target === bgEl) {
        onDismiss();
      }
    }, { signal });
  });
}

function installViewportReflow(signal, onReflow) {
  let lastW = window.innerWidth;
  let lastH = window.innerHeight;
  let raf = 0;
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // Ignore sub-3px jitter and small mobile browser address-bar height shifts (< 92px with unchanged width)
    if (Math.abs(w - lastW) < 3 && Math.abs(h - lastH) < 92) return;
    lastW = w;
    lastH = h;
    if (raf) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (!signal?.aborted) onReflow();
    });
  }, { signal });
}

// ---------------------------------------------------------------------------
// 1. STUDY · WALNUT BOOKSHELF -> READING NOTES (content/notes)
//    Strictly one openable book per note in content/notes; other painted books are scenery.
// ---------------------------------------------------------------------------
function mountBookshelf(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit, initialRoute, onRouteChange }) {
  const books = data.bookshelfBooks || [];
  let pulledBookIdx = 0;
  if (initialRoute?.slug) {
    const idx = books.findIndex((b) => b.slug === initialRoute.slug);
    if (idx >= 0) pulledBookIdx = idx;
  }
  let pageCursor = Math.max(0, (Number(initialRoute?.page) || 1) - 1);
  let bookController = null;
  let measuredSinglePagesCount = 1;

  function emitRoute(push = true) {
    const b = books[pulledBookIdx];
    onRouteChange?.({
      view: 'notes',
      slug: b?.slug || null,
      page: pageCursor + 1,
    }, { push });
  }

  function buildMeasuredSinglePages(book, langKey, bodyEl) {
    if (!book || !bodyEl) return [];
    const rawPages = book.pages || [];
    const out = [];

    for (const pg of rawPages) {
      const kickerStr = pg.kicker?.[langKey] || '';
      const headStr = pg.heading?.[langKey] || '';
      const fullBody = pg.body?.[langKey] || '';

      const setDom = (textSample, isFirstChunk) => {
        const headHtml = langKey === 'zh' ? renderNoOrphanTitleHtml(headStr, escapeHtml) : escapeHtml(headStr);
        bodyEl.innerHTML = `
          ${isFirstChunk && kickerStr ? `<span class="v7-note-single-kicker">${escapeHtml(kickerStr)}</span>` : ''}
          ${isFirstChunk && headStr ? `<h2 class="v7-note-single-heading">${headHtml}</h2>` : ''}
          ${textSample ? `<p class="v7-note-single-prose">${escapeHtml(textSample)}</p>` : ''}
        `;
      };

      const chunks = paginateProseByDomMeasurement(fullBody, (sample, chunkIdx) => {
        setDom(sample, chunkIdx === 0);
        return bodyEl.scrollHeight <= bodyEl.clientHeight + 1;
      });

      chunks.forEach((ch, idx) => {
        out.push({
          kicker: idx === 0 ? pg.kicker : null,
          heading: idx === 0 ? pg.heading : null,
          prose: ch,
        });
      });
    }
    return out.length > 0 ? out : [{ kicker: null, heading: book.title, prose: '' }];
  }

  function render(focusSelectors = null) {
    const isZh = getLang() === 'zh';
    const langKey = isZh ? 'zh' : 'en';
    if (pulledBookIdx >= books.length) pulledBookIdx = 0;
    const book = books[pulledBookIdx] || null;
    const isPortrait = getStationLayoutMode(0.78) === 'portrait';

    const totalPaintedSpines = Math.max(6, books.length);
    const shelfSlotsHtml = Array.from({ length: totalPaintedSpines }, (_, idx) => {
      const b = books[idx];
      if (!b) {
        return `<span class="v7-scenery-spine" aria-hidden="true"></span>`;
      }
      const spShort = b.spineTitle[langKey];
      const spFull = b.title[langKey];
      return `
        <button type="button"
          class="v7-painted-spine${idx === pulledBookIdx ? ' is-pulled' : ''}"
          data-pull-book="${idx}"
          aria-pressed="${idx === pulledBookIdx ? 'true' : 'false'}">
          <span class="v7-painted-spine-slip">${escapeHtml(spShort)}</span>
          ${spFull !== spShort ? `<span class="v7-sr-only"> — ${escapeHtml(spFull)}</span>` : ''}
        </button>
      `;
    }).join('');

    if (isPortrait) {
      bookController = null;
      const mobileArtUrl = station.artPortrait || station.art;
      mountEl.innerHTML = `
        <div class="v7-object-scene v7-bookshelf-scene is-mobile-single-note is-portrait-art" data-station="bookshelf">
          ${renderPaperCornerBack(station.returnLabel[langKey])}

          <div class="v7-portrait-lock-frame v7-bookshelf-portrait-frame" style="background-image:url('${escapeHtml(mobileArtUrl)}')">
            <div class="v7-painted-shelf-hotspots is-portrait-shelf" style="grid-template-columns:repeat(${totalPaintedSpines}, 1fr)" role="group"
              aria-label="${isZh ? '书架读书笔记' : 'Reading notes on the bookshelf'}">
              ${shelfSlotsHtml}
            </div>

            ${book ? `
              <article class="v7-note-single-mount" id="v7-active-book"
                aria-label="${escapeHtml(book.title[langKey])}">
                <div class="v7-note-single-leaf">
                  <div class="v7-note-single-body" id="v7-note-measure-body"></div>
                  <div class="v7-note-single-foot-stack">
                    <div class="v7-note-single-link-row">
                      <a class="v7-excerpt-full-link" href="${escapeHtml(book.url)}">
                        ${isZh ? '阅读完整笔记' : 'Read full note'}
                      </a>
                    </div>
                    <footer class="v7-album-turn-bar" id="v7-note-turn-bar">
                      ${renderInkTurnArrow(-1, 'v7-note-prev-probe', 'prev')}
                      <span class="v7-album-folio">1 / 2</span>
                      ${renderInkTurnArrow(1, 'v7-note-next-probe', 'next')}
                    </footer>
                  </div>
                </div>
              </article>
            ` : ''}
          </div>
        </div>
      `;

      if (book) {
        const bodyEl = mountEl.querySelector('#v7-note-measure-body');
        const turnBarEl = mountEl.querySelector('#v7-note-turn-bar');
        const measured = buildMeasuredSinglePages(book, langKey, bodyEl);
        measuredSinglePagesCount = measured.length;
        if (pageCursor >= measured.length) pageCursor = Math.max(0, measured.length - 1);
        if (pageCursor < 0) pageCursor = 0;
        const cur = measured[pageCursor];
        const curHead = cur.heading ? cur.heading[langKey] : '';
        const curHeadHtml = isZh ? renderNoOrphanTitleHtml(curHead, escapeHtml) : escapeHtml(curHead);

        bodyEl.innerHTML = `
          ${cur.kicker ? `<span class="v7-note-single-kicker">${escapeHtml(cur.kicker[langKey])}</span>` : ''}
          ${curHead ? `<h2 class="v7-note-single-heading">${curHeadHtml}</h2>` : ''}
          ${cur.prose ? `<p class="v7-note-single-prose">${escapeHtml(cur.prose)}</p>` : ''}
        `;

        if (measured.length <= 1) {
          turnBarEl.hidden = true;
        } else {
          turnBarEl.innerHTML = `
            ${pageCursor > 0
              ? renderInkTurnArrow(-1, 'v7-note-prev', isZh ? '上一页' : 'Previous page')
              : '<span></span>'}
            <span class="v7-album-folio">${pageCursor + 1} / ${measured.length}</span>
            ${pageCursor < measured.length - 1
              ? renderInkTurnArrow(1, 'v7-note-next', isZh ? '下一页' : 'Next page')
              : '<span></span>'}
          `;
        }
      }
    } else {
      mountEl.innerHTML = `
        <div class="v7-object-scene v7-bookshelf-scene" data-station="bookshelf">
          ${renderPaperCornerBack(station.returnLabel[langKey])}

          <div class="v7-art-lock-frame v7-bookshelf-art-frame" style="background-image:url('${escapeHtml(station.art)}')">
            <div class="v7-painted-shelf-hotspots" style="grid-template-columns:repeat(${totalPaintedSpines}, 1fr)" role="group"
              aria-label="${isZh ? '书架读书笔记' : 'Reading notes on the bookshelf'}">
              ${shelfSlotsHtml}
            </div>

            <button type="button" class="v7-painted-ribbon-hit" id="v7-ribbon-back"
              aria-label="${escapeHtml(station.returnLabel[langKey])}"></button>

            ${book ? `
              <article class="v7-painted-desk-book" id="v7-active-book"
                aria-label="${escapeHtml(book.title[langKey])}">
                <div class="v7-book-block v7-painted-book-block"></div>
              </article>
            ` : ''}
          </div>
        </div>
      `;
    }

    const exitShelf = () => {
      sfx.playBookCover(false);
      onExit();
    };
    mountEl.querySelector('#v7-station-back').addEventListener('click', exitShelf, { signal });
    mountEl.querySelector('#v7-ribbon-back')?.addEventListener('click', exitShelf, { signal });
    wireBackdropDismiss(mountEl, exitShelf, signal);

    mountEl.querySelectorAll('[data-pull-book]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.pullBook);
        pulledBookIdx = idx;
        pageCursor = 0;
        sfx.playBookCover(true);
        render([`[data-pull-book="${idx}"]`]);
        emitRoute(true);
      }, { signal });
    });

    mountEl.querySelector('#v7-note-prev')?.addEventListener('click', () => {
      if (pageCursor > 0) {
        pageCursor--;
        sfx.playPageTurn();
        render(['#v7-note-prev', '#v7-note-next']);
        emitRoute(true);
      }
    }, { signal });

    mountEl.querySelector('#v7-note-next')?.addEventListener('click', () => {
      if (pageCursor < measuredSinglePagesCount - 1) {
        pageCursor++;
        sfx.playPageTurn();
        render(['#v7-note-next', '#v7-note-prev']);
        emitRoute(true);
      }
    }, { signal });

    bookController = (!isPortrait && book)
      ? mountCanvasBookSpread(mountEl.querySelector('#v7-active-book .v7-book-block'), {
          spreads: book.spreads || [],
          getSpreadIdx: () => pageCursor,
          setSpreadIdx: (v) => { pageCursor = v; },
          onSpreadChange: () => emitRoute(true),
          isZh,
          sfx,
          signal,
          reducedMotion,
          perspectiveTaper: true,
          transparentStatic: true,
          ruled: false,
        })
      : null;

    if (focusSelectors) {
      focusFirstMatch(mountEl, focusSelectors);
    }
  }

  window.addEventListener('keydown', (e) => {
    if (bookController) {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        bookController.animateTurn(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        bookController.animateTurn(-1);
      }
      return;
    }
    if (e.key === 'ArrowRight' && pageCursor < measuredSinglePagesCount - 1) {
      e.preventDefault();
      pageCursor++;
      sfx.playPageTurn();
      render(['#v7-note-next', '#v7-note-prev']);
      emitRoute(true);
    } else if (e.key === 'ArrowLeft' && pageCursor > 0) {
      e.preventDefault();
      pageCursor--;
      sfx.playPageTurn();
      render(['#v7-note-prev', '#v7-note-next']);
      emitRoute(true);
    }
  }, { signal });

  installViewportReflow(signal, () => render());
  mountEl.addEventListener('v7:lang', () => render(), { signal });
  sfx.playBookCover(true);
  render();

  return {
    applyRoute(rt) {
      if (rt?.slug) {
        const idx = books.findIndex((b) => b.slug === rt.slug);
        if (idx >= 0) pulledBookIdx = idx;
      }
      pageCursor = Math.max(0, (Number(rt?.page) || 1) - 1);
      render();
    },
  };
}

// ---------------------------------------------------------------------------
// 2. STUDY · OAK FILING CABINET -> RESEARCH PAPERS (Published / Working)
//    - Drawer labels sit directly inside the painted brass card frames: 已发表 / 工作论文 (Published / Working)
//    - Supports unlimited papers per drawer (5 painted folder tabs per folder page, paged with ink arrow)
//    - Live DOM-measured sentence pagination so links + ink arrows ALWAYS have their own reserved footer row
// ---------------------------------------------------------------------------
const FOLDERS_PER_DRAWER = 5;
const PAPERS_COORDS = {
  desktop: {
    published: {
      pubFrame: 'left:25.0%;top:53.7%;',
      workFrame: 'left:25.0%;top:77.6%;',
      folderPager: 'left:40.2%;top:39.8%;',
      tabs: [
        'left:8.4%;top:40.8%;width:10.8%;min-height:44px;align-items:flex-start;padding-top:3px;',
        'left:9.6%;bottom:59.4%;width:9.8%;min-height:44px;align-items:flex-end;padding-bottom:3px;',
        'left:20.0%;top:34.9%;transform:translateY(-50%);width:9.1%;min-height:44px;align-items:center;',
        'left:30.2%;top:31.8%;width:9.2%;min-height:44px;align-items:flex-start;padding-top:1px;',
        'left:29.9%;bottom:68.7%;width:8.5%;min-height:44px;align-items:flex-end;padding-bottom:1px;',
      ],
    },
    working: {
      pubFrame: 'left:25.1%;top:34.4%;',
      workFrame: 'left:25.0%;top:78.1%;',
      folderPager: 'left:40.2%;top:64.2%;',
      tabs: [
        'left:8.4%;top:65.2%;width:10.8%;min-height:44px;align-items:flex-start;padding-top:3px;',
        'left:9.6%;bottom:35.0%;width:9.8%;min-height:44px;align-items:flex-end;padding-bottom:3px;',
        'left:20.0%;top:59.3%;transform:translateY(-50%);width:9.1%;min-height:44px;align-items:center;',
        'left:30.2%;top:56.2%;width:9.2%;min-height:44px;align-items:flex-start;padding-top:1px;',
        'left:29.9%;bottom:44.3%;width:8.5%;min-height:44px;align-items:flex-end;padding-bottom:1px;',
      ],
    },
  },
  square: {
    published: {
      pubFrame: 'left:49.9%;top:36.2%;',
      workFrame: 'left:49.9%;top:49.0%;',
      folderPager: 'right:max(14%,calc((100% - 100vw)*0.5 + 10px));top:33.6%;',
      tabs: [
        'left:26.6%;top:29.8%;width:15.2%;min-height:44px;align-items:flex-start;padding-top:3px;',
        'left:27.8%;bottom:70.4%;width:14.0%;min-height:44px;align-items:flex-end;padding-bottom:3px;',
        'left:43.2%;top:27.6%;transform:translateY(-50%);width:13.3%;min-height:44px;align-items:center;',
        'left:57.8%;top:25.1%;width:12.8%;min-height:44px;align-items:flex-start;padding-top:3px;',
        'left:57.4%;bottom:75.1%;width:12.2%;min-height:44px;align-items:flex-end;padding-bottom:2px;',
      ],
    },
    working: {
      pubFrame: 'left:49.9%;top:26.2%;',
      workFrame: 'left:49.9%;top:49.8%;',
      folderPager: 'right:max(14%,calc((100% - 100vw)*0.5 + 10px));top:47.0%;',
      tabs: [
        'left:26.6%;top:43.6%;width:15.2%;min-height:44px;align-items:flex-start;padding-top:3px;',
        'left:27.8%;bottom:56.6%;width:14.0%;min-height:44px;align-items:flex-end;padding-bottom:3px;',
        'left:43.2%;top:40.9%;transform:translateY(-50%);width:13.3%;min-height:44px;align-items:center;',
        'left:57.8%;top:38.5%;width:12.8%;min-height:44px;align-items:flex-start;padding-top:3px;',
        'left:57.4%;bottom:61.7%;width:12.2%;min-height:44px;align-items:flex-end;padding-bottom:2px;',
      ],
    },
  },
  portrait: {
    published: {
      pubFrame: 'left:49.9%;top:30.3%;',
      workFrame: 'left:49.9%;top:44.1%;',
      folderPager: 'right:max(8.5%,calc((100% - 100vw)*0.5 + 6px));top:27.2%;',
      tabs: [
        'left:17.2%;top:23.0%;width:20.6%;min-height:44px;align-items:flex-start;padding-top:2px;',
        'left:18.6%;bottom:77.2%;width:19.4%;min-height:44px;align-items:flex-end;padding-bottom:2px;',
        'left:39.8%;top:20.1%;transform:translateY(-50%);width:18.2%;min-height:44px;align-items:center;',
        'left:59.2%;top:17.8%;width:18.6%;min-height:44px;align-items:flex-start;padding-top:2px;',
        'left:58.4%;bottom:82.4%;width:18.2%;min-height:44px;align-items:flex-end;padding-bottom:2px;',
      ],
    },
    working: {
      pubFrame: 'left:49.9%;top:19.4%;',
      workFrame: 'left:49.9%;top:45.3%;',
      folderPager: 'right:max(8.5%,calc((100% - 100vw)*0.5 + 6px));top:41.8%;',
      tabs: [
        'left:17.0%;top:38.0%;width:20.6%;min-height:44px;align-items:flex-start;padding-top:2px;',
        'left:18.6%;bottom:62.2%;width:19.4%;min-height:44px;align-items:flex-end;padding-bottom:2px;',
        'left:39.8%;top:34.9%;transform:translateY(-50%);width:19.0%;min-height:44px;align-items:center;',
        'left:60.0%;top:32.5%;width:18.6%;min-height:44px;align-items:flex-start;padding-top:2px;',
        'left:59.8%;bottom:67.7%;width:17.8%;min-height:44px;align-items:flex-end;padding-bottom:2px;',
      ],
    },
  },
};

function mountPapersCabinet(mountEl, { station, data, getLang, sfx, signal, onExit, initialRoute, onRouteChange }) {
  let drawer = initialRoute?.drawer === 'working' ? 'working' : 'published';
  let folderIdx = 0;
  let leafIdx = Math.max(0, (Number(initialRoute?.page) || 1) - 1);
  let currentLeavesCount = 1;

  const initList = drawer === 'published' ? data.publishedPapers : data.workingPapers;
  if (initialRoute?.paperId) {
    const found = initList.findIndex((p) => p.id === initialRoute.paperId);
    if (found >= 0) folderIdx = found;
  }

  function emitRoute(push = true) {
    const list = drawer === 'published' ? data.publishedPapers : data.workingPapers;
    const item = list[folderIdx] || list[0];
    onRouteChange?.({
      view: 'papers',
      drawer,
      paperId: item?.id || null,
      page: leafIdx + 1,
    }, { push });
  }

  function render(focusSelectors = null) {
    const isZh = getLang() === 'zh';
    const langKey = isZh ? 'zh' : 'en';
    const layoutMode = getStationLayoutMode();
    const topOpen = drawer === 'published';
    const list = topOpen ? data.publishedPapers : data.workingPapers;
    if (folderIdx >= list.length) folderIdx = 0;
    if (folderIdx < 0) folderIdx = 0;
    const item = list[folderIdx] || list[0];
    const fullText = (topOpen ? item.abstract?.[langKey] : item.note?.[langKey]) || '';

    const totalFolderPages = Math.max(1, Math.ceil(list.length / FOLDERS_PER_DRAWER));
    const folderPage = Math.floor(folderIdx / FOLDERS_PER_DRAWER);
    const visibleFolders = list.slice(folderPage * FOLDERS_PER_DRAWER, (folderPage + 1) * FOLDERS_PER_DRAWER);

    const upperArtUrl = (layoutMode === 'portrait' && station.artPortrait)
      ? station.artPortrait
      : (layoutMode === 'square' && station.artSquare)
        ? station.artSquare
        : station.art;
    const lowerArtUrl = (layoutMode === 'portrait' && station.artAltPortrait)
      ? station.artAltPortrait
      : (layoutMode === 'square' && station.artAltSquare)
        ? station.artAltSquare
        : (station.artAlt || '/assets/lab/v7/art/station-papers-lower.webp');
    const coords = PAPERS_COORDS[layoutMode][drawer];

    const tabsHtml = visibleFolders.map((p, localIdx) => {
      const globalIdx = folderPage * FOLDERS_PER_DRAWER + localIdx;
      const fullLabel = (p.tabLabel || p.title)[langKey];
      const earWord = (p.earLabel || p.tabLabel || p.title)[langKey];
      const tabStyle = coords.tabs[localIdx] || coords.tabs[0];
      return `
        <button type="button" class="v7-painted-folder-tab${globalIdx === folderIdx ? ' is-pulled' : ''}"
          style="${tabStyle}"
          data-folder="${globalIdx}" aria-pressed="${globalIdx === folderIdx ? 'true' : 'false'}">
          <span class="v7-painted-folder-ink">${escapeHtml(earWord)}</span>
          ${fullLabel !== earWord ? `<span class="v7-sr-only"> — ${escapeHtml(fullLabel)}</span>` : ''}
        </button>
      `;
    }).join('');

    const folderPagerHtml = totalFolderPages > 1 ? `
      <div class="v7-drawer-folder-pager" style="${coords.folderPager}">
        ${folderPage > 0 ? renderInkTurnArrow(-1, 'v7-folders-prev', isZh ? '上一组文件夹' : 'Previous folders') : ''}
        <span class="v7-folio-num">${folderPage + 1}/${totalFolderPages}</span>
        ${folderPage < totalFolderPages - 1 ? renderInkTurnArrow(1, 'v7-folders-next', isZh ? '下一组文件夹' : 'Next folders') : ''}
      </div>
    ` : '';

    const isCompactLinks = layoutMode === 'portrait';
    const linksHtml = `
      <div class="v7-offprint-links">
        <a class="v7-ink-link" href="${escapeHtml(item.url.startsWith('/') && isZh ? `/zh${item.url}` : item.url)}"${item.url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>
          ${isZh ? (isCompactLinks ? '详情' : '研究页详情') : (isCompactLinks ? 'Entry' : 'Research entry')}
        </a>
        ${item.externalUrl ? `<a class="v7-ink-link" href="${escapeHtml(item.externalUrl)}" target="_blank" rel="noopener">${isZh ? (isCompactLinks ? '期刊' : '期刊原文') : (isCompactLinks ? 'DOI' : 'DOI / Journal')}</a>` : ''}
        ${item.repoUrl ? `<a class="v7-ink-link" href="${escapeHtml(item.repoUrl)}" target="_blank" rel="noopener">GitHub</a>` : ''}
        ${item.readingListUrl ? `<a class="v7-ink-link" href="${escapeHtml(item.readingListUrl)}" target="_blank" rel="noopener">${isZh ? (isCompactLinks ? '文献' : '文献清单') : (isCompactLinks ? 'Readings' : 'Reading list')}</a>` : ''}
      </div>
    `;

    // First mount skeleton with reserved footer so we measure exact live sheet capacity
    const controlsAndSkeletonHtml = `
      <div class="v7-open-drawer-mouth" id="v7-papers-mouth" role="group"
        aria-label="${isZh ? '抽屉内牛皮纸抽印本文件夹' : 'Manila folders inside open oak drawer'}">
        ${tabsHtml}
        ${folderPagerHtml}
      </div>

      <button type="button" class="v7-drawer-frame-hit${topOpen ? ' is-active' : ''}"
        id="v7-drawer-pub-btn" data-drawer="published"
        style="${coords.pubFrame}" aria-pressed="${topOpen ? 'true' : 'false'}">
        <span class="v7-drawer-card-ink">${isZh ? '已发表' : 'Published'}</span>
      </button>

      <button type="button" class="v7-drawer-frame-hit${!topOpen ? ' is-active' : ''}"
        id="v7-drawer-work-btn" data-drawer="working"
        style="${coords.workFrame}" aria-pressed="${!topOpen ? 'true' : 'false'}">
        <span class="v7-drawer-card-ink">${isZh ? '工作论文' : 'Working'}</span>
      </button>

      <article class="v7-stitched-offprint" id="v7-papers-offprint"
        aria-label="${escapeHtml(item.title[langKey])}">
        <div class="v7-offprint-flow" id="v7-offprint-flow"></div>
        <footer class="v7-offprint-foot" id="v7-offprint-foot">
          ${linksHtml}
          <div class="v7-folio-turn-pair" id="v7-offprint-turn-slot">
            ${renderInkTurnArrow(-1, 'v7-offprint-probe-prev', 'prev')}
            <span class="v7-folio-num">99 / 99</span>
            ${renderInkTurnArrow(1, 'v7-offprint-probe-next', 'next')}
          </div>
        </footer>
      </article>
    `;

    const frameClass = layoutMode === 'portrait'
      ? 'v7-portrait-lock-frame v7-papers-portrait-frame'
      : layoutMode === 'square'
        ? 'v7-square-lock-frame v7-papers-square-frame'
        : 'v7-art-lock-frame v7-papers-art-frame';
    const sceneModeClass = layoutMode === 'portrait'
      ? ' is-portrait-art'
      : layoutMode === 'square'
        ? ' is-square-art'
        : '';

    mountEl.innerHTML = `
      <div class="v7-object-scene v7-papers-scene${sceneModeClass}" data-station="papers" data-drawer-open="${drawer}">
        ${renderPaperCornerBack(station.returnLabel[langKey])}
        <div class="${frameClass}" style="background-image:url('${escapeHtml(upperArtUrl)}')">
          <div class="v7-papers-lower-layer" style="background-image:url('${escapeHtml(lowerArtUrl)}')" aria-hidden="true"></div>
          ${controlsAndSkeletonHtml}
        </div>
      </div>
    `;

    const flowEl = mountEl.querySelector('#v7-offprint-flow');
    const turnSlotEl = mountEl.querySelector('#v7-offprint-turn-slot');
    const mastheadHtml = topOpen
      ? `<header class="v7-offprint-masthead"><span>${escapeHtml(`${item.journal[langKey]} · ${item.year} · ${item.volume}`)}</span></header>`
      : '';
    const titleRaw = item.title[langKey];
    const titleHtml = isZh ? renderNoOrphanTitleHtml(titleRaw, escapeHtml) : escapeHtml(titleRaw);
    const titleAuthorsHtml = `
      <h2 class="v7-offprint-title">${titleHtml}</h2>
      <p class="v7-offprint-authors">${escapeHtml(item.authors[langKey])}</p>
    `;

    const writeFlowCandidate = (proseSample, candidateLeafIdx, omitAuthorsOnZero = false, includeAuthorsOnOne = false) => {
      flowEl.innerHTML = `
        <span class="v7-offprint-taper-l" aria-hidden="true"></span>
        <span class="v7-offprint-taper-r" aria-hidden="true"></span>
        ${candidateLeafIdx === 0 ? mastheadHtml : ''}
        ${candidateLeafIdx === 0 ? `<h2 class="v7-offprint-title">${titleHtml}</h2>` : ''}
        ${(candidateLeafIdx === 0 && !omitAuthorsOnZero) || (candidateLeafIdx === 1 && includeAuthorsOnOne)
          ? `<p class="v7-offprint-authors">${escapeHtml(item.authors[langKey])}</p>`
          : ''}
        ${proseSample ? `<p class="v7-offprint-prose">${escapeHtml(proseSample)}</p>` : ''}
      `;
    };

    let splitAuthorsToLeaf1 = false;
    writeFlowCandidate('', 0, false, false);
    const headerAloneOverflows = flowEl.scrollHeight > flowEl.clientHeight + 1;
    if (headerAloneOverflows) {
      writeFlowCandidate('', 0, true, false);
      if (flowEl.scrollHeight <= flowEl.clientHeight + 1) {
        splitAuthorsToLeaf1 = true;
      }
    }

    let leaves;
    if (!fullText.trim()) {
      leaves = splitAuthorsToLeaf1 ? ['', ''] : [''];
    } else {
      leaves = paginateProseByDomMeasurement(fullText, (sample, pIdx) => {
        if (pIdx === 0 && (headerAloneOverflows || splitAuthorsToLeaf1)) {
          return sample === '';
        }
        writeFlowCandidate(sample, pIdx, splitAuthorsToLeaf1, splitAuthorsToLeaf1);
        return flowEl.scrollHeight <= flowEl.clientHeight + 1;
      });
    }

    currentLeavesCount = leaves.length;
    if (leafIdx >= leaves.length) leafIdx = Math.max(0, leaves.length - 1);
    if (leafIdx < 0) leafIdx = 0;

    writeFlowCandidate(leaves[leafIdx] || '', leafIdx, splitAuthorsToLeaf1, splitAuthorsToLeaf1);

    if (leaves.length <= 1) {
      turnSlotEl.remove();
    } else {
      turnSlotEl.innerHTML = `
        ${leafIdx > 0 ? renderInkTurnArrow(-1, 'v7-offprint-prev', isZh ? '上一页' : 'Previous page') : ''}
        <span class="v7-folio-num">${leafIdx + 1} / ${leaves.length}</span>
        ${leafIdx < leaves.length - 1 ? renderInkTurnArrow(1, 'v7-offprint-next', isZh ? '下一页' : 'Next page') : ''}
      `;
    }

    const exitCabinet = () => {
      sfx.playDrawerSlide(false);
      onExit();
    };
    mountEl.querySelector('#v7-station-back').addEventListener('click', exitCabinet, { signal });
    wireBackdropDismiss(mountEl, exitCabinet, signal);

    mountEl.querySelectorAll('[data-folder]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.folder);
        folderIdx = idx;
        leafIdx = 0;
        sfx.playPageTurn();
        render([`[data-folder="${idx}"]`]);
        emitRoute(true);
      }, { signal });
    });

    mountEl.querySelector('#v7-folders-prev')?.addEventListener('click', () => {
      if (folderPage > 0) {
        folderIdx = (folderPage - 1) * FOLDERS_PER_DRAWER;
        leafIdx = 0;
        sfx.playPageTurn();
        render(['#v7-folders-prev', '#v7-folders-next']);
        emitRoute(true);
      }
    }, { signal });

    mountEl.querySelector('#v7-folders-next')?.addEventListener('click', () => {
      if (folderPage < totalFolderPages - 1) {
        folderIdx = (folderPage + 1) * FOLDERS_PER_DRAWER;
        leafIdx = 0;
        sfx.playPageTurn();
        render(['#v7-folders-next', '#v7-folders-prev']);
        emitRoute(true);
      }
    }, { signal });

    mountEl.querySelectorAll('[data-drawer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.drawer !== drawer) {
          const nextD = btn.dataset.drawer;
          drawer = nextD;
          folderIdx = 0;
          leafIdx = 0;
          sfx.playDrawerSlide(true);
          render([`[data-drawer="${nextD}"]`]);
          emitRoute(true);
        }
      }, { signal });
    });

    mountEl.querySelector('#v7-offprint-prev')?.addEventListener('click', () => {
      if (leafIdx > 0) {
        leafIdx--;
        sfx.playPageTurn();
        render(['#v7-offprint-prev', '#v7-offprint-next']);
        emitRoute(true);
      }
    }, { signal });

    mountEl.querySelector('#v7-offprint-next')?.addEventListener('click', () => {
      if (leafIdx < currentLeavesCount - 1) {
        leafIdx++;
        sfx.playPageTurn();
        render(['#v7-offprint-next', '#v7-offprint-prev']);
        emitRoute(true);
      }
    }, { signal });

    if (focusSelectors) {
      focusFirstMatch(mountEl, focusSelectors);
    }
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' && leafIdx < currentLeavesCount - 1) {
      e.preventDefault();
      leafIdx++;
      sfx.playPageTurn();
      render(['#v7-offprint-next', '#v7-offprint-prev']);
      emitRoute(true);
    } else if (e.key === 'ArrowLeft' && leafIdx > 0) {
      e.preventDefault();
      leafIdx--;
      sfx.playPageTurn();
      render(['#v7-offprint-prev', '#v7-offprint-next']);
      emitRoute(true);
    }
  }, { signal });

  installViewportReflow(signal, () => render());
  mountEl.addEventListener('v7:lang', () => render(), { signal });
  sfx.playDrawerSlide(true);
  render();

  return {
    applyRoute(rt) {
      drawer = rt?.drawer === 'working' ? 'working' : 'published';
      const list = drawer === 'published' ? data.publishedPapers : data.workingPapers;
      if (rt?.paperId) {
        const idx = list.findIndex((p) => p.id === rt.paperId);
        folderIdx = idx >= 0 ? idx : 0;
      } else {
        folderIdx = 0;
      }
      leafIdx = Math.max(0, (Number(rt?.page) || 1) - 1);
      render();
    },
  };
}

// ---------------------------------------------------------------------------
// 3. STUDY · WRITING DESK -> ARTICLES STACK (content/blog & content/reports)
//    - Top sheet is the Table of Contents (packed by live DOM height measurement so 12 or 40 articles
//      fit cleanly above the footer at any window height).
//    - Escape and the round top-left button inside an article go back ONE step to the TOC list (not out of desk).
//    - Clicking "Read full article" records #desk?line=<slug> in history so Browser Back returns to that exact line!
// ---------------------------------------------------------------------------
function mountArticlesStack(mountEl, { station, data, getLang, sfx, signal, onExit, initialRoute, onRouteChange, onStepBackSubView }) {
  const items = data.articlesStack?.items || [];
  let activeArticleIdx = -1;
  let tocPage = Math.max(0, (Number(initialRoute?.page) || 1) - 1);
  let excerptLeafIdx = Math.max(0, (Number(initialRoute?.leaf) || 1) - 1);
  let pendingFocusSlug = initialRoute?.lineSlug || null;
  let lastOpenedSlug = null;
  let tocPagesCache = [];
  let excerptLeavesCount = 1;

  if (initialRoute?.slug) {
    const idx = items.findIndex((a) => a.slug === initialRoute.slug);
    if (idx >= 0) {
      activeArticleIdx = idx;
      lastOpenedSlug = items[idx].slug;
    }
  }

  function emitRoute(push = true) {
    if (activeArticleIdx >= 0 && items[activeArticleIdx]) {
      onRouteChange?.({
        view: 'desk',
        slug: items[activeArticleIdx].slug,
        leaf: excerptLeafIdx + 1,
      }, { push });
    } else {
      onRouteChange?.({
        view: 'desk',
        slug: null,
        page: tocPage + 1,
        lineSlug: null,
      }, { push });
    }
  }

  function returnFromExcerptToList() {
    if (activeArticleIdx < 0) return false;
    const prevSlug = items[activeArticleIdx]?.slug || null;
    if (onStepBackSubView) {
      const handledByHistory = onStepBackSubView({
        view: 'desk',
        slug: null,
        lineSlug: prevSlug,
      });
      if (handledByHistory) return true;
    }
    activeArticleIdx = -1;
    excerptLeafIdx = 0;
    pendingFocusSlug = prevSlug;
    sfx.playPageTurn();
    render();
    emitRoute(true);
    return true;
  }

  function renderTocGroupsMarkup(sliceRows, isZh) {
    const groups = [];
    for (const row of sliceRows) {
      const last = groups[groups.length - 1];
      if (!last || last.year !== row.it.year) {
        groups.push({ year: row.it.year, rows: [row] });
      } else {
        last.rows.push(row);
      }
    }
    return groups.map((grp) => `
      <section class="v7-toc-year-group" aria-label="${escapeHtml(grp.year || (isZh ? '文集' : 'Archive'))}">
        ${grp.year ? `<h2 class="v7-toc-year">${escapeHtml(grp.year)}</h2>` : ''}
        <ol class="v7-toc-lines">
          ${grp.rows.map(({ it, globalIdx }) => {
            const titleText = it.title[isZh ? 'zh' : 'en'];
            const titleHtml = isZh ? renderNoOrphanTitleHtml(titleText, escapeHtml) : escapeHtml(titleText);
            if (it.directUrl) {
              const href = it.directUrl[isZh ? 'zh' : 'en'];
              return `
                <li class="v7-toc-row">
                  <a class="v7-toc-line-btn is-direct-toc-link" href="${escapeHtml(href)}" data-article-slug="${escapeHtml(it.slug)}">
                    <span class="v7-toc-title">${titleHtml}</span>
                    ${it.monthDay ? `<span class="v7-toc-leaders" aria-hidden="true"></span><span class="v7-toc-date">${escapeHtml(it.monthDay)}</span>` : ''}
                  </a>
                </li>
              `;
            }
            return `
              <li class="v7-toc-row">
                <button type="button" class="v7-toc-line-btn" data-open-article="${globalIdx}" data-article-slug="${escapeHtml(it.slug)}">
                  <span class="v7-toc-title">${titleHtml}</span>
                  <span class="v7-toc-leaders" aria-hidden="true"></span>
                  <time class="v7-toc-date" datetime="${escapeHtml(it.date)}">${escapeHtml(it.monthDay)}</time>
                </button>
              </li>
            `;
          }).join('')}
        </ol>
      </section>
    `).join('');
  }

  function render(focusSelectors = null) {
    const isZh = getLang() === 'zh';
    const langKey = isZh ? 'zh' : 'en';
    const layoutMode = getStationLayoutMode();
    const artUrl = (layoutMode === 'portrait' && station.artPortrait)
      ? station.artPortrait
      : (layoutMode === 'square' && station.artSquare)
        ? station.artSquare
        : station.art;
    const inExcerpt = activeArticleIdx >= 0 && activeArticleIdx < items.length;
    const backBtnLabel = inExcerpt
      ? (isZh ? '返回文章目录' : 'Back to Table of Contents')
      : station.returnLabel[langKey];

    const frameClass = layoutMode === 'portrait'
      ? 'v7-portrait-lock-frame v7-articles-portrait-frame'
      : layoutMode === 'square'
        ? 'v7-square-lock-frame v7-articles-square-frame'
        : 'v7-art-lock-frame v7-articles-art-frame';
    const sceneModeClass = layoutMode === 'portrait'
      ? ' is-portrait-art'
      : layoutMode === 'square'
        ? ' is-square-art'
        : '';

    const wrapScene = (innerSheetHtml) => `
      <div class="v7-object-scene v7-articles-desk-scene${sceneModeClass}" data-station="desk">
        ${renderPaperCornerBack(backBtnLabel)}
        <div class="${frameClass}" style="background-image:url('${escapeHtml(artUrl)}')">
          ${innerSheetHtml}
        </div>
      </div>
    `;

    if (!inExcerpt) {
      const pieceCount = items.filter((x) => !x.directUrl).length;
      const countText = isZh ? `${pieceCount} 篇` : `${pieceCount} pieces`;
      mountEl.innerHTML = wrapScene(`
        <article class="v7-articles-sheet is-toc" aria-label="${isZh ? '文章与随笔目录' : 'Articles Table of Contents'}">
          <header class="v7-stack-folio-head">
            <span class="v7-stack-running-title">${isZh ? '文稿总目' : 'TABLE OF CONTENTS'}</span>
            <span class="v7-stack-folio-count">${escapeHtml(countText)}</span>
          </header>
          <div class="v7-toc-groups" id="v7-toc-groups"></div>
          <footer class="v7-stack-folio-foot" id="v7-toc-foot">
            <span></span>
            <span class="v7-folio-num">1 / 2</span>
            ${renderInkTurnArrow(1, 'v7-toc-probe', 'next')}
          </footer>
        </article>
      `);

      const groupsEl = mountEl.querySelector('#v7-toc-groups');
      const footEl = mountEl.querySelector('#v7-toc-foot');
      const allIndexed = items.map((it, globalIdx) => ({ it, globalIdx }));

      // Check if all rows fit on a single TOC sheet without needing a footer
      footEl.hidden = true;
      groupsEl.innerHTML = renderTocGroupsMarkup(allIndexed, isZh);
      if (groupsEl.scrollHeight <= groupsEl.clientHeight + 1) {
        tocPagesCache = [allIndexed];
      } else {
        // Reserve footer height and pack rows greedily by live DOM measurement
        footEl.hidden = false;
        const packed = [];
        let cursor = 0;
        while (cursor < allIndexed.length) {
          let end = cursor + 1;
          while (end <= allIndexed.length) {
            groupsEl.innerHTML = renderTocGroupsMarkup(allIndexed.slice(cursor, end), isZh);
            if (groupsEl.scrollHeight > groupsEl.clientHeight + 1) {
              break;
            }
            end++;
          }
          const safeEnd = Math.max(cursor + 1, end - 1);
          packed.push(allIndexed.slice(cursor, safeEnd));
          cursor = safeEnd;
        }
        tocPagesCache = packed.length > 0 ? packed : [allIndexed];
      }

      if (pendingFocusSlug) {
        const pageWithSlug = tocPagesCache.findIndex((pg) => pg.some((r) => r.it.slug === pendingFocusSlug));
        if (pageWithSlug >= 0) tocPage = pageWithSlug;
      }
      if (tocPage >= tocPagesCache.length) tocPage = tocPagesCache.length - 1;
      if (tocPage < 0) tocPage = 0;

      groupsEl.innerHTML = renderTocGroupsMarkup(tocPagesCache[tocPage], isZh);
      if (tocPagesCache.length <= 1) {
        footEl.hidden = true;
      } else {
        footEl.hidden = false;
        footEl.innerHTML = `
          ${tocPage > 0
            ? renderInkTurnArrow(-1, 'v7-toc-prev', isZh ? '上一页目录' : 'Previous sheet')
            : '<span></span>'}
          <span class="v7-folio-num">${tocPage + 1} / ${tocPagesCache.length}</span>
          ${tocPage < tocPagesCache.length - 1
            ? renderInkTurnArrow(1, 'v7-toc-next', isZh ? '下一页目录' : 'Next sheet')
            : '<span></span>'}
        `;
      }
    } else {
      const art = items[activeArticleIdx];
      const paras = art.opening[langKey] || [];
      const fullUrl = art.url[langKey];

      mountEl.innerHTML = wrapScene(`
        <article class="v7-articles-sheet is-excerpt" aria-label="${escapeHtml(art.title[langKey])}">
          <header class="v7-stack-folio-head">
            <button type="button" class="v7-folio-turn-link" id="v7-back-to-toc">
              ${isZh ? '目录' : 'Contents'}
            </button>
            <time class="v7-stack-folio-count" datetime="${escapeHtml(art.date)}">${escapeHtml(art.date)}</time>
          </header>

          <h2 class="v7-excerpt-title" id="v7-excerpt-title">${isZh ? renderNoOrphanTitleHtml(art.title[langKey], escapeHtml) : escapeHtml(art.title[langKey])}</h2>
          <div class="v7-excerpt-prose" id="v7-excerpt-prose"></div>

          <footer class="v7-stack-folio-foot">
            <a class="v7-excerpt-full-link" id="v7-read-full-article" href="${escapeHtml(fullUrl)}">
              ${isZh ? '阅读全文' : 'Read full article'}
            </a>
            <div class="v7-folio-turn-pair" id="v7-excerpt-turn-pair">
              ${renderInkTurnArrow(-1, 'v7-art-probe-prev', 'prev')}
              <span class="v7-folio-num">99 / 99</span>
              ${renderInkTurnArrow(1, 'v7-art-probe-next', 'next')}
            </div>
          </footer>
        </article>
      `);

      const titleEl = mountEl.querySelector('#v7-excerpt-title');
      const proseEl = mountEl.querySelector('#v7-excerpt-prose');
      const turnPairEl = mountEl.querySelector('#v7-excerpt-turn-pair');
      const joinedOpening = paras.join('\n\n');

      const setExcerptDom = (sample, leafIdx) => {
        titleEl.hidden = leafIdx > 0;
        proseEl.innerHTML = sample
          .split(/\n\n+/)
          .filter(Boolean)
          .map((p) => `<p>${escapeHtml(p)}</p>`)
          .join('');
      };

      const leaves = joinedOpening.trim()
        ? paginateProseByDomMeasurement(joinedOpening, (sample, lfIdx) => {
            setExcerptDom(sample, lfIdx);
            return proseEl.scrollHeight <= proseEl.clientHeight + 1;
          })
        : [''];
      excerptLeavesCount = leaves.length;
      if (excerptLeafIdx >= leaves.length) excerptLeafIdx = leaves.length - 1;
      if (excerptLeafIdx < 0) excerptLeafIdx = 0;

      setExcerptDom(leaves[excerptLeafIdx] || '', excerptLeafIdx);

      // Counter strictly counts the pages of THIS article's opening (never switching meaning to article count!)
      if (leaves.length > 1) {
        turnPairEl.hidden = false;
        turnPairEl.innerHTML = `
          ${excerptLeafIdx > 0
            ? renderInkTurnArrow(-1, 'v7-art-leaf-prev', isZh ? '上一页' : 'Previous page')
            : ''}
          <span class="v7-folio-num">${excerptLeafIdx + 1} / ${leaves.length}</span>
          ${excerptLeafIdx < leaves.length - 1
            ? renderInkTurnArrow(1, 'v7-art-leaf-next', isZh ? '下一页' : 'Next page')
            : ''}
        `;
      } else {
        turnPairEl.innerHTML = '';
        turnPairEl.hidden = true;
      }
    }

    // Round top-left button: inside an article excerpt, goes back ONE step to the contents list!
    mountEl.querySelector('#v7-station-back').addEventListener('click', () => {
      if (!returnFromExcerptToList()) {
        onExit();
      }
    }, { signal });
    wireBackdropDismiss(mountEl, onExit, signal);

    mountEl.querySelectorAll('[data-open-article]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeArticleIdx = Number(btn.dataset.openArticle);
        lastOpenedSlug = items[activeArticleIdx]?.slug || null;
        excerptLeafIdx = 0;
        sfx.playPageTurn();
        render(['#v7-back-to-toc', '#v7-read-full-article']);
        emitRoute(true);
      }, { signal });
    });

    // Direct TOC link (e.g. Personal Writing) also records its TOC line in history before navigation
    mountEl.querySelectorAll('a.is-direct-toc-link').forEach((linkEl) => {
      linkEl.addEventListener('click', () => {
        const slug = linkEl.dataset.articleSlug;
        if (slug) {
          window.history.replaceState(
            { v7: { view: 'desk', slug: null, lineSlug: slug } },
            '',
            `#desk?line=${encodeURIComponent(slug)}`
          );
        }
      }, { signal });
    });

    // Clicking "Read full article": replace current history entry with #desk?line=<slug>
    // so Browser Back from the full article page returns directly to that same line of the contents list!
    mountEl.querySelector('#v7-read-full-article')?.addEventListener('click', () => {
      const art = items[activeArticleIdx];
      if (art?.slug) {
        window.history.replaceState(
          { v7: { view: 'desk', slug: null, lineSlug: art.slug } },
          '',
          `#desk?line=${encodeURIComponent(art.slug)}`
        );
      }
    }, { signal });

    mountEl.querySelector('#v7-back-to-toc')?.addEventListener('click', () => {
      returnFromExcerptToList();
    }, { signal });

    mountEl.querySelector('#v7-art-leaf-prev')?.addEventListener('click', () => {
      if (excerptLeafIdx > 0) {
        excerptLeafIdx--;
        sfx.playPageTurn();
        render(['#v7-art-leaf-prev', '#v7-art-leaf-next', '#v7-read-full-article']);
        emitRoute(true);
      }
    }, { signal });

    mountEl.querySelector('#v7-art-leaf-next')?.addEventListener('click', () => {
      if (excerptLeafIdx < excerptLeavesCount - 1) {
        excerptLeafIdx++;
        sfx.playPageTurn();
        render(['#v7-art-leaf-next', '#v7-art-leaf-prev', '#v7-read-full-article']);
        emitRoute(true);
      }
    }, { signal });

    mountEl.querySelector('#v7-toc-prev')?.addEventListener('click', () => {
      if (tocPage > 0) {
        tocPage--;
        sfx.playPageTurn();
        render(['#v7-toc-prev', '#v7-toc-next']);
        emitRoute(true);
      }
    }, { signal });

    mountEl.querySelector('#v7-toc-next')?.addEventListener('click', () => {
      if (tocPage < tocPagesCache.length - 1) {
        tocPage++;
        sfx.playPageTurn();
        render(['#v7-toc-next', '#v7-toc-prev']);
        emitRoute(true);
      }
    }, { signal });

    if (pendingFocusSlug) {
      const slugToFocus = pendingFocusSlug;
      pendingFocusSlug = null;
      const focusLine = () => {
        mountEl.querySelector(`[data-article-slug="${CSS.escape(slugToFocus)}"]`)?.focus({ preventScroll: true });
      };
      focusLine();
      requestAnimationFrame(focusLine);
    } else if (focusSelectors) {
      focusFirstMatch(mountEl, focusSelectors);
    }
  }

  window.addEventListener('keydown', (e) => {
    if (activeArticleIdx >= 0) {
      if (e.key === 'ArrowRight' && excerptLeafIdx < excerptLeavesCount - 1) {
        e.preventDefault();
        excerptLeafIdx++;
        sfx.playPageTurn();
        render(['#v7-art-leaf-next', '#v7-art-leaf-prev']);
        emitRoute(true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (excerptLeafIdx > 0) {
          excerptLeafIdx--;
          sfx.playPageTurn();
          render(['#v7-art-leaf-prev', '#v7-art-leaf-next']);
          emitRoute(true);
        } else {
          returnFromExcerptToList();
        }
      }
    } else if (tocPagesCache.length > 1) {
      if (e.key === 'ArrowRight' && tocPage < tocPagesCache.length - 1) {
        e.preventDefault();
        tocPage++;
        sfx.playPageTurn();
        render(['#v7-toc-next', '#v7-toc-prev']);
        emitRoute(true);
      } else if (e.key === 'ArrowLeft' && tocPage > 0) {
        e.preventDefault();
        tocPage--;
        sfx.playPageTurn();
        render(['#v7-toc-prev', '#v7-toc-next']);
        emitRoute(true);
      }
    }
  }, { signal });

  installViewportReflow(signal, () => render());
  mountEl.addEventListener('v7:lang', () => render(), { signal });
  sfx.playPageTurn();
  render();

  return {
    handleBack() {
      return returnFromExcerptToList();
    },
    applyRoute(rt) {
      if (rt?.slug) {
        const idx = items.findIndex((a) => a.slug === rt.slug);
        activeArticleIdx = idx >= 0 ? idx : -1;
        if (idx >= 0) lastOpenedSlug = items[idx].slug;
        excerptLeafIdx = Math.max(0, (Number(rt?.leaf) || 1) - 1);
        pendingFocusSlug = null;
      } else {
        const returningSlug = rt?.lineSlug || (activeArticleIdx >= 0 ? items[activeArticleIdx]?.slug : lastOpenedSlug) || null;
        activeArticleIdx = -1;
        excerptLeafIdx = 0;
        tocPage = Math.max(0, (Number(rt?.page) || 1) - 1);
        pendingFocusSlug = returningSlug;
      }
      render();
    },
  };
}

// ---------------------------------------------------------------------------
// 4. STUDY · SUNLIT WINDOW-BENCH PERSONAL ALBUM -> ABOUT ME
//    Live DOM-measured atomic block packing into album leaves so ZERO entries, paragraphs,
//    or links ever collide with page controls at 360x640, 390x664, 844x390, 1440x790, 1440x900!
// ---------------------------------------------------------------------------
function mountPersonalAlbum(mountEl, { station, data, getLang, sfx, signal, onExit, initialRoute, onRouteChange }) {
  let cursor = Math.max(0, (Number(initialRoute?.page) || 1) - 1);
  let maxCursorCache = 0;

  function emitRoute(push = true) {
    onRouteChange?.({
      view: 'album',
      page: cursor + 1,
    }, { push });
  }

  function expandLogicalSections(rawPages, isPortrait) {
    if (!isPortrait || rawPages.length < 2) return rawPages;
    // On portrait phone, let Portrait and Introduction share Section 1 (measured packing will split them
    // cleanly onto Page 2 whenever a shorter phone window like 390x664 or 360x640 needs more room!)
    const p0 = rawPages[0];
    const p1 = rawPages[1];
    const mergedFirst = {
      id: 'album-mobile-p1',
      heading: p0.heading,
      sub: p0.sub,
      portrait: p0.portrait,
      portraitCaption: p0.portraitCaption,
      paragraphs: p1.paragraphs,
      entries: [],
      links: p1.links,
      compactPortrait: true,
    };
    return [mergedFirst, ...rawPages.slice(2)];
  }

  function buildBlocksForSection(sec, isZh) {
    const langKey = isZh ? 'zh' : 'en';
    const blocks = [];
    if (sec.portrait) {
      const capRaw = sec.portraitCaption ? sec.portraitCaption[langKey] : '';
      const capHtml = capRaw ? (isZh ? renderNoOrphanTitleHtml(capRaw, escapeHtml) : escapeHtml(capRaw)) : '';
      blocks.push({
        kind: 'portrait',
        html: `
          <figure class="v7-album-photo-mount${sec.compactPortrait ? ' is-compact' : ''}">
            <div class="v7-photo-corners-frame">
              <img src="${escapeHtml(sec.portrait)}" alt="${escapeHtml(isZh ? '侯煜欣头像' : 'Portrait of Yuxin Hou')}" />
            </div>
            ${capHtml ? `<figcaption>${capHtml}</figcaption>` : ''}
          </figure>
        `,
      });
    }
    for (const p of (sec.paragraphs?.[langKey] || [])) {
      blocks.push({ kind: 'para', text: p });
    }
    for (const en of (sec.entries || [])) {
      blocks.push({
        kind: 'entry',
        periodStr: en.period[langKey],
        titleStr: en.title[langKey],
        detailText: en.detail[langKey],
        html: `
          <div class="v7-album-record-item">
            <dt>
              <span class="v7-album-period">${escapeHtml(en.period[langKey])}</span>
              <strong>${escapeHtml(en.title[langKey])}</strong>
            </dt>
            <dd>${escapeHtml(en.detail[langKey])}</dd>
          </div>
        `,
      });
    }
    for (const lk of (sec.links || [])) {
      const href = (isZh && lk.urlZh) ? lk.urlZh : lk.url;
      blocks.push({
        kind: 'link',
        html: `
          <li>
            <a class="v7-album-ink-link" href="${escapeHtml(href)}"${lk.external ? ' target="_blank" rel="noopener"' : ''}>
              ${escapeHtml(lk.label[langKey])}
            </a>
          </li>
        `,
      });
    }
    return blocks;
  }

  function renderLeafBlocksHtml(sec, sliceBlocks, isFirstOfSection, isZh) {
    const langKey = isZh ? 'zh' : 'en';
    const parts = [];
    if (isFirstOfSection && sec.heading) {
      const hRaw = sec.heading[langKey];
      parts.push(`<h2 class="v7-album-heading">${isZh ? renderNoOrphanTitleHtml(hRaw, escapeHtml) : escapeHtml(hRaw)}</h2>`);
    }
    if (isFirstOfSection && sec.sub) {
      const sRaw = sec.sub[langKey];
      parts.push(`<p class="v7-album-sub">${isZh ? renderNoOrphanTitleHtml(sRaw, escapeHtml) : escapeHtml(sRaw)}</p>`);
    }

    let i = 0;
    while (i < sliceBlocks.length) {
      const b = sliceBlocks[i];
      if (b.kind === 'entry') {
        const entryGroup = [];
        while (i < sliceBlocks.length && sliceBlocks[i].kind === 'entry') {
          entryGroup.push(sliceBlocks[i].html);
          i++;
        }
        parts.push(`<dl class="v7-album-records">${entryGroup.join('')}</dl>`);
      } else if (b.kind === 'link') {
        const linkGroup = [];
        while (i < sliceBlocks.length && sliceBlocks[i].kind === 'link') {
          linkGroup.push(sliceBlocks[i].html);
          i++;
        }
        parts.push(`<ul class="v7-album-links">${linkGroup.join('')}</ul>`);
      } else if (b.kind === 'para') {
        parts.push(`<p class="v7-album-prose">${escapeHtml(b.text)}</p>`);
        i++;
      } else {
        parts.push(b.html);
        i++;
      }
    }
    return parts.join('');
  }

  function packMeasuredLeaves(sections, measureBodyEl, isZh) {
    const leaves = [];
    for (const sec of sections) {
      const blocks = buildBlocksForSection(sec, isZh);
      if (blocks.length === 0) {
        leaves.push({
          compactPortrait: Boolean(sec.compactPortrait),
          html: renderLeafBlocksHtml(sec, [], true, isZh),
        });
        continue;
      }

      let idx = 0;
      let firstChunk = true;
      while (idx < blocks.length) {
        let end = idx + 1;
        while (end <= blocks.length) {
          const candHtml = renderLeafBlocksHtml(sec, blocks.slice(idx, end), firstChunk, isZh);
          measureBodyEl.className = `v7-album-leaf-body${sec.compactPortrait && firstChunk ? ' is-merged-intro' : ''}`;
          measureBodyEl.innerHTML = candHtml;
          if (measureBodyEl.scrollHeight > measureBodyEl.clientHeight + 1) {
            break;
          }
          end++;
        }

        if (end === idx + 1 && blocks[idx].kind === 'para') {
          // Single paragraph exceeds available leaf height: split cleanly by DOM-measured sentences!
          const paraText = blocks[idx].text;
          const isFirst = firstChunk;
          const subChunks = paginateProseByDomMeasurement(paraText, (sample, pIdx) => {
            const h = renderLeafBlocksHtml(sec, [{ kind: 'para', text: sample }], isFirst && pIdx === 0, isZh);
            measureBodyEl.className = `v7-album-leaf-body${sec.compactPortrait && isFirst && pIdx === 0 ? ' is-merged-intro' : ''}`;
            measureBodyEl.innerHTML = h;
            return measureBodyEl.scrollHeight <= measureBodyEl.clientHeight + 1;
          });
          blocks.splice(idx, 1, ...subChunks.map((t) => ({ kind: 'para', text: t })));
          if (subChunks.length > 1) continue;
        }

        if (end === idx + 1 && blocks[idx].kind === 'entry' && !blocks[idx].alreadySplit && blocks[idx].detailText) {
          // Single CV/work entry exceeds available leaf height (e.g. 844x390 sideways phone): split detail prose cleanly!
          const entryBlk = blocks[idx];
          const isFirst = firstChunk;
          const makeEntryBlock = (sampleText, includeDt) => ({
            kind: 'entry',
            alreadySplit: true,
            html: `
              <div class="v7-album-record-item">
                ${includeDt ? `<dt><span class="v7-album-period">${escapeHtml(entryBlk.periodStr)}</span><strong>${escapeHtml(entryBlk.titleStr)}</strong></dt>` : ''}
                ${sampleText ? `<dd>${escapeHtml(sampleText)}</dd>` : ''}
              </div>
            `,
          });
          const subChunks = paginateProseByDomMeasurement(entryBlk.detailText, (sample, pIdx) => {
            const h = renderLeafBlocksHtml(sec, [makeEntryBlock(sample, pIdx === 0)], isFirst && pIdx === 0, isZh);
            measureBodyEl.className = `v7-album-leaf-body${sec.compactPortrait && isFirst && pIdx === 0 ? ' is-merged-intro' : ''}`;
            measureBodyEl.innerHTML = h;
            return measureBodyEl.scrollHeight <= measureBodyEl.clientHeight + 1;
          });
          if (subChunks.length > 1) {
            blocks.splice(idx, 1, ...subChunks.map((t, cIdx) => makeEntryBlock(t, cIdx === 0)));
            continue;
          }
        }

        const safeEnd = Math.max(idx + 1, end - 1);
        leaves.push({
          compactPortrait: Boolean(sec.compactPortrait && firstChunk),
          html: renderLeafBlocksHtml(sec, blocks.slice(idx, safeEnd), firstChunk, isZh),
        });
        idx = safeEnd;
        firstChunk = false;
      }
    }
    return leaves;
  }

  function render(focusSelectors = null) {
    const isZh = getLang() === 'zh';
    const langKey = isZh ? 'zh' : 'en';
    const rawPages = data.personalAlbum?.pages || [];
    const layoutMode = getStationLayoutMode();
    const isSinglePage = layoutMode === 'portrait';
    const artUrl = (layoutMode === 'portrait' && station.artPortrait)
      ? station.artPortrait
      : (layoutMode === 'square' && station.artSquare)
        ? station.artSquare
        : station.art;
    const sections = expandLogicalSections(rawPages, isSinglePage);

    if (isSinglePage) {
      mountEl.innerHTML = `
        <div class="v7-object-scene v7-album-scene is-portrait-art" data-station="album">
          ${renderPaperCornerBack(station.returnLabel[langKey])}
          <div class="v7-portrait-lock-frame v7-album-portrait-frame" style="background-image:url('${escapeHtml(artUrl)}')">
            <article class="v7-album-single-mount" aria-label="${escapeHtml(station.title[langKey])}">
              <div class="v7-album-leaf">
                <div class="v7-album-leaf-body" id="v7-alb-measure-body"></div>
                <footer class="v7-album-turn-bar" id="v7-alb-foot">
                  ${renderInkTurnArrow(-1, 'v7-alb-probe-l', 'prev')}
                  <span class="v7-album-folio">1 / 6</span>
                  ${renderInkTurnArrow(1, 'v7-alb-probe-r', 'next')}
                </footer>
              </div>
            </article>
          </div>
        </div>
      `;

      const measureEl = mountEl.querySelector('#v7-alb-measure-body');
      const footEl = mountEl.querySelector('#v7-alb-foot');
      const leaves = packMeasuredLeaves(sections, measureEl, isZh);
      maxCursorCache = Math.max(0, leaves.length - 1);
      if (cursor > maxCursorCache) cursor = maxCursorCache;
      if (cursor < 0) cursor = 0;

      const cur = leaves[cursor] || { compactPortrait: false, html: '' };
      measureEl.className = `v7-album-leaf-body${cur.compactPortrait ? ' is-merged-intro' : ''}`;
      measureEl.innerHTML = cur.html;
      footEl.innerHTML = `
        ${cursor > 0
          ? renderInkTurnArrow(-1, 'v7-alb-prev', isZh ? '上一页' : 'Previous page')
          : '<span></span>'}
        <span class="v7-album-folio">${cursor + 1} / ${leaves.length}</span>
        ${cursor < leaves.length - 1
          ? renderInkTurnArrow(1, 'v7-alb-next', isZh ? '下一页' : 'Next page')
          : '<span></span>'}
      `;
    } else {
      const frameClass = layoutMode === 'square'
        ? 'v7-square-lock-frame v7-album-square-frame'
        : 'v7-art-lock-frame v7-album-art-frame';
      const sceneClass = layoutMode === 'square' ? ' is-square-art' : '';
      mountEl.innerHTML = `
        <div class="v7-object-scene v7-album-scene${sceneClass}" data-station="album">
          ${renderPaperCornerBack(station.returnLabel[langKey])}

          <div class="${frameClass}" style="background-image:url('${escapeHtml(artUrl)}')">
            <article class="v7-album-spread-mount" aria-label="${escapeHtml(station.title[langKey])}">
              <div class="v7-album-page-col is-left">
                <div class="v7-album-leaf">
                  <div class="v7-album-leaf-body" id="v7-alb-left-body"></div>
                  <footer class="v7-album-leaf-foot is-spread-foot" id="v7-alb-left-foot">
                    ${renderInkTurnArrow(-1, 'v7-alb-probe-l', 'prev')}
                    <span class="v7-album-folio">1 / 6</span>
                    <span></span>
                  </footer>
                </div>
              </div>
              <div class="v7-album-page-col is-right">
                <div class="v7-album-leaf">
                  <div class="v7-album-leaf-body" id="v7-alb-right-body"></div>
                  <footer class="v7-album-leaf-foot is-spread-foot" id="v7-alb-right-foot">
                    <span></span>
                    <span class="v7-album-folio">2 / 6</span>
                    ${renderInkTurnArrow(1, 'v7-alb-probe-r', 'next')}
                  </footer>
                </div>
              </div>
            </article>
          </div>
        </div>
      `;

      const leftBodyEl = mountEl.querySelector('#v7-alb-left-body');
      const rightBodyEl = mountEl.querySelector('#v7-alb-right-body');
      const leftFootEl = mountEl.querySelector('#v7-alb-left-foot');
      const rightFootEl = mountEl.querySelector('#v7-alb-right-foot');

      const leaves = packMeasuredLeaves(sections, leftBodyEl, isZh);
      const spreadCount = Math.max(1, Math.ceil(leaves.length / 2));
      maxCursorCache = spreadCount - 1;
      if (cursor > maxCursorCache) cursor = maxCursorCache;
      if (cursor < 0) cursor = 0;

      const leftLeaf = leaves[cursor * 2] || { html: '' };
      const rightLeaf = leaves[cursor * 2 + 1] || null;

      leftBodyEl.className = 'v7-album-leaf-body';
      leftBodyEl.innerHTML = leftLeaf.html;
      rightBodyEl.className = 'v7-album-leaf-body';
      rightBodyEl.innerHTML = rightLeaf ? rightLeaf.html : '';

      leftFootEl.innerHTML = `
        ${cursor > 0
          ? renderInkTurnArrow(-1, 'v7-alb-prev', isZh ? '上一页' : 'Previous page')
          : '<span></span>'}
        <span class="v7-album-folio">${cursor * 2 + 1} / ${leaves.length}</span>
        <span></span>
      `;
      rightFootEl.innerHTML = `
        <span></span>
        ${rightLeaf ? `<span class="v7-album-folio">${cursor * 2 + 2} / ${leaves.length}</span>` : '<span></span>'}
        ${cursor < spreadCount - 1
          ? renderInkTurnArrow(1, 'v7-alb-next', isZh ? '下一页' : 'Next page')
          : '<span></span>'}
      `;
    }

    const exitAlbum = () => {
      sfx.playBookCover(false);
      onExit();
    };
    mountEl.querySelector('#v7-station-back').addEventListener('click', exitAlbum, { signal });
    wireBackdropDismiss(mountEl, exitAlbum, signal);

    mountEl.querySelector('#v7-alb-prev')?.addEventListener('click', () => {
      if (cursor > 0) {
        cursor--;
        sfx.playPageTurn();
        render(['#v7-alb-prev', '#v7-alb-next']);
        emitRoute(true);
      }
    }, { signal });

    mountEl.querySelector('#v7-alb-next')?.addEventListener('click', () => {
      if (cursor < maxCursorCache) {
        cursor++;
        sfx.playPageTurn();
        render(['#v7-alb-next', '#v7-alb-prev']);
        emitRoute(true);
      }
    }, { signal });

    if (focusSelectors) {
      focusFirstMatch(mountEl, focusSelectors);
    }
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' && cursor < maxCursorCache) {
      e.preventDefault();
      cursor++;
      sfx.playPageTurn();
      render(['#v7-alb-next', '#v7-alb-prev']);
      emitRoute(true);
    } else if (e.key === 'ArrowLeft' && cursor > 0) {
      e.preventDefault();
      cursor--;
      sfx.playPageTurn();
      render(['#v7-alb-prev', '#v7-alb-next']);
      emitRoute(true);
    }
  }, { signal });

  installViewportReflow(signal, () => render());
  mountEl.addEventListener('v7:lang', () => render(), { signal });
  sfx.playBookCover(true);
  render();

  return {
    applyRoute(rt) {
      cursor = Math.max(0, (Number(rt?.page) || 1) - 1);
      render();
    },
  };
}

// ---------------------------------------------------------------------------
// 5. WORKSHOP · VINTAGE CRT COMPUTER -> ALL PROJECTS (content/projects)
//    Live DOM-measured sidebar pagination so zero nested scrollbars and zero cut-off text
//    occur at any window size (360x640, 390x664, 844x390, 1366x650, 1440x900, 1920x1080).
// ---------------------------------------------------------------------------
function localizeProjectLinkLabel(rawLabel, isZh, compact = false) {
  const clean = String(rawLabel || '').trim();
  if (isZh) {
    const key = clean.toLowerCase();
    if (key === 'source code' || key === 'code' || key === 'repository') return compact ? '源码' : '源代码';
    if (key === 'live demo' || key === 'demo' || key === 'try online') return compact ? '体验' : '在线体验';
    if (key === 'website' || key === 'official site' || key === 'homepage') return compact ? '主页' : '项目主页';
    if (key === 'download' || key === 'release' || key === 'releases') return '下载';
    if (key === 'paper' || key === 'preprint') return '论文';
    if (compact && clean === '产品官网') return '官网';
    if (compact && clean === '打开应用') return '应用';
    return clean;
  }
  // Translate Chinese link labels in English locale (S3-3)
  if (clean === '产品官网' || clean === '官网') return compact ? 'Site' : 'Website';
  if (clean === '打开应用') return compact ? 'App' : 'Open app';
  if (clean.startsWith('打开 ')) return compact ? clean.slice(3).trim() : `Open ${clean.slice(3).trim()}`;
  if (compact) {
    const key = clean.toLowerCase();
    if (key === 'source code' || key === 'repository') return 'Code';
    if (key === 'live demo' || key === 'try online') return 'Demo';
    if (key === 'website' || key === 'official site') return 'Site';
  }
  return clean;
}

function mountProjectsComputer(mountEl, { station, data, getLang, sfx, signal, onExit, initialRoute, onRouteChange }) {
  const groups = data.projectsDirectory?.groups || [];
  let activeGroupIdx = 0;
  let selectedSlug = groups[0]?.items?.[0]?.slug || '';
  let listPage = 0;
  let sidebarPagesCache = [];

  if (initialRoute?.groupId) {
    const gIdx = groups.findIndex((g) => g.id === initialRoute.groupId);
    if (gIdx >= 0) {
      activeGroupIdx = gIdx;
      selectedSlug = groups[gIdx]?.items?.[0]?.slug || '';
    }
  }
  if (initialRoute?.slug) {
    for (let gi = 0; gi < groups.length; gi++) {
      if (groups[gi].items.some((p) => p.slug === initialRoute.slug)) {
        activeGroupIdx = gi;
        selectedSlug = initialRoute.slug;
        break;
      }
    }
  }

  function emitRoute(push = true) {
    const grp = groups[activeGroupIdx] || groups[0];
    onRouteChange?.({
      view: 'projects',
      groupId: grp?.id || null,
      slug: selectedSlug || null,
    }, { push });
  }

  function renderSidebarRowsHtml(slice, selSlug, isZh) {
    return slice.map((p) => {
      const shortName = p.name[isZh ? 'zh' : 'en'].split(/[：:—]/)[0].trim();
      return `
        <button type="button" class="v7-os-file${p.slug === selSlug ? ' is-selected' : ''}"
          data-proj-slug="${escapeHtml(p.slug)}" aria-pressed="${p.slug === selSlug ? 'true' : 'false'}">
          <span class="v7-os-file-mark" aria-hidden="true">${p.slug === selSlug ? '&gt;' : '·'}</span>
          <span class="v7-os-file-name">${escapeHtml(shortName)}</span>
        </button>
      `;
    }).join('');
  }

  function render(focusSelectors = null, autoPageToSelected = false) {
    const isZh = getLang() === 'zh';
    const langKey = isZh ? 'zh' : 'en';
    const isPortrait = getStationLayoutMode() === 'portrait';
    const artUrl = (isPortrait && station.artPortrait) ? station.artPortrait : station.art;
    const grp = groups[activeGroupIdx] || groups[0];
    const items = grp?.items || [];
    const selected = items.find((p) => p.slug === selectedSlug) || items[0];
    if (selected && selected.slug !== selectedSlug) selectedSlug = selected.slug;

    const projTitleRaw = selected ? selected.name[langKey] : '';
    const projTitleHtml = isZh ? renderNoOrphanTitleHtml(projTitleRaw, escapeHtml) : escapeHtml(projTitleRaw);

    const isCompactCrt = isPortrait || window.innerHeight <= 520 || window.innerWidth < 520;
    const detailHtml = selected ? `
      <div class="v7-os-detail" id="v7-os-detail">
        <div class="v7-os-record-head">
          <strong class="v7-os-proj-title">${projTitleHtml}</strong>
          <span class="v7-os-badge">${escapeHtml(selected.date)}</span>
        </div>
        <p class="v7-os-proj-summary" id="v7-os-proj-summary">${escapeHtml(selected.summary[langKey])}</p>
        <div class="v7-os-links">
          <a href="${escapeHtml(isZh ? selected.urlZh : selected.url)}">${isZh ? (isCompactCrt ? '详情' : '项目详述') : (isCompactCrt ? 'Page' : 'Project Page')}</a>
          ${(selected.externalLinks || []).map((lk) => `
            <a href="${escapeHtml(lk.url)}" target="_blank" rel="noopener">${escapeHtml(localizeProjectLinkLabel(lk.label, isZh, isCompactCrt))}</a>
          `).join('')}
        </div>
      </div>
    ` : '';

    const bezelHtml = `
      <div class="v7-crt-screen-bezel" role="region" aria-label="${isZh ? '全部项目目录' : 'Projects Directory'}">
        <div class="v7-crt-desktop-root">
          <header class="v7-os-menubar">
            <div class="v7-os-menu-left" role="tablist" aria-label="${isZh ? '项目分类' : 'Project categories'}">
              ${groups.map((g, idx) => {
                const useCompact = isCompactCrt;
                const useShort = !useCompact && window.innerWidth < 1100;
                const tabName = (useCompact && g.compactLabel)
                  ? g.compactLabel[langKey]
                  : (useShort && g.shortLabel)
                    ? g.shortLabel[langKey]
                    : g.label[langKey];
                const labelOut = useCompact ? tabName : `${tabName} (${g.items.length})`;
                return `
                  <button type="button" role="tab" class="${idx === activeGroupIdx ? 'is-active' : ''}"
                    data-proj-grp="${idx}" aria-selected="${idx === activeGroupIdx ? 'true' : 'false'}">
                    ${escapeHtml(labelOut)}
                  </button>
                `;
              }).join('')}
            </div>
          </header>

          <div class="v7-os-win-body" id="v7-os-win-body">
            <div class="v7-os-split">
              <div class="v7-os-sidebar" id="v7-os-sidebar" role="group" aria-label="${escapeHtml(grp?.label[langKey] || (isZh ? '项目列表' : 'Projects'))}">
                <div class="v7-os-file-list" id="v7-os-file-list"></div>
                <div class="v7-os-list-pager" id="v7-os-list-pager">
                  <button type="button" class="v7-os-pager-btn" id="v7-os-prev-probe"><span aria-hidden="true">&lt;-</span><span class="v7-sr-only">prev</span></button>
                  <span class="v7-os-pager-num">1/2</span>
                  <button type="button" class="v7-os-pager-btn" id="v7-os-next-probe"><span aria-hidden="true">-&gt;</span><span class="v7-sr-only">next</span></button>
                </div>
              </div>
              ${detailHtml}
            </div>
          </div>
        </div>
        <div class="v7-crt-scanlines" aria-hidden="true"></div>
        <div class="v7-crt-glass-glare" aria-hidden="true"></div>
      </div>
    `;

    mountEl.innerHTML = isPortrait
      ? `
        <div class="v7-object-scene v7-computer-scene is-portrait-art" data-station="computer">
          ${renderPaperCornerBack(station.returnLabel[langKey])}
          <div class="v7-portrait-lock-frame v7-computer-portrait-frame" style="background-image:url('${escapeHtml(artUrl)}')">
            ${bezelHtml}
          </div>
        </div>
      `
      : `
        <div class="v7-object-scene v7-computer-scene" data-station="computer">
          ${renderPaperCornerBack(station.returnLabel[langKey])}
          <div class="v7-art-lock-frame v7-computer-art-frame" style="background-image:url('${escapeHtml(artUrl)}')">
            ${bezelHtml}
          </div>
        </div>
      `;

    const winBodyEl = mountEl.querySelector('#v7-os-win-body');
    const fileListEl = mountEl.querySelector('#v7-os-file-list');
    const pagerEl = mountEl.querySelector('#v7-os-list-pager');

    // First check if all items in this group fit without pagination
    pagerEl.hidden = true;
    fileListEl.innerHTML = renderSidebarRowsHtml(items, selected?.slug, isZh);
    if (winBodyEl.scrollHeight <= winBodyEl.clientHeight + 1) {
      sidebarPagesCache = [items];
    } else {
      pagerEl.hidden = false;
      const packed = [];
      let idx = 0;
      while (idx < items.length) {
        let end = idx + 1;
        while (end <= items.length) {
          fileListEl.innerHTML = renderSidebarRowsHtml(items.slice(idx, end), selected?.slug, isZh);
          if (winBodyEl.scrollHeight > winBodyEl.clientHeight + 1) {
            break;
          }
          end++;
        }
        const safeEnd = Math.max(idx + 1, end - 1);
        packed.push(items.slice(idx, safeEnd));
        idx = safeEnd;
      }
      sidebarPagesCache = packed.length > 0 ? packed : [items];
    }

    if (autoPageToSelected && selected) {
      const pIdx = sidebarPagesCache.findIndex((pg) => pg.some((x) => x.slug === selected.slug));
      if (pIdx >= 0) listPage = pIdx;
    }
    if (listPage >= sidebarPagesCache.length) listPage = sidebarPagesCache.length - 1;
    if (listPage < 0) listPage = 0;

    fileListEl.innerHTML = renderSidebarRowsHtml(sidebarPagesCache[listPage] || [], selected?.slug, isZh);
    if (sidebarPagesCache.length <= 1) {
      pagerEl.hidden = true;
    } else {
      pagerEl.hidden = false;
      pagerEl.innerHTML = `
        ${listPage > 0
          ? `<button type="button" class="v7-os-pager-btn" id="v7-os-list-prev"><span aria-hidden="true">&lt;-</span><span class="v7-sr-only">${isZh ? '上一页项目' : 'Previous projects'}</span></button>`
          : '<span></span>'}
        <span class="v7-os-pager-num">${listPage + 1} / ${sidebarPagesCache.length}</span>
        ${listPage < sidebarPagesCache.length - 1
          ? `<button type="button" class="v7-os-pager-btn" id="v7-os-list-next"><span aria-hidden="true">-&gt;</span><span class="v7-sr-only">${isZh ? '下一页项目' : 'Next projects'}</span></button>`
          : '<span></span>'}
      `;
    }

    // If on a short phone window (e.g. 360x640 / 390x664) the summary exceeds winBodyEl,
    // trim summary cleanly on sentence/word boundaries so links ALWAYS stay visible on screen!
    const summaryEl = mountEl.querySelector('#v7-os-proj-summary');
    if (summaryEl && winBodyEl.scrollHeight > winBodyEl.clientHeight + 1) {
      const fullSum = selected?.summary?.[langKey] || '';
      const sumPages = paginateProseByDomMeasurement(fullSum, (sample) => {
        summaryEl.textContent = sample;
        return winBodyEl.scrollHeight <= winBodyEl.clientHeight + 1;
      });
      summaryEl.textContent = sumPages[0] ?? '';
    }

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit(), { signal });
    wireBackdropDismiss(mountEl, onExit, signal);

    mountEl.querySelectorAll('[data-proj-grp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const gIdx = Number(btn.dataset.projGrp);
        activeGroupIdx = gIdx;
        selectedSlug = groups[activeGroupIdx]?.items?.[0]?.slug || '';
        listPage = 0;
        sfx.playKeyClack();
        render([`[data-proj-grp="${gIdx}"]`], true);
        emitRoute(true);
      }, { signal });
    });

    mountEl.querySelectorAll('[data-proj-slug]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slug = btn.dataset.projSlug;
        selectedSlug = slug;
        sfx.playKeyClack();
        render([`[data-proj-slug="${CSS.escape(slug)}"]`], false);
        emitRoute(true);
      }, { signal });
    });

    mountEl.querySelector('#v7-os-list-prev')?.addEventListener('click', () => {
      if (listPage > 0) {
        listPage--;
        sfx.playKeyClack();
        render(['#v7-os-list-prev', '#v7-os-list-next'], false);
      }
    }, { signal });

    mountEl.querySelector('#v7-os-list-next')?.addEventListener('click', () => {
      if (listPage < sidebarPagesCache.length - 1) {
        listPage++;
        sfx.playKeyClack();
        render(['#v7-os-list-next', '#v7-os-list-prev'], false);
      }
    }, { signal });

    if (focusSelectors) {
      focusFirstMatch(mountEl, focusSelectors);
    }
  }

  installViewportReflow(signal, () => render(null, false));
  mountEl.addEventListener('v7:lang', () => render(null, true), { signal });
  sfx.playCrtPower(true);
  render(null, true);

  return {
    applyRoute(rt) {
      if (rt?.groupId) {
        const gIdx = groups.findIndex((g) => g.id === rt.groupId);
        if (gIdx >= 0) activeGroupIdx = gIdx;
      }
      if (rt?.slug) {
        for (let gi = 0; gi < groups.length; gi++) {
          if (groups[gi].items.some((p) => p.slug === rt.slug)) {
            activeGroupIdx = gi;
            selectedSlug = rt.slug;
            break;
          }
        }
      } else {
        selectedSlug = groups[activeGroupIdx]?.items?.[0]?.slug || '';
      }
      render(null, true);
    },
  };
}
