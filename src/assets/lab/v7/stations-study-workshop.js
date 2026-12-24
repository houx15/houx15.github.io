// In-World Direct-Object Close-Up Stations for Room 1 (The Study) & Room 2 (Workshop)
// Every station renders sharp, readable iron-gall sepia ink directly onto its dedicated hand-painted gouache object:
// 1. study-bookshelf      -> Reading Notes (strictly 1 book per published note in content/notes; other books are scenery)
// 2. study-papers-cabinet -> Research Papers (published in upper oak drawer, working papers in lower oak drawer)
// 3. study-desk-articles  -> Articles (top sheet Table of Contents + real opening text of every article on the stack)
// 4. study-album          -> About Me (cordovan-leather Personal Album on the sunlit oak window bench)
// 5. workshop-computer    -> Projects (all published entries in content/projects in one calm ordered directory)
// (Note: study-newspapers is a direct semantic link to Daily Nuts with no intermediate open view.)

import { escapeHtml } from '../lab-common.js';
import { mountCanvasBookSpread } from './book-curl-canvas.js';
import { paginateFullSentences } from './text-layout.js';

export function mountStudyOrWorkshopStation(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit }) {
  if (station.id === 'study-bookshelf') {
    mountBookshelf(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit });
  } else if (station.id === 'study-papers-cabinet') {
    mountPapersCabinet(mountEl, { station, data, getLang, sfx, signal, onExit });
  } else if (station.id === 'study-desk-articles') {
    mountArticlesStack(mountEl, { station, data, getLang, sfx, signal, onExit });
  } else if (station.id === 'study-album') {
    mountPersonalAlbum(mountEl, { station, data, getLang, sfx, signal, onExit });
  } else if (station.id === 'workshop-computer') {
    mountProjectsComputer(mountEl, { station, data, getLang, sfx, signal, onExit });
  }

  return {
    refreshLang() {
      if (!signal?.aborted) {
        mountEl.dispatchEvent(new CustomEvent('v7:lang'));
      }
    },
    destroy() {},
  };
}

