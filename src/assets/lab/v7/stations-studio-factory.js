// In-World Direct-Object Close-Up Stations for Room 3 (Painting Studio & Podcast Corner) & Room 4 (AI Team Factory) — Round 2
// - Painting Studio (closeup-easel.webp): paintable woven linen <canvas> resting directly on the oak easel + clickable porcelain gouache palette + wooden rack
// - Podcast Corner (closeup-podcast.webp): dark anodized-steel & walnut-cheek 1/4-inch open-reel recorder + illuminated magnetic splice track
// - AI Team Factory (station-factory.webp): controls mounted directly on the 4 painted machines + mobile horizontal pan + punched brass-grommet work tag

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

function renderPaperCornerBack(label) {
  return `
    <button type="button" class="v7-paper-corner-back" id="v7-station-back" aria-keyshortcuts="Escape">
      <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 6L7 11l6 5"/><path d="M8 11h8"/></svg>
      <span class="v7-sr-only">${escapeHtml(label)}</span>
    </button>
  `;
}

function wireBackdropDismiss(mountEl, onExit, signal) {
  const sceneEl = mountEl.querySelector('.v7-object-scene');
  if (!sceneEl) return;
  sceneEl.addEventListener('click', (e) => {
    if (e.target === sceneEl) {
      onExit();
    }
  }, { signal });
}

