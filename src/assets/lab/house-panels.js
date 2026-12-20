import { escapeHtml } from './lab-common.js';
import { houseIcon, renderGardenStageSvg } from './house-icons.js';

export function createSoundFx() {
  let enabled = false;
  let audioCtx = null;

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

  function tone(freq, dur, type = 'sine', gainVal = 0.06, delay = 0) {
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  return {
    isEnabled: () => enabled,
    setEnabled(val) {
      enabled = Boolean(val);
      if (enabled) tone(523.25, 0.12, 'triangle', 0.05);
    },
    click: () => tone(380, 0.06, 'triangle', 0.045),
    openBox: () => {
      tone(310, 0.07, 'triangle', 0.05, 0);
      tone(465, 0.11, 'sine', 0.055, 0.06);
    },
    drawer: () => {
      tone(195, 0.12, 'sawtooth', 0.028, 0);
      tone(290, 0.09, 'triangle', 0.04, 0.07);
    },
    tvOn: () => {
      tone(160, 0.08, 'sine', 0.045, 0);
      tone(620, 0.16, 'sine', 0.05, 0.05);
    },
    door: () => {
      tone(240, 0.09, 'triangle', 0.05, 0);
      tone(320, 0.11, 'triangle', 0.045, 0.07);
    },
    secret: () => {
      tone(523.25, 0.14, 'sine', 0.06, 0);
      tone(659.25, 0.14, 'sine', 0.06, 0.09);
      tone(783.99, 0.24, 'sine', 0.07, 0.18);
    },
    timeShift: () => {
      tone(293.66, 0.14, 'sine', 0.05, 0);
      tone(440, 0.18, 'triangle', 0.05, 0.08);
    },
  };
}

function buildInteractiveWidget(playMode, lang, houseData, callbacks) {
  const zh = lang === 'zh';

  if (playMode === 'mind-imprint') {
    return `
      <div class="hw-box" data-widget="mind-imprint">
        <p class="hw-kicker">${zh ? '试玩 · 先写我的想法，再解锁 AI 提示' : 'PLAYABLE · MY NOTE FIRST → AI HINT SECOND'}</p>
        <blockquote class="hw-quote">${zh
          ? '“当工具帮我们快速生成结论时，真正稀缺的不是答案，而是提问与判断的痕迹。”'
          : '“When tools generate conclusions faster than we can read, the scarce resource is our own visible judgment.”'}</blockquote>
        <label class="hw-label" for="hw-mi-input">${zh ? '写一句你自己的直觉（或点快捷示例）：' : 'Jot your own hunch first (or tap a starter):'}</label>
        <div class="hw-chip-row">
          <button type="button" class="hw-chip" data-fill="${zh ? '如果跳过了自己动笔，我很容易把流畅当成正确。' : 'If I skip writing my own draft, fluency tricks me into agreeing.'}">${zh ? '填入示例直觉' : 'Fill sample hunch'}</button>
        </div>
        <textarea id="hw-mi-input" class="hw-textarea" rows="2" placeholder="${zh ? '先写 1 句话，再解锁 AI 思维卡…' : 'Type 1 line to unlock the AI thinking card…'}"></textarea>
        <button type="button" class="hw-btn" data-action="mi-unlock">${zh ? '保存我的笔记并解锁 AI 追问' : 'Save my note & unlock AI prompt'}</button>
        <div class="hw-result" id="hw-mi-out" hidden></div>
      </div>`;
  }

  if (playMode === 'eink-reader') {
    return `
      <div class="hw-box hw-eink" data-widget="eink-reader">
        <div class="hw-toolbar">
          <span class="hw-kicker">${zh ? '可玩墨水屏 · 点句子划线' : 'PLAYABLE E-INK · TAP A LINE TO HIGHLIGHT'}</span>
          <div class="hw-chip-row">
            <button type="button" class="hw-chip is-on" data-eink-theme="paper">${zh ? '暖纸' : 'Paper'}</button>
            <button type="button" class="hw-chip" data-eink-theme="night">${zh ? '夜间墨水' : 'Night'}</button>
            <button type="button" class="hw-chip" data-eink-font="serif">${zh ? '衬线/无衬线' : 'Serif / Sans'}</button>
          </div>
        </div>
        <div class="hw-eink-page" id="hw-eink-page">
          <button type="button" class="hw-eink-line" data-line="0">${zh ? '好阅读器应当安静得像一本纸书，不打断视线。' : 'A good reader should feel as quiet as paper—never shouting over the text.'}</button>
          <button type="button" class="hw-eink-line is-hl" data-line="1">${zh ? '高亮与 Markdown 笔记按书沉淀，AI 伴侣只在你轻敲边栏时出现。' : 'Highlights and Markdown notes stay per-book; the AI companion appears only when invited.'}</button>
          <button type="button" class="hw-eink-line" data-line="2">${zh ? '（注：Booky Lab 公开范围待侯煜欣确认，此展示基于开源 epub-reader-tauri。）' : '(Note: Booky Lab public scope awaits Yuxin’s confirmation; shown as an evolution of open-source epub-reader-tauri.)'}</button>
        </div>
        <p class="hw-hint-small" id="hw-eink-status">${zh ? '已高亮 1 句 · 点击任意句子切换划线' : '1 line highlighted · Tap any sentence to toggle'}</p>
      </div>`;
  }

  if (playMode === 'newspaper') {
    return `
      <div class="hw-box hw-paper" data-widget="newspaper">
        <p class="hw-paper-mast">THE DAILYNUTS GAZETTE · ${zh ? '每日清晨自动投递' : 'AUTOMATED MORNING EDITION'}</p>
        <div class="hw-chip-row">
          <button type="button" class="hw-chip is-on" data-news="0">arXiv Agents</button>
          <button type="button" class="hw-chip" data-news="1">GitHub Releases</button>
          <button type="button" class="hw-chip" data-news="2">RSS Synthesis</button>
        </div>
        <div class="hw-paper-body" id="hw-news-body">
          <strong>${zh ? '多智能体协作轨迹如何真正沉淀为模型能力？' : 'When do multi-agent trajectories actually distill into stronger base models?'}</strong>
          <p>${zh ? 'DailyNuts 每日由 GitHub Actions 自动抓取 RSS、arXiv 与 GitHub 发布，按研究主题聚合成双语早餐简报，帮学习者过滤噪音。' : 'Curated unattended every morning via GitHub Actions—pulling RSS, arXiv, and GitHub releases into a bilingual digest so fast learning never becomes noisy scrolling.'}</p>
        </div>
      </div>`;
  }

  if (playMode === 'flashcards') {
    return `
      <div class="hw-box" data-widget="flashcards">
        <p class="hw-kicker">${zh ? '可玩 FSRS 词卡盒 · 点击翻面' : 'PLAYABLE FSRS DRAWER · TAP TO FLIP'}</p>
        <div class="hw-chip-row">
          <button type="button" class="hw-chip is-on" data-fc-idx="0"><span class="hw-lang-pill">JP</span> ${zh ? '日语 · 越野' : 'Japanese · Trail'}</button>
          <button type="button" class="hw-chip" data-fc-idx="1"><span class="hw-lang-pill">ES</span> ${zh ? '西语 · 餐桌' : 'Spanish · Café'}</button>
          <button type="button" class="hw-chip" data-fc-idx="2"><span class="hw-lang-pill">FR</span> ${zh ? '法语 · 漫游' : 'French · Stroll'}</button>
        </div>
        <button type="button" class="hw-flashcard" id="hw-fc-card" aria-live="polite">
          <span class="hw-fc-front">尾根 (おね · one)</span>
          <span class="hw-fc-sub">${zh ? '点击翻转查看兴趣语境与口诀' : 'Click to flip for curiosity context & mnemonic'}</span>
        </button>
        <div class="hw-chip-row">
          <button type="button" class="hw-btn-sm" data-fc-rate="again">${zh ? '再记一次 (10m)' : 'Again (10m)'}</button>
          <button type="button" class="hw-btn-sm is-good" data-fc-rate="good">${zh ? '记住了 (4d)' : 'Good (4d)'}</button>
          <button type="button" class="hw-btn-sm" data-fc-rate="easy">${zh ? '很轻松 (11d)' : 'Easy (11d)'}</button>
        </div>
        <p class="hw-hint-small" id="hw-fc-status"></p>
      </div>`;
  }

  if (playMode === 'vocab-cloze') {
    return `
      <div class="hw-box" data-widget="vocab-cloze">
        <p class="hw-kicker">${zh ? '语境选词小练 · 轻量日常循环' : 'PLAYABLE CONTEXT CLOZE'}</p>
        <p class="hw-quote">${zh
          ? '“不要死背孤立释义；把生词放回真实句子里，才能留住它的 ____。”'
          : '“Real retention sticks when a new word keeps its original ____ rather than floating in a bare list.”'}</p>
        <div class="hw-chip-row">
          <button type="button" class="hw-chip" data-cloze="wrong">${zh ? '字母表顺序' : 'alphabetical rank'}</button>
          <button type="button" class="hw-chip" data-cloze="right">${zh ? '语境与直觉' : 'context & nuance'}</button>
          <button type="button" class="hw-chip" data-cloze="wrong">${zh ? '字数长度' : 'syllable count'}</button>
        </div>
        <p class="hw-hint-small" id="hw-cloze-out"></p>
      </div>`;
  }

  if (playMode === 'socratic-console') {
    return `
      <div class="hw-box hw-term" data-widget="socratic-console">
        <p class="hw-kicker">${zh ? '苏格拉底编程终端 · 不直接剧透答案' : 'PLAYABLE SOCRATIC CONSOLE · NO SPOILERS'}</p>
        <pre class="hw-code">def mean_non_empty(xs):\n    return sum(xs) / len(xs)  # ZeroDivisionError on []</pre>
        <button type="button" class="hw-btn" data-action="socratic-ask">${zh ? '向 Knoweia 提问：“帮我直接修好”' : 'Ask Knoweia: “Just fix it for me”'}</button>
        <div class="hw-result" id="hw-socratic-out" hidden></div>
      </div>`;
  }

  if (playMode === 'lit-tree') {
    return `
      <div class="hw-box" data-widget="lit-tree">
        <p class="hw-kicker">${zh ? '软木板溯源树 · 点亮便签生成带出处综述' : 'INTERACTIVE PROVENANCE TREE · PICK NOTES'}</p>
        <div class="hw-chip-row">
          <button type="button" class="hw-chip is-on" data-lit="0">${zh ? '① 调查代表性样本' : '① Representative surveys'}</button>
          <button type="button" class="hw-chip" data-lit="1">${zh ? '② 社媒自我选择偏差' : '② Social-media self-selection'}</button>
          <button type="button" class="hw-chip" data-lit="2">${zh ? '③ 模型对齐语境' : '③ LLM context alignment'}</button>
        </div>
        <div class="hw-result" id="hw-lit-out">${zh ? '已选 1 条笔记 → 综述草稿保留原始出处标记：[Source ①]。再点其他便签试试合成！' : '1 note active → Synthesis draft preserves citation provenance [Source ①]. Toggle more sticky notes!'}</div>
      </div>`;
  }

  if (playMode === 'habit-log') {
    return `
      <div class="hw-box" data-widget="habit-log">
        <p class="hw-kicker">${zh ? '协作痕迹复盘 · 勾选要采纳的 Skill' : 'TRACE REFLECTION · TOGGLE SUGGESTED SKILLS'}</p>
        <label class="hw-check"><input type="checkbox" checked> ${zh ? '改代码前先写 3 行验收标准（来自 6 次返工记录）' : 'Write 3 acceptance bullets before editing (seen in 6 rework traces)'}</label>
        <label class="hw-check"><input type="checkbox"> ${zh ? '把重复跑验证的命令封装成独立检查脚本' : 'Wrap repeated verify steps into one deterministic check script'}</label>
      </div>`;
  }

  if (playMode === 'opinion-guess') {
    return `
      <div class="hw-box" data-widget="opinion-guess">
        <p class="hw-kicker">${zh ? '可玩研究实验 · 先猜再揭晓' : 'PLAYABLE RESEARCH LAB · GUESS FIRST'}</p>
        <p class="hw-quote">${zh
          ? '比较美国、欧洲与中国九类政策意见的相关结构：在哪种数据里，三个社会看起来更相似？'
          : 'Comparing how nine policy opinions correlate across the US, Europe, and China: where do societies look MORE similar?'}</p>
        <div class="hw-chip-row">
          <button type="button" class="hw-btn-sm" data-op="survey">${zh ? '代表性纸质调查里更像' : 'More alike in Surveys'}</button>
          <button type="button" class="hw-btn-sm" data-op="social">${zh ? '社交媒体上更像' : 'More alike on Social Media'}</button>
        </div>
        <div class="hw-result" id="hw-op-out" hidden></div>
      </div>`;
  }

  if (playMode === 'reviewer-stamp') {
    return `
      <div class="hw-box" data-widget="reviewer-stamp">
        <p class="hw-kicker">${zh ? '评判者 vs 生成器 · 盖下评审印章' : 'PLAYABLE · JUDGE VS. GENERATOR'}</p>
        <p class="hw-hint-small">${zh ? '在 SSDataBench (GSS 2018) 零人类数据生成条件下，点两种模式对比：' : 'Compare two zero-human-data strategies on GSS 2018-style synthetic attitudes:'}</p>
        <div class="hw-chip-row">
          <button type="button" class="hw-chip is-on" data-rev="gen">${zh ? '直接生成答案' : 'Direct Generation'}</button>
          <button type="button" class="hw-chip" data-rev="judge">${zh ? 'LLM-as-Reviewer 评审' : 'LLM-as-Reviewer Judge'}</button>
        </div>
        <div class="hw-result" id="hw-rev-out">${zh ? '直接生成往往过度集中于“模范中庸回答”，低估真实民意里的方差与长尾分化。' : 'Direct generation often collapses toward polite modal answers, under-representing real survey variance.'}</div>
      </div>`;
  }

  if (playMode === 'imputation-grid') {
    return `
      <div class="hw-box" data-widget="imputation-grid">
        <p class="hw-kicker">${zh ? 'CFPS 缺失格放大镜 · 点击空缺项插补' : 'INTERACTIVE MATRIX · TAP [MISSING] CELLS'}</p>
        <div class="hw-grid-mini">
          <div class="hw-cell">CFPS #104</div>
          <button type="button" class="hw-cell is-missing" data-imp="0">[MISSING]</button>
          <div class="hw-cell">CFPS #218</div>
          <button type="button" class="hw-cell is-missing" data-imp="1">[MISSING]</button>
        </div>
        <div class="hw-result" id="hw-imp-out">${zh ? '点击上方缺失格，查看非随机缺失（MNAR）下的插补发现。' : 'Tap a missing cell above to inspect MNAR imputation fidelity and local-context differences.'}</div>
      </div>`;
  }

  if (playMode === 'nlp-map') {
    return `
      <div class="hw-box" data-widget="nlp-map">
        <p class="hw-kicker">${zh ? '社科 NLP 方法演进图谱' : 'INTERACTIVE METHODS ATLAS'}</p>
        <div class="hw-chip-row">
          <button type="button" class="hw-chip is-on" data-era="0">${zh ? '词典与主题模型' : 'Dictionaries & Topics'}</button>
          <button type="button" class="hw-chip" data-era="1">${zh ? '词向量与微调' : 'Embeddings & BERT'}</button>
          <button type="button" class="hw-chip" data-era="2">${zh ? '大语言模型审计' : 'LLM Validation'}</button>
        </div>
        <div class="hw-result" id="hw-era-out">${zh ? '高可解释、低算力，适合大语料初筛，但对语境反讽与隐含态度敏感度有限。' : 'Highly interpretable and cheap for large corpora, but brittle on irony and contextual nuance.'}</div>
      </div>`;
  }

  if (playMode === 'network-bias') {
    return `
      <div class="hw-box" data-widget="network-bias">
        <p class="hw-kicker">${zh ? '网络视角切换 · 为什么朋友显得更极化？' : 'INTERACTIVE TOPOLOGY TOGGLE'}</p>
        <div class="hw-chip-row">
          <button type="button" class="hw-chip is-on" data-net="avg">${zh ? '随机抽一位普通用户' : 'Random Individual'}</button>
          <button type="button" class="hw-chip" data-net="hub">${zh ? '看你关注流里的邻居' : 'Your Follow Feed (Hubs)'}</button>
        </div>
        <div class="hw-result" id="hw-net-out">${zh ? '普通用户分布相对温和；但无标度网络里高连接度的中心账号更容易进入每个人的视野。' : 'Random individuals cluster closer to the middle—yet in scale-free networks, high-degree hubs dominate everyone’s feed.'}</div>
      </div>`;
  }

  if (playMode === 'policy-scroll') {
    return `
      <div class="hw-box" data-widget="policy-scroll">
        <p class="hw-kicker">${zh ? '展开 2002–2021 政策扩散卷轴' : 'UNROLL 2002–2021 POLICY DIFFUSION'}</p>
        <div class="hw-chip-row">
          <button type="button" class="hw-chip is-on" data-pol="0">2002–2008</button>
          <button type="button" class="hw-chip" data-pol="1">2009–2015</button>
          <button type="button" class="hw-chip" data-pol="2">2016–2021</button>
        </div>
        <div class="hw-result" id="hw-pol-out">${zh ? '2002–2008：战略顶层信号形成，部委与先行省市开始围绕人才强国发布配套文本。' : '2002–2008: Early national framing of talent & education strategies begins diffusing across ministries and pioneer provinces.'}</div>
      </div>`;
  }

  if (playMode === 'review-checklist') {
    return `
      <div class="hw-box" data-widget="review-checklist">
        <p class="hw-kicker">${zh ? '红笔审阅四道关 · 逐项勾选盖章' : 'PLAYABLE 4-PILLAR REVIEW STAMP'}</p>
        <label class="hw-check"><input type="checkbox" data-rc> ${zh ? '1. 明确专家判断标准（而非泛泛打分）' : '1. Explicit expert judgment rubric'}</label>
        <label class="hw-check"><input type="checkbox" data-rc> ${zh ? '2. 证据逐句回链原文出处' : '2. Evidence verification linked to source spans'}</label>
        <label class="hw-check"><input type="checkbox" data-rc> ${zh ? '3. 文档内联交互定位修改处' : '3. Inline document interaction'}</label>
        <label class="hw-check"><input type="checkbox" data-rc> ${zh ? '4. 沉淀历史反馈用于下一轮审阅' : '4. Feedback learning loop'}</label>
        <p class="hw-hint-small" id="hw-rc-out">${zh ? '勾选全部 4 项即可盖下“人机协同通过”红章！' : 'Check all 4 pillars to stamp “Human-AI Review Ready”!'}</p>
      </div>`;
  }

  if (playMode === 'labor-scale') {
    return `
      <div class="hw-box" data-widget="labor-scale">
        <p class="hw-kicker">${zh ? '证据天平 · 称一称每条流行结论' : 'PLAYABLE EVIDENCE SCALE'}</p>
        <div class="hw-chip-row">
          <button type="button" class="hw-chip is-on" data-lb="0">${zh ? '初级岗位缩减 = AI 导致？' : 'Fewer junior ads = AI caused it?'}</button>
          <button type="button" class="hw-chip" data-lb="1">${zh ? '技能需求重组' : 'Reallocated skill demand'}</button>
        </div>
        <div class="hw-result" id="hw-lb-out">${zh ? '天平提示：招聘计数呈现相关性，但要下因果断言仍缺真实任务替代与人员流动证据。' : 'Scale verdict: Descriptive hiring shifts are visible, but causal AI claims still require task-level and mobility evidence.'}</div>
      </div>`;
  }

  if (playMode === 'mass-audit') {
    return `
      <div class="hw-box" data-widget="mass-audit">
        <p class="hw-kicker">${zh ? '方格笔记拆解 · 两轮迭代核对' : 'INTERACTIVE 2-ROUND TRAJECTORY AUDIT'}</p>
        <div class="hw-chip-row">
          <button type="button" class="hw-chip is-on" data-ms="0">${zh ? '第 1 轮 · 轨迹筛选' : 'Round 1 · Trajectory Filter'}</button>
          <button type="button" class="hw-chip" data-ms="1">${zh ? '第 2 轮 · 边际收益与局限' : 'Round 2 · Gains & Limits'}</button>
        </div>
        <div class="hw-result" id="hw-ms-out">${zh ? '第一轮通过多智能体工作流搜索与筛选高质量轨迹做 SFT，收获最明显的能力跃升。' : 'Round 1 captures the largest jump by searching workflows and filtering verified trajectories for SFT.'}</div>
      </div>`;
  }

  if (playMode === 'benchmark-splits') {
    return `
      <div class="hw-box" data-widget="benchmark-splits">
        <p class="hw-kicker">${zh ? '个人配速秒表 · 别盲信通用榜单' : 'PLAYABLE SPLIT-TIME CALIBRATOR'}</p>
        <p class="hw-hint-small">${zh ? '选一个你自己的真实任务，看“公共榜第一”和“你自己的配速”有何不同：' : 'Pick a real personal task to compare public leaderboards vs. your own micro-benchmark:'}</p>
        <div class="hw-chip-row">
          <button type="button" class="hw-chip is-on" data-sp="0">${zh ? '中文长文逻辑拆解' : 'Bilingual essay critique'}</button>
          <button type="button" class="hw-chip" data-sp="1">${zh ? '社科问卷清洗脚本' : 'Survey cleaning script'}</button>
        </div>
        <div class="hw-result" id="hw-sp-out">${zh ? '公共榜 #1 模型有时过于啰嗦；按个人偏好校准的 5 题小基准，3 分钟就能测出哪款更趁手。' : 'Leaderboard #1 can still be verbose on your style—a 5-prompt personal split reveals what actually fits in 3 minutes.'}</div>
      </div>`;
  }

  if (playMode === 'muscle-sorter') {
    return `
      <div class="hw-box" data-widget="muscle-sorter">
        <p class="hw-kicker">${zh ? '思考肌肉训练板 · 交给 AI 还是留给自己？' : 'PLAYABLE · DELEGATE OR TRAIN YOURSELF?'}</p>
        <p class="hw-quote" id="hw-ms-prompt">${zh ? '任务 1/3：批量整理 200 篇文献的 BibTeX 格式' : 'Task 1/3: Reformatting 200 BibTeX citations consistently'}</p>
        <div class="hw-chip-row">
          <button type="button" class="hw-btn-sm" data-ms-pick="ai">${zh ? '交给 AI 执行' : 'Delegate to AI'}</button>
          <button type="button" class="hw-btn-sm is-good" data-ms-pick="human">${zh ? '留给自己练肌肉' : 'Keep & Train Muscle'}</button>
        </div>
        <div class="hw-result" id="hw-ms-res" hidden></div>
      </div>`;
  }

  if (playMode === 'edadreams-case') {
    return `
      <div class="hw-box hw-arcade" data-widget="edadreams-case">
        <p class="hw-kicker">${zh ? 'EDADREAMS 探案街机 · 10 格上下文预算' : 'PLAYABLE ARCADE · 10-TOKEN CONTEXT BUDGET'}</p>
        <p class="hw-arcade-bar">${zh ? '剩余预算：' : 'Budget left: '}<strong id="hw-eda-budget">10</strong> / 10 tokens</p>
        <div class="hw-eda-clues">
          <button type="button" class="hw-clue-btn" data-cost="3" data-key="true">${houseIcon('doc')} ${zh ? '门禁时间戳日志 (3 tok)' : 'Door-badge timestamp log (3 tok)'}</button>
          <button type="button" class="hw-clue-btn" data-cost="4" data-key="false">${houseIcon('chat')} ${zh ? '200 条无关闲聊记录 (4 tok)' : '200 noisy group-chat messages (4 tok)'}</button>
          <button type="button" class="hw-clue-btn" data-cost="4" data-key="true">${houseIcon('receipt')} ${zh ? '服务器导出凭证 (4 tok)' : 'Server export receipt (4 tok)'}</button>
          <button type="button" class="hw-clue-btn" data-cost="3" data-key="true">${houseIcon('key')} ${zh ? '委托权限变更单 (3 tok)' : 'Delegation permission diff (3 tok)'}</button>
        </div>
        <div class="hw-result" id="hw-eda-out">${zh ? '选出 3 条核心证据且不超预算，体验上下文管理就是核心玩法！' : 'Select the 3 critical pieces of evidence within 10 tokens—context budgeting is the gameplay!'}</div>
      </div>`;
  }

  if (playMode === 'podcast-deck') {
    return `
      <div class="hw-box" data-widget="podcast-deck">
        <p class="hw-kicker">${zh ? '涌现FM 波形剪辑台 · 人工复核 AI 剪辑点' : 'PLAYABLE WAVEFORM DECK · 涌现FM'}</p>
        <p class="hw-hint-small">${zh ? '点亮橙色片段批准删除口癖与长停顿，再交由确定性脚本执行：' : 'Click orange AI-proposed cuts to approve trimming filler & pauses before deterministic audio scripts run:'}</p>
        <div class="hw-wave-row">
          <span class="hw-wave-seg is-keep">${zh ? '00:00 开场' : '00:00 Intro'}</span>
          <button type="button" class="hw-wave-seg is-cut" data-sec="14">${houseIcon('scissors')} ${zh ? '14s 嗯…停顿' : '14s pause'}</button>
          <span class="hw-wave-seg is-keep">${zh ? '核心讨论' : 'Core chat'}</span>
          <button type="button" class="hw-wave-seg is-cut" data-sec="22">${houseIcon('scissors')} ${zh ? '22s 重复口癖' : '22s repeat'}</button>
          <span class="hw-wave-seg is-keep">${zh ? '结尾彩蛋' : 'Outro'}</span>
        </div>
        <p class="hw-hint-small" id="hw-pod-out">${zh ? '已批准剪掉 0 秒 · 点击橙色段复核（小猴monkey 共同主持《涌现FM》）' : '0s trimmed · Tap orange cuts to approve (Yuxin cohosts 涌现FM as 小猴monkey)'}</p>
      </div>`;
  }

  if (playMode === 'garden-terrarium') {
    return `
      <div class="hw-box" data-widget="garden-terrarium">
        <p class="hw-kicker">${zh ? '玻璃罩微花园 · 给念头浇水' : 'INTERACTIVE TERRARIUM · WATER A THOUGHT'}</p>
        <div class="hw-garden-stage" id="hw-garden-stage" data-stage="0">${renderGardenStageSvg(0)}</div>
        <button type="button" class="hw-btn" data-action="water-garden">${houseIcon('drop')} ${zh ? '给小芽浇一次水' : 'Water the seedling'}</button>
        <p class="hw-quote" id="hw-garden-quote">${zh ? '“不只是静态简历，而是一座可以写作、摄影、发呆、让念头自由漫游的花园。”' : '“Not a static résumé, but a living garden for writing, photography, daydreaming, and letting thoughts wander.”'}</p>
      </div>`;
  }

  if (playMode === 'hourglass') {
    return `
      <div class="hw-box" data-widget="hourglass">
        <p class="hw-kicker">${zh ? '黄铜流沙漏 · 翻转读一句时间随笔' : 'INTERACTIVE HOURGLASS · FLIP FOR A LINE'}</p>
        <button type="button" class="hw-btn" data-action="flip-sand">${houseIcon('hourglass')} ${zh ? '翻转沙漏' : 'Flip the hourglass'}</button>
        <p class="hw-quote" id="hw-sand-quote">${zh ? '在飞速演进的技术工作旁边，诚实与缓慢的人类节奏同样重要。' : 'Beside fast technological work, honest and unhurried human cadence still matters.'}</p>
      </div>`;
  }

  // === 8 DISCOVERABLE SECRETS ===
  if (playMode === 'photo-album') {
    const photos = houseData.photoPlaceholders;
    const first = photos[0];
    return `
      <div class="hw-box hw-album" data-widget="photo-album">
        <p class="hw-kicker">✦ ${zh ? '隐藏入口 · 窗台皮面相册（可翻页）' : 'SECRET · FLIPPABLE PHOTO ALBUM'}</p>
        <div class="hw-polaroid" id="hw-polaroid">
          <img class="hw-photo-img" src="${escapeHtml(first.src)}" alt="${escapeHtml(first.caption[lang])}">
          <p class="hw-photo-date">${escapeHtml(first.date[lang])}</p>
          <p class="hw-photo-cap">${escapeHtml(first.caption[lang])}</p>
        </div>
        <div class="hw-album-nav">
          <button type="button" class="hw-btn-sm" data-photo-step="-1">← ${zh ? '上一张' : 'Prev'}</button>
          <span id="hw-photo-idx">1 / ${photos.length}</span>
          <button type="button" class="hw-btn-sm" data-photo-step="1">${zh ? '下一张' : 'Next'} →</button>
        </div>
        <p class="hw-placeholder-note">${zh
          ? '说明：第 1 张为真实肖像，其余 5 张为明确标注的占位框——欢迎侯煜欣提供 5–10 张真实照片与配文替换！'
          : 'Note: Photo 1 is real; slots 2–6 are clearly marked placeholders waiting for 5–10 personal photos + captions from Yuxin.'}</p>
      </div>`;
  }

  if (playMode === 'time-machine') {
    const eras = houseData.timelineEras;
    const shortEraLabel = (e) => {
      const map = {
        tsinghua: zh ? '2015 清华机械' : '2015 Tsinghua',
        'oxford-summer': zh ? '2016 牛津交流' : '2016 Oxford',
        startup: zh ? '2016 悉之 CTO' : '2016 Higgz CTO',
        'summer-teaching': zh ? '2016 贵州支教' : '2016 Guizhou',
        peer: zh ? '2020 PEER' : '2020 PEER',
        'tsinghua-education': zh ? '2021 清华教研院' : '2021 Tsinghua Ed',
        shiguang: zh ? '2022 是光诗歌' : '2022 Shiguang',
        unicef: zh ? '2023 UNICEF' : '2023 UNICEF',
        pku: zh ? '2024 北大读博' : '2024 PKU PhD',
        consulting: zh ? '2025 AI 顾问' : '2025 AI Advisor',
        princeton: zh ? '2026 普林斯顿' : '2026 Princeton',
        'manufacturing-implementation': zh ? '2026 制造转型' : '2026 Mfg AI',
        'education-advisor': zh ? '2026 教育顾问' : '2026 Ed Advisor',
        'manufacturing-advisor': zh ? '2026 AI+制造' : '2026 AI+Mfg',
      };
      return map[e.id] || String(e.start);
    };
    const princetonIdx = eras.findIndex((e) => e.id === 'princeton');
    const activeIdx = princetonIdx >= 0 ? princetonIdx : eras.length - 1;
    const cur = eras[activeIdx];
    const buttons = eras.map((e, i) =>
      `<button type="button" class="hw-chip${i === activeIdx ? ' is-on' : ''}" data-tm-idx="${i}">${escapeHtml(shortEraLabel(e))}</button>`
    ).join('');
    return `
      <div class="hw-box hw-tm" data-widget="time-machine">
        <p class="hw-kicker">✦ ${zh ? '隐藏入口 · 黄铜时光机（2015 → 2027）' : 'SECRET · BRASS TIME MACHINE (2015 → 2027)'}</p>
        <div class="hw-nixie" id="hw-tm-year">${escapeHtml(cur.period[lang])}</div>
        <div class="hw-chip-row hw-tm-dial">${buttons}</div>
        <div class="hw-result" id="hw-tm-card">
          <strong>${escapeHtml(cur.title[lang])}</strong>
          <p>${escapeHtml(cur.description[lang])}</p>
        </div>
      </div>`;
  }

  if (playMode === 'bookshelf') {
    const books = houseData.bookPlaceholders;
    const spines = books.map((b, i) => `
      <button type="button" class="hw-book-row${b.isPlaceholder ? ' is-ph' : ''}" data-book-idx="${i}">
        <span class="hw-spine" style="background:${b.spineColor}" aria-hidden="true"></span>
        <span>
          <strong>${escapeHtml(b.title[lang])}</strong>
          <small>${escapeHtml(b.author[lang])}</small>
        </span>
      </button>`).join('');
    return `
      <div class="hw-box" data-widget="bookshelf">
        <p class="hw-kicker">✦ ${zh ? '隐藏入口 · 书架暗格与阅读书单' : 'SECRET · HIDDEN BOOKSHELF & READING LIST'}</p>
        <div class="hw-book-list">${spines}</div>
        <div class="hw-result" id="hw-book-note">${escapeHtml(books[0].note[lang])}</div>
        <p class="hw-placeholder-note">${zh
          ? '待补充素材：欢迎侯煜欣提供 10–20 本读过的书（书名 + 一句话感想），替换带 [待补充] 标记的书脊。'
          : 'Needed from Yuxin: 10–20 real books read (title + 1 personal line each) to replace the marked [PLACEHOLDER] spines.'}</p>
      </div>`;
  }

  if (playMode === 'desk-tea') {
    return `
      <div class="hw-box" data-widget="desk-tea">
        <p class="hw-kicker">✦ ${zh ? '隐藏入口 · 书桌热茶与窗外天色' : 'SECRET · STEAMING TEA & WINDOW MOOD'}</p>
        <p>${zh ? '点一下切换窗外天气，陪团子喝口热茶：' : 'Switch the window weather while Tuanzi takes a warm sip:'}</p>
        <div class="hw-chip-row">
          <button type="button" class="hw-btn-sm" data-set-mood="sunlit">${houseIcon('sun')} ${zh ? '晴光书房' : 'Sunlit Study'}</button>
          <button type="button" class="hw-btn-sm" data-set-mood="rainy">${houseIcon('rain')} ${zh ? '窗外听雨' : 'Rainy Window'}</button>
          <button type="button" class="hw-btn-sm" data-set-mood="lamp">${houseIcon('lamp')} ${zh ? '深夜台灯' : 'Warm Lamp'}</button>
        </div>
        <div class="hw-placeholder-note">
          <strong>${zh ? '[待补充 · 真实书桌小物]' : '[PLACEHOLDER · Real Desk Objects]'}</strong>
          <p>${zh ? '待侯煜欣告诉我们真实书桌上最爱的 3–5 件小物（杯子、键盘、耳机、玩偶或绿植），把它们画进 3D 书桌里！' : 'Waiting for 3–5 signature objects from Yuxin’s real desk (favorite mug, keyboard, headphones, plushie, plant) to draw right onto this desk!'}</p>
        </div>
      </div>`;
  }

  if (playMode === 'aid-station') {
    const totalKm = houseData.races.reduce((acc, r) => acc + (r.km || 0), 0);
    const listHtml = houseData.races.map((r) => `
      <li>
        <code>${escapeHtml(r.date)}</code> ·
        ${r.url ? `<a href="${escapeHtml(r.url)}" target="_blank" rel="noopener">${escapeHtml(r.name[lang])} ↗</a>` : `<strong>${escapeHtml(r.name[lang])}</strong>`}
        <span class="hw-km">${escapeHtml(r.distance[lang])}</span>
        ${r.linkNote ? `<small class="hw-ph-inline">${escapeHtml(r.linkNote[lang])}</small>` : ''}
      </li>`).join('');
    return `
      <div class="hw-box" data-widget="aid-station">
        <p class="hw-kicker">✦ ${zh ? '隐藏入口 · 越野补给站与 9 场真实赛事' : 'SECRET · AID STATION & ALL 9 REAL RACES'}</p>
        <div class="hw-chip-row">
          <button type="button" class="hw-btn-sm is-good" data-refuel="orange">${houseIcon('orange')} ${zh ? '递给团子一片甜橙' : 'Give Tuanzi an orange slice'}</button>
          <button type="button" class="hw-btn-sm" data-refuel="water">${houseIcon('cup')} ${zh ? '补一杯电解质水' : 'Electrolyte cup'}</button>
        </div>
        <p class="hw-hint-small" id="hw-refuel-out">${zh ? `2025–2026 已记录 ${houseData.races.length} 场真实比赛，累计 ${totalKm}+ km（含铁人三项标铁）` : `${houseData.races.length} real races logged in 2025–2026 (${totalKm}+ trail km + Standard Triathlon)`}</p>
        <ul class="hw-race-list">${listHtml}</ul>
        <p class="hw-placeholder-note">${zh
          ? '[待补充] 完赛用时、爬升数据、东北 100 DNF 故事与最爱的补给站零食。'
          : '[PLACEHOLDER] Waiting for Yuxin’s finish times, elevation gain, Northeast 100 DNF reflection, and favorite aid-station snack.'}</p>
      </div>`;
  }

  if (playMode === 'trail-map') {
    const pins = houseData.races.map((r, i) =>
      `<button type="button" class="hw-chip${i === 3 ? ' is-on' : ''}" data-race-idx="${i}">${escapeHtml(r.distance[lang])} · ${escapeHtml(r.name[lang].slice(0, 14))}</button>`
    ).join('');
    const focus = houseData.races[3] || houseData.races[0];
    return `
      <div class="hw-box" data-widget="trail-map">
        <p class="hw-kicker">✦ ${zh ? '隐藏入口 · 山野路线金钉地图' : 'SECRET · CHINA TRAIL MAP PINS'}</p>
        <div class="hw-chip-row">${pins}</div>
        <div class="hw-result" id="hw-map-out">
          <strong>${escapeHtml(focus.name[lang])}</strong> (${escapeHtml(focus.date)} · ${escapeHtml(focus.distance[lang])})
          <p>${zh ? '[待补充：该赛段的爬升曲线、GPX 轨迹与一句现场回忆]' : '[PLACEHOLDER: Elevation profile, GPX track, and 1-line race memory from Yuxin]'}</p>
        </div>
      </div>`;
  }

  if (playMode === 'gashapon') {
    return `
      <div class="hw-box" data-widget="gashapon">
        <p class="hw-kicker">✦ ${zh ? '隐藏入口 · 团子故事扭蛋机' : 'SECRET · TUANZI STORY GASHAPON'}</p>
        <button type="button" class="hw-btn" data-action="spin-gashapon">${houseIcon('gashapon')} ${zh ? '拧动旋钮 · 掉出一颗真实故事扭蛋' : 'Turn crank · Drop a real story capsule'}</button>
        <div class="hw-result" id="hw-gasha-out">${zh ? '每次转动都会随机掉出一颗来自侯煜欣真实经历（创业 CTO、公益、研究、AI 产品）的彩色胶囊！' : 'Every crank drops a colorful capsule from Yuxin’s real journey (CTO years, nonprofits, research, AI tools)!'}</div>
      </div>`;
  }

  if (playMode === 'poetry-magnets') {
    const words = zh
      ? ['荒原', '种下', '一盏灯', '山风', '翻过', '五十公里', '代码', '像诗', '慢慢生长', '窗外下雨', '留住', '好奇心']
      : ['garden', 'under', 'rainy glass', 'fifty km', 'of ridge', 'soft lamp', 'quiet code', 'grows', 'like moss', 'keep', 'your own', 'wonder'];
    return `
      <div class="hw-box" data-widget="poetry-magnets">
        <p class="hw-kicker">✦ ${zh ? '隐藏入口 · 是光诗歌磁贴板 (2022–2024 公益致敬)' : 'SECRET · SHIGUANG POETRY MAGNETS (2022–2024)'}</p>
        <p class="hw-hint-small">${zh ? '点击下方词块磁贴，在黑板上拼出你的三行小诗：' : 'Tap magnetic word tiles to assemble your own tiny poem:'}</p>
        <div class="hw-magnet-tray">${words.map((w) => `<button type="button" class="hw-magnet" data-mag="${escapeHtml(w)}">${escapeHtml(w)}</button>`).join('')}</div>
        <div class="hw-poem-canvas" id="hw-poem-out">${zh ? '（点击词块开始拼诗，或点随机组合）' : '(Tap tiles to start your poem, or hit Shuffle)'}</div>
        <div class="hw-chip-row">
          <button type="button" class="hw-btn-sm" data-poem-act="shuffle">${zh ? '随机拼一首' : 'Shuffle 3 lines'}</button>
          <button type="button" class="hw-btn-sm" data-poem-act="clear">${zh ? '清空' : 'Clear'}</button>
        </div>
      </div>`;
  }

  return '';
}

export function renderHousePanel(container, { target, catalogItem, houseData, lang, isNewDiscovery, onMoodChange, onJumpObject, onTuanziSpeak, sound }) {
  const zh = lang === 'zh';
  const isSecret = target.kind === 'secret';
  const entry = target.entry;

  const title = isSecret ? entry.title[lang] : catalogItem.title[lang];
  const whyLine = isSecret
    ? entry.tuanziReaction[lang]
    : entry.whyObject[lang];
  const containerCue = entry.clueLabel ? entry.clueLabel[lang] : '';
  const revealBanner = isNewDiscovery
    ? `<div class="house-reveal-banner" role="status">
        <span>✦ ${zh ? '新发现！' : 'NEW DISCOVERY!'}</span>
        <small>${escapeHtml(containerCue)} → ${escapeHtml(title)}</small>
      </div>`
    : '';

  const widgetHtml = buildInteractiveWidget(entry.playMode, lang, houseData, { onMoodChange, onTuanziSpeak, sound });

  let detailsHtml = '';
  if (!isSecret && catalogItem) {
    const actionsHtml = catalogItem.links.map((lk, idx) => {
      const cls = idx === 0 ? 'house-link-btn is-primary' : 'house-link-btn';
      const ext = lk.external ? ' target="_blank" rel="noopener"' : '';
      return `<a class="${cls}" href="${escapeHtml(lk.url)}"${ext}>${escapeHtml(lk.label[lang])}${lk.external ? ' ↗' : ' →'}</a>`;
    }).join('');

    const neighbors = (catalogItem.connections || [])
      .map((cid) => houseData.objects.find((o) => o.catalogId === cid))
      .filter(Boolean);

    const neighborsHtml = neighbors.length
      ? `<div class="house-neighbors">
          <p>${zh ? '顺着线索逛逛相关物件' : 'Walk over to related objects'}</p>
          <div class="hw-chip-row">
            ${neighbors.map((n) => `<button type="button" class="hw-chip" data-jump-obj="${n.id}">${escapeHtml(n.clueLabel ? n.clueLabel[lang] : n.short[lang])}</button>`).join('')}
          </div>
        </div>`
      : '';

    detailsHtml = `
      ${revealBanner}
      <div class="house-badges">
        <span class="house-badge house-badge-${entry.room}">${escapeHtml(entry.label[lang])}</span>
        <span class="house-lang-badge">${escapeHtml(catalogItem.langBadge[lang])}</span>
        <span class="house-lang-badge">${escapeHtml(catalogItem.status[lang])}</span>
      </div>
      <h2 id="house-panel-title">${escapeHtml(title)}</h2>
      <p class="house-why-pill">${escapeHtml(whyLine)}</p>
      ${widgetHtml}
      <p class="house-q-box">${escapeHtml(catalogItem.question[lang])}</p>
      <p class="house-summary">${escapeHtml(catalogItem.summary[lang])}</p>
      <p class="house-date">${escapeHtml(catalogItem.dateLabel[lang])}</p>
      <div class="house-actions">${actionsHtml}</div>
      ${neighborsHtml}
    `;
  } else {
    detailsHtml = `
      ${revealBanner}
      <div class="house-badges">
        <span class="house-badge house-badge-secret">✦ ${zh ? '隐藏彩蛋' : 'Hidden Secret'}</span>
        <span class="house-lang-badge">${escapeHtml(entry.room.toUpperCase())}</span>
      </div>
      <h2 id="house-panel-title">${escapeHtml(title)}</h2>
      <p class="house-why-pill">${escapeHtml(whyLine)}</p>
      ${widgetHtml}
    `;
  }

  container.innerHTML = detailsHtml;

  // Wire up interactive widget handlers!
  wireWidgetHandlers(container, { entry, houseData, lang, onMoodChange, onJumpObject, onTuanziSpeak, sound });
}

function wireWidgetHandlers(root, { houseData, lang, onMoodChange, onJumpObject, onTuanziSpeak, sound }) {
  const zh = lang === 'zh';

  root.querySelectorAll('[data-jump-obj]').forEach((btn) => {
    btn.addEventListener('click', () => onJumpObject(btn.dataset.jumpObj));
  });

  // Mind Imprint
  const miBtn = root.querySelector('[data-action="mi-unlock"]');
  if (miBtn) {
    const input = root.querySelector('#hw-mi-input');
    const out = root.querySelector('#hw-mi-out');
    root.querySelector('[data-fill]')?.addEventListener('click', (e) => {
      input.value = e.currentTarget.dataset.fill;
      sound.click();
    });
    miBtn.addEventListener('click', () => {
      const val = input.value.trim();
      out.hidden = false;
      sound.click();
      if (!val) {
        out.textContent = zh ? '先写哪怕半句话吧——把判断权留在自己手里是思维印记的第一原则！' : 'Write even 3 words first—keeping your own hunch first is Mind Imprint’s core rule!';
      } else {
        out.innerHTML = zh
          ? `<strong>AI 思维追问卡已解锁：</strong>你提到了「${escapeHtml(val.slice(0, 48))}」。试着反问一步：在什么反例下，这条直觉会失效？`
          : `<strong>AI Scaffolding Card Unlocked:</strong> Building on “${escapeHtml(val.slice(0, 64))}”—what counter-example would challenge your hunch?`;
        onTuanziSpeak(zh ? '棒！先写自己的判断，再看 AI 的追问。' : 'Nice! Your own judgment came first, AI prompt second.');
      }
    });
  }

  // E-ink reader
  const einkPage = root.querySelector('#hw-eink-page');
  if (einkPage) {
    const box = root.querySelector('[data-widget="eink-reader"]');
    const status = root.querySelector('#hw-eink-status');
    root.querySelectorAll('[data-eink-theme]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        root.querySelectorAll('[data-eink-theme]').forEach((x) => x.classList.toggle('is-on', x === b));
        box.classList.toggle('is-night', b.dataset.einkTheme === 'night');
      });
    });
    root.querySelector('[data-eink-font]')?.addEventListener('click', (e) => {
      sound.click();
      e.currentTarget.classList.toggle('is-on');
      einkPage.classList.toggle('is-serif');
    });
    einkPage.querySelectorAll('.hw-eink-line').forEach((ln) => {
      ln.addEventListener('click', () => {
        sound.click();
        ln.classList.toggle('is-hl');
        const count = einkPage.querySelectorAll('.is-hl').length;
        status.textContent = zh ? `已高亮 ${count} 句 · 笔记已安静保存在本地书页` : `${count} line(s) highlighted · Saved quietly in the book margin`;
      });
    });
  }

  // Newspaper
  const newsBody = root.querySelector('#hw-news-body');
  if (newsBody) {
    const editions = [
      {
        t: zh ? '多智能体协作轨迹如何真正沉淀为模型能力？' : 'When do multi-agent trajectories distill into base models?',
        p: zh ? '每日清晨 GitHub Actions 抓取 arXiv 与 RSS，生成双语摘要卡片，让持续学习有节奏而不焦虑。' : 'Unattended morning arXiv + RSS synthesis into bilingual topic cards, keeping AI learning calm and steady.',
      },
      {
        t: zh ? '开源 Agent 工具链版本追踪' : 'Open-source Agent release radar',
        p: zh ? '追踪值得动手试用的工具更新，只保留有真实工程变化的版本说明。' : 'Tracks real engineering releases across agent frameworks and local tooling without hype noise.',
      },
      {
        t: zh ? '跨主题联系：从研究问题到动手原型' : 'Cross-topic links: from papers to prototypes',
        p: zh ? '把研究笔记直接连向本周要写的代码实验——正是“通过实现来学习”的每日入口。' : 'Connects morning reading directly to weekend code experiments—the daily feed for learning by building.',
      },
    ];
    root.querySelectorAll('[data-news]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.click();
        root.querySelectorAll('[data-news]').forEach((x) => x.classList.toggle('is-on', x === btn));
        const ed = editions[Number(btn.dataset.news)] || editions[0];
        newsBody.innerHTML = `<strong>${escapeHtml(ed.t)}</strong><p>${escapeHtml(ed.p)}</p>`;
      });
    });
  }

  // Flashcards (Lingloom)
  const fcCard = root.querySelector('#hw-fc-card');
  if (fcCard) {
    const deck = [
      { front: '尾根 (おね · one)', back: zh ? '山脊线（越野跑常用词！口诀：顺着山尾一根脊线跑上去）' : 'Mountain ridge (trail-running word! Mnemonic: follow one ridge spine to the peak)' },
      { front: 'sobremesa (ES)', back: zh ? '饭后围坐桌边慢聊的时光（兴趣场景：跑完长距离后的聚餐）' : 'Lingering conversation around the table after a meal (context: post-run dinner)' },
      { front: 'flâner (FR)', back: zh ? '毫无目的地悠闲漫步（口诀：像在荒原花园里自由发呆）' : 'To stroll aimlessly and observe (context: wandering a personal web garden)' },
    ];
    let idx = 0;
    let flipped = false;
    const renderCard = () => {
      const c = deck[idx];
      fcCard.innerHTML = flipped
        ? `<span class="hw-fc-back">${escapeHtml(c.back)}</span>`
        : `<span class="hw-fc-front">${escapeHtml(c.front)}</span><span class="hw-fc-sub">${zh ? '点击翻面' : 'Click to flip'}</span>`;
    };
    fcCard.addEventListener('click', () => {
      sound.click();
      flipped = !flipped;
      renderCard();
    });
    root.querySelectorAll('[data-fc-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        idx = Number(b.dataset.fcIdx);
        flipped = false;
        root.querySelectorAll('[data-fc-idx]').forEach((x) => x.classList.toggle('is-on', x === b));
        renderCard();
      });
    });
    root.querySelectorAll('[data-fc-rate]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        const st = root.querySelector('#hw-fc-status');
        st.textContent = zh ? `FSRS 已记录评分「${b.textContent}」，下次复习间隔已更新！` : `FSRS recorded “${b.textContent}”—next review interval scheduled!`;
      });
    });
  }

  // Vocab Cloze
  root.querySelectorAll('[data-cloze]').forEach((b) => {
    b.addEventListener('click', () => {
      sound.click();
      const ok = b.dataset.cloze === 'right';
      const out = root.querySelector('#hw-cloze-out');
      out.textContent = ok
        ? (zh ? '✓ 答对啦！真实语境与细微差别才是记忆锚点。' : '✓ Spot on! Real context & nuance anchor memory far better than bare word lists.')
        : (zh ? '再想想——孤立顺序很难帮你在对话里唤起一个词。' : 'Try again—mechanical order rarely helps you recall a word mid-conversation.');
    });
  });

  // Socratic console (Knoweia)
  root.querySelector('[data-action="socratic-ask"]')?.addEventListener('click', () => {
    sound.click();
    const out = root.querySelector('#hw-socratic-out');
    out.hidden = false;
    out.textContent = zh
      ? 'Knoweia 导师：“先不急着改写——如果 xs 是空列表，len(xs) 是多少？你希望空输入返回 None 还是抛出明确提示？”'
      : 'Knoweia Tutor: “Before I touch the code—when xs is empty, what does len(xs) return, and what contract should your caller expect?”';
  });

  // LitFlow tree
  const litOut = root.querySelector('#hw-lit-out');
  if (litOut) {
    root.querySelectorAll('[data-lit]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        b.classList.toggle('is-on');
        const active = [...root.querySelectorAll('[data-lit].is-on')].map((x) => x.textContent);
        litOut.textContent = active.length
          ? (zh ? `已串联 ${active.length} 条来源：${active.join(' + ')} → 综述段落自动保留原始出处链。` : `Linked ${active.length} source(s): ${active.join(' + ')} → Synthesis keeps full citation provenance.`)
          : (zh ? '点选任意便签重新建立文献脉络。' : 'Toggle any sticky note to rebuild the synthesis chain.');
      });
    });
  }

  // Opinion Structures guess
  root.querySelectorAll('[data-op]').forEach((b) => {
    b.addEventListener('click', () => {
      sound.click();
      const out = root.querySelector('#hw-op-out');
      out.hidden = false;
      const isSocial = b.dataset.op === 'social';
      out.innerHTML = isSocial
        ? (zh
          ? '<strong>✓ 猜中核心发现！</strong>工作论文比较美欧中九类政策意见：不同社会在代表性调查中结构差异显著，但在社交媒体上反而更趋同（详见研究页面与开源代码，机制解读以论文为准）。'
          : '<strong>✓ You nailed the core puzzle!</strong> Across the US, Europe, and China, nine policy opinions look distinct in representative surveys yet surprisingly aligned on social media. (Illustrative summary—see the paper & code for full caveats.)')
        : (zh
          ? '<strong>反直觉的揭晓：</strong>研究发现恰恰相反——美欧中在代表性调查里分化更明显，而在社交媒体上呈现更相似的相关结构！点下方链接查看论文与分析代码。'
          : '<strong>Surprising reveal:</strong> The working paper finds the opposite—societies diverge more in representative surveys yet look surprisingly similar on social media! Open the paper & code below.');
    });
  });

  // LLM-as-Reviewer
  const revOut = root.querySelector('#hw-rev-out');
  if (revOut) {
    root.querySelectorAll('[data-rev]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        root.querySelectorAll('[data-rev]').forEach((x) => x.classList.toggle('is-on', x === b));
        revOut.textContent = b.dataset.rev === 'judge'
          ? (zh ? '✓ LLM-as-Reviewer：让大模型陈述分布或评审候选响应，在零人类数据条件下更能还原真实社会调查分布。' : '✓ LLM-as-Reviewer: Asking an LLM to state distributions or judge candidate responses recovers more realistic survey data than direct generation.')
          : (zh ? '直接生成往往过度集中于“模范中庸回答”，低估真实民意里的方差与长尾分化。' : 'Direct generation often collapses toward polite modal answers, under-representing real survey variance.');
      });
    });
  }

  // Trust Imputation
  const impOut = root.querySelector('#hw-imp-out');
  if (impOut) {
    root.querySelectorAll('[data-imp]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        b.classList.remove('is-missing');
        b.classList.add('is-filled');
        b.textContent = b.dataset.imp === '0' ? '3.8 / 5 (MNAR)' : '2.9 / 5 (Local)';
        impOut.textContent = b.dataset.imp === '0'
          ? (zh ? '已插补：在非随机缺失（MNAR）条件下，生成式大模型对主观国际信任仍展现稳健保真度。' : 'Imputed: Generative LLM imputation shows strong fidelity even under missing-not-at-random (MNAR) survey conditions.')
          : (zh ? '关键对比：本土模型在本地社会政治语境上的表现优于国际通用模型——模型编码着谁的语境值得审视。' : 'Key contrast: Domestic models outperformed international models on local political context—revealing whose context LLMs encode.');
      });
    });
  }

  // NLP Map
  const eraOut = root.querySelector('#hw-era-out');
  if (eraOut) {
    const texts = [
      zh ? '高可解释、低算力，适合大语料初筛，但对语境反讽与隐含态度敏感度有限。' : 'Highly interpretable and cheap for large corpora, but brittle on irony and contextual nuance.',
      zh ? '语义表示跃升，微调分类精度高，但需要标注样本并小心领域漂移。' : 'Strong semantic representations and fine-tuned accuracy, requiring labeled data and domain-shift checks.',
      zh ? '零样本与开放测量能力极强，但必须配以系统验证、偏见审计与可复现协议（CJS 2025 综述核心）。' : 'Powerful zero-shot measurement, demanding systematic validation, bias audits, and reproducible protocols (CJS 2025).',
    ];
    root.querySelectorAll('[data-era]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        root.querySelectorAll('[data-era]').forEach((x) => x.classList.toggle('is-on', x === b));
        eraOut.textContent = texts[Number(b.dataset.era)];
      });
    });
  }

  // Network Bias
  const netOut = root.querySelector('#hw-net-out');
  if (netOut) {
    root.querySelectorAll('[data-net]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        root.querySelectorAll('[data-net]').forEach((x) => x.classList.toggle('is-on', x === b));
        netOut.textContent = b.dataset.net === 'hub'
          ? (zh ? '[注意] 中心节点效应：因为大 V 拥有远高于平均的连接度，你的关注流里“朋友”显得比你和整体人口更极化！' : '[Note] Hub-bias illusion: Because high-degree hubs appear in far more neighborhoods, your friends look more polarized than the true population!')
          : (zh ? '普通用户分布相对温和；但无标度网络里高连接度的中心账号更容易进入每个人的视野。' : 'Random individuals cluster closer to the middle—yet in scale-free networks, high-degree hubs dominate everyone’s feed.');
      });
    });
  }

  // Policy Scroll
  const polOut = root.querySelector('#hw-pol-out');
  if (polOut) {
    const waves = [
      zh ? '2002–2008：战略顶层信号形成，部委与先行省市开始围绕人才强国发布配套文本。' : '2002–2008: Early national framing of talent & education strategies begins diffusing across pioneer provinces.',
      zh ? '2009–2015：跨省横向模仿与制度学习加速，政策文本网络密度显著抬升。' : '2009–2015: Horizontal inter-provincial diffusion accelerates across 14,500+ policy texts.',
      zh ? '2016–2021：教育强国与学科-专业二元治理交织，完成从工科、教育迈向计算社会科学的学术起点。' : '2016–2021: Education-nation and dual-governance networks mature—bridging Tsinghua engineering/education into computational sociology.',
    ];
    root.querySelectorAll('[data-pol]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        root.querySelectorAll('[data-pol]').forEach((x) => x.classList.toggle('is-on', x === b));
        polOut.textContent = waves[Number(b.dataset.pol)];
      });
    });
  }

  // Review checklist
  const rcChecks = root.querySelectorAll('[data-rc]');
  if (rcChecks.length) {
    const out = root.querySelector('#hw-rc-out');
    rcChecks.forEach((c) => {
      c.addEventListener('change', () => {
        sound.click();
        const done = [...rcChecks].filter((x) => x.checked).length;
        out.textContent = done === rcChecks.length
          ? (zh ? '[已盖红章] 人机协同审阅就绪！' : '[STAMPED] Human-AI Review Ready!')
          : (zh ? `已完成 ${done}/4 项审阅核对…` : `${done}/4 review checks verified…`);
      });
    });
  }

  // Labor scale
  const lbOut = root.querySelector('#hw-lb-out');
  if (lbOut) {
    root.querySelectorAll('[data-lb]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        root.querySelectorAll('[data-lb]').forEach((x) => x.classList.toggle('is-on', x === b));
        lbOut.textContent = b.dataset.lb === '1'
          ? (zh ? '天平提示：招聘描述中确实可见技能组合的重组，但更需结合岗位内任务拆分与从业者流向做实证验证。' : 'Scale verdict: Skill-mix reallocation is observable in listings, yet real labor impact hinges on within-job task and mobility data.')
          : (zh ? '天平提示：招聘计数呈现相关性，但要下因果断言仍缺真实任务替代与人员流动证据。' : 'Scale verdict: Descriptive hiring shifts are visible, but causal AI claims still require task-level and mobility evidence.');
      });
    });
  }

  // MASS notes
  const msOut = root.querySelector('#hw-ms-out');
  if (msOut) {
    root.querySelectorAll('[data-ms]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        root.querySelectorAll('[data-ms]').forEach((x) => x.classList.toggle('is-on', x === b));
        msOut.textContent = b.dataset.ms === '1'
          ? (zh ? '第二轮核对：继续迭代边际收益收窄，跨任务泛化高度依赖筛选标准与高质量验真信号。' : 'Round 2 audit: Marginal gains narrow; cross-task transfer depends sharply on verifier quality and trajectory diversity.')
          : (zh ? '第一轮通过多智能体工作流搜索与筛选高质量轨迹做 SFT，收获最明显的能力跃升。' : 'Round 1 captures the largest jump by searching workflows and filtering verified trajectories for SFT.');
      });
    });
  }

  // Benchmark splits
  const spOut = root.querySelector('#hw-sp-out');
  if (spOut) {
    root.querySelectorAll('[data-sp]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        root.querySelectorAll('[data-sp]').forEach((x) => x.classList.toggle('is-on', x === b));
        spOut.textContent = b.dataset.sp === '1'
          ? (zh ? '在社科清洗脚本任务上，边界缺失值处理和可复现日志往往比“跑分高 2%”重要得多。' : 'On real survey-cleaning scripts, faithful edge-case handling beats a +2% generic benchmark score every time.')
          : (zh ? '公共榜 #1 模型有时过于啰嗦；按个人偏好校准的 5 题小基准，3 分钟就能测出哪款更趁手。' : 'Leaderboard #1 can still be verbose on your style—a 5-prompt personal split reveals what actually fits in 3 minutes.');
      });
    });
  }

  // Muscle sorter (protect-brain)
  const msPrompt = root.querySelector('#hw-ms-prompt');
  if (msPrompt) {
    const tasks = [
      {
        t: zh ? '任务 1/3：批量整理 200 篇文献的 BibTeX 格式' : 'Task 1/3: Reformatting 200 BibTeX citations consistently',
        best: 'ai',
        why: zh ? '简单 + 已知 + 次要：放心交给 AI 与确定性脚本！' : 'Simple + known + secondary: delegate cleanly to AI & scripts!',
      },
      {
        t: zh ? '任务 2/3：定义一篇研究论文的核心问题与证据边界' : 'Task 2/3: Framing a research paper’s core question & evidence boundary',
        best: 'human',
        why: zh ? '复杂 + 未知 + 核心：这块思考肌肉绝不能外包！' : 'Complex + unknown + core: never outsource this thinking muscle!',
      },
      {
        t: zh ? '任务 3/3：把 3 小时录音初筛成带时间戳的草稿段落' : 'Task 3/3: Drafting timestamped markers on a 3-hour audio file',
        best: 'ai',
        why: zh ? 'AI 先提议、人类再复核品味，正是高效人机分工！' : 'AI drafts markers, human reviews taste—the sweet spot of collaboration!',
      },
    ];
    let step = 0;
    const res = root.querySelector('#hw-ms-res');
    root.querySelectorAll('[data-ms-pick]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        const cur = tasks[step];
        const ok = b.dataset.msPick === cur.best;
        res.hidden = false;
        res.textContent = (ok ? '✓ ' : '→ ') + cur.why;
        step = (step + 1) % tasks.length;
        msPrompt.textContent = tasks[step].t;
      });
    });
  }

  // EdaDreams arcade
  const edaBudgetEl = root.querySelector('#hw-eda-budget');
  if (edaBudgetEl) {
    let budget = 10;
    const out = root.querySelector('#hw-eda-out');
    root.querySelectorAll('.hw-clue-btn').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        const cost = Number(b.dataset.cost);
        if (b.classList.contains('is-picked')) {
          b.classList.remove('is-picked');
          budget += cost;
        } else {
          if (budget < cost) {
            out.textContent = zh ? '[预算已满] 上下文窗口已满！先卸载一条噪音线索再试。' : '[Window Full] Context window full! Drop a noisy clue first.';
            return;
          }
          b.classList.add('is-picked');
          budget -= cost;
        }
        edaBudgetEl.textContent = String(budget);
        const picked = [...root.querySelectorAll('.hw-clue-btn.is-picked')];
        const allKey = picked.length === 3 && picked.every((x) => x.dataset.key === 'true');
        if (allKey) {
          sound.secret();
          out.textContent = zh ? '★ 破案成功！3 条关键证据刚好装进 10 格上下文，零噪音干扰！' : '★ Case cracked! All 3 true clues fit cleanly inside 10 tokens with zero noise!';
          onTuanziSpeak(zh ? '太机智了！上下文预算刚好卡满破案！' : 'Brilliant detective work—10 tokens spent with zero noise!');
        } else {
          out.textContent = zh ? `已载入 ${picked.length} 条线索（剩余 ${budget} tokens）。` : `${picked.length} clue(s) loaded (${budget} tokens remaining).`;
        }
      });
    });
  }

  // Podcast cutter deck
  const podOut = root.querySelector('#hw-pod-out');
  if (podOut) {
    root.querySelectorAll('.hw-wave-seg.is-cut').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        b.classList.toggle('is-approved');
        const saved = [...root.querySelectorAll('.hw-wave-seg.is-approved')]
          .reduce((acc, el) => acc + Number(el.dataset.sec || 0), 0);
        podOut.textContent = zh
          ? `✓ 已批准剪掉 ${saved} 秒停顿/口癖，准备交由确定性音频脚本执行！（小猴monkey · 涌现FM）`
          : `✓ Approved trimming ${saved}s of pauses/fillers—ready for deterministic audio export! (涌现FM)`;
      });
    });
  }

  // Garden terrarium
  root.querySelector('[data-action="water-garden"]')?.addEventListener('click', () => {
    sound.click();
    const quotes = zh
      ? [
        '“不只是静态简历，而是一座可以写作、摄影、发呆、让念头自由漫游的花园。”',
        '“在算法的荒原里亲手照料一小块土地，让好奇心按自己的季节发芽。”',
        '“慢一点没关系，花园本来就不是为了 KPI 而建的。”',
        '“每一次回来浇水，都是在替未来的自己留一盏温和的灯。”',
      ]
      : [
        '“Not a static résumé, but a living garden for writing, photography, daydreaming, and letting thoughts wander.”',
        '“Tending a small living corner of the internet so curiosity blooms on its own season.”',
        '“A garden isn’t optimized for clicks—it stays alive because someone keeps returning to water it.”',
        '“Each quiet return adds one more leaf to a place that grows at human speed.”',
      ];
    const st = root.querySelector('#hw-garden-stage');
    const q = root.querySelector('#hw-garden-quote');
    const next = (Number(st.dataset.stage || 0) + 1) % 4;
    st.dataset.stage = String(next);
    st.innerHTML = renderGardenStageSvg(next);
    q.textContent = quotes[next % quotes.length];
  });

  // Hourglass
  root.querySelector('[data-action="flip-sand"]')?.addEventListener('click', () => {
    sound.click();
    const lines = zh
      ? [
        '“在飞速演进的技术工作旁边，诚实与缓慢的人类节奏同样重要。”',
        '“有些悲伤不会被效率消解，我们只是在时间的流沙里学会带着它继续前行。”',
        '“停下来听一听沙子落下的声音，也是生活的一部分。”',
      ]
      : [
        '“Beside fast technological work, honest and unhurried human cadence still matters.”',
        '“Time doesn’t erase every weight—we learn how to carry on at a quieter rhythm.”',
        '“Flipping the glass is a reminder that not everything good happens at millisecond speed.”',
      ];
    const q = root.querySelector('#hw-sand-quote');
    const idx = (lines.indexOf(q.textContent) + 1) % lines.length;
    q.textContent = lines[idx];
  });

  // Secret 1: Photo album
  const polaroid = root.querySelector('#hw-polaroid');
  if (polaroid) {
    let idx = 0;
    const photos = houseData.photoPlaceholders;
    const idxEl = root.querySelector('#hw-photo-idx');
    const drawPhoto = () => {
      const p = photos[idx];
      idxEl.textContent = `${idx + 1} / ${photos.length}`;
      if (!p.isPlaceholder) {
        polaroid.innerHTML = `
          <img class="hw-photo-img" src="${escapeHtml(p.src)}" alt="${escapeHtml(p.caption[lang])}">
          <p class="hw-photo-date">${escapeHtml(p.date[lang])}</p>
          <p class="hw-photo-cap">${escapeHtml(p.caption[lang])}</p>`;
      } else {
        polaroid.innerHTML = `
          <div class="hw-photo-ph" style="background:linear-gradient(135deg,${p.palette[0]},${p.palette[1]})">
            <span class="hw-ph-icon" aria-hidden="true">${houseIcon(p.icon || 'mountain', 'hw-ph-svg')}</span>
            <span class="hw-ph-tag">${zh ? '占位照片 · 待作者替换' : 'PLACEHOLDER · OWNER PHOTO NEEDED'}</span>
          </div>
          <p class="hw-photo-date">${escapeHtml(p.date[lang])}</p>
          <p class="hw-photo-cap">${escapeHtml(p.caption[lang])}</p>`;
      }
    };
    root.querySelectorAll('[data-photo-step]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        idx = (idx + Number(b.dataset.photoStep) + photos.length) % photos.length;
        drawPhoto();
      });
    });
  }

  // Secret 2: Time machine
  const tmYear = root.querySelector('#hw-tm-year');
  if (tmYear) {
    const tmCard = root.querySelector('#hw-tm-card');
    root.querySelectorAll('[data-tm-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.timeShift();
        const era = houseData.timelineEras[Number(b.dataset.tmIdx)];
        if (!era) return;
        root.querySelectorAll('[data-tm-idx]').forEach((x) => x.classList.toggle('is-on', x === b));
        tmYear.textContent = era.period[lang];
        const linksHtml = (era.links || []).map((l) => `<a href="${escapeHtml(l.url)}" target="_blank" rel="noopener">${escapeHtml(l.label[lang])} ↗</a>`).join(' · ');
        tmCard.innerHTML = `
          <strong>${escapeHtml(era.title[lang])}</strong>
          <p>${escapeHtml(era.description[lang])}</p>
          ${linksHtml ? `<p class="hw-tm-links">${linksHtml}</p>` : ''}`;
        onTuanziSpeak(zh ? `时光机抵达 ${era.period.zh} · ${era.title.zh}` : `Time-traveled to ${era.period.en} · ${era.title.en}`);
      });
    });
  }

  // Secret 3: Bookshelf
  const bookNote = root.querySelector('#hw-book-note');
  if (bookNote) {
    root.querySelectorAll('[data-book-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        const bk = houseData.bookPlaceholders[Number(b.dataset.bookIdx)];
        if (bk) bookNote.textContent = bk.note[lang];
      });
    });
  }

  // Secret 4: Desk tea mood switch
  root.querySelectorAll('[data-set-mood]').forEach((b) => {
    b.addEventListener('click', () => {
      sound.click();
      onMoodChange(b.dataset.setMood);
    });
  });

  // Secret 5: Aid station refuel
  root.querySelectorAll('[data-refuel]').forEach((b) => {
    b.addEventListener('click', () => {
      sound.click();
      const out = root.querySelector('#hw-refuel-out');
      const isOrange = b.dataset.refuel === 'orange';
      out.textContent = isOrange
        ? (zh ? '团子啃了一大口甜橙，体力槽瞬间回满！准备继续翻山！' : 'Tuanzi chomped a bright orange slice—energy bar refilled for the next ridge!')
        : (zh ? '干杯！电解质水下肚，腿不抽筋啦！' : 'Cheers! Electrolytes topped up—ready for kilometer 50!');
      onTuanziSpeak(out.textContent);
    });
  });

  // Secret 6: Trail map pins
  const mapOut = root.querySelector('#hw-map-out');
  if (mapOut) {
    root.querySelectorAll('[data-race-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        const r = houseData.races[Number(b.dataset.raceIdx)];
        if (!r) return;
        root.querySelectorAll('[data-race-idx]').forEach((x) => x.classList.toggle('is-on', x === b));
        mapOut.innerHTML = `
          <strong>${escapeHtml(r.name[lang])}</strong> (${escapeHtml(r.date)} · ${escapeHtml(r.distance[lang])})
          <p>${r.dnf
            ? (zh ? '一场诚实记录的 50 km DNF——山野教会跑者敬畏与调整。[待补充：当时的现场故事]' : 'An honest 50 km DNF—trails teach humility and pacing. [PLACEHOLDER: Yuxin’s story from Songhua Lake]')
            : (zh ? '[待补充：该赛段的爬升、完赛用时与一句难忘记忆]' : '[PLACEHOLDER: Elevation gain, finish time, and 1-line race memory from Yuxin]')}</p>`;
      });
    });
  }

  // Secret 7: Gashapon crank
  const gashaOut = root.querySelector('#hw-gasha-out');
  if (gashaOut) {
    let lastIdx = -1;
    root.querySelector('[data-action="spin-gashapon"]')?.addEventListener('click', () => {
      sound.secret();
      const caps = houseData.capsules;
      let next = Math.floor(Math.random() * caps.length);
      if (next === lastIdx) next = (next + 1) % caps.length;
      lastIdx = next;
      const c = caps[next];
      gashaOut.innerHTML = `
        <strong>✦ #${c.face} · ${escapeHtml(c.title[lang])}</strong>
        <p>${escapeHtml(c.text[lang])}</p>
        <p><a href="${escapeHtml(c.url)}">${zh ? '顺着线索去看看 →' : 'Follow this thread →'}</a></p>`;
      onTuanziSpeak(zh ? `叮咚！掉出第 ${c.face} 号故事扭蛋「${c.title.zh}」！` : `Clunk! Capsule #${c.face}: “${c.title.en}”!`);
    });
  }

  // Secret 8: Poetry magnets
  const poemOut = root.querySelector('#hw-poem-out');
  if (poemOut) {
    let lines = [];
    const renderPoem = () => {
      poemOut.textContent = lines.length
        ? lines.join(zh ? ' · ' : ' ')
        : (zh ? '（点击词块开始拼诗，或点随机组合）' : '(Tap tiles to start your poem, or hit Shuffle)');
    };
    root.querySelectorAll('[data-mag]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.click();
        lines.push(b.dataset.mag);
        if (lines.length > 9) lines.shift();
        renderPoem();
      });
    });
    root.querySelector('[data-poem-act="shuffle"]')?.addEventListener('click', () => {
      sound.click();
      const all = [...root.querySelectorAll('[data-mag]')].map((x) => x.dataset.mag);
      const pick = [];
      while (pick.length < 5 && all.length) {
        pick.push(all.splice(Math.floor(Math.random() * all.length), 1)[0]);
      }
      lines = pick;
      renderPoem();
      onTuanziSpeak(zh ? '哇，好温柔的一首三行小诗！' : 'Ooh, what a cozy miniature poem!');
    });
    root.querySelector('[data-poem-act="clear"]')?.addEventListener('click', () => {
      sound.click();
      lines = [];
      renderPoem();
    });
  }
}
