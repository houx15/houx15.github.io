// Portal A: Alpine Snowy Mountain Door -> Mt. Siguniang (Yaomei Peak) Vista & Trailhead Wooden Sports Gear Rack
// Strictly sourced from src/_data/sports.json & src/assets/profile-interests.js:
// - 9 documented endurance courses (8 trail runs + 1 triathlon: 2025-07 Caofeidian International Triathlon Open)
// - Zero invented races, zero distances disguised as bib numbers
// - Direct clickable gear bays on the painted wooden balustrade keep Mt. Siguniang unobstructed above.

import { escapeHtml } from '../lab-common.js';

export function mountMountainPortal(mountEl, { data, getLang, sfx, signal, onExit }) {
  let activeSport = 'trail';
  let flippedBibId = data.races[0]?.id || null;
  const triRace = data.races.find((r) => r.isTriathlon);

  const slateTasks = [
    { id: 't1', assigned: 'brain', en: 'Defining research question & causal identification (Load 8)', zh: '定义核心研究问题与因果识别策略（负荷 8）' },
    { id: 't2', assigned: 'ai', en: 'Routine CSV schema cleaning & format scripts (Load 1)', zh: '常规数据表清洗与格式脚本转换（负荷 1）' },
    { id: 't3', assigned: 'brain', en: 'Writing your own first hunch before AI feedback (Load 4)', zh: '打开 AI 追问前先写下自己的第一判断（负荷 4）' },
    { id: 't4', assigned: 'ai', en: 'Word-boundary timestamp pre-scan for rough cuts (Load 2)', zh: '播客粗剪词级时间戳模式初筛（负荷 2）' },
  ];

  const gearBays = [
    { id: 'trail', box: 'left:11%;top:57%;width:17.5%;height:33%;', en: 'Trail Bibs (9)', zh: '越野号码牌 (9)' },
    { id: 'triathlon', box: 'left:29%;top:57%;width:14%;height:33%;', en: 'Triathlon Gear', zh: '标铁装备挂钩' },
    { id: 'cycling', box: 'left:59%;top:57%;width:17%;height:34%;', en: 'Road Bike & Bell', zh: '单车与铜车铃' },
    { id: 'crossfit', box: 'left:76.5%;top:59%;width:14.5%;height:33%;', en: 'CrossFit Slate', zh: '训练石板黑板' },
  ];

  function render() {
    const isZh = getLang() === 'zh';

    let plankBodyHtml = '';
    if (activeSport === 'trail') {
      plankBodyHtml = `
        <div class="v7-plank-head">
          <h2>${isZh ? '四姑娘山门外 · sports.json 九场真实耐力赛记录（点击卡片翻看详情）' : 'Mt. Siguniang Overlook · Nine Documented sports.json Courses (Click tag to flip)'}</h2>
          <span class="v7-gap-footnote">${isZh ? '号码布号、完赛用时与爬升待作者补充' : 'Actual bib numbers, finish times & elevation awaiting owner'}</span>
        </div>
        <div class="v7-bib-grid" role="group" aria-label="${isZh ? '九场耐力赛记录牌' : 'Nine documented endurance race tags'}">
          ${data.races.map((r) => {
            const isFlipped = flippedBibId === r.id;
            return `
              <button type="button" class="v7-bib-card${isFlipped ? ' is-flipped' : ''}"
                data-bib-id="${escapeHtml(r.id)}" aria-pressed="${isFlipped ? 'true' : 'false'}">
                <span class="v7-bib-inner">
                  <span class="v7-bib-face v7-bib-front">
                    <span class="v7-bib-date">${escapeHtml(r.date)} · ${escapeHtml(r.discipline[isZh ? 'zh' : 'en'])}</span>
                    <span class="v7-bib-name">${escapeHtml(r.name[isZh ? 'zh' : 'en'])}</span>
                    <span class="v7-bib-dist">${escapeHtml(r.distance[isZh ? 'zh' : 'en'])}</span>
                  </span>
                  <span class="v7-bib-face v7-bib-back">
                    <strong>${escapeHtml(r.date)} · ${escapeHtml(r.distance[isZh ? 'zh' : 'en'])}</strong>
                    <span>${isZh ? '号码与分段：待作者补充' : 'Bib & split time: owner checklist'}</span>
                    ${r.url
                      ? `<span class="v7-ink-link" data-ext-url="${escapeHtml(r.url)}">${isZh ? '打开官方赛事记录' : 'Open official race page'}</span>`
                      : `<span class="v7-gap-footnote">${escapeHtml(r.linkNote ? r.linkNote[isZh ? 'zh' : 'en'] : (isZh ? '暂无公开成绩链接' : 'No public result link in sports.json'))}</span>`}
                  </span>
                </span>
              </button>
            `;
          }).join('')}
        </div>
      `;
    } else if (activeSport === 'triathlon') {
      plankBodyHtml = `
        <div class="v7-plank-head">
          <h2>${escapeHtml(triRace ? `${triRace.date} · ${triRace.name[isZh ? 'zh' : 'en']} (${triRace.distance[isZh ? 'zh' : 'en']})` : 'Standard-Distance Triathlon')}</h2>
          ${triRace?.url ? `<a class="v7-ink-link" href="${escapeHtml(triRace.url)}" target="_blank" rel="noopener">${isZh ? '河北省体育局赛事报道' : 'Official race report'}</a>` : ''}
        </div>
        <p style="margin:0;font-size:13px;line-height:1.55">
          ${isZh
            ? 'sports.json 中唯一登记的铁人三项赛事：2025 年 7 月曹妃甸国际铁人三项公开赛（标准距离 1.5 km 游泳 / 40 km 骑行 / 10 km 跑步）。游泳、骑行与换项分段用时已列入作者待补充清单。'
            : 'The sole triathlon entry recorded in sports.json: 2025-07 Caofeidian International Triathlon Open (Standard distance: 1.5 km swim / 40 km bike / 10 km run). Swim, bike, run, and transition split times remain in the owner supply checklist.'}
        </p>
      `;
    } else if (activeSport === 'cycling') {
      plankBodyHtml = `
        <div class="v7-plank-head">
          <h2>${isZh ? '木桩黄铜车铃 · 公路与山野骑行' : 'Timber Post Brass Bell · Road & Trail Cycling'}</h2>
          <button type="button" class="v7-brass-lever-btn" id="v7-ring-bell-btn">
            ${isZh ? '拨响木桩黄铜车铃' : 'Strike Brass Bicycle Bell'}
          </button>
        </div>
        <p style="margin:0;font-size:13px;line-height:1.55">
          ${isZh
            ? '主站个人兴趣记录中的耐力运动之一（越野跑、铁人三项、骑行、CrossFit）。具体常骑路线与里程未作杜撰，已列入待作者补充清单。'
            : 'Listed among the four sports in profile-interests.js (Trail running, Triathlon, Cycling, CrossFit). Specific ride loops and distances are left uninvented for the owner to supply.'}
        </p>
      `;
    } else {
      plankBodyHtml = `
        <div class="v7-chalkboard-slate">
          <div class="v7-chalk-head">
            <span>${isZh ? 'CROSSFIT 石板黑板 × 《把什么交给 AI，把什么留给自己》：2^(复杂 + 未知 + 重要)' : 'CROSSFIT CHALK SLATE · PROTECTING HUMAN JUDGMENT: 2^(Complex + Unknown + Important)'}</span>
            <a href="/blog/protect-brain/">${isZh ? '阅读原文 ->' : 'Read essay ->'}</a>
          </div>
          <div class="v7-chalk-list">
            ${slateTasks.map((t) => `
              <button type="button" class="v7-chalk-item is-${t.assigned}" data-slate-id="${t.id}">
                <span class="v7-chalk-pill">${t.assigned === 'brain' ? (isZh ? '亲自训练' : 'HUMAN BRAIN') : (isZh ? '委派 AI' : 'DELEGATE AI')}</span>
                <span>${escapeHtml(isZh ? t.zh : t.en)}</span>
              </button>
            `).join('')}
          </div>
        </div>
      `;
    }

    mountEl.innerHTML = `
      <div class="v7-object-scene" data-portal="mountains" style="background-image:url('/assets/lab/v7/art/mountains-v7.webp')">
        <button type="button" class="v7-brass-back" id="v7-mountain-back">
          ${isZh ? '<- 拉上雪山木门返回极客工坊 (Esc)' : '<- Pull timber door shut & return to Workshop (Esc)'}
        </button>

        <!-- Direct clickable physical gear bays aligned over the painted wooden balustrade -->
        ${gearBays.map((g) => `
          <button type="button" class="v7-mountain-gear-bay${activeSport === g.id ? ' is-selected' : ''}"
            style="${g.box}" data-sport-pick="${g.id}" aria-pressed="${activeSport === g.id ? 'true' : 'false'}"
            aria-label="${escapeHtml(isZh ? g.zh : g.en)}">
            <span class="v7-gear-label-chip">${escapeHtml(isZh ? g.zh : g.en)}</span>
          </button>
        `).join('')}

        <section class="v7-balustrade-plank" aria-live="polite">
          ${plankBodyHtml}
        </section>
      </div>
    `;

    mountEl.querySelector('#v7-mountain-back').addEventListener('click', () => onExit(), { signal });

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

    mountEl.querySelectorAll('[data-slate-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = slateTasks.find((t) => t.id === btn.dataset.slateId);
        if (item) {
          item.assigned = item.assigned === 'brain' ? 'ai' : 'brain';
          sfx.playFlipTile();
          render();
        }
      }, { signal });
    });
  }

  mountEl.addEventListener('v7:lang', render, { signal });
  render();

  return {
    refreshLang: render,
    destroy() {},
  };
}
