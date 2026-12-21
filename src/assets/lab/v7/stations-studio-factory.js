// In-World Direct-Object Close-Up Stations for Room 3 (Painting Studio & Podcast Corner) & Room 4 (AI Team Factory)
// - Painting Studio (closeup-easel.webp): honest gesso-primed linen frames on the oak easel + clickable porcelain gouache palette
// - Podcast Corner (closeup-podcast.webp): demand-driven 1/4-inch open-reel deck + truthful two-pass podcast-cutter-skills schematic
// - AI Team Factory (station-factory.webp): dedicated 4-bay clockwork-and-oak factory scene with controls directly on the 4 machines

import { escapeHtml } from '../lab-common.js';

export function mountStudioOrFactoryStation(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit, onSwitchStation }) {
  let cleanup = null;

  if (station.id === 'studio-easel') {
    mountPaintingEasel(mountEl, { station, data, getLang, sfx, signal, onExit });
  } else if (station.id === 'studio-podcast') {
    cleanup = mountPodcastBooth(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit });
  } else if (station.id.startsWith('factory-')) {
    mountAiFactoryStation(mountEl, { station, data, getLang, sfx, signal, onExit, onSwitchStation });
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

// ---------------------------------------------------------------------------
// 8. PAINTING STUDIO · OAK H-FRAME EASEL, CANVAS RACK & GOUACHE PALETTE
//    100% honest primed canvases (zero misattributed essay images!)
// ---------------------------------------------------------------------------
function mountPaintingEasel(mountEl, { station, data, getLang, sfx, signal, onExit }) {
  let canvasIdx = 0;
  const dabs = ['#2e5984', '#c9963f'];

  const pigments = [
    { color: '#2e5984', en: 'Ultramarine Gouache', zh: '群青水粉' },
    { color: '#c9963f', en: 'Yellow Ochre', zh: '土黄水粉' },
    { color: '#9e4329', en: 'Burnt Sienna', zh: '熟赭水粉' },
    { color: '#3b6d56', en: 'Viridian Green', zh: '翠绿水粉' },
    { color: '#dfd2b5', en: 'Titanium Buff', zh: '钛白暖底' },
  ];

  function render() {
    const isZh = getLang() === 'zh';
    const item = data.studioCanvases[canvasIdx] || data.studioCanvases[0];

    mountEl.innerHTML = `
      <div class="v7-object-scene" style="background-image:url('${escapeHtml(station.art)}')">
        <button type="button" class="v7-brass-back" id="v7-station-back">
          ${escapeHtml(isZh ? `<- ${station.returnLabel.zh} (Esc)` : `<- ${station.returnLabel.en} (Esc)`)}
        </button>

        <!-- Honest gesso-primed linen frame resting squarely on the painted oak H-frame easel ledge -->
        <article class="v7-easel-mounted-frame" aria-label="${escapeHtml(item.title[isZh ? 'zh' : 'en'])}">
          <span class="v7-masking-tape-note">FRAME #${escapeHtml(item.slot)} · ${escapeHtml(item.medium[isZh ? 'zh' : 'en'])}</span>

          <div class="v7-linen-center">
            <h2>${escapeHtml(item.title[isZh ? 'zh' : 'en'])}</h2>
            <p>${escapeHtml(item.note[isZh ? 'zh' : 'en'])}</p>
          </div>

          <div>
            <div class="v7-swatch-strip" aria-label="${isZh ? '水粉试色纸条' : 'Clipped gouache color test strip'}">
              <span class="v7-gap-footnote">${isZh ? '试色条：' : 'Palette test:'}</span>
              ${dabs.map((c) => `<span class="v7-swatch-dab" style="background:${escapeHtml(c)}"></span>`).join('')}
            </div>
            <p class="v7-gap-footnote" style="margin:6px 0 0">
              ${isZh
                ? '待作者补充：5–12 幅真实原创画作扫描件、标题、年份与媒材尺寸。'
                : 'Owner checklist: 5–12 real painting scans/photos, titles, years, media & dimensions.'}
            </p>
          </div>
        </article>

        <!-- Direct selection over the painted bottom-left upright wooden canvas storage rack -->
        <div class="v7-painted-rack-box" role="group" aria-label="${isZh ? '立式木画框架' : 'Wooden canvas rack'}">
          ${data.studioCanvases.map((c, idx) => `
            <button type="button" class="v7-rack-frame-btn${idx === canvasIdx ? ' is-on-easel' : ''}"
              data-canvas="${idx}" aria-pressed="${idx === canvasIdx ? 'true' : 'false'}">
              #${escapeHtml(c.slot)} · ${escapeHtml(isZh ? `画框 ${c.slot}` : `Studio Frame ${c.slot}`)}
            </button>
          `).join('')}
        </div>

        <!-- Direct gouache pigment wells over the painted bottom-right porcelain palette table -->
        <div class="v7-gouache-palette-tray" role="group" aria-label="${isZh ? '白瓷调色盘水粉颜料' : 'Porcelain gouache palette pigments'}">
          ${pigments.map((p) => `
            <button type="button" class="v7-pigment-well" style="--pigment:${p.color}"
              data-pigment="${p.color}" aria-label="${escapeHtml(isZh ? `蘸取${p.zh}试色` : `Dab ${p.en} onto test strip`)}"></button>
          `).join('')}
        </div>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit(), { signal });

    mountEl.querySelectorAll('[data-canvas]').forEach((btn) => {
      btn.addEventListener('click', () => {
        canvasIdx = Number(btn.dataset.canvas);
        sfx.playCanvasPlace();
        render();
      }, { signal });
    });

    mountEl.querySelectorAll('[data-pigment]').forEach((btn) => {
      btn.addEventListener('click', () => {
        dabs.push(btn.dataset.pigment);
        if (dabs.length > 7) dabs.shift();
        sfx.playPageTurn();
        render();
      }, { signal });
    });
  }

  mountEl.addEventListener('v7:lang', render, { signal });
  sfx.playCanvasPlace();
  render();
}

// ---------------------------------------------------------------------------
// 9. PODCAST CORNER · EMERGENCE FM OPEN-REEL DECK (closeup-podcast.webp)
//    Demand-driven reel spin (0 rAF when stopped) + truthful two-pass schematic
// ---------------------------------------------------------------------------
function mountPodcastBooth(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit }) {
  let passKey = 'rough'; // 'rough' | 'fine'
  let transportRunning = false; // Idle-zero on entry until visitor presses a transport key!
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
    reelAngle = (reelAngle + (passKey === 'fine' ? 3.1 : 2.3)) % 360;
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
    const passSpec = deck.passes[passKey];

    mountEl.innerHTML = `
      <div class="v7-object-scene" style="background-image:url('${escapeHtml(station.art)}')">
        <button type="button" class="v7-brass-back" id="v7-station-back">
          ${escapeHtml(isZh ? `<- ${station.returnLabel.zh} (Esc)` : `<- ${station.returnLabel.en} (Esc)`)}
        </button>

        <section class="v7-podcast-deck-chassis" aria-label="${isZh ? '《涌现FM》开盘机与双轮剪辑架构台' : 'Emergence FM Open-Reel Deck & Two-Pass Cutter Architecture'}">
          <div class="v7-console-top">
            <div class="v7-reels-pair">
              <div class="v7-tape-reel" aria-hidden="true"></div>
              <div>
                <span class="v7-onair-lamp${transportRunning ? ' is-lit' : ''}">${transportRunning ? 'TRANSPORT ROLLING' : 'STANDBY · STOPPED'}</span>
                <div style="font:700 13px/1.3 var(--lab-font-serif,Georgia,serif);margin-top:3px">
                  ${isZh ? '《涌现FM》 · podcast-cutter-skills' : 'Emergence FM · podcast-cutter-skills'}
                </div>
              </div>
              <div class="v7-tape-reel" aria-hidden="true"></div>
            </div>

            <div class="v7-vu-pair" aria-hidden="true">
              <div class="v7-vu-meter"><span>VU · L</span><div class="v7-vu-needle"></div></div>
              <div class="v7-vu-meter"><span>VU · R</span><div class="v7-vu-needle"></div></div>
            </div>
          </div>

          <div class="v7-piano-keys" role="group" aria-label="${isZh ? '开盘机机械琴键' : 'Reel transport piano keys'}">
            <button type="button" class="v7-piano-key${transportRunning && passKey === 'rough' ? ' is-latched' : ''}"
              data-pass="rough" aria-pressed="${transportRunning && passKey === 'rough' ? 'true' : 'false'}">
              ${isZh ? '按下琴键：第一轮粗审 (Pass 1 Rough)' : 'ENGAGE PASS 1 · ROUGH TIMELINE'}
            </button>
            <button type="button" class="v7-piano-key${transportRunning && passKey === 'fine' ? ' is-latched' : ''}"
              data-pass="fine" aria-pressed="${transportRunning && passKey === 'fine' ? 'true' : 'false'}">
              ${isZh ? '按下琴键：第二轮精修 (Pass 2 Fine)' : 'ENGAGE PASS 2 · ISOLATED TIMELINE'}
            </button>
            <button type="button" class="v7-piano-key${!transportRunning ? ' is-latched' : ''}"
              id="v7-deck-stop" aria-pressed="${!transportRunning ? 'true' : 'false'}">
              ${isZh ? '停机 (STOP)' : 'STOP DECK'}
            </button>
          </div>

          <div class="v7-schematic-banner">
            <strong>${escapeHtml(passSpec.label[isZh ? 'zh' : 'en'])}</strong> —
            ${escapeHtml(deck.disclaimer[isZh ? 'zh' : 'en'])}
          </div>

          <p style="margin:0;font-size:12.5px;line-height:1.5;color:var(--v7-ink-soft)">
            ${escapeHtml(passSpec.note[isZh ? 'zh' : 'en'])}
          </p>

          <ul class="v7-splice-list">
            ${passSpec.candidates.map((c) => `
              <li class="v7-splice-row${c.status === 'rejected' ? ' is-kept' : ''}">
                <span class="v7-seg-tag">[${escapeHtml(c.kind.toUpperCase())}]</span>
                <span>${escapeHtml(isZh ? c.zh : c.en)}</span>
              </li>
            `).join('')}
          </ul>

          <footer class="v7-page-foot">
            <div class="v7-offprint-links">
              <a class="v7-ink-link" href="${escapeHtml(deck.podcastUrl)}" target="_blank" rel="noopener">
                ${isZh ? '在小宇宙收听《涌现FM》节目' : 'Listen to Emergence FM on Xiaoyuzhou'}
              </a>
              <a class="v7-ink-link" href="${escapeHtml(deck.cutterUrl)}">
                ${isZh ? '阅读双轮剪辑架构文档 ->' : 'Read podcast-cutter-skills write-up ->'}
              </a>
              <a class="v7-ink-link" href="${escapeHtml(deck.repoUrl)}" target="_blank" rel="noopener">GitHub</a>
            </div>
            <span class="v7-gap-footnote">${isZh ? '真实代表单集原声待作者指定' : 'Episode audio picks awaiting owner'}</span>
          </footer>
        </section>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => {
      stopReelLoop();
      onExit();
    }, { signal });

    mountEl.querySelectorAll('[data-pass]').forEach((btn) => {
      btn.addEventListener('click', () => {
        passKey = btn.dataset.pass;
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

// ---------------------------------------------------------------------------
// 10. AI TEAM FACTORY · DEDICATED 4-BAY CONTROL FLOOR (station-factory.webp)
//     Direct controls mounted on the 4 painted machines + truthful 2025-11-06 schedule note
// ---------------------------------------------------------------------------
function mountAiFactoryStation(mountEl, { station, data, getLang, sfx, signal, onExit, onSwitchStation }) {
  let currentId = station.id;
  // Accurate to 2025-11-06 claude-work-habits note: 16 daily 30-min task blocks vs Claude's discussed 12 task + 4 open blocks!
  let schedulePreset = '16-task'; // '16-task' | '12-plus-4'
  const blocks = Array.from({ length: 16 }, () => 'task');
  const codeGates = [true, true, false];
  let assayMode = 'reviewer'; // 'generator' | 'reviewer'
  let galleyVerified = false;

  const bays = [
    { id: 'factory-schedule', box: 'left:3%;top:22%;width:23%;height:34%;', en: '01 · SCHEDULE', zh: '01 · 日程台' },
    { id: 'factory-research', box: 'left:26.5%;top:24%;width:23.5%;height:34%;', en: '02 · RESEARCH', zh: '02 · 化验天平' },
    { id: 'factory-code', box: 'left:50.5%;top:22%;width:22.5%;height:35%;', en: '03 · CODE', zh: '03 · 代码终端' },
    { id: 'factory-writing', box: 'left:73.5%;top:24%;width:23.5%;height:34%;', en: '04 · WRITING', zh: '04 · 校样滚筒' },
  ];

  function applyPreset(preset) {
    schedulePreset = preset;
    for (let i = 0; i < 16; i++) {
      blocks[i] = (preset === '12-plus-4' && i >= 12) ? 'open' : 'task';
    }
  }

  function render() {
    const isZh = getLang() === 'zh';
    const spec = data.factoryStations[currentId] || data.factoryStations['factory-schedule'];
    const openCount = blocks.filter((b) => b === 'open').length;
    const taskCount = 16 - openCount;

    let bayControlsHtml = '';
    if (currentId === 'factory-schedule') {
      bayControlsHtml = `
        <button type="button" class="v7-piano-key${schedulePreset === '16-task' ? ' is-latched' : ''}" data-preset="16-task">
          ${isZh ? '2025-11-06 现状：16 个具体任务块' : 'Nov 6 Note Baseline: 16 Concrete Blocks'}
        </button>
        <button type="button" class="v7-piano-key${schedulePreset === '12-plus-4' ? ' is-latched' : ''}" data-preset="12-plus-4">
          ${isZh ? '讨论方案：12 任务块 + 4 自由探索块' : 'Discussed Option: 12 Task + 4 Open Blocks'}
        </button>
        <span class="v7-gap-footnote" style="align-self:center">
          ${isZh ? `当前排板：${taskCount} 任务 / ${openCount} 留白（点左上墙面木格可逐格拨动）` : `Board: ${taskCount} Task / ${openCount} Open (click wall tiles above)`}
        </span>
      `;
    } else if (currentId === 'factory-research') {
      bayControlsHtml = `
        <button type="button" class="v7-piano-key${assayMode === 'generator' ? ' is-latched' : ''}" data-assay="generator">
          ${isZh ? '基准：逐行直接生成（方差坍缩）' : 'Baseline: Row-by-Row Generation (Collapsed)'}
        </button>
        <button type="button" class="v7-piano-key${assayMode === 'reviewer' ? ' is-latched' : ''}" data-assay="reviewer">
          ${isZh ? 'LLM-as-Reviewer：GSS 2018 候选分布评审' : 'LLM-as-Reviewer: GSS 2018 Distribution Judge'}
        </button>
      `;
    } else if (currentId === 'factory-code') {
      const gateLabels = [
        { en: 'Gate 1: Human Plan', zh: '关卡 1: 人类规划' },
        { en: 'Gate 2: Isolated Tests', zh: '关卡 2: 隔离测试' },
        { en: 'Gate 3: DESIGN.md Check', zh: '关卡 3: 界面回归' },
      ];
      bayControlsHtml = gateLabels.map((g, idx) => `
        <button type="button" class="v7-piano-key${codeGates[idx] ? ' is-latched' : ''}" data-gate="${idx}" aria-pressed="${codeGates[idx] ? 'true' : 'false'}">
          [${codeGates[idx] ? 'ON' : 'OFF'}] ${escapeHtml(isZh ? g.zh : g.en)}
        </button>
      `).join('');
    } else {
      bayControlsHtml = `
        <button type="button" class="v7-piano-key${galleyVerified ? ' is-latched' : ''}" id="v7-roll-proof" aria-pressed="${galleyVerified ? 'true' : 'false'}">
          ${galleyVerified
            ? (isZh ? '[已核实] 干净上下文 Problem / Clue / Decision 锚点通过' : '[VERIFIED] Clean-Context Problem / Clue / Decision Anchors Checked')
            : (isZh ? '摇动右侧压印滚筒：核查校样原文锚点' : 'Roll Proofing Press: Audit Source Anchors')}
        </button>
      `;
    }

    mountEl.innerHTML = `
      <div class="v7-object-scene" style="background-image:url('${escapeHtml(station.art)}')">
        <button type="button" class="v7-brass-back" id="v7-station-back">
          ${escapeHtml(isZh ? '<- 退回 AI 小工厂全景 (Esc)' : '<- Step back to AI Factory Floor (Esc)')}
        </button>

        <!-- Direct interactive 16-block wooden grid mounted on Bay 1's painted wall frame -->
        <div class="v7-bay1-grid-mount" role="group" aria-label="${isZh ? '16 个半小时木质时间块' : '16 thirty-minute wooden schedule blocks'}">
          ${blocks.map((kind, idx) => {
            const vis = kind === 'task' ? `T${idx + 1}` : 'OPEN';
            return `
            <button type="button" class="v7-mini-block is-${kind}" data-block="${idx}"
              aria-label="${escapeHtml(`${vis} · Block ${idx + 1} (${kind})`)}">
              ${vis}
            </button>
          `;
          }).join('')}
        </div>

        <!-- Live green phosphor status inside Bay 3's painted curved CRT -->
        <div class="v7-bay3-crt-overlay" aria-hidden="true">
          <div>agenterm // tty</div>
          <div>gates: ${codeGates.filter(Boolean).length}/3 ON</div>
          <div>${codeGates.every(Boolean) ? 'READY TO MERGE' : 'AWAITING GATE'}</div>
        </div>

        <!-- Direct machine hotspots over all 4 painted factory bays -->
        ${bays.map((b) => `
          <button type="button" class="v7-factory-bay-hotspot${b.id === currentId ? ' is-selected' : ''}"
            style="${b.box}" data-bay="${b.id}" aria-pressed="${b.id === currentId ? 'true' : 'false'}"
            aria-label="${escapeHtml(isZh ? b.zh : b.en)}">
            <span class="v7-bay-badge">${escapeHtml(isZh ? b.zh : b.en)}</span>
          </button>
        `).join('')}

        <!-- Compact lower apron ledger keeping all 4 painted machines & brass pneumatic pipes visible above -->
        <section class="v7-factory-apron" aria-label="${escapeHtml(spec.role[isZh ? 'zh' : 'en'])}">
          <div class="v7-apron-top">
            <div>
              <span class="v7-ms-tag">${escapeHtml(spec.code)}</span>
              <h2>${escapeHtml(spec.role[isZh ? 'zh' : 'en'])}</h2>
            </div>
            <button type="button" class="v7-brass-lever-btn" id="v7-pull-dispatch-lever">
              ${isZh ? '拉下黄铜派单杆 -> 传送下一工位' : 'Pull Brass Lever -> Next Machine'}
            </button>
          </div>

          <p class="v7-apron-note">${escapeHtml(spec.leadNote[isZh ? 'zh' : 'en'])}</p>

          <div class="v7-apron-controls">
            ${bayControlsHtml}
          </div>

          <div class="v7-apron-projects">
            ${spec.projects.map((p) => `
              <div class="v7-apron-proj">
                <strong><a class="v7-ink-link" href="${escapeHtml(p.url)}"${p.url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${escapeHtml(p.name[isZh ? 'zh' : 'en'])}</a></strong>
                <span>${escapeHtml(p.summary[isZh ? 'zh' : 'en'])}</span>
                ${p.secondUrl ? ` · <a class="v7-ink-link" href="${escapeHtml(p.secondUrl)}">${isZh ? '关联文章' : 'Related'}</a>` : ''}
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit(), { signal });

    mountEl.querySelectorAll('[data-bay]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentId = btn.dataset.bay;
        if (onSwitchStation) onSwitchStation(currentId);
        sfx.playFactoryDispatch();
        render();
      }, { signal });
    });

    mountEl.querySelector('#v7-pull-dispatch-lever').addEventListener('click', () => {
      const idx = bays.findIndex((b) => b.id === currentId);
      currentId = bays[(idx + 1) % bays.length].id;
      if (onSwitchStation) onSwitchStation(currentId);
      sfx.playFactoryDispatch();
      render();
    }, { signal });

    mountEl.querySelectorAll('[data-block]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentId = 'factory-schedule';
        const i = Number(btn.dataset.block);
        blocks[i] = blocks[i] === 'task' ? 'open' : 'task';
        sfx.playFlipTile();
        render();
      }, { signal });
    });

    mountEl.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyPreset(btn.dataset.preset);
        sfx.playFlipTile();
        render();
      }, { signal });
    });

    mountEl.querySelectorAll('[data-assay]').forEach((btn) => {
      btn.addEventListener('click', () => {
        assayMode = btn.dataset.assay;
        sfx.playSwitchSnap();
        render();
      }, { signal });
    });

    mountEl.querySelectorAll('[data-gate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = Number(btn.dataset.gate);
        codeGates[i] = !codeGates[i];
        sfx.playSwitchSnap();
        render();
      }, { signal });
    });

    mountEl.querySelector('#v7-roll-proof')?.addEventListener('click', () => {
      galleyVerified = !galleyVerified;
      sfx.playNewsprintTurn();
      render();
    }, { signal });
  }

  mountEl.addEventListener('v7:lang', render, { signal });
  sfx.playFactoryDispatch();
  render();
}
