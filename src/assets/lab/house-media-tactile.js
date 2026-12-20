// Medium-True Tactile Paper, Wood, Brass & Field Artifacts for /lab/house/ v5
// Implements all 18 tactile media: Unfolded Broadsheet · Creased Envelope Letters (x2) · Walnut Clipboard & Rubber Stamp ·
// Two-Pan Brass Balance Scale · Unrolling Parchment Scroll · Hinged Cedar Index Box · Dovetailed Drawers (x2) ·
// Swinging Steel Lockers (x2) · 3D-Flipping Tyvek Race Bibs · Cork Pinboard · Magnetic Poetry Wall Board ·
// Topographic Contour Trail Map · Uncorked Bell-Jar Terrarium · Steaming Tea Window Sill · Kinetic Brass Mobile
import { escapeHtml } from './lab-common.js';
import { houseIcon } from './house-icons.js';
import {
  renderPrintedLinks,
  renderDiscoveryStampBadge,
  renderTabletopControls,
  wireCommonControls,
} from './house-panels.js';

export function renderTactileMedium(root, medium, ctx) {
  switch (medium) {
    case 'broadsheet-newspaper':
      renderBroadsheetNewspaper(root, ctx);
      return true;
    case 'creased-letter-survey':
      renderCreasedSurveyLetter(root, ctx);
      return true;
    case 'creased-letter-proof':
      renderCreasedProofLetter(root, ctx);
      return true;
    case 'clipboard-rubber-stamp':
      renderClipboardRubberStamp(root, ctx);
      return true;
    case 'physics-brass-scale':
      renderBrassBalanceScale(root, ctx);
      return true;
    case 'parchment-scroll':
      renderParchmentScroll(root, ctx);
      return true;
    case 'cedar-index-box':
      renderCedarIndexBox(root, ctx);
      return true;
    case 'drawer-word-ring':
      renderDrawerWordRing(root, ctx);
      return true;
    case 'drawer-whistle-log':
      renderDrawerWhistleLog(root, ctx);
      return true;
    case 'locker-stopwatch':
      renderLockerStopwatch(root, ctx);
      return true;
    case 'locker-chalkboard':
      renderLockerChalkboard(root, ctx);
      return true;
    case 'flip-race-bibs':
      renderFlipRaceBibs(root, ctx);
      return true;
    case 'cork-pinboard':
      renderCorkPinboard(root, ctx);
      return true;
    case 'magnetic-poetry-board':
      renderMagneticPoetryBoard(root, ctx);
      return true;
    case 'contour-trail-map':
      renderContourTrailMap(root, ctx);
      return true;
    case 'bell-jar-terrarium':
      renderBellJarTerrarium(root, ctx);
      return true;
    case 'steaming-tea-window':
      renderSteamingTeaWindow(root, ctx);
      return true;
    case 'kinetic-brass-mobile':
      renderKineticBrassMobile(root, ctx);
      return true;
    default:
      return false;
  }
}

// 1. UNFOLDED BROADSHEET MORNING NEWSPAPER (obj-dailynuts)
function renderBroadsheetNewspaper(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, sound, onClose } = ctx;
  const zh = lang === 'zh';
  let activeCol = 0;

  const columns = [
    {
      head: zh ? '第一版 · arXiv 社科与大模型前沿' : 'COL I · arXiv AI & Social Science',
      lead: zh
        ? '黎明定时抓取计算社会科学与智能体新预印本，过滤标题党，只留方法突破与核心证据。'
        : 'Dawn cron pipeline filters fresh CS.CL, CS.CY, and computational sociology preprints down to real method advances.',
    },
    {
      head: zh ? '第二版 · GitHub 开源工具雷达' : 'COL II · GitHub Builder Radar',
      lead: zh
        ? '追踪可复现研究脚手架、轻量本地 Agent 与评估工具，直接附带仓库结构速览。'
        : 'Tracks reproducible research harnesses, lightweight agent tools, and evaluation repos ready to run.',
    },
    {
      head: zh ? '第三版 · 中英双语清晨简报' : 'COL III · Bilingual Dawn Synthesis',
      lead: zh
        ? '通过 GitHub Actions 零运维编译成静态双语报纸，配早茶五分钟读完当日高信噪比动态。'
        : 'Compiled zero-ops via GitHub Actions into a calm bilingual morning sheet meant to be read beside tea.',
    },
  ];

  function draw() {
    root.innerHTML = `
      <div class="hm-scene hm-newspaper-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <article class="hm-broadsheet">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}
          <div class="hm-fold-crease-v" aria-hidden="true"></div>
          <div class="hm-fold-crease-h" aria-hidden="true"></div>

          <header class="hm-mast-banner">
            <div class="hm-mast-meta">
              <span>VOL. 2026 · DAWN CRON EDITION</span>
              <span>${escapeHtml(catalogItem.dateLabel[lang])}</span>
              <span>${escapeHtml(catalogItem.langBadge[lang])}</span>
            </div>
            <h3 class="hm-mast-title">THE DAILYNUTS GAZETTE</h3>
            <p class="hm-mast-sub">${escapeHtml(catalogItem.title[lang])} — ${escapeHtml(catalogItem.question[lang])}</p>
          </header>

          <div class="hm-news-columns">
            ${columns.map((c, i) => `
              <button type="button" class="hm-news-col${i === activeCol ? ' is-circled' : ''}" data-news-col="${i}">
                <span class="hm-col-kicker">${escapeHtml(c.head)}</span>
                <span class="hm-col-body">${escapeHtml(c.lead)}</span>
              </button>
            `).join('')}
          </div>

          <footer class="hm-news-colophon">
            <p class="hm-news-summary">${escapeHtml(catalogItem.summary[lang])}</p>
            ${renderPrintedLinks(catalogItem, houseData, lang)}
          </footer>
        </article>
      </div>
    `;

    root.querySelectorAll('[data-news-col]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.pageTurn();
        activeCol = Number(b.dataset.newsCol);
        draw();
      });
    });

    wireCommonControls(root, {
      ...ctx,
      onClose: () => {
        sound.pageTurn();
        onClose();
      },
    });
  }

  draw();
}

// 2. WAX-SEALED ENVELOPE & UNFOLDING 3-CREASE LETTER (obj-opinion-structures)
function renderCreasedSurveyLetter(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, reducedMotion, sound, onClose } = ctx;
  const zh = lang === 'zh';
  let unfolded = Boolean(reducedMotion);
  let society = 'compare'; // 'compare' | 'us' | 'cn'

  const notes = {
    compare: zh
      ? '跨社会对比：美国公众态度常沿党派轴高度捆绑为一维阵营；中国受访者的态度则呈现多维议题结构，不能简单套用单一左右光谱。'
      : 'Cross-society contrast: US public attitudes cluster tightly along a single partisan axis, whereas Chinese respondents organize attitudes across distinct, weakly coupled issue dimensions.',
    us: zh
      ? '样本侧写 A（美国调查波次）：经济分配、文化议题与制度信任呈现强相关包裹（高轴向耦合）。'
      : 'Sample A (US survey waves): Economic redistribution, cultural norms, and institutional trust lock into a high-correlation bundle.',
    cn: zh
      ? '样本侧写 B（中国调查波次）：市场与民生预期、传统社会观念、开放议题彼此分化为独立维度，跨议题预测需结构感知建模。'
      : 'Sample B (China survey waves): Livelihood expectations, social norms, and openness separate into distinct axes requiring structure-aware inference.',
  };

  function draw() {
    root.innerHTML = `
      <div class="hm-scene hm-letter-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-envelope-stage">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}

          <!-- Illustrated Vellum Envelope Pocket + Cracked Crimson Wax Seal -->
          <div class="hm-envelope-back${unfolded ? ' is-opened' : ''}">
            <div class="hm-envelope-flap" aria-hidden="true"></div>
            <button type="button" class="hm-wax-seal${unfolded ? ' is-cracked' : ''}" id="hm-wax-toggle">
              <span>${unfolded ? (zh ? '折回信封' : 'Fold letter') : (zh ? '拆开火漆' : 'Break seal')}</span>
            </button>
            <span class="hm-env-postmark">WORKING PAPER DISPATCH · ${escapeHtml(catalogItem.dateLabel[lang])}</span>
          </div>

          <!-- Unfolded 3-Panel Creased Cotton Letter Stationery -->
          <article class="hm-letter-sheet${unfolded ? ' is-unfolded' : ' is-folded'}" id="hm-letter-sheet">
            <div class="hm-crease-line is-top" aria-hidden="true"></div>
            <div class="hm-crease-line is-mid" aria-hidden="true"></div>

            <header class="hm-letter-head">
              <p class="hm-book-kicker">${escapeHtml(catalogItem.langBadge[lang])} · ${zh ? '比较政治与舆论结构手稿通信' : 'COMPARATIVE OPINION WORKING LETTER'}</p>
              <h3>${escapeHtml(catalogItem.title[lang])}</h3>
            </header>

            <blockquote class="hm-letter-quote">${escapeHtml(catalogItem.question[lang])}</blockquote>
            <p class="hm-letter-body">${escapeHtml(catalogItem.summary[lang])}</p>

            <!-- Hand-Inked Correlation Network Sketch Printed on Letter Paper -->
            <div class="hm-letter-sketch">
              <div class="hm-sketch-tabs" role="group" aria-label="${zh ? '切换社会意见结构图示' : 'Switch opinion structure diagram'}">
                <button type="button" class="hm-ink-chip${society === 'compare' ? ' is-solid' : ''}" data-soc="compare">${zh ? '跨社会并置' : 'Side-by-Side'}</button>
                <button type="button" class="hm-ink-chip${society === 'us' ? ' is-solid' : ''}" data-soc="us">${zh ? '一维党派捆绑' : 'Tightly Bundled'}</button>
                <button type="button" class="hm-ink-chip${society === 'cn' ? ' is-solid' : ''}" data-soc="cn">${zh ? '多维议题分化' : 'Multi-Axis Space'}</button>
              </div>
              <p class="hm-sketch-note">${escapeHtml(notes[society])}</p>
            </div>

            <footer class="hm-letter-foot">
              ${renderPrintedLinks(catalogItem, houseData, lang)}
            </footer>
          </article>
        </div>
      </div>
    `;

    root.querySelector('#hm-wax-toggle')?.addEventListener('click', () => {
      if (unfolded) {
        sound.pageTurn();
        unfolded = false;
        draw();
        setTimeout(() => onClose(), reducedMotion ? 0 : 220);
      } else {
        sound.waxCrack();
        unfolded = true;
        draw();
      }
    });

    root.querySelectorAll('[data-soc]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        society = b.dataset.soc;
        draw();
      });
    });

    wireCommonControls(root, {
      ...ctx,
      onClose: () => {
        sound.pageTurn();
        onClose();
      },
    });
  }

  draw();
  if (!unfolded) {
    setTimeout(() => {
      sound.waxCrack();
      unfolded = true;
      draw();
    }, 90);
  }
}

