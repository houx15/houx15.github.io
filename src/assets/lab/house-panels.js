// Medium-True Illustrated Object Engine (Core Foley + Page-Curl Books + Photo Album + Stamped Collection Book)
// Zero UI panels, cards, or overlay boxes — every opened object IS its own illustrated physical medium.
import { escapeHtml } from './lab-common.js';
import { houseIcon } from './house-icons.js';
import { renderDeviceMedium } from './house-media-devices.js';
import { renderTactileMedium } from './house-media-tactile.js';

export function createSoundFx() {
  let enabled = false;
  let audioCtx = null;
  let vinylLoopNodes = null;

  function ensureCtx() {
    if (!enabled) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function tone(freq, dur, type = 'sine', gainVal = 0.055, delay = 0, slideTo = null) {
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(24, slideTo), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainVal, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noiseBurst(dur = 0.08, centerHz = 1200, q = 1.6, gainVal = 0.05, delay = 0) {
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const len = Math.max(128, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filt = ac.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(centerHz, now);
    filt.Q.setValueAtTime(q, now);
    const g = ac.createGain();
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(ac.destination);
    src.start(now);
  }

  function stopVinylLoop() {
    if (!vinylLoopNodes) return;
    try {
      vinylLoopNodes.oscs.forEach((o) => o.stop());
      vinylLoopNodes.master.disconnect();
    } catch {
      // ignore stopped nodes
    }
    vinylLoopNodes = null;
  }

  function startVinylLoop(trackIdx = 0) {
    stopVinylLoop();
    const ac = ensureCtx();
    if (!ac) return;
    const chords = [
      [220.0, 277.18, 329.63, 415.30], // A maj7 warm slow vinyl chord
      [196.0, 246.94, 293.66, 369.99], // G maj7
      [174.61, 220.0, 261.63, 329.63], // F maj7
    ];
    const freqs = chords[trackIdx % chords.length];
    const master = ac.createGain();
    master.gain.setValueAtTime(0.0001, ac.currentTime);
    master.gain.exponentialRampToValueAtTime(0.026, ac.currentTime + 0.35);
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(680, ac.currentTime);
    master.connect(lp);
    lp.connect(ac.destination);
    const oscs = freqs.map((f, i) => {
      const o = ac.createOscillator();
      o.type = i % 2 === 0 ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(f, ac.currentTime);
      o.detune.setValueAtTime((i - 1.5) * 4, ac.currentTime); // subtle analog wow/flutter warmth
      o.connect(master);
      o.start();
      return o;
    });
    vinylLoopNodes = { oscs, master };
  }

  return {
    isEnabled: () => enabled,
    setEnabled(val) {
      enabled = Boolean(val);
      if (!enabled) stopVinylLoop();
      if (enabled) tone(523.25, 0.11, 'triangle', 0.045);
    },
    stopAmbient: () => stopVinylLoop(),
    click: () => tone(390, 0.05, 'triangle', 0.04),
    pageTurn: () => {
      noiseBurst(0.11, 1350, 1.3, 0.055, 0);
      tone(280, 0.06, 'sine', 0.02, 0.02, 420);
    },
    bookClose: () => {
      tone(135, 0.11, 'triangle', 0.06, 0, 64);
      noiseBurst(0.06, 480, 1.2, 0.04, 0.01);
    },
    openBox: () => {
      noiseBurst(0.07, 920, 1.4, 0.04, 0);
      tone(320, 0.08, 'triangle', 0.045, 0.03, 470);
    },
    drawer: () => {
      noiseBurst(0.13, 520, 1.1, 0.045, 0);
      tone(210, 0.09, 'triangle', 0.038, 0.05, 290);
    },
    tvOn: () => {
      tone(140, 0.05, 'square', 0.03, 0, 95);
      tone(540, 0.22, 'sine', 0.045, 0.04, 880);
    },
    tvOff: () => {
      tone(760, 0.16, 'sine', 0.04, 0, 110);
    },
    cassetteClunk: () => {
      tone(165, 0.06, 'square', 0.035, 0, 92);
      tone(285, 0.05, 'triangle', 0.04, 0.05);
    },
    needleDrop: (trackIdx = 0) => {
      noiseBurst(0.05, 1900, 2.0, 0.045, 0);
      tone(240, 0.05, 'triangle', 0.03, 0.01);
      startVinylLoop(trackIdx);
    },
    needleLift: () => {
      stopVinylLoop();
      tone(310, 0.05, 'triangle', 0.03, 0, 210);
    },
    waxCrack: () => {
      noiseBurst(0.05, 2200, 2.2, 0.05, 0);
      noiseBurst(0.11, 1150, 1.2, 0.045, 0.05);
    },
    rubberStamp: () => {
      tone(128, 0.09, 'triangle', 0.07, 0, 58);
      noiseBurst(0.05, 650, 1.5, 0.045, 0.01);
    },
    lockerClank: () => {
      tone(265, 0.07, 'triangle', 0.05, 0, 170);
      tone(420, 0.06, 'sine', 0.03, 0.03);
    },
    crankRatchet: () => {
      for (let i = 0; i < 4; i++) tone(460 + i * 35, 0.035, 'triangle', 0.036, i * 0.065);
    },
    capsulePop: () => {
      tone(340, 0.08, 'sine', 0.06, 0, 740);
    },
    whistleChirp: () => {
      tone(1480, 0.09, 'sine', 0.045, 0, 1760);
      tone(1680, 0.12, 'sine', 0.045, 0.09, 1520);
    },
    waterPour: () => {
      tone(587.33, 0.09, 'sine', 0.04, 0);
      tone(783.99, 0.11, 'sine', 0.04, 0.08);
    },
    door: () => {
      tone(240, 0.08, 'triangle', 0.045, 0);
      tone(320, 0.10, 'triangle', 0.04, 0.06);
    },
    secret: () => {
      tone(523.25, 0.13, 'sine', 0.055, 0);
      tone(659.25, 0.13, 'sine', 0.055, 0.08);
      tone(783.99, 0.22, 'sine', 0.06, 0.16);
    },
    timeShift: () => {
      tone(293.66, 0.12, 'sine', 0.045, 0);
      tone(440, 0.16, 'triangle', 0.045, 0.07);
    },
  };
}

// Shared helper: renders archival paper link slips & neighbor jump cues printed organically on physical objects
export function renderPrintedLinks(catalogItem, houseData, lang) {
  if (!catalogItem) return '';
  const zh = lang === 'zh';
  const links = (catalogItem.links || []).map((lk, idx) => {
    const ext = lk.external ? ' target="_blank" rel="noopener"' : '';
    return `<a class="hm-ink-link${idx === 0 ? ' is-main' : ''}" href="${escapeHtml(lk.url)}"${ext}>${escapeHtml(lk.label[lang])}${lk.external ? ' ↗' : ' →'}</a>`;
  }).join('');

  const neighbors = (catalogItem.connections || [])
    .map((cid) => houseData.objects.find((o) => o.catalogId === cid))
    .filter(Boolean)
    .slice(0, 3);

  const neighborHtml = neighbors.length
    ? `<div class="hm-ink-trail">
        <span>${zh ? '关联线索：' : 'See also:'}</span>
        ${neighbors.map((n) => `<button type="button" class="hm-trail-tag" data-jump-obj="${escapeHtml(n.id)}">${escapeHtml(n.short[lang])} →</button>`).join('')}
      </div>`
    : '';

  return `<div class="hm-colophon-links">${links}</div>${neighborHtml}`;
}

export function renderDiscoveryStampBadge(isNewDiscovery, lang) {
  if (!isNewDiscovery) return '';
  const zh = lang === 'zh';
  return `<div class="hm-stamp-seal is-fresh" role="status" aria-label="${zh ? '已盖章收录至图鉴' : 'Stamped into Collection Book'}">
    <span>${zh ? '已收录' : 'FOUND'}</span>
    <small>${zh ? '小屋图鉴' : 'STAMPED'}</small>
  </div>`;
}

// Shared top-margin whispered tabletop controls (Language switch + In-world physical return action)
export function renderTabletopControls(entry, lang) {
  const zh = lang === 'zh';
  const retText = entry?.returnLabel?.[lang] || (zh ? '放回原处' : 'Put back');
  return `
    <div class="hm-tabletop-hud">
      <button type="button" class="hm-ink-tab" data-hm-lang>${zh ? 'EN' : '中文'}</button>
      <button type="button" class="hm-ink-return" id="house-panel-return" data-hm-close>
        ${houseIcon('returnBack')}
        <span>${escapeHtml(retText)} · Esc</span>
      </button>
    </div>
  `;
}

/**
 * Interactive Two-Page Book Engine with Draggable & Clickable Page-Curl Corners
 * Used by clothbound books, ledgers, spiral notebooks, reading folios, photo album, and the Collection Book.
 */
export function mountInteractiveBook(root, {
  bookId,
  coverTheme = 'teal', // 'teal' | 'green' | 'leather' | 'linen' | 'spiral' | 'journal'
  titleForA11y,
  spreads, // Array of { leftHtml, rightHtml }
  initialSpread = 0,
  lang,
  isNewDiscovery = false,
  returnLabel,
  reducedMotion = false,
  sound,
  onClose,
  onSpreadRendered,
}) {
  const zh = lang === 'zh';
  let curIdx = Math.max(0, Math.min(spreads.length - 1, initialSpread));
  let curlingDir = 0; // 1 = turning forward, -1 = turning back

  root.innerHTML = `
    <div class="hm-scene hm-book-scene" data-cover="${escapeHtml(coverTheme)}">
      <h2 id="${escapeHtml(bookId)}" class="lab-sr-only">${escapeHtml(titleForA11y)}</h2>
      <div class="hm-tabletop-hud">
        <button type="button" class="hm-ink-tab" data-hm-lang>${zh ? 'EN' : '中文'}</button>
        <button type="button" class="hm-ink-return" id="${bookId === 'house-collection-title' ? 'house-collection-close' : 'house-panel-return'}" data-hm-close>
          ${houseIcon('returnBack')}
          <span>${escapeHtml(returnLabel)} · Esc</span>
        </button>
      </div>

      <div class="hm-book-cover" id="hm-book-object">
        <button type="button" class="hm-ribbon-close" data-hm-close title="${escapeHtml(returnLabel)}">
          <span>${zh ? '合上' : 'Close'}</span>
        </button>
        ${renderDiscoveryStampBadge(isNewDiscovery, lang)}

        <div class="hm-book-pages" id="hm-book-pages">
          <article class="hm-page hm-page-left" id="hm-page-left"></article>
          <div class="hm-book-gutter" aria-hidden="true">
            ${coverTheme === 'spiral' ? '<div class="hm-spiral-rings"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>' : ''}
          </div>
          <article class="hm-page hm-page-right" id="hm-page-right"></article>

          <div class="hm-curl-flap" id="hm-curl-flap" aria-hidden="true"></div>

          <button type="button" class="hm-corner-curl is-prev" id="hm-prev-corner" title="${zh ? '向前翻页' : 'Turn to previous page'}">
            <span class="hm-dogear" aria-hidden="true"></span>
            <span class="hm-corner-hint">← ${zh ? '上页' : 'Prev'}</span>
          </button>
          <button type="button" class="hm-corner-curl is-next" id="hm-next-corner" title="${zh ? '向后翻页（可点击或拖动书角）' : 'Turn to next page (click or drag corner)'}">
            <span class="hm-dogear" aria-hidden="true"></span>
            <span class="hm-corner-hint">${zh ? '翻页' : 'Turn'} →</span>
          </button>
        </div>
        <div class="hm-book-ribbon-tail" aria-hidden="true"></div>
      </div>
    </div>
  `;

  const leftEl = root.querySelector('#hm-page-left');
  const rightEl = root.querySelector('#hm-page-right');
  const prevBtn = root.querySelector('#hm-prev-corner');
  const nextBtn = root.querySelector('#hm-next-corner');
  const pagesEl = root.querySelector('#hm-book-pages');
  const curlFlap = root.querySelector('#hm-curl-flap');

  function paintSpread() {
    const sp = spreads[curIdx];
    const totalPages = spreads.length * 2;
    leftEl.innerHTML = `<div class="hm-page-inner">${sp.leftHtml}</div><footer class="hm-folio-num">${curIdx * 2 + 1} / ${totalPages}</footer>`;
    rightEl.innerHTML = `<div class="hm-page-inner">${sp.rightHtml}</div><footer class="hm-folio-num">${curIdx * 2 + 2} / ${totalPages}</footer>`;
    prevBtn.hidden = curIdx <= 0;
    nextBtn.hidden = curIdx >= spreads.length - 1;
    if (onSpreadRendered) onSpreadRendered(pagesEl, curIdx, paintSpread);
  }

  function turnSpread(delta) {
    const target = curIdx + delta;
    if (target < 0 || target >= spreads.length || curlingDir !== 0) return;
    sound.pageTurn();
    if (reducedMotion) {
      curIdx = target;
      paintSpread();
      return;
    }
    curlingDir = delta;
    pagesEl.classList.remove('is-curling-next', 'is-curling-prev');
    pagesEl.style.setProperty('--curl-p', '0');
    void pagesEl.offsetWidth;
    pagesEl.classList.add(delta > 0 ? 'is-curling-next' : 'is-curling-prev');
    setTimeout(() => {
      curIdx = target;
      paintSpread();
    }, 170);
    setTimeout(() => {
      pagesEl.classList.remove('is-curling-next', 'is-curling-prev');
      pagesEl.style.removeProperty('--curl-p');
      curlFlap.style.removeProperty('--drag-curl');
      curlingDir = 0;
    }, 340);
  }

  // Click OR real pointer-drag page-curl on the right/left page corners!
  function bindCornerDrag(btn, dir) {
    let dragging = false;
    let startX = 0;
    let dragged = false;

    btn.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      dragging = true;
      dragged = false;
      startX = ev.clientX;
      btn.setPointerCapture?.(ev.pointerId);
    });

    btn.addEventListener('pointermove', (ev) => {
      if (!dragging || reducedMotion) return;
      const dx = dir > 0 ? (startX - ev.clientX) : (ev.clientX - startX);
      if (Math.abs(dx) > 8) {
        dragged = true;
        const rect = pagesEl.getBoundingClientRect();
        const prog = Math.max(0.05, Math.min(0.95, dx / Math.max(140, rect.width * 0.45)));
        curlFlap.dataset.side = dir > 0 ? 'right' : 'left';
        curlFlap.style.setProperty('--drag-curl', prog.toFixed(3));
      }
    });

    btn.addEventListener('pointerup', (ev) => {
      if (!dragging) return;
      dragging = false;
      const dx = dir > 0 ? (startX - ev.clientX) : (ev.clientX - startX);
      curlFlap.style.removeProperty('--drag-curl');
      delete curlFlap.dataset.side;
      if (!dragged || dx > 34) {
        turnSpread(dir);
      }
    });

    btn.addEventListener('click', (ev) => {
      // Keyboard Enter / Space triggers click with detail === 0
      if (ev.detail === 0) turnSpread(dir);
    });
  }

  bindCornerDrag(nextBtn, 1);
  bindCornerDrag(prevBtn, -1);

  root.querySelectorAll('[data-hm-close]').forEach((b) => {
    b.addEventListener('click', () => {
      sound.bookClose();
      onClose();
    });
  });

  paintSpread();
  const api = { turnSpread, getSpread: () => curIdx };
  root.__bookApi = api;
  return api;
}

// ============================================================================
// BOOK & ALBUM MEDIA IMPLEMENTATIONS (6 House Objects/Secrets + Collection Book)
// ============================================================================

function renderNlpAtlasBook(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, reducedMotion, sound, onClose } = ctx;
  const zh = lang === 'zh';
  let activeEra = 0;
  const eras = [
    {
      name: zh ? 'Ⅰ. 词典与主题模型' : 'I. Dictionaries & Topic Models',
      note: zh
        ? '高可解释、低算力，适合大语料初筛；但面对语境反讽、隐喻与跨群体语义漂移时较为脆弱。'
        : 'Highly interpretable and economical for large-scale screening, yet brittle on irony, framing shifts, and implicit attitudes.',
    },
    {
      name: zh ? 'Ⅱ. 词向量与微调表示' : 'II. Embeddings & Fine-Tuned Encoders',
      note: zh
        ? '捕获稠密语义关系并显著提升监督分类精度，但依赖高质量本土标注样本与领域迁移检验。'
        : 'Captures dense semantic similarity and sharpens supervised classification, requiring careful domain-shift checks and labeled anchors.',
    },
    {
      name: zh ? 'Ⅲ. 大语言模型测量与验证' : 'III. Generative LLMs & Audit Protocols',
      note: zh
        ? '零样本与复杂构念测量能力突出，但必须配以人类基准校准、提示稳健性检验与偏见审计（CJS 2025 核心框架）。'
        : 'Unlocks flexible zero-shot construct measurement, but demands human-benchmark calibration, prompt stability tests, and bias audits (CJS 2025).',
    },
  ];

  const spreads = [
    {
      leftHtml: `
        <p class="hm-book-kicker">${escapeHtml(catalogItem.dateLabel[lang])} · ${escapeHtml(catalogItem.langBadge[lang])}</p>
        <h3 class="hm-book-title">${escapeHtml(catalogItem.title[lang])}</h3>
        <p class="hm-book-ornament" aria-hidden="true">― ❖ ―</p>
        <p class="hm-book-prose">${escapeHtml(catalogItem.summary[lang])}</p>
      `,
      rightHtml: `
        <p class="hm-book-kicker">${zh ? '核心问题与方法脉络' : 'CORE QUESTION & METHODS MAP'}</p>
        <blockquote class="hm-book-epigraph">${escapeHtml(catalogItem.question[lang])}</blockquote>
        <p class="hm-book-prose">${escapeHtml(entry.whyObject[lang])}</p>
        <p class="hm-book-caption">${zh ? '翻至下一页点按印刷谱系节点 →' : 'Curl the page corner to inspect the printed methods tree →'}</p>
      `,
    },
    {
      leftHtml: `
        <p class="hm-book-kicker">${zh ? '图谱插页 · 三代社科文本方法' : 'PLATE II · THREE GENERATIONS OF TEXT ANALYSIS'}</p>
        <div class="hm-ink-diagram">
          ${eras.map((e, i) => `
            <button type="button" class="hm-diagram-node${i === activeEra ? ' is-inked' : ''}" data-atlas-era="${i}">
              <span class="hm-node-dot"></span>
              <span>${escapeHtml(e.name)}</span>
            </button>
          `).join('')}
        </div>
      `,
      rightHtml: `
        <p class="hm-book-kicker">${zh ? '页边铅笔批注' : 'MARGINALIA & AUDIT NOTE'}</p>
        <div class="hm-margin-note" id="hm-atlas-note">
          <strong>${escapeHtml(eras[activeEra].name)}</strong>
          <p>${escapeHtml(eras[activeEra].note)}</p>
        </div>
        ${renderPrintedLinks(catalogItem, houseData, lang)}
      `,
    },
  ];

  mountInteractiveBook(root, {
    bookId: 'house-panel-title',
    coverTheme: 'teal',
    titleForA11y: catalogItem.title[lang],
    spreads,
    lang,
    isNewDiscovery,
    returnLabel: entry.returnLabel[lang],
    reducedMotion,
    sound,
    onClose,
    onSpreadRendered(pagesEl, idx, repaint) {
      pagesEl.querySelectorAll('[data-atlas-era]').forEach((b) => {
        b.addEventListener('click', () => {
          sound.click();
          activeEra = Number(b.dataset.atlasEra);
          repaint();
        });
      });
      wireJumpLinks(pagesEl, ctx);
    },
  });
}

