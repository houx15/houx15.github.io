import { getLabLang, escapeHtml } from './lab-common.js';

const PASSAGES = {
  garden: {
    sentences: {
      en: [
        'A personal website does not have to behave like a static résumé.',
        'It can be a living garden where experiments, field notes, and unfinished questions grow side by side.',
        'When tools help us pause and notice what matters, technology leaves room for daydreaming.',
      ],
      zh: [
        '个人网站不必只是一份静态的简历说明书。',
        '它可以是一座活的花园，让实验、田野笔记与尚未定论的问题并肩生长。',
        '当工具帮我们停下来觉察什么真正重要，技术就能为漫游与思考留出空地。',
      ],
    },
    prompts: {
      en: [
        'Counter-angle: What tension exists between keeping a site playful like a garden and making it immediately legible to a busy collaborator?',
        'Bridge to Yuxin’s work: That exact tension shaped both “To Garden This World from a Wasteland” and the quiet design of EPUB Reader → Booky Lab.',
      ],
      zh: [
        '反思追问：在“像花园一样自由生长”和“让忙碌的合作者 30 秒读懂你”之间，你觉得张力在哪里？',
        '延伸连接：这正是《To Garden This World from a Wasteland》与 EPUB Reader → Booky Lab 共同面对的设计命题。',
      ],
    },
  },
  delegate: {
    sentences: {
      en: [
        'Speed changes what we notice and how we judge our own work.',
        'Delegation works best on well-scoped execution, while framing the real question must stay human.',
        'The hardest design problem in AI learning tools is knowing when the assistant should stay quiet.',
      ],
      zh: [
        '速度不仅改变产出效率，也悄悄改变了我们评价自己的参照系。',
        '边界清晰的任务适合交给 AI 执行，但提出真正值得追问的问题必须留给人。',
        'AI 学习工具最难的设计问题，是判断助手什么时候应该保持安静。',
      ],
    },
    prompts: {
      en: [
        'Counter-angle: When you personally use an LLM to learn something new, at what moment does a helpful hint accidentally short-circuit understanding?',
        'Bridge to Yuxin’s work: Mind Imprint uses “Thinking Cards” and Knoweia splits tutor agents specifically to protect that pause.',
      ],
      zh: [
        '反思追问：在你自己用大模型学习新领域时，AI 的提示通常在哪个瞬间从“启发”滑向了“代劳”？',
        '延伸连接：思维印记（Mind Imprint）的思维工具卡与 Knoweia 的多智能体分工，正是为了守住这段思考停顿。',
      ],
    },
  },
};

const MATRIX_AXES = {
  en: ['Redistribution', 'Climate', 'Gender Roles', 'Institutions'],
  zh: ['收入再分配', '气候政策', '性别观念', '制度信任'],
};

const LENS_DATA = {
  survey: {
    title: { en: 'Representative Surveys · Higher Dimensionality', zh: '代表性国民调查 · 更高有效维度' },
    desc: {
      en: 'Across societies, everyday survey respondents hold looser, locally distinct combinations of policy views—so opinion structures diverge across countries.',
      zh: '在跨社会代表性调查中，普通受访者的政策态度组合更松散且具有地方语境差异，因此各国意见结构分化明显。',
    },
    values: [
      [1.0, 0.24, 0.12, -0.08],
      [0.24, 1.0, 0.19, 0.05],
      [0.12, 0.19, 1.0, -0.14],
      [-0.08, 0.05, -0.14, 1.0],
    ],
  },
  social: {
    title: { en: 'Social Media · Tighter Cross-Society Alignment', zh: '社交媒体话语 · 跨社会显著趋同' },
    desc: {
      en: 'Active online discourse compresses diverse topics onto shared ideological bundles—making societies look far more similar on social media than in surveys.',
      zh: '社交媒体上的高频讨论将不同议题压缩到更少维度上，使不同社会在线上呈现的意见结构远比传统调查更相似。',
    },
    values: [
      [1.0, 0.68, 0.61, -0.52],
      [0.68, 1.0, 0.59, -0.44],
      [0.61, 0.59, 1.0, -0.49],
      [-0.52, -0.44, -0.49, 1.0],
    ],
  },
  llmgen: {
    title: { en: 'Naive LLM Generator · Stereotyped Over-Alignment', zh: '直接生成模式 · 刻板印象式过度相关' },
    desc: {
      en: 'Asking an LLM to directly role-play respondents often exaggerates partisan consistency and understates real-world survey variance.',
      zh: '直接让大模型扮演受访者作答时，往往会放大立场一致性、低估真实社会调查中的多样方差。',
    },
    values: [
      [1.0, 0.84, 0.79, -0.76],
      [0.84, 1.0, 0.81, -0.71],
      [0.79, 0.81, 1.0, -0.69],
      [-0.76, -0.71, -0.69, 1.0],
    ],
  },
  llmrev: {
    title: { en: 'LLM-as-Reviewer · Distribution & Judgment Calibration', zh: 'LLM-as-Reviewer · 分布陈述与候选评审' },
    desc: {
      en: 'Tested in Yuxin’s Dec 2026 SSDataBench (GSS 2018) codebase: evaluating whether stating distributions or judging candidates recovers richer, less caricatured survey structure.',
      zh: '对应 2026 年 12 月开源的 SSDataBench (GSS 2018) 实验：检验让模型陈述分布或评审候选样本，能否更真实地恢复调查结构。',
    },
    values: [
      [1.0, 0.34, 0.22, -0.16],
      [0.34, 1.0, 0.28, -0.06],
      [0.22, 0.28, 1.0, -0.19],
      [-0.16, -0.06, -0.19, 1.0],
    ],
  },
};