// 3. RED-STRING ENVELOPE & UNFOLDING GALLEY PROOF LETTER (obj-review-hub)
function renderCreasedProofLetter(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, reducedMotion, sound, onClose, onTuanziSpeak } = ctx;
  const zh = lang === 'zh';
  let unfolded = Boolean(reducedMotion);
  const checked = new Set([0]);
  let stampedReady = false;

  const proofPoints = [
    zh ? '校对栏 01 · 核心主张与实证表格是否一一对齐，无越界外推' : 'Margin 01 · Claims match empirical tables without causal overreach',
    zh ? '校对栏 02 · 识别策略、缺失值与稳健性附录可完整复现' : 'Margin 02 · Identification assumptions & robustness checks reproducible',
    zh ? '校对栏 03 · 审稿建议聚焦可执行修订路径，而非空泛挑刺' : 'Margin 03 · Referee synthesis gives actionable revision steps',
  ];

  function draw() {
    root.innerHTML = `
      <div class="hm-scene hm-letter-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-envelope-stage">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}

          <div class="hm-envelope-back is-kraft${unfolded ? ' is-opened' : ''}">
            <div class="hm-string-tie" aria-hidden="true"><span></span><i></i><span></span></div>
            <span class="hm-env-postmark">EDITORIAL GALLEY PROOF · ${escapeHtml(catalogItem.dateLabel[lang])}</span>
          </div>

          <article class="hm-letter-sheet is-galley${unfolded ? ' is-unfolded' : ' is-folded'}">
            <div class="hm-crease-line is-top" aria-hidden="true"></div>
            <div class="hm-crease-line is-mid" aria-hidden="true"></div>

            <header class="hm-letter-head">
              <p class="hm-book-kicker">SCHOLARLY PROOF SHEET · ${escapeHtml(catalogItem.langBadge[lang])}</p>
              <h3>${escapeHtml(catalogItem.title[lang])}</h3>
            </header>

            <p class="hm-letter-body">${escapeHtml(catalogItem.summary[lang])}</p>

            <div class="hm-proof-margins">
              <p class="hm-book-kicker">${zh ? '红笔校样核查（点击页边空白打钩）：' : 'RED-PEN PROOF MARGIN CHECKS (TAP TO MARK):'}</p>
              ${proofPoints.map((pt, i) => `
                <button type="button" class="hm-proof-line${checked.has(i) ? ' is-checked' : ''}" data-proof-idx="${i}">
                  <span class="hm-red-pen-box">${checked.has(i) ? '✓' : ' '}</span>
                  <span>${escapeHtml(pt)}</span>
                </button>
              `).join('')}
            </div>

            <div class="hm-proof-stamp-row">
              <button type="button" class="hm-ink-chip is-solid" id="hm-stamp-galley">
                ${stampedReady ? (zh ? '已盖「校样通过」红章' : 'Stamped: GALLEY VERIFIED') : (zh ? '盖上校样核准印章' : 'Press Proof Approval Stamp')}
              </button>
              ${stampedReady ? `<span class="hm-galley-seal">PROOF VERIFIED · ${checked.size}/3</span>` : ''}
            </div>

            <footer class="hm-letter-foot">
              ${renderPrintedLinks(catalogItem, houseData, lang)}
            </footer>
          </article>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-proof-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.pageTurn();
        const idx = Number(b.dataset.proofIdx);
        if (checked.has(idx)) checked.delete(idx);
        else checked.add(idx);
        draw();
      });
    });

    root.querySelector('#hm-stamp-galley')?.addEventListener('click', () => {
      sound.rubberStamp();
      stampedReady = true;
      onTuanziSpeak(zh ? '咚！红绳校样已加盖核准印章！' : 'Thump! Galley proof stamped and verified!');
      draw();
    });

    wireCommonControls(root, {
      ...ctx,
      onClose: () => {
        sound.pageTurn();
        onClose();
      },
    });
  }

  draw();
  if (!unfolded) {
    setTimeout(() => {
      sound.pageTurn();
      unfolded = true;
      draw();
    }, 85);
  }
}

// 4. WALNUT CLIPBOARD & WOODEN RED RUBBER STAMP (obj-llm-as-reviewer)
function renderClipboardRubberStamp(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, sound, onClose, onTuanziSpeak } = ctx;
  const zh = lang === 'zh';
  let activeLens = 0;
  let stampedVerdict = null;

  const lenses = [
    {
      tab: zh ? '评分漂移检验' : 'Severity Drift',
      finding: zh
        ? '当大模型扮演审稿人时，若缺乏明确量表锚点，容易系统性偏严或被修辞流畅度诱导高估。'
        : 'Without explicit rubric anchors, LLM reviewers drift toward surface fluency bias or uncalibrated harshness.',
    },
    {
      tab: zh ? '成对比较稳健性' : 'Pairwise Stability',
      finding: zh
        ? '成对排序比直接打绝对分数更稳健，但必须检验位置顺序偏见（Position Bias）。'
        : 'Pairwise ranking stabilizes evaluation relative to raw scalar scores, provided position-order bias is audited.',
    },
    {
      tab: zh ? '人类专家校准锚' : 'Human Anchor',
      finding: zh
        ? '把大模型当作辅助初筛与盲点检查器，用小样本人类专家共识校准边界，才最可靠。'
        : 'Best deployed as a structured blind-spot screener calibrated against a gold-standard human referee subset.',
    },
  ];

  function draw() {
    root.innerHTML = `
      <div class="hm-scene hm-clipboard-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-walnut-clipboard">
          <div class="hm-brass-clip" aria-hidden="true"><span>REFEREE DOSSIER</span></div>
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}

          <div class="hm-clipped-underleaf" aria-hidden="true"></div>
          <article class="hm-clipped-sheet">
            <p class="hm-book-kicker">${escapeHtml(catalogItem.dateLabel[lang])} · ${escapeHtml(catalogItem.langBadge[lang])}</p>
            <h3>${escapeHtml(catalogItem.title[lang])}</h3>
            <blockquote class="hm-letter-quote">${escapeHtml(catalogItem.question[lang])}</blockquote>
            <p class="hm-letter-body">${escapeHtml(catalogItem.summary[lang])}</p>

            <div class="hm-referee-rubric">
              <div class="hm-sketch-tabs">
                ${lenses.map((l, i) => `
                  <button type="button" class="hm-ink-chip${i === activeLens ? ' is-solid' : ''}" data-ref-lens="${i}">
                    ${escapeHtml(l.tab)}
                  </button>
                `).join('')}
              </div>
              <p class="hm-sketch-note">${escapeHtml(lenses[activeLens].finding)}</p>
            </div>

            <!-- Wooden-Handled Rubber Stamp Tool Resting on Clipboard -->
            <div class="hm-stamp-desk">
              <button type="button" class="hm-wood-stamp" data-stamp-hit="CALIBRATED WITH HUMAN ANCHOR">
                <span class="hm-stamp-knob" aria-hidden="true"></span>
                <span>${zh ? '按下木柄红胶章：需人类基准校准' : 'Press Wooden Stamp: CALIBRATE'}</span>
              </button>
              ${stampedVerdict ? `
                <div class="hm-inked-impression" role="status">
                  <span>${zh ? '审稿校准章 · CALIBRATED' : escapeHtml(stampedVerdict)}</span>
                </div>
              ` : ''}
            </div>

            ${renderPrintedLinks(catalogItem, houseData, lang)}
          </article>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-ref-lens]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        activeLens = Number(b.dataset.refLens);
        draw();
      });
    });

    root.querySelector('[data-stamp-hit]')?.addEventListener('click', (ev) => {
      sound.rubberStamp();
      stampedVerdict = ev.currentTarget.dataset.stampHit;
      onTuanziSpeak(zh ? '咔哒盖章！大模型审稿必须配齐人类校准锚点！' : 'Stamped in cinnabar ink: calibrate LLM reviewers against human anchors!');
      draw();
    });

    wireCommonControls(root, ctx);
  }

  draw();
}

