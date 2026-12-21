// In-World Full-Bleed Close-Up Stations for Room 3 (Painting Studio & Podcast Corner) & Room 4 (AI Team Factory)
// Zero modal dialogs or dimmed card overlays: canvases rest physically on the painted oak easel; reels turn on the walnut broadcast desk;
// work tickets travel across the 4 connected clockwork-and-oak AI Factory stations.

import { escapeHtml } from '../lab-common.js';

export function mountStudioOrFactoryStation(mountEl, { station, data, getLang, sfx, reducedMotion, onExit, onSwitchStation }) {
  let cleanup = null;

  if (station.id === 'studio-easel') {
    mountPaintingEasel(mountEl, { station, data, getLang, sfx, onExit });
  } else if (station.id === 'studio-podcast') {
    cleanup = mountPodcastBooth(mountEl, { station, data, getLang, sfx, reducedMotion, onExit });
  } else if (station.id.startsWith('factory-')) {
    mountAiFactoryStation(mountEl, { station, data, getLang, sfx, onExit, onSwitchStation });
  }

  return {
    refreshLang() {
      mountEl.dispatchEvent(new CustomEvent('v7:lang'));
    },
    destroy() {
      if (cleanup) cleanup();
    },
  };
}

// ---------------------------------------------------------------------------
// 9. PAINTING STUDIO · NORTH-LIGHT OAK H-FRAME EASEL & CANVAS RACK
// ---------------------------------------------------------------------------
function mountPaintingEasel(mountEl, { station, data, getLang, sfx, onExit }) {
  let artIdx = 0;
  let rakingWarm = false;
  let detailZoom = false;

  function render() {
    const isZh = getLang() === 'zh';
    const art = data.studioArtworks[artIdx];

    mountEl.innerHTML = `
      <div class="v7-easel-scene${rakingWarm ? ' is-raking-warm' : ''}" style="background-image:url('/assets/lab/v7/art/closeup-easel.webp')">
        <div class="v7-station-topbar">
          <button type="button" class="v7-brass-back" id="v7-station-back">
            ${escapeHtml(isZh ? `← ${station.returnLabel.zh} (Esc)` : `← ${station.returnLabel.en} (Esc)`)}
          </button>
          <div class="v7-easel-tools">
            <button type="button" class="v7-issue-tab${rakingWarm ? ' is-active' : ''}" id="v7-easel-light">
              ${isZh ? (rakingWarm ? '画室光源：暖色侧射光' : '画室光源：北窗自然光') : (rakingWarm ? 'Light: Gallery Raking' : 'Light: North Daylight')}
            </button>
            <button type="button" class="v7-issue-tab${detailZoom ? ' is-active' : ''}" id="v7-easel-zoom">
              ${isZh ? (detailZoom ? '还原画幅比例' : '拉近细看肌理') : (detailZoom ? 'Fit Canvas' : 'Inspect Texture')}
            </button>
          </div>
        </div>

        <!-- Canvas resting directly on the painted oak H-frame easel ledge (y ~ 72.5%) -->
        <div class="v7-easel-canvas-slot${detailZoom ? ' is-zoomed' : ''}">
          <div class="v7-stretched-canvas${art.isGap ? ' is-primed-linen' : ''}" style="${art.tint ? `--linen-tint:${art.tint}` : ''}">
            ${art.src ? `
              <img src="${escapeHtml(art.src)}" alt="${escapeHtml(art.title[isZh ? 'zh' : 'en'])}" />
            ` : `
              <div class="v7-primed-surface">
                <span class="v7-linen-stamp">CANVAS #${escapeHtml(art.slotLabel)} · GESSOED LINEN</span>
                <strong>${escapeHtml(art.title[isZh ? 'zh' : 'en'])}</strong>
                <p>${escapeHtml(art.note[isZh ? 'zh' : 'en'])}</p>
              </div>
            `}
          </div>
        </div>

        <div class="v7-easel-bottom-rail">
          <div class="v7-rack-selector" role="tablist" aria-label="${isZh ? '立式木画框架' : 'Wooden canvas storage rack'}">
            ${data.studioArtworks.map((a, idx) => `
              <button type="button" role="tab" aria-selected="${idx === artIdx ? 'true' : 'false'}"
                class="v7-rack-slot${idx === artIdx ? ' is-on-easel' : ''}" data-art="${idx}">
                <span>#${escapeHtml(a.slotLabel)}</span>
                <strong>${escapeHtml(a.isGap ? (isZh ? '待补画框' : 'Primed Linen') : a.title[isZh ? 'zh' : 'en'])}</strong>
              </button>
            `).join('')}
          </div>

          <aside class="v7-gallery-placard">
            <span class="v7-ms-tag">${escapeHtml(`${art.year} · ${art.medium[isZh ? 'zh' : 'en']}`)}</span>
            <h2>${escapeHtml(art.title[isZh ? 'zh' : 'en'])}</h2>
            <p>${escapeHtml(art.note[isZh ? 'zh' : 'en'])}</p>
            ${art.url ? `<a class="v7-ink-link" href="${escapeHtml(art.url)}">${isZh ? '查看关联随笔 →' : 'Open accompanying essay →'}</a>` : `<span class="v7-gap-footnote">${isZh ? '待作者提供：高清画作扫描件 + 标题 + 年份 + 媒材尺寸' : 'Owner supply checklist: scan/photo, title, year, medium & size'}</span>`}
          </aside>
        </div>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit());
    mountEl.querySelector('#v7-easel-light').addEventListener('click', () => {
      rakingWarm = !rakingWarm;
      sfx.playLampChain();
      render();
    });
    mountEl.querySelector('#v7-easel-zoom').addEventListener('click', () => {
      detailZoom = !detailZoom;
      sfx.playCanvasPlace();
      render();
    });
    mountEl.querySelectorAll('[data-art]').forEach((btn) => {
      btn.addEventListener('click', () => {
        artIdx = Number(btn.dataset.art);
        detailZoom = false;
        sfx.playCanvasPlace();
        render();
      });
    });
  }

  mountEl.addEventListener('v7:lang', render);
  sfx.playCanvasPlace();
  render();
}

// ---------------------------------------------------------------------------
// 10. PODCAST RECORDING CORNER · EMERGENCE FM DUAL-REEL DECK
// ---------------------------------------------------------------------------
function mountPodcastBooth(mountEl, { station, data, getLang, sfx, reducedMotion, onExit }) {
  let tapeIdx = 0;
  let mode = 'fine'; // 'stopped' | 'rough' | 'fine'
  let activeSegIdx = 1;
  let reelAngle = 0;
  let rafId = 0;

  function tickDeck() {
    if (mode !== 'stopped' && !reducedMotion) {
      reelAngle = (reelAngle + (mode === 'fine' ? 3.2 : 2.3)) % 360;
      mountEl.querySelectorAll('.v7-tape-reel').forEach((el) => {
        el.style.transform = `rotate(${reelAngle.toFixed(1)}deg)`;
      });
      mountEl.querySelectorAll('.v7-vu-needle').forEach((el, idx) => {
        const deg = -18 + Math.sin(reelAngle * 0.14 + idx * 1.3) * 19;
        el.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      });
    }
    rafId = requestAnimationFrame(tickDeck);
  }

  function render() {
    const isZh = getLang() === 'zh';
    const tape = data.podcastTapes[tapeIdx];

    mountEl.innerHTML = `
      <div class="v7-closeup-scene" style="background-image:url('/assets/lab/v7/art/closeup-podcast.webp')">
        <div class="v7-station-topbar">
          <button type="button" class="v7-brass-back" id="v7-station-back">
            ${escapeHtml(isZh ? `← ${station.returnLabel.zh} (Esc)` : `← ${station.returnLabel.en} (Esc)`)}
          </button>
          <div class="v7-issue-strip" role="tablist" aria-label="${isZh ? '节目母带架' : 'Master tape shelf'}">
            ${data.podcastTapes.map((t, i) => `
              <button type="button" role="tab" aria-selected="${i === tapeIdx ? 'true' : 'false'}"
                class="v7-issue-tab${i === tapeIdx ? ' is-active' : ''}" data-tape="${i}">
                ${escapeHtml(`${t.code} · ${t.title[isZh ? 'zh' : 'en'].slice(0, 22)}`)}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="v7-podcast-desk-mount">
          <section class="v7-reel-console" aria-label="${escapeHtml(tape.title[isZh ? 'zh' : 'en'])}">
            <div class="v7-console-top">
              <div class="v7-reels-pair">
                <div class="v7-tape-reel" style="--reel-accent:${tape.color}"><i></i><i></i><i></i></div>
                <div class="v7-tape-head-bridge">
                  <span class="v7-onair-lamp${mode !== 'stopped' ? ' is-lit' : ''}">${mode !== 'stopped' ? 'ON AIR' : 'STANDBY'}</span>
                  <strong>${escapeHtml(tape.code)}</strong>
                </div>
                <div class="v7-tape-reel" style="--reel-accent:${tape.color}"><i></i><i></i><i></i></div>
              </div>

              <div class="v7-vu-pair" aria-hidden="true">
                <div class="v7-vu-meter"><span>VU · L</span><div class="v7-vu-needle"></div></div>
                <div class="v7-vu-meter"><span>VU · R</span><div class="v7-vu-needle"></div></div>
              </div>
            </div>

            <div class="v7-console-title">
              <h2>${escapeHtml(tape.title[isZh ? 'zh' : 'en'])}</h2>
              <p>${escapeHtml(tape.subtitle[isZh ? 'zh' : 'en'])}</p>
            </div>

            <div class="v7-piano-keys" role="group" aria-label="${isZh ? '磁带走带控制键' : 'Tape deck transport controls'}">
              <button type="button" class="v7-piano-key${mode === 'rough' ? ' is-latched' : ''}" data-mode="rough">
                ${isZh ? '▶ 试听粗剪轨 (Rough Cut)' : '▶ PLAY ROUGH CUT'}
              </button>
              <button type="button" class="v7-piano-key${mode === 'fine' ? ' is-latched' : ''}" data-mode="fine">
                ${isZh ? '▶ 试听精剪轨 (Fine Cut)' : '▶ PLAY FINE CUT'}
              </button>
              <button type="button" class="v7-piano-key${mode === 'stopped' ? ' is-latched' : ''}" data-mode="stopped">
                ${isZh ? '■ 停机 (STOP)' : '■ STOP'}
              </button>
            </div>

            <div class="v7-splice-rail" role="list">
              ${tape.segments.map((seg, idx) => {
                const skipped = mode === 'fine' && !seg.keep;
                return `
                  <button type="button" role="listitem" class="v7-splice-seg${idx === activeSegIdx ? ' is-focused' : ''}${skipped ? ' is-spliced-out' : ''}" data-seg="${idx}">
                    <code>${escapeHtml(seg.time)}</code>
                    <span class="v7-seg-tag">${escapeHtml(seg.tag)}</span>
                    <span class="v7-seg-txt">${escapeHtml(seg.text[isZh ? 'zh' : 'en'])}</span>
                  </button>
                `;
              }).join('')}
            </div>

            <footer class="v7-broadsheet-foot">
              <div class="v7-news-links">
                <a class="v7-ink-link" href="${escapeHtml(tape.podcastUrl)}" target="_blank" rel="noopener">
                  ${isZh ? '在小宇宙收听《涌现FM》节目 ↗' : 'Listen to Emergence FM on Xiaoyuzhou ↗'}
                </a>
                ${tape.url !== tape.podcastUrl ? `<a class="v7-ink-link" href="${escapeHtml(tape.url)}">${isZh ? '剪辑 Skills 设计详情 →' : 'Podcast Cutter write-up →'}</a>` : ''}
                ${tape.repoUrl ? `<a class="v7-ink-link" href="${escapeHtml(tape.repoUrl)}" target="_blank" rel="noopener">GitHub ↗</a>` : ''}
              </div>
            </footer>
          </section>
        </div>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit());
    mountEl.querySelectorAll('[data-tape]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tapeIdx = Number(btn.dataset.tape);
        activeSegIdx = 0;
        sfx.playTapeClunk();
        render();
      });
    });
    mountEl.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        sfx.playTapeClunk();
        render();
      });
    });
    mountEl.querySelectorAll('[data-seg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSegIdx = Number(btn.dataset.seg);
        sfx.playSwitchSnap();
        render();
      });
    });
  }

  mountEl.addEventListener('v7:lang', render);
  sfx.playTapeClunk();
  render();
  rafId = requestAnimationFrame(tickDeck);

  return () => cancelAnimationFrame(rafId);
}

// ---------------------------------------------------------------------------
// 12. AI TEAM FACTORY · 4 CONNECTED CLOCKWORK-AND-OAK STATIONS
// ---------------------------------------------------------------------------
function mountAiFactoryStation(mountEl, { station, data, getLang, sfx, onExit, onSwitchStation }) {
  let currentId = station.id;
  let ticketStep = ['factory-schedule', 'factory-research', 'factory-code', 'factory-writing'].indexOf(currentId);
  if (ticketStep < 0) ticketStep = 0;

  // Interactive mechanical state per station
  const scheduleBlocks = [
    'human', 'human', 'agent', 'agent',
    'human', 'agent', 'agent', 'explore',
    'human', 'agent', 'agent', 'agent',
    'human', 'explore', 'explore', 'human',
  ];
  const patchedLamps = [true, true, false];
  let assayMode = 'reviewer'; // 'generator' | 'reviewer'
  let galleyCranked = false;

  const pipelineOrder = [
    { id: 'factory-schedule', en: '01 · Schedule', zh: '01 · 日程调度' },
    { id: 'factory-research', en: '03 · Research', zh: '03 · 研究化验' },
    { id: 'factory-code', en: '02 · Code', zh: '02 · 代码锻造' },
    { id: 'factory-writing', en: '04 · Writing', zh: '04 · 写作校样' },
  ];

  function render() {
    const isZh = getLang() === 'zh';
    const spec = data.factoryStations[currentId];

    let machineWidget = '';
    if (currentId === 'factory-schedule') {
      const counts = { human: 0, agent: 0, explore: 0 };
      scheduleBlocks.forEach((b) => { counts[b]++; });
      machineWidget = `
        <div class="v7-factory-machine">
          <div class="v7-machine-head">
            <strong>${isZh ? '16 × 30 分钟机械翻页排班板（点击任意时间块翻牌）' : '16 x 30-Min Mechanical Split-Flap Board (Click any tile to flip)'}</strong>
            <span>${isZh
              ? `深度判断 ${counts.human} · AI 派单 ${counts.agent} · 留白探索 ${counts.explore}`
              : `Human ${counts.human} · Agent ${counts.agent} · Unscheduled ${counts.explore}`}</span>
          </div>
          <div class="v7-flap-grid">
            ${scheduleBlocks.map((kind, i) => `
              <button type="button" class="v7-flap-tile is-${kind}" data-flap="${i}">
                <small>B${String(i + 1).padStart(2, '0')}</small>
                <strong>${kind === 'human' ? (isZh ? '独立判断' : 'HUMAN') : kind === 'agent' ? (isZh ? 'AI 派单' : 'AGENT') : (isZh ? '无用留白' : 'EXPLORE')}</strong>
              </button>
            `).join('')}
          </div>
        </div>
      `;
    } else if (currentId === 'factory-code') {
      const lampNames = [
        { en: ' Gate 1 · Human Plan & Spec Approved', zh: '关卡 1 · 人类架构规划已确认' },
        { en: ' Gate 2 · Isolated Git Worktree Tests Green', zh: '关卡 2 · 独立 Worktree 测试全绿' },
        { en: ' Gate 3 · DESIGN.md Visual Regression Verified', zh: '关卡 3 · DESIGN.md 界面回归通过' },
      ];
      machineWidget = `
        <div class="v7-factory-machine">
          <div class="v7-machine-head">
            <strong>${isZh ? '黄铜跳线盘与三盏绿玻璃核验灯（点击插拔跳线）' : 'Brass Worktree Patchbay & Green Glass Verification Bulbs'}</strong>
            <span>${patchedLamps.every(Boolean) ? (isZh ? '全部核验通过 · 可合并' : 'ALL GATES GREEN') : (isZh ? '等待跳线核验' : 'AWAITING GATE')}</span>
          </div>
          <div class="v7-patch-row">
            ${lampNames.map((ln, idx) => `
              <button type="button" class="v7-bulb-jack${patchedLamps[idx] ? ' is-lit' : ''}" data-jack="${idx}">
                <span class="v7-glass-bulb" aria-hidden="true"></span>
                <span>${escapeHtml(isZh ? ln.zh : ln.en)}</span>
              </button>
            `).join('')}
          </div>
        </div>
      `;
    } else if (currentId === 'factory-research') {
      machineWidget = `
        <div class="v7-factory-machine">
          <div class="v7-machine-head">
            <strong>${isZh ? 'SSDataBench (GSS 2018 · S0–S7) 双盘黄铜分布天平' : 'SSDataBench (GSS 2018 · S0–S7) Two-Pan Distribution Assay'}</strong>
            <span>500 Dev Rows · Zero Human Labels</span>
          </div>
          <div class="v7-assay-toggle">
            <button type="button" class="v7-piano-key${assayMode === 'generator' ? ' is-latched' : ''}" data-assay="generator">
              ${isZh ? '基准 A：逐行直接生成问卷（方差坍缩偏移）' : 'Baseline A: Row-by-Row Generation (Variance Collapse)'}
            </button>
            <button type="button" class="v7-piano-key${assayMode === 'reviewer' ? ' is-latched' : ''}" data-assay="reviewer">
              ${isZh ? '方法 C：LLM-as-Reviewer 评审候选集分布（校准平衡）' : 'Method C: LLM-as-Reviewer Distribution Judge (Balanced)'}
            </button>
          </div>
        </div>
      `;
    } else {
      machineWidget = `
        <div class="v7-factory-machine">
          <div class="v7-machine-head">
            <strong>${isZh ? '红笔校样压印滚筒（干净上下文 Problem / Clue / Decision 锚点核查）' : 'Galley Proofing Roller (Clean-Context Problem / Clue / Decision Audit)'}</strong>
            <button type="button" class="v7-brass-bell-btn" id="v7-crank-galley">
              ${galleyCranked ? (isZh ? '✓ 原文锚点已核实 · 剔除幻觉指责' : '✓ Source Anchors Verified in Fresh Context') : (isZh ? '摇动黄铜滚筒核查校样 →' : 'Crank Brass Proofing Roller →')}
            </button>
          </div>
        </div>
      `;
    }

    mountEl.innerHTML = `
      <div class="v7-closeup-scene v7-factory-closeup" style="background-image:url('/assets/lab/v7/art/closeup-workbench.webp')">
        <div class="v7-factory-veil">
          <div class="v7-station-topbar">
            <button type="button" class="v7-brass-back" id="v7-station-back">
              ${escapeHtml(isZh ? '← 退回 AI 小工厂全景 (Esc)' : '← Step back to AI Factory Floor (Esc)')}
            </button>

            <div class="v7-pneumatic-rail" role="group" aria-label="${isZh ? '黄铜气动传票管线四工位' : 'Brass pneumatic pipeline stations'}">
              ${pipelineOrder.map((st, idx) => `
                <button type="button" aria-pressed="${st.id === currentId ? 'true' : 'false'}"
                  class="v7-pipe-stop${st.id === currentId ? ' is-active' : ''}" data-goto-station="${st.id}">
                  ${escapeHtml(isZh ? st.zh : st.en)}
                </button>
                ${idx < pipelineOrder.length - 1 ? '<span class="v7-pipe-arrow" aria-hidden="true">→</span>' : ''}
              `).join('')}
              <button type="button" class="v7-dispatch-lever-btn" id="v7-route-ticket">
                ${isZh ? '拉下黄铜派单杆传送工单 →' : 'Pull Brass Lever: Route Ticket →'}
              </button>
            </div>
          </div>

          <div class="v7-factory-console-sheet">
            <header class="v7-factory-head">
              <span class="v7-ms-tag">${escapeHtml(`${spec.code} · ${spec.mechanism[isZh ? 'zh' : 'en']}`)}</span>
              <h2>${escapeHtml(spec.role[isZh ? 'zh' : 'en'])}</h2>
              <p>${escapeHtml(spec.leadNote[isZh ? 'zh' : 'en'])}</p>
            </header>

            ${machineWidget}

            <div class="v7-factory-projects">
              ${spec.projects.map((p) => `
                <article class="v7-factory-proj-card">
                  <h3><a href="${escapeHtml(p.url)}"${p.url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${escapeHtml(p.name[isZh ? 'zh' : 'en'])}</a></h3>
                  <p>${escapeHtml(p.summary[isZh ? 'zh' : 'en'])}</p>
                  <div class="v7-news-links">
                    <a class="v7-ink-link" href="${escapeHtml(p.url)}"${p.url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${isZh ? '打开详情 →' : 'Open →'}</a>
                    ${p.secondUrl ? `<a class="v7-ink-link" href="${escapeHtml(p.secondUrl)}">${isZh ? '关联文章 →' : 'Related →'}</a>` : ''}
                    ${p.repoUrl ? `<a class="v7-ink-link" href="${escapeHtml(p.repoUrl)}" target="_blank" rel="noopener">GitHub ↗</a>` : ''}
                  </div>
                </article>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit());
    mountEl.querySelectorAll('[data-goto-station]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentId = btn.dataset.gotoStation;
        if (onSwitchStation) onSwitchStation(currentId);
        sfx.playFactoryDispatch();
        render();
      });
    });
    mountEl.querySelector('#v7-route-ticket').addEventListener('click', () => {
      const idx = pipelineOrder.findIndex((s) => s.id === currentId);
      const next = pipelineOrder[(idx + 1) % pipelineOrder.length];
      currentId = next.id;
      if (onSwitchStation) onSwitchStation(currentId);
      sfx.playFactoryDispatch();
      render();
    });
    mountEl.querySelectorAll('[data-flap]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = Number(btn.dataset.flap);
        const order = ['human', 'agent', 'explore'];
        scheduleBlocks[i] = order[(order.indexOf(scheduleBlocks[i]) + 1) % order.length];
        sfx.playFlipTile();
        render();
      });
    });
    mountEl.querySelectorAll('[data-jack]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = Number(btn.dataset.jack);
        patchedLamps[i] = !patchedLamps[i];
        sfx.playSwitchSnap();
        render();
      });
    });
    mountEl.querySelectorAll('[data-assay]').forEach((btn) => {
      btn.addEventListener('click', () => {
        assayMode = btn.dataset.assay;
        sfx.playSwitchSnap();
        render();
      });
    });
    mountEl.querySelector('#v7-crank-galley')?.addEventListener('click', () => {
      galleyCranked = !galleyCranked;
      sfx.playNewsprintTurn();
      render();
    });
  }

  mountEl.addEventListener('v7:lang', render);
  sfx.playFactoryDispatch();
  render();
}