function renderPaperCornerBack(station, isZh) {
  const label = station.returnLabel[isZh ? 'zh' : 'en'];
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

function wireBackdropDismiss(mountEl, onExit, signal) {
  mountEl.querySelectorAll('.v7-object-scene, .v7-art-lock-frame').forEach((bgEl) => {
    bgEl.addEventListener('click', (e) => {
      if (e.target === bgEl) {
        onExit();
      }
    }, { signal });
  });
}

// ---------------------------------------------------------------------------
// 1. STUDY · WALNUT BOOKSHELF -> READING NOTES (content/notes)
//    Strictly one openable book per note in content/notes; other painted books are scenery.
// ---------------------------------------------------------------------------
function mountBookshelf(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit }) {
  let pulledBookIdx = 0;
  let spreadIdx = 0;
  let mobilePageIdx = 0;
  let bookController = null;

  function render() {
    const isZh = getLang() === 'zh';
    const books = data.bookshelfBooks || [];
    if (pulledBookIdx >= books.length) pulledBookIdx = 0;
    const book = books[pulledBookIdx] || null;
    const spreads = book ? book.spreads : [];
    const singlePages = book ? (book.pages || []) : [];
    if (spreadIdx >= spreads.length) spreadIdx = 0;
    if (mobilePageIdx >= singlePages.length) mobilePageIdx = Math.max(0, singlePages.length - 1);
    if (mobilePageIdx < 0) mobilePageIdx = 0;
    const isDesktopPainted = window.innerWidth > 820;

    // 6 painted shelf slots exist in station-bookshelf.webp; only indices < books.length get interactive buttons!
    const totalPaintedSpines = Math.max(6, books.length);
    const shelfSlotsHtml = Array.from({ length: totalPaintedSpines }, (_, idx) => {
      const b = books[idx];
      if (!b) {
        return `<span class="v7-scenery-spine" aria-hidden="true"></span>`;
      }
      return `
        <button type="button"
          class="v7-painted-spine${idx === pulledBookIdx ? ' is-pulled' : ''}"
          data-pull-book="${idx}"
          aria-pressed="${idx === pulledBookIdx ? 'true' : 'false'}"
          aria-label="${escapeHtml(`${b.spineTitle[isZh ? 'zh' : 'en']} — ${b.title[isZh ? 'zh' : 'en']}`)}">
          <span class="v7-painted-spine-slip">${escapeHtml(b.spineTitle[isZh ? 'zh' : 'en'])}</span>
        </button>
      `;
    }).join('');

    if (!isDesktopPainted) {
      bookController = null;
      const pg = singlePages[mobilePageIdx] || null;
      const langKey = isZh ? 'zh' : 'en';
      const mobileArtUrl = station.artPortrait || station.art;
      mountEl.innerHTML = `
        <div class="v7-object-scene v7-bookshelf-scene is-mobile-single-note is-portrait-art" data-station="bookshelf"
          style="background-image:url('${escapeHtml(mobileArtUrl)}')">
          ${renderPaperCornerBack(station, isZh)}

          <div class="v7-painted-shelf-hotspots is-portrait-shelf" style="grid-template-columns:repeat(${totalPaintedSpines}, 1fr)" role="group"
            aria-label="${isZh ? '书架读书笔记' : 'Reading notes on the bookshelf'}">
            ${shelfSlotsHtml}
          </div>

          ${book && pg ? `
            <article class="v7-note-single-mount" id="v7-active-book"
              aria-label="${escapeHtml(book.title[langKey])}">
              <div class="v7-note-single-leaf">
                <div class="v7-note-single-body">
                  ${pg.kicker ? `<span class="v7-note-single-kicker">${escapeHtml(pg.kicker[langKey])}</span>` : ''}
                  ${pg.heading ? `<h2 class="v7-note-single-heading">${escapeHtml(pg.heading[langKey])}</h2>` : ''}
                  ${pg.body ? `<p class="v7-note-single-prose">${escapeHtml(pg.body[langKey])}</p>` : ''}
                  <div class="v7-note-single-link-row">
                    <a class="v7-excerpt-full-link" href="${escapeHtml(book.url)}">
                      ${isZh ? '阅读完整笔记' : 'Read full note'}
                    </a>
                  </div>
                </div>

                <footer class="v7-album-turn-bar">
                  ${mobilePageIdx > 0
                    ? renderInkTurnArrow(-1, 'v7-note-prev', isZh ? '上一页' : 'Previous page')
                    : '<span></span>'}
                  <span class="v7-album-folio">${mobilePageIdx + 1} / ${singlePages.length}</span>
                  ${mobilePageIdx < singlePages.length - 1
                    ? renderInkTurnArrow(1, 'v7-note-next', isZh ? '下一页' : 'Next page')
                    : '<span></span>'}
                </footer>
              </div>
            </article>
          ` : ''}
        </div>
      `;
    } else {
      mountEl.innerHTML = `
        <div class="v7-object-scene v7-bookshelf-scene" data-station="bookshelf">
          ${renderPaperCornerBack(station, isZh)}

          <div class="v7-art-lock-frame v7-bookshelf-art-frame" style="background-image:url('${escapeHtml(station.art)}')">
            <div class="v7-painted-shelf-hotspots" style="grid-template-columns:repeat(${totalPaintedSpines}, 1fr)" role="group"
              aria-label="${isZh ? '书架读书笔记' : 'Reading notes on the bookshelf'}">
              ${shelfSlotsHtml}
            </div>

            <button type="button" class="v7-painted-ribbon-hit" id="v7-ribbon-back"
              aria-label="${escapeHtml(station.returnLabel[isZh ? 'zh' : 'en'])}"></button>

            ${book ? `
              <article class="v7-painted-desk-book" id="v7-active-book"
                aria-label="${escapeHtml(book.title[isZh ? 'zh' : 'en'])}">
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
        pulledBookIdx = Number(btn.dataset.pullBook);
        spreadIdx = 0;
        mobilePageIdx = 0;
        sfx.playBookCover(true);
        render();
      }, { signal });
    });

    mountEl.querySelector('#v7-note-prev')?.addEventListener('click', () => {
      if (mobilePageIdx > 0) {
        mobilePageIdx--;
        sfx.playPageTurn();
        render();
      }
    }, { signal });

    mountEl.querySelector('#v7-note-next')?.addEventListener('click', () => {
      if (mobilePageIdx < singlePages.length - 1) {
        mobilePageIdx++;
        sfx.playPageTurn();
        render();
      }
    }, { signal });

    bookController = (isDesktopPainted && book)
      ? mountCanvasBookSpread(mountEl.querySelector('#v7-active-book .v7-book-block'), {
          spreads,
          getSpreadIdx: () => spreadIdx,
          setSpreadIdx: (v) => { spreadIdx = v; },
          isZh,
          sfx,
          signal,
          reducedMotion,
          perspectiveTaper: true,
          transparentStatic: true,
          ruled: false,
        })
      : null;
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
    const books = data.bookshelfBooks || [];
    const pagesLen = books[pulledBookIdx]?.pages?.length || 0;
    if (e.key === 'ArrowRight' && mobilePageIdx < pagesLen - 1) {
      e.preventDefault();
      mobilePageIdx++;
      sfx.playPageTurn();
      render();
    } else if (e.key === 'ArrowLeft' && mobilePageIdx > 0) {
      e.preventDefault();
      mobilePageIdx--;
      sfx.playPageTurn();
      render();
    }
  }, { signal });

  mountEl.addEventListener('v7:lang', render, { signal });
  sfx.playBookCover(true);
  render();
}

