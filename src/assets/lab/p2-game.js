import { getLabLang, loadLabCatalog, createTuanziSVG, escapeHtml } from './lab-common.js';

const DELEGATION_TASKS = [
  {
    id: 'podcast',
    text: {
      en: 'Cut filler pauses from a 60-minute Chinese podcast after reviewing timestamps',
      zh: '在人工核对时间戳后，按脚本自动剪掉 1 小时中文播客里的口癖与静音',
    },
    ideal: 'delegate',
    itemId: 'podcast-cutter',
    note: {
      en: 'Deterministic audio execution belongs to scripts after a quick human check (Podcast Cutter Skills).',
      zh: '经人工快速复核后，确定性的音频剪辑完全适合交给脚本执行（播客自动剪辑 Skills）。',
    },
  },
  {
    id: 'thesis',
    text: {
      en: 'Form your initial take on a hard book chapter before seeing any AI summary',
      zh: '读完一章有难度的书后，在看任何 AI 总结之前先写下自己的初步判断',
    },
    ideal: 'human',
    itemId: 'mind-imprint',
    note: {
      en: 'Keep the first framing human so AI sharpens your thinking instead of replacing it (Mind Imprint).',
      zh: '把第一层思考留给自己，AI 才能打磨而非替代你的判断（思维印记）。',
    },
  },
  {
    id: 'mnemonic',
    text: {
      en: 'Turn a tricky Japanese grammar rule into a playful mnemonic tied to your hobby',
      zh: '把难记的日语语法点，结合你的兴趣话题编成好记的口诀并安排间隔重复',
    },
    ideal: 'cothink',
    itemId: 'lingloom',
    note: {
      en: 'Co-think: you supply real curiosity; AI adapts examples and schedules FSRS recall (Lingloom).',
      zh: '人机协同：你提供真实兴趣，AI 生成匹配文本与口诀并安排间隔重复（Lingloom）。',
    },
  },
  {
    id: 'review',
    text: {
      en: 'Audit an AI-generated research memo against primary evidence before citing it',
      zh: '在引用 AI 生成的文献分析备忘前，逐条核验其论断与原始证据',
    },
    ideal: 'cothink',
    itemId: 'review-hub',
    note: {
      en: 'Co-think with explicit evidence gates: AI proposes checks, expert makes the final call (review-hub).',
      zh: '带证据关卡的人机协同：AI 协助标出疑点，专家做出最终裁决（review-hub）。',
    },
  },
  {
    id: 'question',
    text: {
      en: 'Choose which research question is worth spending a year of your PhD studying',
      zh: '决定哪个研究问题值得投入一整年博士精力去追问',
    },
    ideal: 'human',
    itemId: 'protect-brain',
    note: {
      en: 'Taste, stakes, and curiosity cannot be outsourced (“What to Delegate to AI, What to Keep for Yourself”).',
      zh: '问题品味、价值取舍与好奇心不可外包（《把什么交给 AI，把什么留给自己》）。',
    },
  },
];

const EVIDENCE_CARDS = [
  {
    id: 'macro',
    cost: 3,
    key: true,
    title: { en: 'Macro Hiring Cycle (2022–2026)', zh: '宏观招聘周期（2022–2026）' },
    desc: { en: 'Post-2022 interest-rate tightening shrank all tech hiring before GenAI rollout.', zh: '2022 年后利率收紧在生成式 AI 普及前已令整体科技招聘收缩。' },
  },
  {
    id: 'reallocation',
    cost: 4,
    key: true,
    title: { en: 'Skill & Role Reallocation', zh: '技能与岗位层级重组' },
    desc: { en: 'Demand shifted across stacks and seniority; raw posting drop alone does not prove AI causation.', zh: '技术需求在栈与层级间重新分配，仅凭岗位数下降不足以证明 AI 因果。' },
  },
  {
    id: 'flows',
    cost: 4,
    key: true,
    title: { en: 'Worker Flows & Actual Task Use', zh: '人员流向与真实任务使用' },
    desc: { en: 'Identifying who moved roles—and which daily tasks actually use AI—is needed for causal claims.', zh: '必须补全人员流动去向与岗位内真实 AI 任务占比，才能做出因果判断。' },
  },
  {
    id: 'hype',
    cost: 3,
    key: false,
    title: { en: 'Viral CEO Quote on Social Media', zh: '社交媒体疯传的 CEO 发言' },
    desc: { en: 'High engagement anecdote claiming “we stopped hiring juniors,” without denominator data.', zh: '传播度极高但缺少分母与对照组的单点个案发言。' },
  },
  {
    id: 'stock',
    cost: 3,
    key: false,
    title: { en: 'GPU Stock Price Chart', zh: '芯片公司股价走势图' },
    desc: { en: 'Measures capital markets enthusiasm rather than software labor entry paths.', zh: '反映资本市场预期，并不能直接衡量初级工程师入行通道。' },
  },
  {
    id: 'survey',
    cost: 2,
    key: false,
    title: { en: '12-Person Informal Poll', zh: '12 人非正式群聊投票' },
    desc: { en: 'Tiny convenience sample with severe selection bias.', zh: '样本量极小且存在严重选择偏差的随手投票。' },
  },
];