function renderSurveyLedgerBook(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, reducedMotion, sound, onClose } = ctx;
  const zh = lang === 'zh';
  const imputed = { 0: false, 1: false };
  let lastNote = zh
    ? '将黄铜放大镜移到右侧台账的 [空缺] 格上点按，检视非随机缺失下的插补表现。'
    : 'Tap either [MISSING] cell under the brass loupe on the right ledger page to inspect MNAR imputation.';

  const makeSpreads = () => [
    {
      leftHtml: `
        <p class="hm-book-kicker">${escapeHtml(catalogItem.dateLabel[lang])}</p>
        <h3 class="hm-book-title">${escapeHtml(catalogItem.title[lang])}</h3>
        <blockquote class="hm-book-epigraph">${escapeHtml(catalogItem.question[lang])}</blockquote>
        <p class="hm-book-prose">${escapeHtml(catalogItem.summary[lang])}</p>
      `,
      rightHtml: `
        <p class="hm-book-kicker">${zh ? 'CFPS 纵贯调查台账 · 放大镜检视' : 'CFPS LONGITUDINAL LEDGER · BRASS LOUPE'}</p>
        <table class="hm-ledger-table">
          <thead><tr><th>ID</th><th>${zh ? '波次' : 'Wave'}</th><th>${zh ? '国际信任项' : 'Trust Score'}</th></tr></thead>
          <tbody>
            <tr><td>#104</td><td>2018</td><td>4.0 / 5</td></tr>
            <tr><td>#104</td><td>2020</td><td>
              <button type="button" class="hm-ledger-cell${imputed[0] ? ' is-imputed' : ''}" data-imp-cell="0">
                ${imputed[0] ? '3.8 / 5 (MNAR)' : (zh ? '[缺失 · 点放大镜]' : '[MISSING · LOUPE]')}
              </button>
            </td></tr>
            <tr><td>#218</td><td>2018</td><td>3.0 / 5</td></tr>
            <tr><td>#218</td><td>2020</td><td>
              <button type="button" class="hm-ledger-cell${imputed[1] ? ' is-imputed' : ''}" data-imp-cell="1">
                ${imputed[1] ? '2.9 / 5 (Local)' : (zh ? '[缺失 · 点放大镜]' : '[MISSING · LOUPE]')}
              </button>
            </td></tr>
          </tbody>
        </table>
        <p class="hm-margin-note">${escapeHtml(lastNote)}</p>
        ${renderPrintedLinks(catalogItem, houseData, lang)}
      `,
    },
  ];

  let spreadsRef = makeSpreads();
  mountInteractiveBook(root, {
    bookId: 'house-panel-title',
    coverTheme: 'green',
    titleForA11y: catalogItem.title[lang],
    spreads: spreadsRef,
    lang,
    isNewDiscovery,
    returnLabel: entry.returnLabel[lang],
    reducedMotion,
    sound,
    onClose,
    onSpreadRendered(pagesEl, _idx, repaint) {
      pagesEl.querySelectorAll('[data-imp-cell]').forEach((b) => {
        b.addEventListener('click', () => {
          sound.click();
          const k = Number(b.dataset.impCell);
          imputed[k] = true;
          lastNote = k === 0
            ? (zh ? '放大镜检视：即便在非随机缺失（MNAR）条件下，生成式插补对主观信任分布仍保持稳健保真度。' : 'Loupe finding: Generative imputation retains strong distribution fidelity even under missing-not-at-random (MNAR) conditions.')
            : (zh ? '本土语境对比：本土模型在本地社会政治语境题项上显著优于国际通用模型——揭示模型编码了谁的语境。' : 'Context contrast: Domestic LLMs outperform international models on local socio-political items—revealing whose context a model encodes.');
          spreadsRef[0] = makeSpreads()[0];
          repaint();
        });
      });
      wireJumpLinks(pagesEl, ctx);
    },
  });
}

