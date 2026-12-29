// In-World Direct-Object Close-Up Stations for Room 1 (The Study) & Room 2 (Workshop)
// - Every station renders sharp, readable iron-gall sepia ink directly onto its dedicated hand-painted gouache object.
// - Live DOM-measured pagination (zero fixed character guesses, zero internal scrollbars, zero cut-off text,
//   links and ink turn arrows always in their own reserved footer room across all window heights and orientations).
// - Full URL route state (#desk, #desk/<slug>, #papers/<drawer>/<id>/p/<n>, #badge, #notes/<slug>/p/<n>,
//   #projects/<group>/<slug>) with focus preservation and one-step Back/Escape inside article sheets.

import { escapeHtml } from '../lab-common.js';
import { mountCanvasBookSpread } from './book-curl-canvas.js';
import {
  paginateProseByDomMeasurement,
  paginateStructuredBlocksByDom,
  renderNoOrphanTitleHtml,
  resolveBookPageUrl,
  tokenizeFlowTokens,
} from './text-layout.js';

function renderStructuredPageBlocksHtml(pageBlocks, { isNotePortrait = false } = {}) {
  if (!Array.isArray(pageBlocks) || pageBlocks.length === 0) return '';
  const proseCls = isNotePortrait ? ' class="v7-note-single-prose"' : '';
  const liCls = isNotePortrait ? 'v7-ink-li v7-note-single-prose' : 'v7-ink-li';
  const html = [];
  let i = 0;

  while (i < pageBlocks.length) {
    const b = pageBlocks[i];
    if (!b) {
      i++;
      continue;
    }
    if (b.kind === 'li') {
      const listTag = b.listKind === 'ol' ? 'ol' : 'ul';
      const listId = b.listId;
      const itemsHtml = [];
      while (i < pageBlocks.length && pageBlocks[i]?.kind === 'li' && pageBlocks[i].listId === listId) {
        const item = pageBlocks[i];
        let markerHtml = '';
        if (!item.isContinuation && item.marker) {
          if (item.listKind === 'ol') {
            markerHtml = `<span class="v7-ink-num">${escapeHtml(item.marker)}</span> `;
          } else {
            markerHtml = `<span class="v7-ink-dot" aria-hidden="true"></span>`;
          }
        }
        const nestedCls = item.depth > 0 ? ' is-nested' : '';
        const depthAttr = item.depth > 0 ? ' data-depth="1"' : '';
        itemsHtml.push(`<li class="${liCls}${nestedCls}" data-list-kind="${escapeHtml(item.listKind)}"${depthAttr}>${markerHtml}<span class="v7-ink-li-text">${escapeHtml(item.text)}</span></li>`);
        i++;
      }
      html.push(`<${listTag} class="v7-ink-list is-${listTag}">${itemsHtml.join('')}</${listTag}>`);
      continue;
    }

    if (b.kind === 'h2') {
      html.push(`<h3 class="v7-flow-h2">${renderNoOrphanTitleHtml(b.text, escapeHtml)}</h3>`);
    } else if (b.kind === 'h3') {
      html.push(`<h4 class="v7-flow-h3">${renderNoOrphanTitleHtml(b.text, escapeHtml)}</h4>`);
    } else if (b.kind === 'blockquote') {
      html.push(`<blockquote class="v7-flow-quote"><p${proseCls}>${escapeHtml(b.text)}</p></blockquote>`);
    } else if (b.kind === 'sourceLinks' && Array.isArray(b.links) && b.links.length > 0) {
      html.push(`<div class="v7-note-source-links">${b.links.map((lk, idx) => {
        const extAttr = (/^https?:\/\//i.test(lk.url) || /\.pdf(?:$|[?#])/i.test(lk.url)) ? ' target="_blank" rel="noopener"' : '';
        return `${idx > 0 ? '<span class="v7-note-source-sep" aria-hidden="true">·</span>' : ''}<a class="v7-ink-link v7-note-source-link" href="${escapeHtml(lk.url)}"${extAttr}>${escapeHtml(lk.label)}</a>`;
      }).join('')}</div>`);
    } else if (b.kind === 'colophon' && b.url) {
      html.push(`<div class="v7-note-single-colophon"><a class="v7-excerpt-full-link" href="${escapeHtml(b.url)}">${escapeHtml(b.label)}</a></div>`);
    } else if (b.text) {
      html.push(`<p${proseCls}>${escapeHtml(b.text)}</p>`);
    }
    i++;
  }
  return html.join('');
}

