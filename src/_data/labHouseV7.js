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

  const races = rawSports.map((r, idx) => {
    const brokenTls = typeof r.url === 'string' && r.url.includes('race.leiut.cn');
    const isTri = /铁人三项|Triathlon/i.test(r.name.en + r.name['zh-CN']);
    const parsedKm = Number((r.distance.en.match(/(\d+(?:\.\d+)?)\s*km/i) || [])[1] || 0);
    const bibNo = isTri ? '515' : String(Math.round(parsedKm) || (50 + idx)).padStart(3, '0');
    return {
      id: `race-${idx + 1}`,
      bibNo,
      date: r.date,
      name: { en: r.name.en, zh: r.name['zh-CN'] },
      distance: { en: r.distance.en, zh: r.distance['zh-CN'] },
      discipline: isTri
        ? { en: 'Standard Olympic Triathlon · Swim / Bike / Run', zh: '标准距离铁人三项 · 游泳 / 骑行 / 跑步' }
        : { en: 'Mountain & Coastal Trail Running', zh: '山野与海岸越野跑' },
      url: brokenTls ? null : r.url,
      linkNote: brokenTls
        ? {
            en: 'Organizer link omitted due to legacy TLS hostname mismatch on race.leiut.cn',
            zh: '原主办方旧域名证书不匹配，暂不附外链',
          }
        : null,
      km: Number((r.distance.en.match(/(\d+(?:\.\d+)?)\s*km/i) || [])[1] || 0),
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
          en: '37-page comprehensive methodological review published in Chinese Journal of Sociology (11(1), 121–157), mapping dictionary methods, distributed embeddings, topic models, and generative large language models across empirical social-science research.',
          zh: '发表于 Chinese Journal of Sociology（2025 年第 11 卷第 1 期，第 121–157 页）的 37 页英文系统方法综述，梳理从词典法、分布式表征、主题模型到生成式大语言模型在实证社会科学中的应用与效度检验。',
        },
  }));

  const workingNotes = {
    'opinion-structures': {
      url: '/research/#opinion-structures',
      repoUrl: 'https://github.com/houx15/opinion-structure-across-societies',
      note: {
        en: 'Paired survey and social-media comparison across the US (ANES x Twitter), Europe (EVS x Twitter), and China (WVS x Weibo) over nine policy opinions, measuring ideological bundling via Participation Ratio and effective rank (PR / eRank / srank) with semantic-similarity controls.',
        zh: '基于美国（ANES × Twitter）、欧洲（EVS × Twitter）与中国（WVS × 微博）的代表性问卷与社交媒体配对样本，使用参与率与有效秩（PR / eRank / srank）及嵌入语义相似度控制，比较九类政策意见在不同社会与媒介中的打包结构。',
      },
    },
    'friends-polarization': {
      url: '/research/#friends-polarization',
      repoUrl: null,
      note: {
        en: 'Examines how the friendship paradox in scale-free networks skews local opinion perception toward high-degree hubs and amplifies online polarization relative to random-network baselines.',
        zh: '探讨无标度社交网络中的友谊悖论如何使个体感知到的邻域意见偏向高连接度中心节点，进而相对于随机网络基线放大在线极化动态。',
      },
    },
    'gender-norms': {
      url: '/research/',
      repoUrl: null,
      note: {
        en: 'Working manuscript with Jia Yu, Rachel Ngai, and Ting Chen (authors alphabetical). Full abstract withheld prior to journal publication.',
        zh: '与于佳、Rachel Ngai、陈婷合作的工作论文（作者按姓氏字母排序）；正式发表前暂不公开全文摘要。',
      },
    },
    'gender-participation': {
      url: '/research/',
      repoUrl: null,
      note: {
        en: 'Working manuscript with Airan Liu analyzing Weibo circulation and expression across public-affairs and celebrity-culture domains. Full abstract withheld prior to publication.',
        zh: '与刘爱然合作的工作论文，考察微博账号在公共事务与明星文化信息领域的传播与表达；正式发表前暂不公开全文摘要。',
      },
    },
    'ai-superpowers': {
      url: '/research/',
      repoUrl: null,
      note: {
        en: 'Collaborative working manuscript led by Yu Xie with coauthors at Princeton and Peking University. Full abstract withheld prior to publication.',
        zh: '谢宇领衔、普林斯顿大学与北京大学团队合作的工作论文；正式发表前暂不公开全文摘要。',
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

  const rooms = [
    {
      id: 'study',
      name: { en: 'The Study', zh: '书房' },
      subtitle: {
        en: 'Bookshelf notes, oak offprint cabinet, broadsheet stack, manuscript desk, and a hidden diary',
        zh: '满墙书架、学术抽印本木柜、折叠晨报摞、窗前手稿桌与暗格日记',
      },
      art: '/assets/lab/v7/art/study-v7.webp',
      grid: { col: 0, row: 0 },
      doors: [
        {
          id: 'door-study-to-workshop',
          to: 'workshop',
          kind: 'interior',
          label: { en: 'Oak Door to Geek Workshop', zh: '通往极客工坊的橡木门' },
          box: { x: 0.755, y: 0.340, w: 0.095, h: 0.345 },
          wallSlope: 0.5,
          hinge: 'right',
        },
      ],
    },
    {
      id: 'workshop',
      name: { en: 'Geek Workshop', zh: '极客工坊' },
      subtitle: {
        en: 'Hardware bench with prototype parts, an operable vintage desktop computer, and the mountain door',
        zh: '摆着硬件原型的实验台、可真实操作的老式台式电脑，以及通往雪山的木门',
      },
      art: '/assets/lab/v7/art/workshop-v7.webp',
      grid: { col: 1, row: 0 },
      doors: [
        {
          id: 'door-workshop-to-study',
          to: 'study',
          kind: 'interior',
          label: { en: 'Oak Door back to Study', zh: '返回书房的橡木门' },
          box: { x: 0.170, y: 0.320, w: 0.092, h: 0.360 },
          wallSlope: -0.5,
          hinge: 'left',
        },
        {
          id: 'door-mountains',
          to: 'mountains',
          kind: 'portal-mountain',
          label: { en: 'Alpine Timber Door · Snowy Mountains & Sports', zh: '雪山木门 · 四姑娘山与运动装备架' },
          box: { x: 0.735, y: 0.315, w: 0.105, h: 0.365 },
          wallSlope: 0.5,
          hinge: 'right',
        },
      ],
    },
    {
      id: 'studio',
      name: { en: 'Studio & Podcast', zh: '画室与播客角' },
      subtitle: {
        en: 'North-light easel & upright canvas rack, Emergence FM recording booth, and the Milky Way door',
        zh: '北光画架与立式画框架、《涌现FM》录音角，以及坠入银河的星象门',
      },
      art: '/assets/lab/v7/art/studio-v7.webp',
      grid: { col: 0, row: 1 },
      doors: [
        {
          id: 'door-galaxy',
          to: 'galaxy',
          kind: 'portal-galaxy',
          label: { en: 'Astrolabe Door · Milky Way & Travel Globe', zh: '星盘木门 · 坠入银河与旅行地球仪' },
          box: { x: 0.745, y: 0.340, w: 0.102, h: 0.345 },
          wallSlope: 0.5,
          hinge: 'right',
        },
      ],
    },
    {
      id: 'factory',
      name: { en: 'AI Team Factory', zh: 'AI 小工厂' },
      subtitle: {
        en: 'Four clockwork-and-oak dispatch stations: Schedule, Code, Research, and Writing',
        zh: '由黄铜传票轨串联的四座工位：日程调度、代码锻造、研究化验与写作校样',
      },
      art: '/assets/lab/v7/art/factory-v7.webp',
      grid: { col: 1, row: 1 },
      doors: [
        {
          id: 'door-factory-to-studio',
          to: 'studio',
          kind: 'interior',
          label: { en: 'Oak Door to Studio & Podcast', zh: '通往画室与播客角的橡木门' },
          box: { x: 0.172, y: 0.325, w: 0.088, h: 0.355 },
          wallSlope: -0.5,
          hinge: 'left',
        },
      ],
    },
  ];

  const stations = [
    // === ROOM 1: STUDY ===
    {
      id: 'study-bookshelf',
      room: 'study',
      box: { x: 0.275, y: 0.225, w: 0.150, h: 0.395 },
      title: { en: 'Walnut Bookshelf · Reading Notes', zh: '胡桃木书架 · 读书笔记' },
      verb: { en: 'Pull a book & turn pages', zh: '抽出一本书翻页阅读' },
      returnLabel: { en: 'Slide book back onto shelf', zh: '合上书本推回书架' },
      sound: 'book',
      catalogIds: ['mass-notes', 'nlp-review'],
    },
    {
      id: 'study-papers-cabinet',
      room: 'study',
      box: { x: 0.425, y: 0.380, w: 0.074, h: 0.175 },
      title: { en: 'Oak Offprint Cabinet · Papers', zh: '橡木抽印本档案柜 · 论文' },
      verb: { en: 'Pull drawer & inspect offprints', zh: '拉开抽屉翻阅学术抽印本' },
      returnLabel: { en: 'Slide archival drawer shut', zh: '放回抽印本推上木抽屉' },
      sound: 'drawer',
      catalogIds: ['trust-imputation', 'nlp-review', 'policy-diffusion', 'opinion-structures', 'friends-polarization'],
    },
    {
      id: 'study-newspapers',
      room: 'study',
      box: { x: 0.265, y: 0.640, w: 0.125, h: 0.160 },
      title: { en: 'Folded Broadsheet Stack · Essays', zh: '边桌折叠报摞 · 专栏文章' },
      verb: { en: 'Unfold newspaper & turn spreads', zh: '展开报纸翻阅文章版面' },
      returnLabel: { en: 'Refold broadsheet onto table', zh: '折好报纸放回边桌' },
      sound: 'newspaper',
      catalogIds: ['software-labor', 'protect-brain'],
    },
    {
      id: 'study-desk-drafts',
      room: 'study',
      box: { x: 0.515, y: 0.395, w: 0.165, h: 0.255 },
      title: { en: 'Writing Desk · Works in Polishing', zh: '窗前书桌 · 打磨中的手稿' },
      verb: { en: 'Switch brass lamp & untie manuscript', zh: '拉亮台灯解开未定稿夹' },
      returnLabel: { en: 'Retie ribbon portfolio', zh: '系回丝带合上手稿夹' },
      sound: 'lamp-paper',
      catalogIds: [],
    },
    {
      id: 'study-hidden-diary',
      room: 'study',
      secret: true,
      box: { x: 0.680, y: 0.520, w: 0.048, h: 0.115 },
      title: { en: 'Recessed Wainscot Panel · Personal Diary', zh: '窗下护墙板暗格 · 私人日记' },
      verb: { en: 'Unlatch hidden panel & open diary', zh: '拨开暗扣翻阅私人日记' },
      returnLabel: { en: 'Clasp diary & close wainscot panel', zh: '扣好日记合上护墙暗板' },
      sound: 'secret-diary',
      catalogIds: ['garden-wasteland', 'time-essay'],
    },

    // === ROOM 2: GEEK WORKSHOP ===
    {
      id: 'workshop-bench',
      room: 'workshop',
      box: { x: 0.275, y: 0.240, w: 0.225, h: 0.385 },
      title: { en: 'Hardware Workbench & Parts Tray', zh: '硬件实验台与零件盘' },
      verb: { en: 'Power bench & test hardware rigs', zh: '开启实验台电源检视硬件原型' },
      returnLabel: { en: 'Power down hardware bench', zh: '关闭实验台电源退后' },
      sound: 'switch',
      catalogIds: [],
    },
    {
      id: 'workshop-computer',
      room: 'workshop',
      box: { x: 0.520, y: 0.365, w: 0.200, h: 0.280 },
      title: { en: 'Vintage Desktop Computer · Workbench OS', zh: '复古台式电脑 · 软件作品系统' },
      verb: { en: 'Sit at computer & operate Workbench OS', zh: '坐到电脑前操作桌面系统与终端' },
      returnLabel: { en: 'Step back from computer desk', zh: '离开电脑屏幕退回工坊' },
      sound: 'computer',
      catalogIds: ['mind-imprint', 'knoweia', 'booky-epub', 'edadreams', 'lingloom', 'vocab-builder'],
    },

    // === ROOM 3: PAINTING STUDIO & PODCAST CORNER ===
    {
      id: 'studio-easel',
      room: 'studio',
      box: { x: 0.260, y: 0.335, w: 0.255, h: 0.335 },
      title: { en: 'North-Light Easel & Canvas Rack', zh: '北光画架与立式画作收纳架' },
      verb: { en: 'Place canvases on easel & inspect brushwork', zh: '从画框架取画放上画架细看' },
      returnLabel: { en: 'Step back from easel', zh: '退回画室全景' },
      sound: 'easel',
      catalogIds: [],
    },
    {
      id: 'studio-podcast',
      room: 'studio',
      box: { x: 0.520, y: 0.295, w: 0.200, h: 0.355 },
      title: { en: 'Emergence FM Podcast Recording Corner', zh: '《涌现FM》播客录音角' },
      verb: { en: 'Load episode reel & press transport keys', zh: '装上节目母带按下走带键试听' },
      returnLabel: { en: 'Stop tape deck & step back', zh: '停下走带机退回录音角' },
      sound: 'tape',
      catalogIds: ['podcast-cutter'],
    },

    // === ROOM 4: AI TEAM FACTORY ===
    {
      id: 'factory-schedule',
      room: 'factory',
      box: { x: 0.285, y: 0.245, w: 0.195, h: 0.360 },
      title: { en: 'Station 01 · Schedule & Dispatch', zh: '一号工位 · 日程与任务调度台' },
      verb: { en: 'Flip 30-min block tiles & pull dispatch lever', zh: '拨动半小时时间牌并拉下派单杆' },
      returnLabel: { en: 'Step back to factory floor', zh: '退回小工厂全景' },
      sound: 'factory',
      catalogIds: [],
    },
    {
      id: 'factory-code',
      room: 'factory',
      box: { x: 0.535, y: 0.255, w: 0.235, h: 0.375 },
      title: { en: 'Station 02 · Code Foundry', zh: '二号工位 · 代码与多终端锻造台' },
      verb: { en: 'Patch worktree cords & verify builds', zh: '插接多终端跳线运行代码核验' },
      returnLabel: { en: 'Step back to factory floor', zh: '退回小工厂全景' },
      sound: 'computer',
      catalogIds: ['claude-coach'],
    },
    {
      id: 'factory-research',
      room: 'factory',
      box: { x: 0.270, y: 0.590, w: 0.215, h: 0.265 },
      title: { en: 'Station 03 · Research Assay', zh: '三号工位 · 文献与数据化验台' },
      verb: { en: 'Sort citation cards & run distribution balance', zh: '分拣文献卡片校准民调分布天平' },
      returnLabel: { en: 'Step back to factory floor', zh: '退回小工厂全景' },
      sound: 'drawer',
      catalogIds: ['lit-flow', 'llm-as-reviewer', 'personal-benchmark'],
    },
    {
      id: 'factory-writing',
      room: 'factory',
      box: { x: 0.535, y: 0.585, w: 0.225, h: 0.255 },
      title: { en: 'Station 04 · Writing & Editorial Galley', zh: '四号工位 · 写作与红笔校样压印机' },
      verb: { en: 'Roll galley proof & audit anchor claims', zh: '摇动校样滚筒逐段审阅与出报' },
      returnLabel: { en: 'Step back to factory floor', zh: '退回小工厂全景' },
      sound: 'newspaper',
      catalogIds: ['review-hub', 'dailynuts'],
    },
  ];

  // Bookshelf Volumes (real mined notes & books + clean Ex Libris owner slots)
  const bookshelfBooks = [
    {
      id: 'vol-mass',
      isGap: false,
      spineColor: '#2B6773',
      spineGold: '#DFB968',
      spineShort: { en: 'MASS · Multi-Agent SFT', zh: 'MASS 多智能体训练笔记' },
      title: { en: 'MASS: Distilling Multi-Agent Experience into Base Models', zh: 'MASS：多智能体经验如何转化为模型能力' },
      author: { en: 'Yuxin Hou · Study Note (2026)', zh: '侯煜欣 · 深度精读笔记 (2026)' },
      url: '/notes/mass-multi-agent-self-supervision/',
      pages: [
        {
          heading: { en: 'I. Workflow Search & Trajectory Filtering', zh: '一、工作流搜索与高分轨迹筛选' },
          body: {
            en: 'Starting from a Qwen3.6-27B base model, MASS samples 8 task families x 18 multi-agent rollouts and uses Bradley-Terry ranking to retain the top 15 trajectories—assembling 119 verified multi-agent traces (17.22M tokens) for 19 hours of LoRA SFT across 6xH100 GPUs.',
            zh: '以 Qwen3.6-27B 为基座，MASS 在 8 类任务 × 18 次多智能体采样后通过 Bradley–Terry 排序保留前 15 名轨迹，汇总 119 条高质量轨迹（17.22M tokens），在 6×H100 上完成 19 小时 LoRA 监督微调。',
          },
        },
        {
          heading: { en: 'II. Round 1 Jump vs. Round 2 Saturation', zh: '二、首轮跃升与第二轮边际递减' },
          body: {
            en: 'My margin audit highlights the structural ceiling: Round 1 captures the majority of multi-step verification habits, whereas Round 2 shows sharp marginal saturation once self-generated traces stop introducing novel failure recoveries.',
            zh: '批注重点核对了实验边际：第一轮蒸馏吸收了大部分多步自检与纠错结构；进入第二轮后，当自生成轨迹不再带来新的错误恢复模式时，收益迅速趋于饱和。',
          },
        },
        {
          heading: { en: 'III. Open Question for Practice Knowledge', zh: '三、延伸问题：人机协作经验的沉淀' },
          body: {
            en: 'If agent-to-agent traces hit diversity limits quickly, the scarcer signal is human-in-the-loop reframing—knowing when to reject a plausible plan before execution begins.',
            zh: '如果纯智能体自博弈很快撞上多样性天花板，真正稀缺的训练信号恰恰来自人类在关键分岔口推翻表面合理方案的判断过程。',
          },
        },
      ],
    },
    {
      id: 'vol-yiyun-li',
      isGap: false,
      spineColor: '#8B3E2F',
      spineGold: '#E8C985',
      spineShort: { en: 'Yiyun Li · Merely Grow', zh: '李翊云 · 自然生长' },
      title: { en: 'Things in Nature Merely Grow', zh: 'Things in Nature Merely Grow' },
      author: { en: 'Yiyun Li · FSG (2025)', zh: '李翊云 (Yiyun Li) · FSG (2025)' },
      url: '/blog/to-garden-this-world-from-a-wasteland/',
      pages: [
        {
          heading: { en: 'I. Sentence Underlined in Pencil', zh: '一、铅笔划下的那句话' },
          body: {
            en: '“Things in nature merely grow.” Quoted directly in my essay “To Garden This World from a Wasteland”—separating what must be optimized for utility from what is allowed simply to exist and grow at its own pace.',
            zh: '在随笔《To Garden This World from a Wasteland》中直接引述了这句：“Things in nature merely grow.” 有些事物不必为了绩效指标而存在，只需按照它自己的节律安静生长。',
          },
        },
        {
          heading: { en: 'II. Website as Garden Rather Than Storefront', zh: '二、把个人网站当成花园而非橱窗' },
          body: {
            en: 'A storefront displays finished wares for quick transaction; a garden keeps rough stones, half-grown beds, and quiet corners where someone can linger without buying anything.',
            zh: '橱窗只陈列包装完毕的成品供人速览；花园却留得住青苔、尚未长成的苗圃和让人坐下来发呆的角落。',
          },
        },
      ],
    },
    {
      id: 'vol-freedman',
      isGap: false,
      spineColor: '#335C67',
      spineGold: '#E0C078',
      spineShort: { en: 'Freedman · Shoe Leather', zh: 'Freedman · 鞋底实证' },
      title: { en: 'Statistical Models and Shoe Leather', zh: 'Statistical Models and Shoe Leather' },
      author: { en: 'David A. Freedman · Sociological Methodology (1991)', zh: 'David A. Freedman (1991)' },
      url: '/blog/review-hub/',
      pages: [
        {
          heading: { en: 'I. John Snow’s Pump Handle vs. Regression Cosmetics', zh: '一、水泵把手与回归模型的边界' },
          body: {
            en: 'Freedman’s classic reminder: sophisticated modeling rarely rescues weak research design. Causal conviction comes from shoe-leather fieldwork, natural comparisons, and ruling out concrete confounders.',
            zh: 'Freedman 的经典提醒：精巧的统计技术无法替薄弱的研究设计兜底。有说服力的实证来自贴近现场的排查、自然比较与对混杂机制的逐一证伪。',
          },
        },
        {
          heading: { en: 'II. How This Reshaped review-hub', zh: '二、对 review-hub 审阅系统的直接启发' },
          body: {
            en: 'Reading Freedman pushed review-hub beyond checking whether prose matches table digits: the deeper review pass asks whether the identification strategy and data scope actually warrant the substantive claim.',
            zh: '这段阅读直接促使 review-hub 升级了审阅层次：不仅核对正文数字与表格是否一致，更追问识别策略与样本口径是否足以支撑作者的实质结论。',
          },
        },
      ],
    },
    {
      id: 'vol-little-rubin',
      isGap: false,
      spineColor: '#4B6E52',
      spineGold: '#DFC383',
      spineShort: { en: 'Little & Rubin · Missing Data', zh: '缺失数据统计分析' },
      title: { en: 'Statistical Analysis with Missing Data (3rd ed.)', zh: 'Statistical Analysis with Missing Data (3rd ed.)' },
      author: { en: 'Roderick J. A. Little & Donald B. Rubin (2019)', zh: 'Little & Rubin (2019)' },
      url: '/research/#trust-imputation',
      pages: [
        {
          heading: { en: 'I. MCAR, MAR, and the Hard Wall of MNAR', zh: '一、从随机缺失到非随机缺失（MNAR）' },
          body: {
            en: 'In political and international-trust surveys, item nonresponse is rarely random: respondents who withhold sensitive attitudes differ systematically along latent trust itself.',
            zh: '在政治态度与国际信任民调中，拒答往往并非随机发生：选择不表态的受访者在潜在信任维度上本就存在系统性差异。',
          },
        },
        {
          heading: { en: 'II. Classical Baseline for CFPS LLM Imputation', zh: '二、CFPS 国际信任插补实验的参照基准' },
          body: {
            en: 'Anchored our data-imputation-reading-list and our QJIP CFPS experiments comparing MICE and machine-learning baselines against domestic and international LLMs conditioned on longitudinal household context.',
            zh: '作为 data-imputation-reading-list 与《国际政治科学》CFPS 论文的基准框架，用于对照传统多重插补、机器学习与融合纵贯家庭语境的本土及国际大模型表现。',
          },
        },
      ],
    },
    {
      id: 'vol-normal-tech',
      isGap: false,
      spineColor: '#7A5426',
      spineGold: '#E8CB88',
      spineShort: { en: 'AI as Normal Technology', zh: 'AI 作为常态技术' },
      title: { en: 'AI as Normal Technology', zh: 'AI as Normal Technology' },
      author: { en: 'Arvind Narayanan & Sayash Kapoor (2025)', zh: 'Narayanan & Kapoor (2025)' },
      url: '/blog/ai-long-run-economic-development/',
      pages: [
        {
          heading: { en: 'I. Invention Clock vs. Organizational Diffusion Clock', zh: '一、模型发明时钟与组织扩散时钟' },
          body: {
            en: 'Discussed in my essay on long-run growth: benchmark capability jumps in months, while workflow redesign, accountability rules, and junior apprenticeship pipelines adapt over years.',
            zh: '在《AI 时代的长期增长与工作机会》中引用：模型榜单可以在几个月内跃升，但企业流程重组、责任边界与新人培养机制的演化遵循慢得多的制度时钟。',
          },
        },
      ],
    },
    {
      id: 'vol-owner-slot-1',
      isGap: true,
      spineColor: '#5D4B3E',
      spineGold: '#C9B38C',
      spineShort: { en: 'Ex Libris · Volume VI', zh: '藏书票 · 第六册' },
      title: { en: 'Ex Libris · Yuxin Hou', zh: '藏书票 · 侯煜欣私藏书架' },
      author: { en: 'Uninscribed Linen Volume', zh: '待题签亚麻布面藏书' },
      url: null,
      pages: [
        {
          heading: { en: 'Reserved Shelf Slot', zh: '私藏书目留白页' },
          body: {
            en: 'Reserved for Yuxin’s personal non-academic book list (literature, poetry, sociology, history, endurance running).',
            zh: '留给论文引用之外的个人爱书（文学、诗歌、社会学、历史或耐力运动读物），待作者提供书名与批注后题入。',
          },
        },
      ],
    },
  ];

  // Broadsheet Newspaper Issues (all 7 real published non-personal essays)
  const newspaperIssues = [
    {
      id: 'issue-software-labor',
      date: '2026-10',
      edition: { en: 'Labor & Empirical Audit', zh: '实证专刊 · 软件劳动市场' },
      headline: {
        en: 'AI and the Software Labor Market: Entry-Level Hiring vs. Macro Rate Cycles',
        zh: 'AI 时代的软件劳动市场：技术重组、岗位层级与职业进入',
      },
      deck: {
        en: 'Auditing Revelio Labs monthly job postings: why post-pandemic tightening predated ChatGPT and how junior vs. senior drops compare.',
        zh: '基于 Revelio Labs 岗位与履历数据的实证梳理：区分加息周期拐点与生成式 AI 冲击，审视初级与高级岗位降幅差异。',
      },
      columns: [
        {
          subhead: { en: 'Posting Cycle Trajectory', zh: '岗位发布量时间线' },
          text: {
            en: 'Monthly US postings fell from 130.75M at peak to 54.65M before recovering toward 87.48M, while software’s share shifted from 9.30% to 5.35%—with the downturn beginning during 2022 monetary tightening prior to ChatGPT’s release.',
            zh: '美国月度岗位发布从峰值 130.75 万降至 54.65 万后回升至 87.48 万，软件岗位占比由 9.30% 降至 5.35%；拐点早在 2022 年加息周期已然启动，早于 ChatGPT 发布。',
          },
        },
        {
          subhead: { en: 'Junior vs. Senior Compression', zh: '初级入职与高级岗位对比' },
          text: {
            en: 'Entry-level inflows contracted by -52.5% compared with -42.6% for senior tiers—evidence of sharper junior compression, yet insufficient on its own to isolate direct AI substitution from hiring-freeze composition.',
            zh: '初级岗位入职降幅（-52.5%）显著深于高级岗位（-42.6%），呈现明显的职业早期挤压，但仅凭描述性时间序列仍不足以将冻结周期的构成效应直接归因为 AI 替代。',
          },
        },
      ],
      url: '/blog/ai-software-entry-level-evidence/',
    },
    {
      id: 'issue-action-resilience',
      date: '2026-10',
      edition: { en: 'Human-AI Organization', zh: '方法反思 · 人机节奏' },
      headline: {
        en: 'Action Resilience: Understanding Yourself and AI as One Organization',
        zh: 'Action Resilience：当我和 AI 一起工作',
      },
      deck: {
        en: 'When execution speed multiplies, our old self-evaluation clock breaks—separating management, review, and genuine creation.',
        zh: 'AI 改变了任务推进的速度，也打乱了评价自我的参照系：区分管理、审核与真正需要亲自投入的创作。',
      },
      columns: [
        {
          subhead: { en: 'Reference-Clock Drift', zh: '参照系失调' },
          text: {
            en: 'Parallel agent output creates an illusion of endless throughput while quietly exhausting human review bandwidth. Treating human + agents as a small team clarifies bottleneck ownership.',
            zh: '多智能体并行产出容易制造无限吞吐的错觉，却悄悄耗尽人的审阅带宽。把自己与 AI 视作一个小型组织，才能看清真正的决策瓶颈在哪里。',
          },
        },
        {
          subhead: { en: 'Management vs. Creation', zh: '管理、审核与创作' },
          text: {
            en: 'Dispatching and reviewing keep quality stable, whereas creation demands unhurried ambiguity where the problem definition itself is still forming.',
            zh: '派单与审核负责守住交付下限，而真正的创作需要容忍尚未定型的模糊期——不能用流水线吞吐率去衡量探索。',
          },
        },
      ],
      url: '/blog/action-resilience/',
    },
    {
      id: 'issue-protect-brain',
      date: '2026-09',
      edition: { en: 'Cognitive Division of Labor', zh: '认知分工 · 思考肌肉' },
      headline: {
        en: 'What to Delegate to AI, and What to Keep for Your Own Brain',
        zh: '把什么交给 AI，把什么留给自己',
      },
      deck: {
        en: 'Scoring tasks across Complexity, Unknowns, and Importance: 2^(C+U+I) cognitive load tiers (1, 2, 4, 8).',
        zh: '从简单/复杂、已知/未知、次要/重要三个维度构建 2^(复杂+未知+重要) 的四档脑力权重（1 / 2 / 4 / 8）。',
      },
      columns: [
        {
          subhead: { en: 'Three Binary Axes', zh: '三维任务分流法' },
          text: {
            en: 'Routine, known, low-stakes execution belongs to automation; high-unknown, high-stakes framing—problem choice, research identification, and first-draft structure—must stay in human hands.',
            zh: '简单、已知、次要的机械执行应当果断委派；高未知、高重要性的问题定义、研究识别设计与第一稿骨架，必须留在自己手里反复锻造。',
          },
        },
        {
          subhead: { en: 'Why Practice Still Matters', zh: '为什么不能跳过训练' },
          text: {
            en: 'Judgment does not survive if every intermediate struggle is outsourced; keeping deliberate manual reps protects long-term taste.',
            zh: '如果把所有中间推导的挣扎都外包出去，高阶判断力也会随之退化；保留刻意的亲手训练才能守住审美与直觉。',
          },
        },
      ],
      url: '/blog/protect-brain/',
    },
    {
      id: 'issue-economic-growth',
      date: '2026-09',
      edition: { en: 'Political Economy of AI', zh: '长期发展 · 政治经济学' },
      headline: {
        en: 'Long-Run Growth and Career Entry in the AI Era',
        zh: 'AI 时代的长期增长与工作机会',
      },
      deck: {
        en: 'Faster task completion only becomes broad prosperity when institutions preserve learning ladders for newcomers.',
        zh: '工具提速能否转化为长期增长与广泛机会，取决于企业如何组织工作以及新人是否仍拥有在实践中学习拾级而上的阶梯。',
      },
      columns: [
        {
          subhead: { en: 'Task Speed vs. Productivity', zh: '单点提速与系统生产率' },
          text: {
            en: 'Accelerating isolated coding or drafting tasks does not automatically raise system output if verification bottlenecks and coordination overhead expand simultaneously.',
            zh: '单个编码或起草环节的提速并不自动等同于组织整体生产率跃升——核验成本与协调摩擦往往同步膨胀。',
          },
        },
        {
          subhead: { en: 'Apprenticeship Ladders', zh: '新人的学徒阶梯' },
          text: {
            en: 'When junior tasks vanish entirely rather than evolving into supervised higher-leverage work, industries risk hollowing out future senior judgment.',
            zh: '如果初级练手任务被简单砍掉而非升级为受指导的高杠杆实践，行业将在几年后面临资深判断力断层的风险。',
          },
        },
      ],
      url: '/blog/ai-long-run-economic-development/',
    },
    {
      id: 'issue-aui-practice-deploy',
      date: '2026-08',
      edition: { en: 'Systems & Architecture Trio', zh: '工程专栏 · 编译、经验与部署' },
      headline: {
        en: 'Compile-Time Agent UI (AUI), Circulating Practice Knowledge & Deployment Boundaries',
        zh: 'AUI 编译期接口、人机实践知识流通与前后端部署边界',
      },
      deck: {
        en: 'Three engineering essays on deriving MCP interfaces from app source, de-identifying human-AI know-how, and choosing servers vs. serverless.',
        zh: '三篇系统工程文章合辑：从同一份源码生成 GUI 与 Agent MCP 接口、提取去隐私的人机协作经验、厘清容器与 Serverless 责任边界。',
      },
      columns: [
        {
          subhead: { en: 'AUI & Practice Knowledge', zh: 'AUI 与实践经验提取' },
          text: {
            en: 'AUI proposes compiling semantic UI trees straight into typed agent tools (/blog/agent-ui/), while Practice Knowledge explores extracting reusable, privacy-scrubbed human coaching patterns (/blog/practice-knowledge/).',
            zh: '《AUI》构想在编译期从界面语义树直接生成 Agent 工具接口；《让人教 AI 的经验可以流通》探讨如何提取并脱敏人机协作中的隐性纠偏知识。',
          },
        },
        {
          subhead: { en: 'Deployment Responsibility Lines', zh: '部署架构责任边界' },
          text: {
            en: 'Maps bare servers, containers, orchestration, and serverless around state persistence, cold-start latency, and operational ownership (/blog/deployment-models/).',
            zh: '《前后端部署》从普通全栈应用出发，按状态持久化、长连接与运维权责拆解服务器、容器编排与 Serverless 的适用边界。',
          },
        },
      ],
      url: '/blog/agent-ui/',
      extraLinks: [
        { label: { en: 'Practice Knowledge', zh: '实践知识流通' }, url: '/blog/practice-knowledge/' },
        { label: { en: 'Deployment Models', zh: '前后端部署边界' }, url: '/blog/deployment-models/' },
      ],
    },
  ];

  // Writing Desk Manuscript Portfolio (works being polished + future novel slot, zero private draft leakage)
  const deskManuscripts = [
    {
      id: 'ms-useless-things',
      isGap: false,
      tag: { en: 'Published Reflection on Unscheduled Work', zh: '已发表随笔 · 为暂时无用的事留白' },
      title: { en: 'Why My Efficiency System Must Leave Room for Unfinished Things', zh: '我的效率系统，留不下那些暂时无用的事' },
      marginNote: {
        en: '“Concrete tasks are a flood; left unchecked, they fill every crevice of time.” — Since 2025-11-06, tracking 16 x 30-minute daily blocks revealed why long-horizon writing needs protected, unhurried hours.',
        zh: '“具体的事情是洪水，会自动填充所有的时间。”——自 2025-11-06 起记录每天 16 个 30 分钟时间块后意识到：真正长周期的写作与探索，必须留在不被排满的空白里。',
      },
      url: '/blog/claude-work-habits/',
    },
    {
      id: 'ms-ongoing-research',
      isGap: false,
      tag: { en: 'Research Manuscripts Under Polish', zh: '打磨中的在研工作论文' },
      title: { en: 'Cross-Society Opinion Structures & Survey Simulation Revision', zh: '跨社会意见结构比较与民调模拟方法打磨' },
      marginNote: {
        en: 'Refining multi-country survey vs. social-media dimensionality tests (ANES/EVS/WVS x Twitter/Weibo) and distribution-level LLM reviewer diagnostics during the 2026–2027 Princeton VSRC year.',
        zh: '在 2026–2027 普林斯顿访问期间持续打磨美欧中问卷与社媒意见维度比较（ANES/EVS/WVS × Twitter/微博）及分布级大模型评审实验。',
      },
      url: '/research/',
    },
    {
      id: 'ms-novel-folio',
      isGap: true,
      tag: { en: 'Long-Form Fiction / Novel Folder (Awaiting Owner Pages)', zh: '长篇构想与小说手稿夹（待作者放入开篇）' },
      title: { en: 'Untitled Long-Form Manuscript Folder', zh: '未命名长篇与虚构写作手稿夹' },
      marginNote: {
        en: 'Clean cream manuscript sheets clipped beneath the fountain pen—reserved for works still being polished and perhaps a novel one day, awaiting owner-approved title or opening paragraph.',
        zh: '钢笔下用黄铜回形针夹起的空白棉纸稿页——留给仍在慢慢打磨的作品，也许某一天会是一部长篇小说；待作者确认愿意公开的题目或开篇段落。',
      },
      url: null,
    },
  ];

  // Hidden Wainscot Diary (hard to find: personal essays + personal journey + blank diary slots)
  const diaryEntries = [
    {
      id: 'diary-garden',
      isGap: false,
      date: '2026 · Autumn',
      title: { en: 'To Garden This World from a Wasteland', zh: '在荒原上照料一座自己的花园' },
      excerpt: {
        en: '“Things in nature merely grow.” Between urgent deadlines and fast-moving tools, keeping a small handmade place where thoughts are allowed to root slowly without performing for an audience.',
        zh: '“Things in nature merely grow.” 在飞速奔跑的工具与截止日期之间，保留一小片亲手照料的地方，让念头不必为了讨好观众而匆忙开花。',
      },
      url: '/blog/to-garden-this-world-from-a-wasteland/',
    },
    {
      id: 'diary-time',
      isGap: false,
      date: '2026 · Late Autumn',
      title: { en: 'This Is How I Learn About Time', zh: '我是这样一点点学会与时间共处的' },
      excerpt: {
        en: 'A personal essay on sadness, endurance, the passing of seasons, and carrying on—learning that internal time moves differently from calendar milestones.',
        zh: '一篇关于悲伤、耐力、季节流转与继续前行的私人随笔——慢慢明白内心的时钟与日历上的节点走着不同的刻度。',
      },
      url: '/blog/this-is-how-i-learn-about-time/',
    },
    {
      id: 'diary-footprints',
      isGap: false,
      date: '2015 — 2027',
      title: { en: 'Twelve Years Across Campuses, Startups, Villages & Mountains', zh: '十二年记：从清华机械、乡村夏令营到北大与普林斯顿' },
      excerpt: {
        en: '2015 Tsinghua Mechanical Engineering -> 2016–17 Zunyi Guizhou 21-day rural teaching camps -> 2016–22 Co-founding Higgz Technology (CTO) -> 2022–24 Shiguang Poetry volunteer PM & Tsinghua Education M.A. -> 2024 PKU Sociology PhD -> 2025–26 nine trail & triathlon courses -> 2026–27 Princeton VSRC.',
        zh: '2015 清华机械工程 → 2016–17 两次赴贵州遵义 21 天乡村支教 → 2016–22 联合创办悉之教育任 CTO → 2022–24 清华教育学硕士与「是光诗歌」志愿产品经理 → 2024 北大社会学博士生 → 2025–26 九场山野越野与铁三 → 2026–27 普林斯顿访问研究。',
      },
      url: '/about/',
    },
    {
      id: 'diary-owner-blank',
      isGap: true,
      date: '2026 — 2027',
      title: { en: 'Unwritten Linen Pages', zh: '留白的亚麻横线页' },
      excerpt: {
        en: 'Quiet ruled pages reserved for personal diary fragments or self-portraits in words that the owner chooses to share.',
        zh: '安静留白的横线内页，留待作者放入愿意公开的私人日记片段或自述。',
      },
      url: null,
    },
  ];

  // Geek Workshop Hardware Bench Projects
  const hardwareProjects = [
    {
      id: 'hw-zrobot',
      isGap: false,
      code: 'RIG-01',
      name: { en: 'Zrobot · AI Learning Tablet & USB Doc-Cam Rig', zh: 'Zrobot · 语音同步板书 AI 学习平板与取景台' },
      spec: { en: 'Android Tablet · USB Document Camera · Native RTC Audio · Split Voice/Chalkboard Stream', zh: 'Android 平板 · 外接 USB 顶置拍题相机 · 原生 RTC 音频 · 语音与板书双流解耦' },
      image: (await hasContentFile('content/projects/zrobot/assets/frame-3.png'))
        ? '/projects/zrobot/assets/frame-3.png'
        : 'https://houx15.github.io/projects/zrobot/assets/frame-3.png',
      imageCaption: {
        en: 'Archived hardware test frame showing Zrobot running live step-by-step chalkboard derivation on an Android tablet.',
        zh: '作者保留的 Zrobot 实体 Android 平板讲解与同步板书测试画面。',
      },
      summary: {
        en: 'Pairs spoken problem-solving with live structured chalkboard steps on a physical learning tablet—handling USB overhead camera framing, RTC echo/interruption turn-IDs, inline formula streaming, and async SVG diagram tasks without stalling speech cadence.',
        zh: '围绕桌面纸质题目进入学习：原生模块管理外接 USB 顶置摄像头取景裁剪与实时 RTC 音频；主模型流式分离口语讲解与同步板书，复杂 SVG 几何图异步生成并通过轮次 ID 防止打断后旧图倒退。',
      },
      url: await resolveRoute('/projects/zrobot/'),
    },
    {
      id: 'hw-supernono',
      isGap: false,
      code: 'RIG-02',
      name: { en: 'SuperNono · Dual-Path Wake-Word Conference Mic Loop', zh: 'SuperNono · 单麦克风双路径语音唤醒会议终端' },
      spec: { en: 'Tauri + Rust Binary Audio WebSocket · Speaker Echo Gate · Local Markdown Minutes', zh: 'Tauri + Rust 二进制语音链路 · 扬声器回声门控 · 本地会议纪要存储' },
      image: (await hasContentFile('content/projects/supernono/assets/supernono.JPG'))
        ? '/projects/supernono/assets/supernono.JPG'
        : 'https://houx15.github.io/projects/supernono/assets/supernono.JPG',
      imageCaption: {
        en: 'SuperNono v0.9.2 wake-word capture state during an offline room meeting test.',
        zh: 'SuperNono v0.9.2 线下会议唤醒采集状态测试实拍。',
      },
      summary: {
        en: 'Routes one room microphone cleanly between continuous background transcription and real-time voice Q&A on wake-word (“Hey Nono”), gating microphone intake until local speaker playback finishes so the device never interrupts itself on room echo.',
        zh: '用同一支现场麦克风分流持续会议转写与“嘿 Nono”实时语音问答：Rust 侧处理二进制语音协议与扬声器播完前的回声丢弃门控，问答结束后自动接回会议时间线并落盘本地纪要。',
      },
      url: await resolveRoute('/projects/supernono/'),
    },
    {
      id: 'hw-meche-roots',
      isGap: true,
      code: 'RIG-03',
      name: { en: 'Tsinghua Mechanical Engineering & Manufacturing Shop Bench', zh: '清华机械工程底座与制造业 AI 现场改造' },
      spec: { en: 'B.E. Mechanical Engineering (Tsinghua 2015–2021) · Manufacturing AI Advisor (2025–2026)', zh: '清华大学机械工程学士 (2015–2021) · 制造业 AI 转型与技术顾问 (2025–2026)' },
      image: null,
      imageCaption: null,
      summary: {
        en: 'Calipers, brass gears, and shop-floor tolerance discipline from six years in Mechanical Engineering at Tsinghua through recent AI transformation work in manufacturing companies. Reserved parts tray awaits owner photos of student mechatronics builds or personal hardware tinkering.',
        zh: '从清华机械工程本科训练到 2025–2026 制造业企业 AI 转型实施的工程底座。零件盘预留空位，待作者补充本科机械设计实物、单片机或个人硬件折腾照片。',
      },
      url: '/about/',
    },
  ];

  // Geek Workshop Vintage Computer ("Workbench OS 7.0") Software Applications
  const computerApps = [
    {
      id: 'app-mind-imprint',
      catalogId: 'mind-imprint',
      cmd: 'mind-imprint',
      iconType: 'cards',
      name: { en: 'Mind Imprint', zh: '思维印记 Mind Imprint' },
      kind: { en: 'Live Web Platform', zh: '已上线 Web 平台' },
      screenshot: '/projects/mind-imprint/pro-project.png',
      summary: {
        en: 'Structured thinking-card workspace for reading, writing, courses, and research—requiring your own independent judgment card before AI Socratic scaffolding unlocks.',
        zh: '支持阅读、写作、课程与研究项目的结构化思维工具卡平台：先写下人类独立判断，再解锁 AI 苏格拉底式追问并全程留存思考轨迹。',
      },
      url: 'https://mind-web.uni-robot.cn/',
      articleUrl: '/projects/mind-imprint/',
      repoUrl: 'https://github.com/houx15/mind-imprint',
    },
    {
      id: 'app-knoweia',
      catalogId: 'knoweia',
      cmd: 'knoweia',
      iconType: 'terminal-book',
      name: { en: 'Knoweia', zh: 'Knoweia 编程私教' },
      kind: { en: 'Electron + Python Sidecar', zh: '桌面端多智能体应用' },
      screenshot: null,
      summary: {
        en: 'Desktop coding tutor coordinating a Companion Agent, Roadmap Manager ([lock_until] stage gates), Memo Agent, and local Python execution environment.',
        zh: '把课程路线锁、本地 Python 执行环境与苏格拉底辅导智能体放进同一个桌面工作台，只启发排查思路而不直接剧透代码答案。',
      },
      url: 'https://knoweia.com/',
      articleUrl: '/projects/knoweia/',
      repoUrl: 'https://github.com/houx15/llm-course-desktop',
    },
    {
      id: 'app-epub-reader',
      catalogId: 'booky-epub',
      cmd: 'epub-reader',
      iconType: 'reader',
      name: { en: 'EPUB Reader (Tauri + Rust)', zh: '桌面 EPUB 阅读器' },
      kind: { en: 'Tauri + Rust + SQLite', zh: 'Tauri 本地桌面阅读器' },
      screenshot: '/projects/epub-reader-tauri/reader.png',
      summary: {
        en: 'Calm local-first desktop book reader with per-book typography, BM25/FTS5 search, local Markdown note export, and an on-demand Write | Chat reading margin.',
        zh: '基于 Tauri + Rust + SQLite 的安静本地桌面阅读器，支持按书保存排版、全文检索、Markdown 笔记导出与按需唤起的阅读讨论栏。',
      },
      url: 'https://github.com/houx15/epub-reader-tauri',
      articleUrl: '/projects/epub-reader-tauri/',
      repoUrl: 'https://github.com/houx15/epub-reader-tauri',
    },
    {
      id: 'app-edadreams',
      catalogId: 'edadreams',
      cmd: 'edadreams',
      iconType: 'detective',
      name: { en: 'EdaDreams.exe (Playable Mystery)', zh: 'EdaDreams 探案终端（可玩）' },
      kind: { en: '10-Token Context Puzzle', zh: '上下文预算解谜游戏' },
      screenshot: null,
      playable: 'edadreams',
      summary: {
        en: 'Investigation game disguised as an analytics console: crack cybersecurity engineer Eda’s disappearance within a strict 10-token context window without polluting the prompt with namesake noise.',
        zh: '伪装成分析终端的探案解谜原型：在严格的 10 格上下文容量上限内筛选原始报案邮件、域名记录与服务器登录前置日志，避开同名旧闻噪音。',
      },
      url: '/projects/edadreams/',
      articleUrl: '/projects/edadreams/',
      repoUrl: null,
    },
    {
      id: 'app-lingloom',
      catalogId: 'lingloom',
      cmd: 'lingloom',
      iconType: 'flashcards',
      name: { en: 'Lingloom (JP / ES / FR)', zh: 'Lingloom 三语词卡' },
      kind: { en: 'FSRS Language Prototype', zh: '多语间隔重复原型' },
      screenshot: null,
      playable: 'lingloom',
      summary: {
        en: 'Interest-driven Japanese, Spanish, and French flashcard deck (nomu, gustar, commander) scheduled with FSRS memory intervals.',
        zh: '从真实生活语境出发的日语、西语、法语词卡工具（飲む / gustar / commander），结合 FSRS 记忆曲线调度复习。',
      },
      url: 'https://github.com/houx15/lingloom',
      articleUrl: null,
      repoUrl: 'https://github.com/houx15/lingloom',
    },
    {
      id: 'app-vocab-builder',
      catalogId: 'vocab-builder',
      cmd: 'vocab-builder',
      iconType: 'phonics',
      name: { en: 'vocab-builder', zh: 'vocab-builder 自然拼读' },
      kind: { en: 'Phonics & Dictation App', zh: '教材同步自然拼读工具' },
      screenshot: null,
      playable: 'vocab',
      summary: {
        en: 'Textbook-aligned phonics decomposition (sh-ee-p vs. sh-i-p, c-a-t-s) and mastered -> sleeping -> awakened dictation loop built for young newcomers learning English.',
        zh: '面向初到英语环境小学生的教材单元自然拼读拆分（sh·ee·p / sh·i·p）与 mastered → sleeping → awakened 唤醒式听写工具。',
      },
      url: 'https://github.com/houx15/vocab-builder',
      articleUrl: null,
      repoUrl: 'https://github.com/houx15/vocab-builder',
    },
    {
      id: 'app-career-cyber',
      catalogId: null,
      cmd: 'career-suite',
      iconType: 'folder',
      name: { en: 'CareerPal & Cyber Silicon Valley', zh: 'CareerPal 与赛博硅谷' },
      kind: { en: 'Structured Profile Systems', zh: '履历规划与人才匹配系统' },
      screenshot: null,
      summary: {
        en: 'Two structured-profile web applications: CareerPal connects student resume building to gap analysis and growth plans; Cyber Silicon Valley pairs capability portraits with AI pre-screening.',
        zh: '围绕结构化能力画像的两款应用：CareerPal 连接学生履历整理、岗位差距分析与成长计划；Cyber Silicon Valley 连接企业具体需求与双向预沟通。',
      },
      url: '/projects/career-pal/',
      articleUrl: '/projects/cybersiliconvalley/',
      repoUrl: null,
    },
  ];

  // Painting Studio Artworks (real tracked art + clean gessoed linen slots awaiting owner scans)
  const studioArtworks = [
    {
      id: 'art-gray-sea',
      isGap: false,
      slotLabel: '01',
      title: { en: 'Gray Sea Horizon', zh: '灰海远眺 (Gray Sea)' },
      year: '2026',
      medium: { en: 'Published Essay Accompaniment · Seascape Study', zh: '随笔《This Is How I Learn About Time》配图海景习作' },
      src: '/blog/this-is-how-i-learn-about-time/gray-sea.webp',
      note: {
        en: 'Tracked seascape image accompanying Yuxin’s personal essay “This Is How I Learn About Time.”',
        zh: '随个人英文随笔《This Is How I Learn About Time》一同发布的灰蓝色海面图像。',
      },
      url: '/blog/this-is-how-i-learn-about-time/',
    },
    {
      id: 'art-slot-02',
      isGap: true,
      slotLabel: '02',
      title: { en: 'Primed Linen Canvas #02 (Awaiting Artwork Scan)', zh: '二号亚麻底料画框（待放入作者画作扫描件）' },
      year: '—',
      medium: { en: 'Owner Painting / Sketch Slot · Supply Image, Title, Medium & Year', zh: '作者原创画作位 · 待提供高清照片/扫描件、画作名、媒材与年份' },
      src: null,
      tint: '#E7DFCE',
      note: {
        en: 'Stretched gesso-primed linen canvas resting in the oak storage rack—ready for Yuxin’s real oil, gouache, watercolor, or sketchbook works.',
        zh: '立在橡木画框收纳架里的刷底亚麻画布——等待装入作者真实的油画、水粉、水彩或速写作品。',
      },
      url: null,
    },
    {
      id: 'art-slot-03',
      isGap: true,
      slotLabel: '03',
      title: { en: 'Primed Linen Canvas #03 (Awaiting Artwork Scan)', zh: '三号亚麻底料画框（待放入作者画作扫描件）' },
      year: '—',
      medium: { en: 'Owner Painting / Sketch Slot · Supply Image, Title, Medium & Year', zh: '作者原创画作位 · 待提供高清照片/扫描件、画作名、媒材与年份' },
      src: null,
      tint: '#E2D9C5',
      note: {
        en: 'Reserved for an original landscape, figure study, or still life from Yuxin’s studio collection.',
        zh: '预留给作者画室收藏中的风景、静物或人物写生原作。',
      },
      url: null,
    },
    {
      id: 'art-slot-04',
      isGap: true,
      slotLabel: '04',
      title: { en: 'Primed Cold-Press Paper #04 (Awaiting Study)', zh: '四号冷压水彩纸框（待放入作者写生）' },
      year: '—',
      medium: { en: 'Owner Watercolor / Ink Study Slot', zh: '作者水彩或钢笔淡彩写生位' },
      src: null,
      tint: '#EAE3D3',
      note: {
        en: 'Reserved for quick studies painted during unscheduled hours away from the computer.',
        zh: '预留给离开屏幕、在不被排满的闲暇时段画下的随手写生。',
      },
      url: null,
    },
  ];

  // Podcast Recording Corner (Emergence FM + podcast-cutter-skills)
  const podcastTapes = [
    {
      id: 'tape-cutter-skills',
      isGap: false,
      code: 'MASTER-A',
      color: '#B85237',
      title: { en: 'Emergence FM · Two-Pass Timestamp Cutter Master', zh: '《涌现FM》双轨逐词时间戳剪辑母带' },
      subtitle: { en: 'podcast-cutter-skills · Rough Cut vs. Fine Cut Verification', zh: 'podcast-cutter-skills · 粗剪与精剪双轨独立试听流程' },
      segments: [
        { time: '00:14.2', tag: '[region]', keep: false, text: { en: 'Pre-show mic level check & room tone warmup (trimmed)', zh: '开场前麦克风电平测试与环境底噪热身（整段裁除）' } },
        { time: '02:08.6', tag: 'KEEP', keep: true, text: { en: 'Host intro (monkey): why building prototypes changes how we read social-science papers.', zh: '主播开场（小猴monkey）：为什么亲手做原型会改变读社科论文的方式。' } },
        { time: '05:41.0', tag: '[filler-run]', keep: false, text: { en: 'Repeated “um / that is to say” hesitation cluster (0.9s splice)', zh: '连续语气停顿词串（0.9 秒无痕磁带拼接）' } },
        { time: '09:19.4', tag: '[editorial]', keep: false, text: { en: 'False start before re-spoken cleaner sentence take', zh: '口误重录前的半句起头（保留重说后的清晰句子）' } },
        { time: '12:03.8', tag: 'KEEP', keep: true, text: { en: 'Human review checkpoint before ffmpeg renders Fine Cut master.', zh: '人工复核时间戳建议单，确认无误后交由音频脚本输出精剪母带。' } },
      ],
      url: '/projects/podcast-cutter-skills/',
      podcastUrl: 'https://www.xiaoyuzhoufm.com/podcast/666674a69487762727f41838',
      repoUrl: 'https://github.com/houx15/podcast-cutter-skills',
    },
    {
      id: 'tape-emergence-channel',
      isGap: true,
      code: 'EP-ARCHIVE',
      color: '#2B6773',
      title: { en: 'Emergence FM (涌现FM) · Xiaoyuzhou Show Archive', zh: '《涌现FM》小宇宙节目档案架' },
      subtitle: { en: 'Cohosted as 小猴monkey · Select Episodes Awaiting Owner Highlight List', zh: '以「小猴monkey」共同主持 · 待作者钦点 3–6 期代表单集与试听片段' },
      segments: [
        { time: 'CH-01', tag: 'LIVE', keep: true, text: { en: 'Public show feed live on Xiaoyuzhou FM (click Open Show below to listen).', zh: '《涌现FM》已在小宇宙公开更新（点击下方节目主页可直接收听全部单集）。' } },
        { time: 'SLOT', tag: 'OWNER', keep: true, text: { en: 'Reserved reel slots for 3–6 favorite episode titles, guest notes, and optional 20s MP3 excerpts.', zh: '磁带架预留分卷槽位，待作者指定最想展示的 3–6 期代表节目名、嘉宾简介或 20 秒原声片段。' } },
      ],
      url: 'https://www.xiaoyuzhoufm.com/podcast/666674a69487762727f41838',
      podcastUrl: 'https://www.xiaoyuzhoufm.com/podcast/666674a69487762727f41838',
      repoUrl: null,
    },
  ];

  // Travel Globe Pins (12 real documented footprints with exact lat/lon + owner gap note)
  const travelPins = [
    {
      id: 'pin-beijing',
      lat: 39.99,
      lon: 116.31,
      kind: 'campus',
      place: { en: 'Beijing · Tsinghua & Peking University', zh: '北京 · 清华园与北大燕园' },
      period: '2015 — 2028',
      note: {
        en: 'Tsinghua Mechanical Engineering B.E. (2015–21) & Education M.A. (2021–24), Peking University Sociology PhD (2024–28), and Beijing Changping Standard Triathlon (51.5 km, 2025-06).',
        zh: '清华机械工程本科（2015–21）与教育学硕士（2021–24）、北大社会学博士（2024–28），以及 2025-06 北京昌平标准距离铁人三项（51.5 km）。',
      },
      url: '/about/',
    },
    {
      id: 'pin-princeton',
      lat: 40.35,
      lon: -74.66,
      kind: 'campus',
      place: { en: 'Princeton, New Jersey · USA', zh: '美国新泽西 · 普林斯顿大学' },
      period: '2026 — 2027',
      note: {
        en: 'Visiting Student Research Collaborator (VSRC) at Princeton University alongside the PKU Sociology PhD.',
        zh: '博士阶段同期赴普林斯顿大学担任访问学生研究合作者（VSRC，2026–2027）。',
      },
      url: '/about/',
    },
    {
      id: 'pin-oxford',
      lat: 51.75,
      lon: -1.25,
      kind: 'campus',
      place: { en: 'Oxford · United Kingdom', zh: '英国 · 牛津大学' },
      period: '2016.07',
      note: {
        en: 'University of Oxford summer exchange program in English communication and academic writing.',
        zh: '2016 年盛夏赴英国牛津大学参加暑期交流项目，修读英语沟通与写作课程。',
      },
      url: '/about/',
    },
    {
      id: 'pin-zunyi',
      lat: 27.70,
      lon: 106.93,
      kind: 'community',
      place: { en: 'Zunyi, Guizhou · Southwest China', zh: '贵州遵义 · 乡村夏令营' },
      period: '2016 & 2017',
      note: {
        en: 'Two 21-day rural summer teaching camps with Tsinghua volunteer team—serving as curriculum lead and then team lead.',
        zh: '连续两年盛夏随清华大学书脊支教团赴贵州遵义开展 21 天乡村夏令营，先后担任课程组长与支队长。',
      },
      url: '/about/',
    },
    {
      id: 'pin-siguniang',
      lat: 31.11,
      lon: 102.90,
      kind: 'mountain',
      place: { en: 'Mt. Siguniang · Sichuan Alps', zh: '四川阿坝 · 四姑娘山' },
      period: '2025.11 & 2026.05',
      note: {
        en: 'High-altitude snowy peaks: Ultra Tour Mt. Siguniang 35 km (2025-11) and Yun Jian Hua Jing high-alpine flower trail.',
        zh: '最钟爱的雪山赛道：2025-11 四姑娘山云间花径/环四姑娘山 35 km 高原越野跑。',
      },
      url: 'https://www.utms.com.cn/',
    },
    {
      id: 'pin-shennongjia',
      lat: 31.74,
      lon: 110.68,
      kind: 'mountain',
      place: { en: 'Shennongjia Forest · Hubei', zh: '湖北 · 神农架原始森林' },
      period: '2025.09',
      note: {
        en: 'UTSS Shennongjia Forest Trail Run — 70 km ultra endurance course across misty mountain ridges.',
        zh: '2025-09 神农架森林越野跑 70 km 组别——穿越云雾山脊的长距离耐力赛。',
      },
      url: 'http://www.shennongjiautss.com/',
    },
    {
      id: 'pin-dalian',
      lat: 38.91,
      lon: 121.61,
      kind: 'mountain',
      place: { en: 'Dalian Coast & Hills · Liaoning', zh: '辽宁 · 大连山海赛道' },
      period: '2025.05',
      note: {
        en: 'Dalian 100 Ultra Trail — 50 km coastal and ridge course.',
        zh: '2025-05 大连 100 越野赛 50 km 组别。',
      },
      url: null,
    },
    {
      id: 'pin-songhua',
      lat: 43.72,
      lon: 126.68,
      kind: 'mountain',
      place: { en: 'Songhua Lake · Northeast China', zh: '吉林松花湖 · 东北 100' },
      period: '2025.08–09',
      note: {
        en: 'Northeast 100 Songhua Lake 50 km trail course (recorded honestly as DNF—part of real endurance training).',
        zh: '2025 夏末东北 100 松花湖跑山赛 50 km 组别（如实记录 DNF，也是耐力训练真实的一部分）。',
      },
      url: 'https://www.100miles.cn/',
    },
    {
      id: 'pin-ninghai',
      lat: 29.29,
      lon: 121.43,
      kind: 'mountain',
      place: { en: 'Ninghai · Zhejiang Bamboo Trails', zh: '浙江 · 宁海越野挑战赛 by UTMB' },
      period: '2025.10',
      note: {
        en: 'Ninghai Trail Challenge by UTMB — 25 km autumn bamboo-ridge trail.',
        zh: '2025-10 宁海越野挑战赛 by UTMB 25 km 竹海山脊赛道。',
      },
      url: 'https://ninghai.utmb.world/',
    },
    {
      id: 'pin-chimu',
      lat: 27.93,
      lon: 120.70,
      kind: 'mountain',
      place: { en: 'Mt. Chimu · Wenzhou', zh: '浙江温州 · 环敕木山' },
      period: '2026.04',
      note: {
        en: 'Around Chimu Mountain Trail Race — 42 km marathon-distance mountain course.',
        zh: '2026-04 环敕木山越野赛 42 km 全马距离山野赛道。',
      },
      url: null,
    },
    {
      id: 'pin-xiamen',
      lat: 24.48,
      lon: 118.09,
      kind: 'mountain',
      place: { en: 'Xiamen · Fujian Coast', zh: '福建 · 厦门越野赛 by UTMB' },
      period: '2026.03',
      note: {
        en: 'Xiamen Trail by UTMB — 50 km early-spring coastal mountain ultra.',
        zh: '2026-03 厦门越野赛 by UTMB 50 km 开春山海赛道。',
      },
      url: 'https://xiamen.utmb.world/',
    },
    {
      id: 'pin-shenzhen',
      lat: 22.55,
      lon: 114.24,
      kind: 'mountain',
      place: { en: 'Shenzhen · Winter Coastal Trails', zh: '广东 · 深圳 100 越野赛' },
      period: '2025.12',
      note: {
        en: 'Shenzhen 100 Ultra Trail — 35 km December year-end trail run.',
        zh: '2025-12 深圳 100 越野赛 35 km 岁末山海收官跑。',
      },
      url: 'https://www.sz100ultra.com/',
    },
  ];

  // AI Team Factory 4 Stations (every project & method essay mapped truthfully)
  const factoryStations = {
    'factory-schedule': {
      code: 'STATION 01',
      role: { en: 'Schedule & Organizational Dispatch', zh: '日程规划与组织调度工位' },
      mechanism: {
        en: '16 x 30-Minute Mechanical Split-Flap Timetable & Dispatch Lever',
        zh: '16 × 30 分钟机械翻页时刻牌与黄铜总派单杆',
      },
      leadNote: {
        en: 'Since Nov 6, 2025, work runs on 16 daily 30-minute blocks—balancing high-throughput agent dispatch with protected blocks for deep human judgment and unscheduled exploration.',
        zh: '自 2025-11-06 起以每日 16 个 30 分钟模块运转：在多智能体高吞吐派单之外，强制留出深度独立判断与“暂时无用之事”的留白格。',
      },
      projects: [
        {
          name: { en: 'EvoHive · Experience-Accumulating AI Team', zh: 'EvoHive · 能积累工作经验的 AI 团队' },
          summary: { en: 'Unified task ingress coordinating roles, capabilities, and token budgets while turning completed runs into reusable operational playbooks.', zh: '通过统一任务入口协调角色、能力与预算，并将执行经验沉淀为可复用的团队操作手册。' },
          url: '/projects/evohive/',
        },
        {
          name: { en: 'OrgClaw · Enterprise Agent Infrastructure', zh: 'OrgClaw · 企业级智能体基础设施' },
          summary: { en: 'Organizational identity, isolated sandboxes, three-tier knowledge access, and model proxy governance.', zh: '面向团队权限与公共知识库的组织身份、隔离执行环境与模型代理治理设计。' },
          url: '/projects/orgclaw/',
        },
        {
          name: { en: '30-Min Block Habits & Action Resilience', zh: '半小时时间块工作法与 Action Resilience' },
          summary: { en: 'Treating human + AI agents as one organization so review bandwidth never collapses under parallel output.', zh: '把自己和 AI 作为一个组织来调度，防止并行产出冲垮人类的审阅与创作节奏。' },
          url: '/blog/claude-work-habits/',
          secondUrl: '/blog/action-resilience/',
        },
      ],
    },
    'factory-code': {
      code: 'STATION 02',
      role: { en: 'Code Foundry & Multi-Agent Terminals', zh: '代码锻造与多终端协作工位' },
      mechanism: {
        en: 'Git-Worktree Brass Patchbay, Trace Inspector & Design Spec Verifier',
        zh: '多 Worktree 黄铜跳线盘、协作痕迹诊断器与界面规范回归台',
      },
      leadNote: {
        en: 'Human-directed engineering: centralized planning, isolated worktree sandboxes, trace-driven workflow coaching, and automated DESIGN.md visual checks.',
        zh: '以人为主导的工程流水线：集中规划方案、独立分配执行环境、复盘真实协作痕迹，并用显式规范做前端回归核验。',
      },
      projects: [
        {
          name: { en: 'agenTerm · Multi-Agent Coding Terminal', zh: 'agenTerm · 多 Agent 编程终端' },
          summary: { en: 'Multi-terminal workspace shifting from opaque autonomous loops to human-gated planning, sandbox allocation, and review checkpoints.', zh: '多终端协作工作台：集中规划、分配隔离执行环境，在审查与测试节点保留明确的人类拍板。' },
          url: '/projects/agenterm/',
        },
        {
          name: { en: 'Claude Coach · Collaboration Trace Advisor', zh: 'Claude Coach · 协作习惯诊断插件' },
          summary: { en: 'Reads real Claude Code history and /insights traces to propose grounded slash skills and pre-flight SDK clarifying checks.', zh: '读取真实协作痕迹与历史反馈，克制地提出有依据的 skill 建议与执行前预检提问。' },
          url: '/projects/claude-coach/',
          repoUrl: 'https://github.com/houx15/claude-coach',
        },
        {
          name: { en: 'TDDesign · Visual Spec to DESIGN.md Checker', zh: 'TDDesign · 界面偏好与回归检查器' },
          summary: { en: 'Turns visual style choices into an executable DESIGN.md checklist and runs regression checks against generated UIs.', zh: '通过可视化选择明确设计偏好，写入带检查项的 DESIGN.md 并对生成前端执行回归检查。' },
          url: '/projects/tddesign/',
        },
        {
          name: { en: 'Rust Agent SDK & Agora P2P Network', zh: 'Rust 共享 Agent 基础层与 Agora 通信网' },
          summary: { en: 'Embeddable Rust crate sharing tool/session/memory primitives across desktop apps, paired with Agora’s CLI agent discovery & offline mailbox relay.', zh: '供多款桌面应用复用的嵌入式 Rust Agent 基础库，以及处理 Agent 发现与离线收件的 Agora 通信原型。' },
          url: '/projects/rust-agent-sdk/',
          secondUrl: '/projects/agora/',
        },
      ],
    },
    'factory-research': {
      code: 'STATION 03',
      role: { en: 'Research Assay & Empirical Verification', zh: '研究化验与实证校准工位' },
      mechanism: {
        en: 'Nested-Set Citation Card Sorter, GSS Distribution Balance & 3x Scorer',
        zh: '嵌套集文献分拣槽、GSS 民调分布天平与三轮稳定性评测仪',
      },
      leadNote: {
        en: 'Connecting raw literature excerpts, reproducible empirical scripts, synthetic-survey distribution judging, and personalized model benchmarks.',
        zh: '把带出处的文献卡片、可复现数据分析、民调分布评审与只服务于自身真实任务的模型评测串联成闭环。',
      },
      projects: [
        {
          name: { en: 'SuperPaper · Markdown Research Workflow Skills', zh: 'SuperPaper · 论文研究与写作工作流' },
          summary: { en: 'Organizes sections, literature, statistical outputs, and cross-session memory with explicit input/output contracts.', zh: '将章节、文献、统计结果与跨会话记忆组织为结构化项目，以明确输入输出衔接研究与写作。' },
          url: '/projects/superpaper/',
        },
        {
          name: { en: 'LitFlow · Literature Tree to Review Synthesis', zh: 'LitFlow · 从文献笔记到综述写作' },
          summary: { en: 'Cloudflare D1 nested-set outline tree where one sourced excerpt card can anchor multiple review arguments.', zh: '以来源、摘录卡片与嵌套集主题树组织阅读材料，同一条带出处笔记可挂载到多处论证。' },
          url: 'https://litflow-frontend.pages.dev/',
          secondUrl: '/projects/lit-flow/',
        },
        {
          name: { en: 'LLM-as-Reviewer (SSDataBench · GSS 2018)', zh: 'LLM-as-Reviewer · 民调分布评审实验' },
          summary: { en: 'Tests whether LLMs judge candidate survey distributions across S0–S7 strata (500 GSS dev rows) more faithfully than row-by-row generation.', zh: '基于 GSS 2018（500 行开发集与 S0–S7 分层）检验大模型作为候选分布评审员是否优于逐行直接生成。' },
          url: 'https://github.com/houx15/LLM-as-Reviewer',
        },
        {
          name: { en: 'Personal Model Benchmark (3x Stability Kit)', zh: '个性化模型 Benchmark 评测集' },
          summary: { en: 'YAML task cards + EXAM.md rubrics sampled from real work, running 3x per model after blind human rubric calibration.', zh: '按自身高频任务抽样 YAML 题卡与 EXAM.md 细则，人工盲评校准后对每个新模型连跑 3 次测稳定性。' },
          url: '/blog/personal-model-benchmark/',
        },
      ],
    },
    'factory-writing': {
      code: 'STATION 04',
      role: { en: 'Writing, Clean-Context Review & Dawn Press', zh: '写作润色、干净上下文审阅与晨报压印工位' },
      mechanism: {
        en: 'Paragraph Diff Galley Press, Anchor Checker & 08:00 UTC Broadsheet Roller',
        zh: '逐段比对校样台、原文锚点核查器与 08:00 UTC 自动晨报滚筒',
      },
      leadNote: {
        en: 'When AI drafts faster than humans read, quality depends on clean-context verification, paragraph-level accept/reject control, and traceable citations.',
        zh: '当生成速度远超阅读速度，写作质量取决于干净上下文里的原文锚点核查、逐段审阅控制权与可追溯出处。',
      },
      projects: [
        {
          name: { en: 'review-hub · Human-AI Collaborative Review System', zh: 'review-hub · 面向开放产出的人机协同审阅系统' },
          summary: { en: 'Structures feedback as Problem / Clue / Decision, verifies source anchors in a fresh context to eliminate hallucinated critiques, and learns author preferences.', zh: '以 Problem / Clue / Decision 组织意见，在全新上下文核查原文锚点剔除幻觉指责，并记录采纳偏好。' },
          url: '/blog/review-hub/',
        },
        {
          name: { en: 'WriteRight · Paragraph-by-Paragraph Review Editor', zh: 'WriteRight · 带逐段审阅的写作编辑器' },
          summary: { en: ' Editor workflow focused on selecting passages, requesting targeted revisions, and accepting or rejecting diffs paragraph by paragraph.', zh: '面向高频人机协同作者的编辑器交互：选中段落、定向改写、逐段接受或驳回修改。' },
          url: '/projects/writeright/',
        },
        {
          name: { en: 'DailyNuts · Automated Bilingual AI Morning Gazette', zh: 'DailyNuts · 每日双语 AI 自动晨报' },
          summary: { en: 'GitHub Actions press ingesting arXiv (cs.AI / cs.CL / cs.MA), GitHub Trending, and lab dispatches every day at 08:00 UTC.', zh: '每日 08:00 UTC 自动汇聚 arXiv、GitHub Trending 与前沿实验室动态生成静态双语简报。' },
          url: 'https://github.com/houx15/DailyNuts',
        },
      ],
    },
  };

  // Explicit checklist of what the owner needs to supply or approve (Goal #4)
  const ownerSupplyChecklist = [
    {
      id: 'supply-paintings',
      isGap: true,
      station: 'studio-easel',
      area: { en: 'Painting Studio · Real Artworks', zh: '画室 · 真实画作与速写扫描件' },
      needed: {
        en: '5–12 photos/scans of real paintings or sketches + title, year, medium (oil/watercolor/gouache/sketch), dimensions, and 1-sentence note.',
        zh: '提供 5–12 幅真实画作或速写的高清照片/扫描件，附作品名、年份、媒材（油画/水彩/水粉/速写）、尺寸与一句话说明。',
      },
    },
    {
      id: 'supply-diary',
      isGap: true,
      station: 'study-hidden-diary',
      area: { en: 'Study Hidden Diary · Personal Entries', zh: '书房暗格日记 · 私人日记与自述片段' },
      needed: {
        en: 'Dated personal diary fragments or self-reflections approved for public discovery beyond the 2 published personal essays and CV timeline.',
        zh: '在现有两篇个人英文随笔与 2015–2027 履历之外，提供愿意放进暗格日记让人发现的私人日记片段或自述。',
      },
    },
    {
      id: 'supply-drafts',
      isGap: true,
      station: 'study-desk-drafts',
      area: { en: 'Study Writing Desk · Works in Polishing / Novel', zh: '书房书桌 · 打磨中的手稿与小说开篇' },
      needed: {
        en: 'Working title(s) and short public-safe excerpt or outline for works in progress / future novel (all repo draft: true posts remain excluded until approved).',
        zh: '提供正在打磨的长文或未来小说构想的暂定题目与可公开片段（仓库内所有 draft: true 草稿目前均严格保持隐藏，待作者拍板）。',
      },
    },
    {
      id: 'supply-books',
      isGap: true,
      station: 'study-bookshelf',
      area: { en: 'Study Bookshelf · Personal Favorite Books', zh: '书房书架 · 10–20 本个人常翻私藏书单' },
      needed: {
        en: '10–20 favorite non-academic books (title, author, and reading notes) to fill the remaining linen Ex Libris spines.',
        zh: '补充 10–20 本论文引用之外真正喜爱的私藏书单（书名、作者与几句个人批注）。',
      },
    },
    {
      id: 'supply-sports',
      isGap: true,
      station: 'door-mountains',
      area: { en: 'Snowy Mountain Door · Race Splits, Cycling & CrossFit', zh: '雪山木门 · 完赛分段、骑行路线与 CrossFit 记录' },
      needed: {
        en: 'Finish times, elevation gains, and trail memories for the 9 races, plus favorite cycling routes and CrossFit benchmarks.',
        zh: '补充 9 场赛事的完赛时间、爬升与赛道记忆，以及常骑路线与 CrossFit 训练记录。',
      },
    },
    {
      id: 'supply-globe',
      isGap: true,
      station: 'door-galaxy',
      area: { en: 'Milky Way Travel Globe · Leisure Travel Pins', zh: '银河旅行地球仪 · 个人旅行足迹与明信片' },
      needed: {
        en: 'Additional cities/countries traveled outside academic and race stops, with year and optional postcard photo.',
        zh: '补充求学、支教与参赛城市之外的个人旅行国家/城市、年份与可选明信片照片。',
      },
    },
    {
      id: 'supply-podcast-hw',
      isGap: true,
      station: 'studio-podcast',
      area: { en: 'Podcast Corner & Hardware Bench · Episode Picks & DIY Boards', zh: '播客角与硬件台 · 精选单集原声与机械电子实物照' },
      needed: {
        en: '3–6 favorite Emergence FM episode links/20s audio clips for the tape rack, plus any Tsinghua MechE or personal hardware build photos.',
        zh: '指定 3–6 期《涌现FM》代表单集链接（或 20 秒原声片段），以及清华机械本科或个人硬件折腾的实物照片。',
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
    diaryEntries,
    hardwareProjects,
    computerApps,
    studioArtworks,
    podcastTapes,
    races,
    travelPins,
    factoryStations,
    ownerSupplyChecklist,
    milestonesCount: milestones.length,
  };
}