const PERSONAS = {
  builder: {
    label: { en: 'AI Builder', zh: 'AI 构建者' },
    desc: {
      en: 'You care about agent architecture, eval loops, and shipping real tools.',
      zh: '你关注智能体架构、个人评估基准与可落地的产品实现。',
    },
    picks: ['dailynuts', 'review-hub', 'lingloom'],
  },
  researcher: {
    label: { en: 'Social Scientist', zh: '社会科学研究者' },
    desc: {
      en: 'You care about opinion measurement, survey fidelity, and rigorous evidence.',
      zh: '你关注民意结构、调查模拟真实性与严谨的实证因果链。',
    },
    picks: ['opinion-structures', 'llm-as-reviewer', 'trust-imputation'],
  },
  learner: {
    label: { en: 'Curious Learner', zh: '持续学习者' },
    desc: {
      en: 'You want AI tools that deepen understanding without hollowing out judgment.',
      zh: '你希望借助 AI 加速学习，同时牢牢守住自己的独立判断。',
    },
    picks: ['mind-imprint', 'booky-epub', 'protect-brain'],
  },
  collaborator: {
    label: { en: 'Future Collaborator', zh: '潜在合作者' },
    desc: {
      en: 'You want the fastest path to Yuxin’s live demos, open questions, and voice.',
      zh: '你想最快看到代表作、开放研究问题与作者本人的声音。',
    },
    picks: ['opinion-structures', 'mind-imprint', 'garden-wasteland'],
  },
};

