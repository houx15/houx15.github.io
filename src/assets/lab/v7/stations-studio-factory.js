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
  mountEl.querySelectorAll('.v7-object-scene, .v7-art-lock-frame').forEach((bgEl) => {
    bgEl.addEventListener('click', (e) => {
      if (e.target === bgEl) {
        onExit();
      }
    }, { signal });
  });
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
// 10. AI TEAM FACTORY · ALL CONTENT LIVES DIRECTLY ON THE 4 PAINTED MACHINES!
//     - Bay 01 Schedule: thumbtacked cream paper slips inside the 4x4 wooden wall frame + physical wooden lever
//     - Bay 02 Research: ruled 3x5" library index cards rising directly out of the wooden card box + balance scale
//     - Bay 03 Code: live P31 green-phosphor terminal screen inside the CRT cabinet + 3 glowing glass filament bulbs
//     - Bay 04 Writing: letterpress cotton galley proof sheet rolling directly out from under the cast-iron roller + crank
//     - Riveted engraved antique-brass nameplates mounted on the machines; ZERO bottom web card!
// ---------------------------------------------------------------------------
function mountAiFactoryStation(mountEl, { station, data, getLang, sfx, signal, onExit, onSwitchStation }) {
  let currentId = station.id;
  let schedulePreset = '16-task';
  const blocks = Array.from({ length: 16 }, () => 'task');
  const codeGates = [true, true, false];
  let codeProjIdx = 0;
  let researchCardIdx = 0;
  let assayMode = 'reviewer';
  let galleyVerified = false;
  let leverPulledAnim = false;

  const chitWordsEn = ['Read', 'Plan', 'Data', 'Code', 'Note', 'Eval', 'Draft', 'Sync', 'Test', 'Cite', 'Audit', 'Build', 'Plot', 'Clean', 'Write', 'Ship'];
  const chitWordsZh = ['精读', '规划', '数据', '编码', '札记', '评测', '初稿', '对齐', '测试', '引文', '核查', '构建', '绘图', '清洗', '写作', '交付'];

  const bays = [
    { id: 'factory-schedule', platePos: 'left:14.8%;top:24.5%;', mobilePanLeft: '0vw', en: '01 · SCHEDULE', zh: '01 · 日程木框' },
    { id: 'factory-research', platePos: 'left:28.2%;top:70.2%;', mobilePanLeft: '-52vw', en: '02 · RESEARCH', zh: '02 · 索引卡盒' },
    { id: 'factory-code', platePos: 'left:62.0%;top:34.2%;', mobilePanLeft: '-109vw', en: '03 · CODE', zh: '03 · 代码终端' },
    { id: 'factory-writing', platePos: 'left:81.5%;top:79.2%;', mobilePanLeft: '-168vw', en: '04 · WRITING', zh: '04 · 校样压印机' },
  ];

  function applyPreset(preset) {
    schedulePreset = preset;
    for (let i = 0; i < 16; i++) {
      blocks[i] = (preset === '12-plus-4' && i >= 12) ? 'open' : 'task';
    }
  }

  function pullLeverToNextBay() {
    const idx = bays.findIndex((b) => b.id === currentId);
    currentId = bays[(idx + 1) % bays.length].id;
    leverPulledAnim = true;
    if (onSwitchStation) onSwitchStation(currentId);
    sfx.playFactoryDispatch();
    render();
    setTimeout(() => {
      if (signal?.aborted) return;
      leverPulledAnim = false;
      mountEl.querySelector('#v7-pull-dispatch-lever')?.classList.remove('is-thrown');
    }, 340);
  }

  function render() {
    const isZh = getLang() === 'zh';
    const activeBayMeta = bays.find((b) => b.id === currentId) || bays[0];
    const schedSpec = data.factoryStations['factory-schedule'];
    const resSpec = data.factoryStations['factory-research'];
    const codeSpec = data.factoryStations['factory-code'];
    const writeSpec = data.factoryStations['factory-writing'];

    const openCount = blocks.filter((b) => b === 'open').length;
    const taskCount = 16 - openCount;

    const resProjects = resSpec.projects || [];
    const activeResProj = resProjects[researchCardIdx % Math.max(1, resProjects.length)] || resProjects[0];

    const codeProjects = codeSpec.projects || [];
    const activeCodeProj = codeProjects[codeProjIdx % Math.max(1, codeProjects.length)] || codeProjects[0];

    const gateShort = ['PLAN', 'TEST', 'DSGN'];

    mountEl.innerHTML = `
      <div class="v7-object-scene v7-factory-scene" data-station="factory" data-active-bay="${escapeHtml(currentId)}">
        ${renderPaperCornerBack(station.returnLabel[isZh ? 'zh' : 'en'])}

        <div class="v7-art-lock-frame v7-factory-art-frame"
          style="background-image:url('${escapeHtml(station.art)}');--mob-bay-left:${activeBayMeta.mobilePanLeft}">

          <!-- 4 Riveted Engraved Antique-Brass Machine Nameplates Mounted Directly on Wood/Brass Frames -->
          ${bays.map((b) => `
            <button type="button" class="v7-machine-brass-plate${b.id === currentId ? ' is-active-bay' : ''}"
              style="${b.platePos}" data-bay="${b.id}" aria-pressed="${b.id === currentId ? 'true' : 'false'}"
              aria-label="${escapeHtml(isZh ? b.zh : b.en)}">
              <span>${escapeHtml(isZh ? b.zh : b.en)}</span>
            </button>
          `).join('')}

          <!-- Physical Slanted-Pedestal Brass & Turned-Walnut Dispatch Lever (Pull to Advance Bays!) -->
          <button type="button" class="v7-physical-lever-hit${leverPulledAnim ? ' is-thrown' : ''}"
            id="v7-pull-dispatch-lever"
            aria-label="${isZh ? '拉动木柄派单拉杆切换下一工位' : 'Pull wooden dispatch lever to switch to next machine bay'}">
            <span class="v7-lever-arm-visual" aria-hidden="true"></span>
          </button>

          <!-- ===============================================================
               BAY 01 · SCHEDULE: 16 Pinned Paper Slips Inside 4x4 Wooden Frame
               =============================================================== -->
          <div class="v7-bay1-cubby-chits${currentId === 'factory-schedule' ? ' is-bay-focus' : ''}"
            role="group" aria-label="${isZh ? '日程木框上的 16 张半小时纸签' : '16 half-hour paper schedule slips pinned on the wooden board'}">
            ${blocks.map((kind, idx) => {
              const word = kind === 'task'
                ? (isZh ? chitWordsZh[idx] : chitWordsEn[idx])
                : (isZh ? '留白' : 'Open');
              return `
                <button type="button" class="v7-pinned-chit is-${kind}" data-block="${idx}"
                  style="--chit-tilt:${((idx * 7) % 5) - 2}deg"
                  aria-label="${escapeHtml(`${word} · Block ${idx + 1}`)}">${escapeHtml(word)}</button>
              `;
            }).join('')}
          </div>

          <!-- Small Taped Manila Dispatch Tally Slip on the Slanted Oak Pedestal Base -->
          <aside class="v7-pedestal-tally-slip${currentId === 'factory-schedule' ? ' is-bay-focus' : ''}"
            aria-label="${escapeHtml(schedSpec.role[isZh ? 'zh' : 'en'])}">
            <div class="v7-tally-row">
              <strong>${taskCount}T / ${openCount}O</strong>
              <button type="button" class="v7-ink-stamp-toggle v7-tag-switch"
                data-preset="${schedulePreset === '16-task' ? '12-plus-4' : '16-task'}">
                ${schedulePreset === '16-task' ? (isZh ? '盖印 12+4' : 'Stamp 12+4') : (isZh ? '盖印 16 满' : 'Stamp 16T')}
              </button>
            </div>
            <div class="v7-machine-paper-refs">
              ${schedSpec.projects.map((p) => `<a href="${escapeHtml(p.url)}"${p.url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${escapeHtml(p.name[isZh ? 'zh' : 'en'])}</a>`).join(' · ')}
            </div>
          </aside>

          <!-- ===============================================================
               BAY 02 · RESEARCH: Ruled 3x5" Index Cards Rising From Wooden Box
               =============================================================== -->
          <section class="v7-index-card-drawer${currentId === 'factory-research' ? ' is-bay-focus' : ''}"
            aria-label="${escapeHtml(resSpec.role[isZh ? 'zh' : 'en'])}">
            <div class="v7-index-divider-tabs" role="group" aria-label="${isZh ? '研究工具索引卡分隔签' : 'Research index card tabs'}">
              ${resProjects.map((p, idx) => `
                <button type="button" class="v7-manila-card-tab${idx === researchCardIdx ? ' is-pulled' : ''}"
                  data-res-card="${idx}" aria-pressed="${idx === researchCardIdx ? 'true' : 'false'}">
                  0${idx + 1}
                </button>
              `).join('')}
            </div>
            ${activeResProj ? `
              <article class="v7-library-index-card">
                <div class="v7-index-card-redline">
                  <span>${escapeHtml(assayMode === 'reviewer' ? 'GSS-2018 JUDGE' : 'ROW BASELINE')}</span>
                  <button type="button" class="v7-index-stamp-btn v7-tag-switch"
                    data-assay="${assayMode === 'reviewer' ? 'generator' : 'reviewer'}">
                    ${isZh ? '拨天平' : 'Scale'}
                  </button>
                </div>
                <h3>${escapeHtml(activeResProj.name[isZh ? 'zh' : 'en'])}</h3>
                <p>${escapeHtml(resSpec.leadNote[isZh ? 'zh' : 'en'])}</p>
                <div class="v7-machine-paper-refs">
                  <a href="${escapeHtml(activeResProj.url)}"${activeResProj.url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${isZh ? '调阅档案' : 'Open record'}</a>
                </div>
              </article>
            ` : ''}
          </section>

          <!-- Brass Apothecary Scale Hitbox to Toggle Assay Mode -->
          <button type="button" class="v7-scale-balance-hit" id="v7-scale-hit"
            aria-label="${isZh ? '轻触黄铜天平切换分布评审基准' : 'Tap brass balance scale to toggle GSS 2018 distribution assay'}"></button>

          <!-- ===============================================================
               BAY 03 · CODE: Live P31 Phosphor CRT Screen + 3 Patchbay Bulbs
               =============================================================== -->
          <section class="v7-bay3-crt-screen${currentId === 'factory-code' ? ' is-bay-focus' : ''}"
            aria-label="${escapeHtml(codeSpec.role[isZh ? 'zh' : 'en'])}">
            <div class="v7-bay3-crt-top">
              <span>TTY // 0${codeProjIdx + 1}/${codeProjects.length}</span>
              <button type="button" class="v7-crt-mini-key" id="v7-code-next">[NXT]</button>
            </div>
            <strong class="v7-bay3-proj-title">&gt; ${escapeHtml(activeCodeProj ? activeCodeProj.name[isZh ? 'zh' : 'en'] : 'agenTerm')}</strong>
            <div class="v7-bay3-gates-line" role="group" aria-label="${isZh ? '代码核验门控开关' : 'Code verification gate switches'}">
              ${gateShort.map((g, idx) => `
                <button type="button" class="v7-crt-gate-btn v7-tag-switch${codeGates[idx] ? ' is-on' : ''}"
                  data-gate="${idx}" aria-pressed="${codeGates[idx] ? 'true' : 'false'}">${g}:${codeGates[idx] ? 'ON' : '--'}</button>
              `).join('')}
            </div>
            <div class="v7-bay3-crt-foot">
              <span>${codeGates.every(Boolean) ? 'STATUS:VERIFIED' : 'STATUS:HOLD'}</span>
              ${activeCodeProj ? `<a class="v7-crt-phosphor-link" href="${escapeHtml(activeCodeProj.url)}"${activeCodeProj.url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>[EXEC]</a>` : ''}
            </div>
          </section>

          <!-- Pure Borderless Incandescent Light Halos Aligned Directly Over the 2 Hand-Painted Patchbay Glass Bulbs -->
          <button type="button" class="v7-painted-bulb-glow is-upper${(codeGates[0] && codeGates[1]) ? ' is-lit' : ''}"
            data-gate="1" aria-label="${isZh ? '切换测试门控指示灯' : 'Toggle patchbay upper filament lamp'}"></button>
          <button type="button" class="v7-painted-bulb-glow is-lower${codeGates[2] ? ' is-lit' : ''}"
            data-gate="2" aria-label="${isZh ? '切换设计核验指示灯' : 'Toggle patchbay lower filament lamp'}"></button>

          <!-- ===============================================================
               BAY 04 · WRITING: Cotton Proof Sheet Rolling Out of Iron Press
               =============================================================== -->
          <section class="v7-galley-proof-sheet${currentId === 'factory-writing' ? ' is-bay-focus' : ''}${galleyVerified ? ' is-rolled-out' : ''}"
            aria-label="${escapeHtml(writeSpec.role[isZh ? 'zh' : 'en'])}">
            <div class="v7-galley-head">
              <span>GALLEY PROOF</span>
              ${galleyVerified ? `<strong class="v7-cinnabar-seal">${isZh ? '已核验' : 'VERIFIED'}</strong>` : ''}
            </div>
            <div class="v7-galley-lines">
              ${writeSpec.projects.map((p) => `
                <a class="v7-galley-item" href="${escapeHtml(p.url)}"${p.url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>
                  ${escapeHtml(p.name[isZh ? 'zh' : 'en'])}
                </a>
              `).join('')}
            </div>
          </section>

          <!-- Cast-Iron Roller Press Wooden Hand-Crank Hitbox -->
          <button type="button" class="v7-press-crank-hit v7-tag-switch" id="v7-roll-proof"
            aria-pressed="${galleyVerified ? 'true' : 'false'}"
            aria-label="${isZh ? '摇动压印机木柄摇把输出校样纸' : 'Turn cast-iron press hand crank to roll & stamp galley proof'}"></button>

        </div>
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

    mountEl.querySelector('#v7-pull-dispatch-lever').addEventListener('click', pullLeverToNextBay, { signal });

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
        currentId = 'factory-schedule';
        applyPreset(btn.dataset.preset);
        sfx.playFlipTile();
        render();
      }, { signal });
    });

    mountEl.querySelectorAll('[data-res-card]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentId = 'factory-research';
        researchCardIdx = Number(btn.dataset.resCard);
        sfx.playPageTurn();
        render();
      }, { signal });
    });

    const toggleScale = () => {
      currentId = 'factory-research';
      assayMode = assayMode === 'reviewer' ? 'generator' : 'reviewer';
      sfx.playSwitchSnap();
      render();
    };
    mountEl.querySelectorAll('[data-assay]').forEach((btn) => {
      btn.addEventListener('click', toggleScale, { signal });
    });
    mountEl.querySelector('#v7-scale-hit')?.addEventListener('click', toggleScale, { signal });

    mountEl.querySelector('#v7-code-next')?.addEventListener('click', () => {
      currentId = 'factory-code';
      codeProjIdx = (codeProjIdx + 1) % Math.max(1, codeProjects.length);
      sfx.playKeyClack();
      render();
    }, { signal });

    mountEl.querySelectorAll('[data-gate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentId = 'factory-code';
        const i = Number(btn.dataset.gate);
        codeGates[i] = !codeGates[i];
        sfx.playSwitchSnap();
        render();
      }, { signal });
    });

    mountEl.querySelector('#v7-roll-proof')?.addEventListener('click', () => {
      currentId = 'factory-writing';
      galleyVerified = !galleyVerified;
      sfx.playNewsprintTurn();
      render();
    }, { signal });
  }

  mountEl.addEventListener('v7:lang', render, { signal });
  sfx.playFactoryDispatch();
  render();
}