// 5. TWO-PAN BRASS BALANCE SCALE & LABOR DOSSIER (obj-software-labor)
function renderBrassBalanceScale(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, sound, onClose } = ctx;
  const zh = lang === 'zh';
  const placedWeights = new Set([0]);

  const weights = [
    {
      gram: '50g',
      label: zh ? '任务拆解砝码' : 'Task Granularity',
      note: zh ? '编码并非单一动作：样板生成被加速，架构权衡与系统验证比重上升。' : 'Software work is bundle of tasks: boilerplate accelerates while architecture & verification gain weight.',
    },
    {
      gram: '75g',
      label: zh ? '互补与替代砝码' : 'Complement vs. Sub',
      note: zh ? '经验异质性显著：不同资历开发者从 AI 辅助中获得的生产力与岗位冲击并不对称。' : 'Strong cohort heterogeneity: productivity gains and displacement risks split sharply across seniority levels.',
    },
    {
      gram: '90g',
      label: zh ? '真实劳动数据砝码' : 'Empirical Payroll & Git',
      note: zh ? '用真实代码提交与劳动力调查校准宏大叙事，拒绝非黑即白的「程序员消失论」。' : 'Grounds sweeping AI-doom headlines in observed commit traces, job postings, and labor-market microdata.',
    },
  ];

  function draw() {
    // Tilt from -13deg (headline pan heavy) toward +4deg as empirical weights are placed on right pan
    const count = placedWeights.size;
    const tiltDeg = -13 + count * 5.5;
    const lastIdx = [...placedWeights].pop() ?? 0;

    root.innerHTML = `
      <div class="hm-scene hm-scale-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-scale-bench">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}

          <!-- Illustrated Antique Brass Balance Scale -->
          <div class="hm-scale-apparatus" aria-hidden="true">
            <div class="hm-scale-pillar"></div>
            <div class="hm-scale-beam" style="--beam-tilt:${tiltDeg.toFixed(1)}deg">
              <div class="hm-scale-pan is-left">
                <span class="hm-pan-chains"></span>
                <span class="hm-pan-dish">${zh ? '恐慌头条' : 'Hype Headlines'}</span>
              </div>
              <div class="hm-scale-pan is-right">
                <span class="hm-pan-chains"></span>
                <span class="hm-pan-dish">${zh ? `实证砝码 (${count}/3)` : `Evidence (${count}/3)`}</span>
              </div>
            </div>
            <div class="hm-scale-plinth"></div>
          </div>

          <!-- Brass Weights Tray + Unfolded Labor Economics Sheet -->
          <article class="hm-scale-dossier">
            <p class="hm-book-kicker">${escapeHtml(catalogItem.dateLabel[lang])} · ${escapeHtml(catalogItem.langBadge[lang])}</p>
            <h3>${escapeHtml(catalogItem.title[lang])}</h3>
            <p class="hm-letter-body">${escapeHtml(catalogItem.summary[lang])}</p>

            <div class="hm-weights-tray" role="group" aria-label="${zh ? '加减黄铜实证砝码' : 'Place or remove brass evidence weights'}">
              ${weights.map((w, i) => `
                <button type="button" class="hm-brass-weight${placedWeights.has(i) ? ' is-on-pan' : ''}" data-weight-idx="${i}">
                  <b>${escapeHtml(w.gram)}</b>
                  <span>${escapeHtml(w.label)}</span>
                </button>
              `).join('')}
            </div>

            <p class="hm-sketch-note">${escapeHtml(weights[lastIdx]?.note || catalogItem.question[lang])}</p>
            ${renderPrintedLinks(catalogItem, houseData, lang)}
          </article>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-weight-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.lockerClank();
        const idx = Number(b.dataset.weightIdx);
        if (placedWeights.has(idx) && placedWeights.size > 1) placedWeights.delete(idx);
        else placedWeights.add(idx);
        draw();
      });
    });

    wireCommonControls(root, ctx);
  }

  draw();
}

// 6. UNROLLING PARCHMENT SCROLL BETWEEN WALNUT ROLLERS (obj-policy-diffusion)
function renderParchmentScroll(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, sound } = ctx;
  const zh = lang === 'zh';
  let wave = 2; // 0, 1, 2

  const waves = [
    {
      span: '2002 – 2007',
      title: zh ? '第一阶段 · 沿海与先行试点星火' : 'Phase I · Coastal & Early Municipal Pilots',
      detail: zh
        ? '政策创新率先在少数制度容量高、财政空间足的先行城市萌发，呈点状分布。'
        : 'Early policy experiments emerge in high-capacity pioneer municipalities along isolated nodes.',
    },
    {
      span: '2008 – 2014',
      title: zh ? '第二阶段 · 邻近效仿与跨省横向扩散' : 'Phase II · Horizontal Peer Learning & River Corridors',
      detail: zh
        ? '同级政府间的竞争与横向学习驱动政策跨省扩散，文本相似度揭示出清晰的区域传播路径。'
        : 'Peer emulation and regional competition propagate policy templates across provincial boundaries.',
    },
    {
      span: '2015 – 2021',
      title: zh ? '第三阶段 · 自上而下信号与制度收敛' : 'Phase III · Top-Down Signaling & National Convergence',
      detail: zh
        ? '二十年政策文本追踪表明：纵向激励与横向模仿交织演化，地方文本从多元试水走向规范收敛。'
        : 'Two decades of document corpora show vertical mandates braided with local adaptation into national convergence.',
    },
  ];

  function draw() {
    const cur = waves[wave];
    root.innerHTML = `
      <div class="hm-scene hm-scroll-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-scroll-artifact">
          <div class="hm-walnut-roller is-top" aria-hidden="true"><i></i><span></span><i></i></div>

          <article class="hm-parchment-body">
            ${renderDiscoveryStampBadge(isNewDiscovery, lang)}
            <p class="hm-book-kicker">${escapeHtml(catalogItem.dateLabel[lang])} · ${escapeHtml(catalogItem.langBadge[lang])}</p>
            <h3>${escapeHtml(catalogItem.title[lang])}</h3>

            <!-- Hand-Inked River & Node Diffusion Map on Aged Parchment -->
            <div class="hm-scroll-map">
              <svg viewBox="0 0 540 130" class="hm-diffusion-svg" aria-hidden="true">
                <path d="M24 92 C 130 35, 235 112, 352 54 C 420 22, 472 68, 516 42" fill="none" stroke="#8a6b48" stroke-width="2.2" stroke-dasharray="5 4"/>
                <circle cx="84" cy="72" r="9" fill="#8c3f26"/>
                <circle cx="146" cy="58" r="7" fill="#8c3f26"/>
                ${wave >= 1 ? `
                  <path d="M84 72 Q 175 28 258 76 T 360 52" fill="none" stroke="#8c3f26" stroke-width="2.6"/>
                  <circle cx="258" cy="76" r="9" fill="#1d5360"/>
                  <circle cx="312" cy="88" r="7" fill="#1d5360"/>
                  <circle cx="360" cy="52" r="8" fill="#1d5360"/>
                ` : ''}
                ${wave >= 2 ? `
                  <path d="M258 76 Q 382 108 476 48" fill="none" stroke="#1d5360" stroke-width="2.6"/>
                  <circle cx="424" cy="74" r="8" fill="#2d6a4f"/>
                  <circle cx="476" cy="48" r="10" fill="#2d6a4f"/>
                  <circle cx="202" cy="96" r="7" fill="#2d6a4f"/>
                ` : ''}
              </svg>

              <div class="hm-scroll-stops" role="group" aria-label="${zh ? '切换扩散年代阶段' : 'Select diffusion era'}">
                ${waves.map((w, i) => `
                  <button type="button" class="hm-ink-chip${i === wave ? ' is-solid' : ''}" data-scroll-wave="${i}">
                    ${escapeHtml(w.span)}
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="hm-scroll-legend">
              <strong>${escapeHtml(cur.title)}</strong>
              <p>${escapeHtml(cur.detail)}</p>
              <p class="hm-scroll-summary">${escapeHtml(catalogItem.summary[lang])}</p>
            </div>

            ${renderPrintedLinks(catalogItem, houseData, lang)}
          </article>

          <div class="hm-walnut-roller is-bot" aria-hidden="true"><i></i><span></span><i></i></div>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-scroll-wave]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.pageTurn();
        wave = Number(b.dataset.scrollWave);
        draw();
      });
    });

    wireCommonControls(root, ctx);
  }

  draw();
}

// 7. OPEN CEDARWOOD 3x5 INDEX CARD BOX WITH 3D-FLIPPING FLASHCARDS (obj-lingloom)
function renderCedarIndexBox(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, sound, onClose } = ctx;
  const zh = lang === 'zh';
  let tabIdx = 0;
  let flipped = false;

  const cards = [
    {
      tab: 'JP · 日本語',
      word: '木漏れ日 (komorebi)',
      context: '森の小道を走ると、木漏れ日が揺れていた。',
      meaning: zh ? '穿过树叶缝隙洒下的斑驳阳光 · 来自越野跑随笔语境' : 'Sunlight filtering through forest leaves · captured from a trail-running essay',
      fsrs: 'FSRS: Again 1d · Good 6d · Easy 15d',
    },
    {
      tab: 'ES · Español',
      word: 'madrugada',
      context: 'Salimos en plena madrugada hacia la cresta.',
      meaning: zh ? '破晓前的深夜与黎明之间 · 长距离出发时刻的高频词' : 'The quiet hours between midnight and dawn · when ultra-trail starts begin',
      fsrs: 'FSRS: Again 1d · Good 4d · Easy 11d',
    },
    {
      tab: 'FR · Français',
      word: 'flâner',
      context: 'Flâner dans un jardin numérique sans hâte.',
      meaning: zh ? '不带目的地漫步闲逛 · 呼应个人网站「花园」隐喻' : 'To wander observantly without rush · echoing the digital garden ethos',
      fsrs: 'FSRS: Again 1d · Good 8d · Easy 19d',
    },
  ];

  function draw() {
    const cur = cards[tabIdx];
    root.innerHTML = `
      <div class="hm-scene hm-cedar-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-cedar-box">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}
          <div class="hm-cedar-lid" aria-hidden="true">
            <span class="hm-brass-hinge"></span>
            <span class="hm-lid-brand">LINGLOOM · FSRS CURIOSITY INDEX</span>
            <span class="hm-brass-hinge"></span>
          </div>

          <div class="hm-cedar-tray">
            <!-- Angled Kraft Divider Tabs Sticking Out of Cedar Box -->
            <div class="hm-index-tabs" role="group" aria-label="${zh ? '语言分类隔板' : 'Language divider tabs'}">
              ${cards.map((c, i) => `
                <button type="button" class="hm-divider-tab${i === tabIdx ? ' is-front' : ''}" data-card-tab="${i}">
                  ${escapeHtml(c.tab)}
                </button>
              `).join('')}
            </div>

            <!-- 3D-Flippable Ruled 3x5 Index Card Pulled Up from Box -->
            <button type="button" class="hm-index-card3d${flipped ? ' is-flipped' : ''}" id="hm-flip-indexcard">
              <span class="hm-card3d-inner">
                <span class="hm-card3d-face is-front">
                  <small class="hm-ruled-tag">${escapeHtml(cur.tab)} · ${zh ? '点击词卡翻看背面释义 ↻' : 'Tap 3x5 card to flip over ↻'}</small>
                  <strong class="hm-card-headword">${escapeHtml(cur.word)}</strong>
                  <em class="hm-card-sentence">“${escapeHtml(cur.context)}”</em>
                </span>
                <span class="hm-card3d-face is-back">
                  <small class="hm-ruled-tag">${escapeHtml(cur.fsrs)}</small>
                  <strong class="hm-card-meaning">${escapeHtml(cur.meaning)}</strong>
                  <span class="hm-card-flipback">${zh ? '点击翻回正面 ↻' : 'Tap to flip back ↻'}</span>
                </span>
              </span>
            </button>

            <div class="hm-cedar-colophon">
              <p>${escapeHtml(catalogItem.summary[lang])}</p>
              ${renderPrintedLinks(catalogItem, houseData, lang)}
            </div>
          </div>
        </div>
      </div>
    `;

    root.querySelector('#hm-flip-indexcard')?.addEventListener('click', () => {
      sound.pageTurn();
      flipped = !flipped;
      draw();
    });

    root.querySelectorAll('[data-card-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        tabIdx = Number(b.dataset.cardTab);
        flipped = false;
        draw();
      });
    });

    wireCommonControls(root, {
      ...ctx,
      onClose: () => {
        sound.openBox();
        onClose();
      },
    });
  }

  draw();
}

// 8. PULLED-OUT DOVETAILED DRAWER WITH BRASS WORD-CARD KEYRING (obj-vocab-builder)
function renderDrawerWordRing(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, sound, onClose } = ctx;
  const zh = lang === 'zh';
  let idx = 0;

  const ringCards = [
    {
      word: 'epistemic humility',
      src: 'Captured from: CJS 2025 draft',
      gloss: zh ? '认识论上的谦逊——把大模型测量建立在可证伪的人类基准之上。' : 'Knowing what a model cannot know without calibrated human ground truth.',
    },
    {
      word: 'cadence',
      src: 'Captured from: Shennongjia 70 km log',
      gloss: zh ? '步频与节律——无论是跑山还是写代码，不急促才能走完长距离。' : 'Sustainable rhythm across steep climbs and long research arcs alike.',
    },
    {
      word: 'scaffolding',
      src: 'Captured from: Knoweia & Mind Imprint notes',
      gloss: zh ? '脚手架——支撑学习者自己够到答案，而不是替学习者把答案写完。' : 'Temporary structure that helps a thinker reach the answer themselves.',
    },
  ];

  function draw() {
    const cur = ringCards[idx];
    root.innerHTML = `
      <div class="hm-scene hm-drawer-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-open-drawer">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}
          <div class="hm-drawer-interior">
            <!-- Swinging Die-Cut Kraft Cards on Hinged Brass Binder Ring -->
            <div class="hm-ring-assembly">
              <div class="hm-brass-ring" aria-hidden="true"></div>
              <div class="hm-fanned-backcard is-b1" aria-hidden="true"></div>
              <div class="hm-fanned-backcard is-b2" aria-hidden="true"></div>

              <button type="button" class="hm-punched-card" id="hm-swing-card">
                <span class="hm-punch-hole" aria-hidden="true"></span>
                <small>${escapeHtml(cur.src)} · ${idx + 1}/${ringCards.length}</small>
                <strong>${escapeHtml(cur.word)}</strong>
                <span>${escapeHtml(cur.gloss)}</span>
                <em>${zh ? '拨动金属环翻下一张生词卡 ↻' : 'Swing next card on brass ring ↻'}</em>
              </button>
            </div>

            <!-- Stamped Kraft Instruction Tag Tucked Beside Ring -->
            <article class="hm-drawer-liner">
              <p class="hm-book-kicker">${escapeHtml(catalogItem.dateLabel[lang])} · ${escapeHtml(catalogItem.langBadge[lang])}</p>
              <h3>${escapeHtml(catalogItem.title[lang])}</h3>
              <p>${escapeHtml(catalogItem.summary[lang])}</p>
              ${renderPrintedLinks(catalogItem, houseData, lang)}
            </article>
          </div>

          <button type="button" class="hm-drawer-front" data-hm-close>
            <span class="hm-brass-pull" aria-hidden="true"></span>
            <span>${escapeHtml(entry.returnLabel[lang])}</span>
          </button>
        </div>
      </div>
    `;

    root.querySelector('#hm-swing-card')?.addEventListener('click', () => {
      sound.pageTurn();
      idx = (idx + 1) % ringCards.length;
      draw();
    });

    wireCommonControls(root, {
      ...ctx,
      onClose: () => {
        sound.drawer();
        onClose();
      },
    });
  }

  draw();
}

// 9. PULLED-OUT WALNUT DESK DRAWER WITH BRASS WHISTLE & TRACE LOGBOOK (obj-claude-coach)
function renderDrawerWhistleLog(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, sound, onClose, onTuanziSpeak } = ctx;
  const zh = lang === 'zh';
  let checkIdx = 0;

  const drills = [
    {
      bad: zh ? '原始轨迹：连续 5 次盲改报错行，未先读测试契约' : 'Raw trace: 5 blind patch retries without reading failing test contract',
      coach: zh ? '教练哨声复盘：先停手读完整错误栈与边界条件，再做一次精准修改。' : 'Coach whistle: Pause retries—read the full invariant & stack trace before editing.',
    },
    {
      bad: zh ? '原始轨迹：在单次会话堆积无关上下文导致注意力漂移' : 'Raw trace: Context window bloated with stale exploration logs',
      coach: zh ? '教练哨声复盘：提炼已验证结论写入检查点，保持协作指令干净聚焦。' : 'Coach whistle: Distill verified facts into a clean checkpoint and trim noise.',
    },
    {
      bad: zh ? '原始轨迹：把模糊需求直接抛给代理生成千行代码' : 'Raw trace: Vague one-liner prompt generating 1,000 unverified lines',
      coach: zh ? '教练哨声复盘：先把验收标准与最小可验证切片定清，人类掌舵方向。' : 'Coach whistle: Define concrete acceptance criteria and verify one slice at a time.',
    },
  ];

  function draw() {
    const cur = drills[checkIdx];
    root.innerHTML = `
      <div class="hm-scene hm-drawer-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-open-drawer is-walnut">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}
          <div class="hm-drawer-interior is-baize">
            <!-- Gleaming Brass Coach Whistle on Braided Cord -->
            <div class="hm-whistle-compartment">
              <button type="button" class="hm-brass-whistle" id="hm-blow-whistle">
                <span class="hm-whistle-lanyard" aria-hidden="true"></span>
                <span class="hm-whistle-body" aria-hidden="true"><i></i></span>
                <strong>${zh ? '吹响复盘铜哨 ↻' : 'Chirp Coach Whistle ↻'}</strong>
                <small>${zh ? `检查点 ${checkIdx + 1}/${drills.length}` : `Drill ${checkIdx + 1}/${drills.length}`}</small>
              </button>
            </div>

            <!-- Stitched Field Coach Logbook Open Inside Drawer -->
            <article class="hm-coach-logbook">
              <p class="hm-book-kicker">CLAUDE-COACH · SESSION REFLECTION LOG</p>
              <h3>${escapeHtml(catalogItem.title[lang])}</h3>
              <div class="hm-coach-pair">
                <p class="hm-trace-raw">${escapeHtml(cur.bad)}</p>
                <p class="hm-trace-fix">${escapeHtml(cur.coach)}</p>
              </div>
              <p class="hm-coach-desc">${escapeHtml(catalogItem.summary[lang])}</p>
              ${renderPrintedLinks(catalogItem, houseData, lang)}
            </article>
          </div>

          <button type="button" class="hm-drawer-front" data-hm-close>
            <span class="hm-brass-pull" aria-hidden="true"></span>
            <span>${escapeHtml(entry.returnLabel[lang])}</span>
          </button>
        </div>
      </div>
    `;

    root.querySelector('#hm-blow-whistle')?.addEventListener('click', () => {
      sound.whistleChirp();
      checkIdx = (checkIdx + 1) % drills.length;
      onTuanziSpeak(zh ? '哔——教练哨响！停下来复盘一下人机协作习惯。' : 'Tweet! Coach whistle blown—time to inspect your agent collaboration habits.');
      draw();
    });

    wireCommonControls(root, {
      ...ctx,
      onClose: () => {
        sound.drawer();
        onClose();
      },
    });
  }

  draw();
}

// 10. SWINGING STEEL LOCKER #050 WITH MECHANICAL STOPWATCH (obj-personal-benchmark)
function renderLockerStopwatch(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, sound, onClose } = ctx;
  const zh = lang === 'zh';
  let splitIdx = 0;

  const splits = [
    {
      handDeg: 48,
      time: 'SPLIT 01 · SELF-ANCHOR',
      note: zh
        ? '就像越野跑不能盲跟别人起跑配速一样：先建立属于你真实痛点与工作流的「个人评测集」，而不是只看刷榜分数。'
        : 'Like pacing a 50 km ultra against your own heart rate rather than the front pack: build a personal benchmark from your real workflows, not generic leaderboards.',
    },
    {
      handDeg: 156,
      time: 'SPLIT 02 · EDGE FAILURE',
      note: zh
        ? '把平时真正绊倒过模型的 20 个棘手案例攒成私家试金石，每次新模型发布跑一遍立见高下。'
        : 'Collect the 20 gnarly cases where models actually failed you; re-run that private test suite whenever a shiny model drops.',
    },
    {
      handDeg: 282,
      time: 'SPLIT 03 · LONG CADENCE',
      note: zh
        ? '真正重要的不是单圈冲刺，而是跨月度迭代后系统是否依旧可靠、可控、贴合你自己的判断标准。'
        : 'What counts is sustained reliability over months of real work—calibrated to your own bar for truth and craft.',
    },
  ];

  function draw() {
    const cur = splits[splitIdx];
    root.innerHTML = `
      <div class="hm-scene hm-locker-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-steel-locker is-teal">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}

          <!-- Swung-Open Louvered Steel Locker Door on Left Hinges -->
          <aside class="hm-locker-door" aria-hidden="true">
            <span class="hm-locker-plate">050</span>
            <div class="hm-locker-louvers"><i></i><i></i><i></i><i></i></div>
            <span class="hm-locker-handle"></span>
          </aside>

          <div class="hm-locker-cavity">
            <!-- Pick-Up Chrome Mechanical Split Stopwatch -->
            <div class="hm-stopwatch-bay">
              <button type="button" class="hm-stopwatch" id="hm-click-crown">
                <span class="hm-sw-ring" aria-hidden="true"></span>
                <span class="hm-sw-crown" aria-hidden="true"></span>
                <span class="hm-sw-dial">
                  <i class="hm-sw-ticks" aria-hidden="true"></i>
                  <i class="hm-sw-hand" style="--sw-deg:${cur.handDeg}deg" aria-hidden="true"></i>
                  <b>${escapeHtml(cur.time)}</b>
                </span>
                <small class="hm-sw-cue">${zh ? '按下顶部表冠记录下一段配速 ↻' : 'Press top crown plunger for next split ↻'}</small>
              </button>
            </div>

            <!-- Pinned Locker Split Card -->
            <article class="hm-locker-card">
              <p class="hm-book-kicker">LOCKER #050 · ${escapeHtml(catalogItem.dateLabel[lang])}</p>
              <h3>${escapeHtml(catalogItem.title[lang])}</h3>
              <p class="hm-locker-splitnote">${escapeHtml(cur.note)}</p>
              <p class="hm-locker-summary">${escapeHtml(catalogItem.summary[lang])}</p>
              ${renderPrintedLinks(catalogItem, houseData, lang)}
            </article>
          </div>
        </div>
      </div>
    `;

    root.querySelector('#hm-click-crown')?.addEventListener('click', () => {
      sound.lockerClank();
      splitIdx = (splitIdx + 1) % splits.length;
      draw();
    });

    wireCommonControls(root, {
      ...ctx,
      onClose: () => {
        sound.lockerClank();
        onClose();
      },
    });
  }

  draw();
}

// 11. SWINGING GYM LOCKER #070 WITH HANGING SLATE CHALKBOARD (obj-protect-brain)
function renderLockerChalkboard(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, sound, onClose } = ctx;
  const zh = lang === 'zh';
  // Map of taskIdx -> 'brain' | 'muscle'
  const choices = { 0: 'muscle', 1: 'brain', 2: 'muscle', 3: 'brain' };
  const toggled = new Set([0, 1]);

  const tasks = [
    {
      label: zh ? '样板格式清洗与日志搬运' : 'Boilerplate formatting & log plumbing',
      ideal: 'muscle',
      tagEn: 'DELEGATE TO AI MUSCLE',
      tagZh: '交给 AI 肌肉代劳',
    },
    {
      label: zh ? '定义研究核心假设与因果边界' : 'Framing core research question & causal stakes',
      ideal: 'brain',
      tagEn: 'PROTECT FOR DEEP BRAIN',
      tagZh: '留给大脑深度思考',
    },
    {
      label: zh ? '批量脚本草稿与重复语法转换' : 'Routine syntax translation & test scaffolding',
      ideal: 'muscle',
      tagEn: 'DELEGATE TO AI MUSCLE',
      tagZh: '交给 AI 肌肉代劳',
    },
    {
      label: zh ? '品味取舍、伦理判断与原创架构' : 'Taste, ethical judgment & original synthesis',
      ideal: 'brain',
      tagEn: 'PROTECT FOR DEEP BRAIN',
      tagZh: '留给大脑深度思考',
    },
  ];

  function draw() {
    root.innerHTML = `
      <div class="hm-scene hm-locker-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-steel-locker is-sage">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}

          <aside class="hm-locker-door" aria-hidden="true">
            <span class="hm-locker-plate">070</span>
            <div class="hm-locker-louvers"><i></i><i></i><i></i><i></i></div>
            <span class="hm-locker-handle"></span>
          </aside>

          <div class="hm-locker-cavity is-wide">
            <!-- Wood-Framed Hanging Gym Slate Chalkboard -->
            <div class="hm-slate-chalkboard">
              <header class="hm-chalk-head">
                <span>LOCKER #070 · BRAIN VS. MUSCLE WOD</span>
                <span>${escapeHtml(catalogItem.dateLabel[lang])}</span>
              </header>
              <h3 class="hm-chalk-title">${escapeHtml(catalogItem.title[lang])}</h3>
              <p class="hm-chalk-sub">${escapeHtml(catalogItem.summary[lang])}</p>

              <div class="hm-chalk-grid">
                ${tasks.map((t, i) => {
                  const active = toggled.has(i);
                  const isBrain = choices[i] === 'brain';
                  return `
                    <button type="button" class="hm-chalk-row${active ? ' is-chalked' : ''}${isBrain ? ' is-brain' : ' is-muscle'}" data-chalk-idx="${i}">
                      <span class="hm-chalk-check">${isBrain ? '[BRAIN]' : '[AI MUSCLE]'}</span>
                      <span class="hm-chalk-task">${escapeHtml(t.label)}</span>
                      <small>${escapeHtml(zh ? (isBrain ? '留给大脑深思' : '交给 AI 肌肉') : (isBrain ? 'Keep in own brain' : 'Offload to AI'))}</small>
                    </button>
                  `;
                }).join('')}
              </div>
              <div class="hm-chalk-ledge" aria-hidden="true"><i></i><i></i></div>

              <div class="hm-chalk-links">
                ${renderPrintedLinks(catalogItem, houseData, lang)}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-chalk-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.pageTurn();
        const i = Number(b.dataset.chalkIdx);
        toggled.add(i);
        choices[i] = choices[i] === 'brain' ? 'muscle' : 'brain';
        draw();
      });
    });

    wireCommonControls(root, {
      ...ctx,
      onClose: () => {
        sound.lockerClank();
        onClose();
      },
    });
  }

  draw();
}