async function initGame() {
  const board = document.getElementById('p2-board');
  const scoreEl = document.getElementById('p2-score');
  const progressFill = document.getElementById('p2-progress-fill');
  const unlockedList = document.getElementById('p2-unlocked-list');
  const tuanziFace = document.getElementById('p2-tuanzi-face');
  const tuanziSay = document.getElementById('p2-tuanzi-say');
  if (!board) return;

  const catalog = await loadLabCatalog();
  const byId = new Map(catalog.items.map((item) => [item.id, item]));

  const state = {
    round: 1,
    r1a: null,
    r1b: null,
    r1Done: false,
    r1Score: 0,
    r2Choices: {},
    r2Done: false,
    r2Score: 0,
    r3Picked: new Set(),
    r3Done: false,
    r3Score: 0,
    persona: 'builder',
    r4Done: false,
    unlocked: new Set(),
  };

  function setTuanzi(mood, textEn, textZh) {
    const lang = getLabLang();
    if (tuanziFace) tuanziFace.innerHTML = createTuanziSVG(mood, 'dumpling');
    if (tuanziSay) tuanziSay.textContent = lang === 'zh' ? textZh : textEn;
  }

  function updateScore() {
    const total = state.r1Score + state.r2Score + state.r3Score + (state.r4Done ? 10 : 0);
    if (scoreEl) scoreEl.textContent = String(total);
    const completed = [state.r1Done, state.r2Done, state.r3Done, state.r4Done].filter(Boolean).length;
    if (progressFill) progressFill.style.width = `${Math.max(25, completed * 25)}%`;

    document.querySelectorAll('.p2-round-tab').forEach((tab) => {
      const r = Number(tab.dataset.round);
      tab.classList.toggle('is-active', r === state.round);
      const done = (r === 1 && state.r1Done) || (r === 2 && state.r2Done) || (r === 3 && state.r3Done) || (r === 4 && state.r4Done);
      tab.classList.toggle('is-done', done);
    });
  }

  function renderUnlocked() {
    const lang = getLabLang();
    if (!unlockedList) return;
    if (state.unlocked.size === 0) {
      unlockedList.innerHTML = `<li class="p2-unlocked-hint">${
        lang === 'zh'
          ? '完成任意回合即可解锁对应论文、仓库与线上应用，也可以直接在下方浏览全部内容。'
          : 'Play any round to unlock linked papers, repos, and live apps—or browse everything below.'
      }</li>`;
      return;
    }
    unlockedList.innerHTML = [...state.unlocked]
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((item) => {
        const ext = item.primaryLink.external ? ' target="_blank" rel="noopener"' : '';
        return `<li>
          <a href="${escapeHtml(item.primaryLink.url)}"${ext}>${escapeHtml(item.title[lang])}${item.primaryLink.external ? ' ↗' : ' →'}</a>
          <div style="font-size:11.5px;color:#545c59;margin-top:2px">${escapeHtml(item.dateLabel[lang])} · ${escapeHtml(item.langBadge[lang])}</div>
        </li>`;
      })
      .join('');
  }

  function renderRound1() {
    const lang = getLabLang();
    const ready = Boolean(state.r1a && state.r1b);
    const revealHtml = state.r1Done ? `
      <div class="p2-reveal-box">
        <h3>${lang === 'zh' ? '研究揭晓 · 你的得分：' + state.r1Score + '/30' : 'Research Reveal · Round Score: ' + state.r1Score + '/30'}</h3>
        <p>${lang === 'zh'
          ? '1) 在《跨社会意见结构比较》工作论文中，美国、欧洲与中国的政策意见在代表性调查里差异明显，但在社交媒体话语空间中却显著更趋同。2) 在 LLM-as-Reviewer (GSS 2018) 实验中，研究重点测试让模型“陈述分布”或“评审候选样本”，是否比直接生成单条回答更逼真。'
          : '1) In “Comparing Opinion Structures Across Societies,” US, European, and Chinese policy attitudes diverge in representative surveys yet look strikingly more aligned on social media. 2) In LLM-as-Reviewer (SSDataBench · GSS 2018), Yuxin tests whether asking models to state distributions or judge candidates recovers more realistic synthetic data than naive answer generation.'
        }</p>
        <div class="p2-bars" aria-label="Illustrative conceptual comparison">
          <div class="p2-bar-row">
            <span>${lang === 'zh' ? '传统调查差异度' : 'Cross-society survey gap'}</span>
            <div class="p2-bar-track"><div class="p2-bar-fill is-warm" style="width:78%"></div></div>
            <span>${lang === 'zh' ? '高' : 'High'}</span>
          </div>
          <div class="p2-bar-row">
            <span>${lang === 'zh' ? '社交媒体相似度' : 'Social-media alignment'}</span>
            <div class="p2-bar-track"><div class="p2-bar-fill" style="width:82%"></div></div>
            <span>${lang === 'zh' ? '高' : 'High'}</span>
          </div>
        </div>
        <p style="font-size:12.5px;color:#4a5360">${lang === 'zh' ? '注：条形为概念机制示意，完整实证指标见研究页面与 GitHub 代码。' : 'Note: Conceptual mechanism illustration; see the research entry and public GitHub code for full empirical metrics.'}</p>
        <div class="p2-cta-row">
          <button type="button" class="p2-cta is-secondary" id="p2-next-2">${lang === 'zh' ? '进入第 2 回合：人机分工 →' : 'Next: Round 2 · Delegation Matrix →'}</button>
        </div>
      </div>` : '';

    board.innerHTML = `
      <p class="p2-round-eyebrow">${lang === 'zh' ? '回合 01 / 04 · 民意与合成数据' : 'ROUND 01 / 04 · PUBLIC OPINION & SYNTHETIC DATA'}</p>
      <h2>${lang === 'zh' ? '民意错觉：调查、社媒与大模型' : 'The Survey Illusion: Surveys, Social Media & LLMs'}</h2>
      <p class="p2-prompt">${lang === 'zh' ? '先做出你的两项预测，再揭晓侯煜欣在北大与普林斯顿正在研究的核心发现。' : 'Make two quick predictions before seeing what Yuxin’s research at PKU & Princeton investigates.'}</p>

      <div class="p2-question-block">
        <h3>${lang === 'zh' ? 'A. 跨美、欧、中九类政策议题时，社会之间在哪里看起来更“相似”？' : 'A. Comparing 9 policy opinions across the US, Europe, and China, where do societies look MORE similar?'}</h3>
        <div class="p2-choice-row">
          <button type="button" class="p2-choice-btn${state.r1a === 'survey' ? ' is-picked' : ''}" data-r1a="survey">${lang === 'zh' ? '代表性国民调查' : 'Representative national surveys'}</button>
          <button type="button" class="p2-choice-btn${state.r1a === 'social' ? ' is-picked' : ''}" data-r1a="social">${lang === 'zh' ? '社交媒体讨论空间' : 'Social media discourse'}</button>
        </div>
      </div>

      <div class="p2-question-block">
        <h3>${lang === 'zh' ? 'B. 用大模型模拟社会调查数据时，哪种策略更可能避免失真？' : 'B. When using LLMs to simulate synthetic survey data, which framing tests better realism?'}</h3>
        <div class="p2-choice-row">
          <button type="button" class="p2-choice-btn${state.r1b === 'generate' ? ' is-picked' : ''}" data-r1b="generate">${lang === 'zh' ? '直接让模型扮演受访者逐条生成答案' : 'Role-play personas and generate answers directly'}</button>
          <button type="button" class="p2-choice-btn${state.r1b === 'review' ? ' is-picked' : ''}" data-r1b="review">${lang === 'zh' ? '让模型陈述分布或评审候选样本（LLM-as-Reviewer）' : 'State distributions or judge candidates (LLM-as-Reviewer)'}</button>
        </div>
      </div>

      <div class="p2-cta-row">
        <button type="button" class="p2-cta" id="p2-r1-submit"${ready ? '' : ' disabled'}>${lang === 'zh' ? '揭晓研究洞察' : 'Reveal Research Finding'}</button>
      </div>
      ${revealHtml}
    `;

    board.querySelectorAll('[data-r1a]').forEach((btn) => {
      btn.addEventListener('click', () => { state.r1a = btn.dataset.r1a; renderBoard(); });
    });
    board.querySelectorAll('[data-r1b]').forEach((btn) => {
      btn.addEventListener('click', () => { state.r1b = btn.dataset.r1b; renderBoard(); });
    });
    document.getElementById('p2-r1-submit')?.addEventListener('click', () => {
      state.r1Done = true;
      state.r1Score = (state.r1a === 'social' ? 15 : 5) + (state.r1b === 'review' ? 15 : 5);
      state.unlocked.add('opinion-structures');
      state.unlocked.add('llm-as-reviewer');
      setTuanzi(
        state.r1Score === 30 ? 'happy' : 'surprised',
        state.r1Score === 30
          ? 'Spot on! You think like a computational sociologist. Two research entries unlocked!'
          : 'Great intuition test! Both Opinion Structures and LLM-as-Reviewer are now unlocked on the right.',
        state.r1Score === 30
          ? '全中！你很有计算社会科学直觉，已为你解锁两项研究条目！'
          : '很有意思的直觉对照！《跨社会意见结构》和 LLM-as-Reviewer 已解锁到右侧。'
      );
      updateScore();
      renderUnlocked();
      renderBoard();
    });
    document.getElementById('p2-next-2')?.addEventListener('click', () => goRound(2));
  }

  function renderRound2() {
    const lang = getLabLang();
    const allPicked = DELEGATION_TASKS.every((t) => Boolean(state.r2Choices[t.id]));

    const tasksHtml = DELEGATION_TASKS.map((t) => {
      const picked = state.r2Choices[t.id];
      const feedback = state.r2Done
        ? `<div style="margin-top:8px;font-size:13px;color:#143382;background:#eef4ff;padding:7px 10px;border-radius:8px">${escapeHtml(t.note[lang])}</div>`
        : '';
      return `<div class="p2-task-card">
        <p>${escapeHtml(t.text[lang])}</p>
        <div class="p2-tri-btns">
          <button type="button" class="p2-tri-btn${picked === 'delegate' ? ' is-picked' : ''}" data-task="${t.id}" data-val="delegate">${lang === 'zh' ? '交给 AI 执行' : 'Delegate to AI'}</button>
          <button type="button" class="p2-tri-btn${picked === 'cothink' ? ' is-picked' : ''}" data-task="${t.id}" data-val="cothink">${lang === 'zh' ? '人先 AI 后协同' : 'Co-think (Human→AI)'}</button>
          <button type="button" class="p2-tri-btn${picked === 'human' ? ' is-picked' : ''}" data-task="${t.id}" data-val="human">${lang === 'zh' ? '必须留给自己' : 'Keep Human'}</button>
        </div>
        ${feedback}
      </div>`;
    }).join('');

    board.innerHTML = `
      <p class="p2-round-eyebrow">${lang === 'zh' ? '回合 02 / 04 · 人机分工原则' : 'ROUND 02 / 04 · HUMAN-AI BOUNDARIES'}</p>
      <h2>${lang === 'zh' ? '把什么交给 AI，把什么留给自己？' : 'The Delegation Matrix'}</h2>
      <p class="p2-prompt">${lang === 'zh' ? '为 5 个真实场景选择分工方式，看看你的判断与侯煜欣的 AI 学习产品理念有多契合。' : 'Sort five real builder & learner tasks. Each one maps to a real product or essay Yuxin built.'}</p>
      <div class="p2-task-list">${tasksHtml}</div>
      <div class="p2-cta-row">
        <button type="button" class="p2-cta" id="p2-r2-submit"${allPicked ? '' : ' disabled'}>${lang === 'zh' ? '计算我的判断力保留指数' : 'Score My Delegation Calls'}</button>
        ${state.r2Done ? `<button type="button" class="p2-cta is-secondary" id="p2-next-3">${lang === 'zh' ? '进入第 3 回合：上下文侦探 →' : 'Next: Round 3 · Context Detective →'}</button>` : ''}
      </div>
    `;

    board.querySelectorAll('[data-task]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.r2Choices[btn.dataset.task] = btn.dataset.val;
        renderBoard();
      });
    });

    document.getElementById('p2-r2-submit')?.addEventListener('click', () => {
      let matches = 0;
      DELEGATION_TASKS.forEach((t) => {
        if (state.r2Choices[t.id] === t.ideal) matches += 1;
        state.unlocked.add(t.itemId);
      });
      state.r2Done = true;
      state.r2Score = 10 + matches * 4;
      setTuanzi(
        matches >= 4 ? 'happy' : 'thinking',
        `You matched ${matches}/5 of Yuxin’s product design instincts! Mind Imprint, Lingloom, review-hub & protect-brain are unlocked.`,
        `你与作者的设计直觉匹配了 ${matches}/5！已解锁思维印记、Lingloom、review-hub 与核心随笔。`
      );
      updateScore();
      renderUnlocked();
      renderBoard();
    });
    document.getElementById('p2-next-3')?.addEventListener('click', () => goRound(3));
  }

  function renderRound3() {
    const lang = getLabLang();
    const budgetMax = 12;
    const used = [...state.r3Picked].reduce((sum, id) => sum + (EVIDENCE_CARDS.find((c) => c.id === id)?.cost || 0), 0);

    const blocks = Array.from({ length: budgetMax }, (_, i) => {
      const cls = i < used ? (used > budgetMax ? ' is-warn' : ' is-used') : '';
      return `<span class="p2-tok${cls}" aria-hidden="true"></span>`;
    }).join('');

    const cardsHtml = EVIDENCE_CARDS.map((card) => {
      const picked = state.r3Picked.has(card.id);
      return `<button type="button" class="p2-ev-card${picked ? ' is-picked' : ''}" data-ev="${card.id}">
        <span class="p2-ev-cost">${card.cost} ${lang === 'zh' ? '格上下文' : 'context tokens'}</span>
        <strong>${escapeHtml(card.title[lang])}</strong>
        <span>${escapeHtml(card.desc[lang])}</span>
      </button>`;
    }).join('');

    const revealHtml = state.r3Done ? `
      <div class="p2-reveal-box">
        <h3>${lang === 'zh' ? '证据审阅结果 · 本轮得分：' + state.r3Score + '/30' : 'Audit Verdict · Round Score: ' + state.r3Score + '/30'}</h3>
        <p>${lang === 'zh'
          ? '你选中的证据组合已提交复核：真正能拆穿“仅凭招聘下滑就断定 AI 替代新人”的，是宏观周期（3 格）+ 技能重组（4 格）+ 人员流向与真实任务数据（4 格）= 恰好 11/12 格！这种“在有限上下文里做证据取舍”的机制，正是 EdaDreams 探案原型、review-hub 与《AI 时代的软件劳动市场》共同的内核。'
          : 'To catch the premature causal leap, the strongest 11/12-token bundle pairs Macro Hiring Cycle (3) + Skill Reallocation (4) + Worker Flows & Actual Task Use (4)—skipping viral anecdotes. Turning evidence selection and context limits into active decisions is the exact core connecting EdaDreams, review-hub, and Yuxin’s Software Labor Market analysis.'
        }</p>
        <div class="p2-cta-row">
          <button type="button" class="p2-cta is-secondary" id="p2-next-4">${lang === 'zh' ? '进入第 4 回合：生成你的探索卡 →' : 'Next: Round 4 · Your Field Card →'}</button>
        </div>
      </div>` : '';

    board.innerHTML = `
      <p class="p2-round-eyebrow">${lang === 'zh' ? '回合 03 / 04 · 灵感来自 EdaDreams 与 review-hub' : 'ROUND 03 / 04 · INSPIRED BY EDADREAMS & REVIEW-HUB'}</p>
      <h2>${lang === 'zh' ? '上下文预算侦探：揪出因果跳跃' : 'Context Budget Detective'}</h2>
      <div class="p2-claim-banner">
        <strong>${lang === 'zh' ? '待审阅的 AI 结论：' : 'AI-drafted claim to audit: '}</strong>
        ${lang === 'zh' ? '“美国软件初级岗位招聘下降，这证明 AI 已经直接替代了初级程序员。”' : '“Entry-level software postings dropped sharply—proving AI has directly replaced junior engineers.”'}
      </div>
      <div class="p2-budget-meter">
        <span>${lang === 'zh' ? `上下文预算：${used} / ${budgetMax} 格` : `Context budget: ${used} / ${budgetMax} tokens`}</span>
        <div class="p2-budget-blocks">${blocks}</div>
      </div>
      <div class="p2-evidence-grid">${cardsHtml}</div>
      <div class="p2-cta-row">
        <button type="button" class="p2-cta" id="p2-r3-submit"${state.r3Picked.size > 0 && used <= budgetMax ? '' : ' disabled'}>${lang === 'zh' ? '提交证据组合审阅' : 'Run Evidence Audit'}</button>
      </div>
      ${revealHtml}
    `;

    board.querySelectorAll('[data-ev]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.ev;
        if (state.r3Picked.has(id)) {
          state.r3Picked.delete(id);
        } else {
          const card = EVIDENCE_CARDS.find((c) => c.id === id);
          if (used + (card?.cost || 0) <= budgetMax) {
            state.r3Picked.add(id);
          } else {
            setTuanzi(
              'surprised',
              'Context window full! Drop a noisy card before adding another.',
              '上下文窗口满啦！先取消一张噪音卡片再添加新的证据。'
            );
            return;
          }
        }
        renderBoard();
      });
    });

    document.getElementById('p2-r3-submit')?.addEventListener('click', () => {
      const keyHits = [...state.r3Picked].filter((id) => EVIDENCE_CARDS.find((c) => c.id === id)?.key).length;
      const noiseHits = [...state.r3Picked].length - keyHits;
      state.r3Done = true;
      state.r3Score = Math.max(8, keyHits * 10 - noiseHits * 4);
      state.unlocked.add('edadreams');
      state.unlocked.add('software-labor');
      state.unlocked.add('review-hub');
      setTuanzi(
        keyHits === 3 && noiseHits === 0 ? 'happy' : 'thinking',
        keyHits === 3 && noiseHits === 0
          ? 'Clean audit! Zero noise in the context window—EdaDreams & Software Labor Market unlocked.'
          : 'Audit logged! See how context budgeting connects EdaDreams and the Software Labor Market essay.',
        keyHits === 3 && noiseHits === 0
          ? '漂亮！零噪音证据包，已解锁 EdaDreams 与《AI 时代的软件劳动市场》！'
          : '复核完成！已解锁 EdaDreams 与《AI 时代的软件劳动市场》文章。'
      );
      updateScore();
      renderUnlocked();
      renderBoard();
    });
    document.getElementById('p2-next-4')?.addEventListener('click', () => goRound(4));
  }

  function renderRound4() {
    const lang = getLabLang();
    state.r4Done = true;
    updateScore();

    const persona = PERSONAS[state.persona] || PERSONAS.builder;
    const total = state.r1Score + state.r2Score + state.r3Score + 10;
    const archetype = total >= 75
      ? { en: 'Sovereign Thinker · Sharp Signal Detector', zh: '独立判断者 · 敏锐信号捕手' }
      : total >= 45
      ? { en: 'Reflective Co-Builder · Curious Skeptic', zh: '反思型共建者 · 好奇的审视者' }
      : { en: 'Fast Explorer · Ready for the Live Demos', zh: '敏捷探索者 · 准备直奔实战原型' };

    const personaButtons = Object.entries(PERSONAS).map(([key, p]) => `
      <button type="button" class="p2-choice-btn${state.persona === key ? ' is-picked' : ''}" data-persona="${key}">
        <div>${escapeHtml(p.label[lang])}</div>
        <small style="font-weight:400;opacity:0.85">${escapeHtml(p.desc[lang])}</small>
      </button>
    `).join('');

    const playlistHtml = persona.picks
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((item) => {
        const ext = item.primaryLink.external ? ' target="_blank" rel="noopener"' : '';
        return `<li>
          <a href="${escapeHtml(item.primaryLink.url)}"${ext}>${escapeHtml(item.title[lang])}${item.primaryLink.external ? ' ↗' : ' →'}</a>
          <span style="margin-left:8px;font-family:var(--lab-font-mono);font-size:11px;opacity:0.75">${escapeHtml(item.langBadge[lang])} · ${escapeHtml(item.dateLabel[lang])}</span>
          <p>${escapeHtml(item.summary[lang])}</p>
        </li>`;
      }).join('');

    board.innerHTML = `
      <p class="p2-round-eyebrow">${lang === 'zh' ? '回合 04 / 04 · 你的 2027 探索清单' : 'ROUND 04 / 04 · YOUR 2027 EXPLORER CARD'}</p>
      <h2>${lang === 'zh' ? '选择你的视角，带走一份定制清单' : 'Pick Your Lens, Take a Tailored Playlist'}</h2>
      <div class="p2-persona-grid">${personaButtons}</div>
      <div class="p2-field-card">
        <div style="font-family:var(--lab-font-mono);font-size:11.5px;font-weight:700;color:#1f48b0">${lang === 'zh' ? `判断力档案 · 总分 ${total}/100` : `JUDGMENT ARCHETYPE · SCORE ${total}/100`}</div>
        <h3>${escapeHtml(archetype[lang])}</h3>
        <p style="margin:0;font-size:14px;color:#3c4441">${lang === 'zh' ? `为【${persona.label.zh}】精选的 3 个真实入口：` : `Three real starting points curated for a ${persona.label.en}:`}</p>
        <ul class="p2-playlist">${playlistHtml}</ul>
      </div>
    `;

    board.querySelectorAll('[data-persona]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.persona = btn.dataset.persona;
        const picks = PERSONAS[state.persona]?.picks || [];
        picks.forEach((id) => state.unlocked.add(id));
        renderUnlocked();
        renderBoard();
      });
    });
  }

  function renderBoard() {
    if (state.round === 1) renderRound1();
    else if (state.round === 2) renderRound2();
    else if (state.round === 3) renderRound3();
    else renderRound4();
  }

  function goRound(num) {
    state.round = num;
    updateScore();
    renderBoard();
  }

  document.querySelectorAll('.p2-round-tab').forEach((tab) => {
    tab.addEventListener('click', () => goRound(Number(tab.dataset.round)));
  });

  window.addEventListener('lab:langchange', () => {
    renderBoard();
    renderUnlocked();
  });

  setTuanzi('calm', 'Make your call first—then I’ll reveal the real paper or tool behind it.', '先凭你的直觉作答，我再为你揭晓背后的真实论文与工具。');
  updateScore();
  renderUnlocked();
  renderBoard();
}

initGame();
