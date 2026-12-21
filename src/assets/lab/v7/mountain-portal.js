// Portal A: Alpine Snowy Mountain Door -> Mt. Siguniang Panorama & Diegetic Trailhead Gear Rack
// Foreground wooden balustrade presents Trail Running (9 3D-flipping Tyvek race bibs),
// Triathlon (51.5 km standard distance), Road Cycling (ringable brass bell & log), and CrossFit (chalkboard workout).

import { escapeHtml } from '../lab-common.js';

export function mountMountainPortal(mountEl, { data, getLang, sfx, onExit }) {
  let activeSport = 'trail';
  let flippedBibId = data.races[3]?.id || data.races[0]?.id; // Shennongjia 70km highlighted initially
  let bellRinging = false;

  // CrossFit interactive brain-vs-AI slate items (from /blog/protect-brain/)
  const slateTasks = [
    { id: 't1', assigned: 'brain', en: 'Defining the research question & identification strategy (Load 8)', zh: '定义核心研究问题与因果识别策略（负荷 8）' },
    { id: 't2', assigned: 'ai', en: 'Boilerplate CSV schema parsing & format conversion (Load 1)', zh: '常规数据表清洗与格式脚本转换（负荷 1）' },
    { id: 't3', assigned: 'brain', en: 'Writing your own first hunch before opening AI feedback (Load 4)', zh: '打开 AI 追问前先写下自己的第一判断（负荷 4）' },
    { id: 't4', assigned: 'ai', en: 'Batch timestamp alignment for rough podcast silence cuts (Load 2)', zh: '播客静音段与语气词时间戳批量初筛（负荷 2）' },
  ];

  function render() {
    const isZh = getLang() === 'zh';

    const tabs = [
      { id: 'trail', en: 'Trail Running · 9 Race Bibs', zh: '山野越野跑 · 9 张赛事号码布' },
      { id: 'triathlon', en: 'Triathlon · 51.5 km', zh: '铁人三项 · 51.5 km 标铁' },
      { id: 'cycling', en: 'Cycling · Brass Bell & Log', zh: '公路与山野骑行 · 黄铜车铃' },
      { id: 'crossfit', en: 'CrossFit · Chalk Slate', zh: 'CrossFit · 训练黑板' },
    ];

    let detailHtml = '';
    if (activeSport === 'trail') {
      detailHtml = `
        <div class="v7-mountain-tray-head">
          <div>
            <span class="v7-wood-tag">${isZh ? '四姑娘山门外 · 越野号码布木挂板' : 'MT. SIGUNIANG OVERLOOK · TRAILHEAD BIB RACK'}</span>
            <h2>${isZh ? '2025–2026 九场真实耐力赛（点击任意杜邦纸号码布 3D 翻面）' : 'Nine Documented 2025–2026 Endurance Courses (Click any Tyvek bib to flip 180°)'}</h2>
          </div>
        </div>
        <div class="v7-bib-grid" role="group" aria-label="${isZh ? '九场耐力赛号码布' : 'Nine endurance race bibs'}">
          ${data.races.map((r) => {
            const isFlipped = flippedBibId === r.id;
            return `
              <button type="button" class="v7-bib-card${isFlipped ? ' is-flipped' : ''}${r.dnf ? ' is-dnf' : ''}" data-bib-id="${escapeHtml(r.id)}" aria-pressed="${isFlipped ? 'true' : 'false'}">
                <span class="v7-bib-inner">
                  <span class="v7-bib-face v7-bib-front">
                    <span class="v7-bib-pins"><i></i><i></i></span>
                    <span class="v7-bib-date">${escapeHtml(r.date)}</span>
                    <strong class="v7-bib-num">${escapeHtml(r.bibNo)}</strong>
                    <span class="v7-bib-name">${escapeHtml(r.name[isZh ? 'zh' : 'en'])}</span>
                    <span class="v7-bib-dist">${escapeHtml(r.distance[isZh ? 'zh' : 'en'])}</span>
                  </span>
                  <span class="v7-bib-face v7-bib-back">
                    <span class="v7-bib-rfid">RFID · TIMING CHIP</span>
                    <strong>${escapeHtml(r.name[isZh ? 'zh' : 'en'])}</strong>
                    <span>${escapeHtml(r.discipline[isZh ? 'zh' : 'en'])}</span>
                    <span>${isZh ? '里程：' : 'Course: '}${escapeHtml(r.distance[isZh ? 'zh' : 'en'])}</span>
                    ${r.url ? `<span class="v7-bib-url" data-ext-url="${escapeHtml(r.url)}">${isZh ? '赛事官网 ↗' : 'Official course ↗'}</span>` : `<span class="v7-bib-note">${escapeHtml(r.linkNote ? r.linkNote[isZh ? 'zh' : 'en'] : (isZh ? '待作者补充成绩页' : 'Result URL awaiting owner'))}</span>`}
                  </span>
                </span>
              </button>
            `;
          }).join('')}
        </div>
      `;
    } else if (activeSport === 'triathlon') {
      detailHtml = `
        <div class="v7-sport-plank">
          <span class="v7-wood-tag">${isZh ? '木栏挂钩 · 泳镜与气动头盔' : 'GEAR PEG · OPEN-WATER GOGGLES & AERO HELMET'}</span>
          <h2>${isZh ? '标准距离铁人三项（51.5 km：1.5 km 游泳 / 40 km 骑行 / 10 km 跑步）' : 'Standard Olympic Triathlon (51.5 km: 1.5 km Swim / 40 km Bike / 10 km Run)'}</h2>
          <p>${isZh
            ? '记录于 2025 年夏季北京昌平铁人三项赛与曹妃甸国际铁人三项公开赛标准距离组别。三项换项把有氧耐力拆成三种完全不同的水陆节律。'
            : 'Documented across the 2025 Beijing Changping Standard Triathlon and Caofeidian International Triathlon Open—stringing open-water sighting, aero road pacing, and the final 10 km run off the bike.'}</p>
          <div class="v7-tri-splits">
            <div><strong>SWIM</strong><span>1.5 km Open Water</span></div>
            <div><strong>BIKE</strong><span>40.0 km Road Loop</span></div>
            <div><strong>RUN</strong><span>10.0 km Finish</span></div>
          </div>
          <p class="v7-gap-footnote">${isZh ? '换项分段用时与现场照片已列入作者待补清单。' : 'Transition split times and race-day photos are listed in the owner supply checklist.'}</p>
        </div>
      `;
    } else if (activeSport === 'cycling') {
      detailHtml = `
        <div class="v7-sport-plank">
          <span class="v7-wood-tag">${isZh ? '木桩黄铜车铃与皮革鞍包' : 'TIMBER POST · BRASS BICYCLE BELL & SADDLEBAG'}</span>
          <h2>${isZh ? '日常骑行与耐力有氧底座' : 'Road & Trail Cycling Log'}</h2>
          <p>${isZh
            ? '骑车是越野跑和铁三之外最日常的户外放空方式——不需要看屏幕，只有踏频、风声与坡度变化。拨一下木桩上的黄铜车铃试试！'
            : 'Alongside trail ultras and CrossFit, cycling is the simplest way to leave screens behind—cadence, wind, and gradient. Strike the brass bicycle bell mounted on the post!'}</p>
          <div class="v7-bell-row">
            <button type="button" class="v7-brass-bell-btn${bellRinging ? ' is-ringing' : ''}" id="v7-ring-bell-btn">
              ${isZh ? '拨响黄铜车铃 (Ding-Ring!)' : 'Strike Brass Bicycle Bell'}
            </button>
            <span class="v7-gap-footnote">${isZh ? '常骑北京/普林斯顿路线轨迹待作者增补' : 'Favorite Beijing & Princeton ride loops awaiting owner GPX notes'}</span>
          </div>
        </div>
      `;
    } else {
      detailHtml = `
        <div class="v7-chalkboard-frame">
          <div class="v7-chalk-head">
            <span>${isZh ? 'CROSSFIT 石板黑板 × 《在 AI 时代保护大脑》负荷公式：2^(复杂 + 未知 + 重要)' : 'CROSSFIT CHALK SLATE · PROTECTING THINKING MUSCLES: 2^(Complex + Unknown + Important)'}</span>
            <a class="v7-chalk-link" href="/blog/protect-brain/">${isZh ? '阅读原文 →' : 'Read essay →'}</a>
          </div>
          <p class="v7-chalk-sub">${isZh ? '点击任意训练条目，切换「亲自锻炼大脑」与「委派 AI 肌肉」：' : 'Click any rep below to toggle between [HUMAN BRAIN REP] and [DELEGATE TO AI]:'}</p>
          <div class="v7-chalk-list">
            ${slateTasks.map((t) => `
              <button type="button" class="v7-chalk-item is-${t.assigned}" data-slate-id="${t.id}">
                <span class="v7-chalk-pill">${t.assigned === 'brain' ? (isZh ? '亲自练脑' : 'HUMAN BRAIN') : (isZh ? '交给 AI' : 'AI MUSCLE')}</span>
                <span>${escapeHtml(isZh ? t.zh : t.en)}</span>
              </button>
            `).join('')}
          </div>
        </div>
      `;
    }

    mountEl.innerHTML = `
      <div class="v7-mountain-shell" data-portal="mountains">
        <div class="v7-mountain-backdrop" style="background-image:url('/assets/lab/v7/art/mountains-v7.webp')">
          <!-- Direct clickable physical gear hotspots aligned over the painted wooden deck railing -->
          <button type="button" class="v7-rail-hotspot${activeSport === 'trail' ? ' is-selected' : ''}" data-sport-pick="trail" style="left:14.5%;top:56%;width:19.5%;height:39%;" aria-label="${isZh ? '越野跑号码布挂板' : 'Trail running race bibs'}"></button>
          <button type="button" class="v7-rail-hotspot${activeSport === 'triathlon' ? ' is-selected' : ''}" data-sport-pick="triathlon" style="left:38.5%;top:60%;width:14.5%;height:20%;" aria-label="${isZh ? '铁人三项泳镜与头盔' : 'Triathlon goggles and helmet'}"></button>
          <button type="button" class="v7-rail-hotspot${activeSport === 'cycling' ? ' is-selected' : ''}" data-sport-pick="cycling" style="left:58.5%;top:56%;width:12%;height:37%;" aria-label="${isZh ? '骑行黄铜车铃与车轮' : 'Cycling brass bell and wheel'}"></button>
          <button type="button" class="v7-rail-hotspot${activeSport === 'crossfit' ? ' is-selected' : ''}" data-sport-pick="crossfit" style="left:71.5%;top:60%;width:16.5%;height:35%;" aria-label="${isZh ? 'CrossFit 石板黑板与壶铃' : 'CrossFit chalkboard and kettlebell'}"></button>
        </div>

        <div class="v7-portal-topbar">
          <button type="button" class="v7-brass-back" id="v7-mountain-back">
            ${isZh ? '← 拉上雪山木门返回极客工坊 (Esc)' : '← Pull timber door shut & return to Workshop (Esc)'}
          </button>
          <div class="v7-rail-tabs" role="tablist" aria-label="${isZh ? '雪山平台运动装备架' : 'Trailhead sports gear rack'}">
            ${tabs.map((t) => `
              <button type="button" role="tab" aria-selected="${activeSport === t.id ? 'true' : 'false'}" class="v7-rail-tab${activeSport === t.id ? ' is-active' : ''}" data-sport-pick="${t.id}">
                ${escapeHtml(isZh ? t.zh : t.en)}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="v7-mountain-deck-drawer">
          ${detailHtml}
        </div>
      </div>
    `;

    mountEl.querySelector('#v7-mountain-back').addEventListener('click', () => onExit());

    mountEl.querySelectorAll('[data-sport-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.sportPick;
        if (next === 'cycling') sfx.playBikeBell();
        else sfx.playSwitchSnap();
        activeSport = next;
        render();
      });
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
      });
    });

    const bellBtn = mountEl.querySelector('#v7-ring-bell-btn');
    if (bellBtn) {
      bellBtn.addEventListener('click', () => {
        sfx.playBikeBell();
        bellRinging = true;
        render();
        setTimeout(() => { bellRinging = false; }, 450);
      });
    }

    mountEl.querySelectorAll('[data-slate-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = slateTasks.find((t) => t.id === btn.dataset.slateId);
        if (item) {
          item.assigned = item.assigned === 'brain' ? 'ai' : 'brain';
          sfx.playFlipTile();
          render();
        }
      });
    });
  }

  render();

  return {
    refreshLang: render,
    destroy() {},
  };
}
