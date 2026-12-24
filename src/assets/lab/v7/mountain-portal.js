// Portal A: Alpine Snowy Mountain Door -> Mt. Siguniang (Yaomei Peak) Vista & Trailhead Balustrade
// - Whole scene painted as one unified gouache illustration (mountains-v7.webp on desktop,
//   mountains-v7-portrait.webp on mobile) with the pine corkboard and nine cream paper cards
//   painted directly into the wooden balustrade alongside the unobstructed bicycle and trail gear.
// - Only the sepia ink words are set by the page onto the nine painted paper cards.

import { escapeHtml } from '../lab-common.js';

const DESKTOP_CARD_COLS = [21.55, 32.48, 43.40];
const DESKTOP_CARD_ROWS = [61.60, 70.20, 78.80];
const PORTRAIT_CARD_COLS = [11.60, 38.15, 64.65];
const PORTRAIT_CARD_ROWS = [45.65, 61.65, 77.65];

export function mountMountainPortal(mountEl, { data, getLang, sfx, signal, onExit }) {
  let flippedBibId = null;

  function renderCardsHtml(isZh, isPortrait) {
    const cols = isPortrait ? PORTRAIT_CARD_COLS : DESKTOP_CARD_COLS;
    const rows = isPortrait ? PORTRAIT_CARD_ROWS : DESKTOP_CARD_ROWS;
    const cardW = isPortrait ? 23.55 : 9.75;
    const cardH = isPortrait ? 13.65 : 7.25;

    return data.races.slice(0, 9).map((r, idx) => {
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
            aria-label="${escapeHtml(`${r.date} · ${nameText} · ${distText}`)}">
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
  }

  function render() {
    const isZh = getLang() === 'zh';
    const isPortrait = window.innerWidth <= 820;
    const cardsHtml = renderCardsHtml(isZh, isPortrait);
    const backLabel = isZh ? '拉上木门返回工坊' : 'Close timber door';
    const bellLabel = isZh ? '黄铜车铃' : 'Brass bicycle bell';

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

          <div class="v7-painted-cork-layer" role="group"
            aria-label="${isZh ? '九场耐力赛记录牌' : 'Nine endurance course cards'}">
            ${cardsHtml}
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

            <div class="v7-painted-cork-layer" role="group"
              aria-label="${isZh ? '九场耐力赛记录牌' : 'Nine endurance course cards'}">
              ${cardsHtml}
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
        render();
      }, { signal });
    });

    mountEl.querySelector('#v7-ring-bell-btn')?.addEventListener('click', () => {
      sfx.playBikeBell();
    }, { signal });
  }

  mountEl.addEventListener('v7:lang', render, { signal });
  render();

  return {
    refreshLang: render,
    destroy() {},
  };
}
