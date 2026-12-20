import fs from 'node:fs/promises';
import path from 'node:path';
import { milestones } from '../assets/biography.js';
import { storyCards } from '../assets/companion-stories.js';

export default async function buildLabHouse() {
  const root = process.cwd();
  const sportsRaw = await fs.readFile(path.join(root, 'src/_data/sports.json'), 'utf8');
  const rawSports = JSON.parse(sportsRaw);

  // Flag broken TLS link noted in SITE-REVIEW.md so we never emit a broken outbound URL silently.
  // Personal race split times, elevation gains, and personal stories are recorded as data-only gaps (never as UI labels).
  const races = rawSports.map((r) => {
    const brokenTls = typeof r.url === 'string' && r.url.includes('race.leiut.cn');
    const isTri = /铁人三项|Triathlon/i.test(r.name.en + r.name['zh-CN']);
    return {
      date: r.date,
      name: { en: r.name.en, zh: r.name['zh-CN'] },
      distance: { en: r.distance.en, zh: r.distance['zh-CN'] },
      discipline: isTri
        ? { en: 'Standard Olympic Triathlon · Swim / Bike / Run', zh: '标准距离铁人三项 · 游泳 / 骑行 / 跑步' }
        : { en: 'Mountain & Coastal Trail Running', zh: '山野与海岸越野跑' },
      url: brokenTls ? null : r.url,
      linkNote: brokenTls
        ? {
            en: 'Organizer page omitted (legacy TLS certificate mismatch on race.leiut.cn)',
            zh: '主办方旧页面证书域名不匹配，暂不附外链',
          }
        : null,
      km: Number((r.distance.en.match(/(\d+)\s*km/i) || [])[1] || 0),
      dnf: /DNF/i.test(r.distance.en),
      isGap: true,
      gaps: {
        finishTime: true,
        elevationGain: !isTri,
        personalStory: true,
        resultUrl: Boolean(brokenTls || !r.url),
      },
    };
  });

  const timelineEras = [...milestones]
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .map((m) => ({
      id: m.id,
      group: m.group,
      start: m.start,
      end: m.end,
      period: { en: m.en.period, zh: m['zh-CN'].period },
      kind: { en: m.en.kind, zh: m['zh-CN'].kind },
      title: { en: m.en.title, zh: m['zh-CN'].title },
      description: { en: m.en.description, zh: m['zh-CN'].description },
      links: (m.links || []).map((l) => ({
        url: l.url,
        label: { en: l.en, zh: l['zh-CN'] },
      })),
    }));

  const capsules = storyCards
    .filter((c) => c.id !== 'evaluation')
    .map((c) => ({
      id: c.id,
      face: c.face,
      title: { en: c.en.title, zh: c['zh-CN'].title },
      text: {
        en: c.en.text.replace(/\bHer\b/g, 'Yuxin’s').replace(/\bher\b/g, 'their').replace(/\bShe\b/g, 'Yuxin').replace(/\bshe\b/g, 'they'),
        zh: c['zh-CN'].text.replace(/她的/g, '煜欣的').replace(/她/g, '煜欣'),
      },
      url: c.url,
    }))
    .concat([
      {
        id: 'zrobot',
        face: 6,
        title: { en: 'Voice & chalkboard tutoring tablet', zh: '边讲边写板书的学习平板' },
        text: {
          en: 'Zrobot pairs spoken explanations with synchronized step-by-step chalkboard writing on an AI learning tablet.',
          zh: 'Zrobot 在 AI 学习平板上把语音讲题与同步板书结合起来，让推导步骤跟着声音一步步出现。',
        },
        url: '/projects/zrobot/',
      },
    ]);

  const rooms = [
    {
      id: 'study',
      name: { en: 'The Study', zh: '书房' },
      subtitle: {
        en: 'Books, AI tools, opinion research & essays by the sunlit window',
        zh: '窗边书桌、书架、AI 工具、民意研究与写作笔记',
      },
      badge: { en: 'Room 1 · Study', zh: '1号房 · 书房' },
      accent: '#b85a3a',
      floorPos: { x: 0, z: 0 },
      doors: [
        { to: 'sports', label: { en: 'Sports Room →', zh: '去运动房 →' }, side: 'right' },
        { to: 'fun', label: { en: 'Fun Room →', zh: '去游乐房 →' }, side: 'front' },
      ],
    },
    {
      id: 'sports',
      name: { en: 'Sports & Aid Station', zh: '运动房 · 补给站' },
      subtitle: {
        en: 'Trail ultras, triathlon, CrossFit, mountain maps & personal pace splits',
        zh: '越野跑、铁人三项、CrossFit、山野地图与个人节奏校准',
      },
      badge: { en: 'Room 2 · Sports', zh: '2号房 · 运动房' },
      accent: '#2f6b78',
      floorPos: { x: 1, z: 0 },
      doors: [
        { to: 'study', label: { en: '← Back to Study', zh: '← 回书房' }, side: 'left' },
        { to: 'fun', label: { en: 'Fun Room →', zh: '去游乐房 →' }, side: 'front' },
      ],
    },
    {
      id: 'fun',
      name: { en: 'Fun Room & Mini Park', zh: '游乐房 · 小游乐园' },
      subtitle: {
        en: 'Detective arcade, 涌现FM studio, gashapon, poetry magnets & living garden',
        zh: '探案街机、涌现FM 录音角、团子扭蛋机、诗歌磁贴与花园角落',
      },
      badge: { en: 'Room 3 · Fun Park', zh: '3号房 · 游乐房' },
      accent: '#9a5a82',
      floorPos: { x: 0.5, z: 1 },
      doors: [
        { to: 'study', label: { en: '← Study', zh: '← 回书房' }, side: 'left' },
        { to: 'sports', label: { en: 'Sports Room →', zh: '去运动房 →' }, side: 'right' },
      ],
    },
  ];

  // Every single one of the 23 labCatalog items lives as a purposeful physical object.
  const objects = [
    // === STUDY (17 catalog items) ===
    {
      id: 'obj-mind-imprint',
      catalogId: 'mind-imprint',
      room: 'study',
      kind: 'monitor',
      x: 28, y: 58, z: -112,
      label: { en: 'Thinking-Card Monitor', zh: '思维印记显示器' },
      short: { en: 'Mind Imprint', zh: '思维印记' },
      whyObject: {
        en: 'Main desk monitor open to structured thinking cards that keep human judgment in front.',
        zh: '主书桌显示器，屏幕上是把人类独立判断放在前面的结构化思维卡。',
      },
      tuanziLine: {
        en: 'Write your own hunch first — Mind Imprint only peeks in after you think!',
        zh: '先写下你自己的直觉，思维印记才会在后面轻声提醒！',
      },
      playMode: 'mind-imprint',
    },
    {
      id: 'obj-booky-epub',
      catalogId: 'booky-epub',
      room: 'study',
      kind: 'eink',
      x: -22, y: 58, z: -84,
      label: { en: 'Quiet E-Ink Reader', zh: '墨水屏阅读器' },
      short: { en: 'Booky Lab / EPUB', zh: 'Booky 阅读器' },
      whyObject: {
        en: 'A matte cream e-ink slab on the desk — calm book typography with an unobtrusive AI reading companion.',
        zh: '书桌左侧的暖纸墨水屏：安静的纸书排版，配一位不喧宾夺主的阅读伴侣。',
      },
      tuanziLine: {
        en: 'Tap any line on this e-ink reader to highlight it without breaking the quiet.',
        zh: '点一下墨水屏里的句子，就能安静地划线写批注。',
      },
      playMode: 'eink-reader',
    },
    {
      id: 'obj-dailynuts',
      catalogId: 'dailynuts',
      room: 'study',
      kind: 'newspaper',
      x: 92, y: 58, z: -82,
      label: { en: 'Morning Paper · DailyNuts', zh: '每日晨报 · DailyNuts' },
      short: { en: 'DailyNuts', zh: 'DailyNuts 晨报' },
      whyObject: {
        en: 'Freshly folded morning newspaper delivered every dawn by GitHub Actions.',
        zh: '每天清晨由 GitHub Actions 自动投递到书桌角的双语 AI 晨报。',
      },
      tuanziLine: {
        en: 'Extra, extra! Fresh arXiv & GitHub digests folded right beside the tea mug.',
        zh: '号外号外！刚出炉的 arXiv 和 GitHub 晨报就折在茶杯旁边。',
      },
      playMode: 'newspaper',
    },
    {
      id: 'obj-lingloom',
      catalogId: 'lingloom',
      room: 'study',
      kind: 'flashcard-box',
      x: -110, y: 42, z: 32,
      label: { en: 'Wooden Flashcard Box', zh: '木质词卡盒 · Lingloom' },
      short: { en: 'Lingloom', zh: 'Lingloom 词卡' },
      whyObject: {
        en: 'Tabbed wooden index box for Japanese, Spanish, and French curiosity cards with FSRS spacing.',
        zh: '带日/西/法三色标签的木质索引盒，装着从兴趣出发的间隔重复词卡。',
      },
      tuanziLine: {
        en: 'Flip a Japanese, Spanish, or French curiosity card from the wooden drawer!',
        zh: '从木盒里抽一张日语、西语或法语兴趣词卡翻翻看！',
      },
      playMode: 'flashcards',
    },
    {
      id: 'obj-vocab-builder',
      catalogId: 'vocab-builder',
      room: 'study',
      kind: 'word-ring',
      x: -74, y: 42, z: 48,
      label: { en: 'Pocket Word-Card Ring', zh: '随身生词卡环' },
      short: { en: 'vocab-builder', zh: 'vocab-builder' },
      whyObject: {
        en: 'Brass keyring of textbook-unit phonics cards (sh·ee·p, sh·i·p, c·a·t·s) tucked inside the side-table drawer.',
        zh: '收纳在边桌抽屉里的教材单元自然拼读词卡环（sh·ee·p 等音节块拆分与掌握度唤醒）。',
      },
      tuanziLine: {
        en: 'Swing the brass ring to inspect real Unit 1 “On the Farm” phonics cards from vocab-builder!',
        zh: '拨动黄铜卡环，翻看 vocab-builder 第一单元《On the Farm》的真实自然拼读拆分词卡！',
      },
      playMode: 'vocab-cloze',
    },
    {
      id: 'obj-knoweia',
      catalogId: 'knoweia',
      room: 'study',
      kind: 'laptop',
      x: -88, y: 58, z: -102,
      label: { en: 'Socratic Coding Laptop', zh: '苏格拉底编程笔记本' },
      short: { en: 'Knoweia', zh: 'Knoweia' },
      whyObject: {
        en: 'Compact laptop running a local Python tutor that asks guiding questions instead of spoiling code.',
        zh: '运行本地 Python 智能体的副机，只启发思路、不直接剧透答案。',
      },
      tuanziLine: {
        en: 'Ask Knoweia for help and watch it nudge you with a Socratic question!',
        zh: '向 Knoweia 求助，看它如何用苏格拉底式提问引导你！',
      },
      playMode: 'socratic-console',
    },
    {
      id: 'obj-lit-flow',
      catalogId: 'lit-flow',
      room: 'study',
      kind: 'pinboard',
      x: -84, y: 122, z: -156,
      label: { en: 'Literature Topic Pinboard', zh: '文献脉络软木板 · LitFlow' },
      short: { en: 'LitFlow', zh: 'LitFlow' },
      whyObject: {
        en: 'Cork pinboard with colored strings connecting reading notes straight into a literature review.',
        zh: '钉满文献便签与彩色连线的软木板，让笔记保留出处并长成综述。',
      },
      tuanziLine: {
        en: 'Follow the red thread from raw reading notes straight into a review paragraph.',
        zh: '顺着软木板上的红线，看零散笔记如何长成带出处的综述。',
      },
      playMode: 'lit-tree',
    },
    {
      id: 'obj-claude-coach',
      catalogId: 'claude-coach',
      room: 'study',
      kind: 'whistle-log',
      x: 118, y: 58, z: -108,
      label: { en: 'Habit Log & Brass Whistle', zh: '协作习惯本与黄铜哨' },
      short: { en: 'Claude Coach', zh: 'Claude Coach' },
      whyObject: {
        en: 'A small coach whistle resting on a trace notebook — grounded workflow suggestions from real history.',
        zh: '压在协作复盘本上的黄铜哨，基于真实痕迹给出克制的协作习惯建议。',
      },
      tuanziLine: {
        en: 'Tweet! Good AI habits come from reviewing real collaboration traces.',
        zh: '嘀——好的 AI 协作习惯，来自对真实工作记录的复盘。',
      },
      playMode: 'habit-log',
    },
    {
      id: 'obj-opinion-structures',
      catalogId: 'opinion-structures',
      room: 'study',
      kind: 'survey-phone',
      x: 96, y: 42, z: 36,
      label: { en: 'Survey Stack & Phone Feed', zh: '纸质问卷摞 × 手机社媒流' },
      short: { en: 'Opinion Structures', zh: '跨社会意见结构' },
      whyObject: {
        en: 'A neat stack of paper questionnaires right next to a glowing social-media feed — comparing both worlds across the US, Europe, and China.',
        zh: '一摞代表性纸质问卷紧挨着发亮的社交媒体手机屏——对照美欧中九类政策意见的结构差异。',
      },
      tuanziLine: {
        en: 'Guess first: do societies look more alike in surveys or on social media?',
        zh: '先猜一猜：不同社会在问卷里更像，还是在社交媒体上更像？',
      },
      playMode: 'opinion-guess',
    },
    {
      id: 'obj-llm-as-reviewer',
      catalogId: 'llm-as-reviewer',
      room: 'study',
      kind: 'clipboard-stamp',
      x: 132, y: 42, z: 62,
      label: { en: 'Referee Clipboard & Stamp', zh: '评审夹板与红印章' },
      short: { en: 'LLM-as-Reviewer', zh: 'LLM-as-Reviewer' },
      whyObject: {
        en: 'A reviewer clipboard with a red ink stamp: testing whether LLMs judge survey realism better than they generate it.',
        zh: '配着红印章的评审夹板：检验大模型当“民调评判者”是否比直接“生成答案”更靠谱。',
      },
      tuanziLine: {
        en: 'Stamp! Sometimes judging a distribution beats generating one from scratch.',
        zh: '盖章！很多时候，让模型评审分布比直接生成样本更贴近真实。',
      },
      playMode: 'reviewer-stamp',
    },
    {
      id: 'obj-trust-imputation',
      catalogId: 'trust-imputation',
      room: 'study',
      kind: 'ledger-lens',
      x: 78, y: 42, z: 74,
      label: { en: 'Survey Ledger & Loupe', zh: 'CFPS 民调台账与放大镜' },
      short: { en: 'Trust Imputation', zh: '国际信任插补' },
      whyObject: {
        en: 'A bound CFPS survey ledger under a brass loupe, inspecting missing-not-at-random attitude cells.',
        zh: '黄铜放大镜下的 CFPS 纵贯调查台账，检验非随机缺失与本土语境编码。',
      },
      tuanziLine: {
        en: 'Peek through the loupe at the blank survey cells — whose context fills them in?',
        zh: '透过放大镜看看缺失的民调格子——不同模型填进去的是谁的语境？',
      },
      playMode: 'imputation-grid',
    },
    {
      id: 'obj-nlp-review',
      catalogId: 'nlp-review',
      room: 'study',
      kind: 'atlas-book',
      x: -144, y: 88, z: -72,
      label: { en: 'NLP Methods Atlas', zh: '社科 NLP 方法大典' },
      short: { en: 'NLP Review (CJS)', zh: 'NLP 综述' },
      whyObject: {
        en: 'A thick teal linen-bound volume on the middle shelf mapping classic text methods to LLMs.',
        zh: '书架中层的厚实青色布面精装书，串联从传统文本分析到大模型的社科方法地图。',
      },
      tuanziLine: {
        en: 'A full methods map from dictionaries and topic models all the way to LLMs.',
        zh: '从词典、主题模型一路到大模型验证的社会科学 NLP 完整图谱。',
      },
      playMode: 'nlp-map',
    },
    {
      id: 'obj-friends-polarization',
      catalogId: 'friends-polarization',
      room: 'study',
      kind: 'network-mobile',
      x: -44, y: 124, z: 10,
      label: { en: 'Brass Network Mobile', zh: '黄铜社交网络悬饰' },
      short: { en: 'Friends Polarization', zh: '朋友极化效应' },
      whyObject: {
        en: 'A hanging brass mobile of connected nodes — showing how hub topology skews who you see online.',
        zh: '悬在书房里的黄铜节点挂饰：直观展示无标度网络里的中心节点如何放大极化感知。',
      },
      tuanziLine: {
        en: 'Why do your online neighbors look louder than average? Spin the network hubs!',
        zh: '为什么网上的邻居总显得更极端？切换中心节点视角看看！',
      },
      playMode: 'network-bias',
    },
    {
      id: 'obj-policy-diffusion',
      catalogId: 'policy-diffusion',
      room: 'study',
      kind: 'scroll-tube',
      x: -144, y: 24, z: -102,
      label: { en: '20-Year Policy Map Scroll', zh: '二十年政策扩散卷轴' },
      short: { en: 'Policy Diffusion', zh: '政策扩散研究' },
      whyObject: {
        en: 'A rolled archival map of 14,500+ policy texts from Tsinghua roots (2022–2023).',
        zh: '收在书架底层的档案卷轴，记录清华时期对 14,500 余份政策文本的量化扩散追踪。',
      },
      tuanziLine: {
        en: 'Unroll 20 years of talent & education policy networks from Yuxin’s Tsinghua years.',
        zh: '展开清华时期的卷轴，看二十年间人才与教育政策的府际扩散网络。',
      },
      playMode: 'policy-scroll',
    },
    {
      id: 'obj-review-hub',
      catalogId: 'review-hub',
      room: 'study',
      kind: 'red-pen-pad',
      x: 56, y: 58, z: -76,
      label: { en: 'Red-Ink Review Desk Pad', zh: '红笔审阅台垫 · review-hub' },
      short: { en: 'review-hub', zh: 'review-hub' },
      whyObject: {
        en: 'An editorial proof pad with red pen marks organizing human-AI collaborative review.',
        zh: '画满红笔批注的校样台垫：当 AI 写得比人看还快，审阅流程该怎么设计？',
      },
      tuanziLine: {
        en: 'Check off all 4 pillars of human-AI review before stamping approved!',
        zh: '在盖下通过章前，先逐项核对人机协同审阅的四道关卡！',
      },
      playMode: 'review-checklist',
    },
    {
      id: 'obj-software-labor',
      catalogId: 'software-labor',
      room: 'study',
      kind: 'balance-scale',
      x: -10, y: 42, z: 72,
      label: { en: 'Evidence Balance Scale', zh: '证据天平与招聘剪报' },
      short: { en: 'Software Labor', zh: '软件劳动市场' },
      whyObject: {
        en: 'A small brass scale weighing descriptive hiring trends against premature AI-causation claims.',
        zh: '一架小小黄铜天平，一边放招聘相关性，一边检验草率的 AI 替代因果断言。',
      },
      tuanziLine: {
        en: 'Weigh each headline on the scale: descriptive trend or proven AI causation?',
        zh: '把流行说法放到天平上称一称：是招聘现象，还是被证明的 AI 因果？',
      },
      playMode: 'labor-scale',
    },
    {
      id: 'obj-mass-notes',
      catalogId: 'mass-notes',
      room: 'study',
      kind: 'spiral-notebook',
      x: -54, y: 58, z: -74,
      label: { en: 'Graph-Paper Spiral Notebook', zh: '方格实验笔记本 · MASS' },
      short: { en: 'MASS Notes', zh: 'MASS 笔记' },
      whyObject: {
        en: 'Open spiral lab notebook dissecting how multi-agent trajectories distill back into base models.',
        zh: '摊开的方格实验笔记，逐行拆解多智能体协作轨迹如何沉淀为模型能力。',
      },
      tuanziLine: {
        en: 'Flip between Round 1 and Round 2 in the margin notes to audit the real gain.',
        zh: '翻看实验本里的第一轮与第二轮拆解，核对真实的提升与边界。',
      },
      playMode: 'mass-audit',
    },

    // === SPORTS ROOM (2 catalog items + real races + 2 secrets) ===
    {
      id: 'obj-personal-benchmark',
      catalogId: 'personal-benchmark',
      room: 'sports',
      kind: 'stopwatch',
      x: -58, y: 52, z: -98,
      label: { en: 'Pace Stopwatch & Split Board', zh: '个人配速秒表 · 模型基准' },
      short: { en: 'Personal Benchmark', zh: '个性化 Benchmark' },
      whyObject: {
        en: 'A mechanical runner’s stopwatch: public leaderboards are someone else’s course — time models on your own splits.',
        zh: '挂在补给墙上的机械秒表：公共榜单跑的是别人的赛道，用你自己的任务测配速才算数。',
      },
      tuanziLine: {
        en: 'Click to calibrate your own split times instead of trusting generic leaderboards!',
        zh: '点开秒表校准你自己的任务配速，别再盲信通用大模型榜单！',
      },
      playMode: 'benchmark-splits',
    },
    {
      id: 'obj-protect-brain',
      catalogId: 'protect-brain',
      room: 'sports',
      kind: 'kettlebell-board',
      x: 92, y: 42, z: 36,
      label: { en: 'Kettlebell & “Thinking Muscles” Board', zh: '壶铃与「思考肌肉」训练板' },
      short: { en: 'What to Keep vs. Delegate', zh: '把什么留给自己' },
      whyObject: {
        en: 'CrossFit kettlebell beside a gym chalkboard asking: which thinking muscles must you refuse to outsource to AI?',
        zh: 'CrossFit 壶铃旁的训练黑板：当 AI 接手越来越多执行，哪些思考肌肉必须自己练？',
      },
      tuanziLine: {
        en: 'Never skip brain day! Sort which tasks to delegate and which muscles to train.',
        zh: '练腿也练脑！分一分哪些任务交给 AI，哪些肌肉必须留给自己练。',
      },
      playMode: 'muscle-sorter',
    },

    // === FUN ROOM (4 catalog items + 2 secrets) ===
    {
      id: 'obj-edadreams',
      catalogId: 'edadreams',
      room: 'fun',
      kind: 'arcade',
      x: -112, y: 52, z: -102,
      label: { en: 'EdaDreams Detective Arcade', zh: 'EdaDreams 探案街机' },
      short: { en: 'EdaDreams', zh: 'EdaDreams 街机' },
      whyObject: {
        en: 'A glowing retro CRT arcade cabinet running Yuxin’s AI-context-budget mystery game.',
        zh: '闪着荧光绿屏幕的复古街机，运行着把上下文预算做成玩法的 AI 探案游戏。',
      },
      tuanziLine: {
        en: 'Insert coin! You have 10 context tokens to crack the case — pick clues wisely!',
        zh: '投币开局！你只有 10 格上下文预算，谨慎挑选线索破案吧！',
      },
      playMode: 'edadreams-case',
    },
    {
      id: 'obj-podcast-cutter',
      catalogId: 'podcast-cutter',
      room: 'fun',
      kind: 'podcast-booth',
      x: 84, y: 54, z: -96,
      label: { en: '涌现FM Mic & Tape Deck', zh: '涌现FM 麦克风与磁带剪辑台' },
      short: { en: 'Podcast Cutter · 涌现FM', zh: '播客剪辑 · 涌现FM' },
      whyObject: {
        en: 'Broadcast microphone and reel-to-reel deck for 涌现FM (cohosted as 小猴monkey) and timestamped editing skills.',
        zh: '小猴monkey 共同主持《涌现FM》的广播麦与开盘剪辑机，也是播客自动剪辑 Skills 的诞生地。',
      },
      tuanziLine: {
        en: 'On air! Review AI-proposed cuts on the waveform before the script slices.',
        zh: '正在录音！先在波形上复核 AI 提议的剪辑点，再交给脚本执行。',
      },
      playMode: 'podcast-deck',
    },
    {
      id: 'obj-garden-wasteland',
      catalogId: 'garden-wasteland',
      room: 'fun',
      kind: 'terrarium',
      x: 108, y: 40, z: 46,
      label: { en: 'Sunlit Glass Terrarium', zh: '微景观花园玻璃罩' },
      short: { en: 'Wasteland Garden', zh: '荒原花园' },
      whyObject: {
        en: 'A living miniature garden under glass — the spirit of tending a personal corner of the internet.',
        zh: '玻璃罩里的活体微花园——把个人网站当成能发呆、种草与漫游的花园来照料。',
      },
      tuanziLine: {
        en: 'Water the little sprout to watch a line bloom from Yuxin’s personal garden essay.',
        zh: '给玻璃罩里的小芽浇浇水，看《荒原花园》里的句子慢慢开花。',
      },
      playMode: 'garden-terrarium',
    },
    {
      id: 'obj-time-essay',
      catalogId: 'time-essay',
      room: 'fun',
      kind: 'hourglass',
      x: 14, y: 44, z: 68,
      label: { en: '33⅓ RPM Vinyl Record & Hourglass', zh: '黑胶唱片与黄铜沙漏' },
      short: { en: 'Learn About Time', zh: '时间随笔' },
      whyObject: {
        en: 'A slow-spinning 33⅓ RPM vinyl record beside the brass hourglass — honoring unhurried human cadence next to fast AI builds.',
        zh: '摆在沙漏旁的 33⅓ 转黑胶唱片与木质唱机：在飞速演进的技术旁边，留给时间、悲伤与前行的缓慢转速。',
      },
      tuanziLine: {
        en: 'Slide the vinyl out of its sleeve and drop the needle to spin “This Is How I Learn About Time.”',
        zh: '把黑胶从封套里抽出来放上唱盘，落下唱针，听一段《This Is How I Learn About Time》。',
      },
      playMode: 'vinyl-record',
    },
  ];

  // 8 Discoverable Secrets ("Found X/8 secrets")
  const secrets = [
    {
      id: 'secret-photo-album',
      room: 'study',
      kind: 'photo-album',
      x: 138, y: 26, z: -128,
      title: { en: 'Window-Seat Photo Album', zh: '窗台皮面相册' },
      hint: {
        en: 'Peek near the sunlit Study window seat — a leather-bound album is tucked beside the desk.',
        zh: '去书房窗边瞧瞧，桌旁悄悄压着一本皮面相册。',
      },
      tuanziReaction: {
        en: 'Ooh, you found the Window-Seat Album! Portrait and real archive snapshots from Mind Imprint, EPUB Reader, and LitFlow!',
        zh: '哇，你找到了窗边的皮面相册！里面夹着近照，以及思维印记、桌面阅读器和 LitFlow 的真实档案快照！',
      },
      playMode: 'photo-album',
    },
    {
      id: 'secret-time-machine',
      room: 'study',
      kind: 'time-machine',
      x: -146, y: 40, z: 96,
      title: { en: 'Brass Time Machine (2015–2027)', zh: '黄铜时光机 (2015–2027)' },
      hint: {
        en: 'In the Study’s front-left corner sits a humming brass dial cabinet with nixie numbers.',
        zh: '书房左前角有台嗡嗡作响的黄铜旋钮柜，亮着辉光管年份。',
      },
      tuanziReaction: {
        en: 'Woooosh! Dial from 2015 Tsinghua through Higgz CTO, Guizhou & PEER, PKU PhD, and 2026–27 Princeton!',
        zh: '咻——拨动年份旋钮，从 2015 清华一路穿越到悉之教育 CTO、公益实践、北大读博与普林斯顿访学！',
      },
      playMode: 'time-machine',
    },
    {
      id: 'secret-bookshelf',
      room: 'study',
      kind: 'secret-book',
      x: -142, y: 126, z: -26,
      title: { en: 'Tilted Crimson Book · Reading Shelf', zh: '倾斜红书暗格 · 书单' },
      hint: {
        en: 'One bright crimson spine on the tall Study bookshelf is sticking out slightly — pull it!',
        zh: '书房高书架上有一本微微探出头的深红色书脊，拉一下试试！',
      },
      tuanziReaction: {
        en: 'Click! A secret shelf swung open — Yiyun Li, David Freedman, Little & Rubin, and Yuxin’s CJS review!',
        zh: '咔哒！书架暗格弹开了——李翊云、Freedman、Little & Rubin，还有煜欣发表在 CJS 的综述都在这儿！',
      },
      playMode: 'bookshelf',
    },
    {
      id: 'secret-desk-tea',
      room: 'study',
      kind: 'tea-mug',
      x: 112, y: 60, z: -124,
      title: { en: 'Steaming Tea Mug & Window Latch', zh: '热茶杯与雨窗开关' },
      hint: {
        en: 'Tap the warm steaming terracotta mug next to the Study window.',
        zh: '轻轻点一下书房窗边那只冒着热气的陶土茶杯。',
      },
      tuanziReaction: {
        en: 'Sip~ Pull the brass window latches to change the sky, and read the 30-minute block notes on the coaster!',
        zh: '咕嘟一口热茶～拨动黄铜窗扣能切换窗外天色，杯垫上还记着半小时工作法与留白笔记！',
      },
      playMode: 'desk-tea',
    },
    {
      id: 'secret-aid-station',
      room: 'sports',
      kind: 'aid-station',
      x: -12, y: 42, z: 18,
      title: { en: 'Aid Station Table · Cups & Oranges', zh: '越野补给站 · 纸杯与甜橙' },
      hint: {
        en: 'Visit the Sports Room’s center camp table stocked with water cups and orange slices.',
        zh: '去运动房中央的折叠补给桌看看，摆着纸杯和切好的甜橙！',
      },
      tuanziReaction: {
        en: 'Refuel stop! Orange slice + electrolytes — and all 9 of Yuxin’s real 2025–2026 races!',
        zh: '进站补给！来片甜橙配电解质水，顺便翻看煜欣 2025–2026 全部 9 场真实参赛记录！',
      },
      playMode: 'aid-station',
    },
    {
      id: 'secret-trail-map',
      room: 'sports',
      kind: 'trail-map',
      x: 34, y: 122, z: -156,
      title: { en: 'Gold Pin · China Trail Map', zh: '山野等高线地图金钉' },
      hint: {
        en: 'On the Sports Room back wall, a glowing gold pin marks Dalian 100 & Shennongjia 70 km.',
        zh: '运动房后墙的等高线地图上，有枚闪闪发亮的金色路线图钉。',
      },
      tuanziReaction: {
        en: '351+ km across mountains & coastlines! Tap any peak pin to inspect the course.',
        zh: '累计 351+ 公里山野与海岸赛道！点任意一枚山峰图钉查看路线。',
      },
      playMode: 'trail-map',
    },
    {
      id: 'secret-gashapon',
      room: 'fun',
      kind: 'gashapon',
      x: -22, y: 44, z: -108,
      title: { en: 'Tuanzi Gashapon Machine', zh: '团子扭蛋机' },
      hint: {
        en: 'In the Fun Room, look for the glass-dome capsule machine filled with colorful spheres.',
        zh: '游乐房中央摆着一台透明圆顶扭蛋机，里面滚满了彩色胶囊！',
      },
      tuanziReaction: {
        en: 'Clunk-clatter! Turn the crank to pop a real story capsule from Yuxin’s journey!',
        zh: '咔嗒咕噜！拧动旋钮，随机掉出一颗记录煜欣经历的真实故事扭蛋！',
      },
      playMode: 'gashapon',
    },
    {
      id: 'secret-poetry-magnets',
      room: 'fun',
      kind: 'poetry-board',
      x: -146, y: 112, z: 32,
      title: { en: 'Shiguang Poetry Magnet Board', zh: '是光诗歌磁贴板' },
      hint: {
        en: 'On the Fun Room’s left wall hangs a pastel magnetic board covered in tiny word tiles.',
        zh: '游乐房左墙挂着一块贴满彩色词句磁贴的淡绿磁力板。',
      },
      tuanziReaction: {
        en: 'Honoring Yuxin’s 2022–2024 Shiguang Poetry volunteer years — tap tiles to compose a poem!',
        zh: '致敬煜欣 2022–2024 在「是光诗歌」做志愿产品经理的时光——点磁贴拼首小诗吧！',
      },
      playMode: 'poetry-magnets',
    },
  ];

  // Real images mined from tracked repo assets + quiet unlabelled empty mounts recorded as data-only gaps (isGap: true)
  const photoPlaceholders = [
    {
      id: 'photo-portrait',
      isGap: false,
      sourcePath: 'src/assets/portrait.jpg',
      src: '/assets/portrait.jpg',
      date: { en: '2026 · Portrait (PKU & Princeton)', zh: '2026 · 个人近照（北大 / 普林斯顿）' },
      caption: {
        en: 'Yuxin Hou — PhD candidate in Computational Sociology at Peking University, Visiting Student Research Collaborator at Princeton (2026–2027), AI product builder, and 涌现FM cohost.',
        zh: '侯煜欣——北京大学计算社会学博士生、普林斯顿大学访问学生研究合作者（2026–2027）、AI 独立产品开发者与《涌现FM》主播。',
      },
    },
    {
      id: 'photo-mind-imprint',
      isGap: false,
      sourcePath: 'content/projects/mind-imprint/pro-project.png',
      src: '/projects/mind-imprint/pro-project.png',
      date: { en: '2026-06 · Mind Imprint Pro', zh: '2026-06 · 思维印记 Pro 工作台' },
      caption: {
        en: 'Mind Imprint (The Mark of Thinking) — project timeline and Socratic guidance workspace built zero-to-one with four collaborating agents.',
        zh: '独立从 0 到 1 设计开发的「思维印记」Pro 研究项目管理与指导对话实拍，保留学生选题、证据与思考轨迹。',
      },
    },
    {
      id: 'photo-epub-reader',
      isGap: false,
      sourcePath: 'content/projects/epub-reader-tauri/reader.png',
      src: '/projects/epub-reader-tauri/reader.png',
      date: { en: '2026-04 · Desktop EPUB Reader', zh: '2026-04 · 桌面阅读器历史界面' },
      caption: {
        en: 'Historical desktop book-reader build supplied by Yuxin — pairing quiet book typography with local Markdown notes and reading discussion.',
        zh: '作者保存的历史桌面阅读器实拍：以安静的正文阅读为中心，按需展开本地笔记与围绕书页内容的讨论。',
      },
    },
    {
      id: 'photo-litflow',
      isGap: false,
      sourcePath: 'content/projects/lit-flow/reading.jpg',
      src: '/projects/lit-flow/reading.jpg',
      date: { en: '2025-11 · LitFlow Reading View', zh: '2025-11 · LitFlow 文献阅读视图' },
      caption: {
        en: 'LitFlow web workbench — linking paper metadata and reading excerpts to a multi-theme outline tree before drafting a review.',
        zh: 'LitFlow 在线工作台实拍：左侧主题树与中间带出处的文献摘录卡片并置，让同一条笔记服务多处综述论证。',
      },
    },
    {
      id: 'photo-gap-trails-campus',
      isGap: true,
      gapCategory: 'personal-photos-trails-and-campus',
      gapNeeded: {
        en: 'Personal life photos from 2025–2026 trail races (Dalian 100 / Shennongjia 70 km / Siguniang) and Tsinghua, PKU, or Princeton campus walks, with dates and short captions.',
        zh: '待作者补充个人生活照（一）：2025–2026 越野跑赛道/冲线照（如神农架 70 km、四姑娘山、大连 100）及清华、北大或普林斯顿校园生活随拍（附日期与一句说明）。',
      },
      src: null,
      date: { en: '2025–2026 · Album Mount V', zh: '2025–2026 · 相册第五页留白' },
      caption: { en: '—', zh: '—' },
    },
    {
      id: 'photo-gap-desk-podcast',
      isGap: true,
      gapCategory: 'personal-photos-desk-and-podcast',
      gapNeeded: {
        en: 'Personal life photos of Yuxin’s real desk setup and recording 涌现FM (or original Tuanzi sketches), with dates and short captions.',
        zh: '待作者补充个人生活照（二）：真实书桌桌面日常、录制《涌现FM》现场或团子手绘原稿照片（附日期与一句说明）。',
      },
      src: null,
      date: { en: '2025–2026 · Album Mount VI', zh: '2025–2026 · 相册第六页留白' },
      caption: { en: '—', zh: '—' },
    },
  ];

  // Real books & monographs explicitly authored, quoted, or cited across Yuxin's essays, papers, and reading lists,
  // plus one uninscribed linen spine representing the data-only gap for Yuxin's 10-20 personal leisure reading favorites.
  const bookPlaceholders = [
    {
      id: 'book-yiyun-li',
      isGap: false,
      sourcePath: 'content/blog/to-garden-this-world-from-a-wasteland/index.md',
      spineColor: '#7a3b2e',
      title: { en: 'Things in Nature Merely Grow', zh: 'Things in Nature Merely Grow' },
      author: { en: 'Yiyun Li · Farrar, Straus and Giroux (2025)', zh: '李翊云 (Yiyun Li) · FSG (2025)' },
      note: {
        en: 'Quoted directly in “To Garden This World from a Wasteland”: “Things in nature merely grow” — the literary anchor behind rebuilding this website as a personal garden rather than a store.',
        zh: '在随笔《To Garden This World from a Wasteland》中直接引用：“Things in nature merely grow.”——启发将个人网站建成任念头自然生长的花园，而非陈列橱窗。',
      },
    },
    {
      id: 'book-freedman',
      isGap: false,
      sourcePath: 'content/blog/review-hub/index.md',
      spineColor: '#2f6b78',
      title: { en: 'Statistical Models and Shoe Leather', zh: 'Statistical Models and Shoe Leather' },
      author: { en: 'David A. Freedman (1991)', zh: 'David A. Freedman (1991)' },
      note: {
        en: 'Cited in the review-hub essay as the reading that reshaped its review engine: checking not merely whether text matches result tables, but whether research design and shoe-leather evidence establish the claim.',
        zh: '在《review-hub》一文中专门记述：这一阅读直接推动了审阅系统后续的设计调整——不仅核对陈述与结果表是否一致，更要追问证据与研究设计是否真正确立了结论。',
      },
    },
    {
      id: 'book-little-rubin',
      isGap: false,
      sourcePath: 'https://github.com/houx15/data-imputation-reading-list',
      spineColor: '#4f7a57',
      title: { en: 'Statistical Analysis with Missing Data (3rd ed.)', zh: 'Statistical Analysis with Missing Data (3rd ed.)' },
      author: { en: 'Roderick J. A. Little & Donald B. Rubin (2019)', zh: 'Roderick J. A. Little & Donald B. Rubin (2019)' },
      note: {
        en: 'Anchors Yuxin’s public data-imputation-reading-list repository and sets the classical missing-data baseline for the CFPS international trust LLM imputation study (QJIP 2025/2026).',
        zh: '公开仓库 data-imputation-reading-list 的首部基石著作，为《国际政治科学》CFPS 国际信任民调缺失值插补研究提供了经典缺失机制参照系。',
      },
    },
    {
      id: 'book-cjs-nlp',
      isGap: false,
      sourcePath: 'src/_data/papers.json#nlp-review',
      spineColor: '#3e5c76',
      title: { en: 'NLP for Social Science Research (CJS 2025)', zh: '社会科学研究中的自然语言处理综述 (CJS 2025)' },
      author: { en: 'Yuxin Hou & Junming Huang · CJS 11(1)', zh: '侯煜欣、黄俊铭 · CJS 11(1), 121–157' },
      note: {
        en: 'Own 37-page published review in Chinese Journal of Sociology mapping dictionaries, embeddings, and generative LLMs across empirical social-science workflows.',
        zh: '发表于 Chinese Journal of Sociology 的 37 页英文系统综述，串起词典法、稠密表征与生成式大模型在实证社科中的方法图谱。',
      },
    },
    {
      id: 'book-normal-tech',
      isGap: false,
      sourcePath: 'content/blog/ai-long-run-economic-development/index.md',
      spineColor: '#7c5116',
      title: { en: 'AI as Normal Technology', zh: 'AI as Normal Technology' },
      author: { en: 'Arvind Narayanan & Sayash Kapoor (2025)', zh: 'Arvind Narayanan & Sayash Kapoor (2025)' },
      note: {
        en: 'Discussed in “Long-Run Growth and Job Opportunities in the AI Era”: why model capability, usable product design, and real organizational adoption move on distinct clocks.',
        zh: '在《AI 时代的长期增长与工作机会》中展开讨论：区分模型能力提升、可用产品形态与组织流程真正落地之间的时间差与制度成本。',
      },
    },
    {
      id: 'book-gap-personal-list',
      isGap: true,
      gapCategory: 'personal-bookshelf-favorites',
      gapNeeded: {
        en: '10–20 personal books Yuxin loves (novels, poetry, sociology, design, endurance/trail running) + 1 personal sentence on each.',
        zh: '待作者补充 10–20 本个人私藏书单（文学、诗歌、社会学、设计、跑步/户外等非论文引用读物，每本附书名、作者与一句话个人感受）。',
      },
      spineColor: '#5e493a',
      title: { en: '', zh: '' },
      author: { en: '', zh: '' },
      note: { en: '', zh: '' },
    },
  ];

  // Data-only inventory of unfilled personal material gaps (never rendered as UI placeholder labels; mirrored in docs/lab-previews/materials-v1.md)
  const missingPersonalMaterials = [
    {
      id: 'gap-books',
      isGap: true,
      room: 'study',
      objectId: 'secret-bookshelf',
      area: { en: 'Study · Bookshelf Personal Reading List', zh: '书房 · 书架个人阅读书单' },
      need: {
        en: '10–20 personal books read outside academic citations (title, author, and 1 personal sentence each).',
        zh: '10–20 本论文引用之外的个人爱书（书名、作者 + 一句话个人感受）。',
      },
    },
    {
      id: 'gap-photos',
      isGap: true,
      room: 'study',
      objectId: 'secret-photo-album',
      area: { en: 'Study · Personal Life Photographs', zh: '书房 · 相册个人生活照片' },
      need: {
        en: '5–10 personal life photos with dates & captions (trail race summits/finishes, Tsinghua/PKU/Princeton campus moments, real desk, 涌现FM recording).',
        zh: '5–10 张个人生活照配日期与短说明（越野冲线、清华/北大/普林斯顿校园、真实书桌、《涌现FM》录音；当前已填入个人近照及 3 张真实项目历史实拍）。',
      },
    },
    {
      id: 'gap-desk',
      isGap: true,
      room: 'study',
      objectId: 'secret-desk-tea',
      area: { en: 'Study · Physical Desk Companions', zh: '书房 · 真实书桌实体小物' },
      need: {
        en: '3–5 physical objects on Yuxin’s real desk (actual tea/coffee & mug, keyboard, headphones, desk plushie/plant). Software & 30-min block workflow already filled from claude-work-habits.',
        zh: '3–5 件真实书桌上的实体小物（常喝的茶/咖啡与杯子、键盘、耳机、绿植或玩偶；软件环境与 16×30 分钟 block 工作笔记已据实填入）。',
      },
    },
    {
      id: 'gap-races',
      isGap: true,
      room: 'sports',
      objectId: 'secret-aid-station',
      area: { en: 'Sports Room · Race Finish Splits, Elevation & Memories', zh: '运动房 · 9 场赛事完赛用时、爬升与现场故事' },
      need: {
        en: 'Official finish times, elevation gains, and 1-line race stories for the 9 real 2025–2026 races (including Northeast 100 DNF story, favorite aid-station food, and verified links for Dalian 100 & Chimu Mountain).',
        zh: '2025–2026 全部 9 场真实赛事的完赛成绩、累计爬升、一句话赛道记忆（含东北 100 DNF 经历与最爱补给食物，以及大连 100、环敕木山成绩链接）。',
      },
    },
    {
      id: 'gap-timeline',
      isGap: true,
      room: 'study',
      objectId: 'secret-time-machine',
      area: { en: 'Study · Optional Personal Milestones for Time Machine', zh: '书房 · 时光机可选私人里程碑' },
      need: {
        en: 'Any personal milestones beyond the 12 official CV/biography stops (e.g., 涌现FM launch month, first ultra-trail finish, Princeton arrival note).',
        zh: '在现有 12 段官方履历节点之外，是否补充更具个人温度的时刻（如《涌现FM》开播月份、首场越野赛完赛、抵达普林斯顿当日记忆）。',
      },
    },
    {
      id: 'gap-fun',
      isGap: true,
      room: 'fun',
      objectId: 'secret-gashapon',
      area: { en: 'Fun Room · Favorite Hobbies, Sketches & Playful Wishes', zh: '游乐房 · 私藏爱好、画作与趣味心愿' },
      need: {
        en: 'Personal drawings/sketches mentioned in claude-work-habits, favorite games/toys, or whether public game repos like VeryBoring / AgentDreams should appear in the Fun Room.',
        zh: '在《效率系统》文末提到的随手画作、私藏游戏或小物，以及是否希望将公开仓库 VeryBoring（抽牌叙事游戏）或 AgentDreams 放进游乐房。',
      },
    },
  ];

  // Container & discovery clue metadata for every object and secret
  // (Never shows project names before discovery; every item lives in an openable physical thing.)
  const containerMeta = {
    'obj-mind-imprint': {
      kind: 'monitor',
      container: 'monitor',
      surface: 'monitor-screen',
      medium: 'monitor-os',
      clueLabel: { en: 'Sleeping Desk Monitor', zh: '休眠中的书桌显示器' },
      verb: { en: 'Wake monitor', zh: '唤醒屏幕' },
      returnLabel: { en: 'Sleep monitor', zh: '让屏幕休眠' },
    },
    'obj-booky-epub': {
      kind: 'eink',
      container: 'book',
      surface: 'eink-slate',
      medium: 'eink-folio-book',
      clueLabel: { en: 'Linen Reading Folio', zh: '亚麻阅读夹' },
      verb: { en: 'Open folio', zh: '翻开阅读夹' },
      returnLabel: { en: 'Close reading folio', zh: '合上阅读夹' },
    },
    'obj-dailynuts': {
      kind: 'morning-box',
      container: 'box',
      surface: 'broadsheet-paper',
      medium: 'broadsheet-newspaper',
      clueLabel: { en: 'Tied Morning Parcel Box', zh: '系绳晨间包裹盒' },
      verb: { en: 'Open box', zh: '打开盒子' },
      returnLabel: { en: 'Fold paper into parcel', zh: '折回晨间包裹' },
    },
    'obj-lingloom': {
      kind: 'flashcard-box',
      container: 'box',
      surface: 'cedar-card-tray',
      medium: 'cedar-index-box',
      clueLabel: { en: 'Cedar Index Box', zh: '雪松木索引盒' },
      verb: { en: 'Lift lid', zh: '掀开木盒' },
      returnLabel: { en: 'Latch cedar lid', zh: '扣上木盒盖' },
    },
    'obj-vocab-builder': {
      kind: 'side-drawer',
      container: 'drawer',
      surface: 'open-drawer',
      medium: 'drawer-word-ring',
      clueLabel: { en: 'Side-Table Drawer', zh: '边桌小抽屉' },
      verb: { en: 'Pull drawer', zh: '拉开抽屉' },
      returnLabel: { en: 'Slide drawer shut', zh: '推回小抽屉' },
    },
    'obj-knoweia': {
      kind: 'laptop',
      container: 'book',
      surface: 'laptop-screen',
      medium: 'laptop-desktop',
      clueLabel: { en: 'Closed Silver Laptop', zh: '合上的银色笔记本' },
      verb: { en: 'Lift screen', zh: '掀开电脑' },
      returnLabel: { en: 'Close laptop lid', zh: '合上笔记本盖' },
    },
    'obj-lit-flow': {
      kind: 'pinboard',
      container: 'board',
      surface: 'cork-pinboard',
      medium: 'cork-pinboard',
      clueLabel: { en: 'Pinned Corkboard', zh: '钉满便签的软木板' },
      verb: { en: 'Inspect threads', zh: '拉近软木板' },
      returnLabel: { en: 'Step back from board', zh: '离开软木板' },
    },
    'obj-claude-coach': {
      kind: 'desk-drawer',
      container: 'drawer',
      surface: 'open-drawer',
      medium: 'drawer-whistle-log',
      clueLabel: { en: 'Right Desk Drawer', zh: '书桌右侧抽屉' },
      verb: { en: 'Pull drawer', zh: '拉开抽屉' },
      returnLabel: { en: 'Close desk drawer', zh: '推回书桌抽屉' },
    },
    'obj-opinion-structures': {
      kind: 'envelope-survey',
      container: 'envelope',
      surface: 'dossier-folder',
      medium: 'creased-letter-survey',
      clueLabel: { en: 'Wax-Sealed Survey Packet', zh: '火漆封口问卷袋' },
      verb: { en: 'Unseal packet', zh: '拆开火漆信封' },
      returnLabel: { en: 'Refold letter into envelope', zh: '折好信纸塞回信封' },
    },
    'obj-llm-as-reviewer': {
      kind: 'clipboard-stamp',
      container: 'envelope',
      surface: 'dossier-folder',
      medium: 'clipboard-rubber-stamp',
      clueLabel: { en: 'Stamped Referee Folder', zh: '盖章评审文件夹' },
      verb: { en: 'Open folder', zh: '翻开评审夹' },
      returnLabel: { en: 'Set clipboard down', zh: '放下评审夹板' },
    },
    'obj-trust-imputation': {
      kind: 'ledger-lens',
      container: 'book',
      surface: 'open-book-spread',
      medium: 'two-page-ledger',
      clueLabel: { en: 'Bound Green Ledger', zh: '深绿布面台账' },
      verb: { en: 'Open ledger', zh: '翻开台账' },
      returnLabel: { en: 'Close survey ledger', zh: '合上调查台账' },
    },
    'obj-nlp-review': {
      kind: 'atlas-book',
      container: 'book',
      surface: 'open-book-spread',
      medium: 'two-page-book',
      clueLabel: { en: 'Thick Teal Volume', zh: '厚青色精装书' },
      verb: { en: 'Open book', zh: '翻开厚书' },
      returnLabel: { en: 'Close book', zh: '合上精装书' },
    },
    'obj-friends-polarization': {
      kind: 'network-mobile',
      container: 'mobile',
      surface: 'brass-instrument',
      medium: 'kinetic-brass-mobile',
      clueLabel: { en: 'Hanging Brass Mobile', zh: '黄铜几何悬饰' },
      verb: { en: 'Pluck mobile', zh: '轻拨悬饰' },
      returnLabel: { en: 'Let mobile settle', zh: '退回仰视书房' },
    },
    'obj-policy-diffusion': {
      kind: 'scroll-tube',
      container: 'scroll',
      surface: 'parchment-scroll',
      medium: 'parchment-scroll',
      clueLabel: { en: 'Ribbon-Tied Scroll', zh: '系带档案卷轴' },
      verb: { en: 'Unroll scroll', zh: '展开卷轴' },
      returnLabel: { en: 'Roll up scroll', zh: '卷起木轴系好丝带' },
    },
    'obj-review-hub': {
      kind: 'envelope-red',
      container: 'envelope',
      surface: 'dossier-folder',
      medium: 'creased-letter-proof',
      clueLabel: { en: 'Red-Ribbon Proof Envelope', zh: '红绳校样信封' },
      verb: { en: 'Unfold letter', zh: '拆信展开校样' },
      returnLabel: { en: 'Refold letter into envelope', zh: '折回校样信封' },
    },
    'obj-software-labor': {
      kind: 'envelope-scale',
      container: 'envelope',
      surface: 'dossier-folder',
      medium: 'physics-brass-scale',
      clueLabel: { en: 'Kraft Dossier & Scale', zh: '牛皮档案袋与小天平' },
      verb: { en: 'Weigh clippings', zh: '上秤检验剪报' },
      returnLabel: { en: 'Clear scale pans', zh: '取下砝码放回原处' },
    },
    'obj-mass-notes': {
      kind: 'spiral-notebook',
      container: 'book',
      surface: 'ruled-notebook',
      medium: 'spiral-graph-notebook',
      clueLabel: { en: 'Closed Spiral Notebook', zh: '合上的方格线圈本' },
      verb: { en: 'Flip open', zh: '翻开线圈本' },
      returnLabel: { en: 'Close spiral notebook', zh: '合上线圈实验本' },
    },
    'obj-personal-benchmark': {
      kind: 'locker-50',
      container: 'locker',
      surface: 'locker-interior',
      medium: 'locker-stopwatch',
      clueLabel: { en: 'Trail Locker #050', zh: '050 号运动储物柜' },
      verb: { en: 'Open locker', zh: '拉开柜门' },
      returnLabel: { en: 'Swing Locker #050 shut', zh: '关上 050 号柜门' },
    },
    'obj-protect-brain': {
      kind: 'locker-70',
      container: 'locker',
      surface: 'locker-interior',
      medium: 'locker-chalkboard',
      clueLabel: { en: 'Gym Locker #070', zh: '070 号训练储物柜' },
      verb: { en: 'Open locker', zh: '拉开柜门' },
      returnLabel: { en: 'Swing Locker #070 shut', zh: '关上 070 号柜门' },
    },
    'obj-edadreams': {
      kind: 'retro-tv',
      container: 'tv',
      surface: 'crt-television',
      medium: 'crt-television',
      clueLabel: { en: 'Retro CRT TV (off)', zh: '关机中的复古电视' },
      verb: { en: 'Click on TV', zh: '拧开电视旋钮' },
      returnLabel: { en: 'Switch off TV knob', zh: '拧关电视电源' },
    },
    'obj-podcast-cutter': {
      kind: 'podcast-booth',
      container: 'tape-deck',
      surface: 'studio-console',
      medium: 'cassette-tape-deck',
      clueLabel: { en: 'Cassette & Tape Deck', zh: '磁带与录音卡座' },
      verb: { en: 'Insert cassette', zh: '塞入磁带播放' },
      returnLabel: { en: 'Eject cassette', zh: '弹出磁带停机' },
    },
    'obj-garden-wasteland': {
      kind: 'glass-jar',
      container: 'jar',
      surface: 'glass-terrarium',
      medium: 'bell-jar-terrarium',
      clueLabel: { en: 'Corked Glass Terrarium Jar', zh: '木塞玻璃微景观罐' },
      verb: { en: 'Uncork & water', zh: '拔塞浇水' },
      returnLabel: { en: 'Cork glass jar', zh: '塞回软木塞' },
    },
    'obj-time-essay': {
      kind: 'hourglass',
      container: 'vinyl',
      surface: 'brass-instrument',
      medium: 'vinyl-turntable',
      clueLabel: { en: 'Vinyl Sleeve & Turntable', zh: '黑胶封套与木唱机' },
      verb: { en: 'Play vinyl record', zh: '抽出黑胶落针' },
      returnLabel: { en: 'Lift needle & sleeve LP', zh: '抬起唱针收回封套' },
    },
    'secret-photo-album': {
      kind: 'photo-album',
      container: 'book',
      surface: 'photo-album-spread',
      medium: 'photo-album-book',
      clueLabel: { en: 'Leather-Bound Book', zh: '窗边深棕皮面书' },
      verb: { en: 'Open album', zh: '翻开皮面相册' },
      returnLabel: { en: 'Close leather album', zh: '合上皮面相册' },
    },
    'secret-time-machine': {
      kind: 'time-machine',
      container: 'time-machine',
      surface: 'nixie-panel',
      medium: 'nixie-chronometer',
      clueLabel: { en: 'Humming Brass Cabinet', zh: '嗡嗡作响的黄铜柜' },
      verb: { en: 'Open brass hatch', zh: '打开黄铜舱门' },
      returnLabel: { en: 'Latch brass hatch', zh: '扣紧黄铜舱门' },
    },
    'secret-bookshelf': {
      kind: 'secret-book',
      container: 'book',
      surface: 'open-book-spread',
      medium: 'secret-book-nook',
      clueLabel: { en: 'Tilted Crimson Spine', zh: '探出头的深红书脊' },
      verb: { en: 'Pull crimson book', zh: '拉出深红书脊' },
      returnLabel: { en: 'Slide secret shelf shut', zh: '推回暗格红书' },
    },
    'secret-desk-tea': {
      kind: 'tea-mug',
      container: 'mug',
      surface: 'tea-tray',
      medium: 'steaming-tea-window',
      clueLabel: { en: 'Steaming Terracotta Mug', zh: '冒热气的陶土杯' },
      verb: { en: 'Lift ceramic lid', zh: '揭开陶杯盖' },
      returnLabel: { en: 'Cover tea mug', zh: '盖回陶土杯盖' },
    },
    'secret-aid-station': {
      kind: 'aid-station',
      container: 'jar',
      surface: 'cedar-card-tray',
      medium: 'flip-race-bibs',
      clueLabel: { en: 'Race Bibs & Orange Jar', zh: '号码布与甜橙补给盘' },
      verb: { en: 'Flip race bibs', zh: '翻看赛事号码布' },
      returnLabel: { en: 'Stack bibs & step back', zh: '叠好号码布离开' },
    },
    'secret-trail-map': {
      kind: 'trail-map',
      container: 'map',
      surface: 'contour-map',
      medium: 'contour-trail-map',
      clueLabel: { en: 'Pinned Mountain Map', zh: '钉着金钉的等高线图' },
      verb: { en: 'Inspect map pins', zh: '拨看路线金钉' },
      returnLabel: { en: 'Step back from map', zh: '退回看整面墙' },
    },
    'secret-gashapon': {
      kind: 'gashapon',
      container: 'gashapon',
      surface: 'gashapon-capsule',
      medium: 'gashapon-machine',
      clueLabel: { en: 'Glass-Dome Capsule Machine', zh: '玻璃圆顶扭蛋机' },
      verb: { en: 'Turn brass crank', zh: '拧动黄铜旋钮' },
      returnLabel: { en: 'Step back from gashapon', zh: '合上取物口离开' },
    },
    'secret-poetry-magnets': {
      kind: 'poetry-board',
      container: 'board',
      surface: 'magnet-board',
      medium: 'magnetic-poetry-board',
      clueLabel: { en: 'Pastel Magnetic Wall Board', zh: '淡绿词贴磁力板' },
      verb: { en: 'Arrange magnets', zh: '排布诗歌磁贴' },
      returnLabel: { en: 'Step back from magnets', zh: '离开诗歌磁贴板' },
    },
  };

  // Enrich objects and secrets with container metadata + tuned locker/TV placements
  const enrichedObjects = objects.map((o) => {
    const m = containerMeta[o.id] || {};
    const posOverrides = {
      'obj-personal-benchmark': { x: -136, y: 0, z: -98 },
      'obj-protect-brain': { x: 112, y: 0, z: 32 },
      'obj-edadreams': { x: -116, y: 0, z: -102 },
    };
    return { ...o, ...(posOverrides[o.id] || {}), ...m };
  });

  const enrichedSecrets = secrets.map((s) => ({
    ...s,
    ...(containerMeta[s.id] || {}),
  }));

  return {
    rooms,
    objects: enrichedObjects,
    secrets: enrichedSecrets,
    races,
    timelineEras,
    capsules,
    photoPlaceholders,
    bookPlaceholders,
    missingPersonalMaterials,
  };
}