// ---------------------------------------------------------------------------
// 2. STUDY · OAK FILING CABINET -> RESEARCH PAPERS (Published / Working)
//    - Drawer labels sit directly inside the painted brass card frames: 已发表 / 工作论文 (Published / Working)
//    - Folder words sit directly on the 5 painted raised manila folder tabs inside the open drawer
//    - Paper abstract paginates strictly on complete sentence boundaries onto the painted offprint sheet
// ---------------------------------------------------------------------------
const PAPERS_COORDS = {
  desktop: {
    published: {
      pubFrame: 'left:25.0%;top:53.7%;',
      workFrame: 'left:25.0%;top:77.6%;',
      tabs: [
        'left:8.2%;top:40.5%;width:11.2%;height:3.5%;',
        'left:9.4%;top:36.9%;width:10.6%;height:3.2%;',
        'left:19.8%;top:33.5%;width:10.4%;height:3.2%;',
        'left:29.8%;top:31.2%;width:9.8%;height:3.0%;',
        'left:29.5%;top:28.3%;width:9.0%;height:2.8%;',
      ],
    },
    working: {
      pubFrame: 'left:25.1%;top:34.4%;',
      workFrame: 'left:25.0%;top:78.1%;',
      tabs: [
        'left:8.2%;top:64.9%;width:11.2%;height:3.5%;',
        'left:9.4%;top:61.3%;width:10.6%;height:3.2%;',
        'left:19.8%;top:57.9%;width:10.4%;height:3.2%;',
        'left:29.8%;top:55.5%;width:9.8%;height:3.0%;',
        'left:29.5%;top:52.6%;width:9.0%;height:2.8%;',
      ],
    },
  },
  portrait: {
    published: {
      pubFrame: 'left:49.9%;top:30.3%;',
      workFrame: 'left:49.9%;top:44.1%;',
      tabs: [
        'left:16.2%;top:22.9%;width:22.6%;height:2.2%;',
        'left:18.0%;top:21.0%;width:21.0%;height:1.9%;',
        'left:19.6%;top:19.3%;width:19.8%;height:1.8%;',
        'left:21.0%;top:17.7%;width:19.0%;height:1.7%;',
        'left:22.6%;top:16.2%;width:18.0%;height:1.7%;',
      ],
    },
    working: {
      pubFrame: 'left:49.9%;top:19.4%;',
      workFrame: 'left:49.9%;top:45.3%;',
      tabs: [
        'left:16.2%;top:38.0%;width:22.6%;height:2.2%;',
        'left:18.2%;top:36.1%;width:20.8%;height:1.9%;',
        'left:39.8%;top:34.2%;width:19.2%;height:1.9%;',
        'left:58.6%;top:32.4%;width:19.0%;height:1.8%;',
        'left:57.6%;top:30.8%;width:18.2%;height:1.7%;',
      ],
    },
  },
};

