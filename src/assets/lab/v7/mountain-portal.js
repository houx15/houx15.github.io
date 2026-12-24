// Portal A: Alpine Snowy Mountain Door -> Mt. Siguniang (Yaomei Peak) Vista & Trailhead Balustrade
// - Whole scene painted as one unified gouache illustration (mountains-v7.webp on desktop/landscape,
//   mountains-v7-portrait.webp on portrait mobile) with the pine corkboard and nine cream paper cards
//   painted directly into the wooden balustrade alongside the unobstructed bicycle and trail gear.
// - Supports unlimited races (9 per corkboard page, paged with the house's sepia ink arrow) and full URL state.

import { escapeHtml } from '../lab-common.js';

const DESKTOP_CARD_COLS = [21.55, 32.48, 43.40];
const DESKTOP_CARD_ROWS = [61.60, 70.20, 78.80];
const PORTRAIT_CARD_COLS = [11.60, 38.15, 64.65];
const PORTRAIT_CARD_ROWS = [45.65, 61.65, 77.65];
const CARDS_PER_BOARD = 9;

function isPortraitViewport() {
  return (window.innerWidth <= 820 && window.innerHeight >= 521)
    || (window.innerWidth <= 1000 && window.innerHeight > window.innerWidth);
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

export function mountMountainPortal(mountEl, { data, getLang, sfx, signal, onExit, initialRoute, onRouteChange }) {
  let flippedBibId = initialRoute?.raceId || null;
  let boardPage = Math.max(0, (Number(initialRoute?.page) || 1) - 1);

  if (flippedBibId) {
    const idx = (data.races || []).findIndex((r) => r.id === flippedBibId);
    if (idx >= 0) boardPage = Math.floor(idx / CARDS_PER_BOARD);
  }

  function emitRoute(push = true) {
    onRouteChange?.({
      view: 'sport',
      page: boardPage + 1,
      raceId: flippedBibId || null,
    }, { push });
  }

  function renderCardsHtml(isZh, isPortrait) {
    const races = data.races || [];
    const totalPages = Math.max(1, Math.ceil(races.length / CARDS_PER_BOARD));
    if (boardPage >= totalPages) boardPage = totalPages - 1;
    if (boardPage < 0) boardPage = 0;

    const cols = isPortrait ? PORTRAIT_CARD_COLS : DESKTOP_CARD_COLS;
    const rows = isPortrait ? PORTRAIT_CARD_ROWS : DESKTOP_CARD_ROWS;
    const cardW = isPortrait ? 23.55 : 9.75;
    const cardH = isPortrait ? 13.65 : 7.25;
    const slice = races.slice(boardPage * CARDS_PER_BOARD, (boardPage + 1) * CARDS_PER_BOARD);

    const cardsMarkup = slice.map((r, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const isFlipped = flippedBibId === r.id;
      const boxStyle = `left:${cols[col]}%;top:${rows[row]}%;width:${cardW}%;height:${cardH}%;`;
      const distText = r.distance[isZh ? 'zh' : 'en'];
      const nameText = r.name[isZh ? 'zh' : 'en'];
      const discText = r.discipline[isZh ? 'zh' : 'en'];

      return `
        <div class="v7-bib-card${isFlipped ? ' is-flipped' : ''}" style="${boxStyle}">
          <button type="button" class="v7-painted-card-hit"
            data-bib-id="${escapeHtml(r.id)}"
            aria-pressed="${isFlipped ? 'true' : 'false'}"
            aria-label="${escapeHtml(`${nameText} · ${r.date} · ${distText}`)}">
            ${!isFlipped ? `
              <span class="v7-painted-card-meta">
                <span class="v7-painted-card-date">${escapeHtml(r.date)}</span>
                <span class="v7-painted-card-dist">${escapeHtml(distText)}</span>
              </span>
              <span class="v7-painted-card-title">${escapeHtml(nameText)}</span>
            ` : `
              <span class="v7-painted-card-disc">${escapeHtml(discText)}</span>
              <span class="v7-painted-card-sub">${escapeHtml(`${r.date} · ${distText}`)}</span>
            `}
          </button>
          ${isFlipped && r.url ? `
            <a class="v7-painted-card-link" href="${escapeHtml(r.url)}" target="_blank" rel="noopener">
              ${isZh ? '赛事记录' : 'Course record'}
            </a>
          ` : ''}
        </div>
      `;
    }).join('');

    const pagerMarkup = totalPages > 1 ? `
      <div class="v7-cork-board-pager${isPortrait ? ' is-portrait' : ''}">
        ${boardPage > 0 ? renderInkTurnArrow(-1, 'v7-sport-prev', isZh ? '上一页赛事' : 'Previous race cards') : '<span></span>'}
        <span class="v7-folio-num">${boardPage + 1} / ${totalPages}</span>
        ${boardPage < totalPages - 1 ? renderInkTurnArrow(1, 'v7-sport-next', isZh ? '下一页赛事' : 'Next race cards') : '<span></span>'}
      </div>
    ` : '';

    return { cardsMarkup, pagerMarkup, totalPages };
  }

  function render(focusSelector = null) {
    const isZh = getLang() === 'zh';
    const isPortrait = isPortraitViewport();
    const { cardsMarkup, pagerMarkup, totalPages } = renderCardsHtml(isZh, isPortrait);
    const backLabel = isZh ? '拉上木门返回工坊' : 'Close timber door';
    const bellLabel = isZh ? '黄铜车铃' : 'Brass bicycle bell';
    const groupLabel = isZh ? '耐力赛记录牌' : 'Endurance course cards';

    mountEl.innerHTML = isPortrait
      ? `
        <div class="v7-object-scene v7-mountain-scene is-portrait-art" data-portal="mountains"
          style="background-image:url('/assets/lab/v7/art/mountains-v7-portrait.webp')">
          <button type="button" class="v7-paper-corner-back" id="v7-mountain-back" aria-keyshortcuts="Escape">
            <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 6L7 11l6 5"/><path d="M8 11h8"/></svg>
            <span class="v7-sr-only">${escapeHtml(backLabel)}</span>
          </button>

          <button type="button" class="v7-painted-bell-hit is-portrait-bell" id="v7-ring-bell-btn"
            aria-label="${escapeHtml(bellLabel)}"></button>

          <div class="v7-painted-cork-layer" role="group" aria-label="${escapeHtml(groupLabel)}">
            ${cardsMarkup}
            ${pagerMarkup}
          </div>
        </div>
      `
      : `
        <div class="v7-object-scene v7-mountain-scene" data-portal="mountains">
          <button type="button" class="v7-paper-corner-back" id="v7-mountain-back" aria-keyshortcuts="Escape">
            <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 6L7 11l6 5"/><path d="M8 11h8"/></svg>
            <span class="v7-sr-only">${escapeHtml(backLabel)}</span>
          </button>

          <div class="v7-art-lock-frame v7-mountain-art-frame"
            style="background-image:url('/assets/lab/v7/art/mountains-v7.webp')">
            <button type="button" class="v7-painted-bell-hit" id="v7-ring-bell-btn"
              aria-label="${escapeHtml(bellLabel)}"></button>

            <div class="v7-painted-cork-layer" role="group" aria-label="${escapeHtml(groupLabel)}">
              ${cardsMarkup}
              ${pagerMarkup}
            </div>
          </div>
        </div>
      `;

    mountEl.querySelector('#v7-mountain-back').addEventListener('click', () => onExit(), { signal });
    mountEl.querySelectorAll('.v7-object-scene, .v7-art-lock-frame, .v7-painted-cork-layer').forEach((bg) => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg) onExit();
      }, { signal });
    });

    mountEl.querySelectorAll('[data-bib-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.bibId;
        flippedBibId = flippedBibId === id ? null : id;
        sfx.playPageTurn();
        render(`[data-bib-id="${CSS.escape(id)}"]`);
        emitRoute(true);
      }, { signal });
    });

    mountEl.querySelector('#v7-sport-prev')?.addEventListener('click', () => {
      if (boardPage > 0) {
        boardPage--;
        flippedBibId = null;
        sfx.playPageTurn();
        render('#v7-sport-prev, #v7-sport-next');
        emitRoute(true);
      }
    }, { signal });

    mountEl.querySelector('#v7-sport-next')?.addEventListener('click', () => {
      if (boardPage < totalPages - 1) {
        boardPage++;
        flippedBibId = null;
        sfx.playPageTurn();
        render('#v7-sport-next, #v7-sport-prev');
        emitRoute(true);
      }
    }, { signal });

    mountEl.querySelector('#v7-ring-bell-btn')?.addEventListener('click', () => {
      sfx.playBikeBell();
    }, { signal });

    if (focusSelector) {
      mountEl.querySelector(focusSelector)?.focus({ preventScroll: true });
    }
  }

  let lastIsPortrait = isPortraitViewport();
  window.addEventListener('resize', () => {
    const nowP = isPortraitViewport();
    if (nowP !== lastIsPortrait) {
      lastIsPortrait = nowP;
      render();
    }
  }, { signal });

  mountEl.addEventListener('v7:lang', () => render(), { signal });
  render();

  return {
    refreshLang: () => render(),
    applyRoute(rt) {
      flippedBibId = rt?.raceId || null;
      boardPage = Math.max(0, (Number(rt?.page) || 1) - 1);
      if (flippedBibId) {
        const idx = (data.races || []).findIndex((r) => r.id === flippedBibId);
        if (idx >= 0) boardPage = Math.floor(idx / CARDS_PER_BOARD);
      }
      render();
    },
    destroy() {},
  };
}
