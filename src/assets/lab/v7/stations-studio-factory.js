// In-World Direct-Object Close-Up Stations for Room 3 (Studio & Podcast Corner)
// 1. Studio Portfolio Box & Easel (studio-portfolio):
//    - Open Portfolio Box (#works): each series shown by its first picture as an uncropped print (large when few,
//      at most 6 per page), with the series name and number of works below it.
//    - Open Series (#works/<seriesId>): paginated uncropped prints of that series (tidy with 3 or 300 works).
//    - Easel (#works/<seriesId>/<workId>): real uncropped, un-repainted picture resting on the painted honey-oak
//      easel ledge, with a painted paper label tacked onto the easel's wooden cross-board when title, year, or text
//      is present (and no label at all when none are given).
//    - One way back only (top-left round brass button: work -> series -> box -> room); arrows leading nowhere are omitted.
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

function renderPagerFoot(curPage, totalPages, prevId, nextId, isZh) {
  if (totalPages <= 1) return '';
  const prevHtml = curPage > 1
    ? renderInkTurnArrow(-1, prevId, isZh ? '上一页' : 'Previous page')
    : '<span aria-hidden="true"></span>';
  const nextHtml = curPage < totalPages
    ? renderInkTurnArrow(1, nextId, isZh ? '下一页' : 'Next page')
    : '<span aria-hidden="true"></span>';
  return `
    <footer class="v7-portfolio-foot">
      ${prevHtml}
      <span class="v7-folio-num">${curPage} / ${totalPages}</span>
      ${nextHtml}
    </footer>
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

function isWideWorkForPhoneTray(work) {
  if (!work) return false;
  return (work.width / Math.max(1, work.height)) > 1.15;
}

function joinPictureUrl(baseUrl, relPath) {
  const cleanRel = String(relPath || '').replace(/^\/+/, '');
  if (!baseUrl) return `/${cleanRel}`;
  return `${String(baseUrl).replace(/\/+$/, '')}/${cleanRel}`;
}

// Measured sepia-ink ledge & solid honey-oak wooden apron cross-board coordinates across the 4 easel paintings
const EASEL_GEOMETRY = {
  desktop: {
    ledgeTopFrac: 0.6389,
    apronTopFrac: 0.6997,
    apronBotFrac: 0.8439,
    apronWidthFrac: 0.202,
    maxSpanFrac: 0.56,
    minTopFrac: 0.068,
  },
  square: {
    ledgeTopFrac: 0.6736,
    apronTopFrac: 0.7380,
    apronBotFrac: 0.8060,
    apronWidthFrac: 0.42,
    maxSpanFrac: 0.74,
    minTopFrac: 0.075,
  },
  portrait: {
    ledgeTopFrac: 0.5826,
    apronTopFrac: 0.6435,
    apronBotFrac: 0.7075,
    apronWidthFrac: 0.50,
    maxSpanFrac: 0.84,
    minTopFrac: 0.125,
  },
  portraitMid: {
    ledgeTopFrac: 0.5253,
    apronTopFrac: 0.5865,
    apronBotFrac: 0.6480,
    apronWidthFrac: 0.50,
    maxSpanFrac: 0.84,
    minTopFrac: 0.140,
  },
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
  let resizeObs = null;

  function getGridPerPage(layoutMode) {
    if (isShortLandscape()) return 3;
    if (layoutMode === 'portrait') return 4;
    return 6;
  }

  function syncFromRoute(rt) {
    if (!rt) return;
    const layoutMode = getStudioLayoutMode();
    const per = getGridPerPage(layoutMode);
    const wantedSeries = rt.seriesId && seriesById.has(rt.seriesId) ? seriesById.get(rt.seriesId) : null;
    if (!wantedSeries) {
      curSeriesId = null;
      curWorkId = null;
      curBoxPage = Math.max(1, Number(rt.page) || 1);
      return;
    }
    curSeriesId = wantedSeries.id;
    const sIdx = seriesList.findIndex((s) => s.id === wantedSeries.id);
    if (sIdx >= 0) curBoxPage = Math.floor(sIdx / per) + 1;

    const wantedWork = rt.workId ? wantedSeries.works.find((w) => w.id === rt.workId) : null;
    if (wantedWork) {
      curWorkId = wantedWork.id;
      const wIdx = wantedSeries.works.findIndex((w) => w.id === wantedWork.id);
      if (wIdx >= 0) curSeriesPage = Math.floor(wIdx / per) + 1;
    } else {
      curWorkId = null;
      curSeriesPage = Math.max(1, Number(rt.page) || 1);
    }
  }

  syncFromRoute(initialRoute);

  function resolveEaselVariantKey(layoutMode, work) {
    if (layoutMode === 'portrait' && isWideWorkForPhoneTray(work) && station.artAltPortraitMid) {
      return 'portraitMid';
    }
    return layoutMode;
  }

  function resolveArtUrl(layoutMode, forEasel, work = null) {
    if (forEasel) {
      const variant = resolveEaselVariantKey(layoutMode, work);
      if (variant === 'portraitMid' && station.artAltPortraitMid) return station.artAltPortraitMid;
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
    const per = getGridPerPage(getStudioLayoutMode());
    if (curSeriesId && curWorkId) {
      const prevWorkId = curWorkId;
      const ser = seriesById.get(curSeriesId);
      if (ser) {
        const wIdx = ser.works.findIndex((w) => w.id === curWorkId);
        if (wIdx >= 0) curSeriesPage = Math.floor(wIdx / per) + 1;
      }
      curWorkId = null;
      sfx?.playPaperRustle?.();
      emitRoute(true);
      render({ focusSelector: `[data-work-id="${CSS.escape(prevWorkId)}"], #v7-station-back` });
      return true;
    }
    if (curSeriesId) {
      const prevSeriesId = curSeriesId;
      const sIdx = seriesList.findIndex((s) => s.id === prevSeriesId);
      if (sIdx >= 0) curBoxPage = Math.floor(sIdx / per) + 1;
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
    const variantKey = resolveEaselVariantKey(layoutMode, work);
    const geom = EASEL_GEOMETRY[variantKey] || EASEL_GEOMETRY.desktop;
    const vw = window.innerWidth || 1440;
    const vh = window.innerHeight || 900;
    const shortLand = isShortLandscape();
    const isTabletLand = vw <= 1180 && vh >= 521 && vh <= 860 && vw > vh;

    // Compute exact proportional cover frame from (vw, vh) so stale 100dvh layout frames never misplace the artwork
    let frameW;
    let frameH;
    let centerY = vh * 0.5;
    if (layoutMode === 'portrait') {
      frameW = Math.max(vw, (vh * 9) / 16);
      frameH = Math.max(vh, (vw * 16) / 9);
    } else if (layoutMode === 'square') {
      frameW = Math.max(vw, (vh * 3) / 4);
      frameH = Math.max(vh, (vw * 4) / 3);
    } else if (isTabletLand) {
      // Scale 16:9 easel proportionally by 1.10x anchored at top=0 so the ledge sits lower with zero top/bottom gap
      frameH = Math.max(vh * 1.10, (vw * 9) / 16);
      frameW = (frameH * 16) / 9;
      centerY = frameH * 0.5;
    } else {
      frameW = Math.max(vw, (vh * 16) / 9);
      frameH = Math.max(vh, (vw * 9) / 16);
      if (shortLand) centerY = vh * 0.5 + 14;
    }
    const frameTop = centerY - frameH * 0.5;
    frameEl.style.width = `${Math.round(frameW)}px`;
    frameEl.style.height = `${Math.round(frameH)}px`;
    frameEl.style.top = `${Math.round(centerY)}px`;

    // Exact screen Y of the painted horizontal honey-oak easel ledge
    const ledgeTopY = frameTop + frameH * geom.ledgeTopFrac;

    // On short landscape (e.g. 844x390) and tablet landscape (e.g. 1024x768), corner HUD buttons occupy only
    // x < 64 and x > vw - 116, leaving the wide center clear near the top so the work dominates the screen.
    const hudSafeY = shortLand ? 10 : (isTabletLand ? 20 : 54);
    const clampSafeY = frameTop + frameH * (geom.minTopFrac || 0.08);
    const topSafeY = (shortLand || isTabletLand) ? hudSafeY : Math.max(hudSafeY, clampSafeY);
    const availH = Math.max(96, ledgeTopY - topSafeY);

    const isPhoneControls = vw <= 760 && !shortLand;
    const sideReserve = isPhoneControls ? 22 : (shortLand ? 132 : 144);
    const spanFrac = (vw <= 1180 && layoutMode === 'desktop') ? Math.max(geom.maxSpanFrac, 0.62) : geom.maxSpanFrac;
    const availW = Math.max(140, Math.min(vw - sideReserve, frameW * spanFrac));

    const matPad = (vw <= 520 || shortLand) ? 5 : (isTabletLand ? 8 : 9);
    const matBorder = 2;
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

    // Fix the painted paper label strictly onto the painted honey-oak wooden apron cross-board of the easel
    if (plaqueEl) {
      const apronTopY = frameTop + frameH * geom.apronTopFrac;
      const apronBotY = frameTop + frameH * geom.apronBotFrac;
      const apronH = Math.max(36, apronBotY - apronTopY);
      const apronMaxW = Math.round(
        Math.min(
          frameW * geom.apronWidthFrac,
          isPhoneControls ? vw - 116 : vw - 144
        )
      );
      const refApronW = 323; // 1600px * 0.202 reference desktop apron width
      const easelScale = (layoutMode === 'desktop' && !shortLand)
        ? Math.max(0.88, Math.min(2.6, apronMaxW / refApronW))
        : 1;
      plaqueEl.style.setProperty('--v7-easel-scale', easelScale.toFixed(4));
      plaqueEl.style.maxWidth = `${Math.max(148, apronMaxW)}px`;
      plaqueEl.style.minWidth = `${Math.max(124, Math.min(apronMaxW, Math.round(apronMaxW * 0.72)))}px`;

      // Measure natural height after width constraint and center vertically inside the solid wooden apron board
      const pRect = plaqueEl.getBoundingClientRect();
      const centeredTop = apronTopY + (apronH - pRect.height) * 0.5;
      const clampedTop = Math.min(Math.max(apronTopY - 4, centeredTop), vh - pRect.height - 4);
      plaqueEl.style.top = `${Math.round(clampedTop)}px`;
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

    const artUrl = resolveArtUrl(layoutMode, true, work);
    const labelArtUrl = station.labelArt || '/assets/lab/v7/art/easel-paper-label.webp';
    const frameCls = frameClassForMode(layoutMode);
    const sceneModeCls = sceneModeClassFor(layoutMode);
    const midCls = resolveEaselVariantKey(layoutMode, work) === 'portraitMid' ? ' is-raised-tray' : '';

    const backLabel = isZh ? `返回《${ser.name.zh}》` : `Back to ${ser.name.en}`;
    const prevLabel = isZh ? '上一幅作品' : 'Previous work';
    const nextLabel = isZh ? '下一幅作品' : 'Next work';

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
    const hasLabel = Boolean(titleText || yearText || noteText);
    const hasPrev = workIdx > 0;
    const hasNext = workIdx < ser.works.length - 1;

    mountEl.innerHTML = `
      <div class="v7-object-scene v7-easel-scene${sceneModeCls}${midCls}" data-station="works" data-works-mode="easel">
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

        ${hasPrev ? `
          <button type="button" class="v7-hud-medallion v7-easel-nav-btn is-prev" id="v7-easel-prev"
            aria-label="${escapeHtml(prevLabel)}">
            <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 6L7 11l6 5"/><path d="M8 11h8"/></svg>
          </button>
        ` : ''}
        ${hasNext ? `
          <button type="button" class="v7-hud-medallion v7-easel-nav-btn is-next" id="v7-easel-next"
            aria-label="${escapeHtml(nextLabel)}">
            <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 5-6 5"/><path d="M14 11H6"/></svg>
          </button>
        ` : ''}

        ${hasLabel ? `
          <aside class="v7-easel-plaque" id="v7-easel-plaque"
            style="background-image:url('${escapeHtml(labelArtUrl)}')"
            aria-label="${escapeHtml(titleText || yearText || noteText)}">
            ${hasHead ? `
              <div class="v7-easel-head">
                ${titleText ? `<h2 class="v7-easel-title">${escapeHtml(titleText)}</h2>` : ''}
                ${yearText ? `<span class="v7-easel-year">${escapeHtml(yearText)}</span>` : ''}
              </div>
            ` : ''}
            ${noteText ? `<p class="v7-easel-note">${escapeHtml(noteText)}</p>` : ''}
          </aside>
        ` : ''}
      </div>
    `;

    layoutEaselElements();
    const easelFrameEl = mountEl.querySelector('[data-easel-frame]');
    if (easelFrameEl && resizeObs) {
      resizeObs.observe(easelFrameEl);
    }

    mountEl.querySelector('#v7-station-back')?.addEventListener('click', () => {
      stepBackOneLevel();
    }, { signal });

    mountEl.querySelector('#v7-easel-prev')?.addEventListener('click', () => {
      if (workIdx > 0) {
        const nextWork = ser.works[workIdx - 1];
        curWorkId = nextWork.id;
        sfx?.playPaperRustle?.();
        emitRoute(true);
        const targetArt = resolveArtUrl(getStudioLayoutMode(), true, nextWork);
        if (targetArt !== artUrl) {
          const im = new Image();
          im.onload = im.onerror = () => { if (!signal?.aborted) render({ focusSelector: '#v7-easel-prev, #v7-easel-next, #v7-station-back' }); };
          im.src = targetArt;
        } else {
          render({ focusSelector: '#v7-easel-prev, #v7-easel-next, #v7-station-back' });
        }
      }
    }, { signal });

    mountEl.querySelector('#v7-easel-next')?.addEventListener('click', () => {
      if (workIdx < ser.works.length - 1) {
        const nextWork = ser.works[workIdx + 1];
        curWorkId = nextWork.id;
        sfx?.playPaperRustle?.();
        emitRoute(true);
        const targetArt = resolveArtUrl(getStudioLayoutMode(), true, nextWork);
        if (targetArt !== artUrl) {
          const im = new Image();
          im.onload = im.onerror = () => { if (!signal?.aborted) render({ focusSelector: '#v7-easel-next, #v7-easel-prev, #v7-station-back' }); };
          im.src = targetArt;
        } else {
          render({ focusSelector: '#v7-easel-next, #v7-easel-prev, #v7-station-back' });
        }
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
    const perPage = getGridPerPage(layoutMode);
    const totalPages = Math.max(1, Math.ceil(ser.works.length / perPage));
    curSeriesPage = Math.max(1, Math.min(curSeriesPage, totalPages));

    const startIdx = (curSeriesPage - 1) * perPage;
    const visibleWorks = ser.works.slice(startIdx, startIdx + perPage);
    const backLabel = isZh ? '返回作品匣' : 'Back to Portfolio Box';

    const tilesHtml = visibleWorks.map((w) => {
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
              <h2 class="v7-portfolio-heading" id="v7-portfolio-series-title">${escapeHtml(ser.name[langKey])}</h2>
            </header>

            <div class="v7-portfolio-grid" data-tile-count="${visibleWorks.length}">
              ${tilesHtml}
            </div>

            ${renderPagerFoot(curSeriesPage, totalPages, 'v7-series-prev', 'v7-series-next', isZh)}
          </section>
        </div>
      </div>
    `;

    mountEl.querySelector('#v7-station-back')?.addEventListener('click', () => {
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
        const wk = ser.works.find((x) => x.id === wid);
        if (!wid || !wk) return;
        curWorkId = wid;
        sfx?.playPaperRustle?.();
        emitRoute(true);
        const easelArt = resolveArtUrl(getStudioLayoutMode(), true, wk);
        const labelArt = station.labelArt || '/assets/lab/v7/art/easel-paper-label.webp';
        let pending = 2;
        const done = () => {
          pending--;
          if (pending <= 0 && !signal?.aborted && curWorkId === wid) {
            render({ focusSelector: '#v7-easel-next, #v7-easel-prev, #v7-station-back' });
          }
        };
        for (const u of [easelArt, labelArt]) {
          const img = new Image();
          img.onload = done;
          img.onerror = done;
          img.src = u;
        }
      }, { signal });
    });

    mountEl.querySelector('#v7-series-prev')?.addEventListener('click', () => {
      if (curSeriesPage > 1) {
        curSeriesPage--;
        sfx?.playPaperRustle?.();
        emitRoute(true);
        render({ focusSelector: '#v7-series-prev, #v7-series-next, #v7-station-back' });
      }
    }, { signal });

    mountEl.querySelector('#v7-series-next')?.addEventListener('click', () => {
      if (curSeriesPage < totalPages) {
        curSeriesPage++;
        sfx?.playPaperRustle?.();
        emitRoute(true);
        render({ focusSelector: '#v7-series-next, #v7-series-prev, #v7-station-back' });
      }
    }, { signal });

    wireBackdropDismiss(mountEl, () => stepBackOneLevel(), signal);
  }

  function renderBox(layoutMode, isZh, langKey) {
    const artUrl = resolveArtUrl(layoutMode, false);
    const frameCls = frameClassForMode(layoutMode);
    const sceneModeCls = sceneModeClassFor(layoutMode);
    const perPage = getGridPerPage(layoutMode);
    const totalPages = Math.max(1, Math.ceil(seriesList.length / perPage));
    curBoxPage = Math.max(1, Math.min(curBoxPage, totalPages));

    const startIdx = (curBoxPage - 1) * perPage;
    const visibleSeries = seriesList.slice(startIdx, startIdx + perPage);

    const cardsHtml = visibleSeries.map((s) => {
      const leadWork = s.works[0];
      const thumbSize = leadWork.sizes[0];
      const thumbUrl = joinPictureUrl(worksData.baseUrl, thumbSize.path);
      const leadAlt = leadWork.alt ? (leadWork.alt[langKey] || '') : s.name[langKey];
      const countLabel = isZh
        ? `${s.works.length} 幅`
        : `${s.works.length} ${s.works.length === 1 ? 'work' : 'works'}`;

      return `
        <button type="button" class="v7-portfolio-series-card" data-series-id="${escapeHtml(s.id)}">
          <span class="v7-portfolio-thumb-well">
            <img
              class="v7-portfolio-thumb-img"
              src="${escapeHtml(thumbUrl)}"
              alt="${escapeHtml(leadAlt)}"
              width="${thumbSize.w}"
              height="${thumbSize.h}"
              decoding="async"
            >
          </span>
          <span class="v7-portfolio-series-caption">
            <span class="v7-portfolio-series-name">${escapeHtml(s.name[langKey])}</span>
            <span class="v7-portfolio-series-count">${escapeHtml(countLabel)}</span>
          </span>
        </button>
      `;
    }).join('');

    const slotCount = layoutMode === 'portrait' ? 6 : 5;
    const compartmentHitsHtml = Array.from({ length: slotCount }, (_, slotIdx) => {
      const targetSeries = visibleSeries[slotIdx] || null;
      if (!targetSeries) return `<span class="v7-portfolio-slot-empty" aria-hidden="true"></span>`;
      return `<button type="button" class="v7-portfolio-slot-hit" data-slot-series="${escapeHtml(targetSeries.id)}" tabindex="-1" aria-hidden="true"></button>`;
    }).join('');

    const boxAria = isZh ? '作品系列' : 'Series';

    mountEl.innerHTML = `
      <div class="v7-object-scene v7-portfolio-scene${sceneModeCls}" data-station="works" data-works-mode="box">
        ${renderPaperCornerBack(station.returnLabel[langKey])}
        <div class="${frameCls} v7-portfolio-art-frame" style="background-image:url('${escapeHtml(artUrl)}')">
          <div class="v7-portfolio-box-slots" aria-hidden="true">${compartmentHitsHtml}</div>
          <section class="v7-portfolio-sheet is-box-sheet" aria-label="${escapeHtml(boxAria)}">
            <div class="v7-portfolio-grid is-series-print-grid" data-tile-count="${visibleSeries.length}">
              ${cardsHtml}
            </div>

            ${renderPagerFoot(curBoxPage, totalPages, 'v7-box-prev', 'v7-box-next', isZh)}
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
      render({ focusSelector: '.v7-portfolio-work-tile, #v7-station-back' });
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
        render({ focusSelector: '#v7-box-prev, #v7-box-next, #v7-station-back' });
      }
    }, { signal });

    mountEl.querySelector('#v7-box-next')?.addEventListener('click', () => {
      if (curBoxPage < totalPages) {
        curBoxPage++;
        sfx?.playPaperRustle?.();
        emitRoute(true);
        render({ focusSelector: '#v7-box-next, #v7-box-prev, #v7-station-back' });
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
      for (const raw of String(focusSelector).split(',')) {
        const sel = raw.trim();
        const el = sel ? mountEl.querySelector(sel) : null;
        if (el) {
          el.focus({ preventScroll: true });
          break;
        }
      }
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
      render({ focusSelector: '#v7-easel-prev, #v7-easel-next, #v7-station-back' });
    } else if (e.key === 'ArrowRight' && idx >= 0 && idx < ser.works.length - 1) {
      e.preventDefault();
      curWorkId = ser.works[idx + 1].id;
      sfx?.playPaperRustle?.();
      emitRoute(true);
      render({ focusSelector: '#v7-easel-next, #v7-easel-prev, #v7-station-back' });
    }
  }, { signal });

  let lastLayoutMode = getStudioLayoutMode();
  let lastShort = isShortLandscape();
  const handleViewportChange = () => {
    if (signal?.aborted) return;
    const nowMode = getStudioLayoutMode();
    const nowShort = isShortLandscape();
    if (nowMode !== lastLayoutMode || nowShort !== lastShort) {
      lastLayoutMode = nowMode;
      lastShort = nowShort;
      render();
    } else if (curSeriesId && curWorkId) {
      layoutEaselElements();
    }
  };
  window.addEventListener('resize', handleViewportChange, { signal });

  if (typeof ResizeObserver === 'function') {
    resizeObs = new ResizeObserver(() => {
      handleViewportChange();
    });
    resizeObs.observe(mountEl);
    signal?.addEventListener('abort', () => resizeObs?.disconnect(), { once: true });
  }

  mountEl.addEventListener('v7:lang', () => render(), { signal });
  sfx?.playPaperRustle?.();
  render();

  return {
    applyRoute(rt) {
      syncFromRoute(rt);
      lastLayoutMode = getStudioLayoutMode();
      lastShort = isShortLandscape();
      render();
    },
    handleBack() {
      return stepBackOneLevel();
    },
    destroy() {
      resizeObs?.disconnect();
    },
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