// ---------------------------------------------------------------------------
// 8. PAINTING STUDIO · PAINTABLE PRIMED LINEN CANVAS ON OAK H-FRAME EASEL
//    Zero text cards or authoring notes — dip gouache from palette & paint directly!
// ---------------------------------------------------------------------------
function mountPaintingEasel(mountEl, { station, data, getLang, sfx, signal, onExit }) {
  let canvasIdx = 0;
  let activeColor = '#2e5984';
  // Preserve painted gouache strokes across the 3 canvases in the wooden rack!
  const strokeStore = [[], [], []];

  const pigments = [
    { color: '#2e5984', en: 'Ultramarine Gouache', zh: '群青水粉' },
    { color: '#c9963f', en: 'Yellow Ochre', zh: '土黄水粉' },
    { color: '#9e4329', en: 'Burnt Sienna', zh: '熟赭水粉' },
    { color: '#3b6d56', en: 'Viridian Green', zh: '翠绿水粉' },
    { color: '#7b3346', en: 'Alizarin Crimson', zh: '茜红水粉' },
  ];

  function paintLinenGround(c, groundHex) {
    const g = c.getContext('2d');
    const w = c.width;
    const h = c.height;
    g.fillStyle = groundHex;
    g.fillRect(0, 0, w, h);

    // Subtle woven linen canvas warp & weft texture
    g.strokeStyle = 'rgba(130, 108, 78, 0.09)';
    g.lineWidth = 1;
    for (let x = 0; x < w; x += 5) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
    }
    for (let y = 0; y < h; y += 5) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    }

    // Replay gouache brushstrokes with layered matte body + bristle edge texture
    for (const st of strokeStore[canvasIdx]) {
      g.save();
      g.strokeStyle = st.color;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.globalAlpha = 0.56;
      g.lineWidth = 17;
      g.beginPath();
      st.pts.forEach(([px, py], i) => {
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      });
      g.stroke();

      g.globalAlpha = 0.78;
      g.lineWidth = 10.5;
      g.beginPath();
      st.pts.forEach(([px, py], i) => {
        if (i === 0) g.moveTo(px - 1, py - 0.8);
        else g.lineTo(px - 1, py - 0.8);
      });
      g.stroke();
      g.restore();
    }
  }

  function render() {
    const isZh = getLang() === 'zh';
    const item = data.studioCanvases[canvasIdx] || data.studioCanvases[0];

    mountEl.innerHTML = `
      <div class="v7-object-scene" data-station="easel" style="background-image:url('${escapeHtml(station.art)}')">
        ${renderPaperCornerBack(station.returnLabel[isZh ? 'zh' : 'en'])}

        <!-- Stretched primed linen canvas mounted squarely on the oak H-frame easel -->
        <div class="v7-easel-linen-wrap">
          <canvas id="v7-gouache-canvas" width="420" height="500"
            role="img" aria-label="${escapeHtml(item.label[isZh ? 'zh' : 'en'])}"></canvas>
          <span class="v7-stretcher-tape">${escapeHtml(item.label[isZh ? 'zh' : 'en'])}</span>
        </div>

        <!-- Upright wooden canvas storage rack at bottom-left -->
        <div class="v7-painted-rack-box" role="group" aria-label="${isZh ? '立式木画框架' : 'Wooden canvas storage rack'}">
          ${data.studioCanvases.map((c, idx) => `
            <button type="button" class="v7-rack-edge-btn${idx === canvasIdx ? ' is-on-easel' : ''}"
              data-canvas="${idx}" aria-pressed="${idx === canvasIdx ? 'true' : 'false'}">
              #${escapeHtml(c.slot)}
            </button>
          `).join('')}
        </div>

        <!-- Porcelain gouache palette pigment wells & rinse water jar at bottom-right -->
        <div class="v7-gouache-palette-tray" role="group" aria-label="${isZh ? '白瓷水粉调色盘' : 'Porcelain gouache palette'}">
          ${pigments.map((p) => `
            <button type="button" class="v7-pigment-well${p.color === activeColor ? ' is-dipped' : ''}"
              style="--pigment:${p.color}" data-pigment="${p.color}"
              aria-pressed="${p.color === activeColor ? 'true' : 'false'}"
              aria-label="${escapeHtml(isZh ? p.zh : p.en)}"></button>
          `).join('')}
          <button type="button" class="v7-rinse-cup-btn" id="v7-rinse-canvas">
            ${isZh ? '洗笔清布' : 'Rinse'}
          </button>
        </div>
      </div>
    `;

    const c = mountEl.querySelector('#v7-gouache-canvas');
    paintLinenGround(c, item.ground);

    let activeStroke = null;
    function toCanvasPt(e) {
      const r = c.getBoundingClientRect();
      return [
        ((e.clientX - r.left) / Math.max(1, r.width)) * c.width,
        ((e.clientY - r.top) / Math.max(1, r.height)) * c.height,
      ];
    }

    c.addEventListener('pointerdown', (e) => {
      try { c.setPointerCapture(e.pointerId); } catch {}
      const pt = toCanvasPt(e);
      activeStroke = { color: activeColor, pts: [pt, [pt[0] + 0.5, pt[1] + 0.5]] };
      strokeStore[canvasIdx].push(activeStroke);
      paintLinenGround(c, item.ground);
    }, { signal });

    c.addEventListener('pointermove', (e) => {
      if (!activeStroke) return;
      activeStroke.pts.push(toCanvasPt(e));
      paintLinenGround(c, item.ground);
    }, { signal });

    const finishBrush = () => { activeStroke = null; };
    c.addEventListener('pointerup', finishBrush, { signal });
    c.addEventListener('pointercancel', finishBrush, { signal });
    c.addEventListener('lostpointercapture', finishBrush, { signal });

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit(), { signal });
    wireBackdropDismiss(mountEl, onExit, signal);

    mountEl.querySelectorAll('[data-canvas]').forEach((btn) => {
      btn.addEventListener('click', () => {
        canvasIdx = Number(btn.dataset.canvas);
        sfx.playCanvasPlace();
        render();
      }, { signal });
    });

    mountEl.querySelectorAll('[data-pigment]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeColor = btn.dataset.pigment;
        // Also brush a subtle test dab on the lower corner of the linen when dipping pigment
        const n = strokeStore[canvasIdx].length;
        const x0 = 54 + (n % 5) * 62;
        strokeStore[canvasIdx].push({ color: activeColor, pts: [[x0, 430], [x0 + 28, 424]] });
        sfx.playPageTurn();
        render();
      }, { signal });
    });

    mountEl.querySelector('#v7-rinse-canvas').addEventListener('click', () => {
      strokeStore[canvasIdx] = [];
      sfx.playSwitchSnap();
      paintLinenGround(c, item.ground);
    }, { signal });
  }

  mountEl.addEventListener('v7:lang', render, { signal });
  sfx.playCanvasPlace();
  render();
}

