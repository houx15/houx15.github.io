// In-World Direct-Object Close-Up Stations for Room 1 (The Study) & Room 2 (Workshop)
// - Every station renders sharp, readable iron-gall sepia ink directly onto its dedicated hand-painted gouache object.
// - Live DOM-measured pagination (zero fixed character guesses, zero internal scrollbars, zero cut-off text,
//   links and ink turn arrows always in their own reserved footer room across all window heights and orientations).
// - Full URL route state (#desk, #desk/<slug>, #papers/<drawer>/<id>/p/<n>, #album/<n>, #notes/<slug>/p/<n>,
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
      const openingBlocks = Array.isArray(art.openingBlocks?.[langKey]) && art.openingBlocks[langKey].length > 0
        ? art.openingBlocks[langKey]
        : paras.map((text) => ({ kind: 'p', text }));
      const srcLinks = Array.isArray(art.sourceLinks?.[langKey]) ? art.sourceLinks[langKey] : [];
      const srcLinksLead = Boolean(
        typeof art.sourceLinksLead === 'object' ? art.sourceLinksLead?.[langKey] : art.sourceLinksLead
      );
      const fullUrl = art.url[langKey];

      mountEl.innerHTML = wrapScene(`
        <article class="v7-articles-sheet is-excerpt" aria-label="${escapeHtml(art.title[langKey])}">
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
            `${window.location.pathname}${window.location.search}#desk?line=${encodeURIComponent(slug)}`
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
          window.history.state,
          '',
          `${window.location.pathname}${window.location.search}#desk?line=${encodeURIComponent(art.slug)}`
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

  function buildContinuousStream(rawPages, isZh, compactPortrait) {
    const langKey = isZh ? 'zh' : 'en';
    const stream = [];
    rawPages.forEach((sec, secIdx) => {
      if (secIdx === 0 && sec.heading) {
        stream.push({ kind: 'mainHead', heading: sec.heading, sub: sec.sub || null });
      } else if (sec.heading) {
        stream.push({ kind: 'secHead', heading: sec.heading });
      }
      if (sec.portrait) {
        const capRaw = sec.portraitCaption ? sec.portraitCaption[langKey] : '';
        const capHtml = capRaw ? renderNoOrphanTitleHtml(capRaw, escapeHtml) : '';
        stream.push({
          kind: 'portrait',
          html: `
            <figure class="v7-album-photo-mount${compactPortrait ? ' is-compact' : ''}">
              <div class="v7-photo-corners-frame">
                <img src="${escapeHtml(sec.portrait)}" alt="${escapeHtml(isZh ? '侯煜欣头像' : 'Portrait of Yuxin Hou')}" />
              </div>
              ${capHtml ? `<figcaption>${capHtml}</figcaption>` : ''}
            </figure>
          `,
        });
      }
      for (const p of (sec.paragraphs?.[langKey] || [])) {
        if (p && p.trim()) stream.push({ kind: 'para', text: p.trim() });
      }
      for (const en of (sec.entries || [])) {
        stream.push({
          kind: 'entry',
          periodStr: en.period[langKey],
          titleStr: en.title[langKey],
          detailText: (en.detail?.[langKey] || '').trim(),
        });
      }
      const secLinks = sec.links || [];
      if (sec.id === 'album-p2-intro-cv' && secLinks.length > 1) {
        stream.push({
          kind: 'linkGroup',
          itemsHtml: secLinks.map((lk) => {
            const href = (isZh && lk.urlZh) ? lk.urlZh : lk.url;
            return `
              <li>
                <a class="v7-album-ink-link" href="${escapeHtml(href)}"${lk.external ? ' target="_blank" rel="noopener"' : ''}>
                  ${escapeHtml(lk.label[langKey])}
                </a>
              </li>
            `;
          }),
        });
      } else {
        for (const lk of secLinks) {
          const href = (isZh && lk.urlZh) ? lk.urlZh : lk.url;
          stream.push({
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
      }
    });
    return stream;
  }

  function renderStreamBlocksHtml(sliceBlocks, isZh) {
    const langKey = isZh ? 'zh' : 'en';
    const parts = [];
    let i = 0;
    while (i < sliceBlocks.length) {
      const b = sliceBlocks[i];
      if (b.kind === 'mainHead') {
        const hRaw = b.heading[langKey];
        parts.push(`<h2 class="v7-album-heading">${renderNoOrphanTitleHtml(hRaw, escapeHtml)}</h2>`);
        if (b.sub) {
          const sRaw = b.sub[langKey];
          parts.push(`<p class="v7-album-sub">${renderNoOrphanTitleHtml(sRaw, escapeHtml)}</p>`);
        }
        i++;
      } else if (b.kind === 'secHead') {
        const hRaw = b.heading[langKey];
        parts.push(`<h3 class="v7-album-heading is-sec-head">${renderNoOrphanTitleHtml(hRaw, escapeHtml)}</h3>`);
        i++;
      } else if (b.kind === 'entry' || b.kind === 'entryCont') {
        const entryGroup = [];
        while (i < sliceBlocks.length && (sliceBlocks[i].kind === 'entry' || sliceBlocks[i].kind === 'entryCont')) {
          const eb = sliceBlocks[i];
          if (eb.kind === 'entry') {
            entryGroup.push(`
              <div class="v7-album-record-item">
                <dt>
                  <span class="v7-album-period">${escapeHtml(eb.periodStr)}</span>
                  <strong>${escapeHtml(eb.titleStr)}</strong>
                </dt>
                ${eb.detailText ? `<dd>${escapeHtml(eb.detailText)}</dd>` : ''}
              </div>
            `);
          } else {
            entryGroup.push(`
              <div class="v7-album-record-item is-cont">
                <dd>${escapeHtml(eb.detailText)}</dd>
              </div>
            `);
          }
          i++;
        }
        parts.push(`<dl class="v7-album-records">${entryGroup.join('')}</dl>`);
      } else if (b.kind === 'link' || b.kind === 'linkGroup') {
        const linkGroup = [];
        while (i < sliceBlocks.length && (sliceBlocks[i].kind === 'link' || sliceBlocks[i].kind === 'linkGroup')) {
          if (sliceBlocks[i].kind === 'linkGroup') {
            linkGroup.push(...sliceBlocks[i].itemsHtml);
          } else {
            linkGroup.push(sliceBlocks[i].html);
          }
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

  function joinSliceTrim(tokens, start, end) {
    let s = start;
    let e = end;
    while (s < e && (tokens[s] === ' ' || tokens[s] === '\n' || tokens[s] === '\n\n')) s++;
    while (e > s && (tokens[e - 1] === ' ' || tokens[e - 1] === '\n' || tokens[e - 1] === '\n\n')) e--;
    return s < e ? tokens.slice(s, e).join('') : '';
  }

  function packMeasuredLeaves(rawPages, measureBodyEl, isZh, compactPortrait) {
    const queue = buildContinuousStream(rawPages, isZh, compactPortrait);
    const leaves = [];
    let cur = [];

    const fitsLeaf = (blocks, isFirstLeaf) => {
      measureBodyEl.className = `v7-album-leaf-body${compactPortrait && isFirstLeaf ? ' is-merged-intro' : ''}`;
      measureBodyEl.innerHTML = renderStreamBlocksHtml(blocks, isZh);
      return measureBodyEl.scrollHeight <= measureBodyEl.clientHeight + 1;
    };

    const closeCurrentLeaf = () => {
      if (cur.length === 0) return;
      const isFirstLeaf = leaves.length === 0;
      measureBodyEl.className = `v7-album-leaf-body${compactPortrait && isFirstLeaf ? ' is-merged-intro' : ''}`;
      measureBodyEl.innerHTML = renderStreamBlocksHtml(cur, isZh);
      const bodyRect = measureBodyEl.getBoundingClientRect();
      let maxBot = bodyRect.top;
      for (const ch of measureBodyEl.children) {
        const b = ch.getBoundingClientRect().bottom;
        if (b > maxBot) maxBot = b;
      }
      const freePx = Math.max(0, bodyRect.bottom - maxBot);
      const itemCount = measureBodyEl.querySelectorAll('p, .v7-album-record-item, li, figure').length;
      const feather = (cur.length >= 2 || itemCount >= 2) && freePx > 24 && freePx < 165;
      leaves.push({
        compactPortrait: Boolean(compactPortrait && isFirstLeaf),
        feather,
        html: renderStreamBlocksHtml(cur, isZh),
      });
      cur = [];
    };

    const splitTokensIntoCurrentLeaf = (fullText, makeBlock) => {
      const tokens = tokenizeFlowTokens(fullText);
      if (tokens.length === 0) return false;
      const isFirstLeaf = leaves.length === 0;
      let firstEnd = 1;
      while (firstEnd < tokens.length && !joinSliceTrim(tokens, 0, firstEnd)) firstEnd++;
      const firstStr = joinSliceTrim(tokens, 0, firstEnd);
      if (!firstStr || !fitsLeaf([...cur, makeBlock(firstStr)], isFirstLeaf)) {
        return null; // Not even the first word/line fits onto cur
      }
      let lo = firstEnd;
      let hi = tokens.length;
      let best = firstEnd;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const sample = joinSliceTrim(tokens, 0, mid);
        if (!sample || fitsLeaf([...cur, makeBlock(sample)], isFirstLeaf)) {
          best = Math.max(firstEnd, mid);
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      return {
        fitStr: joinSliceTrim(tokens, 0, best) || firstStr,
        restStr: joinSliceTrim(tokens, best, tokens.length),
      };
    };

    const curIsOnlyHeadings = () =>
      cur.length > 0 && cur.every((b) => b.kind === 'secHead' || b.kind === 'mainHead');

    while (queue.length > 0) {
      const item = queue[0];
      const isFirstLeaf = leaves.length === 0;

      // Prevent an orphan section heading at the bottom line of a page without its first line/item (C12)
      if (item.kind === 'secHead' && cur.length > 0 && queue.length > 1) {
        const nxt = queue[1];
        const lookahead = [item];
        if (nxt.kind === 'para') {
          const tks = tokenizeFlowTokens(nxt.text);
          let fe = 1;
          while (fe < tks.length && !joinSliceTrim(tks, 0, fe)) fe++;
          const sampleWords = joinSliceTrim(tks, 0, Math.min(tks.length, fe + 5)) || joinSliceTrim(tks, 0, fe) || nxt.text.slice(0, 6);
          lookahead.push({ kind: 'para', text: sampleWords });
          if (sampleWords.length === nxt.text.length && queue.length > 2 && queue[2].kind === 'link') {
            lookahead.push(queue[2]);
          }
        } else if (nxt.kind === 'entry') {
          let firstDetail = '';
          if (nxt.detailText) {
            const tks = tokenizeFlowTokens(nxt.detailText);
            let fe = 1;
            while (fe < tks.length && !joinSliceTrim(tks, 0, fe)) fe++;
            firstDetail = joinSliceTrim(tks, 0, fe) || nxt.detailText.slice(0, 4);
          }
          lookahead.push({
            kind: 'entry',
            periodStr: nxt.periodStr,
            titleStr: nxt.titleStr,
            detailText: firstDetail,
          });
        } else {
          lookahead.push(nxt);
        }
        if (!fitsLeaf([...cur, ...lookahead], isFirstLeaf)) {
          closeCurrentLeaf();
          continue;
        }
      }

      if (fitsLeaf([...cur, item], isFirstLeaf)) {
        cur.push(queue.shift());
        continue;
      }

      if (item.kind === 'para') {
        const res = splitTokensIntoCurrentLeaf(item.text, (s) => ({ kind: 'para', text: s }));
        if (res) {
          cur.push({ kind: 'para', text: res.fitStr });
          closeCurrentLeaf();
          if (res.restStr) {
            queue[0] = { kind: 'para', text: res.restStr };
          } else {
            queue.shift();
          }
          continue;
        }
        if (cur.length > 0 && !curIsOnlyHeadings()) {
          closeCurrentLeaf();
          continue;
        }
        cur.push(queue.shift());
        closeCurrentLeaf();
        continue;
      }

      if (item.kind === 'entry') {
        if (item.detailText) {
          const res = splitTokensIntoCurrentLeaf(
            item.detailText,
            (s) => ({ kind: 'entry', periodStr: item.periodStr, titleStr: item.titleStr, detailText: s })
          );
          if (res) {
            cur.push({ kind: 'entry', periodStr: item.periodStr, titleStr: item.titleStr, detailText: res.fitStr });
            closeCurrentLeaf();
            if (res.restStr) {
              queue[0] = { kind: 'entryCont', detailText: res.restStr };
            } else {
              queue.shift();
            }
            continue;
          }
        }
        // Never leave a job/education title (<dt>) standing alone at the foot of a non-empty page without its first line!
        if (cur.length > 0 && !curIsOnlyHeadings()) {
          closeCurrentLeaf();
          continue;
        }
        if (item.detailText) {
          cur.push({ kind: 'entry', periodStr: item.periodStr, titleStr: item.titleStr, detailText: '' });
          closeCurrentLeaf();
          queue[0] = { kind: 'entryCont', detailText: item.detailText };
        } else {
          cur.push(queue.shift());
          closeCurrentLeaf();
        }
        continue;
      }

      if (item.kind === 'entryCont') {
        const res = splitTokensIntoCurrentLeaf(item.detailText, (s) => ({ kind: 'entryCont', detailText: s }));
        if (res) {
          cur.push({ kind: 'entryCont', detailText: res.fitStr });
          closeCurrentLeaf();
          if (res.restStr) {
            queue[0] = { kind: 'entryCont', detailText: res.restStr };
          } else {
            queue.shift();
          }
          continue;
        }
        if (cur.length > 0 && !curIsOnlyHeadings()) {
          closeCurrentLeaf();
          continue;
        }
        cur.push(queue.shift());
        closeCurrentLeaf();
        continue;
      }

      if (cur.length > 0 && !curIsOnlyHeadings()) {
        closeCurrentLeaf();
        continue;
      }
      cur.push(queue.shift());
      closeCurrentLeaf();
    }

    if (cur.length > 0) {
      const isFirstLeaf = leaves.length === 0;
      leaves.push({
        compactPortrait: Boolean(compactPortrait && isFirstLeaf),
        feather: false,
        html: renderStreamBlocksHtml(cur, isZh),
      });
    }
    return leaves;
  }

  function render(focusSelectors = null) {
    const isZh = getLang() === 'zh';
    const langKey = isZh ? 'zh' : 'en';
    const rawPages = data.personalAlbum?.pages || [];
    const layoutMode = getStationLayoutMode();
    const isSinglePage = layoutMode === 'portrait';
    const compactPortrait = isSinglePage || window.innerHeight <= 520;
    const artUrl = (layoutMode === 'portrait' && station.artPortrait)
      ? station.artPortrait
      : (layoutMode === 'square' && station.artSquare)
        ? station.artSquare
        : station.art;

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
      const leaves = packMeasuredLeaves(rawPages, measureEl, isZh, compactPortrait);
      maxCursorCache = Math.max(0, leaves.length - 1);
      if (cursor > maxCursorCache) cursor = maxCursorCache;
      if (cursor < 0) cursor = 0;

      const cur = leaves[cursor] || { compactPortrait: false, feather: false, html: '' };
      measureEl.className = `v7-album-leaf-body${cur.compactPortrait ? ' is-merged-intro' : ''}${cur.feather ? ' is-feathered' : ''}`;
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

      const leaves = packMeasuredLeaves(rawPages, leftBodyEl, isZh, compactPortrait);
      const spreadCount = Math.max(1, Math.ceil(leaves.length / 2));
      maxCursorCache = spreadCount - 1;
      if (cursor > maxCursorCache) cursor = maxCursorCache;
      if (cursor < 0) cursor = 0;

      const leftLeaf = leaves[cursor * 2] || { compactPortrait: false, feather: false, html: '' };
      const rightLeaf = leaves[cursor * 2 + 1] || null;

      leftBodyEl.className = `v7-album-leaf-body${leftLeaf.compactPortrait ? ' is-merged-intro' : ''}${leftLeaf.feather ? ' is-feathered' : ''}`;
      leftBodyEl.innerHTML = leftLeaf.html;
      rightBodyEl.className = `v7-album-leaf-body${rightLeaf?.compactPortrait ? ' is-merged-intro' : ''}${rightLeaf?.feather ? ' is-feathered' : ''}`;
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
        emitRoute(false);
      }
    }, { signal });

    mountEl.querySelector('#v7-alb-next')?.addEventListener('click', () => {
      if (cursor < maxCursorCache) {
        cursor++;
        sfx.playPageTurn();
        render(['#v7-alb-next', '#v7-alb-prev']);
        emitRoute(false);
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
      emitRoute(false);
    } else if (e.key === 'ArrowLeft' && cursor > 0) {
      e.preventDefault();
      cursor--;
      sfx.playPageTurn();
      render(['#v7-alb-prev', '#v7-alb-next']);
      emitRoute(false);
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
          <a href="${escapeHtml(lk.url)}" target="_blank" rel="noopener">${escapeHtml(localizeProjectLinkLabel(lk.label, isZh, isCompactCrt))}</a>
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