function renderSpiralNotebook(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, reducedMotion, sound, onClose } = ctx;
  const zh = lang === 'zh';

  const spreads = [
    {
      leftHtml: `
        <p class="hm-book-kicker">${zh ? '实验笔记 · 第 1 页 (Qwen3.6-27B)' : 'LAB NOTEBOOK · FOLIO 01 (Qwen3.6-27B)'}</p>
        <h3 class="hm-book-title">${escapeHtml(catalogItem.title[lang])}</h3>
        <p class="hm-book-prose">${escapeHtml(catalogItem.summary[lang])}</p>
        <p class="hm-book-caption">${escapeHtml(catalogItem.dateLabel[lang])} · arXiv:2610.12176v1</p>
      `,
      rightHtml: `
        <p class="hm-book-kicker">${zh ? '第 1 轮拆解 · 工作流搜索与轨迹 SFT' : 'ROUND 1 · WORKFLOW SEARCH & LORA SFT'}</p>
        <div class="hm-graph-sketch">
          <span>8 Tasks × 18 Rollouts → Bradley–Terry Top 15</span>
          <span aria-hidden="true">↓</span>
          <span>119 Trajectories (17.22M tok) → 6×H100 LoRA SFT (19h)</span>
        </div>
        <p class="hm-book-prose">${zh
          ? 'MASS 先固定权重搜索角色与交接工作流，再用成果排序筛选前 15 条轨迹做监督微调（SFT，而非逐步 RL），把编排与执行经验写回同一套 LoRA 参数。翻页查看局限 →'
          : 'MASS first searches multi-agent workflows with frozen weights, then ranks 18 rollouts via Bradley–Terry to fine-tune orchestrator and worker roles via LoRA SFT (not step-level RL). Turn corner for Round 2 →'}</p>
      `,
    },
    {
      leftHtml: `
        <p class="hm-book-kicker">${zh ? '第 2 轮拆解 · 任务数、轨迹数与泛化边界' : 'ROUND 2 · TASK DIVERSITY & TRANSFER LIMITS'}</p>
        <p class="hm-book-prose">${zh
          ? '同一任务采样 18 次能增加行为变体，却不等于增加新任务数量；好成果也未必保证轨迹每一步无误，且模仿示范不自动代表偏离路径后的恢复能力。'
          : 'Sampling 18 trajectories on 8 tasks adds behavioral variants rather than task diversity; high-scoring final outputs can still hide flawed intermediate steps and off-policy recovery gaps.'}</p>
      `,
      rightHtml: `
        <p class="hm-book-kicker">${zh ? '原始学习笔记索引' : 'NOTEBOOK SOURCE & LINKS'}</p>
        <blockquote class="hm-book-epigraph">${escapeHtml(catalogItem.question[lang])}</blockquote>
        ${renderPrintedLinks(catalogItem, houseData, lang)}
      `,
    },
  ];

  mountInteractiveBook(root, {
    bookId: 'house-panel-title',
    coverTheme: 'spiral',
    titleForA11y: catalogItem.title[lang],
    spreads,
    lang,
    isNewDiscovery,
    returnLabel: entry.returnLabel[lang],
    reducedMotion,
    sound,
    onClose,
    onSpreadRendered(pagesEl) {
      wireJumpLinks(pagesEl, ctx);
    },
  });
}

