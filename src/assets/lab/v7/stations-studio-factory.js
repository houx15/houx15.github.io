// In-World Direct-Object Close-Up Station for Room 3 (Studio & Podcast Corner)
// - Painted Open-Reel Studio Tape Recorder on the walnut desk in one unified picture with the microphone
// - Content sits directly on the painted cream paper label of the 7-inch tape-reel sleeve:
//   《涌现FM》 and the link to listen on Xiaoyuzhou (strictly sourced from repository files, zero code panel).

import { escapeHtml } from '../lab-common.js';

export function mountStudioOrFactoryStation(mountEl, { station, data, getLang, sfx, signal, onExit }) {
  if (station.id === 'studio-podcast') {
    mountPodcastBooth(mountEl, { station, data, getLang, sfx, signal, onExit });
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

function renderPaperCornerBack(label) {
  return `
    <button type="button" class="v7-paper-corner-back" id="v7-station-back" aria-keyshortcuts="Escape">
      <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 6L7 11l6 5"/><path d="M8 11h8"/></svg>
      <span class="v7-sr-only">${escapeHtml(label)}</span>
    </button>
  `;
}

function wireBackdropDismiss(mountEl, onExit, signal) {
  mountEl.querySelectorAll('.v7-object-scene, .v7-art-lock-frame, .v7-portrait-lock-frame').forEach((bgEl) => {
    bgEl.addEventListener('click', (e) => {
      if (e.target === bgEl) {
        onExit();
      }
    }, { signal });
  });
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