// 12. 3D-FLIPPING TYVEK RACE BIBS ON AID-STATION TABLE (secret-aid-station)
function renderFlipRaceBibs(root, ctx) {
  const { entry, houseData, lang, isNewDiscovery, sound, onTuanziSpeak } = ctx;
  const zh = lang === 'zh';
  const races = houseData.races;
  let bibIdx = 0;
  let flipped = false;

  const bibNums = ['050', '070', '100', '025', '042', '030', '051', '021', '035'];

  function draw() {
    const r = races[bibIdx];
    const numStr = bibNums[bibIdx % bibNums.length];

    root.innerHTML = `
      <div class="hm-scene hm-bibs-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(entry.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-aid-tabletop">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}

          <!-- Bib Selector Tabs Along Top of Camp Table -->
          <div class="hm-bib-strip" role="group" aria-label="${zh ? '2025至2026九场真实赛事号码布' : 'All 9 real 2025–2026 race bibs'}">
            ${races.map((rc, i) => `
              <button type="button" class="hm-mini-bib${i === bibIdx ? ' is-picked' : ''}" data-bib-pick="${i}">
                #${bibNums[i % bibNums.length]} · ${escapeHtml(rc.date.slice(5))}
              </button>
            `).join('')}
          </div>

          <!-- Large Weathered Tyvek Race Bib with 4 Safety Pins — Flips 180deg in 3D! -->
          <div class="hm-bib-stage">
            <button type="button" class="hm-race-bib${flipped ? ' is-flipped' : ''}" id="hm-flip-bib">
              <span class="hm-bib-inner">
                <!-- FRONT OF RACE BIB -->
                <span class="hm-bib-face is-front">
                  <i class="hm-safety-pin tl" aria-hidden="true"></i>
                  <i class="hm-safety-pin tr" aria-hidden="true"></i>
                  <i class="hm-safety-pin bl" aria-hidden="true"></i>
                  <i class="hm-safety-pin br" aria-hidden="true"></i>

                  <span class="hm-bib-banner">${escapeHtml(r.date)} · OFFICIAL TRAIL &amp; ENDURANCE BIB</span>
                  <strong class="hm-bib-digits">${escapeHtml(numStr)}</strong>
                  <span class="hm-bib-event">${escapeHtml(r.name[lang])}</span>
                  <span class="hm-bib-dist">${escapeHtml(r.distance[lang])}</span>
                  <em class="hm-bib-cue">${zh ? '点击翻转号码布背面查看赛事故事 ↻' : 'Click race bib to flip over for race story on back ↻'}</em>
                </span>

                <!-- BACK OF RACE BIB (Handwritten Race Story + Timing Chip Strip) -->
                <span class="hm-bib-face is-back">
                  <span class="hm-timing-foam" aria-hidden="true">RFID TIMING TRANSPONDER · DO NOT FOLD</span>
                  <strong class="hm-bib-back-head">${escapeHtml(r.name[lang])} (${escapeHtml(r.distance[lang])})</strong>
                  <span class="hm-bib-handnote">
                    ${r.dnf
                      ? (zh
                        ? '赛后手记：在东北 100 的山野夜色里选择诚实退赛（DNF）——敬畏自然与身体信号，也是长距离耐力教给人的清醒一课。[待补充：煜欣的一句话现场记忆]'
                        : 'Back-of-bib note: Stepping off course for an honest DNF at Northeast 100—listening to mountain weather and body signals is part of ultra craft. [PLACEHOLDER: Yuxin’s 1-line race memory]')
                      : (zh
                        ? `赛后手记：${r.date} 站上起跑线，累计跨越 351+ 公里山野、公路与公开水域。[待补充：煜欣的完赛成绩、爬升与最难忘补给站瞬间]`
                        : `Back-of-bib note: Toed the line on ${r.date}—part of 351+ km across mountain ridges, roads, and open water in 2025–2026. [PLACEHOLDER: Yuxin’s finish split & favorite aid-station memory]`)}
                  </span>
                  ${r.linkNote ? `<small class="hm-bib-ph">${escapeHtml(r.linkNote[lang])}</small>` : ''}
                  <em class="hm-bib-cue">${zh ? '点击翻回号码布正面 ↻' : 'Click to flip back to front of bib ↻'}</em>
                </span>
              </span>
            </button>
          </div>

          <footer class="hm-aid-foot">
            <span>${zh ? `第 ${bibIdx + 1} / ${races.length} 张号码布` : `Bib ${bibIdx + 1} of ${races.length}`}</span>
            ${r.url ? `<a class="hm-ink-link is-main" href="${escapeHtml(r.url)}" target="_blank" rel="noopener">${zh ? '查看官方赛事记录 ↗' : 'Official race record ↗'}</a>` : ''}
            <button type="button" class="hm-ink-chip" id="hm-orange-bite">${zh ? '尝一片补给甜橙' : 'Grab aid-station orange slice'}</button>
          </footer>
        </div>
      </div>
    `;

    root.querySelector('#hm-flip-bib')?.addEventListener('click', () => {
      sound.pageTurn();
      flipped = !flipped;
      draw();
    });
    root.querySelectorAll('[data-bib-pick]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        bibIdx = Number(b.dataset.bibPick);
        flipped = false;
        draw();
      });
    });
    root.querySelector('#hm-orange-bite')?.addEventListener('click', () => {
      sound.waterPour();
      onTuanziSpeak(zh ? '酸甜爆汁！补给站甜橙配盐丸，还能再翻一座山头！' : 'Citrus boost! Nothing beats fresh orange slices at kilometer 40!');
    });

    wireCommonControls(root, ctx);
  }

  draw();
}