function fitSpanToMaxWidth(spanEl, maxPx, minFontPx = 11.0) {
  if (!spanEl || !(maxPx > 8)) return;
  spanEl.style.fontSize = '';
  let rectW = Math.max(spanEl.getBoundingClientRect().width, spanEl.scrollWidth);
  if (rectW <= maxPx) return;
  const basePx = parseFloat(window.getComputedStyle(spanEl).fontSize) || 11.5;
  let scaled = Math.max(minFontPx, Math.floor((basePx * (maxPx / rectW)) * 20) / 20);
  spanEl.style.fontSize = `${scaled}px`;
  for (let step = 0; step < 5 && scaled > minFontPx; step++) {
    rectW = Math.max(spanEl.getBoundingClientRect().width, spanEl.scrollWidth);
    if (rectW <= maxPx) break;
    scaled = Math.max(minFontPx, Math.floor((scaled * (maxPx / rectW) - 0.25) * 20) / 20);
    spanEl.style.fontSize = `${scaled}px`;
  }
}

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
  } else if (station.id === 'study-journal') {
    ctrl = mountArticlesStack(mountEl, { ...opts, isJournal: true });
  } else if (station.id === 'study-badge' || station.id === 'study-album') {
    ctrl = mountPersonalBadge(mountEl, opts);
  } else if (station.id === 'workshop-computer') {
    ctrl = mountProjectsComputer(mountEl, opts);
  } else if (station.id === 'workshop-games') {
    ctrl = mountGamesCorner(mountEl, opts);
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

  function buildMeasuredSinglePages(book, langKey, isZh, bodyEl) {
    if (!book || !bodyEl) return [];
    const rawPages = book.pages || [];
    const out = [];
    const colophonLabel = isZh ? '查阅全文' : 'Read full note';

    for (const pg of rawPages) {
      const kickerStr = pg.kicker?.[langKey] || '';
      const headStr = pg.heading?.[langKey] || '';
      const srcLinks = Array.isArray(pg.sourceLinks?.[langKey]) ? pg.sourceLinks[langKey] : [];
      const srcLinksLead = Boolean(
        typeof pg.sourceLinksLead === 'object' ? pg.sourceLinksLead?.[langKey] : pg.sourceLinksLead
      );
      const rawBlocks = Array.isArray(pg.blocks?.[langKey]) && pg.blocks[langKey].length > 0
        ? pg.blocks[langKey]
        : (pg.body?.[langKey] || '')
            .split(/\n{2,}/)
            .map((t) => t.trim())
            .filter(Boolean)
            .map((text) => ({ kind: 'p', text }));

      const resolvedNoteUrl = resolveBookPageUrl(pg, langKey)
        || (isZh ? (book.urlZh || book.url) : book.url);
      const colophon = resolvedNoteUrl
        ? { url: resolvedNoteUrl, label: colophonLabel }
        : null;

      const setDom = (pageBlocks, isFirstChunk) => {
        const headHtml = renderNoOrphanTitleHtml(headStr, escapeHtml);
        const proseHtml = renderStructuredPageBlocksHtml(pageBlocks, { isNotePortrait: true });
        bodyEl.innerHTML = `
          ${isFirstChunk && kickerStr ? `<span class="v7-note-single-kicker">${escapeHtml(kickerStr)}</span>` : ''}
          ${isFirstChunk && headStr ? `<h2 class="v7-note-single-heading">${headHtml}</h2>` : ''}
          ${proseHtml}
        `;
      };

      const chunks = paginateStructuredBlocksByDom(
        rawBlocks,
        (pageBlocks, chunkIdx) => {
          setDom(pageBlocks, chunkIdx === 0);
          return bodyEl.scrollHeight <= bodyEl.clientHeight + 1;
        },
        { sourceLinks: srcLinks, sourceLinksLead: srcLinksLead, colophon }
      );

      chunks.forEach((ch, idx) => {
        out.push({
          kicker: idx === 0 ? pg.kicker : null,
          heading: idx === 0 ? pg.heading : null,
          blocks: ch,
        });
      });
    }
    return out.length > 0 ? out : [{ kicker: null, heading: book.title, blocks: [] }];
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
        const measured = buildMeasuredSinglePages(book, langKey, isZh, bodyEl);
        measuredSinglePagesCount = measured.length;
        if (pageCursor >= measured.length) pageCursor = Math.max(0, measured.length - 1);
        if (pageCursor < 0) pageCursor = 0;
        const cur = measured[pageCursor];
        const curHead = cur.heading ? cur.heading[langKey] : '';
        const curHeadHtml = renderNoOrphanTitleHtml(curHead, escapeHtml);
        const curProseHtml = renderStructuredPageBlocksHtml(cur.blocks, { isNotePortrait: true });

        bodyEl.innerHTML = `
          ${cur.kicker ? `<span class="v7-note-single-kicker">${escapeHtml(cur.kicker[langKey])}</span>` : ''}
          ${curHead ? `<h2 class="v7-note-single-heading">${curHeadHtml}</h2>` : ''}
          ${curProseHtml}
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
        emitRoute(false);
      }
    }, { signal });

    mountEl.querySelector('#v7-note-next')?.addEventListener('click', () => {
      if (pageCursor < measuredSinglePagesCount - 1) {
        pageCursor++;
        sfx.playPageTurn();
        render(['#v7-note-next', '#v7-note-prev']);
        emitRoute(false);
      }
    }, { signal });

    bookController = (!isPortrait && book)
      ? mountCanvasBookSpread(mountEl.querySelector('#v7-active-book .v7-book-block'), {
          spreads: book.spreads || [],
          getSpreadIdx: () => pageCursor,
          setSpreadIdx: (v) => { pageCursor = v; },
          onSpreadChange: () => emitRoute(false),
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
      emitRoute(false);
    } else if (e.key === 'ArrowLeft' && pageCursor > 0) {
      e.preventDefault();
      pageCursor--;
      sfx.playPageTurn();
      render(['#v7-note-prev', '#v7-note-next']);
      emitRoute(false);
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
      pubFrame: 'left:25.07%;top:53.64%;',
      pubCardW: 0.0595,
      pubCardH: 0.0410,
      workFrame: 'left:25.15%;top:77.78%;',
      workCardW: 0.0461,
      workCardH: 0.0265,
      folderPager: 'left:40.2%;top:39.8%;',
      tabs: [
        { xL: 8.80, w: 10.20, yT: 40.65, yB: 43.10, anchor: 'top' },
        { xL: 9.80, w: 9.60, yT: 37.20, yB: 39.65, anchor: 'bottom' },
        { xL: 20.30, w: 9.40, yT: 33.65, yB: 36.10, anchor: 'mid' },
        { xL: 30.25, w: 8.55, yT: 31.12, yB: 33.45, anchor: 'top' },
        { xL: 29.90, w: 8.00, yT: 28.62, yB: 30.88, anchor: 'bottom' },
      ],
    },
    working: {
      pubFrame: 'left:25.07%;top:34.26%;',
      pubCardW: 0.0536,
      pubCardH: 0.0370,
      workFrame: 'left:25.07%;top:78.04%;',
      workCardW: 0.0595,
      workCardH: 0.0397,
      folderPager: 'left:40.2%;top:64.2%;',
      tabs: [
        { xL: 8.80, w: 10.20, yT: 65.00, yB: 67.45, anchor: 'top' },
        { xL: 9.80, w: 9.60, yT: 61.55, yB: 63.95, anchor: 'bottom' },
        { xL: 20.30, w: 9.40, yT: 58.10, yB: 60.50, anchor: 'mid' },
        { xL: 30.25, w: 8.55, yT: 55.46, yB: 57.80, anchor: 'top' },
        { xL: 29.90, w: 8.00, yT: 52.96, yB: 55.28, anchor: 'bottom' },
      ],
    },
  },
  square: {
    published: {
      pubFrame: 'left:49.83%;top:36.41%;',
      pubCardW: 0.0822,
      pubCardH: 0.0200,
      workFrame: 'left:49.94%;top:48.78%;',
      workCardW: 0.0613,
      workCardH: 0.0139,
      folderPager: 'right:max(14%,calc((100% - 100vw)*0.5 + 10px));top:33.6%;',
      tabs: [
        { xL: 27.80, w: 13.80, yT: 29.90, yB: 31.55, anchor: 'top' },
        { xL: 29.10, w: 13.00, yT: 28.24, yB: 29.78, anchor: 'bottom' },
        { xL: 43.75, w: 12.05, yT: 26.52, yB: 28.08, anchor: 'mid' },
        { xL: 56.40, w: 12.10, yT: 25.04, yB: 26.56, anchor: 'top' },
        { xL: 55.85, w: 11.40, yT: 23.38, yB: 24.88, anchor: 'bottom' },
      ],
    },
    working: {
      pubFrame: 'left:49.77%;top:26.48%;',
      pubCardW: 0.0741,
      pubCardH: 0.0191,
      workFrame: 'left:49.77%;top:50.00%;',
      workCardW: 0.0810,
      workCardH: 0.0208,
      folderPager: 'right:max(14%,calc((100% - 100vw)*0.5 + 10px));top:47.0%;',
      tabs: [
        { xL: 27.80, w: 13.80, yT: 43.44, yB: 45.08, anchor: 'top' },
        { xL: 29.10, w: 13.00, yT: 41.70, yB: 43.25, anchor: 'bottom' },
        { xL: 43.75, w: 12.05, yT: 39.96, yB: 41.53, anchor: 'mid' },
        { xL: 56.40, w: 12.10, yT: 38.40, yB: 39.93, anchor: 'top' },
        { xL: 55.85, w: 11.40, yT: 36.75, yB: 38.25, anchor: 'bottom' },
      ],
    },
  },
  portrait: {
    published: {
      pubFrame: 'left:50.00%;top:30.28%;',
      pubCardW: 0.1190,
      pubCardH: 0.0223,
      workFrame: 'left:50.10%;top:43.94%;',
      workCardW: 0.0880,
      workCardH: 0.0155,
      folderPager: 'right:max(8.5%,calc((100% - 100vw)*0.5 + 6px));top:27.2%;',
      tabs: [
        { xL: 17.60, w: 20.20, yT: 23.16, yB: 24.90, anchor: 'top' },
        { xL: 19.50, w: 19.00, yT: 21.30, yB: 23.02, anchor: 'bottom' },
        { xL: 41.00, w: 17.75, yT: 19.45, yB: 21.16, anchor: 'mid' },
        { xL: 59.75, w: 17.70, yT: 17.74, yB: 19.45, anchor: 'top' },
        { xL: 59.00, w: 16.60, yT: 15.96, yB: 17.62, anchor: 'bottom' },
      ],
    },
    working: {
      pubFrame: 'left:50.00%;top:19.38%;',
      pubCardW: 0.1085,
      pubCardH: 0.0216,
      workFrame: 'left:50.00%;top:45.20%;',
      workCardW: 0.1190,
      workCardH: 0.0231,
      folderPager: 'right:max(8.5%,calc((100% - 100vw)*0.5 + 6px));top:41.8%;',
      tabs: [
        { xL: 17.60, w: 20.20, yT: 37.98, yB: 39.71, anchor: 'top' },
        { xL: 19.50, w: 19.00, yT: 36.12, yB: 37.83, anchor: 'bottom' },
        { xL: 41.00, w: 17.75, yT: 34.18, yB: 35.91, anchor: 'mid' },
        { xL: 59.75, w: 17.70, yT: 32.47, yB: 34.18, anchor: 'top' },
        { xL: 59.00, w: 16.60, yT: 30.68, yB: 32.36, anchor: 'bottom' },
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
    const ratio = window.innerWidth / Math.max(1, window.innerHeight);
    const isNarrow4x3Desktop = layoutMode === 'desktop' && window.innerHeight >= 521 && ratio <= 1.50;

    const tabsHtml = visibleFolders.map((p, localIdx) => {
      const globalIdx = folderPage * FOLDERS_PER_DRAWER + localIdx;
      const fullLabel = (p.tabLabel || p.title)[langKey];
      const earWord = (p.earLabel || p.tabLabel || p.title)[langKey];
      const tb = coords.tabs[localIdx] || coords.tabs[0];
      let xL = tb.xL;
      let wPct = tb.w;
      if (isNarrow4x3Desktop && localIdx === 0) {
        xL = 11.90;
        wPct = 7.10;
      } else if (isNarrow4x3Desktop && localIdx === 1) {
        xL = 12.10;
        wPct = 7.30;
      }
      const earHPct = Math.max(1.2, tb.yB - tb.yT);
      const yMid = (tb.yT + tb.yB) * 0.5;
      const posStyle = tb.anchor === 'top'
        ? `left:${xL.toFixed(2)}%;top:${tb.yT.toFixed(2)}%;width:${wPct.toFixed(2)}%;min-height:44px;align-items:flex-start;`
        : tb.anchor === 'bottom'
          ? `left:${xL.toFixed(2)}%;bottom:${(100 - tb.yB).toFixed(2)}%;width:${wPct.toFixed(2)}%;min-height:44px;align-items:flex-end;`
          : `left:${xL.toFixed(2)}%;top:${yMid.toFixed(2)}%;transform:translateY(-50%);width:${wPct.toFixed(2)}%;min-height:44px;align-items:center;`;
      return `
        <button type="button" class="v7-painted-folder-tab${globalIdx === folderIdx ? ' is-pulled' : ''}"
          style="${posStyle}"
          data-ear-w="${(wPct / 100).toFixed(4)}"
          data-ear-h="${(earHPct / 100).toFixed(4)}"
          data-ear-yt="${tb.yT.toFixed(2)}"
          data-ear-yb="${tb.yB.toFixed(2)}"
          data-ear-xl="${xL.toFixed(2)}"
          data-folder="${globalIdx}" aria-pressed="${globalIdx === folderIdx ? 'true' : 'false'}">
          <span class="v7-folder-ear-slot"><span class="v7-painted-folder-ink">${escapeHtml(earWord)}</span></span>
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

    const isCompactLinks = layoutMode === 'portrait' || window.innerHeight <= 520 || window.innerWidth < 1100;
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

    const activeArtUrl = topOpen ? upperArtUrl : lowerArtUrl;
    const inactiveArtUrl = topOpen ? lowerArtUrl : upperArtUrl;

    mountEl.innerHTML = `
      <div class="v7-object-scene v7-papers-scene${sceneModeClass}" data-station="papers" data-drawer-open="${drawer}">
        ${renderPaperCornerBack(station.returnLabel[langKey])}
        <div class="${frameClass}" style="background-image:url('${escapeHtml(activeArtUrl)}')">
          ${controlsAndSkeletonHtml}
        </div>
      </div>
    `;

    // Defer closed-drawer art preload until after the open drawer has rendered (B3)
    setTimeout(() => {
      if (!signal.aborted && inactiveArtUrl) {
        const bgWarm = new Image();
        bgWarm.src = inactiveArtUrl;
      }
    }, 240);

    const flowEl = mountEl.querySelector('#v7-offprint-flow');
    const turnSlotEl = mountEl.querySelector('#v7-offprint-turn-slot');
    const mastheadHtml = topOpen
      ? `<header class="v7-offprint-masthead"><span>${escapeHtml(`${item.journal[langKey]} · ${item.year} · ${item.volume}`)}</span></header>`
      : '';
    const titleRaw = item.title[langKey];
    const titleHtml = renderNoOrphanTitleHtml(titleRaw, escapeHtml);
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

    // Measure and fit drawer-card ink strictly inside the painted brass frame's white paper (leaving visible paper all around!)
    // and center every folder-tab ear word strictly inside its painted cream tab ear.
    const fitAllPapersPlates = () => {
      const artFrameEl = mountEl.querySelector('.v7-art-lock-frame, .v7-square-lock-frame, .v7-portrait-lock-frame');
      if (!artFrameEl) return;
      const frameRect = artFrameEl.getBoundingClientRect();
      const frameW = frameRect.width;
      const frameH = frameRect.height;

      const fitDrawerInk = (spanEl, cardWFrac, cardHFrac) => {
        if (!spanEl) return;
        spanEl.style.letterSpacing = '';
        const maxW = frameW * cardWFrac * 0.80;
        const maxH = frameH * cardHFrac * 0.72;
        if (maxW < 42) {
          spanEl.style.letterSpacing = '-0.025em';
        }
        fitSpanToMaxWidth(spanEl, maxW, 7.6);
        const curFs = parseFloat(window.getComputedStyle(spanEl).fontSize) || 10.5;
        if (maxH > 7 && curFs > maxH) {
          spanEl.style.fontSize = `${Math.max(7.6, Math.floor(maxH * 20) / 20)}px`;
        }
      };

      fitDrawerInk(
        mountEl.querySelector('#v7-drawer-pub-btn .v7-drawer-card-ink'),
        coords.pubCardW || 0.0595,
        coords.pubCardH || 0.022
      );
      fitDrawerInk(
        mountEl.querySelector('#v7-drawer-work-btn .v7-drawer-card-ink'),
        coords.workCardW || 0.0461,
        coords.workCardH || 0.0155
      );

      mountEl.querySelectorAll('.v7-painted-folder-tab').forEach((tabBtn) => {
        const earW = Number(tabBtn.dataset.earW) || 0.09;
        const earH = Number(tabBtn.dataset.earH) || 0.017;
        const slotEl = tabBtn.querySelector('.v7-folder-ear-slot');
        const inkEl = tabBtn.querySelector('.v7-painted-folder-ink');
        const slotHPx = Math.max(10, frameH * earH);
        if (slotEl) {
          slotEl.style.height = `${slotHPx.toFixed(1)}px`;
        }
        fitSpanToMaxWidth(inkEl, frameW * earW * 0.88, 9.2);
        if (inkEl) {
          const curFs = parseFloat(window.getComputedStyle(inkEl).fontSize) || 11;
          const maxFsByH = Math.max(9.2, slotHPx - 3.2);
          if (curFs > maxFsByH) {
            inkEl.style.fontSize = `${(Math.floor(maxFsByH * 20) / 20)}px`;
          }
        }
      });
    };
    fitAllPapersPlates();
    document.fonts?.ready?.then(() => {
      if (!signal.aborted) fitAllPapersPlates();
    });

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
        if (pIdx === 0 && headerAloneOverflows) {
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
        emitRoute(false);
      }
    }, { signal });

    mountEl.querySelector('#v7-folders-next')?.addEventListener('click', () => {
      if (folderPage < totalFolderPages - 1) {
        folderIdx = (folderPage + 1) * FOLDERS_PER_DRAWER;
        leafIdx = 0;
        sfx.playPageTurn();
        render(['#v7-folders-next', '#v7-folders-prev']);
        emitRoute(false);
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
        emitRoute(false);
      }
    }, { signal });

    mountEl.querySelector('#v7-offprint-next')?.addEventListener('click', () => {
      if (leafIdx < currentLeavesCount - 1) {
        leafIdx++;
        sfx.playPageTurn();
        render(['#v7-offprint-next', '#v7-offprint-prev']);
        emitRoute(false);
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
      emitRoute(false);
    } else if (e.key === 'ArrowLeft' && leafIdx > 0) {
      e.preventDefault();
      leafIdx--;
      sfx.playPageTurn();
      render(['#v7-offprint-prev', '#v7-offprint-next']);
      emitRoute(false);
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
function mountArticlesStack(mountEl, { station, data, getLang, sfx, signal, onExit, initialRoute, onRouteChange, onStepBackSubView, isJournal = false }) {
  const items = isJournal ? (data.personalJournal?.items || []) : (data.articlesStack?.items || []);
  const viewName = isJournal ? 'journal' : 'desk';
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
        view: viewName,
        slug: items[activeArticleIdx].slug,
        leaf: excerptLeafIdx + 1,
      }, { push });
    } else {
      onRouteChange?.({
        view: viewName,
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
        view: viewName,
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
            const titleHtml = renderNoOrphanTitleHtml(titleText, escapeHtml);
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
      ? (isJournal
          ? (isZh ? '返回随笔目录' : 'Back to Personal Writing')
          : (isZh ? '返回文章目录' : 'Back to Table of Contents'))
      : station.returnLabel[langKey];

    const frameBase = isJournal ? 'v7-journal' : 'v7-articles';
    const frameClass = layoutMode === 'portrait'
      ? `v7-portrait-lock-frame ${frameBase}-portrait-frame`
      : layoutMode === 'square'
        ? `v7-square-lock-frame ${frameBase}-square-frame`
        : `v7-art-lock-frame ${frameBase}-art-frame`;
    const sceneModeClass = layoutMode === 'portrait'
      ? ' is-portrait-art'
      : layoutMode === 'square'
        ? ' is-square-art'
        : '';
    const extraSceneCls = isJournal ? ' v7-journal-scene' : '';
    const extraSheetCls = isJournal ? ' v7-journal-sheet' : '';

    const wrapScene = (innerSheetHtml) => `
      <div class="v7-object-scene v7-articles-desk-scene${extraSceneCls}${sceneModeClass}" data-station="${viewName}">
        ${renderPaperCornerBack(backBtnLabel)}
        <div class="${frameClass}" style="background-image:url('${escapeHtml(artUrl)}')">
          ${innerSheetHtml}
        </div>
      </div>
    `;

    if (!inExcerpt) {
      const pieceCount = items.filter((x) => !x.directUrl).length;
      const countText = isZh ? `${pieceCount} 篇` : `${pieceCount} ${pieceCount === 1 ? 'essay' : (isJournal ? 'essays' : 'pieces')}`;
      const tocAria = isJournal
        ? (isZh ? '个人随笔目录' : 'Personal Writing Contents')
        : (isZh ? '文章目录' : 'Articles Table of Contents');
      const runningTitle = isJournal
        ? (isZh ? '随笔目录' : 'PERSONAL WRITING')
        : (isZh ? '文稿总目' : 'TABLE OF CONTENTS');
      mountEl.innerHTML = wrapScene(`
        <article class="v7-articles-sheet${extraSheetCls} is-toc" aria-label="${tocAria}">
          <header class="v7-stack-folio-head">
            <span class="v7-stack-running-title">${runningTitle}</span>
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
      const openingBlocks = Array.isArray(art.openingBlocks?.[langKey]) && art.openingBlocks[langKey].length > 0
        ? art.openingBlocks[langKey]
        : paras.map((text) => ({ kind: 'p', text }));
      const srcLinks = Array.isArray(art.sourceLinks?.[langKey]) ? art.sourceLinks[langKey] : [];
      const srcLinksLead = Boolean(
        typeof art.sourceLinksLead === 'object' ? art.sourceLinksLead?.[langKey] : art.sourceLinksLead
      );
      const fullUrl = art.url[langKey];

      const readFullLabel = isJournal
        ? (isZh ? '阅读全文' : 'Read full essay')
        : (isZh ? '阅读全文' : 'Read full article');

      mountEl.innerHTML = wrapScene(`
        <article class="v7-articles-sheet${extraSheetCls} is-excerpt" aria-label="${escapeHtml(art.title[langKey])}">
          <header class="v7-stack-folio-head">
            <button type="button" class="v7-folio-turn-link" id="v7-back-to-toc">
              ${isZh ? '目录' : 'Contents'}
            </button>
            <time class="v7-stack-folio-count" datetime="${escapeHtml(art.date)}">${escapeHtml(art.date)}</time>
          </header>

          <h2 class="v7-excerpt-title" id="v7-excerpt-title">${renderNoOrphanTitleHtml(art.title[langKey], escapeHtml)}</h2>
          <div class="v7-excerpt-prose" id="v7-excerpt-prose"></div>

          <footer class="v7-stack-folio-foot">
            <a class="v7-excerpt-full-link" id="v7-read-full-article" href="${escapeHtml(fullUrl)}">
              ${readFullLabel}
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

      const setExcerptDom = (pageBlocks, leafIdx) => {
        titleEl.hidden = leafIdx > 0;
        proseEl.innerHTML = renderStructuredPageBlocksHtml(pageBlocks, { isNotePortrait: false });
      };

      const leaves = (openingBlocks.length > 0 || srcLinks.length > 0)
        ? paginateStructuredBlocksByDom(
            openingBlocks,
            (pageBlocks, lfIdx) => {
              setExcerptDom(pageBlocks, lfIdx);
              return proseEl.scrollHeight <= proseEl.clientHeight + 1;
            },
            { sourceLinks: srcLinks, sourceLinksLead: srcLinksLead }
          )
        : [[]];
      excerptLeavesCount = leaves.length;
      if (excerptLeafIdx >= leaves.length) excerptLeafIdx = leaves.length - 1;
      if (excerptLeafIdx < 0) excerptLeafIdx = 0;

      setExcerptDom(leaves[excerptLeafIdx] || [], excerptLeafIdx);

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
            window.history.state,
            '',
            `${window.location.pathname}${window.location.search}#${viewName}?line=${encodeURIComponent(slug)}`
          );
        }
      }, { signal });
    });

    // Clicking "Read full article / essay": replace current history entry with #<view>?line=<slug>
    // so Browser Back from the full page returns directly to that same line of the contents list!
    mountEl.querySelector('#v7-read-full-article')?.addEventListener('click', () => {
      const art = items[activeArticleIdx];
      if (art?.slug) {
        window.history.replaceState(
          window.history.state,
          '',
          `${window.location.pathname}${window.location.search}#${viewName}?line=${encodeURIComponent(art.slug)}`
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
        emitRoute(false);
      }
    }, { signal });

    mountEl.querySelector('#v7-art-leaf-next')?.addEventListener('click', () => {
      if (excerptLeafIdx < excerptLeavesCount - 1) {
        excerptLeafIdx++;
        sfx.playPageTurn();
        render(['#v7-art-leaf-next', '#v7-art-leaf-prev', '#v7-read-full-article']);
        emitRoute(false);
      }
    }, { signal });

    mountEl.querySelector('#v7-toc-prev')?.addEventListener('click', () => {
      if (tocPage > 0) {
        tocPage--;
        sfx.playPageTurn();
        render(['#v7-toc-prev', '#v7-toc-next']);
        emitRoute(false);
      }
    }, { signal });

    mountEl.querySelector('#v7-toc-next')?.addEventListener('click', () => {
      if (tocPage < tocPagesCache.length - 1) {
        tocPage++;
        sfx.playPageTurn();
        render(['#v7-toc-next', '#v7-toc-prev']);
        emitRoute(false);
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
        emitRoute(false);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (excerptLeafIdx > 0) {
          excerptLeafIdx--;
          sfx.playPageTurn();
          render(['#v7-art-leaf-prev', '#v7-art-leaf-next']);
          emitRoute(false);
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
        emitRoute(false);
      } else if (e.key === 'ArrowLeft' && tocPage > 0) {
        e.preventDefault();
        tocPage--;
        sfx.playPageTurn();
        render(['#v7-toc-prev', '#v7-toc-next']);
        emitRoute(false);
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
// 4. STUDY · DESK CREDENTIAL BADGE WITH LANYARD -> ABOUT ME
//    Front: unchanged portrait (/assets/portrait.jpg), bilingual name, role, and where now.
//    Back: concise verbatim introduction and profile/CV/about links, with live DOM pagination
//    fallback on ultra-short viewports so zero lines or links ever overflow or collide.
// ---------------------------------------------------------------------------
function mountPersonalBadge(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit, initialRoute, onRouteChange }) {
  let flipped = Boolean(initialRoute?.flipped);
  let backPage = Math.max(0, (Number(initialRoute?.page) || 1) - 1);
  let backPagesCount = 1;
  let animateTurnNext = false;

  function emitRoute(push = false) {
    onRouteChange?.({
      view: 'badge',
      flipped,
      page: flipped ? backPage + 1 : 1,
    }, { push });
  }

  function renderLinksListHtml(links, isZh, twoCol = false) {
    const langKey = isZh ? 'zh' : 'en';
    return `
      <ul class="v7-badge-links${twoCol ? ' is-two-col' : ''}">
        ${links.map((lk) => {
          const href = (isZh && lk.urlZh) ? lk.urlZh : lk.url;
          const text = lk.label[langKey];
          return `
            <li class="v7-badge-link-item">
              <a class="v7-badge-ink-link" href="${escapeHtml(href)}"${lk.external ? ' target="_blank" rel="noopener"' : ''}>
                ${escapeHtml(text)}
              </a>
            </li>
          `;
        }).join('')}
      </ul>
    `;
  }

  function renderBrassFlipButton(id, label) {
    return `
      <button type="button" class="v7-hud-medallion v7-badge-flip-medallion" id="${escapeHtml(id)}" aria-label="${escapeHtml(label)}">
        <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4.5 10.5c1.1-3.6 4.4-5.8 8.3-5.3 2.5.3 4.5 1.7 5.7 3.8"/>
          <path d="M18.8 5.2v4.1h-4.1"/>
          <path d="M17.5 11.5c-1.1 3.6-4.4 5.8-8.3 5.3-2.5-.3-4.5-1.7-5.7-3.8"/>
          <path d="M3.2 16.8v-4.1h4.1"/>
        </svg>
        <span class="v7-sr-only">${escapeHtml(label)}</span>
      </button>
    `;
  }

  function render(focusSelectors = null) {
    const isZh = getLang() === 'zh';
    const langKey = isZh ? 'zh' : 'en';
    const badge = data.personalBadge || {};
    const front = badge.front || {};
    const back = badge.back || {};
    const layoutMode = getStationLayoutMode();
    const artUrl = (layoutMode === 'portrait' && station.artPortrait)
      ? station.artPortrait
      : (layoutMode === 'square' && station.artSquare)
        ? station.artSquare
        : station.art;

    const frameClass = layoutMode === 'portrait'
      ? 'v7-portrait-lock-frame v7-badge-portrait-frame'
      : layoutMode === 'square'
        ? 'v7-square-lock-frame v7-badge-square-frame'
        : 'v7-art-lock-frame v7-badge-art-frame';
    const sceneModeClass = layoutMode === 'portrait'
      ? ' is-portrait-art'
      : layoutMode === 'square'
        ? ' is-square-art'
        : '';
    const turnAnimClass = (animateTurnNext && !reducedMotion) ? ' is-turning' : '';
    animateTurnNext = false;

    if (!flipped) {
      const mainName = front.name?.[langKey] || (isZh ? '侯煜欣' : 'Yuxin Hou');
      const altName = front.altName?.[langKey] || (isZh ? 'Yuxin Hou' : '侯煜欣');
      const altLang = isZh ? 'en' : 'zh-CN';
      const roleStr = front.role?.[langKey] || '';
      const nowLines = String(front.now?.[langKey] || '').split('\n').map((s) => s.trim()).filter(Boolean);
      const portraitSrc = badge.portrait || '/assets/portrait.jpg';

      const renderDotBreakableClauseHtml = (rawLine, cls = '') => {
        const sepIdx = rawLine.indexOf(' · ');
        if (sepIdx > 0) {
          const partA = rawLine.slice(0, sepIdx).trim();
          const partB = rawLine.slice(sepIdx + 3).trim();
          const clsAttr = cls ? ` class="${cls}"` : '';
          return `<span${clsAttr} data-dot-breakable><span class="v7-dot-clause-a">${escapeHtml(partA)}</span><span class="v7-dot-sep"> · </span><span class="v7-dot-clause-b">${escapeHtml(partB)}</span></span>`;
        }
        return cls
          ? `<span class="${cls}">${renderNoOrphanTitleHtml(rawLine, escapeHtml)}</span>`
          : renderNoOrphanTitleHtml(rawLine, escapeHtml);
      };

      mountEl.innerHTML = `
        <div class="v7-object-scene v7-badge-scene${sceneModeClass}" data-station="badge" data-badge-face="front">
          ${renderPaperCornerBack(station.returnLabel[langKey])}
          <div class="${frameClass}${turnAnimClass}" style="background-image:url('${escapeHtml(artUrl)}')">
            <div class="v7-badge-holder-hit" id="v7-badge-holder-hit" aria-hidden="true"></div>
            <article class="v7-badge-card-mount is-front" id="v7-badge-card" aria-label="${escapeHtml(station.title[langKey])}">
              <div class="v7-badge-front-body" id="v7-badge-front-surface">
                <div class="v7-badge-photo-frame v7-badge-passepartout">
                  <img src="${escapeHtml(portraitSrc)}" alt="${escapeHtml(isZh ? '侯煜欣头像' : 'Portrait of Yuxin Hou')}" />
                </div>
                <h2 class="v7-badge-name">${escapeHtml(mainName)} <span class="v7-badge-alt-name" lang="${altLang}">${escapeHtml(altName)}</span></h2>
                <p class="v7-badge-role">${renderDotBreakableClauseHtml(roleStr)}</p>
                <span class="v7-badge-quiet-rule" aria-hidden="true"></span>
                <p class="v7-badge-now-place">
                  ${nowLines.map((ln, idx) => {
                    if (idx === 0) return `<strong class="v7-badge-now-inst">${renderNoOrphanTitleHtml(ln, escapeHtml)}</strong>`;
                    return renderDotBreakableClauseHtml(ln, 'v7-badge-now-role');
                  }).join('<br/>')}
                </p>
              </div>
            </article>
            ${renderBrassFlipButton('v7-badge-to-back', isZh ? '翻到工牌背面' : 'Turn badge to back')}
          </div>
        </div>
      `;

      // Whenever a "clauseA · clauseB" line wraps onto two lines (e.g. phone 390x844),
      // break cleanly at the dot and drop the visible dot so "Peking University" never tears
      // and no line ever starts or ends with "·".
      mountEl.querySelectorAll('[data-dot-breakable]').forEach((wrapEl) => {
        const aEl = wrapEl.querySelector('.v7-dot-clause-a');
        const bEl = wrapEl.querySelector('.v7-dot-clause-b');
        const sepEl = wrapEl.querySelector('.v7-dot-sep');
        if (!aEl || !bEl || !sepEl) return;
        const aRects = aEl.getClientRects();
        const bRects = bEl.getClientRects();
        const wrapped = aRects.length > 1
          || bRects.length > 1
          || (aRects[0] && bRects[0] && Math.abs(bRects[0].top - aRects[0].top) > 4);
        if (wrapped) {
          sepEl.replaceWith(document.createElement('br'));
        }
      });
      backPagesCount = 1;
    } else {
      const introText = (back.intro?.[langKey] || '').trim();
      const links = Array.isArray(back.links) ? back.links : [];

      mountEl.innerHTML = `
        <div class="v7-object-scene v7-badge-scene${sceneModeClass}" data-station="badge" data-badge-face="back">
          ${renderPaperCornerBack(station.returnLabel[langKey])}
          <div class="${frameClass}${turnAnimClass} is-back-frame" style="background-image:url('${escapeHtml(artUrl)}')">
            <div class="v7-badge-holder-hit" id="v7-badge-holder-hit" aria-hidden="true"></div>
            <article class="v7-badge-card-mount is-back" id="v7-badge-card" aria-label="${escapeHtml(station.title[langKey])}">
              <div class="v7-badge-back-body" id="v7-badge-back-body"></div>
              <footer class="v7-badge-foot is-back-foot" id="v7-badge-back-foot" hidden></footer>
            </article>
            ${renderBrassFlipButton('v7-badge-to-front', isZh ? '翻回工牌正面' : 'Turn badge to front')}
          </div>
        </div>
      `;

      const bodyEl = mountEl.querySelector('#v7-badge-back-body');
      const footEl = mountEl.querySelector('#v7-badge-back-foot');

      // 1. Try single calm vertical column first
      bodyEl.innerHTML = `
        ${introText ? `<p class="v7-badge-prose">${escapeHtml(introText)}</p>` : ''}
        ${renderLinksListHtml(links, isZh, false)}
      `;

      if (bodyEl.scrollHeight <= bodyEl.clientHeight + 1) {
        backPagesCount = 1;
        backPage = 0;
        footEl.hidden = true;
      } else {
        // 2. Try calm 2-column list preserving 1..7 order on medium/phone cards
        bodyEl.innerHTML = `
          ${introText ? `<p class="v7-badge-prose">${escapeHtml(introText)}</p>` : ''}
          ${renderLinksListHtml(links, isZh, true)}
        `;
        if (bodyEl.scrollHeight <= bodyEl.clientHeight + 1) {
          backPagesCount = 1;
          backPage = 0;
          footEl.hidden = true;
        } else {
          // 3. Ultra-short viewport fallback: live DOM-measured leaves
          footEl.hidden = false;
          footEl.innerHTML = `
            ${renderInkTurnArrow(-1, 'v7-badge-probe-l', 'prev')}
            <span class="v7-album-folio">1 / 2</span>
            ${renderInkTurnArrow(1, 'v7-badge-probe-r', 'next')}
          `;
          const introLeaves = introText
            ? paginateProseByDomMeasurement(introText, (sample) => {
                bodyEl.innerHTML = `<p class="v7-badge-prose">${escapeHtml(sample)}</p>`;
                return bodyEl.scrollHeight <= bodyEl.clientHeight + 1;
              })
            : [];
          const linkPages = [];
          let cursor = 0;
          while (cursor < links.length) {
            let end = cursor + 1;
            while (end <= links.length) {
              bodyEl.innerHTML = renderLinksListHtml(links.slice(cursor, end), isZh, true);
              if (bodyEl.scrollHeight > bodyEl.clientHeight + 1) break;
              end++;
            }
            const safeEnd = Math.max(cursor + 1, end - 1);
            linkPages.push(links.slice(cursor, safeEnd));
            cursor = safeEnd;
          }
          const pages = [
            ...introLeaves.map((txt) => `<p class="v7-badge-prose">${escapeHtml(txt)}</p>`),
            ...linkPages.map((slice) => renderLinksListHtml(slice, isZh, true)),
          ];
          backPagesCount = Math.max(1, pages.length);
          if (backPage >= backPagesCount) backPage = backPagesCount - 1;
          if (backPage < 0) backPage = 0;
          bodyEl.innerHTML = pages[backPage] || '';

          const leftBtn = backPage > 0
            ? renderInkTurnArrow(-1, 'v7-badge-back-prev', isZh ? '上一页' : 'Previous page')
            : '<span></span>';
          const rightBtn = backPage < backPagesCount - 1
            ? renderInkTurnArrow(1, 'v7-badge-back-next', isZh ? '下一页' : 'Next page')
            : '<span></span>';
          footEl.innerHTML = `
            ${leftBtn}
            <span class="v7-album-folio">${backPage + 1} / ${backPagesCount}</span>
            ${rightBtn}
          `;
        }
      }
    }

    const exitBadge = () => {
      sfx.playPageTurn(0.95);
      onExit();
    };
    mountEl.querySelector('#v7-station-back').addEventListener('click', exitBadge, { signal });
    wireBackdropDismiss(mountEl, exitBadge, signal);

    const flipToBack = (focusAfter = false) => {
      flipped = true;
      backPage = 0;
      animateTurnNext = true;
      sfx.playPageTurn(1.08);
      render(focusAfter ? ['#v7-badge-to-front'] : null);
      emitRoute(false);
    };

    const flipToFront = (focusAfter = false) => {
      flipped = false;
      backPage = 0;
      animateTurnNext = true;
      sfx.playPageTurn(0.96);
      render(focusAfter ? ['#v7-badge-to-back'] : null);
      emitRoute(false);
    };

    const toggleBadgeSurface = (e) => {
      if (e.target.closest('a, button')) return;
      if (window.getSelection?.()?.toString()) return;
      e.stopPropagation();
      if (flipped) flipToFront(false);
      else flipToBack(false);
    };

    mountEl.querySelector('#v7-badge-holder-hit')?.addEventListener('click', toggleBadgeSurface, { signal });
    mountEl.querySelector('#v7-badge-card')?.addEventListener('click', toggleBadgeSurface, { signal });

    mountEl.querySelector('#v7-badge-to-back')?.addEventListener('click', (e) => {
      e.stopPropagation();
      flipToBack(true);
    }, { signal });

    mountEl.querySelector('#v7-badge-to-front')?.addEventListener('click', (e) => {
      e.stopPropagation();
      flipToFront(true);
    }, { signal });

    mountEl.querySelector('#v7-badge-back-prev')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (backPage > 0) {
        backPage--;
        sfx.playPageTurn();
        render(['#v7-badge-back-prev', '#v7-badge-back-next', '#v7-badge-to-front']);
        emitRoute(false);
      }
    }, { signal });

    mountEl.querySelector('#v7-badge-back-next')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (backPage < backPagesCount - 1) {
        backPage++;
        sfx.playPageTurn();
        render(['#v7-badge-back-next', '#v7-badge-back-prev', '#v7-badge-to-front']);
        emitRoute(false);
      }
    }, { signal });

    if (focusSelectors) {
      focusFirstMatch(mountEl, focusSelectors);
    }
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') {
      if (!flipped) {
        e.preventDefault();
        flipped = true;
        backPage = 0;
        sfx.playPageTurn(1.08);
        render(['#v7-badge-to-front', '#v7-badge-back-next']);
        emitRoute(false);
      } else if (backPage < backPagesCount - 1) {
        e.preventDefault();
        backPage++;
        sfx.playPageTurn();
        render(['#v7-badge-back-next', '#v7-badge-back-prev', '#v7-badge-to-front']);
        emitRoute(false);
      }
    } else if (e.key === 'ArrowLeft') {
      if (flipped && backPage > 0) {
        e.preventDefault();
        backPage--;
        sfx.playPageTurn();
        render(['#v7-badge-back-prev', '#v7-badge-to-front']);
        emitRoute(false);
      } else if (flipped) {
        e.preventDefault();
        flipped = false;
        backPage = 0;
        sfx.playPageTurn(0.96);
        render(['#v7-badge-to-back']);
        emitRoute(false);
      }
    }
  }, { signal });

  installViewportReflow(signal, () => render());
  mountEl.addEventListener('v7:lang', () => render(), { signal });
  sfx.playPageTurn(1.04);
  render();

  return {
    applyRoute(rt) {
      flipped = Boolean(rt?.flipped);
      backPage = Math.max(0, (Number(rt?.page) || 1) - 1);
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
    if (key === 'play') return '开始玩';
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
  let summaryPage = 0;
  let sidebarPagesCache = [];
  let summaryPagesCache = [''];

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
    const projTitleHtml = renderNoOrphanTitleHtml(projTitleRaw, escapeHtml);

    const isCompactCrt = isPortrait || window.innerHeight <= 600 || window.innerWidth < 900;
    const detailHtml = selected ? `
      <div class="v7-os-detail" id="v7-os-detail">
        <div class="v7-os-record-head">
          <strong class="v7-os-proj-title">${projTitleHtml}</strong>
          <span class="v7-os-badge">${escapeHtml(selected.date)}</span>
        </div>
        <p class="v7-os-proj-summary" id="v7-os-proj-summary">${escapeHtml(selected.summary[langKey])}</p>
        <div class="v7-os-list-pager v7-os-sum-pager" id="v7-os-sum-pager" hidden></div>
      </div>
    ` : '';

    const linksRowHtml = selected ? `
      <div class="v7-os-links" id="v7-os-links">
        <a href="${escapeHtml(isZh ? selected.urlZh : selected.url)}">${isZh ? (isCompactCrt ? '详情' : '项目详述') : (isCompactCrt ? 'Page' : 'Project Page')}</a>
        ${(selected.externalLinks || []).map((lk) => `
          <a href="${escapeHtml((isZh && lk.urlZh) ? lk.urlZh : lk.url)}" target="_blank" rel="noopener">${escapeHtml(localizeProjectLinkLabel(lk.label, isZh, isCompactCrt))}</a>
        `).join('')}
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
            <div class="v7-os-split" id="v7-os-split">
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
            ${linksRowHtml}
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
    const sidebarEl = mountEl.querySelector('#v7-os-sidebar');
    const detailEl = mountEl.querySelector('#v7-os-detail');
    const fileListEl = mountEl.querySelector('#v7-os-file-list');
    const pagerEl = mountEl.querySelector('#v7-os-list-pager');
    const summaryEl = mountEl.querySelector('#v7-os-proj-summary');
    const sumPagerEl = mountEl.querySelector('#v7-os-sum-pager');

    // Pack sidebar independently against sidebarEl.clientHeight so detail text height never distorts sidebar packing
    pagerEl.hidden = true;
    fileListEl.innerHTML = renderSidebarRowsHtml(items, selected?.slug, isZh);
    if (sidebarEl.scrollHeight <= sidebarEl.clientHeight + 1) {
      sidebarPagesCache = [items];
    } else {
      pagerEl.hidden = false;
      const packed = [];
      let idx = 0;
      while (idx < items.length) {
        let end = idx + 1;
        while (end <= items.length) {
          fileListEl.innerHTML = renderSidebarRowsHtml(items.slice(idx, end), selected?.slug, isZh);
          if (sidebarEl.scrollHeight > sidebarEl.clientHeight + 1) {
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

    // Measure project summary inside detailEl: either the whole summary fits, or it pages cleanly with <- 1/N ->!
    if (summaryEl && detailEl && sumPagerEl) {
      const recordHeadEl = mountEl.querySelector('.v7-os-record-head');
      const fullSum = selected?.summary?.[langKey] || '';
      if (recordHeadEl) recordHeadEl.hidden = false;
      sumPagerEl.hidden = true;
      summaryEl.textContent = fullSum;
      if (detailEl.scrollHeight <= detailEl.clientHeight + 1) {
        summaryPagesCache = [fullSum];
        summaryPage = 0;
      } else {
        sumPagerEl.hidden = false;
        sumPagerEl.innerHTML = `
          <button type="button" class="v7-os-pager-btn" id="v7-os-sum-probe-l"><span aria-hidden="true">&lt;-</span><span class="v7-sr-only">prev</span></button>
          <span class="v7-os-pager-num">1/2</span>
          <button type="button" class="v7-os-pager-btn" id="v7-os-sum-probe-r"><span aria-hidden="true">-&gt;</span><span class="v7-sr-only">next</span></button>
        `;
        summaryPagesCache = paginateProseByDomMeasurement(fullSum, (sample, pIdx) => {
          if (recordHeadEl) recordHeadEl.hidden = pIdx > 0;
          summaryEl.textContent = sample;
          return detailEl.scrollHeight <= detailEl.clientHeight + 1;
        });
        if (summaryPage >= summaryPagesCache.length) summaryPage = summaryPagesCache.length - 1;
        if (summaryPage < 0) summaryPage = 0;
        if (recordHeadEl) recordHeadEl.hidden = summaryPage > 0;
        summaryEl.textContent = summaryPagesCache[summaryPage] ?? '';
        if (summaryPagesCache.length <= 1) {
          sumPagerEl.hidden = true;
        } else {
          sumPagerEl.innerHTML = `
            ${summaryPage > 0
              ? `<button type="button" class="v7-os-pager-btn" id="v7-os-sum-prev"><span aria-hidden="true">&lt;-</span><span class="v7-sr-only">${isZh ? '上一页简介' : 'Previous description page'}</span></button>`
              : '<span></span>'}
            <span class="v7-os-pager-num">${summaryPage + 1} / ${summaryPagesCache.length}</span>
            ${summaryPage < summaryPagesCache.length - 1
              ? `<button type="button" class="v7-os-pager-btn" id="v7-os-sum-next"><span aria-hidden="true">-&gt;</span><span class="v7-sr-only">${isZh ? '下一页简介' : 'Next description page'}</span></button>`
              : '<span></span>'}
          `;
        }
      }
    }

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit(), { signal });
    wireBackdropDismiss(mountEl, onExit, signal);

    mountEl.querySelectorAll('[data-proj-grp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const gIdx = Number(btn.dataset.projGrp);
        activeGroupIdx = gIdx;
        selectedSlug = groups[activeGroupIdx]?.items?.[0]?.slug || '';
        listPage = 0;
        summaryPage = 0;
        sfx.playKeyClack();
        render([`[data-proj-grp="${gIdx}"]`], true);
        emitRoute(true);
      }, { signal });
    });

    mountEl.querySelectorAll('[data-proj-slug]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slug = btn.dataset.projSlug;
        selectedSlug = slug;
        summaryPage = 0;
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

    mountEl.querySelector('#v7-os-sum-prev')?.addEventListener('click', () => {
      if (summaryPage > 0) {
        summaryPage--;
        sfx.playKeyClack();
        render(['#v7-os-sum-prev', '#v7-os-sum-next'], false);
      }
    }, { signal });

    mountEl.querySelector('#v7-os-sum-next')?.addEventListener('click', () => {
      if (summaryPage < summaryPagesCache.length - 1) {
        summaryPage++;
        sfx.playKeyClack();
        render(['#v7-os-sum-next', '#v7-os-sum-prev'], false);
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

// ---------------------------------------------------------------------------
// 6. WORKSHOP · GAMES CORNER -> HANDHELD CONSOLE & CARTRIDGE RACK (#games, #wishes alias)
//    - 100% hand-painted console, wooden rack, physical cartridges, wooden slot lips, and lit screen.
//    - Choosing a cartridge moves it once out of its wooden rack slot and down into the console's top slot;
//      the painted screen lights up with the game's picture, title, one-line description, and Play / 开始玩.
//    - Choosing the inserted cartridge again, Back, or Escape takes it back out to the rack.
//    - Zero idle animations or rAF loops; instant end state under prefers-reduced-motion: reduce.
// ---------------------------------------------------------------------------
const GAMES_LAYOUT_METRICS = {
  desktop: {
    frameW: 1344,
    frameH: 756,
    screen: { left: 24.11, top: 40.74, width: 25.67, height: 33.73 },
    inserted: { left: 33.26, top: 31.08, width: 7.59, height: 17.59 },
    liftPct: 7.2,
    poiseTopPct: 19.2,
    slots: [
      { left: 66.07, top: 43.52, width: 7.59, height: 17.59, tier: 'back' },
      { left: 75.15, top: 43.52, width: 7.59, height: 17.59, tier: 'back' },
      { left: 67.41, top: 62.04, width: 7.59, height: 17.59, tier: 'front' },
      { left: 76.86, top: 62.04, width: 7.59, height: 17.59, tier: 'front' },
    ],
    lips: [
      { src: '/assets/lab/v7/art/games-lip-desk-back.webp', left: 66.00, top: 58.07, width: 18.01, height: 5.69, cls: 'is-rack-back' },
      { src: '/assets/lab/v7/art/games-lip-desk-front.webp', left: 67.04, top: 76.46, width: 19.12, height: 8.07, cls: 'is-rack-front' },
      { src: '/assets/lab/v7/art/games-lip-desk-slot.webp', left: 28.13, top: 36.38, width: 17.71, height: 2.91, cls: 'is-console-slot' },
    ],
  },
  square: {
    frameW: 864,
    frameH: 1152,
    screen: { left: 24.88, top: 50.78, width: 49.54, height: 34.29 },
    inserted: { left: 43.98, top: 43.49, width: 12.04, height: 11.72 },
    liftPct: 4.8,
    poiseTopPct: 35.4,
    slots: [
      { left: 20.83, top: 10.07, width: 12.04, height: 11.72, tier: 'back' },
      { left: 36.23, top: 10.07, width: 12.04, height: 11.72, tier: 'back' },
      { left: 51.74, top: 10.07, width: 12.04, height: 11.72, tier: 'back' },
      { left: 67.13, top: 10.07, width: 12.04, height: 11.72, tier: 'back' },
    ],
    lips: [
      { src: '/assets/lab/v7/art/games-lip-sq-shelf.webp', left: 19.33, top: 20.57, width: 61.34, height: 4.77, cls: 'is-rack-back' },
      { src: '/assets/lab/v7/art/games-lip-sq-slot.webp', left: 32.64, top: 47.14, width: 34.14, height: 2.43, cls: 'is-console-slot' },
    ],
  },
  portrait: {
    frameW: 756,
    frameH: 1344,
    screen: { left: 27.65, top: 61.46, width: 43.78, height: 27.01 },
    inserted: { left: 43.39, top: 56.10, width: 13.23, height: 9.67 },
    liftPct: 4.2,
    poiseTopPct: 49.4,
    slots: [
      { left: 18.78, top: 14.73, width: 13.23, height: 9.67, tier: 'back' },
      { left: 35.19, top: 14.73, width: 13.23, height: 9.67, tier: 'back' },
      { left: 51.59, top: 14.73, width: 13.23, height: 9.67, tier: 'back' },
      { left: 67.99, top: 14.73, width: 13.23, height: 9.67, tier: 'back' },
    ],
    lips: [
      { src: '/assets/lab/v7/art/games-lip-port-shelf.webp', left: 17.46, top: 23.44, width: 64.95, height: 4.17, cls: 'is-rack-back' },
      { src: '/assets/lab/v7/art/games-lip-port-slot.webp', left: 34.52, top: 59.08, width: 30.16, height: 1.64, cls: 'is-console-slot' },
    ],
  },
};

function mountGamesCorner(mountEl, { station, data, getLang, sfx, signal, onExit, initialRoute, onRouteChange, onStepBackSubView }) {
  const maxSlots = Math.min(4, Number(data.gamesRackSlots) || 4);
  const games = (Array.isArray(data.games) ? data.games : []).slice(0, maxSlots);
  const gamesBySlug = new Map(games.map((g) => [g.slug, g]));
  let activeSlug = (initialRoute?.slug && gamesBySlug.has(initialRoute.slug)) ? initialRoute.slug : null;
  let runningAnims = [];
  let animToken = 0;

  function isReducedMotion() {
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }

  function cancelRunningAnims() {
    animToken++;
    for (const a of runningAnims) {
      try { a.cancel(); } catch {}
    }
    runningAnims = [];
  }

  function emitRoute(push = true) {
    onRouteChange?.({
      view: 'games',
      slug: activeSlug,
    }, { push });
  }

  function pctBoxStyle(box) {
    return `left:${box.left}%;top:${box.top}%;width:${box.width}%;height:${box.height}%;`;
  }

  function render(focusSelectors = null) {
    cancelRunningAnims();
    const isZh = getLang() === 'zh';
    const langKey = isZh ? 'zh' : 'en';
    const layoutMode = getStationLayoutMode();
    const M = GAMES_LAYOUT_METRICS[layoutMode] || GAMES_LAYOUT_METRICS.desktop;

    const baseArt = layoutMode === 'portrait'
      ? (station.artPortrait || station.art)
      : layoutMode === 'square'
        ? (station.artSquare || station.art)
        : station.art;
    const litArt = layoutMode === 'portrait'
      ? (station.artPortraitLit || station.artLit)
      : layoutMode === 'square'
        ? (station.artSquareLit || station.artLit)
        : station.artLit;
    const cartShellArt = station.cartridgeArt || '/assets/lab/v7/art/games-cartridge.webp';

    const frameClass = layoutMode === 'portrait'
      ? 'v7-portrait-lock-frame v7-games-portrait-frame'
      : layoutMode === 'square'
        ? 'v7-square-lock-frame v7-games-square-frame'
        : 'v7-art-lock-frame v7-games-art-frame';
    const modeClass = layoutMode === 'portrait'
      ? ' is-portrait-art'
      : layoutMode === 'square'
        ? ' is-square-art'
        : '';

    const activeGame = activeSlug ? (gamesBySlug.get(activeSlug) || null) : null;
    const isLit = Boolean(activeGame);
    const backBtnLabel = isLit
      ? (isZh ? `取出《${activeGame.title.zh}》卡带` : `Take out ${activeGame.title.en} cartridge`)
      : station.returnLabel[langKey];

    const cartridgesHtml = games.map((gm, idx) => {
      const slotBox = M.slots[idx] || M.slots[0];
      const isInserted = activeGame?.slug === gm.slug;
      const posBox = isInserted ? M.inserted : slotBox;
      const tierCls = slotBox.tier === 'front' ? ' is-rack-front-tier' : ' is-rack-back-tier';
      const stateCls = isInserted ? ' is-inserted' : '';
      const labelSrc = (typeof gm.labelArt === 'string') ? gm.labelArt : (gm.labelArt?.[langKey] || gm.labelArt?.en || '');
      const ariaLabel = isInserted
        ? (isZh ? `取出《${gm.title.zh}》卡带` : `Take out ${gm.title.en} cartridge`)
        : gm.title[langKey];
      return `
        <button type="button"
          class="v7-games-cartridge-btn${tierCls}${stateCls}"
          data-game-slug="${escapeHtml(gm.slug)}"
          data-slot-idx="${idx}"
          aria-pressed="${isInserted ? 'true' : 'false'}"
          aria-label="${escapeHtml(ariaLabel)}"
          style="${pctBoxStyle(posBox)}">
          <span class="v7-games-cart-visual" aria-hidden="true">
            <img class="v7-games-cart-label" src="${escapeHtml(labelSrc)}" alt="" decoding="async">
            <img class="v7-games-cart-shell" src="${escapeHtml(cartShellArt)}" alt="" decoding="async">
          </span>
        </button>
      `;
    }).join('');

    const lipsHtml = M.lips.map((lip) => `
      <img class="v7-games-wood-lip ${lip.cls}" src="${escapeHtml(lip.src)}"
        alt="" aria-hidden="true" decoding="async" style="${pctBoxStyle(lip)}">
    `).join('');

    const screenGame = activeGame || games[0] || null;
    const screenHtml = screenGame ? `
      <article class="v7-games-screen-stage${isLit ? ' is-lit' : ''}" id="v7-games-screen-stage"
        aria-label="${escapeHtml(screenGame.title[langKey])}"
        style="${pctBoxStyle(M.screen)}"${isLit ? '' : ' hidden'}>
        <figure class="v7-games-screen-mat">
          <img class="v7-games-screen-img" src="${escapeHtml(screenGame.screenArt)}"
            alt="${escapeHtml(screenGame.screenAlt[langKey])}" width="1280" height="720" decoding="async">
        </figure>
        <div class="v7-games-screen-copy">
          <h2 class="v7-games-screen-title">${escapeHtml(screenGame.title[langKey])}</h2>
          <p class="v7-games-screen-line">${escapeHtml(screenGame.line[langKey])}</p>
          <div class="v7-games-screen-foot">
            <a class="v7-ink-link v7-games-play-link" id="v7-games-play-link"
              href="${escapeHtml(screenGame.url)}" target="_blank" rel="noopener">${escapeHtml(screenGame.playLabel[langKey])}</a>
          </div>
        </div>
      </article>
    ` : '';

    mountEl.innerHTML = `
      <div class="v7-object-scene v7-games-scene${modeClass}${isLit ? ' is-console-lit' : ''}" data-station="games">
        ${renderPaperCornerBack(backBtnLabel)}
        <div class="${frameClass}" id="v7-games-lock-frame" style="background-image:url('${escapeHtml(baseArt)}')">
          <div class="v7-games-lit-layer${isLit ? ' is-lit' : ''}" id="v7-games-lit-layer"
            aria-hidden="true" style="background-image:url('${escapeHtml(litArt)}')"></div>
          ${cartridgesHtml}
          ${lipsHtml}
          ${screenHtml}
        </div>
      </div>
    `;

    mountEl.querySelector('#v7-station-back')?.addEventListener('click', () => {
      if (activeSlug) {
        stepOutCartridgeViaUi();
      } else {
        onExit();
      }
    }, { signal });

    wireBackdropDismiss(mountEl, onExit, signal);

    mountEl.querySelectorAll('.v7-games-cartridge-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slug = btn.dataset.gameSlug;
        if (!slug || !gamesBySlug.has(slug)) return;
        if (activeSlug === slug) {
          stepOutCartridgeViaUi();
        } else {
          insertCartridge(slug, { pushRoute: true });
        }
      }, { signal });
    });

    if (focusSelectors) {
      focusFirstMatch(mountEl, focusSelectors);
    }
  }

  function populateScreenContent(gm) {
    const isZh = getLang() === 'zh';
    const langKey = isZh ? 'zh' : 'en';
    const stage = mountEl.querySelector('#v7-games-screen-stage');
    if (!stage || !gm) return stage;
    stage.setAttribute('aria-label', gm.title[langKey]);
    const img = stage.querySelector('.v7-games-screen-img');
    if (img) {
      img.src = gm.screenArt;
      img.alt = gm.screenAlt[langKey];
    }
    const tEl = stage.querySelector('.v7-games-screen-title');
    if (tEl) tEl.textContent = gm.title[langKey];
    const lEl = stage.querySelector('.v7-games-screen-line');
    if (lEl) lEl.textContent = gm.line[langKey];
    const aEl = stage.querySelector('#v7-games-play-link');
    if (aEl) {
      aEl.href = gm.url;
      aEl.textContent = gm.playLabel[langKey];
    }
    return stage;
  }

  function insertCartridge(slug, { pushRoute = true } = {}) {
    const gm = gamesBySlug.get(slug);
    if (!gm) return;
    const prevSlug = activeSlug;
    activeSlug = slug;
    if (pushRoute) emitRoute(true);

    if (isReducedMotion() || prevSlug) {
      sfx.playSwitchSnap?.();
      render(['#v7-games-play-link']);
      return;
    }

    const layoutMode = getStationLayoutMode();
    const M = GAMES_LAYOUT_METRICS[layoutMode] || GAMES_LAYOUT_METRICS.desktop;
    const frameEl = mountEl.querySelector('#v7-games-lock-frame');
    const btn = mountEl.querySelector(`.v7-games-cartridge-btn[data-game-slug="${CSS.escape(slug)}"]`);
    const visualEl = btn?.querySelector('.v7-games-cart-visual');
    const litEl = mountEl.querySelector('#v7-games-lit-layer');
    const stageEl = populateScreenContent(gm);
    if (!frameEl || !btn || !visualEl || !litEl || !stageEl) {
      render(['#v7-games-play-link']);
      return;
    }

    cancelRunningAnims();
    const token = animToken;
    const idx = Number(btn.dataset.slotIdx) || 0;
    const slotBox = M.slots[idx] || M.slots[0];
    const fw = frameEl.clientWidth || M.frameW;
    const fh = frameEl.clientHeight || M.frameH;

    const dx = ((M.inserted.left - slotBox.left) / 100) * fw;
    const dy = ((M.inserted.top - slotBox.top) / 100) * fh;
    const liftY = -((M.liftPct / 100) * fh);
    const poiseY = ((M.poiseTopPct - slotBox.top) / 100) * fh;

    btn.classList.add('is-animating');
    stageEl.hidden = false;
    stageEl.style.opacity = '0';
    litEl.style.opacity = '0';

    const dur = 640;
    const moveAnim = btn.animate([
      { transform: 'translate(0px, 0px)', offset: 0, easing: 'cubic-bezier(0.22, 0.85, 0.36, 1)' },
      { transform: `translate(0px, ${liftY.toFixed(1)}px)`, offset: 0.26, easing: 'cubic-bezier(0.42, 0, 0.24, 1)' },
      { transform: `translate(${dx.toFixed(1)}px, ${poiseY.toFixed(1)}px)`, offset: 0.68, easing: 'cubic-bezier(0.22, 0.9, 0.3, 1)' },
      { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`, offset: 1 },
    ], { duration: dur, fill: 'forwards' });

    const clipAnim = visualEl.animate([
      { clipPath: 'inset(0% 0% 0% 0%)', offset: 0 },
      { clipPath: 'inset(0% 0% 0% 0%)', offset: 0.68, easing: 'cubic-bezier(0.22, 0.9, 0.3, 1)' },
      { clipPath: 'inset(0% 0% 66% 0%)', offset: 1 },
    ], { duration: dur, fill: 'forwards' });

    const litAnim = litEl.animate([
      { opacity: 0, offset: 0 },
      { opacity: 0, offset: 0.74 },
      { opacity: 1, offset: 1 },
    ], { duration: dur, fill: 'forwards' });

    const screenAnim = stageEl.animate([
      { opacity: 0, offset: 0 },
      { opacity: 0, offset: 0.78 },
      { opacity: 1, offset: 1 },
    ], { duration: dur, fill: 'forwards' });

    runningAnims = [moveAnim, clipAnim, litAnim, screenAnim];
    sfx.playSwitchSnap?.();

    moveAnim.onfinish = () => {
      if (token !== animToken || signal?.aborted) return;
      render(['#v7-games-play-link']);
    };
  }

  function ejectCartridge({ pushRoute = true } = {}) {
    if (!activeSlug) return false;
    const prevSlug = activeSlug;
    activeSlug = null;
    if (pushRoute) emitRoute(true);

    const focusSel = [`.v7-games-cartridge-btn[data-game-slug="${CSS.escape(prevSlug)}"]`];
    if (isReducedMotion()) {
      sfx.playSwitchSnap?.();
      render(focusSel);
      return true;
    }

    const layoutMode = getStationLayoutMode();
    const M = GAMES_LAYOUT_METRICS[layoutMode] || GAMES_LAYOUT_METRICS.desktop;
    const frameEl = mountEl.querySelector('#v7-games-lock-frame');
    const btn = mountEl.querySelector(`.v7-games-cartridge-btn[data-game-slug="${CSS.escape(prevSlug)}"]`);
    const visualEl = btn?.querySelector('.v7-games-cart-visual');
    const litEl = mountEl.querySelector('#v7-games-lit-layer');
    const stageEl = mountEl.querySelector('#v7-games-screen-stage');
    if (!frameEl || !btn || !visualEl || !litEl) {
      render(focusSel);
      return true;
    }

    cancelRunningAnims();
    const token = animToken;
    const idx = Number(btn.dataset.slotIdx) || 0;
    const slotBox = M.slots[idx] || M.slots[0];
    const fw = frameEl.clientWidth || M.frameW;
    const fh = frameEl.clientHeight || M.frameH;

    // Button is currently positioned at M.inserted; translate back to slotBox!
    const dx = ((slotBox.left - M.inserted.left) / 100) * fw;
    const dy = ((slotBox.top - M.inserted.top) / 100) * fh;
    const poiseFromInsY = ((M.poiseTopPct - M.inserted.top) / 100) * fh;
    const liftAtRackY = dy - ((M.liftPct / 100) * fh);

    btn.classList.remove('is-inserted');
    btn.classList.add('is-animating');
    if (stageEl) stageEl.hidden = true;
    litEl.classList.remove('is-lit');
    litEl.style.opacity = '0';

    const dur = 480;
    const moveAnim = btn.animate([
      { transform: 'translate(0px, 0px)', offset: 0, easing: 'cubic-bezier(0.22, 0.85, 0.36, 1)' },
      { transform: `translate(0px, ${poiseFromInsY.toFixed(1)}px)`, offset: 0.28, easing: 'cubic-bezier(0.42, 0, 0.24, 1)' },
      { transform: `translate(${dx.toFixed(1)}px, ${liftAtRackY.toFixed(1)}px)`, offset: 0.74, easing: 'cubic-bezier(0.22, 0.9, 0.3, 1)' },
      { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`, offset: 1 },
    ], { duration: dur, fill: 'forwards' });

    const clipAnim = visualEl.animate([
      { clipPath: 'inset(0% 0% 66% 0%)', offset: 0, easing: 'cubic-bezier(0.22, 0.85, 0.36, 1)' },
      { clipPath: 'inset(0% 0% 0% 0%)', offset: 0.28 },
      { clipPath: 'inset(0% 0% 0% 0%)', offset: 1 },
    ], { duration: dur, fill: 'forwards' });

    runningAnims = [moveAnim, clipAnim];
    sfx.playSwitchSnap?.();

    moveAnim.onfinish = () => {
      if (token !== animToken || signal?.aborted) return;
      render(focusSel);
    };
    return true;
  }

  function stepOutCartridgeViaUi() {
    if (!activeSlug) return false;
    if (onStepBackSubView) {
      const handledByHistory = onStepBackSubView({ view: 'games', slug: null });
      if (handledByHistory) return true;
    }
    return ejectCartridge({ pushRoute: true });
  }

  let lastLayoutMode = getStationLayoutMode();
  window.addEventListener('resize', () => {
    const nowMode = getStationLayoutMode();
    if (nowMode !== lastLayoutMode) {
      lastLayoutMode = nowMode;
      render();
    }
  }, { signal });

  mountEl.addEventListener('v7:lang', () => {
    const activeId = document.activeElement?.id;
    const activeCartSlug = document.activeElement?.dataset?.gameSlug;
    const focusRestore = activeId === 'v7-games-play-link'
      ? ['#v7-games-play-link']
      : activeCartSlug
        ? [`.v7-games-cartridge-btn[data-game-slug="${CSS.escape(activeCartSlug)}"]`]
        : null;
    render(focusRestore);
  }, { signal });

  // Warm screenArt images quietly right after mount so first insertion never waits on network
  for (const gm of games) {
    if (gm.screenArt) {
      const pre = new Image();
      pre.src = gm.screenArt;
    }
  }

  sfx.playPageTurn(1.02);
  render();

  return {
    applyRoute(rt) {
      const nextSlug = (rt?.slug && gamesBySlug.has(rt.slug)) ? rt.slug : null;
      if (nextSlug === activeSlug) return;
      if (nextSlug && !activeSlug) {
        insertCartridge(nextSlug, { pushRoute: false });
      } else if (!nextSlug && activeSlug) {
        ejectCartridge({ pushRoute: false });
      } else {
        activeSlug = nextSlug;
        render(activeSlug ? ['#v7-games-play-link'] : null);
      }
    },
    handleBack() {
      if (activeSlug) {
        return stepOutCartridgeViaUi();
      }
      return false;
    },
    destroy() {
      cancelRunningAnims();
    },
  };
}