const LINGLOOM_CARDS = {
  ja: {
    label: { en: 'Japanese', zh: '日语' },
    topic: { en: 'Topic: Trail Running & Pace', zh: '兴趣主题：越野跑与配速' },
    sentence: '山道を走るたびに、自分のペースを取り戻す。',
    gloss: { en: 'Every time I run a mountain trail, I recover my own pace.', zh: '每当在山道奔跑，我就找回自己的节奏。' },
    grammar: { en: 'Grammar spine: V-るたびに = “every single time X happens, Y reliably follows.”', zh: '语法主线：动词原形 + たびに ＝「每当做……的时候，总是……」。' },
    mnemonic: { en: 'Mnemonic hook: “tabi” sounds like a journey (旅) — every trip along the trail brings back your rhythm.', zh: '记忆口诀：たび 谐音“旅”（旅途）——每一次踏上山路旅途，都把节奏带回来。' },
  },
  es: {
    label: { en: 'Spanish', zh: '西班牙语' },
    topic: { en: 'Topic: Building AI Prototypes', zh: '兴趣主题：用原型验证想法' },
    sentence: 'Aunque el prototipo falle, siempre enseña algo real.',
    gloss: { en: 'Even if the prototype fails, it always teaches something real.', zh: '即使原型失败了，它也总能教会你真实的东西。' },
    grammar: { en: 'Grammar spine: aunque + subjunctive (falle) expresses a hypothetical “even if.”', zh: '语法主线：aunque + 虚拟式（falle）表达假设性的“即使/哪怕”。' },
    mnemonic: { en: 'Mnemonic hook: Uncertain future? Trigger the subjunctive vowel flip (-ar → -e: fallar → falle).', zh: '记忆口诀：未定假设要“变韵”——第一变位 -ar 在虚拟式翻转为 -e（fallar → falle）。' },
  },
  fr: {
    label: { en: 'French', zh: '法语' },
    topic: { en: 'Topic: Quiet Reading', zh: '兴趣主题：安静阅读' },
    sentence: 'Lire lentement permet de garder son propre jugement.',
    gloss: { en: 'Reading slowly allows one to keep their own judgment.', zh: '慢读让人得以保留自己的判断。' },
    grammar: { en: 'Grammar spine: permettre de + infinitive = “to enable / make possible.”', zh: '语法主线：permettre de + 动词不定式 ＝「使……成为可能」。' },
    mnemonic: { en: 'Mnemonic hook: “jugement” mirrors English “judgment”—slow reading is the shield around it.', zh: '记忆口诀：lentement（慢慢地）稳住视线，permettre de 顺接动词原形。' },
  },
};

const DAILYNUTS_ITEMS = [
  {
    tag: 'agents',
    tagLabel: { en: 'Agents', zh: '智能体' },
    title: { en: 'Trajectory filtering beats raw multi-agent rollouts', zh: '轨迹筛选比单纯堆叠多智能体推理更决定微调收益' },
    note: { en: 'Connects directly to Yuxin’s MASS learning note: verify which decision points actually generalize.', zh: '呼应作者的 MASS 学习笔记：核查哪些关键决策轨迹真正能跨任务泛化。' },
  },
  {
    tag: 'eval',
    tagLabel: { en: 'Evaluation', zh: '评估' },
    title: { en: 'Why personal preference benchmarks catch what public leaderboards miss', zh: '个人偏好基准为何能捕捉公共榜单遗漏的真实差距' },
    note: { en: 'Linked to toy-bench-for-everyone & review-hub: make rubric trade-offs explicit.', zh: '关联 toy-bench-for-everyone 与 review-hub：让评判标准与证据链显性化。' },
  },
  {
    tag: 'society',
    tagLabel: { en: 'Social Science', zh: '社会科学' },
    title: { en: 'Synthetic survey data needs distribution checks, not just fluent personas', zh: '合成民调数据需要分布校准，而非仅仅“像人一样说话”' },
    note: { en: 'Linked to LLM-as-Reviewer (GSS 2018) and CFPS international trust imputation.', zh: '关联 LLM-as-Reviewer (GSS 2018) 与 CFPS 国际信任插补论文。' },
  },
];