// ---------------------------------------------------------------------------
// 9. PODCAST CORNER · ANODIZED DARK-STEEL 1/4-INCH OPEN-REEL TAPE RECORDER
// ---------------------------------------------------------------------------
function mountPodcastBooth(mountEl, { station, data, getLang, sfx, signal, reducedMotion, onExit }) {
  let passKey = 'rough';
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
      <div class="v7-object-scene" data-station="podcast" style="background-image:url('${escapeHtml(station.art)}')">
        ${renderPaperCornerBack(station.returnLabel[isZh ? 'zh' : 'en'])}

        <section class="v7-podcast-deck-chassis" aria-label="${isZh ? '《涌现FM》开盘录音台' : 'Emergence FM Open-Reel Tape Recorder'}">
          <div class="v7-console-top">
            <div class="v7-reels-pair">
              <div class="v7-tape-reel" aria-hidden="true"></div>
              <div>
                <span class="v7-onair-lamp${transportRunning ? ' is-lit' : ''}">${transportRunning ? 'ROLLING' : 'STANDBY'}</span>
                <div style="font:700 13px/1.3 var(--lab-font-mono,monospace);margin-top:4px;color:#fff6e5">
                  ${isZh ? '《涌现FM》 · 1/4" MASTER' : 'EMERGENCE FM · 1/4" MASTER'}
                </div>
              </div>
              <div class="v7-tape-reel" aria-hidden="true"></div>
            </div>

            <div class="v7-vu-pair" aria-hidden="true">
              <div class="v7-vu-meter"><span>VU · L</span><div class="v7-vu-needle"></div></div>
              <div class="v7-vu-meter"><span>VU · R</span><div class="v7-vu-needle"></div></div>
            </div>
          </div>

          <div class="v7-piano-keys" role="group" aria-label="${isZh ? '开盘机走带琴键' : 'Tape transport keys'}">
            <button type="button" class="v7-steel-key${transportRunning && passKey === 'rough' ? ' is-latched' : ''}"
              data-pass="rough" aria-pressed="${transportRunning && passKey === 'rough' ? 'true' : 'false'}">
              ${isZh ? '走带：第一轮粗审轨' : 'PASS 1 · ROUGH TRACK'}
            </button>
            <button type="button" class="v7-steel-key${transportRunning && passKey === 'fine' ? ' is-latched' : ''}"
              data-pass="fine" aria-pressed="${transportRunning && passKey === 'fine' ? 'true' : 'false'}">
              ${isZh ? '走带：第二轮精修轨' : 'PASS 2 · ISOLATED TRACK'}
            </button>
            <button type="button" class="v7-steel-key${!transportRunning ? ' is-latched' : ''}"
              id="v7-deck-stop" aria-pressed="${!transportRunning ? 'true' : 'false'}">
              ${isZh ? '停机' : 'STOP'}
            </button>
          </div>

          <div class="v7-magnetic-splice-window">
            <div class="v7-splice-window-title">${escapeHtml(`${passSpec.code} — ${passSpec.title[isZh ? 'zh' : 'en']}`)}</div>
            <ul class="v7-tape-strip">
              ${passSpec.marks.map((m) => `
                <li class="v7-tape-mark${m.action === 'KEEP' ? ' is-keep' : ''}">
                  <strong>[${escapeHtml(m.tag)}]</strong>
                  <span>${escapeHtml(isZh ? m.zh : m.en)}</span>
                </li>
              `).join('')}
            </ul>
          </div>

          <footer class="v7-deck-brass-plate">
            <a href="${escapeHtml(deck.podcastUrl)}" target="_blank" rel="noopener">
              ${isZh ? '小宇宙收听《涌现FM》' : 'Listen on Xiaoyuzhou'}
            </a>
            <a href="${escapeHtml(deck.cutterUrl)}">
              ${isZh ? '双轮剪辑架构文档' : 'Podcast Cutter Architecture'}
            </a>
            <a href="${escapeHtml(deck.repoUrl)}" target="_blank" rel="noopener">GitHub</a>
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
// 10. AI TEAM FACTORY · DIRECT CONTROLS ON 4 PAINTED MACHINES + BRASS WORK TAG
// ---------------------------------------------------------------------------
function mountAiFactoryStation(mountEl, { station, data, getLang, sfx, signal, onExit, onSwitchStation }) {
  let currentId = station.id;
  let schedulePreset = '16-task';
  const blocks = Array.from({ length: 16 }, () => 'task');
  const codeGates = [true, true, false];
  let assayMode = 'reviewer';
  let galleyVerified = false;

  const bays = [
    { id: 'factory-schedule', box: 'left:3%;top:22%;width:23%;height:42%;', en: '01 · SCHEDULE', zh: '01 · 日程台' },
    { id: 'factory-research', box: 'left:26.5%;top:24%;width:23.5%;height:42%;', en: '02 · RESEARCH', zh: '02 · 化验天平' },
    { id: 'factory-code', box: 'left:50.5%;top:22%;width:22.5%;height:44%;', en: '03 · CODE', zh: '03 · 代码终端' },
    { id: 'factory-writing', box: 'left:73.5%;top:24%;width:23.5%;height:42%;', en: '04 · WRITING', zh: '04 · 校样滚筒' },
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

    let baySwitchesHtml = '';
    if (currentId === 'factory-schedule') {
      baySwitchesHtml = `
        <button type="button" class="v7-tag-switch${schedulePreset === '16-task' ? ' is-latched' : ''}" data-preset="16-task">
          ${isZh ? '16 个任务块' : '16 Concrete Blocks'}
        </button>
        <button type="button" class="v7-tag-switch${schedulePreset === '12-plus-4' ? ' is-latched' : ''}" data-preset="12-plus-4">
          ${isZh ? '12 任务 + 4 留白' : '12 Task + 4 Open'}
        </button>
        <span style="font:700 10.5px/1 var(--lab-font-mono,monospace)">[${taskCount}T / ${openCount}O]</span>
      `;
    } else if (currentId === 'factory-research') {
      baySwitchesHtml = `
        <button type="button" class="v7-tag-switch${assayMode === 'generator' ? ' is-latched' : ''}" data-assay="generator">
          ${isZh ? '逐行生成基准' : 'Row-by-Row Baseline'}
        </button>
        <button type="button" class="v7-tag-switch${assayMode === 'reviewer' ? ' is-latched' : ''}" data-assay="reviewer">
          ${isZh ? 'GSS 2018 分布评审天平' : 'GSS 2018 Distribution Judge'}
        </button>
      `;
    } else if (currentId === 'factory-code') {
      const gateLabels = [
        { en: 'Plan', zh: '规划' },
        { en: 'Tests', zh: '测试' },
        { en: 'DESIGN.md', zh: '视觉回归' },
      ];
      baySwitchesHtml = gateLabels.map((g, idx) => `
        <button type="button" class="v7-tag-switch${codeGates[idx] ? ' is-latched' : ''}" data-gate="${idx}" aria-pressed="${codeGates[idx] ? 'true' : 'false'}">
          [${codeGates[idx] ? 'ON' : 'OFF'}] ${escapeHtml(isZh ? g.zh : g.en)}
        </button>
      `).join('');
    } else {
      baySwitchesHtml = `
        <button type="button" class="v7-tag-switch${galleyVerified ? ' is-latched' : ''}" id="v7-roll-proof" aria-pressed="${galleyVerified ? 'true' : 'false'}">
          ${galleyVerified
            ? (isZh ? '[已压印] 干净上下文原文锚点通过' : '[STAMPED] Clean-Context Anchors Verified')
            : (isZh ? '摇动滚筒核查校样锚点' : 'Roll Press: Verify Source Anchors')}
        </button>
      `;
    }

    // On narrow portrait phones, pan background-position horizontally to frame the active painted machine!
    const isNarrow = window.innerWidth <= 820;
    const bgPos = isNarrow ? `${spec.bayPct || 50}% 34%` : 'center center';

    mountEl.innerHTML = `
      <div class="v7-object-scene" data-station="factory"
        style="background-image:url('${escapeHtml(station.art)}');background-position:${bgPos}">
        ${renderPaperCornerBack(station.returnLabel[isZh ? 'zh' : 'en'])}

        <!-- 16 wooden half-hour blocks mounted directly on Bay 1's painted wall frame -->
        <div class="v7-bay1-grid-mount" role="group" aria-label="${isZh ? '16 个半小时时间木牌' : '16 thirty-minute wooden blocks'}">
          ${blocks.map((kind, idx) => {
            const vis = kind === 'task' ? `T${idx + 1}` : 'OPEN';
            return `
              <button type="button" class="v7-mini-block is-${kind}" data-block="${idx}"
                aria-label="${escapeHtml(`${vis} · Block ${idx + 1}`)}">${vis}</button>
            `;
          }).join('')}
        </div>

        <!-- Live phosphor readout inside Bay 3's painted curved green CRT -->
        <div class="v7-bay3-crt-overlay" aria-hidden="true">
          <div>agenterm // tty</div>
          <div>gates: ${codeGates.filter(Boolean).length}/3 ON</div>
          <div>${codeGates.every(Boolean) ? 'READY' : 'HOLD'}</div>
        </div>

        <!-- Clickable machine bays across the painted factory floor -->
        ${bays.map((b) => `
          <button type="button" class="v7-factory-bay-hotspot${b.id === currentId ? ' is-selected' : ''}"
            style="${b.box}" data-bay="${b.id}" aria-pressed="${b.id === currentId ? 'true' : 'false'}"
            aria-label="${escapeHtml(isZh ? b.zh : b.en)}">
            <span class="v7-bay-badge">${escapeHtml(isZh ? b.zh : b.en)}</span>
          </button>
        `).join('')}

        <!-- Compact punched brass-grommet pneumatic work-order tag (leaves all 4 painted machines & pipes visible!) -->
        <section class="v7-pneumatic-work-tag" aria-label="${escapeHtml(spec.role[isZh ? 'zh' : 'en'])}">
          <div class="v7-tag-head">
            <div>
              <span class="v7-ms-tag">${escapeHtml(spec.code)}</span>
              <h2>${escapeHtml(spec.role[isZh ? 'zh' : 'en'])}</h2>
            </div>
            <button type="button" class="v7-brass-lever-btn" id="v7-pull-dispatch-lever">
              ${isZh ? '拉动派单杆 -> 下一台' : 'Pull Lever -> Next Bay'}
            </button>
          </div>

          <p class="v7-tag-note">${escapeHtml(spec.leadNote[isZh ? 'zh' : 'en'])}</p>

          <div class="v7-tag-controls">
            ${baySwitchesHtml}
          </div>

          <div class="v7-tag-stamps">
            ${spec.projects.map((p) => `
              <span>
                <a class="v7-ink-link" href="${escapeHtml(p.url)}"${p.url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${escapeHtml(p.name[isZh ? 'zh' : 'en'])}</a>${p.secondUrl ? ` (<a class="v7-ink-link" href="${escapeHtml(p.secondUrl)}">${isZh ? '文' : 'Note'}</a>)` : ''}
              </span>
            `).join(' · ')}
          </div>
        </section>
      </div>
    `;

    mountEl.querySelector('#v7-station-back').addEventListener('click', () => onExit(), { signal });
    wireBackdropDismiss(mountEl, onExit, signal);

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