// 13. FRAMED CORK PINBOARD WITH BRASS PUSHPINS & RED YARN THREADS (obj-lit-flow)
function renderCorkPinboard(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, sound } = ctx;
  const zh = lang === 'zh';
  let activePin = 0;

  const nodes = [
    {
      pos: 'tl',
      code: 'SEED PAPER · 2019',
      title: zh ? '种子文献与核心问题锚定' : 'Seed Question & Anchor Papers',
      note: zh ? '从真实 DOI/arXiv 元数据出发建立引用树，绝不凭空捏造幻觉文献。' : 'Grounds every citation edge in verified DOI / OpenAlex / arXiv records—zero fabricated papers.',
    },
    {
      pos: 'tr',
      code: 'LINEAGE · 2021–2024',
      title: zh ? '方法分叉与争论脉络追踪' : 'Methodological Forks & Debates',
      note: zh ? '红线串起支持、修正与反驳关系，一眼看清领域分歧在哪条假设上。' : 'Red yarn threads trace where later empirical studies replicate, refine, or contest an assumption.',
    },
    {
      pos: 'bl',
      code: 'GAP SYNTHESIS · 2025',
      title: zh ? '可核查综述草稿与空白定位' : 'Auditable Synthesis & Open Gaps',
      note: zh ? '每一句综述判断都能顺着红毛线回溯到原始段落证据。' : 'Every synthesis sentence traces back along its yarn thread to inspectable source passages.',
    },
  ];

  function draw() {
    const cur = nodes[activePin];
    root.innerHTML = `
      <div class="hm-scene hm-cork-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-cork-frame">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}

          <!-- SVG Red Yarn Catenary Lines Connecting Pushpins -->
          <svg viewBox="0 0 600 280" class="hm-yarn-svg" aria-hidden="true">
            <path d="M135 66 Q 285 110 445 68" fill="none" stroke="#b63526" stroke-width="${activePin !== 2 ? '3.2' : '2'}" opacity="0.88"/>
            <path d="M135 66 Q 175 165 215 212" fill="none" stroke="#b63526" stroke-width="${activePin !== 1 ? '3.2' : '2'}" opacity="0.88"/>
            <path d="M445 68 Q 350 176 215 212" fill="none" stroke="#b63526" stroke-width="2.6" stroke-dasharray="6 4" opacity="0.78"/>
          </svg>

          <div class="hm-cork-cards">
            ${nodes.map((n, i) => `
              <button type="button" class="hm-pinned-note is-${n.pos}${i === activePin ? ' is-plucked' : ''}" data-pin-idx="${i}">
                <span class="hm-brass-pin" aria-hidden="true"></span>
                <small>${escapeHtml(n.code)}</small>
                <strong>${escapeHtml(n.title)}</strong>
              </button>
            `).join('')}

            <article class="hm-pinned-synthesis">
              <span class="hm-brass-pin is-red" aria-hidden="true"></span>
              <p class="hm-book-kicker">${escapeHtml(catalogItem.title[lang])} · ${escapeHtml(catalogItem.dateLabel[lang])}</p>
              <p class="hm-cork-detail"><strong>${escapeHtml(cur.title)}:</strong> ${escapeHtml(cur.note)}</p>
              <p class="hm-cork-sum">${escapeHtml(catalogItem.summary[lang])}</p>
              ${renderPrintedLinks(catalogItem, houseData, lang)}
            </article>
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-pin-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        activePin = Number(b.dataset.pinIdx);
        draw();
      });
    });

    wireCommonControls(root, ctx);
  }

  draw();
}

// 14. SAGE ENAMEL MAGNETIC POETRY WALL BOARD (secret-poetry-magnets)
function renderMagneticPoetryBoard(root, ctx) {
  const { entry, lang, isNewDiscovery, sound, onTuanziSpeak } = ctx;
  const zh = lang === 'zh';

  const bank = zh
    ? ['山风', '在黎明', '翻过', '田野的信', '慢一点', '听见', '星星', '落在', '孩子笔尖', '发光的', '荒原', '种一朵花']
    : ['mountain wind', 'at dawn', 'turns over', 'a quiet page', 'unhurried', 'children write', 'wildflowers', 'across', 'the wasteland', 'lantern light', 'listens', 'still'];

  let composed = zh ? ['山风', '听见', '孩子笔尖', '种一朵花'] : ['mountain wind', 'listens', 'children write', 'wildflowers'];

  function draw() {
    const remaining = bank.filter((w) => !composed.includes(w));
    root.innerHTML = `
      <div class="hm-scene hm-magnet-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(entry.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-enamel-board">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}
          <header class="hm-board-plate">
            <span>SHIGUANG RURAL CHILDREN’S POETRY · 2022–2024 VOLUNTEER TRIBUTE</span>
            <h3>${escapeHtml(entry.title[lang])}</h3>
          </header>

          <!-- Magnetic Composition Rails (Tap placed tile to lift back off) -->
          <div class="hm-poem-rails" aria-label="${zh ? '正在拼贴的诗行（点击磁贴可取下）' : 'Composed poem line (tap tile to remove)'}">
            ${composed.length ? composed.map((w, i) => `
              <button type="button" class="hm-word-magnet is-placed" style="--tilt:${((i % 3) - 1) * 1.4}deg" data-unplace="${escapeHtml(w)}">
                ${escapeHtml(w)}
              </button>
            `).join('') : `<span class="hm-rail-empty">${zh ? '点击下方词句磁贴吸附成诗…' : 'Tap magnetic word tiles below to snap a verse onto the steel board…'}</span>`}
          </div>

          <!-- Scattered Ivory Word-Tile Magnets -->
          <div class="hm-magnet-pool">
            ${remaining.map((w, i) => `
              <button type="button" class="hm-word-magnet" style="--tilt:${((i % 5) - 2) * 1.3}deg" data-place="${escapeHtml(w)}">
                ${escapeHtml(w)}
              </button>
            `).join('')}
          </div>

          <footer class="hm-magnet-foot">
            <p>${zh ? '致敬煜欣 2022–2024 在「是光诗歌」陪伴乡村孩子写诗的志愿时光。' : 'Honoring Yuxin’s 2022–2024 volunteer product years supporting rural children’s poetry at Shiguang Poetry.'}</p>
            <div class="hm-magnet-btns">
              <button type="button" class="hm-ink-chip" id="hm-poem-shuffle">${zh ? '随机换一首小诗' : 'Shuffle verse'}</button>
              <button type="button" class="hm-ink-chip" id="hm-poem-clear">${zh ? '清空磁吸行' : 'Clear rail'}</button>
            </div>
          </footer>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-place]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        composed.push(b.dataset.place);
        draw();
      });
    });
    root.querySelectorAll('[data-unplace]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        composed = composed.filter((x) => x !== b.dataset.unplace);
        draw();
      });
    });
    root.querySelector('#hm-poem-clear')?.addEventListener('click', () => {
      sound.click();
      composed = [];
      draw();
    });
    root.querySelector('#hm-poem-shuffle')?.addEventListener('click', () => {
      sound.secret();
      const shuffled = [...bank].sort(() => Math.random() - 0.5);
      composed = shuffled.slice(0, 4);
      onTuanziSpeak(zh ? `新拼好的磁贴小诗：「${composed.join(' ')}」` : `Fresh magnet verse: “${composed.join(' ')}”`);
      draw();
    });

    wireCommonControls(root, ctx);
  }

  draw();
}

