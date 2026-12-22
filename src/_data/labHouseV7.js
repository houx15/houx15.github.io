import fs from 'node:fs/promises';
import path from 'node:path';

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

  // Strictly built from src/_data/sports.json — zero invented events, zero internal authoring notes in visitor view.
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
        ? { en: 'Standard Triathlon', zh: '标准距离铁三' }
        : { en: 'Trail Run', zh: '山野越野跑' },
      isTriathlon: isTri,
      url: brokenTls ? null : r.url,
      km: parsedKm,
      dnf: /DNF/i.test(r.distance.en),
    };
  });

  const publishedTabLabels = {
    'trust-imputation': { en: 'CFPS Trust Imputation (QJIP)', zh: '国际信任民调插补（国际政治科学）' },
    'nlp-review': { en: 'NLP for Social Science (CJS)', zh: '社会科学自然语言处理综述（CJS）' },
    'talent-policy': { en: 'Talent Policy Diffusion (2002–21)', zh: '人才强国战略政策扩散量化研究' },
    'education-policy': { en: 'Education Strategy Diffusion (12,356 Docs)', zh: '教育强国战略政策扩散特征研究' },
    'dual-governance': { en: 'Discipline–Major Dual Governance', zh: '学科—专业二元治理体系改革' },
  };

  const publishedPapers = rawPapers.published.map((p, idx) => ({
    id: p.id,
    tabCode: `${p.year}-${String(idx + 1).padStart(2, '0')}`,
    tabLabel: publishedTabLabels[p.id] || { en: p.title.en, zh: p.title['zh-CN'] },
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
          en: 'Published in Chinese Journal of Sociology (2025, Vol. 11(1), pp. 121–157; DOI: 10.1177/2057150X241306780). Surveys text representation, computational measurement, causal inference with text, and large language models in social science research.',
          zh: '发表于 Chinese Journal of Sociology（2025 年第 11 卷第 1 期，第 121–157 页；DOI: 10.1177/2057150X241306780），系统梳理社会科学研究中的文本表征、计算测量、文本因果推断与大语言模型方法。',
        },
  }));

  const workingNotes = {
    'opinion-structures': {
      url: '/research/#opinion-structures',
      repoUrl: 'https://github.com/houx15/opinion-structure-across-societies',
      note: {
        en: 'Compares associations among nine policy opinions in surveys and social media across the US, Europe, and China using pairwise correlations, semantic similarity, and effective dimensionality.',
        zh: '比较美国、欧洲与中国的问卷调查及社交媒体数据中九类政策意见之间的关联（两两相关、语义相似度与有效维度）。',
      },
    },
    'friends-polarization': {
      url: '/research/#friends-polarization',
      repoUrl: null,
      note: {
        en: 'Working manuscript by Junming Huang, Yu Xie, and Yuxin Hou examining how scale-free network structure biases opinion perception and amplifies online polarization.',
        zh: '黄俊铭、谢宇、侯煜欣合作的工作论文，探讨无标度网络结构如何造成意见感知偏差并放大在线极化。',
      },
    },
    'gender-norms': {
      url: '/research/',
      repoUrl: null,
      note: {
        en: 'Working manuscript by Jia Yu, Rachel Ngai, Ting Chen, and Yuxin Hou (authors in alphabetical order) on embedding gender norms.',
        zh: '于佳、Rachel Ngai、陈婷、侯煜欣合作的工作论文（作者按姓氏字母排序）。',
      },
    },
    'gender-participation': {
      url: '/research/',
      repoUrl: null,
      note: {
        en: 'Working manuscript by Yuxin Hou and Airan Liu examining circulation and expression across public affairs and celebrity culture on Weibo.',
        zh: '侯煜欣、刘爱然合作的工作论文，考察微博公共事务与娱乐文化领域的信息传播与表达。',
      },
    },
    'ai-superpowers': {
      url: '/research/',
      repoUrl: null,
      note: {
        en: 'Collaborative working manuscript led by Yu Xie with coauthors at Princeton University and Peking University.',
        zh: '谢宇领衔、普林斯顿大学与北京大学合作团队的工作论文。',
      },
    },
  };

  const workingTabLabels = {
    'opinion-structures': { en: 'Cross-Society Opinion Structures', zh: '跨社会民调与社媒意见结构比较' },
    'friends-polarization': { en: 'Friendship Paradox & Polarization', zh: '无标度网络感知偏差与在线极化' },
    'gender-norms': { en: 'Embedding Gender Norms', zh: '性别规范表征研究（合作工作论文）' },
    'gender-participation': { en: 'Gendered Weibo Participation', zh: '微博公共事务与娱乐传播性别差异' },
    'ai-superpowers': { en: 'Race Between AI Superpowers', zh: '中美人工智能竞争力因素比较' },
  };

  const workingPapers = rawPapers.working.map((p, idx) => {
    const extra = workingNotes[p.id] || { url: '/research/', repoUrl: null, note: { en: 'Working manuscript.', zh: '工作论文。' } };
    return {
      id: p.id,
      tabCode: `WP-${String(idx + 1).padStart(2, '0')}`,
      tabLabel: workingTabLabels[p.id] || { en: p.title.en, zh: p.title['zh-CN'] },
      title: { en: p.title.en, zh: p.title['zh-CN'] },
      authors: { en: p.authors.en.join(', '), zh: p.authors['zh-CN'].join('、') },
      url: extra.url,
      repoUrl: extra.repoUrl,
      note: extra.note,
    };
  });

  // Four connected full-bleed rooms with calibrated 4-corner hinged door leaves.
  const rooms = [
    {
      id: 'study',
      name: { en: 'The Study', zh: '书房' },
      shortTab: { en: 'Study', zh: '书房' },
      subtitle: {
        en: 'Bookshelf notes, oak offprint cabinet, folded broadsheets, writing desk, and a quiet wainscot seam',
        zh: '胡桃木书架、橡木抽印本档案柜、边桌折叠报摞、窗前书桌与护墙木板',
      },
      art: '/assets/lab/v7/art/study-v7.webp',
      grid: { col: 0, row: 0 },
      floorplanBox: { x: 0.16, y: 0.08, w: 0.36, h: 0.42 },
      labelPos: { x: 0.33, y: 0.13 },
      doors: [
        {
          id: 'door-study-to-studio',
          to: 'studio',
          kind: 'interior',
          shortTitle: { en: 'To Studio', zh: '去画室' },
          label: { en: 'Glass-Paned Door to Studio & Podcast', zh: '通往画室与播客角的玻璃木门' },
          box: { x: 0.055, y: 0.23, w: 0.14, h: 0.49 },
          leaf: { x0: 0.072, yTop0: 0.262, yBot0: 0.720, x1: 0.188, yTop1: 0.274, yBot1: 0.715, wall: 'left', hinge: 'left', maxAngle: 0.78 },
        },
        {
          id: 'door-study-to-workshop',
          to: 'workshop',
          kind: 'interior',
          shortTitle: { en: 'To Workshop', zh: '去工坊' },
          label: { en: 'Oak Door to Geek Workshop', zh: '通往极客工坊的橡木门' },
          box: { x: 0.822, y: 0.21, w: 0.14, h: 0.64 },
          leaf: { x0: 0.838, yTop0: 0.264, yBot0: 0.808, x1: 0.946, yTop1: 0.252, yBot1: 0.840, wall: 'right', hinge: 'right' },
        },
      ],
    },
    {
      id: 'workshop',
      name: { en: 'Geek Workshop', zh: '极客工坊' },
      shortTab: { en: 'Workshop', zh: '工坊' },
      subtitle: {
        en: 'Hardware workbench, vintage CRT computer, door to AI Factory, and the snowy mountain door',
        zh: '硬件实验台、老式多窗口电脑、小工厂木门与四姑娘山木门',
      },
      art: '/assets/lab/v7/art/workshop-v7.webp',
      grid: { col: 1, row: 0 },
      floorplanBox: { x: 0.53, y: 0.14, w: 0.37, h: 0.40 },
      labelPos: { x: 0.72, y: 0.19 },
      doors: [
        {
          id: 'door-workshop-to-study',
          to: 'study',
          kind: 'interior',
          shortTitle: { en: 'To Study', zh: '回书房' },
          label: { en: 'Oak Door to The Study', zh: '返回书房的橡木门' },
          box: { x: 0.055, y: 0.21, w: 0.14, h: 0.66 },
          leaf: { x0: 0.073, yTop0: 0.250, yBot0: 0.862, x1: 0.178, yTop1: 0.266, yBot1: 0.818, wall: 'left', hinge: 'left' },
        },
        {
          id: 'door-workshop-to-factory',
          to: 'factory',
          kind: 'interior',
          shortTitle: { en: 'To AI Factory', zh: '去小工厂' },
          label: { en: 'Door to AI Team Factory', zh: '通往 AI 小工厂的木门' },
          box: { x: 0.665, y: 0.24, w: 0.115, h: 0.56 },
          leaf: { x0: 0.680, yTop0: 0.278, yBot0: 0.758, x1: 0.768, yTop1: 0.268, yBot1: 0.788, wall: 'right', hinge: 'right' },
        },
        {
          id: 'door-mountains',
          to: 'mountains',
          kind: 'portal-mountain',
          shortTitle: { en: 'Snowy Mountains', zh: '雪山木门' },
          label: { en: 'Alpine Timber Door · Mt. Siguniang & Sports Rack', zh: '雪山木门 · 四姑娘山与运动装备架' },
          box: { x: 0.81, y: 0.20, w: 0.145, h: 0.66 },
          leaf: { x0: 0.8315, yTop0: 0.258, yBot0: 0.811, x1: 0.9435, yTop1: 0.245, yBot1: 0.852, wall: 'right', hinge: 'right' },
        },
      ],
    },
    {
      id: 'studio',
      name: { en: 'Studio & Podcast', zh: '画室与播客角' },
      shortTab: { en: 'Studio', zh: '画室' },
      subtitle: {
        en: 'North-light easel & gouache palette, Emergence FM reel deck, interior doors, and the Milky Way door',
        zh: '北光画架与水粉调色盘、《涌现FM》开盘机、室内木门与银河星盘门',
      },
      art: '/assets/lab/v7/art/studio-v7.webp',
      grid: { col: 0, row: 1 },
      floorplanBox: { x: 0.15, y: 0.50, w: 0.36, h: 0.44 },
      labelPos: { x: 0.24, y: 0.81 },
      doors: [
        {
          id: 'door-studio-to-study',
          to: 'study',
          kind: 'interior',
          shortTitle: { en: 'To Study', zh: '回书房' },
          label: { en: 'Glass-Paned Door to The Study', zh: '返回书房的玻璃木门' },
          box: { x: 0.025, y: 0.24, w: 0.135, h: 0.61 },
          leaf: { x0: 0.042, yTop0: 0.282, yBot0: 0.836, x1: 0.147, yTop1: 0.295, yBot1: 0.796, wall: 'left', hinge: 'left' },
        },
        {
          id: 'door-studio-to-factory',
          to: 'factory',
          kind: 'interior',
          shortTitle: { en: 'To AI Factory', zh: '去小工厂' },
          label: { en: 'Oak Door to AI Team Factory', zh: '通往 AI 小工厂的橡木门' },
          box: { x: 0.675, y: 0.26, w: 0.115, h: 0.56 },
          leaf: { x0: 0.694, yTop0: 0.298, yBot0: 0.778, x1: 0.779, yTop1: 0.288, yBot1: 0.808, wall: 'right', hinge: 'right' },
        },
        {
          id: 'door-galaxy',
          to: 'galaxy',
          kind: 'portal-galaxy',
          shortTitle: { en: 'Milky Way Door', zh: '星盘木门' },
          label: { en: 'Astrolabe Door · Milky Way & Travel Globe', zh: '星盘木门 · 坠入银河与旅行地球仪' },
          box: { x: 0.812, y: 0.22, w: 0.145, h: 0.65 },
          leaf: { x0: 0.832, yTop0: 0.325, yBot0: 0.822, x1: 0.942, yTop1: 0.320, yBot1: 0.865, wall: 'right', hinge: 'right', arched: true },
        },
      ],
    },
    {
      id: 'factory',
      name: { en: 'AI Team Factory', zh: 'AI 小工厂' },
      shortTab: { en: 'Factory', zh: '小工厂' },
      subtitle: {
        en: 'Four clockwork-and-oak stations linked by brass pneumatic tubes: Schedule, Research, Code, and Writing',
        zh: '由黄铜气动管道串联的四座工位：日程调度、研究天平、代码终端与写作压印机',
      },
      art: '/assets/lab/v7/art/factory-v7.webp',
      grid: { col: 1, row: 1 },
      floorplanBox: { x: 0.51, y: 0.53, w: 0.39, h: 0.44 },
      labelPos: { x: 0.71, y: 0.86 },
      doors: [
        {
          id: 'door-factory-to-studio',
          to: 'studio',
          kind: 'interior',
          shortTitle: { en: 'To Studio', zh: '去画室' },
          label: { en: 'Oak Door to Studio & Podcast', zh: '通往画室与播客角的橡木门' },
          box: { x: 0.04, y: 0.24, w: 0.15, h: 0.59 },
          leaf: { x0: 0.058, yTop0: 0.280, yBot0: 0.815, x1: 0.172, yTop1: 0.292, yBot1: 0.778, wall: 'left', hinge: 'left' },
        },
        {
          id: 'door-factory-to-workshop',
          to: 'workshop',
          kind: 'interior',
          shortTitle: { en: 'To Workshop', zh: '回工坊' },
          label: { en: 'Oak Door to Geek Workshop', zh: '返回极客工坊的橡木门' },
          box: { x: 0.815, y: 0.24, w: 0.15, h: 0.60 },
          leaf: { x0: 0.830, yTop0: 0.292, yBot0: 0.778, x1: 0.945, yTop1: 0.280, yBot1: 0.818, wall: 'right', hinge: 'right' },
        },
      ],
    },
  ];

  const stations = [
    {
      id: 'study-bookshelf',
      room: 'study',
      art: '/assets/lab/v7/art/station-bookshelf.webp',
      box: { x: 0.235, y: 0.21, w: 0.175, h: 0.55 },
      shortTitle: { en: 'Bookshelf', zh: '胡桃木书架' },
      title: { en: 'Walnut Bookshelf', zh: '胡桃木书架' },
      verb: { en: 'Pull a clothbound volume & curl pages', zh: '抽出布面藏书翻阅批注' },
      returnLabel: { en: 'Shelve & step back', zh: '退回书房' },
      catalogIds: ['mass-notes', 'nlp-review'],
    },
    {
      id: 'study-papers-cabinet',
      room: 'study',
      art: '/assets/lab/v7/art/station-papers-cabinet.webp',
      artAlt: '/assets/lab/v7/art/station-papers-lower.webp',
      box: { x: 0.415, y: 0.51, w: 0.082, h: 0.23 },
      shortTitle: { en: 'Offprint Cabinet', zh: '抽印本档案柜' },
      title: { en: 'Oak Offprint Filing Cabinet', zh: '橡木学术抽印本档案柜' },
      verb: { en: 'Slide oak drawers & lift offprints', zh: '拉出橡木抽屉取阅抽印本' },
      returnLabel: { en: 'Close drawer', zh: '推上抽屉' },
      catalogIds: ['trust-imputation', 'nlp-review', 'policy-diffusion', 'opinion-structures', 'friends-polarization'],
    },
    {
      id: 'study-newspapers',
      room: 'study',
      art: '/assets/lab/v7/art/station-newspaper.webp',
      box: { x: 0.18, y: 0.78, w: 0.17, h: 0.18 },
      shortTitle: { en: 'Newspapers', zh: '折叠报摞' },
      title: { en: 'Folded Broadsheet Newspaper Stack', zh: '边桌折叠宽幅报摞' },
      verb: { en: 'Unfold newsprint broadsheets', zh: '展开报纸翻看专栏文章' },
      returnLabel: { en: 'Fold newspaper', zh: '折回边桌' },
      catalogIds: ['software-labor', 'protect-brain'],
    },
    {
      id: 'study-desk-drafts',
      room: 'study',
      art: '/assets/lab/v7/art/closeup-study-desk.webp',
      box: { x: 0.52, y: 0.46, w: 0.20, h: 0.33 },
      shortTitle: { en: 'Writing Desk', zh: '窗前书桌' },
      title: { en: 'Writing Desk & Blotter', zh: '窗前书桌与吸墨垫' },
      verb: { en: 'Pull brass lamp chain & turn desk sheets', zh: '拉动台灯铜链翻看稿纸' },
      returnLabel: { en: 'Leave desk', zh: '离开书桌' },
      catalogIds: [],
    },
    {
      id: 'study-hidden-diary',
      room: 'study',
      secret: true,
      art: '/assets/lab/v7/art/station-diary.webp',
      box: { x: 0.725, y: 0.65, w: 0.068, h: 0.145 },
      shortTitle: { en: 'Wainscot Seam', zh: '护墙板暗格' },
      title: { en: 'Window-Bench Wainscot Panel', zh: '窗下护墙木板' },
      verb: { en: 'Inspect recessed wood seam', zh: '查看护墙木板接缝' },
      returnLabel: { en: 'Close panel', zh: '合上护墙板' },
      catalogIds: ['garden-wasteland', 'time-essay'],
    },

    {
      id: 'workshop-bench',
      room: 'workshop',
      art: '/assets/lab/v7/art/closeup-workbench.webp',
      box: { x: 0.215, y: 0.25, w: 0.265, h: 0.60 },
      shortTitle: { en: 'Parts Bench', zh: '硬件实验台' },
      title: { en: 'Hardware Workbench & Parts', zh: '硬件实验台与零件' },
      verb: { en: 'Test hardware rigs & oscilloscope', zh: '测试硬件模块与示波器' },
      returnLabel: { en: 'Leave workbench', zh: '离开实验台' },
      catalogIds: [],
    },
    {
      id: 'workshop-computer',
      room: 'workshop',
      art: '/assets/lab/v7/art/closeup-computer.webp',
      box: { x: 0.495, y: 0.41, w: 0.165, h: 0.37 },
      shortTitle: { en: 'Old Computer', zh: '老式电脑' },
      title: { en: 'Vintage CRT Computer', zh: '老式台式电脑' },
      verb: { en: 'Operate WorkbenchOS windows & zsh', zh: '操作桌面多窗口与终端' },
      returnLabel: { en: 'Step back', zh: '离开电脑' },
      catalogIds: ['mind-imprint', 'knoweia', 'booky-epub', 'edadreams', 'lingloom', 'vocab-builder'],
    },

    {
      id: 'studio-easel',
      room: 'studio',
      art: '/assets/lab/v7/art/closeup-easel.webp',
      box: { x: 0.18, y: 0.34, w: 0.27, h: 0.50 },
      shortTitle: { en: 'Easel & Paint', zh: '画架与调色盘' },
      title: { en: 'North-Light Easel & Gouache Palette', zh: '北光画架与水粉调色盘' },
      verb: { en: 'Brush gouache pigments onto primed linen', zh: '蘸取水粉颜料在画布上试色作画' },
      returnLabel: { en: 'Set brush down', zh: '放下画笔' },
      catalogIds: [],
    },
    {
      id: 'studio-podcast',
      room: 'studio',
      art: '/assets/lab/v7/art/closeup-podcast.webp',
      box: { x: 0.50, y: 0.35, w: 0.165, h: 0.44 },
      shortTitle: { en: 'Podcast Deck', zh: '开盘录音台' },
      title: { en: 'Emergence FM Open-Reel Deck', zh: '《涌现FM》开盘录音台' },
      verb: { en: 'Engage reel transport & inspect splice track', zh: '按下走带琴键查看双轮剪辑磁带轨' },
      returnLabel: { en: 'Leave booth', zh: '离开录音台' },
      catalogIds: ['podcast-cutter'],
    },

    {
      id: 'factory-schedule',
      room: 'factory',
      art: '/assets/lab/v7/art/station-factory.webp',
      box: { x: 0.22, y: 0.27, w: 0.26, h: 0.45 },
      shortTitle: { en: 'Schedule Board', zh: '日程调度台' },
      title: { en: 'Schedule & Dispatch Machine', zh: '日程时间块与派单台' },
      verb: { en: 'Flip 30-min wooden blocks & pull brass lever', zh: '拨动半小时木牌并拉动黄铜派单杆' },
      returnLabel: { en: 'Factory floor', zh: '退回小工厂' },
      catalogIds: [],
    },
    {
      id: 'factory-code',
      room: 'factory',
      art: '/assets/lab/v7/art/station-factory.webp',
      box: { x: 0.535, y: 0.26, w: 0.245, h: 0.46 },
      shortTitle: { en: 'Code Console', zh: '代码终端台' },
      title: { en: 'Code Foundry Console', zh: '代码多终端与跳线台' },
      verb: { en: 'Toggle verification jumpers on CRT patchbay', zh: '拨动跳线点亮终端核验指示灯' },
      returnLabel: { en: 'Factory floor', zh: '退回小工厂' },
      catalogIds: ['claude-coach'],
    },
    {
      id: 'factory-research',
      room: 'factory',
      art: '/assets/lab/v7/art/station-factory.webp',
      box: { x: 0.165, y: 0.65, w: 0.295, h: 0.32 },
      shortTitle: { en: 'Assay Scale', zh: '研究化验天平' },
      title: { en: 'Research Assay Balance', zh: '文献与分布化验天平' },
      verb: { en: 'Balance GSS survey distributions on brass pans', zh: '在双盘黄铜天平上对照分布校准' },
      returnLabel: { en: 'Factory floor', zh: '退回小工厂' },
      catalogIds: ['lit-flow', 'llm-as-reviewer', 'personal-benchmark'],
    },
    {
      id: 'factory-writing',
      room: 'factory',
      art: '/assets/lab/v7/art/station-factory.webp',
      box: { x: 0.555, y: 0.65, w: 0.32, h: 0.32 },
      shortTitle: { en: 'Proof Press', zh: '校样压印机' },
      title: { en: 'Editorial Galley Proof Press', zh: '校样滚筒压印机' },
      verb: { en: 'Roll galley proof & verify clean-context anchors', zh: '摇动校样滚筒压印原文核查章' },
      returnLabel: { en: 'Factory floor', zh: '退回小工厂' },
      catalogIds: ['review-hub', 'dailynuts'],
    },
  ];

  // Rich 3-spread (6-page) clothbound books on the Study shelf — zero internal debug/checklist text!
  const bookshelfBooks = [
    {
      id: 'vol-mass',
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
              en: 'Decomposes workflow search, trajectory filtering, and supervised fine-tuning—auditing where multi-agent self-supervision genuinely strengthens a 27B base model.',
              zh: '拆解 MASS 的工作流搜索、轨迹筛选与监督微调，逐项核对多智能体自监督在 27B 基座模型上的真实收益边界。',
            },
          },
          right: {
            kicker: { en: 'I · WORKFLOW SEARCH', zh: '一 · 工作流搜索与采样' },
            heading: { en: '119 Verified Trajectories Across Eight Task Families', zh: '8 类任务采样与 119 条高分轨迹汇总' },
            body: {
              en: 'Starting from Qwen3.6-27B, MASS samples 8 task families x 18 multi-agent rollouts, ranks candidates via Bradley-Terry comparisons to retain the top 15, and collects 119 verified traces (17.22M tokens).',
              zh: '以 Qwen3.6-27B 为基座，在 8 类任务 × 18 次采样后经 Bradley–Terry 成对比较保留前 15 名，汇总 119 条高分轨迹（共 17.22M tokens）。',
            },
          },
        },
        {
          left: {
            kicker: { en: 'II · DISTILLATION & COST', zh: '二 · 微调设置与训练开销' },
            heading: { en: 'Nineteen Hours of LoRA SFT on Six H100 GPUs', zh: '6×H100 上的 19 小时 LoRA 蒸馏' },
            body: {
              en: 'Rather than keeping a heavy multi-agent scaffold at inference time, MASS internalizes collaborative decomposition and verification steps back into a single model’s weights.',
              zh: '不同于在推理期长期维持沉重的多智能体编排开销，MASS 将多角色拆解与互检轨迹蒸馏回单模型权重之中。',
            },
          },
          right: {
            kicker: { en: 'III · TWO-ROUND AUDIT', zh: '三 · 两轮迭代的边际天花板' },
            heading: { en: 'Round 1 Structural Leap vs. Round 2 Saturation', zh: '首轮跃升与第二轮边际递减' },
            body: {
              en: 'Round 1 absorbs the bulk of structured planning and self-verification habits. By Round 2, self-generated rollouts rarely invent new failure recoveries, exposing a diversity ceiling.',
              zh: '首轮微调吸收了绝大部分结构化拆解与自检能力；到第二轮时，自生成轨迹很难产生全新的错误恢复路径，迅速触及多样性上限。',
            },
          },
        },
        {
          left: {
            kicker: { en: 'IV · EXTENDED REFLECTION', zh: '四 · 延伸思考：人类纠偏' },
            heading: { en: 'Why Human Reframing Remains the Scarcer Signal', zh: '为什么关键分岔口的人类判断更稀缺' },
            body: {
              en: 'When closed agent loops saturate, the missing signal is human judgment at framing forks—recognizing when a syntactically neat plan is solving the wrong problem.',
              zh: '当封闭的智能体自博弈很快饱和时，真正稀缺的训练信号是人在问题定义分岔口推翻表面合理方案的实践判断。',
            },
          },
          right: {
            kicker: { en: 'FULL NOTE', zh: '完整笔记原文' },
            heading: { en: 'Read the Full Annotated Note', zh: '阅读完整拆解笔记' },
            body: {
              en: 'Includes method tables, Bradley-Terry filtering details, and connections to human-AI practice-knowledge circulation.',
              zh: '完整学习笔记包含实验表格、筛选细节，以及与后续《实践知识流通》一文的衔接讨论。',
            },
            url: await resolveRoute('/notes/mass-multi-agent-self-supervision/'),
          },
        },
      ],
    },
    {
      id: 'vol-yiyun-li',
      spineColor: '#7D3527',
      spineBand: '#E8C985',
      spineTitle: { en: 'Yiyun Li', zh: '李翊云' },
      title: { en: 'Things in Nature Merely Grow', zh: 'Things in Nature Merely Grow' },
      author: { en: 'Yiyun Li (2025)', zh: '李翊云 · FSG (2025)' },
      url: await resolveRoute('/blog/to-garden-this-world-from-a-wasteland/'),
      spreads: [
        {
          left: {
            kicker: { en: 'EX LIBRIS · LITERARY ANCHOR', zh: '藏书笺 · 随笔引述书目' },
            heading: { en: 'Things in Nature Merely Grow', zh: 'Things in Nature Merely Grow' },
            body: {
              en: 'Yiyun Li, Farrar, Straus and Giroux (2025). Read and underlined while writing the personal essay “To Garden This World from a Wasteland.”',
              zh: '李翊云 2025 年著作。在写作个人英文随笔《To Garden This World from a Wasteland》时反复翻阅并划线的书。',
            },
          },
          right: {
            kicker: { en: 'PENCILED UNDERLINE', zh: '页边铅笔划线' },
            heading: { en: '“Things in nature merely grow.”', zh: '“自然界里的事物，只是生长而已。”' },
            body: {
              en: 'Trees and wild grasses do not file a deliverable proposal before putting out leaves. Human reflection also needs seasons exempt from throughput metrics.',
              zh: '草木抽枝发叶之前从不需要先提交立项产出说明；人的思考同样需要不必随时自证效率的季节。',
            },
          },
        },
        {
          left: {
            kicker: { en: 'MARGIN REFLECTION', zh: '页边批注' },
            heading: { en: 'Gardening a Corner Instead of Building a Storefront', zh: '照料一方花园，而非陈列橱窗' },
            body: {
              en: 'Tending a quiet garden amidst harsh terrain does not deny reality; it insists on cultivating care, curiosity, and unhurried craft anyway.',
              zh: '在荒原一角悉心照料花园并不是回避现实，而是在喧嚣的效率洪流中守住耐心、好奇与手艺的尺度。',
            },
          },
          right: {
            kicker: { en: 'PERSONAL WRITING', zh: '个人随笔原文' },
            heading: { en: 'Keeping Quiet Ground Unpaved', zh: '给尚未被指标丈量的事物留出土壤' },
            body: {
              en: 'Paired with the desk note on concrete tasks flooding every half-hour slot: a garden survives only when some hours stay off the ledger.',
              zh: '与书桌上那页关于「具体事务如洪水填满时间块」的反思相呼应：只有留出不必交账的时辰，花园才不会变成铺满水泥的广场。',
            },
          },
        },
        {
          left: {
            kicker: { en: 'COMPANION ESSAY', zh: '姐妹篇随笔' },
            heading: { en: 'Seasons, Loss, and Carrying On', zh: '季节更替与时间的刻度' },
            body: {
              en: 'Read alongside “This Is How I Learn About Time,” both written in English for the Personal Writing shelf.',
              zh: '与《This Is How I Learn About Time》共同构成主站个人英文随笔栏目的两篇近作。',
            },
          },
          right: {
            kicker: { en: 'FULL ESSAY', zh: '完整随笔' },
            heading: { en: 'To Garden This World from a Wasteland', zh: '阅读随笔《To Garden This World from a Wasteland》' },
            body: {
              en: 'Published in the Personal Writing section on houx15.github.io.',
              zh: '收录于主站「个人写作」专栏（/writing/personal/）。',
            },
            url: await resolveRoute('/blog/to-garden-this-world-from-a-wasteland/'),
          },
        },
      ],
    },
    {
      id: 'vol-freedman',
      spineColor: '#2E5266',
      spineBand: '#E0C078',
      spineTitle: { en: 'Freedman', zh: 'Freedman' },
      title: { en: 'Statistical Models and Shoe Leather', zh: 'Statistical Models and Shoe Leather' },
      author: { en: 'David A. Freedman (1991)', zh: 'David A. Freedman (1991)' },
      url: await resolveRoute('/blog/review-hub/'),
      spreads: [
        {
          left: {
            kicker: { en: 'EX LIBRIS · METHODOLOGY', zh: '藏书笺 · 研究设计基石' },
            heading: { en: 'Statistical Models and Shoe Leather', zh: 'Statistical Models and Shoe Leather' },
            body: {
              en: 'David A. Freedman, Sociological Methodology (1991). Remembered for John Snow’s cholera map and the warning that regression equations cannot rescue flawed research design.',
              zh: 'David A. Freedman 1991 年经典方法论文：以 John Snow 霍乱水源调查为例，提醒研究者精巧的回归形式无法替代扎实的研究识别。',
            },
          },
          right: {
            kicker: { en: 'CORE LESSON', zh: '方法批注' },
            heading: { en: 'Shoe-Leather Evidence Before Model Cosmetics', zh: '先核实证据生成过程，再谈统计修饰' },
            body: {
              en: 'Checking whether manuscript prose matches table decimals is surface proofreading; real scholarly review asks whether the data-generating process supports the claim.',
              zh: '仅仅核对正文小数点与表格是否一致只是表层校对；真正的审阅必须追问数据生成过程是否足以支撑因果或描述性论断。',
            },
          },
        },
        {
          left: {
            kicker: { en: 'SYSTEM TRANSLATION', zh: '系统设计转化' },
            heading: { en: 'Shaping review-hub’s Clean-Context Critique', zh: '启发 review-hub 的「问题 / 线索 / 决策」审阅结构' },
            body: {
              en: 'Inspired separating deep design review from anchor verification in a clean context so hallucinated citations never masquerade as methodological critique.',
              zh: '直接启发了 review-hub 将研究设计审视与干净上下文中的原文锚点核查拆开，防止模型把幻觉指责伪装成方法批评。',
            },
          },
          right: {
            kicker: { en: 'WORKFLOW ARCHITECTURE', zh: '三栏决策结构' },
            heading: { en: 'Problem · Evidence Clue · Author Decision', zh: '问题 · 原文线索 · 作者决策' },
            body: {
              en: 'Every critique item pairs a concrete design question with a verified passage anchor so the human author retains final editorial judgment.',
              zh: '每条审阅意见都把研究设计追问与核实过的原文锚点并置，将最终取舍权交还给作者本人。',
            },
          },
        },
        {
          left: {
            kicker: { en: 'RELATED BENCHMARK', zh: '关联评测实验' },
            heading: { en: 'Calibrating LLM-as-Reviewer on Survey Analysis', zh: '在社会调查分析上校准大模型审稿' },
            body: {
              en: 'Connects directly to SSDataBench (GSS 2018 strata S0–S7), testing whether models judge substantive distributional balance rather than surface formatting.',
              zh: '与基于 GSS 2018 数据构建的 SSDataBench 评测集相连，检验模型能否真正评估分布代表性与推断合理性。',
            },
          },
          right: {
            kicker: { en: 'ESSAY & SYSTEM', zh: '系统设计文章' },
            heading: { en: 'Open the review-hub Design Essay', zh: '阅读 review-hub 审阅系统文章' },
            body: {
              en: 'Traces how human-AI collaborative review moves from shallow nitpicks to substantive design reasoning.',
              zh: '完整记录面向开放产出的协同审阅工作流与多轮对照实验。',
            },
            url: await resolveRoute('/blog/review-hub/'),
          },
        },
      ],
    },
    {
      id: 'vol-little-rubin',
      spineColor: '#45684C',
      spineBand: '#DFC383',
      spineTitle: { en: 'Little & Rubin', zh: '缺失数据分析' },
      title: { en: 'Statistical Analysis with Missing Data', zh: 'Statistical Analysis with Missing Data (3rd ed.)' },
      author: { en: 'Little & Rubin (2019)', zh: 'Little & Rubin (2019)' },
      url: '/research/#trust-imputation',
      spreads: [
        {
          left: {
            kicker: { en: 'EX LIBRIS · SURVEY METHODOLOGY', zh: '藏书笺 · 社会调查方法' },
            heading: { en: 'Statistical Analysis with Missing Data (3rd ed.)', zh: 'Statistical Analysis with Missing Data (3rd ed.)' },
            body: {
              en: 'Roderick J. A. Little and Donald B. Rubin (Wiley, 2019). Foundational taxonomy of MCAR, MAR, and MNAR missingness mechanisms.',
              zh: 'Little 与 Rubin 的缺失数据统计分析经典著作（第三版），奠定了 MCAR、MAR 与 MNAR 三类缺失机制的分析框架。',
            },
          },
          right: {
            kicker: { en: 'EMPIRICAL PUZZLE', zh: '社会调查实证难题' },
            heading: { en: 'Non-Random Nonresponse in International Trust Surveys', zh: '敏感态度调查中的非随机拒答（MNAR）' },
            body: {
              en: 'In longitudinal panels such as CFPS, withholding a rating on international trust often correlates with latent attitudes that standard cross-sectional imputation misses.',
              zh: '在中国家庭追踪调查（CFPS）等纵贯数据中，受访者在国际信任问题上的拒答往往与潜在态度本身相关。',
            },
          },
        },
        {
          left: {
            kicker: { en: 'PUBLISHED FINDING', zh: '期刊发表延续' },
            heading: { en: 'Comparing Longitudinal LLM Context Against MICE Baselines', zh: '纵贯语境大模型插补与传统统计基准比较' },
            body: {
              en: 'Our 2025 Quarterly Journal of International Politics study benchmarks domestic and international LLMs against MICE and random-forest imputation across MCAR, MAR, and MNAR regimes.',
              zh: '发表于《国际政治科学》（2025）的合作研究系统对比了国内外大语言模型与多重插补、随机森林在三类缺失机制下的表现。',
            },
          },
          right: {
            kicker: { en: 'CULTURAL CONTEXT', zh: '本土社会语境发现' },
            heading: { en: 'Why Local Social Context Shapes Fidelity', zh: '社会语境对态度分布保真度的影响' },
            body: {
              en: 'Domestic models trained closer to local discourse better preserve joint attitude distributions on CFPS waves than generic international baselines.',
              zh: '实验表明，在理解与模拟本土政治社会语境及保持联合态度分布结构方面，本土大模型展现出显著优势。',
            },
          },
        },
        {
          left: {
            kicker: { en: 'READING LIST REPO', zh: '配套开源文献清单' },
            heading: { en: 'Data-Imputation Reading Notes', zh: '缺失数据插补阅读清单与笔记' },
            body: {
              en: 'Accompanied by the public data-imputation-reading-list repository organizing survey nonresponse and generative imputation literature.',
              zh: '配套公开整理了社会调查无响应机制与生成式插补方法的文献导读仓库。',
            },
          },
          right: {
            kicker: { en: 'RESEARCH RECORD', zh: '论文条目' },
            heading: { en: 'Inspect the Published CFPS Study', zh: '查看《国际政治科学》论文摘要' },
            body: {
              en: 'Feng Yang, Yuxin Hou, and Xun Pang (2025), Quarterly Journal of International Politics 10(4): 1–31.',
              zh: '杨锋、侯煜欣、庞珣（2025），《国际政治科学》第 10 卷第 4 期第 1–31 页。',
            },
            url: '/research/#trust-imputation',
          },
        },
      ],
    },
    {
      id: 'vol-normal-tech',
      spineColor: '#765124',
      spineBand: '#E8CB88',
      spineTitle: { en: 'Normal Tech', zh: '常态技术' },
      title: { en: 'AI as Normal Technology', zh: 'AI as Normal Technology' },
      author: { en: 'Narayanan & Kapoor (2025)', zh: 'Narayanan & Kapoor (2025)' },
      url: await resolveRoute('/blog/ai-long-run-economic-development/'),
      spreads: [
        {
          left: {
            kicker: { en: 'EX LIBRIS · POLITICAL ECONOMY', zh: '藏书笺 · 技术扩散与劳动' },
            heading: { en: 'AI as Normal Technology', zh: 'AI as Normal Technology' },
            body: {
              en: 'Arvind Narayanan and Sayash Kapoor (2025). Distinguishes frontier benchmark jumps from slow organizational diffusion across real workplaces.',
              zh: 'Arvind Narayanan 与 Sayash Kapoor（2025）关于人工智能扩散速率的分析：区分模型评测跃升与真实组织吸纳之间的时间差。',
            },
          },
          right: {
            kicker: { en: 'TWO DIFFERENT CLOCKS', zh: '两套不同的时钟' },
            heading: { en: 'Model Capability Clocks vs. Institutional Clocks', zh: '能力演进时钟与制度调适时钟' },
            body: {
              en: 'General-purpose technologies reshape productivity only as liability boundaries, verification workflows, and skill pipelines reorganize around them.',
              zh: '通用目的技术唯有在责任边界、质量核验流程与人才成长阶梯完成重组后，才会真正转化为广泛的社会生产率收益。',
            },
          },
        },
        {
          left: {
            kicker: { en: 'JUNIOR APPRENTICESHIP', zh: '新人成长阶梯问题' },
            heading: { en: 'Preserving Entry-Level Learning Ladders', zh: '为什么必须关注初级岗位的实践阶梯' },
            body: {
              en: 'If routine entry tasks disappear faster than mentorship institutions adapt, organizations risk hollowing out tomorrow’s senior judgment.',
              zh: '如果初级练手任务收缩的速度快于培养制度的重建，长远来看高级专业判断的供给来源也会受到侵蚀。',
            },
          },
          right: {
            kicker: { en: 'EMPIRICAL COMPANION', zh: '实证数据对照' },
            heading: { en: 'Rate Cycles vs. Technological Substitution', zh: '宏观利率周期与技术重组的分离' },
            body: {
              en: 'Revelio Labs posting data shows software hiring turned downward during 2022 monetary tightening prior to ChatGPT, warning against single-cause narratives.',
              zh: 'Revelio Labs 月度岗位轨迹表明软件招聘回落始于 2022 年宏观加息周期，提醒研究者区分周期性收缩与技术结构重组。',
            },
          },
        },
        {
          left: {
            kicker: { en: 'PRACTICE CIRCULATION', zh: '隐性实践知识流通' },
            heading: { en: 'Sharing How Humans Actually Coach Models', zh: '让人类纠偏与协作的隐性经验流通' },
            body: {
              en: 'Productivity diffuses faster when de-identified human framing and failure-recovery habits circulate alongside raw model weights.',
              zh: '除了模型权重本身，脱敏后的人机纠偏与问题重构经验流通同样是技术扩散的关键一环。',
            },
          },
          right: {
            kicker: { en: 'RELATED ESSAYS', zh: '关联文章阅读' },
            heading: { en: 'Long-Run Growth and Job Opportunities in the AI Era', zh: '阅读《AI 时代的长期增长与工作机会》' },
            body: {
              en: 'Paired on this site with the empirical audit of Revelio Labs software job-posting trajectories.',
              zh: '与主站另一篇基于 Revelio Labs 岗位数据的软件劳动市场实证梳理相互呼应。',
            },
            url: await resolveRoute('/blog/ai-long-run-economic-development/'),
          },
        },
      ],
    },
    {
      id: 'vol-commonplace',
      spineColor: '#5B493B',
      spineBand: '#C9B38C',
      spineTitle: { en: 'Ex Libris', zh: '藏书票册' },
      title: { en: 'Ex Libris · Commonplace Notebook', zh: 'Ex Libris · 空白藏书札记册' },
      author: { en: 'Yuxin Hou · Linen Binding', zh: '侯煜欣 · 亚麻装帧空白册' },
      url: null,
      spreads: [
        {
          left: {
            kicker: { en: 'EX LIBRIS · YUXIN HOU', zh: '藏书票 · 侯煜欣' },
            heading: { en: 'Ex Libris · The Study', zh: '书房空白读书札记' },
            body: {
              en: 'Unlined cream cotton pages bound in raw linen, resting beside annotated volumes for future reading notes.',
              zh: '亚麻布面装帧的空白棉纸札记册，静置在批注藏书之侧。',
            },
          },
          right: {
            kicker: { en: 'FOLIO I', zh: '卷一' },
            heading: { en: ' ', zh: ' ' },
            body: { en: ' ', zh: ' ' },
          },
        },
        {
          left: {
            kicker: { en: 'FOLIO II', zh: '卷二' },
            heading: { en: ' ', zh: ' ' },
            body: { en: ' ', zh: ' ' },
          },
          right: {
            kicker: { en: 'FOLIO III', zh: '卷三' },
            heading: { en: ' ', zh: ' ' },
            body: { en: ' ', zh: ' ' },
          },
        },
      ],
    },
  ];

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
          en: 'Broad prosperity depends on preserving junior apprenticeship paths and circulating scrubbed human coaching know-how.',
          zh: '广泛收益取决于保留新人在实践中成长的阶梯，并让人教 AI 的隐性经验脱敏流通。',
        },
      },
      colRight: {
        subhead: { en: 'AUI & Deployment Models', zh: 'AUI 与部署责任边界' },
        text: {
          en: 'AUI compiles UI semantics into typed agent tools, while Deployment Models maps state and ops lines across VMs, containers, and serverless.',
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

  // Writing Desk Loose Cotton Sheets (Sheet 1 = real 2025-11-06 note; Sheet 2 = quiet blank rag sheet, zero meta text)
  const deskManuscripts = [
    {
      id: 'ms-unscheduled',
      isBlank: false,
      kicker: { en: 'NOTE · 2025-11-06', zh: '工作札记 · 2025-11-06' },
      title: { en: 'Leaving Room for Things Whose Value Cannot Yet Be Proven', zh: '我的效率系统，留不下那些暂时无用的事' },
      body: {
        en: '“Concrete tasks are a flood; they automatically fill all available time.” — Reflecting on a 16-block daily schedule: if every activity must prove its payoff upfront to enter the queue, reading unrelated books, painting, or open-ended writing get crowded out before they begin.',
        zh: '“具体的事情是洪水，会自动填充所有的时间。”——如果一件事必须先证明立项收益才有资格分到时间，看闲书、画画或没有预设产出的写作在一开始就会被挤出队列。',
      },
      url: await resolveRoute('/blog/claude-work-habits/'),
    },
    {
      id: 'ms-blank-leaf',
      isBlank: true,
      kicker: { en: 'FOLIO II · COTTON RAG', zh: '第二页 · 纯棉稿纸' },
      title: { en: 'I.', zh: '一' },
      body: { en: '', zh: '' },
      url: null,
    },
  ];

  // Hidden Wainscot Personal Diary (Spread 2 right page is a quiet blank ruled diary page)
  const diarySpreads = [
    {
      left: {
        date: '2026 · Personal Essay',
        title: { en: 'To Garden This World from a Wasteland', zh: 'To Garden This World from a Wasteland' },
        body: {
          en: 'Personal essay in Personal Writing (/writing/personal/), anchored on Yiyun Li’s line: “Things in nature merely grow.”',
          zh: '收录于「个人写作」专栏（/writing/personal/）的英文随笔，引述李翊云：“Things in nature merely grow.”',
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
        date: '2015 — 2024',
        title: { en: 'Engineering, Classrooms & Rural Camps', zh: '清华机械、乡村夏令营与诗歌公益' },
        body: {
          en: 'Tsinghua Mechanical Engineering B.E. (2015–21), Oxford summer exchange (2016), Zunyi rural summer camps (2016–17), Higgz co-founder & CTO (2016–22), PEER & Shiguang Poetry volunteer work, and Tsinghua Education M.A. (2021–24).',
          zh: '清华机械工程本科（2015–21）、牛津暑期交流（2016）、贵州遵义乡村夏令营（2016–17）、悉之教育联合创始人兼 CTO（2016–22），以及 PEER、是光诗歌志愿服务与清华教育学硕士（2021–24）。',
        },
        url: '/about/',
      },
      right: {
        date: '2024 — 2027',
        title: { en: 'Sociology, Mountain Trails & Unhurried Hours', zh: '燕园社会学、普林斯顿与山野长距离' },
        body: {
          en: 'Peking University Sociology PhD (2024–28), Princeton Visiting Student Research Collaborator (2026–27), and nine trail & triathlon courses from Mt. Siguniang and Shennongjia to Songhua Lake.',
          zh: '北京大学社会学系博士研究生（2024–28）、普林斯顿大学访问学者（2026–27），以及从四姑娘山、神农架到松花湖的九场山野与铁三赛程。',
        },
        url: '/about/',
      },
    },
    {
      left: {
        date: '2026 —',
        title: { en: ' ', zh: ' ' },
        body: { en: ' ', zh: ' ' },
        url: null,
      },
      right: {
        date: ' ',
        title: { en: ' ', zh: ' ' },
        body: { en: ' ', zh: ' ' },
        url: null,
      },
    },
  ];

  // Geek Workshop Hardware Workbench — strictly the two real hardware builds (zero "Owner Gap" list entries!)
  const hardwareProjects = [
    {
      id: 'hw-zrobot',
      isGap: false,
      code: 'RIG-01',
      name: { en: 'Zrobot · AI Learning Tablet & USB Camera Flow', zh: 'Zrobot · 语音讲题与同步板书学习平板' },
      spec: { en: 'Android · External USB Doc-Cam · RTC Voice + Split Chalkboard Stream', zh: 'Android 学习平板 · 外接 USB 顶置摄像头 · 实时语音与板书双流' },
      image: (await hasContentFile('content/projects/zrobot/assets/frame-3.png'))
        ? '/projects/zrobot/assets/frame-3.png'
        : 'https://houx15.github.io/projects/zrobot/assets/frame-3.png',
      imageCaption: {
        en: 'Device and synchronized chalkboard layout from retained prototype demo clip.',
        zh: '原型演示视频截帧：平板设备与同步分步板书布局。',
      },
      summary: {
        en: 'Coordinates USB document-camera discovery/cropping and external RTC audio on Android, separating spoken explanation from turn-tagged chalkboard steps.',
        zh: '处理移动端外接 USB 顶置摄像头取景裁剪与外部 RTC 音频，将口语讲解流与带轮次标识的同步板书分流协调。',
      },
      url: await resolveRoute('/projects/zrobot/'),
    },
    {
      id: 'hw-supernono',
      isGap: false,
      code: 'RIG-02',
      name: { en: 'SuperNono · Dual-Path Single-Mic Meeting Assistant', zh: 'SuperNono · 单麦克风双语音路径会议助手' },
      spec: { en: 'Tauri + Rust Binary Voice WebSocket · Speaker Echo Gate · Markdown Minutes', zh: 'Tauri + Rust 二进制语音链路 · 扬声器回声门控 · 本地纪要落盘' },
      image: (await hasContentFile('content/projects/supernono/assets/supernono.JPG'))
        ? '/projects/supernono/assets/supernono.JPG'
        : 'https://houx15.github.io/projects/supernono/assets/supernono.JPG',
      imageCaption: {
        en: 'SuperNono v0.9.2 wake-word question capture screen.',
        zh: 'SuperNono v0.9.2 唤醒词触发后的实时语音采集界面。',
      },
      summary: {
        en: 'Shares one room microphone between continuous meeting transcription and “Hey Nono” live voice Q&A, gating mic pickup until local speaker playback finishes.',
        zh: '共用一支现场麦克风分流持续会议转写与“嘿 Nono”实时语音问答，等待本机扬声器播完后再恢复拾音以消除回声自打断。',
      },
      url: await resolveRoute('/projects/supernono/'),
    },
  ];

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

  // Painting Studio — three quiet physical primed studio supports ready to paint with gouache (zero authoring/to-do text!)
  const studioCanvases = [
    { id: 'canvas-01', slot: '01', ground: '#f2ead9', label: { en: '#01 · Gessoed Linen', zh: '#01 · 刷底亚麻布' } },
    { id: 'canvas-02', slot: '02', ground: '#f8f3e6', label: { en: '#02 · Cold-Press Cotton', zh: '#02 · 冷压水彩纸' } },
    { id: 'canvas-03', slot: '03', ground: '#e7dac2', label: { en: '#03 · Warm Raw Umber', zh: '#03 · 暖赭石底纸' } },
  ];

  // Podcast Corner — clean open-reel splice track (honest illustrative label, zero authoring/gap clutter)
  const podcastDeck = {
    podcastUrl: 'https://www.xiaoyuzhoufm.com/podcast/666674a69487762727f41838',
    cutterUrl: await resolveRoute('/projects/podcast-cutter-skills/'),
    repoUrl: 'https://github.com/houx15/podcast-cutter-skills',
    passes: {
      rough: {
        code: 'PASS 01 · ROUGH TIMELINE',
        title: { en: 'Raw Tape Pass (Illustrative Two-Pass Splice Schematic)', zh: '第一轮粗审磁带轨（双轮时间轴隔离示意）' },
        marks: [
          { tag: 'REGION', action: 'SPLICE', en: 'Equipment check & retake block -> word-boundary ms', zh: '录前设备调试与重录区间 -> 词级边界定位' },
          { tag: 'FILLER', action: 'SPLICE', en: 'Consecutive filler cluster -> +-1.5s context audition', zh: '密集连续语气词 -> 前后 1.5s 上下文试听确认' },
          { tag: 'HABIT', action: 'KEEP', en: 'Conversational backchannel kept for natural rhythm', zh: '自然对话回应保留以维系真实谈话节奏' },
        ],
      },
      fine: {
        code: 'PASS 02 · ISOLATED TIMELINE',
        title: { en: 'Re-Transcribed Rough-Cut Pass (Fresh Coordinates)', zh: '第二轮精修磁带轨（粗剪重转录独立时间坐标）' },
        marks: [
          { tag: 'EDITORIAL', action: 'SPLICE', en: 'Redundant restatement trimmed in rough-cut coordinates', zh: '重复铺垫段落缩减（直接使用粗剪新坐标）' },
          { tag: 'STUTTER', action: 'SPLICE', en: 'Mid-phrase slip polished without global offset drift', zh: '句中口误微调（无需折算回全局删除表）' },
        ],
      },
    },
  };

  // Travel Globe Pins — strictly biography.js + sports.json, clean field notes with zero internal authoring reminders
  const travelPins = [
    {
      id: 'pin-beijing',
      lat: 40.00,
      lon: 116.32,
      region: 'china',
      kind: 'campus',
      place: { en: 'Beijing · Tsinghua & Peking University', zh: '北京 · 清华大学与北京大学' },
      period: '2015 — 2028',
      note: {
        en: 'Tsinghua Mechanical Engineering B.E. (2015–21) & Education M.A. (2021–24); Higgz Co-founder & CTO (2016–22); UNICEF China intern (2023); Peking University Sociology PhD (2024–28).',
        zh: '清华大学机械工程学士（2015–21）与教育硕士（2021–24）、悉之教育联合创始人兼 CTO（2016–22）、联合国儿童基金会实习（2023）、北京大学社会研究中心博士生（2024–28）。',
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
        en: 'Visiting Student Research Collaborator (VSRC) at Princeton University.',
        zh: '普林斯顿大学访问学生研究合作者（VSRC，2026–2027）。',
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
        en: 'University of Oxford summer exchange program in English communication and writing.',
        zh: '2016 年 7 月牛津大学暑期交流项目（英语交流与写作课程）。',
      },
      url: '/about/',
    },
    {
      id: 'pin-zunyi',
      lat: 27.70,
      lon: 106.93,
      region: 'china',
      kind: 'community',
      place: { en: 'Zunyi, Guizhou', zh: '贵州遵义 · 乡村夏令营' },
      period: '2016 — 2017',
      note: {
        en: 'Two 21-day rural summer camps with Tsinghua volunteer teaching team as curriculum lead and team lead.',
        zh: '两次随清华大学支教团赴贵州遵义参与 21 天乡村夏令营，先后任课程组组长与支队长。',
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
        en: 'Ultra Tour Mt. Siguniang KLNZ35 (35 km, 2025-11) and Yun Jian Hua Jing Trail Run (29 km, 2026-05).',
        zh: '2025-11 环四姑娘山超级越野跑（35 km）与 2026-05 四姑娘山云间花径越野跑（29 km）。',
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
      place: { en: 'Songhua Lake · Jilin', zh: '吉林松花湖 · 东北100' },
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
      place: { en: 'Caofeidian · Hebei', zh: '河北曹妃甸 · 铁人三项赛' },
      period: '2025-07',
      note: {
        en: 'Caofeidian International Triathlon Open — Standard distance.',
        zh: '2025-07 曹妃甸国际铁人三项公开赛（标准距离）。',
      },
      url: 'https://sport.hebei.gov.cn/jingjitiyu/sshd/2025/0721/29575.html',
    },
    {
      id: 'pin-dalian',
      lat: 38.91,
      lon: 121.61,
      region: 'china',
      kind: 'mountain',
      place: { en: 'Dalian · Liaoning', zh: '辽宁大连 · 大连100' },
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
      place: { en: 'Mount Yun · Shanxi', zh: '山西乡宁 · 云丘山 by UTMB' },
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
      place: { en: 'Mt. Chimu, Jingning · Zhejiang', zh: '浙江景宁 · 环敕木山越野赛' },
      period: '2026-04',
      note: {
        en: 'Chimu Mountain Trail Race — 42 km.',
        zh: '2026-04 环敕木山越野赛（42 km）。',
      },
      url: null,
    },
  ];

  const factoryStations = {
    'factory-schedule': {
      bayPct: 14,
      code: 'BAY 01 · SCHEDULE',
      role: { en: 'Schedule & Organizational Dispatch', zh: '时间块排程与派单机' },
      leadNote: {
        en: 'Nov 6, 2025 reflection: planning 16 daily 30-min blocks (completing 14–16) vs. shifting to 12 task + 4 open blocks for exploration.',
        zh: '2025-11-06 排程反思：每天规划 16 个半小时块（完成 14–16 个），或调整为 12 个任务块 + 4 个不预设产出的探索块。',
      },
      projects: [
        { name: { en: 'EvoHive', zh: 'EvoHive 经验型团队' }, url: await resolveRoute('/projects/evohive/') },
        { name: { en: 'OrgClaw', zh: 'OrgClaw 组织底座' }, url: await resolveRoute('/projects/orgclaw/') },
        { name: { en: 'Work Habits & Resilience', zh: '效率系统与协作韧性' }, url: await resolveRoute('/blog/claude-work-habits/'), secondUrl: await resolveRoute('/blog/action-resilience/') },
      ],
    },
    'factory-research': {
      bayPct: 38,
      code: 'BAY 02 · RESEARCH',
      role: { en: 'Research Assay & Distribution Balance', zh: '文献树与民调分布天平' },
      leadNote: {
        en: 'Nested-set literature synthesis, Markdown research contracts, and GSS 2018 candidate distribution judging.',
        zh: '连接主题树文献综述、结构化论文契约与 GSS 2018 候选分布评审天平。',
      },
      projects: [
        { name: { en: 'SuperPaper', zh: 'SuperPaper 论文工作流' }, url: await resolveRoute('/projects/superpaper/') },
        { name: { en: 'LitFlow', zh: 'LitFlow 文献综述' }, url: 'https://litflow-frontend.pages.dev/', secondUrl: await resolveRoute('/projects/lit-flow/') },
        { name: { en: 'LLM-as-Reviewer', zh: 'LLM-as-Reviewer 与评测' }, url: 'https://github.com/houx15/LLM-as-Reviewer', secondUrl: await resolveRoute('/blog/personal-model-benchmark/') },
      ],
    },
    'factory-code': {
      bayPct: 62,
      code: 'BAY 03 · CODE',
      role: { en: 'Code Foundry & Multi-Agent Terminals', zh: '多终端代码与跳线核验台' },
      leadNote: {
        en: 'Human-directed planning, isolated execution terminals, collaboration-trace coaching, and DESIGN.md checks.',
        zh: '集中架构规划、隔离终端执行、协作痕迹建议与 DESIGN.md 回归检查。',
      },
      projects: [
        { name: { en: 'agenTerm', zh: 'agenTerm 多终端' }, url: await resolveRoute('/projects/agenterm/') },
        { name: { en: 'Claude Coach & TDDesign', zh: 'Claude Coach 与回归' }, url: await resolveRoute('/projects/claude-coach/'), secondUrl: await resolveRoute('/projects/tddesign/') },
        { name: { en: 'Rust Agent SDK & Agora', zh: 'Rust Agent SDK 与通信' }, url: await resolveRoute('/projects/rust-agent-sdk/'), secondUrl: await resolveRoute('/projects/agora/') },
      ],
    },
    'factory-writing': {
      bayPct: 86,
      code: 'BAY 04 · WRITING',
      role: { en: 'Clean-Context Galley Proof Press', zh: '干净上下文校样压印机' },
      leadNote: {
        en: 'Verifying source anchors in a clean context, paragraph-level edit acceptance, and daily bilingual digests.',
        zh: '干净上下文原文锚点核查、逐段改写审阅与每日双语简报压印。',
      },
      projects: [
        { name: { en: 'review-hub', zh: 'review-hub 协同审阅' }, url: await resolveRoute('/blog/review-hub/') },
        { name: { en: 'WriteRight', zh: 'WriteRight 逐段审校' }, url: await resolveRoute('/projects/writeright/') },
        { name: { en: 'DailyNuts', zh: 'DailyNuts 每日简报' }, url: 'https://github.com/houx15/DailyNuts' },
      ],
    },
  };

  // Kept ONLY in the reference SR/text directory below the stage & docs/house-v7.md — NEVER rendered inside the world!
  const ownerSupplyChecklist = [
    {
      id: 'supply-paintings',
      isGap: true,
      station: 'studio-easel',
      area: { en: 'Painting Studio · Original Artworks', zh: '画室 · 原创画作与速写扫描件' },
      needed: {
        en: '5–12 scans/photos of real paintings or sketches + title, year, medium, and dimensions.',
        zh: '5–12 幅真实画作或速写的高清照片/扫描件，附标题、年份、媒材与尺寸。',
      },
    },
    {
      id: 'supply-diary',
      isGap: true,
      station: 'study-hidden-diary',
      area: { en: 'Study Wainscot Cubby · Personal Diary Entries', zh: '书房护墙板暗格 · 私人日记片段' },
      needed: {
        en: 'Dated personal diary notes or self-portraits approved for discovery beyond the two published personal essays.',
        zh: '在现有两篇个人英文随笔之外，补充愿意放入暗格日记本的私人日记或自述。',
      },
    },
    {
      id: 'supply-drafts',
      isGap: true,
      station: 'study-desk-drafts',
      area: { en: 'Study Writing Desk · Polished Drafts / Future Novel', zh: '书房书桌 · 打磨中的手稿或小说开篇' },
      needed: {
        en: 'Working title(s) and short public-safe excerpt for works in polishing or a future novel.',
        zh: '正在打磨的作品或未来小说构想的暂定题目与可公开片段。',
      },
    },
    {
      id: 'supply-books',
      isGap: true,
      station: 'study-bookshelf',
      area: { en: 'Study Bookshelf · Personal Favorite Books', zh: '书房书架 · 10–20 本个人私藏书单' },
      needed: {
        en: '10–20 favorite non-academic books (title, author, and short personal reading note).',
        zh: '10–20 本论文引用之外的常翻私藏书目（书名、作者与一句个人批注）。',
      },
    },
    {
      id: 'supply-sports',
      isGap: true,
      station: 'door-mountains',
      area: { en: 'Mountain Door & Travel Globe · Race Splits & Event Confirmation', zh: '雪山木门与地球仪 · 完赛分段及旧清单确认' },
      needed: {
        en: 'Real bib numbers, finish times, and elevation gains for the 9 documented races; confirm Mt. Chimu exact venue in Jingning, Lishui; confirm whether older draft events (Ninghai, Xiamen, Shenzhen, Changping) stay excluded.',
        zh: '补充九场赛事的真实号码布号、完赛时间与爬升；确认环敕木山在丽水景宁的精确起终点；确认旧清单中的宁海/厦门/深圳/昌平四场赛事是否继续排除。',
      },
    },
    {
      id: 'supply-globe',
      isGap: true,
      station: 'door-galaxy',
      area: { en: 'Travel Globe · Additional Leisure Travels', zh: '银河旅行地球仪 · 更多个人旅行足迹' },
      needed: {
        en: 'Cities/countries visited outside academic, volunteer, and race stops, with year and optional photo.',
        zh: '求学、支教与参赛地之外的个人旅行城市/国家、年份与可选照片。',
      },
    },
    {
      id: 'supply-podcast-hw',
      isGap: true,
      station: 'studio-podcast',
      area: { en: 'Podcast Corner & Hardware Bench · Real Episode Picks & DIY Boards', zh: '播客角与硬件台 · 代表单集原声与硬件实物照' },
      needed: {
        en: '3–6 real Emergence FM episode titles/audio excerpts and photos of Tsinghua MechE or DIY hardware prototypes.',
        zh: '指定 3–6 期《涌现FM》代表单集与原声片段，以及清华机械本科或个人硬件原型照片。',
      },
    },
  ];

  return {
    version: 7,
    floorplanArt: '/assets/lab/v7/art/floorplan-v7.webp',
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
  };
}
