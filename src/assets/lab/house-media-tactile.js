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
      head: zh ? '第一版 · 08:00 UTC 研究与实验室博客' : 'COL I · 08:00 UTC Lab & Research Blogs',
      lead: zh
        ? '来自 sources.json 的定时抓取源：OpenAI News、Google Research Blog、Anthropic Research，每天清晨自动聚合一手技术发布。'
        : 'Automated dawn ingest across sources.json feeds—OpenAI News, Google Research Blog, and Anthropic Research.',
    },
    {
      head: zh ? '第二版 · arXiv cs.CL 与 HF 每日论文' : 'COL II · arXiv cs.CL & HF Daily Papers',
      lead: zh
        ? '按日归档至 content/items/YYYY-MM-DD.json，将计算语言学、LLM 与 Agent 新论文提炼为中英双语主题叙事。'
        : 'Archives daily papers into content/items/YYYY-MM-DD.json and synthesizes bilingual thematic briefs across LLM and Agent preprints.',
    },
    {
      head: zh ? '第三版 · 单向静态发布 (main → gh-pages)' : 'COL III · One-Way Static SSG (main → gh-pages)',
      lead: zh
        ? '由 daily-ingest.yml 驱动 Next.js 静态导出至 gh-pages，带日历回溯与分类筛选，无运行时数据库与后端负担。'
        : 'Driven by daily-ingest.yml into a zero-DB Next.js static export on gh-pages with calendar date navigation and source filters.',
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
      ? '三地九议题对照：并置美国（ANES 调查 × US Twitter）、英国（EVS × GB Twitter）与中国（WVS × 微博）九类政策意见，比较代表性调查与社交媒体话语的组织结构。'
      : '3-region × 9-topic matrix: Contrasts US (ANES × US Twitter), Great Britain (EVS × GB Twitter), and China (WVS × Weibo) across nine policy domains.',
    us: zh
      ? '调查与社媒有效维度（PR / eRank / srank）：各国在代表性调查中的两两相关矩阵与有效维度差异显著（配 Bootstrap 区间与随机打乱基线），但在社交媒体上却呈现更高相似性。'
      : 'Effective dimensionality (PR / eRank / srank): Representative national surveys exhibit distinct correlation matrices and effective ranks (tested against bootstrap & shuffle baselines), yet align much more closely on social media.',
    cn: zh
      ? '语义相似度校准（Fig 2G）：结合 TF-IDF 议题关键词与 OpenAI Embedding 语义距离，检验议题间相关有多少来自话题本身的语义邻近，有多少来自真实的跨社会态度耦合。'
      : 'Semantic adjustment (Fig 2G): Uses TF-IDF topic keywords and OpenAI embeddings alongside BERT/LLM stance pipelines to separate topic-word similarity from structural opinion coupling.',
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
                <button type="button" class="hm-ink-chip${society === 'compare' ? ' is-solid' : ''}" data-soc="compare">${zh ? '美/英/中九议题' : 'US · GB · CN (9 Topics)'}</button>
                <button type="button" class="hm-ink-chip${society === 'us' ? ' is-solid' : ''}" data-soc="us">${zh ? '有效维度 eRank' : 'Survey vs. Social eRank'}</button>
                <button type="button" class="hm-ink-chip${society === 'cn' ? ' is-solid' : ''}" data-soc="cn">${zh ? '语义相似度校准' : 'Semantic Adjustment'}</button>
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
    zh ? '校对栏 01 · 区分三类审阅对象：证据充分的「问题」、值得追问的「线索」与 QOC「关键决策」' : 'Margin 01 · Separate fixable defects, open inquiry clues, and QOC design decisions',
    zh ? '校对栏 02 · 新上下文锚点复核：核对原文证据摘录，防止批评模型捏造缺陷（受 Freedman 启发）' : 'Margin 02 · Fresh-context verifier checks text anchors & quotes so AI critics do not fabricate flaws',
    zh ? '校对栏 03 · review-learn 规则沉淀：将人工接受/驳回转化为后续审阅准则，应对 EvalGen 标准漂移' : 'Margin 03 · review-learn distills accepted/rejected human feedback into explicit future review rules',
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
      tab: zh ? '直接生成基线' : 'Direct Generation',
      finding: zh
        ? '在 SSDataBench (GSS 2018) 基准上，直接让指令微调模型逐条生成受访者回答，往往显著压缩真实人群的意见多样性。'
        : 'On SSDataBench’s GSS 2018 track, asking an instruction-tuned LLM to directly generate respondent answers compresses real population variation.',
    },
    {
      tab: zh ? '陈述分布 S0–S7' : 'Stated Distributions',
      finding: zh
        ? '模型内部了解的群体分布往往多于单次采样所展现的内容：改用陈述分布读取（S0–S7），全程不使用任何人类样本训练。'
        : 'Models often know population distributions far better than they sample from them—probed via S0–S7 stated-distribution readouts with zero human data.',
    },
    {
      tab: zh ? '候选评审读取' : 'Judge Candidates',
      finding: zh
        ? '在 500 行开发集与预注册提示词（PROMPT-WORDINGS.md）上检验：以评审/判别方式读取模型群体知识，能否优于同模型的直接生成。'
        : 'Tests across 500 dev rows & pre-registered wordings whether reading out knowledge via candidate judgment beats direct generation on official GSS 2018 scoring.',
    },
  ];

  function draw() {
    root.innerHTML = `
      <div class="hm-scene hm-clipboard-scene">
        <h2 id="house-panel-title" class="lab-sr-only">${escapeHtml(catalogItem.title[lang])}</h2>
        ${renderTabletopControls(entry, lang)}

        <div class="hm-walnut-clipboard">
          <div class="hm-brass-clip" aria-hidden="true"><span>SSDATABENCH · GSS 2018</span></div>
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
              <button type="button" class="hm-wood-stamp" data-stamp-hit="ZERO HUMAN DATA · GSS 2018">
                <span class="hm-stamp-knob" aria-hidden="true"></span>
                <span>${zh ? '按下木柄红胶章：零人类数据 · 预注册实验' : 'Press Wooden Stamp: ZERO HUMAN DATA'}</span>
              </button>
              ${stampedVerdict ? `
                <div class="hm-inked-impression" role="status">
                  <span>${zh ? '实验设计章 · ZERO HUMAN DATA (GSS 2018)' : escapeHtml(stampedVerdict)}</span>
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
      onTuanziSpeak(zh ? '咔哒盖章！在 GSS 2018 上零人类数据对比“评审读取”与“直接生成”！' : 'Stamped in cinnabar ink: comparing judge readout vs. generation on GSS 2018 with zero human data!');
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
      label: zh ? '招聘周期砝码' : 'Hiring Cycle (Revelio)',
      note: zh ? 'Revelio 美国计算机月均招聘从 2022 年 130.75 万降至 2024 年 54.65 万，2025 年回升至 87.48 万；占全部招聘月均份额仍从 9.30% 降至 5.35%。' : 'US monthly computer postings fell from 1.308M (2022) to 546.5k (2024) and rebounded to 874.8k (2025), while share of all postings shifted from 9.30% to 5.35%.',
    },
    {
      gram: '75g',
      label: zh ? '结构与入口砝码' : 'Entry-Level Starts (-52.5%)',
      note: zh ? 'AI 方向份额上升、前端与移动端收缩；固定企业—职业样本中，2022–2024 软件早期职业者外部入职记录下降 52.5%（较长经历者下降 42.6%）。' : 'AI roles grew while frontend/mobile shrank; in fixed firm-occupation samples (2022–2024), early-career software starts fell 52.5% vs. 42.6% for experienced workers.',
    },
    {
      gram: '90g',
      label: zh ? '因果边界砝码' : 'Pre-ChatGPT & Exposure Check',
      note: zh ? '跨职业比较中，早期组相对经验组的额外下降在较低 AI 暴露职业反而更大，且分化早于 ChatGPT 推出——必须把需求重组与 AI 独立因果区分开。' : 'Across occupations, extra early-career declines were larger in lower AI-exposure work and began pre-ChatGPT—separating market restructuring from simple AI-replacement claims.',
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
      span: '2022 · 高教评论',
      title: zh ? '《推进学科-专业二元治理体系改革》(高等教育评论 2022)' : 'Discipline–Major Dual Governance Reform (Higher Ed Review 2022)',
      detail: zh
        ? '阎琨、江宇辉、吴菡、张雨颀、侯煜欣：辨析高校学科建设与专业建设的内在逻辑及辩证关系，探讨培养层次与双元治理改革路径。'
        : 'Yan, Jiang, Wu, Zhang, & Hou (2022): Analyzes the internal logics of academic disciplines vs. degree programs in university governance reform.',
    },
    {
      span: '2010–2021 · 12,356 篇',
      title: zh ? '《我国教育强国战略的政策扩散研究》(清华大学教育研究 2022)' : 'Education Strategy Diffusion · 12,356 Documents (Tsinghua J. Ed. 2022)',
      detail: zh
        ? '阎琨、侯煜欣：基于 2010–2021 年中央及地方 12,356 件教育强国政策文献构建参照网络，从强度、广度、速度、方向四维量化府际扩散。'
        : 'Yan & Hou (2022): Bibliometric reference networks across 12,356 central and local policy documents (2010–2021) measuring intensity, breadth, speed, and direction.',
    },
    {
      span: '2002–2021 · 2,163 篇',
      title: zh ? '《人才强国战略的政策扩散与发展》(国家教育行政学院学报 2023)' : 'Talent Strategy Diffusion · 2,163 Documents (JNAEA 2023)',
      detail: zh
        ? '阎琨、侯煜欣：追踪二十年 2,163 件人才政策文本，发现三级机构参照结构；规划类政策扩散强度跨越整个有效期，而意见/决定类仅持续 4–7 年。'
        : 'Yan & Hou (2023): Maps 2,163 talent-policy texts over 20 years—identifying a three-tier agency network where planning docs diffuse far longer than 4–7 year opinions.',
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
      word: '飲む (のむ · nomu)',
      context: '毎朝、家の近くの店でコーヒーを飲む。(lib/content/ja.ts)',
      meaning: zh
        ? '动词「喝」（声调 1）· 仓库口诀：“nomu 听着像‘糯米’：喝一碗糯米酒”'
        : 'Verb “to drink” (pitch 1) · Lingloom mnemonic: “nomu sounds like ‘no more’ — said after you drink too much”',
      fsrs: 'ts-fsrs · R1/R2/R3/K/G/E · ja.ts',
    },
    {
      tab: 'ES · Español',
      word: 'gustar',
      context: 'Cada mañana me gusta mucho el café. (lib/content/es.ts)',
      meaning: zh
        ? '动词「让…喜欢」· 仓库口诀：“gustar 像‘够斯塔’：够味儿，我喜欢”'
        : 'Verb “to please / to like” · Lingloom mnemonic: “Think ‘gusto’: it gives me gusto → I like it”',
      fsrs: 'ts-fsrs · R1/R2/R3/K/G/E · es.ts',
    },
    {
      tab: 'FR · Français',
      word: 'commander',
      context: 'Le matin, j’adore commander un café et du pain. (lib/content/fr.ts)',
      meaning: zh
        ? '动词「点（菜），订购」· 迁移提醒：“不是英语 command（命令）；在餐厅点东西就用它。”'
        : 'Verb “to order” · False-friend note: “Not English ‘to command’ — what you say when ordering food.”',
      fsrs: 'ts-fsrs · R1/R2/R3/K/G/E · fr.ts',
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
      word: 'sheep · /ʃiːp/',
      src: 'tb1-g3a-u1 · Unit 1 On the Farm',
      gloss: zh
        ? '自然拼读块：[sh] 辅音二合字母 + [ee] 元音组合 + [p] → n. 绵羊（掌握 → 沉睡 → 唤醒）'
        : 'Phonics blocks: [sh] consonant digraph + [ee] vowel team + [p] → n. sheep (mastered → sleeping → awakened)',
    },
    {
      word: 'ship · /ʃɪp/',
      src: 'tb1-g3a-u1 · Unit 1 On the Farm',
      gloss: zh
        ? '自然拼读块：[sh] /ʃ/ + [i] 短元音 /ɪ/ + [p] /p/ → n. 船（与 sheep 长短元音最小对立）'
        : 'Phonics blocks: [sh] /ʃ/ + short vowel [i] /ɪ/ + [p] /p/ → n. ship (paired against /iː/ in sheep)',
    },
    {
      word: 'cats · /kæts/',
      src: 'tb1-g3a-u1 · Unit 1 On the Farm',
      gloss: zh
        ? '自然拼读块：[c] + [a] + [t] + [s] → n. 猫（复数）；配套单元圈词跟读、听写与教师看板'
        : 'Phonics blocks: [c] + [a] + [t] + [s] → n. cats (plural); paired with unit passage circling, dictation & teacher view',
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
      bad: zh ? '/insights 线索 01：每次拆大功能都在聊天里重讲一遍 git worktree 与约束规则' : '/insights clue 01: Re-explaining git worktree splits & constraints in chat every project',
      coach: zh ? '/coach 落地（operationalization）：生成固化约束的 worktree 拆分自定义命令，不再止步于看报告截图。' : '/coach action: Operationalize into a reusable worktree-split command with baked-in repo constraints.',
    },
    {
      bad: zh ? '/insights 线索 02：反复口头交代同一套详细 spec 结构，读完最佳实践仍路径依赖' : '/insights clue 02: Repeating the same spec template structure by hand across sessions',
      coach: zh ? '/coach 落地：由 skill-creator 抽成专用 spec skill，并写入本地已安装与采纳/拒绝历史避免重复打扰。' : '/coach action: Extract a dedicated spec skill and log accept/reject history locally so rejected tips are not spammed.',
    },
    {
      bad: zh ? '/insights 线索 03：直接调陌生外部 API 或 SDK，因缺少参考示例反复纠偏' : '/insights clue 03: Calling unfamiliar external APIs/SDKs without reference docs causes retry loops',
      coach: zh ? '/coach 落地：在开发工作流中加入前置约定——涉及外部接口前先附上官方 SDK 文档与最小 demo。' : '/coach action: Add a workflow preflight rule requiring SDK docs and a minimal demo before external API coding.',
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
      time: 'KIT · YAML + EXAM.MD',
      note: zh
        ? 'Personal AI Scorer Kit：招人读论文不能只看他“画鹈鹕骑自行车”好不好。从个人历史与访谈提取题目与使用频率权重，导出不含参考答案的 EXAM.md 与统一 context pack。'
        : 'Personal AI Scorer Kit: You wouldn’t hire a paper reader based on drawing a pelican on a bicycle. Builds a weighted YAML kit from your real usage history and exports answer-free EXAM.md.',
    },
    {
      handDeg: 156,
      time: 'RECIPE · READ & IDEATE',
      note: zh
        ? 'Measurement recipes：论文阅读核查关键论点覆盖与原文证据支持；头脑风暴拆开新颖度、多样性与有用性，并将“事实正确性”与“个人风格偏好”严格分开记录。'
        : 'Measurement recipes: Paper-reading checks key-claim coverage and textual evidence; brainstorming separates novelty, diversity, and usefulness—keeping factual accuracy distinct from style taste.',
    },
    {
      handDeg: 282,
      time: '3x RUN · JUDGE AUDIT',
      note: zh
        ? '默认每题独立运行 3 次（支持 OpenRouter、百炼与手动交接），附上匿名人工评分表校准 LLM Judge 偏差（参考 HELM、PRISM 8,011 对话与 Bean 445 项评测效度审查）。'
        : 'Runs 3 repeats per task across OpenRouter or Bailian and pairs automated LLM judges with blind human calibration sheets to audit position/verbosity bias and construct validity.',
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
      label: zh ? '档位 1 (简单·已知·次要)：文献格式整理、材料提取与重复表达归并' : 'Tier 1 (Simple · Known · Secondary): Literature formatting & excerpt extraction',
      ideal: 'muscle',
    },
    {
      label: zh ? '档位 8 (复杂·未知·重要)：判断研究问题为何值得问，以及什么证据会改变结论' : 'Tier 8 (Complex · Unknown · Core): Why a question matters & what evidence changes your mind',
      ideal: 'brain',
    },
    {
      label: zh ? '档位 2 (常规明确功能)：路径清楚的模块实现（仍需人核查系统边界与失败影响）' : 'Tier 2 (Known Feature Code): Clear implementation—while still auditing system boundaries',
      ideal: 'muscle',
    },
    {
      label: zh ? '档位 8 (产品品味与署名写作)：决定删掉什么功能、何时不打扰用户、区分己见与流畅套话' : 'Tier 8 (Product Taste & Authored Voice): Deciding what to cut, when to stay quiet, and owning claims',
      ideal: 'brain',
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

                <!-- BACK OF RACE BIB (Verified Race Record + Timing Chip Strip) -->
                <span class="hm-bib-face is-back">
                  <span class="hm-timing-foam" aria-hidden="true">RFID TIMING TRANSPONDER · DO NOT FOLD</span>
                  <strong class="hm-bib-back-head">${escapeHtml(r.name[lang])} (${escapeHtml(r.distance[lang])})</strong>
                  <span class="hm-bib-handnote">
                    ${escapeHtml(r.discipline?.[lang] || (zh ? '山野与海岸耐力赛' : 'Trail & Endurance Event'))} · ${escapeHtml(r.date)}
                    <br>
                    ${r.dnf
                      ? (zh
                        ? '参赛状态：50 km 组别中途退赛（DNF）· 真实记录于个人主页运动档案（2025–2026 累计参赛 9 场：越野跑、铁人三项与日常骑车 / CrossFit）。'
                        : 'Official status: 50 km DNF · Logged candidly in Yuxin’s 2025–2026 endurance archive alongside 8 completed mountain/coastal trail runs & triathlon.')
                      : (zh
                        ? `参赛记录：${r.date} 正式参赛（${escapeHtml(r.distance.zh)}）· 属 2025–2026 九场真实越野跑与标准铁三赛历之一（完赛分段时间：—）。`
                        : `Official log: ${r.date} start (${escapeHtml(r.distance.en)}) · Part of Yuxin’s 9 verified 2025–2026 trail and triathlon events (Finish split: —).`)}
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
      code: 'SOURCES · DOI / ARXIV',
      title: zh ? '批量文本拆卡与元数据补全' : 'Bulk --- / > Note Ingest & Provenance',
      note: zh ? '一段阅读摘录用 --- 拆成多条笔记、用 > 挂载主题，并支持 DOI / arXiv 补全文献出处。' : 'Splits reading blocks via --- delimiters and > topic tags while resolving DOI / arXiv source metadata.',
    },
    {
      pos: 'tr',
      code: 'D1 · NESTED-SET TREE',
      title: zh ? '多对多主题树与缩进大纲编辑' : 'Many-to-Many Nested-Set Theme Tree',
      note: zh ? 'Cloudflare Workers + Hono + D1 维护多对多连接：同一条笔记可同时归入“概念界定”与“测量方法”而不丢出处。' : 'Cloudflare Workers + Hono + D1 link one note across multiple themes via nested-set boundaries without duplicating text.',
    },
    {
      pos: 'bl',
      code: 'COMPOSE & POLISH',
      title: zh ? '双击引文入稿与受限子树综合' : 'Double-Click Citations & Subtree Compose',
      note: zh ? '写作视图双击卡片插入 (Author, Year)；AI Compose 仅接收当前选定主题子树的已整理笔记，绝不混入外部全网臆测。' : 'Double-click cards to append (Author, Year) into drafts; AI Compose receives only the selected theme subtree’s curated notes.',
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
    ? ['在荒原上', '种一座花园', '海风凝望', '绿叶转黄', '阳光抵达', '白日梦者', '自由生长', '不急着证明', '孩子写诗', '念头漫游', '带着悲伤', '继续前行']
    : ['from a wasteland', 'to garden', 'the wind gazes', 'green to yellow', 'merely grow', 'daydreamer', 'thought wanderer', 'sunshine arrives', 'against time', 'freedom', 'children write', 'carries on'];

  let composed = zh ? ['在荒原上', '种一座花园', '不急着证明', '自由生长'] : ['from a wasteland', 'to garden', 'thought wanderer', 'merely grow'];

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
    zh
      ? '第 1 阶 · 破土：“To destroy, and then to reestablish. This is the only principle of moving forward, as in software development, as in personal growth.”'
      : 'Stage I · Sprout: “To destroy, and then to reestablish. This is the only principle of moving forward, as in software development, as in personal growth.”',
    zh
      ? '第 2 阶 · 抽枝：告别讨好（fawning）的陈列橱窗，为追求自由（freedom）的自己留一间真正的屋子。'
      : 'Stage II · Stem: Turning away from a “fawning room” built to impress others—toward freedom and a room of one’s own.',
    zh
      ? '第 3 阶 · 结蕾：如李翊云所写，“Things in nature merely grow.”——不能拥有实体花园，就先在网页上种一座任万物自然生长的花园。'
      : 'Stage III · Bud: As Yiyun Li writes, “Things in nature merely grow”—building a garden on the website where things flourish as they will.',
    zh
      ? '第 4 阶 · 盛放：把位置留给停不下笔的写作者、对抗时间流逝的拍照者、每分钟都在做白日梦的人与凭好奇心连接万物的漫游者。'
      : 'Stage IV · Full Bloom: Leaving space for the writer who cannot stop writing, the photographer fighting passing time, the daydreamer, and the thought wanderer.',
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
              <p class="hm-book-kicker">${zh ? '软木杯垫手记 · 2025-11-06 工作笔记' : 'CORK COASTER NOTE · WORK HABITS LOG (2025-11-06)'}</p>
              <h3>${escapeHtml(entry.title[lang])}</h3>
              <p>${zh
                ? '拨动上方四枚黄铜窗扣，整座 3D 小屋的晴光、黄昏、雨丝与夜灯会实时切换。书桌软件日常：打开工作目录运行 Claude Code / Codex（配 CLAUDE.md 与 git worktrees）及本地 Tauri 阅读器。'
                : 'Pull any brass window latch above to shift the whole 3D house between sunlit noon, dusk, rain, and night lamps. Daily software desk: terminal working directory with Claude Code / Codex (CLAUDE.md + git worktrees) and the local Tauri book reader.'}</p>
              <p class="hm-coaster-ph">${zh
                ? '半小时 Block 备忘：“具体的事情是洪水，会自动填充所有的时间。”过去每天排 16 个半小时 block（8 小时），后来提醒自己：时间排得下不等于还有精力——要给看闲书、画画和“暂时无法证明价值的探索”留出不必立项的空白。'
                : '30-Minute Block Memo: “Concrete tasks are a flood that automatically fills all available time.” Alongside 16 half-hour daily blocks (8h), protect unscheduled energy for non-work reading, sketching, and explorations that need not prove immediate ROI.'}</p>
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
