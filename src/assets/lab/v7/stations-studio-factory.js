// In-World Direct-Object Close-Up Stations for Room 3 (Studio & Podcast Corner)
// 1. Studio Portfolio Box & Easel (studio-portfolio):
//    - Open Portfolio Box (#works): one compartment per series with the series name; zero work pictures requested.
//    - Open Series (#works/<seriesId>): paginated uncropped contact sheet of that series (tidy with 3 or 300 works).
//    - Easel (#works/<seriesId>/<workId>): real uncropped, un-repainted picture resting on the painted honey-oak easel ledge,
//      with optional title, year, and 1-line note (nothing invented), prev/next navigation, and return to series/box.
// 2. Open-Reel Studio Tape Recorder (studio-podcast):
//    - 《涌现FM》 directly on the painted cream paper label of the 7-inch tape-reel sleeve.

import { escapeHtml } from '../lab-common.js';

export function mountStudioOrFactoryStation(mountEl, opts) {
  const { station, signal } = opts;
  let ctrl = null;
  if (station.id === 'studio-portfolio') {
    ctrl = mountStudioPortfolio(mountEl, opts);
  } else if (station.id === 'studio-podcast') {
    mountPodcastBooth(mountEl, opts);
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

function renderInkTurnArrow(dir, id, srLabel, disabled = false) {
  const d = dir < 0
    ? 'M16.5 7H3.5M8 2.6L3.3 7 8 11.4'
    : 'M3.5 7h13M12 2.6L16.7 7 12 11.4';
  return `
    <button type="button" class="v7-folio-turn-link v7-ink-arrow-btn" id="${escapeHtml(id)}" aria-label="${escapeHtml(srLabel)}"${disabled ? ' disabled' : ''}>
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

function getStudioLayoutMode() {
  const w = window.innerWidth || 1440;
  const h = window.innerHeight || 900;
  const ratio = w / Math.max(1, h);
  if (h >= 521 && ratio <= 0.72) return 'portrait';
  if (h >= 521 && ratio <= 1.15) return 'square';
  return 'desktop';
}

function isShortLandscape() {
  const w = window.innerWidth || 1440;
  const h = window.innerHeight || 900;
  return h <= 520 && w > h;
}

function joinPictureUrl(baseUrl, relPath) {
  const cleanRel = String(relPath || '').replace(/^\/+/, '');
  if (!baseUrl) return `/${cleanRel}`;
  return `${String(baseUrl).replace(/\/+$/, '')}/${cleanRel}`;
}

function formatSeriesYearSpan(works) {
  const yrs = [];
  for (const w of works) {
    if (w.year) {
      const m = String(w.year).match(/\d{4}/g);
      if (m) yrs.push(...m.map(Number));
    }
  }
  if (yrs.length === 0) return '';
  const lo = Math.min(...yrs);
  const hi = Math.max(...yrs);
  return lo === hi ? String(lo) : `${lo}–${hi}`;
}

// Measured horizontal oak easel ledge & top clamp coordinates across the 3 native painted easel frames
const EASEL_GEOMETRY = {
  desktop: { ledgeTopFrac: 0.6905, ledgeBotFrac: 0.7593, maxSpanFrac: 0.495, minTopFrac: 0.125 },
  square: { ledgeTopFrac: 0.6736, ledgeBotFrac: 0.7439, maxSpanFrac: 0.68, minTopFrac: 0.155 },
  portrait: { ledgeTopFrac: 0.6927, ledgeBotFrac: 0.7612, maxSpanFrac: 0.80, minTopFrac: 0.182 },
};

function mountStudioPortfolio(mountEl, { station, data, getLang, sfx, signal, initialRoute, onRouteChange, onExit }) {
  const worksData = data.pictureWorks || { baseUrl: '', series: [] };
  const seriesList = Array.isArray(worksData.series) ? worksData.series : [];
  if (seriesList.length === 0) {
    onExit();
    return { applyRoute() {}, handleBack() { return false; }, destroy() {} };
  }

  const seriesById = new Map(seriesList.map((s) => [s.id, s]));

  let curSeriesId = null;
  let curWorkId = null;
  let curBoxPage = 1;
  let curSeriesPage = 1;

  function getBoxPerPage(layoutMode) {
    if (isShortLandscape()) return 4;
    if (layoutMode === 'square') return 5;
    return 6;
  }

  function getSeriesPerPage(layoutMode) {
    if (isShortLandscape()) return 3;
    if (layoutMode === 'portrait') return 4;
    return 6;
  }

  function syncFromRoute(rt) {
    if (!rt) return;
    const wantedSeries = rt.seriesId && seriesById.has(rt.seriesId) ? seriesById.get(rt.seriesId) : null;
    if (!wantedSeries) {
      curSeriesId = null;
      curWorkId = null;
      curBoxPage = Math.max(1, Number(rt.page) || 1);
      return;
    }
    curSeriesId = wantedSeries.id;
    const sIdx = seriesList.findIndex((s) => s.id === wantedSeries.id);
    const boxPer = getBoxPerPage(getStudioLayoutMode());
    if (sIdx >= 0) curBoxPage = Math.floor(sIdx / boxPer) + 1;

    const wantedWork = rt.workId ? wantedSeries.works.find((w) => w.id === rt.workId) : null;
    if (wantedWork) {
      curWorkId = wantedWork.id;
      const wIdx = wantedSeries.works.findIndex((w) => w.id === wantedWork.id);
      const serPer = getSeriesPerPage(getStudioLayoutMode());
      if (wIdx >= 0) curSeriesPage = Math.floor(wIdx / serPer) + 1;
    } else {
      curWorkId = null;
      curSeriesPage = Math.max(1, Number(rt.page) || 1);
    }
  }

  syncFromRoute(initialRoute);

  function resolveArtUrl(layoutMode, forEasel) {
    if (forEasel) {
      if (layoutMode === 'portrait' && station.artAltPortrait) return station.artAltPortrait;
      if (layoutMode === 'square' && station.artAltSquare) return station.artAltSquare;
      return station.artAlt || station.art;
    }
    if (layoutMode === 'portrait' && station.artPortrait) return station.artPortrait;
    if (layoutMode === 'square' && station.artSquare) return station.artSquare;
    return station.art;
  }

  function frameClassForMode(layoutMode) {
    if (layoutMode === 'portrait') return 'v7-portrait-lock-frame';
    if (layoutMode === 'square') return 'v7-square-lock-frame';
    return 'v7-art-lock-frame';
  }

  function sceneModeClassFor(layoutMode) {
    if (layoutMode === 'portrait') return ' is-portrait-art';
    if (layoutMode === 'square') return ' is-square-art';
    return '';
  }

  function emitRoute(push = true) {
    if (curSeriesId && curWorkId) {
      onRouteChange?.({ view: 'works', seriesId: curSeriesId, workId: curWorkId, page: 1 }, { push });
    } else if (curSeriesId) {
      onRouteChange?.({ view: 'works', seriesId: curSeriesId, workId: null, page: curSeriesPage }, { push });
    } else {
      onRouteChange?.({ view: 'works', seriesId: null, workId: null, page: curBoxPage }, { push });
    }
  }

  function stepBackOneLevel() {
    if (curSeriesId && curWorkId) {
      const ser = seriesById.get(curSeriesId);
      if (ser) {
        const wIdx = ser.works.findIndex((w) => w.id === curWorkId);
        const serPer = getSeriesPerPage(getStudioLayoutMode());
        if (wIdx >= 0) curSeriesPage = Math.floor(wIdx / serPer) + 1;
      }
      curWorkId = null;
      sfx?.playPaperRustle?.();
      emitRoute(true);
      render({ focusWorkId: null });
      return true;
    }
    if (curSeriesId) {
      const prevSeriesId = curSeriesId;
      const sIdx = seriesList.findIndex((s) => s.id === prevSeriesId);
      const boxPer = getBoxPerPage(getStudioLayoutMode());
      if (sIdx >= 0) curBoxPage = Math.floor(sIdx / boxPer) + 1;
      curSeriesId = null;
      curWorkId = null;
      sfx?.playPaperRustle?.();
      emitRoute(true);
      render({ focusSeriesId: prevSeriesId });
      return true;
    }
    return false;
  }

  function layoutEaselElements() {
    if (!curSeriesId || !curWorkId) return;
    const ser = seriesById.get(curSeriesId);
    const work = ser?.works.find((w) => w.id === curWorkId);
    if (!work) return;

    const frameEl = mountEl.querySelector('[data-easel-frame]');
    const matEl = mountEl.querySelector('#v7-easel-work-mat');
    const imgEl = mountEl.querySelector('#v7-easel-work-img');
    const plaqueEl = mountEl.querySelector('#v7-easel-plaque');
    if (!frameEl || !matEl || !imgEl) return;

    const layoutMode = getStudioLayoutMode();
    const geom = EASEL_GEOMETRY[layoutMode] || EASEL_GEOMETRY.desktop;
    const vw = window.innerWidth || 1440;
    const vh = window.innerHeight || 900;
    const fr = frameEl.getBoundingClientRect();

    // Exact screen Y of the painted horizontal honey-oak easel ledge, keeping top easel clamp visible above
    const ledgeTopY = fr.top + fr.height * geom.ledgeTopFrac;
    const ledgeBotY = fr.top + fr.height * geom.ledgeBotFrac;

    const hudSafeY = isShortLandscape() ? 52 : 60;
    const clampSafeY = fr.top + fr.height * (geom.minTopFrac || 0.12);
    const topSafeY = Math.max(hudSafeY, clampSafeY);
    const availH = Math.max(96, ledgeTopY - topSafeY);
    const isPhoneControls = vw <= 760;
    const sideReserve = isPhoneControls ? 24 : 152;
    const availW = Math.max(140, Math.min(vw - sideReserve, fr.width * geom.maxSpanFrac));

    const matPad = vw <= 520 ? 6 : 10;
    const matBorder = 2; // 1px top/left + 1px bottom/right on .v7-easel-work-mat
    const maxImgW = Math.max(80, availW - matPad * 2 - matBorder);
    const maxImgH = Math.max(80, availH - matPad * 2 - matBorder);

    // Uncropped, never stretched beyond the original pixel dimensions
    const scale = Math.min(maxImgW / work.width, maxImgH / work.height, 1.0);
    const dispW = Math.max(1, Math.round(work.width * scale));
    const dispH = Math.max(1, Math.round(work.height * scale));
    const totalW = dispW + matPad * 2 + matBorder;
    const totalH = dispH + matPad * 2 + matBorder;

    matEl.style.width = `${totalW}px`;
    matEl.style.height = `${totalH}px`;
    matEl.style.padding = `${matPad}px`;
    matEl.style.top = `${Math.round(ledgeTopY - totalH + 2)}px`;
    imgEl.style.width = `${dispW}px`;
    imgEl.style.height = `${dispH}px`;
    imgEl.setAttribute('sizes', `${dispW}px`);

    if (plaqueEl) {
      const floorBandTop = Math.max(ledgeBotY + 6, vh * 0.72);
      const maxBottomSpace = Math.max(10, vh - floorBandTop - 10);
      plaqueEl.style.top = `${Math.round(Math.min(ledgeBotY + 10, vh - 86))}px`;
      plaqueEl.style.maxHeight = `${Math.max(58, Math.round(maxBottomSpace + 24))}px`;
    }
  }

  function renderEasel(layoutMode, isZh, langKey) {
    const ser = seriesById.get(curSeriesId);
    const workIdx = ser ? ser.works.findIndex((w) => w.id === curWorkId) : -1;
    const work = workIdx >= 0 ? ser.works[workIdx] : null;
    if (!ser || !work) {
      curWorkId = null;
      render();
      return;
    }

    const artUrl = resolveArtUrl(layoutMode, true);
    const frameCls = frameClassForMode(layoutMode);
    const sceneModeCls = sceneModeClassFor(layoutMode);

    const backLabel = isZh ? `返回《${ser.name.zh}》` : `Back to ${ser.name.en}`;
    const prevLabel = isZh ? '上一幅作品' : 'Previous work';
    const nextLabel = isZh ? '下一幅作品' : 'Next work';

    // Select default src (~1600 tier) + full srcset of public sizes (never originals!)
    const preferredSrcSize = work.sizes.find((sz) => Math.max(sz.w, sz.h) >= 1200 && Math.max(sz.w, sz.h) <= 1800)
      || work.sizes[work.sizes.length - 1];
    const srcUrl = joinPictureUrl(worksData.baseUrl, preferredSrcSize.path);
    const srcsetStr = work.sizes
      .map((sz) => `${escapeHtml(joinPictureUrl(worksData.baseUrl, sz.path))} ${sz.w}w`)
      .join(', ');

    const titleText = work.title ? (work.title[langKey] || '').trim() : '';
    const yearText = work.year ? String(work.year).trim() : '';
    const noteText = work.note ? (work.note[langKey] || '').trim() : '';
    const altText = work.alt ? (work.alt[langKey] || '') : titleText;

    const hasHead = Boolean(titleText || yearText);
    const hasPrevNext = ser.works.length > 1;

    mountEl.innerHTML = `
      <div class="v7-object-scene v7-easel-scene${sceneModeCls}" data-station="works" data-works-mode="easel">
        ${renderPaperCornerBack(backLabel)}
        <div class="${frameCls} v7-easel-art-frame" data-easel-frame style="background-image:url('${escapeHtml(artUrl)}')"></div>

        <figure class="v7-easel-work-mat" id="v7-easel-work-mat">
          <img
            class="v7-easel-work-img"
            id="v7-easel-work-img"
            data-easel-work="${escapeHtml(work.id)}"
            src="${escapeHtml(srcUrl)}"
            srcset="${srcsetStr}"
            sizes="900px"
            width="${work.width}"
            height="${work.height}"
            alt="${escapeHtml(altText)}"
          >
        </figure>

        ${hasPrevNext ? `
          <button type="button" class="v7-hud-medallion v7-easel-nav-btn is-prev" id="v7-easel-prev"
            aria-label="${escapeHtml(prevLabel)}"${workIdx <= 0 ? ' disabled' : ''}>
            <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 6L7 11l6 5"/><path d="M8 11h8"/></svg>
          </button>
          <button type="button" class="v7-hud-medallion v7-easel-nav-btn is-next" id="v7-easel-next"
            aria-label="${escapeHtml(nextLabel)}"${workIdx >= ser.works.length - 1 ? ' disabled' : ''}>
            <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 5-6 5"/><path d="M14 11H6"/></svg>
          </button>
        ` : ''}

        <aside class="v7-easel-plaque" id="v7-easel-plaque" aria-label="${escapeHtml(titleText || ser.name[langKey])}">
          ${hasHead ? `
            <div class="v7-easel-head">
              ${titleText ? `<h2 class="v7-easel-title">${escapeHtml(titleText)}</h2>` : ''}
              ${yearText ? `<span class="v7-easel-year">${escapeHtml(yearText)}</span>` : ''}
            </div>
          ` : ''}
          ${noteText ? `<p class="v7-easel-note">${escapeHtml(noteText)}</p>` : ''}
          <div class="v7-easel-meta">
            <span class="v7-easel-pos">${workIdx + 1} / ${ser.works.length}</span>
            <span class="v7-easel-dot" aria-hidden="true">·</span>
            <button type="button" class="v7-easel-series-link" id="v7-easel-to-series">${escapeHtml(ser.name[langKey])}</button>
          </div>
        </aside>
      </div>
    `;

    layoutEaselElements();

    mountEl.querySelector('#v7-station-back')?.addEventListener('click', () => {
      stepBackOneLevel();
    }, { signal });

    mountEl.querySelector('#v7-easel-to-series')?.addEventListener('click', () => {
      stepBackOneLevel();
    }, { signal });

    mountEl.querySelector('#v7-easel-prev')?.addEventListener('click', () => {
      if (workIdx > 0) {
        curWorkId = ser.works[workIdx - 1].id;
        sfx?.playPaperRustle?.();
        emitRoute(true);
        render({ focusSelector: '#v7-easel-prev:not(:disabled), #v7-easel-next' });
      }
    }, { signal });

    mountEl.querySelector('#v7-easel-next')?.addEventListener('click', () => {
      if (workIdx < ser.works.length - 1) {
        curWorkId = ser.works[workIdx + 1].id;
        sfx?.playPaperRustle?.();
        emitRoute(true);
        render({ focusSelector: '#v7-easel-next:not(:disabled), #v7-easel-prev' });
      }
    }, { signal });

    wireBackdropDismiss(mountEl, () => stepBackOneLevel(), signal);
  }

  function renderSeries(layoutMode, isZh, langKey) {
    const ser = seriesById.get(curSeriesId);
    if (!ser) {
      curSeriesId = null;
      render();
      return;
    }

    const artUrl = resolveArtUrl(layoutMode, false);
    const frameCls = frameClassForMode(layoutMode);
    const sceneModeCls = sceneModeClassFor(layoutMode);
    const perPage = getSeriesPerPage(layoutMode);
    const totalPages = Math.max(1, Math.ceil(ser.works.length / perPage));
    curSeriesPage = Math.max(1, Math.min(curSeriesPage, totalPages));

    const startIdx = (curSeriesPage - 1) * perPage;
    const visibleWorks = ser.works.slice(startIdx, startIdx + perPage);

    const backLabel = isZh ? '返回作品匣' : 'Back to Portfolio Box';
    const boxCrumb = isZh ? '← 作品匣' : '← Portfolio box';
    const countText = isZh
      ? `${ser.works.length} 幅`
      : `${ser.works.length} ${ser.works.length === 1 ? 'work' : 'works'}`;

    const tilesHtml = visibleWorks.map((w) => {
      // Contact sheet requests ONLY the smallest public size (~640px) for visible works on the current page
      const thumbSize = w.sizes[0];
      const thumbUrl = joinPictureUrl(worksData.baseUrl, thumbSize.path);
      const titleText = w.title ? (w.title[langKey] || '').trim() : '';
      const yearText = w.year ? String(w.year).trim() : '';
      const altText = w.alt ? (w.alt[langKey] || '') : titleText;
      const captionText = titleText || yearText || '';
      const ariaLabel = [titleText, yearText, altText && altText !== titleText ? altText : '']
        .filter(Boolean)
        .join(' · ') || ser.name[langKey];

      return `
        <button type="button" class="v7-portfolio-work-tile" data-work-id="${escapeHtml(w.id)}" aria-label="${escapeHtml(ariaLabel)}">
          <span class="v7-portfolio-thumb-well">
            <img
              class="v7-portfolio-thumb-img"
              src="${escapeHtml(thumbUrl)}"
              alt="${escapeHtml(altText)}"
              width="${thumbSize.w}"
              height="${thumbSize.h}"
              decoding="async"
            >
          </span>
          ${captionText ? `<span class="v7-portfolio-tile-cap">${escapeHtml(captionText)}</span>` : ''}
        </button>
      `;
    }).join('');

    const slotCount = layoutMode === 'portrait' ? 6 : 5;
    const activeSeriesIdx = seriesList.findIndex((s) => s.id === ser.id);
    const compartmentHitsHtml = Array.from({ length: slotCount }, (_, slotIdx) => {
      const targetSeries = seriesList[slotIdx] || null;
      if (!targetSeries) return `<span class="v7-portfolio-slot-empty" aria-hidden="true"></span>`;
      const isActive = slotIdx === activeSeriesIdx;
      return `<button type="button" class="v7-portfolio-slot-hit${isActive ? ' is-active' : ''}" data-slot-series="${escapeHtml(targetSeries.id)}" tabindex="-1" aria-hidden="true"></button>`;
    }).join('');

    mountEl.innerHTML = `
      <div class="v7-object-scene v7-portfolio-scene${sceneModeCls}" data-station="works" data-works-mode="series">
        ${renderPaperCornerBack(backLabel)}
        <div class="${frameCls} v7-portfolio-art-frame" style="background-image:url('${escapeHtml(artUrl)}')">
          <div class="v7-portfolio-box-slots" aria-hidden="true">${compartmentHitsHtml}</div>
          <section class="v7-portfolio-sheet is-series-sheet" aria-labelledby="v7-portfolio-series-title">
            <header class="v7-portfolio-masthead">
              <div class="v7-portfolio-kicker-row">
                <button type="button" class="v7-portfolio-crumb-btn" id="v7-portfolio-to-box">${escapeHtml(boxCrumb)}</button>
                <span class="v7-portfolio-count">${escapeHtml(countText)}</span>
              </div>
              <h2 class="v7-portfolio-heading" id="v7-portfolio-series-title">${escapeHtml(ser.name[langKey])}</h2>
            </header>

            <div class="v7-portfolio-grid" data-tile-count="${visibleWorks.length}">
              ${tilesHtml}
            </div>

            ${totalPages > 1 ? `
              <footer class="v7-portfolio-foot">
                ${renderInkTurnArrow(-1, 'v7-series-prev', isZh ? '上一页' : 'Previous page', curSeriesPage <= 1)}
                <span class="v7-folio-num">${curSeriesPage} / ${totalPages}</span>
                ${renderInkTurnArrow(1, 'v7-series-next', isZh ? '下一页' : 'Next page', curSeriesPage >= totalPages)}
              </footer>
            ` : ''}
          </section>
        </div>
      </div>
    `;

    mountEl.querySelector('#v7-station-back')?.addEventListener('click', () => {
      stepBackOneLevel();
    }, { signal });

    mountEl.querySelector('#v7-portfolio-to-box')?.addEventListener('click', () => {
      stepBackOneLevel();
    }, { signal });

    mountEl.querySelectorAll('[data-slot-series]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.slotSeries;
        if (sid && seriesById.has(sid) && sid !== curSeriesId) {
          curSeriesId = sid;
          curWorkId = null;
          curSeriesPage = 1;
          sfx?.playPaperRustle?.();
          emitRoute(true);
          render();
        }
      }, { signal });
    });

    mountEl.querySelectorAll('[data-work-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wid = btn.dataset.workId;
        if (!wid) return;
        curWorkId = wid;
        sfx?.playPaperRustle?.();
        emitRoute(true);
        // Preload easel backdrop before rendering so transition is crisp
        const easelArt = resolveArtUrl(getStudioLayoutMode(), true);
        const img = new Image();
        img.onload = () => {
          if (!signal?.aborted && curWorkId === wid) render({ focusSelector: '#v7-easel-next:not(:disabled), #v7-easel-prev:not(:disabled), #v7-easel-to-series' });
        };
        img.onerror = () => {
          if (!signal?.aborted && curWorkId === wid) render();
        };
        img.src = easelArt;
      }, { signal });
    });

    mountEl.querySelector('#v7-series-prev')?.addEventListener('click', () => {
      if (curSeriesPage > 1) {
        curSeriesPage--;
        sfx?.playPaperRustle?.();
        emitRoute(true);
        render({ focusSelector: '#v7-series-prev:not(:disabled), #v7-series-next' });
      }
    }, { signal });

    mountEl.querySelector('#v7-series-next')?.addEventListener('click', () => {
      if (curSeriesPage < totalPages) {
        curSeriesPage++;
        sfx?.playPaperRustle?.();
        emitRoute(true);
        render({ focusSelector: '#v7-series-next:not(:disabled), #v7-series-prev' });
      }
    }, { signal });

    wireBackdropDismiss(mountEl, () => stepBackOneLevel(), signal);
  }

  function renderBox(layoutMode, isZh, langKey) {
    const artUrl = resolveArtUrl(layoutMode, false);
    const frameCls = frameClassForMode(layoutMode);
    const sceneModeCls = sceneModeClassFor(layoutMode);
    const perPage = getBoxPerPage(layoutMode);
    const totalPages = Math.max(1, Math.ceil(seriesList.length / perPage));
    curBoxPage = Math.max(1, Math.min(curBoxPage, totalPages));

    const startIdx = (curBoxPage - 1) * perPage;
    const visibleSeries = seriesList.slice(startIdx, startIdx + perPage);

    const totalWorks = worksData.totalWorks ?? seriesList.reduce((acc, s) => acc + s.works.length, 0);
    const mastheadKicker = isZh ? '画室作品匣' : 'PORTFOLIO BOX';
    const mastheadCount = isZh
      ? `${seriesList.length} 个系列 · ${totalWorks} 幅`
      : `${seriesList.length} ${seriesList.length === 1 ? 'series' : 'series'} · ${totalWorks} ${totalWorks === 1 ? 'work' : 'works'}`;

    const rowsHtml = visibleSeries.map((s, idx) => {
      const globalNum = String(startIdx + idx + 1).padStart(2, '0');
      const yrSpan = formatSeriesYearSpan(s.works);
      const countLabel = isZh
        ? `${s.works.length} 幅`
        : `${s.works.length} ${s.works.length === 1 ? 'work' : 'works'}`;
      const metaLabel = yrSpan ? `${yrSpan} · ${countLabel}` : countLabel;

      return `
        <li class="v7-portfolio-series-li">
          <button type="button" class="v7-portfolio-series-btn" data-series-id="${escapeHtml(s.id)}">
            <span class="v7-portfolio-series-num">${escapeHtml(globalNum)}</span>
            <span class="v7-portfolio-series-name">${escapeHtml(s.name[langKey])}</span>
            <span class="v7-portfolio-series-dots" aria-hidden="true"></span>
            <span class="v7-portfolio-series-meta">${escapeHtml(metaLabel)}</span>
          </button>
        </li>
      `;
    }).join('');

    const slotCount = layoutMode === 'portrait' ? 6 : 5;
    const compartmentHitsHtml = Array.from({ length: slotCount }, (_, slotIdx) => {
      const targetSeries = visibleSeries[slotIdx] || null;
      if (!targetSeries) return `<span class="v7-portfolio-slot-empty" aria-hidden="true"></span>`;
      return `<button type="button" class="v7-portfolio-slot-hit" data-slot-series="${escapeHtml(targetSeries.id)}" tabindex="-1" aria-hidden="true"></button>`;
    }).join('');

    mountEl.innerHTML = `
      <div class="v7-object-scene v7-portfolio-scene${sceneModeCls}" data-station="works" data-works-mode="box">
        ${renderPaperCornerBack(station.returnLabel[langKey])}
        <div class="${frameCls} v7-portfolio-art-frame" style="background-image:url('${escapeHtml(artUrl)}')">
          <div class="v7-portfolio-box-slots" aria-hidden="true">${compartmentHitsHtml}</div>
          <section class="v7-portfolio-sheet is-box-sheet" aria-labelledby="v7-portfolio-box-heading">
            <header class="v7-portfolio-masthead">
              <div class="v7-portfolio-kicker-row">
                <h2 class="v7-portfolio-kicker" id="v7-portfolio-box-heading">${escapeHtml(mastheadKicker)}</h2>
                <span class="v7-portfolio-count">${escapeHtml(mastheadCount)}</span>
              </div>
            </header>

            <ol class="v7-portfolio-series-list">
              ${rowsHtml}
            </ol>

            ${totalPages > 1 ? `
              <footer class="v7-portfolio-foot">
                ${renderInkTurnArrow(-1, 'v7-box-prev', isZh ? '上一页' : 'Previous page', curBoxPage <= 1)}
                <span class="v7-folio-num">${curBoxPage} / ${totalPages}</span>
                ${renderInkTurnArrow(1, 'v7-box-next', isZh ? '下一页' : 'Next page', curBoxPage >= totalPages)}
              </footer>
            ` : ''}
          </section>
        </div>
      </div>
    `;

    mountEl.querySelector('#v7-station-back')?.addEventListener('click', () => onExit(), { signal });

    const openSeries = (sid) => {
      if (!sid || !seriesById.has(sid)) return;
      curSeriesId = sid;
      curWorkId = null;
      curSeriesPage = 1;
      sfx?.playPaperRustle?.();
      emitRoute(true);
      render({ focusSelector: '.v7-portfolio-work-tile, #v7-portfolio-to-box' });
    };

    mountEl.querySelectorAll('[data-series-id]').forEach((btn) => {
      btn.addEventListener('click', () => openSeries(btn.dataset.seriesId), { signal });
    });

    mountEl.querySelectorAll('[data-slot-series]').forEach((btn) => {
      btn.addEventListener('click', () => openSeries(btn.dataset.slotSeries), { signal });
    });

    mountEl.querySelector('#v7-box-prev')?.addEventListener('click', () => {
      if (curBoxPage > 1) {
        curBoxPage--;
        sfx?.playPaperRustle?.();
        emitRoute(true);
        render({ focusSelector: '#v7-box-prev:not(:disabled), #v7-box-next' });
      }
    }, { signal });

    mountEl.querySelector('#v7-box-next')?.addEventListener('click', () => {
      if (curBoxPage < totalPages) {
        curBoxPage++;
        sfx?.playPaperRustle?.();
        emitRoute(true);
        render({ focusSelector: '#v7-box-next:not(:disabled), #v7-box-prev' });
      }
    }, { signal });

    wireBackdropDismiss(mountEl, onExit, signal);
  }

  function render({ focusSeriesId = null, focusSelector = null } = {}) {
    const isZh = getLang() === 'zh';
    const langKey = isZh ? 'zh' : 'en';
    const layoutMode = getStudioLayoutMode();

    if (curSeriesId && curWorkId) {
      renderEasel(layoutMode, isZh, langKey);
    } else if (curSeriesId) {
      renderSeries(layoutMode, isZh, langKey);
    } else {
      renderBox(layoutMode, isZh, langKey);
    }

    if (focusSeriesId) {
      const btn = mountEl.querySelector(`[data-series-id="${CSS.escape(focusSeriesId)}"]`);
      btn?.focus({ preventScroll: true });
    } else if (focusSelector) {
      mountEl.querySelector(focusSelector)?.focus({ preventScroll: true });
    }
  }

  window.addEventListener('keydown', (e) => {
    if (!curSeriesId || !curWorkId) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) return;
    const ser = seriesById.get(curSeriesId);
    if (!ser || ser.works.length <= 1) return;
    const idx = ser.works.findIndex((w) => w.id === curWorkId);
    if (e.key === 'ArrowLeft' && idx > 0) {
      e.preventDefault();
      curWorkId = ser.works[idx - 1].id;
      sfx?.playPaperRustle?.();
      emitRoute(true);
      render();
    } else if (e.key === 'ArrowRight' && idx >= 0 && idx < ser.works.length - 1) {
      e.preventDefault();
      curWorkId = ser.works[idx + 1].id;
      sfx?.playPaperRustle?.();
      emitRoute(true);
      render();
    }
  }, { signal });

  let lastLayoutMode = getStudioLayoutMode();
  let lastShort = isShortLandscape();
  window.addEventListener('resize', () => {
    const nowMode = getStudioLayoutMode();
    const nowShort = isShortLandscape();
    if (nowMode !== lastLayoutMode || nowShort !== lastShort) {
      lastLayoutMode = nowMode;
      lastShort = nowShort;
      render();
    } else if (curSeriesId && curWorkId) {
      layoutEaselElements();
    }
  }, { signal });

  mountEl.addEventListener('v7:lang', () => render(), { signal });
  sfx?.playPaperRustle?.();
  render();

  return {
    applyRoute(rt) {
      syncFromRoute(rt);
      render();
    },
    handleBack() {
      return stepBackOneLevel();
    },
    destroy() {},
  };
}

function mountPodcastBooth(mountEl, { station, data, getLang, sfx, signal, onExit }) {
  function isPhonePortrait() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    return h >= 521 && (w / Math.max(1, h)) <= 0.72;
  }

  function render() {
    const isZh = getLang() === 'zh';
    const deck = data.podcastDeck;
    const isPortrait = isPhonePortrait();
    const artUrl = (isPortrait && station.artPortrait) ? station.artPortrait : station.art;
    const descText = deck.sentence ? (deck.sentence[isZh ? 'zh' : 'en'] || '').trim() : '';

    const cardHtml = `
      <article class="v7-podcast-card-ink${descText ? '' : ' is-compact-card'}" aria-label="${escapeHtml(deck.title[isZh ? 'zh' : 'en'])}">
        <h2 class="v7-podcast-card-title">${escapeHtml(deck.title[isZh ? 'zh' : 'en'])}</h2>
        ${descText ? `<p class="v7-podcast-card-desc">${escapeHtml(descText)}</p>` : ''}
        <div class="v7-podcast-card-foot">
          <a class="v7-podcast-card-link" href="${escapeHtml(deck.podcastUrl)}" target="_blank" rel="noopener">
            ${escapeHtml(deck.listenLabel[isZh ? 'zh' : 'en'])}
          </a>
        </div>
      </article>
    `;

    mountEl.innerHTML = isPortrait
      ? `
        <div class="v7-object-scene v7-podcast-scene is-portrait-art" data-station="podcast">
          ${renderPaperCornerBack(station.returnLabel[isZh ? 'zh' : 'en'])}
          <div class="v7-portrait-lock-frame v7-podcast-portrait-frame" style="background-image:url('${escapeHtml(artUrl)}')">
            ${cardHtml}
          </div>
        </div>
      `
      : `
        <div class="v7-object-scene v7-podcast-scene" data-station="podcast">
          ${renderPaperCornerBack(station.returnLabel[isZh ? 'zh' : 'en'])}
          <div class="v7-art-lock-frame v7-podcast-art-frame" style="background-image:url('${escapeHtml(artUrl)}')">
            ${cardHtml}
          </div>
        </div>
      `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit(), { signal });
    wireBackdropDismiss(mountEl, onExit, signal);
  }

  let lastPortrait = isPhonePortrait();
  window.addEventListener('resize', () => {
    const nowP = isPhonePortrait();
    if (nowP !== lastPortrait) {
      lastPortrait = nowP;
      render();
    }
  }, { signal });

  mountEl.addEventListener('v7:lang', render, { signal });
  sfx.playTapeClunk();
  render();
}
