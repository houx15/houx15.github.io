import fs from 'node:fs/promises';
import path from 'node:path';
import { loadContent } from '../../lib/content.mjs';

export default async function buildLabCatalog() {
  const root = process.cwd();
  const [papersRaw, portfolioRaw, coversRaw, publishedEntries] = await Promise.all([
    fs.readFile(path.join(root, 'src/_data/papers.json'), 'utf8'),
    fs.readFile(path.join(root, 'src/_data/portfolio.json'), 'utf8'),
    fs.readFile(path.join(root, 'src/_data/projectCovers.json'), 'utf8'),
    loadContent(root, { drafts: false }),
  ]);

  const papers = JSON.parse(papersRaw);
  const portfolio = JSON.parse(portfolioRaw);
  const covers = JSON.parse(coversRaw);

  const entryMap = new Map(publishedEntries.map((entry) => [`${entry.type}/${entry.slug}`, entry]));
  const localOrLive = (type, slug, fallbackUrl = 'https://houx15.github.io/') => {
    const found = entryMap.get(`${type}/${slug}`);
    if (found) return { url: found.url, external: false };
    return { url: fallbackUrl, external: true };
  };

  const paperById = new Map([
    ...papers.published.map((p) => [p.id, { ...p, kind: 'published' }]),
    ...papers.working.map((p) => [p.id, { ...p, kind: 'working' }]),
  ]);

  const mindImprintRoute = localOrLive('projects', 'mind-imprint', 'https://mind.uni-robot.cn/');
  const knoweiaRoute = localOrLive('projects', 'knoweia', 'https://knoweia.com/');
  const epubRoute = localOrLive('projects', 'epub-reader-tauri', 'https://github.com/houx15/epub-reader-tauri');
  const litflowRoute = localOrLive('projects', 'lit-flow', 'https://litflow-frontend.pages.dev/');
  const edaRoute = localOrLive('projects', 'edadreams', 'https://github.com/houx15/EdaDreams');
  const claudeCoachRoute = localOrLive('projects', 'claude-coach', 'https://github.com/houx15/claude-coach');
  const podcastRoute = localOrLive('projects', 'podcast-cutter-skills', 'https://github.com/houx15/podcast-cutter-skills');
  const reviewHubRoute = localOrLive('blog', 'review-hub', 'https://github.com/houx15/review-hub');
  const softwareLaborRoute = localOrLive('blog', 'ai-software-entry-level-evidence', 'https://houx15.github.io/blog/ai-software-entry-level-evidence/');
  const massRoute = localOrLive('notes', 'mass-multi-agent-self-supervision', 'https://houx15.github.io/notes/mass-multi-agent-self-supervision/');
  const protectBrainRoute = localOrLive('blog', 'protect-brain', 'https://houx15.github.io/blog/protect-brain/');
  const benchRoute = localOrLive('blog', 'personal-model-benchmark', 'https://github.com/houx15/toy-bench-for-everyone');
  const gardenRoute = localOrLive('blog', 'to-garden-this-world-from-a-wasteland', 'https://houx15.github.io/blog/to-garden-this-world-from-a-wasteland/');
  const timeRoute = localOrLive('blog', 'this-is-how-i-learn-about-time', 'https://houx15.github.io/blog/this-is-how-i-learn-about-time/');

  const trustPaper = paperById.get('trust-imputation');
  const nlpPaper = paperById.get('nlp-review');
  const opinionPaper = paperById.get('opinion-structures');
  const friendsPaper = paperById.get('friends-polarization');

  const items = [
    // --- TOOLS & PRODUCTS ---
    {
      id: 'mind-imprint',
      domain: 'tools',
      selected: true,
      latest: false,
      date: '2026-10-15',
      started: '2026-06-20',
      timelineDate: '2026-06',
      dateLabel: {
        en: 'Updated Oct 2026 · Started Jun 2026',
        zh: '更新于 2026-10 · 始于 2026-06',
      },
      status: { en: 'Live web app', zh: '已上线 Web 应用' },
      sourceLang: 'bilingual',
      langBadge: { en: 'EN + ZH', zh: '中英双语' },
      title: { en: 'Mind Imprint', zh: '思维印记 (Mind Imprint)' },
      summary: {
        en: 'AI learning platform for reading, writing, and research with structured thinking cards that preserve human judgment instead of replacing it.',
        zh: '面向阅读、写作与研究项目的 AI 学习平台，用结构化思维工具卡和过程记录帮助学习者保留独立思考。',
      },
      question: {
        en: 'How can AI scaffold exploration while keeping the learner’s own judgment visible?',
        zh: 'AI 如何支持探索，同时让学习者自己的判断始终留在中心？',
      },
      primaryLink: {
        label: { en: 'Open live app', zh: '打开应用' },
        url: 'https://mind-web.uni-robot.cn/',
        external: true,
      },
      links: [
        { label: { en: 'Open app', zh: '打开应用' }, url: 'https://mind-web.uni-robot.cn/', external: true },
        { label: { en: 'Website', zh: '产品官网' }, url: 'https://mind.uni-robot.cn/', external: true },
        { label: { en: 'Case study (ZH)', zh: '项目详述' }, url: mindImprintRoute.url, external: mindImprintRoute.external, targetLang: 'zh-CN' },
        { label: { en: 'GitHub', zh: 'GitHub' }, url: 'https://github.com/houx15/mind-imprint', external: true },
      ],
      cover: covers['mind-imprint']?.url || null,
      connections: ['booky-epub', 'protect-brain', 'knoweia', 'review-hub'],
    },
    {
      id: 'dailynuts',
      domain: 'tools',
      selected: true,
      latest: true,
      date: '2026-12-19',
      started: '2026-12-01',
      timelineDate: '2026-12',
      dateLabel: {
        en: 'GitHub push Dec 19, 2026',
        zh: 'GitHub 更新 2026-12-19',
      },
      status: { en: 'Active repo · Bilingual pipeline', zh: '活跃仓库 · 双语日报流水线' },
      sourceLang: 'bilingual',
      langBadge: { en: 'EN + ZH', zh: '中英双语' },
      title: { en: 'DailyNuts', zh: 'DailyNuts · 每日 AI 消化' },
      summary: {
        en: 'Automated bilingual daily digest of LLM and Agent research from RSS, arXiv, and GitHub releases—curated unattended every morning via GitHub Actions.',
        zh: '由 GitHub Actions 每日定时运行的双语 AI/Agent 研究摘要流水线，聚合 RSS、arXiv 与 GitHub 发布并按主题整理成简报。',
      },
      question: {
        en: 'How do you keep learning fast in AI without drowning in daily noise?',
        zh: '面对每天涌出的 AI 论文与发布，如何持续吸收而不被噪音淹没？',
      },
      primaryLink: {
        label: { en: 'View repository', zh: '查看仓库' },
        url: 'https://github.com/houx15/DailyNuts',
        external: true,
      },
      links: [
        { label: { en: 'GitHub', zh: 'GitHub' }, url: 'https://github.com/houx15/DailyNuts', external: true },
      ],
      cover: null,
      connections: ['mass-notes', 'personal-benchmark', 'lingloom'],
    },
    {
      id: 'lingloom',
      domain: 'tools',
      selected: true,
      latest: true,
      date: '2026-12-14',
      started: '2026-12-01',
      timelineDate: '2026-12',
      dateLabel: {
        en: 'GitHub push Dec 14, 2026',
        zh: 'GitHub 更新 2026-12-14',
      },
      status: { en: 'Interactive web prototype', zh: '可交互前端原型' },
      sourceLang: 'zh-CN',
      langBadge: { en: 'ZH repo · EN summary here', zh: '中文仓库' },
      title: { en: 'Lingloom', zh: 'Lingloom · 兴趣驱动多语言学习' },
      summary: {
        en: 'Interest-driven language learning app (Japanese, Spanish, French): start from a topic you care about, generate level-matched reading, anchor hard rules with mnemonics, and retain via FSRS spaced repetition.',
        zh: '兴趣驱动的多语言学习 Web App（日语 / 西班牙语 / 法语）：从感兴趣的主题出发生成匹配水平的文本，结合语法主线、记忆口诀与间隔重复长期积累。',
      },
      question: {
        en: 'What if language drills started from real curiosity instead of textbook templates?',
        zh: '如果外语学习从真实兴趣而非教材句型出发，练习体验会怎样改变？',
      },
      primaryLink: {
        label: { en: 'View repository', zh: '查看仓库' },
        url: 'https://github.com/houx15/lingloom',
        external: true,
      },
      links: [
        { label: { en: 'GitHub (ZH README)', zh: 'GitHub 仓库' }, url: 'https://github.com/houx15/lingloom', external: true, targetLang: 'zh-CN' },
      ],
      cover: null,
      connections: ['vocab-builder', 'mind-imprint', 'booky-epub', 'dailynuts'],
    },
    {
      id: 'booky-epub',
      domain: 'tools',
      selected: true,
      latest: false,
      date: '2026-10-15',
      started: '2026-04-13',
      timelineDate: '2026-04',
      dateLabel: {
        en: 'Updated Oct 2026 · Started Apr 2026',
        zh: '更新于 2026-10 · 始于 2026-04',
      },
      status: { en: 'Desktop reader · Booky Lab preview', zh: '桌面阅读器 · Booky Lab 预览' },
      sourceLang: 'zh-CN',
      langBadge: { en: 'EN code · ZH write-up', zh: '英文代码 · 中文文章' },
      title: { en: 'EPUB Reader → Booky Lab', zh: 'EPUB Reader → Booky Lab 阅读伴侣' },
      summary: {
        en: 'Distraction-free Rust + Tauri desktop reader for EPUB/PDF/TXT with per-book typography, highlights, and markdown notes—laying the quiet foundation for the Booky Lab AI e-book companion (public scope pending owner confirmation).',
        zh: '基于 Rust + Tauri 的极简桌面阅读器，沉淀按书排版、高亮与 Markdown 笔记，为 Booky Lab 电子书阅读伴侣打下阅读核心（公开边界待作者确认）。',
      },
      question: {
        en: 'How do we add an AI reading companion without ruining the quiet feel of a real book?',
        zh: '如何在不破坏纸书般安静阅读体验的前提下，引入 AI 阅读伴侣？',
      },
      primaryLink: {
        label: { en: 'View EPUB Reader repo', zh: '查看开源仓库' },
        url: 'https://github.com/houx15/epub-reader-tauri',
        external: true,
      },
      links: [
        { label: { en: 'GitHub (epub-reader-tauri)', zh: 'GitHub' }, url: 'https://github.com/houx15/epub-reader-tauri', external: true },
        { label: { en: 'Design note (ZH)', zh: '设计说明' }, url: epubRoute.url, external: epubRoute.external, targetLang: 'zh-CN' },
      ],
      cover: covers['epub-reader-tauri']?.url || null,
      connections: ['mind-imprint', 'lit-flow', 'lingloom', 'garden-wasteland'],
    },
    {
      id: 'knoweia',
      domain: 'tools',
      selected: false,
      latest: false,
      date: '2026-10-15',
      started: '2026-02-07',
      timelineDate: '2026-02',
      dateLabel: {
        en: 'Updated Oct 2026 · Started Feb 2026',
        zh: '更新于 2026-10 · 始于 2026-02',
      },
      status: { en: 'Desktop releases', zh: '已发布桌面版本' },
      sourceLang: 'bilingual',
      langBadge: { en: 'EN + ZH', zh: '中英双语' },
      title: { en: 'Knoweia', zh: 'Knoweia · 苏格拉底编程学习' },
      summary: {
        en: 'Socratic AI coding desktop workspace uniting course goals, local Python agent execution, learning evidence, and persistent tutor memory.',
        zh: '将课程目标、代码实践、本地 Python 智能体执行与持续记忆融为一体的苏格拉底式 AI 编程学习桌面应用。',
      },
      question: {
        en: 'How do multiple specialized tutor agents share teaching roles without giving away the answer?',
        zh: '学习伙伴、路线管理与备忘录智能体如何分工，才能启发思考而非直接给答案？',
      },
      primaryLink: {
        label: { en: 'Visit website', zh: '产品官网' },
        url: 'https://knoweia.com/',
        external: true,
      },
      links: [
        { label: { en: 'Website', zh: '官网' }, url: 'https://knoweia.com/', external: true },
        { label: { en: 'GitHub', zh: 'GitHub' }, url: 'https://github.com/houx15/llm-course-desktop', external: true },
        { label: { en: 'Write-up (ZH)', zh: '项目详述' }, url: knoweiaRoute.url, external: knoweiaRoute.external, targetLang: 'zh-CN' },
      ],
      cover: covers['knoweia']?.url || null,
      connections: ['mind-imprint', 'lit-flow', 'claude-coach'],
    },
    {
      id: 'vocab-builder',
      domain: 'tools',
      selected: false,
      latest: true,
      date: '2026-12-13',
      started: '2026-12-10',
      timelineDate: '2026-12',
      dateLabel: {
        en: 'GitHub push Dec 13, 2026',
        zh: 'GitHub 更新 2026-12-13',
      },
      status: { en: 'Go + TypeScript web app · Spec & unit packs', zh: 'Go + TypeScript 应用 · 教材单元拼读' },
      sourceLang: 'zh-CN',
      langBadge: { en: 'Code & ZH spec', zh: '代码与中文规格' },
      title: { en: 'vocab-builder', zh: 'vocab-builder · 教材单元拼读与词库' },
      summary: {
        en: 'Go + TypeScript textbook-unit English vocabulary app built for newly arrived elementary students in the US—combining phonics grapheme chunking, passage word-circling, dictation, and mastered/sleeping/awakened review scheduling.',
        zh: '面向初到美国华裔小学生的 Go + TypeScript 教材单元英语单词学习应用：按课本单元推进自然拼读拆分、课文圈词跟读、听写与“掌握 → 沉睡 → 唤醒”动态复习，并提供教师布置与学情看板。',
      },
      question: {
        en: 'How can textbook-aligned phonics and stateful review help young learners retain every unit word without runtime LLM noise?',
        zh: '如何紧扣课本单元与自然拼读拆分，在不依赖运行时大模型的前提下帮小学生把每个单元单词真正记牢？',
      },
      primaryLink: {
        label: { en: 'View repository', zh: '查看仓库' },
        url: 'https://github.com/houx15/vocab-builder',
        external: true,
      },
      links: [
        { label: { en: 'GitHub', zh: 'GitHub' }, url: 'https://github.com/houx15/vocab-builder', external: true },
      ],
      cover: null,
      connections: ['lingloom', 'booky-epub'],
    },
    {
      id: 'lit-flow',
      domain: 'tools',
      selected: false,
      latest: false,
      date: '2026-10-15',
      started: '2025-11-29',
      timelineDate: '2025-11',
      dateLabel: {
        en: 'Updated Oct 2026 · Started Nov 2025',
        zh: '更新于 2026-10 · 始于 2025-11',
      },
      status: { en: 'Live web prototype', zh: '在线 Web 原型' },
      sourceLang: 'zh-CN',
      langBadge: { en: 'Live demo · ZH write-up', zh: '在线原型 · 中文文章' },
      title: { en: 'LitFlow', zh: 'LitFlow · 文献笔记到综述写作' },
      summary: {
        en: 'Web workbench linking literature sources, reading notes, and topic trees so researchers can move smoothly from reading to structured synthesis.',
        zh: '以文献来源、阅读笔记和主题树组织材料的网页工作台，在阅读与综述写作视图之间自然切换。',
      },
      question: {
        en: 'How can reading notes flow directly into a literature review without losing provenance?',
        zh: '如何让零散文献笔记流向综述段落，同时不丢失出处脉络？',
      },
      primaryLink: {
        label: { en: 'Open LitFlow', zh: '打开 LitFlow' },
        url: 'https://litflow-frontend.pages.dev/',
        external: true,
      },
      links: [
        { label: { en: 'Open app', zh: '打开应用' }, url: 'https://litflow-frontend.pages.dev/', external: true },
        { label: { en: 'GitHub', zh: 'GitHub' }, url: 'https://github.com/houx15/lit-flow', external: true },
        { label: { en: 'Write-up (ZH)', zh: '项目详述' }, url: litflowRoute.url, external: litflowRoute.external, targetLang: 'zh-CN' },
      ],
      cover: covers['lit-flow']?.url || null,
      connections: ['booky-epub', 'nlp-review', 'review-hub'],
    },
    {
      id: 'edadreams',
      domain: 'tools',
      selected: false,
      latest: false,
      date: '2026-10-15',
      started: '2026-04-13',
      timelineDate: '2026-04',
      dateLabel: {
        en: 'Updated Oct 2026 · Started Apr 2026',
        zh: '更新于 2026-10 · 始于 2026-04',
      },
      status: { en: 'Game prototype & design', zh: '解谜游戏原型' },
      sourceLang: 'zh-CN',
      langBadge: { en: 'EN summary · ZH write-up', zh: '中文详述' },
      title: { en: 'EdaDreams', zh: 'EdaDreams · AI 案件调查解谜' },
      summary: {
        en: 'Investigation game prototype disguised as an AI analytics terminal—turning evidence filtering, context-window budget, and task delegation into core gameplay.',
        zh: '以虚构 AI 分析平台为界面的解谜游戏原型，将证据筛选、上下文容量预算与能力委托做成核心玩法。',
      },
      question: {
        en: 'Can a mystery game teach players how context limits and delegation shape AI judgment?',
        zh: '能否用一款探案游戏，让玩家亲身体会上下文预算与人机委托的边界？',
      },
      primaryLink: {
        label: { en: 'Read design note (ZH)', zh: '阅读设计构想' },
        url: edaRoute.url,
        external: edaRoute.external,
        targetLang: 'zh-CN',
      },
      links: [
        { label: { en: 'Write-up (ZH)', zh: '项目详述' }, url: edaRoute.url, external: edaRoute.external, targetLang: 'zh-CN' },
        { label: { en: 'GitHub', zh: 'GitHub' }, url: 'https://github.com/houx15/EdaDreams', external: true },
      ],
      cover: covers['edadreams']?.url || null,
      connections: ['review-hub', 'protect-brain', 'software-labor'],
    },
    {
      id: 'claude-coach',
      domain: 'tools',
      selected: false,
      latest: false,
      date: '2026-10-15',
      started: '2026-02-18',
      timelineDate: '2026-02',
      dateLabel: {
        en: 'Updated Oct 2026 · Started Feb 2026',
        zh: '更新于 2026-10 · 始于 2026-02',
      },
      status: { en: 'Open-source plugin', zh: '开源插件' },
      sourceLang: 'zh-CN',
      langBadge: { en: 'GitHub · ZH write-up', zh: 'GitHub · 中文文章' },
      title: { en: 'Claude Coach', zh: 'Claude Coach · 协作习惯教练' },
      summary: {
        en: 'Lightweight Claude Code plugin that reads collaboration traces and local feedback history to suggest grounded skills and workflow habits.',
        zh: '读取协作线索与本地反馈历史的 Claude Code 小插件，基于真实记录给出克制、有依据的工具和 skill 建议。',
      },
      question: {
        en: 'How can AI tools help builders reflect on their own collaboration habits?',
        zh: 'AI 工具能否反过来帮助开发者复盘并改进自己的人机协作习惯？',
      },
      primaryLink: {
        label: { en: 'GitHub', zh: 'GitHub' },
        url: 'https://github.com/houx15/claude-coach',
        external: true,
      },
      links: [
        { label: { en: 'GitHub', zh: 'GitHub' }, url: 'https://github.com/houx15/claude-coach', external: true },
        { label: { en: 'Write-up (ZH)', zh: '项目详述' }, url: claudeCoachRoute.url, external: claudeCoachRoute.external, targetLang: 'zh-CN' },
      ],
      cover: covers['claude-coach']?.url || null,
      connections: ['knoweia', 'podcast-cutter', 'mass-notes'],
    },
    {
      id: 'podcast-cutter',
      domain: 'tools',
      selected: false,
      latest: false,
      date: '2026-10-15',
      started: '2026-05-07',
      timelineDate: '2026-05',
      dateLabel: {
        en: 'Updated Oct 2026 · Started May 2026',
        zh: '更新于 2026-10 · 始于 2026-05',
      },
      status: { en: 'Open-source skills', zh: '开源 Skills' },
      sourceLang: 'zh-CN',
      langBadge: { en: 'GitHub · ZH write-up', zh: 'GitHub · 中文文章' },
      title: { en: 'Podcast Cutter Skills', zh: '播客自动剪辑 Skills' },
      summary: {
        en: 'Timestamped transcript workflow for Chinese podcasts—AI proposes cuts, a human reviews them, and deterministic audio scripts execute cleanly.',
        zh: '面向中文播客的剪辑 skills：先以带时间戳转录生成剪辑建议，经人工复核后再交由音频脚本执行并保留各阶段产物。',
      },
      question: {
        en: 'Where should deterministic scripts take over after human-reviewed AI judgment?',
        zh: '在 AI 提议、人工复核之后，确定性脚本应当在何处接管执行？',
      },
      primaryLink: {
        label: { en: 'GitHub', zh: 'GitHub' },
        url: 'https://github.com/houx15/podcast-cutter-skills',
        external: true,
      },
      links: [
        { label: { en: 'GitHub', zh: 'GitHub' }, url: 'https://github.com/houx15/podcast-cutter-skills', external: true },
        { label: { en: 'Write-up (ZH)', zh: '项目详述' }, url: podcastRoute.url, external: podcastRoute.external, targetLang: 'zh-CN' },
      ],
      cover: covers['podcast-cutter-skills']?.url || null,
      connections: ['claude-coach', 'review-hub', 'garden-wasteland'],
    },

    // --- RESEARCH ---
    {
      id: 'opinion-structures',
      domain: 'research',
      selected: true,
      latest: true,
      date: '2026-12-18',
      started: '2025-09-01',
      timelineDate: '2026-12',
      dateLabel: {
        en: 'Working paper · Code pushed Dec 18, 2026',
        zh: '工作论文 · 代码更新 2026-12-18',
      },
      status: { en: 'Working paper · Public code', zh: '工作论文 · 代码公开' },
      sourceLang: 'en',
      langBadge: { en: 'EN paper & code', zh: '英文论文与代码' },
      title: {
        en: opinionPaper?.title.en || 'Comparing Opinion Structures Across Societies',
        zh: '跨社会意见结构比较：调查中分化，社交媒体上趋同',
      },
      summary: {
        en: 'Compares how nine policy opinions correlate across the US, Europe, and China—asking why societies look distinct in representative surveys yet surprisingly aligned on social media.',
        zh: '比较美国、欧洲与中国九类政策意见的相关结构与有效维度，追问为何不同社会在代表性调查中差异明显，而在社交媒体上却更相似。',
      },
      question: {
        en: 'Why do public opinions look different in surveys yet similar on social media?',
        zh: '为什么跨社会民意在传统调查里差异显著，在社交媒体上却显得如此相似？',
      },
      authors: opinionPaper?.authors.en.join(', ') || 'Yuxin Hou et al.',
      primaryLink: {
        label: { en: 'Research listing', zh: '查看研究条目' },
        url: '/research/#opinion-structures',
        external: false,
      },
      links: [
        { label: { en: 'Research page', zh: '研究页面' }, url: '/research/#opinion-structures', external: false },
        { label: { en: 'Analysis code (GitHub)', zh: '分析代码' }, url: 'https://github.com/houx15/opinion-structure-across-societies', external: true },
      ],
      cover: null,
      connections: ['llm-as-reviewer', 'trust-imputation', 'friends-polarization', 'nlp-review'],
    },
    {
      id: 'llm-as-reviewer',
      domain: 'research',
      selected: true,
      latest: true,
      date: '2026-12-04',
      started: '2026-11-15',
      timelineDate: '2026-12',
      dateLabel: {
        en: 'Research code · Pushed Dec 4, 2026',
        zh: '研究代码 · 更新 2026-12-04',
      },
      status: { en: 'Open research code · SSDataBench', zh: '开源实验代码 · SSDataBench' },
      sourceLang: 'en',
      langBadge: { en: 'EN code & design', zh: '英文代码与实验设计' },
      title: { en: 'LLM-as-Reviewer (SSDataBench · GSS 2018)', zh: 'LLM-as-Reviewer：用评判而非生成模拟民调' },
      summary: {
        en: 'Tests whether asking an LLM to state distributions or judge candidate responses recovers more realistic synthetic survey data than directly generating answers—with zero human data in generation.',
        zh: '在 SSDataBench (GSS 2018) 基准上验证：让大模型“陈述分布”或“评审候选样本”，是否比直接“生成答案”更能还原真实社会调查数据。',
      },
      question: {
        en: 'Are LLMs better synthetic-survey judges than synthetic-survey generators?',
        zh: '在模拟社会调查数据时，大模型做“评审者”是否比做“生成器”更真实？',
      },
      primaryLink: {
        label: { en: 'View GitHub repo', zh: '查看实验仓库' },
        url: 'https://github.com/houx15/LLM-as-Reviewer',
        external: true,
      },
      links: [
        { label: { en: 'GitHub', zh: 'GitHub' }, url: 'https://github.com/houx15/LLM-as-Reviewer', external: true },
      ],
      cover: null,
      connections: ['opinion-structures', 'trust-imputation', 'review-hub', 'personal-benchmark'],
    },
    {
      id: 'trust-imputation',
      domain: 'research',
      selected: true,
      latest: false,
      date: '2026-01-08',
      started: '2025-01-01',
      timelineDate: '2025-10',
      dateLabel: {
        en: 'Published 2025 · Online Jan 2026',
        zh: '发表于 2025 · 在线 2026-01',
      },
      status: { en: 'Published · QJIP 10(4)', zh: '已发表 · 国际政治科学' },
      sourceLang: 'bilingual',
      langBadge: { en: 'ZH paper · EN abstract', zh: '中文期刊论文' },
      title: {
        en: trustPaper?.title.en || 'Imputing International Trust Survey Data Using LLMs',
        zh: trustPaper?.title['zh-CN'] || '基于大语言模型的国际信任民调数据插补',
      },
      summary: {
        en: 'Tests generative LLM imputation on CFPS subjective international trust data: strong fidelity under missing-not-at-random conditions, with domestic models outperforming international models on local political context.',
        zh: '基于 CFPS 纵贯调查检验大模型对主观国际信任缺失值的插补能力：在非随机缺失下表现稳健，且本土模型对本地社会语境的理解优于国际大模型。',
      },
      question: {
        en: 'Can generative models recover missing survey attitudes—and whose social context do they encode?',
        zh: '生成式大模型能否补全民调中的非随机缺失？不同模型又隐含了谁的社会语境？',
      },
      authors: trustPaper?.authors.en.join(', ') || 'Feng Yang, Yuxin Hou, Xun Pang',
      primaryLink: {
        label: { en: 'Read abstract & citation', zh: '查看摘要与引用' },
        url: '/research/#trust-imputation',
        external: false,
      },
      links: [
        { label: { en: 'Research page', zh: '研究页面' }, url: '/research/#trust-imputation', external: false },
      ],
      cover: null,
      connections: ['opinion-structures', 'llm-as-reviewer', 'nlp-review'],
    },
    {
      id: 'nlp-review',
      domain: 'research',
      selected: false,
      latest: false,
      date: '2025-03-01',
      started: '2024-06-01',
      timelineDate: '2025-03',
      dateLabel: {
        en: 'Published 2025 · Chinese Journal of Sociology',
        zh: '发表于 2025 · Chinese Journal of Sociology',
      },
      status: { en: 'Published · CJS 11(1)', zh: '已发表 · CJS 11(1)' },
      sourceLang: 'en',
      langBadge: { en: 'EN paper', zh: '英文期刊论文' },
      title: {
        en: nlpPaper?.title.en || 'Natural language processing for social science research: A comprehensive review',
        zh: '社会科学研究中的自然语言处理：系统综述',
      },
      summary: {
        en: 'Comprehensive methods map bridging classic text analysis and modern LLMs for empirical social science (Yuxin Hou & Junming Huang).',
        zh: '梳理自然语言处理从经典文本分析到大语言模型在实证社会科学中的系统方法图谱（侯煜欣、黄俊铭）。',
      },
      question: {
        en: 'How should social scientists choose, validate, and audit NLP methods across research questions?',
        zh: '社会科学研究者应如何为不同问题选择、验证并审视自然语言处理方法？',
      },
      authors: nlpPaper?.authors.en.join(', ') || 'Yuxin Hou, Junming Huang',
      primaryLink: {
        label: { en: 'Research entry', zh: '研究页面' },
        url: '/research/#nlp-review',
        external: false,
      },
      links: [
        { label: { en: 'Research page', zh: '研究页面' }, url: '/research/#nlp-review', external: false },
        { label: { en: 'DOI (Sage)', zh: 'DOI 链接' }, url: 'https://journals.sagepub.com/doi/10.1177/2057150X241306780', external: true },
      ],
      cover: null,
      connections: ['trust-imputation', 'opinion-structures', 'lit-flow', 'policy-diffusion'],
    },
    {
      id: 'friends-polarization',
      domain: 'research',
      selected: false,
      latest: false,
      date: '2025-08-01',
      started: '2024-11-01',
      timelineDate: '2025-08',
      dateLabel: {
        en: 'Working paper · 2025–2026',
        zh: '工作论文 · 2025–2026',
      },
      status: { en: 'Working paper', zh: '工作论文' },
      sourceLang: 'en',
      langBadge: { en: 'EN paper', zh: '英文工作论文' },
      title: {
        en: friendsPaper?.title.en || 'Your friends are more polarized than you',
        zh: '你的朋友比你更极化：无标度网络如何放大线上极化感知',
      },
      summary: {
        en: 'Examines how scale-free social network topology biases what opinions people see among their neighbors and boosts perceived online polarization (Huang, Xie, Hou).',
        zh: '分析无标度社交网络结构如何系统性扭曲个体对周围观点的感知，并进一步助推线上意见极化（黄俊铭、谢宇、侯煜欣）。',
      },
      question: {
        en: 'How much of online polarization is a network-topology illusion?',
        zh: '线上感受到的意见极化，有多少来自社交网络的拓扑偏差？',
      },
      authors: friendsPaper?.authors.en.join(', ') || 'Junming Huang, Yu Xie, Yuxin Hou',
      primaryLink: {
        label: { en: 'Research entry', zh: '研究页面' },
        url: '/research/#friends-polarization',
        external: false,
      },
      links: [
        { label: { en: 'Research page', zh: '研究页面' }, url: '/research/#friends-polarization', external: false },
      ],
      cover: null,
      connections: ['opinion-structures', 'trust-imputation'],
    },
    {
      id: 'policy-diffusion',
      domain: 'research',
      selected: false,
      latest: false,
      date: '2023-07-01',
      started: '2022-01-01',
      timelineDate: '2023-07',
      dateLabel: {
        en: 'Published 2022–2023 · Tsinghua roots',
        zh: '发表于 2022–2023 · 清华时期',
      },
      status: { en: '3 published papers', zh: '3 篇已发表论文' },
      sourceLang: 'bilingual',
      langBadge: { en: 'ZH papers · EN abstracts', zh: '中文期刊论文' },
      title: { en: 'Policy Diffusion & Education Networks (2022–2023)', zh: '政策扩散与教育治理量化网络 (2022–2023)' },
      summary: {
        en: 'Early quantitative text-network studies tracing 14,500+ policy documents across China’s talent and education strategies—bridging engineering, education, and computational sociology.',
        zh: '早期基于 14,500 余份政策文献的量化网络研究，追踪人才强国与教育强国战略的府际扩散机制，也是从工科教育走向计算社会科学的起点。',
      },
      question: {
        en: 'How do large-scale text networks reveal institutional dynamics over decades?',
        zh: '大规模政策文本网络如何揭示跨越二十年的制度扩散规律？',
      },
      primaryLink: {
        label: { en: 'See all published papers', zh: '查看全部已发表论文' },
        url: '/research/#talent-policy',
        external: false,
      },
      links: [
        { label: { en: 'Research page', zh: '研究页面' }, url: '/research/#talent-policy', external: false },
      ],
      cover: null,
      connections: ['nlp-review', 'trust-imputation'],
    },

    // --- WRITING & LEARNING NOTES ---
    {
      id: 'review-hub',
      domain: 'writing',
      selected: true,
      latest: true,
      date: '2026-10-30',
      started: '2026-10-29',
      timelineDate: '2026-10',
      dateLabel: {
        en: 'Published & updated Oct 30, 2026',
        zh: '发布与更新于 2026-10-30',
      },
      status: { en: 'System essay + GitHub', zh: '系统设计长文 + 仓库' },
      sourceLang: 'zh-CN',
      langBadge: { en: 'ZH article · EN summary here', zh: '中文长文' },
      title: { en: 'review-hub: Human-AI Collaborative Review', zh: 'review-hub：面向开放产出的人机协同审阅系统' },
      summary: {
        en: 'Connects automated review, HCI, and design rationale research to organize expert judgment, evidence verification, document interaction, and feedback learning into one review engine.',
        zh: '结合自动审阅、人机交互与设计推理研究，拆解如何将专家判断、证据复核、文档交互与反馈学习组织成一套开放产出审阅流程。',
      },
      question: {
        en: 'When AI generates faster than we can check, how should human-AI review actually work?',
        zh: '当 AI 产出速度远超人工阅读时，人机协同审阅究竟该如何组织？',
      },
      primaryLink: {
        label: { en: 'Read essay (ZH)', zh: '阅读全文' },
        url: reviewHubRoute.url,
        external: reviewHubRoute.external,
        targetLang: 'zh-CN',
      },
      links: [
        { label: { en: 'Read article (ZH)', zh: '阅读文章' }, url: reviewHubRoute.url, external: reviewHubRoute.external, targetLang: 'zh-CN' },
        { label: { en: 'GitHub', zh: 'GitHub' }, url: 'https://github.com/houx15/review-hub', external: true },
      ],
      cover: null,
      connections: ['llm-as-reviewer', 'mind-imprint', 'edadreams', 'protect-brain'],
    },
    {
      id: 'software-labor',
      domain: 'writing',
      selected: false,
      latest: true,
      date: '2026-10-30',
      started: '2026-10-18',
      timelineDate: '2026-10',
      dateLabel: {
        en: 'Updated Oct 30 · Published Oct 18, 2026',
        zh: '更新于 2026-10-30 · 首发 2026-10-18',
      },
      status: { en: 'Empirical findings essay', zh: '实证分析文章' },
      sourceLang: 'zh-CN',
      langBadge: { en: 'ZH article · EN summary here', zh: '中文分析' },
      title: { en: 'Software Labor Market in the AI Era', zh: 'AI 时代的软件劳动市场：技术重组与职业进入' },
      summary: {
        en: 'Carefully separates descriptive hiring patterns (tighter entry-level openings, reallocated skill demand) from premature AI-causation claims, showing what mobility and task evidence is still needed.',
        zh: '细致区分招聘数据中的相关性（低经验入口趋紧、技能需求重组）与 AI 因果断言，探讨人员流向与真实任务数据如何补全证据链。',
      },
      question: {
        en: 'What does hiring data actually prove—and fail to prove—about AI replacing junior engineers?',
        zh: '招聘数据究竟证明了什么，又有哪些关于 AI 替代初级程序员的结论言过其实？',
      },
      primaryLink: {
        label: { en: 'Read analysis (ZH)', zh: '阅读全文' },
        url: softwareLaborRoute.url,
        external: softwareLaborRoute.external,
        targetLang: 'zh-CN',
      },
      links: [
        { label: { en: 'Read article (ZH)', zh: '阅读文章' }, url: softwareLaborRoute.url, external: softwareLaborRoute.external, targetLang: 'zh-CN' },
      ],
      cover: null,
      connections: ['edadreams', 'review-hub', 'opinion-structures'],
    },
    {
      id: 'mass-notes',
      domain: 'writing',
      selected: false,
      latest: false,
      date: '2026-10-12',
      started: '2026-10-12',
      timelineDate: '2026-10',
      dateLabel: {
        en: 'Learning note · Oct 12, 2026',
        zh: '学习笔记 · 2026-10-12',
      },
      status: { en: 'Technical learning note', zh: '论文拆解笔记' },
      sourceLang: 'zh-CN',
      langBadge: { en: 'ZH note · EN summary here', zh: '中文笔记' },
      title: { en: 'MASS: Multi-Agent Self-Supervision', zh: 'MASS：多智能体经验如何转化为模型能力' },
      summary: {
        en: 'Dissects workflow search, trajectory filtering, and supervised fine-tuning in MASS—auditing two-round gains, limitations, and what transfers across tasks.',
        zh: '拆解 MASS 的工作流搜索、轨迹筛选与监督微调，核对两轮迭代的真实收益与局限，并延伸讨论多智能体训练的数据价值与泛化。',
      },
      question: {
        en: 'When does multi-agent experience genuinely distill back into stronger base model capability?',
        zh: '多智能体协作轨迹在什么条件下才能真正沉淀为模型自身的能力？',
      },
      primaryLink: {
        label: { en: 'Read learning note (ZH)', zh: '阅读笔记' },
        url: massRoute.url,
        external: massRoute.external,
        targetLang: 'zh-CN',
      },
      links: [
        { label: { en: 'Read note (ZH)', zh: '阅读笔记' }, url: massRoute.url, external: massRoute.external, targetLang: 'zh-CN' },
      ],
      cover: null,
      connections: ['dailynuts', 'claude-coach', 'personal-benchmark'],
    },
    {
      id: 'personal-benchmark',
      domain: 'writing',
      selected: false,
      latest: false,
      date: '2026-10-15',
      started: '2026-10-13',
      timelineDate: '2026-10',
      dateLabel: {
        en: 'Updated Oct 15 · Published Oct 13, 2026',
        zh: '更新于 2026-10-15 · 首发 2026-10-13',
      },
      status: { en: 'Essay + toy-bench repo', zh: '文章 + 开源工具' },
      sourceLang: 'zh-CN',
      langBadge: { en: 'ZH essay + GitHub', zh: '中文文章 + GitHub' },
      title: { en: 'Personalized Model Benchmark', zh: '个性化的模型 Benchmark' },
      summary: {
        en: 'Why public leaderboards mislead individual builders—and how a personal, preference-calibrated micro-benchmark tells you whether a new model is actually better for your own tasks.',
        zh: '为什么公共榜单常常误导真实使用？用贴合个人偏好的轻量基准，快速检验一个新模型对你而言是否真的更好用。',
      },
      question: {
        en: 'How do you know if a newly released model is actually better for your own thinking?',
        zh: '面对层出不穷的新模型，如何快速判断它对你自己的任务是不是真的更强？',
      },
      primaryLink: {
        label: { en: 'Read essay (ZH)', zh: '阅读文章' },
        url: benchRoute.url,
        external: benchRoute.external,
        targetLang: 'zh-CN',
      },
      links: [
        { label: { en: 'Read article (ZH)', zh: '阅读文章' }, url: benchRoute.url, external: benchRoute.external, targetLang: 'zh-CN' },
        { label: { en: 'toy-bench-for-everyone', zh: 'GitHub 仓库' }, url: 'https://github.com/houx15/toy-bench-for-everyone', external: true },
      ],
      cover: null,
      connections: ['llm-as-reviewer', 'dailynuts', 'mass-notes'],
    },
    {
      id: 'protect-brain',
      domain: 'writing',
      selected: true,
      latest: false,
      date: '2025-11-04',
      started: '2025-11-04',
      timelineDate: '2025-11',
      dateLabel: {
        en: 'Published Nov 4, 2025',
        zh: '发布于 2025-11-04',
      },
      status: { en: 'Foundational essay', zh: '核心思考文章' },
      sourceLang: 'zh-CN',
      langBadge: { en: 'ZH essay · EN summary here', zh: '中文随笔' },
      title: { en: 'What to Delegate to AI, What to Keep for Yourself', zh: '把什么交给 AI，把什么留给自己' },
      summary: {
        en: 'Maps human-AI division of labor across three axes—simple/complex, known/unknown, secondary/core—asking what capacities humans still must cultivate when AI can do more.',
        zh: '从简单／复杂、已知／未知、次要／重要三个维度梳理人机分工，追问当 AI 能做更多事时，人究竟必须把什么留给自己。',
      },
      question: {
        en: 'When AI can execute more of your work, which muscles must you refuse to outsource?',
        zh: '当 AI 能接手越来越多的执行，哪些思考肌肉必须拒绝外包？',
      },
      primaryLink: {
        label: { en: 'Read essay (ZH)', zh: '阅读全文' },
        url: protectBrainRoute.url,
        external: protectBrainRoute.external,
        targetLang: 'zh-CN',
      },
      links: [
        { label: { en: 'Read article (ZH)', zh: '阅读文章' }, url: protectBrainRoute.url, external: protectBrainRoute.external, targetLang: 'zh-CN' },
      ],
      cover: null,
      connections: ['mind-imprint', 'review-hub', 'edadreams', 'garden-wasteland'],
    },

    // --- PERSONAL GARDEN & VOICE ---
    {
      id: 'garden-wasteland',
      domain: 'garden',
      selected: true,
      latest: true,
      date: '2026-11-13',
      started: '2026-11-13',
      timelineDate: '2026-11',
      dateLabel: {
        en: 'Personal essay · Nov 13, 2026',
        zh: '个人随笔 · 2026-11-13',
      },
      status: { en: 'Personal essay · EN', zh: '英文个人随笔' },
      sourceLang: 'en',
      langBadge: { en: 'EN original', zh: '英文原文' },
      title: { en: 'To Garden This World from a Wasteland', zh: 'To Garden This World from a Wasteland' },
      summary: {
        en: 'On tending a personal website not as a static résumé, but as a living garden for writing, photography, daydreaming, and letting thoughts wander.',
        zh: '关于为什么重建个人网站：不只是一份静态简历，而是一座可以写作、摄影、发呆、让念头自由漫游的花园。',
      },
      question: {
        en: 'What makes a personal corner of the internet feel alive instead of merely optimized?',
        zh: '怎样的一方网络角落，才能让人感到鲜活，而不仅仅是“被优化过”？',
      },
      primaryLink: {
        label: { en: 'Read essay (EN)', zh: '阅读英文原文' },
        url: gardenRoute.url,
        external: gardenRoute.external,
      },
      links: [
        { label: { en: 'Read essay', zh: '阅读随笔' }, url: gardenRoute.url, external: gardenRoute.external },
      ],
      cover: null,
      connections: ['time-essay', 'booky-epub', 'protect-brain'],
    },
    {
      id: 'time-essay',
      domain: 'garden',
      selected: false,
      latest: true,
      date: '2026-11-17',
      started: '2026-11-17',
      timelineDate: '2026-11',
      dateLabel: {
        en: 'Personal essay · Nov 17, 2026',
        zh: '个人随笔 · 2026-11-17',
      },
      status: { en: 'Personal essay · EN', zh: '英文个人随笔' },
      sourceLang: 'en',
      langBadge: { en: 'EN original', zh: '英文原文' },
      title: { en: 'This Is How I Learn About Time', zh: 'This Is How I Learn About Time' },
      summary: {
        en: 'An illustrated personal essay on sadness, the passing of time, and carrying on—showing the quiet human cadence behind the builder.',
        zh: '一篇配图英文随笔，写悲伤、时间的流逝与继续前行，呈现技术构建者背后安静而真实的人类节奏。',
      },
      question: {
        en: 'How does slow personal reflection sit beside fast technological work?',
        zh: '缓慢而诚实的个人感受，如何与飞速演进的技术实践并肩而立？',
      },
      primaryLink: {
        label: { en: 'Read essay (EN)', zh: '阅读英文原文' },
        url: timeRoute.url,
        external: timeRoute.external,
      },
      links: [
        { label: { en: 'Read essay', zh: '阅读随笔' }, url: timeRoute.url, external: timeRoute.external },
      ],
      cover: null,
      connections: ['garden-wasteland', 'podcast-cutter'],
    },
  ];

  const identity = {
    name: { en: 'Yuxin Hou', zh: '侯煜欣' },
    handle: 'monkey',
    thesis: {
      en: 'I study how AI represents human opinions — and build tools that help learners keep their own judgment.',
      zh: '我研究 AI 如何表征人类意见，也打造帮助学习者保留独立判断的工具。',
    },
    role: {
      en: portfolio.role,
      zh: '北京大学社会学博士生 · 普林斯顿大学访问学生研究合作者 · AI 独立开发者',
    },
    links: {
      github: 'https://github.com/houx15',
      scholar: 'https://scholar.google.com/citations?user=NX7qkNAAAAAJ',
      podcast: 'https://www.xiaoyuzhoufm.com/podcast/69c0cc5b52e635e0091de4fe',
      email: 'mailto:houyx15@gmail.com',
      chat: '/chat/',
      liveHomeEn: '/',
      liveHomeZh: '/zh/',
      resumeEn: '/assets/resumes/Yuxin_Hou_Resume_EN.pdf',
      resumeZh: '/assets/resumes/Hou_Yuxin_Resume_CN.pdf',
    },
  };

  const prototypes = [
    {
      id: 1,
      path: '/lab/1/',
      slug: 'archipelago',
      tag: { en: 'Prototype 1 · 3D World', zh: '原型 1 · 3D 探索群岛' },
      title: { en: 'The Archipelago of Inquiry', zh: '探索群岛 · 3D 可漫游世界' },
      metaphor: {
        en: 'Four sculpted islands in a sunlit sea—Atelier, Observatory, Reading Reef, and Garden Cove—piloted by Tuanzi in a tiny paper boat.',
        zh: '四座浮于暖色海面的雕塑感岛屿——工坊岛、观象台、阅读礁与花园湾，由团子驾着小纸船带你穿梭其间。',
      },
      concept: {
        en: 'Reimagines the homepage as a lightweight, zero-dependency 3D projected archipelago inspired by Yuxin’s essay “To Garden This World from a Wasteland.” Visitors drag to orbit, change lighting from morning paper to night lanterns, or click any architectural landmark to watch Tuanzi sail across the water and open a bilingual field dossier—while keeping Yuxin’s thesis, one flagship paper, and one live app directly reachable above the fold.',
        zh: '受作者随笔《To Garden This World from a Wasteland》启发，将首页重构为一座无需重型外部引擎的 3D 群岛。访客可 360° 拖拽旋转、切换晨光/黄昏/夜灯天色，点击任意地标看团子驾纸船驶向该处并打开双语档案；同时首屏即可直达一句话定位、代表论文与可运行的代表应用。',
      },
      whyFits: {
        en: 'Turns an abstract hybrid identity (computational sociologist + AI builder + personal essayist) into intuitive spatial geography: you immediately see how tools, empirical research, essays, and personal gardening form neighboring islands in one coherent world rather than disconnected nav tabs.',
        zh: '把“计算社会科学研究者 + AI 独立开发者 + 随笔作者”这一跨界身份转化为一眼可读的空间地理：工具、研究、写作与花园不再是冰冷的导航栏，而是同一海域里彼此呼应的岛屿。',
      },
      makeItReal: {
        effort: {
          en: 'Medium–High (2–3 weeks) to refine bespoke island silhouettes, touch gesture physics, and an authoring config that auto-places new projects onto islands.',
          zh: '中高（2–3 周）：打磨定制岛屿地标几何、移动端手势惯性，以及根据 frontmatter 自动将新项目落位到岛屿的配置机制。',
        },
        upkeep: {
          en: 'Low once data-driven: adding a project only requires assigning an island and slot in the shared catalog; visual landmarks stay declarative.',
          zh: '数据驱动后维护成本低：新增项目只需在共享目录指定所属岛屿与地标样式，无需手改渲染代码。',
        },
        risks: {
          en: 'Performance & Accessibility: heavy WebGL/Three.js bundles can stall mobile Safari and hide content from screen readers. Mitigated here with a custom ~16 KB 3D projection canvas, instant landmark pill buttons, prefers-reduced-motion pause, and a complete semantic text directory below.',
          zh: '性能与无障碍风险：重型 3D 库易拖慢手机浏览器并屏蔽读屏器。本原型采用约 16 KB 轻量 3D 投影画布，配合键盘地标快捷按钮、减弱动态偏好适配与下方完整语义文本目录化解。',
        },
        fallback: {
          en: 'A single “Text directory” jump button in the hero plus a full SSR semantic index rendered directly below the canvas so visitors with slow devices, no JS, or screen readers get every Selected/Latest link immediately.',
          zh: '首屏提供“直达文字目录”按钮，且画布下方直接由服务端静态渲染完整精选/最新目录，无 JS 或读屏用户可零障碍阅读全部内容。',
        },
      },
    },
    {
      id: 2,
      path: '/lab/2/',
      slug: 'judgment-lab',
      tag: { en: 'Prototype 2 · Playable Game', zh: '原型 2 · 可玩 AI 认知小游戏' },
      title: { en: 'Judgment Lab: Don’t Let the Model Think For You', zh: '判断力实验室 · 可玩 AI 互动游戏' },
      metaphor: {
        en: 'A 4-round playable micro-game hosted by Tuanzi where visitors make real AI & social-science calls first—then unlock Yuxin’s work as the reveal.',
        zh: '由团子主持的四回合互动挑战：访客先凭直觉做判断，再通过揭晓机制走进作者的真实论文与 AI 产品。',
      },
      concept: {
        en: 'Turns passive portfolio scrolling into active learning. Across four brisk playable rounds—guessing survey vs. social-media opinion alignment (Opinion Structures & LLM-as-Reviewer), sorting human vs. AI delegation cards (Mind Imprint & protect-brain), budgeting a 12-token context window to spot causal flaws (EdaDreams & Software Labor Market), and assembling a tailored 2027 learning stack—visitors experience Yuxin’s intellectual core firsthand before clicking into her repos and essays.',
        zh: '将“被动浏览个人主页”变成“主动参与四轮小游戏”：猜跨社会民意在调查与社媒的分化、分拣“交给人还是交给 AI”的任务卡、用 12 格上下文预算揪出招聘数据的因果漏洞，最后生成专属学习清单。每一轮都直接由作者的真实论文、工具与文章驱动。',
      },
      whyFits: {
        en: 'Directly embodies “AI builder and AI learner”: instead of claiming to care about independent judgment and human-AI collaboration, the site teaches those exact principles through play—making visitors leave smarter and curious to inspect the real code behind each round.',
        zh: '最直接地呼应“AI 构建者与学习者”的定位：与其口头宣称“重视独立思考与人机边界”，不如让访客在 90 秒的游戏里亲身体验这些洞见，自然产生点开源码与文章的好奇心。',
      },
      makeItReal: {
        effort: {
          en: 'Medium (1–2 weeks) for the game shell + ongoing editorial craft to keep rounds fresh and empirically grounded without overstating working-paper claims.',
          zh: '中等（1–2 周）搭建游戏引擎，并需结合编辑把关确保每轮题面既好玩又不夸大工作论文结论。',
        },
        upkeep: {
          en: 'Medium: every quarter Yuxin can swap in a new “Season / Round” drawn from her latest experiment or paper, turning the homepage into an episodic arcade.',
          zh: '中等：可按季度以最新实验或论文替换一轮“新赛季关卡”，让主页成为持续更新的互动小展厅。',
        },
        risks: {
          en: 'Risk of feeling like a quiz gate that blocks impatient recruiters or collaborators. Mitigated by placing a “Skip to Selected & Latest” rail right above the fold and letting visitors jump to any round or open the full text index in one tap.',
          zh: '风险在于忙碌的合作者可能不想被迫答题。通过首屏右侧/上方提供“跳过游戏直看精选与最新”快捷入口与完整文字档案化解。',
        },
        fallback: {
          en: 'Full semantic HTML summary of all rounds, insights, Selected work, and Latest updates rendered cleanly below the game board with zero JS required.',
          zh: '游戏棋盘下方直接静态输出各轮核心问题、精选作品与最新动态的完整文字版，关闭 JS 也能完整访问。',
        },
      },
    },
    {
      id: 3,
      path: '/lab/3/',
      slug: 'living-workbench',
      tag: { en: 'Prototype 3 · Interactive Workbench', zh: '原型 3 · 活的实验台与笔记' },
      title: { en: 'The Living Workbench', zh: '活的实验工作台 · 可运行微演示' },
      metaphor: {
        en: 'An open graph-paper lab notebook holding three genuinely runnable micro-demos alongside an honest Selected vs. Latest engineering ledger.',
        zh: '一本摊开的方格纸实验笔记本：首屏直接放三件可动手试玩的微装置，旁边是诚实区分“精选/最新”的工程台账。',
      },
      concept: {
        en: 'Lets visitors touch Yuxin’s craft in ten seconds rather than reading three paragraphs of biography. Right on the homepage sit three client-side interactive instruments drawn directly from her real projects: (A) a “My Note First, AI Hint Second” reading companion (Mind Imprint / Booky Lab), (B) a Survey vs. Social-Media & LLM-Reviewer opinion-matrix lens (Opinion Structures / LLM-as-Reviewer), and (C) a DailyNuts × Lingloom digest & FSRS mnemonic deck—paired with a transparent Selected vs. Latest ledger.',
        zh: '不等访客读完三段自我介绍，10 秒内直接上手体验作者的手艺。页面内嵌三件纯前端可运行微装置：A.“先写我的想法、再解锁 AI 提示”阅读器（思维印记 / Booky Lab）；B. 调查 vs 社媒 vs LLM 评审者意见矩阵镜（跨社会意见研究 / LLM-as-Reviewer）；C. DailyNuts × Lingloom 双语日报与间隔重复卡片，并附诚实的精选/最新台账。',
      },
      whyFits: {
        en: 'Yuxin’s own motto is “I learn new methods through implementation and use prototypes to test ideas.” A living workbench proves that philosophy immediately: every flagship idea has a tactile miniature you can poke, break, and inspect right next to its GitHub repo and dates.',
        zh: '高度契合“通过实现来学习新方法、用原型验证想法”的个人信条：每一项核心研究或产品都不只停留在封面图，而是自带一件可点击、可试验的微型原型，紧挨着代码库与真实时间线。',
      },
      makeItReal: {
        effort: {
          en: 'Medium (1–2 weeks) to build reusable workbench card primitives and hook live static JSON (e.g., DailyNuts latest feed) into Instrument C at build time.',
          zh: '中等（1–2 周）：沉淀通用实验台卡片组件，并在构建期接入 DailyNuts 等公开静态 JSON，实现半自动保鲜。',
        },
        upkeep: {
          en: 'Low–Medium: the Selected/Latest ledger auto-syncs from Eleventy content + allowlisted GitHub metadata; micro-demos only change when Yuxin wants to showcase a new prototype.',
          zh: '中低：精选与最新台账可由 Eleventy 内容与白名单 GitHub 元数据自动生成；微演示只需在推出代表新作时替换。',
        },
        risks: {
          en: 'Visual density on 390px mobile screens and potential over-simplification of research charts. Mitigated with clean single-column stacked tabs on mobile, explicit “Illustrative model · see paper/code” caveats, and strong ≥ 4.5:1 paper-and-ink contrast.',
          zh: '风险在于 390px 手机端容易信息过密，或示意图表被误当成正式实证数据。通过移动端单列标签切换、明确“方法机制示意，详见论文与代码”标注及高对比度排版化解。',
        },
        fallback: {
          en: 'Because the workbench is native semantic HTML + progressive enhancement, every demo card degrades gracefully into readable text excerpts, tables, and direct links.',
          zh: '工作台完全基于语义化 HTML 渐进增强：即便关闭脚本，每件实验装置仍自然退化为清晰的说明、数据表与直达链接。',
        },
      },
    },
    {
      id: 4,
      path: '/lab/4/',
      slug: 'constellation',
      tag: { en: 'Prototype 4 · Growing Map', zh: '原型 4 · 生长中的知识星图' },
      title: { en: 'The Growing Star-Map', zh: '生长中的知识星图 · 时间轴观象台' },
      metaphor: {
        en: 'A nocturnal observatory where every paper, app, and essay is a star connected by ideas—with a 2022–2026 time-lapse scrubber and Tuanzi-guided star tours.',
        zh: '一座会随学习而生长的夜空观象台：每篇论文、工具与随笔都是一颗星，配有 2022–2026 生长时间轴与团子导览星路。',
      },
      concept: {
        en: 'Frames Yuxin’s work as an evolving map of curiosity rather than a static archive. Visitors can scrub or play a 2022 → Dec 2026 time-lapse to watch her trajectory ignite—from Tsinghua policy-diffusion networks to PKU/Princeton opinion research to December 2026 AI learning apps—or launch one of three Tuanzi-guided cited tours (“How I study AI & society”, “Tools that protect human thinking”, “Built in Dec 2026”) that step star-by-star with commentary and a Daylight Paper high-contrast toggle.',
        zh: '将个人主页塑造成一张“持续生长的好奇心星图”。访客可拖动或播放 2022 → 2026 年 12 月的时间轴，亲眼看见从清华政策网络、北大/普林斯顿意见研究到 2026 年末高频 AI 产品构建的演化轨迹；也可一键开启三条团子带队的主题星路导览，并支持切换高对比度的日间纸面模式。',
      },
      whyFits: {
        en: 'Directly showcases “AI learner” as a visible arc over time: visitors see not just isolated trophies, but how one research question sparks a tool (Opinion Structures → LLM-as-Reviewer → review-hub) and how personal essays shape product taste (Wasteland Garden → Booky Lab → Mind Imprint).',
        zh: '把“持续学习者”的过程真正可视化：访客看到的不是孤立的成果列表，而是问题如何催生工具（跨社会意见研究 → LLM-as-Reviewer → review-hub）、随笔如何滋养产品品味（荒原花园 → Booky Lab → 思维印记）。',
      },
      makeItReal: {
        effort: {
          en: 'Medium (1–2 weeks): graph layout is deterministic and data-driven from frontmatter `connections` + `date`, so new posts automatically appear as new stars.',
          zh: '中等（1–2 周）：星图坐标由共享目录中的时间与 `connections` 字段确定性计算，未来每发一篇新文或新仓库都会自动长出一颗新星。',
        },
        upkeep: {
          en: 'Very low: just tag each new entry with 1–3 related slugs and a date; the timeline scrubber, constellation edges, and “Latest” halo update automatically.',
          zh: '极低：每次新增内容只需标注日期与 1–3 个关联条目，时间轴、星群连线与最新星晕会自动更新。',
        },
        risks: {
          en: 'Dark star-maps can hurt legibility on sunny phone screens or become a confusing “hairball” graph if too many nodes overlap. Mitigated with deterministic clustered orbits (never overlapping), touch-friendly star cards on mobile, a 1-click Daylight Paper theme switch, and a full linked text index underneath.',
          zh: '深色星图在强光手机屏下可能不易读，节点过多也容易变成杂乱毛线团。通过分组确定性轨道避免重叠、手机端大触控星卡、一键日间纸面模式与下方完整文字目录化解。',
        },
        fallback: {
          en: 'Complete chronological & constellation-grouped semantic directory rendered directly below the observatory canvas, plus full keyboard tabbing across every star.',
          zh: '星图画布下方完整渲染按星群与时间组织的语义目录，且每一颗星均支持完整键盘 Tab 与回车浏览。',
        },
      },
    },
  ];

  return {
    generatedAt: '2026-12-19',
    identity,
    items,
    selectedItems: items.filter((item) => item.selected),
    latestItems: [...items].filter((item) => item.latest).sort((a, b) => b.date.localeCompare(a.date)),
    prototypes,
    blindSpotNotes: {
      en: [
        'Unpublished drafts (6 entries) and private working-paper abstracts are excluded.',
        'Booky Lab is shown as a preview evolution of public epub-reader-tauri pending owner confirmation of public scope.',
        'December 2026 public GitHub repositories (DailyNuts, lingloom, vocab-builder, LLM-as-Reviewer, opinion-structure-across-societies) are included with explicit GitHub push dates.',
      ],
      zh: [
        '已排除全部 6 篇未发布草稿及未公开的工作论文摘要。',
        'Booky Lab 暂作为公开仓库 epub-reader-tauri 的演进预览展示，公开范围待作者确认。',
        '已纳入 2026 年 12 月公开 GitHub 仓库（DailyNuts、lingloom、vocab-builder、LLM-as-Reviewer、opinion-structure-across-societies），并显式标注 GitHub 更新日期。',
      ],
    },
  };
}