function renderEinkFolioBook(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, reducedMotion, sound, onClose } = ctx;
  const zh = lang === 'zh';
  const highlighted = new Set([1]);
  let nightInk = false;

  const lines = zh
    ? [
      'Tauri + Rust + Foliate 核心只收拢阅读本身：打开书、按书保存字体字号与页边距、记住 CFI 阅读位置。',
      '富文本高亮与笔记保留 Markdown 表达，随时能把自己的阅读记录完整带出应用（SQLite 本地持久化）。',
      '在演进版阅读器中，BM25 段落检索与 SQLite FTS5 跨书记忆只在选区追问或读完全书打开 End（Write | Chat）页时介入。',
    ]
    : [
      'Tauri + Rust + Foliate narrows the core to reading itself: open local books, save per-book typography, and restore exact CFI reading position.',
      'Highlights and Tiptap rich notes export cleanly as local Markdown via SQLite—so your notes never stay trapped inside one app.',
      'In the companion build, BM25 passage retrieval and SQLite FTS5 cross-book memory step in only on selection queries or the end-of-book Write | Chat leaf.',
    ];

  const makeSpreads = () => [
    {
      leftHtml: `
        <p class="hm-book-kicker">${zh ? '亚麻封套内袋 · 藏书票' : 'LINEN FOLIO POCKET · EX LIBRIS'}</p>
        <h3 class="hm-book-title">${escapeHtml(catalogItem.title[lang])}</h3>
        <p class="hm-book-prose">${escapeHtml(catalogItem.summary[lang])}</p>
        <p class="hm-book-caption">${zh ? '注：Booky Lab 公开范围待作者确认，此处展示开源 epub-reader-tauri 演进。' : 'Note: Booky Lab public scope awaits Yuxin’s confirmation; shown via open-source epub-reader-tauri.'}</p>
        ${renderPrintedLinks(catalogItem, houseData, lang)}
      `,
      rightHtml: `
        <div class="hm-eink-bezel${nightInk ? ' is-night' : ''}">
          <div class="hm-eink-top">
            <span>BOOKY E-INK · 300 PPI</span>
            <button type="button" class="hm-eink-stud" data-toggle-eink>${nightInk ? (zh ? '暖纸光' : 'Warm Paper') : (zh ? '夜读墨水' : 'Night Ink')}</button>
          </div>
          <div class="hm-eink-sheet">
            ${lines.map((ln, i) => `
              <button type="button" class="hm-eink-sentence${highlighted.has(i) ? ' is-hl' : ''}" data-hl-idx="${i}">
                ${escapeHtml(ln)}
              </button>
            `).join('')}
          </div>
          <p class="hm-eink-foot">${zh ? `已划线 ${highlighted.size} 处 · 点按任意书句涂抹高亮` : `${highlighted.size} passage(s) highlighted · Tap any printed line`}</p>
        </div>
      `,
    },
  ];

  const spreadsRef = makeSpreads();
  mountInteractiveBook(root, {
    bookId: 'house-panel-title',
    coverTheme: 'linen',
    titleForA11y: catalogItem.title[lang],
    spreads: spreadsRef,
    lang,
    isNewDiscovery,
    returnLabel: entry.returnLabel[lang],
    reducedMotion,
    sound,
    onClose,
    onSpreadRendered(pagesEl, _idx, repaint) {
      pagesEl.querySelector('[data-toggle-eink]')?.addEventListener('click', () => {
        sound.click();
        nightInk = !nightInk;
        spreadsRef[0] = makeSpreads()[0];
        repaint();
      });
      pagesEl.querySelectorAll('[data-hl-idx]').forEach((b) => {
        b.addEventListener('click', () => {
          sound.pageTurn();
          const idx = Number(b.dataset.hlIdx);
          if (highlighted.has(idx)) highlighted.delete(idx);
          else highlighted.add(idx);
          spreadsRef[0] = makeSpreads()[0];
          repaint();
        });
      });
      wireJumpLinks(pagesEl, ctx);
    },
  });
}