function cellColor(v) {
  if (v === 1) return { bg: '#e9ecee', ink: '#49565c' };
  if (v >= 0.6) return { bg: '#1a656d', ink: '#ffffff' };
  if (v >= 0.3) return { bg: '#6da9b0', ink: '#102428' };
  if (v >= 0) return { bg: '#d8ecef', ink: '#18363a' };
  if (v <= -0.5) return { bg: '#b14c26', ink: '#ffffff' };
  return { bg: '#f2d3c5', ink: '#5e230e' };
}

function initWorkbench() {
  const passageBox = document.getElementById('p3-passage-box');
  const noteInput = document.getElementById('p3-user-note');
  const unlockBtn = document.getElementById('p3-unlock-hint');
  const sampleBtn = document.getElementById('p3-sample-note');
  const thinkingCard = document.getElementById('p3-thinking-card');
  const matrixArea = document.getElementById('p3-matrix-area');
  const matrixReadout = document.getElementById('p3-matrix-readout');
  const loopStage = document.getElementById('p3-loop-stage');
  if (!passageBox || !matrixArea || !loopStage) return;

  const state = {
    passage: 'garden',
    hlIdx: 1,
    hintUnlocked: false,
    lens: 'survey',
    cell: [0, 1],
    loopTool: 'lingloom',
    cardLang: 'ja',
    cardRevealed: false,
    fsrsChoice: null,
    digestFilter: 'all',
  };

  function renderPassage() {
    const lang = getLabLang();
    const sents = PASSAGES[state.passage].sentences[lang];
    passageBox.innerHTML = sents.map((s, idx) =>
      `<button type="button" class="p3-sentence${idx === state.hlIdx ? ' is-hl' : ''}" data-sidx="${idx}">${escapeHtml(s)}</button> `
    ).join('');
    passageBox.querySelectorAll('[data-sidx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.hlIdx = Number(btn.dataset.sidx);
        renderPassage();
        if (state.hintUnlocked) renderThinkingCard();
      });
    });
  }

  function updateUnlockState() {
    const lang = getLabLang();
    const len = (noteInput.value || '').trim().length;
    const ok = len >= 4;
    unlockBtn.disabled = !ok;
    unlockBtn.textContent = ok
      ? (lang === 'zh' ? '解锁团子的苏格拉底提示卡' : 'Unlock Tuanzi Socratic Card')
      : (lang === 'zh' ? '已锁定 · 请先写下你的想法' : 'Locked · Write your note first');
  }

  function renderThinkingCard() {
    const lang = getLabLang();
    if (!state.hintUnlocked) {
      thinkingCard.innerHTML = `<p class="p3-card-muted">${
        lang === 'zh'
          ? '在你写下自己的第一反应之前，团子的思维提示卡保持封存。'
          : 'Tuanzi’s Thinking Card stays sealed until you put your own thought on paper first.'
      }</p>`;
      return;
    }
    const quote = PASSAGES[state.passage].sentences[lang][state.hlIdx] || '';
    const prompts = PASSAGES[state.passage].prompts[lang];
    const userTake = (noteInput.value || '').trim();
    thinkingCard.innerHTML = `
      <h3>${lang === 'zh' ? '思维工具卡已解锁 · 保留你的优先判断' : 'Thinking Card Unlocked · Your Judgment First'}</h3>
      <p><strong>${lang === 'zh' ? '你高亮的句子：' : 'Highlighted: '}</strong>“${escapeHtml(quote)}”</p>
      <p><strong>${lang === 'zh' ? '你的判断：' : 'Your note: '}</strong>${escapeHtml(userTake)}</p>
      <p>${escapeHtml(prompts[0])}</p>
      <p style="font-size:12.5px;color:#3d5457">${escapeHtml(prompts[1])}</p>
    `;
  }

  function renderMatrix() {
    const lang = getLabLang();
    const axes = MATRIX_AXES[lang];
    const lens = LENS_DATA[state.lens];
    const [sr, sc] = state.cell;

    const rowsHtml = lens.values.map((row, r) => {
      const cells = row.map((val, c) => {
        const col = cellColor(val);
        const sel = r === sr && c === sc ? ' is-selected' : '';
        return `<td><button type="button" class="p3-cell-btn${sel}" data-r="${r}" data-c="${c}" style="background:${col.bg};color:${col.ink}" aria-label="${escapeHtml(axes[r])} vs ${escapeHtml(axes[c])}: ${val.toFixed(2)}">${val.toFixed(2)}</button></td>`;
      }).join('');
      return `<tr><th scope="row" class="p3-row-label">${escapeHtml(axes[r])}</th>${cells}</tr>`;
    }).join('');

    matrixArea.innerHTML = `<table class="p3-matrix-table">
      <thead><tr><th></th>${axes.map((a) => `<th scope="col">${escapeHtml(a)}</th>`).join('')}</tr></thead>
      <tbody>${rowsHtml}</tbody>
    </table>`;

    const val = lens.values[sr][sc];
    matrixReadout.innerHTML = `
      <strong>${escapeHtml(lens.title[lang])}</strong><br>
      <span>${escapeHtml(lens.desc[lang])}</span>
      <div style="margin-top:6px;font-family:var(--lab-font-mono);font-size:12px">
        ${escapeHtml(axes[sr])} × ${escapeHtml(axes[sc])} = <strong>${val.toFixed(2)}</strong>
      </div>
    `;

    matrixArea.querySelectorAll('[data-r]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.cell = [Number(btn.dataset.r), Number(btn.dataset.c)];
        renderMatrix();
      });
    });
  }

  function renderLoop() {
    const lang = getLabLang();
    if (state.loopTool === 'lingloom') {
      const card = LINGLOOM_CARDS[state.cardLang];
      const fsrsText = state.fsrsChoice === 'again'
        ? (lang === 'zh' ? 'FSRS 已安排：10 分钟后再次巩固。' : 'FSRS scheduled: review again in 10 minutes.')
        : state.fsrsChoice === 'good'
        ? (lang === 'zh' ? 'FSRS 已安排：3 天后复现该语法句型。' : 'FSRS scheduled: next recall in 3 days.')
        : state.fsrsChoice === 'easy'
        ? (lang === 'zh' ? 'FSRS 已安排：7 天后轻度抽检，解锁下一段兴趣文本！' : 'FSRS scheduled: 7 days—ready for the next interest snippet!')
        : '';

      loopStage.innerHTML = `
        <div class="p3-lang-switch" role="group" aria-label="Choose language">
          ${Object.entries(LINGLOOM_CARDS).map(([k, v]) =>
            `<button type="button" class="p3-mini-tab${state.cardLang === k ? ' is-active' : ''}" data-cardlang="${k}">${escapeHtml(v.label[lang])}</button>`
          ).join('')}
        </div>
        <div class="p3-flashcard">
          <div class="p3-fc-topic">${escapeHtml(card.topic[lang])}</div>
          <p class="p3-fc-sentence">${escapeHtml(card.sentence)}</p>
          <p class="p3-fc-gloss">${escapeHtml(card.gloss[lang])}</p>
          <button type="button" class="p3-btn-ghost" id="p3-reveal-card">${state.cardRevealed ? (lang === 'zh' ? '收起语法与口诀' : 'Hide grammar & mnemonic') : (lang === 'zh' ? '展开语法主线与记忆口诀' : 'Reveal grammar spine & mnemonic')}</button>
          ${state.cardRevealed ? `
            <div class="p3-fc-reveal">
              <p style="margin:0 0 6px">${escapeHtml(card.grammar[lang])}</p>
              <p style="margin:0;color:#124d54"><strong>${escapeHtml(card.mnemonic[lang])}</strong></p>
              <div class="p3-fsrs-row">
                <button type="button" class="p3-fsrs-btn${state.fsrsChoice === 'again' ? ' is-picked' : ''}" data-fsrs="again">${lang === 'zh' ? '重来 · 10m' : 'Again · 10m'}</button>
                <button type="button" class="p3-fsrs-btn${state.fsrsChoice === 'good' ? ' is-picked' : ''}" data-fsrs="good">${lang === 'zh' ? '掌握 · 3d' : 'Good · 3d'}</button>
                <button type="button" class="p3-fsrs-btn${state.fsrsChoice === 'easy' ? ' is-picked' : ''}" data-fsrs="easy">${lang === 'zh' ? '轻松 · 7d' : 'Easy · 7d'}</button>
              </div>
              ${fsrsText ? `<p style="margin:8px 0 0;font-family:var(--lab-font-mono);font-size:12px;color:#8f3918">${escapeHtml(fsrsText)}</p>` : ''}
            </div>` : ''}
        </div>
      `;

      loopStage.querySelectorAll('[data-cardlang]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.cardLang = btn.dataset.cardlang;
          state.cardRevealed = false;
          state.fsrsChoice = null;
          renderLoop();
        });
      });
      document.getElementById('p3-reveal-card')?.addEventListener('click', () => {
        state.cardRevealed = !state.cardRevealed;
        renderLoop();
      });
      loopStage.querySelectorAll('[data-fsrs]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.fsrsChoice = btn.dataset.fsrs;
          renderLoop();
        });
      });
    } else {
      const visible = state.digestFilter === 'all'
        ? DAILYNUTS_ITEMS
        : DAILYNUTS_ITEMS.filter((d) => d.tag === state.digestFilter);
      loopStage.innerHTML = `
        <div class="p3-lang-switch" role="group" aria-label="Filter digest topic">
          <button type="button" class="p3-mini-tab${state.digestFilter === 'all' ? ' is-active' : ''}" data-df="all">${lang === 'zh' ? '全部主题' : 'All topics'}</button>
          <button type="button" class="p3-mini-tab${state.digestFilter === 'agents' ? ' is-active' : ''}" data-df="agents">${lang === 'zh' ? '智能体' : 'Agents'}</button>
          <button type="button" class="p3-mini-tab${state.digestFilter === 'eval' ? ' is-active' : ''}" data-df="eval">${lang === 'zh' ? '评估' : 'Evaluation'}</button>
          <button type="button" class="p3-mini-tab${state.digestFilter === 'society' ? ' is-active' : ''}" data-df="society">${lang === 'zh' ? '社会科学' : 'Social Science'}</button>
        </div>
        <ul class="p3-digest-list">
          ${visible.map((d) => `<li>
            <span style="font-family:var(--lab-font-mono);font-size:11px;color:#1a656d;font-weight:700">${escapeHtml(d.tagLabel[lang])} · 08:00 UTC</span>
            <strong>${escapeHtml(d.title[lang])}</strong>
            <p>${escapeHtml(d.note[lang])}</p>
          </li>`).join('')}
        </ul>
      `;
      loopStage.querySelectorAll('[data-df]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.digestFilter = btn.dataset.df;
          renderLoop();
        });
      });
    }
  }

  // Event bindings
  document.querySelectorAll('[data-passage]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.passage = btn.dataset.passage;
      state.hlIdx = 1;
      document.querySelectorAll('[data-passage]').forEach((b) => b.classList.toggle('is-active', b === btn));
      renderPassage();
      if (state.hintUnlocked) renderThinkingCard();
    });
  });

  noteInput.addEventListener('input', updateUnlockState);
  unlockBtn.addEventListener('click', () => {
    state.hintUnlocked = true;
    renderThinkingCard();
  });
  sampleBtn?.addEventListener('click', () => {
    const lang = getLabLang();
    noteInput.value = lang === 'zh'
      ? '我觉得保留人的第一层直觉，比追求全自动总结更重要。'
      : 'Keeping my own first reaction matters more than getting an instant AI summary.';
    updateUnlockState();
    state.hintUnlocked = true;
    renderThinkingCard();
  });

  document.querySelectorAll('[data-lens]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lens = btn.dataset.lens;
      document.querySelectorAll('[data-lens]').forEach((b) => b.classList.toggle('is-active', b === btn));
      renderMatrix();
    });
  });

  document.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.loopTool = btn.dataset.tool;
      document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('is-active', b === btn));
      renderLoop();
    });
  });

  document.querySelectorAll('[data-domain]').forEach((btn) => {
    if (!btn.classList.contains('p3-filter-btn')) return;
    btn.addEventListener('click', () => {
      const dom = btn.dataset.domain;
      document.querySelectorAll('.p3-filter-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
      document.querySelectorAll('#p3-selected-list li, #p3-latest-list li').forEach((li) => {
        li.hidden = dom !== 'all' && li.dataset.domain !== dom;
      });
    });
  });

  window.addEventListener('lab:langchange', () => {
    renderPassage();
    updateUnlockState();
    renderThinkingCard();
    renderMatrix();
    renderLoop();
  });

  renderPassage();
  updateUnlockState();
  renderThinkingCard();
  renderMatrix();
  renderLoop();
}

initWorkbench();
