// In-World Direct-Object Close-Up Station for Room 3 (Studio & Podcast Corner)
// - Emergence FM Open-Reel Tape Deck (0 rAF when stopped; reels turn ONLY when a transport key is pressed)
// - Easel is quiet painted scenery until real paintings are supplied; AI Team Factory doors stay closed.

import { escapeHtml } from '../lab-common.js';

export function mountStudioOrFactoryStation(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit }) {
  let cleanup = null;

  if (station.id === 'studio-podcast') {
    cleanup = mountPodcastBooth(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit });
  }

  return {
    refreshLang() {
      if (!signal?.aborted) {
        mountEl.dispatchEvent(new CustomEvent('v7:lang'));
      }
    },
    destroy() {
      if (cleanup) cleanup();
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

function wireBackdropDismiss(mountEl, onExit, signal) {
  mountEl.querySelectorAll('.v7-object-scene').forEach((bgEl) => {
    bgEl.addEventListener('click', (e) => {
      if (e.target === bgEl) {
        onExit();
      }
    }, { signal });
  });
}

function mountPodcastBooth(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit }) {
  let reelIdx = 0;
  let transportRunning = false;
  let reelAngle = 0;
  let rafId = 0;

  function stopReelLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function tickDeck() {
    rafId = 0;
    if (!transportRunning || reducedMotion || signal?.aborted) return;
    reelAngle = (reelAngle + 2.4) % 360;
    mountEl.querySelectorAll('.v7-tape-reel').forEach((el) => {
      el.style.transform = `rotate(${reelAngle.toFixed(1)}deg)`;
    });
    mountEl.querySelectorAll('.v7-vu-needle').forEach((el, idx) => {
      const deg = -16 + Math.sin(reelAngle * 0.14 + idx * 1.4) * 18;
      el.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    });
    rafId = requestAnimationFrame(tickDeck);
  }

  function render() {
    stopReelLoop();
    const isZh = getLang() === 'zh';
    const deck = data.podcastDeck;
    const reels = deck.reels || [];
    const activeReel = reels[reelIdx] || reels[0];

    mountEl.innerHTML = `
      <div class="v7-object-scene" data-station="podcast" style="background-image:url('${escapeHtml(station.art)}')">
        ${renderPaperCornerBack(station.returnLabel[isZh ? 'zh' : 'en'])}

        <section class="v7-podcast-deck-chassis" aria-label="${escapeHtml(deck.title[isZh ? 'zh' : 'en'])}">
          <div class="v7-console-top">
            <div class="v7-reels-pair">
              <div class="v7-tape-reel" aria-hidden="true"></div>
              <div>
                <span class="v7-onair-lamp${transportRunning ? ' is-lit' : ''}">${transportRunning ? 'ROLLING' : 'STANDBY'}</span>
                <div style="font:700 13px/1.3 var(--lab-font-mono,monospace);margin-top:4px;color:#fff6e5">
                  ${escapeHtml(deck.title[isZh ? 'zh' : 'en'])}
                </div>
              </div>
              <div class="v7-tape-reel" aria-hidden="true"></div>
            </div>

            <div class="v7-vu-pair" aria-hidden="true">
              <div class="v7-vu-meter"><span>VU · L</span><div class="v7-vu-needle"></div></div>
              <div class="v7-vu-meter"><span>VU · R</span><div class="v7-vu-needle"></div></div>
            </div>
          </div>

          <div class="v7-piano-keys" role="group" aria-label="${isZh ? '开盘机琴键' : 'Tape transport keys'}">
            ${reels.map((r, idx) => `
              <button type="button" class="v7-steel-key${transportRunning && reelIdx === idx ? ' is-latched' : ''}"
                data-reel="${idx}" aria-pressed="${transportRunning && reelIdx === idx ? 'true' : 'false'}">
                ${escapeHtml(r.title[isZh ? 'zh' : 'en'])}
              </button>
            `).join('')}
            <button type="button" class="v7-steel-key${!transportRunning ? ' is-latched' : ''}"
              id="v7-deck-stop" aria-pressed="${!transportRunning ? 'true' : 'false'}">
              ${isZh ? '停机' : 'STOP'}
            </button>
          </div>

          ${activeReel ? `
            <div class="v7-magnetic-splice-window">
              <div class="v7-splice-window-title">${escapeHtml(`${activeReel.code} — ${deck.subtitle[isZh ? 'zh' : 'en']}`)}</div>
              <ul class="v7-tape-strip">
                ${activeReel.notes.map((m) => `
                  <li class="v7-tape-mark is-keep">
                    <strong>[${escapeHtml(m.tag)}]</strong>
                    <span>${escapeHtml(isZh ? m.zh : m.en)}</span>
                  </li>
                `).join('')}
              </ul>
            </div>
          ` : ''}

          <footer class="v7-deck-brass-plate">
            <a href="${escapeHtml(deck.podcastUrl)}" target="_blank" rel="noopener">
              ${isZh ? '在小宇宙收听《涌现FM》' : 'Listen to Emergence FM on Xiaoyuzhou'}
            </a>
          </footer>
        </section>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => {
      stopReelLoop();
      onExit();
    }, { signal });
    wireBackdropDismiss(mountEl, () => {
      stopReelLoop();
      onExit();
    }, signal);

    mountEl.querySelectorAll('[data-reel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        reelIdx = Number(btn.dataset.reel);
        transportRunning = true;
        sfx.playTapeClunk();
        render();
      }, { signal });
    });

    mountEl.querySelector('#v7-deck-stop').addEventListener('click', () => {
      transportRunning = false;
      sfx.playTapeClunk();
      render();
    }, { signal });

    if (transportRunning && !reducedMotion) {
      rafId = requestAnimationFrame(tickDeck);
    }
  }

  signal?.addEventListener('abort', stopReelLoop);
  mountEl.addEventListener('v7:lang', render, { signal });
  sfx.playTapeClunk();
  render();

  return stopReelLoop;
}