function mountPapersCabinet(mountEl, { station, data, getLang, sfx, signal, onExit }) {
  let drawer = 'published';
  let folderIdx = 0;
  let leafIdx = 0;

  function render() {
    const isZh = getLang() === 'zh';
    const isPortrait = window.innerWidth <= 820;
    const topOpen = drawer === 'published';
    const list = topOpen ? data.publishedPapers : data.workingPapers;
    if (folderIdx >= list.length) folderIdx = 0;
    const item = list[folderIdx] || list[0];
    const fullText = topOpen ? item.abstract[isZh ? 'zh' : 'en'] : item.note[isZh ? 'zh' : 'en'];

    const titleStr = item.title[isZh ? 'zh' : 'en'] || '';
    const authorsStr = item.authors[isZh ? 'zh' : 'en'] || '';
    const mastStr = topOpen ? `${item.journal[isZh ? 'zh' : 'en']} · ${item.year} · ${item.volume}` : '';
    const headerPenalty = isPortrait
      ? Math.max(0, titleStr.length - (isZh ? 24 : 58)) * 1.6
        + Math.max(0, authorsStr.length - 44) * 0.8
        + Math.max(0, mastStr.length - 54) * 0.9
      : 0;
    const firstBudget = isPortrait
      ? Math.max(isZh ? 110 : 210, Math.round((isZh ? 205 : 385) - headerPenalty))
      : (isZh ? 390 : 620);
    const nextBudget = isPortrait
      ? (isZh ? 275 : 475)
      : (isZh ? 460 : 640);
    const leaves = fullText ? paginateFullSentences(fullText, firstBudget, nextBudget) : [''];
    if (leafIdx >= leaves.length) leafIdx = 0;
    const displayProse = leaves[leafIdx] || '';

    const upperArtUrl = (isPortrait && station.artPortrait) ? station.artPortrait : station.art;
    const lowerArtUrl = (isPortrait && station.artAltPortrait)
      ? station.artAltPortrait
      : (station.artAlt || '/assets/lab/v7/art/station-papers-lower.webp');
    const coords = (isPortrait ? PAPERS_COORDS.portrait : PAPERS_COORDS.desktop)[drawer];

    const tabsHtml = list.slice(0, 5).map((p, idx) => {
      const fullLabel = (p.tabLabel || p.title)[isZh ? 'zh' : 'en'];
      const earWord = (p.earLabel || p.tabLabel || p.title)[isZh ? 'zh' : 'en'];
      const tabStyle = coords.tabs[idx] || coords.tabs[0];
      return `
        <button type="button" class="v7-painted-folder-tab${idx === folderIdx ? ' is-pulled' : ''}"
          style="${tabStyle}"
          data-folder="${idx}" aria-pressed="${idx === folderIdx ? 'true' : 'false'}"
          aria-label="${escapeHtml(`${fullLabel} — ${p.title[isZh ? 'zh' : 'en']}`)}">
          <span class="v7-painted-folder-ink">${escapeHtml(earWord)}</span>
        </button>
      `;
    }).join('');

    const offprintInnerHtml = `
      <div class="v7-offprint-flow">
        <span class="v7-offprint-taper-l" aria-hidden="true"></span>
        <span class="v7-offprint-taper-r" aria-hidden="true"></span>
        ${topOpen ? `
          <header class="v7-offprint-masthead">
            <span>${escapeHtml(`${item.journal[isZh ? 'zh' : 'en']} · ${item.year} · ${item.volume}`)}</span>
          </header>
        ` : ''}

        ${leafIdx === 0 ? `
          <h2 class="v7-offprint-title">${escapeHtml(item.title[isZh ? 'zh' : 'en'])}</h2>
          <p class="v7-offprint-authors">${escapeHtml(item.authors[isZh ? 'zh' : 'en'])}</p>
        ` : ''}
        ${displayProse ? `<p class="v7-offprint-prose">${escapeHtml(displayProse)}</p>` : ''}
      </div>

      <footer class="v7-offprint-foot">
        <div class="v7-offprint-links">
          <a class="v7-ink-link" href="${escapeHtml(item.url.startsWith('/') && isZh ? `/zh${item.url}` : item.url)}"${item.url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>
            ${isZh ? '研究页详情' : 'Research entry'}
          </a>
          ${item.externalUrl ? `<a class="v7-ink-link" href="${escapeHtml(item.externalUrl)}" target="_blank" rel="noopener">${isZh ? '期刊原文' : 'DOI / Journal'}</a>` : ''}
          ${item.repoUrl ? `<a class="v7-ink-link" href="${escapeHtml(item.repoUrl)}" target="_blank" rel="noopener">GitHub</a>` : ''}
        </div>
        ${leaves.length > 1 ? `
          <div class="v7-folio-turn-pair">
            ${leafIdx > 0 ? renderInkTurnArrow(-1, 'v7-offprint-prev', isZh ? '上一页' : 'Previous page') : ''}
            <span class="v7-folio-num">${leafIdx + 1} / ${leaves.length}</span>
            ${leafIdx < leaves.length - 1 ? renderInkTurnArrow(1, 'v7-offprint-next', isZh ? '下一页' : 'Next page') : ''}
          </div>
        ` : ''}
      </footer>
    `;

    const controlsAndOffprintHtml = `
      <div class="v7-open-drawer-mouth" id="v7-papers-mouth" role="group"
        aria-label="${isZh ? '抽屉内牛皮纸抽印本文件夹' : 'Manila folders inside open oak drawer'}">
        ${tabsHtml}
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
        aria-label="${escapeHtml(item.title[isZh ? 'zh' : 'en'])}">
        ${offprintInnerHtml}
      </article>
    `;

    mountEl.innerHTML = isPortrait
      ? `
        <div class="v7-object-scene v7-papers-scene is-portrait-art" data-station="papers" data-drawer-open="${drawer}"
          style="background-image:url('${escapeHtml(upperArtUrl)}')">
          <div class="v7-papers-lower-layer" style="background-image:url('${escapeHtml(lowerArtUrl)}')" aria-hidden="true"></div>
          ${renderPaperCornerBack(station, isZh)}
          ${controlsAndOffprintHtml}
        </div>
      `
      : `
        <div class="v7-object-scene v7-papers-scene" data-station="papers" data-drawer-open="${drawer}">
          ${renderPaperCornerBack(station, isZh)}
          <div class="v7-art-lock-frame v7-papers-art-frame" style="background-image:url('${escapeHtml(upperArtUrl)}')">
            <div class="v7-papers-lower-layer" style="background-image:url('${escapeHtml(lowerArtUrl)}')" aria-hidden="true"></div>
            ${controlsAndOffprintHtml}
          </div>
        </div>
      `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => {
      sfx.playDrawerSlide(false);
      onExit();
    }, { signal });

    wireBackdropDismiss(mountEl, () => {
      sfx.playDrawerSlide(false);
      onExit();
    }, signal);

    mountEl.querySelectorAll('[data-folder]').forEach((btn) => {
      btn.addEventListener('click', () => {
        folderIdx = Number(btn.dataset.folder);
        leafIdx = 0;
        sfx.playPageTurn();
        render();
      }, { signal });
    });

    mountEl.querySelectorAll('[data-drawer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.drawer !== drawer) {
          drawer = btn.dataset.drawer;
          folderIdx = 0;
          leafIdx = 0;
          sfx.playDrawerSlide(true);
          render();
        }
      }, { signal });
    });

    mountEl.querySelector('#v7-offprint-prev')?.addEventListener('click', () => {
      if (leafIdx > 0) {
        leafIdx--;
        sfx.playPageTurn();
        render();
      }
    }, { signal });

    mountEl.querySelector('#v7-offprint-next')?.addEventListener('click', () => {
      if (leafIdx < leaves.length - 1) {
        leafIdx++;
        sfx.playPageTurn();
        render();
      }
    }, { signal });
  }

  window.addEventListener('keydown', (e) => {
    const list = drawer === 'published' ? data.publishedPapers : data.workingPapers;
    const item = list[folderIdx] || list[0];
    const isZh = getLang() === 'zh';
    const isPortrait = window.innerWidth <= 820;
    const fullText = (drawer === 'published' ? item.abstract : item.note)?.[isZh ? 'zh' : 'en'] || '';
    const titleStr = item.title[isZh ? 'zh' : 'en'] || '';
    const authorsStr = item.authors[isZh ? 'zh' : 'en'] || '';
    const mastStr = drawer === 'published' ? `${item.journal[isZh ? 'zh' : 'en']} · ${item.year} · ${item.volume}` : '';
    const headerPenalty = isPortrait
      ? Math.max(0, titleStr.length - (isZh ? 24 : 58)) * 1.6
        + Math.max(0, authorsStr.length - 44) * 0.8
        + Math.max(0, mastStr.length - 54) * 0.9
      : 0;
    const firstBudget = isPortrait
      ? Math.max(isZh ? 110 : 180, Math.round((isZh ? 205 : 335) - headerPenalty))
      : (isZh ? 390 : 620);
    const nextBudget = isPortrait ? (isZh ? 275 : 430) : (isZh ? 460 : 640);
    const leaves = fullText ? paginateFullSentences(fullText, firstBudget, nextBudget) : [''];
    if (e.key === 'ArrowRight' && leafIdx < leaves.length - 1) {
      e.preventDefault();
      leafIdx++;
      sfx.playPageTurn();
      render();
    } else if (e.key === 'ArrowLeft' && leafIdx > 0) {
      e.preventDefault();
      leafIdx--;
      sfx.playPageTurn();
      render();
    }
  }, { signal });

  mountEl.addEventListener('v7:lang', render, { signal });
  sfx.playDrawerSlide(true);
  render();
}