function renderPhotoAlbumBook(root, ctx) {
  const { entry, houseData, lang, isNewDiscovery, reducedMotion, sound, onClose } = ctx;
  const photos = houseData.photoPlaceholders;

  function renderMountedPhoto(p) {
    const isGap = Boolean(p.isGap || !p.src);
    const media = !isGap
      ? `<img class="hm-album-img" src="${escapeHtml(p.src)}" alt="${escapeHtml(p.caption[lang])}">`
      : `<div class="hm-album-empty-mount" aria-hidden="true"></div>`;

    return `
      <figure class="hm-mounted-photo${isGap ? ' is-unmounted' : ''}">
        <div class="hm-photo-frame">
          <i class="hm-pcorner tl" aria-hidden="true"></i>
          <i class="hm-pcorner tr" aria-hidden="true"></i>
          <i class="hm-pcorner bl" aria-hidden="true"></i>
          <i class="hm-pcorner br" aria-hidden="true"></i>
          ${media}
        </div>
        <figcaption class="hm-handwritten-cap">
          <span class="hm-cap-date">${escapeHtml(p.date[lang])}</span>
          <span class="hm-cap-text">${escapeHtml(p.caption[lang])}</span>
        </figcaption>
      </figure>
    `;
  }

  const spreads = [];
  for (let i = 0; i < photos.length; i += 2) {
    spreads.push({
      leftHtml: renderMountedPhoto(photos[i]),
      rightHtml: photos[i + 1] ? renderMountedPhoto(photos[i + 1]) : '',
    });
  }

  mountInteractiveBook(root, {
    bookId: 'house-panel-title',
    coverTheme: 'leather',
    titleForA11y: entry.title[lang],
    spreads,
    lang,
    isNewDiscovery,
    returnLabel: entry.returnLabel[lang],
    reducedMotion,
    sound,
    onClose,
  });
}

