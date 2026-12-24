// Portal A: Alpine Snowy Mountain Door -> Mt. Siguniang (Yaomei Peak) Vista & Trailhead Wooden Gear Balustrade
// - Every gear tag is physically mounted on the actual painted object on the wooden railing (never floating over the mountains):
//   on portrait phones (<= 820px), the 16:9 painted balustrade scrolls sideways natively with each tag attached to its object,
//   while the active wooden board / cedar plank / chalk slate sits cleanly on the timber deck ledge below.
// - All 9 race tags are thumbtacked onto the hand-painted pine corkboard (corkboard-gouache.webp), all 9 within reach at once!

import { escapeHtml } from '../lab-common.js';

export function mountMountainPortal(mountEl, { data, getLang, sfx, signal, onExit }) {
  let activeSport = 'trail';
  let flippedBibId = null;
  let savedVistaScroll = null;
  const triRace = data.races.find((r) => r.isTriathlon);

  // Exact normalized coordinates on mountains-v7.webp (1280x720) so every tag sits ON its painted wooden object!
  const gearBays = [
    { id: 'trail', box: 'left:14.2%;top:59.5%;width:13.2%;height:23.0%;', scrollFrac: 0.14, en: 'Trail Board', zh: '越野木挂板' },
    { id: 'triathlon', box: 'left:28.0%;top:59.5%;width:11.6%;height:21.5%;', scrollFrac: 0.18, en: 'Triathlon Peg', zh: '铁三装备钩' },
    { id: 'cycling', box: 'left:57.6%;top:58.5%;width:16.0%;height:25.5%;', scrollFrac: 0.76, en: 'Bike & Bell', zh: '单车与铜铃' },
    { id: 'crossfit', box: 'left:74.0%;top:62.5%;width:12.6%;height:22.5%;', scrollFrac: 0.88, en: 'Chalk Slate', zh: '训练石板' },
  ];

  const pinTilts = [-0.9, 0.7, -0.5, 1.0, -0.7, 0.6, -0.8, 0.9, -0.4];

  function render() {
    const isZh = getLang() === 'zh';
    const isPortrait = window.innerWidth <= 820;

    let surfaceHtml = '';
    if (activeSport === 'trail') {
      surfaceHtml = `
        <section class="v7-corkboard-surface" style="background-image:url('/assets/lab/v7/art/corkboard-gouache.webp')"
          aria-label="${isZh ? '山野耐力赛软木挂板' : 'Trailhead race corkboard'}">
          <div class="v7-bib-grid" role="group" aria-label="${isZh ? '九场耐力赛记录牌' : 'Nine endurance course tags'}">
            ${data.races.map((r, idx) => {
              const isFlipped = flippedBibId === r.id;
              const tilt = pinTilts[idx % pinTilts.length];
              return `
                <button type="button" class="v7-bib-card${isFlipped ? ' is-flipped' : ''}"
                  style="--bib-tilt:${tilt}deg"
                  data-bib-id="${escapeHtml(r.id)}" aria-pressed="${isFlipped ? 'true' : 'false'}">
                  <span class="v7-bib-inner">
                    <span class="v7-bib-face v7-bib-front">
                      <span class="v7-bib-top-row">
                        <span class="v7-bib-date">${escapeHtml(r.date)}</span>
                        <span class="v7-bib-dist">${escapeHtml(r.distance[isZh ? 'zh' : 'en'])}</span>
                      </span>
                      <span class="v7-bib-name">${escapeHtml(r.name[isZh ? 'zh' : 'en'])}</span>
                    </span>
                    <span class="v7-bib-face v7-bib-back">
                      <strong>${escapeHtml(r.discipline[isZh ? 'zh' : 'en'])}</strong>
                      <span>${escapeHtml(`${r.date} · ${r.distance[isZh ? 'zh' : 'en']}`)}</span>
                      ${r.url
                        ? `<span class="v7-ink-link" data-ext-url="${escapeHtml(r.url)}">${isZh ? '赛事记录' : 'Course record'}</span>`
                        : `<span class="v7-bib-back-note">${escapeHtml(r.name[isZh ? 'zh' : 'en'].slice(0, 20))}</span>`}
                    </span>
                  </span>
                </button>
              `;
            }).join('')}
          </div>
        </section>
      `;
    } else if (activeSport === 'triathlon') {
      surfaceHtml = `
        <section class="v7-cedar-trail-sign" aria-label="${isZh ? '标准距离铁人三项木牌' : 'Standard triathlon trailhead sign'}">
          <h2>${escapeHtml(triRace ? `${triRace.date} · ${triRace.name[isZh ? 'zh' : 'en']}` : (isZh ? '标准距离铁人三项' : 'Standard Triathlon'))}</h2>
          <p>${isZh
            ? '标准距离（51.5 km）：1.5 km 公开水域游泳 · 40 km 公路骑行 · 10 km 跑步。'
            : 'Standard distance (51.5 km): 1.5 km open-water swim · 40 km road bike · 10 km run.'}</p>
          ${triRace?.url ? `<div><a href="${escapeHtml(triRace.url)}" target="_blank" rel="noopener">${isZh ? '官方赛事记录' : 'Official race record'}</a></div>` : ''}
        </section>
      `;
    } else if (activeSport === 'cycling') {
      surfaceHtml = `
        <section class="v7-cedar-trail-sign" aria-label="${isZh ? '骑行木桩与黄铜车铃' : 'Cycling post and brass bell'}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <h2>${isZh ? '公路与山野骑行 · 木桩黄铜车铃' : 'Road & Mountain Cycling · Timber Post Bell'}</h2>
            <button type="button" class="v7-brass-lever-btn" id="v7-ring-bell-btn">
              ${isZh ? '拨响黄铜车铃' : 'Ring Brass Bell'}
            </button>
          </div>
          <p>${isZh
            ? '越野跑与铁三之外最日常的户外有氧方式——踏频、风声与山路坡度。'
            : 'Cadence, mountain wind, and long climbs away from glowing screens.'}</p>
        </section>
      `;
    } else {
      surfaceHtml = `
        <section class="v7-chalkboard-slate" aria-label="${isZh ? '体能训练石板' : 'CrossFit training slate'}">
          <div class="v7-chalk-head">
            <span>${isZh ? '体能训练石板 · 日常力量与综合体能' : 'CHALK SLATE · CROSSFIT & CONDITIONING'}</span>
          </div>
          <div class="v7-chalk-list">
            <div class="v7-chalk-item">
              <span class="v7-chalk-pill">${isZh ? '力量' : 'WOD'}</span>
              <span>${isZh ? '杠铃复合力量、体操控制与有氧耐力循环' : 'Barbell strength, gymnastics control, and metabolic conditioning'}</span>
            </div>
            <div class="v7-chalk-item">
              <span class="v7-chalk-pill">${isZh ? '耐力' : 'TRAIL'}</span>
              <span>${isZh ? '支撑长距离山野越野跑与标准距离铁三体能储备' : 'Strength foundation for mountain trail ultras and standard triathlon'}</span>
            </div>
          </div>
        </section>
      `;
    }

    const gearButtonsHtml = gearBays.map((g) => `
      <button type="button" class="v7-mountain-gear-bay${activeSport === g.id ? ' is-selected' : ''}"
        style="${g.box}" data-sport-pick="${g.id}" aria-pressed="${activeSport === g.id ? 'true' : 'false'}"
        aria-label="${escapeHtml(isZh ? g.zh : g.en)}">
        <span class="v7-gear-label-chip">${escapeHtml(isZh ? g.zh : g.en)}</span>
      </button>
    `).join('');

    mountEl.innerHTML = isPortrait
      ? `
        <div class="v7-object-scene v7-mountain-scene is-mobile-balustrade" data-portal="mountains">
          <button type="button" class="v7-paper-corner-back" id="v7-mountain-back" aria-keyshortcuts="Escape">
            <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 6L7 11l6 5"/><path d="M8 11h8"/></svg>
            <span class="v7-sr-only">${isZh ? '拉上木门返回工坊' : 'Close timber door'}</span>
          </button>

          <div class="v7-mountain-vista-scroll" id="v7-mountain-vista-scroll">
            <div class="v7-mountain-vista-track" style="background-image:url('/assets/lab/v7/art/mountains-v7.webp')">
              ${gearButtonsHtml}
            </div>
          </div>

          <div class="v7-mountain-deck-ledge">
            ${surfaceHtml}
          </div>
        </div>
      `
      : `
        <div class="v7-object-scene v7-mountain-scene" data-portal="mountains">
          <button type="button" class="v7-paper-corner-back" id="v7-mountain-back" aria-keyshortcuts="Escape">
            <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 6L7 11l6 5"/><path d="M8 11h8"/></svg>
            <span class="v7-sr-only">${isZh ? '拉上木门返回工坊' : 'Close timber door'}</span>
          </button>

          <div class="v7-art-lock-frame v7-mountain-art-frame" style="background-image:url('/assets/lab/v7/art/mountains-v7.webp')">
            ${gearButtonsHtml}
          </div>

          ${surfaceHtml}
        </div>
      `;

    const vistaScrollEl = mountEl.querySelector('#v7-mountain-vista-scroll');
    if (vistaScrollEl) {
      const maxS = Math.max(0, vistaScrollEl.scrollWidth - vistaScrollEl.clientWidth);
      if (savedVistaScroll !== null) {
        vistaScrollEl.scrollLeft = savedVistaScroll;
      } else {
        const curBay = gearBays.find((g) => g.id === activeSport) || gearBays[0];
        vistaScrollEl.scrollLeft = Math.round((curBay.scrollFrac || 0.14) * maxS);
      }
      vistaScrollEl.addEventListener('scroll', () => {
        savedVistaScroll = vistaScrollEl.scrollLeft;
      }, { passive: true, signal });
    }

    mountEl.querySelector('#v7-mountain-back').addEventListener('click', () => onExit(), { signal });
    mountEl.querySelectorAll('.v7-object-scene, .v7-art-lock-frame, .v7-mountain-deck-ledge').forEach((bg) => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg) onExit();
      }, { signal });
    });

    mountEl.querySelectorAll('[data-sport-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.sportPick;
        if (next === 'cycling') sfx.playBikeBell();
        else sfx.playSwitchSnap();
        if (vistaScrollEl) {
          savedVistaScroll = vistaScrollEl.scrollLeft;
        }
        activeSport = next;
        render();
      }, { signal });
    });

    mountEl.querySelectorAll('[data-bib-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const ext = e.target.closest('[data-ext-url]');
        if (ext) {
          window.open(ext.dataset.extUrl, '_blank', 'noopener');
          return;
        }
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