// ---------------------------------------------------------------------------
// 3. STUDY · WRITING DESK -> ARTICLES STACK (content/blog & content/reports)
//    Top sheet is the Table of Contents (newest first, quiet year groups).
//    Clicking a line opens that article's sheet with the real opening prose and link to full article.
// ---------------------------------------------------------------------------
function mountArticlesStack(mountEl, { station, data, getLang, sfx, signal, onExit }) {
  let activeArticleIdx = -1; // -1 = Table of Contents top sheet; 0..N-1 = individual article sheet
  let tocPage = 0;

  function render() {
    const isZh = getLang() === 'zh';
    const items = data.articlesStack?.items || [];
    const isPortrait = window.innerWidth <= 820;
    const artUrl = (isPortrait && station.artPortrait) ? station.artPortrait : station.art;

    // Fit up to 13 lines per TOC sheet cleanly so it never scrolls like a webpage
    const perSheet = 13;
    const totalTocPages = Math.max(1, Math.ceil(items.length / perSheet));
    if (tocPage >= totalTocPages) tocPage = 0;

    let sheetHtml = '';
    if (activeArticleIdx < 0 || activeArticleIdx >= items.length) {
      const sliceStart = tocPage * perSheet;
      const pageItems = items.slice(sliceStart, sliceStart + perSheet);

      // Group pageItems quietly by year (preserving strict newest-first order)
      const pageGroups = [];
      for (let i = 0; i < pageItems.length; i++) {
        const it = pageItems[i];
        const globalIdx = sliceStart + i;
        const lastGrp = pageGroups[pageGroups.length - 1];
        if (!lastGrp || lastGrp.year !== it.year) {
          pageGroups.push({ year: it.year, rows: [{ it, globalIdx }] });
        } else {
          lastGrp.rows.push({ it, globalIdx });
        }
      }

      const countText = isZh ? `${items.length} 篇` : `${items.length} pieces`;
      sheetHtml = `
        <article class="v7-articles-sheet is-toc" aria-label="${isZh ? '文章与随笔目录' : 'Articles Table of Contents'}">
          <header class="v7-stack-folio-head">
            <span class="v7-stack-running-title">${isZh ? '文稿总目' : 'TABLE OF CONTENTS'}</span>
            <span class="v7-stack-folio-count">${escapeHtml(countText)}</span>
          </header>

          <div class="v7-toc-groups">
            ${pageGroups.map((grp) => `
              <section class="v7-toc-year-group" aria-label="${escapeHtml(grp.year)}">
                <h2 class="v7-toc-year">${escapeHtml(grp.year)}</h2>
                <ol class="v7-toc-lines">
                  ${grp.rows.map(({ it, globalIdx }) => {
                    const titleText = it.title[isZh ? 'zh' : 'en'];
                    return `
                      <li class="v7-toc-row">
                        <button type="button" class="v7-toc-line-btn" data-open-article="${globalIdx}">
                          <span class="v7-toc-title">${escapeHtml(titleText)}</span>
                          <span class="v7-toc-leaders" aria-hidden="true"></span>
                          <time class="v7-toc-date" datetime="${escapeHtml(it.date)}">${escapeHtml(it.monthDay)}</time>
                        </button>
                      </li>
                    `;
                  }).join('')}
                </ol>
              </section>
            `).join('')}
          </div>

          ${totalTocPages > 1 ? `
            <footer class="v7-stack-folio-foot">
              ${tocPage > 0
                ? renderInkTurnArrow(-1, 'v7-toc-prev', isZh ? '上一页目录' : 'Previous sheet')
                : '<span></span>'}
              <span class="v7-folio-num">${tocPage + 1} / ${totalTocPages}</span>
              ${tocPage < totalTocPages - 1
                ? renderInkTurnArrow(1, 'v7-toc-next', isZh ? '下一页目录' : 'Next sheet')
                : '<span></span>'}
            </footer>
          ` : ''}
        </article>
      `;
    } else {
      const art = items[activeArticleIdx];
      const paras = art.opening[isZh ? 'zh' : 'en'] || [];
      const fullUrl = art.url[isZh ? 'zh' : 'en'];
      sheetHtml = `
        <article class="v7-articles-sheet is-excerpt" aria-label="${escapeHtml(art.title[isZh ? 'zh' : 'en'])}">
          <header class="v7-stack-folio-head">
            <button type="button" class="v7-folio-turn-link" id="v7-back-to-toc">
              ${isZh ? '目录' : 'Contents'}
            </button>
            <time class="v7-stack-folio-count" datetime="${escapeHtml(art.date)}">${escapeHtml(art.date)}</time>
          </header>

          <h2 class="v7-excerpt-title">${escapeHtml(art.title[isZh ? 'zh' : 'en'])}</h2>

          <div class="v7-excerpt-prose">
            ${paras.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
          </div>

          <footer class="v7-stack-folio-foot">
            <a class="v7-excerpt-full-link" href="${escapeHtml(fullUrl)}">
              ${isZh ? '阅读全文' : 'Read full article'}
            </a>
            <div class="v7-folio-turn-pair">
              ${activeArticleIdx > 0
                ? renderInkTurnArrow(-1, 'v7-art-prev', isZh ? '上一篇' : 'Previous article')
                : ''}
              <span class="v7-folio-num">${activeArticleIdx + 1} / ${items.length}</span>
              ${activeArticleIdx < items.length - 1
                ? renderInkTurnArrow(1, 'v7-art-next', isZh ? '下一篇' : 'Next article')
                : ''}
            </div>
          </footer>
        </article>
      `;
    }

    mountEl.innerHTML = isPortrait
      ? `
        <div class="v7-object-scene v7-articles-desk-scene is-portrait-art" data-station="desk" style="background-image:url('${escapeHtml(artUrl)}')">
          ${renderPaperCornerBack(station, isZh)}
          ${sheetHtml}
        </div>
      `
      : `
        <div class="v7-object-scene v7-articles-desk-scene" data-station="desk">
          ${renderPaperCornerBack(station, isZh)}
          <div class="v7-art-lock-frame v7-articles-art-frame" style="background-image:url('${escapeHtml(artUrl)}')">
            ${sheetHtml}
          </div>
        </div>
      `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit(), { signal });
    wireBackdropDismiss(mountEl, onExit, signal);

    mountEl.querySelectorAll('[data-open-article]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeArticleIdx = Number(btn.dataset.openArticle);
        sfx.playPageTurn();
        render();
      }, { signal });
    });

    mountEl.querySelector('#v7-back-to-toc')?.addEventListener('click', () => {
      activeArticleIdx = -1;
      sfx.playPageTurn();
      render();
    }, { signal });

    mountEl.querySelector('#v7-art-prev')?.addEventListener('click', () => {
      if (activeArticleIdx > 0) {
        activeArticleIdx--;
        sfx.playPageTurn();
        render();
      }
    }, { signal });

    mountEl.querySelector('#v7-art-next')?.addEventListener('click', () => {
      if (activeArticleIdx < items.length - 1) {
        activeArticleIdx++;
        sfx.playPageTurn();
        render();
      }
    }, { signal });

    mountEl.querySelector('#v7-toc-prev')?.addEventListener('click', () => {
      if (tocPage > 0) {
        tocPage--;
        sfx.playPageTurn();
        render();
      }
    }, { signal });

    mountEl.querySelector('#v7-toc-next')?.addEventListener('click', () => {
      if (tocPage < totalTocPages - 1) {
        tocPage++;
        sfx.playPageTurn();
        render();
      }
    }, { signal });
  }

  window.addEventListener('keydown', (e) => {
    const items = data.articlesStack?.items || [];
    if (activeArticleIdx >= 0) {
      if (e.key === 'ArrowRight' && activeArticleIdx < items.length - 1) {
        e.preventDefault();
        activeArticleIdx++;
        sfx.playPageTurn();
        render();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        activeArticleIdx = activeArticleIdx > 0 ? activeArticleIdx - 1 : -1;
        sfx.playPageTurn();
        render();
      }
    }
  }, { signal });

  mountEl.addEventListener('v7:lang', render, { signal });
  sfx.playPageTurn();
  render();
}