// 15. FRAMED MOUNTAIN CONTOUR TRAIL MAP WITH 9 GOLD SUMMIT PINS (secret-trail-map)
function renderContourTrailMap(root, ctx) {
  const { entry, houseData, lang, isNewDiscovery, sound } = ctx;
  const zh = lang === 'zh';
  const races = houseData.races;
  let pinIdx = 0;

  // Coordinates (% across framed contour canvas) for all 9 real 2025-2026 races
  const coords = [
    [76, 32], [54, 62], [82, 22], [63, 40], [68, 48],
    [48, 52], [72, 66], [58, 30], [42, 42],
  ];

  function draw() {
    const cur = races[pinIdx];
    const totalKm = races.reduce((s, r) => s + (r.km || 0), 0);

    root.innerHTML = `
      <div class="hm-scene hm-map-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(entry.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-contour-frame">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}

          <div class="hm-topo-canvas">
            <!-- Topographic Elevation Contour Lines & Ridge Path SVG -->
            <svg viewBox="0 0 640 270" class="hm-topo-svg" aria-hidden="true">
              <ellipse cx="220" cy="145" rx="185" ry="96" fill="none" stroke="#b99c74" stroke-width="1.2"/>
              <ellipse cx="225" cy="142" rx="135" ry="68" fill="none" stroke="#b99c74" stroke-width="1.2"/>
              <ellipse cx="230" cy="140" rx="82" ry="39" fill="none" stroke="#b99c74" stroke-width="1.3"/>
              <ellipse cx="455" cy="118" rx="150" ry="84" fill="none" stroke="#b99c74" stroke-width="1.2"/>
              <ellipse cx="458" cy="116" rx="98" ry="52" fill="none" stroke="#b99c74" stroke-width="1.3"/>
              <ellipse cx="462" cy="114" rx="48" ry="25" fill="none" stroke="#b99c74" stroke-width="1.4"/>
              <path d="M268 158 L312 118 L345 148 L398 92 L456 124 L524 62" fill="none" stroke="#8c3f26" stroke-width="2" stroke-dasharray="5 4"/>
              <!-- Compass Rose -->
              <g transform="translate(56,52)" stroke="#5c422c" fill="none">
                <circle r="20" stroke-width="1.2"/>
                <path d="M0 -24 L5 0 L0 24 L-5 0 Z" fill="#8c3f26" stroke="none"/>
                <path d="M-24 0 L24 0" stroke-width="1.1"/>
              </g>
            </svg>

            <!-- 9 Interactive Gold Summit Pins -->
            ${races.map((rc, i) => {
              const [lx, ty] = coords[i % coords.length];
              return `
                <button type="button" class="hm-summit-pin${i === pinIdx ? ' is-selected' : ''}"
                  style="left:${lx}%;top:${ty}%" data-map-pin="${i}"
                  title="${escapeHtml(rc.name[lang])} (${escapeHtml(rc.distance[lang])})">
                  <span class="hm-pin-head" aria-hidden="true"></span>
                  <span class="hm-pin-num">${i + 1}</span>
                  <span class="lab-sr-only">: ${escapeHtml(rc.name[lang])} (${escapeHtml(rc.distance[lang])})</span>
                </button>
              `;
            }).join('')}

            <div class="hm-map-cartouche">
              <span>2025–2026 ENDURANCE LOG</span>
              <strong>${totalKm}+ KM · ${races.length} COURSES</strong>
            </div>
          </div>

          <!-- Tied Surveyor Tag at Bottom Edge of Map Frame -->
          <footer class="hm-surveyor-tag">
            <div>
              <p class="hm-book-kicker">PIN #0${pinIdx + 1} · ${escapeHtml(cur.date)} · ${escapeHtml(cur.distance[lang])}</p>
              <h3>${escapeHtml(cur.name[lang])}</h3>
            </div>
            <div class="hm-surveyor-actions">
              ${cur.url ? `<a class="hm-ink-link is-main" href="${escapeHtml(cur.url)}" target="_blank" rel="noopener">${zh ? '赛事轨迹/记录 ↗' : 'Course record ↗'}</a>` : `<span class="hm-map-ph">${escapeHtml(cur.linkNote?.[lang] || '')}</span>`}
              <button type="button" class="hm-ink-chip" id="hm-next-peak">${zh ? '下一枚山峰金钉 →' : 'Next summit pin →'}</button>
            </div>
          </footer>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-map-pin]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        pinIdx = Number(b.dataset.mapPin);
        draw();
      });
    });
    root.querySelector('#hm-next-peak')?.addEventListener('click', () => {
      sound.click();
      pinIdx = (pinIdx + 1) % races.length;
      draw();
    });

    wireCommonControls(root, ctx);
  }

  draw();
}

// 16. UNCORKED GLASS BELL-JAR TERRARIUM & TILTING BRASS WATERING CAN (obj-garden-wasteland)
function renderBellJarTerrarium(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, sound, onTuanziSpeak } = ctx;
  const zh = lang === 'zh';
  let stage = 1; // 0..3
  let pouring = false;

  const lines = [
    zh ? '第 1 阶 · 破土：在算法喂养的荒原里，先圈出一小块属于自己的湿润土壤。' : 'Stage I · Sprout: Carve out one quiet patch of living soil beside algorithmic feeds.',
    zh ? '第 2 阶 · 抽枝：个人网站不必是一份紧绷的简历，它可以允许好奇心自由分岔。' : 'Stage II · Stem: A personal site need not act like an anxious CV—it can branch with curiosity.',
    zh ? '第 3 阶 · 结蕾：把未完成的思考、跑过的山路与小工具都种在同一座花园里。' : 'Stage III · Bud: Plant half-finished notes, mountain trails, and small tools in one shared garden.',
    zh ? '第 4 阶 · 盛放：当路过的人推门进来能会心一笑，这片花园就已经活过来了。' : 'Stage IV · Full Bloom: When a visitor steps inside and lingers in wonder, the garden is alive.',
  ];

  function plantSvg(st) {
    return `
      <svg viewBox="0 0 180 175" class="hm-terrarium-svg" aria-hidden="true">
        <!-- Moss Mound & Pebbles -->
        <ellipse cx="90" cy="152" rx="64" ry="14" fill="#5e8c61"/>
        <ellipse cx="64" cy="154" rx="11" ry="5" fill="#9c8d7a"/>
        <ellipse cx="118" cy="156" rx="9" ry="4.5" fill="#8b7d6b"/>
        <!-- Growing Botanical Stem -->
        <path d="M90 150 Q 86 ${130 - st * 18} 92 ${118 - st * 26}" fill="none" stroke="#356844" stroke-width="4" stroke-linecap="round"/>
        <path d="M89 132 Q 66 122 64 108 Q 80 112 89 126" fill="#6aa36f" stroke="#2b1d14" stroke-width="1.4"/>
        ${st >= 1 ? `<path d="M91 114 Q 116 102 118 88 Q 100 92 91 108" fill="#79b473" stroke="#2b1d14" stroke-width="1.4"/>` : ''}
        ${st >= 2 ? `<path d="M90 92 Q 64 80 66 64 Q 84 70 90 86" fill="#6aa36f" stroke="#2b1d14" stroke-width="1.4"/>` : ''}
        ${st >= 2 && st < 3 ? `<circle cx="92" cy="54" r="10" fill="#e69f5c" stroke="#2b1d14" stroke-width="1.6"/>` : ''}
        ${st >= 3 ? `
          <g transform="translate(92,44)">
            <circle cx="0" cy="-13" r="10" fill="#eb8258" stroke="#2b1d14" stroke-width="1.4"/>
            <circle cx="13" cy="-3" r="10" fill="#f2a663" stroke="#2b1d14" stroke-width="1.4"/>
            <circle cx="8" cy="11" r="10" fill="#eb8258" stroke="#2b1d14" stroke-width="1.4"/>
            <circle cx="-8" cy="11" r="10" fill="#f2a663" stroke="#2b1d14" stroke-width="1.4"/>
            <circle cx="-13" cy="-3" r="10" fill="#eb8258" stroke="#2b1d14" stroke-width="1.4"/>
            <circle cx="0" cy="0" r="7" fill="#ffd972" stroke="#2b1d14" stroke-width="1.4"/>
          </g>
        ` : ''}
        ${pouring ? `
          <circle cx="86" cy="24" r="3" fill="#6ab0c9"/>
          <circle cx="96" cy="36" r="3" fill="#6ab0c9"/>
          <circle cx="90" cy="50" r="2.6" fill="#6ab0c9"/>
        ` : ''}
      </svg>
    `;
  }

  function draw() {
    root.innerHTML = `
      <div class="hm-scene hm-terrarium-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-terrarium-bench">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}

          <!-- Uncorked Hand-Blown Glass Bell Jar + Cork Stopper + Brass Watering Can -->
          <div class="hm-belljar-stage">
            <div class="hm-glass-dome">
              <div class="hm-dome-glint" aria-hidden="true"></div>
              ${plantSvg(stage)}
            </div>
            <div class="hm-walnut-base">
              <span class="hm-cork-stopper" aria-hidden="true"></span>
            </div>

            <button type="button" class="hm-watering-can${pouring ? ' is-pouring' : ''}" id="hm-pour-water">
              <span class="hm-can-spout" aria-hidden="true"></span>
              <span>${stage < 3 ? (zh ? '倾斜黄铜水壶浇水 →' : 'Tilt brass can to water →') : (zh ? '再浇一滴露水 ↻' : 'Sprinkle fresh dew ↻')}</span>
            </button>
          </div>

          <!-- Botanical Copper-Wired Paper Specimen Tag -->
          <article class="hm-botanical-tag">
            <p class="hm-book-kicker">BOTANICAL SPECIMEN · ${escapeHtml(catalogItem.dateLabel[lang])}</p>
            <h3>${escapeHtml(catalogItem.title[lang])}</h3>
            <blockquote class="hm-letter-quote">${escapeHtml(lines[stage])}</blockquote>
            <p class="hm-letter-body">${escapeHtml(catalogItem.summary[lang])}</p>
            ${renderPrintedLinks(catalogItem, houseData, lang)}
          </article>
        </div>
      </div>
    `;

    root.querySelector('#hm-pour-water')?.addEventListener('click', () => {
      sound.waterPour();
      pouring = true;
      stage = (stage + 1) % 4;
      if (stage === 3) {
        onTuanziSpeak(zh ? '哇！微景观玻璃罐里的花完全盛开啦！' : 'Look! The Wasteland Garden flower just opened in full bloom!');
      }
      draw();
      setTimeout(() => {
        pouring = false;
        const can = root.querySelector('#hm-pour-water');
        can?.classList.remove('is-pouring');
      }, 360);
    });

    wireCommonControls(root, ctx);
  }

  draw();
}

// 17. STEAMING TERRACOTTA TEA MUG & BRASS CASEMENT WINDOW LATCHES (secret-desk-tea)
function renderSteamingTeaWindow(root, ctx) {
  const { entry, lang, isNewDiscovery, currentMood, sound, onMoodChange } = ctx;
  const zh = lang === 'zh';
  let activeMood = currentMood || document.body.dataset.houseMood || 'sunlit';
  let sips = 0;

  const moods = [
    { id: 'sunlit', icon: 'sun', label: zh ? '晴光午后' : 'Sunlit Noon', sky: 'linear-gradient(180deg,#cfe8f7,#f7ebd2)' },
    { id: 'dusk', icon: 'sun', label: zh ? '橘粉黄昏' : 'Golden Dusk', sky: 'linear-gradient(180deg,#c96c52,#f4c284)' },
    { id: 'rainy', icon: 'rain', label: zh ? '听雨敲窗' : 'Rain on Glass', sky: 'linear-gradient(180deg,#546e7d,#96adb8)' },
    { id: 'lamp', icon: 'lamp', label: zh ? '深夜台灯' : 'Midnight Lamp', sky: 'linear-gradient(180deg,#182236,#2e3b55)' },
  ];

  function draw() {
    const curSky = moods.find((m) => m.id === activeMood)?.sky || moods[0].sky;
    root.innerHTML = `
      <div class="hm-scene hm-tea-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(entry.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-windowsill">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}

          <!-- Casement Window Frame Showing Live Sky & Brass Weather Latch Cords -->
          <div class="hm-casement-pane" style="background:${curSky}">
            <div class="hm-window-mullion" aria-hidden="true"></div>
            <div class="hm-latch-row" role="group" aria-label="${zh ? '拨动黄铜窗扣切换全屋天气与光线' : 'Pull brass window latches to change house lighting'}">
              ${moods.map((m) => `
                <button type="button" class="hm-brass-latch${m.id === activeMood ? ' is-latched' : ''}" data-sill-mood="${m.id}">
                  ${houseIcon(m.icon)}
                  <span>${escapeHtml(m.label)}</span>
                </button>
              `).join('')}
            </div>
          </div>

          <!-- Cedar Sill Ledge with Uncovered Steaming Terracotta Mug & Cork Coaster -->
          <div class="hm-sill-ledge">
            <button type="button" class="hm-terracotta-mug" id="hm-sip-tea">
              <span class="hm-steam-wisps" aria-hidden="true"><i></i><i></i><i></i></span>
              <span class="hm-mug-rim"><i class="hm-tea-amber"></i></span>
              <span class="hm-mug-body"></span>
              <span class="hm-mug-ear" aria-hidden="true"></span>
              <small class="hm-sip-label">${zh ? `轻抿一口热茶（已品 ${sips} 口）` : `Take a warm sip (${sips})`}</small>
            </button>

            <article class="hm-coaster-note">
              <p class="hm-book-kicker">${zh ? '软木杯垫手记 · 窗边书桌' : 'CORK COASTER NOTE · STUDY SILL'}</p>
              <h3>${escapeHtml(entry.title[lang])}</h3>
              <p>${zh
                ? '拨动上方四枚黄铜窗扣，整座 3D 小屋的天色、雨丝与台灯光晕都会随之实时变换。'
                : 'Pull any of the four brass window latches above to shift the entire 3D house between sunlit noon, dusk, rain streaks, and warm night lamps.'}</p>
              <p class="hm-coaster-ph">${zh
                ? '[待补充个人素材]：等待煜欣填入真实书桌上的 3–5 件常驻小物（平时喝什么茶/咖啡、机械键盘、耳机或桌角玩偶）。'
                : '[PLACEHOLDER · Real Desk Items]: Reserved for Yuxin’s actual 3–5 desk companions (favorite tea/coffee mug, keyboard, headphones, or desk figurine).'}</p>
            </article>
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-sill-mood]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        activeMood = b.dataset.sillMood;
        onMoodChange?.(activeMood);
        draw();
      });
    });

    root.querySelector('#hm-sip-tea')?.addEventListener('click', () => {
      sound.waterPour();
      sips += 1;
      draw();
    });

    wireCommonControls(root, ctx);
  }

  draw();
}

