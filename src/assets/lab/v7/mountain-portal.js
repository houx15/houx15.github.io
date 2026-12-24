// Portal A: Alpine Snowy Mountain Door -> Mt. Siguniang (Yaomei Peak) Vista & Trailhead Wooden Gear Rack — Round 2
// Direct physical surfaces on the deck balustrade:
// - Weathered pine corkboard with 9 thumbtacked Tyvek race tags (real dates, names, and distances)
// - Carved dark-cedar trailhead plank sign for Caofeidian Triathlon & Timber-post brass bicycle bell
// - Wood-framed dark-slate CrossFit chalkboard with dusty chalk workout items

import { escapeHtml } from '../lab-common.js';

export function mountMountainPortal(mountEl, { data, getLang, sfx, signal, onExit }) {
  let activeSport = 'trail';
  let flippedBibId = null;
  const triRace = data.races.find((r) => r.isTriathlon);

  const gearBays = [
    { id: 'trail', box: 'left:11%;top:56%;width:17.5%;height:26%;', en: 'Trail Board', zh: '越野木挂板' },
    { id: 'triathlon', box: 'left:29%;top:56%;width:14%;height:26%;', en: 'Triathlon Peg', zh: '铁三装备钩' },
    { id: 'cycling', box: 'left:59%;top:56%;width:17%;height:26%;', en: 'Bike & Bell', zh: '单车与铜铃' },
    { id: 'crossfit', box: 'left:76.5%;top:58%;width:14.5%;height:26%;', en: 'Chalk Slate', zh: '训练石板' },
  ];

  function render() {
    const isZh = getLang() === 'zh';

    let surfaceHtml = '';
    if (activeSport === 'trail') {
      surfaceHtml = `
        <section class="v7-corkboard-surface" aria-label="${isZh ? '山野耐力赛软木挂板' : 'Trailhead race corkboard'}">
          <div class="v7-bib-grid" role="group" aria-label="${isZh ? '九场耐力赛记录牌' : 'Nine endurance course tags'}">
            ${data.races.map((r) => {
              const isFlipped = flippedBibId === r.id;
              return `
                <button type="button" class="v7-bib-card${isFlipped ? ' is-flipped' : ''}"
                  data-bib-id="${escapeHtml(r.id)}" aria-pressed="${isFlipped ? 'true' : 'false'}">
                  <span class="v7-bib-inner">
                    <span class="v7-bib-face v7-bib-front">
                      <span class="v7-bib-date">${escapeHtml(r.date)}</span>
                      <span class="v7-bib-name">${escapeHtml(r.name[isZh ? 'zh' : 'en'])}</span>
                      <span class="v7-bib-dist">${escapeHtml(r.distance[isZh ? 'zh' : 'en'])}</span>
                    </span>
                    <span class="v7-bib-face v7-bib-back">
                      <strong>${escapeHtml(r.discipline[isZh ? 'zh' : 'en'])}</strong>
                      <span>${escapeHtml(`${r.date} · ${r.distance[isZh ? 'zh' : 'en']}`)}</span>
                      ${r.url
                        ? `<span class="v7-ink-link" data-ext-url="${escapeHtml(r.url)}">${isZh ? '赛事记录' : 'Course record'}</span>`
                        : `<span style="color:var(--v7-ink-soft)">${escapeHtml(r.name[isZh ? 'zh' : 'en'].slice(0, 22))}</span>`}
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
          <h2>${escapeHtml(triRace ? `${triRace.date} · ${triRace.name[isZh ? 'zh' : 'en']}` : 'Standard Triathlon')}</h2>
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
        <section class="v7-chalkboard-slate" aria-label="${isZh ? 'CrossFit 训练黑板' : 'CrossFit training slate'}">
          <div class="v7-chalk-head">
            <span>${isZh ? 'CROSSFIT 石板 · 日常力量与体能训练' : 'CHALK SLATE · CROSSFIT & CONDITIONING'}</span>
          </div>
          <div class="v7-chalk-list">
            <div class="v7-chalk-item"><span class="v7-chalk-pill">WOD</span><span>${isZh ? '杠铃复合力量、体操控制与有氧耐力循环' : 'Barbell strength, gymnastics control, and metabolic conditioning'}</span></div>
            <div class="v7-chalk-item"><span class="v7-chalk-pill">TRAIL</span><span>${isZh ? '支撑长距离山野越野跑与标准距离铁三体能储备' : 'Strength foundation for mountain trail ultras and standard triathlon'}</span></div>
          </div>
        </section>
      `;
    }

    mountEl.innerHTML = `
      <div class="v7-object-scene" data-portal="mountains" style="background-image:url('/assets/lab/v7/art/mountains-v7.webp')">
        <button type="button" class="v7-paper-corner-back" id="v7-mountain-back" aria-keyshortcuts="Escape">
          <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 6L7 11l6 5"/><path d="M8 11h8"/></svg>
          <span class="v7-sr-only">${isZh ? '拉上木门返回工坊' : 'Close timber door'}</span>
        </button>

        ${gearBays.map((g) => `
          <button type="button" class="v7-mountain-gear-bay${activeSport === g.id ? ' is-selected' : ''}"
            style="${g.box}" data-sport-pick="${g.id}" aria-pressed="${activeSport === g.id ? 'true' : 'false'}"
            aria-label="${escapeHtml(isZh ? g.zh : g.en)}">
            <span class="v7-gear-label-chip">${escapeHtml(isZh ? g.zh : g.en)}</span>
          </button>
        `).join('')}

        ${surfaceHtml}
      </div>
    `;

    mountEl.querySelector('#v7-mountain-back').addEventListener('click', () => onExit(), { signal });
    mountEl.querySelector('.v7-object-scene').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) onExit();
    }, { signal });

    mountEl.querySelectorAll('[data-sport-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.sportPick;
        if (next === 'cycling') sfx.playBikeBell();
        else sfx.playSwitchSnap();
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
