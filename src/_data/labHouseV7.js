import fs from 'node:fs/promises';
import path from 'node:path';
import { milestones } from '../assets/biography.js';

export default async function buildLabHouseV7() {
  const root = process.cwd();
  const [sportsRaw, papersRaw] = await Promise.all([
    fs.readFile(path.join(root, 'src/_data/sports.json'), 'utf8'),
    fs.readFile(path.join(root, 'src/_data/papers.json'), 'utf8'),
  ]);
  const rawSports = JSON.parse(sportsRaw);
  const rawPapers = JSON.parse(papersRaw);

  async function hasContentFile(rel) {
    try {
      await fs.access(path.join(root, rel));
      return true;
    } catch {
      return false;
    }
  }

  async function resolveRoute(localPath) {
    if (!localPath || !localPath.startsWith('/')) return localPath;
    const m = localPath.match(/^\/(projects|blog|notes|reports)\/([^/#?]+)\//);
    if (!m) return localPath;
    const exists = await hasContentFile(`content/${m[1]}/${m[2]}/index.md`);
    return exists ? localPath : `https://houx15.github.io${localPath}`;
  }

  // Strictly built from src/_data/sports.json only — zero invented events, zero distances disguised as bib numbers.
  const races = rawSports.map((r, idx) => {
    const brokenTls = typeof r.url === 'string' && r.url.includes('race.leiut.cn');
    const isTri = /铁人三项|Triathlon/i.test(r.name.en + r.name['zh-CN']);
    const parsedKm = Number((r.distance.en.match(/(\d+(?:\.\d+)?)\s*km/i) || [])[1] || 0);
    return {
      id: `race-${idx + 1}`,
      date: r.date,
      name: { en: r.name.en, zh: r.name['zh-CN'] },
      distance: { en: r.distance.en, zh: r.distance['zh-CN'] },
      discipline: isTri
        ? { en: 'Standard-Distance Triathlon', zh: '标准距离铁人三项' }
        : { en: 'Trail Running', zh: '越野跑 / 跑山赛' },
      isTriathlon: isTri,
      url: brokenTls ? null : r.url,
      linkNote: brokenTls
        ? {
            en: 'Organizer URL omitted (legacy TLS hostname mismatch on race.leiut.cn)',
            zh: '主办方旧页面证书域名不匹配，暂不附外链',
          }
        : null,
      km: parsedKm,
      dnf: /DNF/i.test(r.distance.en),
      isGap: true,
      gaps: {
        bibNumber: true,
        finishTime: true,
        elevationGain: !isTri,
        personalStory: true,
        resultUrl: Boolean(brokenTls || !r.url),
      },
    };
  });

  const publishedPapers = rawPapers.published.map((p, idx) => ({
    id: p.id,
    tabCode: `${p.year}-${String(idx + 1).padStart(2, '0')}`,
    year: p.year,
    onlineYear: p.onlineYear || p.year,
    title: { en: p.title.en, zh: p.title['zh-CN'] },
    authors: { en: p.authors.en.join(', '), zh: p.authors['zh-CN'].join('、') },
    journal: { en: p.journal.en, zh: p.journal['zh-CN'] },
    volume: p.volume,
    doi: p.doi,
    url: p.doi
      ? (p.id === 'nlp-review' ? '/research/#nlp-review' : p.id === 'trust-imputation' ? '/research/#trust-imputation' : `https://doi.org/${p.doi}`)
      : `/research/#${p.id}`,
    externalUrl: p.abstractURL || (p.doi ? `https://doi.org/${p.doi}` : null),
    abstract: p.abstract
      ? { en: p.abstract.en, zh: p.abstract['zh-CN'] }
      : {
          en: 'Published in Chinese Journal of Sociology (2025, Vol. 11(1), pp. 121–157; DOI: 10.1177/2057150X241306780). Full abstract is hosted on the journal page.',
          zh: '发表于 Chinese Journal of Sociology（2025 年第 11 卷第 1 期，第 121–157 页；DOI: 10.1177/2057150X241306780）。完整摘要见期刊页面。',
        },
  }));

  const workingNotes = {
    'opinion-structures': {
      url: '/research/#opinion-structures',
      repoUrl: 'https://github.com/houx15/opinion-structure-across-societies',
      note: {
        en: 'Compares associations among nine policy opinions in surveys and social media across the US, Europe, and China using pairwise correlations, semantic similarity, and effective dimensionality. Public analysis code on GitHub; manuscript abstract withheld prior to publication.',
        zh: '比较美国、欧洲与中国的问卷调查及社交媒体数据中九类政策意见之间的关联（两两相关、语义相似度与有效维度）。分析代码已在 GitHub 公开；正式发表前暂不公开论文摘要。',
      },
    },
    'friends-polarization': {
      url: '/research/#friends-polarization',
      repoUrl: null,
      note: {
        en: 'Working manuscript by Junming Huang, Yu Xie, and Yuxin Hou examining how scale-free network structure biases opinion perception and boosts online polarization. Manuscript abstract withheld prior to publication.',
        zh: '黄俊铭、谢宇、侯煜欣合作的工作论文，探讨无标度网络如何造成意见感知偏差并推动在线意见极化；正式发表前暂不公开摘要。',
      },
    },
    'gender-norms': {
      url: '/research/',
      repoUrl: null,
      note: {
        en: 'Working manuscript by Jia Yu, Rachel Ngai, Ting Chen, and Yuxin Hou (authors alphabetical). Abstract withheld prior to publication.',
        zh: '于佳、Rachel Ngai、陈婷、侯煜欣合作的工作论文（作者按姓氏字母排序）；正式发表前暂不公开摘要。',
      },
    },
    'gender-participation': {
      url: '/research/',
      repoUrl: null,
      note: {
        en: 'Working manuscript by Yuxin Hou and Airan Liu on Weibo accounts’ circulation and expression across public affairs and celebrity culture. Abstract withheld prior to publication.',
        zh: '侯煜欣、刘爱然合作的工作论文，考察微博账号在公共事务与明星文化领域的信息传播与表达；正式发表前暂不公开摘要。',
      },
    },
    'ai-superpowers': {
      url: '/research/',
      repoUrl: null,
      note: {
        en: 'Collaborative working manuscript led by Yu Xie with coauthors at Princeton and Peking University. Abstract withheld prior to publication.',
        zh: '谢宇领衔、普林斯顿大学与北京大学合作团队的工作论文；正式发表前暂不公开摘要。',
      },
    },
  };

  const workingPapers = rawPapers.working.map((p, idx) => {
    const extra = workingNotes[p.id] || { url: '/research/', repoUrl: null, note: { en: 'Working manuscript.', zh: '工作论文。' } };
    return {
      id: p.id,
      tabCode: `WP-${String(idx + 1).padStart(2, '0')}`,
      title: { en: p.title.en, zh: p.title['zh-CN'] },
      authors: { en: p.authors.en.join(', '), zh: p.authors['zh-CN'].join('、') },
      url: extra.url,
      repoUrl: extra.repoUrl,
      note: extra.note,
    };
  });

  // Four connected rooms: every adjacent wing in the 2x2 house connects via painted full-height wall doors.
  const rooms = [
    {
      id: 'study',
      name: { en: 'The Study', zh: '书房' },
      subtitle: {
        en: 'Bookshelf notes, oak offprint cabinet, folded broadsheets, writing desk, and a concealed wainscot panel',
        zh: '胡桃木书架、橡木抽印本档案柜、边桌折叠报摞、窗前书桌与护墙暗板',
      },
      art: '/assets/lab/v7/art/study-v7.webp',
      grid: { col: 0, row: 0 },
      doors: [
        {
          id: 'door-study-to-studio',
          to: 'studio',
          kind: 'interior',
          label: { en: 'Glass-Paned Door to Studio & Podcast', zh: '通往画室与播客角的玻璃木门' },
          box: { x: 0.16, y: 0.31, w: 0.095, h: 0.35 },
        },
        {
          id: 'door-study-to-workshop',
          to: 'workshop',
          kind: 'interior',
          label: { en: 'Oak Door to Geek Workshop', zh: '通往极客工坊的橡木门' },
          box: { x: 0.755, y: 0.32, w: 0.095, h: 0.38 },
        },
      ],
    },
    {
      id: 'workshop',
      name: { en: 'Geek Workshop', zh: '极客工坊' },
      subtitle: {
        en: 'Hardware workbench, operable vintage CRT computer, door to AI Factory, and the snowy mountain door',
        zh: '硬件实验台、可操作窗口系统的老式电脑、小工厂门与雪山木门',
      },
      art: '/assets/lab/v7/art/workshop-v7.webp',
      grid: { col: 1, row: 0 },
      doors: [
        {
          id: 'door-workshop-to-study',
          to: 'study',
          kind: 'interior',
          label: { en: 'Oak Door back to Study', zh: '返回书房的橡木门' },
          box: { x: 0.17, y: 0.31, w: 0.095, h: 0.38 },
        },
        {
          id: 'door-workshop-to-factory',
          to: 'factory',
          kind: 'interior',
          label: { en: 'Workshop Door to AI Team Factory', zh: '通往 AI 小工厂的工坊木门' },
          box: { x: 0.68, y: 0.27, w: 0.088, h: 0.36 },
        },
        {
          id: 'door-mountains',
          to: 'mountains',
          kind: 'portal-mountain',
          label: { en: 'Alpine Timber Door · Mt. Siguniang & Sports Rack', zh: '雪山木门 · 四姑娘山与运动装备架' },
          box: { x: 0.78, y: 0.33, w: 0.10, h: 0.38 },
        },
      ],
    },
    {
      id: 'studio',
      name: { en: 'Studio & Podcast', zh: '画室与播客角' },
      subtitle: {
        en: 'North-light easel & upright canvas rack, Emergence FM tape deck, Study & Factory doors, and the Milky Way door',
        zh: '北光画架与画框架、《涌现FM》开盘录音台、书房与工厂门及银河星盘门',
      },
      art: '/assets/lab/v7/art/studio-v7.webp',
      grid: { col: 0, row: 1 },
      doors: [
        {
          id: 'door-studio-to-study',
          to: 'study',
          kind: 'interior',
          label: { en: 'Glass-Paned Door back to Study', zh: '返回书房的玻璃木门' },
          box: { x: 0.155, y: 0.32, w: 0.095, h: 0.38 },
        },
        {
          id: 'door-studio-to-factory',
          to: 'factory',
          kind: 'interior',
          label: { en: 'Oak Door to AI Team Factory', zh: '通往 AI 小工厂的橡木门' },
          box: { x: 0.68, y: 0.29, w: 0.088, h: 0.36 },
        },
        {
          id: 'door-galaxy',
          to: 'galaxy',
          kind: 'portal-galaxy',
          label: { en: 'Astrolabe Door · Milky Way & Travel Globe', zh: '星盘木门 · 坠入银河与旅行地球仪' },
          box: { x: 0.79, y: 0.34, w: 0.095, h: 0.38 },
        },
      ],
    },
    {
      id: 'factory',
      name: { en: 'AI Team Factory', zh: 'AI 小工厂' },
      subtitle: {
        en: 'Four clockwork-and-oak stations linked by brass pneumatic tubes: Schedule, Code, Research, and Writing',
        zh: '由黄铜气动管道串联的四座工位：日程调度、代码锻造、研究化验与写作校样',
      },
      art: '/assets/lab/v7/art/factory-v7.webp',
      grid: { col: 1, row: 1 },
      doors: [
        {
          id: 'door-factory-to-studio',
          to: 'studio',
          kind: 'interior',
          label: { en: 'Oak Door to Studio & Podcast', zh: '通往画室与播客角的橡木门' },
          box: { x: 0.175, y: 0.31, w: 0.095, h: 0.37 },
        },
        {
          id: 'door-factory-to-workshop',
          to: 'workshop',
          kind: 'interior',
          label: { en: 'Oak Door back to Geek Workshop', zh: '返回极客工坊的橡木门' },
          box: { x: 0.775, y: 0.32, w: 0.095, h: 0.38 },
        },
      ],
    },
  ];

  // Every station maps to its OWN dedicated close-up illustration (1-to-1, zero shared backgrounds).
  // Note:study-hidden-diary is placed LAST in Study's tab order with a neutral wainscot label so it stays a genuine discovery.
  const stations = [
    {
      id: 'study-bookshelf',
      room: 'study',
      art: '/assets/lab/v7/art/station-bookshelf.webp',
      box: { x: 0.275, y: 0.17, w: 0.145, h: 0.43 },
      title: { en: 'Walnut Bookshelf', zh: '胡桃木书架' },
      verb: { en: 'Pull a clothbound volume & curl pages', zh: '抽出布面藏书拖拽翻页' },
      returnLabel: { en: 'Slide volume back onto shelf', zh: '合上书本推回书架' },
      catalogIds: ['mass-notes', 'nlp-review'],
    },
    {
      id: 'study-papers-cabinet',
      room: 'study',
      art: '/assets/lab/v7/art/station-papers-cabinet.webp',
      box: { x: 0.425, y: 0.35, w: 0.075, h: 0.19 },
      title: { en: 'Oak Offprint Filing Cabinet', zh: '橡木学术抽印本档案柜' },
      verb: { en: 'Slide oak drawers & lift offprints', zh: '推拉抽屉取阅论文抽印本' },
      returnLabel: { en: 'Push oak drawer shut', zh: '放回抽印本推上抽屉' },
      catalogIds: ['trust-imputation', 'nlp-review', 'policy-diffusion', 'opinion-structures', 'friends-polarization'],
    },
    {
      id: 'study-newspapers',
      room: 'study',
      art: '/assets/lab/v7/art/station-newspaper.webp',
      box: { x: 0.27, y: 0.61, w: 0.125, h: 0.18 },
      title: { en: 'Folded Broadsheet Newspaper Stack', zh: '边桌折叠宽幅报摞' },
      verb: { en: 'Unfold newsprint broadsheets', zh: '展开报纸翻看专栏文章' },
      returnLabel: { en: 'Refold newspaper onto side table', zh: '折好报纸放回边桌' },
      catalogIds: ['software-labor', 'protect-brain'],
    },
    {
      id: 'study-desk-drafts',
      room: 'study',
      art: '/assets/lab/v7/art/closeup-study-desk.webp',
      box: { x: 0.51, y: 0.38, w: 0.17, h: 0.24 },
      title: { en: 'Writing Desk & Manuscript Folio', zh: '窗前书桌与未定稿夹' },
      verb: { en: 'Pull brass lamp chain & turn loose draft sheets', zh: '拉动台灯珠链翻阅散页手稿' },
      returnLabel: { en: 'Close manuscript portfolio', zh: '合上亚麻手稿夹' },
      catalogIds: [],
    },
    {
      id: 'study-hidden-diary',
      room: 'study',
      secret: true,
      art: '/assets/lab/v7/art/station-diary.webp',
      box: { x: 0.68, y: 0.48, w: 0.072, h: 0.145 },
      title: { en: 'Window-Bench Wainscot Panel', zh: '窗下护墙木板' },
      verb: { en: 'Inspect recessed wood seam', zh: '查看护墙木板接缝' },
      returnLabel: { en: 'Slide wainscot panel shut', zh: '扣好搭扣合上护墙暗板' },
      catalogIds: ['garden-wasteland', 'time-essay'],
    },

    // === GEEK WORKSHOP ===
    {
      id: 'workshop-bench',
      room: 'workshop',
      art: '/assets/lab/v7/art/closeup-workbench.webp',
      box: { x: 0.285, y: 0.19, w: 0.22, h: 0.43 },
      title: { en: 'Hardware Workbench & Parts', zh: '硬件实验台与零件' },
      verb: { en: 'Inspect hardware rigs & live oscilloscope', zh: '测试硬件原型与示波器波形' },
      returnLabel: { en: 'Step back from workbench', zh: '离开硬件实验台' },
      catalogIds: [],
    },
    {
      id: 'workshop-computer',
      room: 'workshop',
      art: '/assets/lab/v7/art/closeup-computer.webp',
      box: { x: 0.515, y: 0.33, w: 0.16, h: 0.27 },
      title: { en: 'Vintage CRT Computer', zh: '老式台式电脑' },
      verb: { en: 'Boot WorkbenchOS & drag desktop windows', zh: '操作桌面多窗口系统与终端' },
      returnLabel: { en: 'Step back from CRT monitor', zh: '离开电脑屏幕' },
      catalogIds: ['mind-imprint', 'knoweia', 'booky-epub', 'edadreams', 'lingloom', 'vocab-builder'],
    },

    // === PAINTING STUDIO & PODCAST CORNER ===
    {
      id: 'studio-easel',
      room: 'studio',
      art: '/assets/lab/v7/art/closeup-easel.webp',
      box: { x: 0.26, y: 0.34, w: 0.23, h: 0.34 },
      title: { en: 'North-Light Easel & Canvas Rack', zh: '北光画架与画框架' },
      verb: { en: 'Set linen frames on easel & test gouache palette', zh: '取放亚麻画框并试色水粉调色盘' },
      returnLabel: { en: 'Step back from easel', zh: '离开画架' },
      catalogIds: [],
    },
    {
      id: 'studio-podcast',
      room: 'studio',
      art: '/assets/lab/v7/art/closeup-podcast.webp',
      box: { x: 0.50, y: 0.28, w: 0.165, h: 0.35 },
      title: { en: 'Emergence FM Recording Desk', zh: '《涌现FM》播客录音台' },
      verb: { en: 'Engage reel transport & inspect two-pass timeline', zh: '按下开盘机琴键查看双轮剪辑时间轴' },
      returnLabel: { en: 'Stop reel deck & step back', zh: '停下开盘机退后' },
      catalogIds: ['podcast-cutter'],
    },

    // === AI TEAM FACTORY (4 machines sharing the dedicated Factory Control Floor scene with per-machine camera framing) ===
    {
      id: 'factory-schedule',
      room: 'factory',
      art: '/assets/lab/v7/art/station-factory.webp',
      box: { x: 0.29, y: 0.23, w: 0.195, h: 0.36 },
      title: { en: 'Schedule & Dispatch Machine', zh: '日程时间块与派单台' },
      verb: { en: 'Flip 30-min block tiles & pull brass lever', zh: '拨动半小时时间块并拉动派单杆' },
      returnLabel: { en: 'Step back from factory machine', zh: '退回小工厂全景' },
      catalogIds: [],
    },
    {
      id: 'factory-code',
      room: 'factory',
      art: '/assets/lab/v7/art/station-factory.webp',
      box: { x: 0.535, y: 0.22, w: 0.215, h: 0.38 },
      title: { en: 'Code Foundry Console', zh: '代码多终端与跳线台' },
      verb: { en: 'Plug worktree jumpers & light verification bulbs', zh: '插拔跳线点亮三道核验灯' },
      returnLabel: { en: 'Step back from factory machine', zh: '退回小工厂全景' },
      catalogIds: ['claude-coach'],
    },
    {
      id: 'factory-research',
      room: 'factory',
      art: '/assets/lab/v7/art/station-factory.webp',
      box: { x: 0.28, y: 0.59, w: 0.215, h: 0.26 },
      title: { en: 'Research Assay Balance', zh: '文献分拣与分布化验台' },
      verb: { en: 'Test candidate survey distribution balance', zh: '在黄铜天平上对照民调分布评审' },
      returnLabel: { en: 'Step back from factory machine', zh: '退回小工厂全景' },
      catalogIds: ['lit-flow', 'llm-as-reviewer', 'personal-benchmark'],
    },
    {
      id: 'factory-writing',
      room: 'factory',
      art: '/assets/lab/v7/art/station-factory.webp',
      box: { x: 0.55, y: 0.59, w: 0.22, h: 0.25 },
      title: { en: 'Editorial Galley Proof Press', zh: '红笔校样滚筒压印机' },
      verb: { en: 'Roll galley proof & verify source anchors', zh: '摇动校样滚筒核查原文锚点' },
      returnLabel: { en: 'Step back from factory machine', zh: '退回小工厂全景' },
      catalogIds: ['review-hub', 'dailynuts'],
    },
  ];

  // Bookshelf Volumes — true multi-spread paired left/right pages so every turn advances BOTH pages across a 3D curling leaf.
  const bookshelfBooks = [
    {
      id: 'vol-mass',
      isGap: false,
      spineColor: '#245963',
      spineBand: '#DFB968',
      spineTitle: { en: 'MASS Notes', zh: 'MASS 笔记' },
      title: { en: 'MASS: Multi-Agent Experience to Model Capability', zh: 'MASS：多智能体经验如何转化为模型能力' },
      author: { en: 'Yuxin Hou · Reading Note', zh: '侯煜欣 · 学习笔记' },
      url: await resolveRoute('/notes/mass-multi-agent-self-supervision/'),
      spreads: [
        {
          left: {
            kicker: { en: 'EX LIBRIS · READING NOTE', zh: '藏书笺 · 论文拆解笔记' },
            heading: { en: 'MASS: Distilling Multi-Agent Experience into Base Models', zh: 'MASS：多智能体经验如何转化为模型能力' },
            body: {
              en: 'Notes on workflow search, trajectory filtering, and supervised fine-tuning—auditing where multi-agent self-supervision genuinely improves a 27B base model and where iteration saturates.',
              zh: '拆解 MASS 的工作流搜索、轨迹筛选与监督微调，逐项核对两轮迭代的真实收益与边际边界。',
            },
          },
          right: {
            kicker: { en: 'SECTION I · WORKFLOW SEARCH', zh: '一 · 工作流搜索与轨迹筛选' },
            heading: { en: '119 Verified Trajectories Across Eight Task Families', zh: '8 类任务采样与 119 条高分轨迹汇总' },
            body: {
              en: 'Starting from Qwen3.6-27B, MASS samples 8 task families x 18 multi-agent rollouts, ranks candidates with Bradley-Terry comparisons to keep the top 15, and distills 119 traces (17.22M tokens) via 19h of LoRA SFT on 6xH100.',
              zh: '以 Qwen3.6-27B 为基座，在 8 类任务 × 18 次采样后经 Bradley–Terry 排序保留前 15 名，汇总 119 条轨迹（17.22M tokens），在 6×H100 上执行 19 小时 LoRA 微调。',
            },
          },
        },
        {
          left: {
            kicker: { en: 'SECTION II · MARGINAL AUDIT', zh: '二 · 两轮迭代的收益核对' },
            heading: { en: 'Round 1 Structural Gain vs. Round 2 Saturation', zh: '首轮跃升与第二轮边际递减' },
            body: {
              en: 'Round 1 captures the bulk of multi-step decomposition and self-check habits. By Round 2, self-generated trajectories stop introducing novel failure recoveries, revealing a clear diversity ceiling.',
              zh: '第一轮微调吸收了绝大部分多步拆解与自检习惯；进入第二轮后，自生成轨迹难以产生新的错误恢复模式，收益迅速逼近多样性天花板。',
            },
          },
          right: {
            kicker: { en: 'SECTION III · IMPLICATION', zh: '三 · 延伸思考：人类实践知识' },
            heading: { en: 'Why Human Reframing Remains the Scarcer Signal', zh: '为什么人类纠偏仍是更稀缺的信号' },
            body: {
              en: 'When pure agent-to-agent rollouts saturate, the missing training signal is human judgment at decision forks—knowing when a plausible plan asks the wrong question.',
              zh: '当纯智能体轨迹很快饱和时，真正稀缺的是人在关键分岔口推翻表面合理方案的判断力——这也是后续《实践知识流通》一文的起点。',
            },
          },
        },
      ],
    },
    {
      id: 'vol-yiyun-li',
      isGap: false,
      spineColor: '#7D3527',
      spineBand: '#E8C985',
      spineTitle: { en: 'Yiyun Li', zh: '李翊云' },
      title: { en: 'Things in Nature Merely Grow', zh: 'Things in Nature Merely Grow' },
      author: { en: 'Yiyun Li (2025)', zh: '李翊云 · FSG (2025)' },
      url: await resolveRoute('/blog/to-garden-this-world-from-a-wasteland/'),
      spreads: [
        {
          left: {
            kicker: { en: 'CITED IN PERSONAL ESSAY', zh: '个人随笔引述书目' },
            heading: { en: 'Things in Nature Merely Grow', zh: 'Things in Nature Merely Grow' },
            body: {
              en: 'Yiyun Li, Farrar, Straus and Giroux (2025). Penciled margin reflection recorded while writing “To Garden This World from a Wasteland.”',
              zh: '李翊云 2025 年著作。在写作英文随笔《To Garden This World from a Wasteland》时直接引述了书中的核心句子。',
            },
          },
          right: {
            kicker: { en: 'PENCILED UNDERLINE', zh: '铅笔划线批注' },
            heading: { en: '“Things in nature merely grow.”', zh: '“自然界里的事物，只是生长而已。”' },
            body: {
              en: 'Not everything needs to justify itself as an optimized project deliverable. Keeping a personal site like a garden rather than a storefront leaves room for thoughts to grow at their own pace.',
              zh: '并非所有事情都要先证明产出回报才有资格存在。把个人一角当作花园而非橱窗来照料，才能留住自然生长的尺度。',
            },
          },
        },
      ],
    },
    {
      id: 'vol-freedman',
      isGap: false,
      spineColor: '#2E5266',
      spineBand: '#E0C078',
      spineTitle: { en: 'Freedman', zh: 'Freedman' },
      title: { en: 'Statistical Models and Shoe Leather', zh: 'Statistical Models and Shoe Leather' },
      author: { en: 'David A. Freedman (1991)', zh: 'David A. Freedman (1991)' },
      url: await resolveRoute('/blog/review-hub/'),
      spreads: [
        {
          left: {
            kicker: { en: 'RESEARCH DESIGN ANCHOR', zh: '研究设计方法基石' },
            heading: { en: 'Statistical Models and Shoe Leather', zh: 'Statistical Models and Shoe Leather' },
            body: {
              en: 'David A. Freedman, Sociological Methodology (1991). Directly shaped the architecture of review-hub’s research-design critique engine.',
              zh: 'David A. Freedman 经典方法论文，直接启发了 review-hub 审阅系统从“字面核对”走向“研究设计与证据链审视”。',
            },
          },
          right: {
            kicker: { en: 'MARGIN NOTE', zh: '方法批注' },
            heading: { en: 'Design Before Regression Cosmetics', zh: '先问识别设计，再谈统计修饰' },
            body: {
              en: 'Checking that prose matches table digits is shallow review; deeper review asks whether shoe-leather data collection and research design actually establish the causal or descriptive claim.',
              zh: '只核对正文数字与表格是否一致只是浅层校对；真正的审阅要追问数据生成过程与研究设计是否足以支撑结论。',
            },
          },
        },
      ],
    },
    {
      id: 'vol-little-rubin',
      isGap: false,
      spineColor: '#45684C',
      spineBand: '#DFC383',
      spineTitle: { en: 'Little & Rubin', zh: '缺失数据分析' },
      title: { en: 'Statistical Analysis with Missing Data', zh: 'Statistical Analysis with Missing Data (3rd ed.)' },
      author: { en: 'Little & Rubin (2019)', zh: 'Little & Rubin (2019)' },
      url: '/research/#trust-imputation',
      spreads: [
        {
          left: {
            kicker: { en: 'IMPUTATION READING LIST', zh: '插补研究书单首卷' },
            heading: { en: 'Statistical Analysis with Missing Data (3rd ed.)', zh: 'Statistical Analysis with Missing Data (3rd ed.)' },
            body: {
              en: 'Roderick J. A. Little and Donald B. Rubin (2019). Classical MCAR / MAR / MNAR benchmark framing our CFPS international-trust LLM imputation paper.',
              zh: '公开仓库 data-imputation-reading-list 首部参考著作，为《国际政治科学》CFPS 国际信任缺失值插补研究提供经典缺失机制参照。',
            },
          },
          right: {
            kicker: { en: 'EMPIRICAL CONNECTION', zh: '实证衔接' },
            heading: { en: 'Non-Random Nonresponse in Attitude Surveys', zh: '态度调查中的非随机缺失（MNAR）' },
            body: {
              en: 'When respondents withhold sensitive international-trust ratings, longitudinal household context helps domestic LLMs recover latent social context alongside classical MICE baselines.',
              zh: '在敏感态度问题上，拒答本身往往与潜在态度相关；结合纵贯家庭语境的本土大模型在非随机缺失条件下展现出良好的数据保真度。',
            },
          },
        },
      ],
    },
    {
      id: 'vol-normal-tech',
      isGap: false,
      spineColor: '#765124',
      spineBand: '#E8CB88',
      spineTitle: { en: 'Normal Tech', zh: '常态技术' },
      title: { en: 'AI as Normal Technology', zh: 'AI as Normal Technology' },
      author: { en: 'Narayanan & Kapoor (2025)', zh: 'Narayanan & Kapoor (2025)' },
      url: await resolveRoute('/blog/ai-long-run-economic-development/'),
      spreads: [
        {
          left: {
            kicker: { en: 'POLITICAL ECONOMY NOTE', zh: '技术扩散阅读笔记' },
            heading: { en: 'AI as Normal Technology', zh: 'AI as Normal Technology' },
            body: {
              en: 'Arvind Narayanan and Sayash Kapoor (2025). Discussed in “Long-Run Growth and Job Opportunities in the AI Era.”',
              zh: '在《AI 时代的长期增长与工作机会》中展开讨论的技术扩散视角。',
            },
          },
          right: {
            kicker: { en: 'TWO DIFFERENT CLOCKS', zh: '两套不同的时钟' },
            heading: { en: 'Capability Benchmarks vs. Institutional Adoption', zh: '模型能力跃迁与组织制度调适' },
            body: {
              en: 'Model capability can leap within months while workflow accountability, verification bottlenecks, and newcomer apprenticeship ladders adjust on a much slower institutional clock.',
              zh: '模型能力可以在数月内跃升，但企业工作流重组、责任边界与新人培养阶梯的演化遵循慢得多的制度时钟。',
            },
          },
        },
      ],
    },
    {
      id: 'vol-owner-blank',
      isGap: true,
      spineColor: '#5B493B',
      spineBand: '#C9B38C',
      spineTitle: { en: 'Ex Libris', zh: '待题藏书' },
      title: { en: 'Uninscribed Linen Volume', zh: '未题签亚麻布面藏书' },
      author: { en: 'Awaiting Owner Reading List', zh: '待作者补充私人书单' },
      url: null,
      spreads: [
        {
          left: {
            kicker: { en: 'EX LIBRIS · YUXIN HOU', zh: '藏书票 · 侯煜欣' },
            heading: { en: 'Reserved Shelf Slot for Personal Favorites', zh: '留给私人常翻爱书的空白书页' },
            body: {
              en: 'Kept intentionally blank rather than inventing a reading list. Listed in the owner checklist for 10–20 personal books (novels, poetry, sociology, endurance running).',
              zh: '宁可诚实留白，也不杜撰私人书单。已列入待补清单，等待作者提供 10–20 本论文引用之外的常翻读物与批注。',
            },
          },
          right: {
            kicker: { en: 'MARGIN', zh: '留白页' },
            heading: { en: '—', zh: '—' },
            body: {
              en: 'Supply title, author, and a one-sentence reading note to inscribe additional volumes on this shelf.',
              zh: '提供书名、作者与一句个人感受即可题入书架。',
            },
          },
        },
      ],
    },
  ];

  // Folded Broadsheet Newspaper Issues (all 7 published non-personal essays)
  const newspaperIssues = [
    {
      id: 'issue-software-labor',
      date: '2026-10',
      edition: { en: 'Labor Market Audit', zh: '软件劳动市场实证' },
      headline: {
        en: 'AI and the Software Labor Market: Entry-Level Hiring vs. Rate Cycles',
        zh: 'AI 时代的软件劳动市场：技术重组、岗位层级与职业进入',
      },
      deck: {
        en: 'Revelio Labs posting trajectories show the software hiring downturn began during 2022 monetary tightening prior to ChatGPT, alongside sharper junior compression.',
        zh: '基于 Revelio Labs 岗位与履历数据的梳理：软件招聘回落始于 2022 年加息周期（早于 ChatGPT 发布），初级岗位收缩幅度深于高级岗位。',
      },
      colLeft: {
        subhead: { en: 'Aggregate Posting Trajectory', zh: '月度岗位总量与占比变化' },
        text: {
          en: 'US monthly job postings moved from 130.75M down to 54.65M before rebounding to 87.48M, while software’s share shifted from 9.30% to 5.35%.',
          zh: '美国月度岗位发布量从峰值 130.75 万降至 54.65 万后回升至 87.48 万，软件岗位占比由 9.30% 降至 5.35%。',
        },
      },
      colRight: {
        subhead: { en: 'Entry-Level vs. Senior Contraction', zh: '初级入职与高级层级对比' },
        text: {
          en: 'Junior inflows contracted by -52.5% vs. -42.6% for senior tiers—clear compression, though descriptive trends alone do not prove direct AI substitution.',
          zh: '初级岗位入职降幅（-52.5%）深于高级岗位（-42.6%），但仅凭描述性时间序列仍不能把冻结周期的构成效应简单等同于 AI 直接替代。',
        },
      },
      url: await resolveRoute('/blog/ai-software-entry-level-evidence/'),
    },
    {
      id: 'issue-action-resilience',
      date: '2026-10',
      edition: { en: 'Human-AI Cadence', zh: '人机协作节奏' },
      headline: {
        en: 'Action Resilience: Treating Yourself and AI as One Organization',
        zh: 'Action Resilience：当我和 AI 一起工作',
      },
      deck: {
        en: 'When task throughput jumps, old self-evaluation clocks drift—requiring a clear line between management, review, and unhurried creation.',
        zh: 'AI 改变了任务推进的速度，也改变了评价自我的参照系：区分管理、审核与创作，把自己与 AI 作为一个组织来理解。',
      },
      colLeft: {
        subhead: { en: 'Review Bandwidth as Bottleneck', zh: '审阅带宽成为真正瓶颈' },
        text: {
          en: 'Parallel agent output creates an illusion of effortless progress while quietly saturating human verification attention.',
          zh: '并行智能体产出容易制造永不停歇的推进感，却在不知不觉间耗尽人的审核注意力。',
        },
      },
      colRight: {
        subhead: { en: 'Protecting Creative Ambiguity', zh: '给创作保留模糊期' },
        text: {
          en: 'Dispatch and review guard floor quality, whereas original framing requires slow tolerance for not-yet-structured ideas.',
          zh: '派单与审核负责守住质量底线，而真正的原创构思需要容忍尚未成型的模糊探索。',
        },
      },
      url: await resolveRoute('/blog/action-resilience/'),
    },
    {
      id: 'issue-protect-brain',
      date: '2026-09',
      edition: { en: 'Cognitive Division', zh: '人机分工维度' },
      headline: {
        en: 'What to Delegate to AI, and What to Keep for Yourself',
        zh: '把什么交给 AI，把什么留给自己',
      },
      deck: {
        en: 'Evaluating tasks along Simple/Complex, Known/Unknown, and Minor/Important axes—and why human capability still needs deliberate practice.',
        zh: '从简单/复杂、已知/未知、次要/重要三个维度讨论人机分工，并追问当工具能做更多事时，人应当保留哪些核心判断。',
      },
      colLeft: {
        subhead: { en: 'Three Decision Dimensions', zh: '三维分流框架' },
        text: {
          en: 'Simple, known, low-stakes execution can be delegated; complex, unknown, high-stakes problem framing and identification belong in human hands.',
          zh: '简单、已知、次要的执行可放心委派；复杂、未知、重要的问题定义与研究识别必须亲自完成。',
        },
      },
      colRight: {
        subhead: { en: 'Deliberate Manual Reps', zh: '保留亲手推导的训练' },
        text: {
          en: 'High-level taste atrophies if every intermediate struggle is skipped; keeping core reps preserves independent judgment.',
          zh: '如果跳过所有中间推导的挣扎，高阶审美与直觉也会随之退化。',
        },
      },
      url: await resolveRoute('/blog/protect-brain/'),
    },
    {
      id: 'issue-growth-and-systems',
      date: '2026-08–09',
      edition: { en: 'Growth & Systems', zh: '长期增长与系统架构' },
      headline: {
        en: 'Long-Run Growth, Compile-Time Agent UI (AUI), Practice Knowledge & Deployment',
        zh: '长期增长、AUI 编译期接口、实践知识流通与前后端部署边界',
      },
      deck: {
        en: 'Four essays examining newcomer learning ladders, generating GUI + MCP from one source tree, de-identifying human-AI know-how, and container/serverless boundaries.',
        zh: '四篇专栏合辑：AI 时代的新人入行阶梯、从同一源码生成 GUI 与 MCP 接口、去隐私化人机实践经验提取，以及服务器/容器/Serverless 责任边界。',
      },
      colLeft: {
        subhead: { en: 'Growth & Practice Knowledge', zh: '长期增长与经验流通' },
        text: {
          en: 'Broad prosperity depends on preserving junior apprenticeship paths (/blog/ai-long-run-economic-development/) and circulating scrubbed human coaching know-how (/blog/practice-knowledge/).',
          zh: '广泛收益取决于保留新人在实践中成长的阶梯，并让人教 AI 的隐性经验脱敏流通。',
        },
      },
      colRight: {
        subhead: { en: 'AUI & Deployment Models', zh: 'AUI 与部署责任边界' },
        text: {
          en: 'AUI compiles UI semantics into typed agent tools (/blog/agent-ui/), while Deployment Models maps state and ops lines across VMs, containers, and serverless (/blog/deployment-models/).',
          zh: '《AUI》探索编译期生成 Agent 接口；《前后端部署》厘清状态持久化与容器编排的适用边界。',
        },
      },
      url: await resolveRoute('/blog/ai-long-run-economic-development/'),
      extraLinks: [
        { label: { en: 'AUI', zh: 'AUI 接口' }, url: await resolveRoute('/blog/agent-ui/') },
        { label: { en: 'Practice Knowledge', zh: '实践知识流通' }, url: await resolveRoute('/blog/practice-knowledge/') },
        { label: { en: 'Deployment Models', zh: '前后端部署' }, url: await resolveRoute('/blog/deployment-models/') },
      ],
    },
  ];

  // Writing Desk Loose Draft Sheets (zero leaked draft:true files, accurate 2025-11-06 note summary)
  const deskManuscripts = [
    {
      id: 'ms-unscheduled',
      isGap: false,
      kicker: { en: 'PUBLISHED NOTE · 2025-11-06', zh: '已发表工作笔记 · 2025-11-06' },
      title: { en: 'Leaving Room for Things Whose Value Cannot Yet Be Proven', zh: '我的效率系统，留不下那些暂时无用的事' },
      body: {
        en: '“Concrete tasks are a flood; they automatically fill all available time.” — Written on Nov 6, 2025 while auditing an optimizer-like 16-block daily schedule: if an activity must prove its payoff upfront to enter the queue, reading unrelated books, painting, or open-ended writing get crowded out before they begin.',
        zh: '“具体的事情是洪水，会自动填充所有的时间。”——写于 2025 年 11 月 6 日对自身优化器式排程的反思：如果一件事必须先证明收益才有资格分到时间，看闲书、画画或没有预设产出的写作在一开始就会被系统挤出队列。',
      },
      url: await resolveRoute('/blog/claude-work-habits/'),
    },
    {
      id: 'ms-novel-gap',
      isGap: true,
      kicker: { en: 'MANUSCRIPT FOLDER · OWNER SUPPLY GAP', zh: '未定稿手稿夹 · 待作者补充' },
      title: { en: 'Works Still Being Polished (Perhaps a Novel One Day)', zh: '仍在打磨中的长文与未来小说手稿位' },
      body: {
        en: 'Unlined cotton sheets clipped on the blotter—reserved for essays under revision or a future long-form fiction draft. Repository entries marked draft: true remain strictly excluded until the author approves.',
        zh: '桌面手稿夹中的留白棉纸——留给正在打磨的文章或某一天动笔的小说；仓库内标为 draft: true 的草稿均严格保持私密，不在此展示。',
      },
      url: null,
    },
  ];

  // Hidden Wainscot Personal Diary (two-sided turnable spreads, real personal essays + biography)
  const diarySpreads = [
    {
      left: {
        date: '2026 · Personal Essay',
        title: { en: 'To Garden This World from a Wasteland', zh: 'To Garden This World from a Wasteland' },
        body: {
          en: 'Personal essay published in Personal Writing (/writing/personal/). Quoted anchor from Yiyun Li: “Things in nature merely grow.”',
          zh: '收录于主站「个人写作」专栏（/writing/personal/）的英文随笔，引述李翊云：“Things in nature merely grow.”',
        },
        url: await resolveRoute('/blog/to-garden-this-world-from-a-wasteland/'),
      },
      right: {
        date: '2026 · Personal Essay',
        title: { en: 'This Is How I Learn About Time', zh: 'This Is How I Learn About Time' },
        body: {
          en: 'A personal essay on sadness, the passing of time, and carrying on—published in the Personal Writing archive.',
          zh: '关于悲伤、时间流逝与继续前行的英文私人随笔，收录于「个人写作」专栏。',
        },
        url: await resolveRoute('/blog/this-is-how-i-learn-about-time/'),
      },
    },
    {
      left: {
        date: '2015 — 2027',
        title: { en: 'Documented Milestones', zh: '求学、创业与公益轨迹' },
        body: {
          en: 'Tsinghua Mechanical Engineering B.E. (2015–21) -> Oxford exchange (2016) & Guizhou rural camps (2016–17) -> Higgz CTO (2016–22) -> PEER, Shiguang Poetry & Tsinghua Education M.A. (2021–24) -> PKU Sociology PhD (2024–28) & Princeton VSRC (2026–27).',
          zh: '清华机械本科（2015–21）→ 牛津暑期交流（2016）与贵州遵义夏令营（2016–17）→ 悉之教育联合创始人兼 CTO（2016–22）→ PEER、是光诗歌与清华教育硕士（2021–24）→ 北大社会学博士（2024–28）与普林斯顿访问（2026–27）。',
        },
        url: '/about/',
      },
      right: {
        date: 'Unwritten Leaf',
        isGap: true,
        title: { en: 'Blank Ruled Pages (Awaiting Owner Diary Entries)', zh: '留白日记页（待作者放入愿意公开的自述）' },
        body: {
          en: 'Reserved for personal diary notes or self-reflections that the owner chooses to place in this hidden cubby.',
          zh: '安静留白的横线页，留待作者补充愿意放进护墙板暗格的私人日记片段。',
        },
        url: null,
      },
    },
  ];

  // Geek Workshop Hardware Workbench
  const hardwareProjects = [
    {
      id: 'hw-zrobot',
      isGap: false,
      code: 'RIG-01',
      name: { en: 'Zrobot · AI Learning Tablet & USB Camera Flow', zh: 'Zrobot · 语音讲题与同步板书学习平板' },
      spec: { en: 'React Native Android · External USB Camera · RTC Voice + Split Chalkboard Stream', zh: 'Android 学习平板 · 外接 USB 顶置摄像头取景 · 实时语音与板书双流协调' },
      image: (await hasContentFile('content/projects/zrobot/assets/frame-3.png'))
        ? '/projects/zrobot/assets/frame-3.png'
        : 'https://houx15.github.io/projects/zrobot/assets/frame-3.png',
      imageCaption: {
        en: 'Video frame retained by the author showing device and chalkboard layout (not a measurement of accuracy or latency).',
        zh: '作者保留的短演示视频截帧，呈现实际设备与板书界面形态。',
      },
      summary: {
        en: 'Handles USB document-camera discovery/cropping and external RTC audio on Android, separating spoken explanation from synchronized step-by-step chalkboard events and turn-ID cancellation.',
        zh: '包含移动端外接 USB 摄像头的发现、权限、预览与裁剪逻辑及外部 RTC 音频处理，将口语讲解流与带轮次标识的同步板书分流协调。',
      },
      url: await resolveRoute('/projects/zrobot/'),
    },
    {
      id: 'hw-supernono',
      isGap: false,
      code: 'RIG-02',
      name: { en: 'SuperNono · Dual-Path Single-Mic Meeting Assistant', zh: 'SuperNono · 单麦克风双语音路径会议助手' },
      spec: { en: 'Tauri + Rust Binary Voice WebSocket · Speaker Echo Gate · Local Markdown Minutes', zh: 'Tauri + Rust 二进制语音链路 · 扬声器回声丢弃门控 · 本地纪要落盘' },
      image: (await hasContentFile('content/projects/supernono/assets/supernono.JPG'))
        ? '/projects/supernono/assets/supernono.JPG'
        : 'https://houx15.github.io/projects/supernono/assets/supernono.JPG',
      imageCaption: {
        en: 'SuperNono v0.9.2 wake-word question capture screen retained by the author.',
        zh: '作者保留的 SuperNono v0.9.2 唤醒后问题采集测试界面。',
      },
      summary: {
        en: 'Shares one room microphone between continuous incremental meeting transcription and wake-word (“Hey Nono”) live voice Q&A, discarding mic input until local speaker playback finishes to prevent echo self-interruption.',
        zh: '共用一支现场麦克风分流持续会议转写与“嘿 Nono”实时语音问答，等待本机扬声器播完后再恢复拾音以消除回声自打断。',
      },
      url: await resolveRoute('/projects/supernono/'),
    },
    {
      id: 'hw-meche-gap',
      isGap: true,
      code: 'RIG-03',
      name: { en: 'Mechanical Engineering & Manufacturing Shop Tray (Owner Gap)', zh: '机械工程与制造业现场零件盘（待作者补实物照）' },
      spec: { en: 'Tsinghua B.E. Mechanical Engineering (2015–2021) · Manufacturing AI Advisor (2025–2026)', zh: '清华大学机械工程学士 (2015–2021) · 制造业企业 AI 顾问与转型实施 (2025–2026)' },
      image: null,
      imageCaption: null,
      summary: {
        en: 'Biography records a B.E. in Mechanical Engineering at Tsinghua and 2025–2026 AI advisory/implementation work across manufacturing companies. Parts tray reserved for owner photos of student builds or hardware boards.',
        zh: '履历记录了清华大学机械工程本科背景及 2025–2026 年在制造业企业的 AI 咨询与转型实施；零件盘预留空位，待作者补充硬件或机械实物照片。',
      },
      url: '/about/',
    },
  ];

  // Geek Workshop Vintage Computer — Real Windowed WorkbenchOS Applications
  const computerApps = [
    {
      id: 'mind-imprint',
      catalogId: 'mind-imprint',
      cmd: 'mind-imprint',
      iconLabel: 'MindImprint',
      name: { en: 'Mind Imprint (The Mark of Thinking)', zh: '思维印记 Mind Imprint' },
      kind: { en: 'Web Application', zh: '已上线 Web 应用' },
      summary: {
        en: 'AI learning platform for reading, writing, courses, and research projects with structured thinking cards that record your own process.',
        zh: '支持阅读、写作、课程与研究项目的 AI 学习平台，提供结构化思维工具卡并记录思考过程。',
      },
      url: 'https://mind-web.uni-robot.cn/',
      articleUrl: await resolveRoute('/projects/mind-imprint/'),
      repoUrl: 'https://github.com/houx15/mind-imprint',
    },
    {
      id: 'knoweia',
      catalogId: 'knoweia',
      cmd: 'knoweia',
      iconLabel: 'Knoweia',
      name: { en: 'Knoweia · Socratic Course Desktop', zh: 'Knoweia 编程学习桌面端' },
      kind: { en: 'Electron + Python Sidecar', zh: '桌面端多智能体应用' },
      summary: {
        en: 'Desktop course environment pairing Companion Agent, Roadmap Manager, Memo Agent, and local Python code execution.',
        zh: '把课程目标、本地 Python 执行与学习伙伴、路线管理器、备忘录 Agent 放进同一桌面环境。',
      },
      url: 'https://knoweia.com/',
      articleUrl: await resolveRoute('/projects/knoweia/'),
      repoUrl: 'https://github.com/houx15/llm-course-desktop',
    },
    {
      id: 'epub-reader',
      catalogId: 'booky-epub',
      cmd: 'epub-reader',
      iconLabel: 'EPUBReader',
      name: { en: 'Desktop EPUB Reader', zh: 'EPUB Reader 桌面阅读器' },
      kind: { en: 'Tauri + Rust', zh: 'Tauri 桌面阅读器' },
      summary: {
        en: 'Refocuses desktop reading around local EPUB files, per-book typography settings, full-text search, and local Markdown notes.',
        zh: '以本地文件、按书保存的排版设置与本地笔记为核心重新收拢桌面阅读体验。',
      },
      url: 'https://github.com/houx15/epub-reader-tauri',
      articleUrl: await resolveRoute('/projects/epub-reader-tauri/'),
      repoUrl: 'https://github.com/houx15/epub-reader-tauri',
    },
    {
      id: 'edadreams',
      catalogId: 'edadreams',
      cmd: 'edadreams',
      iconLabel: 'EdaDreams',
      playable: 'edadreams',
      name: { en: 'EdaDreams · Context-Budget Mystery', zh: 'EdaDreams 探案解谜原型' },
      kind: { en: 'Playable Puzzle Prototype', zh: '上下文容量解谜游戏' },
      summary: {
        en: 'Puzzle prototype framed as a fictional AI analytics console where evidence filtering, 10-slot context budget, and delegation are gameplay decisions.',
        zh: '以虚构 AI 分析平台为界面的解谜原型，让证据筛选、10 格上下文容量与能力委托成为玩家决策。',
      },
      url: await resolveRoute('/projects/edadreams/'),
      articleUrl: await resolveRoute('/projects/edadreams/'),
      repoUrl: null,
    },
    {
      id: 'lingloom',
      catalogId: 'lingloom',
      cmd: 'lingloom',
      iconLabel: 'Lingloom',
      playable: 'lingloom',
      name: { en: 'Lingloom & vocab-builder', zh: 'Lingloom 与 vocab-builder' },
      kind: { en: 'Language Learning Tools', zh: '多语词卡与自然拼读工具' },
      summary: {
        en: 'Public repositories for interest-driven JP/ES/FR FSRS flashcards (nomu, gustar, commander) and Unit 1 phonics decomposition (sh-ee-p, sh-i-p, c-a-t-s).',
        zh: '公开仓库中的日/西/法语境 FSRS 词卡原型与教材同步自然拼读拆分练习器。',
      },
      url: 'https://github.com/houx15/lingloom',
      articleUrl: null,
      repoUrl: 'https://github.com/houx15/vocab-builder',
    },
    {
      id: 'career-pal',
      catalogId: null,
      cmd: 'career-pal',
      iconLabel: 'CareerSuite',
      name: { en: 'CareerPal & Cyber Silicon Valley', zh: 'CareerPal 与 Cyber Silicon Valley' },
      kind: { en: 'Profile & Matching Designs', zh: '履历规划与人才匹配系统' },
      summary: {
        en: 'Structured capability profiles connecting dialogue, gap analysis, growth plans, and candidate-enterprise pre-communication.',
        zh: '围绕结构化能力画像连接履历整理、岗位分析、成长计划与双向 AI 预沟通。',
      },
      url: await resolveRoute('/projects/career-pal/'),
      articleUrl: await resolveRoute('/projects/cybersiliconvalley/'),
      repoUrl: null,
    },
  ];

  // Painting Studio — 100% honest primed canvases awaiting owner scans (never attributing essay illustration as a personal painting)
  const studioCanvases = [
    {
      id: 'canvas-01',
      isGap: true,
      slot: '01',
      title: { en: 'Stretched Linen Canvas #01 (Awaiting Owner Painting)', zh: '一号亚麻画框（待作者提供原创画作）' },
      medium: { en: 'Gesso-Primed Linen on Oak Stretcher · Owner Supply Slot', zh: '橡木内框刷底亚麻布 · 待补充高清扫描件、标题、年份与媒材' },
      note: {
        en: 'Kept as an honest primed studio canvas rather than framing blog illustrations as paintings. Ready for Yuxin’s real artworks.',
        zh: '保持诚实的刷底画布状态，不把文章配图冒充为个人画作；等待装入作者真实的画作照片或扫描件。',
      },
    },
    {
      id: 'canvas-02',
      isGap: true,
      slot: '02',
      title: { en: 'Cold-Press Cotton Board #02 (Awaiting Watercolor / Gouache)', zh: '二号冷压水彩纸板（待作者提供水彩/水粉作品）' },
      medium: { en: '300gsm Cold-Press Paper · Owner Supply Slot', zh: '300g 冷压棉浆水彩纸 · 待补充作品图像与说明' },
      note: {
        en: 'Try dabbing gouache pigments from the porcelain palette on the right while real studio pieces are being gathered.',
        zh: '在作者整理画室原作期间，可点选右侧白瓷调色盘上的颜料在试色卡上叠色。',
      },
    },
    {
      id: 'canvas-03',
      isGap: true,
      slot: '03',
      title: { en: 'Sketchbook Study Frame #03 (Awaiting Drawing)', zh: '三号速写木框（待作者提供速写原稿）' },
      medium: { en: 'Ink & Wash Sketch Slot · Owner Supply Slot', zh: '钢笔或铅笔速写位 · 待补充年份与一句话背景' },
      note: {
        en: 'In “My Efficiency System” (2025-11-06), painting is named as one of the unscheduled joys worth protecting from task queues.',
        zh: '在 2025-11-06《我的效率系统》一文中特别提到，画画正是那种不该被迫与紧急任务比拼立项收益的事。',
      },
    },
  ];

  // Podcast Corner — Strictly truthful two-pass architecture from content/projects/podcast-cutter-skills/index.md
  const podcastDeck = {
    podcastUrl: 'https://www.xiaoyuzhoufm.com/podcast/666674a69487762727f41838',
    cutterUrl: await resolveRoute('/projects/podcast-cutter-skills/'),
    repoUrl: 'https://github.com/houx15/podcast-cutter-skills',
    disclaimer: {
      en: 'Illustrative two-pass editing schematic from podcast-cutter-skills documentation (not real episode transcript data).',
      zh: '以下为 podcast-cutter-skills 文档中的双轮时间轴隔离架构示意（非真实节目逐字稿数据）。',
    },
    passes: {
      rough: {
        label: { en: 'Pass 1 · Rough Review (Raw Audio Timeline)', zh: '第一轮 · 粗审（原始工作音频时间轴）' },
        note: {
          en: 'Combines character-pattern scans (stutter, filler-run, marker, habit) and agent proposals (region, editorial) mapped strictly to word-level start_ms/end_ms with 1.5s context audition.',
          zh: '合并机械模式扫描（stutter / filler-run / marker / habit）与 Agent 语义提议（region / editorial），严格反查词级 start_ms / end_ms 并支持前后 1.5 秒试听复核。',
        },
        candidates: [
          { kind: 'region', source: 'Agent proposal', status: 'accepted', en: 'Pre-recording equipment check / retake block (word-boundary ms)', zh: '录前设备调试或故障重录区间（按词级时间边界定位）' },
          { kind: 'filler-run', source: 'Pattern scan', status: 'accepted', en: 'Dense consecutive filler run flagged for human audition', zh: '密集连续语气词候选（经人工试听确认非情感停顿后剪除）' },
          { kind: 'habit', source: 'Pattern scan', status: 'rejected', en: 'Short conversational response kept by human reviewer to preserve natural rhythm', zh: '自然对话回应短词（人工复核选择保留，避免剪损真实谈话语气）' },
        ],
      },
      fine: {
        label: { en: 'Pass 2 · Fine Review (Re-Transcribed Rough-Cut Timeline)', zh: '第二轮 · 精修（基于粗剪音频重新转录的独立时间轴）' },
        note: {
          en: 'Timeline isolation rule: Pass 2 runs on a fresh transcription of the rough-cut audio in its own coordinates—never translating back into a fragile global delete list.',
          zh: '时间轴隔离原则：粗剪输出重新转录生成属于粗剪音频的新坐标，精修决定直接作用于粗剪版本，绝不折算回易错的“全局删除列表”。',
        },
        candidates: [
          { kind: 'editorial', source: 'Agent proposal', status: 'accepted', en: 'Redundant restatement of an already clear point (Rough-Cut coordinates)', zh: '同一观点的重复铺垫缩减（使用粗剪音频自身时间坐标）' },
          { kind: 'stutter', source: 'Pattern scan', status: 'accepted', en: 'Mid-sentence character repetition trimmed cleanly in Pass 2', zh: '句中同字重复与口误微调（在第二轮独立复核界面确认）' },
        ],
      },
    },
  };

  // Travel Globe Pins — Strictly built ONLY from src/assets/biography.js and src/_data/sports.json (12 verified stops)
  const travelPins = [
    {
      id: 'pin-beijing',
      lat: 40.00,
      lon: 116.32,
      region: 'china',
      kind: 'campus',
      place: { en: 'Beijing · Tsinghua & Peking University', zh: '北京 · 清华大学与北京大学' },
      period: '2015 — 2028 (expected)',
      note: {
        en: 'Tsinghua Mechanical Engineering B.E. (2015–21) & Institute of Education M.A. (2021–24); Higgz Technology Co-founder & CTO (2016–22); UNICEF China intern (2023); Peking University Sociology PhD student (2024–28).',
        zh: '清华大学机械工程学士（2015–21）与教育研究院硕士（2021–24）、悉之教育联合创始人兼 CTO（2016–22）、联合国儿童基金会中国办公室实习（2023）、北京大学社会研究中心博士生（2024–28）。',
      },
      url: '/about/',
    },
    {
      id: 'pin-princeton',
      lat: 40.35,
      lon: -74.66,
      region: 'global',
      kind: 'campus',
      place: { en: 'Princeton, New Jersey · USA', zh: '美国新泽西 · 普林斯顿大学' },
      period: '2026 — 2027',
      note: {
        en: 'Visiting Student Research Collaborator (VSRC) at Princeton University, alongside the Peking University PhD.',
        zh: '普林斯顿大学访问学生研究合作者（VSRC，2026–2027），与北大博士阶段同期。',
      },
      url: '/about/',
    },
    {
      id: 'pin-oxford',
      lat: 51.75,
      lon: -1.25,
      region: 'global',
      kind: 'campus',
      place: { en: 'Oxford · United Kingdom', zh: '英国 · 牛津大学' },
      period: '2016.07',
      note: {
        en: 'University of Oxford summer exchange participant; coursework in English communication and writing.',
        zh: '2016 年 7 月参加牛津大学暑期交流项目，修读英语交流与写作课程。',
      },
      url: '/about/',
    },
    {
      id: 'pin-zunyi',
      lat: 27.70,
      lon: 106.93,
      region: 'china',
      kind: 'community',
      place: { en: 'Zunyi, Guizhou', zh: '贵州遵义 · 暑期乡村夏令营' },
      period: '2016; 2017',
      note: {
        en: 'Joined two 21-day rural summer camps with Tsinghua University volunteer teaching team, serving as curriculum lead and then team lead.',
        zh: '两次随清华大学书脊支教团赴贵州遵义参与 21 天乡村夏令营，先后任课程组组长与支队长。',
      },
      url: '/about/',
    },
    {
      id: 'pin-siguniang',
      lat: 31.11,
      lon: 102.90,
      region: 'china',
      kind: 'mountain',
      place: { en: 'Mt. Siguniang · Sichuan', zh: '四川 · 四姑娘山' },
      period: '2025-11 & 2026-05',
      note: {
        en: 'Ultra Tour Mt. Siguniang · KLNZ35 (35 km, 2025-11) and Siguniang Mountain Yun Jian Hua Jing Trail Run (29 km, 2026-05).',
        zh: '2025-11 环四姑娘山超级越野跑快乐牛仔 KLNZ35（35 km）与 2026-05 四姑娘山云间花径越野跑寻花环湖（29 km）。',
      },
      url: 'https://www.sgns.cn/info/5a/20-news/6406-2025-11-01-09-22-10',
    },
    {
      id: 'pin-shennongjia',
      lat: 31.74,
      lon: 110.68,
      region: 'china',
      kind: 'mountain',
      place: { en: 'Shennongjia · Hubei', zh: '湖北 · 神农架' },
      period: '2025-09',
      note: {
        en: 'UTSS Shennongjia Forest Trail Run — 70 km.',
        zh: '2025-09 UTSS 神农架森林越野跑（70 km）。',
      },
      url: 'https://itra.run/Races/RaceResults/UTSS.Shennongjia.Forest.Trail.Run.70km/2025/109225',
    },
    {
      id: 'pin-songhua',
      lat: 43.72,
      lon: 126.68,
      region: 'china',
      kind: 'mountain',
      place: { en: 'Songhua Lake · Northeast China', zh: '松花湖 · 东北100跑山赛' },
      period: '2025-08',
      note: {
        en: 'Northeast 100 Songhua Lake Trail Race — 50 km · DNF.',
        zh: '2025-08 东北 100 松花湖跑山赛（50 km · DNF）。',
      },
      url: null,
    },
    {
      id: 'pin-caofeidian',
      lat: 39.27,
      lon: 118.46,
      region: 'china',
      kind: 'mountain',
      place: { en: 'Caofeidian · Hebei', zh: '河北曹妃甸 · 铁人三项公开赛' },
      period: '2025-07',
      note: {
        en: 'Caofeidian International Triathlon Open — Standard distance.',
        zh: '2025-07 曹妃甸铁人三项公开赛（标准距离）。',
      },
      url: 'https://sport.hebei.gov.cn/jingjitiyu/sshd/2025/0721/29575.html',
    },
    {
      id: 'pin-dalian',
      lat: 38.91,
      lon: 121.61,
      region: 'china',
      kind: 'mountain',
      place: { en: 'Dalian · Liaoning', zh: '辽宁大连 · 大连100越野赛' },
      period: '2025-05',
      note: {
        en: 'Dalian 100 Ultra Trail — 50 km.',
        zh: '2025-05 大连 100 越野赛（50 km）。',
      },
      url: null,
    },
    {
      id: 'pin-mountyun',
      lat: 35.55,
      lon: 111.02,
      region: 'china',
      kind: 'mountain',
      place: { en: 'Mount Yun (Yunqiu) · Shanxi', zh: '山西乡宁 · 云丘山越野赛 by UTMB' },
      period: '2025-04',
      note: {
        en: 'Mount Yun by UTMB — 50 km.',
        zh: '2025-04 云丘山越野赛 by UTMB（50 km）。',
      },
      url: 'https://live.utmb.world/mountyun/2025/TMY',
    },
    {
      id: 'pin-wenling',
      lat: 28.37,
      lon: 121.38,
      region: 'china',
      kind: 'mountain',
      place: { en: 'Wenling Golden Coast · Zhejiang', zh: '浙江温岭 · 黄金海岸跑山赛' },
      period: '2025-03',
      note: {
        en: 'Wenling Golden Coast Trail Race — 25 km.',
        zh: '2025-03 温岭黄金海岸跑山赛（25 km）。',
      },
      url: 'https://www.haimont.cn/news/haimont-wenling-trail-running-race.html',
    },
    {
      id: 'pin-chimu',
      lat: 27.97,
      lon: 119.63,
      region: 'china',
      kind: 'mountain',
      place: { en: 'Mt. Chimu (Jingning, Lishui · confirm exact start) · Zhejiang', zh: '浙江景宁 · 环敕木山越野赛（具体起终点待作者确认）' },
      period: '2026-04',
      note: {
        en: 'Chimu Mountain Trail Race — 42 km (placed at Mt. Chimu in Jingning, Lishui; listed for owner coordinate confirmation).',
        zh: '2026-04 环敕木山越野赛（42 km；坐标置于丽水景宁敕木山，待作者确认精确起终点）。',
      },
      url: null,
    },
  ];

  // AI Team Factory — 4 Machines with 100% factual fidelity to claude-work-habits & project docs
  const factoryStations = {
    'factory-schedule': {
      bayX: 0.14,
      code: 'BAY 01 · SCHEDULE',
      role: { en: 'Schedule & Organizational Dispatch', zh: '时间块排程与组织调度机' },
      leadNote: {
        en: 'From the Nov 6, 2025 work-habits note: planning 16 daily 30-minute blocks (completing 14–16) keeps concrete tasks from expanding endlessly—while raising the open question of shifting to 12 task blocks + 4 open blocks for things whose value cannot be proven upfront.',
        zh: '据 2025-11-06《我的效率系统》笔记：当时以每天 16 个半小时 block 管理工作（实际完成约 14–16 个），并与 Claude 讨论过是否改为「12 个任务块 + 4 个不预设产出的探索块」——文中如实记录尚未定下最终固定比例。',
      },
      projects: [
        {
          name: { en: 'EvoHive · Experience-Accumulating AI Team', zh: 'EvoHive · 能积累经验的 AI 团队构想' },
          summary: { en: 'Coordinates people, capabilities, and budgets through one task entry while turning execution runs into reusable operational knowledge.', zh: '通过统一任务入口协调人员、能力与预算，并将执行经验转化为可复用的操作知识。' },
          url: await resolveRoute('/projects/evohive/'),
        },
        {
          name: { en: 'OrgClaw · Organizational Agent Infrastructure', zh: 'OrgClaw · 企业级智能体基础设施构想' },
          summary: { en: 'Designs organizational identity, isolated sandboxes, three data-service tiers, and model proxy management.', zh: '围绕组织权限与知识库设计组织身份、独立执行环境、三类数据服务与模型代理。' },
          url: await resolveRoute('/projects/orgclaw/'),
        },
        {
          name: { en: 'My Efficiency System & Action Resilience', zh: '半小时 Block 反思与 Action Resilience' },
          summary: { en: 'Two essays on protecting unscheduled exploration and managing human + AI as one organization.', zh: '关于为“暂时无用之事”留出规则，以及把自己与 AI 作为一个组织来理解的两篇随笔。' },
          url: await resolveRoute('/blog/claude-work-habits/'),
          secondUrl: await resolveRoute('/blog/action-resilience/'),
        },
      ],
    },
    'factory-research': {
      bayX: 0.38,
      code: 'BAY 02 · RESEARCH',
      role: { en: 'Research Assay & Distribution Verification', zh: '文献树与民调分布化验台' },
      leadNote: {
        en: 'Connects nested-set literature trees, Markdown research contracts, GSS 2018 distribution judging, and personalized 3x model stability benchmarks.',
        zh: '连接嵌套集文献主题树、结构化论文工作流、GSS 2018 候选分布评审与个人高频任务三轮稳定性评测。',
      },
      projects: [
        {
          name: { en: 'SuperPaper · Paper Research & Writing Skills', zh: 'SuperPaper · 论文写作 Agent 工作流' },
          summary: { en: 'Organizes chapters, literature, analysis outputs, and cross-session memory with explicit input/output contracts.', zh: '将章节、文献、分析结果与跨会话记忆组织为 Markdown 项目并明确定义输入输出。' },
          url: await resolveRoute('/projects/superpaper/'),
        },
        {
          name: { en: 'LitFlow · Literature Notes to Review Synthesis', zh: 'LitFlow · 从文献笔记到综述写作' },
          summary: { en: 'Organizes sources, notes, and topic trees across reading and writing views.', zh: '以文献来源、摘录笔记与主题树组织阅读材料，在阅读与写作视图间切换。' },
          url: 'https://litflow-frontend.pages.dev/',
          secondUrl: await resolveRoute('/projects/lit-flow/'),
        },
        {
          name: { en: 'LLM-as-Reviewer & Personal Model Benchmark', zh: 'LLM-as-Reviewer 与个性化模型评测集' },
          summary: { en: 'SSDataBench GSS 2018 candidate distribution reviewer alongside custom personal-preference benchmarks.', zh: '基于 GSS 2018 的候选分布评审实验，以及围绕个人真实任务定制的模型评测方法。' },
          url: 'https://github.com/houx15/LLM-as-Reviewer',
          secondUrl: await resolveRoute('/blog/personal-model-benchmark/'),
        },
      ],
    },
    'factory-code': {
      bayX: 0.63,
      code: 'BAY 03 · CODE',
      role: { en: 'Code Foundry & Multi-Agent Terminals', zh: '多终端代码锻造与规范回归台' },
      leadNote: {
        en: 'Human-directed engineering workflows: centralized planning, isolated execution environments, collaboration-trace coaching, and DESIGN.md visual checks.',
        zh: '人主导的编程工作流：集中规划、隔离执行环境、协作记录复盘建议，以及基于 DESIGN.md 的前端回归检查。',
      },
      projects: [
        {
          name: { en: 'agenTerm · Multi-Agent Coding Terminal', zh: 'agenTerm · 多 Agent 编程终端' },
          summary: { en: 'Centralizes planning and allocates isolated execution terminals with explicit human review decisions.', zh: '集中规划并分配执行环境，在审查与测试节点由人作出明确决策。' },
          url: await resolveRoute('/projects/agenterm/'),
        },
        {
          name: { en: 'Claude Coach & TDDesign', zh: 'Claude Coach 与 TDDesign 界面回归' },
          summary: { en: 'Grounded workflow suggestions from local collaboration history paired with DESIGN.md visual regression checks.', zh: '从本地协作痕迹提取有依据的工具建议，并以 DESIGN.md 检查项核验前端实现。' },
          url: await resolveRoute('/projects/claude-coach/'),
          secondUrl: await resolveRoute('/projects/tddesign/'),
        },
        {
          name: { en: 'Rust Agent SDK & Agora P2P Messaging', zh: 'Rust 共享 Agent 基础层与 Agora 网络' },
          summary: { en: 'Embeddable Rust library for desktop agent apps and CLI peer-to-peer agent discovery/offline relay.', zh: '供桌面端共享的嵌入式 Rust Agent 库，以及支持离线收件的 Agent 通信原型。' },
          url: await resolveRoute('/projects/rust-agent-sdk/'),
          secondUrl: await resolveRoute('/projects/agora/'),
        },
      ],
    },
    'factory-writing': {
      bayX: 0.86,
      code: 'BAY 04 · WRITING',
      role: { en: 'Clean-Context Review & Morning Galley Press', zh: '干净上下文审阅与晨报压印台' },
      leadNote: {
        en: 'Verifying source anchors in a fresh context, reviewing revisions paragraph by paragraph, and pressing automated bilingual morning digests.',
        zh: '在干净上下文中核查原文锚点、逐段接受或拒绝改写建议，并每日自动压印双语科技简报。',
      },
      projects: [
        {
          name: { en: 'review-hub · Human-AI Collaborative Review', zh: 'review-hub · 面向开放产出的协同审阅系统' },
          summary: { en: 'Organizes review findings around Problem / Clue / Decision and verifies anchors in clean contexts.', zh: '围绕问题、线索与决策组织审阅意见，并在干净上下文核实原文锚点。' },
          url: await resolveRoute('/blog/review-hub/'),
        },
        {
          name: { en: 'WriteRight · Paragraph-Level Review Editor', zh: 'WriteRight · 带逐段审阅的写作编辑器' },
          summary: { en: 'Select passages, request targeted edits, and accept or reject changes paragraph by paragraph.', zh: '面向人机协同写作的编辑器练习：选中文字提修改、逐段接受或拒绝。' },
          url: await resolveRoute('/projects/writeright/'),
        },
        {
          name: { en: 'DailyNuts · Automated Bilingual AI Morning Digest', zh: 'DailyNuts · 每日双语 AI 静态简报' },
          summary: { en: 'Automated daily 08:00 UTC arXiv and GitHub digest pipeline.', zh: '每日 08:00 UTC 自动抓取 arXiv 与 GitHub 动态生成的双语简报仓库。' },
          url: 'https://github.com/houx15/DailyNuts',
        },
      ],
    },
  };

  const ownerSupplyChecklist = [
    {
      id: 'supply-paintings',
      isGap: true,
      station: 'studio-easel',
      area: { en: 'Painting Studio · Original Artworks', zh: '画室 · 原创画作与速写扫描件' },
      needed: {
        en: '5–12 scans/photos of real paintings or sketches + title, year, medium, and dimensions (easel canvases are kept as honest primed linen until supplied).',
        zh: '5–12 幅真实画作或速写的高清照片/扫描件，附标题、年份、媒材与尺寸（在提供前画架均保持诚实的刷底亚麻画布状态）。',
      },
    },
    {
      id: 'supply-diary',
      isGap: true,
      station: 'study-hidden-diary',
      area: { en: 'Study Wainscot Cubby · Personal Diary Entries', zh: '书房护墙板暗格 · 私人日记片段' },
      needed: {
        en: 'Dated personal diary notes or self-portraits in words approved for discovery beyond the two published personal essays and CV milestones.',
        zh: '在现有两篇个人英文随笔与履历节点之外，补充愿意放入暗格日记本的私人日记或自述。',
      },
    },
    {
      id: 'supply-drafts',
      isGap: true,
      station: 'study-desk-drafts',
      area: { en: 'Study Writing Desk · Polished Drafts / Future Novel', zh: '书房书桌 · 打磨中的手稿或小说开篇' },
      needed: {
        en: 'Working title(s) and short public-safe excerpt for works in polishing or a future novel (all repo draft: true entries stay excluded).',
        zh: '正在打磨的作品或未来小说构想的暂定题目与可公开片段（仓库内 draft: true 草稿全部保持隐藏）。',
      },
    },
    {
      id: 'supply-books',
      isGap: true,
      station: 'study-bookshelf',
      area: { en: 'Study Bookshelf · Personal Favorite Books', zh: '书房书架 · 10–20 本个人私藏书单' },
      needed: {
        en: '10–20 favorite non-academic books (title, author, and short personal reading note) to fill the blank Ex Libris volumes.',
        zh: '10–20 本论文引用之外的常翻私藏书目（书名、作者与一句个人批注）。',
      },
    },
    {
      id: 'supply-sports',
      isGap: true,
      station: 'door-mountains',
      area: { en: 'Mountain Door & Travel Globe · Race Splits & Event Confirmation', zh: '雪山木门与地球仪 · 完赛分段及旧草稿赛事确认' },
      needed: {
        en: 'Real bib numbers, finish times, and elevation gains for the 9 sports.json races; confirm Mt. Chimu exact venue in Jingning, Lishui; confirm whether superseded materials-v1 events (Ninghai, Xiamen, Shenzhen, Changping) stay excluded or belong in sports.json.',
        zh: '补充 sports.json 九场赛事的真实号码布号、完赛时间与爬升；确认环敕木山在丽水景宁的精确起终点；确认旧清单中的宁海/厦门/深圳/昌平四场赛事是继续排除还是补入 sports.json。',
      },
    },
    {
      id: 'supply-globe',
      isGap: true,
      station: 'door-galaxy',
      area: { en: 'Travel Globe · Additional Leisure Travels', zh: '银河旅行地球仪 · 更多个人旅行足迹' },
      needed: {
        en: 'Cities/countries visited outside academic, volunteer, and race stops, with year and optional postcard photo.',
        zh: '求学、支教与参赛地之外的个人旅行城市/国家、年份与可选明信片照片。',
      },
    },
    {
      id: 'supply-podcast-hw',
      isGap: true,
      station: 'studio-podcast',
      area: { en: 'Podcast Corner & Hardware Bench · Real Episode Picks & DIY Boards', zh: '播客角与硬件台 · 真实单集节选与硬件实物照' },
      needed: {
        en: '3–6 real Emergence FM episode titles/links (or short audio excerpts) and photos of Tsinghua MechE or personal hardware prototypes.',
        zh: '指定 3–6 期《涌现FM》真实代表单集与原声片段，以及清华机械本科或个人硬件原型照片。',
      },
    },
  ];

  return {
    version: 7,
    rooms,
    stations,
    publishedPapers,
    workingPapers,
    bookshelfBooks,
    newspaperIssues,
    deskManuscripts,
    diarySpreads,
    hardwareProjects,
    computerApps,
    studioCanvases,
    podcastDeck,
    races,
    travelPins,
    factoryStations,
    ownerSupplyChecklist,
    milestonesCount: milestones.length,
  };
}