// ---------------------------------------------------------------------------
// 4. STUDY · SUNLIT WINDOW-BENCH PERSONAL ALBUM -> ABOUT ME
//    2-page open painted spread on desktop (1440); on phone (390), portrait + introduction
//    live together on Page 1 so the opening leaf is rich and complete.
//    Zero self-evident labels, zero '(monkey)', zero disabled Previous/Next buttons, zero code triangles.
// ---------------------------------------------------------------------------
function mountPersonalAlbum(mountEl, { station, data, getLang, sfx, signal, onExit }) {
  let cursor = 0;

  function buildMobilePages(pages) {
    if (pages.length < 2) return pages;
    const p0 = pages[0];
    const p1 = pages[1];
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
    return [mergedFirst, ...pages.slice(2)];
  }

  function renderAlbumBody(pg, isZh) {
    if (!pg) return '';
    const langKey = isZh ? 'zh' : 'en';
    const paras = pg.paragraphs?.[langKey] || [];
    const entries = pg.entries || [];
    const links = pg.links || [];

    return `
      <div class="v7-album-leaf-body${pg.compactPortrait ? ' is-merged-intro' : ''}">
        ${pg.heading ? `<h2 class="v7-album-heading">${escapeHtml(pg.heading[langKey])}</h2>` : ''}
        ${pg.sub ? `<p class="v7-album-sub">${escapeHtml(pg.sub[langKey])}</p>` : ''}

        ${pg.portrait ? `
          <figure class="v7-album-photo-mount${pg.compactPortrait ? ' is-compact' : ''}">
            <div class="v7-photo-corners-frame">
              <img src="${escapeHtml(pg.portrait)}" alt="${escapeHtml(isZh ? '侯煜欣头像' : 'Portrait of Yuxin Hou')}" />
            </div>
            ${pg.portraitCaption ? `<figcaption>${escapeHtml(pg.portraitCaption[langKey])}</figcaption>` : ''}
          </figure>
        ` : ''}

        ${paras.map((p) => `<p class="v7-album-prose">${escapeHtml(p)}</p>`).join('')}

        ${entries.length > 0 ? `
          <dl class="v7-album-records">
            ${entries.map((en) => `
              <div class="v7-album-record-item">
                <dt>
                  <span class="v7-album-period">${escapeHtml(en.period[langKey])}</span>
                  <strong>${escapeHtml(en.title[langKey])}</strong>
                </dt>
                <dd>${escapeHtml(en.detail[langKey])}</dd>
              </div>
            `).join('')}
          </dl>
        ` : ''}

        ${links.length > 0 ? `
          <ul class="v7-album-links">
            ${links.map((lk) => {
              const href = (isZh && lk.urlZh) ? lk.urlZh : lk.url;
              return `
                <li>
                  <a class="v7-album-ink-link" href="${escapeHtml(href)}"${lk.external ? ' target="_blank" rel="noopener"' : ''}>
                    ${escapeHtml(lk.label[langKey])}
                  </a>
                </li>
              `;
            }).join('')}
          </ul>
        ` : ''}
      </div>
    `;
  }

  function render() {
    const isZh = getLang() === 'zh';
    const rawPages = data.personalAlbum?.pages || [];
    const isPortrait = window.innerWidth <= 820;
    const artUrl = (isPortrait && station.artPortrait) ? station.artPortrait : station.art;

    if (isPortrait) {
      const mPages = buildMobilePages(rawPages);
      if (cursor >= mPages.length) cursor = mPages.length - 1;
      if (cursor < 0) cursor = 0;
      const pg = mPages[cursor];

      mountEl.innerHTML = `
        <div class="v7-object-scene v7-album-scene is-portrait-art" data-station="album" style="background-image:url('${escapeHtml(artUrl)}')">
          ${renderPaperCornerBack(station, isZh)}

          <article class="v7-album-single-mount" aria-label="${escapeHtml(station.title[isZh ? 'zh' : 'en'])}">
            <div class="v7-album-leaf">
              ${renderAlbumBody(pg, isZh)}
              <footer class="v7-album-turn-bar">
                ${cursor > 0
                  ? renderInkTurnArrow(-1, 'v7-alb-prev', isZh ? '上一页' : 'Previous page')
                  : '<span></span>'}
                <span class="v7-album-folio">${cursor + 1} / ${mPages.length}</span>
                ${cursor < mPages.length - 1
                  ? renderInkTurnArrow(1, 'v7-alb-next', isZh ? '下一页' : 'Next page')
                  : '<span></span>'}
              </footer>
            </div>
          </article>
        </div>
      `;
    } else {
      const spreadCount = Math.ceil(rawPages.length / 2);
      if (cursor >= spreadCount) cursor = spreadCount - 1;
      if (cursor < 0) cursor = 0;
      const leftPg = rawPages[cursor * 2];
      const rightPg = rawPages[cursor * 2 + 1];

      mountEl.innerHTML = `
        <div class="v7-object-scene v7-album-scene" data-station="album">
          ${renderPaperCornerBack(station, isZh)}

          <div class="v7-art-lock-frame v7-album-art-frame" style="background-image:url('${escapeHtml(artUrl)}')">
            <article class="v7-album-spread-mount" aria-label="${escapeHtml(station.title[isZh ? 'zh' : 'en'])}">
              <div class="v7-album-page-col is-left">
                <div class="v7-album-leaf">
                  ${renderAlbumBody(leftPg, isZh)}
                  <footer class="v7-album-leaf-foot is-spread-foot">
                    ${cursor > 0
                      ? renderInkTurnArrow(-1, 'v7-alb-prev', isZh ? '上一页' : 'Previous page')
                      : '<span></span>'}
                    <span class="v7-album-folio">${cursor * 2 + 1} / ${rawPages.length}</span>
                    <span></span>
                  </footer>
                </div>
              </div>
              <div class="v7-album-page-col is-right">
                <div class="v7-album-leaf">
                  ${renderAlbumBody(rightPg, isZh)}
                  <footer class="v7-album-leaf-foot is-spread-foot">
                    <span></span>
                    <span class="v7-album-folio">${cursor * 2 + 2} / ${rawPages.length}</span>
                    ${cursor < spreadCount - 1
                      ? renderInkTurnArrow(1, 'v7-alb-next', isZh ? '下一页' : 'Next page')
                      : '<span></span>'}
                  </footer>
                </div>
              </div>
            </article>
          </div>
        </div>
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
        render();
      }
    }, { signal });

    mountEl.querySelector('#v7-alb-next')?.addEventListener('click', () => {
      const mLen = buildMobilePages(rawPages).length;
      const maxIdx = (window.innerWidth <= 820 ? mLen : Math.ceil(rawPages.length / 2)) - 1;
      if (cursor < maxIdx) {
        cursor++;
        sfx.playPageTurn();
        render();
      }
    }, { signal });
  }

  window.addEventListener('keydown', (e) => {
    const rawPages = data.personalAlbum?.pages || [];
    const mLen = buildMobilePages(rawPages).length;
    const maxIdx = (window.innerWidth <= 820 ? mLen : Math.ceil(rawPages.length / 2)) - 1;
    if (e.key === 'ArrowRight' && cursor < maxIdx) {
      e.preventDefault();
      cursor++;
      sfx.playPageTurn();
      render();
    } else if (e.key === 'ArrowLeft' && cursor > 0) {
      e.preventDefault();
      cursor--;
      sfx.playPageTurn();
      render();
    }
  }, { signal });

  mountEl.addEventListener('v7:lang', render, { signal });
  sfx.playBookCover(true);
  render();
}

// ---------------------------------------------------------------------------
// 6. WORKSHOP · VINTAGE CRT COMPUTER -> ALL PROJECTS (content/projects)
//    One calm ordered directory grouped by domain; zero overlapping windows or duplicate stations.
// ---------------------------------------------------------------------------
function localizeProjectLinkLabel(rawLabel, isZh) {
  const clean = String(rawLabel || '').trim();
  if (!isZh) return clean;
  const key = clean.toLowerCase();
  if (key === 'source code' || key === 'code' || key === 'repository') return '源代码';
  if (key === 'live demo' || key === 'demo' || key === 'try online') return '在线体验';
  if (key === 'website' || key === 'official site' || key === 'homepage') return '项目主页';
  if (key === 'download' || key === 'release') return '下载';
  if (key === 'paper' || key === 'preprint') return '论文';
  return clean;
}

function mountProjectsComputer(mountEl, { station, data, getLang, sfx, signal, onExit }) {
  const groups = data.projectsDirectory?.groups || [];
  let activeGroupIdx = 0;
  let selectedSlug = groups[0]?.items?.[0]?.slug || '';

  function render() {
    const isZh = getLang() === 'zh';
    const isPortrait = window.innerWidth <= 820;
    const artUrl = (isPortrait && station.artPortrait) ? station.artPortrait : station.art;
    const grp = groups[activeGroupIdx] || groups[0];
    const items = grp?.items || [];
    const selected = items.find((p) => p.slug === selectedSlug) || items[0];
    if (selected && selected.slug !== selectedSlug) selectedSlug = selected.slug;

    const bezelHtml = `
      <div class="v7-crt-screen-bezel" role="region" aria-label="${isZh ? '全部项目目录' : 'Projects Directory'}">
        <div class="v7-crt-desktop-root">
          <header class="v7-os-menubar">
            <div class="v7-os-menu-left" role="tablist" aria-label="${isZh ? '项目分类' : 'Project categories'}">
              ${groups.map((g, idx) => {
                const tabName = (isPortrait && g.shortLabel) ? g.shortLabel[isZh ? 'zh' : 'en'] : g.label[isZh ? 'zh' : 'en'];
                return `
                  <button type="button" role="tab" class="${idx === activeGroupIdx ? 'is-active' : ''}"
                    data-proj-grp="${idx}" aria-selected="${idx === activeGroupIdx ? 'true' : 'false'}">
                    ${escapeHtml(tabName)} (${g.items.length})
                  </button>
                `;
              }).join('')}
            </div>
          </header>

          <div class="v7-os-win-body">
            <div class="v7-os-split">
              <div class="v7-os-sidebar" role="group" aria-label="${escapeHtml(grp?.label[isZh ? 'zh' : 'en'] || (isZh ? '项目列表' : 'Projects'))}">
                ${items.map((p) => {
                  const shortName = p.name[isZh ? 'zh' : 'en'].split(/[：:—]/)[0].trim();
                  return `
                    <button type="button" class="v7-os-file${p.slug === selected?.slug ? ' is-selected' : ''}"
                      data-proj-slug="${escapeHtml(p.slug)}" aria-pressed="${p.slug === selected?.slug ? 'true' : 'false'}">
                      <span class="v7-os-file-mark" aria-hidden="true">${p.slug === selected?.slug ? '&gt;' : '·'}</span>
                      <span class="v7-os-file-name">${escapeHtml(shortName)}</span>
                    </button>
                  `;
                }).join('')}
              </div>

              ${selected ? `
                <div class="v7-os-detail">
                  <div class="v7-os-record-head">
                    <strong class="v7-os-proj-title">${escapeHtml(selected.name[isZh ? 'zh' : 'en'])}</strong>
                    <span class="v7-os-badge">${escapeHtml(selected.date)}</span>
                  </div>
                  <p class="v7-os-proj-summary">${escapeHtml(selected.summary[isZh ? 'zh' : 'en'])}</p>
                  <div class="v7-os-links">
                    <a href="${escapeHtml(isZh ? selected.urlZh : selected.url)}">${isZh ? '项目详述' : 'Project Page'}</a>
                    ${(selected.externalLinks || []).map((lk) => `
                      <a href="${escapeHtml(lk.url)}" target="_blank" rel="noopener">${escapeHtml(localizeProjectLinkLabel(lk.label, isZh))}</a>
                    `).join('')}
                  </div>
                </div>
              ` : ''}
            </div>
          </div>
        </div>
        <div class="v7-crt-scanlines" aria-hidden="true"></div>
        <div class="v7-crt-glass-glare" aria-hidden="true"></div>
      </div>
    `;

    mountEl.innerHTML = isPortrait
      ? `
        <div class="v7-object-scene v7-computer-scene is-portrait-art" data-station="computer"
          style="background-image:url('${escapeHtml(artUrl)}')">
          ${renderPaperCornerBack(station, isZh)}
          ${bezelHtml}
        </div>
      `
      : `
        <div class="v7-object-scene v7-computer-scene" data-station="computer">
          ${renderPaperCornerBack(station, isZh)}
          <div class="v7-art-lock-frame v7-computer-art-frame" style="background-image:url('${escapeHtml(artUrl)}')">
            ${bezelHtml}
          </div>
        </div>
      `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit(), { signal });
    wireBackdropDismiss(mountEl, onExit, signal);

    mountEl.querySelectorAll('[data-proj-grp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeGroupIdx = Number(btn.dataset.projGrp);
        selectedSlug = groups[activeGroupIdx]?.items?.[0]?.slug || '';
        sfx.playKeyClack();
        render();
      }, { signal });
    });

    mountEl.querySelectorAll('[data-proj-slug]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedSlug = btn.dataset.projSlug;
        sfx.playKeyClack();
        render();
      }, { signal });
    });
  }

  mountEl.addEventListener('v7:lang', render, { signal });
  sfx.playCrtPower(true);
  render();
}