function renderSecretBookshelfNook(root, ctx) {
  const { entry, houseData, lang, isNewDiscovery, sound } = ctx;
  const zh = lang === 'zh';
  const books = houseData.bookPlaceholders;
  let picked = 0;

  function draw() {
    const cur = books[picked];
    const curGap = Boolean(cur.isGap);
    root.innerHTML = `
      <div class="hm-scene hm-nook-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(entry.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}
        <div class="hm-wood-nook">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}
          <div class="hm-nook-shelf" role="group" aria-label="${zh ? '暗格藏书书脊' : 'Secret compartment book spines'}">
            ${books.map((b, i) => {
              const bGap = Boolean(b.isGap);
              return `
                <button type="button" class="hm-painted-spine${i === picked ? ' is-pulled' : ''}${bGap ? ' is-unlettered' : ''}"
                  style="--spine-col:${b.spineColor}" data-spine-idx="${i}">
                  <span class="hm-spine-band"></span>
                  ${bGap
                    ? `<span class="lab-sr-only">${zh ? '空白布面藏书册' : 'Uninscribed clothbound volume'}</span>`
                    : `<span class="hm-spine-title">${escapeHtml(b.title[lang])}</span>`}
                  <span class="hm-spine-band"></span>
                </button>
              `;
            }).join('')}
          </div>
          <div class="hm-open-bookplate">
            ${curGap ? `
              <p class="hm-book-kicker">EX LIBRIS · YUXIN HOU</p>
              <div class="hm-blank-bookplate-rules" aria-hidden="true">
                <i></i><i></i><i></i><i></i>
              </div>
            ` : `
              <p class="hm-book-kicker">${zh ? '书架阅读锚点 · EX LIBRIS' : 'READING ANCHOR · EX LIBRIS'}</p>
              <h3>${escapeHtml(cur.title[lang])}</h3>
              <p class="hm-bookplate-author">${escapeHtml(cur.author[lang])}</p>
              <p class="hm-book-prose">${escapeHtml(cur.note[lang])}</p>
            `}
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-spine-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.pageTurn();
        picked = Number(b.dataset.spineIdx);
        draw();
      });
    });
    wireCommonControls(root, ctx);
  }

  draw();
}

// ============================================================================
// TWO-PAGE STAMPED FIELD COLLECTION BOOK (Replaces scrolling collection modal!)
// ============================================================================
export function renderStampedCollectionBook(root, {
  houseData,
  allEntries,
  discovered,
  lang,
  reducedMotion,
  sound,
  onClose,
  onOpenEntry,
  onHintEntry,
  onToggleLang,
}) {
  const zh = lang === 'zh';
  const studyItems = allEntries.filter((x) => x.entry.room === 'study');
  const sportsItems = allEntries.filter((x) => x.entry.room === 'sports');
  const funItems = allEntries.filter((x) => x.entry.room === 'fun');

  function renderStampGrid(items) {
    return `<div class="hm-stamp-grid">
      ${items.map(({ kind, entry }) => {
        const isFound = discovered.has(entry.id);
        const iconKey = entry.container === 'vinyl' ? 'vinyl' : (entry.container || 'spark');
        if (isFound) {
          const title = kind === 'secret' ? entry.title[lang] : entry.short[lang];
          return `<button type="button" class="hm-stamp-slot is-stamped${kind === 'secret' ? ' is-secret' : ''}" data-col-open="${escapeHtml(entry.id)}">
            <span class="hm-cinnabar-seal" aria-hidden="true">${houseIcon(kind === 'secret' ? 'spark' : iconKey)}</span>
            <span class="hm-slot-meta">
              <strong>${escapeHtml(title)}</strong>
              <small>${zh ? '已盖章 · 点按前往' : 'Stamped · Visit'}</small>
            </span>
          </button>`;
        }
        const clue = entry.clueLabel ? entry.clueLabel[lang] : (zh ? '未探索物件' : 'Unopened');
        return `<button type="button" class="hm-stamp-slot is-blank" data-col-hint="${escapeHtml(entry.id)}">
          <span class="hm-pencil-sketch" aria-hidden="true">${houseIcon(iconKey)}</span>
          <span class="hm-slot-meta">
            <strong>???</strong>
            <small>${escapeHtml(clue)}</small>
          </span>
        </button>`;
      }).join('')}
    </div>`;
  }

  const foundTotal = discovered.size;
  const foundSecrets = houseData.secrets.filter((s) => discovered.has(s.id)).length;

  const spreads = [
    {
      leftHtml: `
        <p class="hm-book-kicker">${zh ? '小屋手绘收集册 · 卷一' : 'HOUSE FIELD STAMP ALBUM · VOL. I'}</p>
        <h3 class="hm-book-title">${zh ? '已盖章收录' : 'Field Stamps'} ${foundTotal} / ${allEntries.length}</h3>
        <p class="hm-book-caption">${zh ? `含隐藏彩蛋 ${foundSecrets}/${houseData.secrets.length} · 点红章重温，点铅笔格寻访线索` : `${foundSecrets}/${houseData.secrets.length} secrets stamped · Tap a red seal to revisit, or a penciled slot for a hint`}</p>
        <h4 class="hm-journal-sec">${zh ? '书房 · 上篇 (1–10)' : 'The Study · Part I (1–10)'}</h4>
        ${renderStampGrid(studyItems.slice(0, 10))}
      `,
      rightHtml: `
        <h4 class="hm-journal-sec">${zh ? '书房 · 下篇 (11–21)' : 'The Study · Part II (11–21)'}</h4>
        ${renderStampGrid(studyItems.slice(10))}
      `,
    },
    {
      leftHtml: `
        <h4 class="hm-journal-sec">${zh ? '运动房与补给站 (4)' : 'Sports & Aid Station (4)'}</h4>
        ${renderStampGrid(sportsItems)}
      `,
      rightHtml: `
        <h4 class="hm-journal-sec">${zh ? '游乐房与小游乐园 (6)' : 'Fun Room & Mini Park (6)'}</h4>
        ${renderStampGrid(funItems)}
      `,
    },
  ];

  mountInteractiveBook(root, {
    bookId: 'house-collection-title',
    coverTheme: 'journal',
    titleForA11y: zh ? '小屋探索图鉴手账' : 'House Field Collection Journal',
    spreads,
    lang,
    isNewDiscovery: false,
    returnLabel: zh ? '合上图鉴手账' : 'Close stamp album',
    reducedMotion,
    sound,
    onClose,
    onSpreadRendered(pagesEl) {
      pagesEl.querySelectorAll('[data-col-open]').forEach((b) => {
        b.addEventListener('click', () => onOpenEntry(b.dataset.colOpen));
      });
      pagesEl.querySelectorAll('[data-col-hint]').forEach((b) => {
        b.addEventListener('click', () => onHintEntry(b.dataset.colHint));
      });
    },
  });

  root.querySelector('[data-hm-lang]')?.addEventListener('click', () => onToggleLang());
}

export function wireJumpLinks(scopeEl, ctx) {
  scopeEl.querySelectorAll('[data-jump-obj]').forEach((b) => {
    b.addEventListener('click', () => {
      ctx.sound.click();
      ctx.onJumpObject(b.dataset.jumpObj);
    });
  });
}

export function wireCommonControls(root, ctx) {
  root.querySelectorAll('[data-hm-close]').forEach((b) => {
    b.addEventListener('click', () => ctx.onClose());
  });
  root.querySelectorAll('[data-hm-lang]').forEach((b) => {
    b.addEventListener('click', () => {
      ctx.sound.click();
      document.getElementById('lab-lang-toggle')?.click();
    });
  });
  wireJumpLinks(root, ctx);
}

// Master Dispatcher for all 31 physical media
export function renderHouseMedium(container, ctx) {
  delete container.__bookApi;
  const entry = ctx.entry || ctx.target?.entry;
  const fullCtx = { ...ctx, entry };
  const medium = entry?.medium || 'two-page-book';

  // Stop any previous vinyl ambient loop before mounting a new medium
  fullCtx.sound.stopAmbient?.();

  switch (medium) {
    case 'two-page-book':
      renderNlpAtlasBook(container, fullCtx);
      break;
    case 'two-page-ledger':
      renderSurveyLedgerBook(container, fullCtx);
      break;
    case 'spiral-graph-notebook':
      renderSpiralNotebook(container, fullCtx);
      break;
    case 'eink-folio-book':
      renderEinkFolioBook(container, fullCtx);
      break;
    case 'photo-album-book':
      renderPhotoAlbumBook(container, fullCtx);
      break;
    case 'secret-book-nook':
      renderSecretBookshelfNook(container, fullCtx);
      break;
    default:
      if (!renderDeviceMedium(container, medium, fullCtx)) {
        renderTactileMedium(container, medium, fullCtx);
      }
      break;
  }

  // Ensure language switch button is always wired on books too
  container.querySelectorAll('[data-hm-lang]').forEach((b) => {
    if (!b.dataset.wiredLang) {
      b.dataset.wiredLang = '1';
      b.addEventListener('click', () => {
        fullCtx.sound.click();
        document.getElementById('lab-lang-toggle')?.click();
      });
    }
  });
}