// 18. KINETIC SUSPENDED BRASS NETWORK MOBILE (obj-friends-polarization)
function renderKineticBrassMobile(root, ctx) {
  const { entry, catalogItem, houseData, lang, isNewDiscovery, sound } = ctx;
  const zh = lang === 'zh';
  let hubMode = true; // true = Friendship-Paradox Hub Feed, false = Random Friend Baseline
  let swingTick = 0;

  function draw() {
    const tilt = hubMode ? -11 : 2;
    root.innerHTML = `
      <div class="hm-scene hm-mobile-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-mobile-rig">
          ${renderDiscoveryStampBadge(isNewDiscovery, lang)}

          <!-- Pluckable Suspended Brass Wire & Sphere Mobile -->
          <div class="hm-mobile-sculpture${swingTick % 2 === 1 ? ' is-swinging' : ''}" id="hm-pluck-mobile">
            <svg viewBox="0 0 560 190" class="hm-mobile-svg" aria-hidden="true">
              <line x1="280" y1="0" x2="280" y2="34" stroke="#6f5129" stroke-width="2.5"/>
              <g transform="rotate(${tilt} 280 34)">
                <path d="M108 58 Q 280 22 452 58" fill="none" stroke="#8d6630" stroke-width="3.2"/>
                <!-- Central High-Degree Hub Sphere -->
                <line x1="280" y1="34" x2="280" y2="88" stroke="#6f5129" stroke-width="2"/>
                <circle cx="280" cy="106" r="${hubMode ? 24 : 15}" fill="${hubMode ? '#b8432a' : '#7b8f7a'}" stroke="#2b1d14" stroke-width="2"/>
                <!-- Left Cluster Spheres -->
                <line x1="108" y1="58" x2="108" y2="96" stroke="#6f5129" stroke-width="1.8"/>
                <path d="M62 112 L154 112" stroke="#8d6630" stroke-width="2.4"/>
                <circle cx="62" cy="134" r="14" fill="${hubMode ? '#c85538' : '#d2a259'}" stroke="#2b1d14" stroke-width="1.8"/>
                <circle cx="154" cy="134" r="12" fill="${hubMode ? '#c85538' : '#658c8a'}" stroke="#2b1d14" stroke-width="1.8"/>
                <!-- Right Cluster Spheres -->
                <line x1="452" y1="58" x2="452" y2="96" stroke="#6f5129" stroke-width="1.8"/>
                <path d="M406 112 L498 112" stroke="#8d6630" stroke-width="2.4"/>
                <circle cx="406" cy="134" r="12" fill="${hubMode ? '#1e5b68' : '#c77f58'}" stroke="#2b1d14" stroke-width="1.8"/>
                <circle cx="498" cy="134" r="14" fill="${hubMode ? '#1e5b68' : '#7a9e7e'}" stroke="#2b1d14" stroke-width="1.8"/>
              </g>
            </svg>

            <div class="hm-mobile-toggles" role="group" aria-label="${zh ? '拨动悬饰切换社交网络拓扑' : 'Toggle social network topology'}">
              <button type="button" class="hm-ink-chip${hubMode ? ' is-solid' : ''}" data-mob-mode="hub">
                ${zh ? '友谊悖论 · 高连接中心节点主导' : 'Friendship Paradox · Hub-Dominated'}
              </button>
              <button type="button" class="hm-ink-chip${!hubMode ? ' is-solid' : ''}" data-mob-mode="rand">
                ${zh ? '随机抽样朋友基线' : 'Random-Friend Baseline'}
              </button>
            </div>
          </div>

          <!-- Hanging Engraved Brass Maker's Plaque -->
          <article class="hm-brass-plaque">
            <p class="hm-book-kicker">${escapeHtml(catalogItem.dateLabel[lang])} · ${escapeHtml(catalogItem.langBadge[lang])}</p>
            <h3>${escapeHtml(catalogItem.title[lang])}</h3>
            <p class="hm-plaque-obs">
              ${hubMode
                ? (zh
                  ? '当前悬饰配重（中心节点放大）：因为「你的朋友平均比你拥有更多朋友」，高活跃枢纽节点在信息流中被系统性放大，拉大感知极化。'
                  : 'Hub weight engaged: Because “your friends have more friends than you do,” hyper-active hubs dominate local feeds and amplify perceived polarization.')
                : (zh
                  ? '当前悬饰配重（均匀基线）：当抽离高连接枢纽的过度曝光后，个体真实态度分布远比信息流呈现的更温和多元。'
                  : 'Baseline balanced: Without hub over-representation, underlying peer attitudes remain noticeably less polarized than social feeds suggest.')}
            </p>
            <p class="hm-plaque-sum">${escapeHtml(catalogItem.summary[lang])}</p>
            ${renderPrintedLinks(catalogItem, houseData, lang)}
          </article>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-mob-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.timeShift();
        hubMode = b.dataset.mobMode === 'hub';
        swingTick += 1;
        draw();
      });
    });

    wireCommonControls(root, ctx);
  }

  draw();
}
